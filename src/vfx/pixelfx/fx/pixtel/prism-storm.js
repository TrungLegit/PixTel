import { Particles, Bits, Lights, P, B, Rng, fit, sparkle, flare, star, crystal, clamp, ease, smooth, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Prism storm",
  desc: "Four spinning rainbow shuriken prism blades whirl around a faceted star-crystal spire crown, then shatter into an expanding 6-point prismatic star lattice.",
  tags: ["prism", "storm", "spin", "rainbow", "aoe", "non-circular", "one-shot"],
  size: [152, 152],
  origin: [76, 76],
  duration: 1.05,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#ff3366", "#ffaa22", "#ffee33", "#33ee88", "#33ddff", "#bb55ff", "#ffffff"],
    radius: 46,
    seed: 3,
  },
};

const SPIN_T = 0.64, D = meta.duration;

/** Draw one razor-swept shuriken prism blade at angle `ang` spanning from rIn to rOut (4 vertices -> super fast!). */
function drawShurikenBlade(p, ang, rIn, rOut, sweep, colMain, colBright, fade, hot) {
  const p0 = [Math.cos(ang) * rIn, Math.sin(ang) * rIn * 0.84];
  const pTip = [Math.cos(ang + sweep) * rOut, Math.sin(ang + sweep) * rOut * 0.84];
  const pLead = [Math.cos(ang + sweep * 0.52) * (rOut * 0.86), Math.sin(ang + sweep * 0.52) * (rOut * 0.86) * 0.84];
  const pTrail = [Math.cos(ang + sweep * 0.25) * (rIn + (rOut - rIn) * 0.42), Math.sin(ang + sweep * 0.25) * (rIn + (rOut - rIn) * 0.42) * 0.84];
  p.glowLine(p0[0], p0[1], pTip[0], pTip[1], 5, colMain, 0.34 * fade);
  p.poly(
    [p0, pLead, pTip, pTrail],
    (x, y) => {
      const dist = Math.hypot(x, y / 0.84);
      if (hot || dist > rOut * 0.8) return WHITE;
      return dist > rOut * 0.55 ? colBright : colMain;
    },
    fade * 0.94
  );
  // Razor white outer cutting edge
  p.polyline([p0, pLead, pTip], hot ? WHITE : colBright, fade);
}

export function create(o) {
  const C = fit(o.palette, 7), R = new Rng(o.seed), RMAX = clamp(o.radius ?? 46, 28, 56);
  const ps = new Particles({ rng: R, sparks: [WHITE, C[4], C[2], C[0]] });
  const bits = new Bits();
  const lights = new Lights();
  let t = 0, bursted = false;

  // 4 Miniature rainbow prism crystal spires staggered off-axis around the vortex core
  const spires = [
    { x: -20, y: 12, h: 24, w: 5.4, lean: -7, ramp: ["#181028", C[4], C[1], C[0], WHITE, WHITE] },
    { x: 20, y: 12, h: 24, w: 5.4, lean: 7, ramp: ["#181028", C[5], C[2], C[1], WHITE, WHITE] },
    { x: -9, y: -2, h: 20, w: 4.8, lean: -3, ramp: ["#181028", C[0], C[3], C[2], WHITE, WHITE] },
    { x: 9, y: -2, h: 20, w: 4.8, lean: 3, ramp: ["#181028", C[1], C[4], C[3], WHITE, WHITE] },
  ];

  lights.add(0, 0, 48, C[4], 0.72, 0.6);

  return {
    update(dt) {
      t += dt;
      if (t < SPIN_T * 0.88 && R.chance(0.7)) {
        const a = t * 14 + R.range(0, TAU), r = RMAX * R.range(0.55, 0.95);
        ps.spawn(
          P.MOTE,
          Math.cos(a) * r,
          Math.sin(a) * r * 0.84,
          -Math.sin(a) * 82,
          Math.cos(a) * 68,
          R.range(0.16, 0.28),
          C[R.int(0, 5)],
          0.8
        );
      }
      if (!bursted && t >= SPIN_T * 0.82) {
        bursted = true;
        const rem = D - t;
        lights.add(0, 0, 62, WHITE, 0.85, 0.16);
        lights.add(0, 0, 56, C[4], 0.75, rem * 0.75);
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU + R.range(-0.14, 0.14), sp = R.range(78, 140);
          ps.spawn(
            i % 3 === 0 ? P.STAR : P.SPARK,
            Math.cos(a) * 10,
            Math.sin(a) * 8,
            Math.cos(a) * sp,
            Math.sin(a) * sp * 0.84,
            R.range(0.16, rem - 0.05),
            i % 3 === 0 ? WHITE : C[i % 6],
            1
          );
        }
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU + R.range(-0.15, 0.15);
          const sp = R.range(60, 125);
          bits.add({
            kind: B.SHARD,
            x: Math.cos(a) * 12,
            y: Math.sin(a) * 10,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * 0.84,
            a,
            va: R.range(-14, 14),
            s: R.range(3.2, 5.6),
            c: C[i % 6],
            g: 0.12,
            drag: 2.4,
            life: R.range(0.18, rem - 0.05),
          });
        }
      }
      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },
    done() {
      return t >= D;
    },
    draw(p) {
      if (t >= D - 1e-4) return;
      const spinFade = 1 - smooth(SPIN_T - 0.08, SPIN_T + 0.16, t);

      // Phase 1: 4 Spinning Rainbow Shuriken Prism Blades + Rising Crystal Crown (ZERO round rings!)
      if (spinFade > 0.02) {
        const rot = t * 11.5;
        const grow = ease.outCubic(clamp(t / 0.22));
        const rOut = RMAX * (0.58 + 0.44 * grow);
        const rIn = 10 + 4 * grow;
        const stepShift = Math.floor(t * 9);
        const hot = t < 0.08;

        for (let q = 0; q < 4; q++) {
          const ang = rot + (q * Math.PI) / 2;
          const colMain = C[(q + stepShift) % 6];
          const colBright = C[(q + stepShift + 2) % 6];
          drawShurikenBlade(p, ang, rIn, rOut, 0.92, colMain, colBright, spinFade, hot);
        }

        // 4 rising rainbow prism spires
        for (const sp of spires) {
          crystal(p, sp.x, sp.y, sp.h * grow * spinFade, sp.w * spinFade, sp.lean * grow, sp.ramp, {
            a: spinFade,
            white: hot,
            glint: (t * 2.5) % 1,
          });
        }
      }

      // Phase 2: Expanding 6-Point Star-Crystal Prism Lattice Shatter (replaces circular band!)
      const w = (t - SPIN_T * 0.72) / (D - SPIN_T * 0.72 - 0.04);
      if (w > 0 && w < 1) {
        const wf = 1 - smooth(0.45, 1, w);
        const rTip = 14 + (RMAX + 12) * ease.outQuart(w);
        const rInner = rTip * 0.44;
        const rotStar = w * 0.75;
        const pts = star(0, 0, rInner, rTip, 6, rotStar).map(([x, y]) => [x, y * 0.84]);
        const hot = w < 0.14;
        if (hot) {
          flare(p, 0, 0, 18 * (1 - w / 0.14), 0.88, C);
        }
        for (let i = 0; i < pts.length; i++) {
          const a0 = pts[i], a1 = pts[(i + 1) % pts.length];
          const col = hot ? WHITE : C[i % 6];
          p.glowLine(a0[0], a0[1], a1[0], a1[1], 4.5, C[(i + 2) % 6], 0.3 * wf);
          p.line(a0[0], a0[1], a1[0], a1[1], col, wf);
          if (i % 2 === 0) p.dot(a0[0], a0[1], WHITE, wf);
        }
      }

      if (t < 0.16) sparkle(p, 0, 0, 11 * (1 - t / 0.16), WHITE, C[4], 0.72);
      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
