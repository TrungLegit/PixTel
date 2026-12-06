import { Particles, Bits, Lights, P, B, Rng, fit, flare, sparkle, clamp, ease, smooth, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "Ranger shot",
  desc: "Vibrating golden bowstring twang, curved hawk-wing sonic wind arc, spiraling gale ribbon, and piercing arrow streaks.",
  tags: ["ranger", "bow", "crossbow", "arrow", "wind", "directional", "pixtel", "one-shot"],
  size: [148, 96],
  origin: [28, 48],
  duration: 0.50,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: PAL.heal,
    accent: PAL.gold,
    rays: 1,
    heavy: false,
    seed: 37,
  },
};

const D = meta.duration;

export function create(o) {
  const C = fit(o.palette ?? PAL.heal, 8);
  const A = fit(o.accent ?? PAL.gold, 7);
  const R = new Rng(o.seed);
  const RAYS = clamp(Math.round(o.rays ?? 1), 1, 5);
  const HEAVY = Boolean(o.heavy);
  const ps = new Particles({ rng: R, sparks: [WHITE, A[5], C[5], C[3]] });
  const bits = new Bits({ ground: () => 28 });
  const lights = new Lights();

  lights.add(10, 0, HEAVY ? 42 : 34, C[5], 0.82, 0.22);
  lights.add(36, 0, 28, A[4], 0.68, 0.26);

  // Spiraling wind-leaf shards & bowstring release sparks
  for (let i = 0; i < (HEAVY ? 16 : 12); i++) {
    const a = R.range(-0.48, 0.48);
    const sp = R.range(90, 230);
    ps.spawn(
      i % 3 === 0 ? P.STAR : P.SPARK,
      6,
      R.range(-5, 5),
      Math.cos(a) * sp,
      Math.sin(a) * sp,
      R.range(0.16, 0.34),
      i % 2 === 0 ? WHITE : A[5],
      R.range(0.9, 1.4)
    );
  }
  for (let i = 0; i < 7; i++) {
    const a = R.range(-0.65, 0.65);
    const sp = R.range(48, 130);
    bits.add({
      kind: B.SHARD,
      x: 8,
      y: R.range(-8, 8),
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 10,
      g: 0.12,
      drag: 2.1,
      bounce: 0,
      life: R.range(0.22, 0.38),
      a: R.range(0, Math.PI * 2),
      va: R.range(-18, 18),
      s: R.range(1.8, 3.2),
      c: i % 2 === 0 ? C[5] : A[4],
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

      // 1. Vibrating Golden Bowstring V-Chord Twang
      if (t < 0.24) {
        const bf = 1 - smooth(0.10, 0.24, t);
        const twang = Math.sin(t * 95) * 4.5 * (1 - t / 0.24);
        p.line(-6, -16, 3 + twang, 0, t < 0.05 ? WHITE : A[5], bf);
        p.line(-6, 16, 3 + twang, 0, t < 0.05 ? WHITE : A[5], bf);
      }

      // 2. Curved Hawk-Wing Sonic Wind Crescent sweeping forward
      if (t < 0.30) {
        const wu = clamp(t / 0.24);
        const cx = -4 + (HEAVY ? 48 : 38) * ease.outQuart(wu);
        const rad = (HEAVY ? 23 : 19) + 5 * wu;
        const wf = 1 - smooth(0.12, 0.30, t);
        const thick = (HEAVY ? 3.8 : 2.8) * (1 - wu * 0.6);
        p.arc(
          cx,
          0,
          rad,
          (q) => Math.max(0.8, thick * Math.sin(q * Math.PI)),
          -0.86,
          0.86,
          t < 0.06 ? WHITE : C[6],
          wf
        );
        p.glow(cx + rad, 0, 14, C[5], 0.36 * wf);
      }

      // 3. Swirling Wind-Gale Helix around the main arrow trajectory
      if (t < 0.30) {
        const hf = 1 - smooth(0.15, 0.30, t);
        const x0 = 6 + 38 * smooth(0.04, 0.28, t);
        const x1 = 16 + 64 * ease.outCubic(clamp(t / 0.22));
        let px = x0;
        let py = Math.sin(x0 * 0.28 - t * 44) * 4.5;
        for (let x = x0 + 4; x <= x1; x += 4) {
          const y = Math.sin(x * 0.28 - t * 44) * 4.5;
          p.line(px, py, x, y, C[5], hf * 0.8);
          px = x;
          py = y;
        }
      }

      // 4. Radiant Trajectory Rays (1 piercing lance, 3 ballista fan, or 5 recurve volley!)
      const rf = 1 - smooth(0.20, 0.44, t);
      if (rf > 0) {
        const reach = 18 + (HEAVY ? 90 : 80) * ease.outExpo(clamp(t / 0.16));
        const tail = 4 + 58 * smooth(0.06, 0.38, t);
        if (reach > tail + 3) {
          for (let r = 0; r < RAYS; r++) {
            const ang = RAYS === 1 ? 0 : ((r - (RAYS - 1) / 2) / Math.max(1, (RAYS - 1) / 2)) * 0.32;
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const x0 = ca * tail;
            const y0 = sa * tail;
            const x1 = ca * reach;
            const y1 = sa * reach;
            const rayCol = r % 2 === 0 ? C[5] : A[4];
            p.glowLine(x0, y0, x1, y1, HEAVY ? 5 : 3.5, rayCol, 0.32 * rf);
            if (HEAVY && r === Math.floor(RAYS / 2) && t < 0.22) {
              p.beam(x0, y0, x1, y1, 2.2, WHITE, 1);
            } else {
              p.line(x0, y0, x1, y1, (q) => (q > 0.6 ? WHITE : rayCol), rf);
            }
          }
        }
      }

      // 5. Heavy Deadeye / Ballista Diamond Target-Lock Crosshair Flash
      if (HEAVY && t < 0.22) {
        const df = 1 - smooth(0.08, 0.22, t);
        const dr = 7 + 4 * ease.outBack(clamp(t / 0.09));
        const cx = 24;
        const pts = [
          [cx + dr, 0],
          [cx, -dr],
          [cx - dr, 0],
          [cx, dr],
        ];
        for (let i = 0; i < 4; i++) {
          const p0 = pts[i];
          const p1 = pts[(i + 1) % 4];
          p.line(p0[0], p0[1], p1[0], p1[1], t < 0.06 ? WHITE : A[5], df);
        }
      }

      if (t < 0.11) {
        flare(p, 10, 0, (HEAVY ? 16 : 12) * (1 - t / 0.11), 0.85, C);
        sparkle(p, 10, 0, 8 * (1 - t / 0.11), WHITE, A[4], 0.75);
      }

      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
