import { Particles, Bits, Lights, P, B, Rng, fit, clamp, smooth, ease, sparkle, flare, bolt, crystal, TAU, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "B1 Item Crimson Ward",
  desc: "Cursed gothic crown of faceted blood-ruby crystal fangs erupts from a jagged void-rift crossed by twin diagonal crimson X-slash rips.",
  tags: ["pixtel", "batch1", "cursed", "blood", "void", "non-circular", "one-shot"],
  size: [128, 128],
  origin: [64, 64],
  duration: 0.72,
  loop: false,
  fps: 24,
  bg: "dark",
  options: {
    palette: PAL.blood,
    voidPal: PAL.shadow,
    radius: 44,
    seed: 53,
  },
};

const D = meta.duration;

/** Draw a fast, razor-sharp curved diagonal slash ribbon using tapered offset polylines (zero heavy polygon scans). */
function drawFastSlash(p, ang, len, halfW, bow, colCore, colMid, colRim, glowCol, fade, hot) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const nx = -sa, ny = ca;
  const sx = ca * len, sy = sa * len;
  p.glowLine(-sx, -sy, sx, sy, 5.5, glowCol, 0.38 * fade);

  const N = 8;
  const layers = [
    { off: -0.45, col: colRim, a: fade * 0.85 },
    { off: 0.72, col: colMid, a: fade * 0.95 },
    { off: 0.25, col: hot ? WHITE : colMid, a: fade },
    { off: 0.0, col: hot ? WHITE : colCore, a: fade },
  ];
  for (const ly of layers) {
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const s = (i / N) * 2 - 1;
      const env = Math.max(0, 1 - s * s);
      const along = s * len;
      const across = (bow + halfW * ly.off) * env;
      pts.push([ca * along + nx * across, sa * along + ny * across]);
    }
    p.polyline(pts, ly.col, ly.a);
  }
}

export function create(o) {
  const C = fit(o.palette ?? PAL.blood, 8);
  const V = fit(o.voidPal ?? PAL.shadow, 8);
  const R = new Rng(o.seed ?? 53);
  const RAD = clamp(o.radius ?? 44, 24, 46);
  const ps = new Particles({ rng: R, sparks: [WHITE, C[6], C[5], V[5]] });
  const bits = new Bits();
  const lights = new Lights();

  lights.add(0, -4, RAD + 8, C[5], 0.88, 0.36);
  lights.add(0, 4, 26, V[5], 0.65, 0.46);

  // 7 Faceted Gothic Blood-Ruby Fangs arranged in an iconic crown/wing fan (ZERO circles!)
  const fangs = [
    { x: 0, y: 20, h: 46, w: 8.8, lean: 0, delay: 0.0, pal: C },
    { x: -12, y: 22, h: 36, w: 7.0, lean: -11, delay: 0.025, pal: C },
    { x: 12, y: 22, h: 36, w: 7.0, lean: 11, delay: 0.025, pal: C },
    { x: -24, y: 24, h: 27, w: 5.8, lean: -17, delay: 0.055, pal: V },
    { x: 24, y: 24, h: 27, w: 5.8, lean: 17, delay: 0.055, pal: V },
    { x: -34, y: 26, h: 17, w: 4.6, lean: -15, delay: 0.08, pal: C },
    { x: 34, y: 26, h: 17, w: 4.6, lean: 15, delay: 0.08, pal: C },
  ];

  // Jagged obsidian-blood ground crack underneath the fang crown
  const groundCrackL = bolt(new Rng(R.int(1, 9999)), 0, 22, -46, 26, { jag: 0.16, depth: 3 });
  const groundCrackR = bolt(new Rng(R.int(1, 9999)), 0, 22, 46, 26, { jag: 0.16, depth: 3 });

  // Rising cursed void smoke wisps + ruby embers + upward sparks
  for (let i = 0; i < 18; i++) {
    const a = -Math.PI / 2 + R.range(-1.15, 1.15);
    const sp = R.range(42, 95);
    const delay = R.range(0, 0.06);
    ps.spawn(
      i % 3 === 0 ? P.EMBER : P.SPARK,
      R.range(-18, 18),
      R.range(4, 22),
      Math.cos(a) * sp,
      Math.sin(a) * sp,
      R.range(0.24, 0.48),
      i % 4 === 0 ? V[5] : C[6],
      1.1,
      delay
    );
  }
  for (let i = 0; i < 5; i++) {
    ps.spawn(
      P.SMOKE,
      R.range(-22, 22),
      R.range(14, 24),
      R.range(-16, 16),
      -R.range(18, 36),
      R.range(0.32, 0.52),
      V[2],
      R.range(4.2, 6.8),
      R.range(0.02, 0.09)
    );
  }
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + R.range(-1.1, 1.1);
    const sp = R.range(48, 102);
    bits.add({
      kind: B.SHARD,
      x: R.range(-12, 12),
      y: R.range(0, 18),
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      a: ang,
      va: R.range(-13, 13),
      s: R.range(3.2, 5.8),
      c: i % 3 === 0 ? V[5] : C[6],
      g: 0.35,
      drag: 2.2,
      life: R.range(0.26, 0.54),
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
      const fade = 1 - smooth(0.38, D - 0.04, t);
      if (fade <= 0.02) {
        bits.draw(p);
        ps.draw(p);
        lights.draw(p);
        return;
      }

      // Soft dark void smoke layer behind the fangs
      ps.draw(p, "back");

      // Jagged ground fissure under the fang crown
      const crackU = ease.outCubic(clamp(t / 0.14));
      const crackFade = 1 - smooth(0.34, D - 0.06, t);
      if (crackFade > 0.02) {
        const subL = groundCrackL.slice(0, Math.max(2, Math.ceil(groundCrackL.length * crackU)));
        const subR = groundCrackR.slice(0, Math.max(2, Math.ceil(groundCrackR.length * crackU)));
        p.glowLine(-42 * crackU, 24, 42 * crackU, 24, 5, C[5], 0.32 * crackFade);
        p.polyline(subL, t < 0.08 ? WHITE : C[6], crackFade);
        p.polyline(subR, t < 0.08 ? WHITE : C[6], crackFade);
      }

      // 7 Gothic Blood-Ruby Crystal Fangs thrusting skyward & fanning outward
      for (const f of fangs) {
        const ft = t - f.delay;
        if (ft <= 0 || ft >= D - 0.05) continue;
        const grow = ease.outBack(clamp(ft / 0.1));
        const melt = 1 - smooth(0.32, D - f.delay - 0.05, ft);
        if (melt <= 0.04) continue;
        const fh = f.h * grow * (0.45 + 0.55 * melt);
        const fw = f.w * (0.4 + 0.6 * melt);
        p.glowLine(f.x, f.y, f.x + f.lean * grow, f.y - fh, 4.5, C[5], 0.22 * melt);
        crystal(p, f.x, f.y, fh, fw, f.lean * grow, f.pal, {
          a: melt,
          white: ft < 0.055,
          glint: clamp(ft / 0.28),
        });
      }

      // Twin Diagonal Crimson-Void Cross-Slash Tears (X-shaped razor arcs — ultra-fast & zero rings!)
      if (t < 0.44) {
        const su = clamp(t / 0.15);
        const sf = 1 - smooth(0.18, 0.44, t);
        const sLen = 14 + (RAD - 3) * ease.outQuart(su);
        const sW = 4.6 * sf * (1 - 0.2 * su);
        const hot = t < 0.075;
        drawFastSlash(p, -0.66, sLen, sW, -5, WHITE, C[6], C[4], C[5], sf, hot);
        drawFastSlash(p, 0.66, sLen, sW, 5, WHITE, V[5], V[3], V[5], sf, hot);
      }

      // 2-frame hero impact flash at the X-intersection
      if (t < 0.085) {
        const hf = 1 - t / 0.085;
        sparkle(p, 0, 2, 14 * hf, WHITE, C[6], 0.85);
        flare(p, 0, 2, 15 * hf, 0.85, C);
      }

      bits.draw(p);
      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}
