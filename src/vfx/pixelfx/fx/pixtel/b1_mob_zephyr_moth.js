import { Particles, Lights, P, Rng, fit, clamp, smooth, ease, sparkle, flare, TAU, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "B1 Mob Zephyr Moth",
  desc: "Sweeping emerald-cyan moth-wing wind-vanes fold inward and snap open into a 4-wing butterfly gale burst trailing bioluminescent scales.",
  tags: ["pixtel", "batch1", "mob", "wind", "nature", "non-circular", "one-shot"],
  size: [120, 120],
  origin: [60, 60],
  duration: 0.65,
  loop: false,
  fps: 26,
  bg: "dark",
  options: {
    palette: PAL.heal,
    accent: PAL.cyber,
    mode: "vortex",
    reach: 36,
    seed: 101,
  },
};

const D = meta.duration;
const DET_T = 0.32;

/** Draw one sculpted sweeping moth wing (upper forewing + tailed lower hindwing) on side = -1 | 1. */
function drawMothWing(p, side, spread, scale, C, A, fade, hot) {
  const s = side;
  // Upper sweeping forewing silhouette (5 crisp vertices — blazing fast!)
  const fx1 = s * (5 + 16 * spread) * scale;
  const fy1 = (-8 - 26 * spread) * scale;
  const fx2 = s * (12 + 34 * spread) * scale;
  const fy2 = (-14 - 18 * spread) * scale;
  const fx3 = s * (8 + 26 * spread) * scale;
  const fy3 = (2 - 2 * spread) * scale;
  const foreWing = [
    [s * 2, -2],
    [fx1, fy1],
    [fx2, fy2],
    [fx3, fy3],
    [s * 2, 4],
  ];
  p.glowLine(s * 3, -1, fx2, fy2, 5, A[5], 0.34 * fade);
  // Crisp veined forewing outline + translucent wind-blade ribs (lines & light, no heavy flat blob!)
  p.polyline([foreWing[0], foreWing[1], foreWing[2], foreWing[3], foreWing[4]], hot ? WHITE : A[6], fade);
  // Inner swept wind-rib veins radiating to wingtip
  p.line(s * 3, -1, fx2 * 0.96, fy2 * 0.96, hot ? WHITE : C[6], fade);
  p.line(s * 3, 1, fx1 * 0.92, fy1 * 0.9, C[5], fade * 0.9);
  p.line(s * 3, 2, fx3 * 0.94, fy3 * 0.92, C[5], fade * 0.85);
  // Bright eye-spot diamond on the forewing
  const ex = (fx1 + fx2 + fx3) * 0.31;
  const ey = (fy1 + fy2 + fy3) * 0.31;
  p.poly([[ex, ey - 3], [ex + s * 3, ey], [ex, ey + 3], [ex - s * 3, ey]], hot ? WHITE : A[5], fade * 0.92);

  // Lower swallowtail hindwing silhouette
  const hx1 = s * (8 + 24 * spread) * scale;
  const hy1 = (8 + 10 * spread) * scale;
  const hx2 = s * (6 + 18 * spread) * scale;
  const hy2 = (16 + 22 * spread) * scale; // swallowtail tip!
  const hx3 = s * (2 + 7 * spread) * scale;
  const hy3 = (10 + 11 * spread) * scale;
  p.glowLine(s * 2, 4, hx2, hy2, 4, C[5], 0.28 * fade);
  p.polyline([[s * 2, 4], [hx1, hy1], [hx2, hy2], [hx3, hy3], [s * 2, 5]], hot ? WHITE : C[6], fade * 0.94);
  p.line(s * 2, 4, hx2 * 0.94, hy2 * 0.94, A[5], fade * 0.85);
}

export function create(o) {
  const C = fit(o.palette ?? PAL.heal, 8);
  const A = fit(o.accent ?? PAL.cyber, 8);
  const R = new Rng(o.seed ?? 101);
  const REACH = clamp(o.reach ?? 36, 20, 44);
  const mode = o.mode ?? "vortex";
  const ps = new Particles({ rng: R, sparks: [WHITE, A[5], C[6], C[4]] });
  const lights = new Lights();

  if (mode === "vortex") {
    lights.add(0, 0, REACH * 0.85, C[5], 0.45, DET_T);
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const sx = side * R.range(REACH * 0.55, REACH * 0.98);
      const sy = R.range(-REACH * 0.65, REACH * 0.55);
      const delay = R.range(0, 0.05);
      const life = DET_T - delay - 0.02;
      ps.spawn(P.MOTE, sx, sy, -sx / life, -sy / life, life, i % 2 === 0 ? C[6] : A[5], 1, delay);
    }
  } else if (mode === "crescent") {
    lights.add(14, 0, 26, A[5], 0.65, 0.28);
    for (let i = 0; i < 12; i++) {
      const a = R.range(-0.48, 0.48);
      const sp = R.range(42, 78);
      ps.spawn(P.FLAKE, 4, R.range(-8, 8), Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.2, 0.36), i % 2 === 0 ? C[6] : A[5], 1.2, R.range(0, 0.06));
    }
  } else {
    lights.add(12, 0, 22, C[5], 0.58, 0.26);
    for (let i = 0; i < 10; i++) {
      const lane = (i % 3) - 1;
      const a = lane * 0.16 + R.range(-0.04, 0.04);
      const sp = R.range(46, 86);
      ps.spawn(i % 2 === 0 ? P.STAR : P.FLAKE, 4, lane * 3, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.18, 0.32), i % 3 === 0 ? WHITE : C[6], 1.1, R.range(0, 0.05));
    }
  }

  let t = 0;
  let burst = false;

  return {
    update(dt) {
      t += dt;
      if (mode === "vortex" && !burst && t >= DET_T) {
        burst = true;
        const rem = D - DET_T;
        lights.add(0, -2, REACH + 8, A[5], 0.85, rem * 0.8);
        for (let i = 0; i < 16; i++) {
          const side = i % 2 === 0 ? 1 : -1;
          const a = side > 0 ? R.range(-1.1, 1.0) : Math.PI + R.range(-1.0, 1.1);
          const sp = R.range(44, 92);
          ps.spawn(
            i % 3 === 0 ? P.STAR : P.FLAKE,
            side * 6,
            R.range(-6, 6),
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            R.range(0.16, rem - 0.04),
            i % 3 === 0 ? WHITE : i % 2 === 0 ? A[6] : C[6],
            1.25
          );
        }
      }
      ps.update(dt);
      lights.update(dt);
    },
    done() {
      return t >= D;
    },
    draw(p) {
      if (t >= D - 1e-4) return;

      if (mode === "vortex") {
        // Phase 1: Moth wings fold sharply inward pulling wind-vein ribbons; Phase 2: 4-Wing Butterfly Gale Burst (ZERO circles!)
        const sc = REACH / 36;
        if (t < DET_T) {
          const u = clamp(t / DET_T);
          const fold = 0.82 - 0.58 * ease.inQuad(u);
          const hot = u > 0.8;
          drawMothWing(p, -1, fold, sc, C, A, 0.92, hot);
          drawMothWing(p, 1, fold, sc, C, A, 0.92, hot);
          // Central bioluminescent diamond thorax building charge
          const cr = 3 + 3.5 * u;
          p.poly([[0, -cr * 1.4], [cr * 0.7, 0], [0, cr * 1.4], [-cr * 0.7, 0]], hot ? WHITE : A[6], 0.96);
          // Twin sweeping antennae curves above thorax
          p.polyline([[0, -cr], [-5 - 4 * fold, -12 - 6 * fold], [-9 - 6 * fold, -10 - 4 * fold]], C[6], 0.88);
          p.polyline([[0, -cr], [5 + 4 * fold, -12 - 6 * fold], [9 + 6 * fold, -10 - 4 * fold]], C[6], 0.88);
        } else {
          const bt = t - DET_T;
          const bd = D - DET_T;
          const bu = clamp(bt / 0.16);
          const fade = 1 - smooth(bd * 0.38, bd - 0.03, bt);
          if (fade > 0.02) {
            const hot = bt < 0.075;
            if (hot) {
              sparkle(p, 0, -2, 13 * (1 - bt / 0.075), WHITE, A[5], 0.8);
              flare(p, 0, -2, 14 * (1 - bt / 0.075), 0.78, C);
            }
            // Wide explosive 4-wing gale snap-open + trailing outer gale chevron wake
            const open = 0.35 + 0.82 * ease.outBack(bu);
            drawMothWing(p, -1, open, sc, C, A, fade, hot);
            drawMothWing(p, 1, open, sc, C, A, fade, hot);
            // Outer twin wind-gust wake chevrons peeling off wingtips
            const wake = (18 + 26 * ease.outCubic(bu)) * sc;
            for (const side of [-1, 1]) {
              p.polyline(
                [
                  [side * (wake - 8), -18 * sc],
                  [side * wake, -4 * sc],
                  [side * (wake - 7), 14 * sc],
                ],
                hot ? WHITE : A[5],
                fade * 0.88
              );
            }
          }
        }
      } else if (mode === "crescent") {
        // Twin razor V-wing wind-sickles slashing forward
        const fade = 1 - smooth(0.28, D - 0.04, t);
        if (fade > 0.02) {
          const u = clamp(t / 0.24);
          const hot = t < 0.07;
          const lead = 12 + 26 * ease.outCubic(u);
          const span = 12 + 18 * ease.outCubic(u);
          p.glowLine(6, -span, lead, -2, 4, A[5], 0.32 * fade);
          p.glowLine(6, span, lead, 2, 4, A[5], 0.32 * fade);
          p.polyline([[4, -span], [lead, -2], [lead - 10, -span * 0.45]], hot ? WHITE : C[6], fade);
          p.polyline([[4, span], [lead, 2], [lead - 10, span * 0.45]], hot ? WHITE : C[6], fade);
          p.polyline([[2, -span * 0.65], [lead - 6, 0], [2, span * 0.65]], A[5], fade * 0.82);
        }
      } else {
        // Triple forward lance-gust needles with winged barbs
        const fade = 1 - smooth(0.26, D - 0.04, t);
        if (fade > 0.02) {
          const u = clamp(t / 0.22);
          const len = 10 + (REACH - 6) * ease.outCubic(u);
          const tail = 14 * smooth(0.14, 0.48, t);
          for (const a of [-0.18, 0, 0.18]) {
            const ca = Math.cos(a), sa = Math.sin(a);
            const nx = -sa, ny = ca;
            const x0 = ca * tail, y0 = sa * tail;
            const x1 = ca * len, y1 = sa * len;
            p.glowLine(x0, y0, x1, y1, 3.5, C[5], 0.32 * fade);
            p.line(x0, y0, x1, y1, (s) => (s > 0.65 ? WHITE : A[5]), fade);
            // Arrowhead barb at tip
            p.polyline([[x1 - ca * 5 + nx * 3, y1 - sa * 5 + ny * 3], [x1, y1], [x1 - ca * 5 - nx * 3, y1 - sa * 5 - ny * 3]], WHITE, fade);
          }
        }
      }

      ps.draw(p);
      lights.draw(p);
    },
  };
}
