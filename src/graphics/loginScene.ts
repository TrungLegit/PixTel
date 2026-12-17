import type { ClassId } from "../data/types";
import { isCanvasDrawable, releaseCanvas } from "../vfx/graphicsSafety";
import { rasterText, textWidth } from "../vfx/pixelfx/core/font.js";
import { drawPixelfxHero, getOrBakePixelfxHero } from "./pixelfxHeroModels";
import {
  BAYER_4X4,
  ELEMENT_PILLAR_COLORS,
  ONBOARDING_PALETTE,
  drawBayerDitherBand,
} from "../ui/theme/palette";

const ACTIVE_LOGIN_SCENES = new Set<LoginSceneRenderer>();

/** Releases large 960x540 & offscreen pre-game baked canvases across all active LoginSceneRenderer instances. */
export function releaseLoginSceneOffscreenCaches(): void {
  for (const scene of ACTIVE_LOGIN_SCENES) {
    scene.releaseOffscreenCaches();
  }
}

export interface SceneParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  phase: number;
}

export interface FpsMonitorState {
  lowFpsSeconds: number;
  maxCap: number;
  activeCap: number;
}

export type LoginIntroBeat = 0 | 1 | 2 | 3 | 4;

export const INTRO_TOTAL_DURATION = 7.4;

export const INTRO_CAPTIONS: Record<Exclude<LoginIntroBeat, 0>, string> = {
  1: "✦ PIXTEL STUDIO · BIÊN NIÊN SỬ AETHEL-16",
  2: "✦ NĂM ANH HÙNG · CHÍN TRỤ SẮC MÀU THỨC TỈNH",
  3: "⚡ ĐỐI ĐẦU THE ERASER — KHÔI PHỤC SẮC MÀU!",
  4: "✦ CHÀO MỪNG ĐẾN VỚI THẾ GIỚI PIXTEL",
};

const INTRO_HERO_ROSTER: ReadonlyArray<{ classId: ClassId; gender: "male" | "female"; trail: string }> = [
  { classId: "prism_knight", gender: "male", trail: ONBOARDING_PALETTE.goldRivets },
  { classId: "chroma_mage", gender: "female", trail: ONBOARDING_PALETTE.chromaPink },
  { classId: "bit_rogue", gender: "male", trail: ONBOARDING_PALETTE.iceCyan },
  { classId: "chroma_ranger", gender: "female", trail: ONBOARDING_PALETTE.natureGreen },
  { classId: "pixel_tinker", gender: "male", trail: ONBOARDING_PALETTE.quakeAmber },
];

/**
 * Pure beat resolver for the 16-bit GBA Pokémon-inspired PIXTEL opening sequence:
 * - Beat 1 (0.00s..1.90s): Starfield + shooting 9-element prism comet + Studio/Chronicles emblem
 * - Beat 2 (1.90s..4.60s): High-speed parallax Origin Meadow flyover with 5 sprinting Hero Classes
 * - Beat 3 (4.60s..6.55s): Colorless Ruins lightning, rising THE ERASER & Prismatic Slash clash + flash
 * - Beat 4 (6.55s..7.40s): Bayer prism flash dissolve + letterbox retraction into Dusk Title Panorama
 * - 0 (>= 7.40s): Interactive Title Screen loop
 */
export function resolveIntroBeat(introElapsedSec: number): LoginIntroBeat {
  if (!Number.isFinite(introElapsedSec) || introElapsedSec < 0 || introElapsedSec >= INTRO_TOTAL_DURATION) {
    return 0;
  }
  if (introElapsedSec < 1.9) return 1;
  if (introElapsedSec < 4.6) return 2;
  if (introElapsedSec < 6.55) return 3;
  return 4;
}

/**
 * Computes auto-scaled particle ceiling: drops by 35% (down to min 24) if FPS remains < 50
 * continuously for >= 2.0 seconds, preventing GC/fill-rate stutter on low-end mobile devices.
 */
export function computeReducedParticleCap(
  state: FpsMonitorState,
  avgFrameFps: number,
  sampleDurationSec: number
): FpsMonitorState {
  if (avgFrameFps > 0 && avgFrameFps < 50) {
    const lowSec = state.lowFpsSeconds + sampleDurationSec;
    if (lowSec >= 2.0) {
      const reduced = Math.max(24, Math.floor(state.activeCap * 0.65));
      return { lowFpsSeconds: 0, maxCap: state.maxCap, activeCap: reduced };
    }
    return { ...state, lowFpsSeconds: lowSec };
  }
  return { ...state, lowFpsSeconds: 0 };
}

function isMobileClient(): boolean {
  if (typeof navigator === "undefined" || typeof window === "undefined") return false;
  const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  return coarse || Math.min(window.innerWidth || 1280, window.innerHeight || 720) < 600;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export class LoginSceneRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly w = 480;
  private readonly h = 270;
  /** 2x crisp backing scale (960x540 native pixel buffer) for ultra-sharp HD rendering & silk-smooth 60fps scroll. */
  private readonly renderScale = 2;

  // Pre-baked offscreen layers (baked ONCE — zero per-frame Bayer pixel loops!)
  private readonly skyBake: HTMLCanvasElement;
  private readonly horizonBake: HTMLCanvasElement;
  private readonly townBake: HTMLCanvasElement;
  private readonly introBeat1SkyBake: HTMLCanvasElement;
  private readonly introBeat2SkyBake: HTMLCanvasElement;
  private readonly introBeat2GroundBake: HTMLCanvasElement;
  private readonly introBeat3SkyBake: HTMLCanvasElement;
  private readonly bayerPatternCache = new Map<string, CanvasPattern | null>();

  private readonly particles: SceneParticle[] = [];
  private fpsState: FpsMonitorState;
  private fpsAccumTime = 0;
  private fpsAccumFrames = 0;

  private pointerOffsetX = 0;
  private pointerOffsetY = 0;
  private targetOffsetX = 0;
  private targetOffsetY = 0;
  private animT = 0;
  private introT = INTRO_TOTAL_DURATION;
  private introActive = false;
  private lastReportedBeat: LoginIntroBeat = 0;
  private skipFlashT = 0;
  private rafId = 0;
  private lastNow = 0;
  private running = false;
  private cachesReleased = false;

  onIntroBeatChange?: (beat: LoginIntroBeat) => void;

  private boundMouseMove: ((e: MouseEvent) => void) | null = null;
  private boundOrientation: ((e: DeviceOrientationEvent) => void) | null = null;
  private boundVisibility: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.width = this.w * this.renderScale;
    this.canvas.height = this.h * this.renderScale;
    this.ctx = canvas.getContext("2d")!;
    if (this.ctx) this.ctx.imageSmoothingEnabled = false;

    const initialCap = isMobileClient() ? 56 : 128;
    this.fpsState = { lowFpsSeconds: 0, maxCap: initialCap, activeCap: initialCap };
    this.initParticlePool(initialCap);

    this.skyBake = this.createLayerCanvas(this.w, this.h);
    this.horizonBake = this.createLayerCanvas(this.w + 24, this.h);
    this.townBake = this.createLayerCanvas(this.w + 36, this.h);
    this.introBeat1SkyBake = this.createLayerCanvas(this.w, this.h);
    this.introBeat2SkyBake = this.createLayerCanvas(this.w, this.h);
    this.introBeat2GroundBake = this.createLayerCanvas(this.w, 86);
    this.introBeat3SkyBake = this.createLayerCanvas(this.w, this.h);

    this.bakeStaticSky();
    this.bakeHorizonRuinsAndPillars();
    this.bakeMidgroundTown();
    this.bakeIntroLayers();
    this.prewarmIntroHeroes();
    ACTIVE_LOGIN_SCENES.add(this);
  }

  private ensureOffscreenCaches(): void {
    const targetW = this.w * this.renderScale;
    const targetH = this.h * this.renderScale;
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      if (this.ctx) this.ctx.imageSmoothingEnabled = false;
    }
    if (
      !this.cachesReleased &&
      isCanvasDrawable(this.skyBake) &&
      isCanvasDrawable(this.horizonBake) &&
      isCanvasDrawable(this.townBake) &&
      isCanvasDrawable(this.introBeat1SkyBake) &&
      isCanvasDrawable(this.introBeat2SkyBake) &&
      isCanvasDrawable(this.introBeat2GroundBake) &&
      isCanvasDrawable(this.introBeat3SkyBake)
    ) {
      return;
    }
    this.skyBake.width = this.w;
    this.skyBake.height = this.h;
    this.horizonBake.width = this.w + 24;
    this.horizonBake.height = this.h;
    this.townBake.width = this.w + 36;
    this.townBake.height = this.h;
    this.introBeat1SkyBake.width = this.w;
    this.introBeat1SkyBake.height = this.h;
    this.introBeat2SkyBake.width = this.w;
    this.introBeat2SkyBake.height = this.h;
    this.introBeat2GroundBake.width = this.w;
    this.introBeat2GroundBake.height = 86;
    this.introBeat3SkyBake.width = this.w;
    this.introBeat3SkyBake.height = this.h;

    this.bakeStaticSky();
    this.bakeHorizonRuinsAndPillars();
    this.bakeMidgroundTown();
    this.bakeIntroLayers();
    this.cachesReleased = false;
  }

  /** Releases all pre-game 960x540 & baked offscreen canvases to reclaim mobile VRAM (rebuilt lazily on render). */
  releaseOffscreenCaches(): void {
    releaseCanvas(this.skyBake);
    releaseCanvas(this.horizonBake);
    releaseCanvas(this.townBake);
    releaseCanvas(this.introBeat1SkyBake);
    releaseCanvas(this.introBeat2SkyBake);
    releaseCanvas(this.introBeat2GroundBake);
    releaseCanvas(this.introBeat3SkyBake);
    releaseCanvas(this.canvas);
    this.bayerPatternCache.clear();
    this.cachesReleased = true;
  }

  /** Stops the scene loop, unbinds inputs, and releases all offscreen VRAM caches. */
  dispose(): void {
    this.stop();
    this.releaseOffscreenCaches();
    ACTIVE_LOGIN_SCENES.delete(this);
  }

  /** Renders a single frame (lazily rebuilding offscreen caches if previously released). */
  render(dt = 0): void {
    this.renderFrame(dt);
  }

  private bakeIntroLayers(): void {
    // Beat 1 deep cosmos Bayer sky
    const c1 = this.introBeat1SkyBake.getContext("2d");
    if (c1) {
      c1.imageSmoothingEnabled = false;
      c1.fillStyle = ONBOARDING_PALETTE.voidNight;
      c1.fillRect(0, 0, this.w, this.h);
      drawBayerDitherBand(c1, 0, 26, this.w, 86, ONBOARDING_PALETTE.voidNight, ONBOARDING_PALETTE.skyDusk1, 1);
      drawBayerDitherBand(c1, 0, 112, this.w, 130, ONBOARDING_PALETTE.skyDusk1, ONBOARDING_PALETTE.voidNight, 1);
    }

    // Beat 2 sunrise-to-meadow Bayer sky
    const c2 = this.introBeat2SkyBake.getContext("2d");
    if (c2) {
      c2.imageSmoothingEnabled = false;
      c2.fillStyle = ONBOARDING_PALETTE.skyDusk2;
      c2.fillRect(0, 0, this.w, this.h);
      drawBayerDitherBand(c2, 0, 26, this.w, 42, ONBOARDING_PALETTE.skyDusk2, ONBOARDING_PALETTE.skyDusk4, 1);
      drawBayerDitherBand(c2, 0, 68, this.w, 44, ONBOARDING_PALETTE.skyDusk4, ONBOARDING_PALETTE.skyHorizon, 1);
      drawBayerDitherBand(c2, 0, 112, this.w, 50, ONBOARDING_PALETTE.skyHorizon, ONBOARDING_PALETTE.skyGlow, 1);
    }

    // Beat 2 meadow ground band
    const c2g = this.introBeat2GroundBake.getContext("2d");
    if (c2g) {
      c2g.imageSmoothingEnabled = false;
      c2g.fillStyle = ONBOARDING_PALETTE.restoredGrassDark;
      c2g.fillRect(0, 0, this.w, 86);
      drawBayerDitherBand(
        c2g,
        0,
        0,
        this.w,
        24,
        ONBOARDING_PALETTE.restoredGrassBright,
        ONBOARDING_PALETTE.restoredGrassDark,
        1
      );
      c2g.fillStyle = ONBOARDING_PALETTE.inkBlack;
      c2g.fillRect(0, 0, this.w, 2);
      c2g.fillRect(0, 36, this.w, 50);
      c2g.fillStyle = ONBOARDING_PALETTE.panelDark;
      c2g.fillRect(0, 38, this.w, 48);
    }

    // Beat 3 stormy Void-Crimson sky over Colorless Ruins
    const c3 = this.introBeat3SkyBake.getContext("2d");
    if (c3) {
      c3.imageSmoothingEnabled = false;
      c3.fillStyle = ONBOARDING_PALETTE.voidNight;
      c3.fillRect(0, 0, this.w, this.h);
      drawBayerDitherBand(c3, 0, 24, this.w, 64, ONBOARDING_PALETTE.voidNight, ONBOARDING_PALETTE.skyDusk3, 1);
      drawBayerDitherBand(c3, 0, 88, this.w, 72, ONBOARDING_PALETTE.skyDusk3, ONBOARDING_PALETTE.bleachDark, 1);
    }
  }

  private prewarmIntroHeroes(): void {
    if (typeof document === "undefined") return;
    try {
      for (const h of INTRO_HERO_ROSTER) {
        getOrBakePixelfxHero(h.classId, {}, "run", 0, 1, "right", 0.78, { gender: h.gender });
      }
      getOrBakePixelfxHero("prism_knight", {}, "dash", 1, 1, "right", 0.92, { gender: "male" });
      getOrBakePixelfxHero("prism_knight", {}, "attack", 1, 1, "right", 0.92, { gender: "male", attackKind: "cleave" });
    } catch {
      // Headless/DOM mock safe
    }
  }

  playIntro(): void {
    if (prefersReducedMotion()) {
      this.skipIntro(false);
      return;
    }
    this.introT = 0;
    this.introActive = true;
    this.skipFlashT = 0;
    this.emitBeatIfChanged(1);
    if (this.running) {
      this.renderFrame(0);
    }
  }

  skipIntro(withFlash = true): void {
    const wasActive = this.introActive;
    this.introActive = false;
    this.introT = INTRO_TOTAL_DURATION;
    if (wasActive && withFlash && !prefersReducedMotion()) {
      this.skipFlashT = 0.24;
    }
    this.emitBeatIfChanged(0);
    if (this.running) {
      this.renderFrame(0);
    }
  }

  isIntroPlaying(): boolean {
    return this.introActive && this.introT < INTRO_TOTAL_DURATION;
  }

  getIntroBeat(): LoginIntroBeat {
    return this.introActive ? resolveIntroBeat(this.introT) : 0;
  }

  private emitBeatIfChanged(beat: LoginIntroBeat): void {
    if (this.lastReportedBeat === beat) return;
    this.lastReportedBeat = beat;
    this.onIntroBeatChange?.(beat);
  }

  private createLayerCanvas(w: number, h: number): HTMLCanvasElement {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const cctx = cv.getContext("2d");
    if (cctx) cctx.imageSmoothingEnabled = false;
    return cv;
  }

  private initParticlePool(cap: number): void {
    this.particles.length = 0;
    for (let i = 0; i < cap; i++) {
      this.particles.push({
        x: ((i * 79 + 13) % this.w),
        y: ((i * 53 + 29) % this.h),
        vx: -4 - (i % 5) * 2.2,
        vy: -5 - (i % 7) * 1.4,
        size: i % 5 === 0 ? 2 : 1,
        color: ELEMENT_PILLAR_COLORS[i % ELEMENT_PILLAR_COLORS.length],
        alpha: 0.45 + ((i * 19) % 50) / 100,
        phase: (i * 0.71) % (Math.PI * 2),
      });
    }
  }

  private bakeStaticSky(): void {
    const ctx = this.skyBake.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    // Dusk ordered Bayer 4x4 gradient bands across upper sky (y: 0 -> 168)
    drawBayerDitherBand(ctx, 0, 0, this.w, 44, ONBOARDING_PALETTE.skyDusk1, ONBOARDING_PALETTE.skyDusk2, 1);
    drawBayerDitherBand(ctx, 0, 44, this.w, 40, ONBOARDING_PALETTE.skyDusk2, ONBOARDING_PALETTE.skyDusk3, 1);
    drawBayerDitherBand(ctx, 0, 84, this.w, 38, ONBOARDING_PALETTE.skyDusk3, ONBOARDING_PALETTE.skyDusk4, 1);
    drawBayerDitherBand(ctx, 0, 122, this.w, 30, ONBOARDING_PALETTE.skyDusk4, ONBOARDING_PALETTE.skyDusk5, 1);
    drawBayerDitherBand(ctx, 0, 152, this.w, 26, ONBOARDING_PALETTE.skyDusk5, ONBOARDING_PALETTE.skyHorizon, 1);

    // Subtle twilight stars on upper band
    for (let i = 0; i < 42; i++) {
      const sx = (i * 97 + 17) % this.w;
      const sy = (i * 37 + 5) % 92;
      ctx.fillStyle = i % 3 === 0 ? ONBOARDING_PALETTE.prismWhite : ONBOARDING_PALETTE.textMuted;
      ctx.fillRect(sx, sy, 1, 1);
    }
  }

  private bakeHorizonRuinsAndPillars(): void {
    const ctx = this.horizonBake.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const hw = this.horizonBake.width;

    // Distant mountain range silhouette
    for (let x = 0; x < hw; x += 2) {
      const ridgeH = Math.round(
        28 + Math.sin(x * 0.022) * 14 + Math.cos(x * 0.055 + 0.8) * 7
      );
      ctx.fillStyle = ONBOARDING_PALETTE.skyDusk2;
      ctx.fillRect(x, 166 - ridgeH, 2, ridgeH + 22);
    }

    // Colorless Ruins spires on horizon right
    const spires = [
      { x: 328, w: 12, h: 42 },
      { x: 346, w: 16, h: 58 },
      { x: 368, w: 10, h: 36 },
      { x: 392, w: 14, h: 50 },
    ];
    for (const sp of spires) {
      ctx.fillStyle = ONBOARDING_PALETTE.bleachDark;
      ctx.fillRect(sp.x, 168 - sp.h, sp.w, sp.h + 10);
      ctx.fillStyle = ONBOARDING_PALETTE.bleachMid;
      ctx.fillRect(sp.x, 168 - sp.h, sp.w, 2);
    }

    // Misty silhouette of THE ERASER towering behind the Colorless Ruins
    const ex = 356;
    const ey = 104;
    ctx.fillStyle = "rgba(11, 9, 23, 0.55)";
    ctx.fillRect(ex - 16, ey - 10, 32, 54);
    ctx.fillRect(ex - 26, ey + 2, 10, 32);
    ctx.fillRect(ex + 16, ey + 2, 10, 32);
    // Crown horns
    ctx.fillRect(ex - 14, ey - 22, 6, 12);
    ctx.fillRect(ex + 8, ey - 22, 6, 12);
    ctx.fillRect(ex - 4, ey - 26, 8, 16);
    // Pale bleached Void eyes
    ctx.fillStyle = ONBOARDING_PALETTE.bleachPale;
    ctx.fillRect(ex - 7, ey - 2, 4, 2);
    ctx.fillRect(ex + 3, ey - 2, 4, 2);
  }

  private bakeMidgroundTown(): void {
    const ctx = this.townBake.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const tw = this.townBake.width;

    // Ground ridge base (mix of Bleached left/right and vivid Restored chroma strip near center-left)
    ctx.fillStyle = ONBOARDING_PALETTE.bleachDark;
    ctx.fillRect(0, 174, tw, this.h - 174);

    // Restored Chroma meadow strip (x: 110 .. 258)
    drawBayerDitherBand(
      ctx,
      110,
      174,
      148,
      18,
      ONBOARDING_PALETTE.restoredGrassBright,
      ONBOARDING_PALETTE.restoredGrassDark,
      1
    );

    // Houses & Origin Town Watchtower silhouette + pixel details
    const buildings: Array<{
      x: number;
      w: number;
      h: number;
      roofH: number;
      restored: boolean;
      tower?: boolean;
    }> = [
      { x: 24, w: 38, h: 28, roofH: 10, restored: false },
      { x: 70, w: 46, h: 32, roofH: 12, restored: false },
      { x: 126, w: 50, h: 36, roofH: 13, restored: true },
      { x: 184, w: 26, h: 66, roofH: 16, restored: true, tower: true },
      { x: 218, w: 42, h: 30, roofH: 11, restored: true },
      { x: 274, w: 44, h: 30, roofH: 11, restored: false },
    ];

    for (const b of buildings) {
      const baseY = 178;
      const wallCol = b.restored ? ONBOARDING_PALETTE.panelMid : ONBOARDING_PALETTE.bleachMid;
      const roofCol = b.restored ? ONBOARDING_PALETTE.skyHorizon : ONBOARDING_PALETTE.bleachLight;
      const winCol = b.restored ? ONBOARDING_PALETTE.goldRivets : ONBOARDING_PALETTE.bleachPale;

      // Crisp 1px ink outline
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(b.x - 1, baseY - b.h - 1, b.w + 2, b.h + 2);
      ctx.fillStyle = wallCol;
      ctx.fillRect(b.x, baseY - b.h, b.w, b.h);

      // Stepped pixel gable roof
      for (let ry = 0; ry < b.roofH; ry += 2) {
        const inset = Math.floor((ry / b.roofH) * (b.w * 0.42));
        ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
        ctx.fillRect(b.x - 3 + inset, baseY - b.h - ry - 2, b.w + 6 - inset * 2, 2);
        ctx.fillStyle = roofCol;
        ctx.fillRect(b.x - 2 + inset, baseY - b.h - ry - 1, b.w + 4 - inset * 2, 2);
      }

      // Windows
      const rows = b.tower ? 3 : 1;
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
        ctx.fillRect(b.x + 7, baseY - b.h + 8 + r * 14, 6, 8);
        ctx.fillStyle = winCol;
        ctx.fillRect(b.x + 8, baseY - b.h + 9 + r * 14, 4, 6);
        if (b.w > 34) {
          ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
          ctx.fillRect(b.x + b.w - 14, baseY - b.h + 8 + r * 14, 6, 8);
          ctx.fillStyle = winCol;
          ctx.fillRect(b.x + b.w - 13, baseY - b.h + 9 + r * 14, 4, 6);
        }
      }
    }
  }

  start(): void {
    if (this.running) return;
    this.ensureOffscreenCaches();
    this.running = true;
    this.bindInputs();
    this.lastNow = performance.now();
    this.renderFrame(0);
    const loop = (now: number) => {
      if (!this.running) {
        this.rafId = 0;
        return;
      }
      const hidden = typeof document !== "undefined" && document.hidden;
      const rawDt = Math.max(0.001, (now - this.lastNow) / 1000);
      this.lastNow = now;
      if (!hidden) {
        const dt = Math.min(0.033, rawDt);
        this.monitorFps(rawDt);
        this.renderFrame(dt);
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.unbindInputs();
  }

  private bindInputs(): void {
    if (typeof window === "undefined") return;
    this.boundMouseMove = (e: MouseEvent) => {
      if (prefersReducedMotion()) return;
      const nx = Math.max(-1, Math.min(1, (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2));
      this.targetOffsetX = nx * 10;
      this.targetOffsetY = ny * 5;
    };
    this.boundOrientation = (e: DeviceOrientationEvent) => {
      if (prefersReducedMotion()) return;
      const gamma = typeof e.gamma === "number" ? e.gamma : 0;
      const beta = typeof e.beta === "number" ? e.beta - 35 : 0;
      this.targetOffsetX = Math.max(-10, Math.min(10, gamma * 0.25));
      this.targetOffsetY = Math.max(-5, Math.min(5, beta * 0.14));
    };
    this.boundVisibility = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        this.lastNow = performance.now();
      }
    };
    window.addEventListener("mousemove", this.boundMouseMove, { passive: true });
    window.addEventListener("deviceorientation", this.boundOrientation, { passive: true });
    document.addEventListener("visibilitychange", this.boundVisibility);
  }

  private unbindInputs(): void {
    if (typeof window === "undefined") return;
    if (this.boundMouseMove) {
      window.removeEventListener("mousemove", this.boundMouseMove);
      this.boundMouseMove = null;
    }
    if (this.boundOrientation) {
      window.removeEventListener("deviceorientation", this.boundOrientation);
      this.boundOrientation = null;
    }
    if (this.boundVisibility) {
      document.removeEventListener("visibilitychange", this.boundVisibility);
      this.boundVisibility = null;
    }
  }

  private monitorFps(rawDt: number): void {
    this.fpsAccumTime += rawDt;
    this.fpsAccumFrames += 1;
    if (this.fpsAccumTime >= 0.5) {
      const avgFps = this.fpsAccumFrames / this.fpsAccumTime;
      this.fpsState = computeReducedParticleCap(this.fpsState, avgFps, this.fpsAccumTime);
      this.fpsAccumTime = 0;
      this.fpsAccumFrames = 0;
    }
  }

  private renderFrame(dt: number): void {
    this.ensureOffscreenCaches();
    const ctx = this.ctx;
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    if (!reduced) {
      this.animT += dt;
      this.pointerOffsetX += (this.targetOffsetX - this.pointerOffsetX) * Math.min(1, dt * 6);
      this.pointerOffsetY += (this.targetOffsetY - this.pointerOffsetY) * Math.min(1, dt * 6);
      if (this.skipFlashT > 0) {
        this.skipFlashT = Math.max(0, this.skipFlashT - dt);
      }
    } else {
      this.pointerOffsetX = 0;
      this.pointerOffsetY = 0;
      this.skipFlashT = 0;
      if (this.introActive) {
        this.introActive = false;
        this.introT = INTRO_TOTAL_DURATION;
        this.emitBeatIfChanged(0);
      }
    }

    ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    ctx.imageSmoothingEnabled = false;

    if (this.introActive && !reduced) {
      this.introT += dt;
      const beat = resolveIntroBeat(this.introT);
      if (beat === 0) {
        this.introActive = false;
        this.emitBeatIfChanged(0);
      } else {
        this.emitBeatIfChanged(beat);
        if (beat === 1) {
          this.renderIntroBeat1(ctx, this.introT);
          return;
        }
        if (beat === 2) {
          this.renderIntroBeat2(ctx, this.introT - 1.9);
          return;
        }
        if (beat === 3) {
          this.renderIntroBeat3(ctx, this.introT - 4.6);
          return;
        }
        // Beat 4 (6.55s..7.40s): Render Dusk Panorama + retracting letterbox + Bayer prism flash dissolve
        this.renderDuskPanorama(ctx, dt, false);
        const u4 = Math.min(1, Math.max(0, (this.introT - 6.55) / (INTRO_TOTAL_DURATION - 6.55)));
        const barH = Math.round(28 * (1 - u4));
        if (barH > 0) {
          this.drawCinemaLetterbox(ctx, barH);
        }
        const flashK = Math.max(0, 1 - u4 * 1.45);
        if (flashK > 0.02) {
          this.drawBayerFlashWipe(ctx, flashK, ONBOARDING_PALETTE.prismWhite);
        }
        return;
      }
    }

    this.renderDuskPanorama(ctx, dt, reduced);
    if (this.skipFlashT > 0) {
      this.drawBayerFlashWipe(ctx, Math.min(1, this.skipFlashT / 0.24), ONBOARDING_PALETTE.prismWhite);
    }
  }

  private renderDuskPanorama(ctx: CanvasRenderingContext2D, dt: number, reduced: boolean): void {
    const ox = this.pointerOffsetX;
    const oy = this.pointerOffsetY;

    // LAYER 1: Dusk Bayer sky + 2 drifting pixel cloud strata (slowest parallax)
    ctx.drawImage(this.skyBake, 0, 0);
    this.drawPixelClouds(ctx, reduced ? 0 : this.animT, ox * 0.12);

    // LAYER 2: 9 Elemental Color Pillars + Colorless Ruins & THE ERASER silhouette
    const horizShiftX = Math.round(-12 + ox * 0.28);
    const horizShiftY = Math.round(oy * 0.25);
    ctx.drawImage(this.horizonBake, horizShiftX, horizShiftY);
    this.drawNineElementPillars(ctx, horizShiftX + 12, horizShiftY, reduced);

    // LAYER 3: Midground Origin Town (Bleached grey spreading vs Restored color strip)
    const townShiftX = Math.round(-16 + ox * 0.52);
    const townShiftY = Math.round(oy * 0.45);
    ctx.drawImage(this.townBake, townShiftX, townShiftY);

    // LAYER 4: Drifting translucent dusk mist bands (density increases with distance)
    this.drawMistLayers(ctx, reduced ? 0 : this.animT, ox * 0.65);

    // LAYER 5: Foreground boulder/rooftop + bare-handed Hero silhouette + wind scarf + particles + vignette
    const fgShiftX = Math.round(ox * 1.0);
    const fgShiftY = Math.round(oy * 0.9);
    this.drawForegroundHeroLedge(ctx, fgShiftX, fgShiftY, reduced);
    if (!reduced) {
      this.updateAndDrawParticles(ctx, dt, fgShiftX);
    } else {
      this.drawStaticReducedParticles(ctx);
    }
    this.drawPixelVignette(ctx);
  }

  /**
   * Beat 1 (0.00s..1.90s): GBA Boot Homage — Deep cosmos starfield, shooting 9-element prism comet,
   * diamond starburst & spinning Aethel-16 Prism Crest with crisp 16-bit Studio / Chronicles card.
   */
  private renderIntroBeat1(ctx: CanvasRenderingContext2D, t: number): void {
    // 1 single GPU blit instead of 50,000 per-frame Bayer fillRect calls!
    ctx.drawImage(this.introBeat1SkyBake, 0, 0);

    // Twinkling GBA cosmos stars
    for (let i = 0; i < 56; i++) {
      const sx = (i * 89 + 19) % this.w;
      const sy = 30 + ((i * 41 + 7) % (this.h - 60));
      const tw = Math.sin(t * 7.5 + i * 1.3);
      if (tw < -0.25) continue;
      ctx.fillStyle = tw > 0.65 ? ONBOARDING_PALETTE.prismWhite : ONBOARDING_PALETTE.borderLight;
      ctx.fillRect(sx, sy, tw > 0.8 ? 2 : 1, 1);
    }

    const cx = 240;
    const cy = 114;

    // 0.08s..0.72s: Shooting rainbow prism star streaking across the screen (Game Freak homage!)
    if (t < 0.78) {
      const u = Math.min(1, Math.max(0, (t - 0.06) / 0.66));
      const headX = Math.round(-24 + u * (cx + 24));
      const headY = Math.round(154 - u * 40 + Math.sin(u * Math.PI) * -10);
      for (let seg = 0; seg < 18; seg++) {
        const tx = headX - seg * 8;
        const ty = headY + Math.round(seg * 1.4);
        if (tx < -10 || tx > this.w + 10) continue;
        const col = ELEMENT_PILLAR_COLORS[seg % ELEMENT_PILLAR_COLORS.length];
        const h = Math.max(1, 5 - Math.floor(seg / 4));
        ctx.fillStyle = col;
        ctx.fillRect(tx, ty - (h >> 1), 7, h);
      }
      // Star head cross-flare
      ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
      ctx.fillRect(headX - 3, headY - 3, 7, 7);
      ctx.fillRect(headX - 8, headY - 1, 17, 2);
      ctx.fillRect(headX - 1, headY - 7, 2, 15);
    }

    // 0.68s..1.90s: Prism Crystal Crest & Studio Card materialize
    if (t >= 0.68) {
      const bt = t - 0.68;
      // Expanding pixel shockwave ring on impact
      if (bt < 0.52) {
        const r = Math.round(6 + (bt / 0.52) * 68);
        for (let a = 0; a < 24; a++) {
          const ang = (a / 24) * Math.PI * 2;
          const rx = Math.round(cx + Math.cos(ang) * r);
          const ry = Math.round(cy + Math.sin(ang) * (r * 0.55));
          ctx.fillStyle = ELEMENT_PILLAR_COLORS[a % ELEMENT_PILLAR_COLORS.length];
          ctx.fillRect(rx, ry, 2, 2);
        }
      }

      // Central 9-Element Prism Diamond Emblem
      const bob = Math.round(Math.sin(bt * 5) * 1.5);
      const dy = cy - 10 + bob;
      const diamondRows = [2, 6, 10, 14, 18, 22, 18, 14, 10, 6, 2];
      for (let r = 0; r < diamondRows.length; r++) {
        const rw = diamondRows[r];
        const ry = dy - 10 + r * 2;
        ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
        ctx.fillRect(cx - (rw >> 1) - 1, ry, rw + 2, 2);
        ctx.fillStyle =
          r < 3
            ? ONBOARDING_PALETTE.prismWhite
            : r < 6
              ? ONBOARDING_PALETTE.iceCyan
              : r < 8
                ? ONBOARDING_PALETTE.chromaPink
                : ONBOARDING_PALETTE.voidViolet;
        ctx.fillRect(cx - (rw >> 1), ry, rw, 2);
      }

      // Orbiting elemental motes
      for (let i = 0; i < 9; i++) {
        const ang = bt * 3.2 + (i * Math.PI * 2) / 9;
        const ox = Math.round(cx + Math.cos(ang) * 34);
        const oy = Math.round(dy + Math.sin(ang) * 12);
        ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
        ctx.fillRect(ox - 2, oy - 2, 5, 5);
        ctx.fillStyle = ELEMENT_PILLAR_COLORS[i];
        ctx.fillRect(ox - 1, oy - 1, 3, 3);
      }

      // Studio & Chronicle pixel text
      this.drawPixelTextCentered(ctx, "PIXTEL  16-BIT", cx, 144, "big", 2, ONBOARDING_PALETTE.goldRivets);
      this.drawPixelTextCentered(
        ctx,
        "AETHEL-16  CHRONICLES",
        cx,
        168,
        "mini",
        1,
        ONBOARDING_PALETTE.iceCyan
      );

      if (bt < 0.14) {
        this.drawBayerFlashWipe(ctx, 1 - bt / 0.14, ONBOARDING_PALETTE.prismWhite);
      }
    }

    if (t > 1.72) {
      this.drawBayerFlashWipe(ctx, (t - 1.72) / 0.18, ONBOARDING_PALETTE.goldRivets);
    }
    this.drawCinemaLetterbox(ctx, 28);
  }

  /**
   * Beat 2 (1.90s..4.60s): GBA World Panorama Flyover (Pokémon Ruby/Sapphire bike/flyover homage) —
   * High-speed multi-plane parallax across Restored Origin Meadow while all 5 PIXTEL Hero Classes sprint!
   */
  private renderIntroBeat2(ctx: CanvasRenderingContext2D, bt: number): void {
    // 1 single GPU blit for sunrise sky!
    ctx.drawImage(this.introBeat2SkyBake, 0, 0);

    // Rising Pixel Sun + lens rays
    const sunX = 366;
    const sunY = Math.round(108 - bt * 5);
    ctx.fillStyle = ONBOARDING_PALETTE.goldRivets;
    ctx.fillRect(sunX - 16, sunY - 12, 32, 24);
    ctx.fillRect(sunX - 12, sunY - 16, 24, 32);
    ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
    ctx.fillRect(sunX - 10, sunY - 8, 20, 16);

    // Fast scrolling clouds
    this.drawPixelClouds(ctx, bt * 9.5, 0);

    // Parallax mountain ridge (scrolls left at 42 px/s)
    const mScroll = bt * 42;
    ctx.fillStyle = ONBOARDING_PALETTE.skyDusk3;
    for (let x = 0; x < this.w; x += 2) {
      const wx = x + mScroll;
      const mh = Math.round(24 + Math.sin(wx * 0.025) * 13 + Math.cos(wx * 0.062) * 6);
      ctx.fillRect(x, 158 - mh, 2, mh + 12);
    }

    // 9 Awakened Elemental Pillars streaming past in midground (88 px/s)
    const pScroll = bt * 88;
    for (let i = 0; i < 9; i++) {
      const rawX = ((i * 64 - pScroll) % 576 + 576) % 576 - 48;
      const px = Math.round(rawX);
      const col = ELEMENT_PILLAR_COLORS[i];
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = col;
      ctx.fillRect(px - 2, 28, 5, 134);
      ctx.globalAlpha = 1;
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(px - 3, 142, 7, 20);
      ctx.fillStyle = col;
      ctx.fillRect(px - 1, 138, 3, 5);
    }

    // 1 single GPU blit for Restored Origin Meadow ground band!
    ctx.drawImage(this.introBeat2GroundBake, 0, 161);

    // Scrolling grass tufts, wildflowers & GBA speed lines
    const fgScroll = Math.floor(bt * 190);
    for (let i = 0; i < 28; i++) {
      const gx = ((i * 29 - fgScroll) % (this.w + 32) + (this.w + 32)) % (this.w + 32) - 16;
      const gy = 168 + (i % 4) * 7;
      ctx.fillStyle = i % 3 === 0 ? ONBOARDING_PALETTE.natureGreen : ONBOARDING_PALETTE.goldRivets;
      ctx.fillRect(gx, gy, i % 2 === 0 ? 4 : 2, 2);
    }
    ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
    for (let s = 0; s < 10; s++) {
      const lx = ((s * 67 - fgScroll * 1.4) % (this.w + 64) + (this.w + 64)) % (this.w + 64) - 32;
      const ly = 52 + (s % 5) * 26;
      ctx.fillRect(Math.round(lx), ly, 16 + (s % 3) * 8, 1);
    }

    // All 5 Hero Classes charging forward in formation across the meadow!
    const walkFrame = Math.floor(bt * 11) % 4;
    for (let idx = 0; idx < INTRO_HERO_ROSTER.length; idx++) {
      const hSpec = INTRO_HERO_ROSTER[idx];
      const enterDelay = idx * 0.22;
      const progress = Math.min(1, Math.max(0, (bt - enterDelay) / 0.85));
      const easeOut = 1 - (1 - progress) * (1 - progress);
      const targetX = 336 - idx * 54;
      const hx = Math.round(-44 + easeOut * (targetX + 44) + Math.sin(bt * 4 + idx) * 3);
      const hy = 190 + (idx % 2 === 0 ? 4 : -4);

      // Elemental sprint aura trail
      ctx.fillStyle = hSpec.trail;
      for (let tr = 1; tr <= 4; tr++) {
        ctx.fillRect(hx - 10 - tr * 6, hy - 14 + ((tr + idx) % 3) * 4, 4, 2);
      }

      drawPixelfxHero(ctx, {
        classId: hSpec.classId,
        gender: hSpec.gender,
        equipment: {},
        x: hx,
        y: hy,
        rigScale: 0.78,
        drawScale: 1,
        walkFrame: (walkFrame + idx) % 4,
        facing: 1,
        animState: "run",
        time: this.animT + idx * 0.4,
      });
    }

    if (bt < 0.16) {
      this.drawBayerFlashWipe(ctx, 1 - bt / 0.16, ONBOARDING_PALETTE.goldRivets);
    } else if (bt > 2.52) {
      this.drawBayerFlashWipe(ctx, (bt - 2.52) / 0.18, ONBOARDING_PALETTE.voidViolet);
    }
    this.drawCinemaLetterbox(ctx, 26);
  }

  /**
   * Beat 3 (4.60s..6.55s): Dramatic Boss Clash (Groudon/Kyogre & Charizard GBA clash homage) —
   * Colorless Ruins storm, colossal THE ERASER awakening, Hero leaping with a 9-Element Prismatic Slash -> Flash!
   */
  private renderIntroBeat3(ctx: CanvasRenderingContext2D, bt: number): void {
    const shakeX = bt > 0.95 && bt < 1.85 ? Math.round(Math.sin(bt * 58) * 3) : 0;
    const shakeY = bt > 0.95 && bt < 1.85 ? Math.round(Math.cos(bt * 47) * 2) : 0;

    // 1 single GPU blit for stormy Void-Crimson sky!
    ctx.drawImage(this.introBeat3SkyBake, 0, 0);

    // Jagged pixel lightning bolt flashes
    if ((bt > 0.18 && bt < 0.34) || (bt > 0.88 && bt < 1.06)) {
      let lx = 310 + shakeX;
      let ly = 26;
      ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
      for (let seg = 0; seg < 9; seg++) {
        const nx = lx + (seg % 2 === 0 ? -9 : 11);
        const ny = ly + 14;
        ctx.fillRect(Math.min(lx, nx), ly, Math.abs(nx - lx) + 2, 3);
        ctx.fillRect(nx, ly, 3, 15);
        lx = nx;
        ly = ny;
      }
    }

    // Towering Colorless Ruins monoliths on right
    const ruinSpires = [
      { x: 272, w: 18, h: 68 },
      { x: 304, w: 22, h: 92 },
      { x: 388, w: 24, h: 86 },
      { x: 424, w: 18, h: 64 },
    ];
    for (const sp of ruinSpires) {
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(sp.x + shakeX - 1, 184 - sp.h + shakeY, sp.w + 2, sp.h);
      ctx.fillStyle = ONBOARDING_PALETTE.bleachDark;
      ctx.fillRect(sp.x + shakeX, 185 - sp.h + shakeY, sp.w, sp.h);
      ctx.fillStyle = ONBOARDING_PALETTE.bleachMid;
      ctx.fillRect(sp.x + shakeX, 185 - sp.h + shakeY, sp.w, 3);
    }

    // Colossal THE ERASER rising from the Void mist
    const rise = Math.min(1, bt / 0.7);
    const ex = 352 + shakeX;
    const ey = Math.round(132 - rise * 28) + shakeY;
    ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
    ctx.fillRect(ex - 28, ey - 18, 56, 86);
    ctx.fillRect(ex - 44, ey - 2, 16, 48);
    ctx.fillRect(ex + 28, ey - 2, 16, 48);
    // Crown horns
    ctx.fillRect(ex - 24, ey - 38, 10, 20);
    ctx.fillRect(ex + 14, ey - 38, 10, 20);
    ctx.fillRect(ex - 6, ey - 46, 12, 28);
    // Glowing Crimson/Violet Void Eyes
    ctx.fillStyle = ONBOARDING_PALETTE.errorCrimson;
    ctx.fillRect(ex - 15, ey - 6, 9, 4);
    ctx.fillRect(ex + 6, ey - 6, 9, 4);
    ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
    ctx.fillRect(ex - 12, ey - 5, 4, 2);
    ctx.fillRect(ex + 9, ey - 5, 4, 2);

    // Foreground cliff on left + Leaping Hero unleashing Prismatic Slash
    ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
    ctx.fillRect(0, 176 + shakeY, 152, 68);
    ctx.fillStyle = ONBOARDING_PALETTE.panelDark;
    ctx.fillRect(0, 178 + shakeY, 148, 66);

    const leapU = Math.min(1, Math.max(0, (bt - 0.35) / 0.75));
    const hx = Math.round(96 + leapU * 58) + shakeX;
    const hy = Math.round(176 - Math.sin(leapU * Math.PI * 0.75) * 44) + shakeY;
    drawPixelfxHero(ctx, {
      classId: "prism_knight",
      equipment: {},
      x: hx,
      y: hy,
      rigScale: 0.92,
      drawScale: 1,
      walkFrame: 1,
      facing: 1,
      animState: bt >= 0.75 ? "attack" : "dash",
      attackKind: "cleave",
      attackProgress: Math.min(0.95, Math.max(0.15, (bt - 0.75) * 1.1)),
      dashAngle: -0.35,
      time: this.animT,
    });

    // 0.85s..1.95s: Clashing 9-Element Prism Beam vs Void Eraser Wave!
    if (bt >= 0.82) {
      const clashT = bt - 0.82;
      const meetX = 248 + shakeX;
      const meetY = 122 + shakeY;

      // Hero's 9-Element Prismatic Beam (left -> center)
      for (let band = 0; band < 9; band++) {
        ctx.fillStyle = ELEMENT_PILLAR_COLORS[band];
        const yOff = (band - 4) * 2;
        ctx.fillRect(hx + 14, meetY + yOff, Math.max(8, meetX - hx - 14), 2);
      }

      // The Eraser's Bleach/Void Beam (right -> center)
      ctx.fillStyle = ONBOARDING_PALETTE.voidViolet;
      ctx.fillRect(meetX, meetY - 9, ex - 22 - meetX, 18);
      ctx.fillStyle = ONBOARDING_PALETTE.bleachPale;
      ctx.fillRect(meetX, meetY - 4, ex - 22 - meetX, 8);

      // Expanding collision prism starburst at (meetX, meetY)
      const burstR = Math.round(12 + clashT * 46);
      ctx.fillStyle = ONBOARDING_PALETTE.goldRivets;
      ctx.fillRect(meetX - burstR, meetY - 3, burstR * 2, 6);
      ctx.fillRect(meetX - 3, meetY - burstR, 6, burstR * 2);
      ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
      const coreR = Math.min(48, Math.round(8 + clashT * 26));
      ctx.fillRect(meetX - coreR, meetY - coreR, coreR * 2, coreR * 2);
    }

    this.drawCinemaLetterbox(ctx, 26);

    // Final climax white-gold Bayer flash into Beat 4 Title Reveal!
    if (bt > 1.55) {
      const fk = Math.min(1, (bt - 1.55) / 0.38);
      this.drawBayerFlashWipe(ctx, fk, ONBOARDING_PALETTE.prismWhite);
    }
  }

  private drawCinemaLetterbox(ctx: CanvasRenderingContext2D, barH: number): void {
    ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
    ctx.fillRect(0, 0, this.w, barH);
    ctx.fillRect(0, this.h - barH, this.w, barH);
    ctx.fillStyle = ONBOARDING_PALETTE.borderMid;
    ctx.fillRect(0, barH - 1, this.w, 1);
    ctx.fillRect(0, this.h - barH, this.w, 1);
  }

  private getBayerPattern(ctx: CanvasRenderingContext2D, level: number, color: string): CanvasPattern | null {
    const key = `${color}:${level}`;
    if (this.bayerPatternCache.has(key)) {
      return this.bayerPatternCache.get(key) ?? null;
    }
    if (typeof document === "undefined" || typeof ctx.createPattern !== "function") {
      this.bayerPatternCache.set(key, null);
      return null;
    }
    const tile = document.createElement("canvas");
    tile.width = 8;
    tile.height = 8;
    const tctx = tile.getContext("2d");
    if (tctx) {
      tctx.fillStyle = color;
      for (let py = 0; py < 4; py++) {
        const row = BAYER_4X4[py];
        for (let px = 0; px < 4; px++) {
          if (level > row[px]) {
            tctx.fillRect(px * 2, py * 2, 2, 2);
          }
        }
      }
    }
    const pat = ctx.createPattern(tile, "repeat");
    this.bayerPatternCache.set(key, pat);
    return pat;
  }

  private drawBayerFlashWipe(ctx: CanvasRenderingContext2D, strength: number, color: string): void {
    const k = Math.max(0, Math.min(1, strength));
    if (k <= 0.01) return;
    if (k >= 0.96) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, this.w, this.h);
      return;
    }
    const level = Math.max(1, Math.min(15, Math.round(k * 16)));
    const pat = this.getBayerPattern(ctx, level, color);
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, this.w, this.h);
      return;
    }
    // Lightweight fallback for Node/headless mocks without createPattern
    ctx.globalAlpha = k * 0.85;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalAlpha = 1;
  }

  private drawPixelTextCentered(
    ctx: CanvasRenderingContext2D,
    text: string,
    cx: number,
    y: number,
    font: "mini" | "big",
    scale: number,
    color: string
  ): void {
    const tw = textWidth(text, font) * scale;
    const x0 = Math.round(cx - tw / 2);
    ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
    rasterText(text, font, (gx: number, gy: number) => {
      ctx.fillRect(x0 + gx * scale - 1, y + gy * scale - 1, scale + 2, scale + 2);
    });
    ctx.fillStyle = color;
    rasterText(text, font, (gx: number, gy: number) => {
      ctx.fillRect(x0 + gx * scale, y + gy * scale, scale, scale);
    });
  }

  private drawPixelClouds(ctx: CanvasRenderingContext2D, t: number, shiftX: number): void {
    const drawStratum = (baseY: number, speed: number, color: string, count: number) => {
      ctx.fillStyle = color;
      for (let i = 0; i < count; i++) {
        const w = 36 + (i % 3) * 14;
        const rawX = (i * 112 + t * speed + shiftX) % (this.w + 96);
        const x = Math.round(rawX - 48);
        const y = baseY + (i % 2) * 8;
        ctx.fillRect(x, y, w, 4);
        ctx.fillRect(x + 6, y - 3, w - 14, 3);
        ctx.fillRect(x + 12, y - 5, Math.max(8, w - 28), 2);
      }
    };
    drawStratum(36, 3.5, ONBOARDING_PALETTE.skyDusk4, 5);
    drawStratum(62, 6.2, ONBOARDING_PALETTE.skyDusk5, 5);
  }

  private drawNineElementPillars(
    ctx: CanvasRenderingContext2D,
    offsetX: number,
    offsetY: number,
    reduced: boolean
  ): void {
    const baseY = 158 + offsetY;
    for (let i = 0; i < 9; i++) {
      const px = Math.round(34 + i * 32 + offsetX);
      const col = ELEMENT_PILLAR_COLORS[i];
      const pulse = reduced ? 0.55 : 0.35 + 0.3 * Math.sin(this.animT * 2.1 + i * 0.9);

      // Vertical sky beam
      ctx.save();
      ctx.globalAlpha = pulse * 0.35;
      ctx.fillStyle = col;
      ctx.fillRect(px - 2, 10 + offsetY, 5, baseY - 16 - offsetY);
      ctx.globalAlpha = pulse * 0.72;
      ctx.fillRect(px, 24 + offsetY, 1, baseY - 30 - offsetY);
      ctx.restore();

      // Pixel pillar silhouette + glowing crystal tip
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(px - 2, baseY - 12, 5, 14);
      ctx.fillStyle = ONBOARDING_PALETTE.bleachMid;
      ctx.fillRect(px - 1, baseY - 11, 3, 12);
      ctx.fillStyle = col;
      ctx.fillRect(px - 1, baseY - 14, 3, 3);
    }
  }

  private drawMistLayers(ctx: CanvasRenderingContext2D, t: number, shiftX: number): void {
    // Far mist denser, near mist lighter
    const strata = [
      { y: 152, h: 16, speed: 5.5, alpha: 0.24, col: ONBOARDING_PALETTE.bleachPale },
      { y: 184, h: 14, speed: 9.0, alpha: 0.14, col: ONBOARDING_PALETTE.textMuted },
    ];
    for (const s of strata) {
      ctx.save();
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = s.col;
      for (let i = 0; i < 6; i++) {
        const w = 78 + (i % 3) * 26;
        const x = Math.round(((i * 96 - t * s.speed + shiftX) % (this.w + 120) + (this.w + 120)) % (this.w + 120) - 60);
        ctx.fillRect(x, s.y + (i % 2) * 3, w, s.h);
      }
      ctx.restore();
    }
  }

  private drawForegroundHeroLedge(
    ctx: CanvasRenderingContext2D,
    shiftX: number,
    shiftY: number,
    reduced: boolean
  ): void {
    // Foreground boulder/rooftop platform anchored at bottom-right/center
    const ledgeX = Math.round(286 + shiftX);
    const ledgeY = Math.round(212 + shiftY);
    ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
    ctx.fillRect(ledgeX - 42, ledgeY, 240, 80);
    ctx.fillStyle = ONBOARDING_PALETTE.voidNight;
    ctx.fillRect(ledgeX - 38, ledgeY + 2, 232, 74);
    ctx.fillStyle = ONBOARDING_PALETTE.bleachDark;
    ctx.fillRect(ledgeX - 36, ledgeY + 2, 160, 4);

    // Bare-handed Hero dark silhouette (from pixelfxHeroModels, equipment: {}) facing ruins
    const heroX = ledgeX + 18;
    const heroY = ledgeY + 4;
    const walkFrame = reduced ? 0 : Math.floor(this.animT * 3) % 4;
    drawPixelfxHero(ctx, {
      classId: "prism_knight",
      equipment: {},
      x: heroX,
      y: heroY,
      rigScale: 0.92,
      drawScale: 1,
      walkFrame,
      facing: 1,
      animState: "idle",
      silhouette: true,
      silhouetteColor: ONBOARDING_PALETTE.inkBlack,
      time: this.animT,
    });

    // Wind-fluttering pixel scarf / cloak trailing left from neck
    const scarfBaseX = heroX - 4;
    const scarfBaseY = heroY - 24;
    for (let seg = 0; seg < 7; seg++) {
      const wave = reduced ? 0 : Math.round(Math.sin(this.animT * 5.2 - seg * 0.65) * (1 + seg * 0.35));
      const sx = scarfBaseX - seg * 4;
      const sy = scarfBaseY + seg * 1 + wave;
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(sx - 1, sy - 1, 5, 4);
      ctx.fillStyle = seg % 2 === 0 ? ONBOARDING_PALETTE.skyHorizon : ONBOARDING_PALETTE.skyDusk5;
      ctx.fillRect(sx, sy, 4, 2);
    }
  }

  private updateAndDrawParticles(ctx: CanvasRenderingContext2D, dt: number, shiftX: number): void {
    const cap = Math.min(this.particles.length, this.fpsState.activeCap);
    for (let i = 0; i < cap; i++) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < -8) p.x += this.w + 16;
      if (p.y < -8) p.y += this.h + 16;

      ctx.globalAlpha = p.alpha * (0.65 + 0.35 * Math.sin(this.animT * 3 + p.phase));
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x + shiftX * 0.5), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawStaticReducedParticles(ctx: CanvasRenderingContext2D): void {
    const cap = Math.min(24, this.particles.length);
    for (let i = 0; i < cap; i++) {
      const p = this.particles[i];
      ctx.globalAlpha = p.alpha * 0.5;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawPixelVignette(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(0, 0, this.w, 10);
    ctx.fillRect(0, this.h - 14, this.w, 14);
    ctx.fillRect(0, 10, 10, this.h - 24);
    ctx.fillRect(this.w - 10, 10, 10, this.h - 24);
    ctx.globalAlpha = 0.14;
    ctx.fillRect(10, 10, this.w - 20, 8);
    ctx.fillRect(10, this.h - 22, this.w - 20, 8);
    ctx.restore();
  }
}
