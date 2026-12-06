import assert from "node:assert/strict";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { startCoopServer } from "../server/coopServer";
import { InMemoryPlayerDataRepository } from "../server/inMemoryRepository";
import { createItemInstance, ITEMS } from "../src/data/items";
import { PixTelOpenWorldGame } from "../src/game";
import {
  AccountApiError,
  AccountClient,
  AccountEmailFallbackRequiredError,
  type AccountAuthClient,
} from "../src/net/accountClient";
import { CoopClient } from "../src/net/coopClient";
import { VoiceChatManager } from "../src/net/voiceChatManager";
import {
  COOP_ACTIVITY_CATALOG,
  COOP_EMOTES,
  COOP_PING_DEFS,
  CoopActivitySystem,
  CoopSharedLootSystem,
  isShareableCoopItem,
  type CoopHeroActor,
} from "../src/systems/coopActivities";

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>();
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

function makeMockSession(userId: string, username: string, email: string): Session {
  return {
    access_token: `tok-${userId}`,
    refresh_token: `ref-${userId}`,
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1_000) + 3600,
    token_type: "bearer",
    user: {
      id: userId,
      email,
      app_metadata: {},
      user_metadata: { username },
      aud: "authenticated",
      created_at: "2026-12-05T00:00:00.000Z",
    },
  } as unknown as Session;
}

function makeMockCanvas(): HTMLCanvasElement {
  const noop = () => {};
  const ctx = new Proxy(
    {
      canvas: { width: 480, height: 270 },
      measureText: (t: string) => ({ width: t.length * 6 }),
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      getImageData: () => ({ data: new Uint8ClampedArray(16) }),
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
        return noop;
      },
      set(target, prop, value) {
        (target as Record<string | symbol, unknown>)[prop] = value;
        return true;
      },
    }
  );
  return {
    width: 480,
    height: 270,
    style: {},
    getContext: () => ctx,
    addEventListener: noop,
    removeEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }),
  } as unknown as HTMLCanvasElement;
}

export async function runV41CoopAndAuthTests(results: string[]): Promise<void> {
  // =========================================================================
  // 1. Standalone Backend Register/Login + CORS-Blocked Cloud Direct Fallback
  // =========================================================================
  {
    const repo = new InMemoryPlayerDataRepository();
    const srv = await startCoopServer(0, "127.0.0.1", {
      allowedOrigins: ["http://127.0.0.1:5173"],
      repository: repo,
      accountVerifier: repo,
    });
    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const origin = "http://127.0.0.1:5173";
    try {
      const storage = makeMemoryStorage();
      const standaloneClient = new AccountClient({
        storage,
        fetchFn: (input, init) => {
          const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
          const pathPart = rawUrl.startsWith("http") ? new URL(rawUrl).pathname + new URL(rawUrl).search : rawUrl;
          const headers = new Headers(init?.headers);
          headers.set("Origin", origin);
          return fetch(`${baseUrl}${pathPart}`, { ...init, headers });
        },
      });

      const created = await standaloneClient.register("localhero@example.com", "LocalHero_41", "StrongPass_41!");
      assert.ok(created, "Standalone POST /api/auth/register creates session immediately");
      assert.equal(created.username, "LocalHero_41");
      assert.equal(standaloneClient.lookupRememberedEmail("localhero_41"), "localhero@example.com");

      // Duplicate username rejected with 409
      await assert.rejects(
        standaloneClient.register("other@example.com", "localhero_41", "StrongPass_41!"),
        (err: unknown) => err instanceof Error && /đã có người sử dụng/i.test(err.message)
      );

      await standaloneClient.logout();
      const loggedByUser = await standaloneClient.login("LocalHero_41", "StrongPass_41!");
      assert.equal(loggedByUser.username, "LocalHero_41");

      await standaloneClient.logout();
      const loggedByEmail = await standaloneClient.login("localhero@example.com", "StrongPass_41!");
      assert.equal(loggedByEmail.username, "LocalHero_41");

      const restored = await standaloneClient.restore();
      assert.equal(restored?.username, "LocalHero_41");
    } finally {
      await srv.close();
    }

    // Cloud Direct Fallback when pixtel-api returns 403 Origin is not allowed / TypeError("Failed to fetch")
    let mockBanMode = false;
    const registeredByEmail = new Map<string, { id: string; username: string; password: string }>();
    let currentAuthSession: Session | null = null;
    const mockAuthClient: AccountAuthClient = {
      async getSession() {
        return { data: { session: currentAuthSession }, error: null };
      },
      async refreshSession() {
        return { data: { session: currentAuthSession }, error: null };
      },
      async signUp({ email, password, options }) {
        const username = String(options?.data?.username ?? "CloudHero");
        const id = `uid-${username.toLowerCase()}`;
        registeredByEmail.set(email.toLowerCase(), { id, username, password });
        currentAuthSession = makeMockSession(id, username, email);
        return { data: { session: currentAuthSession, user: { identities: [{ id }] } }, error: null };
      },
      async signInWithPassword({ email, password }) {
        const rec = registeredByEmail.get(email.toLowerCase());
        if (!rec || rec.password !== password) {
          return { data: { session: null }, error: { message: "Invalid login credentials" } };
        }
        currentAuthSession = makeMockSession(rec.id, rec.username, email);
        return { data: { session: currentAuthSession }, error: null };
      },
      async signOut() {
        currentAuthSession = null;
        return { error: null };
      },
      async resetPasswordForEmail() {
        return { error: null };
      },
      async updateUser() {
        return { error: null };
      },
      async resend() {
        return { error: null };
      },
      onAuthStateChange() {
        return { data: { subscription: { unsubscribe() {} } } };
      },
    };

    const corsBlockedFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (mockBanMode && url.includes("/api/session/claim")) {
        return new Response(
          JSON.stringify({ error: "Tài khoản đã bị khóa vĩnh viễn do gian lận." }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/")) {
        return new Response(JSON.stringify({ error: "Origin is not allowed." }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        });
      }
      throw new TypeError("Failed to fetch");
    };

    const cloudStorage = makeMemoryStorage();
    const cloudClient = new AccountClient({
      authClient: mockAuthClient,
      fetchFn: corsBlockedFetch,
      storage: cloudStorage,
    });

    const regAccount = await cloudClient.register("trung@pages.dev", "PagesHero", "SuperSecret123!");
    assert.ok(regAccount, "Cloud register succeeds via Direct Supabase fallback even when pixtel-api returns 403 Origin is not allowed");
    assert.equal(regAccount.username, "PagesHero");
    assert.equal(cloudClient.lookupRememberedEmail("pageshero"), "trung@pages.dev");

    // Username login succeeds via remembered email when /api/auth/login is CORS-blocked
    const relogin = await cloudClient.login("PagesHero", "SuperSecret123!");
    assert.equal(relogin.username, "PagesHero");

    // Brand-new device storage without remembered email prompts AccountEmailFallbackRequiredError, then succeeds with fallbackEmail
    const freshDeviceClient = new AccountClient({
      authClient: mockAuthClient,
      fetchFn: corsBlockedFetch,
      storage: makeMemoryStorage(),
    });
    await assert.rejects(
      freshDeviceClient.login("PagesHero", "SuperSecret123!"),
      (err: unknown) => err instanceof AccountEmailFallbackRequiredError
    );
    const recoveredLogin = await freshDeviceClient.login("PagesHero", "SuperSecret123!", "trung@pages.dev");
    assert.equal(recoveredLogin.username, "PagesHero");
    assert.equal(freshDeviceClient.lookupRememberedEmail("pageshero"), "trung@pages.dev");

    // Genuine 403 Account Ban is NEVER bypassed by direct fallback
    mockBanMode = true;
    await assert.rejects(
      cloudClient.login("trung@pages.dev", "SuperSecret123!"),
      (err: unknown) => err instanceof AccountApiError && err.status === 403 && /khóa/i.test(err.message)
    );
  }

  // =========================================================================
  // 2. Co-op Shared Loot Parcels — Anti-Dupe Single-Winner & Game Bag Drop
  // =========================================================================
  {
    const shareSys = new CoopSharedLootSystem();
    const potionInst = createItemInstance("pot_hp", 5);
    const now = Date.now();
    const added = shareSys.hostAddParcel({
      parcelId: "parcel_test_1",
      mapId: "town",
      x: 320,
      y: 320,
      item: potionInst,
      senderId: "host_1",
      senderName: "HostHero",
      createdAt: now,
    });
    assert.equal(added, true, "Valid consumable parcel added on Host");
    assert.equal(shareSys.hostAddParcel({
      parcelId: "parcel_test_1",
      mapId: "town",
      x: 320,
      y: 320,
      item: potionInst,
      senderId: "host_1",
      senderName: "HostHero",
      createdAt: now,
    }), false, "Duplicate parcelId rejected");

    // Sender cannot accidentally auto-pickup within 1.4s grace window
    assert.equal(
      shareSys.hostClaimParcel("parcel_test_1", "host_1", now + 350),
      null,
      "Sender grace period prevents instant accidental self-pickup"
    );

    // Concurrent claim race: Guest A wins, Guest B receives null -> 0% duplication
    const winClaim = shareSys.hostClaimParcel("parcel_test_1", "guest_a", now + 400);
    const dupClaim = shareSys.hostClaimParcel("parcel_test_1", "guest_b", now + 401);
    assert.ok(winClaim, "First teammate claim succeeds");
    assert.equal(winClaim.item.qty, 5);
    assert.equal(dupClaim, null, "Second claim on same parcelId is rejected (zero duplication)");

    // Non-tradable / event-only items are blocked from parcel sharing
    assert.equal(isShareableCoopItem({ ...ITEMS.pot_hp!, tradable: false }), false);
    assert.equal(isShareableCoopItem({ ...ITEMS.pot_hp!, eventOnly: true }), false);

    // End-to-end game.shareBagItemToCoop deducts stack cleanly and spawns world parcel
    const game = new PixTelOpenWorldGame(makeMockCanvas(), {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    game.startNewGame("prism_knight", false, "LootSharer", false);
    game.inv.addItem("pot_hp", 6);
    const potStack = game.inv.bag.find((b): b is NonNullable<typeof b> => Boolean(b && b.defId === "pot_hp"))!;
    assert.ok(potStack && potStack.qty >= 6);
    const beforeQty = potStack.qty;
    const sharedRes = game.shareBagItemToCoop(potStack.uid, 3);
    assert.equal(sharedRes.ok, true, "shareBagItemToCoop drops partial stack onto map");
    const afterStack = game.inv.bag.find((b) => b?.uid === potStack.uid);
    assert.equal(afterStack?.qty, beforeQty - 3, "Sender bag stack reduced atomically before drop");
    const mapParcels = game.coopSharedLoot.getParcelsForMap(game.currentMapId);
    assert.equal(mapParcels.length, 1);
    assert.equal(mapParcels[0]!.item.qty, 3);
  }

  // =========================================================================
  // 3. All 6 Party-Scaled Co-op Mechanics (N = 1, 2, 3, 4 Players)
  // =========================================================================
  {
    assert.equal(COOP_ACTIVITY_CATALOG.length, 6, "All 6 Co-op Activity kinds registered");

    // 3a. elemental_pads — scales to partySize=3, completes when 3 heroes hold all 3 pads
    let completedCount = 0;
    let lastRewardGold = 0;
    let spawnedWaves = 0;
    const actSys = new CoopActivitySystem({
      onSpawnWaveEnemies: () => {
        spawnedWaves += 1;
      },
      onCompleted: (_st, reward) => {
        completedCount += 1;
        lastRewardGold = reward.gold;
      },
    });

    const pads3 = actSys.startActivity("elemental_pads", "meadow", 500, 500, 3);
    assert.equal(pads3.nodes.length, 3);
    assert.equal(pads3.requiredPlayers, 3);
    const heroes3: CoopHeroActor[] = pads3.nodes.map((n, idx) => ({
      id: `p${idx + 1}`,
      name: `Hero${idx + 1}`,
      x: n.x,
      y: n.y,
      hp: 150,
      mapId: "meadow",
    }));
    actSys.updateHost(1.0, heroes3);
    assert.equal(actSys.state?.status, "active");
    actSys.updateHost(1.0, heroes3);
    assert.equal(actSys.state?.status, "completed", "3-player elemental_pads completes after 1.8s simultaneous hold");
    assert.ok(lastRewardGold > 140, "3-player reward scales above solo baseline");

    // Solo elemental_pads sequential charge lock
    const pads1 = actSys.startActivity("elemental_pads", "meadow", 500, 500, 1);
    assert.equal(pads1.nodes.length, 2);
    actSys.updateHost(0.2, [{ id: "solo", name: "Solo", x: pads1.nodes[0]!.x, y: pads1.nodes[0]!.y, hp: 100, mapId: "meadow" }]);
    actSys.updateHost(1.2, [{ id: "solo", name: "Solo", x: pads1.nodes[1]!.x, y: pads1.nodes[1]!.y, hp: 100, mapId: "meadow" }]);
    assert.equal(actSys.state?.status, "completed", "Solo elemental_pads supports sequential pad lock-in");

    // 3b. logic_circuit — scales runeCount = min(6, N + 2); 4 players -> 6 runes
    const logic4 = actSys.startActivity("logic_circuit", "quartz", 600, 600, 4);
    assert.equal(logic4.nodes.length, 6);
    const initActive = logic4.nodes.map((n) => n.active);
    let winningMask = -1;
    for (let mask = 0; mask < 64; mask++) {
      const sim = initActive.slice();
      for (let b = 0; b < 6; b++) {
        if ((mask >> b) & 1) {
          for (const t of [b, (b + 5) % 6, (b + 1) % 6]) sim[t] = !sim[t];
        }
      }
      if (sim.every(Boolean)) {
        winningMask = mask;
        break;
      }
    }
    assert.notEqual(winningMask, -1, "Every scrambled 6-rune XOR ring has an exact solution mask");
    for (let b = 0; b < 6; b++) {
      if ((winningMask >> b) & 1) {
        const nd = logic4.nodes[b]!;
        actSys.interactNode("p1", "Hero1", [{ id: "p1", name: "Hero1", x: nd.x, y: nd.y, hp: 100, mapId: "quartz" }], nd.id);
      }
    }
    assert.equal(actSys.state?.status, "completed", "4-player 6-rune XOR logic_circuit is solvable and reaches completed");

    // 3c. pattern_puzzle — 3x3 matrix matching targetPattern
    const pat2 = actSys.startActivity("pattern_puzzle", "amber", 700, 700, 2);
    assert.equal(pat2.nodes.length, 9);
    assert.equal(pat2.targetPattern?.length, 9);
    for (let i = 0; i < 9; i++) {
      const nd = pat2.nodes[i]!;
      const want = Boolean(pat2.targetPattern![i]);
      if (nd.active !== want) {
        actSys.interactNode("p1", "Hero1", [{ id: "p1", name: "Hero1", x: nd.x, y: nd.y, hp: 100, mapId: "amber" }], nd.id);
      }
    }
    assert.equal(actSys.state?.status, "completed", "pattern_puzzle completes as soon as 3x3 matches targetPattern");

    // 3d. obby_gauntlet — N=3 spawns 2 relay switches & 5 phase lasers; suppresses lasers and completes when all 3 reach goal
    const obby3 = actSys.startActivity("obby_gauntlet", "beach", 400, 400, 3);
    assert.equal(obby3.nodes.length, 2);
    assert.equal(obby3.lasers?.length, 5);
    actSys.updateHost(0.1, [
      { id: "p1", name: "H1", x: obby3.nodes[0]!.x, y: obby3.nodes[0]!.y, hp: 100, mapId: "beach" },
      { id: "p2", name: "H2", x: obby3.nodes[1]!.x, y: obby3.nodes[1]!.y, hp: 100, mapId: "beach" },
      { id: "p3", name: "H3", x: obby3.goalX!, y: obby3.goalY!, hp: 100, mapId: "beach" },
    ]);
    assert.equal(obby3.lasers!.every((l) => l.suppressed), true, "Both relay switches suppress all phase lasers for the runner");
    actSys.updateHost(0.1, [
      { id: "p1", name: "H1", x: obby3.goalX!, y: obby3.goalY!, hp: 100, mapId: "beach" },
      { id: "p2", name: "H2", x: obby3.goalX!, y: obby3.goalY!, hp: 100, mapId: "beach" },
      { id: "p3", name: "H3", x: obby3.goalX!, y: obby3.goalY!, hp: 100, mapId: "beach" },
    ]);
    assert.equal(actSys.state?.status, "completed", "obby_gauntlet completes once all party members cross the finish");

    // 3e. hold_base — N=4 scales baseMaxHp=1500 & requiredPlayers=3, spawns 3 waves, completes at 100%
    const hold4 = actSys.startActivity("hold_base", "volcano", 800, 800, 4);
    assert.equal(hold4.baseMaxHp, 1500);
    assert.equal(hold4.requiredPlayers, 3);
    const defenders4: CoopHeroActor[] = [
      { id: "p1", name: "D1", x: 805, y: 800, hp: 200, mapId: "volcano" },
      { id: "p2", name: "D2", x: 795, y: 800, hp: 200, mapId: "volcano" },
      { id: "p3", name: "D3", x: 800, y: 808, hp: 200, mapId: "volcano" },
    ];
    for (let step = 0; step < 22 && actSys.state?.status === "active"; step++) {
      actSys.updateHost(1.0, defenders4, []);
    }
    assert.equal(actSys.state?.status, "completed", "hold_base charges to 100% and completes with defenders in ring");
    assert.ok(spawnedWaves >= 2, "hold_base triggers siege wave spawns");

    // 3f. capture_flag — N=2 requires 2 flag captures and supports [F] teammate pass (`interactNode`)
    const ctf2 = actSys.startActivity("capture_flag", "marsh", 500, 500, 2);
    assert.equal(ctf2.targetProgress, 2);
    for (let cap = 0; cap < 2; cap++) {
      const fx = actSys.state!.flagX!;
      const fy = actSys.state!.flagY!;
      actSys.updateHost(0.1, [
        { id: "p1", name: "Runner1", x: fx, y: fy, hp: 150, mapId: "marsh" },
        { id: "p2", name: "Runner2", x: fx + 40, y: fy, hp: 150, mapId: "marsh" },
      ]);
      assert.equal(actSys.state?.flagCarrierId, "p1");
      const passed = actSys.interactNode("p1", "Runner1", [
        { id: "p1", name: "Runner1", x: fx, y: fy, hp: 150, mapId: "marsh" },
        { id: "p2", name: "Runner2", x: fx + 40, y: fy, hp: 150, mapId: "marsh" },
      ]);
      assert.equal(passed, true, "Carrier passes Crystal Flag to nearby ally with [F]");
      assert.equal(actSys.state?.flagCarrierId, "p2");
      actSys.updateHost(0.1, [
        { id: "p1", name: "Runner1", x: fx, y: fy, hp: 150, mapId: "marsh" },
        { id: "p2", name: "Runner2", x: ctf2.goalX!, y: ctf2.goalY!, hp: 150, mapId: "marsh" },
      ]);
    }
    assert.equal(actSys.state?.status, "completed", "capture_flag completes after 2 relay captures");
    assert.ok(completedCount >= 6);
  }

  // =========================================================================
  // 4. Emotes, 6 Tactical Pings & WebRTC VoiceChatManager State Machine
  // =========================================================================
  {
    assert.equal(COOP_EMOTES.length, 8, "8 quick emotes available");
    assert.equal(COOP_PING_DEFS.length, 6, "6 tactical pings available");

    const toasts: string[] = [];
    const commGame = new PixTelOpenWorldGame(makeMockCanvas(), {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: (msg) => toasts.push(msg),
      onBossVictory: () => {},
    });
    commGame.startNewGame("chroma_mage", false, "CommHero", false);
    commGame.sendCoopEmote("gg");
    const bubbles = (commGame as unknown as { activeEmoteBubbles: Array<{ emoteId: string }> }).activeEmoteBubbles;
    assert.equal(bubbles.at(-1)?.emoteId, "gg");
    commGame.cycleQuickEmote();
    assert.equal(bubbles.at(-1)?.emoteId, "wave");

    commGame.sendCoopPing(undefined, "puzzle");
    const beacons = (commGame as unknown as { activePingBeacons: Array<{ pingKind: string }> }).activePingBeacons;
    assert.equal(beacons.at(-1)?.pingKind, "puzzle");
    assert.ok(toasts.some((t) => t.includes("DẪM Ô CƠ QUAN")));

    // VoiceChatManager headless lifecycle
    const mockCoop = new CoopClient({});
    const voice = new VoiceChatManager(mockCoop, { onStateChange: () => {} });
    assert.equal(await voice.joinVoice([]), false, "Cannot join voice when CoopClient is offline");

    // Simulate connected room state
    (mockCoop as unknown as { status: string }).status = "connected";
    const joinedOk = await voice.joinVoice(["peer_guest_1"]);
    assert.equal(joinedOk, true, "VoiceChatManager joins in Listen-Only fallback when mic hardware is absent");
    assert.equal(voice.joined, true);
    assert.equal(voice.listenOnly, true);

    voice.handleVoiceStatePacket({
      type: "voice_state",
      playerId: "peer_guest_1",
      joined: true,
      muted: false,
      deafened: false,
      speaking: true,
    });
    assert.equal(voice.getPeerStatus("peer_guest_1").speaking, true);
    voice.setPeerVolume("peer_guest_1", 1.4);
    assert.equal(voice.getPeerStatus("peer_guest_1").volume, 1.4);
    voice.setPeerLocalMute("peer_guest_1", true);
    assert.equal(voice.getPeerStatus("peer_guest_1").localMuted, true);
    voice.setPushToTalkMode(true);
    assert.equal(voice.pushToTalk, true);
    voice.setPushToTalkHeld(true);
    assert.equal(voice.pttHeld, true);
    voice.leaveVoice(false);
    assert.equal(voice.joined, false);
  }

  // =========================================================================
  // 5. Hybrid Cloud Relay Co-op Create/Join, 4-Player Cap & HTTPS Mixed-Content Guard
  // =========================================================================
  {
    type HubChannel = {
      topic: string;
      presence: Record<string, unknown> | null;
      broadcastHandlers: Map<string, Array<(msg: { payload: unknown }) => void>>;
      presenceHandlers: Map<string, Array<(arg: { leftPresences?: unknown[] }) => void>>;
      on(type: string, filter: { event: string }, fn: (arg: any) => void): HubChannel;
      subscribe(cb?: (status: string, err?: unknown) => void): HubChannel;
      track(payload: Record<string, unknown>): Promise<Record<string, unknown>>;
      presenceState(): Record<string, unknown[]>;
      send(msg: { type: string; event: string; payload: unknown }): Promise<string>;
      unsubscribe(): Promise<string>;
    };

    const topics = new Map<string, Set<HubChannel>>();
    const createHubSupabase = (): SupabaseClient => {
      const makeChannel = (topic: string): HubChannel => {
        const ch: HubChannel = {
          topic,
          presence: null,
          broadcastHandlers: new Map(),
          presenceHandlers: new Map(),
          on(type, filter, fn) {
            const target = type === "broadcast" ? this.broadcastHandlers : this.presenceHandlers;
            const list = target.get(filter.event) ?? [];
            list.push(fn);
            target.set(filter.event, list);
            return this;
          },
          subscribe(cb) {
            let set = topics.get(topic);
            if (!set) {
              set = new Set();
              topics.set(topic, set);
            }
            set.add(this);
            queueMicrotask(() => cb?.("SUBSCRIBED"));
            return this;
          },
          async track(payload) {
            this.presence = payload;
            const set = topics.get(topic);
            if (set) {
              for (const peerCh of set) {
                for (const fn of peerCh.presenceHandlers.get("sync") ?? []) {
                  fn({});
                }
              }
            }
            return {};
          },
          presenceState() {
            const state: Record<string, unknown[]> = {};
            let idx = 0;
            for (const peerCh of topics.get(topic) ?? []) {
              if (peerCh.presence) {
                state[`p_${idx++}`] = [peerCh.presence];
              }
            }
            return state;
          },
          async send(msg) {
            if (msg.type === "broadcast") {
              const set = topics.get(topic);
              if (set) {
                for (const peerCh of set) {
                  if (peerCh === this) continue;
                  for (const fn of peerCh.broadcastHandlers.get(msg.event) ?? []) {
                    fn({ payload: msg.payload });
                  }
                }
              }
            }
            return "ok";
          },
          async unsubscribe() {
            const set = topics.get(topic);
            const left = this.presence;
            this.presence = null;
            if (set) {
              set.delete(this);
              if (left) {
                for (const peerCh of set) {
                  for (const fn of peerCh.presenceHandlers.get("leave") ?? []) {
                    fn({ leftPresences: [left] });
                  }
                  for (const fn of peerCh.presenceHandlers.get("sync") ?? []) {
                    fn({});
                  }
                }
              }
            }
            return "ok";
          },
        };
        return ch;
      };

      return {
        channel: (topic: string) => makeChannel(topic),
        removeChannel: (ch: HubChannel) => ch.unsubscribe(),
      } as unknown as SupabaseClient;
    };

    const hostJoined: string[] = [];
    const hostLeft: string[] = [];
    const hostPackets: string[] = [];
    const guest1Packets: string[] = [];

    const hostClient = new CoopClient(
      {
        onStatusChange: () => {},
        onPeerJoined: (pid) => hostJoined.push(pid),
        onPeerLeft: (pid) => hostLeft.push(pid),
        onPacket: (_fromId, pkt) => hostPackets.push(pkt.type),
      },
      undefined,
      { supabaseClientFactory: createHubSupabase, disablePeerJs: true }
    );

    const g1Client = new CoopClient(
      {
        onStatusChange: () => {},
        onPeerJoined: () => {},
        onPeerLeft: () => {},
        onPacket: (_fromId, pkt) => guest1Packets.push(pkt.type),
      },
      undefined,
      { supabaseClientFactory: createHubSupabase, disablePeerJs: true }
    );

    const g2Client = new CoopClient(
      { onStatusChange: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {}, onPacket: () => {} },
      undefined,
      { supabaseClientFactory: createHubSupabase, disablePeerJs: true }
    );
    const g3Client = new CoopClient(
      { onStatusChange: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {}, onPacket: () => {} },
      undefined,
      { supabaseClientFactory: createHubSupabase, disablePeerJs: true }
    );
    const g4Client = new CoopClient(
      { onStatusChange: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {}, onPacket: () => {} },
      undefined,
      { supabaseClientFactory: createHubSupabase, disablePeerJs: true }
    );

    const hostedCode = await hostClient.hostRoom({ mode: "webrtc", roomCode: "CLD888", playerName: "HostAlpha" });
    assert.equal(hostedCode, "CLD888");
    assert.equal(hostClient.isConnected, true);

    await g1Client.joinRoom("cld888", { mode: "webrtc", playerName: "GuestOne" });
    assert.equal(g1Client.isConnected, true);
    assert.ok(hostJoined.length >= 1, "Host acknowledges Cloud Relay guest join");

    g1Client.send({
      type: "hit_enemy",
      attackerId: g1Client.localId,
      enemyUid: 77,
      rawDamage: 120,
      crit: true,
      hitPreset: "crit_bow",
      kbX: 0,
      kbY: 0,
      poiseMult: 1,
    });
    hostClient.send({ type: "world_state", enemies: [], totems: [], bossLock: null });
    assert.ok(hostPackets.includes("hit_enemy"), "Host receives guest packets via Cloud Relay");
    assert.ok(guest1Packets.includes("world_state"), "Guest receives host world_state via Cloud Relay");

    // Fill room up to MAX_COOP_PLAYERS (4) and assert 5th player is cleanly rejected
    await g2Client.joinRoom("CLD888", { mode: "webrtc", playerName: "GuestTwo" });
    await g3Client.joinRoom("CLD888", { mode: "webrtc", playerName: "GuestThree" });
    assert.equal(hostClient.statusDetail, "Phòng [CLD888] (4/4 người)");

    await assert.rejects(
      () => g4Client.joinRoom("CLD888", { mode: "webrtc", playerName: "GuestFour" }),
      /4\/4|đầy/i,
      "5th player joining full Cloud Relay room must be rejected with clear capacity reason"
    );
    assert.equal(g4Client.status, "error");

    // Guest leave cleans up host slot; Host close transitions remaining guests to offline cleanly
    g3Client.disconnect();
    assert.equal(hostLeft.length, 1, "Host sees graceful cloud guest departure");
    assert.equal(hostClient.statusDetail, "Phòng [CLD888] (3/4 người)");

    hostClient.disconnect();
    assert.equal(g1Client.status, "offline");
    assert.match(g1Client.statusDetail, /đã đóng phòng/i);
    g2Client.disconnect();

    // Error status helpers & HTTPS public page ws:// mixed-content safety
    g4Client.clearErrorStatus();
    assert.equal(g4Client.status, "offline");
    g4Client.setErrorStatus("Mã phòng cần từ 4–8 ký tự.");
    assert.equal(g4Client.status, "error");
    assert.equal(g4Client.statusDetail, "Mã phòng cần từ 4–8 ký tự.");

    const origWindow = (globalThis as unknown as { window?: unknown }).window;
    try {
      (globalThis as unknown as { window: unknown }).window = {
        location: {
          protocol: "https:",
          hostname: "pixtel.pages.dev",
          href: "https://pixtel.pages.dev/?room=CLD888",
        },
      };
      const httpsClient = new CoopClient(
        { onStatusChange: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {}, onPacket: () => {} },
        undefined,
        { disableCloudRelay: true, disablePeerJs: true }
      );
      httpsClient.roomCode = "CLD888";
      httpsClient.mode = "ws";
      httpsClient.wsServerUrl = "ws://127.0.0.1:8787";
      assert.equal(
        httpsClient.getInviteUrl(),
        "https://pixtel.pages.dev/?room=CLD888",
        "HTTPS invite URLs never leak loopback ?ws= parameters"
      );
      await assert.rejects(
        () => httpsClient.hostRoom({ mode: "ws", wsUrl: "ws://127.0.0.1:8787" }),
        /wss:\/\//i,
        "HTTPS page rejects insecure ws:// dedicated server immediately instead of retry-looping"
      );
      assert.equal(httpsClient.status, "error");
    } finally {
      (globalThis as unknown as { window?: unknown }).window = origWindow;
    }
  }

  results.push(
    "PASS · Suite 40 (v4.1): Resilient Cloud/Backend Auth, Anti-Dupe Shared Loot, 6 Party-Scaled Co-op Mechanics, Emotes/Pings, Voice Chat & Hybrid Cloud Relay Co-op"
  );
}
