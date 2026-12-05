import type { MapId } from "../data/types";

export const BGM_STORAGE_KEY = "pixtel_bgm_settings_v1";

export type BgmTrackId = MapId | "boss" | "login" | "create";

interface BgmTrackSpec {
  id: BgmTrackId;
  label: string;
  bpm: number;
  leadWave: OscillatorType;
  bassWave: OscillatorType;
  leadNotes: readonly number[]; // MIDI note numbers, 0 = rest
  bassNotes: readonly number[];
  leadGain: number;
  bassGain: number;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Distinct 16-bit JRPG chiptune BGM loops for every PIXTEL region + Boss encounters.
 * Uses pure Web Audio API oscillators (zero external audio bandwidth, zero GC per frame).
 */
export const BGM_TRACKS: Record<BgmTrackId, BgmTrackSpec> = {
  town: {
    id: "town",
    label: "Thị Trấn Khởi Nguyên",
    bpm: 102,
    leadWave: "triangle",
    bassWave: "sine",
    leadNotes: [72, 0, 76, 79, 84, 0, 79, 76, 74, 0, 77, 81, 79, 0, 76, 0],
    bassNotes: [48, 0, 55, 0, 52, 0, 55, 0, 50, 0, 57, 0, 55, 0, 52, 0],
    leadGain: 0.055,
    bassGain: 0.048,
  },
  meadow: {
    id: "meadow",
    label: "Đồng Cỏ Xám",
    bpm: 124,
    leadWave: "square",
    bassWave: "triangle",
    leadNotes: [67, 71, 74, 79, 78, 74, 71, 0, 72, 76, 79, 83, 81, 79, 74, 0],
    bassNotes: [43, 0, 50, 43, 47, 0, 50, 47, 48, 0, 55, 48, 50, 0, 54, 50],
    leadGain: 0.032,
    bassGain: 0.05,
  },
  quartz: {
    id: "quartz",
    label: "Rừng Thạch Anh",
    bpm: 114,
    leadWave: "triangle",
    bassWave: "triangle",
    leadNotes: [74, 77, 81, 0, 86, 84, 81, 77, 76, 79, 83, 0, 84, 81, 79, 0],
    bassNotes: [50, 0, 57, 0, 53, 0, 57, 0, 48, 0, 55, 0, 50, 0, 57, 0],
    leadGain: 0.05,
    bassGain: 0.045,
  },
  amber: {
    id: "amber",
    label: "Hầm Mỏ Hổ Phách",
    bpm: 128,
    leadWave: "sawtooth",
    bassWave: "triangle",
    leadNotes: [64, 0, 67, 71, 70, 67, 64, 0, 62, 64, 67, 71, 74, 71, 67, 0],
    bassNotes: [40, 40, 47, 40, 43, 43, 47, 43, 38, 38, 45, 38, 40, 40, 47, 43],
    leadGain: 0.025,
    bassGain: 0.055,
  },
  ruins: {
    id: "ruins",
    label: "Phế Tích Vô Sắc",
    bpm: 108,
    leadWave: "triangle",
    bassWave: "sawtooth",
    leadNotes: [69, 0, 72, 76, 75, 0, 72, 68, 69, 0, 76, 80, 81, 0, 76, 0],
    bassNotes: [45, 0, 52, 0, 44, 0, 51, 0, 45, 0, 52, 0, 40, 0, 47, 0],
    leadGain: 0.048,
    bassGain: 0.024,
  },
  marsh: {
    id: "marsh",
    label: "Đầm Lầy Mù Sương",
    bpm: 100,
    leadWave: "triangle",
    bassWave: "sine",
    leadNotes: [62, 65, 0, 68, 67, 65, 62, 0, 60, 63, 0, 67, 65, 62, 0, 0],
    bassNotes: [38, 0, 45, 0, 41, 0, 44, 0, 36, 0, 43, 0, 38, 0, 45, 0],
    leadGain: 0.048,
    bassGain: 0.052,
  },
  beach: {
    id: "beach",
    label: "Bãi Biển San Hô",
    bpm: 118,
    leadWave: "triangle",
    bassWave: "sine",
    leadNotes: [76, 79, 83, 81, 79, 76, 74, 0, 72, 76, 79, 81, 79, 76, 72, 0],
    bassNotes: [48, 0, 55, 48, 53, 0, 57, 53, 55, 0, 59, 55, 48, 0, 55, 0],
    leadGain: 0.052,
    bassGain: 0.048,
  },
  ice_cave: {
    id: "ice_cave",
    label: "Hang Băng Lam",
    bpm: 106,
    leadWave: "sine",
    bassWave: "triangle",
    leadNotes: [81, 0, 84, 88, 91, 88, 84, 0, 79, 0, 83, 86, 88, 84, 81, 0],
    bassNotes: [45, 0, 52, 0, 48, 0, 55, 0, 43, 0, 50, 0, 45, 0, 52, 0],
    leadGain: 0.052,
    bassGain: 0.042,
  },
  volcano: {
    id: "volcano",
    label: "Núi Lửa Tro Đỏ",
    bpm: 138,
    leadWave: "sawtooth",
    bassWave: "square",
    leadNotes: [62, 65, 68, 69, 68, 65, 62, 61, 62, 69, 74, 73, 74, 69, 65, 0],
    bassNotes: [38, 38, 45, 38, 41, 41, 44, 41, 38, 38, 45, 38, 37, 37, 44, 41],
    leadGain: 0.025,
    bassGain: 0.028,
  },
  dungeon_sanctum: {
    id: "dungeon_sanctum",
    label: "Thánh Điện Vô Sắc",
    bpm: 132,
    leadWave: "square",
    bassWave: "triangle",
    leadNotes: [69, 72, 76, 75, 72, 69, 68, 72, 76, 79, 81, 79, 76, 74, 72, 0],
    bassNotes: [45, 0, 52, 45, 44, 0, 50, 44, 43, 0, 50, 43, 41, 43, 45, 0],
    leadGain: 0.028,
    bassGain: 0.044,
  },
  boss: {
    id: "boss",
    label: "Đấu Trường Thủ Lĩnh",
    bpm: 152,
    leadWave: "square",
    bassWave: "sawtooth",
    leadNotes: [69, 72, 76, 75, 76, 79, 76, 72, 74, 77, 81, 80, 81, 84, 81, 76],
    bassNotes: [45, 45, 52, 45, 43, 43, 50, 43, 41, 41, 48, 41, 40, 40, 47, 44],
    leadGain: 0.032,
    bassGain: 0.028,
  },
  login: {
    id: "login",
    label: "Cổng Hoàng Hôn Aethel-16",
    bpm: 92,
    leadWave: "triangle",
    bassWave: "sine",
    leadNotes: [64, 0, 67, 71, 72, 0, 71, 67, 62, 0, 67, 69, 67, 0, 64, 0],
    bassNotes: [40, 0, 47, 0, 48, 0, 43, 0, 38, 0, 45, 0, 43, 0, 40, 0],
    leadGain: 0.044,
    bassGain: 0.048,
  },
  create: {
    id: "create",
    label: "Khởi Tạo Anh Hùng",
    bpm: 112,
    leadWave: "triangle",
    bassWave: "triangle",
    leadNotes: [67, 71, 74, 0, 79, 76, 74, 71, 72, 74, 76, 79, 76, 0, 74, 0],
    bassNotes: [43, 0, 50, 0, 48, 0, 55, 0, 45, 0, 52, 0, 50, 0, 43, 0],
    leadGain: 0.046,
    bassGain: 0.046,
  },
};

export interface BgmSequencerOptions {
  storage?: Pick<Storage, "getItem" | "setItem">;
  contextFactory?: () => AudioContext | null;
}

export class BgmSequencer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private currentTrack: BgmTrackId | null = null;
  private stepIdx = 0;
  private volume = 0.45;
  private muted = false;
  private visibilityBound = false;
  private readonly storage?: Pick<Storage, "getItem" | "setItem">;
  private readonly contextFactory?: () => AudioContext | null;
  private listeners = new Set<(muted: boolean, volume: number, track: BgmTrackId | null) => void>();

  constructor(storageOrOpts?: Pick<Storage, "getItem" | "setItem"> | BgmSequencerOptions) {
    if (storageOrOpts && "getItem" in storageOrOpts) {
      this.storage = storageOrOpts;
    } else if (storageOrOpts) {
      this.storage = storageOrOpts.storage;
      this.contextFactory = storageOrOpts.contextFactory;
    }
    this.loadSettings();
  }

  private getStore(): Pick<Storage, "getItem" | "setItem"> | undefined {
    if (this.storage) return this.storage;
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    return undefined;
  }

  private loadSettings() {
    try {
      const raw = this.getStore()?.getItem(BGM_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { volume?: unknown; muted?: unknown };
      if (typeof parsed.volume === "number" && Number.isFinite(parsed.volume)) {
        this.volume = Math.max(0, Math.min(1, parsed.volume));
      }
      if (typeof parsed.muted === "boolean") {
        this.muted = parsed.muted;
      }
    } catch {
      // ignore invalid storage
    }
  }

  private persistSettings() {
    try {
      this.getStore()?.setItem(
        BGM_STORAGE_KEY,
        JSON.stringify({ volume: this.volume, muted: this.muted })
      );
    } catch {
      // ignore
    }
  }

  private notify() {
    for (const fn of this.listeners) fn(this.muted, this.volume, this.currentTrack);
  }

  onChange(fn: (muted: boolean, volume: number, track: BgmTrackId | null) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getVolume(): number {
    return this.volume;
  }

  isMuted(): boolean {
    return this.muted;
  }

  getCurrentTrack(): BgmTrackId | null {
    return this.currentTrack;
  }

  isPlaying(): boolean {
    return this.timer !== null && this.isAudioRunning();
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.volume > 0 && this.muted) this.muted = false;
    this.applyMasterGain();
    this.persistSettings();
    this.notify();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.applyMasterGain();
    this.persistSettings();
    this.notify();
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private isAudioRunning(): boolean {
    return Boolean(this.ctx && this.masterGain && this.ctx.state === "running");
  }

  private ensurePlaybackStarted() {
    if (!this.currentTrack || this.timer !== null) return;
    if (!this.isAudioRunning()) return;
    this.restartLoop();
  }

  private bindVisibilityHandler() {
    if (
      this.visibilityBound ||
      typeof document === "undefined" ||
      typeof document.addEventListener !== "function"
    ) {
      return;
    }
    this.visibilityBound = true;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (this.ctx && this.masterGain) {
          try {
            this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
          } catch {
            this.masterGain.gain.value = 0;
          }
        }
        return;
      }
      if (document.visibilityState === "visible" && this.ctx) {
        this.applyMasterGain();
        if (
          this.ctx.state !== "running" &&
          this.ctx.state !== "closed" &&
          typeof this.ctx.resume === "function"
        ) {
          const targetCtx = this.ctx;
          void targetCtx
            .resume()
            .then(() => {
              if (this.ctx === targetCtx && this.isAudioRunning()) {
                this.applyMasterGain();
                this.ensurePlaybackStarted();
              }
            })
            .catch(() => {});
        }
      }
    });
  }

  private playSilentIosUnlockPulse() {
    if (!this.ctx) return;
    try {
      if (typeof this.ctx.createBuffer !== "function" || typeof this.ctx.createBufferSource !== "function") {
        return;
      }
      const buf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate || 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  unlock(sharedCtx?: AudioContext | null) {
    if (sharedCtx) {
      if (this.ctx !== sharedCtx) {
        if (this.masterGain) {
          try {
            this.masterGain.disconnect();
          } catch {
            // ignore
          }
          this.masterGain = null;
        }
        this.ctx = sharedCtx;
      }
    } else {
      if (this.ctx && this.ctx.state === "closed") {
        if (this.masterGain) {
          try {
            this.masterGain.disconnect();
          } catch {
            // ignore
          }
        }
        this.ctx = null;
        this.masterGain = null;
      }
      if (!this.ctx) {
        let created: AudioContext | null = null;
        if (this.contextFactory) {
          created = this.contextFactory();
        } else if (typeof window !== "undefined") {
          const AudioCtor =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtor) {
            try {
              created = new AudioCtor();
            } catch {
              return;
            }
          }
        }
        if (!created) return;
        this.ctx = created;
      }
    }

    if (!this.ctx) return;
    this.bindVisibilityHandler();

    if (!this.masterGain) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);
      this.applyMasterGain();
      if (!sharedCtx) {
        this.playSilentIosUnlockPulse();
      }
    }

    const state = this.ctx.state as string;
    if (state === "running") {
      this.ensurePlaybackStarted();
      return;
    }

    if (state !== "closed" && typeof this.ctx.resume === "function") {
      const targetCtx = this.ctx;
      const resumeRes = targetCtx.resume();
      if (resumeRes && typeof resumeRes.then === "function") {
        void resumeRes
          .then(() => {
            if (this.ctx === targetCtx && this.isAudioRunning()) {
              this.ensurePlaybackStarted();
            }
          })
          .catch(() => {});
      }
      if (this.isAudioRunning()) {
        this.ensurePlaybackStarted();
      }
    }
  }

  private applyMasterGain() {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : this.volume;
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    } catch {
      this.masterGain.gain.value = target;
    }
  }

  setTrack(track: BgmTrackId, crossFadeMs = 240) {
    if (this.currentTrack === track) {
      if (this.timer === null && this.isAudioRunning()) {
        this.restartLoop();
      }
      return;
    }
    const hadTrack = this.currentTrack !== null && this.isAudioRunning();
    this.currentTrack = track;
    this.stepIdx = 0;
    if (hadTrack && this.ctx && this.masterGain && !this.muted) {
      const now = this.ctx.currentTime;
      const halfSec = Math.max(0.06, crossFadeMs / 2000);
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, halfSec * 0.45);
        this.masterGain.gain.setTargetAtTime(this.volume, now + halfSec, halfSec * 0.65);
      } catch {
        this.applyMasterGain();
      }
    }
    if (this.isAudioRunning()) {
      this.restartLoop();
    } else if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.notify();
  }

  stop() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.currentTrack = null;
    this.stepIdx = 0;
    this.notify();
  }

  private restartLoop() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (!this.currentTrack || typeof setInterval === "undefined") return;
    const spec = BGM_TRACKS[this.currentTrack];
    const stepMs = Math.max(90, Math.round((60_000 / spec.bpm) / 2)); // 8th-note steps
    this.timer = setInterval(() => this.tickStep(spec), stepMs);
    if (this.isAudioRunning()) {
      this.tickStep(spec);
    }
  }

  private tickStep(spec: BgmTrackSpec) {
    if (this.muted || this.volume <= 0 || !this.ctx || !this.masterGain) return;
    if (this.ctx.state !== "running") return;
    if (typeof document !== "undefined" && document.hidden) return;

    const idx = this.stepIdx % spec.leadNotes.length;
    this.stepIdx = (this.stepIdx + 1) % spec.leadNotes.length;
    const now = this.ctx.currentTime;
    const stepSec = (60 / spec.bpm) / 2;

    const leadMidi = spec.leadNotes[idx];
    if (leadMidi > 0) {
      this.playVoice(midiToHz(leadMidi), spec.leadWave, spec.leadGain, stepSec * 0.85, now);
    }
    const bassMidi = spec.bassNotes[idx];
    if (bassMidi > 0) {
      this.playVoice(midiToHz(bassMidi), spec.bassWave, spec.bassGain, stepSec * 0.92, now);
    }
  }

  private playVoice(freq: number, wave: OscillatorType, gainAmt: number, dur: number, startTime: number) {
    if (!this.ctx || !this.masterGain) return;
    if (
      !Number.isFinite(freq) || freq <= 0 ||
      !Number.isFinite(dur) || dur <= 0 ||
      !Number.isFinite(startTime) ||
      !Number.isFinite(gainAmt)
    ) {
      return;
    }
    const safeFreq = Math.max(20, Math.min(20000, freq));
    const safeGain = Math.max(0.0002, Math.min(1.0, gainAmt));
    const safeDur = Math.max(0.05, Math.min(10.0, dur));
    try {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(safeFreq, startTime);

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.exponentialRampToValueAtTime(safeGain, startTime + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDur);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(startTime);
      osc.stop(startTime + safeDur + 0.02);
    } catch {
      // Ignore transient WebAudio scheduling errors during track switches
    }
  }
}

export const bgm = new BgmSequencer();
