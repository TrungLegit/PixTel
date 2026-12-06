/**
 * scripts/production/generate_expansion_weapon_icons.mjs
 *
 * Procedurally renders 16 high-contrast 24x24 pixel-art weapon icons for EXPANSION_WEAPONS
 * (4 tiers x 4 non-Ranger classes) using the codixel pixel toolkit, and appends them to
 * src/assets/codixel-icons.png + src/assets/codixel-icons.json while preserving all 202
 * existing frames (0..201) verbatim without shifting any coordinates.
 *
 * Usage:
 *   node scripts/production/generate_expansion_weapon_icons.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const P = require("../../.agents/skills/codixel/core/pixel.js");

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const ATLAS_PNG = path.join(ROOT, "src/assets/codixel-icons.png");
const ATLAS_JSON = path.join(ROOT, "src/assets/codixel-icons.json");
const CHECK_PNG = path.join(ROOT, "node_modules/.cache/expansion_weapons_icons_check.png");

const COLS = 8;
const TILE = 24;
const EXPECTED_BASE_COUNT = 202;

const EXPANSION_WEAPON_KEYS = [
  // prism_knight (T2..T5)
  "exp_wpn_glacier_halberd",
  "exp_wpn_crimson_claymore",
  "exp_wpn_aegis_waraxe",
  "exp_wpn_solaris_lance",
  // chroma_mage (T2..T5)
  "exp_wpn_prismatic_scepter",
  "exp_wpn_frostweaver_rod",
  "exp_wpn_verdant_tome_staff",
  "exp_wpn_astral_monolith_staff",
  // bit_rogue (T2..T5)
  "exp_wpn_neon_kukri",
  "exp_wpn_frostfang_edge",
  "exp_wpn_amber_mantis_claws",
  "exp_wpn_eclipse_twinblade",
  // pixel_tinker (T2..T5)
  "exp_wpn_cryo_scattergun",
  "exp_wpn_amber_railcarbine",
  "exp_wpn_voltaic_arc_cannon",
  "exp_wpn_orbital_pulse_launcher",
];

function countSolid(buf) {
  let n = 0;
  for (let i = 0; i < buf.px.length; i++) if (buf.px[i] >>> 24) n++;
  return n;
}

/**
 * Draw on a 22x22 working buffer and finish with P.selout -> 24x24 buffer.
 */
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

// ---------------------------------------------------------------------------
// 16 bespoke 24x24 weapon icon renderers
// ---------------------------------------------------------------------------

const ICON_DRAWERS = {
  // ===== PRISM KNIGHT =====
  exp_wpn_glacier_halberd: () =>
    buildIcon(
      (b) => {
        const shaftDk = [46, 58, 82];
        const shaftLt = [96, 118, 150];
        const grip = [208, 232, 248];
        const iceDk = [28, 72, 138];
        const iceMd = [62, 188, 244];
        const iceLt = [152, 238, 255];
        const iceHi = [236, 254, 255];

        // Long clean diagonal steel shaft
        b.line(2, 20, 16, 6, shaftDk, 1);
        b.line(2, 19, 15, 6, shaftLt, 1);
        // Pommel & grip rings
        b.rect(1, 18, 4, 21, iceMd);
        b.pset(2, 19, iceHi);
        drawPts(b, [[5, 16], [6, 17], [9, 12], [10, 13]], grip);

        // Tall ice spear point projecting past head
        b.line(15, 6, 20, 1, iceDk, 1);
        b.line(15, 5, 19, 1, iceMd, 1);
        drawPts(b, [[17, 3], [18, 2], [19, 1], [20, 1]], iceHi);

        // Fierce sweeping crescent axe blade with distinct top/bottom horns
        b.poly(
          [
            [8, 2],
            [11, 3],
            [14, 6],
            [12, 9],
            [11, 12],
            [9, 10],
            [7, 6],
          ],
          iceDk,
        );
        b.poly(
          [
            [8, 2],
            [10, 3],
            [13, 6],
            [11, 9],
            [10, 11],
            [8, 6],
          ],
          iceMd,
        );
        // Razor ice crescent cutting edge
        drawPts(b, [[8, 2], [7, 4], [7, 6], [8, 8], [9, 10], [11, 12]], iceLt);
        drawPts(b, [[8, 2], [7, 4], [7, 5], [7, 6]], iceHi);
        // Socket collar & small rear fluke spike
        b.rect(13, 5, 16, 8, shaftLt);
        drawPts(b, [[16, 7], [17, 8], [18, 8]], iceLt);
      },
      [96, 148, 196],
      [20, 26, 46],
    ),

  exp_wpn_crimson_claymore: () =>
    buildIcon(
      (b) => {
        const hilt = [64, 40, 48];
        const goldDk = [166, 108, 32];
        const goldLt = [248, 198, 76];
        const bldDk = [104, 20, 38];
        const bldMd = [208, 38, 66];
        const bldLt = [250, 96, 116];
        const edgeHi = [255, 226, 232];

        // Pommel & two-hand grip
        b.rect(1, 18, 4, 21, goldDk);
        b.pset(2, 19, bldLt);
        b.line(3, 18, 6, 15, hilt, 2);

        // Swept winged gold crossguard
        b.line(3, 12, 9, 18, goldDk, 2);
        b.line(3, 11, 9, 17, goldLt, 1);
        b.pset(3, 11, edgeHi);
        b.pset(9, 17, goldLt);
        b.pset(6, 14, bldLt);

        // Tapered heavy double-edged claymore ending in needle point (20,1)
        b.poly(
          [
            [6, 13],
            [17, 2],
            [20, 1],
            [19, 4],
            [8, 15],
          ],
          bldMd,
        );
        // Central blood fuller groove
        b.line(8, 13, 16, 5, bldDk, 1);
        // Top-left bevel highlight
        b.line(6, 12, 17, 2, bldLt, 1);
        drawPts(b, [[13, 5], [16, 3], [18, 2], [19, 1], [20, 1]], edgeHi);
      },
      [148, 66, 82],
      [34, 14, 26],
    ),

  exp_wpn_aegis_waraxe: () =>
    buildIcon(
      (b) => {
        const haftDk = [68, 52, 42];
        const haftLt = [122, 98, 78];
        const goldDk = [174, 116, 28];
        const goldLt = [248, 204, 88];
        const edgeHi = [255, 246, 204];
        const steelDk = [78, 86, 102];
        const steelMd = [138, 146, 164];
        const gemMd = [48, 214, 245];
        const gemHi = [212, 253, 255];

        // Haft & spiked pommel
        b.line(2, 19, 14, 7, haftDk, 2);
        b.line(2, 18, 13, 7, haftLt, 1);
        b.rect(1, 18, 4, 21, goldDk);
        b.pset(2, 19, goldLt);

        // Flared broad bearded axe blade sweeping upper-left & lower-right
        b.poly(
          [
            [7, 4],
            [12, 1],
            [15, 2],
            [13, 6],
            [15, 8],
            [19, 6],
            [20, 9],
            [17, 14],
            [11, 10],
            [7, 7],
          ],
          steelDk,
        );
        b.poly(
          [
            [8, 4],
            [12, 2],
            [14, 3],
            [12, 6],
            [14, 8],
            [18, 7],
            [19, 9],
            [17, 13],
            [12, 9],
          ],
          steelMd,
        );

        // Gilded sweeping razor edges on both upper beard and front cheek
        drawPts(b, [[7, 5], [8, 4], [10, 2], [12, 1], [14, 2]], goldLt);
        drawPts(b, [[10, 2], [12, 1], [13, 1]], edgeHi);
        drawPts(b, [[17, 13], [18, 12], [19, 10], [20, 9], [19, 7]], goldLt);
        drawPts(b, [[19, 9], [20, 8], [20, 7]], edgeHi);

        // Small Aegis shield-crystal socket right on the shaft collar
        b.rect(11, 6, 15, 10, goldDk);
        b.rect(12, 7, 14, 9, gemMd);
        b.pset(12, 7, gemHi);
      },
      [158, 134, 82],
      [34, 24, 22],
    ),

  exp_wpn_solaris_lance: () =>
    buildIcon(
      (b) => {
        const platDk = [118, 132, 166];
        const platMd = [176, 194, 224];
        const platLt = [228, 240, 255];
        const goldDk = [194, 124, 24];
        const goldLt = [255, 212, 68];
        const sunMd = [255, 118, 36];
        const white = [255, 255, 244];

        // Tail grip
        b.line(1, 20, 4, 17, goldDk, 2);

        // Flared sun-crest vamplate guard
        b.poly(
          [
            [2, 14],
            [6, 11],
            [10, 15],
            [7, 19],
            [3, 17],
          ],
          goldDk,
        );
        b.poly(
          [
            [3, 14],
            [6, 12],
            [9, 15],
            [6, 18],
          ],
          goldLt,
        );
        b.rect(5, 14, 7, 16, sunMd);
        b.pset(5, 14, white);

        // Sleek platinum spiral lance cone
        b.poly(
          [
            [6, 13],
            [9, 16],
            [20, 1],
          ],
          platDk,
        );
        b.poly(
          [
            [6, 13],
            [8, 15],
            [19, 2],
            [18, 2],
          ],
          platMd,
        );
        // Clean diagonal golden helical collars (no stray dots)
        b.line(9, 11, 11, 13, goldLt, 1);
        b.line(12, 8, 14, 10, goldLt, 1);
        b.line(15, 5, 17, 7, goldLt, 1);
        // Continuous bright sunlit ridge & needle tip
        b.line(6, 12, 19, 1, platLt, 1);
        drawPts(b, [[15, 4], [17, 3], [19, 1], [20, 1]], white);
      },
      [172, 168, 202],
      [34, 26, 48],
    ),

  // ===== CHROMA MAGE =====
  exp_wpn_prismatic_scepter: () =>
    buildIcon(
      (b) => {
        const brassDk = [132, 92, 34];
        const brassLt = [232, 188, 84];
        const vio = [156, 94, 232];
        const mag = [255, 86, 212];
        const cya = [72, 242, 255];
        const hi = [255, 250, 224];

        // Staff shaft & bottom gem
        b.line(2, 19, 12, 9, brassDk, 2);
        b.line(2, 18, 11, 9, brassLt, 1);
        b.rect(1, 18, 4, 21, vio);
        b.pset(2, 19, hi);

        // Three-prong crown cradle
        b.line(10, 8, 14, 11, brassLt, 1);
        b.line(10, 8, 10, 5, brassLt, 1);
        b.line(14, 11, 17, 11, brassDk, 1);

        // Central rainbow prism diamond
        b.poly(
          [
            [16, 1],
            [20, 5],
            [16, 9],
            [12, 5],
          ],
          vio,
        );
        drawPts(b, [[15, 2], [16, 2], [14, 3], [15, 3], [16, 3], [13, 4], [14, 4]], mag);
        drawPts(b, [[17, 5], [18, 5], [16, 6], [17, 6], [16, 7], [15, 7], [16, 8]], cya);
        b.rect(15, 4, 17, 6, hi);

        // Clean orbiting prism diamond sparks
        b.rect(10, 2, 12, 4, cya);
        b.pset(10, 2, hi);
        b.rect(18, 8, 20, 10, mag);
        b.pset(18, 8, hi);
      },
      [158, 124, 196],
      [34, 20, 48],
    ),

  exp_wpn_frostweaver_rod: () =>
    buildIcon(
      (b) => {
        const birchDk = [72, 90, 122];
        const birchMd = [118, 142, 180];
        const birchLt = [174, 198, 228];
        const sapph = [34, 82, 168];
        const iceMd = [88, 208, 255];
        const iceHi = [226, 252, 255];

        // Clean ice-silver rod shaft with diagonal crystal bands
        b.line(2, 19, 12, 9, birchDk, 2);
        b.line(2, 18, 12, 8, birchMd, 1);
        b.line(2, 17, 11, 8, birchLt, 1);
        drawPts(b, [[4, 17], [5, 17], [8, 13], [9, 13]], iceMd);

        // Forked crystal snowflake spire head
        b.line(14, 1, 14, 9, iceMd, 1);
        b.line(12, 6, 20, 6, iceMd, 1);
        b.line(12, 8, 20, 1, iceMd, 2);
        b.line(12, 7, 19, 1, iceHi, 1);
        // Side crystal prongs
        drawPts(b, [[11, 3], [12, 4], [17, 9], [18, 9]], iceMd);

        // Central sapphire core orb
        b.rect(13, 4, 17, 8, sapph);
        b.rect(14, 5, 16, 7, iceMd);
        b.pset(14, 5, iceHi);
        b.pset(20, 1, iceHi);
        b.pset(14, 1, iceHi);
        b.pset(20, 6, iceHi);
      },
      [112, 168, 218],
      [22, 28, 52],
    ),

  exp_wpn_verdant_tome_staff: () =>
    buildIcon(
      (b) => {
        const oakDk = [82, 50, 28];
        const oakLt = [142, 94, 48];
        const emDk = [20, 88, 50];
        const jade = [76, 232, 136];
        const page = [250, 236, 184];
        const pageSh = [212, 188, 122];

        // Oak & leaf staff
        b.line(2, 19, 11, 10, oakDk, 2);
        b.line(2, 18, 10, 10, oakLt, 1);
        // Twin cradle leaves under open book
        b.line(8, 10, 14, 10, emDk, 1);
        drawPts(b, [[8, 9], [9, 8], [14, 9], [15, 8]], jade);

        // Clear V-shaped open ancient grimoire at upper-right
        // Dark emerald outer covers angled outward
        b.line(9, 4, 14, 9, emDk, 1);
        b.line(14, 9, 20, 6, emDk, 1);
        // Left angled page (leaning up-left)
        b.poly(
          [
            [9, 3],
            [13, 1],
            [15, 5],
            [14, 8],
          ],
          page,
        );
        // Right angled page (leaning up-right)
        b.poly(
          [
            [15, 5],
            [18, 1],
            [20, 5],
            [15, 8],
          ],
          pageSh,
        );
        // Spine crease & glowing emerald rune text
        b.line(14, 5, 14, 9, oakDk, 1);
        b.pset(12, 3, jade);
        b.pset(12, 5, jade);
        b.pset(17, 4, jade);
        b.pset(18, 5, [255, 248, 186]);
      },
      [96, 162, 118],
      [20, 34, 24],
    ),

  exp_wpn_astral_monolith_staff: () =>
    buildIcon(
      (b) => {
        const voidDk = [24, 16, 48];
        const voidMd = [62, 42, 112];
        const neb = [122, 84, 248];
        const gold = [255, 214, 88];
        const goldDk = [178, 122, 34];
        const star = [255, 248, 196];

        // Dark astral shaft + crescent golden collar
        b.line(2, 19, 10, 11, voidDk, 2);
        b.line(2, 18, 9, 11, voidMd, 1);
        b.line(8, 9, 12, 13, goldDk, 1);
        drawPts(b, [[8, 9], [9, 10], [11, 12], [12, 12]], gold);

        // Tall sharp floating void-crystal obelisk separated above collar
        b.poly(
          [
            [16, 1],
            [19, 4],
            [16, 9],
            [13, 4],
          ],
          voidDk,
        );
        b.poly(
          [
            [16, 2],
            [18, 4],
            [16, 8],
            [14, 4],
          ],
          neb,
        );
        // Glowing golden-white astral core seam
        b.line(16, 2, 16, 7, gold, 1);
        b.pset(16, 4, star);
        b.pset(15, 4, star);

        // Sweeping golden orbital halo arc around obelisk
        drawPts(b, [[11, 7], [13, 8], [18, 7], [20, 5], [19, 3]], gold);
        b.pset(12, 2, star);
      },
      [126, 108, 186],
      [18, 12, 32],
    ),

  // ===== BIT ROGUE =====
  exp_wpn_neon_kukri: () =>
    buildIcon(
      (b) => {
        const gunDk = [38, 46, 62];
        const gunMd = [66, 80, 104];
        const neonDk = [22, 148, 86];
        const neonMd = [64, 248, 122];
        const edgeHi = [228, 255, 232];

        // Compact grip + neon pommel + notch guard
        b.line(2, 18, 6, 14, gunDk, 2);
        b.pset(2, 18, neonMd);
        b.line(4, 13, 7, 16, gunMd, 1);

        // Unmistakable forward-bent curved kukri silhouette!
        // Spine goes steep up-left from (6,13) to (11,5) then bends sharply right to hooked tip (20,3)!
        b.poly(
          [
            [6, 13],
            [9, 8],
            [12, 3],
            [17, 2],
            [20, 3],
            [18, 7],
            [14, 10],
            [10, 12],
          ],
          gunDk,
        );
        // Clean gunmetal upper spine bevel
        drawPts(
          b,
          [
            [7, 11],
            [9, 8],
            [11, 5],
            [13, 3],
            [16, 2],
            [19, 3],
          ],
          gunMd,
        );
        // Sweeping neon plasma lower belly edge (with kukri belly widen!)
        b.poly(
          [
            [10, 11],
            [12, 6],
            [16, 4],
            [19, 4],
            [17, 7],
            [13, 10],
          ],
          neonDk,
        );
        drawPts(
          b,
          [
            [10, 11],
            [12, 10],
            [15, 9],
            [17, 7],
            [19, 5],
            [20, 4],
            [20, 3],
          ],
          neonMd,
        );
        drawPts(b, [[16, 8], [18, 6], [19, 4], [20, 3]], edgeHi);
      },
      [96, 178, 128],
      [20, 28, 36],
    ),

  exp_wpn_frostfang_edge: () =>
    buildIcon(
      (b) => {
        const slateDk = [42, 62, 92];
        const slateLt = [94, 124, 168];
        const iceDk = [36, 118, 182];
        const iceMd = [72, 206, 248];
        const iceLt = [152, 242, 255];
        const iceHi = [242, 254, 255];

        // Upper-left jagged frost fang dagger
        b.line(2, 15, 5, 12, slateDk, 2);
        b.line(4, 10, 7, 13, slateLt, 1);
        b.poly(
          [
            [5, 11],
            [15, 1],
            [14, 5],
            [11, 8],
            [7, 12],
          ],
          iceDk,
        );
        b.line(6, 10, 15, 1, iceMd, 1);
        b.line(7, 9, 14, 2, iceLt, 1);
        b.pset(15, 1, iceHi);
        b.pset(11, 5, iceHi);

        // Lower-right jagged twin frost fang dagger
        b.line(6, 19, 9, 16, slateDk, 2);
        b.line(8, 14, 11, 17, slateLt, 1);
        b.poly(
          [
            [9, 15],
            [19, 5],
            [18, 9],
            [15, 12],
            [11, 16],
          ],
          iceDk,
        );
        b.line(10, 14, 19, 5, iceMd, 1);
        b.line(11, 13, 18, 6, iceLt, 1);
        b.pset(19, 5, iceHi);
        b.pset(15, 9, iceHi);
      },
      [112, 174, 212],
      [22, 30, 50],
    ),

  exp_wpn_amber_mantis_claws: () =>
    buildIcon(
      (b) => {
        const chitDk = [74, 38, 18];
        const chitLt = [138, 76, 34];
        const ambDk = [208, 96, 18];
        const ambMd = [255, 166, 38];
        const ambLt = [255, 226, 98];
        const tip = [255, 248, 212];

        // Compact wrist gauntlet brace at lower-left
        b.poly(
          [
            [2, 15],
            [6, 12],
            [9, 15],
            [5, 19],
            [2, 18],
          ],
          chitDk,
        );
        b.rect(4, 14, 7, 17, chitLt);

        // Slender curved upper mantis scythe-claw arching cleanly to hooked tip (16,1)
        b.line(6, 12, 9, 6, ambDk, 2);
        b.line(9, 6, 13, 2, ambMd, 2);
        b.line(13, 2, 16, 1, ambLt, 1);
        // Inner razor serrations along underside
        drawPts(b, [[8, 8], [10, 6], [12, 4], [14, 2]], ambLt);
        drawPts(b, [[10, 9], [12, 7]], chitLt); // small scythe barb
        b.pset(16, 1, tip);

        // Slender curved lower mantis scythe-claw arching to hooked tip (20,6)
        b.line(8, 15, 13, 11, ambDk, 2);
        b.line(13, 11, 17, 7, ambMd, 2);
        b.line(17, 7, 20, 6, ambLt, 1);
        drawPts(b, [[12, 12], [14, 10], [16, 8], [18, 6]], ambLt);
        drawPts(b, [[14, 13], [16, 11]], chitLt); // small scythe barb
        b.pset(20, 6, tip);
      },
      [186, 122, 54],
      [38, 20, 14],
    ),

  exp_wpn_eclipse_twinblade: () =>
    buildIcon(
      (b) => {
        const obs = [32, 20, 52];
        const magDk = [148, 34, 116];
        const magLt = [232, 74, 188];
        const corDk = [208, 118, 28];
        const corLt = [255, 202, 74];
        const lunar = [244, 232, 255];

        // Central eclipse hilt & crescent guard
        b.line(8, 13, 13, 8, obs, 2);
        b.rect(9, 9, 12, 12, corLt);
        b.pset(10, 10, obs);

        // Sleek swept upper-right crescent sickle blade (curving out-and-up to (19,1))
        b.line(12, 8, 14, 4, magDk, 2);
        b.line(14, 4, 19, 1, magLt, 2);
        b.line(16, 6, 19, 2, magDk, 1);
        drawPts(b, [[13, 5], [15, 2], [18, 1], [19, 1]], lunar);

        // Sleek swept lower-left inverse corona sickle blade (curving out-and-down to (1,19))
        b.line(8, 13, 6, 17, corDk, 2);
        b.line(6, 17, 1, 19, corLt, 2);
        b.line(4, 15, 2, 18, corDk, 1);
        drawPts(b, [[7, 16], [5, 19], [2, 19], [1, 19]], lunar);
      },
      [158, 92, 168],
      [22, 14, 34],
    ),

  // ===== PIXEL TINKER =====
  exp_wpn_cryo_scattergun: () =>
    buildIcon(
      (b) => {
        const woodDk = [108, 68, 36];
        const steelDk = [48, 60, 82];
        const steelMd = [96, 114, 144];
        const steelLt = [164, 184, 212];
        const brass = [212, 158, 68];
        const cryoMd = [62, 214, 255];
        const cryoHi = [214, 252, 255];

        // Wood stock & grip
        b.poly(
          [
            [1, 17],
            [5, 13],
            [7, 16],
            [3, 20],
          ],
          woodDk,
        );
        b.pset(2, 17, brass);

        // Bulky steel receiver + glowing cryo core cell
        b.poly(
          [
            [5, 12],
            [11, 8],
            [14, 12],
            [8, 16],
          ],
          steelDk,
        );
        b.rect(7, 11, 11, 13, cryoMd);
        b.pset(8, 11, cryoHi);

        // Heavy parallel double barrels
        b.line(10, 9, 18, 3, steelMd, 2);
        b.line(12, 11, 19, 5, steelDk, 1);
        b.line(10, 8, 17, 3, steelLt, 1);

        // Clean flush brass choke muzzle collar (no dangling 1px dots)
        b.line(17, 3, 19, 6, brass, 1);
        b.pset(18, 3, cryoHi);
        b.pset(19, 4, steelDk);
      },
      [112, 152, 184],
      [24, 28, 42],
    ),

  exp_wpn_amber_railcarbine: () =>
    buildIcon(
      (b) => {
        const copDk = [82, 48, 28];
        const gunMd = [72, 82, 102];
        const gunLt = [142, 156, 184];
        const ambMd = [245, 158, 36];
        const ambHi = [255, 228, 108];
        const white = [255, 250, 216];

        // Stock & glowing amber capacitor magazine
        b.poly(
          [
            [1, 16],
            [6, 12],
            [8, 15],
            [3, 19],
          ],
          copDk,
        );
        b.rect(6, 12, 10, 15, gunMd);
        b.rect(8, 14, 10, 17, ambMd);
        b.pset(8, 14, ambHi);

        // Optical rail sight on top of receiver
        b.rect(6, 8, 9, 10, copDk);
        b.pset(7, 8, ambHi);

        // Clean continuous glowing amber rail core sandwiched between top & bottom rails
        b.line(9, 8, 19, 2, gunLt, 1);
        b.line(9, 9, 20, 3, ambMd, 1);
        b.line(10, 9, 18, 4, ambHi, 1);
        b.line(10, 11, 19, 5, gunMd, 1);
        b.pset(20, 3, white);
      },
      [162, 134, 84],
      [28, 22, 24],
    ),

  exp_wpn_voltaic_arc_cannon: () =>
    buildIcon(
      (b) => {
        const cobDk = [30, 44, 86];
        const cobMd = [62, 92, 164];
        const cobLt = [126, 156, 218];
        const vio = [156, 76, 255];
        const arc = [60, 240, 255];
        const hi = [238, 254, 255];

        // Cobalt cannon hull & battery grip
        b.poly(
          [
            [2, 14],
            [10, 8],
            [13, 12],
            [5, 18],
          ],
          cobDk,
        );
        b.rect(4, 13, 8, 16, cobMd);
        b.rect(6, 16, 9, 19, vio);

        // Aligned tesla-coil rings across thick emitter barrel
        b.line(9, 9, 17, 4, cobMd, 2);
        b.line(9, 8, 16, 3, cobLt, 1);
        b.line(10, 8, 12, 11, vio, 1);
        b.line(13, 6, 15, 9, vio, 1);
        b.line(15, 4, 17, 7, arc, 1);

        // Upper & lower emitter prongs cradling bright plasma spark
        b.line(16, 3, 20, 1, cobLt, 1);
        b.line(17, 7, 20, 7, cobMd, 1);
        drawPts(b, [[18, 4], [19, 4], [20, 4], [19, 3]], arc);
        b.pset(19, 4, hi);
      },
      [108, 136, 206],
      [18, 22, 48],
    ),

  exp_wpn_orbital_pulse_launcher: () =>
    buildIcon(
      (b) => {
        const titDk = [64, 74, 100];
        const titMd = [118, 132, 166];
        const titLt = [196, 210, 236];
        const crm = [255, 58, 92];
        const cya = [78, 242, 255];
        const gold = [255, 214, 88];
        const voidCore = [26, 22, 46];

        // Heavy cylindrical shoulder launcher housing
        b.poly(
          [
            [2, 14],
            [15, 5],
            [18, 10],
            [5, 19],
          ],
          titDk,
        );
        b.poly(
          [
            [3, 13],
            [15, 5],
            [16, 8],
            [5, 16],
          ],
          titMd,
        );
        b.line(3, 13, 15, 5, titLt, 1);

        // Golden targeting visor sight on top
        b.rect(7, 6, 11, 8, titDk);
        b.rect(8, 6, 10, 8, gold);

        // Crimson singularity reactor core
        b.rect(8, 11, 11, 14, crm);
        b.pset(9, 12, [255, 224, 232]);

        // Wide open cylindrical orbital muzzle bore at upper-right
        b.line(15, 4, 19, 9, titLt, 2);
        b.line(17, 3, 20, 7, titMd, 1);
        // Dark hollow plasma bore ringed by cyan glow
        b.rect(17, 4, 20, 7, voidCore);
        drawPts(b, [[16, 4], [16, 6], [17, 3], [19, 7]], cya);
        b.pset(18, 5, [242, 254, 255]);
      },
      [138, 152, 192],
      [24, 26, 46],
    ),
};

// ---------------------------------------------------------------------------
// Main pipeline
// ---------------------------------------------------------------------------

function main() {
  const existingJson = JSON.parse(fs.readFileSync(ATLAS_JSON, "utf8"));
  const existingAtlas = P.load(ATLAS_PNG);

  const expSet = new Set(EXPANSION_WEAPON_KEYS);
  const baseEntries = Object.entries(existingJson.frames).filter(([k]) => !expSet.has(k));

  if (baseEntries.length !== EXPECTED_BASE_COUNT) {
    throw new Error(
      `Expected exactly ${EXPECTED_BASE_COUNT} existing base frames before appending 16 expansion icons, got ${baseEntries.length}`,
    );
  }

  // Verify existing coordinate grid for 0..201 and extract exact pixels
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

  // Render the 16 new weapon icons
  const newFrames = EXPANSION_WEAPON_KEYS.map((key) => {
    const draw = ICON_DRAWERS[key];
    if (!draw) throw new Error(`Missing icon drawer for ${key}`);
    return { key, buf: draw() };
  });

  const allEntries = [...baseFrames, ...newFrames];
  const packed = P.pack(
    allEntries.map((e) => e.buf),
    { cols: COLS, pad: 0 },
  );

  // Verify verbatim pixel preservation for all 202 original frames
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

  // Build updated JSON metadata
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

  // Render labeled 5x visual inspection sheet to node_modules/.cache
  fs.mkdirSync(path.dirname(CHECK_PNG), { recursive: true });
  const sheet = P.sheet(
    newFrames.map((f) => ({
      buf: f.buf,
      label: f.key.replace(/^exp_wpn_/, ""),
    })),
    { cols: 4, scale: 5, gap: 10, labelScale: 1 },
  );
  P.save(sheet, CHECK_PNG);

  console.log(
    `[codixel-icons] Base frames preserved verbatim: ${baseFrames.length} (0 mismatches). Appended ${newFrames.length} icons -> total ${allEntries.length} frames (${packed.w}x${packed.h}).`,
  );
  console.log(`[codixel-icons] Visual sheet saved to ${CHECK_PNG}`);
}

main();
