import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ONBOARDING_PALETTE } from "../src/ui/theme/palette";
import { VI } from "../src/i18n/vi";
import { COMMON_PASSWORDS, validateCharacterName, validateEmail, validatePassword, validateUsername } from "../src/systems/validators";
import { getNameBankCount, pickRandomCharacterName } from "../src/data/nameBank";
import { FlowController, InvalidFlowTransitionError } from "../src/ui/flow";
import { SessionStore, type StorageLike } from "../src/systems/sessionStore";
import { LocalAuthApi } from "../src/net/localAuthApi";
import { RemoteAuthApi } from "../src/net/remoteAuthApi";
import { AuthError } from "../src/net/authApi";
import { SupabaseCloudAuthApi, type CloudAuthAccountClient } from "../src/net/supabaseCloudAuthApi";
import { LOCAL_OFFLINE_SERVER_ID, getDefaultServers } from "../src/data/servers";
import { RENAME_TICKET_ITEM_ID } from "../src/config/onboarding";
import { resolveLoginCardVisibility, resolveLoginStateAction } from "../src/ui/LoginScreen";
import { resolveAuthErrorField } from "../src/ui/AuthModal";
import {
  INTRO_CAPTIONS,
  INTRO_TOTAL_DURATION,
  computeReducedParticleCap,
  resolveIntroBeat,
} from "../src/graphics/loginScene";
import { createFrame, clearFrameDirty, createFx } from "../src/vfx/pixelfx/core/index.js";
import * as frameSkipMod from "../src/vfx/pixelfx/fx/pixtel/frame-skip.js";
import * as setAuraMod from "../src/vfx/pixelfx/fx/pixtel/set-aura.js";
import { GAME_NOTICES } from "../src/data/notices";
import { BGM_TRACKS } from "../src/audio/bgmSequencer";
import { CLASSES } from "../src/data/classes";
import { ITEMS, MERCHANT_STOCK } from "../src/data/items";
import { SaveSystem, migrateV2toV3, sanitizeSaveData } from "../src/systems/saveSystem";
import { NameCheckCoordinator } from "../src/ui/ClassSelect";
import { disambiguateCoopDisplayName } from "../src/ui/CoopModal";
import { DEFAULT_HERO_NAME } from "../src/utils/playerName";
import { startCoopServer } from "../server/coopServer";

function makeStorage(opts: { throwOnWrite?: boolean } = {}): StorageLike & { rawMap: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    rawMap: map,
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (opts.throwOnWrite) {
        throw new Error("QuotaExceededError");
      }
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

export async function runOnboardingTestSuite(results: string[]): Promise<void> {
  // 1. Palette & i18n sanity
  {
    const uniqueColors = new Set(Object.values(ONBOARDING_PALETTE));
    assert.ok(uniqueColors.size <= 32, `Palette must have <= 32 unique colors, got ${uniqueColors.size}`);
    assert.ok(VI.login.subtitle === "where player becomes hero");
    assert.ok(VI.login.defaultServerName === "Máy chủ Cục bộ (Offline)");
    assert.ok(VI.name.fixedNote.includes("MỘT LẦN"));
  }

  // 2. Validators: email, username, password, character name boundaries
  {
    assert.equal(validateEmail("Player.Hero+1@GMAIL.COM ").ok, true);
    assert.equal(validateEmail("Player.Hero+1@GMAIL.COM ").normalized, "player.hero+1@gmail.com");
    assert.equal(validateEmail("bad..dot@gmail.com").ok, false);
    assert.equal(validateEmail(`${"a".repeat(250)}@x.co`).ok, false);

    assert.equal(validateUsername("abc").ok, false, "3 chars must fail");
    assert.equal(validateUsername("abcd").ok, true, "4 chars boundary must pass");
    assert.equal(validateUsername("a".repeat(20)).ok, true, "20 chars boundary must pass");
    assert.equal(validateUsername("a".repeat(21)).ok, false, "21 chars boundary must fail");
    assert.equal(validateUsername("9hero").ok, false, "Cannot start with digit");
    assert.equal(validateUsername("admin").code, "USERNAME_BANNED");

    assert.ok(COMMON_PASSWORDS.size >= 100, "Weak password dictionary >= 100 entries");
    assert.equal(validatePassword("abc1234").ok, false, "7 chars fail");
    assert.equal(validatePassword("onlyletters").ok, false, "No digits fail");
    assert.equal(validatePassword("12345678").ok, false, "Common/no letter fail");
    assert.equal(validatePassword("Pixtel123").ok, false, "In common password list");
    assert.equal(validatePassword("AethelHero#99").ok, true, "Strong password passes");

    assert.equal(validateCharacterName("A").code, "TOO_SHORT", "1 char fails");
    assert.equal(validateCharacterName("An").ok, true, "2 chars passes");
    assert.equal(validateCharacterName("Quang Khải").ok, true, "Vietnamese accents + 1 space passes");
    assert.equal(validateCharacterName("  Quang   Khải  ").normalized, "Quang Khải", "Collapses multiple spaces");
    assert.equal(validateCharacterName("Lữ  Khách9").ok, true, "Single space + digits allowed");
    assert.equal(validateCharacterName("A".repeat(12)).ok, true, "12 chars boundary passes");
    assert.equal(validateCharacterName("A".repeat(13)).code, "TOO_LONG", "13 chars fails");
    assert.equal(validateCharacterName("A B C").code, "INVALID_CHAR", "Multiple words with 2 spaces fail");
    assert.equal(validateCharacterName("123456").code, "INVALID_CHAR", "All digits fail");
    assert.equal(validateCharacterName("Hỏa🔥").code, "INVALID_CHAR", "Emoji fails");
    assert.equal(validateCharacterName("АdminHero").code, "INVALID_CHAR", "Cyrillic homoglyph А fails");
    assert.equal(validateCharacterName("d1t m3").code, "BANNED", "Leetspeak banned word fails");
    assert.equal(validateCharacterName("Đm").code, "BANNED", "Vietnamese token banned fails");
    assert.equal(validateCharacterName("Elian").code, "RESERVED", "Story NPC name reserved");
    assert.equal(validateCharacterName("The Eraser").code, "RESERVED", "Boss name reserved");
  }

  // 3. Name bank >= 200 per gender & avoids immediate repeats
  {
    assert.ok(getNameBankCount("male") >= 200);
    assert.ok(getNameBankCount("female") >= 200);
    const first = pickRandomCharacterName("female", "", () => 0.25);
    const second = pickRandomCharacterName("female", first, () => 0.25);
    assert.notEqual(first.toLowerCase(), second.toLowerCase());
    assert.equal(validateCharacterName(first).ok, true);
  }

  // 4. Flow state machine & cleanup hooks
  {
    const flow = new FlowController("boot");
    let cleanedUp = 0;
    assert.throws(() => flow.transition("PLAY_ENTER_GAME"), InvalidFlowTransitionError);
    assert.equal(flow.transition("BOOT_READY"), "login");
    flow.registerCleanup("login", () => {
      cleanedUp += 1;
    });
    assert.equal(flow.transition("OPEN_AUTH"), "auth");
    assert.equal(cleanedUp, 1, "Leaving login invokes registered cleanup");
    assert.equal(flow.transition("AUTH_NEED_CHARACTER"), "createCharacter");
    assert.throws(() => flow.transition("CLOSE_AUTH"), InvalidFlowTransitionError);
    assert.equal(flow.transition("CHARACTER_CREATED"), "game");
    assert.equal(flow.transition("RETURN_LOGIN"), "login");
    flow.dispose();
  }

  // 5. SessionStore persistence, memory fallback & room code
  {
    const quotaStore = makeStorage({ throwOnWrite: true });
    const warnings: string[] = [];
    const storeWithQuota = new SessionStore({ localStore: quotaStore, sessionStore: makeStorage(), enableCrossTabSync: false });
    storeWithQuota.onStorageWarning((msg) => warnings.push(msg));
    storeWithQuota.setPendingRoomInvite("px9a2b");
    assert.equal(warnings.length, 1);
    assert.ok(storeWithQuota.isMemoryFallback);
    assert.equal(storeWithQuota.consumePendingRoomInvite(), "PX9A2B");
    assert.equal(storeWithQuota.peekPendingRoomInvite(), "");
    storeWithQuota.dispose();

    const backingLocal = makeStorage();
    const s1 = new SessionStore({ localStore: backingLocal, sessionStore: makeStorage(), enableCrossTabSync: false });
    const devId = s1.getDeviceId();
    assert.ok(devId.length >= 32);
    s1.dispose();
    const s2 = new SessionStore({ localStore: backingLocal, sessionStore: makeStorage(), enableCrossTabSync: false });
    assert.equal(s2.getDeviceId(), devId, "Guest device UUID persists across reloads");
    s2.dispose();
  }

  // 6. LocalAuthApi: PBKDF2 hashing, lockout, race condition, guest upgrade & rename ticket
  {
    let nowMs = 1_000_000;
    const dbStore = makeStorage();
    const sessStore = new SessionStore({
      localStore: makeStorage(),
      sessionStore: makeStorage(),
      clock: () => nowMs,
      enableCrossTabSync: false,
    });
    const api = new LocalAuthApi({
      sessionStore: sessStore,
      storage: dbStore,
      clock: () => nowMs,
    });

    const regSess = await api.register("Hero1@Gmail.com", "Hero_Alpha", "StrongPass99");
    assert.equal(regSess.kind, "user");
    const rawDb = dbStore.rawMap.get("pixtel_local_auth_db_v1") ?? "";
    assert.equal(rawDb.includes("StrongPass99"), false, "Plaintext password must never be stored");

    // Wrong credentials -> lockout after 5 fails
    for (let i = 0; i < 4; i++) {
      await assert.rejects(
        () => api.login("Hero_Alpha", "WrongPass99"),
        (err: unknown) => err instanceof AuthError && err.code === "INVALID_CREDENTIALS"
      );
    }
    await assert.rejects(
      () => api.login("Hero_Alpha", "WrongPass99"),
      (err: unknown) => err instanceof AuthError && err.code === "ACCOUNT_LOCKED" && err.retryAfterSec === 30
    );

    nowMs += 31_000;
    await api.login("hero1@gmail.com", "StrongPass99");

    // Atomic createCharacter race between two sessions with accents/case equivalence ("Hỏa Long" vs "hoa long")
    const sessStoreB = new SessionStore({
      localStore: makeStorage(),
      sessionStore: makeStorage(),
      clock: () => nowMs,
      enableCrossTabSync: false,
    });
    const apiB = new LocalAuthApi({ sessionStore: sessStoreB, storage: dbStore, clock: () => nowMs });
    await apiB.register("hero2@gmail.com", "Hero_Beta", "StrongPass88");

    const raceOutcomes = await Promise.allSettled([
      api.createCharacter({ classId: "prism_knight", gender: "male", name: "Hỏa Long", idempotencyKey: "k1" }),
      apiB.createCharacter({ classId: "chroma_mage", gender: "female", name: "hoa long", idempotencyKey: "k2" }),
    ]);
    const okCount = raceOutcomes.filter((r) => r.status === "fulfilled").length;
    const failCount = raceOutcomes.filter((r) => r.status === "rejected").length;
    assert.equal(okCount, 1, "Exactly one concurrent duplicate name creation succeeds");
    assert.equal(failCount, 1);

    // Rename without ticket fails; with 1 ticket consumes 1 and succeeds; duplicate fails and refunds
    let tickets = 0;
    api.setTicketHandlers(
      (id) => {
        if (id !== RENAME_TICKET_ITEM_ID || tickets <= 0) return false;
        tickets -= 1;
        return true;
      },
      () => {
        tickets += 1;
      }
    );
    await assert.rejects(
      () => api.renameCharacter("Lữ Phong", RENAME_TICKET_ITEM_ID),
      (err: unknown) => err instanceof AuthError && err.code === "MISSING_RENAME_TICKET"
    );

    tickets = 1;
    const winnerChar = await api.getCharacter();
    if (winnerChar) {
      const renamed = await api.renameCharacter("Lữ Phong", RENAME_TICKET_ITEM_ID);
      assert.equal(renamed.name, "Lữ Phong");
      assert.equal(renamed.nameChangeCount, 1);
      assert.equal(tickets, 0, "Exactly 1 rename ticket consumed");
    }

    // Guest login + linkEmail preserves character
    const guestStore = new SessionStore({
      localStore: makeStorage(),
      sessionStore: makeStorage(),
      clock: () => nowMs,
      enableCrossTabSync: false,
    });
    const guestApi = new LocalAuthApi({ sessionStore: guestStore, storage: dbStore, clock: () => nowMs });
    await guestApi.guestLogin("dev-uuid-12345678");
    const guestChar = await guestApi.createCharacter({
      classId: "bit_rogue",
      gender: "female",
      name: "Nguyệt Ảnh",
    });
    const linked = await guestApi.linkEmail("guest_upgrade@gmail.com", "GuestUpgraded", "StrongPass77");
    assert.equal(linked.kind, "user");
    const preserved = await guestApi.getCharacter();
    assert.equal(preserved?.name, guestChar.name);
    assert.equal(preserved?.accountId, linked.accountId);

    // Refresh token rotation
    const oldRefresh = linked.refreshToken;
    const refreshed = await guestApi.refresh();
    assert.notEqual(refreshed.refreshToken, oldRefresh);

    sessStore.dispose();
    sessStoreB.dispose();
    guestStore.dispose();
  }

  // 7. Step B2: Login 4-row state matrix, switch account save preservation, particle FPS scaling & audio tracks
  {
    assert.deepEqual(resolveLoginStateAction("none", false), {
      showSwitchAccount: false,
      playAction: "open_auth",
    });
    assert.deepEqual(resolveLoginStateAction("none", true), {
      showSwitchAccount: false,
      playAction: "open_auth",
    });
    assert.deepEqual(resolveLoginStateAction("valid", false), {
      showSwitchAccount: true,
      playAction: "create_character",
    });
    assert.deepEqual(resolveLoginStateAction("valid", true), {
      showSwitchAccount: true,
      playAction: "enter_game",
    });
    assert.deepEqual(resolveLoginStateAction("expired", true), {
      showSwitchAccount: false,
      playAction: "refresh_or_auth",
    });

    // Particle auto-scaling when FPS < 50 for >= 2.0s continuously
    let fpsState = { lowFpsSeconds: 0, maxCap: 160, activeCap: 160 };
    fpsState = computeReducedParticleCap(fpsState, 44, 1.0);
    assert.equal(fpsState.activeCap, 160, "Does not reduce before 2s window");
    fpsState = computeReducedParticleCap(fpsState, 44, 1.2);
    assert.ok(fpsState.activeCap < 160, "Reduces particle cap after 2s < 50fps");
    // Reset timer when FPS recovers
    fpsState = computeReducedParticleCap(fpsState, 60, 0.5);
    assert.equal(fpsState.lowFpsSeconds, 0);

    // Expired refresh -> failure leaves logout/clear ready; switch account keeps save/character in DB
    const dbStore = makeStorage();
    const sStore = new SessionStore({ localStore: makeStorage(), sessionStore: makeStorage(), enableCrossTabSync: false });
    const api = new LocalAuthApi({ sessionStore: sStore, storage: dbStore });
    await api.register("switchkeep@gmail.com", "KeepSaveUser", "StrongPass99");
    await api.createCharacter({ classId: "pixel_tinker", gender: "male", name: "Bạch Vũ" });
    await api.logout();
    assert.equal(sStore.getSessionStatus(), "none", "Session cleared after switch-account logout");
    await api.login("KeepSaveUser", "StrongPass99");
    const savedChar = await api.getCharacter();
    assert.equal(savedChar?.name, "Bạch Vũ", "Switch account logout does not erase account character data");
    sStore.dispose();

    assert.ok(GAME_NOTICES.length >= 1);
    assert.equal(VI.login.noticesEmpty, "Chưa có thông báo");
    assert.ok(BGM_TRACKS.login && BGM_TRACKS.create, "Login & Create 8-bit BGM tracks exist");
  }

  // ── 7. AuthModal Error Field Mapping ──
  assert.equal(resolveAuthErrorField("EMAIL_TAKEN", "register"), "email");
  assert.equal(resolveAuthErrorField("USERNAME_TAKEN", "linkEmail"), "username");
  assert.equal(resolveAuthErrorField("USERNAME_TAKEN", "login"), "identifier");
  assert.equal(resolveAuthErrorField("WEAK_PASSWORD", "register"), "password");
  assert.equal(resolveAuthErrorField("ACCOUNT_LOCKED", "login"), "form");

  // ── 8. Live Auth Server + RemoteAuthApi Integration & Security ──
  {
    let liveNow = 1_780_000_000_000;
    const srv = await startCoopServer(0, "127.0.0.1", {
      onboardingAuthMemoryOnly: true,
      onboardingClock: () => liveNow,
      onboardingRateLimit: false,
      allowedOrigins: ["http://127.0.0.1:4173"],
      allowPreviewOrigins: false,
    });

    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const storeA = new SessionStore({ localStore: makeStorage(), sessionStore: makeStorage(), enableCrossTabSync: false, clock: () => liveNow });
    const storeB = new SessionStore({ localStore: makeStorage(), sessionStore: makeStorage(), enableCrossTabSync: false, clock: () => liveNow });
    const storeGuest = new SessionStore({ localStore: makeStorage(), sessionStore: makeStorage(), enableCrossTabSync: false, clock: () => liveNow });

    const remoteA = new RemoteAuthApi({ baseUrl, serverId: "aethel-1", sessionStore: storeA });
    const remoteB = new RemoteAuthApi({ baseUrl, serverId: "aethel-1", sessionStore: storeB });
    const remoteGuest = new RemoteAuthApi({ baseUrl, serverId: "aethel-1", sessionStore: storeGuest });

    try {
      // 8a. Servers list
      const servers = await remoteA.getServers();
      assert.ok(servers.some((s) => s.id === "aethel-1" && s.kind === "online"));

      // 8b. Registration & validation
      await assert.rejects(
        () => remoteA.register("bad-email", "LiveUser1", "Str0ngPass99"),
        (e: unknown) => e instanceof AuthError && e.code === "INVALID_EMAIL"
      );
      await assert.rejects(
        () => remoteA.register("livea@gmail.com", "LiveUser1", "password123"),
        (e: unknown) => e instanceof AuthError && e.code === "WEAK_PASSWORD"
      );
      const sessA = await remoteA.register("livea@gmail.com", "LiveUser1", "Str0ngPass99");
      storeA.setSession(sessA);

      await assert.rejects(
        () => remoteB.register("LIVEA@gmail.com", "LiveUser2", "Str0ngPass99"),
        (e: unknown) => e instanceof AuthError && e.code === "EMAIL_TAKEN"
      );
      await assert.rejects(
        () => remoteB.register("liveb@gmail.com", "liveuser1", "Str0ngPass99"),
        (e: unknown) => e instanceof AuthError && e.code === "USERNAME_TAKEN"
      );
      const sessB = await remoteB.register("liveb@gmail.com", "LiveUser2", "Str0ngPass99");
      storeB.setSession(sessB);

      // 8c. Login by email & username + exponential lockout (30s -> 60s)
      const byEmail = await remoteA.login("LIVEA@gmail.com", "Str0ngPass99");
      assert.equal(byEmail.accountId, sessA.accountId);
      const byUser = await remoteA.login("LiveUser1", "Str0ngPass99");
      assert.equal(byUser.accountId, sessA.accountId);

      for (let i = 0; i < 4; i++) {
        await assert.rejects(
          () => remoteA.login("liveuser1", "WrongPass99"),
          (e: unknown) => e instanceof AuthError && e.code === "INVALID_CREDENTIALS"
        );
      }
      await assert.rejects(
        () => remoteA.login("liveuser1", "WrongPass99"),
        (e: unknown) => e instanceof AuthError && e.code === "ACCOUNT_LOCKED" && (e.retryAfterSec ?? 0) >= 30
      );
      // Still locked right away even with correct password
      await assert.rejects(
        () => remoteA.login("liveuser1", "Str0ngPass99"),
        (e: unknown) => e instanceof AuthError && e.code === "ACCOUNT_LOCKED"
      );
      // Advance clock past first lockout -> next 5 fails triggers >= 60s lockout
      liveNow += 31_000;
      for (let i = 0; i < 4; i++) {
        await assert.rejects(
          () => remoteA.login("liveuser1", "WrongPass99"),
          (e: unknown) => e instanceof AuthError && e.code === "INVALID_CREDENTIALS"
        );
      }
      await assert.rejects(
        () => remoteA.login("liveuser1", "WrongPass99"),
        (e: unknown) => e instanceof AuthError && e.code === "ACCOUNT_LOCKED" && (e.retryAfterSec ?? 0) >= 60
      );
      liveNow += 61_000;
      const freshSessA = await remoteA.login("liveuser1", "Str0ngPass99");
      storeA.setSession(freshSessA);

      // 8d. Rotating refresh token & reuse detection revokes family
      const oldRefresh = freshSessA.refreshToken;
      const rotated = await remoteA.refresh();
      assert.notEqual(rotated.refreshToken, oldRefresh);
      // Attempting to reuse oldRefresh triggers reuse detection -> SESSION_EXPIRED & revokes rotated token too!
      storeA.setSession({ ...freshSessA, refreshToken: oldRefresh });
      await assert.rejects(
        () => remoteA.refresh(),
        (e: unknown) => e instanceof AuthError && e.code === "SESSION_EXPIRED"
      );
      storeA.setSession({ ...rotated });
      await assert.rejects(
        () => remoteA.refresh(),
        (e: unknown) => e instanceof AuthError && e.code === "SESSION_EXPIRED"
      );
      // Re-login A cleanly
      storeA.setSession(await remoteA.login("liveuser1", "Str0ngPass99"));

      // 8e. Guest login -> create character -> linkEmail preserves accountId & character
      const guestSess = await remoteGuest.guestLogin("dev-uuid-server-test-1");
      storeGuest.setSession(guestSess);
      const guestChar = await remoteGuest.createCharacter({
        classId: "bit_rogue",
        gender: "female",
        name: "Bóng Đêm",
      });
      assert.equal(guestChar.name, "Bóng Đêm");
      const linkedSess = await remoteGuest.linkEmail("upgraded@gmail.com", "UpgradedHero", "Upgraded99!");
      storeGuest.setSession(linkedSess);
      assert.equal(linkedSess.accountId, guestSess.accountId);
      assert.equal(linkedSess.kind, "user");
      assert.equal((await remoteGuest.getCharacter())?.name, "Bóng Đêm");
      await assert.rejects(
        () => remoteGuest.linkEmail("again@gmail.com", "UpgradedHero2", "Upgraded99!"),
        (e: unknown) => e instanceof AuthError && e.code === "NOT_GUEST"
      );

      // 8f. CheckName, Idempotency & Concurrent Character Name Race
      assert.deepEqual(await remoteA.checkName("X"), { ok: false, reason: "TOO_SHORT" });
      assert.deepEqual(await remoteA.checkName("Elian"), { ok: false, reason: "RESERVED" });
      assert.deepEqual(await remoteA.checkName("Hỏa Long"), { ok: true });

      const race = await Promise.allSettled([
        remoteA.createCharacter({
          classId: "prism_knight",
          gender: "male",
          name: "Tranh Tên",
          idempotencyKey: "race-idem-a",
        }),
        remoteB.createCharacter({
          classId: "chroma_mage",
          gender: "female",
          name: "tranh tên",
          idempotencyKey: "race-idem-b",
        }),
      ]);
      const fulfilledCount = race.filter((r) => r.status === "fulfilled").length;
      const rejectedReasons = race
        .filter((r): r is PromiseRejectedResult => r.status === "rejected")
        .map((r) => (r.reason as AuthError).code);
      assert.equal(fulfilledCount, 1, "Exactly one racer claims the unique character name");
      assert.deepEqual(rejectedReasons, ["NAME_TAKEN"]);

      // Replaying same idempotencyKey for whichever succeeded returns cached profile; ensure other creates distinct name
      if (race[0].status === "fulfilled") {
        const idemReplay = await remoteA.createCharacter({
          classId: "prism_knight",
          gender: "male",
          name: "Tranh Tên",
          idempotencyKey: "race-idem-a",
        });
        assert.equal(idemReplay.name, "Tranh Tên");
        await assert.rejects(
          () => remoteA.createCharacter({ classId: "prism_knight", gender: "male", name: "Tên Mới" }),
          (e: unknown) => e instanceof AuthError && e.code === "CHARACTER_EXISTS"
        );
        await remoteB.createCharacter({ classId: "chroma_mage", gender: "female", name: "Hải Đăng" });
      } else {
        await remoteA.createCharacter({ classId: "prism_knight", gender: "male", name: "Minh Quân" });
      }

      // 8g. Rename Ticket Authority & Save Anti-Tamper Check
      const charABefore = await remoteA.getCharacter();
      assert.ok(charABefore);
      await assert.rejects(
        () => remoteA.renameCharacter("Đổi Mới", RENAME_TICKET_ITEM_ID),
        (e: unknown) => e instanceof AuthError && e.code === "MISSING_RENAME_TICKET"
      );

      await srv.onboardingAuth.grantRenameTicket(storeA.getSession()!.accountId, "aethel-1", 1);
      // Collide with Bóng Đêm -> NAME_TAKEN and ticket must NOT be consumed!
      await assert.rejects(
        () => remoteA.renameCharacter("bóng đêm", RENAME_TICKET_ITEM_ID),
        (e: unknown) => e instanceof AuthError && e.code === "NAME_TAKEN"
      );
      const renamedA = await remoteA.renameCharacter("Thiên Phong", RENAME_TICKET_ITEM_ID);
      assert.equal(renamedA.name, "Thiên Phong");
      assert.equal(renamedA.nameChangeCount, 1);

      // Ticket was consumed on success -> 2nd rename denied
      await assert.rejects(
        () => remoteA.renameCharacter("Thiên Vũ", RENAME_TICKET_ITEM_ID),
        (e: unknown) => e instanceof AuthError && e.code === "MISSING_RENAME_TICKET"
      );

      // Save anti-tamper: forging another name without rename ticket -> 403 SAVE_TAMPERED
      await assert.rejects(
        () => remoteA.syncSaveIntegrity({ player: { name: "Tên Giả Mạo", gold: 9999 } }),
        (e: unknown) => e instanceof AuthError && e.code === "SAVE_TAMPERED"
      );
      const cleanSync = await remoteA.syncSaveIntegrity({ player: { name: "Thiên Phong", gold: 600 } });
      assert.equal(cleanSync.ok, true);

      // 8h. Disallowed CORS Origin blocked with 403
      const corsRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Origin": "https://evil.example",
        },
        body: JSON.stringify({ identifier: "LiveUser1", password: "Str0ngPass99" }),
      });
      assert.equal(corsRes.status, 403, "Disallowed Origin must be rejected with HTTP 403");
    } finally {
      storeA.dispose();
      storeB.dispose();
      storeGuest.dispose();
      await srv.close();
    }
  }

  // ── 9. Step B4: Data Metadata, Save V2->V3 Migration, Corrupt Backup, Quota, Coop & Race Guard ──
  {
    // 9a. Classes & rename_ticket item metadata
    for (const cls of CLASSES) {
      assert.ok(cls.primaryElement, `${cls.id} has primaryElement`);
      assert.ok(cls.blurb.length >= 20, `${cls.id} has Vietnamese blurb`);
      assert.ok(cls.traits.length >= 10, `${cls.id} has traits`);
      assert.ok(cls.difficulty >= 1 && cls.difficulty <= 5, `${cls.id} has difficulty 1..5`);
    }
    const ticket = ITEMS[RENAME_TICKET_ITEM_ID];
    assert.ok(ticket && ticket.consumableKind === "rename_ticket");
    assert.equal(ticket.buyPrice, 500);
    assert.ok(MERCHANT_STOCK.includes(RENAME_TICKET_ITEM_ID));

    // 9b. Save V2->V3 migration (named vs nameless vs not-migrated-twice)
    const v2Named = {
      version: 2,
      savedAt: 1700000000,
      classId: "chroma_mage",
      player: {
        name: "Lâm Vũ",
        x: 1200,
        y: 1200,
        hp: 140,
        level: 4,
        xp: 25,
        xpNext: 150,
        gold: 250,
        overdrive: 40,
        respawnWaypointId: "wp_town",
      },
      equipment: {},
      bag: [],
      unlockedWaypoints: ["wp_town"],
      openedChests: [],
      quests: {},
      stats: { kills: 5, mined: 1, chestsOpened: 1, bossesDefeated: 0 },
    };
    const v3Named = migrateV2toV3(v2Named);
    assert.ok(v3Named);
    assert.equal(v3Named.version, 3);
    assert.equal(v3Named.schemaVersion, 3);
    assert.equal(v3Named.player.gender, "male");
    assert.equal(v3Named.character?.name, "Lâm Vũ");
    assert.equal(v3Named.character?.nameLocked, true);
    assert.equal(migrateV2toV3(v3Named), null, "V3 save is never migrated twice");

    const v2Nameless = { ...v2Named, player: { ...v2Named.player, name: DEFAULT_HERO_NAME } };
    const v3Nameless = sanitizeSaveData(v2Nameless);
    assert.equal(v3Nameless?.character?.nameLocked, false, "Default-named legacy save stays unlocked for 1-time naming");

    const v2BlankName = { ...v2Named, player: { ...v2Named.player, name: "" } };
    const v3BlankName = sanitizeSaveData(v2BlankName);
    assert.equal(v3BlankName?.character?.nameLocked, false, "Blank-named legacy save stays unlocked for 1-time naming");

    // 9c. Corrupt JSON backup + QuotaExceeded warning + guest->user scope migration
    const backing = new Map<string, string>();
    let failWrites = false;
    const mockStorage: Storage = {
      get length() {
        return backing.size;
      },
      key(idx: number) {
        return Array.from(backing.keys())[idx] ?? null;
      },
      getItem(k: string) {
        return backing.get(k) ?? null;
      },
      setItem(k: string, v: string) {
        if (failWrites) throw new Error("QuotaExceededError");
        backing.set(k, v);
      },
      removeItem(k: string) {
        backing.delete(k);
      },
      clear() {
        backing.clear();
      },
    };
    const saveSys = new SaveSystem({ localStorage: mockStorage });
    saveSys.setAccountScope("acc_save_test");
    const warnings: string[] = [];
    saveSys.onStorageWarning((msg) => warnings.push(msg));

    backing.set("pixtel_save_acc_save_test", "{broken-json");
    const loadedCorrupt = saveSys.load();
    assert.equal(loadedCorrupt, null);
    assert.ok(saveSys.lastCorruptBackupKey && backing.get(saveSys.lastCorruptBackupKey) === "{broken-json");
    assert.equal(warnings[0], VI.errors.CORRUPT_SAVE);

    // Write valid save then trigger QuotaExceeded
    assert.equal(saveSys.save(v3Named), true);
    failWrites = true;
    saveSys.save(v3Named);
    assert.equal(warnings.at(-1), VI.errors.STORAGE_FULL);

    // Guest scope save migration to linked user accountId preserves progress
    failWrites = false;
    const guestSaveSys = new SaveSystem({ localStorage: mockStorage });
    guestSaveSys.setAccountScope("guest_dev_999");
    assert.equal(guestSaveSys.save(v3Named), true);
    assert.equal(guestSaveSys.hasUnlockedLegacyName(), false);
    assert.equal(guestSaveSys.migrateAccountScopeData("guest_dev_999", "loc_usr_linked999"), true);
    assert.equal(guestSaveSys.getAccountScope(), "loc_usr_linked999");
    const migratedSave = guestSaveSys.load();
    assert.equal(migratedSave?.character?.name, "Lâm Vũ");
    assert.equal(migratedSave?.accountId, "loc_usr_linked999");

    // Unlocked legacy save detection triggers 1-time naming prompt
    guestSaveSys.setAccountScope("loc_usr_legacy_nameless");
    assert.equal(guestSaveSys.save(v3Nameless!), true);
    assert.equal(guestSaveSys.hasUnlockedLegacyName(), true);

    // 9d. Offline Co-op display name disambiguation
    assert.equal(disambiguateCoopDisplayName("Minh", "acc_A1B2C3", ["Tuấn"]), "Minh");
    assert.equal(disambiguateCoopDisplayName("Minh", "acc_A1B2C3", ["minh"]), "Minh#B2C3");

    // 9e. NameCheckCoordinator stale response & AbortController cancellation
    const seenEvents: string[] = [];
    let reqCount = 0;
    const coord = new NameCheckCoordinator({
      debounceMs: 25,
      checkRemote: (name, signal) =>
        new Promise((resolve, reject) => {
          reqCount += 1;
          const myReq = reqCount;
          const delay = myReq === 1 ? 80 : 15; // First request is slower than second!
          const timer = setTimeout(() => {
            if (signal.aborted) {
              reject(new DOMException("Aborted", "AbortError"));
              return;
            }
            resolve({ ok: name !== "Đã Dùng", reason: name === "Đã Dùng" ? "TAKEN" : undefined });
          }, delay);
          signal.addEventListener("abort", () => {
            clearTimeout(timer);
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
      onChecking: (n) => seenEvents.push(`checking:${n}`),
      onValid: (n) => seenEvents.push(`valid:${n}`),
      onInvalid: (code, n) => seenEvents.push(`invalid:${code}:${n}`),
    });

    coord.evaluate("Đã Dùng", true); // starts slow req #1 (80ms)
    await new Promise((r) => setTimeout(r, 10));
    coord.evaluate("Ánh Sáng", true); // aborts req #1, runs faster req #2 (15ms)
    await new Promise((r) => setTimeout(r, 110));
    assert.ok(seenEvents.includes("valid:Ánh Sáng"));
    assert.ok(!seenEvents.some((e) => e.includes("Đã Dùng") && e.startsWith("invalid:")), "Stale aborted response ignored");
  }

  // ── 10. GBA Cinematic Intro, Mobile HUD/Touch Declutter & [E] VFX Dirty-Rect Optimization ──
  {
    assert.equal(resolveIntroBeat(-0.5), 0);
    assert.equal(resolveIntroBeat(0), 1);
    assert.equal(resolveIntroBeat(1.2), 1);
    assert.equal(resolveIntroBeat(2.5), 2);
    assert.equal(resolveIntroBeat(5.1), 3);
    assert.equal(resolveIntroBeat(6.9), 4);
    assert.equal(resolveIntroBeat(INTRO_TOTAL_DURATION), 0);
    assert.ok(INTRO_CAPTIONS[1].includes("PIXTEL") && INTRO_CAPTIONS[3].includes("ERASER"));

    // Verify [E] skill VFX hasBack flag & sub-rectangle dirty tracking + O(dirty) clearFrameDirty
    const skipFx = createFx(frameSkipMod, { x: 320, y: 180 });
    const auraFx = createFx(setAuraMod, { x: 320, y: 180 });
    assert.equal(skipFx.hasBack, false, "[E] frame-skip skips empty back-layer GPU upload");
    assert.equal(auraFx.hasBack, true, "Dual-layer set-aura preserves back-layer rendering");

    const bigFrame = createFrame(640, 360, 0, 0);
    skipFx.update(0.18);
    skipFx.draw(bigFrame, "front");
    assert.ok(bigFrame.cx0 <= bigFrame.cx1 && bigFrame.cy0 <= bigFrame.cy1, "Painter records dirty color rect");
    const dirtyArea = (bigFrame.cx1 - bigFrame.cx0 + 1) * (bigFrame.cy1 - bigFrame.cy0 + 1);
    assert.ok(dirtyArea < 640 * 360 * 0.25, `Dirty rect (${dirtyArea}px) is tightly bounded vs full 640x360 (${640 * 360}px)`);

    clearFrameDirty(bigFrame);
    let residual = 0;
    for (let i = 0; i < bigFrame.color.length; i++) {
      if (bigFrame.color[i] !== 0 || bigFrame.light[i] !== 0) residual++;
    }
    assert.equal(residual, 0, "clearFrameDirty zeroes 100% of previously painted color & light pixels");
    assert.ok(bigFrame.cx1 < bigFrame.cx0 && bigFrame.lx1 < bigFrame.lx0, "Dirty bounds reset after clearFrameDirty");

    // Verify mobile layout & GBA intro DOM hooks + 100dvh viewport protection
    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf8");
    const styleCss = fs.readFileSync(path.resolve(process.cwd(), "style.css"), "utf8");
    const hudCss = fs.readFileSync(path.resolve(process.cwd(), "src/ui/hudPreGameRedesign.css"), "utf8");
    for (const id of [
      "hud-btn-mobile-menu",
      "hud-mobile-menu-badge",
      "touch-btn-potion",
      "touch-potion-sub",
      "btn-login-intro",
      "login-intro-bar",
      "btn-login-skip-intro",
    ]) {
      assert.ok(indexHtml.includes(`id="${id}"`), `Mobile/Intro DOM hook #${id} present in index.html`);
    }
    assert.ok(styleCss.includes("100dvh"), "style.css uses dynamic viewport height (100dvh) to prevent mobile URL bar clipping");
    assert.ok(hudCss.includes(".mobile-menu-open"), "hudPreGameRedesign.css styles collapsible mobile ☰ menu drawer");
  }

  // ── 11. Supabase Cloud Shards, SupabaseCloudAuthApi Lifecycle & Static Headers ──
  {
    const cloudDefaultServers = getDefaultServers("", "https://example.supabase.co/functions/v1/pixtel-api");
    assert.equal(cloudDefaultServers.length, 6, "5 Supabase Cloud Shards + 1 local offline server returned");
    assert.equal(cloudDefaultServers[0].id, "aethel-1");
    assert.equal(cloudDefaultServers[0].kind, "online");
    assert.equal(cloudDefaultServers[0].authMode, "supabase");
    assert.equal(cloudDefaultServers[5].id, LOCAL_OFFLINE_SERVER_ID);

    const noBackendServers = getDefaultServers("", "");
    assert.equal(noBackendServers.length, 1);
    assert.equal(noBackendServers[0].id, LOCAL_OFFLINE_SERVER_ID);

    const headersText = fs.readFileSync(path.resolve(process.cwd(), "public/_headers"), "utf8");
    assert.ok(headersText.includes("microphone=(self)"), "public/_headers allows same-origin microphone access");

    const storeStorage = makeStorage();
    const charStorage = makeStorage();
    const localDbStorage = makeStorage();
    const store = new SessionStore({ localStore: storeStorage, sessionStore: makeStorage(), enableCrossTabSync: false });
    let activeAccount: { id: string; username: string } | null = null;
    let activeToken: string | null = null;
    let ticketBag = 1;

    const mockAccountClient: CloudAuthAccountClient = {
      get account() {
        return activeAccount;
      },
      async register(email, username, password) {
        if (password.length < 10) {
          throw new Error("Mật khẩu phải dài 10–128 ký tự.");
        }
        activeAccount = { id: `sb_u_${username.toLowerCase()}`, username };
        activeToken = `jwt_${email}`;
        return activeAccount;
      },
      async login(identifier) {
        const uname = identifier.includes("@") ? identifier.split("@")[0] : identifier;
        activeAccount = { id: `sb_u_${uname.toLowerCase()}`, username: uname };
        activeToken = `jwt_${uname}`;
        return activeAccount;
      },
      async logout() {
        activeAccount = null;
        activeToken = null;
      },
      async restore() {
        return activeAccount;
      },
      async accessToken() {
        return activeToken;
      },
      async fetchDirectSupabaseSave() {
        return { save: null, version: 0, updatedAt: null };
      },
    };

    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });

    const cloudApi = new SupabaseCloudAuthApi({
      serverId: "aethel-1",
      serverUrl: "https://example.supabase.co/functions/v1/pixtel-api",
      accountClient: mockAccountClient,
      sessionStore: store,
      localFallback: new LocalAuthApi({ sessionStore: store, serverId: "aethel-1", storage: localDbStorage }),
      fetchFn: mockFetch,
      storage: charStorage,
      consumeTicket: () => {
        if (ticketBag <= 0) return false;
        ticketBag--;
        return true;
      },
      refundTicket: () => {
        ticketBag++;
      },
    });

    await assert.rejects(
      () => cloudApi.register("hero@pixtel.test", "CloudHero1", "short88"),
      (err: unknown) => err instanceof AuthError && err.code === "WEAK_PASSWORD",
      "Short password (< 10 chars) maps cleanly to WEAK_PASSWORD AuthError"
    );

    const registered = await cloudApi.register("hero@pixtel.test", "CloudHero1", "Str0ngPass!123");
    assert.equal(registered.kind, "user");
    assert.equal(registered.serverId, "aethel-1");
    assert.ok(registered.token.startsWith("sbcloud_"));
    store.setSession(registered);

    assert.equal(await cloudApi.getCharacter(), null, "Brand-new cloud account starts without character");
    const createdChar = await cloudApi.createCharacter({
      classId: "prism_knight",
      gender: "male",
      name: "KỵSĩSao",
    });
    assert.equal(createdChar.name, "KỵSĩSao");
    assert.equal((await cloudApi.getCharacter())?.name, "KỵSĩSao");

    const renamed = await cloudApi.renameCharacter("ÁnhSáng", RENAME_TICKET_ITEM_ID);
    assert.equal(renamed.name, "ÁnhSáng");
    assert.equal(renamed.nameChangeCount, 1);
    assert.equal(ticketBag, 0);

    await cloudApi.logout();
    store.clearSession(false);

    // Guest login -> create character -> linkEmail migration
    const guestStore = new SessionStore({ localStore: makeStorage(), sessionStore: makeStorage(), enableCrossTabSync: false });
    const guestCharStorage = makeStorage();
    const guestCloudApi = new SupabaseCloudAuthApi({
      serverId: "aethel-2",
      serverUrl: "https://example.supabase.co/functions/v1/pixtel-api",
      accountClient: mockAccountClient,
      sessionStore: guestStore,
      localFallback: new LocalAuthApi({ sessionStore: guestStore, serverId: "aethel-2", storage: makeStorage() }),
      fetchFn: mockFetch,
      storage: guestCharStorage,
    });
    const guestSession = await guestCloudApi.guestLogin(guestStore.getDeviceId());
    assert.equal(guestSession.kind, "guest");
    assert.ok(guestSession.token.startsWith("sbguest_"));
    guestStore.setSession(guestSession);
    await guestCloudApi.createCharacter({ classId: "chroma_mage", gender: "female", name: "KháchMây" });

    const upgraded = await guestCloudApi.linkEmail("upgrade@pixtel.test", "UpgradedHero", "Upgr@dePass123");
    assert.equal(upgraded.kind, "user");
    guestStore.setSession(upgraded);
    assert.equal((await guestCloudApi.getCharacter())?.name, "KháchMây", "Guest character migrated on linkEmail");
    guestStore.dispose();
    store.dispose();
  }

  // ── 12. Sticky local_offline Auto-Upgrade, Cloud Username Error Mapping, Password Reset & Logged-In UI State ──
  {
    const cloudDefaultList = getDefaultServers("", "https://example.supabase.co/functions/v1/pixtel-api");

    // 12a. Un-explicit legacy local_offline auto-upgrades to aethel-1 when no active loc_* session
    const legacyStoreBacking = makeStorage();
    legacyStoreBacking.setItem("pixtel_selected_server_v1", LOCAL_OFFLINE_SERVER_ID);
    const upgradedServerStore = new SessionStore({
      localStore: legacyStoreBacking,
      sessionStore: makeStorage(),
      enableCrossTabSync: false,
      defaultServers: cloudDefaultList,
    });
    assert.equal(
      upgradedServerStore.getSelectedServerId(),
      "aethel-1",
      "Legacy local_offline without explicit opt-in auto-upgrades to Cloud shard"
    );
    upgradedServerStore.dispose();

    // 12b. Explicit local_offline opt-in is respected on reload
    const explicitBacking = makeStorage();
    const sExplicit1 = new SessionStore({
      localStore: explicitBacking,
      sessionStore: makeStorage(),
      enableCrossTabSync: false,
      defaultServers: cloudDefaultList,
    });
    sExplicit1.setSelectedServerId(LOCAL_OFFLINE_SERVER_ID, { explicit: true });
    sExplicit1.dispose();
    const sExplicit2 = new SessionStore({
      localStore: explicitBacking,
      sessionStore: makeStorage(),
      enableCrossTabSync: false,
      defaultServers: cloudDefaultList,
    });
    assert.equal(
      sExplicit2.getSelectedServerId(),
      LOCAL_OFFLINE_SERVER_ID,
      "Explicit local_offline choice persists across reloads"
    );
    sExplicit2.dispose();

    // 12c. Active local session preserves local_offline even without explicit flag
    let localClk = 5_000_000;
    const activeLocalBacking = makeStorage();
    activeLocalBacking.setItem("pixtel_selected_server_v1", LOCAL_OFFLINE_SERVER_ID);
    activeLocalBacking.setItem(
      "pixtel_onboarding_session_v1",
      JSON.stringify({
        accountId: "loc_acc_1",
        username: "atel",
        token: "loc_tok_1",
        refreshToken: "loc_ref_1",
        expiresAt: localClk + 60_000,
        kind: "user",
        serverId: LOCAL_OFFLINE_SERVER_ID,
      })
    );
    const sActiveLocal = new SessionStore({
      localStore: activeLocalBacking,
      sessionStore: makeStorage(),
      clock: () => localClk,
      enableCrossTabSync: false,
      defaultServers: cloudDefaultList,
    });
    assert.equal(
      sActiveLocal.getSelectedServerId(),
      LOCAL_OFFLINE_SERVER_ID,
      "Valid active local session keeps local_offline instead of silently dropping session"
    );
    sActiveLocal.dispose();

    // 12d. SupabaseCloudAuthApi USERNAME_TAKEN mapping, email propagation & requestPasswordReset delegation
    const resetCalls: string[] = [];
    const cloudStore = new SessionStore({
      localStore: makeStorage(),
      sessionStore: makeStorage(),
      enableCrossTabSync: false,
      defaultServers: cloudDefaultList,
    });
    const mockResetAccountClient: CloudAuthAccountClient = {
      account: { id: "sb_u_reset", username: "CloudHero" },
      email: "cloudhero@gmail.com",
      async register() {
        throw new Error("Tên người chơi này đã có người sử dụng. Vui lòng chọn tên khác.");
      },
      async login() {
        return { id: "sb_u_reset", username: "CloudHero" };
      },
      async logout() {},
      async restore() {
        return { id: "sb_u_reset", username: "CloudHero" };
      },
      async accessToken() {
        return "jwt_reset_token";
      },
      async fetchDirectSupabaseSave() {
        return { save: null, version: 0, updatedAt: null };
      },
      async requestPasswordReset(identifier: string) {
        if (!identifier.includes("@") && identifier.length < 3) {
          throw new Error("Vui lòng nhập email hợp lệ để đặt lại mật khẩu.");
        }
        resetCalls.push(identifier);
      },
    };
    const cloudApiReset = new SupabaseCloudAuthApi({
      serverId: "aethel-1",
      serverUrl: "https://example.supabase.co/functions/v1/pixtel-api",
      accountClient: mockResetAccountClient,
      sessionStore: cloudStore,
      localFallback: new LocalAuthApi({ sessionStore: cloudStore, serverId: "aethel-1", storage: makeStorage() }),
      storage: makeStorage(),
    });
    await assert.rejects(
      () => cloudApiReset.register("other@gmail.com", "TakenName", "StrongPass!99"),
      (err: unknown) => err instanceof AuthError && err.code === "USERNAME_TAKEN",
      "pixtel-api Vietnamese username taken message maps to USERNAME_TAKEN"
    );
    const loggedInWithEmail = await cloudApiReset.login("CloudHero", "StrongPass!99");
    assert.equal(loggedInWithEmail.email, "cloudhero@gmail.com", "Username login preserves resolved email on session");
    await cloudApiReset.requestPasswordReset("cloudhero@gmail.com");
    assert.deepEqual(resetCalls, ["cloudhero@gmail.com"]);
    await assert.rejects(
      () => cloudApiReset.requestPasswordReset("ab"),
      (err: unknown) => err instanceof AuthError && err.code === "INVALID_EMAIL"
    );
    cloudStore.dispose();

    // 12e. Logged-in card visibility matrix, forgot/recovery error field mapping & index.html DOM hooks
    assert.deepEqual(resolveLoginCardVisibility("none"), {
      isLoggedIn: false,
      showCredentialInputs: true,
      showRegisterButton: true,
      showAccountBanner: false,
      showForgotButton: true,
      showSwitchAccountButton: false,
    });
    assert.deepEqual(resolveLoginCardVisibility("expired"), {
      isLoggedIn: false,
      showCredentialInputs: true,
      showRegisterButton: true,
      showAccountBanner: false,
      showForgotButton: true,
      showSwitchAccountButton: false,
    });
    assert.deepEqual(resolveLoginCardVisibility("valid"), {
      isLoggedIn: true,
      showCredentialInputs: false,
      showRegisterButton: false,
      showAccountBanner: true,
      showForgotButton: true,
      showSwitchAccountButton: true,
    });
    assert.equal(resolveAuthErrorField("INVALID_EMAIL", "forgot"), "identifier");
    assert.equal(resolveAuthErrorField("WEAK_PASSWORD", "recovery"), "password");

    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf8");
    const loginCardStart = indexHtml.indexOf('class="ob-login-card');
    const accountBannerIdx = indexHtml.indexOf('id="login-account-pill"');
    const playBtnIdx = indexHtml.indexOf('id="btn-login-play"');
    const cardEndIdx = indexHtml.indexOf('class="ob-login-sub-row"');
    assert.ok(loginCardStart > 0 && accountBannerIdx > loginCardStart, "#login-account-pill placed inside .ob-login-card");
    assert.ok(accountBannerIdx < playBtnIdx && playBtnIdx < cardEndIdx, "#login-account-pill appears directly above #btn-login-play");
    assert.ok(indexHtml.includes('id="auth-local-warning"'), "#auth-local-warning hook exists in index.html");
    assert.ok(indexHtml.includes('id="auth-field-password"'), "#auth-field-password hook exists in index.html");
  }

  results.push("PASS · Onboarding Foundation, AuthModal, Live Server, Character Creation, GBA Intro & Mobile VFX/HUD");
}
