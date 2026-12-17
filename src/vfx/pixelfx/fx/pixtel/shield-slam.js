import { Particles, Bits, Lights, P, PF, B, Rng, fit, flare, sparkle, clamp, ease, smooth, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "Shield slam",
  desc: "Heraldic golden-prism kite shield lunges forward with metallic specular sweep, unleashing a 3-prong shock-chevron, molten ground fissures, and flying prism/stone shards.",
  tags: ["knight", "shield", "bash", "cone", "prism", "directional", "pixtel", "one-shot"],
  size: [152, 128],
  origin: [28, 70],
  duration: 0.58,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: PAL.holy,
    accent: PAL.fire,
    seed: 23,
  },
};

const D = meta.duration;
const RIM = 0x1c1008;

/** Fast stepped directional crescent-chevron (touches only drawn pixels — 0 large empty bbox scans). */
function drawShockChevron(p, ox, oy, rad, span, thick, colCore, colBody, colRim, alpha, hot) {
  if (alpha <= 0.02 || rad < 4) return;
  const steps = Math.max(28, Math.ceil(rad * span * 2.5));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const ang = -span + u * span * 2;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    // Pointed chevron bulge at center (ang ~ 0) for crisp aggressive silhouette
    const centerBias = 1 - Math.abs(u - 0.5) * 2;
    const rOuter = rad + centerBias * 6.5;
    const w = Math.max(1, thick * Math.sin(u * Math.PI));
    const ex = ox + ca * (rOuter + 1);
    const ey = oy + sa * (rOuter + 1);
    p.dot(ex, ey, hot ? WHITE : colRim, alpha * 0.82);
    for (let d = 0; d <= w; d += 0.75) {
      const rr = rOuter - d;
      const x = ox + ca * rr;
      const y = oy + sa * rr;
      const col = hot || d <= 0.9 ? WHITE : d < w * 0.55 ? colCore : colBody;
      p.dot(x, y, col, alpha);
    }
    p.dot(ox + ca * (rOuter - w - 1), oy + sa * (rOuter - w - 1), RIM, alpha * 0.65);
  }
}

export function create(o) {
  const C = fit(o.palette ?? PAL.holy, 7);
  const A = fit(o.accent ?? PAL.fire, 7);
  const R = new Rng(o.seed);
  const floor = () => 6;
  const ps = new Particles({ rng: R, ground: floor, sparks: [WHITE, C[5], A[5], A[3]] });
  const bits = new Bits({ ground: floor });
  const lights = new Lights();

  lights.add(18, -12, 46, C[4], 0.88, 0.28);
  lights.add(42, -10, 34, A[5], 0.72, 0.20);

  // Forward impact sparks in battering cone
  for (let i = 0; i < 22; i++) {
    const a = R.range(-0.74, 0.74);
    const sp = R.range(90, 220);
    ps.spawn(
      P.SPARK,
      16,
      -12 + R.range(-6, 6),
      Math.cos(a) * sp,
      Math.sin(a) * sp - 18,
      R.range(0.15, 0.36),
      i % 3 === 0 ? WHITE : i % 2 === 0 ? C[5] : A[5],
      1,
      R.range(0, 0.03)
    );
  }
  // Golden prism shards + heavy stone floor chunks
  const stoneRamp = ["#181210", "#3a2e28", "#6b594d", "#a68e74", "#ebd7b8"];
  for (let i = 0; i < 10; i++) {
    const a = R.range(-0.66, 0.66);
    const sp = R.range(58, 152);
    const isStone = i >= 6;
    bits.add({
      kind: isStone ? B.CHUNK : B.SHARD,
      x: isStone ? 20 + R.range(0, 12) : 18,
      y: isStone ? 2 : -12,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - (isStone ? 52 : 24),
      g: isStone ? 0.75 : 0.45,
      drag: isStone ? 1.0 : 1.6,
      bounce: 0.38,
      life: R.range(0.24, 0.44),
      a: R.range(0, Math.PI * 2),
      va: R.range(-18, 18),
      s: isStone ? R.range(1.6, 2.3) : R.range(2.2, 3.8),
      c: R.pick([WHITE, C[4], C[5], A[4], A[5]]),
      ramp: isStone ? stoneRamp : undefined,
    });
  }
  for (let i = 0; i < 6; i++) {
    ps.spawn(
      P.DUST,
      R.range(8, 30),
      4,
      R.range(24, 78),
      -R.range(8, 22),
      R.range(0.22, 0.40),
      C[2],
      R.range(0.9, 1.4),
      i * 0.014,
      PF.BACK
    );
  }

  let t = 0;
  return {
    update(dt) {
      t += dt;
      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },
    drawBack(p) {
      if (t >= D) return;
      // 3 jagged molten ground fault fissures radiating forward with dark shadow lip
      const crFade = 1 - smooth(0.28, D - 0.04, t);
      if (crFade > 0.02) {
        const reach = 14 + 60 * ease.outCubic(clamp(t / 0.21));
        const rays = [-0.34, 0.0, 0.34];
        for (let rIdx = 0; rIdx < 3; rIdx++) {
          const ang = rays[rIdx];
          let px = 8, py = 2;
          for (let step = 1; step <= 4; step++) {
            const d = (reach * step) / 4;
            const jag = (step % 2 === 0 ? 1 : -1) * (rIdx === 1 ? 2.2 : 1.6);
            const nx = 8 + Math.cos(ang) * d;
            const ny = 2 + Math.sin(ang) * d * 0.50 + jag;
            p.line(px, py + 1, nx, ny + 1, RIM, crFade * 0.85);
            p.line(px, py, nx, ny, step === 4 && t < 0.18 ? WHITE : rIdx === 1 ? C[5] : A[5], crFade * 0.95);
            px = nx;
            py = ny;
          }
          p.glow(px, py, 10, rIdx === 1 ? C[4] : A[4], 0.28 * crFade);
        }
      }
      ps.draw(p, "back");
    },
    draw(p) {
      if (t >= D) return;

      // 1. Heraldic Kite-Shield Crest with 5-step metallic bevel, dark outer rim & diagonal specular sweep
      if (t < 0.27) {
        const su = clamp(t / 0.10);
        const shrink = 1 - smooth(0.17, 0.27, t);
        const sx = 6 + 16 * ease.outBack(su);
        const hot = t < 0.05;
        const hHalf = 12.5 * (0.4 + 0.6 * shrink);
        const wFront = 6.5 * shrink;
        const wBack = 7.5 * shrink;
        const sweepDiag = -16 + (t / 0.24) * 34; // sweeping specular glint across shield face
        const pts = [
          [sx + wFront, -12],
          [sx - 1, -12 - hHalf],
          [sx - wBack, -12 - hHalf * 0.72],
          [sx - wBack, -12 + hHalf * 0.72],
          [sx - 1, -12 + hHalf],
        ];
        p.poly(
          pts,
          (x, y) => {
            if (hot) return WHITE;
            const ly = y + 12;
            const lx = x - sx;
            // Sweeping diagonal metallic sheen
            if (Math.abs(lx * 1.1 + ly - sweepDiag) < 1.8) return WHITE;
            // Heraldic raised cross crest
            if (Math.abs(ly) < 1.5 || Math.abs(lx + 1.2) < 1.3) return lx > -1 ? WHITE : C[6];
            // Top-left sunlit metallic bevel vs bottom-right warm bronze shadow
            if (ly < -1 && lx > -3) return C[5];
            if (ly < 0) return C[4];
            return lx > 0 ? C[3] : C[2];
          },
          1
        );
        // Dark ink outer rim + sunlit upper bevel edge
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          const topLit = i === 0 || i === 1;
          p.line(a[0] + (topLit ? 0 : -1), a[1] + (topLit ? -1 : 1), b[0] + (topLit ? 0 : -1), b[1] + (topLit ? -1 : 1), RIM, shrink * 0.9);
          p.line(a[0], a[1], b[0], b[1], topLit ? WHITE : C[5], shrink);
        }
        p.glow(sx + 2, -12, 22 * shrink, C[4], 0.46 * shrink);
      }

      // 2. 3-Prong Directional Shock-Chevron + Fiery Echo Wave
      for (let wIdx = 0; wIdx < 2; wIdx++) {
        const wt = t - wIdx * 0.05;
        if (wt <= 0 || wt >= 0.38) continue;
        const wu = clamp(wt / 0.31);
        const rad = 16 + 56 * ease.outQuart(wu);
        const wFade = 1 - smooth(0.18, 0.38, wt);
        const span = 0.76 - wIdx * 0.14;
        const thick = (wIdx === 0 ? 5.0 : 2.8) * (1 - wu * 0.62);
        drawShockChevron(
          p,
          10,
          -12,
          rad,
          span,
          thick,
          wIdx === 0 ? C[5] : A[5],
          wIdx === 0 ? A[4] : A[3],
          wIdx === 0 ? C[6] : A[5],
          wFade,
          wt < 0.055
        );
        // 3 sharp spear-prongs punching ahead along [-0.36, 0, +0.36]
        if (wIdx === 0 && wt < 0.24) {
          const pf = 1 - smooth(0.12, 0.24, wt);
          for (const pa of [-0.36, 0, 0.36]) {
            const ca = Math.cos(pa), sa = Math.sin(pa);
            const r0 = rad + 2;
            const r1 = rad + (pa === 0 ? 15 : 10);
            p.line(10 + ca * r0, -12 + sa * r0, 10 + ca * r1, -12 + sa * r1, WHITE, pf);
            p.line(10 + ca * r0, -11 + sa * r0, 10 + ca * (r1 - 2), -11 + sa * (r1 - 2), A[5], pf * 0.85);
          }
        }
        p.glow(10 + rad * 0.88, -12, 16, wIdx === 0 ? C[4] : A[4], 0.32 * wFade);
      }

      if (t < 0.12) {
        const fk = 1 - t / 0.12;
        flare(p, 22, -12, 16 * fk, 0.85, C);
        sparkle(p, 22, -12, 10 * fk, WHITE, C[4], 0.8);
      }

      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
