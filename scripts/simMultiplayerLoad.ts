import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { ENEMIES } from "../src/data/enemies";
import type { MapId } from "../src/data/types";
import { TILE_SIZE } from "../src/data/worldConfig";
import { CoopClient, type WebSocketLike } from "../src/net/coopClient";
import { GameGatewayClient, type GatewayPresenceEvent } from "../src/net/gameGatewayClient";
import {
  WS_PROTOCOL_VERSION,
  type GatewayChatMessage,
  type PlayerNetSnapshot,
  type WsServerToClientMsg,
} from "../src/net/protocol";
import { getServerWorldMap } from "../server/antiCheat";
import { startCoopServer, type CoopServerOptions } from "../server/coopServer";
import type { AccountVerifier, PlayerDataRepository } from "../server/playerDataRepository";

const CLIENT_COUNT = 12;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitUntil(predicate: () => boolean, timeoutMs = 8_000, stepMs = 20): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await sleep(stepMs);
  }
  throw new Error(`Condition did not settle within ${timeoutMs}ms`);
}

function createSimAuth(count: number): {
  repository: PlayerDataRepository;
  accountVerifier: AccountVerifier;
  users: Array<{ userId: string; username: string; token: string; partyCode: string }>;
} {
  const usernames = new Map<string, string>();
  const tokens = new Map<string, string>();
  const users: Array<{ userId: string; username: string; token: string; partyCode: string }> = [];

  for (let i = 0; i < count; i++) {
    const userId = `sim-user-${i}`;
    const username = `SimHero_${String(i + 1).padStart(2, "0")}`;
    const token = `sim-token-${String(i).padStart(2, "0")}-abcdef012345`;
    const refreshed = `sim-token-${String(i).padStart(2, "0")}-refresh98765`;
    const partyCode = i < 4 ? "ALPHA1" : i < 8 ? "BRAVO2" : "";
    usernames.set(userId, username);
    tokens.set(token, userId);
    tokens.set(refreshed, userId);
    users.push({ userId, username, token, partyCode });
  }

  const repository: PlayerDataRepository = {
    async getUsername(userId) {
      return usernames.get(userId) ?? null;
    },
    async isUsernameAvailable(username) {
      return !Array.from(usernames.values()).some((u) => u.toLowerCase() === username.toLowerCase());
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
      return tokens.get(token) ?? null;
    },
  };
  return { repository, accountVerifier, users };
}

function isAreaWalkable(mapId: MapId, cx: number, cy: number, radiusPx = 40): boolean {
  const world = getServerWorldMap(mapId);
  for (let dy = -radiusPx; dy <= radiusPx; dy += TILE_SIZE) {
    for (let dx = -radiusPx; dx <= radiusPx; dx += TILE_SIZE) {
      if (world.isBlocked(cx + dx, cy + dy, 3)) return false;
    }
  }
  return true;
}

function findTwoFarClusters(mapId: MapId, minGapPx = 820): {
  east: { x: number; y: number };
  west: { x: number; y: number };
} {
  const candidates: Array<{ x: number; y: number }> = [];
  for (let ty = 14; ty < 144; ty += 6) {
    for (let tx = 14; tx < 144; tx += 6) {
      const x = tx * TILE_SIZE + 8;
      const y = ty * TILE_SIZE + 8;
      if (isAreaWalkable(mapId, x, y, 42)) {
        candidates.push({ x, y });
      }
    }
  }
  for (const a of candidates) {
    for (const b of candidates) {
      if (Math.hypot(a.x - b.x, a.y - b.y) >= minGapPx) {
        return { east: a, west: b };
      }
    }
  }
  throw new Error(`Could not find two walkable clusters >= ${minGapPx}px apart on ${mapId}`);
}

function makeSimSnap(
  userId: string,
  name: string,
  mapId: MapId,
  x: number,
  y: number,
  overrides: Partial<PlayerNetSnapshot> = {}
): PlayerNetSnapshot {
  return {
    id: userId,
    accountId: userId,
    mapId,
    name,
    isHost: false,
    classId: "prism_knight",
    level: 40,
    hp: 420,
    maxHp: 420,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 1,
    facingDir: "right",
    aimAngle: 0,
    downed: false,
    animState: "run",
    attackKind: "cleave",
    attackProgress: 0,
    shieldGuard: false,
    aegisActive: false,
    buffActive: false,
    chargePct: 0,
    walkTime: 0,
    equip: {
      helmet: null,
      armor: null,
      weapon: { defId: "wpn_prism_halberd", enh: 8 },
      boots: null,
      accessory: null,
    },
    ...overrides,
  };
}

/** Wraps WebSocket with FIFO-ordered artificial one-way delay `[minDelayMs, maxDelayMs]` per direction. */
function createJitterWsFactory(
  wsUrl: string,
  minOneWayMs: number,
  maxOneWayMs: number,
  socketsOut: WebSocket[]
): () => WebSocketLike {
  return () => {
    const raw = new WebSocket(wsUrl);
    socketsOut.push(raw);
    let lastSendAt = 0;
    let lastRecvAt = 0;
    const sampleDelay = () => minOneWayMs + Math.floor(Math.random() * (maxOneWayMs - minOneWayMs + 1));

    const wrapper: WebSocketLike = {
      get readyState() {
        return raw.readyState;
      },
      send(data: string) {
        const now = Date.now();
        lastSendAt = Math.max(now + sampleDelay(), lastSendAt + 1);
        const timer = setTimeout(() => {
          if (raw.readyState === WebSocket.OPEN) raw.send(data);
        }, Math.max(0, lastSendAt - now));
        timer.unref();
      },
      close() {
        raw.close();
      },
      onopen: null,
      onmessage: null,
      onerror: null,
      onclose: null,
    };

    raw.on("open", (ev) => wrapper.onopen?.(ev));
    raw.on("error", (ev) => wrapper.onerror?.(ev));
    raw.on("close", (ev) => wrapper.onclose?.(ev));
    raw.on("message", (buf) => {
      const text = String(buf);
      const now = Date.now();
      lastRecvAt = Math.max(now + sampleDelay(), lastRecvAt + 1);
      const timer = setTimeout(() => {
        wrapper.onmessage?.({ data: text });
      }, Math.max(0, lastRecvAt - now));
      timer.unref();
    });

    return wrapper;
  };
}

async function runScenarioNormalLoad(): Promise<{
  clients: number;
  presenceDelivered: number;
  naiveBroadcasts: number;
  aoiReductionPct: number;
  partyAlphaChatOk: number;
  partyBravoChatOk: number;
  lootClaimCount: number;
  unexpectedCorrections: number;
  txKBps: number;
  rxKBps: number;
}> {
  const auth = createSimAuth(CLIENT_COUNT);
  const srv = await startCoopServer(0, "127.0.0.1", {
    repository: auth.repository,
    accountVerifier: auth.accountVerifier,
  });
  try {
    const wsUrl = `ws://127.0.0.1:${srv.port}`;
    const clusters = findTwoFarClusters("marsh", 840);
    const basePositions = auth.users.map((_, idx) => {
      const anchor = idx < 6 ? clusters.east : clusters.west;
      const localIdx = idx % 6;
      return {
        x: anchor.x + (localIdx % 3) * 14 - 14,
        y: anchor.y + Math.floor(localIdx / 3) * 14,
      };
    });

    let presenceDelivered = 0;
    let unexpectedCorrections = 0;
    let lootClaimCount = 0;
    let grantId = "";
    const chatsByClient: GatewayChatMessage[][] = auth.users.map(() => []);
    const clients: GameGatewayClient[] = [];

    for (let i = 0; i < CLIENT_COUNT; i++) {
      const user = auth.users[i]!;
      const c = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {},
          onPresence: (ev: GatewayPresenceEvent) => {
            if (ev.action === "upsert") presenceDelivered += 1;
          },
          onChat: (msg) => chatsByClient[i]!.push(msg),
          onError: () => {},
          onCorrection: () => {
            unexpectedCorrections += 1;
          },
          onCombatEvent: (ev) => {
            if (i === 0 && ev.killed && ev.grants && ev.grants.length > 0) {
              grantId = ev.grants[0]!.grantId;
            }
          },
          onLootClaimed: () => {
            lootClaimCount += 1;
          },
        },
        () => new WebSocket(wsUrl) as unknown as WebSocketLike
      );
      if (user.partyCode) c.partyCode = user.partyCode;
      await c.connect("aethel-1", "marsh", user.token);
      clients.push(c);
    }

    // Initial spawn wave so all 12 peers establish positions before measuring steady-state AOI savings
    for (let i = 0; i < CLIENT_COUNT; i++) {
      const user = auth.users[i]!;
      const pos = basePositions[i]!;
      clients[i]!.sendPresence(
        makeSimSnap(user.userId, user.username, "marsh", pos.x, pos.y),
        "marsh"
      );
    }
    await sleep(120);
    presenceDelivered = 0;

    // 8 steady-state legal movement waves separated across two clusters (>840px apart)
    for (let tick = 1; tick <= 8; tick++) {
      for (let i = 0; i < CLIENT_COUNT; i++) {
        const user = auth.users[i]!;
        const pos = basePositions[i]!;
        clients[i]!.sendPresence(
          makeSimSnap(user.userId, user.username, "marsh", pos.x + tick * 3, pos.y),
          "marsh"
        );
      }
      await sleep(95);
    }

    // Naive full-map broadcast across 8 ticks = 12 * 11 * 8 = 1056 upserts
    const naiveBroadcasts = CLIENT_COUNT * (CLIENT_COUNT - 1) * 8;
    const aoiReductionPct = Math.round(((naiveBroadcasts - presenceDelivered) / naiveBroadcasts) * 1000) / 10;
    assert.ok(aoiReductionPct >= 45, `Expected AOI filtering >= 45% savings, got ${aoiReductionPct}%`);
    assert.equal(unexpectedCorrections, 0, "Legal cluster movement produces zero anti-cheat false positives");

    // Party chat isolation + world chat
    clients[0]!.sendChat("party", "Alpha squad move in!");
    clients[4]!.sendChat("party", "Bravo squad flank west!");
    await waitUntil(() =>
      chatsByClient.slice(0, 4).every((arr) => arr.some((m) => m.text.includes("Alpha squad"))) &&
      chatsByClient.slice(4, 8).every((arr) => arr.some((m) => m.text.includes("Bravo squad")))
    );
    const leakedAlpha = chatsByClient.slice(4).some((arr) => arr.some((m) => m.text.includes("Alpha squad")));
    assert.equal(leakedAlpha, false, "Party chat never leaks outside matching partyCode");

    // Authoritative combat & atomic pickup race among multiple clients
    const enemyId = Object.keys(ENEMIES).find((id) => ENEMIES[id]!.maxHp <= 180) ?? Object.keys(ENEMIES)[0]!;
    const p0 = basePositions[0]!;
    clients[0]!.sendCombatIntent({
      mapId: "marsh",
      enemyUid: 8801,
      defId: enemyId,
      campId: "sim_camp",
      enemyX: p0.x + 32,
      enemyY: p0.y,
      enemyMaxHp: ENEMIES[enemyId]!.maxHp,
      attackKind: "cleave",
      skillMultiplier: 3.0,
    });
    await waitUntil(() => grantId.length > 0);
    // 3 concurrent claim attempts from owner + 1 from non-owner
    clients[0]!.sendPickupIntent("marsh", grantId, p0.x + 21, p0.y);
    clients[0]!.sendPickupIntent("marsh", grantId, p0.x + 21, p0.y);
    clients[4]!.sendPickupIntent("marsh", grantId, p0.x + 21, p0.y);
    await waitUntil(() => lootClaimCount === 1);
    await sleep(80);
    assert.equal(lootClaimCount, 1, "Atomic server loot grant awards loot strictly once");

    const status = (await (await fetch(`http://127.0.0.1:${srv.port}/status`)).json()) as {
      telemetry: { txKBps: number; rxKBps: number };
    };
    for (const c of clients) c.disconnect();
    return {
      clients: CLIENT_COUNT,
      presenceDelivered,
      naiveBroadcasts,
      aoiReductionPct,
      partyAlphaChatOk: chatsByClient.slice(0, 4).filter((arr) => arr.some((m) => m.text.includes("Alpha squad"))).length,
      partyBravoChatOk: chatsByClient.slice(4, 8).filter((arr) => arr.some((m) => m.text.includes("Bravo squad"))).length,
      lootClaimCount,
      unexpectedCorrections,
      txKBps: status.telemetry.txKBps,
      rxKBps: status.telemetry.rxKBps,
    };
  } finally {
    await srv.close();
  }
}

async function runScenarioSlowJitter(): Promise<{
  clients: number;
  avgRttMs: number;
  maxRttMs: number;
  avgJitterMs: number;
  drops: number;
}> {
  const auth = createSimAuth(CLIENT_COUNT);
  const srv = await startCoopServer(0, "127.0.0.1", {
    repository: auth.repository,
    accountVerifier: auth.accountVerifier,
  });
  const sockets: WebSocket[] = [];
  try {
    const wsUrl = `ws://127.0.0.1:${srv.port}`;
    const clusters = findTwoFarClusters("marsh", 840);
    const clients: GameGatewayClient[] = [];
    let drops = 0;

    // 80ms +- 35ms one-way FIFO delay = ~160ms +- 70ms RTT
    for (let i = 0; i < CLIENT_COUNT; i++) {
      const user = auth.users[i]!;
      const c = new GameGatewayClient(
        {
          onStatus: (status) => {
            if (status === "error") drops += 1;
          },
          onReady: () => {},
          onPresence: () => {},
          onChat: () => {},
          onError: () => {},
        },
        createJitterWsFactory(wsUrl, 45, 115, sockets)
      );
      await c.connect("aethel-1", "marsh", user.token);
      clients.push(c);
    }

    // Send 4 extra movement + ping bursts under jitter
    for (let tick = 0; tick < 5; tick++) {
      for (let i = 0; i < CLIENT_COUNT; i++) {
        const user = auth.users[i]!;
        const anchor = i < 6 ? clusters.east : clusters.west;
        clients[i]!.sendPresence(
          makeSimSnap(user.userId, user.username, "marsh", anchor.x + tick * 6, anchor.y),
          "marsh"
        );
      }
      await sleep(140);
    }

    await waitUntil(() => clients.every((c) => c.telemetry.snapshot().rttMs > 0), 5_000);
    const rtts = clients.map((c) => c.telemetry.snapshot().rttMs);
    const jitters = clients.map((c) => c.telemetry.snapshot().jitterMs);
    const avgRttMs = Math.round(rtts.reduce((a, b) => a + b, 0) / rtts.length);
    const maxRttMs = Math.max(...rtts);
    const avgJitterMs = Math.round((jitters.reduce((a, b) => a + b, 0) / jitters.length) * 10) / 10;

    assert.equal(drops, 0, "Zero unexpected session drops under 160ms+-70ms network jitter");
    assert.ok(avgRttMs >= 90, `Simulated slow-network RTT telemetry recorded (${avgRttMs}ms)`);

    for (const c of clients) c.disconnect();
    return { clients: CLIENT_COUNT, avgRttMs, maxRttMs, avgJitterMs, drops };
  } finally {
    for (const s of sockets) {
      if (s.readyState === WebSocket.OPEN || s.readyState === WebSocket.CONNECTING) s.terminate();
    }
    await srv.close();
  }
}

async function runScenarioChaosReconnect(): Promise<{
  clients: number;
  reconnectedGatewayClients: number;
  ghostPlayersRemaining: number;
  coopHostRecovered: boolean;
  recoveryMs: number;
}> {
  const auth = createSimAuth(CLIENT_COUNT);
  const opts: CoopServerOptions = {
    repository: auth.repository,
    accountVerifier: auth.accountVerifier,
    heartbeatIntervalMs: 60,
    heartbeatTimeoutMs: 180,
    roomGraceMs: 5_000,
  };
  const srv = await startCoopServer(0, "127.0.0.1", opts);
  const socketsPerClient: WebSocket[][] = auth.users.map(() => []);
  try {
    const wsUrl = `ws://127.0.0.1:${srv.port}`;
    const clusters = findTwoFarClusters("marsh", 840);
    const clients: GameGatewayClient[] = [];
    const readyCounts = auth.users.map(() => 0);

    // Connect 10 managed GameGatewayClient peers (`sim-0..sim-9`)
    for (let i = 0; i < 10; i++) {
      const user = auth.users[i]!;
      const c = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {
            readyCounts[i] += 1;
          },
          onPresence: () => {},
          onChat: () => {},
          onError: () => {},
        },
        () => {
          const s = new WebSocket(wsUrl);
          socketsPerClient[i]!.push(s);
          return s as unknown as WebSocketLike;
        }
      );
      c.setTokenProvider(async () => `sim-token-${String(i).padStart(2, "0")}-refresh98765`);
      await c.connect("aethel-1", "marsh", user.token);
      c.sendPresence(makeSimSnap(user.userId, user.username, "marsh", clusters.east.x + i * 8, clusters.east.y), "marsh");
      clients.push(c);
    }

    // Plus 2 silent/half-open raw peers (`sim-10`, `sim-11`) to test heartbeat ghost cleanup -> total 12 concurrent peers
    const silentPeers: WebSocket[] = [];
    for (const idx of [10, 11]) {
      const raw = new WebSocket(wsUrl, { autoPong: false });
      const readyPromise = new Promise<void>((res, rej) => {
        const timer = setTimeout(() => rej(new Error("Silent peer gateway_ready timeout")), 3_000);
        raw.on("message", (buf) => {
          try {
            const parsed = JSON.parse(String(buf)) as WsServerToClientMsg;
            if (parsed.op === "gateway_ready") {
              clearTimeout(timer);
              res();
            }
          } catch {
            // ignore
          }
        });
        raw.once("error", (err) => {
          clearTimeout(timer);
          rej(err);
        });
      });
      await new Promise<void>((res, rej) => {
        raw.once("open", () => res());
        raw.once("error", rej);
      });
      raw.send(JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: auth.users[idx]!.token,
        serverId: "aethel-1",
        mapId: "marsh",
      }));
      await readyPromise;
      raw.send(JSON.stringify({
        op: "gateway_presence",
        mapId: "marsh",
        player: makeSimSnap(auth.users[idx]!.userId, auth.users[idx]!.username, "marsh", clusters.east.x + idx * 4, clusters.east.y),
      }));
      silentPeers.push(raw);
    }

    // Co-op 4-player room (Host + Guest test with rejoin_room)
    const coopHostSockets: WebSocket[] = [];
    let coopHostReconnected = false;
    const coopHost = new CoopClient(
      {
        onStatusChange: () => {},
        onPacket: () => {},
        onPeerJoined: () => {},
        onPeerLeft: () => {},
        onReconnected: () => {
          coopHostReconnected = true;
        },
      },
      () => {
        const s = new WebSocket(wsUrl);
        coopHostSockets.push(s);
        return s as unknown as WebSocketLike;
      }
    );
    const coopGuest = new CoopClient(
      { onStatusChange: () => {}, onPacket: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {} },
      () => new WebSocket(wsUrl) as unknown as WebSocketLike
    );
    const roomCode = await coopHost.hostRoom({ mode: "ws", wsUrl, playerName: "SimHost" });
    await coopGuest.joinRoom(roomCode, { mode: "ws", wsUrl, playerName: "SimGuest" });

    // Chaos strike: abruptly terminate Gateway clients 0..1 AND Co-op Host mid-session!
    const tChaos = Date.now();
    for (const idx of [0, 1]) {
      socketsPerClient[idx]![socketsPerClient[idx]!.length - 1]!.terminate();
    }
    coopHostSockets[coopHostSockets.length - 1]!.terminate();

    // Wait for reconnect + silent dead sockets cleanup
    await waitUntil(
      () =>
        readyCounts[0]! >= 2 &&
        readyCounts[1]! >= 2 &&
        clients[0]!.status === "connected" &&
        clients[1]!.status === "connected" &&
        coopHostReconnected &&
        coopHost.isHost &&
        coopHost.roomCode === roomCode &&
        silentPeers.every((s) => s.readyState === WebSocket.CLOSED),
      6_000
    );
    const recoveryMs = Date.now() - tChaos;

    // Re-poll server /api/servers after healthy disconnect: 0 lingering ghosts allowed!
    for (const c of clients) c.disconnect();
    coopHost.disconnect();
    coopGuest.disconnect();
    await sleep(100);
    const srvCatalog = (await (await fetch(`http://127.0.0.1:${srv.port}/api/servers`)).json()) as {
      servers: Array<{ id: string; onlinePlayers: number }>;
    };
    const ghostPlayersRemaining = srvCatalog.servers.find((s) => s.id === "aethel-1")?.onlinePlayers ?? -1;
    assert.equal(ghostPlayersRemaining, 0, "Zero ghost players remain after disconnects and heartbeat sweep");

    return {
      clients: CLIENT_COUNT,
      reconnectedGatewayClients: 2,
      ghostPlayersRemaining,
      coopHostRecovered: coopHostReconnected,
      recoveryMs,
    };
  } finally {
    await srv.close();
  }
}

async function main(): Promise<void> {
  console.log("========================================================");
  console.log("  PIXTEL MULTIPLAYER 12-CLIENT LOAD & CHAOS SIMULATION");
  console.log("========================================================");

  const normal = await runScenarioNormalLoad();
  console.log("  [A] Normal Load (12 clients):", JSON.stringify(normal));

  const jitter = await runScenarioSlowJitter();
  console.log("  [B] Slow + Jitter (~160ms+-70ms):", JSON.stringify(jitter));

  const chaos = await runScenarioChaosReconnect();
  console.log("  [C] Mid-Session Chaos & Reconnect:", JSON.stringify(chaos));

  console.log("========================================================");
  console.log("  ALL 3 MULTIPLAYER 12-CLIENT SIMULATION SCENARIOS PASSED!");
  console.log("========================================================");
}

main().catch((err) => {
  console.error("SIMULATION FAILURE:", err);
  process.exit(1);
});
