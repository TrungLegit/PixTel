import { Particles, Bits, Lights, P, B, Rng, fit, clamp, smooth, ease, sparkle, flare, bolt, forks, TAU, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "B1 Item Tempest Astrolabe",
  desc: "Spinning brass cross-gimbal and converging S-curve gale ribbons snap into a vertical cyclone funnel and forked sky-lightning trident.",
  tags: ["pixtel", "batch1", "wind", "volt", "non-circular", "one-shot"],
  size: [128, 128],
  origin: [64, 64],
  duration: 0.76,
  loop: false,
  fps: 24,
  bg: "dark",
  options: {
    palette: PAL.water,
    volt: PAL.volt,
    radius: 40,
    seed: 23,
  },
};

const D = meta.duration;
const DET_T = 0.42;

/** Build a tapered diamond kite polygon pointing along angle `ang` from `(x0,y0)` to length `len`. */
function kitePoly(x0, y0, ang, len, halfW, waist = 0.28) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const nx = -sa, ny = ca;
  const mx = x0 + ca * len * waist, my = y0 + sa * len * waist;
  return [
    [x0, y0],
    [mx + nx * halfW, my + ny * halfW],
    [x0 + ca * len, y0 + sa * len],
    [mx - nx * halfW, my - ny * halfW],
  ];
}

export function create(o) {
  const C = fit(o.palette ?? PAL.water, 8);
  const V = fit(o.volt ?? PAL.volt, 8);
  const R = new Rng(o.seed ?? 23);
  const RAD = clamp(o.radius ?? 40, 24, 42);
  const ps = new Particles({ rng: R, sparks: [WHITE, V[6], C[6], V[4]] });
  const bits = new Bits();
  const lights = new Lights();

  lights.add(0, 0, RAD * 0.78, C[5], 0.45, DET_T);

  // Inward-whipping gale needles during gather phase
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + R.range(-0.14, 0.14);
    const d0 = R.range(RAD * 0.72, RAD * 1.02);
    const delay = R.range(0, 0.08);
    const life = Math.min(DET_T - delay - 0.03, R.range(0.22, 0.33));
    const sp = d0 / Math.max(0.18, life);
    ps.spawn(
      P.MOTE,
      Math.cos(a) * d0,
      Math.sin(a) * d0 * 0.72,
      -Math.cos(a) * sp,
      -Math.sin(a) * sp * 0.72,
      life,
      i % 2 === 0 ? C[6] : V[5],
      1.05,
      delay
    );
  }

  // Three dramatic jagged sky-lightning trident bolts + branches (pure angular energy, zero rings)
  const mainSpine = bolt(new Rng(R.int(1, 9999)), 0, -48, 0, 32, { jag: 0.22, depth: 4 });
  const leftBolt = bolt(new Rng(R.int(1, 9999)), -34, -42, -3, 18, { jag: 0.26, depth: 3 });
  const rightBolt = bolt(new Rng(R.int(1, 9999)), 34, -40, 3, 16, { jag: 0.26, depth: 3 });
  const spineForks = forks(new Rng(R.int(1, 9999)), mainSpine, { count: 4, len: 20, jag: 0.3, spread: 0.95 });

  let t = 0;
  let detonated = false;

  return {
    update(dt) {
      t += dt;
      if (!detonated && t >= DET_T) {
        detonated = true;
        const rem = D - DET_T;
        lights.add(0, -10, RAD + 10, V[5], 0.95, rem * 0.85);
        lights.add(0, -26, 26, WHITE, 0.72, 0.14);
        // Upward-spiraling cyclone sparks & electric shards
        for (let i = 0; i < 20; i++) {
          const side = i % 2 === 0 ? 1 : -1;
          const vx = side * R.range(24, 92);
          const vy = -R.range(40, 115);
          const life = R.range(0.14, rem - 0.05);
          ps.spawn(
            i % 4 === 0 ? P.STAR : P.SPARK,
            R.range(-8, 8),
            R.range(-4, 16),
            vx,
            vy,
            life,
            i % 3 === 0 ? WHITE : i % 2 === 0 ? V[6] : C[6],
            1.1
          );
        }
        for (let i = 0; i < 8; i++) {
          const ang = -Math.PI / 2 + R.range(-0.95, 0.95);
          const sp = R.range(52, 108);
          bits.add({
            kind: B.SHARD,
            x: R.range(-6, 6),
            y: R.range(-8, 10),
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp,
            a: ang,
            va: R.range(-12, 12),
            s: R.range(3.0, 5.2),
            c: i % 2 === 0 ? V[5] : C[6],
            g: 0.2,
            drag: 2.6,
            life: R.range(0.16, rem - 0.05),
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

      if (t < DET_T) {
        // Phase 1: Compressing Cross-Gimbal Diamond Astrolabe + 4 Whipping S-Curve Wind Ribbons (ZERO circles!)
        const gu = clamp(t / DET_T);
        const snap = ease.inQuad(gu);
        const span = RAD * (1.02 - 0.62 * snap);
        const rot = gu * Math.PI * 0.85;
        const hot = gu > 0.78;

        // 4 tapered brass-gold cross-gimbal needles rotating & compressing inward
        for (let k = 0; k < 4; k++) {
          const a = rot + (k * Math.PI) / 2;
          const inner = Math.max(3, span * 0.22);
          const len = span * (k % 2 === 0 ? 0.82 : 0.64);
          const ox = Math.cos(a) * inner;
          const oy = Math.sin(a) * inner;
          const pts = kitePoly(ox, oy, a, len, 2.4 * (1 - 0.25 * gu), 0.26);
          const col = hot ? WHITE : k % 2 === 0 ? V[5] : C[6];
          p.glowLine(ox, oy, ox + Math.cos(a) * len, oy + Math.sin(a) * len, 4, V[5], 0.26);
          p.poly(pts, (x, y) => (Math.hypot(x, y) > span * 0.72 ? WHITE : col), 0.94);
        }

        // Tilted outer diamond gimbal frame (4 crisp straight edges + notched corner ticks)
        const dRad = span * 0.96;
        const dPts = [0, 1, 2, 3].map((k) => {
          const a = -rot * 0.6 + (k * Math.PI) / 2 + Math.PI / 4;
          return [Math.cos(a) * dRad, Math.sin(a) * dRad * 0.76];
        });
        for (let k = 0; k < 4; k++) {
          const p0 = dPts[k], p1 = dPts[(k + 1) % 4];
          p.glowLine(p0[0], p0[1], p1[0], p1[1], 3.5, C[5], 0.24);
          p.line(p0[0], p0[1], p1[0], p1[1], (s) => (s < 0.15 || s > 0.85 ? WHITE : C[5]), 0.88);
        }

        // 3 S-curved whipping wind-ribbon streaks pulling diagonally inward
        for (let k = 0; k < 3; k++) {
          const baseA = (k / 3) * TAU - rot * 1.65;
          const ribbon = [];
          for (let s = 0; s <= 8; s++) {
            const su = s / 8;
            const rr = span * (1.18 - su * 0.88);
            const wave = Math.sin(su * Math.PI * 1.4) * 0.34;
            const ang = baseA + su * 1.1 + wave;
            ribbon.push([Math.cos(ang) * rr, Math.sin(ang) * rr * 0.76]);
          }
          p.polyline(ribbon, (s) => (s > 0.72 ? WHITE : s > 0.35 ? C[6] : C[4]), 0.88);
        }

        // Core diamond spark building charge
        const cr = 3.2 + 3.5 * gu;
        p.poly(
          [[0, -cr], [cr * 0.75, 0], [0, cr], [-cr * 0.75, 0]],
          hot ? WHITE : V[6],
          0.95
        );
      } else {
        // Phase 2: Vertical Cyclone Funnel Spire + Forked Sky-Lightning Trident (ZERO circles!)
        const bt = t - DET_T;
        const bd = D - DET_T;
        const bu = clamp(bt / 0.18);
        const fade = 1 - smooth(bd * 0.38, bd - 0.03, bt);
        if (fade <= 0.02) {
          ps.draw(p);
          bits.draw(p);
          lights.draw(p);
          return;
        }

        // 2-frame hero flash at funnel base & crown
        if (bt < 0.08) {
          const hf = 1 - bt / 0.08;
          sparkle(p, 0, 8, 15 * hf, WHITE, V[5], 0.85);
          flare(p, 0, -6, 16 * hf, 0.88, V);
        }

        // Translucent funnel core mist stacked vertically in an inverted V-cone (wide top, narrow base)
        const rise = ease.outQuart(bu);
        for (let i = 0; i < 6; i++) {
          const hFrac = i / 5;
          const y = 26 - hFrac * 62 * rise;
          const sway = Math.sin(bt * 26 + hFrac * 4.2) * (2.5 + hFrac * 3.5);
          const halfW = 5 + hFrac * 22 * rise;
          // Angular diagonal wind-slash chevron band across the tornado funnel
          const tilt = 4 + hFrac * 4;
          const xL = sway - halfW;
          const xR = sway + halfW;
          const bandCol = i % 2 === 0 ? C[6] : V[5];
          const thick = (2.8 - hFrac * 0.6) * fade;
          p.glowLine(xL, y + tilt, xR, y - tilt, 5, C[5], 0.28 * fade);
          p.poly(
            [
              [xL, y + tilt],
              [sway, y - thick * 1.1],
              [xR, y - tilt],
              [sway, y + thick * 1.2],
            ],
            (x, y2) => (Math.abs(y2 - y) < 1.0 && bt < 0.14 ? WHITE : bandCol),
            fade * 0.92
          );
          // Secondary counter-angled gale wisp
          p.line(xL * 0.82, y - tilt * 0.6, xR * 0.85, y + tilt * 0.55, C[4], fade * 0.72);
        }

        // Ground-impact sweeping wind-gust ribbons kicking outward & curling upward at base (+26y)
        const wingSpan = 10 + 36 * ease.outCubic(bu);
        const wingTail = 6 + 24 * smooth(0.08, bd * 0.78, bt);
        if (wingSpan > wingTail + 3) {
          for (const side of [-1, 1]) {
            const gustPts = [];
            for (let s = 0; s <= 6; s++) {
              const su = s / 6;
              const gx = side * (wingTail + (wingSpan - wingTail) * su);
              const gy = 27 - Math.pow(su, 1.55) * (14 + 6 * bu);
              gustPts.push([gx, gy]);
            }
            const mid = gustPts[3], tip = gustPts[6];
            p.glowLine(gustPts[0][0], gustPts[0][1], tip[0], tip[1], 4, C[5], 0.34 * fade);
            p.polyline(gustPts, (u) => (u > 0.72 ? WHITE : C[6]), fade);
            // Secondary lower shear streak
            p.line(
              side * (wingTail + 3),
              29,
              mid[0] + side * 6,
              mid[1] + 5,
              C[5],
              fade * 0.8
            );
          }
        }

        // Trident forked sky-lightning bolts crashing straight through the cyclone funnel
        if (bt < bd * 0.85) {
          const bf = 1 - smooth(bd * 0.35, bd * 0.85, bt);
          const hotBolt = bt < 0.09;
          // Main central spine bolt
          for (let i = 1; i < mainSpine.length; i++) {
            const a = mainSpine[i - 1], b = mainSpine[i];
            p.glowLine(a[0], a[1], b[0], b[1], 6, V[5], 0.42 * bf);
          }
          p.polyline(mainSpine, hotBolt ? WHITE : V[6], bf);
          // Side trident bolts
          p.polyline(leftBolt, hotBolt ? WHITE : C[6], bf * 0.92);
          p.polyline(rightBolt, hotBolt ? WHITE : V[5], bf * 0.92);
          // Crackle forks
          for (const fk of spineForks) {
            p.polyline(fk, V[5], bf * 0.8);
          }
        }
      }

      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
