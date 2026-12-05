import { drawPixelfxHero } from "./pixelfxHeroModels";
import {
  ELEMENT_PILLAR_COLORS,
  ONBOARDING_PALETTE,
  drawBayerDitherBand,
} from "../ui/theme/palette";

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

  // Pre-baked offscreen layers (static dusk gradient, distant ruins, town skyline)
  private readonly skyBake: HTMLCanvasElement;
  private readonly horizonBake: HTMLCanvasElement;
  private readonly townBake: HTMLCanvasElement;

  private readonly particles: SceneParticle[] = [];
  private fpsState: FpsMonitorState;
  private fpsAccumTime = 0;
  private fpsAccumFrames = 0;

  private pointerOffsetX = 0;
  private pointerOffsetY = 0;
  private targetOffsetX = 0;
  private targetOffsetY = 0;
  private animT = 0;
  private rafId = 0;
  private lastNow = 0;
  private running = false;

  private boundMouseMove: ((e: MouseEvent) => void) | null = null;
  private boundOrientation: ((e: DeviceOrientationEvent) => void) | null = null;
  private boundVisibility: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.ctx = canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;

    const initialCap = isMobileClient() ? 60 : 160;
    this.fpsState = { lowFpsSeconds: 0, maxCap: initialCap, activeCap: initialCap };
    this.initParticlePool(initialCap);

    this.skyBake = this.createLayerCanvas(this.w, this.h);
    this.horizonBake = this.createLayerCanvas(this.w + 24, this.h);
    this.townBake = this.createLayerCanvas(this.w + 36, this.h);

    this.bakeStaticSky();
    this.bakeHorizonRuinsAndPillars();
    this.bakeMidgroundTown();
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
    const ctx = this.skyBake.getContext("2d")!;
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
    const ctx = this.horizonBake.getContext("2d")!;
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
    const ctx = this.townBake.getContext("2d")!;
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
        const dt = Math.min(0.05, rawDt);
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
    const reduced = prefersReducedMotion();
    if (!reduced) {
      this.animT += dt;
      this.pointerOffsetX += (this.targetOffsetX - this.pointerOffsetX) * Math.min(1, dt * 6);
      this.pointerOffsetY += (this.targetOffsetY - this.pointerOffsetY) * Math.min(1, dt * 6);
    } else {
      this.pointerOffsetX = 0;
      this.pointerOffsetY = 0;
    }

    const ox = this.pointerOffsetX;
    const oy = this.pointerOffsetY;
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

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

      ctx.save();
      ctx.globalAlpha = p.alpha * (0.65 + 0.35 * Math.sin(this.animT * 3 + p.phase));
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x + shiftX * 0.5), Math.round(p.y), p.size, p.size);
      ctx.restore();
    }
  }

  private drawStaticReducedParticles(ctx: CanvasRenderingContext2D): void {
    const cap = Math.min(24, this.particles.length);
    for (let i = 0; i < cap; i++) {
      const p = this.particles[i];
      ctx.save();
      ctx.globalAlpha = p.alpha * 0.5;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      ctx.restore();
    }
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
