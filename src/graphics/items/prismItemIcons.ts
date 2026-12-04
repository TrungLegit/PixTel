import type { Rarity } from "../../data/types";
import { PixelBuf, band, bayer, clamp, hexToU32, mixU32 } from "../pixelCraft";

/**
 * G6 Prototype Slice — procedural 16/24/48 px item icons + 6-rarity slot frames.
 *
 * Every icon is authored ONCE in a 48×48 design space with shaded primitives
 * (hue-shifted ramps, banded Bayer seams, top-left light, rim light + selout `#100c18`)
 * and baked at any target size. Baking is lazy + memoised (offscreen PixelBuf cache),
 * so nothing is allocated after the first request for a given `(item, size)`.
 *
 * Pure TypeScript (no DOM) so the exact same pixels render in `/dev/vfx`
 * and in headless Node exports.
 */

export type SliceItemId =
  | "wpn_prism_halberd"
  | "arm_prism_mantle"
  | "acc_amulet_wind"
  | "mat_origin_star"
  | "mat_pigment_cyan"
  | "key_season_winter";

export type SliceIconSize = 16 | 24 | 48;

export interface RaritySpec {
  readonly id: Rarity;
  readonly label: string;
  readonly short: string;
  readonly color: string;
  /** Shadow → Mid → Lit → Glint (docs/ART_STYLE.md §2.3A). */
  readonly ramp: readonly [string, string, string, string];
  /** MU-Online style loot beam height (12 → 54 px). */
  readonly beamPx: number;
  readonly beamAlpha: number;
  readonly tier: 1 | 2 | 3 | 4 | 5;
}

export const LOOT_RARITY_ORDER: readonly Rarity[] = ["common", "uncommon", "rare", "epic", "cursed", "legendary"];

export const RARITY_SPECS: Record<Rarity, RaritySpec> = {
  common: {
    id: "common",
    label: "Thường",
    short: "THƯỜNG",
    color: "#cbd5e1",
    ramp: ["#3e4656", "#7a879b", "#cbd5e1", "#f8fafc"],
    beamPx: 12,
    beamAlpha: 0.35,
    tier: 1,
  },
  uncommon: {
    id: "uncommon",
    label: "Hiếm Nhẹ",
    short: "HIẾM",
    color: "#4ade80",
    ramp: ["#124029", "#229954", "#4ade80", "#d9ffe8"],
    beamPx: 20,
    beamAlpha: 0.7,
    tier: 2,
  },
  rare: {
    id: "rare",
    label: "Quý Hiếm",
    short: "QUÝ",
    color: "#60a5fa",
    ramp: ["#182e5c", "#2b68c4", "#60a5fa", "#dff2ff"],
    beamPx: 28,
    beamAlpha: 0.85,
    tier: 3,
  },
  epic: {
    id: "epic",
    label: "Sử Thi",
    short: "SỬ THI",
    color: "#c084fc",
    ramp: ["#331757", "#7d3cc9", "#c084fc", "#f6e8ff"],
    beamPx: 38,
    beamAlpha: 0.92,
    tier: 4,
  },
  cursed: {
    id: "cursed",
    label: "Nguyền Rủa",
    short: "NGUYỀN",
    color: "#f43f5e",
    ramp: ["#3b0816", "#a31535", "#f43f5e", "#ffd4dc"],
    beamPx: 42,
    beamAlpha: 0.95,
    tier: 4,
  },
  legendary: {
    id: "legendary",
    label: "Huyền Thoại",
    short: "H.THOẠI",
    color: "#facc15",
    ramp: ["#5c3008", "#d48806", "#facc15", "#fffbe0"],
    beamPx: 54,
    beamAlpha: 1,
    tier: 5,
  },
};

export interface SliceItemSpec {
  readonly id: SliceItemId;
  /** Prototype family group (1..5) from the G6 brief. */
  readonly group: 1 | 2 | 3 | 4 | 5;
  readonly groupLabel: string;
  readonly name: string;
  /** Native rarity in `src/data/*` (frames can still be previewed in all 6). */
  readonly nativeRarity: Rarity;
  /** True when the live game still falls back to the 16×16 `ICON_MATRICES` silhouette. */
  readonly legacyFallback16: boolean;
  /** Element accent used by the `+5` infusion edge / motes. */
  readonly elementHex: string;
}

export const SLICE_ITEMS: readonly SliceItemSpec[] = [
  {
    id: "wpn_prism_halberd",
    group: 1,
    groupLabel: "Kiếm/Thương Lăng Kính",
    name: "Trường Kích Lăng Kính",
    nativeRarity: "rare",
    legacyFallback16: false,
    elementHex: "#ff88f2",
  },
  {
    id: "arm_prism_mantle",
    group: 2,
    groupLabel: "Giáp/Khiên Lăng Kính",
    name: "Thánh Giáp Lăng Kính",
    nativeRarity: "legendary",
    legacyFallback16: false,
    elementHex: "#78f9ff",
  },
  {
    id: "acc_amulet_wind",
    group: 3,
    groupLabel: "Phụ kiện",
    name: "Dây Chuyền Hơi Thở Gió",
    nativeRarity: "rare",
    legacyFallback16: true,
    elementHex: "#5ef2d6",
  },
  {
    id: "mat_origin_star",
    group: 3,
    groupLabel: "Phụ kiện / Lõi Boss",
    name: "Ngôi Sao Khởi Nguyên",
    nativeRarity: "legendary",
    legacyFallback16: true,
    elementHex: "#ff66c4",
  },
  {
    id: "mat_pigment_cyan",
    group: 4,
    groupLabel: "Sắc tố Pigment",
    name: "Bột Lam Băng Tinh",
    nativeRarity: "rare",
    legacyFallback16: true,
    elementHex: "#38e8ff",
  },
  {
    id: "key_season_winter",
    group: 5,
    groupLabel: "Chìa khóa Dungeon/Mùa",
    name: "Chìa Rương Mùa Đông",
    nativeRarity: "rare",
    legacyFallback16: false,
    elementHex: "#38e8ff",
  },
];

export function getSliceItemSpec(id: SliceItemId): SliceItemSpec {
  for (let i = 0; i < SLICE_ITEMS.length; i++) {
    if (SLICE_ITEMS[i].id === id) return SLICE_ITEMS[i];
  }
  return SLICE_ITEMS[0];
}

// =========================================================================
// RAMPS (hue-shifted; shadows lean violet/blue, highlights lean warm cream)
// =========================================================================

function ramp(...hexes: string[]): Uint32Array {
  const out = new Uint32Array(hexes.length);
  for (let i = 0; i < hexes.length; i++) out[i] = hexToU32(hexes[i]);
  return out;
}

const INK = hexToU32("#100c18");
const RIM_WARM = hexToU32("#fff6d8");
const WHITE = hexToU32("#ffffff");

let R: {
  crystal: Uint32Array;
  steel: Uint32Array;
  leather: Uint32Array;
  gold: Uint32Array;
  violet: Uint32Array;
  ember: Uint32Array;
  silver: Uint32Array;
  jade: Uint32Array;
  starGold: Uint32Array;
  stone: Uint32Array;
  ice: Uint32Array;
  keyMetal: Uint32Array;
} | null = null;

function ramps() {
  if (!R) {
    R = {
      crystal: ramp("#0b1f30", "#155a8a", "#29b8e8", "#8ef0ff", "#f2ffff"),
      steel: ramp("#14192e", "#2c3b5e", "#4f6d99", "#9cc2e6", "#e8f6ff"),
      leather: ramp("#1e0f0e", "#3e2016", "#633620", "#8c5530"),
      gold: ramp("#3a2008", "#7a4a10", "#b8801c", "#e8b432", "#fff6cc"),
      violet: ramp("#1c0a2e", "#3d1a70", "#7536cf", "#a77cf0", "#e2d0ff"),
      ember: ramp("#3d1a06", "#8a3f0c", "#d97218", "#ffaa33", "#ffe8b0"),
      silver: ramp("#1a1f33", "#3c4a6b", "#7d8fb5", "#c8d6f0", "#ffffff"),
      jade: ramp("#0b2421", "#14665a", "#2cc9a8", "#7ff2dc", "#e8fffb"),
      starGold: ramp("#5c3008", "#d48806", "#facc15", "#ffeaa0", "#fffbe0"),
      stone: ramp("#1a1626", "#3a3150", "#5f5480", "#9a8fbf", "#d6cff0"),
      ice: ramp("#0b2c4d", "#1488cc", "#38e8ff", "#a8f6ff", "#f0feff"),
      keyMetal: ramp("#0e1d2e", "#2a4f73", "#5f8fb8", "#b8dcf5", "#ffffff"),
    };
  }
  return R;
}

// =========================================================================
// DESIGN-SPACE PAINT PRIMITIVES (48×48 design units → k × buffer pixels)
// =========================================================================

function inPoly(x: number, y: number, pts: readonly number[]): boolean {
  let inside = false;
  const n = pts.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2];
    const yi = pts[i * 2 + 1];
    const xj = pts[j * 2];
    const yj = pts[j * 2 + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi) inside = !inside;
  }
  return inside;
}

/** Fills a design-space polygon; `shade(dx, dy, px, py)` returns the Uint32 colour. */
function paintPoly(
  buf: PixelBuf,
  k: number,
  pts: readonly number[],
  shade: (dx: number, dy: number, px: number, py: number) => number
) {
  let minX = 1e9;
  let minY = 1e9;
  let maxX = -1e9;
  let maxY = -1e9;
  for (let i = 0; i < pts.length; i += 2) {
    minX = Math.min(minX, pts[i]);
    maxX = Math.max(maxX, pts[i]);
    minY = Math.min(minY, pts[i + 1]);
    maxY = Math.max(maxY, pts[i + 1]);
  }
  const x0 = Math.max(0, Math.floor(minX * k) - 1);
  const x1 = Math.min(buf.w - 1, Math.ceil(maxX * k) + 1);
  const y0 = Math.max(0, Math.floor(minY * k) - 1);
  const y1 = Math.min(buf.h - 1, Math.ceil(maxY * k) + 1);
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = (px + 0.5) / k;
      const dy = (py + 0.5) / k;
      if (!inPoly(dx, dy, pts)) continue;
      buf.pset(px, py, shade(dx, dy, px, py));
    }
  }
}

/** Polygon lit from the top-left with banded seams. */
function litPoly(buf: PixelBuf, k: number, pts: readonly number[], rmp: Uint32Array, bias = 0, strip = 0.2) {
  let cx = 0;
  let cy = 0;
  const n = pts.length >> 1;
  for (let i = 0; i < pts.length; i += 2) {
    cx += pts[i];
    cy += pts[i + 1];
  }
  cx /= n;
  cy /= n;
  let rad = 1;
  for (let i = 0; i < pts.length; i += 2) rad = Math.max(rad, Math.hypot(pts[i] - cx, pts[i + 1] - cy));
  paintPoly(buf, k, pts, (dx, dy, px, py) => {
    const v = clamp(0.52 + bias + ((-(dx - cx) * 0.62 - (dy - cy) * 0.7) / rad) * 0.55);
    return rmp[band(v, rmp.length, px, py, strip)];
  });
}

function flatPoly(buf: PixelBuf, k: number, pts: readonly number[], col: number) {
  paintPoly(buf, k, pts, () => col);
}

function ellipse(buf: PixelBuf, k: number, cx: number, cy: number, rx: number, ry: number, rmp: Uint32Array, bias = 0.06) {
  buf.litEllipse(cx * k, cy * k, Math.max(0.7, rx * k), Math.max(0.7, ry * k), rmp, { bias, strip: 0.2 });
}

function clearEllipse(buf: PixelBuf, k: number, cx: number, cy: number, rx: number, ry: number) {
  const X0 = Math.max(0, Math.floor((cx - rx) * k) - 1);
  const X1 = Math.min(buf.w - 1, Math.ceil((cx + rx) * k) + 1);
  const Y0 = Math.max(0, Math.floor((cy - ry) * k) - 1);
  const Y1 = Math.min(buf.h - 1, Math.ceil((cy + ry) * k) + 1);
  for (let y = Y0; y <= Y1; y++) {
    for (let x = X0; x <= X1; x++) {
      const nx = ((x + 0.5) / k - cx) / rx;
      const ny = ((y + 0.5) / k - cy) / ry;
      if (nx * nx + ny * ny <= 1) buf.clearPx(x, y);
    }
  }
}

function capsule(buf: PixelBuf, k: number, ax: number, ay: number, bx: number, by: number, r: number, rmp: Uint32Array) {
  const rr = Math.max(0.72, r * k);
  buf.litCapsule(ax * k, ay * k, bx * k, by * k, rr, rr, rmp, 0.18);
}

function dpx(buf: PixelBuf, k: number, x: number, y: number, col: number) {
  buf.pset(Math.floor(x * k), Math.floor(y * k), col);
}

function dline(buf: PixelBuf, k: number, x0: number, y0: number, x1: number, y1: number, col: number) {
  buf.line(Math.floor(x0 * k), Math.floor(y0 * k), Math.floor(x1 * k), Math.floor(y1 * k), col);
}

/** Axis frame for 45° hand-held items (butt bottom-left → tip top-right, lit from [-1,-1]). */
function axisFrame(ox: number, oy: number) {
  const ax = Math.SQRT1_2;
  const ay = -Math.SQRT1_2;
  const nx = Math.SQRT1_2;
  const ny = Math.SQRT1_2;
  return (uv: readonly number[]): number[] => {
    const out: number[] = new Array(uv.length);
    for (let i = 0; i < uv.length; i += 2) {
      out[i] = ox + ax * uv[i] + nx * uv[i + 1];
      out[i + 1] = oy + ay * uv[i] + ny * uv[i + 1];
    }
    return out;
  };
}

// =========================================================================
// ICON PAINTERS (design space 48×48, everything inside 3..45)
// =========================================================================

function paintHalberd(buf: PixelBuf, k: number) {
  const r = ramps();
  const T = axisFrame(5, 43);
  const P = (u: number, v: number) => T([u, v]);

  // Shaft (steel) + leather grip + gold pommel
  const s0 = P(2, 0);
  const s1 = P(34, 0);
  capsule(buf, k, s0[0], s0[1], s1[0], s1[1], 1.7, r.steel);
  const g0 = P(3.5, 0);
  const g1 = P(12, 0);
  capsule(buf, k, g0[0], g0[1], g1[0], g1[1], 2.0, r.leather);
  for (let u = 4.5; u < 12; u += 2.4) {
    const a = P(u, -2);
    const b = P(u, 2);
    dline(buf, k, a[0], a[1], b[0], b[1], r.leather[0]);
  }
  const pm = P(0.8, 0);
  ellipse(buf, k, pm[0], pm[1], 2.6, 2.6, r.gold);
  dpx(buf, k, pm[0] - 0.5, pm[1] - 0.5, r.crystal[3]);

  // Back spike (steel)
  litPoly(buf, k, T([36.5, 1.4, 40, 7.6, 42.2, 1.4]), r.steel, -0.04);

  // Crescent axe blade (prism crystal) on the lit side: convex outer edge, concave inner bite
  const blade = T([
    33.4, -1.4, 32.2, -6.2, 33.4, -10.8, 36.8, -13.6, 41.6, -13.4, 45, -10.4, 42.2, -8.8, 39.4, -7.6, 38, -4.6, 39.2, -1.4,
  ]);
  litPoly(buf, k, blade, r.crystal, 0.08);
  // Shadow facet near the haft to sell the crystal cut
  litPoly(buf, k, T([34.6, -1.6, 34, -6, 37.2, -6.4, 37.8, -1.6]), r.crystal, -0.26, 0.12);

  // Long spear tip diamond: lit facet (v<0) + shadow facet (v>0)
  litPoly(buf, k, T([35.6, 0, 41.6, -3.9, 56, 0]), r.crystal, 0.2, 0.12);
  litPoly(buf, k, T([35.6, 0, 56, 0, 41.6, 3.9]), r.crystal, -0.26, 0.12);

  // Gold collar
  const col = P(33.6, 0);
  ellipse(buf, k, col[0], col[1], 3.1, 3.1, r.gold);

  // Ridge glint along the spear + blade edge, prism refraction pixels
  const ra = P(38, 0);
  const rb = P(54.5, 0);
  dline(buf, k, ra[0], ra[1], rb[0], rb[1], r.crystal[4]);
  const e0 = P(33.4, -9.8);
  const e1 = P(37.6, -13.2);
  dline(buf, k, e0[0], e0[1], e1[0], e1[1], r.crystal[4]);
  const pr = P(41.2, -12.2);
  dpx(buf, k, pr[0], pr[1], hexToU32("#ff88f2"));
  const pg = P(43.6, -10.6);
  dpx(buf, k, pg[0], pg[1], hexToU32("#ffe066"));
}

function paintMantle(buf: PixelBuf, k: number) {
  const r = ramps();
  // Pauldrons (ember-gold, behind torso)
  ellipse(buf, k, 12, 17, 8, 6.2, r.ember, 0.04);
  ellipse(buf, k, 36, 17, 8, 6.2, r.ember, -0.06);
  // Torso plate
  litPoly(buf, k, [15, 11, 33, 11, 37.2, 19, 35.2, 35.5, 24, 42.5, 12.8, 35.5, 10.8, 19], r.violet, 0.02);
  // Neck opening
  clearEllipse(buf, k, 24, 9.6, 5.6, 3.6);
  // Sternum ridge (lit left / shade right)
  dline(buf, k, 23.5, 29, 23.5, 40.5, r.violet[3]);
  dline(buf, k, 24.6, 29, 24.6, 40.5, r.violet[1]);
  // Belt + trims
  flatPoly(buf, k, [12.8, 32, 35.4, 32, 35.3, 34.4, 12.9, 34.4], r.gold[2]);
  dline(buf, k, 13, 32, 35, 32, r.gold[4]);
  dline(buf, k, 13.2, 35.6, 24, 42.2, r.gold[3]);
  dline(buf, k, 24, 42.2, 34.8, 35.6, r.gold[1]);
  dline(buf, k, 18.6, 12.4, 29.4, 12.4, r.gold[3]);
  // Prism shield crest (Khiên Lăng Kính emblem)
  const shield = [18.4, 15.4, 29.6, 15.4, 29.6, 23.6, 24, 30.2, 18.4, 23.6];
  litPoly(buf, k, shield, r.gold, 0.08);
  const cyan = hexToU32("#78f9ff");
  const magenta = hexToU32("#ff88f2");
  const deep = hexToU32("#3b114a");
  const plum = hexToU32("#c438b8");
  flatPoly(buf, k, [24, 17.6, 27.6, 22.4, 24, 22.4], magenta);
  flatPoly(buf, k, [24, 17.6, 24, 22.4, 20.4, 22.4], cyan);
  flatPoly(buf, k, [20.4, 22.4, 24, 22.4, 24, 27.2], plum);
  flatPoly(buf, k, [24, 22.4, 27.6, 22.4, 24, 27.2], deep);
  dpx(buf, k, 23, 20, WHITE);
}

function paintAmulet(buf: PixelBuf, k: number) {
  const r = ramps();
  // Chain links
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const lx = 9.5 + (21 - 9.5) * t;
    const ly = 5 + (23 - 5) * t;
    const rx = 38.5 + (27 - 38.5) * t;
    ellipse(buf, k, lx, ly, 1.25, 1.25, r.silver, i % 2 ? -0.1 : 0.1);
    ellipse(buf, k, rx, ly, 1.25, 1.25, r.silver, i % 2 ? 0.1 : -0.1);
  }
  ellipse(buf, k, 24, 23.8, 3.2, 2.6, r.silver);
  // Silver bezel + jade teardrop
  ellipse(buf, k, 24, 33.2, 10.2, 11, r.silver, 0.04);
  ellipse(buf, k, 24, 33.4, 7.6, 8.6, r.jade, 0.06);
  // Wind swirl glyph
  const glint = r.jade[4];
  for (let th = 0.2; th < 4.6; th += 0.16) {
    const rr = 0.8 + th * 1.18;
    dpx(buf, k, 24.6 + Math.cos(th + 2.4) * rr, 33.6 + Math.sin(th + 2.4) * rr * 0.92, glint);
  }
  // Wisp ribbons
  capsule(buf, k, 19.5, 43.4, 16.5, 45.5, 1.1, r.jade);
  capsule(buf, k, 28.5, 43.4, 31.5, 45.5, 1.1, r.jade);
}

function paintOriginStar(buf: PixelBuf, k: number) {
  const r = ramps();
  const cx = 24;
  const cy = 24;
  const pts: number[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (-90 + i * 22.5) * (Math.PI / 180);
    const rad = i % 4 === 0 ? 20.5 : i % 4 === 2 ? 11 : 6.2;
    pts.push(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  const lightA = (-135 * Math.PI) / 180;
  const core = ramp("#2fb8d6", "#78f9ff", "#c8fdff", "#ffffff");
  paintPoly(buf, k, pts, (dx, dy, px, py) => {
    const ddx = dx - cx;
    const ddy = dy - cy;
    const d = Math.hypot(ddx, ddy);
    if (d < 4.4) return core[band(clamp(1 - d / 4.4 + 0.1), core.length, px, py, 0.2)];
    const phi = Math.atan2(ddy, ddx);
    const step = Math.PI / 4;
    const spike = Math.round((phi + Math.PI / 2) / step) * step - Math.PI / 2;
    const side = phi - spike >= 0 ? 1 : -1;
    const facet = spike + side * (Math.PI / 2) * 0.55;
    const v = clamp(0.5 + 0.42 * Math.cos(facet - lightA) + (d < 8 ? 0.12 : 0));
    return r.starGold[band(v, r.starGold.length, px, py, 0.14)];
  });
  // Ridge glints on the two lit spikes
  dline(buf, k, cx, cy - 5, cx, cy - 19, r.starGold[4]);
  dline(buf, k, cx - 5, cy, cx - 19, cy, r.starGold[3]);
  dpx(buf, k, cx - 1, cy - 1, WHITE);
}

function paintPigmentVariant(
  buf: PixelBuf,
  k: number,
  heap: Uint32Array,
  glint: number,
  shardCount: 1 | 2 | 3
) {
  const r = ramps();
  const body = r.stone;
  const bx = 24;
  const by = 31;
  for (let py = Math.floor(by * k); py < buf.h; py++) {
    for (let px = 0; px < buf.w; px++) {
      const dx = ((px + 0.5) / k - bx) / 16.2;
      const dy = ((py + 0.5) / k - by) / 13;
      const r2 = dx * dx + dy * dy;
      if (r2 > 1) continue;
      const nz = Math.sqrt(Math.max(0, 1 - r2));
      const v = clamp(0.5 + (-dx * 0.62 - dy * 0.5 + nz * 0.4) * 0.55);
      buf.pset(px, py, body[band(v, body.length, px, py, 0.2)]);
    }
  }
  ellipse(buf, k, bx, by, 16.2, 4.6, r.stone, 0.18);
  ellipse(buf, k, bx, by + 0.2, 13.8, 3.3, ramp("#0e0b19", "#17122a"), 0);
  for (let py = 0; py < buf.h; py++) {
    const dyd = (py + 0.5) / k;
    if (dyd > by + 1.6) continue;
    for (let px = 0; px < buf.w; px++) {
      const dx = ((px + 0.5) / k - bx) / 12.4;
      const dy = (dyd - (by - 0.6)) / 9.2;
      const r2 = dx * dx + dy * dy;
      if (r2 > 1) continue;
      const nz = Math.sqrt(Math.max(0, 1 - r2));
      const v = clamp(0.5 + (-dx * 0.6 - dy * 0.66 + nz * 0.42) * 0.56);
      buf.pset(px, py, heap[band(v, heap.length, px, py, 0.22)]);
    }
  }
  const shard = (cx: number, top: number, h: number, w: number) => {
    litPoly(buf, k, [cx, top, cx + w, top + h * 0.55, cx, top + h, cx - w, top + h * 0.55], heap, 0.14, 0.1);
    dline(buf, k, cx - 0.2, top + 0.6, cx - 0.2, top + h * 0.55, heap[heap.length - 1]);
  };
  shard(17.8, 19.6, 8, 2.4);
  if (shardCount >= 2) shard(29.6, 17.2, 9.6, 2.8);
  shard(23.6, 13.4, shardCount === 3 ? 11.8 : 10.6, 3.2);
  dpx(buf, k, 20.4, 26.2, glint);
  dpx(buf, k, 27.4, 27.6, WHITE);
}

function paintPigment(buf: PixelBuf, k: number) {
  paintPigmentVariant(buf, k, ramps().ice, WHITE, 3);
}

function paintPotCoating(buf: PixelBuf, k: number) {
  const r = ramps();
  const prismGlass = ramp("#281038", "#6d229c", "#d946c8", "#ff96f2", "#ffffff");
  const cyanSwirl = r.crystal;
  // Cork + golden collar
  capsule(buf, k, 24, 5.2, 24, 9.8, 3.2, r.leather);
  ellipse(buf, k, 24, 12.2, 6.2, 2.5, r.gold, 0.12);
  // Faceted hexagonal alchemical prism flask
  litPoly(buf, k, [19, 13, 29, 13, 38.5, 24.5, 36.5, 39.5, 24, 44.2, 11.5, 39.5, 9.5, 24.5], prismGlass, 0.06);
  // Swirling chromatic oil band inside
  litPoly(buf, k, [12.5, 27, 35.5, 24, 34.5, 37.5, 24, 41.8, 13.5, 37.5], cyanSwirl, 0.12, 0.14);
  // Specular highlights + prismatic droplets
  dline(buf, k, 14.5, 21.5, 13, 35, WHITE);
  dline(buf, k, 21, 14.5, 27, 14.5, r.gold[4]);
  dpx(buf, k, 28.5, 31.5, hexToU32("#ff88f2"));
  dpx(buf, k, 21, 34, WHITE);
}

function paintCharmUndying(buf: PixelBuf, k: number) {
  const r = ramps();
  const emerald = ramp("#0a2e1d", "#18854e", "#44ee88", "#a8ffd0", "#ffffff");
  // Angelic wing feathers
  litPoly(buf, k, [16, 17, 6.5, 11, 5.5, 22, 10, 29, 17, 25], r.silver, 0.12);
  litPoly(buf, k, [32, 17, 41.5, 11, 42.5, 22, 38, 29, 31, 25], r.silver, -0.14);
  // Golden shield charm body + crown loop
  ellipse(buf, k, 24, 8.2, 3.2, 3.2, r.gold, 0.1);
  clearEllipse(buf, k, 24, 8.2, 1.4, 1.4);
  litPoly(buf, k, [15, 12.5, 33, 12.5, 33.5, 28, 24, 42.5, 14.5, 28], r.gold, 0.08);
  // Undying emerald core
  litPoly(buf, k, [24, 16.8, 30.2, 23.5, 24, 34.8, 17.8, 23.5], emerald, 0.18, 0.1);
  dline(buf, k, 21.2, 21, 24, 18, WHITE);
  dpx(buf, k, 24, 24, WHITE);
}

function paintWardenCrest(buf: PixelBuf, k: number) {
  const r = ramps();
  const cobalt = ramp("#101b36", "#25497d", "#3b78ad", "#7dc4ff", "#e8f8ff");
  litPoly(buf, k, [10, 8, 38, 8, 36.5, 30, 24, 43, 11.5, 30], cobalt, 0.06);
  litPoly(buf, k, [14, 11.5, 34, 11.5, 33, 28.5, 24, 38.8, 15, 28.5], r.stone, -0.05);
  // Golden Warden crest cross & center gem
  flatPoly(buf, k, [22, 13.5, 26, 13.5, 26, 34.5, 22, 34.5], r.gold[2]);
  flatPoly(buf, k, [16, 20.5, 32, 20.5, 32, 24.5, 16, 24.5], r.gold[2]);
  ellipse(buf, k, 24, 22.5, 4.2, 4.2, r.starGold, 0.14);
  dline(buf, k, 11, 9, 36, 9, cobalt[4]);
  dpx(buf, k, 23, 21.5, WHITE);
}

function paintCrystalHeart(buf: PixelBuf, k: number) {
  const r = ramps();
  litPoly(buf, k, [15, 11, 22, 16.5, 26, 16.5, 33, 11, 41.5, 19.5, 24, 43, 6.5, 19.5], r.ice, 0.08);
  litPoly(buf, k, [16.5, 14, 24, 21, 14, 27, 9.5, 20], r.crystal, 0.22);
  litPoly(buf, k, [24, 21, 31.5, 14, 38.5, 20, 34, 27], r.crystal, -0.18);
  ellipse(buf, k, 24, 25.5, 4.8, 5.2, r.crystal, 0.18);
  dline(buf, k, 13.5, 14, 10, 19.5, WHITE);
  dpx(buf, k, 23, 23.5, WHITE);
}

function paintAmberFang(buf: PixelBuf, k: number) {
  const r = ramps();
  const root = ramp("#381506", "#7a300c", "#b85518", "#f08826", "#ffd68a");
  // Heavy root socket
  litPoly(buf, k, [10, 12, 25, 8, 28, 19, 13, 23], root, 0.05);
  // Curved glowing amber fang blade
  litPoly(buf, k, [13, 21, 27.5, 17, 36.5, 29, 39.5, 43.5, 26, 37, 17, 30], r.ember, 0.12);
  dline(buf, k, 20, 18.5, 36, 38.5, r.starGold[4]);
  dline(buf, k, 14.5, 22.5, 26.5, 36, r.ember[0]);
  dpx(buf, k, 31.5, 30, WHITE);
}

function paintGrimoireArcane(buf: PixelBuf, k: number) {
  const r = ramps();
  // Parchment thickness block + leather spine
  flatPoly(buf, k, [10, 35, 36, 39, 40, 33, 14, 29], ramp("#9a8b78", "#e8dcc8", "#ffffff")[1]);
  litPoly(buf, k, [9, 11, 33, 7, 40, 32, 15, 37], r.violet, 0.06);
  capsule(buf, k, 9.5, 11.5, 15.2, 36.5, 2.2, r.leather);
  // Golden metal corners & star sigil on cover
  ellipse(buf, k, 25, 21.5, 6.2, 6.2, r.gold, 0.12);
  dline(buf, k, 25, 14.5, 25, 28.5, r.starGold[4]);
  dline(buf, k, 18.5, 21.5, 31.5, 21.5, r.starGold[4]);
  dpx(buf, k, 24.5, 21, WHITE);
  dline(buf, k, 11, 12, 32, 8.5, r.violet[4]);
}

function paintDiscSpectrum(buf: PixelBuf, k: number) {
  const r = ramps();
  const magenta = ramp("#2e0b2b", "#7a1c69", "#e04896", "#ff96cf", "#fff0fa");
  ellipse(buf, k, 24, 24, 17.5, 17.5, r.gold, 0.05);
  ellipse(buf, k, 24, 24, 14.2, 14.2, magenta, 0.1);
  clearEllipse(buf, k, 24, 24, 5.2, 5.2);
  // Prismatic notched ticks around compass rim
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    dpx(buf, k, 24 + Math.cos(a) * 15.8, 24 + Math.sin(a) * 15.8, r.crystal[3]);
  }
  ellipse(buf, k, 24, 24, 3.2, 3.2, r.ice, 0.2);
  dpx(buf, k, 23, 23, WHITE);
}

function paintWindFeather(buf: PixelBuf, k: number) {
  const r = ramps();
  // Diagonal curved vane from bottom-left quill to upper-right plume tip
  litPoly(buf, k, [14, 32, 22, 17, 36, 7.5, 42, 7.5, 38.5, 15.5, 29, 28.5, 19, 34.5], r.jade, 0.12);
  // Feather notches
  clearEllipse(buf, k, 27.5, 12.2, 2.2, 1.5);
  clearEllipse(buf, k, 32.5, 24.8, 2.2, 1.5);
  // Quill shaft + gold collar
  capsule(buf, k, 7.5, 41.5, 39.5, 9.5, 1.15, r.silver);
  ellipse(buf, k, 15.5, 33.5, 2.8, 2.8, r.gold, 0.1);
  dline(buf, k, 23, 18, 36.5, 9, WHITE);
}

function paintChromaHeart(buf: PixelBuf, k: number) {
  const r = ramps();
  const iris = ramp("#3b0c34", "#9e1c78", "#ff4eb8", "#ffa6de", "#ffffff");
  ellipse(buf, k, 24, 24, 16, 16, r.gold, 0.04);
  clearEllipse(buf, k, 24, 24, 12.2, 12.2);
  litPoly(buf, k, [17, 15, 22.5, 19, 25.5, 19, 31, 15, 36.5, 21.5, 24, 38, 11.5, 21.5], iris, 0.15);
  // Triad prismatic gems around gold filigree ring
  ellipse(buf, k, 24, 8, 2.5, 2.5, r.crystal, 0.16);
  ellipse(buf, k, 10, 31, 2.4, 2.4, r.jade, 0.12);
  ellipse(buf, k, 38, 31, 2.4, 2.4, r.starGold, 0.14);
  dpx(buf, k, 21.5, 21.5, WHITE);
}

function paintKey(buf: PixelBuf, k: number) {
  const r = ramps();
  // Bow ring with snowflake gem
  ellipse(buf, k, 14.2, 33.6, 9.2, 9.2, r.keyMetal, 0.04);
  clearEllipse(buf, k, 14.2, 33.6, 4.8, 4.8);
  ellipse(buf, k, 14.2, 33.6, 3.1, 3.1, r.ice, 0.1);
  const snow = r.ice[4];
  dline(buf, k, 14.2, 29.2, 14.2, 38, snow);
  dline(buf, k, 9.8, 33.6, 18.6, 33.6, snow);
  // Shaft + collar
  capsule(buf, k, 19.6, 28.2, 41.4, 6.6, 2.05, r.keyMetal);
  ellipse(buf, k, 20.8, 27, 2.9, 2.9, r.gold);
  // Bits (teeth) on the shadow side
  const T = axisFrame(19.6, 28.2);
  litPoly(buf, k, T([21.8, 1.6, 25.6, 1.6, 25.6, 7, 21.8, 7]), r.keyMetal, -0.1, 0.12);
  litPoly(buf, k, T([27.2, 1.6, 30.2, 1.6, 30.2, 5.4, 27.2, 5.4]), r.keyMetal, -0.1, 0.12);
  // Ice crystal finial
  litPoly(buf, k, [41.6, 3.4, 44.6, 6.6, 41.6, 9.8, 38.6, 6.6], r.ice, 0.14, 0.1);
  dpx(buf, k, 41, 5.4, WHITE);
  // Shaft glint
  dline(buf, k, 22.4, 24, 38.4, 8, r.keyMetal[4]);
}

type ProceduralPainterEntry = {
  readonly outlineHex: string;
  paint(buf: PixelBuf, k: number): void;
};

const PIGMENT_CONFIGS = {
  mat_pigment_red: { ramp: ["#450a0a", "#991b1b", "#e63222", "#ff8a66", "#ffe0cc"] as const, outline: "#3a1014", shards: 3 as const },
  mat_pigment_green: { ramp: ["#0a2917", "#156e39", "#24b862", "#7effa8", "#e0fff0"] as const, outline: "#122e1d", shards: 2 as const },
  mat_pigment_gold: { ramp: ["#452804", "#99650a", "#e6b81c", "#ffe666", "#ffffff"] as const, outline: "#3a280c", shards: 3 as const },
  mat_pigment_void: { ramp: ["#1c0836", "#4b1696", "#7a2ce0", "#c48aff", "#f5e6ff"] as const, outline: "#261040", shards: 3 as const },
  mat_pigment_chroma: { ramp: ["#3b0a2c", "#961868", "#e0389e", "#ff96d8", "#fff0fa"] as const, outline: "#36102c", shards: 3 as const },
  mat_pigment_wind: { ramp: ["#0b2924", "#146e5f", "#24b89e", "#80f7df", "#e6fffb"] as const, outline: "#102e29", shards: 2 as const },
  mat_pigment_quake: { ramp: ["#361404", "#7d3508", "#cc6614", "#ffa84a", "#ffe8bf"] as const, outline: "#301908", shards: 1 as const },
} as const;

const PROCEDURAL_REGISTRY: Record<string, ProceduralPainterEntry> = {
  wpn_prism_halberd: { outlineHex: "#14243a", paint: paintHalberd },
  arm_prism_mantle: { outlineHex: "#24103c", paint: paintMantle },
  acc_amulet_wind: { outlineHex: "#0e2a2a", paint: paintAmulet },
  mat_origin_star: { outlineHex: "#4a2408", paint: paintOriginStar },
  mat_pigment_cyan: { outlineHex: "#1c1a30", paint: paintPigment },
  key_season_winter: { outlineHex: "#13243a", paint: paintKey },
  pot_coating: { outlineHex: "#2b1240", paint: paintPotCoating },
  charm_undying: { outlineHex: "#38240a", paint: paintCharmUndying },
  mat_warden_crest: { outlineHex: "#162440", paint: paintWardenCrest },
  mat_crystal_heart: { outlineHex: "#0e2b45", paint: paintCrystalHeart },
  mat_amber_fang: { outlineHex: "#3b1b0a", paint: paintAmberFang },
  acc_grimoire_arcane: { outlineHex: "#24123b", paint: paintGrimoireArcane },
  acc_disc_spectrum: { outlineHex: "#361230", paint: paintDiscSpectrum },
  acc_wind_feather: { outlineHex: "#0e2b26", paint: paintWindFeather },
  acc_chroma_heart: { outlineHex: "#381034", paint: paintChromaHeart },
  ...Object.fromEntries(
    (Object.keys(PIGMENT_CONFIGS) as (keyof typeof PIGMENT_CONFIGS)[]).map((id) => {
      const cfg = PIGMENT_CONFIGS[id];
      return [
        id,
        {
          outlineHex: cfg.outline,
          paint: (buf: PixelBuf, k: number) =>
            paintPigmentVariant(buf, k, ramp(...cfg.ramp), hexToU32(cfg.ramp[4]), cfg.shards),
        },
      ];
    })
  ),
};

export const PROCEDURAL_ITEM_IDS: readonly string[] = Object.keys(PROCEDURAL_REGISTRY);

export function hasProceduralItemIcon(id: string | undefined): boolean {
  return Boolean(id && PROCEDURAL_REGISTRY[id]);
}

const PAINTERS: Record<SliceItemId, (buf: PixelBuf, k: number) => void> = {
  wpn_prism_halberd: paintHalberd,
  arm_prism_mantle: paintMantle,
  acc_amulet_wind: paintAmulet,
  mat_origin_star: paintOriginStar,
  mat_pigment_cyan: paintPigment,
  key_season_winter: paintKey,
};

const LIT_OUTLINE: Record<SliceItemId, string> = {
  wpn_prism_halberd: "#14243a",
  arm_prism_mantle: "#24103c",
  acc_amulet_wind: "#0e2a2a",
  mat_origin_star: "#4a2408",
  mat_pigment_cyan: "#1c1a30",
  key_season_winter: "#13243a",
};

// =========================================================================
// BAKED ICON CACHE
// =========================================================================

export interface BakedSliceIcon {
  readonly id: SliceItemId;
  readonly size: SliceIconSize;
  readonly buf: PixelBuf;
  /** Transparent pixels touching the silhouette (Int16 [x,y,...]) — used for +5..+10 aura halos. */
  readonly halo: Int16Array;
  readonly haloCount: number;
  /** Opaque pixel count (for stats / tests). */
  readonly solidCount: number;
}

const iconCache = new Map<string, BakedSliceIcon>();
const iconCanvasCache = new Map<string, HTMLCanvasElement>();

function computeHalo(buf: PixelBuf): { halo: Int16Array; count: number; solid: number } {
  const { w, h, px } = buf;
  const tmp: number[] = [];
  let solid = 0;
  const isSolid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && px[y * w + x] >>> 24 > 128;
  for (let y = -1; y <= h; y++) {
    for (let x = -1; x <= w; x++) {
      if (isSolid(x, y)) {
        solid++;
        continue;
      }
      if (isSolid(x - 1, y) || isSolid(x + 1, y) || isSolid(x, y - 1) || isSolid(x, y + 1)) tmp.push(x, y);
    }
  }
  return { halo: new Int16Array(tmp), count: tmp.length >> 1, solid };
}

/** Lazily bakes (and memoises) any registered procedural icon at 16, 24 or 48 px. */
export function getProceduralItemIcon(id: string, size: SliceIconSize): BakedSliceIcon | null {
  const entry = PROCEDURAL_REGISTRY[id];
  if (!entry) return null;
  const key = `${id}@${size}`;
  const hit = iconCache.get(key);
  if (hit) return hit;
  const buf = new PixelBuf(size, size);
  const k = size / 48;
  entry.paint(buf, k);
  buf.smoothEdge();
  buf.applyRimLight(RIM_WARM, size >= 48 ? 0.3 : 0.24);
  buf.applySelout(hexToU32(entry.outlineHex), INK, 0.3);
  const { halo, count, solid } = computeHalo(buf);
  const baked: BakedSliceIcon = {
    id: id as SliceItemId,
    size,
    buf,
    halo,
    haloCount: count,
    solidCount: solid,
  };
  iconCache.set(key, baked);
  return baked;
}

/** Lazily bakes (and memoises) a procedural slice icon at 16, 24 or 48 px. */
export function getSliceIcon(id: SliceItemId, size: SliceIconSize): BakedSliceIcon {
  const got = getProceduralItemIcon(id, size);
  if (got) return got;
  const key = `${id}@${size}`;
  const hit = iconCache.get(key);
  if (hit) return hit;
  const buf = new PixelBuf(size, size);
  PAINTERS[id](buf, size / 48);
  buf.smoothEdge();
  buf.applyRimLight(RIM_WARM, size >= 48 ? 0.3 : 0.24);
  buf.applySelout(hexToU32(LIT_OUTLINE[id]), INK, 0.3);
  const { halo, count, solid } = computeHalo(buf);
  const baked: BakedSliceIcon = { id, size, buf, halo, haloCount: count, solidCount: solid };
  iconCache.set(key, baked);
  return baked;
}

/**
 * Draws any registered G6 procedural PA-A item icon into `(dx, dy, targetSize)` using cached
 * offscreen canvases (zero per-frame allocations).
 */
export function drawProceduralItemIcon(
  ctx: CanvasRenderingContext2D,
  id: string | undefined,
  dx: number,
  dy: number,
  targetSize: number
): boolean {
  if (!id || !PROCEDURAL_REGISTRY[id]) return false;
  const bakeSize: SliceIconSize = targetSize <= 16 ? 16 : targetSize <= 24 ? 24 : 48;
  const baked = getProceduralItemIcon(id, bakeSize);
  if (!baked) return false;
  const key = `${id}@${bakeSize}`;
  if (typeof document !== "undefined") {
    let cv = iconCanvasCache.get(key);
    if (!cv) {
      cv = baked.buf.toCanvas();
      iconCanvasCache.set(key, cv);
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, Math.round(dx), Math.round(dy), Math.round(targetSize), Math.round(targetSize));
    ctx.restore();
    return true;
  }
  const scale = targetSize / bakeSize;
  const { w, h, px } = baked.buf;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const col = px[y * w + x];
      if ((col >>> 24) < 128) continue;
      ctx.fillStyle = `rgb(${col & 255},${(col >>> 8) & 255},${(col >>> 16) & 255})`;
      ctx.fillRect(Math.round(dx + x * scale), Math.round(dy + y * scale), Math.ceil(scale), Math.ceil(scale));
    }
  }
  return true;
}

// =========================================================================
// 6-RARITY SLOT FRAMES (Inventory / Merchant / Stash / Hotbar)
// =========================================================================

export type SliceFrameSize = 32 | 56;

export interface BakedRarityFrame {
  readonly rarity: Rarity;
  readonly size: SliceFrameSize;
  readonly buf: PixelBuf;
}

const frameCache = new Map<string, BakedRarityFrame>();

const FRAME_BG = hexToU32("#151424");
const FRAME_EDGE = hexToU32("#0b0a14");
const FRAME_BEVEL_LIT = hexToU32("#2a2742");
const FRAME_BEVEL_DARK = hexToU32("#0e0d1a");

function rectOutline(buf: PixelBuf, x: number, y: number, w: number, h: number, col: number) {
  for (let i = 0; i < w; i++) {
    buf.pset(x + i, y, col);
    buf.pset(x + i, y + h - 1, col);
  }
  for (let j = 0; j < h; j++) {
    buf.pset(x, y + j, col);
    buf.pset(x + w - 1, y + j, col);
  }
}

function cornerMirror(buf: PixelBuf, s: number, x: number, y: number, col: number) {
  buf.pset(x, y, col);
  buf.pset(s - 1 - x, y, col);
  buf.pset(x, s - 1 - y, col);
  buf.pset(s - 1 - x, s - 1 - y, col);
}

/** Lazily bakes the 2 px inner rarity frame with per-rarity corner ornaments. */
export function getRarityFrame(rarity: Rarity, size: SliceFrameSize): BakedRarityFrame {
  const key = `${rarity}@${size}`;
  const hit = frameCache.get(key);
  if (hit) return hit;
  const spec = RARITY_SPECS[rarity];
  const [shadowHex, midHex, litHex, glintHex] = spec.ramp;
  const shadow = hexToU32(shadowHex);
  const mid = hexToU32(midHex);
  const lit = hexToU32(litHex);
  const glint = hexToU32(glintHex);
  const s = size;
  const buf = new PixelBuf(s, s);

  buf.rect(0, 0, s, s, FRAME_BG);
  rectOutline(buf, 0, 0, s, s, FRAME_EDGE);
  // Rarity-tinted inner glow (Bayer dithered, never a smooth gradient)
  const c = (s - 1) / 2;
  for (let y = 4; y < s - 4; y++) {
    for (let x = 4; x < s - 4; x++) {
      const d = Math.hypot(x - c, y - c) / (c - 3);
      const strength = (1 - d) * (rarity === "common" ? 0.32 : 0.55);
      if (strength > bayer(x, y)) buf.pset(x, y, mixU32(FRAME_BG, shadow, 0.85));
    }
  }
  // Bevel
  for (let i = 1; i < s - 1; i++) {
    buf.pset(i, 1, FRAME_BEVEL_LIT);
    buf.pset(1, i, FRAME_BEVEL_LIT);
    buf.pset(i, s - 2, FRAME_BEVEL_DARK);
    buf.pset(s - 2, i, FRAME_BEVEL_DARK);
  }
  // 2 px rarity ring (outer lit, inner mid) + top-left glint
  rectOutline(buf, 2, 2, s - 4, s - 4, lit);
  rectOutline(buf, 3, 3, s - 6, s - 6, mid);
  buf.pset(2, 2, glint);
  buf.pset(3, 2, glint);
  buf.pset(2, 3, glint);
  for (let i = 4; i < Math.min(s - 4, 4 + (s >> 2)); i++) buf.pset(i, 2, mixU32(lit, glint, 0.5));

  const big = s >= 56;
  switch (rarity) {
    case "common":
      cornerMirror(buf, s, 5, 5, hexToU32("#7a879b"));
      break;
    case "uncommon":
      cornerMirror(buf, s, 5, 5, hexToU32("#b8801c"));
      cornerMirror(buf, s, 6, 5, hexToU32("#7a4a10"));
      cornerMirror(buf, s, 5, 6, hexToU32("#e8b432"));
      break;
    case "rare": {
      const silver = hexToU32("#dff2ff");
      for (let i = 0; i < (big ? 6 : 4); i++) {
        cornerMirror(buf, s, 1 + i, 1, silver);
        cornerMirror(buf, s, 1, 1 + i, silver);
      }
      break;
    }
    case "epic": {
      const g = hexToU32("#facc15");
      cornerMirror(buf, s, 5, 5, g);
      cornerMirror(buf, s, 6, 5, lit);
      cornerMirror(buf, s, 5, 6, lit);
      cornerMirror(buf, s, 4, 5, mid);
      cornerMirror(buf, s, 5, 4, mid);
      break;
    }
    case "cursed": {
      const tip = glint;
      const thorn = lit;
      const n = big ? 6 : 4;
      for (let i = 0; i < n; i++) cornerMirror(buf, s, 3 + i, 3 + i, i === n - 1 ? tip : thorn);
      cornerMirror(buf, s, 4, 6, thorn);
      cornerMirror(buf, s, 6, 4, thorn);
      // dark blood vignette
      for (let y = 1; y < s - 1; y++) {
        for (let x = 1; x < s - 1; x++) {
          const edge = Math.min(x, y, s - 1 - x, s - 1 - y);
          if (edge === 4 && bayer(x, y) < 0.5) buf.pset(x, y, mixU32(FRAME_BG, shadow, 0.9));
        }
      }
      break;
    }
    case "legendary": {
      const goldHi = hexToU32("#fff6cc");
      rectOutline(buf, 1, 1, s - 2, s - 2, mid);
      const cyan = hexToU32("#78f9ff");
      const magenta = hexToU32("#ff88f2");
      const gem = (x: number, y: number) => {
        cornerMirror(buf, s, x, y - 1, cyan);
        cornerMirror(buf, s, x - 1, y, magenta);
        cornerMirror(buf, s, x + 1, y, lit);
        cornerMirror(buf, s, x, y + 1, mid);
        cornerMirror(buf, s, x, y, WHITE);
      };
      gem(big ? 5 : 4, big ? 5 : 4);
      cornerMirror(buf, s, 2, 2, goldHi);
      break;
    }
  }
  const baked: BakedRarityFrame = { rarity, size, buf };
  frameCache.set(key, baked);
  return baked;
}

export interface SliceIconCacheStats {
  icons: number;
  frames: number;
  bytes: number;
}

export function getSliceIconCacheStats(): SliceIconCacheStats {
  let bytes = 0;
  for (const v of iconCache.values()) bytes += v.buf.px.byteLength + v.halo.byteLength;
  for (const v of frameCache.values()) bytes += v.buf.px.byteLength;
  return { icons: iconCache.size, frames: frameCache.size, bytes };
}

/** Pre-bakes every icon/frame used by the vertical slice (call once outside the render loop). */
export function warmupSliceIcons(): SliceIconCacheStats {
  for (const it of SLICE_ITEMS) {
    getSliceIcon(it.id, 16);
    getSliceIcon(it.id, 24);
    getSliceIcon(it.id, 48);
  }
  for (const r of LOOT_RARITY_ORDER) {
    getRarityFrame(r, 32);
    getRarityFrame(r, 56);
  }
  return getSliceIconCacheStats();
}
