// Two pixel fonts: "mini" (3x5) for small numbers and tags, "big" (5x7) for words like LEVEL UP.
// Glyphs are trimmed to their inked columns, so text sets proportionally (an I is narrower than an M).
// Extended with full Vietnamese NFC/NFD diacritics (Ă, Â, Đ, Ê, Ô, Ơ, Ư + all 5 tone marks).

const MINI = {
  A: ".#.|#.#|###|#.#|#.#", B: "##.|#.#|##.|#.#|##.", C: ".##|#..|#..|#..|.##", D: "##.|#.#|#.#|#.#|##.",
  Đ: ".##.|.#.#|###.|.#.#|.##.",
  E: "###|#..|##.|#..|###", F: "###|#..|##.|#..|#..", G: ".##|#..|#.#|#.#|.##", H: "#.#|#.#|###|#.#|#.#",
  I: "###|.#.|.#.|.#.|###", J: "..#|..#|..#|#.#|.#.", K: "#.#|#.#|##.|#.#|#.#", L: "#..|#..|#..|#..|###",
  M: "#.#|###|###|#.#|#.#", N: "##.|#.#|#.#|#.#|#.#", O: ".#.|#.#|#.#|#.#|.#.", P: "##.|#.#|##.|#..|#..",
  Q: ".#.|#.#|#.#|##.|.##", R: "##.|#.#|##.|#.#|#.#", S: ".##|#..|.#.|..#|##.", T: "###|.#.|.#.|.#.|.#.",
  U: "#.#|#.#|#.#|#.#|###", V: "#.#|#.#|#.#|#.#|.#.", W: "#.#|#.#|###|###|#.#", X: "#.#|#.#|.#.|#.#|#.#",
  Y: "#.#|#.#|.#.|.#.|.#.", Z: "###|..#|.#.|#..|###",
  0: "###|#.#|#.#|#.#|###", 1: ".#.|##.|.#.|.#.|###", 2: "##.|..#|.#.|#..|###", 3: "##.|..#|.#.|..#|##.",
  4: "#.#|#.#|###|..#|..#", 5: "###|#..|##.|..#|##.", 6: ".##|#..|###|#.#|###", 7: "###|..#|.#.|.#.|.#.",
  8: "###|#.#|###|#.#|###", 9: "###|#.#|###|..#|##.",
  "+": "...|.#.|###|.#.|...", "-": "...|...|###|...|...", "!": "#|#|#|.|#", "?": "##.|..#|.#.|...|.#.",
  ".": ".|.|.|.|#", ",": "..|..|..|.#|#.", ":": ".|#|.|#|.", "/": "..#|..#|.#.|#..|#..",
  "%": "#.#|..#|.#.|#..|#.#", x: "...|#.#|.#.|#.#|...", "*": "#.#|.#.|#.#|...|...", "'": "#|#|.|.|.",
  "(": ".#|#.|#.|#.|.#", ")": "#.|.#|.#|.#|#.", "[": "##|#.|#.|#.|##", "]": "##|.#|.#|.#|##",
  "<": "..#|.#.|#..|.#.|..#", ">": "#..|.#.|..#|.#.|#..",
  "=": "...|###|...|###|...", _: "...|...|...|...|###", "#": "#.#|###|#.#|###|#.#",
  "·": ".|.|#|.|.", "—": "...|...|###|...|...", "–": "...|...|###|...|...",
};

const BIG = {
  A: ".###.|#...#|#...#|#####|#...#|#...#|#...#", B: "####.|#...#|#...#|####.|#...#|#...#|####.",
  C: ".###.|#...#|#....|#....|#....|#...#|.###.", D: "####.|#...#|#...#|#...#|#...#|#...#|####.",
  Đ: ".####.|.#...#|.#...#|####.#|.#...#|.#...#|.####.",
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
  "·": ".|.|.|#|.|.|.", "—": "....|....|....|####|....|....|....", "–": "....|....|....|####|....|....|....",
};

const COMBINING_RE = /^[\u0300-\u036f]$/;
const VN_SHAPE_MARKS = new Set(["\u0302", "\u0306", "\u031B"]); // circumflex, breve, horn
const VN_TONE_MARKS = new Set(["\u0300", "\u0301", "\u0303", "\u0309", "\u0323"]); // grave, acute, tilde, hook, dot-below

function build(table, h) {
  const out = {};
  for (const [ch, src] of Object.entries(table)) {
    const rows = src.split("|");
    out[ch] = { w: rows[0].length, rows: rows.map((r) => [...r].map((c) => c === "#")) };
    if (rows.length !== h) throw new Error(`glyph ${ch} has ${rows.length} rows, expected ${h}`);
  }
  return out;
}

export const FONTS = {
  mini: { h: 5, space: 2, gap: 1, glyphs: build(MINI, 5) },
  big: { h: 7, space: 3, gap: 1, glyphs: build(BIG, 7) },
};

function parseClusters(str) {
  const norm = String(str).normalize("NFD");
  const clusters = [];
  for (const ch of norm) {
    if (COMBINING_RE.test(ch)) {
      if (clusters.length > 0) {
        clusters[clusters.length - 1].marks.push(ch);
      }
    } else {
      clusters.push({ base: ch, marks: [] });
    }
  }
  return clusters;
}

function resolveBaseGlyph(F, ch) {
  if (ch === "đ" || ch === "Đ") return F.glyphs["Đ"];
  return F.glyphs[ch] ?? F.glyphs[ch.toUpperCase()];
}

function clusterWidth(F, baseGlyph, marks) {
  if (!baseGlyph) return F.space;
  return baseGlyph.w + (marks.includes("\u031B") ? 1 : 0);
}

function plotDiacriticMark(mark, baseW, F, x, plot, hasShape) {
  const cx = Math.floor(baseW / 2);
  if (mark === "\u0323") {
    // Dot-below with clean 1px gap below base glyph
    plot(x + cx, F.h + 1);
    if (F.h >= 7 && cx + 1 < baseW) plot(x + cx + 1, F.h + 1);
    return;
  }
  if (mark === "\u031B") {
    // Horn on top-right of O / U
    plot(x + baseW, -1);
    plot(x + baseW, 0);
    return;
  }
  if (mark === "\u0302") {
    // Circumflex (Â, Ê, Ô)
    plot(x + cx, -2);
    plot(x + Math.max(0, cx - 1), -1);
    plot(x + Math.min(baseW - 1, cx + 1), -1);
    return;
  }
  if (mark === "\u0306") {
    // Breve (Ă)
    plot(x + Math.max(0, cx - 1), -2);
    plot(x + Math.min(baseW - 1, cx + 1), -2);
    plot(x + cx, -1);
    return;
  }
  // Upper tone marks: acute, grave, hook, tilde
  if (!hasShape) {
    if (mark === "\u0301") {
      plot(x + cx, -2);
      plot(x + Math.min(baseW, cx + 1), -3);
    } else if (mark === "\u0300") {
      plot(x + cx, -2);
      plot(x + Math.max(0, cx - 1), -3);
    } else if (mark === "\u0309") {
      plot(x + Math.max(0, cx - 1), -3);
      plot(x + cx, -3);
      plot(x + cx, -2);
    } else if (mark === "\u0303") {
      plot(x + Math.max(0, cx - 1), -2);
      plot(x + cx, -3);
      plot(x + Math.min(baseW - 1, cx + 1), -2);
    }
  } else {
    // Stacked above circumflex/breve cleanly without spilling past glyph bounds
    if (mark === "\u0301") {
      plot(x + cx, -3);
      plot(x + Math.min(baseW - 1, cx + 1), -4);
    } else if (mark === "\u0300") {
      plot(x + cx, -3);
      plot(x + Math.max(0, cx - 1), -4);
    } else if (mark === "\u0309") {
      plot(x + cx, -4);
      plot(x + Math.min(baseW - 1, cx + 1), -4);
      plot(x + Math.min(baseW - 1, cx + 1), -3);
    } else if (mark === "\u0303") {
      plot(x + Math.max(0, cx - 1), -3);
      plot(x + cx, -4);
      plot(x + Math.min(baseW - 1, cx + 1), -3);
    }
  }
}

/** Width in font pixels of a string (before scaling). */
export function textWidth(str, font = "mini") {
  const F = FONTS[font];
  const clusters = parseClusters(str);
  let w = 0;
  for (const { base, marks } of clusters) {
    const g = resolveBaseGlyph(F, base);
    w += clusterWidth(F, g, marks) + F.gap;
  }
  return Math.max(0, w - F.gap);
}

/** Calls plot(x, y) for every inked font pixel of str, with the top-left of the text at (0, 0). */
export function rasterText(str, font, plot) {
  const F = FONTS[font];
  const clusters = parseClusters(str);
  let x = 0;
  for (const { base, marks } of clusters) {
    const g = resolveBaseGlyph(F, base);
    if (!g) {
      x += F.space + F.gap;
      continue;
    }
    for (let r = 0; r < F.h; r++) for (let c = 0; c < g.w; c++) if (g.rows[r][c]) plot(x + c, r);
    const hasCapShape = marks.includes("\u0302") || marks.includes("\u0306");
    for (const mark of marks) {
      if (VN_SHAPE_MARKS.has(mark)) {
        plotDiacriticMark(mark, g.w, F, x, plot, false);
      }
    }
    for (const mark of marks) {
      if (VN_TONE_MARKS.has(mark)) {
        plotDiacriticMark(mark, g.w, F, x, plot, hasCapShape);
      }
    }
    x += clusterWidth(F, g, marks) + F.gap;
  }
}
