import { Particles, Bits, Lights, P, B, Rng, fit, clamp, smooth, ease, sparkle, flare, bolt, TAU, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "Ember Nova",
  desc: "Cracked furnace magma fissures ignite a 5-tongue rising flame crown with charred volcanic chunks and golden embers.",
  tags: ["fire", "nova", "shield", "pixtel", "non-circular", "one-shot"],
  size: [112, 112],
  origin: [56, 56],
  duration: 0.65,
  loop: false,
  fps: 22,
  bg: "dark",
  options: {
    palette: PAL.fire,
    gold: PAL.gold,
    reach: 38,
    seed: 29,
  },
};

const D = meta.duration;

/** Draw one sculpted curling flame tongue using fast 5-vertex layered flame polygons (zero round rings). */
function drawFlameTongue(p, bx, by, h, halfW, lean, sway, C, G, fade, hot) {
  if (h < 3) return;
  const tipX = bx + lean + sway;
  const tipY = by - h;
  const midX = bx + lean * 0.45 + sway * 0.35;
  const midY = by - h * 0.52;
  p.glowLine(bx, by, tipX, tipY, 5.5, C[5], 0.32 * fade);
  // Outer blazing crimson-orange flame silhouette
  p.poly(
    [
      [bx - halfW, by],
      [midX - halfW * 0.72, midY],
      [tipX, tipY],
      [midX + halfW * 0.72, midY],
      [bx + halfW, by],
    ],
    (x, y) => {
      const fy = (by - y) / Math.max(1, h);
      if (hot) return WHITE;
      return fy > 0.62 ? C[5] : fy > 0.25 ? C[4] : C[2];
    },
    fade * 0.94
  );
  // Inner gold-white furnace heart
  const iw = halfW * 0.48;
  const ih = h * 0.68;
  p.tri(
    bx - iw,
    by - 1,
    bx + iw,
    by - 1,
    bx + lean * 0.6 + sway * 0.5,
    by - ih,
    hot ? WHITE : G[6],
    fade
  );
  p.line(bx, by - 1, bx + lean * 0.45 + sway * 0.35, by - ih * 0.78, WHITE, fade);
}

export function create(o) {
  const C = fit(o.palette ?? PAL.fire, 8);
  const G = fit(o.gold ?? PAL.gold, 8);
  const REACH = clamp(o.reach ?? 38, 22, 44);
  const R = new Rng(o.seed ?? 29);
  const ps = new Particles({ rng: R, ground: () => 28, sparks: [WHITE, G[6], C[5], C[3]] });
  const bits = new Bits({ ground: () => 28 });
  const lights = new Lights();

  lights.add(0, 0, REACH + 6, C[5], 0.88, 0.38);
  lights.add(0, -14, 24, G[5], 0.72, 0.24);

  // 5 asymmetric furnace flame tongues erupting upward in a jagged crown
  const tongues = [
    { bx: 0, by: 20, h: 46, w: 7.5, lean: 0, phase: 0.0, delay: 0.0 },
    { bx: -13, by: 22, h: 35, w: 6.0, lean: -11, phase: 1.4, delay: 0.02 },
    { bx: 13, by: 22, h: 34, w: 6.0, lean: 11, phase: 2.8, delay: 0.025 },
    { bx: -24, by: 24, h: 24, w: 4.8, lean: -15, phase: 4.1, delay: 0.05 },
    { bx: 24, by: 24, h: 25, w: 4.8, lean: 15, phase: 5.2, delay: 0.055 },
  ];

  // 5 radiating ground magma fault cracks along the floor plane
  const cracks = [-2.8, -1.95, -0.45, 0.3, 2.35].map((ang) =>
    bolt(new Rng(R.int(1, 9999)), 0, 22, Math.cos(ang) * REACH, 22 + Math.sin(ang) * (REACH * 0.34), {
      jag: 0.18,
      depth: 3,
    })
  );

  // Furnace fire puffs, rising embers, dark smoke & tumbling lava chunks
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + R.range(-1.1, 1.1);
    const sp = R.range(42, 92);
    ps.spawn(
      i % 2 === 0 ? P.EMBER : P.SPARK,
      R.range(-16, 16),
      R.range(6, 22),
      Math.cos(a) * sp,
      Math.sin(a) * sp,
      R.range(0.22, 0.48),
      i % 3 === 0 ? WHITE : i % 2 === 0 ? G[6] : C[5],
      1.1,
      R.range(0, 0.06)
    );
  }
  for (let i = 0; i < 5; i++) {
    ps.spawn(
      P.SMOKE,
      R.range(-16, 16),
      R.range(2, 16),
      R.range(-14, 14),
      -R.range(24, 48),
      R.range(0.28, 0.48),
      0,
      R.range(4, 6.2),
      R.range(0.03, 0.09)
    );
  }
  for (let i = 0; i < 6; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    bits.add({
      kind: B.CHUNK,
      x: R.range(-10, 10),
      y: 16,
      vx: side * R.range(20, 62),
      vy: -R.range(85, 145),
      a: R.range(0, TAU),
      va: R.range(-11, 11),
      s: R.range(2.0, 3.0),
      ramp: [C[0], C[1], C[3], C[5], G[6]],
      g: 0.58,
      bounce: 0.35,
      life: R.range(0.3, 0.5),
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
    done() {
      return t >= D;
    },
    draw(p) {
      if (t >= D - 1e-4) return;
      const fade = 1 - smooth(0.34, D - 0.04, t);
      if (fade <= 0.02) {
        bits.draw(p);
        ps.draw(p);
        lights.draw(p);
        return;
      }

      ps.draw(p, "back");

      const hot = t < 0.07;

      // Isometric golden-hex shield ward flash at floor center (angular hexagon lines, zero round ring!)
      if (t < 0.28) {
        const su = clamp(t / 0.14);
        const sf = 1 - smooth(0.14, 0.28, t);
        const rx = 20 * ease.outBack(su);
        const ry = rx * 0.42;
        for (let i = 0; i < 6; i++) {
          const a0 = (i / 6) * TAU - Math.PI / 6;
          const a1 = ((i + 1) / 6) * TAU - Math.PI / 6;
          p.line(Math.cos(a0) * rx, 22 + Math.sin(a0) * ry, Math.cos(a1) * rx, 22 + Math.sin(a1) * ry, hot ? WHITE : G[5], sf);
        }
      }

      // Radiating cracked magma floor fissures
      const cReach = ease.outQuart(clamp(t / 0.14));
      for (let i = 0; i < cracks.length; i++) {
        const pts = cracks[i];
        const sub = pts.slice(0, Math.max(2, Math.ceil(pts.length * cReach)));
        const tip = sub[sub.length - 1];
        p.glowLine(0, 22, tip[0], tip[1], 4, C[5], 0.28 * fade);
        p.polyline(sub, hot ? WHITE : i % 2 === 0 ? G[6] : C[5], fade);
      }

      // 5 Sculpted Rising Furnace Flame Tongues
      for (const tg of tongues) {
        const tt = t - tg.delay;
        if (tt <= 0 || tt >= D - 0.05) continue;
        const grow = ease.outBack(clamp(tt / 0.1));
        const die = 1 - smooth(0.3, D - tg.delay - 0.05, tt);
        if (die <= 0.04) continue;
        const sway = Math.sin(tt * 22 + tg.phase) * 3.2;
        drawFlameTongue(p, tg.bx, tg.by, tg.h * grow * (0.4 + 0.6 * die), tg.w * (0.45 + 0.55 * die), tg.lean * grow, sway, C, G, die, tt < 0.055);
      }

      if (t < 0.09) {
        const hf = 1 - t / 0.09;
        sparkle(p, 0, 12, 13 * hf, WHITE, G[5], 0.85);
        flare(p, 0, 12, 14 * hf, 0.8, C);
      }

      bits.draw(p);
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}
