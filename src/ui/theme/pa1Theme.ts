import "./pa1Theme.css";

/** Supported accessibility UI font scales (`--ui-font-scale`). */
export type Pa1FontScale = 1 | 1.12 | 1.25;

export const PA1_FONT_SCALES: readonly Pa1FontScale[] = [1, 1.12, 1.25];

/**
 * Mandatory Vietnamese diacritic verification string from `docs/ART_STYLE.md §3.1`.
 * Every SIL OFL 1.1 UI & pixel font in G3 must render 100% of these glyphs without fallback.
 */
export const VN_DIACRITIC_TEST_STRING =
  "Lữ Khách Vệ Binh Lăng Kính · Kỹ Sư Mạch Sáng · Ước Mơ Phục Hồi Thế Giới Vô Sắc — đ/Đ, ư, ơ, ễ, ặ, ữ, ợ, ẫ, ệ, ả, ể, ỉ, ỏ, ủ, ỷ, ạ, ẹ, ị, ọ, ụ, ỵ";

export const PA1_FONT_SPEC = {
  pixel: {
    cssVar: "--pa1-font-pixel",
    family: '"VT323", "PixTel Digits", monospace',
    packageName: "@fontsource/vt323",
    license: "SIL OFL 1.1",
    minSizePx: 15,
    usage: "Tiêu đề Modal/Hero, Keycap [LMB]/[E]/[Q]/[SPACE], Tên Boss, Chỉ số HP/XP/Vàng",
  },
  ui: {
    cssVar: "--pa1-font-ui",
    family: '"Be Vietnam Pro", system-ui, -apple-system, sans-serif',
    packageName: "@fontsource/be-vietnam-pro",
    license: "SIL OFL 1.1",
    minBodySizePx: 13,
    minBadgeSizePx: 11.5,
    usage: "Thân văn bản, Tooltip 4 tầng, Hội thoại NPC, Nhật ký & Chat",
  },
  legacyBroken: {
    family: '"Pixelify Sans Variable", system-ui, sans-serif',
    packageName: "@fontsource-variable/pixelify-sans",
    defect: "Thiếu 92/134 ký tự tiếng Việt (U+1E00–U+1EFF), gây nhảy font hệ thống giữa từ",
  },
} as const;

/**
 * PA-A Warm 16-Bit Wood-Bronze-Stone Prism Token Table.
 * Mirrors CSS custom properties in `pa1Theme.css` for Canvas, SVG, DOM & audits.
 */
export const PA1_THEME_TOKENS = {
  surface: {
    bgDeep: "#0b0a14",
    stoneBg: "#151424",
    stoneBg2: "#1d1c30",
    woodDark: "#231811",
    woodMid: "#3d2817",
    woodHi: "#5c3b20",
    inkDark: "#07060d",
  },
  frame: {
    bronzeDark: "#784d22",
    bronzeMid: "#b88437",
    bronzeHi: "#e8c86a",
    prismCyan: "#4be8ff",
    prismGold: "#ffe066",
    prismGreen: "#44ee88",
    prismRed: "#ff3b5c",
    prismRedText: "#ff6b85",
    prismPurple: "#c084fc",
  },
  text: {
    main: "#edf2ff",
    dim: "#aab4cf",
    muted: "#8492c4", // Upgraded from G0 legacy #6d78a0 (4.19:1 FAIL -> 5.95:1 PASS AA)
    legacyMuted: "#6d78a0",
    voidBadgeBg: "#2d164d",
    voidBadgeFg: "#f0ccff",
  },
  touch: {
    minHitboxPx: 44,
    atkBtnPx: 88,
    arcBtnW: 62,
    arcBtnH: 54,
    interactBtnW: 54,
    interactBtnH: 48,
  },
} as const;

export interface ContrastAuditEntry {
  id: string;
  label: string;
  fg: string;
  bg: string;
  ratio: number;
  passesAA: boolean;
  passesAAA: boolean;
  note: string;
}

function channelToLinear(byte: number): number {
  const s = byte / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** Parses `#RRGGBB` into relative luminance per W3C WCAG 2.1. */
export function getRelativeLuminance(hex: string): number {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length !== 6) return 0;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

/** Computes exact WCAG 2.1 contrast ratio (`1..21`) between two `#RRGGBB` colors. */
export function computeContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = getRelativeLuminance(fgHex);
  const l2 = getRelativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

function makeAuditEntry(
  id: string,
  label: string,
  fg: string,
  bg: string,
  note: string
): ContrastAuditEntry {
  const ratio = computeContrastRatio(fg, bg);
  return {
    id,
    label,
    fg,
    bg,
    ratio,
    passesAA: ratio >= 4.5,
    passesAAA: ratio >= 7.0,
    note,
  };
}

/** Audited contrast pairs comparing G0 legacy failure vs G3 PA-A compliant tokens. */
export const PA1_CONTRAST_AUDIT: readonly ContrastAuditEntry[] = [
  makeAuditEntry(
    "legacy-muted",
    "G0 Legacy Muted (#6d78a0 / #151424)",
    PA1_THEME_TOKENS.text.legacyMuted,
    PA1_THEME_TOKENS.surface.stoneBg,
    "FAIL AA (4.19:1) — Gây mờ dấu phân cách trạng thái HUD.ts:375"
  ),
  makeAuditEntry(
    "pa1-muted-stone",
    "G3 PA-A Muted (#8492c4 / #151424)",
    PA1_THEME_TOKENS.text.muted,
    PA1_THEME_TOKENS.surface.stoneBg,
    "PASS AA (5.95:1) — Nâng từ #6d78a0 cho phụ chú & đường phân cách"
  ),
  makeAuditEntry(
    "pa1-muted-stone2",
    "G3 PA-A Muted (#8492c4 / #1d1c30)",
    PA1_THEME_TOKENS.text.muted,
    PA1_THEME_TOKENS.surface.stoneBg2,
    "PASS AA (5.46:1) — Đạt chuẩn trên nền panel cấp 2"
  ),
  makeAuditEntry(
    "pa1-dim",
    "G3 PA-A Dim (#aab4cf / #151424)",
    PA1_THEME_TOKENS.text.dim,
    PA1_THEME_TOKENS.surface.stoneBg,
    "PASS AAA (8.76:1) — Phụ đề, gợi ý & thông số phụ"
  ),
  makeAuditEntry(
    "pa1-main",
    "G3 PA-A Main (#edf2ff / #151424)",
    PA1_THEME_TOKENS.text.main,
    PA1_THEME_TOKENS.surface.stoneBg,
    "PASS AAA (16.20:1) — Văn bản chính & nội dung Tooltip"
  ),
  makeAuditEntry(
    "pa1-gold",
    "G3 PA-A Gold (#ffe066 / #151424)",
    PA1_THEME_TOKENS.frame.prismGold,
    PA1_THEME_TOKENS.surface.stoneBg,
    "PASS AAA (13.92:1) — Tiêu đề, Keycap & Huyền Thoại"
  ),
  makeAuditEntry(
    "pa1-cyan",
    "G3 PA-A Cyan (#4be8ff / #151424)",
    PA1_THEME_TOKENS.frame.prismCyan,
    PA1_THEME_TOKENS.surface.stoneBg,
    "PASS AAA (12.34:1) — Nhãn nguyên tố, tiến độ khôi phục"
  ),
  makeAuditEntry(
    "pa1-red-small",
    "G3 PA-A Red Small Text (#ff6b85 / #151424)",
    PA1_THEME_TOKENS.frame.prismRedText,
    PA1_THEME_TOKENS.surface.stoneBg,
    "PASS AA+ (6.65:1) — Cảnh báo chữ nhỏ < 14px"
  ),
];

/** Applies `--ui-font-scale` (`1 | 1.12 | 1.25`) to a target root container. */
export function applyPa1FontScale(target: HTMLElement, scale: Pa1FontScale): void {
  const safeScale: Pa1FontScale = scale === 1.25 ? 1.25 : scale === 1.12 ? 1.12 : 1;
  target.style.setProperty("--ui-font-scale", String(safeScale));
}
