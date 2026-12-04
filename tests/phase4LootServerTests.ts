import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";
import { ITEMS } from "../src/data/items";
import {
  ENEMY_DROP_TABLES,
  MAP_ENEMY_DROP_TABLES,
  MAP_EXCLUSIVE_ITEM_IDS,
  MAP_SOURCE_LOOT_MATRIX,
  computeEffectiveEntryChance,
  computeEffectiveQualityWeights,
  findLootMatrixGaps,
  getMapSourceLootTable,
  isPityTargetItem,
  rollEnemyDropTable,
  rollMapSourceLoot,
  scaleDropChanceWithLuck,
} from "../src/data/lootTables";
import { EXPANSION_MAPS, MAP_CATALOG } from "../src/data/maps";
import type { LootSourceKind, MapId, Rarity, SaveDataV2 } from "../src/data/types";
import { startCoopServer } from "../server/coopServer";
import {
  PlayerDataError,
  type CommitLootRollInput,
  type LootRollResult,
  type PlayerDataRepository,
  type PlayerLootPityState,
  type PlayerSaveRecord,
} from "../server/playerDataRepository";
import type { WebSocketLike } from "../src/net/coopClient";
import { CoopClient } from "../src/net/coopClient";
import { GameGatewayClient } from "../src/net/gameGatewayClient";
import { LootClient } from "../src/net/lootClient";
import { WS_PROTOCOL_VERSION, type WsServerToClientMsg } from "../src/net/protocol";
import { WorldSpawner } from "../src/world/spawner";
import type { VfxManager } from "../src/vfx/vfxManager";
import { CombatSystem, type CombatContext } from "../src/systems/combat";
import { ColorRestorationSystem } from "../src/graphics/colorRestoration";
import { InventorySystem } from "../src/systems/inventorySystem";
import { QuestSystem } from "../src/systems/questSystem";
import { WorldMap } from "../src/world/worldMap";
import type { PlayerEntity } from "../src/world/entities";

function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PersistentLootDb {
  usernames: Map<string, string>;
  lootStates: Map<string, PlayerLootPityState>;
  idempotency: Map<string, { requestHash: string; result: LootRollResult }>;
  logs: Array<{
    rollId: string;
    userId: string;
    mapId: MapId;
    sourceKind: LootSourceKind;
    sourceId: string;
    luck: number;
  }>;
}

function createPersistentLootRepo(db: PersistentLootDb): PlayerDataRepository {
  const saves = new Map<string, PlayerSaveRecord>();
  return {
    async getUsername(userId) {
      return db.usernames.get(userId) ?? null;
    },
    async getSave(userId, slot) {
      return saves.get(`${userId}:${slot}`) ?? null;
    },
    async putSave(userId, slot, save, expectedVersion) {
      const key = `${userId}:${slot}`;
      const existing = saves.get(key);
      if ((existing?.version ?? 0) !== expectedVersion) {
        throw new PlayerDataError("Conflict", 409);
      }
      const rec: PlayerSaveRecord = {
        save: save as SaveDataV2,
        version: (existing?.version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };
      saves.set(key, rec);
      return rec;
    },
    async cleanupExpiredIdempotencyKeys() {
      return 0;
    },
    async getLootPityState(userId, characterSlot = 1) {
      const existing = db.lootStates.get(`${userId}:${characterSlot}`);
      if (!existing) {
        return {
          pityCounters: {},
          totalRolls: 0,
          updatedAt: new Date(0).toISOString(),
        };
      }
      return {
        pityCounters: { ...existing.pityCounters },
        totalRolls: existing.totalRolls,
        updatedAt: existing.updatedAt,
      };
    },
    async getLootRollByIdempotency(userId, idempotencyKey, requestHash) {
      const cached = db.idempotency.get(`${userId}:${idempotencyKey}`);
      if (!cached) return null;
      if (cached.requestHash !== requestHash) {
        throw new PlayerDataError("Idempotency-Key đã được dùng cho yêu cầu loot khác.", 409);
      }
      return {
        ...cached.result,
        drops: cached.result.drops.map((d) => ({ ...d })),
        pityCounters: { ...cached.result.pityCounters },
      };
    },
    async commitLootRoll(input: CommitLootRollInput) {
      const idemKey = `${input.userId}:${input.idempotencyKey}`;
      const existingIdem = db.idempotency.get(idemKey);
      if (existingIdem) {
        if (existingIdem.requestHash !== input.requestHash) {
          throw new PlayerDataError("Idempotency-Key đã được dùng cho yêu cầu loot khác.", 409);
        }
        return {
          ...existingIdem.result,
          drops: existingIdem.result.drops.map((d) => ({ ...d })),
          pityCounters: { ...existingIdem.result.pityCounters },
        };
      }
      const stateKey = `${input.userId}:${input.characterSlot}`;
      const prev = db.lootStates.get(stateKey);
      const nextState: PlayerLootPityState = {
        pityCounters: { ...input.nextPityCounters },
        totalRolls: (prev?.totalRolls ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };
      db.lootStates.set(stateKey, nextState);
      const rollId = randomUUID();
      db.logs.push({
        rollId,
        userId: input.userId,
        mapId: input.mapId,
        sourceKind: input.sourceKind,
        sourceId: input.sourceId,
        luck: input.luck,
      });
      const result: LootRollResult = {
        rollId,
        mapId: input.mapId,
        sourceKind: input.sourceKind,
        sourceId: input.sourceId,
        drops: input.drops.map((d) => ({ ...d })),
        goldBonus: input.goldBonus,
        pityCounters: { ...nextState.pityCounters },
        totalRolls: nextState.totalRolls,
        updatedAt: nextState.updatedAt,
        serverAuthoritative: true,
      };
      db.idempotency.set(idemKey, { requestHash: input.requestHash, result });
      return {
        ...result,
        drops: result.drops.map((d) => ({ ...d })),
        pityCounters: { ...result.pityCounters },
      };
    },
  };
}

function makeNoopVfx(): VfxManager {
  return {
    spawnPooled: () => {},
    spawnLive: () => {},
    spawnDamageText: () => {},
    spawnPixelDot: () => {},
    warmup: () => {},
    clearAll: () => {},
  } as unknown as VfxManager;
}

function makeMinimalPlayer(level = 15): PlayerEntity {
  return {
    name: "LootTester",
    classId: "prism_knight",
    x: 800,
    y: 800,
    vx: 0,
    vy: 0,
    facing: 1,
    facingDir: "down",
    aimAngle: 0,
    radius: 5.5,
    level,
    xp: 0,
    xpNext: 500,
    statPoints: 0,
    allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
    hp: 300,
    maxHp: 300,
    atk: 60,
    def: 20,
    spd: 80,
    crit: 15,
    critMult: 1.75,
    elementBonus: 20,
    stamina: 100,
    maxStamina: 100,
    staminaRegenDelay: 0,
    exhausted: false,
    sprinting: false,
    overdrive: 0,
    atkCd: 0,
    skillCd: 0,
    dashCd: 0,
    comboStep: 0,
    comboTimer: 0,
    chargeTime: 0,
    charging: false,
    invuln: 0,
    hitFlash: 0,
    dashing: 0,
    dashVx: 0,
    dashVy: 0,
    shieldTime: 0,
    stormTime: 0,
    stormTick: 0,
    cloneTime: 0,
    droneTime: 0,
    droneTick: 0,
    elementIdx: 0,
    walkTime: 0,
    attackAnimTime: 0,
    attackAnimDuration: 0.2,
    attackAnimKind: "slash_1",
    attackAnimAngle: 0,
    staminaCostPct: 0,
    poiseBreakPct: 0,
    skillCdPct: 0,
    hasOrbitGrimoire: false,
    hasReactionAmp: false,
    hasVoidSiphon: false,
    hasWindDancer: false,
    hasChromaBlessing: false,
    hasQuakeImpact: false,
    hasRestoredPrismSurge: false,
    hasEnergySiphon: false,
    hasSetResonance: false,
    grimoireTimer: 0,
    perfectDashWindow: 0,
    chromaCounterTimer: 0,
    dashComboPreserveTimer: 0,
    quickChargeTimer: 0,
    tectonicChargeBonus: false,
    chromaGustTime: 0,
    chromaBloomBonusTime: 0,
    totemSurgeElement: null,
    totemSurgeTimer: 0,
    bleachDebuffTime: 0,
    speedBuffTime: 0,
    speedBuffPct: 0,
    atkBuffTime: 0,
    atkBuffPct: 0,
    atkBuffCrit: 0,
    defBuffTime: 0,
    defBuffPct: 0,
    aegisTime: 0,
    coatingTime: 0,
    coatingElement: null,
    respawnWaypointId: "wp_town",
  };
}

export async function runPhase4LootServerTests(results: string[]): Promise<void> {
  // 1. Complete 9 Maps × 4 Sources Matrix & Zero Gaps Verification
  const gaps = findLootMatrixGaps();
  assert.deepEqual(gaps, [], `MAP_SOURCE_LOOT_MATRIX must have zero gaps (found: ${JSON.stringify(gaps)})`);

  const allMaps = Object.keys(MAP_CATALOG) as MapId[];
  assert.equal(allMaps.length, 10, "All 10 maps present in MAP_CATALOG");
  assert.equal(MAP_SOURCE_LOOT_MATRIX.town.safeZone, true, "Town explicitly marked safeZone=true");
  for (const kind of ["enemy", "boss", "chest", "mine"] as const) {
    assert.equal(MAP_SOURCE_LOOT_MATRIX.town.sources[kind].safeZone, true);
    assert.equal(Object.keys(MAP_SOURCE_LOOT_MATRIX.town.sources[kind].tables).length, 0);
  }
  const townRoll = rollMapSourceLoot({
    mapId: "town",
    sourceKind: "enemy",
    sourceId: "null_slime",
    playerLevel: 20,
  });
  assert.equal(townRoll.blockedReason, "safe_zone", "Town blocks loot rolls as safe zone");
  assert.equal(townRoll.drops.length, 0);
  assert.equal(townRoll.goldBonus, 0);

  // Verify every expansion mine & chest + legacy compatibility
  const requiredExpansionMines = [
    ["marsh", "marsh_sap_pool"],
    ["marsh", "marsh_peat_vein"],
    ["beach", "beach_coral_node"],
    ["beach", "beach_salt_crystal"],
    ["ice_cave", "ice_blue_crystal"],
    ["ice_cave", "ice_frost_vein"],
    ["volcano", "volcano_magma_vein"],
    ["volcano", "volcano_obsidian"],
  ] as const;
  for (const [mapId, mineId] of requiredExpansionMines) {
    const tbl = getMapSourceLootTable(mapId, "mine", mineId);
    assert.ok(tbl, `Expansion mine ${mapId}/${mineId} has distinct loot table`);
    const out = rollMapSourceLoot({ mapId, sourceKind: "mine", sourceId: mineId, playerLevel: 20 }, makeSeededRng(7));
    assert.equal(out.blockedReason, null);
    assert.ok(out.drops.length >= 1, `Expansion mine ${mineId} yields drops`);
    for (const d of out.drops) {
      assert.ok(ITEMS[d.itemId], `Drop itemId '${d.itemId}' exists in ITEMS`);
    }
  }

  const requiredExpansionChests = [
    ["marsh", "marsh_sunken_cache"],
    ["beach", "beach_tide_cache"],
    ["ice_cave", "ice_cave_frozen_coffer"],
    ["volcano", "volcano_ash_cache"],
  ] as const;
  for (const [mapId, chestId] of requiredExpansionChests) {
    const tbl = getMapSourceLootTable(mapId, "chest", chestId);
    assert.ok(tbl, `Expansion chest ${mapId}/${chestId} has loot table`);
    const out = rollMapSourceLoot({ mapId, sourceKind: "chest", sourceId: chestId, playerLevel: 20 }, makeSeededRng(99));
    assert.ok(out.drops.length >= 2, `Expansion chest ${chestId} awards shards + gear/materials`);
  }

  // Legacy compat assertions
  assert.equal(Object.keys(MAP_ENEMY_DROP_TABLES).length, 10, "MAP_ENEMY_DROP_TABLES supports all 10 maps");
  assert.ok(MAP_ENEMY_DROP_TABLES.beach.ash_hopper);
  assert.ok(ENEMY_DROP_TABLES.null_slime);
  assert.deepEqual(rollEnemyDropTable("boss_xing_warden", "ruins"), []);

  // 2. Map-Exclusive Drop Isolation across all 8 combat maps
  const rngIso = makeSeededRng(20261204);
  for (const mapId of allMaps) {
    const entry = MAP_SOURCE_LOOT_MATRIX[mapId];
    if (entry.safeZone) continue;
    for (const kind of ["enemy", "boss", "chest", "mine"] as const) {
      for (const sourceId of Object.keys(entry.sources[kind].tables)) {
        for (let i = 0; i < 40; i++) {
          const out = rollMapSourceLoot(
            {
              mapId,
              sourceKind: kind,
              sourceId,
              playerLevel: 20,
              luck: 1.0,
              restoredBiome: true,
              alreadyCleared: i > 0,
            },
            rngIso
          );
          for (const drop of out.drops) {
            for (const [otherMap, exclusiveList] of Object.entries(MAP_EXCLUSIVE_ITEM_IDS) as [
              MapId,
              readonly string[],
            ][]) {
              if (otherMap !== mapId) {
                assert.equal(
                  exclusiveList.includes(drop.itemId),
                  false,
                  `Map-exclusive item '${drop.itemId}' from '${otherMap}' must NOT roll on '${mapId}' (${kind}:${sourceId})`
                );
              }
            }
          }
        }
      }
    }
  }
  // Explicitly confirm shared boss species drops map-exclusive items ONLY in their home map
  const meadowBossRoll = rollMapSourceLoot(
    { mapId: "meadow", sourceKind: "boss", sourceId: "boss_xing_warden", playerLevel: 20 },
    () => 0.5
  );
  assert.ok(meadowBossRoll.drops.some((d) => d.itemId === "mat_warden_crest"));
  assert.equal(meadowBossRoll.drops.some((d) => d.itemId === "mat_coral_pearl"), false);

  const beachBossRoll = rollMapSourceLoot(
    { mapId: "beach", sourceKind: "boss", sourceId: "boss_beach_warden", playerLevel: 20 },
    () => 0.5
  );
  assert.ok(beachBossRoll.drops.some((d) => d.itemId === "mat_coral_pearl"));
  assert.equal(beachBossRoll.drops.some((d) => d.itemId === "mat_warden_crest"), false);

  // 3. Conditions: minLevel, firstClearOnly, requiresRestoredBiome, preferredClassBonus
  const underleveledRoll = rollMapSourceLoot(
    { mapId: "ruins", sourceKind: "enemy", sourceId: "prism_golem", playerLevel: 10 },
    makeSeededRng(1)
  );
  assert.equal(underleveledRoll.blockedReason, "player_level_too_low");
  assert.equal(underleveledRoll.drops.length, 0);

  const firstBossRoll = rollMapSourceLoot(
    { mapId: "meadow", sourceKind: "boss", sourceId: "boss_xing_warden", playerLevel: 10, alreadyCleared: false },
    () => 0.999
  );
  assert.ok(
    firstBossRoll.drops.some((d) => d.itemId === "hid_boss_warden_mantle"),
    "firstClearOnly guarantees hidden boss mantle on first clear"
  );
  const repeatBossHighRng = rollMapSourceLoot(
    { mapId: "meadow", sourceKind: "boss", sourceId: "boss_xing_warden", playerLevel: 10, alreadyCleared: true },
    () => 0.999
  );
  assert.equal(
    repeatBossHighRng.drops.some((d) => d.itemId === "hid_boss_warden_mantle"),
    false,
    "Repeat clear does not re-trigger firstClearOnly guarantee"
  );

  const unRestoredChest = rollMapSourceLoot(
    { mapId: "meadow", sourceKind: "chest", sourceId: "camp_meadow_boss", playerLevel: 10, restoredBiome: false },
    () => 0.1
  );
  assert.equal(unRestoredChest.drops.some((d) => d.itemId === "mat_pigment_wind"), false);
  const restoredChest = rollMapSourceLoot(
    { mapId: "meadow", sourceKind: "chest", sourceId: "camp_meadow_boss", playerLevel: 10, restoredBiome: true },
    () => 0.1
  );
  assert.ok(
    restoredChest.drops.some((d) => d.itemId === "mat_pigment_wind"),
    "requiresRestoredBiome unlocks restored bonus drop"
  );

  // 4. Luck & qualityWeights scaling
  assert.equal(scaleDropChanceWithLuck(1, 1), 1);
  assert.ok(scaleDropChanceWithLuck(0.2, 0) < scaleDropChanceWithLuck(0.2, 0.5));
  assert.ok(scaleDropChanceWithLuck(0.2, 0.5) < scaleDropChanceWithLuck(0.2, 1));
  assert.ok(scaleDropChanceWithLuck(0.9, 1) < 1, "Non-guaranteed luck boost stays strictly < 1");

  const w0 = computeEffectiveQualityWeights(MAP_SOURCE_LOOT_MATRIX.meadow.sources.chest.tables.camp_meadow_boss.qualityWeights, 0);
  const w1 = computeEffectiveQualityWeights(MAP_SOURCE_LOOT_MATRIX.meadow.sources.chest.tables.camp_meadow_boss.qualityWeights, 1);
  const highShare = (w: Partial<Record<Rarity, number>>) => {
    const total = Object.values(w).reduce((s, v) => s + (v ?? 0), 0);
    return ((w.rare ?? 0) + (w.epic ?? 0) + (w.legendary ?? 0)) / total;
  };
  assert.ok(highShare(w1) > highShare(w0), "Luck=1 shifts rare/epic/legendary qualityWeights upward");

  let highTierAt0 = 0;
  let highTierAt1 = 0;
  const luckRng0 = makeSeededRng(4242);
  const luckRng1 = makeSeededRng(4242);
  for (let i = 0; i < 3000; i++) {
    const r0 = rollMapSourceLoot(
      { mapId: "meadow", sourceKind: "chest", sourceId: "camp_meadow_boss", playerLevel: 10, luck: 0 },
      luckRng0
    );
    const r1 = rollMapSourceLoot(
      { mapId: "meadow", sourceKind: "chest", sourceId: "camp_meadow_boss", playerLevel: 10, luck: 1 },
      luckRng1
    );
    if (r0.drops.some((d) => d.rarity === "epic" || d.rarity === "legendary")) highTierAt0++;
    if (r1.drops.some((d) => d.rarity === "epic" || d.rarity === "legendary")) highTierAt1++;
  }
  assert.ok(
    highTierAt1 > highTierAt0,
    `Luck=1.0 increases epic/legendary outcomes (${highTierAt1} > ${highTierAt0})`
  );

  // 5. Pity Soft Ramp + Hard Pity Guarantee & Counter Reset
  const meadowEnemyTbl = getMapSourceLootTable("meadow", "enemy", "null_slime")!;
  const rareEntry = meadowEnemyTbl.rolls.find((r) => r.itemId === "mat_warden_crest")!;
  const baseChance = computeEffectiveEntryChance(rareEntry, { luck: 0, pityCounters: { pity_meadow_enemy: 0 } }, meadowEnemyTbl);
  const softChance = computeEffectiveEntryChance(rareEntry, { luck: 0, pityCounters: { pity_meadow_enemy: 10 } }, meadowEnemyTbl);
  assert.ok(softChance > baseChance, `Soft pity ramps target drop chance (${softChance} > ${baseChance})`);

  const marshMineTbl = getMapSourceLootTable("marsh", "mine", "marsh_sap_pool")!;
  const minePityRule = marshMineTbl.pity!;
  let counters: Record<string, number> = {};
  for (let rollIdx = 1; rollIdx <= minePityRule.hardPity - 1; rollIdx++) {
    const res = rollMapSourceLoot(
      {
        mapId: "marsh",
        sourceKind: "mine",
        sourceId: "marsh_sap_pool",
        playerLevel: 10,
        pityCounters: counters,
      },
      () => 0.999999
    );
    assert.equal(res.hardPityTriggered, false);
    assert.equal(res.pityCounters[minePityRule.poolId], rollIdx);
    counters = res.pityCounters;
  }
  const hardRoll = rollMapSourceLoot(
    {
      mapId: "marsh",
      sourceKind: "mine",
      sourceId: "marsh_sap_pool",
      playerLevel: 10,
      pityCounters: counters,
    },
    () => 0.999999
  );
  assert.equal(hardRoll.hardPityTriggered, true, "Hard pity triggers at counter + 1 >= hardPity");
  assert.equal(hardRoll.pityCounters[minePityRule.poolId], 0, "Hard pity resets pool counter to 0");
  assert.ok(
    hardRoll.drops.some((d) => d.pityTriggered && isPityTargetItem(d.itemId, minePityRule)),
    "Hard pity guarantees a target item drop"
  );

  // Also test natural pity reset BEFORE hardPity (e.g. lucky hit on roll #2 resets counter to 0)
  const naturalResetRoll = rollMapSourceLoot(
    {
      mapId: "marsh",
      sourceKind: "mine",
      sourceId: "marsh_sap_pool",
      playerLevel: 10,
      pityCounters: { [minePityRule.poolId]: 3 },
    },
    () => 0.01
  );
  assert.equal(naturalResetRoll.pityCounters[minePityRule.poolId], 0, "Natural target drop resets pity counter to 0");

  // 6. Server-Authoritative REST (/api/loot/pity, /api/loot/roll), Idempotency, Gateway Sync, Reconnect Persistence & Co-op Per-Player Instanced Rolls
  const persistentDb: PersistentLootDb = {
    usernames: new Map([
      ["user-alpha", "AlphaHero"],
      ["user-beta", "BetaHero"],
    ]),
    lootStates: new Map(),
    idempotency: new Map(),
    logs: [],
  };
  const tokenMap = new Map([
    ["pixtel-p4-loot-token-alpha", "user-alpha"],
    ["pixtel-p4-loot-token-beta", "user-beta"],
  ]);
  const accountVerifier = {
    async getUserId(token: string) {
      return tokenMap.get(token) ?? null;
    },
  };

  const srv1 = await startCoopServer(0, "127.0.0.1", {
    repository: createPersistentLootRepo(persistentDb),
    accountVerifier,
    allowedOrigins: ["https://game.example"],
  });

  try {
    const baseUrl = `http://127.0.0.1:${srv1.port}`;

    // Auth & input validation checks
    const unauthPity = await fetch(`${baseUrl}/api/loot/pity?slot=1`);
    assert.equal(unauthPity.status, 401, "Unauthenticated GET /api/loot/pity returns 401");

    const unauthRoll = await fetch(`${baseUrl}/api/loot/roll`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": randomUUID() },
      body: JSON.stringify({ mapId: "meadow", sourceKind: "enemy", sourceId: "null_slime", playerLevel: 5 }),
    });
    assert.equal(unauthRoll.status, 401, "Unauthenticated POST /api/loot/roll returns 401");

    const missingIdem = await fetch(`${baseUrl}/api/loot/roll`, {
      method: "POST",
      headers: {
        Authorization: "Bearer pixtel-p4-loot-token-alpha",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ mapId: "meadow", sourceKind: "enemy", sourceId: "null_slime", playerLevel: 5 }),
    });
    assert.equal(missingIdem.status, 400, "Missing Idempotency-Key returns 400");

    const townServerRoll = await fetch(`${baseUrl}/api/loot/roll`, {
      method: "POST",
      headers: {
        Authorization: "Bearer pixtel-p4-loot-token-alpha",
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
      },
      body: JSON.stringify({ mapId: "town", sourceKind: "enemy", sourceId: "null_slime", playerLevel: 10 }),
    });
    assert.equal(townServerRoll.status, 400, "Server rejects safe-zone town loot rolls");

    const lowLevelRoll = await fetch(`${baseUrl}/api/loot/roll`, {
      method: "POST",
      headers: {
        Authorization: "Bearer pixtel-p4-loot-token-alpha",
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
      },
      body: JSON.stringify({ mapId: "ruins", sourceKind: "enemy", sourceId: "prism_golem", playerLevel: 2 }),
    });
    assert.equal(lowLevelRoll.status, 403, "Server enforces map minLevel >= 15 for ruins");

    // Idempotency replay & key-reuse conflict
    const idemKey1 = randomUUID();
    const rollReqBody = {
      mapId: "volcano",
      sourceKind: "mine",
      sourceId: "volcano_obsidian",
      playerLevel: 15,
      luck: 9.5, // tests clamping to [0, 1]
    };
    const firstResp = await fetch(`${baseUrl}/api/loot/roll`, {
      method: "POST",
      headers: {
        Authorization: "Bearer pixtel-p4-loot-token-alpha",
        "Content-Type": "application/json",
        "Idempotency-Key": idemKey1,
      },
      body: JSON.stringify(rollReqBody),
    });
    assert.equal(firstResp.status, 200);
    const firstJson = (await firstResp.json()) as LootRollResult;
    assert.equal(firstJson.serverAuthoritative, true);
    assert.equal(firstJson.totalRolls, 1);
    assert.ok(firstJson.drops.some((d) => d.itemId === "mat_obsidian_shard"));

    const replayResp = await fetch(`${baseUrl}/api/loot/roll`, {
      method: "POST",
      headers: {
        Authorization: "Bearer pixtel-p4-loot-token-alpha",
        "Content-Type": "application/json",
        "Idempotency-Key": idemKey1,
      },
      body: JSON.stringify(rollReqBody),
    });
    assert.equal(replayResp.status, 200);
    const replayJson = (await replayResp.json()) as LootRollResult;
    assert.deepEqual(replayJson, firstJson, "Idempotency replay returns identical cached roll without mutating pity");

    const reuseConflict = await fetch(`${baseUrl}/api/loot/roll`, {
      method: "POST",
      headers: {
        Authorization: "Bearer pixtel-p4-loot-token-alpha",
        "Content-Type": "application/json",
        "Idempotency-Key": idemKey1,
      },
      body: JSON.stringify({ ...rollReqBody, sourceId: "volcano_magma_vein" }),
    });
    assert.equal(reuseConflict.status, 409, "Reusing Idempotency-Key with different payload returns 409");
    assert.equal(persistentDb.logs.length, 1, "Idempotency replay wrote only 1 audit log");

    // Seed Alpha pity on volcano chest to hardPity - 1 via real DB state, verify LootClient sync & server restart survival
    persistentDb.lootStates.set("user-alpha:1", {
      pityCounters: { pity_volcano_chest: 3 },
      totalRolls: 4,
      updatedAt: new Date().toISOString(),
    });

    const alphaLootClient = new LootClient(
      { accessToken: async () => "pixtel-p4-loot-token-alpha" },
      fetch,
      baseUrl
    );
    const synced1 = await alphaLootClient.syncPity(1);
    assert.equal(synced1?.pityCounters.pity_volcano_chest, 3);
    assert.equal(synced1?.totalRolls, 4);

    // Connect Alpha & Beta to Gateway + Co-op Room on marsh and verify independent per-player instanced drops & isolated pity
    const wsUrl = `ws://127.0.0.1:${srv1.port}`;
    const wsFactory = (u: string) => new WebSocket(u) as unknown as WebSocketLike;
    const alphaAwards: Array<Extract<WsServerToClientMsg, { op: "loot_awarded" }>> = [];
    const betaAwards: Array<Extract<WsServerToClientMsg, { op: "loot_awarded" }>> = [];

    const gwAlpha = new GameGatewayClient(
      {
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: () => {},
        onError: () => {},
        onLootAwarded: (award) => alphaAwards.push(award),
      },
      wsFactory
    );
    // Point Gateway clients to srv1 wsUrl using private field or raw WebSocket for test precision
    (gwAlpha as unknown as { wsUrl: string }).wsUrl = wsUrl;

    const gwBeta = new GameGatewayClient(
      {
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: () => {},
        onError: () => {},
        onLootAwarded: (award) => betaAwards.push(award),
      },
      wsFactory
    );
    (gwBeta as unknown as { wsUrl: string }).wsUrl = wsUrl;

    await gwAlpha.connect("aethel-1", "marsh", "pixtel-p4-loot-token-alpha");
    await gwBeta.connect("aethel-1", "marsh", "pixtel-p4-loot-token-beta");

    // Verify REST /api/loot/roll blocks mismatched Gateway map while on marsh
    const mismatchRoll = await fetch(`${baseUrl}/api/loot/roll`, {
      method: "POST",
      headers: {
        Authorization: "Bearer pixtel-p4-loot-token-alpha",
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
      },
      body: JSON.stringify({ mapId: "amber", sourceKind: "enemy", sourceId: "amber_beetle", playerLevel: 15 }),
    });
    assert.equal(mismatchRoll.status, 409, "Server rejects REST loot roll for map mismatching active Gateway map");

    // Verify GameGatewayClient.requestLootRoll -> loot_awarded callback works end-to-end
    const gwRollSent = gwAlpha.requestLootRoll({
      requestId: "gw-self-1",
      idempotencyKey: randomUUID(),
      mapId: "marsh",
      sourceKind: "mine",
      sourceId: "marsh_sap_pool",
      playerLevel: 10,
      luck: 0.35,
      scope: "self",
      x: 120,
      y: 220,
    });
    assert.equal(gwRollSent, true);
    const deadlineGw = Date.now() + 2000;
    while (alphaAwards.length === 0 && Date.now() < deadlineGw) {
      await new Promise((r) => setTimeout(r, 15));
    }
    assert.equal(alphaAwards.length, 1, "Gateway client receives server-authoritative loot_awarded event");
    assert.equal(alphaAwards[0]!.recipientUserId, "user-alpha");
    assert.equal(alphaAwards[0]!.serverAuthoritative, true);
    assert.ok(alphaAwards[0]!.drops.some((d) => d.itemId === "mat_ancient_sap"));
    assert.equal(betaAwards.length, 0, "Self-scoped Gateway loot does not leak to other peers");

    // Also test Co-op Room + Gateway WS per-player independent roll dispatch via raw authenticated WS peer
    const makePartyWsPeer = (token: string) =>
      new Promise<{ ws: WebSocket; awards: Array<Extract<WsServerToClientMsg, { op: "loot_awarded" }>>; roomReady?: string }>((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        const awards: Array<Extract<WsServerToClientMsg, { op: "loot_awarded" }>> = [];
        let readyGateway = false;
        ws.on("open", () => {
          ws.send(
            JSON.stringify({
              op: "gateway_join",
              protocolVersion: WS_PROTOCOL_VERSION,
              accessToken: token,
              serverId: "aethel-1",
              mapId: "marsh",
            })
          );
        });
        ws.on("message", (raw) => {
          const msg = JSON.parse(String(raw)) as WsServerToClientMsg;
          if (msg.op === "gateway_ready" && !readyGateway) {
            readyGateway = true;
            resolve({ ws, awards });
          } else if (msg.op === "loot_awarded") {
            awards.push(msg);
          }
        });
        ws.on("error", reject);
      });

    // Disconnect gwAlpha/gwBeta first so Alpha & Beta can join on single sockets combining Co-op Room + Gateway
    gwAlpha.disconnect();
    gwBeta.disconnect();

    const peerAlpha = await makePartyWsPeer("pixtel-p4-loot-token-alpha");
    const peerBeta = await makePartyWsPeer("pixtel-p4-loot-token-beta");
    try {
      const waitMsg = (ws: WebSocket, op: string) =>
        new Promise<WsServerToClientMsg>((resolve) => {
          const handler = (raw: WebSocket.RawData) => {
            const m = JSON.parse(String(raw)) as WsServerToClientMsg;
            if (m.op === op) {
              ws.off("message", handler);
              resolve(m);
            }
          };
          ws.on("message", handler);
        });

      const hostRoomPromise = waitMsg(peerAlpha.ws, "room_ready");
      peerAlpha.ws.send(JSON.stringify({ op: "create_room", name: "AlphaHero" }));
      const hostRoomMsg = (await hostRoomPromise) as Extract<WsServerToClientMsg, { op: "room_ready" }>;

      const joinRoomPromise = waitMsg(peerBeta.ws, "room_ready");
      peerBeta.ws.send(JSON.stringify({ op: "join_room", roomCode: hostRoomMsg.roomCode, name: "BetaHero" }));
      await joinRoomPromise;

      const alphaAwardPromise = waitMsg(peerAlpha.ws, "loot_awarded");
      const betaAwardPromise = waitMsg(peerBeta.ws, "loot_awarded");
      peerAlpha.ws.send(
        JSON.stringify({
          op: "loot_roll_request",
          requestId: "party-boss-1",
          idempotencyKey: randomUUID(),
          mapId: "marsh",
          sourceKind: "boss",
          sourceId: "boss_marsh_blight",
          playerLevel: 12,
          luck: 0.4,
          scope: "instance_party",
          x: 420,
          y: 360,
        })
      );
      const [alphaPartyAward, betaPartyAward] = (await Promise.all([
        alphaAwardPromise,
        betaAwardPromise,
      ])) as [
        Extract<WsServerToClientMsg, { op: "loot_awarded" }>,
        Extract<WsServerToClientMsg, { op: "loot_awarded" }>,
      ];

      assert.equal(alphaPartyAward.recipientUserId, "user-alpha");
      assert.equal(betaPartyAward.recipientUserId, "user-beta");
      assert.notEqual(alphaPartyAward.rollId, betaPartyAward.rollId, "Each party member gets an independent server rollId");
      assert.equal(
        alphaPartyAward.pityCounters.pity_volcano_chest,
        3,
        "Alpha's unrelated volcano chest pity remains intact"
      );
      assert.equal(
        betaPartyAward.pityCounters.pity_volcano_chest,
        undefined,
        "Beta's pity state is completely isolated from Alpha"
      );
    } finally {
      peerAlpha.ws.close();
      peerBeta.ws.close();
    }
  } finally {
    await srv1.close();
  }

  // Server restart + client reconnect persistence test against SAME persistentDb!
  const srv2 = await startCoopServer(0, "127.0.0.1", {
    repository: createPersistentLootRepo(persistentDb),
    accountVerifier,
    allowedOrigins: ["https://game.example"],
  });
  try {
    const baseUrl2 = `http://127.0.0.1:${srv2.port}`;
    const reconnectedClient = new LootClient(
      { accessToken: async () => "pixtel-p4-loot-token-alpha" },
      fetch,
      baseUrl2
    );
    const reloadedPity = await reconnectedClient.syncPity(1);
    assert.ok(reloadedPity, "Server pity state reloads after disconnect & server restart");
    assert.equal(reloadedPity.pityCounters.pity_volcano_chest, 3, "pity_volcano_chest=3 persisted across server reload");

    // Next roll on volcano_ash_cache hits hardPity=4 -> guaranteed pity target & counter reset to 0!
    const hardCapRes = await reconnectedClient.rollLoot({
      mapId: "volcano",
      sourceKind: "chest",
      sourceId: "volcano_ash_cache",
      playerLevel: 16,
      luck: 0,
    });
    assert.equal(hardCapRes.serverAuthoritative, true);
    assert.equal(
      hardCapRes.pityCounters.pity_volcano_chest,
      0,
      "Hard pity triggers on roll #4 after reconnect and resets server pity_volcano_chest to 0"
    );
    const chestPityRule = getMapSourceLootTable("volcano", "chest", "volcano_ash_cache")!.pity!;
    assert.ok(
      hardCapRes.drops.some((d) => isPityTargetItem(d.itemId, chestPityRule)),
      "Server hard pity delivered a valid target drop"
    );
    const syncedAfter = await reconnectedClient.syncPity(1);
    assert.equal(syncedAfter?.pityCounters.pity_volcano_chest, 0, "Reset pity persisted in DB");
  } finally {
    await srv2.close();
  }

  // 7. Offline / Guest Spawner + Combat Integration Check (Expansion Chest & Mine)
  const spawner = new WorldSpawner();
  spawner.reset([], [], "marsh");
  const marshChest = spawner.chests.find((c) => c.campId === "marsh_sunken_cache");
  assert.ok(marshChest, "WorldSpawner spawns marsh_sunken_cache chest on marsh");
  const chestOutcome = spawner.openChest(marshChest, makeNoopVfx(), "chroma_mage", {
    mapId: "marsh",
    playerLevel: 8,
    luck: 0.5,
  });
  assert.ok(chestOutcome, "Offline/Guest chest uses MAP_SOURCE_LOOT_MATRIX cleanly");
  assert.ok(spawner.groundLoot.some((l) => l.kind === "item"));

  const marshSap = spawner.resources.find((r) => r.def.id === "marsh_sap_pool");
  assert.ok(marshSap, "WorldSpawner spawns marsh_sap_pool mine on marsh");
  const combat = new CombatSystem();
  const inv = new InventorySystem();
  const quests = new QuestSystem();
  const colorSys = new ColorRestorationSystem();
  const world = new WorldMap("marsh");
  const offlineLootBefore = spawner.groundLoot.length;
  const ctx: CombatContext = {
    player: makeMinimalPlayer(10),
    world,
    spawner,
    vfx: makeNoopVfx(),
    colorSys,
    inv,
    quests,
    projectiles: [],
    turrets: [],
    hazards: [],
    mapId: "marsh",
    addShake: () => {},
    addHitstop: () => {},
    notify: () => {},
    onGainXp: () => {},
    onBossDefeated: () => {},
    onPlayerDefeated: () => {},
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
  };
  combat.damageResource(ctx, marshSap, 999);
  assert.equal(marshSap.alive, false);
  assert.ok(
    spawner.groundLoot.slice(offlineLootBefore).some((l) => l.item?.defId === "mat_ancient_sap"),
    "Offline mining of marsh_sap_pool yields mat_ancient_sap via MAP_SOURCE_LOOT_MATRIX"
  );

  // Also test CoopClient unused import clean usage: verify CoopClient room code helpers don't regress
  const dummyCoop = new CoopClient(
    { onStatusChange: () => {}, onPacket: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {} },
    () => ({ readyState: 3, send: () => {}, close: () => {}, onopen: null, onmessage: null, onerror: null, onclose: null })
  );
  assert.equal(dummyCoop.isConnected, false);
  assert.equal(EXPANSION_MAPS.ice_cave.mineIds.length, 2);

  results.push(
    "PASS · Phase 4.1 Map×Source Loot Matrix (9×4 0-Gaps, Exclusives, Conditions, Luck, Pity, Server Authority & Co-op Instanced Loot)"
  );
}
