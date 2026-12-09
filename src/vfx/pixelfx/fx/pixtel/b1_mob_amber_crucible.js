import { Particles, Bits, Lights, P, B, Rng, fit, clamp, smooth, ease, sparkle, flare, bolt, crystal, TAU, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "B1 Mob Amber Crucible",
  desc: "Cracked obsidian magma fissures erupt into faceted molten amber stalagmites, a roaring vertical slag geyser, and ballistic volcanic chunks.",
  tags: ["pixtel", "batch1", "mob", "fire", "lava", "quake", "non-circular", "one-shot"],
  size: [124, 124],
  origin: [62, 62],
  duration: 0.68,
  loop: false,
  fps: 26,
  bg: "dark",
  options: {
    palette: PAL.lava,
    gold: PAL.gold,
    mode: "overpressure",
    radius: 40,
    seed: 303,
  },
};

const D = meta.duration;

export function create(o) {
  const C = fit(o.palette ?? PAL.lava, 8);
  const G = fit(o.gold ?? PAL.gold, 8);
  const R = new Rng(o.seed ?? 303);
  const RAD = clamp(o.radius ?? 40, 22, 44);
  const mode = o.mode ?? "overpressure";
  const ps = new Particles({ rng: R, ground: () => 34, sparks: [WHITE, G[6], C[5], C[3]] });
  const bits = new Bits({ ground: () => 34 });
  const lights = new Lights();

  // 5 Hexagonal Molten Amber Stalagmites erupting asymmetrically from cracked ground
  const stalagmites = [
    { x: 0, y: 24, h: 42, w: 9.2, lean: 1, delay: 0.0, pal: G },
    { x: -16, y: 27, h: 32, w: 7.2, lean: -11, delay: 0.025, pal: C },
    { x: 16, y: 27, h: 30, w: 7.0, lean: 12, delay: 0.03, pal: C },
    { x: -30, y: 29, h: 20, w: 5.4, lean: -12, delay: 0.055, pal: G },
    { x: 30, y: 29, h: 21, w: 5.4, lean: 13, delay: 0.06, pal: G },
  ];

  // Jagged floor magma fault cracks radiating across an isometric plane
  const cracks = [-2.75, -1.9, -0.55, 0.25, 2.35].map((ang) =>
    bolt(new Rng(R.int(1, 9999)), 0, 24, Math.cos(ang) * RAD, 24 + Math.sin(ang) * (RAD * 0.34), {
      jag: 0.18,
      depth: 3,
    })
  );

  if (mode === "overpressure") {
    lights.add(0, 2, RAD + 8, G[5], 0.9, 0.36);
    lights.add(0, -18, 28, C[5], 0.72, 0.3);
    // Upward geyser fire puffs + molten sparks
    for (let i = 0; i < 9; i++) {
      ps.spawn(
        P.FIRE,
        R.range(-10, 10),
        R.range(6, 22),
        R.range(-22, 22),
        -R.range(52, 115),
        R.range(0.24, 0.44),
        0,
        R.range(3.0, 5.2),
        R.range(0, 0.06)
      );
    }
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI / 2 + R.range(-1.05, 1.05);
      const sp = R.range(55, 110);
      ps.spawn(
        P.SPARK,
        R.range(-8, 8),
        18,
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        R.range(0.22, 0.42),
        i % 3 === 0 ? WHITE : G[5],
        1,
        0.02
      );
    }
    for (let i = 0; i < 5; i++) {
      ps.spawn(
        P.SMOKE,
        R.range(-14, 14),
        R.range(0, 16),
        R.range(-16, 16),
        -R.range(24, 48),
        R.range(0.3, 0.5),
        0,
        R.range(4.2, 6.5),
        R.range(0.04, 0.1)
      );
    }
    // Ballistic molten rock chunks & lava drips
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      bits.add({
        kind: i % 2 === 0 ? B.CHUNK : B.DRIP,
        x: R.range(-8, 8),
        y: 16,
        vx: side * R.range(24, 68),
        vy: -R.range(95, 165),
        a: R.range(0, TAU),
        va: R.range(-10, 10),
        s: i % 2 === 0 ? R.range(2.2, 3.2) : 2,
        c: G[5],
        ramp: [C[0], C[1], C[3], C[5], G[6]],
        g: 0.62,
        bounce: 0.35,
        life: R.range(0.32, 0.54),
      });
    }
  } else {
    lights.add(18, 0, RAD * 0.9, C[5], 0.8, 0.32);
    for (let i = 0; i < 14; i++) {
      const a = R.range(-0.7, 0.7);
      const sp = R.range(52, 96);
      ps.spawn(
        P.SPARK,
        4,
        0,
        Math.cos(a) * sp,
        Math.sin(a) * sp - 12,
        R.range(0.2, 0.38),
        i % 2 === 0 ? G[5] : C[5],
        1,
        0.02
      );
    }
    for (let i = 0; i < 5; i++) {
      const a = R.range(-0.55, 0.55);
      const sp = R.range(55, 95);
      bits.add({
        kind: B.SHARD,
        x: 6,
        y: 0,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        a,
        va: R.range(-10, 10),
        s: R.range(3, 5),
        c: i % 2 === 0 ? G[5] : C[5],
        g: 0.25,
        drag: 2.0,
        life: R.range(0.24, 0.44),
      });
    }
  }

  let t = 0;
  return {
    update(dt) {
      t += dt;
      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },
    done() {
      return t >= D;
    },
    draw(p) {
      if (t >= D - 1e-4) return;
      const fade = 1 - smooth(0.36, D - 0.04, t);
      if (fade <= 0.02) {
        bits.draw(p);
        ps.draw(p);
        lights.draw(p);
        return;
      }

      ps.draw(p, "back");

      if (mode === "overpressure") {
        const u = clamp(t / 0.22);
        const hot = t < 0.075;

        // Radiating magma floor fault fissures
        const cReach = ease.outQuart(clamp(t / 0.16));
        for (let i = 0; i < cracks.length; i++) {
          const pts = cracks[i];
          const sub = pts.slice(0, Math.max(2, Math.ceil(pts.length * cReach)));
          const tip = sub[sub.length - 1];
          p.glowLine(0, 24, tip[0], tip[1], 4.5, C[5], 0.3 * fade);
          p.polyline(sub, hot ? WHITE : i % 2 === 0 ? G[6] : C[5], fade);
        }

        // Roaring central vertical molten geyser spear shooting up to y = -48
        if (t < 0.46) {
          const gf = 1 - smooth(0.18, 0.46, t);
          const gh = 58 * ease.outQuart(u);
          const gw = 6.5 * gf;
          p.glowLine(0, 22, 0, 22 - gh, 9 * gf, C[5], 0.48 * gf);
          p.poly(
            [
              [-gw, 22],
              [-gw * 0.42, 22 - gh * 0.65],
              [0, 22 - gh],
              [gw * 0.42, 22 - gh * 0.65],
              [gw, 22],
            ],
            (x, y) => {
              const fy = (22 - y) / Math.max(1, gh);
              if (hot || Math.abs(x) < gw * 0.28) return WHITE;
              return fy > 0.6 ? G[6] : fy > 0.25 ? C[5] : C[3];
            },
            gf * 0.94
          );
        }

        // 5 Faceted Amber Crystal Stalagmites bursting from the fault cracks
        for (const s of stalagmites) {
          const st = t - s.delay;
          if (st <= 0 || st >= D - 0.05) continue;
          const grow = ease.outBack(clamp(st / 0.11));
          const melt = 1 - smooth(0.32, D - s.delay - 0.05, st);
          if (melt <= 0.04) continue;
          crystal(p, s.x, s.y, s.h * grow * (0.45 + 0.55 * melt), s.w * (0.4 + 0.6 * melt), s.lean * grow, s.pal, {
            a: melt,
            white: st < 0.055,
            glint: clamp(st / 0.28),
          });
        }

        if (t < 0.09) {
          const hf = 1 - t / 0.09;
          sparkle(p, 0, 14, 13 * hf, WHITE, G[5], 0.85);
          flare(p, 0, 10, 14 * hf, 0.8, C);
        }
      } else {
        // Slag Cone: 3 staggered razor V-chevron molten wave crests + twin flank amber stalagmites (ZERO rings!)
        const u = clamp(t / 0.3);
        const hot = t < 0.08;
        if (hot) sparkle(p, 4, 0, 10 * (1 - t / 0.08), WHITE, G[5], 0.78);

        for (let k = 0; k < 3; k++) {
          const ku = clamp((t - k * 0.045) / 0.34);
          if (ku <= 0 || ku >= 1) continue;
          const kf = (1 - smooth(0.45, 1, ku)) * fade;
          const tipX = 10 + (RAD * 1.05 - 6) * ease.outCubic(ku);
          const wingX = tipX - 11 - 6 * ku;
          const wingY = 9 + 20 * ease.outCubic(ku);
          p.glowLine(wingX, -wingY, tipX, 0, 4.5, C[5], 0.32 * kf);
          p.glowLine(wingX, wingY, tipX, 0, 4.5, C[5], 0.32 * kf);
          p.polyline([[wingX, -wingY], [tipX, 0], [wingX, wingY]], hot ? WHITE : k === 0 ? G[6] : C[5], kf);
          p.polyline([[wingX - 2, -wingY * 0.86], [tipX - 3, 0], [wingX - 2, wingY * 0.86]], C[3], kf * 0.85);
        }

        // Twin erupting amber stalagmites on the cone flanks (replaces circular flank rings!)
        const grow = ease.outBack(clamp(t / 0.14));
        for (const sy of [-24, 24]) {
          crystal(p, 32, sy + 8, 18 * grow * fade, 5.2 * fade, sy < 0 ? 4 : -4, G, {
            a: fade,
            white: hot,
            glint: clamp(t / 0.3),
          });
        }
      }

      bits.draw(p);
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}
