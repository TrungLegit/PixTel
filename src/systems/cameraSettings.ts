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

// Max FOV clamp: 0.75x => 640x360 (40x22.5 tiles; half-diagonal 367px < 420px Co-op sync radius)
export const MIN_CAMERA_ZOOM = 0.75;
// Min FOV clamp: 1.35x => 356x200 (22.25x12.5 tiles)
export const MAX_CAMERA_ZOOM = 1.35;
export const MAX_VIEW_W = 640;
export const MAX_VIEW_H = 360;
export const MIN_VIEW_W = 356;
export const MIN_VIEW_H = 200;

export const CAMERA_PRESET_ZOOMS: Record<Exclude<CameraZoomMode, "auto" | "custom">, number> = {
  close: 1.25,
  balanced: 1.0,
  wide: 0.8,
};

export const CAMERA_STORAGE_KEY = "pixtel_camera_settings_v1";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clampEven(v: number, min: number, max: number): number {
  const clamped = Math.round(clamp(v, min, max));
  const even = clamped & ~1;
  return clamp(even, min, max);
}

export function clampCameraZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1.0;
  return Math.round(clamp(zoom, MIN_CAMERA_ZOOM, MAX_CAMERA_ZOOM) * 100) / 100;
}

/**
 * Detects viewport resolution & OS DPI scaling (125%/150% etc.) and selects
 * an optimal default world zoom so pixel sprites & HUD stay well-proportioned.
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

  let tier: CameraResolutionTier;
  let tag: string;
  let autoZoom: number;

  if (effectiveW <= 1366 || effectiveH <= 768) {
    tier = "hd";
    tag = "HD";
    autoZoom = 1.3; // ~13.0 tiles vertical (368x208) - keeps sprites crisp on small screens
  } else if (effectiveW <= 1920 && effectiveH <= 1080) {
    tier = "fhd";
    tag = "FHD";
    autoZoom = 1.1; // ~15.25 tiles vertical (436x244) - balanced standard Full HD
  } else if (effectiveW < 3440 && effectiveH < 2160) {
    tier = "qhd";
    tag = "2K";
    autoZoom = 0.9; // ~18.75 tiles vertical (532x300) - reduces overscaled feel on QHD/2K
  } else {
    tier = "uhd";
    tag = effectiveW >= 3440 && effHIsNot4k(effectiveW, effectiveH) ? "Ultrawide" : "4K";
    autoZoom = 0.95; // ~17.75 tiles vertical (504x284) - keeps sprites legible on 4K/Ultrawide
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
    if (!raw) return { mode: "auto", zoom: 1.0 };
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
        zoom: clampCameraZoom(typeof parsed?.zoom === "number" ? parsed.zoom : 1.0),
      };
    }
  } catch {
    // Ignore storage failures in restricted/headless contexts
  }
  return { mode: "auto", zoom: 1.0 };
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
