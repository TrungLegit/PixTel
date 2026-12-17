import { fit, cycle, sparkle, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Overdrive aura",
  desc: "Seamless looping 6-point rotating prismatic chevron-diamond flames and rising faceted pixel crystal sparks for Chroma Overdrive.",
  tags: ["overdrive", "aura", "rainbow", "buff", "loop"],
  size: [64, 64],
  origin: [32, 38],
  duration: 1.2,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#ff3366", "#ffaa22", "#ffee33", "#44ee88", "#33ddff", "#bb55ff", "#ffffff"],
    radius: 13,
    seed: 5,
  },
};

const D = meta.duration;
const RIM = 0x160a22;

function normPhase(t) {
  const raw = ((t / D) % 1 + 1) % 1;
  return raw > 0.999999 ? 0 : raw;
}

/** Crisp 3-step faceted pixel chevron-flame tongue (dark base rim, spectral body, white-hot tip). */
function drawFlameChevron(p, cx, cy, h, col, colHi, alpha) {
  const ih = Math.max(2, Math.round(h));
  // 1px dark contrast base
  p.dot(cx - 1, cy + 1, RIM, alpha * 0.75);
  p.dot(cx, cy + 1, RIM, alpha * 0.75);
  p.dot(cx + 1, cy + 1, RIM, alpha * 0.75);
  // Wide beveled base
  p.dot(cx - 2, cy, RIM, alpha * 0.65);
  p.dot(cx + 2, cy, RIM, alpha * 0.65);
  p.dot(cx - 1, cy, col, alpha);
  p.dot(cx, cy, WHITE, alpha);
  p.dot(cx + 1, cy, colHi, alpha);
  // Tapering chevron crest rising upward
  for (let dy = 1; dy <= ih; dy++) {
    const u = dy / ih;
    const py = cy - dy;
    if (u < 0.55) {
      p.dot(cx - 1, py, col, alpha * 0.92);
      p.dot(cx, py, u < 0.35 ? WHITE : colHi, alpha);
      p.dot(cx + 1, py, colHi, alpha * 0.85);
    } else {
      p.dot(cx, py, u > 0.8 ? WHITE : colHi, alpha * 0.95);
    }
  }
}

function drawCrownHalf(p, C, R, ph, isBack) {
  const rot = ph * TAU;
  const ry = R * 0.56;
  const hueShift = Math.floor(ph * 6) % 6;

  // 1. Connecting 6-sided faceted prismatic base segments (zero circles/rings!)
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * TAU + rot;
    const a1 = ((i + 1) / 6) * TAU + rot;
    const midSin = Math.sin((a0 + a1) * 0.5);
    if (isBack ? midSin >= 0 : midSin < 0) continue;
    const x0 = Math.cos(a0) * R, y0 = Math.sin(a0) * ry;
    const x1 = Math.cos(a1) * R, y1 = Math.sin(a1) * ry;
    const col = C[(i + hueShift) % 6];
    p.line(x0, y0 + 1, x1, y1 + 1, RIM, 0.65);
    p.line(x0, y0, x1, y1, col, 0.85);
  }

  // 2. Six rotating prismatic chevron/diamond flames orbiting at the 6 vertices
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rot;
    const sa = Math.sin(a);
    if (isBack ? sa >= 0 : sa < 0) continue;
    const x = Math.cos(a) * R;
    const y = sa * ry;
    const pulse = 0.5 + 0.5 * Math.sin(ph * TAU * 2 + (i * TAU) / 3);
    const col = C[(i + hueShift) % 6];
    const colHi = C[(i + hueShift + 1) % 6];
    const alpha = isBack ? 0.82 : 0.96;
    drawFlameChevron(p, Math.round(x), Math.round(y), 3 + 3.2 * pulse, col, colHi, alpha);
    p.glow(x, y - 2, 5.5 + 2 * pulse, col, (isBack ? 0.16 : 0.24) + 0.08 * pulse);
  }
}

export function drawBack(p, t, o) {
  const C = fit(o.palette, 7), R = o.radius, ph = normPhase(t);
  drawCrownHalf(p, C, R, ph, true);
}

export function draw(p, t, o) {
  const C = fit(o.palette, 7), R = o.radius, ph = normPhase(t);
  drawCrownHalf(p, C, R, ph, false);

  // Rising faceted pixel crystal sparks (seamless via cycle())
  cycle(t, D, 16, o.seed, (r) => r.range(0.36, 0.66), (age, life, r, idx) => {
    const u = age / life;
    const a = r.range(0, TAU) + u * 2.1;
    const rx = R * (0.72 + 0.36 * Math.sin(u * Math.PI));
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * rx * 0.54 - u * 22;
    const col = C[idx % 6];
    const alpha = (1 - u) * Math.min(1, u * 6);
    // Faceted 3px diamond crystal mote
    if (idx % 3 === 0 && u > 0.12 && u < 0.78) {
      p.dot(x, y - 1, col, alpha);
      p.dot(x, y + 1, RIM, alpha * 0.8);
      p.dot(x - 1, y, col, alpha);
      p.dot(x + 1, y, col, alpha);
      p.dot(x, y, WHITE, alpha);
      if (idx % 6 === 0) sparkle(p, x, y, 2.2, WHITE, col, 0.32 * alpha);
    } else {
      p.dot(x, y + 1, RIM, alpha * 0.55);
      p.dot(x, y, u < 0.22 ? WHITE : col, alpha);
    }
  });

  const glowCol = C[Math.floor(ph * 6) % 6];
  p.glow(0, -6, R * 1.45, glowCol, 0.24);
}
