import assert from "node:assert/strict";
import { ENEMIES } from "../src/data/enemies";
import { ITEMS } from "../src/data/items";
import { MAP_CATALOG } from "../src/data/maps";
import {
  DUNGEON_QUEST_CATEGORIES,
  DUNGEON_QUEST_CATEGORY_LABELS,
  getDungeonQuestCategory,
  type ItemDef,
} from "../src/data/types";
import { isItemTradable } from "../src/systems/tradeRules";
import {
  DESERT_TEMPLE_ENEMY_ROOM_COUNTS,
  DIFFICULTY_DEFS,
  DIFFICULTY_ORDER,
  DUNGEON_DEFS,
  DUNGEON_ORDER,
  DungeonRunController,
  HARDCORE_DROP_RATE_BONUS,
  HARDCORE_EXP_BONUS,
  HARDCORE_TEAM_LIVES,
  TRADING_LOBBY_TIERS,
  autoConfigureCarryLobby,
  canEnterTradingLobby,
  canEquipDungeonItem,
  canPartyEnterDungeon,
  canPlayerEnterDungeon,
  canTradeDungeonItem,
  classifyDungeonQuestEntry,
  computeDungeonCarryDamageMultiplier,
  computeDungeonClearRewards,
  computeFriendExpBonus,
  countFriendsInRoom,
  createDungeonPartyLobby,
  generateDungeonRunRooms,
  getDungeonLootRequiredLevel,
  getDungeonMinLevel,
  getEffectiveDifficultyModifiers,
  getHighestUnlockedRunForLevel,
  getUnlockedTradingLobbies,
  joinDungeonPartyLobby,
  leaveDungeonPartyLobby,
  reservePrivateDungeonInstance,
  rollDungeonLootDrop,
  shouldSuggestHardcoreCarry,
  startDungeonRunFromLobby,
  updateDungeonLobbySettings,
  type DifficultyId,
} from "../src/systems/dungeonRooms";

function makeDeterministicPrng(seed = 20261206): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function runDungeonRoomsAndSlotsTests(results?: string[]): void {
  // =========================================================================
  // 1. Dungeon Catalog Integrity & Difficulty Scaling
  // =========================================================================
  for (const dungeonId of DUNGEON_ORDER) {
    const def = DUNGEON_DEFS[dungeonId];
    assert.ok(MAP_CATALOG[def.mapId], `Dungeon ${dungeonId} maps to valid PIXTEL map ${def.mapId}`);
    assert.ok(ENEMIES[def.bossId], `Dungeon ${dungeonId} boss ${def.bossId} exists in ENEMIES`);
    for (const enemyId of [...def.enemyPool, ...def.eliteEnemyPool]) {
      assert.ok(ENEMIES[enemyId], `Dungeon ${dungeonId} enemy ${enemyId} exists in ENEMIES`);
    }
  }

  for (let i = 1; i < DIFFICULTY_ORDER.length; i++) {
    const prev = DIFFICULTY_DEFS[DIFFICULTY_ORDER[i - 1]!];
    const curr = DIFFICULTY_DEFS[DIFFICULTY_ORDER[i]!];
    assert.ok(curr.hpMult > prev.hpMult, `${curr.id} hpMult > ${prev.id}`);
    assert.ok(curr.atkMult > prev.atkMult, `${curr.id} atkMult > ${prev.id}`);
    assert.ok(curr.expMult > prev.expMult, `${curr.id} expMult > ${prev.id}`);
    assert.ok(curr.goldMult > prev.goldMult, `${curr.id} goldMult > ${prev.id}`);
    assert.ok(curr.dropRateMult > prev.dropRateMult, `${curr.id} dropRateMult > ${prev.id}`);
  }

  // =========================================================================
  // 2. Desert Temple (Legacy): Procedural Enemy Room Counts & Seed Variety
  // =========================================================================
  const expectedDesertCounts: Record<DifficultyId, number> = {
    easy: 3,
    medium: 4,
    hard: 5,
    insane: 6,
    nightmare: 7,
  };
  for (const diff of DIFFICULTY_ORDER) {
    assert.equal(DESERT_TEMPLE_ENEMY_ROOM_COUNTS[diff], expectedDesertCounts[diff]);
    const rooms = generateDungeonRunRooms("desert_temple_legacy", diff, 42);
    const enemyRooms = rooms.filter((r) => r.kind === "enemy");
    assert.equal(rooms[0]?.kind, "spawn", `Desert Temple (${diff}) starts with fixed spawn room`);
    assert.equal(
      enemyRooms.length,
      expectedDesertCounts[diff],
      `Desert Temple (${diff}) has ${expectedDesertCounts[diff]} enemy rooms`
    );
    assert.equal(
      rooms[rooms.length - 1]?.kind,
      "boss",
      `Desert Temple (${diff}) ends with fixed boss room`
    );
    assert.equal(rooms.length, expectedDesertCounts[diff] + 2);
  }

  // Reproducibility for same seed & variety across distinct seeds
  const dtSeed101A = generateDungeonRunRooms("desert_temple_legacy", "hard", 101);
  const dtSeed101B = generateDungeonRunRooms("desert_temple_legacy", "hard", 101);
  assert.deepEqual(
    dtSeed101A.map((r) => r.layoutSignature),
    dtSeed101B.map((r) => r.layoutSignature),
    "Same seed reproduces exact Desert Temple room layouts"
  );

  const uniqueLayouts = new Set<string>();
  for (const seed of [101, 202, 303, 404, 505, 606]) {
    const rooms = generateDungeonRunRooms("desert_temple_legacy", "hard", seed);
    assert.equal(rooms[0]?.templateId, "desert_temple_spawn");
    assert.equal(rooms[rooms.length - 1]?.templateId, "desert_temple_boss");
    const sig = rooms
      .filter((r) => r.kind === "enemy")
      .map((r) => r.layoutSignature)
      .join(";");
    uniqueLayouts.add(sig);
  }
  assert.ok(uniqueLayouts.size >= 5, `Procedural Desert Temple produces varied layouts across seeds (got ${uniqueLayouts.size})`);

  // =========================================================================
  // 3. Set Dungeons Follow Fixed Layouts
  // =========================================================================
  const setDungeons = DUNGEON_ORDER.filter((id) => !DUNGEON_DEFS[id].proceduralRooms);
  assert.ok(setDungeons.length >= 4, "At least 4 set-layout dungeons exist");
  for (const dungeonId of setDungeons) {
    const def = DUNGEON_DEFS[dungeonId];
    assert.equal(def.proceduralRooms, false);
    assert.ok((def.fixedRoomCount ?? 0) >= 5);

    const easySeed1 = generateDungeonRunRooms(dungeonId, "easy", 1);
    const easySeed999 = generateDungeonRunRooms(dungeonId, "easy", 99999);
    assert.equal(easySeed1.length, def.fixedRoomCount);
    assert.deepEqual(
      easySeed1.map((r) => r.layoutSignature),
      easySeed999.map((r) => r.layoutSignature),
      `Set dungeon ${dungeonId} maintains identical layout across seeds`
    );

    const nightmareRooms = generateDungeonRunRooms(dungeonId, "nightmare", 1);
    assert.equal(nightmareRooms.length, def.fixedRoomCount, `Set dungeon ${dungeonId} keeps fixed room count on nightmare`);
    const easyBoss = easySeed1[easySeed1.length - 1]!.enemySpawns[0]!;
    const nmBoss = nightmareRooms[nightmareRooms.length - 1]!.enemySpawns[0]!;
    assert.ok(nmBoss.maxHp > easyBoss.maxHp && nmBoss.atk > easyBoss.atk, "Nightmare scales boss HP/ATK above Easy");
  }

  // =========================================================================
  // 4. Strict minLevel Progression & Anti-Level-Skipping Carry Helpers
  // =========================================================================
  for (const dungeonId of DUNGEON_ORDER) {
    for (let i = 1; i < DIFFICULTY_ORDER.length; i++) {
      const prevLv = getDungeonMinLevel(dungeonId, DIFFICULTY_ORDER[i - 1]!);
      const currLv = getDungeonMinLevel(dungeonId, DIFFICULTY_ORDER[i]!);
      assert.ok(currLv > prevLv, `${dungeonId}: ${DIFFICULTY_ORDER[i]} (${currLv}) > ${DIFFICULTY_ORDER[i - 1]} (${prevLv})`);
    }
  }

  // Lv 1 can ONLY enter pixel_outskirts_crypt Easy
  assert.equal(canPlayerEnterDungeon(1, "pixel_outskirts_crypt", "easy").allowed, true);
  assert.equal(canPlayerEnterDungeon(1, "pixel_outskirts_crypt", "medium").allowed, false);
  assert.equal(canPlayerEnterDungeon(1, "desert_temple_legacy", "easy").allowed, false);
  assert.equal(canPlayerEnterDungeon(1, "prism_ruins_vault", "easy").allowed, false);
  assert.equal(canPlayerEnterDungeon(1, "amber_spire_gauntlet", "easy").allowed, false);
  assert.equal(canPlayerEnterDungeon(1, "void_sanctum_core", "easy").allowed, false);
  assert.equal(canPlayerEnterDungeon(1, "void_sanctum_core", "nightmare").allowed, false);
  assert.ok(getDungeonMinLevel("void_sanctum_core", "nightmare") >= 35);

  // Party check blocks mixed carry party from skipping dungeon levels
  const mixedParty = [
    { id: "p_carry", name: "CarryKing", level: 40 },
    { id: "p_newbie", name: "TanThu", level: 1 },
  ];
  const blockedPartyRes = canPartyEnterDungeon(mixedParty, "desert_temple_legacy", "easy");
  assert.equal(blockedPartyRes.allowed, false);
  assert.equal(blockedPartyRes.requiredLevel, getDungeonMinLevel("desert_temple_legacy", "easy"));
  assert.deepEqual(
    blockedPartyRes.blockingMembers.map((m) => m.id),
    ["p_newbie"]
  );

  const allowedPartyRes = canPartyEnterDungeon(mixedParty, "pixel_outskirts_crypt", "easy");
  assert.equal(allowedPartyRes.allowed, true);
  assert.equal(allowedPartyRes.blockingMembers.length, 0);

  // Highest unlocked run lookup
  assert.deepEqual(getHighestUnlockedRunForLevel(1), {
    dungeonId: "pixel_outskirts_crypt",
    difficulty: "easy",
    requiredLevel: 1,
  });
  assert.deepEqual(getHighestUnlockedRunForLevel(4), {
    dungeonId: "desert_temple_legacy",
    difficulty: "easy",
    requiredLevel: 4,
  });
  assert.deepEqual(getHighestUnlockedRunForLevel(10), {
    dungeonId: "desert_temple_legacy",
    difficulty: "hard",
    requiredLevel: 10,
  });
  assert.deepEqual(getHighestUnlockedRunForLevel(18), {
    dungeonId: "void_sanctum_core",
    difficulty: "easy",
    requiredLevel: 18,
  });
  assert.deepEqual(getHighestUnlockedRunForLevel(40), {
    dungeonId: "void_sanctum_core",
    difficulty: "nightmare",
    requiredLevel: 38,
  });

  // Hardcore carry suggestion heuristic
  assert.equal(shouldSuggestHardcoreCarry([{ level: 25 }, { level: 1 }], 1), true);
  assert.equal(shouldSuggestHardcoreCarry([{ level: 1 }, { level: 1 }], 1), false);
  assert.equal(shouldSuggestHardcoreCarry([{ level: 20 }, { level: 21 }], 18), false);
  assert.equal(shouldSuggestHardcoreCarry([{ level: 30 }], 1), false);
  assert.equal(shouldSuggestHardcoreCarry([{ level: 30 }, { level: 1 }], 10), false);

  // =========================================================================
  // 5. Hardcore Modifier: 1 Shared Team Life & +35% EXP / Drop Rate
  // =========================================================================
  const hcMods = getEffectiveDifficultyModifiers("hard", true);
  assert.equal(hcMods.teamLives, HARDCORE_TEAM_LIVES);
  assert.equal(hcMods.teamLives, 1);
  assert.equal(hcMods.hardcoreExpBonus, HARDCORE_EXP_BONUS);
  assert.equal(hcMods.hardcoreDropRateBonus, HARDCORE_DROP_RATE_BONUS);
  assert.ok(Math.abs(hcMods.expMult - DIFFICULTY_DEFS.hard.expMult * 1.35) < 1e-4);
  assert.ok(Math.abs(hcMods.dropRateMult - DIFFICULTY_DEFS.hard.dropRateMult * 1.35) < 1e-4);
  assert.ok(hcMods.warning && hcMods.warning.includes("1"));

  const hcRun = new DungeonRunController({
    dungeonId: "pixel_outskirts_crypt",
    difficulty: "easy",
    hardcore: true,
    partyMembers: [
      { id: "carry", level: 25 },
      { id: "newbie", level: 1 },
    ],
  });
  assert.equal(hcRun.teamLivesRemaining, 1);
  assert.equal(hcRun.status, "active");

  const deathRes = hcRun.recordMemberDeath("newbie");
  assert.equal(deathRes.teamLivesRemaining, 0);
  assert.equal(deathRes.failed, true);
  assert.equal(hcRun.status, "failed");

  // Failed run cannot progress/clear rooms afterwards
  const postFailClear = hcRun.completeCurrentRoom({ x: 50, y: 50 }, () => 0.05);
  assert.equal(postFailClear.runStatus, "failed");
  assert.equal(postFailClear.shisaSpawn, null);

  // Non-hardcore run survives 1 death
  const normalRun = new DungeonRunController({
    dungeonId: "pixel_outskirts_crypt",
    difficulty: "easy",
    hardcore: false,
  });
  assert.equal(normalRun.teamLivesRemaining, 3);
  assert.equal(normalRun.recordMemberDeath("p1").failed, false);
  assert.equal(normalRun.teamLivesRemaining, 2);
  assert.equal(normalRun.status, "active");

  // =========================================================================
  // 6. Party Lobbies, Private Instances & Trading Lobby Tiers
  // =========================================================================
  const carryLobby = createDungeonPartyLobby({
    hostId: "carry_1",
    hostName: "CarryHost",
    hostLevel: 30,
    dungeonId: "pixel_outskirts_crypt",
    difficulty: "easy",
    isPublic: false,
    hardcore: true,
  });
  assert.equal(carryLobby.privateInstanceId, null);

  // Low-level cannot join high-level lobby, but can join Lv1 crypt easy lobby
  const joinLowbieOk = joinDungeonPartyLobby(carryLobby, {
    id: "low_1",
    name: "Lowbie",
    level: 1,
  });
  assert.equal(joinLowbieOk.ok, true);
  assert.equal(joinLowbieOk.lobby.members.length, 2);

  // Host cannot switch lobby with Lv1 member into Lv18 dungeon
  const badUpgrade = updateDungeonLobbySettings(joinLowbieOk.lobby, "carry_1", {
    dungeonId: "void_sanctum_core",
    difficulty: "easy",
  });
  assert.equal(badUpgrade.ok, false);

  // Non-host cannot modify lobby settings
  const nonHostEdit = updateDungeonLobbySettings(joinLowbieOk.lobby, "low_1", {
    hardcore: false,
  });
  assert.equal(nonHostEdit.ok, false);

  // Reserve private instance preserves exact settings & members
  const reserved = reservePrivateDungeonInstance(joinLowbieOk.lobby, "unit1");
  assert.ok(reserved.instanceId.startsWith("priv_pixel_outskirts_crypt_easy_"));
  assert.equal(reserved.dungeonId, "pixel_outskirts_crypt");
  assert.equal(reserved.difficulty, "easy");
  assert.equal(reserved.hardcore, true);
  assert.equal(reserved.teamLives, 1);
  assert.equal(reserved.members.length, 2);
  assert.equal(joinLowbieOk.lobby.privateInstanceId, reserved.instanceId);

  const started = startDungeonRunFromLobby(joinLowbieOk.lobby, { seed: 77, salt: "run77" });
  assert.equal(started.lobby.status, "in_run");
  assert.equal(started.run.privateInstanceId, started.instance.instanceId);
  assert.equal(started.run.hardcore, true);

  // High-level lobby blocks Lv1 joiner
  const highLobby = createDungeonPartyLobby({
    hostId: "vet_1",
    hostLevel: 25,
    dungeonId: "void_sanctum_core",
    difficulty: "easy",
  });
  const blockedJoin = joinDungeonPartyLobby(highLobby, { id: "low_1", name: "Lowbie", level: 1 });
  assert.equal(blockedJoin.ok, false);

  // Auto-configure carry lobby picks optimal highest run for lowest member
  const unconfigured = createDungeonPartyLobby({
    hostId: "carry_1",
    hostLevel: 35,
    members: [
      { id: "carry_1", name: "Carry", level: 35 },
      { id: "mid_1", name: "Mid", level: 10 },
    ],
    autoScaleToLowestMember: true,
  });
  const autoCarry = autoConfigureCarryLobby(unconfigured);
  assert.equal(autoCarry.dungeonId, "desert_temple_legacy");
  assert.equal(autoCarry.difficulty, "hard");
  assert.equal(autoCarry.hardcore, true);

  // Leaving lobby transfers host cleanly and disbands when empty
  const afterLeave = leaveDungeonPartyLobby(joinLowbieOk.lobby, "carry_1");
  assert.equal(afterLeave.hostId, "low_1");
  assert.equal(afterLeave.status, "waiting");
  const afterEmpty = leaveDungeonPartyLobby(afterLeave, "low_1");
  assert.equal(afterEmpty.status, "disbanded");

  // Trading Lobby Tiers
  assert.equal(TRADING_LOBBY_TIERS.trade_lobby_starter.minLevel, 1);
  assert.equal(TRADING_LOBBY_TIERS.trade_lobby_veteran.minLevel, 12);
  assert.equal(TRADING_LOBBY_TIERS.trade_lobby_high.minLevel, 22);

  assert.equal(canEnterTradingLobby(1, "trade_lobby_starter").allowed, true);
  assert.equal(canEnterTradingLobby(1, "trade_lobby_veteran").allowed, false);
  assert.equal(canEnterTradingLobby(11, "trade_lobby_veteran").allowed, false);
  assert.equal(canEnterTradingLobby(12, "trade_lobby_veteran").allowed, true);
  assert.equal(canEnterTradingLobby(21, "trade_lobby_high").allowed, false);
  assert.equal(canEnterTradingLobby(22, "trade_lobby_high").allowed, true);
  assert.equal(getUnlockedTradingLobbies(1).length, 1);
  assert.equal(getUnlockedTradingLobbies(12).length, 2);
  assert.equal(getUnlockedTradingLobbies(22).length, 3);

  // =========================================================================
  // 7. Friend EXP Bonus, Un-split Party Rewards & Full-Power Carry (1.0)
  // =========================================================================
  assert.equal(computeFriendExpBonus(0), 0);
  assert.equal(computeFriendExpBonus(-5), 0);
  assert.equal(computeFriendExpBonus(1), 0.03);
  assert.equal(computeFriendExpBonus(5), 0.15);
  assert.equal(computeFriendExpBonus(10), 0.3);
  assert.equal(computeFriendExpBonus(15), 0.3);
  assert.equal(
    countFriendsInRoom(["self", "f1", "f2", "stranger"], ["f1", "f2", "f3"], "self"),
    2
  );

  // Rewards NOT divided by partySize
  const soloReward = computeDungeonClearRewards({
    baseExp: 1000,
    baseGold: 500,
    friendCountInRoom: 0,
    difficulty: "easy",
    hardcore: false,
    partySize: 1,
  });
  const quadReward = computeDungeonClearRewards({
    baseExp: 1000,
    baseGold: 500,
    friendCountInRoom: 0,
    difficulty: "easy",
    hardcore: false,
    partySize: 4,
  });
  assert.equal(soloReward.expPerMember, 1000);
  assert.equal(quadReward.expPerMember, 1000);
  assert.equal(soloReward.goldPerMember, 500);
  assert.equal(quadReward.goldPerMember, 500);
  assert.equal(quadReward.splitByPartySize, false);

  // Friend + Hardcore stacking
  const hcFriendReward = computeDungeonClearRewards({
    baseExp: 1000,
    baseGold: 500,
    friendCountInRoom: 10,
    difficulty: "easy",
    hardcore: true,
    partySize: 4,
  });
  // 1000 * 1.35 (hardcore) * 1.30 (10 friends) = 1755
  assert.equal(hcFriendReward.expPerMember, 1755);
  assert.equal(hcFriendReward.dropRateMult, 1.35);

  // Full-power carry multiplier inside dungeon rooms === 1.0
  assert.equal(computeDungeonCarryDamageMultiplier(40, 1, true), 1.0);
  assert.equal(computeDungeonCarryDamageMultiplier(25, 4, true), 1.0);
  assert.equal(computeDungeonCarryDamageMultiplier(1, 3, true), 1.0);
  assert.ok(computeDungeonCarryDamageMultiplier(40, 1, false) < 1.0, "Open-world preserves overlevel reduction");

  // =========================================================================
  // 8. "Khô Gà Shisa" Special Spawn (1/3 rate, lastMobPos, max 1 per run)
  // =========================================================================
  const shisaRun = new DungeonRunController({
    dungeonId: "desert_temple_legacy",
    difficulty: "easy",
    hardcore: false,
    seed: 123,
  });
  assert.equal(shisaRun.currentRoomIndex, 0);
  assert.equal(shisaRun.getCurrentRoom().kind, "spawn");

  // Clearing spawn room advances to enemy room 1 and never triggers Shisa
  const spawnClear = shisaRun.completeCurrentRoom({ x: 10, y: 10 }, () => 0.01);
  assert.equal(spawnClear.roomKind, "spawn");
  assert.equal(spawnClear.shisaSpawn, null);
  assert.equal(shisaRun.shisaSpawnedThisRun, false);
  assert.equal(shisaRun.currentRoomIndex, 1);

  // Enemy room 1 with rng < 1/3 spawns Khô Gà Shisa at exact lastMobPos
  const mobPos1 = { x: 312, y: 248 };
  const enemy1Clear = shisaRun.completeCurrentRoom(mobPos1, () => 0.2);
  assert.equal(enemy1Clear.roomKind, "enemy");
  assert.equal(enemy1Clear.roomIndex, 1);
  assert.equal(enemy1Clear.portalUnlocked, true);
  assert.equal(enemy1Clear.nextRoomIndex, 2);
  assert.deepEqual(enemy1Clear.shisaSpawn, {
    id: "kho_ga_shisa",
    name: "Khô Gà Shisa",
    x: 312,
    y: 248,
    roomIndex: 1,
  });
  assert.equal(shisaRun.shisaSpawnedThisRun, true);

  // Enemy rooms 2 & 3 NEVER spawn a second Shisa even when rng === 0.0
  const enemy2Clear = shisaRun.completeCurrentRoom({ x: 400, y: 400 }, () => 0.0);
  assert.equal(enemy2Clear.shisaSpawn, null);
  assert.equal(enemy2Clear.nextRoomIndex, 3);

  const enemy3Clear = shisaRun.completeCurrentRoom({ x: 500, y: 500 }, () => 0.0);
  assert.equal(enemy3Clear.shisaSpawn, null);
  assert.equal(enemy3Clear.nextRoomIndex, 4);
  assert.equal(shisaRun.getCurrentRoom().kind, "boss");

  // Boss room clear marks run cleared and does not spawn Shisa
  const bossClear = shisaRun.completeCurrentRoom({ x: 600, y: 600 }, () => 0.0);
  assert.equal(bossClear.roomKind, "boss");
  assert.equal(bossClear.shisaSpawn, null);
  assert.equal(bossClear.runStatus, "cleared");
  assert.equal(shisaRun.status, "cleared");

  // Statistical verification over 3,000 simulated single-room clears (~33.33%)
  const simRng = makeDeterministicPrng(987654321);
  let shisaHits = 0;
  const simRuns = 3000;
  for (let i = 0; i < simRuns; i++) {
    const sim = new DungeonRunController({
      dungeonId: "desert_temple_legacy",
      difficulty: "easy",
      hardcore: false,
      seed: i + 1,
      autoEnterFirstEnemyRoom: true,
    });
    const res = sim.completeCurrentRoom({ x: 100, y: 100 }, simRng);
    if (res.shisaSpawn) shisaHits += 1;
  }
  const shisaRate = shisaHits / simRuns;
  assert.ok(
    shisaRate >= 0.3 && shisaRate <= 0.367,
    `Khô Gà Shisa empirical rate over ${simRuns} trials should be ~1/3 (got ${(shisaRate * 100).toFixed(2)}% = ${shisaHits}/${simRuns})`
  );

  // =========================================================================
  // 9. Dungeon Loot requiredLevel Stamping, Trade vs Equip & Quest Categories
  // =========================================================================
  // Lv 35 carry in Lv 1 Easy Crypt receives loot stamped requiredLevel: 1 (bounded by dungeon level!)
  assert.equal(getDungeonLootRequiredLevel("pixel_outskirts_crypt", "easy"), 1);
  const carryDrop = rollDungeonLootDrop({
    dungeonId: "pixel_outskirts_crypt",
    difficulty: "easy",
    playerLevel: 35,
    rng: () => 0.25,
  });
  assert.ok(carryDrop);
  assert.equal(carryDrop.requiredLevel, 1);
  assert.equal(carryDrop.item.requiredLevel, 1);
  assert.equal(carryDrop.tradable, true);
  assert.equal(carryDrop.canEquip, true);
  assert.equal(isItemTradable(carryDrop.item).tradable, true);

  // High-tier dungeon drop stamps high requiredLevel (28), blocks Lv 10 equip, allows Trade regardless!
  const highDrop = rollDungeonLootDrop({
    dungeonId: "void_sanctum_core",
    difficulty: "hard",
    playerLevel: 10,
    rng: () => 0.4,
  });
  assert.ok(highDrop);
  assert.equal(highDrop.requiredLevel, 28);
  assert.equal(highDrop.item.requiredLevel, 28);
  assert.equal(highDrop.tradable, true);
  assert.equal(highDrop.canEquip, false);
  assert.equal(canEquipDungeonItem(10, highDrop.item, highDrop.def).allowed, false);
  assert.equal(canEquipDungeonItem(28, highDrop.item, highDrop.def).allowed, true);
  assert.equal(canTradeDungeonItem(highDrop.item).tradable, true);
  assert.equal(isItemTradable(highDrop.item).tradable, true);

  // DungeonQuestCategory mapping across all 5 categories
  assert.deepEqual(DUNGEON_QUEST_CATEGORIES, [
    "weapons",
    "armors",
    "rings",
    "abilities",
    "cosmetics",
  ]);
  assert.equal(DUNGEON_QUEST_CATEGORY_LABELS.weapons, "Weapons");
  assert.equal(DUNGEON_QUEST_CATEGORY_LABELS.armors, "Armors");
  assert.equal(DUNGEON_QUEST_CATEGORY_LABELS.rings, "Rings");
  assert.equal(DUNGEON_QUEST_CATEGORY_LABELS.abilities, "Abilities");
  assert.equal(DUNGEON_QUEST_CATEGORY_LABELS.cosmetics, "Cosmetics");

  assert.equal(getDungeonQuestCategory(ITEMS.wpn_starter!), "weapons");
  assert.equal(getDungeonQuestCategory(ITEMS.hlm_starter!), "armors");
  assert.equal(getDungeonQuestCategory(ITEMS.arm_cloth!), "armors");
  assert.equal(getDungeonQuestCategory(ITEMS.bts_starter!), "armors");
  assert.equal(getDungeonQuestCategory(ITEMS.rng_copper!), "rings");
  assert.equal(getDungeonQuestCategory(ITEMS.mat_iron_ore!), null);

  const mockCosmetic: Pick<ItemDef, "category" | "slot" | "isCosmetic"> = {
    category: "equipment",
    slot: "helmet",
    isCosmetic: true,
  };
  assert.equal(getDungeonQuestCategory(mockCosmetic), "cosmetics");
  assert.equal(classifyDungeonQuestEntry({ itemDef: mockCosmetic }), "cosmetics");
  assert.equal(classifyDungeonQuestEntry({ abilityId: "ws_shield_bash" }), "abilities");

  results?.push(
    `PASS · Dungeon Rooms & Carry Rules (Desert Temple 3/4/5/6/7, Hardcore 1-Life, Strict Lv Gate, Friend +3..30% EXP, Full-Power 1.0x Carry, Khô Gà Shisa ${(shisaRate * 100).toFixed(2)}% & Trading Tiers)`
  );
}

const isDirectExecution = (() => {
  try {
    const entry = process.argv[1] ?? "";
    return (
      entry.endsWith("dungeonRoomsAndSlotsTests.ts") ||
      entry.endsWith("dungeonRoomsAndSlotsTests.mjs")
    );
  } catch {
    return false;
  }
})();

if (isDirectExecution) {
  const localResults: string[] = [];
  runDungeonRoomsAndSlotsTests(localResults);
  for (const line of localResults) {
    console.log(line);
  }
}
