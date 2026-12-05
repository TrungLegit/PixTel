import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const P = require(path.join(ROOT, ".agents", "skills", "codixel", "core", "pixel.js"));

const ASSETS_DIR = path.join(ROOT, "src", "assets");

const RAMPS = {
  emerald: P.hueRamp(6, { hue: 148, shift: 38, sat: 0.84, light: [0.18, 0.88] }),
  wood: P.hueRamp(6, { hue: 28, shift: 30, sat: 0.52, light: [0.16, 0.74] }),
  gold: P.hueRamp(6, { hue: 44, shift: 45, sat: 0.9, light: [0.2, 0.92] }),
  ice: P.hueRamp(6, { hue: 194, shift: 42, sat: 0.88, light: [0.22, 0.92] }),
  volt: P.hueRamp(6, { hue: 205, shift: 44, sat: 0.9, light: [0.2, 0.92] }),
  fire: P.hueRamp(6, { hue: 16, shift: 42, sat: 0.92, light: [0.2, 0.9] }),
  amber: P.hueRamp(6, { hue: 32, shift: 46, sat: 0.9, light: [0.18, 0.88] }),
  prism: P.hueRamp(6, { hue: 184, shift: 55, sat: 0.9, light: [0.24, 0.94] }),
  crimson: P.hueRamp(6, { hue: 348, shift: 44, sat: 0.88, light: [0.18, 0.88] }),
  obsidian: P.hueRamp(6, { hue: 268, shift: 34, sat: 0.42, light: [0.12, 0.64] }),
  magenta: P.hueRamp(6, { hue: 308, shift: 44, sat: 0.86, light: [0.2, 0.88] }),
  steel: P.hueRamp(6, { hue: 214, shift: 32, sat: 0.28, light: [0.2, 0.86] }),
  teal: P.hueRamp(6, { hue: 168, shift: 40, sat: 0.85, light: [0.18, 0.88] }),
};

const WHITE = P.rgb(255, 255, 255);
const INK = P.rgb(16, 12, 26);

function stamp(dst, src, ox = 0, oy = 0) {
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const c = src.px[y * src.w + x];
      if (c >>> 24) dst.pset(ox + x, oy + y, c);
    }
  }
}

function fillCircle(b, cx, cy, r, c) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.25) b.pset(x, y, c);
    }
  }
}

function finishIcon(work22, ramp, opts = {}) {
  const cleaned = opts.smooth === false ? work22 : P.smoothEdge(work22, { fill: false });
  const lit = opts.rim === false ? cleaned : P.rimLight(cleaned, ramp, { dir: [-1, -1], steps: 1 });
  const outlined = P.selout(lit, opts.litOutline ?? ramp[1], opts.shadeOutline ?? INK, { dir: [-1, -1] });
  if (outlined.w === 24 && outlined.h === 24) return outlined;
  const out = new P.Buf(24, 24);
  stamp(out, outlined, Math.floor((24 - outlined.w) / 2), Math.floor((24 - outlined.h) / 2));
  return out;
}

function drawBowTemplate(limbRamp, accentRamp, opts = {}) {
  const b = new P.Buf(22, 22);
  const tall = opts.tall ?? false;
  const recurve = opts.recurve ?? false;
  const topY = tall ? 2 : 3;
  const botY = tall ? 19 : 18;
  // Curved wooden/metal stave
  const pts = [
    [recurve ? 13 : 11, topY],
    [13, topY + 2],
    [15, topY + 4],
    [16, 8],
    [16, 10],
    [16, 12],
    [15, botY - 4],
    [13, botY - 2],
    [recurve ? 13 : 11, botY],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    b.line(x0, y0, x1, y1, limbRamp[3]);
    b.line(x0 - 1, y0, x1 - 1, y1, limbRamp[1]);
  }
  // Grip & tips
  b.rect(15, 9, 17, 13, accentRamp[4]);
  b.pset(recurve ? 13 : 11, topY, accentRamp[5]);
  b.pset(recurve ? 13 : 11, botY, accentRamp[5]);
  // Drawstring
  b.line(recurve ? 12 : 10, topY + 1, 7, 10, accentRamp[3]);
  b.line(7, 10, recurve ? 12 : 10, botY - 1, accentRamp[3]);
  // Nocked arrow
  if (opts.arrow !== false) {
    b.line(6, 11, 18, 9, RAMPS.steel[3]);
    b.pset(18, 9, accentRamp[5]);
    b.pset(19, 9, WHITE);
    b.pset(17, 8, accentRamp[4]);
    b.pset(17, 10, accentRamp[4]);
    b.pset(6, 10, accentRamp[4]);
    b.pset(6, 12, accentRamp[4]);
  }
  return finishIcon(b, limbRamp, { smooth: false });
}

function drawCrossbowTemplate(bodyRamp, prodRamp, tipRamp, opts = {}) {
  const b = new P.Buf(22, 22);
  const heavy = opts.heavy ?? false;
  const repeater = opts.repeater ?? false;
  // Diagonal stock from bottom-left to top-right
  b.line(4, 17, 15, 6, bodyRamp[2]);
  b.line(5, 17, 16, 6, bodyRamp[4]);
  if (heavy) {
    b.line(4, 16, 14, 6, bodyRamp[1]);
  }
  // Prod bow limbs perpendicular across barrel
  b.line(8, 4, 17, 13, prodRamp[3]);
  b.line(9, 4, 17, 12, prodRamp[5]);
  // String
  b.line(8, 5, 8, 13, RAMPS.steel[3]);
  b.line(8, 13, 16, 13, RAMPS.steel[3]);
  // Bolt loaded
  b.line(10, 11, 18, 3, tipRamp[4]);
  b.pset(18, 3, WHITE);
  b.pset(17, 3, tipRamp[5]);
  b.pset(18, 4, tipRamp[5]);
  if (repeater) {
    // Twin top magazine box
    b.rect(8, 9, 12, 12, RAMPS.volt[4]);
    b.pset(9, 10, WHITE);
  }
  if (opts.scope) {
    b.rect(7, 8, 11, 10, tipRamp[5]);
    b.pset(9, 9, RAMPS.crimson[5]);
  }
  return finishIcon(b, bodyRamp, { smooth: false });
}

function drawHoodTemplate(primaryRamp, accentRamp) {
  const b = new P.Buf(22, 22);
  fillCircle(b, 11, 10, 6, primaryRamp[2]);
  fillCircle(b, 11, 10, 5, primaryRamp[3]);
  b.rect(6, 12, 16, 18, primaryRamp[2]);
  b.rect(8, 8, 14, 13, INK);
  // Cloak point & emerald jewel
  b.line(11, 3, 15, 6, primaryRamp[4]);
  b.pset(11, 14, accentRamp[5]);
  b.pset(10, 6, primaryRamp[5]);
  return finishIcon(b, primaryRamp);
}

function drawMantleTemplate(primaryRamp, accentRamp) {
  const b = new P.Buf(22, 22);
  b.rect(6, 5, 16, 17, primaryRamp[2]);
  b.rect(7, 6, 15, 15, primaryRamp[3]);
  // Shoulder guards + sash
  b.rect(4, 6, 8, 10, accentRamp[4]);
  b.rect(14, 6, 18, 10, accentRamp[4]);
  b.line(7, 6, 14, 15, accentRamp[5]);
  b.pset(11, 10, RAMPS.gold[5]);
  return finishIcon(b, primaryRamp);
}

function drawBootsTemplate(primaryRamp, accentRamp) {
  const b = new P.Buf(22, 22);
  // Left & right dynamic boots
  b.rect(4, 8, 9, 17, primaryRamp[3]);
  b.rect(4, 14, 11, 17, primaryRamp[4]);
  b.rect(12, 6, 17, 15, primaryRamp[2]);
  b.rect(12, 12, 19, 15, primaryRamp[3]);
  // Wing accents
  b.line(4, 9, 2, 7, accentRamp[5]);
  b.line(12, 7, 10, 5, accentRamp[5]);
  return finishIcon(b, primaryRamp);
}

function drawQuiverTemplate(bodyRamp, fletchRamp) {
  const b = new P.Buf(22, 22);
  // Quiver cylinder
  b.line(6, 17, 13, 8, bodyRamp[2]);
  b.line(7, 18, 14, 9, bodyRamp[3]);
  b.line(8, 18, 15, 10, bodyRamp[4]);
  b.line(5, 16, 12, 7, bodyRamp[1]);
  // Three feathered arrow fletchings
  for (const [ax, ay] of [[13, 6], [15, 7], [16, 9]]) {
    b.line(ax - 1, ay + 1, ax + 1, ay - 2, RAMPS.steel[3]);
    b.pset(ax + 1, ay - 2, fletchRamp[5]);
    b.pset(ax + 2, ay - 2, WHITE);
  }
  return finishIcon(b, bodyRamp, { smooth: false });
}

function drawScopeTemplate(frameRamp, lensRamp) {
  const b = new P.Buf(22, 22);
  fillCircle(b, 11, 11, 6, frameRamp[3]);
  fillCircle(b, 11, 11, 4, lensRamp[2]);
  fillCircle(b, 11, 11, 2, lensRamp[4]);
  b.line(11, 4, 11, 8, RAMPS.gold[5]);
  b.line(11, 14, 11, 18, RAMPS.gold[5]);
  b.line(4, 11, 8, 11, RAMPS.gold[5]);
  b.line(14, 11, 18, 11, RAMPS.gold[5]);
  b.pset(11, 11, WHITE);
  return finishIcon(b, frameRamp);
}

function drawSkillIcon(mode) {
  const b = new P.Buf(22, 22);
  if (mode === "quickstep" || mode === "skill_ranger_e") {
    b.line(3, 15, 17, 6, RAMPS.emerald[4]);
    b.line(4, 16, 18, 7, RAMPS.teal[5]);
    b.pset(18, 6, WHITE);
    b.line(14, 5, 18, 6, WHITE);
    b.line(16, 10, 18, 6, WHITE);
    b.line(3, 11, 9, 8, RAMPS.ice[4]);
    b.line(5, 18, 11, 15, RAMPS.ice[3]);
    return finishIcon(b, RAMPS.emerald, { smooth: false });
  }
  if (mode === "pierce") {
    b.line(3, 18, 18, 3, RAMPS.ice[4]);
    b.line(4, 18, 18, 4, WHITE);
    fillCircle(b, 12, 10, 4, RAMPS.prism[3]);
    b.line(15, 3, 18, 3, WHITE);
    b.line(18, 3, 18, 6, WHITE);
    return finishIcon(b, RAMPS.ice, { smooth: false });
  }
  if (mode === "volley") {
    for (const [x0, y0, x1, y1, c] of [
      [4, 15, 15, 4, RAMPS.emerald[5]],
      [6, 17, 18, 7, WHITE],
      [9, 18, 19, 12, RAMPS.gold[5]],
    ]) {
      b.line(x0, y0, x1, y1, c);
      b.pset(x1, y1, WHITE);
    }
    return finishIcon(b, RAMPS.emerald, { smooth: false });
  }
  if (mode === "elem") {
    b.line(4, 17, 17, 4, RAMPS.prism[4]);
    fillCircle(b, 7, 7, 2, RAMPS.fire[5]);
    fillCircle(b, 15, 15, 2, RAMPS.ice[5]);
    b.pset(17, 4, WHITE);
    b.pset(11, 10, RAMPS.volt[5]);
    return finishIcon(b, RAMPS.prism, { smooth: false });
  }
  if (mode === "snipe") {
    return drawScopeTemplate(RAMPS.crimson, RAMPS.amber);
  }
  if (mode === "skill_ranger_lmb") {
    return drawBowTemplate(RAMPS.emerald, RAMPS.gold, { recurve: true });
  }
  // skill_ranger_q — Chromatic Hunt Prism Crest
  fillCircle(b, 11, 11, 7, RAMPS.magenta[3]);
  fillCircle(b, 11, 11, 5, RAMPS.prism[4]);
  b.line(11, 3, 11, 19, WHITE);
  b.line(3, 11, 19, 11, RAMPS.gold[5]);
  fillCircle(b, 11, 11, 2, WHITE);
  return finishIcon(b, RAMPS.prism, { smooth: false });
}

const RANGER_SPECS = [
  ["wpn_oak_shortbow", () => drawBowTemplate(RAMPS.wood, RAMPS.emerald)],
  ["wpn_emerald_recurve", () => drawBowTemplate(RAMPS.emerald, RAMPS.gold, { recurve: true })],
  ["wpn_scout_light_crossbow", () => drawCrossbowTemplate(RAMPS.steel, RAMPS.teal, RAMPS.gold)],
  ["wpn_frost_longbow", () => drawBowTemplate(RAMPS.ice, RAMPS.prism, { tall: true })],
  ["wpn_volt_repeating_crossbow", () => drawCrossbowTemplate(RAMPS.volt, RAMPS.steel, RAMPS.ice, { repeater: true })],
  ["wpn_blaze_elem_bow", () => drawBowTemplate(RAMPS.fire, RAMPS.gold, { recurve: true })],
  ["wpn_amber_heavy_crossbow", () => drawCrossbowTemplate(RAMPS.amber, RAMPS.wood, RAMPS.gold, { heavy: true })],
  ["wpn_prism_wind_bow", () => drawBowTemplate(RAMPS.prism, RAMPS.emerald, { recurve: true, tall: true })],
  ["wpn_deadeye_crossbow", () => drawCrossbowTemplate(RAMPS.crimson, RAMPS.obsidian, RAMPS.gold, { heavy: true, scope: true })],
  ["exo_chroma_gale_bow", () => drawBowTemplate(RAMPS.magenta, RAMPS.prism, { recurve: true, tall: true })],
  ["exo_piercing_arbalest", () => drawCrossbowTemplate(RAMPS.obsidian, RAMPS.crimson, RAMPS.gold, { heavy: true })],
  ["b1_wpn_chrono_bow", () => drawBowTemplate(RAMPS.ice, RAMPS.gold, { recurve: true })],
  ["hid_craft_eclipse_crossbow", () => drawCrossbowTemplate(RAMPS.obsidian, RAMPS.magenta, RAMPS.prism, { heavy: true, repeater: true })],
  ["hlm_ranger_hood", () => drawHoodTemplate(RAMPS.emerald, RAMPS.gold)],
  ["arm_ranger_mantle", () => drawMantleTemplate(RAMPS.emerald, RAMPS.wood)],
  ["bts_ranger_striders", () => drawBootsTemplate(RAMPS.emerald, RAMPS.gold)],
  ["chp_quiver_feather", () => drawQuiverTemplate(RAMPS.wood, RAMPS.emerald)],
  ["hlm_deadeye_monocle", () => drawScopeTemplate(RAMPS.steel, RAMPS.crimson)],
  ["arm_galeforce_brigandine", () => drawMantleTemplate(RAMPS.teal, RAMPS.prism)],
  ["bts_quickstep_greaves", () => drawBootsTemplate(RAMPS.teal, RAMPS.ice)],
  ["chp_piercing_sight", () => drawScopeTemplate(RAMPS.amber, RAMPS.prism)],
  ["ws_ranger_quickstep", () => drawSkillIcon("quickstep")],
  ["ws_ranger_pierce", () => drawSkillIcon("pierce")],
  ["ws_ranger_volley", () => drawSkillIcon("volley")],
  ["ws_ranger_elem", () => drawSkillIcon("elem")],
  ["ws_ranger_snipe", () => drawSkillIcon("snipe")],
  ["skill_ranger_lmb", () => drawSkillIcon("skill_ranger_lmb")],
  ["skill_ranger_e", () => drawSkillIcon("skill_ranger_e")],
  ["skill_ranger_q", () => drawSkillIcon("skill_ranger_q")],
];

const RANGER_IDS = new Set(RANGER_SPECS.map(([id]) => id));
const existingPngPath = path.join(ASSETS_DIR, "codixel-icons.png");
const existingJsonPath = path.join(ASSETS_DIR, "codixel-icons.json");
const existingPng = P.load(existingPngPath);
const existingJson = JSON.parse(fs.readFileSync(existingJsonPath, "utf8"));

const baseEntries = [];
for (const [id, frame] of Object.entries(existingJson.frames)) {
  if (RANGER_IDS.has(id)) continue;
  baseEntries.push({
    id,
    frame,
    buf: P.crop(existingPng, frame.x, frame.y, frame.w, frame.h),
  });
}

const newEntries = RANGER_SPECS.map(([id, fn]) => {
  const buf = fn();
  if (buf.w !== 24 || buf.h !== 24) throw new Error(`Invalid size for ${id}`);
  return { id, buf };
});

const allEntries = [...baseEntries, ...newEntries];
const cols = 8;
const rows = Math.ceil(allEntries.length / cols);
const atlas = new P.Buf(cols * 24, rows * 24);
const frames = {};

allEntries.forEach((entry, idx) => {
  const x = (idx % cols) * 24;
  const y = Math.floor(idx / cols) * 24;
  stamp(atlas, entry.buf, x, y);
  frames[entry.id] = { x, y, w: 24, h: 24 };
});

P.save(atlas, existingPngPath);
fs.writeFileSync(existingJsonPath, JSON.stringify({ tileSize: 24, frames }, null, 2));
console.log(`[codixel-ranger] Packed ${allEntries.length} icons (${baseEntries.length} base + ${newEntries.length} ranger) into ${atlas.w}x${atlas.h}`);
