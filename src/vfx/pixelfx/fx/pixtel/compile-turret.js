import { Particles, Bits, Lights, P, PF, B, Rng, fit, flare, sparkle, clamp, ease, smooth, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Compile turret",
  desc: "An orbital brass-emerald drop beam slams onto a hexagonal blueprint grid, locking clamps while twin welding arcs assemble the turret in flying gears and sparks.",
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
const BRASS_RAMP = ["#1a1006", "#5a380c", "#b87414", "#f0b424", "#ffe88a"];

export function create(o) {
  const C = fit(o.palette, 7), R = new Rng(o.seed);
  const floor = () => 3;
  const ps = new Particles({ rng: R, ground: floor, sparks: [WHITE, C[5], C[3], C[2]] });
  const bits = new Bits({ ground: floor });
  const lights = new Lights();
  let t = 0, slammed = false;

  lights.add(0, -10, 28, C[3], 0.62, 0.50);

  return {
    update(dt) {
      t += dt;
      if (!slammed && t >= SLAM) {
        slammed = true;
        lights.add(0, -6, 40, C[5], 0.9, 0.22);
        lights.add(0, 0, 26, C[4], 0.55, 0.36);
        // Directional welding spark fountain
        for (let i = 0; i < 20; i++) {
          const a = -Math.PI * R.range(0.08, 0.92);
          const sp = R.range(58, 175);
          ps.spawn(
            P.SPARK,
            R.range(-6, 6),
            -4,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            R.range(0.18, 0.40),
            i % 3 === 0 ? WHITE : C[5],
            1
          );
        }
        // Hydraulic steam vents on left & right clamp lock
        for (let i = 0; i < 6; i++) {
          const dir = i % 2 === 0 ? -1 : 1;
          ps.spawn(
            P.VAPOUR,
            dir * 7,
            0,
            dir * R.range(28, 64),
            -R.range(8, 22),
            R.range(0.24, 0.40),
            C[5],
            R.range(0.9, 1.3),
            0,
            PF.BACK
          );
        }
        // Brass gear/bolt chunks & metallic shavings
        for (let i = 0; i < 7; i++) {
          const dir = i % 2 === 0 ? -1 : 1;
          bits.add({
            kind: i < 5 ? B.CHUNK : B.SHARD,
            x: dir * R.range(3, 7),
            y: -6,
            vx: dir * R.range(34, 88),
            vy: -R.range(48, 102),
            g: 0.72,
            drag: 0.8,
            bounce: 0.45,
            life: R.range(0.26, 0.42),
            a: R.range(0, TAU),
            va: R.range(-16, 16),
            s: i < 5 ? R.range(1.6, 2.2) : 2.8,
            c: i % 2 === 0 ? C[3] : C[5],
            ramp: BRASS_RAMP,
          });
        }
      }
      // Welding micro-sparks kicking off during active laser scanbar pass
      if (t > SLAM + 0.04 && t < 0.56 && R.chance(0.45)) {
        const su = (t - SLAM) / (0.66 - SLAM);
        const sy = 2 - 20 * ease.outCubic(clamp(su));
        const wx = Math.sin(t * 42) * 7.5;
        ps.spawn(P.SPARK, wx, sy, R.range(-55, 55), -R.range(20, 75), R.range(0.12, 0.22), R.chance(0.5) ? WHITE : C[5], 1);
      }
      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },
    drawBack(p) {
      if (t >= D) return;
      const fade = 1 - smooth(0.54, D - 0.04, t);
      if (fade > 0.02) {
        const clampU = clamp(t / SLAM);
        const pad = 19 - 7 * ease.outBack(clampU);
        const col = t >= SLAM && t < SLAM + 0.08 ? WHITE : C[4];

        // 1. Hexagonal Blueprint Floor Scan Grid (straight hex segments + crosshairs, zero rings!)
        const hRx = pad * 0.92;
        const hRy = pad * 0.46;
        const hexPts = [];
        for (let k = 0; k < 6; k++) {
          const a = (k * TAU) / 6;
          hexPts.push([Math.cos(a) * hRx, Math.sin(a) * hRy]);
        }
        for (let k = 0; k < 6; k++) {
          const a = hexPts[k], b = hexPts[(k + 1) % 6];
          p.line(a[0], a[1] + 1, b[0], b[1] + 1, C[0], fade * 0.7);
          p.line(a[0], a[1], b[0], b[1], col, fade * 0.78);
        }
        // Internal blueprint cross-reticle
        p.line(-hRx * 0.6, 0, hRx * 0.6, 0, C[4], fade * 0.45);
        p.line(0, -hRy * 0.65, 0, hRy * 0.65, C[4], fade * 0.45);

        // 2. Four Mechanical Brass Clamp Brackets snapping inward
        const arm = 4.5;
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            const cx = sx * pad;
            const cy = sy * pad * 0.52;
            p.line(cx, cy + 1, cx - sx * arm, cy + 1, C[0], fade * 0.85);
            p.line(cx, cy, cx - sx * arm, cy, C[3], fade);
            p.line(cx, cy, cx, cy - sy * arm * 0.65, C[3], fade);
            p.dot(cx, cy, WHITE, fade);
          }
        }
      }
      ps.draw(p, "back");
    },
    draw(p) {
      if (t >= D) return;

      // 1. Orbital Drop-Pod Assembly Beam slamming down with dark contrast rails & brass collar ticks
      if (t < SLAM + 0.14) {
        const bf = 1 - smooth(SLAM, SLAM + 0.14, t);
        const yTop = -48;
        const yBot = -42 + 40 * ease.inQuad(clamp(t / SLAM));
        const bw = 4.4 * bf * bf;
        p.glowLine(0, yTop, 0, yBot, 8 * bf, C[3], 0.42 * bf);
        if (bw >= 1.5) {
          p.line(-bw - 1, yTop, -bw - 1, yBot, C[0], bf * 0.7);
          p.line(bw + 1, yTop, bw + 1, yBot, C[0], bf * 0.7);
          p.beam(0, yTop, 0, yBot, bw, t >= SLAM - 0.03 ? WHITE : C[5], 1);
          p.line(0, yTop, 0, yBot, WHITE, bf);
        } else {
          p.line(0, yTop, 0, yBot, WHITE, bf);
        }
        // Descending alignment collar bars
        if (t < SLAM) {
          const cy = yBot - 4;
          p.line(-8, cy, -3, cy, C[4], bf);
          p.line(3, cy, 8, cy, C[4], bf);
        }
      }

      // 2. Rising Wireframe Turret Blueprint + Twin Welding Arc Flashes along Laser Scanbar
      if (t >= SLAM && t < 0.66) {
        const su = (t - SLAM) / (0.66 - SLAM);
        const fade = 1 - smooth(0.56, 1.0, su);
        const sy = 2 - 21 * ease.outCubic(su);

        // Braced tripod legs + brass foot pads
        if (sy < -1) {
          const legTop = Math.max(sy, -8);
          p.line(-8, 1, -3, legTop, C[3], fade * 0.9);
          p.line(8, 1, 3, legTop, C[3], fade * 0.9);
          p.line(-9, 1, -6, 1, C[5], fade * 0.9);
          p.line(6, 1, 9, 1, C[5], fade * 0.9);
          p.line(-4, -3, 4, -3, C[4], fade * 0.75);
        }
        // Armored turret housing + twin gun barrels + sensor eye revealed below scanbar
        if (sy < -8) {
          const topY = Math.max(sy, -16);
          p.line(-6, -8, 6, -8, C[4], fade * 0.95);
          p.line(-6, topY, 6, topY, C[4], fade * 0.95);
          p.line(-6, -8, -6, topY, C[3], fade * 0.95);
          p.line(6, -8, 6, topY, C[3], fade * 0.95);
          if (sy < -11) {
            p.line(6, -11, 14, -11, WHITE, fade);
            p.line(6, -13, 12, -13, C[5], fade * 0.9);
            p.dot(2, -12, C[4], fade);
          }
        }

        // Laser weld scanbar + twin moving welding arc sparkles
        p.glowLine(-11, sy, 11, sy, 3.8, C[4], 0.34 * fade);
        p.line(-11, sy, 11, sy, su < 0.22 ? WHITE : C[4], fade);
        if (su < 0.72) {
          const wx = Math.sin(t * 42) * 7.5;
          sparkle(p, wx, sy, 3.5 * fade, WHITE, C[5], 0.65 * fade);
          sparkle(p, -wx * 0.7, sy, 2.5 * fade, WHITE, C[4], 0.45 * fade);
        }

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
