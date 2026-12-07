const PC_LOADING_TIPS: readonly string[] = [
  "Nhấn [F] để tương tác với Trụ Sắc Màu...",
  "Nhấn [SPACE] đúng nhịp đòn để kích hoạt Né Sắc Độ...",
  "Giữ chuột trái để Tụ Lực phá Giáp Nhiễu Trắng của Boss...",
  "Mở Bản Đồ [M] để dịch chuyển nhanh tới Điểm Tham Chiếu đã mở...",
];

const MOBILE_LOADING_TIPS: readonly string[] = [
  "Chạm nút [Tương tác] để kích hoạt Trụ Sắc Màu...",
  "Chạm nút [Lướt] đúng nhịp đòn để kích hoạt Né Sắc Độ...",
  "Giữ nút [Đánh] để Tụ Lực phá Giáp Nhiễu Trắng của Boss...",
  "Chạm biểu tượng Bản Đồ để dịch chuyển nhanh tới Điểm Tham Chiếu đã mở...",
];

const LOADING_CANVAS_W = 512;
const LOADING_CANVAS_H = 286;

declare global {
  interface Window {
    __pixtelShowLoading?: (pct?: number, zone?: string, tip?: string) => void;
  }
}

export function isMobileLoadingContext(): boolean {
  if (typeof document !== "undefined") {
    if (document.body?.classList.contains("is-mobile-touch")) return true;
    const mode = document.documentElement?.dataset?.inputMode;
    if (mode === "mobile-touch") return true;
    if (mode === "desktop-mouse") return false;
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      if (window.matchMedia("(pointer: coarse)").matches) return true;
    } catch {
      // Ignore matchMedia errors in headless/DOM mocks
    }
  }
  return false;
}

export function getLoadingTipsForDevice(isMobile = isMobileLoadingContext()): readonly string[] {
  return isMobile ? MOBILE_LOADING_TIPS : PC_LOADING_TIPS;
}

export function getDefaultLoadingTip(isMobile = isMobileLoadingContext()): string {
  return (isMobile ? MOBILE_LOADING_TIPS[0] : PC_LOADING_TIPS[0]) ?? PC_LOADING_TIPS[0];
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function drawPolygonSpans(
  ctx: CanvasRenderingContext2D,
  spans: ReadonlyArray<readonly [number, number, number, number]>,
  color: string
): void {
  ctx.fillStyle = color;
  for (const [x, y, w, h] of spans) {
    ctx.fillRect(x, y, w, h);
  }
}

function drawSmoothSteppedSlope(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  bottomY: number,
  stepW: number,
  color: string,
  wobbleAmp = 0
): void {
  ctx.fillStyle = color;
  const total = Math.max(1, x1 - x0);
  for (let x = x0; x < x1; x += stepW) {
    const t = (x - x0) / total;
    const wave = wobbleAmp ? Math.round(Math.sin(t * Math.PI * 3) * wobbleAmp) : 0;
    const sy = Math.round(y0 + (y1 - y0) * t) + wave;
    if (sy < bottomY) {
      ctx.fillRect(x, sy, Math.min(stepW, x1 - x), bottomY - sy);
    }
  }
}

function drawDetailedEraserGiant(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number
): void {
  const ox = anchorX - 289;
  const oy = anchorY - 10;
  ctx.save();
  ctx.translate(ox, oy);
  drawPolygonSpans(
    ctx,
    [
      [252, 10, 12, 3],
      [260, 12, 22, 4],
      [272, 14, 24, 5],
      [281, 12, 16, 4],
      [279, 16, 20, 12],
      [266, 28, 46, 5],
      [260, 33, 58, 7],
      [256, 40, 66, 12],
      [253, 52, 13, 28],
      [251, 80, 13, 14],
      [312, 52, 13, 28],
      [314, 80, 13, 14],
      [270, 52, 38, 32],
    ],
    "#4b4d52"
  );
  drawPolygonSpans(
    ctx,
    [
      [272, 84, 34, 16],
      [273, 100, 13, 20],
      [292, 100, 13, 20],
    ],
    "#606268"
  );
  drawPolygonSpans(
    ctx,
    [
      [275, 120, 11, 14],
      [292, 120, 11, 14],
    ],
    "#7b7d83"
  );
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(285, 20, 3, 2);
  ctx.fillRect(292, 20, 3, 2);

  ctx.font = "900 18px 'Pixelify Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#34363a";
  ctx.strokeText("THE ERASER", 289, 68);
  ctx.fillStyle = "#9a9ca0";
  ctx.fillText("THE ERASER", 289, 68);
  ctx.restore();
}

function drawDetailedHeroAndGrass(
  ctx: CanvasRenderingContext2D,
  heroOriginX: number,
  heroOriginY: number,
  grassWidth: number,
  bottomY: number
): void {
  const ox = heroOriginX - 56;
  const oy = heroOriginY - 72;
  ctx.save();
  ctx.translate(ox, oy);
  drawPolygonSpans(
    ctx,
    [
      [102, 72, 34, 4],
      [96, 76, 44, 6],
      [92, 82, 50, 20],
      [96, 102, 46, 14],
      [84, 114, 60, 12],
      [78, 126, 70, 18],
      [72, 144, 78, 22],
      [64, 166, 90, 20],
      [56, 186, 98, 16],
      [66, 202, 84, 10],
      [108, 212, 38, 56],
    ],
    "#151417"
  );
  drawPolygonSpans(
    ctx,
    [
      [104, 76, 30, 6],
      [98, 82, 38, 16],
      [98, 98, 30, 12],
    ],
    "#634836"
  );
  drawPolygonSpans(
    ctx,
    [
      [108, 78, 16, 4],
      [102, 84, 18, 6],
      [114, 92, 12, 6],
    ],
    "#7f5e47"
  );
  ctx.fillStyle = "#453123";
  ctx.fillRect(98, 96, 22, 12);
  ctx.fillStyle = "#d9a77e";
  ctx.fillRect(130, 94, 10, 14);
  ctx.fillStyle = "#b5825d";
  ctx.fillRect(130, 104, 8, 6);
  drawPolygonSpans(
    ctx,
    [
      [88, 116, 48, 8],
      [84, 124, 54, 10],
    ],
    "#626770"
  );
  ctx.fillStyle = "#7c828c";
  ctx.fillRect(92, 118, 36, 4);
  ctx.fillStyle = "#484c53";
  ctx.fillRect(88, 128, 42, 6);
  drawPolygonSpans(
    ctx,
    [
      [80, 134, 44, 16],
      [74, 150, 48, 18],
      [68, 168, 52, 18],
      [60, 186, 56, 14],
      [74, 200, 32, 6],
    ],
    "#282a30"
  );
  drawPolygonSpans(
    ctx,
    [
      [92, 138, 10, 26],
      [84, 158, 10, 28],
      [72, 178, 12, 20],
      [108, 148, 8, 34],
    ],
    "#3a3d45"
  );
  drawPolygonSpans(
    ctx,
    [
      [126, 124, 18, 12],
      [128, 136, 18, 8],
    ],
    "#757a83"
  );
  ctx.fillStyle = "#9da3ad";
  ctx.fillRect(130, 126, 12, 4);
  ctx.fillStyle = "#6bb6c9";
  ctx.fillRect(134, 144, 14, 18);
  ctx.fillStyle = "#498a9c";
  ctx.fillRect(134, 154, 10, 8);
  ctx.fillStyle = "#6b3e2b";
  ctx.fillRect(138, 162, 14, 18);
  ctx.fillStyle = "#d3a17a";
  ctx.fillRect(142, 180, 10, 12);
  ctx.fillStyle = "#5c3626";
  ctx.fillRect(122, 176, 16, 20);
  ctx.fillStyle = "#262932";
  ctx.fillRect(112, 204, 18, 64);
  ctx.fillRect(132, 204, 10, 64);
  ctx.restore();

  // Foreground tall spiky grass
  for (let gx = 0; gx < grassWidth; gx += 6) {
    const t = gx / Math.max(1, grassWidth);
    const baseH = Math.round(52 * (1 - t * 0.72) + ((gx * 7) % 18));
    ctx.fillStyle = "#141518";
    ctx.fillRect(gx, bottomY - baseH, 3, baseH);
    ctx.fillRect(gx + 3, bottomY - Math.max(12, baseH - 10), 3, Math.max(12, baseH - 10));
    ctx.fillStyle = "#26282d";
    ctx.fillRect(gx + 1, bottomY - baseH, 1, Math.round(baseH * 0.55));
  }
}

export function paintLoadingMockupScene(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.imageSmoothingEnabled = false;

  ctx.save();
  ctx.scale(w / 480, h / 270);

  // 1. Bleached overcast sky with diagonally swept cloud strata
  ctx.fillStyle = "#b9bab8";
  ctx.fillRect(0, 0, 480, 152);
  ctx.fillStyle = "#c8c9c7";
  ctx.fillRect(0, 88, 480, 66);

  ctx.fillStyle = "#929498";
  for (let x = 0; x < 236; x += 3) {
    const edgeY = Math.max(0, Math.round(62 - (x / 236) * 62 + Math.sin(x * 0.08) * 5));
    if (edgeY > 0) ctx.fillRect(x, 0, 3, edgeY);
  }
  ctx.fillStyle = "#7e8085";
  for (let x = 0; x < 176; x += 3) {
    const edgeY = Math.max(0, Math.round(38 - (x / 176) * 38 + Math.cos(x * 0.09) * 4));
    if (edgeY > 0) ctx.fillRect(x, 0, 3, edgeY);
  }
  ctx.fillStyle = "#929498";
  for (let x = 250; x < 480; x += 3) {
    const t = (x - 250) / (480 - 250);
    const edgeY = Math.max(0, Math.round(t * 68 + Math.sin(t * 9) * 5));
    if (edgeY > 0) ctx.fillRect(x, 0, 3, edgeY);
  }
  ctx.fillStyle = "#7e8085";
  for (let x = 316; x < 480; x += 3) {
    const t = (x - 316) / (480 - 316);
    const edgeY = Math.max(0, Math.round(t * 42 + Math.cos(t * 7) * 4));
    if (edgeY > 0) ctx.fillRect(x, 0, 3, edgeY);
  }
  drawPolygonSpans(
    ctx,
    [
      [0, 62, 64, 5],
      [18, 67, 88, 5],
      [52, 72, 92, 5],
      [96, 77, 84, 4],
      [352, 64, 128, 5],
      [328, 69, 124, 5],
      [310, 74, 96, 4],
    ],
    "#8e9094"
  );

  // 2. Colossal shadowy silhouette of THE ERASER looming over the horizon
  drawDetailedEraserGiant(ctx, 289, 10);

  // 3. Smooth rolling greyscale mountain ridges & valley slopes
  drawSmoothSteppedSlope(ctx, 290, 396, 134, 108, 152, 3, "#74767c", 2);
  drawSmoothSteppedSlope(ctx, 396, 480, 108, 128, 152, 3, "#74767c", 2);
  drawSmoothSteppedSlope(ctx, 180, 295, 140, 128, 154, 4, "#74767c", 2);
  drawSmoothSteppedSlope(ctx, 0, 210, 120, 148, 178, 3, "#5e6065", 2);
  drawSmoothSteppedSlope(ctx, 0, 232, 140, 168, 190, 3, "#4c4e52", 2);
  drawSmoothSteppedSlope(ctx, 170, 254, 168, 148, 178, 4, "#a6a8aa", 2);

  // 4. Restored lime-green meadow patch
  drawSmoothSteppedSlope(ctx, 214, 480, 164, 140, 180, 3, "#9ab939", 2);
  ctx.fillStyle = "#b4cf4d";
  for (let x = 236; x < 480; x += 4) {
    const t = (x - 236) / (480 - 236);
    const sy = Math.round(164 - t * 22 + Math.sin(t * 6) * 2);
    ctx.fillRect(x, sy, 4, 5);
  }
  drawSmoothSteppedSlope(ctx, 218, 480, 174, 156, 186, 4, "#7e9a2a", 2);

  // 5. Dark foreground slopes
  drawSmoothSteppedSlope(ctx, 0, 260, 174, 192, 234, 4, "#44464a", 2);
  drawSmoothSteppedSlope(ctx, 260, 480, 192, 162, 234, 4, "#44464a", 2);
  drawSmoothSteppedSlope(ctx, 0, 280, 196, 206, 250, 4, "#303236", 2);
  drawSmoothSteppedSlope(ctx, 280, 480, 206, 184, 250, 4, "#303236", 2);
  ctx.fillStyle = "#202226";
  ctx.fillRect(0, 224, 480, 46);

  // 6-7. Detailed foreground back-view hero & spiky grass
  drawDetailedHeroAndGrass(ctx, 56, 72, 228, 270);
  ctx.restore();
}

interface TipSpark {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
}

const SPARK_COLORS = ["#ffffff", "#fff7b8", "#ffd86b", "#ffaa33"] as const;
const FOG_BANDS: ReadonlyArray<{ yFrac: number; h: number; w: number; speed: number; alpha: number; phase: number }> = [
  { yFrac: 0.30, h: 4, w: 120, speed: 10, alpha: 0.12, phase: 0 },
  { yFrac: 0.42, h: 5, w: 156, speed: -14, alpha: 0.14, phase: 110 },
  { yFrac: 0.52, h: 4, w: 132, speed: 18, alpha: 0.11, phase: 240 },
  { yFrac: 0.61, h: 6, w: 170, speed: 12, alpha: 0.13, phase: 65 },
  { yFrac: 0.69, h: 4, w: 144, speed: -16, alpha: 0.10, phase: 310 },
];

let loadingHookInstalled = false;
let loadingBgProbe: HTMLImageElement | null = null;
let loadingBgLoaded = false;
let loadingVfxRaf = 0;
let loadingVfxLastNow = 0;
let loadingVfxTime = 0;
let loadingTipTimer: ReturnType<typeof setInterval> | null = null;
let loadingPctCurrent = 67;
let loadingPctDisplay = 67;
let sparkSpawnAccum = 0;
let sparkSeed = 17;

/** 2x crisp backing scale (1024x572 HD pixel buffer on landscape) for razor-sharp edges on Retina/1080p screens. */
const LOADING_RENDER_SCALE = 2;

let loadingStaticBake: HTMLCanvasElement | null = null;
let loadingStaticBakeKey = "";
let eraserAuraBake: HTMLCanvasElement | null = null;
let cachedCanvasRect: { left: number; top: number; width: number; height: number } | null = null;
let cachedTrackRect: { left: number; top: number; width: number; height: number } | null = null;
let loadingResizeBound = false;

const tipSparks: TipSpark[] = Array.from({ length: 20 }, () => ({
  active: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  age: 0,
  life: 0.5,
  size: 1,
  color: "#fff7b8",
}));

function nextSparkRand(): number {
  sparkSeed = (sparkSeed * 1664525 + 1013904223) >>> 0;
  return sparkSeed / 4294967296;
}

function invalidateLoadingLayoutCache(): void {
  cachedCanvasRect = null;
  cachedTrackRect = null;
}

function refreshLoadingLayoutCache(canvas: HTMLCanvasElement): void {
  const cRect = canvas.getBoundingClientRect?.();
  if (cRect && cRect.width > 0 && cRect.height > 0) {
    cachedCanvasRect = { left: cRect.left, top: cRect.top, width: cRect.width, height: cRect.height };
  }
  const fillEl = document.getElementById("loading-bar-fill");
  const trackEl = fillEl?.parentElement;
  const tRect = trackEl?.getBoundingClientRect?.();
  if (tRect && tRect.width > 0 && tRect.height > 0) {
    cachedTrackRect = { left: tRect.left, top: tRect.top, width: tRect.width, height: tRect.height };
  }
}

function getEraserAuraCanvas(): HTMLCanvasElement | null {
  if (eraserAuraBake) return eraserAuraBake;
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 128;
  const gctx = cv.getContext("2d");
  if (!gctx) return null;
  const grad = gctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  grad.addColorStop(0, "rgba(18, 19, 28, 0.24)");
  grad.addColorStop(0.55, "rgba(18, 19, 28, 0.10)");
  grad.addColorStop(1, "rgba(18, 19, 28, 0)");
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 128, 128);
  eraserAuraBake = cv;
  return eraserAuraBake;
}

function getStaticSceneBake(logicalW: number, logicalH: number, isPortrait: boolean): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const key = `${logicalW}x${logicalH}:${isPortrait ? "p" : "l"}`;
  if (loadingStaticBake && loadingStaticBakeKey === key) return loadingStaticBake;
  const cv = document.createElement("canvas");
  cv.width = logicalW;
  cv.height = logicalH;
  const bctx = cv.getContext("2d");
  if (!bctx) return null;
  bctx.imageSmoothingEnabled = false;
  if (isPortrait) {
    paintPortraitLoadingScene(bctx, logicalW, logicalH);
  } else {
    paintLoadingMockupScene(cv);
  }
  loadingStaticBake = cv;
  loadingStaticBakeKey = key;
  return loadingStaticBake;
}

function ensureLoadingBgProbe(): void {
  if (typeof Image === "undefined" || loadingBgProbe) return;
  loadingBgProbe = new Image();
  loadingBgProbe.onload = () => {
    loadingBgLoaded = loadingBgProbe !== null && loadingBgProbe.naturalWidth > 0;
  };
  loadingBgProbe.onerror = () => {
    loadingBgLoaded = false;
  };
  loadingBgProbe.src = "./ui/loading_bg.png";
}

function mapRefNormToLogical(nx: number, ny: number, lw: number, lh: number): { x: number; y: number } {
  const rect = cachedCanvasRect;
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    return { x: nx * lw, y: ny * lh };
  }
  const viewRatio = rect.width / rect.height;
  const refRatio = 1024 / 571;
  if (Math.abs(viewRatio - refRatio) > 0.28) {
    const scale = Math.max(rect.width / 1024, rect.height / 571);
    const drawnW = 1024 * scale;
    const drawnH = 571 * scale;
    const offX = (rect.width - drawnW) * 0.52;
    const offY = (rect.height - drawnH) * 0.5;
    const domX = nx * drawnW + offX;
    const domY = ny * drawnH + offY;
    return {
      x: (domX / rect.width) * lw,
      y: (domY / rect.height) * lh,
    };
  }
  return { x: nx * lw, y: ny * lh };
}

function resolveProgressTipLogicalCoords(lw: number, lh: number, pct: number): { x: number; y: number } {
  const cRect = cachedCanvasRect;
  const tRect = cachedTrackRect;
  if (cRect && tRect && cRect.width > 0 && cRect.height > 0 && tRect.width > 0) {
    const tipDomX = tRect.left + tRect.width * (pct / 100);
    const tipDomY = tRect.top + tRect.height * 0.5;
    return {
      x: ((tipDomX - cRect.left) / cRect.width) * lw,
      y: ((tipDomY - cRect.top) / cRect.height) * lh,
    };
  }
  const normX = 0.2148 + (0.8008 - 0.2148) * (pct / 100);
  return { x: normX * lw, y: 0.862 * lh };
}

function paintPortraitLoadingScene(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.imageSmoothingEnabled = false;
  // 1. Overcast grey sky bands
  ctx.fillStyle = "#b9bab8";
  ctx.fillRect(0, 0, w, Math.round(h * 0.54));
  ctx.fillStyle = "#929498";
  for (let x = 0; x < w; x += 4) {
    const cloudH = Math.round(h * 0.09 + Math.sin(x * 0.06) * 6);
    ctx.fillRect(x, 0, 4, cloudH);
  }
  ctx.fillStyle = "#c8c9c7";
  ctx.fillRect(0, Math.round(h * 0.34), w, Math.round(h * 0.20));

  // 2. Centered colossal silhouette of THE ERASER (shared multi-span silhouette)
  const ex = Math.round(w * 0.58);
  const ey = Math.round(h * 0.13);
  drawDetailedEraserGiant(ctx, ex, ey);

  // 3. Grey valley hills & restored lime-green meadow strip
  const mTop = Math.round(h * 0.50);
  drawSmoothSteppedSlope(ctx, 0, w, mTop + 6, mTop - 10, Math.round(h * 0.65), 4, "#74767c", 2);
  drawSmoothSteppedSlope(ctx, Math.round(w * 0.35), w, Math.round(h * 0.58), Math.round(h * 0.54), Math.round(h * 0.67), 4, "#9ab939", 2);
  drawSmoothSteppedSlope(ctx, 0, w, Math.round(h * 0.64), Math.round(h * 0.60), Math.round(h * 0.78), 4, "#44464a", 2);
  drawSmoothSteppedSlope(ctx, 0, w, Math.round(h * 0.72), Math.round(h * 0.68), h, 4, "#24262b", 2);

  // 4. Detailed back-view cloaked hero & spiky grass blades
  const hx = 10;
  const hy = Math.round(h * 0.54);
  drawDetailedHeroAndGrass(ctx, hx, hy, Math.round(w * 0.55), h);
}

function renderLoadingVfxFrame(canvas: HTMLCanvasElement, dt: number): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (!cachedCanvasRect) {
    refreshLoadingLayoutCache(canvas);
  }
  const cRect = cachedCanvasRect;
  const isPortrait = Boolean(cRect && cRect.width > 0 && cRect.height > cRect.width * 1.05);
  const logicalW = isPortrait ? 256 : LOADING_CANVAS_W;
  const logicalH = isPortrait && cRect
    ? Math.max(320, Math.round((256 * cRect.height) / cRect.width))
    : LOADING_CANVAS_H;

  const backingW = logicalW * LOADING_RENDER_SCALE;
  const backingH = logicalH * LOADING_RENDER_SCALE;
  if (canvas.width !== backingW || canvas.height !== backingH) {
    canvas.width = backingW;
    canvas.height = backingH;
  }

  // Smooth 60fps progress bar easing toward loadingPctCurrent
  const diff = loadingPctCurrent - loadingPctDisplay;
  if (Math.abs(diff) > 0.05) {
    loadingPctDisplay += diff * Math.min(1, dt * 14);
  } else {
    loadingPctDisplay = loadingPctCurrent;
  }
  const fillEl = document.getElementById("loading-bar-fill");
  if (fillEl) {
    fillEl.style.width = `${loadingPctDisplay.toFixed(1)}%`;
  }

  const w = logicalW;
  const h = logicalH;
  const reduced = prefersReducedMotion();
  ctx.setTransform(LOADING_RENDER_SCALE, 0, 0, LOADING_RENDER_SCALE, 0, 0);
  ctx.imageSmoothingEnabled = false;

  if (isPortrait || !loadingBgLoaded) {
    const baked = getStaticSceneBake(w, h, isPortrait);
    if (baked) {
      ctx.drawImage(baked, 0, 0);
    } else if (isPortrait) {
      paintPortraitLoadingScene(ctx, w, h);
    } else {
      paintLoadingMockupScene(canvas);
    }
  } else {
    ctx.clearRect(0, 0, w, h);
  }

  // 1. Horizontal drifting 16-bit grey fog bands across valley & horizon
  for (let i = 0; i < FOG_BANDS.length; i++) {
    const band = FOG_BANDS[i];
    const drift = reduced ? 0 : loadingVfxTime * band.speed;
    const rawX = ((band.phase + drift) % (w + band.w) + (w + band.w)) % (w + band.w);
    const fx = Math.round(rawX - band.w);
    const fy = Math.round(h * (isPortrait ? band.yFrac * 0.85 : band.yFrac));
    ctx.fillStyle = `rgba(218, 222, 230, ${band.alpha.toFixed(3)})`;
    ctx.fillRect(fx, fy, band.w, band.h);
    ctx.fillRect(fx + 14, fy - 2, Math.max(16, band.w - 28), 2);
  }

  // 2. Menacing breathing pulse & eye glints on THE ERASER (cached offscreen aura — zero per-frame gradient alloc!)
  const breathe = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(loadingVfxTime * 2.2);
  const pEx = Math.round(w * 0.58);
  const pEy = Math.round(h * 0.13);
  const eraserBody = isPortrait
    ? { x: pEx, y: pEy + 36 }
    : mapRefNormToLogical(0.576, 0.14, w, h);
  const eraserLeftEye = isPortrait
    ? { x: pEx - 3, y: pEy + 10 }
    : mapRefNormToLogical(615 / 1024, 50.5 / 571, w, h);
  const eraserRightEye = isPortrait
    ? { x: pEx + 4, y: pEy + 10 }
    : mapRefNormToLogical(630.5 / 1024, 50.5 / 571, w, h);

  const auraCv = getEraserAuraCanvas();
  if (auraCv) {
    const auraSize = 96 + breathe * 14;
    ctx.globalAlpha = 0.65 + breathe * 0.35;
    ctx.drawImage(auraCv, eraserBody.x - auraSize * 0.5, eraserBody.y - auraSize * 0.5, auraSize, auraSize);
    ctx.globalAlpha = 1;
  }

  // Subtle ash wisps rising from THE ERASER
  if (!reduced) {
    for (let i = 0; i < 6; i++) {
      const cycle = ((loadingVfxTime * 0.45 + i * 0.17) % 1 + 1) % 1;
      const ax = Math.round(eraserBody.x - 28 + ((i * 19) % 56) + Math.sin(loadingVfxTime * 2 + i) * 3);
      const ay = Math.round(eraserBody.y + 22 - cycle * 44);
      ctx.fillStyle = i % 2 === 0 ? "rgba(58, 60, 72, 0.55)" : "rgba(180, 186, 198, 0.35)";
      ctx.fillRect(ax, ay, 2, 2);
    }
  }

  // Pulsating glowing eyes on THE ERASER
  const eyeAlpha = (0.42 + breathe * 0.52).toFixed(2);
  ctx.fillStyle = `rgba(255, 255, 255, ${eyeAlpha})`;
  ctx.fillRect(Math.round(eraserLeftEye.x - 1), Math.round(eraserLeftEye.y - 1), 3, 2);
  ctx.fillRect(Math.round(eraserRightEye.x - 1), Math.round(eraserRightEye.y - 1), 3, 2);
  ctx.fillStyle = `rgba(190, 240, 255, ${(0.2 + breathe * 0.25).toFixed(2)})`;
  ctx.fillRect(Math.round(eraserLeftEye.x - 2), Math.round(eraserLeftEye.y - 2), 5, 4);
  ctx.fillRect(Math.round(eraserRightEye.x - 2), Math.round(eraserRightEye.y - 2), 5, 4);

  // 3. Sparkling pixel motes at the tip of the progress bar fill (zero per-spark save/restore!)
  const tip = resolveProgressTipLogicalCoords(w, h, loadingPctDisplay);
  if (!reduced && loadingPctDisplay > 2 && loadingPctDisplay < 100) {
    sparkSpawnAccum += dt * 28;
    while (sparkSpawnAccum >= 1) {
      sparkSpawnAccum -= 1;
      const slot = tipSparks.find((s) => !s.active);
      if (slot) {
        slot.active = true;
        slot.x = tip.x + (nextSparkRand() - 0.5) * 3;
        slot.y = tip.y + (nextSparkRand() - 0.5) * 6;
        slot.vx = -6 + nextSparkRand() * 20;
        slot.vy = -10 - nextSparkRand() * 20;
        slot.age = 0;
        slot.life = 0.28 + nextSparkRand() * 0.35;
        slot.size = nextSparkRand() > 0.72 ? 2 : 1;
        slot.color = SPARK_COLORS[Math.floor(nextSparkRand() * SPARK_COLORS.length)];
      }
    }

    for (const s of tipSparks) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const fade = Math.max(0, 1 - s.age / s.life);
      ctx.globalAlpha = fade;
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
    }
    ctx.globalAlpha = 1;

    // Crisp leading spark glint at progress bar tip
    const glint = 0.55 + 0.45 * Math.sin(loadingVfxTime * 11);
    ctx.fillStyle = `rgba(255, 248, 195, ${glint.toFixed(2)})`;
    ctx.fillRect(Math.round(tip.x - 1), Math.round(tip.y - 4), 2, 8);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(Math.round(tip.x - 1), Math.round(tip.y - 1), 2, 2);
  }
}

function stopLoadingVfxLoop(): void {
  if (loadingVfxRaf) {
    cancelAnimationFrame(loadingVfxRaf);
    loadingVfxRaf = 0;
  }
  if (loadingTipTimer) {
    clearInterval(loadingTipTimer);
    loadingTipTimer = null;
  }
}

function startLoadingVfxLoop(root: HTMLElement, canvas: HTMLCanvasElement): void {
  ensureLoadingBgProbe();
  if (!loadingResizeBound && typeof window !== "undefined") {
    loadingResizeBound = true;
    window.addEventListener("resize", invalidateLoadingLayoutCache, { passive: true });
  }
  refreshLoadingLayoutCache(canvas);
  if (loadingVfxRaf) return;
  loadingVfxLastNow = performance.now();
  renderLoadingVfxFrame(canvas, 0.016);

  if (prefersReducedMotion()) return;

  const tick = (now: number) => {
    if (root.classList.contains("hidden") || !document.body.contains(root)) {
      stopLoadingVfxLoop();
      return;
    }
    const dt = Math.min(0.033, Math.max(0.001, (now - loadingVfxLastNow) / 1000));
    loadingVfxLastNow = now;
    if (!document.hidden) {
      loadingVfxTime += dt;
      renderLoadingVfxFrame(canvas, dt);
    }
    loadingVfxRaf = requestAnimationFrame(tick);
  };
  loadingVfxRaf = requestAnimationFrame(tick);
}

function renderTipLine(tipEl: HTMLElement, rawTip: string): void {
  const cleanTip = rawTip.replace(/^Mẹo\s*:\s*/i, "").trim();
  tipEl.textContent = "";
  const lbl = document.createElement("span");
  lbl.className = "loading-tip-lbl";
  lbl.textContent = "Mẹo:";
  tipEl.appendChild(lbl);
  tipEl.appendChild(document.createTextNode(` ${cleanTip}`));
}

export function setLoadingScreenState(pct: number, zone?: string, tip?: string): void {
  if (typeof document === "undefined") return;
  const root = document.getElementById("screen-loading");
  const canvas = document.getElementById("loading-bg-canvas") as HTMLCanvasElement | null;
  const zoneEl = document.getElementById("loading-zone-badge");
  const statusEl = document.getElementById("loading-status-text");
  const fillEl = document.getElementById("loading-bar-fill");
  const tipEl = document.getElementById("loading-tip-text");

  const safePct = Math.max(0, Math.min(100, Math.round(pct)));
  const wasHidden = root ? root.classList.contains("hidden") : false;
  loadingPctCurrent = safePct;
  if (wasHidden || safePct < loadingPctDisplay) {
    loadingPctDisplay = safePct;
  }

  if (zoneEl && zone) {
    zoneEl.textContent = zone;
  }
  if (statusEl) {
    statusEl.textContent = `Đang tải bản đồ... ${safePct}%`;
  }
  if (fillEl) {
    fillEl.style.width = `${loadingPctDisplay.toFixed(1)}%`;
  }
  if (tipEl && tip !== undefined) {
    const resolvedTip = tip && tip.trim() ? tip : getDefaultLoadingTip();
    renderTipLine(tipEl, resolvedTip);
  } else if (tipEl && !tipEl.textContent?.trim()) {
    renderTipLine(tipEl, getDefaultLoadingTip());
  }
  if (root) {
    root.classList.remove("hidden");
  }
  if (root && canvas) {
    startLoadingVfxLoop(root, canvas);
  }
}

export function initLoadingScreenHook(): void {
  if (loadingHookInstalled || typeof window === "undefined") return;
  loadingHookInstalled = true;
  ensureLoadingBgProbe();
  window.__pixtelShowLoading = (
    pct = 67,
    zone = "ĐỒNG CỎ XÁM — LV 1–5",
    tip?: string
  ) => {
    setLoadingScreenState(pct, zone, tip);
  };
}

export async function playLoadingTransition(
  opts: { zone?: string; tip?: string; durationMs?: number } = {}
): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }
  const root = document.getElementById("screen-loading");
  if (!root) {
    return;
  }
  initLoadingScreenHook();

  const tips = getLoadingTipsForDevice();
  let tipIndex = Math.floor(Math.random() * tips.length);
  const zone = opts.zone ?? "ĐỒNG CỎ XÁM — LV 1–5";
  const initialTip = opts.tip ?? tips[tipIndex] ?? getDefaultLoadingTip();
  const durationMs = Math.max(240, opts.durationMs ?? 420);

  loadingPctDisplay = 8;
  setLoadingScreenState(8, zone, initialTip);

  if (!opts.tip && durationMs >= 1600) {
    if (loadingTipTimer) clearInterval(loadingTipTimer);
    loadingTipTimer = setInterval(() => {
      if (root.classList.contains("hidden")) {
        if (loadingTipTimer) {
          clearInterval(loadingTipTimer);
          loadingTipTimer = null;
        }
        return;
      }
      tipIndex = (tipIndex + 1) % tips.length;
      const tipEl = document.getElementById("loading-tip-text");
      if (tipEl) renderTipLine(tipEl, tips[tipIndex]);
    }, 1800);
  }

  const fontWait =
    document.fonts?.ready?.catch(() => undefined) ?? Promise.resolve();
  await Promise.race([
    fontWait,
    new Promise<void>((resolve) => setTimeout(resolve, 140)),
  ]);

  // Smooth continuous 60fps progress curve via requestAnimationFrame (zero choppy setTimeout steps!)
  if (typeof requestAnimationFrame === "function" && !prefersReducedMotion()) {
    await new Promise<void>((resolve) => {
      const startNow = performance.now();
      const step = (now: number) => {
        const u = Math.min(1, (now - startNow) / durationMs);
        const eased = 1 - Math.pow(1 - u, 2.2);
        const pct = Math.round(8 + eased * 92);
        loadingPctCurrent = pct;
        loadingPctDisplay = 8 + eased * 92;
        const statusEl = document.getElementById("loading-status-text");
        if (statusEl) statusEl.textContent = `Đang tải bản đồ... ${pct}%`;
        const fillEl = document.getElementById("loading-bar-fill");
        if (fillEl) fillEl.style.width = `${loadingPctDisplay.toFixed(1)}%`;
        if (u >= 1) {
          resolve();
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });
  } else {
    setLoadingScreenState(100, zone, opts.tip ?? tips[tipIndex]);
    await new Promise<void>((resolve) => setTimeout(resolve, Math.min(180, durationMs)));
  }

  root.classList.add("hidden");
  stopLoadingVfxLoop();
}
