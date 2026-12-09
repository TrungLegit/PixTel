import { Particles, Bits, Lights, P, B, Rng, fit, clamp, smooth, ease, sparkle, flare, bolt, forks, TAU, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "B1 Mob Chrono Arbiter",
  desc: "Vertical void-time rift splits open with scything clock-hand blades, tilted diamond tick chevrons, guillotine laser-teeth, and pincer-jaw implosions.",
  tags: ["pixtel", "batch1", "mob", "void", "arcane", "chrono", "non-circular", "one-shot"],
  size: [144, 144],
  origin: [72, 72],
  duration: 0.72,
  loop: false,
  fps: 28,
  bg: "dark",
  options: {
    palette: PAL.arcane,
    neon: PAL.neon,
    mode: "shear",
    radius: 46,
    seed: 404,
  },
};

const D = meta.duration;
const IMP_T = 0.34;

/** Draw a sharp tapered clock-hand scythe blade sweeping from (0,0) along angle `ang` with length `len`. */
function drawClockBlade(p, ang, len, tailW, colMain, colEdge, glowCol, fade, hot) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const nx = -sa, ny = ca;
  const tipX = ca * len, tipY = sa * len;
  const midX = ca * (len * 0.42), midY = sa * (len * 0.42);
  p.glowLine(0, 0, tipX, tipY, 5, glowCol, 0.38 * fade);
  // Crisp triangular/diamond blade silhouette (4 vertices -> blazing fast)
  p.poly(
    [
      [-ca * 4, -sa * 4],
      [midX + nx * tailW, midY + ny * tailW],
      [tipX, tipY],
      [midX - nx * tailW * 0.45, midY - ny * tailW * 0.45],
    ],
    (x, y) => {
      const dist = Math.hypot(x, y);
      if (hot || dist > len * 0.78) return WHITE;
      return dist < len * 0.35 ? colEdge : colMain;
    },
    fade * 0.94
  );
  // Razor white spine along leading edge
  p.line(0, 0, tipX, tipY, WHITE, fade);
}

/** Draw an inward-pointing angular chevron jaw (`>`) at distance `dist` along angle `ang`. */
function drawChevronJaw(p, ang, dist, size, col, glowCol, a) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const nx = -sa, ny = ca;
  const tipX = ca * dist, tipY = sa * dist;
  const backX = ca * (dist + size), backY = sa * (dist + size);
  const wL = [backX + nx * size * 0.9, backY + ny * size * 0.9];
  const wR = [backX - nx * size * 0.9, backY - ny * size * 0.9];
  p.glowLine(wL[0], wL[1], tipX, tipY, 3.5, glowCol, 0.3 * a);
  p.glowLine(wR[0], wR[1], tipX, tipY, 3.5, glowCol, 0.3 * a);
  p.polyline([wL, [tipX, tipY], wR], col, a);
  p.dot(tipX, tipY, WHITE, a);
}

export function create(o) {
  const C = fit(o.palette ?? PAL.arcane, 8);
  const N = fit(o.neon ?? PAL.neon, 8);
  const R = new Rng(o.seed ?? 404);
  const RAD = clamp(o.radius ?? 46, 26, 52);
  const mode = o.mode ?? "shear";
  const ps = new Particles({ rng: R, sparks: [WHITE, N[6], C[5], N[4]] });
  const bits = new Bits();
  const lights = new Lights();

  const railBolts = [-24, 24].map((ry) =>
    bolt(new Rng(R.int(1, 9999)), -46, ry, 46, ry, { jag: 0.15, depth: 3 })
  );
  const riftSpine = bolt(new Rng(R.int(1, 9999)), 0, -RAD * 1.05, 0, RAD * 1.05, { jag: 0.16, depth: 4 });
  const riftForks = forks(new Rng(R.int(1, 9999)), riftSpine, { count: 4, len: 18, jag: 0.28, spread: 1.0 });

  const shearStrips = Array.from({ length: 6 }, (_, i) => ({
    y: -30 + i * 12,
    w: R.range(16, 36),
    dir: i % 2 === 0 ? 1 : -1,
    speed: R.range(18, 36),
  }));

  if (mode === "shear") {
    lights.add(0, 0, RAD + 6, N[5], 0.8, 0.36);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + R.range(-0.14, 0.14);
      const sp = R.range(44, 88);
      ps.spawn(
        i % 2 === 0 ? P.STAR : P.SPARK,
        0,
        0,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        R.range(0.2, 0.38),
        i % 3 === 0 ? WHITE : N[6],
        1,
        0.02
      );
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + R.range(-0.2, 0.2);
      const sp = R.range(48, 92);
      bits.add({
        kind: B.SHARD,
        x: Math.cos(a) * 6,
        y: Math.sin(a) * 6,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        a,
        va: R.range(-12, 12),
        s: R.range(3, 5),
        c: i % 2 === 0 ? N[5] : C[6],
        g: 0.1,
        drag: 2.5,
        life: R.range(0.2, 0.42),
      });
    }
  } else if (mode === "guillotine") {
    lights.add(0, -24, 34, N[5], 0.72, 0.32);
    lights.add(0, 24, 34, N[5], 0.72, 0.32);
    for (let i = 0; i < 14; i++) {
      const ry = i % 2 === 0 ? -24 : 24;
      const sx = R.range(-36, 36);
      const sp = R.range(36, 76);
      const a = R.range(-0.5, 0.5);
      ps.spawn(P.SPARK, sx, ry, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.18, 0.34), i % 3 === 0 ? WHITE : N[5], 1, 0.02);
    }
  } else {
    lights.add(0, 0, RAD * 0.75, C[5], 0.48, IMP_T);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const d0 = R.range(RAD * 0.72, RAD);
      const life = IMP_T - 0.04;
      const sp = d0 / life;
      ps.spawn(P.MOTE, Math.cos(a) * d0, Math.sin(a) * d0, -Math.cos(a) * sp, -Math.sin(a) * sp, life, N[5], 1, 0.02);
    }
  }

  let t = 0;
  let imploded = false;

  return {
    update(dt) {
      t += dt;
      if (mode !== "shear" && mode !== "guillotine" && !imploded && t >= IMP_T) {
        imploded = true;
        const rem = D - IMP_T;
        lights.add(0, 0, RAD + 8, WHITE, 0.9, rem * 0.75);
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU + R.range(-0.12, 0.12);
          const sp = R.range(52, 98);
          ps.spawn(P.STAR, 0, 0, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.14, rem - 0.04), i % 2 === 0 ? WHITE : N[6], 1.05);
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

      if (mode === "shear") {
        // Vertical Void-Time Dimensional Tear + Twin Scything Clock-Hand Blades + Diamond Numeral Frame (ZERO rings!)
        const u = clamp(t / 0.32);
        const fade = 1 - smooth(0.36, D - 0.04, t);
        if (fade > 0.02) {
          const hot = t < 0.08;
          if (t < 0.1) {
            sparkle(p, 0, 0, 15 * (1 - t / 0.1), WHITE, N[5], 0.85);
          }

          // Vertical void-rift diamond eye splitting top-to-bottom then pinching shut cleanly
          const riftH = RAD * (0.55 + 0.52 * ease.outQuart(u));
          const riftW = (6.8 * (1 - 0.35 * u) + (hot ? 2.5 : 0)) * Math.pow(fade, 1.6);
          p.glowLine(0, -riftH, 0, riftH, 7 * fade, C[5], 0.42 * fade);
          if (riftW >= 1.2) {
            p.poly(
              [
                [0, -riftH],
                [riftW, 0],
                [0, riftH],
                [-riftW, 0],
              ],
              (x, y) => {
                const nx = Math.abs(x) / Math.max(0.8, riftW);
                if (hot || nx < 0.28) return WHITE;
                return nx < 0.65 ? N[5] : C[1];
              },
              fade * 0.95
            );
          } else {
            p.line(0, -riftH * fade, 0, riftH * fade, WHITE, fade);
          }
          p.polyline(riftSpine, hot ? WHITE : N[6], fade * 0.88);
          if (t < 0.34) {
            for (const fk of riftForks) p.polyline(fk, C[6], fade * 0.78);
          }

          // Twin Scything Asymmetric Clock-Hand Blades sweeping continuously across the rift
          const hourAng = -0.85 + ease.outCubic(u) * 1.45 + t * 0.65;
          const minAng = Math.PI - 0.55 + ease.outCubic(u) * 2.15 + t * 1.1;
          drawClockBlade(p, minAng, RAD * 0.96, 4.4 * fade, N[5], C[5], N[5], fade, hot);
          drawClockBlade(p, hourAng, RAD * 0.72, 5.2 * fade, C[6], C[3], C[5], fade, hot);

          // Tilted diamond clock-frame with 4 notched corner chevrons (replaces circular dial!)
          const dR = RAD * (0.58 + 0.42 * ease.outCubic(u));
          const rot = u * 0.45;
          const dPts = [0, 1, 2, 3].map((k) => {
            const a = rot + (k * Math.PI) / 2;
            return [Math.cos(a) * dR, Math.sin(a) * dR];
          });
          for (let k = 0; k < 4; k++) {
            const p0 = dPts[k], p1 = dPts[(k + 1) % 4];
            p.line(p0[0], p0[1], p1[0], p1[1], k % 2 === 0 ? C[5] : N[5], fade * 0.85);
            // Crisp Roman-style double tick at each diamond midpoint
            const mx = (p0[0] + p1[0]) * 0.5, my = (p0[1] + p1[1]) * 0.5;
            const ma = Math.atan2(my, mx);
            p.line(mx - Math.cos(ma) * 3, my - Math.sin(ma) * 3, mx + Math.cos(ma) * 4, my + Math.sin(ma) * 4, WHITE, fade);
          }

          // Horizontal temporal shear slices
          for (const st of shearStrips) {
            const sh = st.dir * st.speed * ease.outCubic(u);
            const hw = st.w * 0.5 * (1 - 0.3 * u);
            p.line(sh - hw, st.y, sh + hw, st.y, N[6], fade * 0.65);
          }
        }
      } else if (mode === "guillotine") {
        // Twin Parallel Dimensional Guillotine Laser-Rails + Snapping Triangular Saw-Teeth
        const u = clamp(t / 0.28);
        const fade = 1 - smooth(0.32, D - 0.04, t);
        if (fade > 0.02) {
          for (let i = 0; i < 2; i++) {
            const sy = i === 0 ? -24 : 24;
            const dir = i === 0 ? 1 : -1;
            p.glowLine(-46, sy, 46, sy, 5, N[5], 0.38 * fade);
            p.beam(-46, sy, 46, sy, 3.0 * (1 - 0.4 * u), (px, py) => (Math.abs(py - sy) < 0.8 ? WHITE : N[6]), fade);
            if (t < 0.38) p.polyline(railBolts[i], C[6], fade * 0.9);
            // Sharp triangular guillotine teeth biting inward
            for (const gx of [-30, -10, 10, 30]) {
              const toothH = (7 + 4 * ease.outCubic(u)) * fade;
              p.tri(gx - 4, sy, gx + 4, sy, gx, sy + dir * toothH, t < 0.08 ? WHITE : N[5], fade);
            }
          }
        }
      } else {
        // Implosion Mode: 4 Converging Void-Chevron Pincer Jaws -> Star-Rift Fracture Burst (ZERO rings!)
        if (t < IMP_T) {
          const gu = clamp(t / IMP_T);
          const snap = ease.inQuad(gu);
          const dist = RAD * (0.94 - 0.78 * snap);
          const hot = gu > 0.78;
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2 + Math.PI / 4 + gu * 0.35;
            drawChevronJaw(p, a, dist, 9 + 4 * (1 - gu), hot ? WHITE : k % 2 === 0 ? N[6] : C[6], N[5], 0.95);
            // Secondary trailing pincer behind
            drawChevronJaw(p, a, dist + 9, 6, C[4], C[5], 0.65);
          }
          // Compressing unstable diamond core
          const cr = 3 + 5 * gu;
          p.poly([[0, -cr], [cr, 0], [0, cr], [-cr, 0]], hot ? WHITE : N[5], 0.95);
          p.glow(0, 0, 14 + 8 * gu, N[5], 0.45);
        } else {
          const bt = t - IMP_T;
          const bd = D - IMP_T;
          const bu = clamp(bt / 0.2);
          const fade = 1 - smooth(bd * 0.36, bd - 0.03, bt);
          if (fade > 0.02) {
            if (bt < 0.1) {
              sparkle(p, 0, 0, 15 * (1 - bt / 0.1), WHITE, N[5], 0.85);
              flare(p, 0, 0, 16 * (1 - bt / 0.1), 0.85, N);
            }
            // 8-point starburst diamond explosion + vertical rift crack
            const rLong = 8 + (RAD - 4) * ease.outQuart(bu);
            const rShort = rLong * 0.36;
            const sPts = [];
            for (let i = 0; i < 8; i++) {
              const a = (i * Math.PI) / 4;
              const rr = i % 2 === 0 ? rLong : rShort;
              sPts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
            }
            for (let i = 0; i < 8; i++) {
              const a0 = sPts[i], a1 = sPts[(i + 1) % 8];
              p.glowLine(a0[0], a0[1], a1[0], a1[1], 4, N[5], 0.32 * fade);
              p.line(a0[0], a0[1], a1[0], a1[1], bt < 0.07 ? WHITE : i % 2 === 0 ? N[6] : C[6], fade);
            }
            p.polyline(riftSpine, bt < 0.07 ? WHITE : N[6], fade);
          }
        }
      }

      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
