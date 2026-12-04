export const GFX_STORAGE_KEY = "pixtel_gfx_settings_v1";

export type QualityTier = "high" | "medium" | "low" | "off";
export type VfxQualityTier = QualityTier;
export type UiFontScale = 1 | 1.12 | 1.25;
export type ScreenShakeScale = 0 | 0.5 | 1;
export type CoopVfxClarity = "full" | "compact" | "minimal";

export const QUALITY_TIER_ORDER: readonly QualityTier[] = [
  "high",
  "medium",
  "low",
  "off",
];

export const QUALITY_LABELS: Record<QualityTier, string> = {
  high: "Cao",
  medium: "Vừa",
  low: "Thấp",
  off: "Tắt",
};

export const UI_FONT_SCALES: readonly UiFontScale[] = [1, 1.12, 1.25];

export const AUTO_FALLBACK_FPS_THRESHOLD = 48;
export const AUTO_FALLBACK_FRAME_MS_THRESHOLD = 20.8;
export const AUTO_FALLBACK_WINDOW_FRAMES = 90;

export interface GfxSettings {
  quality: QualityTier;
  screenShakeEnabled: boolean;
  screenShakeScale: ScreenShakeScale;
  reducedFlashEnabled: boolean;
  reducedMotion: boolean;
  reducedMotionOverride: boolean | null;
  uiFontScale: UiFontScale;
  coopVfxClarity: CoopVfxClarity;
  autoAdaptFps: boolean;
}

export type GfxSettingsPatch = Partial<GfxSettings>;
export type GfxSettingsListener = (settings: Readonly<GfxSettings>) => void;

export interface AutoQualityFallbackResult {
  downgraded: boolean;
  previousQuality: QualityTier;
  nextQuality: QualityTier;
  avgFps: number;
  thresholdFps: number;
  reason: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface MatchMediaListLike {
  matches: boolean;
  addEventListener?: (type: "change", cb: (ev: { matches: boolean }) => void) => void;
  removeEventListener?: (type: "change", cb: (ev: { matches: boolean }) => void) => void;
}

export type MatchMediaFn = (query: string) => MatchMediaListLike | null | undefined;

export interface GfxSettingsManagerOptions {
  storage?: StorageLike | null;
  matchMedia?: MatchMediaFn | null;
  defaultQuality?: QualityTier;
}

function getSafeStorage(explicit?: StorageLike | null): StorageLike | null {
  if (explicit !== undefined) return explicit;
  try {
    if (typeof localStorage !== "undefined" && localStorage !== null) {
      return localStorage;
    }
  } catch {
    // Headless or sandboxed origin without localStorage access
  }
  return null;
}

function getSafeMatchMedia(explicit?: MatchMediaFn | null): MatchMediaFn | null {
  if (explicit !== undefined) return explicit;
  try {
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      return window.matchMedia.bind(window);
    }
  } catch {
    // Headless environment without window.matchMedia
  }
  return null;
}

/** Reads OS `prefers-reduced-motion: reduce` safely in both Browser and headless Node. */
export function readSystemReducedMotion(matchMedia?: MatchMediaFn | null): boolean {
  const mm = getSafeMatchMedia(matchMedia);
  if (!mm) return false;
  try {
    return Boolean(mm("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

/** Detects smart default QualityTier: 'high' on Desktop >=4 cores, 'medium' on Mobile/PWA. */
export function detectDefaultQualityTier(): QualityTier {
  try {
    if (typeof window === "undefined") return "high";
    const nav = typeof navigator !== "undefined" ? navigator : undefined;
    const cores = typeof nav?.hardwareConcurrency === "number" ? nav.hardwareConcurrency : 4;
    const maxTouch = typeof nav?.maxTouchPoints === "number" ? nav.maxTouchPoints : 0;
    const dpr = typeof window.devicePixelRatio === "number" ? window.devicePixelRatio : 1;
    const isSmallViewport = typeof window.innerWidth === "number" && window.innerWidth > 0 && window.innerWidth < 820;
    if (maxTouch > 0 && isSmallViewport) return "medium";
    if (cores < 4 || dpr > 2.5) return "medium";
  } catch {
    // Fallback safely to high in non-standard environments
  }
  return "high";
}

function normalizeQualityTier(raw: unknown, fallback: QualityTier): QualityTier {
  return raw === "high" || raw === "medium" || raw === "low" || raw === "off"
    ? raw
    : fallback;
}

function normalizeUiFontScale(raw: unknown): UiFontScale {
  if (raw === 1.25 || raw === "1.25") return 1.25;
  if (raw === 1.12 || raw === "1.12") return 1.12;
  return 1;
}

function normalizeShakeScale(raw: unknown, enabled: boolean): ScreenShakeScale {
  if (!enabled || raw === 0) return 0;
  if (raw === 0.5) return 0.5;
  return 1;
}

function normalizeCoopClarity(raw: unknown, quality: QualityTier): CoopVfxClarity {
  if (raw === "full" || raw === "compact" || raw === "minimal") return raw;
  return quality === "high" ? "full" : quality === "medium" ? "compact" : "minimal";
}

function resolveDowngradedTier(current: QualityTier): QualityTier {
  const idx = QUALITY_TIER_ORDER.indexOf(current);
  if (idx < 0 || idx >= QUALITY_TIER_ORDER.length - 1) return current;
  return QUALITY_TIER_ORDER[idx + 1];
}

/**
 * Persistent Graphics & Accessibility settings store (`pixtel_gfx_settings_v1`).
 * Safe in headless Node, tracks OS `prefers-reduced-motion`, allows player overrides,
 * and evaluates FPS fallback automatically.
 */
export class GfxSettingsManager {
  private storage: StorageLike | null;
  private matchMediaOverride: MatchMediaFn | null | undefined;
  private defaultQuality: QualityTier;
  private state: GfxSettings;
  private listeners = new Set<GfxSettingsListener>();
  private mediaQuery: MatchMediaListLike | null = null;
  private mediaListener: ((ev: { matches: boolean }) => void) | null = null;

  private frameWindowCount = 0;
  private frameWindowMsTotal = 0;

  constructor(opts: GfxSettingsManagerOptions = {}) {
    this.storage = getSafeStorage(opts.storage);
    this.matchMediaOverride = opts.matchMedia;
    this.defaultQuality = opts.defaultQuality ?? detectDefaultQualityTier();
    this.state = this._loadInitialState();
    this._bindMediaListener();
  }

  private _getMatchMedia(): MatchMediaFn | null {
    return getSafeMatchMedia(this.matchMediaOverride);
  }

  private _computeDefaultState(): GfxSettings {
    const osReduced = readSystemReducedMotion(this._getMatchMedia());
    const quality = this.defaultQuality;
    return {
      quality,
      screenShakeEnabled: true,
      screenShakeScale: 1,
      reducedFlashEnabled: false,
      reducedMotion: osReduced,
      reducedMotionOverride: null,
      uiFontScale: 1,
      coopVfxClarity: quality === "high" ? "full" : "compact",
      autoAdaptFps: true,
    };
  }

  private _loadInitialState(): GfxSettings {
    const base = this._computeDefaultState();
    const storage = this.storage ?? getSafeStorage();
    if (!storage) return base;

    try {
      const rawStr = storage.getItem(GFX_STORAGE_KEY);
      if (!rawStr) return base;
      const parsed = JSON.parse(rawStr) as Record<string, unknown> | null;
      if (!parsed || typeof parsed !== "object") return base;

      const quality = normalizeQualityTier(parsed.quality, base.quality);
      const screenShakeEnabled =
        typeof parsed.screenShakeEnabled === "boolean"
          ? parsed.screenShakeEnabled
          : parsed.screenShakeScale === 0
            ? false
            : base.screenShakeEnabled;
      const screenShakeScale = normalizeShakeScale(parsed.screenShakeScale, screenShakeEnabled);
      const reducedFlashEnabled =
        typeof parsed.reducedFlashEnabled === "boolean"
          ? parsed.reducedFlashEnabled
          : base.reducedFlashEnabled;

      let reducedMotionOverride: boolean | null = base.reducedMotionOverride;
      if (parsed.reducedMotionOverride === true || parsed.reducedMotionOverride === false) {
        reducedMotionOverride = parsed.reducedMotionOverride;
      } else if (parsed.reducedMotionOverride === null) {
        reducedMotionOverride = null;
      } else if (typeof parsed.reducedMotion === "boolean") {
        reducedMotionOverride = parsed.reducedMotion;
      }

      const osReduced = readSystemReducedMotion(this._getMatchMedia());
      const reducedMotion = reducedMotionOverride !== null ? reducedMotionOverride : osReduced;

      return {
        quality,
        screenShakeEnabled: screenShakeEnabled && screenShakeScale > 0,
        screenShakeScale,
        reducedFlashEnabled,
        reducedMotion,
        reducedMotionOverride,
        uiFontScale: normalizeUiFontScale(parsed.uiFontScale),
        coopVfxClarity: normalizeCoopClarity(parsed.coopVfxClarity, quality),
        autoAdaptFps:
          typeof parsed.autoAdaptFps === "boolean" ? parsed.autoAdaptFps : base.autoAdaptFps,
      };
    } catch {
      return base;
    }
  }

  private _bindMediaListener(): void {
    const mm = this._getMatchMedia();
    if (!mm) return;
    try {
      const mql = mm("(prefers-reduced-motion: reduce)");
      if (mql && typeof mql.addEventListener === "function") {
        this.mediaQuery = mql;
        this.mediaListener = (ev: { matches: boolean }) => {
          if (this.state.reducedMotionOverride !== null) return;
          const next = Boolean(ev?.matches);
          if (next !== this.state.reducedMotion) {
            this.state = { ...this.state, reducedMotion: next };
            this._emit();
          }
        };
        mql.addEventListener("change", this.mediaListener);
      }
    } catch {
      // Safe no-op if matchMedia lacks event listener support
    }
  }

  private _persist(): void {
    const storage = this.storage ?? getSafeStorage();
    if (!storage) return;
    try {
      const payload = {
        quality: this.state.quality,
        screenShakeEnabled: this.state.screenShakeEnabled,
        screenShakeScale: this.state.screenShakeScale,
        reducedFlashEnabled: this.state.reducedFlashEnabled,
        reducedMotionOverride: this.state.reducedMotionOverride,
        uiFontScale: this.state.uiFontScale,
        coopVfxClarity: this.state.coopVfxClarity,
        autoAdaptFps: this.state.autoAdaptFps,
      };
      storage.setItem(GFX_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota / sandbox write errors
    }
  }

  private _emit(): void {
    const snapshot = this.get();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // Isolate listener failures
      }
    }
  }

  /** Re-reads OS `prefers-reduced-motion` when no explicit player override is active. */
  refreshSystemPreferences(): Readonly<GfxSettings> {
    if (this.state.reducedMotionOverride === null) {
      const osReduced = readSystemReducedMotion(this._getMatchMedia());
      if (osReduced !== this.state.reducedMotion) {
        this.state = { ...this.state, reducedMotion: osReduced };
        this._emit();
      }
    }
    return this.state;
  }

  /** Returns the current settings snapshot (dynamically reflecting OS reduced-motion if un-overridden). */
  get(): Readonly<GfxSettings> {
    if (this.state.reducedMotionOverride === null) {
      const osReduced = readSystemReducedMotion(this._getMatchMedia());
      if (osReduced !== this.state.reducedMotion) {
        this.state = { ...this.state, reducedMotion: osReduced };
      }
    }
    return this.state;
  }

  /** Reloads settings from `localStorage` (`pixtel_gfx_settings_v1`) and OS media queries. */
  reload(): Readonly<GfxSettings> {
    this.state = this._loadInitialState();
    this._emit();
    return this.get();
  }

  /** Updates settings, persists to `localStorage`, and notifies subscribers. */
  set(patch: GfxSettingsPatch): Readonly<GfxSettings> {
    const prev = this.state;
    const quality = patch.quality !== undefined ? normalizeQualityTier(patch.quality, prev.quality) : prev.quality;

    let screenShakeEnabled =
      patch.screenShakeEnabled !== undefined ? Boolean(patch.screenShakeEnabled) : prev.screenShakeEnabled;
    let screenShakeScale: ScreenShakeScale =
      patch.screenShakeScale !== undefined
        ? normalizeShakeScale(patch.screenShakeScale, true)
        : prev.screenShakeScale;

    if (patch.screenShakeEnabled === false) {
      screenShakeScale = 0;
    } else if (patch.screenShakeEnabled === true && screenShakeScale === 0) {
      screenShakeScale = 1;
    } else if (patch.screenShakeScale === 0) {
      screenShakeEnabled = false;
    } else if (patch.screenShakeScale !== undefined && patch.screenShakeScale > 0) {
      screenShakeEnabled = true;
    }

    const reducedFlashEnabled =
      patch.reducedFlashEnabled !== undefined ? Boolean(patch.reducedFlashEnabled) : prev.reducedFlashEnabled;

    let reducedMotionOverride = prev.reducedMotionOverride;
    if (patch.reducedMotionOverride !== undefined) {
      reducedMotionOverride = patch.reducedMotionOverride;
    } else if (patch.reducedMotion !== undefined) {
      reducedMotionOverride = Boolean(patch.reducedMotion);
    }

    const osReduced = readSystemReducedMotion(this._getMatchMedia());
    const reducedMotion =
      reducedMotionOverride !== null ? reducedMotionOverride : osReduced;

    const uiFontScale =
      patch.uiFontScale !== undefined ? normalizeUiFontScale(patch.uiFontScale) : prev.uiFontScale;
    const coopVfxClarity =
      patch.coopVfxClarity !== undefined
        ? normalizeCoopClarity(patch.coopVfxClarity, quality)
        : prev.coopVfxClarity;
    const autoAdaptFps =
      patch.autoAdaptFps !== undefined ? Boolean(patch.autoAdaptFps) : prev.autoAdaptFps;

    const next: GfxSettings = {
      quality,
      screenShakeEnabled,
      screenShakeScale,
      reducedFlashEnabled,
      reducedMotion,
      reducedMotionOverride,
      uiFontScale,
      coopVfxClarity,
      autoAdaptFps,
    };

    const changed =
      next.quality !== prev.quality ||
      next.screenShakeEnabled !== prev.screenShakeEnabled ||
      next.screenShakeScale !== prev.screenShakeScale ||
      next.reducedFlashEnabled !== prev.reducedFlashEnabled ||
      next.reducedMotion !== prev.reducedMotion ||
      next.reducedMotionOverride !== prev.reducedMotionOverride ||
      next.uiFontScale !== prev.uiFontScale ||
      next.coopVfxClarity !== prev.coopVfxClarity ||
      next.autoAdaptFps !== prev.autoAdaptFps;

    this.state = next;
    this._persist();
    if (changed) this._emit();
    return this.state;
  }

  /** Resets settings back to device/OS defaults. */
  reset(clearStorage = true): Readonly<GfxSettings> {
    if (clearStorage) {
      const storage = this.storage ?? getSafeStorage();
      try {
        storage?.removeItem?.(GFX_STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
    this.frameWindowCount = 0;
    this.frameWindowMsTotal = 0;
    this.state = this._computeDefaultState();
    if (!clearStorage) this._persist();
    this._emit();
    return this.state;
  }

  /** Registers an `onChange` listener and returns its unsubscribe function. */
  onChange(listener: GfxSettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Evaluates whether average FPS fell below threshold (default 48 FPS) and steps quality down 1 tier.
   */
  evaluateAutoQualityFallback(
    avgFps: number,
    opts: { apply?: boolean; thresholdFps?: number } = {}
  ): AutoQualityFallbackResult {
    const thresholdFps = opts.thresholdFps ?? AUTO_FALLBACK_FPS_THRESHOLD;
    const current = this.state.quality;

    if (!Number.isFinite(avgFps) || avgFps < 0) {
      return {
        downgraded: false,
        previousQuality: current,
        nextQuality: current,
        avgFps,
        thresholdFps,
        reason: "invalid_fps",
      };
    }

    if (!this.state.autoAdaptFps) {
      return {
        downgraded: false,
        previousQuality: current,
        nextQuality: current,
        avgFps,
        thresholdFps,
        reason: "auto_adapt_disabled",
      };
    }

    if (avgFps >= thresholdFps) {
      return {
        downgraded: false,
        previousQuality: current,
        nextQuality: current,
        avgFps,
        thresholdFps,
        reason: "fps_healthy",
      };
    }

    const next = resolveDowngradedTier(current);
    if (next === current) {
      return {
        downgraded: false,
        previousQuality: current,
        nextQuality: current,
        avgFps,
        thresholdFps,
        reason: "already_at_lowest_tier",
      };
    }

    if (opts.apply !== false) {
      this.set({ quality: next });
    }

    return {
      downgraded: true,
      previousQuality: current,
      nextQuality: next,
      avgFps,
      thresholdFps,
      reason: `avg_fps_below_${thresholdFps}`,
    };
  }

  /**
   * Accumulates frame durations (90-frame window) and triggers `evaluateAutoQualityFallback` when slow.
   */
  recordFrameDuration(frameMs: number): AutoQualityFallbackResult | null {
    if (!this.state.autoAdaptFps || !Number.isFinite(frameMs) || frameMs <= 0) {
      return null;
    }
    this.frameWindowCount++;
    this.frameWindowMsTotal += frameMs;
    if (this.frameWindowCount < AUTO_FALLBACK_WINDOW_FRAMES) {
      return null;
    }
    const avgMs = this.frameWindowMsTotal / this.frameWindowCount;
    this.frameWindowCount = 0;
    this.frameWindowMsTotal = 0;
    const avgFps = avgMs > 0 ? 1000 / avgMs : 60;
    return this.evaluateAutoQualityFallback(avgFps);
  }

  dispose(): void {
    if (this.mediaQuery && this.mediaListener && typeof this.mediaQuery.removeEventListener === "function") {
      try {
        this.mediaQuery.removeEventListener("change", this.mediaListener);
      } catch {
        // Ignore cleanup errors
      }
    }
    this.mediaQuery = null;
    this.mediaListener = null;
    this.listeners.clear();
  }
}

export function createGfxSettingsManager(opts?: GfxSettingsManagerOptions): GfxSettingsManager {
  return new GfxSettingsManager(opts);
}

export const gfxSettings = new GfxSettingsManager();

export function getGfxSettings(): Readonly<GfxSettings> {
  return gfxSettings.get();
}

export function setGfxSettings(patch: GfxSettingsPatch): Readonly<GfxSettings> {
  return gfxSettings.set(patch);
}

export function resetGfxSettings(clearStorage = true): Readonly<GfxSettings> {
  return gfxSettings.reset(clearStorage);
}

export function onGfxSettingsChange(listener: GfxSettingsListener): () => void {
  return gfxSettings.onChange(listener);
}

export function evaluateAutoQualityFallback(
  avgFps: number,
  opts?: { apply?: boolean; thresholdFps?: number }
): AutoQualityFallbackResult {
  return gfxSettings.evaluateAutoQualityFallback(avgFps, opts);
}

/** Applies `--ui-font-scale` onto `document.documentElement` when running in a DOM context. */
export function applyUiFontScaleToDocument(scale: UiFontScale = gfxSettings.get().uiFontScale): void {
  try {
    if (typeof document !== "undefined" && document.documentElement?.style?.setProperty) {
      document.documentElement.style.setProperty("--ui-font-scale", String(scale));
    }
  } catch {
    // Headless-safe no-op
  }
}
