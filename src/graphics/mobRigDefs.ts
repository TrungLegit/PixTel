import {
  hueRamp,
  hueRampFromHex,
  lerp,
  PixelBuf,
  rgba,
} from "./pixelCraft";
import {
  facingSign,
  outlinePairFromRamp,
  PartBuf,
  SkeletonRig,
  type BoneDef,
  type RigFacingDir,
  type RigPose,
} from "./skeletalRig";

export type { RigFacingDir } from "./skeletalRig";

export type RigPoseKind =
  | "idle"
  | "walk1"
  | "walk2"
  | "windup"
  | "atk"
  | "recover"
  | "slam"
  | "roll";

export interface RiggedEnemySpec {
  id: string;
  w: number;
  h: number;
  floating: boolean;
  renderPose(dir: RigFacingDir, pose: RigPoseKind): PixelBuf;
}

// =========================================================================
// SHARED PALETTE, GEOMETRY & JOINT HELPERS
// =========================================================================

const U_WHITE = rgba(255, 255, 255, 255);
const U_VOID_INK = rgba(12, 10, 22, 255);

function makeRamp(baseHex: string, span = 0.27, shift = 28, satBoost = 0.08): Uint32Array {
  return hueRampFromHex(baseHex, 5, { span, shift, satBoost });
}

function rampStep(r: Uint32Array, idx: number): number {
  return r[Math.max(0, Math.min(r.length - 1, idx))];
}

function makeBone(
  id: string,
  parent: string | null,
  w: number,
  h: number,
  originX: number,
  originY: number,
  attachX: number,
  attachY: number,
  z: number,
  paint: (b: PartBuf) => void
): BoneDef {
  const buf = new PartBuf(w, h);
  paint(buf);
  return { id, parent, attachX, attachY, originX, originY, z, buf };
}

/** Bresenham pixel line helper on PartBuf with optional emissive flag. */
function drawLine(
  b: PartBuf,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: number,
  emissive = false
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
  while (true) {
    b.pset(ix0, iy0, col, emissive);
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

/**
 * Converts desired world-space angles along a parent->child chain into local BoneTransformPose angles.
 */
function worldChainAngles(
  parentWorldAngle: number,
  targets: readonly { id: string; worldAngle: number; dx?: number; dy?: number }[]
): RigPose {
  const out: RigPose = {};
  let prev = parentWorldAngle;
  for (const t of targets) {
    out[t.id] = {
      angle: t.worldAngle - prev,
      dx: t.dx,
      dy: t.dy,
    };
    prev = t.worldAngle;
  }
  return out;
}

/** Draws a fierce glowing 16-bit dark-fantasy eye slit (recessed dark socket + emissive iris + hot core). */
function drawEyeSlit(
  b: PartBuf,
  cx: number,
  cy: number,
  dirBias: number,
  glowCol: number,
  coreCol: number = U_WHITE,
  wide = 2
): void {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  b.pset(ix - 1, iy, U_VOID_INK);
  b.pset(ix + wide, iy, U_VOID_INK);
  for (let i = 0; i < wide; i++) {
    b.psetEmit(ix + i, iy, glowCol);
  }
  const hotX = dirBias < 0 ? ix : dirBias > 0 ? ix + wide - 1 : ix + ((wide - 1) >> 1);
  b.psetEmit(hotX, iy, coreCol);
}

/** Draws a pair of menacing glowing eyes with dark brow shadow; skips on "back". */
function drawFierceEyes(
  b: PartBuf,
  dir: RigFacingDir,
  cx: number,
  cy: number,
  spread: number,
  glowCol: number,
  coreCol: number = U_WHITE
): void {
  if (dir === "back") return;
  if (dir === "front") {
    drawLine(b, cx - spread - 1, cy - 1, cx - 1, cy, U_VOID_INK);
    drawLine(b, cx + spread + 1, cy - 1, cx + 1, cy, U_VOID_INK);
    drawEyeSlit(b, cx - spread, cy, 0, glowCol, coreCol, 2);
    drawEyeSlit(b, cx + spread - 1, cy, 0, glowCol, coreCol, 2);
    return;
  }
  const f = facingSign(dir);
  const leadX = cx + f * Math.max(1.5, spread * 0.75);
  const farX = cx - f * 0.5;
  drawLine(b, farX - f * 1, cy - 1, leadX + f * 2, cy - 1, U_VOID_INK);
  drawEyeSlit(b, leadX, cy, f, glowCol, coreCol, 2);
  if (spread >= 2.5) {
    b.psetEmit(Math.round(farX), Math.round(cy), glowCol);
  }
}

/** Draws a sharp faceted crystal spire onto a PartBuf with crisp edge highlight. */
function drawCrystalShard(
  b: PartBuf,
  bx: number,
  by: number,
  tx: number,
  ty: number,
  hw: number,
  ramp: Uint32Array,
  specCol: number,
  emissiveTip = false
): void {
  const vx = tx - bx;
  const vy = ty - by;
  const len = Math.sqrt(vx * vx + vy * vy) || 1;
  const px = (-vy / len) * hw;
  const py = (vx / len) * hw;
  const mx = lerp(bx, tx, 0.42);
  const my = lerp(by, ty, 0.42);

  // Left lit facet & right deep facet
  b.litPoly(
    [
      [bx, by],
      [mx + px, my + py],
      [tx, ty],
      [mx, my],
    ],
    ramp,
    { bias: 0.22 }
  );
  b.litPoly(
    [
      [bx, by],
      [mx, my],
      [tx, ty],
      [mx - px, my - py],
    ],
    ramp,
    { bias: -0.18 }
  );
  // Specular ridge + crisp tip
  const rx = lerp(bx, tx, 0.65) + px * 0.25;
  const ry = lerp(by, ty, 0.65) + py * 0.25;
  b.pset(rx, ry, specCol, emissiveTip);
  b.pset(tx, ty, specCol, emissiveTip);
}

/** Draws a jagged curved horn or spike with lit upper surface. */
function drawCurvedHorn(
  b: PartBuf,
  bx: number,
  by: number,
  mx: number,
  my: number,
  tx: number,
  ty: number,
  baseR: number,
  ramp: Uint32Array,
  tipCol?: number
): void {
  b.litCap(bx, by, mx, my, baseR, Math.max(0.8, baseR * 0.65), ramp);
  b.litCap(mx, my, tx, ty, Math.max(0.8, baseR * 0.65), 0.55, ramp);
  if (tipCol !== undefined) b.pset(tx, ty, tipCol);
}

/** Draws a jagged tattered dark-fantasy cloak/cape extending downward from (cx, topY). */
function drawTatteredCloak(
  b: PartBuf,
  cx: number,
  topY: number,
  topHw: number,
  botHw: number,
  len: number,
  ramp: Uint32Array,
  trimCol?: number,
  shiftDir = 0
): void {
  const s = shiftDir * 1.5;
  const pts: [number, number][] = [
    [cx - topHw, topY],
    [cx + topHw, topY],
    [cx + botHw + s, topY + len - 2],
    [cx + botHw * 0.6 + s, topY + len - 4],
    [cx + botHw * 0.2 + s, topY + len],
    [cx - botHw * 0.15 + s, topY + len - 3],
    [cx - botHw * 0.55 + s, topY + len],
    [cx - botHw + s, topY + len - 3],
  ];
  b.litPoly(pts, ramp, { strip: 0.16, bias: -0.04 });
  b.materialGrain("cloth", ramp, 73, 0.2);
  // Vertical fabric fold shadows
  drawLine(b, cx - topHw * 0.4, topY + 2, cx - botHw * 0.45 + s, topY + len - 3, ramp[0]);
  drawLine(b, cx + topHw * 0.4, topY + 2, cx + botHw * 0.4 + s, topY + len - 4, ramp[1]);
  if (trimCol !== undefined) {
    drawLine(b, cx - topHw + 1, topY + 1, cx + topHw - 1, topY + 1, trimCol);
  }
}

/** Draws an articulated armored limb segment with rounded joint socket overlap behind pivot. */
function drawLimbCap(
  b: PartBuf,
  ox: number,
  oy: number,
  ex: number,
  ey: number,
  rJoint: number,
  rTip: number,
  ramp: Uint32Array,
  cuffCol?: number
): void {
  // Extend 1.5px behind pivot for seamless joint socket overlap
  const vx = ex - ox;
  const vy = ey - oy;
  const len = Math.sqrt(vx * vx + vy * vy) || 1;
  const sx = ox - (vx / len) * 1.5;
  const sy = oy - (vy / len) * 1.5;
  b.litCap(sx, sy, ex, ey, rJoint, rTip, ramp, 0.16);
  if (cuffCol !== undefined) {
    b.ell(ex, ey, Math.max(0.8, rTip), Math.max(0.8, rTip), cuffCol);
  }
}

/** Draws a beveled dark-fantasy shield with rim and central rune/boss. */
function drawBeveledShield(
  b: PartBuf,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  bodyRamp: Uint32Array,
  rimCol: number,
  bossCol: number,
  emissiveBoss = true
): void {
  b.litPoly(
    [
      [cx - hw, cy - hh + 1],
      [cx, cy - hh],
      [cx + hw, cy - hh + 1],
      [cx + hw, cy + hh * 0.35],
      [cx, cy + hh],
      [cx - hw, cy + hh * 0.35],
    ],
    bodyRamp,
    { strip: 0.14 }
  );
  b.materialGrain("metal", bodyRamp, 91, 0.22);
  // Specular rim edges
  drawLine(b, cx - hw, cy - hh + 1, cx, cy - hh, rimCol);
  drawLine(b, cx, cy - hh, cx + hw, cy - hh + 1, bodyRamp[3]);
  drawLine(b, cx - hw, cy - hh + 1, cx - hw, cy + hh * 0.35, rimCol);
  drawLine(b, cx - hw, cy + hh * 0.35, cx, cy + hh, bodyRamp[1]);
  // Central boss / crest
  b.ell(cx, cy - 1, Math.max(1.2, hw * 0.38), Math.max(1.4, hh * 0.25), bossCol, emissiveBoss);
  b.pset(cx, cy - 1, U_WHITE, emissiveBoss);
}

/** Shared directional z-ordering helper for humanoids / armored elites. */
function dirLayerOrder(dir: RigFacingDir): {
  capeZ: number;
  farArmZ: number;
  nearArmZ: number;
  legBackZ: number;
  legFrontZ: number;
  torsoZ: number;
  headZ: number;
  weaponZ: number;
  shieldZ: number;
} {
  if (dir === "back") {
    return {
      capeZ: 5,
      farArmZ: 2,
      nearArmZ: 7,
      legBackZ: 2,
      legFrontZ: 3,
      torsoZ: 4,
      headZ: 6,
      weaponZ: 8,
      shieldZ: 7,
    };
  }
  if (dir === "left" || dir === "right") {
    return {
      capeZ: 1,
      farArmZ: 2,
      nearArmZ: 7,
      legBackZ: 2,
      legFrontZ: 3,
      torsoZ: 4,
      headZ: 6,
      weaponZ: 8,
      shieldZ: 3,
    };
  }
  // front
  return {
    capeZ: 1,
    farArmZ: 5,
    nearArmZ: 6,
    legBackZ: 2,
    legFrontZ: 2,
    torsoZ: 4,
    headZ: 6,
    weaponZ: 8,
    shieldZ: 7,
  };
}

/** Builds standard 4-directional rigged poses for bipedal armed warriors/elites. */
function solveBipedCombatPose(
  dir: RigFacingDir,
  pose: RigPoseKind,
  opts: {
    weaponUpRest?: number; // front resting blade angle
    sideWeaponRest?: number; // side forward-ready angle
    stride?: number;
  } = {}
): RigPose {
  const f = facingSign(dir);
  const stride = opts.stride ?? 0.34;
  const frontRest = opts.weaponUpRest ?? 0.35;
  const sideRest = opts.sideWeaponRest ?? 0.55;

  if (pose === "idle") {
    return {
      root: { dy: 0 },
      torso: { angle: dir === "front" || dir === "back" ? 0 : f * 0.05 },
      head: { angle: dir === "front" || dir === "back" ? 0 : -f * 0.04 },
      cape: { angle: f * 0.08 },
      ...(dir === "front"
        ? worldChainAngles(0, [
            { id: "arm_r", worldAngle: -0.2 },
            { id: "forearm_r", worldAngle: 0.15 },
            { id: "weapon", worldAngle: frontRest },
          ])
        : dir === "back"
          ? worldChainAngles(0, [
              { id: "arm_r", worldAngle: -0.25 },
              { id: "forearm_r", worldAngle: 0.15 },
              { id: "weapon", worldAngle: 0.42 },
            ])
          : worldChainAngles(f * 0.05, [
              { id: "arm_r", worldAngle: -0.28 * f },
              { id: "forearm_r", worldAngle: 0.25 * f },
              { id: "weapon", worldAngle: sideRest * f },
            ])),
      arm_l: { angle: dir === "front" ? 0.14 : -0.15 * f },
      forearm_l: { angle: dir === "front" ? -0.15 : -0.18 * f },
    };
  }

  if (pose === "walk1" || pose === "walk2") {
    const s: -1 | 1 = pose === "walk1" ? 1 : -1;
    const isSide = dir === "left" || dir === "right";
    const armSw = isSide ? s * 0.32 : s * 0.24;
    const legA = isSide ? -s * stride * f : s * 0.24;
    const legB = isSide ? s * stride * f : -s * 0.24;
    const torsoA = isSide ? f * 0.1 : s * 0.04;
    return {
      root: { dy: s > 0 ? -1 : 0 },
      torso: { angle: torsoA },
      head: { angle: isSide ? -f * 0.06 : -s * 0.04 },
      leg_l: { angle: legA },
      shin_l: { angle: isSide && s > 0 ? 0.22 * f : 0 },
      leg_r: { angle: legB },
      shin_r: { angle: isSide && s < 0 ? 0.22 * f : 0 },
      arm_l: { angle: -armSw + (isSide ? -0.18 * f : 0.14) },
      forearm_l: { angle: isSide ? -0.22 * f : -0.18 },
      cape: { angle: (isSide ? f * 0.24 : 0) + s * 0.12 },
      ...(isSide
        ? worldChainAngles(torsoA, [
            { id: "arm_r", worldAngle: (-0.25 + armSw * 0.7) * f },
            { id: "forearm_r", worldAngle: 0.2 * f },
            { id: "weapon", worldAngle: (sideRest + s * 0.16) * f },
          ])
        : worldChainAngles(torsoA, [
            { id: "arm_r", worldAngle: -0.2 + s * 0.22 },
            { id: "forearm_r", worldAngle: 0.12 },
            { id: "weapon", worldAngle: frontRest + s * 0.14 },
          ])),
    };
  }

  if (pose === "windup") {
    if (dir === "front") {
      return {
        root: { dx: 1, dy: -1 },
        torso: { angle: -0.14 },
        head: { angle: 0.08 },
        leg_l: { angle: 0.2 },
        leg_r: { angle: -0.2 },
        arm_l: { angle: 0.35 },
        forearm_l: { angle: -0.35 },
        cape: { angle: -0.18 },
        ...worldChainAngles(-0.14, [
          { id: "arm_r", worldAngle: -0.95 },
          { id: "forearm_r", worldAngle: -0.65 },
          { id: "weapon", worldAngle: 1.05 },
        ]),
      };
    }
    if (dir === "back") {
      return {
        root: { dy: -1 },
        torso: { angle: -0.12 },
        head: { angle: 0.06 },
        leg_l: { angle: 0.18 },
        leg_r: { angle: -0.18 },
        arm_l: { angle: 0.3 },
        cape: { angle: -0.14 },
        ...worldChainAngles(-0.12, [
          { id: "arm_r", worldAngle: -0.95 },
          { id: "forearm_r", worldAngle: -0.55 },
          { id: "weapon", worldAngle: 1.0 },
        ]),
      };
    }
    return {
      root: { dx: -2 * f, dy: -1 },
      torso: { angle: -0.22 * f },
      head: { angle: 0.14 * f },
      leg_l: { angle: 0.28 * f },
      leg_r: { angle: -0.22 * f },
      arm_l: { angle: -0.4 * f },
      forearm_l: { angle: -0.3 * f },
      cape: { angle: -0.18 * f },
      ...worldChainAngles(-0.22 * f, [
        { id: "arm_r", worldAngle: 0.92 * f },
        { id: "forearm_r", worldAngle: 0.35 * f },
        { id: "weapon", worldAngle: -0.88 * f },
      ]),
    };
  }

  if (pose === "atk" || pose === "slam") {
    if (dir === "front") {
      return {
        root: { dx: -2, dy: 1 },
        torso: { angle: 0.22 },
        head: { angle: -0.1 },
        leg_l: { angle: 0.24 },
        leg_r: { angle: -0.28 },
        arm_l: { angle: 0.45 },
        forearm_l: { angle: 0.2 },
        cape: { angle: 0.25 },
        ...worldChainAngles(0.22, [
          { id: "arm_r", worldAngle: 0.95 },
          { id: "forearm_r", worldAngle: 1.25 },
          { id: "weapon", worldAngle: -1.35 },
        ]),
      };
    }
    if (dir === "back") {
      return {
        root: { dy: 1 },
        torso: { angle: 0.18 },
        head: { angle: -0.08 },
        leg_l: { angle: -0.2 },
        leg_r: { angle: 0.22 },
        arm_l: { angle: 0.35 },
        cape: { angle: 0.22 },
        ...worldChainAngles(0.18, [
          { id: "arm_r", worldAngle: 0.75 },
          { id: "forearm_r", worldAngle: 0.9 },
          { id: "weapon", worldAngle: -1.1 },
        ]),
      };
    }
    return {
      root: { dx: 2 * f, dy: 1 },
      torso: { angle: 0.26 * f },
      head: { angle: -0.14 * f },
      leg_l: { angle: -0.34 * f },
      shin_l: { angle: 0.15 * f },
      leg_r: { angle: 0.3 * f },
      arm_l: { angle: 0.38 * f },
      forearm_l: { angle: -0.2 * f },
      cape: { angle: 0.34 * f },
      ...worldChainAngles(0.26 * f, [
        { id: "arm_r", worldAngle: -1.08 * f },
        { id: "forearm_r", worldAngle: -0.55 * f },
        { id: "weapon", worldAngle: 1.48 * f },
      ]),
    };
  }

  // recover
  if (dir === "front" || dir === "back") {
    return {
      root: { dy: 1 },
      torso: { angle: 0.08 },
      head: { angle: -0.04 },
      leg_l: { angle: 0.12 },
      leg_r: { angle: -0.12 },
      arm_l: { angle: 0.22 },
      cape: { angle: 0.12 },
      ...worldChainAngles(0.08, [
        { id: "arm_r", worldAngle: 0.45 },
        { id: "forearm_r", worldAngle: 0.6 },
        { id: "weapon", worldAngle: dir === "front" ? -0.65 : -0.4 },
      ]),
    };
  }
  return {
    root: { dx: 1 * f, dy: 1 },
    torso: { angle: 0.12 * f },
    head: { angle: -0.06 * f },
    leg_l: { angle: -0.18 * f },
    leg_r: { angle: 0.18 * f },
    arm_l: { angle: 0.15 * f },
    cape: { angle: 0.18 * f },
    ...worldChainAngles(0.12 * f, [
      { id: "arm_r", worldAngle: -0.52 * f },
      { id: "forearm_r", worldAngle: -0.15 * f },
      { id: "weapon", worldAngle: 1.92 * f },
    ]),
  };
}

/** Creates a memoized RiggedEnemySpec caching directional SkeletonRigs and pose PixelBufs. */
function createMobSpec(
  id: string,
  w: number,
  h: number,
  floating: boolean,
  buildRig: (dir: RigFacingDir) => {
    rig: SkeletonRig;
    rootX: number;
    rootY: number;
    litOutline: number;
    shadeOutline: number;
    rimHighlight: number;
    rimStrength?: number;
    keepFloating?: boolean;
  },
  solvePose: (dir: RigFacingDir, pose: RigPoseKind) => RigPose
): RiggedEnemySpec {
  const dirCache = new Map<RigFacingDir, ReturnType<typeof buildRig>>();
  const frameCache = new Map<string, PixelBuf>();
  return {
    id,
    w,
    h,
    floating,
    renderPose(dir: RigFacingDir, pose: RigPoseKind): PixelBuf {
      const key = `${dir}:${pose}`;
      const hit = frameCache.get(key);
      if (hit) return hit.clone();
      let built = dirCache.get(dir);
      if (!built) {
        built = buildRig(dir);
        dirCache.set(dir, built);
      }
      const p = solvePose(dir, pose);
      const rendered = built.rig.render(w, h, built.rootX, built.rootY, p, {
        litOutline: built.litOutline,
        shadeOutline: built.shadeOutline,
        rimHighlight: built.rimHighlight,
        rimStrength: built.rimStrength ?? 0.32,
        keepFloating: built.keepFloating ?? floating,
      });
      frameCache.set(key, rendered);
      return rendered.clone();
    },
  };
}

// =========================================================================
// BIOME 1: MEADOW (5 SPECIES)
// =========================================================================

// 1. NULL SLIME (Slime Rêu — 30x28, grounded)
function makeNullSlime(): RiggedEnemySpec {
  const w = 30;
  const h = 28;
  const slimeRamp = hueRamp(5, { hue: 142, sat: 0.68, satDrop: 0.18, lightMin: 0.16, lightMax: 0.78, shift: 34 });
  const crustRamp = makeRamp("#7c8782", 0.24, 14, 0.02);
  const { lit, shade } = outlinePairFromRamp(slimeRamp);
  const rim = rampStep(slimeRamp, 4);
  const coreGlow = rgba(255, 48, 108, 255);
  const coreHot = rgba(255, 195, 225, 255);
  const eyeAmber = rgba(255, 232, 92, 255);

  return createMobSpec(
    "null_slime",
    w,
    h,
    false,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isBack = dir === "back";

      rig.addBone(
        makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {})
      );

      // Base puddle anchored flush at y = h - 2 (rootY = 26)
      rig.addBone(
        makeBone("skirt", "root", 24, 9, 12, 8, 0, 0, 2, (b) => {
          b.litEll(12, 5.5, 10.5, 3.2, slimeRamp, { strip: 0.18 });
          b.litPoly(
            [
              [1, 6],
              [4, 4],
              [20, 4],
              [23, 6],
              [20, 8],
              [14, 7.5],
              [10, 8],
              [3, 8],
            ],
            slimeRamp,
            { bias: -0.1 }
          );
        })
      );

      // Main jagged mossy ooze body
      rig.addBone(
        makeBone("body", "root", 22, 18, 11, 16, f * 1, -2, 3, (b) => {
          const sx = 11 + f * 1.5;
          b.litEll(11, 10.5, 8.5, 6.8, slimeRamp, { bias: 0.1 });
          // Overhanging jagged ash-moss brow & dorsal spikes
          b.litPoly(
            [
              [3, 9],
              [5, 3],
              [9, 5],
              [11 + f * 2, 1],
              [14, 5],
              [18, 3],
              [19, 10],
              [15, 12],
              [7, 12],
            ],
            crustRamp,
            { strip: 0.18, bias: 0.08 }
          );
          b.materialGrain("bark", crustRamp, 101, 0.2);
          // Dripping moss edge
          b.litCap(sx - 5, 10, sx - 6, 15, 1.3, 0.7, slimeRamp);
          b.litCap(sx + 5, 10, sx + 6, 15, 1.3, 0.7, slimeRamp);
          if (!isBack) {
            drawFierceEyes(b, dir, sx, 11, 3.2, coreGlow, eyeAmber);
          } else {
            b.litPoly(
              [
                [7, 7],
                [11, 3],
                [15, 7],
                [13, 13],
                [9, 13],
              ],
              crustRamp,
              { bias: -0.08 }
            );
          }
        })
      );

      // Pulsing fractured Glitch Core suspended inside the translucent slime
      rig.addBone(
        makeBone("core", "body", 9, 9, 4, 4, f * 1.5, -6, 4, (b) => {
          b.ell(4, 4, 2.4, 2.4, coreGlow, true);
          b.litPoly(
            [
              [4, 1],
              [7, 4],
              [4, 7],
              [1, 4],
            ],
            crustRamp,
            { emissive: false }
          );
          b.psetEmit(4, 4, coreHot);
          b.psetEmit(3, 3, U_WHITE);
        })
      );

      // Whip-like moss tentacles on flanks
      for (const side of [-1, 1] as const) {
        const id = side < 0 ? "tendril_l" : "tendril_r";
        const z = dir === "front" ? 5 : dir === "back" ? 1 : side === f ? 6 : 1;
        rig.addBone(
          makeBone(id, "body", 10, 12, 5, 10, side * 7 + f, -4, z, (b) => {
            drawCurvedHorn(b, 5, 10, 5 + side * 2, 5, 5 + side * 3, 1, 1.8, slimeRamp, rampStep(slimeRamp, 4));
          })
        );
      }

      return {
        rig,
        rootX: 15,
        rootY: h - 2,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      if (pose === "slam") {
        return {
          root: { dy: 0 },
          skirt: { scaleX: 1.2, scaleY: 0.72 },
          body: { scaleX: 1.32, scaleY: 0.56, dy: 2 },
          core: { scaleX: 1.3, scaleY: 0.7, dy: 2 },
          tendril_l: { angle: 1.15, dy: 2 },
          tendril_r: { angle: -1.15, dy: 2 },
        };
      }
      if (pose === "walk1") {
        return {
          root: { dy: -2 },
          skirt: { scaleX: 0.88, scaleY: 1.1 },
          body: { scaleX: 0.88, scaleY: 1.15, angle: f * 0.1 },
          core: { dy: -1 },
          tendril_l: { angle: 0.35 },
          tendril_r: { angle: -0.35 },
        };
      }
      if (pose === "walk2") {
        return {
          root: { dy: 0 },
          skirt: { scaleX: 1.12, scaleY: 0.88 },
          body: { scaleX: 1.14, scaleY: 0.86, dy: 1 },
          core: { dy: 1 },
          tendril_l: { angle: 0.65 },
          tendril_r: { angle: -0.65 },
        };
      }
      if (pose === "windup") {
        return {
          root: { dx: -f * 2, dy: 0 },
          skirt: { scaleX: 1.18, scaleY: 0.82 },
          body: { scaleX: 1.24, scaleY: 0.72, angle: -f * 0.14, dy: 1 },
          core: { dy: 1, scaleX: 1.15, scaleY: 1.15 },
          tendril_l: { angle: -0.45 },
          tendril_r: { angle: 0.45 },
        };
      }
      if (pose === "atk") {
        return {
          root: { dx: f * 3, dy: -2 },
          skirt: { scaleX: 0.86, scaleY: 1.12 },
          body: { scaleX: 0.86, scaleY: 1.18, angle: f * 0.24 },
          core: { dx: f * 2, dy: -2, scaleX: 1.25, scaleY: 1.25 },
          tendril_l: { angle: f ? -0.95 * f : -0.95 },
          tendril_r: { angle: f ? -0.85 * f : 0.95 },
        };
      }
      if (pose === "recover") {
        return {
          root: { dx: f * 1, dy: 0 },
          body: { scaleX: 1.12, scaleY: 0.88, angle: f * 0.08 },
          tendril_l: { angle: 0.48 },
          tendril_r: { angle: -0.48 },
        };
      }
      return {
        root: { dy: 0 },
        body: { scaleX: 1.03, scaleY: 0.97 },
        tendril_l: { angle: 0.18 },
        tendril_r: { angle: -0.18 },
      };
    }
  );
}

// 2. ASH HOPPER (Bọ Diệp Lục — 34x30, grounded + roll sawblade)
function makeAshHopper(): RiggedEnemySpec {
  const w = 34;
  const h = 30;
  const carapaceRamp = hueRamp(5, { hue: 126, sat: 0.48, satDrop: 0.18, lightMin: 0.14, lightMax: 0.78, shift: 30 });
  const ashRamp = makeRamp("#858d99", 0.24, 12, 0.02);
  const { lit, shade } = outlinePairFromRamp(carapaceRamp);
  const rim = rampStep(carapaceRamp, 4);
  const eyeGold = rgba(255, 224, 56, 255);

  return createMobSpec(
    "ash_hopper",
    w,
    h,
    false,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Spiked Abdomen / Elytra Carapace
      rig.addBone(
        makeBone("abdomen", "root", 18, 14, 9, 7, -f * 4, -2, isBack ? 6 : 2, (b) => {
          b.litEll(9, 7, 7, 4.5, carapaceRamp);
          b.litPoly(
            [
              [4, 5],
              [9 - f * 2, 1],
              [14, 5],
              [12, 10],
              [6, 10],
            ],
            ashRamp
          );
          b.materialGrain("chitin", carapaceRamp, 102, 0.24);
          drawLine(b, 4, 7, 14, 7, rampStep(carapaceRamp, 0));
        })
      );

      // Thorax
      rig.addBone(
        makeBone("thorax", "root", 16, 12, 8, 6, f * 1, -2, 4, (b) => {
          b.litEll(8, 6, 6.2, 4.4, carapaceRamp, { bias: 0.08 });
          b.litPoly(
            [
              [4, 3],
              [8, 1],
              [12, 3],
              [11, 7],
              [5, 7],
            ],
            ashRamp
          );
        })
      );

      // Head with horned brow, glowing yellow compound eyes, jagged mandibles
      rig.addBone(
        makeBone("head", "thorax", 14, 12, 7, 6, f * 5, -2, isBack ? 3 : 6, (b) => {
          b.litEll(7, 6, 4.4, 3.8, carapaceRamp);
          drawCurvedHorn(b, 5, 3, 3 - f, 1, 2 - f * 2, 0, 1.3, ashRamp, rim);
          drawCurvedHorn(b, 9, 3, 11 - f, 1, 12 - f * 2, 0, 1.3, ashRamp, rim);
          if (!isBack) {
            drawFierceEyes(b, dir, 7 + f * 1.2, 5.5, 2.4, eyeGold, U_WHITE);
            // Jagged mandibles
            b.litPoly(
              [
                [5 + f * 2, 8],
                [6 + f * 3, 11],
                [7 + f * 2, 9],
              ],
              ashRamp
            );
            b.litPoly(
              [
                [9 + f * 1, 8],
                [8 + f * 2, 11],
                [7 + f * 1, 9],
              ],
              ashRamp
            );
          }
        })
      );

      // Spiked Locust Hind Legs (angled back and anchored to y = h - 2 -> local legEnd = +8)
      for (const side of [-1, 1] as const) {
        const lid = side < 0 ? "leg_bl" : "leg_br";
        const xOff = isSide ? -f * 4 : side * 6;
        const z = isSide ? (side === f ? 7 : 1) : 3;
        rig.addBone(
          makeBone(lid, "root", 14, 14, 7, 4, xOff, -2, z, (b) => {
            const kneeX = isSide ? 7 - f * 4 : 7 + side * 4;
            const footX = isSide ? 7 - f * 2 : 7 + side * 3;
            b.litCap(7, 4, kneeX, 1, 2.0, 1.5, carapaceRamp);
            b.litCap(kneeX, 1, footX, 12, 1.4, 0.9, ashRamp);
          })
        );
      }

      // Hooked Fore-Claws reaching y = h - 2 (rootY = 20 -> +8)
      for (const side of [-1, 1] as const) {
        const lid = side < 0 ? "leg_fl" : "leg_fr";
        const xOff = isSide ? f * 4 : side * 4;
        const z = isSide ? (side === f ? 7 : 2) : 5;
        rig.addBone(
          makeBone(lid, "thorax", 10, 12, 5, 2, xOff, 1, z, (b) => {
            const tx = isSide ? 5 + f * 2 : 5 + side * 2;
            drawLimbCap(b, 5, 2, tx, 9, 1.5, 0.9, carapaceRamp, rampStep(ashRamp, 4));
          })
        );
      }

      // Dedicated circular spiked buzzsaw ball (hidden in normal poses via scaleX=0.01, visible in "roll")
      rig.addBone(
        makeBone("roll_wheel", "root", 24, 24, 12, 12, 0, -4, 9, (b) => {
          b.litEll(12, 12, 7.5, 7.5, carapaceRamp);
          b.litEll(12, 12, 4.5, 4.5, ashRamp);
          // 8 curved buzzsaw spikes around circumference
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            const bx = 12 + Math.cos(a) * 6.5;
            const by = 12 + Math.sin(a) * 6.5;
            const tx = 12 + Math.cos(a + 0.35) * 10.5;
            const ty = 12 + Math.sin(a + 0.35) * 10.5;
            b.litCap(bx, by, tx, ty, 1.6, 0.6, ashRamp);
            b.pset(tx, ty, rim);
          }
          // Glowing amber spin-eye streak
          b.psetEmit(12, 12, eyeGold);
          b.psetEmit(14, 11, eyeGold);
          b.psetEmit(10, 13, eyeGold);
        })
      );

      return {
        rig,
        rootX: 17,
        rootY: h - 8,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const hideWheel: RigPose = { roll_wheel: { scaleX: 0.01, scaleY: 0.01 } };
      if (pose === "roll") {
        return {
          root: { dy: 0 },
          abdomen: { scaleX: 0.01, scaleY: 0.01 },
          thorax: { scaleX: 0.01, scaleY: 0.01 },
          head: { scaleX: 0.01, scaleY: 0.01 },
          leg_bl: { scaleX: 0.01, scaleY: 0.01 },
          leg_br: { scaleX: 0.01, scaleY: 0.01 },
          leg_fl: { scaleX: 0.01, scaleY: 0.01 },
          leg_fr: { scaleX: 0.01, scaleY: 0.01 },
          roll_wheel: { scaleX: 1, scaleY: 1 },
        };
      }
      if (pose === "walk1" || pose === "walk2") {
        const s = pose === "walk1" ? 1 : -1;
        return {
          ...hideWheel,
          root: { dy: s > 0 ? -2 : 0 },
          thorax: { angle: f * 0.08 },
          head: { angle: -f * 0.08 },
          leg_bl: { angle: s * 0.32 },
          leg_br: { angle: -s * 0.32 },
          leg_fl: { angle: -s * 0.28 },
          leg_fr: { angle: s * 0.28 },
        };
      }
      if (pose === "windup") {
        return {
          ...hideWheel,
          root: { dx: -f * 2, dy: 1 },
          thorax: { angle: -f * 0.22 },
          abdomen: { angle: -f * 0.14 },
          head: { angle: -f * 0.18 },
          leg_bl: { angle: 0.35 * f },
          leg_br: { angle: 0.35 * f },
          leg_fl: { angle: 0.55 * f },
          leg_fr: { angle: 0.55 * f },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          ...hideWheel,
          root: { dx: f * 3, dy: -2 },
          thorax: { angle: f * 0.24 },
          head: { angle: f * 0.18 },
          leg_bl: { angle: -0.45 * f },
          leg_br: { angle: -0.45 * f },
          leg_fl: { angle: -0.75 * f },
          leg_fr: { angle: -0.75 * f },
        };
      }
      if (pose === "recover") {
        return {
          ...hideWheel,
          root: { dx: f * 1, dy: 1 },
          thorax: { angle: f * 0.08 },
          leg_fl: { angle: -0.22 * f },
          leg_fr: { angle: -0.22 * f },
        };
      }
      return hideWheel;
    }
  );
}

// 3. THORN ARCHER (Xạ Thủ Gai — 36x32, grounded)
function makeThornArcher(): RiggedEnemySpec {
  const w = 36;
  const h = 32;
  const cloakRamp = hueRamp(5, { hue: 112, sat: 0.36, satDrop: 0.16, lightMin: 0.13, lightMax: 0.72, shift: 26 });
  const barkRamp = makeRamp("#7a4d34", 0.25, 20, 0.05);
  const { lit, shade } = outlinePairFromRamp(cloakRamp);
  const rim = rampStep(cloakRamp, 4);
  const venomGlow = rgba(72, 255, 138, 255);

  return createMobSpec(
    "thorn_archer",
    w,
    h,
    false,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";
      const z = dirLayerOrder(dir);

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Tattered briar cloak + quiver
      rig.addBone(
        makeBone("cape", "root", 18, 18, 9, 3, -f * 1, -10, z.capeZ, (b) => {
          drawTatteredCloak(b, 9, 2, 5, 7, 13, cloakRamp, rampStep(barkRamp, 3), -f);
          if (isBack || isSide) {
            // Briar arrow quiver protruding diagonally
            b.litCap(6 - f * 2, 4, 11 - f * 3, 1, 1.4, 1.3, barkRamp);
            b.psetEmit(11 - f * 3, 1, venomGlow);
            b.psetEmit(10 - f * 3, 0, venomGlow);
          }
        })
      );

      // Ranger greaves grounded at y = h - 2 (rootY = 22 -> shin bottom at +8)
      for (const side of [-1, 1] as const) {
        const lid = side < 0 ? "leg_l" : "leg_r";
        const sid = side < 0 ? "shin_l" : "shin_r";
        const hx = isSide ? side * 1.5 : side * 3;
        const lz = isSide ? (side === f ? z.legFrontZ : z.legBackZ) : z.legFrontZ;
        rig.addBone(
          makeBone(lid, "root", 8, 8, 4, 2, hx, 0, lz, (b) => {
            drawLimbCap(b, 4, 2, 4, 6, 1.8, 1.4, cloakRamp);
          })
        );
        rig.addBone(
          makeBone(sid, lid, 8, 8, 4, 1, 0, 4, lz, (b) => {
            drawLimbCap(b, 4, 1, 4 + f, 5, 1.4, 1.3, barkRamp);
            b.rect(3 + f, 4, 3, 2, rampStep(barkRamp, 1));
          })
        );
      }

      // Torso
      rig.addBone(
        makeBone("torso", "root", 14, 14, 7, 11, 0, 0, z.torsoZ, (b) => {
          b.litPoly(
            [
              [3, 3],
              [11, 3],
              [10, 12],
              [4, 12],
            ],
            cloakRamp
          );
          b.materialGrain("bark", cloakRamp, 103, 0.22);
          // Crossed leather quiver strap + glowing thorn clasp
          drawLine(b, 3, 4, 10, 11, rampStep(barkRamp, 3));
          b.psetEmit(7, 7, venomGlow);
        })
      );

      // Deep horned hood & glowing venom eyes
      rig.addBone(
        makeBone("head", "torso", 16, 14, 8, 10, f * 0.5, -9, z.headZ, (b) => {
          b.litPoly(
            [
              [8 - f * 2, 1],
              [13, 5],
              [12, 11],
              [4, 11],
              [3, 5],
            ],
            cloakRamp,
            { bias: 0.08 }
          );
          // Briar crown horns
          drawCurvedHorn(b, 5, 4, 3, 2, 2, 0, 1.2, barkRamp, venomGlow);
          drawCurvedHorn(b, 11, 4, 13, 2, 14, 0, 1.2, barkRamp, venomGlow);
          if (!isBack) {
            b.ell(8 + f * 1.5, 7.5, 3, 2.2, U_VOID_INK);
            drawFierceEyes(b, dir, 8 + f * 1.5, 7.5, 2.0, venomGlow, U_WHITE);
          }
        })
      );

      // Lead arm holding living Briar Recurve Bow
      rig.addBone(
        makeBone("arm_l", "torso", 8, 8, 4, 2, isSide ? f * 3 : -5, -7, isSide ? z.nearArmZ : z.farArmZ, (b) => {
          drawLimbCap(b, 4, 2, 4 + f * 2, 6, 1.6, 1.2, cloakRamp);
        })
      );
      rig.addBone(
        makeBone("forearm_l", "arm_l", 8, 8, 4, 2, f * 2, 4, isSide ? z.nearArmZ : z.farArmZ, (b) => {
          drawLimbCap(b, 4, 2, 4 + f * 2, 5, 1.3, 1.1, barkRamp);
        })
      );
      rig.addBone(
        makeBone("bow", "forearm_l", 14, 20, 7, 10, f * 2, 2, z.weaponZ, (b) => {
          // Curved briar bow arc facing direction f (or left/front in front view)
          const bowDir = dir === "front" ? -1 : f || 1;
          b.litCap(7, 10, 7 - bowDir * 2, 4, 1.3, 1.1, barkRamp);
          b.litCap(7 - bowDir * 2, 4, 7 - bowDir * 4, 1, 1.1, 0.7, barkRamp);
          b.litCap(7, 10, 7 - bowDir * 2, 16, 1.3, 1.1, barkRamp);
          b.litCap(7 - bowDir * 2, 16, 7 - bowDir * 4, 19, 1.1, 0.7, barkRamp);
          // Bowstring
          drawLine(b, 7 - bowDir * 4, 2, 7 - bowDir * 4, 18, rgba(190, 215, 190, 255));
          // Glowing poison thorn arrow notched forward
          drawLine(b, 7 - bowDir * 3, 10, 7 + bowDir * 4, 10, rampStep(barkRamp, 4));
          b.psetEmit(7 + bowDir * 5, 10, venomGlow);
          b.psetEmit(7 + bowDir * 4, 9, venomGlow);
        })
      );

      // Draw arm (pulling string)
      rig.addBone(
        makeBone("arm_r", "torso", 8, 8, 4, 2, isSide ? -f * 2 : 5, -7, isSide ? z.farArmZ : z.nearArmZ, (b) => {
          drawLimbCap(b, 4, 2, 4 - f, 6, 1.5, 1.1, cloakRamp);
        })
      );

      return {
        rig,
        rootX: 18,
        rootY: h - 10,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      if (pose === "walk1" || pose === "walk2") {
        const s = pose === "walk1" ? 1 : -1;
        return {
          root: { dy: s > 0 ? -1 : 0 },
          torso: { angle: isSide ? f * 0.12 : s * 0.04 },
          leg_l: { angle: isSide ? -s * 0.34 * f : s * 0.25 },
          leg_r: { angle: isSide ? s * 0.34 * f : -s * 0.25 },
          cape: { angle: isSide ? f * 0.24 : s * 0.12 },
          arm_l: { angle: isSide ? -0.5 * f : 0.25 },
          bow: { angle: isSide ? 0.4 * f : -0.1 },
          arm_r: { angle: isSide ? 0.3 * f : -0.25 },
        };
      }
      if (pose === "windup") {
        return {
          root: { dx: -f * 2, dy: 0 },
          torso: { angle: isSide ? -0.16 * f : -0.12 },
          arm_l: { angle: isSide ? -0.95 * f : 0.45 },
          forearm_l: { angle: isSide ? -0.35 * f : 0.2 },
          bow: { angle: isSide ? 1.25 * f : -0.35 },
          arm_r: { angle: isSide ? 0.85 * f : -0.8 },
          leg_l: { angle: isSide ? 0.25 * f : 0.18 },
          leg_r: { angle: isSide ? -0.25 * f : -0.18 },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          root: { dx: f * 2, dy: 0 },
          torso: { angle: isSide ? 0.14 * f : 0.12 },
          arm_l: { angle: isSide ? -1.15 * f : 0.6 },
          forearm_l: { angle: isSide ? -0.2 * f : 0.15 },
          bow: { angle: isSide ? 1.35 * f : -0.6 },
          arm_r: { angle: isSide ? 1.25 * f : -1.1 },
          leg_l: { angle: isSide ? -0.25 * f : 0.18 },
          leg_r: { angle: isSide ? 0.25 * f : -0.18 },
        };
      }
      if (pose === "recover") {
        return {
          root: { dx: f * 1, dy: 1 },
          torso: { angle: isSide ? 0.06 * f : 0.05 },
          arm_l: { angle: isSide ? -0.55 * f : 0.25 },
          bow: { angle: isSide ? 0.55 * f : -0.25 },
        };
      }
      // idle
      return {
        arm_l: { angle: isSide ? -0.75 * f : 0.3 },
        bow: { angle: isSide ? 0.72 * f : -0.2 },
        arm_r: { angle: isSide ? 0.4 * f : -0.2 },
      };
    }
  );
}

// 4. ZEPHYR MOTH (Bướm Gió Bào Tử — 38x34, floating)
function makeZephyrMoth(): RiggedEnemySpec {
  const w = 38;
  const h = 34;
  const bodyRamp = hueRamp(5, { hue: 174, sat: 0.45, satDrop: 0.18, lightMin: 0.12, lightMax: 0.72, shift: 24 });
  const wingRamp = hueRamp(5, { hue: 158, sat: 0.65, satDrop: 0.16, lightMin: 0.18, lightMax: 0.84, shift: 32 });
  const { lit, shade } = outlinePairFromRamp(bodyRamp);
  const rim = rampStep(wingRamp, 4);
  const cyanEye = rgba(94, 242, 255, 255);
  const sporeGlow = rgba(136, 255, 170, 255);

  return createMobSpec(
    "zephyr_moth",
    w,
    h,
    true,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Sleek dark chitin thorax
      rig.addBone(
        makeBone("thorax", "root", 12, 12, 6, 6, 0, 0, 4, (b) => {
          b.litEll(6, 6, 3.6, 4.4, bodyRamp, { bias: 0.08 });
          // Pale fur collar
          b.litPoly(
            [
              [2, 3],
              [6, 1],
              [10, 3],
              [8, 6],
              [4, 6],
            ],
            wingRamp
          );
        })
      );

      // Pointed wind-stinger abdomen (hovering cleanly above shadow, leaves 5px gap)
      rig.addBone(
        makeBone("abdomen", "thorax", 10, 12, 5, 2, -f * 2, 3, isBack ? 6 : 2, (b) => {
          b.litCap(5, 2, 5 - f * 2, 9, 2.6, 1.0, bodyRamp);
          b.psetEmit(5 - f * 2, 9, sporeGlow);
          drawLine(b, 3, 5, 7, 5, rampStep(wingRamp, 3));
        })
      );

      // Feathered antennae head
      rig.addBone(
        makeBone("head", "thorax", 16, 12, 8, 8, f * 2, -4, isBack ? 3 : 6, (b) => {
          b.litEll(8, 8, 3.2, 2.8, bodyRamp);
          drawCurvedHorn(b, 6, 6, 4 - f, 3, 2 - f * 2, 1, 1.3, wingRamp, cyanEye);
          drawCurvedHorn(b, 10, 6, 12 - f, 3, 14 - f * 2, 1, 1.3, wingRamp, cyanEye);
          b.psetEmit(2 - f * 2, 1, cyanEye);
          b.psetEmit(14 - f * 2, 1, cyanEye);
          if (!isBack) {
            drawFierceEyes(b, dir, 8 + f, 8, 2.1, cyanEye, U_WHITE);
          }
        })
      );

      // Hooked wind talons beneath thorax
      for (const side of [-1, 1] as const) {
        rig.addBone(
          makeBone(side < 0 ? "claw_l" : "claw_r", "thorax", 8, 8, 4, 1, side * 2, 3, 5, (b) => {
            drawLimbCap(b, 4, 1, 4 + f * 2, 6, 1.2, 0.7, bodyRamp, rim);
          })
        );
      }

      // Articulated sweeping jagged moth wings (inner -> outer)
      const paintWing = (b: PartBuf, side: -1 | 1, isOuter: boolean) => {
        if (!isOuter) {
          b.litPoly(
            [
              [isOuter ? 2 : side < 0 ? 11 : 1, 7],
              [side < 0 ? 3 : 9, 2],
              [side < 0 ? 1 : 11, 8],
              [side < 0 ? 5 : 7, 13],
            ],
            wingRamp,
            { bias: 0.1 }
          );
          b.psetEmit(side < 0 ? 5 : 7, 7, sporeGlow);
        } else {
          b.litPoly(
            [
              [side < 0 ? 10 : 2, 8],
              [side < 0 ? 3 : 9, 1],
              [side < 0 ? 0 : 12, 6],
              [side < 0 ? 2 : 10, 14],
              [side < 0 ? 8 : 4, 12],
            ],
            wingRamp,
            { bias: 0.14 }
          );
          // Glowing cyan-emerald eyespot
          const ex = side < 0 ? 5 : 7;
          b.ell(ex, 7, 1.8, 1.8, U_VOID_INK);
          b.psetEmit(ex, 7, cyanEye);
          b.psetEmit(ex, 6, sporeGlow);
        }
      };

      for (const side of [-1, 1] as const) {
        const wId = side < 0 ? "wing_l" : "wing_r";
        const woId = side < 0 ? "wing_outer_l" : "wing_outer_r";
        const wZ = isSide ? (side === f ? 7 : 1) : isBack ? 7 : 2;
        const attachX = isSide ? -f * 2 : side * 3;
        rig.addBone(
          makeBone(wId, "thorax", 12, 15, side < 0 ? 10 : 2, 7, attachX, -2, wZ, (b) => paintWing(b, side, false))
        );
        rig.addBone(
          makeBone(woId, wId, 12, 15, side < 0 ? 10 : 2, 8, side < 0 ? -7 : 7, -1, wZ, (b) =>
            paintWing(b, side, true)
          )
        );
      }

      return {
        rig,
        rootX: 19,
        rootY: 16,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      if (pose === "walk1") {
        return {
          root: { dy: -2 },
          wing_l: { angle: 0.42 },
          wing_r: { angle: -0.42 },
          wing_outer_l: { angle: 0.32 },
          wing_outer_r: { angle: -0.32 },
        };
      }
      if (pose === "walk2") {
        return {
          root: { dy: 1 },
          wing_l: { angle: -0.46 },
          wing_r: { angle: 0.46 },
          wing_outer_l: { angle: -0.35 },
          wing_outer_r: { angle: 0.35 },
        };
      }
      if (pose === "windup") {
        return {
          root: { dx: -f * 2, dy: -2 },
          thorax: { angle: -f * 0.16 },
          wing_l: { angle: -0.55 },
          wing_r: { angle: 0.55 },
          wing_outer_l: { angle: -0.42 },
          wing_outer_r: { angle: 0.42 },
          abdomen: { angle: f * 0.25 },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          root: { dx: f * 2, dy: 1 },
          thorax: { angle: f * 0.22 },
          wing_l: { angle: 0.62 },
          wing_r: { angle: -0.62 },
          wing_outer_l: { angle: 0.38 },
          wing_outer_r: { angle: -0.38 },
          claw_l: { angle: -f * 0.55 },
          claw_r: { angle: -f * 0.55 },
        };
      }
      if (pose === "recover") {
        return {
          root: { dy: 0 },
          wing_l: { angle: 0.18 },
          wing_r: { angle: -0.18 },
        };
      }
      return {
        root: { dy: -1 },
        wing_l: { angle: -0.18 },
        wing_r: { angle: 0.18 },
      };
    }
  );
}

// 5. ROOT GOLEM — HÌNH THIÊN VỆ THẠCH (Meadow Elite — 50x46, grounded)
// Headless sealed-collar sentinel with glowing emerald war-eyes & battle-maw etched into chest + massive shield + giant root cleaver!
function makeRootGolem(): RiggedEnemySpec {
  const w = 50;
  const h = 46;
  const stoneRamp = makeRamp("#7b8aa1", 0.28, 22, 0.04);
  const woodRamp = makeRamp("#66472c", 0.26, 20, 0.08);
  const mossRamp = hueRamp(5, { hue: 145, sat: 0.7, satDrop: 0.15, lightMin: 0.18, lightMax: 0.8, shift: 26 });
  const { lit, shade } = outlinePairFromRamp(stoneRamp);
  const rim = rampStep(stoneRamp, 4);
  const emeraldGlow = rgba(68, 255, 136, 255);
  const mawGold = rgba(255, 224, 96, 255);

  return createMobSpec(
    "root_golem",
    w,
    h,
    false,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";
      const z = dirLayerOrder(dir);

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Root-bound stone mantle on back
      rig.addBone(
        makeBone("cape", "root", 22, 20, 11, 3, -f * 2, -16, z.capeZ, (b) => {
          drawTatteredCloak(b, 11, 2, 7, 9, 15, woodRamp, rampStep(mossRamp, 3), -f);
          b.litPoly(
            [
              [6, 3],
              [11, 1],
              [16, 3],
              [14, 9],
              [8, 9],
            ],
            mossRamp
          );
        })
      );

      // Massive pillar greaves reaching y = h - 2 (rootY = 30 -> +14)
      for (const side of [-1, 1] as const) {
        const lid = side < 0 ? "leg_l" : "leg_r";
        const sid = side < 0 ? "shin_l" : "shin_r";
        const hx = isSide ? side * 3 : side * 5.5;
        const flare = isSide ? f : side;
        const lz = isSide ? (side === f ? z.legFrontZ : z.legBackZ) : z.legFrontZ;
        rig.addBone(
          makeBone(lid, "root", 10, 10, 5, 2, hx, 0, lz, (b) => {
            drawLimbCap(b, 5, 2, 5 + flare * 0.5, 7, 2.8, 2.2, stoneRamp);
          })
        );
        rig.addBone(
          makeBone(sid, lid, 10, 10, 5, 1, flare * 0.5, 6, lz, (b) => {
            drawLimbCap(b, 5, 1, 5 + flare, 7, 2.4, 2.2, woodRamp);
            b.rect(3 + flare, 5, 4, 3, rampStep(stoneRamp, 3));
          })
        );
      }

      // Broad stone-plate chest housing the fierce Hình Thiên chest-face!
      rig.addBone(
        makeBone("torso", "root", 24, 20, 12, 16, 0, 0, z.torsoZ, (b) => {
          b.litPoly(
            [
              [4, 4],
              [20, 4],
              [21, 12],
              [17, 17],
              [7, 17],
              [3, 12],
            ],
            stoneRamp,
            { strip: 0.16 }
          );
          b.materialGrain("stone", stoneRamp, 105, 0.26);
          // Armored waist belt & root tassets
          b.litPoly(
            [
              [5, 16],
              [19, 16],
              [20, 19],
              [4, 19],
            ],
            woodRamp
          );
          b.crackEtch(103, emeraldGlow, 0.89, true);
          if (!isBack) {
            // Hình Thiên (Xing Tian) glowing war-eyes & jagged iron battle-maw carved right onto the chestplate!
            const faceX = 12 + f * 2;
            drawFierceEyes(b, dir, faceX, 9, 4.0, emeraldGlow, U_WHITE);
            // Jagged roaring chest-maw
            b.rect(faceX - 4, 13, 8, 3, U_VOID_INK);
            for (let tx = faceX - 3; tx <= faceX + 3; tx += 2) {
              b.psetEmit(tx, 13, mawGold);
              b.psetEmit(tx + 1, 15, mawGold);
            }
          } else {
            // Back spine stone ridge & emerald root seal
            b.litCap(12, 4, 12, 16, 2.2, 1.5, woodRamp);
            b.psetEmit(12, 9, emeraldGlow);
            b.psetEmit(12, 12, emeraldGlow);
          }
        })
      );

      // Sheared headless neck-collar stump (NO head — faithful to Lore Tablet #3!)
      rig.addBone(
        makeBone("head", "torso", 16, 10, 8, 8, f * 0.5, -13, z.headZ, (b) => {
          // Jagged broken iron helm collar & severed neck plate
          b.litPoly(
            [
              [3, 8],
              [4, 4],
              [6, 6],
              [8, 3],
              [10, 6],
              [12, 4],
              [13, 8],
            ],
            stoneRamp,
            { bias: 0.05 }
          );
          // Twisted emerald root tendrils sealing the neck stump
          b.litCap(5, 7, 11, 7, 1.5, 1.3, woodRamp);
          b.psetEmit(7, 6, emeraldGlow);
          b.psetEmit(9, 6, emeraldGlow);
        })
      );

      // Heavy mossy boulder shoulder pauldrons
      for (const side of [-1, 1] as const) {
        const px = isSide ? side * 3 : side * 9;
        const pz = isSide ? (side === f ? 7 : 2) : 7;
        rig.addBone(
          makeBone(side < 0 ? "pauldron_l" : "pauldron_r", "torso", 12, 10, 6, 5, px, -11, pz, (b) => {
            b.litPoly(
              [
                [1, 6],
                [4, 2],
                [9, 2],
                [11, 6],
                [8, 8],
                [3, 8],
              ],
              stoneRamp
            );
            b.litEll(6, 3, 3.5, 1.6, mossRamp);
          })
        );
      }

      // Left arm + Massive Cracked Stone-Oak Tower Shield (far/lead arm in side views so torso & cleaver stay unobstructed!)
      rig.addBone(
        makeBone("arm_l", "torso", 10, 12, 5, 2, isSide ? f * 5 : -9, -10, isSide ? 2 : z.farArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5, 8, 2.3, 1.8, woodRamp);
        })
      );
      rig.addBone(
        makeBone("forearm_l", "arm_l", 10, 10, 5, 2, 0, 6, isSide ? 2 : z.farArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f * 2, 6, 2.0, 1.8, stoneRamp);
        })
      );
      rig.addBone(
        makeBone("shield", "forearm_l", 14, 20, 7, 10, isSide ? f * 3 : -2, 3, isSide ? 3 : z.shieldZ, (b) => {
          drawBeveledShield(b, 7, 10, isSide ? 3.8 : 5.2, 8.2, stoneRamp, mawGold, emeraldGlow, true);
          b.crackEtch(77, emeraldGlow, 0.9, true);
        })
      );

      // Right arm + Giant Gnarled Root-Iron Greataxe Cleaver
      rig.addBone(
        makeBone("arm_r", "torso", 10, 12, 5, 2, isSide ? -f * 2 : 9, -10, z.nearArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5, 8, 2.4, 1.9, woodRamp);
        })
      );
      rig.addBone(
        makeBone("forearm_r", "arm_r", 10, 10, 5, 2, 0, 6, z.nearArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f, 6, 2.0, 1.8, stoneRamp);
        })
      );
      rig.addBone(
        makeBone("weapon", "forearm_r", 16, 24, 5, 20, f, 4, z.weaponZ, (b) => {
          const bSide = dir === "front" ? 1 : f || 1;
          // Gnarled root haft pointing upward from grip (5, 20)
          b.litCap(5, 22, 5, 4, 1.5, 1.2, woodRamp);
          // Massive jagged root-iron cleaver blade (fits cleanly within w=50)
          b.litPoly(
            [
              [5, 5],
              [5 + bSide * 7, 2],
              [5 + bSide * 8, 8],
              [5 + bSide * 6, 14],
              [5, 12],
            ],
            stoneRamp,
            { strip: 0.14, bias: 0.1 }
          );
          // Razor highlight & emerald rune etch
          drawLine(b, 5 + bSide * 7, 2, 5 + bSide * 8, 8, U_WHITE);
          drawLine(b, 5 + bSide * 8, 8, 5 + bSide * 6, 14, rim);
          b.psetEmit(5 + bSide * 3, 8, emeraldGlow);
          b.psetEmit(5 + bSide * 4, 9, emeraldGlow);
        })
      );

      return {
        rig,
        rootX: 25,
        rootY: h - 16,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose) => solveBipedCombatPose(dir, pose, { weaponUpRest: 0.28, sideWeaponRest: 0.55, stride: 0.3 })
  );
}

// =========================================================================
// BIOME 2: QUARTZ (5 SPECIES)
// =========================================================================

// 6. STATIC IMP (Lăng Kính Trôi — 32x32, floating)
function makeStaticImp(): RiggedEnemySpec {
  const w = 32;
  const h = 32;
  const prismRamp = hueRamp(5, { hue: 204, sat: 0.58, satDrop: 0.16, lightMin: 0.16, lightMax: 0.86, shift: 34 });
  const slateRamp = makeRamp("#4c5578", 0.25, 22, 0.04);
  const { lit, shade } = outlinePairFromRamp(slateRamp);
  const rim = rampStep(prismRamp, 4);
  const laserCyan = rgba(46, 242, 255, 255);
  const laserPink = rgba(255, 46, 153, 255);

  return createMobSpec(
    "static_imp",
    w,
    h,
    true,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isBack = dir === "back";

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Floating tapered prism tail spire (hovering ~5px above y = h)
      rig.addBone(
        makeBone("tail", "root", 10, 10, 5, 2, -f, 4, 2, (b) => {
          drawCrystalShard(b, 5, 2, 5 - f * 2, 8, 2.5, slateRamp, rim, false);
        })
      );

      // Fractured crystal monolith torso
      rig.addBone(
        makeBone("torso", "root", 14, 14, 7, 7, 0, 0, 4, (b) => {
          b.litPoly(
            [
              [7, 1],
              [12, 6],
              [10, 12],
              [4, 12],
              [2, 6],
            ],
            prismRamp,
            { strip: 0.15 }
          );
          b.crackEtch(202, laserCyan, 0.88, true);
          b.glitchTear(203, laserPink, laserCyan, 0.18);
          if (!isBack) {
            b.ell(7 + f * 1.5, 7, 1.8, 2.2, laserPink, true);
            b.psetEmit(7 + f * 1.5, 7, U_WHITE);
          }
        })
      );

      // Jagged horned prism mask with laser cyclops eye
      rig.addBone(
        makeBone("head", "torso", 16, 12, 8, 9, f * 1, -5, 6, (b) => {
          b.litPoly(
            [
              [8, 2],
              [12, 6],
              [10, 10],
              [6, 10],
              [4, 6],
            ],
            slateRamp
          );
          drawCrystalShard(b, 5, 5, 3 - f, 1, 1.6, prismRamp, U_WHITE, true);
          drawCrystalShard(b, 11, 5, 13 - f, 1, 1.6, prismRamp, U_WHITE, true);
          if (!isBack) {
            drawLine(b, 6 + f, 7, 10 + f, 7, U_VOID_INK);
            b.psetEmit(8 + f * 1.5, 7, laserCyan);
            b.psetEmit(7 + f * 1.5, 7, U_WHITE);
          }
        })
      );

      // Orbiting refractor prism pylons (bold crystalline focus blades)
      for (const side of [-1, 1] as const) {
        const oid = side < 0 ? "orb_l" : "orb_r";
        const z = dir === "front" ? 7 : side === f ? 7 : 2;
        rig.addBone(
          makeBone(oid, "torso", 10, 14, 5, 7, side * 9, -2, z, (b) => {
            drawCrystalShard(b, 5, 12, 5, 1, 2.8, prismRamp, U_WHITE, true);
            b.psetEmit(5, 6, side < 0 ? laserCyan : laserPink);
            b.psetEmit(5, 8, U_WHITE);
          })
        );
      }

      return {
        rig,
        rootX: 16,
        rootY: 18,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      if (pose === "walk1") {
        return {
          root: { dy: -2 },
          orb_l: { dy: -2, dx: 1, angle: -0.2 },
          orb_r: { dy: 2, dx: -1, angle: 0.2 },
        };
      }
      if (pose === "walk2") {
        return {
          root: { dy: 1 },
          orb_l: { dy: 2, dx: -1, angle: 0.2 },
          orb_r: { dy: -2, dx: 1, angle: -0.2 },
        };
      }
      if (pose === "windup") {
        return {
          root: { dx: -f * 2, dy: -1 },
          torso: { angle: -f * 0.16 },
          orb_l: { dx: -f * 3 - 1, dy: -2, angle: -0.5 },
          orb_r: { dx: -f * 3 + 1, dy: -2, angle: 0.5 },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          root: { dx: f * 2, dy: 0 },
          torso: { angle: f * 0.2 },
          orb_l: { dx: f * 4, dy: 1, angle: f * 1.1 },
          orb_r: { dx: f * 4, dy: 1, angle: f * 1.1 },
        };
      }
      if (pose === "recover") {
        return {
          root: { dy: 1 },
          orb_l: { dy: 1, angle: 0.25 },
          orb_r: { dy: 1, angle: -0.25 },
        };
      }
      return {
        root: { dy: -1 },
        orb_l: { dy: -1, angle: -0.1 },
        orb_r: { dy: 1, angle: 0.1 },
      };
    }
  );
}

// 7. BLEACH HOUND (Dơi Pha Lê — 38x32, floating Crystal Bat)
function makeBleachHound(): RiggedEnemySpec {
  const w = 38;
  const h = 32;
  const boneRamp = makeRamp("#cfd6eb", 0.3, 18, 0.04);
  const wingRamp = hueRamp(5, { hue: 196, sat: 0.62, satDrop: 0.18, lightMin: 0.18, lightMax: 0.84, shift: 30 });
  const { lit, shade } = outlinePairFromRamp(boneRamp);
  const rim = U_WHITE;
  const crimsonEye = rgba(255, 44, 118, 255);

  return createMobSpec(
    "bleach_hound",
    w,
    h,
    true,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Lean hunched crystal-ribbed bat gargoyle torso
      rig.addBone(
        makeBone("torso", "root", 14, 14, 7, 7, 0, 0, 4, (b) => {
          b.litPoly(
            [
              [4, 3],
              [10, 3],
              [9, 11],
              [5, 11],
            ],
            boneRamp
          );
          drawLine(b, 5, 6, 9, 6, rampStep(boneRamp, 0));
          drawLine(b, 5, 8, 9, 8, rampStep(boneRamp, 0));
          b.psetEmit(7 + f, 5, crimsonEye);
        })
      );

      // Barbed tail
      rig.addBone(
        makeBone("tail", "torso", 10, 10, 5, 2, -f * 2, 3, isBack ? 6 : 2, (b) => {
          b.litCap(5, 2, 5 - f * 3, 7, 1.4, 0.7, boneRamp);
          b.pset(5 - f * 3, 7, rim);
        })
      );

      // Fanged bat-hound skull with tall notched crystal ears
      rig.addBone(
        makeBone("head", "torso", 16, 14, 8, 9, f * 2, -4, isBack ? 3 : 6, (b) => {
          b.litPoly(
            [
              [4, 7],
              [8 + f * 1, 4],
              [12, 7],
              [10 + f * 3, 11],
              [6 + f * 3, 11],
            ],
            boneRamp
          );
          drawCrystalShard(b, 5, 5, 3 - f, 1, 1.6, wingRamp, U_WHITE);
          drawCrystalShard(b, 11, 5, 13 - f, 1, 1.6, wingRamp, U_WHITE);
          if (!isBack) {
            drawFierceEyes(b, dir, 8 + f * 1.5, 7.5, 2.3, crimsonEye, U_WHITE);
            // Fangs
            b.pset(6 + f * 2, 11, U_WHITE);
            b.pset(10 + f * 2, 11, U_WHITE);
          }
        })
      );

      // Splayed hooked bat-talons angled outward (no straight vertical trouser legs!)
      for (const side of [-1, 1] as const) {
        rig.addBone(
          makeBone(side < 0 ? "claw_l" : "claw_r", "torso", 10, 10, 5, 1, side * 3, 3, 5, (b) => {
            const reach = isSide ? f * 2.5 : side * 2.5;
            drawLimbCap(b, 5, 1, 5 + reach, 6, 1.2, 0.7, boneRamp, U_WHITE);
          })
        );
      }

      // Jagged frost-crystal bat wings (inner -> outer, lifted neatly inside bounds)
      for (const side of [-1, 1] as const) {
        const wId = side < 0 ? "wing_l" : "wing_r";
        const woId = side < 0 ? "wing_outer_l" : "wing_outer_r";
        const wZ = isSide ? (side === f ? 7 : 1) : isBack ? 7 : 2;
        const ax = isSide ? -f * 2 : side * 3;
        rig.addBone(
          makeBone(wId, "torso", 11, 14, side < 0 ? 9 : 2, 7, ax, -2, wZ, (b) => {
            b.litPoly(
              [
                [side < 0 ? 10 : 1, 7],
                [side < 0 ? 4 : 7, 2],
                [side < 0 ? 1 : 10, 9],
                [side < 0 ? 6 : 5, 11],
              ],
              wingRamp
            );
            drawLine(b, side < 0 ? 10 : 1, 7, side < 0 ? 3 : 8, 3, U_WHITE);
          })
        );
        rig.addBone(
          makeBone(woId, wId, 11, 14, side < 0 ? 9 : 2, 7, side < 0 ? -6 : 6, -1, wZ, (b) => {
            b.litPoly(
              [
                [side < 0 ? 10 : 1, 7],
                [side < 0 ? 3 : 8, 1],
                [side < 0 ? 1 : 10, 10],
                [side < 0 ? 5 : 6, 9],
                [side < 0 ? 8 : 3, 12],
              ],
              wingRamp,
              { bias: 0.1 }
            );
            drawLine(b, side < 0 ? 10 : 1, 7, side < 0 ? 2 : 9, 2, U_WHITE);
          })
        );
      }

      return {
        rig,
        rootX: 19,
        rootY: 17,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      if (pose === "walk1") {
        return {
          root: { dy: -2 },
          wing_l: { angle: 0.48 },
          wing_r: { angle: -0.48 },
          wing_outer_l: { angle: 0.35 },
          wing_outer_r: { angle: -0.35 },
        };
      }
      if (pose === "walk2") {
        return {
          root: { dy: 1 },
          wing_l: { angle: -0.48 },
          wing_r: { angle: 0.48 },
          wing_outer_l: { angle: -0.35 },
          wing_outer_r: { angle: 0.35 },
        };
      }
      if (pose === "windup") {
        return {
          root: { dx: -f * 2, dy: -2 },
          torso: { angle: -f * 0.18 },
          wing_l: { angle: -0.6 },
          wing_r: { angle: 0.6 },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          root: { dx: f * 3, dy: 0 },
          torso: { angle: f * 0.26 },
          wing_l: { angle: 0.65 },
          wing_r: { angle: -0.65 },
          claw_l: { angle: -f * 0.7 },
          claw_r: { angle: -f * 0.7 },
        };
      }
      if (pose === "recover") {
        return { root: { dy: 1 }, wing_l: { angle: 0.25 }, wing_r: { angle: -0.25 } };
      }
      return { root: { dy: -1 }, wing_l: { angle: -0.15 }, wing_r: { angle: 0.15 } };
    }
  );
}

// 8. QUARTZ STALKER (Cua Thạch Anh — 38x32, grounded Armored Crystal Crab)
function makeQuartzStalker(): RiggedEnemySpec {
  const w = 38;
  const h = 32;
  const shellRamp = hueRamp(5, { hue: 194, sat: 0.58, satDrop: 0.16, lightMin: 0.14, lightMax: 0.78, shift: 26 });
  const spireRamp = hueRamp(5, { hue: 186, sat: 0.76, satDrop: 0.12, lightMin: 0.26, lightMax: 0.92, shift: 22 });
  const { lit, shade } = outlinePairFromRamp(shellRamp);
  const rim = rampStep(spireRamp, 4);
  const eyePink = rgba(255, 62, 134, 255);

  return createMobSpec(
    "quartz_stalker",
    w,
    h,
    false,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // 4 armored wide-splayed crustacean crab legs anchored to y = h - 2 (rootY = 23 -> +7)
      for (const pair of [
        { id: "leg_fl", sx: -1, front: true, spread: 7 },
        { id: "leg_fr", sx: 1, front: true, spread: 7 },
        { id: "leg_bl", sx: -1, front: false, spread: 5 },
        { id: "leg_br", sx: 1, front: false, spread: 5 },
      ]) {
        const ax = isSide ? (pair.front ? f * 4 : -f * 4) : pair.sx * 6;
        const z = isSide ? (pair.sx === f ? 6 : 2) : pair.front ? 5 : 2;
        rig.addBone(
          makeBone(pair.id, "root", 18, 13, 9, 3, ax, 0, z, (b) => {
            const reach = isSide ? (pair.front ? f * 4 : -f * 4) : pair.sx * pair.spread;
            b.litCap(9, 3, 9 + reach * 0.85, 0.5, 1.5, 1.2, shellRamp);
            b.litCap(9 + reach * 0.85, 0.5, 9 + reach, 10, 1.2, 0.8, spireRamp);
          })
        );
      }

      // Broad faceted dorsal crab carapace + quartz spines
      rig.addBone(
        makeBone("torso", "root", 24, 18, 12, 13, 0, 0, 4, (b) => {
          b.litPoly(
            [
              [3, 11],
              [6, 5],
              [12, 4],
              [18, 5],
              [21, 11],
              [16, 15],
              [8, 15],
            ],
            shellRamp,
            { strip: 0.16 }
          );
          b.materialGrain("crystal", shellRamp, 108, 0.25);
          drawCrystalShard(b, 8, 7, 5, 1, 2.0, spireRamp, U_WHITE);
          drawCrystalShard(b, 12, 6, 12, 0, 2.3, spireRamp, U_WHITE, true);
          drawCrystalShard(b, 16, 7, 19, 1, 2.0, spireRamp, U_WHITE);
          if (!isBack) {
            b.rect(8 + f * 2, 10, 8, 3, U_VOID_INK);
            drawFierceEyes(b, dir, 12 + f * 2, 11, 2.8, eyePink, U_WHITE);
          }
        })
      );

      // Asymmetrical articulated Crystal Pincers (right crusher larger!)
      for (const side of [-1, 1] as const) {
        const aid = side < 0 ? "arm_l" : "arm_r";
        const cid = side < 0 ? "claw_l" : "claw_r";
        const big = side > 0;
        const ax = isSide ? f * 5 : side * 8;
        const az = isSide ? (side === f ? 7 : 2) : 6;
        rig.addBone(
          makeBone(aid, "torso", 10, 8, 5, 4, ax, -2, az, (b) => {
            drawLimbCap(b, 5, 4, 5 + (isSide ? f * 3 : side * 3), 4, 1.8, 1.4, shellRamp);
          })
        );
        rig.addBone(
          makeBone(cid, aid, 14, 14, 4, 7, isSide ? f * 3 : side * 3, 0, az + 1, (b) => {
            const cDir = isSide ? f : side;
            const cx = cDir < 0 ? 10 : 4;
            const scale = big ? 1.08 : 0.9;
            b.litPoly(
              [
                [cx, 7],
                [cx + cDir * 6 * scale, 2],
                [cx + cDir * 8 * scale, 5],
                [cx + cDir * 3 * scale, 7],
              ],
              spireRamp,
              { bias: 0.14 }
            );
            b.litPoly(
              [
                [cx, 7],
                [cx + cDir * 7 * scale, 9],
                [cx + cDir * 5 * scale, 12],
              ],
              shellRamp
            );
            b.psetEmit(cx + cDir * 7 * scale, 5, U_WHITE);
          })
        );
      }

      return {
        rig,
        rootX: 19,
        rootY: h - 9,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      if (pose === "walk1" || pose === "walk2") {
        const s = pose === "walk1" ? 1 : -1;
        return {
          root: { dy: s > 0 ? -1 : 0 },
          leg_fl: { angle: s * 0.34 },
          leg_br: { angle: s * 0.34 },
          leg_fr: { angle: -s * 0.34 },
          leg_bl: { angle: -s * 0.34 },
          claw_l: { angle: s * 0.22 },
          claw_r: { angle: -s * 0.22 },
        };
      }
      if (pose === "windup") {
        return {
          root: { dx: -f * 2, dy: 0 },
          torso: { angle: isSide ? -0.14 * f : 0 },
          arm_l: { angle: isSide ? -0.55 * f : -0.45 },
          claw_l: { angle: -0.35 },
          arm_r: { angle: isSide ? -0.65 * f : 0.45 },
          claw_r: { angle: 0.4 },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          root: { dx: f * 3, dy: -1 },
          torso: { angle: isSide ? 0.18 * f : 0 },
          arm_l: { angle: isSide ? 0.16 * f : 0.35 },
          claw_l: { angle: 0.25 },
          arm_r: { angle: isSide ? 0.2 * f : -0.35 },
          claw_r: { angle: -0.25 },
        };
      }
      if (pose === "recover") {
        return { root: { dx: f * 1, dy: 1 }, arm_r: { angle: 0.1 } };
      }
      return { arm_l: { angle: isSide ? -0.18 * f : -0.1 }, arm_r: { angle: isSide ? -0.18 * f : 0.1 } };
    }
  );
}

// 9. PRISM ARACHNID (Nhện Tinh Thể Tụ Điện — 40x34, grounded Volt Capacitor Spider)
function makePrismArachnid(): RiggedEnemySpec {
  const w = 40;
  const h = 34;
  const bodyRamp = hueRamp(5, { hue: 220, sat: 0.55, satDrop: 0.18, lightMin: 0.12, lightMax: 0.72, shift: 24 });
  const capRamp = hueRamp(5, { hue: 188, sat: 0.8, satDrop: 0.12, lightMin: 0.28, lightMax: 0.9, shift: 24 });
  const { lit, shade } = outlinePairFromRamp(bodyRamp);
  const rim = rampStep(capRamp, 4);
  const voltGold = rgba(255, 224, 58, 255);
  const voltCyan = rgba(68, 248, 255, 255);

  return createMobSpec(
    "prism_arachnid",
    w,
    h,
    false,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Bulbous Tesla Capacitor Crystal Abdomen raised behind thorax
      rig.addBone(
        makeBone("abdomen", "root", 18, 16, 9, 10, -f * 5, -4, isBack ? 7 : 2, (b) => {
          b.litEll(9, 9, 6.2, 5.2, bodyRamp);
          b.materialGrain("chitin", bodyRamp, 109, 0.24);
          drawCrystalShard(b, 6, 7, 4, 1, 2.0, capRamp, U_WHITE, true);
          drawCrystalShard(b, 9, 6, 9, 0, 2.4, capRamp, U_WHITE, true);
          drawCrystalShard(b, 12, 7, 14, 1, 2.0, capRamp, U_WHITE, true);
          // Glowing golden volt capacitor coil band
          drawLine(b, 4, 9, 14, 9, voltGold, true);
          b.psetEmit(9, 7, voltCyan);
        })
      );

      // 6 high-arched "M" crystal spider legs fanning wide & anchored at y = h - 2 (rootY = 23 -> +9)
      for (const spec of [
        { id: "leg_fl", sx: -1, oy: -1, kneeX: 5, footX: 8, kneeY: 1, z: isSide ? (f < 0 ? 7 : 2) : 6 },
        { id: "leg_fr", sx: 1, oy: -1, kneeX: 5, footX: 8, kneeY: 1, z: isSide ? (f > 0 ? 7 : 2) : 6 },
        { id: "leg_ml", sx: -1, oy: 0, kneeX: 9, footX: 13, kneeY: 0, z: isSide ? (f < 0 ? 6 : 1) : 4 },
        { id: "leg_mr", sx: 1, oy: 0, kneeX: 9, footX: 13, kneeY: 0, z: isSide ? (f > 0 ? 6 : 1) : 4 },
        { id: "leg_bl", sx: -1, oy: 1, kneeX: 7, footX: 10, kneeY: 2, z: 2 },
        { id: "leg_br", sx: 1, oy: 1, kneeX: 7, footX: 10, kneeY: 2, z: 2 },
      ]) {
        const ax = isSide ? (spec.id.includes("f") ? f * 4 : spec.id.includes("m") ? 0 : -f * 4) : spec.sx * 4;
        rig.addBone(
          makeBone(spec.id, "root", 30, 18, 15, 7, ax, spec.oy, spec.z, (b) => {
            const dirX = isSide ? (spec.id.includes("f") ? f : spec.id.includes("m") ? spec.sx * 0.45 : -f) : spec.sx;
            const kx = 15 + dirX * spec.kneeX;
            const fx = 15 + dirX * spec.footX;
            b.litCap(15, 7, kx, spec.kneeY, 1.5, 1.1, bodyRamp);
            b.litCap(kx, spec.kneeY, fx, 16, 1.1, 0.7, capRamp);
            b.pset(fx, 16, voltGold, true);
          })
        );
      }

      // Armored cephalothorax
      rig.addBone(
        makeBone("torso", "root", 14, 12, 7, 7, f * 2, 0, 4, (b) => {
          b.litEll(7, 6, 4.8, 3.8, bodyRamp, { bias: 0.08 });
          b.psetEmit(7 + f, 5, voltCyan);
        })
      );

      // Cluster of 4 glowing volt spider eyes + crystal chelicerae fangs
      rig.addBone(
        makeBone("head", "torso", 14, 12, 7, 7, f * 4, -1, isBack ? 3 : 6, (b) => {
          b.litEll(7, 6, 3.8, 3.2, bodyRamp);
          if (!isBack) {
            const cx = 7 + f * 1.5;
            b.psetEmit(cx - 2, 5, voltGold);
            b.psetEmit(cx + 2, 5, voltGold);
            b.psetEmit(cx - 1, 6, U_WHITE);
            b.psetEmit(cx + 1, 6, U_WHITE);
            // Crystal fangs
            b.litCap(cx - 2, 7, cx - 1, 11, 1.0, 0.5, capRamp);
            b.litCap(cx + 2, 7, cx + 1, 11, 1.0, 0.5, capRamp);
          }
        })
      );

      return {
        rig,
        rootX: 20,
        rootY: h - 11,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      if (pose === "walk1" || pose === "walk2") {
        const s = pose === "walk1" ? 1 : -1;
        return {
          root: { dy: s > 0 ? -1 : 0 },
          leg_fl: { angle: s * 0.28 },
          leg_mr: { angle: s * 0.28 },
          leg_bl: { angle: s * 0.28 },
          leg_fr: { angle: -s * 0.28 },
          leg_ml: { angle: -s * 0.28 },
          leg_br: { angle: -s * 0.28 },
          abdomen: { angle: s * 0.08 },
        };
      }
      if (pose === "windup") {
        return {
          root: { dx: -f * 2, dy: -1 },
          abdomen: { dy: -1, scaleX: 1.1, scaleY: 1.1 },
          head: { angle: -f * 0.2 },
          leg_fl: { angle: 0.35 * f },
          leg_fr: { angle: 0.35 * f },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          root: { dx: f * 2, dy: 1 },
          head: { angle: f * 0.22 },
          leg_fl: { angle: -0.45 * f },
          leg_fr: { angle: -0.45 * f },
        };
      }
      if (pose === "recover") {
        return { root: { dy: 1 } };
      }
      return {};
    }
  );
}

// 10. QUARTZ KNIGHT (Kỵ Sĩ Thạch Anh — 52x48, grounded Elite Templar with Halberd + Kite Shield)
function makeQuartzKnight(): RiggedEnemySpec {
  const w = 52;
  const h = 48;
  const armorRamp = makeRamp("#6e8cb8", 0.28, 24, 0.08);
  const crystalRamp = hueRamp(5, { hue: 192, sat: 0.82, satDrop: 0.12, lightMin: 0.26, lightMax: 0.92, shift: 24 });
  const capeRamp = makeRamp("#305388", 0.26, 22, 0.08);
  const { lit, shade } = outlinePairFromRamp(armorRamp);
  const rim = U_WHITE;
  const visorCyan = rgba(68, 245, 255, 255);

  return createMobSpec(
    "quartz_knight",
    w,
    h,
    false,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";
      const z = dirLayerOrder(dir);

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Frost-blue tattered Templar cape
      rig.addBone(
        makeBone("cape", "root", 22, 22, 11, 3, -f * 2, -16, z.capeZ, (b) => {
          drawTatteredCloak(b, 11, 2, 6, 9, 17, capeRamp, rampStep(crystalRamp, 4), -f);
        })
      );

      // Armored Templar greaves reaching y = h - 2 (rootY = 32 -> +14)
      for (const side of [-1, 1] as const) {
        const lid = side < 0 ? "leg_l" : "leg_r";
        const sid = side < 0 ? "shin_l" : "shin_r";
        const hx = isSide ? side * 2 : side * 4.5;
        const flare = isSide ? f : side;
        const lz = isSide ? (side === f ? z.legFrontZ : z.legBackZ) : z.legFrontZ;
        rig.addBone(
          makeBone(lid, "root", 10, 10, 5, 2, hx, 0, lz, (b) => {
            drawLimbCap(b, 5, 2, 5 + flare * 0.5, 7, 2.5, 2.0, armorRamp);
          })
        );
        rig.addBone(
          makeBone(sid, lid, 10, 10, 5, 1, flare * 0.5, 6, lz, (b) => {
            drawLimbCap(b, 5, 1, 5 + flare, 7, 2.1, 1.9, armorRamp);
            b.rect(3, 1, 4, 2, rampStep(crystalRamp, 3)); // Knee-cop!
            b.rect(3 + flare, 6, 4, 2, rampStep(crystalRamp, 3));
          })
        );
      }

      // Broad Templar Cuirass with crystal crest + armored fauld tassets
      rig.addBone(
        makeBone("torso", "root", 20, 20, 10, 16, 0, 0, z.torsoZ, (b) => {
          b.litPoly(
            [
              [3, 4],
              [17, 4],
              [18, 11],
              [14, 16],
              [6, 16],
              [2, 11],
            ],
            armorRamp
          );
          b.materialGrain("metal", armorRamp, 110, 0.24);
          // Armored waist belt & flared tasset skirt
          b.litPoly(
            [
              [5, 15],
              [15, 15],
              [17, 19],
              [3, 19],
            ],
            capeRamp
          );
          drawLine(b, 5, 15, 15, 15, rampStep(crystalRamp, 3));
          if (!isBack) {
            b.litPoly(
              [
                [10 + f, 6],
                [13 + f, 10],
                [10 + f, 14],
                [7 + f, 10],
              ],
              crystalRamp,
              { bias: 0.14 }
            );
            b.psetEmit(10 + f, 10, visorCyan);
          } else {
            drawLine(b, 10, 5, 10, 15, rampStep(crystalRamp, 3));
          }
        })
      );

      // Horned Frost-Quartz Greathelm
      rig.addBone(
        makeBone("head", "torso", 18, 16, 9, 13, f * 0.5, -13, z.headZ, (b) => {
          b.litPoly(
            [
              [9, 4],
              [14, 8],
              [13, 14],
              [5, 14],
              [4, 8],
            ],
            armorRamp
          );
          // Swept frost-crystal helm horns
          drawCrystalShard(b, 5, 8, 2 - f, 1, 1.7, crystalRamp, U_WHITE, true);
          drawCrystalShard(b, 13, 8, 16 - f, 1, 1.7, crystalRamp, U_WHITE, true);
          if (!isBack) {
            b.rect(6 + f * 2, 10, 6, 2, U_VOID_INK);
            drawFierceEyes(b, dir, 9 + f * 2, 10.5, 2.2, visorCyan, U_WHITE);
          }
        })
      );

      // Crystalline shoulder pauldrons
      for (const side of [-1, 1] as const) {
        const px = isSide ? side * 3 : side * 8;
        const pz = isSide ? (side === f ? 7 : 2) : 7;
        rig.addBone(
          makeBone(side < 0 ? "pauldron_l" : "pauldron_r", "torso", 12, 12, 6, 6, px, -11, pz, (b) => {
            b.litPoly(
              [
                [1, 7],
                [5, 3],
                [10, 4],
                [11, 8],
                [4, 9],
              ],
              armorRamp
            );
            drawCrystalShard(b, 6, 5, 6 + side * 3, 1, 1.5, crystalRamp, U_WHITE);
          })
        );
      }

      // Left arm + Quartz Kite Shield (far/lead arm in side views so torso & halberd stay unobstructed!)
      rig.addBone(
        makeBone("arm_l", "torso", 10, 12, 5, 2, isSide ? f * 5 : -8, -10, isSide ? 2 : z.farArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5, 8, 2.1, 1.7, armorRamp);
        })
      );
      rig.addBone(
        makeBone("forearm_l", "arm_l", 10, 10, 5, 2, 0, 6, isSide ? 2 : z.farArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f * 2, 6, 1.8, 1.6, armorRamp);
        })
      );
      rig.addBone(
        makeBone("shield", "forearm_l", 14, 20, 7, 9, isSide ? f * 3 : -2, 3, isSide ? 3 : z.shieldZ, (b) => {
          drawBeveledShield(b, 7, 10, isSide ? 3.5 : 4.6, 8.2, armorRamp, U_WHITE, visorCyan, true);
        })
      );

      // Right arm + Long Quartz Halberd
      rig.addBone(
        makeBone("arm_r", "torso", 10, 12, 5, 2, isSide ? -f * 2 : 8, -10, z.nearArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5, 8, 2.1, 1.7, armorRamp);
        })
      );
      rig.addBone(
        makeBone("forearm_r", "arm_r", 10, 10, 5, 2, 0, 6, z.nearArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f, 6, 1.8, 1.6, armorRamp);
        })
      );
      rig.addBone(
        makeBone("weapon", "forearm_r", 16, 28, 7, 21, f, 4, z.weaponZ, (b) => {
          const bSide = dir === "front" ? 1 : f || 1;
          // Long halberd polearm shaft
          b.litCap(7, 26, 7, 4, 1.2, 1.1, armorRamp);
          // Crystal spearhead at top
          drawCrystalShard(b, 7, 7, 7, 0, 2.1, crystalRamp, U_WHITE, true);
          // Sweeping crescent quartz axe-blade on side
          b.litPoly(
            [
              [7, 6],
              [7 + bSide * 7, 4],
              [7 + bSide * 8, 10],
              [7 + bSide * 5, 14],
              [7, 12],
            ],
            crystalRamp,
            { bias: 0.14 }
          );
          drawLine(b, 7 + bSide * 7, 4, 7 + bSide * 8, 10, U_WHITE);
          b.psetEmit(7, 4, visorCyan);
        })
      );

      return {
        rig,
        rootX: 26,
        rootY: h - 16,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose) => solveBipedCombatPose(dir, pose, { weaponUpRest: 0.25, sideWeaponRest: 0.62, stride: 0.34 })
  );
}

// =========================================================================
// BIOME 3: AMBER (4 SPECIES)
// =========================================================================

// 11. AMBER BEETLE (Thằn Lằn Dung Nham — 44x32, grounded Armored Magma Salamander)
function makeAmberBeetle(): RiggedEnemySpec {
  const w = 44;
  const h = 32;
  const scaleRamp = hueRamp(5, { hue: 20, sat: 0.68, satDrop: 0.18, lightMin: 0.14, lightMax: 0.78, shift: 34 });
  const magmaRamp = hueRamp(5, { hue: 40, sat: 0.92, satDrop: 0.08, lightMin: 0.42, lightMax: 0.94, shift: 20 });
  const { lit, shade } = outlinePairFromRamp(scaleRamp);
  const rim = rampStep(magmaRamp, 4);
  const lavaGlow = rgba(255, 226, 76, 255);

  return createMobSpec(
    "amber_beetle",
    w,
    h,
    false,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Armored magma-scale salamander torso
      rig.addBone(
        makeBone("torso", "root", 22, 14, 11, 8, 0, -2, 4, (b) => {
          b.litEll(11, 8, isSide ? 8.5 : 7.0, 4.6, scaleRamp);
          b.materialGrain("chitin", scaleRamp, 111, 0.25);
          // Jagged dorsal amber osteoderm ridge spikes
          for (let sx = 6; sx <= 16; sx += 4) {
            drawCrystalShard(b, sx, 5, sx - f, 1, 1.5, magmaRamp, U_WHITE);
          }
          b.crackEtch(301, lavaGlow, 0.87, true);
        })
      );

      // Articulated fiery spiked tail (tail_1 -> tail_2; sweeps out to side in front/back too!)
      rig.addBone(
        makeBone("tail_1", "torso", 16, 12, isSide ? (f > 0 ? 14 : 2) : 4, 6, isSide ? -f * 7 : 5, -1, isBack ? 7 : 2, (b) => {
          const ox = isSide ? (f > 0 ? 14 : 2) : 4;
          const ex = isSide ? ox - f * 7 : ox + 5;
          b.litCap(ox, 6, ex, 4, 2.8, 1.9, scaleRamp);
          drawCrystalShard(b, (ox + ex) * 0.5, 5, (ox + ex) * 0.5, 0, 1.4, magmaRamp, rim);
        })
      );
      rig.addBone(
        makeBone("tail_2", "tail_1", 14, 10, isSide ? (f > 0 ? 12 : 2) : 3, 5, isSide ? -f * 7 : 5, -2, isBack ? 8 : 2, (b) => {
          const ox = isSide ? (f > 0 ? 12 : 2) : 3;
          const ex = isSide ? ox - f * 7 : ox + 5;
          b.litCap(ox, 5, ex, 3, 1.8, 0.8, magmaRamp);
          b.psetEmit(ex, 3, lavaGlow);
        })
      );

      // Fierce horned salamander head + molten jaws
      rig.addBone(
        makeBone("head", "torso", 18, 14, 9, 9, isSide ? f * 8 : 0, -2, isBack ? 3 : 6, (b) => {
          b.litPoly(
            [
              [4, 8],
              [9 + f * 3, 4],
              [14 + f * 3, 8],
              [12 + f * 3, 12],
              [6, 12],
            ],
            scaleRamp
          );
          drawCurvedHorn(b, 6, 5, 4 - f, 2, 3 - f * 2, 1, 1.4, magmaRamp, U_WHITE);
          drawCurvedHorn(b, 12, 5, 14 - f, 2, 15 - f * 2, 1, 1.4, magmaRamp, U_WHITE);
          if (!isBack) {
            drawFierceEyes(b, dir, 9 + f * 2, 7.5, 2.6, lavaGlow, U_WHITE);
            // Glowing molten mouth slit
            drawLine(b, 7 + f * 3, 10, 11 + f * 3, 10, lavaGlow, true);
          }
        })
      );

      // 4 muscular wide-stanced clawed salamander legs grounded at y = h - 2 (rootY = 23 -> +7)
      for (const pair of [
        { id: "leg_fl", sx: -1, front: true },
        { id: "leg_fr", sx: 1, front: true },
        { id: "leg_bl", sx: -1, front: false },
        { id: "leg_br", sx: 1, front: false },
      ]) {
        const ax = isSide ? (pair.front ? f * 5 : -f * 5) : pair.sx * 6;
        const z = isSide ? (pair.sx === f ? 7 : 2) : pair.front ? 6 : 3;
        rig.addBone(
          makeBone(pair.id, "root", 14, 10, 7, 2, ax, 0, z, (b) => {
            const reach = isSide ? f * 1.5 : pair.sx * 4;
            b.litCap(7, 2, 7 + reach, 4, 2.0, 1.6, scaleRamp);
            b.litCap(7 + reach, 4, 7 + reach * 0.9, 8, 1.6, 1.3, scaleRamp);
            b.pset(7 + reach * 0.9, 8, rampStep(magmaRamp, 3));
          })
        );
      }

      return {
        rig,
        rootX: 22,
        rootY: h - 9,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      if (pose === "walk1" || pose === "walk2") {
        const s = pose === "walk1" ? 1 : -1;
        return {
          root: { dy: s > 0 ? -1 : 0 },
          leg_fl: { angle: s * 0.32 },
          leg_br: { angle: s * 0.32 },
          leg_fr: { angle: -s * 0.32 },
          leg_bl: { angle: -s * 0.32 },
          tail_1: { angle: s * 0.18 },
          tail_2: { angle: s * 0.25 },
          head: { angle: -s * 0.1 },
        };
      }
      if (pose === "windup") {
        return {
          root: { dx: -f * 2, dy: 0 },
          torso: { angle: -f * 0.14 },
          head: { angle: -f * 0.2 },
          tail_1: { angle: f * 0.45 },
          tail_2: { angle: f * 0.5 },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          root: { dx: f * 3, dy: -1 },
          torso: { angle: f * 0.2 },
          head: { angle: f * 0.22 },
          tail_1: { angle: -f * 0.65 },
          tail_2: { angle: -f * 0.6 },
        };
      }
      if (pose === "recover") {
        return { root: { dx: f * 1, dy: 1 }, tail_1: { angle: -f * 0.2 } };
      }
      return { tail_1: { angle: f * 0.1 }, tail_2: { angle: f * 0.15 } };
    }
  );
}

// 12. CINDER IMP (Hỏa Hồn Nhựa Cây — 34x34, floating Sap-Fire Wisp Imp)
function makeCinderImp(): RiggedEnemySpec {
  const w = 34;
  const h = 34;
  const cinderRamp = makeRamp("#592222", 0.25, 18, 0.06);
  const fireRamp = hueRamp(5, { hue: 34, sat: 0.94, satDrop: 0.08, lightMin: 0.36, lightMax: 0.95, shift: 24 });
  const { lit, shade } = outlinePairFromRamp(cinderRamp);
  const rim = rampStep(fireRamp, 4);
  const fireCore = rgba(255, 240, 128, 255);

  return createMobSpec(
    "cinder_imp",
    w,
    h,
    true,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isBack = dir === "back";

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Swirling blazing sap-fire tail hovering above shadow
      rig.addBone(
        makeBone("tail", "root", 14, 14, 7, 2, -f, 3, 2, (b) => {
          b.litPoly(
            [
              [4, 2],
              [10, 2],
              [9 - f * 2, 8],
              [6 - f * 3, 12],
              [4 - f, 7],
            ],
            fireRamp,
            { emissive: false }
          );
          b.psetEmit(7 - f, 6, fireCore);
        })
      );

      // Flame crown aura behind head
      rig.addBone(
        makeBone("halo", "root", 20, 14, 10, 10, -f, -7, isBack ? 6 : 2, (b) => {
          drawCrystalShard(b, 5, 10, 2, 2, 2.2, fireRamp, U_WHITE, true);
          drawCrystalShard(b, 10, 9, 10, 0, 2.5, fireRamp, U_WHITE, true);
          drawCrystalShard(b, 15, 10, 18, 2, 2.2, fireRamp, U_WHITE, true);
        })
      );

      // Charred ribcage housing glowing molten resin core
      rig.addBone(
        makeBone("torso", "root", 14, 12, 7, 6, 0, 0, 4, (b) => {
          b.litEll(7, 6, 4.4, 4.2, cinderRamp);
          b.ell(7 + f, 6, 2.0, 2.2, fireCore, true);
          b.psetEmit(7 + f, 6, U_WHITE);
        })
      );

      // Horned charred imp mask with blazing grin & eyes
      rig.addBone(
        makeBone("head", "torso", 16, 14, 8, 9, f * 1, -5, 5, (b) => {
          b.litEll(8, 8, 4.2, 3.6, cinderRamp);
          drawCurvedHorn(b, 5, 6, 3 - f, 2, 2 - f * 2, 0, 1.5, fireRamp, U_WHITE);
          drawCurvedHorn(b, 11, 6, 13 - f, 2, 14 - f * 2, 0, 1.5, fireRamp, U_WHITE);
          if (!isBack) {
            drawFierceEyes(b, dir, 8 + f * 1.2, 7.5, 2.3, fireCore, U_WHITE);
            drawLine(b, 6 + f, 10, 10 + f, 10, rampStep(fireRamp, 3), true);
          }
        })
      );

      // Flaming resin claw tendrils
      for (const side of [-1, 1] as const) {
        const aid = side < 0 ? "arm_l" : "arm_r";
        const z = dir === "front" ? 6 : side === f ? 7 : 1;
        rig.addBone(
          makeBone(aid, "torso", 12, 12, 6, 3, side * 5, -2, z, (b) => {
            drawLimbCap(b, 6, 3, 6 + side * 3 + f * 2, 9, 1.6, 0.9, fireRamp);
            b.psetEmit(6 + side * 3 + f * 2, 9, fireCore);
          })
        );
      }

      return {
        rig,
        rootX: 17,
        rootY: 18,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      if (pose === "walk1") return { root: { dy: -2 }, arm_l: { angle: 0.3 }, arm_r: { angle: -0.3 } };
      if (pose === "walk2") return { root: { dy: 1 }, arm_l: { angle: -0.3 }, arm_r: { angle: 0.3 } };
      if (pose === "windup") {
        return {
          root: { dx: -f * 2, dy: 0 },
          torso: { scaleX: 1.15, scaleY: 0.88, angle: -f * 0.16 },
          arm_l: { angle: -0.6 },
          arm_r: { angle: 0.6 },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          root: { dx: f * 2, dy: -2 },
          torso: { scaleX: 1.1, scaleY: 1.1, angle: f * 0.2 },
          arm_l: { angle: 0.85 },
          arm_r: { angle: -0.85 },
          halo: { scaleX: 1.2, scaleY: 1.2 },
        };
      }
      if (pose === "recover") return { root: { dy: 1 } };
      return { root: { dy: -1 } };
    }
  );
}

// 13. AMBER CRUCIBLE (Lư Hỏa Hổ Phách — 40x40, Walking Dwarven War-Furnace Automaton)
function makeAmberCrucible(): RiggedEnemySpec {
  const w = 40;
  const h = 40;
  const ironRamp = makeRamp("#694a3d", 0.26, 20, 0.08);
  const bronzeRamp = makeRamp("#b58043", 0.26, 24, 0.14);
  const { lit, shade } = outlinePairFromRamp(ironRamp);
  const rim = rampStep(bronzeRamp, 4);
  const moltenGold = rgba(255, 224, 72, 255);
  const lavaOrange = rgba(255, 112, 24, 255);

  return createMobSpec(
    "amber_crucible",
    w,
    h,
    false,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";
      const z = dirLayerOrder(dir);

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Stout iron Dwarven walker stomper legs at y = h - 2 (rootY = 30 -> +8)
      for (const side of [-1, 1] as const) {
        const lid = side < 0 ? "leg_l" : "leg_r";
        const hx = isSide ? side * 2 : side * 4.5;
        const lz = isSide ? (side === f ? z.legFrontZ : z.legBackZ) : z.legFrontZ;
        rig.addBone(
          makeBone(lid, "root", 10, 12, 5, 2, hx, 0, lz, (b) => {
            drawLimbCap(b, 5, 2, 5 + f, 7, 2.5, 2.2, ironRamp);
            b.rect(3 + f, 6, 4, 2, rampStep(bronzeRamp, 3));
          })
        );
      }

      // Riveted furnace cauldron belly housing blazing molten-gold maw!
      rig.addBone(
        makeBone("torso", "root", 22, 18, 11, 14, 0, 0, z.torsoZ, (b) => {
          b.litEll(11, 9, 8.2, 7.0, ironRamp, { strip: 0.16 });
          b.materialGrain("metal", ironRamp, 113, 0.25);
          // Bronze boiler bands
          drawLine(b, 4, 5, 18, 5, rampStep(bronzeRamp, 3));
          drawLine(b, 4, 13, 18, 13, rampStep(bronzeRamp, 3));
          if (!isBack) {
            // Blazing molten gold furnace-grate maw
            const mx = 11 + f * 2;
            b.rect(mx - 4, 7, 8, 5, U_VOID_INK);
            for (let gx = mx - 3; gx <= mx + 3; gx += 2) {
              drawLine(b, gx, 7, gx, 11, lavaOrange, true);
              b.psetEmit(gx, 9, moltenGold);
            }
          } else {
            b.litEll(11, 9, 4.5, 4.5, bronzeRamp);
            b.rect(8, 7, 6, 4, U_VOID_INK);
            b.psetEmit(9, 9, lavaOrange);
            b.psetEmit(13, 9, lavaOrange);
          }
        })
      );

      // Horned boiler helm with chimney smokestacks & fierce slit visor
      rig.addBone(
        makeBone("head", "torso", 18, 14, 9, 10, f * 0.5, -12, z.headZ, (b) => {
          b.litPoly(
            [
              [4, 10],
              [6, 5],
              [12, 5],
              [14, 10],
            ],
            bronzeRamp
          );
          // Twin horned boiler smokestacks
          drawCurvedHorn(b, 5, 6, 3, 2, 3, 0, 1.5, ironRamp, lavaOrange);
          drawCurvedHorn(b, 13, 6, 15, 2, 15, 0, 1.5, ironRamp, lavaOrange);
          b.psetEmit(3, 0, moltenGold);
          b.psetEmit(15, 0, moltenGold);
          if (!isBack) {
            drawFierceEyes(b, dir, 9 + f * 1.5, 8, 2.4, moltenGold, U_WHITE);
          }
        })
      );

      // Dual Chained Molten Censer-Fists!
      for (const side of [-1, 1] as const) {
        const aid = side < 0 ? "arm_l" : "arm_r";
        const fid = side < 0 ? "forearm_l" : "forearm_r";
        const ax = isSide ? side * 3 : side * 8;
        const az = isSide ? (side === f ? 7 : 2) : 6;
        rig.addBone(
          makeBone(aid, "torso", 10, 10, 5, 2, ax, -9, az, (b) => {
            drawLimbCap(b, 5, 2, 5, 6, 2.0, 1.4, bronzeRamp);
          })
        );
        rig.addBone(
          makeBone(fid, aid, 12, 14, 6, 2, 0, 5, az + 1, (b) => {
            // Chain links + blazing spiked censer ball
            drawLine(b, 6, 2, 6, 6, rampStep(ironRamp, 3));
            b.litEll(6, 9, 3.6, 3.6, bronzeRamp);
            b.psetEmit(6, 9, moltenGold);
            b.psetEmit(5, 8, U_WHITE);
            b.pset(3, 9, rim);
            b.pset(9, 9, rim);
            b.pset(6, 12, lavaOrange, true);
          })
        );
      }

      return {
        rig,
        rootX: 20,
        rootY: h - 9,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      if (pose === "walk1" || pose === "walk2") {
        const s = pose === "walk1" ? 1 : -1;
        return {
          root: { dy: s > 0 ? -1 : 0 },
          torso: { angle: isSide ? f * 0.08 : s * 0.05 },
          leg_l: { angle: isSide ? -s * 0.3 * f : s * 0.22 },
          leg_r: { angle: isSide ? s * 0.3 * f : -s * 0.22 },
          arm_l: { angle: -s * 0.32 },
          forearm_l: { angle: -s * 0.18 },
          arm_r: { angle: s * 0.32 },
          forearm_r: { angle: s * 0.18 },
        };
      }
      if (pose === "windup") {
        return {
          root: { dx: -f * 1, dy: -1 },
          torso: { angle: isSide ? -0.16 * f : -0.06 },
          arm_l: { angle: isSide ? 0.9 * f : 0.85 },
          forearm_l: { angle: isSide ? 0.3 * f : 0.25 },
          arm_r: { angle: isSide ? 0.9 * f : -0.85 },
          forearm_r: { angle: isSide ? 0.3 * f : -0.25 },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          root: { dx: f * 2, dy: 1 },
          torso: { angle: isSide ? 0.22 * f : 0.1 },
          arm_l: { angle: isSide ? -1.05 * f : -0.75 },
          forearm_l: { angle: isSide ? -0.25 * f : -0.2 },
          arm_r: { angle: isSide ? -1.05 * f : 0.75 },
          forearm_r: { angle: isSide ? -0.25 * f : 0.2 },
        };
      }
      if (pose === "recover") {
        return {
          root: { dy: 1 },
          torso: { angle: isSide ? 0.08 * f : 0 },
          arm_l: { angle: isSide ? -0.35 * f : -0.25 },
          arm_r: { angle: isSide ? -0.35 * f : 0.25 },
        };
      }
      return { arm_l: { angle: 0.12 }, arm_r: { angle: -0.12 } };
    }
  );
}

// 14. AMBER WARRIOR (Chiến Binh Hổ Phách — 52x48, grounded Volcanic Crystal Juggernaut + 2H Amber Greathammer)
function makeAmberWarrior(): RiggedEnemySpec {
  const w = 52;
  const h = 48;
  const obsidianRamp = makeRamp("#4e3336", 0.28, 20, 0.08);
  const amberRamp = hueRamp(5, { hue: 38, sat: 0.92, satDrop: 0.1, lightMin: 0.32, lightMax: 0.94, shift: 24 });
  const { lit, shade } = outlinePairFromRamp(obsidianRamp);
  const rim = rampStep(amberRamp, 4);
  const moltenYellow = rgba(255, 232, 82, 255);

  return createMobSpec(
    "amber_warrior",
    w,
    h,
    false,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";
      const z = dirLayerOrder(dir);

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Scorched volcanic mantle
      rig.addBone(
        makeBone("cape", "root", 22, 22, 11, 3, -f * 2, -16, z.capeZ, (b) => {
          drawTatteredCloak(b, 11, 2, 6, 9, 17, obsidianRamp, rampStep(amberRamp, 2), -f);
        })
      );

      // Juggernaut greaves at y = h - 2 (rootY = 32 -> +14)
      for (const side of [-1, 1] as const) {
        const lid = side < 0 ? "leg_l" : "leg_r";
        const sid = side < 0 ? "shin_l" : "shin_r";
        const hx = isSide ? side * 2 : side * 5;
        const flare = isSide ? f : side;
        const lz = isSide ? (side === f ? z.legFrontZ : z.legBackZ) : z.legFrontZ;
        rig.addBone(
          makeBone(lid, "root", 10, 10, 5, 2, hx, 0, lz, (b) => {
            drawLimbCap(b, 5, 2, 5 + flare * 0.5, 7, 2.7, 2.2, obsidianRamp);
          })
        );
        rig.addBone(
          makeBone(sid, lid, 10, 10, 5, 1, flare * 0.5, 6, lz, (b) => {
            drawLimbCap(b, 5, 1, 5 + flare, 7, 2.3, 2.1, obsidianRamp);
            b.rect(3, 1, 4, 2, rampStep(amberRamp, 2)); // Knee-cop!
            b.rect(3 + flare, 6, 4, 2, rampStep(amberRamp, 3));
          })
        );
      }

      // Volcanic Obsidian Cuirass with Amber Reactor Core, tassets & fissures
      rig.addBone(
        makeBone("torso", "root", 22, 20, 11, 16, 0, 0, z.torsoZ, (b) => {
          b.litPoly(
            [
              [3, 4],
              [19, 4],
              [20, 12],
              [16, 16],
              [6, 16],
              [2, 12],
            ],
            obsidianRamp
          );
          b.materialGrain("stone", obsidianRamp, 114, 0.25);
          // Armored obsidian waist fauld & molten trim
          b.litPoly(
            [
              [5, 15],
              [17, 15],
              [19, 19],
              [3, 19],
            ],
            obsidianRamp,
            { bias: -0.1 }
          );
          drawLine(b, 5, 15, 17, 15, rampStep(amberRamp, 3));
          b.crackEtch(355, moltenYellow, 0.89, true);
          if (!isBack) {
            b.ell(11 + f, 10, 2.6, 2.8, moltenYellow, true);
            b.psetEmit(11 + f, 10, U_WHITE);
          } else {
            drawCrystalShard(b, 11, 12, 11, 5, 2.0, amberRamp, U_WHITE);
          }
        })
      );

      // Spiked Volcanic Helm
      rig.addBone(
        makeBone("head", "torso", 18, 16, 9, 13, f * 0.5, -13, z.headZ, (b) => {
          b.litPoly(
            [
              [4, 8],
              [9, 4],
              [14, 8],
              [13, 14],
              [5, 14],
            ],
            obsidianRamp
          );
          drawCrystalShard(b, 5, 7, 2 - f, 1, 1.8, amberRamp, U_WHITE, true);
          drawCrystalShard(b, 13, 7, 16 - f, 1, 1.8, amberRamp, U_WHITE, true);
          if (!isBack) {
            b.rect(6 + f * 2, 10, 6, 2, U_VOID_INK);
            drawFierceEyes(b, dir, 9 + f * 2, 10.5, 2.2, moltenYellow, U_WHITE);
          }
        })
      );

      // Giant Amber-Crystal Pauldrons
      for (const side of [-1, 1] as const) {
        const px = isSide ? side * 3 : side * 8.5;
        const pz = isSide ? (side === f ? 7 : 2) : 6;
        rig.addBone(
          makeBone(side < 0 ? "pauldron_l" : "pauldron_r", "torso", 14, 12, 7, 6, px, -11, pz, (b) => {
            b.litPoly(
              [
                [1, 8],
                [5, 3],
                [10, 3],
                [13, 8],
                [7, 10],
              ],
              obsidianRamp
            );
            drawCrystalShard(b, 7, 5, 7 + side * 4, 0, 2.0, amberRamp, U_WHITE, true);
          })
        );
      }

      // Off-hand bracing arm
      rig.addBone(
        makeBone("arm_l", "torso", 10, 12, 5, 2, isSide ? f * 3 : -8, -10, z.farArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f * 2, 8, 2.2, 1.8, obsidianRamp, rampStep(amberRamp, 3));
        })
      );
      rig.addBone(
        makeBone("forearm_l", "arm_l", 10, 10, 5, 2, f * 2, 6, z.farArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f * 2, 6, 1.8, 1.6, obsidianRamp);
        })
      );

      // Main arm + Colossal 2H Amber Crystal Greathammer
      rig.addBone(
        makeBone("arm_r", "torso", 10, 12, 5, 2, isSide ? -f * 2 : 8, -10, z.nearArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5, 8, 2.4, 1.9, obsidianRamp);
        })
      );
      rig.addBone(
        makeBone("forearm_r", "arm_r", 10, 10, 5, 2, 0, 6, z.nearArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f, 6, 2.0, 1.8, obsidianRamp);
        })
      );
      rig.addBone(
        makeBone("weapon", "forearm_r", 20, 28, 10, 22, f, 4, z.weaponZ, (b) => {
          // Long iron haft
          b.litCap(10, 26, 10, 5, 1.4, 1.2, obsidianRamp);
          // Massive faceted Amber Crystal Anvil Hammer Head!
          b.litPoly(
            [
              [2, 4],
              [5, 1],
              [15, 1],
              [18, 4],
              [17, 10],
              [14, 12],
              [6, 12],
              [3, 10],
            ],
            amberRamp,
            { strip: 0.14, bias: 0.1 }
          );
          drawLine(b, 5, 2, 15, 2, U_WHITE);
          b.crackEtch(399, moltenYellow, 0.85, true);
          b.psetEmit(10, 6, U_WHITE);
        })
      );

      return {
        rig,
        rootX: 26,
        rootY: h - 16,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose) => solveBipedCombatPose(dir, pose, { weaponUpRest: 0.34, sideWeaponRest: 0.5, stride: 0.3 })
  );
}

// =========================================================================
// BIOME 4: RUINS (5 SPECIES)
// =========================================================================

// 15. PRISM GOLEM (Khối Lỗi Cổ Đại — 38x36, floating Relic Sentinel + Detached Stone Crushers)
function makePrismGolem(): RiggedEnemySpec {
  const w = 38;
  const h = 36;
  const slateRamp = makeRamp("#7b82a3", 0.28, 22, 0.04);
  const voidRamp = hueRamp(5, { hue: 274, sat: 0.7, satDrop: 0.15, lightMin: 0.22, lightMax: 0.85, shift: 26 });
  const { lit, shade } = outlinePairFromRamp(slateRamp);
  const rim = U_WHITE;
  const eyePink = rgba(255, 46, 153, 255);
  const runeCyan = rgba(52, 242, 255, 255);

  return createMobSpec(
    "prism_golem",
    w,
    h,
    true,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Fractured Relic Halo behind monolith
      rig.addBone(
        makeBone("halo", "root", 26, 18, 13, 9, -f * 1, -6, isBack ? 6 : 1, (b) => {
          for (let k = 0; k < 10; k++) {
            if (k === 2 || k === 7) continue; // fractured gaps!
            const a = (k / 10) * Math.PI * 2;
            const hx = 13 + Math.cos(a) * 10;
            const hy = 9 + Math.sin(a) * 6;
            b.rect(hx - 1, hy - 1, 2, 2, k % 2 === 0 ? runeCyan : eyePink, true);
          }
        })
      );

      // Runic dangling chains beneath monolith (hovering above shadow)
      rig.addBone(
        makeBone("chains", "root", 14, 10, 7, 2, 0, 5, 2, (b) => {
          drawLine(b, 4, 2, 3, 7, rampStep(slateRamp, 2));
          drawLine(b, 10, 2, 11, 7, rampStep(slateRamp, 2));
          b.psetEmit(3, 6, runeCyan);
          b.psetEmit(11, 6, eyePink);
        })
      );

      // Floating Relic Stone Monolith Carapace + Cyclops Prism Eye
      rig.addBone(
        makeBone("torso", "root", 18, 18, 9, 9, 0, 0, 4, (b) => {
          b.litPoly(
            [
              [9, 1],
              [15, 5],
              [14, 15],
              [4, 15],
              [3, 5],
            ],
            slateRamp,
            { strip: 0.16 }
          );
          b.materialGrain("stone", slateRamp, 115, 0.25);
          b.crackEtch(404, runeCyan, 0.88, true);
          b.glitchTear(405, eyePink, runeCyan, 0.18);
          if (!isBack) {
            const ex = 9 + f * 2;
            b.rect(ex - 3, 7, 6, 3, U_VOID_INK);
            b.ell(ex, 8, 1.8, 1.4, eyePink, true);
            b.psetEmit(ex, 8, U_WHITE);
          } else {
            drawLine(b, 9, 4, 9, 13, rampStep(voidRamp, 3), true);
          }
        })
      );

      // Detached Floating Stone Crusher Gauntlets
      for (const side of [-1, 1] as const) {
        const oid = side < 0 ? "orb_l" : "orb_r";
        const ax = isSide ? (side === f ? f * 6 : -f * 4) : side * 12;
        const oz = isSide ? (side === f ? 7 : 2) : 6;
        rig.addBone(
          makeBone(oid, "root", 10, 12, 5, 6, ax, 0, oz, (b) => {
            b.litPoly(
              [
                [2, 2],
                [8, 2],
                [9, 8],
                [5, 10],
                [1, 8],
              ],
              slateRamp
            );
            b.psetEmit(5, 5, side < 0 ? runeCyan : eyePink);
            drawLine(b, 2, 9, 8, 9, rampStep(voidRamp, 4), true);
          })
        );
      }

      return {
        rig,
        rootX: 19,
        rootY: 18,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      if (pose === "walk1") {
        return {
          root: { dy: -2 },
          halo: { angle: 0.25 },
          orb_l: { dy: -2, dx: 1 },
          orb_r: { dy: 2, dx: -1 },
        };
      }
      if (pose === "walk2") {
        return {
          root: { dy: 1 },
          halo: { angle: -0.25 },
          orb_l: { dy: 2, dx: -1 },
          orb_r: { dy: -2, dx: 1 },
        };
      }
      if (pose === "windup") {
        return {
          root: { dx: -f * 2, dy: -2 },
          torso: { angle: -f * 0.14 },
          halo: { angle: -0.6, scaleX: 1.12, scaleY: 1.12 },
          orb_l: { dx: -f * 3 - 2, dy: -3, angle: -0.45 },
          orb_r: { dx: -f * 3 + 2, dy: -3, angle: 0.45 },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          root: { dx: f * 3, dy: 0 },
          torso: { angle: f * 0.2 },
          halo: { angle: 0.9, scaleX: 1.18, scaleY: 1.18 },
          orb_l: { dx: f * 4 + 2, dy: 2, angle: 0.5 },
          orb_r: { dx: f * 4 - 2, dy: 2, angle: -0.5 },
        };
      }
      if (pose === "recover") {
        return { root: { dy: 1 }, orb_l: { dy: 1 }, orb_r: { dy: 1 } };
      }
      return { root: { dy: -1 }, halo: { angle: 0.1 } };
    }
  );
}

// 16. VOID WRAITH (Bóng Nhiễu — 38x36, floating Glitchborn Scythe-Reaper)
function makeVoidWraith(): RiggedEnemySpec {
  const w = 38;
  const h = 36;
  const shroudRamp = hueRamp(5, { hue: 268, sat: 0.58, satDrop: 0.18, lightMin: 0.1, lightMax: 0.72, shift: 24 });
  const boneRamp = makeRamp("#cfd4e8", 0.25, 16, 0.04);
  const { lit, shade } = outlinePairFromRamp(shroudRamp);
  const rim = rgba(235, 210, 255, 255);
  const glitchPink = rgba(255, 46, 136, 255);
  const glitchCyan = rgba(46, 242, 255, 255);

  return createMobSpec(
    "void_wraith",
    w,
    h,
    true,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";
      const z = dirLayerOrder(dir);

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Torn spectral shroud tail hovering cleanly above shadow
      rig.addBone(
        makeBone("cape", "root", 18, 16, 9, 2, -f * 2, -2, z.capeZ, (b) => {
          drawTatteredCloak(b, 9, 2, 5, 7, 11, shroudRamp, undefined, -f);
          b.glitchTear(505, glitchPink, glitchCyan, 0.24);
        })
      );

      // Gaunt void-ribbed shroud torso
      rig.addBone(
        makeBone("torso", "root", 14, 14, 7, 11, 0, 0, z.torsoZ, (b) => {
          b.litPoly(
            [
              [4, 2],
              [10, 2],
              [12, 11],
              [2, 11],
            ],
            shroudRamp
          );
          b.glitchTear(506, glitchCyan, glitchPink, 0.2);
          if (!isBack) {
            drawLine(b, 7 + f, 4, 7 + f, 9, glitchPink, true);
            b.psetEmit(7 + f, 6, U_WHITE);
          }
        })
      );

      // Peaked Reaper Cowl + Asymmetric Glitch Eyes
      rig.addBone(
        makeBone("head", "torso", 14, 14, 7, 10, f * 1, -9, z.headZ, (b) => {
          b.litPoly(
            [
              [7 - f * 2, 1],
              [11, 5],
              [10, 11],
              [4, 11],
              [3, 5],
            ],
            shroudRamp
          );
          if (!isBack) {
            b.ell(7 + f * 1.5, 8, 2.5, 2.2, U_VOID_INK);
            b.psetEmit(6 + f * 1.5, 8, glitchCyan);
            b.psetEmit(8 + f * 1.5, 8, glitchPink);
          }
        })
      );

      // Skeletal glitch claw arm
      rig.addBone(
        makeBone("arm_l", "torso", 10, 10, 5, 2, isSide ? f * 3 : -5, -7, z.farArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f * 2, 7, 1.5, 0.9, boneRamp);
          b.psetEmit(5 + f * 2, 7, glitchCyan);
        })
      );
      rig.addBone(makeBone("forearm_l", "arm_l", 4, 4, 2, 2, f * 2, 5, z.farArmZ, () => {}));

      // Reaping arm + Curved Void Glitch Scythe!
      rig.addBone(
        makeBone("arm_r", "torso", 10, 10, 5, 2, isSide ? -f * 2 : 5, -7, z.nearArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5, 7, 1.5, 1.0, shroudRamp);
        })
      );
      rig.addBone(
        makeBone("forearm_r", "arm_r", 8, 8, 4, 2, 0, 5, z.nearArmZ, (b) => {
          drawLimbCap(b, 4, 2, 4 + f, 5, 1.2, 1.0, boneRamp);
        })
      );
      rig.addBone(
        makeBone("weapon", "forearm_r", 18, 22, 7, 16, f, 3, z.weaponZ, (b) => {
          const bSide = dir === "front" ? -1 : f || 1;
          // Scythe pole
          b.litCap(7, 20, 7, 4, 1.0, 0.9, boneRamp);
          // Wicked curved crescent Void Scythe blade
          b.litPoly(
            [
              [7, 4],
              [7 + bSide * 8, 2],
              [7 + bSide * 9, 7],
              [7 + bSide * 4, 7],
            ],
            boneRamp,
            { bias: 0.14 }
          );
          drawLine(b, 7 + bSide * 8, 2, 7 + bSide * 9, 7, glitchPink, true);
          b.psetEmit(7 + bSide * 8, 3, U_WHITE);
          b.psetEmit(7 + bSide * 9, 7, glitchCyan);
        })
      );

      return {
        rig,
        rootX: 19,
        rootY: 19,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose): RigPose => {
      const base = solveBipedCombatPose(dir, pose, { weaponUpRest: 0.35, sideWeaponRest: 0.55 });
      return {
        ...base,
        root: { ...(base.root ?? {}), dy: (base.root?.dy ?? 0) + (pose === "walk1" ? -1 : pose === "idle" ? -1 : 0) },
      };
    }
  );
}

// 17. NULL KNIGHT (Hiệp Sĩ Vô Sắc — 48x46, grounded Bleached Executioner Knight + Serrated Null Greatsword)
function makeNullKnight(): RiggedEnemySpec {
  const w = 48;
  const h = 46;
  const bonePlate = makeRamp("#bfc5dc", 0.28, 16, 0.04);
  const voidCloth = hueRamp(5, { hue: 266, sat: 0.55, satDrop: 0.18, lightMin: 0.1, lightMax: 0.65, shift: 24 });
  const { lit, shade } = outlinePairFromRamp(bonePlate);
  const rim = U_WHITE;
  const glitchPink = rgba(255, 46, 153, 255);
  const glitchCyan = rgba(46, 242, 255, 255);

  return createMobSpec(
    "null_knight",
    w,
    h,
    false,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";
      const z = dirLayerOrder(dir);

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Tattered void-slate executioner cape with glitch tears
      rig.addBone(
        makeBone("cape", "root", 20, 22, 10, 3, -f * 2, -16, z.capeZ, (b) => {
          drawTatteredCloak(b, 10, 2, 6, 8, 17, voidCloth, rampStep(bonePlate, 3), -f);
          b.glitchTear(601, glitchPink, glitchCyan, 0.16);
        })
      );

      // Gothic bone-plate greaves at y = h - 2 (rootY = 30 -> +14)
      for (const side of [-1, 1] as const) {
        const lid = side < 0 ? "leg_l" : "leg_r";
        const sid = side < 0 ? "shin_l" : "shin_r";
        const hx = isSide ? side * 2 : side * 4.5;
        const flare = isSide ? f : side;
        const lz = isSide ? (side === f ? z.legFrontZ : z.legBackZ) : z.legFrontZ;
        rig.addBone(
          makeBone(lid, "root", 10, 10, 5, 2, hx, 0, lz, (b) => {
            drawLimbCap(b, 5, 2, 5 + flare * 0.5, 7, 2.3, 1.9, voidCloth);
          })
        );
        rig.addBone(
          makeBone(sid, lid, 10, 10, 5, 1, flare * 0.5, 6, lz, (b) => {
            drawLimbCap(b, 5, 1, 5 + flare, 7, 2.0, 1.8, bonePlate);
            b.rect(3, 1, 4, 2, rampStep(bonePlate, 4)); // Gothic knee-cop!
            b.rect(3 + flare, 6, 4, 2, rampStep(bonePlate, 1));
          })
        );
      }

      // Gothic executioner plate torso + spiked surcoat tassets
      rig.addBone(
        makeBone("torso", "root", 20, 18, 10, 15, 0, 0, z.torsoZ, (b) => {
          b.litPoly(
            [
              [4, 3],
              [16, 3],
              [17, 10],
              [13, 15],
              [7, 15],
              [3, 10],
            ],
            bonePlate
          );
          b.materialGrain("metal", bonePlate, 117, 0.24);
          b.litPoly(
            [
              [5, 14],
              [15, 14],
              [17, 18],
              [10, 17],
              [3, 18],
            ],
            voidCloth
          );
          b.glitchTear(602, glitchCyan, glitchPink, 0.14);
          if (!isBack) {
            drawLine(b, 10 + f, 5, 10 + f, 14, U_VOID_INK);
            b.psetEmit(10 + f, 9, glitchPink);
          }
        })
      );

      // Pointed Executioner Sallet Helm
      rig.addBone(
        makeBone("head", "torso", 16, 16, 8, 12, f * 0.5, -13, z.headZ, (b) => {
          b.litPoly(
            [
              [8 - f * 2, 2],
              [13, 7],
              [12, 13],
              [4, 13],
              [3, 7],
            ],
            bonePlate
          );
          if (!isBack) {
            b.rect(5 + f * 2, 9, 6, 2, U_VOID_INK);
            drawFierceEyes(b, dir, 8 + f * 2, 9.5, 2.0, glitchPink, U_WHITE);
          }
        })
      );

      // Asymmetric jagged bone pauldrons
      for (const side of [-1, 1] as const) {
        const px = isSide ? side * 3 : side * 7.5;
        const pz = isSide ? (side === f ? 7 : 2) : 6;
        rig.addBone(
          makeBone(side < 0 ? "pauldron_l" : "pauldron_r", "torso", 12, 12, 6, 6, px, -11, pz, (b) => {
            b.litPoly(
              [
                [1, 7],
                [6, 2],
                [11, 5],
                [9, 9],
                [3, 9],
              ],
              bonePlate
            );
            b.pset(6 + side * 3, 2, U_WHITE);
          })
        );
      }

      // Clawed offhand gauntlet
      rig.addBone(
        makeBone("arm_l", "torso", 10, 12, 5, 2, isSide ? f * 3 : -7.5, -10, z.farArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f * 2, 8, 1.9, 1.5, bonePlate);
        })
      );
      rig.addBone(
        makeBone("forearm_l", "arm_l", 8, 8, 4, 2, f * 2, 6, z.farArmZ, (b) => {
          drawLimbCap(b, 4, 2, 4 + f * 2, 5, 1.5, 1.2, voidCloth);
          b.psetEmit(4 + f * 2, 5, glitchCyan);
        })
      );

      // Main arm + Serrated Null Greatsword!
      rig.addBone(
        makeBone("arm_r", "torso", 10, 12, 5, 2, isSide ? -f * 2 : 7.5, -10, z.nearArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5, 8, 2.0, 1.6, bonePlate);
        })
      );
      rig.addBone(
        makeBone("forearm_r", "arm_r", 10, 10, 5, 2, 0, 6, z.nearArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f, 6, 1.6, 1.4, bonePlate);
        })
      );
      rig.addBone(
        makeBone("weapon", "forearm_r", 14, 28, 7, 23, f, 4, z.weaponZ, (b) => {
          // Crossguard
          b.rect(4, 19, 6, 2, rampStep(voidCloth, 2));
          b.litCap(7, 25, 7, 20, 1.1, 1.0, voidCloth);
          // Broad serrated Null Greatsword blade
          b.litPoly(
            [
              [5, 19],
              [5, 13],
              [4, 10],
              [5, 7],
              [4, 4],
              [7, 0],
              [10, 4],
              [9, 19],
            ],
            bonePlate,
            { strip: 0.14, bias: 0.1 }
          );
          drawLine(b, 7, 1, 7, 18, U_WHITE);
          b.glitchTear(610, glitchPink, glitchCyan, 0.25);
        })
      );

      return {
        rig,
        rootX: 24,
        rootY: h - 16,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
      };
    },
    (dir, pose) => solveBipedCombatPose(dir, pose, { weaponUpRest: 0.3, sideWeaponRest: 0.56, stride: 0.34 })
  );
}

// 18. VOID GATEKEEPER (Kẻ Gác Cổng Hư Vô — 54x50, floating Elite Archon before Spiked Void Gate Halo)
function makeVoidGatekeeper(): RiggedEnemySpec {
  const w = 54;
  const h = 50;
  const ivoryRamp = makeRamp("#c8cae6", 0.26, 18, 0.04);
  const voidRamp = hueRamp(5, { hue: 274, sat: 0.72, satDrop: 0.16, lightMin: 0.12, lightMax: 0.78, shift: 26 });
  const { lit, shade } = outlinePairFromRamp(voidRamp);
  const rim = U_WHITE;
  const gatePink = rgba(255, 52, 168, 255);
  const gateCyan = rgba(52, 244, 255, 255);

  return createMobSpec(
    "void_gatekeeper",
    w,
    h,
    true,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";
      const z = dirLayerOrder(dir);

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Massive Spinning Spiked Void Gate Halo behind Archon!
      rig.addBone(
        makeBone("halo", "root", 38, 38, 19, 19, -f * 1, -10, isBack ? 5 : 1, (b) => {
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            const ix = 19 + Math.cos(a) * 11;
            const iy = 19 + Math.sin(a) * 11;
            const ox = 19 + Math.cos(a) * 17;
            const oy = 19 + Math.sin(a) * 17;
            drawCrystalShard(b, ix, iy, ox, oy, 2.0, voidRamp, k % 2 === 0 ? gatePink : gateCyan, true);
          }
          // Inner segmented rune ring
          for (let k = 0; k < 24; k++) {
            const a = (k / 24) * Math.PI * 2;
            b.psetEmit(19 + Math.cos(a) * 12, 19 + Math.sin(a) * 12, k % 3 === 0 ? U_WHITE : gatePink);
          }
        })
      );

      // Floating layered Archon robe vestments (hovering ~5px above y = h)
      rig.addBone(
        makeBone("robe", "root", 22, 20, 11, 2, -f, -4, z.capeZ, (b) => {
          drawTatteredCloak(b, 11, 2, 6, 9, 15, voidRamp, rampStep(ivoryRamp, 3), -f);
          b.glitchTear(701, gatePink, gateCyan, 0.16);
        })
      );

      // Ornate ivory-ribbed Archon torso + Void Singularity Core (sculpted tapered cuirass)
      rig.addBone(
        makeBone("torso", "root", 20, 18, 10, 15, 0, 0, z.torsoZ, (b) => {
          b.litPoly(
            [
              [2, 4],
              [10, 2],
              [18, 4],
              [14, 15],
              [10, 17],
              [6, 15],
            ],
            ivoryRamp
          );
          b.materialGrain("metal", ivoryRamp, 118, 0.22);
          if (!isBack) {
            b.ell(10 + f, 9, 2.8, 3.0, U_VOID_INK);
            b.ell(10 + f, 9, 1.8, 2.0, gatePink, true);
            b.psetEmit(10 + f, 9, U_WHITE);
          } else {
            drawLine(b, 10, 4, 10, 15, rampStep(voidRamp, 3), true);
          }
        })
      );

      // Tall Miter Horned Archon Mask with triple glowing eyes
      rig.addBone(
        makeBone("head", "torso", 18, 18, 9, 14, f * 0.5, -13, z.headZ, (b) => {
          b.litPoly(
            [
              [9, 2],
              [14, 8],
              [12, 15],
              [6, 15],
              [4, 8],
            ],
            ivoryRamp
          );
          drawCrystalShard(b, 5, 7, 2 - f, 0, 1.6, voidRamp, gateCyan, true);
          drawCrystalShard(b, 13, 7, 16 - f, 0, 1.6, voidRamp, gatePink, true);
          if (!isBack) {
            drawFierceEyes(b, dir, 9 + f * 1.5, 10, 2.3, gatePink, U_WHITE);
            b.psetEmit(9 + f * 1.5, 7, gateCyan); // 3rd Archon brow eye!
          }
        })
      );

      // Sweeping rune-sleeved casting arms
      for (const side of [-1, 1] as const) {
        const aid = side < 0 ? "arm_l" : "arm_r";
        const fid = side < 0 ? "forearm_l" : "forearm_r";
        const ax = isSide ? side * 3 : side * 8;
        const az = isSide ? (side === f ? 7 : 2) : 6;
        rig.addBone(
          makeBone(aid, "torso", 10, 12, 5, 2, ax, -10, az, (b) => {
            drawLimbCap(b, 5, 2, 5, 8, 2.1, 1.6, voidRamp, rampStep(ivoryRamp, 3));
          })
        );
        rig.addBone(
          makeBone(fid, aid, 10, 12, 5, 2, 0, 6, az + 1, (b) => {
            drawLimbCap(b, 5, 2, 5 + f * 2, 8, 1.6, 1.1, ivoryRamp);
            b.psetEmit(5 + f * 2, 8, side < 0 ? gateCyan : gatePink);
          })
        );
      }

      return {
        rig,
        rootX: 27,
        rootY: 31,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
        keepFloating: true,
      };
    },
    (dir, pose): RigPose => {
      const f = facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      if (pose === "walk1") {
        return {
          root: { dy: -2 },
          halo: { angle: 0.2 },
          arm_l: { angle: 0.2 },
          arm_r: { angle: -0.2 },
        };
      }
      if (pose === "walk2") {
        return {
          root: { dy: 1 },
          halo: { angle: 0.4 },
          arm_l: { angle: -0.2 },
          arm_r: { angle: 0.2 },
        };
      }
      if (pose === "windup") {
        return {
          root: { dx: -f * 2, dy: -2 },
          torso: { angle: isSide ? -0.16 * f : 0 },
          halo: { angle: -0.35, scaleX: 1.12, scaleY: 1.12 },
          arm_l: { angle: isSide ? 0.9 * f : 0.95 },
          arm_r: { angle: isSide ? 0.9 * f : -0.95 },
        };
      }
      if (pose === "atk" || pose === "slam") {
        return {
          root: { dx: f * 2, dy: 0 },
          torso: { angle: isSide ? 0.2 * f : 0 },
          halo: { angle: 0.65, scaleX: 1.16, scaleY: 1.16 },
          arm_l: { angle: isSide ? -1.1 * f : -0.75 },
          forearm_l: { angle: isSide ? -0.2 * f : -0.25 },
          arm_r: { angle: isSide ? -1.1 * f : 0.75 },
          forearm_r: { angle: isSide ? -0.2 * f : 0.25 },
        };
      }
      if (pose === "recover") {
        return {
          root: { dy: 1 },
          halo: { angle: 0.8 },
          arm_l: { angle: 0.35 },
          arm_r: { angle: -0.35 },
        };
      }
      return { root: { dy: -1 }, halo: { angle: 0.08 } };
    }
  );
}

// 19. CHRONO ARBITER (Phán Quan Thời Không — 52x48, floating Elite Astral Clockwork Inquisitor + 12h Halo + Hourglass Scythe)
function makeChronoArbiter(): RiggedEnemySpec {
  const w = 52;
  const h = 48;
  const astralRamp = hueRamp(5, { hue: 256, sat: 0.56, satDrop: 0.16, lightMin: 0.12, lightMax: 0.7, shift: 24 });
  const brassRamp = makeRamp("#c29242", 0.28, 22, 0.12);
  const { lit, shade } = outlinePairFromRamp(astralRamp);
  const rim = rampStep(brassRamp, 4);
  const chronoPink = rgba(255, 52, 178, 255);
  const chronoCyan = rgba(52, 245, 255, 255);

  return createMobSpec(
    "chrono_arbiter",
    w,
    h,
    true,
    (dir) => {
      const rig = new SkeletonRig();
      const f = dir === "front" || dir === "back" ? 0 : facingSign(dir);
      const isSide = dir === "left" || dir === "right";
      const isBack = dir === "back";
      const z = dirLayerOrder(dir);

      rig.addBone(makeBone("root", null, 2, 2, 1, 1, 0, 0, 0, () => {}));

      // Broken 12-hour Clockwork Astrolabe Halo behind shoulders!
      rig.addBone(
        makeBone("halo", "root", 36, 36, 18, 18, -f * 1, -11, isBack ? 5 : 1, (b) => {
          // Connected fractured brass astrolabe ring arc (skips broken 1 & 7 o'clock quadrants!)
          for (let deg = 0; deg < 36; deg++) {
            if ((deg >= 2 && deg <= 5) || (deg >= 20 && deg <= 23)) continue;
            const a0 = (deg / 36) * Math.PI * 2;
            const a1 = ((deg + 1) / 36) * Math.PI * 2;
            drawLine(
              b,
              18 + Math.cos(a0) * 13,
              18 + Math.sin(a0) * 13,
              18 + Math.cos(a1) * 13,
              18 + Math.sin(a1) * 13,
              rampStep(brassRamp, 1)
            );
          }
          for (let k = 0; k < 12; k++) {
            if (k === 1 || k === 7) continue; // broken 12h clockwork halo fractures!
            const a = (k / 12) * Math.PI * 2;
            const x0 = 18 + Math.cos(a) * 11;
            const y0 = 18 + Math.sin(a) * 11;
            const x1 = 18 + Math.cos(a) * 15;
            const y1 = 18 + Math.sin(a) * 15;
            drawLine(b, x0, y0, x1, y1, k % 3 === 0 ? U_WHITE : rampStep(brassRamp, 3), k % 3 === 0);
          }
          // Skewed golden clock hands
          drawLine(b, 18, 18, 18, 7, rampStep(brassRamp, 4));
          drawLine(b, 18, 18, 26, 22, chronoCyan, true);
        })
      );

      // Split temporal inquisitor coattails hovering cleanly above shadow
      rig.addBone(
        makeBone("cape", "root", 22, 18, 11, 2, -f * 1, -4, z.capeZ, (b) => {
          drawTatteredCloak(b, 11, 2, 6, 9, 13, astralRamp, rampStep(brassRamp, 3), -f);
        })
      );

      // Clockwork-ribbed Inquisitor Torso + Temporal Hourglass Core
      rig.addBone(
        makeBone("torso", "root", 20, 18, 10, 15, 0, 0, z.torsoZ, (b) => {
          b.litPoly(
            [
              [4, 3],
              [16, 3],
              [15, 16],
              [5, 16],
            ],
            astralRamp
          );
          b.materialGrain("cloth", astralRamp, 119, 0.22);
          drawLine(b, 4, 6, 16, 6, rampStep(brassRamp, 3));
          if (!isBack) {
            // Glowing hourglass on chest
            const hx = 10 + f;
            b.litPoly(
              [
                [hx - 2, 7],
                [hx + 2, 7],
                [hx, 10],
              ],
              brassRamp
            );
            b.litPoly(
              [
                [hx, 10],
                [hx + 2, 13],
                [hx - 2, 13],
              ],
              brassRamp
            );
            b.psetEmit(hx, 9, chronoCyan);
            b.psetEmit(hx, 11, chronoPink);
          }
        })
      );

      // Sculpted Astrolabe Mask + Tall Inquisitor Hood
      rig.addBone(
        makeBone("head", "torso", 16, 16, 8, 12, f * 0.5, -13, z.headZ, (b) => {
          b.litPoly(
            [
              [8 - f, 1],
              [13, 6],
              [12, 13],
              [4, 13],
              [3, 6],
            ],
            astralRamp
          );
          if (!isBack) {
            b.litEll(8 + f * 1.5, 9, 3.2, 3.4, brassRamp);
            drawLine(b, 8 + f * 1.5, 6, 8 + f * 1.5, 12, U_VOID_INK);
            b.psetEmit(7 + f * 1.5, 9, chronoCyan);
            b.psetEmit(9 + f * 1.5, 9, chronoPink);
          }
        })
      );

      // Left astrolabe-casting hand
      rig.addBone(
        makeBone("arm_l", "torso", 10, 12, 5, 2, isSide ? f * 3 : -7.5, -10, z.farArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f * 2, 8, 1.8, 1.3, astralRamp, rampStep(brassRamp, 3));
          b.psetEmit(5 + f * 2, 8, chronoCyan);
        })
      );
      rig.addBone(makeBone("forearm_l", "arm_l", 4, 4, 2, 2, f * 2, 6, z.farArmZ, () => {}));

      // Right arm + Colossal Hourglass Scythe
      rig.addBone(
        makeBone("arm_r", "torso", 10, 12, 5, 2, isSide ? -f * 2 : 7.5, -10, z.nearArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5, 8, 1.9, 1.4, astralRamp);
        })
      );
      rig.addBone(
        makeBone("forearm_r", "arm_r", 10, 10, 5, 2, 0, 6, z.nearArmZ, (b) => {
          drawLimbCap(b, 5, 2, 5 + f, 6, 1.5, 1.3, brassRamp);
        })
      );
      rig.addBone(
        makeBone("weapon", "forearm_r", 20, 28, 8, 22, f, 4, z.weaponZ, (b) => {
          const bSide = dir === "front" ? -1 : f || 1;
          // Ornate brass pole
          b.litCap(8, 26, 8, 5, 1.1, 1.0, brassRamp);
          // Glowing hourglass chamber near scythe neck
          b.ell(8, 8, 2.2, 2.8, U_VOID_INK);
          b.psetEmit(8, 7, chronoCyan);
          b.psetEmit(8, 9, chronoPink);
          // Sweeping temporal crescent scythe blade
          b.litPoly(
            [
              [8, 5],
              [8 + bSide * 9, 1],
              [8 + bSide * 10, 6],
              [8 + bSide * 4, 8],
            ],
            brassRamp,
            { bias: 0.14 }
          );
          drawLine(b, 8 + bSide * 9, 1, 8 + bSide * 10, 6, U_WHITE, true);
          b.psetEmit(8 + bSide * 9, 4, chronoPink);
        })
      );

      return {
        rig,
        rootX: 26,
        rootY: 30,
        litOutline: lit,
        shadeOutline: shade,
        rimHighlight: rim,
        keepFloating: true,
      };
    },
    (dir, pose): RigPose => {
      const base = solveBipedCombatPose(dir, pose, { weaponUpRest: 0.3, sideWeaponRest: 0.56 });
      const haloAngle =
        pose === "windup"
          ? -0.35
          : pose === "atk" || pose === "slam"
            ? 0.75
            : pose === "walk1"
              ? 0.25
              : pose === "walk2"
                ? 0.5
                : 0.1;
      return {
        ...base,
        root: { ...(base.root ?? {}), dy: (base.root?.dy ?? 0) + (pose === "idle" ? -1 : 0) },
        halo: { angle: haloAngle },
      };
    }
  );
}

// =========================================================================
// EXPORTED REGISTRY (ALL 19 REGULAR & ELITE MINI-BOSS MONSTERS)
// =========================================================================

export const MOB_RIG_SPECS: Record<string, RiggedEnemySpec> = {
  // Meadow (5)
  null_slime: makeNullSlime(),
  ash_hopper: makeAshHopper(),
  thorn_archer: makeThornArcher(),
  zephyr_moth: makeZephyrMoth(),
  root_golem: makeRootGolem(),
  // Quartz (5)
  static_imp: makeStaticImp(),
  bleach_hound: makeBleachHound(),
  quartz_stalker: makeQuartzStalker(),
  prism_arachnid: makePrismArachnid(),
  quartz_knight: makeQuartzKnight(),
  // Amber (4)
  amber_beetle: makeAmberBeetle(),
  cinder_imp: makeCinderImp(),
  amber_crucible: makeAmberCrucible(),
  amber_warrior: makeAmberWarrior(),
  // Ruins (5)
  prism_golem: makePrismGolem(),
  void_wraith: makeVoidWraith(),
  null_knight: makeNullKnight(),
  void_gatekeeper: makeVoidGatekeeper(),
  chrono_arbiter: makeChronoArbiter(),
};
