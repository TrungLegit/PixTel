import { BIOME_CONFIGS, TILE_SIZE, type BiomePalette } from "../../data/worldConfig";
import { MAP_CATALOG } from "../../data/maps";
import type { QualityTier } from "../../dev/previewTypes";
import { TileKind } from "../../world/tileKind";
import { vnCanvasFont } from "../../vfx/vnCanvasFont";
import { drawGroundedShadow } from "../interactHighlight";
import { drawPaperDollHero } from "../paperDoll";
import {
  DUAL_GRID_FRAME_BY_MASK,
  PixelBuf,
  band,
  clamp,
  drawFoliageCluster,
  dualGridMask,
  hash2i,
  hexToU32,
  hueRampFromHex,
  mixU32,
  rgba,
} from "../pixelCraft";
import { sprites, type TileSet } from "../pixelSprites";
import { getClassShowcaseEquipment } from "../pixelfxHeroModels";
import { drawPa1Portal, getPa1PortalFrame } from "../portalModels";

export const MEADOW_VIEW_W = 480;
export const MEADOW_VIEW_H = 270;
export const MEADOW_TILE_SIZE = TILE_SIZE; // 16 px invariant
export const MEADOW_PROP_RADIUS = 6; // WorldProp.radius = 6 px invariant

export const MEADOW_COLS = 30; // 30 * 16 = 480 px
export const MEADOW_ROWS = 17; // 17 * 16 = 272 px (covers 270 px cleanly)

export const MEADOW_TRANSITION_WIPE_MS = 650;
export const MEADOW_TRANSITION_PHASE1_END_MS = 200;
export const MEADOW_TRANSITION_PHASE2_END_MS = 450;
export const MEADOW_TRANSITION_CROSSFADE_MS = 200;

export const MEADOW_PLAQUE_TITLE = "ĐỒNG CỎ XÁM · KHU VỰC FARM LV 1–5";
export const MEADOW_PLAQUE_BADGE_FARM = "BÃI FARM · KHỞI ĐẦU";
export const MEADOW_PLAQUE_BADGE_DANGER = "KHU NGUY HIỂM · LV 1–5";
export const MEADOW_PLAQUE_LOADING = "ĐANG MỞ CỔNG...";

export type MeadowHazardKind =
  | "moss_pool"
  | "acid_pool"
  | "flame_trail"
  | "bleach_zone"
  | "null_frost"
  | "chroma_bloom";

export type MeadowPlaqueBadgeKind = "farm" | "danger";
export type MeadowFrontierMode = "full" | "split";

export interface MeadowPropNode {
  readonly id: number;
  readonly kind: "tree" | "bush" | "flower_bush" | "grass_tuft" | "rock" | "pillar";
  readonly variant: 0 | 1;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly windPhase: number;
}

export interface MeadowHazardNode {
  readonly id: number;
  readonly kind: MeadowHazardKind;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly phase: number;
}

export interface MeadowEnvOptions {
  restoredZone: boolean;
  qualityTier: QualityTier;
  reducedMotion: boolean;
  reducedFlash?: boolean;
  frontierMode?: MeadowFrontierMode;
  windEnabled?: boolean;
  weatherEnabled?: boolean;
  hazardsEnabled?: boolean;
  lightsEnabled?: boolean;
  heroWalkEnabled?: boolean;
  plaqueBadge?: MeadowPlaqueBadgeKind;
  showGrid?: boolean;
  showHitbox?: boolean;
}

export interface MeadowSliceMetrics {
  activeWeatherParticles: number;
  maxWeatherParticles: number;
  weatherDensityPct: number;
  hazardCount: number;
  propCount: number;
  transitionActive: boolean;
  transitionMode: "idle" | "iris-650ms" | "crossfade-200ms";
  transitionElapsedMs: number;
  transitionDurationMs: number;
  lightsActive: boolean;
  restoredTilePct: number;
}

interface SplitTreeSprite {
  trunk: HTMLCanvasElement;
  canopy: HTMLCanvasElement;
}

interface SplitBushSprite {
  base: HTMLCanvasElement;
  top: HTMLCanvasElement;
}

interface BakedHazardFrames {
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

interface HazardVisualSpec {
  readonly rimHex: string;
  readonly darkHex: string;
  readonly midHex: string;
  readonly litHex: string;
  readonly bubbleHex: string;
  readonly warningTickHex: string;
  readonly glowHex: string;
}

const HAZARD_SPECS: Record<MeadowHazardKind, HazardVisualSpec> = {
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

const ALL_HAZARD_KINDS: readonly MeadowHazardKind[] = [
  "moss_pool",
  "acid_pool",
  "flame_trail",
  "bleach_zone",
  "null_frost",
  "chroma_bloom",
];

interface MeadowAssetCache {
  readonly treesRestored: readonly [SplitTreeSprite, SplitTreeSprite];
  readonly treesBleached: readonly [SplitTreeSprite, SplitTreeSprite];
  readonly bushesRestored: readonly [SplitBushSprite, SplitBushSprite, SplitBushSprite];
  readonly bushesBleached: readonly [SplitBushSprite, SplitBushSprite, SplitBushSprite];
  readonly wallSouthShadow16: HTMLCanvasElement;
  readonly waterGlints: readonly [
    HTMLCanvasElement,
    HTMLCanvasElement,
    HTMLCanvasElement,
    HTMLCanvasElement,
  ];
  readonly hazardsRestored: Record<MeadowHazardKind, BakedHazardFrames>;
  readonly hazardsBleached: Record<MeadowHazardKind, BakedHazardFrames>;
  readonly sunlightPool: HTMLCanvasElement;
  readonly flowerGlow: HTMLCanvasElement;
  readonly crystalGlow: HTMLCanvasElement;
  readonly pollenStamp: HTMLCanvasElement;
  readonly leafStampA: HTMLCanvasElement;
  readonly leafStampB: HTMLCanvasElement;
  readonly fireflyCore: HTMLCanvasElement;
  readonly fireflyGlow: HTMLCanvasElement;
  readonly propShadowTree: HTMLCanvasElement;
  readonly propShadowRock: HTMLCanvasElement;
  readonly propShadowBush: HTMLCanvasElement;
}

let cachedAssets: MeadowAssetCache | null = null;

function createOffscreen(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function buildMeadowSplitTree(
  pal: BiomePalette,
  variant: 0 | 1,
  restored: boolean
): SplitTreeSprite {
  const trunkBuf = new PixelBuf(36, 44);
  const canopyBuf = new PixelBuf(36, 44);
  const trunkRamp = hueRampFromHex(pal.trunk, 4, { span: 0.16, shift: 16 });
  const folDeep = mixU32(hexToU32(pal.foliageDark), hexToU32(pal.outline), 0.35);
  const folDark = hexToU32(pal.foliageDark);
  const folMid = hexToU32(pal.foliageMid);
  const folLight = hexToU32(pal.foliageLight);
  const folPeak = mixU32(folLight, hexToU32("#fffbe0"), restored ? 0.32 : 0.16);
  const folRamp = new Uint32Array([folDeep, folDark, folMid, folLight, folPeak]);
  const flower = hexToU32(pal.flower);
  const outDark = hexToU32(pal.outline);
  const outLit = mixU32(folDark, outDark, 0.55);
  const seed = 100 + variant * 73 + 109 * 11;

  const lean = variant === 0 ? -0.8 : 0.8;
  trunkBuf.litCapsule(18, 40, 18 + lean, 23, 4.0, 2.6, trunkRamp);
  trunkBuf.litCapsule(18, 39, 12, 41, 2.1, 1.1, trunkRamp);
  trunkBuf.litCapsule(18, 39, 24, 41, 2.1, 1.1, trunkRamp);
  trunkBuf.litCapsule(18 + lean, 26, 12, 19, 2.2, 1.4, trunkRamp);
  trunkBuf.litCapsule(18 + lean, 26, 24, 20, 2.2, 1.4, trunkRamp);
  // Root grass blades keep trunk planted cleanly on ground
  trunkBuf.pset(11, 41, folDark);
  trunkBuf.pset(12, 40, folMid);
  trunkBuf.pset(13, 41, folLight);
  trunkBuf.pset(22, 41, folDark);
  trunkBuf.pset(23, 40, folMid);
  trunkBuf.pset(24, 41, folDark);
  trunkBuf.smoothEdge();
  trunkBuf.applySelout(mixU32(trunkRamp[0], outDark, 0.45), outDark, 0.34);

  const boughs =
    variant === 0
      ? [
          [11, 20, 8.2, 6.4],
          [25, 20, 8.0, 6.2],
          [18, 19, 10.2, 7.2],
          [14, 13, 8.4, 6.4],
          [22, 14, 7.8, 6.0],
          [17, 9, 7.4, 5.2],
        ]
      : [
          [12, 22, 7.6, 6.0],
          [24, 21, 7.8, 6.0],
          [18, 17, 10.6, 7.5],
          [15, 11, 7.6, 5.8],
          [21, 10, 7.0, 5.4],
          [18, 6, 5.8, 4.4],
        ];
  for (let i = 0; i < boughs.length; i++) {
    const [cx, cy, rx, ry] = boughs[i];
    drawFoliageCluster(
      canopyBuf,
      cx,
      cy,
      rx,
      ry,
      folRamp,
      seed + i * 37,
      restored && i >= 2 ? flower : undefined
    );
  }
  canopyBuf.smoothEdge();
  canopyBuf.applyRimLight(folPeak, 0.25, 0.2);
  canopyBuf.applySelout(outLit, outDark, 0.34);

  return {
    trunk: trunkBuf.toCanvas(),
    canopy: canopyBuf.toCanvas(),
  };
}

function buildMeadowBush(
  pal: BiomePalette,
  kind: 0 | 1 | 2,
  restored: boolean
): SplitBushSprite {
  const baseBuf = new PixelBuf(16, 14);
  const topBuf = new PixelBuf(16, 14);
  const folDeep = mixU32(hexToU32(pal.foliageDark), hexToU32(pal.outline), 0.35);
  const folDark = hexToU32(pal.foliageDark);
  const folMid = hexToU32(pal.foliageMid);
  const folLight = hexToU32(pal.foliageLight);
  const folPeak = mixU32(folLight, hexToU32("#fffbe0"), restored ? 0.34 : 0.14);
  const folRamp = new Uint32Array([folDeep, folDark, folMid, folLight, folPeak]);
  const flower = hexToU32(pal.flower);
  const mint = restored ? hexToU32("#70f0b4") : folLight;
  const outDark = hexToU32(pal.outline);
  const outLit = mixU32(folDark, outDark, 0.5);

  if (kind === 2) {
    // Tall meadow grass tuft (roots at y=11..12, swaying blades y=3..10)
    baseBuf.rect(5, 11, 6, 2, folDeep);
    baseBuf.pset(6, 10, folDark);
    baseBuf.pset(9, 10, folDark);

    const blades = [
      [5, 10, 3, 5],
      [7, 10, 6, 3],
      [9, 10, 10, 4],
      [11, 10, 13, 6],
    ];
    for (let i = 0; i < blades.length; i++) {
      const [bx, by, tx, ty] = blades[i];
      topBuf.line(bx, by, tx, ty, i < 2 ? folLight : folMid);
      topBuf.pset(tx, ty, i === 1 && restored ? mint : folPeak);
      topBuf.pset(bx, by - 1, folDark);
    }
    if (restored) {
      topBuf.pset(6, 5, flower);
      topBuf.pset(10, 6, flower);
    }
  } else {
    // Low rooted stem base
    baseBuf.fillEllipse(8, 11, 4.4, 1.8, folDeep);
    baseBuf.rect(5, 10, 6, 1, folDark);

    // Sculpted flowering or mint shrub crown
    const seed = 701 + kind * 59;
    drawFoliageCluster(topBuf, 8, 7.5, 5.4, 3.8, folRamp, seed);
    drawFoliageCluster(topBuf, 5.5, 8.5, 3.2, 2.5, folRamp, seed + 13);
    drawFoliageCluster(topBuf, 10.8, 8.5, 3.0, 2.4, folRamp, seed + 29);
    if (kind === 0) {
      // Wildflower blossoms (#ffdd55 restored, pale gray bleached)
      const blossoms: readonly [number, number][] = [
        [5, 6],
        [9, 5],
        [11, 8],
        [7, 9],
      ];
      for (const [fx, fy] of blossoms) {
        topBuf.pset(fx, fy, flower);
        topBuf.pset(fx, fy - 1, restored ? hexToU32("#fffbe0") : folPeak);
      }
    } else {
      // Mint berry bush highlights (#70f0b4)
      topBuf.pset(6, 6, mint);
      topBuf.pset(10, 7, mint);
      topBuf.pset(8, 5, folPeak);
    }
  }

  topBuf.smoothEdge();
  topBuf.applyRimLight(folPeak, 0.24, 0.2);
  topBuf.applySelout(outLit, outDark, 0.34);

  return {
    base: baseBuf.toCanvas(),
    top: topBuf.toCanvas(),
  };
}

function buildWallSouthShadowCanvas(): HTMLCanvasElement {
  const b = new PixelBuf(16, 4);
  const top = rgba(8, 10, 20, 82);
  const bot = rgba(8, 10, 20, 44);
  b.rect(0, 0, 16, 2, top);
  b.rect(0, 2, 16, 2, bot);
  return b.toCanvas();
}

function buildWaterGlintFrames(): readonly [
  HTMLCanvasElement,
  HTMLCanvasElement,
  HTMLCanvasElement,
  HTMLCanvasElement,
] {
  const frames = [0, 1, 2, 3].map((f) => {
    const b = new PixelBuf(16, 16);
    const bright = hexToU32("#f4ffff");
    const soft = hexToU32("#9ceeff");
    const x1 = (2 + f * 4) & 15;
    const x2 = (10 + f * 3) & 15;
    b.pset(x1, 4, bright);
    b.pset((x1 + 1) & 15, 4, soft);
    b.pset(x2, 11, bright);
    b.pset((x2 - 1 + 16) & 15, 11, soft);
    if ((f & 1) === 0) {
      b.pset((x1 + 6) & 15, 8, soft);
    } else {
      b.pset((x2 + 4) & 15, 2, soft);
    }
    return b.toCanvas();
  });
  return [frames[0], frames[1], frames[2], frames[3]];
}

function toMutedColor(col: number): number {
  const r = col & 0xff;
  const g = (col >>> 8) & 0xff;
  const bl = (col >>> 16) & 0xff;
  const a = (col >>> 24) & 0xff;
  const lum = Math.round(r * 0.3 + g * 0.59 + bl * 0.11);
  return rgba(
    Math.min(255, Math.round(r * 0.25 + lum * 0.72 + 6)),
    Math.min(255, Math.round(g * 0.25 + lum * 0.74 + 8)),
    Math.min(255, Math.round(bl * 0.28 + lum * 0.78 + 12)),
    a
  );
}

function buildHazardSpriteSheet(
  kind: MeadowHazardKind,
  spec: HazardVisualSpec,
  bleached: boolean
): BakedHazardFrames {
  const W = 32;
  const H = 20;
  const cx = 16;
  const cy = 10;
  const rx = 13.5;
  const ry = 7.4;

  const pickCol = (hexStr: string, alpha = 255) => {
    const u = hexToU32(hexStr, alpha);
    return bleached && kind !== "bleach_zone" ? toMutedColor(u) : u;
  };

  const outInk = hexToU32("#100c18");
  const rimCol = pickCol(spec.rimHex);
  const darkCol = pickCol(spec.darkHex, 238);
  const midCol = pickCol(spec.midHex, 238);
  const litCol = pickCol(spec.litHex, 242);
  const bubbleCol = pickCol(spec.bubbleHex);
  const warnTickCol = pickCol(spec.warningTickHex);
  const glowCol = pickCol(spec.glowHex);
  const ramp = new Uint32Array([darkCol, midCol, litCol]);

  const colorFrames: HTMLCanvasElement[] = [];
  const lightFrames: HTMLCanvasElement[] = [];

  for (let frame = 0; frame < 4; frame++) {
    const b = new PixelBuf(W, H);
    const l = new PixelBuf(W, H);

    // 1. Organic hazard puddle body with crisp 1px outer dark outline + 1px warning rim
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
          // Animated dashed/segmented hazard warning border for instant ground readability
          const seg = (Math.floor(Math.atan2(ny, nx) * 4 + frame * 0.75) & 1) === 0;
          const borderCol = seg ? rimCol : warnTickCol;
          b.pset(x, y, borderCol);
          if (!bleached && seg) {
            l.pset(x, y, rgba(glowCol & 0xff, (glowCol >>> 8) & 0xff, (glowCol >>> 16) & 0xff, 90));
          }
          continue;
        }

        const lightVal = clamp(0.45 - nx * 0.25 - ny * 0.32 + (0.77 - d) * 0.16);
        b.pset(x, y, ramp[band(lightVal, ramp.length, x, y, 0.2)]);
      }
    }

    // 2. Top-left specular puddle crescent
    b.line(8, 7, 13, 5, litCol);
    b.pset(9, 6, bubbleCol);

    // 3. 4-frame animated hazard details (bubbles / embers / frost cracks / runes)
    const bx1 = 11 + ((frame * 2) % 7);
    const by1 = 11 - (frame % 3);
    const bx2 = 20 - ((frame * 2) % 5);
    const by2 = 8 + ((frame + 1) % 3);

    if (kind === "flame_trail") {
      // Rising crisp pixel ember tongues
      for (let i = 0; i < 3; i++) {
        const fx = 10 + i * 6 + ((frame + i) & 1);
        const fy = 10 - ((frame + i) % 3);
        b.pset(fx, fy, warnTickCol);
        b.pset(fx, fy - 1, bubbleCol);
        if (!bleached) {
          l.pset(fx, fy - 1, rgba(255, 210, 110, 140));
        }
      }
    } else if (kind === "bleach_zone") {
      // Nullification cross fractures & dead-white static glints
      b.line(12 + (frame & 1), 8, 19 + (frame & 1), 11, bubbleCol);
      b.pset(bx1, by1, bubbleCol);
      b.pset(bx2, by2, rimCol);
    } else {
      // Poison / Acid / Frost / Chroma rising & popping bubbles
      if (frame < 3) {
        b.rect(bx1, by1, 2, 2, rimCol);
        b.pset(bx1, by1, bubbleCol);
      } else {
        // Frame 3: pop ring!
        b.pset(bx1 - 1, by1, bubbleCol);
        b.pset(bx1 + 2, by1, bubbleCol);
        b.pset(bx1, by1 - 1, rimCol);
        b.pset(bx1, by1 + 2, rimCol);
      }
      b.pset(bx2, by2, bubbleCol);
      if (!bleached) {
        l.pset(bx1, by1, rgba(glowCol & 0xff, (glowCol >>> 8) & 0xff, (glowCol >>> 16) & 0xff, 120));
      }
    }

    colorFrames.push(b.toCanvas());
    lightFrames.push(l.toCanvas());
  }

  return {
    w: W,
    h: H,
    anchorX: cx,
    anchorY: cy,
    colorFrames: [colorFrames[0], colorFrames[1], colorFrames[2], colorFrames[3]],
    lightFrames: [lightFrames[0], lightFrames[1], lightFrames[2], lightFrames[3]],
  };
}

function buildRadialLightCanvas(
  w: number,
  h: number,
  hexStr: string,
  strength: number
): HTMLCanvasElement {
  const b = new PixelBuf(w, h);
  const c = hexToU32(hexStr);
  const cr = c & 0xff;
  const cg = (c >>> 8) & 0xff;
  const cb = (c >>> 16) & 0xff;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rx = w * 0.5;
  const ry = h * 0.5;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dist = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
      if (dist >= 1) continue;
      const k = (1 - dist) * (1 - dist) * strength;
      const a = Math.round(clamp(k, 0, 1) * 255);
      if (a <= 4) continue;
      b.pset(x, y, rgba(cr, cg, cb, a));
    }
  }
  return b.toCanvas();
}

function buildEllipseShadowCanvas(rx: number, ry: number, alpha = 0.34): HTMLCanvasElement {
  const irx = Math.max(2, Math.round(rx));
  const iry = Math.max(1, Math.round(ry));
  const w = irx * 2 + 2;
  const h = iry * 2 + 2;
  const cx = irx + 1;
  const cy = iry + 1;
  const b = new PixelBuf(w, h);
  const col = rgba(8, 10, 20, Math.round(alpha * 255));
  for (let dy = -iry; dy <= iry; dy++) {
    const t = dy / (iry + 0.45);
    const span = Math.max(1, Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t))));
    b.rect(cx - span, cy + dy, span * 2, 1, col);
  }
  return b.toCanvas();
}

function buildWeatherStamps(): {
  pollenStamp: HTMLCanvasElement;
  leafStampA: HTMLCanvasElement;
  leafStampB: HTMLCanvasElement;
  fireflyCore: HTMLCanvasElement;
  fireflyGlow: HTMLCanvasElement;
} {
  const pollen = new PixelBuf(2, 2);
  pollen.pset(0, 0, hexToU32("#fff7b8"));
  pollen.pset(1, 0, hexToU32("#ffdd55"));
  pollen.pset(0, 1, hexToU32("#ffdd55", 200));

  const leafA = new PixelBuf(3, 2);
  leafA.pset(0, 0, hexToU32("#b8ffd8"));
  leafA.pset(1, 0, hexToU32("#70f0b4"));
  leafA.pset(2, 1, hexToU32("#2c8c5c"));

  const leafB = new PixelBuf(2, 3);
  leafB.pset(0, 0, hexToU32("#b8ffd8"));
  leafB.pset(0, 1, hexToU32("#70f0b4"));
  leafB.pset(1, 2, hexToU32("#2c8c5c"));

  const fireflyCore = new PixelBuf(2, 2);
  fireflyCore.pset(0, 0, hexToU32("#ffffff"));
  fireflyCore.pset(1, 0, hexToU32("#ffdd55"));
  fireflyCore.pset(0, 1, hexToU32("#ffdd55"));
  fireflyCore.pset(1, 1, hexToU32("#70f0b4", 190));

  const fireflyGlow = buildRadialLightCanvas(8, 8, "#ffdd55", 0.58);

  return {
    pollenStamp: pollen.toCanvas(),
    leafStampA: leafA.toCanvas(),
    leafStampB: leafB.toCanvas(),
    fireflyCore: fireflyCore.toCanvas(),
    fireflyGlow,
  };
}

export function ensureMeadowSliceAssets(): MeadowAssetCache {
  if (cachedAssets) return cachedAssets;

  sprites.warmupMap("meadow");
  vnCanvasFont.warmup([
    MEADOW_PLAQUE_TITLE,
    MEADOW_PLAQUE_BADGE_FARM,
    MEADOW_PLAQUE_BADGE_DANGER,
    MEADOW_PLAQUE_LOADING,
    "ĐỒNG CỎ XÁM",
    "KHU VỰC FARM LV 1–5",
  ]);
  const { ctx: warmCtx } = createOffscreen(1, 1);
  vnCanvasFont.draw(warmCtx, MEADOW_PLAQUE_TITLE, 0, 0, {
    font: "big",
    color: "#ffe066",
    outline: "#0b0914",
  });
  vnCanvasFont.draw(warmCtx, MEADOW_PLAQUE_BADGE_FARM, 0, 0, {
    font: "big",
    color: "#70f0b4",
    outline: "#080a16",
  });
  vnCanvasFont.draw(warmCtx, MEADOW_PLAQUE_BADGE_DANGER, 0, 0, {
    font: "big",
    color: "#ff6688",
    outline: "#080a16",
  });
  vnCanvasFont.draw(warmCtx, MEADOW_PLAQUE_LOADING, 0, 0, {
    font: "big",
    color: "#cbd5e1",
    outline: "#080a16",
  });

  const palR = BIOME_CONFIGS.meadow.restored;
  const palB = BIOME_CONFIGS.meadow.bleached;

  const hazardsRestored = {} as Record<MeadowHazardKind, BakedHazardFrames>;
  const hazardsBleached = {} as Record<MeadowHazardKind, BakedHazardFrames>;
  for (const kind of ALL_HAZARD_KINDS) {
    hazardsRestored[kind] = buildHazardSpriteSheet(kind, HAZARD_SPECS[kind], false);
    hazardsBleached[kind] = buildHazardSpriteSheet(kind, HAZARD_SPECS[kind], true);
  }

  const weatherStamps = buildWeatherStamps();

  cachedAssets = {
    treesRestored: [
      buildMeadowSplitTree(palR, 0, true),
      buildMeadowSplitTree(palR, 1, true),
    ],
    treesBleached: [
      buildMeadowSplitTree(palB, 0, false),
      buildMeadowSplitTree(palB, 1, false),
    ],
    bushesRestored: [
      buildMeadowBush(palR, 0, true),
      buildMeadowBush(palR, 1, true),
      buildMeadowBush(palR, 2, true),
    ],
    bushesBleached: [
      buildMeadowBush(palB, 0, false),
      buildMeadowBush(palB, 1, false),
      buildMeadowBush(palB, 2, false),
    ],
    wallSouthShadow16: buildWallSouthShadowCanvas(),
    waterGlints: buildWaterGlintFrames(),
    hazardsRestored,
    hazardsBleached,
    sunlightPool: buildRadialLightCanvas(64, 44, "#ffe699", 0.38),
    flowerGlow: buildRadialLightCanvas(28, 22, "#ffdd55", 0.34),
    crystalGlow: buildRadialLightCanvas(40, 34, "#70f0b4", 0.44),
    propShadowTree: buildEllipseShadowCanvas(12, 3.2, 0.36),
    propShadowRock: buildEllipseShadowCanvas(8.5, 2.6, 0.34),
    propShadowBush: buildEllipseShadowCanvas(5.5, 2.0, 0.28),
    ...weatherStamps,
  };

  return cachedAssets;
}

/** Public helper so G8 full rollout can render pre-baked 4-frame hazard sprites directly. */
export function drawMeadowHazardSprite(
  ctx: CanvasRenderingContext2D,
  kind: MeadowHazardKind,
  sx: number,
  sy: number,
  frameIdx: number,
  bleached: boolean,
  allowLighter: boolean
): void {
  const assets = ensureMeadowSliceAssets();
  const sheet = bleached ? assets.hazardsBleached[kind] : assets.hazardsRestored[kind];
  const f = frameIdx & 3;
  const dx = Math.round(sx - sheet.anchorX);
  const dy = Math.round(sy - sheet.anchorY);
  ctx.drawImage(sheet.colorFrames[f], dx, dy);
  if (allowLighter && !bleached) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(sheet.lightFrames[f], dx, dy);
    ctx.restore();
  }
}

/** Legacy pre-G8 raw fillRect hazard renderer kept only for side-by-side Before/After benchmarks. */
export function drawLegacyFillRectHazard(
  ctx: CanvasRenderingContext2D,
  kind: MeadowHazardKind,
  sx: number,
  sy: number,
  radius: number,
  elapsed: number,
  seedId: number,
  allowDots = true
): void {
  const r = Math.round(radius * 0.65);
  ctx.fillStyle =
    kind === "acid_pool" || kind === "moss_pool"
      ? "rgba(46, 204, 102, 0.35)"
      : kind === "flame_trail"
        ? "rgba(255, 110, 34, 0.38)"
        : kind === "null_frost"
          ? "rgba(110, 175, 255, 0.34)"
          : kind === "chroma_bloom"
            ? "rgba(255, 102, 196, 0.30)"
            : "rgba(220, 228, 242, 0.36)";
  ctx.fillRect(Math.round(sx) - r, Math.round(sy) - Math.round(r * 0.55), r * 2, Math.round(r * 1.1));
  if (allowDots) {
    ctx.fillStyle =
      kind === "acid_pool" || kind === "moss_pool"
        ? "#66ff88"
        : kind === "flame_trail"
          ? "#ffee55"
          : kind === "null_frost"
            ? "#b266ff"
            : kind === "chroma_bloom"
              ? "#44ee88"
              : "#ffffff";
    const bub = Math.floor(elapsed * 6 + seedId) % 5;
    ctx.fillRect(Math.round(sx) - r + bub * 5, Math.round(sy) - 2, 2, 2);
    ctx.fillRect(Math.round(sx) + r - bub * 4 - 2, Math.round(sy) + 2, 2, 2);
  }
}

/** Legacy pre-G8 dark loading screen overlay kept for side-by-side Before/After comparison. */
export function drawLegacyLoadingOverlay(
  ctx: CanvasRenderingContext2D,
  mapName = "ĐỒNG CỎ XÁM"
): void {
  ctx.fillStyle = "rgba(8, 10, 22, 0.94)";
  ctx.fillRect(0, 0, MEADOW_VIEW_W, MEADOW_VIEW_H);
  ctx.fillStyle = "#5ef2ff";
  ctx.fillRect(0, MEADOW_VIEW_H / 2 - 22, MEADOW_VIEW_W, 2);
  ctx.fillRect(0, MEADOW_VIEW_H / 2 + 22, MEADOW_VIEW_W, 2);
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(mapName, MEADOW_VIEW_W / 2, MEADOW_VIEW_H / 2 - 2);
  ctx.font = "8px monospace";
  ctx.fillStyle = "#c7c9dc";
  ctx.fillText("ĐANG MỞ CỔNG...", MEADOW_VIEW_W / 2, MEADOW_VIEW_H / 2 + 13);
}

const QUALITY_WEATHER_RATIO: Record<QualityTier, number> = {
  high: 1.0,
  medium: 0.5,
  low: 0.2,
  off: 0.0,
};

const MAX_WEATHER_PARTICLES = 20; // 14 pollen/leaves + 6 soft fireflies
const TRANS_MASK_W = 240; // 2x nearest-neighbor -> 480
const TRANS_MASK_H = 135; // 2x nearest-neighbor -> 270
const MAX_YSORT_SLOTS = 32;

const STATIC_PROPS: readonly MeadowPropNode[] = [
  { id: 1, kind: "tree", variant: 0, x: 76, y: 84, radius: MEADOW_PROP_RADIUS, windPhase: 0.2 },
  { id: 2, kind: "tree", variant: 1, x: 404, y: 90, radius: MEADOW_PROP_RADIUS, windPhase: 1.7 },
  { id: 3, kind: "pillar", variant: 0, x: 146, y: 74, radius: MEADOW_PROP_RADIUS, windPhase: 0.0 },
  { id: 4, kind: "rock", variant: 0, x: 256, y: 76, radius: MEADOW_PROP_RADIUS, windPhase: 0.0 },
  { id: 5, kind: "rock", variant: 1, x: 378, y: 214, radius: MEADOW_PROP_RADIUS, windPhase: 0.0 },
  { id: 6, kind: "flower_bush", variant: 0, x: 112, y: 122, radius: MEADOW_PROP_RADIUS, windPhase: 0.4 },
  { id: 7, kind: "bush", variant: 1, x: 174, y: 128, radius: MEADOW_PROP_RADIUS, windPhase: 1.1 },
  { id: 8, kind: "grass_tuft", variant: 0, x: 216, y: 122, radius: MEADOW_PROP_RADIUS, windPhase: 1.9 },
  { id: 9, kind: "flower_bush", variant: 0, x: 252, y: 174, radius: MEADOW_PROP_RADIUS, windPhase: 2.5 },
  { id: 10, kind: "grass_tuft", variant: 1, x: 144, y: 194, radius: MEADOW_PROP_RADIUS, windPhase: 0.8 },
  { id: 11, kind: "bush", variant: 1, x: 350, y: 170, radius: MEADOW_PROP_RADIUS, windPhase: 2.2 },
  { id: 12, kind: "flower_bush", variant: 0, x: 432, y: 144, radius: MEADOW_PROP_RADIUS, windPhase: 3.0 },
  { id: 13, kind: "grass_tuft", variant: 0, x: 64, y: 204, radius: MEADOW_PROP_RADIUS, windPhase: 1.4 },
];

const STATIC_HAZARDS: readonly MeadowHazardNode[] = [
  { id: 101, kind: "moss_pool", x: 116, y: 214, radius: 24, phase: 0.0 },
  { id: 102, kind: "acid_pool", x: 214, y: 222, radius: 24, phase: 1.1 },
  { id: 103, kind: "flame_trail", x: 364, y: 230, radius: 24, phase: 2.2 },
  { id: 104, kind: "bleach_zone", x: 68, y: 162, radius: 24, phase: 0.6 },
];

interface YSortSlot {
  kind: 0 | 1 | 2; // 0=prop, 1=hero, 2=portal
  footY: number;
  index: number;
}

/**
 * Self-contained Ash Meadow (`meadow`) G8 Vertical Slice controller.
 * - Zero runtime heap allocations in `update()` and `render()`.
 * - Dual-Grid `Bleached ↔ Restored` terrain + 4-frame shimmering water + 4 px wall south shadow.
 * - Swaying trees/bushes (`±1 px`) + hero brush-past lean + warm PA-A `lightCanvas`.
 * - 4-frame sharp bordered ground hazards (`0 fillRect` per hazard).
 * - Quality-scaled weather (pollen `#ffdd55`, mint leaves `#70f0b4`, fireflies) + 650 ms Iris/Diamond Pixel Wipe & 2-tier VN Plaque.
 */
export class AshMeadowEnvSlice {
  private readonly assets: MeadowAssetCache;
  private readonly tiles = new Uint8Array(MEADOW_COLS * MEADOW_ROWS);
  private readonly variants = new Uint8Array(MEADOW_COLS * MEADOW_ROWS);
  private readonly restoredGrid = new Uint8Array(MEADOW_COLS * MEADOW_ROWS);

  // Pre-allocated weather SoA buffers (0 GC during update/render)
  private readonly wx = new Float32Array(MAX_WEATHER_PARTICLES);
  private readonly wy = new Float32Array(MAX_WEATHER_PARTICLES);
  private readonly wvx = new Float32Array(MAX_WEATHER_PARTICLES);
  private readonly wvy = new Float32Array(MAX_WEATHER_PARTICLES);
  private readonly wPhase = new Float32Array(MAX_WEATHER_PARTICLES);
  private readonly wKind = new Uint8Array(MAX_WEATHER_PARTICLES); // 0=pollen, 1=leaf, 2=firefly

  // Pre-allocated Y-sort table (0 GC during render)
  private readonly ySlots: YSortSlot[] = Array.from({ length: MAX_YSORT_SLOTS }, () => ({
    kind: 0,
    footY: 0,
    index: 0,
  }));
  private ySlotCount = 0;

  // Pre-allocated 240x135 transition mask offscreen buffer (upscaled 2x NEAREST -> 1 drawImage)
  private readonly transMaskCanvas: HTMLCanvasElement;
  private readonly transMaskCtx: CanvasRenderingContext2D;
  private readonly transMaskImg: ImageData;
  private readonly transMaskU32: Uint32Array;

  // Dynamic simulation state
  private elapsed = 0;
  private heroX = 160;
  private heroY = 148;
  private heroFacing: 1 | -1 = 1;
  private heroMoveTime = 0;

  private lastRestoredZone = true;
  private lastFrontierMode: MeadowFrontierMode = "full";
  private waveActive = false;
  private waveX = 240;
  private waveY = 140;
  private waveRadius = 0;
  private readonly waveMaxRadius = 420;
  private readonly waveSpeed = 260;

  private transitionActive = false;
  private transitionElapsedMs = 0;
  private transitionDurationMs = MEADOW_TRANSITION_WIPE_MS;
  private transitionMode: "idle" | "iris-650ms" | "crossfade-200ms" = "idle";
  private transitionBadge: MeadowPlaqueBadgeKind = "farm";

  constructor() {
    this.assets = ensureMeadowSliceAssets();
    this._initTerrainLayout();
    this._initWeatherParticles();
    this._applyRestoredState(true, "full");

    const { canvas, ctx } = createOffscreen(TRANS_MASK_W, TRANS_MASK_H);
    this.transMaskCanvas = canvas;
    this.transMaskCtx = ctx;
    this.transMaskImg = ctx.createImageData(TRANS_MASK_W, TRANS_MASK_H);
    this.transMaskU32 = new Uint32Array(this.transMaskImg.data.buffer);
  }

  private _initTerrainLayout(): void {
    for (let ty = 0; ty < MEADOW_ROWS; ty++) {
      for (let tx = 0; tx < MEADOW_COLS; tx++) {
        const idx = ty * MEADOW_COLS + tx;
        this.variants[idx] = Math.floor(hash2i(tx, ty, 73) * 4) & 3;
        this.tiles[idx] = TileKind.Ground;
      }
    }

    // North stone perimeter wall (3/4 facade + 4 px south cast shadow) with gate at tx 13..15
    for (let tx = 0; tx < MEADOW_COLS; tx++) {
      if (tx >= 13 && tx <= 15) continue;
      this.tiles[0 * MEADOW_COLS + tx] = TileKind.Wall;
      if (tx < 12 || tx > 16) {
        this.tiles[1 * MEADOW_COLS + tx] = TileKind.Wall;
      }
    }
    // Ruins outpost wall corner on upper-right for extra 3/4 vertical & front wall detail
    for (let tx = 25; tx <= 27; tx++) {
      this.tiles[2 * MEADOW_COLS + tx] = TileKind.Wall;
      this.tiles[3 * MEADOW_COLS + tx] = TileKind.Wall;
    }

    // Winding Meadow River (tx ~18..20)
    for (let ty = 0; ty < MEADOW_ROWS; ty++) {
      const bend = ty < 5 ? -1 : ty > 12 ? 1 : 0;
      const rx = 18 + bend;
      this.tiles[ty * MEADOW_COLS + rx] = TileKind.Water;
      this.tiles[ty * MEADOW_COLS + rx + 1] = TileKind.Water;
    }

    // Flagstone road from gate -> central glade -> timber bridge -> eastern portal pad
    for (let ty = 0; ty <= 9; ty++) {
      this.tiles[ty * MEADOW_COLS + 14] = TileKind.Road;
    }
    for (let tx = 4; tx <= 24; tx++) {
      const roadY = tx < 14 ? 9 : 8;
      const idx = roadY * MEADOW_COLS + tx;
      if (this.tiles[idx] === TileKind.Water) {
        this.tiles[idx] = TileKind.Bridge;
        this.tiles[(roadY + 1) * MEADOW_COLS + tx] = TileKind.Bridge;
      } else {
        this.tiles[idx] = TileKind.Road;
        this.tiles[(roadY + 1) * MEADOW_COLS + tx] = TileKind.Road;
      }
    }
    // Portal plaza apron
    for (let ty = 7; ty <= 10; ty++) {
      for (let tx = 24; tx <= 26; tx++) {
        this.tiles[ty * MEADOW_COLS + tx] = TileKind.Road;
      }
    }
  }

  private _initWeatherParticles(): void {
    for (let i = 0; i < MAX_WEATHER_PARTICLES; i++) {
      this.wx[i] = hash2i(i, 1, 911) * MEADOW_VIEW_W;
      this.wy[i] = 28 + hash2i(i, 2, 911) * (MEADOW_VIEW_H - 42);
      this.wPhase[i] = hash2i(i, 3, 911) * Math.PI * 2;
      if (i < 10) {
        this.wKind[i] = 0; // pollen (#ffdd55)
        this.wvx[i] = 14 + hash2i(i, 4, 911) * 14;
        this.wvy[i] = 2 + hash2i(i, 5, 911) * 4;
      } else if (i < 14) {
        this.wKind[i] = 1; // mint leaves (#70f0b4)
        this.wvx[i] = 18 + hash2i(i, 4, 911) * 14;
        this.wvy[i] = 6 + hash2i(i, 5, 911) * 7;
      } else {
        this.wKind[i] = 2; // soft fireflies
        this.wvx[i] = (hash2i(i, 4, 911) - 0.5) * 10;
        this.wvy[i] = (hash2i(i, 5, 911) - 0.5) * 6;
      }
    }
  }

  private _applyRestoredState(restoredZone: boolean, frontierMode: MeadowFrontierMode): void {
    this.lastRestoredZone = restoredZone;
    this.lastFrontierMode = frontierMode;
    if (!restoredZone) {
      this.restoredGrid.fill(0);
      this.waveActive = false;
      return;
    }
    if (frontierMode === "split") {
      // Organic diagonal Dual-Grid Bleached <-> Restored frontier across Ash Meadow
      for (let ty = 0; ty < MEADOW_ROWS; ty++) {
        for (let tx = 0; tx < MEADOW_COLS; tx++) {
          const threshold = 9.5 + Math.sin(ty * 0.55) * 1.8 - ty * 0.14;
          this.restoredGrid[ty * MEADOW_COLS + tx] = tx >= threshold ? 1 : 0;
        }
      }
      return;
    }
    this.restoredGrid.fill(1);
  }

  /** Triggers a 260 px/s circular ColorRestoration wave across the Ash Meadow tiles. */
  triggerRestorationWave(originX = 240, originY = 142): void {
    this.restoredGrid.fill(0);
    this.waveActive = true;
    this.waveX = originX;
    this.waveY = originY;
    this.waveRadius = 10;
  }

  /** Triggers the 3-phase 650 ms Iris/Diamond Wipe (or static 200 ms Crossfade in reducedMotion/off). */
  triggerTransition(opts: {
    reducedMotion: boolean;
    qualityTier: QualityTier;
    badge?: MeadowPlaqueBadgeKind;
  }): void {
    const useCrossfade = opts.reducedMotion || opts.qualityTier === "off";
    this.transitionActive = true;
    this.transitionElapsedMs = 0;
    this.transitionDurationMs = useCrossfade
      ? MEADOW_TRANSITION_CROSSFADE_MS
      : MEADOW_TRANSITION_WIPE_MS;
    this.transitionMode = useCrossfade ? "crossfade-200ms" : "iris-650ms";
    if (opts.badge) {
      this.transitionBadge = opts.badge;
    }
  }

  /** Deterministic jump to an exact transition timestamp for previews, testing, and GIF capture. */
  setTransitionTimeMs(ms: number | null, opts: {
    reducedMotion: boolean;
    qualityTier: QualityTier;
    badge?: MeadowPlaqueBadgeKind;
  }): void {
    if (ms === null) {
      this.transitionActive = false;
      this.transitionMode = "idle";
      this.transitionElapsedMs = 0;
      return;
    }
    const useCrossfade = opts.reducedMotion || opts.qualityTier === "off";
    this.transitionDurationMs = useCrossfade
      ? MEADOW_TRANSITION_CROSSFADE_MS
      : MEADOW_TRANSITION_WIPE_MS;
    this.transitionMode = useCrossfade ? "crossfade-200ms" : "iris-650ms";
    this.transitionActive = true;
    this.transitionElapsedMs = clamp(ms, 0, this.transitionDurationMs);
    if (opts.badge) {
      this.transitionBadge = opts.badge;
    }
  }

  setHeroPosition(x: number, y: number, facing: 1 | -1 = 1): void {
    this.heroX = x;
    this.heroY = y;
    this.heroFacing = facing;
  }

  setStateFromElapsed(elapsedSec: number, opts: MeadowEnvOptions): void {
    this.elapsed = elapsedSec;
    const frontierMode = opts.frontierMode ?? "full";
    if (opts.restoredZone !== this.lastRestoredZone || frontierMode !== this.lastFrontierMode) {
      this._applyRestoredState(opts.restoredZone, frontierMode);
    }
    if (opts.heroWalkEnabled !== false && !opts.reducedMotion) {
      this._updateHeroPatrol(elapsedSec);
    }
  }

  private _updateHeroPatrol(t: number): void {
    // Smooth figure-loop patrol past tall grass tufts & flower bushes along Ash Meadow path
    const x = 224 + Math.sin(t * 0.72) * 126;
    const dx = Math.cos(t * 0.72) * 0.72 * 126;
    const y = 148 + Math.sin(t * 1.44) * 26;
    this.heroX = x;
    this.heroY = y;
    this.heroFacing = dx >= 0 ? 1 : -1;
  }

  update(dt: number, opts: MeadowEnvOptions): void {
    const frontierMode = opts.frontierMode ?? "full";
    if (opts.restoredZone !== this.lastRestoredZone) {
      if (opts.restoredZone && frontierMode === "full" && !opts.reducedMotion) {
        this.lastRestoredZone = true;
        this.lastFrontierMode = frontierMode;
        this.triggerRestorationWave(this.heroX, this.heroY - 6);
      } else {
        this._applyRestoredState(opts.restoredZone, frontierMode);
      }
    } else if (frontierMode !== this.lastFrontierMode) {
      this._applyRestoredState(opts.restoredZone, frontierMode);
    }

    if (dt <= 0) return;
    this.elapsed += dt;

    if (this.waveActive) {
      this.waveRadius += this.waveSpeed * dt;
      const r2 = this.waveRadius * this.waveRadius;
      for (let ty = 0; ty < MEADOW_ROWS; ty++) {
        const wy = ty * MEADOW_TILE_SIZE + 8;
        for (let tx = 0; tx < MEADOW_COLS; tx++) {
          const idx = ty * MEADOW_COLS + tx;
          if (this.restoredGrid[idx]) continue;
          const dx = tx * MEADOW_TILE_SIZE + 8 - this.waveX;
          const dy = wy - this.waveY;
          if (dx * dx + dy * dy <= r2) {
            this.restoredGrid[idx] = 1;
          }
        }
      }
      if (this.waveRadius >= this.waveMaxRadius) {
        this.waveActive = false;
        this.restoredGrid.fill(1);
      }
    }

    if (opts.heroWalkEnabled !== false && !opts.reducedMotion) {
      this.heroMoveTime += dt;
      this._updateHeroPatrol(this.heroMoveTime);
    }

    // Weather simulation (0-GC SoA update)
    const activeCount = this._computeActiveWeatherCount(opts);
    for (let i = 0; i < activeCount; i++) {
      this.wPhase[i] += dt * (this.wKind[i] === 2 ? 3.1 : 2.2);
      if (this.wKind[i] === 2) {
        this.wx[i] += (this.wvx[i] + Math.sin(this.wPhase[i]) * 5) * dt;
        this.wy[i] += (this.wvy[i] + Math.cos(this.wPhase[i] * 0.8) * 4) * dt;
      } else {
        this.wx[i] += this.wvx[i] * dt;
        this.wy[i] += (this.wvy[i] + Math.sin(this.wPhase[i]) * 4.5) * dt;
      }
      if (this.wx[i] > MEADOW_VIEW_W + 6) this.wx[i] = -4;
      if (this.wx[i] < -6) this.wx[i] = MEADOW_VIEW_W + 4;
      if (this.wy[i] > MEADOW_VIEW_H - 6) this.wy[i] = 28;
      if (this.wy[i] < 24) this.wy[i] = MEADOW_VIEW_H - 12;
    }

    if (this.transitionActive) {
      this.transitionElapsedMs += dt * 1000;
      if (this.transitionElapsedMs >= this.transitionDurationMs) {
        this.transitionActive = false;
        this.transitionElapsedMs = 0;
        this.transitionMode = "idle";
      }
    }
  }

  private _computeActiveWeatherCount(opts: MeadowEnvOptions): number {
    if (opts.weatherEnabled === false) return 0;
    if (!opts.restoredZone || opts.reducedMotion) return 0;
    const ratio = QUALITY_WEATHER_RATIO[opts.qualityTier] ?? 0;
    return Math.round(MAX_WEATHER_PARTICLES * ratio);
  }

  getMetrics(opts: MeadowEnvOptions): MeadowSliceMetrics {
    let restoredTiles = 0;
    const total = MEADOW_COLS * MEADOW_ROWS;
    for (let i = 0; i < total; i++) {
      if (this.restoredGrid[i] === 1) restoredTiles++;
    }
    const activeWeatherParticles = this._computeActiveWeatherCount(opts);
    const ratio = QUALITY_WEATHER_RATIO[opts.qualityTier] ?? 0;
    const lightsActive =
      opts.lightsEnabled !== false &&
      opts.restoredZone &&
      opts.qualityTier !== "low" &&
      opts.qualityTier !== "off";

    return {
      activeWeatherParticles,
      maxWeatherParticles: MAX_WEATHER_PARTICLES,
      weatherDensityPct:
        opts.restoredZone && !opts.reducedMotion && opts.weatherEnabled !== false
          ? Math.round(ratio * 100)
          : 0,
      hazardCount: opts.hazardsEnabled === false ? 0 : STATIC_HAZARDS.length,
      propCount: STATIC_PROPS.length,
      transitionActive: this.transitionActive,
      transitionMode: this.transitionMode,
      transitionElapsedMs: Math.round(this.transitionElapsedMs),
      transitionDurationMs: this.transitionDurationMs,
      lightsActive,
      restoredTilePct: Math.round((restoredTiles / total) * 100),
    };
  }

  private _tileAt(tx: number, ty: number): TileKind {
    if (tx < 0 || ty < 0 || tx >= MEADOW_COLS || ty >= MEADOW_ROWS) return TileKind.Wall;
    return this.tiles[ty * MEADOW_COLS + tx];
  }

  private _isRestoredCell(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= MEADOW_COLS || ty >= MEADOW_ROWS) return false;
    return this.restoredGrid[ty * MEADOW_COLS + tx] === 1;
  }

  private _isFullyRestored(tx: number, ty: number): boolean {
    return (
      this._isRestoredCell(tx, ty) &&
      this._isRestoredCell(tx - 1, ty) &&
      this._isRestoredCell(tx + 1, ty) &&
      this._isRestoredCell(tx, ty - 1) &&
      this._isRestoredCell(tx, ty + 1) &&
      this._isRestoredCell(tx - 1, ty - 1) &&
      this._isRestoredCell(tx + 1, ty - 1) &&
      this._isRestoredCell(tx - 1, ty + 1) &&
      this._isRestoredCell(tx + 1, ty + 1)
    );
  }

  private _isWaterCell(tx: number, ty: number): boolean {
    const t = this._tileAt(tx, ty);
    if (t === TileKind.Water) return true;
    if (t === TileKind.Bridge) {
      return (
        this._tileAt(tx - 1, ty) === TileKind.Water ||
        this._tileAt(tx + 1, ty) === TileKind.Water ||
        this._tileAt(tx, ty - 1) === TileKind.Water ||
        this._tileAt(tx, ty + 1) === TileKind.Water
      );
    }
    return false;
  }

  private _isRoadCell(tx: number, ty: number): boolean {
    const t = this._tileAt(tx, ty);
    return t === TileKind.Road || t === TileKind.Bridge;
  }

  private _pickCornerTileSet(
    tl: boolean,
    tr: boolean,
    bl: boolean,
    br: boolean,
    tx: number,
    ty: number
  ): TileSet {
    let sx = tx;
    let sy = ty;
    if (br) {
      sx = tx;
      sy = ty;
    } else if (bl) {
      sx = tx - 1;
      sy = ty;
    } else if (tr) {
      sx = tx;
      sy = ty - 1;
    } else if (tl) {
      sx = tx - 1;
      sy = ty - 1;
    }
    sx = clamp(sx, 0, MEADOW_COLS - 1);
    sy = clamp(sy, 0, MEADOW_ROWS - 1);
    const restored = this.restoredGrid[sy * MEADOW_COLS + sx] === 1;
    return restored ? sprites.tilesRestored.meadow : sprites.tilesBleached.meadow;
  }

  /** Renders the entire Ash Meadow vertical slice (0 heap allocations). */
  render(ctx: CanvasRenderingContext2D, opts: MeadowEnvOptions): void {
    ctx.imageSmoothingEnabled = false;
    const setBleached = sprites.tilesBleached.meadow;
    const setRestored = sprites.tilesRestored.meadow;
    const ts = MEADOW_TILE_SIZE;
    const half = ts >> 1;
    const waterFrame = opts.reducedMotion ? 0 : Math.floor(this.elapsed * 2.5) & 3;
    const allowLighter =
      opts.lightsEnabled !== false &&
      opts.restoredZone &&
      opts.qualityTier !== "low" &&
      opts.qualityTier !== "off";

    // L0: Base Seamless 4-variant ground + Dual-Grid 15-piece overlays + 4-frame water + 4 px wall shadow
    for (let ty = 0; ty < MEADOW_ROWS; ty++) {
      const py = ty * ts;
      for (let tx = 0; tx < MEADOW_COLS; tx++) {
        const px = tx * ts;
        const idx = ty * MEADOW_COLS + tx;
        const set = this._isFullyRestored(tx, ty) ? setRestored : setBleached;
        const vIdx = this.variants[idx];
        ctx.drawImage(set.grounds[vIdx] ?? set.grounds[0], px, py);
      }
    }

    for (let ty = 0; ty <= MEADOW_ROWS; ty++) {
      const py = ty * ts - half;
      for (let tx = 0; tx <= MEADOW_COLS; tx++) {
        const px = tx * ts - half;

        // 2a. Smooth Restored-over-Bleached Dual-Grid frontier
        const cTL = this._isRestoredCell(tx - 1, ty - 1);
        const cTR = this._isRestoredCell(tx, ty - 1);
        const cBL = this._isRestoredCell(tx - 1, ty);
        const cBR = this._isRestoredCell(tx, ty);
        const cMask = dualGridMask(cTL, cTR, cBL, cBR);
        if (cMask > 0 && cMask < 15) {
          const frame = DUAL_GRID_FRAME_BY_MASK[cMask];
          const set = this._pickCornerTileSet(cTL, cTR, cBL, cBR, tx, ty);
          ctx.drawImage(set.groundDual, (frame & 3) * ts, (frame >> 2) * ts, ts, ts, px, py, ts, ts);
        } else if (
          cMask === 15 &&
          (!this._isFullyRestored(tx - 1, ty - 1) ||
            !this._isFullyRestored(tx, ty - 1) ||
            !this._isFullyRestored(tx - 1, ty) ||
            !this._isFullyRestored(tx, ty))
        ) {
          const frame = DUAL_GRID_FRAME_BY_MASK[15];
          const set = this._pickCornerTileSet(true, true, true, true, tx, ty);
          ctx.drawImage(set.groundDual, (frame & 3) * ts, (frame >> 2) * ts, ts, ts, px, py, ts, ts);
        }

        // 2b. Flagstone roads
        const rTL = this._isRoadCell(tx - 1, ty - 1);
        const rTR = this._isRoadCell(tx, ty - 1);
        const rBL = this._isRoadCell(tx - 1, ty);
        const rBR = this._isRoadCell(tx, ty);
        const rMask = dualGridMask(rTL, rTR, rBL, rBR);
        if (rMask > 0) {
          const frame = DUAL_GRID_FRAME_BY_MASK[rMask];
          const set = this._pickCornerTileSet(rTL, rTR, rBL, rBR, tx, ty);
          ctx.drawImage(set.roadDual, (frame & 3) * ts, (frame >> 2) * ts, ts, ts, px, py, ts, ts);
        }

        // 2c. Sparkling 4-frame river (still frame 0 when Bleached)
        const wTL = this._isWaterCell(tx - 1, ty - 1);
        const wTR = this._isWaterCell(tx, ty - 1);
        const wBL = this._isWaterCell(tx - 1, ty);
        const wBR = this._isWaterCell(tx, ty);
        const wMask = dualGridMask(wTL, wTR, wBL, wBR);
        if (wMask > 0) {
          const frame = DUAL_GRID_FRAME_BY_MASK[wMask];
          const set = this._pickCornerTileSet(wTL, wTR, wBL, wBR, tx, ty);
          const anyRestored =
            this._isRestoredCell(tx - 1, ty - 1) ||
            this._isRestoredCell(tx, ty - 1) ||
            this._isRestoredCell(tx - 1, ty) ||
            this._isRestoredCell(tx, ty);
          const wf = anyRestored ? waterFrame : 0;
          ctx.drawImage(set.waterDual[wf], (frame & 3) * ts, (frame >> 2) * ts, ts, ts, px, py, ts, ts);
        }
      }
    }

    // Water surface sparkle glints (only on Restored water tiles!)
    if (!opts.reducedMotion) {
      for (let ty = 0; ty < MEADOW_ROWS; ty++) {
        for (let tx = 0; tx < MEADOW_COLS; tx++) {
          if (this.tiles[ty * MEADOW_COLS + tx] !== TileKind.Water) continue;
          if (!this._isRestoredCell(tx, ty)) continue;
          const glintIdx = (waterFrame + ((tx + ty) & 1)) & 3;
          ctx.drawImage(this.assets.waterGlints[glintIdx], tx * ts, ty * ts);
        }
      }
    }

    // Timber Bridges & 3/4 Walls + 4 px South Cast Shadow (using pre-baked 16x4 shadow canvas!)
    for (let ty = 0; ty < MEADOW_ROWS; ty++) {
      const py = ty * ts;
      for (let tx = 0; tx < MEADOW_COLS; tx++) {
        const px = tx * ts;
        const idx = ty * MEADOW_COLS + tx;
        const tile = this.tiles[idx];
        if (tile !== TileKind.Bridge && tile !== TileKind.Wall) continue;
        const set = this.restoredGrid[idx] === 1 ? setRestored : setBleached;

        if (tile === TileKind.Bridge) {
          const verticalWater =
            this._tileAt(tx, ty - 1) === TileKind.Water ||
            this._tileAt(tx, ty + 1) === TileKind.Water;
          ctx.drawImage(verticalWater ? set.bridgeH : set.bridgeV, px, py);
        } else {
          const wallSouth = this._tileAt(tx, ty + 1) === TileKind.Wall;
          const wallEast = this._tileAt(tx + 1, ty) === TileKind.Wall;
          const wallWest = this._tileAt(tx - 1, ty) === TileKind.Wall;
          if (!wallSouth) {
            ctx.drawImage(this.assets.wallSouthShadow16, px, py + ts);
            ctx.drawImage(set.wallFront, px, py);
          } else if (!wallEast && !wallWest) {
            ctx.drawImage(set.wallVert, px, py);
          } else {
            ctx.drawImage(set.wallTop, px, py);
          }
        }
      }
    }

    // Restoration circular wave ring
    if (this.waveActive) {
      ctx.save();
      ctx.strokeStyle = opts.reducedFlash ? "rgba(112, 240, 180, 0.55)" : "#ffe066";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(Math.round(this.waveX), Math.round(this.waveY), Math.round(this.waveRadius), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // L1: 4-Frame Sharp Bordered Ground Hazards (0 fillRect!)
    if (opts.hazardsEnabled !== false) {
      for (let i = 0; i < STATIC_HAZARDS.length; i++) {
        const h = STATIC_HAZARDS[i];
        const tx = clamp(Math.floor(h.x / ts), 0, MEADOW_COLS - 1);
        const ty = clamp(Math.floor(h.y / ts), 0, MEADOW_ROWS - 1);
        const cellRestored = this.restoredGrid[ty * MEADOW_COLS + tx] === 1;
        const hFrame = opts.reducedMotion ? 0 : Math.floor(this.elapsed * 5 + h.phase) & 3;
        drawMeadowHazardSprite(
          ctx,
          h.kind,
          h.x,
          h.y,
          hFrame,
          !cellRestored,
          allowLighter && !opts.reducedFlash
        );
      }
    }

    // L3: Y-Sorted Props, Trees/Bushes (wind +-1 px + hero brush-past lean), Portal & Hero
    this.ySlotCount = 0;
    for (let i = 0; i < STATIC_PROPS.length; i++) {
      const slot = this.ySlots[this.ySlotCount++];
      slot.kind = 0;
      slot.footY = STATIC_PROPS[i].y;
      slot.index = i;
    }
    const heroSlot = this.ySlots[this.ySlotCount++];
    heroSlot.kind = 1;
    heroSlot.footY = this.heroY;
    heroSlot.index = 0;

    const portalSlot = this.ySlots[this.ySlotCount++];
    portalSlot.kind = 2;
    portalSlot.footY = 148;
    portalSlot.index = 0;

    // Insertion sort on fixed slot buffer (0 allocation)
    for (let i = 1; i < this.ySlotCount; i++) {
      const cur = this.ySlots[i];
      const curK = cur.kind;
      const curY = cur.footY;
      const curIdx = cur.index;
      let j = i - 1;
      while (j >= 0 && this.ySlots[j].footY > curY) {
        this.ySlots[j + 1].kind = this.ySlots[j].kind;
        this.ySlots[j + 1].footY = this.ySlots[j].footY;
        this.ySlots[j + 1].index = this.ySlots[j].index;
        j--;
      }
      this.ySlots[j + 1].kind = curK;
      this.ySlots[j + 1].footY = curY;
      this.ySlots[j + 1].index = curIdx;
    }

    for (let i = 0; i < this.ySlotCount; i++) {
      const slot = this.ySlots[i];
      if (slot.kind === 2) {
        this._drawMeadowPortal(ctx, opts, allowLighter);
      } else if (slot.kind === 1) {
        this._drawVirtualHero(ctx, opts);
      } else {
        this._drawProp(ctx, STATIC_PROPS[slot.index], opts);
      }
    }

    // L4: Warm PA-A lightCanvas layer (disabled on Bleached or qualityTier low/off)
    if (allowLighter) {
      this._drawAmbientLightPass(ctx, opts.reducedFlash === true);
    }

    // L4b: Lightweight Ash Meadow Weather (pollen #ffdd55, mint leaves #70f0b4, fireflies)
    this._drawWeatherParticles(ctx, opts, allowLighter);

    // Optional Dev Hitbox & 16x16 Grid overlays (for /dev/vfx inspection)
    if (opts.showGrid) {
      ctx.fillStyle = "rgba(94, 242, 255, 0.14)";
      for (let x = 0; x < MEADOW_VIEW_W; x += ts) ctx.fillRect(x, 0, 1, MEADOW_VIEW_H);
      for (let y = 0; y < MEADOW_VIEW_H; y += ts) ctx.fillRect(0, y, MEADOW_VIEW_W, 1);
    }
    if (opts.showHitbox) {
      this._drawHitboxes(ctx, opts);
    }

    // L6: 3-Phase 650 ms Iris/Diamond Pixel Wipe + 2-Tier VN Plaque (or 200 ms Static Crossfade)
    if (this.transitionActive) {
      this._renderTransitionOverlay(ctx);
    }
  }

  private _drawMeadowPortal(
    ctx: CanvasRenderingContext2D,
    opts: MeadowEnvOptions,
    allowLighter: boolean
  ): void {
    const px = 408;
    const py = 144;
    const tx = clamp(Math.floor(px / MEADOW_TILE_SIZE), 0, MEADOW_COLS - 1);
    const ty = clamp(Math.floor(py / MEADOW_TILE_SIZE), 0, MEADOW_ROWS - 1);
    const cellRestored = this.restoredGrid[ty * MEADOW_COLS + tx] === 1;
    if (allowLighter && cellRestored) {
      drawPa1Portal(ctx, {
        x: px,
        y: py,
        toMapId: "meadow",
        locked: false,
        tierColor: MAP_CATALOG.meadow.difficultyTier.color,
        time: opts.reducedMotion ? 0 : this.elapsed,
        focusMode: "none",
      });
      return;
    }
    const frameIdx = opts.reducedMotion ? 0 : Math.floor(this.elapsed * 7) & 3;
    const spr = getPa1PortalFrame("meadow", cellRestored ? "open" : "locked", frameIdx);
    drawGroundedShadow(ctx, px, py + 2, 15.5, 6.5, 0.34);
    ctx.drawImage(spr.colorCanvas, px - spr.anchorX, py - spr.anchorY);
  }

  private _drawVirtualHero(ctx: CanvasRenderingContext2D, opts: MeadowEnvOptions): void {
    const walkFrame = opts.reducedMotion || opts.heroWalkEnabled === false ? 0 : Math.floor(this.elapsed * 6) & 3;
    drawPaperDollHero(ctx, {
      classId: "prism_knight",
      equipment: getClassShowcaseEquipment("prism_knight"),
      x: Math.round(this.heroX),
      y: Math.round(this.heroY),
      scale: 1,
      walkFrame,
      facing: this.heroFacing,
      facingDir: "down",
      animState: opts.heroWalkEnabled === false || opts.reducedMotion ? "idle" : "run",
      bleached: !opts.restoredZone,
      time: this.elapsed,
    });
  }

  private _drawProp(
    ctx: CanvasRenderingContext2D,
    prop: MeadowPropNode,
    opts: MeadowEnvOptions
  ): void {
    const tx = clamp(Math.floor(prop.x / MEADOW_TILE_SIZE), 0, MEADOW_COLS - 1);
    const ty = clamp(Math.floor(prop.y / MEADOW_TILE_SIZE), 0, MEADOW_ROWS - 1);
    const cellRestored = this.restoredGrid[ty * MEADOW_COLS + tx] === 1;
    const tileSet = cellRestored ? sprites.tilesRestored.meadow : sprites.tilesBleached.meadow;

    // Wind sway (+-1 px) + gentle hero brush-past lean away from player
    let swayPx = 0;
    if (opts.windEnabled !== false && !opts.reducedMotion && cellRestored) {
      const windWave = Math.sin(this.elapsed * 2.1 + prop.windPhase + prop.x * 0.03);
      swayPx = windWave > 0.45 ? 1 : windWave < -0.45 ? -1 : 0;
    }
    if (!opts.reducedMotion) {
      const dx = prop.x - this.heroX;
      const dy = prop.y - this.heroY;
      const distSq = dx * dx + dy * dy;
      if (distSq < 24 * 24 && distSq > 0.25) {
        swayPx += dx >= 0 ? 1 : -1;
      }
    }
    swayPx = clamp(swayPx, -2, 2);

    const sx = Math.round(prop.x);
    const sy = Math.round(prop.y);

    if (prop.kind === "tree") {
      const split = cellRestored
        ? this.assets.treesRestored[prop.variant]
        : this.assets.treesBleached[prop.variant];
      const sh = this.assets.propShadowTree;
      ctx.drawImage(sh, sx - Math.floor(sh.width * 0.5), sy - Math.floor(sh.height * 0.5));
      const bx = sx - 18;
      const by = sy - 41;
      ctx.drawImage(split.trunk, bx, by);
      ctx.drawImage(split.canopy, bx + clamp(swayPx, -1, 1), by);
      return;
    }

    if (prop.kind === "bush" || prop.kind === "flower_bush" || prop.kind === "grass_tuft") {
      const bushIdx = prop.kind === "flower_bush" ? 0 : prop.kind === "bush" ? 1 : 2;
      const split = cellRestored
        ? this.assets.bushesRestored[bushIdx]
        : this.assets.bushesBleached[bushIdx];
      const sh = this.assets.propShadowBush;
      ctx.drawImage(sh, sx - Math.floor(sh.width * 0.5), sy - Math.floor(sh.height * 0.5));
      const bx = sx - 8;
      const by = sy - 12;
      ctx.drawImage(split.base, bx, by);
      ctx.drawImage(split.top, bx + swayPx, by);
      return;
    }

    if (prop.kind === "rock") {
      const img = tileSet.rocks[prop.variant] ?? tileSet.rock;
      const sh = this.assets.propShadowRock;
      ctx.drawImage(sh, sx - Math.floor(sh.width * 0.5), sy - Math.floor(sh.height * 0.5));
      ctx.drawImage(img, sx - Math.floor(img.width / 2), sy - img.height + 2);
      return;
    }

    // Ancient Meadow Pillar
    const img = tileSet.pillars[prop.variant] ?? tileSet.pillar;
    const sh = this.assets.propShadowRock;
    ctx.drawImage(sh, sx - Math.floor(sh.width * 0.5), sy - Math.floor(sh.height * 0.5));
    ctx.drawImage(img, sx - Math.floor(img.width / 2), sy - img.height + 2);
  }

  private _drawAmbientLightPass(ctx: CanvasRenderingContext2D, reducedFlash: boolean): void {
    const pulse = reducedFlash ? 0.55 : 0.85 + Math.sin(this.elapsed * 2.2) * 0.15;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Warm PA-A dappled sunlight pools under meadow canopies & glades
    ctx.globalAlpha = 0.55 * pulse;
    ctx.drawImage(this.assets.sunlightPool, 76 - 32, 92 - 22);
    ctx.drawImage(this.assets.sunlightPool, 250 - 32, 166 - 22);
    ctx.drawImage(this.assets.sunlightPool, 396 - 32, 102 - 22);

    // Emerald crystal glow on Guardian Pillar (if restored)
    if (this._isRestoredCell(9, 4)) {
      ctx.globalAlpha = 0.72 * pulse;
      ctx.drawImage(this.assets.crystalGlow, 146 - 20, 56 - 17);
    }

    // Subtle warm golden blossom glints around flower bushes
    ctx.globalAlpha = 0.45 * pulse;
    ctx.drawImage(this.assets.flowerGlow, 112 - 14, 114 - 11);
    ctx.drawImage(this.assets.flowerGlow, 432 - 14, 136 - 11);

    ctx.restore();
  }

  private _drawWeatherParticles(
    ctx: CanvasRenderingContext2D,
    opts: MeadowEnvOptions,
    allowLighter: boolean
  ): void {
    const count = this._computeActiveWeatherCount(opts);
    if (count <= 0) return;

    for (let i = 0; i < count; i++) {
      const px = Math.round(this.wx[i]);
      const py = Math.round(this.wy[i]);
      const tx = clamp(Math.floor(px / MEADOW_TILE_SIZE), 0, MEADOW_COLS - 1);
      const ty = clamp(Math.floor(py / MEADOW_TILE_SIZE), 0, MEADOW_ROWS - 1);
      if (this.restoredGrid[ty * MEADOW_COLS + tx] !== 1) continue;

      const kind = this.wKind[i];
      if (kind === 0) {
        ctx.drawImage(this.assets.pollenStamp, px, py);
      } else if (kind === 1) {
        const flip = (Math.floor(this.wPhase[i] * 2) & 1) === 0;
        ctx.drawImage(flip ? this.assets.leafStampA : this.assets.leafStampB, px, py);
      } else {
        const blink = 0.45 + 0.55 * Math.sin(this.wPhase[i] * 1.4);
        ctx.save();
        ctx.globalAlpha = blink;
        ctx.drawImage(this.assets.fireflyCore, px, py);
        if (allowLighter && !opts.reducedFlash) {
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = blink * 0.75;
          ctx.drawImage(this.assets.fireflyGlow, px - 3, py - 3);
        }
        ctx.restore();
      }
    }
  }

  private _drawHitboxes(ctx: CanvasRenderingContext2D, opts: MeadowEnvOptions): void {
    ctx.save();
    ctx.lineWidth = 1;
    for (let i = 0; i < STATIC_PROPS.length; i++) {
      const p = STATIC_PROPS[i];
      ctx.strokeStyle = "#4be8ff";
      ctx.beginPath();
      ctx.arc(Math.round(p.x), Math.round(p.y), p.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (opts.hazardsEnabled !== false) {
      ctx.strokeStyle = "#ffdd55";
      for (let i = 0; i < STATIC_HAZARDS.length; i++) {
        const h = STATIC_HAZARDS[i];
        ctx.beginPath();
        ctx.arc(Math.round(h.x), Math.round(h.y), Math.round(h.radius * 0.65), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private _renderTransitionOverlay(ctx: CanvasRenderingContext2D): void {
    const t = this.transitionElapsedMs;
    if (this.transitionMode === "crossfade-200ms") {
      // Static 200 ms Crossfade (prefers-reduced-motion or qualityTier === "off")
      const alpha =
        t < 60 ? t / 60 : t <= 140 ? 1 : clamp(1 - (t - 140) / 60);
      ctx.save();
      ctx.fillStyle = "#080a16";
      ctx.globalAlpha = alpha * 0.96;
      ctx.fillRect(0, 0, MEADOW_VIEW_W, MEADOW_VIEW_H);
      ctx.restore();
      if (t >= 35 && t <= 165) {
        this._drawTransitionPlaque(ctx, clamp(alpha, 0.35, 1));
      }
      return;
    }

    // 3-Phase 650 ms Iris/Diamond Pixel Wipe:
    // Phase 1 (0..200 ms): Diamond Iris closes inward onto hero/portal center
    // Phase 2 (200..450 ms): Full dark curtain + 2-tier Vietnamese Plaque
    // Phase 3 (450..650 ms): Diamond Iris opens outward from destination portal
    const darkU32 = rgba(8, 10, 22, 255);
    const rimU32 = hexToU32("#70f0b4");
    const glintU32 = hexToU32("#5ef2ff");

    if (t >= MEADOW_TRANSITION_PHASE1_END_MS && t <= MEADOW_TRANSITION_PHASE2_END_MS) {
      ctx.fillStyle = "#080a16";
      ctx.fillRect(0, 0, MEADOW_VIEW_W, MEADOW_VIEW_H);
      const u =
        (t - MEADOW_TRANSITION_PHASE1_END_MS) /
        (MEADOW_TRANSITION_PHASE2_END_MS - MEADOW_TRANSITION_PHASE1_END_MS);
      const fadeIn = u < 0.18 ? u / 0.18 : u > 0.85 ? (1 - u) / 0.15 : 1;
      this._drawTransitionPlaque(ctx, clamp(fadeIn, 0.4, 1));
      return;
    }

    const closing = t < MEADOW_TRANSITION_PHASE1_END_MS;
    const p = closing
      ? t / MEADOW_TRANSITION_PHASE1_END_MS
      : (t - MEADOW_TRANSITION_PHASE2_END_MS) /
        (MEADOW_TRANSITION_WIPE_MS - MEADOW_TRANSITION_PHASE2_END_MS);

    // Smooth ease-in-out cubic for snappy 16-bit wipe feel
    const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const openNorm = closing ? 1 - eased : eased;

    const focusX = (closing ? this.heroX : 408) * 0.5;
    const focusY = (closing ? this.heroY - 6 : 144) * 0.5;
    const maxDist = TRANS_MASK_W * 0.85 + TRANS_MASK_H * 0.95;
    const radius = openNorm * maxDist;
    const rimLo = Math.max(0, radius - 2.5);

    const u32 = this.transMaskU32;
    for (let y = 0; y < TRANS_MASK_H; y++) {
      const dy = Math.abs(y + 0.5 - focusY) * 1.18;
      const rowOffset = y * TRANS_MASK_W;
      for (let x = 0; x < TRANS_MASK_W; x++) {
        const d = Math.abs(x + 0.5 - focusX) + dy;
        if (d > radius) {
          u32[rowOffset + x] = darkU32;
        } else if (d > rimLo && radius > 3) {
          u32[rowOffset + x] = ((x + y) & 1) === 0 ? rimU32 : glintU32;
        } else {
          u32[rowOffset + x] = 0;
        }
      }
    }

    this.transMaskCtx.putImageData(this.transMaskImg, 0, 0);
    ctx.drawImage(this.transMaskCanvas, 0, 0, MEADOW_VIEW_W, MEADOW_VIEW_H);
  }

  private _drawTransitionPlaque(ctx: CanvasRenderingContext2D, alpha: number): void {
    const isDanger = this.transitionBadge === "danger";
    const badgeLabel = isDanger ? MEADOW_PLAQUE_BADGE_DANGER : MEADOW_PLAQUE_BADGE_FARM;
    const accentHex = isDanger ? "#ff6688" : "#70f0b4";
    const badgeBg = isDanger ? "#3b1724" : "#143d2a";

    const titleMetrics = vnCanvasFont.measure(MEADOW_PLAQUE_TITLE, "big", 1);
    const badgeMetrics = vnCanvasFont.measure(badgeLabel, "big", 1);
    const loadMetrics = vnCanvasFont.measure(MEADOW_PLAQUE_LOADING, "big", 1);
    const pillW = badgeMetrics.width + 14;
    const pillH = 21;
    const totalSubW = pillW + 12 + loadMetrics.width;
    const boxW = Math.max(268, Math.max(titleMetrics.width, totalSubW) + 34);
    const boxH = 68;
    const bx = Math.round((MEADOW_VIEW_W - boxW) * 0.5);
    const by = Math.round((MEADOW_VIEW_H - boxH) * 0.5);

    ctx.save();
    ctx.globalAlpha = alpha;

    // PA-A beveled 16-bit dark-slate plaque frame with corner rivets
    ctx.fillStyle = "#05040a";
    ctx.fillRect(bx - 2, by - 2, boxW + 4, boxH + 4);
    ctx.fillStyle = "#151424";
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.fillStyle = "#1d1c30";
    ctx.fillRect(bx + 2, by + 2, boxW - 4, boxH - 4);

    // Accent border + corner rivets
    ctx.fillStyle = accentHex;
    ctx.fillRect(bx, by, boxW, 1);
    ctx.fillRect(bx, by + boxH - 1, boxW, 1);
    ctx.fillRect(bx, by, 1, boxH);
    ctx.fillRect(bx + boxW - 1, by, 1, boxH);

    ctx.fillStyle = "#ffe066";
    ctx.fillRect(bx + 2, by + 2, 2, 2);
    ctx.fillRect(bx + boxW - 4, by + 2, 2, 2);
    ctx.fillRect(bx + 2, by + boxH - 4, 2, 2);
    ctx.fillRect(bx + boxW - 4, by + boxH - 4, 2, 2);

    // Tier 1: Full Vietnamese Map Name + Farm Level Range (with generous diacritic headroom)
    vnCanvasFont.draw(ctx, MEADOW_PLAQUE_TITLE, Math.round(MEADOW_VIEW_W * 0.5), by + 15, {
      font: "big",
      color: "#ffe066",
      outline: "#0b0914",
      align: "center",
      scale: 1,
    });

    // Divider line
    ctx.fillStyle = "#313c63";
    ctx.fillRect(bx + 14, by + 29, boxW - 28, 1);

    // Tier 2: Big pixel Vietnamese badge pill + loading state label (10 px headroom clears Ồ/Ầ accents)
    const subX = Math.round((MEADOW_VIEW_W - totalSubW) * 0.5);
    const subY = by + 35;

    ctx.fillStyle = badgeBg;
    ctx.fillRect(subX, subY, pillW, pillH);
    ctx.fillStyle = accentHex;
    ctx.fillRect(subX, subY, pillW, 1);
    ctx.fillRect(subX, subY + pillH - 1, pillW, 1);
    ctx.fillRect(subX, subY, 1, pillH);
    ctx.fillRect(subX + pillW - 1, subY, 1, pillH);

    vnCanvasFont.draw(ctx, badgeLabel, subX + 7, subY + 10, {
      font: "big",
      color: accentHex,
      outline: "#080a16",
      align: "left",
      scale: 1,
    });

    vnCanvasFont.draw(ctx, MEADOW_PLAQUE_LOADING, subX + pillW + 12, subY + 10, {
      font: "big",
      color: "#cbd5e1",
      outline: "#080a16",
      align: "left",
      scale: 1,
    });

    ctx.restore();
  }
}

/** Exposes static scene node counts & invariants for verification scripts. */
export const MEADOW_SLICE_CONSTANTS = {
  tileSize: MEADOW_TILE_SIZE,
  propRadius: MEADOW_PROP_RADIUS,
  viewW: MEADOW_VIEW_W,
  viewH: MEADOW_VIEW_H,
  wipeMs: MEADOW_TRANSITION_WIPE_MS,
  crossfadeMs: MEADOW_TRANSITION_CROSSFADE_MS,
  propCount: STATIC_PROPS.length,
  hazardCount: STATIC_HAZARDS.length,
  maxWeatherParticles: MAX_WEATHER_PARTICLES,
} as const;
