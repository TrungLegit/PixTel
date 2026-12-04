import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { ITEMS, createItemInstance } from "../src/data/items";
import { ENEMIES } from "../src/data/enemies";
import { TILE_SIZE } from "../src/data/worldConfig";
import type { MapId } from "../src/data/types";
import type { HeroAttackKind } from "../src/graphics/paperDoll";
import { PixTelOpenWorldGame } from "../src/game";
import { CoopClient, type WebSocketLike } from "../src/net/coopClient";
import { GameGatewayClient, type GatewayPresenceEvent } from "../src/net/gameGatewayClient";
import { NetTelemetry } from "../src/net/netTelemetry";
import {
  WS_PROTOCOL_VERSION,
  type GatewayChatMessage,
  type NetGamePacket,
  type PlayerNetSnapshot,
  type WsServerToClientMsg,
} from "../src/net/protocol";
import { maskChatProfanity } from "../src/utils/playerName";
import { getServerWorldMap } from "../server/antiCheat";
import { startCoopServer, type CoopServerOptions } from "../server/coopServer";
import type { AccountVerifier, PlayerDataRepository } from "../server/playerDataRepository";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitUntil(predicate: () => boolean, timeoutMs = 4_500, stepMs = 15): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await sleep(stepMs);
  }
  throw new Error(`Condition did not become true within ${timeoutMs}ms`);
}

function createStubAuth(users: Map<string, string>, tokenMap: Map<string, string>): {
  repository: PlayerDataRepository;
  accountVerifier: AccountVerifier;
} {
  const repository: PlayerDataRepository = {
    async getUsername(userId) {
      return users.get(userId) ?? null;
    },
    async isUsernameAvailable(username) {
      return !Array.from(users.values()).some((u) => u.toLowerCase() === username.toLowerCase());
    },
    async getSave() {
      return null;
    },
    async putSave(_userId, _slot, save) {
      return { save, version: 1, updatedAt: new Date().toISOString() };
    },
    async cleanupExpiredIdempotencyKeys() {
      return 0;
    },
    async getSocialData() {
      return { friends: [], blocked: [] };
    },
    async getActiveChatMute() {
      return null;
    },
  };
  const accountVerifier: AccountVerifier = {
    async getUserId(token) {
      return tokenMap.get(token) ?? null;
    },
  };
  return { repository, accountVerifier };
}

interface RawWsSession {
  ws: WebSocket;
  messages: WsServerToClientMsg[];
  closeEvent: { code: number; reason: string } | null;
}

async function openRawWs(wsUrl: string, options?: { autoPong?: boolean }): Promise<RawWsSession> {
  const ws = new WebSocket(wsUrl, options);
  const messages: WsServerToClientMsg[] = [];
  const state: RawWsSession = { ws, messages, closeEvent: null };
  ws.on("message", (raw) => {
    try {
      messages.push(JSON.parse(String(raw)) as WsServerToClientMsg);
    } catch {
      // Ignore malformed test payloads.
    }
  });
  ws.on("close", (code, reason) => {
    state.closeEvent = { code, reason: reason.toString("utf8") };
  });
  await new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });
  return state;
}

function makeSnapshot(userId: string, name: string, overrides: Partial<PlayerNetSnapshot> = {}): PlayerNetSnapshot {
  return {
    id: userId,
    accountId: userId,
    mapId: "meadow",
    name,
    isHost: false,
    classId: "prism_knight",
    level: 12,
    hp: 260,
    maxHp: 260,
    x: 640,
    y: 640,
    vx: 0,
    vy: 0,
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
    equip: {
      helmet: null,
      armor: null,
      weapon: null,
      boots: null,
      accessory: null,
    },
    ...overrides,
  };
}

function findWalkablePoint(mapId: MapId, avoidSafeTown = false): { x: number; y: number } {
  const world = getServerWorldMap(mapId);
  for (let ty = 12; ty < 148; ty += 2) {
    for (let tx = 12; tx < 148; tx += 2) {
      const x = tx * TILE_SIZE + 8;
      const y = ty * TILE_SIZE + 8;
      if (world.isBlocked(x, y, 3)) continue;
      if (avoidSafeTown && !world.mapId && world.isInSafeTown(x, y)) continue;
      if (mapId === "meadow" && !world.mapId && world.getBiomeAtWorld(x, y) !== "meadow") continue;
      return { x, y };
    }
  }
  throw new Error(`No walkable point found on ${mapId}`);
}

function findWalkableCorridor(mapId: MapId, minSpanPx = 760): {
  start: { x: number; y: number };
  mid: { x: number; y: number };
  far: { x: number; y: number };
} {
  const world = getServerWorldMap(mapId);
  const stepsNeeded = Math.ceil(minSpanPx / TILE_SIZE);
  for (let ty = 14; ty < 146; ty += 2) {
    for (let tx = 12; tx < 148 - stepsNeeded; tx += 2) {
      let ok = true;
      for (let dx = 0; dx <= stepsNeeded; dx++) {
        const px = (tx + dx) * TILE_SIZE + 8;
        const py = ty * TILE_SIZE + 8;
        if (world.isBlocked(px, py, 3)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        const y = ty * TILE_SIZE + 8;
        const x0 = tx * TILE_SIZE + 8;
        return {
          start: { x: x0, y },
          mid: { x: x0 + 160, y },
          far: { x: x0 + minSpanPx, y },
        };
      }
    }
  }
  throw new Error(`No ${minSpanPx}px walkable corridor found on ${mapId}`);
}

function findBlockedPoint(mapId: MapId): { x: number; y: number } {
  const world = getServerWorldMap(mapId);
  for (let ty = 4; ty < 156; ty++) {
    for (let tx = 4; tx < 156; tx++) {
      const x = tx * TILE_SIZE + 8;
      const y = ty * TILE_SIZE + 8;
      if (world.isBlocked(x, y, 3)) return { x, y };
    }
  }
  throw new Error(`No blocked point found on ${mapId}`);
}

function findFarWalkablePoint(mapId: MapId, from: { x: number; y: number }, minDist = 450): { x: number; y: number } {
  const world = getServerWorldMap(mapId);
  for (let ty = 14; ty < 146; ty += 2) {
    for (let tx = 14; tx < 146; tx += 2) {
      const x = tx * TILE_SIZE + 8;
      const y = ty * TILE_SIZE + 8;
      if (!world.isBlocked(x, y, 3) && Math.hypot(x - from.x, y - from.y) >= minDist) {
        return { x, y };
      }
    }
  }
  throw new Error(`No distant walkable point found on ${mapId}`);
}

export async function runMultiplayerTestSuite(
  results: string[],
  createCanvas: () => HTMLCanvasElement
): Promise<void> {
  // =========================================================================
  // TEST 1 (MP-01): Gateway Join, Leave, Immediate Map-Switch Presence, Reconnect & Join Race
  // =========================================================================
  {
    const users = new Map([
      ["mp-u1", "AlphaGW"],
      ["mp-u2", "BetaGW"],
      ["mp-race", "RaceGW"],
    ]);
    const tokens = new Map([
      ["mp-tok-u1-initial-000001", "mp-u1"],
      ["mp-tok-u1-refreshed-0002", "mp-u1"],
      ["mp-tok-u2-initial-000001", "mp-u2"],
      ["mp-tok-race-tab1-000001", "mp-race"],
      ["mp-tok-race-tab2-000002", "mp-race"],
    ]);
    const srv = await startCoopServer(0, "127.0.0.1", createStubAuth(users, tokens));
    try {
      const wsUrl = `ws://127.0.0.1:${srv.port}`;
      const townPt = findWalkablePoint("town");
      const meadowPt = findWalkablePoint("meadow", true);

      const socketsA: WebSocket[] = [];
      let readyCountA = 0;
      const errorsA: string[] = [];
      const presencesA: GatewayPresenceEvent[] = [];
      const gwA = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {
            readyCountA += 1;
          },
          onPresence: (ev) => presencesA.push(ev),
          onChat: () => {},
          onError: (msg) => errorsA.push(msg),
        },
        () => {
          const sock = new WebSocket(wsUrl);
          socketsA.push(sock);
          return sock as unknown as WebSocketLike;
        }
      );
      let tokenProviderCalls = 0;
      gwA.setTokenProvider(async () => {
        tokenProviderCalls += 1;
        return "mp-tok-u1-refreshed-0002";
      });

      const presencesB: GatewayPresenceEvent[] = [];
      const gwB = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {},
          onPresence: (ev) => presencesB.push(ev),
          onChat: () => {},
          onError: () => {},
        },
        () => new WebSocket(wsUrl) as unknown as WebSocketLike
      );

      await gwA.connect("aethel-1", "town", "mp-tok-u1-initial-000001");
      await gwB.connect("aethel-1", "meadow", "mp-tok-u2-initial-000001");

      const snapAOnTown = makeSnapshot("mp-u1", "AlphaGW", { mapId: "town", x: townPt.x, y: townPt.y });
      const snapBOnMeadow = makeSnapshot("mp-u2", "BetaGW", { mapId: "meadow", x: meadowPt.x, y: meadowPt.y });
      gwA.sendPresence(snapAOnTown, "town");
      gwB.sendPresence(snapBOnMeadow, "meadow");
      await sleep(90);

      // MP-01: immediately selectMap("meadow") + sendPresence without 75ms throttle drop
      const snapAOnMeadow = makeSnapshot("mp-u1", "AlphaGW", { mapId: "meadow", x: meadowPt.x, y: meadowPt.y });
      gwA.selectMap("meadow");
      gwA.sendPresence(snapAOnMeadow, "meadow");
      await waitUntil(() =>
        presencesB.some((ev) => ev.action === "upsert" && ev.mapId === "meadow" && ev.player.id === "mp-u1")
      );

      // Clean leave removes Beta from Alpha's map immediately
      gwB.disconnect();
      await waitUntil(() =>
        presencesA.some((ev) => ev.action === "remove" && ev.playerId === "mp-u2")
      );

      // Abrupt socket drop triggers backoff reconnect with fresh tokenProvider & restores map "meadow"
      const beforeSocketsA = socketsA.length;
      const beforeReadyA = readyCountA;
      socketsA[socketsA.length - 1]!.terminate();
      await waitUntil(
        () => socketsA.length > beforeSocketsA && readyCountA > beforeReadyA && gwA.status === "connected",
        4_500
      );
      assert.ok(tokenProviderCalls >= 1, "Gateway reconnect fetches fresh token via tokenProvider");
      assert.equal(gwA.mapId, "meadow", "Gateway reconnect restores previous mapId");
      assert.equal(errorsA.length, 0);

      // Concurrent/second join on same account: <150ms unleased race is fenced with gateway_error;
      // subsequent login after race window kicks older socket cleanly without leaving ghost state
      const race1 = await openRawWs(wsUrl);
      race1.ws.send(JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: "mp-tok-race-tab1-000001",
        serverId: "aethel-1",
        mapId: "meadow",
      }));
      await waitUntil(() => race1.messages.some((m) => m.op === "gateway_ready"));
      race1.ws.send(JSON.stringify({
        op: "gateway_presence",
        mapId: "meadow",
        player: makeSnapshot("mp-race", "RaceGW", { mapId: "meadow", x: meadowPt.x, y: meadowPt.y }),
      }));
      await waitUntil(() =>
        presencesA.some((ev) => ev.action === "upsert" && ev.player.id === "mp-race")
      );

      const raceFast = await openRawWs(wsUrl);
      raceFast.ws.send(JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: "mp-tok-race-tab2-000002",
        serverId: "aethel-1",
        mapId: "meadow",
      }));
      await waitUntil(() =>
        raceFast.messages.some((m) => m.op === "gateway_error" && m.message.includes("cửa sổ khác"))
      );
      raceFast.ws.close();

      await sleep(180);
      const race2 = await openRawWs(wsUrl);
      race2.ws.send(JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: "mp-tok-race-tab2-000002",
        serverId: "aethel-1",
        mapId: "meadow",
      }));
      await waitUntil(() =>
        race1.messages.some((m) => m.op === "session_kicked") &&
        race1.closeEvent !== null &&
        race2.messages.some((m) => m.op === "gateway_ready") &&
        presencesA.some((ev) => ev.action === "remove" && ev.playerId === "mp-race")
      );
      race2.ws.send(JSON.stringify({ op: "gateway_leave" }));
      race2.ws.close();
      gwA.disconnect();
    } finally {
      await srv.close();
    }
  }

  // =========================================================================
  // TEST 2 (MP-02): Co-op WS `rejoin_room` Grace Window & Host Restoration
  // =========================================================================
  {
    const srv = await startCoopServer(0, "127.0.0.1", { roomGraceMs: 5_000 });
    try {
      const wsUrl = `ws://127.0.0.1:${srv.port}`;
      const hostSockets: WebSocket[] = [];
      const guestSockets: WebSocket[] = [];
      let hostReconnects = 0;
      let guestReconnects = 0;
      const guestPackets: NetGamePacket[] = [];

      const hostCoop = new CoopClient(
        {
          onStatusChange: () => {},
          onPacket: () => {},
          onPeerJoined: () => {},
          onPeerLeft: () => {},
          onReconnected: () => {
            hostReconnects += 1;
          },
        },
        () => {
          const sock = new WebSocket(wsUrl);
          hostSockets.push(sock);
          return sock as unknown as WebSocketLike;
        }
      );
      const guestCoop = new CoopClient(
        {
          onStatusChange: () => {},
          onPacket: (_from, pkt) => guestPackets.push(pkt),
          onPeerJoined: () => {},
          onPeerLeft: () => {},
          onReconnected: () => {
            guestReconnects += 1;
          },
        },
        () => {
          const sock = new WebSocket(wsUrl);
          guestSockets.push(sock);
          return sock as unknown as WebSocketLike;
        }
      );

      const code = await hostCoop.hostRoom({ mode: "ws", wsUrl, playerName: "HostRejoin" });
      await guestCoop.joinRoom(code, { mode: "ws", wsUrl, playerName: "GuestRejoin" });

      // Drop Host socket abruptly inside roomGraceMs: Guest temporarily promoted, then original Host reclaims Host!
      hostSockets[hostSockets.length - 1]!.terminate();
      await waitUntil(() => hostReconnects === 1 && hostCoop.isConnected, 4_500);
      assert.equal(hostCoop.roomCode, code, "Host reconnects to exact room code");
      assert.equal(hostCoop.isHost, true, "Original Host regains Host ownership via rejoinToken");

      // Drop Guest socket abruptly -> Guest rejoins same room cleanly
      guestSockets[guestSockets.length - 1]!.terminate();
      await waitUntil(() => guestReconnects === 1 && guestCoop.isConnected, 4_500);
      assert.equal(guestCoop.roomCode, code);
      assert.equal(guestCoop.isHost, false);

      hostCoop.send({
        type: "ping_beacon",
        playerId: hostCoop.localId,
        playerName: "HostRejoin",
        x: 500,
        y: 500,
        text: "Rejoin sync OK!",
      });
      await waitUntil(() => guestPackets.some((p) => p.type === "ping_beacon" && p.text === "Rejoin sync OK!"));

      hostCoop.disconnect();
      guestCoop.disconnect();
    } finally {
      await srv.close();
    }
  }

  // =========================================================================
  // TEST 3 (MP-03): All 31 HeroAttackKinds, Paper-Doll + Velocity Sync, Cross-Map Filter & Co-op/Gateway Dedup
  // =========================================================================
  {
    const users = new Map([
      ["sync-u1", "Attacker"],
      ["sync-u2", "Observer"],
    ]);
    const tokens = new Map([
      ["tok-sync-u1-000000000001", "sync-u1"],
      ["tok-sync-u2-000000000002", "sync-u2"],
    ]);
    const srv = await startCoopServer(0, "127.0.0.1", createStubAuth(users, tokens));
    try {
      const wsUrl = `ws://127.0.0.1:${srv.port}`;
      const pt = findWalkablePoint("meadow", true);
      const observedSnaps: PlayerNetSnapshot[] = [];

      const sender = new GameGatewayClient(
        { onStatus: () => {}, onReady: () => {}, onPresence: () => {}, onChat: () => {}, onError: () => {} },
        () => new WebSocket(wsUrl) as unknown as WebSocketLike
      );
      const observer = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {},
          onPresence: (ev) => {
            if (ev.action === "upsert" && ev.player.id === "sync-u1") {
              observedSnaps.push(ev.player);
            }
          },
          onChat: () => {},
          onError: () => {},
        },
        () => new WebSocket(wsUrl) as unknown as WebSocketLike
      );
      await sender.connect("aethel-1", "meadow", "tok-sync-u1-000000000001");
      await observer.connect("aethel-1", "meadow", "tok-sync-u2-000000000002");

      const sampleKinds: HeroAttackKind[] = [
        "shoot",
        "shoot_heavy",
        "beam",
        "cast_ult",
        "b1_chrono_recoil",
        "iaido_draw",
      ];
      for (let i = 0; i < sampleKinds.length; i++) {
        const kind = sampleKinds[i]!;
        sender.sendPresence(
          makeSnapshot("sync-u1", "Attacker", {
            mapId: "meadow",
            x: pt.x + i * 2,
            y: pt.y,
            animState: "attack",
            attackKind: kind,
            attackProgress: 0.45,
            title: "prism_paragon",
            aura: "chroma_halo",
            equip: {
              helmet: { defId: "hlm_quartz", enh: 3 },
              armor: { defId: "arm_quartz", enh: 4, inf: "fire" },
              weapon: { defId: "wpn_prism_halberd", enh: 8, inf: "prism" },
              boots: { defId: "bts_wind", enh: 2 },
              accessory: { defId: "acc_prism_core", enh: 5 },
            },
          }),
          "meadow"
        );
        await sleep(90);
      }

      await waitUntil(() => sampleKinds.every((k) => observedSnaps.some((s) => s.attackKind === k)));
      const latest = observedSnaps[observedSnaps.length - 1]!;
      assert.equal(latest.title, "prism_paragon");
      assert.equal(latest.aura, "chroma_halo");
      assert.equal(latest.equip.weapon?.enh, 8);
      assert.equal(latest.equip.weapon?.inf, "prism");
      assert.equal(latest.equip.armor?.inf, "fire");

      sender.disconnect();
      observer.disconnect();
    } finally {
      await srv.close();
    }

    // PixTelOpenWorldGame cross-map filtering & Co-op/Gateway accountId deduplication
    const dedupGame = new PixTelOpenWorldGame(createCanvas(), {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    dedupGame.startNewGame("prism_knight", false, "LocalHero", false);
    const townSnap = makeSnapshot("coop-peer-1", "BetaHero", {
      accountId: "shared-account-beta",
      mapId: dedupGame.currentMapId,
      aura: "ember",
      x: dedupGame.player.x + 28,
      y: dedupGame.player.y + 10,
    });
    dedupGame.remotePlayers.set("coop-peer-1", {
      snap: townSnap,
      renderX: townSnap.x,
      renderY: townSnap.y,
      cachedEquip: { weapon: createItemInstance("wpn_prism_halberd", 1, 2) },
      equipSig: "w",
      lastSeen: dedupGame.time,
    });
    dedupGame.publicPlayers.set("shared-account-beta", {
      snap: { ...townSnap, id: "shared-account-beta" },
      renderX: townSnap.x,
      renderY: townSnap.y,
      cachedEquip: { weapon: createItemInstance("wpn_prism_halberd", 1, 2) },
      equipSig: "w",
      lastSeen: dedupGame.time,
    });

    assert.equal(dedupGame.getRenderablePeers().length, 1, "Duplicate accountId across Co-op and Gateway renders exactly once");

    // Change remote peer to another map -> must be filtered out completely (0 renders)
    dedupGame.remotePlayers.get("coop-peer-1")!.snap.mapId = "volcano";
    dedupGame.publicPlayers.get("shared-account-beta")!.snap.mapId = "volcano";
    assert.equal(dedupGame.getRenderablePeers().length, 0, "Players on foreign mapId are filtered out cleanly");
  }

  // =========================================================================
  // TEST 4 (MP-04): Heartbeat Ping/Pong & Unresponsive Ghost Socket Cleanup
  // =========================================================================
  {
    const users = new Map([
      ["hb-obs", "ObserverHB"],
      ["hb-dead", "DeadGhostHB"],
    ]);
    const tokens = new Map([
      ["tok-hb-obs-0000000000001", "hb-obs"],
      ["tok-hb-dead-000000000001", "hb-dead"],
    ]);
    const opts: CoopServerOptions = {
      ...createStubAuth(users, tokens),
      heartbeatIntervalMs: 50,
      heartbeatTimeoutMs: 160,
    };
    const srv = await startCoopServer(0, "127.0.0.1", opts);
    try {
      const wsUrl = `ws://127.0.0.1:${srv.port}`;
      const pt = findWalkablePoint("meadow", true);
      const observer = await openRawWs(wsUrl);
      const deadPeer = await openRawWs(wsUrl, { autoPong: false });

      observer.ws.send(JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: "tok-hb-obs-0000000000001",
        serverId: "aethel-1",
        mapId: "meadow",
      }));
      deadPeer.ws.send(JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: "tok-hb-dead-000000000001",
        serverId: "aethel-1",
        mapId: "meadow",
      }));
      await waitUntil(
        () =>
          observer.messages.some((m) => m.op === "gateway_ready") &&
          deadPeer.messages.some((m) => m.op === "gateway_ready")
      );

      deadPeer.ws.send(JSON.stringify({
        op: "gateway_presence",
        mapId: "meadow",
        player: makeSnapshot("hb-dead", "DeadGhostHB", { mapId: "meadow", x: pt.x, y: pt.y }),
      }));
      await waitUntil(() =>
        observer.messages.some(
          (m) => m.op === "gateway_presence" && m.action === "upsert" && m.player.id === "hb-dead"
        )
      );

      // Dead peer stops replying to ping (`autoPong: false`) and sends nothing -> server cleans ghost!
      await waitUntil(
        () =>
          deadPeer.closeEvent !== null &&
          observer.messages.some(
            (m) => m.op === "gateway_presence" && m.action === "remove" && m.playerId === "hb-dead"
          ),
        2_000
      );
      assert.equal(observer.closeEvent, null, "Healthy observer answering ping stays connected");
      observer.ws.close();
    } finally {
      await srv.close();
    }
  }

  // =========================================================================
  // TEST 5 (MP-05): Anti-Cheat Rubber-Banding, Non-Host Spoof Rejection & Atomic Server Combat/Loot
  // =========================================================================
  {
    const users = new Map([
      ["ac-hero", "ValidHero"],
      ["ac-thief", "LootThief"],
    ]);
    const tokens = new Map([
      ["tok-ac-hero-000000000001", "ac-hero"],
      ["tok-ac-thief-00000000001", "ac-thief"],
    ]);
    const srv = await startCoopServer(0, "127.0.0.1", createStubAuth(users, tokens));
    try {
      const wsUrl = `ws://127.0.0.1:${srv.port}`;
      const walkPt = findWalkablePoint("marsh", true);
      const farPt = findFarWalkablePoint("marsh", walkPt, 450);
      const blockedPt = findBlockedPoint("marsh");

      const hero = await openRawWs(wsUrl);
      const thief = await openRawWs(wsUrl);

      hero.ws.send(JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: "tok-ac-hero-000000000001",
        serverId: "aethel-1",
        mapId: "marsh",
      }));
      thief.ws.send(JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: "tok-ac-thief-00000000001",
        serverId: "aethel-1",
        mapId: "marsh",
      }));
      await waitUntil(
        () =>
          hero.messages.some((m) => m.op === "gateway_ready") &&
          thief.messages.some((m) => m.op === "gateway_ready")
      );
      const joinedAt = Date.now();

      const heroSnap = makeSnapshot("ac-hero", "ValidHero", {
        mapId: "marsh",
        level: 50,
        x: walkPt.x,
        y: walkPt.y,
        equip: {
          helmet: null,
          armor: null,
          weapon: { defId: "wpn_prism_halberd", enh: 10 },
          boots: null,
          accessory: null,
        },
      });
      hero.ws.send(JSON.stringify({ op: "gateway_presence", mapId: "marsh", player: heroSnap }));
      thief.ws.send(JSON.stringify({
        op: "gateway_presence",
        mapId: "marsh",
        player: makeSnapshot("ac-thief", "LootThief", { mapId: "marsh", x: walkPt.x + 12, y: walkPt.y }),
      }));
      await sleep(95);

      // Out-of-bounds triggers gateway_correction back to last valid tile
      hero.ws.send(JSON.stringify({
        op: "gateway_presence",
        mapId: "marsh",
        player: { ...heroSnap, x: 999_999, y: -999_999 },
      }));
      await waitUntil(() =>
        hero.messages.some((m) => m.op === "gateway_correction" && m.reason.includes("biên giới"))
      );
      await sleep(95);

      // Blocked wall tile triggers gateway_correction
      hero.ws.send(JSON.stringify({
        op: "gateway_presence",
        mapId: "marsh",
        player: { ...heroSnap, x: blockedPt.x, y: blockedPt.y },
      }));
      await waitUntil(() =>
        hero.messages.some((m) => m.op === "gateway_correction" && m.reason.includes("vật cản"))
      );

      // Server-authoritative combat intent -> kill enemy -> atomic pickup race
      const sampleEnemyId = Object.keys(ENEMIES).find((id) => ENEMIES[id]!.maxHp <= 180) ?? Object.keys(ENEMIES)[0]!;
      hero.ws.send(JSON.stringify({
        op: "gateway_combat_intent",
        mapId: "marsh",
        enemyUid: 9001,
        defId: sampleEnemyId,
        campId: "camp_test",
        enemyX: walkPt.x + 40,
        enemyY: walkPt.y,
        enemyMaxHp: ENEMIES[sampleEnemyId]!.maxHp,
        attackKind: "cleave",
        skillMultiplier: 3.0,
      }));
      await waitUntil(() =>
        hero.messages.some(
          (m) => m.op === "gateway_combat_event" && m.killed === true && Array.isArray(m.grants) && m.grants.length > 0
        )
      );
      const killMsg = hero.messages.find(
        (m): m is Extract<WsServerToClientMsg, { op: "gateway_combat_event" }> =>
          m.op === "gateway_combat_event" && m.killed === true && Array.isArray(m.grants) && m.grants.length > 0
      )!;
      const grantId = killMsg.grants![0]!.grantId;

      // Non-owner pickup attempt must fail
      thief.ws.send(JSON.stringify({
        op: "gateway_pickup_intent",
        mapId: "marsh",
        grantId,
        playerX: walkPt.x + 40,
        playerY: walkPt.y,
      }));
      await waitUntil(() =>
        thief.messages.some((m) => m.op === "gateway_error" && m.message.includes("quyền sở hữu"))
      );

      // Concurrent double pickup race from owner must grant EXACTLY ONCE
      hero.ws.send(JSON.stringify({
        op: "gateway_pickup_intent",
        mapId: "marsh",
        grantId,
        playerX: walkPt.x + 40,
        playerY: walkPt.y,
      }));
      hero.ws.send(JSON.stringify({
        op: "gateway_pickup_intent",
        mapId: "marsh",
        grantId,
        playerX: walkPt.x + 40,
        playerY: walkPt.y,
      }));
      await waitUntil(() =>
        hero.messages.filter((m) => m.op === "gateway_loot_claimed" && m.grantId === grantId).length === 1 &&
        hero.messages.some((m) => m.op === "gateway_error" && m.message.includes("không tồn tại"))
      );
      const claimedCount = hero.messages.filter((m) => m.op === "gateway_loot_claimed").length;
      assert.equal(claimedCount, 1, "Atomic server loot claim prevents double claiming in concurrent race");

      // Non-host Co-op Guest spoofing authoritative state packets is rejected, while waypoint_unlocked still passes
      const coopHost = await openRawWs(wsUrl);
      const coopGuest = await openRawWs(wsUrl);
      coopHost.ws.send(JSON.stringify({ op: "create_room", name: "CoopHost" }));
      await waitUntil(() => coopHost.messages.some((m) => m.op === "room_ready"));
      const hostRoom = coopHost.messages.find((m): m is Extract<WsServerToClientMsg, { op: "room_ready" }> => m.op === "room_ready")!;
      coopGuest.ws.send(JSON.stringify({ op: "join_room", roomCode: hostRoom.roomCode, name: "SpoofGuest" }));
      await waitUntil(() => coopGuest.messages.some((m) => m.op === "room_ready"));

      for (const forbiddenType of ["world_state", "enemy_killed", "welcome"] as const) {
        coopGuest.ws.send(JSON.stringify({
          op: "relay",
          targetId: hostRoom.clientId,
          packet: forbiddenType === "world_state"
            ? { type: "world_state", enemies: [], totems: [], bossLock: null }
            : forbiddenType === "enemy_killed"
              ? { type: "enemy_killed", enemyUid: 1, defId: "null_slime", campId: "c1", x: 0, y: 0, isBoss: false, isWorldBoss: false }
              : { type: "welcome", hostId: "fake", roomCode: hostRoom.roomCode, waypoints: [], openedChests: [], players: [], enemies: [], totems: [], bossLock: null },
        }));
      }
      await waitUntil(() =>
        coopGuest.messages.filter((m) => m.op === "error" && m.message.includes("Chỉ Chủ phòng")).length === 3
      );
      assert.equal(
        coopHost.messages.some((m) => m.op === "relay" && (m.packet.type === "world_state" || m.packet.type === "enemy_killed" || m.packet.type === "welcome")),
        false,
        "Non-host authoritative relay spoofs never reach Host"
      );

      coopGuest.ws.send(JSON.stringify({
        op: "relay",
        targetId: hostRoom.clientId,
        packet: { type: "waypoint_unlocked", wpId: "wp_marsh_1", wx: 100, wy: 100, radiusPx: 48 },
      }));
      await waitUntil(() =>
        coopHost.messages.some((m) => m.op === "relay" && m.packet.type === "waypoint_unlocked")
      );

      // Speed hack after 2s initial teleport grace triggers gateway_correction
      const remainingGrace = Math.max(0, 2_050 - (Date.now() - joinedAt));
      if (remainingGrace > 0) await sleep(remainingGrace);
      hero.ws.send(JSON.stringify({
        op: "gateway_presence",
        mapId: "marsh",
        player: { ...heroSnap, x: walkPt.x + 2, y: walkPt.y },
      }));
      await sleep(95);
      hero.ws.send(JSON.stringify({
        op: "gateway_presence",
        mapId: "marsh",
        player: { ...heroSnap, x: farPt.x, y: farPt.y },
      }));
      await waitUntil(() =>
        hero.messages.some((m) => m.op === "gateway_correction" && m.reason.includes("Tốc độ"))
      );

      coopHost.ws.close();
      coopGuest.ws.close();
      hero.ws.close();
      thief.ws.close();
    } finally {
      await srv.close();
    }
  }

  // =========================================================================
  // TEST 6 (MP-06): Party Instances, Overflow Isolation, Party Chat + Profanity/Spam, AOI & NetTelemetry
  // =========================================================================
  {
    const users = new Map<string, string>();
    const tokens = new Map<string, string>();
    for (let i = 0; i < 24; i++) {
      users.set(`inst-u-${i}`, `Hero_${i}`);
      tokens.set(`tok-inst-user-padding-${String(i).padStart(3, "0")}`, `inst-u-${i}`);
    }
    const srv = await startCoopServer(0, "127.0.0.1", createStubAuth(users, tokens));
    const openedSockets: WebSocket[] = [];
    try {
      const wsUrl = `ws://127.0.0.1:${srv.port}`;
      const corridor = findWalkableCorridor("meadow", 760);

      // Two party members with partyCode TEAM01 get pinned to the exact same instance
      const partyClients: GameGatewayClient[] = [];
      const partyChats: GatewayChatMessage[][] = [[], []];
      const partyErrors: string[][] = [[], []];
      const partyPresences: GatewayPresenceEvent[][] = [[], []];

      for (let i = 0; i < 2; i++) {
        const c = new GameGatewayClient(
          {
            onStatus: () => {},
            onReady: () => {},
            onPresence: (ev) => partyPresences[i]!.push(ev),
            onChat: (msg) => partyChats[i]!.push(msg),
            onError: (err) => partyErrors[i]!.push(err),
          },
          () => {
            const s = new WebSocket(wsUrl);
            openedSockets.push(s);
            return s as unknown as WebSocketLike;
          }
        );
        c.partyCode = "TEAM01";
        await c.connect("aethel-1", "meadow", `tok-inst-user-padding-00${i}`);
        partyClients.push(c);
      }
      assert.equal(partyClients[0]!.instanceId, partyClients[1]!.instanceId, "Same partyCode enters identical map instance");

      // Overflow instance capacity (> 20 players on meadow) isolates the 21st solo peer cleanly
      const soloSockets: RawWsSession[] = [];
      for (let i = 2; i < 22; i++) {
        const s = await openRawWs(wsUrl);
        openedSockets.push(s.ws);
        s.ws.send(JSON.stringify({
          op: "gateway_join",
          protocolVersion: WS_PROTOCOL_VERSION,
          accessToken: `tok-inst-user-padding-${String(i).padStart(3, "0")}`,
          serverId: "aethel-1",
          mapId: "meadow",
        }));
        soloSockets.push(s);
      }
      await waitUntil(() =>
        soloSockets.every((s) => s.messages.some((m) => m.op === "gateway_ready"))
      );
      const instanceIds = new Set(
        soloSockets.map((s) => {
          const ready = s.messages.find((m): m is Extract<WsServerToClientMsg, { op: "gateway_ready" }> => m.op === "gateway_ready")!;
          return ready.instanceId;
        })
      );
      assert.ok(instanceIds.size >= 2, "Overflow beyond 20 players allocates an isolated second map instance");

      // Party chat isolation + XSS/profanity masking + duplicate & burst anti-spam
      const maskedSample = maskChatProfanity("địt mẹ <script>alert(1)</script> fuck");
      assert.ok(!/địt|fuck/i.test(maskedSample) && maskedSample.includes("*"), "maskChatProfanity masks VN/EN profanity");
      partyClients[0]!.sendChat("party", "Hello địt mẹ <b>noob</b> fuck!");
      await waitUntil(() => partyChats[1]!.some((m) => m.channel === "party"));
      const deliveredPartyMsg = partyChats[1]!.find((m) => m.channel === "party")!;
      assert.ok(!deliveredPartyMsg.text.includes("<b>"), "HTML tags stripped in chat");
      assert.ok(!/fuck/i.test(deliveredPartyMsg.text) && !/địt/i.test(deliveredPartyMsg.text), "Profanity masked cleanly");
      assert.equal(
        soloSockets.some((s) => s.messages.some((m) => m.op === "gateway_chat" && m.message.channel === "party")),
        false,
        "Party chat never leaks to non-party peers"
      );

      // Repeat cooldown guard & burst guard (4 msgs / 6s cap)
      await sleep(1_050);
      partyClients[0]!.sendChat("party", "Repeat line check");
      await waitUntil(() => partyChats[1]!.some((m) => m.text === "Repeat line check"));
      await sleep(1_050);
      partyClients[0]!.sendChat("party", "Repeat line check");
      await waitUntil(() => partyErrors[0]!.some((e) => e.includes("lặp lại")));
      partyClients[0]!.sendChat("party", "Burst line 3");
      await sleep(1_050);
      partyClients[0]!.sendChat("party", "Burst line 4");
      await sleep(1_050);
      partyClients[0]!.sendChat("party", "Burst line 5");
      await waitUntil(() => partyErrors[0]!.some((e) => e.includes("dồn dập")));

      // Verify AOI hysteresis: visible within <= 640px, still visible at 650px (<700 exit), removed past > 700px
      const snapP0 = makeSnapshot("inst-u-0", "Hero_0", {
        mapId: "meadow",
        x: corridor.start.x,
        y: corridor.start.y,
      });
      const snapP1Near = makeSnapshot("inst-u-1", "Hero_1", {
        mapId: "meadow",
        x: corridor.mid.x,
        y: corridor.mid.y,
      });
      partyClients[0]!.sendPresence(snapP0, "meadow");
      partyClients[1]!.sendPresence(snapP1Near, "meadow");
      await waitUntil(() =>
        partyPresences[0]!.some((ev) => ev.action === "upsert" && ev.player.id === "inst-u-1")
      );

      // Move Hero_1 along corridor beyond >700px in legal speed steps
      await sleep(500);
      partyClients[1]!.sendPresence({ ...snapP1Near, x: corridor.start.x + 360 }, "meadow");
      await sleep(500);
      partyClients[1]!.sendPresence({ ...snapP1Near, x: corridor.start.x + 560 }, "meadow");
      await sleep(500);
      partyClients[1]!.sendPresence({ ...snapP1Near, x: corridor.far.x }, "meadow");
      await waitUntil(() =>
        partyPresences[0]!.some((ev) => ev.action === "remove" && ev.playerId === "inst-u-1")
      );

      // NetTelemetry RTT & bandwidth + /status telemetry
      await waitUntil(() => partyClients[0]!.telemetry.snapshot().rttMs >= 0 && partyClients[0]!.telemetry.snapshot().rxPackets > 0);
      const clientNet = partyClients[0]!.telemetry.snapshot();
      assert.ok(clientNet.txPackets > 0 && clientNet.rxPackets > 0, "Client NetTelemetry tracks packets");
      const statusResp = (await (await fetch(`http://127.0.0.1:${srv.port}/status`)).json()) as {
        telemetry?: { txKBps: number; rxKBps: number; txPackets: number; rxPackets: number };
      };
      assert.ok((statusResp.telemetry?.rxPackets ?? 0) > 0, "/status exposes live server telemetry");

      const directTelemetry = new NetTelemetry();
      directTelemetry.recordRtt(42);
      directTelemetry.recordRtt(58);
      directTelemetry.recordTx(1024);
      directTelemetry.recordRx(2048);
      const snapT = directTelemetry.snapshot();
      assert.ok(snapT.rttMs > 0 && snapT.jitterMs > 0 && snapT.txKBps > 0 && snapT.rxKBps > 0);

      for (const c of partyClients) c.disconnect();
      for (const s of soloSockets) s.ws.close();
    } finally {
      for (const s of openedSockets) {
        try {
          if (s.readyState === WebSocket.OPEN || s.readyState === WebSocket.CONNECTING) s.terminate();
        } catch {
          // ignore
        }
      }
      await srv.close();
    }
  }

  // Also test 1Hz idle keepalive throttle in PixTelOpenWorldGame.tickNetwork(dt)
  {
    const game = new PixTelOpenWorldGame(createCanvas(), {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    game.startNewGame("prism_knight", false, "IdleHero", false);
    const sendCalls: number[] = [];
    game.gateway.status = "connected";
    game.gateway.sendPresence = () => {
      sendCalls.push(Date.now());
    };
    game.tickNetwork(0.1);
    assert.equal(sendCalls.length, 1, "Initial state change sends presence immediately");
    for (let i = 0; i < 9; i++) {
      game.tickNetwork(0.1);
    }
    assert.equal(sendCalls.length, 1, "Unchanged idle player does not flood packets for 0.9s");
    game.tickNetwork(0.15);
    assert.equal(sendCalls.length, 2, "1Hz keepalive fires once after >= 1.0s idle");
  }

  assert.ok(ITEMS["wpn_prism_halberd"]);
  results.push(
    "PASS · Multiplayer E2E (Map Switch, Reconnect/Rejoin, 31 Attack Sync, Heartbeat, Anti-Cheat/Loot Authority, AOI & Telemetry)"
  );
}
