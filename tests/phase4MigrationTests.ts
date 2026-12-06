import assert from "node:assert/strict";
import { ITEMS } from "../src/data/items";
import { MAP_CATALOG } from "../src/data/maps";
import type { MapId, SaveDataV2, SaveDataV3 } from "../src/data/types";
import { TILE_SIZE, WAYPOINTS } from "../src/data/worldConfig";
import { InventorySystem } from "../src/systems/inventorySystem";
import { migrateSaveData, migrateV2toV3, sanitizeSaveData, SaveSystem } from "../src/systems/saveSystem";
import {
  createCorruptedPartialSave,
  createDangerousMapStrandedSaves,
  createEndgameVeteranV2,
  createFreshStarterV2,
  createFullBagHoarderV2,
  createMidgameAdventurerV2,
  getLegacySaveFixtures,
} from "./fixtures/legacySaves";

const WP_TOWN = WAYPOINTS.find((w) => w.id === "wp_town")!;
const TOWN_X = WP_TOWN.tx * TILE_SIZE + 8;
const TOWN_Y = WP_TOWN.ty * TILE_SIZE + 8;

function assertMigratedToTown(save: SaveDataV3 | null, label: string): SaveDataV3 {
  assert.ok(save, `${label}: migration must return a SaveDataV3 object`);
  assert.equal(save.version, 3, `${label}: version must be 3`);
  assert.equal(save.mapId, "town", `${label}: mapId must migrate to town`);
  assert.equal(save.player.x, TOWN_X, `${label}: player.x must align to wp_town`);
  assert.equal(save.player.y, TOWN_Y, `${label}: player.y must align to wp_town`);
  assert.equal(save.player.respawnWaypointId, "wp_town", `${label}: respawnWaypointId must be wp_town`);
  assert.ok(save.discoveredMapIds?.includes("town"), `${label}: discoveredMapIds must include town`);
  for (const mapId of save.discoveredMapIds ?? []) {
    assert.ok(Object.prototype.hasOwnProperty.call(MAP_CATALOG, mapId), `${label}: valid discovered mapId ${mapId}`);
  }
  return save;
}

function assertValidUniqueInventory(save: SaveDataV3, label: string) {
  const seenUids = new Set<string>();
  const allItems = [
    ...Object.values(save.equipment).filter((item): item is NonNullable<typeof item> => Boolean(item)),
    ...save.bag,
    ...(save.stash ?? []),
  ];
  for (const item of allItems) {
    assert.ok(ITEMS[item.defId], `${label}: item ${item.defId} must exist in ITEMS`);
    assert.ok(!seenUids.has(item.uid), `${label}: duplicate item uid ${item.uid}`);
    seenUids.add(item.uid);
  }
}

function assertIdempotentMigration(raw: unknown, label: string): SaveDataV3 {
  const run1 = migrateSaveData(raw);
  assert.ok(run1, `${label}: first migrateSaveData run must succeed`);
  const run2 = migrateSaveData(run1);
  assert.ok(run2, `${label}: second migrateSaveData run must succeed`);
  const run3 = migrateSaveData(JSON.parse(JSON.stringify(run2)) as unknown);
  assert.ok(run3, `${label}: third migrateSaveData run (from parsed JSON) must succeed`);
  assert.equal(
    JSON.stringify(run2),
    JSON.stringify(run1),
    `${label}: running migration twice must produce byte-for-byte identical JSON`
  );
  assert.equal(
    JSON.stringify(run3),
    JSON.stringify(run1),
    `${label}: running migration three times must produce byte-for-byte identical JSON`
  );
  assert.deepEqual(run2, run1, `${label}: deep equality holds across repeated migrations`);
  assert.equal(migrateV2toV3(run1), null, `${label}: migrated V3 is not re-treated as V2`);
  return run1;
}

function cleanupAccountKeys(account: string) {
  const norm = account.trim().toLowerCase();
  localStorage.removeItem(`pixtel_save_${norm}`);
  localStorage.removeItem(`pixtel_save_backup_v2:${norm}`);
  localStorage.removeItem(`pixtel_openworld_save_v3:account:${encodeURIComponent(norm)}`);
  localStorage.removeItem(`pixtel_hidden_unlocks_v1:account:${encodeURIComponent(norm)}`);
}

export function registerPhase4MigrationTests(runTest: (name: string, fn: () => void) => void) {
  runTest("Phase 4.3 migration: all 6 legacy fixtures migrate safely to Town with progress & idempotency", () => {
    const allFixtures = getLegacySaveFixtures();
    assert.deepEqual(
      Object.keys(allFixtures).sort(),
      [
        "corrupted_partial_save",
        "dangerous_map_stranded",
        "endgame_veteran",
        "fresh_starter",
        "full_bag_hoarder",
        "midgame_adventurer",
      ],
      "All 6 canonical sample fixtures are exported"
    );

    // 1. fresh_starter
    const freshRaw = createFreshStarterV2();
    const freshMigrated = assertMigratedToTown(assertIdempotentMigration(freshRaw, "fresh_starter"), "fresh_starter");
    assertValidUniqueInventory(freshMigrated, "fresh_starter");
    assert.equal(freshMigrated.savedAt, freshRaw.savedAt);
    assert.equal(freshMigrated.classId, "prism_knight");
    assert.equal(freshMigrated.player.name, "TanBinh");
    assert.equal(freshMigrated.player.level, 1);
    assert.equal(freshMigrated.player.gold, 30);
    assert.equal(freshMigrated.bag.length, 2);
    assert.equal(freshMigrated.quests.q_intro_slime?.state, "active");
    assert.equal(freshMigrated.quests.q_intro_slime?.counts.slimes, 2);
    assert.equal(freshMigrated.tutorialCompleted, false);

    // 2. midgame_adventurer
    const midRaw = createMidgameAdventurerV2();
    const midMigrated = assertMigratedToTown(
      assertIdempotentMigration(midRaw, "midgame_adventurer"),
      "midgame_adventurer"
    );
    assertValidUniqueInventory(midMigrated, "midgame_adventurer");
    assert.equal(midMigrated.classId, "chroma_mage");
    assert.equal(midMigrated.player.level, 8);
    assert.equal(midMigrated.player.gold, 1450);
    assert.equal(midMigrated.player.statPoints, 4);
    assert.deepEqual(midMigrated.player.allocatedStats, { str: 2, vit: 6, agi: 3, crt: 5 });
    assert.equal(Object.keys(midMigrated.equipment).length, 4);
    assert.equal(midMigrated.equipment.weapon?.defId, "wpn_chroma_scepter");
    assert.equal(midMigrated.equipment.weapon?.enhanceLevel, 5);
    assert.equal(midMigrated.equipment.weapon?.infusedElement, "fire");
    assert.equal(midMigrated.equipment.weapon?.pityBonus, 15);
    assert.deepEqual(midMigrated.equipment.weapon?.bonusStats, { mag: 8, elementBonus: 10 });
    assert.equal(midMigrated.bag.length, 8);
    assert.equal(midMigrated.stash?.length, 2);
    assert.equal(midMigrated.bagCapacity, 50);
    assert.equal(midMigrated.backpackTier, 1);
    assert.deepEqual(midMigrated.autoSell, { maxRarity: "common", includeOffClass: true });
    assert.deepEqual(midMigrated.unlockedWaypoints, midRaw.unlockedWaypoints);
    assert.deepEqual(midMigrated.openedChests, midRaw.openedChests);
    assert.deepEqual(midMigrated.discoveredLore, midRaw.discoveredLore);
    assert.deepEqual(midMigrated.defeatedBossIds, ["boss_xing_warden"]);
    assert.equal(Object.keys(midMigrated.quests).length, 9);
    assert.equal(midMigrated.quests.q_meadow_boss?.state, "completed");
    assert.equal(midMigrated.quests.sq_kael_3?.counts.k_stk, 3);
    assert.equal(midMigrated.stats.reactionsTriggered, 31);

    // 3. endgame_veteran
    const endRaw = createEndgameVeteranV2();
    const endMigrated = assertMigratedToTown(
      assertIdempotentMigration(endRaw, "endgame_veteran"),
      "endgame_veteran"
    );
    assertValidUniqueInventory(endMigrated, "endgame_veteran");
    assert.equal(endMigrated.classId, "bit_rogue");
    assert.equal(endMigrated.player.level, 20);
    assert.equal(endMigrated.player.gold, 18500);
    assert.equal(endMigrated.equipment.weapon?.enhanceLevel, 8);
    assert.equal(endMigrated.equipment.weapon?.infusedElement, "void");
    assert.equal(endMigrated.equipment.armor?.infusedElement, "wind");
    assert.equal(endMigrated.equipment.accessory?.infusedElement, "quake");
    assert.deepEqual(endMigrated.defeatedBossIds, endRaw.defeatedBossIds);
    assert.deepEqual(endMigrated.unlockedHiddenItems, endRaw.unlockedHiddenItems);
    assert.deepEqual(endMigrated.unlockedHiddenRecipes, endRaw.unlockedHiddenRecipes);
    assert.deepEqual(endMigrated.gachaState, endRaw.gachaState);
    assert.deepEqual(endMigrated.progression, endRaw.progression);
    assert.equal(endMigrated.unlockedWaypoints.length, 9);
    assert.equal(endMigrated.discoveredLore?.length, 8);
    assert.equal(endMigrated.seenCutscenes?.length, 6);
    assert.equal(endMigrated.tutorialCompleted, true);

    // 4. full_bag_hoarder (both 40/40 and 80/80 bag capacity + 80/80 stash + 4 equipped after boots removal)
    for (const bagSlots of [40, 80] as const) {
      const hoarderRaw = createFullBagHoarderV2(bagSlots);
      const hoarderMigrated = assertMigratedToTown(
        assertIdempotentMigration(hoarderRaw, `full_bag_hoarder_${bagSlots}`),
        `full_bag_hoarder_${bagSlots}`
      );
      assertValidUniqueInventory(hoarderMigrated, `full_bag_hoarder_${bagSlots}`);
      assert.equal(Object.keys(hoarderMigrated.equipment).length, 4);
      assert.equal(hoarderMigrated.bag.length, bagSlots, `full_bag_hoarder_${bagSlots}: zero bag items lost`);
      assert.equal(hoarderMigrated.bagCapacity, bagSlots);
      assert.equal(hoarderMigrated.backpackTier, bagSlots === 80 ? 4 : 0);
      assert.equal(hoarderMigrated.stash?.length, 80, `full_bag_hoarder_${bagSlots}: zero stash items lost`);
      assert.deepEqual(
        hoarderMigrated.bag.map((item) => item.uid),
        hoarderRaw.bag.map((item) => item.uid),
        `full_bag_hoarder_${bagSlots}: exact bag item order & UIDs preserved`
      );
      assert.deepEqual(
        hoarderMigrated.stash?.map((item) => item.uid),
        hoarderRaw.stash?.map((item) => item.uid),
        `full_bag_hoarder_${bagSlots}: exact stash item order & UIDs preserved`
      );

      // Verify InventorySystem loads the migrated full inventory without truncation
      const inv = new InventorySystem();
      inv.loadState(hoarderMigrated.player.gold, hoarderMigrated.equipment, hoarderMigrated.bag, {
        bagCapacity: hoarderMigrated.bagCapacity,
        backpackTier: hoarderMigrated.backpackTier,
        stash: hoarderMigrated.stash,
        autoSell: hoarderMigrated.autoSell,
      });
      assert.equal(inv.bag.length, bagSlots);
      assert.equal(inv.bagCapacity, bagSlots);
      assert.equal(inv.stash.length, 80);
      assert.equal(Object.keys(inv.equipment).length, 4);
    }

    // 5. dangerous_map_stranded (V2 deep inside Ruins/The Eraser AND V3 invalid mapId "abyss_deleted")
    const stranded = createDangerousMapStrandedSaves();
    const strandedV2 = assertMigratedToTown(
      assertIdempotentMigration(stranded.v2Ruins, "dangerous_map_stranded_v2"),
      "dangerous_map_stranded_v2"
    );
    assertValidUniqueInventory(strandedV2, "dangerous_map_stranded_v2");
    assert.equal(strandedV2.player.level, 18);
    assert.equal(strandedV2.player.gold, 4200);
    assert.deepEqual(strandedV2.defeatedBossIds, ["boss_xing_warden", "boss_blight_root", "boss_gilded_null"]);
    assert.equal(strandedV2.quests.q_final_eraser?.state, "active");

    const strandedV3 = assertMigratedToTown(
      assertIdempotentMigration(stranded.v3InvalidMap, "dangerous_map_stranded_v3_invalid_map"),
      "dangerous_map_stranded_v3_invalid_map"
    );
    assertValidUniqueInventory(strandedV3, "dangerous_map_stranded_v3_invalid_map");
    assert.deepEqual(strandedV3.discoveredMapIds, ["town", "meadow"]);
    assert.equal(strandedV3.player.level, 18);

    // 6. corrupted_partial_save (both JS object with NaN/Infinity and JSON-serialized version)
    const corruptJs = createCorruptedPartialSave();
    const corruptMigrated = assertMigratedToTown(
      assertIdempotentMigration(corruptJs, "corrupted_partial_save_js"),
      "corrupted_partial_save_js"
    );
    assertValidUniqueInventory(corruptMigrated, "corrupted_partial_save_js");
    assert.equal(corruptMigrated.savedAt, 0, "Missing savedAt deterministically defaults to 0");
    assert.equal(corruptMigrated.player.name, "CorruptMage");
    assert.equal(corruptMigrated.player.level, 100);
    assert.equal(corruptMigrated.player.gold, 0);
    assert.equal(corruptMigrated.player.hp, 100);
    assert.equal(corruptMigrated.player.xp, 0);
    assert.equal(corruptMigrated.player.xpNext, 1);
    assert.equal(corruptMigrated.player.overdrive, 100);
    assert.equal(corruptMigrated.player.statPoints, 0);
    assert.deepEqual(corruptMigrated.player.allocatedStats, { str: 0, vit: 0, agi: 0, crt: 0 });
    assert.deepEqual(corruptMigrated.quests, {});
    assert.deepEqual(corruptMigrated.stats, {
      kills: 0,
      mined: 0,
      chestsOpened: 0,
      bossesDefeated: 0,
      reactionsTriggered: 0,
    });
    assert.equal(corruptMigrated.equipment.weapon?.defId, "wpn_chroma_scepter");
    assert.equal(corruptMigrated.equipment.weapon?.enhanceLevel, 10);
    assert.equal(corruptMigrated.equipment.helmet, undefined, "Invalid helmet defId is removed");
    assert.equal(corruptMigrated.equipment.armor?.enhanceLevel, 0);
    assert.equal(corruptMigrated.bag.length, 3, "All 3 valid bag items survive duplicate UIDs & invalid siblings");
    assert.equal(corruptMigrated.bag[0]?.qty, 9999);
    assert.equal(corruptMigrated.bag[0]?.enhanceLevel, 0, "Consumable enhanceLevel resets to 0");
    assert.equal(corruptMigrated.bag[2]?.infusedElement, undefined, "Invalid infusedElement is dropped");
    assert.equal(corruptMigrated.stash?.length, 1, "Valid stash item survives duplicate UID with bag/equipment");
    assert.equal(corruptMigrated.stash?.[0]?.defId, "mat_prism_shard");
    assert.deepEqual(corruptMigrated.unlockedWaypoints, ["wp_town"]);
    assert.deepEqual(corruptMigrated.openedChests, ["camp_meadow_1"]);
    assert.deepEqual(corruptMigrated.discoveredMapIds, ["town", "meadow"]);
    assert.equal(corruptMigrated.bagCapacity, 80);
    assert.equal(corruptMigrated.backpackTier, 4);
    assert.deepEqual(corruptMigrated.gachaState, {
      pityEpic: {},
      pityLegend: { banner_spring: 0, bad_nan: 0, valid_banner: 9 },
      totalRolls: 0,
      history: [
        { itemId: "sea_wpn_spring_katana", bannerId: "banner_spring", rarity: "legendary", at: 0 },
      ],
    });

    // Also test JSON-roundtripped corrupted save & non-object gachaState
    const corruptJson = JSON.parse(JSON.stringify(createCorruptedPartialSave())) as Record<string, unknown>;
    corruptJson.gachaState = "corrupted_string";
    const corruptJsonMigrated = assertMigratedToTown(
      assertIdempotentMigration(corruptJson, "corrupted_partial_save_json"),
      "corrupted_partial_save_json"
    );
    assert.equal(corruptJsonMigrated.gachaState, undefined);

    // Verify coordinate-only V3 save without savedAt also stays deterministic and preserves valid map
    const coordV3 = assertIdempotentMigration(
      {
        version: 3,
        classId: "prism_knight",
        player: { x: 100 * TILE_SIZE, y: 100 * TILE_SIZE },
      },
      "legacy_coord_only_v3"
    );
    assert.equal(coordV3.mapId, "ruins");
    assert.equal(coordV3.savedAt, 0);
    assert.ok(coordV3.discoveredMapIds?.includes("town"));
    assert.equal(sanitizeSaveData({ version: 1, classId: "prism_knight", player: {} }), null);
  });

  runTest("Phase 4.3 backup & rollback: account V2, legacy key, invalid mapId, isolation & guest fallback", () => {
    const accountA = "p4_mig_account_a";
    const accountB = "p4_mig_account_b";
    const prevGuestSave = sessionStorage.getItem("pixtel_guest_save_v1");
    const prevGuestBackup = sessionStorage.getItem("pixtel_guest_save_backup_v2");
    cleanupAccountKeys(accountA);
    cleanupAccountKeys(accountB);

    try {
      // 1. Account V2 migration backup -> idempotent backup -> rollback -> re-migrate
      const rawV2Obj = createEndgameVeteranV2();
      const rawV2Json = JSON.stringify(rawV2Obj);
      localStorage.setItem(`pixtel_save_${accountA}`, rawV2Json);

      const sysA = new SaveSystem();
      sysA.setAccountScope(accountA);
      assert.equal(sysA.hasMigrationBackup(), false);
      assert.equal(sysA.getMigrationBackup(), null);
      assert.equal(sysA.rollbackMigration(), false, "Rollback returns false when no backup exists");

      const firstLoad = sysA.load();
      assert.equal(firstLoad?.version, 3);
      assert.equal(firstLoad?.mapId, "town");
      assert.equal(firstLoad?.player.x, TOWN_X);
      assert.equal(firstLoad?.player.y, TOWN_Y);
      assert.equal(sysA.hasMigrationBackup(), true);
      assert.equal(sysA.getMigrationBackup(), rawV2Json);
      assert.equal(localStorage.getItem(`pixtel_save_backup_v2:${accountA}`), rawV2Json);
      assert.equal(
        (JSON.parse(localStorage.getItem(`pixtel_save_${accountA}`)!) as SaveDataV2).version,
        3,
        "Migrated V3 save is persisted to account key"
      );

      // Account isolation check
      const sysB = new SaveSystem();
      sysB.setAccountScope(accountB);
      assert.equal(sysB.hasMigrationBackup(), false, "Backup is strictly scoped per account");
      assert.equal(sysB.getMigrationBackup(), null);

      // Idempotent backup: second load (even if raw V2 were re-injected) MUST NOT overwrite existing backup
      const secondV2Json = JSON.stringify(createFreshStarterV2());
      localStorage.setItem(`pixtel_save_${accountA}`, secondV2Json);
      sysA.load();
      assert.equal(
        sysA.getMigrationBackup(),
        rawV2Json,
        "Existing pre-migration backup is never overwritten on subsequent loads"
      );

      // Rollback restores original raw JSON without re-migrating until next load()
      assert.equal(sysA.rollbackMigration(), true);
      assert.equal(sysA.hasMigrationBackup(), false, "Rollback clears the backup key");
      assert.equal(sysA.getMigrationBackup(), null);
      assert.equal(
        localStorage.getItem(`pixtel_save_${accountA}`),
        rawV2Json,
        "Rollback restores the exact backed-up pre-migration JSON"
      );
      assert.equal(
        (JSON.parse(localStorage.getItem(`pixtel_save_${accountA}`)!) as SaveDataV2).version,
        2,
        "Restored save remains V2 until next load()"
      );
      assert.equal(sysA.rollbackMigration(), false, "Second rollback returns false");

      // Re-migration after rollback
      const remigrated = sysA.load();
      assert.equal(remigrated?.version, 3);
      assert.equal(remigrated?.mapId, "town");
      assert.equal(sysA.hasMigrationBackup(), true);
      assert.equal(sysA.getMigrationBackup(), rawV2Json);

      sysA.clearMigrationBackup();
      assert.equal(sysA.hasMigrationBackup(), false);

      // 2. Legacy account key migration creates backup & supports rollback
      cleanupAccountKeys(accountB);
      const legacyMidJson = JSON.stringify(createMidgameAdventurerV2());
      localStorage.setItem(`pixtel_openworld_save_v3:account:${encodeURIComponent(accountB)}`, legacyMidJson);
      const loadedLegacy = sysB.load();
      assert.equal(loadedLegacy?.version, 3);
      assert.equal(loadedLegacy?.mapId, "town");
      assert.equal(sysB.hasMigrationBackup(), true);
      assert.equal(sysB.getMigrationBackup(), legacyMidJson);
      assert.equal(sysB.rollbackMigration(), true);
      assert.equal(localStorage.getItem(`pixtel_save_${accountB}`), legacyMidJson);

      // 3. Invalid mapId in V3 triggers backup & Town relocation
      cleanupAccountKeys(accountB);
      const invalidMapRaw = JSON.stringify(createDangerousMapStrandedSaves().v3InvalidMap);
      localStorage.setItem(`pixtel_save_${accountB}`, invalidMapRaw);
      const repairedV3 = sysB.load();
      assert.equal(repairedV3?.mapId, "town");
      assert.equal(repairedV3?.player.x, TOWN_X);
      assert.equal(repairedV3?.player.y, TOWN_Y);
      assert.equal(repairedV3?.player.respawnWaypointId, "wp_town");
      assert.equal(sysB.hasMigrationBackup(), true);
      assert.equal(sysB.getMigrationBackup(), invalidMapRaw);
      assert.equal(sysB.rollbackMigration(), true);
      assert.equal(
        (JSON.parse(localStorage.getItem(`pixtel_save_${accountB}`)!) as { mapId: MapId | string }).mapId,
        "abyss_deleted",
        "Rollback restores original invalid-map V3 JSON until next load()"
      );

      // 4. Guest mode sessionStorage backup & rollback
      const guest = new SaveSystem();
      guest.clear();
      const guestV2Json = JSON.stringify(createFreshStarterV2());
      sessionStorage.setItem("pixtel_guest_save_v1", guestV2Json);
      const guestLoaded = guest.load();
      assert.equal(guestLoaded?.version, 3);
      assert.equal(guestLoaded?.mapId, "town");
      assert.equal(guest.hasMigrationBackup(), true);
      assert.equal(guest.getMigrationBackup(), guestV2Json);
      assert.equal(sessionStorage.getItem("pixtel_guest_save_backup_v2"), guestV2Json);

      assert.equal(guest.rollbackMigration(), true);
      assert.equal(guest.hasMigrationBackup(), false);
      assert.equal(sessionStorage.getItem("pixtel_guest_save_v1"), guestV2Json);
      assert.equal(sessionStorage.getItem("pixtel_guest_save_backup_v2"), null);

      // Re-migrate guest after rollback
      const guestReLoaded = guest.load();
      assert.equal(guestReLoaded?.version, 3);
      assert.equal(guestReLoaded?.mapId, "town");
      assert.equal(guest.hasMigrationBackup(), true);

      // 5. Guest in-memory fallback when sessionStorage.setItem fails (e.g., private browsing quota 0)
      guest.clear();
      const originalSessionStorage = globalThis.sessionStorage;
      try {
        let memGuestReadable: string | null = guestV2Json;
        (globalThis as unknown as { sessionStorage: Storage }).sessionStorage = {
          length: 0,
          clear: () => {},
          key: () => null,
          getItem: (k: string) => (k === "pixtel_guest_save_v1" ? memGuestReadable : null),
          setItem: () => {
            throw new Error("QuotaExceededError");
          },
          removeItem: () => {
            memGuestReadable = null;
          },
        };
        const memGuest = new SaveSystem();
        const memLoaded = memGuest.load();
        assert.equal(memLoaded?.version, 3);
        assert.equal(memLoaded?.mapId, "town");
        assert.equal(memGuest.hasMigrationBackup(), true, "Guest backup falls back to memory when storage fails");
        assert.equal(memGuest.getMigrationBackup(), guestV2Json);
        assert.equal(memGuest.rollbackMigration(), true);
        assert.equal(memGuest.hasMigrationBackup(), false);
        const memReloaded = memGuest.load();
        assert.equal(memReloaded?.version, 3);
        assert.equal(memGuest.hasMigrationBackup(), true);
        memGuest.clear();
      } finally {
        (globalThis as unknown as { sessionStorage: Storage }).sessionStorage = originalSessionStorage;
      }
      guest.clear();
    } finally {
      cleanupAccountKeys(accountA);
      cleanupAccountKeys(accountB);
      if (prevGuestSave === null) {
        sessionStorage.removeItem("pixtel_guest_save_v1");
      } else {
        sessionStorage.setItem("pixtel_guest_save_v1", prevGuestSave);
      }
      if (prevGuestBackup === null) {
        sessionStorage.removeItem("pixtel_guest_save_backup_v2");
      } else {
        sessionStorage.setItem("pixtel_guest_save_backup_v2", prevGuestBackup);
      }
    }
  });
}

export function runPhase4MigrationTests(results: string[]): void {
  registerPhase4MigrationTests((name, fn) => {
    fn();
    results.push(`PASS · ${name}`);
  });
}
