import { Particles, Bits, Lights, P, PF, B, Rng, fit, flare, sparkle, clamp, ease, smooth, WHITE } from "../../core/index.js";

export const meta = {
  name: "Compile turret",
  desc: "An orbital brass-emerald drop beam slams down, snapping four mechanical clamps around a rising wireframe turret blueprint in a shower of welding sparks.",
  tags: ["tinker", "compile", "mech", "turret", "sparks", "pixtel", "one-shot"],
  size: [96, 96],
  origin: [48, 60],
  duration: 0.82,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#1a1006", "#5a380c", "#b87414", "#f0b424", "#44ee88", "#ffe88a", "#ffffff"],
    seed: 11,
  },
};

const SLAM = 0.22, D = meta.duration;

export function create(o) {
  const C = fit(o.palette, 7), R = new Rng(o.seed);
  const floor = () => 3;
  const ps = new Particles({ rng: R, ground: floor, sparks: [WHITE, C[5], C[3], C[2]] });
  const bits = new Bits({ ground: floor });
  const lights = new Lights();
  let t = 0, slammed = false;

  lights.add(0, -10, 28, C[3], 0.65, 0.52);

  return {
    update(dt) {
      t += dt;
      if (!slammed && t >= SLAM) {
        slammed = true;
        lights.add(0, -6, 42, C[5], 0.9, 0.22);
        for (let i = 0; i < 18; i++) {
          const a = -Math.PI * R.range(0.08, 0.92);
          const sp = R.range(55, 165);
          ps.spawn(
            P.SPARK,
            R.range(-6, 6),
            -4,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            R.range(0.18, 0.42),
            i % 3 === 0 ? WHITE : C[5],
            1
          );
        }
        for (let i = 0; i < 6; i++) {
          const dir = i % 2 === 0 ? -1 : 1;
          ps.spawn(
            P.VAPOUR,
            dir * 6,
            0,
            dir * R.range(28, 62),
            -R.range(8, 22),
            R.range(0.24, 0.42),
            C[5],
            R.range(0.9, 1.3),
            0,
            PF.BACK
          );
        }
        for (let i = 0; i < 5; i++) {
          const dir = i % 2 === 0 ? -1 : 1;
          bits.add({
            kind: B.CHUNK,
            x: dir * 5,
            y: -6,
            vx: dir * R.range(35, 80),
            vy: -R.range(45, 95),
            g: 0.75,
            drag: 0.8,
            bounce: 0.45,
            life: R.range(0.28, 0.44),
            a: 0,
            va: R.range(-14, 14),
            s: 2,
            c: C[3],
          });
        }
      }
      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },
    drawBack(p) {
      if (t >= D) return;
      const fade = 1 - smooth(0.52, D - 0.04, t);
      if (fade > 0) {
        const clampU = clamp(t / SLAM);
        const pad = 19 - 7 * ease.outBack(clampU);
        const arm = 4.5;
        const col = t >= SLAM && t < SLAM + 0.08 ? WHITE : C[4];
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            const cx = sx * pad;
            const cy = sy * pad * 0.52;
            p.line(cx, cy, cx - sx * arm, cy, col, fade);
            p.line(cx, cy, cx, cy - sy * arm * 0.65, col, fade);
          }
        }
      }
      ps.draw(p, "back");
    },
    draw(p) {
      if (t >= D) return;

      // 1. Orbital Drop-Pod Assembly Beam slamming down (thins cleanly to 1px wire, no checkerboard!)
      if (t < SLAM + 0.14) {
        const bf = 1 - smooth(SLAM, SLAM + 0.14, t);
        const yTop = -48;
        const yBot = -42 + 40 * ease.inQuad(clamp(t / SLAM));
        const bw = 4.2 * bf * bf;
        p.glowLine(0, yTop, 0, yBot, 8 * bf, C[3], 0.45 * bf);
        if (bw >= 1.5) {
          p.beam(0, yTop, 0, yBot, bw, t >= SLAM - 0.03 ? WHITE : C[5], 1);
        } else {
          p.line(0, yTop, 0, yBot, WHITE, bf);
        }
      }

      // 2. Rising Wireframe Turret Blueprint + Laser Weld Scanbar after drop impact
      if (t >= SLAM && t < 0.66) {
        const su = (t - SLAM) / (0.66 - SLAM);
        const fade = 1 - smooth(0.55, 1.0, su);
        const sy = 2 - 20 * ease.outCubic(su);

        // Wireframe tripod + gun barrel revealed below scanline sy!
        if (sy < -2) {
          p.line(-7, 1, -3, Math.max(sy, -8), C[3], fade * 0.85);
          p.line(7, 1, 3, Math.max(sy, -8), C[3], fade * 0.85);
        }
        if (sy < -9) {
          const topY = Math.max(sy, -15);
          p.line(-6, -9, 6, -9, C[4], fade * 0.9);
          p.line(-6, topY, 6, topY, C[4], fade * 0.9);
          p.line(-6, -9, -6, topY, C[4], fade * 0.9);
          p.line(6, -9, 6, topY, C[4], fade * 0.9);
          p.line(6, -12, 13, -12, WHITE, fade);
        }

        p.glowLine(-11, sy, 11, sy, 4, C[4], 0.35 * fade);
        p.line(-11, sy, 11, sy, su < 0.25 ? WHITE : C[4], fade);
        if (t < SLAM + 0.12) {
          const k = 1 - (t - SLAM) / 0.12;
          flare(p, 0, -6, 16 * k, 0.85, C);
          sparkle(p, 0, -6, 9 * k, WHITE, C[3], 0.8);
        }
      }

      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
