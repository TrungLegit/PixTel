import { Particles, Bits, Lights, P, B, Rng, fit, sparkle, clamp, ease, smooth, WHITE } from "../../core/index.js";

export const meta = {
  name: "Sonic wave",
  desc: "Four staggered razor V-chevron crystal shockblades and Mach speed-needles blasting forward in a piercing wedge.",
  tags: ["ice", "crystal", "sonic", "wave", "directional", "non-circular", "one-shot"],
  size: [144, 88],
  origin: [16, 44],
  duration: 0.62,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#0c1430", "#1f4f94", "#2f7fcc", "#58b4ec", "#9bdcff", "#d8f4ff", "#ffffff"],
    range: 106,
    seed: 7,
  },
};

const D = meta.duration;

export function create(o) {
  const C = fit(o.palette, 7);
  const R = new Rng(o.seed);
  const RNG = Math.min(118, o.range ?? 106);
  const ps = new Particles({ rng: R, sparks: [WHITE, C[5], C[4], C[3]] });
  const bits = new Bits();
  const lights = new Lights();

  lights.add(10, 0, 32, C[4], 0.72, 0.24);
  for (let i = 0; i < 14; i++) {
    const a = R.range(-0.38, 0.38);
    const sp = R.range(78, 175);
    ps.spawn(
      i % 2 === 0 ? P.STAR : P.SPARK,
      6,
      R.range(-5, 5),
      Math.cos(a) * sp,
      Math.sin(a) * sp,
      R.range(0.24, 0.48),
      i % 3 === 0 ? WHITE : C[5],
      R.range(1.0, 1.8),
      R.range(0, 0.1)
    );
  }
  for (let i = 0; i < 8; i++) {
    const a = R.range(-0.34, 0.34);
    const sp = R.range(95, 165);
    bits.add({
      kind: B.SHARD,
      x: 8,
      y: R.range(-4, 4),
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      a,
      va: R.range(-6, 6),
      s: R.range(3.0, 5.5),
      c: i % 2 === 0 ? C[5] : C[4],
      g: 0,
      drag: 1.8,
      life: R.range(0.22, 0.44),
    });
  }

  // Horizontal Mach slipstream speed-needles
  const needles = Array.from({ length: 6 }, (_, i) => ({
    y: (i - 2.5) * 9.5 + R.range(-1.5, 1.5),
    len: R.range(16, 30),
    delay: R.range(0, 0.14),
    spd: R.range(0.75, 1.15),
  }));

  let t = 0;

  return {
    update(dt) {
      t += dt;
      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },
    done() {
      return t >= D;
    },
    draw(p) {
      if (t >= D - 1e-4) return;

      // 4 staggered Razor V-Chevron Crystal Shockblades slicing along +X (ZERO oval rings!)
      for (let i = 0; i < 4; i++) {
        const delay = i * 0.068;
        const u = (t - delay) / (D - 0.22);
        if (u <= 0 || u >= 1) continue;
        const k = ease.outCubic(u);
        const fade = (1 - smooth(0.55, 1.0, u)) * (i === 0 ? 1 : 0.94);
        const noseX = 12 + (RNG - 10) * k;
        const spanY = 7 + 23 * k;
        const sweepBack = 9 + 15 * k;
        const bladeThick = (4.6 - 1.8 * u) * (i === 0 ? 1.1 : 0.92);
        const wingX = noseX - sweepBack;
        const innerNose = noseX - bladeThick * 1.45;
        const innerWingX = wingX - bladeThick * 0.5;
        const hot = u < 0.22;

        // Sharp light glow along both swept V-wings
        p.glowLine(wingX, -spanY, noseX, 0, 5, C[4], 0.34 * fade);
        p.glowLine(wingX, spanY, noseX, 0, 5, C[4], 0.34 * fade);

        // Crisp swept V-chevron blade polygon (6 vertices -> blazing fast!)
        p.poly(
          [
            [wingX, -spanY],
            [noseX, 0],
            [wingX, spanY],
            [innerWingX, spanY * 0.86],
            [innerNose, 0],
            [innerWingX, -spanY * 0.86],
          ],
          (x, y) => {
            const leadDist = noseX - x - (Math.abs(y) / Math.max(1, spanY)) * sweepBack;
            if (hot || leadDist < 1.35) return WHITE;
            return leadDist < bladeThick * 0.85 ? C[5] : C[3];
          },
          fade * 0.96
        );
        // Razor leading white highlight edge
        p.polyline([[wingX, -spanY], [noseX, 0], [wingX, spanY]], hot ? WHITE : C[6], fade);
      }

      // Piercing horizontal Mach speed-needles
      for (const nd of needles) {
        const nu = (t - nd.delay) / 0.32;
        if (nu <= 0 || nu >= 1) continue;
        const x1 = 10 + (RNG - 8) * ease.outCubic(nu) * nd.spd;
        const x0 = Math.max(2, x1 - nd.len * (1 - 0.35 * nu));
        const nf = 1 - smooth(0.55, 1, nu);
        p.line(x0, nd.y, x1, nd.y, (s) => (s > 0.72 ? WHITE : C[4]), nf * 0.85);
      }

      if (t < 0.14) {
        sparkle(p, 8, 0, 10 * (1 - t / 0.14), WHITE, C[4], 0.75);
      }
      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
