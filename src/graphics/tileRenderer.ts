import { BIOME_CONFIGS, TILE_SIZE, WORLD_COLS, WORLD_ROWS } from "../data/worldConfig";
import { getExpansionMapPalette } from "../data/maps";
import { hex } from "../vfx/pixelfx/core/color.js";
import {
  createSafeCanvas,
  getQualityBudgets,
  isCanvasDrawable,
  type GraphicsQualityTier,
} from "../vfx/graphicsSafety";
import { DUAL_GRID_FRAME_BY_MASK, dualGridMask, hash2i } from "./pixelCraft";
import { sprites, type TileSet } from "./pixelSprites";
import type { ColorRestorationSystem } from "./colorRestoration";
import type { BiomeId } from "../data/types";
import type { WorldMap } from "../world/worldMap";
import { TileKind } from "../world/worldMap";

let wallShadowStamp: HTMLCanvasElement | null = null;

/**
 * Pre-bakes a crisp 16x4 2-band Bayer-dithered cast shadow beneath south-facing 3/4 walls:
 * 2px solid dark core + 2px alternating pixel-art Bayer penumbra.
 */
function getWallCastShadowStamp(): HTMLCanvasElement | null {
  if (wallShadowStamp && isCanvasDrawable(wallShadowStamp)) return wallShadowStamp;
  const { canvas, ctx } = createSafeCanvas(TILE_SIZE, 4);
  if (!ctx) return null;
  // Row 0-1: crisp 2px shadow core
  ctx.fillStyle = "rgba(7, 9, 18, 0.34)";
  ctx.fillRect(0, 0, TILE_SIZE, 2);
  // Row 2-3: 2px Bayer checkerboard dithered penumbra
  ctx.fillStyle = "rgba(7, 9, 18, 0.22)";
  for (let x = 0; x < TILE_SIZE; x += 2) {
    ctx.fillRect(x, 2, 1, 1);
  }
  ctx.fillStyle = "rgba(7, 9, 18, 0.14)";
  for (let x = 1; x < TILE_SIZE; x += 2) {
    ctx.fillRect(x, 3, 1, 1);
  }
  wallShadowStamp = canvas;
  return wallShadowStamp;
}

/**
 * Viewport-culled 16-bit Tilemap Renderer powered by SpriteCook 15-piece Dual-Grid autotiling
 * for smooth organic roads, riverbanks, lava channels, and 3/4 connected stone walls,
 * Bayer-dithered wall cast shadows, quality-gated zero-alloc animated micro-overlays,
 * and live 160x160 overview bitmap cache for Minimap and World Map.
 */
export class TileRenderer {
  readonly overviewCanvas: HTMLCanvasElement;
  private overviewCtx: CanvasRenderingContext2D | null;
  private overviewImg: ImageData | null;
  private overviewU32: Uint32Array | null;
  private qualityTier: GraphicsQualityTier = "high";

  constructor() {
    const { canvas, ctx } = createSafeCanvas(WORLD_COLS, WORLD_ROWS);
    this.overviewCanvas = canvas;
    this.overviewCtx = ctx;
    if (ctx && typeof ctx.createImageData === "function") {
      const img = ctx.createImageData(WORLD_COLS, WORLD_ROWS);
      this.overviewImg = img;
      this.overviewU32 = new Uint32Array(img.data.buffer);
    } else {
      this.overviewImg = null;
      this.overviewU32 = null;
    }
  }

  setQualityTier(tier: GraphicsQualityTier): void {
    this.qualityTier = tier;
  }

  getQualityTier(): GraphicsQualityTier {
    return this.qualityTier;
  }

  private _tileAt(world: WorldMap, tx: number, ty: number): TileKind {
    if (tx < 0 || ty < 0 || tx >= WORLD_COLS || ty >= WORLD_ROWS) return TileKind.Wall;
    return world.tiles[ty * WORLD_COLS + tx];
  }

  private _tileSet(
    world: WorldMap,
    colorSys: ColorRestorationSystem,
    biome: BiomeId,
    index: number,
    restored = colorSys.restoredGrid[index] === 1
  ): TileSet {
    if (world.mapId) {
      return restored
        ? sprites.expansionTilesRestored[world.mapId]
        : sprites.expansionTilesBleached[world.mapId];
    }
    return restored ? sprites.tilesRestored[biome] : sprites.tilesBleached[biome];
  }

  private _isBridgeOver(world: WorldMap, tx: number, ty: number, liquid: TileKind.Water | TileKind.Lava): boolean {
    return (
      this._tileAt(world, tx - 1, ty) === liquid ||
      this._tileAt(world, tx + 1, ty) === liquid ||
      this._tileAt(world, tx, ty - 1) === liquid ||
      this._tileAt(world, tx, ty + 1) === liquid
    );
  }

  private _isRestoredCell(restoredGrid: Uint8Array, tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= WORLD_COLS || ty >= WORLD_ROWS) return false;
    return restoredGrid[ty * WORLD_COLS + tx] === 1;
  }

  private _isFullyRestored(restoredGrid: Uint8Array, tx: number, ty: number): boolean {
    if (tx <= 0 || ty <= 0 || tx >= WORLD_COLS - 1 || ty >= WORLD_ROWS - 1) return false;
    const row = ty * WORLD_COLS + tx;
    return (
      restoredGrid[row] === 1 &&
      restoredGrid[row - 1] === 1 &&
      restoredGrid[row + 1] === 1 &&
      restoredGrid[row - WORLD_COLS] === 1 &&
      restoredGrid[row + WORLD_COLS] === 1 &&
      restoredGrid[row - WORLD_COLS - 1] === 1 &&
      restoredGrid[row - WORLD_COLS + 1] === 1 &&
      restoredGrid[row + WORLD_COLS - 1] === 1 &&
      restoredGrid[row + WORLD_COLS + 1] === 1
    );
  }

  private _pickCornerTileSet(
    world: WorldMap,
    colorSys: ColorRestorationSystem,
    tx: number,
    ty: number,
    tl: boolean,
    tr: boolean,
    bl: boolean,
    br: boolean
  ): TileSet {
    let sx = tx;
    let sy = ty;
    if (br) {
      sx = tx;
      sy = ty;
    } else if (bl) {
      sx = tx - 1;
      sy = ty;
    } else if (tr) {
      sx = tx;
      sy = ty - 1;
    } else if (tl) {
      sx = tx - 1;
      sy = ty - 1;
    }
    sx = Math.max(0, Math.min(WORLD_COLS - 1, sx));
    sy = Math.max(0, Math.min(WORLD_ROWS - 1, sy));
    const idx = sy * WORLD_COLS + sx;
    const biome = world.biomes[idx];
    return this._tileSet(world, colorSys, biome, idx);
  }

  /** Renders strictly tiles inside [camX..camX+viewW, camY..camY+viewH] (Viewport Culling). */
  drawVisibleGround(
    ctx: CanvasRenderingContext2D,
    world: WorldMap,
    colorSys: ColorRestorationSystem,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    time: number
  ) {
    if (
      !ctx ||
      !Number.isFinite(camX) ||
      !Number.isFinite(camY) ||
      !Number.isFinite(viewW) ||
      !Number.isFinite(viewH) ||
      viewW <= 0 ||
      viewH <= 0
    ) {
      return;
    }
    const safeTime = Number.isFinite(time) ? time : 0;
    const ox = Math.round(camX);
    const oy = Math.round(camY);
    const ts = TILE_SIZE;
    const half = ts >> 1;
    const tx0 = Math.max(0, Math.floor(ox / ts));
    const tx1 = Math.min(WORLD_COLS - 1, Math.floor((ox + viewW) / ts) + 1);
    const ty0 = Math.max(0, Math.floor(oy / ts));
    const ty1 = Math.min(WORLD_ROWS - 1, Math.floor((oy + viewH) / ts) + 1);
    const waterFrame = Math.floor(safeTime * 2.2) & 3;
    const lavaFrame = Math.floor(safeTime * 1.8) & 3;
    const restoredGrid = colorSys.restoredGrid;
    const tiles = world.tiles;

    // PASS 1: Base seamless 4-variant ground.
    // Along the Restored-vs-Bleached frontier, draw Bleached base first so Pass 2a can paint
    // a smooth SpriteCook Dual-Grid 15-piece Restored terrain overlay cleanly over it!
    // INVARIANT: The very first ctx.drawImage call MUST directly draw set.grounds[vIdx].
    for (let ty = ty0; ty <= ty1; ty++) {
      const py = ty * ts - oy;
      const rowBase = ty * WORLD_COLS;
      for (let tx = tx0; tx <= tx1; tx++) {
        const px = tx * ts - ox;
        const idx = rowBase + tx;
        const biome = world.biomes[idx];
        const set = this._tileSet(world, colorSys, biome, idx, this._isFullyRestored(restoredGrid, tx, ty));
        const baseVar = world.variants[idx];
        const vIdx = baseVar === 0 && ((tx * 7 + ty * 13) & 3) === 0 ? 3 : baseVar;
        const groundImg = set.grounds[vIdx] ?? set.grounds[0];
        if (isCanvasDrawable(groundImg)) {
          ctx.drawImage(groundImg, px, py);
        }
      }
    }

    // PASS 2: SpriteCook 15-piece Dual-Grid overlays (shifted by -8,-8 around tile corners)
    const dgX0 = Math.max(0, tx0);
    const dgX1 = Math.min(WORLD_COLS, tx1 + 1);
    const dgY0 = Math.max(0, ty0);
    const dgY1 = Math.min(WORLD_ROWS, ty1 + 1);

    for (let ty = dgY0; ty <= dgY1; ty++) {
      const py = ty * ts - half - oy;
      const rowIdx = ty * WORLD_COLS;
      const prevRowIdx = rowIdx - WORLD_COLS;
      const yInBounds = ty > 0 && ty < WORLD_ROWS;

      for (let tx = dgX0; tx <= dgX1; tx++) {
        const px = tx * ts - half - ox;
        const inBounds = yInBounds && tx > 0 && tx < WORLD_COLS;

        // 2a. Smooth Restored-over-Bleached Ground Frontier (zero square stair-stepping!)
        const cTL = inBounds ? restoredGrid[prevRowIdx + tx - 1] === 1 : this._isRestoredCell(restoredGrid, tx - 1, ty - 1);
        const cTR = inBounds ? restoredGrid[prevRowIdx + tx] === 1 : this._isRestoredCell(restoredGrid, tx, ty - 1);
        const cBL = inBounds ? restoredGrid[rowIdx + tx - 1] === 1 : this._isRestoredCell(restoredGrid, tx - 1, ty);
        const cBR = inBounds ? restoredGrid[rowIdx + tx] === 1 : this._isRestoredCell(restoredGrid, tx, ty);
        if (cTL || cTR || cBL || cBR) {
          const cMask = dualGridMask(cTL, cTR, cBL, cBR);
          if (cMask < 15) {
            const frame = DUAL_GRID_FRAME_BY_MASK[cMask];
            const set = this._pickCornerTileSet(world, colorSys, tx, ty, cTL, cTR, cBL, cBR);
            if (isCanvasDrawable(set.groundDual)) {
              ctx.drawImage(set.groundDual, (frame & 3) * ts, (frame >> 2) * ts, ts, ts, px, py, ts, ts);
            }
          } else if (
            !this._isFullyRestored(restoredGrid, tx - 1, ty - 1) ||
            !this._isFullyRestored(restoredGrid, tx, ty - 1) ||
            !this._isFullyRestored(restoredGrid, tx - 1, ty) ||
            !this._isFullyRestored(restoredGrid, tx, ty)
          ) {
            const frame = DUAL_GRID_FRAME_BY_MASK[15];
            const set = this._pickCornerTileSet(world, colorSys, tx, ty, true, true, true, true);
            if (isCanvasDrawable(set.groundDual)) {
              ctx.drawImage(set.groundDual, (frame & 3) * ts, (frame >> 2) * ts, ts, ts, px, py, ts, ts);
            }
          }
        }

        // Fast-skip 2b/2c/2d overlays unless any corner tile is Road, Bridge, Water, or Lava
        const tTL = inBounds ? tiles[prevRowIdx + tx - 1] : this._tileAt(world, tx - 1, ty - 1);
        const tTR = inBounds ? tiles[prevRowIdx + tx] : this._tileAt(world, tx, ty - 1);
        const tBL = inBounds ? tiles[rowIdx + tx - 1] : this._tileAt(world, tx - 1, ty);
        const tBR = inBounds ? tiles[rowIdx + tx] : this._tileAt(world, tx, ty);

        const hasBridge =
          tTL === TileKind.Bridge || tTR === TileKind.Bridge || tBL === TileKind.Bridge || tBR === TileKind.Bridge;

        // 2b. Calm Flagstone Roads (smooth organic rounded curbs, zero grid seams!)
        if (
          hasBridge ||
          tTL === TileKind.Road ||
          tTR === TileKind.Road ||
          tBL === TileKind.Road ||
          tBR === TileKind.Road
        ) {
          const rTL = tTL === TileKind.Road || tTL === TileKind.Bridge;
          const rTR = tTR === TileKind.Road || tTR === TileKind.Bridge;
          const rBL = tBL === TileKind.Road || tBL === TileKind.Bridge;
          const rBR = tBR === TileKind.Road || tBR === TileKind.Bridge;
          const rMask = dualGridMask(rTL, rTR, rBL, rBR);
          if (rMask > 0) {
            const frame = DUAL_GRID_FRAME_BY_MASK[rMask];
            const set = this._pickCornerTileSet(world, colorSys, tx, ty, rTL, rTR, rBL, rBR);
            if (isCanvasDrawable(set.roadDual)) {
              ctx.drawImage(set.roadDual, (frame & 3) * ts, (frame >> 2) * ts, ts, ts, px, py, ts, ts);
            }
          }
        }

        // 2c. Animated Water Rivers & Banks (4-frame gentle drift)
        if (
          hasBridge ||
          tTL === TileKind.Water ||
          tTR === TileKind.Water ||
          tBL === TileKind.Water ||
          tBR === TileKind.Water
        ) {
          const wTL = tTL === TileKind.Water || (tTL === TileKind.Bridge && this._isBridgeOver(world, tx - 1, ty - 1, TileKind.Water));
          const wTR = tTR === TileKind.Water || (tTR === TileKind.Bridge && this._isBridgeOver(world, tx, ty - 1, TileKind.Water));
          const wBL = tBL === TileKind.Water || (tBL === TileKind.Bridge && this._isBridgeOver(world, tx - 1, ty, TileKind.Water));
          const wBR = tBR === TileKind.Water || (tBR === TileKind.Bridge && this._isBridgeOver(world, tx, ty, TileKind.Water));
          const wMask = dualGridMask(wTL, wTR, wBL, wBR);
          if (wMask > 0) {
            const frame = DUAL_GRID_FRAME_BY_MASK[wMask];
            const set = this._pickCornerTileSet(world, colorSys, tx, ty, wTL, wTR, wBL, wBR);
            const waterAtlas = set.waterDual[waterFrame];
            if (isCanvasDrawable(waterAtlas)) {
              ctx.drawImage(waterAtlas, (frame & 3) * ts, (frame >> 2) * ts, ts, ts, px, py, ts, ts);
            }
          }
        }

        // 2d. Animated Molten Lava Channels & Obsidian Banks
        if (
          hasBridge ||
          tTL === TileKind.Lava ||
          tTR === TileKind.Lava ||
          tBL === TileKind.Lava ||
          tBR === TileKind.Lava
        ) {
          const lTL = tTL === TileKind.Lava || (tTL === TileKind.Bridge && this._isBridgeOver(world, tx - 1, ty - 1, TileKind.Lava));
          const lTR = tTR === TileKind.Lava || (tTR === TileKind.Bridge && this._isBridgeOver(world, tx, ty - 1, TileKind.Lava));
          const lBL = tBL === TileKind.Lava || (tBL === TileKind.Bridge && this._isBridgeOver(world, tx - 1, ty, TileKind.Lava));
          const lBR = tBR === TileKind.Lava || (tBR === TileKind.Bridge && this._isBridgeOver(world, tx, ty, TileKind.Lava));
          const lMask = dualGridMask(lTL, lTR, lBL, lBR);
          if (lMask > 0) {
            const frame = DUAL_GRID_FRAME_BY_MASK[lMask];
            const set = this._pickCornerTileSet(world, colorSys, tx, ty, lTL, lTR, lBL, lBR);
            const lavaAtlas = set.lavaDual[lavaFrame];
            if (isCanvasDrawable(lavaAtlas)) {
              ctx.drawImage(lavaAtlas, (frame & 3) * ts, (frame >> 2) * ts, ts, ts, px, py, ts, ts);
            }
          }
        }
      }
    }

    // PASS 3: Architectural Bridges & 3/4 Connected Stone Walls + 2-Band Bayer Cast Shadows
    const wallShadow = getWallCastShadowStamp();
    for (let ty = ty0; ty <= ty1; ty++) {
      const py = ty * ts - oy;
      for (let tx = tx0; tx <= tx1; tx++) {
        const px = tx * ts - ox;
        const idx = ty * WORLD_COLS + tx;
        const tile = tiles[idx];
        if (tile !== TileKind.Bridge && tile !== TileKind.Wall) continue;

        const biome = world.biomes[idx];
        const set = this._tileSet(world, colorSys, biome, idx);

        if (tile === TileKind.Bridge) {
          const verticalLiquid =
            this._tileAt(world, tx, ty - 1) === TileKind.Water ||
            this._tileAt(world, tx, ty + 1) === TileKind.Water ||
            this._tileAt(world, tx, ty - 1) === TileKind.Lava ||
            this._tileAt(world, tx, ty + 1) === TileKind.Lava;
          const bridgeImg = verticalLiquid ? set.bridgeH : set.bridgeV;
          if (isCanvasDrawable(bridgeImg)) {
            ctx.drawImage(bridgeImg, px, py);
          }
        } else if (tile === TileKind.Wall) {
          const wallSouth = this._tileAt(world, tx, ty + 1) === TileKind.Wall;
          const wallEast = this._tileAt(world, tx + 1, ty) === TileKind.Wall;
          const wallWest = this._tileAt(world, tx - 1, ty) === TileKind.Wall;
          if (!wallSouth) {
            // Crisp 2-band Bayer-dithered cast shadow (2px core + 2px dithered penumbra)
            if (wallShadow && isCanvasDrawable(wallShadow)) {
              ctx.drawImage(wallShadow, px, py + ts);
            } else {
              ctx.fillStyle = "rgba(7, 9, 18, 0.34)";
              ctx.fillRect(px, py + ts, ts, 2);
              ctx.fillStyle = "rgba(7, 9, 18, 0.16)";
              ctx.fillRect(px, py + ts + 2, ts, 2);
            }
            if (isCanvasDrawable(set.wallFront)) ctx.drawImage(set.wallFront, px, py);
          } else if (!wallEast && !wallWest) {
            if (isCanvasDrawable(set.wallVert)) ctx.drawImage(set.wallVert, px, py);
          } else {
            if (isCanvasDrawable(set.wallTop)) ctx.drawImage(set.wallTop, px, py);
          }
        }
      }
    }

    // PASS 4: Quality-gated, deterministic zero-allocation animated pixel micro-overlays
    const budgets = getQualityBudgets(this.qualityTier);
    if (budgets.floraAnimHz <= 0) return;

    const floraTick = Math.floor(safeTime * budgets.floraAnimHz);
    const glintTick = Math.floor(safeTime * Math.max(1, budgets.floraAnimHz * 0.75));
    const mapId = world.mapId;
    const prevFill = ctx.fillStyle;

    for (let ty = ty0; ty <= ty1; ty++) {
      const py = ty * ts - oy;
      const rowBase = ty * WORLD_COLS;
      for (let tx = tx0; tx <= tx1; tx++) {
        const idx = rowBase + tx;
        const tile = tiles[idx];
        const h = hash2i(tx, ty, 733);
        const px = tx * ts - ox;

        if (tile === TileKind.Water) {
          // Shimmering water caustic / shoreline glints
          if (h < 0.28) {
            const phase = (glintTick + ((tx * 3 + ty * 5) & 7)) & 7;
            if (phase === 0 || phase === 1) {
              const gx = px + 3 + ((tx * 5 + ty * 3) & 7);
              const gy = py + 4 + ((tx * 7 + ty * 11) & 7);
              ctx.fillStyle = phase === 0 ? "#eaffff" : "#78f0ff";
              ctx.fillRect(gx, gy, phase === 0 ? 3 : 2, 1);
              if (phase === 0) ctx.fillRect(gx + 1, gy - 1, 1, 1);
            }
          }
          continue;
        }

        if (tile === TileKind.Lava) {
          // Pulsing molten crust ember cracks & simmering bubbles
          if (h < 0.3) {
            const phase = (glintTick + ((tx * 7 + ty * 3) & 7)) & 7;
            if (phase <= 2) {
              const gx = px + 3 + ((tx * 11 + ty * 5) & 7);
              const gy = py + 3 + ((tx * 3 + ty * 7) & 7);
              ctx.fillStyle = phase === 1 ? "#fff4b3" : "#ffaa33";
              ctx.fillRect(gx, gy, phase === 1 ? 2 : 1, 1);
              if (phase === 1) ctx.fillRect(gx, gy + 1, 1, 1);
            }
          }
          continue;
        }

        if (tile !== TileKind.Ground || restoredGrid[idx] !== 1) continue;

        const biome = world.biomes[idx];
        if (mapId === "beach") {
          // Warm coastal sand / shell glints
          if (h < 0.14 && ((glintTick + tx + ty * 2) & 7) === 0) {
            ctx.fillStyle = "#fff8dc";
            ctx.fillRect(px + 4 + ((tx * 5) & 7), py + 5 + ((ty * 7) & 7), 2, 1);
          }
        } else if (biome === "meadow" || biome === "town") {
          // 2-frame wind-swaying 3px grass blades & swaying wildflowers
          if (h < 0.22) {
            const sway = ((floraTick + (tx >> 1) + (ty >> 2)) & 3) >= 2 ? 1 : 0;
            const bx = px + 3 + ((tx * 5 + ty * 7) & 7);
            const by = py + 9 + ((tx * 3 + ty * 11) & 3);
            const isMarsh = mapId === "marsh";
            ctx.fillStyle = isMarsh ? "#4f873f" : "#369454";
            ctx.fillRect(bx, by, 1, 1);
            ctx.fillRect(bx + sway, by - 1, 1, 1);
            ctx.fillStyle = isMarsh ? "#a1c85b" : "#80e66e";
            ctx.fillRect(bx + sway, by - 2, 1, 1);
            if (world.variants[idx] === 2) {
              ctx.fillStyle = isMarsh ? "#e5c95a" : biome === "town" ? "#ff7eb6" : "#ffdd55";
              ctx.fillRect(bx + sway + 1, by - 2, 1, 1);
            }
          }
        } else if (biome === "quartz") {
          // Glinting quartz / ice-cavern crystal tips
          if (h < 0.18) {
            const phase = (glintTick + ((tx * 5 + ty * 9) & 7)) & 7;
            if (phase === 0 || phase === 4) {
              const gx = px + 4 + ((tx * 3 + ty * 5) & 7);
              const gy = py + 4 + ((tx * 7 + ty * 3) & 7);
              ctx.fillStyle = mapId === "ice_cave" ? "#ffffff" : phase === 0 ? "#ffffff" : "#8efcff";
              ctx.fillRect(gx, gy, 1, 1);
              if (phase === 0) {
                ctx.fillRect(gx - 1, gy, 3, 1);
                ctx.fillRect(gx, gy - 1, 1, 3);
              }
            }
          }
        } else if (biome === "amber") {
          // Pulsing lava / amber ground ember cracks
          if (h < 0.18) {
            const phase = (glintTick + ((tx * 3 + ty * 7) & 7)) & 7;
            if (phase <= 2) {
              const gx = px + 4 + ((tx * 7 + ty * 5) & 7);
              const gy = py + 5 + ((tx * 5 + ty * 9) & 7);
              ctx.fillStyle = phase === 1 ? "#ffe66b" : "#ff6633";
              ctx.fillRect(gx, gy, 2, 1);
            }
          }
        } else if (biome === "ruins") {
          // Shimmering arcane rune floor glints
          if (h < 0.14) {
            const phase = (glintTick + ((tx * 9 + ty * 5) & 7)) & 7;
            if (phase === 0 || phase === 3) {
              const gx = px + 4 + ((tx * 5 + ty * 3) & 7);
              const gy = py + 4 + ((tx * 3 + ty * 7) & 7);
              ctx.fillStyle = phase === 0 ? "#78f9ff" : "#ff69e8";
              ctx.fillRect(gx, gy, 1, 1);
            }
          }
        }
      }
    }

    // Active color-restoration frontier sparkles along expanding waves (zero-alloc, zero Math.hypot)
    const waves = colorSys.waves;
    if (waves.length > 0) {
      const sparkStep = this.qualityTier === "high" ? 28 : 16;
      const rotOff = safeTime * 1.4;
      for (let wi = 0; wi < waves.length; wi++) {
        const w = waves[wi]!;
        if (!Number.isFinite(w.wx) || !Number.isFinite(w.wy) || !Number.isFinite(w.r) || w.r <= 4) continue;
        // Quick viewport AABB reject
        if (
          w.wx + w.r < ox - 12 ||
          w.wx - w.r > ox + viewW + 12 ||
          w.wy + w.r < oy - 12 ||
          w.wy - w.r > oy + viewH + 12
        ) {
          continue;
        }
        const invStep = (Math.PI * 2) / sparkStep;
        for (let si = 0; si < sparkStep; si++) {
          const ang = si * invStep + rotOff * ((si & 1) === 0 ? 1 : -0.6);
          const jitterR = w.r + (((si + floraTick) & 3) - 1.5) * 2.5;
          const sx = Math.round(w.wx + Math.cos(ang) * jitterR - ox);
          const sy = Math.round(w.wy + Math.sin(ang) * jitterR - oy);
          if (sx < -2 || sy < -2 || sx > viewW + 2 || sy > viewH + 2) continue;
          const kind = (si + floraTick) % 3;
          ctx.fillStyle = kind === 0 ? "#ffffff" : kind === 1 ? "#5ef2ff" : "#ffe066";
          ctx.fillRect(sx, sy, 1, 1);
          if (kind === 0) {
            ctx.fillRect(sx - 1, sy, 3, 1);
            ctx.fillRect(sx, sy - 1, 1, 3);
          }
        }
      }
    }

    ctx.fillStyle = prevFill;
  }

  /** Rebuilds the 160x160 overview bitmap whenever color restoration updates. */
  syncOverviewMap(world: WorldMap, colorSys: ColorRestorationSystem) {
    if (!colorSys.dirtyMapPixels) return;
    colorSys.dirtyMapPixels = false;
    if (!this.overviewCtx || !this.overviewImg || !this.overviewU32) return;

    const u32 = this.overviewU32;
    for (let i = 0; i < WORLD_COLS * WORLD_ROWS; i++) {
      const biome = world.biomes[i];
      const tile = world.tiles[i];
      const restored = colorSys.restoredGrid[i] === 1;
      const cfg = BIOME_CONFIGS[biome];
      const pal = world.mapId ? getExpansionMapPalette(world.mapId, restored) : restored ? cfg.restored : cfg.bleached;

      let colorHex = world.mapId
        ? restored ? pal.groundA : pal.groundB
        : restored ? cfg.mapColorRestored : cfg.mapColorBleached;
      if (tile === TileKind.Road || tile === TileKind.Bridge) colorHex = pal.road;
      else if (tile === TileKind.Wall) colorHex = pal.wallDark;
      else if (tile === TileKind.Water) colorHex = pal.waterB;
      else if (tile === TileKind.Lava) colorHex = pal.lavaB;
      u32[i] = hex(colorHex);
    }

    this.overviewCtx.putImageData(this.overviewImg, 0, 0);
  }
}
