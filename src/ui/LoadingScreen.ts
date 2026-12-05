const LOADING_TIPS: readonly string[] = [
  "Nhấn [F] để tương tác với Trụ Sắc Màu...",
  "Nhấn [SPACE] đúng nhịp đòn để kích hoạt Né Sắc Độ...",
  "Giữ chuột trái để Tụ Lực phá Giáp Nhiễu Trắng của Boss...",
  "Mở Bản Đồ [M] để dịch chuyển nhanh tới Điểm Tham Chiếu đã mở...",
];

declare global {
  interface Window {
    __pixtelShowLoading?: (pct?: number, zone?: string, tip?: string) => void;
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

export function paintLoadingMockupScene(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.imageSmoothingEnabled = false;

  // 1. Bleached overcast sky with diagonally swept cloud strata (matching 2_load_map.png)
  ctx.fillStyle = "#b9bab8";
  ctx.fillRect(0, 0, w, 152);
  ctx.fillStyle = "#c8c9c7";
  ctx.fillRect(0, 88, w, 66);

  // Smooth diagonal cloud banks sweeping upper-left and upper-right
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
  for (let x = 250; x < w; x += 3) {
    const t = (x - 250) / (w - 250);
    const edgeY = Math.max(0, Math.round(t * 68 + Math.sin(t * 9) * 5));
    if (edgeY > 0) ctx.fillRect(x, 0, 3, edgeY);
  }
  ctx.fillStyle = "#7e8085";
  for (let x = 316; x < w; x += 3) {
    const t = (x - 316) / (w - 316);
    const edgeY = Math.max(0, Math.round(t * 42 + Math.cos(t * 7) * 4));
    if (edgeY > 0) ctx.fillRect(x, 0, 3, edgeY);
  }
  // Mid-altitude cloud wisps framing THE ERASER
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

  // 2. Colossal shadowy silhouette of THE ERASER looming over the horizon (x ~ 250..328)
  // Flowing wind-blown scarf/crest to upper-left
  drawPolygonSpans(
    ctx,
    [
      [252, 10, 12, 3],
      [260, 12, 22, 4],
      [272, 14, 24, 5],
      // Hooded head & brow
      [281, 12, 16, 4],
      [279, 16, 20, 12],
      // Rounded massive hunched shoulders
      [266, 28, 46, 5],
      [260, 33, 58, 7],
      [256, 40, 66, 12],
      // Bulky forearms & fists slightly detached from torso waist
      [253, 52, 13, 28],
      [251, 80, 13, 14],
      [312, 52, 13, 28],
      [314, 80, 13, 14],
      // Chest & midsection
      [270, 52, 38, 32],
    ],
    "#4b4d52"
  );
  // Lower torso & legs fading gently into horizon mist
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
  // Two crisp glowing white pixel eyes
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(285, 20, 3, 2);
  ctx.fillRect(292, 20, 3, 2);

  // Outlined pixel title "THE ERASER" across torso
  ctx.save();
  ctx.font = "900 18px 'Pixelify Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#34363a";
  ctx.strokeText("THE ERASER", 289, 68);
  ctx.fillStyle = "#9a9ca0";
  ctx.fillText("THE ERASER", 289, 68);
  ctx.restore();

  // 3. Smooth rolling greyscale mountain ridges & valley slopes
  drawSmoothSteppedSlope(ctx, 290, 396, 134, 108, 152, 3, "#74767c", 2);
  drawSmoothSteppedSlope(ctx, 396, w, 108, 128, 152, 3, "#74767c", 2);
  drawSmoothSteppedSlope(ctx, 180, 295, 140, 128, 154, 4, "#74767c", 2);

  // Left rolling bleached valley hills descending diagonally toward center
  drawSmoothSteppedSlope(ctx, 0, 210, 120, 148, 178, 3, "#5e6065", 2);
  drawSmoothSteppedSlope(ctx, 0, 232, 140, 168, 190, 3, "#4c4e52", 2);

  // Winding pale mist / stream through valley floor
  drawSmoothSteppedSlope(ctx, 170, 254, 168, 148, 178, 4, "#a6a8aa", 2);

  // 4. Vivid restored LIME-GREEN meadow patch across right midground (signature visual contrast)
  drawSmoothSteppedSlope(ctx, 214, 480, 164, 140, 180, 3, "#9ab939", 2);
  ctx.fillStyle = "#b4cf4d";
  for (let x = 236; x < w; x += 4) {
    const t = (x - 236) / (w - 236);
    const sy = Math.round(164 - t * 22 + Math.sin(t * 6) * 2);
    ctx.fillRect(x, sy, 4, 5);
  }
  drawSmoothSteppedSlope(ctx, 218, 480, 174, 156, 186, 4, "#7e9a2a", 2);

  // 5. Smooth dark foreground slopes sweeping across bottom
  drawSmoothSteppedSlope(ctx, 0, 260, 174, 192, 234, 4, "#44464a", 2);
  drawSmoothSteppedSlope(ctx, 260, w, 192, 162, 234, 4, "#44464a", 2);
  drawSmoothSteppedSlope(ctx, 0, 280, 196, 206, 250, 4, "#303236", 2);
  drawSmoothSteppedSlope(ctx, 280, w, 206, 184, 250, 4, "#303236", 2);
  ctx.fillStyle = "#202226";
  ctx.fillRect(0, 224, w, h - 224);

  // 6. Foreground Left: Detailed 16-bit Back-View Pixel Hero facing THE ERASER (x ~ 54..156, y ~ 72..266)
  // Dark outline silhouettes for head, hair & billowing cloak
  drawPolygonSpans(
    ctx,
    [
      // Head outline (3/4 rear silhouette)
      [102, 72, 34, 4],
      [96, 76, 44, 6],
      [92, 82, 50, 20],
      [96, 102, 46, 14],
      // Mantle + shoulder + torso + billowing cloak outline
      [84, 114, 60, 12],
      [78, 126, 70, 18],
      [72, 144, 78, 22],
      [64, 166, 90, 20],
      [56, 186, 98, 16],
      [66, 202, 84, 10],
      // Legs grounded down into foreground grass
      [108, 212, 38, 56],
    ],
    "#151417"
  );

  // Messy brown hair & right cheek/ear glimpse
  drawPolygonSpans(
    ctx,
    [
      [104, 76, 30, 6],
      [98, 82, 38, 16],
      [98, 98, 30, 12],
    ],
    "#634836"
  );
  // Hair highlights & crown tufts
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
  // Ear/jaw skin visible on right profile
  ctx.fillStyle = "#d9a77e";
  ctx.fillRect(130, 94, 10, 14);
  ctx.fillStyle = "#b5825d";
  ctx.fillRect(130, 104, 8, 6);

  // Grey hooded mantle / cowl across upper back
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

  // Flowing dark charcoal cloak billowing lower-left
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
  // Cloak ridge folds (highlights & shadows)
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

  // Right steel shoulder pauldron, cyan sleeve, brown leather bracer & hand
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
  // Cyan tunic sleeve
  ctx.fillStyle = "#6bb6c9";
  ctx.fillRect(134, 144, 14, 18);
  ctx.fillStyle = "#498a9c";
  ctx.fillRect(134, 154, 10, 8);
  // Leather bracer & hand
  ctx.fillStyle = "#6b3e2b";
  ctx.fillRect(138, 162, 14, 18);
  ctx.fillStyle = "#d3a17a";
  ctx.fillRect(142, 180, 10, 12);
  // Tunic belt & boots extending down behind foreground grass
  ctx.fillStyle = "#5c3626";
  ctx.fillRect(122, 176, 16, 20);
  ctx.fillStyle = "#262932";
  ctx.fillRect(112, 204, 18, 64);
  ctx.fillRect(132, 204, 10, 64);

  // 7. Foreground tall spiky grass silhouettes framing boots & bottom-left edge (matching 2_load_map.png)
  for (let gx = 0; gx < 228; gx += 6) {
    const t = gx / 228;
    const baseH = Math.round(52 * (1 - t * 0.72) + ((gx * 7) % 18));
    ctx.fillStyle = "#141518";
    ctx.fillRect(gx, 270 - baseH, 3, baseH);
    ctx.fillRect(gx + 3, 270 - Math.max(12, baseH - 10), 3, Math.max(12, baseH - 10));
    ctx.fillStyle = "#26282d";
    ctx.fillRect(gx + 1, 270 - baseH, 1, Math.round(baseH * 0.55));
  }
}

let loadingHookInstalled = false;

export function setLoadingScreenState(pct: number, zone?: string, tip?: string): void {
  if (typeof document === "undefined") return;
  const root = document.getElementById("screen-loading");
  const canvas = document.getElementById("loading-bg-canvas") as HTMLCanvasElement | null;
  const zoneEl = document.getElementById("loading-zone-badge");
  const statusEl = document.getElementById("loading-status-text");
  const fillEl = document.getElementById("loading-bar-fill");
  const tipEl = document.getElementById("loading-tip-text");

  if (canvas) {
    paintLoadingMockupScene(canvas);
  }
  const safePct = Math.max(0, Math.min(100, Math.round(pct)));
  if (zoneEl && zone) {
    zoneEl.textContent = zone;
  }
  if (statusEl) {
    statusEl.textContent = `Đang tải bản đồ... ${safePct}%`;
  }
  if (fillEl) {
    fillEl.style.width = `${safePct}%`;
  }
  if (tipEl && tip) {
    const cleanTip = tip.replace(/^Mẹo\s*:\s*/i, "").trim();
    tipEl.innerHTML = `<span class="loading-tip-lbl">Mẹo:</span> ${cleanTip}`;
  }
  if (root) {
    root.classList.remove("hidden");
  }
}

export function initLoadingScreenHook(): void {
  if (loadingHookInstalled || typeof window === "undefined") return;
  loadingHookInstalled = true;
  window.__pixtelShowLoading = (
    pct = 67,
    zone = "ĐỒNG CỎ XÁM — LV 1–5",
    tip = "Nhấn [F] để tương tác với Trụ Sắc Màu..."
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

  const zone = opts.zone ?? "ĐỒNG CỎ XÁM — LV 1–5";
  const tip =
    opts.tip ??
    LOADING_TIPS[Math.floor(Math.random() * LOADING_TIPS.length)] ??
    LOADING_TIPS[0];
  const durationMs = Math.max(180, opts.durationMs ?? 380);

  setLoadingScreenState(12, zone, tip);

  const fontWait =
    document.fonts?.ready?.catch(() => undefined) ?? Promise.resolve();
  await Promise.race([
    fontWait,
    new Promise<void>((resolve) => setTimeout(resolve, 160)),
  ]);

  const milestones = [38, 67, 89, 100];
  const stepMs = Math.max(40, Math.round(durationMs / milestones.length));
  for (const pct of milestones) {
    setLoadingScreenState(pct, zone, tip);
    await new Promise<void>((resolve) => setTimeout(resolve, stepMs));
  }

  root.classList.add("hidden");
}
