import type { ResourceNodeDef } from "../data/types";
import { createSafeCanvas, isCanvasDrawable, releaseCanvas } from "../vfx/graphicsSafety";
import { rasterText, textWidth } from "../vfx/pixelfx/core/font.js";
import {
  PixelBuf,
  clamp,
  drawCrystalSpire,
  fbm,
  hexToU32,
  hueRamp,
  hueRampFromHex,
  mixU32,
  rgba,
  rockHeight,
} from "./pixelCraft";
import {
  buildHoverRimCanvasFromPixels,
  drawFacetedGem,
  drawGroundedShadow,
  drawInteractFocusReticle,
  type InteractFocusMode,
} from "./interactHighlight";

export type MineKind = ResourceNodeDef["kind"];
export type MinePhase = "intact" | "regen_low" | "regen_mid" | "regen_high";
export type LorePhase = "unread" | "read";
export type TrialPhase = "ready" | "active" | "completed";
export type NoticeBoardPhase = "unread" | "read";

export interface BakedEnvSprite {
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  colorCanvas: HTMLCanvasElement;
  lightCanvas: HTMLCanvasElement;
  rimCanvas: HTMLCanvasElement;
  whiteCanvas: HTMLCanvasElement;
}

export interface LightDrawCollector {
  push(img: HTMLCanvasElement, dx: number, dy: number, alpha: number, dw?: number, dh?: number): void;
}

const mineCache = new Map<string, BakedEnvSprite>();
const loreCache = new Map<string, BakedEnvSprite>();
const trialCache = new Map<string, BakedEnvSprite>();
const classAltarCache = new Map<number, BakedEnvSprite>();
const noticeBoardCache = new Map<string, BakedEnvSprite>();
const plaqueCache = new Map<string, { canvas: HTMLCanvasElement; tw: number }>();
const MAX_PLAQUE_CACHE = 64;
let noticeUnreadBadgeGold: HTMLCanvasElement | null = null;
let noticeUnreadBadgeWhite: HTMLCanvasElement | null = null;

function drawEnvLight(
  ctx: CanvasRenderingContext2D,
  lightCanvas: HTMLCanvasElement,
  dx: number,
  dy: number,
  alpha: number,
  lightBatch?: LightDrawCollector
): void {
  if (!isCanvasDrawable(lightCanvas)) return;
  if (lightBatch) {
    lightBatch.push(lightCanvas, dx, dy, alpha);
    return;
  }
  const prevComp = ctx.globalCompositeOperation;
  const prevAlpha = ctx.globalAlpha;
  if (prevComp !== "lighter") ctx.globalCompositeOperation = "lighter";
  if (prevAlpha !== alpha) ctx.globalAlpha = alpha;
  ctx.drawImage(lightCanvas, dx, dy);
  if (ctx.globalCompositeOperation !== prevComp) ctx.globalCompositeOperation = prevComp;
  if (ctx.globalAlpha !== prevAlpha) ctx.globalAlpha = prevAlpha;
}

function getNoticeUnreadBadge(gold: boolean): HTMLCanvasElement | null {
  if (gold && noticeUnreadBadgeGold && isCanvasDrawable(noticeUnreadBadgeGold)) return noticeUnreadBadgeGold;
  if (!gold && noticeUnreadBadgeWhite && isCanvasDrawable(noticeUnreadBadgeWhite)) return noticeUnreadBadgeWhite;
  const { canvas: c, ctx: g } = createSafeCanvas(8, 9);
  if (!g) return null;
  g.fillStyle = "#080710";
  g.fillRect(0, 0, 8, 9);
  g.fillStyle = gold ? "#ffe066" : "#ffffff";
  g.fillRect(1, 1, 6, 7);
  g.fillStyle = "#080710";
  rasterText("!", "mini", (gx: number, gy: number) => g.fillRect(3 + gx, 2 + gy, 1, 1));
  if (gold) noticeUnreadBadgeGold = c;
  else noticeUnreadBadgeWhite = c;
  return c;
}

function addEnvLight(
  light: PixelBuf,
  gx: number,
  gy: number,
  colHex: string,
  radius: number,
  strength = 0.6
) {
  const rad = Math.max(2, Math.ceil(radius));
  const invRad = 1 / rad;
  const c = hexToU32(colHex);
  const cr = c & 0xff;
  const cg = (c >>> 8) & 0xff;
  const cb = (c >>> 16) & 0xff;
  for (let dy = -rad; dy <= rad; dy++) {
    const ny = dy * invRad;
    const ny2 = ny * ny;
    for (let dx = -rad; dx <= rad; dx++) {
      const px = Math.round(gx + dx);
      const py = Math.round(gy + dy);
      if (px < 0 || py < 0 || px >= light.w || py >= light.h) continue;
      const nx = dx * invRad;
      const d2 = nx * nx + ny2;
      if (d2 > 1) continue;
      const dist = Math.sqrt(d2);
      const k = (1 - dist) * (1 - dist) * strength;
      if (k <= 0.02) continue;
      const idx = py * light.w + px;
      const cur = light.px[idx];
      const nr = Math.min(255, (cur & 0xff) + Math.round(cr * k));
      const ng = Math.min(255, ((cur >>> 8) & 0xff) + Math.round(cg * k));
      const nb = Math.min(255, ((cur >>> 16) & 0xff) + Math.round(cb * k));
      light.px[idx] = rgba(nr, ng, nb, 255);
    }
  }
}

function finalizeEnvSprite(
  color: PixelBuf,
  light: PixelBuf,
  anchorX: number,
  anchorY: number,
  rimHex: string
): BakedEnvSprite {
  const lPx = light.px;
  for (let i = 0; i < lPx.length; i++) {
    const px = lPx[i];
    const r = px & 255;
    const g = (px >>> 8) & 255;
    const b = (px >>> 16) & 255;
    const a = r > g ? (r > b ? r : b) : (g > b ? g : b);
    if (a === 0) {
      lPx[i] = 0;
    } else {
      const inv = 255 / a;
      lPx[i] =
        ((a << 24) |
          (Math.min(255, (b * inv + 0.5) | 0) << 16) |
          (Math.min(255, (g * inv + 0.5) | 0) << 8) |
          Math.min(255, (r * inv + 0.5) | 0)) >>>
        0;
    }
  }
  return {
    w: color.w,
    h: color.h,
    anchorX,
    anchorY,
    colorCanvas: color.toCanvas(),
    lightCanvas: light.toCanvas(),
    rimCanvas: buildHoverRimCanvasFromPixels(color.px, color.w, color.h, rimHex),
    whiteCanvas: color.toWhiteCanvas(),
  };
}

// =========================================================================
// 1. RESOURCE MINES (4 Kinds + Intact / Hover-Damaged / Depleted Regen)
// =========================================================================

interface MineThemeSpec {
  stoneHue: number;
  stoneSat: number;
  stoneLMin: number;
  stoneLMax: number;
  accentHex: string;
  secondaryHex: string;
}

const MINE_THEMES: Record<MineKind, MineThemeSpec> = {
  iron_vein: {
    stoneHue: 218,
    stoneSat: 0.16,
    stoneLMin: 0.18,
    stoneLMax: 0.5,
    accentHex: "#c8d6eb",
    secondaryHex: "#ffe066",
  },
  quartz_cluster: {
    stoneHue: 196,
    stoneSat: 0.24,
    stoneLMin: 0.17,
    stoneLMax: 0.48,
    accentHex: "#38e8ff",
    secondaryHex: "#ffffff",
  },
  amber_crystal: {
    stoneHue: 20,
    stoneSat: 0.24,
    stoneLMin: 0.15,
    stoneLMax: 0.44,
    accentHex: "#ff9933",
    secondaryHex: "#ffe066",
  },
  void_crystal: {
    stoneHue: 266,
    stoneSat: 0.28,
    stoneLMin: 0.12,
    stoneLMax: 0.4,
    accentHex: "#b266ff",
    secondaryHex: "#ff66d8",
  },
};

function buildPa1Mine(kind: MineKind, phase: MinePhase, frameIdx: number): BakedEnvSprite {
  const W = 28;
  const H = 26;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const spec = MINE_THEMES[kind];
  const frame = frameIdx & 1;
  const depleted = phase !== "intact";
  const regenLevel = phase === "regen_high" ? 3 : phase === "regen_mid" ? 2 : phase === "regen_low" ? 1 : 4;

  const stone = hueRamp(4, {
    hue: spec.stoneHue,
    sat: depleted ? spec.stoneSat * 0.65 : spec.stoneSat,
    lightMin: spec.stoneLMin,
    lightMax: spec.stoneLMax,
  });
  const oreRamp = hueRampFromHex(spec.accentHex, 5, { span: 0.52, shift: 18, satBoost: 0.14 });
  const wood = hueRamp(4, { hue: 28, sat: 0.62, lightMin: 0.18, lightMax: 0.54 });
  const out = hexToU32("#0f0c18");
  const white = hexToU32("#ffffff");
  const seed = kind.charCodeAt(0) * 37 + 11;

  // Mined crater rim or rocky ore bed (y 14..23, x 3..24)
  for (let y = 14; y <= 23; y++) {
    const ny = (y + 0.5 - 18.5) / 4.4;
    const ny2 = ny * ny;
    const cNy = (y + 0.5 - 18) / 2.2;
    const cNy2 = cNy * cNy;
    for (let x = 3; x <= 24; x++) {
      const nx = (x + 0.5 - 14) / 10.2;
      const d = Math.sqrt(nx * nx + ny2) + (fbm(x * 0.26, y * 0.26, 2, seed) - 0.5) * 0.22;
      if (d > 1.0) continue;
      if (depleted) {
        const cNx = (x + 0.5 - 14) / 5.2;
        if (cNx * cNx + cNy2 < 0.64) {
          b.pset(x, y, stone[0]);
          continue;
        }
      }
      const h = rockHeight(x, y, seed, 0.25);
      const val = clamp(0.48 - nx * 0.24 - ny * 0.26 + (h - 0.5) * 0.48);
      b.pset(x, y, stone[clamp(Math.floor(val * stone.length), 0, stone.length - 1)]);
    }
  }

  // Timber mine pit marker & resting pickaxe shaft on left edge (visually separates mines from rocks!)
  if (kind === "iron_vein" || kind === "amber_crystal") {
    b.rect(4, 15, 2, 6, wood[1]);
    b.rect(3, 14, 4, 2, wood[2]);
    b.line(5, 19, 8, 12, wood[3]);
    b.line(6, 11, 10, 13, stone[3]);
    b.pset(10, 13, white);
  } else {
    b.pset(6, 20, oreRamp[depleted ? 1 : 3]);
    b.pset(21, 20, oreRamp[depleted ? 1 : 3]);
  }

  if (depleted) {
    // Regenerating crystal/ore sprout in center of mined pit!
    const sproutH = regenLevel === 1 ? 2 : regenLevel === 2 ? 4 : 7;
    drawCrystalSpire(b, 14, 19, 14, 19 - sproutH, 1.4 + regenLevel * 0.4, oreRamp, white);
    if (regenLevel >= 3) {
      drawCrystalSpire(b, 11, 20, 9, 16, 1.2, oreRamp, white);
      drawCrystalSpire(b, 17, 20, 19, 16, 1.2, oreRamp, white);
    }
    addEnvLight(light, 14, 18, spec.accentHex, 4 + regenLevel, 0.16 * regenLevel);
  } else if (kind === "iron_vein") {
    // High-relief faceted metallic steel nuggets + mineral facets + warm spark
    b.litEllipse(11, 14.5, 4.4, 3.8, oreRamp);
    b.litEllipse(17, 13.5, 4.6, 4.6, oreRamp);
    b.litEllipse(14, 10.5, 4.0, 3.6, oreRamp);
    drawFacetedGem(b, 14, 10.5, 2.5, 2.4, oreRamp, white, frame);
    drawFacetedGem(b, 17.5, 13.5, 2.2, 2.2, oreRamp, white, frame + 1);
    b.pset(frame === 0 ? 12 : 16, 9, white);
    b.pset(18, 12, white);
    b.pset(10, 13, hexToU32("#ffe066"));
    addEnvLight(light, 15, 13, spec.accentHex, 7.5, 0.46);
  } else if (kind === "void_crystal") {
    // Cracked obsidian fissure with hovering faceted void shards + drifting specks
    b.rect(10, 17, 8, 2, hexToU32("#291042"));
    const lift = frame === 0 ? 0 : -1;
    drawCrystalSpire(b, 10, 15 + lift, 8, 6 + lift, 2.2, oreRamp, white);
    drawCrystalSpire(b, 18, 15 + lift, 20, 7 + lift, 2.2, oreRamp, white);
    drawCrystalSpire(b, 14, 14 + lift, 14, 2 + lift, 3.2, oreRamp, white);
    drawFacetedGem(b, 14, 9 + lift, 2.0, 3.2, oreRamp, white, frame);
    b.pset(14, 17, hexToU32("#ff66d8"));
    b.pset(frame === 0 ? 10 : 18, 4 + lift, white);
    addEnvLight(light, 14, 11, spec.accentHex, 10.5, 0.74);
  } else {
    // Faceted multi-spire Quartz or molten Amber crystal crown with crisp mineral facets!
    drawCrystalSpire(b, 9, 18, 5, 7, 2.4, oreRamp, white);
    drawCrystalSpire(b, 19, 18, 23, 8, 2.4, oreRamp, white);
    drawCrystalSpire(b, 14, 17, 14, 2, 3.6, oreRamp, white);
    drawCrystalSpire(b, 17, 19, 20, 13, 2.0, oreRamp, white);
    drawFacetedGem(b, 14, 10, 2.4, 3.8, oreRamp, white, frame);
    b.pset(frame === 0 ? 13 : 6, frame === 0 ? 5 : 8, white);
    b.pset(frame === 0 ? 22 : 14, frame === 0 ? 9 : 3, white);
    if (kind === "amber_crystal") {
      b.line(10, 20, 16, 22, hexToU32("#ffaa33"));
      b.pset(13, 21, hexToU32("#ffe66b"));
    }
    addEnvLight(light, 14, 12, spec.accentHex, 10.5, 0.72);
  }

  b.smoothEdge();
  b.applyRimLight(oreRamp[4], depleted ? 0.08 : 0.26, 0.2);
  b.applySelout(mixU32(stone[0], out, 0.45), out, 0.34);
  return finalizeEnvSprite(b, light, 14, 22, spec.accentHex);
}

export function getPa1MineFrame(kind: MineKind, phase: MinePhase, frameIdx = 0): BakedEnvSprite {
  const f = phase === "intact" ? frameIdx & 1 : 0;
  const key = `${kind}|${phase}|${f}`;
  let spr = mineCache.get(key);
  if (!spr) {
    spr = buildPa1Mine(kind, phase, f);
    mineCache.set(key, spr);
  }
  return spr;
}

export function drawPa1MineNode(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    kind: MineKind;
    alive: boolean;
    hp: number;
    maxHp: number;
    hitFlash?: number;
    respawnTimer?: number;
    respawnSec?: number;
    focusMode?: InteractFocusMode;
    time: number;
    lightBatch?: LightDrawCollector;
  }
) {
  if (!ctx || !Number.isFinite(opts.x) || !Number.isFinite(opts.y)) return;
  const {
    kind,
    alive,
    hp,
    maxHp,
    hitFlash = 0,
    respawnTimer = 0,
    respawnSec = 30,
    focusMode = "none",
    time,
    lightBatch,
  } = opts;
  const safeTime = Number.isFinite(time) ? time : 0;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);

  let phase: MinePhase = "intact";
  if (!alive) {
    const ratio = clamp(1 - respawnTimer / Math.max(1, respawnSec), 0, 1);
    phase = ratio >= 0.68 ? "regen_high" : ratio >= 0.34 ? "regen_mid" : "regen_low";
  }

  const frameIdx = Math.floor(safeTime * 2.5) & 1;
  const spr = getPa1MineFrame(kind, phase, frameIdx);
  const jx = hitFlash > 0 ? ((Math.floor(safeTime * 60) & 1) === 0 ? -1 : 1) : 0;
  const dx = sx - spr.anchorX + jx;
  const dy = sy - spr.anchorY;

  drawGroundedShadow(ctx, sx, sy, alive ? 10 : 8.5, 2.5, alive ? 0.34 : 0.24);
  if (alive && focusMode !== "none" && isCanvasDrawable(spr.rimCanvas)) {
    ctx.drawImage(spr.rimCanvas, dx, dy);
  }
  const body = hitFlash > 0 ? spr.whiteCanvas : spr.colorCanvas;
  if (isCanvasDrawable(body)) {
    ctx.drawImage(body, dx, dy);
  }

  drawEnvLight(
    ctx,
    spr.lightCanvas,
    dx,
    dy,
    alive ? (focusMode !== "none" ? 0.78 : 0.52) : 0.28,
    lightBatch
  );

  if (alive && hp < maxHp) {
    const prevFill = ctx.fillStyle;
    ctx.fillStyle = "#100c18";
    ctx.fillRect(sx - 9, sy - 24, 18, 4);
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(sx - 8, sy - 23, Math.max(1, Math.round((hp / maxHp) * 16)), 2);
    ctx.fillStyle = prevFill;
  } else if (alive && focusMode !== "none") {
    drawInteractFocusReticle(ctx, sx, sy, 12, 22, MINE_THEMES[kind].accentHex, safeTime, focusMode);
  }
}

// =========================================================================
// 2. ANCIENT LORE TABLETS (8 Bia Ky Lang Kinh — Unread / Hover / Read)
// =========================================================================

function buildPa1Lore(phase: LorePhase, frameIdx: number): BakedEnvSprite {
  const W = 24;
  const H = 32;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const read = phase === "read";
  const frame = frameIdx & 1;
  const stone = hueRamp(5, {
    hue: read ? 174 : 234,
    sat: read ? 0.2 : 0.24,
    lightMin: 0.16,
    lightMax: 0.56,
  });
  const runeHex = read ? "#44ee88" : "#c266ff";
  const runeRamp = hueRampFromHex(runeHex, 5, { span: 0.48, shift: 16 });
  const mossDark = hexToU32("#235e3c");
  const moss = hexToU32("#3b8a5a");
  const mossHi = hexToU32("#78d97c");
  const out = hexToU32("#0e0a16");
  const white = hexToU32("#ffffff");

  // Stepped mossy plinth (y 23..28, x 4..19)
  for (let y = 23; y <= 28; y++) {
    const inset = y === 23 || y === 28 ? 1 : 0;
    for (let x = 4 + inset; x <= 19 - inset; x++) {
      const val = 0.68 - ((x - 4) / 15) * 0.28 - ((y - 23) / 5) * 0.2 + (y === 23 ? 0.12 : 0);
      b.pset(x, y, stone[clamp(Math.floor(val * stone.length), 0, stone.length - 1)]);
    }
  }

  // Pointed carved stele body with beveled inner frame (y 5..23, x 6..17)
  for (let y = 5; y <= 23; y++) {
    const point = y < 9 ? 9 - y : 0;
    for (let x = 6 + point; x <= 17 - point; x++) {
      const isEdge = x === 6 + point || x === 17 - point;
      const val = 0.78 - ((x - 6) / 11) * 0.34 - ((y - 5) / 18) * 0.14 + (isEdge && x < 12 ? 0.14 : 0);
      b.pset(x, y, stone[clamp(Math.floor(val * stone.length), 0, stone.length - 1)]);
    }
  }

  // Hanging layered moss draping down left stele cornice & plinth
  b.rect(6, 10, 2, 5, mossDark);
  b.pset(6, 10, mossHi);
  b.pset(7, 11, moss);
  b.pset(6, 14, moss);
  b.rect(5, 22, 4, 3, mossDark);
  b.rect(5, 22, 3, 2, moss);
  b.pset(6, 22, mossHi);
  b.pset(17, 24, moss);

  // Crest gem + glowing scrolling rune wave across 3 script rows
  drawFacetedGem(b, 11.5, 9, 2, 2.2, runeRamp, white, frame);
  const row0 = read ? runeRamp[3] : frame === 0 ? runeRamp[4] : runeRamp[2];
  const row1 = read ? runeRamp[2] : frame === 0 ? runeRamp[3] : runeRamp[4];
  const row2 = read ? runeRamp[2] : frame === 0 ? runeRamp[2] : runeRamp[3];
  b.rect(9, 13, 6, 1, row0);
  b.rect(8, 16, 8, 1, row1);
  b.rect(9, 19, 6, 1, row2);
  b.pset(frame === 0 ? 10 : 13, frame === 0 ? 13 : 16, white);
  if (!read) b.pset(frame === 0 ? 13 : 10, 19, runeRamp[4]);

  addEnvLight(light, 12, 14, runeHex, read ? 6 : 9.5, read ? 0.34 : 0.68);

  b.smoothEdge();
  b.applyRimLight(runeRamp[4], read ? 0.12 : 0.24, 0.2);
  b.applySelout(mixU32(stone[0], out, 0.45), out, 0.34);
  return finalizeEnvSprite(b, light, 12, 29, read ? "#44ee88" : "#ffe066");
}

export function getPa1LoreFrame(phase: LorePhase, frameIdx = 0): BakedEnvSprite {
  const f = phase === "unread" ? frameIdx & 1 : 0;
  const key = `${phase}|${f}`;
  let spr = loreCache.get(key);
  if (!spr) {
    spr = buildPa1Lore(phase, f);
    loreCache.set(key, spr);
  }
  return spr;
}

export function drawPa1LoreTablet(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    read: boolean;
    focusMode?: InteractFocusMode;
    time: number;
    lightBatch?: LightDrawCollector;
  }
) {
  if (!ctx || !Number.isFinite(opts.x) || !Number.isFinite(opts.y)) return;
  const { read, focusMode = "none", time, lightBatch } = opts;
  const safeTime = Number.isFinite(time) ? time : 0;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);
  const phase: LorePhase = read ? "read" : "unread";
  const frameIdx = Math.floor(safeTime * 3.5) & 1;
  const spr = getPa1LoreFrame(phase, frameIdx);
  const dx = sx - spr.anchorX;
  const dy = sy - spr.anchorY;

  drawGroundedShadow(ctx, sx, sy, 8.5, 2.4, 0.34);
  if (focusMode !== "none" && isCanvasDrawable(spr.rimCanvas)) ctx.drawImage(spr.rimCanvas, dx, dy);
  if (isCanvasDrawable(spr.colorCanvas)) ctx.drawImage(spr.colorCanvas, dx, dy);

  drawEnvLight(ctx, spr.lightCanvas, dx, dy, read ? 0.35 : 0.72, lightBatch);

  if (!read) {
    const prevFill = ctx.fillStyle;
    const by = sy - 31 + Math.round(Math.sin(safeTime * 5 + sx * 0.2) * 1.5);
    ctx.fillStyle = "#100c18";
    ctx.fillRect(sx - 3, by - 1, 6, 7);
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(sx - 2, by, 4, 5);
    ctx.fillStyle = "#c266ff";
    ctx.fillRect(sx - 1, by + 1, 2, 3);
    ctx.fillStyle = prevFill;
  }

  if (focusMode !== "none") {
    drawInteractFocusReticle(ctx, sx, sy, 10, 27, read ? "#44ee88" : "#ffe066", safeTime, focusMode);
  }
}

// =========================================================================
// 3. TRIAL SHRINES (4 Martial Brazier Shrines — Ready / Active / Completed)
// =========================================================================

function buildPa1Trial(phase: TrialPhase, isEcho: boolean, frameIdx: number): BakedEnvSprite {
  const W = 30;
  const H = 34;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const frame = frameIdx & 1;
  const colHex = phase === "completed" ? "#44ee88" : isEcho ? "#c266ff" : "#ffcc55";
  const accentRamp = hueRampFromHex(colHex, 5, { span: 0.5, shift: 16, satBoost: 0.12 });
  const stone = hueRamp(5, {
    hue: isEcho ? 276 : 230,
    sat: 0.24,
    lightMin: 0.15,
    lightMax: 0.56,
  });
  const out = hexToU32("#0e0a16");
  const white = hexToU32("#ffffff");

  // Octagonal martial podium (y 23..30, x 3..26)
  for (let y = 23; y <= 30; y++) {
    const cut = y <= 24 || y >= 29 ? 3 : 1;
    for (let x = 3 + cut; x <= 26 - cut; x++) {
      const val = 0.68 - ((x - 3) / 23) * 0.28 - ((y - 23) / 7) * 0.2 + (y === 23 ? 0.12 : 0);
      b.pset(x, y, stone[clamp(Math.floor(val * stone.length), 0, stone.length - 1)]);
    }
  }
  b.rect(7, 25, 16, 1, accentRamp[3]);
  b.pset(frame === 0 ? 11 : 18, 25, white);

  // Carved fluted brazier pedestal & horned martial bowl (y 12..23)
  b.rect(10, 17, 10, 6, stone[2]);
  b.rect(10, 17, 4, 6, stone[3]);
  b.rect(13, 18, 1, 5, stone[1]);
  b.rect(16, 18, 1, 5, stone[0]);
  b.rect(7, 13, 16, 5, stone[1]);
  b.rect(6, 12, 18, 2, stone[3]);
  b.rect(6, 12, 9, 1, stone[4]);
  b.rect(8, 13, 14, 1, accentRamp[2]); // Glowing coal bed inside brazier
  b.pset(5, 11, stone[4]);
  b.pset(24, 11, stone[2]);

  // Sculpted Martial Flame Tongues & Rising Sparks in bowl (y 3..13)
  if (phase === "completed") {
    drawFacetedGem(b, 14.5, 9, 3, 4.2, accentRamp, white, frame);
    b.pset(10, 6 + frame, accentRamp[4]);
    b.pset(19, 7 - frame, white);
    addEnvLight(light, 15, 10, colHex, 8.5, 0.56);
  } else {
    const flameH = phase === "active" ? 10 : 7;
    const sway = frame === 0 ? -1 : 1;
    drawCrystalSpire(b, 15, 13, 15 + sway, 13 - flameH, 3.2, accentRamp, white);
    // Flanking licking flame tongues on both ready and active shrines
    drawCrystalSpire(b, 11, 13, 9 + (frame === 0 ? 0 : 1), phase === "active" ? 6 : 8, 1.8, accentRamp, white);
    drawCrystalSpire(b, 19, 13, 21 - (frame === 0 ? 1 : 0), phase === "active" ? 6 : 8, 1.8, accentRamp, white);
    b.rect(14, 9, 2, 4, white);
    // Crisp rising embers / sparks
    b.pset(12 + frame, 3, white);
    b.pset(18 - frame, 4, accentRamp[4]);
    if (phase === "active") {
      b.pset(9, 4 + frame, accentRamp[4]);
      b.pset(21, 5 - frame, white);
    }
    addEnvLight(light, 15, 10, colHex, phase === "active" ? 12.5 : 8.5, phase === "active" ? 0.88 : 0.6);
  }

  b.smoothEdge();
  b.applyRimLight(accentRamp[4], 0.24, 0.22);
  b.applySelout(mixU32(stone[0], out, 0.45), out, 0.34);
  return finalizeEnvSprite(b, light, 15, 31, colHex);
}

export function getPa1TrialFrame(
  phase: TrialPhase,
  isEcho = false,
  frameIdx = 0
): BakedEnvSprite {
  const f = frameIdx & 1;
  const key = `${phase}|${isEcho ? 1 : 0}|${f}`;
  let spr = trialCache.get(key);
  if (!spr) {
    spr = buildPa1Trial(phase, isEcho, f);
    trialCache.set(key, spr);
  }
  return spr;
}

export function drawPa1TrialShrine(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    completed: boolean;
    active: boolean;
    isEcho?: boolean;
    focusMode?: InteractFocusMode;
    time: number;
    lightBatch?: LightDrawCollector;
  }
) {
  if (!ctx || !Number.isFinite(opts.x) || !Number.isFinite(opts.y)) return;
  const { completed, active, isEcho = false, focusMode = "none", time, lightBatch } = opts;
  const safeTime = Number.isFinite(time) ? time : 0;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);
  const phase: TrialPhase = active ? "active" : completed ? "completed" : "ready";
  const frameIdx = Math.floor(safeTime * (active ? 7 : 3.5)) & 1;
  const spr = getPa1TrialFrame(phase, isEcho, frameIdx);
  const dx = sx - spr.anchorX;
  const dy = sy - spr.anchorY;
  const accentHex = completed ? "#44ee88" : isEcho ? "#c266ff" : "#ffcc55";

  drawGroundedShadow(ctx, sx, sy, 12, 3, 0.36);
  if (focusMode !== "none" && isCanvasDrawable(spr.rimCanvas)) ctx.drawImage(spr.rimCanvas, dx, dy);
  if (isCanvasDrawable(spr.colorCanvas)) ctx.drawImage(spr.colorCanvas, dx, dy);

  drawEnvLight(ctx, spr.lightCanvas, dx, dy, active ? 0.9 : completed ? 0.45 : 0.65, lightBatch);

  // Rising sparks above lit Trial Shrine brazier
  if (!completed) {
    const prevFill = ctx.fillStyle;
    const sparkCount = active ? 4 : 2;
    for (let i = 0; i < sparkCount; i++) {
      const prog = (safeTime * (active ? 1.5 : 0.9) + i * 0.25) % 1;
      const ex = Math.round(sx + (i - (sparkCount - 1) * 0.5) * 3.5 + Math.sin(safeTime * 5 + i * 2) * 2);
      const ey = Math.round(sy - 20 - prog * 12);
      ctx.fillStyle = (i & 1) === 0 ? "#ffffff" : accentHex;
      ctx.fillRect(ex, ey, 1, 1);
    }
    ctx.fillStyle = prevFill;
  }

  if (focusMode !== "none") {
    drawInteractFocusReticle(ctx, sx, sy, 13, 29, accentHex, safeTime, focusMode);
  }
}

// =========================================================================
// 4. CLASS ALTAR (40x46 Sanctum Dais + 5 Class Gems + Orbiting Prism Motes)
// =========================================================================

function buildPa1ClassAltarFrame(frameIdx: number): BakedEnvSprite {
  const W = 40;
  const H = 46;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const frame = frameIdx & 3;
  const stone = hueRamp(5, { hue: 228, sat: 0.24, lightMin: 0.18, lightMax: 0.68, shift: 16 });
  const gold = hueRamp(4, { hue: 43, sat: 0.88, lightMin: 0.3, lightMax: 0.88 });
  const cyanRamp = hueRampFromHex("#5ef2ff", 5, { span: 0.48, shift: 14 });
  const magRamp = hueRampFromHex("#ff66d8", 5, { span: 0.48, shift: 14 });
  const out = hexToU32("#0e0a18");
  const white = hexToU32("#ffffff");

  // Stepped octagonal marble sanctum dais (y 28..42)
  b.litEllipse(20, 35, 17, 7.5, stone);
  b.fillEllipse(20, 33, 13.5, 5.4, stone[0]);
  b.litEllipse(20, 32, 11.8, 4.6, stone);

  // Brass central cradle with specular lip
  b.litEllipse(20, 31, 5, 2.5, gold);
  b.pset(18, 30, white);

  // 5 Embedded Class Gem Sockets on dais rim:
  // Knight (#ff6644), Rogue (#ff4d88), Tinker (#60a5fa), Mage (#c084fc), Ranger Emerald (#38e89e)!
  const classSockets: ReadonlyArray<[number, number, string]> = [
    [7, 32, "#ff6644"],   // Prism Knight
    [32, 32, "#ff4d88"],  // Bit Rogue
    [11, 38, "#60a5fa"],  // Pixel Tinker
    [29, 38, "#c084fc"],  // Chroma Mage
    [20, 41, "#38e89e"],  // Chroma Ranger (5th Class Emerald Socket!)
  ];
  for (let i = 0; i < classSockets.length; i++) {
    const [gx, gy, col] = classSockets[i]!;
    b.rect(gx - 1, gy - 2, 3, 3, stone[2]);
    b.pset(gx - 1, gy - 2, stone[4]);
    b.pset(gx, gy - 1, hexToU32(col));
    if (i === frame || (frame === 3 && i === 4)) {
      b.pset(gx, gy - 2, white);
    }
    addEnvLight(light, gx, gy - 1, col, 4, 0.36);
  }

  // Sculpted levitating dual-tone Prism Crystal (bob 0..-2 across 4 frames!)
  const bob = frame === 1 ? -1 : frame === 2 ? -2 : frame === 3 ? -1 : 0;
  const cy = 15 + bob;
  for (let y = -9; y <= 9; y++) {
    const hw = Math.max(0.6, (1 - Math.abs(y) / 9.2) * 6.5);
    for (let x = Math.round(20 - hw); x <= Math.round(20 + hw); x++) {
      const isLeft = x < 20;
      const isUpper = y < 0;
      const ramp = isLeft ? cyanRamp : magRamp;
      const idx = isUpper ? (isLeft ? 4 : 3) : isLeft ? 2 : 1;
      b.pset(x, cy + y, ramp[idx]);
    }
  }
  b.line(18, cy - 5, 18, cy + 2, white);
  b.pset(20, cy + ((frame & 1) === 0 ? 0 : -2), gold[3]);

  // Baked orbiting prism motes stepping around the levitating crystal across the 4 frames
  const orbX = frame === 0 ? -9 : frame === 1 ? -4 : frame === 2 ? 9 : 4;
  const orbY = frame === 0 ? 1 : frame === 1 ? -4 : frame === 2 ? -1 : 4;
  b.pset(20 + orbX, cy + orbY, hexToU32("#38e89e"));
  b.pset(20 - orbX, cy - orbY, gold[3]);
  b.pset(20 + (orbY * 2), cy - Math.round(orbX * 0.4), white);

  addEnvLight(light, 20, cy, "#5ef2ff", 13.5, 0.74);
  addEnvLight(light, 20, 32, "#ff88e8", 9.5, 0.38);

  b.smoothEdge();
  b.applyRimLight(cyanRamp[4], 0.25, 0.22);
  b.applySelout(mixU32(stone[0], out, 0.45), out, 0.34);
  return finalizeEnvSprite(b, light, 20, 42, "#5ef2ff");
}

export function getPa1ClassAltarFrame(frameIdx = 0): BakedEnvSprite {
  const f = frameIdx & 3;
  let spr = classAltarCache.get(f);
  if (!spr) {
    spr = buildPa1ClassAltarFrame(f);
    classAltarCache.set(f, spr);
  }
  return spr;
}

const ALTAR_MOTE_COLORS = ["#ff6644", "#38e89e", "#60a5fa", "#c084fc", "#ffe066"] as const;

export function drawPa1ClassAltar(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    focusMode?: InteractFocusMode;
    time: number;
    lightBatch?: LightDrawCollector;
  }
) {
  if (!ctx || !Number.isFinite(opts.x) || !Number.isFinite(opts.y)) return;
  const { focusMode = "none", time, lightBatch } = opts;
  const safeTime = Number.isFinite(time) ? time : 0;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);
  const frameIdx = Math.floor(safeTime * 4) & 3;
  const spr = getPa1ClassAltarFrame(frameIdx);
  const dx = sx - spr.anchorX;
  const dy = sy - spr.anchorY;

  drawGroundedShadow(ctx, sx, sy, 17, 4, 0.36);
  if (focusMode !== "none" && isCanvasDrawable(spr.rimCanvas)) ctx.drawImage(spr.rimCanvas, dx, dy);
  if (isCanvasDrawable(spr.colorCanvas)) ctx.drawImage(spr.colorCanvas, dx, dy);

  drawEnvLight(ctx, spr.lightCanvas, dx, dy, focusMode !== "none" ? 0.85 : 0.62, lightBatch);

  // Orbiting 5-class prism motes circling smoothly around crystal
  const prevFill = ctx.fillStyle;
  const baseA = safeTime * 2.1;
  for (let i = 0; i < 5; i++) {
    const a = baseA + i * 1.256637;
    const mx = Math.round(sx + Math.cos(a) * 12.5);
    const my = Math.round(sy - 27 + Math.sin(a) * 4.5);
    ctx.fillStyle = ALTAR_MOTE_COLORS[i]!;
    ctx.fillRect(mx, my, 1, 1);
    if (i === 1) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(mx, my - 1, 1, 1);
    }
  }
  ctx.fillStyle = prevFill;

  if (focusMode !== "none") {
    drawInteractFocusReticle(ctx, sx, sy, 18, 40, "#5ef2ff", safeTime, focusMode);
  }
}

// =========================================================================
// 5. TOWN NOTICE BOARD (30x30 Roofed Timber Board — Unread / Hover / Read)
// =========================================================================

function buildPa1NoticeBoard(phase: NoticeBoardPhase, frameIdx: number): BakedEnvSprite {
  const W = 30;
  const H = 30;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const frame = frameIdx & 1;
  const unread = phase === "unread";
  const wood = hueRamp(4, { hue: 26, sat: 0.65, lightMin: 0.18, lightMax: 0.6 });
  const roof = hueRamp(4, { hue: 212, sat: 0.56, lightMin: 0.2, lightMax: 0.6 });
  const paper = hexToU32("#f4ead2");
  const paperSh = hexToU32("#cbb894");
  const out = hexToU32("#120c18");
  const white = hexToU32("#ffffff");

  // Two stout wooden support legs (y 19..27)
  b.rect(7, 19, 3, 8, wood[1]);
  b.rect(7, 19, 1, 7, wood[2]);
  b.rect(20, 19, 3, 8, wood[0]);
  b.rect(20, 19, 1, 7, wood[1]);

  // Main timber notice board frame with beveled wood grain (x 5..24, y 8..20)
  b.rect(5, 8, 20, 12, wood[1]);
  b.rect(5, 8, 20, 1, wood[3]);
  b.rect(6, 9, 18, 10, wood[2]);
  b.rect(6, 13, 18, 1, wood[1]);
  // Pinned quest parchments & seals
  b.rect(7, 10, 6, 7, paper);
  b.rect(7, 16, 6, 1, paperSh);
  b.pset(10, 10, hexToU32("#ff4060"));
  b.rect(9, 12, 3, 1, wood[0]);
  b.rect(8, 14, 4, 1, wood[0]);

  b.rect(15, 11, 7, 6, unread ? white : paper);
  b.rect(15, 16, 7, 1, paperSh);
  b.pset(18, 11, hexToU32("#ffe066"));
  b.rect(16, 13, 5, 1, unread ? hexToU32("#3d68b8") : wood[1]);
  b.rect(16, 15, 4, 1, wood[1]);

  // Pitched slate-blue shingle overhang roof (y 4..9, x 3..26)
  for (let y = 4; y <= 8; y++) {
    const inset = 8 - y;
    for (let x = 3 + Math.floor(inset * 0.5); x <= 26 - Math.floor(inset * 0.5); x++) {
      const val = 0.8 - ((x - 3) / 23) * 0.3 - ((y - 4) / 4) * 0.2;
      b.pset(x, y, roof[clamp(Math.floor(val * roof.length), 0, roof.length - 1)]);
    }
  }
  b.rect(3, 8, 24, 1, hexToU32("#ffe066"));

  // Hanging warm brass lantern on right post with glowing filament + rich warm amber light pool!
  b.rect(24, 9, 2, 1, wood[0]);
  b.rect(23, 10, 3, 4, hexToU32("#ffbb44"));
  b.rect(24, 11, 1, 2, hexToU32(unread && frame === 0 ? "#ffffff" : "#fff2a8"));
  b.rect(23, 14, 3, 1, wood[0]);
  addEnvLight(light, 24, 12, "#ffbb44", unread ? 10 : 7.5, unread ? 0.78 : 0.54);
  addEnvLight(light, 24, 12, "#ffe066", 5, 0.42);

  b.smoothEdge();
  b.applyRimLight(hexToU32("#ffe066"), 0.18, 0.22);
  b.applySelout(mixU32(wood[0], out, 0.45), out, 0.34);
  return finalizeEnvSprite(b, light, 15, 27, "#ffe066");
}

export function getPa1NoticeBoardFrame(phase: NoticeBoardPhase, frameIdx = 0): BakedEnvSprite {
  const f = phase === "unread" ? frameIdx & 1 : 0;
  const key = `${phase}|${f}`;
  let spr = noticeBoardCache.get(key);
  if (!spr) {
    spr = buildPa1NoticeBoard(phase, f);
    noticeBoardCache.set(key, spr);
  }
  return spr;
}

export function drawPa1NoticeBoard(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    read: boolean;
    focusMode?: InteractFocusMode;
    time: number;
    lightBatch?: LightDrawCollector;
  }
) {
  if (!ctx || !Number.isFinite(opts.x) || !Number.isFinite(opts.y)) return;
  const { read, focusMode = "none", time, lightBatch } = opts;
  const safeTime = Number.isFinite(time) ? time : 0;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);
  const phase: NoticeBoardPhase = read ? "read" : "unread";
  const frameIdx = Math.floor(safeTime * 3.5) & 1;
  const spr = getPa1NoticeBoardFrame(phase, frameIdx);
  const dx = sx - spr.anchorX;
  const dy = sy - spr.anchorY;

  drawGroundedShadow(ctx, sx, sy, 12, 3, 0.34);
  if (focusMode !== "none" && isCanvasDrawable(spr.rimCanvas)) ctx.drawImage(spr.rimCanvas, dx, dy);
  if (isCanvasDrawable(spr.colorCanvas)) ctx.drawImage(spr.colorCanvas, dx, dy);

  drawEnvLight(ctx, spr.lightCanvas, dx, dy, read ? 0.46 : 0.78, lightBatch);

  if (!read) {
    const by = sy - 33 + Math.round(Math.sin(safeTime * 6.5) * 1.5);
    const badge = getNoticeUnreadBadge((Math.floor(safeTime * 6) & 1) === 0);
    if (badge && isCanvasDrawable(badge)) {
      ctx.drawImage(badge, sx - 4, by - 1);
    }
  }

  if (focusMode !== "none") {
    drawInteractFocusReticle(ctx, sx, sy, 14, 27, "#ffe066", safeTime, focusMode);
  }
}

// =========================================================================
// 6. BEVELED 16-BIT PLAQUE & LEGACY ATLAS COMPATIBILITY
// =========================================================================

export function drawPa1Plaque(
  ctx: CanvasRenderingContext2D,
  sx: number,
  ly: number,
  label: string,
  accentCol: string
) {
  if (!ctx || !Number.isFinite(sx) || !Number.isFinite(ly)) return;
  const key = `${label}|${accentCol}`;
  let cached = plaqueCache.get(key);
  if (!cached) {
    if (plaqueCache.size >= MAX_PLAQUE_CACHE) {
      const oldest = plaqueCache.keys().next().value;
      if (oldest !== undefined) {
        const evicted = plaqueCache.get(oldest);
        if (evicted) releaseCanvas(evicted.canvas);
        plaqueCache.delete(oldest);
      }
    }
    const tw = textWidth(label, "mini");
    const bw = tw + 8;
    const bh = 11;
    const padTop = 2;
    const { canvas, ctx: g } = createSafeCanvas(bw, bh + padTop + 1);
    if (!g) return;

    // Deep shadow & dark-slate interior
    g.fillStyle = "rgba(5, 4, 12, 0.94)";
    g.fillRect(0, padTop, bw, bh);
    g.fillStyle = "rgba(22, 24, 42, 0.9)";
    g.fillRect(1, padTop + 1, bw - 2, bh - 2);

    // Beveled accent border + corner brass/ivory rivets
    g.fillStyle = accentCol;
    g.fillRect(1, padTop, bw - 2, 1);
    g.fillRect(1, padTop + bh - 1, bw - 2, 1);
    g.fillRect(0, padTop + 1, 1, bh - 2);
    g.fillRect(bw - 1, padTop + 1, 1, bh - 2);
    g.fillStyle = "#fff4c2";
    g.fillRect(1, padTop + 1, 1, 1);
    g.fillRect(bw - 2, padTop + 1, 1, 1);
    g.fillRect(1, padTop + bh - 2, 1, 1);
    g.fillRect(bw - 2, padTop + bh - 2, 1, 1);

    const textY = padTop + 3;
    g.fillStyle = "#05040a";
    rasterText(label, "mini", (gx: number, gy: number) => g.fillRect(4 + gx + 1, textY + gy + 1, 1, 1));
    g.fillStyle = accentCol;
    rasterText(label, "mini", (gx: number, gy: number) => g.fillRect(4 + gx, textY + gy, 1, 1));

    cached = { canvas, tw };
    plaqueCache.set(key, cached);
  }
  if (isCanvasDrawable(cached.canvas)) {
    ctx.drawImage(cached.canvas, Math.round(sx - cached.tw / 2) - 4, Math.round(ly) - 5);
  }
}

export function buildPa1LegacyMineAndLoreSprites() {
  return {
    iron_vein: getPa1MineFrame("iron_vein", "intact", 0).colorCanvas,
    quartz_cluster: getPa1MineFrame("quartz_cluster", "intact", 0).colorCanvas,
    amber_crystal: getPa1MineFrame("amber_crystal", "intact", 0).colorCanvas,
    void_crystal: getPa1MineFrame("void_crystal", "intact", 0).colorCanvas,
    loreUnread: getPa1LoreFrame("unread", 0).colorCanvas,
    loreRead: getPa1LoreFrame("read", 0).colorCanvas,
  };
}

export function buildPa1LegacyClassAltarSprites() {
  const spr = getPa1ClassAltarFrame(0);
  return {
    base: spr.colorCanvas,
    crystal: spr.lightCanvas,
  };
}
