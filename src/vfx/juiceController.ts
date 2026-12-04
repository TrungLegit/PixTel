import {
  getGfxSettings,
  onGfxSettingsChange,
  type GfxSettings,
} from "../data/gfxSettings";
import type { ShakeDecayKind, VfxCueJuiceSpec } from "../data/vfxCues";

export const MAX_HITSTOP_MS = 150;
export const MAX_HITSTOP_SEC = MAX_HITSTOP_MS / 1000;
export const HITSTOP_REFRACTORY_MS = 80;
export const MICRO_HITSTOP_THRESHOLD_MS = 25;

export const MAX_SHAKE_PX = 7;
export const MIN_SHAKE_FREQ_HZ = 28;
export const MAX_SHAKE_FREQ_HZ = 45;

export const HIT_FLASH_FRAME_SEC = 1 / 60;
export const REDUCED_FLASH_MAX_ALPHA = 0.4;
export const REDUCED_FLASH_SAFE_ALPHA = 0.35;
export const REDUCED_FLASH_MIN_INTERVAL_MS = 334; // <= 3 Hz (1000 / 334 ≈ 2.99 Hz)

export interface HitstopRequest {
  durationMs: number;
  coopConnected?: boolean;
  targetId?: number | string;
  targetMicroFreezeMs?: number;
  crit?: boolean;
  reaction?: boolean;
  guardBreak?: boolean;
  bypassRefractory?: boolean;
}

export interface HitstopTriggerResult {
  worldHitstopSec: number;
  targetMicroFreezeMs: number;
  suppressedByRefractory: boolean;
}

export interface ShakeRequest {
  ampPx: number;
  angleRad?: number;
  freqHz?: number;
  decay?: ShakeDecayKind;
}

export interface ShakeOffset {
  x: number;
  y: number;
}

export interface HitFlashRequest {
  whiteFrames?: number;
  tintFrames?: number;
  tintColor?: string;
}

export interface HitFlashResult {
  active: boolean;
  phase: "none" | "white" | "tint";
  color: string;
  alpha: number;
  throttledBy3Hz: boolean;
}

interface TargetFreezeSlot {
  remainingSec: number;
  seed: number;
}

interface HitFlashSlot {
  ageSec: number;
  whiteDurSec: number;
  tintDurSec: number;
  tintColor: string;
  reducedAtStart: boolean;
  lastStartMs: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function cleanZero(n: number): number {
  return n === 0 ? 0 : n;
}

/**
 * Independent Combat Juice controller managing:
 * 1. Hitstop (150ms cap, 80ms refractory gate, 0 world freeze in Co-op -> target micro-freeze)
 * 2. Directional integer pixel-locked Screen Shake (28-45 Hz, max 7px, accessibility gated)
 * 3. 2-Phase Hit Flash (1-2f white + 2-4f element tint, <= 0.4 alpha & <= 3 Hz in Reduced Flash)
 */
export class JuiceController {
  private settings: GfxSettings;
  private unsubscribeSettings: (() => void) | null = null;
  private modalOpen = false;

  private elapsedMs = 0;
  private hitstopSec = 0;
  private lastHitstopEndedAtMs = -Infinity;
  private targetFreezes = new Map<number | string, TargetFreezeSlot>();

  private shakeAmp = 0;
  private shakePeakAmp = 0;
  private shakeTime = 0;
  private shakeAngleRad = 0;
  private shakeFreqHz = 36;
  private shakeDecay: ShakeDecayKind = "linear_med";
  private readonly _shakeOut: ShakeOffset = { x: 0, y: 0 };

  private hitFlashes = new Map<number | string, HitFlashSlot>();
  private readonly _flashOut: HitFlashResult = {
    active: false,
    phase: "none",
    color: "#ffffff",
    alpha: 0,
    throttledBy3Hz: false,
  };

  constructor(initialSettings?: GfxSettings, bindGlobalSettings = true) {
    this.settings = initialSettings ? { ...initialSettings } : { ...getGfxSettings() };
    if (bindGlobalSettings) {
      this.unsubscribeSettings = onGfxSettingsChange((next) => {
        this.applySettings(next);
      });
    }
  }

  applySettings(next: Readonly<GfxSettings>): void {
    this.settings = { ...next };
    if (!this.isShakeAllowed()) {
      this.shakeAmp = 0;
      this.shakePeakAmp = 0;
      this._shakeOut.x = 0;
      this._shakeOut.y = 0;
    }
  }

  setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.shakeAmp = 0;
      this._shakeOut.x = 0;
      this._shakeOut.y = 0;
    }
  }

  isShakeAllowed(): boolean {
    const s = this.settings;
    return (
      !this.modalOpen &&
      s.screenShakeEnabled &&
      s.screenShakeScale > 0 &&
      !s.reducedMotion &&
      s.quality !== "off"
    );
  }

  isReducedFlashActive(): boolean {
    return this.settings.reducedFlashEnabled || this.settings.reducedMotion;
  }

  /** Resets transient combat juice timers while preserving bound settings. */
  reset(): void {
    this.elapsedMs = 0;
    this.hitstopSec = 0;
    this.lastHitstopEndedAtMs = -Infinity;
    this.targetFreezes.clear();
    this.shakeAmp = 0;
    this.shakePeakAmp = 0;
    this.shakeTime = 0;
    this._shakeOut.x = 0;
    this._shakeOut.y = 0;
    this.hitFlashes.clear();
  }

  dispose(): void {
    this.unsubscribeSettings?.();
    this.unsubscribeSettings = null;
  }

  /**
   * Triggers Hitstop with a 150ms hard ceiling and 80ms refractory gate.
   * When `coopConnected` is true, ALWAYS returns `worldHitstopSec = 0` and redirects
   * impact weight into `targetMicroFreezeMs` so Co-op simulations never freeze.
   */
  triggerHitstop(req: HitstopRequest): HitstopTriggerResult {
    const clampedMs = clamp(Number.isFinite(req.durationMs) ? req.durationMs : 0, 0, MAX_HITSTOP_MS);
    const isPriorityHit = Boolean(req.bypassRefractory || req.crit || req.reaction || req.guardBreak);

    if (req.coopConnected) {
      this.hitstopSec = 0;
      if (clampedMs <= 0) {
        return { worldHitstopSec: 0, targetMicroFreezeMs: 0, suppressedByRefractory: false };
      }
      if (!isPriorityHit && clampedMs < MICRO_HITSTOP_THRESHOLD_MS) {
        if (this.elapsedMs - this.lastHitstopEndedAtMs < HITSTOP_REFRACTORY_MS) {
          return { worldHitstopSec: 0, targetMicroFreezeMs: 0, suppressedByRefractory: true };
        }
      }
      const freezeMs = clamp(
        req.targetMicroFreezeMs ?? Math.round(clampedMs * 0.85),
        0,
        MAX_HITSTOP_MS
      );
      if (freezeMs > 0 && req.targetId !== undefined) {
        const existing = this.targetFreezes.get(req.targetId);
        const freezeSec = freezeMs / 1000;
        if (existing) {
          existing.remainingSec = Math.max(existing.remainingSec, freezeSec);
        } else {
          this.targetFreezes.set(req.targetId, {
            remainingSec: freezeSec,
            seed: Math.round(this.elapsedMs),
          });
        }
      }
      if (freezeMs > 0) {
        this.lastHitstopEndedAtMs = this.elapsedMs;
      }
      return {
        worldHitstopSec: 0,
        targetMicroFreezeMs: freezeMs,
        suppressedByRefractory: false,
      };
    }

    if (clampedMs <= 0) {
      return {
        worldHitstopSec: this.hitstopSec,
        targetMicroFreezeMs: 0,
        suppressedByRefractory: false,
      };
    }

    if (
      this.hitstopSec <= 0 &&
      !isPriorityHit &&
      clampedMs < MICRO_HITSTOP_THRESHOLD_MS &&
      this.elapsedMs - this.lastHitstopEndedAtMs < HITSTOP_REFRACTORY_MS
    ) {
      return {
        worldHitstopSec: 0,
        targetMicroFreezeMs: 0,
        suppressedByRefractory: true,
      };
    }

    const incomingSec = clampedMs / 1000;
    this.hitstopSec = Math.min(MAX_HITSTOP_SEC, Math.max(this.hitstopSec, incomingSec));
    return {
      worldHitstopSec: this.hitstopSec,
      targetMicroFreezeMs: 0,
      suppressedByRefractory: false,
    };
  }

  getWorldHitstopSec(): number {
    return this.hitstopSec;
  }

  getTargetMicroFreezeSec(targetId: number | string): number {
    return this.targetFreezes.get(targetId)?.remainingSec ?? 0;
  }

  /**
   * Triggers directional screen shake (28-45 Hz, capped at 7 px).
   * Automatically suppressed when `!screenShakeEnabled || reducedMotion || quality === 'off'`.
   */
  triggerShake(req: ShakeRequest): number {
    if (!this.isShakeAllowed()) {
      this.shakeAmp = 0;
      return 0;
    }
    const rawAmp = Number.isFinite(req.ampPx) ? req.ampPx : 0;
    const scaled = clamp(rawAmp * this.settings.screenShakeScale, 0, MAX_SHAKE_PX);
    if (scaled <= 0) return 0;

    if (scaled >= this.shakeAmp) {
      this.shakeAmp = scaled;
      this.shakePeakAmp = scaled;
      this.shakeTime = 0;
      this.shakeAngleRad = Number.isFinite(req.angleRad) ? (req.angleRad as number) : 0;
      this.shakeFreqHz = clamp(
        Number.isFinite(req.freqHz) ? (req.freqHz as number) : 36,
        MIN_SHAKE_FREQ_HZ,
        MAX_SHAKE_FREQ_HZ
      );
      this.shakeDecay = req.decay ?? "linear_med";
    }
    return this.shakeAmp;
  }

  getShakeAmplitude(): number {
    return this.isShakeAllowed() ? this.shakeAmp : 0;
  }

  /** Returns pixel-locked integer shake offset (`Math.round`, <= 7 px). Reuses internal buffer when `out` omitted. */
  getShakeOffset(out: ShakeOffset = this._shakeOut): ShakeOffset {
    if (!this.isShakeAllowed() || this.shakeAmp <= 0.15) {
      out.x = 0;
      out.y = 0;
      return out;
    }
    const step = Math.floor(this.shakeTime * this.shakeFreqHz);
    const osc = Math.sin(step * 2.399963 + 0.7);
    const nx = Math.cos(step * 1.618034 + 1.1);
    const ny = Math.sin(step * 2.718281 + 0.4);
    const cosA = Math.cos(this.shakeAngleRad);
    const sinA = Math.sin(this.shakeAngleRad);

    const rawX = Math.round(this.shakeAmp * (0.65 * cosA * osc + 0.35 * nx));
    const rawY = Math.round(this.shakeAmp * (0.65 * sinA * osc + 0.35 * ny));
    out.x = cleanZero(clamp(rawX, -MAX_SHAKE_PX, MAX_SHAKE_PX));
    out.y = cleanZero(clamp(rawY, -MAX_SHAKE_PX, MAX_SHAKE_PX));
    return out;
  }

  /**
   * Triggers 2-Phase Hit Flash: 1-2 white frames + 2-4 element tint frames.
   * When `reducedFlashEnabled || reducedMotion` is active, caps alpha <= 0.4 and limits flash rate <= 3 Hz.
   */
  triggerHitFlash(
    targetId: number | string,
    req: HitFlashRequest = {}
  ): HitFlashResult {
    const whiteFrames = clamp(Math.round(req.whiteFrames ?? 2), 1, 2);
    const tintFrames = clamp(Math.round(req.tintFrames ?? 3), 2, 4);
    const tintColor = req.tintColor ?? "#ffffff";
    const reduced = this.isReducedFlashActive();

    let slot = this.hitFlashes.get(targetId);
    if (reduced && slot && this.elapsedMs - slot.lastStartMs < REDUCED_FLASH_MIN_INTERVAL_MS) {
      return this.getHitFlash(targetId, this._flashOut, true);
    }

    const whiteDurSec = whiteFrames * HIT_FLASH_FRAME_SEC;
    const tintDurSec = tintFrames * HIT_FLASH_FRAME_SEC;
    if (!slot) {
      slot = {
        ageSec: 0,
        whiteDurSec,
        tintDurSec,
        tintColor,
        reducedAtStart: reduced,
        lastStartMs: this.elapsedMs,
      };
      this.hitFlashes.set(targetId, slot);
    } else {
      slot.ageSec = 0;
      slot.whiteDurSec = whiteDurSec;
      slot.tintDurSec = tintDurSec;
      slot.tintColor = tintColor;
      slot.reducedAtStart = reduced;
      slot.lastStartMs = this.elapsedMs;
    }

    return this.getHitFlash(targetId, this._flashOut, false);
  }

  getHitFlash(
    targetId: number | string,
    out: HitFlashResult = this._flashOut,
    throttledBy3Hz = false
  ): HitFlashResult {
    const slot = this.hitFlashes.get(targetId);
    const reduced = this.isReducedFlashActive() || Boolean(slot?.reducedAtStart);
    if (!slot) {
      out.active = false;
      out.phase = "none";
      out.color = "#ffffff";
      out.alpha = 0;
      out.throttledBy3Hz = throttledBy3Hz;
      return out;
    }

    const totalDur = slot.whiteDurSec + slot.tintDurSec;
    if (slot.ageSec >= totalDur) {
      out.active = false;
      out.phase = "none";
      out.color = slot.tintColor;
      out.alpha = 0;
      out.throttledBy3Hz = throttledBy3Hz;
      return out;
    }

    out.active = true;
    out.throttledBy3Hz = throttledBy3Hz;
    if (slot.ageSec < slot.whiteDurSec) {
      out.phase = "white";
      out.color = reduced ? "#cbd5e1" : "#ffffff";
      out.alpha = reduced ? REDUCED_FLASH_SAFE_ALPHA : 1;
    } else {
      out.phase = "tint";
      out.color = slot.tintColor;
      out.alpha = reduced ? Math.min(REDUCED_FLASH_MAX_ALPHA, 0.32) : 0.5;
    }
    return out;
  }

  /** Applies hitstop, shake, and hit-flash together from a `VfxCueSpec.juice` block. */
  applyCueJuice(
    juice: VfxCueJuiceSpec,
    opts: {
      coopConnected?: boolean;
      targetId?: number | string;
      angleRad?: number;
      crit?: boolean;
      reaction?: boolean;
      guardBreak?: boolean;
    } = {}
  ): HitstopTriggerResult {
    if (juice.shakePx > 0) {
      this.triggerShake({
        ampPx: juice.shakePx,
        angleRad: opts.angleRad,
        freqHz: juice.shakeFreqHz,
        decay: juice.shakeDecay,
      });
    }
    if (opts.targetId !== undefined && (juice.hitFlashWhiteFrames > 0 || juice.hitFlashTintFrames > 0)) {
      this.triggerHitFlash(opts.targetId, {
        whiteFrames: juice.hitFlashWhiteFrames,
        tintFrames: juice.hitFlashTintFrames,
        tintColor: juice.hitFlashTintHex,
      });
    }
    return this.triggerHitstop({
      durationMs: juice.hitstopMs,
      targetMicroFreezeMs: juice.coopTargetFreezeMs,
      coopConnected: opts.coopConnected,
      targetId: opts.targetId,
      crit: opts.crit,
      reaction: opts.reaction,
      guardBreak: opts.guardBreak,
    });
  }

  /** Advances hitstop, target micro-freezes, screen shake decay, and 2-phase hit flashes. */
  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.elapsedMs += dt * 1000;

    if (this.hitstopSec > 0) {
      this.hitstopSec = Math.max(0, this.hitstopSec - dt);
      if (this.hitstopSec === 0) {
        this.lastHitstopEndedAtMs = this.elapsedMs;
      }
    }

    for (const [id, slot] of this.targetFreezes) {
      slot.remainingSec -= dt;
      if (slot.remainingSec <= 0) {
        this.targetFreezes.delete(id);
      }
    }

    if (this.shakeAmp > 0) {
      this.shakeTime += dt;
      switch (this.shakeDecay) {
        case "linear_fast":
          this.shakeAmp = Math.max(0, this.shakeAmp - 24 * dt);
          break;
        case "linear_med":
          this.shakeAmp = Math.max(0, this.shakeAmp - 18 * dt);
          break;
        case "exp_12":
          this.shakeAmp = this.shakePeakAmp * Math.exp(-12 * this.shakeTime);
          break;
        case "exp_10":
          this.shakeAmp = this.shakePeakAmp * Math.exp(-10 * this.shakeTime);
          break;
        case "exp_7":
          this.shakeAmp = this.shakePeakAmp * Math.exp(-7 * this.shakeTime);
          break;
      }
      if (this.shakeAmp <= 0.15 || !this.isShakeAllowed()) {
        this.shakeAmp = 0;
        this.shakePeakAmp = 0;
      }
    }

    for (const [id, slot] of this.hitFlashes) {
      slot.ageSec += dt;
      const totalDur = slot.whiteDurSec + slot.tintDurSec;
      const stale = this.elapsedMs - slot.lastStartMs >= REDUCED_FLASH_MIN_INTERVAL_MS * 2;
      if (slot.ageSec >= totalDur && (!slot.reducedAtStart || stale)) {
        this.hitFlashes.delete(id);
      }
    }
  }
}
