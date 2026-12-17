import {
  band,
  clamp,
  hash2i,
  hexToU32,
  hueRamp,
  lerp,
  PixelBuf,
  rgba,
} from "./pixelCraft";
import {
  type BoneDef,
  outlinePairFromRamp,
  PartBuf,
  type RigFacingDir,
  type RigPose,
  SkeletonRig,
  shadeOf,
} from "./skeletalRig";

/**
 * PIXTEL v3.9.5+ — Wave 4 Hierarchical Skeletal Rigging for ALL 8 Bosses
 * (4 Main Regional/World Bosses + 4 Expansion Map Bosses).
 *
 * Each boss features:
 * - True 4-directional anatomy (front / right / left / back) with proper z-sorting
 *   and asymmetric combat profiles on side views (no flat mirror flips).
 * - Multi-layered 16-bit dark-fantasy pixel art using 4-5 step hue-shifted ramps,
 *   2-3px socket overlaps at every joint, emissive cores/eyes, magma/bark cracks,
 *   and chromatic glitch tears.
 * - Full 6-pose combat animation cycle: idle, walk1, walk2, windup, atk, recover.
 */

export type BossPoseKind = "idle" | "walk1" | "walk2" | "windup" | "atk" | "recover";

export interface RiggedBossSpec {
  id: string;
  w: number;
  h: number;
  floating: boolean;
  renderPose(dir: RigFacingDir, pose: BossPoseKind): PixelBuf;
}

// =========================================================================
// SHARED ARTISTIC PRIMITIVES & SKELETAL MATH HELPERS
// =========================================================================

function bone(
  id: string,
  parent: string | null,
  attachX: number,
  attachY: number,
  originX: number,
  originY: number,
  z: number,
  buf: PartBuf
): BoneDef {
  return { id, parent, attachX, attachY, originX, originY, z, buf };
}

/**
 * Computes local bone rotation so a weapon/limb pointing UP `(0, -L)` in its PartBuf
 * aims at `targetWorldAngle` (0 = up, +PI/2 = right, -PI/2 = left, PI = down).
 */
function aimWorld(parentAngles: readonly number[], targetWorldAngle: number): number {
  let sum = 0;
  for (let i = 0; i < parentAngles.length; i++) sum += parentAngles[i];
  return targetWorldAngle - sum;
}

/**
 * Draws a faceted crystal spire/shard/horn directly onto a PartBuf with top-left specular edge.
 */
function drawCrystalShard(
  buf: PartBuf,
  bx: number,
  by: number,
  tx: number,
  ty: number,
  hw: number,
  ramp: Uint32Array,
  specCol: number,
  emitTip = false
): void {
  const vx = tx - bx;
  const vy = ty - by;
  const len = Math.sqrt(vx * vx + vy * vy) || 1;
  const ux = vx / len;
  const uy = vy / len;
  const px = -uy;
  const py = ux;

  const minX = Math.max(0, Math.floor(Math.min(bx, tx) - hw - 1));
  const maxX = Math.min(buf.w - 1, Math.ceil(Math.max(bx, tx) + hw + 1));
  const minY = Math.max(0, Math.floor(Math.min(by, ty) - hw - 1));
  const maxY = Math.min(buf.h - 1, Math.ceil(Math.max(by, ty) + hw + 1));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - bx;
      const dy = y + 0.5 - by;
      const along = (dx * ux + dy * uy) / len;
      if (along < 0 || along > 1) continue;
      const profile = along < 0.65 ? 1 - along * 0.22 : ((1 - along) / 0.35) * 0.86;
      const wHalf = Math.max(0.45, hw * profile);
      const side = dx * px + dy * py;
      if (Math.abs(side) > wHalf) continue;

      const ns = side / (wHalf || 1);
      const isTopLit = ux * -0.5 + uy * -0.5 >= 0;
      const litSide = isTopLit ? ns < 0.05 : ns < -0.15;
      let step: number;
      if (along > 0.78) {
        step = litSide ? ramp.length - 1 : ramp.length - 2;
      } else if (ns < -0.25) {
        step = Math.min(ramp.length - 1, Math.floor(lerp(ramp.length - 2, ramp.length - 1, along)));
      } else if (ns < 0.22) {
        step = Math.min(
          ramp.length - 1,
          Math.max(1, Math.floor(lerp(1, ramp.length - 1, along * 0.8 + 0.12)))
        );
      } else {
        step = Math.max(0, Math.floor(lerp(0, Math.max(1, ramp.length - 3), along)));
      }
      const isEmissive = emitTip && along > 0.66;
      buf.pset(x, y, ramp[step], isEmissive);
      if (along > 0.22 && along < 0.88 && Math.abs(ns + 0.3) < 0.25 && ((x + y) & 1) === 0) {
        buf.pset(x, y, specCol, emitTip && along > 0.72);
      }
    }
  }
}

/**
 * Draws a tapered, curved blade-feather or serrated wing pinion from `(bx, by)` to `(tx, ty)`.
 */
function drawPinionBlade(
  buf: PartBuf,
  bx: number,
  by: number,
  tx: number,
  ty: number,
  halfW: number,
  ramp: Uint32Array,
  tipCol?: number,
  tipFrac = 0.72,
  emitTip = true
): void {
  const vx = tx - bx;
  const vy = ty - by;
  const len = Math.sqrt(vx * vx + vy * vy) || 1;
  const ux = vx / len;
  const uy = vy / len;
  const px = -uy;
  const py = ux;

  const minX = Math.max(0, Math.floor(Math.min(bx, tx) - halfW - 1));
  const maxX = Math.min(buf.w - 1, Math.ceil(Math.max(bx, tx) + halfW + 1));
  const minY = Math.max(0, Math.floor(Math.min(by, ty) - halfW - 1));
  const maxY = Math.min(buf.h - 1, Math.ceil(Math.max(by, ty) + halfW + 1));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - bx;
      const dy = y + 0.5 - by;
      const along = (dx * ux + dy * uy) / len;
      if (along < 0 || along > 1) continue;
      const arch = Math.sin(along * Math.PI) * (halfW * 0.32);
      const profile = along < 0.28 ? 0.65 + (along / 0.28) * 0.35 : 1 - (along - 0.28) / 0.72;
      const wHalf = Math.max(0.42, halfW * profile);
      const side = dx * px + dy * py - arch;
      if (Math.abs(side) > wHalf) continue;

      if (tipCol !== undefined && along >= tipFrac) {
        buf.pset(x, y, tipCol, emitTip);
        continue;
      }
      const ndl = clamp(0.45 - (side / wHalf) * 0.35 + along * 0.22 - uy * 0.15);
      buf.pset(x, y, ramp[band(ndl, ramp.length, x, y, 0.14)], false);
    }
  }
}

/**
 * Draws a capsule with alternating banded stripes (tiger stripes, coral rings, armor slats).
 */
function drawStripedCap(
  buf: PartBuf,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  ra: number,
  rb: number,
  rampA: Uint32Array,
  rampB: Uint32Array,
  freq = 1.15,
  emitB = false
): void {
  const rMax = Math.max(ra, rb);
  const minX = Math.max(0, Math.floor(Math.min(ax, bx) - rMax - 1));
  const maxX = Math.min(buf.w - 1, Math.ceil(Math.max(ax, bx) + rMax + 1));
  const minY = Math.max(0, Math.floor(Math.min(ay, by) - rMax - 1));
  const maxY = Math.min(buf.h - 1, Math.ceil(Math.max(ay, by) + rMax + 1));
  const abx = bx - ax;
  const aby = by - ay;
  const abLen2 = abx * abx + aby * aby || 1;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5 - ax;
      const py = y + 0.5 - ay;
      const h = clamp((px * abx + py * aby) / abLen2);
      const r = Math.max(0.45, lerp(ra, rb, h));
      const dx = px - abx * h;
      const dy = py - aby * h;
      const d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      const nx = dx / r;
      const ny = dy / r;
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, d2 / (r * r))));
      const ndl = clamp(0.46 + (-0.6 * nx - 0.65 * ny + 0.45 * nz) * 0.54);
      const stripe = Math.sin((h * Math.sqrt(abLen2) + dx * 0.35) * freq) > 0.32;
      const ramp = stripe ? rampB : rampA;
      buf.pset(x, y, ramp[band(ndl, ramp.length, x, y, 0.16)], stripe && emitB);
    }
  }
}

/**
 * Adds organic moss patches or weathered bark furrows onto already solid pixels.
 */
function applyOrganicDapple(
  buf: PartBuf,
  accentRamp: Uint32Array,
  seed: number,
  threshold = 0.72,
  topBias = true
): void {
  for (let y = 0; y < buf.h; y++) {
    for (let x = 0; x < buf.w; x++) {
      const idx = y * buf.w + x;
      if ((buf.px[idx] >>> 24) < 180) continue;
      const topBoost = topBias ? (1 - y / buf.h) * 0.14 : 0;
      const n = hash2i(Math.floor(x / 2), Math.floor(y / 2), seed) + topBoost;
      if (n > threshold) {
        const ndl = clamp(0.42 + (1 - x / buf.w) * 0.25 + (1 - y / buf.h) * 0.25);
        buf.pset(x, y, accentRamp[band(ndl, accentRamp.length, x, y, 0.15)], false);
      }
    }
  }
}

function drawEyeSlit(
  buf: PartBuf,
  x: number,
  y: number,
  dx: number,
  dy: number,
  haloCol: number,
  coreCol: number
): void {
  buf.psetEmit(x, y, coreCol);
  buf.psetEmit(x + dx, y + dy, haloCol);
  buf.psetEmit(x - dx, y, haloCol);
}

function drawCoreOrb(
  buf: PartBuf,
  cx: number,
  cy: number,
  r: number,
  ringCol: number,
  midCol: number,
  coreCol: number,
  sparkCol?: number
): void {
  buf.ell(cx, cy, r + 0.8, r + 0.8, ringCol, true);
  buf.ell(cx, cy, r * 0.72, r * 0.72, midCol, true);
  buf.ell(cx, cy, Math.max(0.7, r * 0.4), Math.max(0.7, r * 0.4), coreCol, true);
  if (sparkCol !== undefined) {
    buf.psetEmit(cx - 1, cy - 1, sparkCol);
  }
}

interface CachedDirRig {
  rig: SkeletonRig;
  rootX: number;
  rootY: number;
  litOutline: number;
  shadeOutline: number;
  rimHighlight: number;
  rimStrength?: number;
  keepFloating?: boolean;
}

function makeCachedBossSpec(
  id: string,
  w: number,
  h: number,
  floating: boolean,
  buildDir: (dir: RigFacingDir) => CachedDirRig,
  poseFn: (dir: RigFacingDir, pose: BossPoseKind) => RigPose
): RiggedBossSpec {
  const dirCache = new Map<RigFacingDir, CachedDirRig>();
  const getDir = (dir: RigFacingDir): CachedDirRig => {
    let cached = dirCache.get(dir);
    if (!cached) {
      cached = buildDir(dir);
      dirCache.set(dir, cached);
    }
    return cached;
  };
  return {
    id,
    w,
    h,
    floating,
    renderPose(dir: RigFacingDir, pose: BossPoseKind): PixelBuf {
      const c = getDir(dir);
      const rigPose = poseFn(dir, pose);
      return c.rig.render(w, h, c.rootX, c.rootY, rigPose, {
        litOutline: c.litOutline,
        shadeOutline: c.shadeOutline,
        rimHighlight: c.rimHighlight,
        rimStrength: c.rimStrength ?? 0.3,
        keepFloating: c.keepFloating ?? floating,
      });
    },
  };
}

// =========================================================================
// 1 & 2. WARDEN COLOSSUS FAMILY
//    - boss_xing_warden  (56x54, grounded) — Elder Treant + Emerald Heart + Root Whip + Greataxe
//    - boss_beach_warden (56x54, grounded) — Reef-Coral Leviathan + Pearl-Tide Reactor + Kelp Mantle + Anchor Halberd
// =========================================================================

type WardenTheme = "xing" | "beach";

function buildWardenSpec(id: string, theme: WardenTheme): RiggedBossSpec {
  const w = 56;
  const h = 54;
  const isBeach = theme === "beach";

  const bodyRamp = isBeach
    ? hueRamp(5, { hue: 194, sat: 0.56, lightMin: 0.16, lightMax: 0.72, shift: 24 })
    : hueRamp(5, { hue: 28, sat: 0.44, lightMin: 0.14, lightMax: 0.66, shift: 22 });
  const ribRamp = isBeach
    ? hueRamp(5, { hue: 42, sat: 0.28, lightMin: 0.28, lightMax: 0.84, shift: 16 })
    : hueRamp(5, { hue: 215, sat: 0.16, lightMin: 0.24, lightMax: 0.80, shift: 16 });
  const foliageRamp = isBeach
    ? hueRamp(5, { hue: 156, sat: 0.58, lightMin: 0.16, lightMax: 0.68, shift: 24 })
    : hueRamp(5, { hue: 130, sat: 0.64, lightMin: 0.16, lightMax: 0.76, shift: 28 });
  const antlerRampA = isBeach
    ? hueRamp(5, { hue: 348, sat: 0.78, lightMin: 0.24, lightMax: 0.78, shift: 24 })
    : bodyRamp;
  const antlerRampB = isBeach
    ? hueRamp(5, { hue: 176, sat: 0.84, lightMin: 0.28, lightMax: 0.84, shift: 22 })
    : hueRamp(5, { hue: 148, sat: 0.88, lightMin: 0.34, lightMax: 0.88, shift: 24 });
  const bladeRamp = isBeach
    ? hueRamp(5, { hue: 195, sat: 0.36, lightMin: 0.22, lightMax: 0.86, shift: 24 })
    : hueRamp(5, { hue: 168, sat: 0.42, lightMin: 0.24, lightMax: 0.88, shift: 22 });

  const coreOuter = isBeach ? hexToU32("#26d8ff") : hexToU32("#18c96c");
  const coreMid = isBeach ? hexToU32("#ff8fd4") : hexToU32("#6effaa");
  const coreInner = isBeach ? hexToU32("#fff8dc") : hexToU32("#e6fff2");
  const eyeCol = isBeach ? hexToU32("#78fff6") : hexToU32("#6effaa");
  const eyeCore = rgba(255, 255, 255, 255);
  const { lit: litOutline, shade: shadeOutline } = outlinePairFromRamp(bodyRamp);
  const rimHighlight = isBeach ? hexToU32("#b5faff") : hexToU32("#c8ffbf");

  const buildLegUpper = (isNear: boolean): PartBuf => {
    const buf = new PartBuf(12, 12);
    const ramp = isNear ? bodyRamp : hueRamp(5, { hue: isBeach ? 196 : 28, sat: 0.35, lightMin: 0.12, lightMax: 0.52 });
    buf.litCap(6, 2, 6, 9, 3.6, 2.9, ramp, 0.16);
    buf.litEll(6, 8, 3.0, 2.2, ribRamp, { strip: 0.18 });
    return buf;
  };

  const buildLegShin = (dir: RigFacingDir, isNear: boolean): PartBuf => {
    const buf = new PartBuf(14, 13);
    const ramp = isNear ? bodyRamp : hueRamp(5, { hue: isBeach ? 196 : 28, sat: 0.35, lightMin: 0.12, lightMax: 0.52 });
    buf.litCap(7, 2, 7, 8, 3.0, 3.5, ramp, 0.16);
    if (dir === "right") {
      buf.litPoly([[4, 7], [11, 7], [12, 10], [4, 10]], ribRamp);
      if (isBeach) buf.litPoly([[3, 3], [5, 1], [5, 7]], antlerRampB);
    } else if (dir === "left") {
      buf.litPoly([[3, 7], [10, 7], [10, 10], [2, 10]], ribRamp);
      if (isBeach) buf.litPoly([[11, 3], [9, 1], [9, 7]], antlerRampB);
    } else {
      buf.litPoly([[3, 7], [11, 7], [12, 10], [2, 10]], ribRamp);
    }
    if (!isBeach) applyOrganicDapple(buf, foliageRamp, 77, 0.78);
    return buf;
  };

  const buildTorso = (dir: RigFacingDir): PartBuf => {
    const isSide = dir === "right" || dir === "left";
    const buf = new PartBuf(26, 22);
    buf.litPoly(
      isSide
        ? [[7, 4], [19, 4], [21, 11], [17, 19], [9, 19], [5, 11]]
        : [[3, 4], [23, 4], [25, 10], [19, 19], [7, 19], [1, 10]],
      bodyRamp
    );
    buf.materialGrain(isBeach ? "chitin" : "bark", bodyRamp, isBeach ? 141 : 241, 0.24);
    applyOrganicDapple(buf, foliageRamp, isBeach ? 105 : 211, isBeach ? 0.78 : 0.7, true);

    if (dir !== "back") {
      const cx = dir === "right" ? 15 : dir === "left" ? 11 : 13;
      buf.ell(cx, 10, isSide ? 4.2 : 5.4, 5.0, shadeOf(bodyRamp, 0));
      for (const dy of [-3, 0, 3]) {
        buf.litCap(cx - 5, 10 + dy, cx - 2, 10 + dy + 0.8, 1.3, 1.0, ribRamp);
        buf.litCap(cx + 5, 10 + dy, cx + 2, 10 + dy + 0.8, 1.3, 1.0, ribRamp);
      }
      if (isBeach) {
        buf.litEll(cx, 4, 5.5, 2.2, ribRamp);
        buf.litEll(cx - 4, 16, 2.0, 1.6, ribRamp);
        buf.litEll(cx + 4, 16, 2.0, 1.6, ribRamp);
      } else {
        buf.crackEtch(309, shadeOf(antlerRampB, 2), 0.9, true);
      }
    } else {
      buf.litCap(13, 3, 13, 18, 3.6, 2.8, ribRamp);
      buf.psetEmit(13, 8, coreMid);
      buf.psetEmit(13, 10, coreInner);
      buf.psetEmit(13, 12, coreMid);
      if (isBeach) {
        buf.litEll(8, 9, 2.6, 2.2, antlerRampA);
        buf.litEll(18, 9, 2.6, 2.2, antlerRampB);
      }
    }
    return buf;
  };

  const buildHeart = (): PartBuf => {
    const buf = new PartBuf(11, 11);
    drawCoreOrb(buf, 5.5, 5.5, 3.4, coreOuter, coreMid, coreInner, eyeCore);
    return buf;
  };

  const buildHead = (dir: RigFacingDir): PartBuf => {
    const buf = new PartBuf(32, 23);
    const cx = 16;
    const f = dir === "left" ? -1 : 1;

    if (!isBeach) {
      // Majestic multi-tined bioluminescent emerald stag antlers!
      if (dir === "front" || dir === "back") {
        // Left rack (3 tines)
        buf.litCap(12, 14, 7, 9, 1.8, 1.2, bodyRamp);
        buf.litCap(7, 9, 3, 4, 1.2, 0.7, antlerRampB, 0.14, true);
        buf.litCap(7, 9, 8, 3, 1.1, 0.7, antlerRampB, 0.14, true);
        buf.litCap(10, 11, 12, 5, 1.0, 0.6, antlerRampB, 0.14, true);
        // Right rack (3 tines, subtly asymmetric)
        buf.litCap(20, 14, 25, 8, 1.8, 1.2, bodyRamp);
        buf.litCap(25, 8, 29, 3, 1.2, 0.7, antlerRampB, 0.14, true);
        buf.litCap(24, 9, 23, 2, 1.1, 0.7, antlerRampB, 0.14, true);
        buf.litCap(22, 11, 20, 5, 1.0, 0.6, antlerRampB, 0.14, true);
      } else {
        const farCol = hueRamp(5, { hue: 146, sat: 0.7, lightMin: 0.2, lightMax: 0.62 });
        buf.litCap(cx + 2 * f, 13, cx + 6 * f, 6, 1.4, 0.8, farCol);
        buf.litCap(cx + 6 * f, 6, cx + 9 * f, 2, 0.9, 0.6, farCol, 0.15, true);
        buf.litCap(cx - 2 * f, 14, cx - 6 * f, 7, 2.0, 1.1, bodyRamp);
        buf.litCap(cx - 6 * f, 7, cx - 10 * f, 3, 1.2, 0.7, antlerRampB, 0.14, true);
        buf.litCap(cx - 4 * f, 9, cx - 2 * f, 2, 1.1, 0.6, antlerRampB, 0.14, true);
        buf.litCap(cx - 3 * f, 11, cx + 1 * f, 4, 1.0, 0.6, antlerRampB, 0.14, true);
      }
    } else {
      // Beach Warden: jagged crimson & turquoise stag-coral antlers
      if (dir === "front" || dir === "back") {
        drawCrystalShard(buf, 11, 14, 3, 3, 2.2, antlerRampA, eyeCore, false);
        drawCrystalShard(buf, 8, 10, 7, 2, 1.5, antlerRampB, eyeCore, true);
        drawCrystalShard(buf, 21, 14, 28, 3, 2.2, antlerRampB, eyeCore, true);
        drawCrystalShard(buf, 24, 10, 24, 2, 1.5, antlerRampA, eyeCore, false);
        drawCrystalShard(buf, 16, 13, 16, 5, 1.7, antlerRampA, eyeCore, false);
      } else {
        drawCrystalShard(buf, cx + 2 * f, 13, cx + 8 * f, 3, 1.7, antlerRampB, eyeCore, true);
        drawCrystalShard(buf, cx - 2 * f, 14, cx - 9 * f, 3, 2.2, antlerRampA, eyeCore, false);
        drawCrystalShard(buf, cx - 4 * f, 9, cx - 2 * f, 2, 1.4, antlerRampB, eyeCore, true);
      }
    }

    // Ironwood/Coral Mask Skull (pivot (16, 20))
    const skullW = dir === "right" || dir === "left" ? 5.2 : 6.2;
    buf.litEll(cx, 16, skullW, 4.8, isBeach ? bodyRamp : bodyRamp, { strip: 0.18 });
    buf.litPoly([[cx - 4, 15], [cx + 4, 15], [cx + 3, 20], [cx - 3, 20]], ribRamp);
    if (dir === "front") {
      buf.litPoly([[11, 12], [21, 12], [19, 16], [13, 16]], bodyRamp);
      drawEyeSlit(buf, 13, 16, 1, -1, eyeCol, eyeCore);
      drawEyeSlit(buf, 19, 16, -1, -1, eyeCol, eyeCore);
    } else if (dir === "right" || dir === "left") {
      const ex = cx + 3 * f;
      buf.litPoly([[cx - 3 * f, 12], [cx + 5 * f, 14], [cx + 4 * f, 17], [cx - 3 * f, 16]], bodyRamp);
      drawEyeSlit(buf, ex, 16, -f, -1, eyeCol, eyeCore);
    } else {
      buf.litEll(cx, 16, 5.2, 4.2, foliageRamp);
    }
    return buf;
  };

  const buildPauldron = (isBeachVar: boolean): PartBuf => {
    const buf = new PartBuf(14, 12);
    if (isBeachVar) {
      buf.litEll(7, 6, 5.2, 4.0, bodyRamp);
      buf.litPoly([[5, 4], [9, 1], [11, 5]], antlerRampA);
      buf.litEll(4, 7, 1.8, 1.6, ribRamp);
    } else {
      buf.litEll(7, 6, 5.4, 4.2, foliageRamp);
      buf.litEll(7, 7, 4.4, 3.2, bodyRamp);
      buf.litEll(7, 4, 4.0, 2.2, foliageRamp);
    }
    return buf;
  };

  const buildArmUpper = (isNear: boolean): PartBuf => {
    const buf = new PartBuf(12, 12);
    const ramp = isNear ? bodyRamp : hueRamp(5, { hue: isBeach ? 196 : 28, sat: 0.34, lightMin: 0.12, lightMax: 0.52 });
    buf.litCap(6, 2, 6, 9, 2.9, 2.5, ramp);
    return buf;
  };

  const buildForearm = (isNear: boolean): PartBuf => {
    const buf = new PartBuf(12, 11);
    const ramp = isNear ? ribRamp : bodyRamp;
    buf.litCap(6, 2, 6, 8, 2.7, 3.0, ramp);
    buf.litEll(6, 8, 2.8, 2.0, bodyRamp);
    return buf;
  };

  const buildPrimaryWeapon = (): PartBuf => {
    // Compacted slightly (24px tall, pivot at (10, 17)) so swing NEVER clips 56x54 bounds!
    const buf = new PartBuf(21, 24);
    buf.litCap(10, 22, 10, 4, 1.4, 1.5, bodyRamp);
    if (!isBeach) {
      // Elder-Wood Greataxe: crescent jade-stone blade + emerald rune
      buf.litPoly([[9, 3], [16, 2], [17, 6], [16, 11], [13, 13], [9, 10]], bladeRamp);
      buf.litPoly([[10, 4], [5, 4], [4, 8], [7, 10], [10, 9]], bladeRamp);
      buf.psetEmit(13, 7, coreMid);
      buf.psetEmit(14, 8, coreInner);
      buf.psetEmit(13, 9, coreMid);
    } else {
      // Abyssal Anchor-Halberd
      drawCrystalShard(buf, 10, 7, 10, 1, 2.1, bladeRamp, eyeCore, true);
      buf.litCap(5, 6, 15, 6, 1.4, 1.4, ribRamp);
      buf.litPoly([[10, 12], [16, 10], [19, 6], [17, 13], [10, 15], [3, 13], [1, 6], [4, 10]], bladeRamp);
      buf.psetEmit(10, 11, coreOuter);
      buf.psetEmit(10, 12, coreInner);
    }
    buf.materialGrain("metal", bladeRamp, 317, 0.22);
    return buf;
  };

  const buildOffhand = (dir: RigFacingDir): PartBuf => {
    if (!isBeach) {
      const buf = new PartBuf(14, 17);
      const s = dir === "left" ? -1 : 1;
      const sx = dir === "left" ? 10 : 4;
      buf.litCap(sx, 2, sx + 2 * s, 8, 2.0, 1.4, foliageRamp);
      buf.litCap(sx + 2 * s, 8, sx - 1 * s, 14, 1.4, 0.8, antlerRampB, 0.14, true);
      buf.psetEmit(sx - 1 * s, 15, coreInner);
      return buf;
    }
    // Nautilus Shell Buckler
    const buf = new PartBuf(12, 14);
    buf.litEll(6, 7, 4.4, 5.2, antlerRampA);
    buf.litEll(6, 7, 3.0, 3.6, ribRamp);
    drawCoreOrb(buf, 6, 7, 1.4, coreOuter, coreMid, coreInner);
    return buf;
  };

  const buildKelpMantle = (dir: RigFacingDir): PartBuf => {
    const isSide = dir === "right" || dir === "left";
    const buf = new PartBuf(isSide ? 14 : 24, 21);
    if (isSide) {
      const f = dir === "left" ? -1 : 1;
      const cx = 7;
      buf.litPoly([[cx - 2 * f, 2], [cx + 2 * f, 2], [cx - 4 * f, 15], [cx - 6 * f, 19], [cx - 1 * f, 16]], foliageRamp);
    } else {
      buf.litPoly([[4, 2], [20, 2], [21, 15], [16, 19], [12, 16], [8, 19], [3, 15]], foliageRamp);
    }
    applyOrganicDapple(buf, antlerRampB, 515, 0.85);
    return buf;
  };

  const buildDir = (dir: RigFacingDir): CachedDirRig => {
    const rig = new SkeletonRig();
    const isSide = dir === "right" || dir === "left";
    const isBack = dir === "back";
    const f = dir === "left" ? -1 : 1;

    const rootBuf = new PartBuf(16, 10);
    rootBuf.litEll(8, 5, isSide ? 5.2 : 6.8, 3.6, bodyRamp);
    rootBuf.litEll(8, 6, isSide ? 3.5 : 4.5, 2.2, foliageRamp);
    rig.addBone(bone("root", null, 0, 0, 8, 5, 10, rootBuf));

    const zLegL = dir === "right" ? 4 : dir === "left" ? 12 : 7;
    const zLegR = dir === "right" ? 12 : dir === "left" ? 4 : 7;
    const legAttachX = isSide ? 2.5 : 5.5;
    rig.addBone(bone("leg_l", "root", isSide ? -2.5 * f : legAttachX, 1, 6, 2, zLegL, buildLegUpper(dir !== "right")));
    rig.addBone(bone("shin_l", "leg_l", 0, 7, 7, 2, zLegL + 1, buildLegShin(dir, dir !== "right")));
    rig.addBone(bone("leg_r", "root", isSide ? 2.5 * f : -legAttachX, 1, 6, 2, zLegR, buildLegUpper(dir !== "left")));
    rig.addBone(bone("shin_r", "leg_r", 0, 7, 7, 2, zLegR + 1, buildLegShin(dir, dir !== "left")));

    rig.addBone(bone("torso", "root", 0, 0, 13, 18, 11, buildTorso(dir)));
    if (!isBack) {
      const hx = dir === "right" ? 2 : dir === "left" ? -2 : 0;
      rig.addBone(bone("heart", "torso", hx, -8, 5.5, 5.5, 13, buildHeart()));
    }
    if (isBeach) {
      const zCape = isBack ? 15 : 2;
      rig.addBone(bone("cape", "torso", isSide ? -3 * f : 0, -13, isSide ? 7 : 12, 2, zCape, buildKelpMantle(dir)));
    }

    const zHead = isBack ? 16 : 18;
    rig.addBone(bone("head", "torso", isSide ? 2 * f : 0, -14, 16, 20, zHead, buildHead(dir)));

    const rSideSign = dir === "front" ? -1 : dir === "back" ? 1 : 0;
    const rAx = isSide ? (dir === "right" ? 2 : -2) : rSideSign * 10;
    const zArmR = dir === "left" ? 3 : dir === "right" ? 22 : isBack ? 19 : 20;
    const rNear = dir !== "left";
    rig.addBone(bone("pauldron_r", "torso", rAx, -12, 7, 6, zArmR + 3, buildPauldron(isBeach)));
    rig.addBone(bone("arm_r", "torso", rAx, -10, 6, 2, zArmR, buildArmUpper(rNear)));
    rig.addBone(bone("forearm_r", "arm_r", 0, 7, 6, 2, zArmR + 1, buildForearm(rNear)));
    rig.addBone(bone("weapon", "forearm_r", 0, 6, 10, 17, zArmR + 2, buildPrimaryWeapon()));

    const lAx = isSide ? (dir === "left" ? -2 : 3) : -rSideSign * 10;
    const zArmL = dir === "right" ? 3 : dir === "left" ? 22 : isBack ? 19 : 20;
    const lNear = dir !== "right";
    rig.addBone(bone("pauldron_l", "torso", lAx, -12, 7, 6, zArmL + 3, buildPauldron(isBeach)));
    rig.addBone(bone("arm_l", "torso", lAx, -10, 6, 2, zArmL, buildArmUpper(lNear)));
    rig.addBone(bone("forearm_l", "arm_l", 0, 7, 6, 2, zArmL + 1, buildForearm(lNear)));
    rig.addBone(
      bone(
        "offhand",
        "forearm_l",
        0,
        6,
        isBeach ? 6 : dir === "left" ? 10 : 4,
        isBeach ? 7 : 2,
        zArmL + 2,
        buildOffhand(dir)
      )
    );

    return { rig, rootX: 28, rootY: 36, litOutline, shadeOutline, rimHighlight, keepFloating: false };
  };

  const poseFn = (dir: RigFacingDir, pose: BossPoseKind): RigPose => {
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";
    const isBack = dir === "back";

    if (pose === "idle") {
      const torsoA = isSide ? f * 0.04 : 0;
      const rArm = dir === "front" ? 0.25 : dir === "back" ? -0.25 : dir === "right" ? -0.22 : 0.28;
      const rFore = dir === "front" ? -0.42 : dir === "back" ? 0.42 : -0.35 * f;
      const wTarget = dir === "front" ? -0.32 : dir === "back" ? 0.32 : f * 0.42;
      return {
        root: { dy: 0 },
        torso: { angle: torsoA },
        heart: { scaleX: 1.06, scaleY: 1.06 },
        head: { angle: -torsoA * 0.5 },
        arm_r: { angle: rArm },
        forearm_r: { angle: rFore },
        weapon: { angle: aimWorld([torsoA, rArm, rFore], wTarget) },
        arm_l: { angle: dir === "front" ? -0.24 : dir === "back" ? 0.24 : -0.22 * f },
        forearm_l: { angle: dir === "front" ? 0.35 : -0.25 * f },
        offhand: { angle: dir === "front" ? 0.15 : -0.2 * f },
        cape: { angle: isSide ? f * 0.08 : 0 },
      };
    }

    if (pose === "walk1" || pose === "walk2") {
      const step = pose === "walk1" ? 1 : -1;
      const torsoA = isSide ? f * 0.08 : step * 0.05;
      const rArm = (isSide ? -0.25 * f : 0.25) - step * 0.24;
      const rFore = isSide ? -0.35 * f : -0.35;
      const wTarget = dir === "front" ? -0.35 + step * 0.1 : dir === "back" ? 0.35 : f * (0.45 - step * 0.12);
      return {
        root: { dy: -1, angle: isSide ? f * 0.04 : step * 0.03 },
        torso: { angle: torsoA },
        leg_l: { angle: step * 0.3 },
        shin_l: { angle: step > 0 ? -0.18 : 0.14 },
        leg_r: { angle: -step * 0.3 },
        shin_r: { angle: step < 0 ? -0.18 : 0.14 },
        arm_r: { angle: rArm },
        forearm_r: { angle: rFore },
        weapon: { angle: aimWorld([torsoA, rArm, rFore], wTarget) },
        arm_l: { angle: (isSide ? -0.22 * f : -0.22) + step * 0.22 },
        forearm_l: { angle: isSide ? -0.28 * f : 0.3 },
        offhand: { angle: step * 0.2 * f },
        cape: { angle: isSide ? f * 0.16 : -step * 0.1 },
      };
    }

    if (pose === "windup") {
      // Weapon hoisted overhead/skyward cleanly inside [3..52 x 3..51]!
      const torsoA = isSide ? -f * 0.14 : isBack ? 0.1 : -0.1;
      const rArm = dir === "right" ? 1.85 : dir === "left" ? -1.85 : isBack ? -2.05 : 2.18;
      const rFore = dir === "right" ? 0.48 : dir === "left" ? -0.48 : isBack ? -0.78 : 0.68;
      const wTarget = dir === "right" ? -0.38 : dir === "left" ? 0.38 : isBack ? -0.25 : -0.24;
      return {
        root: { dy: -1, dx: isSide ? -f : 0 },
        torso: { angle: torsoA },
        heart: { scaleX: 1.22, scaleY: 1.22 },
        head: { angle: isSide ? f * 0.08 : 0.05 },
        leg_l: { angle: 0.2 * f },
        leg_r: { angle: -0.2 * f },
        arm_r: { angle: rArm },
        forearm_r: { angle: rFore },
        weapon: { angle: aimWorld([torsoA, rArm, rFore], wTarget) },
        arm_l: { angle: isSide ? -0.5 * f : -0.4 },
        forearm_l: { angle: isSide ? -0.3 * f : 0.4 },
        offhand: { angle: isSide ? -0.25 * f : 0.3 },
        cape: { angle: isSide ? -f * 0.12 : 0 },
      };
    }

    if (pose === "atk") {
      // Heavy cleave sweeping forward-down without exceeding right/left frame bounds!
      const torsoA = isSide ? f * 0.16 : isBack ? -0.12 : 0.14;
      const rArm = dir === "right" ? -0.76 : dir === "left" ? 0.72 : isBack ? 0.58 : -0.58;
      const rFore = dir === "right" ? -0.22 : dir === "left" ? 0.22 : isBack ? 0.25 : -0.25;
      const wTarget = dir === "right" ? 2.24 : dir === "left" ? -2.2 : isBack ? -1.85 : 1.85;
      return {
        root: { dy: 0, dx: 0 },
        torso: { angle: torsoA },
        heart: { scaleX: 1.28, scaleY: 1.28 },
        head: { angle: -torsoA * 0.5 },
        leg_l: { angle: -0.22 * f },
        shin_l: { angle: 0.22 * f },
        leg_r: { angle: 0.24 * f },
        shin_r: { angle: -0.24 * f },
        arm_r: { angle: rArm },
        forearm_r: { angle: rFore },
        weapon: { angle: aimWorld([torsoA, rArm, rFore], wTarget) },
        arm_l: { angle: dir === "right" ? -0.78 : dir === "left" ? 0.78 : 0.55 },
        forearm_l: { angle: dir === "right" ? -0.22 : dir === "left" ? 0.22 : 0.3 },
        offhand: { angle: isSide ? -0.3 * f : 0.45 },
        cape: { angle: isSide ? f * 0.25 : 0 },
      };
    }

    // recover
    const torsoA = isSide ? f * 0.08 : 0.06;
    const rArm = dir === "right" ? -0.62 : dir === "left" ? 0.62 : isBack ? 0.48 : -0.48;
    const rFore = dir === "right" ? -0.22 : dir === "left" ? 0.22 : -0.18;
    const wTarget = dir === "right" ? 2.52 : dir === "left" ? -2.52 : isBack ? -2.45 : 2.45;
    return {
      root: { dy: 0, dx: 0 },
      torso: { angle: torsoA },
      leg_l: { angle: -0.12 * f },
      leg_r: { angle: 0.14 * f },
      arm_r: { angle: rArm },
      forearm_r: { angle: rFore },
      weapon: { angle: aimWorld([torsoA, rArm, rFore], wTarget) },
      arm_l: { angle: isSide ? -0.32 * f : -0.22 },
      forearm_l: { angle: 0.18 * f },
      cape: { angle: isSide ? f * 0.14 : 0 },
    };
  };

  return makeCachedBossSpec(id, w, h, false, buildDir, poseFn);
}

// =========================================================================
// 3 & 4. CRYSTAL WYRM FAMILY
//    - boss_blight_root  (58x56, floating) — Frost-Quartz Dragon + Levitating Prism Crown + Rainbow Core
//    - boss_marsh_blight (58x56, floating) — Virulent Bog-Crystal Wyrm + Acid-Spore Core + Root Membrane Wings
// =========================================================================

type WyrmTheme = "prism" | "marsh";

function buildWyrmSpec(id: string, theme: WyrmTheme): RiggedBossSpec {
  const w = 58;
  const h = 56;
  const isMarsh = theme === "marsh";

  const armorRamp = isMarsh
    ? hueRamp(5, { hue: 118, sat: 0.38, lightMin: 0.12, lightMax: 0.58, shift: 24 })
    : hueRamp(5, { hue: 204, sat: 0.68, lightMin: 0.18, lightMax: 0.84, shift: 26 });
  const spineRamp = isMarsh
    ? hueRamp(5, { hue: 282, sat: 0.72, lightMin: 0.2, lightMax: 0.78, shift: 24 })
    : hueRamp(5, { hue: 218, sat: 0.25, lightMin: 0.22, lightMax: 0.76, shift: 18 });
  const accentCrystal = isMarsh
    ? hueRamp(5, { hue: 146, sat: 0.88, lightMin: 0.24, lightMax: 0.84, shift: 24 })
    : hueRamp(5, { hue: 186, sat: 0.92, lightMin: 0.3, lightMax: 0.9, shift: 22 });
  const wingMembrane = isMarsh
    ? hueRamp(5, { hue: 268, sat: 0.44, lightMin: 0.14, lightMax: 0.54, shift: 20 })
    : hueRamp(5, { hue: 244, sat: 0.65, lightMin: 0.26, lightMax: 0.82, shift: 30 });
  const specCol = rgba(240, 252, 255, 255);
  const { lit: litOutline, shade: shadeOutline } = outlinePairFromRamp(armorRamp);
  const rimHighlight = isMarsh ? hexToU32("#9eff9e") : hexToU32("#c4f7ff");

  const buildTailSeg = (seg: 1 | 2, dir: RigFacingDir): PartBuf => {
    const buf = new PartBuf(14, 12);
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";
    if (seg === 1) {
      buf.litCap(7, 2, isSide ? 7 - 3 * f : 9, 8, 3.0, 2.0, armorRamp);
      drawCrystalShard(buf, 7, 5, isSide ? 4 - 2 * f : 11, 4, 1.4, accentCrystal, specCol, true);
    } else {
      buf.litCap(7, 2, isSide ? 7 - 2 * f : 5, 7, 1.9, 1.0, armorRamp);
      drawCrystalShard(buf, isSide ? 7 - 2 * f : 5, 6, isSide ? 6 - 3 * f : 4, 11, 2.0, isMarsh ? spineRamp : accentCrystal, specCol, true);
      if (isMarsh) {
        buf.psetEmit(isSide ? 4 - 2 * f : 3, 10, hexToU32("#78ff66"));
        buf.psetEmit(isSide ? 8 - 2 * f : 6, 10, hexToU32("#d466ff"));
      }
    }
    return buf;
  };

  const buildTorso = (dir: RigFacingDir): PartBuf => {
    const isSide = dir === "right" || dir === "left";
    const buf = new PartBuf(26, 20);
    // Broad horned wyrm ribcage tapering sharply toward serpentine waist
    buf.litPoly(
      isSide
        ? [[7, 2], [19, 2], [21, 9], [16, 17], [10, 17], [5, 9]]
        : [[2, 2], [24, 2], [25, 8], [18, 17], [8, 17], [1, 8]],
      armorRamp
    );
    buf.materialGrain(isMarsh ? "bark" : "crystal", armorRamp, isMarsh ? 419 : 519, 0.25);
    if (isMarsh) applyOrganicDapple(buf, accentCrystal, 404, 0.8);

    if (dir !== "back") {
      const cx = dir === "right" ? 15 : dir === "left" ? 11 : 13;
      buf.ell(cx, 10, isSide ? 4.0 : 5.0, 4.4, shadeOf(armorRamp, 0));
      for (const dy of [-3, 0, 3]) {
        buf.litCap(cx - 5, 10 + dy, cx - 2, 10 + dy + 0.8, 1.3, 0.9, spineRamp);
        buf.litCap(cx + 5, 10 + dy, cx + 2, 10 + dy + 0.8, 1.3, 0.9, spineRamp);
      }
      if (isMarsh) {
        buf.litCap(7, 15, 6, 19, 0.9, 0.5, accentCrystal, 0.2, true);
        buf.litCap(19, 15, 20, 19, 0.9, 0.5, accentCrystal, 0.2, true);
      }
    } else {
      drawCrystalShard(buf, 13, 8, 13, 1, 2.5, accentCrystal, specCol, true);
      drawCrystalShard(buf, 13, 14, 13, 7, 2.2, spineRamp, specCol, isMarsh);
      drawCrystalShard(buf, 7, 10, 4, 3, 1.6, accentCrystal, specCol, true);
      drawCrystalShard(buf, 19, 10, 22, 3, 1.6, accentCrystal, specCol, true);
    }
    return buf;
  };

  const buildCore = (): PartBuf => {
    const buf = new PartBuf(11, 11);
    if (!isMarsh) {
      buf.ell(5.5, 5.5, 3.8, 3.8, hexToU32("#ff3388"), true);
      buf.ell(5.5, 5.5, 3.0, 3.0, hexToU32("#ffaa33"), true);
      buf.ell(5.5, 5.5, 2.2, 2.2, hexToU32("#44ee88"), true);
      buf.ell(5.5, 5.5, 1.4, 1.4, hexToU32("#5ef2ff"), true);
      buf.psetEmit(5, 5, specCol);
      buf.psetEmit(6, 5, hexToU32("#d466ff"));
    } else {
      drawCoreOrb(buf, 5.5, 5.5, 3.4, hexToU32("#8f38ff"), hexToU32("#44ee66"), hexToU32("#e6ff99"), specCol);
    }
    return buf;
  };

  const buildHead = (dir: RigFacingDir): PartBuf => {
    const buf = new PartBuf(22, 16);
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";

    if (isSide) {
      buf.litPoly([[11 - 5 * f, 6], [11 + 2 * f, 4], [11 + 8 * f, 8], [11 + 5 * f, 12], [11 - 3 * f, 12]], armorRamp);
      drawCrystalShard(buf, 11 - 2 * f, 6, 11 - 7 * f, 1, 1.8, accentCrystal, specCol, true);
      drawCrystalShard(buf, 11 + 1 * f, 5, 11 - 4 * f, 2, 1.4, spineRamp, specCol, isMarsh);
      drawEyeSlit(buf, 11 + 4 * f, 8, -f, -1, isMarsh ? hexToU32("#9eff44") : hexToU32("#ff4499"), specCol);
    } else {
      // Sharp wide-cheeked dragon skull cleanly above chest
      buf.litPoly([[11, 3], [18, 7], [15, 13], [7, 13], [4, 7]], armorRamp);
      drawCrystalShard(buf, 7, 6, 2, 1, 1.8, accentCrystal, specCol, true);
      drawCrystalShard(buf, 15, 6, 20, 1, 1.8, isMarsh ? spineRamp : accentCrystal, specCol, true);
      if (dir === "front") {
        const ec = isMarsh ? hexToU32("#9eff44") : hexToU32("#ff44aa");
        drawEyeSlit(buf, 8, 9, 1, -1, ec, specCol);
        drawEyeSlit(buf, 14, 9, -1, -1, ec, specCol);
      } else {
        drawCrystalShard(buf, 11, 7, 11, 1, 1.6, spineRamp, specCol, true);
      }
    }
    return buf;
  };

  const buildJaw = (dir: RigFacingDir): PartBuf => {
    const buf = new PartBuf(14, 7);
    if (dir === "back") return buf;
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";
    if (isSide) {
      buf.litPoly([[7 - 2 * f, 2], [7 + 5 * f, 3], [7 + 3 * f, 5], [7 - 2 * f, 5]], spineRamp);
      buf.psetEmit(7 + 4 * f, 2, specCol);
    } else {
      buf.litPoly([[4, 2], [10, 2], [8, 5], [6, 5]], spineRamp);
      buf.psetEmit(5, 2, specCol);
      buf.psetEmit(9, 2, specCol);
    }
    return buf;
  };

  const buildCrown = (): PartBuf => {
    // Compact floating crown (16x9) so it NEVER clips y=0!
    const buf = new PartBuf(16, 9);
    if (!isMarsh) {
      drawCrystalShard(buf, 8, 7, 8, 2, 1.8, accentCrystal, specCol, true);
      drawCrystalShard(buf, 3, 7, 2, 3, 1.3, wingMembrane, specCol, true);
      drawCrystalShard(buf, 13, 7, 14, 3, 1.3, spineRamp, specCol, true);
      buf.psetEmit(8, 4, hexToU32("#ffe066"));
    } else {
      drawCrystalShard(buf, 8, 7, 8, 2, 1.9, spineRamp, specCol, true);
      drawCrystalShard(buf, 3, 7, 2, 3, 1.3, accentCrystal, specCol, true);
      drawCrystalShard(buf, 13, 7, 14, 3, 1.3, accentCrystal, specCol, true);
      buf.ell(5, 5, 1.3, 1.3, hexToU32("#78ff55"), true);
      buf.ell(11, 5, 1.3, 1.3, hexToU32("#d466ff"), true);
    }
    return buf;
  };

  const buildWingInner = (dirSide: -1 | 1, isFar: boolean): PartBuf => {
    const buf = new PartBuf(14, 13);
    const ox = dirSide < 0 ? 12 : 2;
    const tx = dirSide < 0 ? 3 : 11;
    const boneRamp = isFar ? hueRamp(5, { hue: 215, sat: 0.3, lightMin: 0.1, lightMax: 0.45 }) : armorRamp;
    const memRamp = isFar ? hueRamp(5, { hue: 240, sat: 0.4, lightMin: 0.14, lightMax: 0.5 }) : wingMembrane;

    if (!isMarsh) {
      buf.litCap(ox, 9, tx, 4, 2.0, 1.6, boneRamp);
      drawCrystalShard(buf, (ox + tx) * 0.5, 7, tx - dirSide * 1, 10, 2.3, memRamp, specCol, !isFar);
      drawCrystalShard(buf, ox - dirSide * 2, 9, ox - dirSide * 5, 11, 1.9, accentCrystal, specCol, !isFar);
    } else {
      buf.litCap(ox, 9, tx, 4, 2.2, 1.5, boneRamp);
      buf.litPoly([[ox, 9], [tx, 4], [tx - dirSide * 1, 10], [ox - dirSide * 4, 11]], memRamp);
      buf.litCap(tx, 5, tx - dirSide * 1, 11, 0.8, 0.4, accentCrystal, 0.18, !isFar);
    }
    return buf;
  };

  const buildWingOuter = (dirSide: -1 | 1, isFar: boolean): PartBuf => {
    // Slightly tighter width (15x14) so full wingspan fits inside 58px with clean margins!
    const buf = new PartBuf(15, 14);
    const ox = dirSide < 0 ? 13 : 2;
    const tx1 = dirSide < 0 ? 2 : 13;
    const memRamp = isFar ? hueRamp(5, { hue: 235, sat: 0.4, lightMin: 0.14, lightMax: 0.48 }) : accentCrystal;
    const secRamp = isFar ? memRamp : wingMembrane;

    if (!isMarsh) {
      drawCrystalShard(buf, ox, 6, tx1, 2, 2.1, memRamp, specCol, !isFar);
      drawCrystalShard(buf, ox, 7, tx1 + (dirSide < 0 ? 2 : -2), 8, 1.9, secRamp, specCol, !isFar);
      drawCrystalShard(buf, ox - dirSide * 2, 8, ox - dirSide * 7, 12, 1.6, memRamp, specCol, false);
    } else {
      buf.litCap(ox, 6, tx1, 3, 1.6, 0.8, armorRamp);
      buf.litPoly([[ox, 6], [tx1, 3], [tx1 - dirSide * 2, 9], [ox - dirSide * 5, 11], [ox - dirSide * 2, 8]], memRamp);
      buf.litCap(tx1 - dirSide * 2, 9, tx1 - dirSide * 2, 13, 0.8, 0.4, spineRamp, 0.2, !isFar);
      buf.litCap(ox - dirSide * 5, 10, ox - dirSide * 5, 13, 0.8, 0.4, accentCrystal, 0.2, !isFar);
    }
    return buf;
  };

  const buildClawArm = (dirSide: -1 | 1, isFar: boolean): PartBuf => {
    const buf = new PartBuf(12, 12);
    const ramp = isFar ? hueRamp(5, { hue: 215, sat: 0.3, lightMin: 0.12, lightMax: 0.48 }) : armorRamp;
    buf.litCap(6, 2, 6 + dirSide * 2, 7, 2.2, 1.7, ramp);
    drawCrystalShard(buf, 6 + dirSide * 2, 7, 6 + dirSide * 3, 11, 1.5, accentCrystal, specCol, !isFar);
    return buf;
  };

  const buildDir = (dir: RigFacingDir): CachedDirRig => {
    const rig = new SkeletonRig();
    const isSide = dir === "right" || dir === "left";
    const isBack = dir === "back";
    const f = dir === "left" ? -1 : 1;

    // Lowered rootY = 34 so levitating crown sits cleanly around y = 3..9 with ZERO top clip,
    // while lowest tail tip hovers cleanly at y = 49..50 (56 - 7 = 49)!
    const rootBuf = new PartBuf(14, 10);
    rootBuf.litEll(7, 5, isSide ? 4.4 : 5.6, 3.2, armorRamp);
    rig.addBone(bone("root", null, 0, 0, 7, 5, 10, rootBuf));

    const zTail = isBack ? 18 : 6;
    rig.addBone(bone("tail_1", "root", isSide ? -4 * f : 0, 3, 7, 2, zTail, buildTailSeg(1, dir)));
    rig.addBone(bone("tail_2", "tail_1", isSide ? -3 * f : 2, 6, 7, 2, zTail + 1, buildTailSeg(2, dir)));

    rig.addBone(bone("torso", "root", 0, 0, 13, 15, 12, buildTorso(dir)));
    if (!isBack) {
      const cx = dir === "right" ? 2 : dir === "left" ? -2 : 0;
      rig.addBone(bone("core", "torso", cx, -5, 5.5, 5.5, 14, buildCore()));
    }

    const zHead = isBack ? 15 : 17;
    const neckBuf = new PartBuf(10, 9);
    neckBuf.litCap(5, 7, isSide ? 5 + 2 * f : 5, 2, 3.0, 2.4, armorRamp);
    rig.addBone(bone("neck", "torso", isSide ? 2 * f : 0, -11, 5, 7, zHead - 1, neckBuf));
    rig.addBone(bone("head", "neck", isSide ? 2 * f : 0, -4, 11, 10, zHead, buildHead(dir)));
    rig.addBone(bone("jaw", "head", isSide ? 1 * f : 0, 1, 7, 2, zHead - 1, buildJaw(dir)));
    rig.addBone(bone("crown", "head", 0, -8, 8, 7, zHead + 2, buildCrown()));

    if (isSide) {
      const backSign = -f as -1 | 1;
      rig.addBone(bone("wing_inner_r", "torso", -1 * f, -9, backSign < 0 ? 12 : 2, 9, 20, buildWingInner(backSign, false)));
      rig.addBone(
        bone("wing_outer_r", "wing_inner_r", backSign * 9, -5, backSign < 0 ? 13 : 2, 6, 21, buildWingOuter(backSign, false))
      );
      rig.addBone(bone("wing_inner_l", "torso", 2 * f, -10, backSign < 0 ? 12 : 2, 9, 4, buildWingInner(backSign, true)));
      rig.addBone(
        bone("wing_outer_l", "wing_inner_l", backSign * 9, -5, backSign < 0 ? 13 : 2, 6, 5, buildWingOuter(backSign, true))
      );
    } else {
      const zW = isBack ? 19 : 7;
      rig.addBone(bone("wing_inner_l", "torso", -7, -9, 12, 9, zW, buildWingInner(-1, false)));
      rig.addBone(bone("wing_outer_l", "wing_inner_l", -9, -5, 13, 6, zW + 1, buildWingOuter(-1, false)));
      rig.addBone(bone("wing_inner_r", "torso", 7, -9, 2, 9, zW, buildWingInner(1, false)));
      rig.addBone(bone("wing_outer_r", "wing_inner_r", 9, -5, 2, 6, zW + 1, buildWingOuter(1, false)));
    }

    const zClawF = isBack ? 10 : 16;
    if (isSide) {
      rig.addBone(bone("arm_r", "torso", 2 * f, -5, 6, 2, 18, buildClawArm(f as -1 | 1, false)));
      rig.addBone(bone("arm_l", "torso", 4 * f, -6, 6, 2, 9, buildClawArm(f as -1 | 1, true)));
    } else {
      rig.addBone(bone("arm_l", "torso", -8, -5, 6, 2, zClawF, buildClawArm(-1, false)));
      rig.addBone(bone("arm_r", "torso", 8, -5, 6, 2, zClawF, buildClawArm(1, false)));
    }

    return { rig, rootX: 29, rootY: 34, litOutline, shadeOutline, rimHighlight, keepFloating: true };
  };

  const poseFn = (dir: RigFacingDir, pose: BossPoseKind): RigPose => {
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";

    if (pose === "idle") {
      return {
        root: { dy: 0 },
        torso: { angle: isSide ? f * 0.04 : 0 },
        crown: { dy: -1, angle: 0.04 },
        wing_inner_l: { angle: isSide ? f * 0.05 : 0.08 },
        wing_outer_l: { angle: isSide ? f * 0.08 : 0.12 },
        wing_inner_r: { angle: isSide ? f * 0.02 : -0.08 },
        wing_outer_r: { angle: isSide ? f * 0.05 : -0.12 },
        tail_1: { angle: isSide ? f * 0.08 : 0.08 },
        tail_2: { angle: isSide ? f * 0.14 : -0.14 },
        jaw: { dy: 0 },
      };
    }

    if (pose === "walk1" || pose === "walk2") {
      const up = pose === "walk1";
      const s = up ? 1 : -1;
      return {
        root: { dy: up ? -1 : 1 },
        torso: { angle: isSide ? f * 0.08 : s * 0.03 },
        crown: { dy: up ? -1 : 1, angle: s * 0.06 },
        wing_inner_l: { angle: isSide ? f * (up ? 0.25 : -0.22) : up ? 0.28 : -0.24 },
        wing_outer_l: { angle: isSide ? f * (up ? 0.18 : -0.16) : up ? 0.22 : -0.2 },
        wing_inner_r: { angle: isSide ? f * (up ? 0.22 : -0.18) : up ? -0.28 : 0.24 },
        wing_outer_r: { angle: isSide ? f * (up ? 0.16 : -0.14) : up ? -0.22 : 0.2 },
        tail_1: { angle: isSide ? f * (up ? 0.16 : -0.05) : s * 0.12 },
        tail_2: { angle: isSide ? f * (up ? 0.2 : -0.08) : -s * 0.18 },
        arm_l: { angle: s * 0.14 },
        arm_r: { angle: -s * 0.14 },
      };
    }

    if (pose === "windup") {
      return {
        root: { dy: -1, dx: isSide ? -f : 0 },
        torso: { angle: isSide ? -f * 0.14 : -0.06 },
        core: { scaleX: 1.25, scaleY: 1.25 },
        neck: { angle: isSide ? -f * 0.1 : 0 },
        head: { angle: isSide ? -f * 0.06 : 0 },
        jaw: { dy: 2, angle: isSide ? -f * 0.2 : 0 },
        crown: { dy: -1, scaleX: 1.08, scaleY: 1.08 },
        wing_inner_l: { angle: isSide ? f * 0.32 : 0.34 },
        wing_outer_l: { angle: isSide ? f * 0.18 : 0.2 },
        wing_inner_r: { angle: isSide ? f * 0.28 : -0.34 },
        wing_outer_r: { angle: isSide ? f * 0.16 : -0.2 },
        arm_l: { angle: isSide ? -f * 0.42 : 0.42 },
        arm_r: { angle: isSide ? -f * 0.42 : -0.42 },
        tail_1: { angle: isSide ? -f * 0.14 : 0.1 },
      };
    }

    if (pose === "atk") {
      return {
        root: { dy: 1, dx: isSide ? f * 2 : 0 },
        torso: { angle: isSide ? f * 0.2 : 0.08 },
        core: { scaleX: 1.32, scaleY: 1.32 },
        neck: { angle: isSide ? f * 0.14 : 0 },
        head: { angle: isSide ? f * 0.08 : 0 },
        jaw: { dy: 2, angle: isSide ? -f * 0.25 : 0 },
        crown: { dy: -1 },
        wing_inner_l: { angle: isSide ? -f * 0.32 : -0.32 },
        wing_outer_l: { angle: isSide ? -f * 0.2 : -0.22 },
        wing_inner_r: { angle: isSide ? -f * 0.3 : 0.32 },
        wing_outer_r: { angle: isSide ? -f * 0.18 : 0.22 },
        arm_l: { angle: isSide ? f * 0.52 : -0.52 },
        arm_r: { angle: isSide ? f * 0.52 : 0.52 },
        tail_1: { angle: isSide ? f * 0.22 : -0.16 },
        tail_2: { angle: isSide ? f * 0.2 : 0.18 },
      };
    }

    // recover
    return {
      root: { dy: 0, dx: isSide ? f : 0 },
      torso: { angle: isSide ? f * 0.08 : 0.04 },
      jaw: { dy: 1 },
      wing_inner_l: { angle: isSide ? f * 0.06 : 0.08 },
      wing_outer_l: { angle: isSide ? f * 0.05 : 0.1 },
      wing_inner_r: { angle: isSide ? f * 0.04 : -0.08 },
      wing_outer_r: { angle: isSide ? f * 0.03 : -0.1 },
      arm_l: { angle: isSide ? f * 0.18 : -0.18 },
      arm_r: { angle: isSide ? f * 0.18 : 0.18 },
    };
  };

  return makeCachedBossSpec(id, w, h, true, buildDir, poseFn);
}

// =========================================================================
// 5, 6, 7. WINGED QIONGQI SABER-FIEND FAMILY
//    - boss_gilded_null   (58x56, grounded) — Molten-Gold & Abyssal-Void Saber-Tiger + Amber Reactor
//    - boss_volcano_null  (58x56, grounded) — Scorched Basalt Hell-Qiongqi + Crimson Lava Fissures + Flame Wings
//    - boss_ice_cave_null (58x56, grounded) — Permafrost Glacier Saber-Fiend + Frost Core + Razor Icicle Wings
// =========================================================================

type QiongqiTheme = "gilded" | "volcano" | "ice";

function buildQiongqiSpec(id: string, theme: QiongqiTheme): RiggedBossSpec {
  const w = 58;
  const h = 56;

  const plateRamp =
    theme === "gilded"
      ? hueRamp(5, { hue: 266, sat: 0.42, lightMin: 0.11, lightMax: 0.58, shift: 24 })
      : theme === "volcano"
        ? hueRamp(5, { hue: 8, sat: 0.22, lightMin: 0.1, lightMax: 0.44, shift: 18 })
        : hueRamp(5, { hue: 210, sat: 0.65, lightMin: 0.16, lightMax: 0.8, shift: 24 });

  const accentRamp =
    theme === "gilded"
      ? hueRamp(5, { hue: 36, sat: 0.92, lightMin: 0.28, lightMax: 0.88, shift: 26 })
      : theme === "volcano"
        ? hueRamp(5, { hue: 14, sat: 0.96, lightMin: 0.34, lightMax: 0.9, shift: 32 })
        : hueRamp(5, { hue: 188, sat: 0.9, lightMin: 0.36, lightMax: 0.94, shift: 20 });

  const hornRamp =
    theme === "gilded"
      ? hueRamp(5, { hue: 256, sat: 0.28, lightMin: 0.08, lightMax: 0.48, shift: 18 })
      : theme === "volcano"
        ? hueRamp(5, { hue: 20, sat: 0.24, lightMin: 0.14, lightMax: 0.52, shift: 16 })
        : accentRamp;

  const coreOuter =
    theme === "gilded" ? hexToU32("#ff7700") : theme === "volcano" ? hexToU32("#ff2200") : hexToU32("#29b6ff");
  const coreMid =
    theme === "gilded" ? hexToU32("#ffd033") : theme === "volcano" ? hexToU32("#ff9922") : hexToU32("#99f2ff");
  const coreInner = rgba(255, 255, 255, 255);
  const specCol = rgba(245, 252, 255, 255);
  const fangRamp = hueRamp(4, {
    hue: theme === "volcano" ? 28 : theme === "ice" ? 192 : 46,
    sat: theme === "gilded" ? 0.35 : 0.72,
    lightMin: 0.62,
    lightMax: 0.98,
    shift: 12,
  });
  const { lit: litOutline, shade: shadeOutline } = outlinePairFromRamp(plateRamp);
  const rimHighlight =
    theme === "gilded"
      ? hexToU32("#ffe48a")
      : theme === "volcano"
        ? hexToU32("#ff8866")
        : hexToU32("#d4faff");

  const buildThigh = (dir: RigFacingDir, isNear: boolean): PartBuf => {
    const buf = new PartBuf(14, 13);
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";
    const pRamp = isNear ? plateRamp : hueRamp(5, { hue: 240, sat: 0.28, lightMin: 0.09, lightMax: 0.42 });
    const ax = isSide ? 7 - 1 * f : 7;
    const bx = isSide ? 7 + 3 * f : 7;
    if (theme === "gilded") {
      drawStripedCap(buf, ax, 2, bx, 9, 3.6, 2.5, pRamp, accentRamp, 1.0);
    } else {
      buf.litCap(ax, 2, bx, 9, 3.6, 2.5, pRamp);
      if (theme === "volcano") buf.crackEtch(811, coreMid, 0.84, true);
      if (theme === "ice") drawCrystalShard(buf, ax, 5, ax - 3 * f, 2, 1.4, accentRamp, specCol, false);
    }
    return buf;
  };

  const buildShin = (dir: RigFacingDir, isNear: boolean): PartBuf => {
    const buf = new PartBuf(14, 13);
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";
    const pRamp = isNear ? plateRamp : hueRamp(5, { hue: 240, sat: 0.28, lightMin: 0.09, lightMax: 0.42 });
    const tx = isSide ? 7 - 2 * f : 7;
    buf.litCap(tx, 2, 7, 8, 2.6, 2.4, pRamp);
    const pawFront = isSide ? 7 + 4 * f : 10;
    const pawBack = isSide ? 7 - 2 * f : 4;
    buf.litPoly(
      [
        [Math.min(pawFront, pawBack), 7],
        [Math.max(pawFront, pawBack), 7],
        [Math.max(pawFront, pawBack) + 1, 10],
        [Math.min(pawFront, pawBack) - 1, 10],
      ],
      theme === "gilded" ? accentRamp : pRamp
    );
    buf.psetEmit(isSide ? pawFront + f : 4, 10, theme === "volcano" ? coreMid : specCol);
    buf.psetEmit(isSide ? pawFront : 7, 10, theme === "volcano" ? coreOuter : coreMid);
    buf.psetEmit(isSide ? pawFront - f : 10, 10, theme === "volcano" ? coreMid : specCol);
    return buf;
  };

  const buildTail = (seg: 1 | 2, dir: RigFacingDir): PartBuf => {
    const buf = new PartBuf(14, 14);
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";
    if (seg === 1) {
      drawStripedCap(buf, 7, 2, isSide ? 7 - 4 * f : 7, 10, 2.5, 1.9, plateRamp, accentRamp, 1.1);
    } else {
      buf.litCap(7, 2, isSide ? 7 - 4 * f : 7, 10, 1.9, 1.1, plateRamp);
      drawCrystalShard(buf, isSide ? 7 - 3 * f : 7, 8, isSide ? 7 - 6 * f : 7, 13, 2.2, accentRamp, specCol, true);
    }
    return buf;
  };

  const buildTorso = (dir: RigFacingDir): PartBuf => {
    const isSide = dir === "right" || dir === "left";
    const buf = new PartBuf(26, 22);
    // Dramatic V-tapered muscular feline-fiend torso (wide armored shoulders -> narrow waist)!
    if (theme === "gilded") {
      drawStripedCap(buf, 13, 17, 13, 6, 4.6, isSide ? 6.8 : 9.8, plateRamp, accentRamp, 0.85);
      buf.litPoly(
        isSide ? [[6, 3], [20, 3], [19, 10], [7, 10]] : [[2, 3], [24, 3], [21, 10], [5, 10]],
        plateRamp
      );
    } else {
      buf.litPoly(
        isSide
          ? [[7, 3], [19, 3], [21, 9], [16, 18], [10, 18], [5, 9]]
          : [[2, 3], [24, 3], [25, 8], [18, 18], [8, 18], [1, 8]],
        plateRamp
      );
      if (theme === "volcano") {
        buf.materialGrain("stone", plateRamp, 619, 0.25);
        buf.crackEtch(991, coreOuter, 0.78, true);
        buf.crackEtch(997, coreMid, 0.88, true);
      } else {
        buf.materialGrain("crystal", plateRamp, 623, 0.24);
        drawCrystalShard(buf, 5, 5, 1, 0, 2.2, accentRamp, specCol, false);
        drawCrystalShard(buf, 21, 5, 25, 0, 2.2, accentRamp, specCol, false);
      }
    }
    if (theme === "gilded") {
      buf.materialGrain("metal", plateRamp, 617, 0.22);
    }

    if (dir !== "back") {
      const cx = dir === "right" ? 15 : dir === "left" ? 11 : 13;
      buf.ell(cx, 9, isSide ? 3.8 : 4.6, 4.4, shadeOf(plateRamp, 0));
      if (theme === "ice") {
        for (const dy of [-2, 1]) {
          buf.litCap(cx - 4, 9 + dy, cx - 1, 9 + dy + 0.6, 1.1, 0.8, accentRamp);
          buf.litCap(cx + 4, 9 + dy, cx + 1, 9 + dy + 0.6, 1.1, 0.8, accentRamp);
        }
      }
    } else {
      drawCrystalShard(buf, 13, 8, 13, 1, 2.4, accentRamp, specCol, theme !== "gilded");
      buf.litCap(13, 6, 13, 17, 3.0, 2.2, accentRamp);
    }
    return buf;
  };

  const buildCore = (): PartBuf => {
    const buf = new PartBuf(11, 11);
    drawCoreOrb(buf, 5.5, 5.5, 3.2, coreOuter, coreMid, coreInner, specCol);
    return buf;
  };

  const buildHead = (dir: RigFacingDir): PartBuf => {
    const buf = new PartBuf(26, 22);
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";
    const cx = 13;

    if (theme === "gilded") {
      if (isSide) {
        buf.litCap(cx, 10, cx - 8 * f, 2, 2.3, 0.8, hornRamp);
        buf.litCap(cx + 2 * f, 9, cx - 4 * f, 2, 1.5, 0.6, plateRamp);
      } else {
        buf.litCap(8, 10, 2, 1, 2.3, 0.8, hornRamp);
        buf.litCap(18, 10, 24, 1, 2.3, 0.8, hornRamp);
      }
    } else if (theme === "volcano") {
      if (isSide) {
        drawCrystalShard(buf, cx, 10, cx - 9 * f, 2, 2.4, hornRamp, coreMid, true);
        drawCrystalShard(buf, cx + 2 * f, 10, cx - 3 * f, 1, 1.6, accentRamp, coreMid, true);
      } else {
        drawCrystalShard(buf, 8, 10, 2, 1, 2.4, hornRamp, coreMid, true);
        drawCrystalShard(buf, 18, 10, 24, 1, 2.4, hornRamp, coreMid, true);
      }
    } else {
      if (isSide) {
        drawCrystalShard(buf, cx, 10, cx - 8 * f, 1, 2.2, hornRamp, specCol, true);
        drawCrystalShard(buf, cx + 2 * f, 9, cx - 2 * f, 1, 1.8, hornRamp, specCol, true);
      } else {
        drawCrystalShard(buf, 7, 10, 2, 1, 2.0, hornRamp, specCol, true);
        drawCrystalShard(buf, 19, 10, 24, 1, 2.0, hornRamp, specCol, true);
        drawCrystalShard(buf, 13, 9, 13, 1, 1.7, hornRamp, specCol, true);
      }
    }

    if (isSide) {
      buf.litPoly(
        [[cx - 5 * f, 9], [cx + 3 * f, 8], [cx + 8 * f, 12], [cx + 5 * f, 15], [cx - 4 * f, 15]],
        theme === "gilded" ? accentRamp : plateRamp
      );
      if (theme === "gilded") buf.litCap(cx - 2 * f, 10, cx + 2 * f, 13, 1.1, 0.9, plateRamp);
      if (theme === "volcano") buf.crackEtch(701, coreMid, 0.85, true);
      drawEyeSlit(buf, cx + 3 * f, 11, -f, -1, coreMid, coreInner);
      buf.litCap(cx + 6 * f, 14, cx + 6 * f, 17, 1.0, 0.4, fangRamp, 0.2, theme !== "gilded");
    } else {
      buf.litPoly([[7, 8], [19, 8], [20, 13], [16, 16], [10, 16], [6, 13]], theme === "gilded" ? accentRamp : plateRamp);
      if (theme === "gilded") {
        buf.litCap(10, 9, 11, 12, 0.9, 0.7, plateRamp);
        buf.litCap(16, 9, 15, 12, 0.9, 0.7, plateRamp);
      } else if (theme === "volcano") {
        buf.crackEtch(702, coreMid, 0.86, true);
      }
      if (dir === "front") {
        drawEyeSlit(buf, 10, 12, 1, -1, coreMid, coreInner);
        drawEyeSlit(buf, 16, 12, -1, -1, coreMid, coreInner);
        buf.litCap(10, 15, 10, 18, 1.0, 0.4, fangRamp, 0.2, theme !== "gilded");
        buf.litCap(16, 15, 16, 18, 1.0, 0.4, fangRamp, 0.2, theme !== "gilded");
      }
    }
    return buf;
  };

  const buildJaw = (dir: RigFacingDir): PartBuf => {
    const buf = new PartBuf(14, 8);
    if (dir === "back") return buf;
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";
    const col = theme === "gilded" ? plateRamp : accentRamp;
    if (isSide) {
      buf.litPoly([[7 - 2 * f, 2], [7 + 5 * f, 3], [7 + 3 * f, 5], [7 - 2 * f, 5]], col);
      buf.psetEmit(7 + 4 * f, 2, coreInner);
    } else {
      buf.litPoly([[4, 2], [10, 2], [8, 5], [6, 5]], col);
      buf.psetEmit(5, 2, coreInner);
      buf.psetEmit(9, 2, coreInner);
    }
    return buf;
  };

  const buildWing = (dirSide: -1 | 1, isFar: boolean): PartBuf => {
    // Larger menacing wingspan (24x22) rising prominently behind the shoulders!
    const buf = new PartBuf(24, 22);
    const ox = dirSide < 0 ? 21 : 3;
    const baseRamp = isFar ? hueRamp(5, { hue: 235, sat: 0.3, lightMin: 0.08, lightMax: 0.4 }) : plateRamp;
    const tipRamp = isFar ? baseRamp : accentRamp;

    if (theme === "gilded") {
      buf.litCap(ox, 14, ox + dirSide * 15, 3, 2.4, 1.3, baseRamp);
      drawPinionBlade(buf, ox + dirSide * 13, 4, ox + dirSide * 19, 1, 2.3, tipRamp, coreInner, 0.85, !isFar);
      drawPinionBlade(buf, ox + dirSide * 10, 7, ox + dirSide * 19, 7, 2.3, baseRamp, coreMid, 0.72, !isFar);
      drawPinionBlade(buf, ox + dirSide * 7, 10, ox + dirSide * 16, 14, 2.1, baseRamp, coreMid, 0.72, !isFar);
      drawPinionBlade(buf, ox + dirSide * 4, 12, ox + dirSide * 12, 19, 1.9, tipRamp, coreInner, 0.8, !isFar);
    } else if (theme === "volcano") {
      buf.litCap(ox, 14, ox + dirSide * 14, 4, 2.3, 1.2, baseRamp);
      drawPinionBlade(buf, ox + dirSide * 12, 5, ox + dirSide * 19, 1, 2.7, tipRamp, coreInner, 0.75, !isFar);
      drawPinionBlade(buf, ox + dirSide * 9, 8, ox + dirSide * 19, 8, 2.5, tipRamp, coreMid, 0.65, !isFar);
      drawPinionBlade(buf, ox + dirSide * 6, 11, ox + dirSide * 14, 17, 2.3, baseRamp, coreOuter, 0.55, !isFar);
      buf.crackEtch(331, coreMid, 0.82, !isFar);
    } else {
      buf.litCap(ox, 14, ox + dirSide * 12, 5, 2.1, 1.2, baseRamp);
      drawCrystalShard(buf, ox + dirSide * 11, 5, ox + dirSide * 19, 1, 2.3, tipRamp, specCol, !isFar);
      drawCrystalShard(buf, ox + dirSide * 8, 8, ox + dirSide * 19, 8, 2.1, tipRamp, specCol, !isFar);
      drawCrystalShard(buf, ox + dirSide * 6, 11, ox + dirSide * 16, 14, 1.9, baseRamp, specCol, !isFar);
      drawCrystalShard(buf, ox + dirSide * 3, 13, ox + dirSide * 11, 19, 1.7, tipRamp, specCol, false);
    }
    return buf;
  };

  const buildArmUpper = (isNear: boolean): PartBuf => {
    const buf = new PartBuf(12, 12);
    const ramp = isNear ? plateRamp : hueRamp(5, { hue: 240, sat: 0.25, lightMin: 0.09, lightMax: 0.4 });
    buf.litCap(6, 2, 6, 9, 3.0, 2.6, ramp);
    buf.litEll(6, 3, 3.5, 2.5, theme === "gilded" ? accentRamp : ramp);
    return buf;
  };

  const buildForearmClaw = (dirSide: -1 | 1, isNear: boolean): PartBuf => {
    const buf = new PartBuf(14, 16);
    const ramp = isNear ? plateRamp : hueRamp(5, { hue: 240, sat: 0.25, lightMin: 0.09, lightMax: 0.4 });
    buf.litCap(7, 2, 7, 9, 3.0, 3.2, ramp);
    for (const dx of [-3, 0, 3]) {
      drawCrystalShard(buf, 7 + dx, 9, 7 + dx + dirSide * 2, 15, 1.2, accentRamp, specCol, isNear);
    }
    return buf;
  };

  const buildDir = (dir: RigFacingDir): CachedDirRig => {
    const rig = new SkeletonRig();
    const isSide = dir === "right" || dir === "left";
    const isBack = dir === "back";
    const f = dir === "left" ? -1 : 1;

    const rootBuf = new PartBuf(14, 10);
    rootBuf.litEll(7, 5, isSide ? 4.4 : 5.6, 3.2, plateRamp);
    rig.addBone(bone("root", null, 0, 0, 7, 5, 10, rootBuf));

    const zLegL = dir === "right" ? 4 : dir === "left" ? 13 : 7;
    const zLegR = dir === "right" ? 13 : dir === "left" ? 4 : 7;
    const lax = isSide ? 2.5 : 5.6;
    rig.addBone(bone("leg_l", "root", isSide ? -2.5 * f : lax, 1, 7, 2, zLegL, buildThigh(dir, dir !== "right")));
    rig.addBone(bone("shin_l", "leg_l", isSide ? 3 * f : 0, 7, 7, 2, zLegL + 1, buildShin(dir, dir !== "right")));
    rig.addBone(bone("leg_r", "root", isSide ? 2.5 * f : -lax, 1, 7, 2, zLegR, buildThigh(dir, dir !== "left")));
    rig.addBone(bone("shin_r", "leg_r", isSide ? 3 * f : 0, 7, 7, 2, zLegR + 1, buildShin(dir, dir !== "left")));

    const zTail = isBack ? 19 : 3;
    rig.addBone(bone("tail_1", "root", isSide ? -4 * f : 0, 2, 7, 2, zTail, buildTail(1, dir)));
    rig.addBone(bone("tail_2", "tail_1", isSide ? -3 * f : 0, 7, 7, 2, zTail + 1, buildTail(2, dir)));

    rig.addBone(bone("torso", "root", 0, 0, 13, 17, 11, buildTorso(dir)));
    if (!isBack) {
      const cx = dir === "right" ? 2 : dir === "left" ? -2 : 0;
      rig.addBone(bone("core", "torso", cx, -8, 5.5, 5.5, 14, buildCore()));
    }

    const zHead = isBack ? 15 : 18;
    rig.addBone(bone("head", "torso", isSide ? 2 * f : 0, -14, 13, 15, zHead, buildHead(dir)));
    rig.addBone(bone("jaw", "head", isSide ? 1 * f : 0, 0, 7, 2, zHead - 1, buildJaw(dir)));

    if (isSide) {
      const backSign = -f as -1 | 1;
      rig.addBone(bone("wing_r", "torso", -1 * f, -11, backSign < 0 ? 21 : 3, 14, 21, buildWing(backSign, false)));
      rig.addBone(bone("wing_l", "torso", 2 * f, -12, backSign < 0 ? 21 : 3, 14, 2, buildWing(backSign, true)));
    } else {
      const zW = isBack ? 17 : 5;
      rig.addBone(bone("wing_l", "torso", -6, -12, 21, 14, zW, buildWing(-1, false)));
      rig.addBone(bone("wing_r", "torso", 6, -12, 3, 14, zW, buildWing(1, false)));
    }

    const rSide = dir === "front" ? -1 : dir === "back" ? 1 : 0;
    const zArmR = dir === "left" ? 3 : dir === "right" ? 22 : isBack ? 18 : 20;
    const zArmL = dir === "right" ? 3 : dir === "left" ? 22 : isBack ? 18 : 20;
    const rAx = isSide ? 2 * f : rSide * 11;
    const lAx = isSide ? 4 * f : -rSide * 11;
    const clawDirR: -1 | 1 = isSide ? (f as -1 | 1) : dir === "back" ? 1 : -1;
    const clawDirL: -1 | 1 = isSide ? (f as -1 | 1) : dir === "back" ? -1 : 1;

    rig.addBone(bone("arm_r", "torso", rAx, -11, 6, 2, zArmR, buildArmUpper(dir !== "left")));
    rig.addBone(bone("forearm_r", "arm_r", 0, 7, 7, 2, zArmR + 1, buildForearmClaw(clawDirR, dir !== "left")));
    rig.addBone(bone("arm_l", "torso", lAx, -11, 6, 2, zArmL, buildArmUpper(dir !== "right")));
    rig.addBone(bone("forearm_l", "arm_l", 0, 7, 7, 2, zArmL + 1, buildForearmClaw(clawDirL, dir !== "right")));

    return { rig, rootX: 29, rootY: 37, litOutline, shadeOutline, rimHighlight, keepFloating: false };
  };

  const poseFn = (dir: RigFacingDir, pose: BossPoseKind): RigPose => {
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";

    if (pose === "idle") {
      // Prowling wide-shouldered predator stance (never boxy!)
      return {
        root: { dy: 0 },
        torso: { angle: isSide ? f * 0.06 : 0 },
        core: { scaleX: 1.06, scaleY: 1.06 },
        wing_l: { angle: isSide ? f * 0.08 : 0.16 },
        wing_r: { angle: isSide ? f * 0.04 : -0.16 },
        arm_r: { angle: isSide ? -0.25 * f : 0.36 },
        forearm_r: { angle: isSide ? -0.35 * f : -0.48 },
        arm_l: { angle: isSide ? -0.35 * f : -0.36 },
        forearm_l: { angle: isSide ? -0.25 * f : 0.48 },
        tail_1: { angle: isSide ? f * 0.08 : 0.1 },
        tail_2: { angle: isSide ? f * 0.14 : -0.18 },
      };
    }

    if (pose === "walk1" || pose === "walk2") {
      const s = pose === "walk1" ? 1 : -1;
      return {
        root: { dy: -1, angle: isSide ? f * 0.05 : s * 0.03 },
        torso: { angle: isSide ? f * 0.1 : s * 0.05 },
        leg_l: { angle: s * 0.34 },
        shin_l: { angle: s > 0 ? -0.22 : 0.14 },
        leg_r: { angle: -s * 0.34 },
        shin_r: { angle: s < 0 ? -0.22 : 0.14 },
        wing_l: { angle: isSide ? f * (s > 0 ? 0.28 : -0.16) : s > 0 ? 0.3 : -0.18 },
        wing_r: { angle: isSide ? f * (s > 0 ? 0.24 : -0.14) : s > 0 ? -0.3 : 0.18 },
        arm_r: { angle: (isSide ? -0.3 * f : 0.34) - s * 0.26 },
        forearm_r: { angle: isSide ? -0.3 * f : -0.4 },
        arm_l: { angle: (isSide ? -0.3 * f : -0.34) + s * 0.26 },
        forearm_l: { angle: isSide ? -0.3 * f : 0.4 },
        tail_1: { angle: isSide ? f * (s * 0.16) : s * 0.2 },
      };
    }

    if (pose === "windup") {
      return {
        root: { dy: 1, dx: isSide ? -f : 0 },
        torso: { angle: isSide ? -f * 0.2 : -0.08 },
        core: { scaleX: 1.24, scaleY: 1.24 },
        head: { angle: isSide ? -f * 0.12 : 0 },
        jaw: { dy: 2, angle: isSide ? -f * 0.25 : 0 },
        leg_l: { angle: 0.25 * f },
        leg_r: { angle: -0.2 * f },
        wing_l: { angle: isSide ? f * 0.42 : 0.44 },
        wing_r: { angle: isSide ? f * 0.38 : -0.44 },
        arm_r: { angle: isSide ? f * 0.95 : 0.88 },
        forearm_r: { angle: isSide ? -f * 0.45 : -0.35 },
        arm_l: { angle: isSide ? f * 0.85 : -0.88 },
        forearm_l: { angle: isSide ? -f * 0.4 : 0.35 },
      };
    }

    if (pose === "atk") {
      // Ferocious inward cross-rending claw slash on front/back + deep lunge on side!
      return {
        root: { dy: -1, dx: isSide ? f * 2 : 0 },
        torso: { angle: isSide ? f * 0.24 : 0.1 },
        core: { scaleX: 1.32, scaleY: 1.32 },
        head: { angle: isSide ? f * 0.1 : 0 },
        jaw: { dy: 2, angle: isSide ? -f * 0.3 : 0 },
        leg_l: { angle: -0.26 * f },
        leg_r: { angle: 0.28 * f },
        wing_l: { angle: isSide ? -f * 0.32 : -0.32 },
        wing_r: { angle: isSide ? -f * 0.3 : 0.32 },
        arm_r: { angle: isSide ? -f * 1.15 : -0.38 },
        forearm_r: { angle: isSide ? -f * 0.25 : 0.65 },
        arm_l: { angle: isSide ? -f * 0.95 : 0.38 },
        forearm_l: { angle: isSide ? -f * 0.22 : -0.65 },
        tail_1: { angle: isSide ? f * 0.25 : -0.2 },
      };
    }

    // recover
    return {
      root: { dy: 1, dx: isSide ? f : 0 },
      torso: { angle: isSide ? f * 0.1 : 0.05 },
      jaw: { dy: 1 },
      wing_l: { angle: isSide ? f * 0.12 : 0.14 },
      wing_r: { angle: isSide ? f * 0.1 : -0.14 },
      arm_r: { angle: isSide ? -f * 0.55 : -0.15 },
      forearm_r: { angle: isSide ? -f * 0.2 : 0.25 },
      arm_l: { angle: isSide ? -f * 0.45 : 0.15 },
      forearm_l: { angle: isSide ? -f * 0.2 : -0.25 },
    };
  };

  return makeCachedBossSpec(id, w, h, false, buildDir, poseFn);
}

// =========================================================================
// 8. WORLD BOSS — THE ERASER (64x62, floating)
// =========================================================================

function buildTheEraserSpec(): RiggedBossSpec {
  const w = 64;
  const h = 62;

  const porcelainRamp = hueRamp(5, { hue: 228, sat: 0.16, lightMin: 0.28, lightMax: 0.96, shift: 16 });
  const slateRamp = hueRamp(5, { hue: 256, sat: 0.34, lightMin: 0.08, lightMax: 0.56, shift: 22 });
  const irisOuter = hexToU32("#7a1fd4");
  const irisMid = hexToU32("#d06eff");
  const irisCore = hexToU32("#f7ddff");
  const glitchMag = hexToU32("#ff2e88");
  const glitchCyan = hexToU32("#2ef2ff");
  const voidBlack = rgba(10, 6, 20, 255);
  const specCol = rgba(255, 255, 255, 255);
  const { lit: litOutline, shade: shadeOutline } = outlinePairFromRamp(slateRamp);
  const rimHighlight = hexToU32("#e8f7ff");

  const buildWingTier = (tier: "up" | "mid" | "low", side: -1 | 1, isFar: boolean): PartBuf => {
    const buf = new PartBuf(22, 18);
    const ox = side < 0 ? 19 : 3;
    const baseRamp = isFar
      ? hueRamp(5, { hue: 250, sat: 0.3, lightMin: 0.08, lightMax: 0.42 })
      : tier === "up"
        ? porcelainRamp
        : tier === "mid"
          ? slateRamp
          : porcelainRamp;
    const secRamp = isFar ? baseRamp : tier === "up" ? slateRamp : porcelainRamp;

    if (tier === "up") {
      drawPinionBlade(buf, ox, 14, ox + side * 15, 3, 2.3, baseRamp, glitchCyan, 0.78, !isFar);
      drawPinionBlade(buf, ox + side * 2, 14, ox + side * 13, 8, 2.0, secRamp, glitchMag, 0.75, !isFar);
      drawPinionBlade(buf, ox + side * 1, 14, ox + side * 9, 12, 1.6, baseRamp, glitchCyan, 0.78, !isFar);
    } else if (tier === "mid") {
      drawPinionBlade(buf, ox, 9, ox + side * 15, 4, 2.1, porcelainRamp, glitchMag, 0.76, !isFar);
      drawPinionBlade(buf, ox, 10, ox + side * 14, 10, 1.9, baseRamp, glitchCyan, 0.78, !isFar);
      drawPinionBlade(buf, ox, 11, ox + side * 10, 14, 1.6, baseRamp, glitchMag, 0.78, !isFar);
    } else {
      drawPinionBlade(buf, ox, 4, ox + side * 12, 14, 1.9, baseRamp, glitchCyan, 0.78, !isFar);
      drawPinionBlade(buf, ox, 5, ox + side * 8, 16, 1.7, secRamp, glitchMag, 0.78, !isFar);
    }
    if (!isFar) buf.glitchTear(tier === "up" ? 41 : tier === "mid" ? 83 : 127, glitchMag, glitchCyan, 0.14);
    return buf;
  };

  const buildTorso = (dir: RigFacingDir): PartBuf => {
    const isSide = dir === "right" || dir === "left";
    const buf = new PartBuf(24, 22);
    if (isSide) {
      const ramp = dir === "right" ? porcelainRamp : slateRamp;
      buf.litPoly([[7, 2], [17, 2], [19, 10], [16, 19], [8, 19], [5, 10]], ramp);
    } else {
      const leftHalf = dir === "front" ? porcelainRamp : slateRamp;
      const rightHalf = dir === "front" ? slateRamp : porcelainRamp;
      buf.litPoly([[4, 2], [12, 2], [12, 19], [7, 19], [2, 9]], leftHalf);
      buf.litPoly([[12, 2], [20, 2], [22, 9], [17, 19], [12, 19]], rightHalf);
    }
    buf.materialGrain("metal", porcelainRamp, 719, 0.2);

    if (dir !== "back") {
      const cx = dir === "right" ? 14 : dir === "left" ? 10 : 12;
      buf.ell(cx, 10, isSide ? 4.2 : 5.2, 5.2, voidBlack);
      for (const dy of [-3, 0, 3]) {
        buf.litCap(cx - 5, 10 + dy, cx - 2, 10 + dy + 0.6, 1.2, 0.8, porcelainRamp);
        buf.litCap(cx + 5, 10 + dy, cx + 2, 10 + dy + 0.6, 1.2, 0.8, slateRamp);
      }
      buf.psetEmit(cx, 16, irisMid);
      buf.psetEmit(cx, 17, irisOuter);
    } else {
      buf.litCap(12, 3, 12, 18, 2.6, 2.0, porcelainRamp);
      buf.psetEmit(12, 7, glitchCyan);
      buf.psetEmit(12, 11, glitchMag);
    }
    return buf;
  };

  const buildCore = (): PartBuf => {
    const buf = new PartBuf(11, 11);
    buf.ell(5.5, 5.5, 4.2, 4.2, voidBlack);
    buf.ell(5.5, 5.0, 2.5, 2.8, irisOuter, true);
    buf.ell(5.5, 5.0, 1.6, 1.8, irisMid, true);
    buf.psetEmit(5, 5, voidBlack);
    buf.psetEmit(5, 4, irisCore);
    buf.psetEmit(4, 8, irisMid);
    buf.psetEmit(4, 9, glitchCyan);
    buf.psetEmit(6, 8, glitchMag);
    return buf;
  };

  const buildHead = (dir: RigFacingDir): PartBuf => {
    const buf = new PartBuf(20, 18);
    const isSide = dir === "right" || dir === "left";
    const f = dir === "left" ? -1 : 1;

    if (isSide) {
      const sideRamp = dir === "right" ? porcelainRamp : slateRamp;
      buf.litPoly([[7, 5], [13, 5], [15, 10], [11, 15], [6, 12]], sideRamp);
      drawCrystalShard(buf, 10, 5, 10 - 2 * f, 1, 1.6, dir === "right" ? slateRamp : porcelainRamp, specCol, false);
      drawEyeSlit(buf, 10 + 3 * f, 10, -f, -1, dir === "right" ? glitchCyan : glitchMag, specCol);
    } else {
      const leftMask = dir === "front" ? porcelainRamp : slateRamp;
      const rightMask = dir === "front" ? slateRamp : porcelainRamp;
      buf.litPoly([[10, 3], [10, 15], [6, 13], [5, 8]], leftMask);
      buf.litPoly([[10, 3], [15, 8], [14, 13], [10, 15]], rightMask);
      drawCrystalShard(buf, 10, 5, 10, 1, 1.8, porcelainRamp, specCol, false);
      if (dir === "front") {
        drawEyeSlit(buf, 8, 10, 1, 0, glitchMag, specCol);
        drawEyeSlit(buf, 12, 10, -1, 0, glitchCyan, specCol);
      }
    }
    return buf;
  };

  const buildHalo = (): PartBuf => {
    // Wide crisp fractured geometric halo clearly framing above the archangel mask
    const buf = new PartBuf(26, 13);
    buf.litPoly([[2, 11], [5, 4], [9, 2], [10, 4], [7, 6], [4, 11]], porcelainRamp);
    buf.litPoly([[24, 11], [21, 4], [17, 2], [16, 4], [19, 6], [22, 11]], slateRamp);
    buf.litPoly([[13, 0], [15, 3], [13, 5], [11, 3]], porcelainRamp, { emissive: true });
    buf.psetEmit(4, 6, glitchCyan);
    buf.psetEmit(21, 6, glitchMag);
    buf.psetEmit(13, 2, specCol);
    return buf;
  };

  const buildJudgementSword = (): PartBuf => {
    // Compacted 25px Erasure Judgement Greatsword gripped cleanly at (7, 20) -> zero windup top clip!
    const buf = new PartBuf(14, 25);
    buf.litCap(7, 23, 7, 18, 1.2, 1.2, slateRamp);
    buf.psetEmit(7, 24, glitchMag);
    buf.litPoly([[2, 17], [12, 17], [10, 19], [4, 19]], porcelainRamp);
    buf.psetEmit(3, 17, glitchCyan);
    buf.psetEmit(11, 17, glitchMag);
    buf.litPoly([[7, 1], [7, 17], [4, 17], [5, 5]], porcelainRamp);
    buf.litPoly([[7, 1], [9, 5], [10, 17], [7, 17]], slateRamp);
    buf.materialGrain("metal", porcelainRamp, 819, 0.22);
    for (let y = 3; y <= 16; y++) {
      buf.psetEmit(7, y, (y & 3) === 0 ? glitchCyan : (y & 3) === 2 ? glitchMag : specCol);
    }
    buf.glitchTear(519, glitchMag, glitchCyan, 0.22);
    return buf;
  };

  const buildDir = (dir: RigFacingDir): CachedDirRig => {
    const rig = new SkeletonRig();
    const isSide = dir === "right" || dir === "left";
    const isBack = dir === "back";
    const f = dir === "left" ? -1 : 1;

    // Root at (32, 37) -> vestments hover cleanly down to y = 54 (62 - 8), leaving 8px clear hover AND generous sky headroom!
    const rootBuf = new PartBuf(20, 22);
    rootBuf.litPoly(
      isSide
        ? [[6, 2], [14, 2], [16, 12], [12, 18], [8, 18], [4, 12]]
        : [[4, 2], [10, 2], [10, 18], [5, 17], [2, 11]],
      dir === "front" ? porcelainRamp : slateRamp
    );
    if (!isSide) {
      rootBuf.litPoly([[10, 2], [16, 2], [18, 11], [15, 17], [10, 18]], dir === "front" ? slateRamp : porcelainRamp);
    }
    rootBuf.materialGrain("cloth", slateRamp, 919, 0.2);
    rootBuf.glitchTear(601, glitchMag, glitchCyan, 0.12);
    rig.addBone(bone("root", null, 0, 0, 10, 3, 10, rootBuf));

    rig.addBone(bone("torso", "root", 0, 1, 12, 17, 12, buildTorso(dir)));
    if (!isBack) {
      const cx = dir === "right" ? 2 : dir === "left" ? -2 : 0;
      rig.addBone(bone("core", "torso", cx, -7, 5.5, 5.5, 14, buildCore()));
    }

    const zHead = isBack ? 16 : 18;
    rig.addBone(bone("head", "torso", isSide ? 1 * f : 0, -14, 10, 12, zHead, buildHead(dir)));
    rig.addBone(bone("halo", "head", 0, -9, 13, 10, zHead + 1, buildHalo()));

    if (isSide) {
      const backSign = -f as -1 | 1;
      const ox = backSign < 0 ? 19 : 3;
      rig.addBone(bone("wing_up_r", "torso", -2 * f, -12, ox, 14, 20, buildWingTier("up", backSign, false)));
      rig.addBone(bone("wing_mid_r", "torso", -2 * f, -8, ox, 9, 19, buildWingTier("mid", backSign, false)));
      rig.addBone(bone("wing_low_r", "torso", -2 * f, -4, ox, 4, 18, buildWingTier("low", backSign, false)));
      rig.addBone(bone("wing_up_l", "torso", 2 * f, -13, ox, 14, 4, buildWingTier("up", backSign, true)));
      rig.addBone(bone("wing_mid_l", "torso", 2 * f, -9, ox, 9, 3, buildWingTier("mid", backSign, true)));
      rig.addBone(bone("wing_low_l", "torso", 2 * f, -5, ox, 4, 2, buildWingTier("low", backSign, true)));
    } else {
      const zW = isBack ? 19 : 5;
      rig.addBone(bone("wing_up_l", "torso", -6, -12, 19, 14, zW + 2, buildWingTier("up", -1, false)));
      rig.addBone(bone("wing_mid_l", "torso", -7, -8, 19, 9, zW + 1, buildWingTier("mid", -1, false)));
      rig.addBone(bone("wing_low_l", "torso", -6, -4, 19, 4, zW, buildWingTier("low", -1, false)));
      rig.addBone(bone("wing_up_r", "torso", 6, -12, 3, 14, zW + 2, buildWingTier("up", 1, false)));
      rig.addBone(bone("wing_mid_r", "torso", 7, -8, 3, 9, zW + 1, buildWingTier("mid", 1, false)));
      rig.addBone(bone("wing_low_r", "torso", 6, -4, 3, 4, zW, buildWingTier("low", 1, false)));
    }

    const rSide = dir === "front" ? -1 : dir === "back" ? 1 : 0;
    const rAx = isSide ? (dir === "right" ? 2 : -1) : rSide * 9;
    const zArmR = dir === "left" ? 4 : dir === "right" ? 23 : isBack ? 18 : 22;

    const armBufR = new PartBuf(10, 10);
    armBufR.litCap(5, 2, 5, 7, 2.3, 1.9, dir === "left" ? slateRamp : porcelainRamp);
    const foreBufR = new PartBuf(10, 10);
    foreBufR.litCap(5, 2, 5, 7, 2.0, 2.1, dir === "left" ? slateRamp : porcelainRamp);
    const handBufR = new PartBuf(8, 8);
    handBufR.litEll(4, 4, 2.2, 2.0, porcelainRamp);

    rig.addBone(bone("arm_r", "torso", rAx, -11, 5, 2, zArmR, armBufR));
    rig.addBone(bone("forearm_r", "arm_r", 0, 5, 5, 2, zArmR + 1, foreBufR));
    rig.addBone(bone("weapon", "forearm_r", 0, 5, 7, 20, zArmR + 2, buildJudgementSword()));
    rig.addBone(bone("hand_r", "forearm_r", 0, 5, 4, 4, zArmR + 3, handBufR));

    const lAx = isSide ? (dir === "left" ? -2 : 2) : -rSide * 9;
    const zArmL = dir === "right" ? 4 : dir === "left" ? 23 : isBack ? 18 : 22;
    const armBufL = new PartBuf(10, 10);
    armBufL.litCap(5, 2, 5, 7, 2.3, 1.9, dir === "right" ? porcelainRamp : slateRamp);
    const foreBufL = new PartBuf(10, 12);
    foreBufL.litCap(5, 2, 5, 7, 2.0, 2.0, dir === "right" ? porcelainRamp : slateRamp);
    drawCoreOrb(foreBufL, 5, 9, 1.6, glitchMag, glitchCyan, specCol);

    rig.addBone(bone("arm_l", "torso", lAx, -11, 5, 2, zArmL, armBufL));
    rig.addBone(bone("forearm_l", "arm_l", 0, 5, 5, 2, zArmL + 1, foreBufL));

    return {
      rig,
      rootX: 32,
      rootY: 37,
      litOutline,
      shadeOutline,
      rimHighlight,
      rimStrength: 0.34,
      keepFloating: true,
    };
  };

  const poseFn = (dir: RigFacingDir, pose: BossPoseKind): RigPose => {
    const f = dir === "left" ? -1 : 1;
    const isSide = dir === "right" || dir === "left";
    const isBack = dir === "back";

    const wingBeat = (pUp: number, pMid: number, pLow: number) =>
      isSide
        ? {
            wing_up_l: { angle: f * pUp * 0.85 },
            wing_up_r: { angle: f * pUp },
            wing_mid_l: { angle: f * pMid * 0.85 },
            wing_mid_r: { angle: f * pMid },
            wing_low_l: { angle: f * pLow * 0.85 },
            wing_low_r: { angle: f * pLow },
          }
        : {
            wing_up_l: { angle: pUp },
            wing_up_r: { angle: -pUp },
            wing_mid_l: { angle: pMid },
            wing_mid_r: { angle: -pMid },
            wing_low_l: { angle: pLow },
            wing_low_r: { angle: -pLow },
          };

    if (pose === "idle") {
      // Judgement Greatsword prominently poised outward/forward in clean silhouette!
      const torsoA = isSide ? f * 0.04 : 0;
      const rArm = dir === "front" ? 0.72 : dir === "back" ? -0.72 : -0.42 * f;
      const rFore = dir === "front" ? -0.52 : dir === "back" ? 0.52 : -0.35 * f;
      const wTarget = dir === "front" ? -0.46 : dir === "back" ? 0.46 : f * 0.85;
      return {
        root: { dy: 0 },
        torso: { angle: torsoA },
        core: { scaleX: 1.05, scaleY: 1.05 },
        halo: { dy: -1, angle: 0.04 },
        ...wingBeat(0.14, 0.04, -0.05),
        arm_r: { angle: rArm },
        forearm_r: { angle: rFore },
        weapon: { angle: aimWorld([torsoA, rArm, rFore], wTarget) },
        arm_l: { angle: dir === "front" ? -0.26 : dir === "back" ? 0.26 : -0.28 * f },
        forearm_l: { angle: dir === "front" ? 0.4 : -0.34 * f },
      };
    }

    if (pose === "walk1" || pose === "walk2") {
      const up = pose === "walk1";
      const torsoA = isSide ? f * 0.1 : 0;
      const rArm = dir === "front" ? 0.72 : dir === "back" ? -0.72 : -0.35 * f;
      const rFore = dir === "front" ? -0.5 : dir === "back" ? 0.5 : -0.32 * f;
      const wTarget = dir === "front" ? -0.44 : dir === "back" ? 0.44 : f * 0.92;
      return {
        root: { dy: up ? -2 : 1 },
        torso: { angle: torsoA },
        halo: { dy: up ? -1 : 1, angle: up ? 0.12 : -0.12 },
        ...(up ? wingBeat(0.32, 0.14, -0.06) : wingBeat(-0.2, 0.05, 0.22)),
        arm_r: { angle: rArm },
        forearm_r: { angle: rFore },
        weapon: { angle: aimWorld([torsoA, rArm, rFore], wTarget) },
        arm_l: { angle: dir === "front" ? -0.28 : dir === "back" ? 0.28 : -0.3 * f },
        forearm_l: { angle: isSide ? -0.35 * f : 0.32 },
      };
    }

    if (pose === "windup") {
      // Greatsword sweeps diagonally back-skyward WITHOUT clipping top!
      const torsoA = isSide ? -f * 0.14 : isBack ? 0.1 : -0.1;
      const rArm = dir === "right" ? 1.55 : dir === "left" ? -1.55 : isBack ? -1.55 : 1.55;
      const rFore = dir === "right" ? 0.42 : dir === "left" ? -0.42 : isBack ? -0.42 : 0.42;
      const wTarget = dir === "right" ? -0.82 : dir === "left" ? 0.82 : isBack ? 0.72 : -0.72;
      return {
        root: { dy: -1, dx: isSide ? -f : 0 },
        torso: { angle: torsoA },
        core: { scaleX: 1.28, scaleY: 1.28 },
        halo: { dy: -1, angle: -0.2 },
        ...wingBeat(0.4, 0.26, 0.1),
        arm_r: { angle: rArm },
        forearm_r: { angle: rFore },
        weapon: { angle: aimWorld([torsoA, rArm, rFore], wTarget) },
        arm_l: { angle: isSide ? -0.65 * f : -0.45 },
        forearm_l: { angle: isSide ? -0.35 * f : 0.45 },
      };
    }

    if (pose === "atk") {
      // Colossal Judgement cleave sweeping downward-forward!
      const torsoA = isSide ? f * 0.2 : isBack ? -0.12 : 0.14;
      const rArm = dir === "right" ? -1.08 : dir === "left" ? 1.08 : isBack ? 0.86 : -0.86;
      const rFore = dir === "right" ? -0.3 : dir === "left" ? 0.3 : isBack ? 0.3 : -0.3;
      const wTarget = dir === "right" ? 2.15 : dir === "left" ? -2.15 : isBack ? -2.05 : 2.1;
      return {
        root: { dy: 1, dx: isSide ? f * 2 : 0 },
        torso: { angle: torsoA },
        core: { scaleX: 1.34, scaleY: 1.34 },
        halo: { dy: 0, angle: 0.24 },
        ...wingBeat(-0.32, -0.16, 0.14),
        arm_r: { angle: rArm },
        forearm_r: { angle: rFore },
        weapon: { angle: aimWorld([torsoA, rArm, rFore], wTarget) },
        arm_l: { angle: dir === "right" ? -0.88 : dir === "left" ? 0.88 : 0.55 },
        forearm_l: { angle: isSide ? -0.3 * f : 0.35 },
      };
    }

    // recover
    const torsoA = isSide ? f * 0.1 : 0.08;
    const rArm = dir === "right" ? -0.74 : dir === "left" ? 0.74 : isBack ? 0.54 : -0.54;
    const rFore = dir === "right" ? -0.24 : dir === "left" ? 0.24 : -0.18;
    const wTarget = dir === "right" ? 2.52 : dir === "left" ? -2.52 : isBack ? -2.42 : 2.42;
    return {
      root: { dy: 1, dx: isSide ? f : 0 },
      torso: { angle: torsoA },
      halo: { dy: -1, angle: 0.08 },
      ...wingBeat(0.12, -0.05, -0.18),
      arm_r: { angle: rArm },
      forearm_r: { angle: rFore },
      weapon: { angle: aimWorld([torsoA, rArm, rFore], wTarget) },
      arm_l: { angle: isSide ? -0.4 * f : -0.25 },
      forearm_l: { angle: isSide ? -0.25 * f : 0.25 },
    };
  };

  return makeCachedBossSpec("boss_the_eraser", w, h, true, buildDir, poseFn);
}

// =========================================================================
// EXPORTED REGISTRY — ALL 8 BOSSES
// =========================================================================

export const BOSS_RIG_SPECS: Record<string, RiggedBossSpec> = {
  boss_xing_warden: buildWardenSpec("boss_xing_warden", "xing"),
  boss_beach_warden: buildWardenSpec("boss_beach_warden", "beach"),
  boss_blight_root: buildWyrmSpec("boss_blight_root", "prism"),
  boss_marsh_blight: buildWyrmSpec("boss_marsh_blight", "marsh"),
  boss_gilded_null: buildQiongqiSpec("boss_gilded_null", "gilded"),
  boss_volcano_null: buildQiongqiSpec("boss_volcano_null", "volcano"),
  boss_ice_cave_null: buildQiongqiSpec("boss_ice_cave_null", "ice"),
  boss_the_eraser: buildTheEraserSpec(),
};
