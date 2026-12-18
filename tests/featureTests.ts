import assert from "node:assert/strict";
import { CLASSES } from "../src/data/classes";
import { STORY_CUTSCENES, getBossCutsceneId, interpolateCutsceneText } from "../src/data/cutscenes";
import { PIXELFX_MODS } from "../src/vfx/vfxManager";
import {
  ALL_ELEMENTS,
  ELEMENT_META,
  INFUSABLE_ELEMENTS,
  REACTION_BY_KEY,
  REACTION_SPECS,
  makeReactionKey,
} from "../src/data/elements";
import { ENEMIES } from "../src/data/enemies";
import { EXOTIC_ITEMS } from "../src/data/exoticItems";
import { GACHA_BANNERS, GACHA_KEY_ITEMS, GACHA_KEY_RECIPES, SEASONAL_ITEMS } from "../src/data/gacha";
import { HIDDEN_CRAFT_RECIPES, HIDDEN_ITEMS, rollBossHiddenDrops } from "../src/data/hiddenItems";
import { ENEMY_DROP_TABLES, MAP_ENEMY_DROP_TABLES, rollEnemyDropTable } from "../src/data/lootTables";
import { WEAPON_SKILLS, getWeaponSkillForItem, getWeaponSkillTargeting } from "../src/data/weaponSkills";
import codixelEnemiesMeta from "../src/assets/codixel-enemies.json";
import codixelIconsMeta from "../src/assets/codixel-icons.json";
import { PAL, clearFrame, createFrame, createFx, posedStyled } from "../src/vfx/pixelfx/core/index.js";
import { rasterText } from "../src/vfx/pixelfx/core/font.js";
import { BIOME_CONFIGS, GACHA_ALTAR_POS, STORAGE_CHEST_POS, TOWN_BOUNDS } from "../src/data/worldConfig";
import {
  canEnterMap,
  EXPANSION_MAPS,
  getBossArenaForMap,
  getExpansionMapPalette,
  getMapEntryWarning,
  getMapPortal,
  MAP_CATALOG,
  MAP_REGISTRY,
} from "../src/data/maps";
import { STARTER_WEAPON_BY_CLASS } from "../src/data/equipments";
import {
  CORE_16_ITEMS,
  CORE_MATERIALS,
  ITEMS,
  MERCHANT_STOCK,
  canClassEquip,
  createItemInstance,
  getItemEffectiveStats,
  pickRandomEquipByRarity,
  resolveClassReward,
} from "../src/data/items";
import { CORE_SET_BONUSES } from "../src/data/sets";
import { ItemEffectSystem } from "../src/systems/ItemEffectSystem";
import { BOSS_CODEX, LORE_TABLETS, WORLD_PROLOGUE } from "../src/data/lore";
import { QUESTS } from "../src/data/quests";
import { TRIAL_SHRINES } from "../src/data/progression";
import { FORGE_RECIPES } from "../src/data/recipes";
import { BOSS_ARENAS, TILE_SIZE, TOWN_NOTICE_BOARD_POS, WAYPOINTS, WORLD_CAMPS, WORLD_RESOURCES } from "../src/data/worldConfig";
import { EQUIP_SLOTS, type ActiveBossLock, type ClassId, type MapId, type SaveDataV2 } from "../src/data/types";
import { ColorRestorationSystem } from "../src/graphics/colorRestoration";
import {
  getClassShowcaseEquipment,
  getOrBakePixelfxHero,
  getPixelfxHeroCompiled,
  resolveHeroGearShape,
  type HeroAttackKind,
} from "../src/graphics/pixelfxHeroModels";
import { CombatSystem, type CombatContext } from "../src/systems/combat";
import { ELEMENT_DISPLAY, ForgeSystem } from "../src/systems/forgeSystem";
import { GachaSystem } from "../src/systems/gachaSystem";
import { BACKPACK_UPGRADES, InventorySystem, MAX_STASH_SLOTS, recalculatePlayerStats } from "../src/systems/inventorySystem";
import { QuestSystem } from "../src/systems/questSystem";
import { migrateV2toV3, sanitizeSaveData, SaveSystem } from "../src/systems/saveSystem";
import type { CloudSaveProvider } from "../src/net/cloudSaveClient";
import { BEGINNER_PRACTICE_STEPS } from "../src/data/tutorialSteps";
import type { EnemyEntity, HazardEntity, PlayerEntity, ProjectileEntity, TurretEntity } from "../src/world/entities";
import { findNearestInteractable } from "../src/world/interactables";
import { WorldSpawner } from "../src/world/spawner";
import { TileKind, WorldMap } from "../src/world/worldMap";
import { runRangerClassTests } from "./rangerClassTests";
import { generateMapInstanceLayout } from "../src/world/mapInstanceLayout";
import { TileRenderer } from "../src/graphics/tileRenderer";
import { sprites } from "../src/graphics/pixelSprites";
import {
  drawPa1Drone,
  drawPa1Npc,
  drawPa1NpcPortrait,
  drawPa1Turret,
  getPa1DroneFrame,
  getPa1NpcFrame,
  getPa1TurretFrame,
} from "../src/graphics/npcModels";
import {
  drawPa1CampChest,
  drawPa1GachaAltar,
  drawPa1StashChest,
  getPa1ChestFrame,
  getPa1GachaFrame,
  getPa1StashFrame,
} from "../src/graphics/chestModels";
import {
  drawPa1ArenaTotem,
  drawPa1Waypoint,
  getPa1TotemFrame,
  getPa1WaypointFrame,
} from "../src/graphics/pillarModels";
import {
  drawPa1Portal,
  drawPa1PortalPlaque,
  getPa1PortalFrame,
  getRenderablePortalsForWorld,
} from "../src/graphics/portalModels";
import {
  drawPa1ClassAltar,
  drawPa1LoreTablet,
  drawPa1MineNode,
  drawPa1NoticeBoard,
  drawPa1Plaque,
  drawPa1TrialShrine,
  getPa1ClassAltarFrame,
  getPa1LoreFrame,
  getPa1MineFrame,
  getPa1NoticeBoardFrame,
  getPa1TrialFrame,
} from "../src/graphics/envInteractableModels";
import { ATLAS_PRESETS } from "../src/vfx/vfxManager";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";
import { PixTelOpenWorldGame } from "../src/game";
import { DEFAULT_HERO_NAME, isProfanePlayerName, MAX_PLAYER_NAME_LENGTH, sanitizePlayerName } from "../src/utils/playerName";
import {
  countPossibleRandomHeroNames,
  CURATED_RANDOM_HERO_NAMES,
  RandomHeroNameRoller,
} from "../src/utils/randomHeroNames";
import { startCoopServer } from "../server/coopServer";
import { runPhase4Suite } from "./phase4Tests";
import { isItemTradable, validateTradeTransfer } from "../src/systems/tradeRules";
import { InMemoryTradePresence, MemoryTradeStore, TradeService } from "../server/tradeService";
import { TradeClient, type TradeWsClientMsg } from "../src/net/tradeClient";
import { runPhase3TradeTests } from "./phase3TradeTests";
import {
  DAILY_VAULT_LIMITS,
  GUILD_CREATE_COST_GOLD,
  GUILD_CREATE_MIN_LEVEL,
  canAssignTargetRole,
  canManageTargetRole,
  hasGuildPermission,
} from "../src/data/guildConfig";
import { VAULT_ROLE_DAILY_LIMITS, isGuildVaultItemTradable } from "../src/data/guildVaultMissionTypes";
import { GuildApiError, GuildClient } from "../src/net/guildClient";
import { runPhase3GuildCoreTests } from "./phase3GuildCoreTests";
import { runPhase3GuildVaultMissionsTests } from "./phase3GuildVaultMissionsTests";
import { runPhase3UiTests } from "./phase3UiTests";
import { runPhase3E2ESuite } from "./phase3Tests";
import { MailboxClient } from "../src/net/mailboxClient";
import { MemoryMailboxStore, createStarterSaveForUser } from "../server/mailboxService";
import { runPhase7MailboxTests } from "./phase7MailboxTests";
import { AttendanceApiError, AttendanceClient } from "../src/net/attendanceClient";
import { runPhase7AttendanceTests } from "./phase7AttendanceTests";
import { runPhase7UiTests } from "./phase7UiTests";
import { EventApiError, EventClient } from "../src/net/eventClient";
import { SAMPLE_FESTIVAL_EVENT } from "../src/data/eventDefinitions";
import { runPhase7EventsTests } from "./phase7EventsTests";
import { GiftCodeApiError, GiftCodeClient } from "../src/net/giftCodeClient";
import { runPhase7GiftCodeTests } from "./phase7GiftCodeTests";
import { runPhase7LiveOpsTests } from "./phase7Tests";
import { runPhase6ShellTests } from "./phase6ShellTests";
import { runPhase6AutogenTests } from "./phase6AutogenTests";
import { runPhase6GuidesTests } from "./phase6GuidesTests";
import { runPhase6LiveSeoTests } from "./phase6LiveSeoTests";
import { runPhase6WikiTests } from "./phase6WikiTests";
import { runRedesignFontTests } from "./redesignFontTests";
import { runProgressiveMapNpcTests } from "./progressiveMapNpcTests";
import { runCoopBalancePatchTests } from "./coopBalancePatchTests";
import { InMemoryPlayerDataRepository } from "../server/inMemoryRepository";
import { GAME_SERVERS } from "../server/serverConfig";
import { PlayerDataError, type PlayerDataRepository, type PlayerSaveRecord } from "../server/playerDataRepository";
import { setRuntimeApiOverride } from "../src/config/api";
import { AccountClient } from "../src/net/accountClient";
import { CoopClient, type WebSocketLike } from "../src/net/coopClient";
import { GameGatewayClient } from "../src/net/gameGatewayClient";
import {
  MAX_CAMERA_ZOOM,
  MIN_CAMERA_ZOOM,
  computeViewportMetrics,
  detectDisplayProfile,
} from "../src/systems/cameraSettings";
import { getChatConnectionLabel, getChatUnavailableMessage } from "../src/ui/ChatPanel";
import {
  DialogueModalUI,
  getEffectiveBaseSellPrice,
  getEffectiveBuyPrice,
  getEffectiveItemSellValue,
  getItemCatalogOverride,
  syncItemCatalogOverrides,
} from "../src/ui/DialogueModal";
import { InventoryModalUI } from "../src/ui/InventoryModal";
import { WS_PROTOCOL_VERSION, type NetGamePacket, type PlayerNetSnapshot, type WsServerToClientMsg } from "../src/net/protocol";
import { BGM_TRACKS, BgmSequencer } from "../src/audio/bgmSequencer";
import {
  AUDIO_STORAGE_KEY,
  ChiptuneSynth,
  HYBRID_SFX_IDS,
  NPC_VOICE_PROFILES,
  computeSpatialParams,
  sfx,
} from "../src/audio/chiptuneSynth";
import { runMailboxAdminAndQaTests } from "./mailboxAdminQaTests";
import { runSuperAdminOAuthTests } from "./superAdminOAuthTests";
import { runAuthTestSuite } from "./authTests";
import { runWave4UiAndRigTests } from "./wave4UiAndRigTests";
import { runOnboardingTestSuite } from "./onboardingTests";
import { runV41CoopAndAuthTests } from "./v41CoopAndAuthTests";
import { runCrashResilienceTests } from "./crashResilienceTests";
import { runDungeonRoomsAndSlotsTests } from "./dungeonRoomsAndSlotsTests";
import { EXPANSION_WEAPONS } from "../src/data/expansionWeapons";
import { VoiceChatManager, shouldInitiateVoiceOffer } from "../src/net/voiceChatManager";
import {
  findSafeCoopActivityOrigin,
  getCoopWaveSpawnConfig,
  isCoopActivityOriginWalkable,
} from "../src/systems/coopActivities";
import {
  canEquipItem,
  getAvailableAbilityIds,
  getItemRequiredLevel,
} from "../src/systems/inventorySystem";
import {
  TRADING_LOBBY_TIERS,
  canEnterTradingLobby,
  computeDungeonCarryDamageMultiplier,
  createDungeonPartyLobby,
} from "../src/systems/dungeonRooms";

// Lightweight headless mocks for browser globals so all systems run at pure logic speed in Node
(globalThis as unknown as { performance?: { now: () => number } }).performance ??= {
  now: () => Date.now(),
};

const memStore = new Map<string, string>();
const sessionMemStore = new Map<string, string>();
(globalThis as unknown as { localStorage?: unknown }).localStorage ??= {
  getItem: (k: string) => memStore.get(k) ?? null,
  setItem: (k: string, v: string) => {
    memStore.set(k, v);
  },
  removeItem: (k: string) => {
    memStore.delete(k);
  },
};
(globalThis as unknown as { sessionStorage?: unknown }).sessionStorage = {
  getItem: (k: string) => sessionMemStore.get(k) ?? null,
  setItem: (k: string, v: string) => {
    sessionMemStore.set(k, v);
  },
  removeItem: (k: string) => {
    sessionMemStore.delete(k);
  },
};

function makeMockCanvas() {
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

(globalThis as unknown as { window?: unknown }).window ??= {
  innerWidth: 960,
  innerHeight: 540,
  location: {
    href: "https://pixtel.pages.dev/",
    origin: "https://pixtel.pages.dev",
    pathname: "/",
    protocol: "https:",
    search: "",
  },
  addEventListener: () => {},
  setTimeout: globalThis.setTimeout.bind(globalThis),
  clearTimeout: globalThis.clearTimeout.bind(globalThis),
};

(globalThis as unknown as { document?: unknown }).document ??= {
  activeElement: null,
  fullscreenElement: null,
  createElement: () => makeMockCanvas(),
};

interface MockVfxCall {
  modId: string;
  opts: Record<string, unknown>;
}

function createMockVfx(record?: { live: MockVfxCall[]; pooled: MockVfxCall[] }) {
  return {
    spawnLive: (modId: string, opts: Record<string, unknown> = {}) => {
      record?.live.push({ modId, opts });
      return null;
    },
    spawnPooled: (presetKey: string, opts: Record<string, unknown> = {}) => {
      record?.pooled.push({ modId: presetKey, opts });
      return null;
    },
    spawnDamageText: () => {},
    spawnPixelDot: () => {},
    clearAll: () => {},
    update: () => {},
  } as unknown as CombatContext["vfx"];
}

function makeTestPlayer(classId: ClassId = "prism_knight"): PlayerEntity {
  const cdef = CLASSES.find((c) => c.id === classId)!;
  return {
    classId,
    x: 50 * TILE_SIZE + 8,
    y: 50 * TILE_SIZE + 8,
    vx: 0,
    vy: 0,
    facing: 1,
    facingDir: "right",
    aimAngle: 0,
    radius: 5.5,
    level: 10,
    xp: 0,
    xpNext: 500,
    statPoints: 0,
    allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
    hp: cdef.baseStats.hp,
    maxHp: cdef.baseStats.hp,
    atk: 40,
    def: 8,
    spd: cdef.baseStats.spd,
    crit: 20,
    critMult: 1.9,
    elementBonus: 15,
    stamina: 100,
    maxStamina: 100,
    staminaRegenDelay: 0,
    exhausted: false,
    sprinting: false,
    overdrive: 40,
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

function makeTestHarness(classId: ClassId = "prism_knight") {
  const world = new WorldMap();
  const spawner = new WorldSpawner();
  spawner.reset();
  const colorSys = new ColorRestorationSystem();
  colorSys.reset();
  const inv = new InventorySystem();
  inv.resetStarterKit();
  // Arm test harness with class starter gear + accessory + Chroma Coating for v2.6 armed feature suites
  const starterWpnId = STARTER_WEAPON_BY_CLASS[classId];
  inv.addItem(starterWpnId, 1);
  const wpnInst = inv.bag.find((b) => b.defId === starterWpnId);
  if (wpnInst) inv.equipFromBag(wpnInst.uid, classId);
  inv.addItem("rng_copper", 1);
  const accInst = inv.bag.find((b) => b.defId === "rng_copper");
  if (accInst) inv.equipFromBag(accInst.uid, classId);
  inv.addItem("pot_coating", 1);

  const quests = new QuestSystem();
  quests.reset();
  const combat = new CombatSystem();
  const player = makeTestPlayer(classId);
  recalculatePlayerStats(player, inv, false);

  const projectiles: ProjectileEntity[] = [];
  const turrets: TurretEntity[] = [];
  const hazards: HazardEntity[] = [];
  let defeatedCount = 0;
  let bossesDefeatedEvents = 0;
  let hitstopTotal = 0;
  let bossLock: ActiveBossLock | null = null;

  const ctx: CombatContext = {
    player,
    world,
    spawner,
    vfx: createMockVfx(),
    colorSys,
    inv,
    quests,
    projectiles,
    turrets,
    hazards,
    addShake: () => {},
    addHitstop: (s) => {
      hitstopTotal += s;
    },
    notify: () => {},
    onGainXp: (amt) => {
      player.xp += amt;
    },
    getBossLock: () => bossLock,
    onBossLockTrigger: (boss) => {
      const arena = BOSS_ARENAS[boss.defId];
      if (!arena) return;
      bossLock = {
        bossUid: boss.uid,
        bossDefId: boss.defId,
        arenaLabel: arena.label,
        cx: arena.cx,
        cy: arena.cy,
        radius: arena.radius,
      };
    },
    onBossDefeated: () => {
      bossesDefeatedEvents += 1;
      bossLock = null;
    },
    onPlayerDefeated: () => {
      defeatedCount += 1;
      if (bossLock) {
        spawner.resetBossOnPlayerDeath(bossLock.bossUid);
        bossLock = null;
      }
    },
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0, reactionsTriggered: 0 },
  };

  return {
    ctx,
    combat,
    world,
    spawner,
    colorSys,
    inv,
    quests,
    player,
    projectiles,
    turrets,
    hazards,
    getDefeatedCount: () => defeatedCount,
    getBossesDefeatedEvents: () => bossesDefeatedEvents,
    getHitstopTotal: () => hitstopTotal,
    getBossLock: () => bossLock,
  };
}

function spawnDummyEnemy(spawner: WorldSpawner, x: number, y: number, defId = "quartz_stalker"): EnemyEntity {
  const edef = ENEMIES[defId];
  const e: EnemyEntity = {
    uid: Math.floor(Math.random() * 1e9),
    defId,
    campId: "test_camp",
    biome: edef.biome,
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
    atk: edef.atk,
    def: edef.def,
    spd: edef.spd,
    level: edef.level,
    isBoss: !!edef.isBoss,
    isWorldBoss: !!edef.isWorldBoss,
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
    bleachShield: edef.bleachShield ?? 0,
    maxBleachShield: edef.bleachShield ?? 0,
    totemChannelTimer: 0,
  };
  spawner.enemies.push(e);
  return e;
}

const results: string[] = [];
function runTest(name: string, fn: () => void) {
  fn();
  results.push(`PASS · ${name}`);
}

runTest("Phase 4 MapRegistry level gates and world-content references", () => {
  assert.deepEqual(Object.keys(MAP_REGISTRY), ["town", "meadow", "quartz", "amber", "ruins"]);
  assert.equal(MAP_REGISTRY.town.safeZone, true);
  assert.equal(MAP_REGISTRY.meadow.safeZone, false);
  assert.equal(canEnterMap("town", 0), true);
  assert.equal(canEnterMap("meadow", 0), false);
  assert.equal(canEnterMap("quartz", 5), true);
  assert.equal(canEnterMap("unknown-map", 99), false);
  assert.match(getMapEntryWarning("ruins", 1) ?? "", /Cần cấp 15/);
  assert.match(getMapEntryWarning("ruins", 15) ?? "", /Cảnh báo/);
  assert.equal(getMapEntryWarning("ruins", 20), null);
  assert.equal(getMapPortal("town", "town_to_meadow")?.toMapId, "meadow");
  for (const map of Object.values(MAP_REGISTRY)) {
    const camps = WORLD_CAMPS.filter((camp) => camp.biome === map.id);
    const enemyLevels = map.enemyIds.map((enemyId) => ENEMIES[enemyId].level);
    assert.equal(
      map.spawnCount,
      camps.reduce((count, camp) => count + camp.enemies.reduce((sum, enemy) => sum + enemy.count, 0), 0)
    );
    assert.deepEqual(
      map.enemyLevelRange,
      enemyLevels.length ? [Math.min(...enemyLevels), Math.max(...enemyLevels)] : null
    );
    assert.ok(map.spawnDensity >= 0 && map.spawnDensity <= 1);
    assert.equal(map.biome, map.id);
    assert.deepEqual(map.mineIds, map.resourceIds);
    assert.deepEqual(map.respawnWaypointIds, map.waypointIds);
    for (const portal of map.portals) {
      if (portal.destinationWaypointId) {
        const destination = MAP_CATALOG[portal.toMapId];
        assert.ok("waypointIds" in destination && destination.waypointIds.includes(portal.destinationWaypointId));
      }
    }
    for (const campId of map.spawnCampIds) {
      assert.ok(WORLD_CAMPS.some((camp) => camp.id === campId && camp.biome === map.id));
    }
    for (const resourceId of map.resourceIds) {
      assert.ok(WORLD_RESOURCES.some((resource) => resource.id === resourceId && resource.biome === map.id));
    }
    for (const chestId of map.chestIds) {
      assert.ok(
        camps.some((camp) => camp.id === chestId && camp.hasLockedChest) ||
          WAYPOINTS.some(
            (waypoint) => `wp_chest_${waypoint.id}` === chestId && waypoint.biome === map.id && !waypoint.initiallyUnlocked
          )
      );
    }
  }
});

runTest("Phase 4 expansion maps have unique, level-scaled catalog metadata", () => {
  const expansionIds = ["marsh", "beach", "ice_cave", "volcano", "dungeon_sanctum"] as const;
  for (const id of expansionIds) {
    const map = EXPANSION_MAPS[id];
    assert.equal(map.id, id);
    assert.equal(map.size.columns, 160);
    assert.equal(map.size.rows, 160);
    assert.equal(map.safeZone, false);
    assert.ok(map.minLevel > 0);
    assert.ok(map.recommendedLevel >= map.minLevel);
    assert.ok(map.enemyIds.length > 0);
    assert.ok(map.enemyLevelRange[1] >= map.enemyLevelRange[0]);
    const enemyLevels = map.enemyIds.map((enemyId) => ENEMIES[enemyId].level);
    assert.deepEqual(map.enemyLevelRange, [Math.min(...enemyLevels), Math.max(...enemyLevels)]);
    assert.ok(map.tileset.startsWith("procedural-"));
    assert.ok(map.enemyIds.every((enemyId) => Boolean(ENEMIES[enemyId])));
    assert.ok(map.bossIds.every((bossId) => ENEMIES[bossId]?.isBoss));
    assert.ok(map.mineIds.length > 0);
    assert.ok(map.chestIds.length > 0);
    assert.ok(map.waypointIds.includes(map.respawnWaypointId));
    for (const portal of map.portals) assert.ok(MAP_CATALOG[portal.toMapId]);
  }
  assert.deepEqual(Object.keys(MAP_CATALOG), [
    "town", "meadow", "quartz", "amber", "ruins", "marsh", "beach", "ice_cave", "volcano", "dungeon_sanctum",
  ]);
  assert.equal(canEnterMap("ice_cave", 14), false);
  assert.equal(canEnterMap("ice_cave", 15), true);
  assert.match(getMapEntryWarning("volcano", 1) ?? "", /Cần cấp 12/);
});

runTest("Phase 4 expansion layouts are deterministic, distinct, and keep entrances walkable", () => {
  const mapIds = ["marsh", "beach", "ice_cave", "volcano", "dungeon_sanctum"] as const;
  const generated = mapIds.map((mapId) => generateMapInstanceLayout(mapId));
  const renderer = new TileRenderer();
  sprites.init();
  for (let index = 0; index < mapIds.length; index++) {
    const mapId = mapIds[index];
    const layout = generated[index];
    const repeat = generateMapInstanceLayout(mapId);
    const world = new WorldMap(mapId);
    assert.deepEqual(repeat.tiles, layout.tiles, `${mapId} layout is deterministic`);
    assert.deepEqual(repeat.variants, layout.variants, `${mapId} tileset variants are deterministic`);
    assert.deepEqual(world.tiles, layout.tiles, `${mapId} layout loads into an isolated WorldMap`);
    assert.equal(layout.columns, 160);
    assert.equal(layout.rows, 160);
    const palette = getExpansionMapPalette(mapId, true);
    assert.notEqual(palette.groundA, BIOME_CONFIGS[layout.biome].restored.groundA);
    const drawCalls: unknown[] = [];
    const ctx = makeMockCanvas().getContext() as CanvasRenderingContext2D;
    ctx.drawImage = ((image: CanvasImageSource) => drawCalls.push(image)) as typeof ctx.drawImage;
    renderer.drawVisibleGround(ctx, world, new ColorRestorationSystem(), 80 * TILE_SIZE, 80 * TILE_SIZE, 16, 16, 0);
    assert.ok(
      sprites.expansionTilesBleached[mapId].grounds.some((ground) => ground === drawCalls[0]),
      `${mapId} renders with its custom procedural tileset`
    );
    const walkable = (tx: number, ty: number) => {
      const tile = layout.tiles[ty * layout.columns + tx];
      return tile !== TileKind.Wall && tile !== TileKind.Water && tile !== TileKind.Lava;
    };
    assert.ok(walkable(layout.spawnPoint.tx, layout.spawnPoint.ty));
    for (const point of [...EXPANSION_MAPS[mapId].waypoints, ...EXPANSION_MAPS[mapId].mines, ...EXPANSION_MAPS[mapId].chests]) {
      assert.ok(walkable(point.tx, point.ty), `${mapId} point ${point.id} is reachable terrain`);
    }
    for (const portal of layout.portals) {
      assert.ok(walkable(Math.floor(portal.x / TILE_SIZE), Math.floor(portal.y / TILE_SIZE)));
    }
  }
  assert.notDeepEqual(generated[0].tiles, generated[1].tiles, "Marsh and beach terrain differ");
  assert.notDeepEqual(generated[1].tiles, generated[2].tiles, "Beach and ice cave terrain differ");
  assert.notDeepEqual(generated[2].tiles, generated[3].tiles, "Ice cave and volcano terrain differ");
  assert.ok(generated[0].tiles.includes(TileKind.Water), "Marsh contains water");
  assert.ok(generated[1].tiles.includes(TileKind.Water), "Beach contains a shoreline");
  assert.ok(generated[2].tiles.filter((tile) => tile === TileKind.Wall).length > 4 * 160, "Ice cave contains cave walls");
  assert.ok(generated[3].tiles.includes(TileKind.Lava), "Volcano contains lava");
});

runTest("Phase 4 portals are source-map scoped and map drops reject foreign enemies", () => {
  const colorSys = new ColorRestorationSystem();
  const world = new WorldMap();
  for (const map of Object.values(MAP_REGISTRY)) {
    for (const portal of map.portals) {
      assert.equal(world.getBiomeAtWorld(portal.x, portal.y), map.id, `${portal.id} is in its source biome`);
      assert.equal(world.isBlocked(portal.x, portal.y, 4), false, `${portal.id} is reachable`);
      const target = findNearestInteractable(
        portal.x,
        portal.y,
        colorSys,
        [],
        [],
        undefined,
        false,
        new Set(),
        false,
        map.id
      );
      assert.equal(target?.kind, "portal", `${portal.id} is available from its source map`);
      if (target?.kind === "portal") assert.equal(target.portal.id, portal.id);
    }
  }
  for (const map of Object.values(EXPANSION_MAPS)) {
    const isolatedWorld = new WorldMap(map.id);
    for (const portal of map.portals) {
      assert.equal(isolatedWorld.isBlocked(portal.x, portal.y, 4), false, `${portal.id} is reachable in its instance`);
      const target = findNearestInteractable(
        portal.x,
        portal.y,
        colorSys,
        [],
        [],
        undefined,
        false,
        new Set(),
        false,
        map.id
      );
      assert.equal(target?.kind, "portal", `${portal.id} is available in its instance`);
      if (target?.kind === "portal") assert.equal(target.portal.id, portal.id);
    }
  }
  assert.ok(MAP_ENEMY_DROP_TABLES.meadow.boss_xing_warden);
  assert.deepEqual(rollEnemyDropTable("boss_xing_warden", "ruins"), []);
  assert.ok(rollEnemyDropTable("boss_xing_warden", "meadow").some((drop) => drop.itemId === "mat_warden_crest"));
});

runTest("Phase 4 100k enemy-drop simulation matches configured probabilities", () => {
  const sampleCount = 100_000;
  const observed = new Map<string, number>();
  for (let sample = 0; sample < sampleCount; sample++) {
    for (const drop of rollEnemyDropTable("null_slime", "meadow")) {
      observed.set(drop.itemId, (observed.get(drop.itemId) ?? 0) + 1);
    }
  }
  for (const entry of ENEMY_DROP_TABLES.null_slime!.rolls) {
    const expected = sampleCount * entry.chance;
    const standardDeviation = Math.sqrt(sampleCount * entry.chance * (1 - entry.chance));
    const actual = observed.get(entry.itemId) ?? 0;
    assert.ok(
      Math.abs(actual - expected) <= standardDeviation * 6 + 2,
      `${entry.itemId}: observed ${actual}, expected near ${expected}`
    );
  }
});

runTest("Phase 4 portal interaction enforces level gates and teleports to destination waypoint", () => {
  const toasts: string[] = [];
  const game = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: (message) => toasts.push(message),
    onBossVictory: () => {},
  });
  game.startNewGame("prism_knight", false, "Map Tester", false);

  const portal = getMapPortal("town", "town_to_meadow");
  assert.ok(portal);
  const startX = game.player.x;
  const startY = game.player.y;
  game.nearestInteractable = { kind: "portal", portal, x: portal.x, y: portal.y, prompt: "", dist: 0 };
  game.interactNearest();
  assert.equal(game.player.x, startX);
  assert.equal(game.player.y, startY);
  assert.match(toasts[toasts.length - 1], /Cần Lv 2/);

  game.player.level = 2;
  game.interactNearest();
  assert.equal(game.currentMapId, "town", "Sealed portal still blocks without catalyst materials");
  assert.match(toasts[toasts.length - 1], /Lõi Glitch/);

  game.inv.addItem("mat_glitch_core", 3);
  game.inv.addItem("mat_iron_ore", 2);
  game.interactNearest();
  const destination = WAYPOINTS.find((waypoint) => waypoint.id === portal.destinationWaypointId)!;
  assert.equal(game.currentBiome, "meadow");
  assert.equal(game.player.x, destination.tx * TILE_SIZE + 8);
  assert.equal(game.player.y, destination.ty * TILE_SIZE + 8);
  assert.equal(game.inv.countItem("mat_glitch_core"), 0, "Seal materials consumed on unlock");
  assert.equal(game.unlockedPortalIds.has("town_to_meadow"), true);
  assert.match(toasts[toasts.length - 1], /Đã đến ĐỒNG CỎ XÁM/);
});

runTest("Phase 4 expansion portal switches isolated world, spawns map content, and returns to legacy map", () => {
  const toasts: string[] = [];
  const game = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: (message) => toasts.push(message),
    onBossVictory: () => {},
  });
  game.startNewGame("prism_knight", false, "Map Instance Tester", false);
  game.player.level = 5;
  game.fastTravelToMap("beach");
  assert.equal(game.currentMapId, "town", "Undiscovered maps cannot be used for fast travel");
  assert.match(toasts[toasts.length - 1], /chưa được khám phá/i);

  const enterPortal = MAP_REGISTRY.meadow.portals.find((portal) => portal.toMapId === "beach")!;
  game.player.level = 2;
  game.nearestInteractable = {
    kind: "portal",
    portal: enterPortal,
    x: enterPortal.x,
    y: enterPortal.y,
    prompt: "",
    dist: 0,
  };
  game.interactNearest();
  assert.equal(game.currentMapId, "town", "Expansion map portal preserves the active world below its level requirement");
  assert.match(toasts[toasts.length - 1], /Cần cấp 3|Cần Lv 4/);

  game.player.level = 4;
  game.defeatedBossIds.add("boss_xing_warden");
  game.inv.addItem("mat_warden_crest", 1);
  game.inv.addItem("mat_ancient_sap", 2);
  game.interactNearest();

  assert.equal(game.currentMapId, "beach");
  assert.equal(game.world.mapId, "beach");
  assert.equal(game.player.x, EXPANSION_MAPS.beach.spawnPoint.tx * TILE_SIZE + 8);
  assert.ok(game.spawner.enemies.length > 0, "Expansion map portal initializes local enemies");
  assert.ok(game.spawner.enemies.some((enemy) => enemy.isBoss), "Expansion map portal initializes its configured boss");
  assert.ok(game.spawner.resources.length > 0, "Expansion map portal initializes local mines");
  assert.ok(game.spawner.chests.length > 0, "Expansion map portal initializes local chests");
  assert.ok(game.mapLoadingTimer > 0, "Map transition displays its loading overlay");
  assert.equal(game.saveSys.load()?.mapId, "beach", "Map transition persists the selected map");
  const deepWaypoint = EXPANSION_MAPS.beach.waypoints[1];
  game.nearestInteractable = {
    kind: "map_waypoint",
    mapId: "beach",
    waypoint: deepWaypoint,
    unlocked: false,
    x: deepWaypoint.tx * TILE_SIZE + 8,
    y: deepWaypoint.ty * TILE_SIZE + 8,
    prompt: "",
    dist: 0,
  };
  game.interactNearest();
  assert.equal(game.player.respawnWaypointId, deepWaypoint.id, "Map-local waypoint becomes the respawn point");
  assert.ok(
    game.saveSys.load()?.unlockedMapWaypointsByMap?.beach?.includes(deepWaypoint.id),
    "Map-local waypoint activation is saved by map"
  );

  const exitPortal = EXPANSION_MAPS.beach.portals[0];
  game.nearestInteractable = {
    kind: "portal",
    portal: exitPortal,
    x: exitPortal.x,
    y: exitPortal.y,
    prompt: "",
    dist: 0,
  };
  game.interactNearest();
  assert.equal(game.currentMapId, "meadow");
  assert.equal(game.world.mapId, null);
  assert.ok(game.discoveredMapIds.has("beach") && game.discoveredMapIds.has("meadow"));
  game.fastTravelToMap("beach");
  assert.equal(game.currentMapId, "beach", "Discovered expansion maps support fast travel");
  assert.equal(game.world.mapId, "beach");
  assert.ok(game.saveSys.load()?.discoveredMapIds?.includes("beach"), "Discovered map state persists in saves");
});

runTest("Phase 4 map safe-zone metadata prevents hostile damage", () => {
  const h = makeTestHarness();
  h.ctx.world = new WorldMap("marsh");
  h.ctx.safeZone = true;
  h.player.x = 2_000;
  h.player.y = 2_000;
  const hp = h.player.hp;
  h.combat.damagePlayer(h.ctx, 40, h.player.x - 10, h.player.y);
  assert.equal(h.player.hp, hp);
});

runTest("Chat availability explains offline channels and supports private-room chat", () => {
  assert.equal(getChatUnavailableMessage("world", false, false), "Chat công cộng cần đăng nhập và kết nối máy chủ.");
  assert.equal(getChatUnavailableMessage("party", false, false), "Hãy tham gia phòng Co-op để chat Tổ Đội.");
  assert.equal(getChatUnavailableMessage("party", false, true), null);
  assert.equal(getChatUnavailableMessage("guild", false, true, true), "Chat Bang Hội cần đăng nhập và kết nối máy chủ.");
  assert.equal(getChatUnavailableMessage("guild", true, true, false), "Hãy gia nhập Bang Hội [G] để sử dụng kênh chat Bang.");
  assert.equal(getChatUnavailableMessage("guild", true, false, true), null);
  assert.equal(getChatConnectionLabel(false, true, ""), "Phòng Co-op đang hoạt động · chat Tổ Đội");
});

// ============================================================================
// 1. STORYLINE, LORE TABLETS, WALKABILITY & 5-ACT QUEST CAMPAIGN
// ============================================================================
runTest("Storyline, 8 Lore Tablets, Map Walkability & 5-Act Quests", () => {
  assert.equal(LORE_TABLETS.length, 8, "Should have 8 Ancient Lore Tablets");
  assert.equal(BOSS_CODEX.length, 4, "Should have 4 Boss Codex profiles");
  assert.ok(WORLD_PROLOGUE.paragraphs.length >= 3, "World prologue should have rich narrative paragraphs");

  const world = new WorldMap();
  const colorSys = new ColorRestorationSystem();
  colorSys.reset();

  for (const wp of WAYPOINTS) {
    assert.equal(
      world.isBlocked(wp.tx * TILE_SIZE + 8, wp.ty * TILE_SIZE + 8, 4),
      false,
      `Waypoint ${wp.id} must be walkable`
    );
  }
  for (const camp of WORLD_CAMPS) {
    assert.equal(
      world.isBlocked(camp.tx * TILE_SIZE + 8, camp.ty * TILE_SIZE + 8, 4),
      false,
      `Camp/Arena ${camp.id} must be walkable`
    );
  }
  for (const res of WORLD_RESOURCES) {
    assert.equal(
      world.isBlocked(res.tx * TILE_SIZE + 8, res.ty * TILE_SIZE + 8, 3),
      false,
      `Resource ${res.id} must be on valid ground`
    );
  }
  for (const lore of LORE_TABLETS) {
    const lx = lore.tx * TILE_SIZE + 8;
    const ly = lore.ty * TILE_SIZE + 8;
    assert.equal(world.isBlocked(lx, ly, 4), false, `Lore Tablet ${lore.id} must be walkable`);

    const discovered = new Set<string>();
    const nearUnread = findNearestInteractable(lx, ly + 6, colorSys, [], [], discovered);
    assert.ok(nearUnread && nearUnread.kind === "lore" && nearUnread.read === false);
    discovered.add(lore.id);
    const nearRead = findNearestInteractable(lx, ly + 6, colorSys, [], [], discovered);
    assert.ok(nearRead && nearRead.kind === "lore" && nearRead.read === true);
  }

  // Verify full 10-main-quest progression including q_lore_echo & q_meadow_boss!
  const qs = new QuestSystem();
  qs.reset();
  const mainQuests = QUESTS.filter((q) => q.isMain);
  assert.equal(mainQuests.length, 10, "Should have 10 sequential Main Story quests across 5 Acts");

  for (const mq of mainQuests) {
    assert.equal(qs.getState(mq.id), "available", `Main quest ${mq.id} should unlock sequentially`);
    assert.equal(qs.acceptQuest(mq.id), true);
    for (const obj of mq.objectives) {
      qs.recordEvent(obj.kind, obj.targetId, obj.required);
    }
    assert.equal(qs.getState(mq.id), "completable", `Main quest ${mq.id} should become completable`);
    const reward = qs.turnInQuest(mq.id);
    assert.ok(reward && reward.gold > 0 && reward.xp > 0);
    assert.equal(qs.getState(mq.id), "completed");
  }

  const guided = new QuestSystem();
  guided.reset();
  assert.equal(guided.acceptFirstAvailableMainQuest()?.id, "q_intro_slime");
  assert.equal(guided.getState("q_intro_slime"), "active");
  assert.equal(guided.acceptFirstAvailableMainQuest(), null);
  guided.recordEvent("kill_enemy", "null_slime", 5);
  assert.ok(guided.turnInQuest("q_intro_slime"));
  assert.equal(guided.acceptNextMainQuest("q_intro_slime")?.id, "q_lore_echo");
  assert.equal(guided.getState("q_lore_echo"), "active");
});

// ============================================================================
// 2. COMBAT RHYTHM: 4-CLASS 3-STEP COMBO, DASH-OFFSET, CHROMA DODGE & JUST-CHARGE
// ============================================================================
runTest("Overleveled players deal reduced damage to low-level enemies", () => {
  const ordinary = makeTestHarness();
  ordinary.spawner.enemies.length = 0;
  ordinary.player.level = 1;
  const ordinaryTarget = spawnDummyEnemy(ordinary.spawner, ordinary.player.x + 24, ordinary.player.y, "null_slime");
  ordinaryTarget.hp = 10000;
  ordinaryTarget.maxHp = 10000;
  ordinaryTarget.level = 1;
  ordinary.combat.damageEnemy(ordinary.ctx, ordinaryTarget, 100, false);
  const ordinaryDamage = 10000 - ordinaryTarget.hp;

  const overleveled = makeTestHarness();
  overleveled.spawner.enemies.length = 0;
  overleveled.player.level = 19;
  const overleveledTarget = spawnDummyEnemy(overleveled.spawner, overleveled.player.x + 24, overleveled.player.y, "null_slime");
  overleveledTarget.hp = 10000;
  overleveledTarget.maxHp = 10000;
  overleveledTarget.level = 1;
  overleveled.combat.damageEnemy(overleveled.ctx, overleveledTarget, 100, false);
  const overleveledDamage = 10000 - overleveledTarget.hp;

  assert.ok(overleveledDamage < ordinaryDamage * 0.35);

  const scaledSpawner = new WorldSpawner();
  scaledSpawner.reset();
  const starterMob = scaledSpawner.enemies.find((enemy) => enemy.campId === "camp_meadow_1");
  const finalBoss = scaledSpawner.enemies.find((enemy) => enemy.defId === "boss_the_eraser");
  assert.equal(starterMob?.maxHp, ENEMIES.null_slime.maxHp);
  assert.ok(finalBoss && finalBoss.maxHp > ENEMIES.boss_the_eraser.maxHp * 1.5);
});

runTest("Combat Rhythm: 3-Step Combos, Dash-Offset, Chroma Dodge & Just-Charge", () => {
  for (const c of CLASSES) {
    const h = makeTestHarness(c.id);
    h.spawner.enemies.length = 0;
    const dummy = spawnDummyEnemy(h.spawner, h.player.x + 24, h.player.y);

    // Step N1 -> N2 -> N3
    h.player.atkCd = 0;
    h.combat.performPrimaryAttack(h.ctx);
    assert.equal(h.player.comboStep, 1, `${c.id} N1 advances comboStep to 1`);

    h.player.atkCd = 0;
    h.combat.performPrimaryAttack(h.ctx);
    assert.equal(h.player.comboStep, 2, `${c.id} N2 advances comboStep to 2`);

    h.player.atkCd = 0;
    h.combat.performPrimaryAttack(h.ctx);
    assert.equal(h.player.comboStep, 0, `${c.id} N3 wraps comboStep to 0`);
    assert.ok(h.player.quickChargeTimer > 1.0, `${c.id} N3 unlocks Quick-Charge window`);
    assert.ok(dummy.hp < 5000 || h.projectiles.length > 0, `${c.id} attacks deal damage or spawn projectiles`);
  }

  // Dash-Offset Combo preservation
  const h = makeTestHarness("prism_knight");
  h.combat.performPrimaryAttack(h.ctx);
  assert.equal(h.player.comboStep, 1);
  h.combat.performDash(h.ctx, 1, 0);
  assert.ok(h.player.perfectDashWindow > 0, "Dash opens Chroma Dodge window");
  assert.ok(h.player.dashComboPreserveTimer > 0, "Dash preserves combo timer");

  // Chroma Dodge (Perfect Dash) when enemy attacks during perfectDashWindow!
  assert.equal(h.player.stamina, h.player.maxStamina - 14, "Prism Knight Dash spends 14 Thể Lực");
  h.player.skillCd = 4.0;
  h.player.stamina = 60;
  const stamBefore = h.player.stamina;
  const odBefore = h.player.overdrive;
  const hpBefore = h.player.hp;
  h.combat.damagePlayer(h.ctx, 45, h.player.x + 10, h.player.y);
  assert.equal(h.player.hp, hpBefore, "Chroma Dodge takes ZERO damage");
  assert.ok(h.player.stamina >= stamBefore + 18, "Chroma Dodge refunds +18 Stamina");
  assert.ok(h.player.overdrive >= odBefore + 12, "Chroma Dodge grants +12 Overdrive");
  assert.ok(h.player.skillCd <= 2.55, "Chroma Dodge cuts [E] cooldown by 1.5s");
  assert.ok(h.player.chromaCounterTimer > 0, "Chroma Dodge activates Chroma Counter buff");

  // Combo continues to N2 after Dash!
  h.player.atkCd = 0;
  h.combat.performPrimaryAttack(h.ctx);
  assert.equal(h.player.comboStep, 2, "Dash-Offset preserves combo step from N1 -> N2");

  // Just-Charge Lv2 stamina & hitstop
  h.player.stamina = 80;
  const hsBefore = h.getHitstopTotal();
  h.combat.performChargedAttack(h.ctx, true);
  assert.equal(h.player.stamina, 80 - 10, "Prism Knight Just-Charge costs 10 net Thể Lực (16 - 6 refund)");
  assert.ok(h.getHitstopTotal() > hsBefore, "Just-Charge triggers crisp hitstop");

  // Prism Knight Just-Parry
  h.player.skillCd = 0;
  h.combat.performSkillE(h.ctx);
  const fullCd = h.player.skillCd;
  h.player.invuln = 0;
  h.combat.damagePlayer(h.ctx, 50, h.player.x + 20, h.player.y);
  assert.equal(h.player.hp, hpBefore, "Just-Parry blocks all damage");
  assert.ok(h.player.skillCd <= fullCd * 0.51, "Just-Parry halves [E] cooldown");
});

runTest("LMB pressure, charged counter interrupt, reaction interrupt, and guard crack", () => {
  const h = makeTestHarness("prism_knight");
  h.spawner.enemies.length = 0;
  const target = spawnDummyEnemy(h.spawner, h.player.x + 24, h.player.y, "quartz_stalker");
  target.bleachShield = 0;
  target.maxBleachShield = 0;
  h.player.stamina = 40;

  for (let i = 0; i < 3; i++) {
    h.player.atkCd = 0;
    h.combat.performPrimaryAttack(h.ctx);
  }
  assert.ok((target.counterWindupTime ?? 0) > 0, "A full LMB combo telegraphs the elite counter");
  assert.equal(h.player.stamina, 46, "Only the combo finisher refunds stamina");

  const hpBeforeCharge = target.hp;
  h.player.atkCd = 0;
  h.combat.performChargedAttack(h.ctx);
  assert.equal(target.counterWindupTime, 0, "A charged strike interrupts the counter windup");
  assert.ok(target.vulnTime >= 2.4, "Interrupting the counter opens a brief weakpoint");
  assert.ok(target.hp < hpBeforeCharge, "Charged strike damages the countering enemy");

  const reactiveTarget = spawnDummyEnemy(h.spawner, h.player.x + 30, h.player.y, "quartz_stalker");
  reactiveTarget.element = "ice";
  reactiveTarget.elementTime = 5;
  reactiveTarget.counterWindupTime = 0.5;
  reactiveTarget.reactionIcd = 0;
  h.combat.damageEnemy(h.ctx, reactiveTarget, 20, false, "hit-fire", "fire", 0, 0, 1, false, "light");
  assert.equal(reactiveTarget.counterWindupTime, 0, "An elemental reaction interrupts the counter windup");
  assert.ok(reactiveTarget.vulnTime >= 2.4, "Reaction interruption opens a weakpoint");

  reactiveTarget.guardTime = 2;
  h.combat.damageEnemy(h.ctx, reactiveTarget, 20, false, "hit-cyan", undefined, 0, 0, 1, false, "light");
  assert.ok(reactiveTarget.guardTime > 0, "Light attacks do not break an enemy guard");
  h.combat.damageEnemy(h.ctx, reactiveTarget, 20, false, "hit-cyan", undefined, 0, 0, 1, false, "skill");
  assert.equal(reactiveTarget.guardTime, 0, "A skill cracks the guard instead of being reduced");
});

// ============================================================================
// 3. 9-ELEMENT MATRIX (ALL 28 PAIRWISE + PRISM REFRACTION 3 HOMING BOLTS)
// ============================================================================
runTest("9-Element Chroma Reaction Matrix (All 28 Pairwise + Prism 3-Bolt Refraction)", () => {
  assert.equal(ALL_ELEMENTS.length, 9, "Must define exactly 9 canonical elements");
  assert.equal(INFUSABLE_ELEMENTS.length, 8, "Must define 8 infusable elements");
  assert.equal(REACTION_SPECS.length, 29, "Must define 6 Original + 22 Expanded + 1 Prism = 29 reactions");

  // Verify complete C(8,2) = 28 pairwise coverage!
  for (let i = 0; i < INFUSABLE_ELEMENTS.length; i++) {
    for (let j = i + 1; j < INFUSABLE_ELEMENTS.length; j++) {
      const key = makeReactionKey(INFUSABLE_ELEMENTS[i], INFUSABLE_ELEMENTS[j]);
      assert.ok(
        REACTION_BY_KEY.get(key),
        `Missing pairwise reaction spec for ${INFUSABLE_ELEMENTS[i]} + ${INFUSABLE_ELEMENTS[j]}`
      );
    }
  }

  const h = makeTestHarness("chroma_mage");
  h.spawner.enemies.length = 0;
  const e1 = spawnDummyEnemy(h.spawner, 52 * TILE_SIZE, 50 * TILE_SIZE);
  const e2 = spawnDummyEnemy(h.spawner, 52 * TILE_SIZE + 28, 50 * TILE_SIZE);

  // 1. fire + ice -> Thermal Shatter (vulnTime)
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-fire", "fire");
  assert.equal(e1.element, "fire");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-ice", "ice");
  assert.equal(e1.element, null);
  assert.ok(e1.vulnTime >= 4.0, "Thermal Shatter shreds DEF (vulnTime)");

  // 2. fire + nature -> Toxic Eruption (spawns acid_pool hazard)
  e1.reactionIcd = 0;
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-fire", "fire");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-poison", "nature");
  assert.ok(h.hazards.some((hz) => hz.kind === "acid_pool"), "Toxic Eruption spawns Acid Pool ground field");

  // 3. ice + nature -> Cryo-Root (roots non-boss enemy)
  e1.reactionIcd = 0;
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-ice", "ice");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-poison", "nature");
  assert.ok(e1.rootTime >= 1.5, "Cryo-Root immobilizes enemy");

  // 4. ice + volt -> Superconduct (chains lightning + +15% Crit vulnerability)
  e1.reactionIcd = 0;
  const e2HpBefore = e2.hp;
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-ice", "ice");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "zap-hit", "volt");
  assert.ok(e2.hp < e2HpBefore, "Superconduct chains lightning to nearby enemy");
  assert.ok(e1.critVulnTime >= 4.5, "Superconduct applies +15% Crit vulnerability");

  // 5. fire + volt -> Overload Blast (breaks >= 40% Bleach Shield)
  e1.reactionIcd = 0;
  e1.bleachShield = 120;
  e1.maxBleachShield = 120;
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-fire", "fire");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "zap-hit", "volt");
  assert.ok(e1.bleachShield < 40, "Overload Blast heavily damages Bleach Shield");

  // 6. nature + volt -> Catalyze (+15 Stamina & +10 Overdrive)
  e1.reactionIcd = 0;
  h.player.stamina = 40;
  h.player.overdrive = 20;
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-poison", "nature");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "zap-hit", "volt");
  assert.ok(h.player.stamina >= 55, "Catalyze restores Stamina");
  assert.ok(h.player.overdrive >= 30, "Catalyze grants +10 Overdrive");

  // 7. Expanded: void + fire -> Void Flare Burst (strips enrageBuffTime & pulls nearby e2)
  e1.reactionIcd = 0;
  e1.enrageBuffTime = 6.0;
  const distBefore = Math.hypot(e2.x - e1.x, e2.y - e1.y);
  h.combat.damageEnemy(h.ctx, e1, 20, false, "explode-plasma", "void");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-fire", "fire");
  assert.equal(e1.enrageBuffTime, 0, "Void Flare Burst strips enemy speed/armor buff");
  assert.ok(Math.hypot(e2.x - e1.x, e2.y - e1.y) < distBefore, "Void Flare Burst pulls nearby enemies inward");

  // 8. Expanded: void + ice -> Null Frost (spawns null_frost field + normalAmpTime)
  e1.reactionIcd = 0;
  h.combat.damageEnemy(h.ctx, e1, 20, false, "explode-plasma", "void");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-ice", "ice");
  assert.ok(h.hazards.some((hz) => hz.kind === "null_frost"), "Null Frost spawns chill field");
  assert.ok(e1.normalAmpTime >= 2.0, "Null Frost amplifies Normal/Charge damage");

  // 9. Expanded: void + volt -> Void Arc (applies Disrupt)
  e1.reactionIcd = 0;
  h.combat.damageEnemy(h.ctx, e1, 20, false, "explode-plasma", "void");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "zap-hit", "volt");
  assert.ok(e1.disruptTime >= 2.0, "Void Arc applies Disrupt debuff");

  // 10. Expanded: chroma + fire -> Chroma Ignis (heals +10% HP & re-applies chroma mark!)
  e1.reactionIcd = 0;
  h.player.hp = Math.floor(h.player.maxHp * 0.5);
  const hpBeforeIgnis = h.player.hp;
  h.combat.damageEnemy(h.ctx, e1, 20, false, "crit-gold", "chroma");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-fire", "fire");
  assert.ok(h.player.hp > hpBeforeIgnis, "Chroma Ignis heals player +10% HP");
  assert.equal(e1.element, "chroma", "Chroma Ignis re-applies Chroma mark");

  // 11. Expanded: fire + wind -> Firestorm Vortex (spreads fire to adjacent e2!)
  e1.element = null;
  e1.reactionIcd = 0;
  e2.element = null;
  e2.x = e1.x + 24;
  e2.y = e1.y;
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-fire", "fire");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-cyan", "wind");
  assert.equal(e2.element, "fire", "Firestorm Vortex spreads Fire aura to nearby enemy");

  // 12. Expanded: quake + ice -> Tectonic Shatter (grants +35% next Charge Attack!)
  e1.reactionIcd = 0;
  h.player.tectonicChargeBonus = false;
  h.combat.damageEnemy(h.ctx, e1, 20, false, "ground-slam", "quake");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-ice", "ice");
  assert.equal(h.player.tectonicChargeBonus, true, "Tectonic Shatter empowers next Charge Attack by +35%");

  // 13. Universal Rule: fire + prism -> Prismatic Refraction (preserves fire aura & fires 3 homing bolts!)
  e1.reactionIcd = 0;
  h.projectiles.length = 0;
  h.combat.damageEnemy(h.ctx, e1, 20, false, "hit-fire", "fire");
  h.combat.damageEnemy(h.ctx, e1, 20, false, "crit-gold", "prism");
  assert.equal(e1.element, "fire", "Prismatic Refraction preserves underlying Primer aura");
  assert.equal(h.projectiles.filter((p) => p.homing).length, 3, "Prismatic Refraction spawns 3 homing refraction bolts");
});

// ============================================================================
// 4. BOSS SYSTEM: ELEMENTAL WEAKNESS, PHASE 2 CLASSIC & PHASE 3 PRIMORDIAL TOTEMS
// ============================================================================
runTest("Boss System: Elemental Weakness, Phase 2 Classic & Phase 3 Primordial Totems", () => {
  const h = makeTestHarness("prism_knight");
  const warden = h.spawner.enemies.find((e) => e.defId === "boss_xing_warden");
  const eraser = h.spawner.enemies.find((e) => e.defId === "boss_the_eraser");
  assert.ok(warden, "Meadow Boss Xing Warden must spawn in open world");
  assert.ok(eraser, "World Boss The Eraser must spawn in open world");
  assert.equal(ENEMIES["boss_xing_warden"].elementWeakness, "quake", "Xing Warden has Quake weakness");
  assert.equal(ENEMIES["boss_blight_root"].elementWeakness, "fire", "Blight Root has Fire weakness");
  assert.equal(ENEMIES["boss_gilded_null"].elementWeakness, "void", "Gilded Null has Void weakness");
  assert.equal(ENEMIES["boss_the_eraser"].elementWeakness, "chroma", "The Eraser has Chroma weakness");

  // Break Xing Warden's Bleach Shield -> Stun + Vulnerability
  h.combat.damageEnemy(h.ctx, warden, 180, true, "ground-slam", "quake", 1, 0, 2.5);
  assert.equal(warden.bleachShield, 0, "Elemental weakness heavy hit shatters Xing Warden's Bleach Shield");
  assert.ok(warden.stunTime >= 2.0 && warden.vulnTime >= 4.0, "Guard Break stuns Boss and opens Vulnerable window");

  // Test The Eraser Phase 2 Classic Totems (fire, ice, nature, volt)
  eraser.state = "aggro";
  h.player.x = eraser.x + 40;
  h.player.y = eraser.y;
  eraser.hp = Math.floor(eraser.maxHp * 0.62);
  h.combat.update(h.ctx, 0.016);

  assert.equal(eraser.phase, 2, "The Eraser transitions to Phase 2 at <= 65% HP");
  assert.equal(h.spawner.arenaTotems.length, 4, "Phase 2 spawns 4 Classic Chroma Totems");
  assert.deepEqual(
    h.spawner.arenaTotems.map((t) => t.element),
    ["fire", "ice", "nature", "volt"],
    "Phase 2 Totems use the 4 Classic Elements"
  );

  // Player strikes 2 Totems -> shatters Eraser's shield & grants Totem Elemental Surge!
  const t0 = h.spawner.arenaTotems[0];
  const t1 = h.spawner.arenaTotems[1];
  h.player.x = t0.x - 10;
  h.player.y = t0.y;
  h.player.aimAngle = 0;
  h.player.atkCd = 0;
  h.combat.performPrimaryAttack(h.ctx);
  assert.equal(t0.lit, true, "Striking first Arena Totem lights it");

  h.player.x = t1.x - 10;
  h.player.y = t1.y;
  h.player.atkCd = 0;
  h.combat.performPrimaryAttack(h.ctx);

  assert.equal(eraser.bleachShield, 0, "Lighting 2 Totems shatters The Eraser's Void Shield");
  assert.ok(eraser.stunTime >= 4.5, "The Eraser collapses for >= 4.5s");
  assert.ok(h.player.totemSurgeElement !== null && h.player.totemSurgeTimer >= 5.5, "Player gains Totem Elemental Surge");

  // Phase 3 transition at <= 30% HP -> Primordial Totems (void, chroma, wind, quake) + Super Convergence!
  eraser.stunTime = 0;
  eraser.hp = Math.floor(eraser.maxHp * 0.28);
  h.combat.update(h.ctx, 0.016);
  assert.equal(eraser.phase, 3, "The Eraser transitions to Phase 3 at <= 30% HP");
  assert.deepEqual(
    h.spawner.arenaTotems.map((t) => t.element),
    ["void", "chroma", "wind", "quake"],
    "Phase 3 Totems use the 4 Primordial Expanded Elements"
  );

  const hpBeforeSuper = eraser.hp;
  const p3Totems = h.spawner.arenaTotems.slice(0, 2);
  h.combat.lightArenaTotemByIndex(h.ctx, 0, "fire");
  assert.equal(p3Totems[0].lit, false, "Phase 3 rejects an unrelated element");
  h.combat.lightArenaTotemByIndex(h.ctx, 0, p3Totems[0].element);
  h.combat.lightArenaTotemByIndex(h.ctx, 1, p3Totems[1].element);
  assert.equal(h.spawner.arenaTotems.length, 0, "Lighting 2 Primordial Totems completes Super Convergence");
  assert.ok(eraser.hp <= hpBeforeSuper - Math.round(eraser.maxHp * 0.11), "Super Convergence deals 12% Max HP True Damage");
  assert.ok(eraser.stunTime >= 5.0, "Super Convergence stuns The Eraser for 5.2s");
  assert.ok(h.hazards.some((hz) => hz.kind === "chroma_bloom"), "Super Convergence creates Chroma Bloom sanctuary");
});

// ============================================================================
// 5. ITEMS, 8-PIGMENT +5 INFUSION, 4 NEW ARCHETYPES & PRISM FORGE (+0->+10)
// ============================================================================
runTest("Items, 8-Pigment +5 Infusions, 4 New 9-Element Archetypes & Prism Forge (+0->+10)", () => {
  const h = makeTestHarness("bit_rogue");
  const forge = new ForgeSystem();

  h.inv.gold = 999999;
  h.inv.addItem("mat_warden_crest", 10);
  h.inv.addItem("mat_crystal_heart", 10);
  h.inv.addItem("mat_amber_fang", 10);
  h.inv.addItem("mat_origin_star", 5);
  h.inv.addItem("mat_iron_ore", 400);
  h.inv.addItem("mat_quartz_shard", 400);
  h.inv.addItem("mat_amber_gem", 400);
  h.inv.addItem("mat_void_prism", 400);
  h.inv.addItem("mat_glitch_core", 400);
  h.inv.addItem("mat_prism_shard", 400);
  for (const el of INFUSABLE_ELEMENTS) {
    h.inv.addItem(ELEMENT_DISPLAY[el].pigmentId, 5);
  }

  for (const recId of [
    "rec_warden_cleaver",
    "rec_amulet_wind",
    "rec_grimoire_arcane",
    "rec_disc_spectrum",
    "rec_charm_undying",
    "rec_wind_feather",
    "rec_quake_maul",
    "rec_void_scythe",
    "rec_chroma_heart",
  ]) {
    assert.ok(FORGE_RECIPES.some((r) => r.id === recId), `Recipe ${recId} exists`);
    const res = forge.craftRecipe(recId, h.inv);
    assert.equal(res.succeeded, true, `Crafting ${recId} succeeds`);
  }

  const rngForge = new ForgeSystem();
  const rngInv = new InventorySystem();
  rngInv.gold = 150;
  const commonGear = Object.values(ITEMS).find(
    (def) =>
      def.category === "equipment" &&
      def.rarity === "common" &&
      !def.dropOnly &&
      !def.isHidden &&
      !def.seasonalBannerId
  );
  assert.ok(commonGear, "Random forge has eligible common equipment to sacrifice");
  rngInv.addItem(commonGear.id, 3);
  const sacrifices = rngInv.bag.map((item) => item.uid);
  const forgeInfo = rngForge.getRandomForgeInfo(sacrifices, rngInv);
  assert.equal(forgeInfo.canForge, true, "Three eligible items and gold unlock random forging");
  assert.deepEqual(
    forgeInfo.odds.map((entry) => entry.rarity),
    ["uncommon", "rare", "epic", "legendary"],
    "Sacrificing common equipment guarantees at least uncommon rarity"
  );
  assert.equal(forgeInfo.odds.reduce((sum, entry) => sum + entry.chance, 0), 100, "Displayed forge odds sum to 100%");
  const originalRandom = Math.random;
  let rngResult: ReturnType<ForgeSystem["forgeRandomEquipment"]>;
  try {
    Math.random = () => 0;
    rngResult = rngForge.forgeRandomEquipment(sacrifices, rngInv, "prism_knight");
  } finally {
    Math.random = originalRandom;
  }
  assert.equal(rngResult.succeeded, true);
  assert.equal(ITEMS[rngResult.item!.defId].rarity, "uncommon", "RNG reward follows the displayed lowest rarity roll");
  assert.equal(rngInv.bag.length, 1, "Forge consumes exactly the three selected equipment and adds one reward");
  assert.equal(rngInv.gold, 0, "Forge charges its exact 150G cost");
  assert.ok(!ITEMS[rngResult.item!.defId].dropOnly && !ITEMS[rngResult.item!.defId].isHidden);

  // Verify Wind Feather & Chroma Heart passives wire cleanly
  const feather = h.inv.bag.find((b) => b.defId === "acc_wind_feather")!;
  assert.equal(h.inv.equipFromBag(feather.uid, h.player.classId).ok, true);
  recalculatePlayerStats(h.player, h.inv, false);
  assert.equal(h.player.hasWindDancer, true, "Wind Feather enables hasWindDancer");

  // Equip Arcane Grimoire -> verify Orbiting Grimoire passive auto-fires!
  const grim = h.inv.bag.find((b) => b.defId === "acc_grimoire_arcane")!;
  assert.equal(h.inv.equipFromBag(grim.uid, h.player.classId).ok, true);
  recalculatePlayerStats(h.player, h.inv, false);
  assert.equal(h.player.hasOrbitGrimoire, true, "Arcane Grimoire enables hasOrbitGrimoire");

  h.spawner.enemies.length = 0;
  spawnDummyEnemy(h.spawner, h.player.x + 50, h.player.y);
  h.projectiles.length = 0;
  h.player.grimoireTimer = 0.01;
  h.combat.update(h.ctx, 0.05);
  assert.ok(h.projectiles.length >= 1, "Orbiting Grimoire auto-fires elemental star bolt at nearby enemy");

  // Undying Totem Charm auto-revive on lethal hit!
  assert.ok(h.inv.countItem("charm_undying") >= 1);
  h.player.x = 50 * TILE_SIZE + 8;
  h.player.y = 50 * TILE_SIZE + 8;
  h.player.invuln = 0;
  h.player.perfectDashWindow = 0;
  h.combat.damagePlayer(h.ctx, 9999, h.player.x + 5, h.player.y);
  assert.equal(h.getDefeatedCount(), 0, "Undying Charm prevents death");
  assert.ok(h.player.hp >= Math.floor(h.player.maxHp * 0.38), "Undying Charm heals 40% maxHp");
  assert.equal(h.inv.countItem("charm_undying"), 0, "Undying Charm is consumed upon saving player");

  // Prism Forge +0 -> +10 Safe Pity + test ALL 8 Pigment Infusions at +5!
  const wpn = h.inv.equipment.weapon!;
  let attempts = 0;
  while (wpn.enhanceLevel < 10 && attempts < 60) {
    const prevLv = wpn.enhanceLevel;
    const prevPity = wpn.pityBonus ?? 0;
    const r = forge.enhanceItem(wpn.uid, h.inv, h.quests, true);
    assert.equal(r.ok, true);
    assert.ok(wpn.enhanceLevel >= prevLv, "Enhancement NEVER downgrades or breaks equipment");
    if (!r.succeeded) {
      assert.ok((wpn.pityBonus ?? 0) > prevPity, "Failed enhance strictly increases Pity bonus");
    } else {
      assert.equal(wpn.pityBonus ?? 0, 0, "Successful enhance resets Pity bonus");
    }
    if (wpn.enhanceLevel === 5 && !wpn.infusedElement) {
      for (const el of INFUSABLE_ELEMENTS) {
        const inf = forge.infuseElement(wpn.uid, el, h.inv, h.quests);
        assert.equal(inf.succeeded, true, `+5 weapon accepts ${el} pigment infusion`);
        assert.equal(wpn.infusedElement, el);
      }
    }
    attempts++;
  }
  assert.equal(wpn.enhanceLevel, 10, `Weapon reaches +10 safely with Pity protection (took ${attempts} rolls)`);

  const st10 = getItemEffectiveStats(wpn);
  const st0 = getItemEffectiveStats(createItemInstance(wpn.defId, 1, 0));
  assert.ok(st10.atk > st0.atk + 20, "+10 weapon gains massive ATK");
  assert.ok(st10.poiseBreakPct >= st0.poiseBreakPct + 45, "+10 weapon with Quake infusion gains +45% Poise Break");
  assert.ok(st10.staminaCostPct <= -15, "+7 weapon milestone reduces Charge Stamina cost by 15%");
  assert.ok(st10.elementBonus >= 18, "+5 infusion & +10 awakening grant +18% Element Bonus");
});

// ============================================================================
// 6. 4-CLASS KITS, BEGINNER TUTORIAL STEPS & SAVEDATAV2 PERSISTENCE
// ============================================================================
runTest("4-Class Kits, Beginner Tutorial Handbook & SaveDataV2 Persistence", () => {
  assert.equal(BEGINNER_PRACTICE_STEPS.length, 6, "Guided Beginner Tutorial must define 6 structured steps");
  for (const el of ALL_ELEMENTS) {
    assert.ok(ELEMENT_META[el].role.length > 5 && ELEMENT_META[el].mechanic.length > 10);
  }

  for (const c of CLASSES) {
    const h = makeTestHarness(c.id);
    h.spawner.enemies.length = 0;
    spawnDummyEnemy(h.spawner, h.player.x + 36, h.player.y);

    // [E] Skill execution & Quick-Charge link
    h.player.skillCd = 0;
    h.player.quickChargeTimer = 0;
    h.combat.performSkillE(h.ctx);
    assert.ok(h.player.skillCd > 0, `${c.id} [E] enters skill cooldown`);
    assert.ok(h.player.quickChargeTimer > 1.0, `${c.id} [E] links into Quick-Charge window`);

    // [Q] Ultimate execution & local Chroma Restoration burst
    h.player.overdrive = 100;
    h.player.bleachDebuffTime = 3.0;
    h.combat.performUltimateQ(h.ctx);
    assert.equal(h.player.overdrive, 0, `${c.id} [Q] consumes 100 Overdrive`);
    assert.equal(h.player.bleachDebuffTime, 0, `${c.id} [Q] cleanses Bleach debuff`);
  }

  const h = makeTestHarness("prism_knight");
  assert.equal(ITEMS["pot_coating"]?.consumableKind, "chroma_coating");
  assert.ok(h.inv.countItem("pot_coating") >= 1, "Starter kit includes Dầu Quang Phổ");

  h.inv.equipment.weapon!.enhanceLevel = 6;
  h.inv.equipment.weapon!.pityBonus = 40;
  h.inv.equipment.weapon!.infusedElement = "void";

  const saveSys = new SaveSystem();
  const scopedSave = new SaveSystem();
  const scopedFixture = {
    version: 3,
    classId: "prism_knight",
    player: { name: "Alpha" },
  } as SaveDataV2;
  const migratedSave = migrateV2toV3({ ...scopedFixture, version: 2 });
  assert.equal(migratedSave?.version, 3, "Legacy SaveDataV2 migrates to SaveDataV3");
  assert.equal(migratedSave?.mapId, "town", "Legacy SaveDataV2 migration explicitly targets Town");
  assert.equal(migratedSave?.player.x, WAYPOINTS[0].tx * TILE_SIZE + 8, "Legacy characters migrate to the Town spawn");
  assert.equal(migratedSave?.player.y, WAYPOINTS[0].ty * TILE_SIZE + 8, "Legacy characters migrate to the Town spawn");
  assert.equal(migratedSave?.player.respawnWaypointId, "wp_town", "Legacy characters respawn in Town after migration");
  assert.equal(migrateV2toV3(scopedFixture), null, "Current SaveDataV3 is not migrated twice");
  assert.equal(
    sanitizeSaveData({ ...scopedFixture, mapId: "not_a_map" })?.mapId,
    "town",
    "Unknown persisted map IDs are sanitized to Town"
  );
  assert.equal(
    sanitizeSaveData({ ...scopedFixture, player: { x: 100 * TILE_SIZE, y: 100 * TILE_SIZE } })?.mapId,
    "ruins",
    "Existing version 3 saves without mapId infer their region from saved coordinates"
  );
  assert.deepEqual(
    sanitizeSaveData({ ...scopedFixture, openedChests: ["legacy_chest"] })?.openedChestsByMap,
    {},
    "Legacy chest progress remains available through the top-level save field"
  );
  scopedSave.setAccountScope("Alpha");
  assert.equal(scopedSave.save(scopedFixture), true);
  assert.ok(localStorage.getItem("pixtel_save_alpha"), "Account save uses its normalized dedicated key");
  scopedSave.saveHiddenUnlocks(["alpha-lore"]);
  scopedSave.setAccountScope("Beta");
  assert.equal(scopedSave.load(), null, "Another account cannot see the previous account's save");
  assert.deepEqual(scopedSave.loadHiddenUnlocks(), [], "Hidden unlocks are isolated with account saves");
  scopedSave.setAccountScope("alpha");
  assert.equal(scopedSave.load()?.player.name, "Alpha", "Account save namespace is case-insensitive");
  scopedSave.setAccountScope(null);

  const guestSave = new SaveSystem();
  guestSave.clear();
  const localStoreBeforeGuest = localStorage.getItem("pixtel_openworld_save_v3");
  assert.equal(guestSave.save(scopedFixture), true, "Guest progress can be stored temporarily");
  assert.equal(
    localStorage.getItem("pixtel_openworld_save_v3"),
    localStoreBeforeGuest,
    "Guest progress never reads or writes the legacy permanent save key"
  );
  assert.ok(sessionMemStore.has("pixtel_guest_save_v1"), "Guest save is stored in session-only storage");
  assert.equal(new SaveSystem().load()?.player.name, "Alpha", "Guest save is available to another object in this session");
  assert.equal(guestSave.isGuestMode, true, "Unauthenticated save scope is explicitly guest mode");

  const badSave = {
    ...scopedFixture,
    player: { ...scopedFixture.player, level: 999_999, gold: -100, hp: Number.NaN },
    equipment: { weapon: { uid: "bad", defId: "not-an-item", qty: 99_999, enhanceLevel: 900 } },
    bag: [{ uid: "valid", defId: "pot_hp", qty: 99_999, enhanceLevel: 7 }],
    unlockedWaypoints: ["wp_town", "../../pixtel_openworld_save_v3"],
  };
  assert.equal(guestSave.save(badSave as SaveDataV2), true, "Malformed but repairable save is sanitized before storage");
  const sanitized = guestSave.load()!;
  assert.equal(sanitized.player.level, 100, "Sanitizer clamps player level");
  assert.equal(sanitized.player.gold, 0, "Sanitizer clamps negative currency");
  assert.equal(sanitized.player.hp, 100, "Sanitizer safely replaces invalid HP");
  assert.equal(sanitized.equipment.weapon, undefined, "Sanitizer drops equipment with an unknown item definition");
  assert.equal(sanitized.bag[0].qty, 9999, "Sanitizer bounds item stack quantity");
  assert.deepEqual(sanitized.unlockedWaypoints, ["wp_town"], "Sanitizer rejects malformed unlock identifiers");

  const savedOk = saveSys.save({
    version: 2,
    savedAt: Date.now(),
    classId: h.player.classId,
    player: {
      x: h.player.x,
      y: h.player.y,
      level: h.player.level,
      xp: h.player.xp,
      xpNext: h.player.xpNext,
      gold: h.inv.gold,
      hp: h.player.hp,
      overdrive: h.player.overdrive,
      respawnWaypointId: h.player.respawnWaypointId,
    },
    equipment: h.inv.equipment,
    bag: h.inv.bag,
    unlockedWaypoints: ["wp_town", "wp_meadow_n"],
    openedChests: ["chest_meadow_1"],
    discoveredLore: ["lore_town_origin", "lore_meadow_warden"],
    tutorialCompleted: true,
    quests: h.quests.exportState(),
    stats: { kills: 12, mined: 5, chestsOpened: 1, bossesDefeated: 1, reactionsTriggered: 13 },
  });
  assert.equal(savedOk, true);
  assert.equal(saveSys.hasSave(), true);

  const loaded = saveSys.load()!;
  assert.deepEqual(loaded.discoveredLore, ["lore_town_origin", "lore_meadow_warden"]);
  assert.equal(loaded.tutorialCompleted, true);
  assert.equal(loaded.stats.reactionsTriggered, 13);
  assert.equal(loaded.equipment.weapon?.infusedElement, "void");
  assert.equal(loaded.equipment.weapon?.pityBonus, 40);
});

// ============================================================================
// 7. HARDCORE RPG PROGRESSION: BARE-HANDS, CLASS LOCKS, MATRIX FORGE & SEALS
// ============================================================================
runTest("Hardcore RPG: Bare-Handed Start, Skill Gating, Class Locks, Matrix Forge, Stats & Boss Seals", () => {
  // 1. Signature starter weapon auto-equipped + starter potions verification
  const rawInv = new InventorySystem();
  rawInv.resetStarterKit("prism_knight");
  assert.equal(rawInv.gold, 30, "Starter gold starts tight at 30G");
  assert.equal(rawInv.equipment.weapon?.defId, STARTER_WEAPON_BY_CLASS.prism_knight, "Class starts with signature starter weapon equipped");
  assert.equal(rawInv.countItem("pot_hp_small"), 3, "Starter bag includes 3 HP potions");
  assert.equal(rawInv.countItem("pot_stamina_minor"), 2, "Starter bag includes 2 Haste potions");

  // 2. Unarmed punch fallback + [E]/[Q] gating when weapon is explicitly unequipped
  const bare = makeTestHarness("prism_knight");
  bare.inv.resetStarterKit();
  delete bare.inv.equipment.weapon;
  recalculatePlayerStats(bare.player, bare.inv, false);
  bare.spawner.enemies.length = 0;
  const slime = spawnDummyEnemy(bare.spawner, bare.player.x + 20, bare.player.y, "null_slime");
  const slimeStartHp = slime.hp;
  bare.player.atkCd = 0;
  bare.combat.performPrimaryAttack(bare.ctx);
  assert.ok(slime.hp < slimeStartHp, "Bare-handed punch deals melee damage when unarmed");

  bare.player.skillCd = 0;
  bare.combat.performSkillE(bare.ctx);
  assert.equal(bare.player.skillCd, 0, "[E] Weapon Skill stays locked while no weapon is equipped");

  bare.player.overdrive = 100;
  bare.combat.performUltimateQ(bare.ctx);
  assert.equal(bare.player.overdrive, 0, "[Q] Fixed Class Signature Skill unleashes at 100% Overdrive without needing an accessory");

  // 3. Strict Class Equipment Locks (zero universal weapons!) & Safe Class Switch + Combat Bypass Prevention
  for (const itemDef of Object.values(ITEMS)) {
    if (itemDef.category === "equipment" && itemDef.slot === "weapon") {
      assert.ok(
        itemDef.requiredClass && itemDef.requiredClass !== "all",
        `Weapon ${itemDef.id} must be locked to a specific Class (found ${itemDef.requiredClass})`
      );
    }
  }
  const swordIds = [
    "wpn_starter",
    "wpn_meadow_edge",
    "wpn_quartz_reaver",
    "wpn_amber_fury",
    "wpn_chroma_sovereign",
    "hid_craft_prism_blade",
    "hid_boss_eraser_edge",
  ] as const;
  for (const swordId of swordIds) {
    assert.equal(canClassEquip(ITEMS[swordId], "chroma_mage"), false, `Mage cannot equip sword ${swordId}`);
    const mageInv = new InventorySystem();
    mageInv.resetStarterKit("chroma_mage");
    mageInv.addItem(swordId, 1, 5);
    const swordUid = mageInv.bag.find((b) => b.defId === swordId)!.uid;
    assert.equal(mageInv.equipFromBag(swordUid, "chroma_mage").ok, false, `equipFromBag rejects ${swordId} for Mage`);
    const best = mageInv.equipBestForClass("chroma_mage");
    assert.equal(best.equipped.some((e) => e.slot === "weapon"), false, `equipBestForClass skips sword ${swordId} for Mage`);
  }

  // Defense-in-depth: even if legacy save stuffed a sword into Mage's weapon slot, combat & skills refuse to fire with it
  {
    const legacyMage = makeTestHarness("chroma_mage");
    legacyMage.inv.equipment.weapon = createItemInstance("wpn_chroma_sovereign", 1, 5);
    assert.equal(legacyMage.inv.hasValidEquippedWeapon("chroma_mage"), false, "Sword is invalid weapon for Mage");
    legacyMage.player.skillCd = 0;
    legacyMage.combat.performSkillE(legacyMage.ctx);
    assert.equal(legacyMage.player.skillCd, 0, "Mage cannot cast [E] skill while holding Knight sword");
    legacyMage.player.atkCd = 0;
    legacyMage.combat.performPrimaryAttack(legacyMage.ctx);
    assert.equal(legacyMage.player.attackAnimKind, "punch_1", "Mage falls back to bare-handed punch instead of casting with sword");
    const migrated = legacyMage.inv.unequipIncompatibleForClass("chroma_mage");
    assert.equal(migrated.length, 1, "unequipIncompatibleForClass safely moves off-class sword to bag");
    assert.equal(legacyMage.inv.equipment.weapon, undefined);
  }

  bare.inv.addItem("wpn_apprentice_staff", 1);
  const staffUid = bare.inv.bag.find((b) => b.defId === "wpn_apprentice_staff")!.uid;
  assert.equal(bare.inv.equipFromBag(staffUid, "prism_knight").ok, false, "Knight cannot equip Mage staff");
  assert.equal(bare.inv.equipFromBag(staffUid, "chroma_mage").ok, true, "Mage equips Mage staff cleanly");
  const removedOnSwitch = bare.inv.unequipIncompatibleForClass("bit_rogue");
  assert.equal(removedOnSwitch.length, 1, "Switching to Rogue unequips incompatible Mage staff safely");
  assert.equal(bare.inv.equipment.weapon, undefined);

  // 4. Class-matched quest rewards & class-biased drops
  const qs = new QuestSystem();
  qs.reset();
  assert.equal(qs.acceptQuest("q_intro_slime"), true);
  qs.recordEvent("kill_enemy", "null_slime", 5);
  const rogueTurnIn = qs.turnInQuest("q_intro_slime", "bit_rogue");
  assert.ok(rogueTurnIn && rogueTurnIn.items.some((it) => it.defId === "wpn_rust_daggers"), "Intro quest awards class-matched starter weapon");
  const dropped = pickRandomEquipByRarity("rare", "chroma_mage");
  assert.ok(ITEMS[dropped]?.category === "equipment", "Random equip drop resolves valid equipment definition");

  // 5. Stat Point Allocation math
  recalculatePlayerStats(bare.player, bare.inv, false);
  const baseAtk = bare.player.atk;
  const baseMaxHp = bare.player.maxHp;
  const baseDef = bare.player.def;
  const baseSpd = bare.player.spd;
  const baseCrit = bare.player.crit;
  bare.player.allocatedStats = { str: 2, vit: 1, agi: 2, crt: 1 };
  recalculatePlayerStats(bare.player, bare.inv, false);
  assert.equal(bare.player.atk, baseAtk + 6, "2 STR grants +6 ATK");
  assert.equal(bare.player.maxHp, baseMaxHp + 18, "1 VIT grants +18 MaxHP");
  assert.equal(bare.player.def, baseDef + 1, "1 VIT grants +1 DEF");
  assert.equal(bare.player.spd, baseSpd + 5, "2 AGI grants +5 SPD");
  assert.ok(Math.abs(bare.player.crit - (baseCrit + 1.5)) < 0.01, "1 CRT grants +1.5% CRIT");

  // 6. Matrix Forge +1 Bonus Substat Awakening
  const forge = new ForgeSystem();
  bare.inv.gold = 99999;
  bare.inv.addItem("mat_iron_ore", 50);
  bare.inv.addItem("mat_glitch_core", 50);
  bare.inv.addItem("mat_prism_shard", 50);
  const fRes = forge.enhanceItem(staffUid, bare.inv, bare.quests, false);
  assert.equal(fRes.ok && fRes.succeeded, true, "First +0 -> +1 enhance succeeds");
  assert.ok(fRes.rolledBonusText && fRes.item?.bonusStats, "Enhance +1 awakens random Matrix bonusStats");
  const stBonus = getItemEffectiveStats(fRes.item!);
  const stPlain = getItemEffectiveStats(createItemInstance("wpn_apprentice_staff", 1, 1));
  const anyHigher =
    stBonus.atk > stPlain.atk ||
    stBonus.def > stPlain.def ||
    stBonus.maxHp > stPlain.maxHp ||
    stBonus.spd > stPlain.spd ||
    stBonus.crit > stPlain.crit;
  assert.equal(anyHigher, true, "Awakened bonusStats adds directly into getItemEffectiveStats");

  // 7. Level-Gap Toughness Scaling & 4-Boss Territory Lock-In
  const eqH = makeTestHarness("prism_knight");
  const lowH = makeTestHarness("prism_knight");
  lowH.player.level = 1;
  eqH.player.level = 12;
  lowH.player.atk = 60;
  eqH.player.atk = 60;
  const hiMobA = spawnDummyEnemy(lowH.spawner, lowH.player.x + 20, lowH.player.y, "boss_xing_warden");
  const hiMobB = spawnDummyEnemy(eqH.spawner, eqH.player.x + 20, eqH.player.y, "boss_xing_warden");
  const lowBefore = hiMobA.hp;
  const eqBefore = hiMobB.hp;
  lowH.combat.damageEnemy(lowH.ctx, hiMobA, 60, false, "hit-white");
  eqH.combat.damageEnemy(eqH.ctx, hiMobB, 60, false, "hit-white");
  assert.ok(lowBefore - hiMobA.hp < eqBefore - hiMobB.hp, "Level-gap toughness reduces damage dealt by under-leveled heroes");

  assert.equal(Object.keys(BOSS_ARENAS).length, 8, "All 4 legacy + 4 expansion bosses define enclosed arena coordinates");
  for (const legacyBossId of ["boss_xing_warden", "boss_blight_root", "boss_gilded_null", "boss_the_eraser"]) {
    assert.ok(BOSS_ARENAS[legacyBossId], `Legacy boss arena ${legacyBossId} stays intact`);
  }
  for (const expBossId of ["boss_beach_warden", "boss_marsh_blight", "boss_volcano_null", "boss_ice_cave_null"]) {
    assert.ok(BOSS_ARENAS[expBossId], `Expansion boss arena ${expBossId} is registered`);
  }
  const warden = lowH.spawner.enemies.find((e) => e.defId === "boss_xing_warden")!;
  lowH.combat.damageEnemy(lowH.ctx, warden, 50, false, "hit-white");
  assert.equal(lowH.getBossLock()?.bossDefId, "boss_xing_warden", "First hit on Boss triggers arena territory seal");
  assert.ok(warden.hp < warden.maxHp);
  lowH.spawner.resetBossOnPlayerDeath(warden.uid);
  assert.equal(warden.hp, warden.maxHp, "Boss resets to full HP when challenger falls inside arena");
});

// ============================================================================
// 8. PIXELFX HERO MODELS, EQUIP BEST, SELECTIVE QUICK SELL, 25 QUESTS & BALANCE
// ============================================================================
runTest("Pixelfx Hero Models, Equip Best, Selective Quick Sell, 25 Main+Side Quests & Rebalanced Combat", () => {
  assert.equal(
    resolveHeroGearShape("helmet", ITEMS.hlm_quartz_visor.visualStyle?.shape),
    "visor",
    "Helmet silhouette follows its visual shape"
  );
  assert.equal(
    resolveHeroGearShape("armor", ITEMS.arm_amber_aegis.visualStyle?.shape),
    "aegis",
    "Armor silhouette follows its visual shape"
  );
  assert.equal(
    resolveHeroGearShape("accessory", ITEMS.acc_wind_feather.visualStyle?.shape),
    "ring_orb",
    "Accessory renderer receives its visual shape"
  );
  assert.equal(resolveHeroGearShape("helmet", "aegis"), undefined, "Unrelated gear shapes do not leak across slots");

  // 1. All 4 pixelfx 3D-rigged class models render crisp non-empty silhouettes & gear diffs
  for (const c of CLASSES) {
    const compiled = getPixelfxHeroCompiled(c.id, 0);
    let maskPixels = 0;
    for (let i = 0; i < compiled.actor.mask.data.length; i++) {
      if (compiled.actor.mask.data[i]) maskPixels++;
    }
    assert.ok(maskPixels > 40, `${c.id} pixelfx hero model has non-empty 3D silhouette (${maskPixels}px)`);

    const bareBaked = getOrBakePixelfxHero(c.id, {}, "idle", 0, 1, "right", 1.0);
    const gearBaked = getOrBakePixelfxHero(c.id, getClassShowcaseEquipment(c.id), "idle", 0, 1, "right", 1.0);
    let diffCount = 0;
    for (let i = 0; i < bareBaked.actor.pixels.length; i++) {
      if (bareBaked.actor.pixels[i] !== gearBaked.actor.pixels[i]) diffCount++;
    }
    assert.ok(diffCount > 25, `${c.id} equipped loadout visibly transforms pixelfx model (${diffCount}px changed)`);
  }

  // 2. Equip Best selects highest-scoring compatible gear across 5 slots and skips off-class items
  const inv = new InventorySystem();
  inv.resetStarterKit();
  inv.addItem("wpn_apprentice_staff", 1, 8); // strong +8 but Mage-only!
  inv.addItem("wpn_starter", 1, 0);
  inv.addItem("wpn_prism_halberd", 1, 2); // Knight-compatible strong weapon
  inv.addItem("arm_amber_aegis", 1, 0);
  inv.addItem("hlm_quartz_visor", 1, 0);
  inv.addItem("acc_wind_feather", 1, 0);
  const optBest = inv.equipBestForClass("prism_knight");
  assert.equal(optBest.equipped.length, 4, "Equip Best fills all 4 compatible slots (weapon/helmet/armor/ring)");
  assert.equal(inv.equipment.weapon?.defId, "wpn_prism_halberd", "Equip Best chooses best Knight weapon, never off-class +8 staff");
  assert.equal(inv.equipment.armor?.defId, "arm_amber_aegis");
  assert.equal(inv.equipment.accessory?.defId, "acc_wind_feather");

  // 3. Selective Quick Sell removes off-class + user-chosen items cleanly after confirmation
  inv.addItem("wpn_glitch_fangs", 1, 0); // Rogue off-class
  const spareIdx = inv.bag.filter((b) => {
    const d = ITEMS[b.defId];
    return d && d.category === "equipment" && !canClassEquip(d, "prism_knight");
  });
  assert.equal(spareIdx.length, 2, "Identifies 2 off-class equipment items in bag");
  const extraPot = inv.bag.find((b) => b.defId === "pot_hp_small")!;
  const sellUids = [...spareIdx.map((s) => s.uid), extraPot.uid];
  const expectedGold = sellUids.reduce((acc, u) => {
    const it = inv.bag.find((b) => b.uid === u)!;
    return acc + inv.getItemSellValue(it, true);
  }, 0);
  const goldBefore = inv.gold;
  const sellRes = inv.sellMultipleFromBag(sellUids);
  assert.equal(sellRes.totalGold, expectedGold, "Confirmed batch sell pays exact computed gold total");
  assert.equal(inv.gold, goldBefore + expectedGold);
  assert.equal(inv.bag.some((b) => sellUids.includes(b.uid)), false, "All confirmed items removed cleanly from bag");

  // 4. 25 Main + Chained Side + Bounty quests integrity & 4-tier class rewards
  assert.equal(QUESTS.length, 25, "QUESTS defines 10 Main + 12 Chained Side + 3 Bounties (25 total)");
  const mainCount = QUESTS.filter((q) => q.isMain).length;
  const sideCount = QUESTS.filter((q) => q.category === "side").length;
  const bountyCount = QUESTS.filter((q) => q.category === "bounty").length;
  assert.equal(mainCount, 10);
  assert.equal(sideCount, 12);
  assert.equal(bountyCount, 3);

  const qIds = new Set(QUESTS.map((q) => q.id));
  for (const q of QUESTS) {
    if (q.prereqQuestId) {
      assert.ok(qIds.has(q.prereqQuestId), `Prereq ${q.prereqQuestId} exists for ${q.id}`);
    }
    for (const ri of q.rewards.items ?? []) {
      assert.ok(ITEMS[ri.defId], `Reward item ${ri.defId} exists for ${q.id}`);
    }
  }
  for (const c of CLASSES) {
    for (const key of ["starter_weapon", "meadow_weapon", "quartz_weapon", "amber_weapon", "ruins_weapon"] as const) {
      const rw = resolveClassReward(c.id, key);
      assert.ok(ITEMS[rw] && canClassEquip(ITEMS[rw], c.id), `${c.id} reward ${key} -> ${rw} is valid & equippable`);
    }
  }

  // Walk one full 3-step NPC side chain (Kael)
  const qs = new QuestSystem();
  qs.reset();
  assert.equal(qs.getState("sq_kael_1"), "available", "Side chain step 1 unlocks immediately");
  assert.equal(qs.getState("sq_kael_2"), "locked", "Side chain step 2 starts locked behind step 1");
  qs.acceptQuest("sq_kael_1");
  qs.recordEvent("mine_resource", undefined, 2);
  const k1 = qs.turnInQuest("sq_kael_1", "prism_knight");
  assert.ok(k1 && qs.getState("sq_kael_2") === "available", "Completing step 1 unlocks Kael step 2");

  // 5. Hardcore Rebalanced Mob/Boss curve & Threat/DEF combat formulas
  assert.equal(ENEMIES["null_slime"].level, 1);
  assert.ok(ENEMIES["null_slime"].maxHp >= 70, `null_slime rebalanced tougher (HP=${ENEMIES["null_slime"].maxHp})`);
  assert.ok(
    ENEMIES["boss_the_eraser"].maxHp >= 12000 && ENEMIES["boss_xing_warden"].maxHp >= 2200,
    "Regional & World Bosses scaled for grind-to-boss progression"
  );

  const defLow = makeTestHarness("prism_knight");
  const defHi = makeTestHarness("prism_knight");
  defLow.player.x = 50 * TILE_SIZE + 8;
  defLow.player.y = 50 * TILE_SIZE + 8;
  defHi.player.x = 50 * TILE_SIZE + 8;
  defHi.player.y = 50 * TILE_SIZE + 8;
  defLow.player.def = 2;
  defHi.player.def = 55;
  defLow.player.hp = 500;
  defLow.player.maxHp = 500;
  defHi.player.hp = 500;
  defHi.player.maxHp = 500;
  defLow.combat.damagePlayer(defLow.ctx, 80, defLow.player.x + 5, defLow.player.y, false, 1);
  defHi.combat.damagePlayer(defHi.ctx, 80, defHi.player.x + 5, defHi.player.y, false, 1);
  assert.ok(500 - defHi.player.hp < 500 - defLow.player.hp, "Smooth asymptotic DEF mitigates incoming damage");

  const lowLv = makeTestHarness("prism_knight");
  lowLv.player.x = 50 * TILE_SIZE + 8;
  lowLv.player.y = 50 * TILE_SIZE + 8;
  lowLv.player.level = 1;
  lowLv.player.hp = 1000;
  lowLv.player.maxHp = 1000;
  lowLv.combat.damagePlayer(lowLv.ctx, 50, lowLv.player.x + 5, lowLv.player.y, false, 19);
  const dmgFromBoss = 1000 - lowLv.player.hp;
  lowLv.player.hp = 1000;
  lowLv.player.invuln = 0;
  lowLv.combat.damagePlayer(lowLv.ctx, 50, lowLv.player.x + 5, lowLv.player.y, false, 1);
  const dmgFromEqual = 1000 - lowLv.player.hp;
  assert.ok(dmgFromBoss > dmgFromEqual, `Under-leveled hero takes extra threat damage vs Lv.19 boss (${dmgFromBoss} > ${dmgFromEqual})`);
});

// ============================================================================
// 9. ATTACK ANIMATION & PIXELFX VFX SYNCHRONIZATION
// ============================================================================
runTest("Attack Animation & Pixelfx VFX Synchronization Across All Classes & Modes", () => {
  // 1. Bare-handed combo N1/N2/N3 + Charged Uppercut assign exact attack kinds & weapon-height VFX
  const bare = makeTestHarness("prism_knight");
  const bareRec = { live: [] as MockVfxCall[], pooled: [] as MockVfxCall[] };
  bare.ctx.vfx = createMockVfx(bareRec);
  delete bare.inv.equipment.weapon;
  recalculatePlayerStats(bare.player, bare.inv, true);

  bare.player.aimAngle = 0;
  bare.combat.performPrimaryAttack(bare.ctx);
  assert.equal(bare.player.attackAnimKind, "punch_1");
  assert.ok(bare.player.attackAnimDuration >= 0.2);

  bare.player.atkCd = 0;
  bare.combat.performPrimaryAttack(bare.ctx);
  assert.equal(bare.player.attackAnimKind, "punch_2");

  bare.player.atkCd = 0;
  bare.combat.performPrimaryAttack(bare.ctx);
  assert.equal(bare.player.attackAnimKind, "punch_3");

  bare.combat.performChargedAttack(bare.ctx, true);
  assert.equal(bare.player.attackAnimKind, "uppercut");
  assert.equal(bareRec.pooled.length, 4, "Bare-handed punches emit muzzle sparks at fist height");

  // 2. Equipped 5 Classes: N1/N2/N3, Charged, [E], [Q], plus left-facing melee VFX orientation
  const expectedN: Record<ClassId, string[]> = {
    prism_knight: ["slash_1", "slash_2", "cleave"],
    chroma_mage: ["cast_1", "cast_2", "cast_3"],
    bit_rogue: ["flurry_1", "flurry_2", "spin"],
    pixel_tinker: ["shoot", "shoot", "shoot_heavy"],
    chroma_ranger: ["bow_quick_shot", "bow_quick_shot", "bow_quick_shot"],
  };
  const expectedCharge: Record<ClassId, string> = {
    prism_knight: "overhead_slam",
    chroma_mage: "cast_heavy",
    bit_rogue: "spin",
    pixel_tinker: "beam",
    chroma_ranger: "bow_long_pierce",
  };

  for (const cls of CLASSES) {
    const h = makeTestHarness(cls.id);
    const rec = { live: [] as MockVfxCall[], pooled: [] as MockVfxCall[] };
    h.ctx.vfx = createMockVfx(rec);
    h.player.aimAngle = Math.PI; // Aim directly LEFT!

    for (let s = 0; s < 3; s++) {
      h.player.atkCd = 0;
      h.combat.performPrimaryAttack(h.ctx);
      assert.equal(h.player.attackAnimKind, expectedN[cls.id][s], `${cls.id} N${s + 1} sets synchronized attack kind`);
      assert.ok(h.player.attackAnimDuration >= 0.2 && h.player.attackAnimTime === h.player.attackAnimDuration);
      assert.equal(h.player.facing, -1, `${cls.id} N${s + 1} facing snaps left when aiming PI`);
    }

    // Left-facing melee slash checks (never upside-down!)
    if (cls.id === "prism_knight") {
      assert.equal(rec.live.length, 3);
      for (const call of rec.live) {
        assert.equal(call.opts.flip, true, "Left-aimed prism_knight melee VFX flips horizontally");
        assert.ok(
          Math.abs((call.opts.angle as number) ?? 0) < Math.PI / 2,
          "Left-aimed prism_knight melee VFX stays right-side-up (|angle| < PI/2)"
        );
        assert.equal(call.opts.follow, h.player, "Prism Knight melee VFX follows hero position");
      }
      assert.ok((rec.live[2].opts.startTime as number) > 0, "Heavy cleave skips pre-swing dead frames via startTime");
    }
    if (cls.id === "bit_rogue") {
      assert.equal(rec.live.length, 3);
      for (const call of rec.live) {
        assert.equal(call.opts.flip, true, "Left-aimed bit_rogue melee VFX flips horizontally");
        assert.equal(call.opts.follow, h.player, "Bit Rogue melee VFX follows hero position");
      }
      assert.equal(h.ctx.projectiles.length, 0, "bit_rogue normal attacks are pure melee and spawn 0 projectiles");
      h.player.cloneTime = 3.0;
      h.player.atkCd = 0;
      h.combat.performPrimaryAttack(h.ctx);
      assert.equal(h.ctx.projectiles.length, 0, "bit_rogue Phantom Clone normal attacks do not fire projectiles");
      h.player.cloneTime = 0;
    }

    // Diagonal up-left aiming (-3*PI/4) keeps upward local pitch for Painter (toY(1, 0) = -sin(angle) < 0 when flip=true)
    h.player.atkCd = 0;
    h.player.comboStep = 0;
    h.player.aimAngle = -Math.PI * 0.75;
    rec.live.length = 0;
    h.combat.performPrimaryAttack(h.ctx);
    if (cls.id === "prism_knight" || cls.id === "bit_rogue") {
      const angOut = (rec.live[0].opts.angle as number) ?? 0;
      assert.equal(rec.live[0].opts.flip, true);
      assert.ok(angOut > 0 && Math.abs(angOut) < Math.PI / 2, "Up-left diagonal mirrors Painter upward (-sin(angOut) < 0)");
    }

    h.ctx.projectiles.length = 0;
    h.player.stamina = 100;
    h.player.aimAngle = Math.PI;
    h.combat.performChargedAttack(h.ctx, false);
    assert.equal(h.player.attackAnimKind, expectedCharge[cls.id], `${cls.id} Charged uses synchronized pose`);
    if (cls.id === "bit_rogue") {
      assert.ok(h.ctx.projectiles.length >= 5, "bit_rogue Charged attack fires 5 shuriken fan projectiles");
      assert.ok(
        h.ctx.projectiles.every((p) => p.preset === "proj-shuriken"),
        "bit_rogue Charged fan projectiles all use proj-shuriken"
      );
    }

    h.player.skillCd = 0;
    h.combat.performSkillE(h.ctx);
    if (cls.id !== "bit_rogue") {
      assert.ok(h.player.attackAnimTime > 0, `${cls.id} [E] triggers active cast/beam pose`);
    } else {
      assert.ok(h.player.dashing > 0, "bit_rogue [E] triggers dash lunge");
    }

    h.player.overdrive = 100;
    h.combat.performUltimateQ(h.ctx);
    if (cls.id === "prism_knight") {
      assert.ok(
        h.ctx.hazards.some((hz) => hz.kind === "prism_fortress") && (h.player.fortressDefBuffTime ?? 0) > 1.0,
        "prism_knight [Q] deploys Pháo Đài Cầu Vồng sanctuary with DEF buff"
      );
    } else if (cls.id === "chroma_ranger") {
      assert.equal(h.player.attackAnimKind, "ranger_chromatic_hunt", "chroma_ranger [Q] triggers Chromatic Hunt pose");
      assert.ok((h.player.chromaticHuntTime ?? 0) > 5, "chroma_ranger [Q] activates Chromatic Hunt state");
    } else {
      assert.equal(h.player.attackAnimKind, "cast_ult", `${cls.id} [Q] triggers synchronized ultimate pose`);
    }
  }

  // 3. Multi-phase keyframes produce visibly distinct pixelfx baked skeletons across swing progress
  const eqK = getClassShowcaseEquipment("prism_knight");
  const p0 = getOrBakePixelfxHero("prism_knight", eqK, "attack", 0, 1, "right", 0.62, {
    attackKind: "cleave",
    attackProgress: 0.05,
  });
  const p1 = getOrBakePixelfxHero("prism_knight", eqK, "attack", 0, 1, "right", 0.62, {
    attackKind: "cleave",
    attackProgress: 0.45,
  });
  const p2 = getOrBakePixelfxHero("prism_knight", eqK, "attack", 0, 1, "right", 0.62, {
    attackKind: "cleave",
    attackProgress: 0.92,
  });
  let diff01 = 0;
  let diff12 = 0;
  for (let i = 0; i < p0.actor.pixels.length; i++) {
    if (p0.actor.pixels[i] !== p1.actor.pixels[i]) diff01++;
    if (p1.actor.pixels[i] !== p2.actor.pixels[i]) diff12++;
  }
  assert.ok(diff01 > 20 && diff12 > 20, `Cleave keyframes animate sharply (${diff01}px, ${diff12}px changed)`);
});

// ============================================================================
// 10. 23 REFERENCE MONSTER MODELS, 4-DIRECTION ATLAS & SYNCHRONIZED SKILL VFX
// ============================================================================
runTest("23 Reference Monster Models, 4-Direction Atlas & Synchronized Enemy Skill VFX", () => {
  const refMonsterIds = [
    "null_slime",
    "ash_hopper",
    "thorn_archer",
    "root_golem",
    "boss_xing_warden",
    "bleach_hound",
    "quartz_stalker",
    "static_imp",
    "quartz_knight",
    "boss_blight_root",
    "cinder_imp",
    "amber_beetle",
    "amber_warrior",
    "boss_gilded_null",
    "void_wraith",
    "prism_golem",
    "null_knight",
    "void_gatekeeper",
    "boss_the_eraser",
    "zephyr_moth",
    "prism_arachnid",
    "amber_crucible",
    "chrono_arbiter",
  ] as const;

  const frames = codixelEnemiesMeta.frames as Record<string, { x: number; y: number; w: number; h: number; anchorY: number }>;
  const monsters = codixelEnemiesMeta.monsters as Record<string, { w: number; h: number; floating: boolean }>;

  assert.equal(
    Object.keys(frames).length,
    370,
    "Enemy sprite atlas contains 370 HD multi-frame sprites (23x4x4 with :atk strike frames + 2 special poses)"
  );
  assert.equal(Object.keys(ENEMIES).length, 27, "All 23 base enemies/bosses + 4 distinct expansion bosses are registered");
  for (const expBossId of ["boss_beach_warden", "boss_marsh_blight", "boss_volcano_null", "boss_ice_cave_null"] as const) {
    assert.equal(ENEMIES[expBossId]?.isBoss, true, `Expansion boss ${expBossId} exists in ENEMIES`);
    assert.ok(ENEMY_DROP_TABLES[expBossId], `Expansion boss ${expBossId} exists in ENEMY_DROP_TABLES`);
  }
  for (const id of refMonsterIds) {
    assert.ok(monsters[id] && monsters[id].w >= 28 && monsters[id].h >= 26, `${id} registered in sharpened HD codixel-enemies metadata`);
    for (const dir of ["front", "right", "left", "back"] as const) {
      const f = frames[`${id}:${dir}`];
      const f1 = frames[`${id}:${dir}:1`];
      const f2 = frames[`${id}:${dir}:2`];
      const fAtk = frames[`${id}:${dir}:atk`];
      assert.ok(f && f.w > 0 && f.h > 0 && f.anchorY === f.h, `${id}:${dir} has valid grounded frame rect`);
      assert.ok(f1 && f1.w === f.w && f1.h === f.h, `${id}:${dir}:1 animation frame present`);
      assert.ok(f2 && f2.w === f.w && f2.h === f.h, `${id}:${dir}:2 animation frame present`);
      assert.ok(fAtk && fAtk.w === f.w && fAtk.h === f.h, `${id}:${dir}:atk strike animation frame present`);
    }
    assert.ok(ENEMIES[id], `${id} exists in ENEMIES`);
    assert.ok(ENEMY_DROP_TABLES[id], `${id} exists in ENEMY_DROP_TABLES`);
    assert.ok(
      WORLD_CAMPS.some((c) => c.enemies.some((en) => en.typeId === id)),
      `${id} spawns inside WORLD_CAMPS`
    );
  }
  assert.ok(frames["null_slime:slam"] && frames["ash_hopper:roll"], "Special attack pose frames (slam, roll) baked cleanly");

  // Verify 4 new bespoke pixelfx modules & color-accurate presets execute without errors
  for (const modId of ["pixtel/sonic-wave", "pixtel/leaf-storm", "pixtel/rainbow-burst", "pixtel/hex-shield"] as const) {
    const mod = PIXELFX_MODS[modId];
    assert.ok(mod, `${modId} registered in PIXELFX_MODS`);
    const ox = mod.meta.origin?.[0] ?? 0;
    const oy = mod.meta.origin?.[1] ?? 0;
    const fr = createFrame(mod.meta.size[0], mod.meta.size[1], -ox, -oy);
    const fx = createFx(mod, { x: 0, y: 0 });
    fx.update(0.22);
    fx.draw(fr);
    let nonZero = 0;
    for (let i = 0; i < fr.color.length; i++) {
      if (fr.color[i] !== 0) nonZero++;
    }
    assert.ok(nonZero > 40, `${modId} renders crisp pixels (${nonZero}px drawn)`);
  }
  for (const preset of [
    "ground-slam-nature",
    "ground-slam-fire",
    "ground-slam-void",
    "dirt-puff",
    "parry-cyan",
    "parry-poison",
    "muzzle-poison",
    "muzzle-fire",
    "muzzle-void",
    "proj-emerald",
  ] as const) {
    assert.ok(ATLAS_PRESETS[preset], `ATLAS_PRESETS[${preset}] exists`);
  }

  // Test synchronized combat skills, left-facing VFX orientation & animKinds across all 10 monsters
  const expectedSkills: Record<string, { first: string; second: string; hasLeftMeleeVfx?: boolean }> = {
    null_slime: { first: "leap_slam", second: "spit_moss" },
    ash_hopper: { first: "roll_charge", second: "shell_burst" },
    thorn_archer: { first: "thorn_shot", second: "thorn_shot" },
    root_golem: { first: "root_whip", second: "quake_slam", hasLeftMeleeVfx: true },
    bleach_hound: { first: "dive_slash", second: "sonic_wave", hasLeftMeleeVfx: true },
    quartz_stalker: { first: "claw_clamp", second: "claw_clamp", hasLeftMeleeVfx: true },
    static_imp: { first: "thin_laser", second: "refract_split" },
    quartz_knight: { first: "halberd_sweep", second: "crystal_lunge", hasLeftMeleeVfx: true },
  };

  for (const [id, spec] of Object.entries(expectedSkills)) {
    const h = makeTestHarness("prism_knight");
    const rec = { live: [] as MockVfxCall[], pooled: [] as MockVfxCall[] };
    h.ctx.vfx = createMockVfx(rec);
    const e = spawnDummyEnemy(h.spawner, h.player.x + 48, h.player.y, id); // Player is strictly LEFT of enemy!
    e.aiTimer = 0;
    h.combat.update(h.ctx, 0.016);
    assert.equal(e.facingDir, "left", `${id} locks facingDir=left when attacking player to its left`);
    assert.equal(e.animKind, spec.first, `${id} triggers first synchronized skill (${spec.first})`);
    assert.ok(e.animTime > 0.25, `${id} keeps active attack animation timer`);

    if (spec.hasLeftMeleeVfx) {
      assert.ok(rec.live.length >= 1, `${id} spawns pixelfx melee overlay on strike`);
      assert.equal(rec.live[0].opts.flip, true, `${id} left-facing melee VFX mirrors horizontally`);
      assert.ok(Math.abs((rec.live[0].opts.angle as number) ?? 0) < Math.PI / 2, `${id} melee VFX stays upright`);
      assert.equal(rec.live[0].opts.follow, e, `${id} melee VFX follows enemy`);
    }

    // Trigger second skill in cycle
    e.animTime = 0;
    e.dashTime = 0;
    e.aiTimer = 0;
    h.combat.update(h.ctx, 0.016);
    assert.equal(e.animKind, spec.second, `${id} cycles cleanly to second skill (${spec.second})`);
  }

  // Test null_slime phase-locked leap_slam landing & spit_moss projectile-synced moss_pool
  {
    const h = makeTestHarness("prism_knight");
    const rec = { live: [] as MockVfxCall[], pooled: [] as MockVfxCall[] };
    h.ctx.vfx = createMockVfx(rec);
    const slime = spawnDummyEnemy(h.spawner, h.player.x + 48, h.player.y, "null_slime");
    slime.aiTimer = 0;
    h.combat.update(h.ctx, 0.016);
    assert.equal(slime.animKind, "leap_slam");
    assert.equal(
      rec.pooled.some((c) => c.modId === "acid-splash"),
      false,
      "null_slime leap_slam does NOT trigger landing acid-splash prematurely at windup t=0"
    );
    for (let step = 0; step < 36; step++) {
      h.combat.update(h.ctx, 0.02);
    }
    assert.equal(
      rec.pooled.some((c) => c.modId === "acid-splash"),
      true,
      "null_slime leap_slam triggers landing acid-splash cleanly upon touching down"
    );

    // Next skill: spit_moss fires projectile without prematurely spawning moss_pool at player position
    rec.pooled.length = 0;
    slime.animTime = 0;
    slime.dashTime = 0;
    slime.aiTimer = 0;
    const hazardsBefore = h.ctx.hazards.length;
    h.combat.update(h.ctx, 0.016);
    assert.equal(slime.animKind, "spit_moss");
    assert.equal(h.ctx.hazards.length, hazardsBefore, "spit_moss waits until projectile lands/expires before creating moss_pool");
    assert.ok(rec.pooled.some((c) => c.modId === "muzzle-poison"), "spit_moss emits muzzle-poison effect");
    for (let step = 0; step < 50; step++) {
      h.combat.update(h.ctx, 0.02);
    }
    assert.ok(
      h.ctx.hazards.some((hz) => hz.kind === "moss_pool"),
      "spit_moss projectile spawns moss_pool on landing/expiry"
    );
  }

  // Test signature custom VFX + nature ground slam + hex-shield + parry-cyan
  {
    const h = makeTestHarness("prism_knight");
    const rec = { live: [] as MockVfxCall[], pooled: [] as MockVfxCall[] };
    h.ctx.vfx = createMockVfx(rec);
    const golem = spawnDummyEnemy(h.spawner, h.player.x + 48, h.player.y, "root_golem");
    golem.skillCycle = 1;
    golem.aiTimer = 0;
    h.combat.update(h.ctx, 0.016);
    const natureSlam = h.ctx.hazards.find((hz) => hz.kind === "boss_slam");
    assert.equal(natureSlam?.vfxPreset, "ground-slam-nature", "root_golem quake_slam uses emerald nature shockwave");

    const bat = spawnDummyEnemy(h.spawner, h.player.x + 52, h.player.y, "bleach_hound");
    bat.skillCycle = 1;
    bat.aiTimer = 0;
    h.combat.update(h.ctx, 0.016);
    assert.ok(rec.live.some((c) => c.modId === "pixtel/sonic-wave"), "bleach_hound emits pixtel/sonic-wave rings");

    const crab = spawnDummyEnemy(h.spawner, h.player.x + 36, h.player.y, "quartz_stalker");
    crab.skillCycle = 0;
    crab.aiTimer = 0;
    h.combat.update(h.ctx, 0.016);
    assert.ok(rec.pooled.some((c) => c.modId === "parry-cyan"), "quartz_stalker claw_clamp bursts blazing parry-cyan cross-star");
  }

  // Test shield guard mitigation & hex-shield live dome (Root Golem Bark Shield & Quartz Crab Shield)
  for (const shieldId of ["root_golem", "quartz_stalker"] as const) {
    const h = makeTestHarness("prism_knight");
    const rec = { live: [] as MockVfxCall[], pooled: [] as MockVfxCall[] };
    h.ctx.vfx = createMockVfx(rec);
    const e = spawnDummyEnemy(h.spawner, h.player.x + 36, h.player.y, shieldId);
    e.bleachShield = 0;
    e.skillCycle = 2; // Jumps directly to bark_shield / quartz_shield
    e.aiTimer = 0;
    h.combat.update(h.ctx, 0.016);
    assert.ok(e.guardTime > 2.0, `${shieldId} activates synchronized defensive guardTime`);
    assert.ok(rec.live.some((c) => c.modId === "impacts/shield-block"), `${shieldId} spawns shield-block VFX`);
    assert.ok(rec.live.some((c) => c.modId === "pixtel/hex-shield"), `${shieldId} spawns pixtel/hex-shield barrier`);

    const hpBeforeGuard = e.hp;
    h.combat.damageEnemy(h.ctx, e, 100, false, "hit-cyan");
    const dmgGuarded = hpBeforeGuard - e.hp;

    e.guardTime = 0;
    e.hp = hpBeforeGuard;
    h.combat.damageEnemy(h.ctx, e, 100, false, "hit-cyan");
    const dmgUnguarded = hpBeforeGuard - e.hp;
    assert.ok(dmgGuarded < dmgUnguarded, `${shieldId} active shield mitigates damage (${dmgGuarded} < ${dmgUnguarded})`);
  }

  // Test Biome Main Bosses signature animations & custom storm VFX (Hộ Vệ Cổ Thụ & Rồng Lăng Kính)
  for (const bossId of ["boss_xing_warden", "boss_blight_root"] as const) {
    const h = makeTestHarness("prism_knight");
    const rec = { live: [] as MockVfxCall[], pooled: [] as MockVfxCall[] };
    h.ctx.vfx = createMockVfx(rec);
    const b = spawnDummyEnemy(h.spawner, h.player.x + 56, h.player.y, bossId);
    b.aiTimer = 0;
    b.specialTimer = 5;
    h.combat.update(h.ctx, 0.016);
    assert.equal(
      b.animKind,
      bossId === "boss_xing_warden" ? "emerald_orb" : "prism_breath",
      `${bossId} primary attack triggers synced signature pose`
    );

    b.animTime = 0;
    b.aiTimer = 5;
    b.specialTimer = 0;
    b.skillCycle = 1; // Trigger Leaf Storm / Rainbow Storm (center-locked front view)
    h.combat.update(h.ctx, 0.016);
    assert.equal(
      b.animKind,
      bossId === "boss_xing_warden" ? "leaf_storm" : "rainbow_storm",
      `${bossId} storm special triggers synced storm pose`
    );
    assert.equal(b.facingDir, "down", `${bossId} storm locks front-facing ring symmetry`);
    assert.ok(
      rec.live.some((c) => c.modId === (bossId === "boss_xing_warden" ? "pixtel/leaf-storm" : "pixtel/rainbow-burst")),
      `${bossId} spawns custom signature storm pixelfx`
    );
  }

  // Test Amber & Ruins monsters (including 3 new Amber/Ruins Mini-Bosses & Elites) + biome-specific enemy deaths
  {
    const expectedOther = [
      ["amber_beetle", "ember_cast", "claw_clamp", "explode-fire"],
      ["cinder_imp", "amber_roll", "ember_volley", "explode-fire"],
      ["amber_warrior", "molten_slam", "ember_cast", "explode-fire"],
      ["prism_golem", "void_barrage", "void_slam", "explode-void"],
      ["void_wraith", "void_blink", "dive_slash", "explode-void"],
      ["null_knight", "halberd_sweep", "crystal_lunge", "explode-void"],
      ["void_gatekeeper", "void_barrage", "quartz_shield", "explode-void"],
    ] as const;
    for (const [id, firstAnim, secondAnim, expectedDeath] of expectedOther) {
      const h = makeTestHarness("prism_knight");
      const rec = { live: [] as MockVfxCall[], pooled: [] as MockVfxCall[] };
      h.ctx.vfx = createMockVfx(rec);
      const e = spawnDummyEnemy(h.spawner, h.player.x + 50, h.player.y, id);
      e.aiTimer = 0;
      h.combat.update(h.ctx, 0.016);
      assert.equal(e.animKind, firstAnim, `${id} runs synchronized first skill pose (${firstAnim})`);

      e.animTime = 0;
      e.dashTime = 0;
      e.aiTimer = 0;
      h.combat.update(h.ctx, 0.016);
      assert.equal(e.animKind, secondAnim, `${id} cycles cleanly to second skill pose (${secondAnim})`);

      if (id === "void_gatekeeper") {
        assert.ok(e.guardTime > 2.0, "void_gatekeeper Khiên Nhiễu Trắng activates guardTime");
        assert.ok(rec.live.some((c) => c.modId === "pixtel/hex-shield"), "void_gatekeeper spawns hex-shield VFX");
        e.animTime = 0;
        e.aiTimer = 0;
        h.combat.update(h.ctx, 0.016);
        assert.equal(e.animKind, "thin_laser", "void_gatekeeper cycles to Tia Hư Vô beam");
      }

      if (id === "amber_warrior") {
        e.animTime = 0;
        e.aiTimer = 0;
        h.combat.update(h.ctx, 0.016);
        assert.equal(e.animKind, "ember_volley", "amber_warrior cycles to Cuồng Nộ Hổ Phách");
        assert.ok(e.enrageBuffTime > 4.0, "amber_warrior Cuồng Nộ Hổ Phách grants enrageBuffTime");
      }

      rec.pooled.length = 0;
      rec.live.length = 0;
      h.combat.damageEnemy(h.ctx, e, 999999, false, "hit-cyan");
      assert.ok(rec.pooled.some((c) => c.modId === expectedDeath), `${id} death emits biome-specific ${expectedDeath}`);
    }

    // Verify Amber Boss (Chúa Tể Hổ Phách) & Ruins Boss (The Eraser) signature moves
    for (const [bossId, firstAnim, secondAnim] of [
      ["boss_gilded_null", "claw_clamp", "ember_volley"],
      ["boss_the_eraser", "void_barrage", "thin_laser"],
    ] as const) {
      const h = makeTestHarness("prism_knight");
      const rec = { live: [] as MockVfxCall[], pooled: [] as MockVfxCall[] };
      h.ctx.vfx = createMockVfx(rec);
      const b = spawnDummyEnemy(h.spawner, h.player.x + 54, h.player.y, bossId);
      b.aiTimer = 0;
      b.specialTimer = 5;
      h.combat.update(h.ctx, 0.016);
      assert.equal(b.animKind, firstAnim, `${bossId} triggers first signature boss attack (${firstAnim})`);
      b.animTime = 0;
      b.dashTime = 0;
      b.aiTimer = 0;
      h.combat.update(h.ctx, 0.016);
      assert.equal(b.animKind, secondAnim, `${bossId} alternates to second signature boss attack (${secondAnim})`);
    }
  }
});

// =========================================================================
// 11. HIDDEN ITEMS (CRAFT-ONLY & BOSS-DROP ONLY)
// =========================================================================
runTest("Hidden Items: exclusivity, Craft-Only, Boss-Only, unlocks & stats", () => {
  const allHidden = Object.values(HIDDEN_ITEMS);
  assert.ok(allHidden.length >= 6, `At least 6 hidden items exist (${allHidden.length})`);
  assert.ok(
    allHidden.every(
      (it) =>
        it.isHidden &&
        (it.hiddenSource === "craft_only"
          ? it.rarity === "epic" || it.rarity === "legendary"
          : it.rarity === "uncommon" || it.rarity === "rare" || it.rarity === "epic" || it.rarity === "legendary")
    ),
    "All hidden items carry isHidden: true with craft_only Epic/Legendary and anti-snowball boss tiers"
  );

  const craftOnly = allHidden.filter((it) => it.hiddenSource === "craft_only");
  const bossOnly = allHidden.filter((it) => it.hiddenSource === "boss_only");
  assert.ok(craftOnly.length >= 3 && bossOnly.length >= 3, "Both craft_only and boss_only sources exist");

  // 1. Zero leakage into shop, random chest/equip rolls, or normal mob loot tables
  for (const id of MERCHANT_STOCK) {
    assert.ok(!ITEMS[id]?.isHidden, `Merchant stock item ${id} must not be hidden`);
  }
  for (const r of ["common", "uncommon", "rare", "epic", "legendary"] as const) {
    for (let i = 0; i < 40; i++) {
      const rolledId = pickRandomEquipByRarity(r);
      assert.ok(!ITEMS[rolledId]?.isHidden, `pickRandomEquipByRarity(${r}) never returns hidden item (${rolledId})`);
    }
  }
  for (const [mobId, table] of Object.entries(ENEMY_DROP_TABLES)) {
    const entries = [...(table.guaranteed ?? []), ...table.rolls];
    for (const entry of entries) {
      assert.ok(!ITEMS[entry.itemId]?.isHidden, `Mob ${mobId} loot table never leaks hidden item ${entry.itemId}`);
    }
  }

  // 2. Craft-Only level & material enforcement via ForgeSystem
  const forge = new ForgeSystem();
  const inv = new InventorySystem();
  inv.resetStarterKit();
  inv.gold = 5000;
  for (const rec of HIDDEN_CRAFT_RECIPES) {
    for (const m of rec.materials) inv.addItem(m.defId, m.qty);
  }
  const crownRec = HIDDEN_CRAFT_RECIPES.find((r) => r.resultDefId === "hid_craft_aethel_crown")!;
  assert.ok(crownRec && (crownRec.requiredLevel ?? 0) > 1, "Hidden craft recipe has requiredLevel");
  const lowLvCheck = forge.canCraft(crownRec, inv, 1);
  assert.equal(lowLvCheck.ok, false, "Forge rejects hidden craft when player level is below requiredLevel");
  const craftRes = forge.craftRecipe(crownRec.id, inv, 15);
  assert.equal(craftRes.ok, true, "Forge crafts hidden item when level & materials are satisfied");
  assert.ok(inv.bag.some((b) => b.defId === "hid_craft_aethel_crown"), "Crafted hidden item is added to bag");

  // 3. Boss-Only guaranteed first-kill drop & special rainbow-burst + waypoint-pillar VFX
  const firstEraserDrops = rollBossHiddenDrops("boss_the_eraser", false);
  assert.ok(
    firstEraserDrops.some((d) => d.itemId === "hid_boss_eraser_edge"),
    "First kill of The Eraser guarantees hid_boss_eraser_edge"
  );

  const h = makeTestHarness("prism_knight");
  const rec = { live: [] as MockVfxCall[], pooled: [] as MockVfxCall[] };
  h.ctx.vfx = createMockVfx(rec);
  const defeatedBossIds = new Set<string>();
  h.ctx.defeatedBossIds = defeatedBossIds;
  const warden = spawnDummyEnemy(h.spawner, h.player.x + 40, h.player.y, "boss_xing_warden");
  h.combat.damageEnemy(h.ctx, warden, 999999, false, "hit-cyan");
  assert.ok(warden.hp > 0, "Boss single-hit Anti-OneShot cap prevents 1-shotting full HP Boss");
  for (let hitIdx = 0; hitIdx < 10 && warden.hp > 0; hitIdx++) {
    h.combat.damageEnemy(h.ctx, warden, 999999, false, "hit-cyan");
  }
  assert.ok(warden.hp <= 0, "Multi-hit sustained burst defeats boss_xing_warden");
  assert.ok(
    h.spawner.groundLoot.some((l) => l.item?.defId === "hid_boss_warden_mantle"),
    "Defeating boss_xing_warden spawns its exclusive boss_only hidden armor"
  );
  assert.ok(
    rec.live.some((c) => c.modId === "pixtel/rainbow-burst") &&
      rec.pooled.some((c) => c.modId === "waypoint-pillar"),
    "Boss hidden drop triggers rainbow-burst & waypoint-pillar VFX"
  );
  assert.ok(defeatedBossIds.has("boss_xing_warden"), "Boss defeat is tracked for first-kill guarantee");

  // 4. Permanent localStorage unlock persistence via SaveSystem
  const saveSys = new SaveSystem();
  saveSys.clearHiddenUnlocks();
  saveSys.saveHiddenUnlocks(["hid_craft_aethel_crown", "hid_boss_warden_mantle"]);
  const loadedUnlocks = saveSys.loadHiddenUnlocks();
  assert.ok(
    loadedUnlocks.includes("hid_craft_aethel_crown") && loadedUnlocks.includes("hid_boss_warden_mantle"),
    "Hidden item unlocks persist cleanly in localStorage"
  );

  // 5. Equipping hidden items updates recalculatePlayerStats() & passive flags
  const h2 = makeTestHarness("prism_knight");
  h2.player.level = 15;
  recalculatePlayerStats(h2.player, h2.inv, false);
  const baseAtk = h2.player.atk;
  h2.inv.addItem("hid_boss_eraser_edge", 1, 0);
  h2.inv.addItem("hid_craft_aethel_crown", 1, 0);
  h2.inv.addItem("hid_craft_siphon_sigil", 1, 0);
  for (const id of ["hid_boss_eraser_edge", "hid_craft_aethel_crown", "hid_craft_siphon_sigil"]) {
    const inst = h2.inv.bag.find((b) => b.defId === id)!;
    h2.inv.equipFromBag(inst.uid, h2.player.classId);
  }
  recalculatePlayerStats(h2.player, h2.inv, false);
  assert.ok(h2.player.atk > baseAtk + 50, "Equipping hidden items significantly raises total ATK");
  assert.equal(h2.player.hasRestoredPrismSurge, true, "hid_boss_eraser_edge enables hasRestoredPrismSurge");
  assert.equal(h2.player.hasSetResonance, true, "hid_craft_aethel_crown enables hasSetResonance");
  assert.equal(h2.player.hasEnergySiphon, true, "hid_craft_siphon_sigil enables hasEnergySiphon");
});

// ============================================================================
// 12. PHASE 1: MOBILE TWIN-STICK TOUCH, OUTER-RING SPRINT & SMART AUTO-AIM
// ============================================================================
runTest("Phase 1 Mobile Twin-Stick Touch, Outer-Ring Sprint, Smart Auto-Aim & Hold Just-Charge", () => {
  const uiStub = {
    onHudUpdate: () => {},
    onModalChange: () => {},
    onToast: () => {},
    onBossVictory: () => {},
  };
  const g = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, uiStub);
  g.startNewGame("prism_knight", false);
  g.inv.addItem("wpn_starter", 1, 0);
  g.inv.addItem("acc_wind_feather", 1, 0);
  g.inv.equipBestForClass("prism_knight");
  g.recalcPlayerStats(false);
  g.mobileMode = true;

  // 1. Virtual Analog Joystick: Safe Town Sprint is FREE (0 drain), Open World Sprint drains gently with zero exhaustion
  const startX = g.player.x;
  const startStam = g.player.stamina;
  g.touchMoveX = 0.92;
  g.touchMoveY = 0;
  g.touchSprint = true;
  g.step(0.08);
  assert.ok(g.player.x > startX + 3, "Mobile analog joystick moves hero smoothly along X");
  assert.equal(g.player.sprinting, true, "Mobile Sprint toggle activates Sprint cleanly in Safe Town");
  assert.equal(g.player.stamina, startStam, "Safe Town mobile sprint is 100% FREE (0 resource drain)");
  assert.equal(g.player.exhausted, false, "Mobile sprint never triggers exhausted slow-walk");

  g.discoveredMapIds.add("meadow");
  g.fastTravelToMap("meadow");
  (g as unknown as { mapLoadingTimer: number }).mapLoadingTimer = 0;
  g.activeModal = null;
  g.tutorialActive = false;
  g.inTutorialDojo = false;
  g.spawner.enemies.length = 0;
  const openStartStam = g.player.stamina;
  g.step(0.08);
  assert.equal(g.player.sprinting, true, "Open-world mobile sprint stays active cleanly");
  assert.ok(
    g.player.stamina < openStartStam && g.player.stamina > openStartStam - 1.0,
    "Open-world mobile sprint drains class resource gently"
  );
  assert.equal(g.player.exhausted, false, "Open-world mobile sprint never triggers exhausted slow-walk");
  g.touchMoveX = 0;
  g.touchSprint = false;

  // 2. Smart Auto-Aim Priority: Unlit Arena Totem > Boss/Enemy > Ore Node
  g.spawner.enemies.length = 0;
  g.spawner.arenaTotems.length = 0;
  const mob = spawnDummyEnemy(g.spawner, g.player.x + 60, g.player.y + 60, "null_slime");
  g.spawner.arenaTotems.push({
    uid: 901,
    element: "fire",
    x: g.player.x,
    y: g.player.y - 64,
    lit: false,
    hitFlash: 0,
  });

  const totemAim = g.computeAutoAimAngle();
  assert.ok(totemAim !== null && Math.abs(totemAim - -Math.PI / 2) < 0.05, "Smart Auto-Aim prioritizes unlit Arena Totem");

  g.spawner.arenaTotems[0].lit = true;
  const mobAim = g.computeAutoAimAngle();
  assert.ok(mobAim !== null && Math.abs(mobAim - Math.PI / 4) < 0.05, "Smart Auto-Aim locks onto nearest enemy when totems are lit");
  assert.equal(g.autoAimTargetUid, mob.uid, "Smart Auto-Aim records target enemy UID for HUD reticle");

  // 3. Mobile Tap Combo -> Hold & Release Golden Just-Charge -> Dash / [E] / [Q]
  mob.x = g.player.x + 24;
  mob.y = g.player.y;
  const mobStartHp = mob.hp;
  g.player.atkCd = 0;
  g.mobileStartAttack();
  g.mobileEndAttack();
  assert.ok(mob.hp < mobStartHp, "Mobile tap attack auto-aims and deals combo damage");

  g.player.atkCd = 0;
  g.player.quickChargeTimer = 0;
  g.player.stamina = 100;
  g.mobileStartAttack();
  // Step 0.56s into Golden Just-Charge Lv2 window ([0.50s .. 0.72s]) then release!
  for (let i = 0; i < 14; i++) g.step(0.04);
  g.mobileEndAttack();
  g.step(0.02);
  assert.equal(
    g.player.attackAnimKind,
    "overhead_slam",
    "Releasing mobile hold attack inside Just-Charge window fires Paladin Overhead Slam (distinct from Tinker beam!)"
  );

  g.player.dashCd = 0;
  g.player.stamina = 100;
  g.mobileDash();
  assert.ok(g.player.dashing > 0, "Mobile Dash button triggers Chroma Dodge i-frames");

  g.player.skillCd = 0;
  g.mobileSkillE();
  assert.ok(g.player.skillCd > 0, "Mobile [E] button casts Class Skill with Smart Auto-Aim");

  g.player.overdrive = 100;
  g.mobileUltQ();
  assert.equal(g.player.overdrive, 0, "Mobile [Q] button unleashes Class Ultimate");
});

// ============================================================================
// 14. PIXEL HUD BACKPACK & SKILL ICONS, 29 FARM ZONES & 3D SPECIAL GEAR MODELS
// ============================================================================
runTest("Pixel Backpack & Skill Icons, 29 Farm Spawn Zones & Bespoke 3D Special Gear Models", () => {
  const frames = codixelIconsMeta.frames as Record<string, { x: number; y: number; w: number; h: number }>;

  // 1. Verify all 19 HUD backpack & class skill pixel icons exist in codixel-icons.json
  const requiredHudIcons = [
    "ui_backpack",
    "ui_lock",
    "skill_unarmed",
    "skill_dash",
    "skill_knight_lmb",
    "skill_knight_e",
    "skill_knight_q",
    "skill_mage_lmb",
    "skill_mage_e",
    "skill_mage_q",
    "skill_rogue_lmb",
    "skill_rogue_e",
    "skill_rogue_q",
    "skill_tinker_lmb",
    "skill_tinker_e",
    "skill_tinker_q",
    "skill_ranger_lmb",
    "skill_ranger_e",
    "skill_ranger_q",
  ];
  for (const key of requiredHudIcons) {
    assert.ok(frames[key], `HUD/Skill pixel icon '${key}' must exist in codixel-icons.json`);
  }

  // 2. Verify EVERY item with a spriteKey resolves to a real frame in codixel-icons.json
  for (const item of Object.values(ITEMS)) {
    if (item.spriteKey) {
      assert.ok(
        frames[item.spriteKey],
        `Item '${item.id}' spriteKey '${item.spriteKey}' must exist in codixel-icons.json`
      );
    }
  }

  // 3. Verify all 5 classes now have Legendary Hidden Craft Weapons & strictly class-locked
  const mythicByClass: Record<ClassId, string> = {
    prism_knight: "hid_craft_prism_blade",
    chroma_mage: "hid_craft_nebula_staff",
    bit_rogue: "hid_craft_eclipse_fangs",
    pixel_tinker: "hid_craft_nova_railgun",
    chroma_ranger: "hid_craft_eclipse_crossbow",
  };
  for (const [cid, itemId] of Object.entries(mythicByClass) as [ClassId, string][]) {
    const def = ITEMS[itemId];
    assert.ok(def && def.isHidden && def.rarity === "legendary", `Mythic hidden weapon ${itemId} exists`);
    assert.equal(def.requiredClass, cid, `${itemId} is strictly locked to ${cid}`);
    assert.equal(canClassEquip(def, cid), true, `${cid} can equip ${itemId}`);
    for (const other of ["prism_knight", "chroma_mage", "bit_rogue", "pixel_tinker", "chroma_ranger"] as ClassId[]) {
      if (other !== cid) {
        assert.equal(canClassEquip(def, other), false, `${other} cannot equip ${itemId}`);
      }
    }
  }

  // 4. Verify expanded 29 WORLD_CAMPS (all 4 biomes >= 6 camps, none inside Origin Town, all walkable)
  assert.ok(WORLD_CAMPS.length >= 28, `WORLD_CAMPS expanded for combat farming (got ${WORLD_CAMPS.length})`);
  const world = new WorldMap();
  const byBiome: Record<string, number> = { meadow: 0, quartz: 0, amber: 0, ruins: 0 };
  for (const camp of WORLD_CAMPS) {
    byBiome[camp.biome] = (byBiome[camp.biome] ?? 0) + 1;
    const inTown =
      camp.tx >= TOWN_BOUNDS.x0 &&
      camp.tx <= TOWN_BOUNDS.x1 &&
      camp.ty >= TOWN_BOUNDS.y0 &&
      camp.ty <= TOWN_BOUNDS.y1;
    assert.equal(inTown, false, `Farm camp ${camp.id} must not spawn inside Origin Town`);
    assert.equal(
      world.isBlocked(camp.tx * TILE_SIZE + 8, camp.ty * TILE_SIZE + 8, 4),
      false,
      `Farm camp ${camp.id} must sit on walkable terrain`
    );
  }
  for (const b of ["meadow", "quartz", "amber", "ruins"]) {
    assert.ok(byBiome[b] >= 6, `Biome ${b} has at least 6 spawn zones (got ${byBiome[b]})`);
  }

  // 5. Verify bespoke 3D pixelfx weapon, headgear & backAccessory models render cleanly
  const newWeapons = ["prism_blade", "null_sever", "greataxe", "astral_staff", "twin_quantum", "rail_cannon"];
  const newHeadgears = ["dragon_helm", "royal_crown", "antler_crest"] as const;
  const newBacks = ["prism_wings", "warden_roots", "amber_thrusters"] as const;
  for (const wpn of newWeapons) {
    const out = (posedStyled as (p: Record<string, unknown>, t: Record<string, unknown>, s: number) => { n: number })(
      { weapon: wpn, offWeapon: wpn === "twin_quantum" ? wpn : undefined, fx: 8, fy: -18 },
      { headgear: "dragon_helm", backAccessory: "prism_wings" },
      0.62
    );
    assert.ok(out.n > 80, `3D weapon model '${wpn}' renders cleanly (pixels=${out.n})`);
  }
  for (const hg of newHeadgears) {
    for (const bk of newBacks) {
      const out = (posedStyled as (p: Record<string, unknown>, t: Record<string, unknown>, s: number) => { n: number })(
        { weapon: "prism_blade", fx: 6, fy: -16 },
        { headgear: hg, backAccessory: bk },
        0.62
      );
      assert.ok(out.n > 80, `3D gear combo '${hg}' + '${bk}' renders cleanly (pixels=${out.n})`);
    }
  }
});

// ============================================================================
// 15. PIXTEL v3.0: WEAPON-SPECIFIC SKILLS, 16 EXOTIC DROPS, 4 BOSS CHESTS & GACHA
// ============================================================================
runTest("PIXTEL v3.0: Weapon-Specific [E] Skills, 16 Exotic Drop-Only Gear, 4 Boss Chests & Seasonal Gacha", () => {
  const iconFrames = codixelIconsMeta.frames as Record<string, { x: number; y: number; w: number; h: number }>;

  // 1. Every weapon resolves to a valid Weapon Skill with a real codixel iconKey
  let weaponCount = 0;
  for (const def of Object.values(ITEMS)) {
    if (def.category === "equipment" && def.slot === "weapon") {
      weaponCount++;
      const ws = getWeaponSkillForItem(def.id);
      assert.ok(ws && WEAPON_SKILLS[ws.id], `Weapon ${def.id} resolves to registered WeaponSkill`);
      assert.ok(iconFrames[ws.iconKey], `WeaponSkill ${ws.id} iconKey '${ws.iconKey}' exists in codixel-icons.json`);
    }
  }
  assert.ok(weaponCount >= 40, `All ${weaponCount} weapons mapped to Weapon Skills`);

  // Swapping weapons within the same Class dynamically changes [E] Skill, Icon & Execution!
  const kH = makeTestHarness("prism_knight");
  kH.spawner.enemies.length = 0;
  spawnDummyEnemy(kH.spawner, kH.player.x + 42, kH.player.y, "root_golem");

  const wsStarter = getWeaponSkillForItem(kH.inv.equipment.weapon?.defId);
  kH.inv.addItem("exo_wpn_blood_greatsword", 1, 0);
  const bloodUid = kH.inv.bag.find((b) => b.defId === "exo_wpn_blood_greatsword")!.uid;
  assert.equal(kH.inv.equipFromBag(bloodUid, "prism_knight").ok, true);
  const wsBlood = getWeaponSkillForItem(kH.inv.equipment.weapon?.defId);
  assert.notEqual(wsStarter.id, wsBlood.id, "Swapping weapon changes [E] Weapon Skill ID");
  assert.notEqual(wsStarter.iconKey, wsBlood.iconKey, "Swapping weapon changes [E] HUD pixel icon");

  kH.player.skillCd = 0;
  kH.player.hp = Math.floor(kH.player.maxHp * 0.5);
  const hpBeforeBlood = kH.player.hp;
  const golemBeforeBlood = kH.spawner.enemies[0]!.hp;
  kH.combat.performSkillE(kH.ctx);
  assert.ok(kH.player.skillCd > 0, "Exotic weapon skill enters weapon-specific cooldown");
  assert.ok(kH.spawner.enemies[0]!.hp < golemBeforeBlood, "Blood Greatsword [E] Crimson Reap cleaves target");
  assert.ok(kH.player.hp > hpBeforeBlood, "Blood Greatsword [E] Crimson Reap lifesteals +8% maxHp on hit");

  // 2. All 16 Exotic Skill-Altering Gear items are strictly Drop-Only (zero shop/craft/random leak!)
  const exoticList = Object.values(EXOTIC_ITEMS);
  assert.equal(exoticList.length, 16, "Exactly 16 Exotic Skill-Altering gear pieces registered");
  const allDropItemIds = new Set<string>();
  for (const tbl of Object.values(ENEMY_DROP_TABLES)) {
    for (const g of tbl.guaranteed ?? []) allDropItemIds.add(g.itemId);
    for (const r of tbl.rolls) allDropItemIds.add(r.itemId);
  }
  for (const ex of exoticList) {
    assert.equal(ex.dropOnly, true, `Exotic ${ex.id} must be dropOnly: true`);
    assert.equal(MERCHANT_STOCK.includes(ex.id), false, `Exotic ${ex.id} never appears in Merchant Shop`);
    assert.equal(
      FORGE_RECIPES.some((r) => r.resultDefId === ex.id),
      false,
      `Exotic ${ex.id} never appears in Forge Recipes`
    );
    assert.equal(allDropItemIds.has(ex.id), true, `Exotic ${ex.id} drops from monsters or bosses in ENEMY_DROP_TABLES`);
  }
  for (const r of ["common", "uncommon", "rare", "epic", "legendary"] as const) {
    for (let i = 0; i < 40; i++) {
      const rolled = pickRandomEquipByRarity(r);
      assert.ok(!ITEMS[rolled]?.dropOnly && !ITEMS[rolled]?.seasonalBannerId, `Random equip never leaks exotic/seasonal (${rolled})`);
    }
  }

  // Equip Exotic Armor/Helm/Boots -> verify exoticMods activate & mutate Dash / Combat!
  kH.inv.addItem("exo_helm_frost_gaze", 1, 0);
  kH.inv.addItem("exo_boots_quake_stompers", 1, 0);
  kH.inv.equipFromBag(kH.inv.bag.find((b) => b.defId === "exo_helm_frost_gaze")!.uid, "prism_knight");
  kH.inv.equipFromBag(kH.inv.bag.find((b) => b.defId === "exo_boots_quake_stompers")!.uid, "prism_knight");
  recalculatePlayerStats(kH.player, kH.inv, false);
  assert.equal(kH.player.exoticMods?.has("mod_dash_frost_nova"), true, "Frost Gaze helm activates mod_dash_frost_nova");
  assert.equal(kH.player.exoticMods?.has("mod_dash_quake_stomp"), true, "Quake Stompers boots activate mod_dash_quake_stomp");

  const golem = kH.spawner.enemies[0]!;
  golem.x = kH.player.x + 28;
  golem.y = kH.player.y;
  const golemHpBefore = golem.hp;
  kH.player.dashCd = 0;
  kH.player.stamina = 100;
  kH.combat.performDash(kH.ctx, 1, 0);
  assert.ok(golem.hp < golemHpBefore, "Exotic Dash mods deal Frost Nova & Quake Stomp damage on Dash");
  assert.ok((kH.player.exoticIcds?.mod_dash_frost_nova ?? 0) > 0, "Exotic mod enters balanced ICD after triggering");

  // 3. Map Chest Cleanup: ONLY 4 Boss Arena Main Chests remain on the open world map!
  const chestCamps = WORLD_CAMPS.filter((c) => c.hasLockedChest);
  assert.equal(chestCamps.length, 4, "Exactly 4 camps hold chests on the world map (Boss Arenas only)");
  assert.deepEqual(
    chestCamps.map((c) => c.id).sort(),
    ["camp_amber_boss", "camp_meadow_boss", "camp_quartz_boss", "camp_world_boss"],
    "Only the 4 regional & world Boss Arenas keep their main Boss Chest"
  );
  const freshSpawner = new WorldSpawner();
  freshSpawner.reset([]);
  assert.equal(freshSpawner.chests.length, 4, "WorldSpawner creates strictly 4 Boss Chests");

  // 4. 4 Biome Seasonal Keys drop from biome mobs, craft at Forge, & Gacha Altar is interactable
  const keyIds = Object.keys(GACHA_KEY_ITEMS);
  assert.equal(keyIds.length, 4, "4 Biome Gacha Keys registered");
  assert.equal(Object.keys(SEASONAL_ITEMS).length, 8, "8 Seasonal Gacha exclusive items registered");
  for (const kid of keyIds) {
    assert.equal(allDropItemIds.has(kid), true, `Biome key ${kid} drops from mobs/bosses`);
    assert.ok(GACHA_KEY_RECIPES.some((r) => r.resultDefId === kid), `Biome key ${kid} has a Forge crafting recipe`);
  }
  const nearAltar = findNearestInteractable(
    GACHA_ALTAR_POS.tx * TILE_SIZE + 8,
    GACHA_ALTAR_POS.ty * TILE_SIZE + 14,
    kH.colorSys,
    [],
    []
  );
  assert.equal(nearAltar?.kind, "gacha_altar", "Town Seasonal Gacha Altar is interactable via [F]");

  // 5. GachaSystem: Key gating, 1x & 5x rolls, Hard Pity 10/25, Duplicate Shard+Gold protection & Save persistence
  const gacha = new GachaSystem();
  const gInv = new InventorySystem();
  gInv.resetStarterKit("chroma_mage");

  const failRoll = gacha.roll("banner_winter", 1, gInv);
  assert.equal(failRoll.ok, false, "Gacha refuses roll without matching Biome Key");

  gInv.addItem("key_season_winter", 30);
  const roll5 = gacha.roll("banner_winter", 5, gInv);
  assert.equal(roll5.ok, true, "Gacha 5x Multi-Roll succeeds when holding 5+ Biome Keys");
  assert.equal(roll5.outcomes.length, 5);
  assert.equal(gInv.countItem("key_season_winter"), 25, "5x Roll consumes exactly 5 Biome Keys");

  // Roll remaining 25 keys -> guarantees at least 1 Featured Seasonal Jackpot via Hard Pity 25!
  let sawFeatured = roll5.outcomes.some((o) => o.featured);
  let sawDupConversion = roll5.outcomes.some((o) => o.isDuplicate && o.bonusShards > 0 && o.bonusGold > 0);
  for (let i = 0; i < 5; i++) {
    const r = gacha.roll("banner_winter", 5, gInv);
    assert.equal(r.ok, true);
    if (r.outcomes.some((o) => o.featured)) sawFeatured = true;
    if (r.outcomes.some((o) => o.isDuplicate && o.bonusShards > 0 && o.bonusGold > 0)) sawDupConversion = true;
  }
  assert.equal(sawFeatured, true, "Hard Pity 25 guarantees Featured Seasonal Jackpot within 30 rolls");
  assert.equal(sawDupConversion, true, "Duplicate equipment rolls auto-convert into Prism Shards + Gold");
  assert.equal(gacha.totalRolls, 30);
  assert.equal(GACHA_BANNERS.length, 4);

  // Verify Gacha state export/import round-trip
  const exported = gacha.exportState();
  const gacha2 = new GachaSystem();
  gacha2.importState(exported);
  assert.equal(gacha2.totalRolls, 30, "Gacha totalRolls persists across export/import");
  assert.equal(gacha2.history.length, 30, "Gacha roll history persists across export/import");
});

// ============================================================================
// 16. AUTO-SELL LOW-RARITY GEAR, BACKPACK EXPANSIONS (40->80) & SPAWN STASH CHEST
// ============================================================================
runTest("Auto-Sell Low-Rarity Gear, 4-Tier Backpack Upgrades (40->80 Slots) & Personal Spawn Stash Chest", () => {
  const iconFrames = codixelIconsMeta.frames as Record<string, { x: number; y: number; w: number; h: number }>;
  for (const key of ["ui_stash_chest", "ui_backpack_t1", "ui_backpack_t2", "ui_backpack_t3", "ui_backpack_t4"]) {
    assert.ok(iconFrames[key], `Codixel icon '${key}' exists in codixel-icons.json`);
  }

  // 1. Auto-Sell Low-Rarity Equipment with strict safety guards for Exotic / Hidden / Seasonal / Enhanced!
  const inv = new InventorySystem();
  inv.resetStarterKit("prism_knight");
  inv.setAutoSell("uncommon", false);

  const commonSwd = createItemInstance("wpn_starter", 1, 0);
  const uncommonSwd = createItemInstance("wpn_meadow_edge", 1, 0);
  const enhancedCommon = createItemInstance("wpn_starter", 1, 2); // +2 enhanced -> PROTECTED!
  const exoticWpn = createItemInstance("exo_wpn_blood_greatsword", 1, 0); // Exotic -> PROTECTED!
  const seasonalWpn = createItemInstance("sea_wpn_spring_katana", 1, 0); // Seasonal -> PROTECTED!
  const hiddenArm = createItemInstance("hid_boss_warden_mantle", 1, 0); // Hidden -> PROTECTED!

  assert.equal(inv.shouldAutoSell(commonSwd, "prism_knight"), true, "Auto-Sell <= Uncommon sells Common gear");
  assert.equal(inv.shouldAutoSell(uncommonSwd, "prism_knight"), true, "Auto-Sell <= Uncommon sells Uncommon gear");
  assert.equal(inv.shouldAutoSell(enhancedCommon, "prism_knight"), false, "Auto-Sell NEVER sells enhanced (+N) gear");
  assert.equal(inv.shouldAutoSell(exoticWpn, "prism_knight"), false, "Auto-Sell NEVER sells Exotic dropOnly gear");
  assert.equal(inv.shouldAutoSell(seasonalWpn, "prism_knight"), false, "Auto-Sell NEVER sells Seasonal Gacha gear");
  assert.equal(inv.shouldAutoSell(hiddenArm, "prism_knight"), false, "Auto-Sell NEVER sells Hidden Relics");

  const goldBeforeAuto = inv.gold;
  const soldRes = inv.tryAutoSellInstance(uncommonSwd, "prism_knight");
  assert.equal(soldRes.sold, true);
  assert.ok(soldRes.gold > 0 && inv.gold === goldBeforeAuto + soldRes.gold, "tryAutoSellInstance credits exact Gold");

  // Sweep existing bag items cleanly
  inv.addExistingInstance(commonSwd);
  inv.addExistingInstance(exoticWpn);
  const sweep = inv.sweepAutoSellBag("prism_knight");
  assert.equal(sweep.soldCount, 1, "sweepAutoSellBag sells only eligible low-rarity item");
  assert.equal(inv.bag.some((b) => b.defId === "exo_wpn_blood_greatsword"), true, "sweepAutoSellBag protects Exotic gear");

  // 2. 4-Tier Backpack Upgrades expanding Bag Capacity from 40 -> 80 slots!
  assert.equal(BACKPACK_UPGRADES.length, 4);
  assert.equal(inv.bagCapacity, 40);
  inv.gold = 379;
  assert.equal(inv.buyNextBackpackUpgrade().ok, false, "Cannot buy Backpack Tier 1 without 380G");

  inv.gold = 10000;
  for (let t = 1; t <= 4; t++) {
    const up = inv.buyNextBackpackUpgrade();
    assert.equal(up.ok, true, `Buying Backpack Tier ${t} succeeds`);
    assert.equal(inv.bagCapacity, 40 + t * 10, `Bag capacity expands to ${40 + t * 10}`);
  }
  assert.equal(inv.bagCapacity, 80);
  assert.equal(inv.getNextBackpackUpgrade(), null, "Maxed backpack returns null next upgrade");

  // Confirm bag actually accepts > 40 items (fill to 55!)
  for (let i = 0; i < 55; i++) {
    assert.equal(inv.addItem("wpn_starter", 1, 0), true, `Expanded bag accepts item #${i + 1}`);
  }
  assert.ok(inv.bag.length >= 55);

  // 3. Personal Storage Chest at Spawn (walkable, [F] interactable, deposit/withdraw/depositAllMaterials & persistence)
  const world = new WorldMap();
  const sx = STORAGE_CHEST_POS.tx * TILE_SIZE + 8;
  const sy = STORAGE_CHEST_POS.ty * TILE_SIZE + 8;
  assert.equal(world.isBlocked(sx, sy, 4), false, "Spawn Personal Stash Chest sits on walkable ground");
  const colorSys = new ColorRestorationSystem();
  colorSys.reset();
  const nearStash = findNearestInteractable(sx + 4, sy + 4, colorSys, [], []);
  assert.equal(nearStash?.kind, "stash_chest", "Personal Stash Chest at Spawn is interactable via [F]");

  const exoticUid = inv.bag.find((b) => b.defId === "exo_wpn_blood_greatsword")!.uid;
  assert.equal(inv.depositToStash(exoticUid).ok, true, "Depositing Exotic weapon into Personal Stash succeeds");
  assert.equal(inv.bag.some((b) => b.uid === exoticUid), false);
  assert.ok(inv.findInStash(exoticUid), "Deposited item is stored safely in stash");

  inv.addItem("mat_iron_ore", 12);
  inv.addItem("key_season_spring", 3);
  const movedMats = inv.depositAllMaterialsToStash();
  assert.equal(movedMats, 1, "Quick-deposit moves regular materials while keeping Seasonal Gacha Keys in bag");
  assert.equal(inv.countItem("key_season_spring"), 3, "Gacha keys stay in bag during quick material deposit");

  assert.equal(inv.withdrawFromStash(exoticUid).ok, true, "Withdrawing item from Stash returns it to bag");
  assert.equal(inv.bag.some((b) => b.uid === exoticUid), true);

  // Save/load state round-trip
  const inv2 = new InventorySystem();
  inv2.loadState(inv.gold, inv.equipment, inv.bag, {
    bagCapacity: inv.bagCapacity,
    backpackTier: inv.backpackTier,
    stash: inv.stash,
    autoSell: inv.autoSell,
  });
  assert.equal(inv2.bagCapacity, 80, "Expanded bagCapacity persists via loadState");
  assert.equal(inv2.backpackTier, 4, "backpackTier persists via loadState");
  assert.equal(inv2.autoSell.maxRarity, "uncommon", "autoSell setting persists via loadState");
  assert.equal(inv2.stash.length, inv.stash.length, "Personal Stash items persist via loadState");
  assert.equal(MAX_STASH_SLOTS, 80);
});

// =========================================================================
// 17. 16 CORE ITEMS, PASSIVES, 3-PIECE SET BONUSES, CURSED & HIDDEN FORGE
// =========================================================================
runTest("16 Core Items, Passives, 3-Piece Set Bonuses, Hidden Forge Recipes & Cursed Guards", () => {
  const iconFrames = codixelIconsMeta.frames as Record<string, unknown>;
  const core16List = Object.values(CORE_16_ITEMS);
  const coreMatsList = Object.values(CORE_MATERIALS);
  assert.equal(core16List.length, 16, "Exactly 16 core items registered");
  assert.equal(coreMatsList.length, 6, "Exactly 6 core Boss/Zone materials registered");

  // 1. Validate sprites, Vietnamese lore, class locks & weapon skills for all 16 items + 6 materials
  for (const def of [...core16List, ...coreMatsList]) {
    assert.ok(ITEMS[def.id], `${def.id} merged into ITEMS`);
    assert.ok(def.spriteKey && iconFrames[def.spriteKey], `${def.id} has valid codixel icon (${def.spriteKey})`);
  }
  for (const def of core16List) {
    assert.ok(def.lore && def.lore.trim().length > 10, `${def.id} has rich Vietnamese lore`);
    if (def.slot === "weapon") {
      assert.ok(def.requiredClass && def.requiredClass !== "all", `Weapon ${def.id} is class-locked`);
      assert.ok(getWeaponSkillForItem(def.id), `Weapon ${def.id} maps to a valid [E] skill`);
    }
  }

  // 2. Cursed item guard: ac_cracked_pact is never auto-sold
  const guardInv = new InventorySystem();
  guardInv.resetStarterKit("prism_knight");
  guardInv.setAutoSell("rare", true);
  const pactInst = createItemInstance("ac_cracked_pact", 1, 0);
  assert.equal(guardInv.shouldAutoSell(pactInst, "prism_knight"), false, "Cursed item is never auto-sold");

  // 3. Equip/unequip updates player stats & activates 2/3 and 3/3 Set Bonuses + Set Aura
  const h = makeTestHarness("bit_rogue");
  const fx = new ItemEffectSystem();
  h.ctx.itemEffects = fx;
  const baseAtk = h.player.atk;
  const baseHp = h.player.maxHp;

  h.inv.addItem("hm_moss_hood", 1, 0);
  h.inv.addItem("ar_briar_cloak", 1, 0);
  h.inv.addItem("wp_briar_dagger", 1, 0);
  const hoodUid = h.inv.bag.find((b) => b.defId === "hm_moss_hood")!.uid;
  const cloakUid = h.inv.bag.find((b) => b.defId === "ar_briar_cloak")!.uid;
  const dagUid = h.inv.bag.find((b) => b.defId === "wp_briar_dagger")!.uid;

  assert.equal(h.inv.equipFromBag(hoodUid, "bit_rogue").ok, true);
  assert.equal(h.inv.equipFromBag(cloakUid, "bit_rogue").ok, true);
  recalculatePlayerStats(h.player, h.inv, false);
  const twoPc = h.inv.getActiveSetBonuses("bit_rogue").find((s) => s.def.id === "set_forest");
  assert.ok(twoPc && twoPc.twoActive && !twoPc.threeActive, "Forest set activates (2/3) with 2 pieces");
  assert.equal(h.player.activeSetAuraColor, null, "No 3-piece aura at (2/3)");

  assert.equal(h.inv.equipFromBag(dagUid, "bit_rogue").ok, true);
  recalculatePlayerStats(h.player, h.inv, false);
  const threePc = h.inv.getActiveSetBonuses("bit_rogue").find((s) => s.def.id === "set_forest");
  assert.ok(threePc && threePc.threeActive, "Forest set activates (3/3) with 3 pieces");
  assert.equal(h.player.activeSetAuraColor, CORE_SET_BONUSES.set_forest.threePieceAuraColor, "3-piece aura color active");
  assert.ok(h.player.atk > baseAtk && h.player.maxHp > baseHp, "Equipping gear + set increases player stats");
  assert.equal(h.player.aspdPct, 27, "Dao Găm (+12% ASPD) + Set Rừng 3/3 (+15% ASPD) = +27% ASPD");

  assert.equal(h.inv.unequipSlot("weapon"), true);
  recalculatePlayerStats(h.player, h.inv, false);
  assert.equal(h.player.activeSetAuraColor, null, "Unequipping piece disables 3-piece aura");

  // 4. Combat passives & consumables verification
  // 4a. Bleed on Crit (wp_briar_dagger)
  h.inv.equipFromBag(dagUid, "bit_rogue");
  recalculatePlayerStats(h.player, h.inv, false);
  const targetA = spawnDummyEnemy(h.spawner, h.player.x + 24, h.player.y, "null_slime");
  targetA.maxHp = 9999;
  targetA.hp = 9999;
  fx.onHit(h.ctx, targetA, 40, true);
  fx.onHit(h.ctx, targetA, 40, true);
  assert.equal(targetA.bleedStacks, 2, "Crit with wp_briar_dagger stacks bleed");
  fx.update(h.ctx, 0.7, (t, d) => {
    t.hp -= d;
  });
  assert.ok(targetA.hp < 9999, "Bleed DOT ticks enemy HP down");

  // 4b. Chain Lightning every 3rd hit (wp_spark_staff)
  const mh = makeTestHarness("chroma_mage");
  const mfx = new ItemEffectSystem();
  mh.ctx.itemEffects = mfx;
  mh.inv.addItem("wp_spark_staff", 1, 0);
  mh.inv.equipFromBag(mh.inv.bag.find((b) => b.defId === "wp_spark_staff")!.uid, "chroma_mage");
  recalculatePlayerStats(mh.player, mh.inv, false);
  assert.equal(mh.player.mag, 16, "wp_spark_staff grants +16 MAG");
  const m1 = spawnDummyEnemy(mh.spawner, mh.player.x + 25, mh.player.y, "null_slime");
  const m2 = spawnDummyEnemy(mh.spawner, mh.player.x + 55, mh.player.y, "null_slime");
  const m3 = spawnDummyEnemy(mh.spawner, mh.player.x + 75, mh.player.y, "null_slime");
  m1.hp = m1.maxHp = 500;
  m2.hp = m2.maxHp = 500;
  m3.hp = m3.maxHp = 500;
  const chainFn = (tgt: typeof m1, d: number) => {
    tgt.hp -= d;
  };
  mfx.onHit(mh.ctx, m1, 40, false, { dealPassiveDamage: chainFn });
  mfx.onHit(mh.ctx, m1, 40, false, { dealPassiveDamage: chainFn });
  assert.equal(m2.hp, 500, "No chain lightning before 3rd hit");
  mfx.onHit(mh.ctx, m1, 40, false, { dealPassiveDamage: chainFn });
  assert.equal(m2.hp, 480, "3rd hit arcs 50% DMG to 1st nearby target");
  assert.equal(m3.hp, 480, "3rd hit arcs 50% DMG to 2nd nearby target");

  // 4c. Blood Shield + Cracked Pact + Undying Wall + Starfall Crit
  const kh = makeTestHarness("prism_knight");
  kh.player.level = 15;
  const kfx = new ItemEffectSystem();
  kh.ctx.itemEffects = kfx;
  kh.inv.addItem("ar_bloodstone_plate", 1, 0);
  kh.inv.addItem("ac_cracked_pact", 1, 0);
  kh.inv.addItem("wp_starfall_blade", 1, 0);
  kh.inv.equipFromBag(kh.inv.bag.find((b) => b.defId === "ar_bloodstone_plate")!.uid, "prism_knight");
  kh.inv.equipFromBag(kh.inv.bag.find((b) => b.defId === "ac_cracked_pact")!.uid, "prism_knight");
  kh.inv.equipFromBag(kh.inv.bag.find((b) => b.defId === "wp_starfall_blade")!.uid, "prism_knight");
  recalculatePlayerStats(kh.player, kh.inv, false);
  assert.ok(kh.player.critDmgPct === 35, "Nhẫn Giao Ước Rạn Nứt grants +35% CritDMG");

  const victim = spawnDummyEnemy(kh.spawner, kh.player.x + 24, kh.player.y, "null_slime");
  victim.hp = victim.maxHp = 1000;
  kfx.onHit(kh.ctx, victim, 50, true, {
    dealPassiveDamage: (t, d) => {
      t.hp -= d;
    },
  });
  assert.ok(victim.hp < 1000, "Thánh Kiếm Sao Rơi crit triggers Starfall AoE");
  assert.ok(kfx.getCooldown("starfall_crit") > 5.5, "Starfall crit enters 6s cooldown");

  kh.player.hp = 2; // Test pact_drain never kills
  kfx.onKill(kh.ctx, victim);
  assert.ok(kfx.shieldHp > 0 && kfx.bloodShieldStacks === 1, "Giáp Huyết Thạch grants shield on kill");
  assert.ok(kh.player.hp >= 1, "Nhẫn Giao Ước Rạn Nứt never kills player on kill drain");
  const rem = kfx.onTakeDamage(kh.ctx, 5, kh.player.x + 10, kh.player.y);
  assert.equal(rem, 0, "Blood Shield absorbs incoming damage");

  // Swap to Chiến Giáp Vệ Binh Bất Diệt and verify fatal interception
  kh.inv.addItem("ar_aegis_mantle", 1, 0);
  kh.inv.equipFromBag(kh.inv.bag.find((b) => b.defId === "ar_aegis_mantle")!.uid, "prism_knight");
  recalculatePlayerStats(kh.player, kh.inv, false);
  kh.player.hp = 0;
  assert.equal(kfx.onFatalDamage(kh.ctx), true, "Chiến Giáp Vệ Binh Bất Diệt blocks lethal hit");
  assert.equal(kh.player.hp, 1, "Player survives at 1 HP");
  assert.ok(kh.player.invuln >= 2.0, "Player gains 2s invulnerability");
  assert.equal(kfx.onFatalDamage(kh.ctx), false, "Undying wall respects 45s cooldown");

  // 4d. Mirage Vial stealth & aggro drop
  const aggroMob = spawnDummyEnemy(kh.spawner, kh.player.x + 30, kh.player.y, "null_slime");
  aggroMob.state = "aggro";
  assert.equal(kfx.onUseConsumable(kh.ctx, ITEMS.cs_mirage_vial), true);
  assert.ok((kh.player.stealthTime ?? 0) >= 2.4, "Mirage vial grants 2.5s stealth");
  assert.equal(aggroMob.state, "patrol", "Mirage vial drops enemy aggro");

  // 4e. Fate Die reroll at Forge
  const forge = new ForgeSystem();
  kh.inv.addItem("cs_fate_die", 1, 0);
  const bladeUid = kh.inv.equipment.weapon!.uid;
  const rerollRes = forge.rerollSubstatsWithFateDie(bladeUid, kh.inv);
  assert.equal(rerollRes.ok, true, "Fate Die rerolls equipment substats at Forge");
  assert.equal(kh.inv.countItem("cs_fate_die"), 0, "Fate Die is consumed on reroll");
  assert.ok(Object.keys(kh.inv.equipment.weapon!.bonusStats ?? {}).length >= 2, "Reroll populates fresh bonusStats");

  // 5. Hidden Forge Recipes secrecy & unlock conditions
  const starRec = FORGE_RECIPES.find((r) => r.id === "rec_wp_starfall_blade")!;
  const aegisRec = FORGE_RECIPES.find((r) => r.id === "rec_ar_aegis_mantle")!;
  assert.ok(starRec?.isHidden && aegisRec?.isHidden, "Both Starfall Blade and Aegis Mantle recipes are isHidden");

  const secretInv = new InventorySystem();
  secretInv.resetStarterKit("prism_knight");
  secretInv.gold = 9999;
  const unlockedItems = new Set<string>();
  const unlockedRecipes = new Set<string>();
  const sfxCheck = new ItemEffectSystem();

  assert.equal(
    sfxCheck.isHiddenRecipeUnlocked(starRec, secretInv, unlockedItems, unlockedRecipes),
    false,
    "Starfall recipe stays hidden before Boss 2 kill with Vanguard sword"
  );
  assert.equal(
    forge.canCraft(starRec, secretInv, 20, false).ok,
    false,
    "Forge blocks crafting hidden Starfall recipe when locked"
  );
  assert.deepEqual(
    sfxCheck.checkBossKillHiddenUnlocks("boss_blight_root", secretInv),
    [],
    "Killing Boss 2 WITHOUT Kiếm Sứt Mẻ Vệ Binh does NOT unlock Starfall recipe"
  );
  secretInv.addItem("wp_vanguard_chipped", 1, 0);
  const unlockedByBoss2 = sfxCheck.checkBossKillHiddenUnlocks("boss_blight_root", secretInv);
  assert.deepEqual(
    unlockedByBoss2,
    ["rec_wp_starfall_blade"],
    "Killing Boss 2 WITH Kiếm Sứt Mẻ Vệ Binh unlocks Starfall recipe"
  );
  unlockedByBoss2.forEach((id) => unlockedRecipes.add(id));
  assert.equal(
    sfxCheck.isHiddenRecipeUnlocked(starRec, secretInv, unlockedItems, unlockedRecipes),
    true,
    "Starfall recipe is revealed after unlock"
  );

  // Aegis Mantle recipe stays hidden until owning BOTH ar_bloodstone_plate and ar_briar_cloak
  secretInv.addItem("ar_bloodstone_plate", 1, 0);
  assert.equal(
    sfxCheck.isHiddenRecipeUnlocked(aegisRec, secretInv, unlockedItems, unlockedRecipes),
    false,
    "Aegis Mantle recipe stays hidden with only 1 of 2 required armors"
  );
  secretInv.addItem("ar_briar_cloak", 1, 0);
  assert.equal(
    sfxCheck.isHiddenRecipeUnlocked(aegisRec, secretInv, unlockedItems, unlockedRecipes),
    true,
    "Aegis Mantle recipe unlocks once owning both Giáp Huyết Thạch & Áo Choàng Gai"
  );
});

// ============================================================================
// 18. PHASE 2: DEDICATED CO-OP SERVER, 6-CHAR ROOMS, CROSS-PLAYER REACTIONS & LOOT
// ============================================================================
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitUntil(cond: () => boolean, timeoutMs = 1500) {
  const deadline = Date.now() + timeoutMs;
  while (!cond() && Date.now() < deadline) {
    await sleep(10);
  }
}

async function runAsyncSuitesAndPrint() {
  const usernames = new Map([
    ["user-a", "Alpha"],
    ["user-b", "Beta"],
  ]);
  const capacityTokens = Array.from({ length: 51 }, (_, index) => `pixtel-test-capacity-user-${index}`);
  capacityTokens.forEach((token, index) => {
    usernames.set(`capacity-user-${index}`, `Capacity${index}`);
  });
  const relationships = new Map<string, Set<string>>();
  const chatReports: Array<{ reporterId: string; reportedUserId: string; reason: string }> = [];
  const chatMutes = new Map<string, { expiresAt: number; reason: string }>();
  const records = new Map<string, PlayerSaveRecord>();
  const idempotency = new Map<string, { save: SaveDataV2; record: PlayerSaveRecord }>();
  const userSaveKey = (userId: string, slot: number) => `${userId}:${slot}`;
  const testSave: SaveDataV2 = {
    version: 3,
    savedAt: Date.now(),
    classId: "prism_knight",
    player: {
      name: "CloudHero",
      x: 8,
      y: 12,
      hp: 100,
      level: 1,
      xp: 0,
      xpNext: 100,
      gold: 25,
      overdrive: 0,
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag: [],
    unlockedWaypoints: [],
    openedChests: [],
    quests: {},
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
  };
  records.set(userSaveKey("user-b", 1), {
    save: { ...testSave, player: { ...testSave.player, name: "PrivateBetaSave" } },
    version: 1,
    updatedAt: new Date().toISOString(),
  });
  const repository: PlayerDataRepository = {
    async getUsername(userId) {
      return usernames.get(userId) ?? null;
    },
    async getSave(userId, slot) {
      return records.get(userSaveKey(userId, slot)) ?? null;
    },
    async putSave(userId, slot, save, expectedVersion, idempotencyKey) {
      const requestKey = `${userId}:${idempotencyKey}`;
      const prior = idempotency.get(requestKey);
      if (prior) {
        if (JSON.stringify(prior.save) !== JSON.stringify(save)) {
          throw new PlayerDataError("Idempotency key reused for a different save.", 409);
        }
        return prior.record;
      }
      const key = userSaveKey(userId, slot);
      const current = records.get(key);
      if ((current?.version ?? 0) !== expectedVersion) {
        throw new PlayerDataError("Save cloud đã thay đổi trên thiết bị khác.", 409);
      }
      const record = {
        save,
        version: (current?.version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };
      records.set(key, record);
      idempotency.set(requestKey, { save, record });
      return record;
    },
    async cleanupExpiredIdempotencyKeys() {
      return 0;
    },
    async getSocialData(userId) {
      const readRelation = (relation: "friend" | "blocked") =>
        [...(relationships.get(`${userId}:${relation}`) ?? [])].flatMap((targetId) => {
          const username = usernames.get(targetId);
          return username ? [{ userId: targetId, username }] : [];
        });
      return { friends: readRelation("friend"), blocked: readRelation("blocked") };
    },
    async setSocialRelationship(userId, username, relation, enabled) {
      const target = [...usernames.entries()]
        .find(([, candidate]) => candidate.toLowerCase() === username.toLowerCase());
      if (!target) throw new PlayerDataError("Không tìm thấy người chơi.", 404);
      if (target[0] === userId) throw new PlayerDataError("Không thể thao tác với chính mình.", 400);
      const key = `${userId}:${relation}`;
      const related = relationships.get(key) ?? new Set<string>();
      if (enabled) related.add(target[0]);
      else related.delete(target[0]);
      relationships.set(key, related);
      return { userId: target[0], username: target[1] };
    },
    async createChatReport(reporterId, username, reason) {
      const target = [...usernames.entries()]
        .find(([, candidate]) => candidate.toLowerCase() === username.toLowerCase());
      if (!target) throw new PlayerDataError("Không tìm thấy người chơi.", 404);
      chatReports.push({ reporterId, reportedUserId: target[0], reason });
    },
    async getActiveChatMute(userId) {
      const mute = chatMutes.get(userId);
      return mute && mute.expiresAt > Date.now() ? mute : null;
    },
    async setChatMute(username, expiresAt, reason) {
      const target = [...usernames.entries()]
        .find(([, candidate]) => candidate.toLowerCase() === username.toLowerCase());
      if (!target) throw new PlayerDataError("Không tìm thấy người chơi.", 404);
      chatMutes.set(target[0], { expiresAt, reason });
      return { userId: target[0], username: target[1] };
    },
  };
  const tokenUsers = new Map([
    ["pixtel-test-access-token-user-a", "user-a"],
    ["pixtel-test-access-token-user-b", "user-b"],
    ["pixtel-test-access-token-race", "user-a"],
  ]);
  capacityTokens.forEach((token, index) => tokenUsers.set(token, `capacity-user-${index}`));
  const srv = await startCoopServer(0, "127.0.0.1", {
    repository,
    accountVerifier: {
      async getUserId(token) {
        if (token === "pixtel-test-access-token-race") await sleep(20);
        return tokenUsers.get(token) ?? null;
      },
    },
    allowedOrigins: ["https://game.example"],
    maintenanceToken: "test-maintenance-token-for-chat",
  });
  let cloudRecord = { save: null as SaveDataV2 | null, version: 0, updatedAt: null as string | null };
  const cloudWriteKeys: string[] = [];
  let failCloudWrite = false;
  const cloudProvider: CloudSaveProvider = {
    async fetchSave() {
      return cloudRecord;
    },
    async putSave(save, expectedVersion, idempotencyKey) {
      cloudWriteKeys.push(idempotencyKey);
      if (failCloudWrite) {
        failCloudWrite = false;
        throw Object.assign(new Error("network unavailable"), { status: 503 });
      }
      if (expectedVersion !== cloudRecord.version) {
        throw Object.assign(new Error("save conflict"), { status: 409 });
      }
      cloudRecord = { save, version: expectedVersion + 1, updatedAt: new Date().toISOString() };
      return cloudRecord;
    },
    async importLocalSave(save, expectedVersion, idempotencyKey) {
      return this.putSave(save, expectedVersion, idempotencyKey);
    },
  };
  const cloudStore = new SaveSystem();
  cloudStore.setAccountScope("cloud-player");
  localStorage.removeItem("pixtel_save_cloud-player");
  cloudStore.setCloudProvider(cloudProvider);
  assert.equal(await cloudStore.restoreCloudSave(), "empty", "New account without local/cloud save starts empty");
  assert.equal(cloudStore.save(testSave), true, "Account saves remain locally available during cloud sync");
  failCloudWrite = true;
  await assert.rejects(cloudStore.flushCloudSave(), /network unavailable/);
  const retryKey = cloudWriteKeys[0];
  assert.equal(cloudStore.cloudSyncStatus, "offline", "Cloud outage is exposed as an offline sync state");
  await cloudStore.flushCloudSave();
  assert.equal(cloudWriteKeys[1], retryKey, "Save retries reuse the same idempotency key");
  assert.equal(cloudStore.cloudSyncStatus, "saved");

  const importStore = new SaveSystem();
  importStore.setAccountScope("import-player");
  localStorage.removeItem("pixtel_save_import-player");
  cloudRecord = { save: null, version: 0, updatedAt: null };
  importStore.setCloudProvider(cloudProvider);
  assert.equal(importStore.save(testSave), true);
  assert.equal(await importStore.restoreCloudSave(), "local-needs-import");
  failCloudWrite = true;
  await assert.rejects(importStore.importLocalSave(), /network unavailable/);
  const importRetryKey = cloudWriteKeys[2];
  await importStore.importLocalSave();
  assert.equal(cloudWriteKeys[3], importRetryKey, "Manual import retries reuse the same idempotency key");
  assert.equal(cloudRecord.version, 1, "Manual local import writes once to cloud after a retry");

  let reconnectAttempts = 0;
  const reconnectStatuses: string[] = [];
  const reconnectClient = new CoopClient(
    {
      onStatusChange: (status, detail = "") => reconnectStatuses.push(`${status}:${detail}`),
      onPacket: () => {},
      onPeerJoined: () => {},
      onPeerLeft: () => {},
    },
    () => {
      reconnectAttempts += 1;
      const attempt = reconnectAttempts;
      const socket: WebSocketLike = {
        readyState: 0,
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
        send(data) {
          const hello = JSON.parse(data) as { roomCode: string };
          queueMicrotask(() => socket.onmessage?.({
            data: JSON.stringify({
              op: "room_ready",
              roomCode: hello.roomCode,
              clientId: "test-client",
              isHost: true,
              hostId: "test-client",
              memberCount: 1,
            }),
          }));
        },
        close() {
          socket.readyState = 3;
          socket.onclose?.({});
        },
      };
      queueMicrotask(() => {
        if (attempt === 1) {
          socket.onerror?.({});
          socket.onclose?.({});
        } else {
          socket.readyState = 1;
          socket.onopen?.({});
        }
      });
      return socket;
    }
  );
  await reconnectClient.hostRoom({ mode: "ws" });
  assert.equal(reconnectAttempts, 2, "Dedicated client retries after a failed connection");
  assert.ok(
    reconnectStatuses.some((status) => status.includes("Đang đánh thức máy chủ")),
    "Reconnect state explains that the server may be waking"
  );
  reconnectClient.disconnect();

  let gatewayReconnectAttempts = 0;
  const gatewayReconnectStatuses: string[] = [];
  const gatewayReconnectClient = new GameGatewayClient(
    {
      onStatus: (status, detail) => gatewayReconnectStatuses.push(`${status}:${detail}`),
      onReady: () => {},
      onPresence: () => {},
      onChat: () => {},
      onError: () => {},
    },
    () => {
      gatewayReconnectAttempts += 1;
      const attempt = gatewayReconnectAttempts;
      let socket: WebSocketLike;
      socket = {
        readyState: 0,
        onopen: null,
        onmessage: null,
        onerror: null,
        onclose: null,
        send() {
          queueMicrotask(() => socket.onmessage?.({
            data: JSON.stringify({
              op: "gateway_ready",
              protocolVersion: WS_PROTOCOL_VERSION,
              server: {
                id: "aethel-1",
                name: "Aethel-1 · Khởi Nguyên",
                capacity: 50,
                onlinePlayers: 1,
                status: "available",
              },
              mapId: "town",
              instanceId: "town:1",
              players: [],
              messages: [],
            }),
          }));
        },
        close() {
          socket.readyState = 3;
          socket.onclose?.({});
        },
      };
      queueMicrotask(() => {
        if (attempt === 1) {
          socket.onerror?.({});
          socket.onclose?.({});
        } else {
          socket.readyState = 1;
          socket.onopen?.({});
        }
      });
      return socket;
    }
  );
  assert.equal(gatewayReconnectClient.sendChat("world", "Before connection"), false);
  await gatewayReconnectClient.connect("aethel-1", "town", "pixtel-test-access-token-user-a");
  assert.equal(gatewayReconnectAttempts, 2, "Gateway reconnects after a server wake-up failure");
  assert.equal(gatewayReconnectClient.status, "connected");
  assert.ok(
    gatewayReconnectStatuses.some((status) => status.includes("Đang đánh thức máy chủ")),
    "Gateway reconnect state explains the expected server wake-up delay"
  );
  assert.equal(gatewayReconnectClient.sendChat("world", "After connection"), true);
  gatewayReconnectClient.disconnect();

  const wsUrl = `ws://127.0.0.1:${srv.port}`;
  const connectGatewayTestPeer = async () => {
    const socket = new WebSocket(wsUrl);
    const messages: WsServerToClientMsg[] = [];
    socket.on("message", (data) => {
      try {
        messages.push(JSON.parse(data.toString()) as WsServerToClientMsg);
      } catch {
        // Ignore malformed test-server packets.
      }
    });
    await new Promise<void>((resolve, reject) => {
      socket.once("open", resolve);
      socket.once("error", reject);
    });
    return { socket, messages };
  };
  try {
    const apiBase = `http://127.0.0.1:${srv.port}`;
    const healthRes = await fetch(`${apiBase}/healthz`);
    assert.equal(healthRes.status, 200, "Database-free /healthz returns HTTP 200");
    const healthJson = (await healthRes.json()) as { status: string; version: string };
    assert.equal(healthJson.status, "ok");
    assert.equal(healthJson.version, "2.0.0");
    const statusJson = (await (await fetch(`${apiBase}/status`)).json()) as {
      onlinePlayers: number;
      activeRooms: number;
    };
    assert.equal(statusJson.onlinePlayers, 0, "/status reports online player count");
    assert.equal(statusJson.activeRooms, 0, "/status reports active room count");

    const headersA = { Authorization: "Bearer pixtel-test-access-token-user-a" };
    const headersB = { Authorization: "Bearer pixtel-test-access-token-user-b" };
    assert.equal((await fetch(`${apiBase}/api/me`)).status, 401, "API rejects missing Supabase access token");
    const meResponse = await fetch(`${apiBase}/api/me`, { headers: headersA });
    assert.equal(meResponse.status, 200, "Valid Supabase access token resolves the profile");
    assert.deepEqual(await meResponse.json(), { id: "user-a", username: "Alpha" });

    const emptySocial = await fetch(`${apiBase}/api/social`, { headers: headersA });
    assert.deepEqual(await emptySocial.json(), { friends: [], blocked: [] });
    const friendResponse = await fetch(`${apiBase}/api/social`, {
      method: "POST",
      headers: { ...headersA, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "friend_add", username: "Beta" }),
    });
    assert.equal(friendResponse.status, 200, "Players can add a friend through the authenticated API");
    const friendLists = await friendResponse.json() as { friends: Array<{ username: string }>; blocked: unknown[] };
    assert.deepEqual(friendLists.friends.map((contact) => contact.username), ["Beta"]);
    assert.equal(
      (await fetch(`${apiBase}/api/social`)).status,
      401,
      "Social lists require an authenticated account"
    );
    const reportResponse = await fetch(`${apiBase}/api/chat/report`, {
      method: "POST",
      headers: { ...headersA, "Content-Type": "application/json" },
      body: JSON.stringify({ username: "Beta", reason: "Spam in world chat" }),
    });
    assert.equal(reportResponse.status, 201, "Players can submit a moderation report");
    assert.equal(chatReports.length, 1, "The repository stores the reported account and reason");

    const serverListResponse = await fetch(`${apiBase}/api/servers`);
    assert.equal(serverListResponse.status, 200, "Gateway server catalog is available");
    const initialServers = (await serverListResponse.json()) as {
      protocolVersion: number;
      servers: Array<{ id: string; name: string; capacity: number; onlinePlayers: number; status: string }>;
    };
    assert.equal(initialServers.protocolVersion, WS_PROTOCOL_VERSION);
    assert.deepEqual(
      initialServers.servers.map(({ id, name, capacity }) => ({ id, name, capacity })),
      GAME_SERVERS.map(({ id, name, capacity }) => ({ id, name, capacity })),
      "Server list API exposes the configured names and capacities"
    );
    assert.deepEqual(
      initialServers.servers.map((server) => server.id),
      ["aethel-1", "aethel-2", "aethel-3", "aethel-4", "aethel-5"]
    );
    assert.deepEqual(
      initialServers.servers.map((server) => server.name),
      [
        "Aethel-1 · Khởi Nguyên",
        "Aethel-2 · Thạch Anh",
        "Aethel-3 · Hổ Phách",
        "Aethel-4 · Vô Sắc",
        "Aethel-5 · Tinh Vân",
      ]
    );
    assert.ok(initialServers.servers.every((server) => server.capacity === 50));
    assert.ok(initialServers.servers.every((server) => server.onlinePlayers === 0));

    const invalidProtocolPeer = await connectGatewayTestPeer();
    invalidProtocolPeer.socket.send(JSON.stringify({
      op: "gateway_join",
      protocolVersion: WS_PROTOCOL_VERSION + 1,
      accessToken: "pixtel-test-access-token-user-a",
      serverId: "aethel-1",
      mapId: "town",
    }));
    await waitUntil(() => invalidProtocolPeer.messages.some((message) => message.op === "gateway_error"));
    assert.ok(
      invalidProtocolPeer.messages.some((message) => message.op === "gateway_error" && message.message.includes("version")),
      "Gateway rejects incompatible protocol versions"
    );
    invalidProtocolPeer.socket.close();

    const invalidTokenPeer = await connectGatewayTestPeer();
    invalidTokenPeer.socket.send(JSON.stringify({
      op: "gateway_join",
      protocolVersion: WS_PROTOCOL_VERSION,
      accessToken: "invalid-access-token-for-test",
      serverId: "aethel-1",
      mapId: "town",
    }));
    await waitUntil(() => invalidTokenPeer.messages.some((message) => message.op === "gateway_error"));
    assert.ok(
      invalidTokenPeer.messages.some((message) => message.op === "gateway_error" && message.message.includes("Phiên đăng nhập")),
      "Gateway rejects invalid Supabase sessions"
    );
    invalidTokenPeer.socket.close();

    const racePeerA = await connectGatewayTestPeer();
    const racePeerB = await connectGatewayTestPeer();
    const raceJoin = JSON.stringify({
      op: "gateway_join",
      protocolVersion: WS_PROTOCOL_VERSION,
      accessToken: "pixtel-test-access-token-race",
      serverId: "aethel-1",
      mapId: "town",
    });
    racePeerA.socket.send(raceJoin);
    racePeerB.socket.send(raceJoin);
    await waitUntil(() =>
      racePeerA.messages.some((message) => message.op === "gateway_ready" || message.op === "gateway_error") &&
      racePeerB.messages.some((message) => message.op === "gateway_ready" || message.op === "gateway_error")
    );
    const raceReadyCount = [racePeerA, racePeerB].filter((peer) =>
      peer.messages.some((message) => message.op === "gateway_ready")
    ).length;
    assert.equal(raceReadyCount, 1, "Concurrent Gateway joins reserve one session per account");
    racePeerA.socket.close();
    racePeerB.socket.close();
    await sleep(50);

    const gatewayA = await connectGatewayTestPeer();
    const gatewayB = await connectGatewayTestPeer();
    const joinGateway = (peer: typeof gatewayA, accessToken: string, mapId: string) => {
      peer.socket.send(JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken,
        serverId: "aethel-1",
        mapId,
      }));
    };
    joinGateway(gatewayA, "pixtel-test-access-token-user-a", "town");
    joinGateway(gatewayB, "pixtel-test-access-token-user-b", "town");
    await waitUntil(() =>
      gatewayA.messages.some((message) => message.op === "gateway_ready") &&
      gatewayB.messages.some((message) => message.op === "gateway_ready")
    );
    const gatewayReadyB = gatewayB.messages.find((message) => message.op === "gateway_ready");
    assert.ok(gatewayReadyB?.op === "gateway_ready" && gatewayReadyB.players.length === 0);
    const gatewayReadyA = gatewayA.messages.find((message) => message.op === "gateway_ready");
    assert.ok(gatewayReadyA?.op === "gateway_ready");
    assert.equal(gatewayReadyA.instanceId, gatewayReadyB.instanceId, "Players join the same available map instance");
    const onlineFriends = await (await fetch(`${apiBase}/api/social`, { headers: headersA })).json() as {
      friends: Array<{ username: string; online: boolean }>;
    };
    assert.deepEqual(onlineFriends.friends, [{ userId: "user-b", username: "Beta", online: true }]);

    const testPlayerSnapshot: PlayerNetSnapshot = {
      id: "client-spoofed-id",
      name: "ClientSpoofedName",
      isHost: true,
      classId: "prism_knight",
      level: 5,
      hp: 100,
      maxHp: 100,
      x: 80,
      y: 80,
      facing: 1,
      facingDir: "down",
      aimAngle: 0,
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
    gatewayA.socket.send(JSON.stringify({
      op: "gateway_presence",
      mapId: "town",
      player: testPlayerSnapshot,
    }));
    await waitUntil(() => gatewayB.messages.some(
      (message) => message.op === "gateway_presence" && message.action === "upsert"
    ));
    const presenceFromA = gatewayB.messages.find(
      (message) => message.op === "gateway_presence" && message.action === "upsert"
    );
    assert.ok(presenceFromA?.op === "gateway_presence" && presenceFromA.action === "upsert");
    assert.equal(presenceFromA.player.id, "user-a", "Gateway presence uses the authenticated account ID");
    assert.equal(presenceFromA.player.name, "Alpha", "Gateway presence uses the verified account name");
    assert.equal(presenceFromA.instanceId, gatewayReadyA.instanceId);

    gatewayB.socket.send(JSON.stringify({ op: "gateway_select_map", mapId: "beach" }));
    await waitUntil(() => gatewayB.messages.some(
      (message) => message.op === "gateway_map" && message.mapId === "beach"
    ));
    const expansionMap = gatewayB.messages.find(
      (message) => message.op === "gateway_map" && message.mapId === "beach"
    );
    assert.ok(expansionMap?.op === "gateway_map");
    assert.match(expansionMap.instanceId, /^beach:\d+$/);
    gatewayB.socket.send(JSON.stringify({ op: "gateway_select_map", mapId: "invalid-map-id" }));
    gatewayB.socket.send(JSON.stringify({
      op: "gateway_presence",
      mapId: "invalid-map-id",
      player: testPlayerSnapshot,
    }));
    await sleep(100);
    assert.equal(
      gatewayA.messages.some((message) =>
        message.op === "gateway_presence" && message.action === "upsert" && message.player.id === "user-b"
      ),
      false,
      "Unknown map IDs cannot create public presence"
    );

    gatewayA.socket.send(JSON.stringify({
      op: "gateway_chat",
      channel: "area",
      text: "Town only <script>alert(1)</script>",
    }));
    await sleep(100);
    assert.equal(
      gatewayB.messages.some((message) => message.op === "gateway_chat" && message.message.channel === "area"),
      false,
      "Area chat is isolated by map"
    );

    await sleep(1_000);
    const blockResponse = await fetch(`${apiBase}/api/social`, {
      method: "POST",
      headers: { ...headersA, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "block", username: "Beta" }),
    });
    assert.equal(blockResponse.status, 200);
    gatewayA.socket.send(JSON.stringify({
      op: "gateway_chat",
      channel: "whisper",
      recipientName: "Beta",
      text: "Hello <b>Beta</b>",
    }));
    await waitUntil(() => gatewayA.messages.some(
      (message) => message.op === "gateway_error" && message.message.includes("đã bị chặn")
    ));
    assert.equal(
      gatewayB.messages.some((message) => message.op === "gateway_chat" && message.message.channel === "whisper"),
      false,
      "Server-side blocks prevent whisper delivery"
    );
    await sleep(1_000);
    const unblockResponse = await fetch(`${apiBase}/api/social`, {
      method: "POST",
      headers: { ...headersA, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "unblock", username: "Beta" }),
    });
    assert.equal(unblockResponse.status, 200);
    gatewayA.socket.send(JSON.stringify({
      op: "gateway_chat",
      channel: "whisper",
      recipientName: "Beta",
      text: "Hello <b>Beta</b>",
    }));
    await waitUntil(() => gatewayB.messages.some(
      (message) => message.op === "gateway_chat" && message.message.channel === "whisper"
    ));
    const whisper = gatewayB.messages.find(
      (message) => message.op === "gateway_chat" && message.message.channel === "whisper"
    );
    assert.ok(whisper?.op === "gateway_chat");
    assert.equal(whisper.message.text, "Hello Beta", "Chat text is sanitized before delivery");
    assert.equal(whisper.message.senderName, "Alpha", "Whisper sender identity is server-authoritative");

    await sleep(1_000);
    gatewayA.socket.send(JSON.stringify({
      op: "gateway_chat",
      channel: "world",
      text: "Hello world",
    }));
    await waitUntil(() => gatewayB.messages.some(
      (message) => message.op === "gateway_chat" && message.message.channel === "world"
    ));
    assert.ok(
      gatewayB.messages.some((message) => message.op === "gateway_chat" && message.message.channel === "world"),
      "World chat reaches other users on the same server"
    );
    const onlineServers = (await (await fetch(`${apiBase}/api/servers`)).json()) as {
      servers: Array<{ id: string; onlinePlayers: number }>;
    };
    assert.equal(
      onlineServers.servers.find((server) => server.id === "aethel-1")?.onlinePlayers,
      2,
      "Server catalog reports connected Gateway players"
    );
    const muteResponse = await fetch(`${apiBase}/api/internal/chat/mutes`, {
      method: "POST",
      headers: {
        Authorization: "Bearer test-maintenance-token-for-chat",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ username: "Beta", durationSeconds: 30, reason: "Spam test" }),
    });
    assert.equal(muteResponse.status, 200, "Moderators can apply a timed mute with the maintenance token");
    gatewayB.socket.send(JSON.stringify({
      op: "gateway_chat",
      channel: "world",
      text: "Muted message",
    }));
    await waitUntil(() => gatewayB.messages.some(
      (message) => message.op === "gateway_error" && message.message.includes("tạm khóa")
    ));
    assert.equal(
      gatewayA.messages.some((message) => message.op === "gateway_chat" && message.message.text === "Muted message"),
      false,
      "A muted account cannot publish chat"
    );
    gatewayA.socket.close();
    gatewayB.socket.close();
    await sleep(30);

    const capacityPeers = await Promise.all(
      capacityTokens.slice(0, 50).map(() => connectGatewayTestPeer())
    );
    capacityPeers.forEach((peer, index) => {
      peer.socket.send(JSON.stringify({
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: capacityTokens[index],
        serverId: "aethel-1",
        mapId: "town",
      }));
    });
    await waitUntil(
      () => capacityPeers.every((peer) => peer.messages.some(
        (message) => message.op === "gateway_ready" || message.op === "gateway_error"
      )),
      5000
    );
    const acceptedCapacityPeers = capacityPeers.filter((peer) =>
      peer.messages.some((message) => message.op === "gateway_ready")
    );
    assert.equal(acceptedCapacityPeers.length, 50, "A server accepts at most its configured 50 players");
    const capacityInstances = new Map<string, typeof acceptedCapacityPeers>();
    for (const candidate of acceptedCapacityPeers) {
      const ready = candidate.messages.find((message) => message.op === "gateway_ready");
      assert.ok(ready?.op === "gateway_ready");
      const members = capacityInstances.get(ready.instanceId) ?? [];
      members.push(candidate);
      capacityInstances.set(ready.instanceId, members);
    }
    assert.ok(capacityInstances.size >= 3, "Crowded maps split into additional instances");
    assert.ok(
      Array.from(capacityInstances.values()).every((members) => members.length <= 20),
      "A map instance does not exceed its 20-player limit"
    );
    const sameInstance = Array.from(capacityInstances.values()).find((members) => members.length >= 2);
    assert.ok(sameInstance);
    const sameInstanceSender = sameInstance[0];
    const sameInstanceReceiver = sameInstance[1];
    const isolatedInstancePeer = acceptedCapacityPeers.find((candidate) => {
      const ready = candidate.messages.find((message) => message.op === "gateway_ready");
      const senderReady = sameInstanceSender.messages.find((message) => message.op === "gateway_ready");
      return ready?.op === "gateway_ready" && senderReady?.op === "gateway_ready" &&
        ready.instanceId !== senderReady.instanceId;
    });
    assert.ok(isolatedInstancePeer);
    sameInstanceSender.socket.send(JSON.stringify({
      op: "gateway_presence",
      mapId: "town",
      player: testPlayerSnapshot,
    }));
    await waitUntil(() => sameInstanceReceiver.messages.some(
      (message) => message.op === "gateway_presence" && message.action === "upsert"
    ));
    assert.equal(
      isolatedInstancePeer.messages.some((message) =>
        message.op === "gateway_presence" && message.action === "upsert"
      ),
      false,
      "Presence does not leak between same-map instances"
    );
    sameInstanceSender.socket.send(JSON.stringify({
      op: "gateway_chat",
      channel: "area",
      text: "Instance-scoped area message",
    }));
    await waitUntil(() => sameInstanceReceiver.messages.some(
      (message) => message.op === "gateway_chat" && message.message.text === "Instance-scoped area message"
    ));
    assert.equal(
      isolatedInstancePeer.messages.some((message) =>
        message.op === "gateway_chat" && message.message.text === "Instance-scoped area message"
      ),
      false,
      "Area chat does not leak between same-map instances"
    );
    const fullServer = (await (await fetch(`${apiBase}/api/servers`)).json() as {
      servers: Array<{ id: string; onlinePlayers: number; status: string }>;
    }).servers.find((server) => server.id === "aethel-1");
    assert.equal(fullServer?.onlinePlayers, 50, "Server catalog reports all 50 online players");
    assert.equal(fullServer?.status, "full", "Server catalog marks a 50-player server as full");

    const overflowPeer = await connectGatewayTestPeer();
    overflowPeer.socket.send(JSON.stringify({
      op: "gateway_join",
      protocolVersion: WS_PROTOCOL_VERSION,
      accessToken: capacityTokens[50],
      serverId: "aethel-1",
      mapId: "town",
    }));
    await waitUntil(() => overflowPeer.messages.some((message) => message.op === "gateway_error"));
    assert.ok(
      overflowPeer.messages.some((message) => message.op === "gateway_error" && message.message.includes("đầy")),
      "Gateway rejects the 51st player"
    );
    overflowPeer.socket.close();
    capacityPeers.forEach((peer) => peer.socket.close());

    const importKey = "11111111-1111-4111-8111-111111111111";
    const importOptions = {
      method: "POST",
      headers: {
        ...headersA,
        "Content-Type": "application/json",
        "Idempotency-Key": importKey,
      },
      body: JSON.stringify({ save: testSave, expectedVersion: 0 }),
    };
    const importResponse = await fetch(`${apiBase}/api/save/import-local`, importOptions);
    assert.equal(importResponse.status, 201, "Local save imports into an empty cloud character");
    const imported = (await importResponse.json()) as { save: SaveDataV2; version: number };
    assert.equal(imported.version, 1, "Imported save starts at version 1");
    assert.equal(imported.save.version, 3, "Imported legacy save is normalized to SaveDataV3");
    const duplicateImport = await fetch(`${apiBase}/api/save/import-local`, importOptions);
    assert.equal(duplicateImport.status, 201, "Retrying the same import is idempotent");
    assert.equal(((await duplicateImport.json()) as { version: number }).version, 1);

    const writeKey = "22222222-2222-4222-8222-222222222222";
    const writeOptions = {
      method: "PUT",
      headers: { ...headersA, "Content-Type": "application/json", "Idempotency-Key": writeKey },
      body: JSON.stringify({
        save: { ...testSave, player: { ...testSave.player, gold: 40 } },
        expectedVersion: 1,
      }),
    };
    const saveResponse = await fetch(`${apiBase}/api/save?slot=1`, writeOptions);
    assert.equal(saveResponse.status, 200, "Save update accepts the expected version");
    assert.equal(((await saveResponse.json()) as { version: number }).version, 2);
    const duplicateWrite = await fetch(`${apiBase}/api/save?slot=1`, writeOptions);
    assert.equal(((await duplicateWrite.json()) as { version: number }).version, 2, "Retry does not duplicate a write");
    const staleWrite = await fetch(`${apiBase}/api/save?slot=1`, {
      ...writeOptions,
      headers: {
        ...writeOptions.headers,
        "Idempotency-Key": "33333333-3333-4333-8333-333333333333",
      },
      body: JSON.stringify({ save: testSave, expectedVersion: 1 }),
    });
    assert.equal(staleWrite.status, 409, "Stale save version is reported as a conflict");

    const privateSaveResponse = await fetch(`${apiBase}/api/save?slot=1`, { headers: headersA });
    const privateSave = (await privateSaveResponse.json()) as { save: SaveDataV2; version: number };
    assert.equal(privateSave.version, 2);
    assert.equal(privateSave.save.player.name, "CloudHero", "A can only read A's save");
    const isolatedUserResponse = await fetch(`${apiBase}/api/save?slot=1`, { headers: headersB });
    assert.equal(
      ((await isolatedUserResponse.json()) as { save: SaveDataV2 }).save.player.name,
      "PrivateBetaSave",
      "B receives only B's save"
    );
    assert.equal(
      (await fetch(`${apiBase}/api/save?slot=2`, { headers: headersA })).status,
      400,
      "Character slots are bounded by server configuration"
    );
    assert.equal(
      (await fetch(`${apiBase}/api/me`, {
        headers: { ...headersA, Origin: "https://not-allowed.example" },
      })).status,
      403,
      "Unlisted browser origins are rejected"
    );
    assert.equal(
      (await fetch(`${apiBase}/api/auth/register`, { headers: headersA })).status,
      404,
      "The server no longer implements custom password authentication"
    );

    const partyChatMessages: Array<{ senderName: string; text: string }> = [];
    const uiStub = {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
      onPartyChat: (message: { senderName: string; text: string }) => partyChatMessages.push(message),
    };
    const wsFactory = (url: string) => new WebSocket(url) as unknown as WebSocketLike;

    const hostGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, uiStub, wsFactory);
    const guestGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, uiStub, wsFactory);

    hostGame.coop.playerName = "HostMage";
    guestGame.coop.playerName = "GuestKnight";

    hostGame.startNewGame("chroma_mage", false);
    guestGame.startNewGame("prism_knight", false);

    // Equip a +5 Void-infused weapon on Guest Knight to verify live Paper-Doll network sync
    guestGame.inv.addItem("wpn_prism_halberd", 1, 5);
    const guestWpn = guestGame.inv.bag.find((b) => b.defId === "wpn_prism_halberd")!;
    guestWpn.infusedElement = "void";
    guestGame.inv.equipFromBag(guestWpn.uid, "prism_knight");
    guestGame.recalcPlayerStats(false);

    // 2. Host creates 6-char Room & Guest joins via Room Code
    const roomCode = await hostGame.hostCoopSession({ mode: "ws", wsUrl });
    assert.equal(roomCode.length, 6, "Generated Room Code is 6 characters");
    assert.ok(hostGame.coop.getInviteUrl().includes(`room=${roomCode}`), "Shareable Invite URL embeds ?room=CODE");

    const joinedCode = await guestGame.joinCoopSession(roomCode, { mode: "ws", wsUrl });
    assert.equal(joinedCode, roomCode, "Guest joins exact 6-char Room Code");

    await waitUntil(() => hostGame.remotePlayers.size === 1 && guestGame.remotePlayers.size === 1);
    hostGame.tickNetwork(0.1);
    guestGame.tickNetwork(0.1);
    await sleep(20);
    guestGame.coop.send({
      type: "chat_message",
      channel: "party",
      senderName: "SpoofedSender",
      text: "Hello <b>party</b>",
      sentAt: 0,
    });
    await waitUntil(() => partyChatMessages.length > 0);
    assert.equal(partyChatMessages[0]?.senderName, "GuestKnight", "Dedicated party chat uses the room member name");
    assert.equal(partyChatMessages[0]?.text, "Hello party", "Dedicated party chat is sanitized by the server");

    assert.equal(hostGame.remotePlayers.size, 1, "Host sees Guest in remotePlayers");
    assert.equal(guestGame.remotePlayers.size, 1, "Guest sees Host in remotePlayers");

    const hostSeesGuest = hostGame.remotePlayers.get(guestGame.coop.localId)!;
    assert.equal(hostSeesGuest.snap.name, "GuestKnight");
    assert.equal(hostSeesGuest.snap.classId, "prism_knight");
    assert.equal(
      hostSeesGuest.cachedEquip.weapon?.infusedElement,
      "void",
      "Host reconstructs Guest's +5 Void-infused weapon on 5-slot Paper-Doll"
    );

    // A nearby host can revive a downed guest; the host rejects remote revive requests outside the rescue radius.
    guestGame.player.downed = true;
    guestGame.player.hp = 0;
    guestGame.downedTimer = 20;
    guestGame.tickNetwork(0.1);
    await waitUntil(() => hostGame.remotePlayers.get(guestGame.coop.localId)?.snap.downed === true);
    hostGame.player.x = guestGame.player.x + 12;
    hostGame.player.y = guestGame.player.y;
    hostGame.interactNearest();
    await waitUntil(() => guestGame.player.downed === false);
    assert.ok(
      guestGame.player.hp >= Math.floor(guestGame.player.maxHp * 0.34),
      "A valid rescue restores the downed player to approximately 35% HP"
    );
    guestGame.player.downed = true;
    guestGame.player.hp = 0;
    guestGame.downedTimer = 20;
    guestGame.tickNetwork(0.1);
    await waitUntil(() => hostGame.remotePlayers.get(guestGame.coop.localId)?.snap.downed === true);
    hostGame.interactNearest();
    assert.equal(guestGame.player.downed, true, "The same reviver cannot bypass the 60-second cooldown");
    hostGame.time += 60;
    hostGame.interactNearest();
    await waitUntil(() => guestGame.player.downed === false);

    hostGame.player.downed = true;
    hostGame.player.hp = 0;
    hostGame.downedTimer = 20;
    guestGame.player.x = hostGame.player.x + 120;
    guestGame.player.y = hostGame.player.y;
    guestGame.tickNetwork(0.1);
    await waitUntil(() => hostGame.remotePlayers.get(guestGame.coop.localId)?.snap.x === guestGame.player.x);
    guestGame.coop.send({ type: "revive_request", targetId: hostGame.coop.localId });
    await sleep(30);
    assert.equal(hostGame.player.downed, true, "Host rejects a revive request from outside the rescue radius");
    guestGame.player.x = hostGame.player.x + 12;
    guestGame.tickNetwork(0.1);
    await waitUntil(() => hostGame.remotePlayers.get(guestGame.coop.localId)?.snap.x === guestGame.player.x);
    guestGame.coop.send({ type: "revive_request", targetId: hostGame.coop.localId });
    await waitUntil(() => hostGame.player.downed === false);
    assert.ok(hostGame.player.hp >= Math.floor(hostGame.player.maxHp * 0.34));

    // 3. Multi-Player Enemy Aggro Priority (Prism Knight Shield Guard draws aggro!)
    hostGame.spawner.enemies.length = 0;
    guestGame.spawner.enemies.length = 0;
    hostGame.player.x = 50 * TILE_SIZE;
    hostGame.player.y = 50 * TILE_SIZE;
    guestGame.player.x = 50 * TILE_SIZE;
    guestGame.player.y = 50 * TILE_SIZE + 120;
    guestGame.player.shieldTime = 3.0; // Active Prism Shield Guard (-40px threat bonus!)

    guestGame.tickNetwork(0.1);
    await waitUntil(() => Boolean(hostGame.remotePlayers.get(guestGame.coop.localId)?.snap.shieldGuard));

    // Spawn shared enemy equidistant (60px) between Host (y=800) and Guest (y=920) -> at y=860
    const sharedMob = spawnDummyEnemy(hostGame.spawner, 50 * TILE_SIZE, 50 * TILE_SIZE + 60, "ash_hopper");
    sharedMob.hp = 1200;
    sharedMob.maxHp = 1200;
    sharedMob.aiTimer = 99;
    const mobStartY = sharedMob.y;
    hostGame.step(0.1);
    assert.ok(sharedMob.y > mobStartY, "Enemy chases toward Shield-Guarding Prism Knight teammate due to tank threat priority");

    const coOpLowMob = spawnDummyEnemy(hostGame.spawner, 54 * TILE_SIZE, 50 * TILE_SIZE, "ash_hopper");
    coOpLowMob.hp = 10000;
    coOpLowMob.maxHp = 10000;
    hostGame.tickNetwork(0.5);
    await waitUntil(() => guestGame.spawner.enemies.some((enemy) => enemy.uid === coOpLowMob.uid));
    guestGame.player.level = 1;
    guestGame.tickNetwork(0.2);
    await waitUntil(() => hostGame.remotePlayers.get(guestGame.coop.localId)?.snap.level === 1);
    const guestLowMob = guestGame.spawner.enemies.find((enemy) => enemy.uid === coOpLowMob.uid)!;
    guestGame.combat.damageEnemy(
      (guestGame as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext(),
      guestLowMob,
      100,
      false
    );
    await waitUntil(() => coOpLowMob.hp < 10000);
    const underleveledDamage = 10000 - coOpLowMob.hp;

    const coOpHighMob = spawnDummyEnemy(hostGame.spawner, 56 * TILE_SIZE, 50 * TILE_SIZE, "ash_hopper");
    coOpHighMob.hp = 10000;
    coOpHighMob.maxHp = 10000;
    hostGame.tickNetwork(0.5);
    await waitUntil(() => guestGame.spawner.enemies.some((enemy) => enemy.uid === coOpHighMob.uid));
    guestGame.player.level = 19;
    guestGame.tickNetwork(0.2);
    await waitUntil(() => hostGame.remotePlayers.get(guestGame.coop.localId)?.snap.level === 19);
    const guestHighMob = guestGame.spawner.enemies.find((enemy) => enemy.uid === coOpHighMob.uid)!;
    guestGame.combat.damageEnemy(
      (guestGame as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext(),
      guestHighMob,
      100,
      false
    );
    await waitUntil(() => coOpHighMob.hp < 10000);
    assert.ok(
      10000 - coOpHighMob.hp < underleveledDamage * 0.35,
      "Host applies overlevel damage reduction using the guest's synchronized player level"
    );
    guestGame.player.level = 10;
    guestGame.tickNetwork(0.2);

    // 4. Cross-Player 9-Element Pairwise Reaction (Host applies `void` Primer -> Guest detonates with `fire`!)
    sharedMob.element = null;
    sharedMob.reactionIcd = 0;
    hostGame.stats.reactionsTriggered = 0;
    guestGame.stats.reactionsTriggered = 0;

    // Host applies Void Primer
    hostGame.combat.damageEnemy(
      (hostGame as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext(),
      sharedMob,
      25,
      false,
      "explode-plasma",
      "void"
    );
    assert.equal(sharedMob.element, "void", "Host applies Void Primer to shared enemy");

    // Sync enemy state from Host -> Guest
    hostGame.tickNetwork(0.1);
    await waitUntil(() => guestGame.spawner.enemies.find((e) => e.uid === sharedMob.uid)?.element === "void");
    const guestMob = guestGame.spawner.enemies.find((e) => e.uid === sharedMob.uid)!;
    assert.ok(guestMob, "Guest receives synced shared enemy from Host");
    assert.equal(guestMob.element, "void", "Guest sees synced Void Primer aura on enemy");

    // Guest strikes enemy with Fire Detonator -> forwards hit_enemy -> Host triggers Void Flare Burst & broadcasts reaction_vfx!
    guestGame.combat.damageEnemy(
      (guestGame as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext(),
      guestMob,
      35,
      false,
      "hit-fire",
      "fire"
    );
    await waitUntil(() => hostGame.stats.reactionsTriggered === 1 && guestGame.stats.reactionsTriggered === 1);

    assert.equal(hostGame.stats.reactionsTriggered, 1, "Cross-player Void + Fire triggers Void Flare Burst on Host");
    assert.equal(guestGame.stats.reactionsTriggered, 1, "Guest receives synchronized reaction_vfx & quest credit");

    // 5. Shared Chroma Waypoint Activation (Guest lights WAYPOINTS[1] -> Host unlocks it automatically!)
    const wpTarget = WAYPOINTS[1]!;
    assert.equal(hostGame.colorSys.unlockedWaypoints.has(wpTarget.id), false);
    guestGame.player.x = wpTarget.tx * TILE_SIZE + 8;
    guestGame.player.y = wpTarget.ty * TILE_SIZE + 8;
    guestGame.step(0.02); // refreshes nearestInteractable
    guestGame.interactNearest();
    await waitUntil(() => hostGame.colorSys.unlockedWaypoints.has(wpTarget.id));
    assert.equal(
      hostGame.colorSys.unlockedWaypoints.has(wpTarget.id),
      true,
      "Unlocking Chroma Waypoint on Guest broadcasts and lights it on Host"
    );

    // 6. Instanced Kill Loot & 100% Shared XP when Host finishes off shared enemy
    const guestKillsBefore = guestGame.stats.kills;
    const guestXpBefore = guestGame.player.xp + guestGame.player.level * 1000;
    const guestLootBefore = guestGame.spawner.groundLoot.length;

    hostGame.combat.damageEnemy(
      (hostGame as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext(),
      sharedMob,
      99999,
      true,
      "crit-gold",
      "chroma"
    );
    await waitUntil(() => guestGame.stats.kills === guestKillsBefore + 1);

    const guestXpAfter = guestGame.player.xp + guestGame.player.level * 1000;
    assert.equal(guestGame.stats.kills, guestKillsBefore + 1, "Guest receives shared kill credit");
    assert.ok(guestXpAfter > guestXpBefore, "Guest receives 100% shared XP from Co-op kill");
    assert.ok(guestGame.spawner.groundLoot.length > guestLootBefore, "Guest receives personal instanced ground loot");

    guestGame.leaveCoopSession();
    hostGame.leaveCoopSession();
    results.push(
      "PASS · Supabase API/Auth boundary, private cloud saves, version conflicts/idempotency and Dedicated WebSocket Co-op"
    );
  } finally {
    await srv.close();
  }

  // =========================================================================
  // SUITE 17: HOME SCREEN NAMING, 6 STORY CUTSCENES, KNIGHT SLAM & 8 WEAPON ANIMS
  // =========================================================================
  {
    // 1. All 6 Story Cutscenes have rich beats (Intro has 16 cinematic scenes!), valid pixelfx modules that instantiate & render cleanly, and dynamic {PLAYER_NAME}/{CLASS_NAME} interpolation
    assert.equal(STORY_CUTSCENES.length, 6, "6 cinematic Story Cutscenes exist (Intro + 4 Bosses + Ending)");
    assert.ok(STORY_CUTSCENES[0].beats.length >= 16, "Opening Story Cutscene has 16 epic scenes (>= 15)");
    const csTestFrame = createFrame(480, 200, 0, 0);
    for (const sc of STORY_CUTSCENES) {
      assert.ok(sc.beats.length >= 3, `${sc.id} has at least 3 cinematic beats`);
      for (let bi = 0; bi < sc.beats.length; bi++) {
        const beat = sc.beats[bi];
        assert.ok(beat.actors.length >= 1, `${sc.id} beat ${bi + 1} has stage actors`);
        assert.ok(beat.fxCues.length >= 1, `${sc.id} beat ${bi + 1} has pixelfx VFX cues`);
        for (const cue of beat.fxCues) {
          const mod = PIXELFX_MODS[cue.modId];
          assert.ok(mod, `${sc.id} beat ${bi + 1} references valid PIXELFX_MODS effect: ${cue.modId}`);
          const pal = cue.palette ? (PAL as Record<string, string[]>)[cue.palette] : undefined;
          const fxOpts: Record<string, unknown> = { x: cue.x, y: cue.y, seed: 7, ...(cue.options ?? {}) };
          if (pal) fxOpts.palette = pal;
          const inst = createFx(mod, fxOpts);
          inst.update(0.12);
          clearFrame(csTestFrame);
          inst.draw(csTestFrame, "back");
          inst.draw(csTestFrame, "front");
        }
        for (const act of beat.actors) {
          if (act.kind === "enemy" && act.enemyId) {
            assert.ok(ENEMIES[act.enemyId], `${sc.id} references valid enemyId: ${act.enemyId}`);
          }
        }
      }
    }
    assert.equal(getBossCutsceneId("boss_xing_warden"), "scene_boss_warden");
    assert.equal(getBossCutsceneId("boss_blight_root"), "scene_boss_blight");
    assert.equal(getBossCutsceneId("boss_gilded_null"), "scene_boss_gilded");
    assert.equal(getBossCutsceneId("boss_the_eraser"), "scene_boss_eraser");
    assert.equal(
      interpolateCutsceneText("Xin chào {PLAYER_NAME} ({CLASS_NAME})!", "Aetherion", "Vệ Binh Lăng Kính"),
      "Xin chào Aetherion (Vệ Binh Lăng Kính)!"
    );

    // 2. Knight Hold Charge uses Paladin Overhead Slam (NOT thrust/beam and NO rainbow-burst) + golden heavy-cleave + ground-slam + golden holy/smite!
    const kh = makeTestHarness("prism_knight");
    const kRec = { live: [] as MockVfxCall[], pooled: [] as MockVfxCall[] };
    kh.ctx.vfx = createMockVfx(kRec);
    kh.player.stamina = 100;
    kh.combat.performChargedAttack(kh.ctx, true);
    assert.equal(kh.player.attackAnimKind, "overhead_slam", "Knight Hold Charge uses Paladin overhead_slam");
    assert.ok(
      kRec.live.some((c) => c.modId === "melee/heavy-cleave"),
      "Knight Hold Charge spawns golden melee/heavy-cleave VFX"
    );
    assert.ok(
      kRec.live.some((c) => c.modId === "holy/smite"),
      "Knight Just-Charge triggers golden Paladin holy/smite shockwave"
    );
    assert.ok(
      !kRec.live.some((c) => c.modId === "pixtel/rainbow-burst"),
      "Knight Thánh Kiếm Phá Địa no longer spawns rainbow-burst"
    );
    assert.ok(
      kRec.pooled.some((c) => c.modId === "ground-slam"),
      "Knight Hold Charge spawns ground-slam impact shockwave"
    );

    // 3. All 8 new weapon-family animations wire into combat AND bake non-empty 3D pixelfx frames!
    const weaponAnimCases: { classId: ClassId; weaponId: string; step: number; expected: string }[] = [
      { classId: "prism_knight", weaponId: "sea_wpn_spring_katana", step: 2, expected: "iaido_draw" },
      { classId: "prism_knight", weaponId: "exo_wpn_thunder_halberd", step: 1, expected: "halberd_sweep" },
      { classId: "prism_knight", weaponId: "exo_wpn_blood_greatsword", step: 2, expected: "overhead_slam" },
      { classId: "chroma_mage", weaponId: "exo_wpn_blackhole_orb", step: 2, expected: "orb_levitate" },
      { classId: "chroma_mage", weaponId: "exo_wpn_phoenix_rod", step: 1, expected: "staff_whirl" },
      { classId: "bit_rogue", weaponId: "exo_wpn_venom_claws", step: 1, expected: "dual_cross_slash" },
      { classId: "bit_rogue", weaponId: "exo_wpn_phantom_boomerang", step: 0, expected: "chakram_throw" },
      { classId: "pixel_tinker", weaponId: "exo_wpn_rocket_barrage", step: 2, expected: "recoil_barrage" },
    ];
    for (const tc of weaponAnimCases) {
      const wh = makeTestHarness(tc.classId);
      const inst = createItemInstance(tc.weaponId);
      wh.inv.equipment.weapon = inst;
      wh.player.comboStep = tc.step;
      wh.player.atkCd = 0;
      wh.combat.performPrimaryAttack(wh.ctx);
      assert.equal(
        wh.player.attackAnimKind,
        tc.expected,
        `${tc.weaponId} step ${tc.step + 1} triggers bespoke ${tc.expected} animation`
      );
      const baked = getOrBakePixelfxHero(
        tc.classId,
        wh.inv.equipment,
        "attack",
        0,
        1,
        "right",
        1,
        {
          attackKind: tc.expected as import("../src/graphics/pixelfxHeroModels").HeroAttackKind,
          attackProgress: 0.52,
          aimAngle: 0,
        }
      );
      assert.ok(baked.w > 0 && baked.h > 0, `${tc.expected} bakes crisp non-empty 3D hero bitmap`);
    }

    // 4. Home Screen -> Custom Player Name -> SaveData v3 persistence & Co-op name sync
    const homeGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    assert.equal(homeGame.activeModal, "home", "New game boots into dedicated Home Screen before Class Select");
    homeGame.startNewGame("chroma_mage", false, "Quang Khải", false);
    assert.equal(homeGame.player.name, "Quang Khải", "Custom player name applies to PlayerEntity");
    assert.equal(homeGame.coop.playerName, "Quang Khải", "Custom player name syncs automatically to Co-op client");
    homeGame.playCutscene("scene_boss_warden", null);
    assert.ok(homeGame.seenCutscenes.has("scene_boss_warden"), "playCutscene records unlocked cutscene");
    assert.ok(homeGame.saveGame(false), "Save persists player name and seenCutscenes");

    const reloaded = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    assert.ok(reloaded.loadSavedGame(), "Saved game loads cleanly");
    assert.equal(reloaded.player.name, "Quang Khải", "Saved custom player name restores cleanly");
    assert.ok(reloaded.seenCutscenes.has("scene_boss_warden"), "Unlocked story cutscenes restore cleanly");

    results.push(
      "PASS · Home Screen Naming, 6 pixelfx+codixel Story Cutscenes, Knight Overhead Slam & 8 Weapon Animations"
    );
  }

  // =========================================================================
  // SUITE 19: PLAYER NAME SANITIZER, FTUE STARTER STASH, BIOME TOAST SYNC & COMPACT HUD
  // =========================================================================
  {
    // 1. Player Name Profanity Filter & Sanitizer ("nigge" -> "Lữ Khách", preserves Vietnamese names)
    assert.equal(DEFAULT_HERO_NAME, "Lữ Khách");
    assert.equal(isProfanePlayerName("nigge"), true, "Detects 'nigge' slur prefix");
    assert.equal(isProfanePlayerName("N1GG3R"), true, "Detects leetspeak slur");
    assert.equal(isProfanePlayerName("f u c k"), true, "Detects spaced profanity");
    assert.equal(isProfanePlayerName("địt mẹ"), true, "Detects Vietnamese profanity with diacritics");
    assert.equal(sanitizePlayerName("nigge"), "Lữ Khách", "Sanitizes 'nigge' to 'Lữ Khách'");
    assert.equal(sanitizePlayerName("   "), "Lữ Khách", "Sanitizes empty whitespace to 'Lữ Khách'");

    for (const goodName of ["Quang Khải", "Lữ Khách", "Hỏa Long", "Cầu Vồng", "Lăng Kính Sư", "Aetherion"]) {
      assert.equal(isProfanePlayerName(goodName), false, `Preserves clean Vietnamese/fantasy name: ${goodName}`);
      assert.equal(sanitizePlayerName(goodName), goodName, `sanitizePlayerName keeps '${goodName}' intact`);
    }

    // 1b. Natural Random Hero Name Pool: 220 gamer IGNs, safe Vietnamese diacritics & Fisher-Yates deck
    assert.equal(MAX_PLAYER_NAME_LENGTH, 24, "MAX_PLAYER_NAME_LENGTH supports 24-character Vietnamese names");
    assert.equal(isProfanePlayerName("ngu"), true, "Still blocks toneless 'ngu'");
    assert.equal(isProfanePlayerName("cái lồn"), true, "Still blocks Vietnamese slur with diacritics");
    for (const naturalVn of ["Mất Ngủ Kinh Niên", "Vịt Lộn Xào Me", "Người Lớn Hay Khóc", "Cháo Lòng Buổi Sáng"]) {
      assert.equal(isProfanePlayerName(naturalVn), false, `Allows legitimate diacritic Vietnamese phrase: ${naturalVn}`);
      assert.equal(sanitizePlayerName(naturalVn, ""), naturalVn, `Preserves '${naturalVn}' intact`);
    }
    assert.ok(CURATED_RANDOM_HERO_NAMES.length >= 210, `Curated pool has >= 210 entries (${CURATED_RANDOM_HERO_NAMES.length})`);
    const curatedSeen = new Set<string>();
    for (const entry of CURATED_RANDOM_HERO_NAMES) {
      assert.ok(!curatedSeen.has(entry.name), `Duplicate curated random name: ${entry.name}`);
      curatedSeen.add(entry.name);
      assert.ok(
        entry.name.length >= 2 && entry.name.length <= MAX_PLAYER_NAME_LENGTH,
        `Curated name '${entry.name}' fits 2..${MAX_PLAYER_NAME_LENGTH} chars`
      );
      assert.equal(isProfanePlayerName(entry.name), false, `Curated name '${entry.name}' is profanity-free`);
      assert.equal(sanitizePlayerName(entry.name, ""), entry.name, `Curated name '${entry.name}' round-trips cleanly`);
    }
    assert.equal(
      countPossibleRandomHeroNames(),
      CURATED_RANDOM_HERO_NAMES.length,
      "100% of curated random hero names are valid"
    );

    let seed = 0x51a7e1;
    const seededRng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const roller = new RandomHeroNameRoller({ rng: seededRng });
    const rolledSet = new Set<string>();
    const rolledCategories = new Set<string>();
    let prevName = "Thiên Phong";
    for (let i = 0; i < 180; i++) {
      const roll = roller.roll(prevName);
      assert.notEqual(roll.name, prevName, "Roller never immediately repeats current input name");
      assert.ok(!rolledSet.has(roll.name), `Fisher-Yates deck avoids repeating '${roll.name}' across 180 rolls`);
      assert.equal(sanitizePlayerName(roll.name, ""), roll.name, `Rolled name '${roll.name}' is sanitized-clean`);
      rolledSet.add(roll.name);
      rolledCategories.add(roll.category);
      prevName = roll.name;
    }
    assert.ok(rolledCategories.size >= 6, `Roller spans diverse natural categories (got ${rolledCategories.size})`);

    // 2. FTUE Starter Weapon in Personal Stash on startNewGame + Class Altar Stash Swap + resetStarterKit contract
    const rawInvCheck = new InventorySystem();
    rawInvCheck.resetStarterKit("chroma_mage");
    assert.equal(rawInvCheck.gold, 30, "resetStarterKit() keeps gold=30");
    assert.equal(rawInvCheck.equipment.weapon?.defId, STARTER_WEAPON_BY_CLASS.chroma_mage, "resetStarterKit() auto-equips class starter weapon");
    assert.equal(rawInvCheck.countItem("pot_hp_small"), 3, "resetStarterKit() grants starter HP potions");
    assert.equal(rawInvCheck.stash.length, 0, "Direct resetStarterKit() leaves stash=[]");
    assert.equal(BEGINNER_PRACTICE_STEPS.length, 6, "BEGINNER_PRACTICE_STEPS remains 6 steps");
    assert.equal(BEGINNER_PRACTICE_STEPS[4].id, "skill_e");
    assert.equal(BEGINNER_PRACTICE_STEPS[4].title, "Kỹ Năng Vũ Khí [E]");

    const toasts: string[] = [];
    const ftueGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: (msg) => {
        toasts.push(msg);
      },
      onBossVictory: () => {},
    });

    ftueGame.startNewGame("chroma_mage", true, "nigge", false);
    assert.equal(ftueGame.player.name, "Lữ Khách", "startNewGame sanitizes profane name to 'Lữ Khách'");
    assert.equal(ftueGame.coop.playerName, "Lữ Khách", "Co-op name also sanitized on startNewGame");
    assert.equal(
      ftueGame.inv.stash.some((it) => it.defId === STARTER_WEAPON_BY_CLASS["chroma_mage"]),
      true,
      "startNewGame('chroma_mage', true) places Mage starter weapon in Personal Stash"
    );

    // Switching class at Class Altar before using starter weapon swaps Stash starter weapon to new class!
    ftueGame.switchClassInTown("bit_rogue");
    assert.equal(
      ftueGame.inv.equipment.weapon?.defId === STARTER_WEAPON_BY_CLASS["bit_rogue"] ||
        ftueGame.inv.stash.some((it) => it.defId === STARTER_WEAPON_BY_CLASS["bit_rogue"]),
      true,
      "switchClassInTown equips or swaps starter weapon to match new class"
    );

    // 3. Respawn & Fast Travel synchronize currentBiome (zero duplicate 'Tiến vào ...' toast on next frame!)
    // Move hero out into Meadow biome first
    const meadowWp = WAYPOINTS.find((w) => w.id !== "wp_town")!;
    ftueGame.colorSys.unlockedWaypoints.add(meadowWp.id);
    ftueGame.player.x = meadowWp.tx * TILE_SIZE + 8;
    ftueGame.player.y = meadowWp.ty * TILE_SIZE + 8;
    ftueGame.step(0.05);
    assert.notEqual(ftueGame.currentBiome, "town", "Hero entered non-town biome");

    // Trigger onPlayerDefeated back to wp_town while unarmed
    delete ftueGame.inv.equipment.weapon;
    toasts.length = 0;
    const combatCtx = (ftueGame as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext();
    combatCtx.onPlayerDefeated();
    assert.equal(ftueGame.currentBiome, "town", "onPlayerDefeated immediately syncs currentBiome to respawn biome");
    assert.equal(toasts.length, 1, "onPlayerDefeated emits single respawn toast");
    assert.ok(
      toasts[0].includes("Rương Tân Thủ [F]"),
      "Unarmed respawn toast guides newbie to Starter Stash [F]"
    );
    ftueGame.step(0.05);
    assert.equal(
      toasts.some((m) => m.startsWith("Tiến vào")),
      false,
      "Next _update frame after onPlayerDefeated does NOT fire duplicate biome entry toast"
    );

    // Fast travel to meadowWp and verify currentBiome syncs with zero duplicate biome toast on next frame
    toasts.length = 0;
    ftueGame.fastTravelTo(meadowWp.id);
    const expectedBiome = ftueGame.world.getBiomeAtWorld(ftueGame.player.x, ftueGame.player.y);
    assert.equal(ftueGame.currentBiome, expectedBiome, "fastTravelTo immediately syncs currentBiome");
    ftueGame.step(0.05);
    assert.equal(
      toasts.some((m) => m.startsWith("Tiến vào")),
      false,
      "Next _update frame after fastTravelTo does NOT fire duplicate biome entry toast"
    );

    // 4. Compact HUD toggle [V], pixelfx '[' ']' glyphs & Starter Stash [F] prompt
    assert.equal(ftueGame.compactHud, false);
    assert.equal(ftueGame.toggleCompactHud(), true, "toggleCompactHud turns on compact HUD");
    assert.equal(ftueGame.compactHud, true);
    assert.equal(ftueGame.toggleCompactHud(), false, "toggleCompactHud turns off compact HUD");
    assert.equal(ftueGame.toggleCompactHud(true), true, "toggleCompactHud(true) forces compact HUD on");

    let miniBracketPixels = 0;
    let bigBracketPixels = 0;
    rasterText("[]", "mini", () => {
      miniBracketPixels++;
    });
    rasterText("[]", "big", () => {
      bigBracketPixels++;
    });
    assert.equal(miniBracketPixels, 14, "MINI font renders crisp 7+7 inked pixels for '[' and ']'");
    assert.equal(bigBracketPixels, 22, "BIG font renders crisp 11+11 inked pixels for '[' and ']'");

    const sx = STORAGE_CHEST_POS.tx * TILE_SIZE + 8;
    const sy = STORAGE_CHEST_POS.ty * TILE_SIZE + 8;
    const starterPrompt = findNearestInteractable(sx + 2, sy + 2, ftueGame.colorSys, [], [], undefined, true);
    assert.equal(
      starterPrompt?.prompt,
      "[F] 📦 Mở Rương Tân Thủ — Nhận & Trang Bị Vũ Khí!",
      "Unarmed Starter Stash prompt guides newbie clearly"
    );

    results.push(
      "PASS · Player Name Profanity Sanitizer, FTUE Starter Stash Weapon, Biome Toast Deduplication & Compact HUD [V]"
    );
  }

  // =========================================================================
  // SUITE 20: SOLO SHRINE TRIALS, MICRO-GOALS, CHRONICLE & COSMETICS
  // =========================================================================
  {
    const progressionUi = {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    };
    const progressionGame = new PixTelOpenWorldGame(
      makeMockCanvas() as unknown as HTMLCanvasElement,
      progressionUi
    );
    progressionGame.startNewGame("prism_knight", false);
    assert.equal(progressionGame.getMicroGoal().target, 3, "Early micro-goal guides players to three waypoints");

    const killTrial = TRIAL_SHRINES.find((trial) => trial.mode === "kills")!;
    progressionGame.player.x = killTrial.tx * TILE_SIZE + 8;
    progressionGame.player.y = killTrial.ty * TILE_SIZE + 8;
    progressionGame.step(0.01);
    assert.equal(progressionGame.nearestInteractable?.kind, "trial", "Shrine is discoverable as a world interaction");
    const goldBefore = progressionGame.inv.gold;
    progressionGame.interactNearest();
    assert.equal(progressionGame.activeTrial?.id, killTrial.id, "Interacting starts the selected timed trial");
    progressionGame.stats.kills += killTrial.target;
    progressionGame.step(0.01);
    assert.ok(progressionGame.completedTrials.has(killTrial.id), "Meeting the kill target completes the trial");
    assert.equal(progressionGame.activeTrial, null, "Completed challenge clears its active state");
    assert.equal(progressionGame.inv.gold, goldBefore + killTrial.rewardGold, "Trial grants its listed gold reward once");
    assert.ok(progressionGame.chronicleEntries.has("first_trial"), "First victory records a humorous chronicle entry");

    const surviveTrial = TRIAL_SHRINES.find((trial) => trial.mode === "survive")!;
    progressionGame.player.x = surviveTrial.tx * TILE_SIZE + 8;
    progressionGame.player.y = surviveTrial.ty * TILE_SIZE + 8;
    progressionGame.step(0.01);
    progressionGame.interactNearest();
    const bagCount = progressionGame.inv.bag.length;
    progressionGame.player.hitFlash = 1;
    progressionGame.step(0.01);
    assert.equal(progressionGame.activeTrial, null, "Taking a hit fails the no-hit shrine trial");
    assert.equal(progressionGame.completedTrials.has(surviveTrial.id), false);
    assert.equal(progressionGame.inv.bag.length, bagCount, "Failure never removes core items");

    progressionGame.stats.reactionsTriggered = 6;
    assert.equal(progressionGame.isCosmeticTitleUnlocked("conductor"), true, "Reaction milestone unlocks its title");
    assert.equal(progressionGame.selectCosmeticTitle("conductor"), true);
    assert.equal(progressionGame.selectCosmeticAura("prism"), true, "One completed trial unlocks the prism aura");
    assert.equal(progressionGame.getSelectedAuraColor(), "#5ef2ff");
    for (const wp of WAYPOINTS.slice(0, -1)) progressionGame.colorSys.unlockedWaypoints.add(wp.id);
    progressionGame.stats.bossesDefeated = 4;
    assert.equal(progressionGame.getPostgameUnlocked(), true, "Restoring nearly all waypoints and defeating four bosses unlocks the rematch");
    const rematch = TRIAL_SHRINES.find((trial) => trial.mode === "boss")!;
    const rematchX = rematch.tx * TILE_SIZE + 8;
    const rematchY = rematch.ty * TILE_SIZE + 8;
    assert.equal(
      findNearestInteractable(rematchX, rematchY, progressionGame.colorSys, [], [], undefined, false, new Set(), false),
      null,
      "The postgame shrine remains hidden until its progression gate is met"
    );
    assert.equal(
      findNearestInteractable(rematchX, rematchY, progressionGame.colorSys, [], [], undefined, false, new Set(), true)?.kind,
      "trial",
      "The rematch shrine becomes interactable when the postgame gate is met"
    );

    assert.ok(progressionGame.saveGame(false));
    const savedProgression = progressionGame.saveSys.load()?.progression;
    assert.ok(savedProgression?.completedTrials.includes(killTrial.id), "Completed trials persist in the save adapter");
    assert.ok(savedProgression?.chronicleEntries.includes("first_trial"));
    assert.equal(savedProgression?.selectedTitle, "conductor");
    assert.equal(savedProgression?.selectedAura, "prism");
    results.push("PASS · Solo Shrine Trials, Micro-Goals, Humorous Chronicle, Cosmetic Unlocks & Postgame Gate");
  }

  // =========================================================================
  // SUITE 20b: GRAPHICS PHASE PR 1 — PA1 2.5D POSED NPCs, PORTRAITS & SUMMONS
  // =========================================================================
  {
    sprites.init();
    for (const kind of ["elder", "blacksmith", "merchant"] as const) {
      assert.ok(sprites.npcs[kind], `sprites.npcs.${kind} stays backwards-compatible`);
      assert.ok(sprites.npcs[kind].w >= 32 && sprites.npcs[kind].h >= 32, `PA1 NPC ${kind} uses high-craft 2.5D frame size`);
      const f0 = getPa1NpcFrame(kind, 0, 1);
      const f2 = getPa1NpcFrame(kind, 2, -1);
      assert.notEqual(f0.colorCanvas, f2.colorCanvas, `PA1 NPC ${kind} bakes distinct frames & facings`);
      assert.ok(f0.hoverCanvas && f0.lightCanvas && f0.bleachedCanvas, `PA1 NPC ${kind} includes hover/light/bleached layers`);
    }
    const turret = getPa1TurretFrame(0, false);
    const turretOc = getPa1TurretFrame(1, true);
    const drone = getPa1DroneFrame(0);
    assert.ok(sprites.summons.turret && sprites.summons.drone);
    assert.notEqual(turret.colorCanvas, turretOc.colorCanvas);
    assert.ok(drone.lightCanvas);

    const mockCv = makeMockCanvas() as unknown as HTMLCanvasElement;
    const mockCtx = mockCv.getContext("2d")!;
    drawPa1Npc(mockCtx, "elder", { x: 40, y: 50, facing: -1, time: 0.5, focusMode: "active" });
    drawPa1NpcPortrait(mockCtx, "blacksmith", 68, 0.2, "#ff8844");
    drawPa1Turret(mockCtx, 60, 70, { time: 0.4, overclocked: true, hitFlash: false });
    drawPa1Drone(mockCtx, 80, 90, { time: 0.6, bleached: true });
    results.push("PASS · Graphics Phase PR 1: PA1 2.5D Posed NPCs, Dialogue Portraits & Animated Summons");
  }

  // =========================================================================
  // SUITE 20c: GRAPHICS PHASE PR 2 — 6-RARITY CHESTS, STASH CHEST & GACHA ALTAR
  // =========================================================================
  {
    sprites.init();
    assert.ok(sprites.interactables.chestLocked && sprites.interactables.chestUnlocked && sprites.interactables.chestOpened);

    const rarities = ["common", "uncommon", "rare", "epic", "cursed", "legendary"] as const;
    const rarityLockedSet = new Set<HTMLCanvasElement>();
    for (const r of rarities) {
      const fLocked = getPa1ChestFrame(r, "locked", 0);
      const fUnlocked = getPa1ChestFrame(r, "unlocked", 0);
      const fOpen0 = getPa1ChestFrame(r, "opening_0", 0);
      const fOpen1 = getPa1ChestFrame(r, "opening_1", 0);
      const fOpened = getPa1ChestFrame(r, "opened", 0);
      assert.equal(fLocked.w, 26);
      assert.equal(fLocked.h, 24);
      assert.ok(fUnlocked.rimCanvas && fUnlocked.lightCanvas);
      assert.notEqual(fLocked.colorCanvas, fUnlocked.colorCanvas);
      assert.notEqual(fOpen0.colorCanvas, fOpen1.colorCanvas);
      assert.notEqual(fOpen1.colorCanvas, fOpened.colorCanvas);
      rarityLockedSet.add(fUnlocked.colorCanvas);
    }
    assert.equal(rarityLockedSet.size, 6, "All 6 Rarity chest tiers bake distinct color models");

    const st0 = getPa1StashFrame("starter", 0);
    const st1 = getPa1StashFrame("normal", 0);
    const st2 = getPa1StashFrame("open", 0);
    assert.notEqual(st0.colorCanvas, st1.colorCanvas);
    assert.notEqual(st1.colorCanvas, st2.colorCanvas);

    const g0 = getPa1GachaFrame("normal", 0);
    const g1 = getPa1GachaFrame("open", 0);
    assert.notEqual(g0.colorCanvas, g1.colorCanvas);

    const mockCv = makeMockCanvas() as unknown as HTMLCanvasElement;
    const mockCtx = mockCv.getContext("2d")!;
    drawPa1CampChest(mockCtx, { x: 40, y: 50, rarity: "legendary", state: "unlocked", time: 0.5, focusMode: "active" });
    drawPa1CampChest(mockCtx, { x: 70, y: 50, rarity: "epic", state: "opened", openedAt: 0.4, time: 0.5 });
    drawPa1StashChest(mockCtx, { x: 100, y: 50, needsStarterStash: true, time: 0.5, focusMode: "hover" });
    drawPa1GachaAltar(mockCtx, { x: 140, y: 50, modalOpen: false, time: 0.5, focusMode: "active" });

    // Verify interactNearest records openedAt timestamp on unlocked camp chest
    const chestGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    chestGame.startNewGame("prism_knight", false);
    chestGame.player.level = Math.max(chestGame.player.level, 2);
    chestGame.discoveredMapIds.add("meadow");
    chestGame.fastTravelToMap("meadow");
    chestGame.step(0.75);
    const targetChest = chestGame.spawner.chests[0];
    assert.ok(targetChest, "Spawner places camp/boss chests");
    targetChest.state = "unlocked";
    chestGame.player.x = targetChest.x;
    chestGame.player.y = targetChest.y;
    chestGame.step(0.05);
    assert.equal(chestGame.nearestInteractable?.kind, "chest");
    chestGame.interactNearest();
    assert.equal(targetChest.state, "opened");
    assert.ok(typeof targetChest.openedAt === "number", "Opening a camp chest records openedAt for the 2-frame transition");

    results.push("PASS · Graphics Phase PR 2: PA1 6-Rarity Chests, Opening Transition, Stash & Gacha Altar");
  }

  // =========================================================================
  // SUITE 20d: GRAPHICS PHASE PR 3 — 9-THEME WAYPOINTS & 9-ELEMENT ARENA TOTEMS
  // =========================================================================
  {
    sprites.init();
    assert.ok(sprites.interactables.waypointOff && sprites.interactables.waypointOn);
    assert.ok(sprites.interactables.totemOff && sprites.interactables.totem_fire && sprites.interactables.totem_quake);

    const mapIds = ["town", "meadow", "quartz", "amber", "ruins", "marsh", "beach", "ice_cave", "volcano"] as const;
    const wpActiveSet = new Set<HTMLCanvasElement>();
    for (const id of mapIds) {
      const dormant = getPa1WaypointFrame(id, "dormant", 0);
      const act0 = getPa1WaypointFrame(id, "activated", 0);
      const act2 = getPa1WaypointFrame(id, "activated", 2);
      assert.equal(act0.w, 32);
      assert.equal(act0.h, 48);
      assert.notEqual(dormant.colorCanvas, act0.colorCanvas, `${id} dormant vs activated distinct`);
      assert.notEqual(act0.colorCanvas, act2.colorCanvas, `${id} crystal floats across 4 frames`);
      assert.ok(act0.rimCanvas && act0.lightCanvas);
      wpActiveSet.add(act0.colorCanvas);
    }
    assert.equal(wpActiveSet.size, 9, "All 9 map/biome Waypoints bake unique theme models");

    const totemLitSet = new Set<HTMLCanvasElement>();
    for (const el of ALL_ELEMENTS) {
      const unlit = getPa1TotemFrame(el, "unlit", 0);
      const lit0 = getPa1TotemFrame(el, "lit", 0);
      const lit2 = getPa1TotemFrame(el, "lit", 2);
      assert.equal(lit0.w, 22);
      assert.equal(lit0.h, 30);
      assert.notEqual(unlit.colorCanvas, lit0.colorCanvas);
      assert.notEqual(lit0.colorCanvas, lit2.colorCanvas);
      assert.ok(lit0.whiteCanvas && lit0.rimCanvas && lit0.lightCanvas);
      totemLitSet.add(lit0.colorCanvas);
    }
    assert.equal(totemLitSet.size, ALL_ELEMENTS.length, "All elements bake unique PA1 arena totem models");

    const mockCv = makeMockCanvas() as unknown as HTMLCanvasElement;
    const mockCtx = mockCv.getContext("2d")!;
    drawPa1Waypoint(mockCtx, {
      x: 40,
      y: 60,
      theme: "quartz",
      unlocked: true,
      isRespawnPoint: true,
      time: 0.4,
      focusMode: "active",
    });
    drawPa1ArenaTotem(mockCtx, {
      x: 90,
      y: 60,
      element: "fire",
      lit: false,
      hitFlash: true,
      focusMode: "hover",
      time: 0.4,
    });
    drawPa1ArenaTotem(mockCtx, {
      x: 130,
      y: 60,
      element: "void",
      lit: true,
      time: 0.4,
    });

    results.push("PASS · Graphics Phase PR 3: PA1 9-Theme Healing Waypoints & Elemental Arena Totems");
  }

  // =========================================================================
  // SUITE 20e: GRAPHICS PHASE PR 4 — 2.5D GROUND TELEPORTER PORTAL PADS
  // =========================================================================
  {
    const destIds = ["town", "meadow", "quartz", "amber", "ruins", "marsh", "beach", "ice_cave", "volcano"] as const;
    const openCanvasSet = new Set<HTMLCanvasElement>();
    for (const id of destIds) {
      const fLocked = getPa1PortalFrame(id, "locked", 0);
      const fOpen0 = getPa1PortalFrame(id, "open", 0);
      const fOpen2 = getPa1PortalFrame(id, "open", 2);
      assert.equal(fOpen0.w, 36);
      assert.equal(fOpen0.h, 28);
      assert.notEqual(fLocked.colorCanvas, fOpen0.colorCanvas, `${id} locked vs open distinct`);
      assert.notEqual(fOpen0.colorCanvas, fOpen2.colorCanvas, `${id} vortex animates across 4 frames`);
      assert.ok(fOpen0.rimCanvas && fOpen0.lightCanvas);
      openCanvasSet.add(fOpen0.colorCanvas);
    }
    assert.equal(openCanvasSet.size, 9, "All 9 destination MapIds bake unique 2.5D ground teleporter pads");

    // Verify zero position/color jump when crossing Town <-> Ash Meadow border
    const townRenderList = getRenderablePortalsForWorld(false, "town");
    const meadowRenderList = getRenderablePortalsForWorld(false, "meadow");
    const westTown = townRenderList.find((r) => r.key === "gate_west_meadow")!;
    const westMeadow = meadowRenderList.find((r) => r.key === "gate_west_meadow")!;
    assert.ok(westTown && westMeadow);
    assert.equal(westTown.renderX, westMeadow.renderX, "West Gate portal coordinate stays fixed across boundary");
    assert.equal(westTown.renderY, westMeadow.renderY);
    assert.equal(westTown.themeMapId, westMeadow.themeMapId);
    assert.equal(westTown.activePortal.id, "town_to_meadow");
    assert.equal(westMeadow.activePortal.id, "meadow_to_town");
    assert.ok(townRenderList.length >= 8, "Legacy world renders gate pads and outer expansion pads");

    const mockCv = makeMockCanvas() as unknown as HTMLCanvasElement;
    const mockCtx = mockCv.getContext("2d")!;
    drawPa1Portal(mockCtx, {
      x: 50,
      y: 60,
      toMapId: "volcano",
      locked: true,
      time: 0.4,
      focusMode: "hover",
    });
    drawPa1PortalPlaque(mockCtx, 50, 60, "volcano", true, 12);
    drawPa1Portal(mockCtx, {
      x: 110,
      y: 60,
      toMapId: "quartz",
      locked: false,
      time: 0.4,
      focusMode: "active",
    });
    drawPa1PortalPlaque(mockCtx, 110, 60, "quartz", false, 5);

    results.push("PASS · Graphics Phase PR 4: PA1 2.5D Ground Teleporter Pads & Zero Gate Jump");
  }

  // =========================================================================
  // SUITE 20f: GRAPHICS PHASE PR 5 — MINES, LORE, TRIALS, NOTICE BOARD & STATUES
  // =========================================================================
  {
    sprites.init();
    assert.ok(sprites.interactables.iron_vein && sprites.interactables.quartz_cluster);
    assert.ok(sprites.interactables.amber_crystal && sprites.interactables.void_crystal);
    assert.ok(sprites.interactables.loreUnread && sprites.interactables.loreRead);
    assert.equal(sprites.tilesRestored.ruins.pillars[0].width, 22, "Guardian statue prop upgraded to 22x36");
    assert.equal(sprites.tilesRestored.ruins.pillars[0].height, 36);

    const mineKinds = ["iron_vein", "quartz_cluster", "amber_crystal", "void_crystal"] as const;
    for (const kind of mineKinds) {
      const mIntact = getPa1MineFrame(kind, "intact", 0);
      const mLow = getPa1MineFrame(kind, "regen_low", 0);
      const mMid = getPa1MineFrame(kind, "regen_mid", 0);
      const mHigh = getPa1MineFrame(kind, "regen_high", 0);
      assert.equal(mIntact.w, 28);
      assert.equal(mIntact.h, 26);
      assert.notEqual(mIntact.colorCanvas, mLow.colorCanvas);
      assert.notEqual(mLow.colorCanvas, mMid.colorCanvas);
      assert.notEqual(mMid.colorCanvas, mHigh.colorCanvas);
      assert.ok(mIntact.rimCanvas && mIntact.lightCanvas && mIntact.whiteCanvas);
    }

    assert.notEqual(getPa1LoreFrame("unread", 0).colorCanvas, getPa1LoreFrame("read", 0).colorCanvas);
    assert.notEqual(getPa1TrialFrame("ready", false, 0).colorCanvas, getPa1TrialFrame("active", false, 0).colorCanvas);
    assert.notEqual(getPa1TrialFrame("active", false, 0).colorCanvas, getPa1TrialFrame("completed", false, 0).colorCanvas);
    assert.notEqual(getPa1ClassAltarFrame(0).colorCanvas, getPa1ClassAltarFrame(2).colorCanvas);
    assert.notEqual(getPa1NoticeBoardFrame("unread", 0).colorCanvas, getPa1NoticeBoardFrame("read", 0).colorCanvas);

    const mockCv = makeMockCanvas() as unknown as HTMLCanvasElement;
    const mockCtx = mockCv.getContext("2d")!;
    drawPa1MineNode(mockCtx, {
      x: 30,
      y: 40,
      kind: "amber_crystal",
      alive: false,
      hp: 0,
      maxHp: 95,
      respawnTimer: 10,
      respawnSec: 30,
      time: 0.4,
    });
    drawPa1MineNode(mockCtx, {
      x: 70,
      y: 40,
      kind: "iron_vein",
      alive: true,
      hp: 20,
      maxHp: 45,
      hitFlash: 0.1,
      focusMode: "hover",
      time: 0.4,
    });
    drawPa1LoreTablet(mockCtx, { x: 110, y: 40, read: false, focusMode: "active", time: 0.4 });
    drawPa1TrialShrine(mockCtx, { x: 150, y: 40, completed: false, active: true, time: 0.4 });
    drawPa1ClassAltar(mockCtx, { x: 200, y: 50, focusMode: "active", time: 0.4 });
    drawPa1NoticeBoard(mockCtx, { x: 240, y: 50, read: false, focusMode: "hover", time: 0.4 });
    drawPa1Plaque(mockCtx, 200, 10, "NOTICE BOARD [F]", "#ffe066");

    // Verify Town Notice Board interaction opens Quest Journal [J] and flips noticeBoardRead
    let openedModal: string | null = null;
    const boardGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: (m) => {
        openedModal = m;
      },
      onToast: () => {},
      onBossVictory: () => {},
    });
    boardGame.startNewGame("prism_knight", false);
    boardGame.player.x = TOWN_NOTICE_BOARD_POS.tx * TILE_SIZE + 8;
    boardGame.player.y = TOWN_NOTICE_BOARD_POS.ty * TILE_SIZE + 8;
    boardGame.step(0.05);
    assert.equal(boardGame.nearestInteractable?.kind, "notice_board");
    assert.equal(boardGame.noticeBoardRead, false);
    boardGame.interactNearest();
    assert.equal(boardGame.noticeBoardRead, true);
    assert.equal(openedModal, "journal");

    results.push("PASS · Graphics Phase PR 5: PA1 Mines, Lore Steles, Trial Shrines, Notice Board & Statues");
  }

  // =========================================================================
  // SUITE 21: HYBRID 16-BIT JRPG SFX ENGINE, DUAL-FORMAT ASSETS, SPATIAL CO-OP & PWA CACHE
  // =========================================================================
  {
    // 1. Verify Phase 1 `public/sfx/` converted 22050Hz Mono -3dBFS `.ogg` + `.mp3` assets & `public/sw.js` cache list
    const sfxDir = path.resolve(process.cwd(), "public/sfx");
    const manifestPath = path.join(sfxDir, "manifest.json");
    assert.equal(fs.existsSync(manifestPath), true, "public/sfx/manifest.json exists");
    const sfxManifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as {
      sampleRate: number;
      channels: number;
      targetDbfs: number;
      bitrate: string;
      clips: Record<string, { peakDbfs: number; oggBytes: number; mp3Bytes: number }>;
    };
    assert.equal(sfxManifest.sampleRate, 22050, "SFX bank normalized to 22050 Hz Retro 16-bit sample rate");
    assert.equal(sfxManifest.channels, 1, "SFX bank normalized to Mono (1 channel)");
    assert.equal(sfxManifest.targetDbfs, -3.0, "SFX bank normalized to -3.0 dBFS target");
    for (const id of HYBRID_SFX_IDS) {
      const oggPath = path.join(sfxDir, `${id}.ogg`);
      const mp3Path = path.join(sfxDir, `${id}.mp3`);
      assert.equal(fs.existsSync(oggPath), true, `Hybrid OGG exists: ${id}.ogg`);
      assert.equal(fs.existsSync(mp3Path), true, `Hybrid MP3 exists: ${id}.mp3`);
      assert.ok(fs.statSync(oggPath).size > 500, `${id}.ogg is non-empty`);
      assert.ok(fs.statSync(mp3Path).size > 500, `${id}.mp3 is non-empty`);
      const meta = sfxManifest.clips[id];
      assert.ok(meta, `Manifest includes clip metadata for ${id}`);
      assert.ok(Math.abs(meta.peakDbfs - -3.0) <= 0.25, `${id} peak normalized to -3.0 dBFS (got ${meta.peakDbfs})`);
    }

    const swSource = fs.readFileSync(path.resolve(process.cwd(), "public/sw.js"), "utf-8");
    for (const id of HYBRID_SFX_IDS) {
      assert.ok(swSource.includes(`"${id}"`), `Service Worker pre-caches hybrid SFX clip '${id}'`);
    }
    assert.ok(swSource.includes('"/sfx/"'), "Service Worker includes cache-first offline handler for /sfx/");

    // 2. Unit-test `ChiptuneSynth` with deterministic mock Web Audio API, storage & fetch
    let resumedCount = 0;
    let oscCount = 0;
    let bufSrcCount = 0;
    let lastPanValue = 0;

    const makeMockAudioContext = () => {
      const dummyNode = {
        connect: () => dummyNode,
        disconnect: () => {},
      };
      const ctxMock = {
        state: "suspended" as AudioContextState,
        sampleRate: 22050,
        currentTime: 0,
        destination: dummyNode,
        resume: async () => {
          ctxMock.state = "running";
          resumedCount++;
        },
        createGain: () => ({
          gain: {
            value: 1,
            setValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => dummyNode,
          disconnect: () => {},
        }),
        createDynamicsCompressor: () => ({
          threshold: { value: 0 },
          knee: { value: 0 },
          ratio: { value: 1 },
          attack: { value: 0 },
          release: { value: 0 },
          connect: () => dummyNode,
          disconnect: () => {},
        }),
        createOscillator: () => {
          oscCount++;
          return {
            type: "square",
            frequency: {
              value: 440,
              setValueAtTime: () => {},
              exponentialRampToValueAtTime: () => {},
            },
            connect: () => dummyNode,
            start: () => {},
            stop: () => {},
          };
        },
        createBiquadFilter: () => ({
          type: "bandpass",
          frequency: { value: 1000 },
          connect: () => dummyNode,
          disconnect: () => {},
        }),
        createStereoPanner: () => ({
          pan: {
            get value() {
              return lastPanValue;
            },
            set value(v: number) {
              lastPanValue = v;
            },
          },
          connect: () => dummyNode,
          disconnect: () => {},
        }),
        createBuffer: (_ch: number, len: number, sr: number) => ({
          duration: len / sr,
          length: len,
          sampleRate: sr,
          numberOfChannels: 1,
          getChannelData: () => new Float32Array(len),
        }),
        createBufferSource: () => {
          bufSrcCount++;
          return {
            buffer: null,
            loop: false,
            playbackRate: { value: 1 },
            connect: () => dummyNode,
            start: () => {},
            stop: () => {},
          };
        },
        decodeAudioData: async (ab: ArrayBuffer) =>
          ({
            duration: Math.max(0.08, ab.byteLength / 22050),
            length: ab.byteLength,
            sampleRate: 22050,
            numberOfChannels: 1,
            getChannelData: () => new Float32Array(128),
          }) as unknown as AudioBuffer,
      };
      return ctxMock as unknown as AudioContext;
    };

    const audioStoreMap = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => audioStoreMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        audioStoreMap.set(k, v);
      },
    };

    const fetchedUrls: string[] = [];
    const testSynth = new ChiptuneSynth({
      contextFactory: makeMockAudioContext,
      storage: mockStorage,
      preferredFormat: "ogg",
      autoBindDom: false,
      fetchFn: async (url: string) => {
        fetchedUrls.push(url);
        // Simulate: `step_meadow.ogg` 404s so engine falls back to `step_meadow.mp3`, `mine_hit` 404s completely -> procedural fallback!
        if (url.endsWith("step_meadow.ogg")) {
          return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) };
        }
        if (url.includes("mine_hit")) {
          return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) };
        }
        return { ok: true, arrayBuffer: async () => new ArrayBuffer(2048) };
      },
    });

    // Unlock suspended mobile context & verify persistence to localStorage
    testSynth.unlock();
    assert.ok(resumedCount >= 1, "unlock() resumes suspended mobile AudioContext");
    testSynth.setVolume(0.55);
    assert.equal(testSynth.getVolume(), 0.55, "setVolume updates active volume");
    testSynth.toggleMute();
    assert.equal(testSynth.muted, true, "toggleMute mutes synth");
    const savedRaw = audioStoreMap.get(AUDIO_STORAGE_KEY);
    assert.ok(savedRaw, "Audio settings persisted to localStorage");

    const restoredSynth = new ChiptuneSynth({
      contextFactory: makeMockAudioContext,
      storage: mockStorage,
      autoBindDom: false,
    });
    assert.equal(restoredSynth.muted, true, "Persisted mute state restores from localStorage");
    assert.equal(restoredSynth.getVolume(), 0.55, "Persisted volume restores from localStorage");

    // Unmute testSynth and verify procedural 4-Class, 9-Element, Reaction & Character NPC Voice synthesis
    testSynth.setMuted(false);
    testSynth.resetTelemetry();
    const oscBefore = oscCount;
    for (const cid of ["prism_knight", "chroma_mage", "bit_rogue", "pixel_tinker"] as ClassId[]) {
      testSynth.playClassAttack(cid, 2, true);
      testSynth.playClassCharge(cid, true);
      testSynth.playClassUltimate(cid);
    }
    for (const elem of ALL_ELEMENTS) {
      testSynth.resetTelemetry();
      testSynth.playElementAura(elem);
    }
    testSynth.playReaction("fire", "ice", false);
    testSynth.playReaction("void", "prism", true);
    assert.ok(oscCount > oscBefore + 30, "Procedural Class skills, 9 Elements & Reactions synthesize oscillators");

    testSynth.resetTelemetry();
    testSynth.playFootstep("meadow", false);
    const walkStep = testSynth.getRecentEvents().find((event) => event.tag === "step_meadow");
    assert.equal(walkStep?.gain, 0.11, "Walking footsteps use a quieter playback gain");
    testSynth.resetTelemetry();
    testSynth.playFootstep("meadow", true);
    const sprintStep = testSynth.getRecentEvents().find((event) => event.tag === "step_meadow");
    assert.equal(sprintStep?.gain, 0.16, "Sprint footsteps remain audible but are volume-capped");

    // Verify distinct NPC voice frequencies + punctuation skip
    testSynth.resetTelemetry();
    const fBlacksmith = testSynth.playNpcVoice("npc_blacksmith", "o");
    testSynth.resetTelemetry();
    const fElder = testSynth.playNpcVoice("Trưởng Làng Elian", "o");
    testSynth.resetTelemetry();
    const fMerchant = testSynth.playNpcVoice("Thương Nhân Mira", "o");
    testSynth.resetTelemetry();
    const fPunct = testSynth.playNpcVoice("npc_elder", " ");
    assert.equal(fPunct, 0, "Whitespace/punctuation produces 0 Hz (no harsh typewriter buzz)");
    assert.ok(
      fBlacksmith < fElder && fElder < fMerchant,
      `NPC voices have distinct pitch registers: Kael(${fBlacksmith}Hz) < Elian(${fElder}Hz) < Mira(${fMerchant}Hz)`
    );
    assert.notEqual(
      NPC_VOICE_PROFILES.boss_the_eraser.baseFreq,
      NPC_VOICE_PROFILES.boss_xing_warden.baseFreq,
      "Boss voice profiles have distinct frequencies"
    );

    // 3. Verify Hybrid AudioBuffer fallback-before-load, `.ogg` -> `.mp3` cross-format retry, and cached buffer playback
    testSynth.resetTelemetry();
    // Before preload finishes, playMine(false) (`mine_hit` 404s) immediately uses procedural fallback with 0 errors
    testSynth.playMine(false);
    assert.ok(
      testSynth.getRecentEvents().some((e) => e.tag === "mine_hit" && e.mode === "hybrid_fallback"),
      "Missing / uncached hybrid clip immediately triggers zero-latency procedural fallback"
    );

    const decodedCount = await testSynth.preloadHybridBank(["step_meadow", "boss_roar_eraser", "mine_hit"]);
    assert.equal(decodedCount, 2, "Preloads available clips (.mp3 fallback for step_meadow + .ogg for boss_roar_eraser)");
    assert.equal(testSynth.hasCachedBuffer("step_meadow"), true, "step_meadow decoded via .mp3 fallback after .ogg 404");
    assert.equal(testSynth.hasCachedBuffer("mine_hit"), false, "mine_hit stays uncached on 404 without throwing");

    testSynth.resetTelemetry();
    const bufBefore = bufSrcCount;
    testSynth.playFootstep("meadow", false);
    testSynth.playBossPhaseRoar("boss_the_eraser", 3);
    assert.ok(bufSrcCount > bufBefore, "Cached hybrid clips play directly through AudioBufferSourceNode");
    assert.ok(
      testSynth.getRecentEvents().some((e) => e.tag === "step_meadow" && e.mode === "hybrid_buffer"),
      "Decoded step_meadow plays in hybrid_buffer mode"
    );

    // 4. Verify Co-op 2D Spatial Audio math (`computeSpatialParams`) & live `CoopClient` spatial packet trigger
    const nearP = computeSpatialParams(100, 100, 120, 100, 420, 48);
    const rightMidP = computeSpatialParams(100, 100, 260, 100, 420, 48);
    const leftMidP = computeSpatialParams(100, 100, -40, 100, 420, 48);
    const farP = computeSpatialParams(100, 100, 620, 100, 420, 48);
    assert.equal(nearP.audible, true);
    assert.equal(nearP.gain, 1, "Teammate within refDist has full 1.0 gain");
    assert.ok(rightMidP.gain > 0 && rightMidP.gain < 1, `Mid-range teammate attenuates smoothly (gain=${rightMidP.gain})`);
    assert.ok(rightMidP.pan > 0, "Teammate to the right pans right (> 0)");
    assert.ok(leftMidP.pan < 0, "Teammate to the left pans left (< 0)");
    assert.equal(farP.audible, false, "Teammate beyond maxDist is culled (gain=0)");
    assert.equal(farP.gain, 0);

    const spRes = testSynth.playSpatialSfx("ult", 100, 100, 240, 100, { classId: "chroma_mage" });
    assert.equal(spRes.audible, true);
    assert.ok(lastPanValue > 0, "StereoPannerNode receives positive pan for right-side Co-op ally");

    // Live WebSocket room test verifying `CoopClient` triggers spatial SFX on incoming teammate packets
    const srv = await startCoopServer(0);
    try {
      const wsUrl = `ws://127.0.0.1:${srv.port}`;
      const wsFactory = (u: string) => new WebSocket(u) as unknown as WebSocketLike;
      const hostClient = new CoopClient(
        { onStatusChange: () => {}, onPacket: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {} },
        wsFactory
      );
      const guestClient = new CoopClient(
        { onStatusChange: () => {}, onPacket: () => {}, onPeerJoined: () => {}, onPeerLeft: () => {} },
        wsFactory
      );
      guestClient.setListenerPositionProvider(() => ({ x: 500, y: 500 }));

      const room = await hostClient.hostRoom({ mode: "ws", wsUrl, playerName: "HostHero" });
      await guestClient.joinRoom(room, { mode: "ws", wsUrl, playerName: "GuestHero" });

      sfx.setMuted(false);
      sfx.resetTelemetry();
      hostClient.send({
        type: "hero_fx",
        playerId: hostClient.localId,
        preset: "collect-burst-legendary",
        x: 610,
        y: 500,
        sfxKind: "ult",
        classId: "prism_knight",
      });

      const deadline = Date.now() + 1500;
      while (
        Date.now() < deadline &&
        !sfx.getRecentEvents().some((ev) => ev.tag === "spatial:ult")
      ) {
        await new Promise((r) => setTimeout(r, 20));
      }
      assert.ok(
        sfx.getRecentEvents().some((ev) => ev.tag === "spatial:ult"),
        "CoopClient automatically plays distance-attenuated spatial SFX when receiving teammate hero_fx packet"
      );

      hostClient.disconnect();
      guestClient.disconnect();
    } finally {
      await srv.close();
    }

    results.push(
      "PASS · Hybrid 16-Bit JRPG SFX Engine (22050Hz .ogg/.mp3, 9-Elem/Class/NPC Synth, Auto-Fallback, Spatial Co-op & PWA)"
    );
  }

  await runPhase4Suite(results);

  // =========================================================================
  // SUITE 21: PHASE 3.2 TRADE ESCROW SCHEMA, STORAGE & AUTHORITATIVE SAVE SYNC
  // =========================================================================
  {
    const schemaSql = fs.readFileSync(
      path.resolve("supabase/migrations/20261204100000_phase3_trade_escrow.sql"),
      "utf8"
    );
    assert.ok(schemaSql.includes("create table public.trade_sessions"), "Trade migration creates trade_sessions");
    assert.ok(schemaSql.includes("create table public.trade_escrow_holdings"), "Trade migration creates trade_escrow_holdings");
    assert.ok(schemaSql.includes("create table public.trade_idempotency_keys"), "Trade migration creates trade_idempotency_keys");
    assert.ok(schemaSql.includes("create table public.trade_audit_logs"), "Trade migration creates trade_audit_logs");
    assert.ok(schemaSql.includes("order by user_id asc") && schemaSql.includes("for update"), "Trade RPCs lock saves in deterministic ascending order");
    assert.ok(schemaSql.includes("create_trade_session_atomic"), "Trade migration defines race-safe create_trade_session_atomic");
    assert.ok(schemaSql.includes('{"idempotentReplay": true}'), "Trade RPCs propagate idempotentReplay on retries");

    const rlsSql = fs.readFileSync(path.resolve("supabase/tests/rls.test.sql"), "utf8");
    const planMatch = /select plan\((\d+)\);/i.exec(rlsSql);
    const assertCalls = (rlsSql.match(/select (?:is|throws_ok)\(/gi) ?? []).length;
    assert.ok(planMatch && Number(planMatch[1]) === assertCalls, `pgTAP plan(${planMatch?.[1]}) matches ${assertCalls} assertions`);

    assert.equal(isItemTradable("wpn_meadow_edge").tradable, true);
    assert.equal(isItemTradable("exo_wpn_blood_greatsword").tradable, false);
    assert.equal(isItemTradable("hid_craft_prism_blade").tradable, false);

    const store = new MemoryTradeStore();
    const presence = new InMemoryTradePresence();
    const svc = new TradeService({ store, presence });
    const sword = createItemInstance("wpn_meadow_edge", 1, 2);
    const aliceSave = sanitizeSaveData({ ...testSave, player: { ...testSave.player, level: 5, gold: 400 }, bag: [sword] })!;
    const bobSave = sanitizeSaveData({ ...testSave, player: { ...testSave.player, level: 5, gold: 600 }, bag: [] })!;
    store.setSave("trade-a", aliceSave, 1);
    store.setSave("trade-b", bobSave, 1);
    presence.upsert({
      userId: "trade-a", username: "TradeA", serverId: "aethel-1", mapId: "town", instanceId: "town:1",
      x: 100, y: 100, level: 5, connected: true,
    });
    presence.upsert({
      userId: "trade-b", username: "TradeB", serverId: "aethel-1", mapId: "town", instanceId: "town:1",
      x: 112, y: 100, level: 5, connected: true,
    });
    const bagCheck = validateTradeTransfer({
      senderSave: aliceSave,
      receiverSave: bobSave,
      items: [{ uid: sword.uid, qty: 1 }],
      gold: 0,
    });
    assert.equal(bagCheck.valid, true);
    const inv = await svc.invite({ initiatorUserId: "trade-a", partnerUserId: "trade-b" });
    await svc.respond({ tradeId: inv.session.id, actorUserId: "trade-b", accept: true });
    const offerRes = await svc.setOffer({ tradeId: inv.session.id, actorUserId: "trade-a", items: [{ uid: sword.uid, qty: 1 }], gold: 0 });
    const offer2 = await svc.setOffer({ tradeId: inv.session.id, actorUserId: "trade-b", items: [], gold: 250 });
    await svc.lockOffer({ tradeId: inv.session.id, actorUserId: "trade-a", expectedRevision: offer2.session.offerRevision, idempotencyKey: "11111111-1111-4111-8111-111111111111" });
    await svc.lockOffer({ tradeId: inv.session.id, actorUserId: "trade-b", expectedRevision: offer2.session.offerRevision, idempotencyKey: "22222222-2222-4222-8222-222222222222" });
    await svc.confirmTrade({ tradeId: inv.session.id, actorUserId: "trade-a", expectedRevision: offer2.session.offerRevision, idempotencyKey: "33333333-3333-4333-8333-333333333333" });
    const settled = await svc.confirmTrade({ tradeId: inv.session.id, actorUserId: "trade-b", expectedRevision: offer2.session.offerRevision, idempotencyKey: "44444444-4444-4444-8444-444444444444" });
    assert.equal(settled.settled, true);
    assert.equal(settled.initiatorSave?.player.gold, 650);
    assert.equal(settled.partnerSave?.bag.some((b) => b.defId === "wpn_meadow_edge" && b.enhanceLevel === 2), true);
    assert.equal(offerRes.session.offerRevision, 2);

    // SaveSystem.applyAuthoritativeSave updates cloudVersion & cancels stale debounced writes
    const authSaveSys = new SaveSystem();
    authSaveSys.setAccountScope("auth-sync-tester");
    localStorage.removeItem("pixtel_save_auth-sync-tester");
    let putCalls = 0;
    let lastExpectedVersion = -1;
    authSaveSys.setCloudProvider({
      async fetchSave() { return { save: aliceSave, version: 1, updatedAt: new Date().toISOString() }; },
      async putSave(save, expectedVersion) {
        putCalls += 1;
        lastExpectedVersion = expectedVersion;
        return { save, version: expectedVersion + 1, updatedAt: new Date().toISOString() };
      },
      async importLocalSave(save, expectedVersion) {
        return { save, version: expectedVersion + 1, updatedAt: new Date().toISOString() };
      },
    });
    await authSaveSys.restoreCloudSave();
    authSaveSys.save(aliceSave);
    assert.equal(authSaveSys.hasPendingCloudSync(), true);
    const applied = authSaveSys.applyAuthoritativeSave(settled.initiatorSave!, settled.initiatorVersion!);
    assert.ok(applied);
    assert.equal(authSaveSys.hasPendingCloudSync(), false, "applyAuthoritativeSave cancels stale pending cloud writes");
    assert.equal(authSaveSys.getCloudVersion(), settled.initiatorVersion);
    await authSaveSys.flushCloudSave();
    assert.equal(putCalls, 0, "No stale PUT /api/save fires after authoritative save sync");
    authSaveSys.save(applied);
    await authSaveSys.flushCloudSave();
    assert.equal(lastExpectedVersion, settled.initiatorVersion, "Subsequent cloud saves use updated cloudVersion");

    results.push("PASS · Phase 3.2 Trade Escrow Schema, Storage, pgTAP Plan & SaveSystem.applyAuthoritativeSave");
  }

  // =========================================================================
  // SUITE 22: PHASE 3.3 REALTIME TRADE LIFECYCLE, WS v3, DISCONNECT & RECOVERY
  // =========================================================================
  {
    assert.equal(WS_PROTOCOL_VERSION, 3, "Gateway & Trade protocol bumped to WS_PROTOCOL_VERSION = 3");
    let fakeNow = Date.now();
    const sharedStore = new MemoryTradeStore();
    const crashHoldItem = createItemInstance("wpn_meadow_edge", 1, 4);
    const preCrashSave = sanitizeSaveData({
      ...testSave,
      player: { ...testSave.player, level: 8, gold: 300 },
      bag: [],
    })!;
    sharedStore.setSave("tl-user-a", preCrashSave, 2);
    sharedStore.setSave("tl-user-b", preCrashSave, 2);
    sharedStore.seedRawSession(
      {
        id: "99999999-9999-4999-8999-999999999999",
        serverId: "aethel-1",
        mapId: "town",
        instanceId: "town:1",
        status: "locked",
        escrowStatus: "locked",
        offerRevision: 2,
        initiator: {
          userId: "tl-user-a", username: "TraderAlpha", level: 8,
          items: [{ uid: crashHoldItem.uid, defId: crashHoldItem.defId, qty: 1, item: crashHoldItem }],
          gold: 120, locked: true, confirmed: false, connected: true, disconnectedAt: null, lastReadyRevision: 2,
        },
        partner: {
          userId: "tl-user-b", username: "TraderBeta", level: 8,
          items: [], gold: 50, locked: true, confirmed: false, connected: true, disconnectedAt: null, lastReadyRevision: 2,
        },
        createdAt: fakeNow - 10_000,
        updatedAt: fakeNow - 5_000,
        expiresAt: null,
        disconnectDeadlineAt: null,
      },
      [
        {
          id: "88888888-8888-4888-8888-888888888881",
          tradeId: "99999999-9999-4999-8999-999999999999",
          ownerUserId: "tl-user-a",
          characterSlot: 1,
          gold: 120,
          items: [{ uid: crashHoldItem.uid, defId: crashHoldItem.defId, qty: 1, item: crashHoldItem }],
          status: "held",
          lockedAt: fakeNow - 5_000,
          releasedAt: null,
        },
        {
          id: "88888888-8888-4888-8888-888888888882",
          tradeId: "99999999-9999-4999-8999-999999999999",
          ownerUserId: "tl-user-b",
          characterSlot: 1,
          gold: 50,
          items: [],
          status: "held",
          lockedAt: fakeNow - 5_000,
          releasedAt: null,
        },
      ]
    );

    const tlRepo: PlayerDataRepository = {
      async getUsername(uid) {
        return uid === "tl-user-a" ? "TraderAlpha" : uid === "tl-user-b" ? "TraderBeta" : null;
      },
      async getSave(uid, slot) {
        return sharedStore.getSave(uid, slot);
      },
      async putSave(uid, slot, save, expectedVersion) {
        const cur = await sharedStore.getSave(uid, slot);
        if ((cur?.version ?? 0) !== expectedVersion) throw new PlayerDataError("Conflict", 409);
        return sharedStore.setSave(uid, save, expectedVersion + 1, slot);
      },
      async cleanupExpiredIdempotencyKeys() { return 0; },
    };

    const tradeSrv = await startCoopServer(0, "127.0.0.1", {
      repository: tlRepo,
      accountVerifier: {
        async getUserId(tok) {
          if (tok === "tok-trader-a-valid-token-1234") return "tl-user-a";
          if (tok === "tok-trader-b-valid-token-1234") return "tl-user-b";
          return null;
        },
      },
      tradeStore: sharedStore,
      tradeClock: () => fakeNow,
      tradeSweepIntervalMs: 60_000,
    });

    try {
      // 1. Startup recoverIncompleteTrades() automatically refunded crashed locked escrow
      const recA = await sharedStore.getSave("tl-user-a", 1);
      const recB = await sharedStore.getSave("tl-user-b", 1);
      assert.equal(recA?.save.player.gold, 420, "Crash recovery refunds held gold to TraderAlpha");
      assert.equal(recA?.save.bag.some((i) => i.defId === "wpn_meadow_edge" && i.enhanceLevel === 4), true, "Crash recovery refunds held sword");
      assert.equal(recB?.save.player.gold, 350, "Crash recovery refunds held gold to TraderBeta");

      const wsEndpoint = `ws://127.0.0.1:${tradeSrv.port}`;
      const httpEndpoint = `http://127.0.0.1:${tradeSrv.port}`;
      const syncsA: number[] = [];
      const syncsB: number[] = [];

      const connectGw = async (token: string, userId: string, name: string, x: number, onTradeMsg: (m: WsServerToClientMsg) => void) => {
        const gw = new GameGatewayClient(
          {
            onStatus: () => {},
            onReady: () => {},
            onPresence: () => {},
            onChat: () => {},
            onError: () => {},
            onTradeMessage: onTradeMsg,
            onSaveSync: (s) => (userId === "tl-user-a" ? syncsA : syncsB).push(s.version),
          },
          () => new WebSocket(wsEndpoint) as unknown as WebSocketLike
        );
        await gw.connect("aethel-1", "town", token);
        gw.sendPresence({
          id: userId, name, isHost: false, classId: "prism_knight", level: 8, hp: 120, maxHp: 120,
          x, y: 1200, facing: 1, facingDir: "down", aimAngle: 0, animState: "idle", attackKind: "punch_1",
          attackProgress: 0, shieldGuard: false, aegisActive: false, buffActive: false, chargePct: 0, walkTime: 0,
          equip: { helmet: null, armor: null, weapon: null, boots: null, accessory: null },
        }, "town");
        await sleep(30);
        return gw;
      };

      let clientA!: TradeClient;
      let clientB!: TradeClient;
      const gwA = await connectGw("tok-trader-a-valid-token-1234", "tl-user-a", "TraderAlpha", 1200, (m) => clientA?.handleServerMessage(m));
      let gwB = await connectGw("tok-trader-b-valid-token-1234", "tl-user-b", "TraderBeta", 1240, (m) => clientB?.handleServerMessage(m));

      clientA = new TradeClient({
        currentUserId: "tl-user-a",
        account: { accessToken: async () => "tok-trader-a-valid-token-1234" },
        apiBase: httpEndpoint,
        wsTransport: { isConnected: () => gwA.isSocketConnected, send: (m: TradeWsClientMsg) => gwA.sendMessage(m as unknown as import("../src/net/protocol").WsClientToServerMsg) },
        countdownIntervalMs: 0,
        now: () => fakeNow,
      });
      clientB = new TradeClient({
        currentUserId: "tl-user-b",
        account: { accessToken: async () => "tok-trader-b-valid-token-1234" },
        apiBase: httpEndpoint,
        wsTransport: { isConnected: () => gwB.isSocketConnected, send: (m: TradeWsClientMsg) => gwB.sendMessage(m as unknown as import("../src/net/protocol").WsClientToServerMsg) },
        countdownIntervalMs: 0,
        now: () => fakeNow,
      });

      // 2. Full WS trade lifecycle + 30s disconnect grace + reconnect resume + settlement
      const swordUid = (await sharedStore.getSave("tl-user-a", 1))!.save.bag[0]!.uid;
      const invited = await clientA.inviteByUsername("TraderBeta");
      await waitUntil(() => clientB.getPendingInvite()?.id === invited.id);
      await clientB.respond(invited.id, true);
      await clientA.setOffer(invited.id, [{ uid: swordUid, qty: 1 }], 0);
      const revSession = await clientB.setOffer(invited.id, [], 150);
      assert.equal(revSession.initiator.items[0]?.item.enhanceLevel, 4, "Partner sees full +4 enhanceLevel item snapshot");

      await clientA.lockOffer(invited.id, revSession.offerRevision);
      await clientB.lockOffer(invited.id, revSession.offerRevision);

      // Simulate Beta disconnecting mid-escrow, then reconnecting within 30s!
      gwB.disconnect();
      await waitUntil(() => clientA.isPartnerDisconnected());
      assert.equal(clientA.getDisconnectRemainingSec(), 30, "30s disconnect countdown exposed on partner drop");
      fakeNow += 10_000;
      assert.equal(clientA.getDisconnectRemainingSec(), 20);

      gwB = await connectGw("tok-trader-b-valid-token-1234", "tl-user-b", "TraderBeta", 1240, (m) => clientB.handleServerMessage(m));
      await waitUntil(() => !clientA.isPartnerDisconnected() && clientB.session?.id === invited.id);

      await clientA.confirmTrade(invited.id, revSession.offerRevision);
      const done = await clientB.confirmTrade(invited.id, revSession.offerRevision);
      assert.equal(done.settled, true, "Trade settles cleanly after reconnect");
      assert.ok(syncsA.length >= 2 && syncsB.length >= 2, "Both peers receive WS save_sync packets");

      // 3. Disconnect >30s grace timeout auto-refunds locked escrow + GET /api/trades/history
      fakeNow += 5_000;
      const s2 = await clientA.invite("tl-user-b");
      await waitUntil(() => clientB.getPendingInvite()?.id === s2.id);
      await clientB.respond(s2.id, true);
      const s2Offer = await clientA.setOffer(s2.id, [], 100);
      await clientA.lockOffer(s2.id, s2Offer.offerRevision);
      assert.equal((await sharedStore.getSave("tl-user-a", 1))?.save.player.gold, 470, "100G held in escrow");
      gwB.disconnect();
      await waitUntil(() => clientA.isPartnerDisconnected());
      fakeNow += 31_000;
      await tradeSrv.tradeService.sweepExpiredTrades(fakeNow);
      await waitUntil(() => clientA.session?.status === "expired");
      assert.equal((await sharedStore.getSave("tl-user-a", 1))?.save.player.gold, 570, "100G refunded after 30s grace expiry");

      const histRes = await fetch(`${httpEndpoint}/api/trades/history`, {
        headers: { Authorization: "Bearer tok-trader-a-valid-token-1234" },
      });
      assert.equal(histRes.status, 200);
      const histJson = (await histRes.json()) as { logs: Array<{ eventType: string }> };
      assert.ok(histJson.logs.some((l) => l.eventType === "trade_settled"), "GET /api/trades/history returns settled audit log");

      clientA.dispose();
      clientB.dispose();
      gwA.disconnect();
    } finally {
      await tradeSrv.close();
    }

    results.push("PASS · Phase 3.3 Realtime Trade Lifecycle (WS v3, Inspect, 30s Reconnect, Timeout Refund & Crash Recovery)");
  }

  // =========================================================================
  // SUITE 23: PHASE 3.4 FULL TRADE RULES, LIVE COMBAT CANCEL, RACE & AUDIT
  // =========================================================================
  {
    const tradeSuiteLines = await runPhase3TradeTests();
    results.push(...tradeSuiteLines);

    // Live server enforcement: combat/boss/distance/level/untradable + mid-escrow combat auto-cancel
    const liveStore = new MemoryTradeStore();
    const exoticWpn = createItemInstance("exo_wpn_blood_greatsword", 1, 0);
    const validWpn = createItemInstance("wpn_meadow_edge", 1, 1);
    liveStore.setSave(
      "r-user-a",
      sanitizeSaveData({ ...testSave, player: { ...testSave.player, level: 5, gold: 500 }, bag: [exoticWpn, validWpn] })!,
      1
    );
    liveStore.setSave(
      "r-user-b",
      sanitizeSaveData({ ...testSave, player: { ...testSave.player, level: 5, gold: 500 }, bag: [] })!,
      1
    );
    liveStore.setSave(
      "r-user-low",
      sanitizeSaveData({ ...testSave, player: { ...testSave.player, level: 2, gold: 100 }, bag: [] })!,
      1
    );

    const ruleRepo: PlayerDataRepository = {
      async getUsername(uid) {
        if (uid === "r-user-a") return "RuleAlpha";
        if (uid === "r-user-b") return "RuleBeta";
        if (uid === "r-user-low") return "RuleLow";
        return null;
      },
      async getSave(uid, slot) { return liveStore.getSave(uid, slot); },
      async putSave(uid, slot, save, expectedVersion) {
        return liveStore.setSave(uid, save, expectedVersion + 1, slot);
      },
      async cleanupExpiredIdempotencyKeys() { return 0; },
    };

    const ruleSrv = await startCoopServer(0, "127.0.0.1", {
      repository: ruleRepo,
      accountVerifier: {
        async getUserId(tok) {
          if (tok === "tok-rule-alpha-valid-123456") return "r-user-a";
          if (tok === "tok-rule-beta-valid-1234567") return "r-user-b";
          if (tok === "tok-rule-lowlv-valid-123456") return "r-user-low";
          return null;
        },
      },
      tradeStore: liveStore,
    });

    try {
      const wsBase = `ws://127.0.0.1:${ruleSrv.port}`;
      const httpBase = `http://127.0.0.1:${ruleSrv.port}`;
      const openGw = async (tok: string, uid: string, name: string, lv: number, x: number) => {
        const gw = new GameGatewayClient(
          { onStatus: () => {}, onReady: () => {}, onPresence: () => {}, onChat: () => {}, onError: () => {} },
          () => new WebSocket(wsBase) as unknown as WebSocketLike
        );
        await gw.connect("aethel-1", "town", tok);
        gw.sendPresence({
          id: uid, name, isHost: false, classId: "prism_knight", level: lv, hp: 100, maxHp: 100,
          x, y: 1000, facing: 1, facingDir: "down", aimAngle: 0, animState: "idle", attackKind: "punch_1",
          attackProgress: 0, shieldGuard: false, aegisActive: false, buffActive: false, chargePct: 0, walkTime: 0,
          equip: { helmet: null, armor: null, weapon: null, boots: null, accessory: null },
        }, "town");
        await sleep(30);
        return gw;
      };

      const gwA = await openGw("tok-rule-alpha-valid-123456", "r-user-a", "RuleAlpha", 5, 1000);
      const gwB = await openGw("tok-rule-beta-valid-1234567", "r-user-b", "RuleBeta", 5, 1250); // > 96px!
      const gwLow = await openGw("tok-rule-lowlv-valid-123456", "r-user-low", "RuleLow", 2, 1020);

      // Distance > 96px rejected
      const farRes = await fetch(`${httpBase}/api/trade/invite`, {
        method: "POST",
        headers: { Authorization: "Bearer tok-rule-alpha-valid-123456", "Content-Type": "application/json" },
        body: JSON.stringify({ partnerUserId: "r-user-b" }),
      });
      assert.equal(farRes.status, 409, "Trade invite beyond 96px is rejected on live server");

      // Level < 3 rejected
      const lowRes = await fetch(`${httpBase}/api/trade/invite`, {
        method: "POST",
        headers: { Authorization: "Bearer tok-rule-alpha-valid-123456", "Content-Type": "application/json" },
        body: JSON.stringify({ partnerUserId: "r-user-low" }),
      });
      assert.equal(lowRes.status, 403, "Trade invite with level < 3 player is rejected on live server");

      // Move Beta within 96px -> invite succeeds -> untradable exotic rejected -> lock valid offer -> combat auto-cancels & refunds!
      await sleep(90);
      gwB.sendPresence({
        id: "r-user-b", name: "RuleBeta", isHost: false, classId: "prism_knight", level: 5, hp: 100, maxHp: 100,
        x: 1040, y: 1000, facing: 1, facingDir: "down", aimAngle: 0, animState: "idle", attackKind: "punch_1",
        attackProgress: 0, shieldGuard: false, aegisActive: false, buffActive: false, chargePct: 0, walkTime: 0,
        equip: { helmet: null, armor: null, weapon: null, boots: null, accessory: null },
      }, "town");
      await sleep(30);

      const invOk = await fetch(`${httpBase}/api/trade/invite`, {
        method: "POST",
        headers: { Authorization: "Bearer tok-rule-alpha-valid-123456", "Content-Type": "application/json" },
        body: JSON.stringify({ partnerUserId: "r-user-b" }),
      });
      assert.equal(invOk.status, 201);
      const { session: created } = (await invOk.json()) as { session: { id: string } };

      await fetch(`${httpBase}/api/trade/${created.id}/respond`, {
        method: "POST",
        headers: { Authorization: "Bearer tok-rule-beta-valid-1234567", "Content-Type": "application/json" },
        body: JSON.stringify({ accept: true }),
      });

      // Untradable exotic item rejected
      const badOffer = await fetch(`${httpBase}/api/trade/${created.id}/offer`, {
        method: "POST",
        headers: { Authorization: "Bearer tok-rule-alpha-valid-123456", "Content-Type": "application/json" },
        body: JSON.stringify({ items: [{ uid: exoticWpn.uid, qty: 1 }], gold: 0 }),
      });
      assert.equal(badOffer.status, 400, "Drop-only exotic item is rejected on live HTTP /offer");

      // Valid offer + lock -> entering combat via Gateway presence auto-cancels & refunds!
      const okOfferRes = await fetch(`${httpBase}/api/trade/${created.id}/offer`, {
        method: "POST",
        headers: { Authorization: "Bearer tok-rule-alpha-valid-123456", "Content-Type": "application/json" },
        body: JSON.stringify({ items: [{ uid: validWpn.uid, qty: 1 }], gold: 200 }),
      });
      const { session: offered } = (await okOfferRes.json()) as { session: { offerRevision: number } };
      const lockRes = await fetch(`${httpBase}/api/trade/${created.id}/lock`, {
        method: "POST",
        headers: {
          Authorization: "Bearer tok-rule-alpha-valid-123456",
          "Content-Type": "application/json",
          "Idempotency-Key": "66666666-6666-4666-8666-666666666666",
        },
        body: JSON.stringify({ expectedRevision: offered.offerRevision }),
      });
      assert.equal(lockRes.status, 200);
      assert.equal((await liveStore.getSave("r-user-a", 1))?.save.player.gold, 300);

      await sleep(90);
      gwA.sendPresence({
        id: "r-user-a", name: "RuleAlpha", isHost: false, classId: "prism_knight", level: 5, hp: 100, maxHp: 100,
        x: 1000, y: 1000, facing: 1, facingDir: "down", aimAngle: 0, inCombat: true, animState: "attack", attackKind: "punch_1",
        attackProgress: 0.5, shieldGuard: false, aegisActive: false, buffActive: false, chargePct: 0, walkTime: 0,
        equip: { helmet: null, armor: null, weapon: null, boots: null, accessory: null },
      }, "town");
      await waitUntil(() => liveStore.getHolding(created.id, "r-user-a")?.status === "refunded");
      assert.equal((await liveStore.getSave("r-user-a", 1))?.save.player.gold, 500, "Combat entry auto-cancels trade and refunds escrow");

      gwA.disconnect();
      gwB.disconnect();
      gwLow.disconnect();
    } finally {
      await ruleSrv.close();
    }
  }

  // =========================================================================
  // SUITE 24: PHASE 3.5 GUILD CORE, ROLES, PERMISSIONS & LIVE CREATION ROUTES
  // =========================================================================
  {
    assert.equal(GUILD_CREATE_MIN_LEVEL, 5);
    assert.equal(GUILD_CREATE_COST_GOLD, 500);
    assert.equal(hasGuildPermission("leader", "disband"), true);
    assert.equal(hasGuildPermission("officer", "disband"), false);
    assert.equal(hasGuildPermission("officer", "kick"), true);
    assert.equal(hasGuildPermission("veteran", "kick"), false);
    assert.equal(canManageTargetRole("officer", "veteran"), true);
    assert.equal(canManageTargetRole("officer", "officer"), false);
    assert.equal(canAssignTargetRole("officer", "member", "veteran"), true);
    assert.equal(canAssignTargetRole("officer", "veteran", "officer"), false);

    const gSaves = new Map<string, PlayerSaveRecord>();
    gSaves.set("g-leader", {
      save: sanitizeSaveData({ ...testSave, player: { ...testSave.player, name: "GuildFounder", level: 6, gold: 900 } })!,
      version: 1,
      updatedAt: new Date().toISOString(),
    });
    gSaves.set("g-low", {
      save: sanitizeSaveData({ ...testSave, player: { ...testSave.player, name: "LowNovice", level: 4, gold: 900 } })!,
      version: 1,
      updatedAt: new Date().toISOString(),
    });

    const gRepo: PlayerDataRepository = {
      async getUsername(uid) {
        return uid === "g-leader" ? "GuildFounder" : uid === "g-low" ? "LowNovice" : null;
      },
      async getSave(uid) { return gSaves.get(uid) ?? null; },
      async putSave(uid, _slot, save, expectedVersion) {
        const cur = gSaves.get(uid);
        if ((cur?.version ?? 0) !== expectedVersion) throw new PlayerDataError("Conflict", 409);
        const rec = { save: sanitizeSaveData(save)!, version: expectedVersion + 1, updatedAt: new Date().toISOString() };
        gSaves.set(uid, rec);
        return rec;
      },
      async cleanupExpiredIdempotencyKeys() { return 0; },
    };

    const gSrv = await startCoopServer(0, "127.0.0.1", {
      repository: gRepo,
      accountVerifier: {
        async getUserId(tok) {
          if (tok === "tok-guild-founder-valid-1234") return "g-leader";
          if (tok === "tok-guild-lowlvl-valid-1234") return "g-low";
          return null;
        },
      },
    });

    try {
      const api = `http://127.0.0.1:${gSrv.port}`;
      // Level < 5 blocked
      const lowCreate = await fetch(`${api}/api/guilds`, {
        method: "POST",
        headers: {
          Authorization: "Bearer tok-guild-lowlvl-valid-1234",
          "Content-Type": "application/json",
          "Idempotency-Key": "77777777-7777-4777-8777-777777777771",
        },
        body: JSON.stringify({ name: "Novice Clan", tag: "NOV" }),
      });
      assert.equal(lowCreate.status, 403, "Level < 5 cannot create guild");

      // Valid create deducts 500G, increments save version, and is idempotent
      const createKey = "77777777-7777-4777-8777-777777777772";
      const okCreate = await fetch(`${api}/api/guilds`, {
        method: "POST",
        headers: {
          Authorization: "Bearer tok-guild-founder-valid-1234",
          "Content-Type": "application/json",
          "Idempotency-Key": createKey,
        },
        body: JSON.stringify({ name: "Hội Lăng Kính", tag: "hlk", joinMode: "approval", minLevel: 5 }),
      });
      assert.equal(okCreate.status, 201);
      const createdJson = (await okCreate.json()) as { guild: { id: string; tag: string }; version: number; save: SaveDataV2 };
      assert.equal(createdJson.guild.tag, "HLK");
      assert.equal(createdJson.save.player.gold, 400, "500G creation cost deducted atomically");
      assert.equal(createdJson.version, 2);

      // Replay with same Idempotency-Key does not double-charge
      const replayCreate = await fetch(`${api}/api/guilds`, {
        method: "POST",
        headers: {
          Authorization: "Bearer tok-guild-founder-valid-1234",
          "Content-Type": "application/json",
          "Idempotency-Key": createKey,
        },
        body: JSON.stringify({ name: "Hội Lăng Kính", tag: "hlk", joinMode: "approval", minLevel: 5 }),
      });
      assert.equal(replayCreate.status, 201);
      assert.equal(gSaves.get("g-leader")?.save.player.gold, 400);

      // GET /api/guilds/me & GET /api/guilds/:id
      const meRes = await fetch(`${api}/api/guilds/me`, {
        headers: { Authorization: "Bearer tok-guild-founder-valid-1234" },
      });
      assert.equal(meRes.status, 200);
      const meJson = (await meRes.json()) as { guild: { id: string } | null; member: { role: string } | null };
      assert.equal(meJson.guild?.id, createdJson.guild.id);
      assert.equal(meJson.member?.role, "leader");

      const detailPublic = await fetch(`${api}/api/guilds/${createdJson.guild.id}`);
      assert.equal(detailPublic.status, 200, "Public GET /api/guilds/:id returns guild details");
    } finally {
      await gSrv.close();
    }

    results.push("PASS · Phase 3.5 Guild Core Schema, Role Permissions, RLS Plan(37) & Creation Routes");
  }

  // =========================================================================
  // SUITE 25: PHASE 3.6 GUILD MEMBERSHIP, PROGRESSION, CLIENT & WS EVENTS
  // =========================================================================
  {
    const coreLines = await runPhase3GuildCoreTests();
    results.push(...coreLines);

    const gSaves = new Map<string, PlayerSaveRecord>();
    gSaves.set("gm-leader", {
      save: sanitizeSaveData({ ...testSave, player: { ...testSave.player, name: "GuildMaster", level: 10, gold: 1500 } })!,
      version: 1,
      updatedAt: new Date().toISOString(),
    });
    gSaves.set("gm-member", {
      save: sanitizeSaveData({ ...testSave, player: { ...testSave.player, name: "GuildRecruit", level: 8, gold: 600 } })!,
      version: 1,
      updatedAt: new Date().toISOString(),
    });
    gSaves.set("gm-vet", {
      save: sanitizeSaveData({ ...testSave, player: { ...testSave.player, name: "GuildVet", level: 9, gold: 600 } })!,
      version: 1,
      updatedAt: new Date().toISOString(),
    });

    const gRepo: PlayerDataRepository = {
      async getUsername(uid) {
        if (uid === "gm-leader") return "GuildMaster";
        if (uid === "gm-member") return "GuildRecruit";
        if (uid === "gm-vet") return "GuildVet";
        return null;
      },
      async getSave(uid) { return gSaves.get(uid) ?? null; },
      async putSave(uid, _slot, save, expectedVersion) {
        const cur = gSaves.get(uid);
        if ((cur?.version ?? 0) !== expectedVersion) throw new PlayerDataError("Conflict", 409);
        const rec = { save: sanitizeSaveData(save)!, version: expectedVersion + 1, updatedAt: new Date().toISOString() };
        gSaves.set(uid, rec);
        return rec;
      },
      async cleanupExpiredIdempotencyKeys() { return 0; },
    };

    const gSrv = await startCoopServer(0, "127.0.0.1", {
      repository: gRepo,
      accountVerifier: {
        async getUserId(tok) {
          if (tok === "tok-gm-leader-valid-1234") return "gm-leader";
          if (tok === "tok-gm-member-valid-1234") return "gm-member";
          if (tok === "tok-gm-vet-valid-1234") return "gm-vet";
          return null;
        },
      },
    });

    try {
      const apiBase = `http://127.0.0.1:${gSrv.port}`;
      const wsUrl = `ws://127.0.0.1:${gSrv.port}`;
      const wsEventsLeader: string[] = [];
      const wsEventsRecruit: string[] = [];
      const makeWsFactory = () => (url: string) => new WebSocket(url === "/ws" ? wsUrl : wsUrl) as unknown as WebSocketLike;

      const gwLeader = new GameGatewayClient({
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: () => {},
        onError: () => {},
        onGuildEvent: (ev) => wsEventsLeader.push(ev.type),
      }, makeWsFactory());

      const gwRecruit = new GameGatewayClient({
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: () => {},
        onError: () => {},
        onGuildEvent: (ev) => wsEventsRecruit.push(ev.type),
      }, makeWsFactory());

      await gwLeader.connect("aethel-1", "town", "tok-gm-leader-valid-1234");
      await gwRecruit.connect("aethel-1", "town", "tok-gm-member-valid-1234");

      let syncedLeaderVer = 0;
      const leaderClient = new GuildClient(
        { accessToken: async () => "tok-gm-leader-valid-1234" },
        fetch,
        apiBase,
        (sync) => { syncedLeaderVer = sync.version; }
      );
      const recruitClient = new GuildClient(
        { accessToken: async () => "tok-gm-member-valid-1234" },
        fetch,
        apiBase
      );
      const vetClient = new GuildClient(
        { accessToken: async () => "tok-gm-vet-valid-1234" },
        fetch,
        apiBase
      );

      const created = await leaderClient.createGuild({
        name: "Hội Tinh Quang",
        tag: "htq",
        joinMode: "approval",
        minLevel: 5,
        motd: "Ánh sáng vĩnh hằng",
      });
      assert.equal(syncedLeaderVer, 2);

      const searched = await recruitClient.searchGuilds({ query: "Tinh" });
      assert.equal(searched.length, 1);
      assert.equal(searched[0]!.tag, "HTQ");

      // Apply + approve flow
      const applied = await recruitClient.applyToGuild(created.guild.id, "Cho mình vào bang!");
      assert.equal(applied.joined, false);
      assert.ok(applied.application);
      await waitUntil(() => wsEventsLeader.includes("application_received"));

      const reviewed = await leaderClient.reviewApplication(created.guild.id, applied.application.id, true);
      assert.equal(reviewed.approved, true);
      await waitUntil(() => wsEventsRecruit.includes("application_reviewed") && wsEventsRecruit.includes("member_joined"));

      // Invite by username + accept flow
      const invited = await leaderClient.invitePlayer(created.guild.id, { userId: "gm-vet", message: "Mời chiến hữu" });
      assert.equal(invited.kind, "invite");
      const acceptedInv = await vetClient.respondToInvite(created.guild.id, invited.id, true);
      assert.equal(acceptedInv.accepted, true);

      // Promote recruit -> officer, update settings, transfer leadership, logs, leave & disband
      const promoted = await leaderClient.promoteOrDemoteMember(created.guild.id, "gm-member", "officer");
      assert.equal(promoted.member.role, "officer");

      const updatedGuild = await recruitClient.updateSettings(created.guild.id, { motd: "MOTD mới từ Phó Bang" });
      assert.equal(updatedGuild.motd, "MOTD mới từ Phó Bang");

      await recruitClient.kickMember(created.guild.id, "gm-vet", "Test kick");
      const transferred = await leaderClient.transferLeadership(created.guild.id, "gm-member");
      assert.equal(transferred.newLeaderId, "gm-member");

      const logs = await recruitClient.getLogs(created.guild.id, { limit: 20 });
      assert.ok(logs.some((l) => l.action === "leader_transferred"));

      const left = await leaderClient.leaveGuild(created.guild.id);
      assert.equal(left.left, true);
      assert.equal(left.disbanded, false);

      const disbanded = await recruitClient.disbandGuild(created.guild.id);
      assert.equal(disbanded.disbanded, true);

      gwLeader.disconnect();
      gwRecruit.disconnect();
    } finally {
      await gSrv.close();
    }

    results.push("PASS · Phase 3.6 Live GuildClient Membership, Approvals, Transfers, Logs & WS Events");
  }

  // =========================================================================
  // SUITE 26: PHASE 3.7 GUILD VAULT, ROLE QUOTAS, RLS PLAN(46) & LIVE SYNC
  // =========================================================================
  {
    assert.equal(VAULT_ROLE_DAILY_LIMITS.leader.maxItems, DAILY_VAULT_LIMITS.leader.itemsPerDay);
    assert.equal(VAULT_ROLE_DAILY_LIMITS.officer.maxGold, DAILY_VAULT_LIMITS.officer.goldPerDay);
    assert.equal(VAULT_ROLE_DAILY_LIMITS.veteran.maxItems, DAILY_VAULT_LIMITS.veteran.itemsPerDay);
    assert.equal(VAULT_ROLE_DAILY_LIMITS.member.maxItems, 0);
    assert.equal(isGuildVaultItemTradable("mat_iron_ore").tradable, true);
    assert.equal(isGuildVaultItemTradable("wp_starfall_blade").tradable, false);

    const vaultSql = fs.readFileSync(
      path.resolve("supabase/migrations/20261204102000_phase3_guild_vault_missions.sql"),
      "utf8"
    );
    assert.ok(vaultSql.includes("alter table public.guild_vault_items enable row level security"));
    assert.ok(vaultSql.includes("alter table public.guild_vault_logs enable row level security"));
    assert.ok(vaultSql.includes("create or replace function public.guild_vault_transfer_atomic"));

    const vSaves = new Map<string, PlayerSaveRecord>();
    vSaves.set("gv-leader", {
      save: sanitizeSaveData({
        ...testSave,
        player: { ...testSave.player, name: "VaultLeader", level: 12, gold: 5_000 },
        bag: [
          { uid: "ore_stack_1", defId: "mat_iron_ore", qty: 10, enhanceLevel: 0 },
          { uid: "hidden_blade_1", defId: "wp_starfall_blade", qty: 1, enhanceLevel: 0 },
        ],
      })!,
      version: 1,
      updatedAt: new Date().toISOString(),
    });
    vSaves.set("gv-member", {
      save: sanitizeSaveData({
        ...testSave,
        player: { ...testSave.player, name: "VaultMember", level: 8, gold: 1_000 },
        bag: [],
      })!,
      version: 1,
      updatedAt: new Date().toISOString(),
    });

    const vRepo: PlayerDataRepository = {
      async getUsername(uid) {
        return uid === "gv-leader" ? "VaultLeader" : uid === "gv-member" ? "VaultMember" : null;
      },
      async getSave(uid) { return vSaves.get(uid) ?? null; },
      async putSave(uid, _slot, save, expectedVersion) {
        const cur = vSaves.get(uid);
        if ((cur?.version ?? 0) !== expectedVersion) throw new PlayerDataError("Conflict", 409);
        const rec = { save: sanitizeSaveData(save)!, version: expectedVersion + 1, updatedAt: new Date().toISOString() };
        vSaves.set(uid, rec);
        return rec;
      },
      async cleanupExpiredIdempotencyKeys() { return 0; },
    };

    const vSrv = await startCoopServer(0, "127.0.0.1", {
      repository: vRepo,
      accountVerifier: {
        async getUserId(tok) {
          if (tok === "tok-gv-leader-valid-123456") return "gv-leader";
          if (tok === "tok-gv-member-valid-123456") return "gv-member";
          return null;
        },
      },
    });

    try {
      const apiBase = `http://127.0.0.1:${vSrv.port}`;
      const wsUrl = `ws://127.0.0.1:${vSrv.port}`;
      const wsSyncReasons: string[] = [];
      const gwLeader = new GameGatewayClient({
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: () => {},
        onError: () => {},
        onSaveSync: (sync) => wsSyncReasons.push(sync.reason),
      }, () => new WebSocket(wsUrl) as unknown as WebSocketLike);
      await gwLeader.connect("aethel-1", "town", "tok-gv-leader-valid-123456");

      const leaderClient = new GuildClient({ accessToken: async () => "tok-gv-leader-valid-123456" }, fetch, apiBase);
      const memberClient = new GuildClient({ accessToken: async () => "tok-gv-member-valid-123456" }, fetch, apiBase);

      const { guild } = await leaderClient.createGuild({ name: "Kho Báu Lăng Kính", tag: "KBLK", joinMode: "open" });
      await memberClient.applyToGuild(guild.id);

      // Untradable hidden item rejected
      await assert.rejects(
        () => leaderClient.depositVaultItem(guild.id, "hidden_blade_1", 1),
        (err: unknown) => err instanceof GuildApiError && err.status === 400
      );

      // Deposit 6 copper ore + 1500G with idempotent replay check
      const depGoldKey = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";
      const depGold1 = await leaderClient.depositVaultGold(guild.id, 1_500, depGoldKey);
      const depGold2 = await leaderClient.depositVaultGold(guild.id, 1_500, depGoldKey);
      assert.equal(depGold1.vault.goldTreasury, 1_500);
      assert.equal(depGold2.vault.goldTreasury, 1_500, "Idempotent replay does not double-deposit gold");

      const depItem = await leaderClient.depositVaultItem(guild.id, "ore_stack_1", 6);
      assert.equal(depItem.vault.items.length, 1);
      assert.equal(depItem.vault.items[0]!.item.qty, 6);
      await waitUntil(() => wsSyncReasons.includes("guild_vault"));

      // Member role (0 daily quota) CANNOT withdraw gold or items
      await assert.rejects(
        () => memberClient.withdrawVaultGold(guild.id, 100),
        (err: unknown) => err instanceof GuildApiError && err.status === 403
      );
      await assert.rejects(
        () => memberClient.withdrawVaultItem(guild.id, depItem.vault.items[0]!.id, 1),
        (err: unknown) => err instanceof GuildApiError && err.status === 403
      );

      // Promote member -> veteran (3 items/day, 10k gold/day) and withdraw 2 ore + 400G
      await leaderClient.promoteOrDemoteMember(guild.id, "gv-member", "veteran");
      const wdItem = await memberClient.withdrawVaultItem(guild.id, depItem.vault.items[0]!.id, 2);
      assert.equal(wdItem.vault.items[0]!.item.qty, 4);
      assert.equal(wdItem.vault.myDailyQuota?.itemsUsed, 1);
      const wdGold = await memberClient.withdrawVaultGold(guild.id, 400);
      assert.equal(wdGold.vault.goldTreasury, 1_100);
      assert.equal(vSaves.get("gv-member")?.save.player.gold, 1_400);

      // Verify guild details reflect updated goldTreasury via bridge
      const details = await leaderClient.getGuildDetails(guild.id);
      assert.equal(details.guild.goldTreasury, 1_100);

      gwLeader.disconnect();
    } finally {
      await vSrv.close();
    }

    results.push("PASS · Phase 3.7 Guild Vault, Role Withdrawal Quotas, RLS Plan(46) & WS Save Sync");
  }

  // =========================================================================
  // SUITE 27: PHASE 3.8 GUILD MISSIONS, RANKINGS, GAMEPLAY TRIGGERS & GUILD CHAT
  // =========================================================================
  {
    await runPhase3GuildVaultMissionsTests(results);

    const mSaves = new Map<string, PlayerSaveRecord>();
    for (const [uid, name] of [
      ["gm8-leader-a", "AlphaBoss"],
      ["gm8-ally-a", "AlphaAlly"],
      ["gm8-leader-b", "BetaBoss"],
      ["gm8-solo", "SoloHero"],
    ] as const) {
      mSaves.set(uid, {
        save: sanitizeSaveData({
          ...testSave,
          player: { ...testSave.player, name, level: 25, gold: 5_000 },
          bag: [],
        })!,
        version: 1,
        updatedAt: new Date().toISOString(),
      });
    }

    let rollCounter = 0;
    const mRepo: PlayerDataRepository = {
      async getUsername(uid) {
        if (uid === "gm8-leader-a") return "AlphaBoss";
        if (uid === "gm8-ally-a") return "AlphaAlly";
        if (uid === "gm8-leader-b") return "BetaBoss";
        if (uid === "gm8-solo") return "SoloHero";
        return null;
      },
      async getSave(uid) { return mSaves.get(uid) ?? null; },
      async putSave(uid, _slot, save, expectedVersion) {
        const cur = mSaves.get(uid);
        if ((cur?.version ?? 0) !== expectedVersion) throw new PlayerDataError("Conflict", 409);
        const rec = { save: sanitizeSaveData(save)!, version: expectedVersion + 1, updatedAt: new Date().toISOString() };
        mSaves.set(uid, rec);
        return rec;
      },
      async cleanupExpiredIdempotencyKeys() { return 0; },
      async getLootPityState() {
        return { pityCounters: {}, totalRolls: 0, updatedAt: new Date().toISOString() };
      },
      async commitLootRoll(input) {
        rollCounter += 1;
        return {
          rollId: `roll-m8-${rollCounter}`,
          mapId: input.mapId,
          sourceKind: input.sourceKind,
          sourceId: input.sourceId,
          drops: input.drops,
          goldBonus: input.goldBonus,
          pityCounters: input.nextPityCounters,
          totalRolls: rollCounter,
          updatedAt: new Date().toISOString(),
          serverAuthoritative: true,
        };
      },
    };

    const mSrv = await startCoopServer(0, "127.0.0.1", {
      repository: mRepo,
      accountVerifier: {
        async getUserId(tok) {
          if (tok === "tok-gm8-leader-a-valid-1234") return "gm8-leader-a";
          if (tok === "tok-gm8-ally-a-valid-1234") return "gm8-ally-a";
          if (tok === "tok-gm8-leader-b-valid-1234") return "gm8-leader-b";
          if (tok === "tok-gm8-solo-valid-123456") return "gm8-solo";
          return null;
        },
      },
    });

    try {
      const apiBase = `http://127.0.0.1:${mSrv.port}`;
      const wsUrl = `ws://127.0.0.1:${mSrv.port}`;
      const makeWs = () => () => new WebSocket(wsUrl) as unknown as WebSocketLike;

      const chatLeaderA: string[] = [];
      const chatAllyA: string[] = [];
      const chatLeaderB: string[] = [];
      const chatSolo: string[] = [];
      const soloErrors: string[] = [];
      const presenceTagsOnAlly: string[] = [];

      const gwLeaderA = new GameGatewayClient({
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: (m) => { if (m.channel === "guild") chatLeaderA.push(`${m.senderName}:${m.text}`); },
        onError: () => {},
      }, makeWs());
      const gwAllyA = new GameGatewayClient({
        onStatus: () => {},
        onReady: () => {},
        onPresence: (ev) => {
          if (ev.action === "upsert" && ev.player.guildTag) presenceTagsOnAlly.push(ev.player.guildTag);
        },
        onChat: (m) => { if (m.channel === "guild") chatAllyA.push(`${m.senderName}:${m.text}`); },
        onError: () => {},
      }, makeWs());
      const gwLeaderB = new GameGatewayClient({
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: (m) => { if (m.channel === "guild") chatLeaderB.push(`${m.senderName}:${m.text}`); },
        onError: () => {},
      }, makeWs());
      const gwSolo = new GameGatewayClient({
        onStatus: () => {},
        onReady: () => {},
        onPresence: () => {},
        onChat: (m) => { if (m.channel === "guild") chatSolo.push(`${m.senderName}:${m.text}`); },
        onError: (e) => soloErrors.push(e),
      }, makeWs());

      await gwLeaderA.connect("aethel-1", "town", "tok-gm8-leader-a-valid-1234");
      await gwAllyA.connect("aethel-1", "town", "tok-gm8-ally-a-valid-1234");
      await gwLeaderB.connect("aethel-1", "town", "tok-gm8-leader-b-valid-1234");
      await gwSolo.connect("aethel-1", "town", "tok-gm8-solo-valid-123456");

      const clientLeaderA = new GuildClient({ accessToken: async () => "tok-gm8-leader-a-valid-1234" }, fetch, apiBase);
      const clientAllyA = new GuildClient({ accessToken: async () => "tok-gm8-ally-a-valid-1234" }, fetch, apiBase);
      const clientLeaderB = new GuildClient({ accessToken: async () => "tok-gm8-leader-b-valid-1234" }, fetch, apiBase);

      const gA = await clientLeaderA.createGuild({ name: "Thiên Tinh Hội", tag: "TTH", joinMode: "open" });
      await clientAllyA.applyToGuild(gA.guild.id);
      const gB = await clientLeaderB.createGuild({ name: "Hắc Nguyệt Hội", tag: "HNH", joinMode: "open" });
      await sleep(30);

      // Presence stamps server-authoritative guildTag onto PlayerNetSnapshot
      gwLeaderA.sendPresence({
        id: "gm8-leader-a", name: "AlphaBoss", isHost: false, classId: "prism_knight", level: 25, hp: 100, maxHp: 100,
        x: 1000, y: 1000, facing: 1, facingDir: "down", aimAngle: 0, animState: "idle", attackKind: "punch_1",
        attackProgress: 0, shieldGuard: false, aegisActive: false, buffActive: false, chargePct: 0, walkTime: 0,
        equip: { helmet: null, armor: null, weapon: null, boots: null, accessory: null },
      }, "town");
      await waitUntil(() => presenceTagsOnAlly.includes("TTH"));
      assert.ok(presenceTagsOnAlly.includes("TTH"), "Gateway presence stamps server-authoritative guildTag");

      // Move AllyA to a DIFFERENT map ('beach') and verify Guild Chat still delivers across maps ONLY to Guild A!
      gwAllyA.selectMap("beach");
      await sleep(40);
      gwLeaderA.sendChat("guild", "Tập hợp đánh Boss lúc 20h! <b>AE</b>");
      await waitUntil(() => chatAllyA.length === 1 && chatLeaderA.length === 1);
      assert.deepEqual(chatAllyA, ["AlphaBoss:Tập hợp đánh Boss lúc 20h! AE"]);
      assert.equal(chatLeaderB.length, 0, "Cross-guild isolation: Guild B never sees Guild A chat");
      assert.equal(chatSolo.length, 0, "Guildless player never sees Guild A chat");

      // Guildless player sending guild chat gets clear error
      gwSolo.sendChat("guild", "Xin chào");
      await waitUntil(() => soloErrors.some((e) => e.includes("Bang Hội")));

      // Server gameplay triggers: 2 boss kills + 500G vault deposit -> complete daily_defeat_boss & daily_guild_contribute
      await clientLeaderA.depositVaultGold(gA.guild.id, 600);
      gwLeaderA.selectMap("ruins");
      await sleep(30);
      for (const idem of [
        "dddddddd-dddd-4ddd-8ddd-ddddddddddd1",
        "dddddddd-dddd-4ddd-8ddd-ddddddddddd2",
      ]) {
        const rollRes = await fetch(`${apiBase}/api/loot/roll`, {
          method: "POST",
          headers: {
            Authorization: "Bearer tok-gm8-leader-a-valid-1234",
            "Content-Type": "application/json",
            "Idempotency-Key": idem,
          },
          body: JSON.stringify({
            mapId: "ruins",
            sourceKind: "boss",
            sourceId: "boss_the_eraser",
            playerLevel: 25,
          }),
        });
        assert.equal(rollRes.status, 200);
      }

      const missionsRes = await clientLeaderA.getMissions(gA.guild.id);
      const bossMission = missionsRes.missions.find((m) => m.missionDefId === "daily_defeat_boss");
      const contribMission = missionsRes.missions.find((m) => m.missionDefId === "daily_guild_contribute");
      assert.equal(bossMission?.progress, 2, "2 server boss loot rolls complete daily_defeat_boss");
      assert.equal(contribMission?.progress, 500, "600G vault deposit caps daily_guild_contribute at 500");

      // Member role cannot claim mission; Leader claims via both POST /missions & POST /missions/:id/claim
      await assert.rejects(
        () => clientAllyA.claimMission(gA.guild.id, "daily_defeat_boss"),
        (err: unknown) => err instanceof GuildApiError && err.status === 403
      );
      const claimed1 = await clientLeaderA.claimMission(gA.guild.id, "daily_defeat_boss");
      assert.ok(claimed1.guild.xp >= 180);

      const claimPathRes = await fetch(`${apiBase}/api/guilds/${gA.guild.id}/missions/daily_guild_contribute/claim`, {
        method: "POST",
        headers: {
          Authorization: "Bearer tok-gm8-leader-a-valid-1234",
          "Idempotency-Key": "dddddddd-dddd-4ddd-8ddd-ddddddddddd3",
        },
      });
      assert.equal(claimPathRes.status, 200);

      // Public GET /api/guilds/rankings orders TTH (#1, higher XP/contribution) ahead of HNH (#2)
      const rankings = await clientLeaderB.getRankings(10);
      assert.equal(rankings.length, 2);
      assert.equal(rankings[0]!.guildId, gA.guild.id);
      assert.equal(rankings[1]!.guildId, gB.guild.id);
      assert.ok(rankings[0]!.emblem.icon);

      gwLeaderA.disconnect();
      gwAllyA.disconnect();
      gwLeaderB.disconnect();
      gwSolo.disconnect();
    } finally {
      await mSrv.close();
    }

    results.push("PASS · Phase 3.8 Live Guild Missions, Gameplay Triggers, Rankings & Cross-Guild Chat Isolation");
  }

  // =========================================================================
  // SUITE 28: PHASE 3.9 16-BIT TRADE & GUILD UI, [G] GUILD / [K] GACHA & HYDRATION
  // =========================================================================
  {
    runPhase3UiTests(results);

    const indexHtml = fs.readFileSync(path.resolve("index.html"), "utf8");
    assert.ok(indexHtml.includes('id="hud-btn-guild"'), "HUD toolbar includes #hud-btn-guild");
    assert.ok(indexHtml.includes("G·BANG"), "HUD Guild button shows G·BANG");
    assert.ok(indexHtml.includes("K·GACHA"), "HUD Gacha button updated to K·GACHA");
    assert.ok(
      indexHtml.includes('id="slot-gacha"') && indexHtml.includes('<span class="key-cap">K</span>'),
      "Bottom Gacha hotbar slot keycap updated to K"
    );

    const nearAltar = findNearestInteractable(
      GACHA_ALTAR_POS.tx * TILE_SIZE + 8,
      GACHA_ALTAR_POS.ty * TILE_SIZE + 8,
      new ColorRestorationSystem(),
      [],
      []
    );
    assert.equal(nearAltar?.kind, "gacha_altar");
    assert.ok(nearAltar?.prompt.includes("[F]") && nearAltar?.prompt.includes("[K]"), "Gacha Altar prompt preserves [F] and hints [K]");

    results.push("PASS · Phase 3.9 Responsive 16-Bit Trade & Guild UI, [G] Guild / [K] Gacha & HUD Wiring");
  }

  // =========================================================================
  // SUITE 29: PHASE 3.10 FULL E2E TRADE & GUILD INTEGRATION SUITE (10/10)
  // =========================================================================
  {
    const e2eLines = await runPhase3E2ESuite();
    results.push(...e2eLines);
  }

  // =========================================================================
  // SUITE 30: PHASE 7.2 PERSISTENT MAILBOX & FULL-BAG-SAFE CLAIMS
  // =========================================================================
  {
    const mailboxLines = await runPhase7MailboxTests();
    results.push(...mailboxLines);

    const saves = new Map<string, PlayerSaveRecord>();
    const fullBag = Array.from({ length: 39 }, (_, i) => ({
      uid: `mb_fill_${i}`,
      defId: "wpn_meadow_edge",
      qty: 1,
      enhanceLevel: 0,
      pityBonus: 0,
    }));
    fullBag.push({
      uid: "mb_pot_stack",
      defId: "pot_hp",
      qty: 2,
      enhanceLevel: 0,
      pityBonus: 0,
    });
    const initialSave = sanitizeSaveData({
      ...testSave,
      player: { ...testSave.player, name: "MailTester", gold: 50 },
      bagCapacity: 40,
      bag: fullBag,
    })!;
    saves.set("mb-user-1:1", {
      save: initialSave,
      version: 3,
      updatedAt: new Date(1_765_000_000_000).toISOString(),
    });

    const mbRepo: PlayerDataRepository = {
      async getUsername(uid) {
        return uid === "mb-user-1" ? "MailTester" : null;
      },
      async getSave(uid, slot) {
        return saves.get(`${uid}:${slot}`) ?? null;
      },
      async putSave(uid, slot, save, expectedVersion) {
        const key = `${uid}:${slot}`;
        const cur = saves.get(key);
        if ((cur?.version ?? 0) !== expectedVersion) {
          throw new PlayerDataError("Conflict", 409);
        }
        const next: PlayerSaveRecord = {
          save,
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

    let cleanupHits = 0;
    const srv = await startCoopServer(0, "127.0.0.1", {
      repository: mbRepo,
      accountVerifier: {
        async getUserId(tok) {
          return tok === "tok-mailbox-valid-123456" ? "mb-user-1" : null;
        },
      },
      maintenanceToken: "maint-mail-test-secret-1234",
      mailboxStore: (() => {
        const inner = new MemoryMailboxStore({
          saveAdapter: {
            getSave: (uid, slot) => mbRepo.getSave(uid, slot),
            putSave: (uid, slot, save, expectedVersion, idempotencyKey) =>
              mbRepo.putSave(uid, slot, save, expectedVersion, idempotencyKey),
          },
        });
        return {
          sendMail: inner.sendMail.bind(inner),
          listMail: inner.listMail.bind(inner),
          markRead: inner.markRead.bind(inner),
          claimMailAtomic: inner.claimMailAtomic.bind(inner),
          claimAllAtomic: inner.claimAllAtomic.bind(inner),
          cleanupExpiredIdempotencyKeys: async () => {
            cleanupHits += 1;
            return 2;
          },
        };
      })(),
    });

    try {
      const apiBase = `http://127.0.0.1:${srv.port}`;
      const wsBase = `ws://127.0.0.1:${srv.port}`;
      const wsSaveSyncs: Array<{ version: number; gold: number; reason: string }> = [];
      const gw = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {},
          onPresence: () => {},
          onChat: () => {},
          onError: () => {},
          onSaveSync: (sync) => {
            wsSaveSyncs.push({
              version: sync.version,
              gold: sync.save.player.gold,
              reason: sync.reason,
            });
          },
        },
        () => new WebSocket(wsBase) as unknown as WebSocketLike
      );
      await gw.connect("aethel-1", "town", "tok-mailbox-valid-123456");

      const mail1 = (
        await srv.mailboxService.sendMail({
          userId: "mb-user-1",
          sourceKind: "system",
          sourceRef: "live_p72_1",
          title: "Quà Tân Thủ",
          body: "Chứa vàng, bình máu và kiếm",
          attachments: {
            gold: 150,
            items: [
              { defId: "pot_hp", qty: 5 },
              { defId: "wpn_meadow_edge", qty: 1 },
            ],
          },
        })
      ).mail;
      await srv.mailboxService.sendMail({
        userId: "mb-user-1",
        sourceKind: "system",
        sourceRef: "live_p72_2",
        title: "Quà Thứ Hai",
        body: "Vàng + Trượng Thạch Anh",
        attachments: {
          gold: 25,
          items: [{ defId: "wpn_amber_fury", qty: 1 }],
        },
      });

      const clientSyncs: number[] = [];
      const mbClient = new MailboxClient(
        { accessToken: async () => "tok-mailbox-valid-123456" },
        {
          apiBase,
          onSaveSync: (_save, ver) => clientSyncs.push(ver),
        }
      );

      const list1 = await mbClient.listMail();
      assert.equal(list1.mails.length, 2);
      assert.equal(list1.unreadCount, 2);
      assert.equal(list1.claimableCount, 2);

      await mbClient.markRead(mail1.id);
      const list2 = await mbClient.listMail();
      assert.equal(list2.unreadCount, 1);

      const claimKey1 = randomUUID();
      const claim1 = await mbClient.claimMail(mail1.id, claimKey1);
      assert.equal(claim1.partialClaim, true);
      assert.equal(claim1.fullyClaimed, false);
      assert.equal(claim1.claimedGold, 150);
      assert.equal(claim1.remainingItems.length, 1);
      assert.equal(claim1.remainingItems[0]?.defId, "wpn_meadow_edge");
      assert.equal(claim1.save.player.gold, 200);
      assert.equal(claim1.save.bag.find((i) => i.uid === "mb_pot_stack")?.qty, 7);
      assert.equal(claim1.version, 4);
      assert.deepEqual(clientSyncs, [4]);

      const waitWsSync = async (expectedCount: number) => {
        for (let i = 0; i < 40 && wsSaveSyncs.length < expectedCount; i += 1) {
          await new Promise((r) => setTimeout(r, 15));
        }
      };
      await waitWsSync(1);
      assert.deepEqual(wsSaveSyncs[0], { version: 4, gold: 200, reason: "mailbox" });

      // Idempotent replay with same key must not duplicate rewards or emit extra save_sync
      const replay1 = await mbClient.claimMail(mail1.id, claimKey1);
      assert.equal(replay1.version, 4);
      assert.equal(replay1.save.player.gold, 200);

      // Missing Idempotency-Key fails cleanly with 400
      const badRes = await fetch(`${apiBase}/api/mail/${mail1.id}/claim`, {
        method: "POST",
        headers: { Authorization: "Bearer tok-mailbox-valid-123456" },
      });
      assert.equal(badRes.status, 400);

      // Claim-all transfers remaining gold from mail2 while preserving unfitting weapons
      const claimAllRes = await mbClient.claimAll(randomUUID());
      assert.equal(claimAllRes.claimedMailCount, 1);
      assert.equal(claimAllRes.totalClaimedGold, 25);
      assert.equal(claimAllRes.remainingItemsCount, 2);
      assert.equal(claimAllRes.save.player.gold, 225);
      assert.equal(claimAllRes.version, 5);
      await waitWsSync(2);
      assert.deepEqual(wsSaveSyncs[1], { version: 5, gold: 225, reason: "mailbox" });

      // Calling claim-all again when nothing fits must not increment version or emit WS save_sync
      const noOpAll = await mbClient.claimAll(randomUUID());
      assert.equal(noOpAll.claimedMailCount, 0);
      assert.equal(noOpAll.version, 5);
      await new Promise((r) => setTimeout(r, 40));
      assert.equal(wsSaveSyncs.length, 2);

      // Maintenance cleanup cleans mailbox idempotency keys
      const cleanRes = await fetch(`${apiBase}/api/internal/maintenance/cleanup`, {
        method: "POST",
        headers: { Authorization: "Bearer maint-mail-test-secret-1234" },
      });
      assert.equal(cleanRes.status, 200);
      const cleanJson = (await cleanRes.json()) as { removed: number };
      assert.equal(cleanupHits, 1);
      assert.equal(cleanJson.removed, 2);

      gw.disconnect();
    } finally {
      await srv.close();
    }

    results.push("PASS · Phase 7.2 Live Mailbox REST, Full-Bag Partial Claim, Idempotency & WS save_sync");
  }

  // =========================================================================
  // SUITE 31: PHASE 7.3 UTC+7 ATTENDANCE, CLASS REWARDS, CATCH-UP & MAIL DELIVERY
  // =========================================================================
  {
    await runPhase7AttendanceTests(results);

    const attSaves = new Map<string, PlayerSaveRecord>();
    attSaves.set("att-user-1:1", {
      save: sanitizeSaveData({
        ...testSave,
        classId: "chroma_mage",
        player: { ...testSave.player, name: "AttendTester", gold: 120 },
      })!,
      version: 1,
      updatedAt: new Date(1_765_000_000_000).toISOString(),
    });

    const attRepo: PlayerDataRepository = {
      async getUsername(uid) {
        return uid === "att-user-1" ? "AttendTester" : null;
      },
      async getSave(uid, slot) {
        return attSaves.get(`${uid}:${slot}`) ?? null;
      },
      async putSave(uid, slot, save, expectedVersion) {
        const key = `${uid}:${slot}`;
        const cur = attSaves.get(key);
        if ((cur?.version ?? 0) !== expectedVersion) {
          throw new PlayerDataError("Conflict", 409);
        }
        const next: PlayerSaveRecord = {
          save,
          version: expectedVersion + 1,
          updatedAt: new Date().toISOString(),
        };
        attSaves.set(key, next);
        return next;
      },
      async cleanupExpiredIdempotencyKeys() {
        return 0;
      },
    };

    let fakeUtc7NowMs = Date.parse("2026-12-04T23:55:00+07:00");
    const attSrv = await startCoopServer(0, "127.0.0.1", {
      repository: attRepo,
      accountVerifier: {
        async getUserId(tok) {
          return tok === "tok-attendance-valid-123" ? "att-user-1" : null;
        },
      },
      mailboxClock: () => fakeUtc7NowMs,
      attendanceClock: () => fakeUtc7NowMs,
    });

    try {
      const apiBase = `http://127.0.0.1:${attSrv.port}`;
      const wsBase = `ws://127.0.0.1:${attSrv.port}`;
      const wsSyncs: Array<{ version: number; gold: number; reason: string }> = [];
      const gw = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {},
          onPresence: () => {},
          onChat: () => {},
          onError: () => {},
          onSaveSync: (sync) => {
            wsSyncs.push({
              version: sync.version,
              gold: sync.save.player.gold,
              reason: sync.reason,
            });
          },
        },
        () => new WebSocket(wsBase) as unknown as WebSocketLike
      );
      await gw.connect("aethel-1", "town", "tok-attendance-valid-123");

      const clientSyncs: number[] = [];
      const attClient = new AttendanceClient({
        account: { accessToken: async () => "tok-attendance-valid-123" },
        apiBase,
        onSaveSync: (sync) => clientSyncs.push(sync.version),
      });
      const mbClient = new MailboxClient(
        { accessToken: async () => "tok-attendance-valid-123" },
        { apiBase }
      );

      const statusDay1 = await attClient.getStatus();
      assert.equal(statusDay1.serverDateUtc7, "2026-12-04");
      assert.equal(statusDay1.classId, "chroma_mage");
      assert.equal(statusDay1.unlockedDayIndex, 1);
      assert.equal(statusDay1.days[0]?.status, "available");
      assert.equal(statusDay1.days[1]?.status, "locked_future");

      // Tampering client headers/body cannot unlock future Day 2
      const tamperRes = await fetch(`${apiBase}/api/attendance/claim`, {
        method: "POST",
        headers: {
          Authorization: "Bearer tok-attendance-valid-123",
          "Content-Type": "application/json",
          "Idempotency-Key": randomUUID(),
          "x-client-date": "2026-12-10",
        },
        body: JSON.stringify({
          dayIndex: 2,
          kind: "daily",
          clientNow: "2026-12-10T12:00:00Z",
        }),
      });
      assert.equal(tamperRes.status, 403);

      const day1Claim = await attClient.claimDay({ dayIndex: 1, kind: "daily" });
      assert.ok(day1Claim.mailId);
      assert.equal(day1Claim.claim.claimKind, "daily");
      assert.equal(wsSyncs.length, 0);

      const mailAfterDay1 = await mbClient.listMail();
      assert.equal(mailAfterDay1.mails.length, 1);
      assert.equal(mailAfterDay1.mails[0]?.sourceKind, "attendance");
      assert.equal(mailAfterDay1.mails[0]?.sourceRef, "beginner_7d:day:1");

      // Advance server UTC+7 clock across midnight into 2026-12-06 -> Day 3 unlocked, Day 2 catch-up!
      fakeUtc7NowMs = Date.parse("2026-12-06T00:05:00+07:00");
      const statusDay3 = await attClient.getStatus({ classId: "chroma_mage" });
      assert.equal(statusDay3.serverDateUtc7, "2026-12-06");
      assert.equal(statusDay3.unlockedDayIndex, 3);
      assert.equal(statusDay3.days[1]?.status, "catchup_available");
      assert.equal(statusDay3.days[2]?.status, "available");

      const day3Claim = await attClient.claimDay({ dayIndex: 3, kind: "daily", classId: "chroma_mage" });
      assert.ok(day3Claim.mailId);

      // Catch-up Day 2 deducts 50 gold -> emits WS save_sync + client onSaveSync + delivers mail
      const catchupKey = randomUUID();
      const day2Catchup = await attClient.claimDay(
        { dayIndex: 2, kind: "catchup", classId: "chroma_mage" },
        catchupKey
      );
      assert.equal(day2Catchup.claim.goldSpent, 50);
      assert.equal(day2Catchup.save?.player.gold, 70);
      assert.equal(day2Catchup.version, 2);
      assert.deepEqual(clientSyncs, [2]);

      for (let i = 0; i < 40 && wsSyncs.length < 1; i += 1) {
        await new Promise((r) => setTimeout(r, 15));
      }
      assert.deepEqual(wsSyncs[0], { version: 2, gold: 70, reason: "attendance_catchup" });

      // Idempotent replay returns cached result without deducting twice or emitting duplicate save_sync
      const day2Replay = await attClient.claimDay(
        { dayIndex: 2, kind: "catchup", classId: "chroma_mage" },
        catchupKey
      );
      assert.equal(day2Replay.idempotentReplay, true);
      assert.equal(day2Replay.version, 2);
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(wsSyncs.length, 1);

      // Double-claim with fresh key is rejected with 409 ALREADY_CLAIMED
      await assert.rejects(
        () => attClient.claimDay({ dayIndex: 2, kind: "catchup", classId: "chroma_mage" }),
        (err: unknown) => err instanceof AttendanceApiError && err.status === 409 && err.code === "ALREADY_CLAIMED"
      );

      const mailAll = await mbClient.listMail();
      assert.equal(mailAll.mails.length, 3, "All 3 attendance claims delivered cleanly into Mailbox");

      gw.disconnect();
    } finally {
      await attSrv.close();
    }

    results.push("PASS · Phase 7.3 Live UTC+7 Attendance REST, Mailbox Delivery, Catch-Up WS save_sync & Anti-Tamper");
  }

  // =========================================================================
  // SUITE 32: PHASE 7.4 ATTENDANCE & MAILBOX UI, HUD BADGES & LAZY WIRING
  // =========================================================================
  {
    const docBefore = globalThis.document;
    runPhase7UiTests(results);
    assert.equal(
      globalThis.document,
      docBefore,
      "Importing & running phase7UiTests preserves globalThis.document cleanly"
    );

    const indexHtml = fs.readFileSync(path.resolve("index.html"), "utf8");
    assert.ok(indexHtml.includes('id="hud-btn-mail"') || indexHtml.includes('id="hud-btn-mailbox"'), "HUD includes #hud-btn-mail");
    assert.ok(indexHtml.includes('id="hud-mail-badge"') || indexHtml.includes('id="hud-mailbox-badge"'), "HUD includes #hud-mail-badge");
    assert.ok(indexHtml.includes('id="hud-btn-attendance"'), "HUD includes #hud-btn-attendance");
    assert.ok(indexHtml.includes('id="hud-attendance-badge"'), "HUD includes #hud-attendance-badge");

    const mainTs = fs.readFileSync(path.resolve("src/main.ts"), "utf8");
    assert.ok(
      mainTs.includes('await import("./ui/liveOpsController")'),
      "main.ts lazy-loads liveOpsController via dynamic import"
    );
    assert.ok(
      !mainTs.includes('from "./ui/MailboxModal"') && !mainTs.includes('from "./ui/AttendanceModal"'),
      "main.ts does not eagerly bundle MailboxModal or AttendanceModal"
    );

    let liveOpsNotifications = 0;
    const game = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
      onLiveOpsStateChange: () => {
        liveOpsNotifications += 1;
      },
    });
    assert.equal(game.mailboxClient.hasAccount, false, "Guest starts without mailbox account");
    assert.equal(game.attendanceClient.hasAccount, false, "Guest starts without attendance account");

    game.startNewGame("prism_knight", false, "LiveOpsHero", false);
    game.configureSocialAccount({ accessToken: async () => "tok-ui-hydrate-123" }, "ui-user-1");
    assert.equal(game.mailboxClient.hasAccount, true);
    assert.equal(game.attendanceClient.hasAccount, true);

    const hydratedSave = sanitizeSaveData({
      ...testSave,
      player: { ...testSave.player, name: "LiveOpsHero", gold: 987 },
      bag: [{ uid: "hyd_pot_1", defId: "pot_hp", qty: 5, enhanceLevel: 0 }],
    })!;
    game.applyServerSaveHydration(hydratedSave, 7);
    assert.equal(game.inv.gold, 987, "save_sync hydration updates live player gold");
    assert.equal(game.inv.countItem("pot_hp"), 5, "save_sync hydration updates live bag items");
    assert.ok(liveOpsNotifications >= 1, "save_sync hydration triggers onLiveOpsStateChange");
    game.setModal(null);

    results.push("PASS · Phase 7.4 Responsive Mailbox/Attendance UI, HUD Entry Badges & Lazy Save Hydration");
  }

  {
    await runPhase7EventsTests();

    assert.equal(isItemTradable("ev_prism_lantern").tradable, false, "Event-exclusive items cannot be traded");
    assert.equal(isItemTradable("ev_chroma_banner_blade").tradable, false, "Event-exclusive weapons cannot be traded");
    assert.equal(isGuildVaultItemTradable("ev_prism_lantern").tradable, false, "Event-exclusive items cannot enter Guild Vault");

    const eventUsers = new Map<string, { userId: string; username: string; save: SaveDataV2; version: number }>();
    const makeSaveWithBagCount = (count: number, level = 6): SaveDataV2 => {
      const baseSave = sanitizeSaveData({
        version: 3,
        savedAt: 1_796_800_000_000,
        mapId: "town",
        classId: "prism_knight",
        player: {
          name: "EventHero",
          x: 1200,
          y: 1200,
          hp: 200,
          level,
          xp: 0,
          xpNext: 400,
          gold: 100,
          overdrive: 0,
          respawnWaypointId: "wp_town",
        },
        equipment: {},
        bag: Array.from({ length: count }, (_, idx) => ({
          uid: `ev_fill_${idx}`,
          defId: "wpn_starter",
          qty: 1,
          enhanceLevel: 0,
        })),
        bagCapacity: 40,
        backpackTier: 0,
        unlockedWaypoints: ["wp_town"],
        openedChests: [],
        quests: {},
        stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
      });
      if (!baseSave) throw new Error("Failed to create Phase 7.5 event test save");
      return baseSave;
    };

    const userFullBag = "55555555-5555-4555-8555-555555555551";
    const userRoomBag = "55555555-5555-4555-8555-555555555552";
    const tokenEvFull = "tok-ev-full-valid-token-123456";
    const tokenEvRoom = "tok-ev-room-valid-token-123456";
    eventUsers.set(tokenEvFull, {
      userId: userFullBag,
      username: "FullBagHero",
      save: makeSaveWithBagCount(40, 3),
      version: 1,
    });
    eventUsers.set(tokenEvRoom, {
      userId: userRoomBag,
      username: "RoomBagHero",
      save: makeSaveWithBagCount(2, 6),
      version: 1,
    });

    let evRollCounter = 0;
    const eventRepo: PlayerDataRepository = {
      async getUsername(userId) {
        for (const u of eventUsers.values()) if (u.userId === userId) return u.username;
        return null;
      },
      async getSave(userId, characterSlot) {
        if (characterSlot !== 1) return null;
        for (const u of eventUsers.values()) {
          if (u.userId === userId) {
            return { save: structuredClone(u.save), version: u.version, updatedAt: new Date(1_796_800_000_000).toISOString() };
          }
        }
        return null;
      },
      async putSave(userId, characterSlot, save, expectedVersion) {
        if (characterSlot !== 1) throw new PlayerDataError("Bad slot", 400);
        for (const u of eventUsers.values()) {
          if (u.userId === userId) {
            if (u.version !== expectedVersion) throw new PlayerDataError("Version conflict", 409);
            const cleaned = sanitizeSaveData(save);
            if (!cleaned) throw new PlayerDataError("Invalid save", 400);
            u.save = cleaned;
            u.version += 1;
            return { save: structuredClone(u.save), version: u.version, updatedAt: new Date(1_796_800_000_000).toISOString() };
          }
        }
        throw new PlayerDataError("Not found", 404);
      },
      async cleanupExpiredIdempotencyKeys() {
        return 0;
      },
      async getLootPityState() {
        return { pityCounters: {}, totalRolls: 0, updatedAt: new Date(1_796_800_000_000).toISOString() };
      },
      async commitLootRoll(input) {
        evRollCounter += 1;
        return {
          rollId: `roll-ev-${evRollCounter}`,
          mapId: input.mapId,
          sourceKind: input.sourceKind,
          sourceId: input.sourceId,
          drops: input.drops,
          goldBonus: input.goldBonus,
          pityCounters: input.nextPityCounters,
          totalRolls: evRollCounter,
          updatedAt: new Date(1_796_800_000_000).toISOString(),
          serverAuthoritative: true,
        };
      },
    };

    const eventClockMs = Date.parse("2026-12-10T12:00:00+07:00");
    const eventServer = await startCoopServer(0, "127.0.0.1", {
      repository: eventRepo,
      accountVerifier: {
        async getUserId(token) {
          return eventUsers.get(token)?.userId ?? null;
        },
      },
      mailboxClock: () => eventClockMs,
      eventClock: () => eventClockMs,
    });

    try {
      const apiBase = `http://127.0.0.1:${eventServer.port}`;
      const wsBase = `ws://127.0.0.1:${eventServer.port}`;
      const roomClient = new EventClient({ accessToken: async () => tokenEvRoom }, fetch, apiBase);
      const fullClient = new EventClient({ accessToken: async () => tokenEvFull }, fetch, apiBase);
      const fullMailbox = new MailboxClient({ accessToken: async () => tokenEvFull }, fetch, apiBase);

      // Connect WS gateway for roomClient to observe save_sync pushed by event reward delivery
      const gatewaySyncs: Array<{ reason?: string; version: number; gold: number; bagCount: number }> = [];
      const gw = new GameGatewayClient(
        {
          onStatus: () => {},
          onReady: () => {},
          onPresence: () => {},
          onChat: () => {},
          onError: () => {},
          onSaveSync: (sync) => {
            gatewaySyncs.push({
              reason: sync.reason,
              version: sync.version,
              gold: sync.save.player.gold,
              bagCount: sync.save.bag.length,
            });
          },
        },
        () => new WebSocket(wsBase) as unknown as WebSocketLike
      );
      await gw.connect("aethel-1", "meadow", tokenEvRoom);

      const untrustedRes = await fetch(`${apiBase}/api/events/${SAMPLE_FESTIVAL_EVENT.id}/progress`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenEvRoom}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ actionKind: "kill_enemies", count: 999 }),
      });
      assert.equal(untrustedRes.status, 404, "Client must not expose any spoofable event progress endpoint");

      // Drive real server gameplay progress via authoritative /api/loot/roll
      for (let i = 0; i < 15; i++) {
        const rollRes = await fetch(`${apiBase}/api/loot/roll`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenEvFull}`,
            "Content-Type": "application/json",
            "Idempotency-Key": randomUUID(),
          },
          body: JSON.stringify({
            mapId: "meadow",
            sourceKind: "mine",
            sourceId: "res_m1",
            playerLevel: 5,
            luck: 0,
          }),
        });
        assert.equal(rollRes.status, 200);
      }
      for (let i = 0; i < 3; i++) {
        const rollRes = await fetch(`${apiBase}/api/loot/roll`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenEvRoom}`,
            "Content-Type": "application/json",
            "Idempotency-Key": randomUUID(),
          },
          body: JSON.stringify({
            mapId: "meadow",
            sourceKind: "boss",
            sourceId: "boss_xing_warden",
            playerLevel: 6,
            luck: 0,
          }),
        });
        assert.equal(rollRes.status, 200);
      }

      // Full-bag player claims mine task -> reward items overflow safely to Mailbox
      const fullClaim = await fullClient.claimTask(SAMPLE_FESTIVAL_EVENT.id, "task_festival_mine");
      assert.equal(fullClaim.delivery.mailboxItems.length, 1);
      assert.ok(fullClaim.delivery.mailId, "Overflow item is sent to persistent Mailbox");
      const mailList = await fullMailbox.listMail();
      assert.equal(mailList.mails.length, 1);
      assert.equal(mailList.mails[0]?.sourceKind, "event_task");

      // Room-bag player claims boss task & purchases level-gated event weapon -> WS save_sync pushed
      const bossClaim = await roomClient.claimTask(SAMPLE_FESTIVAL_EVENT.id, "task_festival_boss");
      assert.equal(bossClaim.delivery.goldDelivered, 400);
      assert.equal(bossClaim.progress.currencyBalance, 150);

      await assert.rejects(
        () => fullClient.buyShopOffer(SAMPLE_FESTIVAL_EVENT.id, "offer_chroma_banner_blade", 1),
        (err: unknown) => err instanceof EventApiError && err.status === 403
      );
      await assert.rejects(
        () => roomClient.buyShopOffer(SAMPLE_FESTIVAL_EVENT.id, "offer_chroma_banner_blade", 1),
        (err: unknown) => err instanceof EventApiError && err.status === 400
      );
      const elixirBuy = await roomClient.buyShopOffer(SAMPLE_FESTIVAL_EVENT.id, "offer_festival_elixir", 1);
      assert.equal(elixirBuy.delivery.deliveredVia, "bag");

      for (let i = 0; i < 40 && !gatewaySyncs.some((s) => s.reason === "event" && s.bagCount >= 3); i++) {
        await new Promise((r) => setTimeout(r, 20));
      }
      assert.ok(
        gatewaySyncs.some((s) => s.reason === "event" && s.bagCount >= 3),
        "Event bag/gold delivery emits live WS save_sync"
      );

      gw.disconnect();
    } finally {
      await eventServer.close();
    }

    results.push("PASS · Phase 7.5 Live Events Engine, Server Gameplay Hooks & Bag/Mailbox Reward Fallback");
  }

  {
    const adminToken = "maint-admin-token-phase76-0123456789";
    const playerToken = "tok-ev-admin-player-valid-123456";
    const adminRepo: PlayerDataRepository = {
      async getUsername(userId) {
        return userId === "ev-admin-player" ? "EventFan" : null;
      },
      async getSave() {
        return null;
      },
      async putSave() {
        throw new PlayerDataError("Not supported", 400);
      },
      async cleanupExpiredIdempotencyKeys() {
        return 0;
      },
    };
    const adminServer = await startCoopServer(0, "127.0.0.1", {
      repository: adminRepo,
      accountVerifier: {
        async getUserId(token) {
          return token === playerToken ? "ev-admin-player" : null;
        },
      },
      maintenanceToken: adminToken,
      eventClock: () => Date.parse("2026-12-10T12:00:00+07:00"),
    });
    try {
      const apiBase = `http://127.0.0.1:${adminServer.port}`;
      const adminClient = new EventClient(null, fetch, apiBase);
      const playerClient = new EventClient({ accessToken: async () => playerToken }, fetch, apiBase);

      const seeded = await adminClient.listAllEventsAdmin(adminToken);
      assert.ok(
        seeded.some((rec) => rec.definition.id === SAMPLE_FESTIVAL_EVENT.id && rec.definition.enabled),
        "Sample festival event is seeded & enabled by default"
      );
      const activeForPlayer = await playerClient.getActiveEvents();
      assert.equal(activeForPlayer[0]?.id, SAMPLE_FESTIVAL_EVENT.id, "Players see the sample festival event");

      await assert.rejects(
        () => adminClient.listAllEventsAdmin("wrong-admin-token-xxxxxxxxxxxxxxxx"),
        (err: unknown) => err instanceof EventApiError && err.status === 401
      );
      await assert.rejects(
        () => adminClient.listAllEventsAdmin(playerToken),
        (err: unknown) => err instanceof EventApiError && err.status === 401,
        "Player tokens cannot access admin event routes"
      );
      await assert.rejects(
        () => adminClient.upsertEventAdmin(adminToken, { id: "Bad Id", title: "x" }),
        (err: unknown) => err instanceof EventApiError && err.status === 400,
        "Invalid admin event JSON is rejected"
      );

      const winterEvent = {
        ...structuredClone(SAMPLE_FESTIVAL_EVENT),
        id: "ev_winter_glow_2026",
        title: "Đông Chí Phát Sáng",
        enabled: true,
      };
      const created = await adminClient.upsertEventAdmin(adminToken, JSON.stringify(winterEvent));
      assert.equal(created.id, "ev_winter_glow_2026");
      assert.equal((await adminClient.listAllEventsAdmin(adminToken)).length, 2);
      assert.equal((await playerClient.getActiveEvents()).length, 2);

      const toggled = await adminClient.toggleEventAdmin(adminToken, "ev_winter_glow_2026", false);
      assert.equal(toggled.enabled, false);
      assert.deepEqual(
        (await playerClient.getActiveEvents()).map((ev) => ev.id),
        [SAMPLE_FESTIVAL_EVENT.id],
        "Disabled events disappear from the player view"
      );

      const allLogs = await adminClient.getEventLogsAdmin(adminToken);
      assert.ok(allLogs.some((log) => log.logKind === "admin_upsert" && log.eventId === "ev_winter_glow_2026"));
      assert.ok(allLogs.some((log) => log.logKind === "admin_toggle" && log.eventId === "ev_winter_glow_2026"));
      const filteredLogs = await adminClient.getEventLogsAdmin(adminToken, "ev_winter_glow_2026", 10);
      assert.ok(filteredLogs.length >= 2 && filteredLogs.every((log) => log.eventId === "ev_winter_glow_2026"));
      const aliasRes = await fetch(`${apiBase}/api/internal/events/ev_winter_glow_2026/logs?limit=10`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(aliasRes.status, 200);
      const aliasLogs = ((await aliasRes.json()) as { logs: Array<{ eventId: string }> }).logs;
      assert.equal(aliasLogs.length, filteredLogs.length, "Per-event logs alias mirrors ?eventId= filter");
    } finally {
      await adminServer.close();
    }

    results.push("PASS · Phase 7.6 Event Admin JSON CRUD, Toggle, Audit Log Aliases & Sample Festival");
  }

  {
    await runPhase7GiftCodeTests(results);

    const gcUsers = new Map<string, { userId: string; level: number }>([
      ["tok-gc-hero-valid-token-123456", { userId: "gc-hero", level: 12 }],
      ["tok-gc-newbie-valid-token-12345", { userId: "gc-newbie", level: 2 }],
      ["tok-gc-spammer-valid-token-1234", { userId: "gc-spammer", level: 20 }],
    ]);
    const gcRepo: PlayerDataRepository = {
      async getUsername(userId) {
        return Array.from(gcUsers.values()).some((u) => u.userId === userId) ? userId : null;
      },
      async getSave(userId, slot) {
        const entry = Array.from(gcUsers.values()).find((u) => u.userId === userId);
        if (!entry || slot !== 1) return null;
        return {
          save: sanitizeSaveData({ ...testSave, player: { ...testSave.player, level: entry.level } })!,
          version: 1,
          updatedAt: new Date(1_796_800_000_000).toISOString(),
        };
      },
      async putSave() {
        throw new PlayerDataError("Not supported", 400);
      },
      async cleanupExpiredIdempotencyKeys() {
        return 0;
      },
    };
    const gcClockMs = Date.parse("2026-12-10T12:00:00+07:00");
    const gcServer = await startCoopServer(0, "127.0.0.1", {
      repository: gcRepo,
      accountVerifier: {
        async getUserId(token) {
          return gcUsers.get(token)?.userId ?? null;
        },
      },
      mailboxClock: () => gcClockMs,
      giftCodeClock: () => gcClockMs,
    });
    try {
      const apiBase = `http://127.0.0.1:${gcServer.port}`;
      await gcServer.giftCodeService.createCode({
        code: "PIXTEL2026OPEN",
        campaign: "launch",
        rewards: { gold: 350, items: [{ defId: "mat_prism_shard", qty: 3 }] },
        maxTotalUses: 100,
        minLevel: 5,
      });

      const guestClient = new GiftCodeClient(null, fetch, apiBase);
      await assert.rejects(
        () => guestClient.redeemCode("PIXTEL2026OPEN"),
        (err: unknown) => err instanceof GiftCodeApiError && err.status === 401,
        "Guests cannot redeem gift codes"
      );

      const heroClient = new GiftCodeClient({ accessToken: async () => "tok-gc-hero-valid-token-123456" }, fetch, apiBase);
      const redeemed = await heroClient.redeemCode("  pixtel2026open ");
      assert.equal(redeemed.ok, true);
      assert.equal(redeemed.code, "PIXTEL2026OPEN");
      assert.ok(redeemed.mailId, "Gift code rewards are delivered via persistent Mailbox");
      const heroMail = await new MailboxClient(
        { accessToken: async () => "tok-gc-hero-valid-token-123456" },
        { apiBase }
      ).listMail();
      assert.equal(heroMail.mails.length, 1);
      assert.equal(heroMail.mails[0]?.sourceKind, "gift_code");
      assert.equal(heroMail.mails[0]?.attachments.gold, 350);

      await assert.rejects(
        () => heroClient.redeemCode("PIXTEL2026OPEN"),
        (err: unknown) => err instanceof GiftCodeApiError && err.status === 409 && err.errorCode === "GIFT_CODE_ALREADY_REDEEMED",
        "Same account cannot redeem a code twice"
      );

      const newbieClient = new GiftCodeClient({ accessToken: async () => "tok-gc-newbie-valid-token-12345" }, fetch, apiBase);
      await assert.rejects(
        () => newbieClient.redeemCode("PIXTEL2026OPEN"),
        (err: unknown) => err instanceof GiftCodeApiError && err.errorCode === "GIFT_CODE_LEVEL_TOO_LOW",
        "Server-side save level gates eligibility"
      );

      const spamClient = new GiftCodeClient({ accessToken: async () => "tok-gc-spammer-valid-token-1234" }, fetch, apiBase);
      // Rate limiter buckets both per-account and per-client-address (all test calls share 127.0.0.1).
      for (let i = 0; i < 5; i++) {
        await assert.rejects(
          () => spamClient.redeemCode(`WRONGCODE${i}`),
          (err: unknown) => err instanceof GiftCodeApiError && (err.status === 404 || err.status === 429)
        );
      }
      await assert.rejects(
        () => spamClient.redeemCode("PIXTEL2026OPEN"),
        (err: unknown) =>
          err instanceof GiftCodeApiError &&
          err.status === 429 &&
          typeof err.retryAfterSeconds === "number" &&
          err.retryAfterSeconds > 0,
        "Repeated failed attempts are rate-limited with Retry-After"
      );

      const missingKey = await fetch(`${apiBase}/api/giftcodes/redeem`, {
        method: "POST",
        headers: { Authorization: "Bearer tok-gc-hero-valid-token-123456", "Content-Type": "application/json" },
        body: JSON.stringify({ code: "PIXTEL2026OPEN" }),
      });
      assert.equal(missingKey.status, 400, "Redeem requires an Idempotency-Key UUID");
    } finally {
      await gcServer.close();
    }

    results.push("PASS · Phase 7.7 Live Gift Code Redemption, Mailbox Delivery, Eligibility & 429 Rate Limit");
  }

  {
    const adminToken = "maint-admin-token-phase78-0123456789";
    const gcAdminRepo: PlayerDataRepository = {
      async getUsername(userId) {
        return userId === "gc-admin-player" ? "CodeFan" : null;
      },
      async getSave(userId, slot) {
        if (userId !== "gc-admin-player" || slot !== 1) return null;
        return {
          save: sanitizeSaveData({ ...testSave, player: { ...testSave.player, level: 30 } })!,
          version: 1,
          updatedAt: new Date(1_796_800_000_000).toISOString(),
        };
      },
      async putSave() {
        throw new PlayerDataError("Not supported", 400);
      },
      async cleanupExpiredIdempotencyKeys() {
        return 0;
      },
    };
    const gcAdminServer = await startCoopServer(0, "127.0.0.1", {
      repository: gcAdminRepo,
      accountVerifier: {
        async getUserId(token) {
          return token === "tok-gc-admin-player-valid-123456" ? "gc-admin-player" : null;
        },
      },
      maintenanceToken: adminToken,
      giftCodeClock: () => Date.parse("2026-12-10T12:00:00+07:00"),
    });
    try {
      const apiBase = `http://127.0.0.1:${gcAdminServer.port}`;
      const admin = new GiftCodeClient(null, fetch, apiBase, () => adminToken);
      const intruder = new GiftCodeClient(null, fetch, apiBase, () => "tok-gc-admin-player-valid-123456");
      const player = new GiftCodeClient({ accessToken: async () => "tok-gc-admin-player-valid-123456" }, fetch, apiBase);

      await assert.rejects(
        () => intruder.listCodes(),
        (err: unknown) => err instanceof GiftCodeApiError && err.status === 401,
        "Player tokens cannot access gift code admin routes"
      );

      const single = await admin.createCode({
        code: "winter_glow",
        campaign: "winter",
        rewards: { gold: 500 },
        maxTotalUses: 2,
      });
      assert.equal(single.code, "WINTER_GLOW");
      await assert.rejects(
        () => admin.createCode({ code: "x", rewards: { gold: 1 }, maxTotalUses: 1 }),
        (err: unknown) => err instanceof GiftCodeApiError && err.status === 400
      );

      const bulk = await admin.bulkCreateCodes({
        prefix: "DEC",
        count: 25,
        randomLength: 8,
        campaign: "community_giveaway_dec",
        rewards: { gold: 100, items: [{ defId: "pot_hp", qty: 2 }] },
        maxTotalUses: 1,
      });
      assert.equal(bulk.generatedCodes.length, 25);
      assert.equal(new Set(bulk.generatedCodes).size, 25, "Bulk codes are unique");
      assert.ok(bulk.generatedCodes.every((code) => code.startsWith("DEC") && !/[01IOL]/.test(code.slice(3))));

      const listed = await admin.listCodes({ campaign: "community_giveaway_dec" });
      assert.equal(listed.codes.length, 25);

      const csvPrimary = await admin.exportCodesCsv({ campaign: "community_giveaway_dec" });
      const csvRows = csvPrimary.trim().split("\n");
      assert.equal(csvRows.length, 26, "CSV export has header + 25 rows");
      assert.ok(csvRows[0]!.startsWith("code,campaign,max_total_uses"));
      const csvAliasRes = await fetch(`${apiBase}/api/internal/giftcodes/export?campaign=community_giveaway_dec`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(csvAliasRes.status, 200);
      assert.ok((csvAliasRes.headers.get("content-type") ?? "").includes("text/csv"));
      assert.equal(await csvAliasRes.text(), csvPrimary, "Documented /export alias mirrors /export.csv");

      await player.redeemCode(bulk.generatedCodes[0]!);
      const disabled = await admin.disableCode(bulk.generatedCodes[1]!);
      assert.equal(disabled.disabled, true);
      await assert.rejects(
        () => player.redeemCode(bulk.generatedCodes[1]!),
        (err: unknown) => err instanceof GiftCodeApiError && err.errorCode === "GIFT_CODE_DISABLED",
        "Disabled codes are blocked immediately"
      );

      const history = await admin.getRedemptionHistory({ code: bulk.generatedCodes[0] });
      assert.equal(history.redemptions.length, 1);
      assert.equal(history.redemptions[0]?.userId, "gc-admin-player");
      const logsAliasRes = await fetch(
        `${apiBase}/api/internal/giftcodes/logs?code=${encodeURIComponent(bulk.generatedCodes[1]!)}&limit=100`,
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      assert.equal(logsAliasRes.status, 200);
      const logsAlias = (await logsAliasRes.json()) as { auditLogs: Array<{ outcome: string }> };
      assert.ok(
        logsAlias.auditLogs.some((log) => log.outcome === "disabled"),
        "Documented /logs alias exposes disabled-code audit entries"
      );
    } finally {
      await gcAdminServer.close();
    }

    results.push("PASS · Phase 7.8 Gift Code Admin Create/Bulk/List, CSV Export & Logs Aliases, Disable & History");
  }

  {
    await runPhase7LiveOpsTests(results);
  }

  {
    const prevDoc = (globalThis as { document?: unknown }).document;
    const prevWin = (globalThis as { window?: unknown }).window;
    const prevLs = (globalThis as { localStorage?: unknown }).localStorage;
    await runPhase6ShellTests(results);
    assert.equal((globalThis as { document?: unknown }).document, prevDoc, "phase6ShellTests leaves globalThis.document untouched");
    assert.equal((globalThis as { window?: unknown }).window, prevWin, "phase6ShellTests leaves globalThis.window untouched");
    assert.equal((globalThis as { localStorage?: unknown }).localStorage, prevLs, "phase6ShellTests leaves globalThis.localStorage untouched");
    const autogenMsgs = runPhase6AutogenTests([]);
    results.push(`PASS · Phase 6.3 Autogen Wiki Catalog & Renderers (${autogenMsgs.length}/7 checks)`);
    runPhase6GuidesTests(results);
    await runPhase6LiveSeoTests(results);
    await runPhase6WikiTests(results);
    await runRedesignFontTests(results);
    await runProgressiveMapNpcTests(results);
  }


  // Suite 33–35: Phase A (Mailbox & Reward Delivery), Phase B (Admin Dashboard & RBAC), Phase C (Perf/BGM/Security QA)
  {
    await runMailboxAdminAndQaTests(() => {
      const perfGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      perfGame.startNewGame("prism_knight", false, "PerfBenchHero", false);
      return perfGame;
    });
    results.push(
      "PASS · Phase A/B/C: Mailbox Full-Inv & 5x Race Safety, Admin RBAC/Ban/Items/Audit, 300-Frame Perf, 10-Map BGM & Rate Limiter"
    );
  }

  // Suite 34: Final Super Admin OAuth2 (3 Verified Numeric IDs, Spoof/DKhoa Denial, Username Confirmation, Cross-Device Sessions & Audit)
  {
    await runSuperAdminOAuthTests();
    results.push(
      "PASS · Final Super Admin OAuth2 (GitLab & Forgejo Numeric IDs, Denial, Mismatch Confirm & Cross-Device Sessions)"
    );
  }

  // =========================================================================
  // SUITE 35: REGRESSION COVERAGE FOR BUG 01 – BUG 16 (QA FINAL GATE)
  // =========================================================================
  {
    // --- BUG 01: Unique Expansion Boss IDs, Per-Map Boss Arenas & Isolation ---
    {
      const expBossMap: Record<"marsh" | "beach" | "ice_cave" | "volcano", { bossId: string; cx: number; cy: number }> = {
        marsh: { bossId: "boss_marsh_blight", cx: 2024, cy: 2024 },
        beach: { bossId: "boss_beach_warden", cx: 1896, cy: 1928 },
        ice_cave: { bossId: "boss_ice_cave_null", cx: 1992, cy: 1992 },
        volcano: { bossId: "boss_volcano_null", cx: 1960, cy: 1960 },
      };
      const seenBossIds = new Set<string>();
      for (const [mapId, spec] of Object.entries(expBossMap) as ["marsh" | "beach" | "ice_cave" | "volcano", { bossId: string; cx: number; cy: number }][]) {
        assert.deepEqual(EXPANSION_MAPS[mapId].bossIds, [spec.bossId], `${mapId} owns distinct boss ${spec.bossId}`);
        assert.equal(ENEMIES[spec.bossId]?.isBoss, true, `${spec.bossId} is registered as Boss`);
        assert.equal(seenBossIds.has(spec.bossId), false, `Expansion boss ID ${spec.bossId} is unique`);
        seenBossIds.add(spec.bossId);

        const arena = getBossArenaForMap(mapId, spec.bossId);
        assert.ok(arena, `getBossArenaForMap returns arena for ${mapId}/${spec.bossId}`);
        assert.equal(arena.cx, spec.cx, `${mapId} arena cx=${spec.cx}`);
        assert.equal(arena.cy, spec.cy, `${mapId} arena cy=${spec.cy}`);
        assert.notEqual(arena.cx, BOSS_ARENAS.boss_xing_warden.cx, `${mapId} NEVER resolves legacy Xing Warden arena`);
      }

      // MAP_REGISTRY legacy bosses & coordinates stay untouched
      assert.equal(BOSS_ARENAS.boss_xing_warden.cx, 16 * TILE_SIZE + 8);
      assert.equal(BOSS_ARENAS.boss_xing_warden.cy, 18 * TILE_SIZE + 8);
      assert.equal(BOSS_ARENAS.boss_blight_root.cx, 138 * TILE_SIZE + 8);
      assert.equal(BOSS_ARENAS.boss_gilded_null.cx, 20 * TILE_SIZE + 8);
      assert.equal(BOSS_ARENAS.boss_the_eraser.cx, 140 * TILE_SIZE + 8);
      assert.equal(getBossArenaForMap("meadow", "boss_xing_warden")?.cx, 264);

      // Game triggerBossLock on `beach` locks at (1896, 1928) and NEVER teleports to legacy (264, 296)
      const g = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      g.startNewGame("prism_knight", false, "ArenaVerifier", false);
      g.player.level = 18;
      g.discoveredMapIds.add("beach");
      g.fastTravelToMap("beach");
      assert.equal(g.currentMapId, "beach");
      const beachBoss = g.spawner.enemies.find((e) => e.defId === "boss_beach_warden")!;
      assert.ok(beachBoss, "Beach map spawns boss_beach_warden");
      g.player.x = beachBoss.x + 24;
      g.player.y = beachBoss.y;
      g.triggerBossLock(beachBoss);
      assert.equal(g.activeBossLock?.bossDefId, "boss_beach_warden");
      assert.equal(g.activeBossLock?.cx, 1896);
      assert.equal(g.activeBossLock?.cy, 1928);
      assert.ok(Math.hypot(g.player.x - 1896, g.player.y - 1928) <= 220, "Player stays inside Beach Boss arena");
      assert.ok(Math.hypot(g.player.x - 264, g.player.y - 296) > 1500, "Player is NOT pulled to legacy (264, 296)");

      // Defeating boss_ice_cave_null leaves boss_volcano_null undefeated
      const defeatedSet = new Set<string>(["boss_ice_cave_null", "ice_cave:boss_ice_cave_null"]);
      const iceSpawner = new WorldSpawner();
      iceSpawner.reset([], [], "ice_cave", defeatedSet);
      assert.equal(
        iceSpawner.enemies.some((e) => e.defId === "boss_ice_cave_null"),
        false,
        "Defeated ice_cave boss stays cleared"
      );
      const volcanoSpawner = new WorldSpawner();
      volcanoSpawner.reset([], [], "volcano", defeatedSet);
      assert.equal(
        volcanoSpawner.enemies.some((e) => e.defId === "boss_volcano_null"),
        true,
        "Volcano boss remains undefeated when Ice Cave boss is cleared"
      );

      // Expansion regular mob camps spawn outside every Boss Arena (dist >= 12 * TILE_SIZE) & BGM labels match map names
      for (const expId of ["marsh", "beach", "ice_cave", "volcano"] as const) {
        const expMap = EXPANSION_MAPS[expId];
        const expSpawner = new WorldSpawner();
        expSpawner.reset([], [], expId);
        const regularCamps = expSpawner.camps.filter((c) => c.def.id !== `${expId}_boss`);
        assert.ok(
          regularCamps.length >= 2,
          `${expId} spawns >= 2 safe regular mob camps (got ${regularCamps.length})`
        );
        const arenas = Object.values(expMap.bossArenas);
        for (const camp of regularCamps) {
          const campX = camp.def.tx * TILE_SIZE + 8;
          const campY = camp.def.ty * TILE_SIZE + 8;
          for (const arena of arenas) {
            const dist = Math.hypot(campX - arena.cx, campY - arena.cy);
            assert.ok(
              dist >= 12 * TILE_SIZE,
              `${expId} regular camp ${camp.def.id} (${camp.def.tx},${camp.def.ty}) outside boss arena (dist=${dist.toFixed(1)} >= ${12 * TILE_SIZE})`
            );
          }
        }
        for (const en of expSpawner.enemies) {
          if (en.isBoss) continue;
          for (const arena of arenas) {
            const dist = Math.hypot(en.x - arena.cx, en.y - arena.cy);
            assert.ok(
              dist > arena.radius,
              `${expId} regular mob ${en.defId} spawns outside boss arena radius (dist=${dist.toFixed(1)} > ${arena.radius})`
            );
          }
        }
        assert.equal(
          BGM_TRACKS[expId].label,
          expMap.name,
          `BGM_TRACKS[${expId}].label matches EXPANSION_MAPS[${expId}].name`
        );
      }
    }

    // --- BUG 02: All 10 Maps Drop Tables & Expansion Roll Validity ---
    {
      const expectedMaps: MapId[] = [
        "town",
        "meadow",
        "quartz",
        "amber",
        "ruins",
        "marsh",
        "beach",
        "ice_cave",
        "volcano",
        "dungeon_sanctum",
      ];
      assert.deepEqual(Object.keys(MAP_ENEMY_DROP_TABLES).sort(), [...expectedMaps].sort());
      for (const expId of ["marsh", "beach", "ice_cave", "volcano", "dungeon_sanctum"] as const) {
        const expMap = EXPANSION_MAPS[expId];
        for (const eid of [...expMap.enemyIds, ...expMap.bossIds]) {
          assert.ok(MAP_ENEMY_DROP_TABLES[expId][eid], `Drop table exists for ${expId}:${eid}`);
          let rolled: ReturnType<typeof rollEnemyDropTable> = [];
          for (let attempt = 0; attempt < 150; attempt++) {
            const out = rollEnemyDropTable(eid, expId);
            if (out.length > 0) {
              rolled = out;
              break;
            }
          }
          assert.ok(rolled.length > 0, `rollEnemyDropTable("${eid}", "${expId}") yields valid loot`);
          for (const item of rolled) {
            assert.ok(ITEMS[item.itemId], `Rolled drop ${item.itemId} exists in ITEMS`);
            assert.ok(item.qty >= 1);
          }
        }
      }
      assert.deepEqual(rollEnemyDropTable("boss_xing_warden", "ruins"), []);
      assert.deepEqual(rollEnemyDropTable("boss_xing_warden", "beach"), []);
      assert.deepEqual(rollEnemyDropTable("boss_beach_warden", "meadow"), []);

      const exportedDropsPath = path.resolve(process.cwd(), "public/data/map-drops.json");
      assert.equal(fs.existsSync(exportedDropsPath), true, "public/data/map-drops.json exists");
      const exportedDrops = JSON.parse(fs.readFileSync(exportedDropsPath, "utf8")) as {
        registry: Record<string, unknown>;
        maps: Record<string, Record<string, unknown>>;
      };
      for (const mId of expectedMaps) {
        assert.ok(exportedDrops.registry[mId], `Exported map-drops.json registry has ${mId}`);
        assert.ok(exportedDrops.maps[mId], `Exported map-drops.json maps has ${mId}`);
      }
      assert.ok(exportedDrops.maps.beach.boss_beach_warden, "Exported JSON includes beach boss drop table");
    }

    // --- BUG 06 / 07 / 13 Quick Verification (Touch Tutorial, Idempotent BGM Unlock, Mobile Aim) ---
    {
      for (const step of BEGINNER_PRACTICE_STEPS) {
        assert.ok(step.touchInstruction && step.touchInstruction.length > 10, `${step.id} defines touchInstruction`);
        assert.ok(step.touchGoalText && step.touchGoalText.length > 0, `${step.id} defines touchGoalText`);
      }

      let resumeCalls = 0;
      const bgmMockCtx = {
        state: "suspended" as AudioContextState,
        currentTime: 0,
        destination: { connect: () => {} },
        resume: async () => {
          resumeCalls += 1;
          bgmMockCtx.state = "running";
        },
        createGain: () => ({
          gain: {
            value: 0.4,
            setValueAtTime: () => {},
            setTargetAtTime: () => {},
            linearRampToValueAtTime: () => {},
            exponentialRampToValueAtTime: () => {},
          },
          connect: () => ({ connect: () => {} }),
          disconnect: () => {},
        }),
        createOscillator: () => ({
          type: "square",
          frequency: { value: 440, setValueAtTime: () => {} },
          connect: () => ({ connect: () => {} }),
          start: () => {},
          stop: () => {},
        }),
      } as unknown as AudioContext;
      const bgmSeq = new BgmSequencer({
        storage: { getItem: () => null, setItem: () => {} },
        contextFactory: () => bgmMockCtx,
      });
      bgmSeq.setTrack("beach");
      bgmSeq.unlock();
      await Promise.resolve();
      assert.equal(resumeCalls, 1, "BgmSequencer.unlock() resumes suspended AudioContext once");
      assert.equal(bgmSeq.isPlaying(), true, "Queued track starts when unlocked");
      bgmSeq.unlock();
      assert.equal(resumeCalls, 1, "Repeated BgmSequencer.unlock() is idempotent while running");
      bgmSeq.stop();

      const aimGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      aimGame.startNewGame("prism_knight", false, "AimHero", false);
      aimGame.mobileUpdateAttackAim(-Math.PI / 2);
      assert.equal(aimGame.player.facingDir, "up", "mobileUpdateAttackAim updates facingDir upward");
      aimGame.mobileUpdateAttackAim(Math.PI);
      assert.equal(aimGame.player.facingDir, "left", "mobileUpdateAttackAim updates facingDir left");
    }

    // --- BUG 08: SaveSystem queueCloudSave "pending" + flushCloudSave (Debounced + In-Flight Next-Queued) ---
    {
      let releaseFirstWrite!: () => void;
      let writeIndex = 0;
      const writtenGolds: number[] = [];
      let cloudVer = 0;
      const asyncProvider: CloudSaveProvider = {
        async fetchSave() {
          return { save: null, version: cloudVer, updatedAt: null };
        },
        async putSave(save, expectedVersion) {
          writeIndex += 1;
          const idx = writeIndex;
          assert.equal(expectedVersion, cloudVer, "Sequential flush uses updated cloudVersion");
          if (idx === 1) {
            await new Promise<void>((resolve) => {
              releaseFirstWrite = resolve;
            });
          }
          cloudVer += 1;
          writtenGolds.push(save.player.gold);
          return { save, version: cloudVer, updatedAt: new Date().toISOString() };
        },
        async importLocalSave(save, expectedVersion, key) {
          return this.putSave(save, expectedVersion, key);
        },
      };

      const saveSys = new SaveSystem();
      saveSys.setAccountScope("bug08-tester");
      localStorage.removeItem("pixtel_save_bug08-tester");
      saveSys.setCloudProvider(asyncProvider);
      await saveSys.restoreCloudSave();

      const baseSave: SaveDataV2 = {
        version: 3,
        savedAt: Date.now(),
        classId: "prism_knight",
        mapId: "town",
        player: {
          name: "Bug08Hero",
          x: 100,
          y: 100,
          hp: 100,
          level: 2,
          xp: 0,
          xpNext: 100,
          gold: 111,
          overdrive: 0,
          respawnWaypointId: "wp_town",
        },
        equipment: {},
        bag: [],
        unlockedWaypoints: [],
        openedChests: [],
        quests: {},
        stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
      };

      assert.equal(saveSys.save(baseSave), true);
      assert.equal(saveSys.cloudSyncStatus, "pending", "queueCloudSave immediately transitions status to pending");
      assert.equal(saveSys.hasPendingCloudSave(), true, "hasPendingCloudSave() is true during 1.5s debounce");

      const flushPromise = saveSys.flushCloudSave();
      await sleep(15);
      assert.equal(saveSys.cloudSyncStatus, "syncing");
      assert.equal(saveSys.hasPendingCloudSave(), true);

      // Queue a second save WHILE the first putSave is still in-flight!
      assert.equal(
        saveSys.save({ ...baseSave, savedAt: Date.now() + 1, player: { ...baseSave.player, gold: 222 } }),
        true
      );
      releaseFirstWrite();
      const flushedOk = await flushPromise;
      assert.equal(flushedOk, true, "flushCloudSave returns true after flushing both saves");
      assert.deepEqual(writtenGolds, [111, 222], "flushCloudSave drains debounced AND in-flight next-queued saves");
      assert.equal(saveSys.hasPendingCloudSave(), false, "hasPendingCloudSave() is false once synced");
      assert.equal(saveSys.cloudSyncStatus, "saved");
    }

    // --- BUG 10: Combat Ranged N3 Stamina Refund & Projectile hitStyle ("heavy" Counter Interrupts) ---
    {
      // 1. Chroma Mage N1/N2/N3 piercing 2 enemies refunds +6 once per N3 cast & interrupts counter
      const mh = makeTestHarness("chroma_mage");
      mh.spawner.enemies.length = 0;
      const mTarget1 = spawnDummyEnemy(mh.spawner, mh.player.x + 28, mh.player.y, "quartz_stalker");
      const mTarget2 = spawnDummyEnemy(mh.spawner, mh.player.x + 56, mh.player.y, "quartz_stalker");
      mTarget1.bleachShield = 0;
      mTarget2.bleachShield = 0;
      mh.player.stamina = 40;
      mh.player.aimAngle = 0;

      // N1 & N2 -> light, +0 finisher stamina (suppress elemental reaction ICD to isolate raw N1/N2 hit refund)
      mTarget1.reactionIcd = 5;
      mTarget2.reactionIcd = 5;
      mh.player.atkCd = 0;
      mh.combat.performPrimaryAttack(mh.ctx);
      assert.equal(mh.projectiles[0]?.hitStyle, "light");
      mh.player.atkCd = 0;
      mh.combat.performPrimaryAttack(mh.ctx);
      assert.equal(mh.projectiles[1]?.hitStyle, "light");
      for (let t = 0; t < 25; t++) mh.combat.update(mh.ctx, 0.02);
      assert.equal(mh.player.stamina, 40, "Mage N1/N2 projectiles grant +0 finisher stamina");

      // N3 -> heavy projectile, interrupts counter & refunds +6 ONCE across 2 pierced targets
      mh.projectiles.length = 0;
      mTarget1.counterWindupTime = 0.6;
      mTarget1.reactionIcd = 5;
      mTarget2.reactionIcd = 5;
      mh.player.stamina = 40;
      mh.player.atkCd = 0;
      mh.combat.performPrimaryAttack(mh.ctx);
      const mageN3 = mh.projectiles[0];
      assert.ok(mageN3, "Mage N3 spawns projectile");
      assert.equal(mageN3.hitStyle, "heavy", "Mage N3 finisher projectile carries hitStyle: heavy");
      for (let t = 0; t < 30; t++) mh.combat.update(mh.ctx, 0.02);
      assert.equal(mTarget1.counterWindupTime, 0, "Mage N3 heavy projectile interrupts enemy counter");
      assert.ok(mTarget1.vulnTime >= 1.75, "Counter interrupt exposes weakpoint (2.4s base minus 0.6s elapsed ticks)");
      assert.equal(mh.player.stamina, 46, "Mage N3 piercing 2 enemies refunds +6 stamina exactly once");

      // Mage Charged Attack -> heavy, interrupts counter, no N3 finisher refund (suppress reaction ICD to isolate raw N3 refund)
      mh.projectiles.length = 0;
      mTarget1.element = null;
      mTarget2.element = null;
      mTarget1.reactionIcd = 5;
      mTarget2.reactionIcd = 5;
      mTarget2.counterWindupTime = 0.6;
      mh.player.stamina = 60;
      mh.combat.performChargedAttack(mh.ctx, false);
      assert.equal(mh.projectiles[0]?.hitStyle, "heavy", "Mage Charged projectile preserves hitStyle: heavy");
      const stamAfterChargeSpend = mh.player.stamina;
      for (let t = 0; t < 30; t++) mh.combat.update(mh.ctx, 0.02);
      assert.equal(mTarget2.counterWindupTime, 0, "Mage Charged projectile interrupts enemy counter");
      assert.equal(mh.player.stamina, stamAfterChargeSpend, "Mage Charged attack does not trigger N3 stamina refund");

      // 2. Pixel Tinker N3 shoot_heavy piercing 2 enemies refunds +6 once & interrupts counter
      const th = makeTestHarness("pixel_tinker");
      th.spawner.enemies.length = 0;
      const tTarget1 = spawnDummyEnemy(th.spawner, th.player.x + 28, th.player.y, "quartz_stalker");
      const tTarget2 = spawnDummyEnemy(th.spawner, th.player.x + 58, th.player.y, "quartz_stalker");
      tTarget1.bleachShield = 0;
      tTarget2.bleachShield = 0;
      th.player.aimAngle = 0;
      th.player.comboStep = 2;
      th.player.stamina = 50;
      th.player.atkCd = 0;
      th.combat.performPrimaryAttack(th.ctx);
      assert.equal(th.player.attackAnimKind, "shoot_heavy");
      assert.equal(th.projectiles[0]?.hitStyle, "heavy", "Tinker N3 projectile carries hitStyle: heavy");
      tTarget1.counterWindupTime = 0.6;
      for (let t = 0; t < 25; t++) th.combat.update(th.ctx, 0.02);
      assert.equal(tTarget1.counterWindupTime, 0, "Tinker N3 heavy projectile interrupts enemy counter");
      assert.equal(th.player.stamina, 56, "Tinker N3 piercing 2 enemies refunds +6 stamina exactly once");
    }

    // --- BUG 04, BUG 09, BUG 11, BUG 15 (Live StartCoopServer WS/HTTP Regression) ---
    {
      const ORIGIN = "https://game.example";
      const ADMIN_TOKEN = "bug-reg-admin-token-0001";
      const ALICE_TOKEN = "bug-reg-alice-token-0002";
      const BOB_TOKEN = "bug-reg-bob-token-000003";
      const BACKEND_TOKEN = "bug-reg-backend-token-0004";

      const repo = new InMemoryPlayerDataRepository();
      repo.seedUser("00000000-0000-4000-9000-000000000001", "RegAdmin", "admin", createStarterSaveForUser("RegAdmin"));
      repo.seedUser("00000000-0000-4000-9000-000000000002", "RegAlice", "player", createStarterSaveForUser("RegAlice"));
      repo.seedUser("00000000-0000-4000-9000-000000000003", "RegBob", "player", createStarterSaveForUser("RegBob"));
      repo.seedUser("00000000-0000-4000-9000-000000000004", "RegBackend", "player", createStarterSaveForUser("RegBackend"));
      (repo as PlayerDataRepository).signInWithUsernameOrEmail = async (identifier, password) => {
        const clean = identifier.trim().toLowerCase();
        if ((clean === "regbackend" || clean === "regbackend@example.com") && password === "BackendPass123!") {
          return {
            session: {
              access_token: BACKEND_TOKEN,
              refresh_token: "refresh-regbackend",
              expires_in: 3600,
              token_type: "bearer",
              user: { id: "00000000-0000-4000-9000-000000000004", user_metadata: { username: "RegBackend" } },
            },
            userId: "00000000-0000-4000-9000-000000000004",
            username: "RegBackend",
          };
        }
        return null;
      };
      const tokenMap = new Map<string, string>([
        [ADMIN_TOKEN, "00000000-0000-4000-9000-000000000001"],
        [ALICE_TOKEN, "00000000-0000-4000-9000-000000000002"],
        [BOB_TOKEN, "00000000-0000-4000-9000-000000000003"],
        [BACKEND_TOKEN, "00000000-0000-4000-9000-000000000004"],
      ]);

      const regSrv = await startCoopServer(0, "127.0.0.1", {
        repository: repo,
        accountVerifier: { async getUserId(tok) { return tokenMap.get(tok) ?? null; } },
        allowedOrigins: [ORIGIN],
        maintenanceToken: "bug-reg-maint-secret-token-32bytes",
      });
      const regBase = `http://127.0.0.1:${regSrv.port}`;
      const regWs = `ws://127.0.0.1:${regSrv.port}`;

      try {
        // Unit check: CombatSystem.damageEnemy remoteAttacker scales damage & skips Host under-level toast without mutating player.level
        {
          const unitH = makeTestHarness("prism_knight");
          const unitWarnings: string[] = [];
          unitH.player.level = 10;
          unitH.ctx.notify = (msg, tone) => {
            if (tone === "warn") unitWarnings.push(msg);
          };
          unitH.ctx.onGainXp = () => {
            assert.equal(unitH.player.level, 10, "player.level is not overwritten to Guest level during damageEnemy");
            unitH.player.level += 1;
          };
          const unitMob = spawnDummyEnemy(unitH.spawner, unitH.player.x + 30, unitH.player.y, "ash_hopper");
          unitMob.level = 10;
          unitMob.bleachShield = 0;
          unitMob.def = 10;
          unitMob.maxHp = 5000;
          unitMob.hp = 5000;

          unitH.combat.damageEnemy(
            unitH.ctx,
            unitMob,
            200,
            false,
            "hit-cyan",
            undefined,
            0,
            0,
            1,
            false,
            "light",
            { id: "guest_u", level: 2, atk: unitH.player.atk, weaponTier: 1 }
          );
          const dmgAsLv2 = 5000 - unitMob.hp;
          assert.equal(unitWarnings.length, 0, "remoteAttacker suppresses Host under-level warning toast");
          assert.equal(unitH.player.level, 10, "Host player.level remains untouched during Guest hit scaling");

          const hpMid = unitMob.hp;
          unitH.combat.damageEnemy(
            unitH.ctx,
            unitMob,
            200,
            false,
            "hit-cyan",
            undefined,
            0,
            0,
            1,
            false,
            "light",
            { id: "guest_u", level: 10, atk: unitH.player.atk, weaponTier: 1 }
          );
          const dmgAsLv10 = hpMid - unitMob.hp;
          assert.ok(dmgAsLv10 > dmgAsLv2 * 3, `remoteAttacker scales Lv.10 vs Lv.2 damage (${dmgAsLv10} vs ${dmgAsLv2})`);

          unitMob.hp = 5;
          unitH.combat.damageEnemy(
            unitH.ctx,
            unitMob,
            200,
            false,
            "hit-cyan",
            undefined,
            0,
            0,
            1,
            false,
            "light",
            { id: "guest_u", level: 2, atk: unitH.player.atk, weaponTier: 1 }
          );
          assert.equal(unitH.player.level, 11, "Killing blow with remoteAttacker preserves gainXp() level-up (10 -> 11)");
        }
        // BUG 04: Co-op Expansion Map Sync via live WS server relay (`welcome` + `player_state` + `world_state`)
        const coopStub = {
          onHudUpdate: () => {},
          onModalChange: () => {},
          onToast: () => {},
          onBossVictory: () => {},
        };
        const wsFactory = (u: string) => new WebSocket(u) as unknown as WebSocketLike;
        const host = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, coopStub, wsFactory);
        const guest = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, coopStub, wsFactory);
        host.coop.playerName = "HostBeach";
        guest.coop.playerName = "GuestMobile";
        host.startNewGame("prism_knight", false);
        guest.startNewGame("pixel_tinker", false);

        host.player.level = 10;
        guest.player.level = 10;
        guest.inv.gold = 777;
        guest.inv.addItem("pot_coating", 2, 0);
        host.discoveredMapIds.add("beach");
        host.discoveredMapIds.add("marsh");
        host.fastTravelToMap("beach");
        assert.equal(host.currentMapId, "beach");

        const code = await host.hostCoopSession({ mode: "ws", wsUrl: regWs });
        await guest.joinCoopSession(code, { mode: "ws", wsUrl: regWs });
        await waitUntil(() => guest.currentMapId === "beach", 2000);
        assert.equal(guest.currentMapId, "beach", "Guest switches to Host's beach map upon welcome");
        assert.equal(guest.world.mapId, "beach", "Guest loads isolated beach WorldMap");
        assert.equal(guest.inv.gold, 777, "Map sync preserves Guest inventory & gold");

        // Host travels to marsh -> Guest syncs via player_state / world_state relay
        host.fastTravelToMap("marsh");
        host.tickNetwork(0.2);
        await waitUntil(() => guest.currentMapId === "marsh", 2000);
        assert.equal(guest.currentMapId, "marsh", "Guest follows Host transition to marsh via Co-op relay");

        // Packet union type + server relay preserves mapId and strips invalid mapId
        const sampleWelcome: NetGamePacket = {
          type: "welcome",
          hostId: "h1",
          roomCode: code,
          mapId: "beach",
          waypoints: [],
          openedChests: [],
          players: [{ ...(host as unknown as { _buildLocalPlayerSnapshot: () => PlayerNetSnapshot })._buildLocalPlayerSnapshot(), mapId: "beach" }],
          enemies: [],
          totems: [],
          bossLock: null,
        };
        assert.equal(sampleWelcome.mapId, "beach");
        guest.leaveCoopSession();
        host.leaveCoopSession();

        // BUG 09: Gateway Session Takeover (4001) + GameGatewayClient non-loop on 4001
        const openWs = async () => {
          const ws = new WebSocket(regWs, { headers: { Origin: ORIGIN } });
          const msgs: WsServerToClientMsg[] = [];
          let closed: { code: number; reason: string } | null = null;
          ws.on("message", (d) => {
            try {
              msgs.push(JSON.parse(d.toString()) as WsServerToClientMsg);
            } catch {
              // ignore
            }
          });
          ws.on("close", (code, reason) => {
            closed = { code, reason: reason.toString() };
          });
          await new Promise<void>((res, rej) => {
            ws.once("open", res);
            ws.once("error", rej);
          });
          return { ws, msgs, getClosed: () => closed };
        };

        const stalePeer = await openWs();
        stalePeer.ws.send(JSON.stringify({
          op: "gateway_join",
          protocolVersion: WS_PROTOCOL_VERSION,
          accessToken: ALICE_TOKEN,
          serverId: "aethel-1",
          mapId: "town",
        }));
        await waitUntil(() => stalePeer.msgs.some((m) => m.op === "gateway_ready"));

        const takeoverPeer = await openWs();
        takeoverPeer.ws.send(JSON.stringify({
          op: "gateway_join",
          protocolVersion: WS_PROTOCOL_VERSION,
          accessToken: ALICE_TOKEN,
          serverId: "aethel-1",
          mapId: "beach",
        }));
        await waitUntil(
          () => takeoverPeer.msgs.some((m) => m.op === "gateway_ready") && stalePeer.getClosed() !== null,
          2000
        );
        assert.equal(
          takeoverPeer.msgs.some((m) => m.op === "gateway_ready"),
          true,
          "Reconnect with same userId succeeds via controlled session takeover"
        );
        assert.equal(stalePeer.getClosed()?.code, 4001, "Stale WS is closed with supersede code 4001");

        // Verify GameGatewayClient handles 4001 close without self-fighting reconnect loop
        let gwClientSockets = 0;
        const gwStatuses: string[] = [];
        const gwClient = new GameGatewayClient(
          {
            onStatus: (s) => gwStatuses.push(s),
            onReady: () => {},
            onPresence: () => {},
            onChat: () => {},
            onError: () => {},
          },
          (url) => {
            gwClientSockets += 1;
            return new WebSocket(url, { headers: { Origin: ORIGIN } }) as unknown as WebSocketLike;
          }
        );
        setRuntimeApiOverride(regBase);
        await gwClient.connect("aethel-1", "town", BOB_TOKEN);
        assert.equal(gwClient.status, "connected");
        // Another socket supersedes BOB_TOKEN -> gwClient receives 4001 and stops cleanly
        const bobTakeover = await openWs();
        bobTakeover.ws.send(JSON.stringify({
          op: "gateway_join",
          protocolVersion: WS_PROTOCOL_VERSION,
          accessToken: BOB_TOKEN,
          serverId: "aethel-1",
          mapId: "town",
        }));
        await waitUntil(() => gwClient.status === "offline", 2000);
        await sleep(120);
        assert.equal(gwClient.status, "offline", "GameGatewayClient drops cleanly to offline on 4001");
        assert.equal(gwClientSockets, 1, "GameGatewayClient does NOT spin into reconnect loop on 4001");

        takeoverPeer.ws.close();
        bobTakeover.ws.close();
        gwClient.disconnect();

        // BUG 11: Server VALID_ATTACK_KINDS preserves all 41 HeroAttackKind values over Gateway presence
        const allAttackKindMap: Record<HeroAttackKind, true> = {
          punch_1: true,
          punch_2: true,
          punch_3: true,
          uppercut: true,
          slash_1: true,
          slash_2: true,
          cleave: true,
          thrust: true,
          overhead_slam: true,
          halberd_sweep: true,
          iaido_draw: true,
          flurry_1: true,
          flurry_2: true,
          spin: true,
          dual_cross_slash: true,
          chakram_throw: true,
          cast_1: true,
          cast_2: true,
          cast_3: true,
          cast_heavy: true,
          cast_ult: true,
          orb_levitate: true,
          staff_whirl: true,
          shoot: true,
          shoot_heavy: true,
          beam: true,
          recoil_barrage: true,
          storm: true,
          b1_lance_refract: true,
          b1_astrolabe_cast: true,
          b1_chrono_recoil: true,
          bow_quick_shot: true,
          bow_recurve_volley: true,
          bow_long_pierce: true,
          bow_elem_shot: true,
          crossbow_snap: true,
          crossbow_heavy_bolt: true,
          crossbow_repeater: true,
          crossbow_deadeye: true,
          ranger_quickstep: true,
          ranger_chromatic_hunt: true,
        };
        const all41Kinds = Object.keys(allAttackKindMap) as HeroAttackKind[];
        assert.equal(all41Kinds.length, 41, "HeroAttackKind defines 41 animation kinds");

        const senderWs = await openWs();
        const watcherWs = await openWs();
        senderWs.ws.send(JSON.stringify({
          op: "gateway_join",
          protocolVersion: WS_PROTOCOL_VERSION,
          accessToken: ALICE_TOKEN,
          serverId: "aethel-1",
          mapId: "town",
        }));
        watcherWs.ws.send(JSON.stringify({
          op: "gateway_join",
          protocolVersion: WS_PROTOCOL_VERSION,
          accessToken: BOB_TOKEN,
          serverId: "aethel-1",
          mapId: "town",
        }));
        await waitUntil(
          () =>
            senderWs.msgs.some((m) => m.op === "gateway_ready") &&
            watcherWs.msgs.some((m) => m.op === "gateway_ready")
        );

        const baseSnap: PlayerNetSnapshot = {
          id: "u",
          name: "RegAlice",
          isHost: false,
          classId: "pixel_tinker",
          level: 10,
          hp: 100,
          maxHp: 100,
          x: 120,
          y: 120,
          facing: 1,
          facingDir: "right",
          aimAngle: 0,
          animState: "attack",
          attackKind: "punch_1",
          attackProgress: 0.5,
          shieldGuard: false,
          aegisActive: false,
          buffActive: false,
          chargePct: 0,
          walkTime: 0,
          equip: { helmet: null, armor: null, weapon: null, boots: null, accessory: null },
        };
        for (const kind of all41Kinds) {
          watcherWs.msgs.length = 0;
          senderWs.ws.send(JSON.stringify({
            op: "gateway_presence",
            mapId: "town",
            player: { ...baseSnap, attackKind: kind },
          }));
          await waitUntil(() =>
            watcherWs.msgs.some((m) => m.op === "gateway_presence" && m.action === "upsert")
          );
          const got = watcherWs.msgs.find(
            (m): m is Extract<WsServerToClientMsg, { op: "gateway_presence"; action: "upsert" }> =>
              m.op === "gateway_presence" && m.action === "upsert"
          );
          assert.equal(got?.player.attackKind, kind, `Gateway preserves HeroAttackKind '${kind}' without truncating`);
          await sleep(85);
        }
        senderWs.ws.close();
        watcherWs.ws.close();

        // BUG 15: Public GET /api/items/overrides + CORS + RBAC + Client Helpers + No 250-item Truncation
        const unauthAdminPatch = await fetch(`${regBase}/api/admin/items/pot_hp`, {
          method: "PATCH",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ buyPrice: 77 }),
        });
        assert.equal(unauthAdminPatch.status, 401, "Admin item override endpoint stays protected");

        const playerAdminPatch = await fetch(`${regBase}/api/admin/items/pot_hp`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${ALICE_TOKEN}`, Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ buyPrice: 77 }),
        });
        assert.equal(playerAdminPatch.status, 403, "Non-admin player cannot patch item overrides");

        const adminPatch = await fetch(`${regBase}/api/admin/items/pot_hp`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ buyPrice: 77, sellPrice: 33, enabled: true, notes: "Event discount" }),
        });
        assert.equal(adminPatch.status, 200);

        const publicOvRes = await fetch(`${regBase}/api/items/overrides`, {
          headers: { Origin: ORIGIN },
        });
        assert.equal(publicOvRes.status, 200, "Public GET /api/items/overrides returns 200");
        assert.equal(
          publicOvRes.headers.get("access-control-allow-origin"),
          ORIGIN,
          "GET /api/items/overrides sets CORS header"
        );
        const publicOvJson = (await publicOvRes.json()) as { overrides: Array<{ itemId: string; buyPrice?: number }> };
        assert.equal(publicOvJson.overrides.some((o) => o.itemId === "pot_hp" && o.buyPrice === 77), true);

        setRuntimeApiOverride(regBase);
        const ovChanged = await syncItemCatalogOverrides(true);
        assert.equal(ovChanged, true, "syncItemCatalogOverrides fetches overrides from public endpoint");
        assert.equal(getItemCatalogOverride("pot_hp")?.buyPrice, 77);
        assert.equal(getEffectiveBuyPrice(ITEMS.pot_hp), 77, "getEffectiveBuyPrice uses synced override");
        assert.equal(getEffectiveBaseSellPrice(ITEMS.pot_hp), 33, "getEffectiveBaseSellPrice uses synced override");
        assert.equal(getEffectiveItemSellValue(createItemInstance("pot_hp", 3, 0), true), 99);

        // Verify Admin reward catalog source has no 250 truncation and ITEMS has 151 items
        assert.ok(Object.keys(ITEMS).length >= 151, "Catalog defines all 151+ items");
        const adminSrc = fs.readFileSync(path.resolve(process.cwd(), "src/admin/main.ts"), "utf8");
        assert.equal(adminSrc.includes(".slice(0, 250)"), false, "Admin item selector no longer truncates at 250");

        // AccountClient with empty Supabase env (isConfigured === false) + backend API lifecycle (username & email)
        setRuntimeApiOverride(regBase);
        for (const identifier of ["RegBackend", "regbackend@example.com"] as const) {
          const authStore = new Map<string, string>();
          const authStorage: Storage = {
            get length() {
              return authStore.size;
            },
            clear() {
              authStore.clear();
            },
            getItem(k: string) {
              return authStore.get(k) ?? null;
            },
            key(i: number) {
              return Array.from(authStore.keys())[i] ?? null;
            },
            removeItem(k: string) {
              authStore.delete(k);
            },
            setItem(k: string, v: string) {
              authStore.set(k, v);
            },
          };

          const ac1 = new AccountClient({ storage: authStorage });
          assert.equal(ac1.isConfigured, false, "Empty Supabase env keeps isConfigured === false");

          const loggedIn = await ac1.login(identifier, "BackendPass123!");
          assert.equal(loggedIn.username, "RegBackend", `Backend /api/auth/login succeeds for '${identifier}'`);
          assert.ok(ac1.sessionLeaseId, `Login via '${identifier}' receives sessionLeaseId`);
          assert.equal(
            await ac1.accessToken(),
            BACKEND_TOKEN,
            `accessToken() returns backend token for '${identifier}' when !isConfigured`
          );
          assert.ok(
            authStorage.getItem("pixtel_supabase_auth_v1"),
            `Backend session persisted for '${identifier}'`
          );

          const ac2 = new AccountClient({ storage: authStorage });
          assert.equal(ac2.isConfigured, false);
          const restored = await ac2.restore();
          assert.equal(
            restored?.username,
            "RegBackend",
            `restore() reclaims session via /api/session/claim for '${identifier}'`
          );
          assert.ok(ac2.sessionLeaseId, `restore() updates sessionLeaseId for '${identifier}'`);
          assert.equal(await ac2.accessToken(), BACKEND_TOKEN);

          await ac2.logout();
          assert.equal(ac2.account, null, `logout() clears account for '${identifier}'`);
          assert.equal(await ac2.accessToken(), null, `accessToken() is null after logout for '${identifier}'`);
          assert.equal(
            authStorage.getItem("pixtel_supabase_auth_v1"),
            null,
            `logout() clears backend session storage for '${identifier}'`
          );
          assert.equal(await ac2.restore(), null, `restore() returns null after logout for '${identifier}'`);

          await assert.rejects(
            ac2.login(identifier, "WrongPassword123!"),
            /chưa đúng/i,
            `Invalid password rejected cleanly for '${identifier}'`
          );
        }
      } finally {
        setRuntimeApiOverride("");
        await regSrv.close();
      }
    }

    // --- BUG 16: Quest Full-Bag Stash Overflow/Block, Shop Auto-Save & Dynamic Bag Capacity Toast ---
    {
      const origGetElementById = (document as { getElementById?: (id: string) => unknown }).getElementById;
      type FakeEl = {
        id: string;
        dataset: Record<string, string>;
        classList: {
          add: (...cls: string[]) => void;
          remove: (...cls: string[]) => void;
          toggle: (cls: string, force?: boolean) => void;
          contains: (cls: string) => boolean;
        };
        style: Record<string, string>;
        width: number;
        height: number;
        textContent: string;
        title: string;
        disabled: boolean;
        listeners: Record<string, Array<(ev?: unknown) => void>>;
        _html: string;
        innerHTML: string;
        addEventListener: (type: string, fn: (ev?: unknown) => void) => void;
        click: () => void;
        getContext: () => ReturnType<ReturnType<typeof makeMockCanvas>["getContext"]>;
        querySelectorAll: (sel: string) => FakeEl[];
        querySelector: (sel: string) => FakeEl | null;
        scrollIntoView: () => void;
      };

      const origRaf = (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame;
      (globalThis as { requestAnimationFrame?: (cb: (t: number) => void) => number }).requestAnimationFrame = () => 1;

      const makeFakeEl = (id: string, dataset: Record<string, string> = {}): FakeEl => {
        const classes = new Set<string>(["hidden"]);
        const baseMockCtx = makeMockCanvas().getContext();
        const mockCtx = {
          ...baseMockCtx,
          canvas: { width: 144, height: 168 },
          createRadialGradient: () => ({ addColorStop: () => {} }),
        };
        let childIndex = new Map<string, FakeEl[]>();
        const rebuildChildren = (html: string) => {
          childIndex = new Map<string, FakeEl[]>();
          const push = (sel: string, el: FakeEl) => {
            const arr = childIndex.get(sel) ?? [];
            arr.push(el);
            childIndex.set(sel, arr);
          };
          for (const m of html.matchAll(/data-buy="([^"]+)"/g)) {
            push("[data-buy]", makeFakeEl(`buy_${m[1]}`, { buy: m[1] }));
          }
          for (const m of html.matchAll(/data-buy-backpack="([^"]+)"/g)) {
            push("[data-buy-backpack]", makeFakeEl(`bp_${m[1]}`, { buyBackpack: m[1] }));
          }
          for (const m of html.matchAll(/data-turnin="([^"]+)"/g)) {
            push("[data-turnin]", makeFakeEl(`turnin_${m[1]}`, { turnin: m[1] }));
          }
          if (html.includes('id="inv-act-unequip"')) {
            push("#inv-act-unequip", makeFakeEl("inv-act-unequip"));
          }
        };
        const el: FakeEl = {
          id,
          dataset,
          classList: {
            add: (...c) => c.forEach((x) => classes.add(x)),
            remove: (...c) => c.forEach((x) => classes.delete(x)),
            toggle: (c, f) => {
              if (f === undefined) {
                if (classes.has(c)) classes.delete(c);
                else classes.add(c);
              } else if (f) classes.add(c);
              else classes.delete(c);
            },
            contains: (c) => classes.has(c),
          },
          style: {},
          width: 68,
          height: 68,
          textContent: "",
          title: "",
          disabled: false,
          listeners: {},
          _html: "",
          get innerHTML() {
            return el._html;
          },
          set innerHTML(val: string) {
            el._html = val;
            rebuildChildren(val);
          },
          addEventListener: (type, fn) => {
            const arr = el.listeners[type] ?? [];
            arr.push(fn);
            el.listeners[type] = arr;
          },
          click: () => {
            for (const fn of el.listeners.click ?? []) fn({ stopPropagation: () => {}, currentTarget: el });
          },
          getContext: () => mockCtx,
          querySelectorAll: (sel: string) => childIndex.get(sel) ?? [],
          querySelector: (sel: string) => (childIndex.get(sel) ?? [])[0] ?? null,
          scrollIntoView: () => {},
        };
        return el;
      };

      const domIds = new Map<string, FakeEl>();
      const getOrCreateFake = (id: string) => {
        let e = domIds.get(id);
        if (!e) {
          e = makeFakeEl(id);
          domIds.set(id, e);
        }
        return e;
      };
      (document as { getElementById: (id: string) => unknown }).getElementById = (id: string) => getOrCreateFake(id);

      try {
        const toasts16: string[] = [];
        const g16 = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
          onHudUpdate: () => {},
          onModalChange: () => {},
          onToast: (m) => toasts16.push(m),
          onBossVictory: () => {},
        });
        g16.startNewGame("prism_knight", false, "Bug16Hero", false);
        const dlg = new DialogueModalUI(g16);

        // 16C: Shop buy & backpack upgrade auto-save via saveGame(false)
        g16.inv.gold = 2000;
        g16.saveGame(false);
        dlg.show("npc_merchant");
        const buyBtn = getOrCreateFake("dialogue-body").querySelectorAll("[data-buy]").find((b) => b.dataset.buy === "pot_hp")!;
        assert.ok(buyBtn, "Merchant renders Buy button for pot_hp");
        const potBefore = g16.inv.countItem("pot_hp");
        buyBtn.click();
        assert.equal(g16.inv.countItem("pot_hp"), potBefore + 1, "Shop buy adds pot_hp");
        assert.equal(
          g16.saveSys.load()?.bag.find((b) => b.defId === "pot_hp")?.qty,
          potBefore + 1,
          "Shop purchase immediately persists to saveSys"
        );

        const bpBtn = getOrCreateFake("dialogue-body").querySelector("[data-buy-backpack]")!;
        assert.ok(bpBtn, "Merchant renders backpack upgrade button");
        bpBtn.click();
        assert.equal(g16.inv.bagCapacity, 50, "Backpack upgraded to 50 slots");
        assert.equal(g16.saveSys.load()?.bagCapacity, 50, "Backpack upgrade immediately persists to saveSys");

        // 16D: Inventory full unequip message uses dynamic bagCapacity (50/50, NOT hardcoded 40/40)
        const invUi = new InventoryModalUI(g16);
        g16.inv.addItem("wpn_starter", 1, 0);
        const wpnToEquip = g16.inv.bag.find((b) => b.defId === "wpn_starter")!;
        g16.inv.equipFromBag(wpnToEquip.uid, "prism_knight");
        while (g16.inv.bag.length < g16.inv.bagCapacity) {
          g16.inv.addItem("wpn_meadow_edge", 1, 0);
        }
        toasts16.length = 0;
        invUi.show();
        (invUi as unknown as { selectedUid: string | null }).selectedUid = wpnToEquip.uid;
        invUi.render();
        const unequipBtn = getOrCreateFake("inv-item-detail").querySelector("#inv-act-unequip");
        assert.ok(unequipBtn, "Inventory detail renders #inv-act-unequip");
        unequipBtn.click();
        assert.ok(
          toasts16.some((t) => t.includes("(50/50)") && !t.includes("(40/40)")),
          `Inventory full toast displays dynamic bagCapacity (50/50), got: ${toasts16.join(" | ")}`
        );

        // 16B: Quest turn-in overflows rewards into Personal Stash when Bag is full, and blocks if both Bag & Stash are full
        g16.quests.reset();
        g16.quests.acceptQuest("q_intro_slime");
        g16.quests.recordEvent("kill_enemy", "null_slime", 5);
        assert.equal(g16.quests.getState("q_intro_slime"), "completable");
        g16.inv.stash.length = 0;
        toasts16.length = 0;
        dlg.show("npc_elder");
        const turnInBtn = getOrCreateFake("dialogue-body")
          .querySelectorAll("[data-turnin]")
          .find((b) => b.dataset.turnin === "q_intro_slime")!;
        assert.ok(turnInBtn, "Elder dialogue renders turn-in button");
        turnInBtn.click();
        assert.equal(g16.quests.getState("q_intro_slime"), "completed", "Quest completes when Stash can hold overflow");
        assert.ok(
          g16.inv.stash.some((s) => s.defId === STARTER_WEAPON_BY_CLASS.prism_knight),
          "Quest reward overflows safely into Personal Stash instead of being dropped"
        );
        assert.ok(
          toasts16.some((t) => t.includes("Rương Cá Nhân")),
          "Notifies player that quest reward moved to Personal Stash"
        );

        // Now fill Stash completely (80/80) as well, keep Bag full (50/50), and test q_meadow_boss (rewards mat_warden_crest + wpn)
        while (g16.inv.stash.length < MAX_STASH_SLOTS) {
          g16.inv.stash.push(createItemInstance("wpn_meadow_edge", 1, 0));
        }
        g16.quests.reset();
        const blockerQ = QUESTS.find((q) => (q.rewards.items?.length ?? 0) > 0 || (q.rewards.classRewards?.length ?? 0) > 0)!;
        g16.quests.acceptQuest(blockerQ.id);
        for (const obj of blockerQ.objectives) {
          g16.quests.recordEvent(obj.kind, obj.targetId, obj.required);
        }
        assert.equal(g16.quests.getState(blockerQ.id), "completable");
        toasts16.length = 0;
        dlg.show("npc_elder");
        const blockedTurnIn = getOrCreateFake("dialogue-body")
          .querySelectorAll("[data-turnin]")
          .find((b) => b.dataset.turnin === blockerQ.id)!;
        assert.ok(blockedTurnIn);
        blockedTurnIn.click();
        assert.equal(
          g16.quests.getState(blockerQ.id),
          "completable",
          "Quest turn-in aborts cleanly BEFORE turnInQuest when BOTH Bag & Stash are full"
        );
        assert.ok(
          toasts16.some((t) => t.includes("đầy")),
          "Blocked quest turn-in explains full Bag + Stash"
        );
      } finally {
        if (origRaf !== undefined) {
          (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = origRaf;
        } else {
          delete (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame;
        }
        if (origGetElementById) {
          (document as { getElementById: (id: string) => unknown }).getElementById = origGetElementById;
        } else {
          delete (document as { getElementById?: unknown }).getElementById;
        }
      }
    }

    results.push(
      "PASS · BUG 01–16 Regression Suite (Expansion Bosses/Drops, Co-op MapId, Save Pending/Flush, WS 4001 Takeover, Ranged N3/hitStyle, 31 AttackKinds, Overrides & Quest Stash Overflow)"
    );
  }

  // Suite 36: Cloud Supabase Auth, Username/Email Login, Recovery, Auto-Refresh, Guest Upgrade & Lease Fencing
  {
    await runAuthTestSuite(results);
  }

  // Suite 37: Wave 4 16-Bit UI/HUD Overhaul, Vietnamese font.js, Hierarchical Rigs & 27-Species Atlas
  {
    runWave4UiAndRigTests(results);
  }

  // Suite 38: Camera Zoom, Auto-Resolution Profiles, Min/Max FOV Clamps & Screen-World Mapping
  {
    const mobile = detectDisplayProfile(844, 390, 2);
    assert.equal(mobile.tier, "hd");
    assert.equal(mobile.autoZoom, 0.84);

    const hd = detectDisplayProfile(1366, 768, 1);
    assert.equal(hd.tier, "hd");
    assert.equal(hd.autoZoom, 0.74);

    const fhd = detectDisplayProfile(1920, 1080, 1);
    assert.equal(fhd.tier, "fhd");
    assert.equal(fhd.autoZoom, 0.68);
    const fhdMetrics = computeViewportMetrics(fhd.autoZoom);
    assert.ok(fhdMetrics.tilesX >= 43 && fhdMetrics.tilesY >= 24, "FHD default reveals ~44x25 tiles for clear bullet/mob sightlines");

    const qhd = detectDisplayProfile(2560, 1440, 1);
    assert.equal(qhd.tier, "qhd");
    assert.equal(qhd.autoZoom, 0.62);
    const qhdMetrics = computeViewportMetrics(qhd.autoZoom);
    assert.ok(qhdMetrics.tilesY >= 26 && qhdMetrics.tilesY <= 29, "2K default reveals ~27 vertical tiles");

    const fhdScaled125 = detectDisplayProfile(1536, 864, 1.25);
    assert.equal(fhdScaled125.effectiveW, 1920);
    assert.equal(fhdScaled125.tier, "fhd");

    const uw = detectDisplayProfile(3440, 1440, 1);
    assert.equal(uw.tier, "uhd");
    assert.equal(uw.autoZoom, 0.64);

    const uhd4k = detectDisplayProfile(3840, 2160, 1);
    assert.equal(uhd4k.tier, "uhd");
    assert.equal(uhd4k.autoZoom, 0.64);

    const clampedMin = computeViewportMetrics(0.1);
    assert.equal(clampedMin.zoom, MIN_CAMERA_ZOOM);
    assert.equal(clampedMin.viewW, 856);
    assert.equal(clampedMin.viewH, 482);

    const clampedMax = computeViewportMetrics(5.0);
    assert.equal(clampedMax.zoom, MAX_CAMERA_ZOOM);
    assert.equal(clampedMax.viewW, 416);
    assert.equal(clampedMax.viewH, 234);

    const camGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    camGame.startNewGame("prism_knight", false, "CameraTester", false);

    camGame.setCameraPreset("wide");
    assert.equal(camGame.cameraMode, "wide");
    assert.equal(camGame.viewW, 800);
    assert.equal(camGame.viewH, 450);
    assert.equal(camGame.canvas.width, 800);
    assert.equal(camGame.vfx.w, 800);

    camGame.setCameraZoom(0.75);
    assert.equal(camGame.cameraMode, "custom");
    assert.equal(camGame.viewW, 640);
    assert.equal(camGame.viewH, 360);

    const steppedOut = camGame.stepCameraZoom(-0.05);
    assert.equal(steppedOut.zoom, 0.7);
    assert.equal(camGame.viewW, 686);
    assert.equal(camGame.viewH, 386);

    for (const z of [0.56, 0.7, 1.15]) {
      camGame.setCameraZoom(z);
      const wx = camGame.player.x + 73.25;
      const wy = camGame.player.y - 41.5;
      const sc = camGame.worldToScreen(wx, wy);
      const roundTrip = camGame.screenToWorld(sc.x, sc.y);
      assert.ok(Math.abs(roundTrip.x - wx) < 0.01 && Math.abs(roundTrip.y - wy) < 0.01);
    }

    camGame.resetCameraAuto();
    assert.equal(camGame.cameraMode, "auto");

    results.push("PASS · Suite 38: Camera Zoom, Auto-Resolution Profiles, FOV Clamps & Screen-World Mapping");
  }

  // Suite 39: 4-Player Co-op Sync & Balance Patch Regression
  {
    await runCoopBalancePatchTests(results);
  }

  // Suite 40: PIXTEL Onboarding (Flow, Security, Validators, UI & Save V3)
  {
    await runOnboardingTestSuite(results);
  }

  // Suite 41: PIXTEL v4.1 Resilient Auth, Anti-Dupe Shared Loot, 6 Party-Scaled Co-op Mechanics, Emotes/Pings & Voice Chat
  {
    await runV41CoopAndAuthTests(results);
  }

  // Suite 42: Chroma Ranger Class, Bow/Crossbow Subtypes & FPS-Independent Attack Speed
  {
    await runRangerClassTests(results, makeMockCanvas);
  }

  // Suite 43: Runtime Crash & Freeze Resilience (Painter NaN/Inf, VfxManager, WebAudio, Boss Kill, Modal Recovery)
  {
    await runCrashResilienceTests(results, makeMockCanvas);
  }


  // Suite 44: Dynamic [Space] Dash & [E] Skill Animations + Bespoke Directional VFX (Zero Generic Cyan Rings)
  {
    const newModIds = [
      "pixtel/dash-burst",
      "pixtel/shield-slam",
      "pixtel/arcane-burst",
      "pixtel/ranger-shot",
      "pixtel/frame-skip",
      "pixtel/compile-turret",
    ];
    for (const id of newModIds) {
      assert.ok(PIXELFX_MODS[id], `PIXELFX_MODS registers '${id}'`);
    }

    const expectedPresets = [
      "dash-knight",
      "dash-mage",
      "dash-rogue",
      "dash-tinker",
      "dash-ranger",
      "shield-slam",
      "arcane-burst",
      "emp-blast",
      "ranger-shot",
      "ranger-volley",
      "ranger-heavy",
      "ranger-prism",
    ];
    for (const preset of expectedPresets) {
      assert.ok(ATLAS_PRESETS[preset], `ATLAS_PRESETS registers '${preset}'`);
    }

    const classes: Array<[import("../src/data/types").ClassId, string, string]> = [
      ["prism_knight", "dash-knight", "pixtel/shield-slam"],
      ["chroma_mage", "dash-mage", "pixtel/arcane-burst"],
      ["bit_rogue", "dash-rogue", "bleed-slash"],
      ["pixel_tinker", "dash-tinker", "emp-blast"],
      ["chroma_ranger", "dash-ranger", "ranger-shot"],
    ];

    for (const [cid, expectedDashPreset, expectedSkillFx] of classes) {
      // Verify 4 distinct dash pose frames bake cleanly per class
      for (let wf = 0; wf < 4; wf++) {
        const bakedDash = getOrBakePixelfxHero(cid, {}, "dash", wf, 1, "right", 0.62);
        assert.ok(bakedDash.w > 0 && bakedDash.h > 0, `${cid} dash pose frame ${wf} bakes cleanly`);
      }

      const fxGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      fxGame.startNewGame(cid, false, `Fx_${cid}`, false);
      fxGame.inv.equipment.weapon = createItemInstance(STARTER_WEAPON_BY_CLASS[cid]);

      const pooledCalls: string[] = [];
      const liveCalls: string[] = [];
      const origPooled = fxGame.vfx.spawnPooled.bind(fxGame.vfx);
      const origLive = fxGame.vfx.spawnLive.bind(fxGame.vfx);
      fxGame.vfx.spawnPooled = ((key: string, opts?: Record<string, unknown>) => {
        pooledCalls.push(key);
        return origPooled(key, opts as never);
      }) as typeof fxGame.vfx.spawnPooled;
      fxGame.vfx.spawnLive = ((modId: string, opts?: Record<string, unknown>) => {
        liveCalls.push(modId);
        return origLive(modId, opts as never);
      }) as typeof fxGame.vfx.spawnLive;

      // Test [Space] Dash VFX: spawns directional class dash preset, NEVER generic 'death-poof'!
      fxGame.player.dashCd = 0;
      fxGame.player.stamina = fxGame.player.maxStamina;
      const getCtx = () =>
        (fxGame as unknown as { _makeCombatContext: () => CombatContext })._makeCombatContext();
      fxGame.combat.performDash(getCtx(), 1, 0);
      assert.ok(
        pooledCalls.includes(expectedDashPreset),
        `${cid} [Space] Dash spawns '${expectedDashPreset}' (got ${pooledCalls.join(",")})`
      );
      assert.ok(!pooledCalls.includes("death-poof"), `${cid} [Space] Dash never spawns generic 'death-poof'`);

      // Step game update + render to exercise world-space dashEchoes silhouette rendering cleanly
      fxGame.step(0.04);
      (fxGame as unknown as { _render: () => void })._render();

      // Test [E] Starter Weapon Skill VFX: spawns vivid class VFX, NEVER 'impacts/shield-block' or 'explode-plasma'!
      pooledCalls.length = 0;
      liveCalls.length = 0;
      fxGame.player.skillCd = 0;
      fxGame.combat.performSkillE(getCtx());
      const allSkillFx = [...pooledCalls, ...liveCalls];
      assert.ok(
        allSkillFx.includes(expectedSkillFx),
        `${cid} [E] starter skill spawns '${expectedSkillFx}' (got ${allSkillFx.join(",")})`
      );
      assert.ok(!allSkillFx.includes("impacts/shield-block"), `${cid} [E] never spawns static cyan 'impacts/shield-block'`);
      assert.ok(!allSkillFx.includes("explode-plasma"), `${cid} [E] never spawns generic cyan 'explode-plasma'`);
      assert.ok(!allSkillFx.includes("death-poof"), `${cid} [E] never spawns generic 'death-poof'`);

      if (cid === "bit_rogue") {
        pooledCalls.length = 0;
        liveCalls.length = 0;
        fxGame.player.level = 10;
        fxGame.inv.equipment.weapon = createItemInstance("wpn_glitch_fangs");
        fxGame.player.skillCd = 0;
        fxGame.combat.performSkillE(getCtx());
        assert.ok(liveCalls.includes("pixtel/frame-skip") && pooledCalls.includes("dash-rogue"));
      }
      if (cid === "pixel_tinker") {
        pooledCalls.length = 0;
        liveCalls.length = 0;
        fxGame.player.level = 10;
        fxGame.inv.equipment.weapon = createItemInstance("wpn_pulse_carbine");
        fxGame.player.skillCd = 0;
        fxGame.combat.performSkillE(getCtx());
        assert.ok(liveCalls.includes("pixtel/compile-turret") && pooledCalls.includes("forge-sparks"));
      }
    }

    results.push("PASS · Suite 44: Dynamic [Space] Dash & [E] Skill Animations + Bespoke Directional VFX");
  }

  // Suite 45: Dungeon Rooms, Desert Temple, Hardcore 1-Life, Carry Damage & 5-Category Slots
  {
    runDungeonRoomsAndSlotsTests(results);
  }

  // Suite 46: Wave 2a Regression — VoiceChat Offer Symmetry, Co-op Walkability/XP, Inventory Level Gate, Carry Power & WS Enforcement
  {
    // 46a. VoiceChatManager strict offer symmetry, zero-deadlock on either join order, and mic permission denial feedback
    assert.notEqual(
      shouldInitiateVoiceOffer("p_aaa", "p_zzz"),
      shouldInitiateVoiceOffer("p_zzz", "p_aaa"),
      "Offer symmetry assigns exactly one initiator per peer pair"
    );
    assert.equal(shouldInitiateVoiceOffer("p_aaa", "p_aaa"), false, "Never self-initiate voice offer");

    const origRtc = (globalThis as Record<string, unknown>).RTCPeerConnection;
    const origDesc = (globalThis as Record<string, unknown>).RTCSessionDescription;
    const origNav = (globalThis as Record<string, unknown>).navigator;
    try {
      class MockRtcPeerConnection {
        signalingState: RTCSignalingState = "stable";
        connectionState: RTCPeerConnectionState = "new";
        remoteDescription: RTCSessionDescription | null = null;
        onicecandidate: ((ev: { candidate: null }) => void) | null = null;
        ontrack: ((ev: unknown) => void) | null = null;
        onconnectionstatechange: (() => void) | null = null;
        closed = false;
        addTrack() {}
        addTransceiver() {}
        close() {
          this.closed = true;
          this.connectionState = "closed";
        }
        async createOffer() {
          return { type: "offer" as const, sdp: "mock-offer-sdp" };
        }
        async createAnswer() {
          return { type: "answer" as const, sdp: "mock-answer-sdp" };
        }
        async setLocalDescription(desc: RTCSessionDescriptionInit) {
          this.signalingState = desc.type === "offer" ? "have-local-offer" : "stable";
        }
        async setRemoteDescription(desc: RTCSessionDescriptionInit) {
          this.remoteDescription = desc as RTCSessionDescription;
          this.signalingState = desc.type === "offer" ? "have-remote-offer" : "stable";
          if (desc.type === "answer") {
            this.connectionState = "connected";
            this.onconnectionstatechange?.();
          }
        }
        async addIceCandidate() {}
      }
      (globalThis as Record<string, unknown>).RTCPeerConnection = MockRtcPeerConnection;
      (globalThis as Record<string, unknown>).RTCSessionDescription = class {
        type: string;
        sdp?: string;
        constructor(init: { type: string; sdp?: string }) {
          this.type = init.type;
          this.sdp = init.sdp;
        }
      };

      let vcA!: VoiceChatManager;
      let vcB!: VoiceChatManager;
      const sentA: NetGamePacket[] = [];
      const sentB: NetGamePacket[] = [];
      const fakeCoopA = {
        isConnected: true,
        localId: "p_aaa",
        send: (pkt: NetGamePacket) => {
          sentA.push(pkt);
          if (pkt.type === "voice_state") vcB?.handleVoiceStatePacket(pkt);
          if (pkt.type === "voice_signal") void vcB?.handleVoiceSignalPacket("p_aaa", pkt);
        },
      } as unknown as CoopClient;
      const fakeCoopB = {
        isConnected: true,
        localId: "p_zzz",
        send: (pkt: NetGamePacket) => {
          sentB.push(pkt);
          if (pkt.type === "voice_state") vcA?.handleVoiceStatePacket(pkt);
          if (pkt.type === "voice_signal") void vcA?.handleVoiceSignalPacket("p_zzz", pkt);
        },
      } as unknown as CoopClient;

      const toastsA: string[] = [];
      Object.defineProperty(globalThis, "navigator", {
        configurable: true,
        value: {
          mediaDevices: {
            getUserMedia: async () => {
              const e = new Error("Permission denied");
              (e as Error & { name: string }).name = "NotAllowedError";
              throw e;
            },
          },
        },
      });
      vcA = new VoiceChatManager(fakeCoopA, {
        onStateChange: () => {},
        onStatusToast: (msg) => toastsA.push(msg),
      });
      vcB = new VoiceChatManager(fakeCoopB, {
        onStateChange: () => {},
      });

      // Smaller ID joins FIRST before peer B joins voice (previous deadlock!)
      await vcA.joinVoice(["p_zzz"]);
      assert.equal(vcA.lastMicError, "permission_denied", "Explicitly flags mic NotAllowedError");
      assert.ok(
        toastsA.some((m) => m.includes("Quyền Micro bị từ chối")),
        "Surfaces explicit mic permission denial notice while keeping Listen-Only"
      );
      assert.equal(
        sentA.some((p) => p.type === "voice_signal" && p.signal.kind === "offer"),
        false,
        "Does not send premature deadlocking offer to unjoined peer B"
      );

      // Now larger ID joins SECOND -> triggers symmetric non-deadlocking offer/answer!
      await vcB.joinVoice(["p_aaa"]);
      await sleep(15);
      assert.ok(
        sentA.some((p) => p.type === "voice_signal" && p.signal.kind === "offer"),
        "Initiator A automatically sends WebRTC offer once B joins voice"
      );
      assert.ok(
        sentB.some((p) => p.type === "voice_signal" && p.signal.kind === "answer"),
        "Responder B replies with WebRTC answer cleanly"
      );
    } finally {
      (globalThis as Record<string, unknown>).RTCPeerConnection = origRtc;
      (globalThis as Record<string, unknown>).RTCSessionDescription = origDesc;
      if (origNav === undefined) {
        delete (globalThis as Record<string, unknown>).navigator;
      } else {
        Object.defineProperty(globalThis, "navigator", { configurable: true, value: origNav });
      }
    }

    // 46b. BUG-V41-04 & BUG-V41-01: Co-op activity non-town / walkable footprint + zone enemy level scaling + XP level-up
    const gCoopAct = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    gCoopAct.startNewGame("prism_knight", false, "ActivityTester", false);
    assert.equal(
      gCoopAct.world.isInSafeTown(gCoopAct.player.x, gCoopAct.player.y),
      true,
      "New player starts inside Safe Town"
    );
    assert.equal(
      gCoopAct.startCoopActivity("obby_gauntlet"),
      false,
      "BUG-V41-04: Disallows opening Co-op activities inside Safe Town"
    );

    const syntheticWallWorld = {
      isInSafeTown: (wx: number, wy: number) => wx < 100 && wy < 100,
      isBlocked: (wx: number, wy: number, r = 10) => {
        // Wall block along X in [350, 420]
        return wx + r >= 350 && wx - r <= 420 && wy >= 100 && wy <= 350;
      },
    };
    assert.equal(
      isCoopActivityOriginWalkable("obby_gauntlet", 220, 220, 4, syntheticWallWorld, false),
      false,
      "BUG-V41-04: Rejects obby_gauntlet origin whose right lasers intersect wall at X=[350..420]"
    );
    const relocated = findSafeCoopActivityOrigin("obby_gauntlet", 220, 220, 4, syntheticWallWorld, false);
    assert.ok(relocated, "findSafeCoopActivityOrigin locates unobstructed arena nearby");
    assert.equal(
      isCoopActivityOriginWalkable("obby_gauntlet", relocated!.x, relocated!.y, 4, syntheticWallWorld, false),
      true,
      "Every node and goal in relocated obby_gauntlet is unobstructed"
    );
    const iceWave = getCoopWaveSpawnConfig("ice_cave");
    assert.ok(iceWave.targetLevel >= 16, "BUG-V41-04: Ice Cave Co-op waves scale to Lv.16+");
    assert.equal(
      iceWave.pool.includes("null_slime"),
      false,
      "BUG-V41-04: Ice Cave waves do not spawn Meadow Lv.1 slimes"
    );

    const lvBefore = gCoopAct.player.level;
    (
      gCoopAct as unknown as {
        _awardCoopActivityCompletion: (
          title: string,
          partySize: number,
          gold: number,
          xp: number,
          bonusItemDefIds: string[]
        ) => void;
      }
    )._awardCoopActivityCompletion("Test Activity", 2, 100, 600, []);
    assert.ok(
      gCoopAct.player.level > lvBefore,
      "BUG-V41-01: Co-op activity XP overflows through gainXp and levels up the player"
    );

    // 46c. Inventory requiredLevel enforcement + unrestricted bag/stash/Trade + ability override + Save V3
    const reqInv = new InventorySystem();
    reqInv.addItem("exp_wpn_solaris_lance", 1, 0);
    const t5Inst = reqInv.bag.find((b) => b.defId === "exp_wpn_solaris_lance")!;
    assert.equal(getItemRequiredLevel(ITEMS.exp_wpn_solaris_lance!, t5Inst), 24);
    assert.equal(
      canEquipItem(t5Inst, "prism_knight", 5).ok,
      false,
      "Lv.5 cannot equip Lv.24 expansion weapon"
    );
    const blockedRes = reqInv.equipFromBag(t5Inst.uid, "prism_knight", 5);
    assert.equal(blockedRes.ok, false);
    assert.ok(blockedRes.reason?.includes("Yêu cầu Cấp 24"));
    const tradableHighLvDrop = createItemInstance("wpn_prism_halberd", 1, 0);
    tradableHighLvDrop.requiredLevel = 15;
    reqInv.bag.push(tradableHighLvDrop);
    assert.equal(
      reqInv.equipFromBag(tradableHighLvDrop.uid, "prism_knight", 5).ok,
      false,
      "Lv.5 cannot equip Lv.15 dungeon drop"
    );
    assert.equal(
      isItemTradable(tradableHighLvDrop).tradable,
      true,
      "High-level dungeon gear remains freely tradable at low level"
    );
    assert.equal(reqInv.depositToStash(t5Inst.uid).ok, true, "Low-level player can store Lv.24 weapon in stash");
    assert.equal(reqInv.withdrawFromStash(t5Inst.uid).ok, true);
    assert.equal(reqInv.equipFromBag(t5Inst.uid, "prism_knight", 24).ok, true, "Lv.24 can equip cleanly");

    const availAbilities = getAvailableAbilityIds(
      "prism_knight",
      ITEMS.exp_wpn_solaris_lance,
      reqInv.bag,
      ["wpn_starter"]
    );
    assert.ok(availAbilities.includes("ws_prism_judgment") && availAbilities.includes("ws_shield_bash"));
    assert.equal(reqInv.setEquippedAbilityId("ws_shield_bash", "prism_knight").ok, true);

    const dungeonInstanceDrop = createItemInstance("wpn_meadow_edge", 1, 0);
    dungeonInstanceDrop.requiredLevel = 15;
    const savedV3 = sanitizeSaveData({
      version: 2,
      mapId: "town",
      classId: "prism_knight",
      equippedAbilityId: "ws_shield_bash",
      friendIds: ["friend_a", "friend_b"],
      player: { x: 100, y: 100, hp: 100, level: 24, xp: 0, xpNext: 100, gold: 50, overdrive: 0 },
      equipment: {},
      bag: [dungeonInstanceDrop],
      unlockedWaypoints: ["wp_town"],
      openedChests: [],
      quests: { active: [], completed: [], progress: {} },
      stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0 },
    });
    assert.equal(savedV3?.equippedAbilityId, "ws_shield_bash", "Save V3 persists equippedAbilityId");
    assert.deepEqual(savedV3?.friendIds, ["friend_a", "friend_b"], "Save V3 persists friendIds");
    assert.equal(savedV3?.bag[0]?.requiredLevel, 15, "Save V3 preserves ItemInstance.requiredLevel");

    // 46d. Combat full-power 1.0x Dungeon Carry vs open-world overLevelGap nerf
    assert.equal(computeDungeonCarryDamageMultiplier(28, 2, true), 1.0, "Carry helper guarantees 1.0x in dungeon");
    const carryH = makeTestHarness("prism_knight");
    carryH.player.level = 28;
    carryH.spawner.enemies.length = 0;
    const owMob = spawnDummyEnemy(carryH.spawner, carryH.player.x + 24, carryH.player.y, "null_slime");
    owMob.hp = owMob.maxHp = 10000;
    owMob.level = 2;
    carryH.ctx.inDungeonRoom = false;
    carryH.combat.damageEnemy(carryH.ctx, owMob, 200, false);
    const openWorldCarryDmg = 10000 - owMob.hp;

    const dngMob = spawnDummyEnemy(carryH.spawner, carryH.player.x + 24, carryH.player.y, "null_slime");
    dngMob.hp = dngMob.maxHp = 10000;
    dngMob.level = 2;
    carryH.ctx.inDungeonRoom = true;
    carryH.combat.damageEnemy(carryH.ctx, dngMob, 200, false);
    const dungeonCarryDmg = 10000 - dngMob.hp;
    assert.ok(
      dungeonCarryDmg >= openWorldCarryDmg * 3,
      `Dungeon Carry keeps 100% power (${dungeonCarryDmg}) vs nerfed open world (${openWorldCarryDmg})`
    );

    // 46e. Chroma Ranger class switching & EXPANSION_WEAPONS skill execution
    assert.equal(Object.keys(EXPANSION_WEAPONS).length, 16, "EXPANSION_WEAPONS contains all 16 weapons across 4 classes");
    const switchGame = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
      onHudUpdate: () => {},
      onModalChange: () => {},
      onToast: () => {},
      onBossVictory: () => {},
    });
    switchGame.startNewGame("prism_knight", false, "RangerSwitchTester", false);
    switchGame.player.level = 24;
    switchGame.recalcPlayerStats(false);
    switchGame.inv.addItem("wpn_starter", 1, 0);
    switchGame.inv.addItem("wpn_oak_shortbow", 1, 0);
    switchGame.inv.addItem("exp_wpn_solaris_lance", 1, 0);
    const starterKnightUid = switchGame.inv.bag.find((b) => b.defId === "wpn_starter")!.uid;
    assert.equal(switchGame.inv.equipFromBag(starterKnightUid, "prism_knight", 24).ok, true);
    switchGame.player.skillCd = 4.5;
    switchGame.switchClassInTown("chroma_ranger");
    assert.equal(switchGame.player.classId, "chroma_ranger");
    assert.equal(switchGame.player.skillCd, 0, "Class switch resets skill cooldown cleanly");
    assert.equal(
      switchGame.inv.getValidEquippedWeapon("chroma_ranger")?.defId,
      "wpn_oak_shortbow",
      "Switching to chroma_ranger equips compatible bow from bag automatically"
    );
    switchGame.switchClassInTown("prism_knight");
    assert.equal(switchGame.player.classId, "prism_knight");
    assert.equal(
      switchGame.inv.getValidEquippedWeapon("prism_knight")?.defId,
      "exp_wpn_solaris_lance",
      "Switching back to prism_knight auto-equips best compatible Lv.24 expansion weapon from bag"
    );
    assert.equal(switchGame.setEquippedAbilityId("ws_shield_bash").ok, true);
    assert.equal(switchGame.inv.getActiveWeaponSkillDef("prism_knight")?.id, "ws_shield_bash");

    // 46f. Server-side WS Dungeon minLevel & Trading Lobby gating + 16-char nameplate policy
    assert.equal(canEnterTradingLobby(1, "trade_lobby_high").allowed, false);
    assert.equal(TRADING_LOBBY_TIERS.trade_lobby_high.minLevel, 22);
    assert.throws(
      () =>
        createDungeonPartyLobby({
          hostId: "host_25",
          hostLevel: 25,
          dungeonId: "desert_temple_legacy",
          difficulty: "nightmare",
          hardcore: true,
          members: [
            { id: "host_25", name: "CarryLeader", level: 25, ready: true, isHost: true },
            { id: "guest_1", name: "Lowbie", level: 1, ready: true, isHost: false },
          ],
        }),
      /Cấm nhảy cóc/,
      "Party lobby enforces minLevel across all party members"
    );
    const srv = await startCoopServer(0, "127.0.0.1");
    try {
      const wsUrl = `ws://127.0.0.1:${srv.port}`;
      const hostMsgs: WsServerToClientMsg[] = [];
      const guestMsgs: WsServerToClientMsg[] = [];
      const hostWs = new WebSocket(wsUrl);
      const guestWs = new WebSocket(wsUrl);
      await Promise.all([
        new Promise<void>((res) => hostWs.once("open", () => res())),
        new Promise<void>((res) => guestWs.once("open", () => res())),
      ]);
      hostWs.on("message", (d) => hostMsgs.push(JSON.parse(String(d)) as WsServerToClientMsg));
      guestWs.on("message", (d) => guestMsgs.push(JSON.parse(String(d)) as WsServerToClientMsg));

      hostWs.send(JSON.stringify({ op: "create_room", name: "CarryLeader_Max16" }));
      await waitUntil(() => hostMsgs.some((m) => m.op === "room_ready"));
      const roomCode = (hostMsgs.find((m) => m.op === "room_ready") as Extract<WsServerToClientMsg, { op: "room_ready" }>).roomCode;
      guestWs.send(JSON.stringify({ op: "join_room", roomCode, name: "LowbieLv1" }));
      await waitUntil(() => guestMsgs.some((m) => m.op === "room_ready"));

      // Lv.1 Guest blocked from trade_lobby_high
      guestWs.send(JSON.stringify({ op: "trading_lobby_enter", tierId: "trade_lobby_high", playerLevel: 1 }));
      await waitUntil(() => guestMsgs.some((m) => m.op === "trading_lobby_ack"));
      const tAck = guestMsgs.find((m) => m.op === "trading_lobby_ack") as Extract<
        WsServerToClientMsg,
        { op: "trading_lobby_ack" }
      >;
      assert.equal(tAck.ok, false, "Server blocks Lv.1 from entering High-Tier Trading Lobby");

      // Host Lv.25 cannot pull Lv.1 Guest into Nightmare (minLevel 8)
      hostWs.send(
        JSON.stringify({
          op: "dungeon_start",
          dungeonId: "desert_temple_legacy",
          difficulty: "nightmare",
          hardcore: true,
          playerLevel: 25,
        })
      );
      await waitUntil(() => hostMsgs.some((m) => m.op === "dungeon_start_ack" && !m.ok));
      assert.ok(
        hostMsgs.some((m) => m.op === "dungeon_error" && m.code === "LEVEL_TOO_LOW"),
        "Server rejects skipping dungeon tiers when any party member is under-leveled"
      );

      // LV.1 dungeon (pixel_outskirts_crypt easy, minLevel 1) succeeds and reserves private instance ID!
      hostWs.send(
        JSON.stringify({
          op: "dungeon_start",
          dungeonId: "pixel_outskirts_crypt",
          difficulty: "easy",
          hardcore: true,
          playerLevel: 25,
        })
      );
      await waitUntil(() => hostMsgs.some((m) => m.op === "dungeon_start_ack" && m.ok));
      const okAck = hostMsgs.find((m) => m.op === "dungeon_start_ack" && m.ok) as Extract<
        WsServerToClientMsg,
        { op: "dungeon_start_ack" }
      >;
      assert.ok(okAck.instanceId && okAck.instanceId.length > 4, "Server assigns unique private instance ID");

      hostWs.close();
      guestWs.close();
    } finally {
      await srv.close();
    }

    results.push(
      "PASS · Suite 46: VoiceChat Symmetry (BUG-V41-02), Co-op Walkable/Scaled/XP (BUG-V41-01/04), Level Gate, 1.0x Carry, Chroma Ranger & Server Dungeon Enforcement"
    );
  }

  // ========================================================================
  // SUITE 47: v4.3.5 Mobile HUD De-Clutter, Cooldown-Only Dash (No Stamina Wheel),
  // 4-Slot Streamlined Gear + Potions, 5-Class Rebalance & LoL-Style [E] Skills
  // ========================================================================
  {
    // 1. Strictly 4 Equipment Slots (weapon, helmet, armor, accessory) & zero boots items
    assert.deepEqual([...EQUIP_SLOTS], ["weapon", "helmet", "armor", "accessory"], "Equipment reduced strictly to 4 slots");
    const leftoverBoots = Object.values(ITEMS).filter((it) => (it.slot as string | undefined) === "boots" || it.id.startsWith("bts_"));
    assert.equal(leftoverBoots.length, 0, "Zero boots items remain in ITEMS catalog");
    assert.equal(ITEMS.exo_boots_blink_treads.slot, "accessory", "Exotic Blink Ring moved cleanly to accessory slot");
    assert.equal(ITEMS.exo_boots_quake_stompers.slot, "accessory", "Exotic Quake Ring moved cleanly to accessory slot");
    assert.equal(ITEMS.hid_boss_null_treads.slot, "accessory", "Hidden Null Ring moved cleanly to accessory slot");
    assert.equal(
      MERCHANT_STOCK.some((id) => !ITEMS[id] || id.startsWith("bts_")),
      false,
      "MERCHANT_STOCK contains only valid non-boots items"
    );

    const makeV435Game = (cid: ClassId): PixTelOpenWorldGame => {
      const g = new PixTelOpenWorldGame(makeMockCanvas() as unknown as HTMLCanvasElement, {
        onHudUpdate: () => {},
        onModalChange: () => {},
        onToast: () => {},
        onBossVictory: () => {},
      });
      g.startNewGame(cid, false, `V435_${cid}`, false);
      return g;
    };
    const makeCtx = (g: PixTelOpenWorldGame, skillTarget?: { x: number; y: number }): CombatContext =>
      (g as unknown as { _makeCombatContext: (t?: { x: number; y: number }) => CombatContext })._makeCombatContext(skillTarget);

    // 2. All 5 classes start with signature starter weapon equipped + starter potions
    for (const cls of CLASSES) {
      const h = makeV435Game(cls.id);
      assert.equal(
        h.inv.equipment.weapon?.defId,
        STARTER_WEAPON_BY_CLASS[cls.id],
        `${cls.id} auto-equips signature starter weapon ${STARTER_WEAPON_BY_CLASS[cls.id]}`
      );
      assert.equal(h.inv.countItem("pot_hp_small"), 3, `${cls.id} starts with 3x HP potion`);
      assert.equal(h.inv.countItem("pot_stamina_minor"), 2, `${cls.id} starts with 2x Haste/Dash potion`);
      assert.equal(h.inv.countItem("pot_might_brew"), 1, `${cls.id} starts with 1x Might Brew`);
    }

    // 3. Zero green stamina wheel, class-resource gated Dash (zero exhaustion), Haste potion refills resource & resets dashCd
    assert.equal(
      "_drawStaminaWheel" in PixTelOpenWorldGame.prototype,
      false,
      "Green stamina wheel renderer permanently removed from PixTelOpenWorldGame"
    );
    const dashGame = makeV435Game("bit_rogue");
    dashGame.player.stamina = 0;
    dashGame.player.dashCd = 0;
    dashGame.player.exhausted = false;
    dashGame.player.dashing = 0;
    dashGame.combat.performDash(makeCtx(dashGame), 1, 0);
    assert.equal(dashGame.player.dashing, 0, "Bit Rogue Dash requires 10 Nội Năng (blocked cleanly at 0)");
    assert.equal(dashGame.player.exhausted, false, "Low resource never triggers exhausted turtle-walk");
    dashGame.player.stamina = 30;
    dashGame.combat.performDash(makeCtx(dashGame), 1, 0);
    assert.ok(dashGame.player.dashing > 0, "Bit Rogue Dash activates cleanly with >= 10 Nội Năng");
    assert.equal(dashGame.player.stamina, 20, "Bit Rogue Dash spends 10 Nội Năng");
    assert.ok(dashGame.player.dashCd > 0.5, "Dash sets positive cooldown delay");
    assert.equal(dashGame.player.exhausted, false, "Dash never triggers exhausted turtle-walk");
    dashGame.player.skillCd = 3.0;
    assert.equal(dashGame.useConsumableById("pot_stamina_minor"), true, "Tốc Hành potion consumes cleanly");
    assert.equal(dashGame.player.stamina, dashGame.player.maxStamina, "Tốc Hành potion refills Class Resource to 100%");
    assert.equal(dashGame.player.dashCd, 0, "Tốc Hành potion immediately resets Dash cooldown");
    assert.ok(dashGame.player.skillCd <= 2.01, "Tốc Hành potion also trims [E] skill cooldown");

    // 4. LoL-style [E] skills: targeting specs, cursor ground-zone, satchel hop, Hit & Run, Mobile drag-aim
    for (const wsId of Object.keys(WEAPON_SKILLS)) {
      const spec = getWeaponSkillTargeting(wsId);
      assert.ok(spec.range > 0, `Skill ${wsId} has valid targeting range`);
      assert.ok(
        ["line", "zone", "dash_strike", "cone", "self_dash"].includes(spec.kind),
        `Skill ${wsId} has valid kind (${spec.kind})`
      );
    }

    // Mage ground-targeted zone at exact cursor point
    const mageGame = makeV435Game("chroma_mage");
    mageGame.player.skillCd = 0;
    mageGame.player.speedBuffTime = 0;
    const mageLiveTargets: Array<{ modId: string; x: number; y: number }> = [];
    const origMageLive = mageGame.vfx.spawnLive.bind(mageGame.vfx);
    mageGame.vfx.spawnLive = ((modId: string, opts?: Record<string, unknown>) => {
      if (opts && typeof opts.x === "number" && typeof opts.y === "number") {
        mageLiveTargets.push({ modId, x: opts.x, y: opts.y });
      }
      return origMageLive(modId, opts as never);
    }) as typeof mageGame.vfx.spawnLive;
    const targetX = mageGame.player.x + 110;
    const targetY = mageGame.player.y - 30;
    mageGame.combat.performSkillE(makeCtx(mageGame, { x: targetX, y: targetY }));
    const novaFx = mageLiveTargets.find((c) => c.modId === "pixtel/arcane-burst");
    assert.ok(novaFx, "Chroma Mage starter [E] spawns ground-targeted Arcane Nova zone");
    assert.ok(Math.hypot(novaFx!.x - targetX, novaFx!.y - targetY) < 4, "Zone spawns accurately at targeted cursor coordinates");
    assert.ok(mageGame.player.speedBuffTime >= 1.0, "Chroma Mage [E] grants kiting MS burst");

    // Tinker close-cast EMP satchel hop (Ziggs-style escape!)
    const tinkerGame = makeV435Game("pixel_tinker");
    tinkerGame.player.skillCd = 0;
    tinkerGame.player.dashing = 0;
    tinkerGame.player.dashVx = 0;
    const tinkerEmpTargets: Array<{ key: string; x: number; y: number }> = [];
    const origTinkerPooled = tinkerGame.vfx.spawnPooled.bind(tinkerGame.vfx);
    tinkerGame.vfx.spawnPooled = ((key: string, opts?: Record<string, unknown>) => {
      if (opts && typeof opts.x === "number" && typeof opts.y === "number") {
        tinkerEmpTargets.push({ key, x: opts.x, y: opts.y });
      }
      return origTinkerPooled(key, opts as never);
    }) as typeof tinkerGame.vfx.spawnPooled;
    tinkerGame.combat.performSkillE(makeCtx(tinkerGame, { x: tinkerGame.player.x + 20, y: tinkerGame.player.y }));
    const empFx = tinkerEmpTargets.find((c) => c.key === "emp-blast");
    assert.ok(empFx, "Pixel Tinker [E] throws ground-targeted EMP blast");
    assert.ok(Math.abs(empFx!.x - (tinkerGame.player.x + 20)) < 4, "EMP blast lands at targeted coordinates");
    assert.ok(tinkerGame.player.dashing > 0 && tinkerGame.player.dashVx < -150, "Close-cast EMP bomb triggers satchel hop opposite the blast");

    // Rogue Hit & Run dash + delayed mark + MS burst
    const rogueGame = makeV435Game("bit_rogue");
    rogueGame.player.skillCd = 0;
    rogueGame.player.speedBuffTime = 0;
    rogueGame.hazards.length = 0;
    rogueGame.combat.performSkillE(makeCtx(rogueGame, { x: rogueGame.player.x + 100, y: rogueGame.player.y }));
    assert.ok(rogueGame.hazards.some((h) => h.kind === "afterimage"), "Bit Rogue [E] leaves delayed shadow mark");
    assert.ok(rogueGame.player.speedBuffTime >= 1.5, "Bit Rogue [E] grants Hit & Run MS burst");

    // Knight directional Shield Charge lunge + shield + prism beam
    const knightGame = makeV435Game("prism_knight");
    knightGame.player.skillCd = 0;
    knightGame.player.shieldTime = 0;
    knightGame.player.dashing = 0;
    knightGame.player.dashVx = 0;
    knightGame.combat.performSkillE(makeCtx(knightGame, { x: knightGame.player.x + 120, y: knightGame.player.y }));
    assert.ok(knightGame.player.shieldTime > 0 && knightGame.player.dashing > 0, "Prism Knight [E] lunges forward with prism shield active");
    assert.ok(knightGame.player.dashVx > 200 && knightGame.player.skillCd > 0, "Prism Knight [E] lunges along aim angle and fires prism beam");

    // Mobile Wild Rift drag-aim API
    mageGame.running = true;
    mageGame.activeModal = null;
    mageGame.player.skillCd = 0;
    mageGame.updateMobileSkillAim(0.8, 0, false);
    assert.equal(mageGame.skillAimPreview.active, true, "updateMobileSkillAim activates world-space aim reticle");
    mageGame.cancelMobileSkillAim();
    assert.equal(mageGame.skillAimPreview.active, false, "cancelMobileSkillAim clears reticle without casting");
    mageGame.updateMobileSkillAim(0, 0.7, false);
    mageGame.commitMobileSkillAim();
    assert.equal(mageGame.skillAimPreview.active, false, "commitMobileSkillAim clears preview after casting");
    assert.ok(mageGame.player.skillCd > 0, "commitMobileSkillAim executes [E] skill at aimed direction");

    // 5. Mobile HUD ergonomics CSS checks (explicit Sprint pill so normal joystick walk costs 0 energy)
    const cssText = fs.readFileSync(path.resolve("src/ui/hudPreGameRedesign.css"), "utf8");
    assert.ok(cssText.includes("#touch-btn-sprint {") && cssText.includes("display: inline-flex"), "Mobile sprint toggle pill visible & styled cleanly");
    assert.ok(cssText.includes("#hud-stat-pts-btn"), "Mobile stat-points banner styled/hidden cleanly");
    assert.ok(
      cssText.includes(".touch-arc-btn.skill-btn.aiming") && cssText.includes(".touch-arc-btn.skill-btn.cancel-aim"),
      "Mobile drag-aim skill glow & cancel states styled"
    );

    results.push(
      "PASS · Suite 47: v4.3.5 4-Slot Gear + Potions, 5-Class Rebalance & Starter Weapons, Cooldown-Only Dash (No Stamina Wheel), LoL-Style [E] Skills & Mobile HUD De-Clutter"
    );
  }
  {
    const { runProfileAchievementsCoopTests } = await import("./profileAchievementsCoopTests");
    results.push(runProfileAchievementsCoopTests());
  }
  {
    const { runElementalArsenalTests } = await import("./elementalArsenalTests");
    results.push(runElementalArsenalTests(makeMockCanvas));
  }
  {
    const { runLootEconomyTests } = await import("./lootEconomyTests");
    results.push(runLootEconomyTests());
  }
  {
    const { runForgeLayoutTests } = await import("./forgeLayoutTests");
    results.push(runForgeLayoutTests());
  }
  {
    const { runTutorialDojoAndPerfTests } = await import("./tutorialDojoAndPerfTests");
    results.push(runTutorialDojoAndPerfTests(makeMockCanvas));
  }
  {
    const { runEpicBgmTests } = await import("./epicBgmTests");
    results.push(runEpicBgmTests());
  }
  {
    const { runHeroModelPerfAndSilhouetteTests } = await import("./heroModelPerfAndSilhouetteTests");
    results.push(runHeroModelPerfAndSilhouetteTests(makeMockCanvas));
  }
  {
    const { runClassReworkTests } = await import("./classReworkTests");
    results.push(runClassReworkTests(makeMockCanvas));
  }
  {
    const { runMobRolesAndRaidBossTests } = await import("./mobRolesAndRaidBossTests");
    results.push(runMobRolesAndRaidBossTests(makeTestPlayer));
  }
  {
    const { runHeroAnimationSystemTests } = await import("./heroAnimationSystemTests");
    results.push(runHeroAnimationSystemTests(makeMockCanvas));
  }
  {
    const { runClassResourceOverdriveTests } = await import("./classResourceOverdriveTests");
    results.push(runClassResourceOverdriveTests(makeMockCanvas));
  }
  {
    const { runPerfWave2Tests } = await import("./perfWave2Tests");
    results.push(await runPerfWave2Tests(makeMockCanvas));
  }
  {
    const { runGrandArmoryTests } = await import("./grandArmoryTests");
    results.push(runGrandArmoryTests(makeTestPlayer));
  }
  {
    const { runNonCircularVfxTests } = await import("./nonCircularVfxTests");
    results.push(runNonCircularVfxTests());
  }
  {
    const { runPlayerFeedbackWaveTests } = await import("./playerFeedbackWaveTests");
    results.push(await runPlayerFeedbackWaveTests(makeMockCanvas));
  }
  {
    const { runMultiDeviceAuditFixesTests } = await import("./multiDeviceAuditFixesTests");
    results.push(await runMultiDeviceAuditFixesTests(makeMockCanvas));
  }
  {
    const { runUltraHdGraphicsAndStabilityTests } = await import("./ultraHdGraphicsAndStabilityTests");
    results.push(await runUltraHdGraphicsAndStabilityTests(makeMockCanvas));
  }
  console.log("\n========================================================");
  console.log("  PIXTEL AUTOMATED TEST SUITE (MOBILE + CO-OP + 9 ELEM)");
  console.log("========================================================");
  for (const line of results) {
    console.log("  ✓", line);
  }
  console.log(`========================================================`);
  console.log(`  ALL ${results.length}/${results.length} FEATURE SUITES PASSED CLEANLY!\n`);
}

runAsyncSuitesAndPrint().catch((err) => {
  console.error("ASYNC TEST FAILURE:", err);
  process.exit(1);
});
