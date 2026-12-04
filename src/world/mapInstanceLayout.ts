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
  dungeon_sanctum: 5503,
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
      } else if (mapId === "dungeon_sanctum") {
        tiles[index] = TileKind.Wall;
      }
    }
  }

  const carveRect = (x0: number, y0: number, x1: number, y1: number, kind: TileKind) => {
    for (let ty = Math.max(2, y0); ty <= Math.min(WORLD_ROWS - 3, y1); ty++) {
      for (let tx = Math.max(2, x0); tx <= Math.min(WORLD_COLS - 3, x1); tx++) {
        tiles[ty * WORLD_COLS + tx] = kind;
      }
    }
  };

  if (mapId === "dungeon_sanctum") {
    // 5-Chamber Procedural Sanctum Trial Layout + 7-tile Wide Corridors
    // Chamber 1: Safe Entrance Plaza (covers dungeon_to_town (80,8), wp_dungeon_entrance (80,10), Orin (84,12), spawn (80,14))
    carveRect(66, 6, 94, 24, TileKind.Ground);
    carveRect(77, 7, 83, 24, TileKind.Road);
    // Corridor North -> Central Hall
    carveRect(77, 25, 83, 53, TileKind.Road);
    // Chamber 2: West Trial Wing (covers sanctum_prism_vein (42,52))
    carveRect(28, 38, 56, 68, TileKind.Ground);
    carveRect(57, 54, 65, 62, TileKind.Road);
    // Chamber 3: Central Crucible Hall
    carveRect(64, 54, 96, 86, TileKind.Ground);
    carveRect(76, 54, 84, 86, TileKind.Road);
    // Chamber 4: East Shadow Gallery (covers sanctum_void_crystal (118,88))
    carveRect(104, 72, 132, 102, TileKind.Ground);
    carveRect(97, 76, 103, 84, TileKind.Road);
    // Corridor Central -> Apex Arena
    carveRect(77, 87, 83, 113, TileKind.Road);
    // Chamber 5: Sanctum Apex Arena (covers wp_dungeon_heart (80,128) & dungeon_sanctum_reliquary (80,136))
    carveRect(60, 114, 100, 146, TileKind.Ground);
    carveRect(76, 114, 84, 138, TileKind.Road);
    // Decorative corner water pools strictly clear of POIs/corridors in Central Hall
    carveRect(66, 56, 69, 59, TileKind.Water);
    carveRect(91, 81, 94, 84, TileKind.Water);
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
  if (mapId === "dungeon_sanctum") {
    // Keep Entrance Plaza (80, 8..16) & Orin (84, 12) completely walkable without overriding Road/Ground aesthetics
    clearRadius(84, 12, 3);
  }
  for (const point of [...definition.waypoints, ...definition.mines, ...definition.chests]) {
    clearRadius(point.tx, point.ty, 3);
    if (mapId !== "dungeon_sanctum") {
      clearPath(definition.spawnPoint.tx, definition.spawnPoint.ty, point.tx, point.ty);
    }
  }
  for (const portal of definition.portals) {
    const ptx = Math.floor(portal.x / TILE_SIZE);
    const pty = Math.floor(portal.y / TILE_SIZE);
    clearRadius(ptx, pty, 3);
    if (mapId !== "dungeon_sanctum") {
      clearPath(definition.spawnPoint.tx, definition.spawnPoint.ty, ptx, pty);
    }
    if (pty <= 10) {
      for (let ty = 2; ty <= 10; ty++) clearRadius(ptx, ty, 2);
    }
  }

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
