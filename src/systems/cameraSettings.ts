export type CameraZoomMode = "auto" | "close" | "balanced" | "wide" | "custom";
export type CameraResolutionTier = "hd" | "fhd" | "qhd" | "uhd";

export interface DisplayProfile {
  logicalW: number;
  logicalH: number;
  dpr: number;
  effectiveW: number;
  effectiveH: number;
  tier: CameraResolutionTier;
  label: string;
  autoZoom: number;
}

export interface CameraViewportMetrics {
  zoom: number;
  viewW: number;
  viewH: number;
  tilesX: number;
  tilesY: number;
}

export interface CameraSettingsData {
  mode: CameraZoomMode;
  zoom: number;
}

export interface CameraInfoSnapshot extends CameraViewportMetrics {
  mode: CameraZoomMode;
  profile: DisplayProfile;
  minZoom: number;
  maxZoom: number;
}

export const BASE_VIEW_W = 480;
export const BASE_VIEW_H = 270;
export const CAMERA_TILE_SIZE = 16;

// Max FOV clamp: 0.56x => 856x482 (53.5x30.1 tiles; half-diagonal 491px < 560px Co-op sync radius)
export const MIN_CAMERA_ZOOM = 0.56;
// Min FOV clamp: 1.15x => 416x234 (26.0x14.6 tiles)
export const MAX_CAMERA_ZOOM = 1.15;
export const MAX_VIEW_W = 856;
export const MAX_VIEW_H = 482;
export const MIN_VIEW_W = 416;
export const MIN_VIEW_H = 234;

export const CAMERA_PRESET_ZOOMS: Record<Exclude<CameraZoomMode, "auto" | "custom">, number> = {
  close: 0.88,
  balanced: 0.7,
  wide: 0.6,
};

export const CAMERA_STORAGE_KEY = "pixtel_camera_settings_v2";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clampEven(v: number, min: number, max: number): number {
  const clamped = Math.round(clamp(v, min, max));
  const even = clamped & ~1;
  return clamp(even, min, max);
}

export function clampCameraZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 0.7;
  return Math.round(clamp(zoom, MIN_CAMERA_ZOOM, MAX_CAMERA_ZOOM) * 100) / 100;
}

/**
 * Detects viewport resolution & OS DPI scaling (125%/150% etc.) and selects
 * a wide, elevated default world zoom so projectiles, enemy telegraphs & camps are clearly visible.
 */
export function detectDisplayProfile(
  innerWidth: number,
  innerHeight: number,
  devicePixelRatio = 1
): DisplayProfile {
  const logicalW = Math.max(320, Math.round(Number.isFinite(innerWidth) && innerWidth > 0 ? innerWidth : 1280));
  const logicalH = Math.max(240, Math.round(Number.isFinite(innerHeight) && innerHeight > 0 ? innerHeight : 720));
  const dpr = Math.max(1, Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1);
  const dprScale = Math.min(dpr, 2);
  const effectiveW = Math.round(logicalW * dprScale);
  const effectiveH = Math.round(logicalH * dprScale);
  const isHandheldViewport = Math.min(logicalW, logicalH) <= 500;

  let tier: CameraResolutionTier;
  let tag: string;
  let autoZoom: number;

  if (isHandheldViewport) {
    tier = "hd";
    tag = "Mobile";
    autoZoom = 0.84; // ~20.1 tiles vertical (572x322) - wide view while keeping touch sprites clear
  } else if (effectiveW <= 1366 || effectiveH <= 768) {
    tier = "hd";
    tag = "HD";
    autoZoom = 0.74; // ~22.75 tiles vertical (648x364) - spacious view for windowed browsers & HD laptops
  } else if (effectiveW <= 1920 && effectiveH <= 1080) {
    tier = "fhd";
    tag = "FHD";
    autoZoom = 0.68; // ~24.75 tiles vertical (706x396) - elevated Full HD tactical field of view
  } else if (effectiveW < 3440 && effectiveH < 2160) {
    tier = "qhd";
    tag = "2K";
    autoZoom = 0.62; // ~27.25 tiles vertical (774x436) - panoramic QHD/2K overview
  } else {
    tier = "uhd";
    tag = effectiveW >= 3440 && effHIsNot4k(effectiveW, effectiveH) ? "Ultrawide" : "4K";
    autoZoom = 0.64; // ~26.38 tiles vertical (750x422) - wide 4K/Ultrawide combat overview
  }

  return {
    logicalW,
    logicalH,
    dpr,
    effectiveW,
    effectiveH,
    tier,
    label: `${effectiveW}×${effectiveH} (${tag})`,
    autoZoom,
  };
}

function effHIsNot4k(effectiveW: number, effectiveH: number): boolean {
  return effectiveW >= 3440 && effectiveH < 2160;
}

export function computeViewportMetrics(zoom: number): CameraViewportMetrics {
  const safeZoom = clampCameraZoom(zoom);
  const viewW = clampEven(Math.round(BASE_VIEW_W / safeZoom), MIN_VIEW_W, MAX_VIEW_W);
  const viewH = clampEven(Math.round(BASE_VIEW_H / safeZoom), MIN_VIEW_H, MAX_VIEW_H);
  return {
    zoom: safeZoom,
    viewW,
    viewH,
    tilesX: Number((viewW / CAMERA_TILE_SIZE).toFixed(2)),
    tilesY: Number((viewH / CAMERA_TILE_SIZE).toFixed(2)),
  };
}

export function loadCameraSettings(): CameraSettingsData {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(CAMERA_STORAGE_KEY) : null;
    if (!raw) return { mode: "auto", zoom: 0.7 };
    const parsed = JSON.parse(raw) as Partial<CameraSettingsData> | null;
    const mode = parsed?.mode;
    if (
      mode === "auto" ||
      mode === "close" ||
      mode === "balanced" ||
      mode === "wide" ||
      mode === "custom"
    ) {
      return {
        mode,
        zoom: clampCameraZoom(typeof parsed?.zoom === "number" ? parsed.zoom : 0.7),
      };
    }
  } catch {
    // Ignore storage failures in restricted/headless contexts
  }
  return { mode: "auto", zoom: 0.7 };
}

export function saveCameraSettings(data: CameraSettingsData): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(
      CAMERA_STORAGE_KEY,
      JSON.stringify({
        mode: data.mode,
        zoom: clampCameraZoom(data.zoom),
      })
    );
  } catch {
    // Ignore storage failures in restricted/headless contexts
  }
}
