/**
 * Pure zero-import graphics safety, VRAM lifecycle, and adaptive quality governor leaf module.
 * Kept strictly free of internal project imports so Rollup/Vite never creates circular chunks.
 */

export type GraphicsQualityTier = "high" | "medium" | "low";

export interface QualityBudgets {
  readonly tier: GraphicsQualityTier;
  readonly maxAmbientParticles: number;
  readonly maxGroundDecals: number;
  readonly maxLiveFx: number;
  readonly maxDots: number;
  readonly mobLightLodThreshold: number;
  readonly tileLightPools: "full" | "near" | "off";
  readonly floraAnimHz: number;
  readonly atlasCacheCap: number;
}

export interface SafeCanvasResult {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
}

export interface QualityGovernor {
  recordFrame(ms: number): GraphicsQualityTier;
  getTier(): GraphicsQualityTier;
  getBudgets(): QualityBudgets;
  setManualTier(tier: GraphicsQualityTier | "auto"): void;
  reset(initialTier?: GraphicsQualityTier): void;
}

const QUALITY_BUDGETS: Record<GraphicsQualityTier, QualityBudgets> = {
  high: Object.freeze({
    tier: "high",
    maxAmbientParticles: 48,
    maxGroundDecals: 36,
    maxLiveFx: 26,
    maxDots: 180,
    mobLightLodThreshold: 25,
    tileLightPools: "full",
    floraAnimHz: 4,
    atlasCacheCap: 72,
  }),
  medium: Object.freeze({
    tier: "medium",
    maxAmbientParticles: 20,
    maxGroundDecals: 16,
    maxLiveFx: 16,
    maxDots: 100,
    mobLightLodThreshold: 18,
    tileLightPools: "near",
    floraAnimHz: 2,
    atlasCacheCap: 56,
  }),
  low: Object.freeze({
    tier: "low",
    maxAmbientParticles: 0,
    maxGroundDecals: 0,
    maxLiveFx: 8,
    maxDots: 48,
    mobLightLodThreshold: 10,
    tileLightPools: "off",
    floraAnimHz: 0,
    atlasCacheCap: 44,
  }),
};

export function clampFinite(v: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

export function getQualityBudgets(tier: GraphicsQualityTier): QualityBudgets {
  return QUALITY_BUDGETS[tier] ?? QUALITY_BUDGETS.high;
}

export function detectInitialQualityTier(): GraphicsQualityTier {
  try {
    if (typeof navigator !== "undefined") {
      const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
      if (typeof mem === "number" && Number.isFinite(mem) && mem > 0 && mem <= 4) {
        return "medium";
      }
      const ua = typeof navigator.userAgent === "string" ? navigator.userAgent : "";
      if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) {
        return "medium";
      }
    }
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      if (window.matchMedia("(pointer: coarse)").matches) {
        return "medium";
      }
    }
  } catch {
    // SSR / sandboxed environment fallback
  }
  return "high";
}

export function createSafeCanvas(w: number, h: number): SafeCanvasResult {
  const cw = Math.round(clampFinite(w, 1, 2048, 1));
  const ch = Math.round(clampFinite(h, 1, 2048, 1));
  if (typeof document === "undefined" || typeof document.createElement !== "function") {
    return {
      canvas: { width: cw, height: ch } as unknown as HTMLCanvasElement,
      ctx: null,
    };
  }
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
    }
  } catch {
    ctx = null;
  }
  return { canvas, ctx };
}

export function releaseCanvas(cv: HTMLCanvasElement | null | undefined): void {
  if (!cv) return;
  try {
    if (cv.width !== 0) cv.width = 0;
    if (cv.height !== 0) cv.height = 0;
  } catch {
    // Ignore detached / non-writable canvas mocks
  }
}

export function isCanvasDrawable(
  cv: HTMLCanvasElement | HTMLImageElement | null | undefined
): boolean {
  if (!cv) return false;
  if ("naturalWidth" in cv) {
    if ("complete" in cv && !cv.complete) return false;
    return (
      Number.isFinite(cv.naturalWidth) &&
      Number.isFinite(cv.naturalHeight) &&
      cv.naturalWidth > 0 &&
      cv.naturalHeight > 0
    );
  }
  return (
    Number.isFinite(cv.width) &&
    Number.isFinite(cv.height) &&
    cv.width > 0 &&
    cv.height > 0
  );
}

export function safeDrawImage(
  ctx: CanvasRenderingContext2D | null | undefined,
  src: HTMLCanvasElement | HTMLImageElement | null | undefined,
  dx: number,
  dy: number,
  dw?: number,
  dh?: number
): boolean {
  if (!ctx || !isCanvasDrawable(src)) return false;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
  try {
    if (dw !== undefined || dh !== undefined) {
      if (
        dw === undefined ||
        dh === undefined ||
        !Number.isFinite(dw) ||
        !Number.isFinite(dh) ||
        dw <= 0 ||
        dh <= 0
      ) {
        return false;
      }
      ctx.drawImage(src as CanvasImageSource, dx, dy, dw, dh);
    } else {
      ctx.drawImage(src as CanvasImageSource, dx, dy);
    }
    return true;
  } catch {
    return false;
  }
}

export function safeDrawSubImage(
  ctx: CanvasRenderingContext2D | null | undefined,
  src: HTMLCanvasElement | HTMLImageElement | null | undefined,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): boolean {
  if (!ctx || !isCanvasDrawable(src)) return false;
  if (
    !Number.isFinite(sx) ||
    !Number.isFinite(sy) ||
    !Number.isFinite(sw) ||
    !Number.isFinite(sh) ||
    !Number.isFinite(dx) ||
    !Number.isFinite(dy) ||
    !Number.isFinite(dw) ||
    !Number.isFinite(dh) ||
    sw <= 0 ||
    sh <= 0 ||
    dw <= 0 ||
    dh <= 0
  ) {
    return false;
  }
  try {
    ctx.drawImage(src as CanvasImageSource, sx, sy, sw, sh, dx, dy, dw, dh);
    return true;
  } catch {
    return false;
  }
}

const GOVERNOR_MAX_SAMPLES = 240;
const GOVERNOR_MIN_SAMPLES = 45;
const GOVERNOR_WINDOW_MS = 1500;
const GOVERNOR_DOWN_P95_MS = 28;
const GOVERNOR_UP_P95_MS = 18;
const GOVERNOR_DOWN_STREAK = 2;
const GOVERNOR_UP_STREAK = 4;

export function createQualityGovernor(initialTier?: GraphicsQualityTier): QualityGovernor {
  const samples = new Float32Array(GOVERNOR_MAX_SAMPLES);
  const scratch = new Float32Array(GOVERNOR_MAX_SAMPLES);

  let autoTier: GraphicsQualityTier = initialTier ?? detectInitialQualityTier();
  let manualTier: GraphicsQualityTier | "auto" = "auto";
  let sampleCount = 0;
  let sampleCursor = 0;
  let windowMs = 0;
  let slowWindows = 0;
  let fastWindows = 0;

  const getTier = (): GraphicsQualityTier => (manualTier === "auto" ? autoTier : manualTier);

  const evaluateWindow = (): void => {
    const n = Math.min(sampleCount, GOVERNOR_MAX_SAMPLES);
    if (n <= 0) return;
    for (let i = 0; i < n; i++) {
      scratch[i] = samples[i];
    }
    scratch.subarray(0, n).sort();
    const p95Idx = Math.min(n - 1, Math.max(0, Math.ceil(n * 0.95) - 1));
    const p95 = scratch[p95Idx];

    if (p95 > GOVERNOR_DOWN_P95_MS) {
      slowWindows++;
      fastWindows = 0;
      if (slowWindows >= GOVERNOR_DOWN_STREAK) {
        slowWindows = 0;
        if (autoTier === "high") autoTier = "medium";
        else if (autoTier === "medium") autoTier = "low";
      }
    } else if (p95 < GOVERNOR_UP_P95_MS) {
      fastWindows++;
      slowWindows = 0;
      if (fastWindows >= GOVERNOR_UP_STREAK) {
        fastWindows = 0;
        if (autoTier === "low") autoTier = "medium";
        else if (autoTier === "medium") autoTier = "high";
      }
    } else {
      slowWindows = 0;
      fastWindows = 0;
    }

    sampleCount = 0;
    sampleCursor = 0;
    windowMs = 0;
  };

  return {
    recordFrame(ms: number): GraphicsQualityTier {
      if (!Number.isFinite(ms) || ms <= 0) return getTier();
      const clamped = clampFinite(ms, 0.5, 250, 16.67);
      samples[sampleCursor] = clamped;
      sampleCursor = (sampleCursor + 1) % GOVERNOR_MAX_SAMPLES;
      sampleCount++;
      windowMs += clamped;

      if (manualTier === "auto" && sampleCount >= GOVERNOR_MIN_SAMPLES && windowMs >= GOVERNOR_WINDOW_MS) {
        evaluateWindow();
      } else if (manualTier !== "auto" && sampleCount >= GOVERNOR_MAX_SAMPLES) {
        sampleCount = 0;
        sampleCursor = 0;
        windowMs = 0;
      }
      return getTier();
    },

    getTier,

    getBudgets(): QualityBudgets {
      return getQualityBudgets(getTier());
    },

    setManualTier(tier: GraphicsQualityTier | "auto"): void {
      manualTier = tier;
      slowWindows = 0;
      fastWindows = 0;
      sampleCount = 0;
      sampleCursor = 0;
      windowMs = 0;
    },

    reset(nextTier?: GraphicsQualityTier): void {
      autoTier = nextTier ?? detectInitialQualityTier();
      manualTier = "auto";
      sampleCount = 0;
      sampleCursor = 0;
      windowMs = 0;
      slowWindows = 0;
      fastWindows = 0;
    },
  };
}

let preGameIntroActive = false;

export function setPreGameIntroActive(active: boolean): void {
  preGameIntroActive = Boolean(active);
}

export function isPreGameIntroActive(): boolean {
  return preGameIntroActive;
}
