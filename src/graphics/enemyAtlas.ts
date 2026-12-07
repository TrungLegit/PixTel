import enemiesUrl from "../assets/codixel-enemies.png";
import enemiesMeta from "../assets/codixel-enemies.json";
import type { EnemyAnimKind, EnemyFacingDir } from "../world/entities";

interface AtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  anchorY: number;
}

interface MonsterMeta {
  w: number;
  h: number;
  floating: boolean;
}

interface EnemiesAtlasMeta {
  frames: Record<string, AtlasFrame>;
  monsters: Record<string, MonsterMeta>;
  rigFrames?: Record<string, AtlasFrame>;
  rigMonsters?: Record<string, MonsterMeta>;
}

const META = enemiesMeta as EnemiesAtlasMeta;
const FRAMES = META.frames;
const MONSTERS = META.monsters;
const RIG_FRAMES: Record<string, AtlasFrame> = META.rigFrames ?? {};
const RIG_MONSTERS: Record<string, MonsterMeta> = META.rigMonsters ?? {};
const WALK_CYCLE = [0, 1, 0, 2] as const;

let atlasImg: HTMLImageElement | null = null;
let whiteCanvas: HTMLCanvasElement | null = null;
let atlasReady = false;

function buildWhiteOffscreen(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  const id = ctx.getImageData(0, 0, c.width, c.height);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    d[i] = 255;
    d[i + 1] = 255;
    d[i + 2] = 255;
  }
  ctx.putImageData(id, 0, 0);
  return c;
}

function ensureInit() {
  if (typeof Image === "undefined" || atlasImg) return;
  atlasImg = new Image();
  atlasImg.onload = () => {
    whiteCanvas = buildWhiteOffscreen(atlasImg!);
    atlasReady = true;
  };
  atlasImg.src = enemiesUrl;
}

ensureInit();

const ATLAS_ID_ALIASES: Record<string, string> = {
  boss_marsh_blight: "boss_blight_root",
  boss_beach_warden: "boss_xing_warden",
  boss_ice_cave_null: "boss_gilded_null",
  boss_volcano_null: "boss_gilded_null",
};

function getDirectMonsterMeta(id: string): MonsterMeta | undefined {
  return RIG_MONSTERS[id] ?? MONSTERS[id];
}

function getAtlasFrame(key: string): AtlasFrame | undefined {
  return RIG_FRAMES[key] ?? FRAMES[key];
}

export function resolveCodixelEnemyId(defId: string): string {
  if (getDirectMonsterMeta(defId)) return defId;
  return ATLAS_ID_ALIASES[defId] ?? defId;
}

export function hasCodixelEnemy(defId: string): boolean {
  return Boolean(getDirectMonsterMeta(resolveCodixelEnemyId(defId)));
}

export function getCodixelEnemySize(defId: string): { w: number; h: number } | null {
  const m = getDirectMonsterMeta(resolveCodixelEnemyId(defId));
  return m ? { w: m.w, h: m.h } : null;
}

/** Exposes shared-atlas memory telemetry (all instances of an enemyId share 1 atlas + 1 whiteCanvas, zero per-instance canvases). */
export function getEnemyRenderPerfStats(): {
  sharedAtlasReady: boolean;
  sharedWhiteCanvasReady: boolean;
  perInstanceCanvasCount: number;
} {
  return {
    sharedAtlasReady: atlasReady,
    sharedWhiteCanvasReady: Boolean(whiteCanvas),
    perInstanceCanvasCount: 0,
  };
}

export interface CodixelEnemyDrawOpts {
  defId: string;
  uid: number;
  x: number;
  y: number;
  facingDir: EnemyFacingDir;
  animKind: EnemyAnimKind;
  animProgress: number; // 0..1 during active attack skill
  animAngle: number;
  walkTime: number;
  isMoving: boolean;
  isBoss: boolean;
  hitFlash: boolean;
  guardTime: number;
  dashTime: number;
  dashVx: number;
  dashVy: number;
  time: number;
  spawnAnimTime?: number;
  alertTimer?: number;
  hurtTilt?: number;
  /** True when caller already rendered all enemy shadows in a single batched pass. */
  skipShadow?: boolean;
  /** Dynamic LOD: skip additive `lighter` glow passes on regular mobs when > 25 enemies are visible. */
  skipLightPass?: boolean;
  /** True when Boss is Staggered (slumped low vulnerable posture). */
  staggered?: boolean;
  /** 0..1 fraction of remaining Bleach Shield on Boss (draws progressive glowing cracks as it drops). */
  bleachShieldPct?: number;
  /** 0..1 progress of active Prism Gold Stagger Check channel on Boss. */
  staggerCheckPct?: number;
}

function dirToAtlasKey(dir: EnemyFacingDir): "front" | "back" | "left" | "right" {
  if (dir === "up") return "back";
  if (dir === "left") return "left";
  if (dir === "right") return "right";
  return "front";
}

function selectMonsterFrame(
  opts: CodixelEnemyDrawOpts,
  dirKey: "front" | "back" | "left" | "right",
  meta: MonsterMeta
): { frame: AtlasFrame; isRollBall: boolean; usedRigAttackPose: boolean } {
  const { defId: rawDefId, animKind, animProgress: u, walkTime, time, isMoving, uid } = opts;
  const resolvedId = resolveCodixelEnemyId(rawDefId);
  const targetId = getDirectMonsterMeta(rawDefId) ? rawDefId : resolvedId;

  // Special attack silhouette frames
  if (targetId === "null_slime" && animKind === "leap_slam" && u >= 0.65) {
    const slamFrame = getAtlasFrame("null_slime:slam");
    if (slamFrame) {
      return { frame: slamFrame, isRollBall: false, usedRigAttackPose: true };
    }
  }
  if (targetId === "ash_hopper" && animKind === "roll_charge" && u >= 0.16 && u <= 0.88) {
    const rollFrame = getAtlasFrame("ash_hopper:roll");
    if (rollFrame) {
      return { frame: rollFrame, isRollBall: true, usedRigAttackPose: true };
    }
  }

  // Dedicated 3-beat skeletal attack poses (:windup -> :atk -> :recover)
  if (animKind !== "idle" && animKind !== "bark_shield" && animKind !== "quartz_shield") {
    if (u > 0.02 && u < 0.28) {
      const windup = getAtlasFrame(`${targetId}:${dirKey}:windup`);
      if (windup) {
        return { frame: windup, isRollBall: false, usedRigAttackPose: true };
      }
    } else if (u >= 0.28 && u <= 0.72) {
      const atk = getAtlasFrame(`${targetId}:${dirKey}:atk`);
      if (atk) {
        return { frame: atk, isRollBall: false, usedRigAttackPose: true };
      }
    } else if (u > 0.72) {
      const recover = getAtlasFrame(`${targetId}:${dirKey}:recover`);
      if (recover) {
        return { frame: recover, isRollBall: false, usedRigAttackPose: true };
      }
    }
  }

  let frameIdx = 0;
  if (
    targetId === "bleach_hound" ||
    targetId === "boss_blight_root" ||
    targetId === "boss_marsh_blight" ||
    targetId === "boss_the_eraser"
  ) {
    const flapSpd = animKind !== "idle" ? 11.5 : isMoving ? 8.5 : 6.8;
    frameIdx = WALK_CYCLE[Math.floor(time * flapSpd + uid * 0.7) & 3];
  } else if (meta.floating) {
    frameIdx = WALK_CYCLE[Math.floor(time * 4.8 + uid * 0.7) & 3];
  } else if (targetId === "null_slime") {
    if (animKind === "leap_slam") {
      frameIdx = u < 0.22 ? 1 : 2;
    } else if (animKind === "spit_moss") {
      frameIdx = u < 0.3 ? 1 : 2;
    } else if (isMoving) {
      frameIdx = WALK_CYCLE[Math.floor(walkTime * 6.5) & 3];
    } else {
      frameIdx = (Math.floor(time * 2.4 + uid) & 1) === 1 ? 1 : 0;
    }
  } else if (
    isMoving ||
    animKind === "dive_slash" ||
    animKind === "crystal_lunge" ||
    animKind === "root_whip" ||
    animKind === "halberd_sweep" ||
    animKind === "claw_clamp" ||
    animKind === "amber_roll" ||
    animKind === "void_blink"
  ) {
    frameIdx = WALK_CYCLE[Math.floor(walkTime * 7.5) & 3];
  }

  const key = frameIdx === 0 ? `${targetId}:${dirKey}` : `${targetId}:${dirKey}:${frameIdx}`;
  const frame =
    getAtlasFrame(key) ??
    getAtlasFrame(`${targetId}:${dirKey}`) ??
    getAtlasFrame(`${targetId}:front`)!;
  return { frame, isRollBall: false, usedRigAttackPose: false };
}

/**
 * Renders 4-direction multi-frame monster & boss sprites from `codixel-enemies.png`
 * with crisp pixel-locked walk/flap/hop frames, dynamic shadow scaling, hit recoil,
 * and phase-synced 3-beat skeletal skill keyframes. Returns false if fallback sprite should be used.
 */
export function drawCodixelEnemy(
  ctx: CanvasRenderingContext2D,
  opts: CodixelEnemyDrawOpts
): boolean {
  ensureInit();
  const resolvedId = resolveCodixelEnemyId(opts.defId);
  const meta = getDirectMonsterMeta(resolvedId);
  if (!atlasReady || !atlasImg || !meta) return false;

  const dirKey = opts.animKind === "rainbow_storm" ? "front" : dirToAtlasKey(opts.facingDir);
  const { frame: f, isRollBall, usedRigAttackPose } = selectMonsterFrame(opts, dirKey, meta);
  if (!f) return false;

  const { animKind, animProgress: u, animAngle, walkTime, time } = opts;
  const src: CanvasImageSource = opts.hitFlash && whiteCanvas ? whiteCanvas : atlasImg;

  let ox = 0;
  let oy = 0;
  let scaleX = 1;
  let scaleY = 1;
  let rot = 0;

  const cs = Math.cos(animAngle);
  const sn = Math.sin(animAngle);

  // Crisp 0-blur baseline motion (no sub-pixel rotation wobble on walk)
  if (meta.floating) {
    oy += Math.round(Math.sin(time * 4.8 + opts.uid) * 2.5);
  } else if (resolvedId === "null_slime") {
    if (opts.isMoving && !usedRigAttackPose) {
      const hop = Math.abs(Math.sin(walkTime * 5.6));
      oy -= Math.round(hop * 2.5);
    } else if (!usedRigAttackPose) {
      const b = Math.sin(time * 3.2 + opts.uid);
      scaleX = 1 - b * 0.035;
      scaleY = 1 + b * 0.035;
    }
  } else if (!opts.isMoving && animKind === "idle" && !usedRigAttackPose) {
    const b = Math.sin(time * 3.4 + opts.uid);
    scaleY = 1 + b * 0.032;
    scaleX = 1 - b * 0.022;
  }

  // Synchronized skill motion offsets (preserve pixel-locked 1:1 silhouettes when a rigged 3-beat pose is active)
  if (animKind === "leap_slam") {
    if (u < 0.22) {
      if (!usedRigAttackPose) {
        const k = u / 0.22;
        scaleX = 1 + 0.26 * k;
        scaleY = 1 - 0.24 * k;
      }
      oy = 0;
    } else if (u < 0.74) {
      const arc = Math.sin(((u - 0.22) / 0.52) * Math.PI);
      oy = -Math.round(arc * 19);
      if (!usedRigAttackPose) {
        scaleX = 0.88;
        scaleY = 1.16;
      }
    } else {
      if (!usedRigAttackPose) {
        const k = 1 - (u - 0.74) / 0.26;
        scaleX = 1 + 0.34 * k;
        scaleY = 1 - 0.32 * k;
      }
      oy = 0;
    }
  } else if (
    animKind === "spit_moss" ||
    animKind === "thorn_shot" ||
    animKind === "sonic_wave" ||
    animKind === "refract_split" ||
    animKind === "ember_cast"
  ) {
    if (u < 0.3) {
      const k = u / 0.3;
      ox -= Math.round(cs * 2.5 * k);
      oy -= Math.round(sn * 1.5 * k);
      if (!usedRigAttackPose) {
        scaleX = 1 + 0.16 * k;
        scaleY = 1 - 0.1 * k;
      }
    } else if (u < 0.66) {
      const k = 1 - (u - 0.3) / 0.36;
      ox += Math.round(cs * 3.5 * k);
      oy += Math.round(sn * 2.0 * k);
      if (!usedRigAttackPose) {
        scaleX = 1 - 0.08 * k;
        scaleY = 1 + 0.12 * k;
      }
    }
  } else if (
    animKind === "roll_charge" ||
    animKind === "dive_slash" ||
    animKind === "crystal_lunge" ||
    animKind === "amber_roll" ||
    animKind === "void_blink"
  ) {
    if (u < 0.18) {
      const k = u / 0.18;
      ox -= Math.round(cs * 3 * k);
      if (!usedRigAttackPose) {
        scaleX = 1.15;
        scaleY = 0.85;
      }
    } else if (u < 0.88) {
      if (isRollBall) {
        // Cardinal 90-degree crisp spin for Ash Hopper rolling shell ball
        rot = (Math.floor(time * 22) & 3) * (Math.PI / 2);
        oy -= 2;
      } else {
        ox += Math.round(cs * 2.5);
        if (!usedRigAttackPose) {
          scaleX = 1.14;
          scaleY = 0.88;
          rot = (cs >= 0 ? 1 : -1) * 0.12;
        }
      }
    }
  } else if (
    animKind === "shell_burst" ||
    animKind === "quake_slam" ||
    animKind === "shard_rain" ||
    animKind === "refract_rain" ||
    animKind === "ground_roots" ||
    animKind === "vine_trap" ||
    animKind === "molten_slam" ||
    animKind === "void_slam"
  ) {
    if (u < 0.35) {
      const k = u / 0.35;
      oy -= Math.round(5 * k);
      if (!usedRigAttackPose) {
        scaleX = 1 - 0.08 * k;
        scaleY = 1 + 0.15 * k;
      }
    } else if (u < 0.72) {
      const k = 1 - (u - 0.35) / 0.37;
      oy += Math.round(1.5 * k);
      ox += Math.round(Math.sin(time * 65) * 1.4 * k);
      if (!usedRigAttackPose) {
        scaleX = 1 + 0.24 * k;
        scaleY = 1 - 0.2 * k;
      }
    }
  } else if (
    animKind === "root_whip" ||
    animKind === "claw_clamp" ||
    animKind === "halberd_sweep"
  ) {
    if (u < 0.25) {
      const k = u / 0.25;
      ox -= Math.round(cs * 3.5 * k);
      if (!usedRigAttackPose) {
        rot = (cs >= 0 ? -1 : 1) * 0.1 * k;
      }
    } else if (u < 0.68) {
      const k = 1 - (u - 0.25) / 0.43;
      ox += Math.round(cs * 5.5 * k);
      oy += Math.round(sn * 3 * k);
      if (!usedRigAttackPose) {
        rot = (cs >= 0 ? 1 : -1) * 0.14 * k;
        scaleX = 1 + 0.12 * k;
      }
    }
  } else if (animKind === "bark_shield" || animKind === "quartz_shield") {
    scaleX = 1.07;
    scaleY = 0.93;
  } else if (
    animKind === "thin_laser" ||
    animKind === "emerald_orb" ||
    animKind === "prism_breath" ||
    animKind === "void_barrage"
  ) {
    if (u < 0.34) {
      ox += ((Math.floor(time * 48) & 1) ? 1 : -1);
      if (!usedRigAttackPose) {
        scaleX = 0.94;
        scaleY = 1.08;
      }
    } else if (u < 0.85) {
      ox += Math.round(cs * 2.5);
      oy += Math.round(sn * 1.4);
      if (!usedRigAttackPose) {
        scaleX = 1.07;
        scaleY = 0.95;
      }
    }
  } else if (
    animKind === "leaf_storm" ||
    animKind === "rainbow_storm" ||
    animKind === "ember_volley" ||
    animKind === "erase_cast"
  ) {
    oy -= 3;
    if (!usedRigAttackPose) {
      const p = 1 + Math.sin(u * Math.PI * 6) * 0.08;
      scaleX = p;
      scaleY = p;
    }
  }

  // Hit feedback separation:
  // - Regular mobs: recoil tilt + crisp horizontal squash (scaleX * 1.18, scaleY * 0.84) + 60ms white flash!
  // - Bosses: 100% knockback-immune local body micro-shake (±1.5px) + slumped low posture when Staggered!
  if (opts.isBoss) {
    if ((opts.hurtTilt && opts.hurtTilt > 0) || opts.hitFlash) {
      ox += ((Math.floor(time * 68) + opts.uid) & 1) ? 1.5 : -1.5;
    }
    if (opts.staggered) {
      scaleY *= 0.84;
      scaleX *= 1.1;
      oy += 3;
      rot += Math.sin(time * 8 + opts.uid) * 0.04;
    }
  } else {
    if (opts.hurtTilt && opts.hurtTilt > 0) {
      const k = Math.min(1, opts.hurtTilt / 0.16);
      rot += (opts.facingDir === "left" ? 0.18 : -0.18) * k;
      ox += (opts.facingDir === "left" ? 2 : -2) * k;
    }
    if (opts.hitFlash) {
      if (!usedRigAttackPose) {
        scaleX *= 1.18;
        scaleY *= 0.84;
      }
      ox += ((Math.floor(time * 55) + opts.uid) & 1) ? 1 : -1;
    }
  }

  // Portal spawn emergence rise-in animation!
  if (opts.spawnAnimTime && opts.spawnAnimTime > 0) {
    const spK = Math.min(1, opts.spawnAnimTime / 0.52);
    scaleX *= Math.max(0.25, 1 - spK * 0.65);
    scaleY *= 1 + spK * 0.45;
    oy -= Math.round(spK * 6);
  }

  // Dynamic altitude-aware ground shadow (skipped when game.ts already ran batched 1-pass ground shadows!)
  if (!opts.skipShadow) {
    const lift = Math.max(0, -oy) + (meta.floating ? 4 : 0);
    const shScale = Math.max(0.42, 1 - lift * 0.024);
    const baseW = opts.isBoss ? 26 : f.w >= 34 ? 19 : 12;
    const sw = Math.max(5, Math.round(baseW * shScale));
    const shAlpha = Math.max(0.16, 0.38 - lift * 0.008);
    ctx.fillStyle = `rgba(0,0,0,${shAlpha.toFixed(2)})`;
    ctx.fillRect(Math.round(opts.x + ox * 0.3 - sw / 2), Math.round(opts.y - 1), sw, 3);
  }

  const drawFrameAt = (imgSrc: CanvasImageSource) => {
    if (isRollBall) {
      ctx.translate(Math.round(opts.x + ox), Math.round(opts.y + oy - f.h * 0.5));
      ctx.rotate(rot);
      if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
      ctx.drawImage(imgSrc, f.x, f.y, f.w, f.h, -f.w / 2, -f.h / 2, f.w, f.h);
    } else {
      ctx.translate(Math.round(opts.x + ox), Math.round(opts.y + oy));
      if (rot !== 0) ctx.rotate(rot);
      if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
      ctx.drawImage(imgSrc, f.x, f.y, f.w, f.h, -f.w / 2, -f.anchorY, f.w, f.h);
    }
  };

  // Dash afterimages trailing behind roll_charge / dive_slash / crystal_lunge
  if (opts.dashTime > 0 && animKind !== "leap_slam" && !opts.hitFlash) {
    const dLen = Math.hypot(opts.dashVx, opts.dashVy) || 1;
    const ux = opts.dashVx / dLen;
    const uy = opts.dashVy / dLen;
    for (let g = 2; g >= 1; g--) {
      ctx.save();
      ctx.globalAlpha = g === 1 ? 0.38 : 0.2;
      ctx.imageSmoothingEnabled = false;
      ctx.translate(Math.round(-ux * g * 6), Math.round(-uy * g * 5));
      drawFrameAt(atlasImg);
      ctx.restore();
    }
  }

  // Main pixel sprite draw
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  drawFrameAt(src);
  ctx.restore();

  // Boss Bleach Shield shell + progressive glowing cracks as Shield HP drops (and Prism Gold pulse on Stagger Check!)
  if (opts.isBoss && opts.bleachShieldPct !== undefined && opts.bleachShieldPct > 0 && !opts.hitFlash) {
    const cx = Math.round(opts.x + ox);
    const cy = Math.round(opts.y + oy - f.h * 0.48);
    const rx = Math.round(f.w * 0.46);
    const ry = Math.round(f.h * 0.46);
    const isStaggerCheck = (opts.staggerCheckPct ?? 0) > 0;
    ctx.save();
    ctx.strokeStyle = isStaggerCheck ? "#ffe066" : "rgba(220, 236, 255, 0.72)";
    ctx.lineWidth = isStaggerCheck ? 1.5 : 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Progressive glowing crack fissures across shield when damaged (< 78%)
    if (opts.bleachShieldPct < 0.78) {
      const cracks = opts.bleachShieldPct < 0.35 ? 4 : opts.bleachShieldPct < 0.58 ? 3 : 2;
      ctx.strokeStyle = isStaggerCheck ? "#fff6b0" : "#78f7ff";
      ctx.lineWidth = 1;
      for (let c = 0; c < cracks; c++) {
        const a = -2.2 + c * 1.45;
        const sx0 = cx + Math.cos(a) * rx * 0.92;
        const sy0 = cy + Math.sin(a) * ry * 0.92;
        const mx = cx + Math.cos(a + 0.22) * rx * 0.48;
        const my = cy + Math.sin(a + 0.22) * ry * 0.48;
        const ex = cx + Math.cos(a - 0.14) * rx * 0.18;
        const ey = cy + Math.sin(a - 0.14) * ry * 0.18;
        ctx.beginPath();
        ctx.moveTo(Math.round(sx0), Math.round(sy0));
        ctx.lineTo(Math.round(mx), Math.round(my));
        ctx.lineTo(Math.round(ex), Math.round(ey));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Synchronized beam/orb core charge flare on caster face/chest (skipped on regular mobs in >25 mob LOD!)
  if (
    !opts.skipLightPass &&
    !opts.hitFlash &&
    (animKind === "thin_laser" ||
      animKind === "emerald_orb" ||
      animKind === "prism_breath" ||
      animKind === "leaf_storm" ||
      animKind === "rainbow_storm" ||
      animKind === "ember_volley" ||
      animKind === "void_barrage" ||
      animKind === "erase_cast")
  ) {
    const pulseR = Math.round(3 + Math.sin(time * 24) * 1.5);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle =
      animKind === "emerald_orb" || animKind === "leaf_storm"
        ? "rgba(88, 255, 138, 0.78)"
        : animKind === "ember_volley"
          ? "rgba(255, 166, 56, 0.82)"
          : animKind === "void_barrage" ||
              animKind === "erase_cast" ||
              resolvedId === "void_gatekeeper" ||
              resolvedId === "boss_the_eraser"
            ? "rgba(216, 128, 255, 0.84)"
            : "rgba(120, 245, 255, 0.82)";
    ctx.fillRect(
      Math.round(opts.x + ox - pulseR),
      Math.round(opts.y + oy - f.h * 0.55 - pulseR),
      pulseR * 2,
      pulseR * 2
    );
    ctx.restore();
  }

  // Crisp pixel chamfered hex-barrier / diamond-crystal shield accent when guardTime > 0
  if (opts.guardTime > 0 && !opts.hitFlash) {
    const isHexBarrier =
      resolvedId === "root_golem" ||
      resolvedId === "void_gatekeeper" ||
      resolvedId === "amber_warrior";
    const pulse = 0.55 + Math.sin(time * 9) * 0.16;
    ctx.save();
    ctx.globalAlpha = pulse;
    if (isHexBarrier) {
      const rx = Math.round(f.w * 0.52);
      const cy = Math.round(opts.y + oy - f.h * 0.5);
      const ry = Math.round(f.h * 0.52);
      const ch = 6;
      const cx = Math.round(opts.x + ox);
      ctx.strokeStyle =
        resolvedId === "void_gatekeeper"
          ? "#e5b8ff"
          : resolvedId === "amber_warrior"
            ? "#ffaa33"
            : "#7effa8";
      ctx.lineWidth = resolvedId === "void_gatekeeper" ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(cx - rx + ch, cy - ry);
      ctx.lineTo(cx + rx - ch, cy - ry);
      ctx.lineTo(cx + rx, cy - ry + ch);
      ctx.lineTo(cx + rx, cy + ry - ch);
      ctx.lineTo(cx + rx - ch, cy + ry);
      ctx.lineTo(cx - rx + ch, cy + ry);
      ctx.lineTo(cx - rx, cy + ry - ch);
      ctx.lineTo(cx - rx, cy - ry + ch);
      ctx.closePath();
      ctx.stroke();
    } else {
      const gx = Math.round(opts.x + ox + (opts.facingDir === "left" ? -11 : opts.facingDir === "right" ? 11 : 0));
      const gy = Math.round(opts.y + oy - f.h * 0.48);
      ctx.fillStyle = "rgba(142, 252, 255, 0.78)";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 8);
      ctx.lineTo(gx + 6, gy);
      ctx.lineTo(gx, gy + 8);
      ctx.lineTo(gx - 6, gy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Crisp 4-point Danger Glint during skill windup (u < 0.28) — skipped on regular mobs in >25 mob LOD!
  if (
    !opts.skipLightPass &&
    !opts.hitFlash &&
    animKind !== "idle" &&
    animKind !== "bark_shield" &&
    animKind !== "quartz_shield" &&
    u > 0.02 &&
    u < 0.28
  ) {
    const gx = Math.round(opts.x + ox + Math.cos(animAngle) * (f.w * 0.22));
    const gy = Math.round(opts.y + oy - f.h * 0.72);
    const arm = Math.round(3 + Math.sin((u / 0.28) * Math.PI) * 5);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "#ff4455";
    ctx.fillRect(gx - arm, gy - 1, arm * 2 + 1, 3);
    ctx.fillRect(gx - 1, gy - arm, 3, arm * 2 + 1);
    ctx.fillStyle = "#fff5b8";
    ctx.fillRect(gx - Math.max(2, arm - 2), gy, Math.max(2, arm - 2) * 2 + 1, 1);
    ctx.fillRect(gx, gy - Math.max(2, arm - 2), 1, Math.max(2, arm - 2) * 2 + 1);
    ctx.restore();
  }

  // Crisp pixel "!" Alert pop when spotting player or answering pack aggro!
  if (opts.alertTimer && opts.alertTimer > 0) {
    const aK = Math.min(1, opts.alertTimer / 0.72);
    const bounce = Math.round(Math.sin(aK * Math.PI) * 5);
    const ax = Math.round(opts.x + ox);
    const ay = Math.round(opts.y + oy - f.h - 10 - bounce);
    ctx.save();
    ctx.fillStyle = "#120c18";
    ctx.fillRect(ax - 3, ay - 9, 6, 11);
    ctx.fillStyle = "#ffe044";
    ctx.fillRect(ax - 1, ay - 8, 2, 5);
    ctx.fillRect(ax - 1, ay - 1, 2, 2);
    ctx.restore();
  }

  return true;
}
