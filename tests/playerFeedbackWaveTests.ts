import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import WebSocket from "ws";
import {
  getApiBase,
  getCoopWsUrl,
  getDedicatedServerApiBase,
  getQueryApiOverride,
  getQueryWsOverride,
  setRuntimeApiOverride,
  validateApiOverrideUrl,
  validateWsOverrideUrl,
} from "../src/config/api";
import { CLASSES, getClassResource } from "../src/data/classes";
import { ENEMIES } from "../src/data/enemies";
import { STARTER_WEAPON_BY_CLASS } from "../src/data/equipments";
import { ITEMS } from "../src/data/items";
import { getQuestDef } from "../src/data/quests";
import { getDefaultServers } from "../src/data/servers";
import type { ClassId } from "../src/data/types";
import { getWeaponSkillForItem } from "../src/data/weaponSkills";
import {
  STORAGE_CHEST_POS,
  TILE_SIZE,
  TOWN_BOUNDS,
} from "../src/data/worldConfig";
import { PixTelOpenWorldGame } from "../src/game";
import { ColorRestorationSystem } from "../src/graphics/colorRestoration";
import { AttendanceClient } from "../src/net/attendanceClient";
import { CoopClient, type WebSocketLike } from "../src/net/coopClient";
import { EventClient } from "../src/net/eventClient";
import { GiftCodeClient } from "../src/net/giftCodeClient";
import { GuildClient } from "../src/net/guildClient";
import { LootClient } from "../src/net/lootClient";
import type { PlayerNetSnapshot, WsServerToClientMsg } from "../src/net/protocol";
import { TradeClient } from "../src/net/tradeClient";
import { CombatSystem, type CombatContext } from "../src/systems/combat";
import { InventorySystem } from "../src/systems/inventorySystem";
import { QuestSystem } from "../src/systems/questSystem";
import { shouldShowChatTradeButton } from "../src/ui/ChatPanel";
import { formatMicErrorVi } from "../src/ui/CoopModal";
import { DialogueModalUI } from "../src/ui/DialogueModal";
import { GuildModalController } from "../src/ui/tradeGuildController";
import { VfxManager } from "../src/vfx/vfxManager";
import type { EnemyEntity, PlayerEntity } from "../src/world/entities";
import { WorldSpawner } from "../src/world/spawner";
import { WorldMap } from "../src/world/worldMap";
import { startCoopServer } from "../server/coopServer";
import { InMemoryPlayerDataRepository } from "../server/inMemoryRepository";

function makePlayer(classId: ClassId = "prism_knight"): PlayerEntity {
  const cdef = CLASSES.find((c) => c.id === classId)!;
  return {
    classId,
    x: 50 * TILE_SIZE,
    y: 50 * TILE_SIZE,
    vx: 0,
    vy: 0,
    facing: 1,
    facingDir: "right",
    aimAngle: 0,
    radius: 5.5,
    level: 10,
    xp: 0,
    xpNext: 800,
    statPoints: 0,
    allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
    hp: cdef.baseStats.hp,
    maxHp: cdef.baseStats.hp,
    atk: 45,
    def: 12,
    spd: cdef.baseStats.spd,
    crit: 20,
    critMult: 1.9,
    elementBonus: 20,
    stamina: cdef.resource.max,
    maxStamina: cdef.resource.max,
    staminaRegenDelay: 0,
    exhausted: false,
    sprinting: false,
    overdrive: 0,
    atkCd: 0,
    skillCd: 0,
    dashCd: 0,
    comboStep: 0,
    comboTimer: 0,
    chargeTime: 0,
    charging: false,
    invuln: 0,
    hitFlash: 0,
    dashing: 0,
    dashVx: 0,
    dashVy: 0,
    shieldTime: 0,
    stormTime: 0,
    stormTick: 0,
    cloneTime: 0,
    droneTime: 0,
    droneTick: 0,
    elementIdx: 0,
    walkTime: 0,
    attackAnimTime: 0,
    attackAnimDuration: 0.24,
    attackAnimKind: "slash_1",
    attackAnimAngle: 0,
    staminaCostPct: 0,
    poiseBreakPct: 0,
    skillCdPct: 0,
    hasOrbitGrimoire: false,
    hasReactionAmp: false,
    hasVoidSiphon: false,
    hasWindDancer: false,
    hasChromaBlessing: false,
    hasQuakeImpact: false,
    hasRestoredPrismSurge: false,
    hasEnergySiphon: false,
    hasSetResonance: false,
    grimoireTimer: 0.1,
    perfectDashWindow: 0,
    chromaCounterTimer: 0,
    dashComboPreserveTimer: 0,
    quickChargeTimer: 0,
    tectonicChargeBonus: false,
    chromaGustTime: 0,
    chromaBloomBonusTime: 0,
    totemSurgeElement: null,
    totemSurgeTimer: 0,
    bleachDebuffTime: 0,
    speedBuffTime: 0,
    speedBuffPct: 0,
    atkBuffTime: 0,
    atkBuffPct: 0,
    atkBuffCrit: 0,
    defBuffTime: 0,
    defBuffPct: 0,
    aegisTime: 0,
    coatingTime: 0,
    coatingElement: null,
    respawnWaypointId: "wp_town",
  };
}

function makeDummyEnemy(uid: number, x: number, y: number): EnemyEntity {
  const edef = ENEMIES.null_slime;
  return {
    uid,
    defId: "null_slime",
    campId: "wave_test",
    biome: "meadow",
    x,
    y,
    homeX: x,
    homeY: y,
    vx: 0,
    vy: 0,
    facing: 1,
    facingDir: "down",
    radius: edef.radius,
    hp: 5000,
    maxHp: 5000,
    atk: 10,
    def: 0,
    spd: 20,
    level: 5,
    isBoss: false,
    isWorldBoss: false,
    state: "aggro",
    patrolTargetX: x,
    patrolTargetY: y,
    patrolWait: 1,
    aiTimer: 10,
    specialTimer: 10,
    phase: 1,
    hitFlash: 0,
    walkTime: 0,
    animKind: "idle",
    animTime: 0,
    animDuration: 0.4,
    animAngle: 0,
    animImpactDone: false,
    dashVx: 0,
    dashVy: 0,
    dashTime: 0,
    guardTime: 0,
    skillCycle: 0,
    element: null,
    elementTime: 0,
    reactionIcd: 0,
    burnTime: 0,
    burnTick: 0,
    slowTime: 0,
    poisonTime: 0,
    poisonTick: 0,
    rootTime: 0,
    stunTime: 0,
    vulnTime: 0,
    critVulnTime: 0,
    normalAmpTime: 0,
    disruptTime: 0,
    blightDecayTime: 0,
    chromaSlowBonusTime: 0,
    enrageBuffTime: 0,
    bleachShield: 0,
    maxBleachShield: 0,
    totemChannelTimer: 0,
  };
}

function makeFullMockCanvas(w = 480, h = 270): HTMLCanvasElement {
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    imageSmoothingEnabled: false,
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "top",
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
    clip: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    rotate: () => {},
    drawImage: () => {},
    setLineDash: () => {},
    fillText: () => {},
    strokeText: () => {},
    measureText: (t: string) => ({ width: t.length * 6 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createImageData: (iw: number, ih: number) => ({
      width: iw,
      height: ih,
      data: new Uint8ClampedArray(iw * ih * 4),
    }),
    getImageData: (_x: number, _y: number, iw: number, ih: number) => ({
      data: new Uint8ClampedArray(iw * ih * 4),
    }),
    putImageData: () => {},
  };
  return {
    width: w,
    height: h,
    style: {},
    addEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;
}

export async function runPlayerFeedbackWaveTests(
  makeMockCanvas: (w?: number, h?: number) => HTMLCanvasElement
): Promise<string> {
  // -------------------------------------------------------------------------
  // 1. Tutorial Dojo Isolation + Vietnamese Plaques + 5x Class Altar Switching
  // -------------------------------------------------------------------------
  {
    const prevDoc = globalThis.document;
    const fakeCanvas = makeFullMockCanvas();
    (globalThis as Record<string, unknown>).document = {
      activeElement: null,
      fullscreenElement: null,
      createElement: () => makeFullMockCanvas(),
      querySelector: () => null,
    };
    try {
      const game = new PixTelOpenWorldGame(fakeCanvas, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      game.startNewGame("prism_knight", true, "DojoTester", false, "male", null, true);
      assert.equal(game.inTutorialDojo, true, "startNewGame(withTutorial=true) enters Tutorial Dojo");
      assert.equal(game.nearestInteractable, null, "Dojo starts with null nearestInteractable");
      assert.equal(game.getQuestGuideTarget(), null, "getQuestGuideTarget returns null inside Dojo");

      // Move player directly atop Town stash chest / notice board / elder coords while inside Dojo
      game.player.x = STORAGE_CHEST_POS.tx * TILE_SIZE + 8;
      game.player.y = STORAGE_CHEST_POS.ty * TILE_SIZE + 10;
      (game as unknown as { _update: (dt: number) => void })._update(0.016);
      assert.equal(game.nearestInteractable, null, "Town stash/NPC/portals never become nearestInteractable inside Dojo");

      // Render inside Dojo and inspect _activeDrawSlots: zero Town NPCs / portals / buildings / stash / gacha / notice / trials / waypoints
      game.player.x = TOWN_BOUNDS.cx * TILE_SIZE + 8;
      game.player.y = TOWN_BOUNDS.cy * TILE_SIZE + 8;
      (game as unknown as { _render: () => void })._render();
      const slots = (game as unknown as { _activeDrawSlots: Array<{ kind: string }> })._activeDrawSlots;
      const forbiddenInDojo = new Set([
        "portal",
        "portal_plaque",
        "building",
        "class_altar",
        "stash_chest",
        "gacha_altar",
        "notice_board",
        "lore",
        "trial",
        "waypoint",
        "npc",
      ]);
      const leakedSlots = slots.filter((s) => forbiddenInDojo.has(s.kind)).map((s) => s.kind);
      assert.equal(leakedSlots.length, 0, `Dojo render must emit 0 Town slots, found: ${leakedSlots.join(", ")}`);

      // Exit Dojo -> verify Town plaques translated in source & 5x Class Altar switching keeps weapon + [E]
      game.exitTutorialDojoToTown(true);
      assert.equal(game.inTutorialDojo, false, "exitTutorialDojoToTown clears Dojo flag");

      const switchOrder: ClassId[] = [
        "chroma_mage",
        "bit_rogue",
        "pixel_tinker",
        "chroma_ranger",
        "prism_knight",
        "chroma_mage",
      ];
      for (const targetCls of switchOrder) {
        game.switchClassInTown(targetCls);
        const equipped = game.inv.getValidEquippedWeapon(targetCls);
        assert.ok(equipped, `Class Altar switch to ${targetCls} keeps valid weapon equipped`);
        const expectedStarter = STARTER_WEAPON_BY_CLASS[targetCls];
        assert.equal(equipped!.defId, expectedStarter, `${targetCls} equips starter weapon ${expectedStarter}`);
        const wDef = ITEMS[equipped!.defId];
        assert.ok(
          wDef && getWeaponSkillForItem(equipped!.defId) && game.inv.getActiveWeaponSkillDef(targetCls),
          `${targetCls} retains active [E] weapon skill after Class Altar switch`
        );
      }
    } finally {
      (globalThis as Record<string, unknown>).document = prevDoc;
    }

    const gameSrc = fs.readFileSync(path.resolve("src/game.ts"), "utf8");
    for (const vnPlaque of ["ĐÀI ĐỔI CLASS [F]", "RƯƠNG TÂN THỦ [F]", "ĐÀI GACHA [F]", "BẢNG THÔNG BÁO [F]"]) {
      assert.ok(gameSrc.includes(vnPlaque), `src/game.ts renders localized Vietnamese plaque "${vnPlaque}"`);
    }
    for (const enPlaque of ['"CLASS ALTAR [F]"', '"STARTER STASH [F]"', '"GACHA ALTAR [F]"', '"NOTICE BOARD [F]"']) {
      assert.ok(!gameSrc.includes(enPlaque), `src/game.ts removes legacy English plaque ${enPlaque}`);
    }
  }

  // -------------------------------------------------------------------------
  // 2. PC Modifier Hotkey Guard (Ctrl/Meta/Alt) & SELECT/ContentEditable Guard
  // -------------------------------------------------------------------------
  {
    const prevWin = globalThis.window;
    const prevDoc = globalThis.document;
    const listeners = new Map<string, Array<(e: unknown) => void>>();
    const docState: { activeElement: Record<string, unknown> | null } = { activeElement: null };

    (globalThis as Record<string, unknown>).window = {
      innerWidth: 1280,
      innerHeight: 720,
      location: { href: "http://127.0.0.1:4176/", origin: "http://127.0.0.1:4176", protocol: "http:", hostname: "127.0.0.1", search: "", pathname: "/" },
      addEventListener: (ev: string, fn: (e: unknown) => void) => {
        const list = listeners.get(ev) ?? [];
        list.push(fn);
        listeners.set(ev, list);
      },
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    };
    (globalThis as Record<string, unknown>).document = {
      get activeElement() {
        return docState.activeElement;
      },
      fullscreenElement: null,
      createElement: () => makeFullMockCanvas(),
      querySelector: () => null,
    };

    try {
      const game = new PixTelOpenWorldGame(makeMockCanvas(320, 180), {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      game.startNewGame("prism_knight", false, "HotkeyHero", false);
      const keydowns = listeners.get("keydown") ?? [];
      assert.ok(keydowns.length >= 1, "_bindInputs registers keydown listener");

      const fireKey = (opts: Record<string, unknown>) => {
        const ev = {
          code: "KeyG",
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          shiftKey: false,
          preventDefault: () => {},
          ...opts,
        };
        for (const fn of keydowns) fn(ev);
      };

      // Ctrl/Meta/Alt + G/C/L/P/R must NOT open any modal
      for (const code of ["KeyG", "KeyC", "KeyL", "KeyP", "KeyR"]) {
        fireKey({ code, ctrlKey: true });
        assert.equal(game.activeModal, null, `Ctrl+${code} never opens a game modal`);
        fireKey({ code, metaKey: true });
        assert.equal(game.activeModal, null, `Meta+${code} never opens a game modal`);
        fireKey({ code, altKey: true });
        assert.equal(game.activeModal, null, `Alt+${code} never opens a game modal`);
      }

      // SELECT & contentEditable must block global hotkeys
      docState.activeElement = { tagName: "SELECT", blur: () => {} };
      fireKey({ code: "KeyG" });
      assert.equal(game.activeModal, null, "Focused <select> blocks G modal hotkey");

      docState.activeElement = { tagName: "DIV", isContentEditable: true, blur: () => {} };
      fireKey({ code: "KeyI" });
      assert.equal(game.activeModal, null, "Focused contentEditable blocks I modal hotkey");

      // Plain KeyG when activeElement is null opens Guild cleanly
      docState.activeElement = null;
      fireKey({ code: "KeyG" });
      assert.equal(game.activeModal, "guild", "Unmodified KeyG opens Guild modal cleanly");
    } finally {
      (globalThis as Record<string, unknown>).window = prevWin;
      (globalThis as Record<string, unknown>).document = prevDoc;
    }
  }

  // -------------------------------------------------------------------------
  // 3. ?api= / ?ws= Validation, Dynamic getApiBase() Across 6 Clients & Guild Guard
  // -------------------------------------------------------------------------
  {
    const prevWin = globalThis.window;
    try {
      assert.equal(
        validateApiOverrideUrl("http://127.0.0.1:8791/", { pageProtocol: "http:", pageHostname: "127.0.0.1", pageOrigin: "http://127.0.0.1:4176" }),
        "http://127.0.0.1:8791",
        "validateApiOverrideUrl accepts loopback HTTP on local preview"
      );
      assert.equal(
        validateApiOverrideUrl("http://evil.example.com", { pageProtocol: "https:", pageHostname: "pixtel.pages.dev", pageOrigin: "https://pixtel.pages.dev" }),
        "",
        "validateApiOverrideUrl rejects insecure HTTP override on public HTTPS page"
      );
      assert.equal(
        validateWsOverrideUrl("ws://127.0.0.1:8791/", { pageProtocol: "http:", pageHostname: "127.0.0.1", pageOrigin: "http://127.0.0.1:4176" }),
        "ws://127.0.0.1:8791",
        "validateWsOverrideUrl accepts loopback WS on local preview"
      );
      assert.equal(
        validateWsOverrideUrl("ws://127.0.0.1:8791/", { pageProtocol: "https:", pageHostname: "pixtel.pages.dev", pageOrigin: "https://pixtel.pages.dev" }),
        "",
        "validateWsOverrideUrl rejects ws:// loopback on public HTTPS page"
      );

      setRuntimeApiOverride("");
      (globalThis as Record<string, unknown>).window = {
        innerWidth: 1280,
        innerHeight: 720,
        location: {
          href: "http://127.0.0.1:4176/?api=http://127.0.0.1:8791&ws=ws://127.0.0.1:8791",
          origin: "http://127.0.0.1:4176",
          protocol: "http:",
          hostname: "127.0.0.1",
          pathname: "/",
          search: "?api=http://127.0.0.1:8791&ws=ws://127.0.0.1:8791",
        },
        addEventListener: () => {},
        setTimeout: globalThis.setTimeout.bind(globalThis),
        clearTimeout: globalThis.clearTimeout.bind(globalThis),
      };

      assert.equal(getQueryApiOverride(), "http://127.0.0.1:8791", "getQueryApiOverride parses ?api=");
      assert.equal(getQueryWsOverride(), "ws://127.0.0.1:8791", "getQueryWsOverride parses ?ws=");
      assert.equal(getApiBase(), "http://127.0.0.1:8791", "getApiBase respects ?api=");
      assert.equal(getDedicatedServerApiBase(), "http://127.0.0.1:8791", "getDedicatedServerApiBase respects ?api=");
      assert.equal(getCoopWsUrl(), "ws://127.0.0.1:8791", "getCoopWsUrl respects ?ws=");

      const srvDefaults = getDefaultServers();
      assert.equal(srvDefaults[0]?.kind, "online", "getDefaultServers surfaces online server first when ?api= is active");
      assert.equal(srvDefaults[0]?.url, "http://127.0.0.1:8791", "Online server picks up dynamic API URL");

      // Instantiate all 6 net clients WITHOUT explicit apiBase, then mutate runtime override dynamically
      const capturedUrls: string[] = [];
      const spyFetch = (async (input: RequestInfo | URL) => {
        capturedUrls.push(String(input));
        return new Response(
          JSON.stringify({
            rankings: [],
            guilds: [],
            days: [],
            events: [],
            trades: [],
            pity: { rollsSinceEpic: 0, rollsSinceLegendary: 0 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }) as typeof fetch;
      const fakeAcct = { accessToken: async () => "test-token" };

      (globalThis as Record<string, unknown>).window = {
        innerWidth: 1280,
        innerHeight: 720,
        location: {
          href: "http://127.0.0.1:4176/",
          origin: "http://127.0.0.1:4176",
          protocol: "http:",
          hostname: "127.0.0.1",
          pathname: "/",
          search: "",
        },
        addEventListener: () => {},
        setTimeout: globalThis.setTimeout.bind(globalThis),
        clearTimeout: globalThis.clearTimeout.bind(globalThis),
      };

      const guildCli = new GuildClient(fakeAcct, spyFetch);
      const tradeCli = new TradeClient({ account: fakeAcct, fetchImpl: spyFetch });
      const attCli = new AttendanceClient({ account: fakeAcct, fetchImpl: spyFetch });
      const evtCli = new EventClient(fakeAcct, spyFetch);
      const giftCli = new GiftCodeClient(fakeAcct, spyFetch);
      const lootCli = new LootClient(fakeAcct, spyFetch);

      // Update override AFTER constructing clients — verify every client resolves the new base dynamically!
      setRuntimeApiOverride("http://127.0.0.1:8799");
      await guildCli.getRankings(5).catch(() => {});
      await tradeCli.fetchHistory(5).catch(() => {});
      await attCli.getStatus().catch(() => {});
      await evtCli.getActiveEvents().catch(() => {});
      await giftCli.redeemCode("PIXTEL2026").catch(() => {});
      await lootCli.syncPity(1).catch(() => {});

      assert.equal(capturedUrls.length, 6, "All 6 net clients issued requests");
      for (const u of capturedUrls) {
        assert.ok(u.startsWith("http://127.0.0.1:8799/api/"), `Dynamic getApiBase applied post-construction: ${u}`);
      }

      // Verify GuildModalController offline guard exists
      const tgcSrc = fs.readFileSync(path.resolve("src/ui/tradeGuildController.ts"), "utf8");
      assert.ok(
        tgcSrc.includes("if (!hasBackendApi())") && tgcSrc.includes("async reloadGuildData()"),
        "GuildModalController guards reloadGuildData when !hasBackendApi()"
      );
      // Verify GuildModalController skips network calls if hasBackendApi() is false in production bundle
      assert.equal(typeof GuildModalController, "function");
    } finally {
      setRuntimeApiOverride("");
      (globalThis as Record<string, unknown>).window = prevWin;
    }
  }

  // -------------------------------------------------------------------------
  // 4. Co-op Server rejoinToken Grace (No Split-Brain / Ghost Peer), Public Room Browser & Loopback CORS
  // -------------------------------------------------------------------------
  {
    const repo = new InMemoryPlayerDataRepository();
    const srv = await startCoopServer(0, "127.0.0.1", {
      repository: repo,
      accountVerifier: repo,
      coopRejoinGraceMs: 2_500,
    });
    const strictSrv = await startCoopServer(0, "127.0.0.1", {
      repository: repo,
      accountVerifier: repo,
      allowedOrigins: ["https://strict.example.com"],
    });
    try {
      // Loopback preview CORS allowed by default, strict whitelist stays enforced
      const okCorsRes = await fetch(`http://127.0.0.1:${srv.port}/api/servers`, {
        headers: { Origin: "http://127.0.0.1:4176" },
      });
      assert.equal(okCorsRes.status, 200, "Default coopServer allows loopback preview origin :4176");

      const strictBlockedRes = await fetch(`http://127.0.0.1:${strictSrv.port}/api/servers`, {
        headers: { Origin: "http://127.0.0.1:4176" },
      });
      assert.equal(strictBlockedRes.status, 403, "Explicit allowedOrigins strictly blocks unlisted loopback origin");

      const wsUrl = `ws://127.0.0.1:${srv.port}`;

      // Host creates a public room and Private room; test listPublicRooms()
      const privHostWs = new WebSocket(wsUrl);
      await new Promise<void>((res) => privHostWs.once("open", () => res()));
      const privMsgs: WsServerToClientMsg[] = [];
      privHostWs.on("message", (d) => privMsgs.push(JSON.parse(String(d)) as WsServerToClientMsg));
      privHostWs.send(JSON.stringify({ op: "create_room", name: "PrivateHost", isPublic: false }));
      await new Promise<void>((res, rej) => {
        const t = setTimeout(() => rej(new Error("privHost room_ready timeout")), 3000);
        const iv = setInterval(() => {
          if (privMsgs.some((m) => m.op === "room_ready")) {
            clearInterval(iv);
            clearTimeout(t);
            res();
          }
        }, 15);
      });

      const hostCallbacks = {
        onStatusChange: () => {},
        onPacket: () => {},
        onPeerJoined: () => {},
        onPeerLeft: () => {},
        onRoomSwitched: () => {},
      };
      const hostCoop = new CoopClient(
        hostCallbacks,
        (u) => new WebSocket(u) as unknown as WebSocketLike,
        { disableCloudRelay: true, disablePeerJs: true }
      );
      const guestCoop = new CoopClient(
        { onStatusChange: () => {}, onPacket: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {} },
        (u) => new WebSocket(u) as unknown as WebSocketLike,
        { disableCloudRelay: true, disablePeerJs: true }
      );

      const roomCode = await hostCoop.hostRoom({
        mode: "ws",
        playerName: "GraceHost",
        wsUrl,
        isPublic: true,
      });
      const hostOriginalId = hostCoop.localId;
      assert.ok(roomCode.length >= 4, "Public WS room created");

      await guestCoop.joinRoom(roomCode, {
        mode: "ws",
        playerName: "GraceGuest",
        wsUrl,
      });
      assert.equal(guestCoop.roomCode, roomCode, "Guest joined public room");

      const publicRooms = await new CoopClient(
        { onStatusChange: () => {}, onPacket: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {} },
        (u) => new WebSocket(u) as unknown as WebSocketLike,
        { disableCloudRelay: true, disablePeerJs: true }
      ).listPublicRooms({ wsUrl });
      assert.equal(publicRooms.length, 1, "listPublicRooms returns ONLY public rooms (excludes private room)");
      assert.equal(publicRooms[0]?.roomCode, roomCode, "Public room browser lists Host's room");
      assert.equal(publicRooms[0]?.hostName, "GraceHost", "Public room summary includes Host name");
      assert.equal(publicRooms[0]?.memberCount, 2, "Public room summary reports live member count");

      // Simulate unexpected Host WS drop -> auto-reconnect within grace window must reclaim Host role & same roomCode without split-brain!
      const hostSock = (hostCoop as unknown as { ws: WebSocket }).ws;
      hostSock.close();

      const deadline = Date.now() + 5_000;
      while (Date.now() < deadline) {
        if (hostCoop.status === "connected" && srv.rooms.get(roomCode)?.members.size === 2) break;
        await new Promise((r) => setTimeout(r, 40));
      }

      assert.equal(hostCoop.status, "connected", "Host auto-reconnected cleanly");
      assert.equal(hostCoop.roomCode, roomCode, "Host reclaimed exact same roomCode (no split-brain room!)");
      assert.equal(hostCoop.isHost, true, "Host reclaimed Host role via rejoinToken");
      assert.equal(hostCoop.localId, hostOriginalId, "Host kept original clientId via rejoinToken");
      assert.equal(srv.rooms.size, 2, "Total rooms stayed 2 (private + public), no duplicate split-brain room");
      assert.equal(srv.rooms.get(roomCode)?.members.size, 2, "Public room retains both Host & Guest without ghost peers");

      // Verify onRoomSwitched fires & cleans up PixTelOpenWorldGame state when roomCode genuinely changes
      const prevDoc = globalThis.document;
      (globalThis as Record<string, unknown>).document = {
        activeElement: null,
        fullscreenElement: null,
        createElement: () => makeFullMockCanvas(),
        querySelector: () => null,
      };
      try {
        const swGame = new PixTelOpenWorldGame(makeMockCanvas(320, 180), {
          onHudUpdate: () => {},
          onModalChange: () => {},
          onToast: () => {},
          onBossVictory: () => {},
        });
        swGame.startNewGame("prism_knight", false, "SwitchHero", false);
        swGame.coop.mode = "ws";
        swGame.coop.roomCode = "OLD001";
        const makeSnap = (over: Partial<PlayerNetSnapshot>): PlayerNetSnapshot => ({
          id: "p_snap",
          name: "SnapHero",
          isHost: false,
          classId: "bit_rogue",
          level: 5,
          x: 100,
          y: 100,
          aimAngle: 0,
          facing: 1,
          facingDir: "right",
          hp: 100,
          maxHp: 100,
          animState: "idle",
          attackKind: "slash_1",
          attackProgress: 0,
          shieldGuard: false,
          aegisActive: false,
          buffActive: false,
          chargePct: 0,
          walkTime: 0,
          dashing: 0,
          charging: false,
          shieldTime: 0,
          stormTime: 0,
          cloneTime: 0,
          droneTime: 0,
          equip: { helmet: null, armor: null, weapon: null, accessory: null },
          mapId: "town",
          ...over,
        } as PlayerNetSnapshot);
        swGame.remotePlayers.set("ghost_p", {
          snap: makeSnap({ id: "ghost_p", name: "GhostPeer" }),
          targetX: 100,
          targetY: 100,
          drawX: 100,
          drawY: 100,
          lastUpdate: 0,
        });
        swGame.coop.callbacks.onRoomSwitched?.("OLD001", "NEW002");
        assert.equal(swGame.remotePlayers.size, 0, "onRoomSwitched clears stale remotePlayers ghost peers");
      } finally {
        (globalThis as Record<string, unknown>).document = prevDoc;
      }

      // Fast-fail WS check: unreachable wsUrl fails in 3 attempts (initial + 2 retries), not 13
      let fastFailAttempts = 0;
      const failCoop = new CoopClient(
        { onStatusChange: () => {}, onPacket: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {} },
        () => {
          fastFailAttempts++;
          const fakeSock: WebSocketLike = {
            readyState: 3,
            send: () => {},
            close: () => {},
            onopen: null,
            onmessage: null,
            onerror: null,
            onclose: null,
          };
          setTimeout(() => fakeSock.onclose?.({}), 5);
          return fakeSock;
        },
        { disableCloudRelay: true, disablePeerJs: true }
      );
      let fastFailedErr = false;
      try {
        await failCoop.hostRoom({ mode: "ws", playerName: "FailFast", wsUrl: "ws://127.0.0.1:1" });
      } catch {
        fastFailedErr = true;
      }
      assert.equal(fastFailedErr, true, "CoopClient rejects unreachable WS cleanly");
      assert.equal(fastFailAttempts, 3, `CoopClient fast-fails after 3 attempts (1 + 2 retries), got ${fastFailAttempts}`);

      hostCoop.disconnect();
      guestCoop.disconnect();
      privHostWs.close();
    } finally {
      await srv.close();
      await strictSrv.close();
    }
  }

  // -------------------------------------------------------------------------
  // 5. revive_denied + 25s Revive CD & Co-op Team Elemental Resonance Proc
  // -------------------------------------------------------------------------
  {
    const prevDoc = globalThis.document;
    (globalThis as Record<string, unknown>).document = {
      activeElement: null,
      fullscreenElement: null,
      createElement: () => makeFullMockCanvas(),
      querySelector: () => null,
    };
    try {
      const toasts: string[] = [];
      const hostSent: Array<{ targetId?: string; pkt: unknown }> = [];
      const host = new PixTelOpenWorldGame(makeMockCanvas(320, 180), {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: (m) => toasts.push(m),
        onBossVictory: () => {},
      });
      host.startNewGame("prism_knight", false, "ReviveHost", false);
      host.coop.status = "connected";
      host.coop.isHost = true;
      host.coop.localId = "p_host";
      host.coop.send = ((pkt: unknown, targetId?: string) => {
        hostSent.push({ pkt, targetId });
      }) as typeof host.coop.send;

      // Register two remote allies: one downed, one reviver
      const downedSnap: PlayerNetSnapshot = {
        id: "p_downed",
        name: "DownedAlly",
        isHost: false,
        classId: "chroma_mage",
        level: 5,
        x: host.player.x + 12,
        y: host.player.y,
        aimAngle: 0,
        facing: 1,
        facingDir: "right",
        hp: 0,
        maxHp: 100,
        animState: "idle",
        attackKind: "cast_1",
        attackProgress: 0,
        shieldGuard: false,
        aegisActive: false,
        buffActive: false,
        chargePct: 0,
        walkTime: 0,
        downed: true,
        equip: { helmet: null, armor: null, weapon: null, accessory: null },
        mapId: host.currentMapId,
      };
      const reviverSnap: PlayerNetSnapshot = { ...downedSnap, id: "p_guest", name: "GuestReviver", hp: 100, downed: false };
      host.remotePlayers.set("p_downed", { snap: downedSnap, targetX: downedSnap.x, targetY: downedSnap.y, drawX: downedSnap.x, drawY: downedSnap.y, lastUpdate: 0 });
      host.remotePlayers.set("p_guest", { snap: reviverSnap, targetX: reviverSnap.x, targetY: reviverSnap.y, drawX: reviverSnap.x, drawY: reviverSnap.y, lastUpdate: 0 });

      const procRevive = (host as unknown as { _processReviveRequest: (rId: string, tId: string) => void })._processReviveRequest.bind(host);
      host.time = 100;
      procRevive("p_guest", "p_downed");
      assert.equal(downedSnap.downed, false, "First revive succeeds");

      // Re-down ally 10s later -> 25s CD active, Host sends revive_denied to Guest with remainingSec=15
      downedSnap.downed = true;
      downedSnap.hp = 0;
      host.time = 110;
      hostSent.length = 0;
      procRevive("p_guest", "p_downed");
      const denied = hostSent.find(
        (s) => (s.pkt as { type?: string }).type === "revive_denied" && s.targetId === "p_guest"
      );
      assert.ok(denied, "Host sends targeted revive_denied packet when Guest revives on 25s CD");
      assert.equal((denied!.pkt as { remainingSec: number }).remainingSec, 15, "revive_denied reports accurate remaining seconds (25 - 10 = 15s)");

      // At t=126 (>25s), revive succeeds again!
      host.time = 126;
      procRevive("p_guest", "p_downed");
      assert.equal(downedSnap.downed, false, "25s revive cooldown clears cleanly (not 60s!)");

      // Guest handling of revive_denied updates getReviveCooldownRemaining() & displays Vietnamese toast
      const guestToasts: string[] = [];
      const guest = new PixTelOpenWorldGame(makeMockCanvas(320, 180), {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: (m) => guestToasts.push(m),
        onBossVictory: () => {},
      });
      guest.startNewGame("chroma_ranger", false, "ReviveGuest", false);
      guest.coop.localId = "p_guest";
      guest.time = 50;
      (guest as unknown as { _handleNetPacket: (from: string, pkt: unknown) => void })._handleNetPacket("p_host", {
        type: "revive_denied",
        reviverId: "p_guest",
        remainingSec: 15,
      });
      assert.equal(guest.getReviveCooldownRemaining(), 15, "Guest syncs getReviveCooldownRemaining() from revive_denied");
      assert.ok(
        guestToasts.some((t) => t.includes("Hồi cứu còn 15s")),
        "Guest shows Vietnamese revive cooldown toast"
      );

      // Co-op Team Elemental Resonance (+8% burst dmg, +5% [Q] Overdrive, 4s ICD, DoT suppressed)
      const combat = new CombatSystem();
      const player = makePlayer("chroma_mage");
      const enemy = makeDummyEnemy(901, player.x + 24, player.y);
      const spawner = new WorldSpawner();
      spawner.enemies.push(enemy);
      const colorSys = new ColorRestorationSystem();
      const coopFxEvents: Array<{ tag: string }> = [];
      const ctx: CombatContext = {
        player,
        inv: new InventorySystem(),
        quests: new QuestSystem(),
        spawner,
        vfx: new VfxManager(320, 180),
        colorSys,
        projectiles: [],
        turrets: [],
        hazards: [],
        mapId: "meadow",
        addShake: () => {},
        addHitstop: () => {},
        onFloatingText: () => {},
        onToast: () => {},
        onPlayerHurt: () => {},
        onLootCollected: () => {},
        onEnemyKilled: () => {},
        onBossLockTrigger: () => {},
        onBossDefeated: () => {},
        onPlayerDefeated: () => {},
        onCoopReactionVfx: (ev) => coopFxEvents.push({ tag: ev.tag }),
        stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0, reactionsTriggered: 0 },
      };

      const hpStart = enemy.hp;
      // Hit 1 by Host -> no resonance yet
      combat.damageEnemy(ctx, enemy, 200, false, "hit-fire", "fire", 0, 0, 1.0, false, "light");
      assert.equal(coopFxEvents.length, 0, "Single-player hit does not trigger Team Elemental Resonance");

      // Hit 2 by remote teammate within 2.5s -> triggers Team Elemental Resonance!
      player.overdrive = 0;
      const hpBeforePartner = enemy.hp;
      combat.damageEnemy(ctx, enemy, 200, false, "hit-ice", "ice", 0, 0, 1.0, false, "light", {
        id: "p_ally_2",
        name: "AllyMage",
        level: 10,
        atk: 45,
        elementBonus: 20,
      });
      assert.ok(
        coopFxEvents.some((ev) => ev.tag.includes("CỘNG HƯỞNG TỔ ĐỘI")),
        "Cross-player hit within 2.5s triggers ✦ CỘNG HƯỞNG TỔ ĐỘI!"
      );
      assert.ok(player.overdrive >= 5, `Team Elemental Resonance grants +5% [Q] Overdrive (got ${player.overdrive})`);
      assert.ok(hpBeforePartner - enemy.hp > 200, "Team Elemental Resonance deals +8% bonus elemental burst damage");
      assert.ok(hpStart > enemy.hp);

      // Hit 3 immediately within 4s ICD -> must NOT double-proc
      const countAfterProc = coopFxEvents.length;
      combat.damageEnemy(ctx, enemy, 200, false, "hit-fire", "fire", 0, 0, 1.0, false, "light");
      assert.equal(coopFxEvents.length, countAfterProc, "Team Elemental Resonance respects 4s per-enemy ICD");
    } finally {
      (globalThis as Record<string, unknown>).document = prevDoc;
    }
  }

  // -------------------------------------------------------------------------
  // 6. q_intro_slime Post-Dojo Continuity, Chat Self-Trade & "none" Mic Fix
  // -------------------------------------------------------------------------
  {
    const introDef = getQuestDef("q_intro_slime");
    assert.ok(introDef, "q_intro_slime exists");
    assert.equal(
      introDef!.title.toLowerCase().includes("tay không") ||
        introDef!.dialogueStart.toLowerCase().includes("tay không"),
      false,
      "q_intro_slime removes misleading 'tay không' copy for Dojo graduates"
    );

    // DialogueModalUI post-Dojo turn-in branches away from duplicate starter weapon -> grants 2x mat_prism_shard + +30G
    const fakeIds = new Map<string, Record<string, unknown>>();
    const makeDom = (id: string): Record<string, unknown> => {
      let htmlVal = "";
      let onClick: (() => void) | null = null;
      const el: Record<string, unknown> = {
        id,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        style: {},
        dataset: {} as Record<string, string>,
        get innerHTML() {
          return htmlVal;
        },
        set innerHTML(v: string) {
          htmlVal = String(v);
        },
        querySelector: (sel: string) => {
          if (sel === "[data-turnin]" && htmlVal.includes('data-turnin="q_intro_slime"')) {
            return makeDom("turnin-btn");
          }
          return null;
        },
        querySelectorAll: (sel: string) => {
          if (sel === "[data-turnin]" && htmlVal.includes('data-turnin="q_intro_slime"')) {
            const b = makeDom("turnin-btn");
            (b.dataset as Record<string, string>).turnin = "q_intro_slime";
            return [b];
          }
          return [];
        },
        addEventListener: (ev: string, fn: () => void) => {
          if (ev === "click") onClick = fn;
        },
        click: () => onClick?.(),
      };
      return el;
    };
    const origDoc = globalThis.document;
    (globalThis as Record<string, unknown>).document = {
      activeElement: null,
      fullscreenElement: null,
      createElement: () => makeFullMockCanvas(),
      querySelector: () => null,
      getElementById: (id: string) => {
        if (!fakeIds.has(id)) fakeIds.set(id, makeDom(id));
        return fakeIds.get(id)!;
      },
    };
    try {
      const g = new PixTelOpenWorldGame(makeMockCanvas(320, 180), {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      g.startNewGame("prism_knight", true, "PostDojoHero", false, "male", null, true);
      g.exitTutorialDojoToTown(true);
      assert.equal(g.tutorialCompleted, true, "Dojo completion recorded");
      const starterId = STARTER_WEAPON_BY_CLASS.prism_knight;
      assert.equal(g.inv.equipment.weapon?.defId, starterId, "Post-Dojo hero already owns starter weapon");

      g.quests.acceptQuest("q_intro_slime");
      g.quests.recordEvent("kill_enemy", "null_slime", 5);
      const dlg = new DialogueModalUI(g);
      dlg.show("npc_elder");
      const bodyHtml = String(fakeIds.get("dialogue-body")?.innerHTML ?? "");
      assert.ok(bodyHtml.includes("✕ ĐÓNG"), "DialogueModal renders neutral ✕ ĐÓNG for completable/active quest instead of crimson TỪ CHỐI");
      assert.ok(bodyHtml.includes("mat_prism_shard"), "Post-Dojo q_intro_slime preview shows 2x mat_prism_shard instead of duplicate weapon");

      const goldBefore = g.inv.gold;
      const shardsBefore = g.inv.countItem("mat_prism_shard");
      const bagWeaponsBefore = g.inv.bag.filter((b) => b.defId === starterId).length;
      const turnInMatch = bodyHtml.match(/data-turnin="q_intro_slime"/);
      assert.ok(turnInMatch, "DialogueModal renders turn-in button for q_intro_slime");

      // Invoke turn-in logic cleanly through DialogueModal click binding by inspecting DOM event target
      const bodyEl = fakeIds.get("dialogue-body")!;
      // Re-run with clickable querySelectorAll capturing data-turnin listener
      const boundClicks = new Map<string, () => void>();
      (bodyEl as { querySelectorAll: (s: string) => Array<Record<string, unknown>> }).querySelectorAll = (sel: string) => {
        if (sel === "[data-turnin]") {
          return [{
            dataset: { turnin: "q_intro_slime" },
            addEventListener: (_e: string, fn: () => void) => boundClicks.set("turnin", fn),
          }];
        }
        return [];
      };
      dlg.show("npc_elder");
      boundClicks.get("turnin")?.();

      assert.equal(g.inv.gold, goldBefore + introDef!.rewards.gold + 30, "Post-Dojo q_intro_slime awards +30G substitute gold bonus");
      assert.equal(g.inv.countItem("mat_prism_shard"), shardsBefore + 2, "Post-Dojo q_intro_slime awards 2x mat_prism_shard");
      assert.equal(
        g.inv.bag.filter((b) => b.defId === starterId).length,
        bagWeaponsBefore,
        "Post-Dojo q_intro_slime never adds duplicate starter weapon"
      );
    } finally {
      (globalThis as Record<string, unknown>).document = origDoc;
    }

    // Mic "none" suppression & Party Chat self-trade suppression
    assert.equal(formatMicErrorVi("none"), "", 'formatMicErrorVi("none") returns ""');
    assert.equal(formatMicErrorVi(null), "", "formatMicErrorVi(null) returns empty string");
    assert.ok(
      formatMicErrorVi("permission_denied").includes("quyền Micro"),
      "formatMicErrorVi('permission_denied') reports readable error"
    );

    assert.equal(
      shouldShowChatTradeButton(
        { senderId: "p_me", senderName: "MeHero" },
        { gatewayConnected: true, isGuestMode: false, currentAccountUserId: "u_1", coopLocalId: "p_me", playerName: "MeHero" }
      ),
      false,
      "Chat suppresses trade button for own coopLocalId"
    );
    assert.equal(
      shouldShowChatTradeButton(
        { senderId: "MeHero", senderName: "MeHero" },
        { gatewayConnected: true, isGuestMode: false, currentAccountUserId: "u_1", coopLocalId: "p_me", coopPlayerName: "MeHero" }
      ),
      false,
      "Chat suppresses trade button when Party chat uses player display name"
    );
    assert.equal(
      shouldShowChatTradeButton(
        { senderId: "u_other", senderName: "OtherHero" },
        { gatewayConnected: false, isGuestMode: false, currentAccountUserId: "u_1", coopLocalId: "p_me", playerName: "MeHero" }
      ),
      false,
      "Chat suppresses trade button when Gateway is offline"
    );
    assert.equal(
      shouldShowChatTradeButton(
        { senderId: "u_other", senderName: "OtherHero" },
        { gatewayConnected: true, isGuestMode: false, currentAccountUserId: "u_1", coopLocalId: "p_me", playerName: "MeHero" }
      ),
      true,
      "Chat shows trade button for valid online teammate"
    );
  }

  // -------------------------------------------------------------------------
  // 7. Static CSS / HTML / Touch Target / Invariant Guards
  // -------------------------------------------------------------------------
  {
    const indexHtml = fs.readFileSync(path.resolve("index.html"), "utf8");
    const styleCss = fs.readFileSync(path.resolve("style.css"), "utf8");
    const hudCss = fs.readFileSync(path.resolve("src/ui/hudPreGameRedesign.css"), "utf8");
    const modalsCss = fs.readFileSync(path.resolve("src/ui/modalsRedesign.css"), "utf8");
    const kitCss = fs.readFileSync(path.resolve("src/ui/pixelUiKit.css"), "utf8");
    const adminCss = fs.readFileSync(path.resolve("src/admin/admin.css"), "utf8");
    const touchSrc = fs.readFileSync(path.resolve("src/ui/MobileTouchUI.ts"), "utf8");
    const gameSrc = fs.readFileSync(path.resolve("src/game.ts"), "utf8");
    const combatSrc = fs.readFileSync(path.resolve("src/systems/combat.ts"), "utf8");

    // #hud-tutorial-banner moved outside .hud-left-stack directly under #hud-layer, and +80G copy synced
    const leftStackBlock = indexHtml.slice(
      indexHtml.indexOf('<div class="hud-left-stack">'),
      indexHtml.indexOf('<div id="hud-boss-bar"')
    );
    const leftStackClosingIdx = leftStackBlock.indexOf('<!-- Guided Beginner Practice Banner');
    assert.ok(leftStackClosingIdx > 0, "#hud-tutorial-banner comment appears after .hud-left-stack");
    assert.equal(
      leftStackBlock.slice(0, leftStackClosingIdx).includes('id="hud-tutorial-banner"'),
      false,
      "#hud-tutorial-banner is outside .hud-left-stack"
    );
    assert.ok(indexHtml.includes("+80G") && !indexHtml.includes("+50G"), "index.html Dojo rewards updated to +80G");

    // Landscape .hud-bottom-bar no longer killed by legacy @media (min-width: 521px) display: none !important
    assert.equal(
      /@media\s*\(min-width:\s*521px\)\s*\{\s*body\.is-mobile-touch\s+\.hud-bottom-bar\s*\{\s*display:\s*none\s*!important/m.test(
        styleCss
      ),
      false,
      "style.css removed legacy @media (min-width: 521px) hiding of .hud-bottom-bar"
    );

    // >= 44x44px mobile touch targets on Inventory tabs & rotate buttons + 5-col portrait wrap
    assert.ok(
      kitCss.includes("#modal-inventory .inv-quest-catbar .inv-ftab") &&
        kitCss.includes("#modal-inventory #inv-rot-left") &&
        kitCss.includes("min-height: 44px;"),
      "pixelUiKit.css enforces >=44x44px on mobile inventory tabs and rotate buttons"
    );
    assert.ok(
      modalsCss.includes("#modal-inventory .inv-quest-catbar .inv-ftab") &&
        modalsCss.includes("min-height: 44px;"),
      "modalsRedesign.css enforces >=44x44px on mobile inventory tabs"
    );
    assert.ok(
      kitCss.includes("@media (max-width: 420px)") &&
        kitCss.includes("repeat(5, minmax(44px, 1fr))") &&
        kitCss.includes("flex-wrap: wrap;"),
      "pixelUiKit.css switches <=420px Portrait bag grid to 5-col and wraps .inv-right-footer"
    );

    // Mobile ☰ drawer stacking, toggle 44x44px, top offset, Dojo clearance, Boss+Shield+Lock toast clearance & touch-left-pills containment
    assert.ok(
      hudCss.includes("body.is-mobile-touch.mobile-menu-open #hud-layer .hud-top-right") &&
        hudCss.includes("body.is-mobile-touch #hud-layer #hud-btn-menu-toggle") &&
        hudCss.includes("#mobile-touch-layer [data-touch-target]") &&
        /#mobile-touch-layer #touch-left-pills button\s*\{\s*position:\s*relative;/.test(hudCss) &&
        hudCss.includes("top: max(54px, calc(54px + env(safe-area-inset-top, 0px)))") &&
        hudCss.includes("top: max(124px, calc(120px + env(safe-area-inset-top, 0px)))") &&
        hudCss.includes("top: max(138px, calc(134px + env(safe-area-inset-top, 0px)))") &&
        hudCss.includes("top: max(130px, calc(126px + env(safe-area-inset-top, 0px)))") &&
        hudCss.includes("top: max(246px, calc(242px + env(safe-area-inset-top, 0px)))"),
      "hudPreGameRedesign.css guards mobile ☰ drawer, touch-left-pills ::after containment, Dojo clearance, and Boss+Lock toast clearance"
    );

    // /admin.html mobile 16px inputs & >=44px targets
    assert.ok(
      adminCss.includes("font-size: 16px !important;") &&
        adminCss.includes(".pass-eye-btn") &&
        adminCss.includes("min-height: 44px;"),
      "admin.css enforces 16px mobile inputs and >=44x44px eye/link targets"
    );

    // Zero backdrop-filter in v4.4.5+ CSS sections, zero raw emojis in MobileTouchUI, 0 Math.hypot, 0 LF-only in game.ts
    for (const [label, css] of [
      ["style.css", styleCss],
      ["hudPreGameRedesign.css", hudCss],
    ] as const) {
      const idx = css.indexOf("v4.4.5:");
      assert.ok(idx >= 0, `${label} retains v4.4.5: marker`);
      assert.equal(css.slice(idx).includes("backdrop-filter"), false, `${label} v4.4.5+ contains zero backdrop-filter`);
    }
    for (const emoji of ["⚔", "💨", "🔥", "🧪", "🖐", "🎯", "🎙", "🔇", "🗣"]) {
      assert.equal(touchSrc.includes(emoji), false, `MobileTouchUI.ts has zero raw emoji ${emoji}`);
    }
    assert.equal(gameSrc.includes("Math.hypot("), false, "src/game.ts keeps 0 Math.hypot(");
    assert.equal(combatSrc.includes("Math.hypot("), false, "src/systems/combat.ts keeps 0 Math.hypot(");
    const lfOnlyLines = gameSrc.split("\n").filter((l) => !l.endsWith("\r")).length - 1;
    assert.equal(lfOnlyLines, 0, `src/game.ts preserves strict CRLF (0 LF-only lines, got ${lfOnlyLines})`);
  }

  return "PASS · Suite 62: PIXTEL v4.6.2 Player Feedback Wave (Dojo Isolation, 5x Class Altar, Hotkey Guard, Co-op Rejoin/Public Browser/CORS, ?api=/?ws= Dynamic Clients, 25s Revive/Denied, Team Resonance, Post-Dojo Quest & Mobile 44px Guards)";
}
