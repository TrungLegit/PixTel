import type { MapId } from "../data/types";

export const BGM_STORAGE_KEY = "pixtel_bgm_settings_v1";

export type BgmTrackId = MapId | "boss" | "login" | "create";

export type PercHit = "." | "K" | "S" | "H" | "T" | "C";

export const PRE_GAME_BGM_TRACKS: ReadonlySet<BgmTrackId> = new Set<BgmTrackId>(["login", "create"]);

export function isPreGameBgmTrack(track: BgmTrackId | null): boolean {
  return track !== null && PRE_GAME_BGM_TRACKS.has(track);
}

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
  // Optional orchestral 16-bit layers for epic title / hero-select / boss themes
  harmonyWave?: OscillatorType;
  harmonyNotes?: readonly number[];
  harmonyGain?: number;
  arpWave?: OscillatorType;
  arpNotes?: readonly number[];
  arpGain?: number;
  padChords?: ReadonlyArray<readonly number[] | null>;
  padGain?: number;
  padSteps?: number;
  percPattern?: readonly PercHit[];
  percGain?: number;
  detuneLeadCents?: number;
  cutoffHz?: number;
}

const MIDI_TO_HZ_LUT = new Float64Array(128);
for (let m = 0; m < 128; m++) {
  MIDI_TO_HZ_LUT[m] = 440 * Math.pow(2, (m - 69) / 12);
}

// Pre-allocated deterministic LFSR white noise lookup table (reused to populate AudioBuffer once per context)
const BGM_NOISE_LUT_LEN = 8192;
const BGM_NOISE_LUT = new Float32Array(BGM_NOISE_LUT_LEN);
{
  let seed = 0x51a7f321;
  for (let i = 0; i < BGM_NOISE_LUT_LEN; i++) {
    seed = (seed * 1664525 + 1013904223) | 0;
    BGM_NOISE_LUT[i] = (seed >>> 16) / 32768 - 1;
  }
}

function midiToHz(midi: number): number {
  const idx = midi | 0;
  if (idx === midi && idx >= 0 && idx < 128) {
    return MIDI_TO_HZ_LUT[idx];
  }
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Distinct 16-bit JRPG orchestral & chiptune BGM loops for every PIXTEL region,
 * Boss encounters, Epic Title Overture ("login"), and Hall of Heroes ("create").
 * Uses pure Web Audio API oscillators + cached noise percussion (zero external bandwidth, zero GC per frame).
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
    leadGain: 0.06,
    bassGain: 0.052,
  },
  meadow: {
    id: "meadow",
    label: "Đồng Cỏ Xám",
    bpm: 124,
    leadWave: "square",
    bassWave: "triangle",
    leadNotes: [67, 71, 74, 79, 78, 74, 71, 0, 72, 76, 79, 83, 81, 79, 74, 0],
    bassNotes: [43, 0, 50, 43, 47, 0, 50, 47, 48, 0, 55, 48, 50, 0, 54, 50],
    leadGain: 0.036,
    bassGain: 0.052,
  },
  quartz: {
    id: "quartz",
    label: "Rừng Thạch Anh",
    bpm: 114,
    leadWave: "triangle",
    bassWave: "triangle",
    leadNotes: [74, 77, 81, 0, 86, 84, 81, 77, 76, 79, 83, 0, 84, 81, 79, 0],
    bassNotes: [50, 0, 57, 0, 53, 0, 57, 0, 48, 0, 55, 0, 50, 0, 57, 0],
    leadGain: 0.052,
    bassGain: 0.048,
  },
  amber: {
    id: "amber",
    label: "Hầm Mỏ Hổ Phách",
    bpm: 128,
    leadWave: "sawtooth",
    bassWave: "triangle",
    leadNotes: [64, 0, 67, 71, 70, 67, 64, 0, 62, 64, 67, 71, 74, 71, 67, 0],
    bassNotes: [40, 40, 47, 40, 43, 43, 47, 43, 38, 38, 45, 38, 40, 40, 47, 43],
    leadGain: 0.028,
    bassGain: 0.056,
  },
  ruins: {
    id: "ruins",
    label: "Phế Tích Vô Sắc",
    bpm: 108,
    leadWave: "triangle",
    bassWave: "sawtooth",
    leadNotes: [69, 0, 72, 76, 75, 0, 72, 68, 69, 0, 76, 80, 81, 0, 76, 0],
    bassNotes: [45, 0, 52, 0, 44, 0, 51, 0, 45, 0, 52, 0, 40, 0, 47, 0],
    leadGain: 0.05,
    bassGain: 0.026,
  },
  marsh: {
    id: "marsh",
    label: "Đầm Lầy Mù Sương",
    bpm: 100,
    leadWave: "triangle",
    bassWave: "sine",
    leadNotes: [62, 65, 0, 68, 67, 65, 62, 0, 60, 63, 0, 67, 65, 62, 0, 0],
    bassNotes: [38, 0, 45, 0, 41, 0, 44, 0, 36, 0, 43, 0, 38, 0, 45, 0],
    leadGain: 0.05,
    bassGain: 0.054,
  },
  beach: {
    id: "beach",
    label: "Bãi Biển San Hô",
    bpm: 118,
    leadWave: "triangle",
    bassWave: "sine",
    leadNotes: [76, 79, 83, 81, 79, 76, 74, 0, 72, 76, 79, 81, 79, 76, 72, 0],
    bassNotes: [48, 0, 55, 48, 53, 0, 57, 53, 55, 0, 59, 55, 48, 0, 55, 0],
    leadGain: 0.054,
    bassGain: 0.05,
  },
  ice_cave: {
    id: "ice_cave",
    label: "Hang Băng Lam",
    bpm: 106,
    leadWave: "sine",
    bassWave: "triangle",
    leadNotes: [81, 0, 84, 88, 91, 88, 84, 0, 79, 0, 83, 86, 88, 84, 81, 0],
    bassNotes: [45, 0, 52, 0, 48, 0, 55, 0, 43, 0, 50, 0, 45, 0, 52, 0],
    leadGain: 0.054,
    bassGain: 0.044,
  },
  volcano: {
    id: "volcano",
    label: "Núi Lửa Tro Đỏ",
    bpm: 138,
    leadWave: "sawtooth",
    bassWave: "square",
    leadNotes: [62, 65, 68, 69, 68, 65, 62, 61, 62, 69, 74, 73, 74, 69, 65, 0],
    bassNotes: [38, 38, 45, 38, 41, 41, 44, 41, 38, 38, 45, 38, 37, 37, 44, 41],
    leadGain: 0.028,
    bassGain: 0.03,
  },
  dungeon_sanctum: {
    id: "dungeon_sanctum",
    label: "Thánh Điện Vô Sắc",
    bpm: 132,
    leadWave: "square",
    bassWave: "triangle",
    leadNotes: [69, 72, 76, 75, 72, 69, 68, 72, 76, 79, 81, 79, 76, 74, 72, 0],
    bassNotes: [45, 0, 52, 45, 44, 0, 50, 44, 43, 0, 50, 43, 41, 43, 45, 0],
    leadGain: 0.032,
    bassGain: 0.046,
  },
  boss: {
    id: "boss",
    label: "Đấu Trường Thủ Lĩnh",
    bpm: 152,
    leadWave: "square",
    bassWave: "sawtooth",
    harmonyWave: "triangle",
    leadNotes: [69, 72, 76, 75, 76, 79, 76, 72, 74, 77, 81, 80, 81, 84, 81, 76],
    harmonyNotes: [64, 0, 69, 0, 71, 74, 71, 67, 69, 0, 74, 0, 76, 79, 76, 71],
    bassNotes: [45, 45, 52, 45, 43, 43, 50, 43, 41, 41, 48, 41, 40, 40, 47, 44],
    percPattern: ["C", "H", "S", "K", "T", "H", "S", "H", "K", "H", "S", "K", "T", "K", "S", "S"],
    leadGain: 0.036,
    harmonyGain: 0.034,
    bassGain: 0.03,
    percGain: 0.085,
    cutoffHz: 4600,
  },
  // EPIC 64-STEP FANTASY TITLE OVERTURE (D Minor -> F Major -> Bb -> C -> A7 -> Dm)
  login: {
    id: "login",
    label: "Khúc Khải Hoàn Aethel-16",
    bpm: 126,
    leadWave: "sawtooth",
    harmonyWave: "triangle",
    arpWave: "triangle",
    bassWave: "triangle",
    detuneLeadCents: 6,
    cutoffHz: 4200,
    leadNotes: [
      // A: Heroic Horn Call (Dm -> Bb -> C -> Dm)
      74, 0, 74, 77, 81, 0, 79, 77, 74, 0, 70, 74, 76, 0, 79, 76,
      // A': Rising Adventure Fanfare (Dm -> Bb -> C -> A7)
      74, 0, 77, 81, 86, 0, 84, 81, 79, 81, 84, 81, 79, 0, 76, 0,
      // B: Soaring Heroic Chorus (Bb -> C -> F -> Dm -> Gm -> C -> F -> A7)
      82, 0, 81, 79, 77, 79, 81, 84, 86, 0, 84, 81, 79, 0, 77, 74,
      // C: Climactic Resolution (Bb -> C -> Dm -> Gm -> A7 -> Dm)
      82, 81, 79, 77, 79, 81, 84, 86, 88, 0, 86, 85, 86, 0, 81, 0,
    ],
    harmonyNotes: [
      // 3rd/5th orchestral brass & string counter-line
      69, 0, 69, 72, 74, 0, 72, 70, 70, 0, 65, 70, 72, 0, 76, 72,
      69, 0, 72, 74, 81, 0, 79, 77, 76, 77, 79, 76, 73, 0, 69, 0,
      77, 0, 76, 74, 72, 74, 77, 79, 81, 0, 79, 77, 74, 0, 72, 69,
      77, 76, 74, 72, 74, 76, 79, 81, 81, 0, 81, 79, 81, 0, 74, 0,
    ],
    arpNotes: [
      // Shimmering fantasy crystal harp arpeggios
      62, 65, 69, 74, 62, 65, 69, 74, 58, 62, 65, 70, 60, 64, 67, 72,
      62, 65, 69, 74, 58, 62, 65, 70, 60, 64, 67, 72, 57, 61, 64, 69,
      58, 62, 65, 70, 60, 64, 67, 72, 65, 69, 72, 77, 62, 65, 69, 74,
      55, 58, 62, 67, 60, 64, 67, 72, 57, 61, 64, 69, 62, 65, 69, 74,
    ],
    bassNotes: [
      // Driving heroic octave bass
      38, 38, 50, 38, 38, 38, 50, 45, 34, 34, 46, 34, 36, 36, 48, 43,
      38, 38, 50, 38, 34, 34, 46, 34, 36, 36, 48, 36, 33, 33, 45, 40,
      34, 34, 46, 34, 36, 36, 48, 36, 41, 41, 53, 41, 38, 38, 50, 45,
      43, 43, 55, 43, 36, 36, 48, 36, 33, 33, 45, 45, 38, 50, 45, 38,
    ],
    padChords: [
      // Warm sustained triad pads every 8 steps (index % 8 === 0)
      [50, 57, 62], null, null, null, null, null, null, null,
      [46, 53, 58], null, null, null, [48, 55, 60], null, null, null,
      [50, 57, 62], null, null, null, [46, 53, 58], null, null, null,
      [48, 55, 60], null, null, null, [45, 52, 57], null, null, null,
      [46, 53, 58], null, null, null, [48, 55, 60], null, null, null,
      [53, 57, 65], null, null, null, [50, 57, 62], null, null, null,
      [43, 50, 55], null, null, null, [48, 55, 60], null, null, null,
      [45, 52, 57], null, null, null, [50, 57, 62], null, null, null,
    ],
    percPattern: [
      "C", ".", "H", "K", "T", "H", "S", "H", "K", "H", "T", "K", "S", "H", "K", "S",
      "T", "H", "S", "K", "T", "H", "S", "H", "K", "K", "S", "H", "T", "K", "S", "S",
      "C", "H", "K", "H", "S", "H", "K", "T", "K", "H", "S", "K", "T", "H", "S", "H",
      "K", "H", "S", "K", "T", "K", "S", "H", "T", "K", "S", "K", "C", "T", "S", "S",
    ],
    leadGain: 0.044,
    harmonyGain: 0.044,
    arpGain: 0.032,
    bassGain: 0.072,
    padGain: 0.022,
    padSteps: 4,
    percGain: 0.088,
  },
  // EPIC 64-STEP HERO SELECTION ANTHEM (E Minor -> G Major -> C -> D -> B7 -> Em)
  create: {
    id: "create",
    label: "Triệu Hồi Anh Hùng",
    bpm: 132,
    leadWave: "square",
    harmonyWave: "sawtooth",
    arpWave: "triangle",
    bassWave: "triangle",
    detuneLeadCents: 5,
    cutoffHz: 4600,
    leadNotes: [
      // A: Noble Call to Arms (Em -> C -> D -> Em)
      76, 0, 79, 83, 83, 0, 81, 79, 76, 79, 81, 79, 78, 0, 74, 0,
      // A': Blade & Magic Stride (Em -> C -> D -> B7)
      76, 0, 79, 83, 88, 0, 86, 83, 84, 83, 81, 79, 83, 0, 78, 0,
      // B: Hall of Heroes Chorus (C -> D -> G -> Em -> Am -> D -> G -> B7)
      84, 0, 83, 81, 79, 81, 83, 86, 88, 0, 86, 83, 81, 0, 79, 76,
      // C: Destiny Fanfare (C -> D -> Em -> Am -> B7 -> Em)
      84, 83, 81, 79, 81, 83, 86, 88, 90, 0, 88, 86, 88, 0, 83, 0,
    ],
    harmonyNotes: [
      71, 0, 74, 76, 76, 0, 74, 72, 72, 74, 76, 74, 74, 0, 69, 0,
      71, 0, 74, 76, 83, 0, 81, 79, 79, 78, 76, 74, 78, 0, 75, 0,
      79, 0, 78, 76, 74, 76, 79, 81, 83, 0, 81, 79, 76, 0, 74, 71,
      79, 78, 76, 74, 76, 78, 81, 83, 83, 0, 83, 81, 83, 0, 76, 0,
    ],
    arpNotes: [
      64, 67, 71, 76, 64, 67, 71, 76, 60, 64, 67, 72, 62, 66, 69, 74,
      64, 67, 71, 76, 60, 64, 67, 72, 62, 66, 69, 74, 59, 63, 66, 71,
      60, 64, 67, 72, 62, 66, 69, 74, 67, 71, 74, 79, 64, 67, 71, 76,
      57, 60, 64, 69, 62, 66, 69, 74, 59, 63, 66, 71, 64, 67, 71, 76,
    ],
    bassNotes: [
      40, 40, 52, 40, 40, 40, 52, 47, 36, 36, 48, 36, 38, 38, 50, 45,
      40, 40, 52, 40, 36, 36, 48, 36, 38, 38, 50, 38, 35, 35, 47, 42,
      36, 36, 48, 36, 38, 38, 50, 38, 43, 43, 55, 43, 40, 40, 52, 47,
      45, 45, 57, 45, 38, 38, 50, 38, 35, 35, 47, 47, 40, 52, 47, 40,
    ],
    padChords: [
      [52, 59, 64], null, null, null, null, null, null, null,
      [48, 55, 60], null, null, null, [50, 57, 62], null, null, null,
      [52, 59, 64], null, null, null, [48, 55, 60], null, null, null,
      [50, 57, 62], null, null, null, [47, 54, 59], null, null, null,
      [48, 55, 60], null, null, null, [50, 57, 62], null, null, null,
      [55, 59, 67], null, null, null, [52, 59, 64], null, null, null,
      [45, 52, 57], null, null, null, [50, 57, 62], null, null, null,
      [47, 54, 59], null, null, null, [52, 59, 64], null, null, null,
    ],
    percPattern: [
      "C", "H", "K", "H", "S", "H", "K", "T", "K", "H", "S", "K", "T", "H", "S", "S",
      "K", "H", "S", "K", "T", "H", "S", "H", "K", "K", "S", "H", "T", "K", "S", "S",
      "C", "H", "K", "H", "S", "H", "K", "T", "K", "H", "S", "K", "T", "H", "S", "H",
      "K", "H", "S", "K", "T", "K", "S", "H", "T", "K", "S", "K", "C", "T", "S", "S",
    ],
    leadGain: 0.036,
    harmonyGain: 0.024,
    arpGain: 0.034,
    bassGain: 0.072,
    padGain: 0.022,
    padSteps: 4,
    percGain: 0.092,
  },
};

export interface BgmSequencerOptions {
  storage?: Pick<Storage, "getItem" | "setItem">;
  contextFactory?: () => AudioContext | null;
}

export class BgmSequencer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compNode: DynamicsCompressorNode | null = null;
  private busInput: AudioNode | null = null;
  private toneFilter: BiquadFilterNode | null = null;
  private percFilters: Partial<Record<"S" | "H" | "C", BiquadFilterNode>> = {};
  private noiseBuffer: AudioBuffer | null = null;
  private silentUnlockBuf: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private currentTrack: BgmTrackId | null = null;
  private stepIdx = 0;
  private volume = 0.58;
  private muted = false;
  private visibilityBound = false;
  private globalUnlockBound = false;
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

  isWaitingForGesture(): boolean {
    return this.currentTrack !== null && !this.muted && !this.isAudioRunning();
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

  /**
   * Automatically unlocks WebAudio on the very first user gesture anywhere on the page
   * so title/login & character-select epic BGM begins immediately when the user interacts.
   */
  private bindGlobalAutoUnlock() {
    if (
      this.globalUnlockBound ||
      this.contextFactory ||
      typeof window === "undefined" ||
      typeof window.addEventListener !== "function"
    ) {
      return;
    }
    this.globalUnlockBound = true;
    const onGesture = () => {
      if (this.isAudioRunning()) {
        this.ensurePlaybackStarted();
        return;
      }
      this.unlock();
    };
    for (const ev of ["pointerdown", "touchstart", "keydown", "click"] as const) {
      window.addEventListener(ev, onGesture, { capture: true, passive: true });
    }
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

  private resetAudioBusNodes() {
    const disconnectSafe = (node: { disconnect?: () => void } | null | undefined) => {
      if (!node || typeof node.disconnect !== "function") return;
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    };
    disconnectSafe(this.percFilters.S);
    disconnectSafe(this.percFilters.H);
    disconnectSafe(this.percFilters.C);
    disconnectSafe(this.toneFilter);
    disconnectSafe(this.compNode);
    disconnectSafe(this.masterGain);
    this.percFilters = {};
    this.toneFilter = null;
    this.compNode = null;
    this.busInput = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.silentUnlockBuf = null;
  }

  private playSilentIosUnlockPulse() {
    if (!this.ctx) return;
    try {
      if (typeof this.ctx.createBuffer !== "function" || typeof this.ctx.createBufferSource !== "function") {
        return;
      }
      if (!this.silentUnlockBuf) {
        this.silentUnlockBuf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate || 22050);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = this.silentUnlockBuf;
      src.onended = () => {
        src.onended = null;
        try {
          (src as unknown as { disconnect?: () => void }).disconnect?.();
        } catch {
          // ignore
        }
      };
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  private buildMasterBus() {
    if (!this.ctx) return;
    this.resetAudioBusNodes();
    this.masterGain = this.ctx.createGain();

    let head: AudioNode = this.masterGain;
    try {
      if (typeof this.ctx.createDynamicsCompressor === "function") {
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 4;
        comp.attack.value = 0.005;
        comp.release.value = 0.14;
        comp.connect(this.masterGain);
        this.compNode = comp;
        head = comp;
      }
    } catch {
      this.compNode = null;
      head = this.masterGain;
    }

    try {
      if (typeof this.ctx.createBiquadFilter === "function") {
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 4800;
        filter.Q.value = 0.7;
        filter.connect(head);
        this.toneFilter = filter;
        head = filter;
      }
    } catch {
      this.toneFilter = null;
    }

    this.busInput = head;
    try {
      if (typeof this.ctx.createBiquadFilter === "function") {
        const mkPercFilter = (type: BiquadFilterType, freq: number): BiquadFilterNode => {
          const f = this.ctx!.createBiquadFilter();
          f.type = type;
          f.frequency.value = freq;
          f.connect(head);
          return f;
        };
        this.percFilters.S = mkPercFilter("bandpass", 1900);
        this.percFilters.C = mkPercFilter("highpass", 4200);
        this.percFilters.H = mkPercFilter("highpass", 6200);
      }
    } catch {
      this.percFilters = {};
    }

    // Pre-allocate shared white noise buffer once on unlock (0 per-step createBuffer GC)
    this.getNoiseBuffer();
    this.masterGain.connect(this.ctx.destination);
    this.applyMasterGain();
  }

  private getNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx || typeof this.ctx.createBuffer !== "function") return null;
    if (this.noiseBuffer) return this.noiseBuffer;
    try {
      const rate = this.ctx.sampleRate || 22050;
      const len = Math.max(1024, Math.floor(rate * 0.28));
      const buf = this.ctx.createBuffer(1, len, rate);
      const ch = buf.getChannelData(0);
      // Fill from pre-computed deterministic LFSR white noise LUT
      for (let i = 0; i < len; i++) {
        ch[i] = BGM_NOISE_LUT[i % BGM_NOISE_LUT_LEN];
      }
      this.noiseBuffer = buf;
      return buf;
    } catch {
      return null;
    }
  }

  unlock(sharedCtx?: AudioContext | null) {
    if (sharedCtx) {
      if (this.ctx !== sharedCtx) {
        this.resetAudioBusNodes();
        this.ctx = sharedCtx;
      }
    } else {
      if (this.ctx && this.ctx.state === "closed") {
        this.resetAudioBusNodes();
        this.ctx = null;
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
    this.bindGlobalAutoUnlock();

    if (!this.masterGain) {
      this.buildMasterBus();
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
              this.notify();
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
    this.bindGlobalAutoUnlock();
    if (this.currentTrack === track) {
      if (this.timer === null && this.isAudioRunning()) {
        this.restartLoop();
      }
      return;
    }
    const hadTrack = this.currentTrack !== null && this.isAudioRunning();
    this.currentTrack = track;
    this.stepIdx = 0;

    if (this.toneFilter && this.ctx) {
      const cutoff = BGM_TRACKS[track].cutoffHz ?? 5200;
      try {
        this.toneFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.08);
      } catch {
        this.toneFilter.frequency.value = cutoff;
      }
    }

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
    if (this.toneFilter && this.ctx) {
      const cutoff = spec.cutoffHz ?? 5200;
      try {
        this.toneFilter.frequency.setValueAtTime(cutoff, this.ctx.currentTime);
      } catch {
        this.toneFilter.frequency.value = cutoff;
      }
    }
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

    // 1. Lead melody (optional rich dual-detuned orchestral brass/strings)
    const leadMidi = spec.leadNotes[idx];
    if (leadMidi > 0) {
      const hz = midiToHz(leadMidi);
      if (spec.detuneLeadCents && spec.detuneLeadCents > 0) {
        this.playVoice(hz, spec.leadWave, spec.leadGain * 0.62, stepSec * 0.92, now, -spec.detuneLeadCents);
        this.playVoice(hz, spec.leadWave, spec.leadGain * 0.52, stepSec * 0.92, now, spec.detuneLeadCents);
      } else {
        this.playVoice(hz, spec.leadWave, spec.leadGain, stepSec * 0.88, now);
      }
    }

    // 2. Harmonic counter-melody / soaring strings
    if (spec.harmonyNotes && spec.harmonyWave && spec.harmonyGain) {
      const harmMidi = spec.harmonyNotes[idx % spec.harmonyNotes.length];
      if (harmMidi > 0) {
        this.playVoice(midiToHz(harmMidi), spec.harmonyWave, spec.harmonyGain, stepSec * 0.9, now);
      }
    }

    // 3. Fantasy harp / crystal arpeggios
    if (spec.arpNotes && spec.arpWave && spec.arpGain) {
      const arpMidi = spec.arpNotes[idx % spec.arpNotes.length];
      if (arpMidi > 0) {
        this.playVoice(midiToHz(arpMidi), spec.arpWave, spec.arpGain, stepSec * 0.62, now);
      }
    }

    // 4. Driving octave bass
    const bassMidi = spec.bassNotes[idx % spec.bassNotes.length];
    if (bassMidi > 0) {
      this.playVoice(midiToHz(bassMidi), spec.bassWave, spec.bassGain, stepSec * 0.94, now);
    }

    // 5. Warm sustained orchestral / choir chord pads
    if (spec.padChords && spec.padGain) {
      const chord = spec.padChords[idx % spec.padChords.length];
      if (chord && chord.length > 0) {
        const padDur = stepSec * (spec.padSteps ?? 4) * 0.98;
        const perNoteGain = spec.padGain / Math.max(1, chord.length * 0.72);
        for (const midi of chord) {
          this.playPadVoice(midiToHz(midi), perNoteGain, padDur, now);
        }
      }
    }

    // 6. Epic war drums / timpani / snare / cymbal percussion
    if (spec.percPattern && spec.percGain) {
      const hit = spec.percPattern[idx % spec.percPattern.length];
      if (hit && hit !== ".") {
        this.playPercussion(hit, spec.percGain, now);
      }
    }
  }

  private playVoice(
    freq: number,
    wave: OscillatorType,
    gainAmt: number,
    dur: number,
    startTime: number,
    detuneCents = 0
  ) {
    const dest = this.busInput ?? this.masterGain;
    if (!this.ctx || !dest) return;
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
    let osc: OscillatorNode | null = null;
    let env: GainNode | null = null;
    const cleanup = () => {
      if (osc) {
        osc.onended = null;
        try {
          (osc as unknown as { disconnect?: () => void }).disconnect?.();
        } catch {
          // ignore
        }
      }
      if (env) {
        try {
          (env as unknown as { disconnect?: () => void }).disconnect?.();
        } catch {
          // ignore
        }
      }
    };
    try {
      osc = this.ctx.createOscillator();
      env = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(safeFreq, startTime);
      if (detuneCents !== 0 && osc.detune && typeof osc.detune.setValueAtTime === "function") {
        osc.detune.setValueAtTime(detuneCents, startTime);
      }

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.exponentialRampToValueAtTime(safeGain, startTime + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDur);

      osc.onended = cleanup;
      osc.connect(env);
      env.connect(dest);
      osc.start(startTime);
      osc.stop(startTime + safeDur + 0.02);
    } catch {
      cleanup();
    }
  }

  private playPadVoice(freq: number, gainAmt: number, dur: number, startTime: number) {
    const dest = this.busInput ?? this.masterGain;
    if (!this.ctx || !dest) return;
    const safeFreq = Math.max(20, Math.min(20000, freq));
    const safeGain = Math.max(0.0002, Math.min(0.4, gainAmt));
    const safeDur = Math.max(0.12, Math.min(8.0, dur));
    let osc: OscillatorNode | null = null;
    let env: GainNode | null = null;
    const cleanup = () => {
      if (osc) {
        osc.onended = null;
        try {
          (osc as unknown as { disconnect?: () => void }).disconnect?.();
        } catch {
          // ignore
        }
      }
      if (env) {
        try {
          (env as unknown as { disconnect?: () => void }).disconnect?.();
        } catch {
          // ignore
        }
      }
    };
    try {
      osc = this.ctx.createOscillator();
      env = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(safeFreq, startTime);

      const attack = Math.min(0.18, safeDur * 0.3);
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.exponentialRampToValueAtTime(safeGain, startTime + attack);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDur);

      osc.onended = cleanup;
      osc.connect(env);
      env.connect(dest);
      osc.start(startTime);
      osc.stop(startTime + safeDur + 0.03);
    } catch {
      cleanup();
    }
  }

  private playPercussion(hit: PercHit, gainAmt: number, startTime: number) {
    const dest = this.busInput ?? this.masterGain;
    if (!this.ctx || !dest) return;
    const safeGain = Math.max(0.0002, Math.min(0.5, gainAmt));

    // Low pitched body for Kick (K) or Orchestral Timpani (T)
    if (hit === "K" || hit === "T") {
      let osc: OscillatorNode | null = null;
      let env: GainNode | null = null;
      const cleanup = () => {
        if (osc) {
          osc.onended = null;
          try {
            (osc as unknown as { disconnect?: () => void }).disconnect?.();
          } catch {
            // ignore
          }
        }
        if (env) {
          try {
            (env as unknown as { disconnect?: () => void }).disconnect?.();
          } catch {
            // ignore
          }
        }
      };
      try {
        osc = this.ctx.createOscillator();
        env = this.ctx.createGain();
        osc.type = hit === "T" ? "triangle" : "sine";
        const startHz = hit === "T" ? 132 : 118;
        const endHz = hit === "T" ? 58 : 38;
        const dur = hit === "T" ? 0.24 : 0.14;
        osc.frequency.setValueAtTime(startHz, startTime);
        osc.frequency.exponentialRampToValueAtTime(endHz, startTime + dur);

        env.gain.setValueAtTime(0.0001, startTime);
        env.gain.exponentialRampToValueAtTime(safeGain * (hit === "T" ? 1.15 : 1.0), startTime + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

        osc.onended = cleanup;
        osc.connect(env);
        env.connect(dest);
        osc.start(startTime);
        osc.stop(startTime + dur + 0.02);
      } catch {
        cleanup();
      }
      return;
    }

    // Noise burst for Snare (S), Hi-Hat (H), or Cymbal Crash (C) using shared pre-allocated buffer & filters
    const buf = this.getNoiseBuffer();
    if (!buf || typeof this.ctx.createBufferSource !== "function") return;
    let src: AudioBufferSourceNode | null = null;
    let env: GainNode | null = null;
    const cleanup = () => {
      if (src) {
        src.onended = null;
        try {
          (src as unknown as { disconnect?: () => void }).disconnect?.();
        } catch {
          // ignore
        }
      }
      if (env) {
        try {
          (env as unknown as { disconnect?: () => void }).disconnect?.();
        } catch {
          // ignore
        }
      }
    };
    try {
      src = this.ctx.createBufferSource();
      src.buffer = buf;
      env = this.ctx.createGain();
      const dur = hit === "C" ? 0.26 : hit === "S" ? 0.11 : 0.045;
      const vol = hit === "C" ? safeGain * 0.65 : hit === "S" ? safeGain * 0.72 : safeGain * 0.28;

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.exponentialRampToValueAtTime(vol, startTime + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      const percDest = (hit === "S" || hit === "H" || hit === "C" ? this.percFilters[hit] : undefined) ?? dest;
      src.onended = cleanup;
      src.connect(env);
      env.connect(percDest);
      src.start(startTime);
      src.stop(startTime + dur + 0.02);
    } catch {
      cleanup();
    }
  }
}

export const bgm = new BgmSequencer();
