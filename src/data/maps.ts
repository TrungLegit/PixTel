import { ENEMIES } from "./enemies";
import {
  BIOME_CONFIGS,
  BOSS_ARENAS,
  TILE_SIZE,
  WAYPOINTS,
  WORLD_CAMPS,
  WORLD_COLS,
  WORLD_RESOURCES,
  WORLD_ROWS,
  type BiomePalette,
  type BossArenaDef,
} from "./worldConfig";
import type { BiomeId, ExpansionMapId, MapId } from "./types";

export interface MapPortalDefinition {
  id: string;
  toMapId: MapId;
  x: number;
  y: number;
  destinationWaypointId?: string;
  minLevel: number;
}

export interface GameMapDefinition {
  id: BiomeId;
  biome: BiomeId;
  name: string;
  subtitle: string;
  size: { columns: number; rows: number; tileSize: number };
  tileset: BiomeId;
  minLevel: number;
  recommendedLevel: number;
  difficultyTier: { rank: number; label: string; color: string };
  safeZone: boolean;
  musicId: BiomeId;
  spawnCampIds: string[];
  spawnCount: number;
  spawnDensity: number;
  enemyIds: string[];
  enemyLevelRange: [number, number] | null;
  bossIds: string[];
  mineIds: string[];
  chestIds: string[];
  resourceIds: string[];
  waypointIds: string[];
  respawnWaypointIds: string[];
  portals: MapPortalDefinition[];
}

export interface MapWaypointDefinition {
  id: string;
  name: string;
  tx: number;
  ty: number;
}

export type ExpansionBossArenaDef = BossArenaDef;

export interface ExpansionMapDefinition {
  id: ExpansionMapId;
  name: string;
  subtitle: string;
  size: { columns: number; rows: number; tileSize: number };
  tileset: string;
  biome: BiomeId;
  musicId: string;
  palettes: {
    bleached: Partial<BiomePalette>;
    restored: Partial<BiomePalette>;
  };
  minLevel: number;
  recommendedLevel: number;
  difficultyTier: GameMapDefinition["difficultyTier"];
  safeZone: false;
  spawnDensity: number;
  enemyLevelRange: [number, number];
  enemyIds: string[];
  bossIds: string[];
  bossArenas: Record<string, ExpansionBossArenaDef>;
  spawnPoint: { tx: number; ty: number };
  mineIds: string[];
  mines: { id: string; tx: number; ty: number }[];
  chestIds: string[];
  chests: { id: string; tx: number; ty: number }[];
  waypointIds: string[];
  waypoints: MapWaypointDefinition[];
  respawnWaypointId: string;
  portals: MapPortalDefinition[];
}

export type MapCatalogEntry = GameMapDefinition | ExpansionMapDefinition;

interface MapMetadata {
  minLevel: number;
  recommendedLevel: number;
  difficultyTier: GameMapDefinition["difficultyTier"];
  portals: MapPortalDefinition[];
}

const METADATA: Record<BiomeId, MapMetadata> = {
  town: {
    minLevel: 0,
    recommendedLevel: 1,
    difficultyTier: { rank: 0, label: "An Toàn", color: "#70f0b4" },
    portals: [
      { id: "town_to_meadow", toMapId: "meadow", x: 56 * TILE_SIZE + 8, y: 80 * TILE_SIZE + 8, destinationWaypointId: "wp_meadow_east", minLevel: 1 },
      { id: "town_to_dungeon", toMapId: "dungeon_sanctum", x: 86 * TILE_SIZE + 8, y: 82 * TILE_SIZE + 8, destinationWaypointId: "wp_dungeon_entrance", minLevel: 10 },
    ],
  },
  meadow: {
    minLevel: 1,
    recommendedLevel: 4,
    difficultyTier: { rank: 1, label: "Khởi Đầu", color: "#70f0b4" },
    portals: [
      { id: "meadow_to_town", toMapId: "town", x: 54 * TILE_SIZE + 8, y: 58 * TILE_SIZE + 8, destinationWaypointId: "wp_town", minLevel: 0 },
      { id: "meadow_to_beach", toMapId: "beach", x: 60 * TILE_SIZE + 8, y: 44 * TILE_SIZE + 8, destinationWaypointId: "wp_beach_entry", minLevel: 3 },
    ],
  },
  quartz: {
    minLevel: 5,
    recommendedLevel: 9,
    difficultyTier: { rank: 2, label: "Thử Thách", color: "#5ef2ff" },
    portals: [
      { id: "quartz_to_beach", toMapId: "beach", x: 106 * TILE_SIZE + 8, y: 56 * TILE_SIZE + 8, destinationWaypointId: "wp_beach_entry", minLevel: 3 },
      { id: "quartz_to_town", toMapId: "town", x: 96 * TILE_SIZE + 8, y: 62 * TILE_SIZE + 8, destinationWaypointId: "wp_town", minLevel: 0 },
      { id: "quartz_to_marsh", toMapId: "marsh", x: 118 * TILE_SIZE + 8, y: 58 * TILE_SIZE + 8, destinationWaypointId: "wp_marsh_entry", minLevel: 6 },
    ],
  },
  amber: {
    minLevel: 10,
    recommendedLevel: 14,
    difficultyTier: { rank: 3, label: "Nguy Hiểm", color: "#ffb347" },
    portals: [
      { id: "amber_to_marsh", toMapId: "marsh", x: 50 * TILE_SIZE + 8, y: 108 * TILE_SIZE + 8, destinationWaypointId: "wp_marsh_entry", minLevel: 6 },
      { id: "amber_to_town", toMapId: "town", x: 68 * TILE_SIZE + 8, y: 98 * TILE_SIZE + 8, destinationWaypointId: "wp_town", minLevel: 0 },
      { id: "amber_to_volcano", toMapId: "volcano", x: 52 * TILE_SIZE + 8, y: 114 * TILE_SIZE + 8, destinationWaypointId: "wp_volcano_entry", minLevel: 12 },
    ],
  },
  ruins: {
    minLevel: 15,
    recommendedLevel: 20,
    difficultyTier: { rank: 4, label: "Tối Thượng", color: "#ff6688" },
    portals: [
      { id: "ruins_to_ice_cave", toMapId: "ice_cave", x: 104 * TILE_SIZE + 8, y: 110 * TILE_SIZE + 8, destinationWaypointId: "wp_ice_cave_entry", minLevel: 15 },
      { id: "ruins_to_town", toMapId: "town", x: 98 * TILE_SIZE + 8, y: 98 * TILE_SIZE + 8, destinationWaypointId: "wp_town", minLevel: 0 },
    ],
  },
};

function buildMapDefinition(id: BiomeId): GameMapDefinition {
  const biome = BIOME_CONFIGS[id];
  const metadata = METADATA[id];
  const camps = WORLD_CAMPS.filter((camp) => camp.biome === id);
  const enemyIds = [...new Set(camps.flatMap((camp) => camp.enemies.map((enemy) => enemy.typeId)))];
  const enemyLevels = enemyIds
    .map((enemyId) => ENEMIES[enemyId]?.level)
    .filter((level): level is number => level !== undefined);
  const waypoints = WAYPOINTS.filter((waypoint) => waypoint.biome === id);
  const spawnCount = camps.reduce((count, camp) => count + camp.enemies.reduce((sum, enemy) => sum + enemy.count, 0), 0);
  return {
    id,
    biome: id,
    name: biome.name,
    subtitle: biome.subtitle,
    size: { columns: WORLD_COLS, rows: WORLD_ROWS, tileSize: TILE_SIZE },
    tileset: id,
    minLevel: metadata.minLevel,
    recommendedLevel: metadata.recommendedLevel,
    difficultyTier: metadata.difficultyTier,
    safeZone: id === "town",
    musicId: id,
    spawnCampIds: camps.map((camp) => camp.id),
    spawnCount,
    spawnDensity: camps.length ? Math.min(1, spawnCount / (camps.length * 12)) : 0,
    enemyIds,
    enemyLevelRange: enemyLevels.length ? [Math.min(...enemyLevels), Math.max(...enemyLevels)] : null,
    bossIds: enemyIds.filter((enemyId) => ENEMIES[enemyId]?.isBoss),
    chestIds: [
      ...camps.filter((camp) => camp.hasLockedChest).map((camp) => camp.id),
      ...waypoints.filter((waypoint) => !waypoint.initiallyUnlocked).map((waypoint) => `wp_chest_${waypoint.id}`),
    ],
    resourceIds: WORLD_RESOURCES.filter((resource) => resource.biome === id).map((resource) => resource.id),
    mineIds: WORLD_RESOURCES.filter((resource) => resource.biome === id).map((resource) => resource.id),
    waypointIds: waypoints.map((waypoint) => waypoint.id),
    respawnWaypointIds: waypoints.map((waypoint) => waypoint.id),
    portals: metadata.portals,
  };
}

export const MAP_REGISTRY: Readonly<Record<BiomeId, GameMapDefinition>> = {
  town: buildMapDefinition("town"),
  meadow: buildMapDefinition("meadow"),
  quartz: buildMapDefinition("quartz"),
  amber: buildMapDefinition("amber"),
  ruins: buildMapDefinition("ruins"),
};

export const EXPANSION_MAPS: Readonly<Record<ExpansionMapId, ExpansionMapDefinition>> = {
  marsh: {
    id: "marsh",
    name: "Đầm Lầy Mù Sương",
    subtitle: "Bãi bùn cổ xưa giữa rừng ngập nước",
    size: { columns: WORLD_COLS, rows: WORLD_ROWS, tileSize: TILE_SIZE },
    tileset: "procedural-marsh",
    biome: "meadow",
    musicId: "bgm_marsh",
    palettes: {
      bleached: {
        groundA: "#555e56", groundB: "#464e49", groundC: "#636b62",
        waterA: "#354b4a", waterB: "#4b7770", foliageDark: "#363f36",
        foliageMid: "#5b7052", foliageLight: "#87926a", flower: "#a18a69",
      },
      restored: {
        groundA: "#58764a", groundB: "#425e3e", groundC: "#71905a",
        waterA: "#245f55", waterB: "#45a08a", foliageDark: "#263f2b",
        foliageMid: "#4f873f", foliageLight: "#a1c85b", flower: "#e5c95a",
      },
    },
    minLevel: 6,
    recommendedLevel: 9,
    difficultyTier: { rank: 2, label: "Thử Thách", color: "#77d69b" },
    safeZone: false,
    spawnDensity: 0.72,
    enemyLevelRange: [6, 9],
    enemyIds: ["static_imp", "bleach_hound", "quartz_stalker"],
    bossIds: ["boss_marsh_blight"],
    bossArenas: {
      boss_marsh_blight: {
        cx: 126 * TILE_SIZE + 8,
        cy: 126 * TILE_SIZE + 8,
        radius: 210,
        label: "LÃNH ĐỊA MARSH BLIGHT",
      },
    },
    spawnPoint: { tx: 80, ty: 80 },
    mineIds: ["marsh_sap_pool", "marsh_peat_vein"],
    mines: [
      { id: "marsh_sap_pool", tx: 38, ty: 58 },
      { id: "marsh_peat_vein", tx: 122, ty: 106 },
    ],
    chestIds: ["marsh_sunken_cache"],
    chests: [{ id: "marsh_sunken_cache", tx: 124, ty: 42 }],
    waypointIds: ["wp_marsh_entry", "wp_marsh_deep"],
    waypoints: [
      { id: "wp_marsh_entry", name: "Bến Mù Sương", tx: 80, ty: 12 },
      { id: "wp_marsh_deep", name: "Lòng Đầm", tx: 126, ty: 126 },
    ],
    respawnWaypointId: "wp_marsh_entry",
    portals: [
      { id: "marsh_to_quartz", toMapId: "quartz", x: 80 * TILE_SIZE + 8, y: 8 * TILE_SIZE + 8, destinationWaypointId: "wp_quartz_south", minLevel: 5 },
      { id: "marsh_to_town", toMapId: "town", x: 76 * TILE_SIZE + 8, y: 12 * TILE_SIZE + 8, destinationWaypointId: "wp_town", minLevel: 0 },
      { id: "marsh_to_amber", toMapId: "amber", x: 124 * TILE_SIZE + 8, y: 122 * TILE_SIZE + 8, destinationWaypointId: "wp_amber_north", minLevel: 10 },
    ],
  },
  beach: {
    id: "beach",
    name: "Bãi Biển San Hô",
    subtitle: "Bờ cát cổ và rạn san hô phát sáng",
    size: { columns: WORLD_COLS, rows: WORLD_ROWS, tileSize: TILE_SIZE },
    tileset: "procedural-beach",
    biome: "meadow",
    musicId: "bgm_beach",
    palettes: {
      bleached: {
        groundA: "#777369", groundB: "#65635f", groundC: "#8a8678",
        waterA: "#4b6970", waterB: "#69939a", foliageDark: "#4d534b",
        foliageMid: "#68765e", foliageLight: "#90936d", flower: "#c08b86",
      },
      restored: {
        groundA: "#ddc77e", groundB: "#c7ad63", groundC: "#eadc99",
        waterA: "#257eaf", waterB: "#61d5e8", foliageDark: "#366a4a",
        foliageMid: "#4f9b62", foliageLight: "#92c76c", flower: "#ff7fa8",
      },
    },
    minLevel: 3,
    recommendedLevel: 6,
    difficultyTier: { rank: 1, label: "Khởi Đầu", color: "#64d9e8" },
    safeZone: false,
    spawnDensity: 0.64,
    enemyLevelRange: [3, 6],
    enemyIds: ["ash_hopper", "zephyr_moth", "static_imp"],
    bossIds: ["boss_beach_warden"],
    bossArenas: {
      boss_beach_warden: {
        cx: 118 * TILE_SIZE + 8,
        cy: 120 * TILE_SIZE + 8,
        radius: 210,
        label: "LÃNH ĐỊA BEACH WARDEN",
      },
    },
    spawnPoint: { tx: 80, ty: 80 },
    mineIds: ["beach_coral_node", "beach_salt_crystal"],
    mines: [
      { id: "beach_coral_node", tx: 112, ty: 48 },
      { id: "beach_salt_crystal", tx: 118, ty: 112 },
    ],
    chestIds: ["beach_tide_cache"],
    chests: [{ id: "beach_tide_cache", tx: 132, ty: 78 }],
    waypointIds: ["wp_beach_entry", "wp_beach_reef"],
    waypoints: [
      { id: "wp_beach_entry", name: "Cửa Bờ Cát", tx: 80, ty: 12 },
      { id: "wp_beach_reef", name: "Rạn San Hô", tx: 118, ty: 120 },
    ],
    respawnWaypointId: "wp_beach_entry",
    portals: [
      { id: "beach_to_meadow", toMapId: "meadow", x: 80 * TILE_SIZE + 8, y: 8 * TILE_SIZE + 8, destinationWaypointId: "wp_meadow_east", minLevel: 1 },
      { id: "beach_to_town", toMapId: "town", x: 76 * TILE_SIZE + 8, y: 12 * TILE_SIZE + 8, destinationWaypointId: "wp_town", minLevel: 0 },
      { id: "beach_to_quartz", toMapId: "quartz", x: 122 * TILE_SIZE + 8, y: 118 * TILE_SIZE + 8, destinationWaypointId: "wp_quartz_south", minLevel: 5 },
    ],
  },
  ice_cave: {
    id: "ice_cave",
    name: "Hang Băng Lam",
    subtitle: "Mê cung thạch nhũ đóng băng",
    size: { columns: WORLD_COLS, rows: WORLD_ROWS, tileSize: TILE_SIZE },
    tileset: "procedural-ice-cave",
    biome: "quartz",
    musicId: "bgm_ice_cave",
    palettes: {
      bleached: {
        groundA: "#586678", groundB: "#475265", groundC: "#6d7f91",
        waterA: "#405d78", waterB: "#7194b0", foliageDark: "#45576b",
        foliageMid: "#607c96", foliageLight: "#8ba6b7", flower: "#a5c4d5",
      },
      restored: {
        groundA: "#91bad3", groundB: "#719bb8", groundC: "#b9dbe8",
        waterA: "#3980b1", waterB: "#8be7fa", foliageDark: "#426985",
        foliageMid: "#639abd", foliageLight: "#c4f5ff", flower: "#f0fdff",
      },
    },
    minLevel: 15,
    recommendedLevel: 18,
    difficultyTier: { rank: 5, label: "Ác Liệt", color: "#72bfff" },
    safeZone: false,
    spawnDensity: 0.8,
    enemyLevelRange: [16, 18],
    enemyIds: ["prism_golem", "void_wraith", "null_knight", "void_gatekeeper"],
    bossIds: ["boss_ice_cave_null"],
    bossArenas: {
      boss_ice_cave_null: {
        cx: 124 * TILE_SIZE + 8,
        cy: 124 * TILE_SIZE + 8,
        radius: 210,
        label: "LÃNH ĐỊA FROST NULL",
      },
    },
    spawnPoint: { tx: 80, ty: 80 },
    mineIds: ["ice_blue_crystal", "ice_frost_vein"],
    mines: [
      { id: "ice_blue_crystal", tx: 44, ty: 46 },
      { id: "ice_frost_vein", tx: 118, ty: 110 },
    ],
    chestIds: ["ice_cave_frozen_coffer"],
    chests: [{ id: "ice_cave_frozen_coffer", tx: 128, ty: 44 }],
    waypointIds: ["wp_ice_cave_entry", "wp_ice_cave_core"],
    waypoints: [
      { id: "wp_ice_cave_entry", name: "Cửa Hang Băng", tx: 80, ty: 12 },
      { id: "wp_ice_cave_core", name: "Lõi Băng", tx: 124, ty: 124 },
    ],
    respawnWaypointId: "wp_ice_cave_entry",
    portals: [
      { id: "ice_cave_to_volcano", toMapId: "volcano", x: 80 * TILE_SIZE + 8, y: 8 * TILE_SIZE + 8, destinationWaypointId: "wp_volcano_entry", minLevel: 12 },
      { id: "ice_cave_to_town", toMapId: "town", x: 76 * TILE_SIZE + 8, y: 12 * TILE_SIZE + 8, destinationWaypointId: "wp_town", minLevel: 0 },
      { id: "ice_cave_to_ruins", toMapId: "ruins", x: 122 * TILE_SIZE + 8, y: 120 * TILE_SIZE + 8, destinationWaypointId: "wp_ruins_gate", minLevel: 15 },
    ],
  },
  volcano: {
    id: "volcano",
    name: "Núi Lửa Tro Đỏ",
    subtitle: "Miệng núi lửa đang thức giấc",
    size: { columns: WORLD_COLS, rows: WORLD_ROWS, tileSize: TILE_SIZE },
    tileset: "procedural-volcano",
    biome: "amber",
    musicId: "bgm_volcano",
    palettes: {
      bleached: {
        groundA: "#66524d", groundB: "#524341", groundC: "#78605a",
        waterA: "#454146", waterB: "#665057", lavaA: "#8b5143",
        lavaB: "#c18253", foliageDark: "#403a38", foliageMid: "#695047",
        foliageLight: "#a1704b", flower: "#d39161",
      },
      restored: {
        groundA: "#603c35", groundB: "#472c2c", groundC: "#845044",
        waterA: "#4a3534", waterB: "#714545", lavaA: "#e04420",
        lavaB: "#ffb52e", foliageDark: "#342b2c", foliageMid: "#7a4032",
        foliageLight: "#c96831", flower: "#ffd166",
      },
    },
    minLevel: 12,
    recommendedLevel: 14,
    difficultyTier: { rank: 6, label: "Tận Diệt", color: "#ff6347" },
    safeZone: false,
    spawnDensity: 0.88,
    enemyLevelRange: [12, 14],
    enemyIds: ["amber_beetle", "cinder_imp", "amber_warrior"],
    bossIds: ["boss_volcano_null"],
    bossArenas: {
      boss_volcano_null: {
        cx: 122 * TILE_SIZE + 8,
        cy: 122 * TILE_SIZE + 8,
        radius: 210,
        label: "LÃNH ĐỊA VOLCANO NULL",
      },
    },
    spawnPoint: { tx: 80, ty: 80 },
    mineIds: ["volcano_magma_vein", "volcano_obsidian"],
    mines: [
      { id: "volcano_magma_vein", tx: 42, ty: 48 },
      { id: "volcano_obsidian", tx: 122, ty: 110 },
    ],
    chestIds: ["volcano_ash_cache"],
    chests: [{ id: "volcano_ash_cache", tx: 126, ty: 42 }],
    waypointIds: ["wp_volcano_entry", "wp_volcano_crater"],
    waypoints: [
      { id: "wp_volcano_entry", name: "Cửa Núi Tro", tx: 80, ty: 12 },
      { id: "wp_volcano_crater", name: "Miệng Lửa", tx: 122, ty: 122 },
    ],
    respawnWaypointId: "wp_volcano_entry",
    portals: [
      { id: "volcano_to_amber", toMapId: "amber", x: 80 * TILE_SIZE + 8, y: 8 * TILE_SIZE + 8, destinationWaypointId: "wp_amber_north", minLevel: 10 },
      { id: "volcano_to_town", toMapId: "town", x: 76 * TILE_SIZE + 8, y: 12 * TILE_SIZE + 8, destinationWaypointId: "wp_town", minLevel: 0 },
      { id: "volcano_to_ice_cave", toMapId: "ice_cave", x: 120 * TILE_SIZE + 8, y: 118 * TILE_SIZE + 8, destinationWaypointId: "wp_ice_cave_entry", minLevel: 15 },
    ],
  },
  dungeon_sanctum: {
    id: "dungeon_sanctum",
    name: "Bí Cảnh Đền Thờ Vô Sắc",
    subtitle: "Đấu trường 5 phòng thử thách — Tầng I / II / III",
    size: { columns: WORLD_COLS, rows: WORLD_ROWS, tileSize: TILE_SIZE },
    tileset: "procedural-dungeon-sanctum",
    biome: "ruins",
    musicId: "bgm_dungeon_sanctum",
    palettes: {
      bleached: {
        groundA: "#423a54", groundB: "#332d45", groundC: "#544968",
        waterA: "#2a3552", waterB: "#4e5b88",
        wallDark: "#191426", wallMid: "#473b66", wallLight: "#76679e",
        foliageDark: "#2b233e", foliageMid: "#4e3f6e", foliageLight: "#7c6ea3", flower: "#b6a2d6",
      },
      restored: {
        groundA: "#2a205c", groundB: "#1e1645", groundC: "#382b78",
        waterA: "#1b4494", waterB: "#4df2ff",
        wallDark: "#120d2e", wallMid: "#493e99", wallLight: "#9388ff",
        foliageDark: "#28144d", foliageMid: "#722ad6", foliageLight: "#d96eff", flower: "#ffe066",
      },
    },
    minLevel: 10,
    recommendedLevel: 15,
    difficultyTier: { rank: 5, label: "Bí Cảnh", color: "#c084fc" },
    safeZone: false,
    spawnDensity: 0.9,
    enemyLevelRange: [12, 18],
    enemyIds: [
      "amber_beetle",
      "cinder_imp",
      "amber_warrior",
      "prism_golem",
      "null_knight",
      "void_gatekeeper",
      "chrono_arbiter",
    ],
    bossIds: ["boss_gilded_null"],
    bossArenas: {
      boss_gilded_null: {
        cx: 80 * TILE_SIZE + 8,
        cy: 128 * TILE_SIZE + 8,
        radius: 210,
        label: "LÃNH ĐỊA THÁNH ĐIỆN VÔ SẮC",
      },
    },
    spawnPoint: { tx: 80, ty: 14 },
    mineIds: ["sanctum_prism_vein", "sanctum_void_crystal"],
    mines: [
      { id: "sanctum_prism_vein", tx: 42, ty: 52 },
      { id: "sanctum_void_crystal", tx: 118, ty: 88 },
    ],
    chestIds: ["dungeon_sanctum_reliquary"],
    chests: [{ id: "dungeon_sanctum_reliquary", tx: 80, ty: 136 }],
    waypointIds: ["wp_dungeon_entrance", "wp_dungeon_heart"],
    waypoints: [
      { id: "wp_dungeon_entrance", name: "Tiền Sảnh Thử Thách", tx: 80, ty: 10 },
      { id: "wp_dungeon_heart", name: "Tế Đàn Tối Thượng", tx: 80, ty: 128 },
    ],
    respawnWaypointId: "wp_dungeon_entrance",
    portals: [
      { id: "dungeon_to_town", toMapId: "town", x: 80 * TILE_SIZE + 8, y: 8 * TILE_SIZE + 8, destinationWaypointId: "wp_town", minLevel: 0 },
    ],
  },
};

export const MAP_CATALOG: Readonly<Record<MapId, MapCatalogEntry>> = {
  ...MAP_REGISTRY,
  ...EXPANSION_MAPS,
};

export function getExpansionMapPalette(mapId: ExpansionMapId, restored: boolean): BiomePalette {
  const definition = EXPANSION_MAPS[mapId];
  const base = BIOME_CONFIGS[definition.biome];
  return {
    ...(restored ? base.restored : base.bleached),
    ...(restored ? definition.palettes.restored : definition.palettes.bleached),
  };
}

function findMapDefinition(mapId: string): MapCatalogEntry | null {
  if (!Object.prototype.hasOwnProperty.call(MAP_CATALOG, mapId)) return null;
  return MAP_CATALOG[mapId as MapId];
}

export function canEnterMap(mapId: string, playerLevel: number): boolean {
  const map = findMapDefinition(mapId);
  return Boolean(map && Number.isFinite(playerLevel) && playerLevel >= map.minLevel);
}

export function getMapEntryWarning(mapId: string, playerLevel: number): string | null {
  const map = findMapDefinition(mapId);
  if (!map || !Number.isFinite(playerLevel)) return null;
  if (playerLevel < map.minLevel) return `Cần cấp ${map.minLevel} để vào ${map.name}.`;
  if (playerLevel + 3 < map.recommendedLevel) {
    return `Cảnh báo: ${map.name} phù hợp khoảng cấp ${map.recommendedLevel}.`;
  }
  return null;
}

export function getMapPortal(mapId: MapId, portalId: string): MapPortalDefinition | null {
  return MAP_CATALOG[mapId].portals.find((portal) => portal.id === portalId) ?? null;
}

const LEGACY_BOSS_IDS = new Set(
  Object.values(MAP_REGISTRY).flatMap((map) => map.bossIds)
);

export function getBossArenaForMap(
  mapId: MapId,
  bossDefId: string,
  fallbackX?: number,
  fallbackY?: number
): BossArenaDef | null {
  if (Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, mapId)) {
    const expMap = EXPANSION_MAPS[mapId as ExpansionMapId];
    const configured = expMap.bossArenas[bossDefId];
    if (configured) return configured;
    if (
      fallbackX !== undefined &&
      fallbackY !== undefined &&
      Number.isFinite(fallbackX) &&
      Number.isFinite(fallbackY)
    ) {
      return {
        cx: fallbackX,
        cy: fallbackY,
        radius: 210,
        label: `LÃNH ĐỊA ${ENEMIES[bossDefId]?.name ?? "BOSS"}`,
      };
    }
    return null;
  }

  if (LEGACY_BOSS_IDS.has(bossDefId) && BOSS_ARENAS[bossDefId]) {
    return BOSS_ARENAS[bossDefId];
  }
  if (
    fallbackX !== undefined &&
    fallbackY !== undefined &&
    Number.isFinite(fallbackX) &&
    Number.isFinite(fallbackY)
  ) {
    return {
      cx: fallbackX,
      cy: fallbackY,
      radius: 210,
      label: `LÃNH ĐỊA ${ENEMIES[bossDefId]?.name ?? "BOSS"}`,
    };
  }
  return null;
}
