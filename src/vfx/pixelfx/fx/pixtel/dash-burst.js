import { Particles, Lights, P, PF, Rng, fit, sparkle, clamp, ease, smooth, WHITE } from "../../core/index.js";

export const meta = {
  name: "Dash burst",
  desc: "Aerodynamic swept swallowtail wind-blade and four tapered chroma slipstream streaks centered on the dash vector.",
  tags: ["dash", "wind", "speed", "directional", "slipstream", "pixtel", "one-shot"],
  size: [116, 76],
  origin: [28, 38],
  duration: 0.48,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#120924", "#3b1d6e", "#7a38c8", "#c855ff", "#ff82e6", "#ffe6fa", "#ffffff"],
    accent: ["#2a1806", "#86520c", "#f0b424", "#ffe066", "#ffffff"],
    seed: 19,
  },
};

const D = meta.duration;

export function create(o) {
  const C = fit(o.palette, 7);
  const A = fit(o.accent ?? o.palette, 5);
  const R = new Rng(o.seed);
  const ps = new Particles({ rng: R, sparks: [WHITE, A[3], C[4], C[2]] });
  const lights = new Lights();

  lights.add(12, 0, 36, C[4], 0.75, 0.22);
  lights.add(28, 0, 24, A[3], 0.58, 0.28);

  // Soft kicked-back wake puffs & sparks skidding behind (-X)
  for (let i = 0; i < 8; i++) {
    const sp = R.range(26, 74);
    const vy = R.range(-18, 18);
    ps.spawn(
      P.DUST,
      R.range(-8, 6),
      R.range(-5, 5),
      -sp,
      vy,
      R.range(0.22, 0.40),
      C[2],
      R.range(0.9, 1.45),
      i * 0.012,
      PF.BACK
    );
  }

  // Forward slipstream sparks & wind motes racing along +X
  for (let i = 0; i < 16; i++) {
    const a = R.range(-0.26, 0.26);
    const sp = R.range(105, 235);
    const y0 = R.range(-11, 11);
    ps.spawn(
      i % 3 === 0 ? P.MOTE : P.SPARK,
      R.range(-2, 12),
      y0,
      Math.cos(a) * sp,
      Math.sin(a) * sp * 0.45,
      R.range(0.14, 0.30),
      i % 4 === 0 ? WHITE : i % 2 === 0 ? A[3] : C[4],
      1,
      R.range(0, 0.05)
    );
  }

  const streaks = [
    { y: -11, x0: -12, x1: 56, delay: 0.0, hold: 0.22, col: C[4] },
    { y: -3, x0: -6, x1: 72, delay: 0.012, hold: 0.26, col: WHITE },
    { y: 4, x0: -14, x1: 62, delay: 0.026, hold: 0.24, col: A[3] },
    { y: 10, x0: -10, x1: 48, delay: 0.018, hold: 0.20, col: C[3] },
  ];

  let t = 0;
  return {
    update(dt) {
      t += dt;
      ps.update(dt);
      lights.update(dt);
    },
    drawBack(p) {
      if (t >= D) return;
      ps.draw(p, "back");
    },
    draw(p) {
      if (t >= D) return;

      // 1. Curved Swallowtail Sonic Wind-Blade sweeping symmetrically along +X
      if (t < 0.28) {
        const u = clamp(t / 0.24);
        const cx = -6 + 46 * ease.outQuart(u);
        const rad = 18 + 6 * ease.outCubic(u);
        const fade = 1 - smooth(0.13, 0.28, t);
        const hot = t < 0.07;
        const thick = 3.6 * (1 - u * 0.65);

        p.arc(
          cx,
          0,
          rad,
          (q) => Math.max(0.8, thick * Math.sin(q * Math.PI)),
          -0.82,
          0.82,
          hot ? WHITE : C[5],
          fade
        );
        p.glow(cx + rad, 0, 14, C[4], 0.42 * fade);

        if (t > 0.02 && t < 0.23) {
          p.arc(
            cx - 9,
            0,
            rad * 0.78,
            (q) => Math.max(0.7, 2.0 * (1 - u * 0.5) * Math.sin(q * Math.PI)),
            -0.68,
            0.68,
            A[3],
            fade * 0.9
          );
        }

        if (t < 0.10) {
          sparkle(p, cx + rad, 0, 8 * (1 - t / 0.10), WHITE, A[3], 0.75);
        }
      }

      // 2. Four staggered razor-sharp slipstream speed lines
      for (const s of streaks) {
        const su = (t - s.delay) / s.hold;
        if (su <= 0 || su >= 1.32) continue;
        const head = s.x0 + (s.x1 - s.x0) * ease.outExpo(clamp(su));
        const tail = s.x0 + (s.x1 - s.x0) * smooth(0.16, 1.24, su);
        const fade = 1 - smooth(0.75, 1.32, su);
        if (head - tail > 2 && fade > 0) {
          p.glowLine(tail, s.y, head, s.y, 4, C[4], 0.26 * fade);
          p.line(tail, s.y, head, s.y, (q) => (q > 0.72 ? WHITE : q > 0.35 ? s.col : C[3]), fade);
          if (su < 0.55) p.px(head, s.y, WHITE);
        }
      }

      // 3. Helical slipstream wind ribbon corkscrewing down the center axis
      if (t < 0.34) {
        const rf = 1 - smooth(0.18, 0.34, t);
        const xMax = 10 + 54 * ease.outCubic(clamp(t / 0.26));
        const xMin = -10 + 46 * smooth(0.05, 0.32, t);
        let prevX = xMin;
        let prevY = Math.sin(xMin * 0.22 - t * 38) * 5;
        for (let x = xMin + 4; x <= xMax; x += 4) {
          const y = Math.sin(x * 0.22 - t * 38) * 5;
          p.line(prevX, prevY, x, y, x > xMax - 12 ? WHITE : C[4], rf * 0.85);
          prevX = x;
          prevY = y;
        }
      }

      ps.draw(p);
      lights.draw(p);
    },
  };
}
