import { MAP_REGISTRY } from "../data/maps";
import {
  CLASS_ALTAR_POS,
  GACHA_ALTAR_POS,
  STORAGE_CHEST_POS,
  TILE_SIZE,
  TOWN_BOUNDS,
  TOWN_NPCS,
  TOWN_OUTSKIRTS_BOUNDS,
  WAYPOINTS,
  WORLD_CAMPS,
  WORLD_COLS,
  WORLD_H,
  WORLD_RESOURCES,
  WORLD_ROWS,
  WORLD_W,
  getBiomeAtTile,
} from "../data/worldConfig";
import { LORE_TABLETS } from "../data/lore";
import type { BiomeId, ExpansionMapId } from "../data/types";
import { generateMapInstanceLayout } from "./mapInstanceLayout";
import { generateTutorialDojoLayout } from "./tutorialDojoMap";
import { TileKind } from "./tileKind";

export { TileKind } from "./tileKind";

export interface WorldProp {
  id: number;
  kind: "tree" | "rock" | "pillar";
  biome: BiomeId;
  x: number; // world center x
  y: number; // world foot y
  radius: number;
}

export interface WorldBuilding {
  id: string;
  kind: "elderHouse" | "forgeHouse" | "shopHouse" | "classAltar";
  label: string;
  x: number; // world center x
  y: number; // world foot y
  halfW: number;
  halfH: number;
}

function hash2(x: number, y: number, seed = 1337): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

/**
 * Deterministic 160x160 seamless Open-World map with:
 * - Origin Town (walled safe zone, 4 gates, central plaza, 3 buildings + Class Altar)
 * - 4 surrounding biomes (Meadow NW, Quartz NE, Amber SW, Ruins SE)
 * - Roads linking town to all waypoints & boss arenas, rivers/lava with bridges
 * - Chunk-indexed static props for fast O(1) collision & viewport culling
 */
export class WorldMap {
  readonly mapId: ExpansionMapId | null;
  readonly isTutorialDojo: boolean;
  readonly cols = WORLD_COLS;
  readonly rows = WORLD_ROWS;
  readonly tiles = new Uint8Array(WORLD_COLS * WORLD_ROWS);
  readonly biomes: BiomeId[] = new Array(WORLD_COLS * WORLD_ROWS);
  readonly variants = new Uint8Array(WORLD_COLS * WORLD_ROWS);
  readonly props: WorldProp[] = [];
  readonly buildings: WorldBuilding[] = [];

  private propChunks = new Map<number, WorldProp[]>();
  private readonly chunkTiles = 16;
  private readonly _visiblePropsScratch: WorldProp[] = [];

  static createTutorialDojo(): WorldMap {
    return new WorldMap(undefined, true);
  }

  constructor(mapId?: ExpansionMapId, isTutorialDojo = false) {
    this.mapId = mapId ?? null;
    this.isTutorialDojo = isTutorialDojo;
    if (isTutorialDojo) {
      const layout = generateTutorialDojoLayout();
      this.tiles.set(layout.tiles);
      this.biomes.fill(layout.biome);
      this.variants.set(layout.variants);
    } else if (mapId) {
      const layout = generateMapInstanceLayout(mapId);
      this.tiles.set(layout.tiles);
      this.biomes.fill(layout.biome);
      this.variants.set(layout.variants);
    } else {
      this._generate();
    }
  }

  private _idx(tx: number, ty: number) {
    return ty * this.cols + tx;
  }

  private _setTile(tx: number, ty: number, kind: TileKind) {
    if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return;
    this.tiles[this._idx(tx, ty)] = kind;
  }

  private _carveRoad(x0: number, y0: number, x1: number, y1: number, halfWidth = 1) {
    let cx = Math.round(x0);
    let cy = Math.round(y0);
    const tx = Math.round(x1);
    const ty = Math.round(y1);
    const steps = Math.max(Math.abs(tx - cx), Math.abs(ty - cy), 1);
    for (let i = 0; i <= steps; i++) {
      const px = Math.round(cx + ((tx - cx) * i) / steps);
      const py = Math.round(cy + ((ty - cy) * i) / steps);
      for (let dy = -halfWidth; dy <= halfWidth; dy++) {
        for (let dx = -halfWidth; dx <= halfWidth; dx++) {
          const rx = px + dx;
          const ry = py + dy;
          if (rx <= 1 || ry <= 1 || rx >= this.cols - 2 || ry >= this.rows - 2) continue;
          const cur = this.tiles[this._idx(rx, ry)];
          if (cur === TileKind.Water || cur === TileKind.Lava) {
            this._setTile(rx, ry, TileKind.Bridge);
          } else if (cur !== TileKind.Wall) {
            this._setTile(rx, ry, TileKind.Road);
          }
        }
      }
    }
  }

  private _generate() {
    // 1. Base biomes & ground variants + world border walls
    for (let ty = 0; ty < this.rows; ty++) {
      for (let tx = 0; tx < this.cols; tx++) {
        const i = this._idx(tx, ty);
        this.biomes[i] = getBiomeAtTile(tx, ty);
        const r = hash2(tx, ty, 77);
        this.variants[i] = r < 0.72 ? 0 : r < 0.9 ? 1 : 2;
        if (tx <= 1 || ty <= 1 || tx >= this.cols - 2 || ty >= this.rows - 2) {
          this.tiles[i] = TileKind.Wall;
        } else {
          this.tiles[i] = TileKind.Ground;
        }
      }
    }

    // 2. Scenic rivers (Meadow & Quartz) and lava channels (Amber)
    // Meadow creek winding vertically around tx ~ 34
    for (let ty = 6; ty < 76; ty++) {
      const cx = Math.round(34 + Math.sin(ty * 0.14) * 4);
      for (let dx = -1; dx <= 1; dx++) {
        this._setTile(cx + dx, ty, TileKind.Water);
      }
    }
    // Quartz crystal river winding horizontally around ty ~ 48
    for (let tx = 95; tx < 154; tx++) {
      const cy = Math.round(48 + Math.cos(tx * 0.12) * 3);
      for (let dy = -1; dy <= 1; dy++) {
        this._setTile(tx, cy + dy, TileKind.Water);
      }
    }
    // Amber Mines molten lava river around tx ~ 44 & ty ~ 124
    for (let ty = 95; ty < 154; ty++) {
      const cx = Math.round(44 + Math.sin(ty * 0.13) * 4);
      for (let dx = -1; dx <= 1; dx++) {
        this._setTile(cx + dx, ty, TileKind.Lava);
      }
    }
    // Blank Ruins decorative abyss moats around boss sanctum
    for (let a = 0; a < 360; a += 3) {
      const rad = (a * Math.PI) / 180;
      // Leave wide entrances at W, N, NW
      if ((a > 160 && a < 240) || (a > 255 && a < 290)) continue;
      const rx = Math.round(140 + Math.cos(rad) * 14);
      const ry = Math.round(140 + Math.sin(rad) * 14);
      if (rx > 94 && ry > 94 && rx < 157 && ry < 157) {
        this._setTile(rx, ry, TileKind.Lava);
      }
    }

    // 3. Enclosed Origin Town + Starter Forest Outskirts [54..92, 68..92]
    const { x0, y0, x1, y1, cx, cy } = TOWN_BOUNDS;
    for (let ty = TOWN_OUTSKIRTS_BOUNDS.y0 + 1; ty <= TOWN_OUTSKIRTS_BOUNDS.y1 - 1; ty++) {
      for (let tx = TOWN_OUTSKIRTS_BOUNDS.x0 + 1; tx <= x1 - 1; tx++) {
        this._setTile(tx, ty, TileKind.Ground);
      }
    }
    // Town paved plaza & internal outskirts paths
    for (let ty = 74; ty <= 86; ty++) {
      for (let tx = 73; tx <= 87; tx++) {
        this._setTile(tx, ty, TileKind.Road);
      }
    }
    this._carveRoad(cx, y0 + 1, cx, y1 - 1, 1);
    this._carveRoad(56, cy, x1 - 1, cy, 1);
    this._carveRoad(64, cy, 58, 76, 1);
    this._carveRoad(64, cy, 59, 86, 1);

    // 4. Outer biome highways linking regional portals, waypoints & boss arenas (auto-builds bridges!)
    // Meadow NW
    this._carveRoad(54, 58, 52, 56, 1);
    this._carveRoad(52, 56, 22, 28, 1);
    this._carveRoad(22, 28, 16, 18, 1);

    // Quartz Forest NE
    this._carveRoad(96, 62, 108, 54, 1);
    this._carveRoad(108, 54, 132, 26, 1);
    this._carveRoad(132, 26, 138, 20, 1);

    // Amber Mines SW
    this._carveRoad(68, 98, 52, 108, 1);
    this._carveRoad(52, 108, 24, 134, 1);
    this._carveRoad(24, 134, 20, 140, 1);

    // Blank Ruins SE
    this._carveRoad(98, 98, 108, 108, 1);
    this._carveRoad(108, 108, 128, 126, 1);
    this._carveRoad(128, 126, 140, 140, 1);

    // Clear stone boss arenas
    const arenas = [
      { tx: 16, ty: 18, r: 8 },
      { tx: 138, ty: 20, r: 9 },
      { tx: 20, ty: 140, r: 9 },
      { tx: 140, ty: 140, r: 11 },
    ];
    for (const ar of arenas) {
      for (let dy = -ar.r; dy <= ar.r; dy++) {
        for (let dx = -ar.r; dx <= ar.r; dx++) {
          if (dx * dx + dy * dy <= ar.r * ar.r) {
            const tx = ar.tx + dx;
            const ty = ar.ty + dy;
            if (tx > 2 && ty > 2 && tx < this.cols - 3 && ty < this.rows - 3) {
              this._setTile(tx, ty, TileKind.Road);
            }
          }
        }
      }
    }

    // Ensure every Waypoint, Camp, Resource, and Lore Tablet sits on solid ground/road (not water/lava/wall)
    const clearPatch = (tx: number, ty: number, rad: number) => {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const rx = tx + dx;
          const ry = ty + dy;
          if (rx <= 2 || ry <= 2 || rx >= this.cols - 3 || ry >= this.rows - 3) continue;
          const cur = this.tiles[this._idx(rx, ry)];
          if (cur === TileKind.Water || cur === TileKind.Lava || cur === TileKind.Wall) {
            this._setTile(rx, ry, TileKind.Ground);
          }
        }
      }
    };
    const extraNpcSpots = [
      { tx: 84, ty: 82 },
      { tx: 54, ty: 56 },
      { tx: 106, ty: 54 },
      { tx: 54, ty: 108 },
      { tx: 106, ty: 108 },
    ];
    for (const wp of WAYPOINTS) clearPatch(wp.tx, wp.ty, 3);
    for (const camp of WORLD_CAMPS) clearPatch(camp.tx, camp.ty, 4);
    for (const res of WORLD_RESOURCES) clearPatch(res.tx, res.ty, 2);
    for (const lore of LORE_TABLETS) clearPatch(lore.tx, lore.ty, 2);
    for (const npc of [...TOWN_NPCS, ...extraNpcSpots]) clearPatch(npc.tx, npc.ty, 4);
    for (const mapDef of Object.values(MAP_REGISTRY)) {
      for (const portal of mapDef.portals) {
        clearPatch(Math.floor(portal.x / TILE_SIZE), Math.floor(portal.y / TILE_SIZE), 2);
      }
    }

    // Stamp solid stone perimeter walls enclosing [54..92, 68..92] AFTER clearing patches,
    // plus inner Plaza->Outskirts divider wall with 5-tile open arch at (68, 78..82).
    for (let tx = TOWN_OUTSKIRTS_BOUNDS.x0; tx <= x1; tx++) {
      this._setTile(tx, TOWN_OUTSKIRTS_BOUNDS.y0, TileKind.Wall);
      this._setTile(tx, TOWN_OUTSKIRTS_BOUNDS.y1, TileKind.Wall);
    }
    for (let ty = TOWN_OUTSKIRTS_BOUNDS.y0; ty <= TOWN_OUTSKIRTS_BOUNDS.y1; ty++) {
      this._setTile(TOWN_OUTSKIRTS_BOUNDS.x0, ty, TileKind.Wall);
      this._setTile(x1, ty, TileKind.Wall);
      if (Math.abs(ty - cy) > 2) {
        this._setTile(x0, ty, TileKind.Wall);
      } else {
        this._setTile(x0, ty, TileKind.Road);
      }
    }

    // 5. Place Origin Town Buildings + Class Altar (all clear of gates, roads, NPCs, waypoints)
    this.buildings.push(
      {
        id: "b_forge",
        kind: "forgeHouse",
        label: "LÒ RÈN LĂNG KÍNH",
        x: 72 * TILE_SIZE + 8,
        y: 74 * TILE_SIZE + 8,
        halfW: 24,
        halfH: 12,
      },
      {
        id: "b_shop",
        kind: "shopHouse",
        label: "TIỆM TẠP HÓA",
        x: 88 * TILE_SIZE + 8,
        y: 74 * TILE_SIZE + 8,
        halfW: 24,
        halfH: 12,
      },
      {
        id: "b_elder",
        kind: "elderHouse",
        label: "NHÀ TRƯỞNG LÀNG",
        x: 72 * TILE_SIZE + 8,
        y: 88 * TILE_SIZE + 8,
        halfW: 24,
        halfH: 12,
      },
      {
        id: "b_altar",
        kind: "classAltar",
        label: "ĐÀI ĐỔI CLASS",
        x: CLASS_ALTAR_POS.tx * TILE_SIZE + 8,
        y: CLASS_ALTAR_POS.ty * TILE_SIZE + 8,
        halfW: 13,
        halfH: 8,
      }
    );

    // 6. Scatter environmental props (trees, crystal rocks, ruins pillars)
    const keepClearPts: { x: number; y: number; r: number }[] = [];
    for (const wp of WAYPOINTS) keepClearPts.push({ x: wp.tx, y: wp.ty, r: 5 });
    for (const camp of WORLD_CAMPS) keepClearPts.push({ x: camp.tx, y: camp.ty, r: 7 });
    for (const res of WORLD_RESOURCES) keepClearPts.push({ x: res.tx, y: res.ty, r: 3 });
    for (const lore of LORE_TABLETS) keepClearPts.push({ x: lore.tx, y: lore.ty, r: 3 });
    for (const npc of [...TOWN_NPCS, ...extraNpcSpots]) keepClearPts.push({ x: npc.tx, y: npc.ty, r: 4 });
    for (const mapDef of Object.values(MAP_REGISTRY)) {
      for (const portal of mapDef.portals) {
        keepClearPts.push({
          x: Math.floor(portal.x / TILE_SIZE),
          y: Math.floor(portal.y / TILE_SIZE),
          r: 3,
        });
      }
    }
    keepClearPts.push({ x: CLASS_ALTAR_POS.tx, y: CLASS_ALTAR_POS.ty, r: 4 });
    keepClearPts.push({ x: STORAGE_CHEST_POS.tx, y: STORAGE_CHEST_POS.ty, r: 3 });
    keepClearPts.push({ x: GACHA_ALTAR_POS.tx, y: GACHA_ALTAR_POS.ty, r: 3 });

    let nextPropId = 1;
    for (let ty = 4; ty < this.rows - 4; ty += 2) {
      for (let tx = 4; tx < this.cols - 4; tx += 2) {
        const i = this._idx(tx, ty);
        if (this.tiles[i] !== TileKind.Ground) continue;
        const biome = this.biomes[i];

        // Keep town clean except a few decorative trees in SE corner
        if (biome === "town") {
          if (!(tx >= 85 && tx <= 90 && ty >= 85 && ty <= 90)) continue;
        }

        // Keep clear of POIs & adjacent roads
        let blocked = false;
        for (const p of keepClearPts) {
          const dx = tx - p.x;
          const dy = ty - p.y;
          if (dx * dx + dy * dy < p.r * p.r) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
        if (
          this.tiles[this._idx(tx + 1, ty)] === TileKind.Road ||
          this.tiles[this._idx(tx - 1, ty)] === TileKind.Road ||
          this.tiles[this._idx(tx, ty + 1)] === TileKind.Road ||
          this.tiles[this._idx(tx, ty - 1)] === TileKind.Road
        ) {
          continue;
        }

        const r = hash2(tx, ty, 901);
        const density =
          biome === "town" ? 0.35 : biome === "quartz" ? 0.22 : biome === "meadow" ? 0.16 : 0.15;
        if (r > density) continue;

        const rKind = hash2(tx, ty, 404);
        let kind: WorldProp["kind"] = "tree";
        if (biome === "amber") {
          kind = rKind < 0.65 ? "rock" : rKind < 0.85 ? "pillar" : "tree";
        } else if (biome === "ruins") {
          kind = rKind < 0.6 ? "pillar" : rKind < 0.85 ? "rock" : "tree";
        } else if (biome === "quartz") {
          kind = rKind < 0.62 ? "tree" : rKind < 0.9 ? "rock" : "pillar";
        } else {
          kind = rKind < 0.72 ? "tree" : rKind < 0.94 ? "rock" : "pillar";
        }

        const prop: WorldProp = {
          id: nextPropId++,
          kind,
          biome,
          x: tx * TILE_SIZE + 8,
          y: ty * TILE_SIZE + 12,
          radius: kind === "tree" ? 6 : 6,
        };
        this.props.push(prop);
        const key = this._chunkKey(Math.floor(tx / this.chunkTiles), Math.floor(ty / this.chunkTiles));
        let bucket = this.propChunks.get(key);
        if (!bucket) {
          bucket = [];
          this.propChunks.set(key, bucket);
        }
        bucket.push(prop);
      }
    }
  }

  private _chunkKey(cx: number, cy: number) {
    return cy * 32 + cx;
  }

  getTileAtWorld(wx: number, wy: number): TileKind {
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) return TileKind.Wall;
    const tx = Math.floor(wx / TILE_SIZE);
    const ty = Math.floor(wy / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return TileKind.Wall;
    return this.tiles[this._idx(tx, ty)] as TileKind;
  }

  getBiomeAtWorld(wx: number, wy: number): BiomeId {
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) return "town";
    const tx = Math.max(0, Math.min(this.cols - 1, Math.floor(wx / TILE_SIZE)));
    const ty = Math.max(0, Math.min(this.rows - 1, Math.floor(wy / TILE_SIZE)));
    return this.biomes[this._idx(tx, ty)];
  }

  isInSafeTown(wx: number, wy: number): boolean {
    if (this.mapId !== null || !Number.isFinite(wx) || !Number.isFinite(wy)) return false;
    const tx = Math.floor(wx / TILE_SIZE);
    const ty = Math.floor(wy / TILE_SIZE);
    return (
      tx >= TOWN_BOUNDS.x0 &&
      tx <= TOWN_BOUNDS.x1 &&
      ty >= TOWN_BOUNDS.y0 &&
      ty <= TOWN_BOUNDS.y1
    );
  }

  /** Checks tile walkability, building footprints, and nearby chunk props. */
  isBlocked(wx: number, wy: number, radius = 5): boolean {
    if (!Number.isFinite(wx) || !Number.isFinite(wy) || !Number.isFinite(radius)) return true;
    if (wx < 24 || wy < 24 || wx > WORLD_W - 24 || wy > WORLD_H - 24) return true;

    // Tile bounds check (4 sample corners around entity circle)
    const tx0 = Math.floor((wx - radius) / TILE_SIZE);
    const tx1 = Math.floor((wx + radius) / TILE_SIZE);
    const ty0 = Math.floor((wy - radius) / TILE_SIZE);
    const ty1 = Math.floor((wy + radius) / TILE_SIZE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return true;
        const t = this.tiles[this._idx(tx, ty)];
        if (t === TileKind.Wall || t === TileKind.Water || t === TileKind.Lava) return true;
      }
    }

    // Town buildings collision
    for (const b of this.buildings) {
      if (
        wx + radius > b.x - b.halfW &&
        wx - radius < b.x + b.halfW &&
        wy + radius > b.y - b.halfH &&
        wy - radius < b.y + 4
      ) {
        return true;
      }
    }

    // Static props collision (only nearby chunks)
    const cx0 = Math.floor((wx - radius - 16) / (TILE_SIZE * this.chunkTiles));
    const cx1 = Math.floor((wx + radius + 16) / (TILE_SIZE * this.chunkTiles));
    const cy0 = Math.floor((wy - radius - 16) / (TILE_SIZE * this.chunkTiles));
    const cy1 = Math.floor((wy + radius + 16) / (TILE_SIZE * this.chunkTiles));
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const bucket = this.propChunks.get(this._chunkKey(cx, cy));
        if (!bucket) continue;
        for (const p of bucket) {
          const dx = wx - p.x;
          const dy = wy - p.y;
          const rr = radius + p.radius;
          if (dx * dx + dy * dy < rr * rr) return true;
        }
      }
    }
    return false;
  }

  /** Resolves smooth sliding movement along X/Y axes independently. */
  moveWithCollision(
    entity: { x: number; y: number },
    dx: number,
    dy: number,
    radius = 5
  ): { movedX: boolean; movedY: boolean } {
    let movedX = false;
    let movedY = false;
    if (dx !== 0 && !this.isBlocked(entity.x + dx, entity.y, radius)) {
      entity.x += dx;
      movedX = true;
    }
    if (dy !== 0 && !this.isBlocked(entity.x, entity.y + dy, radius)) {
      entity.y += dy;
      movedY = true;
    }
    return { movedX, movedY };
  }

  /**
   * Returns strictly props visible inside camera bounds (Viewport Culling).
   * Reuses an instance scratch array for 0 per-frame GC allocations; callers should consume before next call.
   */
  getVisibleProps(camX: number, camY: number, viewW: number, viewH: number, margin = 36): WorldProp[] {
    const out = this._visiblePropsScratch;
    out.length = 0;
    if (!Number.isFinite(camX) || !Number.isFinite(camY) || !Number.isFinite(viewW) || !Number.isFinite(viewH)) {
      return out;
    }
    const safeMargin = Number.isFinite(margin) ? margin : 36;
    const x0 = camX - safeMargin;
    const x1 = camX + viewW + safeMargin;
    const y0 = camY - safeMargin;
    const y1 = camY + viewH + safeMargin;

    const chunkPx = TILE_SIZE * this.chunkTiles;
    const cx0 = Math.max(0, Math.floor(x0 / chunkPx));
    const cx1 = Math.floor(x1 / chunkPx);
    const cy0 = Math.max(0, Math.floor(y0 / chunkPx));
    const cy1 = Math.floor(y1 / chunkPx);

    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const bucket = this.propChunks.get(this._chunkKey(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const p = bucket[i]!;
          if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) {
            out.push(p);
          }
        }
      }
    }
    return out;
  }
}
