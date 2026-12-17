/**
 * Strict <= 32-color Aethel-16 Dusk & Onboarding Palette + Bayer 4x4 Ordered Dithering.
 * All procedural backgrounds, sprites, and UI elements in Login / Create screens draw from this table.
 */
export const ONBOARDING_PALETTE = {
  inkBlack: "#05040c",
  voidNight: "#0b0917",
  skyDusk1: "#141028",
  skyDusk2: "#22193d",
  skyDusk3: "#382557",
  skyDusk4: "#5c3563",
  skyDusk5: "#8c4b68",
  skyHorizon: "#c46c62",
  skyGlow: "#e89c6b",
  bleachDark: "#242632",
  bleachMid: "#474b5e",
  bleachLight: "#797e94",
  bleachPale: "#b0b5c7",
  restoredGrassDark: "#1b4d3e",
  restoredGrassBright: "#3aa874",
  panelDark: "#141328",
  panelMid: "#1e1d38",
  borderMid: "#4e5b8c",
  borderLight: "#94a8e0",
  textLight: "#edf2ff",
  textMuted: "#b8c4e0",
  goldRivets: "#ffe066",
  fireRed: "#ff5533",
  iceCyan: "#38e8ff",
  natureGreen: "#44ee88",
  voltYellow: "#ffee44",
  windTeal: "#70f0c8",
  quakeAmber: "#ff9933",
  voidViolet: "#b266ff",
  chromaPink: "#ff66c4",
  prismWhite: "#f4f7ff",
  errorCrimson: "#ff4d6d",
} as const;

export const ELEMENT_PILLAR_COLORS: readonly string[] = [
  ONBOARDING_PALETTE.fireRed, // Fire
  ONBOARDING_PALETTE.iceCyan, // Ice
  ONBOARDING_PALETTE.natureGreen, // Nature
  ONBOARDING_PALETTE.voltYellow, // Volt
  ONBOARDING_PALETTE.windTeal, // Wind
  ONBOARDING_PALETTE.quakeAmber, // Quake
  ONBOARDING_PALETTE.voidViolet, // Void
  ONBOARDING_PALETTE.chromaPink, // Chroma
  ONBOARDING_PALETTE.prismWhite, // Prism
];

export const BAYER_4X4: readonly (readonly [number, number, number, number])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const BAYER_BAND_PATTERN_CACHE = new Map<string, CanvasPattern | null>();
const MAX_BAYER_BAND_PATTERNS = 128;

function getBayerBandPattern(
  ctx: CanvasRenderingContext2D,
  level: number,
  color: string,
  step: number
): CanvasPattern | null {
  if (typeof document === "undefined" || typeof ctx.createPattern !== "function") return null;
  const key = `${color}|${step}|${level}`;
  if (BAYER_BAND_PATTERN_CACHE.has(key)) {
    return BAYER_BAND_PATTERN_CACHE.get(key) ?? null;
  }
  if (BAYER_BAND_PATTERN_CACHE.size >= MAX_BAYER_BAND_PATTERNS) {
    BAYER_BAND_PATTERN_CACHE.clear();
  }
  const tile = document.createElement("canvas");
  tile.width = step * 4;
  tile.height = step * 4;
  const tctx = tile.getContext("2d");
  if (!tctx) return null;
  tctx.fillStyle = color;
  for (let by = 0; by < 4; by++) {
    const row = BAYER_4X4[by];
    for (let bx = 0; bx < 4; bx++) {
      if (level > row[bx]) {
        tctx.fillRect(bx * step, by * step, step, step);
      }
    }
  }
  const pat = ctx.createPattern(tile, "repeat");
  BAYER_BAND_PATTERN_CACHE.set(key, pat);
  return pat;
}

/**
 * Draws a crisp Bayer 4x4 ordered-dithered vertical transition between `colorA` (top) and `colorB` (bottom).
 * Zero anti-aliasing or smooth gradient stops. Uses cached 4x4 CanvasPatterns when available for ~20x faster baking.
 */
export function drawBayerDitherBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colorA: string,
  colorB: string,
  pixelSize = 1
): void {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const width = Math.max(0, Math.floor(w));
  const height = Math.max(0, Math.floor(h));
  if (width === 0 || height === 0) return;

  ctx.fillStyle = colorA;
  ctx.fillRect(x0, y0, width, height);

  const step = Math.max(1, Math.floor(pixelSize));

  // Fast pattern-banded path: contiguous rows sharing the same Bayer threshold fill in 1 draw call (<=16 calls total)
  if (typeof document !== "undefined" && typeof ctx.createPattern === "function") {
    ctx.save();
    ctx.translate(x0, y0);
    let runStart = 0;
    let runLevel = -1;
    const flushRun = (endY: number) => {
      if (runLevel <= 0 || endY <= runStart) return;
      if (runLevel >= 16) {
        ctx.fillStyle = colorB;
        ctx.fillRect(0, runStart, width, endY - runStart);
        return;
      }
      const pat = getBayerBandPattern(ctx, runLevel, colorB, step);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, runStart, width, endY - runStart);
      }
    };
    for (let py = 0; py < height; py += step) {
      const t16 = ((py + step * 0.5) / height) * 16;
      const lvl = t16 <= 0 ? 0 : Math.min(16, Math.ceil(t16));
      if (lvl !== runLevel) {
        flushRun(py);
        runStart = py;
        runLevel = lvl;
      }
    }
    flushRun(height);
    ctx.restore();
    return;
  }

  ctx.fillStyle = colorB;
  for (let py = 0; py < height; py += step) {
    const t = (py + step * 0.5) / height;
    const by = Math.floor(py / step) & 3;
    const row = BAYER_4X4[by];
    for (let px = 0; px < width; px += step) {
      const bx = Math.floor(px / step) & 3;
      if (t * 16 > row[bx]) {
        ctx.fillRect(x0 + px, y0 + py, step, step);
      }
    }
  }
}
