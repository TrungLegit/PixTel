import { EXPANSION_MAPS } from "../data/maps";
import type { BiomeId, ExpansionMapId, MapId } from "../data/types";
import { TILE_SIZE, WORLD_COLS, WORLD_ROWS } from "../data/worldConfig";
import { TileKind } from "./tileKind";

export interface MapInstanceLayout {
  mapId: ExpansionMapId;
  columns: number;
  rows: number;
  tileSize: number;
  tiles: Uint8Array;
  variants: Uint8Array;
  biome: BiomeId;
  spawnPoint: { tx: number; ty: number };
  portals: { id: string; toMapId: MapId; x: number; y: number; minLevel: number }[];
  waypointIds: string[];
  mineIds: string[];
  chestIds: string[];
}

function hash2(x: number, y: number, seed: number): number {
  let value = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  value = (value ^ (value >> 13)) * 1274126177;
  return ((value ^ (value >> 16)) >>> 0) / 4294967296;
}

const MAP_SEEDS: Record<ExpansionMapId, number> = {
  marsh: 1103,
  beach: 2207,
  ice_cave: 3301,
  volcano: 4409,
};

function insideCircle(tx: number, ty: number, cx: number, cy: number, radius: number): boolean {
  const dx = tx - cx;
  const dy = ty - cy;
  return dx * dx + dy * dy <= radius * radius;
}

export function generateMapInstanceLayout(mapId: ExpansionMapId): MapInstanceLayout {
  const definition = EXPANSION_MAPS[mapId];
  const tiles = new Uint8Array(WORLD_COLS * WORLD_ROWS);
  const variants = new Uint8Array(tiles.length);
  const portalCorridorX = Math.floor(definition.portals[0].x / TILE_SIZE);
  const seed = MAP_SEEDS[mapId];

  for (let ty = 0; ty < WORLD_ROWS; ty++) {
    for (let tx = 0; tx < WORLD_COLS; tx++) {
      const index = ty * WORLD_COLS + tx;
      const edge = tx <= 1 || ty <= 1 || tx >= WORLD_COLS - 2 || ty >= WORLD_ROWS - 2;
      variants[index] = Math.floor(hash2(tx, ty, seed) * 3);
      if (edge) {
        tiles[index] = TileKind.Wall;
        continue;
      }

      const noise = hash2(Math.floor(tx / 5), Math.floor(ty / 5), seed + 997);
      if (mapId === "marsh") {
        const channelX = 34 + Math.round(Math.sin(ty * 0.1) * 8);
        const channelY = 108 + Math.round(Math.cos(tx * 0.08) * 7);
        if (Math.abs(tx - channelX) <= 2 || Math.abs(ty - channelY) <= 1 || noise > 0.94) {
          tiles[index] = TileKind.Water;
        }
      } else if (mapId === "beach") {
        const coastX = 112 + Math.round(Math.sin(ty * 0.075) * 9);
        if (tx >= coastX || (noise > 0.965 && tx > 72)) tiles[index] = TileKind.Water;
      } else if (mapId === "ice_cave") {
        if (noise > 0.79) tiles[index] = TileKind.Wall;
      } else if (mapId === "volcano") {
        const craterX = 112 + Math.round(Math.sin(ty * 0.09) * 7);
        const craterY = 48 + Math.round(Math.cos(tx * 0.08) * 6);
        if (insideCircle(tx, ty, 80, 52, 13) || Math.abs(tx - craterX) <= 2 || Math.abs(ty - craterY) <= 1) {
          tiles[index] = TileKind.Lava;
        }
      }
    }
  }

  const clearRadius = (tx: number, ty: number, radius: number) => {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (insideCircle(tx + dx, ty + dy, tx, ty, radius)) {
          const x = tx + dx;
          const y = ty + dy;
          if (x > 1 && y > 1 && x < WORLD_COLS - 2 && y < WORLD_ROWS - 2) {
            tiles[y * WORLD_COLS + x] = TileKind.Ground;
          }
        }
      }
    }
  };
  const clearPath = (x0: number, y0: number, x1: number, y1: number) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let step = 0; step <= steps; step++) {
      const tx = Math.round(x0 + ((x1 - x0) * step) / steps);
      const ty = Math.round(y0 + ((y1 - y0) * step) / steps);
      clearRadius(tx, ty, 1);
    }
  };
  clearRadius(definition.spawnPoint.tx, definition.spawnPoint.ty, 5);
  for (const point of [...definition.waypoints, ...definition.mines, ...definition.chests]) {
    clearRadius(point.tx, point.ty, 3);
    clearPath(definition.spawnPoint.tx, definition.spawnPoint.ty, point.tx, point.ty);
  }
  clearPath(definition.spawnPoint.tx, definition.spawnPoint.ty, portalCorridorX, 8);
  for (let ty = 2; ty <= 10; ty++) clearRadius(portalCorridorX, ty, 2);

  return {
    mapId,
    columns: WORLD_COLS,
    rows: WORLD_ROWS,
    tileSize: TILE_SIZE,
    tiles,
    variants,
    biome: definition.biome,
    spawnPoint: definition.spawnPoint,
    portals: definition.portals,
    waypointIds: definition.waypointIds,
    mineIds: definition.mineIds,
    chestIds: definition.chestIds,
  };
}
