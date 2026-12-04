import { hex } from "../vfx/pixelfx/core/color.js";
import type { PixelfxActor } from "../vfx/pixelfxTypes";
import { BIOME_CONFIGS } from "../data/worldConfig";
import { EXPANSION_MAPS, getExpansionMapPalette } from "../data/maps";
import type { BiomeId, ClassId, ExpansionMapId, HeroVisualLoadout, MapId } from "../data/types";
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

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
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
      rCtx.fillStyle = col;
      rCtx.fillRect(x, y, 1, 1);
      lCtx.fillStyle = col;
      lCtx.fillRect(w - 1 - x, y, 1, 1);
      wrCtx.fillStyle = "#ffffff";
      wrCtx.fillRect(x, y, 1, 1);
      wlCtx.fillStyle = "#ffffff";
      wlCtx.fillRect(w - 1 - x, y, 1, 1);
      brCtx.fillStyle = bCol;
      brCtx.fillRect(x, y, 1, 1);
      blCtx.fillStyle = bCol;
      blCtx.fillRect(w - 1 - x, y, 1, 1);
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

const BOOT_PREBAKE_BIOMES: ReadonlySet<BiomeId> = new Set<BiomeId>(["town", "meadow"]);
const ALL_BIOME_IDS: readonly BiomeId[] = ["town", "meadow", "quartz", "amber", "ruins"];
const ALL_EXPANSION_IDS: readonly ExpansionMapId[] = ["marsh", "beach", "ice_cave", "volcano"];
const ALL_MAP_IDS: readonly MapId[] = [...ALL_BIOME_IDS, ...ALL_EXPANSION_IDS];

export const TOTAL_TILESET_COUNT = ALL_MAP_IDS.length * 2;

export interface PixelSpriteAtlasStats {
  ready: boolean;
  initDurationMs: number;
  bootPrebakedMaps: readonly MapId[];
  bakedTileSetCount: number;
  totalTileSetCount: number;
  bakedMaps: MapId[];
  pendingMaps: MapId[];
  bakedTileKeys: string[];
  tileSetCanvases: number;
  tileSetBytes: number;
  totalCanvases: number;
  estimatedBytes: number;
  dynamicHeroCacheEntries: number;
}

function collectCompiledSpriteCanvases(seen: Set<HTMLCanvasElement>, sprite: CompiledSprite | undefined) {
  if (!sprite) return;
  if (sprite.right) seen.add(sprite.right);
  if (sprite.left) seen.add(sprite.left);
  if (sprite.whiteRight) seen.add(sprite.whiteRight);
  if (sprite.whiteLeft) seen.add(sprite.whiteLeft);
  if (sprite.bleachedRight) seen.add(sprite.bleachedRight);
  if (sprite.bleachedLeft) seen.add(sprite.bleachedLeft);
}

function collectTileSetCanvases(seen: Set<HTMLCanvasElement>, set: TileSet) {
  for (const c of set.grounds) seen.add(c);
  seen.add(set.groundDual);
  seen.add(set.roadDual);
  for (const c of set.waterDual) seen.add(c);
  for (const c of set.lavaDual) seen.add(c);
  seen.add(set.wallTop);
  seen.add(set.wallVert);
  seen.add(set.wallFront);
  seen.add(set.bridgeH);
  seen.add(set.bridgeV);
  for (const c of set.trees) seen.add(c);
  for (const c of set.rocks) seen.add(c);
  for (const c of set.pillars) seen.add(c);
}

function sumCanvasBytes(canvases: Iterable<HTMLCanvasElement>): number {
  let bytes = 0;
  for (const c of canvases) {
    bytes += (c.width || 0) * (c.height || 0) * 4;
  }
  return bytes;
}

/**
 * Global sprite & tileset atlas with boot pre-baking for starter zones (town + meadow)
 * and memoized lazy Object.defineProperty getters for remaining biomes & expansion maps.
 */
export class PixelSpriteAtlas {
  private ready = false;
  private initDurationMs = 0;
  private dynamicHeroCache = new Map<string, CompiledSprite[]>();
  private bakedTileSets = new Map<string, TileSet>();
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

  private bakeTileSet(mapId: MapId, restored: boolean): TileSet {
    const key = `${mapId}:${restored ? "restored" : "bleached"}`;
    const existing = this.bakedTileSets.get(key);
    if (existing) return existing;

    let set: TileSet;
    if (Object.prototype.hasOwnProperty.call(BIOME_CONFIGS, mapId)) {
      const biome = BIOME_CONFIGS[mapId as BiomeId];
      set = buildRichTileSet(biome.id, restored ? biome.restored : biome.bleached, restored);
    } else {
      const map = EXPANSION_MAPS[mapId as ExpansionMapId];
      set = buildRichTileSet(map.biome, getExpansionMapPalette(map.id, restored), restored);
    }
    this.bakedTileSets.set(key, set);
    return set;
  }

  private defineLazyTileSet<K extends string>(
    target: Record<K, TileSet>,
    key: K,
    mapId: MapId,
    restored: boolean
  ) {
    Object.defineProperty(target, key, {
      enumerable: true,
      configurable: true,
      get: (): TileSet => {
        const baked = this.bakeTileSet(mapId, restored);
        Object.defineProperty(target, key, {
          value: baked,
          writable: true,
          enumerable: true,
          configurable: true,
        });
        return baked;
      },
    });
  }

  init() {
    if (this.ready) return;
    this.ready = true;
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();

    this.heroes = {
      prism_knight: HERO_DEFS.prism_knight.frames.map((f) => compileMatrix(f, HERO_DEFS.prism_knight.pal)),
      chroma_mage: HERO_DEFS.chroma_mage.frames.map((f) => compileMatrix(f, HERO_DEFS.chroma_mage.pal)),
      bit_rogue: HERO_DEFS.bit_rogue.frames.map((f) => compileMatrix(f, HERO_DEFS.bit_rogue.pal)),
      pixel_tinker: HERO_DEFS.pixel_tinker.frames.map((f) => compileMatrix(f, HERO_DEFS.pixel_tinker.pal)),
    };

    this.npcs = buildAllNpcSprites();

    this.enemies = {};
    for (const [id, def] of Object.entries(ENEMY_MATRICES)) {
      this.enemies[id] = def.frames.map((f) => compileMatrix(f, def.pal));
    }

    this.bosses = {
      boss_xing_warden: buildBossSprite("warden"),
      boss_blight_root: buildBossSprite("root"),
      boss_gilded_null: buildBossSprite("amber"),
      boss_the_eraser: buildBossSprite("eraser"),
    };

    this.summons = buildPa1SummonCompiledMap();

    this.tilesBleached = {} as Record<BiomeId, TileSet>;
    this.tilesRestored = {} as Record<BiomeId, TileSet>;
    for (const biome of Object.values(BIOME_CONFIGS)) {
      if (BOOT_PREBAKE_BIOMES.has(biome.id)) {
        this.tilesBleached[biome.id] = this.bakeTileSet(biome.id, false);
        this.tilesRestored[biome.id] = this.bakeTileSet(biome.id, true);
      } else {
        this.defineLazyTileSet(this.tilesBleached, biome.id, biome.id, false);
        this.defineLazyTileSet(this.tilesRestored, biome.id, biome.id, true);
      }
    }

    this.expansionTilesBleached = {} as Record<ExpansionMapId, TileSet>;
    this.expansionTilesRestored = {} as Record<ExpansionMapId, TileSet>;
    for (const map of Object.values(EXPANSION_MAPS)) {
      this.defineLazyTileSet(this.expansionTilesBleached, map.id, map.id, false);
      this.defineLazyTileSet(this.expansionTilesRestored, map.id, map.id, true);
    }

    this.buildings = buildRichBuildings();
    this.interactables = {
      ...buildLoreAndTotemSprites(),
      ...buildRichInteractables(),
    };

    const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.initDurationMs = Number(Math.max(0, t1 - t0).toFixed(2));
  }

  /** Pre-warms both bleached and restored tilesets for a given MapId on demand. */
  warmupMap(mapId: MapId): void {
    this.init();
    if (Object.prototype.hasOwnProperty.call(BIOME_CONFIGS, mapId)) {
      const id = mapId as BiomeId;
      void this.tilesBleached[id];
      void this.tilesRestored[id];
      return;
    }
    if (Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, mapId)) {
      const id = mapId as ExpansionMapId;
      void this.expansionTilesBleached[id];
      void this.expansionTilesRestored[id];
    }
  }

  /** Returns true once both bleached and restored tilesets for `mapId` are baked in cache. */
  isMapBaked(mapId: MapId): boolean {
    if (!this.ready) return false;
    return this.bakedTileSets.has(`${mapId}:bleached`) && this.bakedTileSets.has(`${mapId}:restored`);
  }

  /** Reports baked tileset counts and offscreen canvas memory without triggering lazy getters. */
  getAtlasStats(): PixelSpriteAtlasStats {
    const tileCanvases = new Set<HTMLCanvasElement>();
    for (const set of this.bakedTileSets.values()) {
      collectTileSetCanvases(tileCanvases, set);
    }

    const allCanvases = new Set<HTMLCanvasElement>(tileCanvases);
    if (this.ready) {
      for (const frames of Object.values(this.heroes)) {
        for (const sp of frames) collectCompiledSpriteCanvases(allCanvases, sp);
      }
      for (const sp of Object.values(this.npcs)) {
        collectCompiledSpriteCanvases(allCanvases, sp);
      }
      for (const frames of Object.values(this.enemies)) {
        for (const sp of frames) collectCompiledSpriteCanvases(allCanvases, sp);
      }
      for (const sp of Object.values(this.bosses)) {
        collectCompiledSpriteCanvases(allCanvases, sp);
      }
      collectCompiledSpriteCanvases(allCanvases, this.summons.turret);
      collectCompiledSpriteCanvases(allCanvases, this.summons.drone);
      for (const frames of this.dynamicHeroCache.values()) {
        for (const sp of frames) collectCompiledSpriteCanvases(allCanvases, sp);
      }
      for (const c of Object.values(this.buildings)) {
        if (c) allCanvases.add(c);
      }
      for (const c of Object.values(this.interactables)) {
        if (c) allCanvases.add(c);
      }
    }

    const bakedMaps = ALL_MAP_IDS.filter((id) => this.isMapBaked(id));
    const pendingMaps = ALL_MAP_IDS.filter((id) => !this.isMapBaked(id));

    return {
      ready: this.ready,
      initDurationMs: this.initDurationMs,
      bootPrebakedMaps: ["town", "meadow"],
      bakedTileSetCount: this.bakedTileSets.size,
      totalTileSetCount: TOTAL_TILESET_COUNT,
      bakedMaps,
      pendingMaps,
      bakedTileKeys: Array.from(this.bakedTileSets.keys()),
      tileSetCanvases: tileCanvases.size,
      tileSetBytes: sumCanvasBytes(tileCanvases),
      totalCanvases: allCanvases.size,
      estimatedBytes: sumCanvasBytes(allCanvases),
      dynamicHeroCacheEntries: this.dynamicHeroCache.size,
    };
  }

  getHero(id: ClassId, frame = 0): CompiledSprite {
    this.init();
    return getPixelfxHeroCompiled(id, frame);
  }

  getHeroDynamic(id: ClassId, loadout: HeroVisualLoadout, frame = 0): CompiledSprite {
    this.init();
    const enhTag = loadout.weaponEnhance >= 5 ? 1 : 0;
    const key = `${id}|${loadout.weaponTier}|${loadout.armorTier}|${loadout.ringTier}|${loadout.chipTier}|${enhTag}`;
    let list = this.dynamicHeroCache.get(key);
    if (!list) {
      list = buildDynamicHeroFrames(id, loadout);
      this.dynamicHeroCache.set(key, list);
    }
    const idx = ((Math.floor(frame) % list.length) + list.length) % list.length;
    return list[idx];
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
