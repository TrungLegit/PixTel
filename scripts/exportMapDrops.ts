import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ENEMIES } from "../src/data/enemies";
import { ITEMS } from "../src/data/items";
import {
  MAP_ENEMY_DROP_TABLES,
  MAP_EXCLUSIVE_ITEM_IDS,
  MAP_QUALITY_WEIGHTS,
  MAP_SOURCE_LOOT_MATRIX,
  computeEffectiveQualityWeights,
  derivePlayerLuckRating,
  findLootMatrixGaps,
  scaleDropChanceWithLuck,
  type DropTableEntry,
  type EnemyDropTable,
  type LootMatrixGap,
  type LootSourceKind,
  type MapSourceLootMatrixEntry,
  type PityRule,
  type QualityWeights,
  type SourceLootTable,
} from "../src/data/lootTables";
import { MAP_CATALOG, type MapCatalogEntry } from "../src/data/maps";
import type { EnemyDef, ItemDef, MapId, Rarity, ResourceNodeDef } from "../src/data/types";
import { WORLD_RESOURCES } from "../src/data/worldConfig";

export const MAP_DROPS_CSV_HEADERS = [
  "mapId",
  "mapName",
  "tierRank",
  "minLevel",
  "recommendedLevel",
  "sourceKind",
  "sourceId",
  "sourceName",
  "itemId",
  "itemName",
  "rarity",
  "category",
  "guaranteed",
  "chance",
  "minQty",
  "maxQty",
  "enhanceLevel",
  "exclusiveToMaps",
  "pityPoolId",
  "softPityStart",
  "hardPity",
  "minPlayerLevel",
  "firstClearOnly",
  "requiresRestoredBiome",
] as const;

export const SOURCE_KIND_ORDER: readonly LootSourceKind[] = ["enemy", "boss", "chest", "mine"];
const RARITY_ORDER: readonly Rarity[] = ["common", "uncommon", "rare", "epic", "cursed", "legendary"];
const VALID_RARITIES = new Set<string>(RARITY_ORDER);

export interface NormalizedDropRow {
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

export interface ExportedPityRule extends PityRule {
  mapId: MapId;
  sourceKind: LootSourceKind;
  sourceIds: string[];
  targetsBySource: Record<string, (Rarity | string)[]>;
}

export interface ExportedExclusiveItem {
  itemId: string;
  name: string;
  rarity: Rarity;
  category: ItemDef["category"];
  maps: MapId[];
}

export interface ExportedLuckConfig {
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
  mapQualityWeights: Readonly<Record<MapId, QualityWeights>>;
}

export interface MapDropsExportPayload {
  version: 1;
  schemaVersion: 2;
  registry: Record<MapId, MapCatalogEntry>;
  maps: Record<MapId, Record<string, EnemyDropTable>>;
  matrix: Record<MapId, MapSourceLootMatrixEntry>;
  sources: NormalizedDropRow[];
  pityRules: Record<string, ExportedPityRule>;
  luckConfig: ExportedLuckConfig;
  exclusives: {
    byMap: Record<MapId, string[]>;
    items: ExportedExclusiveItem[];
  };
  validation: {
    gaps: number;
    itemCount: number;
    catalogItemCount: number;
    tableCount: number;
    rowCount: number;
  };
}

export interface LootValidationInput {
  catalog?: Readonly<Record<MapId, MapCatalogEntry>>;
  matrix?: Readonly<Record<MapId, MapSourceLootMatrixEntry>>;
  maps?: Readonly<Record<MapId, Record<string, EnemyDropTable>>>;
  items?: Readonly<Record<string, ItemDef>>;
  enemies?: Readonly<Record<string, EnemyDef>>;
  resources?: readonly ResourceNodeDef[];
  exclusivesByMap?: Readonly<Record<MapId, readonly string[]>>;
  gaps?: readonly LootMatrixGap[];
}

export function sortMapIdsDeterministic(catalog: Readonly<Record<MapId, MapCatalogEntry>>): MapId[] {
  return (Object.keys(catalog) as MapId[]).sort((a, b) => {
    const ma = catalog[a];
    const mb = catalog[b];
    if (ma.difficultyTier.rank !== mb.difficultyTier.rank) {
      return ma.difficultyTier.rank - mb.difficultyTier.rank;
    }
    if (ma.minLevel !== mb.minLevel) {
      return ma.minLevel - mb.minLevel;
    }
    return a.localeCompare(b, "en");
  });
}

function resolveExclusiveMaps(
  entry: DropTableEntry,
  item: ItemDef | undefined,
  exclusivesByMap: Readonly<Record<MapId, readonly string[]>>
): MapId[] {
  const allowed = new Set<MapId>();
  if (entry.exclusiveToMaps) {
    for (const m of entry.exclusiveToMaps) allowed.add(m);
  }
  if (item?.exclusiveToMaps) {
    for (const m of item.exclusiveToMaps) allowed.add(m);
  }
  for (const [mapId, ids] of Object.entries(exclusivesByMap) as [MapId, readonly string[]][]) {
    if (ids.includes(entry.itemId)) allowed.add(mapId);
  }
  return [...allowed].sort((a, b) => a.localeCompare(b, "en"));
}

export function validateLootExportData(input: LootValidationInput = {}): {
  gaps: LootMatrixGap[];
  tableCount: number;
} {
  const catalog = input.catalog ?? MAP_CATALOG;
  const matrix = input.matrix ?? MAP_SOURCE_LOOT_MATRIX;
  const maps = input.maps ?? MAP_ENEMY_DROP_TABLES;
  const items = input.items ?? ITEMS;
  const enemies = input.enemies ?? ENEMIES;
  const resources = input.resources ?? WORLD_RESOURCES;
  const exclusivesByMap = input.exclusivesByMap ?? MAP_EXCLUSIVE_ITEM_IDS;
  const gaps = [...(input.gaps ?? findLootMatrixGaps())];

  const errors: string[] = [];

  for (const gap of gaps) {
    errors.push(`Loot matrix gap [${gap.mapId}/${gap.sourceKind}/${gap.sourceId}]: ${gap.reason}`);
  }

  for (const mapId of Object.keys(catalog) as MapId[]) {
    const mapDef = catalog[mapId];
    if (!matrix[mapId]) {
      errors.push(`Missing map '${mapId}' in MAP_SOURCE_LOOT_MATRIX`);
    }
    if (!maps[mapId]) {
      errors.push(`Missing map '${mapId}' in MAP_ENEMY_DROP_TABLES`);
    }
    for (const eid of [...mapDef.enemyIds, ...mapDef.bossIds]) {
      if (!enemies[eid]) {
        errors.push(`Map '${mapId}' references unknown enemy '${eid}'`);
      }
    }
  }

  for (const res of resources) {
    if (!items[res.dropItemId]) {
      errors.push(`WORLD_RESOURCES '${res.id}' references unknown dropItemId '${res.dropItemId}'`);
    }
    if (catalog[res.biome]?.safeZone) continue;
    const mineTable = matrix[res.biome]?.sources.mine.tables[res.id];
    if (!mineTable) {
      errors.push(`WORLD_RESOURCES '${res.id}' (${res.biome}) missing mine loot table in MAP_SOURCE_LOOT_MATRIX`);
    }
  }

  for (const [mapId, exclusiveIds] of Object.entries(exclusivesByMap) as [MapId, readonly string[]][]) {
    for (const itemId of exclusiveIds) {
      if (!items[itemId]) {
        errors.push(`MAP_EXCLUSIVE_ITEM_IDS[${mapId}] references unknown itemId '${itemId}'`);
      }
    }
  }

  const pityPoolSignatures = new Map<string, string>();
  let tableCount = 0;

  for (const mapId of sortMapIdsDeterministic(catalog)) {
    const mapDef = catalog[mapId];
    const mapEntry = matrix[mapId];
    if (!mapEntry) continue;

    if (mapDef.safeZone) {
      if (!mapEntry.safeZone) {
        errors.push(`Safe-zone map '${mapId}' must set safeZone=true in matrix`);
      }
      for (const kind of SOURCE_KIND_ORDER) {
        const cell = mapEntry.sources[kind];
        if (!cell?.safeZone || Object.keys(cell.tables).length > 0) {
          errors.push(`Safe-zone map '${mapId}' must have 0 tables for source '${kind}'`);
        }
      }
      continue;
    }

    for (const kind of SOURCE_KIND_ORDER) {
      const cell = mapEntry.sources[kind];
      if (!cell || cell.safeZone) {
        errors.push(`Combat map '${mapId}' missing active cell for source '${kind}'`);
        continue;
      }

      const tableEntries = Object.values(cell.tables);
      if (tableEntries.length === 0) {
        errors.push(`Combat map '${mapId}' has 0 tables for source '${kind}'`);
      }

      for (const table of tableEntries) {
        tableCount++;

        const qualitySum = Object.values(table.qualityWeights ?? {}).reduce(
          (sum, w) => sum + (typeof w === "number" && Number.isFinite(w) && w > 0 ? w : 0),
          0
        );
        if (qualitySum <= 0) {
          errors.push(`Table ${mapId}/${kind}/${table.sourceId} has non-positive qualityWeights sum`);
        }

        const pity = table.pity;
        if (!pity || !pity.poolId) {
          errors.push(`Table ${mapId}/${kind}/${table.sourceId} is missing a pity pool definition`);
        } else {
          if (
            !Number.isInteger(pity.softPityStart) ||
            !Number.isInteger(pity.hardPity) ||
            pity.softPityStart < 1 ||
            pity.softPityStart > pity.hardPity
          ) {
            errors.push(
              `Invalid pity bounds in pool '${pity.poolId}' (${mapId}/${kind}/${table.sourceId}): softPityStart=${pity.softPityStart}, hardPity=${pity.hardPity}`
            );
          }
          if (!Number.isFinite(pity.softPityStep) || pity.softPityStep <= 0) {
            errors.push(`Invalid softPityStep in pool '${pity.poolId}': ${pity.softPityStep}`);
          }
          if (!pity.targetRarityOrItemIds?.length) {
            errors.push(`Pity pool '${pity.poolId}' has empty targetRarityOrItemIds`);
          } else {
            for (const tok of pity.targetRarityOrItemIds) {
              if (!VALID_RARITIES.has(tok) && !items[tok]) {
                errors.push(`Pity pool '${pity.poolId}' references unknown target '${tok}'`);
              }
            }
          }
          const sig = JSON.stringify({
            softPityStart: pity.softPityStart,
            softPityStep: pity.softPityStep,
            hardPity: pity.hardPity,
          });
          const prevSig = pityPoolSignatures.get(pity.poolId);
          if (prevSig && prevSig !== sig) {
            errors.push(`Pity pool '${pity.poolId}' has inconsistent curve parameters across tables`);
          }
          pityPoolSignatures.set(pity.poolId, sig);
        }

        const validateEntry = (entry: DropTableEntry, isGuaranteed: boolean) => {
          const item = items[entry.itemId];
          if (!item) {
            errors.push(`Table ${mapId}/${kind}/${table.sourceId} references missing itemId '${entry.itemId}'`);
          }
          if (!Number.isFinite(entry.chance) || entry.chance < 0 || entry.chance > 1) {
            errors.push(
              `Table ${mapId}/${kind}/${table.sourceId} item '${entry.itemId}' has out-of-range chance=${entry.chance}`
            );
          }
          if (isGuaranteed && entry.chance !== 1) {
            errors.push(
              `Table ${mapId}/${kind}/${table.sourceId} guaranteed item '${entry.itemId}' must have chance=1 (got ${entry.chance})`
            );
          }
          const minQty = entry.minQty ?? 1;
          const maxQty = entry.maxQty ?? minQty;
          if (!Number.isInteger(minQty) || !Number.isInteger(maxQty) || minQty < 1 || maxQty < minQty) {
            errors.push(
              `Table ${mapId}/${kind}/${table.sourceId} item '${entry.itemId}' has invalid qty bounds [${minQty}, ${maxQty}]`
            );
          }
          const enh = entry.enhanceLevel ?? 0;
          if (!Number.isInteger(enh) || enh < 0 || enh > 10) {
            errors.push(
              `Table ${mapId}/${kind}/${table.sourceId} item '${entry.itemId}' has invalid enhanceLevel=${enh}`
            );
          }
          const exclusiveMaps = resolveExclusiveMaps(entry, item, exclusivesByMap);
          if (exclusiveMaps.length > 0 && !exclusiveMaps.includes(mapId)) {
            errors.push(
              `Table ${mapId}/${kind}/${table.sourceId} leaks exclusive item '${entry.itemId}' (allowed: ${exclusiveMaps.join(",")})`
            );
          }
        };

        for (const entry of table.guaranteed ?? []) validateEntry(entry, true);
        for (const entry of table.rolls) validateEntry(entry, false);
      }
    }

    // Also validate legacy MAP_ENEMY_DROP_TABLES consistency
    const legacyTables = maps[mapId] ?? {};
    for (const [enemyId, legacy] of Object.entries(legacyTables)) {
      for (const entry of [...(legacy.guaranteed ?? []), ...legacy.rolls]) {
        if (!items[entry.itemId]) {
          errors.push(`Legacy MAP_ENEMY_DROP_TABLES[${mapId}][${enemyId}] missing itemId '${entry.itemId}'`);
        }
        if (!Number.isFinite(entry.chance) || entry.chance < 0 || entry.chance > 1) {
          errors.push(
            `Legacy MAP_ENEMY_DROP_TABLES[${mapId}][${enemyId}] item '${entry.itemId}' chance out of [0,1]: ${entry.chance}`
          );
        }
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Loot export validation failed (${errors.length} issue(s)):\n- ${errors.join("\n- ")}`);
  }

  return { gaps, tableCount };
}

function buildLuckConfig(matrix: Readonly<Record<MapId, MapSourceLootMatrixEntry>>): ExportedLuckConfig {
  const unitWeights: QualityWeights = {
    common: 1,
    uncommon: 1,
    rare: 1,
    epic: 1,
    cursed: 1,
    legendary: 1,
  };
  const shifted = computeEffectiveQualityWeights(unitWeights, 1);
  const qualityShiftByRarity: Partial<Record<Rarity, number>> = {};
  for (const r of RARITY_ORDER) {
    const val = shifted[r];
    if (typeof val === "number") {
      qualityShiftByRarity[r] = Number((val - 1).toFixed(4));
    }
  }

  const sampleMapId: MapId = "meadow";
  const sampleBase = MAP_QUALITY_WEIGHTS[sampleMapId];
  const sourceQualityMultipliers = {} as Record<LootSourceKind, QualityWeights>;
  for (const kind of SOURCE_KIND_ORDER) {
    const tables = Object.values(matrix[sampleMapId].sources[kind].tables);
    const sampleTable = tables[0];
    const mults: QualityWeights = {};
    if (sampleTable) {
      for (const r of RARITY_ORDER) {
        const baseW = sampleBase[r];
        const tableW = sampleTable.qualityWeights[r];
        if (typeof baseW === "number" && baseW > 0 && typeof tableW === "number") {
          mults[r] = Number((tableW / baseW).toFixed(4));
        }
      }
    }
    sourceQualityMultipliers[kind] = mults;
  }

  return {
    clampRange: [0, 1],
    chanceBoostFactor: Number((scaleDropChanceWithLuck(0.5, 1, 1) / 0.5 - 1).toFixed(4)),
    maxNonGuaranteedChance: scaleDropChanceWithLuck(0.99, 1, 1),
    goldBonusFactor: 0.25,
    deriveFormula: {
      baseCritThreshold: 5,
      critPerPointAboveThreshold: Number(
        (derivePlayerLuckRating({ crit: 15, elementBonus: 0, level: 1 }) / 10).toFixed(4)
      ),
      elementBonusPerPoint: Number(
        (derivePlayerLuckRating({ crit: 5, elementBonus: 10, level: 1 }) / 10).toFixed(4)
      ),
      levelPerLevelAboveOne: Number(
        (derivePlayerLuckRating({ crit: 5, elementBonus: 0, level: 11 }) / 10).toFixed(4)
      ),
      activeBuffBonus: Number(
        derivePlayerLuckRating({ crit: 5, elementBonus: 0, level: 1, buffActive: true }).toFixed(4)
      ),
    },
    qualityShiftByRarity,
    sourceQualityMultipliers,
    mapQualityWeights: MAP_QUALITY_WEIGHTS,
  };
}

function compareDropRows(a: NormalizedDropRow, b: NormalizedDropRow): number {
  if (a.guaranteed !== b.guaranteed) return a.guaranteed ? -1 : 1;
  if (a.chance !== b.chance) return b.chance - a.chance;
  const idCmp = a.itemId.localeCompare(b.itemId, "en");
  if (idCmp !== 0) return idCmp;
  if (a.firstClearOnly !== b.firstClearOnly) return a.firstClearOnly ? -1 : 1;
  if (a.requiresRestoredBiome !== b.requiresRestoredBiome) return a.requiresRestoredBiome ? -1 : 1;
  return a.enhanceLevel - b.enhanceLevel;
}

export function buildMapDropExportData(): MapDropsExportPayload {
  const { gaps, tableCount } = validateLootExportData();
  const orderedMapIds = sortMapIdsDeterministic(MAP_CATALOG);

  const orderedRegistry = {} as Record<MapId, MapCatalogEntry>;
  const orderedMaps = {} as Record<MapId, Record<string, EnemyDropTable>>;
  const orderedMatrix = {} as Record<MapId, MapSourceLootMatrixEntry>;
  const orderedExclusivesByMap = {} as Record<MapId, string[]>;

  const flatRows: NormalizedDropRow[] = [];
  const uniqueDropItems = new Set<string>();
  const pityMap = new Map<string, ExportedPityRule>();
  const exclusiveItemsMap = new Map<string, Set<MapId>>();

  for (const mapId of orderedMapIds) {
    const mapDef = MAP_CATALOG[mapId];
    const mapEntry = MAP_SOURCE_LOOT_MATRIX[mapId];
    orderedRegistry[mapId] = mapDef;
    orderedMaps[mapId] = MAP_ENEMY_DROP_TABLES[mapId];
    orderedMatrix[mapId] = mapEntry;
    orderedExclusivesByMap[mapId] = [...(MAP_EXCLUSIVE_ITEM_IDS[mapId] ?? [])].sort((a, b) =>
      a.localeCompare(b, "en")
    );

    for (const exId of orderedExclusivesByMap[mapId]) {
      const set = exclusiveItemsMap.get(exId) ?? new Set<MapId>();
      set.add(mapId);
      exclusiveItemsMap.set(exId, set);
    }

    if (mapDef.safeZone || mapEntry.safeZone) continue;

    for (const kind of SOURCE_KIND_ORDER) {
      const cell = mapEntry.sources[kind];
      const sourceIds = Object.keys(cell.tables).sort((a, b) => a.localeCompare(b, "en"));

      for (const sourceId of sourceIds) {
        const table: SourceLootTable = cell.tables[sourceId];
        if (table.pity) {
          const existingPity = pityMap.get(table.pity.poolId);
          if (existingPity) {
            if (!existingPity.sourceIds.includes(sourceId)) {
              existingPity.sourceIds.push(sourceId);
              existingPity.sourceIds.sort((a, b) => a.localeCompare(b, "en"));
            }
            existingPity.targetsBySource[sourceId] = [...table.pity.targetRarityOrItemIds];
            for (const tok of table.pity.targetRarityOrItemIds) {
              if (!existingPity.targetRarityOrItemIds.includes(tok)) {
                existingPity.targetRarityOrItemIds.push(tok);
              }
            }
          } else {
            pityMap.set(table.pity.poolId, {
              ...table.pity,
              targetRarityOrItemIds: [...table.pity.targetRarityOrItemIds],
              mapId,
              sourceKind: kind,
              sourceIds: [sourceId],
              targetsBySource: {
                [sourceId]: [...table.pity.targetRarityOrItemIds],
              },
            });
          }
        }

        const tableRows: NormalizedDropRow[] = [];
        const pushRow = (entry: DropTableEntry, guaranteed: boolean) => {
          const item = ITEMS[entry.itemId];
          const minQty = entry.minQty ?? 1;
          const maxQty = entry.maxQty ?? minQty;
          const exclusiveToMaps = resolveExclusiveMaps(entry, item, MAP_EXCLUSIVE_ITEM_IDS);
          for (const exMap of exclusiveToMaps) {
            const set = exclusiveItemsMap.get(entry.itemId) ?? new Set<MapId>();
            set.add(exMap);
            exclusiveItemsMap.set(entry.itemId, set);
          }
          uniqueDropItems.add(entry.itemId);
          tableRows.push({
            mapId,
            mapName: mapDef.name,
            tierRank: mapDef.difficultyTier.rank,
            minLevel: mapDef.minLevel,
            recommendedLevel: mapDef.recommendedLevel,
            sourceKind: kind,
            sourceId: table.sourceId,
            sourceName: table.label,
            itemId: entry.itemId,
            itemName: item.name,
            rarity: item.rarity,
            category: item.category,
            guaranteed,
            chance: entry.chance,
            minQty,
            maxQty,
            enhanceLevel: entry.enhanceLevel ?? 0,
            exclusiveToMaps,
            pityPoolId: table.pity?.poolId ?? null,
            softPityStart: table.pity?.softPityStart ?? null,
            hardPity: table.pity?.hardPity ?? null,
            minPlayerLevel: entry.conditions?.minPlayerLevel ?? table.conditions?.minPlayerLevel ?? null,
            firstClearOnly: Boolean(entry.conditions?.firstClearOnly ?? table.conditions?.firstClearOnly),
            requiresRestoredBiome: Boolean(
              entry.conditions?.requiresRestoredBiome ?? table.conditions?.requiresRestoredBiome
            ),
          });
        };

        for (const entry of table.guaranteed ?? []) pushRow(entry, true);
        for (const entry of table.rolls) pushRow(entry, false);
        tableRows.sort(compareDropRows);
        flatRows.push(...tableRows);
      }
    }
  }

  const pityRules: Record<string, ExportedPityRule> = {};
  for (const poolId of [...pityMap.keys()].sort((a, b) => a.localeCompare(b, "en"))) {
    pityRules[poolId] = pityMap.get(poolId)!;
  }

  const exclusiveItems: ExportedExclusiveItem[] = [...exclusiveItemsMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "en"))
    .map(([itemId, mapsSet]) => {
      const def = ITEMS[itemId];
      return {
        itemId,
        name: def.name,
        rarity: def.rarity,
        category: def.category,
        maps: [...mapsSet].sort((a, b) => a.localeCompare(b, "en")),
      };
    });

  return {
    version: 1,
    schemaVersion: 2,
    registry: orderedRegistry,
    maps: orderedMaps,
    matrix: orderedMatrix,
    sources: flatRows,
    pityRules,
    luckConfig: buildLuckConfig(MAP_SOURCE_LOOT_MATRIX),
    exclusives: {
      byMap: orderedExclusivesByMap,
      items: exclusiveItems,
    },
    validation: {
      gaps: gaps.length,
      itemCount: uniqueDropItems.size,
      catalogItemCount: Object.keys(ITEMS).length,
      tableCount,
      rowCount: flatRows.length,
    },
  };
}

export function formatCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeMapDropsCsv(rows: readonly NormalizedDropRow[]): string {
  const lines: string[] = [MAP_DROPS_CSV_HEADERS.join(",")];
  for (const row of rows) {
    const cells: string[] = [
      formatCsvCell(row.mapId),
      formatCsvCell(row.mapName),
      formatCsvCell(row.tierRank),
      formatCsvCell(row.minLevel),
      formatCsvCell(row.recommendedLevel),
      formatCsvCell(row.sourceKind),
      formatCsvCell(row.sourceId),
      formatCsvCell(row.sourceName),
      formatCsvCell(row.itemId),
      formatCsvCell(row.itemName),
      formatCsvCell(row.rarity),
      formatCsvCell(row.category),
      formatCsvCell(row.guaranteed),
      formatCsvCell(row.chance),
      formatCsvCell(row.minQty),
      formatCsvCell(row.maxQty),
      formatCsvCell(row.enhanceLevel),
      formatCsvCell(row.exclusiveToMaps.join("|")),
      formatCsvCell(row.pityPoolId),
      formatCsvCell(row.softPityStart),
      formatCsvCell(row.hardPity),
      formatCsvCell(row.minPlayerLevel),
      formatCsvCell(row.firstClearOnly),
      formatCsvCell(row.requiresRestoredBiome),
    ];
    lines.push(cells.join(","));
  }
  return `${lines.join("\n")}\n`;
}

export function parseCsvRfc4180(content: string): string[][] {
  const clean = content.startsWith("\uFEFF") ? content.slice(1) : content;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new Error("Malformed CSV: unterminated quoted field");
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export async function runExportCli(cwd = process.cwd()): Promise<MapDropsExportPayload> {
  const payload = buildMapDropExportData();
  const csv = serializeMapDropsCsv(payload.sources);

  const outputDirectory = join(cwd, "public", "data");
  const jsonPath = join(outputDirectory, "map-drops.json");
  const csvPath = join(outputDirectory, "map-drops.csv");

  await mkdir(outputDirectory, { recursive: true });
  await writeFile(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  await writeFile(csvPath, csv, "utf8");

  console.log(
    `Exported validated map drop data (${payload.validation.tableCount} tables, ${payload.validation.rowCount} rows, ${payload.validation.itemCount} unique items, 0 gaps) -> ${jsonPath} & ${csvPath}`
  );
  return payload;
}

const entryArg = typeof process !== "undefined" && Array.isArray(process.argv) ? process.argv[1] ?? "" : "";
if (/exportMapDrops\.(ts|mts|js|mjs)$/.test(entryArg.replace(/\\/g, "/"))) {
  runExportCli().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
