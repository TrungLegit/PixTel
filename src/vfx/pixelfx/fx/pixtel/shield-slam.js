import { Particles, Bits, Lights, P, PF, B, Rng, fit, flare, sparkle, clamp, ease, smooth, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "Shield slam",
  desc: "Heraldic golden-prism kite shield lunges forward, unleashing a fiery gold-crimson battering shock-cone, ground fissures, and flying prism shards.",
  tags: ["knight", "shield", "bash", "cone", "prism", "directional", "pixtel", "one-shot"],
  size: [152, 128],
  origin: [28, 70],
  duration: 0.58,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: PAL.holy,
    accent: PAL.fire,
    seed: 23,
  },
};

const D = meta.duration;

export function create(o) {
  const C = fit(o.palette ?? PAL.holy, 7);
  const A = fit(o.accent ?? PAL.fire, 7);
  const R = new Rng(o.seed);
  const floor = () => 6;
  const ps = new Particles({ rng: R, ground: floor, sparks: [WHITE, C[5], A[5], A[3]] });
  const bits = new Bits({ ground: floor });
  const lights = new Lights();

  lights.add(18, -12, 48, C[4], 0.88, 0.28);
  lights.add(38, -10, 34, A[5], 0.72, 0.18);

  // Heavy forward impact sparks & golden-crimson shards in a 95-degree battering cone
  for (let i = 0; i < 20; i++) {
    const a = R.range(-0.74, 0.74);
    const sp = R.range(85, 210);
    ps.spawn(
      P.SPARK,
      16,
      -12 + R.range(-6, 6),
      Math.cos(a) * sp,
      Math.sin(a) * sp - 16,
      R.range(0.16, 0.36),
      i % 3 === 0 ? WHITE : i % 2 === 0 ? C[5] : A[5],
      1,
      R.range(0, 0.03)
    );
  }
  for (let i = 0; i < 8; i++) {
    const a = R.range(-0.62, 0.62);
    const sp = R.range(55, 140);
    bits.add({
      kind: B.SHARD,
      x: 18,
      y: -12,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 24,
      g: 0.45,
      drag: 1.6,
      bounce: 0.35,
      life: R.range(0.24, 0.44),
      a: R.range(0, Math.PI * 2),
      va: R.range(-18, 18),
      s: R.range(2, 3.6),
      c: R.pick([WHITE, C[4], C[5], A[4], A[5]]),
    });
  }
  for (let i = 0; i < 6; i++) {
    ps.spawn(
      P.DUST,
      R.range(8, 28),
      4,
      R.range(22, 74),
      -R.range(8, 22),
      R.range(0.22, 0.40),
      C[2],
      R.range(0.9, 1.4),
      i * 0.015,
      PF.BACK
    );
  }

  let t = 0;
  return {
    update(dt) {
      t += dt;
      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },
    drawBack(p) {
      if (t >= D) return;
      // 3 jagged golden-ember ground fault lines radiating strictly forward
      const crFade = 1 - smooth(0.28, D - 0.04, t);
      if (crFade > 0) {
        const reach = 12 + 58 * ease.outCubic(clamp(t / 0.22));
        const rays = [-0.34, 0.0, 0.34];
        for (let rIdx = 0; rIdx < 3; rIdx++) {
          const ang = rays[rIdx];
          let px = 8;
          let py = 2;
          for (let step = 1; step <= 4; step++) {
            const d = (reach * step) / 4;
            const jag = (step % 2 === 0 ? 1 : -1) * (rIdx === 1 ? 2 : 1.5);
            const nx = 8 + Math.cos(ang) * d;
            const ny = 2 + Math.sin(ang) * d * 0.52 + jag;
            p.glowLine(px, py, nx, ny, 3, A[4], 0.25 * crFade);
            p.line(px, py, nx, ny, step === 4 && t < 0.18 ? WHITE : rIdx === 1 ? C[5] : A[5], crFade * 0.92);
            px = nx;
            py = ny;
          }
        }
      }
      ps.draw(p, "back");
    },
    draw(p) {
      if (t >= D) return;

      // 1. Solid Blazing Heraldic Kite-Shield Crest slamming forward (+X) (shrinks cleanly instead of dithering!)
      if (t < 0.26) {
        const su = clamp(t / 0.11);
        const shrink = 1 - smooth(0.16, 0.26, t);
        const sx = 6 + 15 * ease.outBack(su);
        const hot = t < 0.06;
        const hHalf = 12 * (0.4 + 0.6 * shrink);
        const wFront = 6 * shrink;
        const wBack = 7 * shrink;
        const pts = [
          [sx + wFront, -12],
          [sx - 1, -12 - hHalf],
          [sx - wBack, -12 - hHalf * 0.72],
          [sx - wBack, -12 + hHalf * 0.72],
          [sx - 1, -12 + hHalf],
        ];
        p.poly(
          pts,
          (x, y) => {
            if (hot) return WHITE;
            if (Math.abs(y + 12) < 1.6 || Math.abs(x - sx + 1) < 1.4) return WHITE;
            return x > sx ? C[5] : C[3];
          },
          1
        );
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          p.line(a[0], a[1], b[0], b[1], WHITE, shrink);
        }
        p.glow(sx + 2, -12, 22 * shrink, C[4], 0.48 * shrink);
      }

      // 2. Twin Directional Shock-Cone Arcs (Golden-White primary + Fiery-Amber echo, ZERO cyan/blue!)
      for (let wIdx = 0; wIdx < 2; wIdx++) {
        const wt = t - wIdx * 0.05;
        if (wt <= 0 || wt >= 0.38) continue;
        const wu = clamp(wt / 0.32);
        const rad = 16 + 56 * ease.outQuart(wu);
        const wFade = 1 - smooth(0.18, 0.38, wt);
        const span = 0.78 - wIdx * 0.14;
        const thick = (wIdx === 0 ? 5.2 : 3.0) * (1 - wu * 0.65);
        p.arc(
          10,
          -12,
          rad,
          (u) => Math.max(1, thick * Math.sin(u * Math.PI)),
          -span,
          span,
          wt < 0.06 ? WHITE : wIdx === 0 ? C[5] : A[4],
          wFade
        );
        p.glow(10 + rad * 0.85, -12, 16, wIdx === 0 ? C[4] : A[4], 0.3 * wFade);
      }

      if (t < 0.12) {
        flare(p, 22, -12, 16 * (1 - t / 0.12), 0.85, C);
        sparkle(p, 22, -12, 10 * (1 - t / 0.12), WHITE, C[4], 0.8);
      }

      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
