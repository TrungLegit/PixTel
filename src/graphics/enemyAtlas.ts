import enemiesUrl from "../assets/codixel-enemies.png";
import enemiesMeta from "../assets/codixel-enemies.json";
import type { EnemyAnimKind, EnemyFacingDir } from "../world/entities";
import { clampFinite, isCanvasDrawable, isPreGameIntroActive } from "../vfx/graphicsSafety";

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
let whiteBuildScheduled = false;

function buildWhiteOffscreen(img: HTMLImageElement): HTMLCanvasElement | null {
  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0 || w > 2048 || h > 4096) {
      return null;
    }
    if (typeof document === "undefined" || typeof document.createElement !== "function") {
      return null;
    }
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0);
    // Hardware-accelerated white hit-flash silhouette (100x+ faster than getImageData pixel loops, zero intro stall)
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    return c;
  } catch {
    return null;
  }
}

function ensureWhiteCanvasNow(): HTMLCanvasElement | null {
  if (whiteCanvas && isCanvasDrawable(whiteCanvas)) return whiteCanvas;
  if (!atlasReady || !atlasImg || !isCanvasDrawable(atlasImg)) return null;
  try {
    whiteCanvas = buildWhiteOffscreen(atlasImg);
  } catch {
    whiteCanvas = null;
  }
  return whiteCanvas;
}

function scheduleWhiteCanvasBuild(): void {
  if (whiteBuildScheduled || whiteCanvas || !atlasReady || !atlasImg) return;
  whiteBuildScheduled = true;
  const run = () => {
    whiteBuildScheduled = false;
    if (whiteCanvas || !atlasReady || !atlasImg) return;
    if (isPreGameIntroActive()) {
      scheduleWhiteCanvasBuild();
      return;
    }
    ensureWhiteCanvasNow();
  };
  if (isPreGameIntroActive()) {
    setTimeout(run, 350);
    return;
  }
  const win = typeof window !== "undefined" ? (window as unknown as Record<string, unknown>) : null;
  const ric = win && typeof win.requestIdleCallback === "function"
    ? (win.requestIdleCallback as (cb: () => void, opts?: { timeout: number }) => number)
    : null;
  if (ric) {
    ric(run, { timeout: 600 });
  } else {
    setTimeout(run, 16);
  }
}

function ensureInit() {
  if (typeof Image === "undefined" || atlasImg) return;
  const img = new Image();
  atlasImg = img;
  img.onload = () => {
    atlasReady = isCanvasDrawable(img);
    if (atlasReady) {
      scheduleWhiteCanvasBuild();
    }
  };
  img.onerror = () => {
    atlasReady = false;
    whiteCanvas = null;
    whiteBuildScheduled = false;
    if (atlasImg === img) {
      atlasImg = null;
    }
  };
  img.src = enemiesUrl;
}

ensureInit();

/**
 * Draws a crisp nearest-neighbor frame of a Codixel boss/enemy sprite directly from the shared atlas
 * (used by the Login cinematic intro Beat 3 for the real THE ERASER boss sprite).
 */
export function drawCodixelAtlasFrame(
  ctx: CanvasRenderingContext2D,
  defId: string,
  frameSuffix: string,
  cx: number,
  bottomY: number,
  scale = 2
): boolean {
  ensureInit();
  if (!atlasReady || !atlasImg || !isCanvasDrawable(atlasImg)) return false;
  const resolvedId = resolveCodixelEnemyId(defId);
  const f =
    getAtlasFrame(`${resolvedId}:${frameSuffix}`) ??
    getAtlasFrame(`${resolvedId}:left`) ??
    getAtlasFrame(`${resolvedId}:front`);
  if (!f || f.w <= 0 || f.h <= 0) return false;
  const dw = Math.round(f.w * scale);
  const dh = Math.round(f.h * scale);
  const dx = Math.round(cx - dw / 2);
  const dy = Math.round(bottomY - dh);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(atlasImg, f.x, f.y, f.w, f.h, dx, dy, dw, dh);
  return true;
}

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
  /** True when Boss (or enemy) is Staggered (slumped low vulnerable posture + orbiting pixel stagger stars). */
  staggered?: boolean;
  /** 0..1 fraction of remaining Bleach Shield on Boss (draws faceted hexagonal crystal barrier + glowing cracks). */
  bleachShieldPct?: number;
  /** 0..1 progress of active Prism Gold Stagger Check channel on Boss. */
  staggerCheckPct?: number;
  /** Optional boss combat phase (1..3) to intensify subtle elemental aura motes on Phase 2/3. */
  bossPhase?: 1 | 2 | 3;
}

function dirToAtlasKey(dir: EnemyFacingDir): "front" | "back" | "left" | "right" {
  if (dir === "up") return "back";
  if (dir === "left") return "left";
  if (dir === "right") return "right";
  return "front";
}

/** Draws a 1px crisp Bresenham pixel-stepped line via fillRect (zero anti-aliased canvas blur). */
function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  const maxSteps = dx + dy + 2;
  for (let s = 0; s < maxSteps; s++) {
    ctx.fillRect(ix0, iy0, 1, 1);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function getBossAuraPalette(resolvedId: string): readonly [string, string] {
  switch (resolvedId) {
    case "boss_xing_warden":
      return ["#44ee88", "#d4ffe4"];
    case "boss_beach_warden":
      return ["#38d8ff", "#ff99cc"];
    case "boss_blight_root":
      return ["#5ef2ff", "#e099ff"];
    case "boss_marsh_blight":
      return ["#78ff55", "#d478ff"];
    case "boss_gilded_null":
      return ["#ffae33", "#fff4b0"];
    case "boss_volcano_null":
      return ["#ff5224", "#ffd166"];
    case "boss_ice_cave_null":
      return ["#7ae8ff", "#ffffff"];
    case "boss_the_eraser":
    default:
      return ["#d966ff", "#5ef2ff"];
  }
}

function selectMonsterFrame(
  opts: CodixelEnemyDrawOpts,
  dirKey: "front" | "back" | "left" | "right",
  meta: MonsterMeta,
  u: number,
  safeWalkTime: number,
  safeTime: number
): { frame: AtlasFrame; isRollBall: boolean; usedRigAttackPose: boolean } {
  const { defId: rawDefId, animKind, isMoving, uid } = opts;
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
    frameIdx = WALK_CYCLE[Math.floor(safeTime * flapSpd + uid * 0.7) & 3];
  } else if (meta.floating) {
    frameIdx = WALK_CYCLE[Math.floor(safeTime * 4.8 + uid * 0.7) & 3];
  } else if (targetId === "null_slime") {
    if (animKind === "leap_slam") {
      frameIdx = u < 0.22 ? 1 : 2;
    } else if (animKind === "spit_moss") {
      frameIdx = u < 0.3 ? 1 : 2;
    } else if (isMoving) {
      frameIdx = WALK_CYCLE[Math.floor(safeWalkTime * 6.5) & 3];
    } else {
      frameIdx = (Math.floor(safeTime * 2.4 + uid) & 1) === 1 ? 1 : 0;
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
    frameIdx = WALK_CYCLE[Math.floor(safeWalkTime * 7.5) & 3];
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
 * faceted hexagonal crystal Boss shields, elemental phase auras, directional windup glints,
 * orbiting pixel stagger stars, and phase-synced 3-beat skeletal skill keyframes.
 * Returns false if fallback sprite should be used.
 */
export function drawCodixelEnemy(
  ctx: CanvasRenderingContext2D,
  opts: CodixelEnemyDrawOpts
): boolean {
  if (!ctx || !Number.isFinite(opts.x) || !Number.isFinite(opts.y)) return false;

  ensureInit();
  const resolvedId = resolveCodixelEnemyId(opts.defId);
  const meta = getDirectMonsterMeta(resolvedId);
  if (!atlasReady || !atlasImg || !meta || !isCanvasDrawable(atlasImg)) return false;

  const u = clampFinite(opts.animProgress, 0, 1, 0);
  const animAngle = Number.isFinite(opts.animAngle) ? opts.animAngle : 0;
  const walkTime = Number.isFinite(opts.walkTime) ? opts.walkTime : 0;
  const time = Number.isFinite(opts.time) ? opts.time : 0;

  const dirKey = opts.animKind === "rainbow_storm" ? "front" : dirToAtlasKey(opts.facingDir);
  const { frame: f, isRollBall, usedRigAttackPose } = selectMonsterFrame(
    opts,
    dirKey,
    meta,
    u,
    walkTime,
    time
  );
  if (!f || f.w <= 0 || f.h <= 0) return false;

  const { animKind } = opts;
  const whiteSrc = opts.hitFlash ? ensureWhiteCanvasNow() : null;
  const src: HTMLCanvasElement | HTMLImageElement =
    whiteSrc && isCanvasDrawable(whiteSrc) ? whiteSrc : atlasImg;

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
      ox += (Math.floor(time * 48) & 1) ? 1 : -1;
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

  const drawFrameAt = (imgSrc: HTMLCanvasElement | HTMLImageElement) => {
    if (!isCanvasDrawable(imgSrc)) return;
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
    const dvx = Number.isFinite(opts.dashVx) ? opts.dashVx : 0;
    const dvy = Number.isFinite(opts.dashVy) ? opts.dashVy : 0;
    const dLen = Math.sqrt(dvx * dvx + dvy * dvy) || 1;
    const ux = dvx / dLen;
    const uy = dvy / dLen;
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

  // Boss Phase 2/3 Elemental Aura Motes (crisp rising/orbiting pixels; respects skipLightPass!)
  if (opts.isBoss && !opts.skipLightPass && !opts.hitFlash && !opts.staggered) {
    const inferredPhase =
      opts.bossPhase ??
      (opts.bleachShieldPct !== undefined && opts.bleachShieldPct <= 0
        ? 3
        : opts.bleachShieldPct !== undefined && opts.bleachShieldPct < 0.65
          ? 2
          : 1);
    if (inferredPhase >= 2) {
      const [colA, colB] = getBossAuraPalette(resolvedId);
      const moteCount = inferredPhase >= 3 ? 6 : 4;
      const cx = Math.round(opts.x + ox);
      const baseY = Math.round(opts.y + oy - f.h * 0.45);
      const radX = Math.round(f.w * 0.44);
      const radY = Math.round(f.h * 0.38);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let m = 0; m < moteCount; m++) {
        const ang = time * (inferredPhase >= 3 ? 2.6 : 1.9) + (m * Math.PI * 2) / moteCount + opts.uid * 0.31;
        const rise = ((time * 14 + m * 7) % 16) - 8;
        const mx = Math.round(cx + Math.cos(ang) * radX);
        const my = Math.round(baseY + Math.sin(ang) * radY * 0.55 - rise);
        if (inferredPhase >= 3 && (m & 1) === 0) {
          ctx.fillStyle = colA;
          ctx.fillRect(mx - 1, my, 3, 1);
          ctx.fillRect(mx, my - 1, 1, 3);
          ctx.fillStyle = colB;
          ctx.fillRect(mx, my, 1, 1);
        } else {
          ctx.fillStyle = (m & 1) === 0 ? colA : colB;
          ctx.fillRect(mx, my, 2, 1);
          ctx.fillRect(mx, my - 1, 1, 2);
        }
      }
      ctx.restore();
    }
  }

  // Faceted pixel-stepped Hexagonal Crystal Boss Bleach Shield + glowing jagged crack veins!
  if (opts.isBoss && opts.bleachShieldPct !== undefined && opts.bleachShieldPct > 0 && !opts.hitFlash) {
    const cx = Math.round(opts.x + ox);
    const cy = Math.round(opts.y + oy - f.h * 0.48);
    const rx = Math.round(f.w * 0.47);
    const ry = Math.round(f.h * 0.46);
    const hx = Math.round(rx * 0.52);
    const isStaggerCheck = (opts.staggerCheckPct ?? 0) > 0;
    const verts: readonly (readonly [number, number])[] = [
      [cx - rx, cy],
      [cx - hx, cy - ry],
      [cx + hx, cy - ry],
      [cx + rx, cy],
      [cx + hx, cy + ry],
      [cx - hx, cy + ry],
    ];

    ctx.save();
    // 1px dark contrast backing along lower-right rim
    ctx.fillStyle = "rgba(12, 16, 36, 0.55)";
    for (let i = 0; i < 6; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % 6];
      drawPixelLine(ctx, a[0], a[1] + 1, b[0], b[1] + 1);
    }

    // Faceted crystal hex perimeter (bright top-left specular facets vs cool-lit lower facets)
    for (let i = 0; i < 6; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % 6];
      const isLitFacet = i === 0 || i === 1;
      ctx.fillStyle = isStaggerCheck
        ? isLitFacet
          ? "#fff8c4"
          : "#ffe066"
        : isLitFacet
          ? "rgba(232, 248, 255, 0.92)"
          : "rgba(164, 224, 255, 0.78)";
      drawPixelLine(ctx, a[0], a[1], b[0], b[1]);
    }

    // 6 crystal corner facet nodes + top-left inner glint tick
    const nodeCol = isStaggerCheck ? "#fff8c4" : "#ffffff";
    const nodeEdge = isStaggerCheck ? "#ffae33" : "#78f7ff";
    for (let i = 0; i < 6; i++) {
      const vx = verts[i][0];
      const vy = verts[i][1];
      ctx.fillStyle = nodeEdge;
      ctx.fillRect(vx - 1, vy - 1, 3, 3);
      ctx.fillStyle = nodeCol;
      ctx.fillRect(vx, vy, 1, 1);
    }
    ctx.fillStyle = isStaggerCheck ? "rgba(255, 246, 176, 0.75)" : "rgba(220, 250, 255, 0.7)";
    drawPixelLine(ctx, cx - rx + 4, cy - 2, cx - hx + 2, cy - ry + 3);

    // Progressive glowing jagged pixel crack veins as Shield HP drops (< 78%)
    if (opts.bleachShieldPct < 0.78) {
      const cracks = opts.bleachShieldPct < 0.3 ? 5 : opts.bleachShieldPct < 0.55 ? 3 : 2;
      if (!opts.skipLightPass) {
        ctx.globalCompositeOperation = "lighter";
      }
      for (let c = 0; c < cracks; c++) {
        const a = -2.35 + c * 1.25;
        const sx0 = Math.round(cx + Math.cos(a) * rx * 0.9);
        const sy0 = Math.round(cy + Math.sin(a) * ry * 0.9);
        const mx = Math.round(cx + Math.cos(a + 0.24) * rx * 0.46);
        const my = Math.round(cy + Math.sin(a + 0.24) * ry * 0.46);
        const ex = Math.round(cx + Math.cos(a - 0.16) * rx * 0.16);
        const ey = Math.round(cy + Math.sin(a - 0.16) * ry * 0.16);
        const bx = Math.round(mx + Math.cos(a - 0.6) * rx * 0.22);
        const by = Math.round(my + Math.sin(a - 0.6) * ry * 0.22);

        ctx.fillStyle = isStaggerCheck ? "#ffe066" : "#5ef2ff";
        drawPixelLine(ctx, sx0, sy0, mx, my);
        drawPixelLine(ctx, mx, my, ex, ey);
        drawPixelLine(ctx, mx, my, bx, by);
        // Hot crystal fracture intersection node
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(mx, my, 2, 1);
        ctx.fillRect(mx, my - 1, 1, 2);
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

  // Crisp pixel-stepped chamfered hex-barrier / diamond-crystal shield accent when guardTime > 0
  if (opts.guardTime > 0 && !opts.hitFlash) {
    const isHexBarrier =
      resolvedId === "root_golem" ||
      resolvedId === "void_gatekeeper" ||
      resolvedId === "amber_warrior";
    const pulse = 0.58 + Math.sin(time * 9) * 0.16;
    ctx.save();
    ctx.globalAlpha = pulse;
    if (isHexBarrier) {
      const rx = Math.round(f.w * 0.52);
      const cy = Math.round(opts.y + oy - f.h * 0.5);
      const ry = Math.round(f.h * 0.52);
      const ch = 6;
      const cx = Math.round(opts.x + ox);
      const col =
        resolvedId === "void_gatekeeper"
          ? "#e5b8ff"
          : resolvedId === "amber_warrior"
            ? "#ffaa33"
            : "#7effa8";
      ctx.fillStyle = col;
      const oct: readonly (readonly [number, number])[] = [
        [cx - rx + ch, cy - ry],
        [cx + rx - ch, cy - ry],
        [cx + rx, cy - ry + ch],
        [cx + rx, cy + ry - ch],
        [cx + rx - ch, cy + ry],
        [cx - rx + ch, cy + ry],
        [cx - rx, cy + ry - ch],
        [cx - rx, cy - ry + ch],
      ];
      for (let i = 0; i < oct.length; i++) {
        const a = oct[i];
        const b = oct[(i + 1) % oct.length];
        drawPixelLine(ctx, a[0], a[1], b[0], b[1]);
      }
    } else {
      const gx = Math.round(opts.x + ox + (opts.facingDir === "left" ? -11 : opts.facingDir === "right" ? 11 : 0));
      const gy = Math.round(opts.y + oy - f.h * 0.48);
      ctx.fillStyle = "rgba(142, 252, 255, 0.74)";
      for (let dy = -7; dy <= 7; dy++) {
        const hw = Math.max(0, Math.round(6 * (1 - Math.abs(dy) / 8)));
        ctx.fillRect(gx - hw, gy + dy, hw * 2 + 1, 1);
      }
      ctx.fillStyle = "#ffffff";
      drawPixelLine(ctx, gx, gy - 8, gx + 6, gy);
      drawPixelLine(ctx, gx + 6, gy, gx, gy + 8);
      drawPixelLine(ctx, gx, gy + 8, gx - 6, gy);
      drawPixelLine(ctx, gx - 6, gy, gx, gy - 8);
    }
    ctx.restore();
  }

  // Crisp 4-point Danger Glint + directional danger ticks along animAngle during skill windup (u < 0.28)
  // Skipped on regular mobs in >25 mob LOD!
  if (
    !opts.skipLightPass &&
    !opts.hitFlash &&
    animKind !== "idle" &&
    animKind !== "bark_shield" &&
    animKind !== "quartz_shield" &&
    u > 0.02 &&
    u < 0.28
  ) {
    const phaseK = Math.sin((u / 0.28) * Math.PI);
    const gx = Math.round(opts.x + ox + cs * (f.w * 0.22));
    const gy = Math.round(opts.y + oy - f.h * 0.72);
    const arm = Math.round(3 + phaseK * 5);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "#ff4455";
    ctx.fillRect(gx - arm, gy - 1, arm * 2 + 1, 3);
    ctx.fillRect(gx - 1, gy - arm, 3, arm * 2 + 1);
    ctx.fillStyle = "#fff5b8";
    const inner = Math.max(2, arm - 2);
    ctx.fillRect(gx - inner, gy, inner * 2 + 1, 1);
    ctx.fillRect(gx, gy - inner, 1, inner * 2 + 1);

    // Directional danger glint ticks projecting along animAngle to telegraph strike vector!
    const px = -sn;
    const py = cs;
    for (let t = 1; t <= 3; t++) {
      const dist = arm + t * 4 - Math.round((u / 0.28) * 3);
      const tx = Math.round(gx + cs * dist);
      const ty = Math.round(gy + sn * dist);
      ctx.fillStyle = t === 1 ? "#fff5b8" : "#ff4455";
      ctx.fillRect(tx, ty, 2, 2);
      if (t <= 2) {
        const wing = 3 - t;
        ctx.fillStyle = "#ff7855";
        ctx.fillRect(Math.round(tx - cs * wing + px * wing), Math.round(ty - sn * wing + py * wing), 1, 1);
        ctx.fillRect(Math.round(tx - cs * wing - px * wing), Math.round(ty - sn * wing - py * wing), 1, 1);
      }
    }
    ctx.restore();
  }

  // Orbiting crisp pixel stagger stars above head when staggered!
  if (opts.staggered) {
    const scx = Math.round(opts.x + ox);
    const scy = Math.round(opts.y + oy - f.h - 4);
    const orbitRx = opts.isBoss ? 14 : 9;
    const orbitRy = opts.isBoss ? 4 : 3;
    ctx.save();
    for (let s = 0; s < 3; s++) {
      const a = time * 5.2 + (s * Math.PI * 2) / 3 + opts.uid * 0.5;
      const sx = Math.round(scx + Math.cos(a) * orbitRx);
      const sy = Math.round(scy + Math.sin(a) * orbitRy);
      // Dark 1px contrast backing + crisp golden 4-point pixel star + white center
      ctx.fillStyle = "#120c18";
      ctx.fillRect(sx - 2, sy - 1, 5, 3);
      ctx.fillRect(sx - 1, sy - 2, 3, 5);
      ctx.fillStyle = s === 0 ? "#ffe066" : s === 1 ? "#78f7ff" : "#ffae42";
      ctx.fillRect(sx - 1, sy, 3, 1);
      ctx.fillRect(sx, sy - 1, 1, 3);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(sx, sy, 1, 1);
    }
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
