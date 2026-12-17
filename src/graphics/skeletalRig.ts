import {
  band,
  clamp,
  hash2i,
  lerp,
  mixU32,
  PixelBuf,
  rgba,
  u32ToHsl,
} from "./pixelCraft";

/**
 * PIXTEL — Hierarchical 2D Pixel Skeletal Rigging Engine (Wave 4)
 *
 * Implements parent->child anatomical bone transforms with joint sockets,
 * 4-5 band directional pixel shading, magma/stone vein etching, glitch tears,
 * nearest-neighbor rotation composition, top-left rim lighting, and post-composition
 * 1px dark selective outline (`selout`) so rotated limbs NEVER split or blur.
 */

export type RigFacingDir = "front" | "right" | "left" | "back";
export type RigAttackStyle = "cleave" | "thrust" | "slam" | "shoot" | "cast";
export type RigAttackBeat = "windup" | "atk" | "recover";

export class PartBuf {
  readonly w: number;
  readonly h: number;
  readonly px: Uint32Array;
  readonly emit: Uint32Array;

  constructor(w: number, h: number) {
    this.w = Math.max(1, Math.round(w));
    this.h = Math.max(1, Math.round(h));
    this.px = new Uint32Array(this.w * this.h);
    this.emit = new Uint32Array(this.w * this.h);
  }

  pset(x: number, y: number, col: number, emissive = false): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const a = (col >>> 24) & 255;
    if (a === 0) return;
    const idx = iy * this.w + ix;
    if (a === 255) {
      this.px[idx] = col;
    } else {
      const dst = this.px[idx];
      const da = (dst >>> 24) & 255;
      if (da === 0) {
        this.px[idx] = col;
      } else {
        const alpha = a / 255;
        const inv = 1 - alpha;
        const r = Math.round((col & 255) * alpha + (dst & 255) * inv);
        const g = Math.round(((col >>> 8) & 255) * alpha + ((dst >>> 8) & 255) * inv);
        const b = Math.round(((col >>> 16) & 255) * alpha + ((dst >>> 16) & 255) * inv);
        const oa = Math.min(255, Math.round(a + da * inv));
        this.px[idx] = rgba(r, g, b, oa);
      }
    }
    if (emissive) {
      this.emit[idx] = col | 0xff000000;
    }
  }

  psetEmit(x: number, y: number, col: number): void {
    this.pset(x, y, col, true);
  }

  rect(x: number, y: number, w: number, h: number, col: number, emissive = false): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w));
    const y1 = Math.min(this.h, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.pset(px, py, col, emissive);
      }
    }
  }

  litRect(
    x: number,
    y: number,
    w: number,
    h: number,
    ramp: Uint32Array,
    strip = 0.16,
    emissive = false
  ): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w));
    const y1 = Math.min(this.h, Math.round(y + h));
    const bw = Math.max(1, x1 - x0);
    const bh = Math.max(1, y1 - y0);
    for (let py = y0; py < y1; py++) {
      const ny = ((py - y0) / bh) * 2 - 1;
      for (let px = x0; px < x1; px++) {
        const nx = ((px - x0) / bw) * 2 - 1;
        const ndl = clamp(0.52 + (-0.58 * nx - 0.68 * ny) * 0.48);
        this.pset(px, py, ramp[band(ndl, ramp.length, px, py, strip)], emissive);
      }
    }
  }

  ell(cx: number, cy: number, rx: number, ry: number, col: number, emissive = false): void {
    const rrx = Math.max(0.5, rx);
    const rry = Math.max(0.5, ry);
    const x0 = Math.max(0, Math.floor(cx - rrx - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rrx + 1));
    const y0 = Math.max(0, Math.floor(cy - rry - 1));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + rry + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / rrx;
        const dy = (y + 0.5 - cy) / rry;
        if (dx * dx + dy * dy <= 1) {
          this.pset(x, y, col, emissive);
        }
      }
    }
  }

  litEll(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    ramp: Uint32Array,
    opts: { strip?: number; lightX?: number; lightY?: number; bias?: number; emissive?: boolean } = {}
  ): void {
    const rrx = Math.max(0.6, rx);
    const rry = Math.max(0.6, ry);
    const strip = opts.strip ?? 0.2;
    const lx = opts.lightX ?? -0.62;
    const ly = opts.lightY ?? -0.68;
    const bias = opts.bias ?? 0.08;
    const x0 = Math.max(0, Math.floor(cx - rrx - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rrx + 1));
    const y0 = Math.max(0, Math.floor(cy - rry - 1));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + rry + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x + 0.5 - cx) / rrx;
        const ny = (y + 0.5 - cy) / rry;
        const r2 = nx * nx + ny * ny;
        if (r2 > 1) continue;
        const nz = Math.sqrt(Math.max(0, 1 - r2));
        const ndl = clamp(0.44 + bias + (nx * lx + ny * ly + nz * 0.42) * 0.56);
        this.pset(x, y, ramp[band(ndl, ramp.length, x, y, strip)], opts.emissive ?? false);
      }
    }
  }

  litCap(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    ra: number,
    rb: number,
    ramp: Uint32Array,
    strip = 0.18,
    emissive = false
  ): void {
    const rMax = Math.max(ra, rb);
    const minX = Math.max(0, Math.floor(Math.min(ax, bx) - rMax - 1));
    const maxX = Math.min(this.w - 1, Math.ceil(Math.max(ax, bx) + rMax + 1));
    const minY = Math.max(0, Math.floor(Math.min(ay, by) - rMax - 1));
    const maxY = Math.min(this.h - 1, Math.ceil(Math.max(ay, by) + rMax + 1));
    const abx = bx - ax;
    const aby = by - ay;
    const abLen2 = abx * abx + aby * aby || 1;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5 - ax;
        const py = y + 0.5 - ay;
        const h = clamp((px * abx + py * aby) / abLen2);
        const r = Math.max(0.4, lerp(ra, rb, h));
        const dx = px - abx * h;
        const dy = py - aby * h;
        const d2 = dx * dx + dy * dy;
        if (d2 > r * r) continue;
        const nx = dx / r;
        const ny = dy / r;
        const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, d2 / (r * r))));
        const ndl = clamp(0.46 + (-0.6 * nx - 0.65 * ny + 0.45 * nz) * 0.54);
        this.pset(x, y, ramp[band(ndl, ramp.length, x, y, strip)], emissive);
      }
    }
  }

  litPoly(
    pts: readonly (readonly [number, number])[],
    ramp: Uint32Array,
    opts: { strip?: number; emissive?: boolean; bias?: number } = {}
  ): void {
    if (pts.length < 3) return;
    let minX = this.w;
    let maxX = -1;
    let minY = this.h;
    let maxY = -1;
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const x0 = Math.max(0, Math.floor(minX));
    const x1 = Math.min(this.w - 1, Math.ceil(maxX));
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.h - 1, Math.ceil(maxY));
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const hw = Math.max(1, (maxX - minX) * 0.5);
    const hh = Math.max(1, (maxY - minY) * 0.5);
    const strip = opts.strip ?? 0.18;
    const bias = opts.bias ?? 0.08;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const xi = pts[i][0];
          const yi = pts[i][1];
          const xj = pts[j][0];
          const yj = pts[j][1];
          const intersect =
            yi > py !== yj > py &&
            px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-6) + xi;
          if (intersect) inside = !inside;
        }
        if (!inside) continue;
        const nx = clamp((px - cx) / hw, -1, 1);
        const ny = clamp((py - cy) / hh, -1, 1);
        const ndl = clamp(0.5 + bias + (-0.58 * nx - 0.68 * ny) * 0.45);
        this.pset(x, y, ramp[band(ndl, ramp.length, x, y, strip)], opts.emissive ?? false);
      }
    }
  }

  /** Etches jagged emissive or shadow cracks inside already solid pixels. */
  crackEtch(seed: number, veinCol: number, threshold = 0.86, emissive = true): void {
    for (let y = 1; y < this.h - 1; y++) {
      for (let x = 1; x < this.w - 1; x++) {
        const idx = y * this.w + x;
        if ((this.px[idx] >>> 24) < 180) continue;
        const n = hash2i(Math.floor(x / 2), Math.floor(y / 2), seed);
        const n2 = hash2i(x, y, seed + 77);
        if (n > threshold && n2 > 0.52) {
          this.pset(x, y, veinCol, emissive);
        }
      }
    }
  }

  /**
   * Applies crisp 16-bit material micro-texture dithering strictly inside existing solid
   * non-emissive pixels (zero silhouette or alpha alteration).
   */
  materialGrain(
    kind: "stone" | "bark" | "chitin" | "metal" | "crystal" | "cloth",
    ramp: Uint32Array,
    seed: number,
    strength = 0.24
  ): void {
    if (ramp.length < 2) return;
    const darkCol = ramp[0];
    const brightCol = ramp[ramp.length - 1];
    const midHiCol = ramp[Math.min(ramp.length - 1, Math.max(1, ramp.length - 2))];
    const amt = clamp(strength, 0.05, 0.45);

    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const idx = y * this.w + x;
        const cur = this.px[idx];
        if ((cur >>> 24) < 180 || this.emit[idx]) continue;

        if (kind === "stone") {
          const cell = hash2i(x >> 1, y >> 1, seed);
          const fine = hash2i(x, y, seed + 41);
          if (cell < 0.22 && fine > 0.42) {
            this.px[idx] = mixU32(cur, darkCol, amt * 1.15);
          } else if (cell > 0.8 && fine > 0.55) {
            this.px[idx] = mixU32(cur, midHiCol, amt * 0.9);
          }
        } else if (kind === "bark") {
          const furrow = hash2i(x, y >> 2, seed);
          const knot = hash2i(x >> 1, y >> 1, seed + 29);
          if (furrow < 0.26 || (knot < 0.14 && ((x + y) & 1) === 0)) {
            this.px[idx] = mixU32(cur, darkCol, amt * 1.2);
          } else if (furrow > 0.82 && (y & 1) === 0) {
            this.px[idx] = mixU32(cur, midHiCol, amt * 0.85);
          }
        } else if (kind === "chitin") {
          const ridge = (y + ((x >> 1) & 1)) % 3 === 0;
          const sheen = ((x + y) % 5 === 0) && hash2i(x, y, seed) > 0.52;
          if (ridge && hash2i(x >> 1, y, seed + 13) > 0.45) {
            this.px[idx] = mixU32(cur, darkCol, amt * 0.95);
          } else if (sheen) {
            this.px[idx] = mixU32(cur, brightCol, amt * 1.05);
          }
        } else if (kind === "metal") {
          const diag = (x + y) & 3;
          const plate = hash2i(x >> 1, y >> 1, seed);
          if (diag === 0 && plate > 0.45) {
            this.px[idx] = mixU32(cur, brightCol, amt * 1.05);
          } else if (diag === 2 && plate < 0.28) {
            this.px[idx] = mixU32(cur, darkCol, amt * 0.95);
          }
        } else if (kind === "crystal") {
          const facet = ((x * 2 - y) & 7);
          if (facet === 0 || facet === 1) {
            this.px[idx] = mixU32(cur, brightCol, amt * 1.15);
          } else if (facet === 4 && hash2i(x, y, seed) > 0.4) {
            this.px[idx] = mixU32(cur, darkCol, amt * 0.95);
          }
        } else {
          // cloth weave & drape fold stippling
          const weave = ((x ^ y) & 1) === 0;
          const fold = hash2i(x >> 1, y >> 2, seed);
          if (weave && fold < 0.34) {
            this.px[idx] = mixU32(cur, darkCol, amt * 0.85);
          } else if (!weave && fold > 0.76) {
            this.px[idx] = mixU32(cur, midHiCol, amt * 0.72);
          }
        }
      }
    }
  }

  /** Applies horizontal chromatic/glitch scan tears for Void/Glitchborn entities. */
  glitchTear(seed: number, glitchA: number, glitchB: number, rowProb = 0.16): void {
    for (let y = 1; y < this.h - 1; y++) {
      if (hash2i(0, y, seed) > rowProb) continue;
      const shift = hash2i(1, y, seed + 19) > 0.5 ? 1 : -1;
      const col = hash2i(2, y, seed + 37) > 0.5 ? glitchA : glitchB;
      for (let x = 0; x < this.w; x++) {
        const idx = y * this.w + x;
        if ((this.px[idx] >>> 24) > 180 && hash2i(x, y, seed + 91) > 0.65) {
          this.pset(clamp(x + shift, 0, this.w - 1), y, col, true);
        }
      }
    }
  }
}

export interface BoneDef {
  id: string;
  parent: string | null;
  /** Offset from parent's pivot in parent local space. */
  attachX: number;
  attachY: number;
  /** Pivot inside this bone's own PartBuf. */
  originX: number;
  originY: number;
  /** Painter composite order (lower = drawn behind). */
  z: number;
  buf: PartBuf;
}

export interface BoneTransformPose {
  angle?: number;
  dx?: number;
  dy?: number;
  scaleX?: number;
  scaleY?: number;
}

export type RigPose = Record<string, BoneTransformPose>;

export interface SolvedBoneWorld {
  x: number;
  y: number;
  angle: number;
  scaleX: number;
  scaleY: number;
}

export class SkeletonRig {
  private readonly bones = new Map<string, BoneDef>();
  private readonly orderedIds: string[] = [];

  addBone(def: BoneDef): this {
    if (!this.bones.has(def.id)) {
      this.orderedIds.push(def.id);
    }
    this.bones.set(def.id, def);
    return this;
  }

  solvePose(rootX: number, rootY: number, pose: RigPose = {}): Map<string, SolvedBoneWorld> {
    const out = new Map<string, SolvedBoneWorld>();
    const visit = (id: string): SolvedBoneWorld => {
      const cached = out.get(id);
      if (cached) return cached;
      const b = this.bones.get(id)!;
      const p = pose[id];
      const localAngle = p?.angle ?? 0;
      const dx = p?.dx ?? 0;
      const dy = p?.dy ?? 0;
      const sx = p?.scaleX ?? 1;
      const sy = p?.scaleY ?? 1;

      if (!b.parent || !this.bones.has(b.parent)) {
        const world: SolvedBoneWorld = {
          x: rootX + b.attachX + dx,
          y: rootY + b.attachY + dy,
          angle: localAngle,
          scaleX: sx,
          scaleY: sy,
        };
        out.set(id, world);
        return world;
      }

      const parentW = visit(b.parent);
      const pc = Math.cos(parentW.angle);
      const ps = Math.sin(parentW.angle);
      const ax = (b.attachX + dx) * parentW.scaleX;
      const ay = (b.attachY + dy) * parentW.scaleY;
      const world: SolvedBoneWorld = {
        x: parentW.x + ax * pc - ay * ps,
        y: parentW.y + ax * ps + ay * pc,
        angle: parentW.angle + localAngle,
        scaleX: parentW.scaleX * sx,
        scaleY: parentW.scaleY * sy,
      };
      out.set(id, world);
      return world;
    };

    for (const id of this.orderedIds) {
      visit(id);
    }
    return out;
  }

  /**
   * Renders the full hierarchy into a finalized PixelBuf with rim light + 1px selout.
   */
  render(
    w: number,
    h: number,
    rootX: number,
    rootY: number,
    pose: RigPose,
    opts: {
      litOutline: number;
      shadeOutline: number;
      rimHighlight?: number;
      rimStrength?: number;
      keepFloating?: boolean;
      clipShadowFeet?: boolean;
    }
  ): PixelBuf {
    const solved = this.solvePose(rootX, rootY, pose);
    const zList = [...this.bones.values()].sort((a, b) => a.z - b.z);
    const out = new PixelBuf(w, h);
    const emitLayer = new Uint32Array(w * h);
    const ownerBone = new Int16Array(w * h);
    const ownerZ = new Int16Array(w * h);
    ownerBone.fill(-1);

    for (let bi = 0; bi < zList.length; bi++) {
      const bone = zList[bi];
      const world = solved.get(bone.id);
      if (!world) continue;
      const buf = bone.buf;
      const cosA = Math.cos(-world.angle);
      const sinA = Math.sin(-world.angle);
      const invSx = 1 / (Math.abs(world.scaleX) < 0.05 ? 1 : world.scaleX);
      const invSy = 1 / (Math.abs(world.scaleY) < 0.05 ? 1 : world.scaleY);

      const corners = [
        [-bone.originX, -bone.originY],
        [buf.w - bone.originX, -bone.originY],
        [-bone.originX, buf.h - bone.originY],
        [buf.w - bone.originX, buf.h - bone.originY],
      ];
      let minX = w;
      let maxX = -1;
      let minY = h;
      let maxY = -1;
      const fCos = Math.cos(world.angle);
      const fSin = Math.sin(world.angle);
      for (const [cx, cy] of corners) {
        const scx = cx * world.scaleX;
        const scy = cy * world.scaleY;
        const wx = world.x + scx * fCos - scy * fSin;
        const wy = world.y + scx * fSin + scy * fCos;
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wy < minY) minY = wy;
        if (wy > maxY) maxY = wy;
      }

      const x0 = Math.max(1, Math.floor(minX) - 1);
      const x1 = Math.min(w - 2, Math.ceil(maxX) + 1);
      const y0 = Math.max(1, Math.floor(minY) - 1);
      const y1 = Math.min(h - 2, Math.ceil(maxY) + 1);

      for (let py = y0; py <= y1; py++) {
        const wy = py + 0.5 - world.y;
        for (let px = x0; px <= x1; px++) {
          const wx = px + 0.5 - world.x;
          const rx = (wx * cosA - wy * sinA) * invSx + bone.originX;
          const ry = (wx * sinA + wy * cosA) * invSy + bone.originY;
          const sx = Math.floor(rx);
          const sy = Math.floor(ry);
          if (sx < 0 || sy < 0 || sx >= buf.w || sy >= buf.h) continue;
          const sIdx = sy * buf.w + sx;
          const col = buf.px[sIdx];
          const alpha = (col >>> 24) & 255;
          if (alpha === 0) continue;
          out.pset(px, py, col);
          const dIdx = py * w + px;
          if (alpha > 128) {
            ownerBone[dIdx] = bi;
            ownerZ[dIdx] = bone.z;
          }
          if (buf.emit[sIdx]) {
            emitLayer[dIdx] = buf.emit[sIdx];
          } else if (alpha > 180) {
            emitLayer[dIdx] = 0;
          }
        }
      }
    }

    if (!opts.keepFloating) {
      const snap = out.px.slice();
      const solid = (x: number, y: number) =>
        x >= 0 && y >= 0 && x < w && y < h && (snap[y * w + x] >>> 24) > 128;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          if (emitLayer[i] || !solid(x, y)) continue;
          const nb =
            (solid(x - 1, y) ? 1 : 0) +
            (solid(x + 1, y) ? 1 : 0) +
            (solid(x, y - 1) ? 1 : 0) +
            (solid(x, y + 1) ? 1 : 0);
          if (nb === 0) {
            out.px[i] = 0;
            ownerBone[i] = -1;
          }
        }
      }
    }

    // 1. Joint-socket ambient occlusion: 1px directional depth shade where higher-z child meets lower-z parent
    {
      const aoSnap = out.px.slice();
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          if (ownerBone[i] < 0 || emitLayer[i] || (aoSnap[i] >>> 24) <= 128) continue;
          const myZ = ownerZ[i];
          const upIdx = (y - 1) * w + x;
          const leftIdx = y * w + (x - 1);
          const downIdx = (y + 1) * w + x;
          const rightIdx = y * w + (x + 1);
          const castFromTopLeft =
            (ownerBone[upIdx] >= 0 && ownerZ[upIdx] > myZ && !emitLayer[upIdx]) ||
            (ownerBone[leftIdx] >= 0 && ownerZ[leftIdx] > myZ && !emitLayer[leftIdx]);
          const touchFromBotRight =
            (ownerBone[downIdx] >= 0 && ownerZ[downIdx] > myZ && !emitLayer[downIdx]) ||
            (ownerBone[rightIdx] >= 0 && ownerZ[rightIdx] > myZ && !emitLayer[rightIdx]);
          if (castFromTopLeft) {
            out.px[i] = mixU32(aoSnap[i], opts.shadeOutline, 0.34);
          } else if (touchFromBotRight) {
            out.px[i] = mixU32(aoSnap[i], opts.shadeOutline, 0.2);
          }
        }
      }
    }

    // 2. Consistent top-left directional rim light
    if (opts.rimHighlight) {
      out.applyRimLight(opts.rimHighlight, opts.rimStrength ?? 0.3, 0.16);
    }

    // 3. Top-left specular highlight glint on curved lit armor/carapace/crystal peaks
    {
      const specSnap = out.px.slice();
      const specWhite = rgba(255, 255, 248, 255);
      const isSolid = (x: number, y: number) =>
        x >= 0 && y >= 0 && x < w && y < h && (specSnap[y * w + x] >>> 24) > 180;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          if (emitLayer[i] || !isSolid(x, y)) continue;
          const exposedTL = !isSolid(x - 1, y) && !isSolid(x, y - 1);
          const crestInset =
            isSolid(x - 1, y) &&
            isSolid(x, y - 1) &&
            isSolid(x + 1, y) &&
            isSolid(x, y + 1) &&
            (!isSolid(x - 1, y - 1) || !isSolid(x - 2, y) || !isSolid(x, y - 2));
          if (!exposedTL && !crestInset) continue;
          const col = specSnap[i];
          const [, , l] = u32ToHsl(col);
          if (l >= 0.56 && l <= 0.88 && ((x * 3 + y * 5) & 3) === 0) {
            out.px[i] = mixU32(col, specWhite, exposedTL ? 0.44 : 0.32);
          }
        }
      }
    }

    // 4. Re-apply emissive pixels crisply + 1px soft emissive bleed halo onto surrounding solid armor/sockets BEFORE selout!
    for (let i = 0; i < emitLayer.length; i++) {
      if (emitLayer[i] && (out.px[i] >>> 24) > 0) {
        out.px[i] = emitLayer[i];
      }
    }
    {
      const bleedSnap = out.px.slice();
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          if (emitLayer[i] || (bleedSnap[i] >>> 24) <= 128) continue;
          const ec =
            emitLayer[(y - 1) * w + x] ||
            emitLayer[(y + 1) * w + x] ||
            emitLayer[y * w + (x - 1)] ||
            emitLayer[y * w + (x + 1)];
          if (ec) {
            out.px[i] = mixU32(bleedSnap[i], ec, 0.26);
          }
        }
      }
    }

    out.applySelout(opts.litOutline, opts.shadeOutline, 0.36);

    // Ensure emissive pixels retain crispness on inner rims
    for (let i = 0; i < emitLayer.length; i++) {
      if (emitLayer[i]) {
        const x = i % w;
        const y = (i / w) | 0;
        if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
          out.px[i] = emitLayer[i];
        }
      }
    }

    return out;
  }
}

export function shadeOf(ramp: Uint32Array, step: number): number {
  return ramp[Math.max(0, Math.min(ramp.length - 1, step))];
}

/**
 * Generates standard dark outline pair derived from a base ramp (never flat dead black).
 */
export function outlinePairFromRamp(ramp: Uint32Array): { lit: number; shade: number } {
  const darkest = ramp[0];
  const [h, s, l] = u32ToHsl(darkest);
  const lit = mixU32(darkest, rgba(16, 18, 34, 255), clamp(0.45 + (0.2 - l) * 0.4));
  const shade = rgba(
    Math.max(6, Math.round((darkest & 255) * 0.45)),
    Math.max(6, Math.round(((darkest >>> 8) & 255) * 0.45)),
    Math.max(12, Math.round(((darkest >>> 16) & 255) * 0.55 + (s > 0.1 ? 6 : 2) + (h ? 0 : 0))),
    255
  );
  return { lit, shade };
}

export function facingSign(dir: RigFacingDir): number {
  return dir === "left" ? -1 : 1;
}

/**
 * Phase-offset breathing pose for bipedal & armored entities.
 */
export function poseBipedIdle(phase: number): RigPose {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  return {
    root: { dy: Math.round(s * 0.6) },
    torso: { dy: s * 0.5, angle: c * 0.03 },
    head: { angle: -c * 0.05, dy: Math.sin(phase - 0.7) * 0.5 },
    arm_l: { angle: 0.08 + Math.sin(phase - 0.5) * 0.09 },
    forearm_l: { angle: -0.14 + Math.sin(phase - 0.9) * 0.07 },
    arm_r: { angle: -0.08 - Math.sin(phase - 0.5) * 0.09 },
    forearm_r: { angle: 0.12 - Math.sin(phase - 0.9) * 0.07 },
    weapon: { angle: Math.sin(phase - 1.2) * 0.08 },
    cape: { angle: Math.sin(phase - 1.1) * 0.1 },
  };
}

/**
 * Counter-balanced bipedal walk cycle (opposite arms/legs + hip bob).
 */
export function poseBipedWalk(stepSign: -1 | 1, dir: RigFacingDir): RigPose {
  const f = facingSign(dir);
  const legA = stepSign * 0.36;
  const legB = -stepSign * 0.36;
  const armA = -stepSign * 0.32;
  const armB = stepSign * 0.32;
  return {
    root: { dy: -1, angle: f * 0.05 },
    torso: { angle: f * 0.06, dy: stepSign > 0 ? -0.5 : 0.4 },
    head: { angle: -f * 0.04 },
    leg_l: { angle: legA },
    shin_l: { angle: stepSign > 0 ? 0.25 : -0.1 },
    leg_r: { angle: legB },
    shin_r: { angle: stepSign < 0 ? 0.25 : -0.1 },
    arm_l: { angle: armA },
    forearm_l: { angle: -0.22 },
    arm_r: { angle: armB },
    forearm_r: { angle: 0.2 },
    weapon: { angle: armB * 0.45 },
    cape: { angle: -f * 0.18 + stepSign * 0.08 },
  };
}

/**
 * 3-Beat Physical Attack Poses: Windup (Coil) -> Atk (Strike Extension) -> Recover (Follow-through).
 */
export function poseThreeBeatAttack(
  beat: RigAttackBeat,
  dir: RigFacingDir,
  style: RigAttackStyle = "cleave"
): RigPose {
  const f = facingSign(dir);
  if (beat === "windup") {
    if (style === "slam") {
      return {
        root: { dy: -1, angle: -f * 0.1 },
        torso: { angle: -f * 0.16, dy: -1 },
        head: { angle: -f * 0.08 },
        arm_l: { angle: -1.1 * f },
        forearm_l: { angle: -0.4 * f },
        arm_r: { angle: -1.25 * f },
        forearm_r: { angle: -0.45 * f },
        weapon: { angle: -0.5 * f },
        leg_l: { angle: -0.2 },
        leg_r: { angle: 0.2 },
      };
    }
    if (style === "shoot" || style === "cast") {
      return {
        root: { dx: -f, angle: -f * 0.08 },
        torso: { angle: -f * 0.14 },
        arm_l: { angle: 0.35 * f },
        arm_r: { angle: -0.85 * f },
        forearm_r: { angle: -0.55 * f },
        weapon: { angle: -0.25 * f },
      };
    }
    return {
      root: { dx: -f, angle: -f * 0.12 },
      torso: { angle: -f * 0.18 },
      head: { angle: f * 0.08 },
      arm_l: { angle: 0.45 * f },
      arm_r: { angle: -1.05 * f },
      forearm_r: { angle: -0.45 * f },
      weapon: { angle: -0.55 * f },
      leg_l: { angle: -0.24 * f },
      leg_r: { angle: 0.24 * f },
    };
  }

  if (beat === "atk") {
    if (style === "slam") {
      return {
        root: { dy: 2, angle: f * 0.14 },
        torso: { angle: f * 0.26, dy: 1 },
        head: { angle: f * 0.1 },
        arm_l: { angle: 0.85 * f },
        forearm_l: { angle: 0.35 * f },
        arm_r: { angle: 0.95 * f },
        forearm_r: { angle: 0.35 * f },
        weapon: { angle: 0.45 * f },
        leg_l: { angle: 0.28 },
        leg_r: { angle: -0.22 },
      };
    }
    if (style === "shoot" || style === "cast") {
      return {
        root: { dx: f, angle: f * 0.08 },
        torso: { angle: f * 0.12 },
        arm_l: { angle: 0.72 * f },
        arm_r: { angle: 0.78 * f },
        forearm_r: { angle: 0.2 * f },
        weapon: { angle: 0.15 * f },
      };
    }
    return {
      root: { dx: f * 2, dy: 1, angle: f * 0.14 },
      torso: { angle: f * 0.24 },
      head: { angle: -f * 0.08 },
      arm_l: { angle: -0.55 * f },
      arm_r: { angle: 1.05 * f },
      forearm_r: { angle: 0.32 * f },
      weapon: { angle: 0.52 * f },
      leg_l: { angle: 0.32 * f },
      leg_r: { angle: -0.26 * f },
    };
  }

  // recover
  return {
    root: { dx: f, dy: 1, angle: f * 0.06 },
    torso: { angle: f * 0.1 },
    head: { angle: -f * 0.04 },
    arm_l: { angle: -0.2 * f },
    arm_r: { angle: 0.45 * f },
    forearm_r: { angle: 0.18 * f },
    weapon: { angle: 0.28 * f },
    leg_l: { angle: 0.14 * f },
    leg_r: { angle: -0.14 * f },
  };
}

export function poseWingFlap(phase: number, tierOffset = 0): RigPose {
  const s = Math.sin(phase);
  const w2 = Math.sin(phase - 0.65);
  return {
    root: { dy: Math.round(Math.cos(phase) * 1.4) },
    torso: { dy: Math.cos(phase) * 0.6 },
    wing_l: { angle: 0.45 * s + tierOffset },
    wing_r: { angle: -0.45 * s - tierOffset },
    wing_outer_l: { angle: 0.38 * w2 },
    wing_outer_r: { angle: -0.38 * w2 },
    wing_mid_l: { angle: 0.38 * w2 },
    wing_mid_r: { angle: -0.38 * w2 },
    wing_low_l: { angle: 0.32 * Math.sin(phase - 1.1) },
    wing_low_r: { angle: -0.32 * Math.sin(phase - 1.1) },
  };
}

export function poseQuadCrawler(stepSign: -1 | 1, dir: RigFacingDir): RigPose {
  const f = facingSign(dir);
  return {
    root: { dy: stepSign > 0 ? -1 : 0 },
    torso: { angle: f * 0.04 },
    head: { angle: -stepSign * 0.08 * f },
    leg_fl: { angle: stepSign * 0.34 },
    leg_fr: { angle: -stepSign * 0.34 },
    leg_bl: { angle: -stepSign * 0.34 },
    leg_br: { angle: stepSign * 0.34 },
    claw_l: { angle: stepSign * 0.22 },
    claw_r: { angle: -stepSign * 0.22 },
    tail: { angle: stepSign * 0.18 * f },
  };
}

export function poseSlimeVolume(stretchY: number): RigPose {
  const sy = clamp(stretchY, 0.65, 1.35);
  const sx = clamp(1 / sy, 0.72, 1.38);
  return {
    root: { scaleX: sx, scaleY: sy, dy: sy < 1 ? 1 : sy > 1.05 ? -2 : 0 },
    core: { dy: sy > 1.05 ? -1 : 1, angle: (sy - 1) * 0.3 },
  };
}

export function poseFloaterOrbit(phase: number): RigPose {
  return {
    root: { dy: Math.round(Math.sin(phase) * 1.5) },
    torso: { angle: Math.sin(phase * 0.5) * 0.05 },
    orb_l: { dx: Math.cos(phase) * 2, dy: Math.sin(phase) * 1.5, angle: phase * 0.3 },
    orb_r: { dx: -Math.cos(phase) * 2, dy: -Math.sin(phase) * 1.5, angle: -phase * 0.3 },
    halo: { angle: phase * 0.35 },
  };
}
