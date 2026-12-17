import { fit, clamp, smooth, ease, sparkle, Rng, WHITE } from "../../core/index.js";

export const meta = {
  name: "Eclipse Reap",
  desc: "5-step specular crimson-violet crescent scythe cleave with dark outer razor rim, white-rose tip flash, apex cross-sparkle, and void-tear trailing embers.",
  tags: ["melee", "cleave", "eclipse", "scythe", "pixtel", "one-shot"],
  size: [96, 96],
  origin: [48, 48],
  duration: 0.55,
  loop: false,
  fps: 24,
  bg: "dark",
  options: {
    palette: ["#1e081c", "#581c87", "#9f1239", "#e11d48", "#c084fc", "#fda4af", "#fff1f2", "#ffffff"],
    radius: 34,
    seed: 42,
  },
};

const D = meta.duration;

export function create(o) {
  const C = fit(o.palette, 8);
  const R = o.radius ?? 34;
  const rng = new Rng(o.seed ?? 42);
  const sparks = Array.from({ length: 22 }, (_, i) => ({
    a: rng.range(-Math.PI * 0.62, Math.PI * 0.62),
    r0: rng.range(R * 0.48, R * 0.84),
    sp: rng.range(12, 26),
    drift: rng.range(-0.30, 0.30),
    t0: rng.range(0.04, 0.20),
    life: rng.range(0.18, 0.32),
    col: i % 3 === 0 ? C[4] : i % 2 === 0 ? C[5] : C[3],
    shard: i % 4 === 0,
  }));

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
      const headU = ease.outCubic(clamp(t / 0.23));
      const tailU = smooth(0.11, 0.51, t);
      const fade = 1 - smooth(0.32, D - 0.01, t);
      if (fade <= 0.02 || tailU >= headU) return;

      const aStart = -Math.PI * 0.64 + tailU * Math.PI * 1.28;
      const aEnd = -Math.PI * 0.64 + headU * Math.PI * 1.28;
      const span = Math.max(0.01, aEnd - aStart);
      const hot = t < 0.07;

      // 1. 5-step specular crescent blade with dark outer razor rim & void-tear inner wake
      const steps = Math.max(48, Math.ceil(span * R * 1.55));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const a = aStart + u * span;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const edgeAlpha = fade * Math.min(1, u / 0.22);
        // Sculpted scythe taper: razor sharp tail & wicked wide hooked belly near u ~ 0.78
        const profile = Math.sin(Math.PI * Math.pow(u, 1.32));
        const thickness = (2.6 + 8.4 * profile) * (1 - 0.32 * tailU);

        // 1px dark razor outer rim (outside R) for ultra-crisp separation
        p.dot(ca * (R + 1.1), sa * (R + 1.1), C[0], edgeAlpha * 0.9);

        // 5-step radial shading from hot leading edge inward into deep void-crimson wake
        for (let d = 0; d <= thickness; d += 0.75) {
          const r = R - d;
          const q = d / Math.max(1, thickness);
          let col;
          if (hot && q < 0.45) col = WHITE;
          else if (q < 0.16 && u > 0.42) col = WHITE;
          else if (q < 0.28) col = C[6];
          else if (q < 0.46) col = C[5];
          else if (q < 0.72) col = C[3];
          else if (q < 0.88) col = C[2];
          else col = C[1];
          // Jagged void-tear serration along innermost trailing edge
          if (q > 0.86 && (((i >> 1) + (Math.floor(t * 24) & 1)) % 3 === 0)) continue;
          p.dot(ca * r, sa * r, col, edgeAlpha);
        }

        // Secondary thin inner eclipse-violet echo filament
        if (u > 0.25 && u < 0.92 && thickness > 3.5) {
          const ri = R - thickness - 2.2;
          p.dot(ca * ri, sa * ri, C[4], edgeAlpha * 0.65);
        }

        if (i % 10 === 0 && u > 0.30) {
          p.glow(ca * (R - 2), sa * (R - 2), 5.5, u > 0.75 ? C[5] : C[4], 0.34 * fade * u);
        }
      }

      // 2. Apex cross-sparkle & white-rose glint right at the scythe leading tip
      if (t < 0.34) {
        const tx = Math.cos(aEnd) * (R - 1);
        const ty = Math.sin(aEnd) * (R - 1);
        const arm = (t < 0.14 ? 7.5 : 5.5) * (1 - smooth(0.16, 0.34, t));
        sparkle(p, tx, ty, arm, WHITE, C[5], 0.75 * fade);
      }

      // 3. Void-tear trailing embers & spinning crescent shards
      for (const s of sparks) {
        const age = t - s.t0;
        if (age < 0 || age >= s.life) continue;
        const u = age / s.life;
        const dist = s.r0 + ease.outCubic(u) * s.sp * 0.48;
        const ang = s.a + u * s.drift;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const px = ca * dist;
        const py = sa * dist;
        const ea = (1 - smooth(0.45, 1, u)) * fade;
        // Dark violet tail + hot core
        p.dot(px - ca * 1.4, py - sa * 1.4, C[1], ea * 0.85);
        p.dot(px, py, u < 0.25 ? WHITE : s.col, ea);
        if (s.shard && u < 0.65) {
          p.dot(px + sa, py - ca, C[6], ea * 0.75);
          p.glow(px, py, 3.2, s.col, 0.25 * ea);
        }
      }
    },
  };
}
