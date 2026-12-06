import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";
import { startCoopServer } from "../server/coopServer";
import {
  PlayerDataError,
  type CommitLootRollInput,
  type LootRollResult,
  type PlayerDataRepository,
  type PlayerLootPityState,
  type PlayerSaveRecord,
} from "../server/playerDataRepository";
import { ITEMS } from "../src/data/items";
import {
  computeEffectiveQualityWeights,
  getMapSourceLootTable,
  isPityTargetItem,
  rollMapSourceLoot,
} from "../src/data/lootTables";
import {
  canEnterMap,
  EXPANSION_MAPS,
  getMapEntryWarning,
  MAP_CATALOG,
  MAP_REGISTRY,
} from "../src/data/maps";
import { getPortalUnlockRule } from "../src/data/portalRules";
import type { LootSourceKind, MapId, QualityWeights, Rarity, SaveDataV2 } from "../src/data/types";
import { TILE_SIZE, WAYPOINTS } from "../src/data/worldConfig";
import { PixTelOpenWorldGame } from "../src/game";
import { ColorRestorationSystem } from "../src/graphics/colorRestoration";
import type { WebSocketLike } from "../src/net/coopClient";
import { GameGatewayClient } from "../src/net/gameGatewayClient";
import { LootClient } from "../src/net/lootClient";
import { WS_PROTOCOL_VERSION, type PlayerNetSnapshot, type WsServerToClientMsg } from "../src/net/protocol";
import { findNearestInteractable } from "../src/world/interactables";
import {
  createDangerousMapStrandedSaves,
  createEndgameVeteranV2,
  createFullBagHoarderV2,
} from "./fixtures/legacySaves";
import { runPhase4ExportTests } from "./phase4ExportTests";
import { runPhase4LootServerTests } from "./phase4LootServerTests";
import { runPhase4MigrationTests } from "./phase4MigrationTests";

function makeHeadlessCanvas() {
  return {
    width: 480,
    height: 270,
    addEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 270 }),
    getContext: () => ({
      fillStyle: "",
      strokeStyle: "",
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      imageSmoothingEnabled: false,
      fillRect: () => {},
      clearRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      rotate: () => {},
      drawImage: () => {},
      lineWidth: 1,
      font: "",
      fillText: () => {},
      createImageData: (w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
      }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
      }),
      putImageData: () => {},
    }),
  };
}

function makeHeadlessGame(toasts: string[] = []): PixTelOpenWorldGame {
  return new PixTelOpenWorldGame(makeHeadlessCanvas() as unknown as HTMLCanvasElement, {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: (message) => toasts.push(message),
    onBossVictory: () => {},
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntil(predicate: () => boolean, timeoutMs = 4000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) {
      throw new Error("Timed out waiting for async condition in Phase 4 suite");
    }
    await sleep(15);
  }
}

interface InstanceLootDb {
  usernames: Map<string, string>;
  lootStates: Map<string, PlayerLootPityState>;
  idempotency: Map<string, { requestHash: string; result: LootRollResult }>;
  logs: Array<{ rollId: string; userId: string; mapId: MapId; sourceKind: LootSourceKind; sourceId: string }>;
}

function createInstanceLootRepo(db: InstanceLootDb): PlayerDataRepository {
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
      const record: PlayerSaveRecord = {
        save: save as SaveDataV2,
        version: (existing?.version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };
      saves.set(key, record);
      return record;
    },
    async cleanupExpiredIdempotencyKeys() {
      return 0;
    },
    async getLootPityState(userId, characterSlot = 1) {
      const state = db.lootStates.get(`${userId}:${characterSlot}`);
      if (!state) {
        return { pityCounters: {}, totalRolls: 0, updatedAt: new Date(0).toISOString() };
      }
      return {
        pityCounters: { ...state.pityCounters },
        totalRolls: state.totalRolls,
        updatedAt: state.updatedAt,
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
      const existing = db.idempotency.get(idemKey);
      if (existing) {
        if (existing.requestHash !== input.requestHash) {
          throw new PlayerDataError("Idempotency-Key đã được dùng cho yêu cầu loot khác.", 409);
        }
        return {
          ...existing.result,
          drops: existing.result.drops.map((d) => ({ ...d })),
          pityCounters: { ...existing.result.pityCounters },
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

/**
 * Suite (a): Consolidated Migration Runtime Integration (Endgame, Full 80/80 Bag, Stranded -> Town).
 */
function runConsolidatedMigrationIntegration(results: string[]): void {
  const wpTown = WAYPOINTS.find((w) => w.id === "wp_town")!;
  const townX = wpTown.tx * TILE_SIZE + 8;
  const townY = wpTown.ty * TILE_SIZE + 8;
  const prevGuestSave = sessionStorage.getItem("pixtel_guest_save_v1");
  const prevGuestBackup = sessionStorage.getItem("pixtel_guest_save_backup_v2");

  try {
    // 1. Endgame Veteran V2 -> Town runtime load preserves hidden unlocks, gacha pity, progression & quests
    const game = makeHeadlessGame();
    const endgameRaw = JSON.stringify(createEndgameVeteranV2());
    sessionStorage.removeItem("pixtel_guest_save_backup_v2");
    sessionStorage.setItem("pixtel_guest_save_v1", endgameRaw);

    assert.equal(game.loadSavedGame(), true, "Endgame V2 fixture loads into PixTelOpenWorldGame");
    assert.equal(game.currentMapId, "town");
    assert.equal(game.world.mapId, null);
    assert.equal(game.player.x, townX);
    assert.equal(game.player.y, townY);
    assert.equal(game.player.respawnWaypointId, "wp_town");
    assert.equal(game.player.level, 20);
    assert.equal(game.inv.gold, 18500);
    assert.equal(game.gacha.totalRolls, 68);
    assert.ok(game.defeatedBossIds.has("boss_the_eraser"));
    assert.ok(game.unlockedHiddenItems.has("hid_boss_eraser_edge"));
    assert.equal(game.saveSys.hasMigrationBackup(), true);
    assert.equal(game.saveSys.getMigrationBackup(), endgameRaw);

    // 2. Full 80/80 Bag + 80/80 Stash Hoarder loads cleanly with zero item loss
    const hoarderRaw = JSON.stringify(createFullBagHoarderV2(80));
    sessionStorage.removeItem("pixtel_guest_save_backup_v2");
    sessionStorage.setItem("pixtel_guest_save_v1", hoarderRaw);
    assert.equal(game.loadSavedGame(), true);
    assert.equal(game.inv.bag.length, 80);
    assert.equal(game.inv.bagCapacity, 80);
    assert.equal(game.inv.stash.length, 80);
    assert.equal(Object.keys(game.inv.equipment).length, 4);

    // 3. Stranded V3 invalid mapId relocates safely to Town with backup + rollback + re-migration
    const strandedInvalidRaw = JSON.stringify(createDangerousMapStrandedSaves().v3InvalidMap);
    sessionStorage.removeItem("pixtel_guest_save_backup_v2");
    sessionStorage.setItem("pixtel_guest_save_v1", strandedInvalidRaw);
    assert.equal(game.loadSavedGame(), true);
    assert.equal(game.currentMapId, "town");
    assert.equal(game.player.x, townX);
    assert.equal(game.player.y, townY);
    assert.equal(game.saveSys.rollbackMigration(), true);
    assert.equal(game.loadSavedGame(), true, "Re-migrating after rollback succeeds cleanly");
    assert.equal(game.currentMapId, "town");
    game.saveSys.clear();
  } finally {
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

  results.push(
    "PASS · Phase 4.4 Migration Integration (6 Fixtures, 3x Idempotency, 80/80 Bag & Runtime Town Relocation)"
  );
}

/**
 * Suite (b): Portal & Level-Gate Suite across all 10 MAP_CATALOG maps + [M] discovery & boss-lock gating.
 */
function runPortalAndLevelGateSuite(results: string[]): void {
  const allMapIds = Object.keys(MAP_CATALOG) as MapId[];
  assert.deepEqual(
    allMapIds,
    ["town", "meadow", "quartz", "amber", "ruins", "marsh", "beach", "ice_cave", "volcano", "dungeon_sanctum"],
    "All 10 MAP_CATALOG maps exist"
  );

  const colorSys = new ColorRestorationSystem();
  let checkedPortals = 0;

  for (const sourceMapId of allMapIds) {
    const sourceMap = MAP_CATALOG[sourceMapId];
    assert.ok(sourceMap.portals.length >= 1, `${sourceMapId} has at least 1 portal`);

    for (const portal of sourceMap.portals) {
      checkedPortals++;
      const targetMap = MAP_CATALOG[portal.toMapId];
      assert.ok(targetMap, `Portal ${portal.id} targets valid map '${portal.toMapId}'`);

      // Verify pure level-gate helpers
      if (targetMap.minLevel > 0) {
        assert.equal(canEnterMap(targetMap.id, targetMap.minLevel - 1), false);
        assert.match(
          getMapEntryWarning(targetMap.id, targetMap.minLevel - 1) ?? "",
          new RegExp(`Cần cấp ${targetMap.minLevel}`)
        );
      }
      assert.equal(canEnterMap(targetMap.id, targetMap.minLevel), true);
      if (targetMap.minLevel + 3 < targetMap.recommendedLevel) {
        assert.match(getMapEntryWarning(targetMap.id, targetMap.minLevel) ?? "", /Cảnh báo/);
      }
      assert.equal(getMapEntryWarning(targetMap.id, targetMap.recommendedLevel), null);

      // Verify spatial interactable resolution on source map
      const found = findNearestInteractable(
        portal.x,
        portal.y,
        colorSys,
        [],
        [],
        undefined,
        false,
        new Set(),
        false,
        sourceMapId
      );
      assert.equal(found?.kind, "portal", `Portal ${portal.id} resolves via findNearestInteractable on ${sourceMapId}`);
      if (found?.kind === "portal") {
        assert.equal(found.portal.id, portal.id);
      }

      // Verify runtime portal blocking below minLevel & escalating seal / stat gates + arrival at destination
      const toasts: string[] = [];
      const game = makeHeadlessGame(toasts);
      game.startNewGame("prism_knight", false, "PortalGateTester", false);
      const unlockRule = getPortalUnlockRule(portal.id);
      if (sourceMapId !== "town") {
        game.player.level = 20;
        if (sourceMapId === "dungeon_sanctum") {
          game.player.allocatedStats = { str: 14, vit: 14, agi: 6, crt: 6 };
          game.inv.equipment.weapon = { uid: "901", defId: "wpn_prism_halberd", enhanceLevel: 4, qty: 1 };
          game.inv.equipment.armor = { uid: "902", defId: "arm_quartz_plate", enhanceLevel: 4, qty: 1 };
          game.recalcPlayerStats(false);
        }
        game.discoveredMapIds.add(sourceMapId);
        game.fastTravelToMap(sourceMapId);
        assert.equal(game.currentMapId, sourceMapId);
      }

      if (targetMap.minLevel > 0) {
        game.player.level = targetMap.minLevel - 1;
        const preX = game.player.x;
        const preY = game.player.y;
        game.nearestInteractable = { kind: "portal", portal, x: portal.x, y: portal.y, prompt: "", dist: 0 };
        game.interactNearest();
        assert.equal(game.currentMapId, sourceMapId, `${portal.id} blocks under-leveled travel`);
        assert.equal(game.player.x, preX);
        assert.equal(game.player.y, preY);
        assert.match(
          toasts[toasts.length - 1] ?? "",
          new RegExp(`Cần (?:cấp ${targetMap.minLevel}|Lv ${unlockRule?.minLevel ?? targetMap.minLevel})`)
        );
      }

      game.player.level = Math.max(
        targetMap.minLevel,
        targetMap.recommendedLevel,
        unlockRule?.minLevel ?? 0
      );
      if (unlockRule) {
        // Without fulfilling seal materials/boss/stats, portal remains locked
        game.nearestInteractable = { kind: "portal", portal, x: portal.x, y: portal.y, prompt: "", dist: 0 };
        game.interactNearest();
        assert.equal(game.currentMapId, sourceMapId, `${portal.id} stays sealed without unlock prerequisites`);

        for (const bossId of unlockRule.requiredDefeatedBossIds ?? []) {
          game.defeatedBossIds.add(bossId);
        }
        for (const cost of unlockRule.requiredItems ?? []) {
          game.inv.addItem(cost.itemId, cost.qty);
        }
        if (unlockRule.minGold) {
          game.inv.gold += unlockRule.minGold;
        }
        if (unlockRule.minStats) {
          game.player.allocatedStats = { str: 16, vit: 16, agi: 8, crt: 8 };
          game.inv.equipment.weapon = { uid: "903", defId: "wpn_prism_halberd", enhanceLevel: 4, qty: 1 };
          game.inv.equipment.armor = { uid: "904", defId: "arm_quartz_plate", enhanceLevel: 4, qty: 1 };
          game.recalcPlayerStats(false);
        }
      }
      game.nearestInteractable = { kind: "portal", portal, x: portal.x, y: portal.y, prompt: "", dist: 0 };
      game.interactNearest();

      assert.equal(game.currentMapId, targetMap.id, `${portal.id} transitions to ${targetMap.id}`);
      assert.equal(game.discoveredMapIds.has(targetMap.id), true, `${portal.id} marks ${targetMap.id} discovered`);
      if ("spawnPoint" in targetMap) {
        assert.equal(game.world.mapId, targetMap.id);
        assert.equal(game.player.x, targetMap.spawnPoint.tx * TILE_SIZE + 8);
        assert.equal(game.player.y, targetMap.spawnPoint.ty * TILE_SIZE + 8);
        assert.equal(game.player.respawnWaypointId, targetMap.respawnWaypointId);
      } else {
        assert.equal(game.world.mapId, null);
        const destWp =
          (portal.destinationWaypointId
            ? WAYPOINTS.find((w) => w.id === portal.destinationWaypointId)
            : undefined) ?? WAYPOINTS.find((w) => w.biome === targetMap.biome)!;
        assert.equal(game.player.x, destWp.tx * TILE_SIZE + 8);
        assert.equal(game.player.y, destWp.ty * TILE_SIZE + 8);
        assert.equal(game.player.respawnWaypointId, destWp.id);
      }
      game.saveSys.clear();
    }
  }

  // Verify [M] Discovery, Level Gate, Waypoint Activation, and Boss-Lock Fast-Travel Gating
  const mapToasts: string[] = [];
  const game = makeHeadlessGame(mapToasts);
  game.startNewGame("chroma_mage", false, "DiscoveryTester", false);
  assert.deepEqual(Array.from(game.discoveredMapIds), ["town"], "Fresh character starts with only town discovered");

  for (const mapId of allMapIds) {
    if (mapId === "town") continue;
    game.player.level = 20;
    game.fastTravelToMap(mapId);
    assert.equal(game.currentMapId, "town", `Undiscovered map '${mapId}' cannot be fast-traveled`);
    assert.match(mapToasts[mapToasts.length - 1] ?? "", /chưa được khám phá/i);
  }

  // Discovered map still enforces minLevel
  game.discoveredMapIds.add("ice_cave");
  game.player.level = 14;
  game.fastTravelToMap("ice_cave");
  assert.equal(game.currentMapId, "town", "Discovered ice_cave blocks fast travel below Lv 15");
  assert.match(mapToasts[mapToasts.length - 1] ?? "", /Cần cấp 15/);

  game.player.level = 16;
  game.fastTravelToMap("ice_cave");
  assert.equal(game.currentMapId, "ice_cave", "Discovered + level-eligible ice_cave allows fast travel");

  // Expansion deep waypoint locked until activated
  const coreWp = EXPANSION_MAPS.ice_cave.waypoints[1];
  assert.equal(game.isMapWaypointUnlocked("ice_cave", coreWp.id), false);
  game.fastTravelToMapWaypoint("ice_cave", coreWp.id);
  assert.notEqual(game.player.respawnWaypointId, coreWp.id, "Locked expansion waypoint cannot be used for fast travel");

  game.nearestInteractable = {
    kind: "map_waypoint",
    mapId: "ice_cave",
    waypoint: coreWp,
    unlocked: false,
    x: coreWp.tx * TILE_SIZE + 8,
    y: coreWp.ty * TILE_SIZE + 8,
    prompt: "",
    dist: 0,
  };
  game.interactNearest();
  assert.equal(game.isMapWaypointUnlocked("ice_cave", coreWp.id), true);

  // Boss-lock blocks all fast-travel entrypoints
  const iceBoss = game.spawner.enemies.find((e) => e.isBoss);
  assert.ok(iceBoss, "ice_cave spawns its configured boss");
  game.triggerBossLock(iceBoss);
  assert.ok(game.activeBossLock, "triggerBossLock sets activeBossLock");

  game.fastTravelTo("wp_town");
  assert.equal(game.currentMapId, "ice_cave", "Boss lock blocks fastTravelTo");
  assert.match(mapToasts[mapToasts.length - 1] ?? "", /phong ấn trong lãnh địa/i);

  game.fastTravelToMap("town");
  assert.equal(game.currentMapId, "ice_cave", "Boss lock blocks fastTravelToMap");
  assert.match(mapToasts[mapToasts.length - 1] ?? "", /phong ấn trong lãnh địa/i);

  game.fastTravelToMapWaypoint("town", "wp_town");
  assert.equal(game.currentMapId, "ice_cave", "Boss lock blocks fastTravelToMapWaypoint");

  // Unlocking boss clears seal and restores [M] fast travel
  game.activeBossLock = null;
  game.fastTravelToMap("town");
  assert.equal(game.currentMapId, "town", "Clearing boss lock restores [M] fast travel");
  game.saveSys.clear();

  results.push(
    `PASS · Phase 4.4 Portal & Level-Gate Suite (All 10 Maps, ${checkedPortals} Portals, [M] Discovery & Boss-Lock Fast-Travel)`
  );
}

/**
 * Suite (c): Map Instances (50-Player Gateway Split <= 20/instance, Cross-Instance Isolation) &
 * Server-Authoritative Per-Player Loot / Persistent Pity Across Disconnect & Reconnect.
 */
async function runMapInstancesAndAuthoritativeLootSuite(results: string[]): Promise<void> {
  const db: InstanceLootDb = {
    usernames: new Map(),
    lootStates: new Map(),
    idempotency: new Map(),
    logs: [],
  };
  const tokenMap = new Map<string, string>();
  for (let i = 0; i < 51; i++) {
    const uid = `p4-inst-user-${i}`;
    const uname = `Hero_${String(i).padStart(2, "0")}`;
    const tok = `pixtel-p4-instance-token-${String(i).padStart(2, "0")}`;
    db.usernames.set(uid, uname);
    tokenMap.set(tok, uid);
  }
  const accountVerifier = {
    async getUserId(token: string) {
      return tokenMap.get(token) ?? null;
    },
  };

  const openSockets: WebSocket[] = [];
  const srv = await startCoopServer(0, "127.0.0.1", {
    repository: createInstanceLootRepo(db),
    accountVerifier,
    allowedOrigins: ["https://game.example"],
  });

  try {
    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const wsUrl = `ws://127.0.0.1:${srv.port}`;

    interface TestPeer {
      index: number;
      token: string;
      userId: string;
      ws: WebSocket;
      messages: WsServerToClientMsg[];
      instanceId?: string;
    }

    const connectPeer = (index: number) =>
      new Promise<TestPeer>((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        openSockets.push(ws);
        const token = `pixtel-p4-instance-token-${String(index).padStart(2, "0")}`;
        const peer: TestPeer = {
          index,
          token,
          userId: `p4-inst-user-${index}`,
          ws,
          messages: [],
        };
        ws.on("message", (raw) => {
          const parsed = JSON.parse(String(raw)) as WsServerToClientMsg;
          peer.messages.push(parsed);
          if (parsed.op === "gateway_ready") {
            peer.instanceId = parsed.instanceId;
          }
        });
        ws.on("open", () => resolve(peer));
        ws.on("error", reject);
      });

    // 1. Connect 50 players onto expansion map "beach" -> split into <= 20 per instance; 51st rejected
    const peers50 = await Promise.all(Array.from({ length: 50 }, (_, idx) => connectPeer(idx)));
    for (const p of peers50) {
      p.ws.send(
        JSON.stringify({
          op: "gateway_join",
          protocolVersion: WS_PROTOCOL_VERSION,
          accessToken: p.token,
          serverId: "aethel-1",
          mapId: "beach",
        })
      );
    }
    await waitUntil(
      () => peers50.every((p) => p.messages.some((m) => m.op === "gateway_ready")),
      5000
    );

    const byInstance = new Map<string, TestPeer[]>();
    for (const p of peers50) {
      assert.ok(p.instanceId?.startsWith("beach:"), `Expected beach:* instanceId, got ${p.instanceId}`);
      const bucket = byInstance.get(p.instanceId!) ?? [];
      bucket.push(p);
      byInstance.set(p.instanceId!, bucket);
    }
    assert.ok(byInstance.size >= 3, `50 players split into >= 3 instances (got ${byInstance.size})`);
    for (const [instId, members] of byInstance) {
      assert.ok(members.length <= 20, `Instance ${instId} stays <= 20 players (got ${members.length})`);
    }

    const overflowPeer = await connectPeer(50);
    overflowPeer.ws.send(
      JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: overflowPeer.token,
        serverId: "aethel-1",
        mapId: "beach",
      })
    );
    await waitUntil(() => overflowPeer.messages.some((m) => m.op === "gateway_error"));
    assert.ok(
      overflowPeer.messages.some((m) => m.op === "gateway_error" && m.message.includes("đầy")),
      "51st player rejected cleanly when shard reaches 50 capacity"
    );

    // 2. Cross-instance isolation (presence + area chat + loot_awarded) & Co-op party instanced rolls
    const instanceBuckets = Array.from(byInstance.values());
    const instA = instanceBuckets[0];
    const instB = instanceBuckets[1];
    assert.ok(instA.length >= 2 && instB.length >= 1);

    const senderA = instA[0];
    const receiverSameInstA = instA[1];
    const isolatedB = instB[0];

    const snapshot: PlayerNetSnapshot = {
      id: senderA.userId,
      name: "Hero_00",
      isHost: true,
      classId: "prism_knight",
      level: 10,
      hp: 150,
      maxHp: 150,
      x: 320,
      y: 280,
      facing: 1,
      facingDir: "down",
      aimAngle: 0,
      animState: "idle",
      attackKind: "slash_1",
      attackProgress: 0,
      shieldGuard: false,
      aegisActive: false,
      buffActive: false,
      chargePct: 0,
      walkTime: 0,
      equip: { helmet: null, armor: null, weapon: null, boots: null, accessory: null },
    };
    senderA.ws.send(JSON.stringify({ op: "gateway_presence", mapId: "beach", player: snapshot }));
    await waitUntil(() =>
      receiverSameInstA.messages.some(
        (m) => m.op === "gateway_presence" && m.action === "upsert" && m.player.id === senderA.userId
      )
    );
    assert.equal(
      isolatedB.messages.some(
        (m) => m.op === "gateway_presence" && m.action === "upsert" && m.player.id === senderA.userId
      ),
      false,
      "Presence does not leak across different instances on the same map"
    );

    senderA.ws.send(
      JSON.stringify({ op: "gateway_chat", channel: "area", text: "Beach instance A only!" })
    );
    await waitUntil(() =>
      receiverSameInstA.messages.some(
        (m) => m.op === "gateway_chat" && m.message.text === "Beach instance A only!"
      )
    );
    assert.equal(
      isolatedB.messages.some(
        (m) => m.op === "gateway_chat" && m.message.text === "Beach instance A only!"
      ),
      false,
      "Area chat does not leak across instances"
    );

    // Put senderA + receiverSameInstA + isolatedB in same Co-op room; scope=instance_party must ONLY award same-instance peers
    senderA.ws.send(JSON.stringify({ op: "create_room", name: "Hero_00" }));
    await waitUntil(() => senderA.messages.some((m) => m.op === "room_ready"));
    const roomMsg = senderA.messages.find((m) => m.op === "room_ready") as Extract<
      WsServerToClientMsg,
      { op: "room_ready" }
    >;
    receiverSameInstA.ws.send(
      JSON.stringify({ op: "join_room", roomCode: roomMsg.roomCode, name: "Hero_01" })
    );
    isolatedB.ws.send(
      JSON.stringify({ op: "join_room", roomCode: roomMsg.roomCode, name: `Hero_${isolatedB.index}` })
    );
    await waitUntil(
      () =>
        receiverSameInstA.messages.some((m) => m.op === "room_ready") &&
        isolatedB.messages.some((m) => m.op === "room_ready")
    );

    senderA.ws.send(
      JSON.stringify({
        op: "loot_roll_request",
        requestId: "p4-inst-party-boss",
        idempotencyKey: randomUUID(),
        mapId: "beach",
        sourceKind: "boss",
        sourceId: "boss_beach_warden",
        playerLevel: 8,
        luck: 0.4,
        scope: "instance_party",
        x: 640,
        y: 640,
      })
    );
    await waitUntil(
      () =>
        senderA.messages.some((m) => m.op === "loot_awarded" && m.requestId === "p4-inst-party-boss") &&
        receiverSameInstA.messages.some(
          (m) => m.op === "loot_awarded" && m.requestId === "p4-inst-party-boss"
        )
    );
    await sleep(60);
    assert.equal(
      isolatedB.messages.some((m) => m.op === "loot_awarded"),
      false,
      "Co-op peer in a different map instance does NOT receive instance_party loot"
    );

    const awardA = senderA.messages.find((m) => m.op === "loot_awarded") as Extract<
      WsServerToClientMsg,
      { op: "loot_awarded" }
    >;
    const awardA2 = receiverSameInstA.messages.find((m) => m.op === "loot_awarded") as Extract<
      WsServerToClientMsg,
      { op: "loot_awarded" }
    >;
    assert.notEqual(awardA.rollId, awardA2.rollId, "Same-instance party peers receive independent rollIds");
    assert.equal(awardA.recipientUserId, senderA.userId);
    assert.equal(awardA2.recipientUserId, receiverSameInstA.userId);

    // 3. Per-player REST /api/loot/roll independence + Idempotency replay without pity mutation + WS reconnect persistence
    const idemUser0 = randomUUID();
    const bodyChest = {
      mapId: "beach",
      sourceKind: "chest",
      sourceId: "beach_tide_cache",
      playerLevel: 8,
      luck: 0.25,
    };
    const r0 = await fetch(`${baseUrl}/api/loot/roll`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${senderA.token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idemUser0,
      },
      body: JSON.stringify(bodyChest),
    });
    assert.equal(r0.status, 200);
    const json0 = (await r0.json()) as LootRollResult;
    assert.equal(json0.serverAuthoritative, true);
    const totalRollsBeforeReplay = json0.totalRolls;
    const pityBeforeReplay = { ...json0.pityCounters };
    const logsBeforeReplay = db.logs.length;

    const r0Replay = await fetch(`${baseUrl}/api/loot/roll`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${senderA.token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idemUser0,
      },
      body: JSON.stringify(bodyChest),
    });
    assert.equal(r0Replay.status, 200);
    const json0Replay = (await r0Replay.json()) as LootRollResult;
    assert.deepEqual(json0Replay, json0, "Idempotency replay returns cached roll without mutating pity");
    assert.equal(json0Replay.totalRolls, totalRollsBeforeReplay);
    assert.deepEqual(json0Replay.pityCounters, pityBeforeReplay);
    assert.equal(db.logs.length, logsBeforeReplay);

    // Independent roll by receiverSameInstA does not touch senderA's pity state
    const r1 = await fetch(`${baseUrl}/api/loot/roll`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${receiverSameInstA.token}`,
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
      },
      body: JSON.stringify(bodyChest),
    });
    assert.equal(r1.status, 200);
    const json1 = (await r1.json()) as LootRollResult;
    assert.notEqual(json1.rollId, json0.rollId);

    // Seed deterministic non-zero pity on senderA's beach_salt_crystal mine, disconnect WS, reconnect via GameGatewayClient & verify durability
    const minePityRule = getMapSourceLootTable("beach", "mine", "beach_salt_crystal")!.pity!;
    db.lootStates.set(`${senderA.userId}:1`, {
      pityCounters: { [minePityRule.poolId]: minePityRule.hardPity - 1 },
      totalRolls: 11,
      updatedAt: new Date().toISOString(),
    });

    senderA.ws.close();
    await sleep(40);

    const wsFactory = (u: string) => {
      const sock = new WebSocket(u);
      openSockets.push(sock);
      return sock as unknown as WebSocketLike;
    };
    const reconnectedAwards: Array<Extract<WsServerToClientMsg, { op: "loot_awarded" }>> = [];
    const gwReconnect = new GameGatewayClient(
      {
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: () => {},
        onError: () => {},
        onLootAwarded: (a) => reconnectedAwards.push(a),
      },
      wsFactory
    );
    (gwReconnect as unknown as { wsUrl: string }).wsUrl = wsUrl;
    await gwReconnect.connect("aethel-1", "beach", senderA.token);

    const lootClient = new LootClient({ accessToken: async () => senderA.token }, fetch, baseUrl);
    const syncedBefore = await lootClient.syncPity(1);
    assert.equal(
      syncedBefore?.pityCounters[minePityRule.poolId],
      minePityRule.hardPity - 1,
      "Server pity survives WebSocket disconnect + reconnect"
    );

    gwReconnect.requestLootRoll({
      requestId: "p4-reconnect-hardpity",
      idempotencyKey: randomUUID(),
      mapId: "beach",
      sourceKind: "mine",
      sourceId: "beach_salt_crystal",
      playerLevel: 8,
      luck: 0,
      scope: "self",
    });
    await waitUntil(() => reconnectedAwards.some((a) => a.requestId === "p4-reconnect-hardpity"));
    const finalAward = reconnectedAwards.find((a) => a.requestId === "p4-reconnect-hardpity")!;
    assert.equal(finalAward.pityCounters[minePityRule.poolId], 0, "Hard pity triggers after reconnect & resets to 0");
    assert.ok(
      finalAward.drops.some((d) => isPityTargetItem(d.itemId, minePityRule)),
      "Hard pity delivers target drop after reconnect"
    );

    const syncedAfter = await lootClient.syncPity(1);
    assert.equal(syncedAfter?.pityCounters[minePityRule.poolId], 0);
    gwReconnect.disconnect();
  } finally {
    for (const sock of openSockets) {
      try {
        sock.close();
      } catch {
        // ignore close errors on already-closed test sockets
      }
    }
    await srv.close();
  }

  results.push(
    "PASS · Phase 4.4 Map Instances & Authoritative Loot (50-Player <=20 Split, Isolation, Idempotency & Reconnect Pity)"
  );
}

function computeTheoreticalQualityShares(weights: QualityWeights, luck: number): Partial<Record<Rarity, number>> {
  const effective = computeEffectiveQualityWeights(weights, luck);
  const total = Object.values(effective).reduce((s, v) => s + (v ?? 0), 0);
  const shares: Partial<Record<Rarity, number>> = {};
  for (const [r, w] of Object.entries(effective) as [Rarity, number][]) {
    shares[r] = w / total;
  }
  return shares;
}

/**
 * Suite (d): 100,000-Roll Monte Carlo Drop Simulation across enemy, boss, chest, mine + luck + pity.
 */
function runMonteCarlo100kDropSimulation(results: string[]): void {
  const N = 100_000;
  const targets: ReadonlyArray<{
    kind: LootSourceKind;
    mapId: MapId;
    sourceId: string;
    restoredBiome?: boolean;
  }> = [
    { kind: "enemy", mapId: "meadow", sourceId: "null_slime" },
    { kind: "boss", mapId: "volcano", sourceId: "boss_volcano_null" },
    { kind: "chest", mapId: "marsh", sourceId: "marsh_sunken_cache", restoredBiome: true },
    { kind: "mine", mapId: "volcano", sourceId: "volcano_obsidian" },
  ];

  let totalEntriesChecked = 0;
  let worstZ = 0;
  let worstEntryLabel = "";
  const sourceSummaries: string[] = [];

  for (const target of targets) {
    const table = getMapSourceLootTable(target.mapId, target.kind, target.sourceId);
    assert.ok(table, `Missing table ${target.mapId}/${target.kind}/${target.sourceId}`);

    const guaranteedCount = (table.guaranteed ?? []).length;
    const bonusEquipCount = table.bonusEquipmentRolls ?? 0;
    const guaranteedHits = new Map<string, number>();
    const rollHits = new Map<string, number>();
    const bonusRarityHits = new Map<Rarity, number>();

    for (let i = 0; i < N; i++) {
      const outcome = rollMapSourceLoot({
        mapId: target.mapId,
        sourceKind: target.kind,
        sourceId: target.sourceId,
        playerLevel: 20,
        luck: 0,
        alreadyCleared: true,
        restoredBiome: target.restoredBiome ?? false,
      });
      assert.equal(outcome.blockedReason, null);
      assert.equal(outcome.hardPityTriggered, false);

      // Guaranteed slice occupies [0 .. guaranteedCount - 1]
      for (let g = 0; g < guaranteedCount; g++) {
        const gDrop = outcome.drops[g];
        assert.ok(gDrop, `${target.sourceId}: missing guaranteed drop #${g}`);
        guaranteedHits.set(gDrop.itemId, (guaranteedHits.get(gDrop.itemId) ?? 0) + 1);
      }

      // Configured roll entries occupy [guaranteedCount .. drops.length - bonusEquipCount - 1]
      const rollEnd = outcome.drops.length - bonusEquipCount;
      for (let idx = guaranteedCount; idx < rollEnd; idx++) {
        const rDrop = outcome.drops[idx];
        rollHits.set(rDrop.itemId, (rollHits.get(rDrop.itemId) ?? 0) + 1);
      }

      // Bonus equipment rolls occupy the tail slice [rollEnd .. drops.length - 1]
      for (let b = rollEnd; b < outcome.drops.length; b++) {
        const rarity = outcome.drops[b].rarity ?? ITEMS[outcome.drops[b].itemId]?.rarity;
        if (rarity) {
          bonusRarityHits.set(rarity, (bonusRarityHits.get(rarity) ?? 0) + 1);
        }
      }
    }

    for (const gEntry of table.guaranteed ?? []) {
      const actual = guaranteedHits.get(gEntry.itemId) ?? 0;
      assert.equal(actual, N, `${target.sourceId} guaranteed '${gEntry.itemId}' must hit 100% (${actual}/${N})`);
    }

    let localWorstZ = 0;
    for (const entry of table.rolls) {
      const p = entry.chance;
      const actualCount = rollHits.get(entry.itemId) ?? 0;
      const observedRate = actualCount / N;
      const sigma = Math.sqrt((p * (1 - p)) / N);
      const tolerance = 5 * sigma;
      const diff = Math.abs(observedRate - p);
      const z = sigma > 0 ? diff / sigma : 0;
      if (z > localWorstZ) localWorstZ = z;
      if (z > worstZ) {
        worstZ = z;
        worstEntryLabel = `${target.kind}:${target.sourceId}/${entry.itemId} (obs=${(observedRate * 100).toFixed(3)}% vs exp=${(p * 100).toFixed(3)}%, z=${z.toFixed(2)})`;
      }
      totalEntriesChecked++;
      assert.ok(
        diff <= tolerance,
        `${target.mapId}/${target.kind}/${target.sourceId}/${entry.itemId}: observed=${observedRate.toFixed(5)} expected=${p.toFixed(5)} diff=${diff.toFixed(5)} > 5sigma=${tolerance.toFixed(5)}`
      );
    }

    if (bonusEquipCount > 0) {
      const expectedShares = computeTheoreticalQualityShares(table.qualityWeights, 0);
      const bonusTotal = N * bonusEquipCount;
      for (const [rarity, p] of Object.entries(expectedShares) as [Rarity, number][]) {
        const obs = (bonusRarityHits.get(rarity) ?? 0) / bonusTotal;
        const tol = 5 * Math.sqrt((p * (1 - p)) / bonusTotal);
        assert.ok(
          Math.abs(obs - p) <= tol,
          `${target.sourceId} qualityWeight '${rarity}': obs=${obs.toFixed(4)} exp=${p.toFixed(4)} > 5sigma=${tol.toFixed(4)}`
        );
      }
    }

    sourceSummaries.push(
      `${target.kind}(${target.sourceId}): ${table.rolls.length} entries maxZ=${localWorstZ.toFixed(2)}σ`
    );
  }

  // Luck Monotonicity (luckRating 0 vs 0.5 vs 1.0): non-guaranteed hits + rare+ quality distribution
  const LUCK_ROLLS_ENEMY = 40_000;
  const LUCK_ROLLS_CHEST = 30_000;
  const luckRatings = [0, 0.5, 1.0] as const;
  const avgNonGuaranteedHits: number[] = [];
  const rarePlusShares: number[] = [];

  for (const luck of luckRatings) {
    let enemyDrops = 0;
    for (let i = 0; i < LUCK_ROLLS_ENEMY; i++) {
      const out = rollMapSourceLoot({
        mapId: "meadow",
        sourceKind: "enemy",
        sourceId: "ash_hopper",
        playerLevel: 10,
        luck,
      });
      enemyDrops += out.drops.length;
    }
    avgNonGuaranteedHits.push(enemyDrops / LUCK_ROLLS_ENEMY);

    let rarePlus = 0;
    for (let i = 0; i < LUCK_ROLLS_CHEST; i++) {
      const out = rollMapSourceLoot({
        mapId: "meadow",
        sourceKind: "chest",
        sourceId: "camp_meadow_boss",
        playerLevel: 10,
        luck,
      });
      const bonusDrop = out.drops[out.drops.length - 1];
      const r = bonusDrop?.rarity ?? ITEMS[bonusDrop?.itemId ?? ""]?.rarity;
      if (r === "rare" || r === "epic" || r === "legendary") {
        rarePlus++;
      }
    }
    rarePlusShares.push(rarePlus / LUCK_ROLLS_CHEST);
  }

  assert.ok(
    avgNonGuaranteedHits[0] < avgNonGuaranteedHits[1] && avgNonGuaranteedHits[1] < avgNonGuaranteedHits[2],
    `Luck increases non-guaranteed drop rate monotonically: ${avgNonGuaranteedHits.map((v) => v.toFixed(4)).join(" < ")}`
  );
  assert.ok(
    rarePlusShares[0] < rarePlusShares[1] && rarePlusShares[1] < rarePlusShares[2],
    `Luck increases rare+ quality share monotonically: ${rarePlusShares.map((v) => (v * 100).toFixed(2) + "%").join(" < ")}`
  );

  // Continuous 100,000-Roll Pity Verification (meadow/null_slime: softPityStart=8, hardPity=15)
  const pityTable = getMapSourceLootTable("meadow", "enemy", "null_slime")!;
  const pityRule = pityTable.pity!;
  let pityCounters: Record<string, number> = {};
  let preSoftTrials = 0;
  let preSoftHits = 0;
  let softTrials = 0;
  let softHits = 0;
  let hardTriggers = 0;
  let targetResets = 0;
  let currentStreak = 0;
  let maxStreak = 0;

  for (let i = 0; i < N; i++) {
    const prev = pityCounters[pityRule.poolId] ?? 0;
    const attempt = prev + 1;
    const out = rollMapSourceLoot({
      mapId: "meadow",
      sourceKind: "enemy",
      sourceId: "null_slime",
      playerLevel: 10,
      luck: 0,
      pityCounters,
    });
    const hitTarget = out.drops.some((d) => isPityTargetItem(d.itemId, pityRule));

    if (attempt < pityRule.softPityStart) {
      preSoftTrials++;
      if (hitTarget) preSoftHits++;
    } else if (attempt < pityRule.hardPity) {
      softTrials++;
      if (hitTarget) softHits++;
    }

    if (out.hardPityTriggered) hardTriggers++;

    if (hitTarget) {
      assert.equal(out.pityCounters[pityRule.poolId], 0, "Pity target hit must reset counter to 0");
      targetResets++;
      currentStreak = 0;
    } else {
      assert.equal(out.hardPityTriggered, false);
      currentStreak++;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    }
    pityCounters = out.pityCounters;
  }

  const preSoftRate = preSoftHits / preSoftTrials;
  const softRate = softHits / softTrials;
  assert.ok(softTrials > 1000 && hardTriggers > 10, "100k continuous pity run exercises both soft & hard pity");
  assert.ok(
    softRate > preSoftRate,
    `Soft pity boosts target odds (${(softRate * 100).toFixed(2)}% > ${(preSoftRate * 100).toFixed(2)}%)`
  );
  assert.ok(
    maxStreak < pityRule.hardPity,
    `Zero fail streaks reach or exceed hardPity (${maxStreak} < ${pityRule.hardPity})`
  );

  console.log(
    `  [Phase 4.4 100k Sim] ${N.toLocaleString("en-US")} rolls × 4 sources (${totalEntriesChecked} entries <= 5σ, worst=${worstEntryLabel}) | ` +
      sourceSummaries.join(" | ")
  );
  console.log(
    `  [Phase 4.4 Luck & Pity] Luck(0/0.5/1.0) drops/roll=${avgNonGuaranteedHits.map((v) => v.toFixed(3)).join("→")}, rare+=${rarePlusShares.map((v) => (v * 100).toFixed(1) + "%").join("→")} | ` +
      `Pity 100k preSoft=${(preSoftRate * 100).toFixed(2)}%→soft=${(softRate * 100).toFixed(2)}%, hardTriggers=${hardTriggers}, resets=${targetResets}, maxMissStreak=${maxStreak}/${pityRule.hardPity}`
  );

  results.push(
    `PASS · Phase 4.4 100k Monte Carlo Simulation (4 Sources × 100k <= 5σ [${totalEntriesChecked} entries, maxZ=${worstZ.toFixed(2)}σ], Luck Monotonic & 100k Pity)`
  );
}

/**
 * Consolidated Phase 4 Test Runner wired once into tests/featureTests.ts.
 */
export async function runPhase4Suite(results: string[] = []): Promise<string[]> {
  await runPhase4LootServerTests(results);
  runPhase4ExportTests(results);
  runPhase4MigrationTests(results);

  runConsolidatedMigrationIntegration(results);
  runPortalAndLevelGateSuite(results);
  await runMapInstancesAndAuthoritativeLootSuite(results);
  runMonteCarlo100kDropSimulation(results);

  return results;
}
