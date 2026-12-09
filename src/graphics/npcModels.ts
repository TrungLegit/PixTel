import type { NpcDef } from "../data/types";

export type NpcKind = NpcDef["kind"];
import {
  clearFrame,
  createFrame,
  hex,
  mix,
  posedStyled,
  READY,
  skeleton,
} from "../vfx/pixelfx/core/index.js";
import type {
  PixelfxActor,
  PixelfxFrame,
  PixelfxPosedSprite,
  PixelfxPosedTheme,
} from "../vfx/pixelfxTypes";
import type { CompiledSprite } from "./pixelSprites";
import { PixelBuf, hexToU32, hueRamp } from "./pixelCraft";
import {
  buildHoverRimCanvasFromPixels,
  drawGroundedShadow,
  drawInteractFocusReticle,
  type InteractFocusMode,
} from "./interactHighlight";

export interface BakedPa1Sprite {
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  colorCanvas: HTMLCanvasElement;
  lightCanvas: HTMLCanvasElement;
  bleachedCanvas: HTMLCanvasElement;
  whiteCanvas: HTMLCanvasElement;
  hoverCanvas: HTMLCanvasElement;
  actor: PixelfxActor;
}

const SKIN_RAMP = ["#ffe2c6", "#eda87a", "#b8714a", "#78422a"].map((c) => hex(c) >>> 0);
const INK_WARM = hex("#140d1a") >>> 0;
const SEAM_WARM = hex("#291e30") >>> 0;

function rampList(list: [string, string, string, string]): number[] {
  return list.map((c) => hex(c) >>> 0);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function toBleachedColor(col: number): number {
  const a = col >>> 24;
  if (a === 0) return 0;
  const r = col & 0xff;
  const g = (col >>> 8) & 0xff;
  const b = (col >>> 16) & 0xff;
  const lum = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
  const br = Math.min(255, Math.round(lum * 0.92 + 10));
  const bg = Math.min(255, Math.round(lum * 0.95 + 12));
  const bb = Math.min(255, Math.round(lum * 1.03 + 16));
  return ((a << 24) | (bb << 16) | (bg << 8) | br) >>> 0;
}

function addLightRadial(
  light: Uint32Array,
  w: number,
  h: number,
  gx: number,
  gy: number,
  color: number,
  radius: number,
  strength = 0.62
) {
  const rad = Math.max(2, Math.ceil(radius));
  const cr = color & 0xff;
  const cg = (color >>> 8) & 0xff;
  const cb = (color >>> 16) & 0xff;
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const px = Math.round(gx + dx);
      const py = Math.round(gy + dy);
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      const dist = Math.hypot(dx, dy) / rad;
      if (dist > 1) continue;
      const k = (1 - dist) * (1 - dist) * strength;
      const idx = py * w + px;
      const cur = light[idx];
      const nr = Math.min(255, (cur & 0xff) + Math.round(cr * k));
      const ng = Math.min(255, ((cur >>> 8) & 0xff) + Math.round(cg * k));
      const nb = Math.min(255, ((cur >>> 16) & 0xff) + Math.round(cb * k));
      light[idx] = ((255 << 24) | (nb << 16) | (ng << 8) | nr) >>> 0;
    }
  }
}

function finalizeBakedBuffers(
  frame: PixelfxFrame,
  w: number,
  h: number,
  anchorX: number,
  anchorY: number,
  rigScale: number,
  rimHex = "#fff4a8"
): BakedPa1Sprite {
  const maskData = new Uint8Array(w * h);
  const pixels = new Uint32Array(w * h);

  const [colorCanvas, cCtx] = makeCanvas(w, h);
  const cImg = cCtx.createImageData(w, h);
  new Uint32Array(cImg.data.buffer).set(frame.color);
  cCtx.putImageData(cImg, 0, 0);

  const [lightCanvas, lCtx] = makeCanvas(w, h);
  const lImg = lCtx.createImageData(w, h);
  new Uint32Array(lImg.data.buffer).set(frame.light);
  lCtx.putImageData(lImg, 0, 0);

  const [whiteCanvas, wCtx] = makeCanvas(w, h);
  const wImg = wCtx.createImageData(w, h);
  const wBuf = new Uint32Array(wImg.data.buffer);

  const [bleachedCanvas, bCtx] = makeCanvas(w, h);
  const bImg = bCtx.createImageData(w, h);
  const bBuf = new Uint32Array(bImg.data.buffer);

  for (let i = 0; i < frame.color.length; i++) {
    const col = frame.color[i];
    if ((col >>> 24) > 128) {
      maskData[i] = 1;
      pixels[i] = col;
      wBuf[i] = 0xffffffff;
      bBuf[i] = toBleachedColor(col);
    }
  }
  wCtx.putImageData(wImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const hoverCanvas = buildHoverRimCanvasFromPixels(frame.color, w, h, rimHex);

  return {
    w,
    h,
    anchorX,
    anchorY,
    colorCanvas,
    lightCanvas,
    bleachedCanvas,
    whiteCanvas,
    hoverCanvas,
    actor: {
      mask: { w, h, data: maskData },
      pixels,
      x: -anchorX,
      y: -anchorY,
      w,
      h,
      head: [0, -Math.round(30 * rigScale)],
      chest: [0, -Math.round(21 * rigScale)],
    },
  };
}

function plotSafe(buf: Uint32Array, w: number, h: number, x: number, y: number, col: number) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= w || iy >= h) return;
  buf[iy * w + ix] = col >>> 0;
}

function rectSafe(buf: Uint32Array, w: number, h: number, x0: number, y0: number, rw: number, rh: number, col: number) {
  for (let dy = 0; dy < rh; dy++) {
    for (let dx = 0; dx < rw; dx++) {
      plotSafe(buf, w, h, x0 + dx, y0 + dy, col);
    }
  }
}

// =========================================================================
// 1. 3 ORIGIN TOWN NPCs IN PA 1 (2.5D Posed & Sculpted Chroma)
// =========================================================================

function buildNpcPoseAndTheme(
  kind: NpcKind,
  frameIdx: number,
  facing: number
): { pose: Record<string, number | string | boolean | undefined>; theme: PixelfxPosedTheme; rimHex: string } {
  const f = ((frameIdx % 4) + 4) % 4;
  const breathe = f === 1 ? -0.55 : f === 2 ? -1.0 : f === 3 ? -0.45 : 0;
  const toolBob = f === 1 ? -1.1 : f === 2 ? -2.0 : f === 3 ? -0.8 : 0;
  const dir = facing < 0 ? -1 : 1;

  if (kind === "elder") {
    return {
      rimHex: "#ffe066",
      pose: {
        ...READY,
        face: dir,
        crouch: 1.2 - breathe,
        lean: 0.4,
        fx: 7.5,
        fy: -16.5 + toolBob * 0.65,
        bx: -4,
        by: -15,
        ffx: 3.5,
        fbx: -3.5,
        sa: -1.38 + toolBob * 0.04,
        weapon: "astral_staff",
      },
      theme: {
        bareHands: true,
        headgear: "royal_crown",
        backAccessory: "cape",
        armorShape: "mantle",
        bootsShape: "strider",
        shell: rampList(["#6d9ef5", "#3d66c4", "#233c82", "#13204f"]),
        core: rampList(["#ffe885", "#e0a938", "#946418", "#54360a"]),
        head: SKIN_RAMP,
        face: SKIN_RAMP,
        boots: rampList(["#5d4885", "#3c2c5c", "#24193b", "#140c24"]),
        cloak: rampList(["#94b8ff", "#4975db", "#284599", "#15255c"]),
        hair: rampList(["#ffffff", "#e2ecff", "#a9bad9", "#6c7ea1"]),
        shield: rampList(["#ffffff", "#9ef6ff", "#4898c4", "#245275"]),
        ink: INK_WARM,
        seam: SEAM_WARM,
        mark: hex("#ffe066") >>> 0,
        eye: hex("#7af8ff") >>> 0,
        weaponColors: {
          hi: hex("#ffffff") >>> 0,
          a: hex("#5ef2ff") >>> 0,
          b: hex("#2899cc") >>> 0,
          d: hex("#155078") >>> 0,
          gold: hex("#ffe066") >>> 0,
          goldD: hex("#996e1c") >>> 0,
          wood: hex("#8a5832") >>> 0,
          woodD: hex("#4a2c16") >>> 0,
        },
      },
    };
  }

  if (kind === "blacksmith") {
    return {
      rimHex: "#ff9944",
      pose: {
        ...READY,
        face: dir,
        crouch: 1.6 - breathe,
        lean: 0.7,
        fx: 8.2,
        fy: -17.5 + toolBob,
        bx: -4.5,
        by: -14.5,
        ffx: 3.8,
        fbx: -3.6,
        sa: -1.16 + toolBob * 0.08,
        weapon: "hammer",
      },
      theme: {
        bareHands: true,
        headgear: "hair",
        armorShape: "tunic",
        bootsShape: "treads",
        shell: rampList(["#cf854e", "#99542e", "#63311a", "#3d1a0d"]),
        core: rampList(["#ff8844", "#c94c24", "#7a2514", "#47130a"]),
        head: SKIN_RAMP,
        face: SKIN_RAMP,
        boots: rampList(["#6b4832", "#4a3020", "#301d12", "#1c1009"]),
        cloak: rampList(["#ff8844", "#c94c24", "#7a2514", "#47130a"]),
        hair: rampList(["#8a5738", "#5e3620", "#3a1e10", "#210e06"]),
        shield: rampList(["#f0f6ff", "#a4b6cf", "#63748f", "#384359"]),
        ink: INK_WARM,
        seam: SEAM_WARM,
        mark: hex("#ffaa33") >>> 0,
        eye: hex("#ffe066") >>> 0,
        weaponColors: {
          hi: hex("#fff4d2") >>> 0,
          a: hex("#c6d6ee") >>> 0,
          b: hex("#7f8fab") >>> 0,
          d: hex("#43506b") >>> 0,
          gold: hex("#ff8833") >>> 0,
          goldD: hex("#a83812") >>> 0,
          grip: hex("#6e3c22") >>> 0,
          gripD: hex("#3b1d0f") >>> 0,
        },
      },
    };
  }

  // Merchant Mira: Emerald traveler cloak + leather satchel pack + glowing alchemy lantern!
  return {
    rimHex: "#44ee88",
    pose: {
      ...READY,
      face: dir,
      crouch: 1.3 - breathe,
      lean: 0.4,
      fx: 7.5,
      fy: -16 + toolBob * 0.7,
      bx: -4.2,
      by: -15,
      ffx: 3.3,
      fbx: -3.3,
      sa: -0.35,
    },
    theme: {
      bareHands: true,
      headgear: "gear_hood",
      backAccessory: "cape",
      armorShape: "mantle",
      bootsShape: "strider",
      shell: rampList(["#6ef29e", "#28b86a", "#147545", "#094227"]),
      core: rampList(["#c9894b", "#8f5829", "#593314", "#331b08"]),
      head: SKIN_RAMP,
      face: SKIN_RAMP,
      boots: rampList(["#7d5233", "#57361e", "#361f0f", "#1f1006"]),
      cloak: rampList(["#80ffaf", "#32c975", "#19804b", "#0b4729"]),
      hair: rampList(["#ffe08a", "#d49b3d", "#8c5b1b", "#54320a"]),
      shield: rampList(["#ffffff", "#8affc2", "#28b86a", "#126b3d"]),
      ink: INK_WARM,
      seam: SEAM_WARM,
      mark: hex("#ffe066") >>> 0,
      eye: hex("#80ffbf") >>> 0,
      helmetAccent: hex("#ffe066") >>> 0,
    },
  };
}

function bakePa1NpcFrame(kind: NpcKind, frameIdx: number, facing: number, rigScale: number): BakedPa1Sprite {
  const { pose, theme, rimHex } = buildNpcPoseAndTheme(kind, frameIdx, facing);
  const out = posedStyled(pose, theme, rigScale) as PixelfxPosedSprite;
  const sk = skeleton(pose) as unknown as { joints: Record<string, number[]> };

  const fullScale = rigScale >= 0.85;
  const w = fullScale ? 58 : 40;
  const h = fullScale ? 58 : 40;
  const anchorX = Math.floor(w / 2);
  const anchorY = fullScale ? 50 : 35;

  const frame: PixelfxFrame = createFrame(w, h, 0, 0);
  clearFrame(frame);

  for (let i = 0; i < out.n; i++) {
    const px = anchorX + out.xs[i];
    const py = anchorY + out.ys[i];
    if (px < 0 || py < 0 || px >= w || py >= h) continue;
    frame.color[py * w + px] = out.color[i] >>> 0;
  }

  const f = ((frameIdx % 4) + 4) % 4;
  const dir = facing < 0 ? -1 : 1;
  const jx = (name: string) => anchorX + Math.round((sk.joints[name]?.[0] ?? 0) * rigScale);
  const jy = (name: string) => anchorY + Math.round((sk.joints[name]?.[1] ?? 0) * rigScale);

  const headX = jx("head");
  const headY = jy("head");
  const handX = jx("handN");
  const handY = jy("handN");
  const chestX = jx("chest");
  const chestY = jy("chest");

  // Anchor NPC-signature sculpted pixel details strictly to solved skeleton joints!
  if (kind === "elder") {
    // Flowing silver-white sage beard below chin
    const bx = headX + (dir > 0 ? 0 : -2);
    rectSafe(frame.color, w, h, bx, headY + 1, 3, 2, hex("#e8f0ff"));
    rectSafe(frame.color, w, h, bx + (dir > 0 ? 0 : 1), headY + 3, 2, 2, hex("#b6c6e3"));
    plotSafe(frame.color, w, h, bx + (dir > 0 ? 1 : 0), headY + 5, hex("#ffffff"));
  } else if (kind === "blacksmith") {
    // Crimson-gold forge bandana over forehead & rugged smith beard on lower face
    const crownY = jy("crown");
    rectSafe(frame.color, w, h, headX - 2, crownY + 1, 5, 1, hex("#ff6a2b"));
    plotSafe(frame.color, w, h, headX + dir, crownY + 1, hex("#ffe066"));
    rectSafe(frame.color, w, h, headX + (dir > 0 ? 0 : -2), headY + 1, 3, 2, hex("#5c341e"));
    plotSafe(frame.color, w, h, headX + dir, headY + 1, hex("#8f5634"));
    // Molten ember pulse on forging hammer head
    const emberCol = f % 2 === 0 ? hex("#ff8833") : hex("#ffe066");
    addLightRadial(frame.light, w, h, handX + dir * 2, handY - 5, emberCol, 5.5 * rigScale, 0.52);
  } else if (kind === "merchant") {
    // Leather supply pack behind chest & glowing emerald prism-lantern held at front hand!
    const packX = chestX - dir * Math.max(3, Math.round(5 * rigScale));
    rectSafe(frame.color, w, h, packX - 1, chestY - 2, 3, 5, hex("#8f5829"));
    rectSafe(frame.color, w, h, packX - 1, chestY - 2, 3, 1, hex("#ffe066"));
    // Hanging emerald-gold prism lantern
    const lx = handX + dir * 2;
    const ly = handY + 1;
    rectSafe(frame.color, w, h, lx - 1, ly - 1, 3, 4, hex("#162126"));
    rectSafe(frame.color, w, h, lx - 1, ly, 3, 2, hex("#44ee88"));
    plotSafe(frame.color, w, h, lx, ly, hex("#ffffff"));
    plotSafe(frame.color, w, h, lx, ly - 1, hex("#ffe066"));
    addLightRadial(
      frame.light,
      w,
      h,
      lx,
      ly + 1,
      f % 2 === 0 ? hex("#44ee88") : hex("#ffe066"),
      7.5 * rigScale,
      0.65
    );
  }

  for (const g of out.glows ?? []) {
    addLightRadial(frame.light, w, h, anchorX + g.x, anchorY + g.y, g.color, Math.max(2, g.radius), 0.56);
  }

  return finalizeBakedBuffers(frame, w, h, anchorX, anchorY, rigScale, rimHex);
}

// =========================================================================
// 2. TURRET & OVERLOAD DRONE IN PA 1
// =========================================================================

function bakePa1TurretFrame(frameIdx: number, overclocked: boolean): BakedPa1Sprite {
  const w = 24, h = 24;
  const b = new PixelBuf(w, h);
  const steel = hueRamp(5, { hue: 214, sat: 0.28, lightMin: 0.18, lightMax: 0.88, shift: 22 });
  const core = overclocked
    ? hueRamp(4, { hue: 44, sat: 0.94, lightMin: 0.36, lightMax: 0.94, shift: 22 })
    : hueRamp(4, { hue: 184, sat: 0.9, lightMin: 0.3, lightMax: 0.92, shift: 22 });
  const brass = hueRamp(4, { hue: 34, sat: 0.82, lightMin: 0.26, lightMax: 0.84, shift: 20 });
  const f = ((frameIdx % 4) + 4) % 4;

  // Tripod steel legs planted cleanly
  b.litCapsule(12, 14, 6, 20, 1.5, 1.0, steel);
  b.litCapsule(12, 14, 18, 20, 1.5, 1.0, steel);
  b.litCapsule(12, 15, 12, 21, 1.4, 1.1, steel);
  // Brass swivel ring
  b.litEllipse(12, 12.5, 5.2, 2.4, brass);
  // Domed armored turret head + twin forward accelerator barrel
  b.litEllipse(12, 9.5, 5.5, 4.4, steel);
  b.rect(14, 8, 7, 3, steel[2]);
  b.rect(14, 8, 6, 1, steel[4]);
  // Rotating energy lens & muzzle glint
  const coreCol = f % 2 === 0 ? core[3] : hexToU32("#ffffff");
  b.rect(10, 8, 4, 3, core[1]);
  b.rect(11, 8, 2, 2, core[2]);
  b.pset(11, 9, coreCol);
  b.pset(20, 9, overclocked ? hexToU32("#ffe066") : hexToU32("#78f9ff"));

  b.smoothEdge();
  b.applyRimLight(steel[4], 0.25, 0.2);
  b.applySelout(steel[1], hexToU32("#0c121c"), 0.34);

  const frame: PixelfxFrame = createFrame(w, h, 0, 0);
  clearFrame(frame);
  frame.color.set(b.px);
  addLightRadial(
    frame.light,
    w,
    h,
    12,
    9,
    overclocked ? hex("#ffe066") : hex("#38e8ff"),
    overclocked ? 7 : 5,
    overclocked ? 0.68 : 0.48
  );
  addLightRadial(frame.light, w, h, 20, 9, overclocked ? hex("#fff4b0") : hex("#8efcff"), 3.5, 0.55);

  return finalizeBakedBuffers(frame, w, h, 12, 21, 0.62, overclocked ? "#ffe066" : "#5ef2ff");
}

function bakePa1DroneFrame(frameIdx: number): BakedPa1Sprite {
  const w = 20, h = 16;
  const b = new PixelBuf(w, h);
  const hull = hueRamp(4, { hue: 196, sat: 0.34, lightMin: 0.22, lightMax: 0.86, shift: 20 });
  const glow = hueRamp(4, { hue: 156, sat: 0.9, lightMin: 0.32, lightMax: 0.92, shift: 24 });
  const f = ((frameIdx % 4) + 4) % 4;
  const hover = f === 1 || f === 2 ? -1 : 0;

  // Main sleek spherical core
  b.litEllipse(10, 8 + hover, 4.4, 3.6, hull);
  // Twin side rotor arms + spinning energy blades
  b.rect(2, 6 + hover, 3, 2, hull[2]);
  b.rect(15, 6 + hover, 3, 2, hull[1]);
  const bladeSpread = f % 2 === 0 ? 3 : 2;
  b.rect(3 - bladeSpread, 4 + hover, bladeSpread * 2 + 1, 1, glow[3]);
  b.rect(16 - bladeSpread, 4 + hover, bladeSpread * 2 + 1, 1, glow[3]);
  // Central emerald scanner lens
  b.rect(8, 7 + hover, 4, 2, glow[2]);
  b.pset(9, 7 + hover, hexToU32("#ffffff"));

  b.smoothEdge();
  b.applyRimLight(hull[3], 0.25, 0.2);
  b.applySelout(hull[1], hexToU32("#0a1418"), 0.34);

  const frame: PixelfxFrame = createFrame(w, h, 0, 0);
  clearFrame(frame);
  frame.color.set(b.px);
  addLightRadial(frame.light, w, h, 10, 8 + hover, hex("#44ee88"), 5, 0.58);

  return finalizeBakedBuffers(frame, w, h, 10, 12, 0.62, "#44ee88");
}

// =========================================================================
// 3. LAZY CACHES & PUBLIC RENDERING API
// =========================================================================

const NPC_CACHE = new Map<string, BakedPa1Sprite>();
const SUMMON_CACHE = new Map<string, BakedPa1Sprite>();
const MAX_NPC_CACHE = 96;

export function getPa1NpcFrame(
  kind: NpcKind,
  frameIdx = 0,
  facing = 1,
  rigScale = 0.62
): BakedPa1Sprite {
  const f = ((Math.floor(frameIdx) % 4) + 4) % 4;
  const dir = facing < 0 ? -1 : 1;
  const key = `${kind}|${f}|${dir}|${rigScale.toFixed(2)}`;
  let baked = NPC_CACHE.get(key);
  if (!baked) {
    if (NPC_CACHE.size >= MAX_NPC_CACHE) NPC_CACHE.clear();
    baked = bakePa1NpcFrame(kind, f, dir, rigScale);
    NPC_CACHE.set(key, baked);
  }
  return baked;
}

export function getPa1TurretFrame(frameIdx = 0, overclocked = false): BakedPa1Sprite {
  const f = ((Math.floor(frameIdx) % 4) + 4) % 4;
  const key = `turret|${f}|${overclocked ? 1 : 0}`;
  let baked = SUMMON_CACHE.get(key);
  if (!baked) {
    baked = bakePa1TurretFrame(f, overclocked);
    SUMMON_CACHE.set(key, baked);
  }
  return baked;
}

export function getPa1DroneFrame(frameIdx = 0): BakedPa1Sprite {
  const f = ((Math.floor(frameIdx) % 4) + 4) % 4;
  const key = `drone|${f}`;
  let baked = SUMMON_CACHE.get(key);
  if (!baked) {
    baked = bakePa1DroneFrame(f);
    SUMMON_CACHE.set(key, baked);
  }
  return baked;
}

export interface LightDrawCollector {
  push(img: HTMLCanvasElement, dx: number, dy: number, alpha: number, dw?: number, dh?: number): void;
}

export interface DrawPa1NpcOptions {
  x: number;
  y: number;
  facing?: number;
  drawScale?: number;
  rigScale?: number;
  time?: number;
  bleached?: boolean;
  focusMode?: InteractFocusMode;
  accentHex?: string;
  lightBatch?: LightDrawCollector;
}

/**
 * Draws a 2.5D Posed & Sculpted Chroma NPC anchored at bottom-center `(x, y)`
 * with idle animation, contact shadow, optional hover rim + targeting reticle, and additive light.
 */
export function drawPa1Npc(ctx: CanvasRenderingContext2D, kind: NpcKind, opts: DrawPa1NpcOptions) {
  const {
    x,
    y,
    facing = 1,
    drawScale = 1,
    rigScale = 0.62,
    time = 0,
    bleached = false,
    focusMode = "none",
    accentHex = "#ffe066",
    lightBatch,
  } = opts;

  const frameIdx = Math.floor(time * 2.4) & 3;
  const baked = getPa1NpcFrame(kind, frameIdx, facing, rigScale);
  const dx = Math.round(x - baked.anchorX * drawScale);
  const dy = Math.round(y - baked.anchorY * drawScale);
  const unitScale = drawScale === 1;
  const dw = unitScale ? baked.w : Math.round(baked.w * drawScale);
  const dh = unitScale ? baked.h : Math.round(baked.h * drawScale);

  drawGroundedShadow(ctx, x, y, Math.round(6.5 * drawScale), Math.round(2 * drawScale), 0.36);

  const prevSmooth = ctx.imageSmoothingEnabled;
  if (prevSmooth) ctx.imageSmoothingEnabled = false;

  if (focusMode !== "none") {
    drawInteractFocusReticle(
      ctx,
      x,
      y,
      Math.round(10 * drawScale),
      Math.round(28 * drawScale),
      accentHex,
      time,
      focusMode
    );
    const prevAlpha = ctx.globalAlpha;
    const rimAlpha = focusMode === "active" ? 0.92 : 0.65;
    if (prevAlpha !== rimAlpha) ctx.globalAlpha = rimAlpha;
    if (unitScale) ctx.drawImage(baked.hoverCanvas, dx, dy);
    else ctx.drawImage(baked.hoverCanvas, 0, 0, baked.w, baked.h, dx, dy, dw, dh);
    if (ctx.globalAlpha !== prevAlpha) ctx.globalAlpha = prevAlpha;
  }

  const colorSrc = bleached ? baked.bleachedCanvas : baked.colorCanvas;
  if (unitScale) ctx.drawImage(colorSrc, dx, dy);
  else ctx.drawImage(colorSrc, 0, 0, baked.w, baked.h, dx, dy, dw, dh);

  if (!bleached) {
    if (lightBatch) {
      if (unitScale) lightBatch.push(baked.lightCanvas, dx, dy, 1);
      else lightBatch.push(baked.lightCanvas, dx, dy, 1, dw, dh);
    } else {
      const prevComp = ctx.globalCompositeOperation;
      if (prevComp !== "lighter") ctx.globalCompositeOperation = "lighter";
      if (unitScale) ctx.drawImage(baked.lightCanvas, dx, dy);
      else ctx.drawImage(baked.lightCanvas, 0, 0, baked.w, baked.h, dx, dy, dw, dh);
      if (ctx.globalCompositeOperation !== prevComp) ctx.globalCompositeOperation = prevComp;
    }
  }

  if (ctx.imageSmoothingEnabled !== prevSmooth) ctx.imageSmoothingEnabled = prevSmooth;
}

/**
 * Draws a centered, crisp zoomed-in NPC portrait onto a UI `<canvas>` for DialogueModal.
 */
export function drawPa1NpcPortrait(
  ctx: CanvasRenderingContext2D,
  kind: NpcKind,
  boxSize: number,
  time = 0,
  accentHex = "#ffe066"
) {
  ctx.clearRect(0, 0, boxSize, boxSize);
  ctx.imageSmoothingEnabled = false;

  // Subtle dark radial vignette pedestal
  ctx.fillStyle = "#100f1e";
  ctx.fillRect(0, 0, boxSize, boxSize);
  ctx.fillStyle = "#1b1e36";
  ctx.fillRect(3, 3, boxSize - 6, boxSize - 6);
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.24;
  ctx.fillRect(6, boxSize - 11, boxSize - 12, 6);
  ctx.globalAlpha = 1;

  const drawScale = boxSize >= 48 ? 2 : 1;
  drawPa1Npc(ctx, kind, {
    x: Math.round(boxSize / 2),
    y: boxSize - 5,
    facing: 1,
    drawScale,
    rigScale: 0.62,
    time,
    accentHex,
  });
}

export function drawPa1Turret(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  opts: { time?: number; overclocked?: boolean; hitFlash?: boolean; bleached?: boolean; lightBatch?: LightDrawCollector }
) {
  const frameIdx = Math.floor((opts.time ?? 0) * 6) & 3;
  const baked = getPa1TurretFrame(frameIdx, Boolean(opts.overclocked));
  const dx = Math.round(x - baked.anchorX);
  const dy = Math.round(y - baked.anchorY);
  drawGroundedShadow(ctx, x, y, 7, 2.2, 0.34);
  const src = opts.hitFlash
    ? baked.whiteCanvas
    : opts.bleached
      ? baked.bleachedCanvas
      : baked.colorCanvas;
  ctx.drawImage(src, dx, dy);
  if (!opts.hitFlash && !opts.bleached) {
    if (opts.lightBatch) {
      opts.lightBatch.push(baked.lightCanvas, dx, dy, 1);
    } else {
      const prevComp = ctx.globalCompositeOperation;
      if (prevComp !== "lighter") ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(baked.lightCanvas, dx, dy);
      if (ctx.globalCompositeOperation !== prevComp) ctx.globalCompositeOperation = prevComp;
    }
  }
}

export function drawPa1Drone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  opts: { time?: number; bleached?: boolean; lightBatch?: LightDrawCollector }
) {
  const frameIdx = Math.floor((opts.time ?? 0) * 10) & 3;
  const baked = getPa1DroneFrame(frameIdx);
  const dx = Math.round(x - baked.anchorX);
  const dy = Math.round(y - baked.anchorY);
  const src = opts.bleached ? baked.bleachedCanvas : baked.colorCanvas;
  ctx.drawImage(src, dx, dy);
  if (!opts.bleached) {
    if (opts.lightBatch) {
      opts.lightBatch.push(baked.lightCanvas, dx, dy, 1);
    } else {
      const prevComp = ctx.globalCompositeOperation;
      if (prevComp !== "lighter") ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(baked.lightCanvas, dx, dy);
      if (ctx.globalCompositeOperation !== prevComp) ctx.globalCompositeOperation = prevComp;
    }
  }
}

function toCompiledSprite(right: BakedPa1Sprite, left: BakedPa1Sprite): CompiledSprite {
  return {
    w: right.w,
    h: right.h,
    right: right.colorCanvas,
    left: left.colorCanvas,
    whiteRight: right.whiteCanvas,
    whiteLeft: left.whiteCanvas,
    bleachedRight: right.bleachedCanvas,
    bleachedLeft: left.bleachedCanvas,
    actor: right.actor,
  };
}

export function buildPa1NpcCompiledMap(): Record<string, CompiledSprite> {
  return {
    elder: toCompiledSprite(getPa1NpcFrame("elder", 0, 1), getPa1NpcFrame("elder", 0, -1)),
    blacksmith: toCompiledSprite(getPa1NpcFrame("blacksmith", 0, 1), getPa1NpcFrame("blacksmith", 0, -1)),
    merchant: toCompiledSprite(getPa1NpcFrame("merchant", 0, 1), getPa1NpcFrame("merchant", 0, -1)),
  };
}

export function buildPa1SummonCompiledMap(): { turret: CompiledSprite; drone: CompiledSprite } {
  const t = getPa1TurretFrame(0, false);
  const d = getPa1DroneFrame(0);
  return {
    turret: toCompiledSprite(t, t),
    drone: toCompiledSprite(d, d),
  };
}
