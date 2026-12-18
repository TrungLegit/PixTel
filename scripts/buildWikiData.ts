import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CLASSES } from "../src/data/classes";
import {
  ALL_ELEMENTS,
  ELEMENT_META,
  INFUSABLE_ELEMENTS,
  PRISM_PEAK_PARTNER,
  REACTION_BY_KEY,
  REACTION_SPECS,
  makeReactionKey,
} from "../src/data/elements";
import { ENEMIES } from "../src/data/enemies";
import { SAMPLE_FESTIVAL_EVENT } from "../src/data/eventDefinitions";
import {
  RARITY_ENHANCE_MULT,
  STARTER_WEAPON_BY_CLASS,
  TIER_INFO,
} from "../src/data/equipments";
import { GACHA_BANNERS } from "../src/data/gacha";
import { HIDDEN_ITEMS } from "../src/data/hiddenItems";
import {
  CLASS_DISPLAY_NAMES,
  ITEMS,
  MERCHANT_STOCK,
  RARITY_INFO,
  SLOT_LABELS,
  canClassEquip,
  createItemInstance,
  getDismantleShardYield,
  getItemMilestoneSummary,
  getItemTier,
  resolveClassReward,
} from "../src/data/items";
import { BOSS_CODEX, LORE_TABLETS, WORLD_PROLOGUE } from "../src/data/lore";
import { EXPANSION_MAPS, MAP_CATALOG } from "../src/data/maps";
import { TRIAL_SHRINES } from "../src/data/progression";
import { QUESTS } from "../src/data/quests";
import { FORGE_RECIPES } from "../src/data/recipes";
import { ALL_SET_BONUSES } from "../src/data/sets";
import type {
  BiomeId,
  CanonicalElement,
  ClassId,
  ClassRewardKey,
  EnemyDef,
  EquipSlot,
  ExpansionMapId,
  InfusableElement,
  ItemDef,
  ItemTier,
  LootSourceKind,
  MapId,
  QualityWeights,
  Rarity,
  StatBonus,
} from "../src/data/types";
import { WEAPON_SKILLS, getWeaponSkillId } from "../src/data/weaponSkills";
import {
  BOSS_ARENAS,
  TOWN_NPCS,
  WAYPOINTS,
  WORLD_CAMPS,
  WORLD_RESOURCES,
} from "../src/data/worldConfig";
import {
  CATALYST_BONUS_PCT,
  CATALYST_SHARD_COST,
  ELEMENT_DISPLAY,
  ForgeSystem,
  INFUSE_GOLD_COST,
  MAX_ENHANCE_LEVEL,
  RANDOM_FORGE_GOLD_COST,
  RANDOM_FORGE_SACRIFICE_COUNT,
} from "../src/systems/forgeSystem";
import { InventorySystem } from "../src/systems/inventorySystem";
import { QuestSystem } from "../src/systems/questSystem";

// =========================================================================
// PHASE 4 MAP-DROPS.JSON INPUT CONTRACT
// =========================================================================

export interface MapDropRowJson {
  mapId: MapId;
  mapName: string;
  tierRank: number;
  minLevel: number;
  recommendedLevel: number;
  sourceKind: LootSourceKind;
  sourceId: string;
  sourceName: string;
  itemId: string;
  itemName: string;
  rarity: Rarity;
  category: ItemDef["category"];
  guaranteed: boolean;
  chance: number;
  minQty: number;
  maxQty: number;
  enhanceLevel: number;
  exclusiveToMaps: MapId[];
  pityPoolId: string | null;
  softPityStart: number | null;
  hardPity: number | null;
  minPlayerLevel: number | null;
  firstClearOnly: boolean;
  requiresRestoredBiome: boolean;
}

export interface MapDropsJson {
  version: number;
  schemaVersion: number;
  registry: Record<string, unknown>;
  matrix: Record<
    string,
    {
      mapId: MapId;
      safeZone: boolean;
      exclusiveItemIds: string[];
      qualityWeights: QualityWeights;
      sources: Record<LootSourceKind, { safeZone: boolean; tables: Record<string, unknown> }>;
    }
  >;
  sources: MapDropRowJson[];
  pityRules: Record<
    string,
    {
      poolId: string;
      softPityStart: number;
      softPityStep: number;
      hardPity: number;
      targetRarityOrItemIds: string[];
      mapId: MapId;
      sourceKind: LootSourceKind;
      sourceIds: string[];
      targetsBySource: Record<string, string[]>;
    }
  >;
  luckConfig: {
    clampRange: [number, number];
    chanceBoostFactor: number;
    maxNonGuaranteedChance: number;
    goldBonusFactor: number;
    deriveFormula: {
      baseCritThreshold: number;
      critPerPointAboveThreshold: number;
      elementBonusPerPoint: number;
      levelPerLevelAboveOne: number;
      activeBuffBonus: number;
    };
    qualityShiftByRarity: Partial<Record<Rarity, number>>;
    sourceQualityMultipliers: Record<LootSourceKind, QualityWeights>;
    mapQualityWeights: Record<string, QualityWeights>;
  };
  exclusives: {
    byMap: Record<string, string[]>;
    items: {
      itemId: string;
      name: string;
      rarity: Rarity;
      category: ItemDef["category"];
      maps: MapId[];
    }[];
  };
  validation: {
    gaps: number;
    itemCount: number;
    catalogItemCount: number;
    tableCount: number;
    rowCount: number;
  };
}

// =========================================================================
// OUTPUT WIKI-CATALOG.JSON SCHEMA
// =========================================================================

export interface WikiObtainSource {
  kind: "drop" | "recipe" | "boss_hidden" | "gacha" | "shop" | "quest" | "lore" | "starter" | "event";
  label: string;
  mapId?: MapId;
  mapName?: string;
  sourceKind?: LootSourceKind;
  enemyId?: string;
  enemyName?: string;
  recipeId?: string;
  questId?: string;
  loreId?: string;
  bannerId?: string;
  chance?: number;
  guaranteed?: boolean;
  minQty?: number;
  maxQty?: number;
  enhanceLevel?: number;
  goldCost?: number;
  firstClearOnly?: boolean;
  requiresRestoredBiome?: boolean;
  minPlayerLevel?: number | null;
  pityPoolId?: string | null;
  note?: string;
}

export interface WikiItemEntry {
  id: string;
  name: string;
  category: ItemDef["category"];
  slot: EquipSlot | null;
  slotLabel: string | null;
  rarity: Rarity;
  rarityLabel: string;
  rarityColor: string;
  iconColor: string;
  tier: ItemTier;
  tierBadge: string;
  tierLabel: string;
  tierColor: string;
  requiredClass: ClassId | "all" | null;
  compatibleClasses: ClassId[];
  biomeTheme: BiomeId | null;
  setId: string | null;
  setName: string | null;
  weaponSkillId: string | null;
  weaponSkillSummary: {
    id: string;
    name: string;
    element: CanonicalElement;
    elementName: string;
    cooldown: number;
    shortDesc: string;
  } | null;
  exoticModId: string | null;
  isExotic: boolean;
  dropOnly: boolean;
  isHidden: boolean;
  hiddenSource: ItemDef["hiddenSource"] | null;
  sourceBossId: string | null;
  hiddenDropChance: number | null;
  hiddenHint: string | null;
  isSeasonal: boolean;
  seasonalBannerId: string | null;
  gachaKeyBiome: BiomeId | null;
  pigmentElement: InfusableElement | null;
  exclusiveToMaps: MapId[];
  sellPrice: number;
  buyPrice: number | null;
  dismantleShards: number | null;
  baseStats: StatBonus | null;
  passiveName: string | null;
  passiveDesc: string | null;
  desc: string;
  lore: string | null;
  obtainSources: WikiObtainSource[];
  usedInRecipes: { recipeId: string; resultDefId: string; resultName: string; qty: number; isHidden: boolean }[];
  spoiler: boolean;
  isSpoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiEnemyMapSpawn {
  mapId: MapId;
  mapName: string;
  tierRank: number;
  mapBiome: BiomeId;
  isExpansion: boolean;
  spawnedInCamps: boolean;
  scaledLevel: number;
  scaledHp: number;
  scaledAtk: number;
  scaledDef: number;
  maxBleachShield: number;
  initialBleachShield: number;
}

export interface WikiEnemyEntry {
  id: string;
  name: string;
  biome: BiomeId;
  biomeName: string;
  level: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  isBoss: boolean;
  isWorldBoss: boolean;
  role: string;
  ai: EnemyDef["ai"];
  elementAffinity: CanonicalElement | null;
  elementAffinityName: string | null;
  elementWeakness: CanonicalElement | null;
  elementWeaknessName: string | null;
  baseStats: {
    maxHp: number;
    atk: number;
    def: number;
    spd: number;
    radius: number;
    aggroRadius: number;
    leashRadius: number;
    xp: number;
    gold: [number, number];
    bleachShield: number;
    equipDropChance: number;
    minRarity: Rarity;
  };
  mapSpawns: WikiEnemyMapSpawn[];
  lootMaterials: { itemId: string; itemName: string; chance: number }[];
  drops: MapDropRowJson[];
  hiddenBossDrops: {
    itemId: string;
    itemName: string;
    rarity: Rarity;
    chance: number;
    firstClearGuaranteed: boolean;
    enhanceLevel: number;
  }[];
  codex: {
    chapter: string;
    title: string;
    biomeLabel: string;
    lore: string;
    weaknessHint: string;
  } | null;
  arena: { cx: number; cy: number; radius: number; label: string } | null;
  spoiler: boolean;
  isSpoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiMapEntry {
  id: MapId;
  name: string;
  subtitle: string;
  biome: BiomeId;
  isExpansion: boolean;
  safeZone: boolean;
  minLevel: number;
  recommendedLevel: number;
  difficultyTier: { rank: number; label: string; color: string };
  enemyLevelRange: [number, number] | null;
  size: { columns: number; rows: number; tileSize: number };
  musicId: string;
  spawnDensity: number;
  portals: {
    id: string;
    toMapId: MapId;
    toMapName: string;
    minLevel: number;
    destinationWaypointId: string | null;
  }[];
  waypoints: { id: string; name: string; tx: number; ty: number }[];
  mines: { id: string; label: string; tx: number; ty: number; primaryItemId: string | null }[];
  chests: { id: string; label: string; tx: number; ty: number }[];
  enemies: { id: string; name: string; level: number; isBoss: boolean; isWorldBoss: boolean; spoiler: boolean }[];
  bosses: { id: string; name: string; level: number; isWorldBoss: boolean; spoiler: boolean }[];
  qualityWeights: QualityWeights;
  exclusiveItemIds: string[];
  exclusives: { itemId: string; itemName: string; rarity: Rarity }[];
  pityPoolIds: string[];
  drops: Record<LootSourceKind, MapDropRowJson[]>;
  dropRowCount: number;
  spoiler: boolean;
  isSpoiler: boolean;
}

export interface WikiClassEntry {
  id: ClassId;
  name: string;
  vnName: string;
  role: string;
  weaponType: string;
  accent: string;
  secondary: string;
  baseStats: {
    hp: number;
    atk: number;
    def: number;
    spd: number;
    crit: number;
    critMult: number;
    atkCooldown: number;
    skillCooldown: number;
    dashCooldown: number;
  };
  statGrowth: {
    hp: number;
    atk: number;
    def: number;
    crit: number;
  };
  resource: {
    name: string;
    shortTag: string;
    color: string;
    max: number;
    perLevel: number;
    regenPerSec: number;
    regenDelay: number;
    costs: {
      dash: number;
      sprintPerSec: number;
      charge: number;
      skillE: number;
      skillE2: number;
    };
    passiveRefundDesc: string;
    overdriveGain: {
      lmb: number;
      skillE: number;
      special: number;
      specialDesc: string;
    };
  };
  uiBars: { hp: number; atk: number; spd: number };
  passive: { name: string; desc: string };
  skills: {
    lmb: { name: string; desc: string };
    charge: { name: string; desc: string };
    skill: { name: string; desc: string };
    ult: { name: string; desc: string };
  };
  previewFx: string;
  starterWeaponId: string;
  starterWeaponName: string;
  progressionWeapons: Record<ClassRewardKey, { itemId: string; itemName: string; rarity: Rarity }>;
  compatibleWeapons: {
    weaponId: string;
    weaponName: string;
    rarity: Rarity;
    tier: ItemTier;
    isExotic: boolean;
    isHidden: boolean;
    isSeasonal: boolean;
    skillId: string | null;
    skillName: string | null;
    element: CanonicalElement | null;
    elementName: string | null;
    cooldown: number | null;
    shortDesc: string | null;
    detailDesc: string | null;
    spoiler: boolean;
  }[];
}

export interface WikiWeaponSkillEntry {
  id: string;
  name: string;
  shortDesc: string;
  detailDesc: string;
  iconKey: string;
  cooldown: number;
  element: CanonicalElement;
  elementName: string;
  accent: string;
  weaponIds: string[];
  weapons: { itemId: string; itemName: string; requiredClass: ClassId | "all" | null; spoiler: boolean }[];
}

export interface WikiElementEntry {
  id: CanonicalElement;
  name: string;
  shortLabel: string;
  color: string;
  accent: string;
  role: string;
  mechanic: string;
  isInfusable: boolean;
  isPrism: boolean;
  pigmentId: string | null;
  pigmentName: string | null;
  infuseBonusDesc: string | null;
}

export interface WikiReactionEntry {
  key: string;
  elements: [CanonicalElement, CanonicalElement];
  elementNames: [string, string];
  group: "original" | "expanded" | "prism";
  vnName: string;
  enName: string;
  shortTag: string;
  color: string;
  atkMult: number;
  radiusPx: number;
  summary: string;
}

export interface WikiRecipeEntry {
  id: string;
  resultDefId: string;
  resultName: string;
  resultRarity: Rarity;
  resultTier: ItemTier;
  resultCategory: ItemDef["category"];
  goldCost: number;
  requiredLevel: number | null;
  materials: { defId: string; itemName: string; rarity: Rarity; qty: number }[];
  desc: string;
  isHidden: boolean;
  hiddenUnlockRule: string | null;
  revealMaterialId: string | null;
  revealMaterialName: string | null;
  unlockHint: string | null;
  spoiler: boolean;
  isSpoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiEnhanceLevelEntry {
  level: number;
  goldCost: number;
  materials: { defId: string; itemName: string; qty: number }[];
  baseRate: number;
  catalystEligible: boolean;
  catalystBonusPct: number;
  failPityGain: number;
  milestoneSummary: string | null;
}

export interface WikiInfusionEntry {
  element: InfusableElement;
  label: string;
  elementName: string;
  color: string;
  pigmentId: string;
  pigmentName: string;
  bonusHint: string;
}

export interface WikiFateForgeTierEntry {
  sacrificeRarity: Rarity;
  sacrificeRarityLabel: string;
  goldCost: number;
  odds: { rarity: Rarity; label: string; chance: number }[];
}

export interface WikiQuestEntry {
  id: string;
  title: string;
  chapter: string | null;
  act: number | null;
  category: "main" | "side" | "bounty";
  isMain: boolean;
  repeatable: boolean;
  chainName: string | null;
  recommendedLevel: number | null;
  giverNpcId: string;
  giverNpcName: string;
  prereqQuestId: string | null;
  prereqQuestTitle: string | null;
  summary: string;
  loreNote: string | null;
  objectives: {
    id: string;
    kind: string;
    targetId: string | null;
    targetName: string | null;
    required: number;
    label: string;
  }[];
  rewards: {
    gold: number;
    xp: number;
    items: { defId: string; itemName: string; rarity: Rarity; qty: number }[];
    classRewards: {
      key: ClassRewardKey;
      byClass: Record<ClassId, { itemId: string; itemName: string; rarity: Rarity }>;
    }[];
  };
  spoiler: boolean;
  isSpoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiLoreTabletEntry {
  id: string;
  chapter: string;
  act: number | null;
  title: string;
  biome: BiomeId;
  biomeName: string;
  tx: number;
  ty: number;
  author: string;
  accent: string;
  excerpt: string;
  body: string[];
  rewardXp: number;
  rewardGold: number;
  rewardItem: { defId: string; itemName: string; rarity: Rarity; qty: number } | null;
  spoiler: boolean;
  isSpoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiTrialShrineEntry {
  id: string;
  title: string;
  biome: BiomeId;
  biomeName: string;
  tx: number;
  ty: number;
  mode: string;
  durationSec: number;
  target: number;
  description: string;
  rewardGold: number;
  rewardXp: number;
  spoiler: boolean;
  isSpoiler: boolean;
  spoilerReason: string | null;
}

export interface WikiCatalog {
  version: 1;
  schemaVersion: 1;
  generatedFrom: {
    mapDropsVersion: number;
    mapDropsSchemaVersion: number;
    mapDropsRowCount: number;
    mapDropsTableCount: number;
  };
  stats: {
    itemCount: number;
    enemyCount: number;
    bossCount: number;
    mapCount: number;
    classCount: number;
    weaponSkillCount: number;
    elementCount: number;
    reactionCount: number;
    recipeCount: number;
    questCount: number;
    loreTabletCount: number;
    trialShrineCount: number;
    spoilerCount: number;
  };
  rarities: Record<
    Rarity,
    { label: string; color: string; statMult: number; enhanceMult: number; tier: ItemTier }
  >;
  tiers: Record<
    ItemTier,
    { tier: ItemTier; roman: string; badge: string; label: string; color: string; bg: string }
  >;
  sets: {
    id: string;
    name: string;
    color: string;
    maxPieces: 3 | 4;
    pieceIds: string[];
    twoPieceLabel: string;
    threePieceLabel: string | null;
    fourPieceLabel: string | null;
    threePieceAuraLabel: string | null;
  }[];
  items: WikiItemEntry[];
  enemies: WikiEnemyEntry[];
  maps: WikiMapEntry[];
  lootSystem: {
    luckConfig: MapDropsJson["luckConfig"];
    pityRules: MapDropsJson["pityRules"];
    exclusives: MapDropsJson["exclusives"];
  };
  classes: WikiClassEntry[];
  weaponSkills: WikiWeaponSkillEntry[];
  elements: WikiElementEntry[];
  reactions: WikiReactionEntry[];
  prismRefraction: {
    rule: WikiReactionEntry;
    boltCount: number;
    preservesPrimer: boolean;
    peakPartners: {
      elementId: InfusableElement;
      elementName: string;
      partnerId: InfusableElement;
      partnerName: string;
      reactionKey: string;
      reactionName: string;
    }[];
  };
  forge: {
    recipes: WikiRecipeEntry[];
    enhancement: {
      maxLevel: number;
      catalystShardId: string;
      catalystShardName: string;
      catalystShardCost: number;
      catalystBonusPct: number;
      milestones: { level: number; title: string; summary: string }[];
      levels: WikiEnhanceLevelEntry[];
      rarityMultipliers: Record<Rarity, number>;
    };
    infusion: {
      requiredEnhanceLevel: number;
      goldCost: number;
      elements: WikiInfusionEntry[];
    };
    fateForge: {
      goldCost: number;
      sacrificeCount: number;
      excludedFlags: string[];
      tiers: WikiFateForgeTierEntry[];
      fateDieItemId: string;
      fateDieItemName: string;
      fateDieDesc: string;
    };
  };
  quests: WikiQuestEntry[];
  lore: {
    prologue: { worldName: string; headline: string; paragraphs: string[] };
    tablets: WikiLoreTabletEntry[];
    trialShrines: WikiTrialShrineEntry[];
    bossCodex: {
      enemyId: string;
      chapter: string;
      name: string;
      title: string;
      biomeLabel: string;
      lore: string;
      weaknessHint: string;
      spoiler: boolean;
      isSpoiler: boolean;
    }[];
    npcs: { id: string; name: string; role: string; kind: string; tx: number; ty: number; greeting: string }[];
  };
}

// =========================================================================
// HELPERS & DERIVATIONS
// =========================================================================

const REGION_SCALE_BY_BIOME: Record<BiomeId, number> = {
  town: 1,
  meadow: 1,
  quartz: 1.1,
  amber: 1.22,
  ruins: 1.35,
};

const SOURCE_KIND_ORDER: readonly LootSourceKind[] = ["enemy", "boss", "chest", "mine"];
const CLASS_REWARD_KEYS: readonly ClassRewardKey[] = [
  "starter_weapon",
  "meadow_weapon",
  "quartz_weapon",
  "amber_weapon",
  "ruins_weapon",
];

function parseRomanAct(chapter?: string): number | null {
  if (!chapter) return null;
  if (/\bHỒI V\b/.test(chapter)) return 5;
  if (/\bHỒI IV\b/.test(chapter)) return 4;
  if (/\bHỒI III\b/.test(chapter)) return 3;
  if (/\bHỒI II\b/.test(chapter)) return 2;
  if (/\bHỒI I\b/.test(chapter)) return 1;
  return null;
}

function getItemSpoilerInfo(def: ItemDef): { spoiler: boolean; reason: string | null } {
  if (def.sourceBossId === "boss_the_eraser" || def.id === "mat_origin_star" || def.id === "mat_eclipse_heart") {
    return { spoiler: true, reason: "Chiến lợi phẩm hậu kỳ Hồi V" };
  }
  if (def.isHidden) {
    if (def.craftRecipe?.revealMaterialId === "mat_origin_star") {
      return { spoiler: true, reason: "Cổ vật ẩn hậu kỳ Hồi V" };
    }
    return { spoiler: true, reason: "Vật phẩm ẩn bí mật" };
  }
  return { spoiler: false, reason: null };
}

function getEnemySpoilerInfo(def: EnemyDef): { spoiler: boolean; reason: string | null } {
  if (def.id === "boss_the_eraser" || def.isWorldBoss) {
    return { spoiler: true, reason: "Đại Trùm Cuối Hồi V" };
  }
  if (def.biome === "ruins") {
    return { spoiler: true, reason: "Kẻ địch khu vực Hồi V — Phế Tích Vô Sắc" };
  }
  return { spoiler: false, reason: null };
}

function computeMapSpawnForEnemy(enemy: EnemyDef, mapId: MapId): WikiEnemyMapSpawn {
  const map = MAP_CATALOG[mapId];
  const isExpansion = Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, mapId);
  const regionScale = REGION_SCALE_BY_BIOME[map.biome] ?? 1;
  const bossScale = enemy.isBoss ? 1.15 : 1;

  let scaledHp = Math.round(enemy.maxHp * regionScale * bossScale);
  let scaledAtk = Math.round(enemy.atk * (1 + (regionScale - 1) * 0.45) * (enemy.isBoss ? 1.1 : 1));
  let scaledDef = Math.round(enemy.def * (1 + (regionScale - 1) * 0.35) * (enemy.isBoss ? 1.08 : 1));
  const maxBleachShield = Math.round(
    (enemy.bleachShield ?? 0) * (1 + (regionScale - 1) * 0.5) * (enemy.isBoss ? 1.1 : 1)
  );
  const initialBleachShield = enemy.isBoss ? Math.round(maxBleachShield * 0.4) : maxBleachShield;
  let scaledLevel = enemy.level;
  let spawnedInCamps = true;

  if (isExpansion) {
    const expMap = EXPANSION_MAPS[mapId as ExpansionMapId];
    const levelSpan = expMap.enemyLevelRange[1] - expMap.enemyLevelRange[0] + 1;
    if (enemy.isBoss && expMap.bossIds.includes(enemy.id)) {
      scaledLevel = expMap.enemyLevelRange[1];
    } else {
      const candidateCount = expMap.waypoints.slice(1).length + expMap.mines.length + expMap.chests.length;
      const campCount =
        mapId === "dungeon_sanctum"
          ? 5
          : Math.min(candidateCount, Math.max(2, Math.round(expMap.spawnDensity * 4)));
      const campIdx = expMap.enemyIds.findIndex((id, idx) => idx < campCount && id === enemy.id);
      if (campIdx >= 0) {
        scaledLevel = expMap.enemyLevelRange[0] + (campIdx % levelSpan);
      } else {
        spawnedInCamps = false;
        scaledLevel = Math.max(expMap.enemyLevelRange[0], Math.min(expMap.enemyLevelRange[1], enemy.level));
      }
    }
    const statScale = Math.max(0.6, Math.min(2.2, 1 + (scaledLevel - enemy.level) * 0.07));
    scaledHp = Math.round(scaledHp * statScale);
    scaledAtk = Math.round(scaledAtk * statScale);
    scaledDef = Math.round(scaledDef * statScale);
  }

  return {
    mapId,
    mapName: map.name,
    tierRank: map.difficultyTier.rank,
    mapBiome: map.biome,
    isExpansion,
    spawnedInCamps,
    scaledLevel,
    scaledHp,
    scaledAtk,
    scaledDef,
    maxBleachShield,
    initialBleachShield,
  };
}

function buildEnhancementLevelsFromLiveForge(): {
  levels: WikiEnhanceLevelEntry[];
  milestones: { level: number; title: string; summary: string }[];
} {
  const forge = new ForgeSystem();
  const inv = new InventorySystem();
  const quests = new QuestSystem();
  quests.reset();
  inv.gold = 999999;
  for (const matId of [
    "mat_iron_ore",
    "mat_glitch_core",
    "mat_quartz_shard",
    "mat_amber_gem",
    "mat_void_prism",
    "mat_prism_shard",
  ]) {
    inv.addItem(matId, 999, 0);
  }

  const levels: WikiEnhanceLevelEntry[] = [];
  const milestoneNoteByLevel = new Map<number, string>([
    [3, "Tôi Luyện: Vũ khí +10% Phá Giáp Trắng; Giày +6 Thể Lực; Mũ/Giáp +15 HP & +2 DEF."],
    [5, "Mở Khe 8 Sắc Tố (40G + 1 Bột Sắc Tố) & mở mốc +3% Crit."],
    [7, "Hào Quang: Vũ khí -15% Thể Lực Tụ Lực; Giày +15 Thể Lực; Phụ Kiện -10% hồi chiêu [E]."],
    [10, "Thức Tỉnh Lăng Kính: +10% ELEM, +3% Crit; Vũ khí +8 ATK, +20% Phá Giáp & kích Khúc Xạ Cầu Vồng."],
  ]);

  for (let level = 1; level <= MAX_ENHANCE_LEVEL; level++) {
    const sample = createItemInstance("wpn_starter", 1, level - 1);
    inv.bag.push(sample);
    const baseInfo = forge.getEnhanceInfo(sample, inv, false);
    const catInfo = forge.getEnhanceInfo(sample, inv, true);
    let failPityGain = 0;

    if (baseInfo.baseRate < 100) {
      const origRandom = Math.random;
      try {
        Math.random = () => 0.999999;
        const res = forge.enhanceItem(sample.uid, inv, quests, false);
        failPityGain = res.newPityBonus ?? 0;
      } finally {
        Math.random = origRandom;
      }
    }

    levels.push({
      level,
      goldCost: baseInfo.goldCost,
      materials: baseInfo.materials.map((m) => ({
        defId: m.defId,
        itemName: ITEMS[m.defId]?.name ?? m.defId,
        qty: m.qty,
      })),
      baseRate: baseInfo.baseRate,
      catalystEligible: catInfo.canUseCatalyst,
      catalystBonusPct: catInfo.catalystBonus,
      failPityGain,
      milestoneSummary: milestoneNoteByLevel.get(level) ?? null,
    });
  }

  // Cross-check milestone labels against live getItemMilestoneSummary output
  const sampleNotes = getItemMilestoneSummary(createItemInstance("wpn_starter", 1, 0));
  const milestones = [
    { level: 3, title: "[+3 Tôi Luyện]", summary: sampleNotes[0] ?? milestoneNoteByLevel.get(3)! },
    { level: 5, title: "[+5 Khe 8 Sắc Tố]", summary: sampleNotes[1] ?? milestoneNoteByLevel.get(5)! },
    { level: 7, title: "[+7 Hào Quang]", summary: sampleNotes[2] ?? milestoneNoteByLevel.get(7)! },
    { level: 10, title: "[+10 Thức Tỉnh Lăng Kính]", summary: sampleNotes[3] ?? milestoneNoteByLevel.get(10)! },
  ];

  return { levels, milestones };
}

function buildFateForgeTiersFromLiveForge(): WikiFateForgeTierEntry[] {
  const forge = new ForgeSystem();
  const rarities: readonly Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];
  const tiers: WikiFateForgeTierEntry[] = [];

  for (const r of rarities) {
    const candidate = Object.values(ITEMS).find(
      (it) => it.category === "equipment" && it.rarity === r && !it.dropOnly && !it.isHidden && !it.seasonalBannerId
    );
    if (!candidate) continue;
    const inv = new InventorySystem();
    inv.gold = 999999;
    const uids: string[] = [];
    for (let i = 0; i < RANDOM_FORGE_SACRIFICE_COUNT; i++) {
      const inst = createItemInstance(candidate.id, 1, 0);
      inv.bag.push(inst);
      uids.push(inst.uid);
    }
    const info = forge.getRandomForgeInfo(uids, inv);
    tiers.push({
      sacrificeRarity: r,
      sacrificeRarityLabel: RARITY_INFO[r].label,
      goldCost: RANDOM_FORGE_GOLD_COST,
      odds: info.odds.map((o) => ({
        rarity: o.rarity,
        label: RARITY_INFO[o.rarity].label,
        chance: o.chance,
      })),
    });
  }

  return tiers;
}

export function validateMapDropsPayload(mapDrops: MapDropsJson): void {
  const errors: string[] = [];
  if (!mapDrops || mapDrops.version !== 1 || typeof mapDrops.schemaVersion !== "number" || mapDrops.schemaVersion < 2) {
    errors.push("map-drops.json has invalid version/schemaVersion");
  }
  if (!mapDrops.validation || mapDrops.validation.gaps !== 0) {
    errors.push(`map-drops.json reports non-zero validation gaps (${mapDrops?.validation?.gaps ?? "missing"})`);
  }
  for (const mapId of Object.keys(MAP_CATALOG) as MapId[]) {
    if (!mapDrops.registry?.[mapId]) {
      errors.push(`map-drops.json registry missing mapId '${mapId}'`);
    }
    if (!mapDrops.matrix?.[mapId]) {
      errors.push(`map-drops.json matrix missing mapId '${mapId}'`);
    }
  }
  for (const row of mapDrops.sources ?? []) {
    if (!MAP_CATALOG[row.mapId]) {
      errors.push(`map-drops.json row references unknown mapId '${row.mapId}'`);
    }
    const item = ITEMS[row.itemId];
    if (!item) {
      errors.push(`map-drops.json row references unknown itemId '${row.itemId}'`);
    } else if (item.name !== row.itemName) {
      errors.push(`map-drops.json row itemName mismatch for '${row.itemId}': '${row.itemName}' vs '${item.name}'`);
    }
    if ((row.sourceKind === "enemy" || row.sourceKind === "boss") && !ENEMIES[row.sourceId]) {
      errors.push(`map-drops.json ${row.sourceKind} row references unknown enemy '${row.sourceId}'`);
    }
    if (!Number.isFinite(row.chance) || row.chance < 0 || row.chance > 1) {
      errors.push(`map-drops.json row '${row.mapId}/${row.sourceKind}/${row.sourceId}/${row.itemId}' invalid chance=${row.chance}`);
    }
    if (row.pityPoolId && !mapDrops.pityRules?.[row.pityPoolId]) {
      errors.push(`map-drops.json row references missing pityPoolId '${row.pityPoolId}'`);
    }
  }
  for (const ex of mapDrops.exclusives?.items ?? []) {
    if (!ITEMS[ex.itemId]) {
      errors.push(`map-drops.json exclusives references unknown itemId '${ex.itemId}'`);
    }
  }
  if (errors.length > 0) {
    throw new Error(`map-drops.json validation failed (${errors.length} issue(s)):\n- ${errors.join("\n- ")}`);
  }
}

export function validateWikiCatalog(catalog: WikiCatalog): void {
  const errors: string[] = [];
  const itemIds = new Set(catalog.items.map((i) => i.id));
  const enemyIds = new Set(catalog.enemies.map((e) => e.id));
  const mapIds = new Set(catalog.maps.map((m) => m.id));
  const skillIds = new Set(catalog.weaponSkills.map((s) => s.id));
  const recipeIds = new Set(catalog.forge.recipes.map((r) => r.id));
  const questIds = new Set(catalog.quests.map((q) => q.id));
  const loreIds = new Set(catalog.lore.tablets.map((t) => t.id));
  const bannerIds = new Set(GACHA_BANNERS.map((b) => b.id));
  const elementIds = new Set(catalog.elements.map((e) => e.id));

  for (const item of catalog.items) {
    if (item.weaponSkillId && !skillIds.has(item.weaponSkillId)) {
      errors.push(`Item '${item.id}' references unknown weaponSkillId '${item.weaponSkillId}'`);
    }
    if (item.sourceBossId && !enemyIds.has(item.sourceBossId)) {
      errors.push(`Item '${item.id}' references unknown sourceBossId '${item.sourceBossId}'`);
    }
    if (item.seasonalBannerId && !bannerIds.has(item.seasonalBannerId)) {
      errors.push(`Item '${item.id}' references unknown seasonalBannerId '${item.seasonalBannerId}'`);
    }
    for (const mid of item.exclusiveToMaps) {
      if (!mapIds.has(mid)) {
        errors.push(`Item '${item.id}' references unknown exclusiveToMaps '${mid}'`);
      }
    }
    for (const src of item.obtainSources) {
      if (src.mapId && !mapIds.has(src.mapId)) {
        errors.push(`Item '${item.id}' obtainSource references unknown mapId '${src.mapId}'`);
      }
      if (src.enemyId && !enemyIds.has(src.enemyId)) {
        errors.push(`Item '${item.id}' obtainSource references unknown enemyId '${src.enemyId}'`);
      }
      if (src.recipeId && !recipeIds.has(src.recipeId)) {
        errors.push(`Item '${item.id}' obtainSource references unknown recipeId '${src.recipeId}'`);
      }
      if (src.questId && !questIds.has(src.questId)) {
        errors.push(`Item '${item.id}' obtainSource references unknown questId '${src.questId}'`);
      }
      if (src.loreId && !loreIds.has(src.loreId)) {
        errors.push(`Item '${item.id}' obtainSource references unknown loreId '${src.loreId}'`);
      }
    }
    for (const used of item.usedInRecipes) {
      if (!recipeIds.has(used.recipeId) || !itemIds.has(used.resultDefId)) {
        errors.push(`Item '${item.id}' usedInRecipes references unknown recipe '${used.recipeId}'`);
      }
    }
  }

  for (const enemy of catalog.enemies) {
    if (enemy.elementAffinity && !elementIds.has(enemy.elementAffinity)) {
      errors.push(`Enemy '${enemy.id}' references unknown elementAffinity '${enemy.elementAffinity}'`);
    }
    if (enemy.elementWeakness && !elementIds.has(enemy.elementWeakness)) {
      errors.push(`Enemy '${enemy.id}' references unknown elementWeakness '${enemy.elementWeakness}'`);
    }
    for (const spawn of enemy.mapSpawns) {
      if (!mapIds.has(spawn.mapId)) {
        errors.push(`Enemy '${enemy.id}' mapSpawns references unknown mapId '${spawn.mapId}'`);
      }
    }
    for (const mat of enemy.lootMaterials) {
      if (!itemIds.has(mat.itemId)) {
        errors.push(`Enemy '${enemy.id}' lootMaterials references unknown itemId '${mat.itemId}'`);
      }
    }
    for (const row of enemy.drops) {
      if (!itemIds.has(row.itemId) || !mapIds.has(row.mapId)) {
        errors.push(`Enemy '${enemy.id}' drop references unknown itemId '${row.itemId}' or mapId '${row.mapId}'`);
      }
    }
    for (const hid of enemy.hiddenBossDrops) {
      if (!itemIds.has(hid.itemId)) {
        errors.push(`Enemy '${enemy.id}' hiddenBossDrops references unknown itemId '${hid.itemId}'`);
      }
    }
  }

  for (const map of catalog.maps) {
    for (const p of map.portals) {
      if (!mapIds.has(p.toMapId)) {
        errors.push(`Map '${map.id}' portal '${p.id}' points to unknown toMapId '${p.toMapId}'`);
      }
    }
    for (const e of map.enemies) {
      if (!enemyIds.has(e.id)) errors.push(`Map '${map.id}' references unknown enemy '${e.id}'`);
    }
    for (const b of map.bosses) {
      if (!enemyIds.has(b.id)) errors.push(`Map '${map.id}' references unknown boss '${b.id}'`);
    }
    for (const ex of map.exclusives) {
      if (!itemIds.has(ex.itemId)) errors.push(`Map '${map.id}' exclusive references unknown item '${ex.itemId}'`);
    }
    for (const kind of SOURCE_KIND_ORDER) {
      for (const row of map.drops[kind]) {
        if (!itemIds.has(row.itemId)) {
          errors.push(`Map '${map.id}' ${kind} drop references unknown itemId '${row.itemId}'`);
        }
      }
    }
  }

  for (const cls of catalog.classes) {
    if (!itemIds.has(cls.starterWeaponId)) {
      errors.push(`Class '${cls.id}' references unknown starterWeaponId '${cls.starterWeaponId}'`);
    }
    for (const w of cls.compatibleWeapons) {
      if (!itemIds.has(w.weaponId)) {
        errors.push(`Class '${cls.id}' compatibleWeapons references unknown itemId '${w.weaponId}'`);
      }
      if (w.skillId && !skillIds.has(w.skillId)) {
        errors.push(`Class '${cls.id}' weapon '${w.weaponId}' references unknown skillId '${w.skillId}'`);
      }
    }
  }

  for (const el of catalog.elements) {
    if (el.pigmentId && !itemIds.has(el.pigmentId)) {
      errors.push(`Element '${el.id}' references unknown pigmentId '${el.pigmentId}'`);
    }
  }
  for (const r of catalog.reactions) {
    for (const el of r.elements) {
      if (!elementIds.has(el)) {
        errors.push(`Reaction '${r.key}' references unknown element '${el}'`);
      }
    }
  }

  for (const recipe of catalog.forge.recipes) {
    if (!itemIds.has(recipe.resultDefId)) {
      errors.push(`Recipe '${recipe.id}' references unknown resultDefId '${recipe.resultDefId}'`);
    }
    if (recipe.revealMaterialId && !itemIds.has(recipe.revealMaterialId)) {
      errors.push(`Recipe '${recipe.id}' references unknown revealMaterialId '${recipe.revealMaterialId}'`);
    }
    for (const m of recipe.materials) {
      if (!itemIds.has(m.defId)) {
        errors.push(`Recipe '${recipe.id}' material references unknown itemId '${m.defId}'`);
      }
    }
  }
  for (const lv of catalog.forge.enhancement.levels) {
    for (const m of lv.materials) {
      if (!itemIds.has(m.defId)) {
        errors.push(`Enhancement level +${lv.level} references unknown itemId '${m.defId}'`);
      }
    }
  }
  for (const inf of catalog.forge.infusion.elements) {
    if (!itemIds.has(inf.pigmentId)) {
      errors.push(`Infusion '${inf.element}' references unknown pigmentId '${inf.pigmentId}'`);
    }
  }

  for (const q of catalog.quests) {
    if (q.prereqQuestId && !questIds.has(q.prereqQuestId)) {
      errors.push(`Quest '${q.id}' references unknown prereqQuestId '${q.prereqQuestId}'`);
    }
    for (const obj of q.objectives) {
      if (obj.kind === "kill_enemy" && obj.targetId && !enemyIds.has(obj.targetId)) {
        errors.push(`Quest '${q.id}' objective references unknown enemyId '${obj.targetId}'`);
      }
    }
    for (const it of q.rewards.items) {
      if (!itemIds.has(it.defId)) {
        errors.push(`Quest '${q.id}' reward references unknown itemId '${it.defId}'`);
      }
    }
  }

  for (const tab of catalog.lore.tablets) {
    if (!mapIds.has(tab.biome)) {
      errors.push(`Lore '${tab.id}' references unknown biome '${tab.biome}'`);
    }
    if (tab.rewardItem && !itemIds.has(tab.rewardItem.defId)) {
      errors.push(`Lore '${tab.id}' rewardItem references unknown itemId '${tab.rewardItem.defId}'`);
    }
  }
  for (const shrine of catalog.lore.trialShrines) {
    if (!mapIds.has(shrine.biome)) {
      errors.push(`Trial shrine '${shrine.id}' references unknown biome '${shrine.biome}'`);
    }
  }
  for (const codex of catalog.lore.bossCodex) {
    if (!enemyIds.has(codex.enemyId)) {
      errors.push(`Boss codex '${codex.enemyId}' references unknown enemyId`);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Wiki catalog cross-reference validation failed (${errors.length} issue(s)):\n- ${errors.join("\n- ")}`);
  }
}

export async function readMapDropsJson(cwd = process.cwd()): Promise<MapDropsJson> {
  const path = join(cwd, "public", "data", "map-drops.json");
  const raw = await readFile(path, "utf8");
  const parsed = JSON.parse(raw) as MapDropsJson;
  validateMapDropsPayload(parsed);
  return parsed;
}

export function buildWikiCatalogFromMapDrops(mapDrops: MapDropsJson): WikiCatalog {
  validateMapDropsPayload(mapDrops);

  const starterWeaponIds = new Set(Object.values(STARTER_WEAPON_BY_CLASS));
  const merchantStockSet = new Set(MERCHANT_STOCK);
  const npcById = new Map(TOWN_NPCS.map((n) => [n.id, n]));
  const questById = new Map(QUESTS.map((q) => [q.id, q]));
  const resourceById = new Map(WORLD_RESOURCES.map((r) => [r.id, r]));
  const campById = new Map(WORLD_CAMPS.map((c) => [c.id, c]));
  const waypointById = new Map(WAYPOINTS.map((w) => [w.id, w]));

  // Build lookup indexes for item obtain sources & recipe usage
  const dropRowsByItem = new Map<string, MapDropRowJson[]>();
  const dropRowsByEnemy = new Map<string, MapDropRowJson[]>();
  const dropRowsByMapKind = new Map<MapId, Record<LootSourceKind, MapDropRowJson[]>>();

  for (const mapId of Object.keys(MAP_CATALOG) as MapId[]) {
    dropRowsByMapKind.set(mapId, { enemy: [], boss: [], chest: [], mine: [] });
  }
  for (const row of mapDrops.sources) {
    const byItem = dropRowsByItem.get(row.itemId) ?? [];
    byItem.push(row);
    dropRowsByItem.set(row.itemId, byItem);

    if (row.sourceKind === "enemy" || row.sourceKind === "boss") {
      const byEnemy = dropRowsByEnemy.get(row.sourceId) ?? [];
      byEnemy.push(row);
      dropRowsByEnemy.set(row.sourceId, byEnemy);
    }

    dropRowsByMapKind.get(row.mapId)![row.sourceKind].push(row);
  }

  const recipesByResult = new Map<string, typeof FORGE_RECIPES>();
  const usedInRecipesByMat = new Map<
    string,
    { recipeId: string; resultDefId: string; resultName: string; qty: number; isHidden: boolean }[]
  >();
  for (const rec of FORGE_RECIPES) {
    const list = recipesByResult.get(rec.resultDefId) ?? [];
    list.push(rec);
    recipesByResult.set(rec.resultDefId, list);
    const isHidden = Boolean(rec.isHidden || rec.isHiddenRecipe);
    const resultName = ITEMS[rec.resultDefId]?.name ?? rec.resultDefId;
    for (const mat of rec.materials) {
      const matList = usedInRecipesByMat.get(mat.defId) ?? [];
      matList.push({
        recipeId: rec.id,
        resultDefId: rec.resultDefId,
        resultName,
        qty: mat.qty,
        isHidden,
      });
      usedInRecipesByMat.set(mat.defId, matList);
    }
  }

  const gachaByItem = new Map<string, { bannerId: string; bannerName: string; featured: boolean; keyItemId: string }[]>();
  for (const banner of GACHA_BANNERS) {
    for (const entry of banner.pool) {
      const list = gachaByItem.get(entry.itemId) ?? [];
      list.push({
        bannerId: banner.id,
        bannerName: banner.name,
        featured: Boolean(entry.featured),
        keyItemId: banner.keyItemId,
      });
      gachaByItem.set(entry.itemId, list);
    }
  }

  const questsByItem = new Map<string, { questId: string; questTitle: string }[]>();
  for (const q of QUESTS) {
    for (const rewardItem of q.rewards.items ?? []) {
      const list = questsByItem.get(rewardItem.defId) ?? [];
      list.push({ questId: q.id, questTitle: q.title });
      questsByItem.set(rewardItem.defId, list);
    }
    for (const classRewardKey of q.rewards.classRewards ?? []) {
      for (const cls of CLASSES) {
        const resolvedId = resolveClassReward(cls.id, classRewardKey);
        const list = questsByItem.get(resolvedId) ?? [];
        if (!list.some((x) => x.questId === q.id)) {
          list.push({ questId: q.id, questTitle: q.title });
        }
        questsByItem.set(resolvedId, list);
      }
    }
  }

  const loreByItem = new Map<string, { loreId: string; loreTitle: string }[]>();
  for (const tab of LORE_TABLETS) {
    if (tab.rewardItem) {
      const list = loreByItem.get(tab.rewardItem.defId) ?? [];
      list.push({ loreId: tab.id, loreTitle: tab.title });
      loreByItem.set(tab.rewardItem.defId, list);
    }
  }

  const eventByItem = new Map<string, { label: string; note?: string }[]>();
  const addEventSource = (itemId: string, label: string, note?: string) => {
    const list = eventByItem.get(itemId) ?? [];
    if (!list.some((x) => x.label === label)) {
      list.push({ label, note });
      eventByItem.set(itemId, list);
    }
  };
  for (const task of SAMPLE_FESTIVAL_EVENT.tasks) {
    for (const ri of task.rewardItems ?? []) {
      addEventSource(ri.defId, `Sự Kiện ${SAMPLE_FESTIVAL_EVENT.title} · Nhiệm vụ "${task.title}"`);
    }
  }
  for (const ms of SAMPLE_FESTIVAL_EVENT.milestones) {
    for (const ri of ms.rewards.items ?? []) {
      addEventSource(ri.defId, `Sự Kiện ${SAMPLE_FESTIVAL_EVENT.title} · Mốc "${ms.title}"`);
    }
  }
  for (const offer of SAMPLE_FESTIVAL_EVENT.shopItems) {
    addEventSource(
      offer.itemId,
      `Cửa Hàng Sự Kiện ${SAMPLE_FESTIVAL_EVENT.title} (${offer.cost} ${SAMPLE_FESTIVAL_EVENT.currencyName})`,
      `Giới hạn ${offer.purchaseLimitPerUser} lần`
    );
  }

  // 1. ITEMS
  const categoryOrder: Record<ItemDef["category"], number> = {
    equipment: 0,
    consumable: 1,
    material: 2,
  };
  const items: WikiItemEntry[] = Object.values(ITEMS)
    .sort((a, b) => {
      const ta = getItemTier(a);
      const tb = getItemTier(b);
      if (ta !== tb) return ta - tb;
      const ca = categoryOrder[a.category];
      const cb = categoryOrder[b.category];
      if (ca !== cb) return ca - cb;
      return a.id.localeCompare(b.id, "en");
    })
    .map((def) => {
      const tier = getItemTier(def);
      const tierInfo = TIER_INFO[tier];
      const rarityInfo = RARITY_INFO[def.rarity];
      const skillId = def.slot === "weapon" ? getWeaponSkillId(def.id) : null;
      const skillDef = skillId ? WEAPON_SKILLS[skillId] : null;
      const compatibleClasses =
        def.category === "equipment"
          ? CLASSES.filter((c) => canClassEquip(def, c.id)).map((c) => c.id)
          : [];
      const obtainSources: WikiObtainSource[] = [];

      if (starterWeaponIds.has(def.id)) {
        obtainSources.push({
          kind: "starter",
          label: "Rương Khởi Đầu [F] (Thị Trấn) & Nhiệm vụ Khởi Đầu Tay Không",
        });
      }

      for (const row of dropRowsByItem.get(def.id) ?? []) {
        obtainSources.push({
          kind: "drop",
          label: `${row.mapName} — ${row.sourceName}`,
          mapId: row.mapId,
          mapName: row.mapName,
          sourceKind: row.sourceKind,
          enemyId: row.sourceKind === "enemy" || row.sourceKind === "boss" ? row.sourceId : undefined,
          enemyName: row.sourceKind === "enemy" || row.sourceKind === "boss" ? row.sourceName : undefined,
          chance: row.chance,
          guaranteed: row.guaranteed,
          minQty: row.minQty,
          maxQty: row.maxQty,
          enhanceLevel: row.enhanceLevel,
          firstClearOnly: row.firstClearOnly,
          requiresRestoredBiome: row.requiresRestoredBiome,
          minPlayerLevel: row.minPlayerLevel,
          pityPoolId: row.pityPoolId,
        });
      }

      if (def.hiddenSource === "boss_only" && def.sourceBossId) {
        const boss = ENEMIES[def.sourceBossId];
        if (boss) {
          obtainSources.push({
            kind: "boss_hidden",
            label: `Rơi độc quyền từ ${boss.name} (100% lần đầu${def.id === "hm_eclipse_crown" ? " — 5% đặc biệt" : ""})`,
            enemyId: boss.id,
            enemyName: boss.name,
            mapId: boss.biome,
            mapName: MAP_CATALOG[boss.biome].name,
            chance: def.hiddenDropChance ?? 0.35,
            firstClearOnly: def.id !== "hm_eclipse_crown",
          });
        }
      }

      for (const rec of recipesByResult.get(def.id) ?? []) {
        obtainSources.push({
          kind: "recipe",
          label: `Lò Rèn Lăng Kính (${rec.goldCost}G)`,
          recipeId: rec.id,
          goldCost: rec.goldCost,
          note: rec.isHidden || rec.isHiddenRecipe ? rec.unlockHint ?? "Công thức ẩn" : undefined,
        });
      }

      for (const g of gachaByItem.get(def.id) ?? []) {
        obtainSources.push({
          kind: "gacha",
          label: `${g.bannerName}${g.featured ? " (Featured)" : ""}`,
          bannerId: g.bannerId,
        });
      }

      if (merchantStockSet.has(def.id)) {
        obtainSources.push({
          kind: "shop",
          label: "Cửa Tiệm Thương Nhân Mira (Thị Trấn)",
          goldCost: def.buyPrice ?? def.sellPrice * 2,
        });
      }

      for (const q of questsByItem.get(def.id) ?? []) {
        obtainSources.push({
          kind: "quest",
          label: `Nhiệm vụ: ${q.questTitle}`,
          questId: q.questId,
        });
      }

      for (const l of loreByItem.get(def.id) ?? []) {
        obtainSources.push({
          kind: "lore",
          label: `Bia Ký: ${l.loreTitle}`,
          loreId: l.loreId,
        });
      }

      for (const ev of eventByItem.get(def.id) ?? []) {
        obtainSources.push({
          kind: "event",
          label: ev.label,
          note: ev.note,
        });
      }
      if (obtainSources.length === 0 && def.eventOnly) {
        obtainSources.push({
          kind: "event",
          label: "Độc quyền Sự Kiện LiveOps / Gift Code",
        });
      }

      if (
        obtainSources.length === 0 &&
        def.category === "equipment" &&
        !def.isHidden &&
        !def.dropOnly &&
        !def.seasonalBannerId
      ) {
        obtainSources.push({
          kind: "drop",
          label: "Rơi ngẫu nhiên theo Phẩm Chất từ Quái / Rương / Lò Rèn Vận Mệnh",
        });
      }

      const spoilerInfo = getItemSpoilerInfo(def);

      return {
        id: def.id,
        name: def.name,
        category: def.category,
        slot: def.slot ?? null,
        slotLabel: def.slot ? SLOT_LABELS[def.slot] : null,
        rarity: def.rarity,
        rarityLabel: rarityInfo.label,
        rarityColor: rarityInfo.color,
        iconColor: def.iconColor,
        tier,
        tierBadge: tierInfo.badge,
        tierLabel: tierInfo.label,
        tierColor: tierInfo.color,
        requiredClass: def.requiredClass ?? null,
        compatibleClasses,
        biomeTheme: def.biomeTheme ?? null,
        setId: def.setId ?? null,
        setName: def.setId ? ALL_SET_BONUSES[def.setId]?.name ?? def.setId : null,
        weaponSkillId: skillId,
        weaponSkillSummary: skillDef
          ? {
              id: skillDef.id,
              name: skillDef.name,
              element: skillDef.element,
              elementName: ELEMENT_META[skillDef.element].name,
              cooldown: skillDef.cooldown,
              shortDesc: skillDef.shortDesc,
            }
          : null,
        exoticModId: def.exoticModId ?? null,
        isExotic: Boolean(def.dropOnly || def.exoticModId),
        dropOnly: Boolean(def.dropOnly),
        isHidden: Boolean(def.isHidden),
        hiddenSource: def.hiddenSource ?? null,
        sourceBossId: def.sourceBossId ?? null,
        hiddenDropChance: def.hiddenDropChance ?? null,
        hiddenHint: def.hiddenHint ?? null,
        isSeasonal: Boolean(def.seasonalBannerId),
        seasonalBannerId: def.seasonalBannerId ?? null,
        gachaKeyBiome: def.gachaKeyBiome ?? null,
        pigmentElement: def.pigmentElement ?? null,
        exclusiveToMaps: [...(def.exclusiveToMaps ?? [])].sort((a, b) => a.localeCompare(b, "en")),
        sellPrice: def.sellPrice,
        buyPrice: def.buyPrice ?? null,
        dismantleShards: def.category === "equipment" ? getDismantleShardYield(createItemInstance(def.id, 1, 0)) : null,
        baseStats: def.baseStats ?? null,
        passiveName: def.passive?.name ?? null,
        passiveDesc: def.passiveDesc ?? def.passive?.description ?? null,
        desc: def.desc,
        lore: def.lore ?? null,
        obtainSources,
        usedInRecipes: (usedInRecipesByMat.get(def.id) ?? []).sort((a, b) =>
          a.recipeId.localeCompare(b.recipeId, "en")
        ),
        spoiler: spoilerInfo.spoiler,
        isSpoiler: spoilerInfo.spoiler,
        spoilerReason: spoilerInfo.reason,
      };
    });

  const itemSpoilerById = new Map(items.map((i) => [i.id, i.spoiler]));

  // 2. ENEMIES & BOSSES
  const codexByEnemyId = new Map(BOSS_CODEX.map((c) => [c.enemyId, c]));
  const hiddenDropsByBoss = new Map<string, WikiEnemyEntry["hiddenBossDrops"]>();
  for (const item of Object.values(HIDDEN_ITEMS)) {
    if (item.hiddenSource === "boss_only" && item.sourceBossId) {
      const list = hiddenDropsByBoss.get(item.sourceBossId) ?? [];
      list.push({
        itemId: item.id,
        itemName: item.name,
        rarity: item.rarity,
        chance: item.hiddenDropChance ?? 0.35,
        firstClearGuaranteed: true,
        enhanceLevel: item.rarity === "legendary" ? 3 : 2,
      });
      hiddenDropsByBoss.set(item.sourceBossId, list);
    }
  }
  const eclipseCrown = ITEMS.hm_eclipse_crown;
  if (eclipseCrown) {
    const list = hiddenDropsByBoss.get("boss_the_eraser") ?? [];
    list.push({
      itemId: eclipseCrown.id,
      itemName: eclipseCrown.name,
      rarity: eclipseCrown.rarity,
      chance: eclipseCrown.hiddenDropChance ?? 0.05,
      firstClearGuaranteed: false,
      enhanceLevel: 0,
    });
    hiddenDropsByBoss.set("boss_the_eraser", list);
  }

  const orderedMapIds = (Object.keys(MAP_CATALOG) as MapId[]).sort((a, b) => {
    const ma = MAP_CATALOG[a];
    const mb = MAP_CATALOG[b];
    if (ma.difficultyTier.rank !== mb.difficultyTier.rank) {
      return ma.difficultyTier.rank - mb.difficultyTier.rank;
    }
    if (ma.minLevel !== mb.minLevel) return ma.minLevel - mb.minLevel;
    return a.localeCompare(b, "en");
  });

  const enemies: WikiEnemyEntry[] = Object.values(ENEMIES)
    .sort((a, b) => {
      if (a.level !== b.level) return a.level - b.level;
      const ra = a.isWorldBoss ? 2 : a.isBoss ? 1 : 0;
      const rb = b.isWorldBoss ? 2 : b.isBoss ? 1 : 0;
      if (ra !== rb) return ra - rb;
      return a.id.localeCompare(b.id, "en");
    })
    .map((def) => {
      const role = def.isWorldBoss
        ? "World Boss"
        : def.isBoss
          ? "Boss Vùng"
          : def.ai.startsWith("mini_")
            ? "Boss Phụ"
            : "Quái Thường";
      const mapSpawns: WikiEnemyMapSpawn[] = [];
      for (const mapId of orderedMapIds) {
        const mapDef = MAP_CATALOG[mapId];
        if (mapDef.enemyIds.includes(def.id) || mapDef.bossIds.includes(def.id)) {
          mapSpawns.push(computeMapSpawnForEnemy(def, mapId));
        }
      }
      const codex = codexByEnemyId.get(def.id) ?? null;
      const arena = BOSS_ARENAS[def.id] ?? null;
      const spoilerInfo = getEnemySpoilerInfo(def);

      return {
        id: def.id,
        name: def.name,
        biome: def.biome,
        biomeName: MAP_CATALOG[def.biome].name,
        level: def.level,
        maxHp: def.maxHp,
        atk: def.atk,
        def: def.def,
        spd: def.spd,
        isBoss: Boolean(def.isBoss),
        isWorldBoss: Boolean(def.isWorldBoss),
        role,
        ai: def.ai,
        elementAffinity: def.elementAffinity ?? null,
        elementAffinityName: def.elementAffinity ? ELEMENT_META[def.elementAffinity].name : null,
        elementWeakness: def.elementWeakness ?? null,
        elementWeaknessName: def.elementWeakness ? ELEMENT_META[def.elementWeakness].name : null,
        baseStats: {
          maxHp: def.maxHp,
          atk: def.atk,
          def: def.def,
          spd: def.spd,
          radius: def.radius,
          aggroRadius: def.aggroRadius,
          leashRadius: def.leashRadius,
          xp: def.xp,
          gold: def.gold,
          bleachShield: def.bleachShield ?? 0,
          equipDropChance: def.equipDropChance,
          minRarity: def.minRarity,
        },
        mapSpawns,
        lootMaterials: def.lootMaterials.map((m) => ({
          itemId: m.defId,
          itemName: ITEMS[m.defId]?.name ?? m.defId,
          chance: m.chance,
        })),
        drops: [...(dropRowsByEnemy.get(def.id) ?? [])],
        hiddenBossDrops: (hiddenDropsByBoss.get(def.id) ?? []).sort((a, b) =>
          a.itemId.localeCompare(b.itemId, "en")
        ),
        codex: codex
          ? {
              chapter: codex.chapter,
              title: codex.title,
              biomeLabel: codex.biomeLabel,
              lore: codex.lore,
              weaknessHint: codex.weaknessHint,
            }
          : null,
        arena,
        spoiler: spoilerInfo.spoiler,
        isSpoiler: spoilerInfo.spoiler,
        spoilerReason: spoilerInfo.reason,
      };
    });

  const enemySpoilerById = new Map(enemies.map((e) => [e.id, e.spoiler]));

  // 3. MAPS & DROPS
  const maps: WikiMapEntry[] = orderedMapIds.map((mapId) => {
    const mapDef = MAP_CATALOG[mapId];
    const isExpansion = Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, mapId);
    const matrixEntry = mapDrops.matrix[mapId];
    const dropsByKind = dropRowsByMapKind.get(mapId)!;

    const waypoints = isExpansion
      ? EXPANSION_MAPS[mapId as ExpansionMapId].waypoints.map((w) => ({
          id: w.id,
          name: w.name,
          tx: w.tx,
          ty: w.ty,
        }))
      : mapDef.waypointIds.map((wid) => {
          const w = waypointById.get(wid);
          return { id: wid, name: w?.name ?? wid, tx: w?.tx ?? 0, ty: w?.ty ?? 0 };
        });

    const mines = isExpansion
      ? EXPANSION_MAPS[mapId as ExpansionMapId].mines.map((m) => {
          const table = matrixEntry.sources.mine.tables[m.id] as { label?: string } | undefined;
          const mineRow = dropsByKind.mine.find((r) => r.sourceId === m.id && r.guaranteed);
          return {
            id: m.id,
            label: table?.label ?? m.id,
            tx: m.tx,
            ty: m.ty,
            primaryItemId: mineRow?.itemId ?? null,
          };
        })
      : mapDef.mineIds.map((rid) => {
          const r = resourceById.get(rid);
          return {
            id: rid,
            label: r ? ITEMS[r.dropItemId]?.name ?? rid : rid,
            tx: r?.tx ?? 0,
            ty: r?.ty ?? 0,
            primaryItemId: r?.dropItemId ?? null,
          };
        });

    const chests = isExpansion
      ? EXPANSION_MAPS[mapId as ExpansionMapId].chests.map((c) => {
          const table = matrixEntry.sources.chest.tables[c.id] as { label?: string } | undefined;
          return { id: c.id, label: table?.label ?? c.id, tx: c.tx, ty: c.ty };
        })
      : mapDef.chestIds.map((cid) => {
          const camp = campById.get(cid);
          const table = matrixEntry.sources.chest.tables[cid] as { label?: string } | undefined;
          return { id: cid, label: table?.label ?? cid, tx: camp?.tx ?? 0, ty: camp?.ty ?? 0 };
        });

    const pityPoolIds = Array.from(
      new Set(
        SOURCE_KIND_ORDER.flatMap((kind) =>
          dropsByKind[kind].map((r) => r.pityPoolId).filter((pid): pid is string => Boolean(pid))
        )
      )
    ).sort((a, b) => a.localeCompare(b, "en"));

    const dropRowCount = SOURCE_KIND_ORDER.reduce((sum, kind) => sum + dropsByKind[kind].length, 0);

    return {
      id: mapDef.id,
      name: mapDef.name,
      subtitle: mapDef.subtitle,
      biome: mapDef.biome,
      isExpansion,
      safeZone: mapDef.safeZone,
      minLevel: mapDef.minLevel,
      recommendedLevel: mapDef.recommendedLevel,
      difficultyTier: mapDef.difficultyTier,
      enemyLevelRange: mapDef.enemyLevelRange,
      size: mapDef.size,
      musicId: mapDef.musicId,
      spawnDensity: mapDef.spawnDensity,
      portals: mapDef.portals.map((p) => ({
        id: p.id,
        toMapId: p.toMapId,
        toMapName: MAP_CATALOG[p.toMapId].name,
        minLevel: p.minLevel,
        destinationWaypointId: p.destinationWaypointId ?? null,
      })),
      waypoints,
      mines,
      chests,
      enemies: mapDef.enemyIds.map((eid) => {
        const e = ENEMIES[eid];
        return {
          id: eid,
          name: e?.name ?? eid,
          level: e?.level ?? 1,
          isBoss: Boolean(e?.isBoss),
          isWorldBoss: Boolean(e?.isWorldBoss),
          spoiler: enemySpoilerById.get(eid) ?? false,
        };
      }),
      bosses: mapDef.bossIds.map((bid) => {
        const b = ENEMIES[bid];
        return {
          id: bid,
          name: b?.name ?? bid,
          level: b?.level ?? 1,
          isWorldBoss: Boolean(b?.isWorldBoss),
          spoiler: enemySpoilerById.get(bid) ?? false,
        };
      }),
      qualityWeights: matrixEntry.qualityWeights,
      exclusiveItemIds: [...(mapDrops.exclusives.byMap[mapId] ?? [])],
      exclusives: (mapDrops.exclusives.byMap[mapId] ?? []).map((itemId) => ({
        itemId,
        itemName: ITEMS[itemId].name,
        rarity: ITEMS[itemId].rarity,
      })),
      pityPoolIds,
      drops: dropsByKind,
      dropRowCount,
      spoiler: false,
      isSpoiler: false,
    };
  });

  // 4. CLASSES & WEAPON SKILLS
  const weaponsBySkill = new Map<
    string,
    { itemId: string; itemName: string; requiredClass: ClassId | "all" | null; spoiler: boolean }[]
  >();
  for (const it of items) {
    if (it.weaponSkillId) {
      const list = weaponsBySkill.get(it.weaponSkillId) ?? [];
      list.push({
        itemId: it.id,
        itemName: it.name,
        requiredClass: it.requiredClass,
        spoiler: it.spoiler,
      });
      weaponsBySkill.set(it.weaponSkillId, list);
    }
  }

  const weaponSkills: WikiWeaponSkillEntry[] = Object.values(WEAPON_SKILLS).map((sk) => ({
    id: sk.id,
    name: sk.name,
    shortDesc: sk.shortDesc,
    detailDesc: sk.detailDesc,
    iconKey: sk.iconKey,
    cooldown: sk.cooldown,
    element: sk.element,
    elementName: ELEMENT_META[sk.element].name,
    accent: sk.accent,
    weaponIds: (weaponsBySkill.get(sk.id) ?? []).map((w) => w.itemId),
    weapons: weaponsBySkill.get(sk.id) ?? [],
  }));

  const classes: WikiClassEntry[] = CLASSES.map((cls) => {
    const starterId = STARTER_WEAPON_BY_CLASS[cls.id];
    const progressionWeapons = {} as Record<ClassRewardKey, { itemId: string; itemName: string; rarity: Rarity }>;
    for (const key of CLASS_REWARD_KEYS) {
      const resolvedId = resolveClassReward(cls.id, key);
      const def = ITEMS[resolvedId];
      progressionWeapons[key] = {
        itemId: resolvedId,
        itemName: def?.name ?? resolvedId,
        rarity: def?.rarity ?? "common",
      };
    }

    const compatibleWeapons = items
      .filter((it) => it.slot === "weapon" && it.compatibleClasses.includes(cls.id))
      .map((it) => {
        const sk = it.weaponSkillId ? WEAPON_SKILLS[it.weaponSkillId as keyof typeof WEAPON_SKILLS] : null;
        return {
          weaponId: it.id,
          weaponName: it.name,
          rarity: it.rarity,
          tier: it.tier,
          isExotic: it.isExotic,
          isHidden: it.isHidden,
          isSeasonal: it.isSeasonal,
          skillId: sk?.id ?? null,
          skillName: sk?.name ?? null,
          element: sk?.element ?? null,
          elementName: sk ? ELEMENT_META[sk.element].name : null,
          cooldown: sk?.cooldown ?? null,
          shortDesc: sk?.shortDesc ?? null,
          detailDesc: sk?.detailDesc ?? null,
          spoiler: it.spoiler,
        };
      });

    return {
      id: cls.id,
      name: cls.name,
      vnName: cls.vnName,
      role: cls.role,
      weaponType: cls.weaponType,
      accent: cls.accent,
      secondary: cls.secondary,
      baseStats: cls.baseStats,
      statGrowth: cls.statGrowth,
      resource: {
        name: cls.resource.name,
        shortTag: cls.resource.shortTag,
        color: cls.resource.color,
        max: cls.resource.max,
        perLevel: cls.resource.perLevel,
        regenPerSec: cls.resource.regenPerSec,
        regenDelay: cls.resource.regenDelay,
        costs: cls.resource.costs,
        passiveRefundDesc: cls.resource.passiveRefundDesc,
        overdriveGain: cls.resource.overdriveGain,
      },
      uiBars: cls.uiBars,
      passive: cls.passive,
      skills: cls.skills,
      previewFx: cls.previewFx,
      starterWeaponId: starterId,
      starterWeaponName: ITEMS[starterId]?.name ?? starterId,
      progressionWeapons,
      compatibleWeapons,
    };
  });

  // 5. ELEMENTS & REACTIONS
  const infusableSet = new Set<CanonicalElement>(INFUSABLE_ELEMENTS);
  const elementItems: WikiElementEntry[] = ALL_ELEMENTS.map((id) => {
    const meta = ELEMENT_META[id];
    return {
      id: meta.id,
      name: meta.name,
      shortLabel: meta.shortLabel,
      color: meta.color,
      accent: meta.accent,
      role: meta.role,
      mechanic: meta.mechanic,
      isInfusable: infusableSet.has(id),
      isPrism: id === "prism",
      pigmentId: meta.pigmentId ?? null,
      pigmentName: meta.pigmentId ? ITEMS[meta.pigmentId]?.name ?? meta.pigmentId : null,
      infuseBonusDesc: meta.infuseBonusDesc ?? null,
    };
  });

  const reactions: WikiReactionEntry[] = REACTION_SPECS.map((r) => ({
    key: r.key,
    elements: [r.elements[0], r.elements[1]],
    elementNames: [ELEMENT_META[r.elements[0]].name, ELEMENT_META[r.elements[1]].name],
    group: r.group,
    vnName: r.vnName,
    enName: r.enName,
    shortTag: r.shortTag,
    color: r.color,
    atkMult: r.atkMult,
    radiusPx: r.radiusPx,
    summary: r.summary,
  }));

  const prismRule = reactions.find((r) => r.key === "any+prism");
  if (!prismRule) {
    throw new Error("Missing 'any+prism' rule in REACTION_SPECS");
  }
  const peakPartners = INFUSABLE_ELEMENTS.map((elementId) => {
    const partnerId = PRISM_PEAK_PARTNER[elementId];
    const key = makeReactionKey(elementId, partnerId);
    const spec = REACTION_BY_KEY.get(key);
    if (!spec) {
      throw new Error(`PRISM_PEAK_PARTNER for '${elementId}' points to missing reaction '${key}'`);
    }
    return {
      elementId,
      elementName: ELEMENT_META[elementId].name,
      partnerId,
      partnerName: ELEMENT_META[partnerId].name,
      reactionKey: key,
      reactionName: spec.vnName,
    };
  });

  // 6. FORGE MATRIX
  const recipes: WikiRecipeEntry[] = FORGE_RECIPES.map((rec) => {
    const resultItem = ITEMS[rec.resultDefId];
    const isHidden = Boolean(rec.isHidden || rec.isHiddenRecipe);
    const resultSpoiler = itemSpoilerById.get(rec.resultDefId) ?? false;
    const spoiler = isHidden || resultSpoiler;
    return {
      id: rec.id,
      resultDefId: rec.resultDefId,
      resultName: resultItem?.name ?? rec.resultDefId,
      resultRarity: resultItem?.rarity ?? "common",
      resultTier: getItemTier(resultItem),
      resultCategory: resultItem?.category ?? "equipment",
      goldCost: rec.goldCost,
      requiredLevel: rec.requiredLevel ?? null,
      materials: rec.materials.map((m) => ({
        defId: m.defId,
        itemName: ITEMS[m.defId]?.name ?? m.defId,
        rarity: ITEMS[m.defId]?.rarity ?? "common",
        qty: m.qty,
      })),
      desc: rec.desc,
      isHidden,
      hiddenUnlockRule: rec.hiddenUnlockRule ?? null,
      revealMaterialId: rec.revealMaterialId ?? null,
      revealMaterialName: rec.revealMaterialId
        ? ITEMS[rec.revealMaterialId]?.name ?? rec.revealMaterialId
        : null,
      unlockHint: rec.unlockHint ?? null,
      spoiler,
      isSpoiler: spoiler,
      spoilerReason: isHidden
        ? "Công thức Lò Rèn Ẩn"
        : resultSpoiler
          ? "Công thức vật phẩm hậu kỳ"
          : null,
    };
  });

  const { levels: enhanceLevels, milestones: enhanceMilestones } = buildEnhancementLevelsFromLiveForge();
  const fateForgeTiers = buildFateForgeTiersFromLiveForge();
  const infusionElements: WikiInfusionEntry[] = INFUSABLE_ELEMENTS.map((el) => {
    const disp = ELEMENT_DISPLAY[el];
    return {
      element: el,
      label: disp.label,
      elementName: ELEMENT_META[el].name,
      color: disp.color,
      pigmentId: disp.pigmentId,
      pigmentName: ITEMS[disp.pigmentId]?.name ?? disp.pigmentId,
      bonusHint: disp.bonusHint,
    };
  });

  const fateDie = ITEMS.cs_fate_die;

  // 7. QUESTS
  const quests: WikiQuestEntry[] = QUESTS.map((q) => {
    const act = parseRomanAct(q.chapter);
    const category = q.category ?? (q.isMain ? "main" : "side");
    const spoiler =
      act === 5 ||
      q.id === "q_final_eraser" ||
      q.objectives.some((obj) => obj.targetId === "boss_the_eraser");

    return {
      id: q.id,
      title: q.title,
      chapter: q.chapter ?? null,
      act,
      category,
      isMain: Boolean(q.isMain),
      repeatable: Boolean(q.repeatable),
      chainName: q.chainName ?? null,
      recommendedLevel: q.recommendedLevel ?? null,
      giverNpcId: q.giverNpcId,
      giverNpcName: npcById.get(q.giverNpcId)?.name ?? q.giverNpcId,
      prereqQuestId: q.prereqQuestId ?? null,
      prereqQuestTitle: q.prereqQuestId ? questById.get(q.prereqQuestId)?.title ?? q.prereqQuestId : null,
      summary: q.summary,
      loreNote: q.loreNote ?? null,
      objectives: q.objectives.map((obj) => ({
        id: obj.id,
        kind: obj.kind,
        targetId: obj.targetId ?? null,
        targetName:
          obj.kind === "kill_enemy" && obj.targetId
            ? ENEMIES[obj.targetId]?.name ?? obj.targetId
            : null,
        required: obj.required,
        label: obj.label,
      })),
      rewards: {
        gold: q.rewards.gold,
        xp: q.rewards.xp,
        items: (q.rewards.items ?? []).map((it) => ({
          defId: it.defId,
          itemName: ITEMS[it.defId]?.name ?? it.defId,
          rarity: ITEMS[it.defId]?.rarity ?? "common",
          qty: it.qty,
        })),
        classRewards: (q.rewards.classRewards ?? []).map((key) => {
          const byClass = {} as Record<ClassId, { itemId: string; itemName: string; rarity: Rarity }>;
          for (const cls of CLASSES) {
            const itemId = resolveClassReward(cls.id, key);
            const item = ITEMS[itemId];
            byClass[cls.id] = {
              itemId,
              itemName: item?.name ?? itemId,
              rarity: item?.rarity ?? "common",
            };
          }
          return { key, byClass };
        }),
      },
      spoiler,
      isSpoiler: spoiler,
      spoilerReason: spoiler ? "Nhiệm vụ cốt truyện Hồi V" : null,
    };
  });

  // 8. LORE & TRIAL SHRINES
  const tablets: WikiLoreTabletEntry[] = LORE_TABLETS.map((t) => {
    const act = parseRomanAct(t.chapter);
    const spoiler = t.biome === "ruins" || act === 5;
    const rewardDef = t.rewardItem ? ITEMS[t.rewardItem.defId] : undefined;
    return {
      id: t.id,
      chapter: t.chapter,
      act,
      title: t.title,
      biome: t.biome,
      biomeName: MAP_CATALOG[t.biome].name,
      tx: t.tx,
      ty: t.ty,
      author: t.author,
      accent: t.accent,
      excerpt: t.excerpt,
      body: [...t.body],
      rewardXp: t.rewardXp,
      rewardGold: t.rewardGold,
      rewardItem: t.rewardItem
        ? {
            defId: t.rewardItem.defId,
            itemName: rewardDef?.name ?? t.rewardItem.defId,
            rarity: rewardDef?.rarity ?? "common",
            qty: t.rewardItem.qty,
          }
        : null,
      spoiler,
      isSpoiler: spoiler,
      spoilerReason: spoiler ? "Bia Ký Hồi V — Bí mật cuối game" : null,
    };
  });

  const trialShrines: WikiTrialShrineEntry[] = TRIAL_SHRINES.map((s) => {
    const spoiler = s.id === "trial_eraser_echo" || s.biome === "ruins";
    return {
      id: s.id,
      title: s.title,
      biome: s.biome,
      biomeName: MAP_CATALOG[s.biome].name,
      tx: s.tx,
      ty: s.ty,
      mode: s.mode,
      durationSec: s.durationSec,
      target: s.target,
      description: s.description,
      rewardGold: s.rewardGold,
      rewardXp: s.rewardXp,
      spoiler,
      isSpoiler: spoiler,
      spoilerReason: spoiler ? "Bệ Thử Thách hậu kỳ Hồi V" : null,
    };
  });

  const bossCodex = BOSS_CODEX.map((c) => ({
    enemyId: c.enemyId,
    chapter: c.chapter,
    name: c.name,
    title: c.title,
    biomeLabel: c.biomeLabel,
    lore: c.lore,
    weaknessHint: c.weaknessHint,
    spoiler: c.enemyId === "boss_the_eraser",
    isSpoiler: c.enemyId === "boss_the_eraser",
  }));

  const sets = Object.values(ALL_SET_BONUSES).map((s) => ({
    id: s.id,
    name: s.name,
    color: s.color,
    maxPieces: s.maxPieces,
    pieceIds:
      s.pieceIds ??
      items.filter((it) => it.setId === s.id).map((it) => it.id),
    twoPieceLabel: s.twoPieceLabel,
    threePieceLabel: s.threePieceLabel ?? null,
    fourPieceLabel: s.fourPieceLabel ?? null,
    threePieceAuraLabel: s.threePieceAuraLabel ?? null,
  }));

  const rarities = {} as WikiCatalog["rarities"];
  for (const [key, val] of Object.entries(RARITY_INFO) as [Rarity, (typeof RARITY_INFO)[Rarity]][]) {
    rarities[key] = {
      label: val.label,
      color: val.color,
      statMult: val.statMult,
      enhanceMult: val.enhanceMult,
      tier: val.tier,
    };
  }

  const spoilerCount =
    items.filter((i) => i.spoiler).length +
    enemies.filter((e) => e.spoiler).length +
    recipes.filter((r) => r.spoiler).length +
    quests.filter((q) => q.spoiler).length +
    tablets.filter((t) => t.spoiler).length +
    trialShrines.filter((s) => s.spoiler).length;

  const catalog: WikiCatalog = {
    version: 1,
    schemaVersion: 1,
    generatedFrom: {
      mapDropsVersion: mapDrops.version,
      mapDropsSchemaVersion: mapDrops.schemaVersion,
      mapDropsRowCount: mapDrops.sources.length,
      mapDropsTableCount: mapDrops.validation.tableCount,
    },
    stats: {
      itemCount: items.length,
      enemyCount: enemies.length,
      bossCount: enemies.filter((e) => e.isBoss).length,
      mapCount: maps.length,
      classCount: classes.length,
      weaponSkillCount: weaponSkills.length,
      elementCount: elementItems.length,
      reactionCount: reactions.length,
      recipeCount: recipes.length,
      questCount: quests.length,
      loreTabletCount: tablets.length,
      trialShrineCount: trialShrines.length,
      spoilerCount,
    },
    rarities,
    tiers: TIER_INFO,
    sets,
    items,
    enemies,
    maps,
    lootSystem: {
      luckConfig: mapDrops.luckConfig,
      pityRules: mapDrops.pityRules,
      exclusives: mapDrops.exclusives,
    },
    classes,
    weaponSkills,
    elements: elementItems,
    reactions,
    prismRefraction: {
      rule: prismRule,
      boltCount: 3,
      preservesPrimer: true,
      peakPartners,
    },
    forge: {
      recipes,
      enhancement: {
        maxLevel: MAX_ENHANCE_LEVEL,
        catalystShardId: "mat_prism_shard",
        catalystShardName: ITEMS.mat_prism_shard?.name ?? "Mảnh Lăng Kính",
        catalystShardCost: CATALYST_SHARD_COST,
        catalystBonusPct: CATALYST_BONUS_PCT,
        milestones: enhanceMilestones,
        levels: enhanceLevels,
        rarityMultipliers: RARITY_ENHANCE_MULT,
      },
      infusion: {
        requiredEnhanceLevel: 5,
        goldCost: INFUSE_GOLD_COST,
        elements: infusionElements,
      },
      fateForge: {
        goldCost: RANDOM_FORGE_GOLD_COST,
        sacrificeCount: RANDOM_FORGE_SACRIFICE_COUNT,
        excludedFlags: ["dropOnly", "isHidden", "seasonalBannerId", "equipped"],
        tiers: fateForgeTiers,
        fateDieItemId: "cs_fate_die",
        fateDieItemName: fateDie?.name ?? "Xúc Xắc Đổi Mệnh",
        fateDieDesc: fateDie?.desc ?? "",
      },
    },
    quests,
    lore: {
      prologue: WORLD_PROLOGUE,
      tablets,
      trialShrines,
      bossCodex,
      npcs: TOWN_NPCS.map((n) => ({
        id: n.id,
        name: n.name,
        role: n.role,
        kind: n.kind,
        tx: n.tx,
        ty: n.ty,
        greeting: n.greeting,
      })),
    },
  };

  validateWikiCatalog(catalog);
  return catalog;
}

export async function buildWikiCatalog(cwd = process.cwd()): Promise<WikiCatalog> {
  const mapDrops = await readMapDropsJson(cwd);
  return buildWikiCatalogFromMapDrops(mapDrops);
}

export async function runBuildWikiCli(cwd = process.cwd()): Promise<WikiCatalog> {
  const catalog = await buildWikiCatalog(cwd);
  const outDir = join(cwd, "public", "data");
  const outPath = join(outDir, "wiki-catalog.json");
  await mkdir(outDir, { recursive: true });
  await writeFile(outPath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
  console.log(
    `Built verified wiki catalog (${catalog.stats.itemCount} items, ${catalog.stats.enemyCount} enemies, ${catalog.stats.mapCount} maps, ${catalog.generatedFrom.mapDropsRowCount} drop rows, ${catalog.stats.recipeCount} recipes, ${catalog.stats.questCount} quests, ${catalog.stats.loreTabletCount} lore tablets) -> ${outPath}`
  );
  return catalog;
}

const entryArg = typeof process !== "undefined" && Array.isArray(process.argv) ? process.argv[1] ?? "" : "";
if (/buildWikiData\.(ts|mts|js|mjs)$/.test(entryArg.replace(/\\/g, "/"))) {
  runBuildWikiCli().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
