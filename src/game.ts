import { getClassDef } from "./data/classes";
import { getBossCutsceneId, type StoryCutsceneId } from "./data/cutscenes";
import { ELEMENT_META, normalizeElement } from "./data/elements";
import { ENEMIES } from "./data/enemies";
import { STARTER_WEAPON_BY_CLASS } from "./data/equipments";
import { getWeaponSkillForItem, getWeaponSkillTargeting } from "./data/weaponSkills";
import { CONSUMABLE_GROUP_LABELS, ITEMS, RARITY_INFO, createItemInstance, getItemTier } from "./data/items";
import {
  curateMonsterKillDrops,
  derivePlayerLuckRating,
  getMapSourceLootTable,
  rollEnemyDropTable,
  rollMapSourceLoot,
} from "./data/lootTables";
import {
  canEnterMap,
  EXPANSION_MAPS,
  getBossArenaForMap,
  getMapEntryWarning,
  MAP_CATALOG,
  MAP_REGISTRY,
  type MapPortalDefinition,
} from "./data/maps";
import {
  evaluatePortalAccess,
  getPortalUnlockRule,
  inferUnlockedPortalsFromDiscoveredMaps,
  PORTAL_UNLOCK_RULES,
} from "./data/portalRules";
import { findNpcById, getNpcsForMap, type RegionalNpcDef } from "./data/regionalNpcs";
import { getNpcSpriteKey } from "./graphics/heroSprites";
import type { RegionalBuffPayload } from "./ui/DialogueModal";
import { LORE_TABLETS } from "./data/lore";
import {
  CHRONICLE_ENTRIES,
  COSMETIC_AURAS,
  COSMETIC_TITLES,
  TRIAL_SHRINES,
  getMicroGoal,
} from "./data/progression";
import {
  BIOME_CONFIGS,
  CHROMA_RAINBOW,
  CLASS_ALTAR_POS,
  GACHA_ALTAR_POS,
  STORAGE_CHEST_POS,
  TILE_SIZE,
  TOWN_NOTICE_BOARD_POS,
  TOWN_NPCS,
  WAYPOINTS,
  WORLD_H,
  WORLD_CAMPS,
  WORLD_RESOURCES,
  WORLD_W,
} from "./data/worldConfig";
import {
  EQUIP_SLOTS,
  type ActiveBossLock,
  type BiomeId,
  type ClassId,
  type DungeonQuestCategory,
  type EquipSlot,
  type ExpansionMapId,
  type HeroGender,
  type ItemInstance,
  type LootSourceKind,
  type LoreTabletDef,
  type MapId,
  type RecipeDef,
  type RolledDrop,
  type SaveDataV2,
  type SavedCharacterMeta,
  type StatAllocKey,
  type WaypointDef,
  type WeaponSkillId,
} from "./data/types";
import { ColorRestorationSystem } from "./graphics/colorRestoration";
import { drawCodixelEnemy, getCodixelEnemySize } from "./graphics/enemyAtlas";
import {
  drawPaperDollHero,
  getWeaponAnchorOffset,
  type HeroAnimState,
  type HeroAttackKind,
} from "./graphics/paperDoll";

export type EquipmentMap = Partial<Record<EquipSlot, ItemInstance>>;
import { sprites } from "./graphics/pixelSprites";
import { drawPa1Drone, drawPa1Npc, drawPa1Turret, npcIdToPa1Kind, type NpcKind } from "./graphics/npcModels";
import { drawPa1CampChest, drawPa1GachaAltar, drawPa1StashChest } from "./graphics/chestModels";
import { drawPa1ArenaTotem, drawPa1Waypoint } from "./graphics/pillarModels";
import {
  drawPa1Portal,
  drawPa1PortalPlaque,
} from "./graphics/portalModels";
import {
  drawPa1ClassAltar,
  drawPa1LoreTablet,
  drawPa1MineNode,
  drawPa1NoticeBoard,
  drawPa1Plaque,
  drawPa1TrialShrine,
} from "./graphics/envInteractableModels";
import { drawGroundedShadow, type InteractFocusMode } from "./graphics/interactHighlight";
import { drawItemIcon } from "./graphics/itemIcons";
import { TileRenderer } from "./graphics/tileRenderer";
import { WorldAtmosphereSystem } from "./graphics/worldAtmosphere";
import { releaseLoginSceneOffscreenCaches } from "./graphics/loginScene";
import { releaseCreateSceneOffscreenCaches } from "./graphics/createScene";
import { VfxManager } from "./vfx/vfxManager";
import {
  createQualityGovernor,
  releaseCanvas,
  type GraphicsQualityTier,
  type QualityGovernor,
} from "./vfx/graphicsSafety";
import { rasterText, textWidth } from "./vfx/pixelfx/core/font.js";
import { drawOutlinedCanvasText, FONT_STACK_PIXEL, FONT_STACK_SANS } from "./utils/typography";
import { TileKind, WorldMap } from "./world/worldMap";
import { WorldSpawner } from "./world/spawner";
import { findNearestInteractable, type InteractableTarget } from "./world/interactables";
import type {
  ArenaTotemEntity,
  ChestEntity,
  EnemyEntity,
  HazardEntity,
  PlayerEntity,
  ProjectileEntity,
  ResourceEntity,
  TurretEntity,
} from "./world/entities";
import { InventorySystem, MAX_STASH_SLOTS, canEquipItem, recalculatePlayerStats } from "./systems/inventorySystem";
import { ItemEffectSystem } from "./systems/ItemEffectSystem";
import { QuestSystem } from "./systems/questSystem";
import { ForgeSystem } from "./systems/forgeSystem";
import { GachaSystem } from "./systems/gachaSystem";
import { SaveSystem } from "./systems/saveSystem";
import { CombatSystem, computeCoopXpMultiplier, type CombatContext } from "./systems/combat";
import {
  ELITE_AFFIX_META,
  MOB_LIGHT_LOD_THRESHOLD,
  TELEGRAPH_COLORS,
  shouldSkipMobLightPass,
} from "./systems/mobTactics";
import { getRangerWeaponSpec, getServerMinAttackIntervalMs } from "./systems/attackSpeed";
import { CoopClient, type WebSocketFactory } from "./net/coopClient";
import type { AccessTokenProvider } from "./net/cloudSaveClient";
import { LootClient } from "./net/lootClient";
import { TradeClient } from "./net/tradeClient";
import { GuildClient } from "./net/guildClient";
import { MailboxClient } from "./net/mailboxClient";
import { AttendanceClient } from "./net/attendanceClient";
import { EventClient } from "./net/eventClient";
import { GiftCodeClient } from "./net/giftCodeClient";
import { MIN_TRADE_LEVEL, TRADE_MAX_DISTANCE_PX } from "./systems/tradeRules";
import {
  GameGatewayClient,
  type GatewayConnectionStatus,
} from "./net/gameGatewayClient";
import { VoiceChatManager } from "./net/voiceChatManager";
import {
  COOP_EMOTES,
  findSafeCoopActivityOrigin,
  getCoopEmoteDef,
  getCoopPingDef,
  getCoopWaveSpawnConfig,
  isShareableCoopItem,
  CoopActivitySystem,
  CoopSharedLootSystem,
  type CoopHeroActor,
} from "./systems/coopActivities";
import {
  DIFFICULTY_DEFS,
  DUNGEON_DEFS,
  DungeonRunController,
  TRADING_LOBBY_TIERS,
  canEnterTradingLobby,
  canPartyEnterDungeon,
  computeDungeonClearRewards,
  createDungeonPartyLobby,
  getDungeonMinLevel,
  getHighestUnlockedRunForLevel,
  getUnlockedTradingLobbies,
  reservePrivateDungeonInstance,
  rollDungeonLootDrop,
  type DifficultyId,
  type DungeonId,
  type PartyMemberLevelInfo,
  type ShisaSpawnRecord,
  type TradingLobbyTierId,
} from "./systems/dungeonRooms";
import type {
  CompactEquipSlot,
  CoopActivityKind,
  CoopActivityStateSnapshot,
  CoopEmoteId,
  CoopPingKind,
  DungeonNetRunState,
  EnemyNetSnapshot,
  EnemyProjectileNetSnapshot,
  GatewayChatMessage,
  GameServerSummary,
  HazardNetSnapshot,
  NetGamePacket,
  PlayerNetSnapshot,
  SharedCoopParcelSnapshot,
  TurretNetSnapshot,
  WsServerToClientMsg,
} from "./net/protocol";
import { BEGINNER_PRACTICE_STEPS } from "./data/tutorialSteps";
import {
  TUTORIAL_DOJO_BOUNDS,
  TUTORIAL_DOJO_SPOTS,
  getTutorialFocusTarget,
  getTutorialGateHint,
  isTutorialActionUnlocked,
  type TutorialDojoAction,
  type TutorialDojoSubPhase,
  type TutorialFocusTarget,
} from "./world/tutorialDojoMap";
import { sfx, type FootstepSurfaceId } from "./audio/chiptuneSynth";
import { BGM_TRACKS, bgm, isPreGameBgmTrack, type BgmTrackId } from "./audio/bgmSequencer";
import { PerfMonitor } from "./systems/perfMonitor";
import type { StaffRole } from "./net/mailboxTypes";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "./utils/playerName";
import {
  BASE_VIEW_H,
  BASE_VIEW_W,
  CAMERA_PRESET_ZOOMS,
  MAX_CAMERA_ZOOM,
  MIN_CAMERA_ZOOM,
  clampCameraZoom,
  computeViewportMetrics,
  detectDisplayProfile,
  loadCameraSettings,
  saveCameraSettings,
  type CameraInfoSnapshot,
  type CameraZoomMode,
  type DisplayProfile,
} from "./systems/cameraSettings";

import {
  ACHIEVEMENTS,
  DEFAULT_PLAYER_PROFILE,
  MAX_PINNED_ACHIEVEMENTS,
  computeTotalHonorPoints,
  getAchievementById,
  isDefaultPlayerProfile,
  sanitizeAchievementCounters,
  sanitizePlayerProfile,
  sanitizeUnlockedAchievements,
  type AchievementEvalContext,
  type FinisherFxId,
  type PlayerProfileCustomization,
} from "./data/achievements";
import {
  HeroTrailSystem,
  drawHeroOverheadNameplate,
} from "./graphics/profileCosmeticsRenderer";

export type ModalId =
  | null
  | "home"
  | "class_select"
  | "cutscene"
  | "dialogue"
  | "inventory"
  | "stash"
  | "forge"
  | "gacha"
  | "trade"
  | "guild"
  | "mailbox"
  | "attendance"
  | "events"
  | "world_map"
  | "journal"
  | "tutorial"
  | "coop"
  | "pause"
  | "hero_profile";

export interface RemotePlayerRuntime {
  snap: PlayerNetSnapshot;
  renderX: number;
  renderY: number;
  cachedEquip: EquipmentMap;
  equipSig: string;
  lastSeen: number;
}

interface ActiveTrialRun {
  id: string;
  elapsed: number;
  startKills: number;
  startReactions: number;
  startBosses: number;
  startHp: number;
  x: number;
  y: number;
}

export interface GameUiCallbacks {
  onHudUpdate: () => void;
  onModalChange: (modal: ModalId, payload?: unknown) => void;
  onToast: (msg: string, tone: "info" | "good" | "warn" | "epic") => void;
  onBossVictory: (worldBoss: boolean, bossName: string) => void;
  onGatewayStatus?: (status: GatewayConnectionStatus, detail: string) => void;
  onGatewayReady?: (server: GameServerSummary, mapId: string, messages: GatewayChatMessage[]) => void;
  onGatewayChat?: (message: GatewayChatMessage) => void;
  onPartyChat?: (message: Extract<NetGamePacket, { type: "chat_message" }>) => void;
  onGatewayError?: (message: string) => void;
  onTradeInvite?: () => void;
  onTradeGuildStateChange?: () => void;
  onLiveOpsStateChange?: () => void;
  onGuildEvent?: (event: Extract<WsServerToClientMsg, { op: "guild_event" }>["event"]) => void;
  onRequestRename?: () => void;
}

// Dynamic world viewport dimensions are managed per-instance via cameraZoom (base 480x270)

// 12 crisp pixel positions around a 13x13 pixel stamina ring (no anti-aliased arcs!)
const STAMINA_RING_PTS: readonly [number, number][] = [
  [0, -6], [3, -5], [5, -3], [6, 0],
  [5, 3], [3, 5], [0, 6], [-3, 5],
  [-5, 3], [-6, 0], [-5, -3], [-3, -5],
];

function isExpansionMapId(mapId: MapId): mapId is ExpansionMapId {
  return Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, mapId);
}

const MAGE_CYCLE = ["fire", "ice", "volt"] as const;

const FLOATER_ENEMY_IDS = new Set<string>([
  "cinder_imp",
  "void_wraith",
  "boss_the_eraser",
  "zephyr_moth",
  "prism_wisp",
  "sand_wisp",
  "frost_wisp",
]);

const BIOME_FOOTSTEP_DUST_COLORS: Record<MapId | "water", string> = {
  town: "#d8ccb8",
  meadow: "#8cd47e",
  quartz: "#a6ecff",
  amber: "#e89c52",
  ruins: "#b696e8",
  marsh: "#7ec97a",
  beach: "#f5e0a3",
  ice_cave: "#d4f7ff",
  volcano: "#ff8a4c",
  dungeon_sanctum: "#c87cff",
  water: "#a8f4ff",
};

const COSMETIC_TITLE_BY_ID = new Map(COSMETIC_TITLES.map((entry) => [entry.id, entry]));
const COSMETIC_AURA_BY_ID = new Map(COSMETIC_AURAS.map((entry) => [entry.id, entry]));
const TRIAL_SHRINE_BY_ID = new Map(TRIAL_SHRINES.map((entry) => [entry.id, entry]));
const WAYPOINT_BY_ID = new Map(WAYPOINTS.map((wp) => [wp.id, wp]));
const CHRONICLE_ID_SET = new Set<string>(CHRONICLE_ENTRIES.map((entry) => entry.id));
const NPCS_BY_MAP_CACHE = new Map<MapId, RegionalNpcDef[]>();

function getCachedNpcsForMap(mapId: MapId): RegionalNpcDef[] {
  let list = NPCS_BY_MAP_CACHE.get(mapId);
  if (!list) {
    list = getNpcsForMap(mapId);
    NPCS_BY_MAP_CACHE.set(mapId, list);
  }
  return list;
}

const ENEMY_LV_TAG_CACHE = new Map<string, { canvas: HTMLCanvasElement; w: number; h: number }>();
const MAX_LV_TAG_CACHE = 256;

function getEnemyLvTagStamp(tag: string, color: string): { canvas: HTMLCanvasElement; w: number; h: number } {
  const key = `${tag}|${color}`;
  let entry = ENEMY_LV_TAG_CACHE.get(key);
  if (entry) return entry;
  if (ENEMY_LV_TAG_CACHE.size >= MAX_LV_TAG_CACHE) {
    const oldest = ENEMY_LV_TAG_CACHE.keys().next().value;
    if (oldest !== undefined) {
      const evicted = ENEMY_LV_TAG_CACHE.get(oldest);
      ENEMY_LV_TAG_CACHE.delete(oldest);
      if (evicted) releaseCanvas(evicted.canvas);
    }
  }
  const lw = textWidth(tag, "mini");
  const w = lw + 2;
  const h = 9;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (g) {
    g.imageSmoothingEnabled = false;
    g.fillStyle = "rgba(10, 8, 18, 0.78)";
    g.fillRect(0, 0, w, h);
    g.fillStyle = color;
    rasterText(tag, "mini", (gx: number, gy: number) => g.fillRect(1 + gx, 3 + gy, 1, 1));
  }
  entry = { canvas, w, h };
  ENEMY_LV_TAG_CACHE.set(key, entry);
  return entry;
}

function setLineDashSafe(ctx: CanvasRenderingContext2D, segments: number[]): void {
  if (typeof ctx.setLineDash === "function") {
    ctx.setLineDash(segments);
  }
}

function buildCompactEquipSig(equip: Record<EquipSlot, CompactEquipSlot | null>): string {
  const w = equip.weapon;
  const h = equip.helmet;
  const a = equip.armor;
  const x = equip.accessory;
  return `${w ? `${w.defId}:${w.enh}:${w.inf ?? ""}` : "-"}|${h ? `${h.defId}:${h.enh}:${h.inf ?? ""}` : "-"}|${a ? `${a.defId}:${a.enh}:${a.inf ?? ""}` : "-"}|${x ? `${x.defId}:${x.enh}:${x.inf ?? ""}` : "-"}`;
}

type PortalDef = (typeof MAP_CATALOG)[MapId]["portals"][number];

type DrawQueueKind =
  | "prop"
  | "building"
  | "class_altar"
  | "stash_chest"
  | "gacha_altar"
  | "notice_board"
  | "portal"
  | "portal_plaque"
  | "waypoint"
  | "lore"
  | "trial"
  | "totem"
  | "chest"
  | "mine"
  | "npc"
  | "turret"
  | "remote_turret"
  | "enemy"
  | "player"
  | "remote_player";

interface DrawQueueSlot {
  y: number;
  kind: DrawQueueKind;
  sx: number;
  sy: number;
  shW: number;
  img?: HTMLCanvasElement;
  focusMode: InteractFocusMode;
  portal?: PortalDef;
  locked: boolean;
  isSealed: boolean;
  minLevel: number;
  tierColor: string;
  theme?: Parameters<typeof drawPa1Waypoint>[1]["theme"];
  unlocked: boolean;
  isRespawnPoint: boolean;
  isRead: boolean;
  complete: boolean;
  active: boolean;
  isEcho: boolean;
  color: string;
  showPlaque: boolean;
  totem?: ArenaTotemEntity;
  chest?: ChestEntity;
  res?: ResourceEntity;
  npc?: RegionalNpcDef;
  pa1NpcKind: NpcKind | null;
  facing: number;
  bleached: boolean;
  marker: string | null;
  turret?: TurretEntity;
  overclocked: boolean;
  isSuper: boolean;
  enemy?: EnemyEntity;
  visibleEnemyCount: number;
  moving: boolean;
  rp?: RemotePlayerRuntime;
}

function compareDrawSlotsY(a: DrawQueueSlot, b: DrawQueueSlot): number {
  return a.y - b.y;
}

export class PixTelOpenWorldGame {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  world = new WorldMap();
  readonly tileRenderer = new TileRenderer();
  readonly colorSys = new ColorRestorationSystem();
  readonly atmosphere = new WorldAtmosphereSystem();
  readonly vfx = new VfxManager(BASE_VIEW_W, BASE_VIEW_H);
  readonly spawner = new WorldSpawner();
  readonly inv = new InventorySystem();
  readonly quests = new QuestSystem();
  readonly forge = new ForgeSystem();
  readonly gacha = new GachaSystem();
  readonly saveSys = new SaveSystem();
  readonly combat = new CombatSystem();
  readonly itemEffects = new ItemEffectSystem();
  readonly coop: CoopClient;
  readonly gateway: GameGatewayClient;
  readonly lootClient = new LootClient();
  readonly tradeClient: TradeClient;
  readonly guildClient: GuildClient;
  mailboxClient: MailboxClient;
  readonly attendanceClient: AttendanceClient;
  readonly eventClient: EventClient;
  readonly giftCodeClient = new GiftCodeClient();
  readonly voiceChat: VoiceChatManager;
  readonly coopSharedLoot = new CoopSharedLootSystem();
  readonly coopActivities: CoopActivitySystem;
  readonly activePingBeacons: Array<{
    id: string;
    playerId: string;
    name: string;
    x: number;
    y: number;
    text: string;
    pingKind: CoopPingKind;
    color: string;
    ttl: number;
    maxTtl: number;
  }> = [];
  readonly activeEmoteBubbles: Array<{
    playerId: string;
    name: string;
    emoteId: CoopEmoteId;
    ttl: number;
    maxTtl: number;
  }> = [];
  private coopActivitySyncTimer = 0;
  private lastParcelClaimReqAt = 0;
  private quickEmoteCycleIdx = 0;
  readonly remotePlayers = new Map<string, RemotePlayerRuntime>();
  readonly publicPlayers = new Map<string, RemotePlayerRuntime>();
  private readonly remoteHitBuckets = new Map<string, { lastMs: number; tokens: number }>();

  player!: PlayerEntity;
  readonly projectiles: ProjectileEntity[] = [];
  readonly turrets: TurretEntity[] = [];
  readonly hazards: HazardEntity[] = [];
  private readonly dashEchoes: Array<{
    x: number;
    y: number;
    facing: number;
    facingDir: "down" | "up" | "left" | "right";
    walkFrame: number;
    life: number;
    maxLife: number;
  }> = [];
  private dashEchoSampleTimer = 0;
  skillAimPreview: { active: boolean; angle: number; targetX: number; targetY: number; canceled: boolean } = {
    active: false,
    angle: 0,
    targetX: 0,
    targetY: 0,
    canceled: false,
  };
  discoveredLore = new Set<string>();
  noticeBoardRead = false;
  unlockedHiddenItems = new Set<string>();
  unlockedHiddenRecipes = new Set<string>();
  defeatedBossIds = new Set<string>();
  seenCutscenes = new Set<string>(["scene_intro"]);
  completedTrials = new Set<string>();
  chronicleEntries = new Set<string>();
  selectedTitle = "wanderer";
  selectedAura = "none";
  profile: PlayerProfileCustomization = { ...DEFAULT_PLAYER_PROFILE, pinnedAchievements: [] };
  unlockedAchievements = new Set<string>();
  achievementCounters: Record<string, number> = {};
  inspectedPeerProfile: PlayerNetSnapshot | null = null;
  readonly trailSys = new HeroTrailSystem();
  private achievementCheckTimer = 0;
  private pendingReviveTargetId: string | null = null;
  activeTrial: ActiveTrialRun | null = null;
  pendingPlayerName = DEFAULT_HERO_NAME;
  pendingGender: HeroGender = "male";
  characterMeta: SavedCharacterMeta | null = null;
  activeAccountId: string | null = null;
  activeAccountLabel: string | null = null;
  compactHud = false;
  currentGuildId: string | null = null;
  currentGuildTag: string | null = null;
  currentAccountUserId: string | null = null;
  mailboxUnreadCount = 0;
  mailboxUnclaimedCount = 0;
  mailboxClaimableCount = 0;
  attendanceAvailableCount = 0;
  eventClaimableCount = 0;
  localLootPityCounters: Record<string, number> = {};
  accountRole: StaffRole = "player";
  readonly perfMonitor = new PerfMonitor(120);
  showPerfOverlay = false;

  camX = 0;
  camY = 0;
  viewW = BASE_VIEW_W;
  viewH = BASE_VIEW_H;
  cameraMode: CameraZoomMode = "auto";
  cameraZoom = 1.0;
  displayProfile: DisplayProfile = detectDisplayProfile(1280, 720, 1);
  private cameraListeners = new Set<(info: CameraInfoSnapshot) => void>();
  private cameraResizeTimer: number | null = null;
  time = 0;
  running = false;
  demoMode = false;
  activeModal: ModalId = "home";
  currentBiome: BiomeId = "town";
  currentMapId: MapId = "town";
  mapLoadingTimer = 0;
  mapLoadingName = "";
  private readonly openedChestsByMap = new Map<MapId, Set<string>>();
  private readonly unlockedMapWaypointsByMap = new Map<MapId, Set<string>>();
  readonly discoveredMapIds = new Set<MapId>(["town"]);
  readonly unlockedPortalIds = new Set<string>();
  dungeonChallengeTier = 1;
  friendIds = new Set<string>();
  activeDungeonRun: DungeonRunController | null = null;
  syncedDungeonState: DungeonNetRunState | null = null;
  dungeonConfig: {
    dungeonId: DungeonId;
    difficulty: DifficultyId;
    hardcore: boolean;
  } = {
    dungeonId: "desert_temple_legacy",
    difficulty: "easy",
    hardcore: false,
  };
  activeTradingLobbyTierId: TradingLobbyTierId | null = null;
  activeTradingLobbyInstanceId: string | null = null;
  activeShisaEntity: (ShisaSpawnRecord & { claimed: boolean }) | null = null;
  nearestInteractable: InteractableTarget | null = null;
  tutorialActive = false;
  tutorialStep = 0;
  tutorialComboHits = 0;
  tutorialCompleted = false;
  cinemaMode =
    typeof window !== "undefined" &&
    typeof window.location?.search === "string" &&
    ["1", "true"].includes((new URLSearchParams(window.location.search).get("cinema") ?? "").toLowerCase());
  private tutorialMoveDist = 0;
  private tutorialReturnModal: ModalId = null;
  inTutorialDojo = false;
  tutorialDojoSubPhase: TutorialDojoSubPhase = "potion";
  tutorialDashHazardTimer = 0;
  tutorialDashHazardPos = { x: 0, y: 0, active: false };
  private tutorialGateWarnCd = 0;
  coopReturnModal: ModalId = null;
  pendingForgeTab: "enhance" | "craft" | "random" | null = null;

  // Phase 1 Mobile Twin-Stick & Smart Auto-Aim state
  mobileMode = false;
  touchMoveX = 0;
  touchMoveY = 0;
  touchSprint = false;
  autoAimTargetUid: number | null = null;

  // Phase 2 Co-op sync timers
  private netPlayerTimer = 0;
  private netWorldTimer = 0;
  private netWorldSyncTick = 0;
  private lastCoopHostMapId: MapId | null = null;
  private lastCoopMapLockWarn = 0;
  private gatewayPresenceTimer = 0;
  private _coopMapTransitioning = false;
  private readonly reviveCooldowns = new Map<string, number>();
  downedTimer = 0;

  stats: {
    kills: number;
    mined: number;
    chestsOpened: number;
    bossesDefeated: number;
    reactionsTriggered?: number;
  } = { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0, reactionsTriggered: 0 };

  private keys = new Set<string>();
  private mouseScreenX = BASE_VIEW_W / 2;
  private mouseScreenY = BASE_VIEW_H / 2;
  private mouseDown = false;
  private shake = 0;
  private hitstop = 0;
  private autoSaveTimer = 0;
  private hudSyncTimer = 0;
  private weaponGlowTimer = 0;
  private weaponPixelfxTimer = 0;
  private sprintParticleTimer = 0;
  private lastBarrierWarn = 0;
  private lastRaf = 0;
  private _loopStarted = false;
  private _lastFrameErrLogAt = 0;
  private readonly qualityGovernor: QualityGovernor = createQualityGovernor();
  private _qualityTier: GraphicsQualityTier = this.qualityGovernor.getTier();
  private _effectiveMobLightLodThreshold = Math.min(
    MOB_LIGHT_LOD_THRESHOLD,
    this.qualityGovernor.getBudgets().mobLightLodThreshold
  );
  private _contextLost = false;
  private _resumeClampNextFrame = false;
  private _lastFootstepFrame = -1;
  private readonly _drawSlotPool: DrawQueueSlot[] = [];
  private readonly _activeDrawSlots: DrawQueueSlot[] = [];
  private _drawSlotCount = 0;
  private readonly _visibleEnemiesScratch: Array<{ e: EnemyEntity; sx: number; sy: number }> = [];
  private readonly _visibleEnemyPool: Array<{ e: EnemyEntity; sx: number; sy: number }> = [];
  private readonly _visibleOtherPlayersScratch: RemotePlayerRuntime[] = [];
  private readonly _seenIdsScratch = new Set<string>();
  private readonly _seenAccountsScratch = new Set<string>();
  private readonly _hostilesScratch: Array<{ x: number; y: number }> = [];
  private readonly _hostilesPool: Array<{ x: number; y: number }> = [];
  private readonly _coopActorsScratch: CoopHeroActor[] = [];
  private readonly _coopActorsPool: CoopHeroActor[] = [];
  private readonly _totemsNetScratch: Array<{ uid: number; element: ArenaTotemEntity["element"]; x: number; y: number; lit: boolean }> = [];
  private readonly _totemsNetPool: Array<{ uid: number; element: ArenaTotemEntity["element"]; x: number; y: number; lit: boolean }> = [];
  private readonly _coopTargetsScratch: Array<{ id: string; x: number; y: number; hp: number; shieldGuard?: boolean; classId?: ClassId }> = [];
  private readonly _coopTargetPool: Array<{ id: string; x: number; y: number; hp: number; shieldGuard?: boolean; classId?: ClassId }> = [];
  private readonly _guestEnemyByUid = new Map<number, EnemyEntity>();
  private readonly _guestIncomingProjIds = new Set<number>();
  private readonly _guestProjByUid = new Map<number, ProjectileEntity>();
  private readonly _guestIncomingHazardIds = new Set<number>();
  private readonly _guestHazardByUid = new Map<number, HazardEntity>();
  private _sharedCombatCtx: CombatContext | null = null;
  private readonly _boundCountItem = (id: string) => this.inv.countItem(id);
  private readonly _portalStatsScratch = { atk: 0, mag: 0, def: 0, maxHp: 0 };
  private readonly _portalAccessOptsScratch = {
    portalId: "",
    playerLevel: 1,
    gold: 0,
    stats: this._portalStatsScratch,
    unlockedPortalIds: this.unlockedPortalIds,
    defeatedBossIds: this.defeatedBossIds,
    getItemCount: this._boundCountItem,
  };
  private readonly _tinkerTetherScratch: { dx: number; dy: number; overclocked?: boolean } = {
    dx: 0,
    dy: 0,
    overclocked: false,
  };
  private readonly _dashEchoPool: Array<{
    x: number;
    y: number;
    facing: number;
    facingDir: "down" | "up" | "left" | "right";
    walkFrame: number;
    life: number;
    maxLife: number;
  }> = [];
  private readonly _enemyDrawOpts: Parameters<typeof drawCodixelEnemy>[1] = {
    defId: "",
    uid: 0,
    x: 0,
    y: 0,
    facingDir: "down",
    animKind: "idle",
    animProgress: 0,
    animAngle: 0,
    walkTime: 0,
    isMoving: false,
    isBoss: false,
    hitFlash: false,
    guardTime: 0,
    dashTime: 0,
    dashVx: 0,
    dashVy: 0,
    time: 0,
    skipShadow: true,
  };
  private readonly _heroDrawOpts: Parameters<typeof drawPaperDollHero>[1] = {
    classId: "prism_knight",
    gender: "male",
    equipment: {},
    x: 0,
    y: 0,
    scale: 1,
    walkFrame: 0,
    facing: 1,
    facingDir: "right",
    animState: "idle",
    time: 0,
  };
  private readonly _nameplateOpts: Parameters<typeof drawHeroOverheadNameplate>[1] = {
    sx: 0,
    sy: 0,
    viewW: BASE_VIEW_W,
    viewH: BASE_VIEW_H,
    time: 0,
    name: "",
    level: 1,
    hp: 1,
    maxHp: 1,
    classAccent: "#5ef2ff",
    isSelf: false,
    isHost: false,
    isDowned: false,
    isSpeaking: false,
    nameplateFx: "classic",
    showHpBar: false,
  };
  private ui: GameUiCallbacks;

  accountLoggedIn = false;
  activeBossLock: ActiveBossLock | null = null;

  constructor(canvas: HTMLCanvasElement, ui: GameUiCallbacks, customWsFactory?: WebSocketFactory) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this._applyCameraState(false);
    this.ui = ui;

    this.coop = new CoopClient(
      {
        onStatusChange: (st, detail) => {
          if (st === "offline") {
            this.gateway?.setCoopRoomCode(null);
            this.voiceChat?.onRoomDisconnected();
            this.coopSharedLoot.clear();
            this.coopActivities?.cancelActivity();
            this.activeDungeonRun = null;
            this.syncedDungeonState = null;
            this.activeShisaEntity = null;
          }
          if (detail && this.running) {
            this.ui.onHudUpdate();
          }
        },
        onRoomSwitched: (prevCode, nextCode) => {
          this.remotePlayers.clear();
          this.remoteHitBuckets.clear();
          this.remoteFriendMap.clear();
          this.coopSharedLoot.clear();
          this.coopActivities?.cancelActivity();
          this.activeDungeonRun = null;
          this.syncedDungeonState = null;
          this.activeShisaEntity = null;
          this.activePingBeacons.length = 0;
          this.activeEmoteBubbles.length = 0;
          this.reviveCooldowns.clear();
          this.lastCoopHostMapId = null;
          this.pendingReviveTargetId = null;
          this.spawner?.setCoopPartySize(1);
          this.gateway?.setCoopRoomCode(nextCode || null);
          if (this.running) {
            if (prevCode && nextCode && prevCode !== nextCode) {
              this.ui.onToast(`🔄 Đã chuyển sang phòng Co-op mới [${nextCode}].`, "info");
            }
            this.ui.onHudUpdate();
          }
        },
        onPacket: (fromId, pkt) => this._handleNetPacket(fromId, pkt),
        onWsServerMessage: (msg) => this._handleCoopWsServerMessage(msg),
        onPeerJoined: (peerId) => {
          this.voiceChat?.onPeerJoined(peerId);
          if (this.coop.isHost) {
            this._sendWelcomeSnapshot();
            if (this.syncedDungeonState) {
              this.coop.send({ type: "dungeon_state", state: this.syncedDungeonState }, peerId);
            }
          }
          if (this.friendIds.size > 0) {
            this.coop.send({
              type: "friend_sync",
              playerId: this.coop.localId,
              friendIds: Array.from(this.friendIds),
            });
          }
          this.ui.onHudUpdate();
        },
        onPeerLeft: (peerId) => {
          this.voiceChat?.onPeerLeft(peerId);
          const gone = this.remotePlayers.get(peerId);
          this.remotePlayers.delete(peerId);
          for (const k of this.remoteHitBuckets.keys()) {
            if (k.startsWith(`${peerId}:`)) this.remoteHitBuckets.delete(k);
          }
          const promotedToHost = this.coop.isHost && Boolean(gone?.snap.isHost);
          for (const rp of this.remotePlayers.values()) {
            rp.snap.isHost = rp.snap.id === this.coop.hostId;
          }
          if (this.coop.isHost) {
            for (const camp of this.spawner.camps) {
              const hasAlive = this.spawner.enemies.some((e) => e.campId === camp.def.id);
              const hasBoss = camp.def.enemies.some((entry) => ENEMIES[entry.typeId]?.isBoss);
              if (!hasAlive && !hasBoss && !camp.waitingRespawn) {
                camp.waitingRespawn = true;
                camp.respawnTimer = Math.min(
                  camp.respawnTimer || camp.def.respawnSec,
                  camp.def.respawnSec
                );
              }
            }
            this.spawner.setCoopPartySize(this.getSameMapPartySize());
          }
          if (gone) {
            this.ui.onToast(
              promotedToHost
                ? `👑 Chủ phòng ${gone.snap.name} đã rời đi — bạn đã tiếp quản quyền Chủ Phòng Co-op!`
                : `👋 ${gone.snap.name} đã rời tổ đội.`,
              promotedToHost ? "epic" : "warn"
            );
          }
          this.ui.onHudUpdate();
        },
      },
      customWsFactory
    );
    this.coop.setListenerPositionProvider(() =>
      this.running ? { x: this.player.x, y: this.player.y } : null
    );
    this.voiceChat = new VoiceChatManager(this.coop, {
      onStateChange: () => {
        if (this.running) this.ui.onHudUpdate();
      },
      onStatusToast: (msg, kind) => {
        if (this.running) this.ui.onToast(msg, kind ?? "info");
      },
    });
    this.coopActivities = new CoopActivitySystem({
      onSpawnWaveEnemies: (mapId, ox, oy, count) => {
        const waveCfg = getCoopWaveSpawnConfig(
          mapId,
          this.activeDungeonRun
            ? getDungeonMinLevel(this.activeDungeonRun.dungeonId, this.activeDungeonRun.difficulty)
            : undefined
        );
        for (let i = 0; i < count; i++) {
          const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.4;
          const sx = ox + Math.cos(ang) * 145;
          const sy = oy + Math.sin(ang) * 145;
          const spot = this._findSafeWalkableSpot(sx, sy, ox + 90, oy);
          const typeId = waveCfg.pool[i % waveCfg.pool.length]!;
          const spawned = this.spawner.spawnScriptedEnemy(
            typeId,
            spot.x,
            spot.y,
            ox,
            oy,
            this.currentBiome,
            this.vfx
          );
          if (spawned) {
            const baseLv = Math.max(1, ENEMIES[typeId]?.level ?? spawned.level);
            const scaledLv = Math.max(baseLv, waveCfg.targetLevel);
            if (scaledLv > spawned.level) {
              const scale = 1 + (scaledLv - baseLv) * 0.1;
              spawned.level = scaledLv;
              spawned.maxHp = Math.round(spawned.maxHp * scale);
              spawned.hp = spawned.maxHp;
              spawned.atk = Math.round(spawned.atk * (1 + (scaledLv - baseLv) * 0.08));
              spawned.def = Math.round(spawned.def + (scaledLv - baseLv) * 0.6);
            }
          }
        }
      },
      onTeleportPlayer: (playerId, tx, ty) => {
        if (playerId === this.coop.localId) {
          this.player.x = tx;
          this.player.y = ty;
          this.vfx.spawnPooled("hit-cyan", { x: tx, y: ty });
          this.ui.onToast("⚡ Trúng tia Laser Pha — quay về vạch xuất phát Obby!", "warn");
        }
      },
      onCompleted: (st, reward) => {
        this._awardCoopActivityCompletion(st.title, st.partySize, reward.gold, reward.xp, reward.bonusItemDefIds);
        if (this.coop.isConnected && this.coop.isHost) {
          this.coop.send({
            type: "coop_activity_state",
            state: st,
          });
          this.coop.send({
            type: "coop_activity_reward",
            activityId: st.activityId,
            activityKind: st.kind,
            title: st.title,
            partySize: st.partySize,
            gold: reward.gold,
            xp: reward.xp,
            bonusItemDefIds: reward.bonusItemDefIds,
          });
        }
        setTimeout(() => {
          if (this.coopActivities.state?.activityId === st.activityId) {
            this.coopActivities.cancelActivity();
            if (this.coop.isConnected && this.coop.isHost) {
              this.coop.send({ type: "coop_activity_state", state: null });
            }
            this.ui.onHudUpdate();
          }
        }, 3500);
      },
      onFailed: (st, reason) => {
        this.ui.onToast(`⚠ ${st.title}: ${reason}`, "warn");
        if (this.coop.isConnected && this.coop.isHost) {
          this.coop.send({ type: "coop_activity_state", state: st });
        }
        setTimeout(() => {
          if (this.coopActivities.state?.activityId === st.activityId) {
            this.coopActivities.cancelActivity();
            if (this.coop.isConnected && this.coop.isHost) {
              this.coop.send({ type: "coop_activity_state", state: null });
            }
            this.ui.onHudUpdate();
          }
        }, 2500);
      },
    });
    this.gateway = new GameGatewayClient({
      onStatus: (status, detail) => {
        this.ui.onGatewayStatus?.(status, detail);
        if (status === "offline") this.publicPlayers.clear();
        this.ui.onTradeGuildStateChange?.();
        if (this.running) this.ui.onHudUpdate();
      },
      onReady: (server, mapId, _instanceId, players, messages) => {
        this.publicPlayers.clear();
        for (const player of players) this._upsertPublicPlayer(player);
        this.ui.onGatewayReady?.(server, mapId, messages);
        if (this.running) {
          this.gateway.sendPresence(this._buildLocalPlayerSnapshot(), this.currentMapId, true);
        }
        if (this.lootClient.hasAccount) {
          void this.syncServerLootState().catch(() => {});
        }
        if (this.guildClient.hasAccount) {
          void this.refreshMyGuildSummary().catch(() => {});
        }
        if (this.mailboxClient.hasAccount) {
          void this.refreshLiveOpsBadges().catch(() => {});
        }
        this.ui.onTradeGuildStateChange?.();
        if (this.running) this.ui.onHudUpdate();
      },
      onPresence: (event) => {
        if (event.action === "remove") {
          this.publicPlayers.delete(event.playerId);
        } else {
          this._upsertPublicPlayer(event.player);
        }
        if (this.running) this.ui.onHudUpdate();
      },
      onChat: (message) => this.ui.onGatewayChat?.(message),
      onMailNotify: (notification) => {
        this.updateMailboxBadge(notification.unreadCount, notification.unclaimedCount);
        if (notification.latestMail) {
          sfx.playMailNotify();
          if (this.running) {
            this.ui.onToast(
              `✉ Thư mới từ ${notification.latestMail.senderName}: "${notification.latestMail.subject}" — Nhấn [L] để mở Hòm Thư!`,
              notification.latestMail.hasAttachments ? "epic" : "info"
            );
          }
        }
      },
      onKicked: (reason) => {
        this.publicPlayers.clear();
        this.ui.onGatewayError?.(reason);
        if (this.running) {
          this.ui.onToast(`🚫 Ngắt kết nối máy chủ: ${reason}`, "warn");
        }
      },
      onLootAwarded: (award) => {
        this.lootClient.applyServerPity(award.pityCounters, award.totalRolls, award.updatedAt);
        if (this.running) {
          this._applyServerLootAward(award, award.x ?? this.player.x, award.y ?? this.player.y);
        }
      },
      onTradeMessage: (msg) => {
        this.tradeClient.handleServerMessage(msg);
        this.ui.onTradeGuildStateChange?.();
      },
      onSaveSync: (sync) => {
        this.applyServerSaveHydration(sync.save, sync.version);
        if (sync.reason === "mailbox" || sync.reason === "attendance_catchup" || sync.reason === "event") {
          void this.refreshLiveOpsBadges().catch(() => {});
        }
      },
      onGuildEvent: (ev) => {
        void this.refreshMyGuildSummary().catch(() => {});
        this.ui.onGuildEvent?.(ev);
        if (this.running) this.ui.onToast(ev.summary, "info");
      },
      onError: (message) => {
        this.ui.onGatewayError?.(message);
        if (this.running) this.ui.onToast(message, "warn");
      },
    }, customWsFactory);

    this.tradeClient = new TradeClient({
      wsTransport: {
        isConnected: () => this.gateway.isSocketConnected,
        send: (msg) => this.gateway.sendMessage(msg),
      },
      callbacks: {
        onInviteReceived: (session) => {
          this.ui.onToast(`🤝 ${session.initiator.username} mời bạn giao dịch!`, "info");
          this.ui.onTradeInvite?.();
          this.ui.onTradeGuildStateChange?.();
        },
        onSessionChange: (session) => {
          if (
            session &&
            session.status === "negotiating" &&
            this.running &&
            this.activeModal !== "trade"
          ) {
            this.setModal("trade");
          }
          this.ui.onTradeGuildStateChange?.();
        },
        onOfferRevisionChanged: () => {
          this.ui.onToast("⚠ Đề nghị giao dịch vừa thay đổi — hãy kiểm tra lại trước khi Khóa!", "warn");
          this.ui.onTradeGuildStateChange?.();
        },
        onDisconnectCountdown: () => {
          this.ui.onTradeGuildStateChange?.();
        },
        onTradeCompleted: () => {
          sfx.playChestOpen();
          this.ui.onToast("✦ Giao dịch thành công! Túi đồ & Vàng đã được đồng bộ an toàn.", "good");
          this.ui.onTradeGuildStateChange?.();
        },
        onTradeCancelled: (_session, reason) => {
          if (this.running) {
            this.ui.onToast(`Giao dịch đã đóng${reason ? ` (${reason})` : ""}. Vật phẩm ký quỹ đã hoàn trả.`, "warn");
          }
          this.ui.onTradeGuildStateChange?.();
        },
        onError: (err) => {
          if (this.running) this.ui.onToast(err.message, "warn");
          this.ui.onTradeGuildStateChange?.();
        },
        onAuthoritativeSaveSync: (sync) => {
          this.applyServerSaveHydration(sync.save, sync.version);
        },
      },
    });

    this.guildClient = new GuildClient(null, undefined, undefined, (sync) => {
      this.applyServerSaveHydration(sync.save, sync.version);
    });

    this.mailboxClient = new MailboxClient(null, {
      onSaveSync: (save, version) => {
        this.applyServerSaveHydration(save, version);
      },
    });

    this.attendanceClient = new AttendanceClient({
      onSaveSync: (sync) => {
        this.applyServerSaveHydration(sync.save, sync.version);
      },
    });

    this.eventClient = new EventClient(null, undefined, undefined, () => {
      void this.refreshLiveOpsBadges().catch(() => {});
    });

    sprites.init();
    this._syncQualityTier(this.qualityGovernor.getTier());
    this.vfx.warmup();
    this.unlockedHiddenItems = new Set(this.saveSys.loadHiddenUnlocks());
    this._initBlankPlayer("prism_knight");
    this.colorSys.reset();
    this.tileRenderer.syncOverviewMap(this.world, this.colorSys);
    this._bindInputs();
    if (typeof window !== "undefined") {
      window.addEventListener("resize", () => {
        if (this.cameraResizeTimer !== null) {
          window.clearTimeout(this.cameraResizeTimer);
        }
        this.cameraResizeTimer = window.setTimeout(() => {
          this.cameraResizeTimer = null;
          this.refreshCameraForViewport();
        }, 120);
      });
    }
  }

  onCameraChange(cb: (info: CameraInfoSnapshot) => void): () => void {
    this.cameraListeners.add(cb);
    return () => {
      this.cameraListeners.delete(cb);
    };
  }

  getCameraInfo(): CameraInfoSnapshot {
    const metrics = computeViewportMetrics(this.cameraZoom);
    return {
      ...metrics,
      viewW: this.viewW,
      viewH: this.viewH,
      mode: this.cameraMode,
      profile: this.displayProfile,
      minZoom: MIN_CAMERA_ZOOM,
      maxZoom: MAX_CAMERA_ZOOM,
    };
  }

  setCameraPreset(mode: Exclude<CameraZoomMode, "custom">): CameraInfoSnapshot {
    this.cameraMode = mode;
    if (mode === "auto") {
      this.displayProfile = this._detectCurrentDisplayProfile();
      this.cameraZoom = this.displayProfile.autoZoom;
    } else {
      this.cameraZoom = CAMERA_PRESET_ZOOMS[mode];
    }
    this._syncViewportToZoom(true);
    return this.getCameraInfo();
  }

  setCameraZoom(zoom: number): CameraInfoSnapshot {
    this.cameraMode = "custom";
    this.cameraZoom = clampCameraZoom(zoom);
    this._syncViewportToZoom(true);
    return this.getCameraInfo();
  }

  stepCameraZoom(delta: number): CameraInfoSnapshot {
    return this.setCameraZoom(this.cameraZoom + delta);
  }

  resetCameraAuto(): CameraInfoSnapshot {
    return this.setCameraPreset("auto");
  }

  refreshCameraForViewport(): void {
    this.displayProfile = this._detectCurrentDisplayProfile();
    if (this.cameraMode === "auto") {
      this.cameraZoom = this.displayProfile.autoZoom;
      this._syncViewportToZoom(false);
    } else {
      this._emitCameraChange();
    }
  }

  screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
    return {
      x: this.camX + screenX,
      y: this.camY + screenY,
    };
  }

  worldToScreen(worldX: number, worldY: number): { x: number; y: number } {
    return {
      x: worldX - this.camX,
      y: worldY - this.camY,
    };
  }

  private _detectCurrentDisplayProfile(): DisplayProfile {
    if (typeof window === "undefined") {
      return detectDisplayProfile(1280, 720, 1);
    }
    return detectDisplayProfile(
      window.innerWidth || 1280,
      window.innerHeight || 720,
      window.devicePixelRatio || 1
    );
  }

  private _clampCamX(raw: number): number {
    if (WORLD_W <= this.viewW) return Math.round((WORLD_W - this.viewW) / 2);
    return Math.max(0, Math.min(WORLD_W - this.viewW, raw));
  }

  private _clampCamY(raw: number): number {
    if (WORLD_H <= this.viewH) return Math.round((WORLD_H - this.viewH) / 2);
    return Math.max(0, Math.min(WORLD_H - this.viewH, raw));
  }

  private _applyCameraState(persist: boolean): void {
    const saved = loadCameraSettings();
    this.displayProfile = this._detectCurrentDisplayProfile();
    this.cameraMode = saved.mode;
    if (saved.mode === "auto") {
      this.cameraZoom = this.displayProfile.autoZoom;
    } else if (saved.mode === "custom") {
      this.cameraZoom = clampCameraZoom(saved.zoom);
    } else {
      this.cameraZoom = CAMERA_PRESET_ZOOMS[saved.mode];
    }
    this._syncViewportToZoom(persist);
  }

  private _syncViewportToZoom(persist: boolean): void {
    const metrics = computeViewportMetrics(this.cameraZoom);
    const prevW = this.viewW;
    const prevH = this.viewH;
    this.cameraZoom = metrics.zoom;
    this.viewW = metrics.viewW;
    this.viewH = metrics.viewH;
    if (this.canvas.width !== this.viewW) this.canvas.width = this.viewW;
    if (this.canvas.height !== this.viewH) this.canvas.height = this.viewH;
    this.ctx.imageSmoothingEnabled = false;
    this.vfx.resize(this.viewW, this.viewH);

    // Re-center camera cleanly around current player or previous viewport center
    if (this.player) {
      this.camX = this._clampCamX(this.player.x - this.viewW / 2);
      this.camY = this._clampCamY(this.player.y - this.viewH / 2);
    } else if (prevW > 0 && prevH > 0) {
      const cx = this.camX + prevW / 2;
      const cy = this.camY + prevH / 2;
      this.camX = this._clampCamX(cx - this.viewW / 2);
      this.camY = this._clampCamY(cy - this.viewH / 2);
    }

    if (prevW > 0 && prevH > 0) {
      this.mouseScreenX = Math.max(0, Math.min(this.viewW, (this.mouseScreenX / prevW) * this.viewW));
      this.mouseScreenY = Math.max(0, Math.min(this.viewH, (this.mouseScreenY / prevH) * this.viewH));
    }

    if (persist) {
      saveCameraSettings({ mode: this.cameraMode, zoom: this.cameraZoom });
    }
    this._emitCameraChange();
  }

  private _emitCameraChange(): void {
    if (this.cameraListeners.size === 0) return;
    const info = this.getCameraInfo();
    for (const cb of this.cameraListeners) {
      cb(info);
    }
  }

  private _initBlankPlayer(classId: ClassId, playerName?: string, gender: HeroGender = this.pendingGender) {
    const cdef = getClassDef(classId);
    const spawnWp = WAYPOINTS[0];
    const cleanName = sanitizePlayerName(playerName ?? this.pendingPlayerName, DEFAULT_HERO_NAME);
    this.player = {
      name: cleanName,
      gender,
      classId,
      x: spawnWp.tx * TILE_SIZE + 8,
      y: (spawnWp.ty - 1) * TILE_SIZE + 8,
      vx: 0,
      vy: 0,
      facing: 1,
      facingDir: "down",
      aimAngle: 0,
      radius: 5.5,
      level: 1,
      xp: 0,
      xpNext: 90,
      hp: cdef.baseStats.hp,
      maxHp: cdef.baseStats.hp,
      atk: cdef.baseStats.atk,
      def: cdef.baseStats.def,
      spd: cdef.baseStats.spd,
      crit: cdef.baseStats.crit,
      critMult: cdef.baseStats.critMult,
      elementBonus: 0,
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
      attackAnimState: "attack",
      activeComboStep: 1,
      attackAnimElement: null,
      skillRecastAnim: false,
      strafeDir: 0,
      turnFlashTime: 0,
      prevMoveX: 0,
      animFreezeTime: 0,
      ultFlashTime: 0,
      ultShakeEchoTime: 0,
      staminaCostPct: 0,
      poiseBreakPct: 0,
      skillCdPct: 0,
      combatTime: 0,
      nextAttackTime: 0,
      effectiveAttackInterval: cdef.baseStats.atkCooldown,
      precisionCombo: 0,
      precisionComboTimer: 0,
      chromaticHuntTime: 0,
      quickstepBuffTime: 0,
      rangerAmmo: 0,
      rangerMaxAmmo: 0,
      rangerReloadTimer: 0,
      rangerReloadDuration: 0,
      smartAutoAim: true,
      hasOrbitGrimoire: false,
      hasReactionAmp: false,
      hasVoidSiphon: false,
      hasWindDancer: false,
      hasChromaBlessing: false,
      hasQuakeImpact: false,
      hasRestoredPrismSurge: false,
      hasEnergySiphon: false,
      hasSetResonance: false,
      grimoireTimer: 1.5,
      exoticMods: new Set(),
      exoticIcds: {},
      potCd: 0,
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
      goldBuffTime: 0,
      goldBuffPct: 0,
      aegisTime: 0,
      coatingTime: 0,
      coatingElement: null,
      statPoints: 0,
      allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
      respawnWaypointId: "wp_town",
    };
  }

  /** Allocates 1 Level-Up Stat Point to STR / VIT / AGI / CRT. */
  allocateStat(key: StatAllocKey): boolean {
    if (this.player.statPoints <= 0) return false;
    this.player.statPoints -= 1;
    this.player.allocatedStats[key] += 1;
    this.recalcPlayerStats(true);
    sfx.playUiClick();
    this.saveGame(false);
    this.ui.onHudUpdate();
    return true;
  }

  /** Resets all allocated Stat Points for 100G. */
  respecStats(): boolean {
    const alloc = this.player.allocatedStats;
    const total = alloc.str + alloc.vit + alloc.agi + alloc.crt;
    if (total <= 0) {
      this.ui.onToast("Chưa có điểm tiềm năng nào được cộng để tẩy!", "info");
      return false;
    }
    const cost = 100;
    if (this.inv.gold < cost) {
      sfx.playForgeFail();
      this.ui.onToast(`Cần ${cost} G để tẩy điểm tiềm năng!`, "warn");
      return false;
    }
    this.inv.gold -= cost;
    this.player.statPoints += total;
    this.player.allocatedStats = { str: 0, vit: 0, agi: 0, crt: 0 };
    this.recalcPlayerStats(true);
    sfx.playForgeSuccess();
    this.ui.onToast(`Đã tẩy ${total} điểm! Bạn có ${this.player.statPoints} điểm để cộng lại.`, "good");
    this.saveGame(false);
    this.ui.onHudUpdate();
    return true;
  }

  refreshHud() {
    this.ui.onHudUpdate();
  }

  getPostgameUnlocked(): boolean {
    return (
      this.colorSys.unlockedWaypoints.size >= WAYPOINTS.length - 1 &&
      this.stats.bossesDefeated >= 4
    );
  }

  getMicroGoal() {
    if (this.getPostgameUnlocked()) {
      return this.completedTrials.has("trial_eraser_echo")
        ? { text: "Tàn Ảnh đã bị đánh bại — hãy khám phá tự do", current: 1, target: 1 }
        : { text: "Thách đấu Tàn Ảnh Thực Thể Xóa Sắc", current: 0, target: 1 };
    }
    return getMicroGoal({
      waypoints: this.colorSys.unlockedWaypoints.size,
      reactions: this.stats.reactionsTriggered ?? 0,
      bosses: this.stats.bossesDefeated,
      trials: this.completedTrials.size,
      totalWaypoints: WAYPOINTS.length,
    });
  }

  getActiveTrialHudText(): string {
    if (!this.activeTrial) return "";
    const trial = TRIAL_SHRINE_BY_ID.get(this.activeTrial.id);
    if (!trial) return "";
    const elapsed = this.activeTrial.elapsed;
    const seconds = Math.max(0, Math.ceil(trial.durationSec - elapsed));
    const current =
      trial.mode === "kills"
        ? this.stats.kills - this.activeTrial.startKills
        : trial.mode === "reactions"
          ? (this.stats.reactionsTriggered ?? 0) - this.activeTrial.startReactions
          : trial.mode === "boss"
            ? this.stats.bossesDefeated - this.activeTrial.startBosses
            : 0;
    const goal =
      trial.mode === "survive"
        ? `Vòng an toàn ${Math.max(28, Math.round(78 - elapsed * 1.35))}px · không trúng đòn`
        : `${Math.min(trial.target, current)}/${trial.target}`;
    return `${trial.title} · ${seconds}s · ${goal}`;
  }

  getSelectedTitleLabel(): string {
    const title = COSMETIC_TITLE_BY_ID.get(this.selectedTitle);
    return title && this._isTitleUnlocked(this.selectedTitle) ? title.label : "Lữ Khách";
  }

  getSelectedAuraColor(): string | null {
    const aura = COSMETIC_AURA_BY_ID.get(this.selectedAura);
    return aura && this._isAuraUnlocked(this.selectedAura) ? aura.color : null;
  }

  selectCosmeticTitle(id: string): boolean {
    if (!this._isTitleUnlocked(id)) return false;
    this.selectedTitle = id;
    this.saveGame(false);
    this.ui.onToast(`Danh hiệu đã đổi thành “${this.getSelectedTitleLabel()}”.`, "good");
    this.ui.onHudUpdate();
    return true;
  }

  selectCosmeticAura(id: string): boolean {
    if (!this._isAuraUnlocked(id)) return false;
    this.selectedAura = id;
    this.saveGame(false);
    this.ui.onToast("Đã cập nhật hào quang cá nhân.", "good");
    this.ui.onHudUpdate();
    return true;
  }

  isCosmeticTitleUnlocked(id: string): boolean {
    return this._isTitleUnlocked(id);
  }

  isCosmeticAuraUnlocked(id: string): boolean {
    return this._isAuraUnlocked(id);
  }

  getHonorPoints(): number {
    return computeTotalHonorPoints(this.unlockedAchievements);
  }

  getAchievementEvalContext(): AchievementEvalContext {
    let hasForgeMilestone = (this.achievementCounters.forgeMilestones ?? 0) > 0;
    if (!hasForgeMilestone) {
      for (const slot of EQUIP_SLOTS) {
        const eq = this.inv.equipment[slot];
        if (eq && (eq.enhanceLevel >= 5 || Boolean(eq.infusedElement))) {
          hasForgeMilestone = true;
          break;
        }
      }
      if (!hasForgeMilestone) {
        hasForgeMilestone = this.inv.bag.some(
          (it) => it.enhanceLevel >= 5 || Boolean(it.infusedElement)
        );
      }
    }
    const gachaRolls = this.gacha.exportState().totalRolls ?? 0;
    const counters: Record<string, number> = {
      ...this.achievementCounters,
      ...(hasForgeMilestone ? { forgeMilestones: Math.max(1, this.achievementCounters.forgeMilestones ?? 0) } : {}),
      ...(gachaRolls > 0 ? { gachaOpened: Math.max(gachaRolls, this.achievementCounters.gachaOpened ?? 0) } : {}),
    };
    return {
      level: this.player.level,
      kills: this.stats.kills,
      bossesDefeated: this.stats.bossesDefeated,
      chestsOpened: this.stats.chestsOpened,
      reactionsTriggered: this.stats.reactionsTriggered ?? 0,
      colorWaypoints: this.colorSys.unlockedWaypoints.size,
      discoveredLore: this.discoveredLore.size,
      chronicleCount: this.chronicleEntries.size,
      completedTrials: this.completedTrials.size,
      visitedMapsCount: Math.max(1, this.discoveredMapIds.size),
      counters,
      unlockedCountSoFar: this.unlockedAchievements.size,
      honorPointsSoFar: this.getHonorPoints(),
    };
  }

  recordAchievementCounter(key: string, delta = 1, evaluateNow = true): void {
    if (!key || delta <= 0) return;
    this.achievementCounters[key] = Math.min(1_000_000, (this.achievementCounters[key] ?? 0) + Math.floor(delta));
    if (evaluateNow && this.running) {
      this.evaluateAchievements(false);
    }
  }

  evaluateAchievements(silent = false): string[] {
    const newlyUnlocked: string[] = [];
    for (let pass = 0; pass < 2; pass++) {
      const ctx = this.getAchievementEvalContext();
      let passAdded = false;
      for (const def of ACHIEVEMENTS) {
        if (this.unlockedAchievements.has(def.id)) continue;
        const prog = def.evaluate(ctx);
        if (prog.current >= prog.target) {
          this.unlockedAchievements.add(def.id);
          newlyUnlocked.push(def.id);
          passAdded = true;
        }
      }
      if (!passAdded) break;
    }

    if (newlyUnlocked.length > 0 && !silent) {
      sfx.playHiddenUnlock();
      const firstDef = getAchievementById(newlyUnlocked[0]!);
      if (firstDef) {
        const extra = newlyUnlocked.length > 1 ? ` (+${newlyUnlocked.length - 1} ấn ký khác)` : "";
        this.ui.onToast(
          `🏆 VINH DANH ẤN KÝ: «${firstDef.title}» (+${firstDef.honorPoints} ★)${extra}! Mở Hồ Sơ [C] xem thưởng!`,
          "epic"
        );
        this.triggerHonorBurst(`🏆 ${firstDef.title}`, this.profile.finisherFx);
      }
      if (this.running) this.saveGame(false);
      this.ui.onHudUpdate();
    }
    return newlyUnlocked;
  }

  triggerHonorBurst(label = "", overrideFx?: FinisherFxId): void {
    const fx: FinisherFxId =
      overrideFx && overrideFx !== "none"
        ? overrideFx
        : this.profile.finisherFx !== "none"
          ? this.profile.finisherFx
          : "crest_prism_firework";
    this.trailSys.spawnHonorBurst(this.player.x, this.player.y, fx, label);
    if (this.coop.isConnected) {
      this.coop.send({
        type: "honor_burst",
        playerId: this.coop.localId,
        fxId: fx,
        label: label.slice(0, 28),
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
      });
    }
  }

  updatePlayerProfile(
    patch: Partial<PlayerProfileCustomization>,
    showToast = true
  ): PlayerProfileCustomization {
    const mergedRaw = {
      ...this.profile,
      ...patch,
      pinnedAchievements: patch.pinnedAchievements ?? this.profile.pinnedAchievements,
    };
    const prelim = sanitizePlayerProfile(mergedRaw);
    if (prelim.tagname || prelim.aboutMe || prelim.avatarId !== "auto") {
      this.achievementCounters.profileCustomized = Math.max(
        1,
        this.achievementCounters.profileCustomized ?? 0
      );
      this.evaluateAchievements(false);
    }
    this.profile = sanitizePlayerProfile(mergedRaw, this.unlockedAchievements);
    if (this.running) {
      this.saveGame(false);
    }
    if (this.gateway.status === "connected") {
      this.gateway.sendPresence(this._buildLocalPlayerSnapshot(), this.currentMapId);
    }
    if (this.coop.isConnected) {
      this.coop.send({
        type: "player_state",
        mapId: this.currentMapId,
        player: this._buildLocalPlayerSnapshot(),
      });
    }
    if (showToast) {
      this.ui.onToast("🪪 Đã lưu Danh Thiếp & Hiệu Ứng Cá Nhân!", "good");
    }
    this.ui.onHudUpdate();
    return this.profile;
  }

  togglePinAchievement(achId: string): boolean {
    if (!this.unlockedAchievements.has(achId)) return false;
    const pinned = [...this.profile.pinnedAchievements];
    const idx = pinned.indexOf(achId);
    if (idx >= 0) {
      pinned.splice(idx, 1);
    } else {
      if (pinned.length >= MAX_PINNED_ACHIEVEMENTS) pinned.shift();
      pinned.push(achId);
    }
    this.updatePlayerProfile({ pinnedAchievements: pinned }, false);
    return pinned.includes(achId);
  }

  openPeerProfile(peerIdOrSnap: string | PlayerNetSnapshot): void {
    let snap: PlayerNetSnapshot | null = null;
    if (typeof peerIdOrSnap === "string") {
      snap =
        this.remotePlayers.get(peerIdOrSnap)?.snap ??
        this.publicPlayers.get(peerIdOrSnap)?.snap ??
        null;
    } else {
      snap = peerIdOrSnap;
    }
    if (!snap) {
      this.ui.onToast("Không tìm thấy thông tin đồng đội này.", "warn");
      return;
    }
    this.inspectedPeerProfile = snap;
    this.setModal("hero_profile", { peer: snap });
  }

  private _isTitleUnlocked(id: string): boolean {
    const title = COSMETIC_TITLE_BY_ID.get(id);
    if (!title) return false;
    return (
      (title.waypoints === undefined || this.colorSys.unlockedWaypoints.size >= title.waypoints) &&
      (title.reactions === undefined || (this.stats.reactionsTriggered ?? 0) >= title.reactions) &&
      (title.bosses === undefined || this.stats.bossesDefeated >= title.bosses) &&
      (title.trials === undefined || this.completedTrials.size >= title.trials)
    );
  }

  private _isAuraUnlocked(id: string): boolean {
    const aura = COSMETIC_AURA_BY_ID.get(id);
    if (!aura) return false;
    return (
      (aura.trials === undefined || this.completedTrials.size >= aura.trials) &&
      (!("postgame" in aura) || !aura.postgame || this.getPostgameUnlocked())
    );
  }

  private _recordChronicle(id: string, save = true) {
    if (this.chronicleEntries.has(id) || !CHRONICLE_ID_SET.has(id)) return;
    this.chronicleEntries.add(id);
    if (save) this.saveGame(false);
    this.ui.onHudUpdate();
  }

  private _startTrial(id: string) {
    const trial = TRIAL_SHRINE_BY_ID.get(id);
    if (!trial || (id === "trial_eraser_echo" && !this.getPostgameUnlocked())) return;
    if (this.coop.isConnected) {
      this.ui.onToast("Các Bệ Thử Thách hiện chỉ hoạt động trong Chơi Đơn.", "warn");
      return;
    }
    if (this.completedTrials.has(id)) {
      this.ui.onToast("Bệ đá đã ghi nhận chiến thắng của bạn rồi.", "info");
      return;
    }
    if (this.activeTrial) {
      this.ui.onToast("Hãy hoàn thành hoặc rời thử thách hiện tại trước.", "warn");
      return;
    }
    this.activeTrial = {
      id,
      elapsed: 0,
      startKills: this.stats.kills,
      startReactions: this.stats.reactionsTriggered ?? 0,
      startBosses: this.stats.bossesDefeated,
      startHp: this.player.hp,
      x: trial.tx * TILE_SIZE + 8,
      y: trial.ty * TILE_SIZE + 8,
    };
    this.player.hitFlash = 0;
    sfx.playWaypoint();
    this.ui.onToast(`Bắt đầu: ${trial.description} Thất bại không mất vật phẩm.`, "epic");
    this.ui.onHudUpdate();
  }

  private _updateActiveTrial(dt: number) {
    const active = this.activeTrial;
    if (!active) return;
    const trial = TRIAL_SHRINE_BY_ID.get(active.id);
    if (!trial) {
      this.activeTrial = null;
      return;
    }
    active.elapsed += dt;
    const kills = this.stats.kills - active.startKills;
    const reactions = (this.stats.reactionsTriggered ?? 0) - active.startReactions;
    const bosses = this.stats.bossesDefeated - active.startBosses;
    let success =
      (trial.mode === "kills" && kills >= trial.target) ||
      (trial.mode === "reactions" && reactions >= trial.target) ||
      (trial.mode === "boss" && bosses >= trial.target);
    let failure = false;
    if (trial.mode === "survive") {
      const radius = Math.max(28, 78 - active.elapsed * 1.35);
      const dx = this.player.x - active.x;
      const dy = this.player.y - active.y;
      failure =
        this.player.hitFlash > 0 ||
        this.player.hp < active.startHp ||
        dx * dx + dy * dy > radius * radius;
      success = active.elapsed >= trial.durationSec && !failure;
    }
    if (!success && active.elapsed >= trial.durationSec) failure = true;
    if (success) {
      this.activeTrial = null;
      this.completedTrials.add(trial.id);
      this.inv.gold += trial.rewardGold;
      this.gainXp(trial.rewardXp);
      this.vfx.spawnPooled("collect-burst-legendary", { x: this.player.x, y: this.player.y - 6 });
      this.ui.onToast(`Vượt thử thách ${trial.title}! +${trial.rewardGold}G · +${trial.rewardXp} XP`, "epic");
      this._recordChronicle("first_trial");
      this.saveGame(false);
      this.ui.onHudUpdate();
    } else if (failure) {
      this.activeTrial = null;
      this.ui.onToast("Thử thách thất bại! Không mất đồ cốt lõi — bệ đá chỉ hơi thất vọng thôi.", "warn");
      this.ui.onHudUpdate();
    }
  }

  /** Recomputes maxHp, atk, def, spd, crit, elementBonus from Class + Level + Equipped Items. */
  recalcPlayerStats(preserveHpRatio = true) {
    recalculatePlayerStats(this.player, this.inv, preserveHpRatio);
    const activeSets = this.inv.getActiveSetBonuses(this.player.classId);
    const auraSet = activeSets.find((s) => s.threeActive && s.def.threePieceAuraColor);
    this.player.activeSetAuraColor = auraSet?.def.threePieceAuraColor ?? null;
  }

  /** Alias matching RPG stats recalculation API. */
  recalculatePlayerStats(preserveHpRatio = true) {
    this.recalcPlayerStats(preserveHpRatio);
  }

  /**
   * Non-destructive v3.1.1 Showcase loader triggered only by `?demo=v31`:
   * Equips 3/3 Set Tâm Lò (pixelfx Set Aura) + fills Bag with all 16 Core Items & 6 Materials
   * right beside Blacksmith Kael without overwriting the player's saved game.
   */
  startV31DemoShowcase(openModal: "inventory" | "forge" | null = "inventory") {
    if (this.world.mapId) this.world = new WorldMap();
    this.openedChestsByMap.clear();
    this.unlockedMapWaypointsByMap.clear();
    this.discoveredMapIds.clear();
    this.discoveredMapIds.add("town");
    this.unlockedPortalIds.clear();
    this.dungeonChallengeTier = 1;
    this.projectiles.length = 0;
    this.turrets.length = 0;
    this.hazards.length = 0;
    this.dashEchoes.length = 0;
    this.activeBossLock = null;
    this.lastBarrierWarn = 0;
    this.vfx.clearAll();

    this.demoMode = true;
    this.inv.resetStarterKit("prism_knight");
    this.inv.gold = 5000;
    this.quests.reset();
    this.gacha.reset();
    this.itemEffects.reset();
    this.colorSys.reset();
    this.discoveredLore.clear();
    this.completedTrials.clear();
    this.chronicleEntries.clear();
    this.selectedTitle = "wanderer";
    this.selectedAura = "none";
    this.profile = { ...DEFAULT_PLAYER_PROFILE, pinnedAchievements: [] };
    this.unlockedAchievements.clear();
    this.achievementCounters = {};
    this.inspectedPeerProfile = null;
    this.trailSys.clear();
    this.activeTrial = null;
    this.unlockedHiddenItems.add("wp_starfall_blade");
    this.unlockedHiddenItems.add("ar_aegis_mantle");
    this.unlockedHiddenRecipes = new Set(["rec_wp_starfall_blade", "rec_ar_aegis_mantle"]);
    this.defeatedBossIds = new Set(["boss_blight_root"]);
    this.spawner.reset([], [], "town", this.defeatedBossIds, 1);
    this.stats = { kills: 42, mined: 18, chestsOpened: 4, bossesDefeated: 2, reactionsTriggered: 14 };

    this._initBlankPlayer("prism_knight");
    this.player.level = 12;
    this.player.statPoints = 6;
    const kael = TOWN_NPCS.find((n) => n.id === "npc_blacksmith");
    if (kael) {
      this.player.x = (kael.tx + 1.5) * TILE_SIZE;
      this.player.y = (kael.ty + 1.5) * TILE_SIZE;
    }

    // Equip full 3/3 Set Tâm Lò (Helmet + Weapon + Accessory) + Legendary Aegis Mantle
    this.inv.equipment.helmet = { ...createItemInstance("hm_ash_visor", 1, 3), bonusStats: { def: 4, maxHp: 22 } };
    this.inv.equipment.armor = { ...createItemInstance("ar_aegis_mantle", 1, 5), infusedElement: "fire", bonusStats: { def: 7, maxHp: 40 } };
    this.inv.equipment.weapon = { ...createItemInstance("wp_forge_hammer", 1, 5), infusedElement: "fire", bonusStats: { atk: 7, crit: 4 } };
    this.inv.equipment.accessory = { ...createItemInstance("ac_ember_crest", 1, 3), bonusStats: { crit: 3, atk: 3 } };

    // Populate top rows of Bag cleanly with remaining Core-16 Items & 6 Core Materials
    this.inv.bag = [
      { ...createItemInstance("wp_starfall_blade", 1, 7), infusedElement: "chroma", bonusStats: { atk: 10, crit: 5 } },
      { ...createItemInstance("wp_eclipse_reaver", 1, 4), bonusStats: { atk: 6, aspdPct: 5 } },
      { ...createItemInstance("hm_eclipse_crown", 1, 3), bonusStats: { mag: 6, def: 4 } },
      { ...createItemInstance("ac_cracked_pact", 1, 2), bonusStats: { crit: 4, critDmgPct: 12 } },

      createItemInstance("wp_briar_dagger", 1, 2),
      createItemInstance("wp_spark_staff", 1, 2),
      createItemInstance("ar_briar_cloak", 1, 2),
      createItemInstance("ar_bloodstone_plate", 1, 3),

      createItemInstance("hm_moss_hood", 1, 1),
      createItemInstance("wp_vanguard_chipped", 1, 0),
      createItemInstance("cs_mirage_vial", 3, 0),
      createItemInstance("cs_fate_die", 5, 0),

      createItemInstance("mat_ancient_sap", 8, 0),
      createItemInstance("mat_elder_core", 5, 0),
      createItemInstance("mat_blood_shard", 8, 0),
      createItemInstance("mat_eclipse_coal", 8, 0),

      createItemInstance("mat_meteor_shard", 4, 0),
      createItemInstance("mat_eclipse_heart", 2, 0),
      createItemInstance("mat_prism_shard", 45, 0),
    ];

    this.recalcPlayerStats(false);
    this._syncMapState();
    this._snapCamera();
    this.tileRenderer.syncOverviewMap(this.world, this.colorSys);
    this.tutorialCompleted = true;
    this.tutorialActive = false;

    this.running = true;
    this.releasePreGameSceneCaches();
    this.atmosphere.reset();
    this.setModal(openModal);
    this.ui.onHudUpdate();
    this.ui.onToast("✦ PIXTEL v3.1.1 HD SHOWCASE — Bộ Tâm Lò (3/3) + 16 Vật phẩm Cốt lõi & Lò Rèn Ẩn!", "epic");
  }

  startNewGame(
    classId: ClassId,
    enableTutorial = true,
    playerName?: string,
    playIntroCutscene = false,
    gender: HeroGender = this.pendingGender,
    characterMeta?: SavedCharacterMeta | null,
    enterDojo = false
  ) {
    this.inTutorialDojo = false;
    this.tutorialDojoSubPhase = "potion";
    this.tutorialDashHazardPos = { x: 0, y: 0, active: false };
    if (this.world.mapId || this.world.isTutorialDojo) this.world = new WorldMap();
    this.openedChestsByMap.clear();
    this.unlockedMapWaypointsByMap.clear();
    this.discoveredMapIds.clear();
    this.discoveredMapIds.add("town");
    this.unlockedPortalIds.clear();
    this.dungeonChallengeTier = 1;
    sfx.unlock();
    this.demoMode = false;
    this.projectiles.length = 0;
    this.turrets.length = 0;
    this.hazards.length = 0;
    this.dashEchoes.length = 0;
    this.activeBossLock = null;
    this.lastBarrierWarn = 0;
    this.vfx.clearAll();

    this.inv.resetStarterKit(classId);
    const starterWeaponId = STARTER_WEAPON_BY_CLASS[classId];
    if (starterWeaponId && ITEMS[starterWeaponId]) {
      this.inv.stash.push(createItemInstance(starterWeaponId, 1, 0));
    }
    this.friendIds.clear();
    this.activeDungeonRun = null;
    this.syncedDungeonState = null;
    this.activeShisaEntity = null;
    this.quests.reset();
    this.quests.acceptFirstAvailableMainQuest();
    this.gacha.reset();
    this.itemEffects.reset();
    this.colorSys.reset();
    this.discoveredLore.clear();
    this.completedTrials.clear();
    this.chronicleEntries.clear();
    this.selectedTitle = "wanderer";
    this.selectedAura = "none";
    this.profile = { ...DEFAULT_PLAYER_PROFILE, pinnedAchievements: [] };
    this.unlockedAchievements.clear();
    this.achievementCounters = {};
    this.inspectedPeerProfile = null;
    this.trailSys.clear();
    this.activeTrial = null;
    this.unlockedHiddenRecipes.clear();
    this.defeatedBossIds.clear();
    this.seenCutscenes = new Set(["scene_intro"]);
    this.spawner.reset([], [], "town", this.defeatedBossIds, this.dungeonChallengeTier);
    this.stats = { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0, reactionsTriggered: 0 };

    const cleanName = sanitizePlayerName(playerName ?? this.pendingPlayerName, DEFAULT_HERO_NAME);
    this.pendingPlayerName = cleanName;
    this.pendingGender = gender;
    this.characterMeta = characterMeta
      ? { ...characterMeta, appearance: { ...characterMeta.appearance } }
      : playerName && cleanName !== DEFAULT_HERO_NAME
        ? {
            name: cleanName,
            nameLocked: true,
            nameChangeCount: 0,
            classId,
            appearance: { gender },
            createdAt: Date.now(),
            updatedAt: Date.now(),
          }
        : null;
    this._initBlankPlayer(classId, cleanName, gender);
    this.coop.playerName = sanitizePlayerName(this.coop.playerName, cleanName);
    if (playerName || !this.coop.playerName || this.coop.playerName === DEFAULT_HERO_NAME) {
      this.coop.playerName = cleanName;
    }
    this.recalcPlayerStats(false);
    this._syncMapState();
    this._snapCamera();
    this.tileRenderer.syncOverviewMap(this.world, this.colorSys);

    const showTutorialGuide = enableTutorial && !this.cinemaMode;
    this.tutorialCompleted = this.cinemaMode;
    this.tutorialStep = 0;
    this.tutorialComboHits = 0;
    this.tutorialMoveDist = 0;
    this.tutorialActive = showTutorialGuide;
    this.tutorialReturnModal = null;

    this.running = true;
    this.releasePreGameSceneCaches();
    this.atmosphere.reset();
    this.saveGame(false);
    this.broadcastGatewayPresenceNow();
    if (enterDojo && showTutorialGuide) {
      this.enterTutorialDojo();
      return;
    }
    this.vfx.spawnPooled("waypoint-pillar", { x: this.player.x, y: this.player.y });
    if (playIntroCutscene) {
      this.playCutscene("scene_intro", null, () => {
        this.ui.onToast(
          showTutorialGuide
            ? `HỒI I — Chào mừng ${cleanName}! Mở Rương Tân Thủ [F] nhận Vũ Khí & xem Hướng Dẫn góc trái!`
            : `HỒI I — Chào mừng ${cleanName}! Mở Rương Tân Thủ [F] nhận Vũ Khí hoặc gặp Trưởng Làng Elian!`,
          "epic"
        );
      });
    } else {
      this.setModal(null);
      this.ui.onToast(
        showTutorialGuide
          ? `HỒI I — Mở Rương Tân Thủ [F] nhận Vũ Khí & làm theo Hướng Dẫn góc trái!`
          : `HỒI I — Mở Rương Tân Thủ [F] nhận Vũ Khí hoặc gặp Trưởng Làng Elian!`,
        "epic"
      );
    }
    this.ui.onHudUpdate();
  }

  /** Launches a Story Cutscene modal, records it as unlocked/seen, and invokes `onDone` when finished or skipped. */
  playCutscene(sceneId: StoryCutsceneId, returnModal: ModalId = null, onDone?: () => void) {
    this.seenCutscenes.add(sceneId);
    if (this.running) this.saveGame(false);
    this.setModal("cutscene", {
      sceneId,
      returnModal,
      onDone,
    });
  }

  loadSavedGame(): boolean {
    const data = this.saveSys.load();
    if (!data) return false;
    sfx.unlock();
    this.demoMode = false;
    this.projectiles.length = 0;
    this.turrets.length = 0;
    this.hazards.length = 0;
    this.dashEchoes.length = 0;
    this.activeBossLock = null;
    this.lastBarrierWarn = 0;
    this.vfx.clearAll();
    this.world = data.mapId && isExpansionMapId(data.mapId)
      ? new WorldMap(data.mapId)
      : new WorldMap();
    this.openedChestsByMap.clear();
    for (const [mapId, chestIds] of Object.entries(data.openedChestsByMap ?? {}) as [MapId, string[]][]) {
      this.openedChestsByMap.set(mapId, new Set(chestIds));
    }
    this.openedChestsByMap.set(data.mapId ?? "town", new Set(data.openedChests));
    this.unlockedMapWaypointsByMap.clear();
    for (const [mapId, waypointIds] of Object.entries(data.unlockedMapWaypointsByMap ?? {}) as [MapId, string[]][]) {
      this.unlockedMapWaypointsByMap.set(mapId, new Set(waypointIds));
    }
    if (data.mapId && isExpansionMapId(data.mapId)) {
      const unlocked = this.unlockedMapWaypointsByMap.get(data.mapId) ?? new Set<string>();
      unlocked.add(EXPANSION_MAPS[data.mapId].respawnWaypointId);
      this.unlockedMapWaypointsByMap.set(data.mapId, unlocked);
    }
    this.discoveredMapIds.clear();
    for (const mapId of data.discoveredMapIds ?? []) this.discoveredMapIds.add(mapId);
    this.discoveredMapIds.add("town");
    this.discoveredMapIds.add(data.mapId ?? "town");
    this.unlockedPortalIds.clear();
    const restoredPortals =
      data.unlockedPortalIds ??
      inferUnlockedPortalsFromDiscoveredMaps(this.discoveredMapIds, data.defeatedBossIds);
    for (const portalId of restoredPortals) this.unlockedPortalIds.add(portalId);
    this.dungeonChallengeTier =
      data.dungeonChallengeTier === 2 || data.dungeonChallengeTier === 3
        ? data.dungeonChallengeTier
        : 1;

    this.inv.loadState(data.player.gold, data.equipment, data.bag, {
      bagCapacity: data.bagCapacity,
      backpackTier: data.backpackTier,
      stash: data.stash,
      autoSell: data.autoSell,
      equippedAbilityId: data.equippedAbilityId ?? null,
      ownerLevel: data.player.level,
      selectedTitle: data.progression?.selectedTitle ?? "wanderer",
      selectedAura: data.progression?.selectedAura ?? "none",
    });
    this.friendIds = new Set(data.friendIds ?? []);
    this.activeDungeonRun = null;
    this.syncedDungeonState = null;
    this.activeShisaEntity = null;
    const unequipped = this.inv.unequipIncompatibleForClass(data.classId);
    this.quests.loadState(data.quests);
    this.quests.acceptFirstAvailableMainQuest();
    this.gacha.importState(data.gachaState);
    this.colorSys.loadUnlocked(data.unlockedWaypoints);
    this.discoveredLore = new Set(data.discoveredLore ?? []);
    this.completedTrials = new Set(data.progression?.completedTrials ?? []);
    this.chronicleEntries = new Set(data.progression?.chronicleEntries ?? []);
    this.selectedTitle = data.progression?.selectedTitle ?? "wanderer";
    this.selectedAura = data.progression?.selectedAura ?? "none";
    this.unlockedAchievements = new Set(sanitizeUnlockedAchievements(data.progression?.unlockedAchievements));
    this.achievementCounters = sanitizeAchievementCounters(data.progression?.achievementCounters);
    this.inspectedPeerProfile = null;
    this.trailSys.clear();
    this.activeTrial = null;
    this.unlockedHiddenRecipes = new Set(data.unlockedHiddenRecipes ?? []);
    this.defeatedBossIds = new Set(data.defeatedBossIds ?? []);
    this.seenCutscenes = new Set(["scene_intro", ...(data.seenCutscenes ?? [])]);
    this.itemEffects.reset();
    for (const hid of this.saveSys.loadHiddenUnlocks()) this.unlockedHiddenItems.add(hid);
    for (const hid of data.unlockedHiddenItems ?? []) this.unlockedHiddenItems.add(hid);
    for (const slot of EQUIP_SLOTS) {
      const eq = this.inv.equipment[slot];
      if (eq && ITEMS[eq.defId]?.isHidden) this.unlockedHiddenItems.add(eq.defId);
    }
    for (const b of this.inv.bag) {
      if (ITEMS[b.defId]?.isHidden) this.unlockedHiddenItems.add(b.defId);
    }
    this.saveSys.saveHiddenUnlocks(this.unlockedHiddenItems);
    this.spawner.reset(
      data.openedChestsByMap?.[data.mapId ?? "town"] ?? data.openedChests,
      data.unlockedWaypoints,
      data.mapId ?? "town",
      this.defeatedBossIds,
      this.dungeonChallengeTier
    );
    this.stats = { reactionsTriggered: 0, ...data.stats };
    this.evaluateAchievements(true);
    this.profile = sanitizePlayerProfile(data.progression?.profile, this.unlockedAchievements);
    this.tutorialCompleted = this.cinemaMode || Boolean(data.tutorialCompleted);
    this.tutorialActive = false;
    this.tutorialStep = 0;
    this.tutorialComboHits = 0;
    this.tutorialReturnModal = null;

    const loadedName = sanitizePlayerName(data.player.name ?? this.pendingPlayerName, DEFAULT_HERO_NAME);
    const loadedGender: HeroGender =
      data.character?.appearance.gender ?? (data.player.gender === "female" ? "female" : "male");
    this.pendingPlayerName = loadedName;
    this.pendingGender = loadedGender;
    this.characterMeta = data.character
      ? { ...data.character, appearance: { ...data.character.appearance } }
      : null;
    if (data.accountId) this.activeAccountId = data.accountId;
    this._initBlankPlayer(data.classId, loadedName, loadedGender);
    this.coop.playerName = loadedName;
    this.player.x = data.player.x;
    this.player.y = data.player.y;
    this.player.level = data.player.level;
    this.player.xp = data.player.xp;
    this.player.xpNext = data.player.xpNext;
    this.player.overdrive = data.player.overdrive;
    this.player.statPoints = data.player.statPoints ?? 0;
    this.player.allocatedStats = {
      str: data.player.allocatedStats?.str ?? 0,
      vit: data.player.allocatedStats?.vit ?? 0,
      agi: data.player.allocatedStats?.agi ?? 0,
      crt: data.player.allocatedStats?.crt ?? 0,
    };
    this.player.respawnWaypointId = data.player.respawnWaypointId || "wp_town";
    this.recalcPlayerStats(false);
    this.player.hp = Math.min(this.player.maxHp, Math.max(10, data.player.hp));

    this._syncMapState();
    this._snapCamera();
    this.tileRenderer.syncOverviewMap(this.world, this.colorSys);

    this.running = true;
    this.releasePreGameSceneCaches();
    this.atmosphere.reset();
    this.setModal(null);
    this.broadcastGatewayPresenceNow();
    this.vfx.spawnPooled("waypoint-pillar", { x: this.player.x, y: this.player.y });
    if (unequipped.length > 0) {
      this.ui.onToast(
        `Đã tự động tháo ${unequipped.join(", ")} (không đúng Class) về túi đồ!`,
        "warn"
      );
    } else {
      this.ui.onToast("Đã tải tiến trình Biên Niên Sử thành công! (Bấm [H] để xem Cẩm Nang)", "good");
    }
    this.ui.onHudUpdate();
    return true;
  }

  isCharacterNameLocked(): boolean {
    return Boolean(this.characterMeta?.nameLocked);
  }

  applyCharacterRename(
    newName: string,
    metaUpdate?: { nameChangeCount?: number; updatedAt?: number }
  ): void {
    const clean = newName.normalize("NFC").trim().slice(0, 12);
    if (!clean) return;
    this.pendingPlayerName = clean;
    this.coop.playerName = clean;
    if (this.player) {
      this.player.name = clean;
    }
    const now = metaUpdate?.updatedAt ?? Date.now();
    if (this.characterMeta) {
      this.characterMeta.name = clean;
      this.characterMeta.nameLocked = true;
      this.characterMeta.nameChangeCount =
        metaUpdate?.nameChangeCount ?? this.characterMeta.nameChangeCount + 1;
      this.characterMeta.updatedAt = now;
    } else if (this.player) {
      this.characterMeta = {
        name: clean,
        nameLocked: true,
        nameChangeCount: metaUpdate?.nameChangeCount ?? 1,
        classId: this.player.classId,
        appearance: { gender: this.player.gender ?? this.pendingGender },
        createdAt: now,
        updatedAt: now,
      };
    }
    if (this.running) {
      this.saveGame(false);
    }
    this.ui.onHudUpdate();
  }

  switchClassInTown(classId: ClassId) {
    if (this.player.classId === classId) {
      this.setModal(null);
      return;
    }
    const neededSlots = this.inv.countIncompatibleEquipped(classId);
    const freeBag = Math.max(0, this.inv.bagCapacity - this.inv.bag.length);
    const freeStash = Math.max(0, MAX_STASH_SLOTS - this.inv.stash.length);
    if (neededSlots > 0 && freeBag + freeStash < neededSlots) {
      const shortage = neededSlots - (freeBag + freeStash);
      this.ui.onToast(
        `Túi đồ và Rương cá nhân đã đầy — hãy dọn ít nhất ${shortage} ô trước khi đổi Hệ!`,
        "warn"
      );
      return;
    }
    const hadEquippedWeapon = Boolean(this.inv.equipment.weapon);
    this.player.classId = classId;
    if (this.characterMeta) {
      this.characterMeta.classId = classId;
      this.characterMeta.updatedAt = Date.now();
    }
    const starterIds = new Set<string>(Object.values(STARTER_WEAPON_BY_CLASS));
    const nextStarterId = STARTER_WEAPON_BY_CLASS[classId];
    const stashStarterIdx = this.inv.stash.findIndex(
      (it) => starterIds.has(it.defId) && it.enhanceLevel === 0 && !it.infusedElement
    );
    if (stashStarterIdx >= 0 && nextStarterId && ITEMS[nextStarterId]) {
      this.inv.stash[stashStarterIdx] = createItemInstance(nextStarterId, 1, 0);
    }
    const stashLenBefore = this.inv.stash.length;
    const unequipped = this.inv.unequipIncompatibleForClass(classId);
    const movedToStash = Math.max(0, this.inv.stash.length - stashLenBefore);

    // If switching classes unequipped the previous weapon (or player already claimed starter kit),
    // automatically equip the strongest compatible weapon owned in bag (or stash starter fallback)
    // while leaving untouched FTUE starter stash weapons intact when player hadn't claimed them yet.
    const isFtueUnarmedStashMode = !hadEquippedWeapon && stashStarterIdx >= 0;
    if (!isFtueUnarmedStashMode && !this.inv.getValidEquippedWeapon(classId)) {
      let bestWpnUid: string | null = null;
      let bestScore = -1;
      for (const item of this.inv.bag) {
        const def = ITEMS[item.defId];
        if (!def || def.category !== "equipment" || def.slot !== "weapon") continue;
        if (!canEquipItem(item, classId, this.player.level).ok) continue;
        const sc = this.inv.computeEquipScore(item);
        if (sc > bestScore) {
          bestScore = sc;
          bestWpnUid = item.uid;
        }
      }
      if (bestWpnUid) {
        this.inv.equipFromBag(bestWpnUid, classId, this.player.level);
      } else if (nextStarterId && ITEMS[nextStarterId]) {
        const stashIdx = this.inv.stash.findIndex((it) => it.defId === nextStarterId);
        let nextStarter: ItemInstance | undefined;
        if (stashIdx >= 0) {
          const [moved] = this.inv.stash.splice(stashIdx, 1);
          nextStarter = moved;
        } else {
          nextStarter = createItemInstance(nextStarterId, 1, 0);
        }
        if (nextStarter) {
          if (!this.inv.equipment.weapon) {
            this.inv.equipment.weapon = nextStarter;
          } else if (this.inv.bag.length < this.inv.bagCapacity) {
            this.inv.bag.push(nextStarter);
            this.inv.equipFromBag(nextStarter.uid, classId, this.player.level);
          } else {
            this.inv.equipment.weapon = nextStarter;
          }
        }
      }
    }

    const availSkills = this.inv.getAvailableAbilityIds(classId);
    if (this.inv.equippedAbilityId && !availSkills.includes(this.inv.equippedAbilityId)) {
      this.inv.setEquippedAbilityId(null);
    }

    this.turrets.length = 0;
    this.player.stormTime = 0;
    this.player.cloneTime = 0;
    this.player.droneTime = 0;
    this.player.atkCd = 0;
    this.player.skillCd = 0;
    this.player.nextAttackTime = undefined;
    this.player.rangerAmmo = undefined;
    this.player.rangerReloadTimer = 0;
    this.player.rangerWeaponDefId = undefined;
    this.player.chromaticHuntTime = 0;
    this.player.quiverHasteTime = 0;
    this.player.quickstepBuffTime = 0;
    this.player.precisionCombo = 0;
    this.player.precisionComboTimer = 0;
    this.recalcPlayerStats(true);
    if (this.coop.isConnected) {
      this.coop.send({
        type: "player_state",
        player: this._buildLocalPlayerSnapshot(),
      });
    }
    this.setModal(null);
    sfx.playWaypoint();
    this.vfx.spawnPooled("waypoint-pillar", { x: this.player.x, y: this.player.y });
    this.ui.onToast(`Đã chuyển đổi Class thành ${getClassDef(classId).vnName}!`, "epic");
    if (unequipped.length > 0) {
      const destLabel =
        movedToStash > 0
          ? movedToStash >= unequipped.length
            ? "Rương cá nhân (do túi đầy)"
            : "túi đồ & Rương cá nhân"
          : "túi đồ";
      this.ui.onToast(`Đã cất ${unequipped.length} trang bị khác Class về ${destLabel}: ${unequipped.join(", ")}`, "warn");
    }
    this.saveGame(false);
    this.ui.onHudUpdate();
  }

  setMailboxClient(client: MailboxClient | null, role: StaffRole = "player") {
    this.accountRole = role;
    if (!client) {
      this.mailboxClient.setAccountProvider(null);
      this.mailboxUnreadCount = 0;
      this.mailboxUnclaimedCount = 0;
      this.mailboxClaimableCount = 0;
      this.ui.onLiveOpsStateChange?.();
    } else {
      this.mailboxClient = client;
      void client
        .listMail()
        .then(() => {
          this.syncMailboxCountsFromClient();
        })
        .catch(() =>
          client
            .list()
            .then((res) => this.updateMailboxBadge(res.unreadCount, res.unclaimedCount))
            .catch(() => {})
        );
    }
    this.ui.onHudUpdate();
  }

  updateMailboxBadge(unreadCount: number, unclaimedCount: number) {
    this.mailboxUnreadCount = Math.max(0, unreadCount);
    this.mailboxUnclaimedCount = Math.max(0, unclaimedCount);
    this.mailboxClaimableCount = Math.max(0, unclaimedCount);
    this.ui.onLiveOpsStateChange?.();
    this.ui.onHudUpdate();
  }

  applyAuthoritativeServerSave(save: SaveDataV2, version: number) {
    const accepted = this.saveSys.acceptServerSave(save, version);
    if (!accepted) return;
    this.inv.loadState(accepted.player.gold, accepted.equipment, accepted.bag, {
      bagCapacity: accepted.bagCapacity,
      backpackTier: accepted.backpackTier,
      stash: accepted.stash,
      autoSell: accepted.autoSell,
    });
    this.recalcPlayerStats(true);
    if (this.running) {
      this.vfx.spawnPooled("collect-burst", { x: this.player.x, y: this.player.y - 6 });
    }
    this.ui.onLiveOpsStateChange?.();
    this.ui.onHudUpdate();
  }

  saveGame(showToast = true): boolean {
    if (!this.running || this.demoMode || this.player.downed) return false;
    this.openedChestsByMap.set(this.currentMapId, new Set(this.spawner.getOpenedChestIds()));
    const openedChestsByMap: Partial<Record<MapId, string[]>> = {};
    for (const [mapId, chestIds] of this.openedChestsByMap) openedChestsByMap[mapId] = Array.from(chestIds);
    const unlockedMapWaypointsByMap: Partial<Record<MapId, string[]>> = {};
    for (const [mapId, waypointIds] of this.unlockedMapWaypointsByMap) {
      unlockedMapWaypointsByMap[mapId] = Array.from(waypointIds);
    }
    const data: SaveDataV2 = {
      version: 3,
      schemaVersion: 3,
      ...(this.activeAccountId ? { accountId: this.activeAccountId } : {}),
      savedAt: Date.now(),
      mapId: this.currentMapId,
      classId: this.player.classId,
      ...(this.characterMeta
        ? {
            character: {
              ...this.characterMeta,
              classId: this.player.classId,
              appearance: { gender: this.player.gender ?? this.pendingGender },
            },
          }
        : {}),
      player: {
        name: sanitizePlayerName(this.player.name || this.pendingPlayerName, DEFAULT_HERO_NAME),
        gender: this.player.gender ?? this.pendingGender,
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
        hp: Math.round(this.player.hp),
        level: this.player.level,
        xp: this.player.xp,
        xpNext: this.player.xpNext,
        gold: this.inv.gold,
        overdrive: Math.round(this.player.overdrive),
        statPoints: this.player.statPoints,
        allocatedStats: { ...this.player.allocatedStats },
        respawnWaypointId: this.player.respawnWaypointId,
      },
      equipment: this.inv.equipment,
      bag: this.inv.bag,
      bagCapacity: this.inv.bagCapacity,
      backpackTier: this.inv.backpackTier,
      stash: this.inv.stash,
      autoSell: { ...this.inv.autoSell },
      unlockedWaypoints: Array.from(this.colorSys.unlockedWaypoints),
      openedChests: this.spawner.getOpenedChestIds(),
      openedChestsByMap,
      unlockedMapWaypointsByMap,
      discoveredMapIds: Array.from(this.discoveredMapIds),
      unlockedPortalIds: Array.from(this.unlockedPortalIds),
      dungeonChallengeTier: this.dungeonChallengeTier,
      ...(this.inv.getEquippedAbilityId() ? { equippedAbilityId: this.inv.getEquippedAbilityId()! } : {}),
      ...(this.friendIds.size > 0 ? { friendIds: Array.from(this.friendIds) } : {}),
      discoveredLore: Array.from(this.discoveredLore),
      unlockedHiddenItems: Array.from(this.unlockedHiddenItems),
      unlockedHiddenRecipes: Array.from(this.unlockedHiddenRecipes),
      defeatedBossIds: Array.from(this.defeatedBossIds),
      seenCutscenes: Array.from(this.seenCutscenes),
      tutorialCompleted: this.tutorialCompleted,
      quests: this.quests.exportState(),
      gachaState: this.gacha.exportState(),
      stats: { ...this.stats },
      progression: {
        completedTrials: Array.from(this.completedTrials),
        chronicleEntries: Array.from(this.chronicleEntries),
        selectedTitle: this.selectedTitle,
        selectedAura: this.selectedAura,
        ...(!isDefaultPlayerProfile(this.profile) ? { profile: { ...this.profile, pinnedAchievements: [...this.profile.pinnedAchievements] } } : {}),
        ...(this.unlockedAchievements.size > 0 ? { unlockedAchievements: Array.from(this.unlockedAchievements) } : {}),
        ...(Object.keys(this.achievementCounters).length > 0 ? { achievementCounters: { ...this.achievementCounters } } : {}),
      },
    };
    this.inv.selectedTitle = this.selectedTitle;
    this.inv.selectedAura = this.selectedAura;
    const ok = this.saveSys.save(data);
    if (ok && showToast) {
      sfx.playUiClick();
      this.ui.onToast("Đã lưu tiến trình vào trình duyệt!", "good");
    }
    return ok;
  }

  openTutorialFromTitle(returnTo: ModalId = "home") {
    this.tutorialReturnModal = returnTo;
    this.setModal("tutorial");
  }

  closeTutorialModal() {
    if (!this.running || this.tutorialReturnModal === "home" || this.tutorialReturnModal === "class_select") {
      const target: ModalId = this.tutorialReturnModal === "class_select" ? "class_select" : "home";
      this.tutorialReturnModal = null;
      this.setModal(target, target === "class_select" ? { switching: false } : undefined);
      return;
    }
    const ret = this.tutorialReturnModal;
    this.tutorialReturnModal = null;
    this.setModal(ret);
  }

  getTutorialFocus(): TutorialFocusTarget {
    if (!this.inTutorialDojo || !this.tutorialActive) return "none";
    return getTutorialFocusTarget(this.tutorialStep, this.tutorialDojoSubPhase);
  }

  private _checkTutorialActionGate(action: TutorialDojoAction): boolean {
    if (!this.inTutorialDojo || !this.tutorialActive) return true;
    if (isTutorialActionUnlocked(this.tutorialStep, this.tutorialDojoSubPhase, action)) {
      return true;
    }
    if (this.tutorialGateWarnCd <= 0) {
      this.tutorialGateWarnCd = 0.85;
      sfx.playUiClick();
      const hint = getTutorialGateHint(this.tutorialStep, this.tutorialDojoSubPhase, this.mobileMode);
      if (hint) {
        this.vfx.spawnDamageText(this.player.x, this.player.y - 20, hint, { color: "#ffe066" });
      }
    }
    return false;
  }

  enterTutorialDojo() {
    if (this.cinemaMode) {
      this.inTutorialDojo = false;
      this.tutorialActive = false;
      this.ui.onHudUpdate();
      return;
    }
    if (this.coop.isConnected) {
      this.ui.onToast("Rời phòng Co-op trước khi vào Sân Tập Khởi Nguyên!", "warn");
      return;
    }
    this.inTutorialDojo = true;
    this.tutorialActive = true;
    this.tutorialStep = 0;
    this.tutorialComboHits = 0;
    this.tutorialMoveDist = 0;
    this.tutorialDojoSubPhase = "potion";
    this.tutorialDashHazardTimer = 0;
    this.tutorialDashHazardPos = { x: 0, y: 0, active: false };
    this.tutorialGateWarnCd = 0;

    this.world = WorldMap.createTutorialDojo();
    this.currentMapId = "town";
    this.currentBiome = "town";
    this.projectiles.length = 0;
    this.turrets.length = 0;
    this.hazards.length = 0;
    this.dashEchoes.length = 0;
    this.activeBossLock = null;
    this.nearestInteractable = null;
    this.vfx.clearAll();
    this.spawner.camps.length = 0;
    this.spawner.chests.length = 0;
    this.spawner.resources.length = 0;
    this.spawner.enemies.length = 0;
    this.spawner.groundLoot.length = 0;
    this.spawner.arenaTotems.length = 0;

    // Ensure hero has their signature starter weapon equipped & at least 1 HP potion for training
    if (!this.inv.getValidEquippedWeapon(this.player.classId)) {
      const wId = STARTER_WEAPON_BY_CLASS[this.player.classId];
      if (wId && ITEMS[wId]) {
        this.inv.equipment.weapon = createItemInstance(wId, 1, 0);
      }
    }
    if (this.inv.countItem("pot_hp_small") < 2) {
      this.inv.addItem("pot_hp_small", 2 - this.inv.countItem("pot_hp_small"), 0);
    }
    this.recalcPlayerStats(true);

    // Reveal full vivid color across the entire Training Sanctuary
    const cx = TUTORIAL_DOJO_BOUNDS.centerTx * TILE_SIZE + 8;
    const cy = TUTORIAL_DOJO_BOUNDS.centerTy * TILE_SIZE + 8;
    this.colorSys.revealInstant(cx, cy, 420);

    this.player.x = TUTORIAL_DOJO_SPOTS.spawn.x;
    this.player.y = TUTORIAL_DOJO_SPOTS.spawn.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.facing = 1;
    this.player.facingDir = "right";
    this.player.aimAngle = 0;
    this.player.dashCd = 0;
    this.player.skillCd = 0;
    this.player.potCd = 0;
    this.player.downed = false;

    this.running = true;
    this.releasePreGameSceneCaches();
    this.atmosphere.reset();
    this.setModal(null);
    this._snapCamera();
    this.tileRenderer.syncOverviewMap(this.world, this.colorSys);
    this.vfx.spawnPooled("waypoint-pillar", { x: this.player.x, y: this.player.y });
    this._setupTutorialDojoStage();
    this.ui.onHudUpdate();
  }

  exitTutorialDojoToTown(completed: boolean) {
    if (!this.inTutorialDojo) return;
    this.inTutorialDojo = false;
    this.tutorialActive = false;
    this.tutorialDashHazardPos = { x: 0, y: 0, active: false };
    this.tutorialDashHazardTimer = 0;

    this.world = new WorldMap();
    this.currentMapId = "town";
    this.currentBiome = "town";
    this.projectiles.length = 0;
    this.turrets.length = 0;
    this.hazards.length = 0;
    this.dashEchoes.length = 0;
    this.activeBossLock = null;
    this.vfx.clearAll();
    this.spawner.reset(
      Array.from(this.openedChestsByMap.get("town") ?? []),
      Array.from(this.colorSys.unlockedWaypoints),
      "town",
      this.defeatedBossIds,
      this.dungeonChallengeTier
    );

    const townWp = WAYPOINTS.find((w) => w.id === "wp_town") ?? WAYPOINTS[0];
    this.player.x = townWp.tx * TILE_SIZE + 8;
    this.player.y = townWp.ty * TILE_SIZE + 8;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.hp = this.player.maxHp;
    this.player.stamina = this.player.maxStamina;
    this.player.dashCd = 0;
    this.player.skillCd = 0;
    this.player.potCd = 0;
    this.player.downed = false;

    // Top up starter HP potions cleanly so hero enters Town fresh
    const hpCount = this.inv.countItem("pot_hp_small");
    if (hpCount < 3) {
      this.inv.addItem("pot_hp_small", 3 - hpCount, 0);
    }

    if (completed) {
      const firstReward = !this.tutorialCompleted;
      this.tutorialCompleted = true;
      sfx.playQuestComplete();
      this.vfx.spawnPooled("waypoint-pillar", { x: this.player.x, y: this.player.y });
      if (firstReward) {
        this.inv.gold += 80;
        this.inv.addItem("pot_coating", 1, 0);
        this.vfx.spawnDamageText(this.player.x, this.player.y - 16, `HOÀN TẤT SÂN TẬP! +80G`, {
          color: "#ffe066",
          crit: true,
        });
        this.ui.onToast("★ Đã hoàn thành Sân Tập Khởi Nguyên! Nhận +80 Vàng & +1 Dầu Phủ Quang Phổ!", "epic");
      } else {
        this.ui.onToast("★ Đã hoàn thành Sân Tập và trở về Thị Trấn Sắc Màu!", "good");
      }
    } else {
      this.ui.onToast("Đã rời Sân Tập về Thị Trấn Sắc Màu! Mở [H] bất kỳ lúc nào để tập lại.", "info");
    }

    this._syncMapState();
    this._snapCamera();
    this.tileRenderer.syncOverviewMap(this.world, this.colorSys);
    this.saveGame(false);
    this.broadcastGatewayPresenceNow();
    this.ui.onHudUpdate();
  }

  private _spawnTutorialDummy(x: number, y: number, opts: { hp?: number; shield?: number; isSparring?: boolean } = {}) {
    const ent = this.spawner.spawnScriptedEnemy("null_slime", x, y, x, y, "meadow", this.vfx);
    if (!ent) return null;
    if (opts.isSparring) {
      ent.campId = "tutorial_sparring";
      ent.maxHp = opts.hp ?? 68;
      ent.hp = ent.maxHp;
      ent.atk = 4;
      ent.def = 0;
      ent.spd = 46;
      ent.bleachShield = 0;
      ent.maxBleachShield = 0;
    } else {
      ent.campId = "tutorial_dummy";
      ent.maxHp = opts.hp ?? 260;
      ent.hp = ent.maxHp;
      ent.atk = 0;
      ent.def = 0;
      ent.spd = 0;
      ent.state = "patrol";
      ent.maxBleachShield = opts.shield ?? 0;
      ent.bleachShield = opts.shield ?? 0;
    }
    return ent;
  }

  private _setupTutorialDojoStage() {
    if (!this.inTutorialDojo) return;
    this.spawner.enemies.length = 0;
    this.spawner.groundLoot.length = 0;
    this.projectiles.length = 0;
    this.hazards.length = 0;
    this.tutorialDashHazardPos = { x: 0, y: 0, active: false };
    this.tutorialDashHazardTimer = 0;

    if (this.tutorialStep === 0) {
      // Step 0 (move): clean lane toward movePad
    } else if (this.tutorialStep === 1) {
      // Step 1 (combo3): spawn stationary Training Dummy right ahead
      this._spawnTutorialDummy(TUTORIAL_DOJO_SPOTS.dummy.x, TUTORIAL_DOJO_SPOTS.dummy.y, { hp: 400 });
    } else if (this.tutorialStep === 2) {
      // Step 2 (charge): Training Dummy raises White Bleach Shield to shatter with Charged Strike
      this._spawnTutorialDummy(TUTORIAL_DOJO_SPOTS.dummy.x, TUTORIAL_DOJO_SPOTS.dummy.y, { hp: 220, shield: 30 });
    } else if (this.tutorialStep === 3) {
      // Step 3 (dash): lock pulsing red danger zone onto hero — must press [SPACE] / Dash!
      this.player.dashCd = 0;
      this.tutorialDashHazardPos = { x: this.player.x, y: this.player.y, active: true };
      this.tutorialDashHazardTimer = 1.65;
    } else if (this.tutorialStep === 4) {
      // Step 4 (skill_e): 3 cluster dummies inside glowing [E] target circle!
      this.player.skillCd = 0;
      for (const spot of TUTORIAL_DOJO_SPOTS.skillClusterDummies) {
        this._spawnTutorialDummy(spot.x, spot.y, { hp: 140 });
      }
    } else if (this.tutorialStep === 5) {
      // Step 5 (world_ui): Sub-phase A -> safe 60% HP chip & pulse [1] Potion -> Sub-phase B -> Sparring Slime -> Portal!
      this.tutorialDojoSubPhase = "potion";
      this.player.potCd = 0;
      this.player.hp = Math.max(18, Math.round(this.player.maxHp * 0.6));
      if (this.inv.countItem("pot_hp_small") < 1) {
        this.inv.addItem("pot_hp_small", 1, 0);
      }
    }
  }

  private _updateTutorialDojo(dt: number) {
    if (!this.inTutorialDojo || !this.tutorialActive) return;
    if (this.tutorialGateWarnCd > 0) this.tutorialGateWarnCd = Math.max(0, this.tutorialGateWarnCd - dt);

    // Non-lethal safety net inside Sân Tập Khởi Nguyên
    if (this.player.hp < 12) this.player.hp = 12;
    this.player.downed = false;

    // Keep stationary Training Dummies anchored & alive during steps 1 & 2
    for (const e of this.spawner.enemies) {
      if (e.campId === "tutorial_dummy") {
        e.vx = 0;
        e.vy = 0;
        e.x = e.homeX;
        e.y = e.homeY;
        e.atk = 0;
        if (this.tutorialStep === 1 && e.hp < 80) {
          e.hp = e.maxHp;
        }
        if (this.tutorialStep === 2 && e.hp < 60) {
          e.hp = e.maxHp;
        }
      }
    }

    // Step 0: Reach the glowing Move Pad
    if (this.tutorialStep === 0) {
      const dx = this.player.x - TUTORIAL_DOJO_SPOTS.movePad.x;
      const dy = this.player.y - TUTORIAL_DOJO_SPOTS.movePad.y;
      if (dx * dx + dy * dy <= 784) {
        this._advanceTutorial("move");
      }
    }

    // Step 3: Repeating red danger telegraph until player presses [SPACE] / Dash
    if (this.tutorialStep === 3 && this.tutorialDashHazardPos.active) {
      this.tutorialDashHazardTimer -= dt;
      if (this.tutorialDashHazardTimer <= 0) {
        const dx = this.player.x - this.tutorialDashHazardPos.x;
        const dy = this.player.y - this.tutorialDashHazardPos.y;
        this.vfx.spawnPooled("explode-fire", {
          x: this.tutorialDashHazardPos.x,
          y: this.tutorialDashHazardPos.y - 4,
          scale: 0.72,
        });
        if (dx * dx + dy * dy <= 1936 && this.player.invuln <= 0) {
          this.player.hp = Math.max(15, this.player.hp - 5);
          this.vfx.spawnDamageText(this.player.x, this.player.y - 18, "BẤM LƯỚT NÉ!", { color: "#ff6677" });
        }
        // Re-arm telegraph cleanly onto player until they actually press Dash!
        this.tutorialDashHazardPos = { x: this.player.x, y: this.player.y, active: true };
        this.tutorialDashHazardTimer = 1.65;
      }
    }

    // Step 5 sub-phases: Sparring Slime defeated -> open Rainbow Exit Portal -> walk in!
    if (this.tutorialStep === 5) {
      if (this.tutorialDojoSubPhase === "sparring") {
        let aliveSparring = false;
        for (let i = 0; i < this.spawner.enemies.length; i++) {
          const e = this.spawner.enemies[i]!;
          if (e.campId === "tutorial_sparring" && e.hp > 0) {
            aliveSparring = true;
            break;
          }
        }
        if (!aliveSparring) {
          this.tutorialDojoSubPhase = "portal";
          sfx.playQuestComplete();
          this.vfx.spawnPooled("waypoint-pillar", {
            x: TUTORIAL_DOJO_SPOTS.exitPortal.x,
            y: TUTORIAL_DOJO_SPOTS.exitPortal.y,
          });
          this.vfx.spawnDamageText(this.player.x, this.player.y - 18, "CỔNG VỀ THỊ TRẤN ĐÃ MỞ!", {
            color: "#6effa8",
            crit: true,
          });
          this.ui.onHudUpdate();
        }
      } else if (this.tutorialDojoSubPhase === "portal") {
        const dx = this.player.x - TUTORIAL_DOJO_SPOTS.exitPortal.x;
        const dy = this.player.y - TUTORIAL_DOJO_SPOTS.exitPortal.y;
        if (dx * dx + dy * dy <= 784) {
          this._advanceTutorial("world_ui");
        }
      }
    }
  }

  startGuidedTutorial() {
    if (!this.coop.isConnected) {
      this.enterTutorialDojo();
      return;
    }
    this.tutorialActive = true;
    this.tutorialStep = 0;
    this.tutorialComboHits = 0;
    this.tutorialMoveDist = 0;
    this.ui.onToast("Đã bật Hướng Dẫn Thực Hành Tân Thủ (6 bước)!", "good");
    this.ui.onHudUpdate();
  }

  skipGuidedTutorial() {
    if (this.inTutorialDojo) {
      this.exitTutorialDojoToTown(false);
      return;
    }
    this.tutorialActive = false;
    this.ui.onToast("Đã ẩn hướng dẫn thực hành. Bạn có thể bấm [H] bất kỳ lúc nào để mở Cẩm Nang!", "info");
    this.ui.onHudUpdate();
  }

  private _advanceTutorial(stepId: string) {
    if (!this.tutorialActive) return;
    const cur = BEGINNER_PRACTICE_STEPS[this.tutorialStep];
    if (!cur || cur.id !== stepId) return;

    this.tutorialStep += 1;
    if (this.tutorialStep >= BEGINNER_PRACTICE_STEPS.length) {
      if (this.inTutorialDojo) {
        this.exitTutorialDojoToTown(true);
        return;
      }
      this.tutorialActive = false;
      const firstReward = !this.tutorialCompleted;
      this.tutorialCompleted = true;
      sfx.playQuestComplete();
      this.vfx.spawnPooled("collect-burst-legendary", { x: this.player.x, y: this.player.y - 6 });
      if (firstReward) {
        this.inv.gold += 50;
        this.inv.addItem("pot_coating", 1, 0);
        this.vfx.spawnDamageText(this.player.x, this.player.y - 16, `HOÀN TẤT TÂN THỦ! +50G`, {
          color: "#ffe066",
          crit: true,
        });
        this.ui.onToast(
          "★ HOÀN TẤT HƯỚNG DẪN TÂN THỦ! Nhận thưởng +50 Vàng & +1 Dầu Phủ Quang Phổ! (Mở Cẩm Nang bằng [H])",
          "epic"
        );
      } else {
        this.ui.onToast("★ Đã hoàn thành lại chuỗi thực hành 6 bước!", "good");
      }
      this.saveGame(false);
    } else {
      sfx.playLootPickup(false);
      this.vfx.spawnDamageText(this.player.x, this.player.y - 14, `✓ BƯỚC ${this.tutorialStep}/6`, {
        color: "#44ee88",
      });
      if (this.inTutorialDojo) {
        this._setupTutorialDojoStage();
      }
    }
    this.ui.onHudUpdate();
  }

  setModal(modal: ModalId, payload?: unknown) {
    if (modal === "inventory" && !this.inTutorialDojo) {
      this._advanceTutorial("world_ui");
    }
    if (modal === "dialogue" && this.running && this.inv.gold < 25) {
      this.recordAchievementCounter("brokeShopVisits", 1);
    }
    if (modal !== "hero_profile") {
      this.inspectedPeerProfile = null;
    } else if (!payload || !(payload as { peer?: unknown }).peer) {
      this.inspectedPeerProfile = null;
    }
    if (modal === "forge") {
      const reqTab = (payload as { tab?: unknown } | undefined)?.tab;
      if (reqTab === "enhance" || reqTab === "craft" || reqTab === "random") {
        this.pendingForgeTab = reqTab;
      }
    } else {
      this.pendingForgeTab = null;
    }
    this.activeModal = modal;
    if (modal !== null) {
      this.keys.clear();
      this.mouseDown = false;
      this.player.charging = false;
      this.player.chargeTime = 0;
    }
    this.ui.onModalChange(modal, payload);
    this.ui.onHudUpdate();
  }

  uiToast(msg: string, tone: "info" | "good" | "warn" | "epic" = "info") {
    this.ui.onToast(msg, tone);
  }

  toggleModal(modal: Exclude<ModalId, null>, payload?: unknown) {
    if (modal === "tutorial") {
      if (this.activeModal === "tutorial") {
        sfx.playUiClick();
        this.closeTutorialModal();
      } else {
        sfx.playUiClick();
        this.tutorialReturnModal =
          this.activeModal === "pause" || this.activeModal === "class_select" || this.activeModal === "home"
            ? this.activeModal
            : null;
        this.setModal("tutorial", payload);
      }
      return;
    }
    if (modal === "coop") {
      if (this.activeModal === "coop") {
        sfx.playUiClick();
        this.closeCoopModal();
      } else {
        sfx.playUiClick();
        this.coopReturnModal =
          this.activeModal === "pause" || this.activeModal === "class_select" || this.activeModal === "home"
            ? this.activeModal
            : null;
        this.setModal("coop", payload);
      }
      return;
    }
    if (!this.running) return;
    if (this.activeModal === modal) {
      this.setModal(null);
    } else {
      sfx.playUiClick();
      this.setModal(modal, payload);
    }
  }

  openCoopFromTitle(prefillCode?: string, returnTo: ModalId = "home") {
    this.coopReturnModal = returnTo;
    this.setModal("coop", { code: prefillCode });
  }

  closeCoopModal() {
    if (!this.running || this.coopReturnModal === "home" || this.coopReturnModal === "class_select") {
      const target: ModalId = this.coopReturnModal === "class_select" ? "class_select" : "home";
      this.coopReturnModal = null;
      this.setModal(target, target === "class_select" ? { switching: false } : undefined);
      return;
    }
    const ret = this.coopReturnModal;
    this.coopReturnModal = null;
    this.setModal(ret);
  }

  // =========================================================================
  // PHASE 1: MOBILE SMART AUTO-AIM, TOUCH ACTIONS & FULLSCREEN LANDSCAPE
  // =========================================================================

  toggleSmartAutoAim(): boolean {
    this.player.smartAutoAim = !(this.player.smartAutoAim ?? true);
    this.ui.onHudUpdate();
    return this.player.smartAutoAim;
  }

  mobileReload(): boolean {
    if (!this.running || this.activeModal !== null || this.player.downed) return false;
    return this.combat.triggerRangerReload(this._makeCombatContext());
  }

  /** Finds best target angle within `maxRange` (Arena Totem -> Boss/Enemy -> Ore Node). */
  computeAutoAimAngle(maxRange?: number): number | null {
    const p = this.player;
    this.autoAimTargetUid = null;
    if (p.smartAutoAim === false) return null;

    const wpnInst = this.inv.getValidEquippedWeapon(p.classId);
    const wpnDef = wpnInst ? ITEMS[wpnInst.defId] : undefined;
    const rSpec = p.classId === "chroma_ranger" ? getRangerWeaponSpec(wpnDef) : null;
    const effectiveMaxRange =
      maxRange ?? (rSpec ? Math.min(460, Math.round(rSpec.range * (1 + (p.rangePct ?? 0) / 100))) : 172);
    const effectiveMaxRangeSq = effectiveMaxRange * effectiveMaxRange;

    // 1. Unlit Arena Chroma Totems within strike range
    let bestTotemD2 = 115 * 115;
    let bestTotem: { x: number; y: number } | null = null;
    for (let i = 0; i < this.spawner.arenaTotems.length; i++) {
      const t = this.spawner.arenaTotems[i]!;
      if (t.lit) continue;
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      if (Math.abs(dx) >= 115 || Math.abs(dy) >= 115) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestTotemD2) {
        bestTotemD2 = d2;
        bestTotem = t;
      }
    }
    if (bestTotem) return Math.atan2(bestTotem.y - p.y, bestTotem.x - p.x);

    // 2. Nearest living Enemy / Boss within effectiveMaxRange
    let bestEnemy: EnemyEntity | null = null;
    let bestEnemyScore = effectiveMaxRange;
    for (let i = 0; i < this.spawner.enemies.length; i++) {
      const e = this.spawner.enemies[i]!;
      if (e.hp <= 0) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (Math.abs(dx) > effectiveMaxRange || Math.abs(dy) > effectiveMaxRange) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 > effectiveMaxRangeSq) continue;
      const d = Math.sqrt(d2);
      const score = d - (e.isBoss ? 18 : 0);
      if (score < bestEnemyScore) {
        bestEnemyScore = score;
        bestEnemy = e;
      }
    }
    if (bestEnemy) {
      this.autoAimTargetUid = bestEnemy.uid;
      return Math.atan2(bestEnemy.y - p.y, bestEnemy.x - p.x);
    }

    // 3. Nearby Ore / Crystal node for effortless mobile mining
    let bestResD2 = 56 * 56;
    let bestRes: { x: number; y: number } | null = null;
    for (let i = 0; i < this.spawner.resources.length; i++) {
      const res = this.spawner.resources[i]!;
      if (!res.alive) continue;
      const dx = res.x - p.x;
      const dy = res.y - p.y;
      if (Math.abs(dx) >= 56 || Math.abs(dy) >= 56) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestResD2) {
        bestResD2 = d2;
        bestRes = res;
      }
    }
    return bestRes ? Math.atan2(bestRes.y - p.y, bestRes.x - p.x) : null;
  }

  getRequiredChargeSec(): number {
    const p = this.player;
    if (p.classId === "chroma_ranger") {
      if (p.quickChargeTimer > 0) return 0.24;
      const wpnInst = this.inv.getValidEquippedWeapon(p.classId);
      const wpnDef = wpnInst ? ITEMS[wpnInst.defId] : undefined;
      const rSpec = getRangerWeaponSpec(wpnDef);
      if (rSpec?.chargeMaxSec) {
        return Math.max(0.28, Math.min(0.48, rSpec.chargeMaxSec * 0.56));
      }
      return 0.38;
    }
    return p.quickChargeTimer > 0 ? 0.26 : 0.38;
  }

  private _canRangerCharge(): boolean {
    const p = this.player;
    if (p.classId !== "chroma_ranger") return true;
    if ((p.rangerReloadTimer ?? 0) > 0) return false;
    if ((p.rangerMaxAmmo ?? 0) > 0 && (p.rangerAmmo ?? 0) <= 0) return false;
    return true;
  }

  private _applySmartAim(manualAngle?: number) {
    const p = this.player;
    const chosen =
      manualAngle ??
      (p.smartAutoAim === false ? null : this.computeAutoAimAngle()) ??
      (this.touchMoveX * this.touchMoveX + this.touchMoveY * this.touchMoveY > 0.0225
        ? Math.atan2(this.touchMoveY, this.touchMoveX)
        : p.aimAngle);
    p.aimAngle = chosen;
    const cx = Math.cos(chosen);
    const sy = Math.sin(chosen);
    p.facing = cx < 0 ? -1 : 1;
    if (Math.abs(cx) >= Math.abs(sy)) {
      p.facingDir = cx < 0 ? "left" : "right";
    } else {
      p.facingDir = sy < 0 ? "up" : "down";
    }
  }

  mobileStartAttack(manualAngle?: number) {
    if (!this.running || this.activeModal !== null || this.player.downed) return;
    if (!this._checkTutorialActionGate("attack")) return;
    this._applySmartAim(manualAngle);
    const canCharge =
      this._canRangerCharge() &&
      (!this.inTutorialDojo || isTutorialActionUnlocked(this.tutorialStep, this.tutorialDojoSubPhase, "charge"));
    this.mouseDown = canCharge;
    this.player.chargeTime = 0;
    this.player.charging = canCharge;
    const prevAtkCd = this.player.atkCd;
    this.combat.performPrimaryAttack(this._makeCombatContext());
    if (!canCharge) {
      this.mouseDown = false;
      this.player.charging = false;
      this.player.chargeTime = 0;
    }
    if (this.player.atkCd > prevAtkCd) {
      this._broadcastHeroFx("slash");
      if (this.tutorialActive && BEGINNER_PRACTICE_STEPS[this.tutorialStep]?.id === "combo3") {
        this.tutorialComboHits += 1;
        if (this.tutorialComboHits >= 3 || this.player.quickChargeTimer > 0) {
          this._advanceTutorial("combo3");
        } else {
          this.ui.onHudUpdate();
        }
      }
    }
  }

  mobileUpdateAttackAim(angle: number) {
    if (this.player.downed) return;
    this.player.aimAngle = angle;
    const cx = Math.cos(angle);
    const sy = Math.sin(angle);
    this.player.facing = cx < 0 ? -1 : 1;
    this.player.facingDir =
      Math.abs(cx) >= Math.abs(sy) ? (cx < 0 ? "left" : "right") : sy < 0 ? "up" : "down";
  }

  mobileEndAttack() {
    this.mouseDown = false;
  }

  mobileDash() {
    if (!this.running || this.activeModal !== null || this.player.downed) return;
    if (!this._checkTutorialActionGate("dash")) return;
    const dx = Math.abs(this.touchMoveX) > 0.1 ? this.touchMoveX : Math.cos(this.player.aimAngle);
    const dy = Math.abs(this.touchMoveY) > 0.1 ? this.touchMoveY : Math.sin(this.player.aimAngle);
    const prevDash = this.player.dashing;
    this.combat.performDash(this._makeCombatContext(), dx, dy);
    if (this.player.dashing > prevDash) {
      this._broadcastHeroFx("dash");
      this._advanceTutorial("dash");
      this.recordAchievementCounter("dashesUsed", 1);
    }
  }

  getActiveSkillTargeting() {
    const p = this.player;
    if (!p) return getWeaponSkillTargeting(null);
    const wpn = this.inv.getValidEquippedWeapon(p.classId);
    const ws = this.inv.getActiveWeaponSkillDef(p.classId) ?? (wpn ? getWeaponSkillForItem(wpn.defId) : null);
    return getWeaponSkillTargeting(ws?.id ?? null);
  }

  updateMobileSkillAim(dxNorm: number, dyNorm: number, canceled = false) {
    if (!this.running || this.activeModal !== null || this.player.downed) {
      this.skillAimPreview.active = false;
      return;
    }
    if (!this._checkTutorialActionGate("skill_e")) {
      this.skillAimPreview.active = false;
      return;
    }
    const spec = this.getActiveSkillTargeting();
    const magSq = dxNorm * dxNorm + dyNorm * dyNorm;
    const mag = magSq >= 1 ? 1 : Math.sqrt(magSq);
    const ang = mag > 0.08 ? Math.atan2(dyNorm, dxNorm) : this.player.aimAngle;
    const dist = Math.max(24, spec.range * Math.max(0.28, mag));
    this.skillAimPreview = {
      active: true,
      angle: ang,
      targetX: this.player.x + Math.cos(ang) * dist,
      targetY: this.player.y + Math.sin(ang) * dist,
      canceled,
    };
    this.player.aimAngle = ang;
  }

  cancelMobileSkillAim() {
    this.skillAimPreview.active = false;
    this.skillAimPreview.canceled = false;
  }

  commitMobileSkillAim() {
    const preview = this.skillAimPreview;
    this.skillAimPreview = { active: false, angle: preview.angle, targetX: preview.targetX, targetY: preview.targetY, canceled: false };
    if (preview.canceled) return;
    if (preview.active) {
      this.mobileSkillE(preview.angle, preview.targetX, preview.targetY);
    } else {
      this.mobileSkillE();
    }
  }

  mobileSkillE(manualAngle?: number, targetX?: number, targetY?: number) {
    if (!this.running || this.activeModal !== null || this.player.downed) return;
    if (!this._checkTutorialActionGate("skill_e")) return;
    this._applySmartAim(manualAngle);
    const prevCd = this.player.skillCd;
    const prevRecast = this.player.skillRecastKind;
    const tgt =
      typeof targetX === "number" && typeof targetY === "number"
        ? { x: targetX, y: targetY }
        : undefined;
    this.combat.performSkillE(this._makeCombatContext(tgt));
    if (this.player.skillCd > prevCd || (prevRecast && !this.player.skillRecastKind)) {
      this._broadcastHeroFx("skill");
      this._advanceTutorial("skill_e");
    }
  }

  mobileUltQ(manualAngle?: number) {
    if (!this.running || this.activeModal !== null || this.player.downed) return;
    this._applySmartAim(manualAngle);
    const prevOd = this.player.overdrive;
    const tgt = {
      x: this.player.x + Math.cos(this.player.aimAngle) * 78,
      y: this.player.y + Math.sin(this.player.aimAngle) * 78,
    };
    this.combat.performUltimateQ(this._makeCombatContext(tgt));
    if (this.player.overdrive < prevOd) {
      this._broadcastHeroFx("ult");
    }
  }

  async toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
        const scr = screen as unknown as { orientation?: { lock?: (o: string) => Promise<void> } };
        await scr.orientation?.lock?.("landscape").catch(() => {});
      } else {
        await document.exitFullscreen?.();
      }
      this.ui.onHudUpdate();
    } catch {
      this.ui.onToast("Trên iPhone/iPad: bấm Chia sẻ ➔ Thêm vào MH chính để chơi Toàn màn hình!", "info");
    }
  }

  toggleCompactHud(force?: boolean): boolean {
    this.compactHud = typeof force === "boolean" ? force : !this.compactHud;
    if (typeof document !== "undefined" && document.body?.classList) {
      document.body.classList.toggle("hud-compact", this.compactHud);
    }
    this.ui.onHudUpdate();
    return this.compactHud;
  }

  // =========================================================================
  // PHASE 2: 2-4 PLAYER CO-OP MULTIPLAYER SESSION & STATE SYNCHRONIZATION
  // =========================================================================

  async hostCoopSession(opts?: { mode?: "webrtc" | "ws"; roomCode?: string; wsUrl?: string }): Promise<string> {
    this.remotePlayers.clear();
    this.lastCoopHostMapId = null;
    const code = await this.coop.hostRoom(opts);
    this.gateway.setCoopRoomCode(code);
    this.recordAchievementCounter("coopSessions", 1);
    if (this.profile.finisherFx !== "none") {
      this.triggerHonorBurst(`✨ ${this.coop.playerName}`);
    }
    this.ui.onToast(`🌟 Đã mở phòng Co-op [${code}]! Gửi mã cho bạn bè vào chung nhé!`, "epic");
    this.ui.onHudUpdate();
    return code;
  }

  async joinCoopSession(code: string, opts?: { mode?: "webrtc" | "ws"; wsUrl?: string }): Promise<string> {
    this.remotePlayers.clear();
    this.lastCoopHostMapId = null;
    const joined = await this.coop.joinRoom(code, opts);
    this.gateway.setCoopRoomCode(joined);
    this.recordAchievementCounter("coopSessions", 1);
    this.coop.send({
      type: "hello",
      player: this._buildLocalPlayerSnapshot(),
    });
    if (this.profile.finisherFx !== "none") {
      this.triggerHonorBurst(`✨ ${this.coop.playerName}`);
    }
    this.ui.onToast(`🚀 Đã kết nối vào phòng Co-op [${joined}]!`, "epic");
    this.ui.onHudUpdate();
    return joined;
  }

  private _isSameWorldInstance(otherMapId?: MapId): boolean {
    if (!otherMapId) return true;
    const otherWorldId = isExpansionMapId(otherMapId) ? otherMapId : null;
    return otherWorldId === this.world.mapId;
  }

  getSameMapPartySize(): number {
    if (!this.coop.isConnected) return 1;
    let count = 1;
    for (const rp of this.remotePlayers.values()) {
      if (this._isSameWorldInstance(rp.snap.mapId)) {
        count++;
      }
    }
    return Math.max(1, Math.min(4, count));
  }

  private _canCoopFollowOrTeleportToMap(
    targetMapId: MapId,
    strictPortalUnlock = false
  ): { ok: true } | { ok: false; reason: string } {
    if (!Object.prototype.hasOwnProperty.call(MAP_CATALOG, targetMapId)) {
      return { ok: false, reason: "Bản đồ không hợp lệ." };
    }
    if (!canEnterMap(targetMapId, this.player.level)) {
      return {
        ok: false,
        reason: getMapEntryWarning(targetMapId, this.player.level) ?? "Chưa đủ cấp để vào khu vực này.",
      };
    }
    if (targetMapId === "dungeon_sanctum") {
      const access = evaluatePortalAccess({
        portalId: PORTAL_UNLOCK_RULES.town_to_dungeon.portalId,
        playerLevel: this.player.level,
        gold: this.inv.gold,
        stats: {
          atk: this.player.atk,
          mag: this.player.mag,
          def: this.player.def,
          maxHp: this.player.maxHp,
        },
        unlockedPortalIds: this.unlockedPortalIds,
        defeatedBossIds: this.defeatedBossIds,
        getItemCount: (id) => this.inv.countItem(id),
      });
      if (!access.allowed) {
        return {
          ok: false,
          reason: `Cổng Thánh Điện chưa mở: ${access.missingReasons.slice(0, 3).join(" · ")}`,
        };
      }
    }
    if (strictPortalUnlock && targetMapId !== this.currentMapId) {
      const unlockedByPortal = Object.values(PORTAL_UNLOCK_RULES).some(
        (rule) => rule.toMapId === targetMapId && this.unlockedPortalIds.has(rule.portalId)
      );
      if (!this.discoveredMapIds.has(targetMapId) && !unlockedByPortal) {
        return {
          ok: false,
          reason: `Bạn chưa mở phong ấn cổng vào ${MAP_CATALOG[targetMapId].name}!`,
        };
      }
    }
    return { ok: true };
  }

  leaveCoopSession() {
    if (this.player.downed) this._respawnPlayerAfterDefeat();
    this.voiceChat.onRoomDisconnected();
    this.coopSharedLoot.clear();
    this.coopActivities.cancelActivity();
    this.coop.disconnect();
    this.gateway.setCoopRoomCode(null);
    this.remotePlayers.clear();
    this.reviveCooldowns.clear();
    this.lastCoopHostMapId = null;
    this.spawner.setCoopPartySize(1);
    this.ui.onToast("Đã rời phòng Co-op và quay về chế độ Đơn.", "info");
    this.ui.onHudUpdate();
  }

  broadcastGatewayPresenceNow() {
    if (!this.running || this.gateway.status !== "connected") return;
    this.gateway.sendPresence(this._buildLocalPlayerSnapshot(), this.currentMapId, true);
  }

  teleportToCoopPeer(peerId: string) {
    if (this.activeBossLock) {
      this.ui.onToast("🔒 Không thể dịch chuyển khi đang trong Lãnh Địa Phong Ấn Boss!", "warn");
      return;
    }
    const target = this.remotePlayers.get(peerId);
    if (!target) return;
    const targetMapId = target.snap.mapId ?? this.currentMapId;
    const gate = this._canCoopFollowOrTeleportToMap(targetMapId, true);
    if (!gate.ok) {
      sfx.playForgeFail();
      this.ui.onToast(`🔒 ${gate.reason}`, "warn");
      return;
    }
    if (targetMapId !== this.currentMapId) {
      const expMap = isExpansionMapId(targetMapId) ? EXPANSION_MAPS[targetMapId] : null;
      if (expMap) {
        this.openedChestsByMap.set(this.currentMapId, new Set(this.spawner.getOpenedChestIds()));
        this.world = new WorldMap(expMap.id);
        this.spawner.reset(
          Array.from(this.openedChestsByMap.get(targetMapId) ?? []),
          Array.from(this.colorSys.unlockedWaypoints),
          targetMapId,
          this.defeatedBossIds,
          this.dungeonChallengeTier
        );
      } else if (this.world.mapId) {
        this.world = new WorldMap();
        this.spawner.reset(
          Array.from(this.openedChestsByMap.get(targetMapId) ?? []),
          Array.from(this.colorSys.unlockedWaypoints),
          targetMapId,
          this.defeatedBossIds,
          this.dungeonChallengeTier
        );
      }
    }
    const spot = this._findSafeWalkableSpot(target.snap.x + 14, target.snap.y + 6, target.snap.x, target.snap.y);
    this.player.x = spot.x;
    this.player.y = spot.y;
    this._syncMapState(false);
    this._snapCamera();
    sfx.playWaypoint();
    this.vfx.spawnPooled("waypoint-pillar", { x: this.player.x, y: this.player.y });
    this.ui.onToast(`⚡ Đã dịch chuyển tới cạnh ${sanitizePlayerName(target.snap.name, DEFAULT_HERO_NAME)}!`, "good");
  }

  private _recordPingBeacon(
    playerId: string,
    name: string,
    x: number,
    y: number,
    text: string,
    pingKind: CoopPingKind = "gather",
    color?: string
  ) {
    const def = getCoopPingDef(pingKind);
    const cleanName = sanitizePlayerName(name, DEFAULT_HERO_NAME);
    const existingIdx = this.activePingBeacons.findIndex((b) => b.playerId === playerId);
    if (existingIdx >= 0) this.activePingBeacons.splice(existingIdx, 1);
    this.activePingBeacons.push({
      id: `ping_${playerId}_${Date.now()}`,
      playerId,
      name: cleanName,
      x,
      y,
      text: text || def.beaconText,
      pingKind,
      color: color || def.color,
      ttl: 6.0,
      maxTtl: 6.0,
    });
    if (this.activePingBeacons.length > 8) this.activePingBeacons.shift();
  }

  sendCoopPing(text?: string, pingKind: CoopPingKind = "gather") {
    const def = getCoopPingDef(pingKind);
    const finalText = (text && text.trim()) || def.beaconText;
    const px = Math.round(this.player.x);
    const py = Math.round(this.player.y);
    const senderName = (this.coop.isConnected ? this.coop.playerName : this.player.name) || DEFAULT_HERO_NAME;
    sfx.playCoopPing();
    this.vfx.spawnPooled("waypoint-pillar", { x: px, y: py });
    this._recordPingBeacon(this.coop.localId, senderName, px, py, finalText, pingKind, def.color);
    this.recordAchievementCounter("pingsSent", 1);
    if (this.coop.isConnected) {
      this.coop.send({
        type: "ping_beacon",
        playerId: this.coop.localId,
        name: senderName,
        x: px,
        y: py,
        text: finalText,
        pingKind,
        color: def.color,
      });
      this.ui.onToast(`${def.icon} Đã phát tín hiệu [${def.shortLabel}] cho tổ đội!`, "info");
    } else {
      this.ui.onToast(`${def.icon} Đã đánh dấu vị trí: ${finalText}`, "info");
    }
  }

  private _recordEmoteBubble(playerId: string, name: string, emoteId: CoopEmoteId) {
    const cleanName = sanitizePlayerName(name, DEFAULT_HERO_NAME);
    const existingIdx = this.activeEmoteBubbles.findIndex((b) => b.playerId === playerId);
    if (existingIdx >= 0) this.activeEmoteBubbles.splice(existingIdx, 1);
    this.activeEmoteBubbles.push({
      playerId,
      name: cleanName,
      emoteId,
      ttl: 3.6,
      maxTtl: 3.6,
    });
  }

  sendCoopEmote(emoteId: CoopEmoteId) {
    const def = getCoopEmoteDef(emoteId);
    const senderName = (this.coop.isConnected ? this.coop.playerName : this.player.name) || DEFAULT_HERO_NAME;
    sfx.playUiClick();
    this._recordEmoteBubble(this.coop.localId, senderName, def.id);
    this.recordAchievementCounter("emotesSent", 1);
    if (this.coop.isConnected) {
      this.coop.send({
        type: "emote",
        playerId: this.coop.localId,
        name: senderName,
        emoteId: def.id,
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
      });
      this.ui.onPartyChat?.({
        type: "chat_message",
        channel: "party",
        senderName,
        text: def.bubbleText,
        sentAt: Date.now(),
      });
    }
  }

  cycleQuickEmote() {
    const picked = COOP_EMOTES[this.quickEmoteCycleIdx % COOP_EMOTES.length]!;
    this.quickEmoteCycleIdx = (this.quickEmoteCycleIdx + 1) % COOP_EMOTES.length;
    this.sendCoopEmote(picked.id);
  }

  shareBagItemToCoop(
    uid: string,
    shareQty = 1
  ): { ok: boolean; reason?: string; parcel?: SharedCoopParcelSnapshot } {
    const idx = this.inv.bag.findIndex((b) => b.uid === uid);
    if (idx < 0) return { ok: false, reason: "Không tìm thấy vật phẩm trong túi đồ." };
    const bagItem = this.inv.bag[idx]!;
    const def = ITEMS[bagItem.defId];
    if (!def || !isShareableCoopItem(def)) {
      return { ok: false, reason: "Vật phẩm sự kiện/khóa đặc biệt không thể thả chia sẻ." };
    }
    const qty =
      def.category !== "equipment"
        ? Math.max(1, Math.min(bagItem.qty, Math.floor(shareQty || 1)))
        : 1;
    const sharedInstance: ItemInstance = {
      ...structuredClone(bagItem),
      uid: `shr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      qty,
    };
    if (bagItem.qty > qty) {
      bagItem.qty -= qty;
    } else {
      this.inv.bag.splice(idx, 1);
    }

    const dropDist = 20;
    const rawX = this.player.x + Math.cos(this.player.aimAngle || 0) * dropDist;
    const rawY = this.player.y + Math.sin(this.player.aimAngle || 0) * dropDist;
    const spot = this._findSafeWalkableSpot(rawX, rawY, this.player.x, this.player.y);
    const senderName = (this.coop.isConnected ? this.coop.playerName : this.player.name) || DEFAULT_HERO_NAME;
    const parcel: SharedCoopParcelSnapshot = {
      parcelId: `pcl_${this.coop.localId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      senderId: this.coop.localId,
      senderName,
      mapId: this.currentMapId,
      x: Math.round(spot.x),
      y: Math.round(spot.y),
      item: sharedInstance,
      createdAt: Date.now(),
    };

    if (!this.coop.isConnected || this.coop.isHost) {
      this.coopSharedLoot.hostAddParcel(parcel);
      if (this.coop.isConnected) {
        this.coop.send({
          type: "coop_share_sync",
          parcels: this.coopSharedLoot.getAllParcels(),
        });
      }
    } else {
      this.coop.send({
        type: "coop_share_drop",
        parcel,
      });
    }

    this.recordAchievementCounter("sharedLootDrops", 1, false);
    this.saveGame(false);
    this.vfx.spawnPooled("collect-burst", { x: parcel.x, y: parcel.y });
    this.sendCoopPing(`🎁 ${def.name}${qty > 1 ? ` x${qty}` : ""}`, "loot");
    this.ui.onHudUpdate();
    return { ok: true, parcel };
  }

  private _canFitSharedItem(inst: ItemInstance): boolean {
    const def = ITEMS[inst.defId];
    if (!def) return false;
    if (def.category !== "equipment" && this.inv.bag.some((b) => b.defId === inst.defId)) {
      return true;
    }
    return this.inv.bag.length < this.inv.bagCapacity;
  }

  private _awardSharedParcelLocally(item: ItemInstance, senderName: string) {
    const def = ITEMS[item.defId];
    if (!def) return;
    if (!this.inv.addExistingInstance(item)) {
      this.inv.stash.push(structuredClone(item));
      this.ui.onToast(
        `🎁 Nhận ${def.name} từ ${senderName} (Túi đầy → đã cất an toàn vào Rương Cá Nhân)!`,
        "epic"
      );
    } else {
      this.ui.onToast(
        `🎁 Đã nhận ${def.name}${item.qty > 1 ? ` x${item.qty}` : ""}${item.enhanceLevel > 0 ? ` +${item.enhanceLevel}` : ""} từ ${senderName}!`,
        "good"
      );
    }
    sfx.playChestOpen();
    this.vfx.spawnPooled("collect-burst-legendary", { x: this.player.x, y: this.player.y - 6 });
    this.saveGame(false);
    this.ui.onHudUpdate();
  }

  tryClaimNearestSharedParcel(manualInteract = false): boolean {
    const parcels = this.coopSharedLoot.getParcelsForMap(this.currentMapId);
    if (parcels.length === 0) return false;
    const maxRange = manualInteract ? 44 : 20;
    const now = Date.now();
    let best: SharedCoopParcelSnapshot | null = null;
    let bestD2 = maxRange * maxRange;
    const px = this.player.x;
    const py = this.player.y;
    for (let i = 0; i < parcels.length; i++) {
      const p = parcels[i]!;
      if (!manualInteract && p.senderId === this.coop.localId) continue;
      if (p.senderId === this.coop.localId && now - p.createdAt < 1_400) continue;
      const dx = px - p.x;
      const dy = py - p.y;
      if (Math.abs(dx) > maxRange || Math.abs(dy) > maxRange) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = p;
      }
    }
    if (!best) return false;
    if (!this._canFitSharedItem(best.item)) {
      if (manualInteract) {
        sfx.playForgeFail();
        this.ui.onToast("🎒 Túi đồ đang đầy — hãy dọn 1 ô trống để nhặt quà đồng đội!", "warn");
      }
      return false;
    }

    const myName = (this.coop.isConnected ? this.coop.playerName : this.player.name) || DEFAULT_HERO_NAME;
    if (!this.coop.isConnected || this.coop.isHost) {
      const won = this.coopSharedLoot.hostClaimParcel(best.parcelId, this.coop.localId, now);
      if (!won) return false;
      this._awardSharedParcelLocally(won.item, won.senderName);
      if (this.coop.isConnected) {
        const itemDef = ITEMS[won.item.defId];
        this.coop.send({
          type: "coop_share_sync",
          parcels: this.coopSharedLoot.getAllParcels(),
          lastClaimNotice: {
            parcelId: won.parcelId,
            winnerName: myName,
            senderName: won.senderName,
            itemName: itemDef?.name ?? won.item.defId,
          },
        });
      }
      return true;
    }

    if (now - this.lastParcelClaimReqAt < 320) return false;
    this.lastParcelClaimReqAt = now;
    this.coop.send({
      type: "coop_share_claim_req",
      parcelId: best.parcelId,
      claimerId: this.coop.localId,
      claimerName: myName,
    });
    return true;
  }

  private _collectCoopHeroActors(): CoopHeroActor[] {
    const wpn = this.inv.getValidEquippedWeapon(this.player.classId);
    const actors = this._coopActorsScratch;
    actors.length = 0;

    let localSlot = this._coopActorsPool[0];
    const localName = (this.coop.isConnected ? this.coop.playerName : this.player.name) || DEFAULT_HERO_NAME;
    if (!localSlot) {
      localSlot = {
        id: this.coop.localId,
        name: localName,
        x: this.player.x,
        y: this.player.y,
        hp: this.player.hp,
        downed: this.player.downed,
        mapId: this.currentMapId,
        element: wpn?.infusedElement ?? null,
      };
      this._coopActorsPool.push(localSlot);
    } else {
      localSlot.id = this.coop.localId;
      localSlot.name = localName;
      localSlot.x = this.player.x;
      localSlot.y = this.player.y;
      localSlot.hp = this.player.hp;
      localSlot.downed = this.player.downed;
      localSlot.mapId = this.currentMapId;
      localSlot.element = wpn?.infusedElement ?? null;
    }
    actors.push(localSlot);

    let idx = 1;
    for (const rp of this.remotePlayers.values()) {
      let slot = this._coopActorsPool[idx];
      if (!slot) {
        slot = {
          id: rp.snap.id,
          name: rp.snap.name,
          x: rp.snap.x,
          y: rp.snap.y,
          hp: rp.snap.hp,
          downed: rp.snap.downed,
          mapId: rp.snap.mapId ?? this.currentMapId,
          element: rp.snap.equip.weapon?.inf ?? null,
        };
        this._coopActorsPool.push(slot);
      } else {
        slot.id = rp.snap.id;
        slot.name = rp.snap.name;
        slot.x = rp.snap.x;
        slot.y = rp.snap.y;
        slot.hp = rp.snap.hp;
        slot.downed = rp.snap.downed;
        slot.mapId = rp.snap.mapId ?? this.currentMapId;
        slot.element = rp.snap.equip.weapon?.inf ?? null;
      }
      actors.push(slot);
      idx++;
    }
    return actors;
  }

  startCoopActivity(kind: CoopActivityKind): boolean {
    if (this.activeBossLock) {
      this.ui.onToast("🔒 Không thể mở Thử Thách Tổ Đội khi đang đánh Boss!", "warn");
      return false;
    }
    if (this.world.isInSafeTown(this.player.x, this.player.y)) {
      this.ui.onToast("🛡 Không thể mở Thử Thách Tổ Đội trong Thị Trấn An Toàn — hãy ra ngoài bãi quái!", "warn");
      return false;
    }
    if (this.coop.isConnected && !this.coop.isHost) {
      this.coop.send({
        type: "coop_activity_action",
        playerId: this.coop.localId,
        playerName: this.coop.playerName,
        action: { kind: "start", activityKind: kind },
      });
      this.ui.onToast("📡 Đã gửi yêu cầu mở Thử Thách Co-op tới Chủ Phòng!", "info");
      return true;
    }
    const partySize = Math.max(1, this.getSameMapPartySize());
    const safeOrigin = findSafeCoopActivityOrigin(
      kind,
      this.player.x + 28,
      this.player.y,
      partySize,
      this.world,
      false
    );
    if (!safeOrigin) {
      this.ui.onToast(
        "⚠ Khu vực xung quanh vướng tường hoặc vật cản — hãy ra bãi đất thoáng hơn!",
        "warn"
      );
      return false;
    }
    const st = this.coopActivities.startActivity(
      kind,
      this.currentMapId,
      Math.round(safeOrigin.x),
      Math.round(safeOrigin.y),
      partySize,
      this.world
    );
    sfx.playWaypoint();
    this.vfx.spawnPooled("waypoint-pillar", { x: st.originX, y: st.originY });
    this.ui.onToast(`✦ Đã mở ${st.title} (Độ khó ${partySize} Người)!`, "epic");
    if (this.coop.isConnected && this.coop.isHost) {
      this.coop.send({ type: "coop_activity_state", state: st });
    }
    this.ui.onHudUpdate();
    return true;
  }

  cancelCoopActivity() {
    if (this.coop.isConnected && !this.coop.isHost) {
      this.coop.send({
        type: "coop_activity_action",
        playerId: this.coop.localId,
        playerName: this.coop.playerName,
        action: { kind: "cancel" },
      });
      return;
    }
    this.coopActivities.cancelActivity();
    if (this.coop.isConnected && this.coop.isHost) {
      this.coop.send({ type: "coop_activity_state", state: null });
    }
    this.ui.onToast("Đã đóng Thử Thách Tổ Đội.", "info");
    this.ui.onHudUpdate();
  }

  private _awardCoopActivityCompletion(
    title: string,
    partySize: number,
    gold: number,
    xp: number,
    bonusItemDefIds: string[]
  ) {
    this.inv.gold += gold;
    this.gainXp(xp);
    for (const defId of bonusItemDefIds) {
      if (!this.inv.addItem(defId, 1, 0)) {
        this.inv.stash.push(createItemInstance(defId, 1, 0));
      }
    }
    this.recordAchievementCounter("coopActivitiesCleared", 1, false);
    this.evaluateAchievements(false);
    sfx.playHiddenUnlock();
    this.vfx.spawnPooled("collect-burst-legendary", { x: this.player.x, y: this.player.y - 8 });
    this.saveGame(false);
    this.ui.onToast(
      `🏆 HOÀN THÀNH ${title} (${partySize}P)! Nhận +${gold}G, +${xp} XP & Quà Tổ Đội!`,
      "epic"
    );
    this.ui.onHudUpdate();
  }

  private _broadcastHeroFx(kind: "slash" | "charge" | "skill" | "ult" | "dash") {
    if (!this.coop.isConnected) return;
    const cid = this.player.classId;
    const dashPreset =
      cid === "chroma_mage"
        ? "dash-mage"
        : cid === "bit_rogue"
          ? "dash-rogue"
          : cid === "pixel_tinker"
            ? "dash-tinker"
            : cid === "chroma_ranger"
              ? "dash-ranger"
              : "dash-knight";
    const skillPreset =
      cid === "chroma_mage"
        ? "arcane-burst"
        : cid === "bit_rogue"
          ? "bleed-slash"
          : cid === "pixel_tinker"
            ? "emp-blast"
            : cid === "chroma_ranger"
              ? "ranger-shot"
              : "shield-slam";
    const preset =
      kind === "ult"
        ? "collect-burst-legendary"
        : kind === "charge"
          ? "crit-gold"
          : kind === "skill"
            ? skillPreset
            : kind === "dash"
              ? dashPreset
              : "hit-gold";
    const fxAngle =
      kind === "dash" && (this.player.dashVx !== 0 || this.player.dashVy !== 0)
        ? Math.atan2(this.player.dashVy, this.player.dashVx)
        : this.player.aimAngle;
    const wpn = this.inv.getValidEquippedWeapon(this.player.classId);
    this.coop.send({
      type: "hero_fx",
      playerId: this.coop.localId,
      preset,
      x: Math.round(
        kind === "dash" ? this.player.x : this.player.x + Math.cos(fxAngle) * 14
      ),
      y: Math.round(
        kind === "dash" ? this.player.y - 9 : this.player.y - 6 + Math.sin(fxAngle) * 14
      ),
      angle: fxAngle,
      sfxKind: kind,
      classId: this.player.classId,
      element: wpn?.infusedElement,
    });
  }

  private _buildLocalPlayerSnapshot(): PlayerNetSnapshot {
    const p = this.player;
    const isMoving =
      this.touchMoveX * this.touchMoveX + this.touchMoveY * this.touchMoveY > 0.01 ||
      this.keys.has("KeyW") ||
      this.keys.has("KeyS") ||
      this.keys.has("KeyA") ||
      this.keys.has("KeyD") ||
      this.keys.has("ArrowUp") ||
      this.keys.has("ArrowDown") ||
      this.keys.has("ArrowLeft") ||
      this.keys.has("ArrowRight");
    const animState = this._resolveHeroAnimState(p, isMoving);
    const reqCharge = this.getRequiredChargeSec();
    const equip = {} as Record<EquipSlot, CompactEquipSlot | null>;
    for (let i = 0; i < EQUIP_SLOTS.length; i++) {
      const slot = EQUIP_SLOTS[i]!;
      const it =
        slot === "weapon"
          ? this.inv.getValidEquippedWeapon(p.classId)
          : this.inv.equipment[slot];
      equip[slot] = it
        ? { defId: it.defId, enh: it.enhanceLevel, inf: it.infusedElement }
        : null;
    }

    let bossActive = this.activeBossLock !== null;
    let inCombat = bossActive || this.activeTrial !== null;
    const enemies = this.spawner.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]!;
      if (e.hp <= 0 || e.state !== "aggro") continue;
      inCombat = true;
      if (e.isBoss) {
        bossActive = true;
        break;
      }
    }

    const wpnInst = this.inv.getValidEquippedWeapon(p.classId);
    const wpnDef = wpnInst ? ITEMS[wpnInst.defId] : undefined;
    const weaponTier = wpnDef ? getItemTier(wpnDef) : 1;
    let turrets: TurretNetSnapshot[] | undefined;
    if (this.turrets.length > 0) {
      const n = Math.min(6, this.turrets.length);
      turrets = new Array<TurretNetSnapshot>(n);
      for (let i = 0; i < n; i++) {
        const t = this.turrets[i]!;
        turrets[i] = {
          uid: t.uid,
          x: Math.round(t.x * 10) / 10,
          y: Math.round(t.y * 10) / 10,
          age: Math.round((t.maxLife - t.life) * 100) / 100,
          maxLife: t.maxLife,
        };
      }
    }

    return {
      id: this.coop.localId,
      ...(this.activeAccountId ? { accountId: this.activeAccountId } : {}),
      name: this.coop.playerName,
      isHost: this.coop.isHost,
      classId: p.classId,
      gender: p.gender ?? this.pendingGender,
      level: p.level,
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      facing: p.facing < 0 ? -1 : 1,
      facingDir: p.facingDir,
      aimAngle: Math.round(p.aimAngle * 100) / 100,
      downed: p.downed === true,
      mapId: this.currentMapId,
      ...(inCombat ? { inCombat: true } : {}),
      ...(bossActive ? { bossActive: true } : {}),
      ...(this.currentGuildTag ? { guildTag: this.currentGuildTag } : {}),
      title: this.selectedTitle,
      aura: this.selectedAura,
      ...(this.profile.avatarId !== "auto" ? { avatarId: this.profile.avatarId } : {}),
      ...(this.profile.tagname ? { tagname: this.profile.tagname } : {}),
      ...(this.profile.aboutMe ? { aboutMe: this.profile.aboutMe } : {}),
      ...(this.profile.bannerId !== "theme_bronze" ? { bannerId: this.profile.bannerId } : {}),
      ...(this.profile.nameplateFx !== "classic" ? { nameplateFx: this.profile.nameplateFx } : {}),
      ...(this.profile.trailFx !== "none" ? { trailFx: this.profile.trailFx } : {}),
      ...(this.profile.finisherFx !== "none" ? { finisherFx: this.profile.finisherFx } : {}),
      ...(this.profile.pinnedAchievements.length > 0 ? { pinnedAchievements: [...this.profile.pinnedAchievements] } : {}),
      honorPoints: this.getHonorPoints(),
      animState,
      attackKind: p.stormTime > 0 && p.attackAnimTime <= 0 ? "storm" : p.attackAnimKind,
      attackProgress:
        p.stormTime > 0 && p.attackAnimTime <= 0
          ? (this.time * 2.2) % 1
          : Math.min(1, Math.max(0, 1 - p.attackAnimTime / Math.max(0.05, p.attackAnimDuration))),
      ...(p.activeComboStep ? { comboStep: p.activeComboStep } : {}),
      ...(p.skillRecastAnim ? { skillRecast: true } : {}),
      ...(p.sprinting ? { sprinting: true } : {}),
      ...(p.strafeDir ? { strafeDir: p.strafeDir } : {}),
      ...((p.turnFlashTime ?? 0) > 0 ? { turnFlash: true } : {}),
      ...((p.chromaticHuntTime ?? 0) > 0 ? { huntActive: true } : {}),
      ...(p.attackAnimElement ? { attackElement: p.attackAnimElement } : {}),
      shieldGuard: p.shieldTime > 0,
      aegisActive: p.aegisTime > 0 || p.shieldTime > 0,
      buffActive: p.atkBuffTime > 0 || (p.chromaticHuntTime ?? 0) > 0,
      chargePct: p.charging ? Math.min(1, p.chargeTime / reqCharge) : 0,
      walkTime: Math.round(p.walkTime * 100) / 100,
      atk: p.atk,
      elementBonus: p.elementBonus,
      weaponTier,
      droneActive: p.droneTime > 0,
      cloneActive: p.cloneTime > 0,
      ...(turrets ? { turrets } : {}),
      equip,
    };
  }

  private _resolveHeroAnimState(p: PlayerEntity, isMoving: boolean): HeroAnimState {
    if (p.downed) return "idle";
    if (p.attackAnimTime > 0) return p.attackAnimState ?? "attack";
    if (p.stormTime > 0) return "attack";
    if (p.dashing > 0) return "dash";
    if (p.charging && p.chargeTime > 0.12) return "charge";
    return isMoving ? "run" : "idle";
  }

  private _buildEnemySnapshots(fullSync = false): EnemyNetSnapshot[] {
    const out: EnemyNetSnapshot[] = [];
    const px = this.player.x;
    const py = this.player.y;
    const enemies = this.spawner.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]!;
      if (e.hp <= 0) continue;
      let relevant =
        fullSync || e.isBoss || e.state !== "patrol" || e.hp < e.maxHp || e.element !== null;
      if (!relevant) {
        const dx = e.x - px;
        const dy = e.y - py;
        if (Math.abs(dx) <= 560 && Math.abs(dy) <= 560 && dx * dx + dy * dy <= 313600) {
          relevant = true;
        } else {
          for (const rp of this.remotePlayers.values()) {
            if (!this._isSameWorldInstance(rp.snap.mapId)) continue;
            const rdx = e.x - rp.snap.x;
            const rdy = e.y - rp.snap.y;
            if (Math.abs(rdx) <= 560 && Math.abs(rdy) <= 560 && rdx * rdx + rdy * rdy <= 313600) {
              relevant = true;
              break;
            }
          }
        }
      }
      if (!relevant) continue;

      out.push({
        uid: e.uid,
        defId: e.defId,
        campId: e.campId,
        biome: e.biome,
        x: Math.round(e.x * 10) / 10,
        y: Math.round(e.y * 10) / 10,
        homeX: Math.round(e.homeX),
        homeY: Math.round(e.homeY),
        hp: Math.ceil(e.hp),
        maxHp: e.maxHp,
        atk: e.atk,
        def: e.def,
        bleachShield: Math.ceil(e.bleachShield),
        maxBleachShield: e.maxBleachShield,
        facing: e.facing < 0 ? -1 : 1,
        facingDir: e.facingDir,
        state: e.state,
        phase: e.phase,
        element: e.element,
        stunTime: Math.round(e.stunTime * 10) / 10,
        vulnTime: Math.round(e.vulnTime * 10) / 10,
        rootTime: Math.round(e.rootTime * 10) / 10,
        disruptTime: Math.round(e.disruptTime * 10) / 10,
        enrageBuffTime: Math.round(e.enrageBuffTime * 10) / 10,
        totemChannelTimer: Math.round(e.totemChannelTimer * 10) / 10,
        animKind: e.animKind,
        animTime: Math.round(e.animTime * 100) / 100,
        animDuration: e.animDuration,
        animAngle: Math.round(e.animAngle * 100) / 100,
        dashTime: Math.round(e.dashTime * 100) / 100,
        dashVx: Math.round(e.dashVx),
        dashVy: Math.round(e.dashVy),
        guardTime: Math.round(e.guardTime * 10) / 10,
        walkTime: Math.round(e.walkTime * 10) / 10,
        counterWindupTime: Math.round((e.counterWindupTime ?? 0) * 100) / 100,
        counterAngle: Math.round((e.counterAngle ?? 0) * 100) / 100,
        ...(e.weakPointActive ? { weakPointActive: true } : {}),
        ...(e.weakPointAngle !== undefined ? { weakPointAngle: Math.round(e.weakPointAngle * 100) / 100 } : {}),
      });
    }
    return out;
  }

  private _buildEnemyProjectileSnapshots(): EnemyProjectileNetSnapshot[] {
    const out: EnemyProjectileNetSnapshot[] = [];
    for (const pr of this.projectiles) {
      if (pr.owner !== "enemy") continue;
      out.push({
        uid: pr.uid,
        x: Math.round(pr.x * 10) / 10,
        y: Math.round(pr.y * 10) / 10,
        vx: Math.round(pr.vx),
        vy: Math.round(pr.vy),
        angle: Math.round(pr.angle * 100) / 100,
        radius: pr.radius,
        damage: pr.damage,
        life: Math.round(pr.life * 100) / 100,
        maxLife: pr.maxLife,
        preset: pr.preset,
        ...(pr.element ? { element: pr.element } : {}),
        ...(pr.spawnHazardOnHit ? { spawnHazardOnHit: pr.spawnHazardOnHit } : {}),
        ...(pr.hazardDamage !== undefined ? { hazardDamage: pr.hazardDamage } : {}),
      });
      if (out.length >= 48) break;
    }
    return out;
  }

  private _buildHazardSnapshots(): HazardNetSnapshot[] {
    const out: HazardNetSnapshot[] = [];
    for (const h of this.hazards) {
      if (h.owner !== "enemy") continue;
      out.push({
        uid: h.uid,
        owner: h.owner,
        kind: h.kind,
        x: Math.round(h.x * 10) / 10,
        y: Math.round(h.y * 10) / 10,
        radius: h.radius,
        delay: h.delay,
        age: Math.round(h.age * 100) / 100,
        maxLife: h.maxLife,
        tickTimer: Math.round(h.tickTimer * 100) / 100,
        damage: h.damage,
        ...(h.angle !== undefined ? { angle: Math.round(h.angle * 100) / 100 } : {}),
        ...(h.vfxPreset ? { vfxPreset: h.vfxPreset } : {}),
        ...(h.liveVfx ? { liveVfx: h.liveVfx } : {}),
        ...(h.knockback !== undefined ? { knockback: h.knockback } : {}),
        triggered: h.triggered,
      });
      if (out.length >= 48) break;
    }
    return out;
  }

  private _sendWelcomeSnapshot(targetId?: string) {
    if (!this.coop.isHost) return;
    const allPlayers: PlayerNetSnapshot[] = [
      this._buildLocalPlayerSnapshot(),
      ...Array.from(this.remotePlayers.values()).map((r) => r.snap),
    ];
    this.coop.send(
      {
        type: "welcome",
        hostId: this.coop.localId,
        roomCode: this.coop.roomCode,
        mapId: this.currentMapId,
        waypoints: Array.from(this.colorSys.unlockedWaypoints),
        openedChests: this.spawner.getOpenedChestIds(),
        players: allPlayers,
        enemies: this._buildEnemySnapshots(true),
        totems: this.spawner.arenaTotems.map((t) => ({
          uid: t.uid,
          element: t.element,
          x: t.x,
          y: t.y,
          lit: t.lit,
        })),
        bossLock: this.activeBossLock,
      },
      targetId
    );
    const parcels = this.coopSharedLoot.getAllParcels();
    if (parcels.length > 0) {
      this.coop.send({ type: "coop_share_sync", parcels }, targetId);
    }
    if (this.coopActivities.state) {
      this.coop.send({ type: "coop_activity_state", state: this.coopActivities.state }, targetId);
    }
    if (this.voiceChat.joined) {
      this.voiceChat.broadcastLocalVoiceState();
    }
  }

  private _findSafeWalkableSpot(
    prefX: number,
    prefY: number,
    fallbackX: number,
    fallbackY: number
  ): { x: number; y: number } {
    const r = this.player?.radius ?? 5.5;
    const isOk = (cx: number, cy: number) =>
      Number.isFinite(cx) &&
      Number.isFinite(cy) &&
      cx >= 24 &&
      cy >= 24 &&
      cx <= WORLD_W - 24 &&
      cy <= WORLD_H - 24 &&
      !this.world.isBlocked(cx, cy, r);
    const candidates: [number, number][] = [
      [prefX + 16, prefY + 4],
      [prefX - 16, prefY + 4],
      [prefX, prefY + 16],
      [prefX, prefY - 16],
      [prefX, prefY],
      [fallbackX, fallbackY],
      [fallbackX + 16, fallbackY],
      [fallbackX - 16, fallbackY],
      [fallbackX, fallbackY + 16],
      [fallbackX, fallbackY - 16],
    ];
    for (const [cx, cy] of candidates) {
      if (isOk(cx, cy)) return { x: cx, y: cy };
    }
    return { x: fallbackX, y: fallbackY };
  }

  private _syncCoopGuestMap(
    hostMapId?: MapId,
    targetX?: number,
    targetY?: number,
    fromWelcome = false
  ): boolean {
    if (!this.coop.isConnected || this.coop.isHost || this._coopMapTransitioning) return false;
    if (!hostMapId || !Object.prototype.hasOwnProperty.call(MAP_CATALOG, hostMapId)) return false;
    if (hostMapId === this.currentMapId) {
      this.lastCoopHostMapId = hostMapId;
      return false;
    }
    const targetWorldId: ExpansionMapId | null = isExpansionMapId(hostMapId) ? hostMapId : null;
    if (this.world.mapId === targetWorldId) {
      if (this.world.mapId !== null || targetWorldId !== null) return false;
      const hostChangedBiome = this.lastCoopHostMapId !== hostMapId;
      if (!fromWelcome && !hostChangedBiome) return false;
      const hasCoords =
        targetX !== undefined &&
        targetY !== undefined &&
        Number.isFinite(targetX) &&
        Number.isFinite(targetY);
      if (!fromWelcome && !hasCoords) return false;
      if (!fromWelcome && hasCoords) {
        const dx = targetX! - this.player.x;
        const dy = targetY! - this.player.y;
        if (dx * dx + dy * dy <= 48400) return false;
      }

      const gate = this._canCoopFollowOrTeleportToMap(hostMapId, false);
      if (!gate.ok) {
        if (this.time - this.lastCoopMapLockWarn > 5.0) {
          this.lastCoopMapLockWarn = this.time;
          this.ui.onToast(`🔒 Chưa thể theo Host sang ${MAP_CATALOG[hostMapId].name}: ${gate.reason}`, "warn");
        }
        return false;
      }

      this.lastCoopHostMapId = hostMapId;
      const wp = WAYPOINTS.find((w) => w.biome === hostMapId) ?? WAYPOINTS[0];
      const fallbackX = wp.tx * TILE_SIZE + 8;
      const fallbackY = (wp.ty + 1) * TILE_SIZE + 8;
      const shouldUseTarget =
        hasCoords && (hostMapId === "town" || !this.world.isInSafeTown(targetX!, targetY!));
      const prefX = shouldUseTarget ? targetX! : fallbackX;
      const prefY = shouldUseTarget ? targetY! : fallbackY;
      const spot = this._findSafeWalkableSpot(prefX, prefY, fallbackX, fallbackY);
      this.player.x = spot.x;
      this.player.y = spot.y;
      this.player.dashing = 0;
      this.player.respawnWaypointId = wp.id;
      this._syncMapState(false);
      this._snapCamera();
      if (this.gateway.status === "connected") {
        this.gateway.sendPresence(this._buildLocalPlayerSnapshot(), this.currentMapId);
      }
      this.ui.onHudUpdate();
      return false;
    }

    const gate = this._canCoopFollowOrTeleportToMap(hostMapId, false);
    if (!gate.ok) {
      if (this.time - this.lastCoopMapLockWarn > 5.0) {
        this.lastCoopMapLockWarn = this.time;
        this.ui.onToast(`🔒 Chưa thể theo Host sang ${MAP_CATALOG[hostMapId].name}: ${gate.reason}`, "warn");
      }
      return false;
    }

    this._coopMapTransitioning = true;
    try {
      this.lastCoopHostMapId = hostMapId;
      this.openedChestsByMap.set(this.currentMapId, new Set(this.spawner.getOpenedChestIds()));

      let mapSpawnX: number;
      let mapSpawnY: number;
      let respawnWpId: string;
      if (targetWorldId) {
        const expMap = EXPANSION_MAPS[targetWorldId];
        const unlocked = this.unlockedMapWaypointsByMap.get(targetWorldId) ?? new Set<string>();
        unlocked.add(expMap.respawnWaypointId);
        this.unlockedMapWaypointsByMap.set(targetWorldId, unlocked);
        this.world = new WorldMap(targetWorldId);
        mapSpawnX = expMap.spawnPoint.tx * TILE_SIZE + 8;
        mapSpawnY = expMap.spawnPoint.ty * TILE_SIZE + 8;
        respawnWpId = expMap.respawnWaypointId;
      } else {
        this.world = new WorldMap();
        const wp = WAYPOINTS.find((w) => w.biome === hostMapId) ?? WAYPOINTS[0];
        mapSpawnX = wp.tx * TILE_SIZE + 8;
        mapSpawnY = (wp.ty + 1) * TILE_SIZE + 8;
        respawnWpId = wp.id;
      }

      this.spawner.reset(
        Array.from(this.openedChestsByMap.get(hostMapId) ?? []),
        Array.from(this.colorSys.unlockedWaypoints),
        hostMapId,
        this.defeatedBossIds,
        this.dungeonChallengeTier
      );
      this.projectiles.length = 0;
      this.hazards.length = 0;
    this.dashEchoes.length = 0;
      this.activeBossLock = null;
      this.player.dashing = 0;
      this.player.respawnWaypointId = respawnWpId;

      const hasValidTarget =
        targetX !== undefined &&
        targetY !== undefined &&
        Number.isFinite(targetX) &&
        Number.isFinite(targetY);
      const shouldUseTarget =
        hasValidTarget &&
        (!targetWorldId ? hostMapId === "town" || !this.world.isInSafeTown(targetX, targetY) : true);
      const prefX = shouldUseTarget ? targetX! : mapSpawnX;
      const prefY = shouldUseTarget ? targetY! : mapSpawnY;
      const spot = this._findSafeWalkableSpot(prefX, prefY, mapSpawnX, mapSpawnY);
      this.player.x = spot.x;
      this.player.y = spot.y;

      this._syncMapState(false);
      this.colorSys.dirtyMapPixels = true;
      this.tileRenderer.syncOverviewMap(this.world, this.colorSys);
      this._snapCamera();
      if (this.gateway.status === "connected") {
        this.gateway.sendPresence(this._buildLocalPlayerSnapshot(), this.currentMapId);
      }
      return true;
    } finally {
      this._coopMapTransitioning = false;
    }
  }

  private _upsertRemotePlayer(rawSnap: PlayerNetSnapshot) {
    if (rawSnap.id === this.coop.localId) return;
    const snap: PlayerNetSnapshot = {
      ...rawSnap,
      name: sanitizePlayerName(rawSnap.name, DEFAULT_HERO_NAME),
    };
    const sig = buildCompactEquipSig(snap.equip);

    const existing = this.remotePlayers.get(snap.id);
    if (existing) {
      const dx = snap.x - existing.renderX;
      const dy = snap.y - existing.renderY;
      const jumped = dx * dx + dy * dy > 9216;
      existing.snap = snap;
      if (jumped) {
        existing.renderX = snap.x;
        existing.renderY = snap.y;
      }
      existing.lastSeen = this.time;
      if (existing.equipSig !== sig) {
        existing.equipSig = sig;
        existing.cachedEquip = this._reconstructEquipMap(snap.equip);
      }
    } else {
      this.remotePlayers.set(snap.id, {
        snap,
        renderX: snap.x,
        renderY: snap.y,
        cachedEquip: this._reconstructEquipMap(snap.equip),
        equipSig: sig,
        lastSeen: this.time,
      });
    }
  }

  private _iterVisibleOtherPlayers(): RemotePlayerRuntime[] {
    const visible = this._visibleOtherPlayersScratch;
    visible.length = 0;
    if (this.remotePlayers.size === 0 && this.publicPlayers.size === 0) {
      return visible;
    }
    if (this.publicPlayers.size === 0) {
      for (const rp of this.remotePlayers.values()) {
        visible.push(rp);
      }
      return visible;
    }
    const seenIds = this._seenIdsScratch;
    const seenAccounts = this._seenAccountsScratch;
    seenIds.clear();
    seenAccounts.clear();
    for (const rp of this.remotePlayers.values()) {
      visible.push(rp);
      seenIds.add(rp.snap.id);
      if (rp.snap.accountId) seenAccounts.add(rp.snap.accountId);
    }
    for (const pp of this.publicPlayers.values()) {
      if (seenIds.has(pp.snap.id) || seenAccounts.has(pp.snap.id)) continue;
      if (pp.snap.accountId && (seenAccounts.has(pp.snap.accountId) || seenIds.has(pp.snap.accountId))) {
        continue;
      }
      visible.push(pp);
    }
    return visible;
  }

  private _upsertPublicPlayer(rawSnap: PlayerNetSnapshot) {
    if (rawSnap.id === this.coop.localId) return;
    if (
      this.activeAccountId &&
      (rawSnap.id === this.activeAccountId || rawSnap.accountId === this.activeAccountId)
    ) {
      return;
    }
    const snap: PlayerNetSnapshot = {
      ...rawSnap,
      name: sanitizePlayerName(rawSnap.name, DEFAULT_HERO_NAME),
    };
    const sig = buildCompactEquipSig(snap.equip);
    const existing = this.publicPlayers.get(snap.id);
    if (existing) {
      const dx = snap.x - existing.renderX;
      const dy = snap.y - existing.renderY;
      const jumped = dx * dx + dy * dy > 9216;
      existing.snap = snap;
      if (jumped) {
        existing.renderX = snap.x;
        existing.renderY = snap.y;
      }
      existing.lastSeen = this.time;
      if (existing.equipSig !== sig) {
        existing.equipSig = sig;
        existing.cachedEquip = this._reconstructEquipMap(snap.equip);
      }
      return;
    }
    this.publicPlayers.set(snap.id, {
      snap,
      renderX: snap.x,
      renderY: snap.y,
      cachedEquip: this._reconstructEquipMap(snap.equip),
      equipSig: sig,
      lastSeen: this.time,
    });
  }

  private _reconstructEquipMap(compact: Record<EquipSlot, CompactEquipSlot | null>): EquipmentMap {
    const map: EquipmentMap = {};
    for (let i = 0; i < EQUIP_SLOTS.length; i++) {
      const s = EQUIP_SLOTS[i]!;
      const c = compact[s];
      if (c && ITEMS[c.defId]) {
        const inst = createItemInstance(c.defId, 1, c.enh);
        if (c.inf) inst.infusedElement = c.inf;
        map[s] = inst;
      }
    }
    return map;
  }

  private _applyWorldStateFromHost(
    enemies: EnemyNetSnapshot[],
    totems: { uid: number; element: EnemyNetSnapshot["element"] & string; x: number; y: number; lit: boolean }[],
    bossLock: ActiveBossLock | null,
    enemyProjectiles?: EnemyProjectileNetSnapshot[],
    hazards?: HazardNetSnapshot[]
  ) {
    this.activeBossLock = bossLock;
    const byUid = this._guestEnemyByUid;
    byUid.clear();
    for (let i = 0; i < this.spawner.enemies.length; i++) {
      const e = this.spawner.enemies[i]!;
      byUid.set(e.uid, e);
    }

    for (let i = 0; i < enemies.length; i++) {
      const es = enemies[i]!;
      const cur = byUid.get(es.uid);
      if (cur) {
        cur.x += (es.x - cur.x) * 0.55;
        cur.y += (es.y - cur.y) * 0.55;
        const edx = es.x - cur.x;
        const edy = es.y - cur.y;
        if (edx * edx + edy * edy > 2304) {
          cur.x = es.x;
          cur.y = es.y;
        }
        if (es.homeX !== undefined) cur.homeX = es.homeX;
        if (es.homeY !== undefined) cur.homeY = es.homeY;
        cur.hp = es.hp;
        cur.maxHp = es.maxHp;
        if (es.atk !== undefined) cur.atk = es.atk;
        if (es.def !== undefined) cur.def = es.def;
        cur.bleachShield = es.bleachShield;
        cur.maxBleachShield = es.maxBleachShield;
        cur.facing = es.facing;
        cur.facingDir = es.facingDir;
        cur.state = es.state;
        cur.phase = es.phase;
        cur.element = es.element;
        cur.stunTime = es.stunTime;
        cur.vulnTime = es.vulnTime;
        cur.rootTime = es.rootTime;
        cur.disruptTime = es.disruptTime;
        cur.enrageBuffTime = es.enrageBuffTime;
        cur.totemChannelTimer = es.totemChannelTimer;
        cur.animKind = es.animKind;
        cur.animTime = es.animTime;
        cur.animDuration = es.animDuration;
        cur.animAngle = es.animAngle;
        cur.dashTime = es.dashTime;
        cur.dashVx = es.dashVx;
        cur.dashVy = es.dashVy;
        cur.guardTime = es.guardTime;
        cur.walkTime = es.walkTime;
        cur.counterWindupTime = es.counterWindupTime ?? 0;
        cur.counterAngle = es.counterAngle ?? 0;
        cur.weakPointActive = es.weakPointActive === true;
        cur.weakPointAngle = es.weakPointAngle;
      } else {
        const edef = ENEMIES[es.defId];
        if (!edef) continue;
        this.spawner.enemies.push({
          uid: es.uid,
          defId: es.defId,
          campId: es.campId,
          biome: es.biome,
          x: es.x,
          y: es.y,
          homeX: es.homeX ?? es.x,
          homeY: es.homeY ?? es.y,
          vx: 0,
          vy: 0,
          facing: es.facing,
          facingDir: es.facingDir,
          radius: edef.radius,
          hp: es.hp,
          maxHp: es.maxHp,
          atk: es.atk ?? edef.atk,
          def: es.def ?? edef.def,
          spd: edef.spd,
          level: edef.level,
          isBoss: !!edef.isBoss,
          isWorldBoss: !!edef.isWorldBoss,
          state: es.state,
          patrolTargetX: es.homeX ?? es.x,
          patrolTargetY: es.homeY ?? es.y,
          patrolWait: 1,
          aiTimer: 2,
          specialTimer: 4,
          skillCycle: 0,
          phase: es.phase,
          hitFlash: 0,
          walkTime: es.walkTime,
          animKind: es.animKind,
          animTime: es.animTime,
          animDuration: es.animDuration,
          animAngle: es.animAngle,
          animImpactDone: false,
          dashTime: es.dashTime,
          dashVx: es.dashVx,
          dashVy: es.dashVy,
          guardTime: es.guardTime,
          element: es.element,
          elementTime: es.element ? 3.5 : 0,
          reactionIcd: 0,
          burnTime: 0,
          burnTick: 0,
          slowTime: 0,
          poisonTime: 0,
          poisonTick: 0,
          rootTime: es.rootTime,
          stunTime: es.stunTime,
          vulnTime: es.vulnTime,
          critVulnTime: 0,
          normalAmpTime: 0,
          disruptTime: es.disruptTime,
          blightDecayTime: 0,
          chromaSlowBonusTime: 0,
          enrageBuffTime: es.enrageBuffTime,
          bleachShield: es.bleachShield,
          maxBleachShield: es.maxBleachShield,
          totemChannelTimer: es.totemChannelTimer,
          counterWindupTime: es.counterWindupTime ?? 0,
          counterAngle: es.counterAngle ?? 0,
          weakPointActive: es.weakPointActive === true,
          weakPointAngle: es.weakPointAngle,
        });
      }
    }

    this.spawner.arenaTotems.length = 0;
    for (let i = 0; i < totems.length; i++) {
      const t = totems[i]!;
      this.spawner.arenaTotems.push({
        uid: t.uid,
        element: t.element as never,
        x: t.x,
        y: t.y,
        lit: t.lit,
        hitFlash: 0,
      });
    }

    if (enemyProjectiles !== undefined) {
      const incomingIds = this._guestIncomingProjIds;
      incomingIds.clear();
      for (let i = 0; i < enemyProjectiles.length; i++) {
        incomingIds.add(enemyProjectiles[i]!.uid);
      }
      const existingEnemyProj = this._guestProjByUid;
      existingEnemyProj.clear();
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i]!;
        if (pr.owner !== "enemy") continue;
        if (!incomingIds.has(pr.uid)) {
          const last = this.projectiles.length - 1;
          if (i !== last) this.projectiles[i] = this.projectiles[last]!;
          this.projectiles.pop();
        } else {
          existingEnemyProj.set(pr.uid, pr);
        }
      }
      for (let i = 0; i < enemyProjectiles.length; i++) {
        const ps = enemyProjectiles[i]!;
        const cur = existingEnemyProj.get(ps.uid);
        if (cur) {
          const pdx = ps.x - cur.x;
          const pdy = ps.y - cur.y;
          if (pdx * pdx + pdy * pdy > 784) {
            cur.x = ps.x;
            cur.y = ps.y;
          } else {
            cur.x += pdx * 0.55;
            cur.y += pdy * 0.55;
          }
          cur.vx = ps.vx;
          cur.vy = ps.vy;
          cur.angle = ps.angle;
          cur.life = ps.life;
          cur.damage = ps.damage;
        } else {
          this.projectiles.push({
            uid: ps.uid,
            owner: "enemy",
            x: ps.x,
            y: ps.y,
            vx: ps.vx,
            vy: ps.vy,
            angle: ps.angle,
            radius: ps.radius,
            damage: ps.damage,
            crit: false,
            pierce: 0,
            life: ps.life,
            maxLife: ps.maxLife,
            preset: ps.preset,
            element: ps.element,
            hitSet: new Set(),
            spawnHazardOnHit: ps.spawnHazardOnHit,
            hazardDamage: ps.hazardDamage,
          });
        }
      }
    }

    if (hazards !== undefined) {
      const incomingHazardIds = this._guestIncomingHazardIds;
      incomingHazardIds.clear();
      for (let i = 0; i < hazards.length; i++) {
        incomingHazardIds.add(hazards[i]!.uid);
      }
      const existingEnemyHazards = this._guestHazardByUid;
      existingEnemyHazards.clear();
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i]!;
        if (h.owner !== "enemy") continue;
        if (!incomingHazardIds.has(h.uid)) {
          const last = this.hazards.length - 1;
          if (i !== last) this.hazards[i] = this.hazards[last]!;
          this.hazards.pop();
        } else {
          existingEnemyHazards.set(h.uid, h);
        }
      }
      for (const hs of hazards) {
        const cur = existingEnemyHazards.get(hs.uid);
        if (cur) {
          cur.x = hs.x;
          cur.y = hs.y;
          cur.damage = hs.damage;
          if (!cur.triggered && hs.age < hs.delay) {
            cur.age = Math.max(cur.age, hs.age);
          }
        } else {
          const hazard: HazardEntity = {
            uid: hs.uid,
            owner: "enemy",
            kind: hs.kind,
            x: hs.x,
            y: hs.y,
            radius: hs.radius,
            delay: hs.delay,
            age: hs.age,
            maxLife: hs.maxLife,
            tickTimer: hs.tickTimer,
            damage: hs.damage,
            angle: hs.angle,
            vfxPreset: hs.vfxPreset,
            liveVfx: hs.liveVfx,
            knockback: hs.knockback,
            triggered: hs.triggered,
          };
          this.hazards.push(hazard);
          if (!hs.triggered && hs.delay > 0) {
            this.vfx.spawnLive("pixtel/boss-telegraph", {
              x: hs.x,
              y: hs.y,
              angle: hs.angle ?? 0,
              options: {
                radius: hs.radius,
                shape:
                  hs.kind === "boss_cone"
                    ? "cone"
                    : hs.kind === "parallel_beam"
                      ? "line"
                      : "circle",
              },
              priority: 3,
              maxLife: Math.max(0.15, hs.delay - hs.age),
            });
          }
        }
      }
    }
  }

  private _relayRoomPacketIfWebRtcHost(fromId: string, pkt: NetGamePacket) {
    if (!this.coop.isHost || this.coop.mode !== "webrtc") return;
    for (const peerId of this.remotePlayers.keys()) {
      if (peerId !== fromId) {
        this.coop.send(pkt, peerId);
      }
    }
  }

  private _handleNetPacket(fromId: string, pkt: NetGamePacket) {
    if (pkt.type === "hello") {
      this._upsertRemotePlayer(pkt.player);
      if (this.coop.isHost) {
        this._relayRoomPacketIfWebRtcHost(fromId, pkt);
        this._sendWelcomeSnapshot(fromId);
        this.coop.send({
          type: "party_roster",
          players: [
            this._buildLocalPlayerSnapshot(),
            ...Array.from(this.remotePlayers.values()).map((r) => r.snap),
          ],
        });
        this.spawner.setCoopPartySize(this.getSameMapPartySize());
        this.ui.onToast(`🤝 ${sanitizePlayerName(pkt.player.name, DEFAULT_HERO_NAME)} đã gia nhập Tổ Đội Co-op!`, "epic");
      }
      this.ui.onHudUpdate();
      return;
    }

    if (pkt.type === "welcome") {
      this.colorSys.loadUnlocked(pkt.waypoints);
      const hostSnap = pkt.players.find((pl) => pl.isHost);
      const welcomeMapId = pkt.mapId ?? hostSnap?.mapId;
      const syncedMap = this._syncCoopGuestMap(welcomeMapId, hostSnap?.x, hostSnap?.y, true);
      if (!syncedMap) {
        this.tileRenderer.syncOverviewMap(this.world, this.colorSys);
      }
      for (const pl of pkt.players) {
        this._upsertRemotePlayer(pl);
      }
      const sameMapAsHost = this._isSameWorldInstance(welcomeMapId);
      if (sameMapAsHost) {
        // Replace local enemy table cleanly on initial Guest join so UIDs match Host 1:1!
        this.spawner.enemies.length = 0;
        this.hazards.length = 0;
    this.dashEchoes.length = 0;
        this._applyWorldStateFromHost(pkt.enemies, pkt.totems as never, pkt.bossLock);
        if (!syncedMap && hostSnap && this.world.isInSafeTown(this.player.x, this.player.y)) {
          this.player.x = hostSnap.x + 16;
          this.player.y = hostSnap.y + 4;
          this._syncMapState(false);
          this._snapCamera();
        }
      }
      this.spawner.setCoopPartySize(this.getSameMapPartySize());
      this.ui.onHudUpdate();
      return;
    }

    if (pkt.type === "player_state") {
      this._upsertRemotePlayer(pkt.player);
      if (this.coop.isHost) {
        this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      } else if (pkt.player.isHost) {
        const syncedMap = this._syncCoopGuestMap(
          pkt.mapId ?? pkt.player.mapId,
          pkt.player.x,
          pkt.player.y
        );
        if (syncedMap) {
          this.spawner.enemies.length = 0;
          this.ui.onHudUpdate();
        }
      }
      return;
    }

    if (pkt.type === "revive_request") {
      if (this.coop.isHost) this._processReviveRequest(fromId, pkt.targetId);
      return;
    }

    if (pkt.type === "revive_player") {
      const senderIsHost =
        (Boolean(this.coop.hostId) && fromId === this.coop.hostId) ||
        Boolean(this.remotePlayers.get(fromId)?.snap.isHost);
      if (!this.coop.isHost && senderIsHost) {
        this._applyReviveBroadcast(pkt.targetId, pkt.reviverName);
      }
      return;
    }

    if (pkt.type === "revive_denied") {
      const hasCoopHostContext =
        this.coop.isConnected || Boolean(this.coop.hostId) || this.remotePlayers.size > 0;
      const senderIsHost =
        (Boolean(this.coop.hostId) && fromId === this.coop.hostId) ||
        Boolean(this.remotePlayers.get(fromId)?.snap.isHost);
      if (hasCoopHostContext && (this.coop.isHost || !senderIsHost)) {
        return;
      }
      if (pkt.reviverId === this.coop.localId) {
        this.pendingReviveTargetId = null;
        const rem = Math.max(1, Math.ceil(pkt.remainingSec));
        this.reviveCooldowns.set(this.coop.localId, this.time - Math.max(0, 25 - rem));
        this.ui.onToast(`⏳ Hồi cứu còn ${rem}s`, "warn");
        this.ui.onHudUpdate();
      }
      return;
    }

    if (pkt.type === "party_roster") {
      for (const pl of pkt.players) {
        this._upsertRemotePlayer(pl);
      }
      this.ui.onHudUpdate();
      return;
    }

    if (pkt.type === "world_state") {
      if (!this.coop.isHost) {
        let hostRemote: RemotePlayerRuntime | undefined;
        for (const r of this.remotePlayers.values()) {
          if (r.snap.isHost) {
            hostRemote = r;
            break;
          }
        }
        const targetX = hostRemote && pkt.mapId && hostRemote.snap.mapId === pkt.mapId ? hostRemote.snap.x : undefined;
        const targetY = hostRemote && pkt.mapId && hostRemote.snap.mapId === pkt.mapId ? hostRemote.snap.y : undefined;
        const syncedMap = this._syncCoopGuestMap(pkt.mapId, targetX, targetY);
        if (syncedMap) {
          this.spawner.enemies.length = 0;
        }
        if (this._isSameWorldInstance(pkt.mapId)) {
          this._applyWorldStateFromHost(
            pkt.enemies,
            pkt.totems as never,
            pkt.bossLock,
            pkt.enemyProjectiles,
            pkt.hazards
          );
        }
        if (syncedMap) {
          this.ui.onHudUpdate();
        }
      }
      return;
    }

    if (pkt.type === "hit_enemy") {
      if (!this.coop.isHost) return;
      const attacker = this.remotePlayers.get(fromId);
      if (!attacker || pkt.attackerId !== fromId) return;
      let target: EnemyEntity | undefined;
      for (let i = 0; i < this.spawner.enemies.length; i++) {
        const cand = this.spawner.enemies[i]!;
        if (cand.uid === pkt.enemyUid) {
          target = cand;
          break;
        }
      }
      if (!target || target.hp <= 0) return;
      const hitKey = `${fromId}:${target.uid}`;
      const nowMs = Date.now();
      const minHitMs = Math.max(40, getServerMinAttackIntervalMs(attacker.snap.classId));
      const maxBurst = 16;
      const prevBucket = this.remoteHitBuckets.get(hitKey) ?? { lastMs: nowMs, tokens: maxBurst };
      const replenished = Math.min(maxBurst, prevBucket.tokens + Math.max(0, nowMs - prevBucket.lastMs) / minHitMs);
      if (replenished < 1) return;
      this.remoteHitBuckets.set(hitKey, { lastMs: nowMs, tokens: replenished - 1 });
      const safeRawDamage = Math.max(1, Number.isFinite(pkt.rawDamage) ? pkt.rawDamage : 1);
      const safeArmorPenPct =
        typeof pkt.armorPenPct === "number" && Number.isFinite(pkt.armorPenPct)
          ? Math.max(0, Math.min(85, pkt.armorPenPct))
          : 0;
      const safePoiseBreakPct =
        typeof pkt.poiseBreakPct === "number" && Number.isFinite(pkt.poiseBreakPct)
          ? Math.max(0, Math.min(80, pkt.poiseBreakPct))
          : 0;
      const hitWeakPoint = pkt.hitWeakPoint === true;
      if (hitWeakPoint && target.weakPointActive && (target.weakPointIcd ?? 0) <= 0) {
        target.weakPointAngle = ((target.weakPointAngle ?? 0) + Math.PI * 0.75) % (Math.PI * 2);
        target.weakPointIcd = 0.28;
        sfx.playWeakPointHit();
        this.vfx.spawnDamageText(target.x, target.y - 18, "WEAK POINT!", {
          crit: true,
          color: "#ff55aa",
        });
      }
      const hitStyle =
        pkt.hitStyle === "light" || pkt.hitStyle === "heavy" || pkt.hitStyle === "skill"
          ? pkt.hitStyle
          : undefined;
      const dmgDealt = this.combat.damageEnemy(
        this._makeCombatContext(),
        target,
        safeRawDamage,
        pkt.crit,
        pkt.hitPreset,
        pkt.element,
        pkt.kbX,
        pkt.kbY,
        pkt.poiseMult,
        false,
        hitStyle,
        {
          id: fromId,
          level: Math.max(1, attacker.snap.level),
          atk: attacker.snap.atk,
          elementBonus: attacker.snap.elementBonus,
          weaponTier: attacker.snap.weaponTier,
          armorPenPct: safeArmorPenPct,
          poiseBreakPct: safePoiseBreakPct,
        },
        safeArmorPenPct,
        hitWeakPoint
      );
      if (dmgDealt > 0) {
        this.coop.send(
          {
            type: "damage_ack",
            enemyUid: target.uid,
            dmg: dmgDealt,
            crit: pkt.crit,
            element: pkt.element,
            x: target.x,
            y: target.y,
          },
          fromId
        );
      }
      return;
    }

    if (pkt.type === "damage_ack") {
      if (!this.coop.isHost) {
        this.vfx.spawnDamageText(pkt.x, pkt.y - 10, pkt.crit ? `CRIT ${pkt.dmg}!` : `${pkt.dmg}`, {
          crit: pkt.crit,
          color: pkt.crit ? "#ffe25a" : "#ffffff",
        });
      }
      return;
    }

    if (pkt.type === "enemy_direct_strike") {
      if (!this.coop.isHost && pkt.targetId === this.coop.localId) {
        const attacker = this.spawner.enemies.find((e) => e.uid === pkt.enemyUid);
        this.combat.damagePlayer(
          this._makeCombatContext(),
          pkt.damage,
          pkt.x,
          pkt.y,
          false,
          attacker?.level
        );
      }
      return;
    }

    if (pkt.type === "light_totem") {
      if (!this.coop.isHost) return;
      this.combat.lightArenaTotemByIndex(this._makeCombatContext(), pkt.totemIdx, pkt.element);
      return;
    }

    if (pkt.type === "party_support") {
      if (pkt.senderId === this.coop.localId || this.player.downed || this.player.hp <= 0) return;
      const dx = this.player.x - pkt.x;
      const dy = this.player.y - pkt.y;
      const maxR = pkt.radius + this.player.radius + 12;
      if (dx * dx + dy * dy > maxR * maxR) return;
      if (pkt.kind === "shield") {
        const cap = Math.max(pkt.amount, Math.round(this.player.maxHp * 0.24));
        this.itemEffects.addShield(pkt.amount, pkt.duration, cap);
        this.player.shieldHp = this.itemEffects.shieldHp;
        this.player.shieldMaxHp = this.itemEffects.shieldMaxHp;
        this.vfx.spawnPooled("hit-cyan", { x: this.player.x, y: this.player.y - 6 });
        this.vfx.spawnDamageText(this.player.x, this.player.y - 18, `🛡 +${pkt.amount} KHIÊN`, {
          color: "#5ef2ff",
        });
      } else if (pkt.kind === "fortress") {
        this.player.fortressDefBuffTime = Math.max(this.player.fortressDefBuffTime ?? 0, pkt.duration);
        this.player.fortressCcResistTime = Math.max(this.player.fortressCcResistTime ?? 0, pkt.duration);
      } else if (pkt.kind === "heal") {
        const healed = Math.min(this.player.maxHp - this.player.hp, Math.max(1, pkt.amount));
        if (healed > 0) {
          this.player.hp += healed;
          this.vfx.spawnPooled("heal-burst", { x: this.player.x, y: this.player.y - 6, scale: 0.72 });
          this.vfx.spawnDamageText(this.player.x, this.player.y - 16, `+${healed} HP`, {
            color: "#44ee88",
          });
        }
      } else if (pkt.kind === "elem_boost") {
        this.player.chromaBloomBonusTime = Math.max(this.player.chromaBloomBonusTime, pkt.duration);
      }
      return;
    }

    if (pkt.type === "enemy_killed") {
      if (this.coop.isHost) return;
      const enemies = this.spawner.enemies;
      for (let idx = 0; idx < enemies.length; idx++) {
        if (enemies[idx]!.uid === pkt.enemyUid) {
          const last = enemies.length - 1;
          if (idx !== last) enemies[idx] = enemies[last]!;
          enemies.pop();
          break;
        }
      }
      if (pkt.defId === "boss_the_eraser") this.spawner.arenaTotems.length = 0;

      // Grant Instanced Kill Loot + Co-op scaled XP + Quest credit to Co-op Guest!
      const edef = ENEMIES[pkt.defId];
      this.stats.kills += 1;
      this.vfx.spawnPooled(pkt.isBoss ? "explode-plasma" : "death-poof", { x: pkt.x, y: pkt.y - 6 });
      const waveR = pkt.isWorldBoss ? 480 : pkt.isBoss ? 260 : 62;
      this.colorSys.triggerWave(pkt.x, pkt.y, waveR, pkt.isBoss ? 280 : 180);

      if (edef) {
        const partySize = this.getSameMapPartySize();
        const scaledXp = Math.max(1, Math.round(edef.xp * computeCoopXpMultiplier(partySize)));
        const goldScale = !pkt.isBoss && partySize >= 2 ? 0.8 : 1;
        this.gainXp(scaledXp);
        const sourceKind: LootSourceKind = pkt.isBoss ? "boss" : "enemy";
        const alreadyCleared = pkt.isBoss ? this.defeatedBossIds.has(pkt.defId) : false;
        const restoredBiome = this.colorSys.unlockedWaypoints.size > 0;
        const handled =
          Boolean(getMapSourceLootTable(this.currentMapId, sourceKind, pkt.defId)) &&
          this._requestAuthoritativeLoot({
            mapId: this.currentMapId,
            sourceKind,
            sourceId: pkt.defId,
            x: pkt.x,
            y: pkt.y,
            alreadyCleared,
            restoredBiome,
          });
        if (!handled) {
          const isMiniBoss = !pkt.isBoss && Boolean(edef.ai?.startsWith("mini_"));
          const goldBlessingMult =
            (this.player.goldBuffTime ?? 0) > 0 ? 1 + (this.player.goldBuffPct ?? 0.25) : 1;
          const matrixTable = getMapSourceLootTable(this.currentMapId, sourceKind, pkt.defId);
          if (matrixTable) {
            const minMapLevel = MAP_CATALOG[this.currentMapId].minLevel;
            const outcome = rollMapSourceLoot({
              mapId: this.currentMapId,
              sourceKind,
              sourceId: pkt.defId,
              playerLevel: Math.max(this.player.level, minMapLevel),
              luck: this._currentLootLuck(),
              classId: this.player.classId,
              alreadyCleared,
              restoredBiome,
              pityCounters: this.localLootPityCounters,
            });
            this.localLootPityCounters = { ...outcome.pityCounters };
            const guaranteedIds = new Set((matrixTable.guaranteed ?? []).map((g) => g.itemId));
            const curated = curateMonsterKillDrops(outcome.drops, {
              classId: this.player.classId,
              isBoss: pkt.isBoss,
              isMiniBoss,
              guaranteedItemIds: guaranteedIds,
            });
            const totalGold = Math.round((outcome.goldBonus + curated.convertedGold) * goldScale * goldBlessingMult);
            if (totalGold > 0) {
              this.spawner.spawnGoldLoot(pkt.x, pkt.y, Math.max(1, totalGold));
            }
            for (const d of curated.drops) {
              this.spawner.spawnItemLoot(pkt.x, pkt.y, d.itemId, d.qty, d.enhanceLevel);
            }
          } else {
            const [gMin, gMax] = edef.gold;
            const rawGold = gMin + Math.floor(Math.random() * (gMax - gMin + 1));
            const rawDrops = rollEnemyDropTable(pkt.defId, this.currentMapId);
            const curated = curateMonsterKillDrops(rawDrops, {
              classId: this.player.classId,
              isBoss: pkt.isBoss,
              isMiniBoss,
            });
            const totalGold = Math.max(1, Math.round((rawGold + curated.convertedGold) * goldScale * goldBlessingMult));
            this.spawner.spawnGoldLoot(pkt.x, pkt.y, totalGold);
            for (const d of curated.drops) {
              this.spawner.spawnItemLoot(pkt.x, pkt.y, d.itemId, d.qty, d.enhanceLevel);
            }
          }
        }
      }
      this.quests.recordEvent("kill_enemy", pkt.defId, 1);
      this.quests.recordEvent("kill_any", undefined, 1);
      this.spawner.onEnemyRemoved(pkt.campId, this.vfx);

      if (pkt.isBoss) {
        this.defeatedBossIds.add(pkt.defId);
        if (isExpansionMapId(this.currentMapId)) {
          this.defeatedBossIds.add(`${this.currentMapId}:${pkt.defId}`);
        }
        this.stats.bossesDefeated += 1;
        if (this.activeBossLock?.bossUid === pkt.enemyUid) {
          this.activeBossLock = null;
        }
        const bName = edef?.name ?? "BOSS";
        this.ui.onBossVictory(pkt.isWorldBoss, bName);
      }
      this.ui.onHudUpdate();
      return;
    }

    if (pkt.type === "reaction_vfx") {
      if (!this.coop.isHost) {
        if (pkt.tag.includes("CỘNG HƯỞNG TỔ ĐỘI")) {
          if (!this.player.downed && this.player.hp > 0) {
            const dx = this.player.x - pkt.x;
            const dy = this.player.y - pkt.y;
            if (Math.abs(dx) <= 420 && Math.abs(dy) <= 420 && dx * dx + dy * dy <= 176400) {
              this.player.overdrive = Math.min(100, this.player.overdrive + 5);
            }
          }
          this.vfx.spawnPooled("explode-plasma", { x: pkt.x, y: pkt.y - 6 });
          this.vfx.spawnDamageText(pkt.x, pkt.y - 26, pkt.tag, { crit: true, color: pkt.color });
          return;
        }
        this.stats.reactionsTriggered = (this.stats.reactionsTriggered ?? 0) + 1;
        this.quests.recordEvent("trigger_reaction", undefined, 1);
        this.vfx.spawnPooled("explode-plasma", { x: pkt.x, y: pkt.y - 6 });
        this.vfx.spawnDamageText(pkt.x, pkt.y - 18, pkt.tag, { crit: true, color: pkt.color });
      }
      return;
    }

    if (pkt.type === "waypoint_unlocked") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      if (!this.colorSys.unlockedWaypoints.has(pkt.wpId)) {
        this.colorSys.unlockedWaypoints.add(pkt.wpId);
        this._recordChronicle("first_waypoint", false);
        this.colorSys.triggerWave(pkt.wx, pkt.wy, pkt.radiusPx, 340);
        this.vfx.spawnPooled("waypoint-pillar", { x: pkt.wx, y: pkt.wy });
        this.quests.recordEvent("activate_waypoint", pkt.wpId, 1);
        const wp = WAYPOINTS.find((w) => w.id === pkt.wpId);
        if (wp) {
          this.ui.onToast(`🌈 Đồng đội đã thắp sáng ${wp.name}! Đã mở Dịch Chuyển Nhanh [M]!`, "epic");
        }
        this.tileRenderer.syncOverviewMap(this.world, this.colorSys);
        this.saveGame(false);
        this.ui.onHudUpdate();
      }
      return;
    }

    if (pkt.type === "hero_fx") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      if (pkt.playerId !== this.coop.localId) {
        this.vfx.spawnPooled(pkt.preset, { x: pkt.x, y: pkt.y, angle: pkt.angle });
      }
      return;
    }

    if (pkt.type === "ping_beacon") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      const def = getCoopPingDef(pkt.pingKind);
      this.vfx.spawnPooled("waypoint-pillar", { x: pkt.x, y: pkt.y });
      this._recordPingBeacon(
        pkt.playerId,
        pkt.name,
        pkt.x,
        pkt.y,
        pkt.text,
        pkt.pingKind ?? "gather",
        pkt.color ?? def.color
      );
      this.ui.onToast(
        `${def.icon} [${sanitizePlayerName(pkt.name, DEFAULT_HERO_NAME)}]: ${pkt.text}`,
        "epic"
      );
      return;
    }

    if (pkt.type === "emote") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      const def = getCoopEmoteDef(pkt.emoteId);
      this._recordEmoteBubble(pkt.playerId, pkt.name, def.id);
      this.ui.onPartyChat?.({
        type: "chat_message",
        channel: "party",
        senderName: sanitizePlayerName(pkt.name, DEFAULT_HERO_NAME),
        text: def.bubbleText,
        sentAt: Date.now(),
      });
      return;
    }

    if (pkt.type === "voice_state") {
      this.voiceChat.handleVoiceStatePacket(pkt);
      return;
    }

    if (pkt.type === "voice_signal") {
      void this.voiceChat.handleVoiceSignalPacket(fromId, pkt);
      return;
    }

    if (pkt.type === "coop_share_drop") {
      if (this.coop.isHost) {
        if (this.coopSharedLoot.hostAddParcel(pkt.parcel)) {
          this.coop.send({
            type: "coop_share_sync",
            parcels: this.coopSharedLoot.getAllParcels(),
          });
          this.ui.onHudUpdate();
        }
      }
      return;
    }

    if (pkt.type === "coop_share_claim_req") {
      if (this.coop.isHost) {
        const claimerId = fromId || pkt.claimerId;
        const won = this.coopSharedLoot.hostClaimParcel(pkt.parcelId, claimerId, Date.now());
        if (won) {
          this.coop.send(
            {
              type: "coop_share_award",
              parcelId: won.parcelId,
              winnerId: claimerId,
              winnerName: sanitizePlayerName(pkt.claimerName, DEFAULT_HERO_NAME),
              senderName: won.senderName,
              item: won.item,
            },
            claimerId
          );
          const itemDef = ITEMS[won.item.defId];
          this.coop.send({
            type: "coop_share_sync",
            parcels: this.coopSharedLoot.getAllParcels(),
            lastClaimNotice: {
              parcelId: won.parcelId,
              winnerName: sanitizePlayerName(pkt.claimerName, DEFAULT_HERO_NAME),
              senderName: won.senderName,
              itemName: itemDef?.name ?? won.item.defId,
            },
          });
          this.ui.onToast(
            `🎁 ${sanitizePlayerName(pkt.claimerName, DEFAULT_HERO_NAME)} đã nhặt ${itemDef?.name ?? "vật phẩm"}!`,
            "info"
          );
          this.ui.onHudUpdate();
        }
      }
      return;
    }

    if (pkt.type === "coop_share_award") {
      if (pkt.winnerId === this.coop.localId) {
        this._awardSharedParcelLocally(pkt.item, pkt.senderName);
      }
      return;
    }

    if (pkt.type === "coop_share_sync") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      this.coopSharedLoot.applySnapshot(pkt.parcels);
      if (pkt.lastClaimNotice && pkt.lastClaimNotice.winnerName !== this.coop.playerName) {
        this.ui.onToast(
          `🎁 ${pkt.lastClaimNotice.winnerName} đã nhận ${pkt.lastClaimNotice.itemName} từ ${pkt.lastClaimNotice.senderName}!`,
          "info"
        );
      }
      this.ui.onHudUpdate();
      return;
    }

    if (pkt.type === "coop_activity_state") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      if (!this.coop.isHost) {
        this.coopActivities.state = pkt.state ? structuredClone(pkt.state) : null;
        this.ui.onHudUpdate();
      }
      return;
    }

    if (pkt.type === "coop_activity_action") {
      if (this.coop.isHost) {
        const act = pkt.action;
        if (act.kind === "start") {
          this.startCoopActivity(act.activityKind);
        } else if (act.kind === "cancel") {
          this.cancelCoopActivity();
        } else if (act.kind === "interact_node" || act.kind === "pass_flag") {
          const nodeId = act.kind === "interact_node" ? act.nodeId : undefined;
          if (this.coopActivities.interactNode(fromId || pkt.playerId, pkt.playerName, this._collectCoopHeroActors(), nodeId)) {
            this.coop.send({ type: "coop_activity_state", state: this.coopActivities.state });
          }
        }
      }
      return;
    }

    if (pkt.type === "coop_activity_reward") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      if (!this.coop.isHost) {
        this._awardCoopActivityCompletion(
          pkt.title,
          pkt.partySize,
          pkt.gold,
          pkt.xp,
          pkt.bonusItemDefIds
        );
      }
      return;
    }

    if (pkt.type === "honor_burst") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      if (pkt.playerId !== this.coop.localId) {
        this.trailSys.spawnHonorBurst(pkt.x, pkt.y, pkt.fxId, pkt.label ?? "");
      }
      return;
    }

    if (pkt.type === "peer_left") {
      this.voiceChat.onPeerLeft(pkt.playerId);
      this.trailSys.removeActor(pkt.playerId);
      this.remotePlayers.delete(pkt.playerId);
      this.remoteFriendMap.delete(pkt.playerId);
      this.ui.onHudUpdate();
      return;
    }

    if (pkt.type === "dungeon_config") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      this.dungeonConfig = {
        dungeonId: pkt.dungeonId,
        difficulty: pkt.difficulty,
        hardcore: pkt.hardcore,
      };
      this.ui.onHudUpdate();
      return;
    }

    if (pkt.type === "dungeon_start") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      this.dungeonConfig = {
        dungeonId: pkt.dungeonId,
        difficulty: pkt.difficulty,
        hardcore: pkt.hardcore,
      };
      this.syncedDungeonState = pkt.state;
      this.activeShisaEntity = null;
      try {
        this.activeDungeonRun = new DungeonRunController({
          runId: pkt.state.runId,
          dungeonId: pkt.dungeonId,
          difficulty: pkt.difficulty,
          hardcore: pkt.hardcore,
          seed: pkt.seed,
          privateInstanceId: pkt.instanceId,
          partyMembers: this.getDungeonLobbyPartyMembers(),
          skipLevelCheck: true,
          autoEnterFirstEnemyRoom: pkt.state.currentRoomIndex > 0,
        });
        this.activeDungeonRun.currentRoomIndex = pkt.state.currentRoomIndex;
      } catch {
        // Fallback to synced state only
      }
      const dDef = DUNGEON_DEFS[pkt.dungeonId];
      this.ui.onToast(
        `⚔ Đã vào Hầm Ngục ${dDef?.name ?? pkt.dungeonId} (${DIFFICULTY_DEFS[pkt.difficulty].shortLabel}${pkt.hardcore ? " · HARDCORE 1 MẠNG" : ""})!`,
        "epic"
      );
      this.ui.onHudUpdate();
      return;
    }

    if (pkt.type === "dungeon_state") {
      const senderIsHost =
        (Boolean(this.coop.hostId) && fromId === this.coop.hostId) ||
        Boolean(this.remotePlayers.get(fromId)?.snap.isHost);
      if (this.coop.isConnected && !this.coop.isHost && (Boolean(this.coop.hostId) || this.remotePlayers.size > 0) && !senderIsHost) {
        return;
      }
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      const isHostVoluntaryExit =
        pkt.state.status === "failed" &&
        pkt.state.privateInstanceId === null &&
        pkt.state.teamLivesRemaining > 0;
      if (isHostVoluntaryExit) {
        const hadActive = Boolean(
          this.activeDungeonRun?.status === "active" ||
            this.syncedDungeonState?.status === "active"
        );
        this.activeDungeonRun = null;
        this.syncedDungeonState = null;
        this.activeShisaEntity = null;
        if (hadActive) {
          this.ui.onToast("↩ Chủ phòng đã rời Hầm Ngục.", "info");
        }
        this.ui.onHudUpdate();
        return;
      }
      this.syncedDungeonState = pkt.state;
      if (this.activeDungeonRun && this.activeDungeonRun.runId === pkt.state.runId) {
        this.activeDungeonRun.currentRoomIndex = pkt.state.currentRoomIndex;
        this.activeDungeonRun.teamLivesRemaining = pkt.state.teamLivesRemaining;
        this.activeDungeonRun.status = pkt.state.status;
        this.activeDungeonRun.shisaSpawnedThisRun = pkt.state.shisaSpawnedThisRun;
        this.activeDungeonRun.shisaSpawn = pkt.state.shisaSpawn;
        if (pkt.state.roomsState) {
          for (const rs of pkt.state.roomsState) {
            const room = this.activeDungeonRun.rooms[rs.roomIndex];
            if (room) {
              room.unlocked = rs.unlocked;
              room.cleared = rs.cleared;
              room.portalUnlocked = rs.portalUnlocked;
            }
          }
        }
      }
      if (pkt.state.status === "failed") {
        this.activeDungeonRun = null;
        this.syncedDungeonState = null;
        this.activeShisaEntity = null;
        this.ui.onToast("💀 Hầm Ngục thất bại — đội đã hết mạng!", "warn");
      }
      this.ui.onHudUpdate();
      return;
    }

    if (pkt.type === "dungeon_shisa_spawn") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      this.activeShisaEntity = { ...pkt.shisa, claimed: false };
      this.vfx.spawnPooled("collect-burst-legendary", { x: pkt.shisa.x, y: pkt.shisa.y - 6 });
      this.ui.onToast("🍗 KHÔ GÀ SHISA xuất hiện! Nhấn [F] lại gần để nhận thưởng hiếm!", "epic");
      this.ui.onHudUpdate();
      return;
    }

    if (pkt.type === "dungeon_clear") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      this.recordAchievementCounter("dungeonsCleared", 1);
      this.syncedDungeonState = pkt.state;
      if (this.activeDungeonRun && this.activeDungeonRun.runId === pkt.state.runId) {
        this.activeDungeonRun.status = "cleared";
      }
      if (!this.coop.isHost) {
        const myReward = pkt.rewardsByPlayer[this.coop.localId];
        if (myReward) {
          this.inv.gold += myReward.gold;
          this.gainXp(myReward.exp);
          if (myReward.loot) {
            const added = this.inv.addItem(myReward.loot.defId, myReward.loot.qty, myReward.loot.enhanceLevel);
            if (!added) {
              this.inv.stash.push({ ...myReward.loot });
            } else {
              const placed = this.inv.bag[this.inv.bag.length - 1];
              if (placed && placed.defId === myReward.loot.defId && myReward.loot.requiredLevel) {
                placed.requiredLevel = myReward.loot.requiredLevel;
              }
            }
          }
          const fNote = myReward.friendBonusPct > 0 ? ` (+${myReward.friendBonusPct}% Bạn Bè)` : "";
          this.ui.onToast(
            `🏆 HOÀN THÀNH HẦM NGỤC! Nhận +${myReward.exp} EXP${fNote}, +${myReward.gold} G${myReward.loot ? ` & ${ITEMS[myReward.loot.defId]?.name ?? myReward.loot.defId}` : ""}!`,
            "epic"
          );
          this.saveGame(false);
        }
      }
      this.ui.onHudUpdate();
      return;
    }

    if (pkt.type === "trading_lobby_tier") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      if (pkt.playerId === this.coop.localId) {
        if (pkt.ok) {
          this.activeTradingLobbyTierId = pkt.tierId;
          this.activeTradingLobbyInstanceId = pkt.instanceId ?? null;
          const tier = TRADING_LOBBY_TIERS[pkt.tierId];
          this.ui.onToast(`🏛 Đã vào ${tier?.name ?? pkt.tierId} (Cấp ${pkt.minLevel}+)!`, "good");
        } else if (pkt.reason) {
          this.ui.onToast(`🔒 ${pkt.reason}`, "warn");
        }
        this.ui.onHudUpdate();
      }
      return;
    }

    if (pkt.type === "friend_sync") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      this.remoteFriendMap.set(pkt.playerId, new Set(pkt.friendIds));
      return;
    }

    if (pkt.type === "dungeon_error") {
      if (!pkt.targetPlayerId || pkt.targetPlayerId === this.coop.localId) {
        this.ui.onToast(`🔒 ${pkt.reason}`, "warn");
        this.ui.onHudUpdate();
      }
      return;
    }

    if (pkt.type === "chat_message") {
      this._relayRoomPacketIfWebRtcHost(fromId, pkt);
      this.ui.onPartyChat?.(pkt);
    }
  }

  private readonly remoteFriendMap = new Map<string, Set<string>>();

  private _handleCoopWsServerMessage(msg: WsServerToClientMsg) {
    if (msg.op === "dungeon_config_sync") {
      this.dungeonConfig = {
        dungeonId: msg.dungeonId,
        difficulty: msg.difficulty,
        hardcore: msg.hardcore,
      };
      this.ui.onHudUpdate();
    } else if (msg.op === "dungeon_start_ack") {
      if (!msg.ok && msg.reason) {
        this.ui.onToast(`🔒 ${msg.reason}`, "warn");
      } else if (msg.ok && msg.instanceId && this.activeDungeonRun && !this.activeDungeonRun.privateInstanceId) {
        this.syncedDungeonState = this._serializeDungeonRunState(this.activeDungeonRun, msg.instanceId);
      }
      this.ui.onHudUpdate();
    } else if (msg.op === "dungeon_error") {
      this.ui.onToast(`🔒 ${msg.reason}`, "warn");
      this.ui.onHudUpdate();
    } else if (msg.op === "trading_lobby_ack") {
      if (msg.ok) {
        this.activeTradingLobbyTierId = msg.tierId;
        this.activeTradingLobbyInstanceId = msg.instanceId ?? null;
      } else if (msg.reason) {
        this.ui.onToast(`🔒 ${msg.reason}`, "warn");
      }
      this.ui.onHudUpdate();
    }
  }

  isInDungeonRoom(): boolean {
    return Boolean(
      this.activeDungeonRun?.status === "active" ||
        this.syncedDungeonState?.status === "active"
    );
  }

  getDungeonLobbyPartyMembers(): PartyMemberLevelInfo[] {
    const members: PartyMemberLevelInfo[] = [
      {
        id: this.coop.localId,
        name: this.player?.name || this.coop.playerName || DEFAULT_HERO_NAME,
        level: Math.max(1, this.player?.level ?? 1),
      },
    ];
    for (const rp of this.remotePlayers.values()) {
      members.push({
        id: rp.snap.id,
        name: rp.snap.name,
        level: Math.max(1, rp.snap.level ?? 1),
      });
    }
    return members;
  }

  getHighestUnlockedDungeonForParty() {
    const members = this.getDungeonLobbyPartyMembers();
    const lowest = Math.min(...members.map((m) => m.level));
    return {
      ...getHighestUnlockedRunForLevel(lowest),
      minPartyLevel: lowest,
    };
  }

  configureDungeonRun(
    dungeonId: DungeonId,
    difficulty: DifficultyId,
    hardcore: boolean
  ): { ok: boolean; reason?: string } {
    if (this.coop.isConnected && !this.coop.isHost) {
      const reason = "Chỉ Chủ phòng mới được chọn hầm ngục và độ khó.";
      this.ui.onToast(reason, "warn");
      return { ok: false, reason };
    }
    const party = this.getDungeonLobbyPartyMembers();
    const check = canPartyEnterDungeon(party, dungeonId, difficulty);
    if (!check.allowed) {
      const reason = check.reason ?? `Không thể chọn hầm ngục này (yêu cầu cấp cao hơn).`;
      this.ui.onToast(`🔒 ${reason}`, "warn");
      return { ok: false, reason };
    }
    this.dungeonConfig = { dungeonId, difficulty, hardcore };
    const partyLevels: Record<string, number> = {};
    for (const m of party) partyLevels[m.id] = m.level;
    if (this.coop.isConnected) {
      this.coop.send({
        type: "dungeon_config",
        dungeonId,
        difficulty,
        hardcore,
        partyMemberIds: party.map((m) => m.id),
        partyLevels,
      });
      this.coop.sendWs({
        op: "dungeon_config",
        dungeonId,
        difficulty,
        hardcore,
        playerLevel: this.player.level,
      });
    }
    this.ui.onHudUpdate();
    return { ok: true };
  }

  startDungeonRun(opts?: {
    dungeonId?: DungeonId;
    difficulty?: DifficultyId;
    hardcore?: boolean;
    seed?: number;
    autoEnterFirstEnemyRoom?: boolean;
  }): { ok: boolean; run?: DungeonRunController; reason?: string } {
    if (this.coop.isConnected && !this.coop.isHost) {
      const reason = "Chỉ Chủ phòng mới được bắt đầu Hầm Ngục.";
      this.ui.onToast(reason, "warn");
      return { ok: false, reason };
    }
    const dungeonId = opts?.dungeonId ?? this.dungeonConfig.dungeonId;
    const difficulty = opts?.difficulty ?? this.dungeonConfig.difficulty;
    const hardcore = opts?.hardcore ?? this.dungeonConfig.hardcore;
    const party = this.getDungeonLobbyPartyMembers();
    const check = canPartyEnterDungeon(party, dungeonId, difficulty);
    if (!check.allowed) {
      const reason = check.reason ?? `Nhân vật chưa đủ cấp để vào ${dungeonId}.`;
      this.ui.onToast(`🔒 ${reason}`, "warn");
      return { ok: false, reason };
    }

    const lobby = createDungeonPartyLobby({
      hostId: this.coop.localId,
      hostName: this.player?.name || this.coop.playerName || DEFAULT_HERO_NAME,
      hostLevel: Math.max(1, this.player?.level ?? 1),
      hostClassId: this.player?.classId ?? "prism_knight",
      dungeonId,
      difficulty,
      hardcore,
      members: party.map((m) => ({
        id: m.id,
        name: m.name ?? m.id,
        level: m.level,
        classId: m.id === this.coop.localId ? this.player.classId : (this.remotePlayers.get(m.id)?.snap.classId ?? "prism_knight"),
        ready: true,
        isHost: m.id === this.coop.localId,
      })),
    });
    const reserved = reservePrivateDungeonInstance(lobby, this.coop.roomCode || this.coop.localId);
    const run = new DungeonRunController({
      dungeonId,
      difficulty,
      hardcore,
      seed: opts?.seed,
      privateInstanceId: reserved.instanceId,
      partyMembers: party,
      autoEnterFirstEnemyRoom: opts?.autoEnterFirstEnemyRoom ?? true,
    });
    this.dungeonConfig = { dungeonId, difficulty, hardcore };
    this.activeDungeonRun = run;
    this.activeShisaEntity = null;
    this.syncedDungeonState = this._serializeDungeonRunState(run);

    if (this.coop.isConnected) {
      this.coop.send({
        type: "dungeon_start",
        instanceId: reserved.instanceId,
        dungeonId,
        difficulty,
        hardcore,
        seed: run.seed,
        totalRooms: run.rooms.length,
        state: this.syncedDungeonState,
      });
      this.coop.sendWs({
        op: "dungeon_start",
        dungeonId,
        difficulty,
        hardcore,
        playerLevel: this.player.level,
        seed: run.seed,
      });
    }
    const dDef = DUNGEON_DEFS[dungeonId];
    this.ui.onToast(
      `⚔ Khởi động ${dDef?.name ?? dungeonId} · ${run.rooms.length} Phòng (${DIFFICULTY_DEFS[difficulty].shortLabel}${hardcore ? " · HARDCORE 1 MẠNG" : ""})!`,
      "epic"
    );
    this.ui.onHudUpdate();
    return { ok: true, run };
  }

  completeActiveDungeonRoom(
    lastMobPos: { x: number; y: number } = { x: this.player.x, y: this.player.y },
    rng: () => number = Math.random
  ) {
    const run = this.activeDungeonRun;
    if (!run) return null;
    const res = run.completeCurrentRoom(lastMobPos, rng);
    if (res.shisaSpawn) {
      this.activeShisaEntity = { ...res.shisaSpawn, claimed: false };
      this.vfx.spawnPooled("collect-burst-legendary", { x: res.shisaSpawn.x, y: res.shisaSpawn.y - 6 });
      this.ui.onToast("🍗 KHÔ GÀ SHISA xuất hiện ở cuối phòng! Nhấn [F] để hạ & nhận thưởng!", "epic");
      if (this.coop.isConnected && this.coop.isHost) {
        this.coop.send({
          type: "dungeon_shisa_spawn",
          instanceId: run.privateInstanceId ?? run.runId,
          roomIndex: res.roomIndex,
          shisa: res.shisaSpawn,
        });
      }
    }

    this.syncedDungeonState = this._serializeDungeonRunState(run);
    if (res.runStatus === "cleared") {
      const dDef = DUNGEON_DEFS[run.dungeonId];
      const party = this.getDungeonLobbyPartyMembers();
      const rewardsByPlayer: Record<
        string,
        {
          exp: number;
          gold: number;
          loot?: ItemInstance | null;
          friendCount: number;
          friendBonusPct: number;
        }
      > = {};
      const shisaDefeated = Boolean(this.activeShisaEntity?.claimed);

      for (const member of party) {
        const isLocal = member.id === this.coop.localId;
        const friendCount = isLocal
          ? party.filter((m) => m.id !== member.id && this.friendIds.has(m.id)).length
          : party.filter((m) => m.id !== member.id && this.remoteFriendMap.get(member.id)?.has(m.id)).length;
        const reward = computeDungeonClearRewards({
          baseExp: dDef.baseRewardExp,
          baseGold: dDef.baseRewardGold,
          friendCountInRoom: friendCount,
          difficulty: run.difficulty,
          hardcore: run.hardcore,
          partySize: party.length,
          shisaDefeated,
        });
        const memberClassId: ClassId = isLocal
          ? this.player.classId
          : (this.remotePlayers.get(member.id)?.snap.classId ?? "prism_knight");
        const dropRes = rollDungeonLootDrop({
          dungeonId: run.dungeonId,
          difficulty: run.difficulty,
          playerLevel: member.level,
          preferredClassId: memberClassId,
          hardcore: run.hardcore,
          rng,
        });
        const dropInstance = dropRes?.item ? { ...dropRes.item } : null;
        rewardsByPlayer[member.id] = {
          exp: reward.expPerMember,
          gold: reward.goldPerMember,
          loot: dropInstance,
          friendCount,
          friendBonusPct: Math.round(reward.friendExpBonus * 100),
        };
        if (isLocal) {
          this.inv.gold += reward.goldPerMember;
          this.gainXp(reward.expPerMember);
          if (dropInstance) {
            const added = this.inv.addItem(dropInstance.defId, dropInstance.qty, dropInstance.enhanceLevel);
            if (!added) {
              this.inv.stash.push({ ...dropInstance });
            } else {
              const placed = this.inv.bag[this.inv.bag.length - 1];
              if (placed && placed.defId === dropInstance.defId && dropInstance.requiredLevel) {
                placed.requiredLevel = dropInstance.requiredLevel;
              }
            }
          }
          const fNote = reward.friendExpBonus > 0 ? ` (+${Math.round(reward.friendExpBonus * 100)}% Bạn Bè)` : "";
          this.recordAchievementCounter("dungeonsCleared", 1, false);
          this.evaluateAchievements(false);
          this.ui.onToast(
            `🏆 VƯỢT ẢI ${dDef.name}! +${reward.expPerMember} EXP${fNote}, +${reward.goldPerMember} G${dropInstance ? ` & ${ITEMS[dropInstance.defId]?.name ?? dropInstance.defId}` : ""}!`,
            "epic"
          );
        }
      }

      if (this.coop.isConnected && this.coop.isHost) {
        this.coop.send({
          type: "dungeon_clear",
          instanceId: run.privateInstanceId ?? run.runId,
          dungeonId: run.dungeonId,
          difficulty: run.difficulty,
          hardcore: run.hardcore,
          state: this.syncedDungeonState,
          rewardsByPlayer,
          shisaBonusClaimed: shisaDefeated,
        });
      }
      this.saveGame(false);
    } else if (this.coop.isConnected && this.coop.isHost) {
      this.coop.send({ type: "dungeon_state", state: this.syncedDungeonState });
    }
    this.ui.onHudUpdate();
    return res;
  }

  claimActiveShisaBonus(): boolean {
    if (!this.activeShisaEntity || this.activeShisaEntity.claimed) return false;
    this.activeShisaEntity.claimed = true;
    this.recordAchievementCounter("shisaClaimed", 1);
    const bonusGold = 180;
    const bonusXp = 220;
    this.inv.gold += bonusGold;
    this.gainXp(bonusXp);
    this.player.hp = this.player.maxHp;
    sfx.playHiddenUnlock();
    this.vfx.spawnPooled("collect-burst-legendary", { x: this.activeShisaEntity.x, y: this.activeShisaEntity.y - 6 });
    this.ui.onToast(
      `🍗 Hạ Khô Gà Shisa! +${bonusGold}G, +${bonusXp} EXP, hồi 100% HP & +50% Drop Hiếm cuối ải!`,
      "epic"
    );
    this.ui.onHudUpdate();
    return true;
  }

  advanceActiveDungeonRoom() {
    if (!this.activeDungeonRun) return { ok: false, reason: "Không có hầm ngục đang chạy." };
    const res = this.activeDungeonRun.advanceToNextRoom();
    if (res.ok) {
      this.syncedDungeonState = this._serializeDungeonRunState(this.activeDungeonRun);
      if (this.coop.isConnected && this.coop.isHost) {
        this.coop.send({ type: "dungeon_state", state: this.syncedDungeonState });
      }
      this.ui.onHudUpdate();
    } else if (res.reason) {
      this.ui.onToast(res.reason, "warn");
    }
    return res;
  }

  recordDungeonDeath(memberId = this.coop.localId) {
    const run = this.activeDungeonRun;
    if (!run) return null;
    const res = run.recordMemberDeath(memberId);
    this.syncedDungeonState = this._serializeDungeonRunState(run);
    if (this.coop.isConnected) {
      if (run.privateInstanceId) {
        this.coop.sendWs({ op: "dungeon_member_death", instanceId: run.privateInstanceId });
      }
      if (this.coop.isHost) {
        this.coop.send({ type: "dungeon_state", state: this.syncedDungeonState });
      }
    }
    if (res.failed) {
      this.ui.onToast(
        run.hardcore
          ? "💀 HARDCORE THẤT BẠI: Đội chỉ có 1 mạng duy nhất trong chế độ Hardcore!"
          : "💀 Đội đã hết mạng trong Hầm Ngục!",
        "warn"
      );
      this.exitDungeonRun(true);
    } else {
      this.ui.onToast(`⚠ Còn ${res.teamLivesRemaining} mạng đội trong Hầm Ngục!`, "warn");
    }
    this.ui.onHudUpdate();
    return res;
  }

  exitDungeonRun(failed = false) {
    const prevState = this.activeDungeonRun
      ? this._serializeDungeonRunState(this.activeDungeonRun)
      : this.syncedDungeonState;
    this.activeDungeonRun = null;
    this.syncedDungeonState = null;
    this.activeShisaEntity = null;
    if (!failed && this.coop.isConnected && this.coop.isHost && prevState) {
      this.coop.send({
        type: "dungeon_state",
        state: {
          ...prevState,
          status: "failed",
          privateInstanceId: null,
          teamLivesRemaining: Math.max(1, prevState.teamLivesRemaining),
        },
      });
    }
    if (failed) {
      this._respawnPlayerAfterDefeat();
    }
    this.ui.onHudUpdate();
  }

  private _serializeDungeonRunState(
    run: DungeonRunController,
    overrideInstanceId?: string
  ): DungeonNetRunState {
    return {
      runId: run.runId,
      dungeonId: run.dungeonId,
      difficulty: run.difficulty,
      hardcore: run.hardcore,
      seed: run.seed,
      privateInstanceId: overrideInstanceId ?? run.privateInstanceId,
      currentRoomIndex: run.currentRoomIndex,
      totalRooms: run.rooms.length,
      teamLivesRemaining: run.teamLivesRemaining,
      initialTeamLives: run.initialTeamLives,
      status: run.status,
      shisaSpawnedThisRun: run.shisaSpawnedThisRun,
      shisaSpawn: run.shisaSpawn,
      partyMemberIds: [...run.partyMemberIds],
      roomsState: run.rooms.map((r) => ({
        roomIndex: r.roomIndex,
        unlocked: r.unlocked,
        cleared: r.cleared,
        portalUnlocked: r.portalUnlocked,
      })),
    };
  }

  enterTradingLobby(tierId: TradingLobbyTierId): { ok: boolean; reason?: string; instanceId?: string } {
    const lv = this.player?.level ?? 1;
    const check = canEnterTradingLobby(lv, tierId);
    if (!check.allowed || !check.tier) {
      const reason = check.reason ?? "Chưa đủ cấp vào Sảnh Giao Dịch này.";
      this.ui.onToast(`🔒 ${reason}`, "warn");
      return { ok: false, reason };
    }
    const instanceId = `trd_${check.tier.id}_local`;
    this.activeTradingLobbyTierId = check.tier.id;
    this.activeTradingLobbyInstanceId = instanceId;
    if (this.coop.isConnected) {
      this.coop.send({
        type: "trading_lobby_tier",
        playerId: this.coop.localId,
        tierId: check.tier.id,
        minLevel: check.tier.minLevel,
        instanceId,
        ok: true,
      });
      this.coop.sendWs({
        op: "trading_lobby_enter",
        tierId: check.tier.id,
        playerLevel: lv,
      });
    }
    this.ui.onToast(`🏛 Đã vào ${check.tier.name} (Cấp ${check.tier.minLevel}+)!`, "good");
    this.ui.onHudUpdate();
    return { ok: true, instanceId };
  }

  getUnlockedTradingLobbies() {
    return getUnlockedTradingLobbies(this.player?.level ?? 1);
  }

  getFriendIds(): string[] {
    return Array.from(this.friendIds);
  }

  setFriends(friendIds: string[]) {
    this.friendIds = new Set(
      friendIds
        .map((id) => id.trim())
        .filter((id) => id.length > 0 && id !== this.coop.localId)
        .slice(0, 50)
    );
    if (this.coop.isConnected) {
      const list = this.getFriendIds();
      this.coop.send({ type: "friend_sync", playerId: this.coop.localId, friendIds: list });
      this.coop.sendWs({ op: "friend_sync", friendIds: list });
    }
    this.saveGame(false);
    this.ui.onHudUpdate();
  }

  addFriend(friendId: string): boolean {
    const clean = friendId.trim();
    if (!clean || clean === this.coop.localId || this.friendIds.has(clean)) return false;
    this.friendIds.add(clean);
    this.setFriends(this.getFriendIds());
    return true;
  }

  removeFriend(friendId: string): boolean {
    if (!this.friendIds.delete(friendId)) return false;
    this.setFriends(this.getFriendIds());
    return true;
  }

  getAvailableAbilityIds(): WeaponSkillId[] {
    return this.inv.getAvailableAbilityIds(this.player.classId);
  }

  getEquippedAbilityId(): WeaponSkillId | null {
    return this.inv.getEquippedAbilityId();
  }

  setEquippedAbilityId(abilityId: WeaponSkillId | null): { ok: boolean; reason?: string } {
    const res = this.inv.setEquippedAbilityId(abilityId, this.player.classId);
    if (!res.ok) {
      if (res.reason) this.ui.onToast(`🔒 ${res.reason}`, "warn");
      return { ok: false, reason: res.reason };
    }
    this.saveGame(false);
    this.ui.onHudUpdate();
    return { ok: true };
  }

  /** Advances Gateway presence, Co-op state sync and 60FPS remote interpolation. */
  tickNetwork(dt: number) {
    if (!this.running) return;

    for (let i = this.activePingBeacons.length - 1; i >= 0; i--) {
      const beacon = this.activePingBeacons[i]!;
      beacon.ttl -= dt;
      if (beacon.ttl <= 0) {
        const last = this.activePingBeacons.length - 1;
        if (i !== last) this.activePingBeacons[i] = this.activePingBeacons[last]!;
        this.activePingBeacons.pop();
      }
    }
    for (let i = this.activeEmoteBubbles.length - 1; i >= 0; i--) {
      const bubble = this.activeEmoteBubbles[i]!;
      bubble.ttl -= dt;
      if (bubble.ttl <= 0) {
        const last = this.activeEmoteBubbles.length - 1;
        if (i !== last) this.activeEmoteBubbles[i] = this.activeEmoteBubbles[last]!;
        this.activeEmoteBubbles.pop();
      }
    }

    if (!this.player.downed && this.coopSharedLoot.getParcelsForMap(this.currentMapId).length > 0) {
      this.tryClaimNearestSharedParcel(false);
    }

    if ((!this.coop.isConnected || this.coop.isHost) && this.coopActivities.state?.status === "active") {
      const hostiles = this._hostilesScratch;
      hostiles.length = 0;
      const enemies = this.spawner.enemies;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i]!;
        if (e.hp <= 0) continue;
        let slot = this._hostilesPool[hostiles.length];
        if (!slot) {
          slot = { x: e.x, y: e.y };
          this._hostilesPool.push(slot);
        } else {
          slot.x = e.x;
          slot.y = e.y;
        }
        hostiles.push(slot);
      }
      this.coopActivities.updateHost(dt, this._collectCoopHeroActors(), hostiles);
      if (this.coop.isConnected && this.coop.isHost) {
        this.coopActivitySyncTimer += dt;
        if (this.coopActivitySyncTimer >= 0.14) {
          this.coopActivitySyncTimer = 0;
          this.coop.send({
            type: "coop_activity_state",
            state: this.coopActivities.state,
          });
        }
      }
    }

    if (this.remotePlayers.size > 0 || this.publicPlayers.size > 0) {
      const alpha = Math.min(1, dt * 14);
      for (const rp of this.remotePlayers.values()) {
        rp.renderX += (rp.snap.x - rp.renderX) * alpha;
        rp.renderY += (rp.snap.y - rp.renderY) * alpha;
      }
      for (const pp of this.publicPlayers.values()) {
        pp.renderX += (pp.snap.x - pp.renderX) * alpha;
        pp.renderY += (pp.snap.y - pp.renderY) * alpha;
      }
    }

    if (this.gateway.status === "connected") {
      this.gatewayPresenceTimer += dt;
      if (this.gatewayPresenceTimer >= 0.1) {
        this.gatewayPresenceTimer = 0;
        this.gateway.sendPresence(this._buildLocalPlayerSnapshot(), this.currentMapId);
      }
    }
    if (this.publicPlayers.size > 0) {
      for (const [pubId, pub] of this.publicPlayers) {
        if (this.time - pub.lastSeen > 12) {
          this.publicPlayers.delete(pubId);
        }
      }
    }

    if (!this.coop.isConnected) return;
    this.netPlayerTimer += dt;
    if (this.netPlayerTimer >= 0.05) {
      this.netPlayerTimer = 0;
      this.coop.send({
        type: "player_state",
        mapId: this.currentMapId,
        player: this._buildLocalPlayerSnapshot(),
      });
    }

    if (this.coop.isHost) {
      this.netWorldTimer += dt;
      if (this.netWorldTimer >= 0.062) {
        this.netWorldTimer = 0;
        this.netWorldSyncTick = (this.netWorldSyncTick + 1) % 16;
        const totemsOut = this._totemsNetScratch;
        totemsOut.length = 0;
        for (let i = 0; i < this.spawner.arenaTotems.length; i++) {
          const t = this.spawner.arenaTotems[i]!;
          let slot = this._totemsNetPool[i];
          if (!slot) {
            slot = { uid: t.uid, element: t.element, x: t.x, y: t.y, lit: t.lit };
            this._totemsNetPool.push(slot);
          } else {
            slot.uid = t.uid;
            slot.element = t.element;
            slot.x = t.x;
            slot.y = t.y;
            slot.lit = t.lit;
          }
          totemsOut.push(slot);
        }
        this.coop.send({
          type: "world_state",
          mapId: this.currentMapId,
          enemies: this._buildEnemySnapshots(this.netWorldSyncTick === 0),
          totems: totemsOut,
          enemyProjectiles: this._buildEnemyProjectileSnapshots(),
          hazards: this._buildHazardSnapshots(),
          bossLock: this.activeBossLock,
        });
      }
    }
  }

  /** Fast Travel from World Map [M] to a discovered map or unlocked waypoint. */
  fastTravelTo(wpId: string) {
    if (this.activeBossLock) {
      sfx.playForgeFail();
      this.ui.onToast(`🔒 Không thể Dịch Chuyển khi đang bị phong ấn trong lãnh địa ${this.activeBossLock.bossName}!`, "warn");
      return;
    }
    const legacyWaypoint = WAYPOINTS.find((waypoint) => waypoint.id === wpId);
    if (legacyWaypoint && this.colorSys.unlockedWaypoints.has(wpId)) {
      this._fastTravelToMapPoint(legacyWaypoint.biome, wpId);
      return;
    }

    for (const mapId of Object.keys(EXPANSION_MAPS) as ExpansionMapId[]) {
      const map = EXPANSION_MAPS[mapId];
      if (!map.waypoints.some((waypoint) => waypoint.id === wpId)) continue;
      this.fastTravelToMapWaypoint(mapId, wpId);
      return;
    }
  }

  fastTravelToMap(mapId: MapId) {
    if (this.activeBossLock) {
      this.ui.onToast(`🔒 Không thể dịch chuyển khi đang bị phong ấn trong lãnh địa ${this.activeBossLock.bossName}!`, "warn");
      return;
    }
    if (!this.discoveredMapIds.has(mapId)) {
      this.ui.onToast("Bản đồ này chưa được khám phá.", "warn");
      return;
    }
    if (!canEnterMap(mapId, this.player.level)) {
      this.ui.onToast(getMapEntryWarning(mapId, this.player.level) ?? "Chưa đủ cấp để đến bản đồ này.", "warn");
      return;
    }
    if (mapId === "dungeon_sanctum") {
      const check = evaluatePortalAccess({
        portalId: PORTAL_UNLOCK_RULES.town_to_dungeon.portalId,
        playerLevel: this.player.level,
        gold: this.inv.gold,
        stats: {
          atk: this.player.atk,
          mag: this.player.mag,
          def: this.player.def,
          maxHp: this.player.maxHp,
        },
        unlockedPortalIds: this.unlockedPortalIds,
        defeatedBossIds: this.defeatedBossIds,
        getItemCount: (id) => this.inv.countItem(id),
      });
      if (!check.allowed) {
        this.ui.onToast(`🔒 Cổng Thánh Điện: ${check.missingReasons.slice(0, 3).join(" · ")}`, "warn");
        return;
      }
    }

    const map = MAP_CATALOG[mapId];
    if ("spawnPoint" in map) {
      const unlocked = this.unlockedMapWaypointsByMap.get(mapId) ?? new Set<string>();
      unlocked.add(map.respawnWaypointId);
      this.unlockedMapWaypointsByMap.set(mapId, unlocked);
      const waypoint = map.waypoints.find((candidate) => unlocked.has(candidate.id)) ?? map.waypoints[0];
      this._fastTravelToMapPoint(mapId, waypoint.id);
      return;
    }

    const waypoint = WAYPOINTS.find((candidate) => candidate.biome === map.biome);
    if (!waypoint) {
      this.ui.onToast(`Không thể dịch chuyển: ${map.name} chưa có điểm đến.`, "warn");
      return;
    }
    this._fastTravelToMapPoint(mapId, waypoint.id);
  }

  fastTravelToMapWaypoint(mapId: MapId, waypointId: string) {
    if (this.activeBossLock) {
      this.ui.onToast(`🔒 Không thể dịch chuyển khi đang bị phong ấn trong lãnh địa ${this.activeBossLock.bossName}!`, "warn");
      return;
    }
    if (!this.discoveredMapIds.has(mapId)) {
      this.ui.onToast("Bản đồ này chưa được khám phá.", "warn");
      return;
    }
    const map = MAP_CATALOG[mapId];
    if (!canEnterMap(mapId, this.player.level)) {
      this.ui.onToast(getMapEntryWarning(mapId, this.player.level) ?? "Chưa đủ cấp để đến bản đồ này.", "warn");
      return;
    }
    if (mapId === "dungeon_sanctum") {
      const check = evaluatePortalAccess({
        portalId: PORTAL_UNLOCK_RULES.town_to_dungeon.portalId,
        playerLevel: this.player.level,
        gold: this.inv.gold,
        stats: {
          atk: this.player.atk,
          mag: this.player.mag,
          def: this.player.def,
          maxHp: this.player.maxHp,
        },
        unlockedPortalIds: this.unlockedPortalIds,
        defeatedBossIds: this.defeatedBossIds,
        getItemCount: (id) => this.inv.countItem(id),
      });
      if (!check.allowed) {
        this.ui.onToast(`🔒 Cổng Thánh Điện: ${check.missingReasons.slice(0, 3).join(" · ")}`, "warn");
        return;
      }
    }
    if ("spawnPoint" in map) {
      if (!map.waypointIds.includes(waypointId) || !this.unlockedMapWaypointsByMap.get(mapId)?.has(waypointId)) return;
    } else if (!map.waypointIds.includes(waypointId) || !this.colorSys.unlockedWaypoints.has(waypointId)) {
      return;
    }
    this._fastTravelToMapPoint(mapId, waypointId);
  }

  isMapWaypointUnlocked(mapId: MapId, waypointId: string): boolean {
    const map = MAP_CATALOG[mapId];
    return "spawnPoint" in map
      ? map.waypointIds.includes(waypointId) && (this.unlockedMapWaypointsByMap.get(mapId)?.has(waypointId) ?? false)
      : map.waypointIds.includes(waypointId) && this.colorSys.unlockedWaypoints.has(waypointId);
  }

  getCurrentMapId(): string {
    return this.currentMapId;
  }

  getDefeatedBossIds(): ReadonlySet<string> {
    return this.defeatedBossIds;
  }

  getDungeonChallengeTier(): number {
    return this.dungeonChallengeTier;
  }

  openStatsPanel(): void {
    this.setModal("inventory");
  }

  applyRegionalBuff(buff: RegionalBuffPayload): void {
    if (!this.player) return;
    if (buff.healPct && buff.healPct > 0) {
      const heal = Math.round(this.player.maxHp * buff.healPct);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
      this.player.stamina = this.player.maxStamina;
      this.player.exhausted = false;
    }
    if (buff.speedPct && buff.durationSec > 0) {
      this.player.speedBuffTime = Math.max(this.player.speedBuffTime, buff.durationSec);
      this.player.speedBuffPct = Math.max(this.player.speedBuffPct, buff.speedPct);
      this.vfx.spawnLive("status/haste", { x: this.player.x, y: this.player.y, follow: this.player, maxLife: 1.1 });
    }
    if ((buff.atkPct || buff.critBonus) && buff.durationSec > 0) {
      this.player.atkBuffTime = Math.max(this.player.atkBuffTime, buff.durationSec);
      this.player.atkBuffPct = Math.max(this.player.atkBuffPct, buff.atkPct ?? 0);
      this.player.atkBuffCrit = Math.max(this.player.atkBuffCrit, buff.critBonus ?? 0);
      this.vfx.spawnLive("pixtel/overdrive-aura", { x: this.player.x, y: this.player.y, follow: this.player, maxLife: 1.1 });
    }
    if ((buff.defPct || buff.shieldSec) && (buff.durationSec > 0 || (buff.shieldSec ?? 0) > 0)) {
      const defDur = buff.durationSec > 0 ? buff.durationSec : (buff.shieldSec ?? 8);
      this.player.defBuffTime = Math.max(this.player.defBuffTime, defDur);
      this.player.defBuffPct = Math.max(this.player.defBuffPct, buff.defPct ?? 0.2);
      if (buff.shieldSec && buff.shieldSec > 0) {
        this.player.aegisTime = Math.max(this.player.aegisTime, buff.shieldSec);
      }
      this.vfx.spawnLive("impacts/shield-block", { x: this.player.x, y: this.player.y, follow: this.player, maxLife: 1.0 });
    }
    if (buff.goldPct && buff.durationSec > 0) {
      this.player.goldBuffTime = Math.max(this.player.goldBuffTime ?? 0, buff.durationSec);
      this.player.goldBuffPct = Math.max(this.player.goldBuffPct ?? 0, buff.goldPct);
    }
    this.vfx.spawnPooled("waypoint-pillar", { x: this.player.x, y: this.player.y });
    this.ui.onToast(`✦ ${buff.label}`, "epic");
    this.ui.onHudUpdate();
  }

  /** Gold Sink at Mira Merchant Shop: purchase a 5-minute Combat & Treasure Blessing with Gold. */
  buyGoldBlessing(kind: "hunter" | "bastion"): { ok: boolean; reason?: string; cost: number } {
    const offers: Record<"hunter" | "bastion", { cost: number; payload: RegionalBuffPayload }> = {
      hunter: {
        cost: 120,
        payload: {
          id: "gold_blessing_hunter",
          label: "Chúc Phúc Săn Báu (5 phút: +15% ATK, +10% SPD, +10% Crit, +25% Vàng rơi)",
          durationSec: 300,
          atkPct: 0.15,
          speedPct: 0.1,
          critBonus: 10,
          goldPct: 0.25,
          healPct: 1.0,
        },
      },
      bastion: {
        cost: 100,
        payload: {
          id: "gold_blessing_bastion",
          label: "Chúc Phúc Pháo Đài (5 phút: +25% DEF, Khiên 12s, Hồi đầy 100% HP)",
          durationSec: 300,
          defPct: 0.25,
          shieldSec: 12,
          healPct: 1.0,
        },
      },
    };
    const offer = offers[kind];
    if (this.inv.gold < offer.cost) {
      return {
        ok: false,
        cost: offer.cost,
        reason: `Cần ${offer.cost}G để nhận chúc phúc (hiện có ${this.inv.gold}G).`,
      };
    }
    this.inv.gold -= offer.cost;
    sfx.playBuy();
    this.applyRegionalBuff(offer.payload);
    this.saveGame(false);
    return { ok: true, cost: offer.cost };
  }

  respawnDefeatedBosses(): number {
    const count = this.defeatedBossIds.size;
    if (count === 0) {
      this.ui.onToast("Chưa có Thủ Lĩnh nào bị đánh bại để tái triệu hồi.", "info");
      return 0;
    }
    this.defeatedBossIds.clear();
    this.spawner.reset(
      Array.from(this.openedChestsByMap.get(this.currentMapId) ?? []),
      Array.from(this.colorSys.unlockedWaypoints),
      this.currentMapId,
      this.defeatedBossIds,
      this.dungeonChallengeTier
    );
    this.vfx.spawnPooled("portal-void", { x: this.player.x, y: this.player.y });
    this.saveGame(false);
    this.ui.onHudUpdate();
    this.ui.onToast(`⚔️ Đã tái triệu hồi ${count} Thủ Lĩnh thế giới!`, "epic");
    return count;
  }

  setDungeonChallengeTier(tier: 1 | 2 | 3): void {
    this.dungeonChallengeTier = tier;
    if (this.currentMapId === "dungeon_sanctum" && !this.activeBossLock) {
      this.spawner.reset(
        Array.from(this.openedChestsByMap.get("dungeon_sanctum") ?? []),
        Array.from(this.colorSys.unlockedWaypoints),
        "dungeon_sanctum",
        this.defeatedBossIds,
        tier
      );
    }
    this.saveGame(false);
    this.ui.onHudUpdate();
    this.ui.onToast(`🏛️ Đã đặt Độ Khó Thánh Điện: Tầng ${tier}!`, "good");
  }

  applyDungeonBlessing(kind: "fury" | "bastion" | "swiftness"): void {
    const map: Record<"fury" | "bastion" | "swiftness", RegionalBuffPayload> = {
      fury: {
        id: "blessing_fury",
        label: "Chúc Phúc Cuồng Chiến (+18% ATK, +12% Crit · 120s)",
        durationSec: 120,
        atkPct: 0.18,
        critBonus: 12,
      },
      bastion: {
        id: "blessing_bastion",
        label: "Chúc Phúc Pháo Đài (+25% DEF, Khiên 10s, +35% HP · 120s)",
        durationSec: 120,
        defPct: 0.25,
        shieldSec: 10,
        healPct: 0.35,
      },
      swiftness: {
        id: "blessing_swiftness",
        label: "Chúc Phúc Thần Tốc (+18% SPD, +15% Crit, +25% HP · 120s)",
        durationSec: 120,
        speedPct: 0.18,
        critBonus: 15,
        healPct: 0.25,
      },
    };
    this.applyRegionalBuff(map[kind]);
  }

  private _fastTravelToMapPoint(mapId: MapId, waypointId: string) {
    const map = MAP_CATALOG[mapId];
    const openedChestIds = this.spawner.chests
      .filter((chest) => chest.state === "opened")
      .map((chest) => chest.campId);
    this.openedChestsByMap.set(this.currentMapId, new Set(openedChestIds));

    if ("spawnPoint" in map) {
      const waypoint =
        map.waypoints.find((candidate) => candidate.id === waypointId) ??
        map.waypoints.find((candidate) => candidate.id === map.respawnWaypointId);
      if (!waypoint) {
        this.ui.onToast(`Không thể dịch chuyển: ${map.name} chưa có điểm đến.`, "warn");
        return;
      }
      const unlocked = this.unlockedMapWaypointsByMap.get(mapId) ?? new Set<string>();
      unlocked.add(map.respawnWaypointId);
      this.unlockedMapWaypointsByMap.set(mapId, unlocked);
      this.world = new WorldMap(map.id);
      this.spawner.reset(
        Array.from(this.openedChestsByMap.get(mapId) ?? []),
        Array.from(this.colorSys.unlockedWaypoints),
        map.id,
        this.defeatedBossIds,
        this.dungeonChallengeTier
      );
      this.player.x = waypoint.tx * TILE_SIZE + 8;
      this.player.y = (waypoint.ty + 1) * TILE_SIZE + 8;
      this.player.respawnWaypointId = waypoint.id;
    } else {
      const waypoint =
        WAYPOINTS.find((candidate) => candidate.id === waypointId) ??
        WAYPOINTS.find((candidate) => candidate.biome === map.biome);
      if (!waypoint) {
        this.ui.onToast(`Không thể dịch chuyển: ${map.name} chưa có điểm đến.`, "warn");
        return;
      }
      if (this.world.mapId) this.world = new WorldMap();
      this.spawner.reset(
        Array.from(this.openedChestsByMap.get(mapId) ?? []),
        Array.from(this.colorSys.unlockedWaypoints),
        mapId,
        this.defeatedBossIds,
        this.dungeonChallengeTier
      );
      this.player.x = waypoint.tx * TILE_SIZE + 8;
      this.player.y = (waypoint.ty + 1) * TILE_SIZE + 8;
      this.player.respawnWaypointId = waypoint.id;
    }

    this.player.hp = this.player.maxHp;
    this.player.stamina = this.player.maxStamina;
    this.player.invuln = Math.max(this.player.invuln, 0.8);
    this.projectiles.length = 0;
    this._syncMapState();
    this._snapCamera();
    this.tileRenderer.syncOverviewMap(this.world, this.colorSys);
    this.mapLoadingName = map.name;
    this.mapLoadingTimer = 0.65;
    this.gateway.sendPresence(this._buildLocalPlayerSnapshot(), this.currentMapId);
    this.setModal(null);
    sfx.playWaypoint();
    this.vfx.spawnPooled("waypoint-pillar", { x: this.player.x, y: this.player.y });
    this.vfx.spawnPooled("waypoint-pad", { x: this.player.x, y: this.player.y, layer: "back" });
    this.ui.onToast(`Dịch chuyển tới ${map.name} — Đã hồi đầy HP & Thể Lực!`, "good");
    this.saveGame(false);
    this.ui.onHudUpdate();
  }

  /** Uses quick consumable hotkey 1, 2, 3, or 4 (automatically picks highest-tier item in that group). */
  useConsumableSlot(slot1Based: 1 | 2 | 3 | 4) {
    if (!this.running || this.activeModal !== null || this.player.downed) return;
    if (!this._checkTutorialActionGate("potion")) return;
    const group = this.inv.getHotkeyGroupForSlot(slot1Based);
    const bestId = this.inv.findBestConsumableForGroup(group);
    if (!bestId) {
      const grpInfo = CONSUMABLE_GROUP_LABELS[group];
      this.ui.onToast(`Đã hết vật phẩm nhóm ${grpInfo.label}! Mua thêm tại Thương Nhân Mira.`, "warn");
      return;
    }
    this.useConsumableById(bestId);
  }

  useConsumableById(defId: string): boolean {
    if (this.player.downed) return false;
    const def = ITEMS[defId];
    if (!def || def.category !== "consumable") return false;
    if (def.consumableKind === "fate_die") {
      this.ui.onToast(
        "🎲 Hãy mang Xúc Xắc Đổi Mệnh tới Lò Rèn (Thợ Rèn Kael) để reroll chỉ số phụ trang bị!",
        "info"
      );
      return false;
    }
    if (def.consumableKind === "rename_ticket") {
      this.ui.onRequestRename?.();
      return false;
    }
    if (def.consumableKind === "mirage_vial") {
      if (!this.inv.consumeItem(defId, 1)) {
        this.ui.onToast(`Đã hết ${def.name}!`, "warn");
        return false;
      }
      this.itemEffects.onUseConsumable(this._makeCombatContext(), def);
      this.ui.onToast(`🌫 Đã uống ${def.name}: Tàng hình 2.5s (mất aggro) & +40% tốc chạy!`, "good");
      this.ui.onHudUpdate();
      return true;
    }
    if (def.consumableKind === "undying_charm") {
      this.ui.onToast(
        "Bùa Hộ Mệnh Bất Diệt tự động kích hoạt khi HP về 0! (Hãy giữ sẵn trong Túi đồ)",
        "info"
      );
      return false;
    }
    const isHpPot = def.consumableKind === "hp_potion" || def.consumableSpec?.group === "hp";
    if (isHpPot && (this.player.potCd ?? 0) > 0) {
      sfx.playUiClick();
      this.ui.onToast(`Bình máu đang hồi (${(this.player.potCd ?? 0).toFixed(1)}s)!`, "warn");
      return false;
    }
    if (!this.inv.consumeItem(defId, 1)) {
      this.ui.onToast(`Đã hết ${def.name}! Mua thêm tại Thương Nhân Mira.`, "warn");
      return false;
    }
    if (isHpPot) {
      this.player.potCd = 2.5;
    }

    if (def.consumableKind === "chroma_coating") {
      this.player.coatingTime = def.consumableSpec?.durationSec ?? 25.0;
      this.player.bleachDebuffTime = 0;
      this.vfx.spawnLive("pixtel/overdrive-aura", { x: this.player.x, y: this.player.y, follow: this.player, maxLife: 1.2 });
      this.vfx.spawnDamageText(this.player.x, this.player.y - 12, `CHROMA COATING!`, { color: "#ff66d8", crit: true });
      sfx.playOverdrive();
      this.ui.onToast(`Đã phủ ${def.name} (+20% ELEM & xoay vòng nguyên tố)!`, "good");
      this.ui.onHudUpdate();
      return true;
    }

    const spec = def.consumableSpec;
    if (spec) {
      if (spec.hpPct && spec.hpPct > 0) {
        const heal = Math.round(this.player.maxHp * spec.hpPct);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
        this.vfx.spawnPooled(spec.hpPct >= 0.9 ? "heal-aoe" : "heal-burst", { x: this.player.x, y: this.player.y - 6 });
        this.vfx.spawnDamageText(this.player.x, this.player.y - 12, `+${heal} HP`, {
          color: "#44ee88",
          crit: spec.hpPct >= 0.65,
        });
        if (this.inTutorialDojo && this.tutorialStep === 5 && this.tutorialDojoSubPhase === "potion") {
          // Free training potion refund + spawn Sparring Slime!
          this.inv.addItem(defId, 1, 0);
          this.player.hp = this.player.maxHp;
          this.player.potCd = 0;
          this.tutorialDojoSubPhase = "sparring";
          this._spawnTutorialDummy(TUTORIAL_DOJO_SPOTS.sparringSlime.x, TUTORIAL_DOJO_SPOTS.sparringSlime.y, {
            hp: 68,
            isSparring: true,
          });
          this.vfx.spawnDamageText(this.player.x, this.player.y - 24, "✓ HỒI MÁU! HẠ SLIME TẬP SỰ!", {
            color: "#6effa8",
            crit: true,
          });
          this.ui.onHudUpdate();
        }
      }
      if (spec.staminaPct && spec.staminaPct > 0) {
        const resMeta = getClassDef(this.player.classId).resource;
        this.player.stamina = this.player.maxStamina;
        this.player.staminaRegenDelay = 0;
        this.player.exhausted = false;
        this.player.dashCd = 0;
        if (spec.group === "stamina") {
          const trim = spec.staminaPct >= 1.0 ? 2.0 : 1.0;
          this.player.skillCd = Math.max(0, this.player.skillCd - trim);
          this.vfx.spawnDamageText(this.player.x, this.player.y - 16, `+100% ${resMeta.name.toUpperCase()}!`, {
            color: resMeta.color,
            crit: true,
          });
        }
      }
      if (spec.speedPct && spec.durationSec) {
        this.player.speedBuffTime = Math.max(this.player.speedBuffTime, spec.durationSec);
        this.player.speedBuffPct = Math.max(this.player.speedBuffPct, spec.speedPct);
        this.vfx.spawnLive("status/haste", { x: this.player.x, y: this.player.y, follow: this.player, maxLife: 1.2 });
        this.vfx.spawnDamageText(this.player.x, this.player.y - 12, `HASTE +${Math.round(spec.speedPct * 100)}%`, {
          color: "#44ee88",
        });
      }
      if ((spec.atkPct || spec.critBonus) && spec.durationSec) {
        this.player.atkBuffTime = Math.max(this.player.atkBuffTime, spec.durationSec);
        this.player.atkBuffPct = Math.max(this.player.atkBuffPct, spec.atkPct ?? 0);
        this.player.atkBuffCrit = Math.max(this.player.atkBuffCrit, spec.critBonus ?? 0);
        this.vfx.spawnLive("pixtel/overdrive-aura", { x: this.player.x, y: this.player.y, follow: this.player, maxLife: 1.2 });
        this.vfx.spawnDamageText(this.player.x, this.player.y - 14, `ATK +${Math.round((spec.atkPct ?? 0) * 100)}%!`, {
          color: "#ffe066",
          crit: true,
        });
      }
      if ((spec.defPct || spec.shieldSec) && (spec.durationSec || spec.shieldSec)) {
        const dur = spec.shieldSec ?? spec.durationSec ?? 6;
        this.player.defBuffTime = Math.max(this.player.defBuffTime, spec.durationSec ?? dur);
        this.player.defBuffPct = Math.max(this.player.defBuffPct, spec.defPct ?? 0.35);
        this.player.aegisTime = Math.max(this.player.aegisTime, dur);
        this.vfx.spawnLive("impacts/shield-block", { x: this.player.x, y: this.player.y, follow: this.player, maxLife: 1.1 });
        this.vfx.spawnDamageText(this.player.x, this.player.y - 14, `AEGIS SHIELD!`, {
          color: "#5ef2ff",
          crit: true,
        });
      }
      if (spec.invulnSec && spec.invulnSec > 0) {
        this.player.invuln = Math.max(this.player.invuln, spec.invulnSec);
        this.vfx.spawnPooled("waypoint-pillar", { x: this.player.x, y: this.player.y });
      }
      if (spec.overdriveGain && spec.overdriveGain > 0) {
        this.player.overdrive = Math.min(100, this.player.overdrive + spec.overdriveGain);
        this.vfx.spawnDamageText(this.player.x, this.player.y - 20, `+${spec.overdriveGain}% [Q]!`, {
          color: "#ff66d8",
          crit: true,
        });
      }

      if (spec.group === "power" || (spec.overdriveGain ?? 0) > 0) sfx.playOverdrive();
      else if (spec.group === "aegis") sfx.playBlock();
      else sfx.playConsumable(spec.group);
      this.ui.onToast(`Đã dùng ${def.name}!`, "good");
    } else if (def.consumableKind === "hp_potion") {
      const heal = Math.round(this.player.maxHp * 0.45);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
      this.vfx.spawnPooled("heal-burst", { x: this.player.x, y: this.player.y - 6 });
      this.vfx.spawnDamageText(this.player.x, this.player.y - 12, `+${heal} HP`, { color: "#44ee88", crit: true });
      sfx.playConsumable("hp");
    }

    this.ui.onHudUpdate();
    return true;
  }

  /** Handles pressing [F] to interact with nearest NPC, Class Altar, Waypoint, Lore Tablet, Chest, or Equipment Loot. */
  interactNearest() {
    if (!this.running || this.activeModal !== null) return;
    if (this.inTutorialDojo) {
      if (this.tutorialStep === 5 && this.tutorialDojoSubPhase === "portal") {
        const dx = this.player.x - TUTORIAL_DOJO_SPOTS.exitPortal.x;
        const dy = this.player.y - TUTORIAL_DOJO_SPOTS.exitPortal.y;
        if (dx * dx + dy * dy <= 4096) {
          this._advanceTutorial("world_ui");
          return;
        }
      }
      this._checkTutorialActionGate("interact");
      return;
    }
    if (this.coop.isConnected && this._tryReviveNearby()) return;
    if (this.player.downed) return;
    if (this.activeShisaEntity && !this.activeShisaEntity.claimed) {
      const sdx = this.player.x - this.activeShisaEntity.x;
      const sdy = this.player.y - this.activeShisaEntity.y;
      if (sdx * sdx + sdy * sdy <= 1936 && this.claimActiveShisaBonus()) return;
    }
    if (this.tryClaimNearestSharedParcel(true)) return;
    const actSt = this.coopActivities.state;
    if (actSt && actSt.status === "active" && actSt.mapId === this.currentMapId) {
      let nearestNodeId: number | undefined;
      let bestD2 = 52 * 52;
      const px = this.player.x;
      const py = this.player.y;
      for (let i = 0; i < actSt.nodes.length; i++) {
        const node = actSt.nodes[i]!;
        const dx = px - node.x;
        const dy = py - node.y;
        if (Math.abs(dx) > 52 || Math.abs(dy) > 52) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 <= bestD2) {
          bestD2 = d2;
          nearestNodeId = node.id;
        }
      }
      const canAct =
        (actSt.kind === "logic_circuit" && nearestNodeId !== undefined) ||
        (actSt.kind === "pattern_puzzle" && nearestNodeId !== undefined) ||
        (actSt.kind === "capture_flag" && actSt.flagCarrierId === this.coop.localId);
      if (canAct) {
        sfx.playUiClick();
        if (!this.coop.isConnected || this.coop.isHost) {
          const myName = (this.coop.isConnected ? this.coop.playerName : this.player.name) || DEFAULT_HERO_NAME;
          if (
            this.coopActivities.interactNode(
              this.coop.localId,
              myName,
              this._collectCoopHeroActors(),
              nearestNodeId
            )
          ) {
            this.vfx.spawnPooled("collect-burst", { x: this.player.x, y: this.player.y - 4 });
            if (this.coop.isConnected && this.coop.isHost) {
              this.coop.send({ type: "coop_activity_state", state: this.coopActivities.state });
            }
            this.ui.onHudUpdate();
            return;
          }
        } else {
          this.coop.send({
            type: "coop_activity_action",
            playerId: this.coop.localId,
            playerName: this.coop.playerName,
            action:
              actSt.kind === "capture_flag"
                ? { kind: "pass_flag", x: Math.round(this.player.x), y: Math.round(this.player.y) }
                : { kind: "interact_node", nodeId: nearestNodeId ?? 0 },
          });
          return;
        }
      }
    }
    const t = this.nearestInteractable;
    if (!t) {
      const tradeCandidate = this.findNearestTradeCandidate();
      if (tradeCandidate) {
        void this.requestTradeWithPlayer(tradeCandidate.id, tradeCandidate.name);
        return;
      }
      this.recordAchievementCounter("emptyInteracts", 1);
      this._recordChronicle("missed_interaction");
      return;
    }
    this._advanceTutorial("world_ui");

    if (t.kind === "trial") {
      this._startTrial(t.challengeId);
      return;
    }

    if (t.kind === "npc") {
      sfx.playUiClick();
      this.setModal("dialogue", { npcId: t.npc.id });
      return;
    }

    if (t.kind === "altar") {
      sfx.playUiClick();
      this.setModal("class_select", { switching: true });
      return;
    }

    if (t.kind === "gacha_altar") {
      sfx.playBagOpen();
      this.setModal("gacha");
      return;
    }

    if (t.kind === "notice_board") {
      this.noticeBoardRead = true;
      sfx.playUiClick();
      this.setModal("journal");
      return;
    }

    if (t.kind === "stash_chest") {
      sfx.playChestOpen();
      this.setModal("stash");
      return;
    }

    if (t.kind === "waypoint") {
      this._activateWaypoint(t.wp);
      return;
    }

    if (t.kind === "map_waypoint") {
      const unlocked = this.unlockedMapWaypointsByMap.get(t.mapId) ?? new Set<string>();
      const isNew = !unlocked.has(t.waypoint.id);
      unlocked.add(t.waypoint.id);
      this.unlockedMapWaypointsByMap.set(t.mapId, unlocked);
      this.player.respawnWaypointId = t.waypoint.id;
      this.player.hp = this.player.maxHp;
      this.player.stamina = this.player.maxStamina;
      this.player.invuln = Math.max(this.player.invuln, 0.6);
      sfx.playWaypoint();
      this.vfx.spawnPooled("waypoint-pillar", { x: t.x, y: t.y });
      this.vfx.spawnPooled("waypoint-pad", { x: t.x, y: t.y, layer: "back" });
      this.ui.onToast(
        isNew
          ? `Đã kích hoạt ${t.waypoint.name} — hồi đầy HP & Thể Lực!`
          : `Hồi phục tại ${t.waypoint.name}.`,
        "good"
      );
      this.saveGame(false);
      this.ui.onHudUpdate();
      return;
    }

    if (t.kind === "portal") {
      this._useMapPortal(t.portal);
      return;
    }

    if (t.kind === "lore") {
      this._inspectLoreTablet(t.lore);
      return;
    }

    if (t.kind === "chest") {
      if (t.chest.state === "locked") {
        sfx.playForgeFail();
        this.ui.onToast("Rương bị khóa! Hãy tiêu diệt hết quái vật trong trại trước.", "warn");
        return;
      }
      if (t.chest.state === "unlocked") {
        const restoredBiome = this.colorSys.unlockedWaypoints.size > 0;
        const useServerChestLoot =
          this.lootClient.hasAccount &&
          Boolean(getMapSourceLootTable(this.currentMapId, "chest", t.chest.campId));
        const outcome = this.spawner.openChest(t.chest, this.vfx, this.player.classId, {
          mapId: this.currentMapId,
          playerLevel: this.player.level,
          luck: this._currentLootLuck(),
          restoredBiome,
          pityCounters: this.localLootPityCounters,
          deferLootToServer: useServerChestLoot,
        });
        t.chest.openedAt = this.time;
        if (useServerChestLoot) {
          this._requestAuthoritativeLoot({
            mapId: this.currentMapId,
            sourceKind: "chest",
            sourceId: t.chest.campId,
            x: t.chest.x,
            y: t.chest.y,
            restoredBiome,
          });
        } else if (outcome) {
          this.localLootPityCounters = { ...outcome.pityCounters };
        }
        sfx.playChestOpen();
        this.stats.chestsOpened += 1;
        const done = this.quests.recordEvent("open_chest", undefined, 1);
        for (const q of done) {
          sfx.playQuestComplete();
          this.ui.onToast(`Hoàn thành mục tiêu nhiệm vụ: ${q.title}!`, "good");
        }
        this.saveGame(false);
        this.ui.onHudUpdate();
      }
      return;
    }

    if (t.kind === "loot") {
      this._pickupGroundLoot(t.loot);
    }
  }

  private _formatPortalMissingReasons(portalId: string): string[] {
    const access = evaluatePortalAccess({
      portalId,
      playerLevel: this.player.level,
      gold: this.inv.gold,
      stats: {
        atk: this.player.atk,
        mag: this.player.mag,
        def: this.player.def,
        maxHp: this.player.maxHp,
      },
      unlockedPortalIds: this.unlockedPortalIds,
      defeatedBossIds: this.defeatedBossIds,
      getItemCount: (id) => this.inv.countItem(id),
    });
    const out: string[] = [];
    if (access.missingLevel !== null && access.rule) {
      out.push(`Cần Lv ${access.rule.minLevel}`);
    }
    for (const bossId of access.missingBossIds) {
      out.push(`Hạ ${ENEMIES[bossId]?.name ?? bossId}`);
    }
    for (const item of access.missingItems) {
      out.push(`${ITEMS[item.itemId]?.name ?? item.itemId} (${item.owned}/${item.required})`);
    }
    if (access.missingGold > 0 && access.rule?.minGold) {
      out.push(`${access.rule.minGold} Vàng`);
    }
    for (const statKey of access.failedStats) {
      if (statKey === "combatPower" && access.rule?.minStats?.minCombatPower !== undefined) {
        out.push(`Lực chiến >= ${access.rule.minStats.minCombatPower}`);
      } else if (statKey === "def" && access.rule?.minStats?.minDef !== undefined) {
        out.push(`DEF >= ${access.rule.minStats.minDef}`);
      } else if (statKey === "maxHp" && access.rule?.minStats?.minMaxHp !== undefined) {
        out.push(`MaxHP >= ${access.rule.minStats.minMaxHp}`);
      }
    }
    return out.length > 0 ? out : access.missingReasons;
  }

  private _useMapPortal(portal: MapPortalDefinition) {
    const access = evaluatePortalAccess({
      portalId: portal.id,
      playerLevel: this.player.level,
      gold: this.inv.gold,
      stats: {
        atk: this.player.atk,
        mag: this.player.mag,
        def: this.player.def,
        maxHp: this.player.maxHp,
      },
      unlockedPortalIds: this.unlockedPortalIds,
      defeatedBossIds: this.defeatedBossIds,
      getItemCount: (id) => this.inv.countItem(id),
    });
    if (!canEnterMap(portal.toMapId, this.player.level) || !access.allowed) {
      const reasons = this._formatPortalMissingReasons(portal.id);
      const levelWarn = getMapEntryWarning(portal.toMapId, this.player.level);
      const msg =
        reasons.length > 0
          ? `🔒 ${access.rule?.title ?? MAP_CATALOG[portal.toMapId].name}: ${reasons.join(" · ")}`
          : (levelWarn ?? "Không thể vào khu vực này.");
      this.ui.onToast(msg, "warn");
      return;
    }

    if (access.requiresUnlockAction && access.rule) {
      for (const reqItem of access.rule.requiredItems ?? []) {
        this.inv.consumeItem(reqItem.itemId, reqItem.qty);
      }
      if (access.rule.minGold && access.rule.minGold > 0) {
        this.inv.gold = Math.max(0, this.inv.gold - access.rule.minGold);
      }
      this.unlockedPortalIds.add(portal.id);
      this.vfx.spawnPooled("level-up", { x: this.player.x, y: this.player.y });
      this.ui.onToast(`🔓 Đã khai mở ${access.rule.title}!`, "epic");
    } else if (access.rule && !access.rule.alwaysCheckRequirements && !this.unlockedPortalIds.has(portal.id)) {
      this.unlockedPortalIds.add(portal.id);
    }

    const targetMap = MAP_CATALOG[portal.toMapId];
    const levelWarning = getMapEntryWarning(portal.toMapId, this.player.level);
    this.vfx.spawnPooled("portal-void", { x: this.player.x, y: this.player.y });
    const openedChestIds = this.spawner.chests
      .filter((chest) => chest.state === "opened")
      .map((chest) => chest.campId);
    this.openedChestsByMap.set(this.currentMapId, new Set(openedChestIds));
    if (isExpansionMapId(portal.toMapId)) {
      const expansionMap = EXPANSION_MAPS[portal.toMapId];
      const unlocked = this.unlockedMapWaypointsByMap.get(portal.toMapId) ?? new Set<string>();
      unlocked.add(expansionMap.respawnWaypointId);
      this.unlockedMapWaypointsByMap.set(portal.toMapId, unlocked);
      this.world = new WorldMap(portal.toMapId);
      this.spawner.reset(
        Array.from(this.openedChestsByMap.get(portal.toMapId) ?? []),
        Array.from(this.colorSys.unlockedWaypoints),
        portal.toMapId,
        this.defeatedBossIds,
        this.dungeonChallengeTier
      );
      const spawn = expansionMap.spawnPoint;
      this.player.x = spawn.tx * TILE_SIZE + 8;
      this.player.y = spawn.ty * TILE_SIZE + 8;
      this.player.respawnWaypointId = expansionMap.respawnWaypointId;
    } else {
      if (this.world.mapId) this.world = new WorldMap();
      const legacyMap = MAP_REGISTRY[portal.toMapId];
      const waypoint =
        (portal.destinationWaypointId
          ? WAYPOINTS.find((candidate) => candidate.id === portal.destinationWaypointId)
          : undefined) ??
        WAYPOINTS.find((candidate) => candidate.biome === legacyMap.biome);
      if (!waypoint) {
        this.ui.onToast(`Không thể chuyển bản đồ: thiếu điểm đến ${portal.destinationWaypointId ?? targetMap.id}.`, "warn");
        return;
      }
      this.spawner.reset(
        Array.from(this.openedChestsByMap.get(portal.toMapId) ?? []),
        Array.from(this.colorSys.unlockedWaypoints),
        portal.toMapId,
        this.defeatedBossIds,
        this.dungeonChallengeTier
      );
      this.player.x = waypoint.tx * TILE_SIZE + 8;
      this.player.y = waypoint.ty * TILE_SIZE + 8;
      this.player.respawnWaypointId = waypoint.id;
    }
    this.player.invuln = Math.max(this.player.invuln, 0.8);
    this.projectiles.length = 0;
    this._syncMapState();
    this._snapCamera();
    this.vfx.spawnPooled("portal-void", { x: this.player.x, y: this.player.y });
    this.tileRenderer.syncOverviewMap(this.world, this.colorSys);
    this.mapLoadingName = targetMap.name;
    this.mapLoadingTimer = 0.65;
    this.gateway.sendPresence(this._buildLocalPlayerSnapshot(), this.currentMapId);
    this.saveGame(false);
    this.ui.onToast(
      `${levelWarning ? `${levelWarning} ` : ""}Đã đến ${targetMap.name}.`,
      levelWarning ? "warn" : "info"
    );
    this.ui.onHudUpdate();
  }

  private _inspectLoreTablet(lore: LoreTabletDef) {
    const wx = lore.tx * TILE_SIZE + 8;
    const wy = lore.ty * TILE_SIZE + 8;
    const firstTime = !this.discoveredLore.has(lore.id);

    sfx.playLoreDecode(firstTime);
    if (firstTime) {
      this.discoveredLore.add(lore.id);
      this._recordChronicle("first_lore", false);
      this.colorSys.triggerWave(wx, wy, 92, 210);
      this.vfx.spawnPooled("collect-burst", { x: wx, y: wy - 6 });
      this.inv.gold += lore.rewardGold;
      if (lore.rewardItem) {
        this.inv.addItem(lore.rewardItem.defId, lore.rewardItem.qty, 0);
      }
      this.gainXp(lore.rewardXp);
      const done = this.quests.recordEvent("read_lore", lore.id, 1);
      for (const q of done) {
        sfx.playQuestComplete();
        this.ui.onToast(`Hoàn thành mục tiêu nhiệm vụ: ${q.title}!`, "good");
      }
      const itemText = lore.rewardItem
        ? ` & ${ITEMS[lore.rewardItem.defId]?.name ?? ""} x${lore.rewardItem.qty}`
        : "";
      this.ui.onToast(
        `Đã giải mã Bia Ký "${lore.title}"! (+${lore.rewardXp} XP, +${lore.rewardGold}G${itemText})`,
        "epic"
      );
      this.saveGame(false);
    }
    this.setModal("journal", { tab: "lore", loreId: lore.id });
  }

  private _activateWaypoint(wp: WaypointDef) {
    const wx = wp.tx * TILE_SIZE + 8;
    const wy = wp.ty * TILE_SIZE + 8;
    const isNew = !this.colorSys.unlockedWaypoints.has(wp.id);

    this.player.hp = this.player.maxHp;
    this.player.stamina = this.player.maxStamina;
    this.player.exhausted = false;
    this.player.respawnWaypointId = wp.id;
    sfx.playWaypoint();
    this.vfx.spawnPooled("waypoint-pillar", { x: wx, y: wy });

    if (isNew) {
      this.colorSys.unlockedWaypoints.add(wp.id);
      this._recordChronicle("first_waypoint", false);
      const maxR = wp.restoreRadiusTiles * TILE_SIZE;
      this.colorSys.triggerWave(wx, wy, maxR, 340);
      this.vfx.spawnLive("pixtel/color-wave", {
        x: wx,
        y: wy,
        options: { radius: 220 },
        priority: 6,
        maxLife: 1.6,
      });
      this.shake = Math.max(this.shake, 5.5);

      const done = this.quests.recordEvent("activate_waypoint", wp.id, 1);
      for (const q of done) {
        sfx.playQuestComplete();
        this.ui.onToast(`Hoàn thành mục tiêu nhiệm vụ: ${q.title}!`, "good");
      }
      this.inv.gold += 30;
      if (this.coop.isConnected) {
        this.coop.send({
          type: "waypoint_unlocked",
          wpId: wp.id,
          wx,
          wy,
          radiusPx: maxR,
        });
      }
      this.ui.onToast(
        `ĐÃ KÍCH HOẠT ${wp.name.toUpperCase()}! Khôi phục sắc màu, +30G & mở Dịch Chuyển Nhanh [M]!`,
        "epic"
      );
      this.saveGame(false);
    } else {
      this.vfx.spawnPooled("heal-aoe", { x: this.player.x, y: this.player.y });
      this.ui.onToast(`Đã hồi đầy HP/Thể lực tại ${wp.name}. Mở Bản đồ [M] để Dịch Chuyển Nhanh!`, "good");
    }
    this.ui.onHudUpdate();
  }

  isHiddenItemUnlocked(defId: string): boolean {
    if (this.unlockedHiddenItems.has(defId)) return true;
    for (const slot of EQUIP_SLOTS) {
      if (this.inv.equipment[slot]?.defId === defId) return true;
    }
    return this.inv.bag.some((b) => b.defId === defId);
  }

  canRevealHiddenRecipe(recipe: RecipeDef): boolean {
    return this.itemEffects.isHiddenRecipeUnlocked(
      recipe,
      this.inv,
      this.unlockedHiddenItems,
      this.unlockedHiddenRecipes
    );
  }

  unlockHiddenItem(defId: string): boolean {
    const def = ITEMS[defId];
    if (!def?.isHidden) return false;
    const isFirst = !this.unlockedHiddenItems.has(defId);
    this.unlockedHiddenItems.add(defId);
    this.saveSys.saveHiddenUnlocks(this.unlockedHiddenItems);
    if (isFirst) {
      sfx.playHiddenUnlock();
      this.ui.onToast(`✦ MỞ KHÓA CỔ VẬT ẨN: ${def.name}! (Lưu vĩnh viễn)`, "epic");
    }
    return isFirst;
  }

  private _removeGroundLootAt(idx: number) {
    const arr = this.spawner.groundLoot;
    const last = arr.length - 1;
    if (idx !== last) arr[idx] = arr[last]!;
    arr.pop();
  }

  private _pickupGroundLoot(loot: (typeof this.spawner.groundLoot)[number]) {
    const idx = this.spawner.groundLoot.indexOf(loot);
    if (idx < 0) return;

    if (loot.kind === "gold" && loot.gold) {
      this.inv.gold += loot.gold;
      this._removeGroundLootAt(idx);
      sfx.playLootPickup(false);
      this.vfx.spawnPooled("collect-burst", { x: loot.x, y: loot.y });
      this.vfx.spawnDamageText(loot.x, loot.y - 6, `+${loot.gold}G`, { color: "#ffe066" });
      return;
    }

    if (loot.kind === "item" && loot.item) {
      const def = ITEMS[loot.item.defId];
      if (!def) {
        this._removeGroundLootAt(idx);
        return;
      }
      // Auto-Sell Low-Rarity Equipment on pickup (never sells Exotic / Hidden / Seasonal / +N!)
      const autoRes = this.inv.tryAutoSellInstance(loot.item, this.player.classId);
      if (autoRes.sold) {
        this._removeGroundLootAt(idx);
        sfx.playBuy();
        this.vfx.spawnPooled("collect-burst", { x: loot.x, y: loot.y });
        this.vfx.spawnDamageText(loot.x, loot.y - 8, `AUTO +${autoRes.gold}G`, { color: "#ffe066" });
        this.ui.onToast(`💰 Auto-Bán [${RARITY_INFO[def.rarity].label}] ${autoRes.itemName} → +${autoRes.gold} G`, "info");
        this.ui.onHudUpdate();
        return;
      }

      if (!this.inv.addExistingInstance(loot.item)) {
        this.ui.onToast(
          `Túi đồ đã đầy (${this.inv.bag.length}/${this.inv.bagCapacity})! Bật Auto-Bán [I], mua Balo mới hoặc cất vào Rương Cá Nhân!`,
          "warn"
        );
        return;
      }
      this._removeGroundLootAt(idx);
      const isRare = def.rarity === "rare" || def.rarity === "epic" || def.rarity === "legendary";
      sfx.playLootPickup(isRare);
      const burstPreset =
        def.rarity === "legendary"
          ? "collect-burst-legendary"
          : def.rarity === "epic"
            ? "collect-burst-epic"
            : def.rarity === "rare"
              ? "collect-burst-rare"
              : "collect-burst";
      this.vfx.spawnPooled(burstPreset, { x: loot.x, y: loot.y });
      if (def.rarity === "legendary") {
        this.vfx.spawnPooled("crit-gold", { x: loot.x, y: loot.y - 6, scale: 0.9 });
      }
      const shortName = def.name.length > 20 ? `${def.name.slice(0, 19)}…` : def.name;
      const pickupTag =
        def.category === "equipment"
          ? `★ ${shortName}`
          : def.gachaKeyBiome
            ? `🗝 ${shortName}`
            : loot.item.qty > 1
              ? `+${loot.item.qty} ${shortName}`
              : `+1 ${shortName}`;
      this.vfx.spawnDamageText(loot.x, loot.y - 8, pickupTag, {
        color: RARITY_INFO[def.rarity].color,
        crit: isRare || def.category === "equipment",
      });
      if (def.isHidden) {
        this.unlockHiddenItem(def.id);
        this.vfx.spawnLive("pixtel/rainbow-burst", { x: loot.x, y: loot.y - 6, priority: 6, maxLife: 1.1 });
        this.saveGame(false);
      }
      if (
        (def.id === "ar_bloodstone_plate" || def.id === "ar_briar_cloak") &&
        this.inv.hasItemAnywhere("ar_bloodstone_plate") &&
        this.inv.hasItemAnywhere("ar_briar_cloak") &&
        !this.unlockedHiddenRecipes.has("rec_ar_aegis_mantle")
      ) {
        this.unlockedHiddenRecipes.add("rec_ar_aegis_mantle");
        sfx.playHiddenUnlock();
        this.ui.onToast("✦ LÒ RÈN ẨN: Đã mở khóa công thức [Chiến Giáp Vệ Binh Bất Diệt]!", "epic");
        this.saveGame(false);
      }
      if (def.category === "equipment") {
        this.ui.onToast(`⚔ Nhặt [${RARITY_INFO[def.rarity].label}] ${def.name} — Nhấn [I] để mặc`, isRare ? "epic" : "good");
      } else if (def.gachaKeyBiome) {
        this.ui.onToast(`🗝 Nhặt ${def.name} — Dùng mở Rương Mùa [G]!`, "good");
      }
      this.ui.onHudUpdate();
    }
  }

  gainXp(amount: number) {
    this.player.xp += amount;
    let leveled = false;
    let gainedPts = 0;
    while (this.player.xp >= this.player.xpNext) {
      this.player.xp -= this.player.xpNext;
      this.player.level += 1;
      this.player.statPoints += 3;
      gainedPts += 3;
      this.player.xpNext = Math.round(this.player.xpNext * 1.32 + 35);
      this.recalcPlayerStats(false);
      this.player.stamina = this.player.maxStamina;
      leveled = true;
    }
    if (leveled) {
      sfx.playLevelUp();
      this.vfx.spawnLive("ui/level-up", {
        x: this.player.x,
        y: this.player.y,
        follow: this.player,
        priority: 5,
      });
      this.vfx.spawnDamageText(this.player.x, this.player.y - 18, `LEVEL ${this.player.level}! +${gainedPts} PT`, {
        crit: true,
        color: "#ffe066",
      });
      this.ui.onToast(`THĂNG CẤP LV.${this.player.level}! +${gainedPts} Điểm Tiềm Năng (Nhấn [I] để cộng)!`, "epic");
      this.saveGame(false);
    }
    this.ui.onHudUpdate();
  }

  triggerBossLock(boss: EnemyEntity) {
    const arena = getBossArenaForMap(this.currentMapId, boss.defId, boss.homeX, boss.homeY);
    if (!arena) return;
    if (this.activeBossLock?.bossUid === boss.uid) return;
    const bossName = ENEMIES[boss.defId]?.name ?? "BOSS";
    this.activeBossLock = {
      bossUid: boss.uid,
      bossDefId: boss.defId,
      bossName,
      cx: arena.cx,
      cy: arena.cy,
      radius: arena.radius,
    };
    const p = this.player;
    const dx = p.x - arena.cx;
    const dy = p.y - arena.cy;
    const distSq = dx * dx + dy * dy;
    const safeR = arena.radius - p.radius - 10;
    if (safeR > 0 && distSq > safeR * safeR && distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      p.x = arena.cx + (dx / dist) * safeR;
      p.y = arena.cy + (dy / dist) * safeR;
      this.vfx.spawnPooled("waypoint-pillar", { x: p.x, y: p.y });
    }
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * 2 * i) / 24;
      this.vfx.spawnPixelDot(
        arena.cx + Math.cos(a) * arena.radius,
        arena.cy + Math.sin(a) * arena.radius,
        0,
        -12,
        i % 2 === 0 ? "#ff3355" : "#ff8822",
        0.55,
        2
      );
    }
    sfx.playWaypoint();
    this.shake = Math.max(this.shake, 5.5);
    this.ui.onToast(`⚔ PHONG ẤN LÃNH ĐỊA [${bossName}]! Không thể thoát ra cho tới khi hạ Boss hoặc tử trận!`, "warn");
    const sceneId = getBossCutsceneId(boss.defId);
    if (
      sceneId &&
      !this.seenCutscenes.has(sceneId) &&
      !this.coop.isConnected &&
      typeof document !== "undefined" &&
      this.activeModal === null
    ) {
      this.playCutscene(sceneId, null);
    }
    this.ui.onHudUpdate();
  }

  /** Gets nearest aggro Boss (or locked Arena Boss) for Boss HP Bar display. */
  getActiveBoss(): EnemyEntity | null {
    if (this.activeBossLock) {
      const bossUid = this.activeBossLock.bossUid;
      for (let i = 0; i < this.spawner.enemies.length; i++) {
        const cand = this.spawner.enemies[i]!;
        if (cand.uid === bossUid && cand.hp > 0) return cand;
      }
    }
    let best: EnemyEntity | null = null;
    let bestD2 = 260 * 260;
    const px = this.player.x;
    const py = this.player.y;
    for (let i = 0; i < this.spawner.enemies.length; i++) {
      const e = this.spawner.enemies[i]!;
      if (!e.isBoss || e.state !== "aggro") continue;
      const dx = e.x - px;
      const dy = e.y - py;
      if (Math.abs(dx) >= 260 || Math.abs(dy) >= 260) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  getQuestGuideTarget(): { x: number; y: number; label: string } | null {
    if (this.inTutorialDojo) return null;
    const tracked = this.quests.getTrackedQuests()[0];
    if (!tracked) return null;
    const { def, progress } = tracked;
    const questGiver = findNpcById(def.giverNpcId) ?? TOWN_NPCS.find((npc) => npc.id === def.giverNpcId);
    if (progress.state === "completable") {
      return questGiver
        ? {
            x: questGiver.tx * TILE_SIZE + 8,
            y: questGiver.ty * TILE_SIZE + 8,
            label: `Trả nhiệm vụ: ${questGiver.name} [F]`,
          }
        : null;
    }

    let objective: (typeof def.objectives)[number] | undefined;
    for (let i = 0; i < def.objectives.length; i++) {
      const item = def.objectives[i]!;
      if ((progress.counts[item.id] ?? 0) < item.required) {
        objective = item;
        break;
      }
    }
    if (!objective) return null;
    const px = this.player.x;
    const py = this.player.y;

    let target: { x: number; y: number; label: string } | undefined;
    if (objective.kind === "enhance_item" || objective.kind === "infuse_item") {
      const smith = TOWN_NPCS.find((npc) => npc.kind === "blacksmith");
      if (smith) {
        target = {
          x: smith.tx * TILE_SIZE + 8,
          y: smith.ty * TILE_SIZE + 8,
          label: `${objective.label} · ${smith.name}`,
        };
      }
    } else if (objective.kind === "activate_waypoint") {
      let bestD2 = Infinity;
      let bestWp: (typeof WAYPOINTS)[number] | null = null;
      for (let i = 0; i < WAYPOINTS.length; i++) {
        const wp = WAYPOINTS[i]!;
        if (this.colorSys.unlockedWaypoints.has(wp.id)) continue;
        const wx = wp.tx * TILE_SIZE + 8;
        const wy = wp.ty * TILE_SIZE + 8;
        const d2 = (wx - px) * (wx - px) + (wy - py) * (wy - py);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestWp = wp;
        }
      }
      if (bestWp) {
        target = { x: bestWp.tx * TILE_SIZE + 8, y: bestWp.ty * TILE_SIZE + 8, label: bestWp.name };
      }
    } else if (objective.kind === "read_lore") {
      let bestD2 = Infinity;
      let bestLore: LoreTabletDef | null = null;
      for (let i = 0; i < LORE_TABLETS.length; i++) {
        const tablet = LORE_TABLETS[i]!;
        if (this.discoveredLore.has(tablet.id)) continue;
        if (objective.targetId && tablet.id !== objective.targetId) continue;
        const lx = tablet.tx * TILE_SIZE + 8;
        const ly = tablet.ty * TILE_SIZE + 8;
        const d2 = (lx - px) * (lx - px) + (ly - py) * (ly - py);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestLore = tablet;
        }
      }
      if (bestLore) {
        target = { x: bestLore.tx * TILE_SIZE + 8, y: bestLore.ty * TILE_SIZE + 8, label: bestLore.title };
      }
    } else if (objective.kind === "mine_resource") {
      let bestD2 = Infinity;
      let bestRes: { x: number; y: number } | null = null;
      for (let i = 0; i < this.spawner.resources.length; i++) {
        const node = this.spawner.resources[i]!;
        if (!node.alive) continue;
        const d2 = (node.x - px) * (node.x - px) + (node.y - py) * (node.y - py);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestRes = node;
        }
      }
      if (bestRes) {
        target = { x: bestRes.x, y: bestRes.y, label: objective.label };
      } else {
        let bestStaticD2 = Infinity;
        let bestStaticX = 0;
        let bestStaticY = 0;
        for (let i = 0; i < WORLD_RESOURCES.length; i++) {
          const item = WORLD_RESOURCES[i]!;
          const rx = item.tx * TILE_SIZE + 8;
          const ry = item.ty * TILE_SIZE + 8;
          const d2 = (rx - px) * (rx - px) + (ry - py) * (ry - py);
          if (d2 < bestStaticD2) {
            bestStaticD2 = d2;
            bestStaticX = rx;
            bestStaticY = ry;
          }
        }
        if (bestStaticD2 < Infinity) {
          target = { x: bestStaticX, y: bestStaticY, label: objective.label };
        }
      }
    } else if (objective.kind === "open_chest") {
      let bestD2 = Infinity;
      let bestChest: { x: number; y: number } | null = null;
      for (let i = 0; i < this.spawner.chests.length; i++) {
        const item = this.spawner.chests[i]!;
        if (item.state === "opened") continue;
        const d2 = (item.x - px) * (item.x - px) + (item.y - py) * (item.y - py);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestChest = item;
        }
      }
      if (bestChest) target = { x: bestChest.x, y: bestChest.y, label: objective.label };
    } else if (objective.kind === "kill_enemy" || objective.kind === "kill_any" || objective.kind === "trigger_reaction") {
      let bestD2 = Infinity;
      let bestEnemy: EnemyEntity | null = null;
      for (let i = 0; i < this.spawner.enemies.length; i++) {
        const enemy = this.spawner.enemies[i]!;
        if (enemy.hp <= 0) continue;
        if (objective.targetId && enemy.defId !== objective.targetId) continue;
        const d2 = (enemy.x - px) * (enemy.x - px) + (enemy.y - py) * (enemy.y - py);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestEnemy = enemy;
        }
      }
      if (bestEnemy) {
        target = {
          x: bestEnemy.x,
          y: bestEnemy.y,
          label: ENEMIES[bestEnemy.defId]?.name ?? objective.label,
        };
      } else if (objective.targetId) {
        const arena = getBossArenaForMap(this.currentMapId, objective.targetId);
        if (arena) {
          target = { x: arena.cx, y: arena.cy, label: ENEMIES[objective.targetId]?.name ?? objective.label };
        } else if (!isExpansionMapId(this.currentMapId)) {
          let bestCampD2 = Infinity;
          let bestCampX = 0;
          let bestCampY = 0;
          for (let i = 0; i < WORLD_CAMPS.length; i++) {
            const item = WORLD_CAMPS[i]!;
            let hasSpawn = false;
            for (let j = 0; j < item.enemies.length; j++) {
              if (item.enemies[j]!.typeId === objective.targetId) {
                hasSpawn = true;
                break;
              }
            }
            if (!hasSpawn) continue;
            const cx = item.tx * TILE_SIZE + 8;
            const cy = item.ty * TILE_SIZE + 8;
            const d2 = (cx - px) * (cx - px) + (cy - py) * (cy - py);
            if (d2 < bestCampD2) {
              bestCampD2 = d2;
              bestCampX = cx;
              bestCampY = cy;
            }
          }
          if (bestCampD2 < Infinity) {
            target = { x: bestCampX, y: bestCampY, label: objective.label };
          }
        }
      }
    }

    if (target) return target;
    return questGiver
      ? {
          x: questGiver.tx * TILE_SIZE + 8,
          y: questGiver.ty * TILE_SIZE + 8,
          label: objective.label,
        }
      : null;
  }

  getGraphicsQualityTier(): GraphicsQualityTier {
    return this._qualityTier;
  }

  setGraphicsQualityTier(tier: GraphicsQualityTier | "auto"): GraphicsQualityTier {
    this.qualityGovernor.setManualTier(tier);
    const next = this.qualityGovernor.getTier();
    if (next !== this._qualityTier) {
      this._syncQualityTier(next);
    }
    return this._qualityTier;
  }

  private _syncQualityTier(tier: GraphicsQualityTier): void {
    this._qualityTier = tier;
    const budgets = this.qualityGovernor.getBudgets();
    this.tileRenderer.setQualityTier(tier);
    this.vfx.setQualityTier(tier);
    this.vfx.atlas.setMaxCacheEntries(budgets.atlasCacheCap);
    this._effectiveMobLightLodThreshold = Math.min(
      MOB_LIGHT_LOD_THRESHOLD,
      budgets.mobLightLodThreshold
    );
  }

  releasePreGameSceneCaches(): void {
    releaseLoginSceneOffscreenCaches();
    releaseCreateSceneOffscreenCaches();
  }

  startLoop() {
    if (this._loopStarted) return;
    this._loopStarted = true;
    this.lastRaf = performance.now();
    const tick = (now: number) => {
      const rawDeltaMs = now - this.lastRaf;
      let frameDeltaMs = Number.isFinite(rawDeltaMs) ? Math.max(0.1, rawDeltaMs) : 16.67;
      if (this._resumeClampNextFrame) {
        frameDeltaMs = Math.min(50, frameDeltaMs);
        this._resumeClampNextFrame = false;
      }
      this.perfMonitor.recordFrameMs(frameDeltaMs);
      const isVisible = typeof document === "undefined" || !document.hidden;
      if (this.running && !this._contextLost && isVisible) {
        const nextTier = this.qualityGovernor.recordFrame(frameDeltaMs);
        if (nextTier !== this._qualityTier) {
          this._syncQualityTier(nextTier);
        }
      }
      const dt = Math.min(0.05, Math.max(0.001, frameDeltaMs / 1000));
      this.lastRaf = now;

      try {
        if (this.running) {
          if (this.activeModal === "class_select") {
            if (bgm.getCurrentTrack() !== "create") bgm.setTrack("create");
          } else {
            const mapTrack: BgmTrackId = Object.prototype.hasOwnProperty.call(BGM_TRACKS, this.currentMapId)
              ? (this.currentMapId as BgmTrackId)
              : "ruins";
            const desiredTrack: BgmTrackId = this.activeBossLock ? "boss" : mapTrack;
            if (bgm.getCurrentTrack() !== desiredTrack) bgm.setTrack(desiredTrack);
          }
        } else {
          const cur = bgm.getCurrentTrack();
          if (cur !== null && !isPreGameBgmTrack(cur)) {
            bgm.stop();
          }
        }
      } catch (err) {
        this.recoverFromFrameError("bgm", err);
      }

      try {
        this._update(dt);
      } catch (err) {
        this.recoverFromFrameError("update", err);
      }

      try {
        if (this.running && !this._contextLost && isVisible) {
          this._render();
        }
      } catch (err) {
        this.recoverFromFrameError("render", err);
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /** Recovers gracefully from a transient frame exception so rAF keeps running instead of freezing. */
  recoverFromFrameError(phase: "bgm" | "update" | "render", err: unknown): void {
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (nowMs - this._lastFrameErrLogAt > 2000) {
      this._lastFrameErrLogAt = nowMs;
      console.error(`[PixTel] Frame error recovered during "${phase}":`, err);
    }

    if (this.player) {
      if (!Number.isFinite(this.player.x) || !Number.isFinite(this.player.y)) {
        let fx = WAYPOINTS[0].tx * TILE_SIZE + 8;
        let fy = (WAYPOINTS[0].ty + 1) * TILE_SIZE + 8;
        if (this.world.mapId) {
          const map = EXPANSION_MAPS[this.world.mapId];
          const wp =
            map.waypoints.find((w) => w.id === this.player.respawnWaypointId) ??
            map.waypoints.find((w) => w.id === map.respawnWaypointId);
          const pt = wp ?? map.spawnPoint;
          fx = pt.tx * TILE_SIZE + 8;
          fy = (pt.ty + 1) * TILE_SIZE + 8;
        } else {
          const wp = WAYPOINTS.find((w) => w.id === this.player.respawnWaypointId) ?? WAYPOINTS[0];
          fx = wp.tx * TILE_SIZE + 8;
          fy = (wp.ty + 1) * TILE_SIZE + 8;
        }
        this.player.x = fx;
        this.player.y = fy;
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.dashing = 0;
        this._snapCamera();
      }
      if (!Number.isFinite(this.player.maxHp) || this.player.maxHp < 1) this.player.maxHp = 100;
      if (!Number.isFinite(this.player.hp)) this.player.hp = Math.max(1, this.player.maxHp);
      if (!Number.isFinite(this.player.maxStamina) || this.player.maxStamina < 1) {
        this.player.maxStamina = getClassDef(this.player.classId).resource.max;
      }
      if (!Number.isFinite(this.player.stamina)) this.player.stamina = this.player.maxStamina;
    }

    for (let i = this.spawner.enemies.length - 1; i >= 0; i--) {
      const en = this.spawner.enemies[i];
      if (!en || !Number.isFinite(en.x) || !Number.isFinite(en.y) || !Number.isFinite(en.hp)) {
        const last = this.spawner.enemies.length - 1;
        if (i !== last) this.spawner.enemies[i] = this.spawner.enemies[last]!;
        this.spawner.enemies.pop();
      }
    }

    if (this.activeBossLock && !this.spawner.enemies.some((e) => e.uid === this.activeBossLock!.bossUid && e.hp > 0)) {
      this.activeBossLock = null;
    }

    if (phase === "render") {
      try {
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.globalAlpha = 1;
        this.ctx.globalCompositeOperation = "source-over";
      } catch {
        // Ignore headless/mock canvas context quirks
      }
      this.vfx.clearLive();
    }
  }

  /** Steps simulation deterministically by `dt` seconds (used by automated headless tests). */
  step(dt: number) {
    this._update(dt);
  }

  configureLootAccount(provider: AccessTokenProvider | null) {
    this.lootClient.setAccountProvider(provider);
    if (!provider) {
      this.localLootPityCounters = {};
    }
  }

  configureSocialAccount(provider: AccessTokenProvider | null, userId: string | null = null) {
    this.currentAccountUserId = provider ? userId : null;
    this.configureLootAccount(provider);
    this.tradeClient.setAccountProvider(provider, this.currentAccountUserId);
    this.guildClient.setAccountProvider(provider);
    this.mailboxClient.setAccountProvider(provider);
    this.attendanceClient.setAccountProvider(provider);
    this.eventClient.setAccountProvider(provider);
    this.giftCodeClient.setAccountProvider(provider);
    if (!provider) {
      this.currentGuildId = null;
      this.currentGuildTag = null;
      this.mailboxUnreadCount = 0;
      this.mailboxUnclaimedCount = 0;
      this.mailboxClaimableCount = 0;
      this.attendanceAvailableCount = 0;
      this.eventClaimableCount = 0;
      this.ui.onTradeGuildStateChange?.();
      this.ui.onLiveOpsStateChange?.();
      if (this.running) this.ui.onHudUpdate();
      return;
    }
    void this.refreshMyGuildSummary().catch(() => {});
    void this.refreshLiveOpsBadges().catch(() => {});
  }

  syncMailboxCountsFromClient() {
    this.mailboxUnreadCount = this.mailboxClient.unreadCount;
    this.mailboxUnclaimedCount = this.mailboxClient.claimableCount;
    this.mailboxClaimableCount = this.mailboxClient.claimableCount;
    this.ui.onLiveOpsStateChange?.();
    if (this.running) this.ui.onHudUpdate();
  }

  syncAttendanceCountsFromClient() {
    const status = this.attendanceClient.lastStatus;
    this.attendanceAvailableCount = status
      ? status.days.filter((day) => day.status === "available").length
      : 0;
    this.ui.onLiveOpsStateChange?.();
    if (this.running) this.ui.onHudUpdate();
  }

  async refreshLiveOpsBadges(): Promise<void> {
    if (!this.mailboxClient.hasAccount || !this.attendanceClient.hasAccount) {
      this.mailboxUnreadCount = 0;
      this.mailboxUnclaimedCount = 0;
      this.mailboxClaimableCount = 0;
      this.attendanceAvailableCount = 0;
      this.eventClaimableCount = 0;
      this.ui.onLiveOpsStateChange?.();
      if (this.running) this.ui.onHudUpdate();
      return;
    }
    await Promise.allSettled([
      this.mailboxClient.listMail().then(() => {
        this.mailboxUnreadCount = this.mailboxClient.unreadCount;
        this.mailboxUnclaimedCount = this.mailboxClient.claimableCount;
        this.mailboxClaimableCount = this.mailboxClient.claimableCount;
      }),
      this.attendanceClient.getStatus({ classId: this.player?.classId ?? "prism_knight" }).then((status) => {
        this.attendanceAvailableCount = status.days.filter((day) => day.status === "available").length;
      }),
      this.eventClient.hasAccount
        ? this.eventClient.getActiveEvents().then((events) => {
            this.eventClaimableCount = events.reduce(
              (sum, ev) =>
                sum +
                ev.tasks.filter((task) => task.canClaim).length +
                ev.milestones.filter((ms) => ms.canClaim).length,
              0
            );
          })
        : Promise.resolve(),
    ]);
    this.ui.onLiveOpsStateChange?.();
    if (this.running) this.ui.onHudUpdate();
  }

  async refreshMyGuildSummary(): Promise<void> {
    if (!this.guildClient.hasAccount) return;
    const me = await this.guildClient.getMyGuild();
    this.currentGuildId = me.guild?.id ?? null;
    this.currentGuildTag = me.guild?.tag ?? null;
    this.ui.onTradeGuildStateChange?.();
    if (this.running) this.ui.onHudUpdate();
  }

  getEquippedAndStarterUids(): ReadonlySet<string> {
    const uids = new Set<string>();
    for (const eq of Object.values(this.inv.equipment)) {
      if (eq) uids.add(eq.uid);
    }
    const starterDefId = STARTER_WEAPON_BY_CLASS[this.player?.classId ?? "prism_knight"];
    if (starterDefId) {
      const allOwned = [
        ...Object.values(this.inv.equipment).filter((x): x is NonNullable<typeof x> => Boolean(x)),
        ...this.inv.bag,
        ...this.inv.stash,
      ].filter((it) => ITEMS[it.defId]?.slot === "weapon");
      if (allOwned.length <= 1) {
        for (const it of allOwned) {
          if (it.defId === starterDefId) uids.add(it.uid);
        }
      }
    }
    return uids;
  }

  applyServerSaveHydration(save: SaveDataV2, version: number) {
    const applied = this.saveSys.applyAuthoritativeSave(save, version);
    if (!applied) return;
    if (Array.isArray(save.friendIds)) {
      this.friendIds = new Set(save.friendIds);
    }
    if (this.running && this.player) {
      this.inv.loadState(save.player.gold, save.equipment, save.bag, {
        bagCapacity: save.bagCapacity,
        backpackTier: save.backpackTier,
        stash: save.stash,
        autoSell: save.autoSell,
        equippedAbilityId: save.equippedAbilityId ?? null,
        ownerLevel: save.player.level,
      });
      this.player.level = save.player.level;
      this.recalcPlayerStats(false);
      this.ui.onHudUpdate();
    }
    this.ui.onTradeGuildStateChange?.();
    this.ui.onLiveOpsStateChange?.();
  }

  findNearestTradeCandidate(): PlayerNetSnapshot | null {
    if (!this.running || !this.player || this.player.downed || this.gateway.status !== "connected") {
      return null;
    }
    let best: PlayerNetSnapshot | null = null;
    let bestD2 = TRADE_MAX_DISTANCE_PX * TRADE_MAX_DISTANCE_PX;
    const px = this.player.x;
    const py = this.player.y;
    for (const rp of this.publicPlayers.values()) {
      if (rp.snap.downed) continue;
      const dx = rp.renderX - px;
      const dy = rp.renderY - py;
      if (Math.abs(dx) > TRADE_MAX_DISTANCE_PX || Math.abs(dy) > TRADE_MAX_DISTANCE_PX) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = rp.snap;
      }
    }
    return best;
  }

  private _checkLocalTradePreconditions(): string | null {
    if (this.saveSys.isGuestMode || !this.currentAccountUserId) {
      return "Vui lòng đăng nhập tài khoản để sử dụng Giao Dịch.";
    }
    if (this.gateway.status !== "connected") {
      return "Cần kết nối máy chủ công cộng (Gateway) để giao dịch.";
    }
    if ((this.player?.level ?? 1) < MIN_TRADE_LEVEL) {
      return `Nhân vật cần đạt Cấp ${MIN_TRADE_LEVEL} trở lên để giao dịch.`;
    }
    if (this.player?.downed) {
      return "Không thể giao dịch khi nhân vật đang gục.";
    }
    const snap = this._buildLocalPlayerSnapshot();
    if (snap.bossActive) {
      return "Không thể giao dịch khi đang giao chiến với Boss.";
    }
    if (snap.inCombat) {
      return "Không thể giao dịch khi đang trong chiến đấu.";
    }
    return null;
  }

  async requestTradeWithPlayer(partnerUserId: string, partnerName?: string): Promise<boolean> {
    const blocked = this._checkLocalTradePreconditions();
    if (blocked) {
      this.ui.onToast(blocked, "warn");
      this.setModal("trade");
      return false;
    }
    this.gateway.sendPresence(this._buildLocalPlayerSnapshot(), this.currentMapId);
    this.setModal("trade");
    try {
      await this.tradeClient.invite(partnerUserId);
      if (partnerName) {
        this.ui.onToast(`🤝 Đã gửi lời mời giao dịch tới ${partnerName}.`, "info");
      }
      this.ui.onTradeGuildStateChange?.();
      return true;
    } catch (err) {
      if (err instanceof Error) this.ui.onToast(err.message, "warn");
      this.ui.onTradeGuildStateChange?.();
      return false;
    }
  }

  async requestTradeByUsername(username: string): Promise<boolean> {
    const blocked = this._checkLocalTradePreconditions();
    if (blocked) {
      this.ui.onToast(blocked, "warn");
      this.setModal("trade");
      return false;
    }
    this.gateway.sendPresence(this._buildLocalPlayerSnapshot(), this.currentMapId);
    this.setModal("trade");
    try {
      await this.tradeClient.inviteByUsername(username);
      this.ui.onToast(`🤝 Đã gửi lời mời giao dịch tới ${username}.`, "info");
      this.ui.onTradeGuildStateChange?.();
      return true;
    } catch (err) {
      if (err instanceof Error) this.ui.onToast(err.message, "warn");
      this.ui.onTradeGuildStateChange?.();
      return false;
    }
  }

  async syncServerLootState(): Promise<void> {
    const state = await this.lootClient.syncPity(1);
    if (state) {
      this.localLootPityCounters = { ...state.pityCounters };
    }
  }

  private _currentLootLuck(): number {
    return derivePlayerLuckRating({
      crit: this.player?.crit ?? 5,
      elementBonus: this.player?.elementBonus ?? 0,
      level: this.player?.level ?? 1,
      buffActive: Boolean(this.player && (this.player.atkBuffTime > 0 || this.player.coatingTime > 0)),
    });
  }

  private _applyServerLootAward(
    award: { drops: RolledDrop[]; goldBonus: number; pityCounters: Record<string, number> },
    x: number,
    y: number
  ) {
    this.localLootPityCounters = { ...award.pityCounters };
    if (award.goldBonus > 0) {
      this.spawner.spawnGoldLoot(x - 6, y + 6, award.goldBonus);
    }
    let pityNotified = false;
    for (const d of award.drops) {
      this.spawner.spawnItemLoot(x, y, d.itemId, d.qty, d.enhanceLevel);
      const dropDef = ITEMS[d.itemId];
      if (dropDef?.isHidden) {
        sfx.playHiddenDrop();
        this.vfx.spawnLive("pixtel/rainbow-burst", { x, y: y - 6, priority: 6, maxLife: 1.4 });
        this.vfx.spawnPooled("waypoint-pillar", { x, y });
        this.ui.onToast(`✦ RƠI CỔ VẬT ẨN [${RARITY_INFO[dropDef.rarity].label}]: ${dropDef.name}!`, "epic");
      } else if (
        dropDef &&
        dropDef.category === "equipment" &&
        (dropDef.rarity === "rare" || dropDef.rarity === "epic" || dropDef.rarity === "legendary")
      ) {
        this.ui.onToast(`Rơi trang bị [${RARITY_INFO[dropDef.rarity].label}] ${dropDef.name}!`, "epic");
      }
      if (d.pityTriggered && !pityNotified) {
        pityNotified = true;
        this.ui.onToast("★ Bảo hiểm Pity máy chủ kích hoạt! Rơi vật phẩm hiếm!", "epic");
      }
    }
  }

  private _requestAuthoritativeLoot(req: {
    mapId: MapId;
    sourceKind: LootSourceKind;
    sourceId: string;
    x: number;
    y: number;
    alreadyCleared?: boolean;
    restoredBiome?: boolean;
  }): boolean {
    if (!this.lootClient.hasAccount) return false;
    const minMapLevel = MAP_CATALOG[req.mapId]?.minLevel ?? 1;
    void this.lootClient
      .rollLoot({
        mapId: req.mapId,
        sourceKind: req.sourceKind,
        sourceId: req.sourceId,
        playerLevel: Math.max(this.player.level, minMapLevel),
        luck: this._currentLootLuck(),
        classId: this.player.classId,
        alreadyCleared: req.alreadyCleared,
        restoredBiome: req.restoredBiome,
      })
      .then((res) => {
        if (this.running) this._applyServerLootAward(res, req.x, req.y);
      })
      .catch((error: unknown) => {
        console.warn("Server loot roll failed:", error);
        if (this.running) {
          this.ui.onToast("Không thể nhận loot từ máy chủ (mất kết nối).", "warn");
        }
      });
    return true;
  }

  private _makeCombatContext(skillTarget?: { x: number; y: number }): CombatContext {
    const isGuest = this.coop.isConnected && !this.coop.isHost;
    const coopPartySize = this.getSameMapPartySize();
    let coopTargets: CombatContext["coopTargets"];
    if (this.coop.isConnected && this.coop.isHost) {
      const scratch = this._coopTargetsScratch;
      scratch.length = 0;
      for (const rp of this.remotePlayers.values()) {
        if (!this._isSameWorldInstance(rp.snap.mapId)) continue;
        let slot = this._coopTargetPool[scratch.length];
        if (!slot) {
          slot = {
            id: rp.snap.id,
            x: rp.snap.x,
            y: rp.snap.y,
            hp: rp.snap.hp,
            shieldGuard: rp.snap.shieldGuard,
            classId: rp.snap.classId,
          };
          this._coopTargetPool.push(slot);
        } else {
          slot.id = rp.snap.id;
          slot.x = rp.snap.x;
          slot.y = rp.snap.y;
          slot.hp = rp.snap.hp;
          slot.shieldGuard = rp.snap.shieldGuard;
          slot.classId = rp.snap.classId;
        }
        scratch.push(slot);
      }
      coopTargets = scratch;
    }

    const safeZone =
      MAP_CATALOG[this.currentMapId].safeZone && this.world.isInSafeTown(this.player.x, this.player.y);

    if (!this._sharedCombatCtx) {
      this._sharedCombatCtx = {
        player: this.player,
        world: this.world,
        spawner: this.spawner,
        vfx: this.vfx,
        colorSys: this.colorSys,
        inv: this.inv,
        quests: this.quests,
        itemEffects: this.itemEffects,
        projectiles: this.projectiles,
        turrets: this.turrets,
        hazards: this.hazards,
        safeZone,
        mapId: this.currentMapId,
        inDungeonRoom: this.isInDungeonRoom(),
        luckRating: this._currentLootLuck(),
        pityCounters: this.localLootPityCounters,
        onPityCountersUpdated: (counters) => {
          this.localLootPityCounters = { ...counters };
        },
        onRequestAuthoritativeLoot: (req) => this._requestAuthoritativeLoot(req),
        isCoopGuest: isGuest,
        coopPartySize,
        skillTargetX: skillTarget?.x,
        skillTargetY: skillTarget?.y,
        suppressOptimisticHitText: isGuest,
        coopTargets,
        onCoopEnemyDirectStrike: (strike) => {
          if (this.coop.isConnected && this.coop.isHost) {
            this.coop.send(
              {
                type: "enemy_direct_strike",
                ...strike,
              },
              strike.targetId
            );
          }
        },
        onCoopClientHitEnemy: (hit) => {
          this.coop.send({
            type: "hit_enemy",
            attackerId: this.coop.localId,
            ...hit,
          });
        },
        onCoopClientLightTotem: (totemIdx, element) => {
          this.coop.send({
            type: "light_totem",
            attackerId: this.coop.localId,
            totemIdx,
            element,
          });
        },
        onCoopEnemyKilled: (kill) => {
          if (this.coop.isConnected && this.coop.isHost) {
            this.coop.send({
              type: "enemy_killed",
              ...kill,
            });
          }
        },
        onCoopReactionVfx: (rx) => {
          if (this.coop.isConnected && this.coop.isHost) {
            this.coop.send({
              type: "reaction_vfx",
              ...rx,
            });
          }
        },
        onCoopPartySupport: (sup) => {
          if (this.coop.isConnected) {
            this.coop.send({
              type: "party_support",
              senderId: this.coop.localId,
              ...sup,
            });
          }
        },
        addShake: (a) => {
          this.shake = Math.max(this.shake, a);
        },
        addHitstop: (s) => {
          if (!this.coop.isConnected) {
            this.hitstop = Math.max(this.hitstop, s);
          } else {
            this.player.animFreezeTime = Math.max(this.player.animFreezeTime ?? 0, s);
          }
        },
        notify: (msg, tone = "info") => this.ui.onToast(msg, tone),
        onGainXp: (amt) => this.gainXp(amt),
        defeatedBossIds: this.defeatedBossIds,
        getBossLock: () => this.activeBossLock,
        onBossLockTrigger: (boss) => this.triggerBossLock(boss),
        onJustCharge: () => this.recordAchievementCounter("justCharges", 1),
        onClutchKill: () => this.recordAchievementCounter("clutchLowHpKills", 1),
        onBossDefeated: (enemy) => {
          const name = ENEMIES[enemy.defId]?.name ?? "BOSS";
          if (isExpansionMapId(this.currentMapId)) {
            this.defeatedBossIds.add(`${this.currentMapId}:${enemy.defId}`);
          }
          if (this.activeBossLock?.bossUid === enemy.uid) {
            this.activeBossLock = null;
            this.ui.onToast(`🔓 Phong ấn Lãnh Địa [${name}] đã được giải trừ!`, "good");
          }
          sfx.playWaypoint();
          this.shake = 7;
          if (enemy.isWorldBoss) {
            this.colorSys.triggerWave(enemy.x, enemy.y, 1800, 480);
            if (!this.seenCutscenes.has("scene_ending") && typeof document !== "undefined") {
              this.playCutscene("scene_ending", null, () => {
                this.ui.onBossVictory(true, name);
              });
            } else {
              this.ui.onBossVictory(true, name);
            }
          } else {
            this.ui.onBossVictory(false, name);
          }
          const newlyUnlocked = this.itemEffects.checkBossKillHiddenUnlocks(enemy.defId, this.inv);
          for (const recId of newlyUnlocked) {
            if (!this.unlockedHiddenRecipes.has(recId)) {
              this.unlockedHiddenRecipes.add(recId);
              sfx.playHiddenUnlock();
              this.ui.onToast("✦ BÍ MẬT LÒ RÈN: Kiếm Sứt Mẻ cộng hưởng Lõi Vùng 2 — Mở khóa [Thánh Kiếm Sao Rơi]!", "epic");
            }
          }
          this.evaluateAchievements(false);
          if (this.profile.finisherFx !== "none") {
            this.triggerHonorBurst("👑 PHÁ ẤN BOSS");
          }
          this.saveGame(false);
          this.ui.onHudUpdate();
        },
        onPlayerDefeated: () => {
          this.recordAchievementCounter("timesDowned", 1, false);
          this._recordChronicle("first_fall", false);
          if (this.activeDungeonRun?.status === "active") {
            const deathRes = this.recordDungeonDeath(this.coop.localId);
            if (deathRes?.failed) return;
          } else if (this.syncedDungeonState?.status === "active" && this.syncedDungeonState.privateInstanceId) {
            this.coop.sendWs({
              op: "dungeon_member_death",
              instanceId: this.syncedDungeonState.privateInstanceId,
            });
          }
          let hasLivingTeammate = false;
          for (const remote of this.remotePlayers.values()) {
            if (remote.snap.hp > 0 && !remote.snap.downed) {
              hasLivingTeammate = true;
              break;
            }
          }
          if (this.coop.isConnected && hasLivingTeammate) {
            this.player.downed = true;
            this.downedTimer = 20;
            this.player.hp = 0;
            this.player.invuln = 999;
            this.player.dashing = 0;
            this.player.charging = false;
            this.player.chargeTime = 0;
            this.player.attackAnimTime = 0;
            this.player.stormTime = 0;
            this.player.cloneTime = 0;
            this.player.droneTime = 0;
            this.player.skillRecastKind = undefined;
            this.player.skillRecastTimer = 0;
            this.player.shieldWallTime = 0;
            this.player.untargetableTime = 0;
            this.player.hasOrbitGrimoire = false;
            this.player.grimoireTimer = 0;
            this.mouseDown = false;
            this.ui.onToast("Bạn đã gục! Đồng đội có 20 giây để đến gần và nhấn [F] cứu.", "warn");
            this.ui.onHudUpdate();
            return;
          }
          this._respawnPlayerAfterDefeat();
        },
        stats: this.stats,
      };
      return this._sharedCombatCtx;
    }

    const ctxObj = this._sharedCombatCtx;
    ctxObj.player = this.player;
    ctxObj.world = this.world;
    ctxObj.spawner = this.spawner;
    ctxObj.vfx = this.vfx;
    ctxObj.colorSys = this.colorSys;
    ctxObj.inv = this.inv;
    ctxObj.quests = this.quests;
    ctxObj.itemEffects = this.itemEffects;
    ctxObj.projectiles = this.projectiles;
    ctxObj.turrets = this.turrets;
    ctxObj.hazards = this.hazards;
    ctxObj.safeZone = safeZone;
    ctxObj.mapId = this.currentMapId;
    ctxObj.inDungeonRoom = this.isInDungeonRoom();
    ctxObj.luckRating = this._currentLootLuck();
    ctxObj.pityCounters = this.localLootPityCounters;
    ctxObj.isCoopGuest = isGuest;
    ctxObj.coopPartySize = coopPartySize;
    ctxObj.skillTargetX = skillTarget?.x;
    ctxObj.skillTargetY = skillTarget?.y;
    ctxObj.suppressOptimisticHitText = isGuest;
    ctxObj.coopTargets = coopTargets;
    ctxObj.defeatedBossIds = this.defeatedBossIds;
    ctxObj.stats = this.stats;
    return ctxObj;
  }

  private _respawnPlayerAfterDefeat() {
    if (this.activeBossLock && !this.coop.isConnected) {
      this.spawner.resetBossOnPlayerDeath(this.activeBossLock.bossUid);
      this.activeBossLock = null;
    }
    this.player.downed = false;
    this.downedTimer = 0;
    let respawnName = "Thị Trấn Khởi Nguyên";
    if (this.world.mapId) {
      const map = EXPANSION_MAPS[this.world.mapId];
      const waypoint =
        map.waypoints.find((candidate) => candidate.id === this.player.respawnWaypointId) ??
        map.waypoints.find((candidate) => candidate.id === map.respawnWaypointId);
      const point = waypoint ?? map.spawnPoint;
      this.player.x = point.tx * TILE_SIZE + 8;
      this.player.y = (point.ty + 1) * TILE_SIZE + 8;
      respawnName = map.name;
    } else {
      const waypoint = WAYPOINT_BY_ID.get(this.player.respawnWaypointId) ?? WAYPOINTS[0];
      this.player.x = waypoint.tx * TILE_SIZE + 8;
      this.player.y = (waypoint.ty + 1) * TILE_SIZE + 8;
      respawnName = waypoint.name;
    }
    this._syncMapState();
    this.player.hp = this.player.maxHp;
    this.player.stamina = this.player.maxStamina;
    this.player.invuln = 1.5;
    this.projectiles.length = 0;
    this._snapCamera();
    this.vfx.spawnPooled("waypoint-pillar", { x: this.player.x, y: this.player.y });
    const hasWeapon = Boolean(this.inv.getValidEquippedWeapon(this.player.classId));
    this.ui.onToast(
      hasWeapon
        ? `Hồi sinh tại ${respawnName} (0 mất đồ)!`
        : `Hồi sinh tại ${respawnName}! Hãy mở Rương Tân Thủ [F] lấy Vũ Khí nhé!`,
      "warn"
    );
    this.saveGame(false);
    this.ui.onHudUpdate();
  }

  getNearestDownedAlly(maxDist = 48): RemotePlayerRuntime | null {
    if (!this.coop.isConnected || this.player.downed) return null;
    let best: RemotePlayerRuntime | null = null;
    let bestD2 = maxDist * maxDist;
    const px = this.player.x;
    const py = this.player.y;
    for (const remote of this.remotePlayers.values()) {
      if (!remote.snap.downed && remote.snap.hp > 0) continue;
      const remoteWorldId =
        remote.snap.mapId && isExpansionMapId(remote.snap.mapId) ? remote.snap.mapId : null;
      if (remoteWorldId !== this.world.mapId) continue;
      const dx = remote.snap.x - px;
      const dy = remote.snap.y - py;
      if (Math.abs(dx) > maxDist || Math.abs(dy) > maxDist) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = remote;
      }
    }
    return best;
  }

  public getReviveCooldownRemaining(): number {
    const lastRevive = this.reviveCooldowns.get(this.coop.localId) ?? -Infinity;
    const remaining = 25 - (this.time - lastRevive);
    return remaining > 0 ? Math.ceil(remaining) : 0;
  }

  private _tryReviveNearby(): boolean {
    const target = this.getNearestDownedAlly(48);
    if (!target) return false;
    if (this.coop.isHost) {
      this._processReviveRequest(this.coop.localId, target.snap.id);
    } else {
      this.pendingReviveTargetId = target.snap.id;
      this.coop.send({ type: "revive_request", targetId: target.snap.id });
    }
    return true;
  }

  private _processReviveRequest(reviverId: string, targetId: string) {
    const reviverIsLocal = reviverId === this.coop.localId;
    const reviver = reviverIsLocal ? this.player : this.remotePlayers.get(reviverId)?.snap;
    if (!reviver || reviver.downed || ("hp" in reviver && reviver.hp <= 0)) return;

    const targetIsLocal = targetId === this.coop.localId;
    const targetRemote = targetIsLocal ? null : this.remotePlayers.get(targetId);
    const target = targetIsLocal ? this.player : targetRemote?.snap;
    if (!target || (!target.downed && target.hp > 0)) return;
    const dx = target.x - reviver.x;
    const dy = target.y - reviver.y;
    if (dx * dx + dy * dy > 2304) return;

    const lastRevive = this.reviveCooldowns.get(reviverId) ?? -Infinity;
    const elapsed = this.time - lastRevive;
    if (elapsed < 25) {
      const remainingSec = Math.max(1, Math.ceil(25 - elapsed));
      if (reviverIsLocal) {
        this.ui.onToast(`⏳ Hồi cứu còn ${remainingSec}s`, "warn");
      } else {
        this.coop.send({ type: "revive_denied", reviverId, remainingSec }, reviverId);
      }
      return;
    }
    this.reviveCooldowns.set(reviverId, this.time);

    if (targetIsLocal) {
      this._reviveLocalPlayer();
    } else if (targetRemote) {
      targetRemote.snap.downed = false;
      targetRemote.snap.hp = Math.max(1, Math.round(targetRemote.snap.maxHp * 0.35));
    }
    const reviverName = reviverIsLocal
      ? this.coop.playerName
      : sanitizePlayerName(this.remotePlayers.get(reviverId)?.snap.name, DEFAULT_HERO_NAME);
    this.coop.send({ type: "revive_player", targetId, reviverName });
    if (reviverIsLocal) {
      this.recordAchievementCounter("alliesRevived", 1);
      this.triggerHonorBurst("🪽 CỨU ĐỒNG ĐỘI");
      this.ui.onToast(`Đã cứu đồng đội! Hồi sinh với 35% HP.`, "good");
      sfx.playWaypoint();
    }
    this.ui.onHudUpdate();
  }

  private _applyReviveBroadcast(targetId: string, reviverName: string) {
    if (targetId === this.coop.localId) {
      this._reviveLocalPlayer();
      this.ui.onToast(`${sanitizePlayerName(reviverName, DEFAULT_HERO_NAME)} đã kéo bạn dậy!`, "good");
      sfx.playWaypoint();
    } else {
      const target = this.remotePlayers.get(targetId);
      if (!target) return;
      target.snap.downed = false;
      target.snap.hp = Math.max(1, Math.round(target.snap.maxHp * 0.35));
      if (this.pendingReviveTargetId === targetId) {
        this.pendingReviveTargetId = null;
        this.reviveCooldowns.set(this.coop.localId, this.time);
        this.recordAchievementCounter("alliesRevived", 1);
        this.triggerHonorBurst("🪽 CỨU ĐỒNG ĐỘI");
      }
    }
    this.ui.onHudUpdate();
  }

  private _reviveLocalPlayer() {
    this.player.downed = false;
    this.downedTimer = 0;
    this.player.hp = Math.max(1, Math.round(this.player.maxHp * 0.35));
    this.player.stamina = Math.round(this.player.maxStamina * 0.35);
    this.player.invuln = 3;
    this.recalcPlayerStats(true);
    this.saveGame(false);
  }

  private _update(dt: number) {
    this.time += dt;
    this.mapLoadingTimer = Math.max(0, this.mapLoadingTimer - dt);
    this.colorSys.update(dt);
    this.tileRenderer.syncOverviewMap(this.world, this.colorSys);
    this.tickNetwork(dt);
    if ((this.stats.reactionsTriggered ?? 0) > 0 && !this.chronicleEntries.has("first_reaction")) {
      this._recordChronicle("first_reaction");
    }

    if (this.running && this.player.downed) {
      this.downedTimer = Math.max(0, this.downedTimer - dt);
      this.player.hp = 0;
      if (this.downedTimer === 0) this._respawnPlayerAfterDefeat();
    }

    if (!this.running || this.activeModal !== null) {
      this.vfx.update(dt * 0.5);
      return;
    }
    if (this.mapLoadingTimer > 0) {
      this.vfx.update(dt);
      return;
    }

    if (this.hitstop > 0 && !this.coop.isConnected) {
      this.hitstop -= dt;
      return;
    }

    if (this.shake > 0) this.shake = Math.max(0, this.shake - 18 * dt);

    const p = this.player;
    const combatCtx = this._makeCombatContext();

    // Cooldowns (atkCd driven by simulation-clock nextAttackTime in CombatSystem.update)
    if (p.nextAttackTime === undefined && p.atkCd > 0) p.atkCd = Math.max(0, p.atkCd - dt);
    if (p.skillCd > 0) p.skillCd = Math.max(0, p.skillCd - dt);
    if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    if ((p.turnFlashTime ?? 0) > 0) p.turnFlashTime = Math.max(0, (p.turnFlashTime ?? 0) - dt);
    if ((p.ultFlashTime ?? 0) > 0) p.ultFlashTime = Math.max(0, (p.ultFlashTime ?? 0) - dt);
    if ((p.ultShakeEchoTime ?? 0) > 0) {
      p.ultShakeEchoTime = Math.max(0, (p.ultShakeEchoTime ?? 0) - dt);
      if (p.ultShakeEchoTime <= 0) {
        this.shake = Math.max(this.shake, 3.0);
      }
    }
    if ((p.animFreezeTime ?? 0) > 0) {
      p.animFreezeTime = Math.max(0, (p.animFreezeTime ?? 0) - dt);
    } else if (p.attackAnimTime > 0) {
      p.attackAnimTime = Math.max(0, p.attackAnimTime - dt);
    }

    // Passive HP regen inside Origin Town Safe Zone
    if (!p.downed && this.world.isInSafeTown(p.x, p.y) && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.12 * dt);
    }

    // Aim angle: Mouse cursor on PC, Smart Auto-Aim / Twin-Stick on Mobile!
    if (!this.mobileMode) {
      const worldMouse = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      p.aimAngle = Math.atan2(worldMouse.y - p.y, worldMouse.x - p.x);
      this.autoAimTargetUid = null;
    } else if (!p.charging) {
      const autoAng = p.smartAutoAim === false ? null : this.computeAutoAimAngle();
      if (autoAng !== null) {
        p.aimAngle = autoAng;
      }
    }

    // WASD + Mobile Analog Virtual Joystick Movement + Sprint + Class Resource
    let mx = this.touchMoveX;
    let my = this.touchMoveY;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) my -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) my += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) mx -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) mx += 1;
    if (p.downed) {
      mx = 0;
      my = 0;
    }

    const rawMagSq = mx * mx + my * my;
    const moving = rawMagSq > 0.0064;
    let moveScale = 1.0;
    if (moving) {
      const rawMag = Math.sqrt(rawMagSq);
      moveScale = rawMag > 1 ? 1 : rawMag;
      mx /= rawMag;
      my /= rawMag;
      if (p.classId === "bit_rogue" && Math.abs(mx) > 0.35 && (p.prevMoveX ?? 0) * mx < -0.15) {
        p.turnFlashTime = 0.085;
        this.vfx.spawnPixelDot(p.x, p.y - 10, -mx * 24, -12, "#b855ff", 0.14, 2);
        this.vfx.spawnPixelDot(p.x, p.y - 7, -mx * 18, -6, "#2ef2ff", 0.12, 1);
      }
      p.prevMoveX = mx;

      const aimDot = mx * Math.cos(p.aimAngle) + my * Math.sin(p.aimAngle);
      p.strafeDir = aimDot < -0.15 ? -1 : 1;

      if (this.mobileMode && this.autoAimTargetUid === null && !p.charging) {
        p.aimAngle = Math.atan2(my, mx);
      }
      if (p.attackAnimTime <= 0 && !p.charging) {
        if (Math.abs(mx) > 0.1) p.facing = mx < 0 ? -1 : 1;
        if (Math.abs(mx) >= Math.abs(my)) {
          p.facingDir = mx < 0 ? "left" : "right";
        } else {
          p.facingDir = my < 0 ? "up" : "down";
        }
      }
    } else {
      p.strafeDir = 0;
      p.prevMoveX = 0;
    }

    // Class Resource Bar governance (v4.7.2):
    // - Normal walking NEVER drains resource.
    // - Safe Town sprint is FREE (0 drain) and still regenerates at 2.0x speed.
    // - Out-of-combat open-world sprint drains 50% of sprintPerSec with 1.5x regen & <=0.25s release delay.
    // - Active combat sprint drains 100% of rebalanced sprintPerSec with <=0.30s release delay (+40% for Pixel Tinker near own turret).
    const resCfg = getClassDef(p.classId).resource;
    const resCostFactor = Math.max(0.55, 1 + (p.staminaCostPct || 0) / 100);
    p.exhausted = false;
    const inSafeTown =
      MAP_CATALOG[this.currentMapId].safeZone && this.world.isInSafeTown(p.x, p.y);
    let inActiveCombat = this.activeBossLock !== null || this.activeTrial !== null;
    if (!inActiveCombat && !inSafeTown) {
      const enemies = this.spawner.enemies;
      for (let ei = 0; ei < enemies.length; ei++) {
        const en = enemies[ei]!;
        if (en.hp > 0 && en.state === "aggro") {
          inActiveCombat = true;
          break;
        }
      }
    }
    const wantSprint =
      (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.touchSprint) &&
      moving &&
      p.dashing <= 0;
    const freeTownSprint = wantSprint && inSafeTown;
    if (wantSprint && !inSafeTown && p.stamina > 0) {
      p.sprinting = true;
      const contextSprintMult = inActiveCombat ? 1.0 : 0.5;
      const sprintDrain = resCfg.costs.sprintPerSec * contextSprintMult * resCostFactor * dt;
      p.stamina = Math.max(0, p.stamina - sprintDrain);
      const sprintReleaseDelay = Math.min(inActiveCombat ? 0.3 : 0.25, resCfg.regenDelay);
      p.staminaRegenDelay = Math.max(p.staminaRegenDelay, sprintReleaseDelay);
      if (p.stamina <= 0) {
        p.sprinting = false;
      }
    } else {
      p.sprinting = freeTownSprint;
      const prevDelay = Math.max(0, p.staminaRegenDelay);
      p.staminaRegenDelay = Math.max(0, prevDelay - dt);
      const regenDt = Math.max(0, dt - prevDelay);
      if (regenDt > 0 && p.stamina < p.maxStamina) {
        let tinkerNearTurret = false;
        if (p.classId === "pixel_tinker") {
          if (p.tinkerTurretHaste) {
            tinkerNearTurret = true;
          } else {
            for (let ti = 0; ti < this.turrets.length; ti++) {
              const t = this.turrets[ti]!;
              if (t.hp <= 0) continue;
              const tdx = t.x - p.x;
              const tdy = t.y - p.y;
              if (Math.abs(tdx) <= 128 && Math.abs(tdy) <= 128 && tdx * tdx + tdy * tdy <= 16384) {
                tinkerNearTurret = true;
                break;
              }
            }
          }
        }
        const contextRegenMult = inSafeTown ? 2.0 : inActiveCombat ? 1.0 : 1.5;
        const regenMult = (tinkerNearTurret ? 1.4 : 1.0) * contextRegenMult;
        p.stamina = Math.min(p.maxStamina, p.stamina + resCfg.regenPerSec * regenMult * regenDt);
      }
    }

    if (this.dashEchoes.length > 0) {
      let write = 0;
      for (let i = 0; i < this.dashEchoes.length; i++) {
        const ec = this.dashEchoes[i]!;
        ec.life -= dt;
        if (ec.life > 0) {
          this.dashEchoes[write++] = ec;
        } else if (this._dashEchoPool.length < 8) {
          this._dashEchoPool.push(ec);
        }
      }
      this.dashEchoes.length = write;
    }

    if (p.dashing > 0) {
      this.dashEchoSampleTimer -= dt;
      if (this.dashEchoSampleTimer <= 0) {
        this.dashEchoSampleTimer = 0.032;
        const dashPhase = Math.min(3, Math.max(0, Math.floor((1 - Math.min(1, p.dashing / 0.16)) * 4)));
        let slot = this.dashEchoes.length >= 4 ? this.dashEchoes.shift() : this._dashEchoPool.pop();
        if (!slot) {
          slot = {
            x: p.x,
            y: p.y,
            facing: p.facing,
            facingDir: p.facingDir,
            walkFrame: dashPhase,
            life: 0.2,
            maxLife: 0.2,
          };
        } else {
          slot.x = p.x;
          slot.y = p.y;
          slot.facing = p.facing;
          slot.facingDir = p.facingDir;
          slot.walkFrame = dashPhase;
          slot.life = 0.2;
          slot.maxLife = 0.2;
        }
        this.dashEchoes.push(slot);
      }
      p.dashing -= dt;
      p.vx = p.dashVx;
      p.vy = p.dashVy;
      this.world.moveWithCollision(p, p.dashVx * dt, p.dashVy * dt, p.radius);
    } else {
      this.dashEchoSampleTimer = 0;
    }
    if (p.dashing <= 0 && moving) {
      const sprintMult = p.sprinting ? 1.48 : 1.0;
      const buffMult = p.speedBuffTime > 0 ? 1 + (p.speedBuffPct || 0.28) : 1.0;
      const gustMult = p.chromaGustTime > 0 ? 1.18 : 1.0;
      const huntMult = (p.chromaticHuntTime ?? 0) > 0 ? 1.20 : 1.0;
      const tinkerTurretMult = p.tinkerTurretHaste ? 1.10 : 1.0;
      const comboKiteMult =
        p.classId === "chroma_ranger" ? 1 + Math.min(0.12, (p.precisionCombo ?? 0) * 0.02) : 1.0;
      const exhaustSlow = 1.0;
      let chargeSlow = p.charging && p.chargeTime > 0.18 ? 0.82 : 1.0;
      if (p.classId === "chroma_ranger" && (p.charging || p.attackAnimTime > 0)) {
        const eqWpn = this.inv.getValidEquippedWeapon(p.classId);
        const rSpec = eqWpn ? getRangerWeaponSpec(ITEMS[eqWpn.defId]) : null;
        chargeSlow = rSpec?.moveSpeedWhileAiming ?? 0.85;
      }
      const spd =
        p.spd *
        moveScale *
        sprintMult *
        buffMult *
        gustMult *
        huntMult *
        tinkerTurretMult *
        comboKiteMult *
        exhaustSlow *
        chargeSlow;
      p.vx = mx * spd;
      p.vy = my * spd;
      const movedRes = this.world.moveWithCollision(p, p.vx * dt, p.vy * dt, p.radius);
      // Class-specific stride cadence + 25% sprint speed boost + 1.3x Ranger Chromatic Hunt cadence!
      const classWalkRate =
        p.classId === "bit_rogue"
          ? 9.6
          : p.classId === "chroma_ranger"
            ? 8.6
            : p.classId === "prism_knight"
              ? 6.8
              : 7.6;
      const sprintWalkMult = p.sprinting ? 1.25 : 1.0;
      const huntWalkMult = p.classId === "chroma_ranger" && (p.chromaticHuntTime ?? 0) > 0 ? 1.3 : 1.0;
      p.walkTime += dt * classWalkRate * sprintWalkMult * huntWalkMult;
      const wf = Math.floor(p.walkTime) % 4;
      if (movedRes.movedX || movedRes.movedY) {
        const curTile = this.world.getTileAtWorld(p.x, p.y);
        const nearWater =
          curTile !== TileKind.Bridge &&
          (this.world.getTileAtWorld(p.x + 10, p.y) === TileKind.Water ||
            this.world.getTileAtWorld(p.x - 10, p.y) === TileKind.Water ||
            this.world.getTileAtWorld(p.x, p.y + 10) === TileKind.Water ||
            this.world.getTileAtWorld(p.x, p.y - 10) === TileKind.Water);
        const stepSurface: FootstepSurfaceId = nearWater
          ? "water"
          : curTile === TileKind.Bridge
            ? "town"
            : this.currentBiome;
        sfx.playFootstep(stepSurface, p.sprinting);

        // Biome-tinted 2-3px hero footstep dust puffs on walk/sprint contact frames (wf === 0 || wf === 2)
        if ((wf === 0 || wf === 2) && wf !== this._lastFootstepFrame) {
          this._lastFootstepFrame = wf;
          if (this._qualityTier !== "low") {
            const dustKey = nearWater ? "water" : this.currentMapId;
            const dustCol = BIOME_FOOTSTEP_DUST_COLORS[dustKey] ?? "#d8ccb8";
            const footSide = wf === 0 ? -2.5 : 2.5;
            const puffCount = p.sprinting ? 3 : 2;
            for (let k = 0; k < puffCount; k++) {
              const spread = (k - (puffCount - 1) * 0.5) * 2.2;
              this.vfx.spawnPixelDot(
                p.x - mx * 3 + footSide + spread,
                p.y - 1 + (k & 1),
                -mx * (p.sprinting ? 22 : 12) + spread * 4,
                -(p.sprinting ? 14 : 9) - k * 2,
                dustCol,
                p.sprinting ? 0.24 : 0.19,
                k === 0 && p.sprinting ? 3 : 2
              );
            }
          }
        } else if (wf !== 0 && wf !== 2) {
          this._lastFootstepFrame = wf;
        }

        // Sprint heel dust & class-themed elemental trail particles!
        if (p.sprinting) {
          this.sprintParticleTimer -= dt;
          if (this.sprintParticleTimer <= 0) {
            this.sprintParticleTimer = 0.075;
            const trailCol =
              p.classId === "chroma_mage"
                ? CHROMA_RAINBOW[Math.floor(this.time * 12) % CHROMA_RAINBOW.length]
                : p.classId === "bit_rogue"
                  ? "#b855ff"
                  : p.classId === "pixel_tinker"
                    ? "#5ef2ff"
                    : p.classId === "chroma_ranger"
                      ? "#38e89e"
                      : "#f2d68a";
            this.vfx.spawnPixelDot(
              p.x - mx * 4 + (Math.random() - 0.5) * 4,
              p.y - (p.classId === "chroma_mage" ? 3 : 1),
              -mx * 16 + (Math.random() - 0.5) * 8,
              -8 - Math.random() * 6,
              trailCol,
              0.22,
              p.classId === "chroma_mage" ? 2 : 1
            );
          }
        }
        // Bit Rogue signature: drops crisp square glitch pixels while running!
        if (p.classId === "bit_rogue" && Math.random() < 0.32) {
          const bitCol = Math.random() < 0.5 ? "#ff2e63" : "#2ef2ff";
          this.vfx.spawnPixelDot(
            p.x - p.facing * (4 + Math.random() * 4),
            p.y - 2 - Math.random() * 5,
            -p.vx * 0.08 + (Math.random() - 0.5) * 14,
            -8 - Math.random() * 10,
            bitCol,
            0.26,
            2
          );
        }
      }
      if (this.tutorialActive && !this.inTutorialDojo && BEGINNER_PRACTICE_STEPS[this.tutorialStep]?.id === "move") {
        this.tutorialMoveDist += spd * dt;
        if (this.tutorialMoveDist >= 26) {
          this._advanceTutorial("move");
        }
      }
    } else {
      p.vx = 0;
      p.vy = 0;
      this._lastFootstepFrame = -1;
    }

    // Enforce Boss Arena Territory Lock perimeter barrier
    if (this.activeBossLock) {
      const lock = this.activeBossLock;
      let bossAlive = false;
      for (let i = 0; i < this.spawner.enemies.length; i++) {
        const e = this.spawner.enemies[i]!;
        if (e.uid === lock.bossUid && e.hp > 0) {
          bossAlive = true;
          break;
        }
      }
      if (!bossAlive) {
        this.activeBossLock = null;
        this.ui.onHudUpdate();
      } else {
        const dx = p.x - lock.cx;
        const dy = p.y - lock.cy;
        const maxR = lock.radius - p.radius - 2;
        const d2 = dx * dx + dy * dy;
        if (maxR > 0 && d2 > maxR * maxR && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          p.x = lock.cx + (dx / d) * maxR;
          p.y = lock.cy + (dy / d) * maxR;
          p.dashing = 0;
          const nx = dx / d;
          const ny = dy / d;
          this.vfx.spawnPixelDot(
            lock.cx + nx * lock.radius,
            lock.cy + ny * lock.radius,
            -nx * 24,
            -ny * 24 - 10,
            "#ff3355",
            0.24,
            2
          );
          if (this.time - this.lastBarrierWarn > 2.0) {
            this.lastBarrierWarn = this.time;
            sfx.playForgeFail();
            this.ui.onToast(`🔒 Lãnh Địa ${lock.bossName}: Không thể rút lui khỏi phong ấn!`, "warn");
          }
        }
      }
    }

    // Hold LMB Charge Attack logic (supports Quick-Charge after N3/[E], Ranger chargeMaxSec & Golden Just-Charge Lv2!)
    const reqCharge = this.getRequiredChargeSec();
    const canHoldCharge =
      this._canRangerCharge() &&
      (!this.inTutorialDojo || isTutorialActionUnlocked(this.tutorialStep, this.tutorialDojoSubPhase, "charge"));
    const isJustWindow =
      p.chargeTime >= reqCharge + 0.12 && p.chargeTime <= reqCharge + 0.34;
    if (this.mouseDown && canHoldCharge) {
      p.charging = true;
      p.chargeTime += dt;
      if (p.chargeTime > 0.12 && p.attackAnimTime <= 0) {
        p.facing = Math.cos(p.aimAngle) < 0 ? -1 : 1;
      }
      if (p.chargeTime > reqCharge * 0.85 && Math.random() < 0.45) {
        const ang = Math.random() * Math.PI * 2;
        this.vfx.spawnPixelDot(
          p.x + Math.cos(ang) * 14,
          p.y - 13 + Math.sin(ang) * 14,
          -Math.cos(ang) * 35,
          -Math.sin(ang) * 35,
          isJustWindow ? "#ffffff" : p.chargeTime >= reqCharge ? "#ffe066" : "#4be8ff",
          0.18,
          2
        );
      }
    } else if (p.charging) {
      if (p.chargeTime >= reqCharge && canHoldCharge) {
        const prevNext = p.nextAttackTime ?? 0;
        this.combat.performChargedAttack(combatCtx, isJustWindow);
        if ((p.nextAttackTime ?? 0) > prevNext) {
          this._broadcastHeroFx("charge");
          this._advanceTutorial("charge");
        }
      }
      p.charging = false;
      p.chargeTime = 0;
    }

    // High-tier (Epic / Legendary) or +5/+7+ Weapon Glow & Infused Element Particles!
    const wpnInst = this.inv.getValidEquippedWeapon(p.classId);
    const wpnDef = wpnInst ? ITEMS[wpnInst.defId] : undefined;
    const wpnLv = wpnInst?.enhanceLevel ?? 0;
    const isHighTierWeapon =
      wpnDef?.rarity === "epic" || wpnDef?.rarity === "legendary" || wpnLv >= 7;
    if (isHighTierWeapon || wpnLv >= 5) {
      const bleachedHere = !this.colorSys.isWorldPosRestored(p.x, p.y);
      const animState = this._resolveHeroAnimState(p, moving);
      const anchor = getWeaponAnchorOffset(p.facing, p.facingDir, animState);
      const wx = p.x + anchor.dx;
      const wy = p.y + anchor.dy;

      const infCol = wpnInst?.infusedElement
        ? ELEMENT_META[wpnInst.infusedElement].color
        : null;

      this.weaponGlowTimer -= dt;
      if (this.weaponGlowTimer <= 0) {
        this.weaponGlowTimer = wpnLv >= 8 || wpnDef?.rarity === "legendary" ? 0.08 : 0.13;
        const a = this.time * 4.5 + Math.random() * 1.4;
        const col = bleachedHere
          ? "#c2c9d6"
          : wpnLv >= 10 || wpnDef?.rarity === "legendary"
            ? CHROMA_RAINBOW[Math.floor(this.time * 8) % CHROMA_RAINBOW.length]
            : infCol ?? (wpnDef?.rarity === "epic" ? "#c266ff" : "#ffe066");
        this.vfx.spawnPixelDot(
          wx + Math.cos(a) * 4,
          wy + Math.sin(a) * 4,
          (Math.random() - 0.5) * 8,
          -14,
          col,
          0.32,
          1
        );
      }

      if (isHighTierWeapon && !bleachedHere) {
        this.weaponPixelfxTimer -= dt;
        if (this.weaponPixelfxTimer <= 0) {
          this.weaponPixelfxTimer =
            wpnDef?.rarity === "legendary" || wpnLv >= 9 ? 0.55 : 0.85;
          const preset =
            wpnDef?.rarity === "legendary" || wpnLv >= 8
              ? "crit-gold"
              : wpnDef?.rarity === "epic"
                ? "hit-poison"
                : "hit-cyan";
          this.vfx.spawnPooled(preset, { x: wx, y: wy, scale: 0.65 });
        }
      }
    }

    // Hidden Gear Shimmer Particles (respects Bleached vs Restored state!)
    let hasHiddenEquipped = false;
    for (const slot of EQUIP_SLOTS) {
      const eq = this.inv.equipment[slot];
      if (eq && ITEMS[eq.defId]?.isHidden) {
        hasHiddenEquipped = true;
        break;
      }
    }
    if (hasHiddenEquipped && Math.random() < 0.28) {
      const bleachedHere = !this.colorSys.isWorldPosRestored(p.x, p.y);
      const col = bleachedHere
        ? "#cfd6e3"
        : CHROMA_RAINBOW[Math.floor(this.time * 10 + Math.random() * 6) % CHROMA_RAINBOW.length];
      this.vfx.spawnPixelDot(
        p.x + (Math.random() - 0.5) * 14,
        p.y - 4 - Math.random() * 12,
        (Math.random() - 0.5) * 10,
        -12,
        col,
        0.36,
        1
      );
    }

    // Combat, Enemies, Spawners, VFX
    const desiredPartySize = this.coop.isConnected ? this.getSameMapPartySize() : 1;
    if (this.spawner.getCoopPartySize() !== desiredPartySize) {
      this.spawner.setCoopPartySize(desiredPartySize);
    }
    this.combat.update(combatCtx, dt);
    this.spawner.update(dt, p.x, p.y, this.vfx);
    if (this.inTutorialDojo) {
      this._updateTutorialDojo(dt);
    }
    this._updateActiveTrial(dt);
    this.vfx.update(dt);

    // Magnetic Pull + Auto-pickup when walking near Ground Loot (boosted +60px by Energy Siphon!)
    const magnetBonus = p.hasEnergySiphon ? 60 : 0;
    const maxPullRange = 58 + magnetBonus;
    for (let i = this.spawner.groundLoot.length - 1; i >= 0; i--) {
      if (p.downed) break;
      const l = this.spawner.groundLoot[i]!;
      if (l.age < 0.28) continue;
      const dx = p.x - l.x;
      const dy = p.y - l.y;
      if (Math.abs(dx) > maxPullRange || Math.abs(dy) > maxPullRange) continue;
      const d2 = dx * dx + dy * dy;
      const isEquip = l.kind === "item" && l.item && ITEMS[l.item.defId]?.category === "equipment";
      const magnetRadius = (isEquip ? 44 : 58) + magnetBonus;
      if (d2 < magnetRadius * magnetRadius && d2 > 1) {
        const d = Math.sqrt(d2);
        const willAutoSell = Boolean(l.item && this.inv.shouldAutoSell(l.item, this.player.classId));
        if (!isEquip || willAutoSell || this.inv.bag.length < this.inv.bagCapacity) {
          const pull = (isEquip ? 145 + magnetBonus * 0.6 : 190 + magnetBonus * 0.8) * dt;
          l.x += (dx / d) * Math.min(d, pull);
          l.y += (dy / d) * Math.min(d, pull);
        }
      }
      if (d2 < 289) {
        this._pickupGroundLoot(l);
      }
    }

    // Detect biome transitions (shows nice biome banner toast!)
    const biome = this.world.getBiomeAtWorld(p.x, p.y);
    if (biome !== this.currentBiome) {
      this.currentBiome = biome;
      const cfg = BIOME_CONFIGS[biome];
      this.ui.onToast(`Tiến vào ${cfg.name} (${cfg.levelRange})`, "info");
    }
    this.currentMapId = this.world.mapId ?? biome;
    this._markMapDiscovered(this.currentMapId);

    // Nearest [F] Interactable (includes Ancient Lore Tablets & Starter Stash!)
    const needsStarterStash =
      !this.inv.getValidEquippedWeapon(p.classId) && this.inv.stash.length > 0;
    this.nearestInteractable = this.inTutorialDojo
      ? null
      : findNearestInteractable(
          p.x,
          p.y,
          this.colorSys,
          this.spawner.chests,
          this.spawner.groundLoot,
          this.discoveredLore,
          needsStarterStash,
          this.completedTrials,
          this.getPostgameUnlocked(),
          this.currentMapId,
          this.unlockedMapWaypointsByMap.get(this.currentMapId),
          this.unlockedPortalIds,
          this.noticeBoardRead
        );

    // Smooth camera follow clamped to world bounds
    const targetCamX = this._clampCamX(p.x - this.viewW / 2);
    const targetCamY = this._clampCamY(p.y - this.viewH / 2);
    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 10);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 10);

    // Biome ambient particle & atmosphere update (zero-GC typed pool)
    this.atmosphere.update(
      dt,
      this.currentMapId,
      this.camX,
      this.camY,
      this.viewW,
      this.viewH,
      this._qualityTier
    );

    // Update World-Space Running Ribbon / Footstep Trails & Honor Crest Bursts
    if (!p.downed) {
      this.trailSys.recordActorPosition("local", p.x, p.y, this.profile.trailFx, {
        facing: p.facing,
        dashing: p.dashing > 0,
        classAccent: getClassDef(p.classId).accent,
      });
    }
    if (this.remotePlayers.size > 0 || this.publicPlayers.size > 0) {
      const others = this._iterVisibleOtherPlayers();
      for (let i = 0; i < others.length; i++) {
        const rp = others[i]!;
        if (!this._isSameWorldInstance(rp.snap.mapId)) continue;
        if (!rp.snap.downed && rp.snap.hp > 0) {
          this.trailSys.recordActorPosition(rp.snap.id, rp.renderX, rp.renderY, rp.snap.trailFx, {
            facing: rp.snap.facing,
            dashing: rp.snap.animState === "dash",
            classAccent: getClassDef(rp.snap.classId).accent,
          });
        }
      }
    }
    this.trailSys.update(dt);

    this.achievementCheckTimer += dt;
    if (this.achievementCheckTimer >= 1.2) {
      this.achievementCheckTimer = 0;
      this.evaluateAchievements(false);
    }

    // Auto-save every 18s & HUD throttled sync (~12 Hz)
    this.autoSaveTimer += dt;
    if (this.autoSaveTimer >= 18) {
      this.autoSaveTimer = 0;
      this.saveGame(false);
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.ui.onHudUpdate();
    }
  }

  private _snapCamera() {
    this.camX = this._clampCamX(this.player.x - this.viewW / 2);
    this.camY = this._clampCamY(this.player.y - this.viewH / 2);
  }

  private _syncMapState(markDiscovered = true) {
    this.currentBiome = this.world.getBiomeAtWorld(this.player.x, this.player.y);
    this.currentMapId = this.world.mapId ?? this.currentBiome;
    if (markDiscovered) {
      this._markMapDiscovered(this.currentMapId);
    }
  }

  private _markMapDiscovered(mapId: MapId) {
    if (this.discoveredMapIds.has(mapId)) return;
    this.discoveredMapIds.add(mapId);
    if (this.running && !this.demoMode) this.saveGame(false);
  }

  private _getInteractFocusMode(
    wx: number,
    wy: number,
    isActiveNearest: boolean,
    hoverRadius = 17,
    worldMouse?: { x: number; y: number } | null
  ): InteractFocusMode {
    if (isActiveNearest) return "active";
    if (!this.mobileMode && this.activeModal === null) {
      const wm = worldMouse ?? this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      const dx = wm.x - wx;
      const dy = wm.y - (wy - 8);
      if (dx * dx + dy * dy <= hoverRadius * hoverRadius) return "hover";
    }
    return "none";
  }

  private _allocDrawSlot(y: number, kind: DrawQueueKind): DrawQueueSlot {
    let slot: DrawQueueSlot;
    if (this._drawSlotCount < this._drawSlotPool.length) {
      slot = this._drawSlotPool[this._drawSlotCount++]!;
    } else {
      slot = {
        y: 0,
        kind: "prop",
        sx: 0,
        sy: 0,
        shW: 0,
        focusMode: "none",
        locked: false,
        isSealed: false,
        minLevel: 1,
        tierColor: "",
        unlocked: false,
        isRespawnPoint: false,
        isRead: false,
        complete: false,
        active: false,
        isEcho: false,
        color: "",
        showPlaque: false,
        pa1NpcKind: null,
        facing: 1,
        bleached: false,
        marker: null,
        overclocked: false,
        isSuper: false,
        visibleEnemyCount: 0,
        moving: false,
      };
      this._drawSlotPool.push(slot);
      this._drawSlotCount++;
    }
    slot.y = y;
    slot.kind = kind;
    this._activeDrawSlots.push(slot);
    return slot;
  }

  private _resetHeroDrawOpts() {
    const o = this._heroDrawOpts;
    o.gender = "male";
    o.scale = 1;
    o.animState = "idle";
    o.attackKind = undefined;
    o.attackProgress = undefined;
    o.comboStep = undefined;
    o.skillRecast = undefined;
    o.sprinting = undefined;
    o.strafeDir = undefined;
    o.turnFlash = undefined;
    o.huntActive = undefined;
    o.attackElement = undefined;
    o.aimAngle = undefined;
    o.dashAngle = undefined;
    o.shieldGuard = undefined;
    o.hitFlash = undefined;
    o.bleached = undefined;
    o.silhouette = undefined;
    o.silhouetteColor = undefined;
    o.chargePct = undefined;
    o.aegisActive = undefined;
    o.buffActive = undefined;
    o.setAuraColor = undefined;
    o.prismStacks = undefined;
    o.mageNextElement = undefined;
    o.rogueCritEmpowered = undefined;
    o.roguePostDashGlitch = undefined;
    o.tinkerTurretTether = undefined;
    o.rangerPrecisionStacks = undefined;
    o.rangerWindEmpowered = undefined;
  }

  private _renderDrawSlot(ctx: CanvasRenderingContext2D, slot: DrawQueueSlot) {
    const sx = slot.sx;
    const sy = slot.sy;
    const lightBatch = this.vfx.lightCollector;

    switch (slot.kind) {
      case "prop": {
        const img = slot.img!;
        ctx.fillStyle = "rgba(8, 10, 20, 0.32)";
        ctx.fillRect(Math.round(sx - slot.shW / 2), sy - 2, slot.shW, 4);
        ctx.drawImage(img, Math.round(sx - img.width / 2), Math.round(sy - img.height + 4));
        slot.img = undefined;
        return;
      }
      case "building": {
        const img = slot.img!;
        ctx.fillStyle = "rgba(8, 10, 20, 0.3)";
        ctx.fillRect(sx - 27, sy - 1, 54, 7);
        ctx.drawImage(img, Math.round(sx - img.width / 2), Math.round(sy - img.height + 6));
        slot.img = undefined;
        return;
      }
      case "class_altar": {
        drawPa1ClassAltar(ctx, {
          x: sx,
          y: sy + 5,
          focusMode: slot.focusMode,
          time: this.time,
          lightBatch,
        });
        drawPa1Plaque(ctx, sx, Math.round(sy - 44), "ĐÀI ĐỔI CLASS [F]", "#5ef2ff");
        return;
      }
      case "stash_chest": {
        const needsStarterStash =
          !this.inv.getValidEquippedWeapon(this.player.classId) && this.inv.stash.length > 0;
        drawPa1StashChest(ctx, {
          x: sx,
          y: sy + 2,
          needsStarterStash,
          modalOpen: this.activeModal === "stash",
          time: this.time,
          focusMode: slot.focusMode,
          lightBatch,
        });
        const label = needsStarterStash ? "RƯƠNG TÂN THỦ [F]" : "RƯƠNG ĐỒ [F]";
        drawPa1Plaque(ctx, sx, Math.round(sy - 32), label, needsStarterStash ? "#ffe066" : "#5ef2ff");
        if (needsStarterStash) {
          const by = Math.round(sy - 44 + Math.sin(this.time * 7) * 2);
          ctx.fillStyle = "#080710";
          ctx.fillRect(sx - 5, by - 1, 10, 10);
          ctx.fillStyle = (Math.floor(this.time * 6) & 1) === 0 ? "#ffe066" : "#ffffff";
          ctx.fillRect(sx - 4, by, 8, 8);
          ctx.fillStyle = "#080710";
          ctx.fillRect(sx - 2, by + 1, 1, 3);
          ctx.fillRect(sx - 2, by + 5, 1, 1);
        }
        return;
      }
      case "gacha_altar": {
        drawPa1GachaAltar(ctx, {
          x: sx,
          y: sy + 2,
          modalOpen: this.activeModal === "gacha",
          time: this.time,
          focusMode: slot.focusMode,
          lightBatch,
        });
        drawPa1Plaque(ctx, sx, Math.round(sy - 42), "ĐÀI GACHA [F]", "#ff99cc");
        return;
      }
      case "notice_board": {
        drawPa1NoticeBoard(ctx, {
          x: sx,
          y: sy + 2,
          read: this.noticeBoardRead,
          focusMode: slot.focusMode,
          time: this.time,
          lightBatch,
        });
        if (slot.focusMode !== "none" || !this.noticeBoardRead) {
          drawPa1Plaque(
            ctx,
            sx,
            Math.round(this.noticeBoardRead ? sy - 31 : sy - 43),
            "BẢNG THÔNG BÁO [F]",
            "#ffe066"
          );
        }
        return;
      }
      case "portal": {
        const portal = slot.portal!;
        drawPa1Portal(ctx, {
          x: sx,
          y: sy,
          toMapId: portal.toMapId,
          locked: slot.locked,
          tierColor: slot.tierColor,
          time: this.time,
          focusMode: slot.focusMode,
          lightBatch,
        });
        if (slot.isSealed) {
          ctx.fillStyle = "#100c18";
          ctx.fillRect(sx - 4, sy - 11, 8, 5);
          ctx.fillStyle = "#ff4466";
          ctx.fillRect(sx - 3, sy - 9, 6, 2);
          ctx.fillStyle = "#ffe066";
          ctx.fillRect(sx - 1, sy - 10, 2, 4);
        }
        slot.portal = undefined;
        return;
      }
      case "portal_plaque": {
        const portal = slot.portal!;
        drawPa1PortalPlaque(
          ctx,
          sx,
          sy,
          portal.toMapId,
          slot.locked,
          slot.minLevel,
          slot.tierColor
        );
        slot.portal = undefined;
        return;
      }
      case "waypoint": {
        drawPa1Waypoint(ctx, {
          x: sx,
          y: sy + 2,
          theme: slot.theme!,
          unlocked: slot.unlocked,
          isRespawnPoint: slot.isRespawnPoint,
          time: this.time,
          focusMode: slot.focusMode,
          lightBatch,
        });
        return;
      }
      case "lore": {
        drawPa1LoreTablet(ctx, {
          x: sx,
          y: sy + 2,
          read: slot.isRead,
          focusMode: slot.focusMode,
          time: this.time,
          lightBatch,
        });
        return;
      }
      case "trial": {
        drawPa1TrialShrine(ctx, {
          x: sx,
          y: sy + 2,
          completed: slot.complete,
          active: slot.active,
          isEcho: slot.isEcho,
          focusMode: slot.focusMode,
          time: this.time,
          lightBatch,
        });
        if (slot.active) {
          const radius = Math.max(28, Math.round(78 - (this.activeTrial?.elapsed ?? 0) * 1.35));
          ctx.fillStyle = "#ffe066";
          for (let offset = -radius; offset <= radius; offset += 4) {
            const edge = Math.round(Math.sqrt(radius * radius - offset * offset));
            ctx.fillRect(sx + offset, sy - edge, 2, 2);
            ctx.fillRect(sx + offset, sy + edge, 2, 2);
            ctx.fillRect(sx - edge, sy + offset, 2, 2);
            ctx.fillRect(sx + edge, sy + offset, 2, 2);
          }
        }
        if (slot.showPlaque) {
          drawPa1Plaque(ctx, sx, sy - 36, slot.active ? "ĐANG THỬ THÁCH" : "THỬ THÁCH [F]", slot.color);
        }
        return;
      }
      case "totem": {
        const totem = slot.totem!;
        drawPa1ArenaTotem(ctx, {
          x: sx,
          y: sy + 2,
          element: totem.element,
          lit: totem.lit,
          hitFlash: totem.hitFlash > 0,
          focusMode: slot.focusMode,
          showHitBadge: !totem.lit,
          time: this.time,
          lightBatch,
        });
        slot.totem = undefined;
        return;
      }
      case "chest": {
        const ch = slot.chest!;
        drawPa1CampChest(ctx, {
          x: sx,
          y: sy + 1,
          rarity: ch.rarity,
          state: ch.state,
          openedAt: ch.openedAt,
          time: this.time,
          focusMode: slot.focusMode,
          lightBatch,
        });
        slot.chest = undefined;
        return;
      }
      case "mine": {
        const res = slot.res!;
        drawPa1MineNode(ctx, {
          x: sx,
          y: sy + 2,
          kind: res.def.kind,
          alive: res.alive,
          hp: res.hp,
          maxHp: res.maxHp,
          hitFlash: res.hitFlash,
          respawnTimer: res.respawnTimer,
          respawnSec: res.def.respawnSec,
          focusMode: slot.focusMode,
          time: this.time,
          lightBatch,
        });
        slot.res = undefined;
        return;
      }
      case "npc": {
        const npc = slot.npc!;
        let badgeTopY = sy - 33;
        if (slot.pa1NpcKind) {
          drawPa1Npc(ctx, slot.pa1NpcKind, {
            x: sx,
            y: sy + 2,
            facing: slot.facing,
            drawScale: 1,
            time: this.time,
            bleached: slot.bleached,
            focusMode: slot.focusMode,
            accentHex: npc.accent,
            lightBatch,
          });
        } else {
          drawGroundedShadow(ctx, sx, sy, 6, 2, 0.35);
          const spriteKey = getNpcSpriteKey(npc.id) as keyof typeof sprites.npcs;
          const sp = sprites.npcs[spriteKey] ?? sprites.npcs.elder;
          const bob = Math.floor(this.time * 2) & 1;
          const img = slot.facing < 0 ? sp.left : sp.right;
          if (slot.focusMode !== "none") {
            ctx.fillStyle = slot.focusMode === "active" ? "#ffe066" : npc.accent;
            ctx.fillRect(sx - 8, sy - sp.h + bob, 3, 1);
            ctx.fillRect(sx + 5, sy - sp.h + bob, 3, 1);
            ctx.fillRect(sx - 8, sy + 1, 3, 1);
            ctx.fillRect(sx + 5, sy + 1, 3, 1);
          }
          ctx.drawImage(img, Math.round(sx - sp.w / 2), Math.round(sy - sp.h + 2 + bob));
          badgeTopY = sy - sp.h - 3 + bob;
        }

        const marker = slot.marker;
        if (marker) {
          const by = badgeTopY + Math.round(Math.sin(this.time * 6) * 2);
          ctx.fillStyle = "#100c18";
          ctx.fillRect(sx - 5, by - 1, 10, 10);
          ctx.fillStyle = marker === "?" ? "#44ee88" : "#ffe066";
          ctx.fillRect(sx - 4, by, 8, 8);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(sx - 4, by, 8, 1);
          ctx.fillStyle = "#100c18";
          rasterText(marker, "mini", (gx: number, gy: number) => ctx.fillRect(sx - 2 + gx, by + 1 + gy, 1, 1));
        } else if (!slot.pa1NpcKind) {
          ctx.fillStyle = "#100c18";
          ctx.fillRect(sx - 2, badgeTopY - 1, 4, 4);
          ctx.fillStyle = npc.accent;
          ctx.fillRect(sx - 1, badgeTopY, 2, 2);
        }
        slot.npc = undefined;
        slot.pa1NpcKind = null;
        return;
      }
      case "turret": {
        const t = slot.turret!;
        const isSuper = (t.superModeTime ?? 0) > 0;
        if (isSuper) {
          ctx.fillStyle = "rgba(255, 224, 102, 0.25)";
          ctx.beginPath();
          ctx.ellipse(sx, sy + 2, 13, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = ((Math.floor(this.time * 12) & 1) === 0) ? "#ffe066" : "#5ef2ff";
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        drawPa1Turret(ctx, sx, sy + 2, {
          time: this.time,
          overclocked: t.overclockTime > 0 || isSuper,
          hitFlash: t.hitFlash > 0,
          bleached: slot.bleached,
          lightBatch,
        });
        ctx.fillStyle = "#100c18";
        ctx.fillRect(sx - 7, sy - 20, 14, 3);
        ctx.fillStyle = isSuper ? "#5ef2ff" : t.overclockTime > 0 ? "#ffe066" : "#44ee88";
        ctx.fillRect(sx - 6, sy - 19, Math.max(1, Math.round((t.hp / t.maxHp) * 12)), 1);
        slot.turret = undefined;
        return;
      }
      case "remote_turret": {
        drawPa1Turret(ctx, sx, sy + 2, {
          time: this.time,
          overclocked: false,
          hitFlash: false,
          bleached: slot.bleached,
          lightBatch,
        });
        return;
      }
      case "enemy": {
        const e = slot.enemy!;
        const airborneLift =
          (e.airborneTime ?? 0) > 0
            ? Math.round(Math.sin(Math.min(1, (e.airborneTime ?? 0) / 0.8) * Math.PI) * 14)
            : 0;
        const drawY = sy - airborneLift;
        const frame = Math.floor(e.walkTime * 5) & 1;
        const atlasSz = getCodixelEnemySize(e.defId);
        let isMoving = e.dashTime > 0;
        if (
          !isMoving &&
          e.stunTime <= 0 &&
          e.rootTime <= 0 &&
          (e.airborneTime ?? 0) <= 0
        ) {
          if (e.state === "leash") {
            isMoving = true;
          } else if (e.state === "patrol") {
            const pdx = e.patrolTargetX - e.x;
            const pdy = e.patrolTargetY - e.y;
            isMoving = pdx * pdx + pdy * pdy >= 36;
          } else if (e.state === "aggro") {
            const adx = this.player.x - e.x;
            const ady = this.player.y - e.y;
            const stopD = e.radius + this.player.radius + 3;
            isMoving = adx * adx + ady * ady > stopD * stopD;
          }
        }

        const animProgress =
          e.animTime > 0
            ? Math.min(1, Math.max(0, 1 - e.animTime / Math.max(0.05, e.animDuration)))
            : 0;
        const animKind = e.animTime > 0 ? e.animKind : "idle";
        const isElite = Boolean(e.eliteAffixes && e.eliteAffixes.length > 0);
        const skipLightPass =
          shouldSkipMobLightPass(slot.visibleEnemyCount, e.isBoss, isElite) ||
          (!e.isBoss && !isElite && slot.visibleEnemyCount > this._effectiveMobLightLodThreshold);
        const bleachShieldPct = e.maxBleachShield > 0 ? e.bleachShield / e.maxBleachShield : 0;
        const staggerCheckPct =
          e.staggerChannelMax && (e.staggerChannelTimer ?? 0) > 0
            ? Math.min(1, Math.max(0, 1 - (e.staggerChannelTimer ?? 0) / e.staggerChannelMax))
            : 0;
        let bossPhase: 1 | 2 | 3 | undefined;
        if (e.isBoss) {
          const hpPct = e.maxHp > 0 ? e.hp / e.maxHp : 1;
          const hpPhase: 1 | 2 | 3 = hpPct <= 0.3 ? 3 : hpPct <= 0.65 ? 2 : 1;
          const entityPhase: 1 | 2 | 3 = e.phase >= 3 ? 3 : e.phase === 2 ? 2 : 1;
          bossPhase = entityPhase > hpPhase ? entityPhase : hpPhase;
        }

        const eo = this._enemyDrawOpts;
        eo.defId = e.defId;
        eo.uid = e.uid;
        eo.x = sx;
        eo.y = drawY;
        eo.facingDir = e.facingDir;
        eo.animKind = animKind;
        eo.animProgress = animProgress;
        eo.animAngle = e.animAngle;
        eo.walkTime = e.walkTime;
        eo.isMoving = isMoving;
        eo.isBoss = e.isBoss;
        eo.hitFlash = e.hitFlash > 0;
        eo.guardTime = e.guardTime;
        eo.dashTime = e.dashTime;
        eo.dashVx = e.dashVx;
        eo.dashVy = e.dashVy;
        eo.spawnAnimTime = e.spawnAnimTime;
        eo.alertTimer = e.alertTimer;
        eo.hurtTilt = e.hurtTilt;
        eo.skipShadow = true;
        eo.skipLightPass = skipLightPass;
        eo.staggered = (e.staggeredTime ?? 0) > 0 || (e.isBoss && e.stunTime > 0);
        eo.bleachShieldPct = bleachShieldPct;
        eo.staggerCheckPct = staggerCheckPct;
        eo.bossPhase = bossPhase;
        eo.time = this.time;
        const drewAtlas = drawCodixelEnemy(ctx, eo);

        let sp: ReturnType<typeof sprites.getEnemy> | null = null;
        if (!drewAtlas) {
          sp = sprites.getEnemy(e.defId, frame);
          const img =
            e.hitFlash > 0
              ? e.facing < 0
                ? sp.whiteLeft
                : sp.whiteRight
              : e.facing < 0
                ? sp.left
                : sp.right;
          const cs = Math.cos(e.animAngle);
          const sn = Math.sin(e.animAngle);
          const isFloater =
            e.defId === "cinder_imp" || e.defId === "void_wraith" || e.defId === "boss_the_eraser";
          let ox = 0;
          let oy = (isFloater ? Math.round(Math.sin(this.time * 4.5 + e.uid) * 2.5) : 0) - airborneLift;
          let sX = 1;
          let sY = 1;
          if (!isFloater && !isMoving && animKind === "idle") {
            const b = Math.sin(this.time * 3.5 + e.uid);
            sX = 1 - b * 0.03;
            sY = 1 + b * 0.035;
          }
          if (animKind === "molten_slam" || animKind === "void_slam") {
            if (animProgress < 0.32) {
              const k = animProgress / 0.32;
              sX = 1 + 0.16 * k;
              sY = 1 - 0.14 * k;
            } else if (animProgress < 0.72) {
              const arc = Math.sin(((animProgress - 0.32) / 0.4) * Math.PI);
              oy -= Math.round(arc * 14);
              sX = 0.92;
              sY = 1.12;
            } else {
              const k = 1 - (animProgress - 0.72) / 0.28;
              sX = 1 + 0.25 * k;
              sY = 1 - 0.22 * k;
            }
          } else if (
            animKind === "ember_cast" ||
            animKind === "ember_volley" ||
            animKind === "void_barrage" ||
            animKind === "erase_cast"
          ) {
            if (animProgress < 0.34) {
              ox += ((Math.floor(this.time * 45) & 1) ? 1 : -1);
              sX = 0.94;
              sY = 1.08;
            } else {
              const k = 1 - (animProgress - 0.34) / 0.66;
              ox += Math.round(cs * 3 * k);
              oy += Math.round(sn * 2 * k);
              sX = 1 + 0.1 * k;
              sY = 0.94;
            }
          } else if (animKind === "amber_roll" || animKind === "void_blink") {
            sX = 1.12;
            sY = 0.9;
          }
          if (e.isBoss && ((e.staggeredTime ?? 0) > 0 || e.stunTime > 0)) {
            sY *= 0.84;
            sX *= 1.1;
            oy += 3;
          }
          if (e.hitFlash > 0) {
            if (e.isBoss) {
              ox += ((Math.floor(this.time * 68) + e.uid) & 1) ? 1.5 : -1.5;
            } else {
              sX *= 1.18;
              sY *= 0.84;
              ox += ((Math.floor(this.time * 55) + e.uid) & 1) ? 1 : -1;
            }
          }

          if (e.dashTime > 0 && e.hitFlash <= 0) {
            const baseImg = e.facing < 0 ? sp.left : sp.right;
            const dLen = Math.sqrt(e.dashVx * e.dashVx + e.dashVy * e.dashVy) || 1;
            for (let g = 2; g >= 1; g--) {
              ctx.save();
              ctx.globalAlpha = g === 1 ? 0.35 : 0.18;
              ctx.translate(
                Math.round(sx + ox - (e.dashVx / dLen) * g * 5),
                Math.round(sy + oy - (e.dashVy / dLen) * g * 4)
              );
              ctx.scale(sX, sY);
              ctx.drawImage(baseImg, -sp.w / 2, -sp.h);
              ctx.restore();
            }
          }

          if (sX === 1 && sY === 1) {
            ctx.drawImage(img, Math.round(sx + ox - sp.w / 2), Math.round(sy + oy - sp.h));
          } else {
            ctx.save();
            ctx.translate(Math.round(sx + ox), Math.round(sy + oy));
            ctx.scale(sX, sY);
            ctx.drawImage(img, -sp.w / 2, -sp.h);
            ctx.restore();
          }
        }

        // Cryo-Root vines at enemy feet
        if (e.rootTime > 0) {
          ctx.fillStyle = "#22a855";
          ctx.fillRect(sx - 6, sy - 3, 12, 2);
          ctx.fillStyle = "#78ffae";
          ctx.fillRect(sx - 4, sy - 5, 2, 3);
          ctx.fillRect(sx + 2, sy - 5, 2, 3);
        }

        const spriteH = drewAtlas && atlasSz ? atlasSz.h : (sp ?? sprites.getEnemy(e.defId, frame)).h;
        const topY = drawY - spriteH;
        if ((e.counterWindupTime ?? 0) > 0) {
          ctx.fillStyle = "#240d18";
          ctx.fillRect(sx - 3, topY - 19, 6, 8);
          ctx.fillStyle = "#ff6655";
          ctx.fillRect(sx - 1, topY - 17, 2, 4);
          ctx.fillRect(sx - 1, topY - 12, 2, 1);
        }
        if (e.element) {
          ctx.fillStyle = "#100c18";
          ctx.fillRect(sx - 3, topY - 11, 6, 5);
          ctx.fillStyle = ELEMENT_META[normalizeElement(e.element)].color;
          ctx.fillRect(sx - 2, topY - 10, 4, 3);
        }
        if ((e.voidMarkStacks ?? 0) > 0) {
          const count = Math.min(3, e.voidMarkStacks ?? 0);
          const startX = sx - (count * 4) / 2;
          for (let m = 0; m < count; m++) {
            ctx.fillStyle = "#14081f";
            ctx.fillRect(Math.round(startX + m * 4) - 1, topY - 17, 4, 4);
            ctx.fillStyle = m === 2 ? "#ff55aa" : "#d56bff";
            ctx.fillRect(Math.round(startX + m * 4), topY - 16, 2, 2);
          }
        }
        if ((e.rogueDeathMarkTime ?? 0) > 0) {
          ctx.fillStyle = ((Math.floor(this.time * 14) & 1) === 0) ? "#ff3366" : "#ff88cc";
          ctx.fillRect(sx - 3, topY - 22, 2, 2);
          ctx.fillRect(sx + 1, topY - 22, 2, 2);
          ctx.fillRect(sx - 1, topY - 20, 2, 2);
          ctx.fillRect(sx - 3, topY - 18, 2, 2);
          ctx.fillRect(sx + 1, topY - 18, 2, 2);
        }
        if ((e.rangerMarkStacks ?? 0) > 0) {
          const rCount = Math.min(2, e.rangerMarkStacks ?? 0);
          const rStartX = sx - (rCount * 5) / 2;
          for (let r = 0; r < rCount; r++) {
            ctx.fillStyle = "#0e1d16";
            ctx.fillRect(Math.round(rStartX + r * 5) - 1, topY - 17, 4, 4);
            ctx.fillStyle = r === 1 ? "#ffe066" : "#38e89e";
            ctx.fillRect(Math.round(rStartX + r * 5), topY - 16, 2, 2);
          }
        }
        if ((e.weakenTime ?? 0) > 0) {
          ctx.fillStyle = "#ffaa33";
          ctx.fillRect(sx + 6, topY - 12, 2, 4);
          ctx.fillRect(sx + 5, topY - 9, 4, 1);
        }
        if (e.disruptTime > 0) {
          const dx = Math.round(Math.sin(this.time * 18 + e.uid) * 4);
          ctx.fillStyle = "#b266ff";
          ctx.fillRect(sx + dx, topY - 8, 2, 2);
        }
        if (e.enrageBuffTime > 0) {
          ctx.fillStyle = "#ff5533";
          ctx.fillRect(sx - 6, sy - 2, 2, 2);
          ctx.fillRect(sx + 4, sy - 2, 2, 2);
        }

        if (e.isBoss && staggerCheckPct > 0) {
          const bw = 32;
          ctx.fillStyle = "#140c18";
          ctx.fillRect(sx - 17, topY - 14, bw + 2, 5);
          ctx.fillStyle = "#ffe066";
          ctx.fillRect(sx - 16, topY - 13, Math.max(2, Math.round((1 - staggerCheckPct) * bw)), 3);
        }

        if (e.stunTime > 0) {
          const ox = Math.round(Math.cos(this.time * 10) * 6);
          ctx.fillStyle = "#ffe066";
          ctx.fillRect(sx + ox - 1, topY - 13, 3, 2);
          ctx.fillRect(sx - ox - 1, topY - 11, 2, 2);
        } else if (e.vulnTime > 0) {
          ctx.fillStyle = "#100c18";
          ctx.fillRect(sx - 2, topY - 16, 4, 7);
          ctx.fillStyle = "#5ef2ff";
          ctx.fillRect(sx - 1, topY - 15, 2, 5);
          ctx.fillStyle = "#ffe066";
          ctx.fillRect(sx - 2, topY - 14, 4, 1);
        }

        const hasOverheadBar = !e.isBoss && (e.hp < e.maxHp || e.bleachShield > 0);
        if (hasOverheadBar) {
          ctx.fillStyle = "#100c18";
          ctx.fillRect(sx - 8, topY - 4, 16, 3);
          ctx.fillStyle = "#ff3355";
          ctx.fillRect(sx - 7, topY - 3, Math.max(1, Math.round((e.hp / e.maxHp) * 14)), 1);
          if (e.bleachShield > 0 && e.maxBleachShield > 0) {
            ctx.fillStyle = "#100c18";
            ctx.fillRect(sx - 8, topY - 7, 16, 2);
            ctx.fillStyle = "#b8d0eb";
            ctx.fillRect(
              sx - 7,
              topY - 7,
              Math.max(1, Math.round((e.bleachShield / e.maxBleachShield) * 14)),
              1
            );
          }
        }
        const lvDiff = e.level - this.player.level;
        const rolePrefix = !e.isBoss && e.mobRole === "support" ? "+" : "";
        const lvTag = `${rolePrefix}LV.${e.level}`;
        let highestY = topY;
        if (hasOverheadBar) {
          highestY = e.bleachShield > 0 && e.maxBleachShield > 0 ? topY - 7 : topY - 4;
        }
        if (e.element) highestY = Math.min(highestY, topY - 11);
        if (e.stunTime > 0) highestY = Math.min(highestY, topY - 13);
        else if (e.vulnTime > 0) highestY = Math.min(highestY, topY - 16);
        if (e.isBoss && staggerCheckPct > 0) highestY = Math.min(highestY, topY - 16);
        if ((e.counterWindupTime ?? 0) > 0) highestY = Math.min(highestY, topY - 19);
        const barOff = topY - highestY + 8;
        const lvColor =
          !e.isBoss && e.mobRole === "support"
            ? "#78ffae"
            : lvDiff >= 5
              ? "#ff4466"
              : lvDiff >= 2
                ? "#ffaa33"
                : "#b8f2a6";
        const lvStamp = getEnemyLvTagStamp(lvTag, lvColor);
        const lw = lvStamp.w - 2;
        const lx = Math.max(2, Math.min(this.viewW - lw - 2, Math.round(sx - lw / 2)));
        const ly = Math.max(4, Math.min(this.viewH - 9, Math.round(topY - barOff)));
        ctx.drawImage(lvStamp.canvas, lx - 1, ly - 3);

        if (e.weakPointActive && e.weakPointAngle !== undefined) {
          const wpR = Math.max(9, Math.round(e.radius + 4));
          const wx = Math.round(sx + Math.cos(e.weakPointAngle) * wpR);
          const wy = Math.round(sy - 5 + Math.sin(e.weakPointAngle) * wpR);
          const blinkWp = (Math.floor(this.time * 12) & 1) === 0;
          ctx.fillStyle = "#140814";
          ctx.fillRect(wx - 3, wy - 3, 6, 6);
          ctx.fillStyle = blinkWp ? "#ff55aa" : "#ffe066";
          ctx.fillRect(wx - 2, wy - 2, 4, 4);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(wx - 1, wy - 1, 2, 2);
        }
        slot.enemy = undefined;
        return;
      }
      case "player": {
        const p = this.player;
        const camX = sx - Math.round(p.x);
        const camY = sy - Math.round(p.y);
        const heroBleached = slot.bleached;
        const heroAnim = this._resolveHeroAnimState(p, slot.moving);
        const activeAttackKind: HeroAttackKind =
          p.stormTime > 0 && p.attackAnimTime <= 0 ? "storm" : p.attackAnimKind;
        const activeAttackProgress =
          p.stormTime > 0 && p.attackAnimTime <= 0
            ? (this.time * 2.2) % 1
            : Math.min(
                1,
                Math.max(0, 1 - p.attackAnimTime / Math.max(0.05, p.attackAnimDuration))
              );
        const activeAimAngle = p.attackAnimTime > 0 ? p.attackAnimAngle : p.aimAngle;
        const heroDashAngle = p.dashing > 0 ? Math.atan2(p.dashVy, p.dashVx) : undefined;
        const reqCharge = this.getRequiredChargeSec();
        const chargePct = p.charging ? Math.min(1, p.chargeTime / reqCharge) : 0;
        const inJustWindow =
          p.charging && p.chargeTime >= reqCharge + 0.12 && p.chargeTime <= reqCharge + 0.34;
        const activeComboStep: 1 | 2 | 3 = p.activeComboStep ?? 1;
        const activeSkillRecast = Boolean(p.skillRecastAnim);
        const activeStrafeDir: -1 | 0 | 1 = p.strafeDir ?? 0;
        const activeTurnFlash = (p.turnFlashTime ?? 0) > 0;
        const activeHunt = (p.chromaticHuntTime ?? 0) > 0;
        const activeElement = p.attackAnimElement ?? null;

        const frame =
          heroAnim === "dash"
            ? Math.min(3, Math.max(0, Math.floor((1 - Math.min(1, p.dashing / 0.16)) * 4)))
            : Math.floor(p.walkTime) % 4;

        if (this.dashEchoes.length > 0 && !p.downed) {
          const echoColA =
            p.classId === "chroma_mage"
              ? "#c866ff"
              : p.classId === "bit_rogue"
                ? "#ff3b7f"
                : p.classId === "chroma_ranger"
                  ? "#38e89e"
                  : p.classId === "pixel_tinker"
                    ? "#ffc233"
                    : "#ffd24a";
          const echoColB =
            p.classId === "chroma_mage"
              ? "#ff77e9"
              : p.classId === "bit_rogue"
                ? "#b855ff"
                : p.classId === "chroma_ranger"
                  ? "#ffe066"
                  : p.classId === "pixel_tinker"
                    ? "#44ee88"
                    : "#ff8a3d";
          for (let ei = 0; ei < this.dashEchoes.length; ei++) {
            const ec = this.dashEchoes[ei]!;
            const esx = Math.round(ec.x - camX);
            const esy = Math.round(ec.y - camY);
            const edx = esx - sx;
            const edy = esy - sy;
            if (edx * edx + edy * edy < 9) continue;
            ctx.globalAlpha = Math.min(0.46, Math.max(0.08, (ec.life / ec.maxLife) * 0.44));
            this._resetHeroDrawOpts();
            const ho = this._heroDrawOpts;
            ho.classId = p.classId;
            ho.gender = p.gender ?? this.pendingGender;
            ho.equipment = this.inv.equipment;
            ho.x = esx;
            ho.y = esy;
            ho.walkFrame = ec.walkFrame;
            ho.facing = ec.facing;
            ho.facingDir = ec.facingDir;
            ho.animState = "dash";
            ho.silhouette = true;
            ho.silhouetteColor = ei % 2 === 0 ? echoColA : echoColB;
            ho.time = this.time;
            drawPaperDollHero(ctx, ho);
          }
          ctx.globalAlpha = 1;
        }

        // Bit Rogue [E] Bóng Điểm Ảnh
        if (
          p.skillRecastKind === "rogue_shadow_return" &&
          (p.skillRecastTimer ?? 0) > 0 &&
          p.skillRecastAnchorX !== undefined &&
          p.skillRecastAnchorY !== undefined
        ) {
          const ax = Math.round(p.skillRecastAnchorX - camX);
          const ay = Math.round(p.skillRecastAnchorY - camY);
          ctx.strokeStyle = "rgba(213, 107, 255, 0.55)";
          ctx.lineWidth = 1;
          setLineDashSafe(ctx, [3, 3]);
          ctx.beginPath();
          ctx.moveTo(sx, sy - 10);
          ctx.lineTo(ax, ay - 10);
          ctx.stroke();
          setLineDashSafe(ctx, []);
          ctx.globalAlpha = 0.62;
          ctx.fillStyle = "#d56bff";
          ctx.fillRect(ax - 7, ay - 1, 14, 2);
          this._resetHeroDrawOpts();
          const ho = this._heroDrawOpts;
          ho.classId = p.classId;
          ho.gender = p.gender ?? this.pendingGender;
          ho.equipment = this.inv.equipment;
          ho.x = ax;
          ho.y = ay;
          ho.walkFrame = 0;
          ho.facing = p.facing;
          ho.facingDir = p.facingDir;
          ho.animState = "idle";
          ho.silhouette = true;
          ho.silhouetteColor = "#d56bff";
          ho.time = this.time;
          drawPaperDollHero(ctx, ho);
          ctx.globalAlpha = 1;
        }

        if (p.cloneTime > 0) {
          const attackingNow = p.attackAnimTime > 0;
          const cloneOx0 = attackingNow
            ? Math.round(Math.cos(activeAimAngle + 0.55) * 22)
            : -16;
          const cloneOy0 = attackingNow
            ? Math.round(Math.sin(activeAimAngle + 0.55) * 16)
            : -2 + Math.round(Math.sin(this.time * 10) * 2);
          const cloneOx1 = attackingNow
            ? Math.round(Math.cos(activeAimAngle - 0.55) * 22)
            : 16;
          const cloneOy1 = attackingNow
            ? Math.round(Math.sin(activeAimAngle - 0.55) * 16)
            : -2 - Math.round(Math.sin(this.time * 10) * 2);

          for (let ci = 0; ci < 2; ci++) {
            const ox = ci === 0 ? cloneOx0 : cloneOx1;
            const oy = ci === 0 ? cloneOy0 : cloneOy1;
            const col = ci === 0 ? "#2ef2ff" : "#ff2e63";
            const cx = sx + ox;
            const cy = sy + oy;
            const cloneFacing = attackingNow ? (ox >= 0 ? -1 : 1) : p.facing;
            ctx.globalAlpha = 1;
            ctx.strokeStyle = attackingNow ? col : "rgba(46, 242, 255, 0.48)";
            ctx.lineWidth = attackingNow ? 1.4 : 1;
            ctx.beginPath();
            ctx.moveTo(sx, sy - 11);
            ctx.lineTo(cx, cy - 11);
            ctx.stroke();

            ctx.globalAlpha = 0.72;
            ctx.fillStyle = col;
            ctx.fillRect(cx - 6, cy - 1, 12, 2);
            this._resetHeroDrawOpts();
            const ho = this._heroDrawOpts;
            ho.classId = p.classId;
            ho.gender = p.gender ?? this.pendingGender;
            ho.equipment = this.inv.equipment;
            ho.x = cx;
            ho.y = cy;
            ho.walkFrame = frame;
            ho.facing = cloneFacing;
            ho.facingDir = p.facingDir;
            ho.animState = heroAnim;
            ho.attackKind = attackingNow ? "dual_cross_slash" : activeAttackKind;
            ho.attackProgress = activeAttackProgress;
            ho.comboStep = activeComboStep;
            ho.aimAngle = activeAimAngle;
            ho.dashAngle = heroDashAngle;
            ho.shieldGuard = p.shieldTime > 0;
            ho.aegisActive = true;
            ho.bleached = heroBleached;
            ho.time = this.time;
            drawPaperDollHero(ctx, ho);
          }

          ctx.globalAlpha = 0.9;
          const oa0 = this.time * 9;
          const dx0 = Math.round(Math.cos(oa0) * 10);
          const dy0 = Math.round(Math.sin(oa0) * 4);
          ctx.fillStyle = "#2ef2ff";
          ctx.fillRect(sx + dx0 - 1, sy - 8 + dy0 - 1, 2, 2);
          ctx.fillStyle = "#ff2e63";
          ctx.fillRect(sx - dx0 - 1, sy - 8 - dy0 - 1, 2, 2);
          ctx.globalAlpha = 1;
        }

        const wpnInst = this.inv.getValidEquippedWeapon(p.classId);
        const wpnDef = wpnInst ? ITEMS[wpnInst.defId] : undefined;
        const wpnLv = wpnInst?.enhanceLevel ?? 0;
        if (wpnLv >= 5 || wpnDef?.rarity === "epic" || wpnDef?.rarity === "legendary") {
          ctx.fillStyle = heroBleached
            ? "#adb4c2"
            : wpnDef?.rarity === "legendary" || wpnLv >= 8
              ? "#ff9922"
              : wpnDef?.rarity === "epic"
                ? "#c266ff"
                : "#ffe066";
          ctx.fillRect(sx - 6, sy, 12, 1);
          ctx.fillRect(sx - 4, sy + 1, 8, 1);
        }

        drawGroundedShadow(ctx, sx, sy, 6.5, 2, 0.42);
        const personalAura = this.getSelectedAuraColor();
        if (personalAura) {
          ctx.fillStyle = personalAura;
          ctx.fillRect(sx - 8, sy + 1, 16, 1);
          ctx.fillRect(sx - 6, sy + 2, 12, 1);
        }
        if (activeHunt) {
          const huntPulse = (Math.floor(this.time * 14) & 1) === 0;
          ctx.fillStyle = huntPulse ? "#38e89e" : "#ffe066";
          ctx.fillRect(sx - 11, sy, 22, 1);
          ctx.fillRect(sx - 8, sy + 2, 16, 1);
          ctx.fillStyle = "#5ef2ff";
          ctx.fillRect(sx - 12, sy - 2, 2, 2);
          ctx.fillRect(sx + 10, sy - 2, 2, 2);
        } else if ((p.quickstepBuffTime ?? 0) > 0) {
          ctx.fillStyle = "#ffe066";
          ctx.fillRect(sx - 7, sy + 1, 14, 1);
        }

        const blink = p.invuln > 0 && ((Math.floor(this.time * 24) & 1) === 1);
        if (!blink) {
          const prismStacks =
            p.classId === "prism_knight"
              ? p.shieldTime > 0
                ? 5
                : Math.min(5, Math.max(p.knightPrismStacks ?? 0, Math.floor((p.overdrive / 100) * 5)))
              : undefined;
          const mageNextElement =
            p.classId === "chroma_mage"
              ? MAGE_CYCLE[(p.elementIdx ?? 0) % MAGE_CYCLE.length]
              : undefined;
          const rogueCritEmpowered =
            p.classId === "bit_rogue" &&
            ((p.rogueAmbushTimer ?? 0) > 0 ||
              (p.stealthTime ?? 0) > 0 ||
              p.cloneTime > 0 ||
              p.chromaCounterTimer > 0 ||
              p.comboStep === 2 ||
              p.atkBuffCrit > 0);
          const roguePostDashGlitch =
            p.classId === "bit_rogue" &&
            p.dashing <= 0 &&
            (p.dashComboPreserveTimer > 0.36 || (p.rogueAmbushTimer ?? 0) > 1.0);
          let tinkerTurretTether: { dx: number; dy: number; overclocked?: boolean } | null = null;
          if (p.classId === "pixel_tinker" && this.turrets.length > 0) {
            let bestD2 = 128 * 128;
            for (let ti = 0; ti < this.turrets.length; ti++) {
              const t = this.turrets[ti]!;
              const tdx = t.x - p.x;
              const tdy = t.y - p.y;
              if (Math.abs(tdx) > 128 || Math.abs(tdy) > 128) continue;
              const td2 = tdx * tdx + tdy * tdy;
              if (td2 <= bestD2) {
                bestD2 = td2;
                const ts = this._tinkerTetherScratch;
                ts.dx = Math.round(tdx);
                ts.dy = Math.round(tdy);
                ts.overclocked = t.overclockTime > 0 || (t.superModeTime ?? 0) > 0;
                tinkerTurretTether = ts;
              }
            }
          }
          const rangerPrecisionStacks =
            p.classId === "chroma_ranger"
              ? Math.max(p.precisionCombo ?? 0, (p.rangerPassiveAspdStacks ?? 0) * 2)
              : 0;
          const rangerWindEmpowered =
            p.classId === "chroma_ranger" &&
            ((p.chromaticHuntTime ?? 0) > 0 ||
              (p.quickstepBuffTime ?? 0) > 0 ||
              !!p.rangerTwinShotReady ||
              (p.rangerPassiveAspdStacks ?? 0) >= 3 ||
              rangerPrecisionStacks >= 4);

          const heroAlpha = (p.untargetableTime ?? 0) > 0 ? 0.35 : (p.stealthTime ?? 0) > 0 ? 0.45 : 1;
          if (heroAlpha !== 1) ctx.globalAlpha = heroAlpha;
          this._resetHeroDrawOpts();
          const ho = this._heroDrawOpts;
          ho.classId = p.classId;
          ho.gender = p.gender ?? this.pendingGender;
          ho.equipment = this.inv.equipment;
          ho.x = sx;
          ho.y = sy;
          ho.walkFrame = frame;
          ho.facing = p.facing;
          ho.facingDir = p.facingDir;
          ho.animState = heroAnim;
          ho.attackKind = activeAttackKind;
          ho.attackProgress = activeAttackProgress;
          ho.comboStep = activeComboStep;
          ho.skillRecast = activeSkillRecast;
          ho.sprinting = p.sprinting;
          ho.strafeDir = activeStrafeDir;
          ho.turnFlash = activeTurnFlash;
          ho.huntActive = activeHunt;
          ho.attackElement = activeElement;
          ho.aimAngle = activeAimAngle;
          ho.dashAngle = heroDashAngle;
          ho.shieldGuard = p.shieldTime > 0 || (p.shieldWallTime ?? 0) > 0;
          ho.hitFlash = p.hitFlash > 0;
          ho.bleached = heroBleached;
          ho.time = this.time;
          ho.chargePct = chargePct;
          ho.aegisActive =
            p.aegisTime > 0 ||
            p.shieldTime > 0 ||
            (p.shieldWallTime ?? 0) > 0 ||
            (p.fortressDefBuffTime ?? 0) > 0 ||
            (p.shieldHp ?? 0) > 0;
          ho.buffActive = p.atkBuffTime > 0 || activeHunt;
          ho.setAuraColor = p.activeSetAuraColor;
          ho.prismStacks = prismStacks;
          ho.mageNextElement = mageNextElement;
          ho.rogueCritEmpowered = rogueCritEmpowered;
          ho.roguePostDashGlitch = roguePostDashGlitch;
          ho.tinkerTurretTether = tinkerTurretTether;
          ho.rangerPrecisionStacks = rangerPrecisionStacks;
          ho.rangerWindEmpowered = rangerWindEmpowered;
          drawPaperDollHero(ctx, ho);
          if (heroAlpha !== 1) ctx.globalAlpha = 1;
        }

        if (p.classId === "prism_knight" && (p.knightPrismStacks ?? 0) > 0) {
          const stacks = Math.min(5, p.knightPrismStacks ?? 0);
          ctx.fillStyle = stacks >= 5 ? "#ffe066" : "#5ef2ff";
          for (let s = 0; s < stacks; s++) {
            const ang = this.time * 3.8 + (s * Math.PI * 2) / stacks;
            const px = sx + Math.round(Math.cos(ang) * 12);
            const py = sy - 9 + Math.round(Math.sin(ang) * 5);
            ctx.fillRect(px - 1, py - 1, 3, 3);
          }
        }
        if ((p.shieldWallTime ?? 0) > 0 && p.shieldWallAngle !== undefined) {
          ctx.strokeStyle = "#5ef2ff";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(sx, sy - 8, 17, p.shieldWallAngle - 1.15, p.shieldWallAngle + 1.15);
          ctx.stroke();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(sx, sy - 8, 18, p.shieldWallAngle - 1.05, p.shieldWallAngle + 1.05);
          ctx.stroke();
        }
        const showLocalOverhead =
          this.coop.isConnected ||
          this.remotePlayers.size > 0 ||
          this.publicPlayers.size > 0 ||
          this.profile.showOwnOverheadName ||
          this.profile.nameplateFx !== "classic" ||
          Boolean(this.profile.tagname);
        if (showLocalOverhead) {
          const localDisplayName =
            (this.coop.isConnected ? this.coop.playerName : p.name) || DEFAULT_HERO_NAME;
          const np = this._nameplateOpts;
          np.sx = sx;
          np.sy = sy;
          np.viewW = this.viewW;
          np.viewH = this.viewH;
          np.time = this.time;
          np.name = localDisplayName;
          np.level = p.level;
          np.hp = p.hp;
          np.maxHp = p.maxHp;
          np.classAccent = getClassDef(p.classId).accent;
          np.isSelf = true;
          np.isHost = this.coop.isConnected && this.coop.isHost;
          np.isDowned = p.downed;
          np.isSpeaking = this.voiceChat.joined && this.voiceChat.speaking;
          np.guildTag = this.currentGuildTag ?? undefined;
          np.tagname = this.profile.tagname || undefined;
          np.titleLabel = this.getSelectedTitleLabel();
          np.nameplateFx = this.profile.nameplateFx;
          np.showHpBar = this.coop.isConnected || this.remotePlayers.size > 0 || p.downed;
          drawHeroOverheadNameplate(ctx, np);
        } else if (p.downed) {
          const downedTag = "GỤC";
          const dw = textWidth(downedTag, "mini");
          const lx = Math.max(2, Math.min(this.viewW - dw - 2, Math.round(sx - dw / 2)));
          const ly = Math.max(5, Math.min(this.viewH - 9, sy - 33));
          ctx.fillStyle = "rgba(18, 6, 14, 0.86)";
          ctx.fillRect(lx - 2, ly - 4, dw + 4, 12);
          ctx.fillStyle = "#ff5268";
          rasterText(downedTag, "mini", (gx: number, gy: number) => ctx.fillRect(lx + gx, ly + gy, 1, 1));
        }

        if (p.exhausted) {
          const ox = Math.round(Math.sin(this.time * 9) * 4);
          ctx.fillStyle = "rgba(190, 198, 214, 0.78)";
          ctx.fillRect(sx - 4 + ox, sy - 9, 5, 4);
          ctx.fillRect(sx - ox, sy - 12, 4, 3);
        }

        if (p.hasOrbitGrimoire) {
          const gx = sx + Math.round(Math.cos(this.time * 3.4) * 13);
          const gy = sy - 11 + Math.round(Math.sin(this.time * 3.4) * 5);
          ctx.fillStyle = "#100c18";
          ctx.fillRect(gx - 3, gy - 3, 6, 5);
          ctx.fillStyle = "#a855ff";
          ctx.fillRect(gx - 2, gy - 2, 4, 3);
          ctx.fillStyle = "#ffee66";
          ctx.fillRect(gx, gy - 2, 2, 2);
        }

        if (p.charging && p.chargeTime > 0.1) {
          if (p.classId === "prism_knight") {
            const crownY = sy - 27 - Math.round(chargePct * 5);
            ctx.fillStyle = inJustWindow ? "#ffffff" : "#ffe066";
            ctx.fillRect(sx - 5, crownY, 10, 1);
            ctx.fillRect(sx - 1, crownY - 3, 2, 7);
            const spOff = Math.round(Math.sin(this.time * 18) * 5);
            ctx.fillStyle = "#fff4a8";
            ctx.fillRect(sx - 6 + spOff, crownY + 2, 2, 2);
            ctx.fillRect(sx + 5 - spOff, crownY - 1, 2, 2);
          }
          ctx.fillStyle = "#100c18";
          ctx.fillRect(sx - 8, sy + 3, 16, 3);
          ctx.fillStyle = inJustWindow
            ? "#ffffff"
            : chargePct >= 1
              ? "#ffe066"
              : p.classId === "prism_knight"
                ? "#ffd24a"
                : "#4be8ff";
          ctx.fillRect(sx - 7, sy + 4, Math.round(chargePct * 14), 1);
        }

        if (p.droneTime > 0) {
          const dx = sx + Math.round(Math.cos(this.time * 5.5) * 16);
          const dy = sy - 14 + Math.round(Math.sin(this.time * 5.5) * 7);
          drawPa1Drone(ctx, dx, dy, { time: this.time, bleached: heroBleached, lightBatch });
        }
        return;
      }
      case "remote_player": {
        const rp = slot.rp!;
        const rs = rp.snap;
        const rBleached = slot.bleached;
        const frame = Math.floor(rs.walkTime) % 4;

        if (rs.cloneActive) {
          const attackingNow = rs.attackProgress > 0 && rs.animState === "attack";
          const cloneOffX = attackingNow
            ? Math.round(Math.cos(rs.aimAngle) * 22)
            : -rs.facing * 15;
          const cloneOffY = attackingNow
            ? Math.round(Math.sin(rs.aimAngle) * 16)
            : -2 + Math.round(Math.sin(this.time * 10) * 2);
          const cx = sx + cloneOffX;
          const cy = sy + cloneOffY;
          ctx.strokeStyle = "rgba(46, 242, 255, 0.5)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx, sy - 11);
          ctx.lineTo(cx, cy - 11);
          ctx.stroke();
          ctx.globalAlpha = 0.65;
          this._resetHeroDrawOpts();
          const ho = this._heroDrawOpts;
          ho.classId = rs.classId;
          ho.gender = rs.gender ?? "male";
          ho.equipment = rp.cachedEquip;
          ho.x = cx;
          ho.y = cy;
          ho.walkFrame = frame;
          ho.facing = attackingNow ? (cloneOffX >= 0 ? -1 : 1) : rs.facing;
          ho.facingDir = rs.facingDir;
          ho.animState = rs.animState;
          ho.attackKind = rs.attackKind;
          ho.attackProgress = rs.attackProgress;
          ho.aimAngle = attackingNow ? rs.aimAngle + Math.PI : rs.aimAngle;
          ho.aegisActive = true;
          ho.bleached = rBleached;
          ho.time = this.time;
          drawPaperDollHero(ctx, ho);
          ctx.globalAlpha = 1;
        }

        drawGroundedShadow(ctx, sx, sy, 6.5, 2, 0.42);
        const auraColor = rs.aura ? COSMETIC_AURA_BY_ID.get(rs.aura)?.color : undefined;
        if (auraColor) {
          ctx.fillStyle = auraColor;
          ctx.fillRect(sx - 8, sy + 1, 16, 1);
          ctx.fillRect(sx - 6, sy + 2, 12, 1);
        }

        this._resetHeroDrawOpts();
        const ho = this._heroDrawOpts;
        ho.classId = rs.classId;
        ho.gender = rs.gender ?? "male";
        ho.equipment = rp.cachedEquip;
        ho.x = sx;
        ho.y = sy;
        ho.walkFrame = frame;
        ho.facing = rs.facing;
        ho.facingDir = rs.facingDir;
        ho.animState = rs.animState;
        ho.attackKind = rs.attackKind;
        ho.attackProgress = rs.attackProgress;
        ho.comboStep = rs.comboStep;
        ho.skillRecast = rs.skillRecast;
        ho.sprinting = rs.sprinting;
        ho.strafeDir = rs.strafeDir;
        ho.turnFlash = rs.turnFlash;
        ho.huntActive = rs.huntActive;
        ho.attackElement = rs.attackElement ?? null;
        ho.aimAngle = rs.aimAngle;
        ho.shieldGuard = rs.shieldGuard;
        ho.bleached = rBleached;
        ho.time = this.time;
        ho.chargePct = rs.chargePct;
        ho.aegisActive = rs.aegisActive;
        ho.buffActive = rs.buffActive;
        drawPaperDollHero(ctx, ho);

        if (rs.droneActive) {
          const dx = sx + Math.round(Math.cos(this.time * 5.5) * 16);
          const dy = sy - 14 + Math.round(Math.sin(this.time * 5.5) * 7);
          drawPa1Drone(ctx, dx, dy, { time: this.time, bleached: rBleached, lightBatch });
        }

        const isDowned = rs.downed === true || rs.hp <= 0;
        const title = rs.title ? COSMETIC_TITLE_BY_ID.get(rs.title)?.label : undefined;
        const peerSpeaking = this.voiceChat.getPeerStatus(rs.id).speaking;
        const np = this._nameplateOpts;
        np.sx = sx;
        np.sy = sy;
        np.viewW = this.viewW;
        np.viewH = this.viewH;
        np.time = this.time;
        np.name = rs.name;
        np.level = rs.level;
        np.hp = rs.hp;
        np.maxHp = rs.maxHp;
        np.classAccent = getClassDef(rs.classId).accent;
        np.isSelf = false;
        np.isHost = rs.isHost;
        np.isDowned = isDowned;
        np.isSpeaking = peerSpeaking;
        np.guildTag = rs.guildTag;
        np.tagname = rs.tagname;
        np.titleLabel = title;
        np.nameplateFx = rs.nameplateFx ?? "classic";
        np.showHpBar = true;
        drawHeroOverheadNameplate(ctx, np);
        slot.rp = undefined;
        return;
      }
    }
  }

  private _render() {
    const ctx = this.ctx;
    if (
      !ctx ||
      this._contextLost ||
      (typeof (ctx as CanvasRenderingContext2D & { isContextLost?: () => boolean }).isContextLost === "function" &&
        (ctx as CanvasRenderingContext2D & { isContextLost: () => boolean }).isContextLost())
    ) {
      return;
    }

    if (
      !Number.isFinite(this.camX) ||
      !Number.isFinite(this.camY) ||
      !Number.isFinite(this.viewW) ||
      !Number.isFinite(this.viewH) ||
      !Number.isFinite(this.time) ||
      this.viewW <= 0 ||
      this.viewH <= 0
    ) {
      if (!Number.isFinite(this.viewW) || this.viewW <= 0) this.viewW = BASE_VIEW_W;
      if (!Number.isFinite(this.viewH) || this.viewH <= 0) this.viewH = BASE_VIEW_H;
      if (!Number.isFinite(this.time)) this.time = 0;
      this.shake = 0;
      if (this.player && (!Number.isFinite(this.player.x) || !Number.isFinite(this.player.y))) {
        this.player.x = WAYPOINTS[0].tx * TILE_SIZE + 8;
        this.player.y = (WAYPOINTS[0].ty + 1) * TILE_SIZE + 8;
      }
      this._snapCamera();
      if (!Number.isFinite(this.camX)) this.camX = 0;
      if (!Number.isFinite(this.camY)) this.camY = 0;
    }
    if (!Number.isFinite(this.shake)) this.shake = 0;

    ctx.imageSmoothingEnabled = false;

    const shakeX = this.shake > 0.2 ? Math.round((Math.random() - 0.5) * this.shake * 2) : 0;
    const shakeY = this.shake > 0.2 ? Math.round((Math.random() - 0.5) * this.shake * 2) : 0;
    const camX = Math.round(this.camX) + shakeX;
    const camY = Math.round(this.camY) + shakeY;

    // 1. Viewport-culled 16-bit Tilemap Ground
    this.tileRenderer.drawVisibleGround(ctx, this.world, this.colorSys, camX, camY, this.viewW, this.viewH, this.time);

    // 1a. Crisp Pixel Ground Impact Decals (zero-GC ring buffer, before shadows & entities)
    this.vfx.drawGroundDecals(ctx, camX, camY, this.viewW, this.viewH);

    // 1b. Persistent Ground Fields
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i]!;
      const hk = h.kind;
      if (
        hk !== "acid_pool" &&
        hk !== "moss_pool" &&
        hk !== "flame_trail" &&
        hk !== "bleach_zone" &&
        hk !== "null_frost" &&
        hk !== "chroma_bloom" &&
        hk !== "prism_fortress" &&
        hk !== "gravity_well" &&
        hk !== "chroma_sanctuary"
      ) {
        continue;
      }
      const sx = Math.round(h.x - camX);
      const sy = Math.round(h.y - camY);
      const pad = Math.max(24, Math.ceil(h.radius) + 10);
      if (sx < -pad || sy < -pad || sx > this.viewW + pad || sy > this.viewH + pad) continue;

      if (hk === "prism_fortress") {
        ctx.fillStyle = "rgba(94, 242, 255, 0.14)";
        ctx.beginPath();
        ctx.ellipse(sx, sy, h.radius, h.radius * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = ((Math.floor(this.time * 8) & 1) === 0) ? "#5ef2ff" : "#ffe066";
        ctx.stroke();
        ctx.fillStyle = "#5ef2ff";
        ctx.fillRect(sx - 2, sy - 16, 4, 14);
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(sx - 5, sy - 10, 10, 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(sx - 1, sy - 15, 2, 11);
        continue;
      }

      if (hk === "gravity_well") {
        const prog = Math.min(1, h.age / Math.max(0.05, h.delay));
        const ringR = Math.max(8, h.radius * (1 - prog * 0.45));
        ctx.fillStyle = "rgba(178, 102, 255, 0.22)";
        ctx.beginPath();
        ctx.ellipse(sx, sy, h.radius, h.radius * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#d56bff";
        ctx.beginPath();
        ctx.ellipse(sx, sy, ringR, ringR * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#5ef2ff";
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
        continue;
      }

      if (hk === "chroma_sanctuary") {
        const hue = Math.floor(this.time * 90) % 360;
        ctx.fillStyle = `hsla(${hue}, 92%, 64%, 0.14)`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, h.radius, h.radius * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = `hsla(${(hue + 120) % 360}, 95%, 68%, 0.78)`;
        ctx.stroke();
        continue;
      }

      const r = Math.round(h.radius * 0.65);
      ctx.fillStyle =
        hk === "acid_pool" || hk === "moss_pool"
          ? "rgba(46, 204, 102, 0.35)"
          : hk === "flame_trail"
            ? "rgba(255, 110, 34, 0.38)"
            : hk === "null_frost"
              ? "rgba(110, 175, 255, 0.34)"
              : hk === "chroma_bloom"
                ? "rgba(255, 102, 196, 0.30)"
                : "rgba(220, 228, 242, 0.36)";
      ctx.fillRect(sx - r, sy - Math.round(r * 0.55), r * 2, Math.round(r * 1.1));
      ctx.fillStyle =
        hk === "acid_pool" || hk === "moss_pool"
          ? "#66ff88"
          : hk === "flame_trail"
            ? "#ffee55"
            : hk === "null_frost"
              ? "#b266ff"
              : hk === "chroma_bloom"
                ? "#44ee88"
                : "#ffffff";
      const bub = Math.floor(this.time * 6 + h.uid) % 5;
      ctx.fillRect(sx - r + bub * 5, sy - 2, 2, 2);
      ctx.fillRect(sx + r - bub * 4 - 2, sy + 2, 2, 2);
    }

    // 1c. 3-Color Readable Ground Telegraphs
    let telegraphMutatedAlpha = false;
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i]!;
      if (h.owner !== "enemy" || h.delay <= 0 || h.triggered) continue;
      const sx = Math.round(h.x - camX);
      const sy = Math.round(h.y - camY);
      const pad = Math.max(48, Math.round(h.radius + 16));
      if (sx < -pad || sy < -pad || sx > this.viewW + pad || sy > this.viewH + pad) continue;
      const progress = Math.min(1, Math.max(0.05, h.age / Math.max(0.05, h.delay)));
      const tKind =
        h.telegraphKind ??
        (h.unblockable ||
        h.kind === "boss_erase" ||
        h.kind === "boss_cross" ||
        h.kind === "boss_rot_cross" ||
        h.kind === "parallel_beam" ||
        h.kind === "chrono_ring"
          ? "unblockable"
          : "standard");
      const col = TELEGRAPH_COLORS[tKind];
      if (h.kind === "boss_cross" || h.kind === "boss_rot_cross") {
        const baseA = h.kind === "boss_rot_cross" ? Math.PI / 4 : 0;
        const len = Math.min(100, h.radius);
        for (let ai = 0; ai < 2; ai++) {
          const a = ai === 0 ? baseA : baseA + Math.PI / 2;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(a);
          ctx.fillStyle = col.fill;
          ctx.fillRect(-len, -10, len * 2, 20);
          ctx.fillStyle = col.stroke;
          ctx.globalAlpha = 0.42 + progress * 0.48;
          const innerH = Math.max(2, Math.round(20 * progress));
          ctx.fillRect(-len, -Math.round(innerH / 2), len * 2, innerH);
          ctx.strokeStyle = col.stroke;
          ctx.lineWidth = 1;
          ctx.strokeRect(-len, -10, len * 2, 20);
          ctx.restore();
        }
      } else if (h.kind === "parallel_beam") {
        const a = h.angle ?? 0;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(a);
        ctx.fillStyle = col.fill;
        ctx.fillRect(0, -10, h.radius, 20);
        ctx.fillStyle = col.stroke;
        ctx.globalAlpha = 0.45 + progress * 0.45;
        ctx.fillRect(0, -Math.round(10 * progress), h.radius, Math.max(2, Math.round(20 * progress)));
        ctx.strokeStyle = col.stroke;
        ctx.lineWidth = 1;
        ctx.strokeRect(0, -10, h.radius, 20);
        ctx.restore();
      } else if (h.kind === "boss_cone") {
        const a = h.angle ?? 0;
        const half = 0.85;
        ctx.globalAlpha = 1;
        ctx.fillStyle = col.fill;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.arc(sx, sy, h.radius, a - half, a + half);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = col.stroke;
        ctx.globalAlpha = 0.38 + progress * 0.44;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.arc(sx, sy, h.radius * progress, a - half, a + half);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = col.stroke;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.arc(sx, sy, h.radius, a - half, a + half);
        ctx.closePath();
        ctx.stroke();
        telegraphMutatedAlpha = true;
      } else {
        ctx.globalAlpha = 1;
        ctx.fillStyle = col.fill;
        ctx.beginPath();
        ctx.arc(sx, sy, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col.stroke;
        ctx.globalAlpha = 0.28 + progress * 0.42;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(2, h.radius * progress), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.94;
        ctx.strokeStyle = col.stroke;
        ctx.lineWidth = tKind === "unblockable" ? 2 : 1.5;
        ctx.beginPath();
        ctx.arc(sx, sy, h.radius, 0, Math.PI * 2);
        ctx.stroke();
        if (tKind === "unblockable") {
          ctx.strokeStyle = "#ffffff";
          setLineDashSafe(ctx, [4, 3]);
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(4, h.radius - 3), 0, Math.PI * 2);
          ctx.stroke();
          setLineDashSafe(ctx, []);
        }
        telegraphMutatedAlpha = true;
      }
    }
    if (telegraphMutatedAlpha) ctx.globalAlpha = 1;

    // 2. Back pixelfx Layer + Running Ribbon Trails
    this.vfx.drawLayer(ctx, camX, camY, "back");
    this.trailSys.drawWorldTrails(ctx, camX, camY, this.viewW, this.viewH, this.time);

    // 3. Active Waypoint pad glow (color batched + flushed with Ground Loot!)
    const padAtlas = this.vfx.getAtlas("waypoint-pad");
    if (!this.inTutorialDojo) {
      if (!this.world.mapId) {
        for (let i = 0; i < WAYPOINTS.length; i++) {
          const wp = WAYPOINTS[i]!;
          if (!this.colorSys.unlockedWaypoints.has(wp.id)) continue;
          const sx = wp.tx * TILE_SIZE + 8 - camX;
          const sy = wp.ty * TILE_SIZE + 12 - camY;
          if (sx < -32 || sy < -32 || sx > this.viewW + 32 || sy > this.viewH + 32) continue;
          this.vfx.drawAtlasColorOnly(ctx, padAtlas, sx, sy, this.time, 0, false, 0.85, 0.9);
        }
      } else {
        const unlockedSet = this.unlockedMapWaypointsByMap.get(this.world.mapId);
        if (unlockedSet && unlockedSet.size > 0) {
          const expWps = EXPANSION_MAPS[this.world.mapId].waypoints;
          for (let i = 0; i < expWps.length; i++) {
            const waypoint = expWps[i]!;
            if (!unlockedSet.has(waypoint.id)) continue;
            const sx = waypoint.tx * TILE_SIZE + 8 - camX;
            const sy = waypoint.ty * TILE_SIZE + 12 - camY;
            if (sx < -32 || sy < -32 || sx > this.viewW + 32 || sy > this.viewH + 32) continue;
            this.vfx.drawAtlasColorOnly(ctx, padAtlas, sx, sy, this.time, 0, false, 0.85, 0.9);
          }
        }
      }
    }

    // 4. Ground Loot + Bounce Shadow + pixelfx Rarity Loot Beams (batched light flush!)
    const coinAtlas = this.vfx.getAtlas("coin-spin");
    const shardAtlas = this.vfx.getAtlas("crystal-shard");
    for (let i = 0; i < this.spawner.groundLoot.length; i++) {
      const l = this.spawner.groundLoot[i]!;
      const sx = Math.round(l.x - camX);
      const sy = Math.round(l.y - camY);
      if (sx < -32 || sy < -32 || sx > this.viewW + 32 || sy > this.viewH + 48) continue;
      const bounceY = Math.round(l.z);
      const bob = l.z <= 0.5 ? Math.round(Math.sin(this.time * 5 + l.bobPhase) * 2) : 0;
      const vy = sy - bounceY + bob;

      ctx.fillStyle = "rgba(0,0,0,0.38)";
      ctx.fillRect(sx - 3, sy + 1, 6, 2);

      if (l.kind === "gold") {
        const goldAmt = l.gold ?? 0;
        if (goldAmt >= 120) {
          this.vfx.drawAtlasColorOnly(ctx, coinAtlas, sx - 4, vy + 1, this.time + l.bobPhase + 0.3, 0, false, 0.9, 1);
          this.vfx.drawAtlasColorOnly(ctx, coinAtlas, sx + 4, vy + 1, this.time + l.bobPhase + 0.7, 0, false, 0.9, 1);
          this.vfx.drawAtlasColorOnly(ctx, coinAtlas, sx, vy - 2, this.time + l.bobPhase, 0, false, 1.15, 1);
        } else if (goldAmt >= 50) {
          this.vfx.drawAtlasColorOnly(ctx, coinAtlas, sx - 3, vy + 1, this.time + l.bobPhase + 0.4, 0, false, 0.85, 1);
          this.vfx.drawAtlasColorOnly(ctx, coinAtlas, sx + 2, vy - 1, this.time + l.bobPhase, 0, false, 1.05, 1);
        } else {
          this.vfx.drawAtlasColorOnly(ctx, coinAtlas, sx, vy, this.time + l.bobPhase);
        }
      } else if (l.item) {
        const def = ITEMS[l.item.defId];
        const isHighRarity =
          l.rarity === "rare" || l.rarity === "epic" || l.rarity === "legendary";
        if (def && (def.category === "equipment" || isHighRarity)) {
          const beam = this.vfx.getAtlas(RARITY_INFO[l.rarity].beamPreset);
          this.vfx.drawAtlasColorOnly(ctx, beam, sx, sy - 6, this.time + l.bobPhase, 0, false, 1, 0.95);

          ctx.fillStyle = "#0b0914";
          ctx.fillRect(sx - 8, vy - 8, 16, 16);
          ctx.fillStyle = RARITY_INFO[l.rarity].color;
          ctx.fillRect(sx - 7, vy - 7, 14, 14);
          ctx.fillStyle = "#141022";
          ctx.fillRect(sx - 6, vy - 6, 12, 12);
          drawItemIcon(ctx, def, 12, sx - 6, vy - 6);

          if (def.isHidden) {
            const pulseCol = CHROMA_RAINBOW[Math.floor(this.time * 8) % CHROMA_RAINBOW.length]!;
            ctx.fillStyle = pulseCol;
            ctx.fillRect(sx - 9, vy - 9, 18, 1);
            ctx.fillRect(sx - 9, vy + 8, 18, 1);
            ctx.fillRect(sx - 9, vy - 9, 1, 18);
            ctx.fillRect(sx + 8, vy - 9, 1, 18);
          }

          if (isHighRarity || def.isHidden) {
            const auraAtlas = this.vfx.getAtlas(`item-aura-${def.isHidden ? "legendary" : l.rarity}`);
            const auraScale = def.isHidden || l.rarity === "legendary" ? 1.0 : l.rarity === "epic" ? 0.88 : 0.8;
            this.vfx.drawAtlasColorOnly(
              ctx,
              auraAtlas,
              sx,
              vy,
              this.time + l.bobPhase,
              0,
              false,
              auraScale,
              1
            );
          }
        } else {
          this.vfx.drawAtlasColorOnly(ctx, shardAtlas, sx, vy, this.time + l.bobPhase);
        }
      }
    }
    this.vfx.flushBatchedLights(ctx);

    // 4.5 Boss Arena Territory Seal Perimeter
    if (this.activeBossLock) {
      const lock = this.activeBossLock;
      const bcx = Math.round(lock.cx - camX);
      const bcy = Math.round(lock.cy - camY);
      const r = lock.radius;
      ctx.strokeStyle = "rgba(255, 51, 85, 0.35)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(bcx, bcy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = (Math.floor(this.time * 8) & 1) === 0 ? "#ff3355" : "#ff8822";
      ctx.lineWidth = 1.5;
      setLineDashSafe(ctx, [4, 4]);
      ctx.lineDashOffset = -this.time * 24;
      ctx.beginPath();
      ctx.arc(bcx, bcy, r, 0, Math.PI * 2);
      ctx.stroke();
      setLineDashSafe(ctx, []);
      ctx.lineDashOffset = 0;

      const phaseAng = this.time * 0.45;
      for (let i = 0; i < 16; i++) {
        const a = (Math.PI * 2 * i) / 16 + phaseAng;
        const px = Math.round(bcx + Math.cos(a) * r);
        const py = Math.round(bcy + Math.sin(a) * r);
        if (px < -10 || py < -10 || px > this.viewW + 10 || py > this.viewH + 10) continue;
        ctx.fillStyle = "#140814";
        ctx.fillRect(px - 2, py - 3, 4, 5);
        ctx.fillStyle = (i & 1) === 0 ? "#ff3355" : "#ffbb44";
        ctx.fillRect(px - 1, py - 2, 2, 3);
      }
    }

    // 5. Y-Sorted World Drawables (Zero closure/object allocation via DrawQueueSlot pool!)
    this._drawSlotCount = 0;
    const activeSlots = this._activeDrawSlots;
    activeSlots.length = 0;
    const worldMouse =
      !this.mobileMode && this.activeModal === null
        ? this.screenToWorld(this.mouseScreenX, this.mouseScreenY)
        : null;

    if (!this.inTutorialDojo) {
      const portals = MAP_CATALOG[this.currentMapId].portals;
      const pStats = this._portalStatsScratch;
      pStats.atk = this.player.atk;
      pStats.mag = this.player.mag ?? 0;
      pStats.def = this.player.def;
      pStats.maxHp = this.player.maxHp;
      const pOpts = this._portalAccessOptsScratch;
      pOpts.playerLevel = this.player.level;
      pOpts.gold = this.inv.gold;
      pOpts.unlockedPortalIds = this.unlockedPortalIds;
      pOpts.defeatedBossIds = this.defeatedBossIds;

      for (let i = 0; i < portals.length; i++) {
        const portal = portals[i]!;
        const sx = Math.round(portal.x - camX);
        const sy = Math.round(portal.y - camY);
        if (sx < -40 || sy < -42 || sx > this.viewW + 40 || sy > this.viewH + 36) continue;
        const destMeta = MAP_CATALOG[portal.toMapId];
        const rule = getPortalUnlockRule(portal.id);
        const isDungeonGate = portal.id === "town_to_dungeon";
        const isSealed = Boolean(rule && !rule.alwaysCheckRequirements && !this.unlockedPortalIds.has(portal.id));
        pOpts.portalId = portal.id;
        const access = evaluatePortalAccess(pOpts);
        const locked = !canEnterMap(portal.toMapId, this.player.level) || !access.allowed;
        const tierColor = isDungeonGate
          ? "#c084fc"
          : isSealed
            ? "#ff9b26"
            : destMeta.difficultyTier.color;
        const isNearest =
          this.nearestInteractable?.kind === "portal" &&
          this.nearestInteractable.portal.id === portal.id;
        const focusMode = this._getInteractFocusMode(portal.x, portal.y, isNearest, 20, worldMouse);

        const pSlot = this._allocDrawSlot(portal.y - 12, "portal");
        pSlot.sx = sx;
        pSlot.sy = sy;
        pSlot.portal = portal;
        pSlot.locked = locked;
        pSlot.tierColor = tierColor;
        pSlot.isSealed = isSealed;
        pSlot.focusMode = focusMode;

        if (focusMode !== "none") {
          const plaqueSlot = this._allocDrawSlot(portal.y + 28, "portal_plaque");
          plaqueSlot.sx = sx;
          plaqueSlot.sy = sy;
          plaqueSlot.portal = portal;
          plaqueSlot.locked = locked;
          plaqueSlot.minLevel = destMeta.minLevel;
          plaqueSlot.tierColor = tierColor;
        }
      }

      // Town Buildings
      for (let i = 0; i < this.world.buildings.length; i++) {
        const b = this.world.buildings[i]!;
        const sx = Math.round(b.x - camX);
        const sy = Math.round(b.y - camY);
        if (sx < -72 || sy < -72 || sx > this.viewW + 72 || sy > this.viewH + 72) continue;
        if (b.kind === "classAltar") {
          const focusMode = this._getInteractFocusMode(
            b.x,
            b.y,
            this.nearestInteractable?.kind === "altar",
            22,
            worldMouse
          );
          const slot = this._allocDrawSlot(b.y, "class_altar");
          slot.sx = sx;
          slot.sy = sy;
          slot.focusMode = focusMode;
        } else {
          const slot = this._allocDrawSlot(b.y, "building");
          slot.sx = sx;
          slot.sy = sy;
          slot.img = sprites.buildings[b.kind];
        }
      }

      if (!this.world.mapId) {
        // Personal Storage Chest right beside Spawn
        {
          const cx = STORAGE_CHEST_POS.tx * TILE_SIZE + 8;
          const cy = STORAGE_CHEST_POS.ty * TILE_SIZE + 10;
          const sx = Math.round(cx - camX);
          const sy = Math.round(cy - camY);
          if (sx > -44 && sy > -56 && sx < this.viewW + 44 && sy < this.viewH + 44) {
            const slot = this._allocDrawSlot(cy, "stash_chest");
            slot.sx = sx;
            slot.sy = sy;
            slot.focusMode = this._getInteractFocusMode(
              cx,
              cy,
              this.nearestInteractable?.kind === "stash_chest",
              18,
              worldMouse
            );
          }
        }

        // Seasonal Gacha Altar
        {
          const gx = GACHA_ALTAR_POS.tx * TILE_SIZE + 8;
          const gy = GACHA_ALTAR_POS.ty * TILE_SIZE + 10;
          const sx = Math.round(gx - camX);
          const sy = Math.round(gy - camY);
          if (sx > -48 && sy > -56 && sx < this.viewW + 48 && sy < this.viewH + 48) {
            const slot = this._allocDrawSlot(gy, "gacha_altar");
            slot.sx = sx;
            slot.sy = sy;
            slot.focusMode = this._getInteractFocusMode(
              gx,
              gy,
              this.nearestInteractable?.kind === "gacha_altar",
              20,
              worldMouse
            );
          }
        }

        // Town Notice Board
        {
          const nx = TOWN_NOTICE_BOARD_POS.tx * TILE_SIZE + 8;
          const ny = TOWN_NOTICE_BOARD_POS.ty * TILE_SIZE + 10;
          const sx = Math.round(nx - camX);
          const sy = Math.round(ny - camY);
          if (sx > -44 && sy > -52 && sx < this.viewW + 44 && sy < this.viewH + 44) {
            const slot = this._allocDrawSlot(ny, "notice_board");
            slot.sx = sx;
            slot.sy = sy;
            slot.focusMode = this._getInteractFocusMode(
              nx,
              ny,
              this.nearestInteractable?.kind === "notice_board",
              18,
              worldMouse
            );
          }
        }
      }
    }

    // Viewport-culled Props
    const visProps = this.world.getVisibleProps(camX, camY, this.viewW, this.viewH);
    const expMapId = this.world.mapId;
    const expRestored = expMapId ? sprites.expansionTilesRestored[expMapId] : undefined;
    const expBleached = expMapId ? sprites.expansionTilesBleached[expMapId] : undefined;
    for (let i = 0; i < visProps.length; i++) {
      const pr = visProps[i]!;
      const sx = Math.round(pr.x - camX);
      const sy = Math.round(pr.y - camY);
      const restored = this.colorSys.isWorldPosRestored(pr.x, pr.y);
      const tset = expRestored && expBleached
        ? restored
          ? expRestored
          : expBleached
        : restored
          ? sprites.tilesRestored[pr.biome]
          : sprites.tilesBleached[pr.biome];
      const variant = pr.id & 1;
      const slot = this._allocDrawSlot(pr.y, "prop");
      slot.sx = sx;
      slot.sy = sy;
      slot.shW = pr.kind === "tree" ? 24 : pr.kind === "rock" ? 18 : 14;
      slot.img =
        pr.kind === "tree"
          ? tset.trees[variant]
          : pr.kind === "rock"
            ? tset.rocks[variant]
            : tset.pillars[variant];
    }

    // Chroma Waypoints, Ancient Lore Tablets, Trial Shrines
    if (!this.inTutorialDojo) {
      if (!this.world.mapId) {
        for (let i = 0; i < WAYPOINTS.length; i++) {
          const wp = WAYPOINTS[i]!;
          const wx = wp.tx * TILE_SIZE + 8;
          const wy = wp.ty * TILE_SIZE + 10;
          const sx = Math.round(wx - camX);
          const sy = Math.round(wy - camY);
          if (sx < -36 || sy < -52 || sx > this.viewW + 36 || sy > this.viewH + 52) continue;
          const slot = this._allocDrawSlot(wy, "waypoint");
          slot.sx = sx;
          slot.sy = sy;
          slot.theme = wp.biome;
          slot.unlocked = this.colorSys.unlockedWaypoints.has(wp.id);
          slot.isRespawnPoint = this.player.respawnWaypointId === wp.id;
          slot.focusMode = this._getInteractFocusMode(
            wx,
            wy,
            this.nearestInteractable?.kind === "waypoint" && this.nearestInteractable.wp.id === wp.id,
            18,
            worldMouse
          );
        }

        for (let i = 0; i < LORE_TABLETS.length; i++) {
          const lore = LORE_TABLETS[i]!;
          const wx = lore.tx * TILE_SIZE + 8;
          const wy = lore.ty * TILE_SIZE + 10;
          const sx = Math.round(wx - camX);
          const sy = Math.round(wy - camY);
          if (sx < -28 || sy < -40 || sx > this.viewW + 28 || sy > this.viewH + 34) continue;
          const slot = this._allocDrawSlot(wy, "lore");
          slot.sx = sx;
          slot.sy = sy;
          slot.isRead = this.discoveredLore.has(lore.id);
          slot.focusMode = this._getInteractFocusMode(
            wx,
            wy,
            this.nearestInteractable?.kind === "lore" && this.nearestInteractable.lore.id === lore.id,
            16,
            worldMouse
          );
        }

        const postgameUnlocked = this.getPostgameUnlocked();
        for (let i = 0; i < TRIAL_SHRINES.length; i++) {
          const trial = TRIAL_SHRINES[i]!;
          if (trial.id === "trial_eraser_echo" && !postgameUnlocked) continue;
          const wx = trial.tx * TILE_SIZE + 8;
          const wy = trial.ty * TILE_SIZE + 10;
          const sx = Math.round(wx - camX);
          const sy = Math.round(wy - camY);
          if (sx < -34 || sy < -44 || sx > this.viewW + 34 || sy > this.viewH + 36) continue;
          const complete = this.completedTrials.has(trial.id);
          const active = this.activeTrial?.id === trial.id;
          const pdx = this.player.x - wx;
          const pdy = this.player.y - wy;
          const slot = this._allocDrawSlot(wy, "trial");
          slot.sx = sx;
          slot.sy = sy;
          slot.complete = complete;
          slot.active = active;
          slot.isEcho = trial.id === "trial_eraser_echo";
          slot.color = complete ? "#44ee88" : slot.isEcho ? "#c266ff" : "#ffcc55";
          slot.showPlaque = Math.abs(pdx) < 112 && Math.abs(pdy) < 112 && pdx * pdx + pdy * pdy < 12544;
          slot.focusMode = this._getInteractFocusMode(
            wx,
            wy,
            this.nearestInteractable?.kind === "trial" && this.nearestInteractable.challengeId === trial.id,
            18,
            worldMouse
          );
        }
      } else {
        const activeMapId = this.world.mapId;
        const expWps = EXPANSION_MAPS[activeMapId].waypoints;
        const unlockedSet = this.unlockedMapWaypointsByMap.get(activeMapId);
        for (let i = 0; i < expWps.length; i++) {
          const waypoint = expWps[i]!;
          const wx = waypoint.tx * TILE_SIZE + 8;
          const wy = waypoint.ty * TILE_SIZE + 10;
          const sx = Math.round(wx - camX);
          const sy = Math.round(wy - camY);
          if (sx < -36 || sy < -52 || sx > this.viewW + 36 || sy > this.viewH + 52) continue;
          const slot = this._allocDrawSlot(wy, "waypoint");
          slot.sx = sx;
          slot.sy = sy;
          slot.theme = activeMapId;
          slot.unlocked = unlockedSet ? unlockedSet.has(waypoint.id) : false;
          slot.isRespawnPoint = this.player.respawnWaypointId === waypoint.id;
          slot.focusMode = this._getInteractFocusMode(
            wx,
            wy,
            this.nearestInteractable?.kind === "map_waypoint" &&
              this.nearestInteractable.waypoint.id === waypoint.id,
            18,
            worldMouse
          );
        }
      }
    }

    // Arena Chroma Totems
    for (let i = 0; i < this.spawner.arenaTotems.length; i++) {
      const totem = this.spawner.arenaTotems[i]!;
      const sx = Math.round(totem.x - camX);
      const sy = Math.round(totem.y - camY);
      if (sx < -28 || sy < -40 || sx > this.viewW + 28 || sy > this.viewH + 40) continue;
      let inStrikeRange = false;
      if (!totem.lit) {
        const tdx = this.player.x - totem.x;
        const tdy = this.player.y - totem.y;
        inStrikeRange = Math.abs(tdx) <= 44 && Math.abs(tdy) <= 44 && tdx * tdx + tdy * tdy <= 1936;
      }
      const slot = this._allocDrawSlot(totem.y, "totem");
      slot.sx = sx;
      slot.sy = sy;
      slot.totem = totem;
      slot.focusMode = totem.lit
        ? "none"
        : this._getInteractFocusMode(totem.x, totem.y, inStrikeRange, 16, worldMouse);
    }

    // Camp & Boss Treasure Chests
    for (let i = 0; i < this.spawner.chests.length; i++) {
      const ch = this.spawner.chests[i]!;
      const sx = Math.round(ch.x - camX);
      const sy = Math.round(ch.y - camY);
      if (sx < -28 || sy < -30 || sx > this.viewW + 28 || sy > this.viewH + 30) continue;
      const slot = this._allocDrawSlot(ch.y, "chest");
      slot.sx = sx;
      slot.sy = sy;
      slot.chest = ch;
      slot.focusMode =
        ch.state === "opened"
          ? "none"
          : this._getInteractFocusMode(
              ch.x,
              ch.y,
              this.nearestInteractable?.kind === "chest" && this.nearestInteractable.chest === ch,
              16,
              worldMouse
            );
    }

    // Resource Nodes
    for (let i = 0; i < this.spawner.resources.length; i++) {
      const res = this.spawner.resources[i]!;
      const sx = Math.round(res.x - camX);
      const sy = Math.round(res.y - camY);
      if (sx < -30 || sy < -32 || sx > this.viewW + 30 || sy > this.viewH + 30) continue;
      let nearMine = false;
      if (res.alive) {
        const rdx = this.player.x - res.x;
        const rdy = this.player.y - res.y;
        nearMine = Math.abs(rdx) <= 36 && Math.abs(rdy) <= 36 && rdx * rdx + rdy * rdy <= 1296;
      }
      const slot = this._allocDrawSlot(res.y, "mine");
      slot.sx = sx;
      slot.sy = sy;
      slot.res = res;
      slot.focusMode = res.alive
        ? this._getInteractFocusMode(res.x, res.y, nearMine, 16, worldMouse)
        : "none";
    }

    // Active Map NPCs
    if (!this.inTutorialDojo) {
      const mapNpcs = getCachedNpcsForMap(this.currentMapId);
      for (let i = 0; i < mapNpcs.length; i++) {
        const npc = mapNpcs[i]!;
        const nx = npc.tx * TILE_SIZE + 8;
        const ny = npc.ty * TILE_SIZE + 8;
        const sx = Math.round(nx - camX);
        const sy = Math.round(ny - camY);
        if (sx < -32 || sy < -36 || sx > this.viewW + 32 || sy > this.viewH + 36) continue;
        const isNearest = this.nearestInteractable?.kind === "npc" && this.nearestInteractable.npc.id === npc.id;
        const focusMode = this._getInteractFocusMode(nx, ny, isNearest, 18, worldMouse);
        const ndx = this.player.x - nx;
        const ndy = this.player.y - ny;
        const near64 = Math.abs(ndx) <= 64 && Math.abs(ndy) <= 64 && ndx * ndx + ndy * ndy <= 4096;
        const slot = this._allocDrawSlot(ny, "npc");
        slot.sx = sx;
        slot.sy = sy;
        slot.npc = npc;
        slot.pa1NpcKind = npcIdToPa1Kind(npc.id);
        slot.facing = near64 || focusMode !== "none" ? (this.player.x < nx ? -1 : 1) : 1;
        slot.bleached = !this.colorSys.isWorldPosRestored(nx, ny);
        slot.focusMode = focusMode;
        slot.marker = this.quests.getNpcMarker(npc.id);
      }
    }

    // Compile Turrets
    for (let i = 0; i < this.turrets.length; i++) {
      const t = this.turrets[i]!;
      const sx = Math.round(t.x - camX);
      const sy = Math.round(t.y - camY);
      if (sx < -24 || sy < -24 || sx > this.viewW + 24 || sy > this.viewH + 24) continue;
      const slot = this._allocDrawSlot(t.y, "turret");
      slot.sx = sx;
      slot.sy = sy;
      slot.turret = t;
      slot.bleached = !this.colorSys.isWorldPosRestored(t.x, t.y);
    }

    // Viewport-culled Enemies & Bosses (reuse scratch list — 0 allocations!)
    const visibleEnemies = this._visibleEnemiesScratch;
    visibleEnemies.length = 0;
    const allEnemies = this.spawner.enemies;
    for (let i = 0; i < allEnemies.length; i++) {
      const e = allEnemies[i]!;
      const sx = Math.round(e.x - camX);
      const sy = Math.round(e.y - camY);
      const pad = e.isBoss ? 56 : 36;
      if (sx < -pad || sy < -56 || sx > this.viewW + pad || sy > this.viewH + 56) continue;
      let vis = this._visibleEnemyPool[visibleEnemies.length];
      if (!vis) {
        vis = { e, sx, sy };
        this._visibleEnemyPool.push(vis);
      } else {
        vis.e = e;
        vis.sx = sx;
        vis.sy = sy;
      }
      visibleEnemies.push(vis);
    }
    const visibleEnemyCount = visibleEnemies.length;

    // 4b. Single-Pass Batched Ground Shadow Layer + Ground Tactical Cues
    if (visibleEnemyCount > 0) {
      // Step 1: Soft outer elliptical penumbra across all visible enemies (altitude-adjusted for floaters/airborne)
      ctx.fillStyle = "rgba(8, 10, 20, 0.22)";
      for (let i = 0; i < visibleEnemyCount; i++) {
        const { e, sx, sy } = visibleEnemies[i]!;
        const airborneFrac =
          (e.airborneTime ?? 0) > 0
            ? Math.sin(Math.min(1, (e.airborneTime ?? 0) / 0.8) * Math.PI)
            : 0;
        const floatShrink = FLOATER_ENEMY_IDS.has(e.defId)
          ? 0.84 - Math.sin(this.time * 4.5 + e.uid) * 0.05
          : 1;
        const altScale = Math.max(0.58, floatShrink * (1 - airborneFrac * 0.32));
        const rx = Math.max(4, Math.round((e.isBoss ? 14 : e.radius >= 12 ? 10 : 7) * altScale));
        if (e.isBoss) {
          const w2 = Math.max(4, Math.round(rx * 1.12));
          const w1 = Math.max(6, Math.round(rx * 1.72));
          ctx.fillRect(sx - (w2 >> 1), sy - 2, w2, 1);
          ctx.fillRect(sx - (w1 >> 1), sy - 1, w1, 1);
          ctx.fillRect(sx - rx, sy, rx * 2, 1);
          ctx.fillRect(sx - (w1 >> 1), sy + 1, w1, 1);
          ctx.fillRect(sx - (w2 >> 1), sy + 2, w2, 1);
        } else {
          const w1 = Math.max(4, Math.round(rx * 1.44));
          ctx.fillRect(sx - (w1 >> 1), sy - 1, w1, 1);
          ctx.fillRect(sx - rx, sy, rx * 2, 1);
          ctx.fillRect(sx - (w1 >> 1), sy + 1, w1, 1);
        }
      }
      // Step 2: Tighter grounded dark inner contact core
      ctx.fillStyle = "rgba(8, 10, 20, 0.34)";
      for (let i = 0; i < visibleEnemyCount; i++) {
        const { e, sx, sy } = visibleEnemies[i]!;
        const airborneFrac =
          (e.airborneTime ?? 0) > 0
            ? Math.sin(Math.min(1, (e.airborneTime ?? 0) / 0.8) * Math.PI)
            : 0;
        const floatShrink = FLOATER_ENEMY_IDS.has(e.defId)
          ? 0.84 - Math.sin(this.time * 4.5 + e.uid) * 0.05
          : 1;
        const altScale = Math.max(0.58, floatShrink * (1 - airborneFrac * 0.32));
        const rx = Math.max(4, Math.round((e.isBoss ? 14 : e.radius >= 12 ? 10 : 7) * altScale));
        const coreRx = Math.max(2, Math.round(rx * 0.64));
        if (e.isBoss) {
          const cw1 = Math.max(4, Math.round(coreRx * 1.44));
          ctx.fillRect(sx - (cw1 >> 1), sy - 1, cw1, 1);
          ctx.fillRect(sx - coreRx, sy, coreRx * 2, 1);
          ctx.fillRect(sx - (cw1 >> 1), sy + 1, cw1, 1);
        } else {
          ctx.fillRect(sx - coreRx, sy, coreRx * 2, 1);
        }
      }

      let cueMutatedAlpha = false;
      for (let i = 0; i < visibleEnemyCount; i++) {
        const { e, sx, sy } = visibleEnemies[i]!;
        if (e.eliteAffixes && e.eliteAffixes.length > 0) {
          for (let aIdx = 0; aIdx < e.eliteAffixes.length; aIdx++) {
            const affix = e.eliteAffixes[aIdx]!;
            const meta = ELITE_AFFIX_META[affix];
            const rx = Math.round(e.radius + 5 + aIdx * 3);
            const ry = Math.round(rx * 0.45);
            ctx.strokeStyle = meta.color;
            ctx.globalAlpha = 0.72 + Math.sin(this.time * 6 + e.uid + aIdx) * 0.2;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
            cueMutatedAlpha = true;
          }
          if (e.eliteAffixes.includes("soul_link")) {
            ctx.globalAlpha = 1;
            ctx.strokeStyle = "rgba(94, 242, 255, 0.55)";
            ctx.lineWidth = 1;
            let links = 0;
            for (let j = 0; j < visibleEnemyCount; j++) {
              if (links >= 3) break;
              const other = visibleEnemies[j]!;
              if (other.e.uid === e.uid) continue;
              const sdx = other.e.x - e.x;
              const sdy = other.e.y - e.y;
              if (Math.abs(sdx) <= 92 && Math.abs(sdy) <= 92 && sdx * sdx + sdy * sdy <= 8464) {
                links++;
                ctx.beginPath();
                ctx.moveTo(sx, sy - 6);
                ctx.lineTo(other.sx, other.sy - 6);
                ctx.stroke();
              }
            }
          }
        }

        if (e.isBoss && (e.staggerChannelTimer ?? 0) > 0 && (e.staggerChannelMax ?? 0) > 0) {
          const pct = Math.min(1, Math.max(0, 1 - (e.staggerChannelTimer ?? 0) / (e.staggerChannelMax ?? 3.5)));
          const ringR = Math.round(e.radius + 26);
          const gold = TELEGRAPH_COLORS.stagger_check;
          ctx.globalAlpha = 1;
          ctx.fillStyle = gold.fill;
          ctx.beginPath();
          ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = gold.stroke;
          ctx.globalAlpha = 0.26 + pct * 0.35;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(4, ringR * pct), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = gold.stroke;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
          ctx.stroke();
          cueMutatedAlpha = true;
        }
      }
      if (cueMutatedAlpha) ctx.globalAlpha = 1;

      for (let i = 0; i < visibleEnemyCount; i++) {
        const { e, sx, sy } = visibleEnemies[i]!;
        const slot = this._allocDrawSlot(e.y, "enemy");
        slot.sx = sx;
        slot.sy = sy;
        slot.enemy = e;
        slot.visibleEnemyCount = visibleEnemyCount;
      }
    }

    // Player Hero
    {
      const p = this.player;
      const pSlot = this._allocDrawSlot(p.y, "player");
      pSlot.sx = Math.round(p.x - camX);
      pSlot.sy = Math.round(p.y - camY);
      pSlot.bleached = !this.colorSys.isWorldPosRestored(p.x, p.y);
      pSlot.moving =
        !p.downed &&
        (this.touchMoveX * this.touchMoveX + this.touchMoveY * this.touchMoveY > 0.0064 ||
          this.keys.has("KeyW") ||
          this.keys.has("KeyS") ||
          this.keys.has("KeyA") ||
          this.keys.has("KeyD") ||
          this.keys.has("ArrowUp") ||
          this.keys.has("ArrowDown") ||
          this.keys.has("ArrowLeft") ||
          this.keys.has("ArrowRight"));
    }

    // Remote Co-op / Public Party Heroes
    if (this.remotePlayers.size > 0 || this.publicPlayers.size > 0) {
      const others = this._iterVisibleOtherPlayers();
      for (let i = 0; i < others.length; i++) {
        const rp = others[i]!;
        const rs = rp.snap;
        if (!this._isSameWorldInstance(rs.mapId)) continue;
        if (rs.turrets && rs.turrets.length > 0) {
          for (let ti = 0; ti < rs.turrets.length; ti++) {
            const rt = rs.turrets[ti]!;
            const tsx = Math.round(rt.x - camX);
            const tsy = Math.round(rt.y - camY);
            if (tsx < -24 || tsy < -24 || tsx > this.viewW + 24 || tsy > this.viewH + 24) continue;
            const rtSlot = this._allocDrawSlot(rt.y, "remote_turret");
            rtSlot.sx = tsx;
            rtSlot.sy = tsy;
            rtSlot.bleached = !this.colorSys.isWorldPosRestored(rt.x, rt.y);
          }
        }
        const sx = Math.round(rp.renderX - camX);
        const sy = Math.round(rp.renderY - camY);
        if (sx < -36 || sy < -44 || sx > this.viewW + 36 || sy > this.viewH + 44) continue;
        const rSlot = this._allocDrawSlot(rp.renderY, "remote_player");
        rSlot.sx = sx;
        rSlot.sy = sy;
        rSlot.rp = rp;
        rSlot.bleached = !this.colorSys.isWorldPosRestored(rp.renderX, rp.renderY);
      }
    }

    activeSlots.sort(compareDrawSlotsY);
    for (let i = 0; i < activeSlots.length; i++) {
      this._renderDrawSlot(ctx, activeSlots[i]!);
    }
    activeSlots.length = 0;
    // 5b. Atmospheric Bayer Pixel Light Pools & Biome Ambient Particles (batched in single entity light flush!)
    this.atmosphere.emitLightPools(
      this.vfx.lightCollector,
      this.world,
      camX,
      camY,
      this.viewW,
      this.viewH,
      this.time,
      this._qualityTier
    );
    this.atmosphere.draw(ctx, camX, camY, this.vfx.lightCollector, this._qualityTier);
    this.vfx.flushBatchedLights(ctx);

    // 6. Projectiles (batched light flush!)
    for (let i = 0; i < this.projectiles.length; i++) {
      const pr = this.projectiles[i]!;
      const sx = pr.x - camX;
      const sy = pr.y - camY;
      if (sx < -24 || sy < -24 || sx > this.viewW + 24 || sy > this.viewH + 24) continue;
      if (pr.arrowColor) {
        ctx.save();
        ctx.translate(Math.round(sx), Math.round(sy));
        ctx.rotate(pr.angle);
        if (pr.isBolt) {
          ctx.fillStyle = "#100c18";
          ctx.fillRect(-5, -2, 10, 4);
          ctx.fillStyle = pr.arrowTrailColor ?? "#ffe066";
          ctx.fillRect(-4, -1, 6, 2);
          ctx.fillStyle = pr.arrowColor;
          ctx.fillRect(1, -1, 4, 2);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(4, 0, 2, 1);
        } else {
          ctx.fillStyle = "#100c18";
          ctx.fillRect(-6, -1, 12, 3);
          ctx.fillStyle = pr.arrowTrailColor ?? "#b8ffcf";
          ctx.fillRect(-5, 0, 3, 1);
          ctx.fillStyle = pr.arrowColor;
          ctx.fillRect(-3, 0, 7, 1);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(3, -1, 2, 3);
          ctx.fillRect(5, 0, 2, 1);
        }
        ctx.restore();
      } else {
        const atlas = this.vfx.getAtlas(pr.preset);
        this.vfx.drawAtlasColorOnly(ctx, atlas, sx, sy, pr.life, pr.angle, false, 1, 1);
      }
    }
    this.vfx.flushBatchedLights(ctx);

    // 7. Front pixelfx Layer
    this.vfx.drawLayer(ctx, camX, camY, "front");

    // 7b. Co-op v4.1 World Overlays & Honor Bursts
    this._drawCoopWorldOverlays(ctx, camX, camY);
    this.trailSys.drawHonorBursts(ctx, camX, camY, this.viewW, this.viewH);

    // 7c. Subtle Ultimate [Q] Backdrop Flash
    if ((this.player.ultFlashTime ?? 0) > 0) {
      const fAlpha = Math.min(0.14, ((this.player.ultFlashTime ?? 0) / 0.22) * 0.14);
      ctx.globalAlpha = fAlpha;
      ctx.fillStyle = getClassDef(this.player.classId).accent;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.globalAlpha = 1;
    }

    // 7d. Cached 64x36 Bayer-Dithered Biome Corner Atmosphere Frame (zero blur, disabled on low)
    this.atmosphere.drawAtmosphereFrame(ctx, this.viewW, this.viewH, this.currentMapId, this._qualityTier);

    // 8. Skill Aim Indicator & Tutorial Dojo Overlay
    if (this.inTutorialDojo) {
      this._drawTutorialDojoOverlay(ctx, camX, camY);
    }
    this._drawSkillAimIndicator(ctx, camX, camY);

    // 9. Crisp Pixel Crosshair (PC) OR Smart Auto-Aim Target Lock Bracket (Mobile!)
    if (this.running && this.activeModal === null) {
      if (this.player.classId === "chroma_ranger") {
        const psx = Math.round(this.player.x - camX);
        const psy = Math.round(this.player.y - 6 - camY);
        const ang = this.player.aimAngle;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        ctx.fillStyle = (this.player.chromaticHuntTime ?? 0) > 0 ? "#ffe066" : "#38e89e";
        ctx.fillRect(Math.round(psx + cosA * 20), Math.round(psy + sinA * 20), 2, 2);
        ctx.fillRect(Math.round(psx + cosA * 34), Math.round(psy + sinA * 34), 2, 2);
        ctx.fillRect(Math.round(psx + cosA * 48), Math.round(psy + sinA * 48), 2, 2);
      }
      if (this.mobileMode) {
        if (this.autoAimTargetUid !== null) {
          let tgt: EnemyEntity | null = null;
          for (let i = 0; i < this.spawner.enemies.length; i++) {
            const cand = this.spawner.enemies[i]!;
            if (cand.uid === this.autoAimTargetUid && cand.hp > 0) {
              tgt = cand;
              break;
            }
          }
          if (tgt) {
            const tx = Math.round(tgt.x - camX);
            const ty = Math.round(tgt.y - 6 - camY);
            const r = Math.max(8, Math.round(tgt.radius + 3));
            ctx.fillStyle = "#ffe066";
            ctx.fillRect(tx - r, ty - r, 3, 1);
            ctx.fillRect(tx - r, ty - r, 1, 3);
            ctx.fillRect(tx + r - 2, ty - r, 3, 1);
            ctx.fillRect(tx + r, ty - r, 1, 3);
            ctx.fillRect(tx - r, ty + r, 3, 1);
            ctx.fillRect(tx - r, ty + r - 2, 1, 3);
            ctx.fillRect(tx + r - 2, ty + r, 3, 1);
            ctx.fillRect(tx + r, ty + r - 2, 1, 3);
          }
        }
      } else {
        const mx = Math.round(this.mouseScreenX);
        const my = Math.round(this.mouseScreenY);
        ctx.fillStyle = "#100c18";
        ctx.fillRect(mx - 4, my - 1, 9, 3);
        ctx.fillRect(mx - 1, my - 4, 3, 9);
        ctx.fillStyle = this.player.classId === "chroma_ranger" ? "#38e89e" : "#5ef2ff";
        ctx.fillRect(mx - 3, my, 2, 1);
        ctx.fillRect(mx + 2, my, 2, 1);
        ctx.fillRect(mx, my - 3, 1, 2);
        ctx.fillRect(mx, my + 2, 1, 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(mx, my, 1, 1);
      }
    }

    if (this.mapLoadingTimer > 0) {
      ctx.fillStyle = "rgba(8, 10, 22, 0.94)";
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.fillStyle = "#5ef2ff";
      ctx.fillRect(0, this.viewH / 2 - 24, this.viewW, 2);
      ctx.fillRect(0, this.viewH / 2 + 24, this.viewW, 2);
      drawOutlinedCanvasText(ctx, this.mapLoadingName, this.viewW / 2, this.viewH / 2 - 2, {
        sizePx: 14,
        weight: 700,
        family: FONT_STACK_PIXEL,
        fillStyle: "#ffffff",
        strokeStyle: "#05040a",
        lineWidth: 3,
      });
      drawOutlinedCanvasText(ctx, "ĐANG MỞ CỔNG...", this.viewW / 2, this.viewH / 2 + 16, {
        sizePx: 12,
        weight: 600,
        fillStyle: "#cbd6f2",
        strokeStyle: "#05040a",
        lineWidth: 2,
      });
    }
  }

  /** Draws crisp LoL-style directional skillshot / ground-zone indicator while aiming [E] on Mobile drag or PC Shift-aim. */
  private _drawTutorialDojoOverlay(ctx: CanvasRenderingContext2D, camX: number, camY: number) {
    if (!this.inTutorialDojo || !this.tutorialActive) return;
    const p = this.player;
    const px = p.x - camX;
    const py = p.y - camY;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 6.5);

    const drawChevronTrail = (tx: number, ty: number, color: string) => {
      const dx = tx - px;
      const dy = ty - py;
      const distSq = dx * dx + dy * dy;
      if (distSq < 676) return;
      const dist = Math.sqrt(distSq);
      const ang = Math.atan2(dy, dx);
      const count = Math.min(6, Math.max(2, Math.floor(dist / 24)));
      const phase = (this.time * 2.4) % 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      for (let i = 0; i < count; i++) {
        const u = ((i + phase) / count) * 0.8 + 0.12;
        const cx = px + dx * u;
        const cy = py + dy * u;
        ctx.globalAlpha = 0.35 + 0.55 * Math.sin(u * Math.PI);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang - 2.35) * 6, cy + Math.sin(ang - 2.35) * 6);
        ctx.lineTo(cx + Math.cos(ang) * 4, cy + Math.sin(ang) * 4);
        ctx.lineTo(cx + Math.cos(ang + 2.35) * 6, cy + Math.sin(ang + 2.35) * 6);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const drawOverheadArrow = (wx: number, wy: number, color: string) => {
      const sx = Math.round(wx - camX);
      const sy = Math.round(wy - camY - 28 + Math.sin(this.time * 7) * 3);
      ctx.fillStyle = "#090814";
      ctx.fillRect(sx - 5, sy - 6, 10, 7);
      ctx.fillRect(sx - 3, sy + 1, 6, 3);
      ctx.fillStyle = color;
      ctx.fillRect(sx - 4, sy - 5, 8, 5);
      ctx.fillRect(sx - 2, sy, 4, 2);
    };

    if (this.tutorialStep === 0) {
      const mx = TUTORIAL_DOJO_SPOTS.movePad.x - camX;
      const my = TUTORIAL_DOJO_SPOTS.movePad.y - camY;
      ctx.fillStyle = `rgba(68, 238, 136, ${(0.16 + pulse * 0.14).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(mx, my, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#6effa8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mx, my, 22 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      drawChevronTrail(mx, my, "#6effa8");
      return;
    }

    if (this.tutorialStep === 1 || this.tutorialStep === 2) {
      let dummy: EnemyEntity | undefined;
      for (let i = 0; i < this.spawner.enemies.length; i++) {
        const e = this.spawner.enemies[i]!;
        if (e.campId === "tutorial_dummy") {
          dummy = e;
          break;
        }
      }
      if (dummy) {
        drawOverheadArrow(dummy.x, dummy.y, this.tutorialStep === 2 ? "#ffe066" : "#5ef2ff");
        drawChevronTrail(dummy.x - camX, dummy.y - camY, this.tutorialStep === 2 ? "#ffe066" : "#5ef2ff");
      }
      return;
    }

    if (this.tutorialStep === 3 && this.tutorialDashHazardPos.active) {
      const hx = this.tutorialDashHazardPos.x - camX;
      const hy = this.tutorialDashHazardPos.y - camY;
      const fillProg = Math.min(1, Math.max(0, 1 - this.tutorialDashHazardTimer / 1.65));
      ctx.fillStyle = "rgba(255, 58, 88, 0.18)";
      ctx.beginPath();
      ctx.arc(hx, hy, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 72, 102, 0.28)";
      ctx.beginPath();
      ctx.arc(hx, hy, Math.max(4, 44 * fillProg), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ff4466";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 44, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    if (this.tutorialStep === 4) {
      const cx = TUTORIAL_DOJO_SPOTS.skillClusterCenter.x - camX;
      const cy = TUTORIAL_DOJO_SPOTS.skillClusterCenter.y - camY;
      ctx.fillStyle = `rgba(94, 242, 255, ${(0.12 + pulse * 0.1).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, 42, 0, Math.PI * 2);
      ctx.fill();
      setLineDashSafe(ctx, [5, 4]);
      ctx.strokeStyle = "#5ef2ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 42 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      setLineDashSafe(ctx, []);
      drawChevronTrail(cx, cy, "#5ef2ff");
      return;
    }

    if (this.tutorialStep === 5) {
      if (this.tutorialDojoSubPhase === "sparring") {
        let slime: EnemyEntity | undefined;
        for (let i = 0; i < this.spawner.enemies.length; i++) {
          const e = this.spawner.enemies[i]!;
          if (e.campId === "tutorial_sparring" && e.hp > 0) {
            slime = e;
            break;
          }
        }
        if (slime) drawOverheadArrow(slime.x, slime.y, "#ff88aa");
      } else if (this.tutorialDojoSubPhase === "portal") {
        const ex = TUTORIAL_DOJO_SPOTS.exitPortal.x - camX;
        const ey = TUTORIAL_DOJO_SPOTS.exitPortal.y - camY;
        const colors = ["#ff5577", "#ffe066", "#6effa8", "#5ef2ff", "#cc77ff"];
        ctx.fillStyle = `rgba(110, 255, 168, ${(0.22 + pulse * 0.15).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 26, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = colors[(Math.floor(this.time * 4) + i) % colors.length]!;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ex, ey, 16 + i * 5 + pulse * 2, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawOverheadArrow(TUTORIAL_DOJO_SPOTS.exitPortal.x, TUTORIAL_DOJO_SPOTS.exitPortal.y, "#6effa8");
        drawChevronTrail(ex, ey, "#6effa8");
      }
    }
  }

  private _drawSkillAimIndicator(ctx: CanvasRenderingContext2D, camX: number, camY: number) {
    if (!this.running || this.activeModal !== null || this.player.downed) return;
    const p = this.player;
    const pcAimPreview = !this.mobileMode && (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight")) && p.skillCd <= 0;
    const active = this.skillAimPreview.active || pcAimPreview;
    if (!active) return;

    const spec = this.getActiveSkillTargeting();
    const wpn = this.inv.getValidEquippedWeapon(p.classId);
    const ws = this.inv.getActiveWeaponSkillDef(p.classId) ?? (wpn ? getWeaponSkillForItem(wpn.defId) : null);
    const canceled = this.skillAimPreview.active && this.skillAimPreview.canceled;
    const accent = canceled ? "#ff4466" : (ws?.accent ?? "#5ef2ff");

    const psx = Math.round(p.x - camX);
    const psy = Math.round(p.y - camY);

    let ang = p.aimAngle;
    let tx = p.x + Math.cos(ang) * Math.min(spec.range, 72);
    let ty = p.y + Math.sin(ang) * Math.min(spec.range, 72);
    if (this.skillAimPreview.active) {
      ang = this.skillAimPreview.angle;
      tx = this.skillAimPreview.targetX;
      ty = this.skillAimPreview.targetY;
    } else if (pcAimPreview) {
      const wm = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
      const dx = wm.x - p.x;
      const dy = wm.y - p.y;
      const d2 = dx * dx + dy * dy;
      const d = d2 > 1 ? Math.sqrt(d2) : 0;
      ang = d > 1 ? Math.atan2(dy, dx) : p.aimAngle;
      const clamped = Math.min(spec.range, d);
      tx = p.x + Math.cos(ang) * clamped;
      ty = p.y + Math.sin(ang) * clamped;
    }

    ctx.save();
    if (spec.kind === "zone") {
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1;
      setLineDashSafe(ctx, [4, 4]);
      ctx.beginPath();
      ctx.arc(psx, psy, spec.range, 0, Math.PI * 2);
      ctx.stroke();

      const tsx = Math.round(tx - camX);
      const tsy = Math.round(ty - camY);
      const rad = spec.radius ?? 48;
      setLineDashSafe(ctx, []);
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(tsx, tsy, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(tsx, tsy, rad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(tsx - 3, tsy, 7, 1);
      ctx.fillRect(tsx, tsy - 3, 1, 7);
    } else if (spec.kind === "cone") {
      const half = spec.coneHalfAngle ?? 0.55;
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(psx, psy);
      ctx.arc(psx, psy, spec.range, ang - half, ang + half);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      const len = spec.range;
      const halfW = (spec.width ?? 16) * 0.5;
      ctx.translate(psx, psy);
      ctx.rotate(ang);
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = accent;
      ctx.fillRect(6, -halfW, len - 14, halfW * 2);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(6, -halfW, len - 14, halfW * 2);
      ctx.beginPath();
      ctx.moveTo(len, 0);
      ctx.lineTo(len - 10, -halfW - 3);
      ctx.lineTo(len - 10, halfW + 3);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
    }
    ctx.restore();
  }

  private _drawCoopWorldOverlays(ctx: CanvasRenderingContext2D, camX: number, camY: number) {
    // 1. Active Party-Scaled Co-op Activity Arena
    const act = this.coopActivities.state;
    if (act && act.mapId === this.currentMapId) {
      const viewCx = camX + this.viewW * 0.5;
      const viewCy = camY + this.viewH * 0.5;
      const arenaVisibleRange =
        Math.abs(act.originX - viewCx) <= this.viewW * 0.85 + 260 &&
        Math.abs(act.originY - viewCy) <= this.viewH * 0.9 + 260;

      if (arenaVisibleRange) {
        const ox = Math.round(act.originX - camX);
        const oy = Math.round(act.originY - camY);

        if (act.kind === "elemental_pads") {
          let allLit = act.nodes.length > 0;
          for (let i = 0; i < act.nodes.length; i++) {
            if (!act.nodes[i]!.active) {
              allLit = false;
              break;
            }
          }
          for (let i = 0; i < act.nodes.length; i++) {
            const node = act.nodes[i]!;
            const nx = Math.round(node.x - camX);
            const ny = Math.round(node.y - camY);
            const em = ELEMENT_META[node.element];
            if (node.active) {
              const pulse = 0.5 + 0.5 * Math.sin(this.time * 7 + i);
              ctx.globalAlpha = 0.44 + pulse * 0.26;
              ctx.strokeStyle = em.color;
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.moveTo(nx, ny);
              ctx.lineTo(ox, oy);
              ctx.stroke();

              ctx.globalAlpha = 0.92;
              ctx.strokeStyle = allLit ? "#ffe066" : "#ffffff";
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(nx, ny);
              ctx.lineTo(ox, oy);
              ctx.stroke();

              ctx.globalAlpha = 1;
              for (let k = 0; k < 2; k++) {
                const t = (this.time * 1.35 + i * 0.23 + k * 0.5) % 1;
                const px = Math.round(nx + (ox - nx) * t);
                const py = Math.round(ny + (oy - ny) * t);
                ctx.fillStyle = "#05040c";
                ctx.fillRect(px - 2, py - 2, 4, 4);
                ctx.fillStyle = allLit ? "#ffe066" : em.accent;
                ctx.fillRect(px - 1, py - 1, 2, 2);
              }
            } else {
              setLineDashSafe(ctx, [3, 4]);
              ctx.strokeStyle = "rgba(148, 163, 184, 0.30)";
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(nx, ny);
              ctx.lineTo(ox, oy);
              ctx.stroke();
              setLineDashSafe(ctx, []);
            }
          }

          if (ox >= -80 && oy >= -80 && ox <= this.viewW + 80 && oy <= this.viewH + 80) {
            const sealR = Math.round(17 + Math.sin(this.time * 5) * 1.5);
            ctx.beginPath();
            ctx.arc(ox, oy, sealR, 0, Math.PI * 2);
            ctx.fillStyle = allLit ? "rgba(255, 224, 102, 0.34)" : "rgba(18, 24, 52, 0.72)";
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = allLit ? "#ffe066" : "#5ef2ff";
            ctx.stroke();

            setLineDashSafe(ctx, [3, 3]);
            ctx.lineDashOffset = -(this.time * 16);
            ctx.beginPath();
            ctx.arc(ox, oy, 11, 0, Math.PI * 2);
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = allLit ? "#ffffff" : "#b8f3ff";
            ctx.stroke();
            setLineDashSafe(ctx, []);
            ctx.lineDashOffset = 0;

            ctx.fillStyle = "#05040c";
            ctx.beginPath();
            ctx.moveTo(ox, oy - 7);
            ctx.lineTo(ox + 7, oy);
            ctx.lineTo(ox, oy + 7);
            ctx.lineTo(ox - 7, oy);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = allLit ? "#ffe066" : "#5ef2ff";
            ctx.beginPath();
            ctx.moveTo(ox, oy - 5);
            ctx.lineTo(ox + 5, oy);
            ctx.lineTo(ox, oy + 5);
            ctx.lineTo(ox - 5, oy);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(ox - 1, oy - 1, 2, 2);

            if (allLit) {
              ctx.fillStyle = "#ffe066";
              const a0 = this.time * 3.5;
              const c0 = Math.cos(a0) * 21;
              const s0 = Math.sin(a0) * 21;
              ctx.fillRect(Math.round(ox + c0) - 1, Math.round(oy + s0) - 1, 2, 2);
              ctx.fillRect(Math.round(ox - s0) - 1, Math.round(oy + c0) - 1, 2, 2);
              ctx.fillRect(Math.round(ox - c0) - 1, Math.round(oy - s0) - 1, 2, 2);
              ctx.fillRect(Math.round(ox + s0) - 1, Math.round(oy - c0) - 1, 2, 2);
            }
            drawOutlinedCanvasText(ctx, allLit ? "✦ PHONG ẤN MỞ!" : "✦ PHONG ẤN", ox, oy + 28, {
              sizePx: 10,
              minPx: 10,
              weight: 800,
              fillStyle: allLit ? "#ffe066" : "#b8f3ff",
              strokeStyle: "#05040c",
              lineWidth: 3,
            });
          }
        }

        if (act.kind === "logic_circuit" && act.nodes.length >= 2) {
          const allLit = act.progress >= act.targetProgress;
          for (let i = 0; i < act.nodes.length; i++) {
            const cur = act.nodes[i]!;
            const nxt = act.nodes[(i + 1) % act.nodes.length]!;
            const x1 = Math.round(cur.x - camX);
            const y1 = Math.round(cur.y - camY);
            const x2 = Math.round(nxt.x - camX);
            const y2 = Math.round(nxt.y - camY);
            const bothLit = cur.active && nxt.active;
            const eitherLit = cur.active || nxt.active;

            ctx.strokeStyle = cur.active ? "rgba(255, 224, 102, 0.32)" : "rgba(94, 242, 255, 0.16)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(ox, oy);
            ctx.stroke();

            ctx.strokeStyle = bothLit
              ? "rgba(255, 224, 102, 0.42)"
              : eitherLit
                ? "rgba(94, 242, 255, 0.30)"
                : "rgba(56, 232, 255, 0.20)";
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            ctx.strokeStyle = bothLit ? "#ffe066" : "#5ef2ff";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            const pulseSteps = bothLit ? 2 : 1;
            for (let s = 0; s < pulseSteps; s++) {
              const t = (this.time * (bothLit ? 1.1 : 0.72) + i * 0.23 + s * 0.5) % 1;
              const px = Math.round(x1 + (x2 - x1) * t);
              const py = Math.round(y1 + (y2 - y1) * t);
              ctx.fillStyle = "#05040c";
              ctx.fillRect(px - 2, py - 2, 4, 4);
              ctx.fillStyle = bothLit ? "#ffe066" : "#5ef2ff";
              ctx.fillRect(px - 1, py - 1, 2, 2);
              ctx.fillStyle = "#ffffff";
              ctx.fillRect(px, py, 1, 1);
            }
          }
          if (ox >= -80 && oy >= -80 && ox <= this.viewW + 80 && oy <= this.viewH + 80) {
            ctx.fillStyle = "#090d20";
            ctx.fillRect(ox - 7, oy - 7, 14, 14);
            ctx.strokeStyle = allLit ? "#ffe066" : "#5ef2ff";
            ctx.lineWidth = 1.5;
            ctx.strokeRect(ox - 7, oy - 7, 14, 14);
            ctx.fillStyle = allLit ? "#ffe066" : "#5ef2ff";
            ctx.fillRect(ox - 2, oy - 2, 4, 4);
          }
        }

        if (act.kind === "pattern_puzzle") {
          const bx = ox - 64;
          const by = oy + 18 - 64;
          const bs = 128;
          ctx.fillStyle = "rgba(8, 10, 26, 0.72)";
          ctx.fillRect(bx, by, bs, bs);
          ctx.strokeStyle = "rgba(94, 242, 255, 0.45)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(bx, by, bs, bs);
          ctx.fillStyle = "rgba(148, 163, 184, 0.18)";
          ctx.fillRect(bx + 43, by + 4, 1, bs - 8);
          ctx.fillRect(bx + 85, by + 4, 1, bs - 8);
          ctx.fillRect(bx + 4, by + 43, bs - 8, 1);
          ctx.fillRect(bx + 4, by + 85, bs - 8, 1);
          ctx.fillStyle = "#ffe066";
          ctx.fillRect(bx - 1, by - 1, 3, 3);
          ctx.fillRect(bx + bs - 2, by - 1, 3, 3);
          ctx.fillRect(bx - 1, by + bs - 2, 3, 3);
          ctx.fillRect(bx + bs - 2, by + bs - 2, 3, 3);
        }

        for (let i = 0; i < act.nodes.length; i++) {
          const node = act.nodes[i]!;
          const nx = Math.round(node.x - camX);
          const ny = Math.round(node.y - camY);
          if (nx < -110 || ny < -110 || nx > this.viewW + 110 || ny > this.viewH + 110) continue;
          const em = ELEMENT_META[node.element];
          const pulse = 0.65 + 0.35 * Math.sin(this.time * 6 + i);

          if (act.kind === "hold_base") {
            ctx.beginPath();
            ctx.arc(nx, ny, node.radius, 0, Math.PI * 2);
            ctx.fillStyle = node.active ? "rgba(68, 238, 136, 0.13)" : "rgba(94, 242, 255, 0.10)";
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = node.active ? "#44ee88" : "#5ef2ff";
            ctx.stroke();

            setLineDashSafe(ctx, [6, 4]);
            ctx.lineDashOffset = -(this.time * 18);
            ctx.beginPath();
            ctx.arc(nx, ny, Math.round(node.radius - 6 + Math.sin(this.time * 4.5) * 2), 0, Math.PI * 2);
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = node.active ? "rgba(255, 224, 102, 0.78)" : "rgba(184, 243, 255, 0.50)";
            ctx.stroke();
            setLineDashSafe(ctx, []);
            ctx.lineDashOffset = 0;

            const ba = this.time * 0.9;
            const bc = Math.cos(ba) * node.radius;
            const bs = Math.sin(ba) * node.radius;
            const orbCol = node.active ? "#ffe066" : "#5ef2ff";
            for (let k = 0; k < 4; k++) {
              const oxk = k === 0 ? bc : k === 1 ? -bs : k === 2 ? -bc : bs;
              const oyk = k === 0 ? bs : k === 1 ? bc : k === 2 ? -bs : -bc;
              const px = Math.round(nx + oxk);
              const py = Math.round(ny + oyk);
              ctx.fillStyle = "#05040c";
              ctx.fillRect(px - 2, py - 2, 4, 4);
              ctx.fillStyle = orbCol;
              ctx.fillRect(px - 1, py - 1, 2, 2);
            }

            const bob = Math.round(Math.sin(this.time * 4) * 2);
            const cy = ny - 3 + bob;
            ctx.fillStyle = "#05040c";
            ctx.beginPath();
            ctx.moveTo(nx, cy - 10);
            ctx.lineTo(nx + 8, cy);
            ctx.lineTo(nx, cy + 10);
            ctx.lineTo(nx - 8, cy);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = node.active ? "#44ee88" : "#5ef2ff";
            ctx.beginPath();
            ctx.moveTo(nx, cy - 8);
            ctx.lineTo(nx + 6, cy);
            ctx.lineTo(nx, cy + 8);
            ctx.lineTo(nx - 6, cy);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(nx - 1, cy - 3, 2, 6);

            const hpMax = Math.max(1, act.baseMaxHp ?? 1);
            const hpRatio = Math.max(0, Math.min(1, (act.baseHp ?? 0) / hpMax));
            ctx.fillStyle = "#05040c";
            ctx.fillRect(nx - 17, ny + 11, 34, 6);
            ctx.fillStyle = "#182038";
            ctx.fillRect(nx - 16, ny + 12, 32, 4);
            ctx.fillStyle = hpRatio > 0.5 ? "#44ee88" : hpRatio > 0.25 ? "#ffe066" : "#ff4466";
            ctx.fillRect(nx - 16, ny + 12, Math.max(1, Math.round(32 * hpRatio)), 4);

            drawOutlinedCanvasText(
              ctx,
              `LÕI ${Math.ceil(act.baseHp ?? 0)}/${act.baseMaxHp ?? 1}`,
              nx,
              ny - 15 + bob,
              {
                sizePx: 10,
                minPx: 10,
                weight: 800,
                fillStyle: node.active ? "#ffe066" : "#ffffff",
                strokeStyle: "#05040c",
                lineWidth: 3,
              }
            );
            continue;
          }

          if (act.kind === "pattern_puzzle") {
            const isTarget = Boolean(act.targetPattern?.[i]);
            const isLit = Boolean(node.active);
            if (isLit) {
              ctx.fillStyle = isTarget ? "rgba(94, 242, 255, 0.30)" : "rgba(255, 92, 119, 0.28)";
              ctx.fillRect(nx - 17, ny - 17, 34, 34);
              ctx.fillStyle = isTarget ? "rgba(56, 232, 255, 0.58)" : "rgba(255, 102, 196, 0.48)";
              ctx.fillRect(nx - 13, ny - 13, 26, 26);
              ctx.strokeStyle = isTarget ? "#b8fbff" : "#ff7eb6";
              ctx.lineWidth = 1.5;
              ctx.strokeRect(nx - 13, ny - 13, 26, 26);
              ctx.fillStyle = "#ffffff";
              ctx.fillRect(nx - 3, ny - 3, 6, 6);
              ctx.fillStyle = "#c8fbff";
              ctx.fillRect(nx - 5, ny - 1, 10, 2);
              ctx.fillRect(nx - 1, ny - 5, 2, 10);
            } else {
              ctx.fillStyle = "rgba(18, 22, 46, 0.82)";
              ctx.fillRect(nx - 13, ny - 13, 26, 26);
              ctx.strokeStyle = "rgba(148, 163, 184, 0.40)";
              ctx.lineWidth = 1;
              ctx.strokeRect(nx - 13, ny - 13, 26, 26);
            }

            if (isTarget) {
              const xL = nx - 16;
              const xR = nx + 16;
              const yT = ny - 16;
              const yB = ny + 16;
              ctx.fillStyle = "#05040c";
              ctx.fillRect(xL - 1, yT - 1, 8, 4);
              ctx.fillRect(xL - 1, yT - 1, 4, 8);
              ctx.fillRect(xR - 7, yT - 1, 8, 4);
              ctx.fillRect(xR - 3, yT - 1, 4, 8);
              ctx.fillRect(xL - 1, yB - 3, 8, 4);
              ctx.fillRect(xL - 1, yB - 7, 4, 8);
              ctx.fillRect(xR - 7, yB - 3, 8, 4);
              ctx.fillRect(xR - 3, yB - 7, 4, 8);

              ctx.fillStyle = pulse > 0.82 ? "#fff4a8" : "#ffe066";
              ctx.fillRect(xL, yT, 6, 2);
              ctx.fillRect(xL, yT, 2, 6);
              ctx.fillRect(xR - 6, yT, 6, 2);
              ctx.fillRect(xR - 2, yT, 2, 6);
              ctx.fillRect(xL, yB - 2, 6, 2);
              ctx.fillRect(xL, yB - 6, 2, 6);
              ctx.fillRect(xR - 6, yB - 2, 6, 2);
              ctx.fillRect(xR - 2, yB - 6, 2, 6);
            }

            const ntx = this.player.x - node.x;
            const nty = this.player.y - node.y;
            const nearTile = Math.abs(ntx) <= 38 && Math.abs(nty) <= 38 && ntx * ntx + nty * nty <= 1444;
            const tileTag = nearTile
              ? "[F]"
              : isLit
                ? isTarget
                  ? "✦"
                  : "✗"
                : isTarget
                  ? "◎"
                  : "";
            if (tileTag) {
              drawOutlinedCanvasText(ctx, tileTag, nx, ny + 4, {
                sizePx: 10,
                minPx: 10,
                weight: 800,
                fillStyle: nearTile || isTarget ? "#ffe066" : "#ff88aa",
                strokeStyle: "#05040c",
                lineWidth: 2,
              });
            }
            continue;
          }

          if (act.kind === "capture_flag" && i === 0) {
            continue;
          }

          if (act.kind === "obby_gauntlet") {
            const lineEndY = Math.round(act.originY - 54 - camY);
            setLineDashSafe(ctx, [3, 3]);
            ctx.strokeStyle = node.active ? "rgba(68, 238, 136, 0.72)" : "rgba(94, 242, 255, 0.30)";
            ctx.lineWidth = node.active ? 1.5 : 1;
            ctx.beginPath();
            ctx.moveTo(nx, ny + node.radius);
            ctx.lineTo(nx, lineEndY);
            ctx.stroke();
            setLineDashSafe(ctx, []);
          }

          const ringExpand = Math.round(node.radius + 2 + ((this.time * 10 + i * 2.5) % 6));
          const ringAlpha = Math.max(0.14, 0.65 - ((ringExpand - node.radius) / 7) * 0.5);
          ctx.globalAlpha = ringAlpha;
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = node.active ? "#ffe066" : em.color;
          ctx.beginPath();
          ctx.arc(nx, ny, ringExpand, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = node.active ? 0.90 : 0.45 + pulse * 0.25;
          ctx.lineWidth = 1;
          ctx.strokeStyle = node.active ? "#ffffff" : em.accent;
          ctx.beginPath();
          ctx.arc(nx, ny, Math.max(6, Math.round(node.radius - 5 + Math.sin(this.time * 5 + i) * 1.2)), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;

          ctx.beginPath();
          ctx.arc(nx, ny, node.radius, 0, Math.PI * 2);
          ctx.fillStyle = node.active ? `${em.color}58` : "rgba(14, 18, 40, 0.66)";
          ctx.fill();
          ctx.lineWidth = node.active ? 2.5 : 1.5;
          ctx.strokeStyle = node.active ? "#ffe066" : em.color;
          ctx.stroke();

          let nearNode = false;
          if (act.kind === "logic_circuit") {
            const ldx = this.player.x - node.x;
            const ldy = this.player.y - node.y;
            nearNode = Math.abs(ldx) <= 50 && Math.abs(ldy) <= 50 && ldx * ldx + ldy * ldy <= 2500;
          }
          const tag =
            act.kind === "obby_gauntlet"
              ? node.active
                ? "★ NGẮT"
                : "NGẮT TIA"
              : act.kind === "capture_flag"
                ? act.flagCarrierId
                  ? "ĐÃ LẤY"
                  : "KHO CỜ"
                : act.kind === "logic_circuit"
                  ? nearNode
                    ? `[F] ${node.active ? "TẮT" : "BẬT"}`
                    : node.active
                      ? "★ SÁNG"
                      : "⚡ TẮT"
                  : node.active
                    ? "★ BẬT"
                    : em.shortLabel;
          drawOutlinedCanvasText(
            ctx,
            tag,
            nx,
            act.kind === "capture_flag" ? ny + 13 : ny + 3,
            {
              sizePx: 10,
              minPx: 10,
              weight: 800,
              fillStyle: node.active ? "#ffe066" : "#ffffff",
              strokeStyle: "#05040c",
              lineWidth: 3,
            }
          );
        }

        if (act.lasers) {
          const sparkTick = Math.floor(this.time * 18);
          for (let li = 0; li < act.lasers.length; li++) {
            const bar = act.lasers[li]!;
            const x1 = Math.round(bar.x1 - camX);
            const y1 = Math.round(bar.y1 - camY);
            const x2 = Math.round(bar.x2 - camX);
            const y2 = Math.round(bar.y2 - camY);
            if (bar.suppressed) {
              setLineDashSafe(ctx, [4, 4]);
              ctx.lineDashOffset = -(this.time * 16) % 8;
              ctx.strokeStyle = "rgba(68, 238, 136, 0.52)";
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              setLineDashSafe(ctx, []);
              ctx.lineDashOffset = 0;

              ctx.fillStyle = "#081712";
              ctx.fillRect(x1 - 3, y1 - 3, 7, 7);
              ctx.fillRect(x2 - 3, y2 - 3, 7, 7);
              ctx.fillStyle = "#44ee88";
              ctx.fillRect(x1 - 1, y1 - 1, 3, 3);
              ctx.fillRect(x2 - 1, y2 - 1, 3, 3);
            } else {
              ctx.strokeStyle = "rgba(255, 51, 102, 0.34)";
              ctx.lineWidth = 6;
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();

              ctx.strokeStyle = "#ff3366";
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();

              ctx.strokeStyle = "#ffffff";
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();

              for (let endIdx = 0; endIdx < 2; endIdx++) {
                const px = endIdx === 0 ? x1 : x2;
                const py = endIdx === 0 ? y1 : y2;
                ctx.fillStyle = "#080612";
                ctx.fillRect(px - 3, py - 3, 7, 7);
                ctx.fillStyle = "#ff3366";
                ctx.fillRect(px - 2, py - 2, 5, 5);
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(px - 1, py - 1, 3, 3);

                for (let sp = 0; sp < 3; sp++) {
                  const seed = sparkTick * 31 + bar.id * 17 + endIdx * 11 + sp * 7;
                  const jx = ((seed * 13) % 9) - 4;
                  const jy = ((seed * 29) % 7) - 3;
                  ctx.fillStyle = sp === 0 ? "#ffffff" : sp === 1 ? "#ffe066" : "#ff6688";
                  ctx.fillRect(px + jx, py + jy, sp === 0 ? 2 : 1, sp === 0 ? 2 : 1);
                }
              }
            }
          }
        }

        if (act.goalX !== undefined && act.goalY !== undefined) {
          const gx = Math.round(act.goalX - camX);
          const gy = Math.round(act.goalY - camY);
          const goalPulse = Math.round(14 + Math.sin(this.time * 5) * 2);
          ctx.fillStyle = "rgba(68, 238, 136, 0.16)";
          ctx.beginPath();
          ctx.arc(gx, gy, 21, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#70f0b4";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.strokeStyle = "#ffe066";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(gx, gy, goalPulse, 0, Math.PI * 2);
          ctx.stroke();
          drawOutlinedCanvasText(ctx, act.kind === "capture_flag" ? "🏰 BỆ CỜ ĐỘI" : "🏁 ĐÍCH OBBY", gx, gy - 25, {
            sizePx: 10,
            minPx: 10,
            weight: 800,
            fillStyle: "#70f0b4",
            strokeStyle: "#05040c",
            lineWidth: 3,
          });
        }

        if (act.kind === "capture_flag" && act.flagX !== undefined && act.flagY !== undefined) {
          const fx = Math.round(act.flagX - camX);
          const fy = Math.round(act.flagY - camY) - (act.flagCarrierId ? 24 : 4);
          if (!act.flagCarrierId) {
            ctx.strokeStyle = "rgba(255, 224, 102, 0.75)";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(fx, Math.round(act.flagY - camY), Math.round(13 + Math.sin(this.time * 6) * 2), 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = "#05040c";
          ctx.fillRect(fx - 2, fy - 16, 4, 18);
          ctx.fillStyle = "#ffe066";
          ctx.fillRect(fx - 1, fy - 15, 2, 16);
          ctx.fillStyle = "#5ef2ff";
          ctx.fillRect(fx - 1, fy - 17, 3, 2);

          for (let col = 0; col < 10; col++) {
            const waveY = Math.round(Math.sin(this.time * 11 - col * 0.65) * 1.3);
            const colH = col < 7 ? 7 : col < 9 ? 5 : 3;
            const topY = fy - 14 + waveY + Math.floor((7 - colH) / 2);
            ctx.fillStyle = "#05040c";
            ctx.fillRect(fx + 1 + col, topY - 1, 1, colH + 2);
            ctx.fillStyle = "#ff3366";
            ctx.fillRect(fx + 1 + col, topY, 1, colH);
            if (colH >= 5) {
              ctx.fillStyle = (col & 1) === 0 ? "#ffe066" : "#ff99cc";
              ctx.fillRect(fx + 1 + col, topY + Math.floor(colH / 2), 1, 1);
            }
          }
          drawOutlinedCanvasText(
            ctx,
            act.flagCarrierName ? `🚩 ${act.flagCarrierName} ([F] Chuyền)` : "🚩 CỜ TINH THỂ",
            fx,
            fy - 21,
            {
              sizePx: 10,
              minPx: 10,
              weight: 800,
              fillStyle: "#ffe066",
              strokeStyle: "#05040c",
              lineWidth: 3,
            }
          );
        }

        // Floating Top-of-Arena Pixel Co-op Activity Header Banner
        let bannerText = "";
        let bannerAccent = "#5ef2ff";
        let arenaCenterX = act.originX;
        let arenaTopY = act.originY - 96;
        if (act.kind === "elemental_pads") {
          const ringR = 64 + Math.max(2, act.partySize) * 8;
          arenaTopY = act.originY - ringR - 44;
          bannerText =
            act.progress >= act.targetProgress
              ? "🔮 Ô NGUYÊN TỐ · MỞ PHONG ẤN!"
              : `🔮 Ô NGUYÊN TỐ · ${act.progress}/${act.targetProgress}`;
          bannerAccent = act.progress >= act.targetProgress ? "#ffe066" : "#ff88f2";
        } else if (act.kind === "logic_circuit") {
          arenaTopY = act.originY - 118;
          bannerText = `⚡ MẠCH CỔ NGỮ · ${act.progress}/${act.targetProgress}`;
          bannerAccent = act.progress >= act.targetProgress ? "#ffe066" : "#5ef2ff";
        } else if (act.kind === "pattern_puzzle") {
          arenaTopY = act.originY - 62;
          bannerText = `🧩 MA TRẬN 3×3 · ${act.progress}/${act.targetProgress}`;
          bannerAccent = act.progress >= act.targetProgress ? "#ffe066" : "#ff66c4";
        } else if (act.kind === "obby_gauntlet") {
          arenaCenterX = act.goalX !== undefined ? (act.originX + act.goalX) * 0.5 : act.originX + 90;
          arenaTopY = act.originY - 120;
          bannerText =
            act.progress > 0
              ? `🏃 OBBY LASER · ${act.progress}/${act.targetProgress} ĐÍCH`
              : "🏃 OBBY LASER · CHẠM ĐÍCH!";
          bannerAccent = "#44ee88";
        } else if (act.kind === "hold_base") {
          arenaTopY = act.originY - 94;
          bannerText = `🏰 GIỮ CĂN CỨ · ĐỢT ${act.wave ?? 1}/${act.maxWaves ?? 3} (${Math.round(act.progress)}%)`;
          bannerAccent = "#5ef2ff";
        } else {
          arenaCenterX = act.goalX !== undefined ? (act.goalX + act.originX + 185) * 0.5 : act.originX + 45;
          arenaTopY = act.originY - 48;
          bannerText = `🚩 CƯỚP CỜ · ${act.progress}/${act.targetProgress}`;
          bannerAccent = "#ffe066";
        }

        const arenaVisible =
          Math.abs(arenaCenterX - viewCx) <= this.viewW * 0.85 + 160 &&
          Math.abs(act.originY - viewCy) <= this.viewH * 0.9 + 140;
        if (arenaVisible && bannerText) {
          ctx.font = `800 12px ${FONT_STACK_SANS}`;
          const textW = Math.ceil(ctx.measureText(bannerText).width);
          const boxW = Math.min(
            Math.max(120, Math.round((textW + 18) / 2) * 2),
            Math.max(120, this.viewW - 16)
          );
          const boxH = 18;
          const rawX = Math.round(arenaCenterX - camX);
          const rawY = Math.round(arenaTopY - camY);
          const winW = typeof window !== "undefined" ? Math.max(320, window.innerWidth || 0) : this.viewW;
          const winH = typeof window !== "undefined" ? Math.max(240, window.innerHeight || 0) : this.viewH;
          const scaleX = this.viewW / winW;
          const scaleY = this.viewH / winH;
          const isShortMobile = this.mobileMode || winH <= 500 || winW <= 960;
          const minX = Math.round(boxW / 2 + 8);
          const maxX = Math.max(minX, Math.round(this.viewW - boxW / 2 - 8));
          let bannerX = Math.max(minX, Math.min(maxX, rawX));
          const bdx = this.player.x - arenaCenterX;
          const bdy = this.player.y - act.originY;
          if (Math.abs(bdx) <= 320 && Math.abs(bdy) <= 320 && bdx * bdx + bdy * bdy <= 102400) {
            const focusMin = Math.max(minX, Math.round(this.viewW * 0.5 - 48));
            const focusMax = Math.min(maxX, Math.round(this.viewW * 0.5 + 48));
            if (focusMin <= focusMax) {
              bannerX = Math.max(focusMin, Math.min(focusMax, bannerX));
            }
          }
          const minY = Math.max(22, Math.round((isShortMobile ? 40 : 28) * scaleY));
          const maxY = Math.max(minY, this.viewH - 42);
          let bannerY = Math.max(minY, Math.min(maxY, rawY));
          // Keep banner clear of top-left .hud-hero-plate (and top-right minimap) when inside top HUD band
          const topBandH = Math.round((isShortMobile ? 118 : 124) * scaleY);
          if (bannerY - Math.floor(boxH / 2) < topBandH) {
            const leftHudSafeX = Math.round((isShortMobile ? 198 : 256) * scaleX);
            const rightHudSafeX = Math.round((isShortMobile ? 136 : 170) * scaleX);
            const safeLeftMinX = Math.max(minX, Math.round(leftHudSafeX + boxW / 2 + 6));
            const safeRightMaxX = Math.min(maxX, Math.round(this.viewW - rightHudSafeX - boxW / 2 - 6));
            if (safeLeftMinX <= safeRightMaxX) {
              bannerX = Math.max(safeLeftMinX, Math.min(safeRightMaxX, bannerX));
            } else {
              bannerY = Math.min(maxY, Math.max(bannerY, topBandH + Math.ceil(boxH / 2) + 4));
            }
          }
          const left = bannerX - Math.floor(boxW / 2);
          const top = bannerY - Math.floor(boxH / 2);

          ctx.fillStyle = "#05040c";
          ctx.fillRect(left - 2, top - 2, boxW + 4, boxH + 4);
          ctx.fillStyle = bannerAccent;
          ctx.fillRect(left - 1, top - 1, boxW + 2, boxH + 2);
          ctx.fillStyle = "#101228";
          ctx.fillRect(left, top, boxW, boxH);
          ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
          ctx.fillRect(left, top, boxW, 1);
          ctx.fillStyle = "#ffe066";
          ctx.fillRect(left, top, 2, 2);
          ctx.fillRect(left + boxW - 2, top, 2, 2);
          ctx.fillRect(left, top + boxH - 2, 2, 2);
          ctx.fillRect(left + boxW - 2, top + boxH - 2, 2, 2);

          drawOutlinedCanvasText(ctx, bannerText, bannerX, bannerY + 1, {
            sizePx: 12,
            weight: 800,
            family: FONT_STACK_SANS,
            fillStyle: "#ffffff",
            strokeStyle: "#05040c",
            lineWidth: 3,
            baseline: "middle",
          });
        }
      }
    }

    // 2. Shared Co-op Loot Parcels
    const parcels = this.coopSharedLoot.getParcelsForMap(this.currentMapId);
    const hasDownedAllyInRange =
      parcels.length > 0 && this.coop.isConnected && Boolean(this.getNearestDownedAlly(48));
    for (let i = 0; i < parcels.length; i++) {
      const pcl = parcels[i]!;
      const sx = Math.round(pcl.x - camX);
      const sy = Math.round(pcl.y - camY);
      if (sx < -40 || sy < -40 || sx > this.viewW + 40 || sy > this.viewH + 40) continue;
      const def = ITEMS[pcl.item.defId];
      if (!def) continue;
      const rCol = RARITY_INFO[def.rarity].color;
      const bob = Math.round(Math.sin(this.time * 5 + pcl.x) * 2);

      ctx.fillStyle = `${rCol}33`;
      ctx.fillRect(sx - 3, sy - 24, 6, 24);
      ctx.fillStyle = "#0b0d1e";
      ctx.fillRect(sx - 9, sy - 9 + bob, 18, 18);
      ctx.strokeStyle = rCol;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx - 9, sy - 9 + bob, 18, 18);
      drawItemIcon(ctx, def, 14, sx - 7, sy - 7 + bob);
      const label = `🎁 ${def.name}${pcl.item.qty > 1 ? ` x${pcl.item.qty}` : ""}${pcl.item.enhanceLevel > 0 ? ` +${pcl.item.enhanceLevel}` : ""}`;
      drawOutlinedCanvasText(ctx, label, sx, sy - 14 + bob, {
        sizePx: 8,
        weight: 700,
        fillStyle: rCol,
        strokeStyle: "#05040c",
        lineWidth: 2,
      });
      const pdx = this.player.x - pcl.x;
      const pdy = this.player.y - pcl.y;
      if (!hasDownedAllyInRange && Math.abs(pdx) <= 44 && Math.abs(pdy) <= 44 && pdx * pdx + pdy * pdy <= 1936) {
        drawOutlinedCanvasText(ctx, `[F] Nhặt quà (${pcl.senderName})`, sx, sy + 14, {
          sizePx: 8,
          weight: 700,
          fillStyle: "#ffe066",
          strokeStyle: "#05040c",
          lineWidth: 2,
        });
      }
    }

    // 3. Tactical Ping Beacons
    if (this.activePingBeacons.length > 0) {
      for (let i = 0; i < this.activePingBeacons.length; i++) {
        const ping = this.activePingBeacons[i]!;
        const def = getCoopPingDef(ping.pingKind);
        const sx = Math.round(ping.x - camX);
        const sy = Math.round(ping.y - camY);
        ctx.globalAlpha = Math.min(1, ping.ttl / 1.2);
        if (sx >= 10 && sy >= 10 && sx <= this.viewW - 10 && sy <= this.viewH - 10) {
          const ringR = 10 + ((this.time * 22) % 14);
          ctx.strokeStyle = ping.color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
          ctx.stroke();
          drawOutlinedCanvasText(ctx, `${def.icon} ${ping.text}`, sx, sy - 16, {
            sizePx: 8,
            weight: 800,
            fillStyle: ping.color,
            strokeStyle: "#05040c",
            lineWidth: 2,
          });
        } else {
          const ex = Math.max(24, Math.min(this.viewW - 24, sx));
          const ey = Math.max(22, Math.min(this.viewH - 22, sy));
          drawOutlinedCanvasText(ctx, `${def.icon} ${ping.name}`, ex, ey, {
            sizePx: 8,
            weight: 800,
            fillStyle: ping.color,
            strokeStyle: "#05040c",
            lineWidth: 2,
          });
        }
      }
      ctx.globalAlpha = 1;
    }

    // 4. In-World Emote Speech Bubbles
    if (this.activeEmoteBubbles.length > 0) {
      for (let i = 0; i < this.activeEmoteBubbles.length; i++) {
        const em = this.activeEmoteBubbles[i]!;
        let wx: number | null = null;
        let wy: number | null = null;
        if (em.playerId === this.coop.localId) {
          wx = this.player.x;
          wy = this.player.y;
        } else {
          const rp = this.remotePlayers.get(em.playerId);
          if (rp && this._isSameWorldInstance(rp.snap.mapId)) {
            wx = rp.renderX;
            wy = rp.renderY;
          }
        }
        if (wx === null || wy === null) continue;
        const sx = Math.round(wx - camX);
        const sy = Math.round(wy - camY) - 28 - Math.round((1 - em.ttl / em.maxTtl) * 6);
        if (sx < -40 || sy < -20 || sx > this.viewW + 40 || sy > this.viewH + 20) continue;
        const def = getCoopEmoteDef(em.emoteId);
        ctx.globalAlpha = Math.min(1, em.ttl / 0.6);
        drawOutlinedCanvasText(ctx, def.bubbleText, sx, sy, {
          sizePx: 9,
          weight: 800,
          fillStyle: def.color,
          strokeStyle: "#05040c",
          lineWidth: 3,
        });
      }
      ctx.globalAlpha = 1;
    }
  }

  private _bindInputs() {
    window.addEventListener("keydown", (e) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const activeTag = activeEl?.tagName;
      if (
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT" ||
        activeEl?.isContentEditable
      ) {
        if (e.code === "Escape") {
          activeEl?.blur();
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.code === "F11") {
        e.preventDefault();
        this.toggleFullscreen();
        return;
      }

      if (
        typeof document !== "undefined" &&
        typeof document.querySelector === "function" &&
        document.querySelector(".ob-modal-backdrop:not(.hidden), .ob-confirm-backdrop:not(.hidden)")
      ) {
        return;
      }

      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "F1"].includes(e.code)) {
        if (this.activeModal === null || e.code === "F1") e.preventDefault();
      }

      if (this.activeModal === "cutscene") {
        // CutsceneModalUI owns Space / Enter / Escape controls while playing cinema
        return;
      }

      if (e.code === "KeyH" || e.code === "F1") {
        if (e.repeat) return;
        this.toggleModal("tutorial");
        return;
      }
      if (e.code === "KeyP") {
        if (e.repeat) return;
        this.toggleModal("coop");
        return;
      }

      if (e.code === "Escape") {
        if (e.repeat) return;
        if (this.activeModal === "tutorial") {
          this.closeTutorialModal();
          return;
        }
        if (this.activeModal === "coop") {
          this.closeCoopModal();
          return;
        }
        if (!this.running) return;
        if (this.activeModal !== null) this.setModal(null);
        else this.setModal("pause");
        return;
      }
      if (e.code === "KeyI" || e.code === "KeyB") {
        if (e.repeat) return;
        this.toggleModal("inventory");
        return;
      }
      if (e.code === "KeyC") {
        if (e.repeat) return;
        this.toggleModal("hero_profile");
        return;
      }
      if (e.code === "KeyJ") {
        if (e.repeat) return;
        this.toggleModal("journal");
        return;
      }
      if (e.code === "KeyM") {
        if (e.repeat) return;
        this.toggleModal("world_map");
        return;
      }
      if (e.code === "KeyG") {
        if (e.repeat) return;
        this.toggleModal("guild");
        return;
      }
      if (e.code === "KeyK") {
        if (e.repeat) return;
        this.toggleModal("gacha");
        return;
      }
      if (e.code === "KeyL") {
        if (e.repeat) return;
        this.toggleModal("mailbox");
        return;
      }
      if (e.code === "KeyO") {
        if (e.repeat) return;
        this.toggleModal("attendance");
        return;
      }
      if (e.code === "KeyN") {
        if (e.repeat) return;
        this.toggleModal("events");
        return;
      }
      if (e.code === "F3") {
        e.preventDefault();
        if (e.repeat) return;
        this.showPerfOverlay = !this.showPerfOverlay;
        this.ui.onHudUpdate();
        return;
      }

      if (!this.running || this.activeModal !== null) return;
      if (this.player.downed) {
        if (e.code === "KeyF") this.interactNearest();
        if (e.code === "KeyT") this.sendCoopPing("Cứu mình với!", "help");
        return;
      }
      if (e.code === "KeyT") {
        this.sendCoopPing(undefined, "gather");
        return;
      }
      if (e.code === "KeyY" && !e.repeat) {
        this.cycleQuickEmote();
        return;
      }
      if (e.code === "KeyZ" && !e.repeat) {
        if (this.voiceChat.joined) {
          if (this.voiceChat.pushToTalk) {
            this.voiceChat.setPushToTalkHeld(true);
          } else {
            const muted = this.voiceChat.toggleMute();
            this.ui.onToast(muted ? "🔇 Đã tắt Mic Voice Chat" : "🎙 Đã bật Mic Voice Chat", "info");
          }
        } else if (this.coop.isConnected) {
          void this.voiceChat.joinVoice(Array.from(this.remotePlayers.keys()));
        }
        return;
      }
      if (e.code === "KeyV") {
        if (e.repeat) return;
        sfx.playUiClick();
        const on = this.toggleCompactHud();
        this.ui.onToast(
          on ? "👁 Đã thu gọn HUD chiến đấu (Nhấn [V] để hiện đầy đủ)" : "👁 Đã hiện đầy đủ HUD",
          "info"
        );
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.code === "Minus" || e.code === "NumpadSubtract") {
          e.preventDefault();
          const info = this.stepCameraZoom(-0.06);
          this.ui.onToast(`📷 Tầm nhìn xa hơn: ${Math.round(info.tilesX)}×${Math.round(info.tilesY)} ô (${info.zoom.toFixed(2)}x)`, "info");
          return;
        }
        if (e.code === "Equal" || e.code === "NumpadAdd") {
          e.preventDefault();
          const info = this.stepCameraZoom(0.06);
          this.ui.onToast(`📷 Tầm nhìn gần hơn: ${Math.round(info.tilesX)}×${Math.round(info.tilesY)} ô (${info.zoom.toFixed(2)}x)`, "info");
          return;
        }
        if (e.code === "Digit0") {
          e.preventDefault();
          const info = this.resetCameraAuto();
          this.ui.onToast(`📷 Tầm nhìn tự động: ${Math.round(info.tilesX)}×${Math.round(info.tilesY)} ô (${info.zoom.toFixed(2)}x)`, "info");
          return;
        }
      }
      sfx.unlock();
      bgm.unlock();
      this.keys.add(e.code);

      if (e.code === "KeyF") {
        this.interactNearest();
      } else if (e.code === "KeyE") {
        if (e.repeat) return;
        if (!this._checkTutorialActionGate("skill_e")) return;
        const prevCd = this.player.skillCd;
        const prevRecast = this.player.skillRecastKind;
        const worldTarget = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
        this.combat.performSkillE(this._makeCombatContext(worldTarget));
        if (this.player.skillCd > prevCd || (prevRecast && !this.player.skillRecastKind)) {
          this._broadcastHeroFx("skill");
          this._advanceTutorial("skill_e");
        }
      } else if (e.code === "KeyQ") {
        if (this.inTutorialDojo && this.tutorialStep < 5) return;
        const prevOd = this.player.overdrive;
        const worldTarget = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
        this.combat.performUltimateQ(this._makeCombatContext(worldTarget));
        if (this.player.overdrive < prevOd) {
          this._broadcastHeroFx("ult");
        }
      } else if (e.code === "KeyR") {
        this.combat.triggerRangerReload(this._makeCombatContext());
      } else if (e.code === "Space") {
        if (!this._checkTutorialActionGate("dash")) return;
        let mx = 0, my = 0;
        if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) my -= 1;
        if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) my += 1;
        if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) mx -= 1;
        if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) mx += 1;
        const prevDash = this.player.dashing;
        this.combat.performDash(this._makeCombatContext(), mx, my);
        if (this.player.dashing > prevDash) {
          this._broadcastHeroFx("dash");
          this._advanceTutorial("dash");
          this.recordAchievementCounter("dashesUsed", 1);
        }
      } else if (e.code === "Digit1") {
        this.useConsumableSlot(1);
      } else if (e.code === "Digit2") {
        this.useConsumableSlot(2);
      } else if (e.code === "Digit3") {
        this.useConsumableSlot(3);
      } else if (e.code === "Digit4") {
        this.useConsumableSlot(4);
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (e.code === "KeyZ") {
        this.voiceChat.setPushToTalkHeld(false);
      }
    });

    window.addEventListener("blur", () => {
      this.keys.clear();
      this.mouseDown = false;
      this.voiceChat.setPushToTalkHeld(false);
    });

    const updateMouse = (ev: MouseEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      this.mouseScreenX = ((ev.clientX - rect.left) / rect.width) * this.viewW;
      this.mouseScreenY = ((ev.clientY - rect.top) / rect.height) * this.viewH;
    };

    this.canvas.addEventListener("mousemove", updateMouse);
    this.canvas.addEventListener(
      "wheel",
      (ev) => {
        if (!this.running || this.activeModal !== null || ev.deltaY === 0) return;
        ev.preventDefault();
        this.stepCameraZoom(ev.deltaY > 0 ? -0.04 : 0.04);
        updateMouse(ev);
      },
      { passive: false }
    );
    this.canvas.addEventListener("mousedown", (ev) => {
      if (!this.running || this.activeModal !== null || this.player.downed) return;
      sfx.unlock();
      updateMouse(ev);
      if (ev.button === 0) {
        if (!this._checkTutorialActionGate("attack")) return;
        const canCharge =
          this._canRangerCharge() &&
          (!this.inTutorialDojo || isTutorialActionUnlocked(this.tutorialStep, this.tutorialDojoSubPhase, "charge"));
        this.mouseDown = canCharge;
        this.player.chargeTime = 0;
        this.player.charging = canCharge;
        const prevAtkCd = this.player.atkCd;
        // Immediate crisp primary attack on click (and holding >= reqCharge releases Charged Attack!)
        this.combat.performPrimaryAttack(this._makeCombatContext());
        if (!canCharge) {
          this.mouseDown = false;
          this.player.charging = false;
          this.player.chargeTime = 0;
        }
        if (this.player.atkCd > prevAtkCd) {
          this._broadcastHeroFx("slash");
          if (this.tutorialActive && BEGINNER_PRACTICE_STEPS[this.tutorialStep]?.id === "combo3") {
            this.tutorialComboHits += 1;
            if (this.tutorialComboHits >= 3 || this.player.quickChargeTimer > 0) {
              this._advanceTutorial("combo3");
            } else {
              this.ui.onHudUpdate();
            }
          }
        }
      } else if (ev.button === 2) {
        if (!this._checkTutorialActionGate("skill_e")) return;
        const prevCd = this.player.skillCd;
        const prevRecast = this.player.skillRecastKind;
        const worldTarget = this.screenToWorld(this.mouseScreenX, this.mouseScreenY);
        this.combat.performSkillE(this._makeCombatContext(worldTarget));
        if (this.player.skillCd > prevCd || (prevRecast && !this.player.skillRecastKind)) {
          this._broadcastHeroFx("skill");
          this._advanceTutorial("skill_e");
        }
      }
    });

    window.addEventListener("mouseup", (ev) => {
      if (ev.button === 0) {
        this.mouseDown = false;
      }
    });

    this.canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

    if (typeof this.canvas.addEventListener === "function") {
      this.canvas.addEventListener("contextlost", (ev) => {
        if (typeof ev.preventDefault === "function") ev.preventDefault();
        this._contextLost = true;
      });
      this.canvas.addEventListener("contextrestored", () => {
        this._contextLost = false;
        try {
          this.ctx.setTransform(1, 0, 0, 1, 0, 0);
          this.ctx.imageSmoothingEnabled = false;
          this.ctx.globalAlpha = 1;
          this.ctx.globalCompositeOperation = "source-over";
        } catch {
          // Ignore headless/mock canvas context quirks
        }
        this.colorSys.dirtyMapPixels = true;
        this.vfx.clearLive?.();
        this.atmosphere.reset();
      });
    }

    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          this.keys.clear();
          this.mouseDown = false;
          this.vfx.clearLive?.();
        } else {
          this._resumeClampNextFrame = true;
          if (typeof performance !== "undefined") {
            this.lastRaf = performance.now();
          }
        }
      });
    }
  }
}
