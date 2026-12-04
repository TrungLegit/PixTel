import { BOSS_ANIM_CLIPS, ENEMY_ANIM_CLIPS, type BossAnimClipId, type EnemyAnimClipId } from "../animData";
import { AnimStateMachine } from "../animStateMachine";
import { PixelBuf, band, clamp, hexToU32, mixU32, rgba } from "../pixelCraft";
import { vnCanvasFont } from "../../vfx/vnCanvasFont";
import type { QualityTier } from "../../dev/previewTypes";

export type G5ProtoActorId = "boss_the_eraser" | "quartz_knight";
export type G5TelegraphShape = "circle" | "cone" | "line" | "cross" | "ring";
export type G5TelegraphTier = "t1_mob" | "t2_elite" | "t3_boss" | "t4_signature";

export interface G5TelegraphTierSpec {
  readonly id: G5TelegraphTier;
  readonly label: string;
  readonly durationMs: number;
  readonly dangerColor: string;
}

export const G5_TELEGRAPH_TIERS: readonly G5TelegraphTierSpec[] = [
  { id: "t1_mob", label: "Tier 1 · Quái Thường", durationMs: 320, dangerColor: "#ff5a5f" },
  { id: "t2_elite", label: "Tier 2 · Tinh Anh Phản Đòn", durationMs: 520, dangerColor: "#ffaa22" },
  { id: "t3_boss", label: "Tier 3 · Boss Thường", durationMs: 850, dangerColor: "#ff3355" },
  { id: "t4_signature", label: "Tier 4 · Boss Tuyệt Kỹ", durationMs: 1450, dangerColor: "#e833ff" },
];

export const G5_ACTOR_META: Record<
  G5ProtoActorId,
  {
    readonly id: G5ProtoActorId;
    readonly name: string;
    readonly hitboxRadius: number;
    readonly maxHp: number;
    readonly maxShield: number;
    readonly defaultShape: G5TelegraphShape;
  }
> = {
  boss_the_eraser: {
    id: "boss_the_eraser",
    name: "THE ERASER — THỰC THỂ XÓA SẮC",
    hitboxRadius: 18,
    maxHp: 13500,
    maxShield: 1100,
    defaultShape: "cross",
  },
  quartz_knight: {
    id: "quartz_knight",
    name: "KỴ SĨ THẠCH ANH (TINH ANH)",
    hitboxRadius: 13,
    maxHp: 1080,
    maxShield: 240,
    defaultShape: "cone",
  },
};

interface BakedEnemyFrame {
  readonly w: number;
  readonly h: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly colorCanvas: HTMLCanvasElement;
  readonly whiteCanvas: HTMLCanvasElement;
  readonly lightCanvas: HTMLCanvasElement;
}

const BAKED_CACHE = new Map<string, BakedEnemyFrame>();

function ramp(...hexes: string[]): Uint32Array {
  const out = new Uint32Array(hexes.length);
  for (let i = 0; i < hexes.length; i++) out[i] = hexToU32(hexes[i]);
  return out;
}

function bakeBufPair(
  buf: PixelBuf,
  light: PixelBuf,
  anchorX: number,
  anchorY: number
): BakedEnemyFrame {
  return {
    w: buf.w,
    h: buf.h,
    anchorX,
    anchorY,
    colorCanvas: buf.toCanvas(),
    whiteCanvas: buf.toWhiteCanvas(),
    lightCanvas: light.toCanvas(),
  };
}

function getOrBakeEraserFrame(
  clip: BossAnimClipId,
  frameIdx: number,
  facing: 1 | -1,
  enraged: boolean
): BakedEnemyFrame {
  const fBucket = frameIdx % Math.max(1, BOSS_ANIM_CLIPS[clip]?.frames ?? 4);
  const key = `eraser|${clip}|${fBucket}|${facing}|${enraged ? 1 : 0}`;
  const hit = BAKED_CACHE.get(key);
  if (hit) return hit;

  const W = 68;
  const H = 68;
  const ax = 34;
  const ay = 56;
  const b = new PixelBuf(W, H);
  const l = new PixelBuf(W, H);
  const voidR = ramp("#0f0a1f", "#241942", "#443075", "#7658b5", "#bfa8ff");
  const bleachR = ramp("#4a4f62", "#8e96ad", "#cbd5e1", "#f8fafc", "#ffffff");
  const edgeR = enraged
    ? ramp("#4a0818", "#a81434", "#ff2a55", "#ff88a2", "#ffffff")
    : ramp("#1a0e38", "#5624a8", "#9d4edd", "#e0aaff", "#ffffff");

  const s = facing;
  const bob =
    clip === "idle" || clip === "move"
      ? Math.sin((fBucket / 3) * Math.PI * 2) * 1.6
      : clip === "windup" || clip === "signature"
        ? -2.2
        : clip === "death"
          ? fBucket * 3.2
          : 0;
  const lean =
    clip === "attack" || clip === "signature"
      ? s * (fBucket >= 2 ? 5 : -3)
      : clip === "hurt"
        ? -s * 4
        : s * 1;
  const fadeScale = clip === "death" ? Math.max(0.25, 1 - fBucket * 0.24) : 1;

  // Floating tattered cloak base + spectral lower ribs
  b.litEllipse(ax - s * 2, ay - 12 + bob, 13 * fadeScale, 9 * fadeScale, voidR);
  for (let i = -2; i <= 2; i++) {
    const tx = ax + i * 4;
    b.litCapsule(tx, ay - 9 + bob, tx + s * 2, ay - 2 - (Math.abs(i) & 1) * 2, 2.2 * fadeScale, 0.9, bleachR);
  }

  // Heavy Void Torso + Cracked Bleach Breastplate
  const tx = ax + lean;
  const ty = ay - 22 + bob;
  b.litEllipse(tx, ty, 10.5 * fadeScale, 11 * fadeScale, voidR);
  b.litEllipse(tx, ty - 1, 7 * fadeScale, 7.5 * fadeScale, bleachR, { bias: 0.14 });

  // Pulsing Core Rift
  const coreCol = enraged ? hexToU32("#ff2a55") : hexToU32("#c77dff");
  const glowCore = enraged ? rgba(255, 64, 110, 175) : rgba(190, 110, 255, 150);
  b.rect(tx - 2, ty - 3, 4, 6, coreCol);
  l.rect(tx - 3, ty - 4, 6, 8, glowCore);

  // Shattered Pauldrons & Crown Horns
  b.litCapsule(tx - 9, ty - 6, tx - 14, ty - 14, 3.2 * fadeScale, 1.5, bleachR);
  b.litCapsule(tx + 9, ty - 6, tx + 14, ty - 14, 3.2 * fadeScale, 1.5, bleachR);
  b.litEllipse(tx, ty - 12, 6.2 * fadeScale, 5.5 * fadeScale, voidR);
  b.litCapsule(tx - 4, ty - 15, tx - 8, ty - 23, 2.0 * fadeScale, 0.8, edgeR);
  b.litCapsule(tx + 4, ty - 15, tx + 8, ty - 23, 2.0 * fadeScale, 0.8, edgeR);

  // Visor Eye Slit
  b.line(tx - 3 + s, ty - 12, tx + 3 + s, ty - 12, coreCol);
  b.pset(tx + s * 2, ty - 12, 0xffffffff);
  l.rect(tx - 4, ty - 14, 8, 4, glowCore);

  // Null-Sever Scythe Weapon
  const wAngle =
    clip === "attack" || clip === "signature"
      ? fBucket >= 1 && fBucket <= 4
        ? s * 0.8
        : -s * 1.4
      : clip === "windup" || clip === "counter_windup" || clip === "phase_shift"
        ? -s * 1.65
        : s * 0.25;
  const hx = tx + s * 10;
  const hy = ty + 2;
  const tipX = hx + Math.sin(wAngle) * 20;
  const tipY = hy - Math.cos(wAngle) * 20;
  b.litCapsule(hx - s * 4, hy + 8, tipX, tipY, 1.8, 1.4, bleachR);
  b.litCapsule(tipX, tipY, tipX - s * 10, tipY + 4, 3.6 * fadeScale, 1.2, edgeR);
  l.line(tipX, tipY, tipX - s * 9, tipY + 4, glowCore);

  b.applyRimLight(enraged ? hexToU32("#ffd6e0") : hexToU32("#f0e6ff"), 0.28);
  b.applySelout(hexToU32("#2d1e4d"), hexToU32("#100c18"), 0.45);

  const baked = bakeBufPair(b, l, ax, ay);
  BAKED_CACHE.set(key, baked);
  return baked;
}

function getOrBakeQuartzKnightFrame(
  clip: EnemyAnimClipId,
  frameIdx: number,
  facing: 1 | -1
): BakedEnemyFrame {
  const fBucket = frameIdx % Math.max(1, ENEMY_ANIM_CLIPS[clip]?.frames ?? 3);
  const key = `qknight|${clip}|${fBucket}|${facing}`;
  const hit = BAKED_CACHE.get(key);
  if (hit) return hit;

  const W = 44;
  const H = 44;
  const ax = 22;
  const ay = 37;
  const b = new PixelBuf(W, H);
  const l = new PixelBuf(W, H);
  const qRamp = ramp("#112642", "#265a8f", "#459ae0", "#82dcff", "#effbff");
  const steelR = ramp("#1c2036", "#3b4668", "#6f80ab", "#b4c3e8", "#ffffff");
  const goldR = ramp("#452608", "#945a14", "#e0a224", "#ffe066", "#ffffff");

  const s = facing;
  const step = clip === "move" ? ((fBucket & 1) === 0 ? 1.5 : -1.5) : 0;
  const bob = clip === "hurt" ? 1 : clip === "windup" || clip === "counter_windup" ? -1.5 : 0;
  const scale = clip === "death" ? Math.max(0.3, 1 - fBucket * 0.22) : 1;

  // Greaves & Armored Torso
  b.litCapsule(ax - 4, ay - 9, ax - 4 + step, ay - 2, 2.2 * scale, 1.8 * scale, steelR);
  b.litCapsule(ax + 4, ay - 9, ax + 4 - step, ay - 2, 2.2 * scale, 1.8 * scale, steelR);
  b.litEllipse(ax, ay - 14 + bob, 7.2 * scale, 7.5 * scale, steelR);
  b.litEllipse(ax, ay - 14 + bob, 4.4 * scale, 5.2 * scale, qRamp, { bias: 0.16 });

  // Crystal Crested Helm
  b.litEllipse(ax, ay - 23 + bob, 5.2 * scale, 4.6 * scale, steelR);
  b.litCapsule(ax, ay - 27 + bob, ax - s * 2, ay - 33 + bob, 2.2 * scale, 0.7, qRamp);
  const eyeCol = clip === "counter_windup" ? hexToU32("#ffe066") : hexToU32("#5ef2ff");
  b.line(ax - 2 + s, ay - 22 + bob, ax + 2 + s, ay - 22 + bob, eyeCol);
  l.rect(ax - 3, ay - 24 + bob, 6, 3, rgba(94, 242, 255, 130));

  // Heavy Quartz Tower Shield (front-left) + Blade
  const guardShift = clip === "counter_windup" ? s * 3 : 0;
  b.litEllipse(ax - s * 6 + guardShift, ay - 15 + bob, 4.2 * scale, 6.2 * scale, qRamp);
  b.rect(ax - s * 6 + guardShift - 1, ay - 17 + bob, 2, 4, goldR[3]);

  const atkFwd = clip === "attack" && fBucket === 1 ? s * 10 : clip === "windup" ? -s * 4 : s * 3;
  b.litCapsule(ax + s * 6, ay - 15 + bob, ax + s * 7 + atkFwd, ay - 24 + bob + (clip === "attack" ? 6 : 0), 1.8, 1.0, qRamp);
  l.pset(ax + s * 7 + atkFwd, ay - 24 + bob + (clip === "attack" ? 6 : 0), rgba(140, 240, 255, 150));

  b.applyRimLight(0xffeef8ff, 0.28);
  b.applySelout(hexToU32("#1b2a47"), hexToU32("#100c18"), 0.42);
  const baked = bakeBufPair(b, l, ax, ay);
  BAKED_CACHE.set(key, baked);
  return baked;
}

export interface G5TelegraphInstance {
  shape: G5TelegraphShape;
  tier: G5TelegraphTierSpec;
  x: number;
  y: number;
  radius: number;
  angleRad: number;
  elapsedMs: number;
}

export class G5BossProtoController {
  actorId: G5ProtoActorId = "boss_the_eraser";
  enraged = false;
  facing: 1 | -1 = 1;
  hp = 13500;
  maxHp = 13500;
  shield = 1100;
  maxShield = 1100;
  hitFlashTimer = 0;

  readonly bossFsm = new AnimStateMachine<BossAnimClipId>(BOSS_ANIM_CLIPS, "boss_intro");
  readonly eliteFsm = new AnimStateMachine<EnemyAnimClipId>(ENEMY_ANIM_CLIPS, "idle");
  activeTelegraph: G5TelegraphInstance | null = null;
  lastEventLabel = "boss_intro: portal_entrance";

  selectActor(id: G5ProtoActorId): void {
    this.actorId = id;
    const meta = G5_ACTOR_META[id];
    this.maxHp = meta.maxHp;
    this.hp = this.enraged && id === "boss_the_eraser" ? Math.round(meta.maxHp * 0.42) : meta.maxHp;
    this.maxShield = meta.maxShield;
    this.shield = meta.maxShield;
    if (id === "boss_the_eraser") {
      this.bossFsm.request("idle", { force: true, restart: true });
    } else {
      this.eliteFsm.request("idle", { force: true, restart: true });
    }
    this.activeTelegraph = null;
  }

  triggerClip(clipId: BossAnimClipId, shape: G5TelegraphShape, tierId: G5TelegraphTier): void {
    const tier = G5_TELEGRAPH_TIERS.find((t) => t.id === tierId) ?? G5_TELEGRAPH_TIERS[2];
    if (this.actorId === "boss_the_eraser") {
      this.bossFsm.request(clipId, { force: true, restart: true });
      if (clipId === "phase_shift") {
        this.enraged = true;
        this.hp = Math.min(this.hp, Math.round(this.maxHp * 0.45));
      }
      if (clipId === "boss_intro") {
        this.enraged = false;
        this.hp = this.maxHp;
        this.shield = this.maxShield;
      }
    } else {
      const mapped = (clipId in ENEMY_ANIM_CLIPS ? clipId : "attack") as EnemyAnimClipId;
      this.eliteFsm.request(mapped, { force: true, restart: true });
    }

    if (
      clipId === "windup" ||
      clipId === "counter_windup" ||
      clipId === "signature" ||
      clipId === "phase_shift"
    ) {
      this.activeTelegraph = {
        shape,
        tier,
        x: 345,
        y: 168,
        radius: this.actorId === "boss_the_eraser" ? 68 : 48,
        angleRad: this.facing < 0 ? Math.PI : 0,
        elapsedMs: 0,
      };
    }
  }

  applyHit(): void {
    this.hitFlashTimer = 0.14;
    if (this.shield > 0) {
      this.shield = Math.max(0, this.shield - Math.round(this.maxShield * 0.35));
      this.lastEventLabel = this.shield === 0 ? "VỠ KHIÊN SẮC! (Shield Break)" : "hit: shield_absorb";
    } else {
      this.hp = Math.max(0, this.hp - Math.round(this.maxHp * 0.14));
      if (this.actorId === "boss_the_eraser" && this.hp <= this.maxHp * 0.5 && !this.enraged) {
        this.enraged = true;
        this.bossFsm.request("phase_shift", { force: true, restart: true });
      }
    }
    if (this.hp <= 0) {
      this.bossFsm.request("death", { force: true, restart: true });
      this.eliteFsm.request("death", { force: true, restart: true });
    } else if (this.actorId === "boss_the_eraser") {
      this.bossFsm.request("hurt");
    } else {
      this.eliteFsm.request("hurt");
    }
  }

  update(dt: number): void {
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    const snap =
      this.actorId === "boss_the_eraser"
        ? this.bossFsm.step(dt, (ev, clipId) => {
            this.lastEventLabel = `${ev.kind}: ${ev.tag ?? clipId}`;
          })
        : this.eliteFsm.step(dt, (ev, clipId) => {
            this.lastEventLabel = `${ev.kind}: ${ev.tag ?? clipId}`;
          });

    // Auto return from hurt to idle
    if (snap.completed && snap.currentClipId !== "death" && snap.currentClipId !== "idle") {
      if (this.actorId === "boss_the_eraser") this.bossFsm.request("idle", { force: true });
      else this.eliteFsm.request("idle", { force: true });
    }

    if (this.activeTelegraph) {
      this.activeTelegraph.elapsedMs += dt * 1000;
      if (this.activeTelegraph.elapsedMs >= this.activeTelegraph.tier.durationMs) {
        this.activeTelegraph = null;
      }
    }
  }

  drawTelegraph(
    ctx: CanvasRenderingContext2D,
    t: G5TelegraphInstance,
    reducedFlash: boolean,
    quality: QualityTier
  ): void {
    const progress = clamp(t.elapsedMs / Math.max(1, t.tier.durationMs), 0, 1);
    const cx = Math.round(t.x);
    const cy = Math.round(t.y);
    const r = t.radius;
    const fillAlpha = (reducedFlash ? 0.14 : 0.24) + progress * 0.22;
    const rimAlpha = 0.85;

    ctx.save();
    ctx.strokeStyle = t.tier.dangerColor;
    ctx.fillStyle = t.tier.dangerColor;

    if (t.shape === "circle") {
      ctx.globalAlpha = fillAlpha;
      ctx.beginPath();
      ctx.arc(cx, cy, r * progress, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = rimAlpha;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (t.shape === "ring") {
      const inner = Math.round(r * 0.48);
      ctx.globalAlpha = fillAlpha;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx, cy, inner, 0, Math.PI * 2, true);
      ctx.fill();
      ctx.globalAlpha = rimAlpha;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, inner, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * progress, 0, Math.PI * 2);
      ctx.stroke();
    } else if (t.shape === "cone") {
      const half = Math.PI / 5;
      ctx.globalAlpha = fillAlpha;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r * progress, t.angleRad - half, t.angleRad + half);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = rimAlpha;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, t.angleRad - half, t.angleRad + half);
      ctx.closePath();
      ctx.stroke();
    } else if (t.shape === "line") {
      ctx.translate(cx, cy);
      ctx.rotate(t.angleRad);
      ctx.globalAlpha = fillAlpha;
      ctx.fillRect(0, -10, Math.round(r * 1.45 * progress), 20);
      ctx.globalAlpha = rimAlpha;
      ctx.strokeRect(0, -10, Math.round(r * 1.45), 20);
    } else {
      // Cross
      ctx.globalAlpha = fillAlpha;
      ctx.fillRect(cx - r * progress, cy - 8, r * 2 * progress, 16);
      ctx.fillRect(cx - 8, cy - r * progress, 16, r * 2 * progress);
      ctx.globalAlpha = rimAlpha;
      ctx.strokeRect(cx - r, cy - 8, r * 2, 16);
      ctx.strokeRect(cx - 8, cy - r, 16, r * 2);
    }

    if (quality !== "off" && progress > 0.72 && !reducedFlash) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx - 2, cy - 2, 4, 4);
    }
    ctx.restore();
  }

  renderActor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    opts: {
      elapsed: number;
      showHitbox: boolean;
      quality: QualityTier;
      reducedFlash: boolean;
      reducedMotion: boolean;
    }
  ): void {
    const fsm = this.actorId === "boss_the_eraser" ? this.bossFsm : this.eliteFsm;
    const clip = fsm.currentClipId;
    const baked =
      this.actorId === "boss_the_eraser"
        ? getOrBakeEraserFrame(clip as BossAnimClipId, fsm.frameIndex, this.facing, this.enraged)
        : getOrBakeQuartzKnightFrame(clip as EnemyAnimClipId, fsm.frameIndex, this.facing);

    // PA-C arcane Boss Phase Circle when enraged or casting phase_shift / signature
    if (
      this.actorId === "boss_the_eraser" &&
      (this.enraged || clip === "phase_shift" || clip === "signature") &&
      opts.quality !== "off"
    ) {
      ctx.save();
      ctx.globalAlpha = opts.reducedFlash ? 0.25 : 0.45;
      const sealR = Math.round(24 * scale);
      ctx.strokeStyle = this.enraged ? "#ff2a55" : "#c77dff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (typeof ctx.ellipse === "function") {
        ctx.ellipse(x, y, sealR, Math.round(sealR * 0.45), 0, 0, Math.PI * 2);
      } else {
        ctx.arc(x, y, sealR, 0, Math.PI * 2);
      }
      ctx.stroke();
      if (!opts.reducedMotion) {
        for (let i = 0; i < 6; i++) {
          const a = opts.elapsed * 1.9 + (i * Math.PI) / 3;
          const rx = Math.round(x + Math.cos(a) * sealR);
          const ry = Math.round(y + Math.sin(a) * sealR * 0.45);
          ctx.fillStyle = i % 2 === 0 ? "#ffe066" : "#ff66c4";
          ctx.fillRect(rx - 1, ry - 1, 2, 2);
        }
      }
      ctx.restore();
    }

    // Contact shadow
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    const sw = Math.round((this.actorId === "boss_the_eraser" ? 26 : 16) * scale);
    ctx.fillRect(Math.round(x - sw / 2), Math.round(y - 2 * scale), sw, Math.round(4 * scale));

    const sx = fsm.squashX;
    const sy = fsm.squashY;
    const dw = Math.round(baked.w * scale);
    const dh = Math.round(baked.h * scale);
    const dx = Math.round(-baked.anchorX * scale);
    const dy = Math.round(-baked.anchorY * scale);
    const useWhite = this.hitFlashTimer > 0.05 && !opts.reducedFlash;
    const img = useWhite ? baked.whiteCanvas : baked.colorCanvas;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(sx, sy);
    ctx.drawImage(img, 0, 0, baked.w, baked.h, dx, dy, dw, dh);
    if (!useWhite && opts.quality !== "off" && opts.quality !== "low") {
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(baked.lightCanvas, 0, 0, baked.w, baked.h, dx, dy, dw, dh);
    }
    ctx.restore();

    if (clip === "counter_windup") {
      vnCanvasFont.draw(ctx, "PHẢN ĐÒN!", Math.round(x) - 20, Math.round(y - 42 * scale), {
        font: "mini",
        color: "#ffe066",
        outline: "#100c18",
      });
    }

    if (opts.showHitbox) {
      const r = G5_ACTOR_META[this.actorId].hitboxRadius * scale;
      ctx.save();
      ctx.strokeStyle = "#4be8ff";
      ctx.lineWidth = 1;
      ctx.setLineDash?.([3, 2]);
      ctx.beginPath();
      ctx.arc(Math.round(x), Math.round(y - 8 * scale), r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawBossHudBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
    const meta = G5_ACTOR_META[this.actorId];
    const hpPct = clamp(this.hp / Math.max(1, this.maxHp), 0, 1);
    const shPct = clamp(this.shield / Math.max(1, this.maxShield), 0, 1);

    ctx.fillStyle = "#100c18";
    ctx.fillRect(x - 1, y - 1, w + 2, 24);
    ctx.fillStyle = "#2b1d17";
    ctx.fillRect(x, y, w, 22);
    ctx.fillStyle = this.enraged ? "#ff3355" : "#d49b38";
    ctx.fillRect(x, y, w, 1);

    vnCanvasFont.draw(
      ctx,
      this.enraged ? `${meta.name} [CUỒNG NỘ]` : meta.name,
      x + 4,
      y + 4,
      { font: "mini", color: this.enraged ? "#ff99b8" : "#ffe699", outline: null }
    );

    const barW = w - 8;
    ctx.fillStyle = "#141022";
    ctx.fillRect(x + 4, y + 13, barW, 4);
    ctx.fillStyle = this.enraged ? "#ff2a55" : "#e63956";
    ctx.fillRect(x + 4, y + 13, Math.round(barW * hpPct), 4);
    if (this.shield > 0) {
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(x + 4, y + 18, Math.round(barW * shPct), 2);
    }
  }
}
