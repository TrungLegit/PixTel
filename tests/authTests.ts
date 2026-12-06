import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Session } from "@supabase/supabase-js";
import WebSocket from "ws";
import { isGatewayWsConfigured, resolveApiBase } from "../src/config/api";
import { AccountClient, AccountApiError, type AccountAuthClient } from "../src/net/accountClient";
import { HttpCloudSaveProvider } from "../src/net/cloudSaveClient";
import { areSameGatewayWorld, GameGatewayClient, getGatewayWorldInstanceKey } from "../src/net/gameGatewayClient";
import { WS_PROTOCOL_VERSION, type GatewayChatMessage, type WsServerToClientMsg } from "../src/net/protocol";
import { getChatConnectionLabel, getChatUnavailableMessage } from "../src/ui/ChatPanel";
import { exportPortableSaveBundle, importPortableSaveBundle, SaveSystem } from "../src/systems/saveSystem";
import type { SaveDataV2 } from "../src/data/types";
import { startCoopServer } from "../server/coopServer";
import { InMemoryPlayerDataRepository } from "../server/inMemoryRepository";

function makeSession(
  accessToken: string,
  userId = "user-auth-1",
  expiresAtSec = Math.floor(Date.now() / 1_000) + 3600
): Session {
  return {
    access_token: accessToken,
    refresh_token: `refresh-${accessToken}`,
    expires_in: 3600,
    expires_at: expiresAtSec,
    token_type: "bearer",
    user: {
      id: userId,
      app_metadata: {},
      user_metadata: {},
      aud: "authenticated",
      created_at: "2026-12-04T00:00:00.000Z",
    },
  } as unknown as Session;
}

function makeMemoryStorage(initial: Record<string, string> = {}): Storage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function makeTestSave(name = "GuestHero"): SaveDataV2 {
  return {
    version: 3,
    classId: "prism_knight",
    mapId: "town",
    savedAt: Date.now(),
    player: {
      name,
      level: 5,
      xp: 120,
      xpToNext: 250,
      hp: 160,
      maxHp: 160,
      stamina: 100,
      maxStamina: 100,
      gold: 420,
      statPoints: 2,
      bonusStats: { str: 2, agi: 1, int: 1, vit: 2 },
      x: 400,
      y: 300,
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag: [],
    stash: [],
    bagCapacity: 20,
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    openedChestsByMap: {},
    readLore: [],
    clearedBosses: [],
    restoredColorCount: 0,
    colorProgress: 0,
    progression: {
      completedTrials: [],
      chronicleEntries: ["first_steps"],
      selectedTitle: "wanderer",
      selectedAura: "none",
    },
    quests: {
      active: [],
      completed: [],
    },
    stats: {
      kills: 14,
      mined: 3,
      chestsOpened: 1,
      bossesDefeated: 0,
      reactionsTriggered: 2,
    },
  };
}

function connectWs(url: string, origin: string): Promise<{
  ws: WebSocket;
  messages: WsServerToClientMsg[];
  waitFor: (pred: (m: WsServerToClientMsg) => boolean, timeoutMs?: number) => Promise<WsServerToClientMsg>;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers: { Origin: origin } });
    const messages: WsServerToClientMsg[] = [];
    const waiters: { pred: (m: WsServerToClientMsg) => boolean; resolve: (m: WsServerToClientMsg) => void }[] = [];

    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString("utf8")) as WsServerToClientMsg;
      messages.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].pred(msg)) {
          const waiter = waiters.splice(i, 1)[0];
          waiter.resolve(msg);
        }
      }
    });
    ws.once("open", () => {
      resolve({
        ws,
        messages,
        waitFor: (pred, timeoutMs = 4_000) => {
          const existing = messages.find(pred);
          if (existing) return Promise.resolve(existing);
          return new Promise((res, rej) => {
            const timer = setTimeout(() => rej(new Error("Timed out waiting for WS message")), timeoutMs);
            waiters.push({
              pred,
              resolve: (m) => {
                clearTimeout(timer);
                res(m);
              },
            });
          });
        },
      });
    });
    ws.once("error", reject);
  });
}

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

export async function runAuthTestSuite(results: string[]): Promise<void> {
  // 1. Production API fallback & Gateway WS detection
  assert.equal(
    resolveApiBase({
      prod: true,
      explicitApiUrl: "",
      supabaseUrl: "https://example.supabase.co/",
    }),
    "https://example.supabase.co/functions/v1/pixtel-api",
    "Production falls back cleanly to Supabase Edge Function pixtel-api when VITE_API_URL is omitted"
  );
  assert.equal(
    resolveApiBase({
      prod: true,
      explicitApiUrl: "https://custom.api.example.com/api/",
      supabaseUrl: "https://example.supabase.co",
    }),
    "https://custom.api.example.com",
    "Explicit VITE_API_URL overrides Supabase Edge Function fallback"
  );
  assert.equal(
    resolveApiBase({
      prod: true,
      explicitApiUrl: "http://127.0.0.1:8787",
      supabaseUrl: "https://example.supabase.co",
    }),
    "https://example.supabase.co/functions/v1/pixtel-api",
    "Loopback VITE_API_URL falls back to Supabase Edge Function in production builds"
  );
  assert.equal(
    isGatewayWsConfigured({
      explicitWsUrl: "",
      explicitApiUrl: "",
      pageProtocol: "https:",
      pageHostname: "pixtel.pages.dev",
    }),
    false,
    "HTTPS hosting without VITE_WS_URL/VITE_API_URL skips ws://127.0.0.1 mixed content"
  );
  assert.equal(
    isGatewayWsConfigured({
      explicitWsUrl: "ws://127.0.0.1:8787",
      explicitApiUrl: "http://127.0.0.1:8787",
      pageProtocol: "https:",
      pageHostname: "pixtel.pages.dev",
    }),
    false,
    "HTTPS hosting ignores leaked local ws://127.0.0.1:8787 / http://127.0.0.1:8787 endpoints"
  );
  assert.equal(
    isGatewayWsConfigured({
      explicitWsUrl: "wss://gw.example.com",
      explicitApiUrl: "",
      pageProtocol: "https:",
      pageHostname: "pixtel.pages.dev",
    }),
    true,
    "Explicit VITE_WS_URL enables Gateway WS connection on HTTPS"
  );
  assert.equal(
    isGatewayWsConfigured({
      explicitWsUrl: "",
      explicitApiUrl: "",
      pageProtocol: "http:",
      pageHostname: "127.0.0.1",
    }),
    true,
    "Localhost dev mode allows Gateway WS"
  );

  // 2. AccountClient registration, username/email login, password recovery, auto-refresh & logout
  let authStateHandler: ((event: string, session: Session | null) => void) | null = null;
  let activeMockSession: Session | null = null;
  let duplicateIdentityMode = false;
  let refreshShouldFail = false;
  let updatedPassword = "";
  let resetEmailTarget = "";
  let signOutCalls = 0;

  const mockAuth: AccountAuthClient = {
    async getSession() {
      return { data: { session: activeMockSession }, error: null };
    },
    async refreshSession() {
      if (refreshShouldFail) {
        return { data: { session: null }, error: { message: "Refresh token expired" } };
      }
      activeMockSession = makeSession("pixtel-refreshed-token-0002", "user-auth-1");
      return { data: { session: activeMockSession }, error: null };
    },
    async setSession(tokens) {
      activeMockSession = makeSession(tokens.access_token, "user-auth-1");
      return { data: { session: activeMockSession }, error: null };
    },
    async signUp(params) {
      if (duplicateIdentityMode) {
        return {
          data: { session: null, user: { identities: [] } },
          error: null,
        };
      }
      assert.equal(
        params.options?.emailRedirectTo,
        "https://pixtel.pages.dev/",
        "emailRedirectTo strips recovery query/hash params"
      );
      activeMockSession = makeSession("pixtel-signup-token-0001", "user-auth-1");
      return {
        data: { session: activeMockSession, user: { identities: [{ id: "id-1" }] } },
        error: null,
      };
    },
    async signInWithPassword(params) {
      assert.equal(params.email, "hero@example.com");
      activeMockSession = makeSession("pixtel-email-login-0001", "user-auth-1");
      return { data: { session: activeMockSession }, error: null };
    },
    async signOut() {
      signOutCalls += 1;
      activeMockSession = null;
      return { error: null };
    },
    async resetPasswordForEmail(email) {
      resetEmailTarget = email;
      return { error: null };
    },
    async updateUser(attrs) {
      updatedPassword = attrs.password;
      return { error: null };
    },
    async resend() {
      return { error: null };
    },
    onAuthStateChange(cb) {
      authStateHandler = cb;
      return {
        data: {
          subscription: {
            unsubscribe() {
              authStateHandler = null;
            },
          },
        },
      };
    },
  };

  let takenUsername = false;
  let claimedLeaseCounter = 0;
  let recoveryEvents = 0;
  let supersededMessages: string[] = [];
  const sessionChangeEvents: { token: string | null; leaseId: string | null }[] = [];
  const apiCalls: string[] = [];

  const mockFetchFn: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? new URL(input) : input instanceof URL ? input : new URL(input.url);
    const apiPath = url.pathname.replace(/^\/functions\/v1\/pixtel-api/, "");
    apiCalls.push(`${init?.method ?? "GET"} ${apiPath}`);

    if (apiPath === "/api/auth/precheck") {
      const body = JSON.parse(String(init?.body ?? "{}")) as { username?: string };
      if (takenUsername || body.username?.toLowerCase() === "takenhero") {
        return jsonResponse(200, { available: false, reason: "Tên người chơi này đã có người sử dụng." });
      }
      return jsonResponse(200, { available: true });
    }
    if (apiPath === "/api/auth/login") {
      const body = JSON.parse(String(init?.body ?? "{}")) as { identifier?: string; password?: string };
      assert.equal(body.identifier, "HeroUser");
      assert.equal(body.password, "StrongPass123");
      claimedLeaseCounter += 1;
      return jsonResponse(200, {
        session: makeSession("pixtel-username-login-0001", "user-auth-1"),
        account: { id: "user-auth-1", username: "HeroUser", sessionLeaseId: `lease-${claimedLeaseCounter}` },
      });
    }
    if (apiPath === "/api/auth/forgot-password") {
      const body = JSON.parse(String(init?.body ?? "{}")) as { identifier?: string };
      assert.equal(body.identifier, "HeroUser");
      return jsonResponse(200, { sent: true });
    }
    if (apiPath === "/api/session/claim") {
      claimedLeaseCounter += 1;
      return jsonResponse(200, {
        id: "user-auth-1",
        username: "HeroUser",
        sessionLeaseId: `lease-${claimedLeaseCounter}`,
        kickedPrevious: false,
      });
    }
    if (apiPath === "/api/session/logout") {
      return jsonResponse(200, { status: "logged_out" });
    }
    return jsonResponse(404, { error: "Not found" });
  };

  const clientStorage = makeMemoryStorage();
  const legacyStorage = makeMemoryStorage({ pixtel_supabase_auth_v1: "{\"legacy\":true}" });
  const client = new AccountClient({
    authClient: mockAuth,
    fetchFn: mockFetchFn,
    storage: clientStorage,
    legacySessionStorage: legacyStorage,
    locationHref: "https://pixtel.pages.dev/?type=recovery#access_token=abc",
    onSessionChange: (token, leaseId) => sessionChangeEvents.push({ token, leaseId }),
    onPasswordRecovery: () => {
      recoveryEvents += 1;
    },
    onSessionSuperseded: (message) => {
      supersededMessages.push(message);
    },
  });

  // Register validation checks
  await assert.rejects(
    client.register("", "HeroUser", "StrongPass123"),
    /Email là bắt buộc/,
    "Registration requires mandatory email for password recovery"
  );
  await assert.rejects(
    client.register("hero@example.com", "ab", "StrongPass123"),
    /3–20 ký tự/,
    "Registration validates username length"
  );
  await assert.rejects(
    client.register("hero@example.com", "HeroUser", "short"),
    /10–128 ký tự/,
    "Registration validates password minimum length"
  );
  takenUsername = true;
  await assert.rejects(
    client.register("hero@example.com", "TakenHero", "StrongPass123"),
    /đã có người sử dụng/,
    "Registration precheck rejects taken usernames before signUp"
  );
  takenUsername = false;

  duplicateIdentityMode = true;
  await assert.rejects(
    client.register("hero@example.com", "HeroUser", "StrongPass123"),
    /Email này đã được đăng ký/,
    "Registration detects Supabase empty identities[] duplicate-email response"
  );
  duplicateIdentityMode = false;

  // Successful registration
  const regAcc = await client.register("hero@example.com", "HeroUser", "StrongPass123");
  assert.equal(regAcc?.username, "HeroUser");
  assert.ok(client.sessionLeaseId?.startsWith("lease-"), "Successful register claims a session lease");

  // Login by Email AND login by Username
  const emailLogin = await client.login("hero@example.com", "StrongPass123");
  assert.equal(emailLogin.username, "HeroUser");
  const usernameLogin = await client.login("HeroUser", "StrongPass123");
  assert.equal(usernameLogin.username, "HeroUser");
  assert.ok(apiCalls.includes("POST /api/auth/login"), "Username login posts identifier to /api/auth/login");

  // Password recovery by username + by email + PASSWORD_RECOVERY event
  await client.requestPasswordReset("HeroUser");
  assert.ok(apiCalls.includes("POST /api/auth/forgot-password"), "Forgot password accepts username");
  await client.requestPasswordReset("hero@example.com");
  assert.equal(resetEmailTarget, "hero@example.com", "Forgot password accepts email directly");

  assert.ok(authStateHandler, "Auth state listener should be registered");
  authStateHandler!("PASSWORD_RECOVERY", makeSession("pixtel-recovery-session-001", "user-auth-1"));
  assert.equal(client.isPasswordRecoveryPending, true);
  assert.equal(recoveryEvents, 1);

  const recoveredAcc = await client.completePasswordReset("NewSecurePass99");
  assert.equal(updatedPassword, "NewSecurePass99");
  assert.equal(client.isPasswordRecoveryPending, false);
  assert.equal(recoveredAcc?.username, "HeroUser");

  // Proactive auto-refresh within 60s of expiry
  activeMockSession = makeSession(
    "pixtel-expiring-token-0001",
    "user-auth-1",
    Math.floor(Date.now() / 1_000) + 20
  );
  authStateHandler!("SIGNED_IN", activeMockSession);
  const refreshedToken = await client.accessToken();
  assert.equal(refreshedToken, "pixtel-refreshed-token-0002", "accessToken refreshes session within 60s window");

  // Restore session
  const restored = await client.restore();
  assert.equal(restored?.username, "HeroUser");

  // Failed refresh clears session instead of hanging
  activeMockSession = makeSession(
    "pixtel-dead-token-0001",
    "user-auth-1",
    Math.floor(Date.now() / 1_000) + 10
  );
  authStateHandler!("SIGNED_IN", activeMockSession);
  refreshShouldFail = true;
  const expiredResult = await client.accessToken();
  assert.equal(expiredResult, null);
  assert.equal(client.account, null);
  refreshShouldFail = false;

  // Logout
  await client.login("HeroUser", "StrongPass123");
  await client.logout();
  assert.ok(signOutCalls >= 1);
  assert.equal(client.account, null);
  assert.equal(client.sessionLeaseId, null);
  assert.equal(sessionChangeEvents.at(-1)?.token, null);

  // 3. Guest-to-Account upgrade + SaveSystem 401/409 lease fencing without retry storm
  const upgradeSave = new SaveSystem();
  upgradeSave.setAccountScope(null);
  upgradeSave.clear();
  const guestData = makeTestSave("Wanderer99");
  assert.equal(upgradeSave.save(guestData), true);
  assert.equal(upgradeSave.hasGuestProgress(), true);
  assert.equal(upgradeSave.promoteGuestToAccount("PromotedHero"), true);
  assert.equal(upgradeSave.getAccountScope(), "promotedhero");
  assert.equal(upgradeSave.hasGuestProgress(), false, "Guest session data is cleared once promoted");
  assert.equal(upgradeSave.load()?.player.name, "PromotedHero", "Promoted save adopts account username");

  // 409 SESSION_SUPERSEDED stops retry storm and invokes onSessionSuperseded
  let putAttemptCount = 0;
  let supersededHookCalls = 0;
  const fencedProvider = new HttpCloudSaveProvider(
    {
      async accessToken() {
        return "pixtel-valid-access-token-1234";
      },
      sessionLeaseId: "stale-lease-id",
      notifySessionSuperseded: (msg) => {
        supersededHookCalls += 1;
        supersededMessages.push(msg);
      },
    },
    async (_url, init) => {
      putAttemptCount += 1;
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("X-Session-Lease"), "stale-lease-id");
      return jsonResponse(409, {
        error: "Phiên đăng nhập này đã bị thay thế bởi cửa sổ mới.",
        code: "SESSION_SUPERSEDED",
      });
    }
  );
  const fencedSave = new SaveSystem();
  fencedSave.setAccountScope("PromotedHero");
  fencedSave.setCloudProvider(fencedProvider);
  fencedSave.save(makeTestSave("PromotedHero"));
  await assert.rejects(fencedSave.flushCloudSave(), (err: unknown) => {
    return err instanceof AccountApiError && err.status === 409 && err.code === "SESSION_SUPERSEDED";
  });
  assert.equal(putAttemptCount, 1);
  assert.equal(supersededHookCalls, 1);
  assert.equal(fencedSave.cloudSyncStatus, "session_expired");

  // 401 marks cloudSyncStatus as session_expired instead of offline retry loop
  const unauthorizedProvider = new HttpCloudSaveProvider(
    {
      async accessToken() {
        return "pixtel-expired-access-token-1234";
      },
    },
    async () => jsonResponse(401, { error: "Phiên hết hạn", code: "SESSION_INVALID" })
  );
  fencedSave.setCloudProvider(unauthorizedProvider);
  fencedSave.save(makeTestSave("PromotedHero"));
  await assert.rejects(fencedSave.flushCloudSave(), /Phiên hết hạn/);
  assert.equal(fencedSave.cloudSyncStatus, "session_expired");

  // 4. Live startCoopServer end-to-end: precheck, session claim lease fencing, save put, duplicate WS kick, 429 rate limit & Cloud Chat
  const repo = new InMemoryPlayerDataRepository();
  repo.seedUser("user-live-1", "LiveHero");
  repo.seedUser("user-live-2", "FriendHero");
  repo.seedUser("user-live-3", "AllyHero");
  const srv = await startCoopServer(0, "127.0.0.1", {
    repository: repo,
    accountVerifier: {
      async getUserId(token) {
        if (token === "pixtel-live-auth-token-00001") return "user-live-1";
        if (token === "pixtel-live-auth-token-00002") return "user-live-2";
        if (token === "pixtel-live-auth-token-00003") return "user-live-3";
        return null;
      },
    },
    allowedOrigins: ["https://pixtel.pages.dev"],
    allowPreviewOrigins: false,
  });

  try {
    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const origin = "https://pixtel.pages.dev";

    // Precheck taken vs available
    const takenRes = await fetch(`${baseUrl}/api/auth/precheck`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ username: "livehero" }),
    });
    assert.equal(takenRes.status, 200);
    assert.equal(((await takenRes.json()) as { available: boolean }).available, false);

    const availRes = await fetch(`${baseUrl}/api/auth/precheck`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ username: "FreshHero99" }),
    });
    assert.equal(availRes.status, 200);
    assert.equal(((await availRes.json()) as { available: boolean }).available, true);

    // Session claim 1 & WS gateway 1
    const claim1Res = await fetch(`${baseUrl}/api/session/claim`, {
      method: "POST",
      headers: { Origin: origin, Authorization: "Bearer pixtel-live-auth-token-00001" },
    });
    assert.equal(claim1Res.status, 200);
    const claim1 = (await claim1Res.json()) as { sessionLeaseId: string };
    assert.ok(claim1.sessionLeaseId);

    const ws1 = await connectWs(`ws://127.0.0.1:${srv.port}`, origin);
    ws1.ws.send(
      JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        serverId: "aethel-1",
        mapId: "town",
        accessToken: "pixtel-live-auth-token-00001",
        sessionLeaseId: claim1.sessionLeaseId,
      })
    );
    await ws1.waitFor((m) => m.op === "gateway_ready");

    // Claim 2 supersedes lease 1 and kicks ws1 immediately
    const claim2Res = await fetch(`${baseUrl}/api/session/claim`, {
      method: "POST",
      headers: { Origin: origin, Authorization: "Bearer pixtel-live-auth-token-00001" },
    });
    assert.equal(claim2Res.status, 200);
    const claim2 = (await claim2Res.json()) as { sessionLeaseId: string; kickedPrevious: boolean };
    assert.equal(claim2.kickedPrevious, true);
    assert.notEqual(claim2.sessionLeaseId, claim1.sessionLeaseId);
    const kickedMsg = await ws1.waitFor((m) => m.op === "session_kicked");
    assert.equal(kickedMsg.op, "session_kicked");
    ws1.ws.close();

    // Stale lease cannot overwrite cloud save (409 SESSION_SUPERSEDED); current lease succeeds (201)
    const stalePut = await fetch(`${baseUrl}/api/save?slot=1`, {
      method: "PUT",
      headers: {
        Origin: origin,
        Authorization: "Bearer pixtel-live-auth-token-00001",
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
        "X-Session-Lease": claim1.sessionLeaseId,
      },
      body: JSON.stringify({ save: makeTestSave("LiveHero"), expectedVersion: 0 }),
    });
    assert.equal(stalePut.status, 409);
    assert.equal(((await stalePut.json()) as { code?: string }).code, "SESSION_SUPERSEDED");

    const validPut = await fetch(`${baseUrl}/api/save?slot=1`, {
      method: "PUT",
      headers: {
        Origin: origin,
        Authorization: "Bearer pixtel-live-auth-token-00001",
        "Content-Type": "application/json",
        "Idempotency-Key": randomUUID(),
        "X-Session-Lease": claim2.sessionLeaseId,
      },
      body: JSON.stringify({ save: makeTestSave("LiveHero"), expectedVersion: 0 }),
    });
    assert.equal(validPut.status, 200);
    assert.equal(((await validPut.json()) as { version: number }).version, 1);

    // 5. ChatPanel logged-in status & Cloud Gateway Chat (World, Area map isolation, /w Whisper, profanity filter, cooldown & stale lease kick)
    assert.equal(
      getChatUnavailableMessage("world", false, false, true, false),
      "Chưa kết nối kênh chat máy chủ. Hãy bấm Chọn Máy Chủ hoặc thử gửi lại sau giây lát."
    );
    assert.equal(
      getChatUnavailableMessage("world", false, false, true, true),
      "Đang kết nối kênh chat máy chủ — vui lòng chờ giây lát..."
    );
    assert.equal(getChatUnavailableMessage("world", true, false, true, false), null);
    assert.equal(
      getChatConnectionLabel(false, false, "", true),
      "Đã đăng nhập · đang kết nối kênh chat máy chủ..."
    );

    const cloudFetchFn: typeof fetch = (input, init) => {
      const targetUrl =
        typeof input === "string" ? new URL(input) : input instanceof URL ? input : new URL(input.url);
      const apiPath = targetUrl.pathname.replace(/^\/functions\/v1\/pixtel-api/, "") + targetUrl.search;
      const headers = new Headers(init?.headers);
      headers.set("Origin", origin);
      return fetch(`${baseUrl}${apiPath}`, { ...init, headers });
    };

    const waitUntil = async (pred: () => boolean, label: string, timeoutMs = 4_000) => {
      const start = Date.now();
      while (!pred()) {
        if (Date.now() - start > timeoutMs) throw new Error(`Timed out waiting for: ${label}`);
        await new Promise((r) => setTimeout(r, 15));
      }
    };

    const heroChats: GatewayChatMessage[] = [];
    const heroErrors: string[] = [];
    const heroReadyMaps: { mapId: string; count: number }[] = [];
    const heroClient = new GameGatewayClient(
      {
        onStatus: () => {},
        onReady: (_s, mapId, _inst, _players, msgs) => heroReadyMaps.push({ mapId, count: msgs.length }),
        onPresence: () => {},
        onChat: (msg) => heroChats.push(msg),
        onError: (msg) => heroErrors.push(msg),
      },
      undefined,
      { forceCloudMode: true, cloudFetchFn }
    );
    const friendChats: GatewayChatMessage[] = [];
    const friendClient = new GameGatewayClient(
      {
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: (msg) => friendChats.push(msg),
        onError: () => {},
      },
      undefined,
      { forceCloudMode: true, cloudFetchFn }
    );
    const allyChats: GatewayChatMessage[] = [];
    const allyClient = new GameGatewayClient(
      {
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: (msg) => allyChats.push(msg),
        onError: () => {},
      },
      undefined,
      { forceCloudMode: true, cloudFetchFn }
    );

    try {
      await heroClient.connect("aethel-1", "town", "pixtel-live-auth-token-00001", claim2.sessionLeaseId);
      await friendClient.connect("aethel-1", "town", "pixtel-live-auth-token-00002");
      await allyClient.connect("aethel-1", "town", "pixtel-live-auth-token-00003");
      assert.equal(heroClient.status, "connected");
      assert.equal(heroReadyMaps[0]?.mapId, "town");

      // World chat + profanity filter + Vietnamese accents preserved
      assert.equal(heroClient.sendChat("world", "Chào mọi người fuck test"), true);
      await waitUntil(() => heroChats.some((m) => m.channel === "world"), "world chat delivery");
      const worldMsg = heroChats.find((m) => m.channel === "world")!;
      assert.equal(worldMsg.text, "Chào mọi người *** test");

      // World 5s anti-spam cooldown reports friendly error via onError
      heroClient.sendChat("world", "Gửi liên tiếp lần hai");
      await waitUntil(() => heroErrors.some((e) => e.includes("5 giây")), "world cooldown error");

      // Area chat & /w Whisper across distinct cloud users + poll sync
      friendClient.sendChat("area", "Khu vực Town chào bạn");
      allyClient.sendChat("world", "/w LiveHero Tin mật nè");
      await waitUntil(
        () => friendChats.some((m) => m.channel === "area") && allyChats.some((m) => m.channel === "whisper"),
        "friend area and ally whisper sends"
      );

      await heroClient.pollCloudHistory(false);
      assert.ok(heroChats.some((m) => m.text === "Khu vực Town chào bạn"), "Area chat reaches same-map peer via poll");
      assert.ok(
        heroChats.some((m) => m.channel === "whisper" && m.senderName === "AllyHero" && m.text === "Tin mật nè"),
        "/w whisper reaches recipient via Cloud Chat"
      );

      // Map transition drops Town area history cleanly on new map view
      heroClient.selectMap("meadow");
      await waitUntil(() => heroReadyMaps.some((r) => r.mapId === "meadow"), "map switch cloud history reload");
      const meadowReady = heroReadyMaps.find((r) => r.mapId === "meadow")!;
      assert.ok(meadowReady.count >= 1, "World/whisper remain visible after map change");

      // Stale X-Session-Lease on Cloud Chat kicks outdated session (409 SESSION_SUPERSEDED)
      let staleKicked = "";
      const staleClient = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {},
          onPresence: () => {},
          onChat: () => {},
          onError: () => {},
          onKicked: (reason) => {
            staleKicked = reason;
          },
        },
        undefined,
        { forceCloudMode: true, cloudFetchFn }
      );
      await staleClient.connect("aethel-1", "town", "pixtel-live-auth-token-00001", claim1.sessionLeaseId);
      staleClient.sendChat("area", "Tin từ phiên cũ");
      await waitUntil(() => Boolean(staleKicked), "stale lease kick on cloud chat");
      staleClient.disconnect();
    } finally {
      heroClient.disconnect();
      friendClient.disconnect();
      allyClient.disconnect();
    }

    // Precheck rate limit returns 429 with Retry-After after burst (>25/min)
    let gotRateLimited = false;
    for (let i = 0; i < 30; i += 1) {
      const burst = await fetch(`${baseUrl}/api/auth/precheck`, {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ username: `BurstCheck${i}` }),
      });
      if (burst.status === 429) {
        assert.ok(Number(burst.headers.get("Retry-After") ?? "0") >= 1, "429 exposes Retry-After header");
        gotRateLimited = true;
        break;
      }
    }
    assert.equal(gotRateLimited, true, "Auth precheck enforces per-IP 429 rate limit");
  } finally {
    await srv.close();
  }

  // 5. Portable save bundle export/import & Cloudflare Pages preview origin CORS checks
  const sampleSave = makeTestSave("PortHero");
  const oldOriginStorage = makeMemoryStorage({
    pixtel_settings_v1: "{\"lang\":\"vi\"}",
    pixtel_openworld_save_v3: JSON.stringify(sampleSave),
    unrelated_secret: "should-be-ignored",
  });
  const portableBundle = exportPortableSaveBundle(oldOriginStorage);
  assert.equal(portableBundle.format, "pixtel-portable-save-v1");
  assert.ok("pixtel_settings_v1" in portableBundle.entries);
  assert.ok("pixtel_openworld_save_v3" in portableBundle.entries);
  assert.equal("unrelated_secret" in portableBundle.entries, false);

  const newOriginStorage = makeMemoryStorage();
  const payloadWithBadKeys = JSON.stringify({
    format: "pixtel-portable-save-v1",
    exportedAt: portableBundle.exportedAt,
    entries: {
      ...portableBundle.entries,
      evil_unprefixed: "nope",
      "pixtel_openworld_save_v3:account:bad": "{broken-json",
    },
  });
  const imported = importPortableSaveBundle(payloadWithBadKeys, newOriginStorage);
  assert.ok(imported.importedKeys.includes("pixtel_settings_v1"));
  assert.ok(imported.importedKeys.includes("pixtel_openworld_save_v3"));
  assert.ok(imported.skippedKeys.includes("evil_unprefixed"));
  assert.ok(imported.skippedKeys.includes("pixtel_openworld_save_v3:account:bad"));
  assert.equal(newOriginStorage.getItem("pixtel_settings_v1"), "{\"lang\":\"vi\"}");

  const previewSrv = await startCoopServer(0, "127.0.0.1", {
    repository: repo,
    allowedOrigins: ["https://pixtel.pages.dev"],
    allowPreviewOrigins: true,
  });
  try {
    const previewOrigin = "https://feat-1.pixtel.pages.dev";
    const okPre = await fetch(`http://127.0.0.1:${previewSrv.port}/api/servers`, {
      method: "GET",
      headers: { Origin: previewOrigin },
    });
    assert.equal(okPre.status, 200);
    assert.equal(okPre.headers.get("access-control-allow-origin"), previewOrigin);

    const blockedPre = await fetch(`http://127.0.0.1:${previewSrv.port}/api/servers`, {
      method: "GET",
      headers: { Origin: "https://unrelated-app.pages.dev" },
    });
    assert.equal(blockedPre.status, 403);
  } finally {
    await previewSrv.close();
  }

  // 6. Cloud Gateway Overworld grouping, overlapping connect epoch guard & active server helper
  assert.equal(getGatewayWorldInstanceKey("town"), "overworld");
  assert.equal(getGatewayWorldInstanceKey("meadow"), "overworld");
  assert.equal(getGatewayWorldInstanceKey("ruins"), "overworld");
  assert.equal(getGatewayWorldInstanceKey("marsh"), "marsh");
  assert.equal(getGatewayWorldInstanceKey("dungeon_sanctum"), "dungeon_sanctum");
  assert.equal(areSameGatewayWorld("town", "meadow"), true);
  assert.equal(areSameGatewayWorld("town", "ruins"), true);
  assert.equal(areSameGatewayWorld("town", "marsh"), false);
  assert.equal(areSameGatewayWorld("marsh", "beach"), false);

  let resolveSlowFetch!: (res: Response) => void;
  const slowGate = new Promise<Response>((resolve) => {
    resolveSlowFetch = resolve;
  });
  const readyServerIds: string[] = [];
  const gwEpochClient = new GameGatewayClient(
    {
      onStatus: () => {},
      onReady: (server) => readyServerIds.push(server.id),
      onPresence: () => {},
      onChat: () => {},
      onError: (msg) => {
        throw new Error(`Unexpected gateway error in epoch test: ${msg}`);
      },
    },
    undefined,
    {
      forceCloudMode: true,
      cloudFetchFn: async (input) => {
        const u = new URL(String(input));
        if (u.searchParams.get("serverId") === "aethel-2") {
          return slowGate;
        }
        return new Response(
          JSON.stringify({
            server: { id: "aethel-1", name: "Aethel-1 · Khởi Nguyên", capacity: 50, onlinePlayers: 1, status: "available" },
            userId: "user-epoch-new",
            username: "EpochHero",
            messages: [],
            blockedUserIds: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    }
  );

  const staleConnectPromise = gwEpochClient.connect("aethel-2", "town", "tok-old", null, { preferCloud: true });
  assert.equal(gwEpochClient.isActiveFor("aethel-2"), true);
  await gwEpochClient.connect("aethel-1", "meadow", "tok-new", null, { preferCloud: true });
  resolveSlowFetch(
    new Response(
      JSON.stringify({
        server: { id: "aethel-2", name: "Aethel-2 · Thạch Anh", capacity: 50, onlinePlayers: 1, status: "available" },
        userId: "user-epoch-old",
        username: "StaleHero",
        messages: [],
        blockedUserIds: [],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    )
  );
  await staleConnectPromise;
  assert.deepEqual(readyServerIds, ["aethel-1"], "Older in-flight connect must not overwrite newer Cloud Gateway connection");
  assert.equal(gwEpochClient.isActiveFor("aethel-1"), true);
  assert.equal(gwEpochClient.isActiveFor("aethel-2"), false);
  gwEpochClient.setCoopRoomCode("abc123");
  gwEpochClient.disconnect();
  assert.equal(gwEpochClient.isActiveFor("aethel-1"), false);

  results.push(
    "PASS · Cloud Supabase Auth, Chat & Session Suite (Username/Email Auth, Recovery, Guest Upgrade, Live Cloud Chat, Portable Saves & Preview CORS)"
  );
}
