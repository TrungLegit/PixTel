import { Particles, Lights, P, PF, Rng, fit, crystal, flare, sparkle, clamp, ease, smooth, TAU, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "Arcane burst",
  desc: "An interlocked hexagram star-sigil snaps onto the ground while six faceted arcane crystal spires and starlight plumes erupt upward.",
  tags: ["mage", "arcane", "crystal", "sigil", "eruption", "pixtel", "one-shot"],
  size: [136, 116],
  origin: [68, 76],
  duration: 0.74,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: PAL.arcane,
    accent: PAL.gold,
    seed: 29,
  },
};

const D = meta.duration;

export function create(o) {
  const C = fit(o.palette ?? PAL.arcane, 8);
  const A = fit(o.accent ?? PAL.gold, 7);
  const R = new Rng(o.seed);
  const floor = () => 4;
  const ps = new Particles({ rng: R, ground: floor, sparks: [WHITE, A[5], C[5], C[3]] });
  const lights = new Lights();

  lights.add(0, -14, 52, C[4], 0.85, 0.42);
  lights.add(0, -18, 28, A[4], 0.75, 0.18);

  // 6 Faceted Crystal Spires placed on a 2.5D perspective ellipse (3 back, 3 front)
  const spires = [];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * 0.82 + (i / 6) * TAU + R.range(-0.08, 0.08);
    const rx = 28 + (i % 2) * 6;
    const ry = 12;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    spires.push({
      x,
      y,
      h: R.range(20, 31),
      w: R.range(4.2, 5.8),
      lean: Math.cos(a) * R.range(3, 6),
      delay: 0.03 + (i % 3) * 0.028,
      back: y < 0,
    });
  }

  // Upward-spiraling starlight motes & sparks
  for (let i = 0; i < 18; i++) {
    const a = R.range(0, TAU);
    const rad = R.range(6, 30);
    ps.spawn(
      i % 2 === 0 ? P.STAR : P.SPARK,
      Math.cos(a) * rad,
      Math.sin(a) * rad * 0.42 - 4,
      Math.cos(a) * R.range(18, 65),
      -R.range(65, 165),
      R.range(0.24, 0.50),
      i % 3 === 0 ? A[5] : i % 2 === 0 ? WHITE : C[5],
      R.range(0.9, 1.6),
      R.range(0, 0.08)
    );
  }

  let t = 0, shattered = false;

  const drawHexagram = (p) => {
    const u = clamp(t / 0.16);
    const fade = 1 - smooth(0.42, D - 0.04, t);
    if (fade <= 0) return;
    const rx = 36 * ease.outBack(u);
    const ry = rx * 0.42;
    const rot = t * 1.4;
    const hot = t < 0.08;
    // Two interlocked triangles (Hexagram Star — crisp straight rune lines, zero round rings!)
    for (let tri = 0; tri < 2; tri++) {
      const baseRot = rot * (tri === 0 ? 1 : -1) + tri * (Math.PI / 3);
      const pts = [0, 1, 2].map((k) => {
        const ang = baseRot + (k * TAU) / 3;
        return [Math.cos(ang) * rx, Math.sin(ang) * ry];
      });
      for (let k = 0; k < 3; k++) {
        const p0 = pts[k];
        const p1 = pts[(k + 1) % 3];
        const col = hot ? WHITE : tri === 0 ? C[5] : A[4];
        p.glowLine(p0[0], p0[1], p1[0], p1[1], 4, C[4], 0.28 * fade);
        p.line(p0[0], p0[1], p1[0], p1[1], col, fade * 0.92);
      }
      // Vertex star glints
      if (t < 0.46) {
        for (const pt of pts) {
          p.px(pt[0], pt[1], WHITE);
        }
      }
    }
  };

  const drawSpires = (p, backLayer) => {
    for (const s of spires) {
      if (s.back !== backLayer) continue;
      const st = t - s.delay;
      if (st <= 0 || st >= 0.54) continue;
      const grow = ease.outBack(clamp(st / 0.11));
      const melt = 1 - smooth(0.32, 0.54, st);
      if (melt <= 0.05) continue;
      crystal(p, s.x, s.y, s.h * grow * (0.55 + 0.45 * melt), s.w * melt, s.lean, C, {
        a: melt,
        white: st < 0.06,
        glint: st > 0.08 && st < 0.28,
      });
    }
  };

  return {
    update(dt) {
      t += dt;
      if (!shattered && t >= 0.36) {
        shattered = true;
        for (const s of spires) {
          for (let k = 0; k < 2; k++) {
            ps.spawn(
              P.MOTE,
              s.x,
              s.y - s.h * 0.7,
              R.range(-45, 45),
              -R.range(35, 95),
              R.range(0.18, 0.32),
              k === 0 ? WHITE : A[4],
              0.9
            );
          }
        }
      }
      ps.update(dt);
      lights.update(dt);
    },
    drawBack(p) {
      if (t >= D) return;
      drawHexagram(p);
      drawSpires(p, true);
      ps.draw(p, "back");
    },
    draw(p) {
      if (t >= D) return;
      // Central arcane mana spire beam shooting skyward on cast (thins cleanly to 1px thread, no checkerboard!)
      if (t < 0.32) {
        const bf = 1 - smooth(0.10, 0.32, t);
        const bh = 54 * ease.outQuart(clamp(t / 0.09));
        const bw = 5.6 * bf * bf;
        p.glowLine(0, 0, 0, -bh, 9 * bf, C[4], 0.48 * bf);
        if (bw >= 1.6) {
          p.beam(0, 0, 0, -bh, bw, t < 0.07 ? WHITE : C[6], 1);
        } else {
          p.line(0, 0, 0, -bh, WHITE, bf);
        }
        if (t < 0.14) {
          flare(p, 0, -18, 18 * (1 - t / 0.14), 0.85, C);
          sparkle(p, 0, -bh, 9 * (1 - t / 0.14), WHITE, A[4], 0.75);
        }
      }
      drawSpires(p, false);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
