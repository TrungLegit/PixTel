import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ITEMS } from "../src/data/items";
import {
  MAP_EXCLUSIVE_ITEM_IDS,
  MAP_SOURCE_LOOT_MATRIX,
  findLootMatrixGaps,
} from "../src/data/lootTables";
import { MAP_CATALOG } from "../src/data/maps";
import type { MapId } from "../src/data/types";
import { WorldSpawner } from "../src/world/spawner";
import {
  MAP_DROPS_CSV_HEADERS,
  SOURCE_KIND_ORDER,
  buildMapDropExportData,
  parseCsvRfc4180,
  serializeMapDropsCsv,
  validateLootExportData,
  type MapDropsExportPayload,
} from "../scripts/exportMapDrops";

function formatViNumber(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function runPhase4ExportTests(results: string[]): void {
  const root = process.cwd();
  const jsonPath = path.join(root, "public", "data", "map-drops.json");
  const csvPath = path.join(root, "public", "data", "map-drops.csv");
  const balancePath = path.join(root, "docs", "BALANCE.md");

  assert.equal(fs.existsSync(jsonPath), true, "public/data/map-drops.json must exist");
  assert.equal(fs.existsSync(csvPath), true, "public/data/map-drops.csv must exist");
  assert.equal(fs.existsSync(balancePath), true, "docs/BALANCE.md must exist");

  // 1. Parse JSON & CSV cleanly and match live MAP_SOURCE_LOOT_MATRIX / MAP_CATALOG without drift
  const jsonRaw = fs.readFileSync(jsonPath, "utf8");
  const diskJson = JSON.parse(jsonRaw) as MapDropsExportPayload;
  const livePayload = buildMapDropExportData();

  assert.equal(diskJson.version, 1, "Preserve backward-compatible version=1");
  assert.equal(diskJson.schemaVersion, 2, "Expose schemaVersion=2 for Wiki & Phase 4 consumers");
  assert.equal(diskJson.validation.gaps, 0, "Export validation reports 0 gaps");
  assert.deepEqual(findLootMatrixGaps(), [], "Live matrix has 0 gaps");
  assert.equal(Object.keys(diskJson.registry).length, Object.keys(MAP_CATALOG).length);
  assert.equal(Object.keys(diskJson.maps).length, Object.keys(MAP_CATALOG).length);
  assert.equal(Object.keys(diskJson.matrix).length, Object.keys(MAP_CATALOG).length);
  assert.equal(
    jsonRaw.replace(/\r\n/g, "\n"),
    `${JSON.stringify(livePayload, null, 2)}\n`,
    "public/data/map-drops.json matches deterministic live JSON serialization"
  );
  assert.deepEqual(
    diskJson,
    JSON.parse(JSON.stringify(livePayload)),
    "public/data/map-drops.json matches live loot data with zero drift"
  );

  // Verify expected row/table count independently by walking MAP_SOURCE_LOOT_MATRIX
  let expectedTables = 0;
  let expectedRows = 0;
  for (const mapId of Object.keys(MAP_CATALOG) as MapId[]) {
    const entry = MAP_SOURCE_LOOT_MATRIX[mapId];
    if (MAP_CATALOG[mapId].safeZone) {
      assert.equal(entry.safeZone, true);
      continue;
    }
    for (const kind of SOURCE_KIND_ORDER) {
      for (const table of Object.values(entry.sources[kind].tables)) {
        expectedTables++;
        expectedRows += (table.guaranteed?.length ?? 0) + table.rolls.length;
      }
    }
  }
  assert.equal(diskJson.validation.tableCount, expectedTables);
  assert.equal(diskJson.validation.rowCount, expectedRows);
  assert.equal(diskJson.sources.length, expectedRows);

  // Verify town safe zone contributes 0 rows
  assert.equal(
    diskJson.sources.some((r) => r.mapId === "town"),
    false,
    "Safe zone town must emit 0 drop rows"
  );

  // 2. Verify CSV RFC-4180 parse, exact 24 columns, row count, and 1-to-1 cell equality with JSON flattened rows
  const csvRaw = fs.readFileSync(csvPath, "utf8").replace(/\r\n/g, "\n");
  const liveCsv = serializeMapDropsCsv(livePayload.sources);
  assert.equal(csvRaw, liveCsv, "public/data/map-drops.csv matches deterministic live CSV serialization");

  const parsedCsv = parseCsvRfc4180(csvRaw);
  assert.equal(parsedCsv.length, diskJson.sources.length + 1, "CSV row count matches header + JSON flattened rows");
  assert.deepEqual(
    parsedCsv[0],
    [...MAP_DROPS_CSV_HEADERS],
    "CSV header matches required 24-column schema"
  );

  for (let i = 0; i < diskJson.sources.length; i++) {
    const csvRow = parsedCsv[i + 1];
    const jsonRow = diskJson.sources[i];
    assert.equal(csvRow.length, MAP_DROPS_CSV_HEADERS.length, `CSV row ${i + 1} has 24 columns`);
    assert.equal(csvRow[0], jsonRow.mapId);
    assert.equal(csvRow[1], jsonRow.mapName);
    assert.equal(Number(csvRow[2]), jsonRow.tierRank);
    assert.equal(Number(csvRow[3]), jsonRow.minLevel);
    assert.equal(Number(csvRow[4]), jsonRow.recommendedLevel);
    assert.equal(csvRow[5], jsonRow.sourceKind);
    assert.equal(csvRow[6], jsonRow.sourceId);
    assert.equal(csvRow[7], jsonRow.sourceName);
    assert.equal(csvRow[8], jsonRow.itemId);
    assert.equal(csvRow[9], jsonRow.itemName);
    assert.equal(csvRow[10], jsonRow.rarity);
    assert.equal(csvRow[11], jsonRow.category);
    assert.equal(csvRow[12], String(jsonRow.guaranteed));
    assert.equal(Number(csvRow[13]), jsonRow.chance);
    assert.equal(Number(csvRow[14]), jsonRow.minQty);
    assert.equal(Number(csvRow[15]), jsonRow.maxQty);
    assert.equal(Number(csvRow[16]), jsonRow.enhanceLevel);
    assert.equal(csvRow[17], jsonRow.exclusiveToMaps.join("|"));
    assert.equal(csvRow[18], jsonRow.pityPoolId ?? "");
    assert.equal(csvRow[19], jsonRow.softPityStart === null ? "" : String(jsonRow.softPityStart));
    assert.equal(csvRow[20], jsonRow.hardPity === null ? "" : String(jsonRow.hardPity));
    assert.equal(csvRow[21], jsonRow.minPlayerLevel === null ? "" : String(jsonRow.minPlayerLevel));
    assert.equal(csvRow[22], String(jsonRow.firstClearOnly));
    assert.equal(csvRow[23], String(jsonRow.requiresRestoredBiome));
    assert.ok(ITEMS[jsonRow.itemId], `Exported item '${jsonRow.itemId}' exists in ITEMS`);
    assert.ok(jsonRow.chance >= 0 && jsonRow.chance <= 1, `Exported chance for '${jsonRow.itemId}' is in [0, 1]`);
  }

  // 3. Verify validator rejects invalid matrix gaps, missing itemId, bad chance, and invalid pity bounds
  assert.throws(
    () =>
      validateLootExportData({
        gaps: [{ mapId: "meadow", sourceKind: "enemy", sourceId: "null_slime", reason: "synthetic gap" }],
      }),
    /Loot matrix gap/
  );

  const clonedMatrixMissingItem = structuredClone(MAP_SOURCE_LOOT_MATRIX) as Record<
    MapId,
    (typeof MAP_SOURCE_LOOT_MATRIX)[MapId]
  >;
  clonedMatrixMissingItem.meadow.sources.enemy.tables.null_slime.rolls.push({
    itemId: "non_existent_item_xyz",
    chance: 0.2,
  });
  assert.throws(
    () => validateLootExportData({ matrix: clonedMatrixMissingItem }),
    /missing itemId 'non_existent_item_xyz'/
  );

  const clonedMatrixBadChance = structuredClone(MAP_SOURCE_LOOT_MATRIX) as Record<
    MapId,
    (typeof MAP_SOURCE_LOOT_MATRIX)[MapId]
  >;
  clonedMatrixBadChance.meadow.sources.enemy.tables.null_slime.rolls[0].chance = 1.25;
  assert.throws(
    () => validateLootExportData({ matrix: clonedMatrixBadChance }),
    /out-of-range chance=1\.25/
  );

  const clonedMatrixBadPity = structuredClone(MAP_SOURCE_LOOT_MATRIX) as Record<
    MapId,
    (typeof MAP_SOURCE_LOOT_MATRIX)[MapId]
  >;
  clonedMatrixBadPity.meadow.sources.boss.tables.boss_xing_warden.pity!.softPityStart = 9;
  clonedMatrixBadPity.meadow.sources.boss.tables.boss_xing_warden.pity!.hardPity = 5;
  assert.throws(
    () => validateLootExportData({ matrix: clonedMatrixBadPity }),
    /Invalid pity bounds/
  );

  const clonedMatrixMissingPity = structuredClone(MAP_SOURCE_LOOT_MATRIX) as Record<
    MapId,
    (typeof MAP_SOURCE_LOOT_MATRIX)[MapId]
  >;
  delete clonedMatrixMissingPity.beach.sources.chest.tables.beach_tide_cache.pity;
  assert.throws(
    () => validateLootExportData({ matrix: clonedMatrixMissingPity }),
    /missing a pity pool definition/
  );

  // 4. Verify docs/BALANCE.md references all 10 map IDs, Tiers 0..6, exclusives, formulas, and core scaled stats
  const balanceDoc = fs.readFileSync(balancePath, "utf8");
  for (const mapDef of Object.values(MAP_CATALOG)) {
    assert.ok(balanceDoc.includes(`\`${mapDef.id}\``), `BALANCE.md references mapId '${mapDef.id}'`);
    assert.ok(balanceDoc.includes(mapDef.name), `BALANCE.md references map name '${mapDef.name}'`);
    assert.ok(
      balanceDoc.includes(`Tier ${mapDef.difficultyTier.rank}`),
      `BALANCE.md references Tier ${mapDef.difficultyTier.rank} for '${mapDef.id}'`
    );
  }
  for (let tier = 0; tier <= 6; tier++) {
    assert.ok(balanceDoc.includes(`Tier ${tier}`), `BALANCE.md covers Tier ${tier}`);
  }

  // Verify all 19 map-exclusive item IDs appear in BALANCE.md
  for (const [mapId, ids] of Object.entries(MAP_EXCLUSIVE_ITEM_IDS) as [MapId, readonly string[]][]) {
    for (const itemId of ids) {
      assert.ok(
        balanceDoc.includes(`\`${itemId}\``),
        `BALANCE.md documents map-exclusive item '${itemId}' for '${mapId}'`
      );
    }
  }

  // Verify live WorldSpawner scaled boss stats match docs/BALANCE.md
  const spawner = new WorldSpawner();
  spawner.reset([], [], "meadow");
  const warden = spawner.enemies.find((e) => e.defId === "boss_xing_warden");
  spawner.reset([], [], "ruins");
  const eraser = spawner.enemies.find((e) => e.defId === "boss_the_eraser");
  assert.ok(warden && eraser, "Legacy spawner produces meadow and ruins bosses");
  assert.ok(
    balanceDoc.includes(formatViNumber(warden.maxHp)),
    `BALANCE.md matches scaled Xing Warden HP (${warden.maxHp})`
  );
  assert.ok(
    balanceDoc.includes(formatViNumber(eraser.maxHp)),
    `BALANCE.md matches scaled The Eraser HP (${eraser.maxHp})`
  );

  spawner.reset([], [], "beach");
  const beachBoss = spawner.enemies.find((e) => e.isBoss);
  assert.ok(beachBoss);
  assert.equal(beachBoss.defId, "boss_beach_warden");
  assert.ok(
    balanceDoc.includes(formatViNumber(beachBoss.maxHp)),
    `BALANCE.md matches scaled Beach Warden HP (${beachBoss.maxHp})`
  );

  spawner.reset([], [], "marsh");
  const marshBoss = spawner.enemies.find((e) => e.isBoss);
  assert.ok(marshBoss);
  assert.equal(marshBoss.defId, "boss_marsh_blight");
  assert.ok(
    balanceDoc.includes(formatViNumber(marshBoss.maxHp)),
    `BALANCE.md matches scaled Marsh Blight HP (${marshBoss.maxHp})`
  );

  spawner.reset([], [], "ice_cave");
  const iceBoss = spawner.enemies.find((e) => e.isBoss);
  assert.ok(iceBoss);
  assert.equal(iceBoss.defId, "boss_ice_cave_null");
  assert.ok(
    balanceDoc.includes(formatViNumber(iceBoss.maxHp)),
    `BALANCE.md matches scaled Ice Cave Frost Null HP (${iceBoss.maxHp})`
  );

  spawner.reset([], [], "volcano");
  const volcanoBoss = spawner.enemies.find((e) => e.isBoss);
  assert.ok(volcanoBoss);
  assert.equal(volcanoBoss.defId, "boss_volcano_null");
  assert.ok(
    balanceDoc.includes(formatViNumber(volcanoBoss.maxHp)),
    `BALANCE.md matches scaled Volcano Null HP (${volcanoBoss.maxHp})`
  );

  // Verify core loot/luck/pity/expected income sections exist
  for (const requiredSection of [
    "qualityWeights",
    "Luck",
    "Pity",
    "1 Camp Clear",
    "1 Boss Kill",
    "1 Rương",
    "1 Mỏ",
    "10 Phút Farm",
  ]) {
    assert.ok(balanceDoc.includes(requiredSection), `BALANCE.md includes section '${requiredSection}'`);
  }

  results.push(
    `PASS · Phase 4.2 Drop Export (JSON/CSV ${diskJson.validation.tableCount} tables / ${diskJson.sources.length} rows / 0 drift) & Balance Docs Verification`
  );
}
