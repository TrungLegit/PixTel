import type { ClassId, EquipSlot, ItemInstance } from "../data/types";
import { isCanvasDrawable, releaseCanvas, setPreGameIntroActive } from "../vfx/graphicsSafety";
import { rasterText, textWidth } from "../vfx/pixelfx/core/font.js";
import {
  drawPixelfxHero,
  getClassShowcaseEquipment,
  getOrBakePixelfxHero,
  type HeroAttackKind,
  type PixelfxHeroAnimState,
} from "./pixelfxHeroModels";
import { drawCodixelAtlasFrame } from "./enemyAtlas";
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

const INTRO_HERO_ROSTER: ReadonlyArray<{
  classId: ClassId;
  gender: "male" | "female";
  trail: string;
  accent: string;
}> = [
  {
    classId: "prism_knight",
    gender: "male",
    trail: ONBOARDING_PALETTE.goldRivets,
    accent: ONBOARDING_PALETTE.prismWhite,
  },
  {
    classId: "chroma_mage",
    gender: "female",
    trail: ONBOARDING_PALETTE.chromaPink,
    accent: ONBOARDING_PALETTE.iceCyan,
  },
  {
    classId: "bit_rogue",
    gender: "male",
    trail: ONBOARDING_PALETTE.iceCyan,
    accent: ONBOARDING_PALETTE.voidViolet,
  },
  {
    classId: "chroma_ranger",
    gender: "female",
    trail: ONBOARDING_PALETTE.natureGreen,
    accent: ONBOARDING_PALETTE.goldRivets,
  },
  {
    classId: "pixel_tinker",
    gender: "male",
    trail: ONBOARDING_PALETTE.quakeAmber,
    accent: ONBOARDING_PALETTE.iceCyan,
  },
];

const BEAT3_ATTACK_STEPS = [0.22, 0.45, 0.72, 0.92] as const;

interface HeroPrewarmTask {
  classId: ClassId;
  equipment: Partial<Record<EquipSlot, ItemInstance>>;
  animState: PixelfxHeroAnimState;
  walkFrame: number;
  rigScale: number;
  gender: "male" | "female";
  sprinting?: boolean;
  attackKind?: HeroAttackKind;
  attackProgress?: number;
  chargePct?: number;
}

function easeOutCubic(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  return 1 - (1 - t) * (1 - t) * (1 - t);
}

function easeOutQuad(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  return 1 - (1 - t) * (1 - t);
}

/**
 * Pure beat resolver for the 16-bit GBA Pokémon-inspired PIXTEL opening sequence:
 * - Beat 1 (0.00s..1.90s): Nebula cosmos + 9-element prism comet + 3D Crystal Crest & beveled studio emblem
 * - Beat 2 (1.90s..4.60s): High-speed 6-plane parallax Origin Meadow flyover with 5 equipped Hero Classes
 * - Beat 3 (4.60s..6.55s): Colorless Ruins lightning storm, rising THE ERASER & Prismatic Beam clash
 * - Beat 4 (6.55s..7.40s): Seamless Bayer prism flash dissolve + letterbox retraction into Title Screen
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
  private readonly introBeat2FarMountBake: HTMLCanvasElement;
  private readonly introBeat2MidHillsBake: HTMLCanvasElement;
  private readonly introBeat2GroundBake: HTMLCanvasElement;
  private readonly introBeat3SkyBake: HTMLCanvasElement;
  private readonly bayerPatternCache = new Map<string, CanvasPattern | null>();
  private readonly bayerEllipseCache = new Map<string, HTMLCanvasElement>();

  private readonly particles: SceneParticle[] = [];
  private readonly heroPrewarmQueue: HeroPrewarmTask[] = [];
  private heroPrewarmCursor = 0;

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
  /** Optional hook indicating an external HD backdrop (login_bg.png) sits behind this canvas for seamless Beat 4 dissolve. */
  hasExternalHdBackdrop?: () => boolean;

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
    this.introBeat2FarMountBake = this.createLayerCanvas(512, 68);
    this.introBeat2MidHillsBake = this.createLayerCanvas(512, 44);
    this.introBeat2GroundBake = this.createLayerCanvas(this.w, 108);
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
      isCanvasDrawable(this.introBeat2FarMountBake) &&
      isCanvasDrawable(this.introBeat2MidHillsBake) &&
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
    this.introBeat2FarMountBake.width = 512;
    this.introBeat2FarMountBake.height = 68;
    this.introBeat2MidHillsBake.width = 512;
    this.introBeat2MidHillsBake.height = 44;
    this.introBeat2GroundBake.width = this.w;
    this.introBeat2GroundBake.height = 108;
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
    releaseCanvas(this.introBeat2FarMountBake);
    releaseCanvas(this.introBeat2MidHillsBake);
    releaseCanvas(this.introBeat2GroundBake);
    releaseCanvas(this.introBeat3SkyBake);
    releaseCanvas(this.canvas);
    this.bayerPatternCache.clear();
    for (const c of this.bayerEllipseCache.values()) releaseCanvas(c);
    this.bayerEllipseCache.clear();
    this.cachesReleased = true;
  }

  /** Stops the scene loop, unbinds inputs, and releases all offscreen VRAM caches. */
  dispose(): void {
    setPreGameIntroActive(false);
    this.stop();
    this.releaseOffscreenCaches();
    ACTIVE_LOGIN_SCENES.delete(this);
  }

  /** Renders a single frame (lazily rebuilding offscreen caches if previously released). */
  render(dt = 0): void {
    this.renderFrame(dt);
  }

  private bakeIntroLayers(): void {
    // Beat 1 deep cosmos nebula sky (organic 1px Bayer-dithered diagonal Milky Way + stardust clusters)
    const c1 = this.introBeat1SkyBake.getContext("2d");
    if (c1) {
      c1.imageSmoothingEnabled = false;
      c1.fillStyle = "#060512";
      c1.fillRect(0, 0, this.w, this.h);
      drawBayerDitherBand(c1, 0, 24, this.w, 66, "#060512", "#121130", 1);
      drawBayerDitherBand(c1, 0, 90, this.w, 72, "#121130", "#1e1640", 1);
      drawBayerDitherBand(c1, 0, 162, this.w, 84, "#1e1640", "#070615", 1);

      // Sweeping diagonal Milky Way cosmic nebula built from crisp 1px Bayer-dithered ellipses
      const nebulaClouds: ReadonlyArray<[number, number, number, number, number, string]> = [
        [76, 152, 82, 34, 4, "#2d2466"],
        [152, 134, 96, 42, 5, "#4a247a"],
        [236, 114, 118, 48, 5, "#5a2788"],
        [324, 96, 102, 40, 4, "#25578f"],
        [404, 78, 86, 32, 4, "#6b2878"],
        [240, 108, 72, 32, 4, "#2d8cb8"],
        [182, 126, 56, 24, 3, "#9c3486"],
        [306, 102, 62, 24, 3, "#38b2d6"],
        [118, 84, 52, 22, 3, "#2a3578"],
        [358, 152, 68, 26, 3, "#2b205e"],
      ];
      for (const [nx, ny, rx, ry, lvl, col] of nebulaClouds) {
        this.drawBayerEllipse(c1, nx, ny, rx, ry, lvl, col);
      }

      // Rich layered starfield dust & pastel nebula specks along the galactic plane
      for (let i = 0; i < 110; i++) {
        const sx = (i * 73 + 11) % this.w;
        const diagY = 166 - Math.round((sx / this.w) * 92);
        const nearBand = i < 58;
        const sy = nearBand
          ? Math.max(30, Math.min(this.h - 32, diagY + (((i * 29) % 58) - 29)))
          : 30 + ((i * 37 + 19) % (this.h - 60));
        c1.fillStyle =
          i % 7 === 0
            ? "#b5d8ff"
            : i % 5 === 0
              ? "#e09cff"
              : i % 3 === 0
                ? "#6e7fc2"
                : "#394078";
        c1.fillRect(sx, sy, 1, 1);
      }
    }

    // Beat 2 radiant twilight-sunrise sky
    const c2 = this.introBeat2SkyBake.getContext("2d");
    if (c2) {
      c2.imageSmoothingEnabled = false;
      c2.fillStyle = ONBOARDING_PALETTE.skyDusk1;
      c2.fillRect(0, 0, this.w, this.h);
      drawBayerDitherBand(c2, 0, 24, this.w, 30, ONBOARDING_PALETTE.skyDusk1, ONBOARDING_PALETTE.skyDusk3, 1);
      drawBayerDitherBand(c2, 0, 54, this.w, 34, ONBOARDING_PALETTE.skyDusk3, ONBOARDING_PALETTE.skyDusk5, 1);
      drawBayerDitherBand(c2, 0, 88, this.w, 36, ONBOARDING_PALETTE.skyDusk5, ONBOARDING_PALETTE.skyHorizon, 1);
      drawBayerDitherBand(c2, 0, 124, this.w, 42, ONBOARDING_PALETTE.skyHorizon, ONBOARDING_PALETTE.skyGlow, 1);
    }

    // Beat 2 pre-baked seamless tileable 512x68 far mountain panorama (smooth analytic sunlit slopes -> 0 flicker, 2 drawImages/frame!)
    const c2m = this.introBeat2FarMountBake.getContext("2d");
    if (c2m) {
      c2m.imageSmoothingEnabled = false;
      c2m.clearRect(0, 0, 512, 68);
      const k1 = (Math.PI * 2 * 2) / 512;
      const k2 = (Math.PI * 2 * 5) / 512;
      for (let x = 0; x < 512; x += 2) {
        const mh = Math.round(30 + Math.sin(x * k1) * 16 + Math.cos(x * k2 + 1.1) * 7);
        const slope = Math.cos(x * k1) * 16 * k1 - Math.sin(x * k2 + 1.1) * 7 * k2;
        const facingSun = slope < 0;
        const topY = 60 - mh;
        c2m.fillStyle = facingSun ? "#52357a" : "#37255c";
        c2m.fillRect(x, topY, 2, mh + 8);
        c2m.fillStyle = facingSun ? "#cb88a6" : "#6c4b8e";
        c2m.fillRect(x, topY, 2, 2);
        if (facingSun && mh > 36) {
          c2m.fillStyle = "#f2b898";
          c2m.fillRect(x, topY, 2, 1);
        }
      }
    }

    // Beat 2 pre-baked seamless tileable 512x44 midground pine forest hills (2 drawImages/frame!)
    const c2h = this.introBeat2MidHillsBake.getContext("2d");
    if (c2h) {
      c2h.imageSmoothingEnabled = false;
      c2h.clearRect(0, 0, 512, 44);
      const k1 = (Math.PI * 2 * 3) / 512;
      const k2 = (Math.PI * 2 * 7) / 512;
      for (let x = 0; x < 512; x += 2) {
        const hh = Math.round(14 + Math.sin(x * k1 + 0.6) * 7 + Math.cos(x * k2) * 4);
        const topY = 38 - hh;
        c2h.fillStyle = "#1c2444";
        c2h.fillRect(x, topY, 2, hh + 6);
        if ((x / 2) % 9 === 0) {
          c2h.fillStyle = "#142e3d";
          c2h.fillRect(x, topY - 7, 2, 8);
          c2h.fillRect(Math.max(0, x - 2), topY - 4, 6, 4);
          c2h.fillStyle = "#2d6068";
          c2h.fillRect(x, topY - 7, 1, 5);
        }
      }
    }

    // Beat 2 rich layered Origin Meadow ground + overhanging turf + earth/stone prism-vein strata
    const c2g = this.introBeat2GroundBake.getContext("2d");
    if (c2g) {
      c2g.imageSmoothingEnabled = false;
      c2g.fillStyle = ONBOARDING_PALETTE.inkBlack;
      c2g.fillRect(0, 0, this.w, 2);
      c2g.fillStyle = "#9ef78a";
      c2g.fillRect(0, 2, this.w, 2);
      drawBayerDitherBand(
        c2g,
        0,
        4,
        this.w,
        24,
        ONBOARDING_PALETTE.restoredGrassBright,
        ONBOARDING_PALETTE.restoredGrassDark,
        1
      );
      c2g.fillStyle = "#175439";
      c2g.fillRect(0, 28, this.w, 10);
      c2g.fillStyle = ONBOARDING_PALETTE.inkBlack;
      c2g.fillRect(0, 38, this.w, 2);
      drawBayerDitherBand(c2g, 0, 40, this.w, 16, "#4f3628", "#31211e", 1);
      drawBayerDitherBand(c2g, 0, 56, this.w, 28, "#281c2a", "#140f1d", 1);
      c2g.fillStyle = ONBOARDING_PALETTE.voidNight;
      c2g.fillRect(0, 84, this.w, 24);
      for (let gx = 0; gx < this.w; gx += 12) {
        const overhang = 2 + ((gx / 12) % 3) * 2;
        c2g.fillStyle = ONBOARDING_PALETTE.inkBlack;
        c2g.fillRect(gx, 38, 8, overhang + 1);
        c2g.fillStyle = "#1c6b47";
        c2g.fillRect(gx + 1, 37, 6, overhang);
        c2g.fillStyle = "#3eb56d";
        c2g.fillRect(gx + 1, 36, 4, 2);
      }
      for (let bx = 0; bx < this.w; bx += 24) {
        const idx = bx / 24;
        const off = (idx % 2) * 4;
        c2g.fillStyle = "#624330";
        c2g.fillRect(bx + 2, 43 + off, 18, 4);
        c2g.fillStyle = "#3c2a3a";
        c2g.fillRect(bx + 4, 59 + (off >> 1), 16, 6);
        if (idx % 3 === 1) {
          const veinCol = ELEMENT_PILLAR_COLORS[idx % ELEMENT_PILLAR_COLORS.length];
          c2g.fillStyle = veinCol;
          c2g.fillRect(bx + 9, 62, 5, 2);
          c2g.fillRect(bx + 11, 60, 2, 6);
          c2g.fillStyle = ONBOARDING_PALETTE.prismWhite;
          c2g.fillRect(bx + 11, 62, 1, 1);
        }
      }
    }

    // Beat 3 stormy Void-Crimson sky over Colorless Ruins
    const c3 = this.introBeat3SkyBake.getContext("2d");
    if (c3) {
      c3.imageSmoothingEnabled = false;
      c3.fillStyle = "#080412";
      c3.fillRect(0, 0, this.w, this.h);
      drawBayerDitherBand(c3, 0, 24, this.w, 54, "#080412", "#220f38", 1);
      drawBayerDitherBand(c3, 0, 78, this.w, 58, "#220f38", "#431a4b", 1);
      drawBayerDitherBand(c3, 0, 136, this.w, 56, "#431a4b", "#2a2033", 1);
      this.drawBayerEllipse(c3, 356, 134, 130, 58, 4, "#5a2268");
      c3.fillStyle = ONBOARDING_PALETTE.inkBlack;
      c3.fillRect(0, 192, this.w, this.h - 192);
    }
  }

  /**
   * Builds the deterministic queue of all Beat 2 & Beat 3 equipped hero sprite poses and pre-warms
   * the first entry lazily; the remaining entries trickle-bake 1 per rAF frame during Beat 1 (114 frames)
   * so neither page boot nor Beat 2/3 transitions ever suffer a main-thread frame hitch!
   */
  private prewarmIntroHeroes(): void {
    this.heroPrewarmQueue.length = 0;
    this.heroPrewarmCursor = 0;
    if (typeof document === "undefined") return;

    // Beat 2: All 5 equipped showcase heroes × 4 sprint frames (20 poses)
    for (let wf = 0; wf < 4; wf++) {
      for (const h of INTRO_HERO_ROSTER) {
        this.heroPrewarmQueue.push({
          classId: h.classId,
          equipment: getClassShowcaseEquipment(h.classId),
          animState: "run",
          walkFrame: wf,
          rigScale: 0.82,
          gender: h.gender,
          sprinting: true,
        });
      }
    }
    // Beat 3: Equipped Prism Knight leap + 4 quantized cleave steps + Mage & Ranger support poses
    const knightEq = getClassShowcaseEquipment("prism_knight");
    this.heroPrewarmQueue.push({
      classId: "prism_knight",
      equipment: knightEq,
      animState: "dash",
      walkFrame: 1,
      rigScale: 0.94,
      gender: "male",
    });
    for (const step of BEAT3_ATTACK_STEPS) {
      this.heroPrewarmQueue.push({
        classId: "prism_knight",
        equipment: knightEq,
        animState: "attack",
        walkFrame: 1,
        rigScale: 0.94,
        gender: "male",
        attackKind: "cleave",
        attackProgress: step,
      });
    }
    this.heroPrewarmQueue.push({
      classId: "chroma_mage",
      equipment: getClassShowcaseEquipment("chroma_mage"),
      animState: "charge",
      walkFrame: 0,
      rigScale: 0.8,
      gender: "female",
      chargePct: 0.9,
    });
    this.heroPrewarmQueue.push({
      classId: "chroma_ranger",
      equipment: getClassShowcaseEquipment("chroma_ranger"),
      animState: "charge",
      walkFrame: 0,
      rigScale: 0.8,
      gender: "female",
      chargePct: 0.9,
    });
  }

  /** Bakes at most `maxPerTick` queued Beat 2/3 hero poses per frame during Beat 1 (~3-5ms/frame -> zero dropped frames). */
  private tricklePrewarmIntroHero(maxPerTick = 1): void {
    if (typeof document === "undefined" || this.heroPrewarmCursor >= this.heroPrewarmQueue.length) return;
    const end = Math.min(this.heroPrewarmQueue.length, this.heroPrewarmCursor + maxPerTick);
    try {
      while (this.heroPrewarmCursor < end) {
        const job = this.heroPrewarmQueue[this.heroPrewarmCursor++];
        getOrBakePixelfxHero(
          job.classId,
          job.equipment,
          job.animState,
          job.walkFrame,
          1,
          "right",
          job.rigScale,
          {
            gender: job.gender,
            sprinting: job.sprinting,
            attackKind: job.attackKind,
            attackProgress: job.attackProgress,
            chargePct: job.chargePct,
          }
        );
      }
    } catch {
      this.heroPrewarmCursor = this.heroPrewarmQueue.length;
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
    this.lastNow = typeof performance !== "undefined" ? performance.now() : 0;
    setPreGameIntroActive(true);
    this.emitBeatIfChanged(1);
    if (this.running) {
      this.renderFrame(0);
    }
  }

  skipIntro(withFlash = true): void {
    const wasActive = this.introActive;
    this.introActive = false;
    this.introT = INTRO_TOTAL_DURATION;
    setPreGameIntroActive(false);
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
    if (beat === 0) {
      setPreGameIntroActive(false);
    }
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
        x: (i * 79 + 13) % this.w,
        y: (i * 53 + 29) % this.h,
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
    drawBayerDitherBand(ctx, 0, 0, this.w, 44, ONBOARDING_PALETTE.skyDusk1, ONBOARDING_PALETTE.skyDusk2, 1);
    drawBayerDitherBand(ctx, 0, 44, this.w, 40, ONBOARDING_PALETTE.skyDusk2, ONBOARDING_PALETTE.skyDusk3, 1);
    drawBayerDitherBand(ctx, 0, 84, this.w, 38, ONBOARDING_PALETTE.skyDusk3, ONBOARDING_PALETTE.skyDusk4, 1);
    drawBayerDitherBand(ctx, 0, 122, this.w, 30, ONBOARDING_PALETTE.skyDusk4, ONBOARDING_PALETTE.skyDusk5, 1);
    drawBayerDitherBand(ctx, 0, 152, this.w, 26, ONBOARDING_PALETTE.skyDusk5, ONBOARDING_PALETTE.skyHorizon, 1);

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

    for (let x = 0; x < hw; x += 2) {
      const ridgeH = Math.round(
        28 + Math.sin(x * 0.022) * 14 + Math.cos(x * 0.055 + 0.8) * 7
      );
      ctx.fillStyle = ONBOARDING_PALETTE.skyDusk2;
      ctx.fillRect(x, 166 - ridgeH, 2, ridgeH + 22);
    }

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

    const ex = 356;
    const ey = 104;
    ctx.fillStyle = "rgba(11, 9, 23, 0.55)";
    ctx.fillRect(ex - 16, ey - 10, 32, 54);
    ctx.fillRect(ex - 26, ey + 2, 10, 32);
    ctx.fillRect(ex + 16, ey + 2, 10, 32);
    ctx.fillRect(ex - 14, ey - 22, 6, 12);
    ctx.fillRect(ex + 8, ey - 22, 6, 12);
    ctx.fillRect(ex - 4, ey - 26, 8, 16);
    ctx.fillStyle = ONBOARDING_PALETTE.bleachPale;
    ctx.fillRect(ex - 7, ey - 2, 4, 2);
    ctx.fillRect(ex + 3, ey - 2, 4, 2);
  }

  private bakeMidgroundTown(): void {
    const ctx = this.townBake.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const tw = this.townBake.width;

    ctx.fillStyle = ONBOARDING_PALETTE.bleachDark;
    ctx.fillRect(0, 174, tw, this.h - 174);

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

      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(b.x - 1, baseY - b.h - 1, b.w + 2, b.h + 2);
      ctx.fillStyle = wallCol;
      ctx.fillRect(b.x, baseY - b.h, b.w, b.h);

      for (let ry = 0; ry < b.roofH; ry += 2) {
        const inset = Math.floor((ry / b.roofH) * (b.w * 0.42));
        ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
        ctx.fillRect(b.x - 3 + inset, baseY - b.h - ry - 2, b.w + 6 - inset * 2, 2);
        ctx.fillStyle = roofCol;
        ctx.fillRect(b.x - 2 + inset, baseY - b.h - ry - 1, b.w + 4 - inset * 2, 2);
      }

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
    setPreGameIntroActive(false);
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
          // Trickle-bake 1 Beat 2/3 equipped hero pose per frame during Beat 1 (~3-5ms) -> 0ms hitch later!
          this.tricklePrewarmIntroHero(1);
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
        // Beat 4 (6.55s..7.40s): Seamless story-continuous dissolve into login_bg.png (or dusk panorama fallback)
        const u4 = Math.min(1, Math.max(0, (this.introT - 6.55) / (INTRO_TOTAL_DURATION - 6.55)));
        const eased = easeOutCubic(u4);
        if (this.hasExternalHdBackdrop?.()) {
          ctx.clearRect(0, 0, this.w, this.h);
          // Radiant descending 7-color rainbow shimmer aligned with login_bg.png's right Prism Pillar (x=348..424)
          const beamAlpha = Math.max(0, 1 - eased) * 0.45;
          if (beamAlpha > 0.02) {
            ctx.save();
            ctx.globalAlpha = beamAlpha;
            for (let b = 0; b < 7; b++) {
              ctx.fillStyle = ELEMENT_PILLAR_COLORS[b];
              ctx.fillRect(348 + b * 11, 0, 11, Math.round(196 * Math.min(1, u4 * 2.4)));
            }
            // Sparkling prism motes drifting upward from the rainbow impact pool
            ctx.globalAlpha = Math.max(0, 1 - u4 * 0.85) * 0.85;
            for (let m = 0; m < 18; m++) {
              const mx = 342 + ((m * 19 + Math.round(u4 * 12)) % 88);
              const my = Math.round(194 - ((m * 13 + u4 * 155) % 172));
              ctx.fillStyle = m % 3 === 0 ? ONBOARDING_PALETTE.prismWhite : ELEMENT_PILLAR_COLORS[m % 7];
              ctx.fillRect(mx, my, m % 4 === 0 ? 2 : 1, m % 3 === 0 ? 3 : 2);
            }
            ctx.restore();
          }
        } else {
          this.renderDuskPanorama(ctx, dt, false);
        }
        const barH = Math.round(26 * (1 - eased));
        if (barH > 0) {
          this.drawCinemaLetterbox(ctx, barH);
        }
        const flashK = Math.max(0, 1 - easeOutQuad(u4) * 1.4);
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

    ctx.drawImage(this.skyBake, 0, 0);
    this.drawPixelClouds(ctx, reduced ? 0 : this.animT, ox * 0.12, false);

    const horizShiftX = Math.round(-12 + ox * 0.28);
    const horizShiftY = Math.round(oy * 0.25);
    ctx.drawImage(this.horizonBake, horizShiftX, horizShiftY);
    this.drawNineElementPillars(ctx, horizShiftX + 12, horizShiftY, reduced);

    const townShiftX = Math.round(-16 + ox * 0.52);
    const townShiftY = Math.round(oy * 0.45);
    ctx.drawImage(this.townBake, townShiftX, townShiftY);

    this.drawMistLayers(ctx, reduced ? 0 : this.animT, ox * 0.65);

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
   * Beat 1 (0.00s..1.90s): Ultra-HD 16-Bit Cosmic Nebula Boot —
   * Bayer-dithered Milky Way cosmos, twinkling cross-glint stars, sweeping 9-element crystalline comet,
   * faceted 8-point shockwave, regal 3D Aethel Prism Crystal with Bayer halo, depth-sorted orbiting shards & beveled gold title.
   */
  private renderIntroBeat1(ctx: CanvasRenderingContext2D, t: number): void {
    ctx.drawImage(this.introBeat1SkyBake, 0, 0);

    // Multi-depth twinkling cosmos stars + crisp 4-point cross-glint stars
    for (let i = 0; i < 68; i++) {
      const sx = (i * 89 + 19 + Math.round(t * (i % 3 === 0 ? 4 : 1.5))) % this.w;
      const sy = 30 + ((i * 41 + 7) % (this.h - 60));
      const tw = Math.sin(t * (5.5 + (i % 4)) + i * 1.37);
      if (tw < -0.22) continue;
      if (i % 8 === 0 && tw > 0.45) {
        const starCol = i % 16 === 0 ? ONBOARDING_PALETTE.goldRivets : ONBOARDING_PALETTE.iceCyan;
        ctx.fillStyle = starCol;
        ctx.fillRect(sx - 3, sy, 7, 1);
        ctx.fillRect(sx, sy - 3, 1, 7);
        ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
        ctx.fillRect(sx - 1, sy, 3, 1);
        ctx.fillRect(sx, sy - 1, 1, 3);
      } else {
        ctx.fillStyle =
          tw > 0.68
            ? ONBOARDING_PALETTE.prismWhite
            : i % 4 === 0
              ? ONBOARDING_PALETTE.goldRivets
              : ONBOARDING_PALETTE.borderLight;
        ctx.fillRect(sx, sy, tw > 0.82 ? 2 : 1, 1);
      }
    }

    const cx = 240;
    const cy = 104;

    // 0.04s..0.76s: Sweeping 9-Element Crystalline Prism Comet arcing into center
    if (t < 0.76) {
      const uRaw = Math.min(1, Math.max(0, (t - 0.04) / 0.66));
      const u = easeOutQuad(uRaw);
      const headX = Math.round(-28 + u * (cx + 28));
      const headY = Math.round(166 - u * 62 - Math.sin(u * Math.PI) * 20);

      // Soft stepped circular shimmer aura around comet head (zero blocky boxes)
      this.drawBayerEllipse(ctx, headX, headY, 20, 14, 4, ONBOARDING_PALETTE.iceCyan);
      this.drawBayerEllipse(ctx, headX, headY, 12, 9, 6, ONBOARDING_PALETTE.goldRivets);

      // Crisp 9-element crystalline stepped ribbon + detached sparkling cross-motes
      for (let seg = 0; seg < 24; seg++) {
        const su = Math.max(0, u - seg * 0.026);
        const tx = Math.round(-28 + su * (cx + 28));
        const ty = Math.round(166 - su * 62 - Math.sin(su * Math.PI) * 20);
        if (tx < -10 || tx > this.w + 10) continue;
        const h = Math.max(1, 7 - Math.floor(seg / 4));
        ctx.fillStyle = ELEMENT_PILLAR_COLORS[seg % ELEMENT_PILLAR_COLORS.length];
        ctx.fillRect(tx, ty - (h >> 1), 7, h);
        if (seg < 9) {
          ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
          ctx.fillRect(tx + 1, ty, 4, 1);
        }
        if (seg % 3 === 1) {
          const driftY = ((seg * 7) % 13) - 6;
          ctx.fillStyle = seg % 2 === 0 ? ONBOARDING_PALETTE.prismWhite : ELEMENT_PILLAR_COLORS[seg % 9];
          ctx.fillRect(tx - 2, ty + driftY, 2, 1);
          if (seg % 6 === 1) {
            ctx.fillRect(tx - 1, ty + driftY - 1, 1, 3);
          }
        }
      }

      // Radiant diamond comet head cross-flare
      ctx.fillStyle = ONBOARDING_PALETTE.iceCyan;
      ctx.fillRect(headX - 15, headY, 31, 1);
      ctx.fillRect(headX, headY - 12, 1, 25);
      ctx.fillStyle = ONBOARDING_PALETTE.goldRivets;
      ctx.fillRect(headX - 10, headY - 1, 21, 3);
      ctx.fillRect(headX - 1, headY - 8, 3, 17);
      ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
      ctx.fillRect(headX - 4, headY - 4, 9, 9);
      ctx.fillRect(headX - 6, headY - 1, 13, 3);
      ctx.fillRect(headX - 1, headY - 6, 3, 13);
    }

    // 0.68s..1.90s: Regal Faceted 3D Aethel Prism Crystal + Constellation Halo + Depth-Sorted Shards + Beveled Gold Title
    if (t >= 0.68) {
      const bt = t - 0.68;
      const enterU = easeOutCubic(Math.min(1, bt / 0.34));
      const dy = Math.round(cy - 10 + Math.sin(bt * 4.6) * 2);

      // Expanding faceted 8-point prism shockwave + radial light rays
      if (bt < 0.66) {
        const su = easeOutCubic(bt / 0.66);
        const rx = Math.round(14 + su * 108);
        const ry = Math.round(8 + su * 48);
        const rayAlpha = Math.max(0, 1 - su) * 0.6;
        ctx.save();
        ctx.globalAlpha = rayAlpha;
        ctx.fillStyle = ONBOARDING_PALETTE.iceCyan;
        ctx.fillRect(cx - rx, dy - 1, rx * 2, 2);
        ctx.fillStyle = ONBOARDING_PALETTE.goldRivets;
        ctx.fillRect(cx - 1, dy - ry, 2, ry * 2);
        for (let k = 0; k < 20; k++) {
          const ang = (k / 20) * Math.PI * 2 + bt * 0.65;
          const px = Math.round(cx + Math.cos(ang) * rx);
          const py = Math.round(dy + Math.sin(ang) * ry);
          ctx.fillStyle = ELEMENT_PILLAR_COLORS[k % ELEMENT_PILLAR_COLORS.length];
          ctx.fillRect(px - 1, py - 1, 3, 2);
        }
        ctx.restore();
      }

      // Concentric 1px Bayer-dithered circular crystal aura (cached single drawImage each, smooth alpha pulse!)
      ctx.save();
      ctx.globalAlpha = 0.72 + 0.24 * Math.sin(bt * 6);
      this.drawBayerEllipse(ctx, cx, dy, 54, 32, 3, "#5a2ca0");
      this.drawBayerEllipse(ctx, cx, dy, 36, 24, 4, ONBOARDING_PALETTE.iceCyan);
      ctx.globalAlpha = 0.85;
      this.drawBayerEllipse(ctx, cx, dy, 22, 16, 5, ONBOARDING_PALETTE.chromaPink);
      ctx.restore();

      // Delicate rotating pixel constellation orbital ring (dotted ellipse)
      for (let d = 0; d < 24; d++) {
        const ang = bt * 0.9 + (d * Math.PI * 2) / 24;
        if (Math.sin(ang) >= 0) continue;
        const rx = Math.round(cx + Math.cos(ang) * (50 * enterU));
        const ry = Math.round(dy + Math.sin(ang) * (16 * enterU));
        ctx.fillStyle = "#5c6ba8";
        ctx.fillRect(rx, ry, 1, 1);
      }

      // Back half of 9 Orbiting Elemental Crystal Shards (sin < 0 -> behind prism)
      for (let i = 0; i < 9; i++) {
        const ang = bt * 3.0 + (i * Math.PI * 2) / 9;
        const depth = Math.sin(ang);
        if (depth >= 0) continue;
        const ox = Math.round(cx + Math.cos(ang) * (50 * enterU));
        const oy = Math.round(dy + depth * (16 * enterU));
        ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
        ctx.fillRect(ox - 2, oy - 2, 4, 4);
        ctx.fillStyle = ELEMENT_PILLAR_COLORS[i];
        ctx.fillRect(ox - 1, oy - 1, 2, 2);
      }

      // Regal Multi-Faceted 3D-Shaded Aethel Prism Crystal (17 rows = 34px tall)
      const diamondRows = [2, 6, 10, 14, 18, 22, 26, 30, 34, 30, 26, 22, 18, 14, 10, 6, 2];
      const glintRow = Math.floor((bt * 18) % 22);
      for (let r = 0; r < diamondRows.length; r++) {
        const rw = Math.max(2, Math.round(diamondRows[r] * enterU));
        const ry = dy - 17 + r * 2;
        const lx = cx - (rw >> 1);
        ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
        ctx.fillRect(lx - 1, ry, rw + 2, 2);
        const leftW = Math.max(1, Math.ceil(rw * 0.52));
        const rightW = Math.max(0, rw - leftW);
        const litCol =
          r < 4
            ? ONBOARDING_PALETTE.prismWhite
            : r < 8
              ? "#9ff7ff"
              : r < 12
                ? ONBOARDING_PALETTE.chromaPink
                : "#a56bff";
        const shadeCol =
          r < 4
            ? ONBOARDING_PALETTE.iceCyan
            : r < 8
              ? "#2d9ad4"
              : r < 12
                ? "#a8328e"
                : ONBOARDING_PALETTE.voidViolet;
        ctx.fillStyle = litCol;
        ctx.fillRect(lx, ry, leftW, 2);
        if (rightW > 0) {
          ctx.fillStyle = shadeCol;
          ctx.fillRect(lx + leftW, ry, rightW, 2);
        }
        // Central crisp facet bevel highlight + animated traveling specular sheen
        if (rw >= 10) {
          ctx.fillStyle = r < 8 ? ONBOARDING_PALETTE.prismWhite : "#f6b8ff";
          ctx.fillRect(cx - 1, ry, 2, 2);
        }
        if (r === 1 || r === 2 || r === glintRow) {
          ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
          ctx.fillRect(lx + 1, ry, Math.min(leftW, 6), 1);
        }
      }
      // Pulsing star glint at top-left crystal shoulder
      if (Math.sin(bt * 9) > 0.1) {
        ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
        ctx.fillRect(cx - 7, dy - 6, 5, 1);
        ctx.fillRect(cx - 5, dy - 8, 1, 5);
      }

      // Front half of 9 Orbiting Elemental Crystal Shards (sin >= 0 -> bright in front of prism)
      for (let i = 0; i < 9; i++) {
        const ang = bt * 3.0 + (i * Math.PI * 2) / 9;
        const depth = Math.sin(ang);
        if (depth < 0) continue;
        const ox = Math.round(cx + Math.cos(ang) * (50 * enterU));
        const oy = Math.round(dy + depth * (16 * enterU));
        // Subtle 1px trailing spark behind orbiting crystal
        const prevAng = ang - 0.16;
        const px = Math.round(cx + Math.cos(prevAng) * (50 * enterU));
        const py = Math.round(dy + Math.sin(prevAng) * (16 * enterU));
        ctx.fillStyle = ELEMENT_PILLAR_COLORS[i];
        ctx.fillRect(px, py, 1, 1);
        ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
        ctx.fillRect(ox - 2, oy - 3, 5, 6);
        ctx.fillStyle = ELEMENT_PILLAR_COLORS[i];
        ctx.fillRect(ox - 1, oy - 2, 3, 4);
        ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
        ctx.fillRect(ox, oy - 1, 1, 1);
      }

      // Ornate Gilded Studio Title Frame + Beveled Metallic Gold Title + Specular Sweep + Cyan Subtitle
      const titleY = Math.round(138 + (1 - enterU) * 10);
      this.drawBeveledTitleCentered(ctx, "PIXTEL  16-BIT", cx, titleY, 2, bt);
      const subY = titleY + 24;
      const barW = Math.round(52 * enterU);
      if (barW > 4) {
        ctx.fillStyle = ONBOARDING_PALETTE.goldRivets;
        ctx.fillRect(cx - 88 - barW, subY + 2, barW, 1);
        ctx.fillRect(cx + 88, subY + 2, barW, 1);
        ctx.fillStyle = ONBOARDING_PALETTE.iceCyan;
        ctx.fillRect(cx - 88 - Math.round(barW * 0.6), subY + 4, Math.round(barW * 0.6), 1);
        ctx.fillRect(cx + 88, subY + 4, Math.round(barW * 0.6), 1);
        ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
        ctx.fillRect(cx - 86, subY + 1, 3, 3);
        ctx.fillRect(cx + 83, subY + 1, 3, 3);
      }
      this.drawPixelTextCentered(ctx, "AETHEL-16  CHRONICLES", cx, subY, "mini", 1, ONBOARDING_PALETTE.iceCyan);

      if (bt < 0.14) {
        this.drawBayerFlashWipe(ctx, 1 - bt / 0.14, ONBOARDING_PALETTE.prismWhite);
      }
    }

    if (t > 1.72) {
      this.drawBayerFlashWipe(ctx, (t - 1.72) / 0.18, ONBOARDING_PALETTE.goldRivets);
    }
    this.drawCinemaLetterbox(ctx, 26);
  }

  /**
   * Beat 2 (1.90s..4.60s): High-Speed 6-Plane Parallax Origin Meadow Flyover —
   * Circular 1px Bayer-dithered pixel sun + crepuscular sunbeams, sculpted cumulus clouds,
   * pre-baked sunlit mountains & pine forests, carved Elemental Obelisks & all 5 EQUIPPED Showcase Heroes!
   */
  private renderIntroBeat2(ctx: CanvasRenderingContext2D, bt: number): void {
    ctx.drawImage(this.introBeat2SkyBake, 0, 0);

    // Radiant Circular Pixel Sun + Organic 1px Bayer Halo + Slanted Crepuscular God-Rays
    const sunX = 368;
    const sunY = Math.round(104 - bt * 4.5);
    this.drawBayerEllipse(ctx, sunX, sunY, 54, 42, 3, "#ff9d6e");
    this.drawBayerEllipse(ctx, sunX, sunY, 36, 28, 5, ONBOARDING_PALETTE.skyGlow);
    // 4 slanted crepuscular god-rays (4 crisp polygon fills instead of 100+ scanlines!)
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = "#fff1a8";
    for (let r = 0; r < 4; r++) {
      const topX = sunX - 24 - r * 36 + Math.round(Math.sin(bt * 1.2 + r) * 3);
      const topW = 12 - r * 2;
      const dy = 160 - (sunY + 4);
      const shift = Math.round(dy * 0.72);
      ctx.beginPath();
      ctx.moveTo(topX, sunY + 4);
      ctx.lineTo(topX + topW, sunY + 4);
      ctx.lineTo(topX + topW + 8 - shift, 160);
      ctx.lineTo(topX - shift, 160);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    this.drawPixelEllipse(ctx, sunX, sunY, 20, 20, ONBOARDING_PALETTE.goldRivets);
    this.drawPixelEllipse(ctx, sunX, sunY, 15, 15, "#fff1a8");
    this.drawPixelEllipse(ctx, sunX, sunY, 9, 9, ONBOARDING_PALETTE.prismWhite);

    // Plane 0: Sculpted multi-puff sunlit cumulus pixel clouds (fast scroll)
    this.drawPixelClouds(ctx, bt * 9.5, 0, true);

    // Plane 1: Pre-baked seamless 512px far mountain ridge (24 px/s -> 2 drawImage calls, zero flicker!)
    const farOff = Math.floor(bt * 24) % 512;
    ctx.drawImage(this.introBeat2FarMountBake, -farOff, 100);
    ctx.drawImage(this.introBeat2FarMountBake, 512 - farOff, 100);

    // Plane 2: Pre-baked seamless 512px midground pine forest hills (52 px/s -> 2 drawImage calls!)
    const midOff = Math.floor(bt * 52) % 512;
    ctx.drawImage(this.introBeat2MidHillsBake, -midOff, 124);
    ctx.drawImage(this.introBeat2MidHillsBake, 512 - midOff, 124);

    // Plane 3: 9 Sculpted Stone-Ruin Elemental Obelisks + Multi-Layer Sky Pillars + Ground Glow (94 px/s)
    const pScroll = bt * 94;
    for (let i = 0; i < 9; i++) {
      const rawX = (((i * 68 - pScroll) % 612) + 612) % 612 - 48;
      const px = Math.round(rawX);
      const col = ELEMENT_PILLAR_COLORS[i];
      const pulse = 0.28 + 0.14 * Math.sin(bt * 6 + i * 0.8);

      // Soft outer sky beam + bright inner core filament
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = col;
      ctx.fillRect(px - 4, 26, 9, 134);
      ctx.globalAlpha = pulse * 1.6;
      ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
      ctx.fillRect(px, 26, 1, 132);
      ctx.restore();

      // Rising twin sparkle motes up the sky pillar
      const moteY1 = 140 - (((Math.floor(bt * 72) + i * 31) % 108));
      const moteY2 = 140 - (((Math.floor(bt * 54) + i * 47 + 44) % 108));
      ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
      ctx.fillRect(px + (i % 2 === 0 ? 3 : -3), moteY1, 1, 2);
      ctx.fillStyle = col;
      ctx.fillRect(px + (i % 2 === 0 ? -3 : 3), moteY2, 1, 2);

      // Carved stepped stone obelisk plinth + bevel + floating rotating diamond crown
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(px - 7, 152, 15, 10);
      ctx.fillRect(px - 4, 138, 9, 16);
      ctx.fillStyle = "#3f4668";
      ctx.fillRect(px - 6, 153, 13, 8);
      ctx.fillRect(px - 3, 139, 7, 15);
      ctx.fillStyle = "#7682ad";
      ctx.fillRect(px - 3, 139, 2, 14);
      ctx.fillRect(px - 6, 153, 13, 2);
      // Glowing rune slit + bobbing faceted elemental crystal spire
      const bob = Math.round(Math.sin(bt * 7 + i) * 1.5);
      ctx.fillStyle = col;
      ctx.fillRect(px, 143, 1, 8);
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(px - 3, 129 + bob, 7, 7);
      ctx.fillStyle = col;
      ctx.fillRect(px - 2, 130 + bob, 5, 5);
      ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
      ctx.fillRect(px - 1, 131 + bob, 2, 2);
    }

    // Plane 4: Layered Restored Origin Meadow ground + overhanging turf + subterranean stone/prism strata
    ctx.drawImage(this.introBeat2GroundBake, 0, 160);

    // Plane 5: Scrolling meadow wildflowers, grass tufts & crisp anime wind speed-lines
    const fgScroll = Math.floor(bt * 185);
    for (let i = 0; i < 36; i++) {
      const gx = (((i * 25 - fgScroll) % (this.w + 32)) + (this.w + 32)) % (this.w + 32) - 16;
      const gy = 165 + (i % 5) * 6;
      ctx.fillStyle = i % 4 === 0 ? "#9ef78a" : i % 3 === 0 ? ONBOARDING_PALETTE.goldRivets : "#ff85b8";
      ctx.fillRect(gx, gy, i % 2 === 0 ? 3 : 2, 2);
      if (i % 5 === 0) {
        ctx.fillStyle = "#175439";
        ctx.fillRect(gx, gy + 2, 2, 2);
      }
    }
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
    for (let s = 0; s < 12; s++) {
      const lx = (((s * 61 - fgScroll * 1.45) % (this.w + 72)) + (this.w + 72)) % (this.w + 72) - 36;
      const ly = 42 + (s % 6) * 24;
      ctx.fillRect(Math.round(lx), ly, 18 + (s % 3) * 10, 1);
    }
    ctx.restore();

    // All 5 EQUIPPED Showcase Hero Classes charging together in tight heroic V-formation!
    const walkFrame = Math.floor(bt * 12) % 4;
    for (let idx = 0; idx < INTRO_HERO_ROSTER.length; idx++) {
      const hSpec = INTRO_HERO_ROSTER[idx];
      const enterDelay = idx * 0.11;
      const progress = Math.min(1, Math.max(0, (bt - enterDelay) / 0.56));
      const easeOut = easeOutCubic(progress);
      // Tight heroic V-formation so ALL 5 heroes sprint on-screen together by bt=0.9s
      const targetX = 374 - idx * 66;
      const hx = Math.round(-42 + easeOut * (targetX + 42) + Math.sin(bt * 4.2 + idx * 1.1) * 3.2);
      const hy = 188 + (idx % 2 === 0 ? 5 : -5);

      // Grounded 2-step elliptical shadow
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(hx - 11, hy - 1, 22, 3);
      ctx.globalAlpha = 0.54;
      ctx.fillRect(hx - 7, hy, 14, 2);
      ctx.restore();

      // Multi-band elemental sprint energy ribbon + kicked-up emerald turf blades
      for (let tr = 1; tr <= 7; tr++) {
        const tx = hx - 8 - tr * 6;
        const ty = hy - 14 + Math.round(Math.sin(bt * 16 - tr * 0.8 + idx) * 2.5);
        ctx.fillStyle = tr <= 2 ? hSpec.accent : hSpec.trail;
        ctx.fillRect(tx, ty, Math.max(2, 6 - Math.floor(tr / 2)), tr <= 2 ? 2 : 1);
      }
      const dustPhase = (Math.floor(bt * 16) + idx * 3) % 6;
      ctx.fillStyle = "#c8f5b8";
      ctx.fillRect(hx - 8 - dustPhase * 2, hy - 2 - (dustPhase >> 1), 2, 2);
      ctx.fillStyle = "#5be078";
      ctx.fillRect(hx - 5 - dustPhase * 3, hy - 4 - (dustPhase % 3), 2, 1);

      drawPixelfxHero(ctx, {
        classId: hSpec.classId,
        gender: hSpec.gender,
        equipment: getClassShowcaseEquipment(hSpec.classId),
        x: hx,
        y: hy,
        rigScale: 0.82,
        drawScale: 1,
        walkFrame: (walkFrame + idx) % 4,
        facing: 1,
        animState: "run",
        sprinting: true,
        time: this.animT + idx * 0.4,
      });
    }

    // Plane 6: Ultra-fast foreground silhouette grass tufts with backlit sunrise rims (280 px/s)
    const ultraScroll = Math.floor(bt * 280);
    for (let i = 0; i < 16; i++) {
      const fx = (((i * 40 - ultraScroll) % (this.w + 48)) + (this.w + 48)) % (this.w + 48) - 24;
      const fh = 8 + (i % 3) * 5;
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(fx, 244 - fh, 3, fh);
      ctx.fillRect(fx + 3, 244 - fh + 3, 2, fh - 3);
      ctx.fillStyle = "#224a38";
      ctx.fillRect(fx, 244 - fh, 1, Math.min(4, fh));
    }

    if (bt < 0.16) {
      this.drawBayerFlashWipe(ctx, 1 - bt / 0.16, ONBOARDING_PALETTE.goldRivets);
    } else if (bt > 2.52) {
      this.drawBayerFlashWipe(ctx, (bt - 2.52) / 0.18, ONBOARDING_PALETTE.voidViolet);
    }
    this.drawCinemaLetterbox(ctx, 26);
  }

  /**
   * Beat 3 (4.60s..6.55s): Dramatic Boss Climax —
   * Stormy monochrome ruins with branching lightning & diagonal rain, canonical Ultra-HD THE ERASER
   * rising inside a swirling Bayer-dithered Void Vortex, Heroes unleashing a converging 9-Element Prism Surge!
   */
  private renderIntroBeat3(ctx: CanvasRenderingContext2D, bt: number): void {
    const clashActive = bt >= 0.82;
    const shakeAmp = clashActive && bt < 1.85 ? 2.6 : bt > 0.16 && bt < 0.32 ? 1.4 : 0;
    const shakeX = shakeAmp > 0 ? Math.round(Math.sin(bt * 62) * shakeAmp) : 0;
    const shakeY = shakeAmp > 0 ? Math.round(Math.cos(bt * 51) * (shakeAmp * 0.7)) : 0;

    ctx.drawImage(this.introBeat3SkyBake, 0, 0);

    const lightning1 = bt > 0.16 && bt < 0.34;
    const lightning2 = bt > 0.84 && bt < 1.04;
    const lightningFlash = lightning1 || lightning2;

    // Multi-lobed storm cumulonimbus clouds (flashing lavender-white during lightning strikes)
    for (let i = 0; i < 6; i++) {
      const cx = Math.round((((i * 94 - bt * 20) % (this.w + 96)) + (this.w + 96)) % (this.w + 96) - 48);
      const cy = 34 + (i % 2) * 8;
      const bodyCol = lightningFlash ? "#4f3278" : "#160c26";
      const rimCol = lightningFlash ? "#a98ae6" : "#2c194a";
      this.drawPixelEllipse(ctx, cx + 22, cy, 26, 9, bodyCol);
      this.drawPixelEllipse(ctx, cx + 48, cy + 2, 30, 10, bodyCol);
      this.drawPixelEllipse(ctx, cx + 70, cy, 22, 8, bodyCol);
      ctx.fillStyle = rimCol;
      ctx.fillRect(cx + 10, cy + 7, 64, 2);
    }

    // Branching multi-fork pixel lightning bolts
    if (lightningFlash) {
      let lx = (lightning1 ? 306 : 262) + shakeX;
      let ly = 26;
      for (let seg = 0; seg < 9; seg++) {
        const nx = lx + (seg % 2 === 0 ? -11 : 13);
        const ny = ly + 14;
        ctx.fillStyle = ONBOARDING_PALETTE.voidViolet;
        ctx.fillRect(Math.min(lx, nx) - 1, ly - 1, Math.abs(nx - lx) + 5, 5);
        ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
        ctx.fillRect(Math.min(lx, nx), ly, Math.abs(nx - lx) + 3, 2);
        ctx.fillRect(nx, ly, 2, 15);
        if (seg === 3 || seg === 6) {
          ctx.fillRect(nx + (seg === 3 ? 4 : -14), ly + 4, 12, 2);
          ctx.fillRect(nx + (seg === 3 ? 14 : -14), ly + 6, 2, 9);
        }
        lx = nx;
        ly = ny;
      }
    }

    // Shattered Gothic Colorless Ruins monoliths with jagged broken tops
    const ruinSpires = [
      { x: 238, w: 18, h: 60 },
      { x: 274, w: 24, h: 94 },
      { x: 406, w: 26, h: 88 },
      { x: 442, w: 20, h: 66 },
    ];
    for (let si = 0; si < ruinSpires.length; si++) {
      const sp = ruinSpires[si];
      const rx = sp.x + shakeX;
      const ry = 194 - sp.h + shakeY;
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(rx - 1, ry - 1, sp.w + 2, sp.h + 12);
      ctx.fillStyle = "#2b2838";
      ctx.fillRect(rx, ry, sp.w, sp.h + 10);
      // Jagged broken crenellation crown
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(rx + (si % 2 === 0 ? 4 : 8), ry - 1, 6, 5);
      ctx.fillStyle = lightningFlash ? "#d8d0f8" : "#56516d";
      ctx.fillRect(rx, ry, 3, sp.h);
      ctx.fillRect(rx, ry, sp.w, 2);
      // Cracked gothic window slit
      ctx.fillStyle = "#0e0a1a";
      ctx.fillRect(rx + (sp.w >> 1) - 2, ry + 14, 4, 16);
      ctx.fillRect(rx + (sp.w >> 1) - 1, ry + 12, 2, 2);
    }

    // Floating shattered debris shards & glitch motes spiraling toward THE ERASER
    for (let i = 0; i < 10; i++) {
      const fx = 272 + ((i * 27) % 184) + shakeX;
      const fy = Math.round(62 + ((i * 19) % 92) + Math.sin(bt * 4.5 + i) * 5) + shakeY;
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(fx - 1, fy - 1, 6, 5);
      ctx.fillStyle = i % 3 === 0 ? "#f04898" : i % 2 === 0 ? "#8a86a4" : ONBOARDING_PALETTE.iceCyan;
      ctx.fillRect(fx, fy, 4, 3);
    }

    // Canonical Colossal Boss — THE ERASER rising from the monochrome storm (real Ultra-HD sprite + circular vortex!)
    const rise = easeOutCubic(Math.min(1, bt / 0.65));
    const ex = 358 + shakeX;
    const ey = Math.round(206 - rise * 18 + Math.sin(bt * 4.2) * 3) + shakeY;
    this.drawSculptedEraserBoss(ctx, ex, ey, bt, lightningFlash, clashActive);

    // Craggy layered foreground rocky cliff ledge + ruined stone pillar on left (cohesive rock silhouette)
    const cliffY = 178 + shakeY;
    ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
    ctx.fillRect(6 + shakeX, cliffY - 40, 14, 42);
    ctx.fillStyle = "#3a3552";
    ctx.fillRect(7 + shakeX, cliffY - 39, 12, 40);
    ctx.fillStyle = "#675f8a";
    ctx.fillRect(7 + shakeX, cliffY - 39, 3, 38);
    const cliffRows: ReadonlyArray<[number, number, number]> = [
      [0, 152, 10],
      [10, 158, 12],
      [22, 146, 14],
      [36, 138, 16],
      [52, 128, 22],
    ];
    // Pass 1: single outer ink silhouette so no horizontal black shelf seams cut through the rock body
    ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
    for (const [dy, cw, ch] of cliffRows) {
      ctx.fillRect(0, cliffY + dy - 2, cw + 3, ch + 4);
    }
    // Pass 2: solid tiered slate rock body + sunlit right-facing rock bevels
    for (const [dy, cw, ch] of cliffRows) {
      ctx.fillStyle = dy < 18 ? "#2d2746" : dy < 36 ? "#221d36" : "#171326";
      ctx.fillRect(0, cliffY + dy, cw, ch);
      ctx.fillStyle = "#4c4470";
      ctx.fillRect(Math.max(0, cw - 11), cliffY + dy + 1, 9, Math.max(2, ch - 2));
      ctx.fillStyle = "#6d6496";
      ctx.fillRect(Math.max(0, cw - 4), cliffY + dy + 1, 2, Math.max(2, ch - 3));
    }
    // Subtle carved rock fissures & ledges across cliff face
    ctx.fillStyle = "#161124";
    ctx.fillRect(18, cliffY + 14, 34, 3);
    ctx.fillRect(46, cliffY + 17, 14, 2);
    ctx.fillRect(78, cliffY + 28, 40, 3);
    ctx.fillRect(28, cliffY + 42, 46, 3);
    // Restored emerald moss & sunlit grass lip along the hero cliff top
    ctx.fillStyle = "#62d67a";
    ctx.fillRect(0, cliffY - 2, 146, 2);
    ctx.fillStyle = ONBOARDING_PALETTE.restoredGrassDark;
    ctx.fillRect(0, cliffY, 150, 3);
    for (let gx = 4; gx < 144; gx += 14) {
      ctx.fillStyle = "#1d6342";
      ctx.fillRect(gx, cliffY + 2, 6, 3 + (gx % 3));
    }

    // Supporting Chroma Mage & Chroma Ranger charging elemental streams on the cliff!
    drawPixelfxHero(ctx, {
      classId: "chroma_mage",
      gender: "female",
      equipment: getClassShowcaseEquipment("chroma_mage"),
      x: 44 + shakeX,
      y: cliffY + 2,
      rigScale: 0.8,
      drawScale: 1,
      walkFrame: 0,
      facing: 1,
      animState: "charge",
      chargePct: 0.9,
      time: this.animT,
    });
    drawPixelfxHero(ctx, {
      classId: "chroma_ranger",
      gender: "female",
      equipment: getClassShowcaseEquipment("chroma_ranger"),
      x: 84 + shakeX,
      y: cliffY + 2,
      rigScale: 0.8,
      drawScale: 1,
      walkFrame: 0,
      facing: 1,
      animState: "charge",
      chargePct: 0.9,
      time: this.animT,
    });

    // Equipped Prism Knight leaping off the cliff edge with quantized attack steps (100% cache hit!)
    const leapU = easeOutQuad(Math.min(1, Math.max(0, (bt - 0.28) / 0.6)));
    const hx = Math.round(114 + leapU * 54) + shakeX;
    const hy = Math.round(cliffY - Math.sin(leapU * Math.PI * 0.78) * 46);
    const rawAtk = Math.min(0.95, Math.max(0.18, (bt - 0.72) * 1.15));
    const stepIdx = Math.min(BEAT3_ATTACK_STEPS.length - 1, Math.floor(rawAtk * BEAT3_ATTACK_STEPS.length));
    const atkStep = BEAT3_ATTACK_STEPS[stepIdx];

    // Luminous pixel-stepped rainbow-cyan crescent aura around leaping Knight
    if (bt >= 0.45 && bt < 1.45) {
      const su = Math.min(1, (bt - 0.45) / 0.75);
      for (let a = 0; a < 11; a++) {
        const ang = -1.25 + (a / 10) * 2.2;
        const sr = 20 + Math.round(su * 10);
        const sx = Math.round(hx + 8 + Math.cos(ang) * sr);
        const sy = Math.round(hy - 16 + Math.sin(ang) * sr);
        ctx.fillStyle = ELEMENT_PILLAR_COLORS[a % ELEMENT_PILLAR_COLORS.length];
        ctx.fillRect(sx - 2, sy - 1, 5, 3);
        ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
        ctx.fillRect(sx, sy, 2, 1);
      }
    }

    drawPixelfxHero(ctx, {
      classId: "prism_knight",
      gender: "male",
      equipment: getClassShowcaseEquipment("prism_knight"),
      x: hx,
      y: hy,
      rigScale: 0.94,
      drawScale: 1,
      walkFrame: 1,
      facing: 1,
      animState: bt >= 0.72 ? "attack" : "dash",
      attackKind: "cleave",
      attackProgress: atkStep,
      dashAngle: -0.35,
      time: this.animT,
    });

    // 0.82s..1.95s: Converging 9-Element Prism Surge vs THE ERASER's Void-Bleach Abyss Beam!
    if (clashActive) {
      const clashT = bt - 0.82;
      const push = Math.round(Math.sin(clashT * 14) * 4 + clashT * 18);
      const meetX = Math.min(312, 246 + push) + shakeX;
      const meetY = Math.round(ey - 64);

      // Continuous flowing curved elemental ribbons from Mage (cyan-magenta) & Ranger (emerald-gold) into Knight's blade!
      const bladeX = hx + 14;
      const bladeY = meetY;
      const pulseOff = Math.floor(clashT * 28);
      for (let step = 0; step < 34; step++) {
        const u = step / 33;
        const mx = Math.round(52 + shakeX + u * (bladeX - (52 + shakeX)));
        const my = Math.round(cliffY - 26 + u * (bladeY - (cliffY - 26)) - Math.sin(u * Math.PI) * 16);
        const mageHighlight = ((step - pulseOff) & 7) === 0;
        ctx.fillStyle = mageHighlight
          ? ONBOARDING_PALETTE.prismWhite
          : step % 3 === 0
            ? ONBOARDING_PALETTE.chromaPink
            : ONBOARDING_PALETTE.iceCyan;
        ctx.fillRect(mx, my - 1, 5, mageHighlight ? 3 : 2);

        const rx = Math.round(92 + shakeX + u * (bladeX - (92 + shakeX)));
        const ry = Math.round(cliffY - 14 + u * (bladeY - (cliffY - 14)) + Math.sin(u * Math.PI) * 8);
        const rangerHighlight = ((step - pulseOff + 3) & 7) === 0;
        ctx.fillStyle = rangerHighlight
          ? ONBOARDING_PALETTE.prismWhite
          : step % 3 === 0
            ? ONBOARDING_PALETTE.goldRivets
            : ONBOARDING_PALETTE.natureGreen;
        ctx.fillRect(rx, ry - 1, 5, rangerHighlight ? 3 : 2);
      }

      // Hero's 9-Element Crystalline Prism Beam (Knight blade -> collision point)
      const prismW = Math.max(10, meetX - bladeX);
      for (let band = 0; band < 9; band++) {
        ctx.fillStyle = ELEMENT_PILLAR_COLORS[band];
        const yOff = (band - 4) * 2;
        ctx.fillRect(bladeX, meetY + yOff, prismW, 2);
      }
      // Pulsing white-hot prism core + traveling energy rings
      const coreH = 4 + (Math.floor(bt * 24) % 2) * 2;
      ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
      ctx.fillRect(bladeX, meetY - (coreH >> 1), prismW, coreH);
      for (let r = 0; r < 3; r++) {
        const ringX = bladeX + ((Math.floor(clashT * 210) + r * 36) % Math.max(12, prismW));
        ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
        ctx.fillRect(ringX, meetY - 12, 2, 24);
      }

      // THE ERASER's Void-Bleach Abyss Beam (chest Void-Eye & blade -> collision point)
      const bossMouthX = ex - 18;
      const voidW = Math.max(10, bossMouthX - meetX);
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(meetX, meetY - 13, voidW, 26);
      ctx.fillStyle = "#6c24a8";
      ctx.fillRect(meetX, meetY - 10, voidW, 20);
      ctx.fillStyle = "#f03888";
      ctx.fillRect(meetX, meetY - 7, voidW, 14);
      ctx.fillStyle = "#e6e0f8";
      ctx.fillRect(meetX, meetY - 3, voidW, 6);
      // Glitch static fragments ripping backward along the Void Beam
      for (let seg = 0; seg < voidW; seg += 10) {
        const zig = ((seg + Math.floor(bt * 95)) % 12) - 6;
        ctx.fillStyle = seg % 20 === 0 ? ONBOARDING_PALETTE.iceCyan : ONBOARDING_PALETTE.inkBlack;
        ctx.fillRect(meetX + seg, meetY + zig, 7, 2);
      }

      // Expanding 8-point faceted diamond collision starburst + cached 1px Bayer halo + flying sparks
      const burstR = Math.round(18 + clashT * 62);
      const qBurstR = Math.min(80, Math.max(24, Math.round(burstR / 16) * 16));
      this.drawBayerEllipse(ctx, meetX, meetY, qBurstR, Math.round(qBurstR * 0.72), 4, ONBOARDING_PALETTE.iceCyan);
      this.drawBayerEllipse(ctx, meetX, meetY, Math.round(qBurstR * 0.65), Math.round(qBurstR * 0.5), 6, ONBOARDING_PALETTE.goldRivets);
      ctx.fillStyle = ONBOARDING_PALETTE.goldRivets;
      ctx.fillRect(meetX - burstR, meetY - 2, burstR * 2, 5);
      ctx.fillRect(meetX - 2, meetY - burstR, 5, burstR * 2);
      const diag = Math.round(burstR * 0.62);
      for (let d = -diag; d <= diag; d += 4) {
        ctx.fillStyle = d % 8 === 0 ? ONBOARDING_PALETTE.iceCyan : ONBOARDING_PALETTE.chromaPink;
        ctx.fillRect(meetX + d - 2, meetY + d - 2, 4, 4);
        ctx.fillRect(meetX + d - 2, meetY - d - 2, 4, 4);
      }
      for (let sp = 0; sp < 16; sp++) {
        const ang = (sp / 16) * Math.PI * 2 + clashT * 5.4;
        const rad = 18 + ((sp * 13 + Math.floor(clashT * 115)) % 56);
        const sx = Math.round(meetX + Math.cos(ang) * rad);
        const sy = Math.round(meetY + Math.sin(ang) * rad * 0.75);
        ctx.fillStyle = sp % 2 === 0 ? ELEMENT_PILLAR_COLORS[sp % 9] : ONBOARDING_PALETTE.prismWhite;
        ctx.fillRect(sx - 1, sy - 1, 3, 2);
      }
      // Faceted diamond hot core
      const coreR = Math.min(46, Math.round(9 + clashT * 28));
      for (let r = -coreR; r <= coreR; r += 3) {
        const rw = Math.max(2, (coreR - Math.abs(r)) * 2);
        ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
        ctx.fillRect(meetX - (rw >> 1), meetY + r, rw, 3);
      }

      // Climax (bt > 1.38s): Prism Surge erupts skyward into the 7-Color Rainbow Pillar bridging straight into login_bg.png!
      if (bt > 1.38) {
        const pillarU = easeOutCubic(Math.min(1, (bt - 1.38) / 0.36));
        ctx.save();
        ctx.globalAlpha = pillarU * 0.75;
        const pW = Math.round(77 * pillarU);
        const pStart = Math.round(386 - pW / 2);
        for (let b = 0; b < 7; b++) {
          ctx.fillStyle = ELEMENT_PILLAR_COLORS[b];
          const bw = Math.max(2, Math.ceil(pW / 7));
          ctx.fillRect(pStart + b * bw, 26, bw, this.h - 52);
        }
        ctx.restore();
      }
    }

    // Diagonal windswept storm rain streaks across foreground
    ctx.save();
    ctx.globalAlpha = lightningFlash ? 0.45 : 0.24;
    ctx.fillStyle = "#b8c6ef";
    for (let r = 0; r < 22; r++) {
      const rx = (((r * 37 - Math.floor(bt * 240)) % (this.w + 40)) + (this.w + 40)) % (this.w + 40) - 20;
      const ry = 28 + (((r * 53 + Math.floor(bt * 340)) % (this.h - 56)));
      ctx.fillRect(rx, ry, 1, 5);
      ctx.fillRect(rx - 1, ry + 4, 1, 4);
    }
    ctx.restore();

    this.drawCinemaLetterbox(ctx, 26);

    // Final climax white-gold Bayer flash into Beat 4 Title Reveal!
    if (bt > 1.56) {
      const fk = Math.min(1, (bt - 1.56) / 0.38);
      this.drawBayerFlashWipe(ctx, fk, ONBOARDING_PALETTE.prismWhite);
    }
  }

  /**
   * Renders canonical Ultra-HD THE ERASER (`boss_the_eraser` 64x62 @ 2x scale = 128x124) framed by a
   * swirling circular 1px Bayer-dithered Void Vortex, orbiting chromatic glitch runes, and seraphic fallback.
   */
  private drawSculptedEraserBoss(
    ctx: CanvasRenderingContext2D,
    ex: number,
    ey: number,
    bt: number,
    lightningFlash: boolean,
    clashActive: boolean
  ): void {
    const centerY = ey - 62;

    // Circular 1px Bayer-dithered Void Abyss Vortex behind THE ERASER (3 cached drawImages, smooth alpha pulse!)
    ctx.save();
    ctx.globalAlpha = 0.78 + 0.2 * Math.sin(bt * 8);
    this.drawBayerEllipse(ctx, ex, centerY, 74, 64, 3, "#4a1b7a");
    this.drawBayerEllipse(ctx, ex, centerY, 54, 46, 5, "#8b1d5e");
    ctx.globalAlpha = 0.92;
    this.drawBayerEllipse(ctx, ex, centerY, 34, 30, 6, "#190b28");
    ctx.restore();

    // Orbiting chromatic-glitch void runes encircling the boss
    for (let i = 0; i < 8; i++) {
      const ang = bt * 2.4 + (i * Math.PI * 2) / 8;
      const rx = Math.round(ex + Math.cos(ang) * 62);
      const ry = Math.round(centerY + Math.sin(ang) * 44);
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(rx - 2, ry - 2, 5, 5);
      ctx.fillStyle = i % 2 === 0 ? "#f03888" : ONBOARDING_PALETTE.iceCyan;
      ctx.fillRect(rx - 1, ry - 1, 3, 3);
    }

    // Prefer the real canonical Ultra-HD boss_the_eraser sprite from codixel-enemies.png!
    const poseKey = clashActive ? "left:atk" : bt >= 0.45 ? "left:windup" : "left";
    const drewAtlas = drawCodixelAtlasFrame(ctx, "boss_the_eraser", poseKey, ex, ey, 2);
    if (drewAtlas) {
      // Subtle crackling glitch-lightning sparks around the wings & chest Void-Eye
      const eyeY = centerY - 2;
      if (lightningFlash || clashActive) {
        ctx.fillStyle = ONBOARDING_PALETTE.prismWhite;
        ctx.fillRect(ex - 24, eyeY - 2, 5, 5);
        ctx.fillStyle = "#f03888";
        ctx.fillRect(ex - 26, eyeY - 1, 9, 2);
      }
      return;
    }

    // Seraphic Void-Boss fallback (Node tests or before PNG decodes): 6 jagged glitch-wings + crescent halo + chest eye
    const rim = lightningFlash ? "#f2ecff" : "#9d88c8";
    this.drawPixelEllipse(ctx, ex, centerY - 46, 22, 7, ONBOARDING_PALETTE.inkBlack);
    this.drawPixelEllipse(ctx, ex, centerY - 46, 18, 5, "#7b6c9e");
    this.drawPixelEllipse(ctx, ex, centerY - 44, 14, 4, "#220f38");
    for (let w = 0; w < 3; w++) {
      const wy = centerY - 24 + w * 18;
      const span = 46 - w * 6;
      const flap = Math.round(Math.sin(bt * 7 + w) * 3);
      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(ex - span, wy - 4 + flap, span * 2, 10);
      ctx.fillStyle = w === 0 ? "#857a9e" : "#4b3c68";
      ctx.fillRect(ex - span + 2, wy - 2 + flap, span * 2 - 4, 6);
      ctx.fillStyle = w % 2 === 0 ? ONBOARDING_PALETTE.iceCyan : "#f03888";
      ctx.fillRect(ex - span + 2, wy - 2 + flap, 6, 3);
      ctx.fillRect(ex + span - 8, wy - 2 + flap, 6, 3);
    }
    this.drawPixelEllipse(ctx, ex, centerY - 24, 14, 18, ONBOARDING_PALETTE.inkBlack);
    this.drawPixelEllipse(ctx, ex, centerY - 24, 11, 15, "#3a2d54");
    this.drawPixelEllipse(ctx, ex, centerY + 4, 22, 28, ONBOARDING_PALETTE.inkBlack);
    this.drawPixelEllipse(ctx, ex, centerY + 4, 19, 24, "#251b38");
    ctx.fillStyle = rim;
    ctx.fillRect(ex - 4, centerY - 38, 3, 18);
    this.drawPixelEllipse(ctx, ex - 4, centerY, 12, 12, ONBOARDING_PALETTE.inkBlack);
    this.drawPixelEllipse(ctx, ex - 4, centerY, 9, 9, "#a030ff");
    this.drawPixelEllipse(ctx, ex - 4, centerY, 5, 5, ONBOARDING_PALETTE.prismWhite);
    ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
    ctx.fillRect(ex - 6, centerY - 2, 3, 4);
  }

  /** Draws a crisp 16-bit nearest-neighbor filled ellipse using horizontal integer pixel spans (zero anti-alias blur). */
  private drawPixelEllipse(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string
  ): void {
    if (rx <= 0 || ry <= 0) return;
    ctx.fillStyle = color;
    const step = ry >= 14 ? 2 : 1;
    for (let dy = -ry; dy <= ry; dy += step) {
      const ny = dy / ry;
      const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - ny * ny)));
      if (span <= 0) continue;
      ctx.fillRect(Math.round(cx - span), Math.round(cy + dy), span * 2, step);
    }
  }

  /**
   * Blits a cached ultra-fine 1px 4x4 Bayer-dithered pixel ellipse in a SINGLE drawImage call!
   * Avoids per-frame CanvasPattern shader churn (100x faster on software GPUs & 2x finer SNES pixel dithering).
   */
  private drawBayerEllipse(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    level: number,
    color: string
  ): void {
    const irx = Math.max(1, Math.round(rx));
    const iry = Math.max(1, Math.round(ry));
    const lvl = Math.max(1, Math.min(15, Math.round(level)));
    const key = `${irx}x${iry}:${lvl}:${color}`;
    let sprite = this.bayerEllipseCache.get(key);
    if (!sprite && typeof document !== "undefined" && typeof document.createElement === "function") {
      const w = irx * 2 + 1;
      const h = iry * 2 + 1;
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const sctx = cv.getContext("2d");
      if (sctx && typeof sctx.createImageData === "function" && typeof sctx.putImageData === "function") {
        const hexStr = color.startsWith("#") && color.length === 7 ? color.slice(1) : "ffffff";
        const n = parseInt(hexStr, 16);
        const r = (n >> 16) & 255;
        const g = (n >> 8) & 255;
        const b = n & 255;
        const img = sctx.createImageData(w, h);
        const d = img.data;
        const invRx2 = 1 / (irx * irx);
        const invRy2 = 1 / (iry * iry);
        for (let py = 0; py < h; py++) {
          const dy = py - iry;
          const dyTerm = dy * dy * invRy2;
          if (dyTerm > 1) continue;
          const bRow = BAYER_4X4[py & 3];
          const rowOff = py * w * 4;
          for (let px = 0; px < w; px++) {
            const dx = px - irx;
            const dist2 = dx * dx * invRx2 + dyTerm;
            if (dist2 > 1) continue;
            // Smooth radial edge feathering via Bayer threshold falloff
            const localLvl = dist2 > 0.56 ? Math.max(1, Math.round(lvl * (1 - dist2) / 0.44)) : lvl;
            if (localLvl > bRow[px & 3]) {
              const i = rowOff + px * 4;
              d[i] = r;
              d[i + 1] = g;
              d[i + 2] = b;
              d[i + 3] = 255;
            }
          }
        }
        sctx.putImageData(img, 0, 0);
        if (this.bayerEllipseCache.size > 48) {
          const oldest = this.bayerEllipseCache.keys().next().value;
          if (oldest !== undefined) {
            releaseCanvas(this.bayerEllipseCache.get(oldest));
            this.bayerEllipseCache.delete(oldest);
          }
        }
        this.bayerEllipseCache.set(key, cv);
        sprite = cv;
      }
    }
    if (sprite && isCanvasDrawable(sprite)) {
      ctx.drawImage(sprite, Math.round(cx - irx), Math.round(cy - iry));
      return;
    }
    // Lightweight fallback for minimal mock canvas contexts (Node unit tests)
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * (lvl / 16);
    this.drawPixelEllipse(ctx, cx, cy, irx, iry, color);
    ctx.globalAlpha = prevAlpha;
  }

  /** Renders beveled metallic gold 16-bit pixel title text with drop shadow and animated specular gleam. */
  private drawBeveledTitleCentered(
    ctx: CanvasRenderingContext2D,
    text: string,
    cx: number,
    y: number,
    scale: number,
    bt: number
  ): void {
    const tw = textWidth(text, "big") * scale;
    const x0 = Math.round(cx - tw / 2);
    const sweepX = ((bt * 120) % (tw + 90)) - 45;
    // Deep drop shadow + dark outline
    ctx.fillStyle = "#080612";
    rasterText(text, "big", (gx: number, gy: number) => {
      ctx.fillRect(x0 + gx * scale - 1, y + gy * scale + 1, scale + 2, scale + 2);
      ctx.fillRect(x0 + gx * scale - 1, y + gy * scale - 1, scale + 2, scale + 2);
    });
    // Beveled metallic gold body + cream highlight top + traveling specular shine
    rasterText(text, "big", (gx: number, gy: number) => {
      const px = x0 + gx * scale;
      const py = y + gy * scale;
      const rel = px - x0;
      const onGleam = Math.abs(rel - sweepX - gy * 4) < 10;
      ctx.fillStyle = onGleam
        ? ONBOARDING_PALETTE.prismWhite
        : gy <= 1
          ? "#fff2a6"
          : gy <= 4
            ? ONBOARDING_PALETTE.goldRivets
            : "#c98524";
      ctx.fillRect(px, py, scale, scale);
    });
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
    tile.width = 4;
    tile.height = 4;
    const tctx = tile.getContext("2d");
    if (tctx) {
      tctx.fillStyle = color;
      for (let py = 0; py < 4; py++) {
        const row = BAYER_4X4[py];
        for (let px = 0; px < 4; px++) {
          if (level > row[px]) {
            tctx.fillRect(px, py, 1, 1);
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

  /** Sculpted 16-bit multi-puff cumulus pixel clouds with sunlit rims & warm shaded undersides. */
  private drawPixelClouds(ctx: CanvasRenderingContext2D, t: number, shiftX: number, sunlitRim = false): void {
    const drawStratum = (
      baseY: number,
      speed: number,
      shadeCol: string,
      bodyCol: string,
      rimColor: string,
      count: number
    ) => {
      for (let i = 0; i < count; i++) {
        const w = 46 + (i % 3) * 16;
        const rawX = (((i * 116 - t * speed + shiftX) % (this.w + 104)) + (this.w + 104)) % (this.w + 104);
        const x = Math.round(rawX - 52);
        const y = baseY + (i % 2) * 10;
        // Rounded multi-puff cumulus body
        ctx.fillStyle = shadeCol;
        ctx.fillRect(x + 2, y + 2, w - 4, 4);
        ctx.fillStyle = bodyCol;
        ctx.fillRect(x, y, w, 4);
        ctx.fillRect(x + 6, y - 4, Math.round(w * 0.42), 5);
        ctx.fillRect(x + Math.round(w * 0.34), y - 7, Math.round(w * 0.36), 8);
        ctx.fillRect(x + Math.round(w * 0.62), y - 3, Math.round(w * 0.28), 4);
        if (sunlitRim) {
          // Warm golden-peach rim light on lower cloud belly + sun-facing eastern puffs
          ctx.fillStyle = rimColor;
          ctx.fillRect(x + Math.round(w * 0.38), y - 7, Math.round(w * 0.30), 2);
          ctx.fillRect(x + Math.round(w * 0.64), y - 3, Math.round(w * 0.24), 1);
          ctx.fillRect(x + 4, y + 4, w - 8, 1);
        }
      }
    };
    drawStratum(38, 3.5, "#3a255e", "#5b3b7c", "#f5b87e", 5);
    drawStratum(68, 6.2, "#59356e", "#8e527e", "#ffe8a6", 5);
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

      ctx.save();
      ctx.globalAlpha = pulse * 0.35;
      ctx.fillStyle = col;
      ctx.fillRect(px - 2, 10 + offsetY, 5, baseY - 16 - offsetY);
      ctx.globalAlpha = pulse * 0.72;
      ctx.fillRect(px, 24 + offsetY, 1, baseY - 30 - offsetY);
      ctx.restore();

      ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
      ctx.fillRect(px - 2, baseY - 12, 5, 14);
      ctx.fillStyle = ONBOARDING_PALETTE.bleachMid;
      ctx.fillRect(px - 1, baseY - 11, 3, 12);
      ctx.fillStyle = col;
      ctx.fillRect(px - 1, baseY - 14, 3, 3);
    }
  }

  private drawMistLayers(ctx: CanvasRenderingContext2D, t: number, shiftX: number): void {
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
        const x = Math.round(
          ((((i * 96 - t * s.speed + shiftX) % (this.w + 120)) + (this.w + 120)) % (this.w + 120)) - 60
        );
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
    const ledgeX = Math.round(286 + shiftX);
    const ledgeY = Math.round(212 + shiftY);
    ctx.fillStyle = ONBOARDING_PALETTE.inkBlack;
    ctx.fillRect(ledgeX - 42, ledgeY, 240, 80);
    ctx.fillStyle = ONBOARDING_PALETTE.voidNight;
    ctx.fillRect(ledgeX - 38, ledgeY + 2, 232, 74);
    ctx.fillStyle = ONBOARDING_PALETTE.bleachDark;
    ctx.fillRect(ledgeX - 36, ledgeY + 2, 160, 4);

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
