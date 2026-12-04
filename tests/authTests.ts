import assert from "node:assert/strict";
import type { Session } from "@supabase/supabase-js";
import { WebSocket } from "ws";
import { resolveAuthRedirectUrl } from "../src/config/api";
import {
  AccountApiError,
  AccountClient,
  type AccountAuthClient,
} from "../src/net/accountClient";
import { HttpCloudSaveProvider } from "../src/net/cloudSaveClient";
import { GameGatewayClient } from "../src/net/gameGatewayClient";
import { WS_PROTOCOL_VERSION, type WsServerToClientMsg } from "../src/net/protocol";
import type { WebSocketLike } from "../src/net/coopClient";
import type { SaveDataV3 } from "../src/data/types";
import { SaveSystem } from "../src/systems/saveSystem";
import { createItemInstance } from "../src/data/items";
import { startCoopServer } from "../server/coopServer";
import type { PlayerDataRepository } from "../server/playerDataRepository";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function makeFakeSession(accessToken: string, expiresInSec = 3600): Session {
  return {
    access_token: accessToken,
    refresh_token: `refresh-${accessToken}`,
    expires_in: expiresInSec,
    expires_at: Math.floor(Date.now() / 1_000) + expiresInSec,
    token_type: "bearer",
    user: {
      id: "user-auth-1",
      app_metadata: {},
      user_metadata: { username: "AlphaHero" },
      aud: "authenticated",
      created_at: new Date().toISOString(),
    },
  };
}

function makeSampleSave(name: string, gold = 30, level = 1): SaveDataV3 {
  return {
    version: 3,
    savedAt: Date.now(),
    mapId: "town",
    classId: "prism_knight",
    player: {
      name,
      x: 100,
      y: 120,
      hp: 155,
      level,
      xp: 0,
      xpNext: 90,
      gold,
      overdrive: 0,
      statPoints: 0,
      allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag: [createItemInstance("mat_iron", 3)],
    bagCapacity: 40,
    backpackTier: 0,
    stash: [],
    autoSell: { maxRarity: "off", includeOffClass: false },
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    discoveredLore: [],
    defeatedBossIds: [],
    seenCutscenes: ["scene_intro"],
    tutorialCompleted: false,
    quests: {},
    stats: {
      kills: 0,
      mined: 0,
      chestsOpened: 0,
      bossesDefeated: 0,
      reactionsTriggered: 0,
    },
  };
}

export async function runAuthTestSuite(results: string[]): Promise<void> {
  // 1. Redirect URL fix (`./` on GitHub Pages)
  const ghPagesRedirect = resolveAuthRedirectUrl(
    "https://trunglegit.github.io/PixTel/?code=pkce-123&type=recovery#access_token=abc"
  );
  assert.equal(
    ghPagesRedirect,
    "https://trunglegit.github.io/PixTel/",
    "Auth redirect normalizes relative Vite base and strips auth parameters"
  );
  const localRedirect = resolveAuthRedirectUrl("http://127.0.0.1:5173/");
  assert.equal(localRedirect, "http://127.0.0.1:5173/");

  // 2. Real Co-op + Auth Server with Precheck, Session Claim/Logout, Fencing, and Rate Limits
  const usernames = new Map<string, string>([
    ["user-a", "Alpha"],
    ["user-b", "Beta"],
    ["user-rate", "RateTester"],
  ]);
  const saves = new Map<string, { save: SaveDataV3; version: number; updatedAt: string }>();
  const idempotency = new Map<string, { save: string; version: number; updatedAt: string }>();
  const repository: PlayerDataRepository = {
    async getUsername(userId) {
      return usernames.get(userId) ?? null;
    },
    async isUsernameAvailable(username) {
      return !Array.from(usernames.values()).some((u) => u.toLowerCase() === username.toLowerCase());
    },
    async getSave(userId, slot) {
      const rec = saves.get(`${userId}:${slot}`);
      return rec ? { ...rec } : null;
    },
    async putSave(userId, slot, save, expectedVersion, idempotencyKey) {
      const idemKey = `${userId}:${idempotencyKey}`;
      const prior = idempotency.get(idemKey);
      const serialized = JSON.stringify(save);
      if (prior) {
        return { save: JSON.parse(prior.save) as SaveDataV3, version: prior.version, updatedAt: prior.updatedAt };
      }
      const key = `${userId}:${slot}`;
      const cur = saves.get(key);
      if ((cur?.version ?? 0) !== expectedVersion) {
        throw Object.assign(new Error("Save conflict"), { statusCode: 409, name: "PlayerDataError" });
      }
      const next = {
        save: save as SaveDataV3,
        version: (cur?.version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };
      saves.set(key, next);
      idempotency.set(idemKey, { save: serialized, version: next.version, updatedAt: next.updatedAt });
      return next;
    },
    async cleanupExpiredIdempotencyKeys() {
      return 0;
    },
  };

  const tokenUsers = new Map<string, string>([
    ["auth-test-token-alpha-tab1-0001", "user-a"],
    ["auth-test-token-alpha-tab2-0002", "user-a"],
    ["auth-test-token-alpha-refreshed-3", "user-a"],
    ["auth-test-token-beta-0000000001", "user-b"],
  ]);

  const srv = await startCoopServer(0, "127.0.0.1", {
    repository,
    accountVerifier: {
      async getUserId(token) {
        return tokenUsers.get(token) ?? null;
      },
    },
    allowedOrigins: ["https://trunglegit.github.io", "http://127.0.0.1:5173"],
  });

  try {
    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const wsUrl = `ws://127.0.0.1:${srv.port}`;
    const apiFetch: typeof fetch = (input, init) => {
      const target = typeof input === "string" || input instanceof URL
        ? new URL(String(input), baseUrl)
        : input;
      const rewritten = target instanceof URL
        ? `${baseUrl}${target.pathname}${target.search}`
        : input;
      return fetch(rewritten, init);
    };

    let currentFakeSession: Session | null = null;
    let signUpMode: "pending_confirm" | "duplicate_email" | "immediate" = "pending_confirm";
    let refreshedCount = 0;
    let updatedPasswordValue = "";
    let resendCalledEmail = "";
    let resetEmailRequested = "";
    let authListener: ((event: string, session: Session | null) => void) | null = null;

    const fakeAuth: AccountAuthClient = {
      async getSession() {
        return { data: { session: currentFakeSession }, error: null };
      },
      async refreshSession() {
        refreshedCount += 1;
        currentFakeSession = makeFakeSession("auth-test-token-alpha-refreshed-3", 3600);
        return { data: { session: currentFakeSession }, error: null };
      },
      async signUp({ email }) {
        if (signUpMode === "duplicate_email") {
          return { data: { session: null, user: { identities: [] } }, error: null };
        }
        if (signUpMode === "pending_confirm") {
          return { data: { session: null, user: { identities: [{ id: "1" }] } }, error: null };
        }
        currentFakeSession = makeFakeSession("auth-test-token-alpha-tab1-0001", 3600);
        return { data: { session: currentFakeSession, user: { identities: [{ id: "1" }] } }, error: null };
      },
      async signInWithPassword({ password }) {
        if (password === "WrongPass123!") {
          return { data: { session: null }, error: { message: "Invalid login credentials" } };
        }
        currentFakeSession = makeFakeSession("auth-test-token-alpha-tab1-0001", 20);
        return { data: { session: currentFakeSession }, error: null };
      },
      async signOut() {
        currentFakeSession = null;
        return { error: null };
      },
      async resetPasswordForEmail(email, opts) {
        resetEmailRequested = `${email}|${opts?.redirectTo ?? ""}`;
        return { error: null };
      },
      async updateUser({ password }) {
        updatedPasswordValue = password;
        currentFakeSession = makeFakeSession("auth-test-token-alpha-refreshed-3", 3600);
        return { error: null };
      },
      async resend({ email }) {
        resendCalledEmail = email;
        return { error: null };
      },
      onAuthStateChange(cb) {
        authListener = cb;
        return { data: { subscription: { unsubscribe() {} } } };
      },
    };

    const localStore = createMemoryStorage();
    const sessionStore = createMemoryStorage();
    sessionStore.setItem("pixtel_supabase_auth_v1", "{\"legacy\":true}");

    let syncedGatewayTokens: string[] = [];
    let recoveryTriggered = false;
    let supersededNotice = "";

    const client1 = new AccountClient({
      authClient: fakeAuth,
      fetchFn: apiFetch,
      storage: localStore,
      legacySessionStorage: sessionStore,
      locationHref: "https://trunglegit.github.io/PixTel/",
      onSessionChange: (token) => {
        if (token) syncedGatewayTokens.push(token);
      },
      onPasswordRecovery: () => {
        recoveryTriggered = true;
      },
      onSessionSuperseded: (msg) => {
        supersededNotice = msg;
      },
    });

    // 3. Register prechecks, duplicate email, pending confirmation + resend
    await assert.rejects(
      client1.register("bad-email", "NewHero", "SecurePassword123!"),
      /email hợp lệ/i
    );
    await assert.rejects(
      client1.register("hero@pixtel.test", "Alpha", "SecurePassword123!"),
      /đã có người sử dụng/i,
      "Precheck rejects duplicate username before creating Supabase account"
    );
    signUpMode = "duplicate_email";
    await assert.rejects(
      client1.register("alpha@pixtel.test", "UniqueNewHero", "SecurePassword123!"),
      /Email này đã được đăng ký/i,
      "Identities=[] duplicate email is caught and explained"
    );
    signUpMode = "pending_confirm";
    const regPending = await client1.register("alpha@pixtel.test", "UniqueNewHero", "SecurePassword123!");
    assert.equal(regPending, null, "Pending email confirmation returns null without session");
    await client1.resendConfirmationEmail("alpha@pixtel.test");
    assert.equal(resendCalledEmail, "alpha@pixtel.test");

    // 4. Forgot password & PASSWORD_RECOVERY reset flow
    await client1.requestPasswordReset("alpha@pixtel.test");
    assert.equal(
      resetEmailRequested,
      "alpha@pixtel.test|https://trunglegit.github.io/PixTel/",
      "Password reset uses clean GitHub Pages redirect URL"
    );
    authListener?.("PASSWORD_RECOVERY", makeFakeSession("auth-test-token-alpha-tab1-0001", 3600));
    assert.equal(recoveryTriggered, true);
    assert.equal(client1.isPasswordRecoveryPending, true);
    const resetAcc = await client1.completePasswordReset("NewBrandPass999!");
    assert.equal(updatedPasswordValue, "NewBrandPass999!");
    assert.equal(resetAcc?.username, "Alpha");
    assert.equal(client1.isPasswordRecoveryPending, false);

    // 5. Wrong password Vietnamese error, Login + Proactive 60s token refresh + restore
    await assert.rejects(
      client1.login("alpha@pixtel.test", "WrongPass123!"),
      /Email hoặc mật khẩu chưa đúng/
    );
    const acc1 = await client1.login("alpha@pixtel.test", "RightPass123!");
    assert.equal(acc1.username, "Alpha");
    const lease1 = client1.sessionLeaseId!;
    assert.ok(lease1, "Login acquires a single-session lease ID");

    // SignIn set expires_in=20s (<60s threshold), so accessToken() proactively refreshes & notifies listener
    const refreshedToken = await client1.accessToken();
    assert.equal(refreshedCount, 1, "accessToken proactively refreshes tokens within 60s of expiry");
    assert.equal(refreshedToken, "auth-test-token-alpha-refreshed-3");
    assert.ok(syncedGatewayTokens.includes("auth-test-token-alpha-refreshed-3"));

    // Restore persists across reload using localStorage session
    const restored = await client1.restore();
    assert.equal(restored?.username, "Alpha");

    // 6. Duplicate Login: Tab 1 on Gateway + CloudSave -> Tab 2 claims session -> Tab 1 kicked & save fenced
    const kickedEvents: string[] = [];
    const gwTab1 = new GameGatewayClient(
      {
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: () => {},
        onError: (msg) => kickedEvents.push(msg),
      },
      (url) => new WebSocket(url.replace("ws://127.0.0.1:8787", wsUrl)) as unknown as WebSocketLike
    );
    await gwTab1.connect("aethel-1", "town", await client1.accessToken() ?? "", client1.sessionLeaseId);
    assert.equal(gwTab1.status, "connected");

    // Tab 1 writes version 1 save using lease1
    const providerTab1 = new HttpCloudSaveProvider(client1, apiFetch);
    const saveV1 = makeSampleSave("Alpha", 120, 4);
    const v1Resp = await providerTab1.putSave(saveV1, 0, "11111111-1111-4111-8111-111111111111");
    assert.equal(v1Resp.version, 1);

    // Tab 2 logs in for the same account
    const fakeAuth2: AccountAuthClient = {
      ...fakeAuth,
      async getSession() {
        return { data: { session: makeFakeSession("auth-test-token-alpha-tab2-0002", 3600) }, error: null };
      },
      async signInWithPassword() {
        return { data: { session: makeFakeSession("auth-test-token-alpha-tab2-0002", 3600) }, error: null };
      },
    };
    const client2 = new AccountClient({ authClient: fakeAuth2, fetchFn: apiFetch });
    await client2.login("alpha@pixtel.test", "RightPass123!");
    const lease2 = client2.sessionLeaseId!;
    assert.notEqual(lease2, lease1, "Second login issues a fresh session lease ID");

    // Tab 1 should receive session_kicked and leave Gateway cleanly
    const waitDeadline = Date.now() + 1_500;
    while (gwTab1.status === "connected" && Date.now() < waitDeadline) {
      await new Promise((r) => setTimeout(r, 20));
    }
    assert.notEqual(gwTab1.status, "connected", "Old Gateway tab is disconnected when new login claims session");
    assert.ok(kickedEvents.some((msg) => msg.includes("cửa sổ hoặc thiết bị khác")));

    // Tab 1 cannot overwrite cloud save with stale lease1
    await assert.rejects(
      providerTab1.putSave(makeSampleSave("StaleAlpha", 9999, 99), 1, "22222222-2222-4222-8222-222222222222"),
      (err: unknown) =>
        err instanceof AccountApiError && err.status === 409 && err.code === "SESSION_SUPERSEDED",
      "Stale session lease is fenced with 409 SESSION_SUPERSEDED"
    );
    assert.ok(supersededNotice.includes("thay thế"), "Tab 1 triggers session superseded handler");

    // Tab 2 writes save version 2 cleanly
    const providerTab2 = new HttpCloudSaveProvider(client2, apiFetch);
    const v2Resp = await providerTab2.putSave(makeSampleSave("AlphaTab2", 250, 6), 1, "33333333-3333-4333-8333-333333333333");
    assert.equal(v2Resp.version, 2);

    // 7. Token Expired 401 Grace in SaveSystem (stops retry loop)
    const expStore = new SaveSystem();
    expStore.setAccountScope("expired-user");
    expStore.setCloudProvider({
      async fetchSave() {
        throw new AccountApiError(401, "Expired", "SESSION_INVALID");
      },
      async putSave() {
        throw new AccountApiError(401, "Expired", "SESSION_INVALID");
      },
      async importLocalSave() {
        throw new AccountApiError(401, "Expired", "SESSION_INVALID");
      },
    });
    assert.equal(expStore.save(makeSampleSave("ExpHero")), true);
    await assert.rejects(expStore.flushCloudSave(), (err: unknown) => err instanceof AccountApiError && err.status === 401);
    assert.equal(expStore.cloudSyncStatus, "session_expired", "401 marks save sync as session_expired instead of retrying infinitely as offline");

    // 8. Guest-to-Account upgrade preserves Guest save & hidden unlocks
    const upgradeStore = new SaveSystem();
    upgradeStore.setAccountScope(null);
    upgradeStore.clear();
    upgradeStore.clearHiddenUnlocks();
    localStorage.removeItem("pixtel_save_guestupgrader");
    localStorage.removeItem("pixtel_hidden_unlocks_v1:account:guestupgrader");
    const guestSave = makeSampleSave("GuestWanderer", 450, 7);
    assert.equal(upgradeStore.save(guestSave), true);
    upgradeStore.saveHiddenUnlocks(["exo_wpn_void_scythe"]);
    assert.equal(upgradeStore.hasGuestProgress(), true);
    const didPromote = upgradeStore.promoteGuestToAccount("GuestUpgrader");
    assert.equal(didPromote, true, "Guest save and hidden unlocks migrate to new account");
    assert.equal(upgradeStore.load()?.player.gold, 450);
    assert.equal(upgradeStore.load()?.player.level, 7);
    assert.deepEqual(upgradeStore.loadHiddenUnlocks(), ["exo_wpn_void_scythe"]);
    upgradeStore.setAccountScope(null);
    assert.equal(upgradeStore.hasGuestProgress(), false, "Guest slot is cleaned after migration");

    // 9. Logout clears server lease cleanly
    await client2.logout();
    assert.equal(client2.account, null);
    assert.equal(client2.sessionLeaseId, null);

    // 10. Rate Limiting (429 + Retry-After) on failed /api/me & /api/auth/precheck
    let got429InvalidAuth = false;
    for (let i = 0; i < 16; i++) {
      const r = await apiFetch("/api/me", {
        headers: { Authorization: "Bearer invalid-token-attempt-1234567890" },
      });
      if (r.status === 429) {
        assert.ok(Number(r.headers.get("retry-after")) >= 1);
        got429InvalidAuth = true;
        break;
      }
    }
    assert.equal(got429InvalidAuth, true, "Repeated invalid Bearer auth triggers 429 rate limit");

    let got429Precheck = false;
    for (let i = 0; i < 25; i++) {
      const r = await apiFetch("/api/auth/precheck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: `UserCheck_${i}` }),
      });
      if (r.status === 429) {
        assert.ok(Number(r.headers.get("retry-after")) >= 1, "429 includes Retry-After header");
        got429Precheck = true;
        break;
      }
    }
    assert.equal(got429Precheck, true, "Excessive precheck requests trigger 429 rate limit");

    client1.dispose();
    client2.dispose();
  } finally {
    await srv.close();
  }

  results.push(
    "PASS · Auth E2E (Redirect URL, Precheck, Forgot/Reset Password, Auto-Refresh, Guest Upgrade, Session Lease Fencing & 429)"
  );
}
