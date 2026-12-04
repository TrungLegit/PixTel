import { ELEMENT_META } from "../data/elements";
import type { MapId } from "../data/types";

export type PillarElementId = keyof typeof ELEMENT_META;
import { rasterText, textWidth } from "../vfx/pixelfx/core/font.js";
import {
  PixelBuf,
  clamp,
  drawCrystalSpire,
  hexToU32,
  hueRamp,
  hueRampFromHex,
  mixU32,
  rgba,
} from "./pixelCraft";
import {
  buildHoverRimCanvasFromPixels,
  drawFacetedGem,
  drawGroundedShadow,
  drawInteractFocusReticle,
  type InteractFocusMode,
} from "./interactHighlight";

export type WaypointPhase = "dormant" | "activated";
export type TotemPhase = "unlit" | "lit";

export interface BakedPillarSprite {
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  colorCanvas: HTMLCanvasElement;
  lightCanvas: HTMLCanvasElement;
  rimCanvas: HTMLCanvasElement;
  whiteCanvas: HTMLCanvasElement;
}

type WaypointMotif =
  | "gold_filigree"
  | "moss_vines"
  | "quartz_shards"
  | "forge_brass"
  | "violet_runes"
  | "bog_spores"
  | "coral_shell"
  | "icicles"
  | "magma_cracks";

interface WaypointThemeSpec {
  stoneHue: number;
  stoneSat: number;
  stoneLMin: number;
  stoneLMax: number;
  primaryHex: string;
  secondaryHex: string;
  motif: WaypointMotif;
}

export const WAYPOINT_THEMES: Record<MapId, WaypointThemeSpec> = {
  town: {
    stoneHue: 224,
    stoneSat: 0.22,
    stoneLMin: 0.19,
    stoneLMax: 0.56,
    primaryHex: "#5ef2ff",
    secondaryHex: "#ffe066",
    motif: "gold_filigree",
  },
  meadow: {
    stoneHue: 155,
    stoneSat: 0.2,
    stoneLMin: 0.18,
    stoneLMax: 0.52,
    primaryHex: "#44ee88",
    secondaryHex: "#d8ff72",
    motif: "moss_vines",
  },
  quartz: {
    stoneHue: 196,
    stoneSat: 0.28,
    stoneLMin: 0.19,
    stoneLMax: 0.56,
    primaryHex: "#38e8ff",
    secondaryHex: "#a8ffff",
    motif: "quartz_shards",
  },
  amber: {
    stoneHue: 24,
    stoneSat: 0.28,
    stoneLMin: 0.16,
    stoneLMax: 0.5,
    primaryHex: "#ff9933",
    secondaryHex: "#ffe066",
    motif: "forge_brass",
  },
  ruins: {
    stoneHue: 266,
    stoneSat: 0.28,
    stoneLMin: 0.16,
    stoneLMax: 0.48,
    primaryHex: "#b266ff",
    secondaryHex: "#ff78f0",
    motif: "violet_runes",
  },
  marsh: {
    stoneHue: 144,
    stoneSat: 0.3,
    stoneLMin: 0.14,
    stoneLMax: 0.44,
    primaryHex: "#66ff99",
    secondaryHex: "#b8ff44",
    motif: "bog_spores",
  },
  beach: {
    stoneHue: 36,
    stoneSat: 0.28,
    stoneLMin: 0.24,
    stoneLMax: 0.62,
    primaryHex: "#38e8ff",
    secondaryHex: "#ff77aa",
    motif: "coral_shell",
  },
  ice_cave: {
    stoneHue: 204,
    stoneSat: 0.36,
    stoneLMin: 0.24,
    stoneLMax: 0.68,
    primaryHex: "#78f0ff",
    secondaryHex: "#ffffff",
    motif: "icicles",
  },
  volcano: {
    stoneHue: 8,
    stoneSat: 0.22,
    stoneLMin: 0.12,
    stoneLMax: 0.38,
    primaryHex: "#ff5533",
    secondaryHex: "#ffaa33",
    motif: "magma_cracks",
  },
  dungeon_sanctum: {
    stoneHue: 280,
    stoneSat: 0.32,
    stoneLMin: 0.14,
    stoneLMax: 0.44,
    primaryHex: "#cc55ff",
    secondaryHex: "#ffd54f",
    motif: "violet_runes",
  },
};

const waypointCache = new Map<string, BakedPillarSprite>();
const totemCache = new Map<string, BakedPillarSprite>();

function addLightRadial(
  light: PixelBuf,
  gx: number,
  gy: number,
  colHex: string,
  radius: number,
  strength = 0.6
) {
  const rad = Math.max(2, Math.ceil(radius));
  const c = hexToU32(colHex);
  const cr = c & 0xff;
  const cg = (c >>> 8) & 0xff;
  const cb = (c >>> 16) & 0xff;
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const px = Math.round(gx + dx);
      const py = Math.round(gy + dy);
      if (px < 0 || py < 0 || px >= light.w || py >= light.h) continue;
      const dist = Math.hypot(dx, dy) / rad;
      if (dist > 1) continue;
      const k = (1 - dist) * (1 - dist) * strength;
      if (k <= 0.02) continue;
      const idx = py * light.w + px;
      const cur = light.px[idx];
      const nr = Math.min(255, (cur & 0xff) + Math.round(cr * k));
      const ng = Math.min(255, ((cur >>> 8) & 0xff) + Math.round(cg * k));
      const nb = Math.min(255, ((cur >>> 16) & 0xff) + Math.round(cb * k));
      light.px[idx] = rgba(nr, ng, nb, 255);
    }
  }
}

function finalizePillar(
  color: PixelBuf,
  light: PixelBuf,
  anchorX: number,
  anchorY: number,
  rimHex: string
): BakedPillarSprite {
  const colorCanvas = color.toCanvas();
  const lightCanvas = light.toCanvas();
  const whiteCanvas = color.toWhiteCanvas();
  const rimCanvas = buildHoverRimCanvasFromPixels(color.px, color.w, color.h, rimHex);
  return { w: color.w, h: color.h, anchorX, anchorY, colorCanvas, lightCanvas, rimCanvas, whiteCanvas };
}

function buildPa1Waypoint(
  themeId: MapId,
  phase: WaypointPhase,
  frameIdx: number
): BakedPillarSprite {
  const W = 32;
  const H = 48;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const spec = WAYPOINT_THEMES[themeId] ?? WAYPOINT_THEMES.town;
  const dormant = phase === "dormant";
  const frame = dormant ? frameIdx & 1 : frameIdx & 3;

  const stone = dormant
    ? hueRamp(4, { hue: 220, sat: 0.08, lightMin: 0.16, lightMax: 0.44 })
    : hueRamp(4, {
        hue: spec.stoneHue,
        sat: spec.stoneSat,
        lightMin: spec.stoneLMin,
        lightMax: spec.stoneLMax,
        shift: 12,
      });

  const priRamp = hueRampFromHex(spec.primaryHex, 5, { span: 0.48, shift: 14, satBoost: 0.1 });
  const secRamp = hueRampFromHex(spec.secondaryHex, 4, { span: 0.44, shift: 12, satBoost: 0.08 });
  const out = hexToU32("#0d0b16");
  const white = hexToU32("#ffffff");

  // 1. Stepped octagonal pedestal (y 36..44, x 6..25)
  for (let y = 36; y <= 44; y++) {
    const stepInset = y <= 37 ? 3 : y <= 40 ? 1 : 0;
    for (let x = 6 + stepInset; x <= 25 - stepInset; x++) {
      const lx = (x - 6) / 19;
      const ly = (y - 36) / 8;
      let val = 0.68 - lx * 0.28 - ly * 0.24;
      if (y === 40 || y === 43) val -= 0.14;
      b.pset(x, y, stone[clamp(Math.floor(val * stone.length), 0, stone.length - 1)]);
    }
  }

  // 2. Sculpted tapered rune obelisk shaft (y 17..36)
  for (let y = 17; y <= 36; y++) {
    const t = (y - 17) / 19;
    const hw = Math.round(3 + t * 2.5);
    const x0 = 16 - hw;
    const x1 = 15 + hw;
    for (let x = x0; x <= x1; x++) {
      const lx = (x - x0) / Math.max(1, x1 - x0);
      let val = 0.74 - lx * 0.36 - t * 0.12;
      if (x === x0 || x === x0 + 1) val += 0.12;
      if (dormant && ((y === 23 && x >= 15) || (y === 28 && x <= 16))) val -= 0.26;
      b.pset(x, y, stone[clamp(Math.floor(val * stone.length), 0, stone.length - 1)]);
    }
  }

  // Carved horizontal collar & glowing rune channel down shaft center
  b.rect(11, 20, 10, 1, stone[3]);
  b.rect(10, 35, 12, 2, stone[3]);

  if (dormant) {
    // Faint dormant pulse along vertical crack
    const pulseCol = frame === 0 ? priRamp[1] : priRamp[0];
    b.pset(15, 22, pulseCol);
    b.pset(16, 25, pulseCol);
    b.pset(15, 29, pulseCol);
    b.pset(16, 32, pulseCol);
    // Dim nested crystal in cradle
    b.rect(14, 13, 4, 4, stone[2]);
    b.pset(15, 14, priRamp[1]);
    addLightRadial(light, 15.5, 25, spec.primaryHex, 5, 0.18);
  } else {
    // Active rune grooves down pedestal & column
    const runeCol = (frame & 1) === 0 ? priRamp[4] : priRamp[3];
    b.rect(15, 21, 2, 13, priRamp[2]);
    b.pset(15, 22 + frame * 2, white);
    b.pset(16, 23 + frame * 2, runeCol);
    b.rect(10, 38, 12, 1, secRamp[2]);
    b.rect(12, 41, 8, 1, runeCol);

    // Biome-unique architectural base & column motif!
    switch (spec.motif) {
      case "gold_filigree":
        b.rect(9, 36, 2, 4, secRamp[3]);
        b.rect(21, 36, 2, 4, secRamp[2]);
        b.pset(11, 18, secRamp[3]);
        b.pset(20, 18, secRamp[2]);
        break;
      case "moss_vines":
        b.line(11, 24, 13, 33, priRamp[2]);
        b.pset(9, 37, priRamp[3]);
        b.pset(22, 39, priRamp[2]);
        break;
      case "quartz_shards":
        drawCrystalSpire(b, 8, 41, 6, 31, 1.5, priRamp, white);
        drawCrystalSpire(b, 24, 41, 26, 33, 1.4, priRamp, white);
        break;
      case "forge_brass":
        b.rect(9, 36, 2, 6, secRamp[2]);
        b.rect(21, 36, 2, 6, secRamp[1]);
        b.pset(12, 26, secRamp[3]);
        b.pset(19, 26, secRamp[3]);
        break;
      case "violet_runes":
        b.pset(13, 24, secRamp[3]);
        b.pset(18, 27, secRamp[3]);
        b.pset(13, 30, secRamp[2]);
        b.pset(18, 33, secRamp[2]);
        break;
      case "bog_spores":
        b.pset(8, 34, secRamp[3]);
        b.pset(23, 32, priRamp[4]);
        b.pset(7, 39, secRamp[2]);
        break;
      case "coral_shell":
        b.rect(7, 38, 3, 3, secRamp[2]);
        b.pset(8, 37, secRamp[3]);
        b.rect(22, 38, 3, 3, secRamp[1]);
        break;
      case "icicles":
        b.rect(11, 21, 1, 4, secRamp[3]);
        b.rect(20, 21, 1, 3, secRamp[2]);
        b.pset(8, 40, priRamp[4]);
        break;
      case "magma_cracks":
        b.line(12, 32, 14, 24, secRamp[3]);
        b.line(20, 34, 18, 28, priRamp[3]);
        b.pset(10, 42, secRamp[3]);
        break;
    }

    // 3. Levitating faceted Chroma Crystal spire above cradle (bobs smoothly across 4 frames)
    const bob = frame === 1 ? -1 : frame === 2 ? -2 : frame === 3 ? -1 : 0;
    const crysCy = 10 + bob;
    drawCrystalSpire(b, 16, crysCy + 6, 16, crysCy - 7, 3.8, priRamp, white);
    drawFacetedGem(b, 15.5, crysCy, 3.6, 5.2, priRamp, white, frame);

    // 2 tiny orbiting secondary prism specks left/right of floating spire
    const orbitOff = frame === 0 ? -7 : frame === 1 ? -5 : frame === 2 ? 7 : 5;
    b.pset(16 + orbitOff, crysCy - 1, secRamp[3]);
    b.pset(16 - orbitOff, crysCy + 2, white);

    addLightRadial(light, 16, crysCy, spec.primaryHex, 12, 0.78);
    addLightRadial(light, 16, 27, spec.secondaryHex, 7, 0.36);
    addLightRadial(light, 16, 40, spec.primaryHex, 9, 0.42);
  }

  b.smoothEdge();
  b.applyRimLight(priRamp[4], dormant ? 0.08 : 0.24, 0.2);
  b.applySelout(mixU32(stone[0], out, 0.45), out, 0.34);
  return finalizePillar(b, light, 16, 44, spec.primaryHex);
}

export function getPa1WaypointFrame(
  themeId: MapId,
  phase: WaypointPhase,
  frameIdx = 0
): BakedPillarSprite {
  const f = phase === "dormant" ? frameIdx & 1 : frameIdx & 3;
  const key = `${themeId}|${phase}|${f}`;
  let spr = waypointCache.get(key);
  if (!spr) {
    spr = buildPa1Waypoint(themeId, phase, f);
    waypointCache.set(key, spr);
  }
  return spr;
}

export function drawPa1Waypoint(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    theme: MapId;
    unlocked: boolean;
    isRespawnPoint?: boolean;
    time: number;
    focusMode?: InteractFocusMode;
  }
) {
  const { theme, unlocked, isRespawnPoint = false, time, focusMode = "none" } = opts;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);
  const phase: WaypointPhase = unlocked ? "activated" : "dormant";
  const frameIdx = unlocked ? Math.floor(time * 4.5) & 3 : Math.floor(time * 2) & 1;
  const spr = getPa1WaypointFrame(theme, phase, frameIdx);
  const spec = WAYPOINT_THEMES[theme] ?? WAYPOINT_THEMES.town;
  const dx = sx - spr.anchorX;
  const dy = sy - spr.anchorY;

  drawGroundedShadow(ctx, sx, sy, 13, 3.2, unlocked ? 0.38 : 0.3);
  if (focusMode !== "none") ctx.drawImage(spr.rimCanvas, dx, dy);
  ctx.drawImage(spr.colorCanvas, dx, dy);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = unlocked ? (focusMode !== "none" ? 0.92 : 0.72) : 0.28;
  ctx.drawImage(spr.lightCanvas, dx, dy);
  ctx.restore();

  // Respawn crown halo above active anchor waypoint
  if (unlocked && isRespawnPoint) {
    const bob = Math.round(Math.sin(time * 3.5) * 1.5);
    const ry = sy - 43 + bob;
    ctx.fillStyle = "#ffe066";
    ctx.fillRect(sx - 4, ry, 8, 1);
    ctx.fillRect(sx - 5, ry + 1, 2, 1);
    ctx.fillRect(sx + 3, ry + 1, 2, 1);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(sx - 1, ry - 1, 2, 1);
  }

  // Rising emerald healing motes when hovered/active on an unlocked healing pillar
  if (focusMode !== "none" && unlocked) {
    for (let i = 0; i < 3; i++) {
      const prog = (time * 0.9 + i * 0.33) % 1;
      const hx = Math.round(sx + (i - 1) * 7 + Math.sin(time * 4 + i) * 2);
      const hy = Math.round(sy - 10 - prog * 28);
      ctx.fillStyle = i === 1 ? "#5ef2ff" : "#44ee88";
      ctx.fillRect(hx - 1, hy, 3, 1);
      ctx.fillRect(hx, hy - 1, 1, 3);
    }
  }

  if (focusMode !== "none") {
    drawInteractFocusReticle(ctx, sx, sy, 13, 41, spec.primaryHex, time, focusMode);
  }
}

function buildPa1Totem(element: PillarElementId, phase: TotemPhase, frameIdx: number): BakedPillarSprite {
  const W = 22;
  const H = 30;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const lit = phase === "lit";
  const frame = lit ? frameIdx & 3 : 0;
  const meta = ELEMENT_META[element] ?? ELEMENT_META.prism;
  const elRamp = hueRampFromHex(meta.color, 5, { span: 0.5, shift: 18, satBoost: 0.14 });
  const stone = lit
    ? hueRamp(4, { hue: 235, sat: 0.24, lightMin: 0.18, lightMax: 0.52 })
    : hueRamp(4, { hue: 224, sat: 0.1, lightMin: 0.15, lightMax: 0.42 });
  const out = hexToU32("#0e0a16");
  const white = hexToU32("#ffffff");

  // Sculpted flared stone plinth (y 22..27, x 4..17)
  for (let y = 22; y <= 27; y++) {
    const inset = y === 22 || y === 27 ? 1 : 0;
    for (let x = 4 + inset; x <= 17 - inset; x++) {
      const lx = (x - 4) / 13;
      const ly = (y - 22) / 5;
      const val = 0.65 - lx * 0.28 - ly * 0.22;
      b.pset(x, y, stone[clamp(Math.floor(val * stone.length), 0, stone.length - 1)]);
    }
  }

  // Carved shrine totem pillar (y 10..22, x 7..14)
  for (let y = 10; y <= 22; y++) {
    for (let x = 7; x <= 14; x++) {
      const lx = (x - 7) / 7;
      const val = 0.72 - lx * 0.34 - ((y - 10) / 12) * 0.1;
      b.pset(x, y, stone[clamp(Math.floor(val * stone.length), 0, stone.length - 1)]);
    }
  }
  // Ornate twin horn ears at crown of totem (y 8..11)
  b.rect(5, 9, 3, 3, stone[2]);
  b.pset(5, 8, lit ? elRamp[4] : stone[3]);
  b.rect(14, 9, 3, 3, stone[1]);
  b.pset(16, 8, lit ? elRamp[3] : stone[2]);

  // Embedded elemental crystal core (always tinted to show required Element!)
  drawFacetedGem(b, 10.5, 16, 2.5, 3, elRamp, white, frame);

  if (lit) {
    // Glowing rune veins along base + sides
    b.rect(6, 24, 10, 1, elRamp[4]);
    b.pset(10, 20, elRamp[4]);
    b.pset(11, 20, white);
    // 4-frame erupting elemental spire / flame plume from totem crown!
    const hShift = frame === 1 ? -1 : frame === 2 ? -2 : frame === 3 ? -1 : 0;
    drawCrystalSpire(b, 11, 10, 11 + (frame === 1 ? -1 : frame === 3 ? 1 : 0), 2 + hShift, 2.8, elRamp, white);
    b.pset(8, 5 + (frame & 1), elRamp[4]);
    b.pset(14, 6 + ((frame + 1) & 1), white);
    addLightRadial(light, 11, 12, meta.color, 10, 0.84);
    addLightRadial(light, 11, 23, meta.color, 6, 0.36);
  } else {
    addLightRadial(light, 11, 16, meta.color, 5, 0.28);
  }

  b.smoothEdge();
  b.applyRimLight(elRamp[4], lit ? 0.26 : 0.14, 0.2);
  b.applySelout(mixU32(stone[0], out, 0.45), out, 0.34);
  return finalizePillar(b, light, 11, 27, meta.color);
}

export function getPa1TotemFrame(
  element: PillarElementId,
  phase: TotemPhase,
  frameIdx = 0
): BakedPillarSprite {
  const f = phase === "lit" ? frameIdx & 3 : 0;
  const key = `${element}|${phase}|${f}`;
  let spr = totemCache.get(key);
  if (!spr) {
    spr = buildPa1Totem(element, phase, f);
    totemCache.set(key, spr);
  }
  return spr;
}

export function drawPa1ArenaTotem(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    element: PillarElementId;
    lit: boolean;
    hitFlash?: boolean;
    focusMode?: InteractFocusMode;
    showHitBadge?: boolean;
    time: number;
  }
) {
  const {
    element,
    lit,
    hitFlash = false,
    focusMode = "none",
    showHitBadge = true,
    time,
  } = opts;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);
  const phase: TotemPhase = lit ? "lit" : "unlit";
  const frameIdx = lit ? Math.floor(time * 7) & 3 : 0;
  const spr = getPa1TotemFrame(element, phase, frameIdx);
  const dx = sx - spr.anchorX;
  const dy = sy - spr.anchorY;
  const meta = ELEMENT_META[element] ?? ELEMENT_META.prism;

  drawGroundedShadow(ctx, sx, sy, 9.5, 2.5, lit ? 0.4 : 0.32);
  if (focusMode !== "none" || hitFlash) ctx.drawImage(spr.rimCanvas, dx, dy);
  ctx.drawImage(hitFlash ? spr.whiteCanvas : spr.colorCanvas, dx, dy);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = lit ? 0.85 : 0.38;
  ctx.drawImage(spr.lightCanvas, dx, dy);
  ctx.restore();

  if (!lit && showHitBadge) {
    const tw = textWidth("HIT!", "mini");
    const lx = Math.round(sx - tw / 2);
    const ly = sy - 32 + Math.round(Math.sin(time * 8) * 1.2);
    ctx.fillStyle = "#100c18";
    ctx.fillRect(lx - 2, ly - 1, tw + 4, 7);
    ctx.fillStyle = meta.color;
    rasterText("HIT!", "mini", (gx: number, gy: number) => ctx.fillRect(lx + gx, ly + gy, 1, 1));
  }
}

export function buildPa1LegacyWaypointSprites() {
  return {
    waypointOff: getPa1WaypointFrame("town", "dormant", 0).colorCanvas,
    waypointOn: getPa1WaypointFrame("town", "activated", 0).colorCanvas,
  };
}

export function buildPa1LegacyTotemSprites() {
  return {
    totemOff: getPa1TotemFrame("prism", "unlit", 0).colorCanvas,
    totem_fire: getPa1TotemFrame("fire", "lit", 0).colorCanvas,
    totem_ice: getPa1TotemFrame("ice", "lit", 0).colorCanvas,
    totem_nature: getPa1TotemFrame("nature", "lit", 0).colorCanvas,
    totem_volt: getPa1TotemFrame("volt", "lit", 0).colorCanvas,
    totem_void: getPa1TotemFrame("void", "lit", 0).colorCanvas,
    totem_chroma: getPa1TotemFrame("chroma", "lit", 0).colorCanvas,
    totem_wind: getPa1TotemFrame("wind", "lit", 0).colorCanvas,
    totem_quake: getPa1TotemFrame("quake", "lit", 0).colorCanvas,
  };
}
