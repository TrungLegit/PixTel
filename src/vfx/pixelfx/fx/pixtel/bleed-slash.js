import { fit, clamp, smooth, ease, sparkle, Rng, WHITE } from "../../core/index.js";

export const meta = {
  name: "Bleed Slash",
  desc: "Tapered razor-crescent crimson X-cleave with hot white core, dark ink backing rim, intersection cross-flash, and directional arterial droplet spray.",
  tags: ["bleed", "crit", "slash", "pixtel", "one-shot"],
  size: [64, 64],
  origin: [32, 32],
  duration: 0.45,
  loop: false,
  fps: 24,
  bg: "dark",
  options: {
    palette: ["#260610", "#6e0d24", "#be123c", "#f43f5e", "#fb7185", "#fecdd3", "#fff1f2", "#ffffff"],
    seed: 13,
  },
};

const D = meta.duration;

export function create(o) {
  const C = fit(o.palette, 8);
  const rng = new Rng(o.seed ?? 13);
  const drops = Array.from({ length: 14 }, (_, i) => {
    // Directional spray aligned with the two X-slash vectors
    const slashDir = i % 2 === 0 ? 1 : -1;
    const spread = rng.range(-0.35, 0.35);
    const sp = rng.range(26, 66);
    const vx = slashDir * sp * Math.cos(0.65 + spread);
    const vy = sp * Math.sin(0.65 + spread) - rng.range(10, 28);
    return {
      x0: rng.range(-7, 7),
      y0: rng.range(-6, 5),
      vx,
      vy,
      t0: (i % 2 === 0 ? 0.04 : 0.11) + rng.range(0, 0.06),
      life: rng.range(0.18, 0.27),
      big: i % 3 === 0,
    };
  });

  let t = 0;
  return {
    update(dt) {
      t += dt;
    },
    done() {
      return t >= D;
    },
    draw(p) {
      if (t >= D) return;

      const drawCrescentCut = (x0, y0, x1, y1, bowX, bowY, startT) => {
        const age = t - startT;
        if (age <= 0) return;
        const u = ease.outCubic(clamp(age / 0.12));
        const tail = smooth(0.09, 0.31, age);
        const fade = 1 - smooth(startT + 0.15, D - 0.02, t);
        if (fade <= 0.02 || tail >= u) return;

        const steps = 48;
        const dx = x1 - x0, dy = y1 - y0;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        // Unit normal pointing toward convex outer cutting edge
        const nx = -dy / len, ny = dx / len;
        const bowSign = nx * bowX + ny * bowY >= 0 ? 1 : -1;
        const ox = nx * bowSign, oy = ny * bowSign;

        for (let i = 0; i <= steps; i++) {
          const s = i / steps;
          if (s < tail || s > u) continue;
          const arc = Math.sin(s * Math.PI);
          // Quadratic curved razor-crescent spine
          const px = x0 + dx * s + bowX * arc;
          const py = y0 + dy * s + bowY * arc;
          const w = 0.7 + 2.4 * arc * (1 - 0.35 * tail);
          const leading = s > u - 0.20 && u < 0.96;

          // Dark arterial ink backing rim behind the trailing edge for ultra-crisp contrast
          p.dot(px - ox * (w + 1), py - oy * (w + 1), C[0], fade * 0.92);
          p.dot(px + ox * 1.1, py + oy * 1.1, C[0], fade * 0.7);

          // Multi-step crimson razor bevel: hot white cutting spine -> rose -> crimson -> deep wine
          p.dot(px, py, leading || (arc > 0.55 && age < 0.14) ? WHITE : C[6], fade);
          if (w > 1.0) {
            p.dot(px - ox * 1, py - oy * 1, s > 0.25 && s < 0.78 ? C[4] : C[3], fade);
          }
          if (w > 1.8) {
            p.dot(px - ox * 2, py - oy * 2, C[2], fade * 0.9);
          }
          if (w > 2.5) {
            p.dot(px - ox * 3, py - oy * 3, C[1], fade * 0.75);
          }
        }
        // Razor tip glint while cutting
        if (u < 0.96) {
          const arcEnd = Math.sin(u * Math.PI);
          p.dot(x0 + dx * u + bowX * arcEnd, y0 + dy * u + bowY * arcEnd, WHITE, fade);
        }
        p.glow((x0 + x1) * 0.5 + bowX * 0.5, (y0 + y1) * 0.5 + bowY * 0.5, 10, C[4], 0.30 * fade);
      };

      // Asymmetric curved X-cleave
      drawCrescentCut(-18, -15, 18, 15, 3.8, -3.4, 0.0);
      drawCrescentCut(17, -15, -17, 15, -3.8, -3.4, 0.075);

      // Center intersection cross-sparkle on second cleave snap
      if (t >= 0.075 && t < 0.21) {
        const ck = 1 - (t - 0.075) / 0.135;
        sparkle(p, 0, -1, 6.5 * ck, WHITE, C[4], 0.72 * ck);
      }

      // Directional crimson droplet spray with velocity streak & gravity
      for (const d of drops) {
        const age = t - d.t0;
        if (age < 0 || age >= d.life) continue;
        const u = age / d.life;
        const x = d.x0 + d.vx * age;
        const y = d.y0 + d.vy * age + 110 * age * age;
        const vyNow = d.vy + 220 * age;
        const sp = Math.sqrt(d.vx * d.vx + vyNow * vyNow) || 1;
        const tx = (d.vx / sp) * 1.5;
        const ty = (vyNow / sp) * 1.5;
        const da = 1 - smooth(0.50, 1, u);
        p.dot(x - tx, y - ty, C[1], da * 0.85);
        p.dot(x, y, u < 0.22 ? C[6] : C[3], da);
        if (d.big && u < 0.65) p.dot(x, y + 1, C[0], da * 0.75);
      }
    },
  };
}
