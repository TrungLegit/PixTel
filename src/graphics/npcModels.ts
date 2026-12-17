import type { NpcDef } from "../data/types";
import {
  clearFrame,
  createFrame,
  hex,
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
import {
  clampFinite,
  createSafeCanvas,
  isCanvasDrawable,
  releaseCanvas,
  safeDrawImage,
  safeDrawSubImage,
} from "../vfx/graphicsSafety";
import type { CompiledSprite } from "./pixelSprites";
import { PixelBuf, hexToU32, hueRamp } from "./pixelCraft";
import {
  buildHoverRimCanvasFromPixels,
  drawGroundedShadow,
  drawInteractFocusReticle,
  type InteractFocusMode,
} from "./interactHighlight";

export type NpcKind = NpcDef["kind"];

export const ALL_PA1_NPC_KINDS: readonly NpcKind[] = [
  "elder",
  "blacksmith",
  "merchant",
  "gatekeeper",
  "scout",
  "artisan",
  "scholar",
  "herbalist",
  "smelter",
  "pyromancer",
  "cryomancer",
  "chronicle",
  "curator",
] as const;

const NPC_ID_TO_PA1_KIND: Readonly<Record<string, NpcKind>> = {
  npc_elder: "elder",
  elder: "elder",
  npc_blacksmith: "blacksmith",
  blacksmith: "blacksmith",
  npc_merchant: "merchant",
  merchant: "merchant",
  npc_gatekeeper: "gatekeeper",
  gatekeeper: "gatekeeper",
  npc_scout_meadow: "scout",
  scout_meadow: "scout",
  scout: "scout",
  npc_angler_beach: "artisan",
  angler_beach: "artisan",
  artisan: "artisan",
  npc_scholar_quartz: "scholar",
  scholar_quartz: "scholar",
  scholar: "scholar",
  npc_herbalist_marsh: "herbalist",
  herbalist_marsh: "herbalist",
  herbalist: "herbalist",
  npc_smelter_amber: "smelter",
  smelter_amber: "smelter",
  smelter: "smelter",
  npc_pyromancer_volcano: "pyromancer",
  pyromancer_volcano: "pyromancer",
  pyromancer: "pyromancer",
  npc_cryomancer_ice: "cryomancer",
  cryomancer_ice: "cryomancer",
  cryomancer: "cryomancer",
  npc_chronicle_ruins: "chronicle",
  chronicle_ruins: "chronicle",
  chronicle: "chronicle",
  npc_curator_dungeon: "curator",
  curator_dungeon: "curator",
  curator: "curator",
};

/** Maps any of the 13 ALL_NPCS IDs, sprite keys, or kinds to its canonical PA1 NpcKind. */
export function npcIdToPa1Kind(npcId: string): NpcKind | null {
  return NPC_ID_TO_PA1_KIND[npcId] ?? null;
}

/** Returns true for all 13 Origin Town, Regional, and Sanctum Specialist NPCs. */
export function isPa1Npc(npcId: string): boolean {
  return npcIdToPa1Kind(npcId) !== null;
}

export interface BakedPa1Sprite {
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  colorCanvas: HTMLCanvasElement;
  lightCanvas: HTMLCanvasElement;
  readonly bleachedCanvas: HTMLCanvasElement;
  readonly whiteCanvas: HTMLCanvasElement;
  readonly hoverCanvas: HTMLCanvasElement;
  actor: PixelfxActor;
  /** Non-allocating inspection helpers for VRAM telemetry. */
  hasWhiteCanvas?(): boolean;
  hasBleachedCanvas?(): boolean;
  hasHoverCanvas?(): boolean;
}

interface ReleasableBakedPa1Sprite extends BakedPa1Sprite {
  _releaseCanvases?: () => void;
}

const SKIN_RAMP = ["#ffe2c6", "#eda87a", "#b8714a", "#78422a"].map((c) => hex(c) >>> 0);
const SKIN_TANNED_RAMP = ["#f5cda6", "#d69060", "#9c5c38", "#61331c"].map((c) => hex(c) >>> 0);
const SKIN_FROST_RAMP = ["#f4f8ff", "#d4dff2", "#9bb0cc", "#647a99"].map((c) => hex(c) >>> 0);
const INK_WARM = hex("#140d1a") >>> 0;
const SEAM_WARM = hex("#291e30") >>> 0;
const EYELID_WARM = hex("#593122") >>> 0;
const EYELID_FROST = hex("#38587a") >>> 0;

function rampList(list: [string, string, string, string]): number[] {
  return list.map((c) => hex(c) >>> 0);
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
  const rad2 = rad * rad;
  const cr = color & 0xff;
  const cg = (color >>> 8) & 0xff;
  const cb = (color >>> 16) & 0xff;
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > rad2) continue;
      const px = Math.round(gx + dx);
      const py = Math.round(gy + dy);
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      const dist = Math.sqrt(d2) / rad;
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
): ReleasableBakedPa1Sprite {
  const maskData = new Uint8Array(w * h);
  const pixels = new Uint32Array(w * h);
  const rawColor = new Uint32Array(w * h);
  rawColor.set(frame.color);

  const { canvas: colorCanvas, ctx: cCtx } = createSafeCanvas(w, h);
  if (cCtx) {
    const cImg = cCtx.createImageData(w, h);
    new Uint32Array(cImg.data.buffer).set(rawColor);
    cCtx.putImageData(cImg, 0, 0);
  }

  const { canvas: lightCanvas, ctx: lCtx } = createSafeCanvas(w, h);
  if (lCtx) {
    const lImg = lCtx.createImageData(w, h);
    const lDst = new Uint32Array(lImg.data.buffer);
    const lSrc = frame.light;
    for (let i = 0; i < lSrc.length; i++) {
      const px = lSrc[i];
      const r = px & 255;
      const g = (px >>> 8) & 255;
      const b = (px >>> 16) & 255;
      const a = r > g ? (r > b ? r : b) : (g > b ? g : b);
      if (a === 0) {
        lDst[i] = 0;
      } else {
        const inv = 255 / a;
        lDst[i] =
          ((a << 24) |
            (Math.min(255, (b * inv + 0.5) | 0) << 16) |
            (Math.min(255, (g * inv + 0.5) | 0) << 8) |
            Math.min(255, (r * inv + 0.5) | 0)) >>>
          0;
      }
    }
    lCtx.putImageData(lImg, 0, 0);
  }

  for (let i = 0; i < rawColor.length; i++) {
    const col = rawColor[i];
    if ((col >>> 24) > 128) {
      maskData[i] = 1;
      pixels[i] = col;
    }
  }

  // Lazy-bake whiteCanvas, bleachedCanvas, and hoverCanvas on first demand to save ~50% NPC VRAM!
  let whiteCanvasCache: HTMLCanvasElement | null = null;
  let bleachedCanvasCache: HTMLCanvasElement | null = null;
  let hoverCanvasCache: HTMLCanvasElement | null = null;

  const ensureWhiteCanvas = (): HTMLCanvasElement => {
    if (whiteCanvasCache) return whiteCanvasCache;
    const { canvas, ctx } = createSafeCanvas(w, h);
    if (ctx) {
      const img = ctx.createImageData(w, h);
      const dst = new Uint32Array(img.data.buffer);
      for (let i = 0; i < pixels.length; i++) {
        if ((pixels[i] >>> 24) > 128) dst[i] = 0xffffffff;
      }
      ctx.putImageData(img, 0, 0);
    }
    whiteCanvasCache = canvas;
    return canvas;
  };

  const ensureBleachedCanvas = (): HTMLCanvasElement => {
    if (bleachedCanvasCache) return bleachedCanvasCache;
    const { canvas, ctx } = createSafeCanvas(w, h);
    if (ctx) {
      const img = ctx.createImageData(w, h);
      const dst = new Uint32Array(img.data.buffer);
      for (let i = 0; i < pixels.length; i++) {
        const col = pixels[i];
        if ((col >>> 24) > 128) dst[i] = toBleachedColor(col);
      }
      ctx.putImageData(img, 0, 0);
    }
    bleachedCanvasCache = canvas;
    return canvas;
  };

  const ensureHoverCanvas = (): HTMLCanvasElement => {
    if (hoverCanvasCache) return hoverCanvasCache;
    try {
      hoverCanvasCache = buildHoverRimCanvasFromPixels(rawColor, w, h, rimHex);
    } catch {
      hoverCanvasCache = createSafeCanvas(w, h).canvas;
    }
    return hoverCanvasCache;
  };

  return {
    w,
    h,
    anchorX,
    anchorY,
    colorCanvas,
    lightCanvas,
    get bleachedCanvas(): HTMLCanvasElement {
      return ensureBleachedCanvas();
    },
    get whiteCanvas(): HTMLCanvasElement {
      return ensureWhiteCanvas();
    },
    get hoverCanvas(): HTMLCanvasElement {
      return ensureHoverCanvas();
    },
    hasWhiteCanvas(): boolean {
      return whiteCanvasCache !== null;
    },
    hasBleachedCanvas(): boolean {
      return bleachedCanvasCache !== null;
    },
    hasHoverCanvas(): boolean {
      return hoverCanvasCache !== null;
    },
    _releaseCanvases(): void {
      releaseCanvas(colorCanvas);
      releaseCanvas(lightCanvas);
      if (whiteCanvasCache) {
        releaseCanvas(whiteCanvasCache);
        whiteCanvasCache = null;
      }
      if (bleachedCanvasCache) {
        releaseCanvas(bleachedCanvasCache);
        bleachedCanvasCache = null;
      }
      if (hoverCanvasCache) {
        releaseCanvas(hoverCanvasCache);
        hoverCanvasCache = null;
      }
    },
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

function rectSafe(
  buf: Uint32Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  rw: number,
  rh: number,
  col: number
) {
  const iw = Math.max(1, Math.round(rw));
  const ih = Math.max(1, Math.round(rh));
  for (let dy = 0; dy < ih; dy++) {
    for (let dx = 0; dx < iw; dx++) {
      plotSafe(buf, w, h, x0 + dx, y0 + dy, col);
    }
  }
}

function lineSafe(
  buf: Uint32Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: number
) {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 128; guard++) {
    plotSafe(buf, w, h, ix0, iy0, col);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

// =========================================================================
// 1. ALL 13 ORIGIN TOWN, REGIONAL & SANCTUM SPECIALIST NPCs IN PA1 (2.5D)
// =========================================================================

interface NpcPoseThemeBundle {
  pose: Record<string, number | string | boolean | undefined>;
  theme: PixelfxPosedTheme;
  rimHex: string;
  /** True when face is open (so frame 3 renders a crisp 1-frame eye blink). */
  openFaceBlink: boolean;
  /** Ambient warm/elemental ground pool glow color emitted into lightBatch. */
  ambientPoolColor: number;
  ambientPoolStrength: number;
}

function buildNpcPoseAndTheme(
  kind: NpcKind,
  frameIdx: number,
  facing: number
): NpcPoseThemeBundle {
  const f = ((frameIdx % 4) + 4) % 4;
  const breathe = f === 1 ? -0.55 : f === 2 ? -1.05 : f === 3 ? -0.45 : 0;
  const headNod = f === 1 ? -0.15 : f === 2 ? -0.25 : f === 3 ? 0.1 : 0;
  const toolBob = f === 1 ? -1.1 : f === 2 ? -2.0 : f === 3 ? -0.8 : 0;
  const dir = facing < 0 ? -1 : 1;
  const blink = f === 3;

  switch (kind) {
    case "elder":
      return {
        rimHex: "#ffe066",
        openFaceBlink: true,
        ambientPoolColor: hex("#ffd866") >>> 0,
        ambientPoolStrength: 0.34,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.2 - breathe,
          lean: 0.4,
          hy: headNod,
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
          haloPhase: f,
          shell: rampList(["#6d9ef5", "#3d66c4", "#233c82", "#13204f"]),
          core: rampList(["#ffe885", "#e0a938", "#946418", "#54360a"]),
          head: rampList(["#ffe885", "#e0a938", "#946418", "#54360a"]),
          face: SKIN_RAMP,
          boots: rampList(["#5d4885", "#3c2c5c", "#24193b", "#140c24"]),
          cloak: rampList(["#94b8ff", "#4975db", "#284599", "#15255c"]),
          hair: rampList(["#ffffff", "#e2ecff", "#a9bad9", "#6c7ea1"]),
          shield: rampList(["#ffffff", "#9ef6ff", "#4898c4", "#245275"]),
          ink: INK_WARM,
          seam: SEAM_WARM,
          mark: hex("#ffe066") >>> 0,
          eye: blink ? undefined : (hex("#7af8ff") >>> 0),
          weaponColors: {
            hi: hex("#ffffff") >>> 0,
            a: f === 1 || f === 2 ? (hex("#8affff") >>> 0) : (hex("#5ef2ff") >>> 0),
            b: hex("#2899cc") >>> 0,
            d: hex("#155078") >>> 0,
            gold: hex("#ffe066") >>> 0,
            goldD: hex("#996e1c") >>> 0,
            wood: hex("#8a5832") >>> 0,
            woodD: hex("#4a2c16") >>> 0,
          },
        },
      };

    case "blacksmith": {
      // Distinct hammer lift-tap cycle: rest -> lift high -> tap strike -> rebound
      const hLift = f === 0 ? 0 : f === 1 ? -2.8 : f === 2 ? 0.6 : -1.1;
      const hSwing = f === 0 ? 0 : f === 1 ? -0.22 : f === 2 ? 0.14 : -0.06;
      return {
        rimHex: "#ff9944",
        openFaceBlink: true,
        ambientPoolColor: hex("#ff7722") >>> 0,
        ambientPoolStrength: 0.42,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.6 - breathe,
          lean: 0.7 + (f === 2 ? 0.35 : 0),
          hy: headNod,
          fx: 8.2,
          fy: -17.5 + hLift,
          bx: -4.5,
          by: -14.5,
          ffx: 3.8,
          fbx: -3.6,
          sa: -1.16 + hSwing,
          weapon: "hammer",
        },
        theme: {
          bareHands: true,
          headgear: "hair",
          armorShape: "tunic",
          bootsShape: "treads",
          haloPhase: f,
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
          eye: blink ? undefined : (hex("#ffe066") >>> 0),
          weaponColors: {
            hi: hex("#fff4d2") >>> 0,
            a: hex("#c6d6ee") >>> 0,
            b: hex("#7f8fab") >>> 0,
            d: hex("#43506b") >>> 0,
            gold: f === 2 ? (hex("#ffe066") >>> 0) : (hex("#ff8833") >>> 0),
            goldD: hex("#a83812") >>> 0,
            grip: hex("#6e3c22") >>> 0,
            gripD: hex("#3b1d0f") >>> 0,
          },
        },
      };
    }

    case "merchant": {
      const swing = f === 1 ? 0.7 : f === 3 ? -0.7 : 0;
      return {
        rimHex: "#44ee88",
        openFaceBlink: true,
        ambientPoolColor: hex("#44ee88") >>> 0,
        ambientPoolStrength: 0.36,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.3 - breathe,
          lean: 0.4,
          hy: headNod,
          fx: 7.5 + swing,
          fy: -16 + toolBob * 0.7,
          bx: -4.2,
          by: -15,
          ffx: 3.3,
          fbx: -3.3,
          sa: -0.35,
        },
        theme: {
          bareHands: true,
          gender: "female",
          headgear: "gear_hood",
          backAccessory: "cape",
          armorShape: "mantle",
          bootsShape: "strider",
          haloPhase: f,
          shell: rampList(["#6ef29e", "#28b86a", "#147545", "#094227"]),
          core: rampList(["#c9894b", "#8f5829", "#593314", "#331b08"]),
          head: rampList(["#6ef29e", "#28b86a", "#147545", "#094227"]),
          face: SKIN_RAMP,
          boots: rampList(["#7d5233", "#57361e", "#361f0f", "#1f1006"]),
          cloak: rampList(["#80ffaf", "#32c975", "#19804b", "#0b4729"]),
          hair: rampList(["#ffe08a", "#d49b3d", "#8c5b1b", "#54320a"]),
          shield: rampList(["#ffffff", "#8affc2", "#28b86a", "#126b3d"]),
          ink: INK_WARM,
          seam: SEAM_WARM,
          mark: hex("#ffe066") >>> 0,
          eye: blink ? undefined : (hex("#80ffbf") >>> 0),
          helmetAccent: hex("#ffe066") >>> 0,
        },
      };
    }

    case "gatekeeper":
      // Veyra: Sanctum Sentinel with cyan halberd gleam + floating shield crest
      return {
        rimHex: "#5ef2ff",
        openFaceBlink: true,
        ambientPoolColor: hex("#5ef2ff") >>> 0,
        ambientPoolStrength: 0.38,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.0 - breathe,
          lean: 0.25,
          hy: headNod,
          fx: 7.8,
          fy: -16.2 + toolBob * 0.5,
          bx: -4.8,
          by: -15.4 + breathe * 0.4,
          ffx: 3.6,
          fbx: -3.6,
          sa: -1.46 + toolBob * 0.025,
          weapon: "b1_refract_lance",
        },
        theme: {
          bareHands: false,
          gender: "female",
          headgear: "gear_crest",
          backAccessory: "cape",
          armorShape: "aegis",
          bootsShape: "greaves",
          shielded: true,
          asymmetricPauldron: true,
          haloPhase: f,
          shell: rampList(["#e6f2ff", "#9bb4d9", "#536c94", "#283857"]),
          core: rampList(["#72f5ff", "#2ea7d9", "#175e8a", "#0c2e4d"]),
          head: rampList(["#dcecff", "#8fa9cf", "#4d648a", "#253452"]),
          face: SKIN_RAMP,
          boots: rampList(["#b8cde8", "#6d85ad", "#3b4e73", "#1d2842"]),
          cloak: rampList(["#7aa7ff", "#3b65cf", "#1f398a", "#101e52"]),
          hair: rampList(["#dff6ff", "#8eb6d9", "#4f7299", "#284061"]),
          shield: rampList(["#ffffff", "#85f4ff", "#2d92c4", "#154a70"]),
          ink: INK_WARM,
          seam: SEAM_WARM,
          mark: hex("#5ef2ff") >>> 0,
          armorAccent: hex("#5ef2ff") >>> 0,
          helmetAccent: hex("#72f5ff") >>> 0,
          eye: blink ? undefined : (hex("#5ef2ff") >>> 0),
          weaponColors: {
            hi: hex("#ffffff") >>> 0,
            a: hex("#7ef7ff") >>> 0,
            b: hex("#32a6d9") >>> 0,
            d: hex("#1a5882") >>> 0,
            gold: hex("#5ef2ff") >>> 0,
            goldD: hex("#2378a6") >>> 0,
            dark: hex("#536c94") >>> 0,
            darkD: hex("#283857") >>> 0,
          },
        },
      };

    case "scout": {
      // Rowan: Wind-swept hooded cloak, quiver arrows, recurve bow sway, fluttering feather
      const bowSway = f === 1 ? -0.08 : f === 2 ? -0.14 : f === 3 ? -0.05 : 0;
      return {
        rimHex: "#6ee787",
        openFaceBlink: true,
        ambientPoolColor: hex("#6ee787") >>> 0,
        ambientPoolStrength: 0.3,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.5 - breathe,
          lean: 0.7,
          hy: headNod,
          fx: 7.4,
          fy: -15.4 + toolBob * 0.55,
          bx: -4.4,
          by: -15.0,
          ffx: 4.0,
          fbx: -3.8,
          sa: -0.14 + bowSway,
          weapon: "recurve_bow",
          nocked: true,
        },
        theme: {
          bareHands: true,
          headgear: "ranger_circlet",
          backAccessory: "quiver_cloak",
          armorShape: "leather",
          bootsShape: "strider",
          haloPhase: f,
          featherEmpowered: f === 1 || f === 2,
          shell: rampList(["#7ef098", "#35a85d", "#1b6b3a", "#0d3b20"]),
          core: rampList(["#c98d59", "#8f592c", "#593315", "#331b09"]),
          head: rampList(["#5ed47b", "#288a4b", "#14542d", "#092b17"]),
          face: SKIN_RAMP,
          boots: rampList(["#966037", "#633b1d", "#3d220e", "#241206"]),
          cloak: rampList(["#8aff9e", "#38b563", "#1d733e", "#0e3d21"]),
          hair: rampList(["#c29055", "#8a5c2c", "#543415", "#301b08"]),
          ink: INK_WARM,
          seam: SEAM_WARM,
          mark: hex("#ffe066") >>> 0,
          helmetAccent: hex("#ffe066") >>> 0,
          eye: blink ? undefined : (hex("#8affb0") >>> 0),
          weaponColors: {
            hi: hex("#f2ffe8") >>> 0,
            a: hex("#d6e8c8") >>> 0,
            b: hex("#b87c44") >>> 0,
            d: hex("#633b18") >>> 0,
            gold: hex("#ffe066") >>> 0,
            goldD: hex("#a6761e") >>> 0,
            wood: hex("#9e6534") >>> 0,
            woodD: hex("#573214") >>> 0,
          },
        },
      };
    }

    case "artisan": {
      // Corin: Straw sunhat, bobbing fishing rod + swaying glowing coral pearl bobber
      const rodBob = f === 1 ? -1.4 : f === 2 ? -0.4 : f === 3 ? 0.6 : 0;
      return {
        rimHex: "#38d8ff",
        openFaceBlink: true,
        ambientPoolColor: hex("#38d8ff") >>> 0,
        ambientPoolStrength: 0.34,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.4 - breathe,
          lean: 0.35,
          hy: headNod,
          fx: 7.6,
          fy: -15.6 + rodBob,
          bx: -4.2,
          by: -14.8,
          ffx: 3.6,
          fbx: -3.5,
          sa: -0.5,
        },
        theme: {
          bareHands: true,
          headgear: "hair",
          armorShape: "tunic",
          bootsShape: "strider",
          haloPhase: f,
          shell: rampList(["#7ce4ff", "#2ca6d4", "#166891", "#0b3957"]),
          core: rampList(["#ff99ba", "#e05283", "#942851", "#4f122a"]),
          head: SKIN_TANNED_RAMP,
          face: SKIN_TANNED_RAMP,
          boots: rampList(["#d9a56c", "#9e6d3e", "#633f20", "#38210f"]),
          cloak: rampList(["#ff99ba", "#e05283", "#942851", "#4f122a"]),
          hair: rampList(["#ffe08a", "#c9963e", "#825a1d", "#4a300c"]),
          ink: INK_WARM,
          seam: SEAM_WARM,
          mark: hex("#ff78a8") >>> 0,
          eye: blink ? undefined : (hex("#7ce4ff") >>> 0),
        },
      };
    }

    case "scholar":
      // Lyra: Levitating glowing quartz tome + orbiting crystal shard + glowing monocle
      return {
        rimHex: "#72f5ff",
        openFaceBlink: true,
        ambientPoolColor: hex("#72f5ff") >>> 0,
        ambientPoolStrength: 0.38,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.1 - breathe,
          lean: 0.2,
          hy: headNod,
          fx: 7.4,
          fy: -17.0 + toolBob * 0.6,
          bx: -4.2,
          by: -15.0,
          ffx: 3.2,
          fbx: -3.2,
          sa: -0.4,
        },
        theme: {
          bareHands: true,
          gender: "female",
          headgear: "hair",
          backAccessory: "cape",
          armorShape: "mantle",
          bootsShape: "strider",
          haloPhase: f,
          shell: rampList(["#82d0ff", "#3884c7", "#1d4f87", "#0e294d"]),
          core: rampList(["#f2f9ff", "#bfd6ed", "#7c96b5", "#445773"]),
          head: SKIN_RAMP,
          face: SKIN_RAMP,
          boots: rampList(["#6384b0", "#3b567d", "#213352", "#111b30"]),
          cloak: rampList(["#96e0ff", "#4498db", "#235c96", "#112f54"]),
          hair: rampList(["#ffffff", "#e0ecfa", "#a3b8d4", "#667a99"]),
          ink: INK_WARM,
          seam: SEAM_WARM,
          mark: hex("#72f5ff") >>> 0,
          eye: blink ? undefined : (hex("#72f5ff") >>> 0),
        },
      };

    case "herbalist":
      // Vesper: Bubbling emerald flask + rising luminous vapor pixels + lotus hood
      return {
        rimHex: "#8ee67b",
        openFaceBlink: true,
        ambientPoolColor: hex("#5ef08e") >>> 0,
        ambientPoolStrength: 0.38,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.3 - breathe,
          lean: 0.35,
          hy: headNod,
          fx: 7.4,
          fy: -16.2 + toolBob * 0.55,
          bx: -4.2,
          by: -15.2,
          ffx: 3.3,
          fbx: -3.3,
          sa: -0.3,
        },
        theme: {
          bareHands: true,
          gender: "female",
          headgear: "gear_hood",
          backAccessory: "cape",
          armorShape: "mantle",
          bootsShape: "strider",
          haloPhase: f,
          shell: rampList(["#7cd48e", "#3a9456", "#1d5c35", "#0e301c"]),
          core: rampList(["#f0b5ff", "#b864d6", "#733091", "#3b1452"]),
          head: rampList(["#f2bdff", "#bc6bd9", "#753594", "#3d1854"]),
          face: SKIN_RAMP,
          boots: rampList(["#5c7557", "#3a4f38", "#223022", "#111a12"]),
          cloak: rampList(["#94e89e", "#46a662", "#23693c", "#10361f"]),
          hair: rampList(["#e6c2f5", "#a876bd", "#6a437d", "#3a2147"]),
          ink: INK_WARM,
          seam: SEAM_WARM,
          mark: hex("#ffe885") >>> 0,
          helmetAccent: hex("#f599ff") >>> 0,
          eye: blink ? undefined : (hex("#8ee67b") >>> 0),
        },
      };

    case "smelter": {
      // Durgan: Brass forge goggles glow + molten amber crucible hammer pulse
      const hLift = f === 0 ? 0 : f === 1 ? -2.2 : f === 2 ? 0.5 : -0.9;
      const hSwing = f === 0 ? 0 : f === 1 ? -0.18 : f === 2 ? 0.12 : -0.05;
      return {
        rimHex: "#ffae42",
        openFaceBlink: false, // brass goggles cover eyes — frame 3 does goggle gleam shimmer
        ambientPoolColor: hex("#ff9922") >>> 0,
        ambientPoolStrength: 0.44,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.8 - breathe,
          lean: 0.65,
          hy: headNod,
          fx: 8.2,
          fy: -17.2 + hLift,
          bx: -4.6,
          by: -14.6,
          ffx: 3.9,
          fbx: -3.7,
          sa: -1.2 + hSwing,
          weapon: "hammer",
        },
        theme: {
          bareHands: true,
          headgear: "tinker_goggles",
          armorShape: "tunic",
          bootsShape: "treads",
          asymmetricPauldron: true,
          haloPhase: f,
          shell: rampList(["#ba8054", "#824f2d", "#4f2c17", "#2b150a"]),
          core: rampList(["#ffd166", "#e88924", "#9e460d", "#571f05"]),
          head: rampList(["#ffe082", "#d49435", "#8a5517", "#4d2b08"]),
          face: SKIN_TANNED_RAMP,
          boots: rampList(["#73553d", "#4d3625", "#302015", "#1a1009"]),
          cloak: rampList(["#ffb84d", "#d9751e", "#8a3c0c", "#4a1c04"]),
          hair: rampList(["#786e6c", "#4f4747", "#302a2c", "#1a1619"]),
          ink: INK_WARM,
          seam: SEAM_WARM,
          mark: hex("#ffae42") >>> 0,
          eye: f === 3 ? (hex("#fff6b8") >>> 0) : (hex("#ffae42") >>> 0),
          weaponColors: {
            hi: hex("#fff8c4") >>> 0,
            a: hex("#ffca57") >>> 0,
            b: hex("#d97821") >>> 0,
            d: hex("#73310c") >>> 0,
            gold: f === 2 ? (hex("#ffffff") >>> 0) : (hex("#ffae42") >>> 0),
            goldD: hex("#a6450d") >>> 0,
            wood: hex("#6e4326") >>> 0,
            woodD: hex("#3b200f") >>> 0,
          },
        },
      };
    }

    case "pyromancer":
      // Ignis: 3-point flickering magma crown + blazing volcano staff orb
      return {
        rimHex: "#ff5c38",
        openFaceBlink: true,
        ambientPoolColor: hex("#ff5224") >>> 0,
        ambientPoolStrength: 0.45,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.1 - breathe,
          lean: 0.35,
          hy: headNod,
          fx: 7.6,
          fy: -16.8 + toolBob * 0.65,
          bx: -4.2,
          by: -15.2,
          ffx: 3.4,
          fbx: -3.4,
          sa: -1.42 + toolBob * 0.035,
          weapon: "staff",
        },
        theme: {
          bareHands: true,
          headgear: "gear_crown",
          backAccessory: "cape",
          armorShape: "mantle",
          bootsShape: "strider",
          haloPhase: f,
          shell: rampList(["#ff7547", "#c4351d", "#781912", "#3d090a"]),
          core: rampList(["#706587", "#443c57", "#272138", "#141021"]),
          head: SKIN_RAMP,
          face: SKIN_RAMP,
          boots: rampList(["#544359", "#36293d", "#211726", "#110b14"]),
          cloak: rampList(["#ff914d", "#d9451e", "#871f14", "#470c0b"]),
          hair: rampList(["#5e536b", "#3b3247", "#231c2e", "#120e1a"]),
          ink: INK_WARM,
          seam: SEAM_WARM,
          mark: hex("#ffaa33") >>> 0,
          helmetAccent: f % 2 === 0 ? (hex("#ff6a2b") >>> 0) : (hex("#ffd147") >>> 0),
          eye: blink ? undefined : (hex("#ffbe42") >>> 0),
          weaponColors: {
            hi: hex("#fff7b8") >>> 0,
            a: f === 1 || f === 2 ? (hex("#ff9436") >>> 0) : (hex("#ff5c2b") >>> 0),
            b: hex("#c72d18") >>> 0,
            d: hex("#6e140d") >>> 0,
            gold: hex("#ffaa33") >>> 0,
            goldD: hex("#993e12") >>> 0,
            wood: hex("#453d57") >>> 0,
            woodD: hex("#221c2e") >>> 0,
          },
        },
      };

    case "cryomancer":
      // Glacia: Frost tiara sparkle + permafrost crystal scepter glow
      return {
        rimHex: "#8be7fa",
        openFaceBlink: true,
        ambientPoolColor: hex("#7ae8ff") >>> 0,
        ambientPoolStrength: 0.4,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.0 - breathe,
          lean: 0.2,
          hy: headNod,
          fx: 7.4,
          fy: -16.6 + toolBob * 0.6,
          bx: -4.0,
          by: -15.2,
          ffx: 3.3,
          fbx: -3.3,
          sa: -1.42 + toolBob * 0.03,
          weapon: "astral_staff",
        },
        theme: {
          bareHands: true,
          gender: "female",
          headgear: "gear_crown",
          backAccessory: "cape",
          armorShape: "mantle",
          bootsShape: "strider",
          haloPhase: f,
          shell: rampList(["#ccf5ff", "#6ec4eb", "#3276ab", "#183e66"]),
          core: rampList(["#ffffff", "#d9f3ff", "#8ec2de", "#4b7594"]),
          head: SKIN_FROST_RAMP,
          face: SKIN_FROST_RAMP,
          boots: rampList(["#9dd7f0", "#5394bd", "#2a5a85", "#14304f"]),
          cloak: rampList(["#e6fbff", "#8be7fa", "#4196c7", "#1e5180"]),
          hair: rampList(["#ffffff", "#e3f6ff", "#a9cde6", "#6d93b0"]),
          ink: hex("#0e1c30") >>> 0,
          seam: hex("#234366") >>> 0,
          mark: hex("#c7fbff") >>> 0,
          helmetAccent: f % 2 === 0 ? (hex("#ffffff") >>> 0) : (hex("#8be7fa") >>> 0),
          eye: blink ? undefined : (hex("#7af4ff") >>> 0),
          weaponColors: {
            hi: hex("#ffffff") >>> 0,
            a: hex("#8be7fa") >>> 0,
            b: hex("#45a8d9") >>> 0,
            d: hex("#1d5a8a") >>> 0,
            gold: hex("#d9f9ff") >>> 0,
            goldD: hex("#6bb5d9") >>> 0,
            dark: hex("#5285b5") >>> 0,
            darkD: hex("#244973") >>> 0,
          },
        },
      };

    case "chronicle":
      // Kaelen: Rune-etched greatsword glow + violet hooded knight cape sway
      return {
        rimHex: "#c985ff",
        openFaceBlink: false, // hooded visored knight — frame 3 does violet visor scan shimmer
        ambientPoolColor: hex("#b86eff") >>> 0,
        ambientPoolStrength: 0.4,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.2 - breathe,
          lean: 0.35,
          hy: headNod,
          fx: 7.8,
          fy: -16.2 + toolBob * 0.45,
          bx: -4.4,
          by: -15.0,
          ffx: 3.7,
          fbx: -3.6,
          sa: -1.44 + toolBob * 0.02,
          weapon: "prism_blade",
        },
        theme: {
          bareHands: false,
          headgear: "gear_hood",
          backAccessory: "cape",
          armorShape: "plate",
          bootsShape: "greaves",
          haloPhase: f,
          shell: rampList(["#9f8dc9", "#60508c", "#352a57", "#1a1330"]),
          core: rampList(["#d999ff", "#944ce0", "#552491", "#2b1052"]),
          head: rampList(["#b37be6", "#733bb3", "#411d70", "#210d3d"]),
          face: rampList(["#43345e", "#2b2042", "#1a132b", "#0e0a1a"]),
          boots: rampList(["#7d6ba6", "#4b3d73", "#2b2147", "#150f29"]),
          cloak: rampList(["#d496ff", "#8d47d6", "#51228c", "#280e4d"]),
          hair: rampList(["#9f8dc9", "#60508c", "#352a57", "#1a1330"]),
          ink: INK_WARM,
          seam: SEAM_WARM,
          mark: hex("#d999ff") >>> 0,
          helmetAccent: hex("#d999ff") >>> 0,
          eye: f === 3 ? (hex("#ffffff") >>> 0) : (hex("#d48aff") >>> 0),
          weaponColors: {
            hi: hex("#f5e6ff") >>> 0,
            a: hex("#c4b8db") >>> 0,
            b: hex("#7d6ea3") >>> 0,
            d: hex("#423663") >>> 0,
            gold: f % 2 === 0 ? (hex("#d999ff") >>> 0) : (hex("#ff99ee") >>> 0),
            goldD: hex("#7832b5") >>> 0,
            grip: hex("#4d2a75") >>> 0,
            gripD: hex("#261240") >>> 0,
          },
        },
      };

    case "curator":
    default:
      // Orin: Golden arbiter crown + rotating tri-prism sanctum scepter glow
      return {
        rimHex: "#ffe066",
        openFaceBlink: true,
        ambientPoolColor: hex("#ffe066") >>> 0,
        ambientPoolStrength: 0.42,
        pose: {
          ...READY,
          face: dir,
          crouch: 1.0 - breathe,
          lean: 0.2,
          hy: headNod,
          fx: 7.6,
          fy: -16.6 + toolBob * 0.6,
          bx: -4.2,
          by: -15.2,
          ffx: 3.4,
          fbx: -3.4,
          sa: -1.4 + toolBob * 0.03,
          weapon: "b1_tempest_astrolabe",
        },
        theme: {
          bareHands: true,
          headgear: "royal_crown",
          backAccessory: "cape",
          armorShape: "aegis",
          bootsShape: "strider",
          haloPhase: f,
          shell: rampList(["#8f82f0", "#5244b5", "#2d2275", "#161042"]),
          core: rampList(["#fff099", "#f0b83a", "#a66d14", "#5c3906"]),
          head: rampList(["#fff2a6", "#f0ba3c", "#a86f16", "#5e3b08"]),
          face: SKIN_RAMP,
          boots: rampList(["#6d62bf", "#3f3685", "#241d54", "#120e30"]),
          cloak: rampList(["#a699ff", "#6252cc", "#372a8a", "#1c144f"]),
          hair: rampList(["#ffffff", "#e3e8ff", "#a5aed4", "#687299"]),
          ink: INK_WARM,
          seam: SEAM_WARM,
          mark: hex("#5ef2ff") >>> 0,
          armorAccent: hex("#ffe066") >>> 0,
          eye: blink ? undefined : (hex("#ffe066") >>> 0),
          weaponColors: {
            hi: hex("#ffffff") >>> 0,
            a: hex("#5ef2ff") >>> 0,
            b: hex("#2ca6d9") >>> 0,
            d: hex("#175982") >>> 0,
            gold: hex("#ffe066") >>> 0,
            goldD: hex("#a67118") >>> 0,
            wood: hex("#f0b83a") >>> 0,
            woodD: hex("#8f5c12") >>> 0,
          },
        },
      };
  }
}

function bakePa1NpcFrame(kind: NpcKind, frameIdx: number, facing: number, rigScale: number): ReleasableBakedPa1Sprite {
  const safeScale = clampFinite(rigScale, 0.25, 2.5, 0.62);
  const { pose, theme, rimHex, openFaceBlink, ambientPoolColor, ambientPoolStrength } =
    buildNpcPoseAndTheme(kind, frameIdx, facing);
  const out = posedStyled(pose, theme, safeScale) as PixelfxPosedSprite;
  const sk = skeleton(pose) as unknown as { joints: Record<string, number[]> };

  const hiScale = safeScale >= 1.05;
  const midScale = safeScale >= 0.85;
  const w = hiScale ? 76 : midScale ? 58 : 44;
  const h = hiScale ? 76 : midScale ? 58 : 44;
  const anchorX = Math.floor(w / 2);
  const anchorY = hiScale ? 66 : midScale ? 50 : 38;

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
  const u = safeScale / 0.62;
  const pxScale = Math.max(1, Math.round(u));
  const sc = (v: number) => Math.round(v * u);
  const jx = (name: string) => anchorX + Math.round((sk.joints[name]?.[0] ?? 0) * safeScale);
  const jy = (name: string) => anchorY + Math.round((sk.joints[name]?.[1] ?? 0) * safeScale);

  const headX = jx("head");
  const headY = jy("head");
  const crownY = jy("crown");
  const handX = jx("handN");
  const handY = jy("handN");
  const offHandX = jx("handF");
  const offHandY = jy("handF");
  const chestX = jx("chest");
  const chestY = jy("chest");

  // 1-frame gentle eye blink crease on frame 3 for open-face NPCs
  if (f === 3 && openFaceBlink) {
    const lidCol = kind === "cryomancer" ? EYELID_FROST : EYELID_WARM;
    rectSafe(frame.color, w, h, headX + dir * sc(1), headY, pxScale * 2, pxScale, lidCol);
  }

  // Anchor NPC-signature sculpted 1px props & living animated details to solved skeleton joints!
  if (kind === "elder") {
    // Flowing silver-white sage beard below chin with subtle 1px sway
    const beardSway = f === 1 ? dir : f === 2 ? 0 : 0;
    const bx = headX + (dir > 0 ? 0 : -sc(2)) + beardSway;
    rectSafe(frame.color, w, h, bx, headY + sc(1), sc(3), sc(2), hex("#e8f0ff"));
    rectSafe(frame.color, w, h, bx + (dir > 0 ? 0 : sc(1)), headY + sc(3), sc(2), sc(2), hex("#b6c6e3"));
    plotSafe(frame.color, w, h, bx + (dir > 0 ? sc(1) : 0), headY + sc(5), hex("#ffffff"));
    // Floating golden rune mote orbiting near sage shoulder/staff
    const moteX = handX + dir * sc(2) + (f === 1 ? 1 : f === 3 ? -1 : 0);
    const moteY = crownY - sc(2) + (f === 1 || f === 2 ? -1 : 0);
    rectSafe(frame.color, w, h, moteX, moteY, pxScale, pxScale, hex("#ffe885"));
    plotSafe(frame.color, w, h, moteX, moteY - 1, hex("#ffffff"));
    addLightRadial(
      frame.light,
      w,
      h,
      moteX,
      moteY,
      hex("#ffe066"),
      (f === 1 || f === 2 ? 6.2 : 4.8) * safeScale,
      0.56
    );
  } else if (kind === "blacksmith") {
    // Crimson-gold forge bandana over forehead & rugged smith beard on lower face
    rectSafe(frame.color, w, h, headX - sc(2), crownY + sc(1), sc(5), pxScale, hex("#ff6a2b"));
    rectSafe(frame.color, w, h, headX + dir * pxScale, crownY + sc(1), pxScale, pxScale, hex("#ffe066"));
    rectSafe(frame.color, w, h, headX + (dir > 0 ? 0 : -sc(2)), headY + sc(1), sc(3), sc(2), hex("#5c341e"));
    rectSafe(frame.color, w, h, headX + dir * pxScale, headY + sc(1), pxScale, pxScale, hex("#8f5634"));
    // Molten ember sparks rising from forging hammer head
    const emX = handX + dir * sc(2);
    const emY = handY - sc(5);
    const sparkRise = f * pxScale;
    rectSafe(frame.color, w, h, emX + dir, emY - sparkRise, pxScale, pxScale, f === 2 ? hex("#ffffff") : hex("#ffae42"));
    plotSafe(frame.color, w, h, emX - dir, emY - ((f + 2) & 3) * pxScale, hex("#ff6622"));
    const emberCol = f === 2 ? hex("#ffe066") : hex("#ff8833");
    addLightRadial(frame.light, w, h, emX, emY, emberCol, (f === 2 ? 7.2 : 5.6) * safeScale, 0.6);
  } else if (kind === "merchant") {
    // Merchant leather satchel pack behind chest (bounces softly) & swinging emerald-gold prism lantern!
    const packBounce = f === 1 || f === 2 ? -1 : 0;
    const packX = chestX - dir * Math.max(3, Math.round(5 * safeScale));
    rectSafe(frame.color, w, h, packX - sc(1), chestY - sc(2) + packBounce, sc(3), sc(5), hex("#8f5829"));
    rectSafe(frame.color, w, h, packX - sc(1), chestY - sc(2) + packBounce, sc(3), pxScale, hex("#ffe066"));
    // Swinging emerald-gold prism lantern held at front hand
    const swingPx = f === 1 ? dir : f === 3 ? -dir : 0;
    const lx = handX + dir * sc(2) + swingPx;
    const ly = handY + sc(1);
    lineSafe(frame.color, w, h, handX + dir, handY, lx, ly - sc(1), hex("#d49b3d"));
    rectSafe(frame.color, w, h, lx - sc(1), ly - sc(1), sc(3), sc(4), hex("#162126"));
    rectSafe(frame.color, w, h, lx - sc(1), ly, sc(3), sc(2), hex("#44ee88"));
    rectSafe(frame.color, w, h, lx, ly, pxScale, pxScale, hex("#ffffff"));
    rectSafe(frame.color, w, h, lx, ly - sc(1), pxScale, pxScale, hex("#ffe066"));
    addLightRadial(
      frame.light,
      w,
      h,
      lx,
      ly + sc(1),
      f % 2 === 0 ? hex("#44ee88") : hex("#ffe066"),
      8.0 * safeScale,
      0.66
    );
  } else if (kind === "gatekeeper") {
    // Veyra: Cyan sanctum halberd crescent axe-fin gleam integrated onto shaft + floating sanctum shield crest
    const hx = handX + dir * sc(1);
    const hy = handY - sc(12);
    rectSafe(frame.color, w, h, hx, hy, sc(3), sc(4), hex("#2ea7d9"));
    rectSafe(frame.color, w, h, hx + dir * sc(1), hy + pxScale, sc(2), sc(2), hex("#72f5ff"));
    // Animated gleam tick sliding up the halberd blade
    rectSafe(frame.color, w, h, hx + dir * sc(2), hy + ((3 - f) * pxScale), pxScale, pxScale, hex("#ffffff"));
    // Floating cyan shield crest diamond near offhand shoulder
    const shX = offHandX - dir * sc(2);
    const shY = offHandY - sc(5) + (f === 1 || f === 2 ? -1 : 0);
    rectSafe(frame.color, w, h, shX, shY - pxScale, pxScale, pxScale * 3, hex("#5ef2ff"));
    rectSafe(frame.color, w, h, shX - pxScale, shY, pxScale * 3, pxScale, hex("#5ef2ff"));
    rectSafe(frame.color, w, h, shX, shY, pxScale, pxScale, hex("#ffffff"));
    addLightRadial(frame.light, w, h, hx + dir * sc(1), hy + sc(1), hex("#5ef2ff"), 6.5 * safeScale, 0.56);
    addLightRadial(frame.light, w, h, shX, shY, hex("#72f5ff"), 5.0 * safeScale, 0.48);
  } else if (kind === "scout") {
    // Rowan: Wind-swept hood-collar flutter, feathered arrow fletch glint & nocked bow tip gleam
    const flutter = f === 1 ? -1 : f === 3 ? 1 : 0;
    const cloakTipX = chestX - dir * sc(5);
    const cloakTipY = chestY + sc(3) + flutter;
    rectSafe(frame.color, w, h, cloakTipX, cloakTipY, sc(2), pxScale, hex("#6ee787"));
    // Fluttering golden-emerald feather tip above circlet
    const ftX = headX - dir * sc(4);
    const ftY = crownY - sc(1) + flutter;
    rectSafe(frame.color, w, h, ftX, ftY, pxScale, pxScale, f % 2 === 0 ? hex("#ffe066") : hex("#ffffff"));
    // Nocked wind-arrow tip glint
    const tipX = handX + dir * sc(5);
    const tipY = handY;
    rectSafe(frame.color, w, h, tipX, tipY, pxScale, pxScale, hex("#e8fff0"));
    addLightRadial(frame.light, w, h, tipX, tipY, hex("#6ee787"), 4.6 * safeScale, 0.44);
  } else if (kind === "artisan") {
    // Corin: Wide woven straw sunhat with coral ribbon + bobbing fishing rod + swaying glowing coral pearl bobber
    const brimW = sc(10);
    const brimX = headX - Math.floor(brimW / 2);
    const brimY = crownY;
    rectSafe(frame.color, w, h, brimX, brimY, brimW, sc(2), hex("#e8c066"));
    rectSafe(frame.color, w, h, brimX + pxScale, brimY, Math.max(2, brimW - sc(4)), pxScale, hex("#fff0a6"));
    rectSafe(frame.color, w, h, brimX + sc(2), brimY - sc(2), sc(6), sc(2), hex("#d9a84c"));
    rectSafe(frame.color, w, h, brimX + sc(2), brimY - sc(2), sc(3), pxScale, hex("#ffe885"));
    rectSafe(frame.color, w, h, brimX + sc(2), brimY, sc(6), pxScale, hex("#e05283")); // Coral hatband
    // Bamboo fishing rod arching out from handN
    const rodTipX = handX + dir * sc(8);
    const rodTipY = handY - sc(10) + (f === 1 ? -1 : f === 3 ? 1 : 0);
    lineSafe(frame.color, w, h, handX, handY, rodTipX, rodTipY, hex("#c99442"));
    // Taut fishing line & swaying glowing coral pearl bobber
    const bobSway = f === 1 ? dir : f === 3 ? -dir : 0;
    const bobX = rodTipX + bobSway;
    const bobY = rodTipY + sc(8) + (f === 2 ? 1 : 0);
    lineSafe(frame.color, w, h, rodTipX, rodTipY + 1, bobX, bobY - sc(1), hex("#d8f6ff"));
    rectSafe(frame.color, w, h, bobX - pxScale, bobY - pxScale, pxScale * 2 + 1, pxScale * 2 + 1, hex("#ff669e"));
    rectSafe(frame.color, w, h, bobX, bobY - pxScale, pxScale, pxScale, hex("#ffffff"));
    addLightRadial(frame.light, w, h, bobX, bobY, hex("#ff78a8"), 6.2 * safeScale, 0.58);
  } else if (kind === "scholar") {
    // Lyra: Glowing quartz monocle + levitating glowing quartz tome + orbiting crystal shard
    if (f !== 3) {
      const monoX = headX + dir * sc(2);
      rectSafe(frame.color, w, h, monoX, headY, pxScale, pxScale, hex("#ffffff"));
      plotSafe(frame.color, w, h, monoX + dir, headY, hex("#72f5ff"));
    }
    // Levitating open quartz tome bobbing above handN
    const tomeBob = f === 1 ? -1 : f === 2 ? -2 : f === 3 ? -1 : 0;
    const tx = handX + dir * sc(3);
    const ty = handY - sc(3) + tomeBob;
    rectSafe(frame.color, w, h, tx - sc(2), ty - sc(1), sc(5), sc(4), hex("#173a66"));
    rectSafe(frame.color, w, h, tx - sc(1), ty, sc(3), sc(2), hex("#72f5ff"));
    rectSafe(frame.color, w, h, tx, ty, pxScale, pxScale, hex("#ffffff"));
    // Orbiting quartz crystal shard circling above tome
    const orbitDx = f === 0 ? sc(3) : f === 1 ? 0 : f === 2 ? -sc(3) : 0;
    const orbitDy = f === 0 ? -sc(5) : f === 1 ? -sc(7) : f === 2 ? -sc(5) : -sc(4);
    const ox = tx + orbitDx;
    const oy = ty + orbitDy;
    rectSafe(frame.color, w, h, ox, oy - pxScale, pxScale, pxScale * 2, hex("#8af7ff"));
    plotSafe(frame.color, w, h, ox, oy - pxScale, hex("#ffffff"));
    addLightRadial(frame.light, w, h, tx, ty, hex("#72f5ff"), 7.0 * safeScale, 0.62);
    addLightRadial(frame.light, w, h, ox, oy, hex("#aefbff"), 4.2 * safeScale, 0.5);
  } else if (kind === "herbalist") {
    // Vesper: Lotus blossom crest on hood + bubbling emerald flask + rising luminous vapor pixels
    rectSafe(frame.color, w, h, headX - sc(1), crownY - pxScale, sc(3), pxScale, hex("#f599ff"));
    rectSafe(frame.color, w, h, headX, crownY - sc(2), pxScale, pxScale, hex("#ffe885"));
    // Bubbling emerald apothecary flask in handN
    const fx = handX + dir * sc(2);
    const fy = handY;
    rectSafe(frame.color, w, h, fx, fy - sc(2), pxScale, sc(2), hex("#b864d6")); // cork/neck
    rectSafe(frame.color, w, h, fx - sc(1), fy, sc(3), sc(3), hex("#1d5c35"));
    rectSafe(frame.color, w, h, fx - sc(1), fy + pxScale, sc(3), sc(2), hex("#44ee88"));
    rectSafe(frame.color, w, h, fx, fy + pxScale, pxScale, pxScale, hex("#ffffff"));
    // Rising luminous emerald vapor pixels above flask neck
    const v1y = fy - sc(3) - f * pxScale;
    const v2y = fy - sc(3) - ((f + 2) & 3) * pxScale;
    rectSafe(frame.color, w, h, fx + (f & 1 ? dir : 0), v1y, pxScale, pxScale, hex("#b8ffaa"));
    plotSafe(frame.color, w, h, fx - dir, v2y, hex("#5ef08e"));
    addLightRadial(frame.light, w, h, fx, fy + pxScale, hex("#5ef08e"), 7.0 * safeScale, 0.64);
  } else if (kind === "smelter") {
    // Durgan: Iron-dark dwarf beard + brass goggles gleam + molten amber crucible hammer pulse
    rectSafe(frame.color, w, h, headX + (dir > 0 ? 0 : -sc(2)), headY + sc(1), sc(3), sc(3), hex("#3a3338"));
    rectSafe(frame.color, w, h, headX + dir * pxScale, headY + sc(1), pxScale, sc(2), hex("#5e555c"));
    // Extra brass goggle glint on frame 3
    if (f === 3) {
      rectSafe(frame.color, w, h, headX + dir * sc(2), crownY + sc(1), pxScale, pxScale, hex("#ffffff"));
    }
    const hmX = handX + dir * sc(2);
    const hmY = handY - sc(5);
    rectSafe(frame.color, w, h, hmX + dir, hmY - ((f + 1) & 3) * pxScale, pxScale, pxScale, hex("#fff099"));
    plotSafe(frame.color, w, h, hmX - dir, hmY + (f === 2 ? pxScale : -pxScale), hex("#ff7722"));
    addLightRadial(
      frame.light,
      w,
      h,
      hmX,
      hmY,
      f === 2 ? hex("#fff08a") : hex("#ffae42"),
      (f === 2 ? 7.8 : 6.0) * safeScale,
      0.66
    );
  } else if (kind === "pyromancer") {
    // Ignis: 3-point flickering magma crown flames + blazing volcano staff embers
    const fl0 = (f & 1) === 0 ? sc(2) : sc(1);
    const fl1 = f === 1 || f === 2 ? sc(3) : sc(2);
    const fl2 = (f & 1) === 1 ? sc(2) : sc(1);
    rectSafe(frame.color, w, h, headX - sc(2), crownY - fl0, pxScale, fl0, hex("#ff5c2b"));
    rectSafe(frame.color, w, h, headX, crownY - fl1, pxScale, fl1, hex("#ffae33"));
    plotSafe(frame.color, w, h, headX, crownY - fl1, hex("#fff7b8"));
    rectSafe(frame.color, w, h, headX + sc(2), crownY - fl2, pxScale, fl2, hex("#ff5c2b"));
    // Rising volcano staff embers
    const stX = handX + dir * sc(2);
    const stY = handY - sc(10);
    rectSafe(frame.color, w, h, stX + (f & 1 ? dir : -dir), stY - f * pxScale, pxScale, pxScale, hex("#fff08a"));
    addLightRadial(frame.light, w, h, headX, crownY - sc(1), hex("#ff6a2b"), 5.2 * safeScale, 0.52);
    addLightRadial(frame.light, w, h, stX, stY, hex("#ff5c2b"), 7.5 * safeScale, 0.64);
  } else if (kind === "cryomancer") {
    // Glacia: Frost tiara sparkle + permafrost crystal scepter drift snowflakes
    const spX = headX + (f === 0 ? 0 : f === 1 ? sc(2) : f === 2 ? 0 : -sc(2));
    const spY = crownY - sc(2) - (f === 2 ? pxScale : 0);
    rectSafe(frame.color, w, h, spX, spY, pxScale, pxScale, hex("#ffffff"));
    plotSafe(frame.color, w, h, headX, crownY - sc(2), hex("#8be7fa"));
    // Floating permafrost snowflake motes near scepter head
    const scepX = handX + dir * sc(2);
    const scepY = handY - sc(10);
    const snowX = scepX + (f === 1 ? sc(3) : f === 3 ? -sc(2) : sc(1));
    const snowY = scepY + (f * pxScale) - sc(2);
    rectSafe(frame.color, w, h, snowX, snowY, pxScale, pxScale, hex("#e8fcff"));
    addLightRadial(frame.light, w, h, headX, crownY - sc(1), hex("#8be7fa"), 4.6 * safeScale, 0.45);
    addLightRadial(frame.light, w, h, scepX, scepY, hex("#8be7fa"), 7.2 * safeScale, 0.62);
  } else if (kind === "chronicle") {
    // Kaelen: Glowing violet knight visor slit + rune-etched greatsword pulsing runes + hood cape edge sway
    rectSafe(
      frame.color,
      w,
      h,
      headX + dir * pxScale,
      headY,
      sc(2),
      pxScale,
      f === 3 ? hex("#ffffff") : hex("#d999ff")
    );
    // Pulsing runes climbing up greatsword blade
    const runeY = handY - sc(4) - f * sc(2);
    const runeX = handX + dir * sc(2);
    rectSafe(frame.color, w, h, runeX, runeY, pxScale, pxScale, hex("#ffffff"));
    plotSafe(frame.color, w, h, runeX, runeY + sc(2), hex("#c985ff"));
    // Subtle violet cape hem trim hugging the back cloak edge
    const capeSway = f === 1 ? -dir : f === 2 ? -dir : 0;
    rectSafe(frame.color, w, h, chestX - dir * sc(4) + capeSway, chestY + sc(4), sc(2), pxScale, hex("#d999ff"));
    addLightRadial(frame.light, w, h, runeX, runeY, hex("#c985ff"), 6.4 * safeScale, 0.58);
  } else if (kind === "curator") {
    // Orin: Golden arbiter crown jewel gleam + 3 rotating tri-prism sanctum motes around scepter head!
    rectSafe(frame.color, w, h, headX + dir * pxScale, crownY - sc(1), pxScale, pxScale, f % 2 === 0 ? hex("#ffffff") : hex("#5ef2ff"));
    const scepX = handX + dir * sc(2);
    const scepY = handY - sc(10);
    const prismCols = [hex("#5ef2ff"), hex("#ffe066"), hex("#ff78d4")];
    for (let k = 0; k < 3; k++) {
      const a = (f * Math.PI) / 2 + (k * Math.PI * 2) / 3;
      const mx = Math.round(scepX + Math.cos(a) * sc(4));
      const my = Math.round(scepY + Math.sin(a) * sc(3));
      rectSafe(frame.color, w, h, mx, my, pxScale, pxScale, prismCols[k]);
    }
    addLightRadial(frame.light, w, h, scepX, scepY, f % 2 === 0 ? hex("#ffe066") : hex("#5ef2ff"), 7.8 * safeScale, 0.65);
  }

  // Subtle warm/elemental ambient light pool around lower body / feet (batched via lightBatch!)
  addLightRadial(
    frame.light,
    w,
    h,
    anchorX,
    anchorY - sc(4),
    ambientPoolColor,
    9.5 * safeScale,
    ambientPoolStrength
  );

  for (const g of out.glows ?? []) {
    addLightRadial(frame.light, w, h, anchorX + g.x, anchorY + g.y, g.color, Math.max(2, g.radius), 0.56);
  }

  return finalizeBakedBuffers(frame, w, h, anchorX, anchorY, safeScale, rimHex);
}

// =========================================================================
// 2. TURRET & OVERLOAD DRONE IN PA 1
// =========================================================================

function bakePa1TurretFrame(frameIdx: number, overclocked: boolean): ReleasableBakedPa1Sprite {
  const w = 24,
    h = 24;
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

function bakePa1DroneFrame(frameIdx: number): ReleasableBakedPa1Sprite {
  const w = 20,
    h = 16;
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
// 3. TRUE-LRU LAZY CACHES & PUBLIC RENDERING API
// =========================================================================

const NPC_CACHE = new Map<string, ReleasableBakedPa1Sprite>();
const SUMMON_CACHE = new Map<string, ReleasableBakedPa1Sprite>();
export const MAX_NPC_CACHE = 160;

export function getNpcCacheStats(): { size: number; maxSize: number } {
  return { size: NPC_CACHE.size, maxSize: MAX_NPC_CACHE };
}

export function getPa1NpcFrame(
  kind: NpcKind,
  frameIdx = 0,
  facing = 1,
  rigScale = 0.62
): BakedPa1Sprite {
  const safeFrame = Number.isFinite(frameIdx) ? Math.floor(frameIdx) : 0;
  const f = ((safeFrame % 4) + 4) % 4;
  const dir = facing < 0 ? -1 : 1;
  const safeScale = clampFinite(rigScale, 0.25, 2.5, 0.62);
  const key = `${kind}|${f}|${dir}|${safeScale.toFixed(2)}`;
  let baked = NPC_CACHE.get(key);
  if (baked) {
    // True LRU promotion
    NPC_CACHE.delete(key);
    NPC_CACHE.set(key, baked);
    return baked;
  }
  while (NPC_CACHE.size >= MAX_NPC_CACHE) {
    const oldestKey = NPC_CACHE.keys().next().value;
    if (oldestKey === undefined) break;
    const evicted = NPC_CACHE.get(oldestKey);
    NPC_CACHE.delete(oldestKey);
    evicted?._releaseCanvases?.();
  }
  baked = bakePa1NpcFrame(kind, f, dir, safeScale);
  NPC_CACHE.set(key, baked);
  return baked;
}

export function getPa1TurretFrame(frameIdx = 0, overclocked = false): BakedPa1Sprite {
  const safeFrame = Number.isFinite(frameIdx) ? Math.floor(frameIdx) : 0;
  const f = ((safeFrame % 4) + 4) % 4;
  const key = `turret|${f}|${overclocked ? 1 : 0}`;
  let baked = SUMMON_CACHE.get(key);
  if (!baked) {
    baked = bakePa1TurretFrame(f, overclocked);
    SUMMON_CACHE.set(key, baked);
  }
  return baked;
}

export function getPa1DroneFrame(frameIdx = 0): BakedPa1Sprite {
  const safeFrame = Number.isFinite(frameIdx) ? Math.floor(frameIdx) : 0;
  const f = ((safeFrame % 4) + 4) % 4;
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
 * with 4-frame idle animation, eye blink, contact shadow, optional hover rim + targeting reticle,
 * and batched additive elemental light.
 */
export function drawPa1Npc(ctx: CanvasRenderingContext2D, kind: NpcKind, opts: DrawPa1NpcOptions) {
  if (!ctx || !Number.isFinite(opts.x) || !Number.isFinite(opts.y)) return;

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

  const safeDrawScale = clampFinite(drawScale, 0.25, 6, 1);
  const safeRigScale = clampFinite(rigScale, 0.25, 2.5, 0.62);
  const safeTime = Number.isFinite(time) ? time : 0;

  const frameIdx = Math.floor(safeTime * 2.4) & 3;
  const baked = getPa1NpcFrame(kind, frameIdx, facing, safeRigScale);
  const dx = Math.round(x - baked.anchorX * safeDrawScale);
  const dy = Math.round(y - baked.anchorY * safeDrawScale);
  const unitScale = safeDrawScale === 1;
  const dw = unitScale ? baked.w : Math.max(1, Math.round(baked.w * safeDrawScale));
  const dh = unitScale ? baked.h : Math.max(1, Math.round(baked.h * safeDrawScale));

  const shadowScale = safeDrawScale * (safeRigScale / 0.62);
  drawGroundedShadow(ctx, x, y, Math.round(6.5 * shadowScale), Math.round(2 * shadowScale), 0.36);

  const prevSmooth = ctx.imageSmoothingEnabled;
  if (prevSmooth) ctx.imageSmoothingEnabled = false;

  if (focusMode !== "none") {
    drawInteractFocusReticle(
      ctx,
      x,
      y,
      Math.round(10 * shadowScale),
      Math.round(28 * shadowScale),
      accentHex,
      safeTime,
      focusMode
    );
    const prevAlpha = ctx.globalAlpha;
    const rimAlpha = focusMode === "active" ? 0.92 : 0.65;
    if (prevAlpha !== rimAlpha) ctx.globalAlpha = rimAlpha;
    const hoverSrc = baked.hoverCanvas;
    if (unitScale) safeDrawImage(ctx, hoverSrc, dx, dy);
    else safeDrawSubImage(ctx, hoverSrc, 0, 0, baked.w, baked.h, dx, dy, dw, dh);
    if (ctx.globalAlpha !== prevAlpha) ctx.globalAlpha = prevAlpha;
  }

  const colorSrc = bleached ? baked.bleachedCanvas : baked.colorCanvas;
  if (unitScale) safeDrawImage(ctx, colorSrc, dx, dy);
  else safeDrawSubImage(ctx, colorSrc, 0, 0, baked.w, baked.h, dx, dy, dw, dh);

  if (!bleached && isCanvasDrawable(baked.lightCanvas)) {
    if (lightBatch) {
      if (unitScale) lightBatch.push(baked.lightCanvas, dx, dy, 1);
      else lightBatch.push(baked.lightCanvas, dx, dy, 1, dw, dh);
    } else {
      const prevComp = ctx.globalCompositeOperation;
      if (prevComp !== "lighter") ctx.globalCompositeOperation = "lighter";
      if (unitScale) safeDrawImage(ctx, baked.lightCanvas, dx, dy);
      else safeDrawSubImage(ctx, baked.lightCanvas, 0, 0, baked.w, baked.h, dx, dy, dw, dh);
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
  if (!ctx || !Number.isFinite(boxSize) || boxSize <= 0) return;
  const size = Math.round(clampFinite(boxSize, 16, 512, 68));
  ctx.clearRect(0, 0, size, size);
  ctx.imageSmoothingEnabled = false;

  // Subtle dark radial vignette pedestal
  ctx.fillStyle = "#100f1e";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#1b1e36";
  ctx.fillRect(3, 3, Math.max(1, size - 6), Math.max(1, size - 6));
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.24;
  ctx.fillRect(6, size - 11, Math.max(1, size - 12), 6);
  ctx.globalAlpha = 1;

  const useHiRig = size >= 64;
  const rigScale = useHiRig ? 1.15 : 0.62;
  const drawScale = useHiRig ? (size >= 88 ? 1.25 : 1) : 1;
  drawPa1Npc(ctx, kind, {
    x: Math.round(size / 2),
    y: size - 6,
    facing: 1,
    drawScale,
    rigScale,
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
  if (!ctx || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeTime = Number.isFinite(opts.time ?? 0) ? (opts.time ?? 0) : 0;
  const frameIdx = Math.floor(safeTime * 6) & 3;
  const baked = getPa1TurretFrame(frameIdx, Boolean(opts.overclocked));
  const dx = Math.round(x - baked.anchorX);
  const dy = Math.round(y - baked.anchorY);
  drawGroundedShadow(ctx, x, y, 7, 2.2, 0.34);
  const src = opts.hitFlash
    ? baked.whiteCanvas
    : opts.bleached
      ? baked.bleachedCanvas
      : baked.colorCanvas;
  safeDrawImage(ctx, src, dx, dy);
  if (!opts.hitFlash && !opts.bleached && isCanvasDrawable(baked.lightCanvas)) {
    if (opts.lightBatch) {
      opts.lightBatch.push(baked.lightCanvas, dx, dy, 1);
    } else {
      const prevComp = ctx.globalCompositeOperation;
      if (prevComp !== "lighter") ctx.globalCompositeOperation = "lighter";
      safeDrawImage(ctx, baked.lightCanvas, dx, dy);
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
  if (!ctx || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const safeTime = Number.isFinite(opts.time ?? 0) ? (opts.time ?? 0) : 0;
  const frameIdx = Math.floor(safeTime * 10) & 3;
  const baked = getPa1DroneFrame(frameIdx);
  const dx = Math.round(x - baked.anchorX);
  const dy = Math.round(y - baked.anchorY);
  const src = opts.bleached ? baked.bleachedCanvas : baked.colorCanvas;
  safeDrawImage(ctx, src, dx, dy);
  if (!opts.bleached && isCanvasDrawable(baked.lightCanvas)) {
    if (opts.lightBatch) {
      opts.lightBatch.push(baked.lightCanvas, dx, dy, 1);
    } else {
      const prevComp = ctx.globalCompositeOperation;
      if (prevComp !== "lighter") ctx.globalCompositeOperation = "lighter";
      safeDrawImage(ctx, baked.lightCanvas, dx, dy);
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
    get whiteRight() {
      return right.whiteCanvas;
    },
    get whiteLeft() {
      return left.whiteCanvas;
    },
    get bleachedRight() {
      return right.bleachedCanvas;
    },
    get bleachedLeft() {
      return left.bleachedCanvas;
    },
    actor: right.actor,
  };
}

export function buildPa1NpcCompiledMap(): Record<string, CompiledSprite> {
  const out: Record<string, CompiledSprite> = {};
  for (const kind of ALL_PA1_NPC_KINDS) {
    out[kind] = toCompiledSprite(getPa1NpcFrame(kind, 0, 1), getPa1NpcFrame(kind, 0, -1));
  }
  return out;
}

export function buildPa1SummonCompiledMap(): { turret: CompiledSprite; drone: CompiledSprite } {
  const t = getPa1TurretFrame(0, false);
  const d = getPa1DroneFrame(0);
  return {
    turret: toCompiledSprite(t, t),
    drone: toCompiledSprite(d, d),
  };
}
