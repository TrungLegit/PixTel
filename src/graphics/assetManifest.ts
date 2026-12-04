import {
  BIOME_CONFIGS,
  TILE_SIZE,
  TOWN_NPCS,
  WORLD_COLS,
  WORLD_ROWS,
} from "../data/worldConfig";
import { MAP_CATALOG } from "../data/maps";
import type { BiomeId, MapId } from "../data/types";
import enemiesMeta from "../assets/codixel-enemies.json";
import iconsMeta from "../assets/codixel-icons.json";
import core16Meta from "../assets/core16-items.json";
import pdMeta from "../assets/codixel-paperdoll.json";
import {
  sprites,
  TOTAL_TILESET_COUNT,
  type PixelSpriteAtlasStats,
} from "./pixelSprites";
import { getCodixelAtlasStats, type CodixelAtlasStats } from "./codixelAtlas";

// =========================================================================
// 1. ASSET DIRECTORY & NAMING CONVENTIONS
// =========================================================================

export const ASSET_DIRECTORY_LAYOUT = {
  rasterAtlases: "src/assets",
  proceduralGraphics: "src/graphics",
  vfxModules: "src/vfx",
  audioSfx: "public/sfx",
  publicData: "public/data",
  licenses: "public/licenses",
  fontsNpm: ["@fontsource/vt323", "@fontsource/be-vietnam-pro"],
} as const;

export const ASSET_NAMING_CONVENTIONS = {
  canvasSpec: {
    internalWidth: 480,
    internalHeight: 270,
    tileSizePx: TILE_SIZE,
    worldCols: WORLD_COLS,
    worldRows: WORLD_ROWS,
    imageSmoothingEnabled: false,
  },
  keys: {
    tileSetBake: "<mapId>:<bleached|restored>",
    enemyAtlasFrame: "<defId>:<front|back|left|right>[:1|2|atk|slam|roll]",
    icon24Key: "<category>_<slug> (e.g. sword_t1, mat_quartz, pot_hp_s)",
    icon48CoreKey: "core_<slot>_<slug> (48x48 core16-items.png)",
    waypointTheme: "<mapId> (9 Biome/MapId themes in pillarModels.ts)",
    portalTheme: "<mapId> (9 destination MapId teleporter pads in portalModels.ts)",
    licenseFile: "<PascalCaseName>-<LICENSE>.txt in public/licenses/",
  },
  patterns: {
    tileSetKey: /^(town|meadow|quartz|amber|ruins|marsh|beach|ice_cave|volcano):(bleached|restored)$/,
    enemyFrameKey: /^[a-z0-9_]+:(front|back|left|right)(?::(1|2|atk))?$|^[a-z0-9_]+:(slam|roll)$/,
    assetSlug: /^[a-z][a-z0-9_]*$/,
  },
} as const;

export function isValidAssetKey(
  kind: keyof typeof ASSET_NAMING_CONVENTIONS.patterns,
  value: string
): boolean {
  return ASSET_NAMING_CONVENTIONS.patterns[kind].test(value);
}

// =========================================================================
// 2. LOCKED SIL OFL 1.1 FONT & LICENSE MANIFEST
// =========================================================================

export interface FontAssetSpec {
  id: string;
  family: string;
  packageName: string | null;
  version: string;
  license: "SIL OFL 1.1" | "MIT";
  licensePath: string | null;
  subsets: readonly string[];
  vietnameseFullCoverage: boolean;
  role: "pixel-display" | "ui-sans" | "hud-digits" | "deprecated-legacy";
  status: "active" | "deprecated";
}

export const FONT_ASSETS_MANIFEST: Readonly<Record<string, FontAssetSpec>> = {
  vt323: {
    id: "vt323",
    family: "VT323",
    packageName: "@fontsource/vt323",
    version: "^5.3.0",
    license: "SIL OFL 1.1",
    licensePath: "public/licenses/VT323-OFL.txt",
    subsets: ["latin", "latin-ext", "vietnamese"],
    vietnameseFullCoverage: true,
    role: "pixel-display",
    status: "active",
  },
  be_vietnam_pro: {
    id: "be_vietnam_pro",
    family: "Be Vietnam Pro",
    packageName: "@fontsource/be-vietnam-pro",
    version: "^5.3.0",
    license: "SIL OFL 1.1",
    licensePath: "public/licenses/BeVietnamPro-OFL.txt",
    subsets: ["latin", "latin-ext", "vietnamese"],
    vietnameseFullCoverage: true,
    role: "ui-sans",
    status: "active",
  },
  pixtel_digits: {
    id: "pixtel_digits",
    family: "PixTel Digits",
    packageName: null,
    version: "1.0.0",
    license: "MIT",
    licensePath: null,
    subsets: ["digits-0-9"],
    vietnameseFullCoverage: false,
    role: "hud-digits",
    status: "active",
  },
  pixelify_sans_legacy: {
    id: "pixelify_sans_legacy",
    family: "Pixelify Sans Variable",
    packageName: "@fontsource-variable/pixelify-sans",
    version: "^5.3.0",
    license: "SIL OFL 1.1",
    licensePath: "public/licenses/Pixelify-Sans-OFL.txt",
    subsets: ["cyrillic", "latin", "latin-ext"],
    vietnameseFullCoverage: false,
    role: "deprecated-legacy",
    status: "deprecated",
  },
};

// =========================================================================
// 3. SPRITE ATLAS & PROCEDURAL MODEL METADATA
// =========================================================================

export interface SpriteAtlasSpec {
  id: string;
  assetPath: string;
  metaPath: string;
  sheetWidth: number;
  sheetHeight: number;
  rawPngBytes: number;
  frameWidth: number | "variable";
  frameHeight: number | "variable";
  frameCount: number;
  entityCount?: number;
  loadPolicy: "eager" | "lazy-on-demand";
  status: "active" | "deprecated-lazy";
  notes: string;
}

export const SPRITE_ATLAS_MANIFEST: Readonly<Record<string, SpriteAtlasSpec>> = {
  codixel_enemies: {
    id: "codixel-enemies",
    assetPath: "src/assets/codixel-enemies.png",
    metaPath: "src/assets/codixel-enemies.json",
    sheetWidth: 994,
    sheetHeight: 946,
    rawPngBytes: 135404,
    frameWidth: "variable",
    frameHeight: "variable",
    frameCount: Object.keys(enemiesMeta.frames).length,
    entityCount: Object.keys(enemiesMeta.monsters).length,
    loadPolicy: "eager",
    status: "active",
    notes: "23 enemies x 4 directions + :atk/:slam/:roll frames with shared lazy-decoded white flash buffer",
  },
  codixel_icons: {
    id: "codixel-icons",
    assetPath: "src/assets/codixel-icons.png",
    metaPath: "src/assets/codixel-icons.json",
    sheetWidth: 192,
    sheetHeight: 528,
    rawPngBytes: 24124,
    frameWidth: iconsMeta.tileSize,
    frameHeight: iconsMeta.tileSize,
    frameCount: Object.keys(iconsMeta.frames).length,
    loadPolicy: "eager",
    status: "active",
    notes: "24x24 RPG equipment, consumable, material and weapon-skill icon atlas",
  },
  core16_items: {
    id: "core16-items",
    assetPath: "src/assets/core16-items.png",
    metaPath: "src/assets/core16-items.json",
    sheetWidth: core16Meta.width,
    sheetHeight: core16Meta.height,
    rawPngBytes: 54343,
    frameWidth: core16Meta.tileSize,
    frameHeight: core16Meta.tileSize,
    frameCount: Object.keys(core16Meta.frames).length,
    loadPolicy: "eager",
    status: "active",
    notes: "48x48 HD Core-16 item & core material atlas",
  },
  codixel_paperdoll: {
    id: "codixel-paperdoll",
    assetPath: "src/assets/codixel-paperdoll.png",
    metaPath: "src/assets/codixel-paperdoll.json",
    sheetWidth: 240,
    sheetHeight: 192,
    rawPngBytes: 4139,
    frameWidth: pdMeta.tileSize,
    frameHeight: pdMeta.tileSize,
    frameCount: Object.keys(pdMeta.frames).length,
    loadPolicy: "lazy-on-demand",
    status: "deprecated-lazy",
    notes: "Legacy 24x24 paper-doll sheet kept for backwards compatibility; zero image/offscreen allocation at boot",
  },
};

export const TILESET_SPEC = {
  tileSizePx: TILE_SIZE,
  dualGridAtlasPx: 64,
  groundVariants: 4,
  waterFrames: 4,
  lavaFrames: 4,
  treeVariants: 2,
  rockVariants: 2,
  pillarVariants: 2,
  canvasesPerTileSet: 25,
  pixelsPerTileSet: 49152,
  bytesPerTileSet: 196608,
  statesPerMap: 2,
} as const;

export const PROCEDURAL_MODEL_SPECS = {
  heroGameplayFrame: { w: 72, h: 56, anchorX: 36, anchorY: 46, classes: 4 },
  heroHighResFrame: { w: 92, h: 76, anchorX: 46, anchorY: 64, classes: 4 },
  npcTownFrame: { w: 40, h: 40, anchorX: 20, anchorY: 35, npcs: 3 },
  npcPortraitFrame: { w: 68, h: 68 },
  summonTurret: { w: 24, h: 24, frames: 4 },
  summonDrone: { w: 20, h: 16, frames: 4 },
  chest: { w: 26, h: 24, rarities: 6 },
  waypoint: { w: 32, h: 48, themes: 9 },
  arenaTotem: { w: 22, h: 30, elements: 9 },
  portalPad: { w: 36, h: 28, themes: 9 },
  mineNode: { w: 28, h: 26, kinds: 4 },
  loreStele: { w: 24, h: 32 },
  trialShrine: { w: 30, h: 34 },
  classAltar: { w: 40, h: 46 },
  noticeBoard: { w: 30, h: 30 },
  townBuilding: { w: 64, h: 58, buildings: 3 },
} as const;

// =========================================================================
// 4. MAP ASSET GROUPS (ALL 9 MapId ZONES)
// =========================================================================

export type MapAssetLoadStrategy = "boot-prebake" | "lazy-on-demand";

export interface MapAssetGroup {
  mapId: MapId;
  name: string;
  kind: "overworld-biome" | "expansion-instance";
  biome: BiomeId;
  loadStrategy: MapAssetLoadStrategy;
  tilesetKeys: readonly [string, string];
  waypointTheme: MapId;
  waypointIds: readonly string[];
  portalTargetMapIds: readonly MapId[];
  enemyIds: readonly string[];
  bossIds: readonly string[];
  mineIds: readonly string[];
  chestIds: readonly string[];
  npcIds: readonly string[];
  buildingKinds: readonly string[];
  musicId: string;
  stepSfxId: string;
  weatherPreset: string;
  estimatedTileSetCount: number;
  estimatedTileSetCanvases: number;
  estimatedTileSetBytes: number;
}

const BIOME_MAP_SET = new Set<string>(Object.keys(BIOME_CONFIGS));
const BOOT_PREBAKE_SET = new Set<MapId>(["town", "meadow"]);

const WEATHER_PRESET_BY_MAP: Record<MapId, string> = {
  town: "town_petals",
  meadow: "meadow_pollen",
  quartz: "quartz_glint",
  amber: "amber_embers",
  ruins: "ruins_glitch",
  marsh: "marsh_spores_mist",
  beach: "beach_foam_sparkle",
  ice_cave: "ice_cave_snow",
  volcano: "volcano_ash_cinders",
};

const STEP_SFX_BY_BIOME: Record<BiomeId, string> = {
  town: "step_town",
  meadow: "step_meadow",
  quartz: "step_quartz",
  amber: "step_amber",
  ruins: "step_ruins",
};

function buildMapAssetGroup(mapId: MapId): MapAssetGroup {
  const catalog = MAP_CATALOG[mapId];
  const isOverworld = BIOME_MAP_SET.has(mapId);
  const biome = catalog.biome;
  return {
    mapId,
    name: catalog.name,
    kind: isOverworld ? "overworld-biome" : "expansion-instance",
    biome,
    loadStrategy: BOOT_PREBAKE_SET.has(mapId) ? "boot-prebake" : "lazy-on-demand",
    tilesetKeys: [`${mapId}:bleached`, `${mapId}:restored`],
    waypointTheme: mapId,
    waypointIds: [...catalog.waypointIds],
    portalTargetMapIds: catalog.portals.map((p) => p.toMapId),
    enemyIds: [...catalog.enemyIds],
    bossIds: [...catalog.bossIds],
    mineIds: [...catalog.mineIds],
    chestIds: [...catalog.chestIds],
    npcIds: mapId === "town" ? TOWN_NPCS.map((npc) => npc.id) : [],
    buildingKinds: mapId === "town" ? ["elderHouse", "forgeHouse", "shopHouse", "classAltar"] : [],
    musicId: catalog.musicId,
    stepSfxId: STEP_SFX_BY_BIOME[biome],
    weatherPreset: WEATHER_PRESET_BY_MAP[mapId],
    estimatedTileSetCount: TILESET_SPEC.statesPerMap,
    estimatedTileSetCanvases: TILESET_SPEC.canvasesPerTileSet * TILESET_SPEC.statesPerMap,
    estimatedTileSetBytes: TILESET_SPEC.bytesPerTileSet * TILESET_SPEC.statesPerMap,
  };
}

export const MAP_ASSET_GROUPS: Readonly<Record<MapId, MapAssetGroup>> = {
  town: buildMapAssetGroup("town"),
  meadow: buildMapAssetGroup("meadow"),
  quartz: buildMapAssetGroup("quartz"),
  amber: buildMapAssetGroup("amber"),
  ruins: buildMapAssetGroup("ruins"),
  marsh: buildMapAssetGroup("marsh"),
  beach: buildMapAssetGroup("beach"),
  ice_cave: buildMapAssetGroup("ice_cave"),
  volcano: buildMapAssetGroup("volcano"),
};

export const ALL_MAP_ASSET_IDS: readonly MapId[] = Object.keys(MAP_ASSET_GROUPS) as MapId[];

export function getMapAssetGroup(mapId: MapId): MapAssetGroup {
  return MAP_ASSET_GROUPS[mapId];
}

export function getBootPrebakedMapIds(): MapId[] {
  return ALL_MAP_ASSET_IDS.filter((id) => MAP_ASSET_GROUPS[id].loadStrategy === "boot-prebake");
}

export function getLazyMapIds(): MapId[] {
  return ALL_MAP_ASSET_IDS.filter((id) => MAP_ASSET_GROUPS[id].loadStrategy === "lazy-on-demand");
}

// =========================================================================
// 5. OFFSCREEN MEMORY & PIPELINE TELEMETRY
// =========================================================================

export interface MapGroupBakeStatus {
  mapId: MapId;
  loadStrategy: MapAssetLoadStrategy;
  baked: boolean;
  bleachedBaked: boolean;
  restoredBaked: boolean;
}

export interface AssetPipelineStats {
  atlas: PixelSpriteAtlasStats;
  codixel: CodixelAtlasStats;
  mapGroups: Record<MapId, MapGroupBakeStatus>;
  offscreen: {
    totalCanvases: number;
    estimatedBytes: number;
    estimatedKB: number;
    estimatedMB: number;
    tileSetCanvases: number;
    tileSetBytes: number;
    unbakedTileSets: number;
    savedTileSetCanvases: number;
    savedTileSetBytes: number;
  };
  atlases: typeof SPRITE_ATLAS_MANIFEST;
  fonts: typeof FONT_ASSETS_MANIFEST;
}

export function getAssetPipelineStats(): AssetPipelineStats {
  const atlas = sprites.getAtlasStats();
  const codixel = getCodixelAtlasStats();
  const bakedKeySet = new Set(atlas.bakedTileKeys);

  const mapGroups = {} as Record<MapId, MapGroupBakeStatus>;
  for (const mapId of ALL_MAP_ASSET_IDS) {
    const bleachedBaked = bakedKeySet.has(`${mapId}:bleached`);
    const restoredBaked = bakedKeySet.has(`${mapId}:restored`);
    mapGroups[mapId] = {
      mapId,
      loadStrategy: MAP_ASSET_GROUPS[mapId].loadStrategy,
      baked: bleachedBaked && restoredBaked,
      bleachedBaked,
      restoredBaked,
    };
  }

  const totalCanvases = atlas.totalCanvases + codixel.offscreenCanvasCount;
  const estimatedBytes = atlas.estimatedBytes + codixel.estimatedOffscreenBytes;
  const unbakedTileSets = Math.max(0, TOTAL_TILESET_COUNT - atlas.bakedTileSetCount);

  return {
    atlas,
    codixel,
    mapGroups,
    offscreen: {
      totalCanvases,
      estimatedBytes,
      estimatedKB: Number((estimatedBytes / 1024).toFixed(2)),
      estimatedMB: Number((estimatedBytes / (1024 * 1024)).toFixed(2)),
      tileSetCanvases: atlas.tileSetCanvases,
      tileSetBytes: atlas.tileSetBytes,
      unbakedTileSets,
      savedTileSetCanvases: unbakedTileSets * TILESET_SPEC.canvasesPerTileSet,
      savedTileSetBytes: unbakedTileSets * TILESET_SPEC.bytesPerTileSet,
    },
    atlases: SPRITE_ATLAS_MANIFEST,
    fonts: FONT_ASSETS_MANIFEST,
  };
}
