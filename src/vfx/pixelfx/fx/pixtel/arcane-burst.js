import { Particles, Lights, P, Rng, fit, flare, sparkle, clamp, ease, smooth, TAU, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "Arcane burst",
  desc: "An interlocked hexagram star-sigil with rotating diamond vertex glyphs snaps onto the ground while six faceted crystal spires and helical starlight ribbons erupt skyward.",
  tags: ["mage", "arcane", "crystal", "sigil", "eruption", "pixtel", "one-shot"],
  size: [136, 116],
  origin: [68, 76],
  duration: 0.74,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: PAL.arcane,
    accent: PAL.gold,
    seed: 29,
  },
};

const D = meta.duration;
const MAX_SPIRE_ROWS = 64;
const SPIRE_L = new Int16Array(MAX_SPIRE_ROWS);
const SPIRE_R = new Int16Array(MAX_SPIRE_ROWS);
const SPIRE_U = new Float32Array(MAX_SPIRE_ROWS);
const SPIRE_CX = new Float32Array(MAX_SPIRE_ROWS);
const SPIRE_HW = new Float32Array(MAX_SPIRE_ROWS);

/** Ultra-fast scanline-span faceted crystal spire (0 array allocs, 1px dark rim, crisp specular ridge + glint). */
function drawFastCrystal(p, x, base, h, w, lean, C, alpha, white, glintPos) {
  if (h < 1.8 || w < 0.8 || alpha <= 0.03) return;
  const yMin = Math.floor(base - h) - 1;
  const yMax = Math.ceil(base);
  const yBuf0 = yMin - 1;
  const nr = Math.min(MAX_SPIRE_ROWS, yMax - yBuf0 + 2);
  if (nr < 3) return;

  const invH = 1 / h;
  const halfW = w * 0.5;
  const ridge0 = x - w * 0.16;

  for (let k = 0; k < nr; k++) {
    const py = yBuf0 + k;
    const u = (base - (py + 0.5)) * invH;
    SPIRE_U[k] = u;
    if (u < 0 || u > 1) {
      SPIRE_L[k] = 1;
      SPIRE_R[k] = 0;
      continue;
    }
    const c = x + lean * u;
    const hw = halfW * (1 - u) + 0.35;
    SPIRE_CX[k] = c;
    SPIRE_HW[k] = hw;
    SPIRE_L[k] = Math.ceil(c - hw - 0.5);
    SPIRE_R[k] = Math.floor(c + hw - 0.5);
  }

  for (let k = 1; k < nr - 1; k++) {
    const py = yBuf0 + k;
    const iL = SPIRE_L[k], iR = SPIRE_R[k];
    const pL = SPIRE_L[k - 1], pR = SPIRE_R[k - 1];
    const nL = SPIRE_L[k + 1], nR = SPIRE_R[k + 1];
    const hasCur = iL <= iR, hasPrev = pL <= pR, hasNext = nL <= nR;
    if (!hasCur && !hasPrev && !hasNext) continue;

    let x0 = 32767, x1 = -32768;
    if (hasCur) {
      if (iL - 1 < x0) x0 = iL - 1;
      if (iR + 1 > x1) x1 = iR + 1;
    }
    if (hasPrev) {
      if (pL < x0) x0 = pL;
      if (pR > x1) x1 = pR;
    }
    if (hasNext) {
      if (nL < x0) x0 = nL;
      if (nR > x1) x1 = nR;
    }

    const u = SPIRE_U[k];
    const c = SPIRE_CX[k];
    const hw = SPIRE_HW[k];
    const rx = ridge0 + (x + lean - ridge0) * u;
    const leftEdge = c - hw;
    const rightEdge = c + hw;
    const glintHit = glintPos >= 0 ? Math.abs(u - glintPos) : 9;

    for (let px = x0; px <= x1; px++) {
      if (hasCur && px >= iL && px <= iR) {
        if (white) {
          p.dot(px, py, WHITE, alpha);
          continue;
        }
        const fx = px + 0.5;
        let col;
        if (u > 0.90) col = WHITE;
        else if (Math.abs(fx - rx) < 0.6) col = WHITE;
        else if (fx < rx) col = fx - leftEdge < 1.05 ? C[7] : (fx - leftEdge) / Math.max(1, rx - leftEdge) > 0.5 ? C[6] : C[5];
        else col = rightEdge - fx < 1.1 ? C[1] : (fx - rx) / Math.max(1, rightEdge - rx) > 0.5 ? C[2] : C[3];
        if (glintHit < 0.06 && fx <= rx + 0.6) col = WHITE;
        else if (glintHit < 0.12 && fx <= rx + 0.6) col = C[7];
        p.dot(px, py, col, alpha);
      } else if (
        (hasCur && (px === iL - 1 || px === iR + 1)) ||
        (hasNext && px >= nL && px <= nR) ||
        (hasPrev && px >= pL && px <= pR && py < base - 1)
      ) {
        p.dot(px, py, C[0], alpha);
      }
    }
  }
}

function drawDiamondGlyph(p, cx, cy, r, col, rim, alpha) {
  if (r < 1 || alpha <= 0.02) return;
  p.line(cx, cy - r, cx + r, cy, col, alpha);
  p.line(cx + r, cy, cx, cy + r, rim, alpha);
  p.line(cx, cy + r, cx - r, cy, rim, alpha);
  p.line(cx - r, cy, cx, cy - r, col, alpha);
  p.dot(cx, cy, WHITE, alpha);
}

export function create(o) {
  const C = fit(o.palette ?? PAL.arcane, 8);
  const A = fit(o.accent ?? PAL.gold, 7);
  const R = new Rng(o.seed);
  const floor = () => 4;
  const ps = new Particles({ rng: R, ground: floor, sparks: [WHITE, A[5], C[5], C[3]] });
  const lights = new Lights();

  lights.add(0, -14, 48, C[4], 0.82, 0.42);
  lights.add(0, -18, 28, A[4], 0.72, 0.18);

  // 6 Faceted Crystal Spires placed on a 2.5D perspective ellipse (3 back, 3 front)
  const spires = [];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * 0.82 + (i / 6) * TAU + R.range(-0.08, 0.08);
    const rx = 28 + (i % 2) * 6;
    const ry = 12;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    spires.push({
      x,
      y,
      h: R.range(20, 31),
      w: R.range(4.4, 6.0),
      lean: Math.cos(a) * R.range(3, 6),
      delay: 0.03 + (i % 3) * 0.026,
      back: y < 0,
    });
  }

  for (let i = 0; i < 20; i++) {
    const a = R.range(0, TAU);
    const rad = R.range(6, 30);
    ps.spawn(
      i % 2 === 0 ? P.STAR : P.SPARK,
      Math.cos(a) * rad,
      Math.sin(a) * rad * 0.42 - 4,
      Math.cos(a) * R.range(18, 65),
      -R.range(65, 165),
      R.range(0.24, 0.50),
      i % 3 === 0 ? A[5] : i % 2 === 0 ? WHITE : C[5],
      R.range(0.9, 1.6),
      R.range(0, 0.08)
    );
  }

  let t = 0, shattered = false;

  const drawHexagram = (p) => {
    const u = clamp(t / 0.15);
    const fade = 1 - smooth(0.42, D - 0.04, t);
    if (fade <= 0.02) return;
    const rx = 36 * ease.outBack(u);
    const ry = rx * 0.42;
    const rot = t * 1.45;
    const hot = t < 0.07;

    // Two interlocked triangles (Hexagram Star — crisp dark shadow + bright rune lines + rotating vertex diamonds)
    for (let tri = 0; tri < 2; tri++) {
      const baseRot = rot * (tri === 0 ? 1 : -1) + tri * (Math.PI / 3);
      const pts = [0, 1, 2].map((k) => {
        const ang = baseRot + (k * TAU) / 3;
        return [Math.cos(ang) * rx, Math.sin(ang) * ry];
      });
      for (let k = 0; k < 3; k++) {
        const p0 = pts[k], p1 = pts[(k + 1) % 3];
        const col = hot ? WHITE : tri === 0 ? C[5] : A[5];
        p.line(p0[0], p0[1] + 1, p1[0], p1[1] + 1, C[0], fade * 0.72);
        p.line(p0[0], p0[1], p1[0], p1[1], col, fade * 0.95);
      }
      if (t < 0.50) {
        const gf = fade * (1 - smooth(0.32, 0.50, t));
        const dr = 2.6 + 0.7 * Math.sin(t * 24 + tri * 2);
        for (const pt of pts) {
          drawDiamondGlyph(p, pt[0], pt[1], dr, tri === 0 ? C[6] : A[5], C[2], gf);
          p.glow(pt[0], pt[1], 7, tri === 0 ? C[4] : A[4], 0.24 * gf);
        }
      }
    }
  };

  const drawSpires = (p, backLayer) => {
    for (const s of spires) {
      if (s.back !== backLayer) continue;
      const st = t - s.delay;
      if (st <= 0 || st >= 0.54) continue;
      const grow = ease.outBack(clamp(st / 0.11));
      const melt = 1 - smooth(0.32, 0.54, st);
      if (melt <= 0.05) continue;
      const glint = st > 0.07 && st < 0.30 ? (st - 0.07) / 0.23 : -1;
      drawFastCrystal(p, s.x, s.y, s.h * grow * (0.55 + 0.45 * melt), s.w * melt, s.lean, C, melt, st < 0.055, glint);
    }
  };

  return {
    update(dt) {
      t += dt;
      if (!shattered && t >= 0.36) {
        shattered = true;
        for (const s of spires) {
          for (let k = 0; k < 2; k++) {
            ps.spawn(
              P.MOTE,
              s.x,
              s.y - s.h * 0.7,
              R.range(-45, 45),
              -R.range(35, 95),
              R.range(0.18, 0.32),
              k === 0 ? WHITE : A[4],
              0.9
            );
          }
        }
      }
      ps.update(dt);
      lights.update(dt);
    },
    drawBack(p) {
      if (t >= D) return;
      drawHexagram(p);
      drawSpires(p, true);
      ps.draw(p, "back");
    },
    draw(p) {
      if (t >= D) return;
      // Central arcane mana spire beam + twin rising helical starlight ribbons
      if (t < 0.36) {
        const bf = 1 - smooth(0.12, 0.36, t);
        const bh = 56 * ease.outQuart(clamp(t / 0.09));
        const bw = 5.4 * bf * bf;
        p.glowLine(0, 0, 0, -bh, 8.5 * bf, C[4], 0.44 * bf);
        if (bw >= 1.6) {
          p.line(-bw - 1, 0, -bw - 1, -bh, C[0], bf * 0.65);
          p.line(bw + 1, 0, bw + 1, -bh, C[0], bf * 0.65);
          p.beam(0, 0, 0, -bh, bw, t < 0.07 ? WHITE : C[6], 1);
          p.line(0, 0, 0, -bh, WHITE, bf);
        } else {
          p.line(0, 0, 0, -bh, WHITE, bf);
        }
        // Rising twin starlight ribbons spiraling around the pillar
        if (bh > 12) {
          const rf = 1 - smooth(0.16, 0.36, t);
          for (let r = 0; r < 2; r++) {
            const ph = r * Math.PI + t * 22;
            const col = r === 0 ? A[5] : C[6];
            let px = Math.cos(ph) * 7 * bf;
            let py = -4;
            for (let y = -8; y >= -bh + 2; y -= 5) {
              const rad = (7.5 - (-y / bh) * 3.5) * (0.4 + 0.6 * bf);
              const nx = Math.cos(ph + y * 0.18) * rad;
              p.line(px, py, nx, y, col, rf * 0.9);
              px = nx;
              py = y;
            }
          }
        }
        if (t < 0.14) {
          const fk = 1 - t / 0.14;
          flare(p, 0, -18, 18 * fk, 0.85, C);
          sparkle(p, 0, -bh, 9 * fk, WHITE, A[4], 0.78);
        }
      }
      drawSpires(p, false);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
