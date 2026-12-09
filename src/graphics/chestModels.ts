import { CHROMA_RAINBOW } from "../data/worldConfig";
import { RARITY_INFO } from "../data/items";
import type { Rarity } from "../data/types";
import {
  PixelBuf,
  clamp,
  hexToU32,
  hueRamp,
  hueRampFromHex,
  mixU32,
  rgba,
} from "./pixelCraft";
import {
  buildHoverRimCanvasFromPixels,
  drawFacetedGem,
  drawGroundedShadow,
  drawInteractFocusReticle,
  type InteractFocusMode,
} from "./interactHighlight";

export type ChestPhase = "locked" | "unlocked" | "opening_0" | "opening_1" | "opened";
export type StashVisualState = "starter" | "normal" | "open";
export type GachaVisualState = "normal" | "open";

export interface BakedInteractSprite {
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  colorCanvas: HTMLCanvasElement;
  lightCanvas: HTMLCanvasElement;
  rimCanvas: HTMLCanvasElement;
}

interface RarityChestTheme {
  woodHue: number;
  woodSat: number;
  woodLMin: number;
  woodLMax: number;
  metalHex: string;
  gemHex: string;
  accentHex: string;
  hasWings?: boolean;
  hasHorns?: boolean;
  hasThorns?: boolean;
  hasCrown?: boolean;
}

const RARITY_THEMES: Record<Rarity, RarityChestTheme> = {
  common: {
    woodHue: 25,
    woodSat: 0.56,
    woodLMin: 0.18,
    woodLMax: 0.54,
    metalHex: "#b8c4d4",
    gemHex: "#cbd5e1",
    accentHex: "#cbd5e1",
  },
  uncommon: {
    woodHue: 145,
    woodSat: 0.44,
    woodLMin: 0.16,
    woodLMax: 0.48,
    metalHex: "#9ee8b4",
    gemHex: "#4ade80",
    accentHex: "#4ade80",
  },
  rare: {
    woodHue: 214,
    woodSat: 0.62,
    woodLMin: 0.17,
    woodLMax: 0.52,
    metalHex: "#b4d9ff",
    gemHex: "#60a5fa",
    accentHex: "#60a5fa",
    hasWings: true,
  },
  epic: {
    woodHue: 274,
    woodSat: 0.64,
    woodLMin: 0.17,
    woodLMax: 0.52,
    metalHex: "#f4c96b",
    gemHex: "#c084fc",
    accentHex: "#c084fc",
    hasHorns: true,
  },
  cursed: {
    woodHue: 344,
    woodSat: 0.58,
    woodLMin: 0.13,
    woodLMax: 0.42,
    metalHex: "#7b657d",
    gemHex: "#f43f5e",
    accentHex: "#f43f5e",
    hasThorns: true,
  },
  legendary: {
    woodHue: 30,
    woodSat: 0.78,
    woodLMin: 0.2,
    woodLMax: 0.6,
    metalHex: "#ffe066",
    gemHex: "#facc15",
    accentHex: "#facc15",
    hasCrown: true,
    hasWings: true,
  },
};

export interface LightDrawCollector {
  push(img: HTMLCanvasElement, dx: number, dy: number, alpha: number, dw?: number, dh?: number): void;
}

const chestCache = new Map<string, BakedInteractSprite>();
const stashCache = new Map<string, BakedInteractSprite>();
const gachaCache = new Map<string, BakedInteractSprite>();

function drawChestLight(
  ctx: CanvasRenderingContext2D,
  lightCanvas: HTMLCanvasElement,
  dx: number,
  dy: number,
  alpha: number,
  lightBatch?: LightDrawCollector
): void {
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

function addLightSpot(
  light: PixelBuf,
  gx: number,
  gy: number,
  colHex: string,
  radius: number,
  strength = 0.65
) {
  const rad = Math.max(2, Math.ceil(radius));
  const c = hexToU32(colHex);
  const cr = c & 0xff;
  const cg = (c >>> 8) & 0xff;
  const cb = (c >>> 16) & 0xff;
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const px = Math.round(gx + dx);
      const py = Math.round(gy + dy);
      if (px < 0 || py < 0 || px >= light.w || py >= light.h) continue;
      const dist = Math.hypot(dx, dy) / rad;
      if (dist > 1) continue;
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

function finalizeBaked(
  color: PixelBuf,
  light: PixelBuf,
  anchorX: number,
  anchorY: number,
  rimHex: string
): BakedInteractSprite {
  const colorCanvas = color.toCanvas();
  const lightCanvas = light.toCanvas();
  const rimCanvas = buildHoverRimCanvasFromPixels(color.px, color.w, color.h, rimHex);
  return { w: color.w, h: color.h, anchorX, anchorY, colorCanvas, lightCanvas, rimCanvas };
}

function buildPa1Chest(rarity: Rarity, phase: ChestPhase, frameIdx: number): BakedInteractSprite {
  const W = 26;
  const H = 24;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const theme = RARITY_THEMES[rarity];
  const frame = frameIdx & 1;

  const wood = hueRamp(4, {
    hue: theme.woodHue,
    sat: theme.woodSat,
    lightMin: theme.woodLMin,
    lightMax: theme.woodLMax,
    shift: 18,
  });
  const metal = hueRampFromHex(theme.metalHex, 4, { span: 0.42, shift: 16 });
  const gemRamp = hueRampFromHex(theme.gemHex, 5, { span: 0.48, shift: 14, satBoost: 0.1 });
  const chainRamp = hueRamp(4, {
    hue: rarity === "cursed" ? 344 : 218,
    sat: rarity === "cursed" ? 0.55 : 0.16,
    lightMin: 0.2,
    lightMax: 0.65,
  });
  const out = hexToU32("#120c18");
  const white = hexToU32("#ffffff");
  const darkVelvet = hexToU32("#1d1020");

  // Sculpted wooden base slats with top-left shading (y 13..21, x 5..20)
  for (let y = 13; y <= 20; y++) {
    for (let x = 5; x <= 20; x++) {
      const lx = (x - 5) / 15;
      const ly = (y - 13) / 7;
      let val = 0.62 - lx * 0.28 - ly * 0.22;
      if (y === 16) val -= 0.18;
      if (y === 20) val -= 0.16;
      b.pset(x, y, wood[clamp(Math.floor(val * wood.length), 0, wood.length - 1)]);
    }
  }

  // Vertical metal straps on base + rivets
  for (const sx of [6, 18]) {
    b.rect(sx, 12, 2, 9, metal[1]);
    b.rect(sx, 12, 1, 7, metal[2]);
    b.pset(sx, 14, metal[3]);
    b.pset(sx, 19, metal[3]);
  }
  b.rect(5, 20, 16, 1, metal[0]);

  if (phase === "locked" || phase === "unlocked") {
    // Domed chest lid (y 6..12)
    for (let y = 6; y <= 12; y++) {
      const inset = y === 6 ? 1 : 0;
      for (let x = 5 + inset; x <= 20 - inset; x++) {
        const lx = (x - 5) / 15;
        const ny = (y - 6) / 6;
        let val = 0.84 - lx * 0.28 - ny * 0.22;
        if (y === 9) val -= 0.15;
        b.pset(x, y, wood[clamp(Math.floor(val * wood.length), 0, wood.length - 1)]);
      }
    }
    // Lid vertical metal arches
    for (const sx of [6, 18]) {
      b.rect(sx, 6, 2, 6, metal[2]);
      b.rect(sx, 6, 1, 4, metal[3]);
    }
    // Horizontal center lip
    b.rect(5, 11, 16, 2, metal[2]);
    b.rect(5, 11, 9, 1, metal[3]);

    // Wing / Crown / Thorn ornaments for rarity silhouette separation
    if (theme.hasWings) {
      b.rect(3, 8, 2, 4, metal[2]);
      b.pset(3, 8, metal[3]);
      b.pset(4, 11, metal[1]);
      b.rect(21, 8, 2, 4, metal[1]);
      b.pset(22, 8, metal[2]);
    }
    if (theme.hasHorns) {
      b.pset(4, 5, metal[3]);
      b.pset(5, 5, metal[2]);
      b.pset(21, 5, metal[2]);
      b.pset(20, 5, metal[1]);
    }
    if (theme.hasThorns) {
      b.pset(4, 7, chainRamp[3]);
      b.pset(21, 7, chainRamp[2]);
      b.pset(4, 15, chainRamp[2]);
      b.pset(21, 15, chainRamp[1]);
    }
    if (theme.hasCrown) {
      b.rect(10, 4, 6, 2, metal[3]);
      b.pset(10, 3, white);
      b.pset(12, 3, metal[3]);
      b.pset(13, 3, metal[3]);
      b.pset(15, 3, white);
    }

    if (phase === "locked") {
      // Crossed iron chains across body
      b.line(5, 12, 11, 18, chainRamp[2]);
      b.line(20, 12, 14, 18, chainRamp[1]);
      b.line(5, 17, 10, 13, chainRamp[1]);
      b.line(20, 17, 15, 13, chainRamp[0]);
      // Heavy padlock with crimson / cursed lock core
      b.rect(10, 10, 6, 6, metal[1]);
      b.rect(11, 9, 4, 2, metal[3]);
      const lockCol =
        rarity === "cursed"
          ? frame === 0
            ? hexToU32("#ff2e55")
            : hexToU32("#ff88a2")
          : frame === 0
            ? hexToU32("#ff4060")
            : hexToU32("#e02448");
      b.rect(12, 12, 2, 3, lockCol);
      addLightSpot(light, 13, 13, "#ff385c", 4, 0.35);
    } else {
      // Unlocked: glowing rarity seam + faceted gem clasp + animated highlight
      const seamCol = frame === 0 ? gemRamp[3] : gemRamp[4];
      b.rect(7, 12, 12, 1, seamCol);
      b.rect(10, 10, 6, 5, metal[2]);
      b.rect(10, 10, 3, 4, metal[3]);
      drawFacetedGem(b, 12.5, 12.5, 2, 2.2, gemRamp, white, frame);
      // Lid glint
      b.pset(frame === 0 ? 8 : 11, 7, white);
      b.pset(frame === 0 ? 9 : 12, 7, gemRamp[4]);
      addLightSpot(light, 13, 12, theme.gemHex, frame === 0 ? 6 : 7, 0.55);
    }
  } else if (phase === "opening_0" || phase === "opening_1") {
    const mid = phase === "opening_0";
    // Lid swinging open upward with golden loot burst!
    const lidY = mid ? 4 : 2;
    b.rect(5, lidY, 16, mid ? 6 : 5, wood[1]);
    b.rect(6, lidY, 14, 2, wood[3]);
    b.rect(6, lidY, 2, mid ? 5 : 4, metal[2]);
    b.rect(18, lidY, 2, mid ? 5 : 4, metal[1]);
    b.rect(5, lidY + (mid ? 5 : 4), 16, 1, metal[3]);
    // Glowing chest cavity
    b.rect(6, mid ? 10 : 7, 14, mid ? 4 : 7, gemRamp[4]);
    b.rect(8, mid ? 11 : 8, 10, 3, white);
    // Upward light rays
    b.line(13, 11, 8, 1, gemRamp[4]);
    b.line(13, 11, 13, 0, white);
    b.line(13, 11, 18, 1, gemRamp[4]);
    b.pset(9, 4, white);
    b.pset(16, 3, gemRamp[4]);
    addLightSpot(light, 13, 10, theme.gemHex, mid ? 7 : 9, 0.62);
    addLightSpot(light, 13, 8, "#ffffff", 5, 0.38);
  } else {
    // Opened: resting tilted lid & gleaming remaining treasure
    b.rect(5, 5, 16, 5, wood[0]);
    b.rect(6, 5, 14, 2, wood[2]);
    b.rect(6, 5, 2, 5, metal[1]);
    b.rect(18, 5, 2, 5, metal[0]);
    b.rect(6, 10, 14, 3, darkVelvet);
    // Remaining coins & faceted rarity jewel nestled in open vault
    for (let x = 7; x <= 18; x++) {
      b.pset(x, 12, x % 3 === 0 ? hexToU32("#ffe066") : metal[2]);
      if (x % 2 === 0) b.pset(x, 11, hexToU32("#ffe066"));
    }
    b.pset(10, 11, gemRamp[4]);
    b.pset(15, 11, white);
    b.rect(11, 13, 4, 2, metal[1]);
    addLightSpot(light, 13, 11, theme.gemHex, 4, 0.25);
  }

  b.smoothEdge();
  b.applyRimLight(gemRamp[4], phase === "opened" ? 0.1 : 0.24, 0.2);
  b.applySelout(mixU32(wood[0], out, 0.45), out, 0.32);
  return finalizeBaked(b, light, 13, 21, RARITY_INFO[rarity].color);
}

export function getPa1ChestFrame(
  rarity: Rarity,
  phase: ChestPhase,
  frameIdx = 0
): BakedInteractSprite {
  const f = phase === "locked" || phase === "unlocked" ? frameIdx & 1 : 0;
  const key = `${rarity}|${phase}|${f}`;
  let spr = chestCache.get(key);
  if (!spr) {
    spr = buildPa1Chest(rarity, phase, f);
    chestCache.set(key, spr);
  }
  return spr;
}

export function drawPa1CampChest(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    rarity: Rarity;
    state: "locked" | "unlocked" | "opened";
    openedAt?: number;
    time: number;
    focusMode?: InteractFocusMode;
    lightBatch?: LightDrawCollector;
  }
) {
  const { rarity, state, openedAt, time, focusMode = "none", lightBatch } = opts;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);

  let phase: ChestPhase = state;
  if (state === "opened" && openedAt !== undefined) {
    const dt = time - openedAt;
    if (dt >= 0 && dt < 0.14) phase = "opening_0";
    else if (dt >= 0 && dt < 0.28) phase = "opening_1";
  }

  const frameIdx = Math.floor(time * (rarity === "cursed" || rarity === "legendary" ? 4.5 : 3)) & 1;
  const spr = getPa1ChestFrame(rarity, phase, frameIdx);
  const dx = sx - spr.anchorX;
  const dy = sy - spr.anchorY;

  drawGroundedShadow(ctx, sx, sy, 9.5, 2.5, 0.36);

  if (focusMode !== "none") {
    ctx.drawImage(spr.rimCanvas, dx, dy);
  }
  ctx.drawImage(spr.colorCanvas, dx, dy);

  // Additive shimmer glow (suppressed somewhat when already looted)
  drawChestLight(
    ctx,
    spr.lightCanvas,
    dx,
    dy,
    phase === "opened" ? 0.22 : state === "unlocked" ? 0.72 : 0.38,
    lightBatch
  );

  if (focusMode !== "none" && state !== "opened") {
    drawInteractFocusReticle(
      ctx,
      sx,
      sy,
      11,
      19,
      RARITY_INFO[rarity].color,
      time,
      focusMode
    );
  }
}

function buildPa1StashSprite(state: StashVisualState, frameIdx: number): BakedInteractSprite {
  const W = 30;
  const H = 30;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const frame = frameIdx & 1;
  const slate = hueRamp(4, { hue: 220, sat: 0.24, lightMin: 0.16, lightMax: 0.5 });
  const wood = hueRamp(4, { hue: 28, sat: 0.68, lightMin: 0.2, lightMax: 0.62, shift: 16 });
  const brass = hueRamp(4, { hue: 44, sat: 0.88, lightMin: 0.32, lightMax: 0.88, shift: 14 });
  const accentHex = state === "starter" ? "#ffe066" : "#5ef2ff";
  const accentRamp = hueRampFromHex(accentHex, 4, { span: 0.44, satBoost: 0.1 });
  const out = hexToU32("#100d1a");
  const white = hexToU32("#ffffff");

  // Sculpted beveled stone dais (y 21..27, x 3..26)
  for (let y = 21; y <= 27; y++) {
    const inset = y === 21 || y === 27 ? 1 : 0;
    for (let x = 3 + inset; x <= 26 - inset; x++) {
      const lx = (x - 3) / 23;
      const ly = (y - 21) / 6;
      const val = 0.64 - lx * 0.26 - ly * 0.25;
      b.pset(x, y, slate[clamp(Math.floor(val * slate.length), 0, slate.length - 1)]);
    }
  }
  b.rect(5, 22, 20, 1, accentRamp[frame === 0 ? 2 : 3]);
  b.pset(5, 26, brass[2]);
  b.pset(24, 26, brass[1]);

  // Rolled traveler map/scroll tucked beside chest on pedestal
  b.rect(4, 17, 3, 5, hexToU32("#d8c29d"));
  b.rect(4, 17, 2, 2, hexToU32("#fff0d4"));
  b.rect(4, 19, 3, 1, hexToU32("#b05a3c"));

  // Personal chest trunk body (x 7..22, y 14..22)
  for (let y = 14; y <= 22; y++) {
    for (let x = 7; x <= 22; x++) {
      const lx = (x - 7) / 15;
      const ly = (y - 14) / 8;
      let val = 0.66 - lx * 0.28 - ly * 0.2;
      if (y === 18) val -= 0.16;
      b.pset(x, y, wood[clamp(Math.floor(val * wood.length), 0, wood.length - 1)]);
    }
  }
  b.rect(8, 13, 2, 10, brass[2]);
  b.rect(8, 13, 1, 8, brass[3]);
  b.rect(20, 13, 2, 10, brass[1]);
  b.rect(20, 13, 1, 8, brass[2]);

  if (state === "open") {
    // Lid popped open showing glowing weapon & compartment glint
    b.rect(7, 5, 16, 6, wood[1]);
    b.rect(8, 5, 14, 2, wood[3]);
    b.rect(8, 5, 2, 6, brass[2]);
    b.rect(20, 5, 2, 6, brass[1]);
    b.rect(8, 11, 14, 3, hexToU32("#1c1222"));
    b.rect(10, 12, 10, 2, accentRamp[3]);
    b.pset(15, 11, white);
    addLightSpot(light, 15, 12, accentHex, 8, 0.78);
  } else {
    // Domed chest lid (y 7..13)
    for (let y = 7; y <= 13; y++) {
      const inset = y === 7 ? 1 : 0;
      for (let x = 7 + inset; x <= 22 - inset; x++) {
        const lx = (x - 7) / 15;
        const ny = (y - 7) / 6;
        let val = 0.85 - lx * 0.28 - ny * 0.2;
        if (y === 10) val -= 0.14;
        b.pset(x, y, wood[clamp(Math.floor(val * wood.length), 0, wood.length - 1)]);
      }
    }
    b.rect(8, 7, 2, 6, brass[2]);
    b.rect(20, 7, 2, 6, brass[1]);
    b.rect(7, 13, 16, 2, brass[2]);
    b.rect(7, 13, 9, 1, brass[3]);
    if (state === "starter") {
      b.rect(10, 13, 10, 1, white);
    }
    // Ornate lock plate + glowing keyhole gem
    b.rect(12, 12, 6, 5, brass[2]);
    b.rect(12, 12, 3, 4, brass[3]);
    drawFacetedGem(b, 14.5, 14.5, 1.8, 2, accentRamp, white, frame);
    addLightSpot(light, 15, 14, accentHex, state === "starter" ? 8 : 5, state === "starter" ? 0.75 : 0.42);
  }

  b.smoothEdge();
  b.applyRimLight(accentRamp[3], state === "starter" ? 0.28 : 0.18, 0.22);
  b.applySelout(mixU32(slate[0], out, 0.45), out, 0.34);
  return finalizeBaked(b, light, 15, 27, accentHex);
}

export function getPa1StashFrame(state: StashVisualState, frameIdx = 0): BakedInteractSprite {
  const f = frameIdx & 1;
  const key = `${state}|${f}`;
  let spr = stashCache.get(key);
  if (!spr) {
    spr = buildPa1StashSprite(state, f);
    stashCache.set(key, spr);
  }
  return spr;
}

export function drawPa1StashChest(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    needsStarterStash: boolean;
    modalOpen?: boolean;
    time: number;
    focusMode?: InteractFocusMode;
    lightBatch?: LightDrawCollector;
  }
) {
  const { needsStarterStash, modalOpen = false, time, focusMode = "none", lightBatch } = opts;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);
  const state: StashVisualState = modalOpen ? "open" : needsStarterStash ? "starter" : "normal";
  const frameIdx = Math.floor(time * (needsStarterStash ? 6 : 3)) & 1;
  const spr = getPa1StashFrame(state, frameIdx);
  const dx = sx - spr.anchorX;
  const dy = sy - spr.anchorY;

  drawGroundedShadow(ctx, sx, sy, 13, 3, 0.38);
  if (focusMode !== "none") ctx.drawImage(spr.rimCanvas, dx, dy);
  ctx.drawImage(spr.colorCanvas, dx, dy);

  drawChestLight(
    ctx,
    spr.lightCanvas,
    dx,
    dy,
    needsStarterStash ? 0.82 : focusMode !== "none" ? 0.65 : 0.4,
    lightBatch
  );

  if (focusMode !== "none") {
    drawInteractFocusReticle(
      ctx,
      sx,
      sy,
      14,
      25,
      needsStarterStash ? "#ffe066" : "#5ef2ff",
      time,
      focusMode
    );
  }
}

function buildPa1GachaSprite(state: GachaVisualState, frameIdx: number): BakedInteractSprite {
  const W = 38;
  const H = 42;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const frame = frameIdx & 1;
  const onyx = hueRamp(4, { hue: 266, sat: 0.34, lightMin: 0.14, lightMax: 0.44 });
  const gold = hueRamp(4, { hue: 43, sat: 0.9, lightMin: 0.3, lightMax: 0.9, shift: 16 });
  const prismRamp = hueRampFromHex("#ff88f2", 5, { span: 0.46, satBoost: 0.12 });
  const rainbowCol = hexToU32(CHROMA_RAINBOW[frame === 0 ? 4 : 5]);
  const out = hexToU32("#0e0918");
  const white = hexToU32("#ffffff");

  // Octagonal stepped sanctuary dais (y 28..38, x 4..33)
  for (let y = 28; y <= 38; y++) {
    const chamfer = y <= 30 || y >= 36 ? 3 : y <= 31 || y >= 35 ? 1 : 0;
    for (let x = 4 + chamfer; x <= 33 - chamfer; x++) {
      const lx = (x - 4) / 29;
      const ly = (y - 28) / 10;
      const val = 0.66 - lx * 0.28 - ly * 0.24;
      b.pset(x, y, onyx[clamp(Math.floor(val * onyx.length), 0, onyx.length - 1)]);
    }
  }
  // Golden inlaid astral circle & corner rune pillars
  b.rect(8, 30, 22, 1, gold[2]);
  b.rect(8, 36, 22, 1, gold[1]);
  b.rect(10, 32, 18, 2, rainbowCol);
  b.rect(13, 32, 12, 2, gold[3]);

  // 4 mini carved obelisk corner finials
  for (const [px, py] of [
    [6, 26],
    [30, 26],
    [7, 33],
    [29, 33],
  ]) {
    b.rect(px, py, 2, 5, onyx[2]);
    b.pset(px, py - 1, frame === 0 ? gold[3] : rainbowCol);
  }

  // Levitating starlight Gacha chest suspended above dais (centered at x=19, y=17)
  const chestY = state === "open" ? 8 : 9 + (frame === 0 ? 0 : -1);
  if (state === "open") {
    b.rect(11, chestY, 16, 6, onyx[1]);
    b.rect(12, chestY, 14, 2, gold[3]);
    b.rect(11, chestY + 6, 16, 8, onyx[2]);
    b.rect(12, chestY + 5, 14, 3, white);
    b.line(19, chestY + 5, 13, 1, gold[3]);
    b.line(19, chestY + 5, 19, 0, white);
    b.line(19, chestY + 5, 25, 1, rainbowCol);
    addLightSpot(light, 19, chestY + 6, "#ffe066", 10, 0.64);
  } else {
    // Ornate floating crown-chest
    for (let y = 0; y < 13; y++) {
      const yy = chestY + y;
      const inset = y === 0 ? 1 : 0;
      for (let x = 11 + inset; x <= 26 - inset; x++) {
        const lx = (x - 11) / 15;
        const ly = y / 12;
        const val = 0.8 - lx * 0.28 - ly * 0.22;
        b.pset(x, yy, onyx[clamp(Math.floor(val * onyx.length), 0, onyx.length - 1)]);
      }
    }
    // Gold filigree frame + wing crests
    b.rect(12, chestY, 2, 13, gold[2]);
    b.rect(24, chestY, 2, 13, gold[1]);
    b.rect(11, chestY + 6, 16, 2, gold[3]);
    b.rect(9, chestY + 3, 2, 4, gold[2]);
    b.rect(27, chestY + 3, 2, 4, gold[1]);
    // Starlight crest on top
    b.rect(16, chestY - 2, 6, 2, gold[3]);
    b.pset(18, chestY - 3, white);
    b.pset(19, chestY - 3, white);
    // Prism diamond lock
    drawFacetedGem(b, 18.5, chestY + 7.5, 2.3, 2.5, prismRamp, white, frame);
    addLightSpot(light, 19, chestY + 7, "#ff88f2", 10, 0.72);
    addLightSpot(light, 19, 32, "#ffe066", 7, 0.36);
  }

  b.smoothEdge();
  b.applyRimLight(gold[3], 0.24, 0.24);
  b.applySelout(mixU32(onyx[0], out, 0.45), out, 0.32);
  return finalizeBaked(b, light, 19, 38, "#ff99cc");
}

export function getPa1GachaFrame(state: GachaVisualState, frameIdx = 0): BakedInteractSprite {
  const f = frameIdx & 1;
  const key = `${state}|${f}`;
  let spr = gachaCache.get(key);
  if (!spr) {
    spr = buildPa1GachaSprite(state, f);
    gachaCache.set(key, spr);
  }
  return spr;
}

export function drawPa1GachaAltar(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    modalOpen?: boolean;
    time: number;
    focusMode?: InteractFocusMode;
    lightBatch?: LightDrawCollector;
  }
) {
  const { modalOpen = false, time, focusMode = "none", lightBatch } = opts;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);
  const state: GachaVisualState = modalOpen ? "open" : "normal";
  const frameIdx = Math.floor(time * (focusMode !== "none" ? 5 : 3)) & 1;
  const spr = getPa1GachaFrame(state, frameIdx);
  const dx = sx - spr.anchorX;
  const dy = sy - spr.anchorY;

  drawGroundedShadow(ctx, sx, sy, 16, 3.5, 0.4);
  if (focusMode !== "none") ctx.drawImage(spr.rimCanvas, dx, dy);
  ctx.drawImage(spr.colorCanvas, dx, dy);

  drawChestLight(
    ctx,
    spr.lightCanvas,
    dx,
    dy,
    focusMode !== "none" || modalOpen ? 0.85 : 0.62,
    lightBatch
  );

  // Orbiting starlight shards around hovering gacha chest (1 cos/sin instead of 4!)
  const speed = focusMode !== "none" ? 3.8 : 2.5;
  const baseA = time * speed;
  const c0 = Math.cos(baseA);
  const s0 = Math.sin(baseA);
  const rbOffset = Math.floor(time * 4);
  const rbLen = CHROMA_RAINBOW.length;
  for (let i = 0; i < 4; i++) {
    const ci = i === 0 ? c0 : i === 1 ? -s0 : i === 2 ? -c0 : s0;
    const si = i === 0 ? s0 : i === 1 ? c0 : i === 2 ? -s0 : -c0;
    const ox = Math.round(sx + ci * 14);
    const oy = Math.round(sy - 21 + si * 5);
    ctx.fillStyle = i === 0 ? "#ffffff" : CHROMA_RAINBOW[(i + rbOffset) % rbLen]!;
    ctx.fillRect(ox - 1, oy, 3, 1);
    ctx.fillRect(ox, oy - 1, 1, 3);
  }

  if (focusMode !== "none") {
    drawInteractFocusReticle(ctx, sx, sy, 17, 36, "#ff99cc", time, focusMode);
  }
}

export function buildPa1LegacyChestSprites() {
  return {
    chestLocked: getPa1ChestFrame("rare", "locked", 0).colorCanvas,
    chestUnlocked: getPa1ChestFrame("rare", "unlocked", 0).colorCanvas,
    chestOpened: getPa1ChestFrame("rare", "opened", 0).colorCanvas,
  };
}
