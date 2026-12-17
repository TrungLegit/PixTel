import { Particles, Bits, Lights, P, B, Rng, fit, flare, sparkle, clamp, ease, smooth, WHITE, PAL } from "../../core/index.js";

export const meta = {
  name: "Ranger shot",
  desc: "Vibrating golden bowstring twang, double-edged hawk-wing wind crescent, arrowhead specular streak, wind-feather volley ticks, and diamond target-lock glint.",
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
const RIM = 0x0a1c14;

/** Fast stepped double-edged hawk-wing wind crescent (no full-bbox scan). */
function drawWindCrescent(p, cx, rad, thick, span, cHi, cMid, cShade, alpha, hot) {
  if (alpha <= 0.02) return;
  const steps = Math.max(32, Math.ceil(rad * span * 2.4));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = -span + u * span * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const bulge = (1 - Math.abs(u - 0.5) * 2) * 3.5;
    const rOut = rad + bulge;
    const w = Math.max(1, thick * Math.sin(u * Math.PI));
    // Crisp dark trailing shadow pixel
    p.dot(cx + ca * (rOut - w - 1), sa * (rOut - w - 1), RIM, alpha * 0.65);
    for (let d = 0; d <= w; d += 0.75) {
      const rr = rOut - d;
      const col = hot || d < 0.8 ? WHITE : d < w * 0.55 ? cHi : d < w * 0.85 ? cMid : cShade;
      p.dot(cx + ca * rr, sa * rr, col, alpha);
    }
  }
}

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
  lights.add(40, 0, 28, A[4], 0.68, 0.26);

  for (let i = 0; i < (HEAVY ? 18 : 13); i++) {
    const a = R.range(-0.46, 0.46);
    const sp = R.range(95, 235);
    ps.spawn(
      i % 3 === 0 ? P.STAR : P.SPARK,
      6,
      R.range(-5, 5),
      Math.cos(a) * sp,
      Math.sin(a) * sp,
      R.range(0.15, 0.34),
      i % 2 === 0 ? WHITE : A[5],
      R.range(0.9, 1.4)
    );
  }
  for (let i = 0; i < 8; i++) {
    const a = R.range(-0.62, 0.62);
    const sp = R.range(52, 138);
    bits.add({
      kind: B.SHARD,
      x: 8,
      y: R.range(-8, 8),
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 8,
      g: 0.12,
      drag: 2.1,
      bounce: 0,
      life: R.range(0.20, 0.36),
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

      // 1. Vibrating Golden Bowstring V-Chord Twang + Nock Anchor Caps
      if (t < 0.24) {
        const bf = 1 - smooth(0.10, 0.24, t);
        const twang = Math.sin(t * 98) * 4.5 * (1 - t / 0.24);
        const nx = 3 + twang;
        p.line(-7, -16, nx - 1, 0, RIM, bf * 0.7);
        p.line(-7, 16, nx - 1, 0, RIM, bf * 0.7);
        p.line(-6, -16, nx, 0, t < 0.05 ? WHITE : A[5], bf);
        p.line(-6, 16, nx, 0, t < 0.05 ? WHITE : A[5], bf);
        p.dot(-6, -16, WHITE, bf);
        p.dot(-6, 16, WHITE, bf);
        p.dot(nx, 0, WHITE, bf);
      }

      // 2. Double-Edged Hawk-Wing Sonic Wind Crescent + Inner Slip-Echo
      if (t < 0.30) {
        const wu = clamp(t / 0.24);
        const cx = -4 + (HEAVY ? 48 : 38) * ease.outQuart(wu);
        const rad = (HEAVY ? 22 : 18) + 5 * wu;
        const wf = 1 - smooth(0.12, 0.30, t);
        const thick = (HEAVY ? 4.0 : 3.0) * (1 - wu * 0.58);
        drawWindCrescent(p, cx, rad, thick, 0.84, C[6], C[4], C[2], wf, t < 0.055);
        if (t > 0.025 && t < 0.24) {
          drawWindCrescent(p, cx - 7, rad * 0.74, Math.max(1.2, thick * 0.55), 0.66, A[5], A[4], C[3], wf * 0.85, false);
        }
        p.glow(cx + rad + 2, 0, 14, C[5], 0.36 * wf);
      }

      // 3. Swirling Wind-Gale Helix around main arrow trajectory
      if (t < 0.30) {
        const hf = 1 - smooth(0.15, 0.30, t);
        const x0 = 6 + 40 * smooth(0.04, 0.28, t);
        const x1 = 18 + 66 * ease.outCubic(clamp(t / 0.22));
        let px = x0, py = Math.sin(x0 * 0.28 - t * 44) * 4.5;
        for (let x = x0 + 4; x <= x1; x += 4) {
          const y = Math.sin(x * 0.28 - t * 44) * 4.5;
          p.line(px, py, x, y, x > x1 - 10 ? WHITE : C[5], hf * 0.85);
          px = x;
          py = y;
        }
      }

      // 4. Radiant Arrowhead Specular Streaks (1 lance, 3 ballista fan, or 5 recurve volley) + Wind-Feather Ticks
      const rf = 1 - smooth(0.20, 0.44, t);
      if (rf > 0.02) {
        const reach = 20 + (HEAVY ? 92 : 82) * ease.outExpo(clamp(t / 0.16));
        const tail = 4 + 60 * smooth(0.06, 0.38, t);
        if (reach > tail + 3) {
          for (let r = 0; r < RAYS; r++) {
            const ang = RAYS === 1 ? 0 : ((r - (RAYS - 1) / 2) / Math.max(1, (RAYS - 1) / 2)) * 0.32;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            const nx = -sa, ny = ca;
            const x0 = ca * tail, y0 = sa * tail;
            const x1 = ca * reach, y1 = sa * reach;
            const rayCol = r % 2 === 0 ? C[5] : A[4];
            const isCenter = r === Math.floor(RAYS / 2);
            p.glowLine(x0, y0, x1, y1, HEAVY ? 4.5 : 3.2, rayCol, 0.30 * rf);
            // Dark underside contrast thread for crispness
            p.line(x0 + nx, y0 + ny, x1 + nx, y1 + ny, RIM, rf * 0.55);
            if (HEAVY && isCenter && t < 0.22) {
              p.beam(x0, y0, x1, y1, 2.2, WHITE, 1);
            } else {
              p.line(x0, y0, x1, y1, (q) => (q > 0.55 ? WHITE : rayCol), rf);
            }
            // Crisp specular arrowhead chevron `>` at tip + wind-feather fletching ticks behind
            if (t < 0.34) {
              const tipFade = rf * (1 - smooth(0.18, 0.34, t));
              const bx = x1 - ca * 4.5, by = y1 - sa * 4.5;
              p.line(x1, y1, bx + nx * 2.4, by + ny * 2.4, WHITE, tipFade);
              p.line(x1, y1, bx - nx * 2.4, by - ny * 2.4, A[5], tipFade);
              // Mid-shaft wind feather tick
              const mx = (x0 + x1) * 0.55, my = (y0 + y1) * 0.55;
              p.line(mx, my, mx - ca * 3 + nx * 2, my - sa * 3 + ny * 2, C[6], tipFade * 0.8);
              p.line(mx, my, mx - ca * 3 - nx * 2, my - sa * 3 - ny * 2, C[6], tipFade * 0.8);
            }
          }
        }
      }

      // 5. Heavy Deadeye / Ballista Faceted Diamond Target-Lock Crosshair Flash
      if (HEAVY && t < 0.24) {
        const df = 1 - smooth(0.09, 0.24, t);
        const dr = 7 + 4.5 * ease.outBack(clamp(t / 0.09));
        const cx = 24;
        const pts = [[cx + dr, 0], [cx, -dr], [cx - dr, 0], [cx, dr]];
        for (let i = 0; i < 4; i++) {
          const p0 = pts[i], p1 = pts[(i + 1) % 4];
          p.line(p0[0], p0[1] + 1, p1[0], p1[1] + 1, RIM, df * 0.75);
          p.line(p0[0], p0[1], p1[0], p1[1], t < 0.06 ? WHITE : A[5], df);
        }
        // Corner reticle pips
        p.line(cx + dr + 2, 0, cx + dr + 5, 0, WHITE, df);
        p.line(cx - dr - 2, 0, cx - dr - 5, 0, WHITE, df);
        p.line(cx, -dr - 2, cx, -dr - 5, A[5], df);
        p.line(cx, dr + 2, cx, dr + 5, A[5], df);
      }

      if (t < 0.11) {
        const fk = 1 - t / 0.11;
        flare(p, 10, 0, (HEAVY ? 16 : 12) * fk, 0.85, C);
        sparkle(p, 10, 0, 8 * fk, WHITE, A[4], 0.75);
      }

      bits.draw(p);
      ps.draw(p);
      lights.draw(p);
    },
  };
}
