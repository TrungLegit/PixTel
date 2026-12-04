export type UiFontScalePreset = "sm" | "md" | "lg";

export const UI_FONT_SCALE_STORAGE_KEY = "pixtel_ui_font_scale_v1";

export const FONT_STACK_SANS =
  '"Be Vietnam Pro", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
export const FONT_STACK_PIXEL =
  '"PixTel Digits", "Pixelify Sans Variable", "Be Vietnam Pro", monospace';

export interface FontScaleDefinition {
  id: UiFontScalePreset;
  scale: number;
  shortLabel: string;
  label: string;
}

export const UI_FONT_SCALE_PRESETS: Record<UiFontScalePreset, FontScaleDefinition> = {
  sm: { id: "sm", scale: 1.0, shortLabel: "Nhỏ 100%", label: "Nhỏ (100%)" },
  md: { id: "md", scale: 1.15, shortLabel: "Vừa 115%", label: "Vừa (115%)" },
  lg: { id: "lg", scale: 1.3, shortLabel: "Lớn 130%", label: "Lớn (130%)" },
};

export interface ScaledFontTokens {
  preset: UiFontScalePreset;
  scale: number;
  fsXs: number;
  fsSm: number;
  fsBase: number;
  fsMd: number;
  fsLg: number;
  fsXl: number;
  fsTitle: number;
}

export const PIXTEL_WCAG_COLOR_PAIRS = [
  { name: "Main text on panel bg", fg: "#edf2ff", bg: "#151424", minRatio: 4.5 },
  { name: "Muted text on panel bg", fg: "#b8c4e0", bg: "#151424", minRatio: 4.5 },
  { name: "Main text on wiki bg", fg: "#edf2ff", bg: "#0e1320", minRatio: 4.5 },
  { name: "Muted text on wiki surface", fg: "#b8c5e2", bg: "#151c30", minRatio: 4.5 },
  { name: "Cyan accent on dark panel", fg: "#4be8ff", bg: "#151424", minRatio: 4.5 },
  { name: "Gold accent on dark panel", fg: "#ffe066", bg: "#151424", minRatio: 4.5 },
  { name: "Green accent on dark panel", fg: "#44ee88", bg: "#151424", minRatio: 4.5 },
  { name: "Badge dark ink on gold", fg: "#141008", bg: "#ffe066", minRatio: 4.5 },
] as const;

/** Snaps any pixel font size to the nearest even integer >= minPx (prevents subpixel/blurry scaling). */
export function snapEvenPx(px: number, minPx = 12): number {
  const safeMin = Math.max(2, Math.ceil(minPx / 2) * 2);
  if (!Number.isFinite(px)) return safeMin;
  return Math.max(safeMin, Math.round(px / 2) * 2);
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : clean.slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
}

function channelRelativeLuminance(channel8Bit: number): number {
  const c = channel8Bit / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Computes WCAG 2.1 contrast ratio between two `#RRGGBB` colors (1.0 .. 21.0). */
export function computeContrastRatio(fgHex: string, bgHex: string): number {
  const [fr, fg, fb] = parseHexColor(fgHex);
  const [br, bg, bb] = parseHexColor(bgHex);
  const l1 =
    0.2126 * channelRelativeLuminance(fr) +
    0.7152 * channelRelativeLuminance(fg) +
    0.0722 * channelRelativeLuminance(fb);
  const l2 =
    0.2126 * channelRelativeLuminance(br) +
    0.7152 * channelRelativeLuminance(bg) +
    0.0722 * channelRelativeLuminance(bb);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function normalizeFontScalePreset(raw: string | null | undefined): UiFontScalePreset {
  if (raw === "md" || raw === "lg" || raw === "sm") return raw;
  return "sm";
}

export function computeScaledFontTokens(preset: UiFontScalePreset): ScaledFontTokens {
  const safePreset = normalizeFontScalePreset(preset);
  const scale = UI_FONT_SCALE_PRESETS[safePreset].scale;
  return {
    preset: safePreset,
    scale,
    fsXs: snapEvenPx(12 * scale, 12),
    fsSm: snapEvenPx(13 * scale, 12),
    fsBase: snapEvenPx(14 * scale, 14),
    fsMd: snapEvenPx(16 * scale, 14),
    fsLg: snapEvenPx(18 * scale, 16),
    fsXl: snapEvenPx(22 * scale, 18),
    fsTitle: snapEvenPx(28 * scale, 22),
  };
}

function getSafeLocalStorage(
  explicitStorage?: Pick<Storage, "getItem" | "setItem"> | null
): Pick<Storage, "getItem" | "setItem"> | null {
  if (explicitStorage) return explicitStorage;
  if (explicitStorage === null) return null;
  try {
    return typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

export function loadUiFontScale(
  explicitStorage?: Pick<Storage, "getItem" | "setItem"> | null
): UiFontScalePreset {
  const store = getSafeLocalStorage(explicitStorage);
  if (!store) return "sm";
  try {
    return normalizeFontScalePreset(store.getItem(UI_FONT_SCALE_STORAGE_KEY));
  } catch {
    return "sm";
  }
}

export function saveUiFontScale(
  preset: UiFontScalePreset,
  explicitStorage?: Pick<Storage, "getItem" | "setItem"> | null
): UiFontScalePreset {
  const safe = normalizeFontScalePreset(preset);
  const store = getSafeLocalStorage(explicitStorage);
  if (store) {
    try {
      store.setItem(UI_FONT_SCALE_STORAGE_KEY, safe);
    } catch {
      // Ignore storage quota / private mode failures gracefully.
    }
  }
  return safe;
}

export function applyUiFontScale(
  preset: UiFontScalePreset,
  doc: Document | undefined = typeof globalThis.document !== "undefined" ? globalThis.document : undefined,
  explicitStorage?: Pick<Storage, "getItem" | "setItem"> | null
): ScaledFontTokens {
  const safe = saveUiFontScale(preset, explicitStorage);
  const tokens = computeScaledFontTokens(safe);
  const rootEl = doc?.documentElement as
    | (HTMLElement & { setAttribute?: (k: string, v: string) => void })
    | undefined;
  if (rootEl) {
    if (typeof rootEl.setAttribute === "function") {
      rootEl.setAttribute("data-font-scale", tokens.preset);
    }
    const styleObj = (rootEl as { style?: { setProperty?: (k: string, v: string) => void } }).style;
    if (styleObj && typeof styleObj.setProperty === "function") {
      styleObj.setProperty("--ui-font-scale", String(tokens.scale));
      styleObj.setProperty("--fs-xs", `${tokens.fsXs}px`);
      styleObj.setProperty("--fs-sm", `${tokens.fsSm}px`);
      styleObj.setProperty("--fs-base", `${tokens.fsBase}px`);
      styleObj.setProperty("--fs-md", `${tokens.fsMd}px`);
      styleObj.setProperty("--fs-lg", `${tokens.fsLg}px`);
      styleObj.setProperty("--fs-xl", `${tokens.fsXl}px`);
      styleObj.setProperty("--fs-title", `${tokens.fsTitle}px`);
    }
  }
  return tokens;
}

/** Folds Vietnamese characters into ASCII base letters so 3x5/5x7 bitmap fonts never drop accented glyphs. */
export function normalizeAsciiPixelFallback(text: string): string {
  return String(text ?? "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export interface OutlinedCanvasTextOptions {
  sizePx?: number;
  minPx?: number;
  weight?: string | number;
  family?: string;
  fillStyle?: string;
  strokeStyle?: string;
  lineWidth?: number;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
}

/** Renders Canvas text at an even pixel size with a crisp dark border for world/UI contrast. */
export function drawOutlinedCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: OutlinedCanvasTextOptions = {}
): void {
  const sizePx = snapEvenPx(opts.sizePx ?? 12, opts.minPx ?? 12);
  const weight = opts.weight ?? 700;
  const family = opts.family ?? FONT_STACK_SANS;
  const lineWidth = Math.max(2, opts.lineWidth ?? 3);

  ctx.save();
  ctx.font = `${weight} ${sizePx}px ${family}`;
  ctx.textAlign = opts.align ?? "center";
  ctx.textBaseline = opts.baseline ?? "alphabetic";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = opts.strokeStyle ?? "#07060d";
  ctx.strokeText(text, Math.round(x), Math.round(y));
  ctx.fillStyle = opts.fillStyle ?? "#edf2ff";
  ctx.fillText(text, Math.round(x), Math.round(y));
  ctx.restore();
}
