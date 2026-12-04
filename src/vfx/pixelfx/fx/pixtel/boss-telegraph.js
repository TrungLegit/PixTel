import { fit, hex, sparkle, clamp, smooth, TAU, WHITE } from "../../core/index.js";

const DEFAULT_PALETTE = [
  "#24040a",
  "#660c1c",
  "#b8182e",
  "#ff3044",
  "#ff7766",
  "#ffd0b8",
  "#ffffff",
];

const SAFE_PALETTE = [
  "#08201a",
  "#0f3f2c",
  "#17663e",
  "#24924e",
  "#44ee88",
  "#7ee88a",
  "#ffffff",
];

const SHIELD_SPRITE = [
  ".#####.",
  "##o#o##",
  "#oo#oo#",
  "#ooooo#",
  ".#ooo#.",
  ".##o##.",
  "..###..",
  "...#...",
];

const SHIELD_PAL = {
  "#": "#103a26",
  o: "#44ee88",
};

export const meta = {
  name: "Boss telegraph",
  desc: "Multi-shape 4-tier boss & safe-zone telegraph with lock-on solid border, snap flash, reduced-flash mode, and shield emblem.",
  tags: ["boss", "telegraph", "warning", "ground", "one-shot"],
  size: [160, 160],
  origin: [80, 80],
  duration: 1.0,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    palette: DEFAULT_PALETTE,
    shape: "circle",
    radius: 38,
    angle: 0,
    halfCone: 0.55,
    length: 0,
    halfWidth: 0,
    duration: 0,
    reducedFlash: false,
    seed: 1,
  },
};

function resolveLocalAngle(p, o) {
  if (typeof o.localAngle === "number") return o.localAngle;
  // Avoid double-rotation when Painter.place already rotated by opts.angle
  if (Math.abs(p.sn) < 1e-6 && p.cs > 0.999999) {
    return typeof o.angle === "number" ? o.angle : 0;
  }
  return 0;
}

function drawCircleTelegraph(p, C, t, R, u, lockOn, snapFlash, reducedSnap, fade, reducedFlash) {
  const SY = 0.85;
  const n = Math.max(24, Math.min(96, Math.round(R * 1.6)));
  const outerCol = snapFlash ? WHITE : lockOn ? C[4] : C[3];
  const spin = lockOn ? 0 : t * 1.6;

  for (let i = 0; i < n; i++) {
    if (!lockOn && i % 3 === 2) continue;
    const a = (i / n) * TAU + spin;
    const ox = Math.cos(a) * R;
    const oy = Math.sin(a) * R * SY;
    p.dot(ox, oy, outerCol, fade);
    if (lockOn || reducedSnap) {
      p.dot(Math.cos(a) * Math.max(1, R - 1), Math.sin(a) * Math.max(1, R - 1) * SY, C[3], fade * 0.85);
    }
  }

  // Light inner dithered progress fill
  const ri = Math.max(2, R * u);
  const fillCol = snapFlash ? WHITE : C[2];
  p.ellipse(0, 0, ri, ri * SY, fillCol, (0.18 + 0.16 * u) * fade);

  // Expanding progress ring
  const ringCol = snapFlash ? WHITE : C[4];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    p.dot(Math.cos(a) * ri, Math.sin(a) * ri * SY, ringCol, fade * 0.92);
  }

  // Crisp center crosshair
  if (u > 0.08) {
    const ch = 4 + 4 * u;
    p.line(-ch, 0, ch, 0, snapFlash ? WHITE : C[3], fade * 0.7);
    p.line(0, -ch * SY, 0, ch * SY, snapFlash ? WHITE : C[3], fade * 0.7);
  }

  if (snapFlash) {
    sparkle(p, 0, 0, 7, WHITE, C[3], 0.55 * fade);
  }
  const glowK = reducedFlash ? Math.min(0.28, (0.1 + 0.15 * u) * fade) : (0.14 + 0.25 * u) * fade;
  p.glow(0, 0, R * 0.9, C[3], glowK);
}

function drawConeTelegraph(p, C, R, u, localAng, halfCone, lockOn, snapFlash, reducedSnap, fade, reducedFlash) {
  const hc = clamp(halfCone, 0.12, Math.PI * 0.95);
  const a0 = localAng - hc;
  const a1 = localAng + hc;
  const borderCol = snapFlash ? WHITE : lockOn ? C[4] : C[3];

  // Side edges
  p.line(0, 0, Math.cos(a0) * R, Math.sin(a0) * R, borderCol, fade);
  p.line(0, 0, Math.cos(a1) * R, Math.sin(a1) * R, borderCol, fade);

  // Outer arc (dashed before lock-on, solid when locked)
  const arcSteps = Math.max(16, Math.min(72, Math.round(R * hc * 2.2)));
  for (let i = 0; i <= arcSteps; i++) {
    if (!lockOn && i % 3 === 2) continue;
    const a = a0 + (i / arcSteps) * (a1 - a0);
    p.dot(Math.cos(a) * R, Math.sin(a) * R, borderCol, fade);
    if (lockOn || reducedSnap) {
      p.dot(Math.cos(a) * Math.max(1, R - 1), Math.sin(a) * Math.max(1, R - 1), C[3], fade * 0.85);
    }
  }

  // Progress wedge fill from apex outward to R * u
  const fillR = Math.max(2, R * u);
  p.arc(0, 0, fillR, fillR, a0, a1, snapFlash ? WHITE : C[2], (0.24 + 0.2 * u) * fade);
  p.arc(0, 0, fillR, 1.5, a0, a1, snapFlash ? WHITE : C[4], 0.92 * fade);

  if (snapFlash) {
    sparkle(p, Math.cos(localAng) * R * 0.45, Math.sin(localAng) * R * 0.45, 5, WHITE, C[3], 0.5 * fade);
  }
  const midX = Math.cos(localAng) * R * 0.5;
  const midY = Math.sin(localAng) * R * 0.5;
  const glowK = reducedFlash ? Math.min(0.28, (0.1 + 0.14 * u) * fade) : (0.14 + 0.22 * u) * fade;
  p.glow(midX, midY, R * 0.65, C[3], glowK);
}

function drawBeamBand(p, C, cx, cy, dx, dy, px, py, startDist, endDist, hw, fillDist, lockOn, snapFlash, reducedSnap, fade) {
  const borderCol = snapFlash ? WHITE : lockOn ? C[4] : C[3];
  const len = endDist - startDist;
  const steps = Math.max(10, Math.round(len / 2));

  // Parallel guide rails
  for (let i = 0; i <= steps; i++) {
    if (!lockOn && i % 3 === 2) continue;
    const d = startDist + (i / steps) * len;
    const bx = cx + dx * d;
    const by = cy + dy * d;
    p.dot(bx + px * hw, by + py * hw, borderCol, fade);
    p.dot(bx - px * hw, by - py * hw, borderCol, fade);
    if (lockOn || reducedSnap) {
      const hwIn = Math.max(1, hw - 1);
      p.dot(bx + px * hwIn, by + py * hwIn, C[3], fade * 0.8);
      p.dot(bx - px * hwIn, by - py * hwIn, C[3], fade * 0.8);
    }
  }

  // End cap
  p.line(
    cx + dx * endDist + px * hw,
    cy + dy * endDist + py * hw,
    cx + dx * endDist - px * hw,
    cy + dy * endDist - py * hw,
    borderCol,
    fade
  );

  // Center aim guide line
  p.line(
    cx + dx * startDist,
    cy + dy * startDist,
    cx + dx * endDist,
    cy + dy * endDist,
    snapFlash ? WHITE : C[4],
    (0.35 + 0.45 * clamp((fillDist - startDist) / (len || 1))) * fade
  );

  // Inner sweep fill
  if (fillDist > startDist) {
    const fillEnd = Math.min(endDist, fillDist);
    p.beam(
      cx + dx * startDist,
      cy + dy * startDist,
      cx + dx * fillEnd,
      cy + dy * fillEnd,
      Math.max(2, (hw - 1) * 2),
      snapFlash ? WHITE : C[2],
      0.34 * fade
    );
    p.line(
      cx + dx * fillEnd + px * hw,
      cy + dy * fillEnd + py * hw,
      cx + dx * fillEnd - px * hw,
      cy + dy * fillEnd - py * hw,
      snapFlash ? WHITE : C[5],
      0.95 * fade
    );
  }
}

function drawLineTelegraph(p, C, R, o, u, localAng, lockOn, snapFlash, reducedSnap, fade, reducedFlash) {
  const len = o.length > 0 ? o.length : Math.max(48, Math.round(R * 2.2));
  const hw = o.halfWidth > 0 ? o.halfWidth : Math.max(5, Math.round(R * 0.26));
  const dx = Math.cos(localAng);
  const dy = Math.sin(localAng);
  const px = -dy;
  const py = dx;
  const fillDist = Math.max(2, len * u);

  drawBeamBand(p, C, 0, 0, dx, dy, px, py, 0, len, hw, fillDist, lockOn, snapFlash, reducedSnap, fade);

  if (snapFlash) {
    sparkle(p, dx * len * 0.5, dy * len * 0.5, 5, WHITE, C[3], 0.5 * fade);
  }
  const glowK = reducedFlash ? Math.min(0.28, (0.1 + 0.14 * u) * fade) : (0.14 + 0.22 * u) * fade;
  p.glowLine(0, 0, dx * fillDist, dy * fillDist, hw + 4, C[3], glowK);
}

function drawCrossTelegraph(p, C, R, o, u, localAng, lockOn, snapFlash, reducedSnap, fade, reducedFlash) {
  const armLen = o.length > 0 ? o.length : Math.max(48, Math.round(R * 2.1));
  const hw = o.halfWidth > 0 ? o.halfWidth : Math.max(5, Math.round(R * 0.26));
  const fillArm = Math.max(2, armLen * u);

  for (let axis = 0; axis < 2; axis++) {
    const a = localAng + axis * (Math.PI * 0.5);
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const px = -dy;
    const py = dx;
    drawBeamBand(p, C, 0, 0, dx, dy, px, py, -armLen, armLen, hw, fillArm, lockOn, snapFlash, reducedSnap, fade);
    // Symmetric reverse fill from center toward -armLen
    p.beam(0, 0, -dx * fillArm, -dy * fillArm, Math.max(2, (hw - 1) * 2), snapFlash ? WHITE : C[2], 0.34 * fade);
    p.line(
      -dx * fillArm + px * hw,
      -dy * fillArm + py * hw,
      -dx * fillArm - px * hw,
      -dy * fillArm - py * hw,
      snapFlash ? WHITE : C[5],
      0.95 * fade
    );
  }

  p.ring(0, 0, Math.min(hw + 2, 10), 1.5, snapFlash ? WHITE : C[5], 0.9 * fade);
  if (snapFlash) {
    sparkle(p, 0, 0, 7, WHITE, C[4], 0.6 * fade);
  }
  const glowK = reducedFlash ? Math.min(0.28, (0.1 + 0.14 * u) * fade) : (0.15 + 0.22 * u) * fade;
  p.glow(0, 0, hw + 8, C[4], glowK);
}

function drawSafeZoneTelegraph(p, C, R, u, fade, reducedFlash) {
  const SY = 0.88;
  const n = Math.max(28, Math.min(96, Math.round(R * 1.7)));

  // Double-pixel green safety border (colorblind-safe distinct solid double ring)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    p.dot(ca * R, sa * R * SY, C[4], fade);
    p.dot(ca * Math.max(2, R - 2), sa * Math.max(2, R - 2) * SY, C[5], fade * 0.9);
  }

  // Gentle inward/outward safe progress ring
  const ri = Math.max(4, R * (0.2 + 0.8 * u));
  p.ellipse(0, 0, ri, ri * SY, C[3], 0.16 * fade);
  p.ring(0, 0, ri * 0.9, 1.2, C[5], 0.55 * fade);

  // Center green Shield emblem for non-color-reliant identification
  p.sprite(SHIELD_SPRITE, SHIELD_PAL, -3, -4, { a: fade });

  const glowK = reducedFlash ? Math.min(0.25, 0.18 * fade) : 0.28 * fade;
  p.glow(0, 0, R * 0.8, C[4], glowK);
}

function renderTelegraph(p, t, o, paletteCache) {
  const dur = o.duration > 0 ? o.duration : meta.duration;
  if (t >= dur) return;

  const progress = clamp(t / dur);
  const u = clamp(t / (dur * 0.85));
  const fade = progress < 0.86 ? 1 : 1 - smooth(0.86, 0.99, progress);
  if (fade <= 0) return;

  const shape = o.shape ?? "circle";
  const R = Math.max(6, o.radius ?? 38);
  const reducedFlash = Boolean(o.reducedFlash);
  const lockOn = progress >= 0.65;
  const snapFlash = !reducedFlash && progress >= 0.82 && progress < 0.94;
  const reducedSnap = reducedFlash && progress >= 0.82 && progress < 0.96;

  let C = paletteCache;
  if (!C) {
    const isDefaultRed = Array.isArray(o.palette) && o.palette[3] === DEFAULT_PALETTE[3];
    const pal = shape === "safe_zone" && (!o.palette || isDefaultRed) ? SAFE_PALETTE : o.palette;
    C = fit(pal, 7);
  }

  const localAng = resolveLocalAngle(p, o);

  switch (shape) {
    case "cone":
      drawConeTelegraph(p, C, R, u, localAng, o.halfCone ?? 0.55, lockOn, snapFlash, reducedSnap, fade, reducedFlash);
      break;
    case "line":
      drawLineTelegraph(p, C, R, o, u, localAng, lockOn, snapFlash, reducedSnap, fade, reducedFlash);
      break;
    case "cross":
      drawCrossTelegraph(p, C, R, o, u, localAng, lockOn, snapFlash, reducedSnap, fade, reducedFlash);
      break;
    case "safe_zone":
      drawSafeZoneTelegraph(p, C, R, u, fade, reducedFlash);
      break;
    case "circle":
    default:
      drawCircleTelegraph(p, C, t, R, u, lockOn, snapFlash, reducedSnap, fade, reducedFlash);
      break;
  }
}

export function create(o) {
  const shape = o.shape ?? "circle";
  const isDefaultRed = Array.isArray(o.palette) && o.palette[3] === DEFAULT_PALETTE[3];
  const pal = shape === "safe_zone" && (!o.palette || isDefaultRed) ? SAFE_PALETTE : o.palette;
  const C = fit(pal, 7);
  return {
    drawBack(p, t, opts) {
      renderTelegraph(p, t, opts ?? o, C);
    },
    draw() {
      // Telegraphs strictly render on the ground ("back") layer below entities
    },
  };
}

export function drawBack(p, t, o) {
  renderTelegraph(p, t, o, null);
}

export function draw(p, t, o) {
  renderTelegraph(p, t, o, null);
}
