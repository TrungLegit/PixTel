// Shared by the nature effects: faceted stones that tumble and break, the stone spike they break from, leaves,
// droplets, bubbles and gas. The gas (puffs that drift off their push, rise, swell and thin, a lit cap) is adapted
// from Sprite Fusion's open-source poison (https://www.spritefusion.com/pixel-art-vfx/poison), MIT License, Copyright (c) 2026 Hugo Duprez.
import { TAU, WHITE, GRAVITY, rand, clamp } from "../../core/index.js";

/** Corners of an irregular stone, unit size, in angular order. */
export function stoneShape(R, n = R.int(5, 7)) {
  const pts = [], a0 = R.range(0, TAU), squash = R.range(0.7, 1);
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + R.range(-0.28, 0.28)) * TAU) / n, r = R.range(0.72, 1.12);
    pts.push([Math.cos(a) * r, Math.sin(a) * r * squash]);
  }
  return pts;
}

const LX = -0.6, LY = -0.8;
const MAX_ROCK_VERTS = 16;
const ROCK_VX = new Float32Array(MAX_ROCK_VERTS);
const ROCK_VY = new Float32Array(MAX_ROCK_VERTS);
const ROCK_ANG = new Float32Array(MAX_ROCK_VERTS);
const ROCK_SPAN = new Float32Array(MAX_ROCK_VERTS);
const ROCK_LIT = new Float32Array(MAX_ROCK_VERTS);
const MASK = new Uint8Array(64 * 64), FACE = new Int8Array(64 * 64), ROWS = 400, RL = new Float32Array(ROWS), RR = new Float32Array(ROWS), RU = new Float32Array(ROWS);

function inRockPoly(nv, x, y) {
  let inside = false;
  for (let i = 0, j = nv - 1; i < nv; j = i++) {
    const xi = ROCK_VX[i], yi = ROCK_VY[i], xj = ROCK_VX[j], yj = ROCK_VY[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * A faceted stone at (x, y): corners pts (from stoneShape) scaled by s and turned by a. Each wedge between
 * neighbouring corners is a facet, lit by how squarely it faces the top left; edges facing the light catch a
 * bright rim, a dark rim goes round the rest. S: stone ramp, dark to bright (7+ steps). alpha dithers it out.
 */
export function drawRock(p, x, y, s, a, pts, S, alpha = 1, white = false) {
  const n = S.length, top = n - 2, ca = Math.cos(a), sa = Math.sin(a);
  if (s < 1.4) {
    p.dot(x, y, white ? WHITE : S[top - 1], alpha);
    p.dot(x + 1, y, white ? WHITE : S[top - 3], alpha);
    return;
  }
  // Fast faceted diamond chip path for tiny pebbles (s < 2.2): 0 array allocs, 0 atan2, crisp 1px rim
  if (s < 2.2) {
    const cx = Math.round(x), cy = Math.round(y);
    const invS = 1 / s, invS2 = 1 / (s * 0.82);
    const r = Math.ceil(s) + 1;
    const w = 2 * r + 1;
    for (let j = 0; j < w; j++) {
      const dy = j - r + 0.5;
      const row = j * 64;
      for (let i = 0; i < w; i++) {
        const dx = i - r + 0.5;
        const u = dx * ca + dy * sa;
        const v = -dx * sa + dy * ca;
        MASK[row + i] = Math.abs(u) * invS + Math.abs(v) * invS2 <= 1.05 ? 1 : 0;
      }
    }
    for (let j = -1; j <= w; j++) {
      const Y = cy + j - r;
      for (let i = -1; i <= w; i++) {
        const cur = i >= 0 && j >= 0 && i < w && j < w && MASK[j * 64 + i] === 1;
        const X = cx + i - r;
        if (!cur) {
          const adj =
            (i > 0 && j >= 0 && j < w && MASK[j * 64 + i - 1] === 1) ||
            (i + 1 < w && j >= 0 && j < w && MASK[j * 64 + i + 1] === 1) ||
            (j > 0 && i >= 0 && i < w && MASK[(j - 1) * 64 + i] === 1) ||
            (j + 1 < w && i >= 0 && i < w && MASK[(j + 1) * 64 + i] === 1);
          if (adj) p.dot(X, Y, S[0], alpha);
          continue;
        }
        if (white) {
          p.dot(X, Y, WHITE, alpha);
          continue;
        }
        const dx = i - r, dy = j - r;
        const lit = dx * LX + dy * LY;
        const c = lit > 0.45 ? S[top] : lit > -0.15 ? S[top - 1] : S[top - 3];
        p.dot(X, Y, c, alpha);
      }
    }
    return;
  }

  const nv = Math.min(MAX_ROCK_VERTS, pts.length);
  for (let i = 0; i < nv; i++) {
    const u = pts[i][0], v = pts[i][1];
    const vx = (u * ca - v * sa) * s;
    const vy = (u * sa + v * ca) * s;
    ROCK_VX[i] = vx;
    ROCK_VY[i] = vy;
    ROCK_ANG[i] = Math.atan2(vy, vx);
  }
  for (let i = 0; i < nv; i++) {
    const next = i + 1 < nv ? i + 1 : 0;
    const ax = ROCK_VX[i], ay = ROCK_VY[i], bx = ROCK_VX[next], by = ROCK_VY[next];
    const ex = bx - ax, ey = by - ay, l = Math.sqrt(ex * ex + ey * ey) || 1;
    let nx = ey / l, ny = -ex / l;
    if (nx * (ax + bx) + ny * (ay + by) < 0) (nx = -nx), (ny = -ny);
    ROCK_LIT[i] = nx * LX + ny * LY;
    let span = ROCK_ANG[next] - ROCK_ANG[i];
    if (span < 0) span += TAU;
    if (span >= TAU) span -= TAU;
    ROCK_SPAN[i] = span;
  }
  const pad = Math.ceil(s * 1.25);
  const X0 = Math.floor(x) - pad - 1, Y0 = Math.floor(y) - pad - 1, N = Math.min(62, 2 * pad + 3);
  for (let j = 0; j < N; j++) {
    const dy = Y0 + j + 0.5 - y;
    const row = j * 64;
    for (let i = 0; i < N; i++) {
      const dx = X0 + i + 0.5 - x, k = row + i;
      if (!inRockPoly(nv, dx, dy)) {
        MASK[k] = 0;
        continue;
      }
      MASK[k] = 1;
      const g = Math.atan2(dy, dx);
      let f = 0;
      for (let q = 0; q < nv; q++) {
        let d = g - ROCK_ANG[q];
        if (d < 0) d += TAU;
        if (d >= TAU) d -= TAU;
        if (d <= ROCK_SPAN[q]) {
          f = q;
          break;
        }
      }
      FACE[k] = f;
    }
  }
  for (let j = -1; j <= N; j++) {
    const Y = Y0 + j;
    const jIn = j >= 0 && j < N;
    const row = j * 64;
    for (let i = -1; i <= N; i++) {
      const X = X0 + i;
      const cur = jIn && i >= 0 && i < N && MASK[row + i] === 1;
      if (!cur) {
        const adj =
          (jIn && i > 0 && i - 1 < N && MASK[row + i - 1] === 1) ||
          (jIn && i + 1 >= 0 && i + 1 < N && MASK[row + i + 1] === 1) ||
          (i >= 0 && i < N && j > 0 && j - 1 < N && MASK[row - 64 + i] === 1) ||
          (i >= 0 && i < N && j + 1 >= 0 && j + 1 < N && MASK[row + 64 + i] === 1);
        if (adj) p.dot(X, Y, S[0], alpha);
        continue;
      }
      if (white) {
        p.dot(X, Y, WHITE, alpha);
        continue;
      }
      const L = ROCK_LIT[FACE[row + i]];
      const edge =
        i === 0 || i === N - 1 || j === 0 || j === N - 1 ||
        MASK[row + i - 1] === 0 || MASK[row + i + 1] === 0 ||
        MASK[row - 64 + i] === 0 || MASK[row + 64 + i] === 0;
      let c = L > 0.55 ? S[top] : L > 0.15 ? S[top - 1] : L > -0.3 ? S[top - 2] : S[top - 3];
      if (edge) c = L > 0.3 ? S[top + 1] : L < -0.2 ? S[Math.max(1, top - 4)] : c;
      p.dot(X, Y, c, alpha);
    }
  }
}

/**
 * A faceted stone spike standing on (x, base): h tall, w wide at the base, its tip `lean` px over. A ridge
 * splits a lit left face from a shaded right face; strata step across both; notches chip the edges; a dark
 * rim goes round it. sp: { notches: [{ u, side, d }], strata: [u], slope } from spikeLook(). S: stone ramp
 * (8 steps). opts: { a, white, glint (0..1 height of a sweeping highlight, or -1), clip (draw only u < clip, with a
 * ragged edge), half (-1 or 1: only the part left or right of the ridge), floor (draw nothing below this y),
 * cracks: [[[u, v], ...], ...] with crack (0..1 of each drawn), heat (0..1: cracks glow) and glowRamp }.
 */
export function drawSpike(p, x, base, h, w, lean, sp, S, opts = {}) {
  if (h < 1.5) return;
  const a = opts.a ?? 1, white = opts.white, glint = opts.glint ?? -1, clip = opts.clip ?? 1, floorY = opts.floor ?? Infinity;
  const hw = (u, side) => {
    let v = (w / 2) * Math.pow(Math.max(0, 1 - u), 0.85) + 0.3;
    for (const n of sp.notches) if (n.side === side && u > n.u && u < n.u + 0.07) v -= n.d * (1 - u * 0.5);
    return Math.max(0, v);
  };
  const half = opts.half ?? 0, Y0 = Math.floor(base - h) - 2, NR = Math.min(ROWS, Math.ceil(base) - Y0 + 2);
  // each row's edges, once
  for (let k = 0; k < NR; k++) {
    const u = (base - (Y0 + k + 0.5)) / h;
    RU[k] = u;
    if (u < 0 || u > 1 || Y0 + k + 0.5 > floorY) (RL[k] = Infinity), (RR[k] = -Infinity);
    else (RL[k] = x + lean * u - hw(u, -1)), (RR[k] = x + lean * u + hw(u, 1));
  }
  const inside = (px, py) => {
    const k = py - Y0, fx = px + 0.5;
    if (k < 0 || k >= NR || fx < RL[k] || fx > RR[k]) return false;
    if (clip < 1 && RU[k] > clip + (rand(px, 77) - 0.5) * 0.07) return false;
    if (!half) return true;
    const q = ((fx - RL[k]) / Math.max(0.5, RR[k] - RL[k])) * 2 - 1;
    return half < 0 ? q < -0.18 : q >= -0.18;
  };
  const X0 = Math.floor(x - w / 2 - Math.abs(lean) - 2), X1 = Math.ceil(x + w / 2 + Math.abs(lean) + 2);
  for (let py = Math.floor(base - h) - 1; py < Math.ceil(base); py++)
    for (let px = X0; px <= X1; px++) {
      if (!inside(px, py)) {
        if (py + 0.5 <= floorY && (inside(px - 1, py) || inside(px + 1, py) || inside(px, py + 1) || (inside(px, py - 1) && py < base - 1))) p.dot(px, py, S[0], a);
        continue;
      }
      if (white) {
        p.dot(px, py, WHITE, a);
        continue;
      }
      const k0 = py - Y0, u = RU[k0], c = x + lean * u, l = RL[k0], r = RR[k0], fx = px + 0.5;
      // which stratum this row sits in: facets jog sideways at each bedding plane, like stacked rock
      let band = 0, st = false;
      for (const s of sp.strata) {
        const d = u * h - s * h - sp.slope * (fx - c);
        if (d > 0) band++;
        if (Math.abs(d) < 0.5) st = true;
      }
      const jog = (rand(band, sp.seed) - 0.5) * 0.3, q = ((fx - l) / Math.max(0.5, r - l)) * 2 - 1, qr = -0.18 + jog;
      let i;
      if (u > 0.93) i = q < qr + 0.3 ? 7 : 5;
      else if (Math.abs(q - qr) < Math.max(0.09, 0.55 / Math.max(1, r - l))) i = 7;
      else if (q < qr) i = fx - l < 1 ? 7 : q < -0.5 + jog ? 6 : 5;
      else i = r - fx < 1 ? 3 : q < 0.38 + jog ? 4 : 2;
      if (st && i < 7) i -= 1;
      const fleck = rand(px * 7 + 3, py * 13 + 5);
      if (fleck < 0.035) i = q < qr ? 7 : i - 1;
      else if (fleck > 0.965) i -= 1;
      if (glint >= 0 && q < qr + 0.1) {
        const g = Math.abs(u - glint);
        if (g < 0.035) i = 8;
        else if (g < 0.07) i = Math.max(i, 7);
      }
      p.dot(px, py, i >= 8 ? WHITE : S[clamp(i, 0, S.length - 1)], a);
    }
  // cracks spreading over it, a lit lip on one side of each
  if (opts.cracks && opts.crack > 0)
    for (const path of opts.cracks) {
      const m = Math.max(1, Math.floor(path.length * opts.crack));
      for (let k = 1; k < m; k++) {
        const [u0, v0] = path[k - 1], [u1, v1] = path[k];
        const P = ([u, v]) => [x + lean * u + v * hw(u, v < 0 ? -1 : 1), base - u * h];
        const [ax, ay] = P([u0, v0]), [bx, by] = P([u1, v1]);
        if (u1 > clip) break;
        if (!inside(Math.floor(ax), Math.floor(ay)) || !inside(Math.floor(bx), Math.floor(by))) continue;
        const hot = opts.heat ?? 0, Gl = opts.glowRamp;
        if (hot > 0.05 && Gl) {
          // a seam of light inside the crack, a dark lip below it
          p.line(ax + 1, ay, bx + 1, by, S[0], a);
          p.line(ax, ay, bx, by, hot > 0.7 ? Gl[4] : hot > 0.4 ? Gl[3] : hot > 0.2 ? Gl[2] : Gl[1], a);
          if (k % 2 === 0) p.glow(bx, by, 7, Gl[2], 0.35 * hot);
        } else {
          p.line(ax, ay, bx, by, S[0], a);
          p.dot(bx + 1, by - 1, S[6], a * 0.7);
        }
      }
    }
}

/** The random look of one spike: notches on its edges, strata across it. */
export function spikeLook(R) {
  const notches = [], strata = [];
  for (let i = 0, n = R.int(3, 5); i < n; i++) notches.push({ u: R.range(0.1, 0.8), side: R.sign(), d: R.range(0.8, 1.8) });
  for (let i = 0, n = R.int(2, 4); i < n; i++) strata.push(R.range(0.12, 0.8));
  return { notches, strata, slope: R.range(-0.25, 0.25), seed: R.int(1, 9999) };
}

/** A crack that branches up a spike: points [u (height 0..1), v (-1 left edge..1 right edge)]. */
export function spikeCrack(R, u0, v0, dir) {
  const pts = [[u0, v0]];
  let u = u0, v = v0;
  for (let i = 0; i < 9; i++) {
    u += R.range(0.03, 0.08);
    v += dir * R.range(0.05, 0.28) + R.range(-0.12, 0.12);
    if (u > 0.95 || Math.abs(v) > 1) break;
    pts.push([u, v]);
  }
  return pts;
}

/** A jagged floor crack from x = 0 out to side * len: points [x, y], y 0..3 into the floor. */
export function floorCrack(R, side, len) {
  const pts = [[0, 0]];
  for (let x = 0; Math.abs(x) < len; ) {
    x += side * R.range(2, 5);
    pts.push([x, R.int(0, 2)]);
  }
  return pts;
}

/**
 * A leaf len px long and wid px across at its widest, centered on (x, y), turned by ang and flipping about its
 * midrib by fl (radians: edge on at pi/2, its paler underside showing past it). A pointed blade, lit along its
 * upper half and shaded along the lower, a darker midrib, a stem, a dark rim. pal: [dark, shade, body, light]
 * (dark to bright). alpha dithers it out.
 */
export function drawLeaf(p, x, y, len, wid, ang, fl, pal, alpha = 1) {
  if (len < 0.5) return;
  const ca = Math.cos(ang), sa = Math.sin(ang), sq = Math.cos(fl), w = Math.max(0.55, Math.abs(sq) * wid), under = sq < 0;
  const hl = len * 0.5, invLen = 1 / len;
  const ex = Math.min(29, Math.ceil(Math.abs(ca) * hl + Math.abs(sa) * w) + 1);
  const ey = Math.min(29, Math.ceil(Math.abs(sa) * hl + Math.abs(ca) * w) + 1);
  const gw = 2 * ex + 1, gh = 2 * ey + 1;
  const X = Math.round(x), Y = Math.round(y);
  const hasRib = w > 1.2;

  for (let gj = 0; gj < gh; gj++) {
    const j = gj - ey;
    const fy = j + 0.5;
    const row = gj * 64;
    for (let gi = 0; gi < gw; gi++) {
      const i = gi - ex;
      const fx = i + 0.5;
      const u = fx * ca + fy * sa + hl;
      if (u < 0 || u > len) {
        MASK[row + gi] = 0;
        continue;
      }
      const un = u * invLen;
      const s4 = 4 * un * (1 - un);
      const half = w * Math.sqrt(s4 * Math.sqrt(s4));
      const v = -fx * sa + fy * ca;
      if (Math.abs(v) <= half) {
        if (hasRib && Math.abs(v) < 0.5 && un > 0.12 && un < 0.88) MASK[row + gi] = 3;
        else MASK[row + gi] = v < 0 ? 1 : 2;
      } else {
        MASK[row + gi] = 0;
      }
    }
  }

  for (let gj = -1; gj <= gh; gj++) {
    const py = Y + gj - ey;
    const jIn = gj >= 0 && gj < gh;
    const row = gj * 64;
    for (let gi = -1; gi <= gw; gi++) {
      const m = jIn && gi >= 0 && gi < gw ? MASK[row + gi] : 0;
      const px = X + gi - ex;
      if (m === 0) {
        const adj =
          (jIn && gi > 0 && gi - 1 < gw && MASK[row + gi - 1] !== 0) ||
          (jIn && gi + 1 >= 0 && gi + 1 < gw && MASK[row + gi + 1] !== 0) ||
          (gi >= 0 && gi < gw && gj > 0 && gj - 1 < gh && MASK[row - 64 + gi] !== 0) ||
          (gi >= 0 && gi < gw && gj + 1 >= 0 && gj + 1 < gh && MASK[row + 64 + gi] !== 0);
        if (adj) p.dot(px, py, pal[0], alpha);
        continue;
      }
      p.dot(px, py, m === 3 ? pal[1] : (m === 1) !== under ? pal[3] : pal[2], alpha);
    }
  }
  // the stem trails off the base
  p.dot(X - ca * (hl + 1), Y - sa * (hl + 1), pal[1], alpha);
}

/**
 * Droplets of liquid: arc under gravity with a little drag, drawn as a bright bead with a short tail along
 * their motion, and land on the floor (onLand(d, y) in update, then they're gone). add(x, y, vx, vy, s, delay).
 */
export class Drops {
  constructor(ground = () => 0) {
    this.list = [];
    this.ground = ground;
  }
  add(x, y, vx, vy, s = 1, delay = 0) {
    this.list.push({ x, y, vx, vy, s, delay });
  }
  update(dt, onLand) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i];
      if (d.delay > 0) {
        d.delay -= dt;
        continue;
      }
      const drag = 0.6 / d.s, py = d.y;
      d.vy += GRAVITY * dt;
      d.vx -= d.vx * drag * dt;
      d.vy -= d.vy * drag * 0.5 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const g = this.ground(d.x);
      if (d.vy > 0 && py <= g && d.y >= g) {
        onLand?.(d, g);
        this.list.splice(i, 1);
      }
    }
  }
  /** C: the liquid's ramp, dark to bright (5+ steps). */
  draw(p, C) {
    const n = C.length;
    for (const d of this.list) {
      if (d.delay > 0) continue;
      const sp = Math.sqrt(d.vx * d.vx + d.vy * d.vy) || 1, ux = d.vx / sp, uy = d.vy / sp, len = Math.min(5, 0.5 + sp * 0.012);
      p.line(d.x - ux * len, d.y - uy * len, d.x - ux, d.y - uy, C[n - 4]);
      p.px(d.x, d.y, C[n - 1]);
      if (d.s > 1) p.px(d.x - ux, d.y - uy, C[n - 2]), p.px(d.x + 1, d.y, C[n - 3]);
      p.glow(d.x, d.y, 3 + d.s * 1.5, C[n - 2], 0.3);
    }
  }
}

/** A puff of gas: a darker belly hanging low, a body, a denser core, a lit cap up and to the left (hi: a rim). */
export function gasPuff(p, x, y, r, a, belly, body, cap, hi = 0) {
  if (a < 0.02 || r < 0.6) return;
  p.disc(x + r * 0.06, y + r * 0.28, r * 0.9, belly, a * 0.55);
  p.disc(x, y, r, body, a * 0.45);
  p.disc(x + r * 0.03, y - r * 0.02, r * 0.76, body, a * 0.5);
  p.disc(x - r * 0.2, y - r * 0.34, r * 0.52, cap, a * 0.45);
  if (hi) p.disc(x - r * 0.3, y - r * 0.55, r * 0.26, hi, a * 0.32);
}

/**
 * A bubble of radius r centered at (x, y): a 1 px skin (lit c1 on its upper left, c2 elsewhere), a
 * translucent belly, a white glint. dome: only the part above y (a bubble swelling on a surface).
 */
export function bubble(p, x, y, r, c1, c2, fill, a = 1, dome = false) {
  const R = Math.ceil(r) + 1, X = Math.round(x), Y = Math.round(y);
  for (let j = -R; j <= (dome ? 0 : R); j++)
    for (let i = -R; i <= R; i++) {
      const d = Math.sqrt(i * i + j * j);
      if (d > r + 0.45) continue;
      if (d > r - 0.6) p.dot(X + i, Y + j, i < 0 && j < -r * 0.2 ? c1 : c2, a);
      else p.blend(X + i, Y + j, fill, 0.3 * a);
    }
  if (r >= 1.5) p.dot(X - Math.round(r * 0.45), Y - Math.round(r * 0.5), WHITE, a);
}

/**
 * Puffs of gas with their own clock: add(t, x, y, vx, vy, r0, r1, end, rise) launches one at time t that drifts
 * off its push (fading drag), rises at `rise` px/s, sways, swells from r0 to r1 and thins out by `end`. Draw
 * them with draw(p, t, belly, body, cap, hi, k): layered translucent puffs, a little light on the big ones.
 */
export class Gas {
  constructor() {
    this.list = [];
    this.n = 0;
  }
  add(t, x, y, vx, vy, r0, r1, end, rise = 0) {
    this.list.push({ x, y, vx, vy, r0, r1, t0: t, end, rise, seed: (this.n++ * 37.7) % 100 });
  }
  prune(t) {
    for (let i = this.list.length - 1; i >= 0; i--) if (t > this.list[i].end) this.list.splice(i, 1);
  }
  at(q, t) {
    const age = t - q.t0, e = 1 - Math.exp(-age * 2.2), sw = Math.min(1, age);
    const x = q.x + (q.vx / 2.2) * e + Math.sin(t * 1.7 + q.seed) * 2.5 * sw, y = q.y + (q.vy / 2.2) * e - q.rise * age + Math.sin(t * 1.3 + q.seed * 2) * 1.5 * sw;
    const u = clamp(age / Math.max(0.01, q.end - q.t0)), r = q.r0 + (q.r1 - q.r0) * (1 - Math.pow(1 - Math.min(1, age / 1.2), 3));
    return { x, y, r, a: clamp(age / 0.15) * (1 - clamp((u - 0.4) / 0.6)), u };
  }
  draw(p, t, belly, body, cap, hi = 0, k = 1, glow = 0) {
    for (const q of this.list) {
      const g = this.at(q, t);
      if (g.a <= 0.02) continue;
      gasPuff(p, g.x, g.y, g.r, g.a * k, belly, body, cap, g.u < 0.5 ? hi : 0);
      if (glow && g.r > 4) p.glow(g.x, g.y, g.r * 1.6, glow, 0.07 * g.a * k);
    }
  }
}
