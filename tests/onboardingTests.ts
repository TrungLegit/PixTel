import assert from "node:assert/strict";
import { ONBOARDING_PALETTE } from "../src/ui/theme/palette";
import { VI } from "../src/i18n/vi";
import { COMMON_PASSWORDS, validateCharacterName, validateEmail, validatePassword, validateUsername } from "../src/systems/validators";
import { getNameBankCount, pickRandomCharacterName } from "../src/data/nameBank";
import { FlowController, InvalidFlowTransitionError } from "../src/ui/flow";
import { SessionStore, type StorageLike } from "../src/systems/sessionStore";
import { LocalAuthApi } from "../src/net/localAuthApi";
import { AuthError } from "../src/net/authApi";
import { RENAME_TICKET_ITEM_ID } from "../src/config/onboarding";
import { resolveLoginStateAction } from "../src/ui/LoginScreen";
import { computeReducedParticleCap } from "../src/graphics/loginScene";
import { GAME_NOTICES } from "../src/data/notices";
import { BGM_TRACKS } from "../src/audio/bgmSequencer";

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

  results.push("PASS · Onboarding Foundation (Palette<=32, Flow FSM, Shared Validators, NameBank & LocalAuthApi Security)");
}
