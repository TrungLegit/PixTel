// Two pixel fonts: "mini" (3x5) for small numbers and tags, "big" (5x7) for words like LEVEL UP.
// Glyphs are trimmed to their inked columns, so text sets proportionally (an I is narrower than an M).
// Upgraded for PixTel G2: full 134-character Vietnamese diacritic support (À-Ỹ, Ă, Â, Đ, Ê, Ô, Ơ, Ư)
// pre-compiled once at module load for 0-GC runtime rasterization on 480x270 canvas.

const MINI = {
  A: ".#.|#.#|###|#.#|#.#", B: "##.|#.#|##.|#.#|##.", C: ".##|#..|#..|#..|.##", D: "##.|#.#|#.#|#.#|##.",
  E: "###|#..|##.|#..|###", F: "###|#..|##.|#..|#..", G: ".##|#..|#.#|#.#|.##", H: "#.#|#.#|###|#.#|#.#",
  I: "###|.#.|.#.|.#.|###", J: "..#|..#|..#|#.#|.#.", K: "#.#|#.#|##.|#.#|#.#", L: "#..|#..|#..|#..|###",
  M: "#.#|###|###|#.#|#.#", N: "##.|#.#|#.#|#.#|#.#", O: ".#.|#.#|#.#|#.#|.#.", P: "##.|#.#|##.|#..|#..",
  Q: ".#.|#.#|#.#|##.|.##", R: "##.|#.#|##.|#.#|#.#", S: ".##|#..|.#.|..#|##.", T: "###|.#.|.#.|.#.|.#.",
  U: "#.#|#.#|#.#|#.#|###", V: "#.#|#.#|#.#|#.#|.#.", W: "#.#|#.#|###|###|#.#", X: "#.#|#.#|.#.|#.#|#.#",
  Y: "#.#|#.#|.#.|.#.|.#.", Z: "###|..#|.#.|#..|###",
  Đ: ".##.|.#.#|##.#|.#.#|.##.",
  0: "###|#.#|#.#|#.#|###", 1: ".#.|##.|.#.|.#.|###", 2: "##.|..#|.#.|#..|###", 3: "##.|..#|.#.|..#|##.",
  4: "#.#|#.#|###|..#|..#", 5: "###|#..|##.|..#|##.", 6: ".##|#..|###|#.#|###", 7: "###|..#|.#.|.#.|.#.",
  8: "###|#.#|###|#.#|###", 9: "###|#.#|###|..#|##.",
  "+": "...|.#.|###|.#.|...", "-": "...|...|###|...|...", "!": "#|#|#|.|#", "?": "##.|..#|.#.|...|.#.",
  ".": ".|.|.|.|#", ",": "..|..|..|.#|#.", ":": ".|#|.|#|.", "/": "..#|..#|.#.|#..|#..",
  "%": "#.#|..#|.#.|#..|#.#", x: "...|#.#|.#.|#.#|...", "*": "#.#|.#.|#.#|...|...", "'": "#|#|.|.|.",
  "(": ".#|#.|#.|#.|.#", ")": "#.|.#|.#|.#|#.", "[": "##|#.|#.|#.|##", "]": "##|.#|.#|.#|##",
  "<": "..#|.#.|#..|.#.|..#", ">": "#..|.#.|..#|.#.|#..",
  "=": "...|###|...|###|...", _: "...|...|...|...|###", "#": "#.#|###|#.#|###|#.#",
  "·": "..|..|.#|..|..", "—": "....|....|####|....|....", "–": "...|...|###|...|...",
  "✓": "....#|...#.|#.#..|.#...|.....", "✦": "..#..|..#..|#####|..#..|..#..",
};

const BIG = {
  A: ".###.|#...#|#...#|#####|#...#|#...#|#...#", B: "####.|#...#|#...#|####.|#...#|#...#|####.",
  C: ".###.|#...#|#....|#....|#....|#...#|.###.", D: "####.|#...#|#...#|#...#|#...#|#...#|####.",
  E: "#####|#....|#....|####.|#....|#....|#####", F: "#####|#....|#....|####.|#....|#....|#....",
  G: ".###.|#...#|#....|#.###|#...#|#...#|.####", H: "#...#|#...#|#...#|#####|#...#|#...#|#...#",
  I: "###|.#.|.#.|.#.|.#.|.#.|###", J: "..###|...#.|...#.|...#.|...#.|#..#.|.##..",
  K: "#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#", L: "#....|#....|#....|#....|#....|#....|#####",
  M: "#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#", N: "#...#|#...#|##..#|#.#.#|#..##|#...#|#...#",
  O: ".###.|#...#|#...#|#...#|#...#|#...#|.###.", P: "####.|#...#|#...#|####.|#....|#....|#....",
  Q: ".###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#", R: "####.|#...#|#...#|####.|#.#..|#..#.|#...#",
  S: ".####|#....|#....|.###.|....#|....#|####.", T: "#####|..#..|..#..|..#..|..#..|..#..|..#..",
  U: "#...#|#...#|#...#|#...#|#...#|#...#|.###.", V: "#...#|#...#|#...#|#...#|#...#|.#.#.|..#..",
  W: "#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.", X: "#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#",
  Y: "#...#|#...#|.#.#.|..#..|..#..|..#..|..#..", Z: "#####|....#|...#.|..#..|.#...|#....|#####",
  Đ: ".####.|.#...#|.#...#|###..#|.#...#|.#...#|.####.",
  0: ".###.|#...#|#..##|#.#.#|##..#|#...#|.###.", 1: ".#.|##.|.#.|.#.|.#.|.#.|###",
  2: ".###.|#...#|....#|...#.|..#..|.#...|#####", 3: "#####|...#.|..#..|...#.|....#|#...#|.###.",
  4: "...#.|..##.|.#.#.|#..#.|#####|...#.|...#.", 5: "#####|#....|####.|....#|....#|....#|####.",
  6: "..##.|.#...|#....|####.|#...#|#...#|.###.", 7: "#####|....#|...#.|..#..|.#...|.#...|.#...",
  8: ".###.|#...#|#...#|.###.|#...#|#...#|.###.", 9: ".###.|#...#|#...#|.####|....#|...#.|.##..",
  "!": "#|#|#|#|#|.|#", "?": ".###.|#...#|....#|...#.|..#..|.....|..#..", "+": ".....|..#..|..#..|#####|..#..|..#..|.....",
  "-": "....|....|....|####|....|....|....", ".": ".|.|.|.|.|.|#", ",": "..|..|..|..|..|.#|#.", ":": ".|.|#|.|.|#|.",
  "/": "....#|....#|...#.|..#..|.#...|#....|#....", "%": "##...|##..#|...#.|..#..|.#...|#..##|...##",
  x: ".....|.....|#...#|.#.#.|..#..|.#.#.|#...#", "*": ".....|..#..|#.#.#|.###.|#.#.#|..#..|.....", "'": "#|#|.|.|.|.|.",
  "<": "...#|..#.|.#..|#...|.#..|..#.|...#", ">": "#...|.#..|..#.|...#|..#.|.#..|#...", "=": "....|....|####|....|####|....|....",
  "(": "..#|.#.|#..|#..|#..|.#.|..#", ")": "#..|.#.|..#|..#|..#|.#.|#..",
  "[": "###|#..|#..|#..|#..|#..|###", "]": "###|..#|..#|..#|..#|..#|###",
  "#": ".#.#.|.#.#.|#####|.#.#.|#####|.#.#.|.#.#.",
  "·": "...|...|...|.#.|...|...|...", "—": ".....|.....|.....|#####|.....|.....|.....",
  "–": "....|....|....|####|....|....|....",
  "✓": "....#|...#.|...#.|#.#..|.#...|.....|.....", "✦": "..#..|..#..|.###.|#####|.###.|..#..|..#..",
};

function build(table, h) {
  const out = {};
  for (const [ch, src] of Object.entries(table)) {
    const rows = src.split("|");
    out[ch] = { w: rows[0].length, y0: 0, rows: rows.map((r) => [...r].map((c) => c === "#")) };
    if (rows.length !== h) throw new Error(`glyph ${ch} has ${rows.length} rows, expected ${h}`);
  }
  return out;
}

// =========================================================================
// VIETNAMESE DIACRITIC BITMAP GENERATOR (134 CHARS: À-Ỹ, Ă, Â, Đ, Ê, Ô, Ơ, Ư)
// =========================================================================

const VN_CHARS_UPPER =
  "ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴ";

const DIACRITIC_SPEC_MINI = {
  // Base marks (y relative to top row 0)
  circumflex: [[1, -3], [0, -2], [2, -2]],
  breve: [[0, -3], [2, -3], [1, -2]],
  horn: [[3, -1], [3, 0]], // placed right of 3px O / U -> widens to 4px
  // Tone marks when standalone above base (1px gap at y=-1)
  acute: [[2, -3], [1, -2]],
  grave: [[0, -3], [1, -2]],
  hook: [[0, -4], [1, -4], [2, -3], [1, -2]],
  tilde: [[1, -3], [3, -3], [0, -2], [2, -2]],
  dot: [[1, 6]], // 1px gap at y=5 under 5px cap
};

const DIACRITIC_SPEC_BIG = {
  circumflex: [[2, -3], [1, -2], [3, -2]],
  breve: [[1, -3], [3, -3], [2, -2]],
  horn: [[4, -1], [5, -1], [5, 0]], // placed on 5px O / U -> widens to 6px
  acute: [[3, -4], [2, -3], [1, -2]],
  grave: [[1, -4], [2, -3], [3, -2]],
  hook: [[1, -5], [2, -5], [3, -4], [2, -3], [2, -2]],
  tilde: [[1, -3], [4, -3], [0, -2], [2, -2], [3, -2]],
  dot: [[2, 8]], // 1px gap at y=7 under 7px cap
};

function mapToneName(mark) {
  switch (mark) {
    case "\u0301": return "acute";
    case "\u0300": return "grave";
    case "\u0309": return "hook";
    case "\u0303": return "tilde";
    case "\u0323": return "dot";
    default: return null;
  }
}

function mapBaseShape(mark) {
  switch (mark) {
    case "\u0302": return "circumflex";
    case "\u0306": return "breve";
    case "\u031B": return "horn";
    default: return null;
  }
}

function composeVietnameseGlyph(baseGlyph, baseHeight, baseShape, tone, isBig) {
  const spec = isBig ? DIACRITIC_SPEC_BIG : DIACRITIC_SPEC_MINI;
  const pts = [];

  for (let r = 0; r < baseHeight; r++) {
    for (let c = 0; c < baseGlyph.w; c++) {
      if (baseGlyph.rows[r][c]) pts.push([c, r]);
    }
  }

  let w = baseGlyph.w;
  const cxOffset = baseGlyph.w <= 3 && isBig ? -1 : 0; // Center accents on narrow BIG 'I' (w=3)

  if (baseShape) {
    for (const [px, py] of spec[baseShape]) {
      const gx = baseShape === "horn" ? px : Math.max(0, px + cxOffset);
      pts.push([gx, py]);
      if (gx + 1 > w) w = gx + 1;
    }
  }

  if (tone) {
    const tonePts = spec[tone];
    // Stack tone cleanly 1px above circumflex/breve when both exist
    const stackDy =
      tone !== "dot" && (baseShape === "circumflex" || baseShape === "breve")
        ? isBig
          ? -3
          : -3
        : 0;
    for (const [px, py] of tonePts) {
      let gx = px + cxOffset;
      if (gx < 0) gx = 0;
      if (baseGlyph.w <= 3 && isBig && tone === "tilde") {
        // Compact 3px tilde above narrow 'I'
        if (px === 4) continue;
        gx = px;
      }
      pts.push([gx, py + stackDy]);
      if (gx + 1 > w) w = gx + 1;
    }
  }

  let minY = 0;
  let maxY = baseHeight - 1;
  for (const [, py] of pts) {
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }

  const totalH = maxY - minY + 1;
  const rows = Array.from({ length: totalH }, () => Array(w).fill(false));
  for (const [px, py] of pts) {
    rows[py - minY][px] = true;
  }
  return { w, y0: minY, rows };
}

function populateVietnameseGlyphs(glyphMap, baseHeight, isBig) {
  // Lowercase Đ already maps via 'đ'.toUpperCase() === 'Đ', add explicit key too for O(1) lookup
  if (glyphMap["Đ"]) glyphMap["đ"] = glyphMap["Đ"];

  for (const ch of VN_CHARS_UPPER) {
    if (glyphMap[ch]) continue;
    const nfd = ch.normalize("NFD");
    const baseChar = nfd[0];
    const baseGlyph = glyphMap[baseChar];
    if (!baseGlyph) continue;

    let baseShape = null;
    let tone = null;
    for (let i = 1; i < nfd.length; i++) {
      const m = nfd[i];
      baseShape = baseShape ?? mapBaseShape(m);
      tone = tone ?? mapToneName(m);
    }

    const composed = composeVietnameseGlyph(baseGlyph, baseHeight, baseShape, tone, isBig);
    glyphMap[ch] = composed;
    glyphMap[ch.toLowerCase()] = composed;
  }
}

const miniGlyphs = build(MINI, 5);
const bigGlyphs = build(BIG, 7);
populateVietnameseGlyphs(miniGlyphs, 5, false);
populateVietnameseGlyphs(bigGlyphs, 7, true);

export const FONTS = {
  mini: { h: 5, space: 2, gap: 1, glyphs: miniGlyphs },
  big: { h: 7, space: 3, gap: 1, glyphs: bigGlyphs },
};

function isPureAscii(str) {
  for (let i = 0; i < str.length; i++) {
    if (str.charCodeAt(i) > 127) return false;
  }
  return true;
}

function normalizeTextForRaster(str) {
  const s = String(str);
  return isPureAscii(s) ? s : s.normalize("NFC");
}

function lookupGlyph(F, ch) {
  let g = F.glyphs[ch];
  if (g) return g;
  const upper = ch.toUpperCase();
  g = F.glyphs[upper];
  if (g) return g;
  // Fallback for decomposed or rare Latin extended chars: strip combining marks after NFD
  const base = ch.normalize("NFD")[0]?.toUpperCase();
  return base ? F.glyphs[base] : undefined;
}

/** Width in font pixels of a string (before scaling). */
export function textWidth(str, font = "mini") {
  const F = FONTS[font] ?? FONTS.mini;
  const s = normalizeTextForRaster(str);
  let w = 0;
  for (const ch of s) {
    if (ch >= "\u0300" && ch <= "\u036f") continue;
    const g = lookupGlyph(F, ch);
    w += (g ? g.w : F.space) + F.gap;
  }
  return Math.max(0, w - F.gap);
}

/** Calls plot(x, y) for every inked font pixel of str, with the cap top-left of the text at (0, 0). */
export function rasterText(str, font, plot) {
  const F = FONTS[font] ?? FONTS.mini;
  const s = normalizeTextForRaster(str);
  let x = 0;
  for (const ch of s) {
    if (ch >= "\u0300" && ch <= "\u036f") continue;
    const g = lookupGlyph(F, ch);
    if (!g) {
      x += F.space + F.gap;
      continue;
    }
    const y0 = g.y0 ?? 0;
    const rows = g.rows;
    const h = rows.length;
    for (let r = 0; r < h; r++) {
      const row = rows[r];
      const gy = y0 + r;
      for (let c = 0; c < g.w; c++) {
        if (row[c]) plot(x + c, gy);
      }
    }
    x += g.w + F.gap;
  }
}
