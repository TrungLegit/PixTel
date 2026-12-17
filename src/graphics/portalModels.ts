import { MAP_CATALOG, type MapPortalDefinition } from "../data/maps";
import type { BiomeId, MapId } from "../data/types";
import { TILE_SIZE, TOWN_BOUNDS } from "../data/worldConfig";
import { isCanvasDrawable } from "../vfx/graphicsSafety";
import { rasterText, textWidth } from "../vfx/pixelfx/core/font.js";
import type { LightDrawCollector } from "./chestModels";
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
  drawGroundedShadow,
  drawInteractFocusReticle,
  type InteractFocusMode,
} from "./interactHighlight";

export type { LightDrawCollector };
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

export interface RenderablePortalEntry {
  key: string;
  renderX: number;
  renderY: number;
  themeMapId: MapId;
  tierColor: string;
  activePortal: MapPortalDefinition;
  pairedIds: readonly string[];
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
  dungeon_sanctum: "SANCTUM",
};

const TOWN_GATE_GATES: ReadonlyArray<{
  key: string;
  biome: Exclude<BiomeId, "town">;
  renderX: number;
  renderY: number;
}> = [
  {
    key: "gate_west_meadow",
    biome: "meadow",
    renderX: TOWN_BOUNDS.x0 * TILE_SIZE,
    renderY: TOWN_BOUNDS.cy * TILE_SIZE + 8,
  },
  {
    key: "gate_north_quartz",
    biome: "quartz",
    renderX: TOWN_BOUNDS.cx * TILE_SIZE + 8,
    renderY: TOWN_BOUNDS.y0 * TILE_SIZE,
  },
  {
    key: "gate_south_amber",
    biome: "amber",
    renderX: TOWN_BOUNDS.cx * TILE_SIZE + 8,
    renderY: (TOWN_BOUNDS.y1 + 1) * TILE_SIZE,
  },
  {
    key: "gate_east_ruins",
    biome: "ruins",
    renderX: (TOWN_BOUNDS.x1 + 1) * TILE_SIZE,
    renderY: TOWN_BOUNDS.cy * TILE_SIZE + 8,
  },
];

const portalCache = new Map<string, BakedPortalSprite>();

function drawPortalLight(
  ctx: CanvasRenderingContext2D,
  lightCanvas: HTMLCanvasElement,
  dx: number,
  dy: number,
  alpha: number,
  lightBatch?: LightDrawCollector
): void {
  if (!isCanvasDrawable(lightCanvas)) return;
  if (lightBatch) {
    lightBatch.push(lightCanvas, dx, dy, alpha);
    return;
  }
  const prevComp = ctx.globalCompositeOperation;
  const prevAlpha = ctx.globalAlpha;
  if (prevComp !== "lighter") ctx.globalCompositeOperation = "lighter";
  if (prevAlpha !== alpha) ctx.globalAlpha = alpha;
  ctx.drawImage(lightCanvas, dx, dy);
  if (ctx.globalCompositeOperation !== prevComp) ctx.globalCompositeOperation = prevComp;
  if (ctx.globalAlpha !== prevAlpha) ctx.globalAlpha = prevAlpha;
}

function addPortalLight(
  light: PixelBuf,
  gx: number,
  gy: number,
  rxScale: number,
  ryScale: number,
  colHex: string,
  radius: number,
  strength = 0.6
) {
  const radX = Math.max(2, Math.ceil(radius * rxScale));
  const radY = Math.max(2, Math.ceil(radius * ryScale));
  const invRx = 1 / radX;
  const invRy = 1 / radY;
  const c = hexToU32(colHex);
  const cr = c & 0xff;
  const cg = (c >>> 8) & 0xff;
  const cb = (c >>> 16) & 0xff;
  for (let dy = -radY; dy <= radY; dy++) {
    const ny = dy * invRy;
    const ny2 = ny * ny;
    for (let dx = -radX; dx <= radX; dx++) {
      const px = Math.round(gx + dx);
      const py = Math.round(gy + dy);
      if (px < 0 || py < 0 || px >= light.w || py >= light.h) continue;
      const nx = dx * invRx;
      const d2 = nx * nx + ny2;
      if (d2 > 1) continue;
      const dist = Math.sqrt(d2);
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
  // 2.5D Foreshortened Ground Arcane Teleporter Pad + 8 Radial Rune Inlays + 4 Crystal Corner Obelisks
  const W = 36;
  const H = 28;
  const b = new PixelBuf(W, H);
  const light = new PixelBuf(W, H);
  const theme = WAYPOINT_THEMES[toMapId] ?? WAYPOINT_THEMES.town;
  const entry = MAP_CATALOG[toMapId];
  const tierHex = entry?.difficultyTier.color ?? theme.primaryHex;
  const locked = phase === "locked";
  const frame = locked ? frameIdx & 1 : frameIdx & 3;

  const stone = hueRamp(5, {
    hue: theme.stoneHue,
    sat: locked ? 0.14 : theme.stoneSat,
    lightMin: theme.stoneLMin,
    lightMax: Math.min(0.72, theme.stoneLMax + 0.08),
    shift: 14,
  });
  const vortexRamp = hueRampFromHex(tierHex, 5, { span: 0.52, shift: 16, satBoost: 0.16 });
  const secRamp = hueRampFromHex(theme.secondaryHex, 4, { span: 0.44, satBoost: 0.1 });
  const redRamp = hueRampFromHex("#ff4060", 4, { span: 0.46, satBoost: 0.12 });
  const out = hexToU32("#0e0a16");
  const white = hexToU32("#ffffff");

  const cx = 18;
  const cy = 16;

  // 1. 2px 3D Beveled Front Stone Slab Edge below outer ring
  for (let y = 16; y <= 26; y++) {
    const ny = (y - 1.5 - cy) / 8.0;
    const ny2 = ny * ny;
    for (let x = 2; x <= 33; x++) {
      const nx = (x + 0.5 - cx) / 15.2;
      if (nx * nx + ny2 <= 1.0) {
        const bevel = y >= 24 ? stone[0] : x < cx - 3 ? stone[2] : x < cx + 5 ? stone[1] : stone[0];
        b.pset(x, y, mixU32(bevel, out, 0.22));
      }
    }
  }

  // 2. Foreshortened 5-Step Beveled Stone Ring + 8 Radial Rune Inlays + Counter-Rotating 2-Layer Spiral Vortex
  for (let y = 7; y <= 25; y++) {
    const ry = (y + 0.5 - cy) / 8.0;
    const inRy = (y + 0.5 - cy) / 5.2;
    const ry2 = ry * ry;
    const inRy2 = inRy * inRy;
    for (let x = 2; x <= 33; x++) {
      const rx = (x + 0.5 - cx) / 15.2;
      const d2 = rx * rx + ry2;
      if (d2 > 1.0) continue;
      const d = Math.sqrt(d2);

      const inRx = (x + 0.5 - cx) / 10.6;
      const inD2 = inRx * inRx + inRy2;

      if (inD2 > 1.0) {
        const inD = Math.sqrt(inD2);
        const ang = Math.atan2(ry, rx);
        const seam = Math.abs(Math.sin(ang * 4)) < 0.08 && d > 0.77;
        const innerLipShade = inD < 1.12 && ry < 0.05;
        const outerSpec = d > 0.91 && rx + ry < -0.2;
        const innerLipHi = inD < 1.1 && ry > 0.15;
        if (seam || innerLipShade) {
          b.pset(x, y, stone[0]);
        } else if (outerSpec || innerLipHi) {
          b.pset(x, y, stone[4]);
        } else {
          const val = clamp(0.74 - rx * 0.24 - ry * 0.28 + (d < 0.83 ? 0.14 : -0.07));
          b.pset(x, y, stone[clamp(Math.floor(val * stone.length), 0, stone.length - 1)]);
        }
      } else if (locked) {
        const inD = Math.sqrt(inD2);
        const baseLock = inD < 0.42 ? hexToU32("#291022") : inD < 0.78 ? hexToU32("#180c1c") : hexToU32("#110815");
        b.pset(x, y, baseLock);
      } else {
        const inD = Math.sqrt(inD2);
        const angle = Math.atan2(inRy, inRx);
        // Layer 1: Outer clockwise 3-arm energy filament
        const outerSwirl = 0.5 + 0.5 * Math.sin(angle * 3 - inD * 7.0 + frame * Math.PI * 0.5);
        // Layer 2: Inner counter-rotating 2-arm secondary filament
        const innerSwirl = 0.5 + 0.5 * Math.sin(angle * 2 + inD * 8.5 - frame * Math.PI * 0.5);
        const core = 1 - inD;
        const filament = outerSwirl * 0.6 + innerSwirl * 0.4;
        const val = clamp(core * 0.64 + filament * 0.44);
        let col: number;
        if (core > 0.78 || (core > 0.55 && outerSwirl > 0.84 && innerSwirl > 0.65)) {
          col = white;
        } else if (innerSwirl > 0.8 && inD < 0.82) {
          col = secRamp[3];
        } else if (val > 0.46) {
          col = vortexRamp[clamp(Math.floor(val * vortexRamp.length), 0, vortexRamp.length - 1)];
        } else {
          col = mixU32(secRamp[0], vortexRamp[1], 0.55);
        }
        b.pset(x, y, col);
      }
    }
  }

  // 8 Radial Rune Inlays around the stone curb (4 cardinal + 4 intercardinal)
  const runeSpots: ReadonlyArray<[number, number]> = [
    [18, 9],
    [28, 11],
    [31, 16],
    [28, 20],
    [18, 22],
    [8, 20],
    [4, 16],
    [8, 11],
  ];
  for (let i = 0; i < runeSpots.length; i++) {
    const [rxp, ryp] = runeSpots[i]!;
    if (locked) {
      b.pset(rxp, ryp, (i & 1) === frame ? redRamp[3] : redRamp[1]);
    } else {
      const waveLit = (i & 3) === frame;
      const runeCol = waveLit ? white : (i & 1) === 0 ? vortexRamp[4] : secRamp[3];
      b.pset(rxp, ryp, runeCol);
    }
  }

  if (locked) {
    // Crimson rune chains X across the sealed basin + octagonal central lock seal
    const sealC = redRamp[frame === 0 ? 2 : 3];
    b.line(10, 13, 25, 19, redRamp[1]);
    b.line(25, 13, 10, 19, redRamp[1]);
    b.line(10, 14, 25, 20, sealC);
    b.line(25, 14, 10, 20, sealC);
    b.rect(15, 14, 6, 4, stone[1]);
    b.rect(15, 14, 6, 1, stone[3]);
    b.rect(16, 15, 4, 2, redRamp[3]);
    b.pset(17, 15, white);
  }

  // 3. 4 Sculpted Crystal Corner Obelisks (keeps N/S/E/W entrances 100% open & unobstructed!)
  const pylons: ReadonlyArray<[number, number]> = [
    [8, 12],
    [27, 12],
    [27, 20],
    [7, 20],
  ];
  for (let i = 0; i < pylons.length; i++) {
    const [px, py] = pylons[i]!;
    const isLitCorner = !locked && i === frame;
    const crystalCol = locked
      ? redRamp[frame === 0 ? 2 : 1]
      : isLitCorner
        ? white
        : vortexRamp[4];
    // Carved stone base + beveled shaft
    b.rect(px, py - 3, 2, 4, stone[1]);
    b.rect(px, py - 3, 1, 3, stone[3]);
    b.pset(px + 1, py, stone[0]);
    // Faceted crystal obelisk tip + specular highlight
    b.pset(px, py - 4, crystalCol);
    b.pset(px + 1, py - 4, isLitCorner ? vortexRamp[4] : secRamp[2]);
    b.pset(px, py - 5, isLitCorner ? white : locked ? redRamp[1] : vortexRamp[3]);
    if (isLitCorner) {
      addPortalLight(light, px + 0.5, py - 4.5, 1, 1, tierHex, 4.5, 0.62);
    }
  }

  if (locked) {
    addPortalLight(light, cx, cy, 1.4, 0.9, "#ff385c", 9, 0.36);
  } else {
    addPortalLight(light, cx, cy, 1.5, 0.95, tierHex, 12.5, 0.76);
    addPortalLight(light, cx, cy, 0.9, 0.65, theme.secondaryHex, 7.5, 0.48);
  }

  b.smoothEdge();
  b.applyRimLight(locked ? redRamp[2] : vortexRamp[4], locked ? 0.14 : 0.24, 0.2);
  b.applySelout(mixU32(stone[0], out, 0.45), out, 0.34);
  const lPx = light.px;
  for (let i = 0; i < lPx.length; i++) {
    const px = lPx[i];
    const r = px & 255;
    const g = (px >>> 8) & 255;
    const b = (px >>> 16) & 255;
    const a = r > g ? (r > b ? r : b) : (g > b ? g : b);
    if (a === 0) {
      lPx[i] = 0;
    } else {
      const inv = 255 / a;
      lPx[i] =
        ((a << 24) |
          (Math.min(255, (b * inv + 0.5) | 0) << 16) |
          (Math.min(255, (g * inv + 0.5) | 0) << 8) |
          Math.min(255, (r * inv + 0.5) | 0)) >>>
        0;
    }
  }
  return {
    w: W,
    h: H,
    anchorX: 18,
    anchorY: 17,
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
    tierColor?: string;
    time: number;
    focusMode?: InteractFocusMode;
    lightBatch?: LightDrawCollector;
  }
) {
  if (!ctx || !Number.isFinite(opts.x) || !Number.isFinite(opts.y)) return;
  const {
    toMapId,
    locked,
    tierColor = MAP_CATALOG[toMapId]?.difficultyTier.color ?? "#5ef2ff",
    time,
    focusMode = "none",
    lightBatch,
  } = opts;
  const safeTime = Number.isFinite(time) ? time : 0;
  const sx = Math.round(opts.x);
  const sy = Math.round(opts.y);
  const phase: PortalVisualPhase = locked ? "locked" : "open";
  const frameIdx = locked ? Math.floor(safeTime * 2.5) & 1 : Math.floor(safeTime * 7) & 3;
  const spr = getPa1PortalFrame(toMapId, phase, frameIdx);
  const dx = sx - spr.anchorX;
  const dy = sy - spr.anchorY;
  const accentHex = locked ? "#ff4d6d" : tierColor;

  drawGroundedShadow(ctx, sx, sy + 2, 15.5, 6.5, 0.34);
  if (focusMode !== "none" && isCanvasDrawable(spr.rimCanvas)) {
    ctx.drawImage(spr.rimCanvas, dx, dy);
  }
  if (isCanvasDrawable(spr.colorCanvas)) {
    ctx.drawImage(spr.colorCanvas, dx, dy);
  }

  drawPortalLight(
    ctx,
    spr.lightCanvas,
    dx,
    dy,
    locked ? 0.36 : focusMode !== "none" ? 0.92 : 0.72,
    lightBatch
  );

  // Rising crisp arcane rune sparks & cross-glints floating out of open vortex
  if (!locked) {
    const theme = WAYPOINT_THEMES[toMapId] ?? WAYPOINT_THEMES.town;
    const prevFill = ctx.fillStyle;
    for (let i = 0; i < 5; i++) {
      const prog = (safeTime * 1.15 + i * 0.2) % 1;
      const mx = Math.round(sx + (i - 2) * 3.6 + Math.sin(safeTime * 4.5 + i * 1.7) * 2.2);
      const my = Math.round(sy - 1 - prog * 11);
      ctx.fillStyle = i === 0 || i === 3 ? "#ffffff" : (i & 1) === 0 ? tierColor : theme.secondaryHex;
      if (i === 0 && prog > 0.35 && prog < 0.75) {
        ctx.fillRect(mx - 1, my, 3, 1);
        ctx.fillRect(mx, my - 1, 1, 3);
      } else {
        ctx.fillRect(mx, my, 1, prog < 0.5 ? 2 : 1);
      }
    }
    ctx.fillStyle = prevFill;
  }

  if (focusMode !== "none") {
    drawInteractFocusReticle(ctx, sx, sy + 7, 16, 16, accentHex, safeTime, focusMode);
  }
}

/**
 * Draws the portal hover/active [F] nameplate in front of characters so players standing on a
 * teleporter pad never occlude the destination label.
 */
export function drawPa1PortalPlaque(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  toMapId: MapId,
  locked: boolean,
  minLevel = MAP_CATALOG[toMapId]?.minLevel ?? 1,
  tierColor = MAP_CATALOG[toMapId]?.difficultyTier.color ?? "#5ef2ff"
) {
  if (!ctx || !Number.isFinite(sx) || !Number.isFinite(sy)) return;
  const accentHex = locked ? "#ff4d6d" : tierColor;
  const label = locked
    ? `LOCKED LV ${minLevel}`
    : `${PORTAL_SHORT_LABEL[toMapId] ?? "PORTAL"} [F]`;
  const tw = textWidth(label, "mini");
  const lx = Math.round(sx - tw / 2);
  const ly = Math.round(sy - 26);
  const bx = lx - 4;
  const by = ly - 3;
  const bw = tw + 8;
  const bh = 11;

  const prevFill = ctx.fillStyle;
  ctx.fillStyle = "rgba(5, 4, 12, 0.94)";
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = "rgba(22, 24, 42, 0.9)";
  ctx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
  ctx.fillStyle = accentHex;
  ctx.fillRect(bx + 1, by, bw - 2, 1);
  ctx.fillRect(bx + 1, by + bh - 1, bw - 2, 1);
  ctx.fillRect(bx, by + 1, 1, bh - 2);
  ctx.fillRect(bx + bw - 1, by + 1, 1, bh - 2);
  ctx.fillStyle = "#fff4c2";
  ctx.fillRect(bx + 1, by + 1, 1, 1);
  ctx.fillRect(bx + bw - 2, by + 1, 1, 1);
  ctx.fillRect(bx + 1, by + bh - 2, 1, 1);
  ctx.fillRect(bx + bw - 2, by + bh - 2, 1, 1);
  ctx.fillStyle = "#05040a";
  rasterText(label, "mini", (gx: number, gy: number) => ctx.fillRect(lx + gx + 1, ly + gy + 1, 1, 1));
  ctx.fillStyle = accentHex;
  rasterText(label, "mini", (gx: number, gy: number) => ctx.fillRect(lx + gx, ly + gy, 1, 1));
  ctx.fillStyle = prevFill;
}

/**
 * Resolves unified portal visual coordinates & themes so Origin Town gate portals stay anchored
 * at the exact gate road threshold and never jump 1 tile or swap colors across biome seams.
 */
export function getRenderablePortalsForWorld(
  isExpansionWorld: boolean,
  currentMapId: MapId
): RenderablePortalEntry[] {
  if (isExpansionWorld) {
    return MAP_CATALOG[currentMapId].portals.map((p) => ({
      key: p.id,
      renderX: p.x,
      renderY: p.y,
      themeMapId: p.toMapId,
      tierColor: MAP_CATALOG[p.toMapId].difficultyTier.color,
      activePortal: p,
      pairedIds: [p.id],
    }));
  }

  const out: RenderablePortalEntry[] = [];
  const townPortals = MAP_CATALOG.town.portals;

  for (const gate of TOWN_GATE_GATES) {
    const outbound = townPortals.find((p) => p.toMapId === gate.biome);
    const inbound = MAP_CATALOG[gate.biome].portals.find((p) => p.toMapId === "town");
    if (!outbound && !inbound) continue;
    const activePortal =
      currentMapId === gate.biome ? (inbound ?? outbound!) : (outbound ?? inbound!);
    const pairedIds: string[] = [];
    if (outbound) pairedIds.push(outbound.id);
    if (inbound) pairedIds.push(inbound.id);

    out.push({
      key: gate.key,
      renderX: gate.renderX,
      renderY: gate.renderY,
      themeMapId: gate.biome,
      tierColor: MAP_CATALOG[gate.biome].difficultyTier.color,
      activePortal,
      pairedIds,
    });
  }

  // Outer Expansion portals in legacy world (meadow->marsh/beach, quartz->ice_cave, amber->volcano)
  for (const biome of ["meadow", "quartz", "amber"] as const) {
    for (const p of MAP_CATALOG[biome].portals) {
      if (p.toMapId === "town") continue;
      out.push({
        key: p.id,
        renderX: p.x,
        renderY: p.y,
        themeMapId: p.toMapId,
        tierColor: MAP_CATALOG[p.toMapId].difficultyTier.color,
        activePortal: p,
        pairedIds: [p.id],
      });
    }
  }

  return out;
}
