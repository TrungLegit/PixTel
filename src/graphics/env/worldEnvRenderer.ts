import { MAP_CATALOG } from "../../data/maps";
import type { MapId } from "../../data/types";
import { TILE_SIZE } from "../../data/worldConfig";
import type { QualityTier } from "../../dev/previewTypes";
import type { ColorRestorationSystem } from "../colorRestoration";
import { vnCanvasFont } from "../../vfx/vnCanvasFont";
import { PixelBuf, band, clamp, hexToU32, rgba } from "../pixelCraft";

const VIEW_W = 480;
const VIEW_H = 270;

export type WorldHazardKind =
  | "moss_pool"
  | "acid_pool"
  | "flame_trail"
  | "bleach_zone"
  | "null_frost"
  | "chroma_bloom";

export interface BiomeWeatherSpec {
  readonly id: MapId;
  readonly badgeText: string;
  readonly accentHex: string;
  readonly badgeBgHex: string;
  readonly particleHexA: string;
  readonly particleHexB: string;
  readonly glowHex: string;
  readonly motionKind: "fall" | "float" | "rise";
}

export const BIOME_ENV_SPECS: Readonly<Record<MapId, BiomeWeatherSpec>> = {
  town: {
    id: "town",
    badgeText: "THÀNH AN TOÀN · CHỢ & LÒ RÈN",
    accentHex: "#ffe066",
    badgeBgHex: "#2e2412",
    particleHexA: "#ffd2e8",
    particleHexB: "#fff4b8",
    glowHex: "#ffe066",
    motionKind: "float",
  },
  meadow: {
    id: "meadow",
    badgeText: "BÃI FARM · KHỞI ĐẦU LV 1–5",
    accentHex: "#70f0b4",
    badgeBgHex: "#143d2a",
    particleHexA: "#e8ff78",
    particleHexB: "#68e866",
    glowHex: "#a8ff66",
    motionKind: "float",
  },
  quartz: {
    id: "quartz",
    badgeText: "LÃNH ĐỊA PHA LÊ · LV 5–10",
    accentHex: "#5ef2ff",
    badgeBgHex: "#122b3d",
    particleHexA: "#9af6ff",
    particleHexB: "#ffffff",
    glowHex: "#5ef2ff",
    motionKind: "float",
  },
  amber: {
    id: "amber",
    badgeText: "RỪNG HỔ PHÁCH · LV 10–15",
    accentHex: "#ff9944",
    badgeBgHex: "#3b1c0e",
    particleHexA: "#ffaa33",
    particleHexB: "#ffe680",
    glowHex: "#ff8822",
    motionKind: "rise",
  },
  ruins: {
    id: "ruins",
    badgeText: "KHU NGUY HIỂM · TÀN TÍCH LV 15–22",
    accentHex: "#c266ff",
    badgeBgHex: "#2a1242",
    particleHexA: "#d896ff",
    particleHexB: "#5ef2ff",
    glowHex: "#c266ff",
    motionKind: "float",
  },
  marsh: {
    id: "marsh",
    badgeText: "ĐẦM LẦY ĐỘC · LV 18–26",
    accentHex: "#66ff88",
    badgeBgHex: "#12361f",
    particleHexA: "#94ff88",
    particleHexB: "#d2ff8a",
    glowHex: "#44ee88",
    motionKind: "float",
  },
  beach: {
    id: "beach",
    badgeText: "BÃI BIỂN LƯU LY · LV 22–30",
    accentHex: "#4be8ff",
    badgeBgHex: "#123240",
    particleHexA: "#b8f8ff",
    particleHexB: "#ffe896",
    glowHex: "#4be8ff",
    motionKind: "float",
  },
  ice_cave: {
    id: "ice_cave",
    badgeText: "HANG BĂNG TĨNH · LV 26–35",
    accentHex: "#9ae6ff",
    badgeBgHex: "#122742",
    particleHexA: "#e6fbff",
    particleHexB: "#84d4ff",
    glowHex: "#78e0ff",
    motionKind: "fall",
  },
  volcano: {
    id: "volcano",
    badgeText: "VÙNG CỰC NGUY HIỂM · LV 32–42",
    accentHex: "#ff5533",
    badgeBgHex: "#3d1114",
    particleHexA: "#ff6622",
    particleHexB: "#ffdd55",
    glowHex: "#ff5522",
    motionKind: "rise",
  },
};

export const WORLD_TRANSITION_WIPE_SEC = 0.65;
export const WORLD_TRANSITION_CROSSFADE_SEC = 0.2;

export function getMapTransitionDurationSec(
  qualityTier: QualityTier,
  reducedMotion: boolean
): number {
  return reducedMotion || qualityTier === "off"
    ? WORLD_TRANSITION_CROSSFADE_SEC
    : WORLD_TRANSITION_WIPE_SEC;
}

export function getWeatherDensityBudget(
  qualityTier: QualityTier,
  reducedMotion: boolean
): number {
  if (reducedMotion || qualityTier === "off") return 0;
  if (qualityTier === "low") return 5;
  if (qualityTier === "medium") return 12;
  return 24;
}

interface HazardVisualSpec {
  readonly rimHex: string;
  readonly darkHex: string;
  readonly midHex: string;
  readonly litHex: string;
  readonly bubbleHex: string;
  readonly warningTickHex: string;
  readonly glowHex: string;
}

const HAZARD_SPECS: Record<WorldHazardKind, HazardVisualSpec> = {
  moss_pool: {
    rimHex: "#a8ff66",
    darkHex: "#154728",
    midHex: "#248f48",
    litHex: "#5ce07a",
    bubbleHex: "#e6ff9e",
    warningTickHex: "#ffdd55",
    glowHex: "#70f0b4",
  },
  acid_pool: {
    rimHex: "#c8ff4d",
    darkHex: "#1c4d14",
    midHex: "#36ad2a",
    litHex: "#86f54c",
    bubbleHex: "#f4ffaa",
    warningTickHex: "#ffee44",
    glowHex: "#8aff52",
  },
  flame_trail: {
    rimHex: "#ffaa33",
    darkHex: "#54130a",
    midHex: "#c73514",
    litHex: "#ff7224",
    bubbleHex: "#fff294",
    warningTickHex: "#ffdd55",
    glowHex: "#ff8833",
  },
  bleach_zone: {
    rimHex: "#f1f5f9",
    darkHex: "#2d3240",
    midHex: "#5d6578",
    litHex: "#9aa5b8",
    bubbleHex: "#ffffff",
    warningTickHex: "#cbd5e1",
    glowHex: "#cfd8e6",
  },
  null_frost: {
    rimHex: "#8ce8ff",
    darkHex: "#17254d",
    midHex: "#2a63a8",
    litHex: "#6cb8ff",
    bubbleHex: "#e8fbff",
    warningTickHex: "#b266ff",
    glowHex: "#72bfff",
  },
  chroma_bloom: {
    rimHex: "#ff88dd",
    darkHex: "#42114a",
    midHex: "#a32888",
    litHex: "#ff66c4",
    bubbleHex: "#fff3b0",
    warningTickHex: "#5ef2ff",
    glowHex: "#ff88f2",
  },
};

interface BakedHazardSprite {
  readonly w: number;
  readonly h: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly colorFrames: readonly [
    HTMLCanvasElement,
    HTMLCanvasElement,
    HTMLCanvasElement,
    HTMLCanvasElement,
  ];
  readonly lightFrames: readonly [
    HTMLCanvasElement,
    HTMLCanvasElement,
    HTMLCanvasElement,
    HTMLCanvasElement,
  ];
}

const HAZARD_CACHE = new Map<string, BakedHazardSprite>();

function toMutedGreyU32(hexCol: string, alpha = 255): number {
  const col = hexToU32(hexCol);
  const r = col & 0xff;
  const g = (col >>> 8) & 0xff;
  const b = (col >>> 16) & 0xff;
  const lum = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
  const gr = clamp(Math.round(lum * 0.9 + 14), 0, 255);
  const gb = clamp(Math.round(lum * 0.96 + 18), 0, 255);
  return rgba(gr, gr, gb, alpha);
}

function getOrBakeHazardSprite(kind: WorldHazardKind, restored: boolean): BakedHazardSprite {
  const key = `${kind}:${restored ? "R" : "B"}`;
  const hit = HAZARD_CACHE.get(key);
  if (hit) return hit;

  const spec = HAZARD_SPECS[kind];
  const W = 32;
  const H = 20;
  const cx = 16;
  const cy = 10;
  const rx = 14.2;
  const ry = 8.4;

  const pick = (hexCol: string, alpha = 255) => {
    if (!restored) return toMutedGreyU32(hexCol, alpha);
    const u = hexToU32(hexCol);
    return rgba(u & 0xff, (u >>> 8) & 0xff, (u >>> 16) & 0xff, alpha);
  };

  const outInk = rgba(16, 12, 24, 245);
  const rimCol = pick(spec.rimHex, 245);
  const darkCol = pick(spec.darkHex, 215);
  const midCol = pick(spec.midHex, 228);
  const litCol = pick(spec.litHex, 240);
  const bubbleCol = pick(spec.bubbleHex);
  const warnCol = pick(spec.warningTickHex);
  const glowCol = pick(spec.glowHex);
  const ramp = new Uint32Array([darkCol, midCol, litCol]);

  const cFrames: HTMLCanvasElement[] = [];
  const lFrames: HTMLCanvasElement[] = [];

  for (let frame = 0; frame < 4; frame++) {
    const b = new PixelBuf(W, H);
    const l = new PixelBuf(W, H);

    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        const wobble = Math.sin(x * 0.45 + y * 0.35 + frame * 0.35) * 0.05;
        const d = Math.hypot(nx, ny) + wobble;
        if (d > 1.0) continue;

        if (d > 0.89) {
          b.pset(x, y, outInk);
          continue;
        }
        if (d > 0.77) {
          const seg = (Math.floor(Math.atan2(ny, nx) * 4 + frame * 0.75) & 1) === 0;
          b.pset(x, y, seg ? rimCol : warnCol);
          if (restored && seg) {
            l.pset(x, y, rgba(glowCol & 0xff, (glowCol >>> 8) & 0xff, (glowCol >>> 16) & 0xff, 90));
          }
          continue;
        }
        const lightVal = clamp(0.45 - nx * 0.25 - ny * 0.32 + (0.77 - d) * 0.16);
        b.pset(x, y, ramp[band(lightVal, ramp.length, x, y, 0.2)]);
      }
    }

    b.line(8, 7, 13, 5, litCol);
    b.pset(9, 6, bubbleCol);

    const bx1 = 11 + ((frame * 2) % 7);
    const by1 = 11 - (frame % 3);
    const bx2 = 20 - ((frame * 2) % 5);
    const by2 = 8 + ((frame + 1) % 3);

    if (kind === "flame_trail") {
      for (let i = 0; i < 3; i++) {
        const fx = 10 + i * 6 + ((frame + i) & 1);
        const fy = 10 - ((frame + i) % 3);
        b.pset(fx, fy, warnCol);
        b.pset(fx, fy - 1, bubbleCol);
        if (restored) l.pset(fx, fy - 1, rgba(255, 210, 110, 140));
      }
    } else if (kind === "bleach_zone") {
      b.line(12 + (frame & 1), 8, 19 + (frame & 1), 11, bubbleCol);
      b.pset(bx1, by1, bubbleCol);
      b.pset(bx2, by2, rimCol);
    } else {
      if (frame < 3) {
        b.rect(bx1, by1, 2, 2, rimCol);
        b.pset(bx1, by1, bubbleCol);
      } else {
        b.pset(bx1 - 1, by1, bubbleCol);
        b.pset(bx1 + 2, by1, bubbleCol);
        b.pset(bx1, by1 - 1, rimCol);
        b.pset(bx1, by1 + 2, rimCol);
      }
      b.pset(bx2, by2, bubbleCol);
      if (restored) {
        l.pset(bx1, by1, rgba(glowCol & 0xff, (glowCol >>> 8) & 0xff, (glowCol >>> 16) & 0xff, 120));
      }
    }

    cFrames.push(b.toCanvas());
    lFrames.push(l.toCanvas());
  }

  const baked: BakedHazardSprite = {
    w: W,
    h: H,
    anchorX: cx,
    anchorY: cy,
    colorFrames: [cFrames[0], cFrames[1], cFrames[2], cFrames[3]],
    lightFrames: [lFrames[0], lFrames[1], lFrames[2], lFrames[3]],
  };
  HAZARD_CACHE.set(key, baked);
  return baked;
}

const WEATHER_SLOTS = 24;
const TRANS_MASK_W = 240;
const TRANS_MASK_H = 135;

/**
 * G8 Batch World Environment Renderer for all 9 game maps (`town` -> `volcano`).
 * Handles:
 *  - Pre-baked 4-frame bordered ground hazard sprites (`0 fillRect` loops)
 *  - Zero-GC 24-slot biome ambient weather particles filtered to restored tiles
 *  - 650 ms 3-phase Iris Diamond Pixel Wipe + 2-tier Vietnamese Map Plaque (or 200 ms Reduced Motion fallback)
 */
export class WorldEnvRenderer {
  private readonly wx = new Float32Array(WEATHER_SLOTS);
  private readonly wy = new Float32Array(WEATHER_SLOTS);
  private readonly wvx = new Float32Array(WEATHER_SLOTS);
  private readonly wvy = new Float32Array(WEATHER_SLOTS);
  private readonly wPhase = new Float32Array(WEATHER_SLOTS);
  private readonly wKind = new Uint8Array(WEATHER_SLOTS);
  private initializedWeather = false;
  private lastMapId: MapId | null = null;

  private transMaskCanvas: HTMLCanvasElement | null = null;
  private transMaskCtx: CanvasRenderingContext2D | null = null;
  private transMaskImg: ImageData | null = null;
  private transMaskU32: Uint32Array | null = null;

  private _ensureWeatherInit(): void {
    if (this.initializedWeather) return;
    this.initializedWeather = true;
    for (let i = 0; i < WEATHER_SLOTS; i++) {
      this.wx[i] = ((i * 73 + 19) % VIEW_W);
      this.wy[i] = ((i * 59 + 11) % VIEW_H);
      this.wPhase[i] = (i * 1.13) % (Math.PI * 2);
      this.wKind[i] = i % 3;
      this.wvx[i] = (i & 1 ? 1 : -1) * (6 + (i % 5) * 1.8);
      this.wvy[i] = 4 + (i % 4) * 2.2;
    }
  }

  private _ensureTransitionBuffer(): boolean {
    if (this.transMaskU32) return true;
    if (typeof document === "undefined") return false;
    const c = document.createElement("canvas");
    c.width = TRANS_MASK_W;
    c.height = TRANS_MASK_H;
    const ctx = c.getContext("2d");
    if (!ctx) return false;
    ctx.imageSmoothingEnabled = false;
    const img = ctx.createImageData(TRANS_MASK_W, TRANS_MASK_H);
    this.transMaskCanvas = c;
    this.transMaskCtx = ctx;
    this.transMaskImg = img;
    this.transMaskU32 = new Uint32Array(img.data.buffer);
    return true;
  }

  update(
    dt: number,
    mapId: MapId,
    qualityTier: QualityTier,
    reducedMotion: boolean
  ): void {
    this._ensureWeatherInit();
    if (this.lastMapId !== mapId) {
      this.lastMapId = mapId;
    }
    const count = getWeatherDensityBudget(qualityTier, reducedMotion);
    if (count <= 0) return;

    const spec = BIOME_ENV_SPECS[mapId] ?? BIOME_ENV_SPECS.meadow;
    for (let i = 0; i < count; i++) {
      this.wPhase[i] += dt * (spec.motionKind === "rise" ? 2.4 : 1.7);
      const sway = Math.sin(this.wPhase[i]) * 5.5;
      this.wx[i] += (this.wvx[i] + sway) * dt;
      if (spec.motionKind === "rise") {
        this.wy[i] -= (this.wvy[i] * 1.35 + 4) * dt;
      } else if (spec.motionKind === "fall") {
        this.wy[i] += (this.wvy[i] * 1.55 + 6) * dt;
      } else {
        this.wy[i] += Math.sin(this.wPhase[i] * 0.8 + i) * 7 * dt;
      }

      if (this.wx[i] < -8) this.wx[i] += VIEW_W + 16;
      if (this.wx[i] > VIEW_W + 8) this.wx[i] -= VIEW_W + 16;
      if (this.wy[i] < -8) this.wy[i] += VIEW_H + 16;
      if (this.wy[i] > VIEW_H + 8) this.wy[i] -= VIEW_H + 16;
    }
  }

  drawHazard(
    ctx: CanvasRenderingContext2D,
    kind: WorldHazardKind,
    sx: number,
    sy: number,
    radius: number,
    time: number,
    uid: number,
    restored: boolean,
    qualityTier: QualityTier,
    reducedFlash: boolean,
    allowDecorMotion: boolean
  ): void {
    const baked = getOrBakeHazardSprite(kind, restored);
    const frameIdx = allowDecorMotion ? Math.floor(time * 5 + (uid & 3)) & 3 : 0;
    const scale = Math.max(0.7, (radius * 0.65) / 14);
    const dw = Math.max(1, Math.round(baked.w * scale));
    const dh = Math.max(1, Math.round(baked.h * scale));
    const dx = Math.round(sx - baked.anchorX * scale);
    const dy = Math.round(sy - baked.anchorY * scale);

    ctx.drawImage(baked.colorFrames[frameIdx], 0, 0, baked.w, baked.h, dx, dy, dw, dh);
    if (restored && qualityTier !== "off" && qualityTier !== "low" && !reducedFlash) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.65;
      ctx.drawImage(baked.lightFrames[frameIdx], 0, 0, baked.w, baked.h, dx, dy, dw, dh);
      ctx.restore();
    }
  }

  drawWeather(
    ctx: CanvasRenderingContext2D,
    mapId: MapId,
    camX: number,
    camY: number,
    colorSys: Pick<ColorRestorationSystem, "isWorldPosRestored">,
    qualityTier: QualityTier,
    reducedMotion: boolean,
    reducedFlash: boolean
  ): void {
    const count = getWeatherDensityBudget(qualityTier, reducedMotion);
    if (count <= 0) return;
    this._ensureWeatherInit();
    const spec = BIOME_ENV_SPECS[mapId] ?? BIOME_ENV_SPECS.meadow;
    const isSafe = Boolean(MAP_CATALOG[mapId]?.safeZone);

    for (let i = 0; i < count; i++) {
      const sx = Math.round(this.wx[i]);
      const sy = Math.round(this.wy[i]);
      const wx = sx + camX;
      const wy = sy + camY;
      if (!isSafe && !colorSys.isWorldPosRestored(wx, wy)) continue;

      const k = this.wKind[i];
      if (k === 2 && !reducedFlash && qualityTier === "high") {
        const blink = 0.45 + 0.55 * Math.sin(this.wPhase[i] * 1.4);
        ctx.save();
        ctx.globalAlpha = blink;
        ctx.fillStyle = spec.glowHex;
        ctx.fillRect(sx, sy, 2, 2);
        ctx.restore();
      } else {
        ctx.fillStyle = k === 0 ? spec.particleHexA : spec.particleHexB;
        ctx.fillRect(sx, sy, k === 1 ? 2 : 1, k === 1 ? 1 : 2);
      }
    }
  }

  drawTransitionOverlay(
    ctx: CanvasRenderingContext2D,
    mapId: MapId,
    mapName: string,
    remainingSec: number,
    totalSec: number,
    focusScreenX: number,
    focusScreenY: number,
    qualityTier: QualityTier,
    reducedMotion: boolean
  ): void {
    if (remainingSec <= 0 || totalSec <= 0) return;
    const elapsedMs = clamp(totalSec - remainingSec, 0, totalSec) * 1000;
    const spec = BIOME_ENV_SPECS[mapId] ?? BIOME_ENV_SPECS.meadow;
    const useCrossfade = reducedMotion || qualityTier === "off" || totalSec <= 0.25;

    if (useCrossfade) {
      const durMs = totalSec * 1000;
      const alpha =
        elapsedMs < durMs * 0.3
          ? elapsedMs / (durMs * 0.3)
          : elapsedMs <= durMs * 0.7
            ? 1
            : clamp(1 - (elapsedMs - durMs * 0.7) / (durMs * 0.3));
      ctx.save();
      ctx.fillStyle = "#080a16";
      ctx.globalAlpha = alpha * 0.96;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
      if (elapsedMs >= durMs * 0.18 && elapsedMs <= durMs * 0.85) {
        this._drawTransitionPlaque(ctx, mapName, spec, clamp(alpha, 0.4, 1));
      }
      return;
    }

    // 3-phase 650 ms Diamond Pixel Iris Wipe
    if (elapsedMs >= 200 && elapsedMs <= 450) {
      ctx.fillStyle = "#080a16";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const u = (elapsedMs - 200) / 250;
      const fadeIn = u < 0.18 ? u / 0.18 : u > 0.85 ? (1 - u) / 0.15 : 1;
      this._drawTransitionPlaque(ctx, mapName, spec, clamp(fadeIn, 0.4, 1));
      return;
    }

    if (!this._ensureTransitionBuffer() || !this.transMaskU32 || !this.transMaskCtx || !this.transMaskImg || !this.transMaskCanvas) {
      ctx.fillStyle = "rgba(8, 10, 22, 0.92)";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      this._drawTransitionPlaque(ctx, mapName, spec, 1);
      return;
    }

    const closing = elapsedMs < 200;
    const p = closing ? elapsedMs / 200 : (elapsedMs - 450) / 200;
    const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const openNorm = closing ? 1 - eased : eased;
    const fx = clamp(focusScreenX, 16, VIEW_W - 16) * 0.5;
    const fy = clamp(focusScreenY - 8, 16, VIEW_H - 16) * 0.5;
    const radius = openNorm * (TRANS_MASK_W * 0.85 + TRANS_MASK_H * 0.95);
    const rimLo = Math.max(0, radius - 2.5);
    const darkU32 = rgba(8, 10, 22, 255);
    const rimU32 = hexToU32(spec.accentHex);
    const glintU32 = hexToU32("#5ef2ff");
    const u32 = this.transMaskU32;

    for (let y = 0; y < TRANS_MASK_H; y++) {
      const dy = Math.abs(y + 0.5 - fy) * 1.18;
      const row = y * TRANS_MASK_W;
      for (let x = 0; x < TRANS_MASK_W; x++) {
        const d = Math.abs(x + 0.5 - fx) + dy;
        if (d > radius) {
          u32[row + x] = darkU32;
        } else if (d > rimLo && radius > 3) {
          u32[row + x] = ((x + y) & 1) === 0 ? rimU32 : glintU32;
        } else {
          u32[row + x] = 0;
        }
      }
    }

    this.transMaskCtx.putImageData(this.transMaskImg, 0, 0);
    ctx.drawImage(this.transMaskCanvas, 0, 0, VIEW_W, VIEW_H);
  }

  private _drawTransitionPlaque(
    ctx: CanvasRenderingContext2D,
    mapName: string,
    spec: BiomeWeatherSpec,
    alpha: number
  ): void {
    const title = mapName.toUpperCase();
    const loadLabel = "ĐANG MỞ CỔNG...";
    const titleM = vnCanvasFont.measure(title, "big", 1);
    const badgeM = vnCanvasFont.measure(spec.badgeText, "mini", 1);
    const loadM = vnCanvasFont.measure(loadLabel, "mini", 1);
    const pillW = badgeM.width + 12;
    const boxW = Math.max(256, Math.max(titleM.width + 24, pillW + loadM.width + 36));
    const boxH = 62;
    const bx = Math.round((VIEW_W - boxW) * 0.5);
    const by = Math.round((VIEW_H - boxH) * 0.5);

    ctx.save();
    ctx.globalAlpha = alpha;
    // PA-A wood-bronze pixel frame
    ctx.fillStyle = "#100c18";
    ctx.fillRect(bx - 1, by - 1, boxW + 2, boxH + 2);
    ctx.fillStyle = "#141122";
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.fillStyle = "#7c583c";
    ctx.fillRect(bx, by, boxW, 2);
    ctx.fillRect(bx, by + boxH - 2, boxW, 2);
    ctx.fillStyle = spec.accentHex;
    ctx.fillRect(bx + 2, by + 2, boxW - 4, 1);

    vnCanvasFont.draw(ctx, title, Math.round(VIEW_W / 2 - titleM.width / 2), by + 11, {
      font: "big",
      color: "#f4f6ff",
      outline: "#100c18",
    });

    const subW = pillW + 10 + loadM.width;
    const sx = Math.round(VIEW_W / 2 - subW / 2);
    const py = by + 35;
    ctx.fillStyle = spec.badgeBgHex;
    ctx.fillRect(sx, py, pillW, 13);
    ctx.fillStyle = spec.accentHex;
    ctx.fillRect(sx, py, pillW, 1);
    ctx.fillRect(sx, py + 12, pillW, 1);
    vnCanvasFont.draw(ctx, spec.badgeText, sx + 6, py + 3, {
      font: "mini",
      color: spec.accentHex,
      outline: null,
    });
    vnCanvasFont.draw(ctx, loadLabel, sx + pillW + 10, py + 3, {
      font: "mini",
      color: "#c7c9dc",
      outline: null,
    });
    ctx.restore();
  }
}

export { TILE_SIZE as WORLD_ENV_TILE_SIZE };
