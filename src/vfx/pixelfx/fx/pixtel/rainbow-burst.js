import { Particles, Bits, Lights, P, B, Rng, fit, flare, sparkle, clamp, ease, smooth, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Rainbow burst",
  desc: "Blazing 360-degree faceted prismatic crystal beams, iridescent shards, and rotating diamond core erupting for Prism Dragon.",
  tags: ["prism", "rainbow", "burst", "dragon", "star", "one-shot"],
  size: [168, 168],
  origin: [84, 84],
  duration: 0.90,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#ff3366", "#ff9922", "#ffee33", "#44ee88", "#33ddff", "#aa55ff", "#ffffff"],
    radius: 68,
    seed: 19,
  },
};

const D = meta.duration;
const RIM = 0x180a26;

export function create(o) {
  const C = fit(o.palette, 7);
  const R = new Rng(o.seed);
  const RMAX = Math.min(78, o.radius);
  const ps = new Particles({ rng: R, sparks: [WHITE, C[4], C[2], C[0]] });
  const bits = new Bits({ ground: () => 82 });
  const lights = new Lights();

  lights.add(0, 0, RMAX, WHITE, 0.85, 0.24);
  lights.add(0, 0, RMAX + 8, C[4], 0.62, 0.62);

  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU + R.range(-0.12, 0.12);
    const sp = R.range(78, 170);
    ps.spawn(
      P.STAR,
      Math.cos(a) * 6,
      Math.sin(a) * 6,
      Math.cos(a) * sp,
      Math.sin(a) * sp,
      R.range(0.30, 0.68),
      i % 4 === 0 ? WHITE : C[i % 6],
      R.range(1.2, 2.2),
      R.range(0.03, 0.16)
    );
  }
  // Iridescent crystal shards blasting outward
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + R.range(-0.15, 0.15);
    const sp = R.range(64, 155);
    bits.add({
      kind: B.SHARD,
      x: Math.cos(a) * 5,
      y: Math.sin(a) * 5,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      g: 0.08,
      drag: 1.9,
      bounce: 0,
      life: R.range(0.30, 0.62),
      a,
      va: R.range(-14, 14),
      s: R.range(2.4, 4.2),
      c: C[i % 6],
    });
  }

  let t = 0;
  return {
    update(dt) {
      t += dt;
      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },
    draw(p) {
      if (t >= D) return;
      const u = clamp(t / D);
      const reach = RMAX * ease.outCubic(clamp(t / 0.24));
      const fade = 1 - smooth(0.46, 0.95, u);
      const rays = 12;
      const rot = t * 0.45;
      const hot = t < 0.08;

      // 1. Ultra-fast parametric faceted crystalline prism beams (< 0.5ms/frame, 0 diagonal AABB waste!)
      if (fade > 0.02 && reach > 4) {
        const innerR = Math.min(reach * 0.22, 13 * (1 - 0.55 * u));
        for (let i = 0; i < rays; i++) {
          const primary = (i & 1) === 0;
          const ang = rot + (i * TAU) / rays;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const nx = -sa, ny = ca;
          const len = reach * (primary ? 1.0 : 0.68);
          const maxHalf = (primary ? 4.8 : 2.8) * (1 - 0.42 * u);
          const colA = C[i % 6];
          const colB = C[(i + 1) % 6];
          const shoulder = len * 0.26;
          const invSh = 1 / Math.max(1, shoulder);
          const invTail = 1 / Math.max(1, len - shoulder);

          // Step strictly along the crystal ray spine (1px step along ray, tight perpendicular width)
          for (let d = 2; d <= len; d += 1) {
            const taper = d < shoulder ? 0.35 + 0.65 * (d * invSh) : 1 - (d - shoulder) * invTail;
            const hw = maxHalf * taper;
            const rx = ca * d, ry = sa * d;
            const iHw = Math.floor(hw);
            // Dark 1px contrast bevel outside edges
            if (iHw >= 1) {
              const outOff = iHw + 1;
              p.dot(rx + nx * outOff, ry + ny * outOff, RIM, fade * 0.58);
              p.dot(rx - nx * outOff, ry - ny * outOff, RIM, fade * 0.58);
            }
            // Faceted left (colA) / hot white spine / right (colB) cross-section
            p.dot(rx, ry, WHITE, fade);
            const coreW = hw * 0.36;
            for (let k = 1; k <= iHw; k++) {
              const ox = nx * k, oy = ny * k;
              const isHot = hot || k <= coreW;
              p.dot(rx + ox, ry + oy, isHot ? WHITE : colA, fade * (1 - (k / (hw + 1)) * 0.25));
              p.dot(rx - ox, ry - oy, isHot ? C[6] : colB, fade * (1 - (k / (hw + 1)) * 0.32));
            }
          }
          // Crisp diamond tip pixel & subtle mid-beam prismatic glow
          p.dot(ca * len, sa * len, WHITE, fade);
          if (primary && t < 0.52) {
            p.glow(ca * (len * 0.50), sa * (len * 0.50), 9, colA, 0.20 * fade);
          }
        }

        // 2. Rotating faceted hexagonal central prism crystal core (small ~12px radius -> fast!)
        if (innerR > 2.2) {
          const coreRot = -rot * 1.6;
          for (let k = 0; k < 6; k++) {
            const a0 = coreRot + (k * TAU) / 6;
            const a1 = coreRot + ((k + 1) * TAU) / 6;
            const x0 = Math.cos(a0) * innerR, y0 = Math.sin(a0) * innerR;
            const x1 = Math.cos(a1) * innerR, y1 = Math.sin(a1) * innerR;
            p.tri(0, 0, x0, y0, x1, y1, k % 2 === 0 ? WHITE : C[k % 6], fade);
            p.line(x0, y0, x1, y1, WHITE, fade);
          }
        }
      }

      if (t < 0.30) {
        flare(p, 0, 0, 15 * (1 - t / 0.30), 0.78, C);
      }
      if (t < 0.22) {
        sparkle(p, 0, 0, 11 * (1 - t / 0.22), WHITE, C[4], 0.85);
      }
      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
