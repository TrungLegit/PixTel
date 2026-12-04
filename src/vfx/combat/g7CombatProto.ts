import { VFX_QUALITY_BUDGETS, type VfxPriority } from "../../data/vfxCues";
import type { QualityTier } from "../../dev/previewTypes";
import { JuiceController } from "../juiceController";
import { vnCanvasFont } from "../../vfx/vnCanvasFont";

export type G7DamageTextKind =
  | "normal"
  | "crit"
  | "weakness"
  | "heal"
  | "dodge"
  | "immune"
  | "shield_break";

export type G7StrikeWeight = "light" | "normal" | "heavy" | "finisher";
export type G7StatusKind = "poison" | "stun" | "slow" | "buff";

export interface G7StrikePreset {
  readonly id: G7StrikeWeight;
  readonly label: string;
  readonly hitstopSec: number;
  readonly hitFlashSec: number;
  readonly shakeAmp: number;
  readonly shakeDur: number;
  readonly damageText: string;
  readonly kind: G7DamageTextKind;
}

export const G7_STRIKE_PRESETS: Readonly<Record<G7StrikeWeight, G7StrikePreset>> = {
  light: {
    id: "light",
    label: "Đòn Nhẹ (Light)",
    hitstopSec: 0,
    hitFlashSec: 0.06,
    shakeAmp: 0,
    shakeDur: 0,
    damageText: "-86",
    kind: "normal",
  },
  normal: {
    id: "normal",
    label: "Đòn Chuẩn (Normal)",
    hitstopSec: 0.035,
    hitFlashSec: 0.09,
    shakeAmp: 1.5,
    shakeDur: 0.08,
    damageText: "-164",
    kind: "normal",
  },
  heavy: {
    id: "heavy",
    label: "Trọng Kích (Heavy)",
    hitstopSec: 0.055,
    hitFlashSec: 0.11,
    shakeAmp: 3,
    shakeDur: 0.14,
    damageText: "KHẮC HỆ -420!",
    kind: "weakness",
  },
  finisher: {
    id: "finisher",
    label: "Kết Liễu / Chí Mạng",
    hitstopSec: 0.085,
    hitFlashSec: 0.13,
    shakeAmp: 5,
    shakeDur: 0.2,
    damageText: "CHÍ MẠNG -690!",
    kind: "crit",
  },
};

export interface G7FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface G7BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  priority: VfxPriority;
  fromAlly: boolean;
  life: number;
  maxLife: number;
}

export interface G7ThrottleStats {
  activeParticles: number;
  allyActiveCount: number;
  culledCount: number;
  coalescedCount: number;
  budgetCap: number;
  worldFreezeActive: boolean;
}

export class G7CombatProtoController {
  readonly juice = new JuiceController();
  readonly texts: G7FloatingText[] = [];
  readonly particles: G7BurstParticle[] = [];

  coopConnected = true;
  activeStatuses = new Set<G7StatusKind>(["poison", "stun"]);
  levelUpTimer = 0;
  reviveTimer = 0;
  targetHitFlash = 0;
  culledCount = 0;
  coalescedCount = 0;

  spawnDamageStyle(kind: G7DamageTextKind, x: number, y: number, customText?: string): void {
    const map: Record<G7DamageTextKind, { text: string; color: string; scale: number }> = {
      normal: { text: "-142", color: "#ffffff", scale: 1 },
      crit: { text: "CHÍ MẠNG -512!", color: "#ffe066", scale: 1.4 },
      weakness: { text: "KHẮC HỆ -390!", color: "#ff9933", scale: 1.2 },
      heal: { text: "+210 HP", color: "#44ee88", scale: 1.1 },
      dodge: { text: "NÉ ĐÒN!", color: "#5ef2ff", scale: 1.05 },
      immune: { text: "MIỄN NHIỄM", color: "#cbd5e1", scale: 1 },
      shield_break: { text: "VỠ KHIÊN SẮC!", color: "#ff66d4", scale: 1.3 },
    };
    const cfg = map[kind];
    if (this.texts.length >= 28) this.texts.shift();
    const fanIdx = this.texts.length % 4;
    const xStagger = (fanIdx === 1 ? -14 : fanIdx === 2 ? 14 : fanIdx === 3 ? -7 : 0);
    const yStagger = fanIdx * 13;
    this.texts.push({
      x: x + xStagger,
      y: y - yStagger,
      vy: kind === "crit" || kind === "shield_break" ? -34 : -24,
      text: customText ?? cfg.text,
      color: cfg.color,
      scale: cfg.scale,
      life: 0,
      maxLife: kind === "crit" || kind === "shield_break" ? 0.95 : 0.72,
    });
  }

  triggerStrike(weight: G7StrikeWeight, x: number, y: number, quality: QualityTier): void {
    const preset = G7_STRIKE_PRESETS[weight];
    this.targetHitFlash = preset.hitFlashSec;
    this.juice.triggerHitFlash("proto_target", {
      whiteFrames: weight === "light" ? 1 : 2,
      tintFrames: 3,
      tintColor: weight === "heavy" ? "#ff9933" : "#5ef2ff",
    });
    if (preset.hitstopSec > 0) {
      this.juice.triggerHitstop({
        durationMs: Math.round(preset.hitstopSec * 1000),
        coopConnected: this.coopConnected,
        targetId: "proto_target",
        targetMicroFreezeMs: Math.round(preset.hitstopSec * 750),
        crit: weight === "finisher",
        bypassRefractory: true,
      });
    }
    if (preset.shakeAmp > 0) {
      this.juice.triggerShake({
        ampPx: preset.shakeAmp,
        angleRad: 0,
        freqHz: 36,
        decay: weight === "finisher" ? "exp_10" : "linear_med",
      });
    }
    this.spawnDamageStyle(preset.kind, x, y - 22, preset.damageText);
    this._spawnSparkGroup(x, y - 10, 1, false, weight === "finisher" ? "#ffe066" : "#5ef2ff", 10, quality);
  }

  triggerFourPlayerCoopBurst(x: number, y: number, quality: QualityTier): void {
    const budget = VFX_QUALITY_BUDGETS[quality];
    const allyColors = ["#ff66c4", "#44ee88", "#ff9933"];
    // Local hero P1 strike (always kept up to maxDots)
    this.spawnDamageStyle("crit", x, y - 28, "CHÍ MẠNG -840!");
    this._spawnSparkGroup(x, y - 10, 1, false, "#5ef2ff", 14, quality);

    // 3 AI Co-op allies (P3) hitting near same cluster -> spatial coalescing + ally cap
    for (let a = 0; a < 3; a++) {
      const ax = x + (a - 1) * 10;
      const ay = y - 10 + (a === 1 ? -6 : 4);
      if (quality === "off") {
        this.culledCount += 8;
        continue;
      }
      // Spatial Coalescing check: merge overlapping ally blasts within 24px
      const existingNear = this.particles.some(
        (p) => p.fromAlly && Math.hypot(p.x - ax, p.y - ay) <= 24
      );
      if (existingNear) {
        this.coalescedCount += 1;
        this._spawnSparkGroup(ax, ay, 3, true, allyColors[a], 3, quality);
      } else {
        const capCount = Math.min(8, Math.max(2, budget.coopAllyCap));
        this._spawnSparkGroup(ax, ay, 3, true, allyColors[a], capCount, quality);
      }
    }
  }

  triggerMilestone(kind: "level_up" | "revive", x: number, y: number, quality: QualityTier): void {
    if (kind === "level_up") {
      this.levelUpTimer = 1.1;
      this.spawnDamageStyle("crit", x, y - 34, "✦ LÊN CẤP! ✦");
      this._spawnSparkGroup(x, y - 12, 1, false, "#ffe066", 12, quality);
    } else {
      this.reviveTimer = 0.9;
      this.spawnDamageStyle("heal", x, y - 32, "✦ HỒI SINH +35% HP! ✦");
      this._spawnSparkGroup(x, y - 12, 1, false, "#5ef2ff", 10, quality);
    }
  }

  private _spawnSparkGroup(
    x: number,
    y: number,
    priority: VfxPriority,
    fromAlly: boolean,
    color: string,
    count: number,
    quality: QualityTier
  ): void {
    const budget = VFX_QUALITY_BUDGETS[quality];
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= Math.max(16, Math.round(budget.maxDots * 0.45))) {
        this.culledCount++;
        continue;
      }
      const allyCount = this.particles.filter((p) => p.fromAlly).length;
      if (fromAlly && allyCount >= budget.coopAllyCap) {
        this.culledCount++;
        continue;
      }
      const ang = (Math.PI * 2 * i) / Math.max(1, count);
      const spd = 28 + (i % 4) * 14;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 10,
        color,
        size: fromAlly ? 2 : 3,
        priority,
        fromAlly,
        life: 0,
        maxLife: 0.45 + (i % 3) * 0.1,
      });
    }
  }

  update(dt: number): void {
    this.juice.update(dt);
    if (this.targetHitFlash > 0) this.targetHitFlash = Math.max(0, this.targetHitFlash - dt);
    if (this.levelUpTimer > 0) this.levelUpTimer = Math.max(0, this.levelUpTimer - dt);
    if (this.reviveTimer > 0) this.reviveTimer = Math.max(0, this.reviveTimer - dt);

    const worldFrozen = !this.coopConnected && this.juice.getWorldHitstopSec() > 0;
    const stepDt = worldFrozen ? dt * 0.15 : dt;

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life += stepDt;
      t.y += t.vy * stepDt;
      t.vy *= 0.94;
      if (t.life >= t.maxLife) this.texts.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += stepDt;
      p.x += p.vx * stepDt;
      p.y += p.vy * stepDt;
      p.vy += 45 * stepDt;
      if (p.life >= p.maxLife) this.particles.splice(i, 1);
    }
  }

  getStats(quality: QualityTier): G7ThrottleStats {
    const budget = VFX_QUALITY_BUDGETS[quality];
    return {
      activeParticles: this.particles.length,
      allyActiveCount: this.particles.filter((p) => p.fromAlly).length,
      culledCount: this.culledCount,
      coalescedCount: this.coalescedCount,
      budgetCap: budget.coopAllyCap,
      worldFreezeActive: !this.coopConnected && this.juice.getWorldHitstopSec() > 0,
    };
  }

  renderTargetStatuses(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    elapsed: number,
    reducedMotion: boolean
  ): void {
    const statuses = Array.from(this.activeStatuses);
    if (statuses.length === 0) return;

    if (this.activeStatuses.has("poison")) {
      const rise = reducedMotion ? 0 : (elapsed * 14) % 10;
      ctx.fillStyle = "#44ee88";
      ctx.fillRect(Math.round(x - 6), Math.round(y - 12 - rise), 2, 2);
      ctx.fillRect(Math.round(x + 4), Math.round(y - 8 - ((rise + 5) % 10)), 2, 2);
    }
    if (this.activeStatuses.has("stun")) {
      for (let i = 0; i < 3; i++) {
        const a = (reducedMotion ? 0 : elapsed * 5) + (i * Math.PI * 2) / 3;
        const sx = Math.round(x + Math.cos(a) * 9);
        const sy = Math.round(y - 24 + Math.sin(a) * 3);
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(sx - 1, sy, 3, 1);
        ctx.fillRect(sx, sy - 1, 1, 3);
      }
    }
    if (this.activeStatuses.has("slow")) {
      ctx.fillStyle = "rgba(94, 242, 255, 0.55)";
      ctx.fillRect(Math.round(x - 8), Math.round(y - 2), 16, 3);
    }
    if (this.activeStatuses.has("buff")) {
      ctx.fillStyle = "#ffaa33";
      ctx.fillRect(Math.round(x - 9), Math.round(y - 16), 2, 4);
      ctx.fillRect(Math.round(x + 7), Math.round(y - 16), 2, 4);
    }
  }

  renderFx(ctx: CanvasRenderingContext2D, quality: QualityTier, reducedFlash: boolean): void {
    const allyAlpha = VFX_QUALITY_BUDGETS[quality].coopAllyAlphaMult;
    for (const p of this.particles) {
      const a = Math.max(0, 1 - p.life / p.maxLife) * (p.fromAlly ? allyAlpha : 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - p.size * 0.5), Math.round(p.y - p.size * 0.5), p.size, p.size);
      ctx.restore();
    }

    if (this.levelUpTimer > 0 && !reducedFlash) {
      const p = 1 - this.levelUpTimer / 1.1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 0.7 - p * 0.7);
      ctx.fillStyle = "#ffe066";
      ctx.fillRect(318, 92, 24, 88);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(326, 92, 8, 88);
      ctx.restore();
    }
    if (this.reviveTimer > 0 && !reducedFlash) {
      const p = 1 - this.reviveTimer / 0.9;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 0.7 - p * 0.7);
      ctx.fillStyle = "#5ef2ff";
      ctx.fillRect(320, 96, 20, 84);
      ctx.restore();
    }

    for (const t of this.texts) {
      const prog = t.life / t.maxLife;
      const alpha = prog < 0.7 ? 1 : Math.max(0, 1 - (prog - 0.7) / 0.3);
      const pop = t.life < 0.12 ? 1 + (1 - t.life / 0.12) * 0.35 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      const m = vnCanvasFont.measure(t.text, "mini", 1);
      vnCanvasFont.draw(
        ctx,
        t.text,
        Math.round(t.x - (m.width * t.scale * pop) * 0.5),
        Math.round(t.y),
        {
          font: "mini",
          color: t.color,
          outline: "#100c18",
          scale: Math.max(1, Math.round(t.scale)),
        }
      );
      ctx.restore();
    }
  }
}
