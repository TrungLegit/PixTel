import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import WebSocket from "ws";
import { startCoopServer } from "../server/coopServer";
import { PlayerDataError, type PlayerDataRepository, type PlayerSaveRecord } from "../server/playerDataRepository";
import { MemoryTradeStore } from "../server/tradeService";
import { GACHA_ALTAR_POS, TILE_SIZE } from "../src/data/worldConfig";
import { createItemInstance } from "../src/data/items";
import type { SaveDataV2 } from "../src/data/types";
import { PixTelOpenWorldGame } from "../src/game";
import type { CloudSaveProvider } from "../src/net/cloudSaveClient";
import type { WebSocketLike } from "../src/net/coopClient";
import { GameGatewayClient } from "../src/net/gameGatewayClient";
import { GuildApiError, GuildClient } from "../src/net/guildClient";
import { WS_PROTOCOL_VERSION, type PlayerNetSnapshot } from "../src/net/protocol";
import { TradeApiError, TradeClient } from "../src/net/tradeClient";
import { SaveSystem, sanitizeSaveData } from "../src/systems/saveSystem";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitUntil(cond: () => boolean, timeoutMs = 2000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!cond() && Date.now() < deadline) {
    await sleep(10);
  }
}

function makeBaseSave(name: string, level: number, gold: number): SaveDataV2 {
  return sanitizeSaveData({
    version: 3,
    savedAt: Date.now(),
    mapId: "town",
    classId: "prism_knight",
    player: {
      name,
      x: 1000,
      y: 1000,
      hp: 160,
      level,
      xp: 0,
      xpNext: 300,
      gold,
      overdrive: 0,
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
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
  })!;
}

function makePresenceSnap(
  id: string,
  name: string,
  level: number,
  x = 1000,
  y = 1000
): PlayerNetSnapshot {
  return {
    id,
    name,
    isHost: false,
    classId: "prism_knight",
    level,
    hp: 160,
    maxHp: 160,
    x,
    y,
    facing: 1,
    facingDir: "down",
    aimAngle: 0,
    downed: false,
    animState: "idle",
    attackKind: "punch_1",
    attackProgress: 0,
    shieldGuard: false,
    aegisActive: false,
    buffActive: false,
    chargePct: 0,
    walkTime: 0,
    equip: { helmet: null, armor: null, weapon: null, boots: null, accessory: null },
  };
}

export async function runPhase3E2ESuite(): Promise<string[]> {
  const results: string[] = [];
  assert.equal(WS_PROTOCOL_VERSION, 3, "Phase 3 Gateway protocol version is 3");

  // ===========================================================================
  // 1. E2E TRADE ANTI-DUPE, MID-FLIGHT ROLLBACK & ZERO-409 CLOUD HYDRATION
  // ===========================================================================
  {
    let nowMs = 1_765_000_000_000;
    const saves = new Map<string, PlayerSaveRecord>();
    const saveIdem = new Map<string, PlayerSaveRecord>();
    let failPartnerWriteOnce = false;

    const forgedBlade = {
      ...createItemInstance("wp_forge_hammer", 1, 5),
      uid: "p3_e2e_hammer_plus5",
      infusedElement: "fire" as const,
      bonusStats: { atk: 9, crit: 4 },
    };
    const ironStack = {
      ...createItemInstance("mat_iron_ore", 12, 0),
      uid: "p3_e2e_iron_12",
    };
    const prismStack = {
      ...createItemInstance("mat_prism_shard", 8, 0),
      uid: "p3_e2e_prism_8",
    };

    const saveA = makeBaseSave("TraderAlpha", 15, 1_000);
    saveA.bag = [forgedBlade, ironStack];
    const saveB = makeBaseSave("TraderBeta", 15, 600);
    saveB.bag = [prismStack];

    saves.set("e2e-a:1", { save: saveA, version: 1, updatedAt: new Date(nowMs).toISOString() });
    saves.set("e2e-b:1", { save: saveB, version: 1, updatedAt: new Date(nowMs).toISOString() });

    const repo: PlayerDataRepository = {
      async getUsername(uid) {
        if (uid === "e2e-a") return "TraderAlpha";
        if (uid === "e2e-b") return "TraderBeta";
        return null;
      },
      async getSave(uid, slot) {
        const rec = saves.get(`${uid}:${slot}`);
        return rec ? { save: sanitizeSaveData(rec.save)!, version: rec.version, updatedAt: rec.updatedAt } : null;
      },
      async putSave(uid, slot, save, expectedVersion, idempotencyKey) {
        if (failPartnerWriteOnce && uid === "e2e-b") {
          failPartnerWriteOnce = false;
          throw new PlayerDataError("Simulated mid-flight DB outage", 503);
        }
        const idemKey = `${uid}:${idempotencyKey}`;
        const prior = saveIdem.get(idemKey);
        if (prior) return prior;
        const key = `${uid}:${slot}`;
        const cur = saves.get(key);
        if ((cur?.version ?? 0) !== expectedVersion) {
          throw new PlayerDataError("Save version conflict", 409);
        }
        const next: PlayerSaveRecord = {
          save: sanitizeSaveData(save)!,
          version: expectedVersion + 1,
          updatedAt: new Date(nowMs).toISOString(),
        };
        saves.set(key, next);
        saveIdem.set(idemKey, next);
        return next;
      },
      async cleanupExpiredIdempotencyKeys() {
        return 0;
      },
    };

    const tradeStore = new MemoryTradeStore({
      saveBridge: {
        getSave: async (uid, slot) => {
          const rec = await repo.getSave(uid, slot);
          if (!rec) return null;
          return {
            save: sanitizeSaveData(rec.save)!,
            version: rec.version,
            updatedAt: rec.updatedAt,
          };
        },
        putSave: (uid, slot, save, expectedVersion, idem) =>
          repo.putSave(uid, slot, save, expectedVersion, idem),
      },
    });

    const srv = await startCoopServer(0, "127.0.0.1", {
      repository: repo,
      tradeStore,
      tradeClock: () => nowMs,
      tradeReconnectGraceMs: 30_000,
      tradeSweepIntervalMs: 60_000,
      accountVerifier: {
        async getUserId(token) {
          if (token === "tok-e2e-trader-alpha-12345") return "e2e-a";
          if (token === "tok-e2e-trader-beta-123456") return "e2e-b";
          return null;
        },
      },
    });

    try {
      const apiBase = `http://127.0.0.1:${srv.port}`;
      const wsUrl = `ws://127.0.0.1:${srv.port}`;
      const wsFactory = () => () => new WebSocket(wsUrl) as unknown as WebSocketLike;

      const saveSysA = new SaveSystem();
      saveSysA.setAccountScope("TraderAlpha");
      const authHeadersA = { Authorization: "Bearer tok-e2e-trader-alpha-12345" };
      const cloudProviderA: CloudSaveProvider = {
        async fetchSave() {
          const r = await fetch(`${apiBase}/api/save?slot=1`, { headers: authHeadersA });
          assert.equal(r.status, 200);
          return (await r.json()) as { save: SaveDataV2 | null; version: number; updatedAt: string | null };
        },
        async putSave(save, expectedVersion, idempotencyKey) {
          const r = await fetch(`${apiBase}/api/save?slot=1`, {
            method: "PUT",
            headers: {
              ...authHeadersA,
              "Content-Type": "application/json",
              "Idempotency-Key": idempotencyKey,
            },
            body: JSON.stringify({ save, expectedVersion }),
          });
          if (!r.ok) {
            throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
          }
          return (await r.json()) as { save: SaveDataV2; version: number; updatedAt: string };
        },
        async importLocalSave(save, expectedVersion, idempotencyKey) {
          return this.putSave(save, expectedVersion, idempotencyKey);
        },
      };
      saveSysA.setCloudProvider(cloudProviderA);
      await saveSysA.restoreCloudSave();

      let tcA!: TradeClient;
      let tcB!: TradeClient;

      const gwA = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {},
          onPresence: () => {},
          onChat: () => {},
          onError: () => {},
          onTradeMessage: (m) => tcA.handleServerMessage(m),
          onSaveSync: (s) => { saveSysA.applyAuthoritativeSave(s.save, s.version); },
        },
        wsFactory()
      );
      const gwB = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {},
          onPresence: () => {},
          onChat: () => {},
          onError: () => {},
          onTradeMessage: (m) => tcB.handleServerMessage(m),
        },
        wsFactory()
      );

      tcA = new TradeClient({
        account: { accessToken: async () => "tok-e2e-trader-alpha-12345" },
        currentUserId: "e2e-a",
        apiBase,
        fetchImpl: fetch,
        wsTransport: { isConnected: () => gwA.isSocketConnected, send: (m) => gwA.sendMessage(m) },
        callbacks: {
          onAuthoritativeSaveSync: (s) => { saveSysA.applyAuthoritativeSave(s.save, s.version); },
        },
      });
      tcB = new TradeClient({
        account: { accessToken: async () => "tok-e2e-trader-beta-123456" },
        currentUserId: "e2e-b",
        apiBase,
        fetchImpl: fetch,
        wsTransport: { isConnected: () => gwB.isSocketConnected, send: (m) => gwB.sendMessage(m) },
      });

      await gwA.connect("aethel-1", "town", "tok-e2e-trader-alpha-12345");
      await gwB.connect("aethel-1", "town", "tok-e2e-trader-beta-123456");
      gwA.sendPresence(makePresenceSnap("e2e-a", "TraderAlpha", 15, 1000, 1000), "town");
      gwB.sendPresence(makePresenceSnap("e2e-b", "TraderBeta", 15, 1040, 1000), "town");
      await sleep(30);

      // 1a. Mid-flight settlement DB failure rolls back cleanly without dupe or loss
      const tFail = await tcA.invite("e2e-b");
      await tcB.respond(tFail.id, true);
      await tcA.setOffer(tFail.id, [{ uid: "p3_e2e_hammer_plus5", qty: 1 }], 350);
      const sAfterOffer = await tcB.setOffer(tFail.id, [{ uid: "p3_e2e_prism_8", qty: 5 }], 200);
      await tcA.lockOffer(tFail.id, sAfterOffer.offerRevision);
      const sLocked = await tcB.lockOffer(tFail.id, sAfterOffer.offerRevision);

      failPartnerWriteOnce = true;
      await tcA.confirmTrade(tFail.id, sLocked.offerRevision);
      await assert.rejects(() => tcB.confirmTrade(tFail.id, sLocked.offerRevision));
      // Cancel failed session to refund escrow cleanly and verify 100% conservation
      await srv.tradeService.cancelTrade({ tradeId: tFail.id, actorUserId: "e2e-a", reason: "rollback_verify" });

      const recAfterRollbackA = (await repo.getSave("e2e-a", 1))!;
      const recAfterRollbackB = (await repo.getSave("e2e-b", 1))!;
      assert.equal(
        recAfterRollbackA.save.player.gold + recAfterRollbackB.save.player.gold,
        1_600,
        "Total gold conserved on mid-flight failure rollback"
      );
      assert.equal(recAfterRollbackA.save.bag.some((i) => i.uid === "p3_e2e_hammer_plus5"), true);
      assert.equal(recAfterRollbackB.save.bag.find((i) => i.defId === "mat_prism_shard")?.qty, 8);

      // 1b. Concurrent offerRevision race: lockOffer vs partner setOffer
      const tRace = await tcA.invite("e2e-b");
      await tcB.respond(tRace.id, true);
      const baseOffer = await tcA.setOffer(tRace.id, [{ uid: "p3_e2e_iron_12", qty: 4 }], 100);
      const revBeforeRace = baseOffer.offerRevision;
      await Promise.allSettled([
        tcA.lockOffer(tRace.id, revBeforeRace),
        tcB.setOffer(tRace.id, [{ uid: "p3_e2e_prism_8", qty: 3 }], 50, revBeforeRace),
      ]);
      const postRaceSnap = (await srv.tradeService.getSession(tRace.id))!;
      if (postRaceSnap.offerRevision > revBeforeRace) {
        assert.equal(
          postRaceSnap.initiator.locked,
          false,
          "Partner offer mutation unlocks initiator so mutated offer can never settle unseen"
        );
      }
      await tcA.cancelTrade(tRace.id, "end_race_test");

      // 1c. Full E2E swap + concurrent confirm idempotency + SaveSystem zero-409 subsequent save
      const tSwap = await tcA.inviteByUsername("TraderBeta");
      await tcB.respond(tSwap.id, true);
      await tcA.setOffer(
        tSwap.id,
        [
          { uid: "p3_e2e_hammer_plus5", qty: 1 },
          { uid: "p3_e2e_iron_12", qty: 7 },
        ],
        350
      );
      const swapOfferB = await tcB.setOffer(tSwap.id, [{ uid: "p3_e2e_prism_8", qty: 6 }], 200);
      await tcA.lockOffer(tSwap.id, swapOfferB.offerRevision);
      const swapLocked = await tcB.lockOffer(tSwap.id, swapOfferB.offerRevision);

      await tcA.confirmTrade(tSwap.id, swapLocked.offerRevision);
      const confirmKeyB = randomUUID();
      const [c1, c2] = await Promise.all([
        tcB.confirmTrade(tSwap.id, swapLocked.offerRevision, confirmKeyB),
        tcB.confirmTrade(tSwap.id, swapLocked.offerRevision, confirmKeyB),
      ]);
      assert.equal(c1.settled, true);
      assert.equal(c1.session.status, "completed");
      assert.equal(c2.session.status, "completed");

      const finalA = (await repo.getSave("e2e-a", 1))!;
      const finalB = (await repo.getSave("e2e-b", 1))!;
      assert.equal(finalA.save.player.gold, 850, "Alpha: 1000 - 350 + 200 = 850G");
      assert.equal(finalB.save.player.gold, 750, "Beta: 600 - 200 + 350 = 750G");
      assert.equal(finalA.save.bag.find((i) => i.defId === "mat_iron_ore")?.qty, 5);
      assert.equal(finalA.save.bag.find((i) => i.defId === "mat_prism_shard")?.qty, 6);
      const receivedHammer = finalB.save.bag.find((i) => i.defId === "wp_forge_hammer");
      assert.ok(receivedHammer, "Beta received +5 infused weapon");
      assert.equal(receivedHammer.enhanceLevel, 5);
      assert.equal(receivedHammer.infusedElement, "fire");
      assert.deepEqual(receivedHammer.bonusStats, { atk: 9, crit: 4 });
      assert.equal(finalA.save.bag.some((i) => i.defId === "wp_forge_hammer"), false, "Zero weapon duplication");

      await waitUntil(() => saveSysA.load()?.player.gold === 850);
      // Queue a client save BEFORE & AFTER authoritative sync and verify flushCloudSave succeeds with ZERO 409!
      const postTradeLocalSave = sanitizeSaveData({
        ...finalA.save,
        player: { ...finalA.save.player, xp: 45 },
      })!;
      saveSysA.save(postTradeLocalSave);
      await saveSysA.flushCloudSave();
      assert.equal((await repo.getSave("e2e-a", 1))?.save.player.xp, 45, "Subsequent cloud save succeeds with zero 409 Conflict");

      // 1d. 30s Disconnect Grace Resume & Timeout Refund
      const tDisc = await tcA.invite("e2e-b");
      await tcB.respond(tDisc.id, true);
      const discOffer = await tcA.setOffer(tDisc.id, [], 150);
      await tcA.lockOffer(tDisc.id, discOffer.offerRevision);

      // Simulate abrupt socket drop on Beta (keep session within 30s grace)
      (gwB as unknown as { socket: WebSocketLike | null }).socket?.close();
      await waitUntil(() => tcA.isPartnerDisconnected());
      nowMs += 12_000; // 12s < 30s grace
      await srv.tradeService.sweepExpiredTrades();
      assert.equal((await srv.tradeService.getSession(tDisc.id))?.status, "negotiating", "Session survives within 30s grace");

      // Beta reconnects before 30s deadline and resumes trade
      await gwB.connect("aethel-1", "town", "tok-e2e-trader-beta-123456");
      gwB.sendPresence(makePresenceSnap("e2e-b", "TraderBeta", 15, 1040, 1000), "town");
      await waitUntil(() => tcB.session?.id === tDisc.id && !tcA.isPartnerDisconnected());

      // Now drop Beta again and advance past 30s grace -> auto-expire & refund Alpha's 150G escrow!
      (gwB as unknown as { socket: WebSocketLike | null }).socket?.close();
      await sleep(40);
      nowMs += 31_000;
      await srv.tradeService.sweepExpiredTrades();
      assert.equal((await srv.tradeService.getSession(tDisc.id))?.status, "expired");
      assert.equal((await repo.getSave("e2e-a", 1))?.save.player.gold, 850, "Expired disconnect trade refunds 150G escrow");

      gwA.disconnect();
      gwB.disconnect();
    } finally {
      await srv.close();
    }

    results.push(
      "PASS · Phase 3.10 E2E Trade Anti-Dupe, Rollback, offerRevision Race, 30s Reconnect & Zero-409 SaveSync"
    );
  }

  // ===========================================================================
  // 2. E2E GUILD PERMISSIONS, CONCURRENT VAULT CAP RACE & CROSS-GUILD CHAT
  // ===========================================================================
  {
    const saves = new Map<string, PlayerSaveRecord>();
    const users = [
      ["g10-leader", "Guild10Leader"],
      ["g10-off1", "Guild10OffOne"],
      ["g10-off2", "Guild10OffTwo"],
      ["g10-vet", "Guild10Veteran"],
      ["g10-mem", "Guild10Member"],
      ["g10-rival", "RivalGuildBoss"],
    ] as const;

    for (const [uid, name] of users) {
      const s = makeBaseSave(name, 20, 25_000);
      if (uid === "g10-leader") {
        s.bag = [
          {
            ...createItemInstance("wp_eclipse_reaver", 1, 4),
            uid: "vault_race_reaver",
            bonusStats: { atk: 8 },
          },
        ];
      }
      saves.set(`${uid}:1`, { save: s, version: 1, updatedAt: new Date().toISOString() });
    }

    const repo: PlayerDataRepository = {
      async getUsername(uid) {
        return users.find(([id]) => id === uid)?.[1] ?? null;
      },
      async getSave(uid, slot) {
        const rec = saves.get(`${uid}:${slot}`);
        return rec ? { save: sanitizeSaveData(rec.save)!, version: rec.version, updatedAt: rec.updatedAt } : null;
      },
      async putSave(uid, slot, save, expectedVersion) {
        const key = `${uid}:${slot}`;
        const cur = saves.get(key);
        if ((cur?.version ?? 0) !== expectedVersion) {
          throw new PlayerDataError("Conflict", 409);
        }
        const next: PlayerSaveRecord = {
          save: sanitizeSaveData(save)!,
          version: expectedVersion + 1,
          updatedAt: new Date().toISOString(),
        };
        saves.set(key, next);
        return next;
      },
      async cleanupExpiredIdempotencyKeys() {
        return 0;
      },
    };

    const tokenMap = new Map(users.map(([uid]) => [`tok-p310-${uid}-valid-token`, uid]));
    const srv = await startCoopServer(0, "127.0.0.1", {
      repository: repo,
      accountVerifier: {
        async getUserId(tok) {
          return tokenMap.get(tok) ?? null;
        },
      },
    });

    try {
      const apiBase = `http://127.0.0.1:${srv.port}`;
      const wsUrl = `ws://127.0.0.1:${srv.port}`;
      const makeClient = (uid: string) =>
        new GuildClient({ accessToken: async () => `tok-p310-${uid}-valid-token` }, fetch, apiBase);

      const cLeader = makeClient("g10-leader");
      const cOff1 = makeClient("g10-off1");
      const cOff2 = makeClient("g10-off2");
      const cVet = makeClient("g10-vet");
      const cMem = makeClient("g10-mem");
      const cRival = makeClient("g10-rival");

      const { guild } = await cLeader.createGuild({ name: "Liên Minh Ánh Sáng", tag: "LMAS", joinMode: "open" });
      const { guild: rivalGuild } = await cRival.createGuild({ name: "Đối Thủ Hắc Ám", tag: "DTHA", joinMode: "open" });

      await cOff1.applyToGuild(guild.id);
      await cOff2.applyToGuild(guild.id);
      await cVet.applyToGuild(guild.id);
      await cMem.applyToGuild(guild.id);

      await cLeader.promoteOrDemoteMember(guild.id, "g10-off1", "officer");
      await cLeader.promoteOrDemoteMember(guild.id, "g10-off2", "officer");
      await cOff1.promoteOrDemoteMember(guild.id, "g10-vet", "veteran");

      // Strict permission enforcement
      await assert.rejects(
        () => cOff1.kickMember(guild.id, "g10-off2"),
        (e: unknown) => e instanceof GuildApiError && e.status === 403
      );
      await assert.rejects(
        () => cOff1.disbandGuild(guild.id),
        (e: unknown) => e instanceof GuildApiError && e.status === 403
      );
      await assert.rejects(
        () => cMem.updateSettings(guild.id, { motd: "Illegal" }),
        (e: unknown) => e instanceof GuildApiError && e.status === 403
      );
      await assert.rejects(
        () => cLeader.leaveGuild(guild.id),
        (e: unknown) => e instanceof GuildApiError && e.status === 409
      );

      // Deposit 1 unique weapon + 20,000G into Guild Vault
      await cLeader.depositVaultItem(guild.id, "vault_race_reaver", 1);
      await cLeader.depositVaultGold(guild.id, 20_000);

      // Concurrent item race: 5 simultaneous withdraw requests for the single unique weapon
      const itemRace = await Promise.allSettled([
        cOff1.withdrawVaultItem(guild.id, "vault_race_reaver", 1),
        cOff2.withdrawVaultItem(guild.id, "vault_race_reaver", 1),
        cOff1.withdrawVaultItem(guild.id, "vault_race_reaver", 1),
        cOff2.withdrawVaultItem(guild.id, "vault_race_reaver", 1),
        cVet.withdrawVaultItem(guild.id, "vault_race_reaver", 1),
      ]);
      const itemWinners = itemRace.filter((r) => r.status === "fulfilled");
      assert.equal(itemWinners.length, 1, "Concurrent vault item withdrawal awards unique item to exactly 1 requester");

      const totalReaversAcrossAllSaves = users.reduce((cnt, [uid]) => {
        const bag = saves.get(`${uid}:1`)?.save.bag ?? [];
        return cnt + bag.filter((it) => it.defId === "wp_eclipse_reaver").length;
      }, 0);
      assert.equal(totalReaversAcrossAllSaves, 1, "Zero item duplication under concurrent vault withdrawals");

      // Concurrent daily gold cap race: Veteran daily gold limit is 10,000G -> fire 4 × 4,000G = 16,000G concurrently
      const goldRace = await Promise.allSettled([
        cVet.withdrawVaultGold(guild.id, 4_000),
        cVet.withdrawVaultGold(guild.id, 4_000),
        cVet.withdrawVaultGold(guild.id, 4_000),
        cVet.withdrawVaultGold(guild.id, 4_000),
      ]);
      const goldWinners = goldRace.filter((r) => r.status === "fulfilled");
      assert.equal(goldWinners.length, 2, "Veteran 10,000G daily cap allows at most 2 × 4,000G concurrent withdrawals");
      assert.equal(saves.get("g10-vet:1")?.save.player.gold, 33_000);

      // Cross-guild chat isolation over WS across different maps
      const receivedOff1: string[] = [];
      const receivedRival: string[] = [];
      const wsFactory = () => () => new WebSocket(wsUrl) as unknown as WebSocketLike;

      const gwLeader = new GameGatewayClient(
        { onStatus: () => {}, onReady: () => {}, onPresence: () => {}, onChat: () => {}, onError: () => {} },
        wsFactory()
      );
      const gwOff1 = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {},
          onPresence: () => {},
          onChat: (m) => { if (m.channel === "guild") receivedOff1.push(m.text); },
          onError: () => {},
        },
        wsFactory()
      );
      const gwRival = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {},
          onPresence: () => {},
          onChat: (m) => { if (m.channel === "guild") receivedRival.push(m.text); },
          onError: () => {},
        },
        wsFactory()
      );

      await gwLeader.connect("aethel-1", "town", "tok-p310-g10-leader-valid-token");
      await gwOff1.connect("aethel-1", "volcano", "tok-p310-g10-off1-valid-token");
      await gwRival.connect("aethel-1", "town", "tok-p310-g10-rival-valid-token");
      assert.ok(rivalGuild.id);

      gwLeader.sendChat("guild", "Chiến thuật mật của LMAS!");
      await waitUntil(() => receivedOff1.length === 1);
      await sleep(40);
      assert.deepEqual(receivedOff1, ["Chiến thuật mật của LMAS!"]);
      assert.equal(receivedRival.length, 0, "Rival guild online on same map never receives LMAS guild chat");

      gwLeader.disconnect();
      gwOff1.disconnect();
      gwRival.disconnect();
    } finally {
      await srv.close();
    }

    results.push(
      "PASS · Phase 3.10 E2E Guild Role Hierarchy, Concurrent Vault Cap/Item Race & Cross-Guild Chat Isolation"
    );
  }

  // ===========================================================================
  // 3. [G] GUILD / [K] & [F] GACHA MODAL WIRING & PROGRESS 10/10 VERIFICATION
  // ===========================================================================
  {
    const mockCanvas = {
      width: 480,
      height: 270,
      addEventListener: () => {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 270 }),
      getContext: () =>
        new Proxy(
          {},
          {
            get: (_t, prop) => {
              if (prop === "canvas") return { width: 480, height: 270 };
              if (prop === "measureText") return () => ({ width: 20 });
              if (prop === "createLinearGradient" || prop === "createRadialGradient") {
                return () => ({ addColorStop: () => {} });
              }
              return () => {};
            },
            set: () => true,
          }
        ),
    } as unknown as HTMLCanvasElement;

    const modalLog: string[] = [];
    const game = new PixTelOpenWorldGame(mockCanvas, {
      onHudUpdate: () => {},
      onModalChange: (m) => modalLog.push(String(m)),
      onToast: () => {},
      onBossVictory: () => {},
    });
    game.startNewGame("prism_knight", false, "HeroP3");

    game.toggleModal("guild");
    assert.equal(game.activeModal, "guild", "[G] guild modal opens cleanly");
    game.toggleModal("guild");
    assert.equal(game.activeModal, null, "[G] guild modal closes cleanly");

    game.toggleModal("gacha");
    assert.equal(game.activeModal, "gacha", "[K] gacha modal opens cleanly");
    game.setModal(null);

    // Move player onto Town Seasonal Gacha Altar and press [F] (interactNearest)
    game.player.x = GACHA_ALTAR_POS.tx * TILE_SIZE + 8;
    game.player.y = GACHA_ALTAR_POS.ty * TILE_SIZE + 8;
    game.step(0.05);
    assert.equal(game.nearestInteractable?.kind, "gacha_altar");
    game.interactNearest();
    assert.equal(game.activeModal, "gacha", "[F] at GACHA_ALTAR_POS opens Gacha modal");
    game.setModal(null);

    const progressMd = fs.readFileSync(path.resolve("docs/PROGRESS.md"), "utf8");
    const phase3Section = progressMd.split("## Phase 3 — Trading and guilds")[1]?.split("## Phase 7")[0] ?? "";
    const checkedCount = (phase3Section.match(/^- \[x\] /gm) ?? []).length;
    const uncheckedCount = (phase3Section.match(/^- \[ \] /gm) ?? []).length;
    assert.equal(checkedCount, 10, "All 10 Phase 3 items are marked [x] in docs/PROGRESS.md");
    assert.equal(uncheckedCount, 0, "Zero unchecked Phase 3 items remain in docs/PROGRESS.md");

    results.push("PASS · Phase 3.10 [G] Guild / [K] & [F] Gacha Modal Wiring & 10/10 Progress Checklist");
  }

  return results;
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv.some((arg) => arg.includes("phase3Tests"));

if (isDirectExecution) {
  // Minimal browser-global shims when executed standalone via `npx tsx tests/phase3Tests.ts`
  const g = globalThis as Record<string, unknown>;
  g.window ??= { addEventListener: () => {}, location: { href: "http://127.0.0.1:5173" } };
  g.document ??= {
    activeElement: null,
    addEventListener: () => {},
    createElement: () => ({
      width: 32,
      height: 32,
      getContext: () =>
        new Proxy(
          {},
          {
            get: () => () => ({ addColorStop: () => {} }),
            set: () => true,
          }
        ),
    }),
  };
  const mem = new Map<string, string>();
  g.localStorage ??= {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
  };
  g.sessionStorage ??= {
    getItem: (k: string) => mem.get(`s:${k}`) ?? null,
    setItem: (k: string, v: string) => { mem.set(`s:${k}`, v); },
    removeItem: (k: string) => { mem.delete(`s:${k}`); },
  };
  runPhase3E2ESuite()
    .then((lines) => {
      for (const l of lines) console.log(l);
      console.log(`\nPhase 3 E2E Suite: ${lines.length}/${lines.length} passed.`);
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
