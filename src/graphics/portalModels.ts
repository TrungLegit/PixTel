import { MAP_CATALOG } from "../data/maps";
import type { MapId } from "../data/types";
import { rasterText, textWidth } from "../vfx/pixelfx/core/font.js";
import {
  PixelBuf,
  clamp,
  hexToU32,
  hueRamp,
  hueRampFromHex,
  mixU32,
  rgba,
} from "./pixelCraft";
import { WAYPOINT_THEMES } from "./pillarModels";
import {
  buildHoverRimCanvasFromPixels,
  drawFacetedGem,
  drawGroundedShadow,
  drawInteractFocusReticle,
  type InteractFocusMode,
} from "./interactHighlight";

export type PortalVisualPhase = "locked" | "open";

export interface BakedPortalSprite {
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  colorCanvas: HTMLCanvasElement;
  lightCanvas: HTMLCanvasElement;
  rimCanvas: HTMLCanvasElement;
}

const PORTAL_SHORT_LABEL: Record<MapId, string> = {
  town: "ORIGIN TOWN",
  meadow: "ASH MEADOW",
  quartz: "QUARTZ FOREST",
  amber: "AMBER MINES",
  ruins: "BLANK RUINS",
  marsh: "MIST MARSH",
  beach: "CORAL BEACH",
  ice_cave: "ICE CAVERN",
  volcano: "ASH VOLCANO",
};

const portalCache = new Map<string, BakedPortalSprite>();

function addPortalLight(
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

function buildPa1Portal(
  toMapId: MapId,
  phase: PortalVisualPhase,
  frameIdx: number
): BakedPortalSprite {
  const W = 36;
  const H = 42;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const theme = WAYPOINT_THEMES[toMapId] ?? WAYPOINT_THEMES.town;
  const entry = MAP_CATALOG[toMapId];
  const tierHex = entry?.difficultyTier.color ?? theme.primaryHex;
  const locked = phase === "locked";
  const frame = locked ? frameIdx & 1 : frameIdx & 3;

  const stone = hueRamp(4, {
    hue: theme.stoneHue,
    sat: locked ? 0.12 : theme.stoneSat,
    lightMin: theme.stoneLMin,
    lightMax: theme.stoneLMax,
    shift: 12,
  });
  const vortexRamp = hueRampFromHex(tierHex, 5, { span: 0.5, shift: 16, satBoost: 0.14 });
  const secRamp = hueRampFromHex(theme.secondaryHex, 4, { span: 0.44, satBoost: 0.08 });
  const redRamp = hueRampFromHex("#ff4060", 4, { span: 0.46, satBoost: 0.12 });
  const out = hexToU32("#0e0a16");
  const white = hexToU32("#ffffff");

  // 1. Interior aperture (drawn behind stone frame)
  const vCx = 18;
  const vCy = 23;
  for (let y = 11; y <= 34; y++) {
    for (let x = 10; x <= 25; x++) {
      const rx = (x + 0.5 - vCx) / 7.8;
      const ry = (y + 0.5 - vCy) / 11.4;
      const d = Math.hypot(rx, ry);
      if (d > 1.06) continue;
      if (locked) {
        const bgCol = d < 0.45 ? hexToU32("#231020") : hexToU32("#130a18");
        b.pset(x, y, bgCol);
      } else {
        const angle = Math.atan2(ry, rx);
        const swirl = 0.5 + 0.5 * Math.sin(angle * 3 - d * 7 + frame * Math.PI * 0.5);
        const core = 1 - d;
        const val = clamp(core * 0.72 + swirl * 0.34);
        const col =
          core > 0.72 && (swirl > 0.55 || core > 0.85)
            ? white
            : val > 0.52
              ? vortexRamp[clamp(Math.floor(val * vortexRamp.length), 0, vortexRamp.length - 1)]
              : mixU32(secRamp[1], vortexRamp[2], 0.55);
        b.pset(x, y, col);
      }
    }
  }

  if (locked) {
    // Crimson containment seal chains + central sigil across aperture
    const sealC = redRamp[frame === 0 ? 2 : 3];
    b.line(10, 14, 25, 31, redRamp[1]);
    b.line(25, 14, 10, 31, redRamp[1]);
    b.line(10, 15, 25, 32, sealC);
    b.line(25, 15, 10, 32, sealC);
    b.rect(15, 20, 6, 6, stone[1]);
    b.rect(16, 21, 4, 4, redRamp[3]);
    b.pset(17, 22, white);
  }

  // 2. Stepped stone base threshold (y 34..39, x 3..32)
  for (let y = 34; y <= 39; y++) {
    const inset = y <= 35 ? 2 : y === 39 ? 1 : 0;
    for (let x = 3 + inset; x <= 32 - inset; x++) {
      const lx = (x - 3) / 29;
      const ly = (y - 34) / 5;
      const val = 0.68 - lx * 0.28 - ly * 0.22;
      b.pset(x, y, stone[clamp(Math.floor(val * stone.length), 0, stone.length - 1)]);
    }
  }
  b.rect(10, 34, 16, 1, locked ? redRamp[1] : vortexRamp[3]);

  // 3. Carved twin stone rune pillars (x 5..10 and x 25..30, y 11..34)
  for (let y = 11; y <= 34; y++) {
    for (let px = 0; px < 6; px++) {
      const valL = 0.78 - (px / 5) * 0.34 - ((y - 11) / 23) * 0.14;
      b.pset(5 + px, y, stone[clamp(Math.floor(valL * stone.length), 0, stone.length - 1)]);
      const valR = 0.68 - (px / 5) * 0.34 - ((y - 11) / 23) * 0.14;
      b.pset(25 + px, y, stone[clamp(Math.floor(valR * stone.length), 0, stone.length - 1)]);
    }
  }
  // Pillar plinth bases & capitals
  b.rect(4, 31, 8, 3, stone[2]);
  b.rect(24, 31, 8, 3, stone[1]);
  b.rect(4, 10, 8, 3, stone[3]);
  b.rect(24, 10, 8, 3, stone[2]);

  // Carved glowing runes inlaid along both pillars
  for (let i = 0; i < 4; i++) {
    const ry = 15 + i * 4;
    const activeRune = locked
      ? redRamp[1]
      : ((i + frame) & 3) === 0
        ? white
        : vortexRamp[3];
    b.rect(7, ry, 2, 2, activeRune);
    b.rect(27, ry, 2, 2, activeRune);
  }

  // 4. Beveled stone archway lintel + sculpted keystone gem (y 4..12, x 6..29)
  for (let y = 4; y <= 11; y++) {
    const archInset = y === 4 ? 5 : y === 5 ? 3 : y === 6 ? 2 : 0;
    for (let x = 6 + archInset; x <= 29 - archInset; x++) {
      // Hollow inner arch cutout below y 9
      if (y >= 9 && x >= 11 && x <= 24) continue;
      const lx = (x - 6) / 23;
      const ly = (y - 4) / 7;
      const val = 0.84 - lx * 0.28 - ly * 0.2;
      b.pset(x, y, stone[clamp(Math.floor(val * stone.length), 0, stone.length - 1)]);
    }
  }

  // Keystone crown bracket & faceted destination biome crystal
  b.rect(15, 3, 6, 7, stone[2]);
  drawFacetedGem(
    b,
    17.5,
    6.5,
    2.4,
    2.6,
    locked ? redRamp : vortexRamp,
    white,
    frame
  );

  if (locked) {
    addPortalLight(light, 18, 22, "#ff385c", 9, 0.34);
  } else {
    addPortalLight(light, 18, 22, tierHex, 14, 0.78);
    addPortalLight(light, 18, 7, theme.secondaryHex, 6, 0.42);
  }

  b.smoothEdge();
  b.applyRimLight(locked ? redRamp[2] : vortexRamp[4], locked ? 0.12 : 0.24, 0.22);
  b.applySelout(mixU32(stone[0], out, 0.45), out, 0.34);
  return {
    w: W,
    h: H,
    anchorX: 18,
    anchorY: 39,
    colorCanvas: b.toCanvas(),
    lightCanvas: light.toCanvas(),
    rimCanvas: buildHoverRimCanvasFromPixels(b.px, W, H, locked ? "#ff4d6d" : tierHex),
  };
}

export function getPa1PortalFrame(
  toMapId: MapId,
  phase: PortalVisualPhase,
  frameIdx = 0
): BakedPortalSprite {
  const f = phase === "locked" ? frameIdx & 1 : frameIdx & 3;
  const key = `${toMapId}|${phase}|${f}`;
  let spr = portalCache.get(key);
  if (!spr) {
    spr = buildPa1Portal(toMapId, phase, f);
    portalCache.set(key, spr);
  }
  return spr;
}

export function drawPa1Portal(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    toMapId: MapId;
    locked: boolean;
    minLevel?: number;
    tierColor?: string;
    time: number;
    focusMode?: InteractFocusMode;
  }
) {
  const {
    toMapId,
    locked,
    minLevel = MAP_CATALOG[toMapId]?.minLevel ?? 1,
    tierColor = MAP_CATALOG[toMapId]?.difficultyTier.color ?? "#5ef2ff",
    time,
    focusMode = "none",
  } = opts;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);
  const phase: PortalVisualPhase = locked ? "locked" : "open";
  const frameIdx = locked ? Math.floor(time * 2.5) & 1 : Math.floor(time * 7) & 3;
  const spr = getPa1PortalFrame(toMapId, phase, frameIdx);
  const dx = sx - spr.anchorX;
  const dy = sy - spr.anchorY;
  const accentHex = locked ? "#ff4d6d" : tierColor;

  drawGroundedShadow(ctx, sx, sy, 15, 3.2, 0.4);
  if (focusMode !== "none") ctx.drawImage(spr.rimCanvas, dx, dy);
  ctx.drawImage(spr.colorCanvas, dx, dy);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = locked ? 0.36 : focusMode !== "none" ? 0.92 : 0.72;
  ctx.drawImage(spr.lightCanvas, dx, dy);
  ctx.restore();

  // Rising portal sparkles when open
  if (!locked) {
    const theme = WAYPOINT_THEMES[toMapId] ?? WAYPOINT_THEMES.town;
    for (let i = 0; i < 3; i++) {
      const prog = (time * 1.1 + i * 0.33) % 1;
      const mx = Math.round(sx + (i - 1) * 5 + Math.sin(time * 5 + i * 2) * 2);
      const my = Math.round(sy - 9 - prog * 22);
      ctx.fillStyle = i === 1 ? "#ffffff" : theme.secondaryHex;
      ctx.fillRect(mx, my, 1, 2);
    }
  }

  if (focusMode !== "none") {
    drawInteractFocusReticle(ctx, sx, sy, 16, 40, accentHex, time, focusMode);
    const label = locked
      ? `LOCKED LV ${minLevel}`
      : `${PORTAL_SHORT_LABEL[toMapId] ?? "PORTAL"} [F]`;
    const tw = textWidth(label, "mini");
    const lx = Math.round(sx - tw / 2);
    const ly = sy - 51;
    ctx.fillStyle = "rgba(8, 7, 16, 0.92)";
    ctx.fillRect(lx - 3, ly - 2, tw + 6, 9);
    ctx.fillStyle = accentHex;
    ctx.fillRect(lx - 3, ly - 2, tw + 6, 1);
    ctx.fillRect(lx - 3, ly + 6, tw + 6, 1);
    ctx.fillRect(lx - 3, ly - 2, 1, 9);
    ctx.fillRect(lx + tw + 2, ly - 2, 1, 9);
    ctx.fillStyle = "#05040a";
    rasterText(label, "mini", (gx: number, gy: number) => ctx.fillRect(lx + gx + 1, ly + gy + 1, 1, 1));
    ctx.fillStyle = accentHex;
    rasterText(label, "mini", (gx: number, gy: number) => ctx.fillRect(lx + gx, ly + gy, 1, 1));
  }
}
