import type { QualityTier } from "../../data/gfxSettings";
import type { Rarity } from "../../data/types";
import { vnCanvasFont } from "../../vfx/vnCanvasFont";
import { PixelBuf, bayer, hash2i, hexToU32, mixU32, smoothstep } from "../pixelCraft";
import {
  LOOT_RARITY_ORDER,
  RARITY_SPECS,
  SLICE_ITEMS,
  getRarityFrame,
  getSliceIcon,
  getSliceIconCacheStats,
  warmupSliceIcons,
  type BakedSliceIcon,
  type SliceIconSize,
  type SliceItemId,
} from "./prismItemIcons";

export * from "./prismItemIcons";

/**
 * G6 Prototype Gate — 01 Vertical Slice: Items, 6-Rarity Frames & Loot Feedback.
 *
 * A self-contained, client-visual-only scene (never touches server loot logic) that showcases:
 *  1. Procedural 24×24 / 48×48 Prism item family in 6 rarity slot frames.
 *  2. `+0 / +5 / +9 / +10` enhancement tiers (Hybrid PA-A sheen sweep + PA-C elemental motes/halo),
 *     degraded smoothly by `qualityTier` and frozen by `reducedMotion`.
 *  3. Loot drop: 2-bounce parabola (g = 340 px/s², restitution 0.42) + fixed 6×2 ground shadow
 *     + MU-Online style tiered `lootBeam` (12 → 54 px).
 *  4. Magnet pickup (44 px range, 145 → 260 px/s) + collect burst + floating item name label.
 *  5. Forge matrix: 1.25 s rune channel → 0.15 s flash → success `+N` star / fail glass crack + golden Pity stream.
 *  6. High-contrast (WCAG AA) bag-full warning `TÚI ĐỒ ĐÃ ĐẦY 40/40!`.
 *
 * Rendering is pure software into a reusable 480×270 `PixelBuf` stage (0 allocations per frame once warm);
 * the browser path blits it with a single reused `ImageData` + `drawImage`, the Node path exports PNG/GIF.
 */

export type EnhanceStep = 0 | 5 | 9 | 10;
export const ENHANCE_STEPS: readonly EnhanceStep[] = [0, 5, 9, 10];

export interface LootSliceSettings {
  qualityTier: QualityTier;
  reducedMotion: boolean;
  reducedFlash: boolean;
  screenShake?: boolean;
}

export type LootSliceEventKind = "drop-land" | "collect" | "forge-success" | "forge-fail" | "bag-full";
export type LootSliceEventHandler = (kind: LootSliceEventKind, x: number, y: number, rarity: Rarity) => void;

export const SLICE_VIEW_W = 480;
export const SLICE_VIEW_H = 270;
export const LOOT_GRAVITY = 340;
export const LOOT_RESTITUTION = 0.42;
export const LOOT_MAX_BOUNCES = 2;
export const MAGNET_RANGE_EQUIP = 44;
export const MAGNET_SPEED_MIN = 145;
export const MAGNET_SPEED_MAX = 260;
export const FORGE_CHANNEL_SEC = 1.25;
export const FORGE_FLASH_SEC = 0.15;
export const BAG_FULL_TEXT = "TÚI ĐỒ ĐÃ ĐẦY 40/40!";
export const BAG_FULL_HINT = "BẬT AUTO-BÁN [I] · CẤT VÀO RƯƠNG CÁ NHÂN";

const GROUND_Y = 255;
const DROP_SPAWN_X = 30;
const PLAYER_HOME_X = 214;
const LADDER_X0 = 274;
const LADDER_STEP = 36;
const LADDER_GROUND = 257;
const FORGE_CX = 363;
const FORGE_CY = 88;
const PITY_X = 268;
const PITY_Y = 160;
const PITY_W = 190;

const U = (hex: string) => hexToU32(hex);
const WHITE = 0xffffffff;
const INK = U("#100c18");
const GOLD = U("#ffe066");
const RIM_HOT = U("#ff9922");
const CRACK = U("#6c6488");
const PANEL_BG = U("#151424");
const PANEL_EDGE = U("#2a2742");
const PANEL_DARK = U("#0b0a14");
const TEXT_MAIN = U("#edf2ff");
const TEXT_DIM = U("#aab4cf");
const CONTACT_SHADOW = 0x61140a08; // rgba(8, 10, 20, 0.38)
const CHROMA = [U("#ff5577"), U("#ffaa33"), U("#ffee44"), U("#44ee88"), U("#38e8ff"), U("#b266ff")];
const PRISM_RAY = [U("#78f9ff"), U("#ff88f2"), U("#ffe066")];
const TIER_LABELS = ["T0", "T1", "T2", "T3", "T4", "T5"];
const GROUP_LABELS = ["0", "1", "2", "3", "4", "5"];

function withAlpha(c: number, a: number): number {
  const aa = a <= 0 ? 0 : a >= 1 ? 255 : Math.round(a * 255);
  return ((c & 0x00ffffff) | (aa << 24)) >>> 0;
}

function fract(v: number): number {
  return v - Math.floor(v);
}

interface RampU32 {
  shadow: number;
  mid: number;
  lit: number;
  glint: number;
}

const MOTES_BY_RARITY: Record<Rarity, number> = {
  common: 0,
  uncommon: 2,
  rare: 3,
  epic: 4,
  cursed: 4,
  legendary: 6,
};

function bakeFloor(w: number, h: number): PixelBuf {
  const buf = new PixelBuf(w, h);
  const shades = [U("#23212f"), U("#282636"), U("#1f1d2b"), U("#2c2a3b")];
  const mortar = U("#15131f");
  const hi = U("#38354d");
  const lo = U("#191724");
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / 16);
    const off = row & 1 ? 8 : 0;
    for (let x = 0; x < w; x++) {
      const tx = Math.floor((x + off) / 16);
      const lx = (x + off) & 15;
      const ly = y & 15;
      let c = shades[Math.floor(hash2i(tx, row, 91) * 4)];
      if (ly === 15 || lx === 15) c = mortar;
      else if (ly === 0 || lx === 0) c = hi;
      else if (ly === 14 || lx === 14) c = lo;
      else if (hash2i(x, y, 7) < 0.035) c = lo;
      buf.px[y * w + x] = c;
    }
  }
  // Soft top fade into the panel area (Bayer dithered, never a smooth gradient)
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < w; x++) {
      if (bayer(x, y) > y / 6) buf.px[y * w + x] = PANEL_DARK;
    }
  }
  return buf;
}

function bakePlayer(): PixelBuf {
  const b = new PixelBuf(16, 22);
  const cape = new Uint32Array([U("#1a1f45"), U("#2b3a7a"), U("#4060b0")]);
  const armor = new Uint32Array([U("#0b2c4d"), U("#1488cc"), U("#4be8ff"), U("#c8fbff")]);
  const skin = new Uint32Array([U("#6b3a2a"), U("#c27a55"), U("#f2c09a")]);
  const hair = new Uint32Array([U("#2a1a3a"), U("#5a3a7a"), U("#8a62b8")]);
  b.litCapsule(9, 9, 10.5, 18.5, 3.2, 3.6, cape, 0.2);
  b.litEllipse(7.5, 13, 3.6, 4.4, armor, { bias: 0.08 });
  b.rect(5, 17, 2, 3, U("#2c3b5e"));
  b.rect(8, 17, 2, 3, U("#1d2742"));
  b.rect(4, 20, 3, 1, U("#3e2016"));
  b.rect(8, 20, 3, 1, U("#3e2016"));
  b.litEllipse(7.5, 6.2, 3.4, 3.4, skin, { bias: 0.1 });
  b.litEllipse(8.2, 4.6, 3.6, 2.4, hair, { bias: 0.06 });
  b.pset(5, 6, U("#100c18"));
  b.pset(4, 12, U("#ffe066"));
  b.smoothEdge();
  b.applySelout(U("#1a1430"), INK, 0.3);
  return b;
}

/** Pre-computed jagged glass-crack segments (relative to the forge centre) for the fail animation. */
function bakeCrack(): Int16Array {
  const segs: number[] = [];
  const branches = 7;
  for (let i = 0; i < branches; i++) {
    let a = (i / branches) * Math.PI * 2 + hash2i(i, 3, 17) * 0.6;
    let x = 0;
    let y = 0;
    const steps = 4 + Math.floor(hash2i(i, 5, 23) * 3);
    for (let s = 0; s < steps; s++) {
      const len = 4 + hash2i(i, s, 31) * 5;
      a += (hash2i(i, s, 41) - 0.5) * 0.9;
      const nx = x + Math.cos(a) * len;
      const ny = y + Math.sin(a) * len;
      segs.push(Math.round(x), Math.round(y), Math.round(nx), Math.round(ny));
      x = nx;
      y = ny;
    }
  }
  return new Int16Array(segs);
}

export interface LootSliceStats {
  icons: number;
  frames: number;
  iconBytes: number;
  stageBytes: number;
  staticBytes: number;
}

/**
 * Self-contained G6 vertical slice. Construct once, then per frame: `update(dt)` → `render(time)` → `blitTo(ctx)`.
 */
export class LootVerticalSlice {
  readonly stage = new PixelBuf(SLICE_VIEW_W, SLICE_VIEW_H);
  settings: LootSliceSettings = { qualityTier: "high", reducedMotion: false, reducedFlash: false, screenShake: true };
  selectedItem: SliceItemId = "wpn_prism_halberd";
  rarity: Rarity = "legendary";
  enhance: EnhanceStep = 9;
  bagFullMode = false;
  autoplay = false;
  onEvent: LootSliceEventHandler | null = null;

  private staticLayer: PixelBuf | null = null;
  private floor: PixelBuf | null = null;
  private player: PixelBuf | null = null;
  private crack: Int16Array | null = null;
  private ramps = new Map<Rarity, RampU32>();
  private elemU32 = new Map<SliceItemId, number>();
  private pickLabels = new Map<SliceItemId, string>();
  private readonly plusLabels: string[] = [];
  private readonly pityLabels: string[] = [];
  private readonly beamLabels: string[] = [];
  private chipX = 0;

  // --- Drop / magnet state (preallocated, mutated in place) ---
  private drop = { phase: 0, x: 0, z: 0, vx: 0, vz: 0, bounces: 0, beamGrow: 0, speed: 0, pendingMagnet: false };
  private hero = { x: PLAYER_HOME_X, walking: false, t: 0 };
  private burst = { active: false, t: 0, x: 0, y: 0 };
  private label = { active: false, t: 0, x: 0, y: 0 };

  // --- Forge state ---
  private forge = { phase: 0, t: 0, success: true, level: 9, pity: 20, pityShown: 20, glow: 0 };

  // --- Bag full ---
  private banner = { active: false, t: 0 };

  private autoT = 0;
  private autoStage = 0;

  // --- Browser blit (lazy, reused) ---
  private blitCanvas: HTMLCanvasElement | null = null;
  private blitCtx: CanvasRenderingContext2D | null = null;
  private blitImage: ImageData | null = null;
  private blitU32: Uint32Array | null = null;

  constructor() {
    for (let i = 0; i <= 10; i++) this.plusLabels.push(`+${i}`);
    for (let p = 0; p <= 100; p += 20) this.pityLabels.push(`CỘNG HƯỞNG PITY ${p}%`);
    for (const r of LOOT_RARITY_ORDER) this.beamLabels.push(`${RARITY_SPECS[r].beamPx}PX`);
    for (const r of LOOT_RARITY_ORDER) {
      const [s, m, l, g] = RARITY_SPECS[r].ramp;
      this.ramps.set(r, { shadow: U(s), mid: U(m), lit: U(l), glint: U(g) });
    }
    for (const it of SLICE_ITEMS) {
      this.elemU32.set(it.id, U(it.elementHex));
      this.pickLabels.set(it.id, `+1 ${it.name}`);
    }
  }

  /** Bakes icons, frames, floor, sprites and warms the Vietnamese glyph cache (call outside the frame loop). */
  warmup(): void {
    warmupSliceIcons();
    this._ensureStatic();
    const labels: string[] = [
      BAG_FULL_TEXT,
      BAG_FULL_HINT,
      "G6 · VẬT PHẨM · KHUNG PHẨM CHẤT · LOOT",
      "THÀNH CÔNG!",
      "THẤT BẠI · AN TOÀN",
      "ĐANG LUYỆN KHÍ...",
      "SẴN SÀNG",
      "PITY +20%",
      "MAX",
      "CAO",
      "VỪA",
      "THẤP",
      "TẮT",
      "GIẢM CHỚP",
      "GIẢM CHUYỂN ĐỘNG",
      "!",
      ...this.plusLabels,
      ...this.pityLabels,
      ...this.beamLabels,
      ...this.pickLabels.values(),
    ];
    for (const r of LOOT_RARITY_ORDER) labels.push(RARITY_SPECS[r].short);
    for (const l of TIER_LABELS) labels.push(l);
    for (const l of labels) {
      vnCanvasFont.getPixelCoords(l, "mini");
      vnCanvasFont.getPixelCoords(l, "big");
    }
  }

  getStats(): LootSliceStats {
    const s = getSliceIconCacheStats();
    return {
      icons: s.icons,
      frames: s.frames,
      iconBytes: s.bytes,
      stageBytes: this.stage.px.byteLength,
      staticBytes: (this.staticLayer?.px.byteLength ?? 0) + (this.floor?.px.byteLength ?? 0),
    };
  }

  get forgeLevel(): number {
    return this.forge.level;
  }

  get pity(): number {
    return this.forge.pity;
  }

  get dropPhase(): number {
    return this.drop.phase;
  }

  get bannerActive(): boolean {
    return this.banner.active;
  }

  setEnhance(level: EnhanceStep): void {
    this.enhance = level;
    if (this.forge.phase === 0) this.forge.level = level;
  }

  // =======================================================================
  // TRIGGERS
  // =======================================================================

  triggerDrop(): void {
    const d = this.drop;
    d.phase = 1;
    d.x = DROP_SPAWN_X;
    d.z = 6;
    d.vx = 58;
    d.vz = 128;
    d.bounces = 0;
    d.beamGrow = 0;
    d.speed = 0;
    d.pendingMagnet = false;
    this.hero.x = PLAYER_HOME_X;
    this.hero.walking = false;
    this.burst.active = false;
    this.label.active = false;
  }

  triggerMagnetCollect(): void {
    const d = this.drop;
    if (d.phase === 0 || d.phase === 4) {
      this.triggerDrop();
      d.pendingMagnet = true;
    } else if (d.phase === 1) {
      d.pendingMagnet = true;
    } else if (d.phase === 2) {
      d.phase = 3;
      d.speed = 0;
    }
  }

  triggerForge(success: boolean): void {
    const f = this.forge;
    if (f.phase === 1 || f.phase === 2) return;
    if (f.phase === 0 && f.level >= 10 && success) f.level = this.enhance === 10 ? 9 : this.enhance;
    f.phase = 1;
    f.t = 0;
    f.success = success;
  }

  triggerBagFull(): void {
    this.banner.active = true;
    this.banner.t = 0;
    this._emit("bag-full", 240, 120);
  }

  /** Restarts the scripted ~13 s showcase loop (drop → magnet → forge ✓ → forge ✗ → bag full). */
  restartAutoplay(): void {
    this.autoplay = true;
    this.autoT = 0;
    this.autoStage = 0;
    this.forge.phase = 0;
    this.forge.level = this.enhance === 10 ? 9 : this.enhance;
    this.forge.pity = 20;
    this.forge.pityShown = 20;
    this.banner.active = false;
    this.drop.phase = 0;
  }

  private _emit(kind: LootSliceEventKind, x: number, y: number) {
    this.onEvent?.(kind, x, y, this.rarity);
  }

  // =======================================================================
  // UPDATE (0 allocations)
  // =======================================================================

  update(dt: number): void {
    if (dt <= 0) return;
    // Fixed sub-steps keep the bounce physics stable at any frame rate without slowing the clock.
    let remaining = Math.min(dt, 0.25);
    while (remaining > 1e-6) {
      const step = Math.min(remaining, 1 / 60);
      remaining -= step;
      this._step(step);
    }
  }

  private _step(step: number): void {
    if (this.autoplay) {
      this.autoT += step;
      if (this.autoStage === 0 && this.autoT >= 0.15) {
        this.autoStage = 1;
        this.triggerDrop();
      } else if (this.autoStage === 1 && this.autoT >= 2.3) {
        this.autoStage = 2;
        this.triggerMagnetCollect();
      } else if (this.autoStage === 2 && this.autoT >= 4.4) {
        this.autoStage = 3;
        this.triggerForge(true);
      } else if (this.autoStage === 3 && this.autoT >= 7.4) {
        this.autoStage = 4;
        this.triggerForge(false);
      } else if (this.autoStage === 4 && this.autoT >= 10.6) {
        this.autoStage = 5;
        this.triggerBagFull();
      } else if (this.autoStage === 5 && this.autoT >= 13.4) {
        this.restartAutoplay();
      }
    }

    this._updateDrop(step);
    this._updateForge(step);

    if (this.burst.active) {
      this.burst.t += step;
      if (this.burst.t > 0.9) this.burst.active = false;
    }
    if (this.label.active) {
      this.label.t += step;
      if (this.label.t > 1.3) this.label.active = false;
    }
    if (this.banner.active) {
      this.banner.t += step;
      if (this.banner.t > 2.6) this.banner.active = false;
    }
    this.hero.t += step;
  }

  private _updateDrop(dt: number) {
    const d = this.drop;
    if (d.phase === 1) {
      d.x += d.vx * dt;
      d.vz -= LOOT_GRAVITY * dt;
      d.z += d.vz * dt;
      if (d.z <= 0) {
        d.z = 0;
        if (d.bounces < LOOT_MAX_BOUNCES && Math.abs(d.vz) > 12) {
          d.vz = -d.vz * LOOT_RESTITUTION;
          d.vx *= 0.55;
          d.bounces++;
        } else {
          d.vz = 0;
          d.vx = 0;
          d.phase = 2;
          this._emit("drop-land", Math.round(d.x), GROUND_Y - 6);
          if (d.pendingMagnet) {
            d.pendingMagnet = false;
            d.phase = 3;
            d.speed = 0;
          }
        }
      }
    }
    if (d.phase === 2) d.beamGrow = Math.min(1, d.beamGrow + dt / 0.35);
    if (d.phase === 3) {
      const h = this.hero;
      const dist = h.x - d.x;
      if (dist > MAGNET_RANGE_EQUIP) {
        h.walking = true;
        h.x -= 52 * dt;
        d.beamGrow = Math.min(1, d.beamGrow + dt / 0.35);
      } else {
        h.walking = false;
        d.speed = Math.min(MAGNET_SPEED_MAX, Math.max(MAGNET_SPEED_MIN, d.speed + 620 * dt));
        d.x += d.speed * dt;
        d.z += (9 - d.z) * Math.min(1, dt * 10);
        d.beamGrow = Math.max(0, d.beamGrow - dt * 4);
        if (h.x - d.x <= 5) {
          if (this.bagFullMode) {
            d.phase = 1;
            d.vx = -46;
            d.vz = 70;
            d.bounces = 1;
            this.triggerBagFull();
          } else {
            d.phase = 4;
            this.burst.active = true;
            this.burst.t = 0;
            this.burst.x = Math.round(h.x);
            this.burst.y = GROUND_Y - 10;
            this.label.active = true;
            this.label.t = 0;
            this.label.x = Math.round(h.x);
            this.label.y = GROUND_Y - 26;
            this._emit("collect", Math.round(h.x), GROUND_Y - 10);
          }
        }
      }
    } else {
      this.hero.walking = false;
    }
  }

  private _updateForge(dt: number) {
    const f = this.forge;
    f.glow = Math.max(0, f.glow - dt * 1.4);
    if (f.phase === 0) return;
    f.t += dt;
    if (f.phase === 1 && f.t >= FORGE_CHANNEL_SEC) {
      f.phase = 2;
      f.t = 0;
    } else if (f.phase === 2 && f.t >= FORGE_FLASH_SEC) {
      f.phase = f.success ? 3 : 4;
      f.t = 0;
      if (f.success) {
        f.level = Math.min(10, f.level + 1);
        this._emit("forge-success", FORGE_CX, FORGE_CY);
      } else {
        f.pity = Math.min(100, f.pity + 20);
        this._emit("forge-fail", FORGE_CX, FORGE_CY);
      }
    } else if (f.phase === 3 && f.t >= 1.6) {
      f.phase = 0;
    } else if (f.phase === 4) {
      if (f.t > 0.75 && f.pityShown < f.pity) {
        f.pityShown = Math.min(f.pity, f.pityShown + dt * 45);
        f.glow = 1;
      }
      if (f.t >= 1.9) {
        f.pityShown = f.pity;
        f.phase = 0;
      }
    }
  }

  // =======================================================================
  // RENDER (software stage, 0 allocations once warm)
  // =======================================================================

  render(time: number): PixelBuf {
    this._ensureStatic();
    const st = this.stage;
    st.px.set(this.staticLayer!.px);

    this._drawGallery(time);
    this._drawForge(time);
    this._drawLadder(time);
    this._drawDropLane(time);
    this._drawHeaderStatus();
    if (this.banner.active) this._drawBanner();
    return st;
  }

  /** Browser blit: 1 reused offscreen canvas + ImageData → 1 `putImageData` + 1 `drawImage` per frame. */
  blitTo(ctx: CanvasRenderingContext2D, dx = 0, dy = 0): void {
    if (!this.blitCanvas) {
      this.blitCanvas = document.createElement("canvas");
      this.blitCanvas.width = SLICE_VIEW_W;
      this.blitCanvas.height = SLICE_VIEW_H;
      this.blitCtx = this.blitCanvas.getContext("2d");
      if (!this.blitCtx) return;
      this.blitImage = this.blitCtx.createImageData(SLICE_VIEW_W, SLICE_VIEW_H);
      this.blitU32 = new Uint32Array(this.blitImage.data.buffer);
    }
    if (!this.blitCtx || !this.blitImage || !this.blitU32) return;
    this.blitU32.set(this.stage.px);
    this.blitCtx.putImageData(this.blitImage, 0, 0);
    const prev = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.blitCanvas, dx, dy);
    ctx.imageSmoothingEnabled = prev;
  }

  // ---------------------------------------------------------------------
  // Static layer (panels, floor, titles) — baked once
  // ---------------------------------------------------------------------

  private _ensureStatic() {
    if (this.staticLayer) return;
    this.floor = bakeFloor(472, 86);
    this.player = bakePlayer();
    this.crack = bakeCrack();
    const L = new PixelBuf(SLICE_VIEW_W, SLICE_VIEW_H);
    const panel = (x: number, y: number, w: number, h: number) => {
      L.rect(x, y, w, h, withAlpha(PANEL_BG, 0.94));
      for (let i = 0; i < w; i++) {
        L.pset(x + i, y, PANEL_EDGE);
        L.pset(x + i, y + h - 1, PANEL_DARK);
      }
      for (let j = 0; j < h; j++) {
        L.pset(x, y + j, PANEL_EDGE);
        L.pset(x + w - 1, y + j, PANEL_DARK);
      }
    };
    panel(4, 15, 240, 165);
    panel(248, 15, 228, 165);
    L.blit(this.floor, 4, 182);
    for (let i = 0; i < 86; i++) if ((i & 1) === 0) L.pset(242, 182 + i, PANEL_EDGE);

    this._text(L, "1 · HỌ VẬT PHẨM PRISM 24X24 (5 NHÓM)", 9, 18, GOLD, INK, "mini");
    this._text(L, "2 · KHUNG 6 PHẨM CHẤT", 9, 66, GOLD, INK, "mini");
    this._text(L, "3 · CƯỜNG HÓA +0 / +5 / +9 / +10 (48X48)", 9, 115, GOLD, INK, "mini");
    this._text(L, "LÒ RÈN MA TRẬN", FORGE_CX, 19, GOLD, INK, "big", 1, 1);
    this._text(L, "RƠI ĐỒ · NAM CHÂM · NHẶT", 122, 186, TEXT_MAIN, INK, "mini", 1, 1);
    this._text(L, "CỘT SÁNG LOOT 12-54PX", 362, 186, TEXT_MAIN, INK, "mini", 1, 1);
    for (let i = 0; i < SLICE_ITEMS.length; i++) {
      this._text(L, GROUP_LABELS[SLICE_ITEMS[i].group], 8 + i * 38 + 16, 58, TEXT_DIM, INK, "mini", 1, 1);
    }
    for (let i = 0; i < LOOT_RARITY_ORDER.length; i++) {
      const spec = RARITY_SPECS[LOOT_RARITY_ORDER[i]];
      this._text(L, spec.short, 8 + i * 38 + 16, 107, U(spec.color), INK, "mini", 1, 1);
      this._text(L, this.beamLabels[i], LADDER_X0 + i * LADDER_STEP, 262, TEXT_DIM, INK, "mini", 1, 1);
    }
    this.staticLayer = L;
  }

  // ---------------------------------------------------------------------
  // Primitives
  // ---------------------------------------------------------------------

  private _text(
    buf: PixelBuf,
    str: string,
    x: number,
    y: number,
    color: number,
    outline: number,
    font: "mini" | "big" = "mini",
    scale = 1,
    align: 0 | 1 | 2 = 0
  ) {
    const g = vnCanvasFont.getPixelCoords(str, font);
    const w = g.width * scale;
    const ox = Math.round(align === 1 ? x - w / 2 : align === 2 ? x - w : x);
    const oy = Math.round(y);
    const c = g.coords;
    const n = g.count;
    if (outline) {
      for (let i = 0; i < n; i++) {
        const px = ox + c[i * 2] * scale;
        const py = oy + c[i * 2 + 1] * scale;
        buf.rect(px - 1, py, scale + 2, scale, outline);
        buf.rect(px, py - 1, scale, scale + 2, outline);
      }
    }
    for (let i = 0; i < n; i++) {
      buf.rect(ox + c[i * 2] * scale, oy + c[i * 2 + 1] * scale, scale, scale, color);
    }
  }

  private _textWidth(str: string, font: "mini" | "big", scale = 1): number {
    return vnCanvasFont.getPixelCoords(str, font).width * scale;
  }

  private _blitOpaque(src: PixelBuf, ox: number, oy: number) {
    const st = this.stage;
    for (let y = 0; y < src.h; y++) {
      const sy = oy + y;
      if (sy < 0 || sy >= st.h) continue;
      for (let x = 0; x < src.w; x++) {
        const sx = ox + x;
        if (sx < 0 || sx >= st.w) continue;
        const c = src.px[y * src.w + x];
        if (c >>> 24 === 255) st.px[sy * st.w + sx] = c;
        else if (c >>> 24) st.pset(sx, sy, c);
      }
    }
  }

  private get _animate(): boolean {
    return !this.settings.reducedMotion && this.settings.qualityTier !== "off";
  }

  private get _particleMul(): number {
    const t = this.settings.qualityTier;
    const base = t === "high" ? 1 : t === "medium" ? 0.5 : t === "low" ? 0.25 : 0;
    return this.settings.reducedMotion ? Math.min(base, 0.35) : base;
  }

  private _ramp(r: Rarity): RampU32 {
    return this.ramps.get(r)!;
  }

  // ---------------------------------------------------------------------
  // Enhanced icon (Hybrid PA-A sheen + PA-C motes/halo)
  // ---------------------------------------------------------------------

  private _drawIcon(icon: BakedSliceIcon, ox: number, oy: number, level: number, elem: number, t: number) {
    const st = this.stage;
    const buf = icon.buf;
    const w = buf.w;
    const h = buf.h;
    const animate = this._animate;
    const reducedFlash = this.settings.reducedFlash;
    const sheen = level >= 5 && this.settings.qualityTier !== "off";
    const period = level >= 10 ? 1.2 : level >= 9 ? 1.6 : 2.4;
    const bw = w >= 48 ? 5 : w >= 24 ? 3 : 2;
    const sweep = animate ? fract(t / period) * (w + h + bw * 2) * 1.6 - bw : (w + h) * 0.34;
    const coreWhite = level >= 10;
    const sheenK = reducedFlash ? 0.4 : 0.62;

    for (let y = 0; y < h; y++) {
      const sy = oy + y;
      if (sy < 0 || sy >= st.h) continue;
      for (let x = 0; x < w; x++) {
        let c = buf.px[y * w + x];
        if (c >>> 24 <= 128) continue;
        if (coreWhite) {
          const lum = (c & 255) * 0.3 + ((c >>> 8) & 255) * 0.59 + ((c >>> 16) & 255) * 0.11;
          if (lum > 150) c = mixU32(c, WHITE, 0.35);
        }
        if (sheen) {
          const d = Math.abs(x + y - sweep);
          if (d < bw) c = mixU32(c, WHITE, sheenK * (1 - d / bw));
        }
        st.pset(ox + x, sy, c);
      }
    }

    if (level >= 5) {
      const hc = icon.haloCount;
      const halo = icon.halo;
      const shift = animate ? Math.floor(t * 12) : 0;
      let col = elem;
      let a = 0.45;
      if (level >= 9) {
        col = RIM_HOT;
        a = animate ? 0.55 + 0.3 * Math.sin(t * Math.PI * 4) : 0.7;
      }
      if (reducedFlash) a = Math.min(a, 0.5);
      for (let i = 0; i < hc; i++) {
        const hx = halo[i * 2];
        const hy = halo[i * 2 + 1];
        const cc = level >= 10 ? CHROMA[(((hx + hy) >> 1) + shift) % 6] : col;
        st.pset(ox + hx, oy + hy, withAlpha(cc, level >= 10 ? 0.85 : a));
      }
    }

    const mul = this._particleMul;
    if (level < 5 || mul <= 0) return;
    const tt = animate ? t : 0.37;
    const cx = ox + w / 2;
    const cy = oy + h / 2;
    if (level < 9) {
      const n = Math.max(1, Math.round(2 * mul));
      for (let i = 0; i < n; i++) {
        const ph = fract(tt * 0.9 + i * 0.5);
        const mx = ox + w * (n === 1 ? 0.5 : 0.28 + 0.44 * i) + Math.sin(ph * 6.28 + i) * 1.5;
        const my = oy + h * (0.95 - ph * 0.95);
        const al = Math.sin(ph * Math.PI);
        st.pset(mx, my, withAlpha(elem, al));
        st.pset(mx, my + 1, withAlpha(elem, al * 0.45));
      }
    } else if (level === 9) {
      const n = Math.max(1, Math.round(4 * mul));
      for (let i = 0; i < n; i++) {
        const tier = i & 1;
        const ang = tt * (tier ? -2.2 : 2.8) + (i * Math.PI * 2) / n;
        const rx = w * (tier ? 0.46 : 0.6);
        const ry = h * 0.14;
        const ocy = oy + h * (tier ? 0.3 : 0.8);
        const px = cx + Math.cos(ang) * rx;
        const py = ocy + Math.sin(ang) * ry;
        const lag = tier ? -0.3 : 0.3;
        const tx = cx + Math.cos(ang - lag) * rx;
        const ty = ocy + Math.sin(ang - lag) * ry;
        st.pset(tx, ty, withAlpha(tier ? GOLD : elem, 0.5));
        st.pset(px, py, tier ? GOLD : elem);
        if (w >= 48) st.pset(px + 1, py, withAlpha(WHITE, 0.8));
      }
    } else {
      const tier = this.settings.qualityTier;
      const rays = this.settings.reducedMotion ? 2 : tier === "high" ? 6 : tier === "medium" ? 4 : 2;
      const r0 = w * 0.5;
      const len = w >= 48 ? 10 : w >= 24 ? 6 : 3;
      for (let i = 0; i < rays; i++) {
        const ang = (i * Math.PI * 2) / rays + tt * 0.5;
        const col = PRISM_RAY[i % 3];
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        for (let s = 0; s < len; s++) {
          if ((s & 1) === 1 && s > len - 3) continue;
          st.pset(cx + ca * (r0 + s), cy + sa * (r0 + s), withAlpha(col, 1 - s / (len + 1)));
        }
      }
      const ph = fract(tt / 1.2);
      if (!animate || ph < 0.22) {
        const sx = Math.round(ox + w - 3);
        const sy = Math.round(oy + 2);
        const arm = w >= 48 ? 3 : 2;
        const al = reducedFlash ? 0.6 : 1;
        for (let s = 1; s <= arm; s++) {
          const c = withAlpha(s === arm ? GOLD : WHITE, al);
          st.pset(sx + s, sy, c);
          st.pset(sx - s, sy, c);
          st.pset(sx, sy + s, c);
          st.pset(sx, sy - s, c);
        }
        st.pset(sx, sy, withAlpha(WHITE, al));
      }
    }
  }

  private _drawCard(
    rarity: Rarity,
    frameSize: 32 | 56,
    x: number,
    y: number,
    itemId: SliceItemId,
    level: number,
    t: number,
    selected: boolean
  ) {
    const st = this.stage;
    this._blitOpaque(getRarityFrame(rarity, frameSize).buf, x, y);
    const iconSize: SliceIconSize = frameSize === 56 ? 48 : 24;
    const elem = this.elemU32.get(itemId)!;
    const inset = (frameSize - iconSize) >> 1;
    // Floor glow bar under the icon (+5: 12×2, +9: 14×2 breathing, +10: 16×2 double)
    if (level >= 5) {
      const bw = level >= 10 ? 16 : level >= 9 ? 14 : 12;
      const scale = frameSize === 56 ? 1.6 : 1;
      const W = Math.round(bw * scale);
      const bx = x + ((frameSize - W) >> 1);
      const by = y + frameSize - 6;
      const breathe = level >= 9 && this._animate ? 0.65 + 0.35 * Math.sin(t * Math.PI * 4) : 0.85;
      const col = level >= 9 ? GOLD : elem;
      st.rect(bx, by, W, 2, withAlpha(col, 0.55 * breathe));
      if (level >= 10) st.rect(bx + 2, by - 2, W - 4, 1, withAlpha(WHITE, 0.6 * breathe));
    }
    this._drawIcon(getSliceIcon(itemId, iconSize), x + inset, y + inset, level, elem, t);
    // Tier badge (top-left) + enhance badge (bottom-right)
    const spec = RARITY_SPECS[rarity];
    const rp = this._ramp(rarity);
    st.rect(x + 2, y + 2, 9, 7, PANEL_DARK);
    st.rect(x + 2, y + 2, 9, 1, rp.mid);
    this._text(st, TIER_LABELS[spec.tier], x + 3, y + 3, rp.glint, 0, "mini");
    if (level > 0) {
      const lab = this.plusLabels[level];
      const tw = this._textWidth(lab, "mini");
      const bx = x + frameSize - tw - 5;
      const by = y + frameSize - 9;
      st.rect(bx - 1, by - 1, tw + 4, 7, PANEL_DARK);
      st.rect(bx - 1, by - 1, tw + 4, 1, level >= 10 ? CHROMA[Math.floor(t * 6) % 6] : GOLD);
      this._text(st, lab, bx + 1, by, level >= 10 ? WHITE : GOLD, 0, "mini");
    }
    if (selected) {
      const s = frameSize;
      const c = GOLD;
      for (let i = 0; i < 4; i++) {
        st.pset(x - 2 + i, y - 2, c);
        st.pset(x - 2, y - 2 + i, c);
        st.pset(x + s + 1 - i, y - 2, c);
        st.pset(x + s + 1, y - 2 + i, c);
        st.pset(x - 2 + i, y + s + 1, c);
        st.pset(x - 2, y + s + 1 - i, c);
        st.pset(x + s + 1 - i, y + s + 1, c);
        st.pset(x + s + 1, y + s + 1 - i, c);
      }
    }
  }

  // ---------------------------------------------------------------------
  // Panels
  // ---------------------------------------------------------------------

  private _drawGallery(t: number) {
    for (let i = 0; i < SLICE_ITEMS.length; i++) {
      const it = SLICE_ITEMS[i];
      this._drawCard(this.rarity, 32, 8 + i * 38, 24, it.id, this.enhance, t + i * 0.21, it.id === this.selectedItem);
    }
    for (let i = 0; i < LOOT_RARITY_ORDER.length; i++) {
      const r = LOOT_RARITY_ORDER[i];
      this._drawCard(r, 32, 8 + i * 38, 73, this.selectedItem, 0, t, r === this.rarity);
    }
    for (let i = 0; i < ENHANCE_STEPS.length; i++) {
      const lv = ENHANCE_STEPS[i];
      this._drawCard(this.rarity, 56, 10 + i * 58, 122, this.selectedItem, lv, t + i * 0.37, lv === this.enhance);
    }
  }

  private _drawForge(t: number) {
    const st = this.stage;
    const f = this.forge;
    const animate = this._animate;
    const cx = FORGE_CX;
    const cy = FORGE_CY;
    const rp = this._ramp(this.rarity);

    // Rune circle (accelerating while channeling)
    const ch = f.phase === 1 ? f.t / FORGE_CHANNEL_SEC : 0;
    const rot = animate ? t * 0.35 + (f.phase === 1 ? Math.PI * 2 * (0.4 * f.t + 0.9 * f.t * f.t) : 0) : 0;
    const R = 40;
    const ringCol = f.phase === 1 ? GOLD : U("#3a3458");
    for (let i = 0; i < 96; i++) {
      if ((i & 3) === 3) continue;
      const a = (i / 96) * Math.PI * 2 + rot * 0.25;
      st.pset(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.92, withAlpha(ringCol, f.phase === 1 ? 0.5 + 0.5 * ch : 0.7));
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + rot;
      const rx = cx + Math.cos(a) * R;
      const ry = cy + Math.sin(a) * R * 0.92;
      const col = f.phase === 1 ? (i & 1 ? GOLD : rp.lit) : U("#6c6488");
      st.pset(rx, ry - 1, col);
      st.pset(rx - 1, ry, col);
      st.pset(rx + 1, ry, col);
      st.pset(rx, ry + 1, col);
      st.pset(rx, ry, f.phase === 1 ? WHITE : U("#9a8fbf"));
    }

    // 4 rune rays converging from the panel corners
    if (f.phase === 1) {
      for (let k = 0; k < 4; k++) {
        const sx = k & 1 ? 466 : 260;
        const sy = k & 2 ? 150 : 30;
        const head = Math.min(1, ch * 1.15);
        const tail = Math.max(0, head - 0.35);
        for (let s = 0; s <= 24; s++) {
          const u = tail + (head - tail) * (s / 24);
          const px = sx + (cx - sx) * u;
          const py = sy + (cy - sy) * u;
          st.pset(px, py, withAlpha(s > 20 ? WHITE : rp.glint, 0.35 + 0.65 * (s / 24)));
        }
      }
      // inward sparks
      const n = Math.round(10 * this._particleMul);
      for (let i = 0; i < n; i++) {
        const ph = fract((animate ? f.t * 1.6 : 0.3) + i / Math.max(1, n));
        const a = i * 2.39996;
        const r = 52 * (1 - ph);
        st.pset(cx + Math.cos(a) * r, cy + Math.sin(a) * r, withAlpha(GOLD, ph));
      }
    }

    // Item card in the matrix centre
    this._drawCard(this.rarity, 56, cx - 28, cy - 28, this.selectedItem, f.level, t, false);

    // Flash (0.65, or 0.25 with reduced flash)
    if (f.phase === 2) {
      const a = (this.settings.reducedFlash ? 0.25 : 0.65) * (1 - f.t / FORGE_FLASH_SEC);
      st.rect(252, 30, 220, 118, withAlpha(WHITE, a));
    }

    // Success: gold star burst + popping +N
    if (f.phase === 3) {
      const u = Math.min(1, f.t / 0.5);
      const fade = 1 - Math.max(0, (f.t - 0.9) / 0.7);
      const rays = this.settings.qualityTier === "off" ? 4 : this.settings.qualityTier === "low" ? 6 : 12;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + 0.2;
        const r0 = 30;
        const r1 = 30 + 20 * u;
        for (let r = r0; r < r1; r++) {
          st.pset(cx + Math.cos(a) * r, cy + Math.sin(a) * r, withAlpha(i & 1 ? GOLD : WHITE, fade * (1 - (r - r0) / 24)));
        }
      }
      if (f.level >= 8) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + (animate ? f.t * 2 : 0);
          st.pset(cx + Math.cos(a) * 36, cy + Math.sin(a) * 36, withAlpha(CHROMA[i], fade));
        }
      }
      const lab = this.plusLabels[f.level];
      const scale = f.t < 0.09 && animate ? 4 : 3;
      this._text(st, lab, cx, cy - 54 - (scale - 3) * 3, withAlpha(GOLD, fade), withAlpha(INK, fade), "big", scale, 1);
      this._text(st, "THÀNH CÔNG!", cx, 138, withAlpha(U("#44ee88"), fade), INK, "mini", 1, 1);
    }

    // Fail: purple-grey glass crack (300 ms bright) → smoke + golden stream into Pity
    if (f.phase === 4 && this.crack) {
      const cr = this.crack;
      const bright = f.t < 0.3;
      const a = bright ? 1 : Math.max(0, 1 - (f.t - 0.3) / 0.6);
      if (a > 0) {
        const col = withAlpha(bright ? mixU32(CRACK, WHITE, 0.35) : CRACK, a);
        for (let i = 0; i < cr.length; i += 4) {
          st.line(cx + cr[i], cy + cr[i + 1], cx + cr[i + 2], cy + cr[i + 3], col);
        }
      }
      if (f.t > 0.3) {
        const n = Math.max(2, Math.round(8 * Math.max(0.3, this._particleMul)));
        for (let i = 0; i < n; i++) {
          const ph = Math.min(1, (f.t - 0.3) / 1.2 + i * 0.03);
          const sx = cx - 14 + ((i * 7) % 28);
          st.pset(sx + Math.sin(ph * 6 + i) * 2, cy - 4 - ph * 22, withAlpha(U("#9a8fbf"), (1 - ph) * 0.8));
        }
      }
      // Golden stream (quadratic Bézier) from the item → pity fill head
      if (f.t > 0.35 && f.t < 1.5) {
        const endX = PITY_X + Math.round((PITY_W * f.pity) / 100);
        const endY = PITY_Y + 3;
        const mx = (cx + endX) / 2 + 30;
        const my = cy + 20;
        const count = 14;
        for (let i = 0; i < count; i++) {
          const u = fract((animate ? (f.t - 0.35) * 1.4 : 0.5) + i / count);
          const iu = 1 - u;
          const px = iu * iu * cx + 2 * iu * u * mx + u * u * endX;
          const py = iu * iu * cy + 2 * iu * u * my + u * u * endY;
          st.pset(px, py, withAlpha(i % 3 === 0 ? WHITE : GOLD, 0.4 + 0.6 * u));
        }
      }
      this._text(st, "THẤT BẠI · AN TOÀN", cx, 138, U("#ff6b85"), INK, "mini", 1, 1);
      if (f.t > 0.6) this._text(st, "PITY +20%", cx + 64, 146, GOLD, INK, "mini", 1, 1);
    }

    // Status line
    if (f.phase === 1 || f.phase === 2) this._text(st, "ĐANG LUYỆN KHÍ...", cx, 30, TEXT_DIM, INK, "mini", 1, 1);
    else if (f.phase === 0) this._text(st, "SẴN SÀNG", cx, 30, TEXT_DIM, INK, "mini", 1, 1);
    if (f.phase === 0 && f.level >= 10) this._text(st, "MAX", cx + 34, 30, GOLD, INK, "mini", 1, 1);

    // Pity bar (Cộng Hưởng)
    const fillW = Math.round((PITY_W * f.pityShown) / 100);
    const pityIdx = Math.min(5, Math.round(f.pity / 20));
    this._text(st, this.pityLabels[pityIdx], PITY_X, PITY_Y - 8, f.glow > 0 ? GOLD : TEXT_DIM, INK, "mini");
    st.rect(PITY_X - 1, PITY_Y - 1, PITY_W + 2, 8, PANEL_DARK);
    st.rect(PITY_X, PITY_Y, PITY_W, 6, U("#1d1c30"));
    st.rect(PITY_X, PITY_Y, fillW, 6, U("#b8801c"));
    st.rect(PITY_X, PITY_Y, fillW, 2, U("#ffe27a"));
    st.rect(PITY_X, PITY_Y + 5, fillW, 1, U("#7a4a10"));
    for (let i = 1; i < 5; i++) st.rect(PITY_X + Math.round((PITY_W * i) / 5), PITY_Y, 1, 6, withAlpha(PANEL_DARK, 0.8));
    if (f.glow > 0) {
      const a = (this.settings.reducedFlash ? 0.4 : 0.8) * f.glow;
      for (let i = -2; i < PITY_W + 2; i++) {
        st.pset(PITY_X + i, PITY_Y - 2, withAlpha(GOLD, a * (bayer(i, 0) > 0.4 ? 1 : 0.4)));
        st.pset(PITY_X + i, PITY_Y + 7, withAlpha(GOLD, a * 0.6));
      }
      st.rect(PITY_X + fillW - 1, PITY_Y - 1, 2, 8, withAlpha(WHITE, a));
    }
  }

  // ---------------------------------------------------------------------
  // Loot beams
  // ---------------------------------------------------------------------

  private _drawBeam(cx: number, gy: number, rarity: Rarity, grow: number, t: number, seed: number) {
    if (grow <= 0) return;
    const tier = this.settings.qualityTier;
    if (tier === "off" && rarity !== "legendary") return;
    const st = this.stage;
    const spec = RARITY_SPECS[rarity];
    const rp = this._ramp(rarity);
    const animate = this._animate;
    const H = Math.max(1, Math.round(spec.beamPx * grow));
    const alphaBase = spec.beamAlpha * (this.settings.reducedFlash ? 0.8 : 1);
    const widthMul = 0.82 + spec.tier * 0.14;
    const shimmerK = animate ? Math.floor(t * 12) : 0;

    // Ground pool (Bayer dithered ellipse)
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -10; dx <= 10; dx++) {
        const e = (dx / 10.5) * (dx / 10.5) + (dy / 2.6) * (dy / 2.6);
        if (e > 1) continue;
        if (bayer(cx + dx, gy + dy) < (1 - e) * 0.9) st.pset(cx + dx, gy + dy, withAlpha(rp.lit, (1 - e) * 0.55 * alphaBase));
      }
    }

    // Column: white core → glint → lit → dithered fringe, thinning + dashing towards the sky
    for (let h = 1; h <= H; h++) {
      const u = h / H;
      const w = (1.5 + 1.7 * Math.exp(-h / 6)) * (1 - 0.4 * u) * widthMul;
      const X = Math.ceil(w * 1.5);
      const fade = 1 - smoothstep(0.55, 1, u);
      const y = gy - h;
      for (let x = -X; x <= X; x++) {
        const q = Math.abs(x) / w;
        let col: number;
        let a: number;
        if (q < 0.32) {
          col = u > 0.8 ? rp.glint : WHITE;
          a = 1;
        } else if (q < 0.62) {
          col = rp.glint;
          a = 0.95;
        } else if (q < 1) {
          col = rp.lit;
          a = 0.8;
        } else {
          col = rp.mid;
          a = (1.5 - q) * 1.2;
        }
        a *= fade * alphaBase;
        if (a <= 0.02) continue;
        if (a < 0.9 && bayer(cx + x, y) > a) continue;
        if (animate && hash2i(x, h, shimmerK + seed * 97) < 0.06 * u) continue;
        st.pset(cx + x, y, withAlpha(col, 0.94));
      }
    }

    // Glint racing up the shaft (rare+)
    if (animate && spec.tier >= 3) {
      const ph = fract(t / 2.4 + seed * 0.17);
      if (ph < 0.45) {
        const gh = Math.round((ph / 0.45) * H);
        st.pset(cx, gy - gh, WHITE);
        st.pset(cx - 1, gy - gh, withAlpha(rp.glint, 0.8));
        st.pset(cx + 1, gy - gh, withAlpha(rp.glint, 0.8));
        st.pset(cx, gy - gh - 1, withAlpha(WHITE, 0.7));
      }
    }

    // Motes streaming up (PA-C)
    const n = Math.round(MOTES_BY_RARITY[rarity] * this._particleMul);
    const tt = animate ? t : 0.4;
    for (let i = 0; i < n; i++) {
      const ph = fract(tt * 0.55 + i / Math.max(1, n) + seed * 0.13);
      const side = i & 1 ? 1 : -1;
      const mx = cx + side * (3 + ((i * 3) % 5)) + Math.sin(ph * 9 + i) * 1;
      const my = gy - 2 - ph * (H + 6);
      const al = Math.sin(ph * Math.PI);
      const mc = rarity === "cursed" && (i & 1) === 0 ? rp.shadow : rp.glint;
      st.pset(mx, my, withAlpha(mc, al));
      st.pset(mx, my + 1, withAlpha(rp.lit, al * 0.6));
    }

    // Legendary: 4-petal star at the crown every 1.2 s
    if (rarity === "legendary") {
      const ph = fract(tt / 1.2 + seed * 0.1);
      if (!animate || ph < 0.25) {
        const sy = gy - H - 2;
        const al = this.settings.reducedFlash ? 0.55 : 1;
        for (let s = 1; s <= 3; s++) {
          const c = withAlpha(s === 3 ? rp.lit : WHITE, al);
          st.pset(cx + s, sy, c);
          st.pset(cx - s, sy, c);
          st.pset(cx, sy + s, c);
          st.pset(cx, sy - s, c);
        }
        st.pset(cx, sy, withAlpha(WHITE, al));
      }
    }
  }

  /** Fixed 6×2 contact shadow (never scales with bounce height). */
  private _drawGroundShadow(cx: number, gy: number) {
    this.stage.rect(cx - 3, gy + 1, 6, 2, CONTACT_SHADOW);
  }

  private _drawLadder(t: number) {
    for (let i = 0; i < LOOT_RARITY_ORDER.length; i++) {
      const r = LOOT_RARITY_ORDER[i];
      const cx = LADDER_X0 + i * LADDER_STEP;
      this._drawBeam(cx, LADDER_GROUND - 6, r, 1, t, i + 1);
      this._drawGroundShadow(cx, LADDER_GROUND - 2);
      const bob = this._animate ? Math.round(Math.sin(t * 5 + i) * 1) : 0;
      this._drawIcon(
        getSliceIcon(this.selectedItem, 16),
        cx - 8,
        LADDER_GROUND - 18 + bob,
        this.enhance,
        this.elemU32.get(this.selectedItem)!,
        t + i
      );
    }
  }

  private _drawDropLane(t: number) {
    const st = this.stage;
    const d = this.drop;
    const hero = this.hero;

    // Spawn marker (camp chest silhouette)
    const sx = DROP_SPAWN_X - 2;
    st.rect(sx - 8, GROUND_Y - 10, 16, 10, U("#3e2016"));
    st.rect(sx - 8, GROUND_Y - 10, 16, 2, U("#8c5530"));
    st.rect(sx - 8, GROUND_Y - 6, 16, 1, U("#b8801c"));
    st.rect(sx - 1, GROUND_Y - 7, 2, 3, GOLD);
    st.rect(sx - 8, GROUND_Y, 16, 1, CONTACT_SHADOW);

    if (d.phase >= 1 && d.phase <= 3) {
      const ix = Math.round(d.x);
      if (d.phase >= 2) this._drawBeam(ix, GROUND_Y - 6, this.rarity, d.beamGrow, t, 0);
      this._drawGroundShadow(ix, GROUND_Y - 2);
      const bob = d.phase === 2 && this._animate ? Math.round(Math.sin(t * 5) * 1.5) : 0;
      const iy = Math.round(GROUND_Y - 18 - d.z + bob);
      this._drawIcon(getSliceIcon(this.selectedItem, 16), ix - 8, iy, this.enhance, this.elemU32.get(this.selectedItem)!, t);
      if (d.phase === 3 && hero.x - d.x <= MAGNET_RANGE_EQUIP) {
        const rp = this._ramp(this.rarity);
        for (let x = ix + 6; x < hero.x - 4; x += 3) st.pset(x, iy + 8 + ((x >> 1) & 1), withAlpha(rp.glint, 0.6));
      }
    }

    // Magnet range indicator (44 px) while the hero approaches
    if (d.phase === 3) {
      const rp = this._ramp(this.rarity);
      for (let i = 0; i < 40; i += 2) {
        const a = (i / 40) * Math.PI * 2;
        st.pset(hero.x + Math.cos(a) * MAGNET_RANGE_EQUIP, GROUND_Y + Math.sin(a) * 6, withAlpha(rp.lit, 0.5));
      }
    }

    // Hero
    if (this.player) {
      const bob = hero.walking && this._animate ? Math.floor(hero.t * 10) & 1 : 0;
      st.rect(Math.round(hero.x) - 5, GROUND_Y - 1, 10, 2, CONTACT_SHADOW);
      st.blit(this.player, Math.round(hero.x) - 8, GROUND_Y - 22 - bob);
    }

    // Collect burst: white flash, snapping ring, star sparks
    if (this.burst.active) {
      const b = this.burst;
      const rp = this._ramp(this.rarity);
      if (b.t < 0.07) st.fillEllipse(b.x, b.y, 4, 4, withAlpha(WHITE, this.settings.reducedFlash ? 0.5 : 1));
      const u1 = Math.min(1, b.t / 0.32);
      const r1 = 3 + 18 * (1 - Math.pow(2, -10 * u1));
      if (u1 < 1) {
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          st.pset(b.x + Math.cos(a) * r1, b.y + Math.sin(a) * r1 * 0.8, withAlpha(u1 < 0.3 ? WHITE : rp.glint, 1.2 - u1));
        }
      }
      const sparkMul = this.settings.qualityTier === "off" ? 0 : Math.max(this._particleMul, 0.4);
      const sparks = this.settings.reducedMotion ? 0 : Math.round(8 * sparkMul);
      for (let i = 0; i < sparks; i++) {
        const a = (i / sparks) * Math.PI * 2 + 0.3;
        const dist = 24 * (1 - Math.exp(-5 * b.t));
        const k = 1 - b.t / 0.9;
        const px = b.x + Math.cos(a) * dist;
        const py = b.y + Math.sin(a) * dist * 0.8 + 6 * b.t * b.t;
        st.pset(px, py, withAlpha(i & 1 ? rp.lit : WHITE, k));
        if (i % 3 === 0) {
          const g = withAlpha(rp.glint, k * 0.7);
          st.pset(px + 1, py, g);
          st.pset(px - 1, py, g);
          st.pset(px, py + 1, g);
          st.pset(px, py - 1, g);
        }
      }
    }

    // Floating item-name label
    if (this.label.active) {
      const L = this.label;
      const rise = this._animate ? Math.round(26 * (1 - Math.exp(-3 * L.t))) : 6;
      const a = L.t < 1 ? 1 : Math.max(0, 1 - (L.t - 1) / 0.3);
      const txt = this.pickLabels.get(this.selectedItem)!;
      const col = U(RARITY_SPECS[this.rarity].color);
      const x = Math.min(236 - (this._textWidth(txt, "mini") >> 1), L.x);
      this._text(st, txt, x, L.y - rise, withAlpha(col, a), withAlpha(INK, a), "mini", 1, 1);
    }
  }

  private _chip(s: string, col: number) {
    const w = this._textWidth(s, "mini");
    this.chipX -= w;
    this._text(this.stage, s, this.chipX, 4, col, INK, "mini");
    this.chipX -= 6;
  }

  private _drawHeaderStatus() {
    this._text(this.stage, "G6 · VẬT PHẨM · KHUNG PHẨM CHẤT · LOOT", 5, 4, GOLD, INK, "mini");
    const spec = RARITY_SPECS[this.rarity];
    const q = this.settings.qualityTier;
    const tierLab = q === "high" ? "CAO" : q === "medium" ? "VỪA" : q === "low" ? "THẤP" : "TẮT";
    this.chipX = 474;
    if (this.settings.reducedMotion) this._chip("GIẢM CHUYỂN ĐỘNG", U("#78f9ff"));
    if (this.settings.reducedFlash) this._chip("GIẢM CHỚP", U("#78f9ff"));
    this._chip(tierLab, TEXT_MAIN);
    this._chip(this.plusLabels[this.enhance], GOLD);
    this._chip(spec.short, U(spec.color));
  }

  private _drawBanner() {
    const st = this.stage;
    const b = this.banner;
    const w = 272;
    const h = 46;
    const animate = this._animate;
    const pop = animate ? Math.min(1, b.t / 0.12) : 1;
    const hh = Math.max(4, Math.round(h * pop));
    const shake = animate && this.settings.screenShake !== false && b.t < 0.36 ? (Math.floor(b.t * 6) & 1 ? 1 : -1) : 0;
    const x = 240 - w / 2 + shake;
    const y = 120 - hh / 2;
    const fadeOut = b.t > 2.3 ? Math.max(0, 1 - (b.t - 2.3) / 0.3) : 1;
    // Backdrop dim for contrast
    st.rect(0, 0, SLICE_VIEW_W, SLICE_VIEW_H, withAlpha(PANEL_DARK, 0.45 * fadeOut));
    st.rect(x, y, w, hh, withAlpha(U("#1a0a12"), 0.97 * fadeOut));
    // Border: 2 px rose + inner gold line; blinks ≤ 2 Hz unless reduced flash / motion
    const blinkOn = this.settings.reducedFlash || !animate ? true : Math.floor(b.t * 4) % 2 === 0;
    const border = withAlpha(blinkOn ? U("#ff6b85") : U("#a31535"), fadeOut);
    st.rect(x, y, w, 2, border);
    st.rect(x, y + hh - 2, w, 2, border);
    st.rect(x, y, 2, hh, border);
    st.rect(x + w - 2, y, 2, hh, border);
    st.rect(x + 3, y + 3, w - 6, 1, withAlpha(GOLD, 0.7 * fadeOut));
    if (pop < 1) return;
    // Bag icon with red "!" badge
    const bx = x + 10;
    const by = y + 12;
    st.rect(bx + 2, by, 12, 3, withAlpha(U("#8c5530"), fadeOut));
    st.rect(bx, by + 3, 16, 14, withAlpha(U("#633620"), fadeOut));
    st.rect(bx, by + 3, 16, 2, withAlpha(U("#b8801c"), fadeOut));
    st.rect(bx + 6, by + 8, 4, 3, withAlpha(GOLD, fadeOut));
    st.rect(bx + 12, by - 3, 6, 7, withAlpha(U("#ff3b5c"), fadeOut));
    this._text(st, "!", bx + 15, by - 2, withAlpha(WHITE, fadeOut), 0, "mini", 1, 1);
    // Headline (big ×2, white on near-black ≈ 19:1) + hint (gold ≈ 14:1)
    const tx = x + 36 + (w - 40) / 2;
    this._text(st, BAG_FULL_TEXT, tx, y + 9, withAlpha(WHITE, fadeOut), withAlpha(INK, fadeOut), "big", 2, 1);
    this._text(st, BAG_FULL_HINT, tx, y + 33, withAlpha(GOLD, fadeOut), withAlpha(INK, fadeOut), "mini", 1, 1);
  }
}
