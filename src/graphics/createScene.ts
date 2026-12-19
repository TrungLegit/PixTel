import { CLASSES } from "../data/classes";
import type { ClassId, HeroGender } from "../data/types";
import { isCanvasDrawable, releaseCanvas } from "../vfx/graphicsSafety";
import { PIXELFX_MODS } from "../vfx/vfxManager";
import { clearFrame, createFrame, createFx, PAL } from "../vfx/pixelfx/core/index.js";
import type { PixelfxFrame, PixelfxInstance } from "../vfx/pixelfxTypes";
import { ONBOARDING_PALETTE, drawBayerDitherBand } from "../ui/theme/palette";
import { prefersReducedMotion } from "./loginScene";
import {
  drawPixelfxHero,
  getClassShowcaseEquipment,
  type HeroAttackKind,
} from "./pixelfxHeroModels";

const ACTIVE_CREATE_SCENES = new Set<CreateSceneRenderer>();

/** Releases offscreen pre-game canvases across all active CreateSceneRenderer instances. */
export function releaseCreateSceneOffscreenCaches(): void {
  for (const scene of ACTIVE_CREATE_SCENES) {
    scene.releaseOffscreenCaches();
  }
}

export type CreatePreviewSkillMode = "idle" | "E" | "Q";

interface StageParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

const PREVIEW_DURATION_SEC = 2.6;

export class CreateSceneRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly w = 480;
  private readonly h = 270;

  private readonly bgBake: HTMLCanvasElement;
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
  private readonly particles: StageParticle[] = [];

  private classId: ClassId = "prism_knight";
  private gender: HeroGender = "male";
  private previewMode: CreatePreviewSkillMode = "idle";
  private previewTimer = 0;
  private firedCues = new Set<number>();
  private animT = 0;
  private frameAccum = 0;
  private rafId = 0;
  private lastNow = 0;
  private running = false;
  private cachesReleased = false;
  private boundVisibility: (() => void) | null = null;
  private onPreviewChange?: (mode: CreatePreviewSkillMode) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onPreviewChange?: (mode: CreatePreviewSkillMode) => void
  ) {
    this.canvas = canvas;
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.ctx = canvas.getContext("2d")!;
    if (this.ctx) this.ctx.imageSmoothingEnabled = false;
    this.onPreviewChange = onPreviewChange;

    this.bgBake = document.createElement("canvas");
    this.bgBake.width = this.w;
    this.bgBake.height = this.h;
    this.bakeBackdrop();

    this.fxColorCanvas = document.createElement("canvas");
    this.fxColorCanvas.width = 200;
    this.fxColorCanvas.height = 120;
    this.fxColorCtx = this.fxColorCanvas.getContext("2d")!;
    this.fxColorImg = this.fxColorCtx.createImageData(200, 120);
    this.fxColorU32 = new Uint32Array(this.fxColorImg.data.buffer);

    this.fxLightCanvas = document.createElement("canvas");
    this.fxLightCanvas.width = 200;
    this.fxLightCanvas.height = 120;
    this.fxLightCtx = this.fxLightCanvas.getContext("2d")!;
    this.fxLightImg = this.fxLightCtx.createImageData(200, 120);
    this.fxLightU32 = new Uint32Array(this.fxLightImg.data.buffer);

    this.fxFrame = createFrame(200, 120, 0, 0);

    for (let i = 0; i < 42; i++) {
      this.particles.push({
        x: 110 + ((i * 61) % 260),
        y: 64 + ((i * 43) % 156),
        vx: ((i % 3) - 1) * 4,
        vy: -7 - (i % 5) * 2.2,
        size: i % 4 === 0 ? 2 : 1,
        phase: (i * 0.63) % (Math.PI * 2),
      });
    }
    ACTIVE_CREATE_SCENES.add(this);
  }

  private ensureOffscreenCaches(): void {
    if (this.canvas.width !== this.w || this.canvas.height !== this.h) {
      this.canvas.width = this.w;
      this.canvas.height = this.h;
      if (this.ctx) this.ctx.imageSmoothingEnabled = false;
    }
    if (
      !this.cachesReleased &&
      isCanvasDrawable(this.bgBake) &&
      isCanvasDrawable(this.fxColorCanvas) &&
      isCanvasDrawable(this.fxLightCanvas)
    ) {
      return;
    }
    this.bgBake.width = this.w;
    this.bgBake.height = this.h;
    this.bakeBackdrop();
    this.fxColorCanvas.width = 200;
    this.fxColorCanvas.height = 120;
    if (this.fxColorCtx) this.fxColorCtx.imageSmoothingEnabled = false;
    this.fxLightCanvas.width = 200;
    this.fxLightCanvas.height = 120;
    if (this.fxLightCtx) this.fxLightCtx.imageSmoothingEnabled = false;
    this.cachesReleased = false;
  }

  /** Releases pre-game offscreen canvases to free mobile VRAM (lazily rebuilt if render/start is called later). */
  releaseOffscreenCaches(): void {
    this.fxList.length = 0;
    releaseCanvas(this.bgBake);
    releaseCanvas(this.fxColorCanvas);
    releaseCanvas(this.fxLightCanvas);
    releaseCanvas(this.canvas);
    this.cachesReleased = true;
  }

  /** Stops the animation loop and releases all offscreen VRAM canvases. */
  dispose(): void {
    this.stop();
    this.releaseOffscreenCaches();
    ACTIVE_CREATE_SCENES.delete(this);
  }

  /** Renders a frame (lazily rebuilding offscreen caches if previously released). */
  render(): void {
    this.renderFrame();
  }

  private bakeBackdrop(): void {
    const c = this.bgBake.getContext("2d");
    if (!c) return;
    c.imageSmoothingEnabled = false;

    // Dusk gradient sky (dithered)
    drawBayerDitherBand(c, 0, 0, this.w, 60, ONBOARDING_PALETTE.skyDusk1, ONBOARDING_PALETTE.skyDusk2, 1);
    drawBayerDitherBand(c, 0, 60, this.w, 60, ONBOARDING_PALETTE.skyDusk2, ONBOARDING_PALETTE.skyDusk3, 1);
    drawBayerDitherBand(c, 0, 120, this.w, 55, ONBOARDING_PALETTE.skyDusk3, ONBOARDING_PALETTE.skyDusk4, 1);
    drawBayerDitherBand(c, 0, 175, this.w, 95, ONBOARDING_PALETTE.skyDusk4, ONBOARDING_PALETTE.voidNight, 1);

    // Distant twilight peaks & ruins silhouette
    for (let x = 0; x < this.w; x += 2) {
      const h = 24 + Math.round(Math.sin(x * 0.024) * 12 + Math.cos(x * 0.06) * 6);
      c.fillStyle = ONBOARDING_PALETTE.skyDusk2;
      c.fillRect(x, 172 - h, 2, h);
    }

    // Origin Town silhouettes flanking left & right
    const silhouettes = [
      { x: 16, w: 42, h: 64 },
      { x: 62, w: 28, h: 48 },
      { x: 382, w: 34, h: 52 },
      { x: 420, w: 44, h: 70 },
    ];
    for (const b of silhouettes) {
      c.fillStyle = ONBOARDING_PALETTE.panelDark;
      c.fillRect(b.x, 184 - b.h, b.w, b.h + 12);
      c.fillStyle = ONBOARDING_PALETTE.skyHorizon;
      c.fillRect(b.x - 2, 180 - b.h, b.w + 4, 4);
      // Warm dusk window specks
      c.fillStyle = ONBOARDING_PALETTE.goldRivets;
      c.fillRect(b.x + 8, 196 - b.h, 3, 4);
      if (b.w > 34) {
        c.fillRect(b.x + b.w - 12, 206 - b.h, 3, 4);
      }
    }

    // Altar stone terrace foreground floor
    c.fillStyle = ONBOARDING_PALETTE.panelDark;
    c.fillRect(0, 184, this.w, 86);
    c.fillStyle = ONBOARDING_PALETTE.panelMid;
    c.fillRect(0, 184, this.w, 3);

    // Stone floor tiles
    c.fillStyle = ONBOARDING_PALETTE.panelMid;
    for (let gx = 10; gx < this.w; gx += 26) {
      c.fillRect(gx, 196, 14, 2);
      c.fillRect(gx - 8, 214, 14, 2);
      c.fillRect(gx + 4, 232, 14, 2);
    }

    // Center altar dais steps (around 240, 202)
    c.fillStyle = ONBOARDING_PALETTE.voidNight;
    c.fillRect(156, 200, 168, 20);
    c.fillStyle = ONBOARDING_PALETTE.panelMid;
    c.fillRect(160, 196, 160, 16);
    c.fillStyle = ONBOARDING_PALETTE.borderMid;
    c.fillRect(172, 190, 136, 10);
  }

  setSelection(classId: ClassId, gender: HeroGender): void {
    const changedClass = this.classId !== classId;
    this.classId = classId;
    this.gender = gender;
    if (changedClass && this.previewMode !== "idle") {
      this.triggerSkillPreview(this.previewMode);
    } else {
      this.renderFrame();
    }
  }

  triggerSkillPreview(mode: CreatePreviewSkillMode): void {
    this.previewMode = mode;
    this.previewTimer = mode === "idle" ? 0 : PREVIEW_DURATION_SEC;
    this.firedCues.clear();
    this.fxList.length = 0;
    clearFrame(this.fxFrame);
    this.onPreviewChange?.(this.previewMode);
    this.renderFrame();
  }

  getPreviewMode(): CreatePreviewSkillMode {
    return this.previewMode;
  }

  start(): void {
    if (this.running) return;
    this.ensureOffscreenCaches();
    this.running = true;
    this.lastNow = performance.now();
    this.renderFrame();

    if (!this.boundVisibility && typeof document !== "undefined") {
      this.boundVisibility = () => {
        if (!document.hidden) {
          this.lastNow = performance.now();
        }
      };
      document.addEventListener("visibilitychange", this.boundVisibility);
    }

    const tick = (now: number) => {
      if (!this.running) {
        this.rafId = 0;
        return;
      }
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000));
      this.lastNow = now;
      if (typeof document === "undefined" || !document.hidden) {
        this.update(rawDt);
        // Quantize idle cadence cleanly at ~12fps when not animating a skill preview
        if (this.previewMode !== "idle") {
          this.renderFrame();
        } else {
          this.frameAccum += rawDt;
          if (this.frameAccum >= 1 / 12) {
            this.frameAccum %= 1 / 12;
            this.renderFrame();
          }
        }
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.boundVisibility && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.boundVisibility);
      this.boundVisibility = null;
    }
    this.fxList.length = 0;
  }

  private spawnFx(modId: string, opts: Record<string, unknown>): void {
    const mod = PIXELFX_MODS[modId];
    if (!mod) return;
    this.fxList.push(createFx(mod, opts));
  }

  private update(dt: number): void {
    const reduced = prefersReducedMotion();
    this.animT += reduced ? 0 : dt;

    if (!reduced) {
      for (const p of this.particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < 54 || p.x < 96 || p.x > 384) {
          p.x = 130 + ((Math.round(p.phase * 100) + Math.floor(this.animT * 29)) % 220);
          p.y = 198 + (Math.round(p.phase * 17) % 14);
        }
      }
    }

    if (this.previewMode !== "idle") {
      this.previewTimer -= dt;
      const elapsed = PREVIEW_DURATION_SEC - Math.max(0, this.previewTimer);
      this.scheduleSkillCues(elapsed);

      for (let i = this.fxList.length - 1; i >= 0; i--) {
        this.fxList[i].update(dt);
        if (this.fxList[i].done()) this.fxList.splice(i, 1);
      }

      if (this.previewTimer <= 0) {
        this.triggerSkillPreview("idle");
      }
    }
  }

  private scheduleSkillCues(elapsed: number): void {
    const cue = (step: number, atSec: number, fn: () => void) => {
      if (elapsed >= atSec && !this.firedCues.has(step)) {
        this.firedCues.add(step);
        fn();
      }
    };

    if (this.previewMode === "E") {
      if (this.classId === "prism_knight") {
        cue(0, 0.0, () => {
          this.spawnFx("pixtel/shield-slam", { x: 102, y: 84, palette: PAL.holy, accent: PAL.fire, seed: 11 });
          this.spawnFx("pixtel/prism-beam", { x: 112, y: 72, length: 78, seed: 13 });
        });
        cue(1, 0.9, () => {
          this.spawnFx("melee/heavy-cleave", { x: 114, y: 74, palette: PAL.holy, seed: 15 });
          this.spawnFx("impacts/crit-hit", { x: 138, y: 74, palette: PAL.gold, seed: 17 });
        });
      } else if (this.classId === "chroma_mage") {
        cue(0, 0.0, () => {
          this.spawnFx("pixtel/arcane-burst", { x: 102, y: 86, palette: PAL.arcane, accent: PAL.gold, seed: 21 });
        });
        cue(1, 0.72, () => {
          this.spawnFx("arcane/star-fall", { x: 136, y: 68, palette: PAL.candy, seed: 23 });
          this.spawnFx("pixtel/rainbow-burst", { x: 136, y: 74, seed: 25 });
        });
      } else if (this.classId === "bit_rogue") {
        cue(0, 0.0, () => {
          this.spawnFx("pixtel/dash-burst", { x: 96, y: 74, palette: PAL.neon, accent: PAL.blood, seed: 31 });
          this.spawnFx("pixtel/frame-skip", { x: 124, y: 84, seed: 33 });
        });
        cue(1, 0.85, () => this.spawnFx("impacts/crit-hit", { x: 124, y: 72, palette: PAL.gold, seed: 37 }));
      } else if (this.classId === "chroma_ranger") {
        cue(0, 0.0, () => {
          this.spawnFx("pixtel/dash-burst", { x: 96, y: 74, palette: PAL.heal, accent: PAL.gold, seed: 45 });
          this.spawnFx("pixtel/ranger-shot", { x: 108, y: 72, palette: PAL.heal, accent: PAL.gold, rays: 5, seed: 47 });
        });
        cue(1, 0.75, () => {
          this.spawnFx("impacts/crit-hit", { x: 146, y: 72, palette: PAL.gold, seed: 49 });
          this.spawnFx("pixtel/rainbow-burst", { x: 146, y: 72, seed: 53 });
        });
      } else {
        cue(0, 0.0, () => {
          this.spawnFx("pixtel/compile-turret", { x: 132, y: 84, seed: 41 });
        });
        cue(1, 0.75, () => {
          this.spawnFx("pixtel/arcane-burst", { x: 136, y: 84, palette: PAL.volt, accent: PAL.fire, seed: 43 });
          this.spawnFx("impacts/crit-hit", { x: 136, y: 74, palette: PAL.gold, seed: 45 });
        });
      }
      return;
    }

    // Mode Q (Ultimate Skill Showcase)
    if (this.classId === "prism_knight") {
      cue(0, 0.0, () => {
        this.spawnFx("pixtel/overdrive-aura", { x: 100, y: 80, seed: 7 });
        this.spawnFx("pixtel/prism-storm", { x: 100, y: 74, radius: 44, seed: 11 });
      });
      cue(1, 0.9, () => this.spawnFx("pixtel/rainbow-burst", { x: 100, y: 72, seed: 19 }));
    } else if (this.classId === "chroma_mage") {
      cue(0, 0.0, () => {
        this.spawnFx("pixtel/overdrive-aura", { x: 76, y: 80, seed: 13 });
        this.spawnFx("arcane/star-fall", { x: 132, y: 66, palette: PAL.candy, seed: 17 });
      });
      cue(1, 0.75, () => this.spawnFx("explosions/plasma-explosion", { x: 132, y: 76, palette: PAL.fire, seed: 23 }));
    } else if (this.classId === "bit_rogue") {
      cue(0, 0.0, () => {
        this.spawnFx("pixtel/overdrive-aura", { x: 100, y: 80, seed: 51 });
        this.spawnFx("melee/spin-slash", { x: 100, y: 74, palette: PAL.neon, radius: 44, seed: 53 });
      });
      cue(1, 0.85, () => {
        this.spawnFx("melee/double-slash", { x: 100, y: 72, palette: PAL.cyber, radius: 42, flip: true, seed: 61 });
        this.spawnFx("impacts/crit-hit", { x: 100, y: 72, palette: PAL.gold, seed: 63 });
      });
    } else if (this.classId === "chroma_ranger") {
      cue(0, 0.0, () => {
        this.spawnFx("pixtel/overdrive-aura", { x: 96, y: 80, seed: 89 });
        this.spawnFx("impacts/crit-hit", { x: 132, y: 70, palette: PAL.gold, seed: 91 });
      });
      cue(1, 0.8, () => {
        this.spawnFx("pixtel/rainbow-burst", { x: 132, y: 72, seed: 97 });
      });
    } else {
      cue(0, 0.0, () => {
        this.spawnFx("pixtel/overdrive-aura", { x: 76, y: 80, seed: 71 });
        this.spawnFx("lightning/zap-hit", { x: 136, y: 74, seed: 73 });
      });
      cue(1, 0.85, () => this.spawnFx("pixtel/rainbow-burst", { x: 136, y: 74, seed: 83 }));
    }
  }

  private drawFxLayer(layer: "back" | "front"): void {
    if (this.fxList.length === 0) return;
    this.ensureOffscreenCaches();
    if (!this.ctx || !this.fxColorCtx || !this.fxLightCtx) return;
    clearFrame(this.fxFrame);
    for (const fx of this.fxList) {
      fx.draw(this.fxFrame, layer);
    }
    this.fxColorU32.set(this.fxFrame.color);
    this.fxColorCtx.putImageData(this.fxColorImg, 0, 0);
    this.ctx.drawImage(this.fxColorCanvas, 140, 82);

    const srcLight = this.fxFrame.light;
    const dstRgba = this.fxLightImg.data;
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
    this.fxLightCtx.putImageData(this.fxLightImg, 0, 0);
    this.ctx.save();
    this.ctx.globalCompositeOperation = "lighter";
    this.ctx.drawImage(this.fxLightCanvas, 140, 82);
    this.ctx.restore();
  }

  renderFrame(): void {
    this.ensureOffscreenCaches();
    const ctx = this.ctx;
    if (!ctx) return;
    const cls = CLASSES.find((c) => c.id === this.classId) ?? CLASSES[0];
    ctx.drawImage(this.bgBake, 0, 0);

    // Element altar beam & rune glow
    ctx.save();
    ctx.fillStyle = cls.accent;
    ctx.globalAlpha = prefersReducedMotion() ? 0.14 : 0.14 + Math.sin(this.animT * 3) * 0.04;
    ctx.fillRect(194, 18, 92, 174);
    ctx.globalAlpha = 0.85;
    ctx.fillRect(178, 189, 124, 2);
    ctx.fillStyle = cls.secondary;
    ctx.fillRect(196, 191, 88, 1);
    ctx.restore();

    // Floating elemental motes
    const particleCount = prefersReducedMotion() ? 10 : this.particles.length;
    ctx.save();
    for (let i = 0; i < particleCount; i++) {
      const p = this.particles[i];
      ctx.fillStyle = i % 3 === 0 ? cls.secondary : cls.accent;
      ctx.globalAlpha = 0.45 + 0.35 * Math.sin(this.animT * 3 + p.phase);
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.restore();

    // Soft shadow under hero
    ctx.fillStyle = "rgba(7, 6, 15, 0.55)";
    ctx.fillRect(222, 182, 36, 5);

    const isPreview = this.previewMode !== "idle";
    if (isPreview) {
      this.drawFxLayer("back");
    }

    const walkFrame = isPreview ? Math.floor(this.animT * 9) % 4 : Math.floor(this.animT * 3) % 4;
    const attackKind: HeroAttackKind | undefined = !isPreview
      ? undefined
      : this.previewMode === "Q"
        ? this.classId === "prism_knight"
          ? "storm"
          : this.classId === "chroma_mage"
            ? "cast_ult"
            : this.classId === "bit_rogue"
              ? "spin"
              : this.classId === "chroma_ranger"
                ? "ranger_chromatic_hunt"
                : "recoil_barrage"
        : this.classId === "prism_knight"
          ? "beam"
          : this.classId === "chroma_mage"
            ? "staff_whirl"
            : this.classId === "bit_rogue"
              ? "dual_cross_slash"
              : this.classId === "chroma_ranger"
                ? "bow_recurve_volley"
                : "recoil_barrage";

    drawPixelfxHero(ctx, {
      classId: this.classId,
      gender: this.gender,
      // Bare-handed novice idle by default; showcase weapon only during "Chỉ xem trước" E/Q demo!
      equipment: isPreview ? getClassShowcaseEquipment(this.classId) : {},
      x: 240,
      y: 185,
      rigScale: 1.38,
      drawScale: 2,
      walkFrame,
      facing: 1,
      facingDir: "down",
      animState: isPreview ? "attack" : "idle",
      attackKind,
      attackProgress: isPreview ? (this.animT * 1.6) % 1 : 0,
      time: this.animT,
      buffActive: isPreview,
    });

    if (isPreview) {
      this.drawFxLayer("front");
    }
  }
}
