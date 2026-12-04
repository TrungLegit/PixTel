import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  GUILD_MISSION_CATALOG,
  GUILD_VAULT_DEFAULT_CAPACITY,
  GUILD_VAULT_MAX_CAPACITY,
  VAULT_ROLE_DAILY_LIMITS,
  getUtcPlus7PeriodKeys,
  isGuildVaultItemTradable,
} from "../src/data/guildVaultMissionTypes";
import type { ItemInstance, SaveDataV2 } from "../src/data/types";
import type { GatewayChatMessage } from "../src/net/protocol";
import {
  GuildChatRouter,
  GuildMissionService,
  GuildVaultMissionError,
  GuildVaultService,
  MemoryGuildVaultMissionStore,
  SupabaseGuildVaultMissionStore,
  computeGuildRankings,
  type GuildChatPeer,
} from "../server/guildVaultAndMissions";
import { PlayerDataError, type PlayerDataRepository, type PlayerSaveRecord } from "../server/playerDataRepository";

function createTestSave(overrides: Partial<SaveDataV2> = {}): SaveDataV2 {
  const base: SaveDataV2 = {
    version: 3,
    savedAt: 1_700_000_000_000,
    mapId: "town",
    classId: "prism_knight",
    player: {
      name: "Tester",
      x: 1280,
      y: 1312,
      hp: 150,
      level: 12,
      xp: 0,
      xpNext: 300,
      gold: 50_000,
      overdrive: 0,
      statPoints: 0,
      allocatedStats: { str: 4, vit: 4, agi: 2, crt: 2 },
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag: [],
    bagCapacity: 40,
    backpackTier: 0,
    stash: [],
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    discoveredMapIds: ["town"],
    quests: {},
    stats: {
      kills: 0,
      mined: 0,
      chestsOpened: 0,
      bossesDefeated: 0,
      reactionsTriggered: 0,
    },
  };
  return {
    ...base,
    ...overrides,
    player: {
      ...base.player,
      ...(overrides.player ?? {}),
    },
  };
}

async function assertRejectsWithStatus(
  promise: Promise<unknown>,
  expectedStatus: number,
  messagePattern?: RegExp
): Promise<void> {
  let caught: unknown = null;
  try {
    await promise;
  } catch (err) {
    caught = err;
  }
  assert.ok(caught, `Expected promise to reject with HTTP status ${expectedStatus}`);
  assert.ok(
    caught instanceof GuildVaultMissionError || caught instanceof PlayerDataError,
    `Expected GuildVaultMissionError/PlayerDataError, got ${String(caught)}`
  );
  assert.equal(
    (caught as { statusCode: number }).statusCode,
    expectedStatus,
    `Expected status ${expectedStatus}, got ${(caught as { statusCode: number }).statusCode}: ${(caught as Error).message}`
  );
  if (messagePattern) {
    assert.match((caught as Error).message, messagePattern);
  }
}

export async function runPhase3GuildVaultMissionsTests(results: string[] = []): Promise<void> {
  // ---------------------------------------------------------------------------
  // 1. Catalog, Role Daily Limits & UTC+7 Period Key Rollover
  // ---------------------------------------------------------------------------
  const dailyCatalog = GUILD_MISSION_CATALOG.filter((m) => m.period === "daily");
  const weeklyCatalog = GUILD_MISSION_CATALOG.filter((m) => m.period === "weekly");
  assert.ok(dailyCatalog.length >= 3, "At least 3 daily guild missions configured");
  assert.ok(weeklyCatalog.length >= 3, "At least 3 weekly guild missions configured");
  for (const mission of GUILD_MISSION_CATALOG) {
    assert.ok(mission.target > 0, `Mission ${mission.id} target > 0`);
    assert.ok(mission.rewardGuildXp > 0, `Mission ${mission.id} rewardGuildXp > 0`);
    assert.ok(mission.rewardGuildGold > 0, `Mission ${mission.id} rewardGuildGold > 0`);
  }

  assert.deepEqual(VAULT_ROLE_DAILY_LIMITS.leader, { maxItems: 50, maxGold: 100_000_000 });
  assert.deepEqual(VAULT_ROLE_DAILY_LIMITS.officer, { maxItems: 10, maxGold: 50_000 });
  assert.deepEqual(VAULT_ROLE_DAILY_LIMITS.veteran, { maxItems: 3, maxGold: 10_000 });
  assert.deepEqual(VAULT_ROLE_DAILY_LIMITS.member, { maxItems: 0, maxGold: 0 });
  assert.equal(GUILD_VAULT_DEFAULT_CAPACITY, 40);
  assert.equal(GUILD_VAULT_MAX_CAPACITY, 80);

  // 2026-12-04 23:59:59 UTC+7 == 2026-12-04T16:59:59.000Z
  const beforeMidnightUtc7 = Date.parse("2026-12-04T16:59:59.000Z");
  const afterMidnightUtc7 = Date.parse("2026-12-04T17:00:00.000Z");
  const keysBefore = getUtcPlus7PeriodKeys(beforeMidnightUtc7);
  const keysAfter = getUtcPlus7PeriodKeys(afterMidnightUtc7);
  assert.equal(keysBefore.dailyKey, "2026-12-04");
  assert.equal(keysAfter.dailyKey, "2026-12-05");
  assert.equal(keysBefore.weeklyKey, "2026-W49");
  assert.equal(keysAfter.weeklyKey, "2026-W49");

  // Sunday 23:59:59 UTC+7 -> Monday 00:00:00 UTC+7 weekly rollover
  const sundayEndUtc7 = Date.parse("2026-12-06T16:59:59.000Z");
  const mondayStartUtc7 = Date.parse("2026-12-06T17:00:00.000Z");
  assert.equal(getUtcPlus7PeriodKeys(sundayEndUtc7).weeklyKey, "2026-W49");
  assert.equal(getUtcPlus7PeriodKeys(mondayStartUtc7).weeklyKey, "2026-W50");

  // ---------------------------------------------------------------------------
  // 2. Deposit/Withdraw Atomicity, Idempotency Replay, Tradability & Rollback
  // ---------------------------------------------------------------------------
  let currentClockMs = Date.parse("2026-12-04T12:00:00.000Z"); // 19:00 UTC+7 on 2026-12-04
  const store = new MemoryGuildVaultMissionStore();
  const missionService = new GuildMissionService(store, { nowMs: () => currentClockMs });
  const vaultService = new GuildVaultService(store, {
    nowMs: () => currentClockMs,
    onContribution: async ({ guildId, userId, amount, nowMs }) => {
      await missionService.recordProgress({
        guildId,
        userId,
        kind: "guild_contribute",
        amount,
        nowMs,
      });
    },
  });

  const guildId = "11111111-1111-4111-8111-111111111111";
  const leaderId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const officerId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const veteranId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const memberId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

  store.seedGuild({
    guildId,
    name: "Lăng Kính Hội",
    tag: "LKH",
    leaderId,
    level: 1,
    xp: 0,
    goldTreasury: 20_000,
    vaultCapacity: 40,
  });
  store.seedMember({ guildId, userId: leaderId, username: "BangChu", role: "leader" });
  store.seedMember({ guildId, userId: officerId, username: "PhoBang", role: "officer" });
  store.seedMember({ guildId, userId: veteranId, username: "CuuBinh", role: "veteran" });
  store.seedMember({ guildId, userId: memberId, username: "TanBinh", role: "member" });

  const tradableGear: ItemInstance = {
    uid: "eq_meadow_blade_1",
    defId: "wpn_meadow_edge",
    qty: 1,
    enhanceLevel: 6,
    pityBonus: 15,
    infusedElement: "fire",
    bonusStats: { atk: 12, crit: 5 },
  };
  const tradableMat: ItemInstance = {
    uid: "mat_ore_stack_1",
    defId: "mat_iron_ore",
    qty: 10,
    enhanceLevel: 0,
  };
  const hiddenItem: ItemInstance = {
    uid: "hid_item_1",
    defId: "hid_craft_prism_blade",
    qty: 1,
    enhanceLevel: 0,
  };
  const exoticItem: ItemInstance = {
    uid: "exo_item_1",
    defId: "exo_wpn_blood_greatsword",
    qty: 1,
    enhanceLevel: 0,
  };
  const seasonalItem: ItemInstance = {
    uid: "sea_item_1",
    defId: "sea_wpn_spring_katana",
    qty: 1,
    enhanceLevel: 0,
  };
  const keyItem: ItemInstance = {
    uid: "key_item_1",
    defId: "key_season_spring",
    qty: 2,
    enhanceLevel: 0,
  };

  store.seedPlayerSave(
    memberId,
    createTestSave({
      player: {
        name: "TanBinh",
        x: 1280,
        y: 1312,
        hp: 150,
        level: 12,
        xp: 0,
        xpNext: 300,
        gold: 5_000,
        overdrive: 0,
        respawnWaypointId: "wp_town",
      },
      bag: [tradableGear, tradableMat, hiddenItem, exoticItem, seasonalItem, keyItem],
    }),
    1
  );
  store.seedPlayerSave(officerId, createTestSave({ player: { name: "PhoBang", x: 1280, y: 1312, hp: 150, level: 15, xp: 0, xpNext: 400, gold: 25_000, overdrive: 0, respawnWaypointId: "wp_town" } }), 1);
  store.seedPlayerSave(veteranId, createTestSave({ player: { name: "CuuBinh", x: 1280, y: 1312, hp: 150, level: 14, xp: 0, xpNext: 350, gold: 10_000, overdrive: 0, respawnWaypointId: "wp_town" } }), 1);
  store.seedPlayerSave(leaderId, createTestSave({ player: { name: "BangChu", x: 1280, y: 1312, hp: 150, level: 20, xp: 0, xpNext: 600, gold: 500_000, overdrive: 0, respawnWaypointId: "wp_town" } }), 1);

  // Untradable item rejections
  assert.equal(isGuildVaultItemTradable("wpn_meadow_edge").tradable, true);
  assert.equal(isGuildVaultItemTradable("hid_craft_prism_blade").tradable, false);
  assert.equal(isGuildVaultItemTradable("exo_wpn_blood_greatsword").tradable, false);
  assert.equal(isGuildVaultItemTradable("sea_wpn_spring_katana").tradable, false);
  assert.equal(isGuildVaultItemTradable("key_season_spring").tradable, false);

  for (const blockedItem of [hiddenItem, exoticItem, seasonalItem, keyItem]) {
    await assertRejectsWithStatus(
      vaultService.depositItem({
        guildId,
        userId: memberId,
        itemUid: blockedItem.uid,
        qty: 1,
        idempotencyKey: randomUUID(),
      }),
      400,
      /Kho Bang|Ẩn|Độc Lạ|Độc Quyền Mùa|Chìa/
    );
  }

  // Deposit tradable gear with idempotency replay
  const depGearKey = randomUUID();
  const depGearRes1 = await vaultService.depositItem({
    guildId,
    userId: memberId,
    itemUid: tradableGear.uid,
    idempotencyKey: depGearKey,
  });
  assert.equal(depGearRes1.replayed, false);
  assert.equal(depGearRes1.version, 2);
  assert.equal(depGearRes1.items.length, 1);
  assert.equal(depGearRes1.items[0].item.enhanceLevel, 6);
  assert.equal(depGearRes1.items[0].item.infusedElement, "fire");
  assert.deepEqual(depGearRes1.items[0].item.bonusStats, { atk: 12, crit: 5 });
  assert.equal(depGearRes1.save.bag.some((i) => i.uid === tradableGear.uid), false);

  // Idempotency replay returns identical response without mutating version or duplicating vault item
  const depGearReplay = await vaultService.depositItem({
    guildId,
    userId: memberId,
    itemUid: tradableGear.uid,
    idempotencyKey: depGearKey,
  });
  assert.equal(depGearReplay.replayed, true);
  assert.equal(depGearReplay.version, 2);
  assert.equal(depGearReplay.items.length, 1);

  // Reusing same idempotency key for different payload throws 409
  await assertRejectsWithStatus(
    vaultService.depositItem({
      guildId,
      userId: memberId,
      itemUid: tradableMat.uid,
      qty: 3,
      idempotencyKey: depGearKey,
    }),
    409
  );

  // Partial stackable deposit + stack merge
  const depMat1 = await vaultService.depositItem({
    guildId,
    userId: memberId,
    itemUid: tradableMat.uid,
    qty: 4,
    idempotencyKey: randomUUID(),
  });
  assert.equal(depMat1.version, 3);
  assert.equal(depMat1.save.bag.find((i) => i.uid === tradableMat.uid)?.qty, 6);
  const depMat2 = await vaultService.depositItem({
    guildId,
    userId: memberId,
    itemUid: tradableMat.uid,
    qty: 6,
    idempotencyKey: randomUUID(),
  });
  assert.equal(depMat2.version, 4);
  assert.equal(depMat2.save.bag.some((i) => i.uid === tradableMat.uid), false);
  const vaultMatEntry = depMat2.items.find((e) => e.item.defId === "mat_iron_ore");
  assert.equal(vaultMatEntry?.item.qty, 10, "Stackable deposits merge cleanly in vault");

  // Gold deposit & idempotency
  const depGoldKey = randomUUID();
  const depGold1 = await vaultService.depositGold({
    guildId,
    userId: memberId,
    amount: 500,
    idempotencyKey: depGoldKey,
  });
  assert.equal(depGold1.goldTreasury, 20_500);
  assert.equal(depGold1.save.player.gold, 4_500);
  const depGoldReplay = await vaultService.depositGold({
    guildId,
    userId: memberId,
    amount: 500,
    idempotencyKey: depGoldKey,
  });
  assert.equal(depGoldReplay.replayed, true);
  assert.equal(depGoldReplay.goldTreasury, 20_500);

  // Member (role: "member") cannot withdraw items or gold (0/0 limit)
  await assertRejectsWithStatus(
    vaultService.withdrawItem({
      guildId,
      userId: memberId,
      itemUid: tradableGear.uid,
      idempotencyKey: randomUUID(),
    }),
    403
  );
  await assertRejectsWithStatus(
    vaultService.withdrawGold({
      guildId,
      userId: memberId,
      amount: 1,
      idempotencyKey: randomUUID(),
    }),
    403
  );

  // Rollback atomicity when player_saves persistence fails
  const failingSaveRepo: PlayerDataRepository = {
    async getUsername() {
      return "BangChu";
    },
    async getSave() {
      return {
        save: createTestSave({ player: { name: "BangChu", x: 0, y: 0, hp: 100, level: 20, xp: 0, xpNext: 100, gold: 10_000, overdrive: 0, respawnWaypointId: "wp_town" } }),
        version: 1,
        updatedAt: new Date().toISOString(),
      };
    },
    async putSave() {
      throw new PlayerDataError("Simulated save conflict", 409);
    },
    async cleanupExpiredIdempotencyKeys() {
      return 0;
    },
  };
  const rollbackStore = new MemoryGuildVaultMissionStore({ playerRepo: failingSaveRepo });
  rollbackStore.seedGuild({ guildId: "g-rb", name: "RB", tag: "RB", leaderId, goldTreasury: 5_000 });
  rollbackStore.seedMember({ guildId: "g-rb", userId: leaderId, username: "BangChu", role: "leader" });
  const rollbackVault = new GuildVaultService(rollbackStore);
  await assertRejectsWithStatus(
    rollbackVault.withdrawGold({
      guildId: "g-rb",
      userId: leaderId,
      amount: 1_000,
      idempotencyKey: randomUUID(),
    }),
    409
  );
  assert.equal((await rollbackStore.getGuild("g-rb"))?.goldTreasury, 5_000, "Guild gold untouched on save rollback");
  assert.equal((await rollbackStore.getVaultLogs("g-rb")).length, 0, "No log written on save rollback");

  // ---------------------------------------------------------------------------
  // 3. Concurrent Race Tests (Last Item Dupe & Simultaneous Daily Cap)
  // ---------------------------------------------------------------------------
  const raceStore = new MemoryGuildVaultMissionStore({ simulatedAsyncDelayMs: 15 });
  const raceVault = new GuildVaultService(raceStore, { nowMs: () => currentClockMs });
  const raceGuildId = "22222222-2222-4222-8222-222222222222";
  raceStore.seedGuild({
    guildId: raceGuildId,
    name: "RaceGuard",
    tag: "RACE",
    leaderId,
    goldTreasury: 100_000,
    vaultCapacity: 40,
  });
  raceStore.seedMember({ guildId: raceGuildId, userId: leaderId, username: "Leader", role: "leader" });
  raceStore.seedMember({ guildId: raceGuildId, userId: officerId, username: "Officer", role: "officer" });
  raceStore.seedMember({
    guildId: raceGuildId,
    userId: veteranId,
    username: "Veteran",
    role: "veteran",
    dailyWithdrawCount: 2, // 1 remaining out of 3!
    dailyWithdrawGold: 0,
    withdrawResetDate: getUtcPlus7PeriodKeys(currentClockMs).dailyKey,
  });

  raceStore.seedPlayerSave(leaderId, createTestSave({ player: { name: "Leader", x: 0, y: 0, hp: 100, level: 20, xp: 0, xpNext: 100, gold: 1000, overdrive: 0, respawnWaypointId: "wp_town" } }), 1);
  raceStore.seedPlayerSave(officerId, createTestSave({ player: { name: "Officer", x: 0, y: 0, hp: 100, level: 15, xp: 0, xpNext: 100, gold: 1000, overdrive: 0, respawnWaypointId: "wp_town" } }), 1);
  raceStore.seedPlayerSave(veteranId, createTestSave({ player: { name: "Veteran", x: 0, y: 0, hp: 100, level: 12, xp: 0, xpNext: 100, gold: 1000, overdrive: 0, respawnWaypointId: "wp_town" } }), 1);

  const lastSword: ItemInstance = {
    uid: "unique_last_sword",
    defId: "wpn_prism_halberd",
    qty: 1,
    enhanceLevel: 8,
  };
  const extraItemA: ItemInstance = { uid: "vet_race_item_a", defId: "hlm_starter", qty: 1, enhanceLevel: 0 };
  const extraItemB: ItemInstance = { uid: "vet_race_item_b", defId: "arm_cloth", qty: 1, enhanceLevel: 0 };
  raceStore.seedVaultItems(raceGuildId, [
    { item: lastSword, depositedBy: leaderId, depositedAt: "2026-12-04T00:00:00Z", updatedAt: "2026-12-04T00:00:00Z" },
    { item: extraItemA, depositedBy: leaderId, depositedAt: "2026-12-04T00:00:00Z", updatedAt: "2026-12-04T00:00:00Z" },
    { item: extraItemB, depositedBy: leaderId, depositedAt: "2026-12-04T00:00:00Z", updatedAt: "2026-12-04T00:00:00Z" },
  ]);

  // Race 1: Two simultaneous withdraw_item calls for the exact same last item!
  const itemRaceResults = await Promise.allSettled([
    raceVault.withdrawItem({
      guildId: raceGuildId,
      userId: leaderId,
      itemUid: lastSword.uid,
      idempotencyKey: randomUUID(),
    }),
    raceVault.withdrawItem({
      guildId: raceGuildId,
      userId: officerId,
      itemUid: lastSword.uid,
      idempotencyKey: randomUUID(),
    }),
  ]);
  const itemRaceFulfilled = itemRaceResults.filter((r) => r.status === "fulfilled");
  const itemRaceRejected = itemRaceResults.filter((r) => r.status === "rejected");
  assert.equal(itemRaceFulfilled.length, 1, "Concurrent withdraw of same item: exactly 1 succeeds");
  assert.equal(itemRaceRejected.length, 1, "Concurrent withdraw of same item: exactly 1 fails cleanly");
  assert.equal(
    (await raceStore.getVaultItems(raceGuildId)).some((e) => e.item.uid === lastSword.uid),
    false,
    "Last item removed from vault"
  );
  const leaderBagHasSword = (await raceStore.getPlayerSave(leaderId))?.save.bag.filter((i) => i.defId === "wpn_prism_halberd").length ?? 0;
  const officerBagHasSword = (await raceStore.getPlayerSave(officerId))?.save.bag.filter((i) => i.defId === "wpn_prism_halberd").length ?? 0;
  assert.equal(leaderBagHasSword + officerBagHasSword, 1, "Zero item duplication across bags");

  // Race 2: Veteran at 2/3 items fires 2 parallel withdraw_item calls for different items
  const vetCapRace = await Promise.allSettled([
    raceVault.withdrawItem({
      guildId: raceGuildId,
      userId: veteranId,
      itemUid: extraItemA.uid,
      idempotencyKey: randomUUID(),
    }),
    raceVault.withdrawItem({
      guildId: raceGuildId,
      userId: veteranId,
      itemUid: extraItemB.uid,
      idempotencyKey: randomUUID(),
    }),
  ]);
  assert.equal(vetCapRace.filter((r) => r.status === "fulfilled").length, 1, "Concurrent item cap: 1 succeeds");
  assert.equal(vetCapRace.filter((r) => r.status === "rejected").length, 1, "Concurrent item cap: 1 blocked at 3/3");

  // Race 3: Veteran fires 2 parallel withdrawGold(6_000) calls against 10_000 daily gold cap
  const goldRace = await Promise.allSettled([
    raceVault.withdrawGold({
      guildId: raceGuildId,
      userId: veteranId,
      amount: 6_000,
      idempotencyKey: randomUUID(),
    }),
    raceVault.withdrawGold({
      guildId: raceGuildId,
      userId: veteranId,
      amount: 6_000,
      idempotencyKey: randomUUID(),
    }),
  ]);
  assert.equal(goldRace.filter((r) => r.status === "fulfilled").length, 1, "Concurrent gold cap: 1 succeeds");
  assert.equal(goldRace.filter((r) => r.status === "rejected").length, 1, "Concurrent gold cap: 1 blocked");
  assert.equal((await raceStore.getGuild(raceGuildId))?.goldTreasury, 94_000);

  // ---------------------------------------------------------------------------
  // 4. Role Daily Caps (Veteran/Officer/Leader), Bag/Vault Capacity & UTC+7 Reset
  // ---------------------------------------------------------------------------
  // Advance clock across UTC+7 midnight -> Veteran's 3/3 items & 6,000/10,000 gold reset to 0!
  currentClockMs = Date.parse("2026-12-04T17:00:05.000Z"); // 2026-12-05 00:00:05 UTC+7
  const postResetSnap = await raceVault.getVaultSnapshot(raceGuildId, veteranId);
  assert.equal(postResetSnap.quota.usedItems, 0, "Veteran daily item counter resets at UTC+7 midnight");
  assert.equal(postResetSnap.quota.usedGold, 0, "Veteran daily gold counter resets at UTC+7 midnight");

  const resetWithdrawOk = await raceVault.withdrawGold({
    guildId: raceGuildId,
    userId: veteranId,
    amount: 10_000,
    idempotencyKey: randomUUID(),
  });
  assert.equal(resetWithdrawOk.quota.remainingGold, 0);
  await assertRejectsWithStatus(
    raceVault.withdrawGold({
      guildId: raceGuildId,
      userId: veteranId,
      amount: 1,
      idempotencyKey: randomUUID(),
    }),
    403
  );

  // Officer cap: 50,000 gold & 10 items
  const offGoldOk = await raceVault.withdrawGold({
    guildId: raceGuildId,
    userId: officerId,
    amount: 50_000,
    idempotencyKey: randomUUID(),
  });
  assert.equal(offGoldOk.quota.remainingGold, 0);
  await assertRejectsWithStatus(
    raceVault.withdrawGold({
      guildId: raceGuildId,
      userId: officerId,
      amount: 1,
      idempotencyKey: randomUUID(),
    }),
    403
  );

  // Full bag check (40/40 blocks new non-stackable withdrawal cleanly)
  const fullBagUserId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  store.seedMember({ guildId, userId: fullBagUserId, username: "FullBag", role: "officer" });
  const fullBagItems: ItemInstance[] = Array.from({ length: 40 }, (_, i) => ({
    uid: `filler_${i}`,
    defId: "hlm_starter",
    qty: 1,
    enhanceLevel: 0,
  }));
  store.seedPlayerSave(fullBagUserId, createTestSave({ bag: fullBagItems, bagCapacity: 40 }), 1);
  await assertRejectsWithStatus(
    vaultService.withdrawItem({
      guildId,
      userId: fullBagUserId,
      itemUid: tradableGear.uid,
      idempotencyKey: randomUUID(),
    }),
    400,
    /Túi đồ đã đầy/
  );
  // Quota was not consumed when bag_full happened
  const fullBagQuota = (await vaultService.getVaultSnapshot(guildId, fullBagUserId)).quota;
  assert.equal(fullBagQuota.usedItems, 0);

  // Full vault check (40/40 blocks new non-stackable deposit cleanly)
  const fullVaultGuildId = "33333333-3333-4333-8333-333333333333";
  store.seedGuild({
    guildId: fullVaultGuildId,
    name: "FullVault",
    tag: "FULL",
    leaderId,
    vaultCapacity: 40,
    goldTreasury: 200_000_000,
  });
  store.seedMember({ guildId: fullVaultGuildId, userId: leaderId, username: "BangChu", role: "leader" });
  store.seedVaultItems(
    fullVaultGuildId,
    Array.from({ length: 40 }, (_, i) => ({
      item: { uid: `vf_${i}`, defId: "hlm_starter", qty: 1, enhanceLevel: 0 },
      depositedBy: leaderId,
      depositedAt: "2026-12-04T00:00:00Z",
      updatedAt: "2026-12-04T00:00:00Z",
    }))
  );
  store.seedPlayerSave(
    leaderId,
    createTestSave({
      player: {
        name: "BangChu",
        x: 0,
        y: 0,
        hp: 150,
        level: 20,
        xp: 0,
        xpNext: 600,
        gold: 500_000,
        overdrive: 0,
        respawnWaypointId: "wp_town",
      },
      bag: [{ uid: "extra_dep_1", defId: "arm_cloth", qty: 1, enhanceLevel: 0 }],
    }),
    1
  );
  await assertRejectsWithStatus(
    vaultService.depositItem({
      guildId: fullVaultGuildId,
      userId: leaderId,
      itemUid: "extra_dep_1",
      idempotencyKey: randomUUID(),
    }),
    400,
    /Kho Bang đã đầy/
  );
  // Leader cap: 100,000,000 gold per day allowed, 100,000,001 rejected
  const leaderGoldOk = await vaultService.withdrawGold({
    guildId: fullVaultGuildId,
    userId: leaderId,
    amount: 100_000_000,
    idempotencyKey: randomUUID(),
  });
  assert.equal(leaderGoldOk.quota.remainingGold, 0);
  await assertRejectsWithStatus(
    vaultService.withdrawGold({
      guildId: fullVaultGuildId,
      userId: leaderId,
      amount: 1,
      idempotencyKey: randomUUID(),
    }),
    403
  );

  // ---------------------------------------------------------------------------
  // 5. Guild Missions (Progress, Idempotent Claims, UTC+7 Rotation) & Rankings
  // ---------------------------------------------------------------------------
  currentClockMs = Date.parse("2026-12-05T03:00:00.000Z"); // 2026-12-05 10:00 UTC+7 (Sat W49)
  const board1 = await missionService.getGuildMissions(guildId, memberId);
  assert.equal(board1.dailyKey, "2026-12-05");
  assert.equal(board1.weeklyKey, "2026-W49");

  // Non-member cannot record progress
  await assertRejectsWithStatus(
    missionService.recordProgress({
      guildId,
      userId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      kind: "kill_enemies",
      amount: 10,
    }),
    403
  );

  // Claiming before completion fails
  await assertRejectsWithStatus(
    missionService.claimMissionReward({
      guildId,
      userId: officerId,
      missionDefId: "daily_kill_enemies",
      idempotencyKey: randomUUID(),
    }),
    400
  );

  // Deduplicated sourceEventId + genuine progress completion
  await missionService.recordProgress({
    guildId,
    userId: memberId,
    kind: "kill_enemies",
    amount: 20,
    sourceEventId: "evt_kill_1",
  });
  await missionService.recordProgress({
    guildId,
    userId: memberId,
    kind: "kill_enemies",
    amount: 20,
    sourceEventId: "evt_kill_1", // duplicate ignored
  });
  await missionService.recordProgress({
    guildId,
    userId: officerId,
    kind: "kill_enemies",
    amount: 10,
  });

  const boardAfterKills = await missionService.getGuildMissions(guildId, officerId);
  const dailyKill = boardAfterKills.daily.find((m) => m.missionDefId === "daily_kill_enemies")!;
  const weeklyKill = boardAfterKills.weekly.find((m) => m.missionDefId === "weekly_kill_enemies")!;
  assert.equal(dailyKill.progress, 30);
  assert.equal(dailyKill.completed, true);
  assert.equal(weeklyKill.progress, 30);
  assert.equal(weeklyKill.completed, false);

  // Deposit gold on 2026-12-04 carried into weekly_guild_contribute (W49), while daily_guild_contribute rotated to 2026-12-05
  const weeklyContribBefore = boardAfterKills.weekly.find((m) => m.missionDefId === "weekly_guild_contribute")!;
  assert.ok(weeklyContribBefore.progress >= 500);
  assert.equal(boardAfterKills.daily.find((m) => m.missionDefId === "daily_guild_contribute")?.progress, 0);

  // Deposit 500G on 2026-12-05 progresses daily_guild_contribute via onContribution hook
  await vaultService.depositGold({
    guildId,
    userId: officerId,
    amount: 500,
    idempotencyKey: randomUUID(),
  });
  const boardAfterContrib = await missionService.getGuildMissions(guildId, officerId);
  const dailyContrib = boardAfterContrib.daily.find((m) => m.missionDefId === "daily_guild_contribute")!;
  assert.ok(dailyContrib.progress >= 500 && dailyContrib.completed);

  // Claim mission reward + idempotency replay + duplicate rejection
  const guildBeforeClaim = (await store.getGuild(guildId))!;
  const claimKey = randomUUID();
  const claim1 = await missionService.claimMissionReward({
    guildId,
    userId: officerId,
    missionDefId: "daily_kill_enemies",
    idempotencyKey: claimKey,
  });
  assert.equal(claim1.replayed, false);
  assert.equal(claim1.guildXp, guildBeforeClaim.xp + dailyKill.rewardGuildXp);
  assert.equal(claim1.guildGoldTreasury, guildBeforeClaim.goldTreasury + dailyKill.rewardGuildGold);

  const claimReplay = await missionService.claimMissionReward({
    guildId,
    userId: officerId,
    missionDefId: "daily_kill_enemies",
    idempotencyKey: claimKey,
  });
  assert.equal(claimReplay.replayed, true);
  assert.equal(claimReplay.guildXp, claim1.guildXp);
  assert.equal(claimReplay.guildGoldTreasury, claim1.guildGoldTreasury);

  await assertRejectsWithStatus(
    missionService.claimMissionReward({
      guildId,
      userId: officerId,
      missionDefId: "daily_kill_enemies",
      idempotencyKey: randomUUID(),
    }),
    409
  );

  // UTC+7 daily rollover (2026-12-06) keeps weekly progress (30/250) while rotating daily to 0/30
  currentClockMs = Date.parse("2026-12-05T17:00:05.000Z"); // 2026-12-06 00:00:05 UTC+7 (Sunday)
  const sundayBoard = await missionService.getGuildMissions(guildId, officerId);
  assert.equal(sundayBoard.dailyKey, "2026-12-06");
  assert.equal(sundayBoard.weeklyKey, "2026-W49");
  assert.equal(sundayBoard.daily.find((m) => m.missionDefId === "daily_kill_enemies")?.progress, 0);
  assert.equal(sundayBoard.weekly.find((m) => m.missionDefId === "weekly_kill_enemies")?.progress, 30);

  // Claiming expired yesterday periodKey is rejected
  await assertRejectsWithStatus(
    missionService.claimMissionReward({
      guildId,
      userId: officerId,
      missionDefId: "daily_guild_contribute",
      periodKey: "2026-12-05",
      idempotencyKey: randomUUID(),
    }),
    400
  );

  // Monday rollover (2026-12-07 00:00:05 UTC+7) rotates weekly missions too
  currentClockMs = Date.parse("2026-12-06T17:00:05.000Z");
  const mondayBoard = await missionService.getGuildMissions(guildId, officerId);
  assert.equal(mondayBoard.dailyKey, "2026-12-07");
  assert.equal(mondayBoard.weeklyKey, "2026-W50");
  assert.equal(mondayBoard.weekly.find((m) => m.missionDefId === "weekly_kill_enemies")?.progress, 0);

  // Guild rankings deterministic sort: level DESC, xp DESC, weeklyContribution DESC, memberCount DESC
  const rankings = computeGuildRankings(
    [
      { guildId: "g1", name: "Beta", tag: "BT", level: 5, xp: 1000, weeklyContribution: 400, memberCount: 15 },
      { guildId: "g2", name: "Alpha", tag: "AL", level: 6, xp: 200, weeklyContribution: 100, memberCount: 8 },
      { guildId: "g3", name: "Gamma", tag: "GM", level: 5, xp: 1000, weeklyContribution: 500, memberCount: 10 },
      { guildId: "g4", name: "Delta", tag: "DL", level: 5, xp: 1000, weeklyContribution: 500, memberCount: 22 },
    ],
    3
  );
  assert.equal(rankings.length, 3);
  assert.deepEqual(
    rankings.map((r) => ({ rank: r.rank, id: r.guildId })),
    [
      { rank: 1, id: "g2" }, // level 6
      { rank: 2, id: "g4" }, // level 5, xp 1000, weekly 500, members 22
      { rank: 3, id: "g3" }, // level 5, xp 1000, weekly 500, members 10
    ]
  );

  // ---------------------------------------------------------------------------
  // 6. Guild Chat Router (Cross-Guild Isolation, Block/Mute, Sanitize, History <= 100)
  // ---------------------------------------------------------------------------
  const chatRouter = new GuildChatRouter({ bannedWords: ["xấu_xa"] });
  const receivedByPeer = new Map<string, GatewayChatMessage[]>();
  const makePeer = (
    userId: string,
    username: string,
    peerGuildId: string | null,
    mapId = "town",
    blocked: string[] = [],
    mutedUntil = 0
  ): GuildChatPeer => {
    receivedByPeer.set(userId, []);
    return {
      userId,
      username,
      serverId: "aethel-1",
      mapId,
      guildId: peerGuildId,
      blockedUserIds: new Set(blocked),
      mutedUntil,
      lastChatAt: 0,
      send: (payload) => {
        receivedByPeer.get(userId)!.push(payload.message);
      },
    };
  };

  const peerA1 = makePeer("u_a1", "Alice", "guild_A", "town");
  const peerA2 = makePeer("u_a2", "Bob", "guild_A", "volcano");
  const peerA3Blocked = makePeer("u_a3", "Charlie", "guild_A", "meadow", ["u_a1"]); // Charlie blocked Alice
  const peerB1 = makePeer("u_b1", "Dave", "guild_B", "town");
  const peerNoGuild = makePeer("u_none", "Guest", null, "town");
  const allPeers = [peerA1, peerA2, peerA3Blocked, peerB1, peerNoGuild];

  // Guildless player blocked
  const noGuildRes = chatRouter.sendGuildMessage(peerNoGuild, "Hello", allPeers, 10_000);
  assert.equal(noGuildRes.ok, false);
  if (!noGuildRes.ok) assert.equal(noGuildRes.statusCode, 403);

  // Alice sends HTML/control chars + banned word across maps -> Bob gets it, Charlie/Dave/Guest do NOT
  const msg1Res = chatRouter.sendGuildMessage(
    peerA1,
    "  <b>Chào</b> anh em\u0007xấu_xa!  ",
    allPeers,
    10_000
  );
  assert.equal(msg1Res.ok, true);
  if (msg1Res.ok) {
    assert.equal(msg1Res.message.channel, "guild");
    assert.equal(msg1Res.message.text, "Chào anh em ******!");
    assert.deepEqual(msg1Res.deliveredUserIds.sort(), ["u_a1", "u_a2"]);
    assert.deepEqual(msg1Res.skippedBlockedUserIds, ["u_a3"]);
  }
  assert.equal(receivedByPeer.get("u_a2")?.length, 1);
  assert.equal(receivedByPeer.get("u_a3")?.length, 0);
  assert.equal(receivedByPeer.get("u_b1")?.length, 0);
  assert.equal(receivedByPeer.get("u_none")?.length, 0);
  assert.equal(chatRouter.getHistory("guild_A", peerA3Blocked.blockedUserIds).length, 0);
  assert.equal(chatRouter.getHistory("guild_B").length, 0);

  // Rate limit < 1s rejected
  const fastRes = chatRouter.sendGuildMessage(peerA1, "spam", allPeers, 10_500);
  assert.equal(fastRes.ok, false);
  if (!fastRes.ok) assert.equal(fastRes.statusCode, 429);

  // Messages longer than 240 chars are cleanly clamped
  const longRes = chatRouter.sendGuildMessage(peerA1, "A".repeat(320), allPeers, 12_000);
  assert.equal(longRes.ok, true);
  if (longRes.ok) assert.equal(longRes.message.text.length, 240);

  // Muted sender rejected until mute expires
  peerA2.mutedUntil = 20_000;
  const mutedRes = chatRouter.sendGuildMessage(peerA2, "muted", allPeers, 15_000);
  assert.equal(mutedRes.ok, false);
  if (!mutedRes.ok) assert.equal(mutedRes.statusCode, 403);
  const unmutedRes = chatRouter.sendGuildMessage(peerA2, "đã hết khóa", allPeers, 21_000);
  assert.equal(unmutedRes.ok, true);

  // Bounded history <= 100
  for (let i = 1; i <= 125; i++) {
    const res = chatRouter.sendGuildMessage(peerA1, `msg #${i}`, allPeers, 30_000 + i * 1_500);
    assert.equal(res.ok, true);
  }
  assert.equal(chatRouter.getHistorySize("guild_A"), 100);
  const histA = chatRouter.getHistory("guild_A");
  assert.equal(histA[0].text, "msg #26");
  assert.equal(histA[99].text, "msg #125");

  // ---------------------------------------------------------------------------
  // 7. SQL Migration Contract Check
  // ---------------------------------------------------------------------------
  const sqlPath = path.resolve(
    process.cwd(),
    "supabase/migrations/20261204102000_phase3_guild_vault_missions.sql"
  );
  const sql = fs.readFileSync(sqlPath, "utf8");
  for (const requiredToken of [
    "create table public.guild_vault_items",
    "create table public.guild_vault_logs",
    "create table public.guild_missions",
    "create table public.guild_vault_idempotency",
    "enable row level security",
    "from public, anon, authenticated",
    "to service_role",
    "public.guild_vault_transfer_atomic",
    "public.claim_guild_mission_atomic",
    "security definer",
    "Asia/Ho_Chi_Minh",
    "for update",
    "version = v_save.version + 1",
    "'{\"replayed\": true}'::jsonb",
    "'replayed', false",
  ]) {
    assert.ok(sql.includes(requiredToken), `SQL migration contains '${requiredToken}'`);
  }

  // ---------------------------------------------------------------------------
  // 8. Supabase Adapter Replay Flag & Optional defId/qty Resolution Check
  // ---------------------------------------------------------------------------
  const rpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];
  const sbSave = createTestSave({
    bag: [{ uid: "sb_ore_1", defId: "mat_iron_ore", qty: 5, enhanceLevel: 0 }],
  });
  const sbVaultItems = [
    {
      item_uid: "sb_vault_ore_1",
      item_json: { uid: "sb_vault_ore_1", defId: "mat_iron_ore", qty: 7, enhanceLevel: 0 },
      deposited_by: leaderId,
      deposited_at: "2026-12-05T00:00:00Z",
      updated_at: "2026-12-05T00:00:00Z",
    },
  ];
  let nextRpcReplay = false;
  const fakeSupabaseClient = {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const builder = {
        select() {
          return builder;
        },
        eq(col: string, val: unknown) {
          filters[col] = val;
          return builder;
        },
        in() {
          return builder;
        },
        order() {
          return builder;
        },
        limit() {
          return builder;
        },
        upsert: async () => ({ error: null }),
        maybeSingle: async () => {
          if (table === "player_saves") return { data: { save_json: sbSave }, error: null };
          if (table === "guilds") {
            return {
              data: {
                id: guildId,
                name: "SBGuild",
                tag: "SBG",
                leader_id: leaderId,
                level: 1,
                xp: 0,
                gold_treasury: 10_000,
                vault_capacity: 40,
                weekly_contribution: 0,
                join_mode: "open",
                min_level: 1,
              },
              error: null,
            };
          }
          if (table === "guild_members") {
            return {
              data: {
                guild_id: guildId,
                user_id: leaderId,
                role: "leader",
                contribution_xp: 0,
                contribution_gold: 0,
                daily_withdraw_count: 0,
                daily_withdraw_gold: 0,
                withdraw_reset_date: getUtcPlus7PeriodKeys(currentClockMs).dailyKey,
                joined_at: "2026-12-04T00:00:00Z",
              },
              error: null,
            };
          }
          if (table === "profiles") return { data: { username: "BangChu" }, error: null };
          return { data: null, error: null };
        },
        then(
          resolve: (res: { data: unknown; count?: number | null; error: null }) => unknown
        ) {
          if (table === "guild_vault_items") return Promise.resolve(resolve({ data: sbVaultItems, error: null }));
          if (table === "guild_vault_logs") return Promise.resolve(resolve({ data: [], error: null }));
          if (table === "guild_members") return Promise.resolve(resolve({ data: [], count: 1, error: null }));
          if (table === "guild_missions") {
            const keys = getUtcPlus7PeriodKeys(currentClockMs);
            return Promise.resolve(
              resolve({
                data: [
                  {
                    guild_id: guildId,
                    period_type: "daily",
                    period_key: keys.dailyKey,
                    mission_def_id: "daily_kill_enemies",
                    progress: 30,
                    target: 30,
                    completed_at: "2026-12-06T01:00:00Z",
                    claimed_at: "2026-12-06T02:00:00Z",
                    claimed_by: leaderId,
                  },
                ],
                error: null,
              })
            );
          }
          return Promise.resolve(resolve({ data: [], error: null }));
        },
      };
      return builder;
    },
    async rpc(fn: string, params: Record<string, unknown>) {
      rpcCalls.push({ fn, params });
      if (fn === "guild_vault_transfer_atomic") {
        return {
          data: {
            action: params.p_action,
            guildId: params.p_guild_id,
            version: 2,
            updatedAt: "2026-12-06T02:00:00Z",
            save_json: sbSave,
            goldTreasury: 10_000,
            logId: randomUUID(),
            replayed: nextRpcReplay,
          },
          error: null,
        };
      }
      if (fn === "claim_guild_mission_atomic") {
        return {
          data: {
            guildId: params.p_guild_id,
            guildXp: 120,
            guildGoldTreasury: 10_300,
            claimedAt: "2026-12-06T02:00:00Z",
            claimedBy: params.p_user_id,
            replayed: nextRpcReplay,
          },
          error: null,
        };
      }
      return { data: null, error: null };
    },
  } as unknown as SupabaseClient;

  const sbStore = new SupabaseGuildVaultMissionStore(fakeSupabaseClient);
  let sbContributionCalls = 0;
  const sbVaultService = new GuildVaultService(sbStore, {
    nowMs: () => currentClockMs,
    onContribution: () => {
      sbContributionCalls += 1;
    },
  });
  const sbMissionService = new GuildMissionService(sbStore, { nowMs: () => currentClockMs });

  // Deposit with omitted defId & qty resolves bag stackable defId="mat_iron_ore", qty=5, isStackable=true
  nextRpcReplay = false;
  const sbDep1 = await sbVaultService.depositItem({
    guildId,
    userId: leaderId,
    itemUid: "sb_ore_1",
    idempotencyKey: randomUUID(),
  });
  assert.equal(sbDep1.replayed, false);
  assert.equal(sbContributionCalls, 1);
  assert.equal(rpcCalls[0].params.p_item_def_id, "mat_iron_ore");
  assert.equal(rpcCalls[0].params.p_qty, 5);
  assert.equal(rpcCalls[0].params.p_is_stackable, true);
  assert.equal(rpcCalls[0].params.p_is_tradable, true);

  // Supabase idempotency replay propagates replayed=true and skips onContribution
  nextRpcReplay = true;
  const sbDepReplay = await sbVaultService.depositItem({
    guildId,
    userId: leaderId,
    itemUid: "sb_ore_1",
    idempotencyKey: randomUUID(),
  });
  assert.equal(sbDepReplay.replayed, true);
  assert.equal(sbContributionCalls, 1, "onContribution is not double-counted on Supabase replay");

  // Withdraw with omitted qty resolves vault stackable qty=7 and isStackable=true
  nextRpcReplay = false;
  const sbWithdraw = await sbVaultService.withdrawItem({
    guildId,
    userId: leaderId,
    itemUid: "sb_vault_ore_1",
    idempotencyKey: randomUUID(),
  });
  assert.equal(sbWithdraw.replayed, false);
  const withdrawRpc = rpcCalls[rpcCalls.length - 1];
  assert.equal(withdrawRpc.params.p_item_def_id, "mat_iron_ore");
  assert.equal(withdrawRpc.params.p_qty, 7);
  assert.equal(withdrawRpc.params.p_is_stackable, true);

  // Mission claim propagates replayed flag from Supabase RPC
  nextRpcReplay = true;
  const sbMissionReplay = await sbMissionService.claimMissionReward({
    guildId,
    userId: leaderId,
    missionDefId: "daily_kill_enemies",
    idempotencyKey: randomUUID(),
  });
  assert.equal(sbMissionReplay.replayed, true);

  results.push(
    "PASS · Phase 3.7–3.8 Guild Vault, Concurrency Mutex, UTC+7 Missions, Rankings & Guild Chat Router"
  );
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.endsWith("phase3GuildVaultMissionsTests.ts"));

if (isDirectExecution) {
  const results: string[] = [];
  runPhase3GuildVaultMissionsTests(results)
    .then(() => {
      for (const line of results) console.log(line);
    })
    .catch((err) => {
      console.error("FAIL · Phase 3 Guild Vault & Missions Tests:", err);
      process.exitCode = 1;
    });
}
