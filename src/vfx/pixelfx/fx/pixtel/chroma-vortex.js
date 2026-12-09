import { fit, cycle, sparkle, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Chroma vortex",
  desc: "A rotating faceted prism octahedron rift framed by 4 counter-rotating diamond corner chevrons and sweeping geometric chroma ribbons.",
  tags: ["chroma", "vortex", "prism", "arcane", "aoe", "non-circular", "loop"],
  size: [112, 112],
  origin: [56, 56],
  duration: 1.6,
  loop: true,
  fps: 30,
  bg: "dark",
  options: {
    palette: ["#ff3366", "#ffaa33", "#44ee88", "#33ddff", "#aa55ff", "#e8c8ff", "#ffffff"],
    radius: 42,
    seed: 7,
  },
};

const D = meta.duration;

export function draw(p, t, o) {
  const C = fit(o.palette, 7), R = Math.min(46, o.radius), ph = t / D, S = o.seed;
  const spin = ph * TAU; // exact 1 full rotation per loop for 100% seamless wrap

  // 4 Counter-Rotating Geometric Diamond Corner Chevrons framing an isometric square/diamond boundary (ZERO circle!)
  const boxSpin = -spin;
  for (let k = 0; k < 4; k++) {
    const a = boxSpin + (k * Math.PI) / 2 + Math.PI / 4;
    const col = C[k % 5];
    const ca = Math.cos(a), sa = Math.sin(a);
    const nx = -sa, ny = ca;
    const tipR = R * (0.94 + 0.04 * Math.sin(ph * TAU * 2 + k));
    const tx = ca * tipR, ty = sa * tipR * 0.82;
    const b1x = (ca * (tipR - 9) + nx * 10), b1y = (sa * (tipR - 9) + ny * 10) * 0.82;
    const b2x = (ca * (tipR - 9) - nx * 10), b2y = (sa * (tipR - 9) - ny * 10) * 0.82;
    p.glowLine(b1x, b1y, tx, ty, 3.5, col, 0.28);
    p.glowLine(b2x, b2y, tx, ty, 3.5, col, 0.28);
    p.polyline([[b1x, b1y], [tx, ty], [b2x, b2y]], col, 0.94);
    p.dot(tx, ty, WHITE, 1);
  }

  // 4 Bent Geometric Pinwheel Ribbon Arms pulling sharply inward toward the prism diamond core
  for (let arm = 0; arm < 4; arm++) {
    const col = C[(arm * 2) % 5];
    const colBright = C[5];
    const baseA = spin * 2 + (arm * Math.PI) / 2;
    const pts = [];
    for (let s = 0; s <= 5; s++) {
      const q = 0.16 + 0.82 * (s / 5);
      // Angular 3-segment bent zigzag pull path (geometric shards, not a smooth circle!)
      const bend = (s / 5) * 0.65 + (s % 2 === 1 ? 0.14 : -0.06);
      const a = baseA + bend;
      pts.push([Math.cos(a) * q * R, Math.sin(a) * q * R * 0.82]);
    }
    p.glowLine(pts[0][0], pts[0][1], pts[4][0], pts[4][1], 4, col, 0.26);
    p.polyline(pts, (u) => (u < 0.25 ? WHITE : u < 0.55 ? colBright : col), 0.95);
    // Sharp inward-pointing chevron pulse riding along each arm seamlessly
    const rideU = (ph * 2 + arm * 0.25) % 1;
    const rDist = R * (0.94 - rideU * 0.78);
    const ra = baseA + (1 - rideU) * 0.65;
    const rx = Math.cos(ra) * rDist, ry = Math.sin(ra) * rDist * 0.82;
    const rnx = -Math.sin(ra) * 4.5, rny = Math.cos(ra) * 3.7;
    const rbx = Math.cos(ra) * (rDist + 6), rby = Math.sin(ra) * (rDist + 6) * 0.82;
    p.polyline([[rbx + rnx, rby + rny], [rx, ry], [rbx - rnx, rby - rny]], rideU > 0.65 ? WHITE : col, Math.sin(rideU * Math.PI));
  }

  // Angular diamond shard motes drawn diagonally inward seamlessly
  cycle(t, D, 20, S, (r) => r.range(0.45, 0.8), (age, life, r, idx) => {
    const u = age / life;
    const rad = R * (1.02 - u * 0.88);
    const a0 = r.range(0, TAU);
    const a = a0 + u * 1.45;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad * 0.82;
    const px = Math.cos(a - 0.12) * (rad + 4.5), py = Math.sin(a - 0.12) * (rad + 4.5) * 0.82;
    const c = u > 0.72 ? WHITE : C[idx % 5];
    const al = Math.sin(u * Math.PI);
    p.line(px, py, x, y, c, al);
    if (u > 0.25 && u < 0.85 && idx % 3 === 0) p.glow(x, y, 3.5, c, 0.24 * al);
  });

  // Faceted Rotating Prism Octahedron Core (sharp diamond crystal, ZERO p.circle!)
  const pulse = 7.5 + 1.4 * Math.sin(ph * TAU * 4);
  const wCore = pulse * (0.55 + 0.35 * Math.abs(Math.cos(spin)));
  const hCore = pulse * 1.15;
  p.poly(
    [
      [0, -hCore],
      [wCore, 0],
      [0, hCore],
      [-wCore, 0],
    ],
    (x, y) => {
      if (Math.abs(x) < 1.1) return WHITE;
      if (x < 0) return y < 0 ? C[5] : C[3];
      return y < 0 ? C[4] : C[0];
    },
    0.96
  );
  // Crisp highlight facets on the octahedron
  p.polyline([[0, -hCore], [-wCore, 0], [0, hCore]], WHITE, 0.9);
  p.polyline([[0, -hCore], [wCore, 0], [0, hCore]], C[3], 0.85);
  sparkle(p, 0, 0, 5.5 + 1.5 * Math.sin(ph * TAU * 2), WHITE, C[3], 0.55);
  p.glow(0, 0, R * 0.68, C[4], 0.34);
}
