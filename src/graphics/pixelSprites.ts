import { hex } from "../vfx/pixelfx/core/color.js";
import type { PixelfxActor } from "../vfx/pixelfxTypes";
import { createSafeCanvas, isPreGameIntroActive, releaseCanvas } from "../vfx/graphicsSafety";
import { BIOME_CONFIGS } from "../data/worldConfig";
import { EXPANSION_MAPS, getExpansionMapPalette } from "../data/maps";
import type { BiomeId, ClassId, ExpansionMapId, HeroVisualLoadout } from "../data/types";
import { buildAllNpcSprites, buildDynamicHeroFrames } from "./heroSprites";
import { buildPa1LegacyMineAndLoreSprites } from "./envInteractableModels";
import { buildPa1SummonCompiledMap } from "./npcModels";
import { buildPa1LegacyTotemSprites } from "./pillarModels";
import { getPixelfxHeroCompiled } from "./pixelfxHeroModels";
import { buildRichBuildings, buildRichInteractables, buildRichTileSet, type RichTileSet } from "./worldSprites";

export type TileSet = RichTileSet;

export interface CompiledSprite {
  w: number;
  h: number;
  right: HTMLCanvasElement;
  left: HTMLCanvasElement;
  whiteRight: HTMLCanvasElement;
  whiteLeft: HTMLCanvasElement;
  bleachedRight: HTMLCanvasElement;
  bleachedLeft: HTMLCanvasElement;
  actor: PixelfxActor;
}

function releaseCompiledSprite(spr: CompiledSprite | undefined): void {
  if (!spr) return;
  releaseCanvas(spr.right);
  // Only release own materialized canvas values so lazy getters on heroSprites are never triggered during eviction!
  for (const key of ["left", "whiteRight", "whiteLeft", "bleachedRight", "bleachedLeft"] as const) {
    const desc = Object.getOwnPropertyDescriptor(spr, key);
    if (desc && "value" in desc && desc.value) {
      releaseCanvas(desc.value as HTMLCanvasElement);
    }
  }
}

function makeCanvas(w: number, h: number) {
  const { canvas: c, ctx } = createSafeCanvas(w, h);
  return { c, ctx };
}

function toBleachedHex(hexCol: string): string {
  const c = hexCol.replace("#", "");
  if (c.length !== 6) return hexCol;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  const lum = Math.round(r * 0.3 + g * 0.59 + b * 0.11);
  const br = Math.min(255, Math.round(lum * 0.94 + 8));
  const bg = Math.min(255, Math.round(lum * 0.96 + 10));
  const bb = Math.min(255, Math.round(lum * 1.04 + 14));
  return `#${br.toString(16).padStart(2, "0")}${bg.toString(16).padStart(2, "0")}${bb.toString(16).padStart(2, "0")}`;
}

function compileMatrix(rows: string[], pal: Record<string, string>): CompiledSprite {
  const h = rows.length;
  const w = rows[0].length;
  const { c: right, ctx: rCtx } = makeCanvas(w, h);
  const { c: left, ctx: lCtx } = makeCanvas(w, h);
  const { c: whiteRight, ctx: wrCtx } = makeCanvas(w, h);
  const { c: whiteLeft, ctx: wlCtx } = makeCanvas(w, h);
  const { c: bleachedRight, ctx: brCtx } = makeCanvas(w, h);
  const { c: bleachedLeft, ctx: blCtx } = makeCanvas(w, h);
  const maskData = new Uint8Array(w * h);
  const pixels = new Uint32Array(w * h);

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === "." || ch === " ") continue;
      const col = pal[ch];
      if (!col) continue;
      const bCol = toBleachedHex(col);
      const u32 = hex(col);
      if (rCtx) {
        rCtx.fillStyle = col;
        rCtx.fillRect(x, y, 1, 1);
      }
      if (lCtx) {
        lCtx.fillStyle = col;
        lCtx.fillRect(w - 1 - x, y, 1, 1);
      }
      if (wrCtx) {
        wrCtx.fillStyle = "#ffffff";
        wrCtx.fillRect(x, y, 1, 1);
      }
      if (wlCtx) {
        wlCtx.fillStyle = "#ffffff";
        wlCtx.fillRect(w - 1 - x, y, 1, 1);
      }
      if (brCtx) {
        brCtx.fillStyle = bCol;
        brCtx.fillRect(x, y, 1, 1);
      }
      if (blCtx) {
        blCtx.fillStyle = bCol;
        blCtx.fillRect(w - 1 - x, y, 1, 1);
      }
      maskData[y * w + x] = 1;
      pixels[y * w + x] = u32;
    }
  }

  return {
    w,
    h,
    right,
    left,
    whiteRight,
    whiteLeft,
    bleachedRight,
    bleachedLeft,
    actor: {
      mask: { w, h, data: maskData },
      pixels,
      x: -Math.floor(w / 2),
      y: -h,
      w,
      h,
      head: [0, -h],
      chest: [0, -Math.floor(h * 0.6)],
    },
  };
}

// =========================================================================
// HERO MATRICES (4 Classes x 4 Walk Frames, 16x16)
// =========================================================================

const HERO_DEFS: Record<ClassId, { pal: Record<string, string>; frames: string[][] }> = {
  prism_knight: {
    pal: {
      k: "#10121c", s: "#9fb6d6", S: "#e2f1ff", d: "#495d82",
      c: "#2ae8ff", C: "#a8fbff", b: "#1d4e89", g: "#ffe066", w: "#ffffff",
    },
    frames: [
      [
        "......kkkk......", "....kkSSSSkk....", "...kSSssssSSk...", "...kSdCCCCdSk...",
        "...kSdcwwcdSk...", "....kkddddkk....", "..kkbbSSSSbbkk..", ".kccbkSggSkbSSk.",
        ".kCcbkSSSSkbSwk.", ".kccbkbbbbkbSdk.", "..kk.kbbbbk.kk..", ".....kddddk.....",
        "....kkd..dkk....", "....kdd..ddk....", "....kkk..kkk....", "................",
      ],
      [
        "................", "......kkkk......", "....kkSSSSkk....", "...kSSssssSSk...",
        "...kSdCCCCdSk...", "...kSdcwwcdSk...", "....kkddddkk....", "..kkbbSSSSbbkk..",
        ".kccbkSggSkbSSk.", ".kCcbkSSSSkbSwk.", ".kccbkbbbbkbSdk.", "..kk.kbbbbk.kk..",
        "....kkd..dkk....", "...kddk...kddk..", "...kkk.....kkk..", "................",
      ],
      [
        "......kkkk......", "....kkSSSSkk....", "...kSSssssSSk...", "...kSdCCCCdSk...",
        "...kSdcwwcdSk...", "....kkddddkk....", "..kkbbSSSSbbkk..", ".kccbkSggSkbSSk.",
        ".kCcbkSSSSkbSwk.", ".kccbkbbbbkbSdk.", "..kk.kbbbbk.kk..", ".....kddddk.....",
        "....kkd..dkk....", "....kdd..ddk....", "....kkk..kkk....", "................",
      ],
      [
        "................", "......kkkk......", "....kkSSSSkk....", "...kSSssssSSk...",
        "...kSdCCCCdSk...", "...kSdcwwcdSk...", "....kkddddkk....", "..kkbbSSSSbbkk..",
        ".kccbkSggSkbSSk.", ".kCcbkSSSSkbSwk.", ".kccbkbbbbkbSdk.", "..kk.kbbbbk.kk..",
        "....kdd..ddk....", ".....kdkkdk.....", ".....kkkkkk.....", "................",
      ],
    ],
  },
  chroma_mage: {
    pal: {
      k: "#140b24", h: "#5d24a8", H: "#9d5cff", g: "#ffdd55", f: "#ffd1b3",
      e: "#33eeff", r: "#ff52c8", R: "#3b176b", w: "#ffffff", t: "#7a4d2e",
    },
    frames: [
      [
        "......kkkk......", ".....kHHHHk.....", "....kHHggHHk....", "...khhhhhhhhk...",
        "..kkkkkkkkkkkk..", "....kffeffek....", "....kffffffk....", "...kkrrrrrrkk...",
        "..kRRrRRRRrRtk..", "..kRRrRggRrRtk..", "...kRRrrrrRRtk..", "...kRRRRRRRRwk..",
        "....kRRRRRRk....", "....kRR..RRk....", "....kkk..kkk....", "................",
      ],
      [
        "................", "......kkkk......", ".....kHHHHk.....", "....kHHggHHk....",
        "...khhhhhhhhk...", "..kkkkkkkkkkkk..", "....kffeffek....", "....kffffffk....",
        "...kkrrrrrrkk...", "..kRRrRRRRrRtk..", "..kRRrRggRrRtk..", "...kRRrrrrRRwk..",
        "...kRRRRRRRRtk..", "....kRR..RRk....", "...kkk....kkk...", "................",
      ],
      [
        "......kkkk......", ".....kHHHHk.....", "....kHHggHHk....", "...khhhhhhhhk...",
        "..kkkkkkkkkkkk..", "....kffeffek....", "....kffffffk....", "...kkrrrrrrkk...",
        "..kRRrRRRRrRtk..", "..kRRrRggRrRtk..", "...kRRrrrrRRtk..", "...kRRRRRRRRwk..",
        "....kRRRRRRk....", "....kRR..RRk....", "....kkk..kkk....", "................",
      ],
      [
        "................", "......kkkk......", ".....kHHHHk.....", "....kHHggHHk....",
        "...khhhhhhhhk...", "..kkkkkkkkkkkk..", "....kffeffek....", "....kffffffk....",
        "...kkrrrrrrkk...", "..kRRrRRRRrRtk..", "..kRRrRggRrRtk..", "...kRRrrrrRRtk..",
        "...kRRRRRRRRwk..", ".....kRRRRk.....", ".....kk..kk.....", "................",
      ],
    ],
  },
  bit_rogue: {
    pal: {
      k: "#0e0a16", d: "#27243b", D: "#464266", r: "#ff2e63", R: "#ff88aa",
      c: "#2ef2ff", w: "#ffffff",
    },
    frames: [
      [
        ".....kkkkkk.....", "....kDDDDDDk....", "...kDDddddDDk...", "...kdkckkckdk...",
        "...kddddddddk...", "..kkrrrrrrrrkk..", ".kRRkddddddkcck.", ".krrkddccddkcwk.",
        "..kk.kddddk.kk..", "....kkddddkk....", "....kdd..ddk....", "....kdk..kdk....",
        "...kddk..kddk...", "...kkk....kkk...", "................", "................",
      ],
      [
        "................", ".....kkkkkk.....", "....kDDDDDDk....", "...kDDddddDDk...",
        "...kdkckkckdk...", "...kddddddddk...", ".kkkrrrrrrrrkk..", "kRRrkddddddkcck.",
        "krr.kddccddkcwk.", "....kkddddkk.kk.", "....kdd..ddk....", "...kdk....kdk...",
        "..kddk....kddk..", "..kkk......kkk..", "................", "................",
      ],
      [
        ".....kkkkkk.....", "....kDDDDDDk....", "...kDDddddDDk...", "...kdkckkckdk...",
        "...kddddddddk...", "..kkrrrrrrrrkk..", ".kRRkddddddkcck.", ".krrkddccddkcwk.",
        "..kk.kddddk.kk..", "....kkddddkk....", "....kdd..ddk....", "....kdk..kdk....",
        "...kddk..kddk...", "...kkk....kkk...", "................", "................",
      ],
      [
        "................", ".....kkkkkk.....", "....kDDDDDDk....", "...kDDddddDDk...",
        "...kdkckkckdk...", "...kddddddddk...", "..kkrrrrrrrrkk..", ".kRRkddddddkcck.",
        ".krrkddccddkcwk.", "....kkddddkk.kk.", ".....kddddk.....", "....kdd..ddk....",
        "....kkk..kkk....", "................", "................", "................",
      ],
    ],
  },
  pixel_tinker: {
    pal: {
      k: "#0b1414", h: "#8d582c", H: "#d69a4a", g: "#44ee88", G: "#b8ffcf",
      a: "#285e4e", s: "#9eb3c2", S: "#e2f0f7", f: "#f2c29b", w: "#ffffff",
    },
    frames: [
      [
        ".....kkkkkk.....", "....kHHHHHHk....", "...kHhGGGGhHk...", "...kHhgggghHk...",
        "....kffffffk....", "..kkkaaaaaakkk..", ".kHHkaagggakksk.", ".khhkaaaaaakSSw.",
        ".kHHkaaaaaakssk.", "..kk.kaaaak.kk..", ".....khhhhk.....", "....khh..hhk....",
        "....khh..hhk....", "....kkk..kkk....", "................", "................",
      ],
      [
        "................", ".....kkkkkk.....", "....kHHHHHHk....", "...kHhGGGGhHk...",
        "...kHhgggghHk...", "....kffffffk....", "..kkkaaaaaakkk..", ".kHHkaagggakksk.",
        ".khhkaaaaaakSSw.", ".kHHkaaaaaakssk.", "..kk.kaaaak.kk..", "....khh..hhk....",
        "...khhk..khhk...", "...kkk....kkk...", "................", "................",
      ],
      [
        ".....kkkkkk.....", "....kHHHHHHk....", "...kHhGGGGhHk...", "...kHhgggghHk...",
        "....kffffffk....", "..kkkaaaaaakkk..", ".kHHkaagggakksk.", ".khhkaaaaaakSSw.",
        ".kHHkaaaaaakssk.", "..kk.kaaaak.kk..", ".....khhhhk.....", "....khh..hhk....",
        "....khh..hhk....", "....kkk..kkk....", "................", "................",
      ],
      [
        "................", ".....kkkkkk.....", "....kHHHHHHk....", "...kHhGGGGhHk...",
        "...kHhgggghHk...", "....kffffffk....", "..kkkaaaaaakkk..", ".kHHkaagggakksk.",
        ".khhkaaaaaakSSw.", ".kHHkaaaaaakssk.", "..kk.kaaaak.kk..", ".....khhhhk.....",
        ".....khhhhk.....", ".....kk..kk.....", "................", "................",
      ],
    ],
  },
  chroma_ranger: {
    pal: {
      k: "#0a1711", c: "#1d6e4a", C: "#38e89e", g: "#ffe066",
      a: "#264d3b", w: "#b8ffd9", f: "#f2c29b", d: "#5c4028",
    },
    frames: [
      [
        ".....kkkkkk.....", "....kCCCCCCk....", "...kCccccccCk...", "...kccffffcck...",
        "...kcfwffwfck...", "....kcccccck....", "..kkkcaaaackkk..", ".kddkcaaagackk..",
        ".kd.kcaaaackCwk.", ".kddkcaaaackkk..", "..kkk.kddk.kk...", ".....kddddk.....",
        "....kdd..ddk....", "....kkk..kkk....", "................", "................",
      ],
      [
        "................", ".....kkkkkk.....", "....kCCCCCCk....", "...kCccccccCk...",
        "...kccffffcck...", "...kcfwffwfck...", "....kcccccck....", "..kkkcaaaackkk..",
        ".kddkcaaagackk..", ".kd.kcaaaackCwk.", "..kkk.kddk.kk...", "....kdd..ddk....",
        "...kddk..kddk...", "...kkk....kkk...", "................", "................",
      ],
      [
        ".....kkkkkk.....", "....kCCCCCCk....", "...kCccccccCk...", "...kccffffcck...",
        "...kcfwffwfck...", "....kcccccck....", "..kkkcaaaackkk..", ".kddkcaaagackk..",
        ".kd.kcaaaackCwk.", ".kddkcaaaackkk..", "..kkk.kddk.kk...", ".....kddddk.....",
        "....kdd..ddk....", "....kkk..kkk....", "................", "................",
      ],
      [
        "................", ".....kkkkkk.....", "....kCCCCCCk....", "...kCccccccCk...",
        "...kccffffcck...", "...kcfwffwfck...", "....kcccccck....", "..kkkcaaaackkk..",
        ".kddkcaaagackk..", ".kd.kcaaaackCwk.", "..kkk.kddk.kk...", ".....kddddk.....",
        ".....kddddk.....", ".....kk..kk.....", "................", "................",
      ],
    ],
  },
};

// =========================================================================
// ENEMY MATRICES (9 Regular Enemies)
// =========================================================================

const ENEMY_MATRICES: Record<string, { pal: Record<string, string>; frames: string[][] }> = {
  null_slime: {
    pal: { k: "#111218", d: "#5c606e", m: "#9ba0ad", l: "#e4e8f0", e: "#ff3366", w: "#ffffff" },
    frames: [
      [
        "................", "................", ".....kkkkkk.....", "...kkllllllkk...",
        "..kllmmmmmmllk..", ".klmmddddddmmlk.", ".klmdeemmeedmlk.", ".kdmdewmmewdmdk.",
        ".kddddddddddddk.", ".kddddddddddddk.", "..kkkkkkkkkkkk..", "................",
      ],
      [
        "................", "....kkkkkkkk....", "..kkllllllllkk..", ".kllmmmmmmmmllk.",
        ".klmddddddddmlk.", ".klmdeemmeedmlk.", ".kdmdewmmewdmdk.", ".kddddddddddddk.",
        "..kddddddddddk..", "...kkkkkkkkkk...", "................", "................",
      ],
    ],
  },
  ash_hopper: {
    pal: { k: "#101218", d: "#474d59", m: "#80899c", l: "#cad2e0", e: "#ffee44", w: "#ffffff" },
    frames: [
      [
        "................", "....kk....kk....", "...kllkkkkllk...", "..kmmmmmmmmmmk..",
        ".kmmdeemmdeemmk.", ".kmmdwwmmdwwmmk.", "..kddddddddddk..", ".kddk.kddk.kddk.",
        "kddk...kk...kddk", "kkk..........kkk",
      ],
      [
        "....kk....kk....", "...kllkkkkllk...", "..kmmmmmmmmmmk..", ".kmmdeemmdeemmk.",
        ".kmmdwwmmdwwmmk.", "..kddddddddddk..", "..kddk.kk.kddk..", "...kk......kk...",
        "................", "................",
      ],
    ],
  },
  static_imp: {
    pal: { k: "#120c1a", d: "#433e54", m: "#7f7996", l: "#d8d4e8", r: "#ff2e63", w: "#ffffff" },
    frames: [
      [
        "..kk........kk..", ".kllk.kkkk.kllk.", "..kllkmmmmkllk..", "...kmmmmmmmmk...",
        "..kmmdrrmdrrmk..", "..kmmdwwmdwwmk..", "...kddddddddk...", "..kddmmmmmmddk..",
        ".kdd.kddddk.ddk.", ".kk..kddddk..kk.", "....kdd..ddk....", "....kk....kk....",
      ],
      [
        "................", "..kk........kk..", ".kllk.kkkk.kllk.", "..kllkmmmmkllk..",
        "...kmmmmmmmmk...", "..kmmdrrmdrrmk..", "..kmmdwwmdwwmk..", "...kddddddddk...",
        "..kddmmmmmmddk..", ".kdd.kddddk.ddk.", "....kkd..dkk....", ".....k....k.....",
      ],
    ],
  },
  bleach_hound: {
    pal: { k: "#121218", d: "#4d4f5c", m: "#8f94a6", l: "#eceff7", r: "#ff4477", w: "#ffffff" },
    frames: [
      [
        "................", ".........kk.kk..", "........kllkllk.", "..kk...kmmmmmmk.",
        ".kmmkkkkmmmrrmk.", ".kmmmmmmmmmwwmk.", "..kddddddmmmmk..", "..kdd..kdd..kk..",
        ".kddk..kddk.....", ".kkk....kkk.....",
      ],
      [
        "................", ".........kk.kk..", "........kllkllk.", ".kk....kmmmmmmk.",
        "kmmkkkkkmmmrrmk.", ".kmmmmmmmmmwwmk.", "..kddddddmmmmk..", "...kddk..kddk...",
        "....kkk...kkk...", "................",
      ],
    ],
  },
  quartz_stalker: {
    pal: { k: "#0b141a", d: "#274c5e", m: "#458fa8", l: "#9ef6ff", e: "#ffffff", c: "#33ddff" },
    frames: [
      [
        ".....kkkkkk.....", "....kllllllk....", "...kllccccclk...", "..kmmddddddmmk..",
        "..kmdkeekkeedk..", ".kmmddddddddddk.", ".klmddccccddmlk.", "..kddddddddddk..",
        "...kddd..dddk...", "...kddk..kddk...", "...kkk....kkk...",
      ],
      [
        "................", ".....kkkkkk.....", "....kllllllk....", "...kllccccclk...",
        "..kmmddddddmmk..", "..kmdkeekkeedk..", ".kmmddddddddddk.", ".klmddccccddmlk.",
        "..kddddddddddk..", "...kddk..kddk...", "....kk....kk....",
      ],
    ],
  },
  amber_beetle: {
    pal: { k: "#1a0d12", d: "#5e2b1d", m: "#b35822", l: "#ffbe44", e: "#fff4b8", w: "#ffffff" },
    frames: [
      [
        "....kkkkkkkk....", "..kkllllllllkk..", ".kllmmmmmmmmllk.", ".klmddddddddmlk.",
        "kmmdeemmmmeedmmk", "kmmdewmddmwedmmk", ".kddddddddddddk.", ".kddk.kkkk.kddk.",
        "..kk........kk..",
      ],
      [
        "................", "....kkkkkkkk....", "..kkllllllllkk..", ".kllmmmmmmmmllk.",
        ".klmddddddddmlk.", "kmmdeemmmmeedmmk", "kmmdewmddmwedmmk", "..kddddddddddk..",
        "...kk......kk...",
      ],
    ],
  },
  cinder_imp: {
    pal: { k: "#1a0a0c", d: "#591d1d", m: "#b83b24", l: "#ff9b30", r: "#ffee55", w: "#ffffff" },
    frames: [
      [
        "..kk........kk..", ".kllk.kkkk.kllk.", "..kllkmmmmkllk..", "...kmmmmmmmmk...",
        "..kmmdrrmdrrmk..", "..kmmdwwmdwwmk..", "...kddddddddk...", "..kddmmmmmmddk..",
        ".kdd.kddddk.ddk.", "....kdd..ddk....", "....kk....kk....",
      ],
      [
        "................", "..kk........kk..", ".kllk.kkkk.kllk.", "..kllkmmmmkllk..",
        "...kmmmmmmmmk...", "..kmmdrrmdrrmk..", "..kmmdwwmdwwmk..", "...kddddddddk...",
        "..kddmmmmmmddk..", "....kkd..dkk....", ".....k....k.....",
      ],
    ],
  },
  prism_golem: {
    pal: { k: "#10121a", d: "#3b3e4a", m: "#707485", l: "#c6cad8", c: "#ff4f9a", w: "#ffffff" },
    frames: [
      [
        "....kkkkkkkk....", "...kllllllllk...", "..kllmmmmmmllk..", "..klmkkmmkklmk..",
        ".kkmmkckkckmmkk.", ".klmmddddddmmlk.", ".klmdccwwccdmlk.", ".klmmddddddmmlk.",
        ".kkddmmmmmmddkk.", "..kkddddddddkk..", "...kddd..dddk...", "...kkkk..kkkk...",
      ],
      [
        "................", "....kkkkkkkk....", "...kllllllllk...", "..kllmmmmmmllk..",
        "..klmkkmmkklmk..", ".kkmmkckkckmmkk.", ".klmmddddddmmlk.", ".klmdccwwccdmlk.",
        ".klmmddddddmmlk.", ".kkddmmmmmmddkk.", "...kddk..kddk...", "...kkk....kkk...",
      ],
    ],
  },
  void_wraith: {
    pal: { k: "#0c0818", d: "#3b2266", m: "#7e46c9", l: "#e4c2ff", r: "#ff2e88", w: "#ffffff" },
    frames: [
      [
        "....kkkkkkkk....", "...kllllllllk...", "..kllmmmmmmllk..", "..klmdrrmdrrmk..",
        "..klmdwwmdwwmk..", "..kmmddddddmmk..", ".kddmmmmmmmmddk.", ".kdd.kddddk.ddk.",
        "..k..kdkkdk..k..", ".....k....k.....",
      ],
      [
        "................", "....kkkkkkkk....", "...kllllllllk...", "..kllmmmmmmllk..",
        "..klmdrrmdrrmk..", "..klmdwwmdwwmk..", "..kmmddddddmmk..", ".kddmmmmmmmmddk.",
        "..kk.kddddk.kk..", "......k..k......",
      ],
    ],
  },
};

function buildBossSprite(kind: "warden" | "root" | "amber" | "eraser"): CompiledSprite {
  const w = 32, h = 32;
  const grid = Array.from({ length: h }, () => Array(w).fill("."));
  const plot = (x: number, y: number, ch: string) => {
    if (x >= 0 && x < w && y >= 0 && y < h) grid[y][x] = ch;
  };
  const symPlot = (x: number, y: number, ch: string) => {
    plot(x, y, ch);
    plot(w - 1 - x, y, ch);
  };
  const fillEllipse = (cx: number, cy: number, rx: number, ry: number, ch: string) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) grid[y][x] = ch;
      }
  };
  const outline = (ch = "k") => {
    const copy = grid.map((r) => [...r]);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (copy[y][x] !== ".") continue;
        if (
          (y > 0 && copy[y - 1][x] !== ".") ||
          (y < h - 1 && copy[y + 1][x] !== ".") ||
          (x > 0 && copy[y][x - 1] !== ".") ||
          (x < w - 1 && copy[y][x + 1] !== ".")
        )
          grid[y][x] = ch;
      }
  };

  if (kind === "warden") {
    // Xing Tian Stone Warden: broad armored torso, glowing eyes/maw on chest, heavy shield left & war-axe right
    const pal = { k: "#0f111a", d: "#364052", m: "#667894", l: "#b5c7e0", g: "#ffe066", r: "#ff3355", w: "#ffffff" };
    fillEllipse(16, 16, 8, 9, "m");
    fillEllipse(16, 12, 9, 4, "l");
    // Pauldrons
    fillEllipse(8, 11, 3.5, 3, "l");
    fillEllipse(24, 11, 3.5, 3, "l");
    // Fierce face on torso (Xing Tian motif)
    symPlot(13, 14, "r");
    symPlot(14, 14, "w");
    for (let x = 13; x <= 18; x++) plot(x, 18, x % 2 === 0 ? "g" : "k");
    // Left Lion Tower Shield
    for (let y = 10; y <= 23; y++) {
      for (let x = 3; x <= 8; x++) {
        plot(x, y, x === 3 || x === 8 || y === 10 || y === 23 ? "g" : "d");
      }
    }
    fillEllipse(5.5, 16, 1.6, 2, "g");
    // Right Great War-Axe
    for (let y = 6; y <= 25; y++) plot(25, y, "d");
    for (let y = 7; y <= 15; y++) {
      for (let x = 26; x <= 29; x++) {
        plot(x, y, x >= 28 ? "w" : "l");
      }
    }
    // Armored greaves
    for (let y = 23; y < 30; y++) {
      symPlot(12, y, "d");
      symPlot(13, y, "m");
    }
    outline("k");
    return compileMatrix(grid.map((r) => r.join("")), pal);
  }

  if (kind === "root") {
    const pal = { k: "#110d14", d: "#29333d", m: "#4a6370", l: "#89bcc7", v: "#5eead4", w: "#ffffff", r: "#ff3366" };
    fillEllipse(16, 15, 9, 10, "m");
    fillEllipse(16, 13, 7, 7, "l");
    fillEllipse(16, 17, 5, 5, "d");
    for (let i = 0; i < 6; i++) {
      symPlot(9 + (i >> 1), 3 + i, "l");
      symPlot(10 + (i >> 1), 3 + i, "m");
      symPlot(5 + i, 9 + (i >> 1), "d");
    }
    for (let y = 22; y < 30; y++) {
      symPlot(10 - ((y - 22) >> 1), y, "d");
      symPlot(11 - ((y - 22) >> 1), y, "m");
      symPlot(14, y, "d");
    }
    for (let y = 12; y < 23; y++) {
      symPlot(4 + (y > 18 ? 1 : 0), y, "d");
      symPlot(5 + (y > 18 ? 1 : 0), y, "m");
      symPlot(6, y, "l");
    }
    symPlot(12, 11, "r");
    symPlot(13, 11, "w");
    fillEllipse(16, 17, 3, 3, "v");
    fillEllipse(16, 17, 1.5, 1.5, "w");
    outline("k");
    return compileMatrix(grid.map((r) => r.join("")), pal);
  }

  if (kind === "amber") {
    const pal = { k: "#140d1c", d: "#3e314a", m: "#746285", l: "#c8bad9", a: "#ffaa22", A: "#ffe875", w: "#ffffff" };
    for (let y = 5; y <= 24; y++) {
      const hw = y < 14 ? 3 + (y - 5) : 12 - (y - 14) * 0.9;
      for (let x = Math.round(16 - hw); x <= Math.round(16 + hw); x++) {
        grid[y][x] = Math.abs(x - 16) < hw * 0.4 ? "l" : "m";
      }
    }
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -2; dx <= 2; dx++)
        if (Math.abs(dx) + Math.abs(dy) <= 3) symPlot(5 + dx, 11 + dy, Math.abs(dx) + Math.abs(dy) <= 1 ? "A" : "a");
    for (let y = 1; y < 6; y++) for (let x = 14; x < 18; x++) plot(x, y, y < 3 ? "A" : "a");
    for (let x = 12; x <= 19; x++) plot(x, 10, "d");
    symPlot(13, 10, "A");
    symPlot(14, 10, "w");
    fillEllipse(16, 17, 3, 3, "a");
    fillEllipse(16, 17, 1.8, 1.8, "w");
    for (let y = 26; y < 30; y++) {
      symPlot(12, y, "a");
      symPlot(13, y, "A");
    }
    outline("k");
    return compileMatrix(grid.map((r) => r.join("")), pal);
  }

  const pal = { k: "#0c0a16", d: "#4c4e61", m: "#9ca1b5", l: "#edf0fa", w: "#ffffff", n: "#ff2e88", c: "#2ef2ff" };
  for (let i = 0; i < 11; i++) {
    symPlot(2 + i, 8 + (i >> 1), "l");
    symPlot(3 + i, 9 + (i >> 1), "m");
    symPlot(3 + i, 11 + (i >> 1), "d");
    symPlot(4 + i, 13 + (i >> 1), i % 2 ? "n" : "c");
  }
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    plot(Math.round(16 + Math.cos(ang) * 7), Math.round(6 + Math.sin(ang) * 3), a % 2 ? "w" : "c");
  }
  fillEllipse(16, 16, 6, 11, "l");
  fillEllipse(16, 19, 4, 8, "m");
  fillEllipse(16, 11, 3, 3, "k");
  symPlot(14, 11, "n");
  symPlot(17, 11, "c");
  fillEllipse(16, 17, 2.5, 3.5, "n");
  fillEllipse(16, 17, 1.2, 2, "w");
  outline("k");
  return compileMatrix(grid.map((r) => r.join("")), pal);
}

// =========================================================================
// LORE TABLETS & ARENA TOTEM SPRITES (layered on top of worldSprites interactables)
// =========================================================================

function buildLoreAndTotemSprites() {
  const legacyEnv = buildPa1LegacyMineAndLoreSprites();
  return {
    loreUnread: legacyEnv.loreUnread,
    loreRead: legacyEnv.loreRead,
    ...buildPa1LegacyTotemSprites(),
  };
}

class PixelSpriteAtlas {
  private ready = false;
  private dynamicHeroCache = new Map<string, CompiledSprite[]>();
  heroes!: Record<ClassId, CompiledSprite[]>;
  npcs!: Record<string, CompiledSprite>;
  enemies!: Record<string, CompiledSprite[]>;
  bosses!: Record<string, CompiledSprite>;
  summons!: { turret: CompiledSprite; drone: CompiledSprite };
  tilesBleached!: Record<BiomeId, TileSet>;
  tilesRestored!: Record<BiomeId, TileSet>;
  expansionTilesBleached!: Record<ExpansionMapId, TileSet>;
  expansionTilesRestored!: Record<ExpansionMapId, TileSet>;
  buildings!: ReturnType<typeof buildRichBuildings>;
  interactables!: ReturnType<typeof buildRichInteractables> & ReturnType<typeof buildLoreAndTotemSprites>;

  private prewarmScheduled = false;

  private defineLazyProp<K extends keyof PixelSpriteAtlas>(key: K, builder: () => PixelSpriteAtlas[K]) {
    Object.defineProperty(this, key, {
      enumerable: true,
      configurable: true,
      get() {
        const built = builder();
        Object.defineProperty(this, key, {
          value: built,
          enumerable: true,
          configurable: true,
          writable: true,
        });
        return built;
      },
    });
  }

  private createLazyRecord<K extends string, V>(entries: ReadonlyArray<[K, () => V]>): Record<K, V> {
    const map = {} as Record<K, V>;
    for (const [key, builder] of entries) {
      Object.defineProperty(map, key, {
        enumerable: true,
        configurable: true,
        get() {
          const built = builder();
          Object.defineProperty(map, key, {
            value: built,
            enumerable: true,
            configurable: true,
            writable: true,
          });
          return built;
        },
      });
    }
    return map;
  }

  /** Politely trickle-bakes lazy world sprite groups during browser idle frames once the intro ends. */
  private scheduleIdlePrewarm(): void {
    if (this.prewarmScheduled) return;
    if (typeof window === "undefined" || typeof document === "undefined") return;
    this.prewarmScheduled = true;

    const tasks: Array<() => void> = [
      () => { void this.tilesBleached.meadow; },
      () => { void this.tilesRestored.meadow; },
      () => { void this.buildings; },
      () => { void this.interactables; },
      () => { void this.npcs; },
      () => { void this.summons; },
    ];
    for (const biome of Object.values(BIOME_CONFIGS)) {
      if (biome.id === "meadow") continue;
      tasks.push(() => { void this.tilesBleached[biome.id]; });
      tasks.push(() => { void this.tilesRestored[biome.id]; });
    }

    let cursor = 0;
    const win = window as unknown as Record<string, unknown>;
    const ric = typeof win.requestIdleCallback === "function"
      ? (win.requestIdleCallback as (cb: (d: { timeRemaining: () => number }) => void, opts?: { timeout: number }) => number)
      : null;

    const step = (deadline?: { timeRemaining: () => number }) => {
      if (cursor >= tasks.length) return;
      if (isPreGameIntroActive()) {
        setTimeout(() => scheduleNext(450), 450);
        return;
      }
      if (deadline && deadline.timeRemaining() < 8) {
        scheduleNext(120);
        return;
      }
      try {
        tasks[cursor++]();
      } catch {
        // Ignore non-fatal background bake errors
      }
      if (cursor < tasks.length) {
        scheduleNext(90);
      }
    };

    const scheduleNext = (delayMs: number) => {
      if (isPreGameIntroActive()) {
        setTimeout(() => scheduleNext(450), 450);
        return;
      }
      if (ric) {
        setTimeout(() => ric(step, { timeout: 1000 }), delayMs);
      } else {
        setTimeout(() => step(), delayMs);
      }
    };

    setTimeout(() => scheduleNext(250), 350);
  }

  init() {
    if (this.ready) return;
    this.ready = true;

    this.defineLazyProp("heroes", () => ({
      prism_knight: HERO_DEFS.prism_knight.frames.map((f) => compileMatrix(f, HERO_DEFS.prism_knight.pal)),
      chroma_mage: HERO_DEFS.chroma_mage.frames.map((f) => compileMatrix(f, HERO_DEFS.chroma_mage.pal)),
      bit_rogue: HERO_DEFS.bit_rogue.frames.map((f) => compileMatrix(f, HERO_DEFS.bit_rogue.pal)),
      pixel_tinker: HERO_DEFS.pixel_tinker.frames.map((f) => compileMatrix(f, HERO_DEFS.pixel_tinker.pal)),
      chroma_ranger: HERO_DEFS.chroma_ranger.frames.map((f) => compileMatrix(f, HERO_DEFS.chroma_ranger.pal)),
    }));

    this.defineLazyProp("npcs", () => buildAllNpcSprites());

    this.defineLazyProp("enemies", () => {
      const map: Record<string, CompiledSprite[]> = {};
      for (const [id, def] of Object.entries(ENEMY_MATRICES)) {
        map[id] = def.frames.map((f) => compileMatrix(f, def.pal));
      }
      return map;
    });

    this.defineLazyProp("bosses", () => {
      const wardenSprite = buildBossSprite("warden");
      const rootSprite = buildBossSprite("root");
      const amberSprite = buildBossSprite("amber");
      const eraserSprite = buildBossSprite("eraser");
      return {
        boss_xing_warden: wardenSprite,
        boss_beach_warden: wardenSprite,
        boss_blight_root: rootSprite,
        boss_marsh_blight: rootSprite,
        boss_gilded_null: amberSprite,
        boss_ice_cave_null: amberSprite,
        boss_volcano_null: amberSprite,
        boss_the_eraser: eraserSprite,
      };
    });

    this.defineLazyProp("summons", () => buildPa1SummonCompiledMap());

    const biomeList = Object.values(BIOME_CONFIGS);
    this.tilesBleached = this.createLazyRecord(
      biomeList.map((biome) => [biome.id, () => buildRichTileSet(biome.id, biome.bleached, false)])
    );
    this.tilesRestored = this.createLazyRecord(
      biomeList.map((biome) => [biome.id, () => buildRichTileSet(biome.id, biome.restored, true)])
    );

    const expList = Object.values(EXPANSION_MAPS);
    this.expansionTilesBleached = this.createLazyRecord(
      expList.map((map) => [
        map.id,
        () => buildRichTileSet(map.biome, getExpansionMapPalette(map.id, false), false),
      ])
    );
    this.expansionTilesRestored = this.createLazyRecord(
      expList.map((map) => [
        map.id,
        () => buildRichTileSet(map.biome, getExpansionMapPalette(map.id, true), true),
      ])
    );

    this.defineLazyProp("buildings", () => buildRichBuildings());
    this.defineLazyProp("interactables", () => ({
      ...buildLoreAndTotemSprites(),
      ...buildRichInteractables(),
    }));

    this.scheduleIdlePrewarm();
  }

  getHero(id: ClassId, frame = 0): CompiledSprite {
    this.init();
    return getPixelfxHeroCompiled(id, frame);
  }

  private static readonly MAX_DYNAMIC_HERO_CACHE = 320;

  getHeroDynamic(id: ClassId, loadout: HeroVisualLoadout, frame = 0): CompiledSprite {
    this.init();
    const enhTag = loadout.weaponEnhance >= 5 ? 1 : 0;
    const key = `${id}|${loadout.weaponTier}|${loadout.armorTier}|${loadout.ringTier}|${loadout.chipTier}|${enhTag}`;
    let list = this.dynamicHeroCache.get(key);
    if (list) {
      // True LRU recency bump
      this.dynamicHeroCache.delete(key);
      this.dynamicHeroCache.set(key, list);
    } else {
      if (this.dynamicHeroCache.size >= PixelSpriteAtlas.MAX_DYNAMIC_HERO_CACHE) {
        const oldest = this.dynamicHeroCache.keys().next().value;
        if (oldest !== undefined) {
          const evicted = this.dynamicHeroCache.get(oldest);
          if (evicted) {
            for (const spr of evicted) releaseCompiledSprite(spr);
          }
          this.dynamicHeroCache.delete(oldest);
        }
      }
      list = buildDynamicHeroFrames(id, loadout);
      this.dynamicHeroCache.set(key, list);
    }
    const idx = ((Math.floor(frame) % list.length) + list.length) % list.length;
    return list[idx];
  }

  getDynamicHeroCacheStats(): { size: number; maxSize: number } {
    return { size: this.dynamicHeroCache.size, maxSize: PixelSpriteAtlas.MAX_DYNAMIC_HERO_CACHE };
  }

  getEnemy(typeId: string, frame = 0): CompiledSprite {
    this.init();
    if (this.bosses[typeId]) return this.bosses[typeId];
    const list = this.enemies[typeId] ?? this.enemies.null_slime;
    const idx = ((Math.floor(frame) % list.length) + list.length) % list.length;
    return list[idx];
  }
}

export const sprites = new PixelSpriteAtlas();
