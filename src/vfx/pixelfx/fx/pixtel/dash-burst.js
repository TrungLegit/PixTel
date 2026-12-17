import { Particles, Lights, P, PF, Rng, fit, sparkle, clamp, ease, smooth, WHITE } from "../../core/index.js";

export const meta = {
  name: "Dash burst",
  desc: "Razor V-chevron aerodynamic wind-blade with dark contrast trailing edge, high-contrast slipstream streaks, and directional trailing sparks.",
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

/** Crisp swept aerodynamic V-chevron wake (fast parametric draw, dark trailing ink rim + hot white nose). */
function drawAeroChevron(p, tipX, wingH, sweepBack, thick, cCore, cEdge, cRim, alpha, hot) {
  if (alpha <= 0.02 || wingH < 2) return;
  const steps = Math.max(18, Math.ceil(wingH * 2.1));
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i <= steps; i++) {
      const u = i / steps; // 0 = nose tip, 1 = wingtip
      const y = side * wingH * u;
      const xLead = tipX - sweepBack * Math.pow(u, 1.25);
      const w = Math.max(1, thick * (1 - u * 0.72));
      // Crisp dark backing rim behind chevron wake
      p.dot(xLead - w - 1, y, cRim, alpha * 0.78);
      for (let d = 0; d <= w; d += 0.75) {
        const col = hot || d < 0.85 || (u < 0.18 && d < 1.8) ? WHITE : d < w * 0.55 ? cCore : cEdge;
        p.dot(xLead - d, y, col, alpha * (1 - u * 0.25));
      }
    }
  }
}

export function create(o) {
  const C = fit(o.palette, 7);
  const A = fit(o.accent ?? o.palette, 5);
  const R = new Rng(o.seed);
  const ps = new Particles({ rng: R, sparks: [WHITE, A[3], C[4], C[2]] });
  const lights = new Lights();

  lights.add(12, 0, 36, C[4], 0.75, 0.22);
  lights.add(30, 0, 24, A[3], 0.58, 0.28);

  // Kicked-back wake dust puffs
  for (let i = 0; i < 8; i++) {
    const sp = R.range(28, 78);
    const vy = R.range(-18, 18);
    ps.spawn(
      P.DUST,
      R.range(-8, 6),
      R.range(-5, 5),
      -sp,
      vy,
      R.range(0.20, 0.38),
      C[2],
      R.range(0.9, 1.45),
      i * 0.012,
      PF.BACK
    );
  }

  // Forward slipstream directional sparks & wind motes
  for (let i = 0; i < 18; i++) {
    const a = R.range(-0.24, 0.24);
    const sp = R.range(115, 245);
    const y0 = R.range(-12, 12);
    ps.spawn(
      i % 3 === 0 ? P.MOTE : P.SPARK,
      R.range(-2, 14),
      y0,
      Math.cos(a) * sp,
      Math.sin(a) * sp * 0.42,
      R.range(0.14, 0.29),
      i % 4 === 0 ? WHITE : i % 2 === 0 ? A[3] : C[4],
      1,
      R.range(0, 0.045)
    );
  }

  const streaks = [
    { y: -12, x0: -12, x1: 58, delay: 0.0, hold: 0.21, col: C[4] },
    { y: -5, x0: -6, x1: 74, delay: 0.01, hold: 0.25, col: WHITE },
    { y: 0, x0: -4, x1: 80, delay: 0.0, hold: 0.26, col: A[3] },
    { y: 5, x0: -14, x1: 64, delay: 0.022, hold: 0.23, col: C[5] },
    { y: 11, x0: -10, x1: 50, delay: 0.016, hold: 0.19, col: C[3] },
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

      // 1. Razor V-Chevron Aerodynamic Wake + Accent Inner Swallowtail
      if (t < 0.28) {
        const u = clamp(t / 0.24);
        const tipX = 12 + 50 * ease.outQuart(u);
        const wingH = 15 + 6 * ease.outCubic(u);
        const sweepBack = 16 + 7 * u;
        const fade = 1 - smooth(0.13, 0.28, t);
        const hot = t < 0.065;
        const thick = 4.2 * (1 - u * 0.62);

        drawAeroChevron(p, tipX, wingH, sweepBack, thick, C[5], C[3], C[0], fade, hot);
        p.glow(tipX - 2, 0, 14, C[4], 0.42 * fade);

        if (t > 0.02 && t < 0.23) {
          drawAeroChevron(p, tipX - 11, wingH * 0.72, sweepBack * 0.78, Math.max(1.2, thick * 0.58), A[3], A[2], C[0], fade * 0.9, false);
        }

        if (t < 0.10) {
          sparkle(p, tipX + 1, 0, 8 * (1 - t / 0.10), WHITE, A[3], 0.78);
        }
      }

      // 2. Five staggered high-contrast razor slipstream speed lines
      for (const s of streaks) {
        const su = (t - s.delay) / s.hold;
        if (su <= 0 || su >= 1.32) continue;
        const head = s.x0 + (s.x1 - s.x0) * ease.outExpo(clamp(su));
        const tail = s.x0 + (s.x1 - s.x0) * smooth(0.16, 1.24, su);
        const fade = 1 - smooth(0.75, 1.32, su);
        if (head - tail > 2 && fade > 0.02) {
          p.line(tail, s.y + 1, head, s.y + 1, C[0], fade * 0.55);
          p.line(tail, s.y, head, s.y, (q) => (q > 0.72 ? WHITE : q > 0.35 ? s.col : C[3]), fade);
          if (su < 0.55) p.px(head, s.y, WHITE);
        }
      }

      // 3. Helical slipstream wind ribbon corkscrewing along the dash vector
      if (t < 0.34) {
        const rf = 1 - smooth(0.18, 0.34, t);
        const xMax = 10 + 56 * ease.outCubic(clamp(t / 0.26));
        const xMin = -10 + 46 * smooth(0.05, 0.32, t);
        let prevX = xMin, prevY = Math.sin(xMin * 0.22 - t * 38) * 5;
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
