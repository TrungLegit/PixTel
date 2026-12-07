/**
 * scripts/production/generate_elemental_arsenal_icons.mjs
 *
 * Procedurally renders 26 high-contrast 24x24 pixel-art icons for ELEMENTAL_ARSENAL_ITEMS
 * (10 chroma_ranger T2-T5 bows/crossbows/T3 gear + 8 elemental class weapons + 8 elemental set gear & rings)
 * using the codixel pixel toolkit, and appends them to src/assets/codixel-icons.{png,json}
 * while preserving all 218 existing frames (0..217) verbatim without shifting any coordinates.
 *
 * Usage:
 *   node scripts/production/generate_elemental_arsenal_icons.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const P = require("../../.agents/skills/codixel/core/pixel.js");

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const ATLAS_PNG = path.join(ROOT, "src/assets/codixel-icons.png");
const ATLAS_JSON = path.join(ROOT, "src/assets/codixel-icons.json");
const CHECK_PNG = path.join(ROOT, "node_modules/.cache/elemental_arsenal_icons_check.png");

const COLS = 8;
const TILE = 24;
const EXPECTED_BASE_COUNT = 218;

const ARSENAL_KEYS = [
  // Ranger T2-T5 Bows, Crossbows & T3 Gear (10)
  "ars_wpn_verdant_thornbow",
  "ars_wpn_tidal_bolter",
  "ars_wpn_stormfeather_bow",
  "ars_wpn_venom_repeater",
  "ars_hlm_crystal_hawkeye",
  "ars_arm_windrunner_jerkin",
  "ars_wpn_magma_siegebow",
  "ars_wpn_void_arbalest",
  "ars_wpn_glacial_starbow",
  "ars_wpn_spectrum_ballista",
  // Multi-Class Elemental Weapons (8)
  "ars_wpn_knight_stormblade",
  "ars_wpn_knight_void_bastion",
  "ars_wpn_mage_tidal_orb",
  "ars_wpn_mage_quake_codex",
  "ars_wpn_rogue_volt_fangs",
  "ars_wpn_rogue_frost_stiletto",
  "ars_wpn_tinker_nature_sprayer",
  "ars_wpn_tinker_magma_mortar",
  // Multi-Element Universal Sets & Rings (8)
  "ars_hlm_tidecaller_circlet",
  "ars_arm_stormscale_coat",
  "ars_rng_cyclone_band",
  "ars_hlm_permafrost_crown",
  "ars_arm_abyssal_carapace",
  "ars_rng_singularity_loop",
  "ars_rng_tectonic_sigil",
  "ars_rng_prismatic_resonator",
];

function countSolid(buf) {
  let n = 0;
  for (let i = 0; i < buf.px.length; i++) if (buf.px[i] >>> 24) n++;
  return n;
}

function buildIcon(drawFn, litOutline, darkOutline) {
  const b = new P.Buf(22, 22);
  drawFn(b);
  const out = P.selout(b, litOutline, darkOutline, { dir: [-1, -1] });
  if (out.w !== TILE || out.h !== TILE) {
    throw new Error(`Expected ${TILE}x${TILE} icon, got ${out.w}x${out.h}`);
  }
  const solid = countSolid(out);
  if (solid < 40) {
    throw new Error(`Icon too sparse: solid=${solid} < 40`);
  }
  return out;
}

function drawPts(b, pts, c) {
  for (const [x, y] of pts) b.pset(x, y, c);
}

function clearRect(b, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (x >= 0 && x < b.w && y >= 0 && y < b.h) b.px[y * b.w + x] = 0;
    }
  }
}

/** Shared bow chassis helper with customizable limbs, string & arrow */
function drawBowBase(b, pal, opts = {}) {
  const { limbDk, limbMd, limbLt, strCol, arrCol, tipCol, accentCol } = pal;
  // Bowstring (diagonal upper-left to lower-right)
  b.line(4, 3, 18, 17, strCol, 1);
  // Curved limbs arching toward upper-right
  b.line(4, 3, 11, 2, limbDk, 2);
  b.line(11, 2, 17, 6, limbDk, 2);
  b.line(17, 6, 19, 11, limbDk, 2);
  b.line(19, 11, 18, 17, limbDk, 2);
  b.line(5, 3, 12, 2, limbMd, 1);
  b.line(12, 2, 17, 7, limbMd, 1);
  b.line(18, 8, 19, 15, limbMd, 1);
  drawPts(b, [[7, 2], [11, 2], [14, 4], [16, 6]], limbLt);
  // Riser grip
  b.rect(14, 5, 17, 8, accentCol);
  if (opts.recurvedTips) {
    drawPts(b, [[3, 2], [3, 3], [18, 18], [19, 18]], accentCol);
  }
  // Nocked elemental arrow pointing upper-right (from string center (10,10) -> (20,1))
  b.line(8, 13, 19, 2, arrCol, 1);
  drawPts(b, [[18, 2], [19, 1], [20, 1], [20, 2], [19, 3]], tipCol);
  drawPts(b, [[7, 13], [8, 14], [9, 14]], accentCol);
}

/** Shared crossbow chassis helper */
function drawCrossbowBase(b, pal, opts = {}) {
  const { stockDk, stockMd, prodMd, prodLt, strCol, boltCol, coreCol } = pal;
  // Stock diagonal from bottom-left (2,19) to front (18,3)
  b.line(2, 19, 17, 4, stockDk, 3);
  b.line(3, 18, 16, 5, stockMd, 1);
  b.rect(2, 17, 5, 20, stockDk);
  // Bow prod wings perpendicular across front
  const span = opts.heavy ? 8 : 6;
  b.line(13 - span, 7, 14, 7, prodMd, 2);
  b.line(14, 7, 14, 8 + span, prodMd, 2);
  b.line(14 - span, 6, 14, 6, prodLt, 1);
  b.line(15, 7, 15, 7 + span, prodLt, 1);
  // String
  b.line(14 - span, 8, 9, 12, strCol, 1);
  b.line(9, 12, 13, 7 + span, strCol, 1);
  // Elemental chamber / magazine
  if (opts.magazine) {
    b.rect(9, 8, 13, 12, coreCol);
    b.pset(10, 9, [245, 255, 250]);
  } else {
    b.rect(11, 9, 13, 11, coreCol);
  }
  // Loaded bolt tip projecting upper-right
  b.line(11, 10, 20, 1, boltCol, 1);
  drawPts(b, [[18, 2], [19, 1], [20, 1], [20, 2]], [250, 255, 255]);
}

const ICON_DRAWERS = {
  // 1. ars_wpn_verdant_thornbow (Shortbow · Nature)
  ars_wpn_verdant_thornbow: () =>
    buildIcon(
      (b) => {
        drawBowBase(b, {
          limbDk: [22, 92, 48],
          limbMd: [46, 176, 88],
          limbLt: [134, 244, 162],
          strCol: [198, 246, 213],
          arrCol: [110, 231, 140],
          tipCol: [220, 255, 226],
          accentCol: [248, 212, 86],
        });
        // Sprouting thorns & emerald leaf buds
        drawPts(b, [[9, 1], [15, 3], [20, 9], [20, 14]], [164, 255, 178]);
        drawPts(b, [[13, 4], [17, 10]], [74, 222, 128]);
      },
      [84, 186, 114],
      [12, 34, 22],
    ),

  // 2. ars_wpn_tidal_bolter (Light Crossbow · Wind)
  ars_wpn_tidal_bolter: () =>
    buildIcon(
      (b) => {
        drawCrossbowBase(
          b,
          {
            stockDk: [26, 74, 102],
            stockMd: [54, 132, 168],
            prodMd: [46, 208, 224],
            prodLt: [164, 252, 246],
            strCol: [212, 255, 252],
            boltCol: [94, 242, 214],
            coreCol: [252, 220, 92],
          },
          { heavy: false, magazine: false },
        );
        // Sea-wind fin wings
        drawPts(b, [[6, 5], [7, 5], [16, 14], [16, 15]], [168, 255, 242]);
      },
      [88, 198, 218],
      [11, 30, 42],
    ),

  // 3. ars_wpn_stormfeather_bow (Recurve · Volt)
  ars_wpn_stormfeather_bow: () =>
    buildIcon(
      (b) => {
        drawBowBase(
          b,
          {
            limbDk: [24, 66, 148],
            limbMd: [56, 146, 242],
            limbLt: [158, 220, 255],
            strCol: [254, 240, 138],
            arrCol: [253, 224, 71],
            tipCol: [255, 252, 210],
            accentCol: [250, 204, 21],
          },
          { recurvedTips: true },
        );
        // Volt feather sparks
        drawPts(b, [[6, 1], [13, 1], [20, 7], [20, 13]], [253, 224, 71]);
      },
      [96, 165, 250],
      [11, 23, 48],
    ),

  // 4. ars_wpn_venom_repeater (Repeating Crossbow · Nature)
  ars_wpn_venom_repeater: () =>
    buildIcon(
      (b) => {
        drawCrossbowBase(
          b,
          {
            stockDk: [34, 76, 44],
            stockMd: [68, 128, 72],
            prodMd: [112, 196, 42],
            prodLt: [196, 248, 122],
            strCol: [217, 249, 157],
            boltCol: [163, 230, 53],
            coreCol: [132, 204, 22],
          },
          { heavy: false, magazine: true },
        );
        // Twin venom bolts & toxic vial glow
        b.line(9, 9, 17, 1, [190, 242, 100], 1);
        drawPts(b, [[10, 10], [11, 10], [12, 9]], [236, 252, 203]);
      },
      [126, 198, 66],
      [14, 32, 20],
    ),

  // 5. ars_hlm_crystal_hawkeye (Ranger T3 Helmet · Ice)
  ars_hlm_crystal_hawkeye: () =>
    buildIcon(
      (b) => {
        const dk = [24, 76, 132];
        const md = [46, 138, 208];
        const lt = [132, 224, 255];
        const vis = [103, 232, 249];
        const gold = [252, 218, 92];
        // Hooded falcon helm crown
        b.poly([[4, 17], [4, 9], [8, 4], [14, 4], [18, 9], [18, 17], [14, 19], [8, 19]], dk);
        b.poly([[5, 15], [6, 8], [9, 5], [13, 5], [16, 8], [16, 15]], md);
        // Swept crystal crest fin
        b.poly([[10, 2], [13, 2], [12, 7], [9, 7]], lt);
        // Glowing hawkeye targeting visor lens across eyes
        b.rect(6, 10, 16, 13, vis);
        drawPts(b, [[7, 11], [8, 11], [13, 11], [14, 11]], [240, 253, 255]);
        // Golden brow trim & monocle reticle
        b.line(6, 9, 16, 9, gold, 1);
        b.rect(13, 9, 17, 14, gold);
        b.rect(14, 10, 16, 13, [224, 252, 255]);
      },
      [94, 212, 248],
      [11, 29, 48],
    ),

  // 6. ars_arm_windrunner_jerkin (Ranger T3 Armor · Wind)
  ars_arm_windrunner_jerkin: () =>
    buildIcon(
      (b) => {
        const dk = [18, 88, 92];
        const md = [36, 156, 152];
        const lt = [110, 242, 216];
        const lth = [96, 68, 46];
        const gold = [250, 216, 96];
        // Winged shoulder pauldrons
        b.poly([[2, 7], [7, 4], [8, 9], [3, 11]], lt);
        b.poly([[20, 7], [15, 4], [14, 9], [19, 11]], lt);
        // Fitted ranger torso jerkin
        b.poly([[6, 6], [16, 6], [17, 18], [14, 20], [8, 20], [5, 18]], dk);
        b.rect(7, 7, 15, 18, md);
        // Diagonal quiver strap & wind emblem
        b.line(6, 7, 15, 16, lth, 2);
        b.rect(9, 10, 13, 13, gold);
        b.pset(11, 11, [232, 255, 248]);
        // Waist belt
        b.rect(6, 15, 16, 17, lth);
        b.rect(10, 15, 12, 17, gold);
      },
      [94, 224, 200],
      [10, 33, 36],
    ),

  // 7. ars_wpn_magma_siegebow (Longbow · Fire)
  ars_wpn_magma_siegebow: () =>
    buildIcon(
      (b) => {
        drawBowBase(
          b,
          {
            limbDk: [88, 20, 18],
            limbMd: [198, 52, 28],
            limbLt: [252, 146, 64],
            strCol: [254, 215, 170],
            arrCol: [251, 146, 60],
            tipCol: [254, 249, 195],
            accentCol: [250, 204, 21],
          },
          { recurvedTips: true },
        );
        // Heavy siege obsidian horns & magma cracks
        drawPts(b, [[2, 2], [4, 1], [19, 19], [20, 17]], [251, 113, 133]);
        drawPts(b, [[10, 3], [15, 5], [18, 10], [18, 14]], [254, 240, 138]);
      },
      [238, 108, 68],
      [38, 9, 9],
    ),

  // 8. ars_wpn_void_arbalest (Heavy Crossbow · Void)
  ars_wpn_void_arbalest: () =>
    buildIcon(
      (b) => {
        drawCrossbowBase(
          b,
          {
            stockDk: [46, 16, 78],
            stockMd: [98, 38, 156],
            prodMd: [168, 85, 247],
            prodLt: [233, 213, 255],
            strCol: [245, 208, 254],
            boltCol: [216, 180, 254],
            coreCol: [240, 171, 252],
          },
          { heavy: true, magazine: true },
        );
        // Gravity singularity orb at nose
        b.rect(12, 6, 16, 10, [192, 132, 252]);
        b.pset(14, 8, [255, 255, 255]);
      },
      [176, 112, 244],
      [24, 6, 38],
    ),

  // 9. ars_wpn_glacial_starbow (Elemental Bow · Ice)
  ars_wpn_glacial_starbow: () =>
    buildIcon(
      (b) => {
        drawBowBase(
          b,
          {
            limbDk: [14, 92, 168],
            limbMd: [56, 189, 248],
            limbLt: [186, 244, 255],
            strCol: [224, 242, 254],
            arrCol: [103, 232, 249],
            tipCol: [255, 255, 255],
            accentCol: [254, 240, 138],
          },
          { recurvedTips: true },
        );
        // Radiant glacial star facets along outer arc
        drawPts(b, [[8, 0], [13, 1], [18, 4], [20, 9], [20, 14]], [224, 252, 255]);
        drawPts(b, [[15, 6], [16, 5]], [254, 240, 138]);
      },
      [103, 224, 250],
      [8, 26, 46],
    ),

  // 10. ars_wpn_spectrum_ballista (Precision Crossbow · Prism)
  ars_wpn_spectrum_ballista: () =>
    buildIcon(
      (b) => {
        drawCrossbowBase(
          b,
          {
            stockDk: [76, 29, 149],
            stockMd: [139, 92, 246],
            prodMd: [244, 114, 182],
            prodLt: [103, 232, 249],
            strCol: [254, 240, 138],
            boltCol: [253, 224, 71],
            coreCol: [56, 232, 255],
          },
          { heavy: true, magazine: true },
        );
        // Prism scope & rainbow wing tips
        drawPts(b, [[5, 6], [6, 5], [15, 16], [16, 15]], [250, 204, 21]);
        drawPts(b, [[8, 12], [9, 11], [10, 10]], [244, 114, 182]);
      },
      [216, 132, 248],
      [20, 8, 38],
    ),

  // 11. ars_wpn_knight_stormblade (Sword · Volt)
  ars_wpn_knight_stormblade: () =>
    buildIcon(
      (b) => {
        const grip = [30, 58, 138];
        const gold = [250, 204, 21];
        const bldDk = [29, 78, 216];
        const bldMd = [56, 189, 248];
        const bldHi = [224, 242, 254];
        b.rect(2, 17, 5, 20, gold);
        b.line(3, 18, 7, 14, grip, 2);
        b.line(4, 11, 10, 17, gold, 2);
        b.poly([[6, 13], [17, 2], [20, 1], [19, 4], [8, 15]], bldDk);
        b.line(7, 13, 18, 2, bldMd, 2);
        b.line(7, 12, 19, 1, bldHi, 1);
        // Zig-zag lightning rune along blade
        drawPts(b, [[10, 10], [11, 8], [13, 8], [14, 6], [16, 6]], gold);
      },
      [96, 185, 250],
      [11, 23, 46],
    ),

  // 12. ars_wpn_knight_void_bastion (Greatsword · Void)
  ars_wpn_knight_void_bastion: () =>
    buildIcon(
      (b) => {
        const grip = [59, 7, 100];
        const rim = [233, 213, 255];
        const vdDk = [76, 29, 149];
        const vdMd = [147, 51, 234];
        const vdLt = [216, 180, 254];
        b.rect(1, 18, 4, 21, vdLt);
        b.line(3, 18, 6, 15, grip, 2);
        // Bastion shield-like crossguard
        b.poly([[3, 11], [7, 11], [10, 14], [10, 18], [6, 15]], vdMd);
        b.pset(7, 14, [255, 255, 255]);
        // Broad heavy void blade
        b.poly([[6, 12], [16, 2], [20, 1], [19, 5], [9, 15]], vdDk);
        b.poly([[7, 12], [16, 3], [18, 3], [9, 13]], vdMd);
        b.line(7, 11, 18, 1, vdLt, 1);
        drawPts(b, [[11, 9], [13, 7], [15, 5], [19, 1]], rim);
      },
      [168, 102, 244],
      [21, 7, 36],
    ),

  // 13. ars_wpn_mage_tidal_orb (Staff · Wind)
  ars_wpn_mage_tidal_orb: () =>
    buildIcon(
      (b) => {
        const shaftDk = [15, 118, 110];
        const shaftLt = [45, 212, 191];
        const orbMd = [56, 232, 255];
        const orbHi = [224, 255, 252];
        const gold = [253, 224, 71];
        b.line(2, 19, 13, 8, shaftDk, 2);
        b.line(2, 18, 12, 8, shaftLt, 1);
        // Crescent wave cradle
        b.poly([[10, 6], [13, 2], [19, 2], [19, 8], [15, 11]], shaftLt);
        // Levitating tidal orb
        b.rect(13, 3, 18, 8, orbMd);
        drawPts(b, [[14, 4], [15, 4], [14, 5]], orbHi);
        drawPts(b, [[11, 7], [14, 10], [8, 13]], gold);
      },
      [78, 216, 206],
      [8, 34, 33],
    ),

  // 14. ars_wpn_mage_quake_codex (Tome · Quake)
  ars_wpn_mage_quake_codex: () =>
    buildIcon(
      (b) => {
        const covDk = [120, 53, 15];
        const covMd = [180, 83, 9];
        const gold = [251, 191, 36];
        const page = [254, 243, 199];
        const rune = [251, 146, 60];
        // Thick stone-bound spellbook
        b.poly([[4, 5], [15, 3], [18, 15], [7, 18]], covDk);
        b.poly([[5, 6], [14, 4], [16, 14], [7, 16]], covMd);
        // Pages edge along bottom/right
        b.line(7, 17, 17, 15, page, 2);
        b.line(15, 4, 18, 15, page, 1);
        // Golden corner clasps & glowing tectonic emblem
        drawPts(b, [[5, 5], [14, 3], [7, 16], [16, 14]], gold);
        b.poly([[10, 7], [13, 9], [11, 13], [8, 11]], gold);
        drawPts(b, [[10, 9], [11, 10], [10, 11]], rune);
        b.pset(10, 9, [255, 255, 255]);
      },
      [218, 142, 48],
      [36, 17, 6],
    ),

  // 15. ars_wpn_rogue_volt_fangs (Twin Daggers · Volt)
  ars_wpn_rogue_volt_fangs: () =>
    buildIcon(
      (b) => {
        const grip = [30, 41, 59];
        const blu = [37, 99, 235];
        const cya = [56, 189, 248];
        const yel = [253, 224, 71];
        const hi = [240, 249, 255];
        // Upper-left lightning fang
        b.line(2, 13, 5, 10, grip, 2);
        b.line(4, 9, 7, 12, yel, 1);
        b.poly([[5, 9], [14, 2], [16, 2], [8, 11]], blu);
        b.line(6, 8, 15, 2, cya, 1);
        drawPts(b, [[12, 3], [14, 2], [15, 2]], hi);
        // Lower-right twin lightning fang
        b.line(8, 19, 11, 16, grip, 2);
        b.line(10, 15, 13, 18, yel, 1);
        b.poly([[11, 15], [19, 7], [20, 9], [13, 17]], blu);
        b.line(12, 14, 19, 8, cya, 1);
        drawPts(b, [[17, 9], [19, 8], [20, 8]], hi);
      },
      [96, 182, 248],
      [10, 20, 46],
    ),

  // 16. ars_wpn_rogue_frost_stiletto (Twin Stilettos · Ice)
  ars_wpn_rogue_frost_stiletto: () =>
    buildIcon(
      (b) => {
        const grip = [15, 42, 74];
        const iceDk = [2, 132, 199];
        const iceLt = [103, 232, 249];
        const hi = [240, 253, 255];
        // Main needle frost stiletto
        b.rect(2, 17, 5, 20, iceLt);
        b.line(3, 18, 7, 14, grip, 2);
        b.line(5, 11, 10, 16, iceLt, 2);
        b.poly([[7, 13], [18, 2], [20, 1], [9, 14]], iceDk);
        b.line(7, 12, 20, 1, hi, 1);
        // Secondary crossed ice shard dagger
        b.line(4, 8, 15, 16, iceDk, 2);
        b.line(4, 7, 14, 15, iceLt, 1);
        drawPts(b, [[4, 7], [5, 8], [13, 5], [16, 3]], hi);
      },
      [103, 218, 246],
      [8, 27, 46],
    ),

  // 17. ars_wpn_tinker_nature_sprayer (Bio Sprayer Gun · Nature)
  ars_wpn_tinker_nature_sprayer: () =>
    buildIcon(
      (b) => {
        const gunDk = [30, 64, 42];
        const gunMd = [52, 112, 72];
        const bio = [74, 222, 128];
        const bioHi = [217, 249, 157];
        const brs = [234, 179, 8];
        // Grip & receiver
        b.poly([[3, 18], [6, 12], [9, 13], [6, 19]], gunDk);
        b.poly([[4, 12], [15, 6], [17, 10], [6, 15]], gunMd);
        // Pressurized glowing spore canister tank under barrel
        b.rect(8, 11, 14, 15, bio);
        drawPts(b, [[9, 12], [10, 12], [11, 12]], bioHi);
        // Wide flared brass sprayer nozzle
        b.poly([[15, 5], [19, 3], [20, 8], [16, 9]], brs);
        drawPts(b, [[18, 5], [19, 6], [20, 5]], bioHi);
      },
      [92, 198, 122],
      [10, 31, 18],
    ),

  // 18. ars_wpn_tinker_magma_mortar (Magma Mortar · Fire)
  ars_wpn_tinker_magma_mortar: () =>
    buildIcon(
      (b) => {
        const irnDk = [68, 32, 22];
        const irnMd = [124, 58, 36];
        const mag = [251, 146, 60];
        const magHi = [254, 240, 138];
        // Heavy stock
        b.rect(2, 15, 6, 19, irnDk);
        // Thick mortar cannon barrel
        b.poly([[4, 14], [14, 4], [19, 9], [9, 18]], irnDk);
        b.poly([[5, 13], [14, 5], [17, 8], [8, 16]], irnMd);
        // Glowing molten chamber & muzzle bore
        b.rect(9, 10, 13, 13, mag);
        b.pset(10, 11, magHi);
        b.line(14, 4, 19, 9, mag, 2);
        drawPts(b, [[16, 5], [17, 6], [18, 7]], magHi);
      },
      [234, 118, 54],
      [36, 13, 6],
    ),

  // 19. ars_hlm_tidecaller_circlet (Set Tempest Tide Helmet · Wind)
  ars_hlm_tidecaller_circlet: () =>
    buildIcon(
      (b) => {
        const seaDk = [14, 116, 144];
        const seaLt = [56, 232, 255];
        const prl = [240, 253, 255];
        const gold = [253, 224, 71];
        // Circlet band
        b.rect(3, 12, 19, 16, seaDk);
        b.rect(4, 13, 18, 15, seaLt);
        // Winged coral crests left, center & right
        b.poly([[3, 12], [2, 6], [6, 9], [6, 13]], seaLt);
        b.poly([[19, 12], [20, 6], [16, 9], [16, 13]], seaLt);
        b.poly([[9, 12], [11, 4], [13, 12]], gold);
        // Center tidal pearl gem
        b.rect(10, 10, 13, 14, prl);
        drawPts(b, [[4, 8], [18, 8], [11, 6]], prl);
      },
      [88, 222, 246],
      [8, 32, 41],
    ),

  // 20. ars_arm_stormscale_coat (Set Tempest Tide Armor · Volt)
  ars_arm_stormscale_coat: () =>
    buildIcon(
      (b) => {
        const dk = [23, 54, 142];
        const md = [37, 99, 235];
        const cya = [56, 232, 255];
        const yel = [253, 224, 71];
        // Electric scale pauldrons
        b.poly([[2, 6], [7, 4], [8, 9], [2, 10]], cya);
        b.poly([[20, 6], [15, 4], [14, 9], [20, 10]], cya);
        // Stormscale coat torso
        b.poly([[6, 6], [16, 6], [18, 19], [4, 19]], dk);
        b.rect(7, 7, 15, 18, md);
        // Scale chevrons & volt lightning core
        drawPts(b, [[8, 9], [14, 9], [8, 12], [14, 12], [8, 15], [14, 15]], cya);
        b.poly([[11, 7], [13, 10], [11, 11], [12, 15], [9, 11], [11, 10]], yel);
      },
      [82, 178, 250],
      [9, 24, 48],
    ),

  // 21. ars_rng_cyclone_band (Set Tempest Tide Ring · Wind/Volt)
  ars_rng_cyclone_band: () =>
    buildIcon(
      (b) => {
        const bndDk = [3, 105, 161];
        const bndLt = [34, 211, 238];
        const yel = [253, 224, 71];
        const hi = [236, 254, 255];
        // Outer ring torus
        b.poly([[7, 4], [15, 4], [18, 8], [18, 15], [15, 18], [7, 18], [4, 15], [4, 8]], bndDk);
        b.poly([[8, 5], [14, 5], [17, 9], [17, 14], [14, 17], [8, 17], [5, 14], [5, 9]], bndLt);
        // Hollow center
        clearRect(b, 9, 10, 13, 13);
        // Crown vortex gem + electric sparks
        b.poly([[9, 2], [13, 2], [14, 6], [8, 6]], yel);
        drawPts(b, [[10, 3], [11, 3], [5, 10], [16, 10]], hi);
      },
      [78, 218, 244],
      [9, 25, 46],
    ),

  // 22. ars_hlm_permafrost_crown (Set Frost Void Helmet · Ice)
  ars_hlm_permafrost_crown: () =>
    buildIcon(
      (b) => {
        const dk = [30, 58, 138];
        const md = [56, 189, 248];
        const hi = [224, 242, 254];
        const vd = [168, 85, 247];
        // Crown base
        b.rect(3, 13, 19, 17, dk);
        b.rect(4, 14, 18, 16, md);
        // 5 sharp permafrost ice spires
        b.poly([[3, 13], [4, 6], [6, 13]], md);
        b.poly([[6, 13], [8, 4], [10, 13]], hi);
        b.poly([[9, 13], [11, 2], [13, 13]], hi);
        b.poly([[12, 13], [14, 4], [16, 13]], hi);
        b.poly([[16, 13], [18, 6], [19, 13]], md);
        // Void jewel in center brow
        b.rect(10, 11, 13, 15, vd);
        b.pset(11, 12, [255, 255, 255]);
      },
      [125, 218, 252],
      [10, 20, 46],
    ),

  // 23. ars_arm_abyssal_carapace (Set Frost Void Armor · Void)
  ars_arm_abyssal_carapace: () =>
    buildIcon(
      (b) => {
        const dk = [59, 7, 100];
        const md = [109, 40, 217];
        const lt = [196, 181, 253];
        const ice = [103, 232, 249];
        // Spiked abyssal pauldrons
        b.poly([[1, 6], [6, 3], [8, 9], [2, 11]], md);
        b.poly([[21, 6], [16, 3], [14, 9], [20, 11]], md);
        drawPts(b, [[2, 6], [5, 4], [20, 6], [17, 4]], lt);
        // Heavy carapace breastplate
        b.poly([[5, 6], [17, 6], [16, 19], [11, 20], [6, 19]], dk);
        b.poly([[7, 7], [15, 7], [14, 18], [8, 18]], md);
        // Frost-void singularity core on chest
        b.rect(9, 9, 13, 13, ice);
        b.pset(11, 11, [255, 255, 255]);
        drawPts(b, [[8, 15], [14, 15], [9, 17], [13, 17]], lt);
      },
      [168, 118, 248],
      [20, 7, 38],
    ),

  // 24. ars_rng_singularity_loop (Set Frost Void Ring · Void/Ice)
  ars_rng_singularity_loop: () =>
    buildIcon(
      (b) => {
        const vdDk = [76, 29, 149];
        const vdLt = [192, 132, 252];
        const ice = [103, 232, 249];
        const hi = [255, 255, 255];
        b.poly([[7, 5], [15, 5], [18, 8], [18, 15], [15, 18], [7, 18], [4, 15], [4, 8]], vdDk);
        b.poly([[8, 6], [14, 6], [17, 9], [17, 14], [14, 17], [8, 17], [5, 14], [5, 9]], vdLt);
        clearRect(b, 9, 10, 13, 13);
        // Floating cryo-singularity crown crystal
        b.poly([[8, 2], [14, 2], [15, 6], [7, 6]], ice);
        b.rect(10, 3, 12, 5, vdDk);
        drawPts(b, [[9, 3], [13, 3], [6, 11], [16, 11]], hi);
      },
      [186, 132, 252],
      [20, 8, 41],
    ),

  // 25. ars_rng_tectonic_sigil (Signet Ring · Quake)
  ars_rng_tectonic_sigil: () =>
    buildIcon(
      (b) => {
        const brn = [124, 45, 18];
        const org = [234, 88, 12];
        const gold = [251, 191, 36];
        const hi = [254, 243, 199];
        b.poly([[7, 6], [15, 6], [18, 9], [18, 16], [15, 18], [7, 18], [4, 16], [4, 9]], brn);
        b.poly([[8, 7], [14, 7], [17, 10], [17, 15], [14, 17], [8, 17], [5, 15], [5, 10]], org);
        clearRect(b, 9, 11, 13, 13);
        // Heavy hexagonal quake signet crest
        b.poly([[7, 2], [15, 2], [16, 7], [6, 7]], gold);
        b.rect(9, 3, 13, 6, brn);
        drawPts(b, [[10, 4], [11, 4], [12, 4], [8, 3]], hi);
      },
      [238, 146, 60],
      [34, 14, 6],
    ),

  // 26. ars_rng_prismatic_resonator (Chroma Signet Ring · Chroma)
  ars_rng_prismatic_resonator: () =>
    buildIcon(
      (b) => {
        const magDk = [157, 23, 77];
        const magLt = [244, 114, 182];
        const cya = [94, 242, 255];
        const yel = [253, 224, 71];
        const grn = [74, 222, 128];
        b.poly([[7, 5], [15, 5], [18, 8], [18, 15], [15, 18], [7, 18], [4, 15], [4, 8]], magDk);
        b.poly([[8, 6], [14, 6], [17, 9], [17, 14], [14, 17], [8, 17], [5, 14], [5, 9]], magLt);
        clearRect(b, 9, 10, 13, 13);
        // Multi-colored Iris prism facets around bezel
        b.poly([[8, 1], [14, 1], [15, 6], [7, 6]], cya);
        drawPts(b, [[9, 2], [10, 2]], yel);
        drawPts(b, [[12, 3], [13, 3]], grn);
        drawPts(b, [[5, 11], [16, 11]], yel);
        b.pset(11, 3, [255, 255, 255]);
      },
      [244, 132, 198],
      [36, 8, 24],
    ),
};

function main() {
  const existingJson = JSON.parse(fs.readFileSync(ATLAS_JSON, "utf8"));
  const existingAtlas = P.load(ATLAS_PNG);

  const arsSet = new Set(ARSENAL_KEYS);
  const baseEntries = Object.entries(existingJson.frames).filter(([k]) => !arsSet.has(k));

  if (baseEntries.length !== EXPECTED_BASE_COUNT) {
    throw new Error(
      `Expected exactly ${EXPECTED_BASE_COUNT} existing base frames before appending 26 arsenal icons, got ${baseEntries.length}`,
    );
  }

  const baseFrames = baseEntries.map(([key, rect], idx) => {
    const ex = (idx % COLS) * TILE;
    const ey = Math.floor(idx / COLS) * TILE;
    if (rect.x !== ex || rect.y !== ey || rect.w !== TILE || rect.h !== TILE) {
      throw new Error(
        `Existing frame #${idx} "${key}" has unexpected rect ${JSON.stringify(rect)} (expected x=${ex}, y=${ey}, w=${TILE}, h=${TILE})`,
      );
    }
    return { key, buf: P.crop(existingAtlas, rect.x, rect.y, TILE, TILE) };
  });

  const newFrames = ARSENAL_KEYS.map((key) => {
    const draw = ICON_DRAWERS[key];
    if (!draw) throw new Error(`Missing icon drawer for ${key}`);
    return { key, buf: draw() };
  });

  const allEntries = [...baseFrames, ...newFrames];
  const packed = P.pack(
    allEntries.map((e) => e.buf),
    { cols: COLS, pad: 0 },
  );

  let mismatchPixels = 0;
  for (let idx = 0; idx < EXPECTED_BASE_COUNT; idx++) {
    const { buf } = baseFrames[idx];
    const x0 = (idx % COLS) * TILE;
    const y0 = Math.floor(idx / COLS) * TILE;
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        if (packed.px[(y0 + y) * packed.w + (x0 + x)] !== buf.px[y * TILE + x]) {
          mismatchPixels++;
        }
      }
    }
  }
  if (mismatchPixels > 0) {
    throw new Error(`Base frame pixel mismatch detected: ${mismatchPixels} pixels changed!`);
  }

  const framesOut = {};
  allEntries.forEach(({ key }, idx) => {
    framesOut[key] = {
      x: (idx % COLS) * TILE,
      y: Math.floor(idx / COLS) * TILE,
      w: TILE,
      h: TILE,
    };
  });

  const outJson = {
    tileSize: existingJson.tileSize ?? TILE,
    frames: framesOut,
  };

  P.save(packed, ATLAS_PNG);
  fs.writeFileSync(ATLAS_JSON, JSON.stringify(outJson, null, 2) + "\n", "utf8");

  fs.mkdirSync(path.dirname(CHECK_PNG), { recursive: true });
  const sheet = P.sheet(
    newFrames.map((f) => ({
      buf: f.buf,
      label: f.key.replace(/^ars_/, ""),
    })),
    { cols: 6, scale: 5, gap: 10, labelScale: 1 },
  );
  P.save(sheet, CHECK_PNG);

  console.log(
    `[codixel-icons] Base frames preserved verbatim: ${baseFrames.length} (0 mismatches). Appended ${newFrames.length} icons -> total ${allEntries.length} frames (${packed.w}x${packed.h}).`,
  );
  console.log(`[codixel-icons] Visual sheet saved to ${CHECK_PNG}`);
}

main();
