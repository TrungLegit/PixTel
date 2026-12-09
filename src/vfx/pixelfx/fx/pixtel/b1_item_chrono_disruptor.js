import { Particles, Bits, Lights, P, B, Rng, fit, clamp, smooth, ease, sparkle, flare, bolt, crystal, TAU, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "B1 Item Chrono Disruptor",
  desc: "Hovering faceted hourglass diamond mine framed by snapping L-brackets and chrono scanlines shatters into X-rift glass cracks, crystal shards, and RGB glitch tears.",
  tags: ["pixtel", "batch1", "quantum", "ice", "quake", "non-circular", "one-shot"],
  size: [112, 112],
  origin: [56, 56],
  duration: 1.5,
  loop: false,
  fps: 20,
  bg: "dark",
  options: {
    palette: PAL.cyber,
    amber: PAL.volt,
    radius: 34,
    seed: 31,
  },
};

const D = meta.duration;
const DET_T = 1.18;

/** Draw a crisp L-shaped corner lock bracket at (cx, cy) with arm directions (dx, dy). */
function drawCornerBracket(p, cx, cy, dx, dy, len, col, glowCol, a) {
  p.glowLine(cx, cy, cx + dx * len, cy, 3, glowCol, 0.25 * a);
  p.glowLine(cx, cy, cx, cy + dy * len, 3, glowCol, 0.25 * a);
  p.line(cx, cy, cx + dx * len, cy, col, a);
  p.line(cx, cy, cx, cy + dy * len, col, a);
  p.dot(cx, cy, WHITE, a);
}

export function create(o) {
  const C = fit(o.palette ?? PAL.cyber, 8);
  const A = fit(o.amber ?? PAL.volt, 8);
  const R = new Rng(o.seed ?? 31);
  const RAD = clamp(o.radius ?? 34, 20, 38);
  const ps = new Particles({ rng: R, sparks: [WHITE, C[6], A[5], C[3]] });
  const bits = new Bits();
  const lights = new Lights();

  lights.add(0, 0, 18, C[5], 0.36, DET_T);

  // 6 jagged X/star glass-fracture fault lines radiating on detonation (zero rings!)
  const crackAngles = [-2.55, -1.57, -0.58, 0.58, 1.57, 2.55];
  const cracks = crackAngles.map((ang, i) => {
    const len = RAD * (i % 3 === 1 ? 1.02 : 1.14);
    return bolt(new Rng(R.int(1, 9999)), 0, 0, Math.cos(ang) * len, Math.sin(ang) * len, {
      jag: 0.2,
      depth: 3,
    });
  });

  // Staggered horizontal RGB time-glitch tear bars
  const glitchBars = Array.from({ length: 7 }, (_, i) => ({
    y: -26 + i * 8.6 + R.range(-1.5, 1.5),
    w: R.range(18, 42),
    dir: i % 2 === 0 ? 1 : -1,
    speed: R.range(14, 34),
    amber: i % 3 === 1,
  }));

  // 4 outward-erupting micro time-crystals on detonation
  const shardCrystals = [
    { x: -16, y: 12, h: 21, w: 5.2, lean: -9 },
    { x: 16, y: 12, h: 21, w: 5.2, lean: 9 },
    { x: -8, y: 0, h: 17, w: 4.4, lean: -4 },
    { x: 8, y: 0, h: 17, w: 4.4, lean: 4 },
  ];

  let t = 0;
  let detonated = false;

  return {
    update(dt) {
      t += dt;
      if (!detonated && t >= DET_T) {
        detonated = true;
        const rem = D - DET_T;
        lights.add(0, 0, RAD + 8, A[5], 0.9, rem * 0.82);
        lights.add(0, 0, 22, WHITE, 0.78, 0.12);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU + R.range(-0.12, 0.12);
          const sp = R.range(48, 92);
          ps.spawn(
            i % 3 === 0 ? P.STAR : P.SPARK,
            0,
            0,
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            R.range(0.14, rem - 0.04),
            i % 2 === 0 ? C[6] : A[5],
            1.05
          );
        }
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU + R.range(-0.18, 0.18);
          const sp = R.range(45, 95);
          bits.add({
            kind: B.SHARD,
            x: Math.cos(a) * 4,
            y: Math.sin(a) * 4,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            a,
            va: R.range(-14, 14),
            s: R.range(3.2, 5.5),
            c: i % 2 === 0 ? C[6] : A[5],
            g: 0.15,
            drag: 2.8,
            life: R.range(0.16, rem - 0.04),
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
        // Phase 1: Faceted Hourglass Diamond Mine + Snapping Corner L-Brackets + Chrono Scanlines (ZERO circles!)
        const armU = ease.outBack(clamp(t / 0.22));
        const prog = t / DET_T;
        const bob = Math.sin(t * 6.5) * 1.6;
        const pulseSpeed = 5 + prog * 18;
        const pulse = 0.5 + 0.5 * Math.sin(t * pulseSpeed);
        const hot = prog > 0.84 && pulse > 0.4;

        // 4 crisp L-brackets snapping inward from outer reticle to lock box
        const bSpan = (28 - 11 * armU) - prog * 4 + (1 - pulse) * 2.2;
        const bLen = 6.5 + pulse * 1.5;
        const bCol = hot ? WHITE : pulse > 0.55 ? A[5] : C[6];
        drawCornerBracket(p, -bSpan, -bSpan + bob, 1, 1, bLen, bCol, C[5], 1);
        drawCornerBracket(p, bSpan, -bSpan + bob, -1, 1, bLen, bCol, C[5], 1);
        drawCornerBracket(p, -bSpan, bSpan + bob, 1, -1, bLen, bCol, A[5], 1);
        drawCornerBracket(p, bSpan, bSpan + bob, -1, -1, bLen, bCol, A[5], 1);

        // Diamond-axis crosshair reticle ticks (crisp opaque chevrons breathing inward, NOT a circle!)
        if (t > 0.16) {
          const tickD = RAD * (0.9 - 0.2 * prog) + (1 - pulse) * 2.5;
          const tickCol = hot ? WHITE : pulse > 0.5 ? A[5] : C[5];
          // N / S downward & upward chevrons
          p.polyline([[-4, -tickD - 3], [0, -tickD + 1], [4, -tickD - 3]], tickCol, 1);
          p.polyline([[-4, tickD + 3], [0, tickD - 1], [4, tickD + 3]], tickCol, 1);
          // W / E inward chevrons
          p.polyline([[-tickD - 3, -4], [-tickD + 1, 0], [-tickD - 3, 4]], tickCol, 1);
          p.polyline([[tickD + 3, -4], [tickD - 1, 0], [tickD + 3, 4]], tickCol, 1);
        }

        // Horizontal chrono scanline sweeping up and down the diamond core
        const scanY = bob + Math.sin(t * 9) * 11;
        p.line(-bSpan + 3, scanY, bSpan - 3, scanY, A[5], 0.55);

        // Faceted Crystalline Hourglass Core (upper inverted pyramid + lower upright pyramid)
        const hw = 6.8 + pulse * 0.8;
        const hh = 11.5 + pulse * 1.0;
        // Outer dark beveled shell
        p.poly(
          [
            [-hw, -hh + bob],
            [hw, -hh + bob],
            [2.4, bob],
            [hw, hh + bob],
            [-hw, hh + bob],
            [-2.4, bob],
          ],
          (x, y) => {
            if (hot) return WHITE;
            if (Math.abs(x) < 1.2) return WHITE;
            if (x < 0) return y < bob ? C[6] : A[5];
            return y < bob ? C[4] : C[2];
          },
          0.96
        );
        // Crisp outline frame edges on the hourglass
        p.line(-hw, -hh + bob, hw, -hh + bob, WHITE, 0.9);
        p.line(-hw, hh + bob, hw, hh + bob, A[5], 0.9);
        // Glowing center hourglass pinch spark
        p.glow(0, bob, 11 + pulse * 5, pulse > 0.5 ? A[5] : C[5], 0.35 + pulse * 0.25);
        sparkle(p, 0, bob, 3 + pulse * 2.5, WHITE, A[5], 0.45);
      } else {
        // Phase 2: X-Rift Glass-Fracture Shatter + Time-Crystal Spikes + Horizontal RGB Glitch Bars (ZERO circles!)
        const bt = t - DET_T;
        const bd = D - DET_T;
        const bu = clamp(bt / 0.14);
        const fade = 1 - smooth(bd * 0.38, bd - 0.03, bt);
        if (fade <= 0.02) {
          bits.draw(p);
          ps.draw(p);
          lights.draw(p);
          return;
        }

        // 2-frame hero star flash
        if (bt < 0.08) {
          const hf = 1 - bt / 0.08;
          sparkle(p, 0, 0, 15 * hf, WHITE, A[5], 0.85);
          flare(p, 0, 0, 18 * hf, 0.85, C);
        }

        // Jagged X-star glass fracture cracks shooting outward
        const reach = ease.outQuart(bu);
        for (let ci = 0; ci < cracks.length; ci++) {
          const pts = cracks[ci];
          const maxIdx = Math.max(2, Math.ceil(pts.length * reach));
          const sub = pts.slice(0, maxIdx);
          const cCol = bt < 0.07 ? WHITE : ci % 2 === 0 ? C[6] : A[5];
          const tip = sub[sub.length - 1];
          p.glowLine(0, 0, tip[0], tip[1], 4.5, ci % 2 === 0 ? C[5] : A[5], 0.32 * fade);
          p.polyline(sub, cCol, fade);
        }

        // Expanding fractured diamond shock-frame (rotated square with split corners, NOT a circle!)
        const dR = 8 + (RAD - 2) * ease.outCubic(bu);
        const gap = 3.5 + 4 * bu;
        const diag = [
          [0, -dR],
          [dR, 0],
          [0, dR],
          [-dR, 0],
        ];
        for (let k = 0; k < 4; k++) {
          const a0 = diag[k], a1 = diag[(k + 1) % 4];
          const mx = (a0[0] + a1[0]) * 0.5, my = (a0[1] + a1[1]) * 0.5;
          const dx = a1[0] - a0[0], dy = a1[1] - a0[1];
          const L = Math.hypot(dx, dy) || 1;
          const ux = dx / L, uy = dy / L;
          const col = bt < 0.07 ? WHITE : k % 2 === 0 ? C[6] : A[5];
          // Split each diamond edge with a sharp shattered gap in the middle
          p.line(a0[0], a0[1], mx - ux * gap * 0.4, my - uy * gap * 0.4, col, fade);
          p.line(mx + ux * gap * 0.4, my + uy * gap * 0.4, a1[0], a1[1], col, fade);
        }

        // 4 faceted chrono-ice crystal spikes erupting & melting cleanly
        const cGrow = ease.outBack(clamp(bt / 0.09));
        for (const sc of shardCrystals) {
          crystal(p, sc.x, sc.y, sc.h * cGrow * (0.45 + 0.55 * fade), sc.w * fade, sc.lean, C, {
            a: fade,
            white: bt < 0.06,
            glint: clamp(bt / 0.2),
          });
        }

        // Horizontal RGB chrono-glitch tear strips shearing left & right
        for (const gb of glitchBars) {
          const shift = gb.dir * gb.speed * ease.outCubic(bu);
          const halfW = gb.w * 0.5 * (1 - 0.35 * bu);
          const col = bt < 0.06 ? WHITE : gb.amber ? A[5] : C[6];
          p.line(shift - halfW, gb.y, shift + halfW, gb.y, col, fade * 0.85);
          p.line(shift - halfW * 0.7, gb.y + 1, shift + halfW * 0.7, gb.y + 1, gb.amber ? C[4] : A[4], fade * 0.55);
        }
      }

      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
