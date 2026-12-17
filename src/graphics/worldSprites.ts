import type { BiomePalette } from "../data/worldConfig";
import type { BiomeId } from "../data/types";
import {
  PixelBuf,
  band,
  buildDualGridAtlas,
  clamp,
  drawCrystalSpire,
  drawFoliageCluster,
  fbm,
  hash2i,
  hexToU32,
  hueRamp,
  hueRampFromHex,
  mixU32,
  rgba,
  rockHeight,
  smoothstep,
  tileFbm,
} from "./pixelCraft";
import { buildPa1LegacyChestSprites } from "./chestModels";
import { buildPa1LegacyWaypointSprites } from "./pillarModels";
import {
  buildPa1LegacyClassAltarSprites,
  buildPa1LegacyMineAndLoreSprites,
} from "./envInteractableModels";

export interface RichTileSet {
  grounds: HTMLCanvasElement[]; // 4 seamless 16x16 biome variants
  groundDual: HTMLCanvasElement; // 64x64 SpriteCook 15-piece dual-grid organic biome/restoration ground overlay
  roadDual: HTMLCanvasElement; // 64x64 SpriteCook 15-piece dual-grid cobblestone atlas
  waterDual: HTMLCanvasElement[]; // 4 animated 64x64 dual-grid water atlases
  lavaDual: HTMLCanvasElement[]; // 4 animated 64x64 dual-grid lava atlases
  wallTop: HTMLCanvasElement; // 16x16 stone wall top/crenellation
  wallVert: HTMLCanvasElement; // 16x16 vertical N-S stone wall with framed E/W edges
  wallFront: HTMLCanvasElement; // 16x16 3/4 south-facing stone wall facade
  bridgeH: HTMLCanvasElement; // 16x16 horizontal timber bridge
  bridgeV: HTMLCanvasElement; // 16x16 vertical timber bridge
  trees: HTMLCanvasElement[]; // 2 biome-specific tree variants (~36x44)
  rocks: HTMLCanvasElement[]; // 2 height-field rock/crystal variants (~24x22)
  pillars: HTMLCanvasElement[]; // 2 intact/broken ruins pillar variants (~20x34)
  // Legacy compatibility fields
  ground0: HTMLCanvasElement;
  ground1: HTMLCanvasElement;
  ground2: HTMLCanvasElement;
  road: HTMLCanvasElement;
  wall: HTMLCanvasElement;
  water0: HTMLCanvasElement;
  water1: HTMLCanvasElement;
  lava0: HTMLCanvasElement;
  lava1: HTMLCanvasElement;
  bridge: HTMLCanvasElement;
  tree: HTMLCanvasElement;
  rock: HTMLCanvasElement;
  pillar: HTMLCanvasElement;
}

// =========================================================================
// 1. SEAMLESS GROUND TILES (4 Variants per Biome)
// =========================================================================

function buildGroundTile(biome: BiomeId, pal: BiomePalette, variant: number, restored: boolean): HTMLCanvasElement {
  const b = new PixelBuf(16, 16);
  const gA = hexToU32(pal.groundA);
  const gB = hexToU32(pal.groundB);
  const gC = hexToU32(pal.groundC);
  const gDeep = mixU32(gB, hexToU32(pal.outline), 0.28);
  const gHi = mixU32(gC, hexToU32("#fff7df"), restored ? 0.16 : 0.08);
  const ramp = new Uint32Array([gDeep, gB, gA, gC, gHi]);
  const folDark = hexToU32(pal.foliageDark);
  const folMid = hexToU32(pal.foliageMid);
  const folLight = hexToU32(pal.foliageLight);
  const flower = hexToU32(pal.flower);
  const crysDark = hexToU32(pal.crystalDark);
  const crys = hexToU32(pal.crystalLight);
  const white = hexToU32("#ffffff");
  const seed = 41 + variant * 137 + biome.charCodeAt(0) * 19;

  // Detect expansion sub-themes from palette (Beach warm sand vs Ice Cave frost)
  const gr = gA & 255;
  const gg = (gA >>> 8) & 255;
  const gb = (gA >>> 16) & 255;
  const isBeachSand = biome === "meadow" && gr > 110 && gr > gb + 14 && gg > gb + 8;
  const isIceFrost = biome === "quartz" && gb > 110 && gb > gr + 14;

  // Base seamless soft-undulating terrain (NO salt-and-pepper grain!)
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const n = tileFbm((x / 16) * 2, (y / 16) * 2, 2, 2, seed);
      let v = clamp(0.32 + (n - 0.5) * 0.78 + (variant === 1 ? -0.08 : 0));

      if (biome === "amber") {
        // Basalt slab bevels & heat-fractured seams
        const h = rockHeight(x + variant * 7, y + variant * 5, seed, 0.22);
        v = clamp(v * 0.52 + h * 0.56);
      } else if (biome === "ruins" || biome === "town") {
        // Ancient courtyard 8x8 staggered flagstone bevels
        const sx = (x + (y >= 8 ? 4 : 0)) & 7;
        const sy = y & 7;
        if ((sx === 0 && sy > 0) || (sy === 0 && sx > 0)) v -= 0.22;
        else if (sx === 1 || sy === 1) v += 0.16;
      } else if (isBeachSand) {
        // Gentle wind-rippled beach sand dunes
        const ripple = Math.sin((x + y * 0.5) * 0.78 + variant) * 0.08;
        v = clamp(v + ripple);
      } else if (isIceFrost) {
        // Crystalline glacial ice facets
        const h = rockHeight(x + variant * 5, y + variant * 3, seed + 17, 0.2);
        v = clamp(v * 0.62 + h * 0.42);
      }

      b.pset(x, y, ramp[band(v, ramp.length, x, y, 0.14)]);
    }
  }

  // Variant micro-flora & biome details (hand-placed readable 16-bit motifs)
  if (variant === 0) {
    // Calm micro-accent so wide open fields still feel rich and handcrafted
    if (isBeachSand) {
      b.pset(5, 11, gDeep);
      b.pset(6, 10, gHi);
    } else if (isIceFrost) {
      b.line(3, 12, 6, 9, gHi);
      if (restored) b.pset(6, 9, white);
    } else if (biome === "meadow") {
      b.pset(10, 12, folDark);
      b.pset(11, 11, folMid);
    } else if (biome === "amber" && restored) {
      b.pset(12, 11, hexToU32(pal.lavaA));
    } else if (biome === "ruins") {
      b.pset(3, 11, gDeep);
      b.pset(4, 11, gHi);
    }
  } else if (variant === 1) {
    if (isBeachSand) {
      // Spiral sea shell + damp tide pebble & foam fleck
      b.rect(4, 10, 3, 2, hexToU32(pal.flower));
      b.pset(4, 10, white);
      b.pset(6, 11, gDeep);
      b.pset(11, 5, gHi);
      b.pset(12, 5, hexToU32(pal.waterB));
      b.pset(13, 6, gDeep);
    } else if (isIceFrost) {
      // Branching crystalline frost vein + glint
      b.line(3, 11, 8, 8, crys);
      b.line(6, 9, 7, 12, gHi);
      if (restored) b.pset(8, 8, white);
      b.pset(12, 4, crysDark);
      b.pset(13, 3, crys);
    } else if (biome === "meadow" || biome === "town") {
      // Layered 3-tone grass tuft (deep base -> mid blade -> sunlit tip)
      b.pset(4, 11, folDark);
      b.pset(5, 11, folDark);
      b.pset(6, 11, folDark);
      b.pset(3, 10, folMid);
      b.pset(5, 9, folMid);
      b.pset(6, 10, folMid);
      b.pset(4, 9, folLight);
      b.pset(7, 9, folLight);
      b.pset(12, 5, folDark);
      b.pset(11, 4, folMid);
      b.pset(13, 4, folLight);
    } else if (biome === "quartz") {
      // Mossy crystal fern sprig + glowing bud
      b.line(3, 12, 6, 9, folDark);
      b.line(4, 11, 7, 8, folMid);
      b.pset(5, 9, folLight);
      b.pset(11, 5, folDark);
      b.pset(12, 4, crys);
      if (restored) b.pset(12, 3, white);
    } else if (biome === "amber") {
      // Warm cracked ember fissure + basalt chip
      b.line(3, 10, 8, 11, gDeep);
      if (restored) {
        b.pset(5, 10, hexToU32(pal.lavaA));
        b.pset(6, 11, hexToU32(pal.lavaB));
      }
      b.rect(11, 4, 2, 2, gC);
      b.pset(11, 4, hexToU32(pal.wallLight));
      b.pset(13, 5, gDeep);
    } else {
      // Ruins hairline crack + etched rune corner
      b.line(3, 4, 6, 7, gDeep);
      b.line(4, 4, 6, 6, gHi);
      b.pset(11, 11, restored ? crys : gC);
      b.pset(12, 11, restored ? flower : gDeep);
    }
  } else if (variant === 2) {
    if (isBeachSand) {
      // Starfish / coral shell & tide foam droplets
      b.pset(5, 9, flower);
      b.pset(4, 10, flower);
      b.pset(6, 10, flower);
      b.pset(5, 11, flower);
      b.pset(5, 10, hexToU32("#fffbe0"));
      b.rect(11, 5, 2, 1, white);
      b.pset(12, 6, hexToU32(pal.waterB));
    } else if (isIceFrost) {
      // Mini frost-crystal cluster & specular tip
      b.rect(9, 10, 4, 2, crysDark);
      b.rect(10, 7, 2, 4, crys);
      b.pset(10, 6, white);
      b.pset(11, 7, white);
      b.line(3, 5, 6, 4, gHi);
    } else if (biome === "meadow") {
      // Lush grass cluster + vibrant wildflower bloom with stem shadow!
      b.rect(4, 10, 3, 2, folDark);
      b.pset(3, 9, folMid);
      b.pset(5, 8, folLight);
      b.pset(7, 9, folMid);
      b.pset(10, 7, folDark);
      b.pset(11, 6, folMid);
      b.pset(10, 5, flower);
      b.pset(11, 5, flower);
      b.pset(12, 5, flower);
      b.pset(11, 4, flower);
      b.pset(11, 5, hexToU32("#fffbe0"));
    } else if (biome === "quartz") {
      // Mini glowing quartz crystal bud with twin facet
      b.rect(9, 10, 4, 2, folDark);
      b.rect(10, 7, 2, 4, crysDark);
      b.rect(10, 7, 1, 3, crys);
      b.pset(10, 6, white);
      b.pset(12, 9, crys);
      b.pset(4, 5, folMid);
      b.pset(5, 4, flower);
    } else if (biome === "amber") {
      // Faceted amber mineral nugget + dark slag shadow
      b.rect(5, 10, 5, 2, gDeep);
      b.rect(5, 9, 4, 3, crysDark);
      b.rect(6, 8, 2, 3, crys);
      b.pset(6, 8, white);
      b.pset(11, 5, gDeep);
      if (restored) b.pset(12, 5, hexToU32(pal.lavaB));
    } else if (biome === "ruins") {
      // Etched arcane floor sigil corner with glowing inner glyph
      b.line(3, 4, 7, 4, restored ? flower : gC);
      b.line(3, 4, 3, 8, restored ? flower : gC);
      b.pset(5, 6, restored ? crys : gDeep);
      b.pset(6, 5, restored ? crys : gHi);
      b.pset(11, 11, restored ? crys : gC);
      b.pset(12, 12, gDeep);
    } else {
      // Town mossy cobblestone crack & fallen blossom petal
      b.pset(3, 12, folDark);
      b.pset(4, 11, folMid);
      b.pset(5, 11, folLight);
      b.pset(12, 4, flower);
      b.pset(13, 4, hexToU32("#fff6d6"));
    }
  } else if (variant === 3) {
    // Beveled stone pebble / clover / fissure variety so wide areas never repeat mechanically
    b.rect(6, 7, 3, 2, gDeep);
    b.rect(6, 6, 3, 1, gC);
    b.pset(6, 6, gHi);
    if (isBeachSand) {
      b.pset(11, 11, flower);
      b.pset(12, 10, white);
    } else if (isIceFrost) {
      b.line(10, 11, 13, 10, crys);
      if (restored) b.pset(11, 11, white);
    } else if (biome === "meadow" || biome === "town") {
      b.pset(12, 12, folDark);
      b.pset(11, 11, folMid);
      b.pset(12, 11, folLight);
    } else if (biome === "quartz" && restored) {
      b.pset(12, 11, crys);
      b.pset(11, 10, white);
    } else if (biome === "amber" && restored) {
      b.pset(12, 11, hexToU32(pal.lavaB));
    } else if (biome === "ruins") {
      b.line(10, 12, 13, 10, gDeep);
    }
  }

  return b.toCanvas();
}

// =========================================================================
// 2. SPRITECOOK DUAL-GRID 15-PIECE ATLASES (Ground Frontier, Roads, Water, Lava)
// =========================================================================

/**
 * Dual-Grid 15-piece organic ground overlay used along Restored-vs-Bleached frontiers
 * so restored grass/moss/stone blooms smoothly with rounded organic edges instead of square stairs.
 */
function buildGroundDualAtlas(biome: BiomeId, pal: BiomePalette): HTMLCanvasElement {
  const gA = hexToU32(pal.groundA);
  const gB = hexToU32(pal.groundB);
  const gC = hexToU32(pal.groundC);
  const gDeep = mixU32(gB, hexToU32(pal.outline), 0.25);
  const folMid = hexToU32(pal.foliageMid);
  const folDark = hexToU32(pal.foliageDark);
  const ramp = new Uint32Array([gDeep, gB, gA, gC]);
  const seed = 41 + biome.charCodeAt(0) * 19;

  return buildDualGridAtlas(
    16,
    (lx, ly, _cov, edgeBand, isTopEdge, isBotEdge) => {
      if (edgeBand) {
        if (biome === "meadow" || biome === "quartz") {
          if (isBotEdge) return folDark;
          return ((lx + ly) & 1) === 0 ? folMid : gC;
        }
        return isBotEdge ? gB : isTopEdge ? gC : gA;
      }
      const n = tileFbm((lx / 16) * 2, (ly / 16) * 2, 2, 2, seed);
      const v = clamp(0.32 + (n - 0.5) * 0.85);
      return ramp[band(v, ramp.length, lx, ly, 0.16)];
    },
    109
  );
}

/**
 * Calm, noble 16-bit flagstone road & plaza dual-grid atlas:
 * 5-step hue-shifted stone bevels, subtle mortar lines, mossy joints, and tiny worn flagstone cracks.
 */
function buildRoadDualAtlas(pal: BiomePalette): HTMLCanvasElement {
  const base = hexToU32(pal.road);
  const edge = hexToU32(pal.roadEdge);
  const out = hexToU32(pal.outline);
  const hi = mixU32(base, hexToU32("#fff7df"), 0.13);
  const spec = mixU32(base, hexToU32("#ffffff"), 0.22);
  const softTone = mixU32(base, edge, 0.11);
  const mortar = mixU32(base, edge, 0.34);
  const softSeam = mixU32(base, edge, 0.24);
  const curbLit = mixU32(base, hi, 0.42);
  const curbShade = mixU32(edge, out, 0.36);
  const mossJoint = mixU32(hexToU32(pal.foliageDark), edge, 0.42);
  const mossTip = mixU32(hexToU32(pal.foliageMid), base, 0.5);

  return buildDualGridAtlas(
    16,
    (lx, ly, cov, edgeBand, isTopEdge, isBotEdge) => {
      // Crisp 5-step beveled stone curb at outer road boundary
      if (edgeBand) {
        if (isBotEdge) return curbShade;
        if (isTopEdge) return ((lx & 3) === 1 ? spec : curbLit);
        return edge;
      }

      // Large calm 8x8 staggered flagstones with worn cracks & subtle mossy mortar joints
      const row = ly >> 3;
      const sx = (lx + (row & 1) * 4) & 7;
      const sy = ly & 7;
      const cellX = ((lx + (row & 1) * 4) >> 3) & 1;
      const stoneVar = hash2i(cellX + row * 3, row, 509);

      // Subtle mortar intersection moss tuft on select corners
      if (sx === 7 && sy === 7 && stoneVar > 0.62) {
        return mossJoint;
      }
      if ((sx === 6 && sy === 7) || (sx === 7 && sy === 6)) {
        if (stoneVar > 0.78) return mossTip;
      }

      // Calm low-contrast recessed mortar lines
      if ((sy === 7 && sx > 0 && sx < 7) || (sx === 7 && sy > 0 && sy < 7)) {
        return stoneVar > 0.68 ? mortar : softSeam;
      }
      // Subtle worn hairline flagstone crack across select pavers
      if (stoneVar > 0.8 && sy === 3 && (sx === 3 || sx === 4)) {
        return softSeam;
      }
      if (stoneVar > 0.8 && sy === 4 && sx === 4) {
        return softSeam;
      }
      // Gentle top-left bevel highlight on select pavers
      if (sy === 0 && sx >= 1 && sx <= 5 && stoneVar > 0.34) {
        return sx === 1 && stoneVar > 0.62 ? spec : hi;
      }
      if (sx === 0 && sy >= 1 && sy <= 3 && stoneVar > 0.48) {
        return hi;
      }
      if (cov < 0.74) return softTone;
      return stoneVar < 0.38 ? softTone : base;
    },
    91
  );
}

function buildWaterDualFrames(pal: BiomePalette, restored: boolean): HTMLCanvasElement[] {
  const deep = hexToU32(pal.waterA);
  const shallow = hexToU32(pal.waterB);
  const midWater = mixU32(deep, shallow, 0.5);
  const abyss = mixU32(deep, hexToU32(pal.outline), 0.38);
  const bankShadow = mixU32(hexToU32(pal.groundB), hexToU32(pal.outline), 0.5);
  const foamBright = restored ? hexToU32("#f2ffff") : hexToU32("#dde4ee");
  const foamSoft = restored ? mixU32(shallow, hexToU32("#d8ffff"), 0.58) : mixU32(shallow, hexToU32("#cfd6e0"), 0.44);
  const caustic = restored ? mixU32(shallow, hexToU32("#c8ffff"), 0.48) : mixU32(shallow, hexToU32("#c4ccd6"), 0.3);
  const glint = restored ? hexToU32("#ffffff") : hexToU32("#dde4ee");

  return [0, 1, 2, 3].map((frame) =>
    buildDualGridAtlas(
      16,
      (lx, ly, cov, edgeBand, isTopEdge, isBotEdge) => {
        // Sunken bank shadow & recessed shoreline rim
        if (edgeBand) {
          if (isTopEdge) return bankShadow;
          if (isBotEdge) return mixU32(shallow, bankShadow, 0.3);
          return mixU32(deep, bankShadow, 0.45);
        }

        // Layered 2-band shoreline foam ripples
        if (cov < 0.72) {
          const outerFoam = ((lx + frame * 2 + ly) & 3) === 0 || ((lx - frame + ly * 2) & 7) === 1;
          return outerFoam ? foamBright : foamSoft;
        }
        if (cov < 0.88) {
          const innerRipple = ((lx + frame * 2 - ly) & 7) === 0;
          return innerRipple ? foamSoft : shallow;
        }

        // Animated caustics lattice (overlapping diagonal wave interference) + gentle drift
        const shiftX = (lx + frame * 4) & 15;
        const shiftY = (ly + (frame & 1) * 2) & 15;
        const n = tileFbm((shiftX / 16) * 2, (ly / 16) * 3, 2, 2, 207);
        const c1 = Math.abs((((lx + ly + frame * 2) & 7) - 3.5));
        const c2 = Math.abs((((lx - ly * 2 - frame * 2) & 7) - 3.5));
        const lattice = c1 < 0.85 || c2 < 0.85;
        const node = c1 < 0.85 && c2 < 0.85;

        if (node && n > 0.56) return glint;
        if (lattice && n > 0.52) return caustic;
        if (n > 0.68 && (shiftY & 1) === 0) return foamSoft;
        if (n > 0.56) return midWater;
        if (n < 0.27) return abyss;
        return deep;
      },
      123
    )
  );
}

function buildLavaDualFrames(pal: BiomePalette, restored: boolean): HTMLCanvasElement[] {
  const lavaDark = hexToU32(pal.lavaA);
  const lavaBright = hexToU32(pal.lavaB);
  const crustDark = mixU32(hexToU32(pal.wallDark), hexToU32(pal.outline), 0.62);
  const crustEdge = mixU32(lavaDark, crustDark, 0.55);
  const rimGlow = mixU32(lavaDark, crustDark, 0.36);
  const hot = restored ? hexToU32("#ffdd66") : mixU32(lavaBright, hexToU32("#ffffff"), 0.25);
  const core = restored ? hexToU32("#fff7c2") : mixU32(lavaBright, hexToU32("#ffffff"), 0.45);

  return [0, 1, 2, 3].map((frame) =>
    buildDualGridAtlas(
      16,
      (lx, ly, cov, edgeBand) => {
        if (edgeBand) return crustDark;
        if (cov < 0.78) return ((lx + ly + frame) & 3) === 0 ? lavaDark : rimGlow;

        // Rolling molten crust veins + simmering bubbles cycling cleanly over 4 frames
        const sx = (lx + frame * 2) & 15;
        const sy = (ly + (frame >> 1) * 2) & 15;
        const n = tileFbm((sx / 16) * 2, (sy / 16) * 2, 2, 2, 331);
        const vein = Math.abs(n - 0.5);

        // Simmering molten bubble spot
        const bx = (4 + frame * 3) & 15;
        const by = (5 + frame * 4) & 15;
        const bdx = lx - bx;
        const bdy = ly - by;
        const bd2 = bdx * bdx + bdy * bdy;
        if (bd2 <= 1) return frame === 1 || frame === 2 ? core : hot;
        if (bd2 === 2) return lavaBright;

        if (vein < 0.05) return core;
        if (vein < 0.11) return hot;
        if (vein < 0.19) return lavaBright;
        if (n > 0.76) return crustDark;
        if (n > 0.68) return crustEdge;
        return lavaDark;
      },
      149
    )
  );
}

// =========================================================================
// 3. ARCHITECTURAL WALLS & TIMBER BRIDGES
// =========================================================================

function buildWallTiles(pal: BiomePalette): {
  wallTop: HTMLCanvasElement;
  wallVert: HTMLCanvasElement;
  wallFront: HTMLCanvasElement;
} {
  const out = hexToU32(pal.outline);
  const wDeep = mixU32(hexToU32(pal.wallDark), out, 0.35);
  const wDark = hexToU32(pal.wallDark);
  const wMid = hexToU32(pal.wallMid);
  const wLight = hexToU32(pal.wallLight);
  const hi = mixU32(wLight, hexToU32("#fff8e8"), 0.22);
  const spec = mixU32(wLight, hexToU32("#ffffff"), 0.42);
  const mossDark = hexToU32(pal.foliageDark);
  const mossMid = hexToU32(pal.foliageMid);

  // Interior / thick parapet capstone (5-step beveled blocks + cracks + mossy joint)
  const top = new PixelBuf(16, 16);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const bx = x & 7;
      const by = y & 7;
      if (by === 7 || bx === 7) top.pset(x, y, wDeep);
      else if (by === 0 && bx > 0 && bx < 7) top.pset(x, y, bx === 1 ? spec : hi);
      else if (bx === 0 && by > 0 && by < 6) top.pset(x, y, hi);
      else if (by === 6 && bx > 1) top.pset(x, y, wDark);
      else top.pset(x, y, hash2i(x >> 3, y >> 3, 61) > 0.5 ? wLight : wMid);
    }
  }
  // Subtle worn stone crack & moss joint
  top.pset(3, 3, wDark);
  top.pset(4, 4, wDark);
  top.pset(7, 7, mossDark);
  top.pset(8, 7, mossMid);

  // Vertical N-S fortified perimeter wall (framed stone parapet + specular rim + embrasure notches)
  const vert = new PixelBuf(16, 16);
  vert.rect(0, 0, 16, 16, wMid);
  vert.rect(0, 0, 1, 16, out);
  vert.rect(15, 0, 1, 16, out);
  // 5-step lit left parapet rim & shaded right parapet bevel
  vert.rect(1, 0, 3, 16, wLight);
  vert.rect(1, 0, 1, 16, spec);
  vert.rect(2, 0, 1, 16, hi);
  vert.rect(12, 0, 3, 16, wDark);
  vert.rect(14, 0, 1, 16, wDeep);
  for (let y = 0; y < 16; y++) {
    if (y === 7 || y === 15) {
      vert.rect(2, y, 12, 1, wDeep);
    } else if (y === 0 || y === 8) {
      vert.rect(3, y, 9, 1, hi);
      vert.pset(3, y, spec);
    }
    if (y >= 3 && y <= 5) {
      vert.pset(13, y, wMid);
      vert.pset(2, y, wMid);
    }
  }
  vert.pset(11, 7, mossDark);
  vert.pset(12, 8, mossMid);

  // 3/4 South-facing stone wall facade (specular parapet rim + 5-step stacked masonry + mossy base!)
  const front = new PixelBuf(16, 16);
  front.rect(0, 0, 16, 1, out);
  front.rect(0, 1, 16, 4, wLight);
  front.rect(0, 1, 16, 1, hi);
  front.rect(1, 1, 5, 1, spec);
  front.rect(9, 1, 5, 1, spec);
  front.rect(7, 1, 1, 4, wDark);
  front.rect(15, 1, 1, 4, wDark);
  front.rect(0, 5, 16, 1, wDeep);
  for (let y = 6; y < 15; y++) {
    const row = Math.floor((y - 6) / 3);
    const offset = (row & 1) * 4;
    for (let x = 0; x < 16; x++) {
      const bx = (x + offset) & 7;
      const by = (y - 6) % 3;
      if (by === 2 || bx === 7) front.pset(x, y, wDeep);
      else if (by === 0 && bx < 6) front.pset(x, y, y < 9 ? wLight : wMid);
      else if (bx === 0 && by === 1) front.pset(x, y, wMid);
      else front.pset(x, y, mixU32(wDark, wMid, y < 12 ? 0.62 : 0.3));
    }
  }
  // Weathered mortar crack & subtle mossy joint near wall base
  front.pset(4, 10, wDeep);
  front.pset(5, 11, wDeep);
  front.pset(11, 13, mossDark);
  front.pset(12, 14, mossMid);
  front.pset(2, 14, mossDark);
  front.rect(0, 15, 16, 1, out);

  return { wallTop: top.toCanvas(), wallVert: vert.toCanvas(), wallFront: front.toCanvas() };
}

function buildBridgeTiles(pal: BiomePalette): { bridgeH: HTMLCanvasElement; bridgeV: HTMLCanvasElement } {
  const wood = hueRamp(5, { hue: 28, sat: 0.56, satDrop: 0.12, lightMin: 0.16, lightMax: 0.68, shift: 18 });
  const out = hexToU32(pal.outline);
  const ironDark = hexToU32("#4d5a6e");
  const nail = hexToU32("#d8e6f5");
  const nailSpec = hexToU32("#ffffff");

  // Horizontal crossing bridge (vertical timber planks with grain + iron-riveted side rails)
  const bh = new PixelBuf(16, 16);
  bh.rect(0, 0, 16, 16, out);
  bh.rect(0, 0, 16, 3, wood[0]);
  bh.rect(0, 1, 16, 1, wood[4]);
  bh.rect(0, 2, 16, 1, wood[1]);
  bh.rect(0, 13, 16, 3, wood[0]);
  bh.rect(0, 14, 16, 1, wood[3]);
  for (let x = 0; x < 16; x += 4) {
    const alt = (x >> 2) & 1;
    const baseShade = alt ? wood[2] : wood[1];
    const grainShade = alt ? wood[3] : wood[2];
    bh.rect(x, 3, 3, 10, baseShade);
    bh.rect(x, 3, 1, 10, wood[3]);
    // Wood grain streak
    bh.rect(x + 1, 5 + alt, 1, 5, grainShade);
    bh.pset(x, 4 + alt * 3, wood[4]);
    bh.rect(x + 3, 3, 1, 10, wood[0]);
    // Dark-backed iron rivets with specular glint
    bh.pset(x + 2, 4, ironDark);
    bh.pset(x + 1, 4, nail);
    bh.pset(x + 1, 3, nailSpec);
    bh.pset(x + 2, 11, ironDark);
    bh.pset(x + 1, 11, nail);
  }
  for (const px of [1, 13]) {
    bh.rect(px, 0, 2, 3, wood[4]);
    bh.rect(px, 0, 2, 1, ironDark);
    bh.pset(px, 0, nail);
    bh.rect(px, 13, 2, 3, wood[3]);
    bh.pset(px, 14, nail);
  }

  // Vertical crossing bridge (horizontal timber planks with grain + iron-riveted rails)
  const bv = new PixelBuf(16, 16);
  bv.rect(0, 0, 16, 16, out);
  bv.rect(0, 0, 3, 16, wood[0]);
  bv.rect(1, 0, 1, 16, wood[4]);
  bv.rect(2, 0, 1, 16, wood[1]);
  bv.rect(13, 0, 3, 16, wood[0]);
  bv.rect(14, 0, 1, 16, wood[3]);
  for (let y = 0; y < 16; y += 4) {
    const alt = (y >> 2) & 1;
    const baseShade = alt ? wood[2] : wood[1];
    const grainShade = alt ? wood[3] : wood[2];
    bv.rect(3, y, 10, 3, baseShade);
    bv.rect(3, y, 10, 1, wood[3]);
    bv.rect(5 + alt, y + 1, 5, 1, grainShade);
    bv.pset(4 + alt * 3, y, wood[4]);
    bv.rect(3, y + 3, 10, 1, wood[0]);
    bv.pset(4, y + 2, ironDark);
    bv.pset(4, y + 1, nail);
    bv.pset(3, y + 1, nailSpec);
    bv.pset(11, y + 2, ironDark);
    bv.pset(11, y + 1, nail);
  }
  for (const py of [1, 13]) {
    bv.rect(0, py, 3, 2, wood[4]);
    bv.rect(0, py, 1, 2, ironDark);
    bv.pset(0, py, nail);
    bv.rect(13, py, 3, 2, wood[3]);
    bv.pset(14, py, nail);
  }

  return { bridgeH: bh.toCanvas(), bridgeV: bv.toCanvas() };
}

// =========================================================================
// 4. CODIXEL BIOME-SPECIFIC TREES, ROCKS & RUIN PILLARS (2 Variants Each)
// =========================================================================

function buildBiomeTree(biome: BiomeId, pal: BiomePalette, variant: number, restored: boolean): HTMLCanvasElement {
  const b = new PixelBuf(36, 44);
  const trunkRamp = hueRampFromHex(pal.trunk, 5, { span: 0.2, shift: 16 });
  const folDeep = mixU32(hexToU32(pal.foliageDark), hexToU32(pal.outline), 0.42);
  const folDark = hexToU32(pal.foliageDark);
  const folMid = hexToU32(pal.foliageMid);
  const folLight = hexToU32(pal.foliageLight);
  const folPeak = mixU32(folLight, hexToU32("#fffbe0"), restored ? 0.36 : 0.18);
  const folRamp = new Uint32Array([folDeep, folDark, folMid, folLight, folPeak]);
  const folShadowRamp = new Uint32Array([folDeep, folDeep, folDark, folMid, folLight]);
  const flower = hexToU32(pal.flower);
  const white = hexToU32("#ffffff");
  const crysRamp = new Uint32Array([
    hexToU32(pal.crystalDark),
    mixU32(hexToU32(pal.crystalDark), hexToU32(pal.crystalLight), 0.5),
    hexToU32(pal.crystalLight),
    white,
  ]);
  const outDark = hexToU32(pal.outline);
  const outLit = mixU32(folDark, outDark, 0.55);
  const seed = 100 + variant * 73 + biome.charCodeAt(0) * 11;

  // Helper to etch crisp vertical bark crevices & root grass tufts on tree trunks
  const addBarkAndRoots = (cx: number, topY: number, botY: number) => {
    for (let y = topY; y <= botY - 2; y += 3) {
      b.pset(cx - 1, y, trunkRamp[0]);
      b.pset(cx + 1, y + 1, trunkRamp[0]);
      if ((y & 1) === 0) b.pset(cx - 2, y + 1, trunkRamp[3]);
    }
    b.pset(cx - 7, 41, folDark);
    b.pset(cx - 6, 40, folMid);
    b.pset(cx - 5, 41, folLight);
    b.pset(cx - 3, 42, folDark);
    b.pset(cx + 4, 41, folDark);
    b.pset(cx + 5, 40, folMid);
    b.pset(cx + 6, 41, folLight);
  };

  if (biome === "quartz") {
    // Tall Crystalline Conifer / Quartz Pine with layered pine boughs, bark grooves & crystal spires
    b.litCapsule(18, 40, 18, 20, 3.2, 1.8, trunkRamp);
    b.litCapsule(18, 39, 13, 41, 1.8, 1.0, trunkRamp);
    b.litCapsule(18, 39, 23, 41, 1.8, 1.0, trunkRamp);
    addBarkAndRoots(18, 28, 40);

    const tiers = variant === 0
      ? [
          { y: 31, rx: 14.0, ry: 5.2, shadow: true },
          { y: 29, rx: 13.0, ry: 5.2, shadow: false },
          { y: 23, rx: 11.2, ry: 5.0, shadow: false },
          { y: 16, rx: 8.4, ry: 4.8, shadow: false },
          { y: 10, rx: 5.4, ry: 4.2, shadow: false },
          { y: 6, rx: 2.9, ry: 3.0, shadow: false },
        ]
      : [
          { y: 30, rx: 13.0, ry: 5.6, shadow: true },
          { y: 28, rx: 12.2, ry: 5.8, shadow: false },
          { y: 21, rx: 10.5, ry: 5.4, shadow: false },
          { y: 13, rx: 7.4, ry: 4.8, shadow: false },
          { y: 7, rx: 4.0, ry: 3.6, shadow: false },
        ];
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i]!;
      drawFoliageCluster(
        b,
        18 + (i % 2 === 0 ? -0.5 : 0.5),
        t.y,
        t.rx,
        t.ry,
        t.shadow ? folShadowRamp : folRamp,
        seed + i * 31
      );
    }
    drawCrystalSpire(b, 12, 34, 8, 26, 2.2, crysRamp, white);
    drawCrystalSpire(b, 24, 30, 29, 22, 2.0, crysRamp, white);
    if (variant === 1) {
      drawCrystalSpire(b, 18, 10, 18, 2, 2.2, crysRamp, white);
    } else if (restored) {
      b.pset(15, 11, white);
      b.pset(21, 18, crysRamp[2]);
    }
  } else if (biome === "amber") {
    // Gnarled Volcanic Ember Tree (creviced bark + ember fissure + multi-layer glowing canopy)
    b.litCapsule(18, 40, 17, 25, 3.8, 2.5, trunkRamp);
    b.litCapsule(17, 27, 10, 19, 2.2, 1.3, trunkRamp);
    b.litCapsule(18, 26, 25, 18, 2.1, 1.3, trunkRamp);
    b.litCapsule(18, 39, 12, 41, 2.0, 1.0, trunkRamp);
    b.litCapsule(18, 39, 24, 41, 2.0, 1.0, trunkRamp);
    addBarkAndRoots(18, 26, 40);
    if (restored) {
      b.line(18, 36, 17, 29, hexToU32(pal.lavaB));
      b.pset(17, 32, hexToU32("#fff08a"));
    }

    // Shadow underside clusters before sunlit flame-foliage lobes
    drawFoliageCluster(b, 18, 20, 10.5, 5.2, folShadowRamp, seed + 5);
    const clumps = variant === 0
      ? [
          [11, 18, 8.2, 6.2],
          [24, 17, 7.8, 6.0],
          [18, 12, 9.2, 6.8],
          [15, 9, 5.5, 4.5],
        ]
      : [
          [12, 20, 7.5, 5.8],
          [24, 19, 7.5, 5.8],
          [18, 14, 9.5, 7.0],
        ];
    for (let i = 0; i < clumps.length; i++) {
      const [cx, cy, rx, ry] = clumps[i]!;
      drawFoliageCluster(b, cx, cy, rx, ry, folRamp, seed + i * 29, restored ? hexToU32("#fff08a") : undefined);
    }
    if (variant === 1) {
      drawCrystalSpire(b, 18, 10, 21, 3, 2.0, crysRamp, white);
    }
  } else if (biome === "ruins") {
    // Ethereal Arcane Crystal-Weeping Tree
    b.litCapsule(18, 40, 18, 22, 3.4, 2.0, trunkRamp);
    b.litCapsule(18, 26, 11, 17, 2.0, 1.2, trunkRamp);
    b.litCapsule(18, 25, 25, 17, 2.0, 1.2, trunkRamp);
    addBarkAndRoots(18, 24, 40);
    b.line(17, 36, 17, 25, crysRamp[2]);
    if (restored) b.pset(17, 29, white);

    drawFoliageCluster(b, 18, 18, 11.8, 5.4, folShadowRamp, seed + 3);
    drawFoliageCluster(b, 18, 14, 12.5, 7.5, folRamp, seed, restored ? flower : undefined);
    drawFoliageCluster(b, 11, 18, 7.0, 5.8, folRamp, seed + 17);
    drawFoliageCluster(b, 25, 18, 7.0, 5.8, folRamp, seed + 41);
    drawFoliageCluster(b, 18, 9, 7.5, 5.0, folRamp, seed + 67);
    for (const sx of [8, 12, 23, 27]) {
      const len = 5 + ((sx + variant * 3) % 4);
      for (let dy = 0; dy < len; dy++) {
        b.pset(sx, 22 + dy, dy === len - 1 && restored ? white : dy > len - 3 ? folLight : folMid);
      }
    }
  } else {
    // Town & Meadow: Classic lush Codixel Broadleaf Oak (bark crevices, root tufts, 3-layer sunlit crown!)
    const lean = variant === 0 ? -0.8 : 0.8;
    b.litCapsule(18, 40, 18 + lean, 23, 4.0, 2.6, trunkRamp);
    b.litCapsule(18, 39, 12, 41, 2.1, 1.1, trunkRamp);
    b.litCapsule(18, 39, 24, 41, 2.1, 1.1, trunkRamp);
    b.litCapsule(18 + lean, 26, 12, 19, 2.2, 1.4, trunkRamp);
    b.litCapsule(18 + lean, 26, 24, 20, 2.2, 1.4, trunkRamp);
    addBarkAndRoots(18, 25, 40);

    // Underside deep canopy shadow layer first
    drawFoliageCluster(b, 18, 22, 11.8, 5.4, folShadowRamp, seed + 11);
    const boughs = variant === 0
      ? [
          [11, 20, 8.2, 6.4],
          [25, 20, 8.0, 6.2],
          [18, 19, 10.2, 7.2],
          [14, 13, 8.4, 6.4],
          [22, 14, 7.8, 6.0],
          [17, 9, 7.4, 5.2],
          [14, 8, 4.4, 3.2],
        ]
      : [
          [12, 22, 7.6, 6.0],
          [24, 21, 7.8, 6.0],
          [18, 17, 10.6, 7.5],
          [15, 11, 7.6, 5.8],
          [21, 10, 7.0, 5.4],
          [18, 6, 5.8, 4.4],
          [15, 7, 3.8, 2.8],
        ];
    for (let i = 0; i < boughs.length; i++) {
      const [cx, cy, rx, ry] = boughs[i]!;
      drawFoliageCluster(b, cx, cy, rx, ry, folRamp, seed + i * 37, restored && i >= 2 ? flower : undefined);
    }
  }

  b.smoothEdge();
  b.applyRimLight(folPeak, 0.28, 0.22);
  b.applySelout(outLit, outDark, 0.34);
  return b.toCanvas();
}

function buildBiomeRock(biome: BiomeId, pal: BiomePalette, variant: number, restored: boolean): HTMLCanvasElement {
  const b = new PixelBuf(24, 22);
  const rockRamp = new Uint32Array([
    mixU32(hexToU32(pal.wallDark), hexToU32(pal.outline), 0.36),
    hexToU32(pal.wallDark),
    hexToU32(pal.wallMid),
    hexToU32(pal.wallLight),
    mixU32(hexToU32(pal.wallLight), hexToU32("#ffffff"), 0.34),
  ]);
  const mossDark = hexToU32(pal.foliageDark);
  const moss = hexToU32(pal.foliageMid);
  const mossHi = hexToU32(pal.foliageLight);
  const white = hexToU32("#ffffff");
  const crysRamp = new Uint32Array([
    hexToU32(pal.crystalDark),
    mixU32(hexToU32(pal.crystalDark), hexToU32(pal.crystalLight), 0.5),
    hexToU32(pal.crystalLight),
    white,
  ]);
  const seed = 307 + variant * 97 + biome.charCodeAt(0) * 13;

  // Sculpted boulder using Codixel height-field surface lighting, crevices & 2-tone moss cap
  const cx = 12;
  const cy = 14;
  const rx = variant === 0 ? 9.2 : 8.4;
  const ry = variant === 0 ? 6.4 : 7.0;

  for (let y = 5; y <= 20; y++) {
    for (let x = 2; x <= 21; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const nyAdj = ny > 0 ? ny * 1.18 : ny;
      const crag = (fbm(x * 0.25, y * 0.25, 2, seed) - 0.5) * 0.32;
      const d = Math.sqrt(nx * nx + nyAdj * nyAdj) + crag;
      if (d > 1.0) continue;

      const h0 = rockHeight(x, y, seed, 0.24);
      const hx = rockHeight(x + 1, y, seed, 0.24);
      const hy = rockHeight(x, y + 1, seed, 0.24);
      const slopeLight = clamp(0.5 + (h0 - hx) * 1.9 + (h0 - hy) * 1.9 - nx * 0.3 - ny * 0.38);
      const val = clamp(slopeLight * 0.72 + h0 * 0.36 - Math.max(0, d - 0.68) * 0.48);
      b.pset(x, y, rockRamp[band(val, rockRamp.length, x, y, 0.16)]);

      // Layered moss cap on Meadow / Quartz / Town boulders
      if ((biome === "meadow" || biome === "quartz" || biome === "town") && ny < -0.2 && h0 > 0.48 && d < 0.88) {
        b.pset(x, y, ny < -0.45 && nx < 0.1 ? mossHi : ny < -0.3 ? moss : mossDark);
      } else if (biome === "amber" && restored && h0 < 0.34 && d < 0.75) {
        b.pset(x, y, hexToU32(pal.lavaB));
      } else if (biome === "ruins" && restored && Math.abs(nx) < 0.15 && ny > -0.2 && ny < 0.45) {
        b.pset(x, y, crysRamp[2]);
      }
    }
  }

  // Faceted crystal cluster emerging from rock with specular crystal tips
  if (variant === 0) {
    drawCrystalSpire(b, 15, 11, 18, 2, 2.5, crysRamp, white);
    drawCrystalSpire(b, 12, 12, 10, 5, 1.9, crysRamp, white);
    b.pset(18, 2, white);
    b.pset(10, 5, white);
  } else {
    drawCrystalSpire(b, 9, 10, 6, 3, 2.1, crysRamp, white);
    b.pset(6, 3, white);
    if (restored) {
      drawCrystalSpire(b, 16, 12, 19, 6, 1.8, crysRamp, white);
      b.pset(19, 6, white);
    }
  }

  b.smoothEdge();
  b.applyRimLight(rockRamp[4], 0.28, 0.25);
  b.applySelout(mixU32(rockRamp[1], hexToU32(pal.outline), 0.45), hexToU32(pal.outline), 0.32);
  return b.toCanvas();
}

function buildBiomePillar(biome: BiomeId, pal: BiomePalette, variant: number, restored: boolean): HTMLCanvasElement {
  // Variant 0: Sculpted Ancient Chroma Guardian Statue (22x36)
  // Variant 1: Weathered Fluted Ruins Column + Moss & Fallen Rubble (22x36)
  const b = new PixelBuf(22, 36);
  const stone = new Uint32Array([
    mixU32(hexToU32(pal.wallDark), hexToU32(pal.outline), 0.36),
    hexToU32(pal.wallDark),
    hexToU32(pal.wallMid),
    hexToU32(pal.wallLight),
    mixU32(hexToU32(pal.wallLight), hexToU32("#ffffff"), 0.36),
  ]);
  const white = hexToU32("#ffffff");
  const crys = new Uint32Array([
    hexToU32(pal.crystalDark),
    mixU32(hexToU32(pal.crystalDark), hexToU32(pal.crystalLight), 0.5),
    hexToU32(pal.crystalLight),
    white,
  ]);
  const mossDark = hexToU32(pal.foliageDark);
  const moss = hexToU32(pal.foliageMid);
  const mossHi = hexToU32(pal.foliageLight);

  // Stepped carved stone plinth base with recessed bevel & specular top rim (y 27..34, x 3..18)
  b.rect(3, 30, 16, 4, stone[1]);
  b.rect(3, 33, 16, 1, stone[0]);
  b.rect(3, 30, 16, 1, stone[3]);
  b.rect(3, 30, 8, 1, stone[4]);
  b.rect(5, 27, 12, 3, stone[2]);
  b.rect(5, 27, 6, 2, stone[3]);
  b.pset(5, 27, stone[4]);
  if (restored) {
    b.rect(7, 31, 8, 1, crys[1]);
    b.pset(10, 31, crys[2]);
  }

  if (variant === 0) {
    // Ancient Hooded Chroma Guardian Statue clasping a glowing faceted relic core!
    for (let y = 17; y <= 27; y++) {
      const hw = 4 + Math.floor((y - 17) * 0.16);
      for (let x = 11 - hw; x <= 10 + hw; x++) {
        const flute = x === 8 || x === 11 || x === 14 ? -1 : x === 7 || x === 10 ? 1 : 0;
        const base = x < 9 ? 3 : x < 12 ? 2 : 1;
        b.pset(x, y, stone[clamp(base + flute, 0, 4)]);
      }
    }
    // Broad sculpted shoulder pauldrons & cloak mantle with crisp top-left highlights (y 11..17)
    b.rect(5, 11, 12, 6, stone[2]);
    b.rect(5, 11, 6, 5, stone[3]);
    b.rect(5, 11, 5, 1, stone[4]);
    b.rect(4, 12, 2, 4, stone[3]);
    b.pset(4, 12, stone[4]);
    b.rect(16, 12, 2, 4, stone[1]);
    b.rect(5, 16, 12, 1, stone[0]); // Cloak hem shadow
    // Clasped hands & luminous Chroma Relic Spire on chest
    if (restored) {
      drawCrystalSpire(b, 11, 20, 11, 13, 2.3, crys, white);
      b.pset(11, 14, white);
      b.pset(9, 17, crys[2]);
      b.pset(13, 17, crys[1]);
    } else {
      b.rect(10, 14, 2, 4, stone[1]);
      b.pset(10, 14, stone[3]);
    }
    // Hooded Sentinel Head & Crown Peak (y 4..11)
    b.rect(8, 5, 6, 6, stone[2]);
    b.rect(8, 5, 3, 5, stone[3]);
    b.rect(9, 4, 4, 2, stone[4]);
    b.rect(9, 8, 4, 2, stone[0]);
    b.pset(10, 9, restored ? crys[3] : stone[1]);
    b.pset(12, 9, restored ? crys[2] : stone[1]);
    if (biome === "meadow" || biome === "quartz") {
      b.rect(4, 29, 4, 2, mossDark);
      b.rect(4, 29, 3, 1, moss);
      b.pset(5, 28, mossHi);
    }
  } else {
    // Shattered Fluted Ruins Column + Carved Capital Groove + Hanging Moss / Crystal Shard + Rubble
    for (let y = 12; y <= 27; y++) {
      for (let x = 7; x <= 14; x++) {
        if (y < 16 && x > 8 + (y - 12) * 2) continue;
        const flute = x === 9 || x === 12 ? -1 : x === 8 || x === 11 ? 1 : 0;
        const baseIdx = x < 10 ? 3 : x < 13 ? 2 : 1;
        b.pset(x, y, stone[clamp(baseIdx + flute, 0, 4)]);
      }
    }
    b.rect(6, 25, 10, 2, stone[3]);
    b.rect(6, 26, 10, 1, stone[1]);
    b.line(9, 18, 13, 22, stone[0]);
    if (restored && (biome === "quartz" || biome === "ruins")) {
      drawCrystalSpire(b, 13, 27, 15, 20, 1.6, crys, white);
      b.pset(15, 20, white);
    } else {
      b.rect(7, 16, 3, 6, mossDark);
      b.rect(7, 16, 2, 4, moss);
      b.pset(8, 16, mossHi);
    }
    // Fallen broken capital rubble on ground right side
    b.litEllipse(17, 30.5, 3, 2.2, stone);
    b.pset(16, 29, stone[4]);
  }

  b.smoothEdge();
  b.applyRimLight(restored && variant === 0 ? crys[2] : stone[4], 0.26, 0.24);
  b.applySelout(mixU32(stone[1], hexToU32(pal.outline), 0.45), hexToU32(pal.outline), 0.34);
  return b.toCanvas();
}

// =========================================================================
// 5. FULL TILESET BUILDER (per Biome, Bleached & Restored)
// =========================================================================

export function buildRichTileSet(biome: BiomeId, pal: BiomePalette, restored: boolean): RichTileSet {
  const grounds = [0, 1, 2, 3].map((v) => buildGroundTile(biome, pal, v, restored));
  const groundDual = buildGroundDualAtlas(biome, pal);
  const roadDual = buildRoadDualAtlas(pal);
  const waterDual = buildWaterDualFrames(pal, restored);
  const lavaDual = buildLavaDualFrames(pal, restored);
  const { wallTop, wallVert, wallFront } = buildWallTiles(pal);
  const { bridgeH, bridgeV } = buildBridgeTiles(pal);
  const trees = [0, 1].map((v) => buildBiomeTree(biome, pal, v, restored));
  const rocks = [0, 1].map((v) => buildBiomeRock(biome, pal, v, restored));
  const pillars = [0, 1].map((v) => buildBiomePillar(biome, pal, v, restored));

  return {
    grounds,
    groundDual,
    roadDual,
    waterDual,
    lavaDual,
    wallTop,
    wallVert,
    wallFront,
    bridgeH,
    bridgeV,
    trees,
    rocks,
    pillars,
    // Legacy compatibility aliases
    ground0: grounds[0],
    ground1: grounds[1],
    ground2: grounds[2],
    road: grounds[0],
    wall: wallFront,
    water0: waterDual[0],
    water1: waterDual[1],
    lava0: lavaDual[0],
    lava1: lavaDual[1],
    bridge: bridgeH,
    tree: trees[0],
    rock: rocks[0],
    pillar: pillars[0],
  };
}

// =========================================================================
// 6. ORIGIN TOWN BUILDINGS (64x58 High-Craft) & CLASS ALTAR (36x40)
// =========================================================================

function buildTownHouse(opts: {
  roofHue: number;
  roofSat: number;
  wallHex: string;
  trimHex: string;
  glowHex: string;
  kind: "elder" | "forge" | "shop";
}): HTMLCanvasElement {
  const b = new PixelBuf(64, 58);
  const roof = hueRamp(5, { hue: opts.roofHue, sat: opts.roofSat, satDrop: 0.14, lightMin: 0.18, lightMax: 0.74, shift: 26 });
  const wall = hueRampFromHex(opts.wallHex, 4, { span: 0.18, shift: 16 });
  const timber = hueRampFromHex(opts.trimHex, 4, { span: 0.18, shift: 16 });
  const stone = hueRamp(4, { hue: 222, sat: 0.18, satDrop: 0.08, lightMin: 0.22, lightMax: 0.78, shift: 16 });
  const glow = hexToU32(opts.glowHex);
  const glowWarm = mixU32(glow, hexToU32("#ffaa33"), 0.25);
  const glowHot = mixU32(glow, hexToU32("#ffffff"), 0.58);
  const out = hexToU32("#120f1c");
  const gold = hexToU32("#ffe066");
  const white = hexToU32("#ffffff");
  const leafDark = hexToU32("#1f5734");
  const leafLit = hexToU32("#52c968");

  // 1. Stone foundation & timber-framed front wall (x=9..54, y=28..54)
  for (let y = 28; y <= 53; y++) {
    for (let x = 9; x <= 54; x++) {
      if (y >= 49) {
        const brick = ((x + ((y & 2) ? 3 : 0)) % 6 === 0) || y === 49;
        const litStone = y === 50 && !brick && x < 34;
        b.pset(x, y, brick ? stone[0] : litStone ? stone[3] : x < 30 ? stone[2] : stone[1]);
      } else {
        const eavesShadow = y < 32 ? -1 : 0;
        const plasterTex = ((x * 3 + y * 5) & 15) === 0 ? -1 : 0;
        const baseIdx = x < 28 ? 3 : x < 44 ? 2 : 1;
        b.pset(x, y, wall[clamp(baseIdx + eavesShadow + plasterTex, 0, 3)]);
      }
    }
  }
  // Half-timber vertical, diagonal brace & cross beams
  for (const bx of [9, 10, 23, 40, 53, 54]) {
    b.rect(bx, 28, 1, 22, bx % 2 === 0 ? timber[1] : timber[2]);
  }
  b.line(11, 33, 15, 29, timber[1]);
  b.line(52, 33, 48, 29, timber[0]);
  b.rect(9, 28, 46, 2, timber[0]);
  b.rect(9, 48, 46, 2, timber[1]);
  b.rect(9, 48, 46, 1, timber[3]);

  // 2. Arched Oak Entrance Door with stone keystone arch & brass hardware (x=26..37, y=36..53)
  b.rect(25, 35, 14, 19, stone[1]);
  b.rect(25, 35, 14, 1, stone[3]);
  b.rect(30, 34, 4, 2, stone[3]); // Keystone
  b.rect(26, 36, 12, 18, timber[0]);
  for (let y = 37; y <= 53; y++) {
    for (let x = 27; x <= 36; x++) {
      if (y === 37 && (x === 27 || x === 36)) continue;
      const plank = (x - 27) % 3 === 0 ? timber[0] : x < 32 ? timber[2] : timber[1];
      b.pset(x, y, plank);
    }
  }
  b.rect(27, 42, 10, 1, stone[2]);
  b.pset(28, 42, white);
  b.rect(27, 49, 10, 1, stone[1]);
  b.rect(34, 45, 2, 2, gold);
  b.pset(34, 45, white);
  // Warm door threshold step
  b.rect(25, 53, 14, 2, stone[2]);
  b.rect(25, 53, 8, 1, stone[3]);

  // 3. Warm Glowing Leaded-Glass Windows + Flowerboxes (left & right)
  for (const wx of [13, 43]) {
    b.rect(wx - 1, 35, 10, 10, timber[0]);
    b.rect(wx, 36, 8, 8, glowWarm);
    b.rect(wx, 36, 6, 5, glow);
    b.rect(wx, 36, 4, 3, glowHot);
    b.pset(wx + 1, 37, white);
    b.pset(wx + 5, 41, glowHot);
    // Crisp leaded diamond/cross mullions & beveled sill
    b.rect(wx + 3, 36, 2, 8, timber[1]);
    b.rect(wx, 39, 8, 2, timber[1]);
    b.pset(wx + 2, 38, timber[0]);
    b.pset(wx + 5, 38, timber[0]);
    b.rect(wx - 2, 44, 12, 2, timber[3]);
    b.rect(wx - 2, 45, 12, 1, timber[0]);
    // Blooming flowerboxes on Elder & Shop windows
    if (opts.kind !== "forge") {
      b.rect(wx - 1, 45, 10, 3, timber[1]);
      b.rect(wx, 45, 8, 1, timber[2]);
      b.rect(wx, 43, 8, 2, leafDark);
      b.pset(wx + 1, 43, leafLit);
      b.pset(wx + 4, 43, leafLit);
      b.pset(wx + 6, 43, leafLit);
      const bloom = opts.kind === "shop" ? hexToU32("#ff78a8") : gold;
      b.pset(wx + 1, 42, bloom);
      b.pset(wx + 4, 42, white);
      b.pset(wx + 6, 42, bloom);
    }
  }

  // 4. Shingled Pitched Gable Roof (y=6..30, x=3..60)
  for (let y = 6; y <= 29; y++) {
    const u = (y - 6) / 23;
    const halfW = Math.round(14 + u * 16);
    const x0 = 32 - halfW;
    const x1 = 31 + halfW;
    const shingleRow = Math.floor((y - 6) / 3);
    for (let x = x0; x <= x1; x++) {
      const sideLight = x < 32 ? 1 : 0;
      const shingleEdge = (y - 6) % 3 === 2;
      const tileSplit = (x + (shingleRow & 1) * 3) % 6 === 0;
      let idx = 2 + sideLight - (u > 0.72 ? 1 : 0);
      if (shingleEdge) idx -= 1;
      else if (tileSplit) idx -= 1;
      if (y <= 8) idx = Math.min(4, idx + 1);
      b.pset(x, y, roof[clamp(idx, 0, 4)]);
    }
  }
  b.rect(17, 5, 30, 3, timber[2]);
  b.rect(17, 5, 30, 1, timber[3]);
  b.rect(3, 28, 58, 2, timber[1]);
  b.rect(3, 28, 58, 1, timber[3]);
  b.rect(4, 30, 56, 1, out); // Crisp eaves underside shadow

  // 5. Building-Specific Iconic Architectural Details!
  if (opts.kind === "forge") {
    // Stone Forge Hearth Chimney with masonry courses, ember flue & rising smoke wisps
    b.rect(10, 2, 9, 18, stone[1]);
    b.rect(10, 2, 4, 17, stone[2]);
    b.rect(10, 7, 9, 1, stone[0]);
    b.rect(10, 12, 9, 1, stone[0]);
    b.rect(9, 2, 11, 3, stone[3]);
    b.rect(11, 3, 7, 1, out);
    b.rect(12, 4, 5, 1, glowHot);
    // Subtle stylized chimney smoke puff pixels rising cleanly from flue
    b.rect(13, 0, 3, 2, hexToU32("#9ba0b2"));
    b.pset(14, 0, hexToU32("#cfd4e2"));
    // Forged steel anvil + glowing hot ingot & ember grate
    b.rect(44, 51, 9, 2, stone[0]);
    b.rect(46, 49, 5, 2, stone[1]);
    b.rect(43, 47, 11, 2, stone[3]);
    b.rect(43, 47, 6, 1, hexToU32("#e6f2ff"));
    b.rect(47, 46, 3, 1, glowHot);
    b.pset(48, 45, white);
    // Stacked firewood beside left wall
    b.rect(12, 50, 7, 4, timber[0]);
    b.pset(13, 51, timber[3]);
    b.pset(15, 51, timber[2]);
    b.pset(17, 51, timber[3]);
    b.pset(14, 53, timber[2]);
    b.pset(16, 53, timber[3]);
    // Hanging glowing forge crest above door
    b.rect(28, 29, 8, 5, roof[3]);
    b.rect(30, 30, 4, 3, glowHot);
    b.pset(31, 31, white);
  } else if (opts.kind === "shop") {
    // Scalloped red-and-cream striped market awning with cast shadow
    for (let x = 11; x <= 52; x++) {
      if (x >= 24 && x <= 39) continue;
      const isRed = ((x >> 2) & 1) === 0;
      const stripe = isRed ? hexToU32("#d93848") : hexToU32("#fff3d9");
      const hiStripe = isRed ? hexToU32("#ff6875") : white;
      b.rect(x, 31, 1, 5, stripe);
      b.pset(x, 31, hiStripe);
      const scallop = (x & 3) === 1 || (x & 3) === 2 ? 1 : 0;
      b.pset(x, 36 + scallop, mixU32(stripe, out, 0.38));
    }
    // Iron-banded supply barrel & potion crate
    b.rect(13, 48, 7, 6, timber[1]);
    b.rect(14, 48, 3, 6, timber[3]);
    b.rect(13, 50, 7, 1, stone[2]);
    b.rect(13, 52, 7, 1, stone[1]);
    b.rect(45, 49, 6, 5, timber[2]);
    b.rect(46, 48, 4, 1, glow); // Potion bottles peeking out of crate
    b.pset(47, 48, white);
    // Hanging glowing emerald potion emblem above door
    b.rect(29, 29, 6, 5, timber[0]);
    b.rect(30, 30, 4, 3, glow);
    b.pset(31, 30, white);
  } else {
    // Elder House: Golden crest spire, dormer skylight, royal twin banners & porch lanterns!
    b.rect(29, 1, 6, 5, gold);
    b.rect(31, 0, 2, 3, hexToU32("#fff8cc"));
    b.pset(31, 0, white);
    b.rect(27, 14, 10, 9, timber[1]);
    b.rect(28, 15, 8, 7, glow);
    b.rect(28, 15, 4, 3, glowHot);
    b.pset(29, 16, white);
    b.rect(31, 15, 2, 7, timber[0]);
    for (const bx of [22, 39]) {
      b.rect(bx, 34, 3, 12, roof[2]);
      b.rect(bx + 1, 35, 1, 9, gold);
      // Warm wall sconce lantern flanking entrance
      b.rect(bx + 1, 31, 2, 3, glowHot);
      b.pset(bx + 1, 31, white);
    }
  }

  b.smoothEdge();
  b.applyRimLight(hexToU32("#fff5dc"), 0.2, 0.28);
  b.applySelout(mixU32(stone[0], out, 0.45), out, 0.25);
  return b.toCanvas();
}

export function buildRichBuildings() {
  const altar = buildPa1LegacyClassAltarSprites();
  return {
    elderHouse: buildTownHouse({
      roofHue: 224,
      roofSat: 0.68,
      wallHex: "#b0a28f",
      trimHex: "#5c4330",
      glowHex: "#ffe066",
      kind: "elder",
    }),
    forgeHouse: buildTownHouse({
      roofHue: 10,
      roofSat: 0.72,
      wallHex: "#767185",
      trimHex: "#3e374a",
      glowHex: "#ff9933",
      kind: "forge",
    }),
    shopHouse: buildTownHouse({
      roofHue: 148,
      roofSat: 0.66,
      wallHex: "#b8a991",
      trimHex: "#61442c",
      glowHex: "#44ee88",
      kind: "shop",
    }),
    classAltar: altar.base,
    classAltarCrystal: altar.crystal,
  };
}

// =========================================================================
// 7. HIGH-CRAFT INTERACTABLES (Waypoints, Chests & Faceted Ore/Crystal Nodes)
// =========================================================================

export function buildRichInteractables() {
  const legacyChests = buildPa1LegacyChestSprites();
  const legacyWaypoints = buildPa1LegacyWaypointSprites();
  const legacyMines = buildPa1LegacyMineAndLoreSprites();
  return {
    waypointOff: legacyWaypoints.waypointOff,
    waypointOn: legacyWaypoints.waypointOn,
    chestLocked: legacyChests.chestLocked,
    chestUnlocked: legacyChests.chestUnlocked,
    chestOpened: legacyChests.chestOpened,
    iron_vein: legacyMines.iron_vein,
    quartz_cluster: legacyMines.quartz_cluster,
    amber_crystal: legacyMines.amber_crystal,
    void_crystal: legacyMines.void_crystal,
  };
}
