import { APP_VERSION } from "../config/onboarding";
import { CLASSES } from "../data/classes";
import { STARTER_WEAPON_BY_CLASS } from "../data/equipments";
import { ELEMENT_META } from "../data/elements";
import { ITEMS } from "../data/items";
import { pickRandomCharacterName, type HeroGender } from "../data/nameBank";
import { getDefaultServers } from "../data/servers";
import type { ClassId } from "../data/types";
import { isOnboardingEnabled } from "../config/onboarding";
import { VI, formatI18n } from "../i18n/vi";
import { AuthError, type AuthApi, type CharacterProfile, type NameCheckResult } from "../net/authApi";
import type { SessionStore } from "../systems/sessionStore";
import {
  normalizeCharacterName,
  validateCharacterName,
  type NameErrorCode,
} from "../systems/validators";
import { drawCodixelIcon, onCodixelReady } from "../graphics/codixelAtlas";
import {
  drawPixelfxHero,
  getClassShowcaseEquipment,
  type HeroAttackKind,
} from "../graphics/pixelfxHeroModels";
import { sprites } from "../graphics/pixelSprites";
import { createFrame, clearFrame, createFx, PAL } from "../vfx/pixelfx/core/index.js";
import { PIXELFX_MODS } from "../vfx/vfxManager";
import type { PixelfxFrame, PixelfxInstance } from "../vfx/pixelfxTypes";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import { bgm } from "../audio/bgmSequencer";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "../utils/playerName";
import { renderPixtelLogo } from "./pixelLogo";
import { playLoadingTransition } from "./LoadingScreen";
import { spawnGoldBurst } from "./pixelCoreKit";
import { escapeHtml, renderKeycap, renderPixelIcon } from "./pixelUiKit";

export type CreatePreviewSkillMode = "idle" | "E" | "Q";
type SkillSlotKey = "lmb" | "charge" | "e" | "q";

const CLASS_STAGE_SKILL_ICONS: Record<ClassId, { lmb: string; charge: string; e: string; q: string }> = {
  prism_knight: { lmb: "skill_knight_lmb", charge: "skill_dash", e: "skill_knight_e", q: "skill_knight_q" },
  chroma_mage: { lmb: "skill_mage_lmb", charge: "skill_dash", e: "skill_mage_e", q: "skill_mage_q" },
  bit_rogue: { lmb: "skill_rogue_lmb", charge: "skill_dash", e: "skill_rogue_e", q: "skill_rogue_q" },
  pixel_tinker: { lmb: "skill_tinker_lmb", charge: "skill_dash", e: "skill_tinker_e", q: "skill_tinker_q" },
  chroma_ranger: { lmb: "skill_ranger_lmb", charge: "skill_dash", e: "skill_ranger_e", q: "skill_ranger_q" },
};

const CONSTELLATION_LEFT: ReadonlyArray<readonly [number, number]> = [
  [0.12, 0.13],
  [0.18, 0.08],
  [0.24, 0.14],
  [0.21, 0.22],
  [0.14, 0.21],
  [0.29, 0.19],
];

const CONSTELLATION_RIGHT: ReadonlyArray<readonly [number, number]> = [
  [0.57, 0.12],
  [0.62, 0.07],
  [0.68, 0.12],
  [0.65, 0.20],
  [0.72, 0.17],
];

function isMobileCreateContext(): boolean {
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
      // Ignore headless DOM matchMedia issues
    }
  }
  return false;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

let sharedCrestBufCanvas: HTMLCanvasElement | null = null;
let sharedCrestBufCtx: CanvasRenderingContext2D | null = null;

function drawClassCardCrest(ctx: CanvasRenderingContext2D, classId: ClassId, size = 60): void {
  if (!sharedCrestBufCanvas && typeof document !== "undefined") {
    sharedCrestBufCanvas = document.createElement("canvas");
    sharedCrestBufCanvas.width = 24;
    sharedCrestBufCanvas.height = 24;
    sharedCrestBufCtx = sharedCrestBufCanvas.getContext("2d");
    if (sharedCrestBufCtx) sharedCrestBufCtx.imageSmoothingEnabled = false;
  }
  const buf = sharedCrestBufCanvas;
  const c = sharedCrestBufCtx;
  if (!buf || !c) return;
  c.clearRect(0, 0, 24, 24);
  const px = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };

  if (classId === "prism_knight") {
    px(4, 2, 16, 12, "#1c150c");
    px(5, 14, 14, 3, "#1c150c");
    px(7, 17, 10, 3, "#1c150c");
    px(9, 20, 6, 2, "#1c150c");
    px(5, 3, 14, 11, "#e8edf7");
    px(6, 14, 12, 3, "#d5deee");
    px(8, 17, 8, 2, "#b5c2db");
    px(10, 19, 4, 2, "#8f9eb8");
    px(5, 3, 14, 2, "#f2c652");
    px(5, 3, 2, 11, "#dfaa38");
    px(17, 3, 2, 11, "#9c6d1c");
    px(11, 2, 2, 18, "#ffffff");
    px(10, 5, 4, 11, "#70ecff");
    px(7, 8, 10, 3, "#a8f7ff");
    px(9, 7, 6, 5, "#ffffff");
  } else if (classId === "chroma_mage") {
    px(11, 1, 3, 2, "#120a1f");
    px(9, 3, 6, 3, "#6d3ac2");
    px(7, 6, 10, 4, "#8a4be3");
    px(8, 5, 4, 4, "#a870ff");
    px(5, 10, 14, 2, "#d1932a");
    px(10, 10, 4, 2, "#ffe675");
    px(2, 12, 20, 3, "#5a2ca3");
    px(4, 12, 16, 1, "#a66eff");
    px(6, 15, 12, 5, "#150e21");
    px(8, 16, 3, 2, "#ffd966");
    px(13, 16, 3, 2, "#ffd966");
    px(7, 19, 10, 3, "#4e2585");
  } else if (classId === "bit_rogue") {
    px(6, 2, 12, 2, "#12080d");
    px(4, 4, 16, 12, "#29121d");
    px(5, 3, 14, 3, "#6b2640");
    px(6, 6, 12, 10, "#10080c");
    px(7, 9, 3, 2, "#ff8c26");
    px(14, 9, 3, 2, "#ff8c26");
    px(8, 9, 1, 1, "#fff2b3");
    px(15, 9, 1, 1, "#fff2b3");
    px(4, 16, 16, 5, "#7d1d34");
    px(6, 17, 12, 3, "#b02b4b");
    px(3, 13, 2, 7, "#9bb5d4");
    px(19, 13, 2, 7, "#9bb5d4");
  } else if (classId === "pixel_tinker") {
    for (let i = 0; i < 12; i++) {
      px(5 + i, 17 - i, 4, 4, "#101b21");
      px(6 + i, 17 - i, 3, 3, "#9bb7c9");
      px(6 + i, 17 - i, 1, 1, "#edf8ff");
    }
    px(3, 15, 6, 6, "#bad2e0");
    px(4, 17, 3, 3, "#12262b");
    px(14, 3, 7, 7, "#d6eaf5");
    px(16, 5, 4, 3, "#12262b");
    px(4, 5, 2, 2, "#5ef2ff");
    px(5, 4, 1, 4, "#a8f9ff");
    px(17, 16, 2, 2, "#5ef2ff");
    px(18, 15, 1, 4, "#ffffff");
  } else {
    px(6, 2, 3, 2, "#1f4733");
    px(8, 4, 3, 4, "#4cd98c");
    px(10, 8, 3, 8, "#ffe066");
    px(8, 16, 3, 4, "#4cd98c");
    px(6, 20, 3, 2, "#1f4733");
    px(6, 3, 1, 18, "#c8ffe3");
    px(4, 11, 15, 2, "#eef8ff");
    px(17, 9, 4, 6, "#5ef2ff");
    px(18, 11, 2, 2, "#ffffff");
  }

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(buf, 0, 0, 24, 24, 0, 0, size, size);
}

interface BurstSpark {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
}

const STAGE_PREVIEW_EQUIP_CACHE: Partial<
  Record<ClassId, Partial<Record<import("../data/types").EquipSlot, import("../data/types").ItemInstance>>>
> = {};

function getStagePreviewEquipment(
  classId: ClassId
): Partial<Record<import("../data/types").EquipSlot, import("../data/types").ItemInstance>> {
  let cached = STAGE_PREVIEW_EQUIP_CACHE[classId];
  if (!cached) {
    const starterId = STARTER_WEAPON_BY_CLASS[classId] ?? "wpn_starter";
    cached = {
      weapon: { uid: "preview_wpn", defId: starterId, enhanceLevel: 0, qty: 1 },
    };
    STAGE_PREVIEW_EQUIP_CACHE[classId] = cached;
  }
  return cached;
}

function copyLightBufferUnpremultiplied(srcLight: Uint32Array, dstRgba: Uint8ClampedArray): void {
  for (let i = 0, o = 0; i < srcLight.length; i++, o += 4) {
    const px = srcLight[i]!;
    const r = px & 0xff;
    const g = (px >>> 8) & 0xff;
    const b = (px >>> 16) & 0xff;
    const a = r >= g ? (r >= b ? r : b) : (g >= b ? g : b);
    if (a === 0) {
      dstRgba[o] = 0;
      dstRgba[o + 1] = 0;
      dstRgba[o + 2] = 0;
      dstRgba[o + 3] = 0;
    } else {
      const inv = 255 / a;
      dstRgba[o] = Math.round(r * inv);
      dstRgba[o + 1] = Math.round(g * inv);
      dstRgba[o + 2] = Math.round(b * inv);
      dstRgba[o + 3] = a;
    }
  }
}

class MockupTempleStageRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly w = 512;
  private readonly h = 286;
  private readonly bufCanvas: HTMLCanvasElement;
  private readonly bufCtx: CanvasRenderingContext2D;
  private readonly bw = 256;
  private readonly bh = 143;
  private readonly fxColorCanvas: HTMLCanvasElement;
  private readonly fxColorCtx: CanvasRenderingContext2D;
  private readonly fxColorImg: ImageData;
  private readonly fxColorU32: Uint32Array;
  private readonly fxLightCanvas: HTMLCanvasElement;
  private readonly fxLightCtx: CanvasRenderingContext2D;
  private readonly fxLightImg: ImageData;
  private readonly fxLightU32: Uint32Array;
  private readonly fxFrame: PixelfxFrame;
  private readonly fxList: PixelfxInstance[] = [];
  private readonly motes: { x: number; y: number; vy: number; s: number; phase: number }[] = [];
  private readonly skyStars: { x: number; y: number; s: number; phase: number; gold: boolean }[] = [];
  private readonly burstSparks: BurstSpark[] = [];
  private fallbackBgCanvas: HTMLCanvasElement | null = null;
  private fallbackBgKey = "";
  private cachedCanvasAspectCompact = false;
  private compactCheckDirty = true;
  private resizeObserver: ResizeObserver | null = null;
  private resizeListenerBound = false;

  private bgImgProbe: HTMLImageElement | null = null;
  private bgReady = false;
  private classId: ClassId = "prism_knight";
  private gender: HeroGender = "male";
  private previewMode: CreatePreviewSkillMode = "idle";
  private previewTimer = 0;
  private switchBurstTimer = 0;
  private firedCues = new Set<number>();
  private animT = 0;
  private rafId = 0;
  private lastNow = 0;
  private running = false;
  private onPreviewChange?: (mode: CreatePreviewSkillMode) => void;

  constructor(canvas: HTMLCanvasElement, onPreviewChange?: (mode: CreatePreviewSkillMode) => void) {
    this.canvas = canvas;
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.ctx = canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    this.onPreviewChange = onPreviewChange;

    this.bufCanvas = document.createElement("canvas");
    this.bufCanvas.width = this.bw;
    this.bufCanvas.height = this.bh;
    this.bufCtx = this.bufCanvas.getContext("2d")!;
    this.bufCtx.imageSmoothingEnabled = false;

    this.fxColorCanvas = document.createElement("canvas");
    this.fxColorCanvas.width = 200;
    this.fxColorCanvas.height = 112;
    this.fxColorCtx = this.fxColorCanvas.getContext("2d")!;
    this.fxColorImg = this.fxColorCtx.createImageData(200, 112);
    this.fxColorU32 = new Uint32Array(this.fxColorImg.data.buffer);

    this.fxLightCanvas = document.createElement("canvas");
    this.fxLightCanvas.width = 200;
    this.fxLightCanvas.height = 112;
    this.fxLightCtx = this.fxLightCanvas.getContext("2d")!;
    this.fxLightImg = this.fxLightCtx.createImageData(200, 112);
    this.fxLightU32 = new Uint32Array(this.fxLightImg.data.buffer);
    this.fxFrame = createFrame(200, 112, 0, 0);

    for (let i = 0; i < 36; i++) {
      this.motes.push({
        x: 112 + ((i * 23) % 72),
        y: 12 + ((i * 19) % 82),
        vy: -13 - (i % 5) * 3.5,
        s: i % 5 === 0 ? 2 : 1,
        phase: (i * 0.7) % (Math.PI * 2),
      });
    }

    for (let i = 0; i < 42; i++) {
      this.skyStars.push({
        x: 8 + ((i * 53 + 11) % (this.bw - 24)),
        y: 4 + ((i * 29 + 7) % 62),
        s: i % 8 === 0 ? 2 : 1,
        phase: (i * 0.93) % (Math.PI * 2),
        gold: i % 5 === 0,
      });
    }

    for (let i = 0; i < 18; i++) {
      this.burstSparks.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        age: 0,
        life: 0.4,
        color: "#ffffff",
      });
    }

    if (typeof ResizeObserver !== "undefined" && typeof this.canvas.getBoundingClientRect === "function") {
      try {
        this.resizeObserver = new ResizeObserver((entries) => {
          const entry = entries[0];
          const cr = entry?.contentRect;
          if (cr && cr.width > 0 && cr.height > 0) {
            this.cachedCanvasAspectCompact = cr.height > cr.width * 0.72;
            this.compactCheckDirty = false;
          } else {
            this.compactCheckDirty = true;
          }
        });
        this.resizeObserver.observe(this.canvas);
      } catch {
        this.resizeObserver = null;
      }
    }
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      this.resizeListenerBound = true;
      window.addEventListener(
        "resize",
        () => {
          this.compactCheckDirty = true;
        },
        { passive: true }
      );
    }

    if (typeof Image !== "undefined") {
      this.bgImgProbe = new Image();
      this.bgImgProbe.onload = () => {
        this.bgReady = this.bgImgProbe !== null && this.bgImgProbe.naturalWidth > 0;
      };
      this.bgImgProbe.src = "./ui/class_select_bg.png";
    }
  }

  getPreviewMode(): CreatePreviewSkillMode {
    return this.previewMode;
  }

  setSelection(classId: ClassId, gender: HeroGender): void {
    const changed = this.classId !== classId;
    this.classId = classId;
    this.gender = gender;
    if (changed) {
      this.triggerSwitchBurst();
    }
    if (changed && this.previewMode !== "idle") {
      this.triggerSkillPreview(this.previewMode);
    } else {
      this.renderFrame();
    }
  }

  triggerSwitchBurst(): void {
    if (prefersReducedMotion()) return;
    this.switchBurstTimer = 0.42;
    const ped = this.getPedestalCenter(this.isCompactOrMobileStage());
    const colors = ["#ffffff", "#8ff7ff", "#38e8ff", "#ffe066"];
    for (let i = 0; i < this.burstSparks.length; i++) {
      const sp = this.burstSparks[i];
      const angle = (i / this.burstSparks.length) * Math.PI * 2 + (i % 3) * 0.14;
      const speed = 34 + (i % 4) * 14;
      sp.active = true;
      sp.x = ped.x;
      sp.y = ped.y - 12;
      sp.vx = Math.cos(angle) * speed;
      sp.vy = Math.sin(angle) * speed * 0.55 - 12;
      sp.age = 0;
      sp.life = 0.28 + (i % 3) * 0.07;
      sp.color = colors[i % colors.length];
    }
  }

  triggerSkillPreview(mode: CreatePreviewSkillMode): void {
    this.previewMode = mode;
    this.previewTimer = mode === "idle" ? 0 : 2.6;
    this.firedCues.clear();
    this.fxList.length = 0;
    clearFrame(this.fxFrame);
    this.onPreviewChange?.(mode);
    this.renderFrame();
  }

  private isHostHidden(): boolean {
    if ((this.canvas as { isConnected?: boolean }).isConnected === false) return true;
    if (this.canvas.classList?.contains("hidden")) return true;
    if (typeof document !== "undefined") {
      const screen = document.getElementById("screen-class-select");
      if (screen && screen.classList.contains("hidden")) return true;
      const shell = document.getElementById("create-char-shell");
      if (shell && shell.classList.contains("hidden")) return true;
    }
    return false;
  }

  private refreshCompactMeasure(): void {
    if (!this.compactCheckDirty) return;
    this.compactCheckDirty = false;
    const rect = this.canvas.getBoundingClientRect?.();
    this.cachedCanvasAspectCompact = Boolean(
      rect && rect.width > 0 && rect.height > 0 && rect.height > rect.width * 0.72
    );
  }

  start(): void {
    if (this.running) return;
    this.compactCheckDirty = true;
    this.refreshCompactMeasure();
    this.running = true;
    this.lastNow = performance.now();
    const loop = (now: number) => {
      if (!this.running || this.isHostHidden()) {
        this.stop();
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000));
      this.lastNow = now;
      if (typeof document === "undefined" || !document.hidden) {
        this.step(dt);
        this.renderFrame();
      }
      if (this.running) {
        this.rafId = requestAnimationFrame(loop);
      }
    };
    this.renderFrame();
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private isCompactOrMobileStage(): boolean {
    if (typeof window !== "undefined" && (window.innerWidth <= 960 || window.innerHeight <= 540)) {
      return true;
    }
    return this.cachedCanvasAspectCompact;
  }

  private getPedestalCenter(compact: boolean): { x: number; y: number } {
    // Stage covers left/center arena (left: 0, width: 77.5%) on desktop 16:9,
    // or full compact mobile box on landscape/portrait viewports.
    if (compact) {
      return { x: Math.round(this.bw * 0.5), y: Math.round(this.bh * 0.79) };
    }
    return { x: Math.round(this.bw * 0.642), y: Math.round(this.bh * 0.805) };
  }

  private spawnCue(modId: string, opts: Record<string, unknown>): void {
    const mod = PIXELFX_MODS[modId];
    if (mod) this.fxList.push(createFx(mod, opts));
  }

  private step(dt: number): void {
    if (prefersReducedMotion()) return;
    this.animT += dt;
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      m.y += m.vy * dt;
      if (m.y < 6) m.y = 92;
    }
    if (this.switchBurstTimer > 0) {
      this.switchBurstTimer = Math.max(0, this.switchBurstTimer - dt);
      for (let i = 0; i < this.burstSparks.length; i++) {
        const sp = this.burstSparks[i];
        if (!sp.active) continue;
        sp.age += dt;
        if (sp.age >= sp.life) {
          sp.active = false;
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }
    }
    if (this.previewTimer > 0) {
      const elapsed = 2.6 - this.previewTimer;
      const once = (cue: number, at: number, fn: () => void) => {
        if (elapsed >= at && !this.firedCues.has(cue)) {
          this.firedCues.add(cue);
          fn();
        }
      };
      if (this.previewMode === "E") {
        once(0, 0.05, () => {
          this.spawnCue("pixtel/sonic-wave", { x: 100, y: 66, palette: PAL.cyber, radius: 42, seed: 11 });
        });
        once(1, 0.45, () => {
          this.spawnCue("impacts/crit-hit", { x: 118, y: 60, palette: PAL.gold, seed: 23 });
        });
      } else if (this.previewMode === "Q") {
        once(0, 0.05, () => {
          this.spawnCue("pixtel/overdrive-aura", { x: 100, y: 74, seed: 31 });
          this.spawnCue("pixtel/prism-storm", { x: 100, y: 64, radius: 46, seed: 37 });
        });
        once(1, 0.65, () => {
          this.spawnCue("pixtel/rainbow-burst", { x: 100, y: 58, seed: 47 });
        });
      }
      this.previewTimer = Math.max(0, this.previewTimer - dt);
      if (this.previewTimer <= 0 && this.previewMode !== "idle") {
        this.previewMode = "idle";
        this.onPreviewChange?.("idle");
      }
    }
    let write = 0;
    for (let i = 0; i < this.fxList.length; i++) {
      const fx = this.fxList[i];
      fx.update(dt);
      if (!fx.done()) {
        this.fxList[write++] = fx;
      }
    }
    this.fxList.length = write;
  }

  private drawFallbackNightSky(c: CanvasRenderingContext2D, pedX: number, pedY: number): void {
    const key = `${pedX}|${pedY}`;
    if (this.fallbackBgCanvas && this.fallbackBgKey === key) {
      c.drawImage(this.fallbackBgCanvas, 0, 0);
      return;
    }
    if (!this.fallbackBgCanvas && typeof document !== "undefined") {
      this.fallbackBgCanvas = document.createElement("canvas");
      this.fallbackBgCanvas.width = this.bw;
      this.fallbackBgCanvas.height = this.bh;
    }
    const targetCtx = this.fallbackBgCanvas?.getContext("2d") ?? c;
    if (this.fallbackBgCanvas && targetCtx !== c) {
      this.fallbackBgKey = key;
    }

    targetCtx.fillStyle = "#080b1d";
    targetCtx.fillRect(0, 0, this.bw, this.bh);
    targetCtx.fillStyle = "#0e1530";
    targetCtx.fillRect(0, Math.round(this.bh * 0.25), this.bw, Math.round(this.bh * 0.35));
    targetCtx.fillStyle = "#162040";
    targetCtx.fillRect(0, Math.round(this.bh * 0.55), this.bw, Math.round(this.bh * 0.45));

    // Distant jagged mountains
    targetCtx.fillStyle = "#11172f";
    for (let x = 0; x < this.bw; x += 4) {
      const mh = Math.round(18 + Math.sin(x * 0.05) * 8 + Math.cos(x * 0.11) * 5);
      targetCtx.fillRect(x, Math.round(this.bh * 0.62) - mh, 4, mh + 18);
    }

    // Glowing cyan pedestal silhouette
    targetCtx.fillStyle = "#082338";
    targetCtx.fillRect(pedX - 50, pedY - 5, 100, 16);
    targetCtx.fillStyle = "#0e4d6c";
    targetCtx.fillRect(pedX - 42, pedY - 8, 84, 11);
    targetCtx.fillStyle = "#22a8cc";
    targetCtx.fillRect(pedX - 34, pedY - 8, 68, 7);
    targetCtx.fillStyle = "#88faff";
    targetCtx.fillRect(pedX - 24, pedY - 7, 48, 4);
    targetCtx.fillStyle = "rgba(88, 236, 255, 0.14)";
    targetCtx.fillRect(pedX - 34, 8, 68, pedY - 12);
    targetCtx.fillStyle = "rgba(180, 252, 255, 0.10)";
    targetCtx.fillRect(pedX - 20, 4, 40, pedY - 8);

    if (this.fallbackBgCanvas && targetCtx !== c) {
      c.drawImage(this.fallbackBgCanvas, 0, 0);
    }
  }

  private drawConstellationsAndStars(c: CanvasRenderingContext2D, reduced: boolean): void {
    // Twinkling stars (single save/restore across all stars)
    c.save();
    for (let i = 0; i < this.skyStars.length; i++) {
      const st = this.skyStars[i];
      const tw = reduced ? 0.65 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.animT * 3.1 + st.phase));
      if (tw < 0.28) continue;
      c.globalAlpha = tw;
      c.fillStyle = st.gold ? "#ffe89e" : "#d6f6ff";
      c.fillRect(st.x, st.y, st.s, st.s);
    }

    // Left & right constellation lines + twinkling anchor nodes
    const drawChain = (pts: ReadonlyArray<readonly [number, number]>, phaseOffset: number) => {
      const pulse = reduced ? 0.38 : 0.24 + 0.22 * Math.sin(this.animT * 1.9 + phaseOffset);
      c.strokeStyle = `rgba(140, 224, 255, ${pulse.toFixed(2)})`;
      c.lineWidth = 1;
      c.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const px = Math.round(pts[i][0] * this.bw) + 0.5;
        const py = Math.round(pts[i][1] * this.bh) + 0.5;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.stroke();
      c.fillStyle = "#ffffff";
      for (let i = 0; i < pts.length; i++) {
        const px = Math.round(pts[i][0] * this.bw);
        const py = Math.round(pts[i][1] * this.bh);
        const starGlow = reduced ? 0.85 : 0.55 + 0.45 * Math.sin(this.animT * 3.4 + i + phaseOffset);
        c.globalAlpha = starGlow;
        c.fillRect(px - 1, py - 1, 2, 2);
      }
    };
    drawChain(CONSTELLATION_LEFT, 0);
    drawChain(CONSTELLATION_RIGHT, 1.7);
    c.restore();
  }

  private drawRotatingPedestalRing(c: CanvasRenderingContext2D, cx: number, cy: number, reduced: boolean): void {
    const rx = 44;
    const ry = 13;
    const runeCount = 10;
    const rot = reduced ? 0 : this.animT * 0.45;
    const breath = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(this.animT * 2.6);

    c.save();
    // Soft cyan pedestal ground pulse
    c.globalAlpha = 0.14 + breath * 0.12;
    c.fillStyle = "#48f0ff";
    c.fillRect(cx - 34, cy - 5, 68, 8);

    // 10 revolving pixel rune markers on the elliptical ring
    for (let i = 0; i < runeCount; i++) {
      const a = rot + (i / runeCount) * Math.PI * 2;
      const gx = Math.round(cx + Math.cos(a) * rx);
      const gy = Math.round(cy + Math.sin(a) * ry);
      const depthAlpha = 0.42 + 0.52 * ((Math.sin(a) + 1) * 0.5);
      c.globalAlpha = depthAlpha;
      c.fillStyle = i % 2 === 0 ? "#8cf8ff" : "#ffffff";
      c.fillRect(gx - 1, gy - 1, 3, 2);
    }
    c.restore();
  }

  renderFrame(): void {
    const c = this.bufCtx;
    const w = this.bw;
    const h = this.bh;
    const reduced = prefersReducedMotion();
    const compact = this.isCompactOrMobileStage();
    const ped = this.getPedestalCenter(compact);
    const cx = ped.x;
    const cy = ped.y;

    if (!this.bgReady || compact) {
      this.drawFallbackNightSky(c, cx, cy);
    } else {
      c.clearRect(0, 0, w, h);
    }

    // 1. Twinkling sky constellations
    this.drawConstellationsAndStars(c, reduced);

    // 2. Slow-rotating cyan pedestal rune ring
    this.drawRotatingPedestalRing(c, cx, cy, reduced);

    // 3. Rising cyan pixel sparkles inside pedestal light cylinder
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const tw = reduced ? 0.4 : Math.sin(this.animT * 4 + m.phase);
      if (tw > -0.25) {
        c.fillStyle = tw > 0.5 ? "#ffffff" : "#6cf3ff";
        const mx = Math.round(cx - 36 + ((m.x - 112) / 72) * 72);
        const my = Math.round((m.y / 96) * (cy - 10));
        c.fillRect(mx, my, m.s, m.s);
      }
    }

    // 4. Class-switch cyan-white flash burst & shockwave
    if (this.switchBurstTimer > 0 && !reduced) {
      const t = 1 - this.switchBurstTimer / 0.42;
      const alpha = Math.max(0, 1 - t);
      c.save();
      c.globalAlpha = alpha * 0.46;
      c.fillStyle = "#d9ffff";
      const beamW = Math.round(46 * (1 - t * 0.5));
      c.fillRect(cx - Math.round(beamW / 2), 6, beamW, cy - 4);
      // Expanding isometric shockwave ring
      const waveRx = Math.round(14 + t * 44);
      const waveRy = Math.round(5 + t * 14);
      c.globalAlpha = alpha * 0.88;
      c.strokeStyle = "#ffffff";
      c.lineWidth = 1.5;
      c.beginPath();
      c.ellipse(cx, cy, waveRx, waveRy, 0, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < this.burstSparks.length; i++) {
        const sp = this.burstSparks[i];
        if (!sp.active) continue;
        c.globalAlpha = Math.max(0, 1 - sp.age / sp.life);
        c.fillStyle = sp.color;
        c.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2);
      }
      c.restore();
    }

    // 5. Live animated Hero sprite standing on the cyan rune pedestal
    const walkFrame = reduced ? 0 : Math.floor(this.animT * 4) % 4;
    const isPreviewing = this.previewMode !== "idle" && this.previewTimer > 0;
    const prog = isPreviewing ? ((2.6 - this.previewTimer) * 1.4) % 1 : 0;
    const atkKind: HeroAttackKind = this.previewMode === "Q" ? "storm" : "cast_ult";
    const previewAnimState = !isPreviewing
      ? "idle"
      : this.previewMode === "Q"
        ? "ult_q"
        : "skill_e";

    try {
      drawPixelfxHero(c, {
        classId: this.classId,
        gender: this.gender,
        equipment: getStagePreviewEquipment(this.classId),
        x: cx,
        y: cy,
        rigScale: 1.5,
        drawScale: 1,
        walkFrame,
        facing: -1,
        animState: previewAnimState,
        attackKind: atkKind,
        attackProgress: prog,
        comboStep: 3,
        time: this.animT,
        buffActive: this.previewMode === "Q",
        huntActive: this.classId === "chroma_ranger" && this.previewMode === "Q",
      });
    } catch {
      // Safe fallback in minimal headless test environments
    }

    if (this.fxList.length > 0) {
      clearFrame(this.fxFrame);
      for (let i = 0; i < this.fxList.length; i++) this.fxList[i].draw(this.fxFrame, "front");
      this.fxColorU32.set(this.fxFrame.color);
      this.fxColorCtx.putImageData(this.fxColorImg, 0, 0);
      c.drawImage(this.fxColorCanvas, cx - 100, Math.max(0, cy - 86));
      copyLightBufferUnpremultiplied(this.fxFrame.light, this.fxLightImg.data);
      this.fxLightCtx.putImageData(this.fxLightImg, 0, 0);
      c.save();
      c.globalCompositeOperation = "lighter";
      c.drawImage(this.fxLightCanvas, cx - 100, Math.max(0, cy - 86));
      c.restore();
    }

    this.ctx.clearRect(0, 0, this.w, this.h);
    this.ctx.drawImage(this.bufCanvas, 0, 0, this.bw, this.bh, 0, 0, this.w, this.h);
  }
}

export type ClassSelectMode = "create" | "oneTimeName" | "switchClass";

export interface OnboardingClassSelectDeps {
  sessionStore: SessionStore;
  getAuthApi: () => AuthApi;
  onCharacterCreated: (profile: CharacterProfile, opts: { enableGuide: boolean }) => void | Promise<void>;
  onOneTimeNameSaved: (profile: CharacterProfile) => void | Promise<void>;
  onBackToLogin: () => void;
}

export interface NameCheckCoordinatorCallbacks {
  checkRemote: (name: string, signal: AbortSignal) => Promise<NameCheckResult>;
  onChecking: (normalized: string) => void;
  onValid: (normalized: string) => void;
  onInvalid: (code: NameErrorCode, normalized: string) => void;
  debounceMs?: number;
}

/**
 * Coordinates 400ms debounced character name validation with AbortController cancellation
 * and sequence ordering so slower out-of-order responses never override newer keystrokes.
 */
export class NameCheckCoordinator {
  private readonly checkRemote: (name: string, signal: AbortSignal) => Promise<NameCheckResult>;
  private readonly onChecking: (normalized: string) => void;
  private readonly onValid: (normalized: string) => void;
  private readonly onInvalid: (code: NameErrorCode, normalized: string) => void;
  private readonly debounceMs: number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private activeAbort: AbortController | null = null;
  private seq = 0;

  constructor(cb: NameCheckCoordinatorCallbacks) {
    this.checkRemote = cb.checkRemote;
    this.onChecking = cb.onChecking;
    this.onValid = cb.onValid;
    this.onInvalid = cb.onInvalid;
    this.debounceMs = cb.debounceMs ?? 400;
  }

  evaluate(raw: string, immediate = false): void {
    this.cancel();
    const local = validateCharacterName(raw);
    if (!local.ok) {
      this.onInvalid(local.code ?? "INVALID_CHAR", local.normalized);
      return;
    }

    const seq = ++this.seq;
    const candidate = local.normalized;
    this.onChecking(candidate);

    if (immediate || this.debounceMs <= 0) {
      void this.runRemote(seq, candidate);
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.runRemote(seq, candidate);
    }, this.debounceMs);
  }

  private async runRemote(seq: number, candidate: string): Promise<void> {
    const ctrl = new AbortController();
    this.activeAbort = ctrl;
    try {
      const res = await this.checkRemote(candidate, ctrl.signal);
      if (ctrl.signal.aborted || seq !== this.seq) return;
      if (res.ok) {
        this.onValid(candidate);
      } else {
        this.onInvalid(res.reason ?? "INVALID_CHAR", candidate);
      }
    } catch (err) {
      if (ctrl.signal.aborted || seq !== this.seq) return;
      if (err instanceof Error && err.name === "AbortError") return;
      this.onInvalid("NETWORK", candidate);
    } finally {
      if (this.activeAbort === ctrl) {
        this.activeAbort = null;
      }
    }
  }

  cancel(): void {
    this.seq += 1;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
  }
}

function generateIdempotencyKey(): string {
  if (typeof globalThis !== "undefined" && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `char_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

interface CardFxScratch {
  colorCanvas: HTMLCanvasElement;
  colorCtx: CanvasRenderingContext2D;
  colorImg: ImageData;
  colorU32: Uint32Array;
  lightCanvas: HTMLCanvasElement;
  lightCtx: CanvasRenderingContext2D;
  lightImg: ImageData;
  lightU32: Uint32Array;
  frame: PixelfxFrame;
}

interface CardPreview {
  classId: ClassId;
  accent: string;
  spriteCanvas: HTMLCanvasElement;
  spriteCtx: CanvasRenderingContext2D;
  spriteBgCanvas: HTMLCanvasElement | null;
  fxCanvas: HTMLCanvasElement;
  fxCtx: CanvasRenderingContext2D;
  fxList: PixelfxInstance[];
  cycleT: number;
  firedSteps: Set<number>;
}

/**
 * Title / Class Select overlay — also reused when interacting with Origin Town's Class Altar!
 * Renders animated 16x16 class sprites + live pixelfx skill preview canvases.
 */
export class ClassSelectUI {
  private root: HTMLElement;
  private legacyBox: HTMLElement;
  private createShell: HTMLElement;
  private gridEl: HTMLElement;
  private continueBtn: HTMLButtonElement;
  private closeBtn: HTMLButtonElement;
  private titleSubEl: HTMLElement;
  private logoCanvas: HTMLCanvasElement;
  private logoCtx: CanvasRenderingContext2D;
  private logoBuffer: HTMLCanvasElement;
  private logoBufferCtx: CanvasRenderingContext2D;
  private selectedId: ClassId = "prism_knight";
  private selectedGender: HeroGender = "male";
  private switchingMode = false;
  private activeMode: ClassSelectMode = "create";
  private pendingRoomCode = "";
  private previews: CardPreview[] = [];
  private cardsBuilt = false;
  private cardFxScratch: CardFxScratch | null = null;
  private cardFxStageBgCanvas: HTMLCanvasElement | null = null;
  private rafId = 0;
  private lastT = 0;
  private animT = 0;
  private game: PixTelOpenWorldGame;

  // Upgraded Onboarding Character Creation DOM & State
  private onboardingDeps: OnboardingClassSelectDeps | null = null;
  private createScene: MockupTempleStageRenderer | null = null;
  private nameCoordinator: NameCheckCoordinator | null = null;
  private createRailEl: HTMLElement | null = null;
  private railPrevBtn: HTMLButtonElement | null = null;
  private railNextBtn: HTMLButtonElement | null = null;
  private skillPopoverEl: HTMLElement | null = null;
  private activeSkillSlot: SkillSlotKey | null = null;
  private lastSkillPopW = 0;
  private lastSkillPopH = 96;
  private footerServerEl: HTMLElement | null = null;
  private footerVersionEl: HTMLElement | null = null;
  private statAnimRaf = 0;
  private statCurrent = { hp: 115, st: 100, atk: 11, spd: 92 };
  private createNameInput: HTMLInputElement | null = null;
  private createNameCounter: HTMLElement | null = null;
  private createNameStatus: HTMLElement | null = null;
  private createNameRetryBtn: HTMLButtonElement | null = null;
  private createNameNote: HTMLElement | null = null;
  private createConfirmBtn: HTMLButtonElement | null = null;
  private createBackBtn: HTMLButtonElement | null = null;
  private createCloseBtn: HTMLButtonElement | null = null;
  private genderMaleBtn: HTMLButtonElement | null = null;
  private genderFemaleBtn: HTMLButtonElement | null = null;
  private previewBadgeEl: HTMLElement | null = null;
  private previewIdleBtn: HTMLButtonElement | null = null;
  private previewEBtn: HTMLButtonElement | null = null;
  private previewQBtn: HTMLButtonElement | null = null;
  private confirmModalEl: HTMLElement | null = null;
  private nameValid = false;
  private validatedName = "";
  private draftIdempotencyKey = generateIdempotencyKey();
  private createSubmitting = false;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("screen-class-select")!;
    this.legacyBox = document.getElementById("legacy-class-select-box")!;
    this.createShell = document.getElementById("create-char-shell")!;
    this.gridEl = document.getElementById("class-grid")!;
    this.continueBtn = document.getElementById("btn-continue-save") as HTMLButtonElement;
    this.closeBtn = document.getElementById("btn-close-class-select") as HTMLButtonElement;
    this.titleSubEl = document.getElementById("class-select-subtitle")!;
    this.logoCanvas = document.getElementById("pixtel-logo") as HTMLCanvasElement;
    this.logoCtx = this.logoCanvas.getContext("2d")!;
    this.logoCtx.imageSmoothingEnabled = false;
    this.logoBuffer = document.createElement("canvas");
    this.logoBuffer.width = 240;
    this.logoBuffer.height = 88;
    this.logoBufferCtx = this.logoBuffer.getContext("2d")!;
    this.logoBufferCtx.imageSmoothingEnabled = false;

    if (!isOnboardingEnabled()) {
      this._ensureCardsBuilt();
      this._drawLogo();
    }
    this._initCreateShell();

    const tutBtn = document.getElementById("btn-open-tutorial");
    if (tutBtn) {
      tutBtn.innerHTML = `${renderPixelIcon("book", 14)}<span>HƯỚNG DẪN TÂN THỦ &amp; COMBO [H]</span>`;
    }
    this.continueBtn.innerHTML = `${renderPixelIcon("spark", 14)}<span>▶ TIẾP TỤC PHIÊU LƯU (SAVE)</span>`;

    document.getElementById("btn-start-adventure")!.addEventListener("click", () => {
      sfx.unlock();
      sfx.playUiClick();
      if (this.switchingMode) {
        this.game.switchClassInTown(this.selectedId);
      } else {
        const chk = document.getElementById("chk-newbie-guide") as HTMLInputElement | null;
        const enableGuide = chk ? chk.checked : true;
        this.game.startNewGame(this.selectedId, enableGuide, this.game.pendingPlayerName, true, this.selectedGender, null, enableGuide);
      }
    });

    document.getElementById("btn-back-home")?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playUiClick();
      this.game.setModal("home");
    });

    document.getElementById("btn-open-tutorial")?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playUiClick();
      this.game.openTutorialFromTitle("class_select");
    });

    this.continueBtn.addEventListener("click", () => {
      sfx.unlock();
      sfx.playUiClick();
      this.game.loadSavedGame();
    });

    this.closeBtn.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });
  }

  setOnboardingDeps(deps: OnboardingClassSelectDeps): void {
    this.onboardingDeps = deps;
  }

  private _ensureAnimatedStatBars(): void {
    const table = document.getElementById("create-stat-table");
    if (!table) return;
    const rows = Array.from(table.querySelectorAll<HTMLElement>(".ob-stat-row"));
    const specs: ReadonlyArray<{ key: string; id: string; max: number; color: string }> = [
      { key: "hp", id: "create-stat-bar-hp", max: 130, color: "#e65c6b" },
      { key: "st", id: "create-stat-bar-st", max: 110, color: "#58bdf8" },
      { key: "atk", id: "create-stat-bar-atk", max: 15, color: "#f5b038" },
      { key: "spd", id: "create-stat-bar-spd", max: 120, color: "#44ee88" },
    ];
    rows.forEach((row, idx) => {
      const spec = specs[idx];
      if (!spec || row.querySelector(`#${spec.id}`)) return;
      const track = document.createElement("div");
      track.className = "ob-stat-bar-track";
      track.setAttribute("aria-hidden", "true");
      const fill = document.createElement("div");
      fill.id = spec.id;
      fill.className = "ob-stat-bar-fill";
      fill.style.background = spec.color;
      track.appendChild(fill);
      row.appendChild(track);
    });
  }

  private _ensureRailNavControls(): void {
    if (!this.createRailEl) return;
    this.createRailEl.classList.add("ob-card-rail");
    const mainCol = this.createRailEl.parentElement;
    if (!mainCol) return;

    if (!document.getElementById("btn-create-rail-prev")) {
      const prevBtn = document.createElement("button");
      prevBtn.id = "btn-create-rail-prev";
      prevBtn.type = "button";
      prevBtn.className = "px-btn sm mockup-dark-btn ob-rail-arrow ob-rail-prev";
      prevBtn.setAttribute("aria-label", "Xem lớp nhân vật trước");
      prevBtn.textContent = "◀";
      prevBtn.addEventListener("click", () => {
        sfx.playUiClick();
        this._scrollRailBy(-1);
      });
      mainCol.appendChild(prevBtn);
      this.railPrevBtn = prevBtn;
    } else {
      this.railPrevBtn = document.getElementById("btn-create-rail-prev") as HTMLButtonElement;
    }

    if (!document.getElementById("btn-create-rail-next")) {
      const nextBtn = document.createElement("button");
      nextBtn.id = "btn-create-rail-next";
      nextBtn.type = "button";
      nextBtn.className = "px-btn sm mockup-dark-btn ob-rail-arrow ob-rail-next";
      nextBtn.setAttribute("aria-label", "Xem lớp nhân vật tiếp theo (Xạ Thủ Tinh Linh)");
      nextBtn.textContent = "▶";
      nextBtn.addEventListener("click", () => {
        sfx.playUiClick();
        this._scrollRailBy(1);
      });
      mainCol.appendChild(nextBtn);
      this.railNextBtn = nextBtn;
    } else {
      this.railNextBtn = document.getElementById("btn-create-rail-next") as HTMLButtonElement;
    }

    this.createRailEl.addEventListener(
      "wheel",
      (ev: WheelEvent) => {
        if (!this.createRailEl) return;
        if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX)) {
          this.createRailEl.scrollLeft += ev.deltaY;
          ev.preventDefault();
        }
      },
      { passive: false }
    );
    this.createRailEl.addEventListener("scroll", () => this._syncRailArrows());
    if (typeof window !== "undefined") {
      window.addEventListener("resize", () => this._syncRailArrows(), { passive: true });
    }
  }

  private _scrollRailBy(dir: -1 | 1): void {
    if (!this.createRailEl) return;
    const step = Math.max(120, Math.round(this.createRailEl.clientWidth * 0.45));
    this.createRailEl.scrollBy({ left: dir * step, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }

  private _syncRailArrows(): void {
    if (!this.createRailEl) return;
    const maxScroll = Math.max(0, this.createRailEl.scrollWidth - this.createRailEl.clientWidth);
    const noOverflow = maxScroll <= 4;
    const sl = this.createRailEl.scrollLeft;
    if (this.railPrevBtn) {
      this.railPrevBtn.disabled = noOverflow || sl <= 2;
      this.railPrevBtn.classList.toggle("is-edge", sl <= 2);
      this.railPrevBtn.classList.toggle("hidden", noOverflow);
    }
    if (this.railNextBtn) {
      this.railNextBtn.disabled = noOverflow || sl >= maxScroll - 2;
      this.railNextBtn.classList.toggle("is-edge", sl >= maxScroll - 2);
      this.railNextBtn.classList.toggle("hidden", noOverflow);
    }
  }

  private _ensureSkillPopover(): void {
    if (document.getElementById("create-skill-popover")) {
      this.skillPopoverEl = document.getElementById("create-skill-popover");
      return;
    }
    const pop = document.createElement("div");
    pop.id = "create-skill-popover";
    pop.className = "ob-skill-popover hidden";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-live", "polite");
    pop.innerHTML = `
      <div class="ob-skill-pop-hdr">
        <span class="ob-skill-pop-title"></span>
        <span class="ob-skill-pop-key"></span>
        <button type="button" class="ob-skill-pop-close" aria-label="Đóng chi tiết kỹ năng">✕</button>
      </div>
      <p class="ob-skill-pop-desc"></p>
    `;
    pop.querySelector(".ob-skill-pop-close")?.addEventListener("click", (e) => {
      e.stopPropagation();
      this._hideSkillPopover();
    });
    this.createShell.appendChild(pop);
    this.skillPopoverEl = pop;
  }

  private _ensureFooter(): void {
    if (document.getElementById("create-footer")) {
      this.footerServerEl = document.getElementById("create-footer-server");
      this.footerVersionEl = document.getElementById("create-footer-version");
      return;
    }
    const footer = document.createElement("footer");
    footer.id = "create-footer";
    footer.className = "ob-create-footer";
    footer.innerHTML = `
      <div class="ob-create-footer-left">
        <span id="create-footer-server" class="ob-create-footer-line">Máy chủ: Aethel-16</span>
        <span class="ob-create-footer-ver">Phiên bản v${escapeHtml(APP_VERSION)}</span>
      </div>
      <div id="create-footer-version" class="ob-create-footer-right">Phiên bản v${escapeHtml(APP_VERSION)}</div>
    `;
    this.createShell.appendChild(footer);
    this.footerServerEl = document.getElementById("create-footer-server");
    this.footerVersionEl = document.getElementById("create-footer-version");
  }

  private _syncFooterMeta(): void {
    const serverId = this.onboardingDeps?.sessionStore.getSelectedServerId();
    const servers = getDefaultServers();
    const matched = servers.find((s) => s.id === serverId) ?? servers[0];
    const serverName = matched?.name ?? VI.login.defaultServerName;
    if (this.footerServerEl) {
      this.footerServerEl.textContent = `Máy chủ: ${serverName}`;
    }
    if (this.footerVersionEl) {
      this.footerVersionEl.textContent = `${VI.login.versionPrefix} v${APP_VERSION}`;
    }
  }

  private _showSkillPopover(slot: SkillSlotKey, anchorEl: HTMLElement): void {
    this._ensureSkillPopover();
    if (!this.skillPopoverEl) return;
    const cls = CLASSES.find((c) => c.id === this.selectedId) ?? CLASSES[0];
    const mobile = isMobileCreateContext();

    const skillData: Record<SkillSlotKey, { name: string; desc: string; keyPc: string; keyMob: string }> = {
      lmb: {
        name: cls.skills.lmb.name,
        desc: cls.skills.lmb.desc,
        keyPc: "LMB",
        keyMob: "CHẠM ĐÁNH",
      },
      charge: {
        name: cls.skills.charge.name.replace(/\s*\(Giữ LMB\)\s*/i, ""),
        desc: cls.skills.charge.desc,
        keyPc: "GIỮ LMB",
        keyMob: "GIỮ ĐÁNH",
      },
      e: {
        name: cls.skills.skill.name.replace(/\s*\(E \/ RMB\)\s*/i, ""),
        desc: cls.skills.skill.desc,
        keyPc: "[E] / RMB",
        keyMob: "NÚT [E]",
      },
      q: {
        name: cls.skills.ult.name.replace(/\s*\(Q\)\s*/i, ""),
        desc: cls.skills.ult.desc,
        keyPc: "[Q]",
        keyMob: "NÚT [Q]",
      },
    };
    const info = skillData[slot];
    const titleEl = this.skillPopoverEl.querySelector(".ob-skill-pop-title");
    const keyEl = this.skillPopoverEl.querySelector(".ob-skill-pop-key");
    const descEl = this.skillPopoverEl.querySelector(".ob-skill-pop-desc");
    if (titleEl) titleEl.textContent = info.name;
    if (keyEl) keyEl.textContent = mobile ? info.keyMob : info.keyPc;
    if (descEl) descEl.textContent = info.desc;

    this.activeSkillSlot = slot;
    this.skillPopoverEl.classList.remove("hidden");

    // Batch all geometry reads before style mutations (avoid forced synchronous reflow)
    const shellRect = this.createShell.getBoundingClientRect();
    const anchorRect = anchorEl.getBoundingClientRect();
    const measuredPopH = this.skillPopoverEl.offsetHeight || this.lastSkillPopH || 96;
    if (measuredPopH > 0) this.lastSkillPopH = measuredPopH;

    if (shellRect.width > 0 && anchorRect.width > 0) {
      const popW = Math.min(280, Math.max(210, shellRect.width - 20));
      const popH = this.lastSkillPopH;
      const isPortraitMobile =
        mobile &&
        (shellRect.width < 720 ||
          (shellRect.width <= 960 &&
            typeof window !== "undefined" &&
            window.innerHeight > window.innerWidth));

      let left = anchorRect.left - shellRect.left - popW - 8;
      if (left < 10 || isPortraitMobile) {
        left = Math.max(
          10,
          Math.min(shellRect.width - popW - 10, anchorRect.left - shellRect.left + anchorRect.width / 2 - popW / 2)
        );
      }
      let top = anchorRect.top - shellRect.top - 6;
      if (mobile) {
        const stageEl = this.createShell.querySelector<HTMLElement>(".ob-create-stage");
        const stageBottom = stageEl ? stageEl.getBoundingClientRect().bottom - shellRect.top + this.createShell.scrollTop : 0;
        const belowAnchor = anchorRect.bottom - shellRect.top + this.createShell.scrollTop + 8;
        const baseTop = isPortraitMobile ? belowAnchor : Math.max(stageBottom + 6, anchorRect.top - shellRect.top - 6);
        const maxBottom = Math.max(stageBottom + 6, this.createShell.scrollHeight - popH - 10);
        top = Math.min(maxBottom, Math.max(stageBottom + 6, baseTop));
      } else {
        top = Math.max(10, Math.min(shellRect.height - popH - 10, top));
      }
      if (this.lastSkillPopW !== popW) {
        this.lastSkillPopW = popW;
        this.skillPopoverEl.style.width = `${popW}px`;
      }
      this.skillPopoverEl.style.left = `${Math.round(left)}px`;
      this.skillPopoverEl.style.top = `${Math.round(top)}px`;
    }
  }

  private _hideSkillPopover(): void {
    this.activeSkillSlot = null;
    this.skillPopoverEl?.classList.add("hidden");
  }

  private _animateStatsTo(target: { hp: number; st: number; atk: number; spd: number }): void {
    const elHp = document.getElementById("create-stat-hp");
    const elSt = document.getElementById("create-stat-st");
    const elAtk = document.getElementById("create-stat-atk");
    const elSpd = document.getElementById("create-stat-spd");

    const applyBarWidths = (cur: { hp: number; st: number; atk: number; spd: number }) => {
      if (elHp) elHp.textContent = String(Math.round(cur.hp));
      if (elSt) elSt.textContent = String(Math.round(cur.st));
      if (elAtk) elAtk.textContent = String(Math.round(cur.atk));
      if (elSpd) elSpd.textContent = String(Math.round(cur.spd));
      const setBar = (id: string, val: number, max: number) => {
        const el = document.getElementById(id);
        if (el) el.style.width = `${Math.max(8, Math.min(100, Math.round((val / max) * 100)))}%`;
      };
      setBar("create-stat-bar-hp", cur.hp, 170);
      setBar("create-stat-bar-st", cur.st, 140);
      setBar("create-stat-bar-atk", cur.atk, 16);
      setBar("create-stat-bar-spd", cur.spd, 125);
    };

    if (this.statAnimRaf) {
      cancelAnimationFrame(this.statAnimRaf);
      this.statAnimRaf = 0;
    }

    if (prefersReducedMotion()) {
      this.statCurrent = { ...target };
      applyBarWidths(this.statCurrent);
      return;
    }

    const from = { ...this.statCurrent };
    const startAt = performance.now();
    const duration = 220;
    const step = (now: number) => {
      if (this.root.classList.contains("hidden") || (this.root as { isConnected?: boolean }).isConnected === false) {
        this.statAnimRaf = 0;
        return;
      }
      const p = Math.min(1, (now - startAt) / duration);
      const ease = 1 - (1 - p) * (1 - p);
      this.statCurrent = {
        hp: from.hp + (target.hp - from.hp) * ease,
        st: from.st + (target.st - from.st) * ease,
        atk: from.atk + (target.atk - from.atk) * ease,
        spd: from.spd + (target.spd - from.spd) * ease,
      };
      applyBarWidths(this.statCurrent);
      if (p < 1) {
        this.statAnimRaf = requestAnimationFrame(step);
      } else {
        this.statAnimRaf = 0;
      }
    };
    this.statAnimRaf = requestAnimationFrame(step);
  }

  private _initCreateShell(): void {
    this.createRailEl = document.getElementById("create-class-rail");
    this.createNameInput = document.getElementById("create-name-input") as HTMLInputElement | null;
    this.createNameCounter = document.getElementById("create-name-counter");
    this.createNameStatus = document.getElementById("create-name-status");
    this.createNameRetryBtn = document.getElementById("btn-create-name-retry") as HTMLButtonElement | null;
    this.createNameNote = document.getElementById("create-name-note");
    this.createConfirmBtn = document.getElementById("btn-create-confirm") as HTMLButtonElement | null;
    this.createBackBtn = document.getElementById("btn-create-back") as HTMLButtonElement | null;
    this.createCloseBtn = document.getElementById("btn-create-close") as HTMLButtonElement | null;
    this.genderMaleBtn = document.getElementById("btn-gender-male") as HTMLButtonElement | null;
    this.genderFemaleBtn = document.getElementById("btn-gender-female") as HTMLButtonElement | null;
    this.previewBadgeEl = document.getElementById("create-preview-badge");
    this.previewIdleBtn = document.getElementById("btn-preview-idle") as HTMLButtonElement | null;
    this.previewEBtn = document.getElementById("btn-preview-e") as HTMLButtonElement | null;
    this.previewQBtn = document.getElementById("btn-preview-q") as HTMLButtonElement | null;
    this.confirmModalEl = document.getElementById("modal-confirm-dialog");

    const stageCanvas = document.getElementById("create-stage-canvas") as HTMLCanvasElement | null;
    if (stageCanvas) {
      this.createScene = new MockupTempleStageRenderer(stageCanvas, (mode) => this._syncPreviewButtons(mode));
    }

    this._ensureAnimatedStatBars();
    this._ensureRailNavControls();
    this._ensureSkillPopover();
    this._ensureFooter();

    onCodixelReady(() => {
      this._paintSkillIcons();
    });

    const previewTip = document.getElementById("create-preview-tip");
    if (previewTip) previewTip.textContent = VI.create.previewTip;
    if (this.createNameNote) this.createNameNote.textContent = VI.name.fixedNote;
    if (this.createNameInput) this.createNameInput.placeholder = VI.name.placeholder;
    const nameLbl = document.getElementById("create-name-lbl");
    if (nameLbl) nameLbl.textContent = VI.name.label;

    document.getElementById("btn-preview-dais-cycle")?.addEventListener("click", () => {
      sfx.playUiClick();
      const cur = this.createScene?.getPreviewMode() ?? "idle";
      const next: CreatePreviewSkillMode = cur === "idle" ? "Q" : cur === "Q" ? "E" : "idle";
      this.createScene?.triggerSkillPreview(next);
    });

    document.querySelectorAll<HTMLButtonElement>(".ob-skill-well[data-skill-slot]").forEach((btn) => {
      const slot = (btn.dataset.skillSlot as SkillSlotKey | undefined) ?? "lmb";
      btn.addEventListener("pointerenter", () => {
        if (!isMobileCreateContext()) {
          sfx.playUiHover();
          this._showSkillPopover(slot, btn);
        }
      });
      btn.addEventListener("focusin", () => {
        if (!isMobileCreateContext()) {
          this._showSkillPopover(slot, btn);
        }
      });
      btn.addEventListener("pointerleave", () => {
        if (!isMobileCreateContext()) {
          this._hideSkillPopover();
        }
      });
      btn.addEventListener("focusout", () => {
        if (!isMobileCreateContext()) {
          this._hideSkillPopover();
        }
      });
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        sfx.playUiClick();
        document.querySelectorAll(".ob-skill-well").forEach((b) => b.classList.toggle("active", b === btn));
        if (isMobileCreateContext() && this.activeSkillSlot === slot && !this.skillPopoverEl?.classList.contains("hidden")) {
          this._hideSkillPopover();
        } else {
          this._showSkillPopover(slot, btn);
        }
        if (slot === "e") {
          this.createScene?.triggerSkillPreview("E");
        } else if (slot === "q" || slot === "charge") {
          this.createScene?.triggerSkillPreview("Q");
        } else {
          this.createScene?.triggerSkillPreview("idle");
        }
      });
    });

    this.createShell.addEventListener("click", (ev) => {
      const target = ev.target as HTMLElement | null;
      if (target && !target.closest(".ob-skill-well") && !target.closest("#create-skill-popover")) {
        this._hideSkillPopover();
      }
    });

    window.addEventListener("keydown", (ev: KeyboardEvent) => {
      if (this.root.classList.contains("hidden") || !isOnboardingEnabled()) return;
      if (document.activeElement instanceof HTMLInputElement) return;
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        if (this.activeMode === "oneTimeName" || this.createSubmitting) return;
        const idx = CLASSES.findIndex((c) => c.id === this.selectedId);
        if (idx < 0) return;
        const nextIdx = ev.key === "ArrowRight" ? Math.min(CLASSES.length - 1, idx + 1) : Math.max(0, idx - 1);
        if (nextIdx !== idx) {
          ev.preventDefault();
          sfx.playUiClick();
          this.selectClass(CLASSES[nextIdx].id);
        }
      } else if (ev.key === "Escape" && this.skillPopoverEl && !this.skillPopoverEl.classList.contains("hidden")) {
        this._hideSkillPopover();
      }
    });

    this.nameCoordinator = new NameCheckCoordinator({
      checkRemote: async (candidate, signal) => {
        if (!this.onboardingDeps) {
          return { ok: true };
        }
        return await this.onboardingDeps.getAuthApi().checkName(candidate, signal);
      },
      onChecking: () => {
        this.nameValid = false;
        this.validatedName = "";
        this.createNameRetryBtn?.classList.add("hidden");
        this._setNameStatus(VI.name.checking, "neutral");
        this._syncConfirmButtonState();
      },
      onValid: (normalized) => {
        const wasInvalid = !this.nameValid;
        this.nameValid = true;
        this.validatedName = normalized;
        this.createNameRetryBtn?.classList.add("hidden");
        this._setNameStatus(VI.name.valid, "valid");
        if (wasInvalid) sfx.playNameValid();
        this._syncConfirmButtonState();
      },
      onInvalid: (code) => {
        this.nameValid = false;
        this.validatedName = "";
        this._setNameStatus(
          VI.name.errors[code] ?? VI.errors.INVALID_NAME,
          this.createNameInput?.value.trim() ? "error" : "neutral"
        );
        if (code === "NETWORK") {
          this.createNameRetryBtn?.classList.remove("hidden");
        } else {
          this.createNameRetryBtn?.classList.add("hidden");
        }
        if (code !== "TOO_SHORT" || Boolean(this.createNameInput?.value.trim())) {
          sfx.playUiError();
        }
        this._syncConfirmButtonState();
      },
      debounceMs: 400,
    });

    this._buildCreateRail();

    this.genderMaleBtn?.addEventListener("click", () => this._setGender("male"));
    this.genderFemaleBtn?.addEventListener("click", () => this._setGender("female"));

    this.previewIdleBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      this.createScene?.triggerSkillPreview("idle");
    });
    this.previewEBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      this.createScene?.triggerSkillPreview("E");
    });
    this.previewQBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      this.createScene?.triggerSkillPreview("Q");
    });

    this.createNameInput?.addEventListener("input", () => {
      this._updateNameCounter();
      this.draftIdempotencyKey = generateIdempotencyKey();
      this.nameCoordinator?.evaluate(this.createNameInput?.value ?? "");
    });

    this.createNameRetryBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      this.nameCoordinator?.evaluate(this.createNameInput?.value ?? "", true);
    });

    document.getElementById("btn-create-random-name")?.addEventListener("click", () => {
      if (!this.createNameInput || this.createNameInput.disabled) return;
      sfx.playUiClick();
      const picked = pickRandomCharacterName(this.selectedGender, this.createNameInput.value);
      this.createNameInput.value = picked;
      this._updateNameCounter();
      this.draftIdempotencyKey = generateIdempotencyKey();
      this.nameCoordinator?.evaluate(picked, true);
    });

    const createAudioBtn = document.getElementById("btn-create-audio") as HTMLButtonElement | null;
    const syncCreateAudioBtn = () => {
      if (!createAudioBtn) return;
      const muted = bgm.isMuted();
      createAudioBtn.innerHTML = `${renderPixelIcon(muted ? "mute" : "sfx", 13)}<span>${muted ? "TẮT" : "NHẠC"}</span>`;
      createAudioBtn.setAttribute("aria-pressed", muted ? "false" : "true");
    };
    syncCreateAudioBtn();
    bgm.onChange(syncCreateAudioBtn);
    createAudioBtn?.addEventListener("click", () => {
      sfx.unlock();
      bgm.unlock();
      const nextMuted = bgm.toggleMute();
      if (!nextMuted) {
        sfx.playUiClick();
        bgm.setTrack("create");
      }
      syncCreateAudioBtn();
    });

    document.getElementById("btn-create-tutorial")?.addEventListener("click", () => {
      sfx.unlock();
      bgm.unlock();
      sfx.playUiClick();
      this.game.openTutorialFromTitle("class_select");
    });

    this.createCloseBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });

    this.createBackBtn?.addEventListener("click", () => {
      if (this.createSubmitting) return;
      sfx.playUiClick();
      if (this.onboardingDeps) {
        this.onboardingDeps.onBackToLogin();
      } else {
        this.game.setModal("home");
      }
    });

    this.createConfirmBtn?.addEventListener("click", () => {
      sfx.unlock();
      bgm.unlock();
      this._handleCreateConfirmClick();
    });

    document.getElementById("btn-ob-lock-landscape")?.addEventListener("click", () => {
      const orient = screen.orientation as (ScreenOrientation & { lock?: (mode: string) => Promise<void> }) | undefined;
      orient?.lock?.("landscape")?.catch(() => {});
    });

    for (const el of [
      this.genderMaleBtn,
      this.genderFemaleBtn,
      this.previewIdleBtn,
      this.previewEBtn,
      this.previewQBtn,
      this.createConfirmBtn,
      this.createBackBtn,
    ]) {
      el?.addEventListener("pointerenter", () => sfx.playUiHover());
    }
  }

  private _buildCreateRail(): void {
    if (!this.createRailEl) return;
    this.createRailEl.innerHTML = "";
    this.createRailEl.classList.add("ob-card-rail");
    for (const cls of CLASSES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ob-hex-btn ob-class-card";
      btn.dataset.classId = cls.id;
      btn.style.setProperty("--cls-accent", cls.accent);

      const cv = document.createElement("canvas");
      cv.className = "ob-hex-icon";
      cv.width = 60;
      cv.height = 60;
      const cctx = cv.getContext("2d");
      if (cctx) {
        cctx.imageSmoothingEnabled = false;
        try {
          drawClassCardCrest(cctx, cls.id, 60);
        } catch {
          // Ignore canvas failure in minimal headless environments
        }
      }

      const lbl = document.createElement("span");
      lbl.className = "ob-hex-lbl";
      lbl.textContent = cls.vnName.toUpperCase();

      btn.appendChild(cv);
      btn.appendChild(lbl);
      btn.addEventListener("pointerenter", () => sfx.playUiHover());
      btn.addEventListener("click", () => {
        if (this.activeMode === "oneTimeName" || this.createSubmitting) return;
        sfx.unlock();
        bgm.unlock();
        sfx.playUiClick();
        this.selectClass(cls.id);
      });
      this.createRailEl.appendChild(btn);
    }
    this._syncRailArrows();
  }

  private _setGender(gender: HeroGender): void {
    if (this.activeMode === "oneTimeName" || this.activeMode === "switchClass" || this.createSubmitting) {
      return;
    }
    if (this.selectedGender === gender) return;
    sfx.unlock();
    sfx.playUiClick();
    this.selectedGender = gender;
    this.genderMaleBtn?.classList.toggle("active", gender === "male");
    this.genderMaleBtn?.setAttribute("aria-pressed", gender === "male" ? "true" : "false");
    this.genderFemaleBtn?.classList.toggle("active", gender === "female");
    this.genderFemaleBtn?.setAttribute("aria-pressed", gender === "female" ? "true" : "false");
    this.createScene?.setSelection(this.selectedId, this.selectedGender);
  }

  private _syncPreviewButtons(mode: CreatePreviewSkillMode): void {
    this.previewBadgeEl?.classList.toggle("hidden", mode === "idle");
    if (this.previewBadgeEl) {
      this.previewBadgeEl.textContent = VI.create.previewOnlyBadge;
    }
    this.previewIdleBtn?.classList.toggle("active", mode === "idle");
    this.previewEBtn?.classList.toggle("active", mode === "E");
    this.previewQBtn?.classList.toggle("active", mode === "Q");
  }

  private _updateNameCounter(): void {
    if (!this.createNameCounter || !this.createNameInput) return;
    const len = normalizeCharacterName(this.createNameInput.value).length;
    this.createNameCounter.textContent = `${len}/12`;
  }

  private _setNameStatus(text: string, tone: "neutral" | "valid" | "error"): void {
    if (!this.createNameStatus) return;
    this.createNameStatus.textContent = text;
    this.createNameStatus.classList.remove("valid", "error");
    if (tone === "valid") this.createNameStatus.classList.add("valid");
    if (tone === "error") this.createNameStatus.classList.add("error");
  }

  private _syncConfirmButtonState(): void {
    if (!this.createConfirmBtn) return;
    if (this.createSubmitting) {
      this.createConfirmBtn.disabled = true;
      this.createConfirmBtn.textContent = VI.create.creatingBtn;
      return;
    }
    if (this.activeMode === "switchClass") {
      this.createConfirmBtn.disabled = false;
      this.createConfirmBtn.textContent = VI.create.switchConfirmBtn;
      return;
    }
    this.createConfirmBtn.disabled = !this.nameValid;
    this.createConfirmBtn.textContent =
      this.activeMode === "oneTimeName" ? VI.create.confirmSaveBtn : "VÀO THẾ GIỚI";
  }

  private _paintSkillIcons(): void {
    const keys = CLASS_STAGE_SKILL_ICONS[this.selectedId] ?? CLASS_STAGE_SKILL_ICONS.prism_knight;
    const paint = (id: string, key: string) => {
      const cv = document.getElementById(id) as HTMLCanvasElement | null;
      const ctx = cv?.getContext("2d");
      if (!cv || !ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, cv.width, cv.height);
      const ok = drawCodixelIcon(ctx, key, 0, 0, cv.width);
      if (!ok) {
        ctx.fillStyle = "#48d8ff";
        ctx.fillRect(6, 6, cv.width - 12, cv.height - 12);
      }
    };
    paint("create-sk-lmb", keys.lmb);
    paint("create-sk-charge", keys.charge);
    paint("create-sk-e", keys.e);
    paint("create-sk-q", keys.q);
    paint("create-dais-skill-cv", keys.q);
  }

  private _renderCreateClassPanel(): void {
    const cls = CLASSES.find((c) => c.id === this.selectedId) ?? CLASSES[0];
    const elemMeta = ELEMENT_META[cls.primaryElement];
    const starterWpnId = STARTER_WEAPON_BY_CLASS[cls.id];
    const wpnName = (starterWpnId && ITEMS[starterWpnId]?.name) || cls.weaponType;

    this._animateStatsTo({
      hp: cls.baseStats.hp,
      st: cls.resource.max,
      atk: cls.baseStats.atk,
      spd: cls.baseStats.spd,
    });
    const elStVal = document.getElementById("create-stat-st");
    if (elStVal) {
      elStVal.style.color = cls.resource.color;
      const stLbl = elStVal.previousElementSibling;
      if (stLbl) stLbl.textContent = cls.resource.name;
    }
    const elStBar = document.getElementById("create-stat-bar-st");
    if (elStBar) {
      elStBar.style.background = cls.resource.barGradient;
    }

    const elName = document.getElementById("create-cls-name");
    const elVn = document.getElementById("create-cls-vn");
    const elElem = document.getElementById("create-cls-element");
    const elBlurb = document.getElementById("create-cls-blurb");
    const elTraits = document.getElementById("create-cls-traits");
    const elStars = document.getElementById("create-cls-stars");
    const elWpn = document.getElementById("create-cls-weapon");
    const elRole = document.getElementById("create-cls-role");
    const elSkillE = document.getElementById("create-cls-skill-e");
    const elSkillQ = document.getElementById("create-cls-skill-q");

    if (elName) elName.textContent = cls.name;
    if (elVn) {
      elVn.textContent = cls.vnName;
      elVn.style.color = cls.accent;
    }
    if (elElem) {
      elElem.textContent = elemMeta.name;
      elElem.style.borderColor = cls.accent;
      elElem.style.color = cls.accent;
    }
    if (elBlurb) elBlurb.textContent = cls.blurb;
    if (elTraits) elTraits.textContent = cls.traits;
    if (elStars) {
      elStars.textContent = "★".repeat(cls.difficulty) + "☆".repeat(5 - cls.difficulty);
    }
    if (elWpn) elWpn.textContent = wpnName;
    if (elRole) elRole.textContent = cls.role;
    if (elSkillE) elSkillE.textContent = cls.skills.skill.name;
    if (elSkillQ) elSkillQ.textContent = cls.skills.ult.name;

    this._paintSkillIcons();

    if (this.activeSkillSlot && this.skillPopoverEl && !this.skillPopoverEl.classList.contains("hidden")) {
      const activeBtn = document.querySelector<HTMLElement>(`.ob-skill-well[data-skill-slot="${this.activeSkillSlot}"]`);
      if (activeBtn) this._showSkillPopover(this.activeSkillSlot, activeBtn);
    }

    if (this.createRailEl) {
      for (const btn of Array.from(this.createRailEl.querySelectorAll<HTMLButtonElement>(".ob-hex-btn"))) {
        const active = btn.dataset.classId === cls.id;
        btn.classList.toggle("active", active);
        btn.disabled = this.activeMode === "oneTimeName" && !active;
        if (active && typeof btn.scrollIntoView === "function") {
          try {
            btn.scrollIntoView({
              behavior: prefersReducedMotion() ? "auto" : "smooth",
              inline: "nearest",
              block: "nearest",
            });
          } catch {
            // Ignore minimal mock DOM scrollIntoView options
          }
        }
      }
      this._syncRailArrows();
    }
    this.createScene?.setSelection(cls.id, this.selectedGender);
  }

  private _handleCreateConfirmClick(): void {
    if (this.createSubmitting) return;
    sfx.unlock();
    if (this.activeMode === "switchClass") {
      sfx.playUiConfirm();
      spawnGoldBurst(this.createConfirmBtn, 16);
      this.game.switchClassInTown(this.selectedId);
      return;
    }
    if (!this.nameValid || !this.validatedName) {
      sfx.playUiError();
      return;
    }
    spawnGoldBurst(this.createConfirmBtn, 16);
    this._openCreateConfirmDialog();
  }

  private _openCreateConfirmDialog(): void {
    if (!this.confirmModalEl) {
      void this._executeCharacterCreation();
      return;
    }
    const titleEl = document.getElementById("confirm-dialog-title");
    const bodyEl = document.getElementById("confirm-dialog-body");
    const yesBtn = document.getElementById("btn-confirm-yes") as HTMLButtonElement | null;
    const cancelBtn = document.getElementById("btn-confirm-cancel") as HTMLButtonElement | null;
    if (!titleEl || !bodyEl || !yesBtn || !cancelBtn) {
      void this._executeCharacterCreation();
      return;
    }

    sfx.playModalOpen();
    titleEl.textContent = VI.create.confirmTitle;
    bodyEl.textContent = formatI18n(VI.create.confirmBody, { name: this.validatedName });
    yesBtn.textContent = VI.create.confirmYes;
    cancelBtn.textContent = VI.create.confirmBack;

    yesBtn.onclick = () => {
      sfx.playModalClose();
      this.confirmModalEl?.classList.add("hidden");
      void this._executeCharacterCreation();
    };
    cancelBtn.onclick = () => {
      sfx.playModalClose();
      this.confirmModalEl?.classList.add("hidden");
    };

    this.confirmModalEl.classList.remove("hidden");
    cancelBtn.focus();
  }

  private async _executeCharacterCreation(): Promise<void> {
    if (this.createSubmitting || !this.nameValid || !this.validatedName) return;
    this.createSubmitting = true;
    this._syncConfirmButtonState();
    const chk = document.getElementById("chk-create-guide") as HTMLInputElement | null;
    const enableGuide = chk ? chk.checked : true;

    try {
      if (!this.onboardingDeps) {
        sfx.playCharacterCreated();
        await playLoadingTransition({
          zone: enableGuide ? "SÂN TẬP KHỞI NGUYÊN" : "ĐỒNG CỎ XÁM — LV 1–5",
          durationMs: 380,
        });
        this.game.startNewGame(this.selectedId, enableGuide, this.validatedName, true, this.selectedGender, null, enableGuide);
        return;
      }

      const api = this.onboardingDeps.getAuthApi();
      let profile: CharacterProfile;
      try {
        profile = await api.createCharacter({
          classId: this.selectedId,
          gender: this.selectedGender,
          name: this.validatedName,
          idempotencyKey: this.draftIdempotencyKey,
        });
      } catch (err) {
        if (err instanceof AuthError && err.code === "CHARACTER_EXISTS" && api.getCharacter) {
          const existing = await api.getCharacter();
          if (existing) {
            sfx.playCharacterCreated();
            await playLoadingTransition({
              zone: "ĐỒNG CỎ XÁM — LV 1–5",
              durationMs: 380,
            });
            if (this.activeMode === "oneTimeName") {
              await this.onboardingDeps.onOneTimeNameSaved(existing);
            } else {
              await this.onboardingDeps.onCharacterCreated(existing, { enableGuide: false });
            }
            return;
          }
        }
        throw err;
      }

      sfx.playCharacterCreated();
      await playLoadingTransition({
        zone: "ĐỒNG CỎ XÁM — LV 1–5",
        durationMs: 380,
      });
      if (this.activeMode === "oneTimeName") {
        await this.onboardingDeps.onOneTimeNameSaved(profile);
      } else {
        await this.onboardingDeps.onCharacterCreated(profile, { enableGuide });
      }
    } catch (err) {
      sfx.playUiError();
      if (err instanceof AuthError && err.code === "NAME_TAKEN") {
        this.nameValid = false;
        this._setNameStatus(VI.name.errors.TAKEN, "error");
        this.createNameInput?.focus();
      } else {
        const msg = err instanceof AuthError ? err.message : VI.errors.NETWORK_ERROR;
        this._setNameStatus(msg, "error");
      }
    } finally {
      this.createSubmitting = false;
      this._syncConfirmButtonState();
    }
  }

  setPendingRoomInvite(code: string) {
    this.pendingRoomCode = code.trim().toUpperCase();
    this._renderInviteBanner();
  }

  private _renderInviteBanner() {
    const banner = document.getElementById("title-room-invite-banner");
    if (!banner) return;
    if (!this.pendingRoomCode || this.switchingMode) {
      banner.classList.add("hidden");
      return;
    }
    banner.classList.remove("hidden");
    const hasSave = this.game.saveSys.hasSave();
    banner.innerHTML = `
      <div class="coop-invite-text">
        🤝 Bạn được mời vào Tổ Đội Co-op <b>[${this.pendingRoomCode}]</b> — Chọn Class phía trên rồi bấm vào phòng ngay!
      </div>
      <div class="coop-invite-btns">
        <button id="btn-quick-join-new" class="px-btn sm good">🚀 VÀO NGAY PHÒNG [${this.pendingRoomCode}]</button>
        ${hasSave ? `<button id="btn-quick-join-save" class="px-btn sm primary">▶ VÀO BẰNG FILE SAVE</button>` : ""}
      </div>
    `;
    banner.querySelector("#btn-quick-join-new")?.addEventListener("click", async () => {
      sfx.unlock();
      sfx.playUiClick();
      const code = this.pendingRoomCode;
      this.game.startNewGame(this.selectedId, false);
      try {
        await this.game.joinCoopSession(code);
      } catch {
        this.game.setModal("coop", { code });
      }
    });
    banner.querySelector("#btn-quick-join-save")?.addEventListener("click", async () => {
      sfx.unlock();
      sfx.playUiClick();
      const code = this.pendingRoomCode;
      if (!this.game.loadSavedGame()) {
        this.game.startNewGame(this.selectedId, false);
      }
      try {
        await this.game.joinCoopSession(code);
      } catch {
        this.game.setModal("coop", { code });
      }
    });
  }

  private _ensureCardFxScratch(w: number, h: number): CardFxScratch {
    if (this.cardFxScratch) return this.cardFxScratch;
    const colorCanvas = document.createElement("canvas");
    colorCanvas.width = w;
    colorCanvas.height = h;
    const colorCtx = colorCanvas.getContext("2d")!;
    const colorImg = colorCtx.createImageData(w, h);

    const lightCanvas = document.createElement("canvas");
    lightCanvas.width = w;
    lightCanvas.height = h;
    const lightCtx = lightCanvas.getContext("2d")!;
    const lightImg = lightCtx.createImageData(w, h);

    this.cardFxScratch = {
      colorCanvas,
      colorCtx,
      colorImg,
      colorU32: new Uint32Array(colorImg.data.buffer),
      lightCanvas,
      lightCtx,
      lightImg,
      lightU32: new Uint32Array(lightImg.data.buffer),
      frame: createFrame(w, h, 0, 0),
    };
    return this.cardFxScratch;
  }

  private _buildSpriteCardBg(sw: number, sh: number, accent: string): HTMLCanvasElement | null {
    if (typeof document === "undefined") return null;
    const bg = document.createElement("canvas");
    bg.width = sw;
    bg.height = sh;
    const sc = bg.getContext("2d");
    if (!sc) return null;
    sc.imageSmoothingEnabled = false;
    sc.fillStyle = "#0b0c18";
    sc.fillRect(0, 0, sw, sh);
    sc.fillStyle = "rgba(116, 138, 204, 0.08)";
    sc.fillRect(0, 0, sw, 36);
    sc.fillStyle = `${accent}22`;
    sc.fillRect(28, 12, 28, 40);
    sc.fillStyle = "#060710";
    sc.fillRect(11, 60, 62, 6);
    sc.fillStyle = "#191b33";
    sc.fillRect(13, 58, 58, 5);
    sc.fillStyle = "#2b2f54";
    sc.fillRect(17, 55, 50, 4);
    sc.fillStyle = "#41487a";
    sc.fillRect(21, 53, 42, 3);
    sc.fillStyle = accent;
    sc.fillRect(23, 53, 38, 1);
    sc.fillStyle = "#ffffff";
    sc.fillRect(27, 53, 30, 1);
    sc.fillStyle = "rgba(0,0,0,0.45)";
    sc.fillRect(30, 56, 24, 2);
    return bg;
  }

  private _ensureCardFxStageBg(w: number, h: number): HTMLCanvasElement | null {
    if (this.cardFxStageBgCanvas) return this.cardFxStageBgCanvas;
    if (typeof document === "undefined") return null;
    const bg = document.createElement("canvas");
    bg.width = w;
    bg.height = h;
    const ctx = bg.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#0e0c1a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#17142b";
    ctx.fillRect(0, 56, w, h - 56);
    ctx.fillStyle = "#2b274c";
    ctx.fillRect(0, 56, w, 2);
    ctx.fillStyle = "#221e3c";
    for (let gx = 8; gx < w; gx += 20) {
      ctx.fillRect(gx, 62, 10, 2);
      ctx.fillRect(gx - 6, 70, 10, 2);
    }
    this.cardFxStageBgCanvas = bg;
    return bg;
  }

  private _ensureCardsBuilt() {
    if (this.cardsBuilt) return;
    this.cardsBuilt = true;
    this.gridEl.innerHTML = "";
    this.previews = [];

    for (const cls of CLASSES) {
      const card = document.createElement("div");
      card.className = "class-card";
      card.dataset.classId = cls.id;
      card.style.setProperty("--accent", cls.accent);

      const bars = (label: string, val: number) => {
        let blocks = "";
        for (let i = 0; i < 5; i++) {
          blocks += `<span class="stat-pip ${i < val ? "on" : ""}"></span>`;
        }
        return `<div class="stat-row"><span>${label}</span><div class="stat-pips">${blocks}</div></div>`;
      };

      const chargeName = cls.skills.charge.name.replace(/\s*\(Giữ LMB\)\s*/i, "");
      const ultName = cls.skills.ult.name.replace(/\s*\(Q\)\s*/i, "");

      card.innerHTML = `
        <span class="class-selected-ribbon" aria-hidden="true">★ ĐÃ CHỌN</span>
        <div class="class-card-head">
          <canvas class="class-sprite-cv" width="84" height="68"></canvas>
          <div class="class-card-meta">
            <div class="class-name" style="color:${cls.accent}">${escapeHtml(cls.name)}</div>
            <div class="class-vn">${escapeHtml(cls.vnName)}</div>
            <div class="class-role">${escapeHtml(cls.role)} · ${escapeHtml(cls.weaponType)}</div>
          </div>
        </div>
        <div class="class-fx-box">
          <canvas class="class-fx-cv" width="168" height="80"></canvas>
          <span class="fx-tag" style="color:${cls.accent};border-color:${cls.accent}">SKILL [Q] PREVIEW</span>
        </div>
        <div class="class-stats">
          ${bars("HP ", cls.uiBars.hp)}
          ${bars("ATK", cls.uiBars.atk)}
          ${bars("SPD", cls.uiBars.spd)}
          <div class="class-growth-note" style="font-size:12px;color:#9aa4c2;margin-top:3px">
            Tăng/cấp: +${cls.statGrowth.hp} HP · +${cls.statGrowth.atk} ATK · +${cls.statGrowth.def} DEF · +${cls.statGrowth.crit}% Crit
          </div>
          <div class="class-resource-note" style="font-size:12px;color:${cls.resource.color};margin-top:2px">
            ${escapeHtml(cls.resource.name)} ${cls.resource.max} (+${cls.resource.perLevel}/cấp · +${cls.resource.regenPerSec}/s) · Nộ Q: ${escapeHtml(cls.resource.overdriveGain.specialDesc)}
          </div>
        </div>
        <div class="class-skills">
          <div class="class-skill-line">${renderKeycap("P")}<span class="class-skill-copy"><b style="color:${cls.accent}">Nội tại:</b> ${escapeHtml(cls.passive.name)}</span></div>
          <div class="class-skill-line">${renderKeycap("LMB")}<span class="class-skill-copy"><b>Đánh thường:</b> ${escapeHtml(cls.skills.lmb.name)}</span></div>
          <div class="class-skill-line">${renderKeycap("HOLD")}<span class="class-skill-copy"><b>Tụ lực:</b> ${escapeHtml(chargeName)}</span></div>
          <div class="class-skill-line">${renderKeycap("E")}<span class="class-skill-copy"><b>[E]:</b> ${escapeHtml(cls.skills.skill.name.replace(/\s*\(E \/ RMB\)\s*/i, ""))}</span></div>
          <div class="class-skill-line">${renderKeycap("Q")}<span class="class-skill-copy"><b>Tuyệt kỹ:</b> ${escapeHtml(ultName)}</span></div>
        </div>
      `;

      card.addEventListener("click", () => {
        sfx.unlock();
        bgm.unlock();
        sfx.playUiClick();
        this.selectClass(cls.id);
      });

      this.gridEl.appendChild(card);

      const spriteCanvas = card.querySelector(".class-sprite-cv") as HTMLCanvasElement;
      const spriteCtx = spriteCanvas.getContext("2d")!;
      spriteCtx.imageSmoothingEnabled = false;

      const fxCanvas = card.querySelector(".class-fx-cv") as HTMLCanvasElement;
      const fxCtx = fxCanvas.getContext("2d")!;
      fxCtx.imageSmoothingEnabled = false;

      this._ensureCardFxScratch(fxCanvas.width, fxCanvas.height);

      this.previews.push({
        classId: cls.id,
        accent: cls.accent,
        spriteCanvas,
        spriteCtx,
        spriteBgCanvas: this._buildSpriteCardBg(spriteCanvas.width, spriteCanvas.height, cls.accent),
        fxCanvas,
        fxCtx,
        fxList: [],
        cycleT: 0,
        firedSteps: new Set<number>(),
      });
    }

    this.selectClass(this.selectedId);
  }

  selectClass(id: ClassId) {
    this.selectedId = id;
    if (!this.switchingMode && !this.game.running && this.game.player) {
      this.game.player.classId = id;
    }
    if (this.cardsBuilt) {
      for (const el of Array.from(this.gridEl.querySelectorAll(".class-card"))) {
        el.classList.toggle("selected", (el as HTMLElement).dataset.classId === id);
      }
    }
    this._renderCreateClassPanel();
  }

  show(switching: boolean, modeOverride?: ClassSelectMode) {
    this.switchingMode = switching;
    this.activeMode = switching ? "switchClass" : (modeOverride ?? "create");
    this.root.classList.remove("hidden");

    const useNewUi = isOnboardingEnabled();
    this.legacyBox.classList.toggle("hidden", useNewUi);
    this.createShell.classList.toggle("hidden", !useNewUi);

    if (useNewUi) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this._showCreateShell(switching);
      return;
    }

    this._ensureCardsBuilt();
    this._drawLogo();
    this.createScene?.stop();
    this.nameCoordinator?.cancel();
    bgm.setTrack("create");
    bgm.unlock();

    const startBtn = document.getElementById("btn-start-adventure")!;
    const backHomeBtn = document.getElementById("btn-back-home");
    const playerBanner = document.getElementById("class-player-name-banner");
    const guideWrap = document.getElementById("newbie-guide-wrap");
    const stepBadge = document.getElementById("class-step-badge");
    if (switching) {
      this.selectClass(this.game.player.classId);
      if (stepBadge) stepBadge.textContent = "✦ ĐÀI ĐỔI LỚP NHÂN VẬT · THỊ TRẤN KHỞI NGUYÊN";
      this.titleSubEl.textContent = "ĐÀI ĐỔI CLASS — Chọn nhân vật mới (giữ nguyên cấp độ, trang bị & nhiệm vụ)";
      startBtn.innerHTML = `${renderPixelIcon("sword", 16)}<span>ĐỔI SANG CLASS NÀY</span>`;
      this.continueBtn.classList.add("hidden");
      this.closeBtn.classList.remove("hidden");
      backHomeBtn?.classList.add("hidden");
      playerBanner?.classList.add("hidden");
      guideWrap?.classList.add("hidden");
    } else {
      const heroName = sanitizePlayerName(this.game.pendingPlayerName || this.game.player.name, DEFAULT_HERO_NAME);
      const selectedServer = this.game.gateway.status === "connected";
      if (stepBadge) stepBadge.textContent = "✦ BƯỚC 3/3 · BÀN THỜ CHỌN LỚP NHÂN VẬT";
      this.titleSubEl.textContent = selectedServer
        ? "BƯỚC 3/3: CHỌN CLASS CHIẾN ĐẤU — Sau đó nhấn BẮT ĐẦU để mở màn Biên Niên Sử!"
        : "CHỌN CLASS CHIẾN ĐẤU — Sau đó nhấn BẮT ĐẦU để mở màn Biên Niên Sử!";
      startBtn.innerHTML = `${renderPixelIcon("sword", 16)}<span>BẮT ĐẦU PHIÊU LƯU (${escapeHtml(heroName)})</span>`;
      this.continueBtn.classList.toggle("hidden", !this.game.saveSys.hasSave());
      this.closeBtn.classList.add("hidden");
      backHomeBtn?.classList.remove("hidden");
      if (playerBanner) {
        playerBanner.classList.remove("hidden");
        playerBanner.innerHTML = `✨ CHIẾN BINH: <b style="color:#ffe066">${escapeHtml(heroName)}</b> <span style="opacity:0.75">· ${selectedServer ? "Bước 3/3: Chọn Class khởi đầu" : "Chọn Class khởi đầu"}</span>`;
      }
      guideWrap?.classList.remove("hidden");
    }
    this._renderInviteBanner();

    if (!this.rafId) {
      this.lastT = performance.now();
      const loop = (now: number) => {
        if (
          this.root.classList.contains("hidden") ||
          (this.root as { isConnected?: boolean }).isConnected === false ||
          isOnboardingEnabled()
        ) {
          this.rafId = 0;
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastT) / 1000));
        this.lastT = now;
        if (typeof document === "undefined" || !document.hidden) {
          this._tickPreviews(dt);
        }
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }
  }

  private _showCreateShell(switching: boolean): void {
    const mode = this.activeMode;
    const isSwitch = mode === "switchClass";
    const isOneTime = mode === "oneTimeName";

    const badge = document.getElementById("create-mode-badge");
    if (badge) {
      badge.textContent = isSwitch
        ? VI.create.badgeSwitchClass
        : isOneTime
          ? VI.create.badgeOneTimeName
          : VI.create.badgeCreate;
    }

    const acctTag = document.getElementById("create-account-tag");
    const sess = this.onboardingDeps?.sessionStore.getSession();
    if (acctTag) {
      if (sess) {
        acctTag.textContent = sess.kind === "guest" ? `Khách: ${sess.username}` : `Tài khoản: ${sess.username}`;
        acctTag.classList.remove("hidden");
      } else {
        acctTag.classList.add("hidden");
      }
    }

    const inviteBanner = document.getElementById("create-room-invite-banner");
    if (inviteBanner) {
      if (this.pendingRoomCode && !isSwitch) {
        inviteBanner.classList.remove("hidden");
        inviteBanner.textContent = formatI18n(VI.login.roomInviteBadge, { code: this.pendingRoomCode });
      } else {
        inviteBanner.classList.add("hidden");
      }
    }

    document.getElementById("create-name-bar")?.classList.toggle("hidden", isSwitch);
    document.getElementById("create-gender-row")?.classList.toggle("hidden", isSwitch);
    document.getElementById("create-guide-wrap")?.classList.toggle("hidden", isSwitch || isOneTime);
    this.createBackBtn?.classList.toggle("hidden", isSwitch);
    this.createCloseBtn?.classList.toggle("hidden", !isSwitch);

    if (this.createNameNote) {
      this.createNameNote.textContent = isOneTime ? VI.create.oneTimeNameLead : VI.name.fixedNote;
    }

    this.selectedGender =
      isOneTime || isSwitch ? (this.game.player?.gender ?? this.game.pendingGender ?? "male") : this.selectedGender;
    this.genderMaleBtn?.classList.toggle("active", this.selectedGender === "male");
    this.genderMaleBtn?.setAttribute("aria-pressed", this.selectedGender === "male" ? "true" : "false");
    this.genderFemaleBtn?.classList.toggle("active", this.selectedGender === "female");
    this.genderFemaleBtn?.setAttribute("aria-pressed", this.selectedGender === "female" ? "true" : "false");
    if (this.genderMaleBtn) this.genderMaleBtn.disabled = isOneTime;
    if (this.genderFemaleBtn) this.genderFemaleBtn.disabled = isOneTime;

    if (isSwitch || isOneTime) {
      this.selectClass(this.game.player?.classId || "prism_knight");
    } else {
      this.selectClass(this.selectedId);
    }

    this.nameValid = false;
    this.validatedName = "";
    this.draftIdempotencyKey = generateIdempotencyKey();
    if (this.createNameInput) {
      this.createNameInput.disabled = isSwitch;
      if (!isSwitch) {
        const initialName = pickRandomCharacterName(this.selectedGender);
        this.createNameInput.value = initialName;
        this._updateNameCounter();
        this.createNameRetryBtn?.classList.add("hidden");
        this.nameCoordinator?.evaluate(initialName, true);
      } else {
        this.createNameInput.value = "";
        this._updateNameCounter();
        this.createNameRetryBtn?.classList.add("hidden");
        this._setNameStatus("", "neutral");
      }
    } else {
      this._updateNameCounter();
      this.createNameRetryBtn?.classList.add("hidden");
      this._setNameStatus("", "neutral");
    }
    this._syncConfirmButtonState();
    this._syncFooterMeta();
    this._hideSkillPopover();
    this._syncRailArrows();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => this._syncRailArrows());
    }

    this.createScene?.triggerSkillPreview("idle");
    this.createScene?.start();
    bgm.setTrack("create");
    bgm.unlock();
  }

  hide() {
    this.root.classList.add("hidden");
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.createScene?.stop();
    this.nameCoordinator?.cancel();
    this._hideSkillPopover();
    if (this.statAnimRaf) {
      cancelAnimationFrame(this.statAnimRaf);
      this.statAnimRaf = 0;
    }
    this.confirmModalEl?.classList.add("hidden");
  }

  private _spawnStageFx(p: CardPreview, modId: string, opts: Record<string, unknown>) {
    const mod = PIXELFX_MODS[modId];
    if (!mod) return;
    p.fxList.push(createFx(mod, opts));
  }

  private _blitPreviewLayer(p: CardPreview, layer: "back" | "front") {
    if (p.fxList.length === 0) return;
    const scratch = this._ensureCardFxScratch(p.fxCanvas.width, p.fxCanvas.height);
    clearFrame(scratch.frame);
    for (let i = 0; i < p.fxList.length; i++) {
      p.fxList[i].draw(scratch.frame, layer);
    }
    scratch.colorU32.set(scratch.frame.color);
    scratch.colorCtx.putImageData(scratch.colorImg, 0, 0);
    p.fxCtx.drawImage(scratch.colorCanvas, 0, 0);

    copyLightBufferUnpremultiplied(scratch.frame.light, scratch.lightImg.data);
    scratch.lightCtx.putImageData(scratch.lightImg, 0, 0);
    p.fxCtx.save();
    p.fxCtx.globalCompositeOperation = "lighter";
    p.fxCtx.drawImage(scratch.lightCanvas, 0, 0);
    p.fxCtx.restore();
  }

  private _drawCrystalTarget(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, hitPulse: boolean) {
    const bob = Math.round(Math.sin(t * 4) * 2);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(x - 7, y + 6, 14, 3);
    const cols = hitPulse ? ["#ffffff", "#ffe066", "#ffffff"] : ["#ff4a7a", "#b866ff", "#4be8ff"];
    for (let dy = -9; dy <= 7; dy += 2) {
      const hw = Math.max(1, Math.round((1 - Math.abs(dy + 1) / 10) * 6));
      const c = cols[Math.abs(dy) % cols.length];
      ctx.fillStyle = "#080a14";
      ctx.fillRect(x - hw - 1, y + dy + bob, hw * 2 + 2, 2);
      ctx.fillStyle = c;
      ctx.fillRect(x - hw, y + dy + bob, hw * 2, 2);
    }
  }

  private _tickPreviews(dt: number) {
    this.animT += dt;
    this._drawLogo();
    const walkFrame = Math.floor(this.animT * 5) % 4;
    const CYCLE_DUR = 2.4;

    for (const p of this.previews) {
      const sc = p.spriteCtx;
      const sw = p.spriteCanvas.width;
      const sh = p.spriteCanvas.height;
      if (p.spriteBgCanvas) {
        sc.drawImage(p.spriteBgCanvas, 0, 0);
      } else {
        sc.clearRect(0, 0, sw, sh);
        sc.fillStyle = "#0b0c18";
        sc.fillRect(0, 0, sw, sh);
      }
      drawPixelfxHero(sc, {
        classId: p.classId,
        equipment: getClassShowcaseEquipment(p.classId),
        x: 42,
        y: 57,
        rigScale: 1.0,
        drawScale: 1,
        walkFrame,
        facing: 1,
        animState: "run",
        time: this.animT,
      });

      p.cycleT += dt;
      if (p.cycleT >= CYCLE_DUR) {
        p.cycleT -= CYCLE_DUR;
        p.firedSteps.clear();
      }
      const ct = p.cycleT;
      const fireStep = (step: number, at: number, fn: () => void) => {
        if (ct >= at && !p.firedSteps.has(step)) {
          p.firedSteps.add(step);
          fn();
        }
      };

      if (p.classId === "prism_knight") {
        fireStep(0, 0.0, () => {
          this._spawnStageFx(p, "pixtel/overdrive-aura", { x: 84, y: 60, seed: 7 });
          this._spawnStageFx(p, "pixtel/prism-storm", { x: 84, y: 52, radius: 38, seed: 11 });
        });
        fireStep(1, 0.75, () => {
          this._spawnStageFx(p, "pixtel/rainbow-burst", { x: 84, y: 48, seed: 19 });
        });
        fireStep(2, 1.3, () => {
          this._spawnStageFx(p, "pixtel/prism-storm", { x: 84, y: 52, radius: 38, seed: 29 });
        });
      } else if (p.classId === "chroma_mage") {
        fireStep(0, 0.0, () => {
          this._spawnStageFx(p, "pixtel/overdrive-aura", { x: 42, y: 60, seed: 13 });
          this._spawnStageFx(p, "arcane/star-fall", { x: 108, y: 46, palette: PAL.candy, seed: 17 });
        });
        fireStep(1, 0.52, () => {
          this._spawnStageFx(p, "explosions/plasma-explosion", { x: 108, y: 58, palette: PAL.candy, seed: 23 });
          this._spawnStageFx(p, "arcane/star-fall", { x: 134, y: 44, palette: PAL.fire, seed: 31 });
        });
        fireStep(2, 1.05, () => {
          this._spawnStageFx(p, "pixtel/rainbow-burst", { x: 134, y: 56, seed: 37 });
          this._spawnStageFx(p, "arcane/star-fall", { x: 118, y: 46, palette: PAL.ice, seed: 41 });
        });
        fireStep(3, 1.62, () => {
          this._spawnStageFx(p, "explosions/plasma-explosion", { x: 118, y: 58, palette: PAL.holy, seed: 43 });
        });
      } else if (p.classId === "bit_rogue") {
        fireStep(0, 0.0, () => {
          this._spawnStageFx(p, "spawn/poof", { x: 84, y: 58, palette: PAL.neon, stars: PAL.cyber, seed: 51 });
          this._spawnStageFx(p, "pixtel/sonic-wave", { x: 84, y: 52, palette: PAL.cyber, radius: 44, seed: 53 });
          this._spawnStageFx(p, "pixtel/overdrive-aura", { x: 54, y: 60, seed: 55 });
        });
        fireStep(1, 0.42, () => {
          this._spawnStageFx(p, "melee/dagger-flurry", { x: 84, y: 50, palette: PAL.neon, seed: 59 });
          this._spawnStageFx(p, "melee/double-slash", { x: 84, y: 50, palette: PAL.cyber, radius: 36, flip: true, seed: 61 });
          this._spawnStageFx(p, "impacts/crit-hit", { x: 84, y: 50, palette: PAL.gold, seed: 63 });
        });
        fireStep(2, 0.94, () => {
          this._spawnStageFx(p, "melee/double-slash", { x: 84, y: 50, palette: PAL.neon, radius: 40, seed: 65 });
          this._spawnStageFx(p, "melee/dagger-flurry", { x: 84, y: 50, palette: PAL.cyber, flip: true, seed: 67 });
          this._spawnStageFx(p, "impacts/crit-hit", { x: 84, y: 48, palette: PAL.gold, seed: 69 });
        });
        fireStep(3, 1.44, () => {
          this._spawnStageFx(p, "melee/spin-slash", { x: 84, y: 52, palette: PAL.neon, radius: 44, seed: 71 });
          this._spawnStageFx(p, "melee/spin-slash", { x: 84, y: 52, palette: PAL.cyber, radius: 34, flip: true, seed: 73 });
          this._spawnStageFx(p, "impacts/crit-hit", { x: 84, y: 50, palette: PAL.gold, seed: 75 });
        });
        fireStep(4, 1.94, () => {
          this._spawnStageFx(p, "pixtel/sonic-wave", { x: 84, y: 52, palette: PAL.neon, radius: 42, seed: 77 });
          this._spawnStageFx(p, "impacts/crit-hit", { x: 84, y: 50, palette: PAL.gold, seed: 79 });
        });
      } else if (p.classId === "chroma_ranger") {
        fireStep(0, 0.0, () => {
          this._spawnStageFx(p, "pixtel/overdrive-aura", { x: 42, y: 60, seed: 81 });
          this._spawnStageFx(p, "pixtel/sonic-wave", { x: 42, y: 54, palette: PAL.cyber, radius: 28, seed: 82 });
        });
        fireStep(1, 0.52, () => {
          this._spawnStageFx(p, "impacts/crit-hit", { x: 134, y: 52, palette: PAL.gold, seed: 83 });
        });
        fireStep(2, 1.15, () => {
          this._spawnStageFx(p, "impacts/crit-hit", { x: 134, y: 52, palette: PAL.cyber, seed: 87 });
          this._spawnStageFx(p, "pixtel/rainbow-burst", { x: 134, y: 52, seed: 89 });
        });
        fireStep(3, 1.75, () => {
          this._spawnStageFx(p, "impacts/crit-hit", { x: 134, y: 50, palette: PAL.gold, seed: 91 });
        });
      } else {
        fireStep(0, 0.0, () => {
          this._spawnStageFx(p, "pixtel/overdrive-aura", { x: 42, y: 60, seed: 71 });
          this._spawnStageFx(p, "lightning/zap-hit", { x: 134, y: 52, seed: 73 });
        });
        fireStep(1, 0.65, () => {
          this._spawnStageFx(p, "lightning/zap-hit", { x: 134, y: 52, seed: 79 });
          this._spawnStageFx(p, "pixtel/rainbow-burst", { x: 134, y: 52, seed: 83 });
        });
        fireStep(2, 1.35, () => {
          this._spawnStageFx(p, "lightning/zap-hit", { x: 134, y: 52, seed: 89 });
        });
        fireStep(3, 1.9, () => {
          this._spawnStageFx(p, "pixtel/rainbow-burst", { x: 134, y: 52, seed: 97 });
        });
      }

      let write = 0;
      for (let i = 0; i < p.fxList.length; i++) {
        const fx = p.fxList[i];
        fx.update(dt);
        if (!fx.done()) p.fxList[write++] = fx;
      }
      p.fxList.length = write;

      const ctx = p.fxCtx;
      const w = p.fxCanvas.width;
      const h = p.fxCanvas.height;
      const fxBg = this._ensureCardFxStageBg(w, h);
      if (fxBg) {
        ctx.drawImage(fxBg, 0, 0);
      } else {
        ctx.fillStyle = "#0e0c1a";
        ctx.fillRect(0, 0, w, h);
      }

      this._blitPreviewLayer(p, "back");

      const equip = getClassShowcaseEquipment(p.classId);
      if (p.classId === "prism_knight") {
        ctx.fillStyle = "rgba(75, 232, 255, 0.25)";
        ctx.fillRect(54, 62, 60, 5);
        ctx.fillStyle = "rgba(0,0,0,0.48)";
        ctx.fillRect(74, 64, 20, 4);
        const isWindup = ct < 0.35;
        drawPixelfxHero(ctx, {
          classId: "prism_knight",
          equipment: equip,
          x: 84,
          y: 66,
          rigScale: 0.9,
          drawScale: 1,
          walkFrame,
          facing: 1,
          animState: "attack",
          attackKind: isWindup ? "cast_ult" : "storm",
          attackProgress: isWindup ? ct / 0.35 : ((ct - 0.35) * 2.4) % 1,
          time: this.animT,
          buffActive: true,
        });
      } else if (p.classId === "chroma_mage") {
        ctx.fillStyle = "rgba(255, 102, 216, 0.22)";
        ctx.fillRect(92, 61, 56, 6);
        const lev = Math.round(Math.sin(this.animT * 6) * 2) - 2;
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(34, 64, 16, 4);
        const castKind: HeroAttackKind = ct < 0.45 ? "cast_ult" : "orb_levitate";
        drawPixelfxHero(ctx, {
          classId: "chroma_mage",
          equipment: equip,
          x: 42,
          y: 66 + lev,
          rigScale: 0.9,
          drawScale: 1,
          walkFrame,
          facing: 1,
          animState: "attack",
          attackKind: castKind,
          attackProgress: (ct * 1.15) % 1,
          time: this.animT,
          buffActive: true,
        });
      } else if (p.classId === "bit_rogue") {
        const hitPulse = ct > 0.38 && ct < 2.15;
        this._drawCrystalTarget(ctx, 84, 58, this.animT, hitPulse);

        const splitU = Math.min(1, ct / 0.36);
        const swapped = ct >= 0.94 && ct < 1.44;
        const lunge = ct < 0.38 ? 0 : Math.sin(((ct - 0.38) * 3.8) * Math.PI) * 12;
        const leftX = Math.round(84 - 30 * splitU + Math.max(0, lunge));
        const rightX = Math.round(84 + 30 * splitU - Math.max(0, lunge));
        const heroX = swapped ? rightX : leftX;
        const cloneX = swapped ? leftX : rightX;
        const heroFacing: 1 | -1 = swapped ? -1 : 1;
        const cloneFacing: 1 | -1 = swapped ? 1 : -1;

        const atkKind: HeroAttackKind =
          ct < 0.36 ? "cast_ult" : ct < 0.94 ? "dual_cross_slash" : ct < 1.44 ? "flurry_2" : "spin";
        const atkProg = (ct * 2.5) % 1;

        if (ct >= 0.22) {
          ctx.save();
          ctx.strokeStyle = "#2ef2ff";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(heroX, 50);
          ctx.lineTo(cloneX, 50);
          ctx.stroke();
          ctx.strokeStyle = "#ff2e63";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(heroX, 46);
          ctx.lineTo(84, 38);
          ctx.lineTo(cloneX, 46);
          ctx.stroke();
          for (let s = 0; s < 5; s++) {
            const sy = 36 + s * 6;
            const sx = 22 + ((Math.floor(this.animT * 190) + s * 29) % 116);
            ctx.fillStyle = s % 2 === 0 ? "rgba(46, 242, 255, 0.55)" : "rgba(255, 46, 99, 0.55)";
            ctx.fillRect(sx, sy, 14, 1);
          }
          ctx.restore();
        }

        if (ct >= 0.42 && ct < 1.98) {
          ctx.save();
          ctx.globalAlpha = 0.42;
          drawPixelfxHero(ctx, {
            classId: "bit_rogue",
            equipment: equip,
            x: 84 + Math.round(Math.sin(this.animT * 18) * 6),
            y: 44 + Math.round(Math.cos(this.animT * 14) * 2),
            rigScale: 0.78,
            drawScale: 1,
            walkFrame,
            facing: heroFacing,
            animState: "attack",
            attackKind: "dual_cross_slash",
            attackProgress: (atkProg + 0.5) % 1,
            time: this.animT,
            aegisActive: true,
          });
          ctx.restore();
        }

        if (ct >= 0.42) {
          ctx.save();
          ctx.globalAlpha = 0.3;
          drawPixelfxHero(ctx, {
            classId: "bit_rogue",
            equipment: equip,
            x: heroX - heroFacing * 12,
            y: 66,
            rigScale: 0.88,
            drawScale: 1,
            walkFrame,
            facing: heroFacing,
            animState: "attack",
            attackKind: atkKind,
            attackProgress: Math.max(0, atkProg - 0.18),
            time: this.animT,
          });
          ctx.restore();
        }

        if (ct >= 0.14) {
          ctx.save();
          ctx.fillStyle = "rgba(46, 242, 255, 0.42)";
          ctx.fillRect(cloneX - 11, 63, 22, 4);
          ctx.fillStyle = "rgba(255, 46, 99, 0.35)";
          ctx.fillRect(cloneX - 8, 65, 16, 2);
          ctx.globalAlpha = 0.76;
          drawPixelfxHero(ctx, {
            classId: "bit_rogue",
            equipment: equip,
            x: cloneX,
            y: 66 + Math.round(Math.sin(this.animT * 16) * 1.5),
            rigScale: 0.9,
            drawScale: 1,
            walkFrame,
            facing: cloneFacing,
            animState: "attack",
            attackKind: atkKind,
            attackProgress: atkProg,
            time: this.animT,
            aegisActive: true,
          });
          ctx.restore();
        }

        ctx.fillStyle = "rgba(0,0,0,0.48)";
        ctx.fillRect(heroX - 9, 64, 18, 4);
        drawPixelfxHero(ctx, {
          classId: "bit_rogue",
          equipment: equip,
          x: heroX,
          y: 66,
          rigScale: 0.9,
          drawScale: 1,
          walkFrame,
          facing: heroFacing,
          animState: "attack",
          attackKind: atkKind,
          attackProgress: atkProg,
          time: this.animT,
          buffActive: true,
        });

        if (hitPulse && Math.sin(this.animT * 22) > 0) {
          ctx.fillStyle = "#ffe066";
          ctx.fillRect(79, 26, 10, 2);
          ctx.fillRect(83, 22, 2, 10);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(83, 26, 2, 2);
        }
      } else if (p.classId === "chroma_ranger") {
        const firing = Math.sin(this.animT * 9) > 0.1;
        this._drawCrystalTarget(ctx, 134, 54, this.animT, firing);
        ctx.fillStyle = "rgba(0,0,0,0.48)";
        ctx.fillRect(34, 64, 18, 4);
        const atkKind: HeroAttackKind = ct < 0.35 ? "ranger_chromatic_hunt" : "bow_recurve_volley";
        drawPixelfxHero(ctx, {
          classId: "chroma_ranger",
          equipment: equip,
          x: 42,
          y: 66,
          rigScale: 0.9,
          drawScale: 1,
          walkFrame,
          facing: 1,
          animState: "attack",
          attackKind: atkKind,
          attackProgress: (ct * 1.4) % 1,
          time: this.animT,
          buffActive: true,
        });
        const arrowProg = (this.animT * 2.6) % 1;
        const ax = Math.round(54 + arrowProg * 76);
        const ay = 46;
        ctx.fillStyle = "#100c18";
        ctx.fillRect(ax - 5, ay - 1, 10, 3);
        ctx.fillStyle = "#38e89e";
        ctx.fillRect(ax - 4, ay, 7, 1);
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(ax + 2, ay - 1, 2, 3);
      } else {
        const firing = Math.sin(this.animT * 10) > -0.15;
        this._drawCrystalTarget(ctx, 134, 54, this.animT, firing);

        ctx.fillStyle = "rgba(0,0,0,0.48)";
        ctx.fillRect(34, 64, 18, 4);
        const atkKind: HeroAttackKind = ct < 0.4 ? "cast_ult" : "recoil_barrage";
        drawPixelfxHero(ctx, {
          classId: "pixel_tinker",
          equipment: equip,
          x: 42,
          y: 66,
          rigScale: 0.9,
          drawScale: 1,
          walkFrame,
          facing: 1,
          animState: "attack",
          attackKind: atkKind,
          attackProgress: (ct * 1.35) % 1,
          time: this.animT,
          buffActive: true,
        });

        const droneX = Math.round(68 + Math.cos(this.animT * 4.8) * 14);
        const droneY = Math.round(30 + Math.sin(this.animT * 4.8) * 6);
        if (firing) {
          ctx.save();
          ctx.strokeStyle = "#44ee88";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(droneX + 4, droneY);
          ctx.lineTo(134, 52);
          ctx.stroke();
          ctx.strokeStyle = "#ffe066";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(droneX + 4, droneY);
          ctx.lineTo(134, 52);
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = "rgba(68, 238, 136, 0.35)";
        ctx.fillRect(droneX - 8, droneY - 8, 16, 16);
        if (sprites.summons?.drone?.right) {
          ctx.drawImage(sprites.summons.drone.right, droneX - 7, droneY - 7);
        }
      }

      this._blitPreviewLayer(p, "front");
    }
  }

  private _drawLogo() {
    renderPixtelLogo(this.logoBuffer, this.logoBufferCtx, this.logoCanvas, this.logoCtx, this.animT);
  }
}
