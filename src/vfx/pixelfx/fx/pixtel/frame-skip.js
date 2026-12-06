import { Particles, Bits, Lights, P, B, Rng, fit, flare, sparkle, clamp, ease, smooth, rand, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Frame skip",
  desc: "A glitching crimson-violet shinobi decoy with twin daggers locks on with four kunai reticles, then executes a 2-beat tapered X-cross katana slash.",
  tags: ["glitch", "rogue", "afterimage", "slash", "assassin", "pixtel", "one-shot"],
  size: [128, 128],
  origin: [64, 72],
  duration: 1.16,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#18061c", "#6a1030", "#d42058", "#ff4884", "#b855ff", "#ffe066", "#ffffff"],
    seed: 9,
  },
};

const DETONATE = 0.72, D = meta.duration;

// Expressive crouched shinobi silhouette [leftX, rightX] per row (y = -28..-1) with flowing scarf & wide stance
const SHINOBI_SILHOUETTE = [
  [-2, 2], [-4, 4], [-5, 5], [-5, 5], [-4, 4], [-3, 6], // hood + scarf knot (-28..-23)
  [-6, 9], [-8, 11], [-9, 8], [-8, 7], [-7, 6], [-6, 6], // shoulders + trailing scarf tail (-22..-17)
  [-5, 5], [-5, 6], [-6, 6], [-6, 7], [-7, 7], // torso + sash (-16..-12)
  [-8, -2], [-9, -3], [-10, -4], [-11, -5], [-11, -6], // front lunging leg (-11..-7)
  [2, 7], [3, 8], [4, 9], [5, 10], [6, 10], // rear braced leg (drawn alongside)
];

function drawTaperedSlash(p, x0, y0, x1, y1, maxW, coreCol, edgeCol, glowCol, fade) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(8, Math.ceil(len / 3));
  p.glowLine(x0, y0, x1, y1, maxW * 2.2, glowCol, 0.42 * fade);
  for (let i = 0; i < steps; i++) {
    const u0 = i / steps;
    const u1 = (i + 1) / steps;
    const um = (u0 + u1) * 0.5;
    const w = maxW * Math.sin(um * Math.PI);
    if (w < 0.45) continue;
    const sx0 = x0 + dx * u0;
    const sy0 = y0 + dy * u0;
    const sx1 = x0 + dx * u1;
    const sy1 = y0 + dy * u1;
    if (w >= 1.5) {
      p.line(sx0 + nx * w * 0.7, sy0 + ny * w * 0.7, sx1 + nx * w * 0.7, sy1 + ny * w * 0.7, edgeCol, fade);
      p.line(sx0 - nx * w * 0.7, sy0 - ny * w * 0.7, sx1 - nx * w * 0.7, sy1 - ny * w * 0.7, edgeCol, fade);
      p.beam(sx0, sy0, sx1, sy1, Math.max(1, w * 0.65), coreCol, 1);
    } else {
      p.line(sx0, sy0, sx1, sy1, edgeCol, fade);
    }
  }
}

export function create(o) {
  const C = fit(o.palette, 7), R = new Rng(o.seed);
  const floor = () => 4;
  const ps = new Particles({ rng: R, ground: floor, sparks: [WHITE, C[5], C[3], C[4]] });
  const bits = new Bits({ ground: floor }), lights = new Lights();
  let t = 0, blown = false;

  return {
    update(dt) {
      t += dt;
      if (t < DETONATE && R.chance(0.48)) {
        const a = R.range(0, TAU), d = R.range(16, 28);
        ps.spawn(
          P.STREAK,
          Math.cos(a) * d,
          -14 + Math.sin(a) * d,
          -Math.cos(a) * 52,
          -Math.sin(a) * 52,
          0.16,
          R.chance(0.5) ? C[3] : C[4]
        );
      }
      if (!blown && t >= DETONATE) {
        blown = true;
        lights.add(0, -14, 56, C[3], 0.9, 0.32);
        lights.add(0, -14, 30, C[5], 0.9, 0.14);
        const diag = [-Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25, Math.PI * 0.75];
        for (let i = 0; i < 22; i++) {
          const baseA = diag[i % 4] + R.range(-0.26, 0.26);
          const sp = R.range(95, 215);
          ps.spawn(
            P.SPARK,
            0,
            -14,
            Math.cos(baseA) * sp,
            Math.sin(baseA) * sp,
            R.range(0.16, 0.34),
            i % 3 === 0 ? WHITE : C[5],
            1
          );
        }
        for (let i = 0; i < 10; i++) {
          const a = R.range(0, TAU), sp = R.range(55, 145);
          bits.add({
            kind: B.SHARD,
            x: 0,
            y: -14,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 16,
            g: 0.3,
            drag: 1.7,
            bounce: 0.25,
            life: R.range(0.22, 0.38),
            a: R.range(0, TAU),
            va: R.range(-22, 22),
            s: R.range(2.0, 3.8),
            c: R.pick([C[3], C[4], C[5], WHITE]),
          });
        }
      }
      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },
    draw(p) {
      if (t >= D) return;
      if (t < DETONATE) {
        const u = t / DETONATE;
        const fr = Math.floor(t * 30);
        const blink = Math.sin(u * u * 42) > 0;
        const split = 1.5 + u * 3.2;

        // 1. Holographic Glitching Shinobi Silhouette
        const mask = o.actor?.mask;
        if (mask && mask.w > 0 && mask.h > 0 && mask.data) {
          const ax = o.actor.x ?? -Math.floor(mask.w / 2);
          const ay = o.actor.y ?? -mask.h;
          for (let my = 0; my < mask.h; my++) {
            const wy = ay + my;
            const tear = rand(fr, wy, o.seed) < 0.28 + u * 0.35 ? Math.round((rand(fr, wy, 2) - 0.5) * 6) : 0;
            const rowOff = my * mask.w;
            for (let mx = 0; mx < mask.w; mx++) {
              if (!mask.data[rowOff + mx]) continue;
              const wx = ax + mx;
              p.dot(wx - split + tear, wy, C[2], 0.68);
              p.dot(wx + split + tear, wy, C[4], 0.68);
              if ((wy + fr) % 3 !== 0) {
                p.dot(wx + tear, wy, blink && u > 0.65 ? WHITE : C[3], 0.9);
              }
            }
          }
        } else {
          // Upper body & crouched stance + twin diagonal daggers!
          for (let r = 0; r < 22; r++) {
            const my = r < 17 ? -28 + r : -11 + (r - 17) * 2;
            const [lx, rx] = SHINOBI_SILHOUETTE[r];
            const tear = rand(fr, my, o.seed) < 0.25 + u * 0.35 ? Math.round((rand(fr, my, 2) - 0.5) * 5) : 0;
            p.line(lx - split + tear, my, rx - split + tear, my, C[2], 0.68);
            p.line(lx + split + tear, my, rx + split + tear, my, C[4], 0.68);
            if ((r + fr) % 3 !== 0) {
              p.line(lx + tear, my, rx + tear, my, blink && u > 0.6 ? WHITE : C[3], 0.92);
            }
            if (r >= 17) {
              const [rlx, rrx] = SHINOBI_SILHOUETTE[r + 5];
              p.line(rlx + tear, my, rrx + tear, my, blink && u > 0.6 ? WHITE : C[4], 0.9);
            }
          }
          // Twin crossed assassin daggers + glowing golden visor
          p.line(-13, -9, 12, -21, WHITE, 0.92);
          p.line(-11, -22, 13, -10, C[5], 0.92);
          p.line(-3, -25, 3, -25, C[5], 1);
        }

        // 2. Four Converging Diagonal Kunai Target Blades (ZERO circles!)
        const dist = 28 * (1 - 0.72 * ease.inCubic(u));
        const len = 8 + 3 * u;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const x0 = sx * (dist + len);
          const y0 = -14 + sy * (dist + len) * 0.85;
          const x1 = sx * dist;
          const y1 = -14 + sy * dist * 0.85;
          p.glowLine(x0, y0, x1, y1, 3, C[3], 0.35);
          p.beam(x0, y0, x1, y1, 1.8, blink ? WHITE : C[5], 0.95);
        }
        p.glow(0, -14, 20, blink ? C[3] : C[4], 0.32 + 0.34 * u);
      } else {
        // Phase 2: 2-Beat Tapered Needle-Tip X-Cross Twin-Katana Execution!
        const bu = (t - DETONATE) / (D - DETONATE);
        const f1 = 1 - smooth(0.32, 0.92, bu);
        if (f1 > 0) {
          const r1 = 12 + 36 * ease.outExpo(clamp(bu / 0.16));
          drawTaperedSlash(
            p,
            -r1,
            -14 - r1 * 0.82,
            r1,
            -14 + r1 * 0.82,
            4.6 * f1,
            bu < 0.24 ? WHITE : C[3],
            C[3],
            C[3],
            f1
          );
        }
        const bu2 = Math.max(0, bu - 0.08) / 0.92;
        const f2 = bu >= 0.08 ? 1 - smooth(0.32, 0.96, bu2) : 0;
        if (f2 > 0) {
          const r2 = 12 + 36 * ease.outExpo(clamp(bu2 / 0.16));
          drawTaperedSlash(
            p,
            -r2,
            -14 + r2 * 0.82,
            r2,
            -14 - r2 * 0.82,
            4.4 * f2,
            bu2 < 0.24 ? WHITE : C[5],
            C[4],
            C[4],
            f2
          );
        }
        if (bu < 0.30) {
          flare(p, 0, -14, 24 * (1 - bu / 0.30), 0.9, C);
          sparkle(p, 0, -14, 11 * (1 - bu / 0.30), WHITE, C[5], 0.85);
        }
      }
      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
