import { EXPANSION_MAPS } from "../data/maps";
import type { MapId } from "../data/types";
import {
  GACHA_ALTAR_POS,
  STORAGE_CHEST_POS,
  TILE_SIZE,
  TOWN_BOUNDS,
  TOWN_NOTICE_BOARD_POS,
  WAYPOINTS,
  WORLD_COLS,
  WORLD_ROWS,
} from "../data/worldConfig";
import {
  clampFinite,
  createSafeCanvas,
  getQualityBudgets,
  isCanvasDrawable,
  releaseCanvas,
  type GraphicsQualityTier,
} from "../vfx/graphicsSafety";
import type { WorldMap } from "../world/worldMap";
import { TileKind } from "../world/worldMap";
import type { LightDrawCollector } from "./chestModels";
import { bayer, hash2i, hexToU32, rgba } from "./pixelCraft";

export type WorldLightTone = "torch" | "cyan" | "lava" | "void" | "emerald" | "prism";
export type WorldLightSize = 20 | 32 | 44;

const LIGHT_TONE_HEX: Record<WorldLightTone, string> = {
  torch: "#ffad42",
  cyan: "#4eeeff",
  lava: "#ff5c24",
  void: "#b85cff",
  emerald: "#44ee88",
  prism: "#ffe066",
};

const BIOME_LIGHT_TONE: Record<MapId, WorldLightTone> = {
  town: "prism",
  meadow: "emerald",
  quartz: "cyan",
  amber: "lava",
  ruins: "void",
  marsh: "emerald",
  beach: "cyan",
  ice_cave: "cyan",
  volcano: "lava",
  dungeon_sanctum: "void",
};

const BIOME_CORNER_TINT: Record<MapId, { hex: string; maxAlpha: number }> = {
  town: { hex: "#2a1b10", maxAlpha: 0.18 },
  meadow: { hex: "#102818", maxAlpha: 0.18 },
  quartz: { hex: "#0b2434", maxAlpha: 0.22 },
  amber: { hex: "#30120c", maxAlpha: 0.24 },
  ruins: { hex: "#1b0d30", maxAlpha: 0.28 },
  marsh: { hex: "#0e241b", maxAlpha: 0.26 },
  beach: { hex: "#102836", maxAlpha: 0.16 },
  ice_cave: { hex: "#0e233b", maxAlpha: 0.24 },
  volcano: { hex: "#330e08", maxAlpha: 0.28 },
  dungeon_sanctum: { hex: "#190a2b", maxAlpha: 0.3 },
};

const lightStampCache = new Map<string, HTMLCanvasElement>();
const atmosphereFrameCache = new Map<MapId, HTMLCanvasElement>();

/**
 * Builds a crisp, 100% Bayer-dithered pixel-art additive light stamp (ZERO blurry vector gradients).
 * Uses concentric stepped intensity bands with 4x4 Bayer ordered dithering at band edges.
 */
export function getPixelLightStamp(
  tone: WorldLightTone,
  size: WorldLightSize = 32
): HTMLCanvasElement | null {
  const key = `${tone}|${size}`;
  const cached = lightStampCache.get(key);
  if (cached && isCanvasDrawable(cached)) return cached;

  const { canvas, ctx } = createSafeCanvas(size, size);
  if (!ctx || typeof ctx.createImageData !== "function") return null;

  const img = ctx.createImageData(size, size);
  const px = new Uint32Array(img.data.buffer);
  const c = hexToU32(LIGHT_TONE_HEX[tone]);
  const r0 = c & 255;
  const g0 = (c >>> 8) & 255;
  const b0 = (c >>> 16) & 255;
  const half = size * 0.5;
  const invR = 1 / half;

  for (let y = 0; y < size; y++) {
    const dy = (y + 0.5 - half) * invR;
    const dy2 = dy * dy;
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) * invR;
      const d2 = dx * dx + dy2;
      if (d2 >= 1) continue;
      const dist = Math.sqrt(d2);
      // 4 crisp stepped pixel-art intensity bands via 4x4 Bayer matrix
      const falloff = (1 - dist) * (1 - dist);
      const bVal = bayer(x, y);
      let level = 0;
      if (falloff > 0.56) {
        level = 1.0;
      } else if (falloff > 0.3) {
        const u = (falloff - 0.3) / 0.26;
        level = u > bVal ? 0.72 : 0.42;
      } else if (falloff > 0.1) {
        const u = (falloff - 0.1) / 0.2;
        level = u > bVal ? 0.42 : 0;
      } else if (falloff > 0.03) {
        const u = (falloff - 0.03) / 0.07;
        level = u * 0.55 > bVal ? 0.24 : 0;
      }
      if (level <= 0) continue;
      // Additive RGB premultiplied into opaque RGB pixels (drawn with "lighter")
      const pr = Math.min(255, Math.round(r0 * level));
      const pg = Math.min(255, Math.round(g0 * level));
      const pb = Math.min(255, Math.round(b0 * level));
      px[y * size + x] = rgba(pr, pg, pb, 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  lightStampCache.set(key, canvas);
  return canvas;
}

/**
 * Emits pre-baked Bayer pixel light pools around town hearths/windows/lanterns, landmarks,
 * waypoints, and visible lava edges directly into `collector` (0 extra `"lighter"` switches!).
 */
export function emitWorldLightPools(
  collector: LightDrawCollector | null | undefined,
  world: WorldMap | null | undefined,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number,
  qualityTier: GraphicsQualityTier = "high"
): void {
  if (
    !collector ||
    !world ||
    !Number.isFinite(camX) ||
    !Number.isFinite(camY) ||
    !Number.isFinite(viewW) ||
    !Number.isFinite(viewH) ||
    viewW <= 0 ||
    viewH <= 0
  ) {
    return;
  }
  const budgets = getQualityBudgets(qualityTier);
  if (budgets.tileLightPools === "off") return;

  const nearOnly = budgets.tileLightPools === "near";
  const safeTime = Number.isFinite(time) ? time : 0;
  const ox = Math.round(camX);
  const oy = Math.round(camY);
  const pad = nearOnly ? 16 : 36;
  const vCx = viewW * 0.5;
  const vCy = viewH * 0.5;
  const nearR2 = (viewW * 0.42) * (viewW * 0.42);

  const pushPool = (
    wx: number,
    wy: number,
    tone: WorldLightTone,
    size: WorldLightSize,
    alpha: number
  ) => {
    const sx = Math.round(wx - ox);
    const sy = Math.round(wy - oy);
    const half = size >> 1;
    if (sx < -pad - half || sy < -pad - half || sx > viewW + pad + half || sy > viewH + pad + half) {
      return;
    }
    if (nearOnly) {
      const dx = sx - vCx;
      const dy = sy - vCy;
      if (dx * dx + dy * dy > nearR2) return;
    }
    const stamp = getPixelLightStamp(tone, size);
    if (stamp) {
      collector.push(stamp, sx - half, sy - half, alpha);
    }
  };

  // Discrete pixel-friendly warm flicker ticks (no high-frequency shimmer)
  const flickerA = ((Math.floor(safeTime * 6) & 3) === 0 ? 0.05 : 0);
  const flickerB = ((Math.floor(safeTime * 5 + 1) & 3) === 0 ? 0.05 : 0);

  // 1. Town Buildings (Forge hearth/anvil, Elder golden leaded panes, Shop lantern/windows, Class Altar)
  const buildings = world.buildings;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i]!;
    if (b.kind === "forgeHouse") {
      pushPool(b.x + 15, b.y - 4, "lava", 32, 0.34 + flickerA);
      pushPool(b.x - 16, b.y - 12, "torch", 20, 0.28 + flickerB);
      pushPool(b.x - 18, b.y - 44, "lava", 20, 0.24 + flickerA); // Chimney ember vent
    } else if (b.kind === "elderHouse") {
      pushPool(b.x - 14, b.y - 11, "prism", 20, 0.24 + flickerB);
      pushPool(b.x + 14, b.y - 11, "prism", 20, 0.24 + flickerA);
      pushPool(b.x, b.y - 2, "torch", 32, 0.22);
    } else if (b.kind === "shopHouse") {
      pushPool(b.x - 14, b.y - 11, "emerald", 20, 0.24 + flickerA);
      pushPool(b.x + 14, b.y - 11, "torch", 20, 0.24 + flickerB);
    } else if (b.kind === "classAltar") {
      pushPool(b.x, b.y - 10, "cyan", 44, 0.26 + flickerA);
    }
  }

  // 2. Origin Town Landmarks & Plaza Lanterns
  if (!world.mapId && !world.isTutorialDojo) {
    pushPool(
      TOWN_NOTICE_BOARD_POS.tx * TILE_SIZE + 17,
      TOWN_NOTICE_BOARD_POS.ty * TILE_SIZE - 4,
      "torch",
      20,
      0.3 + flickerA
    );
    pushPool(
      STORAGE_CHEST_POS.tx * TILE_SIZE + 8,
      STORAGE_CHEST_POS.ty * TILE_SIZE + 4,
      "prism",
      20,
      0.2
    );
    pushPool(
      GACHA_ALTAR_POS.tx * TILE_SIZE + 8,
      GACHA_ALTAR_POS.ty * TILE_SIZE - 2,
      "void",
      32,
      0.24 + flickerB
    );
    // 4 Town Gate Torch Braziers
    if (!nearOnly) {
      const gxW = TOWN_BOUNDS.x0 * TILE_SIZE;
      const gxE = (TOWN_BOUNDS.x1 + 1) * TILE_SIZE;
      const gyN = TOWN_BOUNDS.y0 * TILE_SIZE;
      const gyS = (TOWN_BOUNDS.y1 + 1) * TILE_SIZE;
      const gcx = TOWN_BOUNDS.cx * TILE_SIZE + 8;
      const gcy = TOWN_BOUNDS.cy * TILE_SIZE + 8;
      pushPool(gxW, gcy - 18, "torch", 20, 0.26 + flickerA);
      pushPool(gxW, gcy + 18, "torch", 20, 0.26 + flickerB);
      pushPool(gxE, gcy - 18, "torch", 20, 0.26 + flickerB);
      pushPool(gxE, gcy + 18, "torch", 20, 0.26 + flickerA);
      pushPool(gcx - 18, gyN, "torch", 20, 0.24 + flickerA);
      pushPool(gcx + 18, gyN, "torch", 20, 0.24 + flickerB);
      pushPool(gcx - 18, gyS, "torch", 20, 0.24 + flickerB);
      pushPool(gcx + 18, gyS, "torch", 20, 0.24 + flickerA);
    }

    // Main world waypoints
    for (let i = 0; i < WAYPOINTS.length; i++) {
      const wp = WAYPOINTS[i]!;
      pushPool(
        wp.tx * TILE_SIZE + 8,
        wp.ty * TILE_SIZE + 4,
        BIOME_LIGHT_TONE[wp.biome],
        32,
        0.22 + flickerB
      );
    }
  } else if (world.mapId) {
    const exp = EXPANSION_MAPS[world.mapId];
    const tone = BIOME_LIGHT_TONE[world.mapId];
    for (let i = 0; i < exp.waypoints.length; i++) {
      const wp = exp.waypoints[i]!;
      pushPool(wp.tx * TILE_SIZE + 8, wp.ty * TILE_SIZE + 4, tone, 32, 0.24 + flickerB);
    }
  }

  // 3. Visible Lava Channels (sparse deterministic stride, strictly capped!)
  const stride = nearOnly ? 3 : 2;
  const maxLavaPools = nearOnly ? 8 : 18;
  const tx0 = Math.max(0, Math.floor(ox / TILE_SIZE));
  const tx1 = Math.min(WORLD_COLS - 1, Math.floor((ox + viewW) / TILE_SIZE));
  const ty0 = Math.max(0, Math.floor(oy / TILE_SIZE));
  const ty1 = Math.min(WORLD_ROWS - 1, Math.floor((oy + viewH) / TILE_SIZE));
  const tiles = world.tiles;
  const isVoidLava = world.mapId === "dungeon_sanctum";
  let lavaCount = 0;

  for (let ty = ty0 - (ty0 % stride); ty <= ty1 && lavaCount < maxLavaPools; ty += stride) {
    if (ty < 0) continue;
    const rowBase = ty * WORLD_COLS;
    for (let tx = tx0 - (tx0 % stride); tx <= tx1 && lavaCount < maxLavaPools; tx += stride) {
      if (tx < 0) continue;
      const idx = rowBase + tx;
      if (tiles[idx] !== TileKind.Lava) continue;
      if (hash2i(tx, ty, 919) > 0.58) continue;
      const lavaTone: WorldLightTone =
        isVoidLava || world.biomes[idx] === "ruins" ? "void" : "lava";
      const phase = ((Math.floor(safeTime * 4) + ((tx + ty) & 3)) & 3) === 0 ? 0.06 : 0;
      pushPool(
        tx * TILE_SIZE + 8,
        ty * TILE_SIZE + 8,
        lavaTone,
        nearOnly ? 20 : 32,
        0.24 + phase
      );
      lavaCount++;
    }
  }
}

// =========================================================================
// FIXED ZERO-GC BIOME AMBIENT PIXEL PARTICLE POOL (MAX_AMBIENT = 48)
// =========================================================================

const MAX_AMBIENT = 48;

interface BiomeParticleProfile {
  colors: readonly string[];
  vxMin: number;
  vxMax: number;
  vyMin: number;
  vyMax: number;
  lifeMin: number;
  lifeMax: number;
  swayAmp: number;
  swayFreq: number;
  sparkleChance: number;
  glowTone: WorldLightTone | null;
}

const BIOME_PARTICLES: Record<MapId, BiomeParticleProfile> = {
  town: {
    colors: ["#ffe066", "#fff4c2", "#b8b4c4", "#ffaa44"],
    vxMin: -5,
    vxMax: 7,
    vyMin: -11,
    vyMax: -3,
    lifeMin: 2.2,
    lifeMax: 4.5,
    swayAmp: 6,
    swayFreq: 1.8,
    sparkleChance: 0.35,
    glowTone: "prism",
  },
  meadow: {
    colors: ["#d8ff72", "#ffe066", "#ff9ec4", "#fff6d6"],
    vxMin: -8,
    vxMax: 10,
    vyMin: -6,
    vyMax: 4,
    lifeMin: 2.4,
    lifeMax: 5.0,
    swayAmp: 10,
    swayFreq: 2.2,
    sparkleChance: 0.45,
    glowTone: "emerald",
  },
  quartz: {
    colors: ["#5ef2ff", "#c8ffff", "#ffffff", "#a892ff"],
    vxMin: -6,
    vxMax: 6,
    vyMin: -9,
    vyMax: -2,
    lifeMin: 2.0,
    lifeMax: 4.2,
    swayAmp: 7,
    swayFreq: 2.0,
    sparkleChance: 0.55,
    glowTone: "cyan",
  },
  amber: {
    colors: ["#ff8833", "#ffe066", "#ff4422", "#52434f"],
    vxMin: -4,
    vxMax: 8,
    vyMin: -18,
    vyMax: -7,
    lifeMin: 1.6,
    lifeMax: 3.4,
    swayAmp: 8,
    swayFreq: 2.8,
    sparkleChance: 0.4,
    glowTone: "lava",
  },
  volcano: {
    colors: ["#ff6622", "#ffd166", "#ff3b1f", "#45383d"],
    vxMin: -5,
    vxMax: 9,
    vyMin: -22,
    vyMax: -9,
    lifeMin: 1.4,
    lifeMax: 3.0,
    swayAmp: 9,
    swayFreq: 3.2,
    sparkleChance: 0.45,
    glowTone: "lava",
  },
  ruins: {
    colors: ["#c266ff", "#ff6ee6", "#78f9ff", "#e8d6ff"],
    vxMin: -5,
    vxMax: 5,
    vyMin: -10,
    vyMax: -3,
    lifeMin: 2.4,
    lifeMax: 4.8,
    swayAmp: 9,
    swayFreq: 1.9,
    sparkleChance: 0.5,
    glowTone: "void",
  },
  dungeon_sanctum: {
    colors: ["#cc55ff", "#ffe066", "#ff6ee6", "#78f9ff"],
    vxMin: -4,
    vxMax: 4,
    vyMin: -11,
    vyMax: -4,
    lifeMin: 2.2,
    lifeMax: 4.4,
    swayAmp: 8,
    swayFreq: 2.1,
    sparkleChance: 0.55,
    glowTone: "void",
  },
  marsh: {
    colors: ["#66ff99", "#b8ff44", "#a1c85b", "#e5f7a8"],
    vxMin: -6,
    vxMax: 6,
    vyMin: -7,
    vyMax: 2,
    lifeMin: 2.6,
    lifeMax: 5.2,
    swayAmp: 11,
    swayFreq: 1.6,
    sparkleChance: 0.42,
    glowTone: "emerald",
  },
  beach: {
    colors: ["#8efcff", "#ffffff", "#ffe8a3", "#ff9ec4"],
    vxMin: 6,
    vxMax: 18,
    vyMin: -5,
    vyMax: 4,
    lifeMin: 1.8,
    lifeMax: 3.8,
    swayAmp: 5,
    swayFreq: 2.4,
    sparkleChance: 0.48,
    glowTone: "cyan",
  },
  ice_cave: {
    colors: ["#ffffff", "#c4f5ff", "#8be7fa", "#e8fdff"],
    vxMin: -7,
    vxMax: 5,
    vyMin: 7,
    vyMax: 16,
    lifeMin: 2.2,
    lifeMax: 4.6,
    swayAmp: 9,
    swayFreq: 2.1,
    sparkleChance: 0.4,
    glowTone: "cyan",
  },
};

/**
 * Zero-GC fixed-pool atmospheric ambient particle & pixel-lighting controller.
 * Allocates all typed particle slot arrays once in constructor and reuses them forever.
 */
export class WorldAtmosphereSystem {
  private readonly px = new Float32Array(MAX_AMBIENT);
  private readonly py = new Float32Array(MAX_AMBIENT);
  private readonly vx = new Float32Array(MAX_AMBIENT);
  private readonly vy = new Float32Array(MAX_AMBIENT);
  private readonly life = new Float32Array(MAX_AMBIENT);
  private readonly maxLife = new Float32Array(MAX_AMBIENT);
  private readonly phase = new Float32Array(MAX_AMBIENT);
  private readonly size = new Uint8Array(MAX_AMBIENT); // 1 = 1x1, 2 = 2x2 / cross-sparkle
  private readonly colorIdx = new Uint8Array(MAX_AMBIENT);
  private readonly luminous = new Uint8Array(MAX_AMBIENT);
  private readonly active = new Uint8Array(MAX_AMBIENT);

  private activeBiome: MapId = "town";
  private rngState = 0x51a7c3d9;
  private spawnCursor = 0;

  private _rand(): number {
    let x = this.rngState | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x;
    return ((x >>> 0) % 10000) * 0.0001;
  }

  reset(): void {
    this.active.fill(0);
    this.spawnCursor = 0;
  }

  private _spawnSlot(
    idx: number,
    biome: MapId,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    seedAge: boolean
  ): void {
    const prof = BIOME_PARTICLES[biome] ?? BIOME_PARTICLES.meadow;
    const pad = 16;
    let sx = camX - pad + this._rand() * (viewW + pad * 2);
    let sy = camY - pad + this._rand() * (viewH + pad * 2);
    let cIdx = Math.floor(this._rand() * prof.colors.length) % prof.colors.length;
    let isLuminous = 1;
    let sz = this._rand() < prof.sparkleChance ? 2 : 1;

    // In Origin Town, dedicate ~20% of slots near Forge chimney to rising soft smoke puffs
    if (biome === "town" && cIdx === 2) {
      isLuminous = 0;
      const forgeX = 72 * TILE_SIZE - 10;
      const forgeY = 74 * TILE_SIZE - 42;
      if (
        forgeX >= camX - 48 &&
        forgeX <= camX + viewW + 48 &&
        forgeY >= camY - 48 &&
        forgeY <= camY + viewH + 48
      ) {
        sx = forgeX + (this._rand() - 0.5) * 10;
        sy = forgeY - this._rand() * 14;
        sz = 2;
      }
    } else if ((biome === "amber" || biome === "volcano") && cIdx === 3) {
      // Dark volcanic ash flakes don't emit light
      isLuminous = 0;
    }

    const ml = prof.lifeMin + this._rand() * (prof.lifeMax - prof.lifeMin);
    this.px[idx] = sx;
    this.py[idx] = sy;
    this.vx[idx] = prof.vxMin + this._rand() * (prof.vxMax - prof.vxMin);
    this.vy[idx] = prof.vyMin + this._rand() * (prof.vyMax - prof.vyMin);
    this.maxLife[idx] = ml;
    this.life[idx] = seedAge ? this._rand() * ml : 0;
    this.phase[idx] = this._rand() * Math.PI * 2;
    this.size[idx] = sz;
    this.colorIdx[idx] = cIdx;
    this.luminous[idx] = isLuminous;
    this.active[idx] = 1;
  }

  /**
   * Advances all ambient particles in-place with zero heap allocations.
   */
  update(
    dt: number,
    biome: MapId,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    qualityTier: GraphicsQualityTier = "high"
  ): void {
    if (
      !Number.isFinite(dt) ||
      dt <= 0 ||
      !Number.isFinite(camX) ||
      !Number.isFinite(camY) ||
      !Number.isFinite(viewW) ||
      !Number.isFinite(viewH) ||
      viewW <= 0 ||
      viewH <= 0
    ) {
      return;
    }

    const maxActive = Math.min(MAX_AMBIENT, getQualityBudgets(qualityTier).maxAmbientParticles);
    if (maxActive <= 0) {
      this.active.fill(0);
      return;
    }

    const safeDt = clampFinite(dt, 0.001, 0.12, 0.016);
    const biomeChanged = biome !== this.activeBiome;
    this.activeBiome = biome;
    const prof = BIOME_PARTICLES[biome] ?? BIOME_PARTICLES.meadow;

    const minX = camX - 28;
    const maxX = camX + viewW + 28;
    const minY = camY - 28;
    const maxY = camY + viewH + 28;

    let liveCount = 0;
    for (let i = 0; i < MAX_AMBIENT; i++) {
      if (i >= maxActive) {
        this.active[i] = 0;
        continue;
      }
      if (biomeChanged && this.active[i]) {
        // Gracefully accelerate old biome particles out instead of snapping all at once
        this.life[i] += safeDt * 2.5;
      }
      if (!this.active[i]) continue;

      this.life[i] += safeDt;
      if (this.life[i] >= this.maxLife[i]) {
        this._spawnSlot(i, biome, camX, camY, viewW, viewH, false);
        liveCount++;
        continue;
      }

      const ph = this.phase[i] + this.life[i] * prof.swayFreq;
      this.px[i] += (this.vx[i] + Math.sin(ph) * prof.swayAmp) * safeDt;
      this.py[i] += this.vy[i] * safeDt;

      // Recycle seamlessly if particle drifted offscreen
      if (this.px[i] < minX || this.px[i] > maxX || this.py[i] < minY || this.py[i] > maxY) {
        this._spawnSlot(i, biome, camX, camY, viewW, viewH, false);
      }
      liveCount++;
    }

    // Seed remaining slots up to budget (pre-aged on initial fill so frame 1 looks natural)
    if (liveCount < maxActive) {
      const toFill = maxActive - liveCount;
      for (let k = 0; k < toFill; k++) {
        const slot = this.spawnCursor % maxActive;
        this.spawnCursor = (this.spawnCursor + 1) % maxActive;
        if (!this.active[slot]) {
          this._spawnSlot(slot, biome, camX, camY, viewW, viewH, liveCount === 0);
        }
      }
    }
  }

  /**
   * Renders crisp 1x1 & 2x2 cross-sparkle ambient pixels and optionally queues tiny Bayer glow pools.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    camX: number,
    camY: number,
    lightCollector?: LightDrawCollector | null,
    qualityTier: GraphicsQualityTier = "high"
  ): void {
    if (!ctx || !Number.isFinite(camX) || !Number.isFinite(camY)) return;
    const budgets = getQualityBudgets(qualityTier);
    const maxActive = Math.min(MAX_AMBIENT, budgets.maxAmbientParticles);
    if (maxActive <= 0) return;

    const ox = Math.round(camX);
    const oy = Math.round(camY);
    const prof = BIOME_PARTICLES[this.activeBiome] ?? BIOME_PARTICLES.meadow;
    const colors = prof.colors;
    const prevFill = ctx.fillStyle;
    const glowStamp =
      lightCollector && qualityTier === "high" && prof.glowTone
        ? getPixelLightStamp(prof.glowTone, 20)
        : null;
    let glowEmitted = 0;

    for (let i = 0; i < maxActive; i++) {
      if (!this.active[i]) continue;
      const t = this.life[i] / Math.max(0.1, this.maxLife[i]);
      // Crisp pixel blink fade-in / fade-out (no blurry fractional alpha flicker)
      if ((t < 0.1 || t > 0.88) && (i & 1) === 0) continue;

      const sx = Math.round(this.px[i] - ox);
      const sy = Math.round(this.py[i] - oy);
      const col = colors[this.colorIdx[i] % colors.length]!;
      const sz = this.size[i];

      if (sz === 2) {
        const pulse = Math.sin(this.phase[i] + this.life[i] * 5.2);
        if (this.luminous[i] && pulse > 0.45) {
          // Crisp 3x3 1px-armed cross-sparkle with white core
          ctx.fillStyle = col;
          ctx.fillRect(sx - 1, sy, 3, 1);
          ctx.fillRect(sx, sy - 1, 1, 3);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(sx, sy, 1, 1);
          if (glowStamp && glowEmitted < 8) {
            lightCollector!.push(glowStamp, sx - 10, sy - 10, 0.16);
            glowEmitted++;
          }
        } else {
          ctx.fillStyle = col;
          ctx.fillRect(sx, sy, 2, 2);
        }
      } else {
        ctx.fillStyle = col;
        ctx.fillRect(sx, sy, 1, 1);
      }
    }

    ctx.fillStyle = prevFill;
  }

  /** Convenience wrapper delegating to `emitWorldLightPools`. */
  emitLightPools(
    collector: LightDrawCollector | null | undefined,
    world: WorldMap | null | undefined,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number,
    qualityTier: GraphicsQualityTier = "high"
  ): void {
    emitWorldLightPools(collector, world, camX, camY, viewW, viewH, time, qualityTier);
  }

  /** Convenience wrapper delegating to `drawBiomeAtmosphereFrame`. */
  drawAtmosphereFrame(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    biome: MapId,
    qualityTier: GraphicsQualityTier = "high"
  ): void {
    drawBiomeAtmosphereFrame(ctx, viewW, viewH, biome, qualityTier);
  }

  dispose(): void {
    this.reset();
    disposeAtmosphereResources();
  }
}

// =========================================================================
// CACHED 64x36 BAYER-DITHERED BIOME CORNER ATMOSPHERE FRAME (ZERO BLUR!)
// =========================================================================

function getBiomeAtmosphereFrameCanvas(biome: MapId): HTMLCanvasElement | null {
  const cached = atmosphereFrameCache.get(biome);
  if (cached && isCanvasDrawable(cached)) return cached;

  const W = 64;
  const H = 36;
  const { canvas, ctx } = createSafeCanvas(W, H);
  if (!ctx || typeof ctx.createImageData !== "function") return null;

  const spec = BIOME_CORNER_TINT[biome] ?? BIOME_CORNER_TINT.meadow;
  const col = hexToU32(spec.hex);
  const cr = col & 255;
  const cg = (col >>> 8) & 255;
  const cb = (col >>> 16) & 255;
  const img = ctx.createImageData(W, H);
  const px = new Uint32Array(img.data.buffer);

  for (let y = 0; y < H; y++) {
    const ny = ((y + 0.5) / H) * 2 - 1;
    const ny2 = ny * ny;
    for (let x = 0; x < W; x++) {
      const nx = ((x + 0.5) / W) * 2 - 1;
      // Keep central playfield 100% crystal clear; apply subtle Bayer dither ONLY near corners
      const r2 = nx * nx * 0.82 + ny2 * 0.92;
      if (r2 < 0.72) continue;
      const edge = Math.min(1, (r2 - 0.72) / 0.95);
      const bVal = bayer(x, y);
      let alphaStep = 0;
      if (edge > 0.65) {
        alphaStep = edge - 0.25 > bVal ? 1.0 : 0.6;
      } else if (edge > 0.2) {
        const u = (edge - 0.2) / 0.45;
        alphaStep = u > bVal ? 0.6 : 0;
      }
      if (alphaStep <= 0) continue;
      const a = Math.min(255, Math.round(255 * spec.maxAlpha * alphaStep));
      px[y * W + x] = rgba(cr, cg, cb, a);
    }
  }
  ctx.putImageData(img, 0, 0);
  atmosphereFrameCache.set(biome, canvas);
  return canvas;
}

/**
 * Draws a cached 64x36 Bayer-dithered biome corner atmosphere tint cleanly scaled with nearest-neighbor.
 * Zero radial gradients, zero per-frame baking, disabled on `"low"` quality tier.
 */
export function drawBiomeAtmosphereFrame(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  biome: MapId,
  qualityTier: GraphicsQualityTier = "high"
): void {
  if (
    !ctx ||
    qualityTier === "low" ||
    !Number.isFinite(viewW) ||
    !Number.isFinite(viewH) ||
    viewW <= 0 ||
    viewH <= 0
  ) {
    return;
  }
  const frame = getBiomeAtmosphereFrameCanvas(biome);
  if (!frame || !isCanvasDrawable(frame)) return;

  const prevSmooth = ctx.imageSmoothingEnabled;
  const prevAlpha = ctx.globalAlpha;
  ctx.imageSmoothingEnabled = false;
  if (qualityTier === "medium") ctx.globalAlpha = prevAlpha * 0.65;
  ctx.drawImage(frame, 0, 0, Math.round(viewW), Math.round(viewH));
  ctx.globalAlpha = prevAlpha;
  ctx.imageSmoothingEnabled = prevSmooth;
}

/** Releases all cached Bayer pixel light stamps and biome atmosphere frame canvases cleanly. */
export function disposeAtmosphereResources(): void {
  for (const cv of lightStampCache.values()) {
    releaseCanvas(cv);
  }
  lightStampCache.clear();
  for (const cv of atmosphereFrameCache.values()) {
    releaseCanvas(cv);
  }
  atmosphereFrameCache.clear();
}
