import { Particles, Bits, Lights, P, B, Rng, fit, bolt, flare, sparkle, clamp, smooth, ease, rand, WHITE } from "../../core/index.js";

export const meta = {
  name: "Prism beam",
  desc: "A multi-chromatic prism laser beam with diamond refraction muzzle shutters, helical rainbow filaments, crackling arcs, and crystalline impact shards.",
  tags: ["prism", "laser", "beam", "rainbow", "directional", "one-shot"],
  size: [228, 96],
  origin: [24, 48],
  duration: 0.75,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#ff3b6b", "#ffaa33", "#44ee88", "#33ddff", "#aa66ff", "#d8f8ff", "#ffffff"],
    length: 164,
    seed: 4,
  },
};

const CHARGE = 0.07, HOLD = 0.46, END = 0.72, D = meta.duration;
const RIM = 0x160a24;

function drawDiamondShutter(p, cx, cy, r, edgeCol, fillCol, alpha) {
  if (r < 1 || alpha <= 0.02) return;
  p.tri(cx, cy - r, cx + r, cy, cx - r, cy, fillCol, alpha);
  p.tri(cx, cy + r, cx + r, cy, cx - r, cy, edgeCol, alpha);
  p.line(cx, cy - r, cx + r, cy, WHITE, alpha);
  p.line(cx, cy - r, cx - r, cy, WHITE, alpha * 0.9);
  p.line(cx - r, cy, cx, cy + r, RIM, alpha * 0.85);
  p.line(cx + r, cy, cx, cy + r, RIM, alpha * 0.85);
}

export function create(o) {
  const C = fit(o.palette, 7), R = new Rng(o.seed), L = Math.min(180, o.length);
  const ps = new Particles({ rng: R, sparks: [WHITE, C[3], C[1], C[0]] });
  const bits = new Bits({ ground: () => 34 });
  const lights = new Lights();
  let t = 0, fired = false;

  return {
    update(dt) {
      t += dt;
      if (!fired && t >= CHARGE) {
        fired = true;
        lights.add(0, 0, 34, WHITE, 0.9, 0.16);
        lights.add(L * 0.5, 0, 44, C[3], 0.62, 0.36);
        lights.add(L, 0, 30, C[4], 0.78, 0.28);
        for (let i = 0; i < 16; i++) {
          const px = R.range(10, L - 4), py = R.range(-4, 4);
          const a = R.range(-1.1, 1.1), sp = R.range(55, 135);
          ps.spawn(P.SPARK, px, py, Math.cos(a) * sp, Math.sin(a) * sp, R.range(0.14, 0.28), i % 3 === 0 ? WHITE : C[i % 5], 1);
        }
        for (let i = 0; i < 10; i++) {
          const a = R.range(Math.PI * 0.62, Math.PI * 1.38), sp = R.range(38, 110);
          bits.add({
            kind: B.SHARD,
            x: L - 2,
            y: R.range(-3, 3),
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp * 0.75,
            g: 0.18,
            drag: 2.3,
            bounce: 0,
            life: R.range(0.20, 0.38),
            a: R.range(0, Math.PI * 2),
            va: R.range(-18, 18),
            s: R.range(2.0, 3.4),
            c: i % 3 === 0 ? WHITE : C[i % 5],
          });
        }
      }
      if (t > CHARGE && t < HOLD && R.chance(0.45)) {
        const px = R.range(8, L - 4);
        ps.spawn(P.STAR, px, R.range(-6, 6), R.range(14, 48), R.range(-16, 16), R.range(0.14, 0.24), C[R.int(0, 5)], R.range(0.9, 1.5));
      }
      ps.update(dt);
      bits.update(dt);
      lights.update(dt);
    },
    draw(p) {
      if (t >= D) return;
      if (t < CHARGE) {
        const k = t / CHARGE;
        const d = 13 * (1 - ease.outCubic(k)) + 3;
        // 4 converging diamond refraction shutters around muzzle
        for (let i = 0; i < 4; i++) {
          const sx = i < 2 ? -1 : 1;
          const sy = (i & 1) === 0 ? -1 : 1;
          const x0 = sx * (d + 5), y0 = sy * (d + 5);
          const x1 = sx * d, y1 = sy * d;
          p.line(x0, y0 + sy, x1, y1 + sy, RIM, 0.85);
          p.line(x0, y0, x1, y1, C[i % 5], 0.95);
          p.px(x1, y1, WHITE);
        }
        drawDiamondShutter(p, 0, 0, 2 + 3.5 * k, C[4], C[3], 0.9);
        sparkle(p, 0, 0, 4 + 7 * k, WHITE, C[3], 0.75);
      } else if (t < END) {
        const u = clamp((t - CHARGE) / (HOLD - CHARGE));
        const cool = smooth(HOLD, END, t);
        const heroFrame = t < CHARGE + 0.045;
        const w = (heroFrame ? 7.2 : 4.8) * (1 - 0.88 * cool);
        const fr = Math.floor(t * 30);
        const reach = L * ease.outExpo(clamp((t - CHARGE) / 0.055));
        const fade = 1 - smooth(END - 0.12, END, t);

        // 1. Multi-step shaded prismatic beam with 1px dark contrast border & white-hot core
        const phaseShift = t * 24;
        for (let x = 0; x <= reach; x += 1) {
          const jitter = Math.sin(x * 0.30 - t * 48) * 0.65 * (1 - cool * 0.6) + (rand(x, fr, o.seed) - 0.5) * 0.4;
          const bw = Math.max(0.5, w * (1 + 0.18 * Math.sin(x * 0.24 - t * 32)));
          const bandIdx = (Math.floor(x * 0.11 - phaseShift) % 5 + 5) % 5;
          const topC = C[bandIdx];
          const botC = C[(bandIdx + 2) % 5];
          const cy = jitter;
          if (bw >= 1.3) {
            // 1px dark outer rim for razor readability
            p.dot(x, cy - bw - 1, RIM, fade * 0.72);
            p.dot(x, cy + bw + 1, RIM, fade * 0.72);
            // Rainbow chromatic bevels
            p.dot(x, cy - bw, heroFrame ? WHITE : topC, fade * 0.95);
            p.dot(x, cy + bw, heroFrame ? C[5] : botC, fade * 0.95);
            const inner = bw - 1;
            const hotBand = bw * 0.44;
            for (let y = -inner; y <= inner; y += 1) {
              const ay = Math.abs(y);
              const col = heroFrame || ay <= hotBand ? WHITE : C[5];
              p.dot(x, cy + y, col, fade);
            }
          } else {
            p.dot(x, cy - 1, RIM, fade * 0.45);
            p.dot(x, cy, cool < 0.7 ? WHITE : topC, fade);
            p.dot(x, cy + 1, botC, fade * 0.6);
          }
        }

        // 2. Dual counter-phase helical rainbow refraction filaments weaving along the beam
        if (cool < 0.82 && reach > 16) {
          const hFade = fade * (1 - cool * 0.9);
          const amp = w + 2.8;
          for (let h = 0; h < 2; h++) {
            const ph = h * Math.PI;
            let px = 4;
            let py = Math.sin(4 * 0.16 - t * 34 + ph) * amp;
            for (let x = 8; x <= reach - 4; x += 4) {
              const ny = Math.sin(x * 0.16 - t * 34 + ph) * amp;
              const col = C[(Math.floor(x * 0.08 + h * 2 - t * 18) % 5 + 5) % 5];
              p.line(px, py, x, ny, col, hFade * 0.85);
              if (Math.abs(ny) > amp * 0.85) p.dot(x, ny, WHITE, hFade);
              px = x;
              py = ny;
            }
          }
        }

        p.glowLine(0, 0, reach, 0, 9.5 * (1 - cool * 0.6), C[3], 0.42 * fade);

        // 3. Muzzle diamond prism shutters + crackling refraction bolt + faceted diamond impact burst
        if (t < HOLD + 0.08) {
          const mFade = 1 - smooth(HOLD - 0.04, HOLD + 0.08, t);
          const openD = 7.5 + 3.5 * Math.sin(t * 26);
          // Upper & lower shutter wedges framing the muzzle
          p.line(-4, -openD, 5, -openD + 3, C[5], mFade);
          p.line(-4, -openD - 1, 5, -openD + 2, RIM, mFade * 0.8);
          p.line(-4, openD, 5, openD - 3, C[4], mFade);
          p.line(-4, openD + 1, 5, openD - 2, RIM, mFade * 0.8);
          drawDiamondShutter(p, 1, 0, (4.8 - 1.2 * u) * mFade, C[4], C[5], mFade);

          if (t < HOLD) {
            const r = new Rng(o.seed + fr * 17);
            const path = bolt(r, 4, 0, reach, 0, { jag: 0.075, depth: 3 });
            p.polyline(path, (u2) => (u2 < 0.45 ? WHITE : C[Math.floor(u2 * 5) % 5]), 0.92);
            flare(p, 0, 0, 11 * (1 - 0.3 * u), 0.72, C);
            // Faceted diamond impact prism & twin refraction chevrons at beam tip
            const ir = (5.5 + 2.2 * Math.sin(t * 40)) * (1 - 0.35 * u);
            drawDiamondShutter(p, reach, 0, ir, C[0], C[3], mFade);
            p.line(reach - 2, -ir - 3, reach - 8, -ir - 7, C[1], mFade * 0.9);
            p.line(reach - 2, ir + 3, reach - 8, ir + 7, C[4], mFade * 0.9);
            sparkle(p, reach, 0, 8 * (1 - 0.35 * u), WHITE, C[3], 0.78);
          }
        }
      }
      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
