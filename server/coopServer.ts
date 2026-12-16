import "dotenv/config";
import http from "node:http";
import { isIP } from "node:net";
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import {
  PlayerDataError,
  SupabasePlayerDataRepository,
  type AccountVerifier,
  type LootRollResult,
  type PlayerDataRepository,
  type SocialContact,
} from "./playerDataRepository";
import { InMemoryPlayerDataRepository } from "./inMemoryRepository";
import {
  GATEWAY_CHAT_CHANNELS,
  MAX_COOP_PLAYERS,
  WS_PROTOCOL_VERSION,
  generateRoomCode,
  normalizeRoomCode,
  type GameServerSummary,
  type GatewayChatChannel,
  type GatewayChatMessage,
  type NetGamePacket,
  type PlayerNetSnapshot,
  type PublicCoopRoomSummary,
  type WsClientToServerMsg,
  type WsServerToClientMsg,
} from "../src/net/protocol";
import {
  EQUIP_SLOTS,
  type ClassId,
  type EquipSlot,
  type InfusableElement,
  type LootSourceKind,
  type MapId,
} from "../src/data/types";
import { MAP_CATALOG } from "../src/data/maps";
import {
  clampLuckRating,
  getMapSourceLootTable,
  rollMapSourceLoot,
} from "../src/data/lootTables";
import type { HeroAttackKind } from "../src/graphics/paperDoll";
import { GAME_SERVERS } from "./serverConfig";
import {
  GameManagementService,
  SlidingWindowRateLimiter,
  type AdminActor,
  type ServerRuntimeBridge,
} from "./adminService";
import {
  MailboxError,
  MailboxService,
  MemoryMailboxStore,
  detectSaveAnomalies,
  type MailboxStore,
} from "./mailboxService";
import { isProfanePlayerName, MAX_PLAYER_NAME_LENGTH } from "../src/utils/playerName";
import {
  ADMIN_SESSION_TOKEN_PREFIX,
  SuperAdminOAuthService,
  verifySuperAdminIdentity,
  type AdminOAuthConfig,
} from "./superAdminAuth";
import {
  ROLE_PERMISSIONS,
  hasAdminPermission,
  type AdminMeResponse,
  type AdminPermission,
  type AdminSendRewardRequest,
  type ItemCatalogOverride,
  type StaffRole,
} from "../src/net/mailboxTypes";
import {
  TRADE_RECONNECT_GRACE_MS,
  type TradeOfferItemInput,
} from "../src/systems/tradeRules";
import {
  MemoryTradeStore,
  TradeService,
  TradeServiceError,
  type TradePlayerContext,
  type TradeStore,
} from "./tradeService";
import {
  GuildService,
  GuildServiceError,
  MemoryGuildStore,
  type GuildStore,
} from "./guildService";
import {
  GuildChatRouter,
  GuildMissionService,
  GuildVaultMissionError,
  GuildVaultService,
  MemoryGuildVaultMissionStore,
  computeGuildRankings,
  type GuildChatPeer,
  type GuildVaultAndMissionBackend,
  type GuildVaultSnapshot as ServerGuildVaultSnapshot,
} from "./guildVaultAndMissions";
import type { GuildMissionProgressRecord } from "../src/data/guildVaultMissionTypes";
import {
  DEFAULT_GUILD_EMBLEM,
  hasGuildPermission,
  resolveGuildLevelFromXp,
  type GuildEmblem,
  type GuildJoinMode,
  type GuildRole,
} from "../src/data/guildConfig";
import {
  AttendanceError,
  AttendanceService,
  MemoryAttendanceStore,
  type AttendanceStore,
} from "./attendanceService";
import {
  isValidAttendanceClassId,
  type AttendanceClaimKind,
} from "../src/data/attendanceRewards";
import {
  EventService,
  EventServiceError,
  MemoryEventStore,
  deliverEventRewardsWithBagFallback,
  type EventStore,
} from "./eventService";
import {
  GiftCodeService,
  GiftCodeServiceError,
  MemoryGiftCodeStore,
  type GiftCodeRateLimitOptions,
  type GiftCodeStore,
} from "./giftCodeService";
import { OnboardingAuthService, handleOnboardingHttpRequest } from "./authServer";
import {
  DIFFICULTY_DEFS,
  DUNGEON_DEFS,
  canEnterTradingLobby,
  canPartyEnterDungeon,
  createDungeonPartyLobby,
  getDungeonMinLevel,
  getHighestUnlockedRunForLevel,
  getInitialTeamLives,
  reservePrivateDungeonInstance,
  type DifficultyId,
  type DungeonId,
  type PartyMemberLevelInfo,
  type TradingLobbyTierId,
} from "../src/systems/dungeonRooms";

interface ConnectedPeer {
  id: string;
  name: string;
  ws: WebSocket;
  roomCode: string | null;
  rejoinToken?: string;
  gateway: GatewaySession | null;
  joiningGateway: boolean;
  lastRoomChatAt: number;
  alive: boolean;
  reportedLevel?: number;
  friendIds?: string[];
}

interface ReservedCoopSeat {
  clientId: string;
  rejoinToken: string;
  name: string;
  wasHost: boolean;
  reportedLevel?: number;
  friendIds?: string[];
  expiresAt: number;
  graceTimer: ReturnType<typeof setTimeout>;
}

interface GatewaySession {
  userId: string;
  username: string;
  serverId: string;
  mapId: string;
  instanceId: string;
  player: PlayerNetSnapshot | null;
  guildId: string | null;
  guildTag: string | null;
  guildRole: GuildRole | null;
  lastChatAt: number;
  lastWorldChatAt: number;
  lastPresenceAt: number;
  lastWhisperFrom: { userId: string; username: string } | null;
  blockedUserIds: Set<string>;
  mutedUntil: number;
  lastSaveSyncVersion: number;
  cachedRawTagname?: string;
  cachedCleanTagname?: string;
  cachedRawAboutMe?: string;
  cachedCleanAboutMe?: string;
  lastThreatenedState?: boolean;
  lastTradeCombatCheckAt?: number;
}

interface CoopRoom {
  code: string;
  hostId: string;
  isPublic: boolean;
  members: Map<string, ConnectedPeer>;
  reservedSeats: Map<string, ReservedCoopSeat>;
  createdAt: number;
  memberLevels: Map<string, number>;
  friendIdsByMember: Map<string, string[]>;
  lastHostMapId?: MapId;
  dungeonConfig?: {
    dungeonId: DungeonId;
    difficulty: DifficultyId;
    hardcore: boolean;
  };
  activeDungeon?: {
    instanceId: string;
    dungeonId: DungeonId;
    difficulty: DifficultyId;
    hardcore: boolean;
    teamLivesRemaining: number;
    status: "active" | "cleared" | "failed";
  } | null;
  tradingLobbyTierId?: TradingLobbyTierId;
}

export interface RunningCoopServer {
  port: number;
  rooms: Map<string, CoopRoom>;
  management?: GameManagementService;
  tradeService: TradeService;
  guildService: GuildService;
  guildVaultService: GuildVaultService;
  guildMissionService: GuildMissionService;
  guildChatRouter: GuildChatRouter;
  mailboxService: MailboxService;
  attendanceService: AttendanceService;
  eventService: EventService;
  giftCodeService: GiftCodeService;
  onboardingAuth: OnboardingAuthService;
  close: () => Promise<void>;
}

export interface CoopServerOptions {
  repository?: PlayerDataRepository;
  accountVerifier?: AccountVerifier;
  allowedOrigins?: string[];
  allowPreviewOrigins?: boolean;
  coopRejoinGraceMs?: number;
  trustProxy?: boolean;
  version?: string;
  maintenanceToken?: string;
  bootstrapAdminIds?: string[];
  bootstrapModeratorIds?: string[];
  adminOAuth?: Partial<AdminOAuthConfig>;
  tradeStore?: TradeStore;
  tradeService?: TradeService;
  tradeClock?: () => number;
  tradeInviteTtlMs?: number;
  tradeReconnectGraceMs?: number;
  tradeSweepIntervalMs?: number;
  guildStore?: GuildStore;
  guildService?: GuildService;
  guildClock?: () => number;
  guildVaultBackend?: GuildVaultAndMissionBackend;
  guildVaultService?: GuildVaultService;
  guildMissionService?: GuildMissionService;
  guildChatRouter?: GuildChatRouter;
  mailboxStore?: MailboxStore;
  mailboxService?: MailboxService;
  mailboxClock?: () => number;
  attendanceStore?: AttendanceStore;
  attendanceService?: AttendanceService;
  attendanceClock?: () => number;
  eventStore?: EventStore;
  eventService?: EventService;
  eventClock?: () => number;
  giftCodeStore?: GiftCodeStore;
  giftCodeService?: GiftCodeService;
  giftCodeClock?: () => number;
  giftCodeRateLimit?: GiftCodeRateLimitOptions;
  onboardingAuthService?: OnboardingAuthService;
  onboardingAuthMemoryOnly?: boolean;
  onboardingAuthStoragePath?: string;
  onboardingClock?: () => number;
  onboardingRateLimit?: boolean;
}

const MAX_SAVE_BYTES = 64 * 1024;
const MAX_COOP_ROOMS = 25;
const COOP_REJOIN_GRACE_MS = 25_000;
const MAX_PUBLIC_ROOMS_LIST = 20;
const MAX_CHAT_LENGTH = 240;
const CHAT_HISTORY_LIMIT = 100;
const CHAT_RATE_LIMIT_MS = 1_000;
const WORLD_CHAT_COOLDOWN_MS = 5_000;
const PRESENCE_RATE_LIMIT_MS = 80;
const MAX_MAP_ID_LENGTH = 64;
const MAX_MAP_INSTANCE_PLAYERS = 20;
const VALID_MAP_IDS = new Set<string>([...Object.keys(MAP_CATALOG), "dungeon_sanctum"]);
const VALID_LOOT_SOURCE_KINDS = new Set<LootSourceKind>(["enemy", "boss", "chest", "mine"]);

function cryptoRandomFloat(): number {
  return randomInt(0, 0x1_0000_0000) / 0x1_0000_0000;
}

function generateRejoinToken(): string {
  return randomBytes(18).toString("base64url");
}

function deriveUuidFromSeed(seed: string): string {
  const bytes = createHash("sha256").update(seed).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
const DEFAULT_ORIGINS = [
  "https://pixtel.pages.dev",
  "https://pixtel.gitlab.io",
  "https://pixtel.codeberg.page",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
];
const LOOPBACK_ORIGIN_RE = /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/i;
const CLOUDFLARE_PREVIEW_ORIGIN_RE = /^https:\/\/[a-z0-9-]+\.pixtel\.pages\.dev$/i;
const VALID_CLASS_IDS = new Set<ClassId>([
  "prism_knight",
  "chroma_mage",
  "bit_rogue",
  "pixel_tinker",
  "chroma_ranger",
]);
const VALID_ANIM_STATES = new Set(["idle", "run", "attack", "charge", "dash", "skill_e", "ult_q"]);
const VALID_ATTACK_KIND_MAP: Record<HeroAttackKind, true> = {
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
const VALID_ATTACK_KINDS = new Set<string>(Object.keys(VALID_ATTACK_KIND_MAP));
const VALID_ELEMENTS = new Set([
  "fire", "ice", "nature", "volt", "wind", "quake", "void", "chroma", "prism",
]);
const VALID_FACING_DIRS = new Set<string>(["down", "up", "left", "right"]);
const GAME_SERVER_BY_ID = new Map(GAME_SERVERS.map((server) => [server.id, server]));
const HIGH_FREQ_BACKPRESSURE_BYTES = 128 * 1024;
const MAX_CHAT_CHANNELS = 500;
const CHAT_CHANNEL_IDLE_TTL_MS = 6 * 60 * 60 * 1_000;
const MAX_HTTP_WHISPER_USERS = 5_000;
const HTTP_WHISPER_TTL_MS = 24 * 60 * 60 * 1_000;
const MAX_HTTP_COOLDOWN_USERS = 10_000;
const HTTP_COOLDOWN_TTL_MS = 60_000;
const MAX_ACTIVE_ACCOUNT_SESSIONS = 20_000;
const ACCOUNT_SESSION_STALE_TTL_MS = 24 * 60 * 60 * 1_000;
const MAX_DISCONNECTED_TRADE_CONTEXTS = 5_000;
const ROOM_REACTION_THROTTLE_TTL_MS = 30_000;
const HOST_ONLY_RELAY_PACKET_TYPES = new Set<NetGamePacket["type"]>([
  "revive_player",
  "revive_denied",
  "world_state",
  "coop_activity_state",
]);

function isHighFreqNonCriticalWsMsg(msg: WsServerToClientMsg): boolean {
  if (msg.op === "gateway_presence") return msg.action === "upsert";
  if (msg.op === "relay") {
    return msg.packet.type === "player_state" || msg.packet.type === "world_state";
  }
  return false;
}

function canSendWsMessage(ws: WebSocket, nonCritical: boolean): boolean {
  if (ws.readyState !== WebSocket.OPEN) return false;
  if (!nonCritical) return true;
  return typeof ws.bufferedAmount !== "number" || ws.bufferedAmount <= HIGH_FREQ_BACKPRESSURE_BYTES;
}

function boundedNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback;
}

function isValidMapId(value: unknown): value is MapId {
  return typeof value === "string" && value.length <= MAX_MAP_ID_LENGTH && VALID_MAP_IDS.has(value);
}

function sanitizeSnapshotMapField<T extends object>(obj: T): T {
  const rec = obj as Record<string, unknown>;
  if (!("mapId" in rec) || rec.mapId === undefined || isValidMapId(rec.mapId)) {
    return obj;
  }
  const { mapId: _invalidMapId, ...rest } = rec;
  return rest as T;
}

function sanitizeRelayedCoopPacket(rawPacket: NetGamePacket): NetGamePacket {
  if (rawPacket.type === "welcome") {
    const base = sanitizeSnapshotMapField(rawPacket);
    if (Array.isArray(base.players)) {
      let changed = false;
      const cleanedPlayers = base.players.map((pl) => {
        const clean = sanitizeSnapshotMapField(pl);
        if (clean !== pl) changed = true;
        return clean;
      });
      if (!changed && base === rawPacket) return rawPacket;
      return {
        ...base,
        players: changed ? cleanedPlayers : base.players,
      };
    }
    return base;
  }
  if (rawPacket.type === "player_state") {
    const base = sanitizeSnapshotMapField(rawPacket);
    if (isRecord(base.player)) {
      const cleanPlayer = sanitizeSnapshotMapField(base.player);
      if (cleanPlayer === base.player && base === rawPacket) return rawPacket;
      return {
        ...base,
        player: cleanPlayer,
      };
    }
    return base;
  }
  if (rawPacket.type === "world_state") {
    return sanitizeSnapshotMapField(rawPacket);
  }
  if (rawPacket.type === "coop_share_drop" && isRecord(rawPacket.parcel)) {
    const cleanParcel = sanitizeSnapshotMapField(rawPacket.parcel);
    if (cleanParcel === rawPacket.parcel) return rawPacket;
    return {
      ...rawPacket,
      parcel: cleanParcel,
    };
  }
  if (rawPacket.type === "coop_share_sync" && Array.isArray(rawPacket.parcels)) {
    let changed = false;
    const cleanedParcels = rawPacket.parcels.map((p) => {
      if (!isRecord(p)) return p;
      const clean = sanitizeSnapshotMapField(p);
      if (clean !== p) changed = true;
      return clean;
    });
    if (!changed) return rawPacket;
    return {
      ...rawPacket,
      parcels: cleanedParcels,
    };
  }
  if (rawPacket.type === "coop_activity_state" && isRecord(rawPacket.state)) {
    const cleanState = sanitizeSnapshotMapField(rawPacket.state);
    if (cleanState === rawPacket.state) return rawPacket;
    return {
      ...rawPacket,
      state: cleanState,
    };
  }
  if (rawPacket.type === "revive_denied") {
    return {
      type: "revive_denied",
      reviverId: typeof rawPacket.reviverId === "string" ? rawPacket.reviverId.slice(0, 96) : "",
      remainingSec: Math.round(boundedNumber(rawPacket.remainingSec, 0, 0, 3_600)),
    };
  }
  return rawPacket;
}

function sanitizeGatewayPlayer(
  value: unknown,
  userId: string,
  username: string,
  guildTag?: string | null,
  sessionCache?: GatewaySession
): PlayerNetSnapshot | null {
  if (!isRecord(value) || typeof value.classId !== "string" || !VALID_CLASS_IDS.has(value.classId as ClassId)) {
    return null;
  }
  const equipSource = isRecord(value.equip) ? value.equip : {};
  const equip: Record<EquipSlot, PlayerNetSnapshot["equip"][EquipSlot]> = {
    helmet: null,
    armor: null,
    weapon: null,
    accessory: null,
  };
  for (const slot of EQUIP_SLOTS) {
    const raw = equipSource[slot];
    if (!isRecord(raw) || typeof raw.defId !== "string" || raw.defId.length > 96) continue;
    equip[slot] = {
      defId: raw.defId,
      enh: Math.round(boundedNumber(raw.enh, 0, 0, 10)),
      ...(typeof raw.inf === "string" && VALID_ELEMENTS.has(raw.inf)
        ? { inf: raw.inf as InfusableElement }
        : {}),
    };
  }
  const maxHp = boundedNumber(value.maxHp, 1, 1, 1_000_000);
  const facingDir =
    typeof value.facingDir === "string" && VALID_FACING_DIRS.has(value.facingDir)
      ? (value.facingDir as PlayerNetSnapshot["facingDir"])
      : "down";

  let cleanTagname: string | undefined;
  if (typeof value.tagname === "string" && value.tagname.trim().length > 0) {
    if (sessionCache && sessionCache.cachedRawTagname === value.tagname) {
      cleanTagname = sessionCache.cachedCleanTagname;
    } else {
      const cleaned = maskBannedWords(sanitizeChatText(value.tagname).slice(0, 16), []);
      cleanTagname = cleaned || undefined;
      if (sessionCache) {
        sessionCache.cachedRawTagname = value.tagname;
        sessionCache.cachedCleanTagname = cleanTagname;
      }
    }
  } else if (sessionCache) {
    sessionCache.cachedRawTagname = undefined;
    sessionCache.cachedCleanTagname = undefined;
  }

  let cleanAboutMe: string | undefined;
  if (typeof value.aboutMe === "string" && value.aboutMe.trim().length > 0) {
    if (sessionCache && sessionCache.cachedRawAboutMe === value.aboutMe) {
      cleanAboutMe = sessionCache.cachedCleanAboutMe;
    } else {
      const cleaned = maskBannedWords(sanitizeChatText(value.aboutMe).slice(0, 120), []);
      cleanAboutMe = cleaned || undefined;
      if (sessionCache) {
        sessionCache.cachedRawAboutMe = value.aboutMe;
        sessionCache.cachedCleanAboutMe = cleanAboutMe;
      }
    }
  } else if (sessionCache) {
    sessionCache.cachedRawAboutMe = undefined;
    sessionCache.cachedCleanAboutMe = undefined;
  }

  return {
    id: userId,
    name: username,
    isHost: false,
    classId: value.classId as ClassId,
    ...(value.gender === "male" || value.gender === "female" ? { gender: value.gender } : {}),
    level: Math.round(boundedNumber(value.level, 1, 1, 100)),
    hp: boundedNumber(value.hp, maxHp, 0, maxHp),
    maxHp,
    x: boundedNumber(value.x, 0, -1_000_000, 1_000_000),
    y: boundedNumber(value.y, 0, -1_000_000, 1_000_000),
    facing: value.facing === -1 ? -1 : 1,
    facingDir,
    aimAngle: boundedNumber(value.aimAngle, 0, -Math.PI * 4, Math.PI * 4),
    downed: value.downed === true,
    ...(isValidMapId(value.mapId) ? { mapId: value.mapId } : {}),
    ...(value.inCombat === true ? { inCombat: true } : {}),
    ...(value.bossActive === true ? { bossActive: true } : {}),
    ...(guildTag ? { guildTag: guildTag.slice(0, 5) } : {}),
    title: typeof value.title === "string" ? value.title.slice(0, 64) : undefined,
    aura: typeof value.aura === "string" ? value.aura.slice(0, 64) : undefined,
    ...(typeof value.avatarId === "string" && value.avatarId.length <= 32
      ? { avatarId: value.avatarId as PlayerNetSnapshot["avatarId"] }
      : {}),
    ...(cleanTagname ? { tagname: cleanTagname } : {}),
    ...(cleanAboutMe ? { aboutMe: cleanAboutMe } : {}),
    ...(typeof value.bannerId === "string" && value.bannerId.length <= 32
      ? { bannerId: value.bannerId as PlayerNetSnapshot["bannerId"] }
      : {}),
    ...(typeof value.nameplateFx === "string" && value.nameplateFx.length <= 32
      ? { nameplateFx: value.nameplateFx as PlayerNetSnapshot["nameplateFx"] }
      : {}),
    ...(typeof value.trailFx === "string" && value.trailFx.length <= 32
      ? { trailFx: value.trailFx as PlayerNetSnapshot["trailFx"] }
      : {}),
    ...(typeof value.finisherFx === "string" && value.finisherFx.length <= 32
      ? { finisherFx: value.finisherFx as PlayerNetSnapshot["finisherFx"] }
      : {}),
    ...(Array.isArray(value.pinnedAchievements)
      ? {
          pinnedAchievements: value.pinnedAchievements
            .filter((entry): entry is string => typeof entry === "string" && /^[a-z0-9_]{2,48}$/.test(entry))
            .slice(0, 3),
        }
      : {}),
    ...(typeof value.honorPoints === "number" && Number.isFinite(value.honorPoints) && value.honorPoints > 0
      ? { honorPoints: Math.round(boundedNumber(value.honorPoints, 0, 0, 100_000)) }
      : {}),
    animState: typeof value.animState === "string" && VALID_ANIM_STATES.has(value.animState)
      ? value.animState as PlayerNetSnapshot["animState"]
      : "idle",
    attackKind: typeof value.attackKind === "string" && VALID_ATTACK_KINDS.has(value.attackKind)
      ? value.attackKind as PlayerNetSnapshot["attackKind"]
      : "punch_1",
    attackProgress: boundedNumber(value.attackProgress, 0, 0, 1),
    ...(value.comboStep === 1 || value.comboStep === 2 || value.comboStep === 3
      ? { comboStep: value.comboStep }
      : {}),
    ...(value.skillRecast === true ? { skillRecast: true } : {}),
    ...(value.sprinting === true ? { sprinting: true } : {}),
    ...(value.strafeDir === -1 || value.strafeDir === 0 || value.strafeDir === 1
      ? { strafeDir: value.strafeDir }
      : {}),
    ...(value.turnFlash === true ? { turnFlash: true } : {}),
    ...(value.huntActive === true ? { huntActive: true } : {}),
    ...(typeof value.attackElement === "string" && VALID_ELEMENTS.has(value.attackElement)
      ? { attackElement: value.attackElement as PlayerNetSnapshot["attackElement"] }
      : {}),
    shieldGuard: value.shieldGuard === true,
    aegisActive: value.aegisActive === true,
    buffActive: value.buffActive === true,
    chargePct: boundedNumber(value.chargePct, 0, 0, 1),
    walkTime: boundedNumber(value.walkTime, 0, 0, 1_000_000),
    equip,
  };
}

function sanitizeChatText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/<[^>]*>/g, "")
    .trim()
    .slice(0, MAX_CHAT_LENGTH);
}

function compileBannedWordMatchers(bannedWords: readonly string[]): RegExp[] {
  const matchers: RegExp[] = [];
  for (const word of bannedWords) {
    const clean = word.trim();
    if (!clean) continue;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    matchers.push(new RegExp(escaped, "giu"));
  }
  return matchers;
}

function maskBannedWords(value: string, bannedWords: readonly string[] | readonly RegExp[]): string {
  let result = value;
  for (const item of bannedWords) {
    if (item instanceof RegExp) {
      item.lastIndex = 0;
      result = result.replace(item, (match) => "*".repeat(match.length));
    } else {
      const clean = item.trim();
      if (!clean) continue;
      const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      result = result.replace(new RegExp(escaped, "giu"), (match) => "*".repeat(match.length));
    }
  }
  return result
    .split(/(\s+)/)
    .map((segment) => (!/^\s+$/.test(segment) && isProfanePlayerName(segment) ? "***" : segment))
    .join("");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function statusCodeFrom(error: unknown): number | null {
  if (
    error instanceof Error &&
    "statusCode" in error &&
    typeof error.statusCode === "number" &&
    error.statusCode >= 400 &&
    error.statusCode < 600
  ) {
    return error.statusCode;
  }
  return null;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function readRequestBody(req: http.IncomingMessage, maxBytes = MAX_SAVE_BYTES + 2_048): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        tooLarge = true;
        return;
      }
      if (!tooLarge) chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) {
        reject(Object.assign(new Error("Request body is too large."), { statusCode: 413 }));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Invalid JSON request body."), { statusCode: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function readOptionalJsonBody(req: http.IncomingMessage, maxBytes = 4_096): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        tooLarge = true;
        return;
      }
      if (!tooLarge) chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) {
        reject(Object.assign(new Error("Request body is too large."), { statusCode: 413 }));
        return;
      }
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error("Invalid JSON request body."), { statusCode: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function isLoopbackAddress(address: string | undefined): boolean {
  if (!address) return false;
  const normalized = address.startsWith("::ffff:") ? address.slice(7) : address;
  return normalized === "::1" || (isIP(normalized) === 4 && normalized.startsWith("127."));
}

function bearerToken(req: http.IncomingMessage): string | null {
  const value = req.headers.authorization;
  const match = typeof value === "string" ? /^Bearer ([A-Za-z0-9._~-]{20,4096})$/.exec(value) : null;
  return match?.[1] ?? null;
}

export function startCoopServer(
  port = Number(process.env.PORT || 8787),
  host = "0.0.0.0",
  options: CoopServerOptions = {}
): Promise<RunningCoopServer> {
  const supabaseRepository = SupabasePlayerDataRepository.fromEnvironment();
  const repository = options.repository ?? supabaseRepository;
  const accountVerifier =
    options.accountVerifier ??
    (repository && typeof (repository as Partial<AccountVerifier>).getUserId === "function"
      ? (repository as unknown as AccountVerifier)
      : supabaseRepository);
  const usingDefaultOrigins =
    options.allowedOrigins === undefined && process.env.ALLOWED_ORIGINS === undefined;
  const allowedOrigins = new Set(
    options.allowedOrigins ??
      (process.env.ALLOWED_ORIGINS ?? DEFAULT_ORIGINS.join(","))
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
  );
  const allowPreviewOrigins =
    options.allowPreviewOrigins ??
    (options.allowedOrigins ? false : process.env.ALLOW_PREVIEW_ORIGINS !== "false");
  const isOriginAllowed = (origin: string | undefined | null): boolean => {
    if (typeof origin !== "string" || !origin) return true;
    return (
      allowedOrigins.has(origin) ||
      (usingDefaultOrigins && LOOPBACK_ORIGIN_RE.test(origin)) ||
      (allowPreviewOrigins && CLOUDFLARE_PREVIEW_ORIGIN_RE.test(origin))
    );
  };
  const coopRejoinGraceMs = Math.max(0, options.coopRejoinGraceMs ?? COOP_REJOIN_GRACE_MS);
  const trustProxy = options.trustProxy ?? process.env.TRUST_PROXY === "1";
  const version = options.version ?? process.env.npm_package_version ?? "4.6.3";
  const startedAt = Date.now();
  const maxCharacters = Math.min(3, Math.max(1, Number(process.env.MAX_CHARACTERS_PER_ACCOUNT) || 1));
  const rooms = new Map<string, CoopRoom>();
  const gatewayPeers = new Set<ConnectedPeer>();
  const gatewayPeerByUserId = new Map<string, ConnectedPeer>();
  const gatewayPeersByServer = new Map<string, Set<ConnectedPeer>>();
  const gatewayPeersByServerMap = new Map<string, Set<ConnectedPeer>>();
  const gatewayPeersByInstance = new Map<string, Set<ConnectedPeer>>();
  const gatewayPeersByGuild = new Map<string, Set<ConnectedPeer>>();
  const gatewayPeerByServerUsername = new Map<string, ConnectedPeer>();
  const gatewayPeerByUsername = new Map<string, ConnectedPeer>();
  const activeTradeUsers = new Set<string>();

  const addToPeerIndex = (index: Map<string, Set<ConnectedPeer>>, key: string, peer: ConnectedPeer) => {
    let set = index.get(key);
    if (!set) {
      set = new Set<ConnectedPeer>();
      index.set(key, set);
    }
    set.add(peer);
  };
  const removeFromPeerIndex = (index: Map<string, Set<ConnectedPeer>>, key: string, peer: ConnectedPeer) => {
    const set = index.get(key);
    if (!set) return;
    set.delete(peer);
    if (set.size === 0) index.delete(key);
  };
  const indexGatewayPeer = (peer: ConnectedPeer) => {
    const s = peer.gateway;
    if (!s) return;
    gatewayPeers.add(peer);
    gatewayPeerByUserId.set(s.userId, peer);
    addToPeerIndex(gatewayPeersByServer, s.serverId, peer);
    addToPeerIndex(gatewayPeersByServerMap, `${s.serverId}\0${s.mapId}`, peer);
    addToPeerIndex(gatewayPeersByInstance, `${s.serverId}\0${s.mapId}\0${s.instanceId}`, peer);
    if (s.guildId) addToPeerIndex(gatewayPeersByGuild, s.guildId, peer);
    const lowerName = s.username.toLowerCase();
    gatewayPeerByServerUsername.set(`${s.serverId}\0${lowerName}`, peer);
    gatewayPeerByUsername.set(lowerName, peer);
  };
  const unindexGatewayPeer = (peer: ConnectedPeer, s: GatewaySession) => {
    gatewayPeers.delete(peer);
    if (gatewayPeerByUserId.get(s.userId) === peer) {
      gatewayPeerByUserId.delete(s.userId);
    }
    removeFromPeerIndex(gatewayPeersByServer, s.serverId, peer);
    removeFromPeerIndex(gatewayPeersByServerMap, `${s.serverId}\0${s.mapId}`, peer);
    removeFromPeerIndex(gatewayPeersByInstance, `${s.serverId}\0${s.mapId}\0${s.instanceId}`, peer);
    if (s.guildId) removeFromPeerIndex(gatewayPeersByGuild, s.guildId, peer);
    const lowerName = s.username.toLowerCase();
    const serverNameKey = `${s.serverId}\0${lowerName}`;
    if (gatewayPeerByServerUsername.get(serverNameKey) === peer) {
      gatewayPeerByServerUsername.delete(serverNameKey);
    }
    if (gatewayPeerByUsername.get(lowerName) === peer) {
      gatewayPeerByUsername.delete(lowerName);
    }
  };
  const reindexGatewayPeerMap = (
    peer: ConnectedPeer,
    serverId: string,
    prevMapId: string,
    prevInstanceId: string,
    nextMapId: string,
    nextInstanceId: string
  ) => {
    removeFromPeerIndex(gatewayPeersByServerMap, `${serverId}\0${prevMapId}`, peer);
    removeFromPeerIndex(gatewayPeersByInstance, `${serverId}\0${prevMapId}\0${prevInstanceId}`, peer);
    addToPeerIndex(gatewayPeersByServerMap, `${serverId}\0${nextMapId}`, peer);
    addToPeerIndex(gatewayPeersByInstance, `${serverId}\0${nextMapId}\0${nextInstanceId}`, peer);
  };
  const reindexGatewayPeerGuild = (
    peer: ConnectedPeer,
    prevGuildId: string | null,
    nextGuildId: string | null
  ) => {
    if (prevGuildId === nextGuildId) return;
    if (prevGuildId) removeFromPeerIndex(gatewayPeersByGuild, prevGuildId, peer);
    if (nextGuildId) addToPeerIndex(gatewayPeersByGuild, nextGuildId, peer);
  };

  const PUBLIC_ITEM_OVERRIDES_CACHE_TTL_MS = 3_000;
  let publicItemOverridesCache: { expiresAt: number; overrides: ItemCatalogOverride[] } | null = null;
  const invalidatePublicItemOverridesCache = () => {
    publicItemOverridesCache = null;
  };
  const pendingGatewayUsers = new Map<string, { serverId: string; peerId: string }>();
  const pendingGatewayTokens = new Map<string, string>();
  const recentGatewayJoinAt = new Map<string, number>();
  const activeAccountSessions = new Map<string, { leaseId: string; claimedAt: number; gatewayPeer: ConnectedPeer | null }>();
  const setActiveAccountSession = (
    userId: string,
    entry: { leaseId: string; claimedAt: number; gatewayPeer: ConnectedPeer | null }
  ) => {
    activeAccountSessions.delete(userId);
    activeAccountSessions.set(userId, entry);
    if (activeAccountSessions.size > MAX_ACTIVE_ACCOUNT_SESSIONS) {
      for (const [uid, sess] of activeAccountSessions) {
        if (sess.gatewayPeer === null) {
          activeAccountSessions.delete(uid);
          if (activeAccountSessions.size <= MAX_ACTIVE_ACCOUNT_SESSIONS) break;
        }
      }
    }
  };
  const chatHistory = new Map<string, GatewayChatMessage[]>();
  const httpWhisperHistory = new Map<string, GatewayChatMessage[]>();
  const httpChatCooldowns = new Map<string, { lastChatAt: number; lastWorldChatAt: number }>();
  const httpLastWhisperFrom = new Map<string, { userId: string; username: string; updatedAt: number }>();
  const reportLimiter = new SlidingWindowRateLimiter(5, 60 * 60 * 1_000);
  const ipApiLimiter = new SlidingWindowRateLimiter(300, 60_000);
  const precheckIpLimiter = new SlidingWindowRateLimiter(25, 60_000);
  const authFailedIpLimiter = new SlidingWindowRateLimiter(12, 60_000);
  const sessionClaimLimiter = new SlidingWindowRateLimiter(20, 60_000);
  const mailboxLimiter = new SlidingWindowRateLimiter(40, 60_000);
  const adminLimiter = new SlidingWindowRateLimiter(120, 60_000);
  const onboardingAuth =
    options.onboardingAuthService ??
    new OnboardingAuthService({
      memoryOnly: options.onboardingAuthMemoryOnly,
      storagePath: options.onboardingAuthStoragePath,
      clock: options.onboardingClock,
      enableRateLimit: options.onboardingRateLimit,
    });
  const bannedWords = (process.env.CHAT_BANNED_WORDS ?? "")
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, 100);
  const bannedWordMatchers = compileBannedWordMatchers(bannedWords);
  let nextSeq = 1;
  let wssRef: WebSocketServer | null = null;
  let leaveGatewayRef: ((peer: ConnectedPeer, options?: { socketClosed?: boolean; superseded?: boolean }) => void) | null = null;
  let kickGatewayPeerRef: ((peer: ConnectedPeer, message: string) => void) | null = null;
  const roomReactionEventAt = new Map<string, number>();
  const lootUserLocks = new Map<string, Promise<unknown>>();
  const tradeClock = options.tradeClock ?? (() => Date.now());
  const tradeReconnectGraceMs = options.tradeReconnectGraceMs ?? TRADE_RECONNECT_GRACE_MS;
  const disconnectedTradeContexts = new Map<string, { ctx: TradePlayerContext; expiresAt: number }>();
  const pendingWsTradeRequests = new Map<string, Array<{ requestId: string; consumed: boolean }>>();

  const sendRaw = (ws: WebSocket, raw: string) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  };

  const sendTo = (ws: WebSocket, msg: WsServerToClientMsg) => {
    const nonCritical = isHighFreqNonCriticalWsMsg(msg);
    if (canSendWsMessage(ws, nonCritical)) {
      ws.send(JSON.stringify(msg));
    }
  };

  const broadcastJson = (
    peers: Iterable<ConnectedPeer>,
    msg: WsServerToClientMsg,
    exceptPeer?: ConnectedPeer
  ) => {
    const nonCritical = isHighFreqNonCriticalWsMsg(msg);
    let raw: string | null = null;
    for (const target of peers) {
      if (target === exceptPeer || !canSendWsMessage(target.ws, nonCritical)) continue;
      raw ??= JSON.stringify(msg);
      target.ws.send(raw);
    }
  };

  const findGatewayPeerByUserId = (userId: string): ConnectedPeer | undefined => {
    const peer = gatewayPeerByUserId.get(userId);
    return peer && peer.gateway?.userId === userId ? peer : undefined;
  };

  const pushGatewaySaveSync = (
    userId: string,
    save: unknown,
    version: number,
    reason: string,
    nowMs: number
  ) => {
    const peer = findGatewayPeerByUserId(userId);
    if (!peer?.gateway || peer.ws.readyState !== WebSocket.OPEN) return;
    if (version <= peer.gateway.lastSaveSyncVersion) return;
    const sanitized = sanitizeSaveData(save);
    if (!sanitized) return;
    peer.gateway.lastSaveSyncVersion = version;
    peer.ws.send(
      JSON.stringify({
        op: "save_sync",
        save: sanitized,
        version,
        updatedAt: new Date(nowMs).toISOString(),
        reason,
      } satisfies WsServerToClientMsg)
    );
  };

  const repositorySaveBridge = repository
    ? {
        getSave: async (userId: string, slot: number) => {
          const rec = await repository.getSave(userId, slot);
          if (!rec) return null;
          const cleaned = sanitizeSaveData(rec.save);
          if (!cleaned) return null;
          return { save: cleaned, version: rec.version, updatedAt: rec.updatedAt };
        },
        putSave: async (
          userId: string,
          slot: number,
          save: Parameters<PlayerDataRepository["putSave"]>[2],
          expectedVersion: number,
          idempotencyKey: string
        ) => repository.putSave(userId, slot, save, expectedVersion, idempotencyKey),
      }
    : null;

  const mailboxClock = options.mailboxClock ?? (() => Date.now());
  const repoMailboxStore = options.mailboxStore ?? repository?.getMailboxStore?.() ?? null;
  const defaultMailboxStore: MailboxStore =
    repoMailboxStore ??
    new MemoryMailboxStore({
      saveAdapter: repositorySaveBridge ?? undefined,
    });
  const mailboxService =
    options.mailboxService ??
    new MailboxService(defaultMailboxStore, {
      nowProvider: mailboxClock,
    });

  const attendanceClock = options.attendanceClock ?? (() => Date.now());
  const repoAttendanceStore = options.attendanceStore ?? repository?.getAttendanceStore?.() ?? null;
  const defaultAttendanceStore: AttendanceStore =
    repoAttendanceStore ??
    new MemoryAttendanceStore({
      savePort: repositorySaveBridge ?? undefined,
    });
  const attendanceService =
    options.attendanceService ??
    new AttendanceService({
      store: defaultAttendanceStore,
      nowProvider: attendanceClock,
      savePort: repositorySaveBridge ?? undefined,
      mailDeliveryCallback: async (req) => {
        const sent = await mailboxService.sendMail({
          userId: req.userId,
          sourceKind: req.sourceKind,
          sourceRef: req.sourceRef,
          title: req.title,
          body: req.body,
          attachments: {
            gold: req.rewards.gold,
            items: req.rewards.items,
          },
          expiresAt: req.expiresAt,
        });
        return {
          mailId: sent.mail.id,
          deliveredViaMailbox: true,
        };
      },
    });

  const eventClock = options.eventClock ?? (() => Date.now());
  const repoEventStore = options.eventStore ?? repository?.getEventStore?.() ?? null;
  const defaultEventStore: EventStore = repoEventStore ?? new MemoryEventStore(undefined, eventClock());
  const sendEventMail = async (req: {
    userId: string;
    sourceKind: string;
    sourceRef: string;
    title: string;
    body: string;
    gold: number;
    items: Array<{ defId: string; qty: number; enhanceLevel?: number }>;
  }) => {
    const sent = await mailboxService.sendMail({
      userId: req.userId,
      sourceKind: req.sourceKind,
      sourceRef: req.sourceRef,
      title: req.title,
      body: req.body,
      attachments: {
        gold: req.gold,
        items: req.items,
      },
    });
    return { mailId: sent.mail.id };
  };
  const eventService =
    options.eventService ??
    new EventService({
      store: defaultEventStore,
      nowProvider: eventClock,
      getPlayerLevel: async (userId) => {
        if (!repository) return 1;
        const saveRec = await repository.getSave(userId, 1);
        const lvl = saveRec?.save.player.level;
        return typeof lvl === "number" && Number.isFinite(lvl)
          ? Math.max(1, Math.min(100, Math.floor(lvl)))
          : 1;
      },
      deliverRewards: async (req) => {
        const saveRec = repository ? await repository.getSave(req.userId, 1) : null;
        if (!saveRec || !repository) {
          if (req.gold <= 0 && req.items.length === 0) {
            return {
              deliveredVia: "bag",
              bagAddedItems: [],
              mailboxItems: [],
              goldDelivered: 0,
            };
          }
          const sent = await sendEventMail(req);
          return {
            deliveredVia: "mailbox",
            mailId: sent.mailId,
            bagAddedItems: [],
            mailboxItems: req.items.map((item) => ({ ...item })),
            goldDelivered: Math.max(0, Math.floor(req.gold)),
          };
        }
        const summary = await deliverEventRewardsWithBagFallback({
          save: saveRec.save,
          req,
          sendToMailbox: sendEventMail,
        });
        if (summary.bagAddedItems.length > 0 || summary.goldDelivered > 0) {
          const saved = await repository.putSave(
            req.userId,
            1,
            saveRec.save,
            saveRec.version,
            deriveUuidFromSeed(`event-delivery:${req.userId}:${req.sourceRef}`)
          );
          pushGatewaySaveSync(req.userId, saved.save, saved.version, "event", eventClock());
        }
        return summary;
      },
    });

  const giftCodeClock = options.giftCodeClock ?? (() => Date.now());
  const repoGiftCodeStore = options.giftCodeStore ?? repository?.getGiftCodeStore?.() ?? null;
  const giftCodeService =
    options.giftCodeService ??
    new GiftCodeService({
      store: repoGiftCodeStore ?? new MemoryGiftCodeStore(),
      nowProvider: giftCodeClock,
      ...(options.giftCodeRateLimit ? { rateLimit: options.giftCodeRateLimit } : {}),
      mailboxPort: {
        deliverGiftCodeMail: async (input) => {
          const sent = await mailboxService.sendMail({
            userId: input.userId,
            sourceKind: "gift_code",
            sourceRef: input.sourceRef,
            title: input.title,
            body: input.body,
            attachments: {
              gold: input.rewards.gold ?? 0,
              items: input.rewards.items ?? [],
            },
            expiresAt: input.expiresAt,
          });
          return { mailId: sent.mail.id, expiresAt: sent.mail.expiresAt ?? undefined };
        },
      },
      eligibilityProvider: {
        getPlayerContext: async (userId, characterSlot = 1) => {
          if (!repository) return null;
          const [saveRec, accountCreatedAt] = await Promise.all([
            repository.getSave(userId, characterSlot),
            repository.getAccountCreatedAt ? repository.getAccountCreatedAt(userId) : Promise.resolve(null),
          ]);
          const lvl = saveRec?.save.player.level;
          return {
            userId,
            level: typeof lvl === "number" && Number.isFinite(lvl) ? Math.max(1, Math.min(100, Math.floor(lvl))) : 1,
            accountCreatedAt,
          };
        },
      },
    });

  const consumePendingTradeRequestId = (userId: string): string | undefined => {
    const queue = pendingWsTradeRequests.get(userId);
    if (!queue) return undefined;
    const entry = queue.find((item) => !item.consumed);
    if (!entry) return undefined;
    entry.consumed = true;
    return entry.requestId;
  };

  const buildGatewayTradeContext = (session: GatewaySession, connected = true): TradePlayerContext => ({
    userId: session.userId,
    username: session.username,
    isGuest: false,
    serverId: session.serverId,
    mapId: session.mapId,
    instanceId: session.instanceId,
    x: session.player?.x ?? 0,
    y: session.player?.y ?? 0,
    level: session.player?.level ?? 1,
    downed: session.player?.downed === true || (session.player !== null && session.player.hp <= 0),
    inCombat: session.player?.inCombat === true,
    bossActive: session.player?.bossActive === true,
    connected,
    blockedUserIds: new Set(session.blockedUserIds),
    characterSlot: 1,
  });

  const defaultTradeStore: TradeStore =
    options.tradeStore ??
    repository?.getTradeStore?.() ??
    new MemoryTradeStore({
      saveBridge: repositorySaveBridge,
    });

  const tradeService =
    options.tradeService ??
    new TradeService({
      store: defaultTradeStore,
      clock: tradeClock,
      inviteTtlMs: options.tradeInviteTtlMs,
      reconnectGraceMs: tradeReconnectGraceMs,
      presence: {
        getPlayerContext: async (userId) => {
          const livePeer = findGatewayPeerByUserId(userId);
          if (livePeer?.gateway) {
            let level = livePeer.gateway.player?.level;
            if (level === undefined && repository) {
              const saveRec = await repository.getSave(userId, 1);
              level = saveRec?.save.player.level ?? 1;
            }
            return {
              ...buildGatewayTradeContext(livePeer.gateway, true),
              level: level ?? 1,
            };
          }
          const cached = disconnectedTradeContexts.get(userId);
          if (cached) {
            if (tradeClock() <= cached.expiresAt) {
              return { ...cached.ctx, connected: false };
            }
            disconnectedTradeContexts.delete(userId);
          }
          return null;
        },
      },
      onEvent: (event) => {
        if (event.type === "authoritative_save_sync") {
          const peer = findGatewayPeerByUserId(event.userId);
          if (!peer) return;
          const updatedAt = event.sync.updatedAt ?? new Date(tradeClock()).toISOString();
          if (peer.ws.readyState === WebSocket.OPEN) {
            peer.ws.send(
              JSON.stringify({
                op: "save_sync",
                save: event.sync.save,
                version: event.sync.version,
                updatedAt,
                reason: "trade",
                tradeId: event.sync.tradeId,
              } satisfies WsServerToClientMsg)
            );
            if (event.sync.reason !== "trade_settled") {
              peer.ws.send(
                JSON.stringify({
                  op: "trade_save_sync",
                  saveSync: { ...event.sync, updatedAt },
                } satisfies WsServerToClientMsg)
              );
            }
          }
          return;
        }
        if (event.type === "trade_invite") {
          activeTradeUsers.add(event.session.initiator.userId);
          activeTradeUsers.add(event.session.partner.userId);
          const peer = findGatewayPeerByUserId(event.recipientUserId);
          if (peer && peer.ws.readyState === WebSocket.OPEN) {
            peer.ws.send(
              JSON.stringify({
                op: "trade_invite",
                session: event.session,
              } satisfies WsServerToClientMsg)
            );
          }
          return;
        }
        if (event.type === "trade_state") {
          activeTradeUsers.add(event.session.initiator.userId);
          activeTradeUsers.add(event.session.partner.userId);
          for (const targetUserId of event.targetUserIds) {
            const peer = findGatewayPeerByUserId(targetUserId);
            if (!peer || peer.ws.readyState !== WebSocket.OPEN) continue;
            const reqId = consumePendingTradeRequestId(targetUserId);
            peer.ws.send(
              JSON.stringify({
                op: "trade_state",
                ...(reqId ? { requestId: reqId } : {}),
                session: event.session,
              } satisfies WsServerToClientMsg)
            );
          }
          return;
        }
        if (event.type === "trade_completed") {
          activeTradeUsers.delete(event.session.initiator.userId);
          activeTradeUsers.delete(event.session.partner.userId);
          for (const targetUserId of event.targetUserIds) {
            const peer = findGatewayPeerByUserId(targetUserId);
            if (!peer || peer.ws.readyState !== WebSocket.OPEN) continue;
            const reqId = consumePendingTradeRequestId(targetUserId);
            const saveEntry = event.saves.find((s) => s.userId === targetUserId);
            peer.ws.send(
              JSON.stringify({
                op: "trade_completed",
                ...(reqId ? { requestId: reqId } : {}),
                session: event.session,
                ...(saveEntry ? { saveSync: saveEntry.sync } : {}),
              } satisfies WsServerToClientMsg)
            );
          }
          return;
        }
        if (event.type === "trade_cancelled") {
          activeTradeUsers.delete(event.session.initiator.userId);
          activeTradeUsers.delete(event.session.partner.userId);
          for (const targetUserId of event.targetUserIds) {
            const peer = findGatewayPeerByUserId(targetUserId);
            if (!peer || peer.ws.readyState !== WebSocket.OPEN) continue;
            const reqId = consumePendingTradeRequestId(targetUserId);
            const saveEntry = event.saves.find((s) => s.userId === targetUserId);
            peer.ws.send(
              JSON.stringify({
                op: "trade_cancelled",
                ...(reqId ? { requestId: reqId } : {}),
                session: event.session,
                ...(event.reason ? { reason: event.reason } : {}),
                ...(saveEntry ? { saveSync: saveEntry.sync } : {}),
              } satisfies WsServerToClientMsg)
            );
          }
        }
      },
    });

  const resolveTradePartnerUserId = (
    initiatorUserId: string,
    payload: { partnerUserId?: unknown; targetUserId?: unknown; partnerUsername?: unknown }
  ): string | null => {
    if (typeof payload.partnerUserId === "string" && payload.partnerUserId.trim()) {
      return payload.partnerUserId.trim();
    }
    if (typeof payload.targetUserId === "string" && payload.targetUserId.trim()) {
      return payload.targetUserId.trim();
    }
    if (typeof payload.partnerUsername === "string" && payload.partnerUsername.trim()) {
      const targetLower = payload.partnerUsername.trim().toLowerCase();
      const initiatorPeer = findGatewayPeerByUserId(initiatorUserId);
      const match = initiatorPeer?.gateway
        ? gatewayPeerByServerUsername.get(`${initiatorPeer.gateway.serverId}\0${targetLower}`)
        : gatewayPeerByUsername.get(targetLower);
      if (match?.gateway && match.gateway.userId !== initiatorUserId) {
        return match.gateway.userId;
      }
    }
    return null;
  };

  const parseOfferItemsInput = (raw: unknown): TradeOfferItemInput[] | null => {
    if (!Array.isArray(raw)) return null;
    const out: TradeOfferItemInput[] = [];
    for (const item of raw) {
      if (!isRecord(item) || typeof item.uid !== "string" || typeof item.qty !== "number") {
        return null;
      }
      out.push({ uid: item.uid, qty: item.qty });
    }
    return out;
  };

  const guildClock = options.guildClock ?? (() => Date.now());
  const defaultGuildStore: GuildStore =
    options.guildStore ??
    repository?.getGuildStore?.() ??
    new MemoryGuildStore({
      repository: repository ?? undefined,
      now: guildClock,
      resolveUserIdByUsername: async (targetUsername) => {
        const needle = targetUsername.trim().toLowerCase();
        const online = gatewayPeerByUsername.get(needle);
        if (online?.gateway) {
          return { userId: online.gateway.userId, username: online.gateway.username };
        }
        return null;
      },
    });

  const guildChatRouter =
    options.guildChatRouter ??
    new GuildChatRouter({
      bannedWords,
    });

  let refreshOnlinePeerGuildState: (userId: string) => Promise<void> = async () => {};

  const guildService =
    options.guildService ??
    new GuildService({
      store: defaultGuildStore,
      now: guildClock,
    });
  const unsubscribeGuildNotifications = guildService.onNotification((event) => {
    if (event.type === "guild_disbanded") {
      guildChatRouter.clearHistory(event.guildId);
    }
    if (
      event.type === "guild_created" ||
      event.type === "member_joined" ||
      event.type === "member_left" ||
      event.type === "member_kicked" ||
      event.type === "member_role_changed" ||
      event.type === "leader_transferred" ||
      event.type === "guild_disbanded"
    ) {
      const affected = new Set<string>(event.targetUserIds);
      if (event.actorId) affected.add(event.actorId);
      for (const uid of affected) {
        void refreshOnlinePeerGuildState(uid).catch(() => {});
      }
    }
    let rawGuildEvent: string | null = null;
    for (const targetUserId of event.targetUserIds) {
      const peer = findGatewayPeerByUserId(targetUserId);
      if (!peer || peer.ws.readyState !== WebSocket.OPEN) continue;
      rawGuildEvent ??= JSON.stringify({
        op: "guild_event",
        event: {
          type: event.type,
          guildId: event.guildId,
          ...(event.guildName ? { guildName: event.guildName } : {}),
          ...(event.guildTag ? { guildTag: event.guildTag } : {}),
          actorId: event.actorId ?? null,
          summary: event.summary,
          at: event.at,
          ...(event.data ? { data: event.data } : {}),
        },
      } satisfies WsServerToClientMsg);
      peer.ws.send(rawGuildEvent);
    }
  });

  const defaultGuildVaultBackend: GuildVaultAndMissionBackend =
    options.guildVaultBackend ??
    repository?.getGuildVaultMissionStore?.() ??
    new MemoryGuildVaultMissionStore({
      playerRepo: repository ?? undefined,
      levelForXp: (xp) => resolveGuildLevelFromXp(xp).level,
      guildBridge: {
        getGuildDetails: (guildId) => guildService.getGuildDetails(guildId),
        listGuilds: async () =>
          guildService.store instanceof MemoryGuildStore
            ? guildService.store.listAllGuildSummaries()
            : guildService.searchGuilds({ includeFull: true, limit: 100 }),
        syncGuildState: (patch) => {
          if (guildService.store instanceof MemoryGuildStore) {
            guildService.store.syncExternalGuildState(patch);
          }
        },
      },
    });

  const guildMissionService =
    options.guildMissionService ??
    new GuildMissionService(defaultGuildVaultBackend, {
      nowMs: guildClock,
      canClaimRole: (role) => hasGuildPermission(role, "claim_mission"),
      levelForXp: (xp) => resolveGuildLevelFromXp(xp).level,
    });

  const guildVaultService =
    options.guildVaultService ??
    new GuildVaultService(defaultGuildVaultBackend, {
      nowMs: guildClock,
      onContribution: async (ev) => {
        await guildMissionService
          .recordProgress({
            guildId: ev.guildId,
            userId: ev.userId,
            kind: "guild_contribute",
            amount: ev.amount,
            nowMs: ev.nowMs,
          })
          .catch(() => {});
      },
    });

  const formatMissionDto = (guildId: string, rec: GuildMissionProgressRecord) => ({
    id: rec.missionDefId,
    guildId,
    periodType: rec.period,
    period: rec.period,
    periodKey: rec.periodKey,
    missionDefId: rec.missionDefId,
    title: rec.title,
    description: rec.description,
    kind: rec.kind,
    progress: rec.progress,
    target: rec.target,
    xpReward: rec.rewardGuildXp,
    goldReward: rec.rewardGuildGold,
    rewardGuildXp: rec.rewardGuildXp,
    rewardGuildGold: rec.rewardGuildGold,
    rewardMemberContribution: rec.rewardMemberContribution,
    completed: rec.completed,
    claimed: rec.claimed,
    completedAt: rec.completedAt,
    claimedAt: rec.claimedAt,
    claimedByUserId: rec.claimedByUserId,
  });

  const formatVaultSnapshotDto = (snap: ServerGuildVaultSnapshot) => ({
    guildId: snap.guildId,
    capacity: snap.vaultCapacity,
    vaultCapacity: snap.vaultCapacity,
    goldTreasury: snap.goldTreasury,
    items: snap.items.map((entry) => ({
      id: entry.item.uid,
      guildId: snap.guildId,
      item: entry.item,
      depositedBy: entry.depositedBy || null,
      depositedByUsername: entry.depositedByName ?? null,
      depositedAt: entry.depositedAt,
      updatedAt: entry.updatedAt,
    })),
    logs: snap.logs.map((log) => ({
      id: log.id,
      guildId: snap.guildId,
      actorId: log.actorId || null,
      actorUsername: log.actorName || null,
      actorName: log.actorName,
      action: log.action,
      itemUid: log.itemUid ?? null,
      itemDefId: log.itemDefId ?? null,
      itemQty: log.qty ?? null,
      qty: log.qty ?? null,
      goldAmount: log.goldAmount ?? null,
      createdAt: log.createdAt,
    })),
    myDailyQuota: {
      itemsUsed: snap.quota.usedItems,
      itemsLimit: snap.quota.limits.maxItems,
      goldUsed: snap.quota.usedGold,
      goldLimit: snap.quota.limits.maxGold,
      resetDate: snap.quota.withdrawResetDate,
    },
    quota: snap.quota,
  });

  const withUserLootLock = <T>(userId: string, task: () => Promise<T>): Promise<T> => {
    const prev = lootUserLocks.get(userId) ?? Promise.resolve();
    const next = prev.then(task);
    const tracked = next
      .then(
        () => undefined,
        () => undefined
      )
      .finally(() => {
        if (lootUserLocks.get(userId) === tracked) lootUserLocks.delete(userId);
      });
    lootUserLocks.set(userId, tracked);
    return next;
  };
  const lootRepositoryAvailable = () =>
    Boolean(repository?.getLootPityState && repository.commitLootRoll);
  const executeServerLootRollForUser = async (params: {
    userId: string;
    characterSlot: number;
    idempotencyKey: string;
    mapId: MapId;
    sourceKind: LootSourceKind;
    sourceId: string;
    playerLevel: number;
    luck: number;
    classId?: ClassId;
    alreadyCleared: boolean;
    restoredBiome: boolean;
  }): Promise<LootRollResult> => {
    if (!repository?.getLootPityState || !repository.commitLootRoll) {
      throw new PlayerDataError("Dịch vụ loot máy chủ chưa được cấu hình.", 503);
    }
    const mapDef = MAP_CATALOG[params.mapId];
    if (!mapDef || mapDef.safeZone) {
      throw new PlayerDataError("Bản đồ an toàn không có nguồn rơi loot.", 400);
    }
    if (params.playerLevel < mapDef.minLevel) {
      throw new PlayerDataError(`Cần cấp ${mapDef.minLevel} để nhận loot tại ${mapDef.name}.`, 403);
    }
    const table = getMapSourceLootTable(params.mapId, params.sourceKind, params.sourceId);
    if (!table) {
      throw new PlayerDataError("Nguồn rơi loot không tồn tại trên bản đồ này.", 400);
    }
    const requestHash = createHash("sha256")
      .update(
        JSON.stringify({
          slot: params.characterSlot,
          mapId: params.mapId,
          sourceKind: params.sourceKind,
          sourceId: params.sourceId,
          playerLevel: params.playerLevel,
          luck: params.luck,
          classId: params.classId ?? null,
          alreadyCleared: params.alreadyCleared,
          restoredBiome: params.restoredBiome,
        })
      )
      .digest("hex");

    return withUserLootLock(params.userId, async () => {
      const cached = await repository.getLootRollByIdempotency?.(
        params.userId,
        params.idempotencyKey,
        requestHash
      );
      if (cached) return cached;

      const currentPity = await repository.getLootPityState!(params.userId, params.characterSlot);
      const outcome = rollMapSourceLoot(
        {
          mapId: params.mapId,
          sourceKind: params.sourceKind,
          sourceId: params.sourceId,
          playerLevel: params.playerLevel,
          luck: params.luck,
          classId: params.classId,
          alreadyCleared: params.alreadyCleared,
          restoredBiome: params.restoredBiome,
          pityCounters: currentPity.pityCounters,
        },
        cryptoRandomFloat
      );
      if (outcome.blockedReason) {
        throw new PlayerDataError("Điều kiện nhận loot chưa thỏa mãn.", 403);
      }
      const committed = await repository.commitLootRoll!({
        userId: params.userId,
        characterSlot: params.characterSlot,
        idempotencyKey: params.idempotencyKey,
        requestHash,
        mapId: params.mapId,
        sourceKind: params.sourceKind,
        sourceId: params.sourceId,
        nextPityCounters: outcome.pityCounters,
        drops: outcome.drops,
        goldBonus: outcome.goldBonus,
        luck: params.luck,
      });
      if (
        params.sourceKind === "enemy" ||
        params.sourceKind === "boss" ||
        params.sourceKind === "mine"
      ) {
        await (async () => {
          const eventActions: Promise<unknown>[] = [];
          if (params.sourceKind === "enemy") {
            eventActions.push(
              eventService.recordRealAction(params.userId, "kill_enemies", 1, {
                source: "loot_roll",
                mapId: params.mapId,
                encounterId: committed.rollId,
              })
            );
          } else if (params.sourceKind === "boss") {
            eventActions.push(
              eventService.recordRealAction(params.userId, "defeat_boss", 1, {
                source: "loot_roll",
                mapId: params.mapId,
                encounterId: `${committed.rollId}:boss`,
              }),
              eventService.recordRealAction(params.userId, "kill_enemies", 1, {
                source: "loot_roll",
                mapId: params.mapId,
                encounterId: `${committed.rollId}:kill`,
              })
            );
          } else if (params.sourceKind === "mine") {
            eventActions.push(
              eventService.recordRealAction(params.userId, "mine_resources", 1, {
                source: "loot_roll",
                mapId: params.mapId,
                encounterId: committed.rollId,
              })
            );
          }
          await Promise.allSettled(eventActions);

          const pg = await guildService.getPlayerGuild(params.userId);
          if (!pg) return;
          if (params.sourceKind === "enemy") {
            await guildMissionService.recordProgress({
              guildId: pg.guild.id,
              userId: params.userId,
              kind: "kill_enemies",
              amount: 1,
              sourceEventId: committed.rollId,
            });
          } else if (params.sourceKind === "boss") {
            await guildMissionService.recordProgress({
              guildId: pg.guild.id,
              userId: params.userId,
              kind: "defeat_boss",
              amount: 1,
              sourceEventId: `${committed.rollId}:boss`,
            });
            await guildMissionService.recordProgress({
              guildId: pg.guild.id,
              userId: params.userId,
              kind: "kill_enemies",
              amount: 1,
              sourceEventId: `${committed.rollId}:kill`,
            });
          } else if (params.sourceKind === "mine") {
            await guildMissionService.recordProgress({
              guildId: pg.guild.id,
              userId: params.userId,
              kind: "mine_resources",
              amount: 1,
              sourceEventId: committed.rollId,
            });
          }
        })().catch(() => {});
      }
      return committed;
    });
  };

  const clientIp = (req: http.IncomingMessage): string => {
    if (trustProxy) {
      const fwd = req.headers["x-forwarded-for"];
      if (typeof fwd === "string" && fwd.trim()) return fwd.split(",")[0].trim().slice(0, 64);
    }
    return req.socket.remoteAddress ?? "unknown";
  };

  const runtimeBridge: ServerRuntimeBridge = {
    startedAt,
    version,
    getOnlineGatewayUsers: () =>
      Array.from(gatewayPeers).flatMap((peer) =>
        peer.gateway
          ? [{
              userId: peer.gateway.userId,
              username: peer.gateway.username,
              serverId: peer.gateway.serverId,
              mapId: peer.gateway.mapId,
              instanceId: peer.gateway.instanceId,
            }]
          : []
      ),
    getActiveCoopRoomCount: () => rooms.size,
    getWsConnectionCount: () => wssRef?.clients.size ?? 0,
    notifyUserMail: (userId, notification) => {
      const peer = findGatewayPeerByUserId(userId);
      if (!peer || peer.ws.readyState !== WebSocket.OPEN) return false;
      const raw = JSON.stringify({ op: "gateway_mail_notify", notification } satisfies WsServerToClientMsg);
      sendRaw(peer.ws, raw);
      return true;
    },
    kickOnlineUser: (userId, reason) => {
      const peer = findGatewayPeerByUserId(userId);
      if (!peer) return 0;
      if (peer.ws.readyState === WebSocket.OPEN) {
        sendTo(peer.ws, { op: "gateway_kicked", reason });
        peer.ws.close(4003, reason.slice(0, 120));
      }
      leaveGatewayRef?.(peer);
      return 1;
    },
    applyLiveMute: (userId, expiresAt) => {
      const peer = findGatewayPeerByUserId(userId);
      if (peer?.gateway) peer.gateway.mutedUntil = expiresAt;
    },
  };

  const management = repository
    ? new GameManagementService(repository, runtimeBridge, {
        bootstrapAdminIds: options.bootstrapAdminIds,
        bootstrapModeratorIds: options.bootstrapModeratorIds,
      })
    : undefined;
  const adminOAuth = repository
    ? new SuperAdminOAuthService(repository, options.adminOAuth)
    : undefined;

  const respond = (res: http.ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(body));
  };
  const serverOriginFrom = (req: http.IncomingMessage): string => {
    const protoHeader = trustProxy ? req.headers["x-forwarded-proto"] : undefined;
    const proto =
      typeof protoHeader === "string" && protoHeader.trim()
        ? protoHeader.split(",")[0].trim()
        : (req.socket as typeof req.socket & { encrypted?: boolean }).encrypted
          ? "https"
          : "http";
    const hostHeader = (trustProxy ? req.headers["x-forwarded-host"] : undefined) ?? req.headers.host ?? "localhost";
    const host = String(Array.isArray(hostHeader) ? hostHeader[0] : hostHeader).split(",")[0].trim();
    return `${proto}://${host}`;
  };
  const resolveSafeAdminRedirect = (rawRedirect: string | null, serverOrigin: string): string => {
    const fallbackOrigin = Array.from(allowedOrigins)[0] ?? serverOrigin;
    const fallback = `${fallbackOrigin.replace(/\/$/, "")}/admin.html`;
    if (!rawRedirect) return fallback;
    try {
      const parsed = new URL(rawRedirect);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return fallback;
      if (isOriginAllowed(parsed.origin) || parsed.origin === serverOrigin) {
        parsed.hash = "";
        return parsed.toString();
      }
      return fallback;
    } catch {
      return fallback;
    }
  };
  const resolveOnboardingUser = (
    token: string | null
  ): { userId: string; username: string } | null => {
    if (!token || !repository) return null;
    const onboarding = onboardingAuth.verifyAccessToken(token);
    if (!onboarding || onboarding.kind !== "user") return null;
    if (repository instanceof InMemoryPlayerDataRepository) {
      const existing = repository.profiles.get(onboarding.accountId);
      if (!existing) {
        repository.seedUser(onboarding.accountId, onboarding.username, "player");
      } else if (existing.username !== onboarding.username) {
        existing.username = onboarding.username;
      }
    }
    return { userId: onboarding.accountId, username: onboarding.username };
  };
  const playerContext = async (req: http.IncomingMessage) => {
    const token = bearerToken(req);
    if (!token || !repository) return null;
    if (accountVerifier) {
      const userId = await accountVerifier.getUserId(token);
      if (userId) {
        const username = await repository.getUsername(userId);
        return username ? { userId, username } : null;
      }
    }
    const onboarding = resolveOnboardingUser(token);
    if (onboarding) {
      const username = await repository.getUsername(onboarding.userId);
      return username ? { userId: onboarding.userId, username } : null;
    }
    return null;
  };
  type ResolvedAdminAuth =
    | { status: "ok"; admin: AdminMeResponse; actor: AdminActor; sessionId?: string }
    | { status: "unauthenticated" }
    | { status: "forbidden"; error: string }
    | {
        status: "username_confirmation_required";
        providerUserId: number;
        expectedLogin: string;
        actualLogin: string;
        displayName: string;
      };
  const resolveAdminAuth = async (req: http.IncomingMessage): Promise<ResolvedAdminAuth> => {
    const token = bearerToken(req);
    if (!token || !repository || !management) return { status: "unauthenticated" };
    const ip = clientIp(req);

    // 1. Primary path: Independent OAuth2 Super Admin session token (pxadm_...)
    if (token.startsWith(ADMIN_SESSION_TOKEN_PREFIX)) {
      if (!adminOAuth) return { status: "unauthenticated" };
      const verified = await adminOAuth.authenticateSessionToken(token);
      if (!verified) return { status: "unauthenticated" };
      return {
        status: "ok",
        admin: verified.admin,
        actor: {
          userId: null,
          username: `${verified.admin.providerLogin} (${verified.admin.displayName ?? verified.admin.username})`,
          role: "super_admin",
          ip,
          providerUserId: verified.admin.providerUserId,
        },
        sessionId: verified.session.id,
      };
    }

    // 2. Secondary path: Supabase OAuth2 provider identity (strictly checked against numeric ID whitelist)
    if (accountVerifier?.getVerifiedOAuthIdentity) {
      const oauthId = await accountVerifier.getVerifiedOAuthIdentity(token);
      if (oauthId) {
        const boundLogin = await repository.getConfirmedSuperAdminLogin?.(oauthId.providerUserId);
        const check = verifySuperAdminIdentity(
          { id: oauthId.providerUserId, login: oauthId.providerLogin },
          boundLogin
        );
        if (check.status === "authorized") {
          const admin: AdminMeResponse = {
            id: oauthId.supabaseUserId,
            username: oauthId.providerLogin,
            displayName: check.entry.name,
            providerUserId: check.entry.providerUserId,
            providerLogin: oauthId.providerLogin,
            authProvider: "supabase_oauth",
            role: "super_admin",
            permissions: ROLE_PERMISSIONS.super_admin,
          };
          return {
            status: "ok",
            admin,
            actor: {
              userId: oauthId.supabaseUserId,
              username: `${oauthId.providerLogin} (${check.entry.name})`,
              role: "super_admin",
              ip,
              providerUserId: check.entry.providerUserId,
            },
          };
        }
        if (check.status === "needs_username_confirmation") {
          return {
            status: "username_confirmation_required",
            providerUserId: check.entry.providerUserId,
            expectedLogin: check.entry.expectedLogin,
            actualLogin: oauthId.providerLogin,
            displayName: check.entry.name,
          };
        }
        await repository.recordAdminAuditLog?.({
          actorUserId: oauthId.supabaseUserId,
          actorUsername: `${oauthId.providerLogin} (#${oauthId.providerUserId})`,
          actorRole: "player",
          action: "admin_oauth_login_denied",
          targetType: "admin_auth",
          targetId: String(oauthId.providerUserId),
          details: { providerUserId: oauthId.providerUserId, providerLogin: oauthId.providerLogin, reason: check.reason },
          ipAddress: ip,
        });
        return { status: "forbidden", error: check.reason };
      }
    }

    // 3. Fallback path: Supabase Staff account (Moderator / DB-assigned Admin)
    const context = await playerContext(req);
    if (!context) return { status: "unauthenticated" };
    const activeBan = await repository.getActiveBan?.(context.userId);
    if (activeBan) {
      return { status: "forbidden", error: "Tài khoản quản trị đang bị khóa." };
    }
    const role = await management.resolveStaffRole(context.userId);
    if (role === "player") {
      return { status: "forbidden", error: "Tài khoản của bạn không có quyền Admin hoặc Moderator." };
    }
    return {
      status: "ok",
      admin: {
        id: context.userId,
        username: context.username,
        authProvider: "supabase_role",
        role,
        permissions: ROLE_PERMISSIONS[role],
      },
      actor: {
        userId: context.userId,
        username: context.username,
        role,
        ip,
      },
    };
  };
  const cleanupToken = options.maintenanceToken ?? process.env.MAINTENANCE_TOKEN ?? "";
  const hasMaintenanceAccess = (req: http.IncomingMessage): boolean => {
    const supplied = bearerToken(req);
    if (!cleanupToken || !supplied) return false;
    const expectedBuffer = Buffer.from(cleanupToken);
    const suppliedBuffer = Buffer.from(supplied);
    return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
  };
  const socialRepositoryAvailable = () =>
    Boolean(
      repository?.getSocialData &&
      repository.setSocialRelationship &&
      repository.createChatReport &&
      repository.getActiveChatMute &&
      repository.setChatMute
    );
  const socialResponse = (contacts: SocialContact[]) =>
    contacts.map((contact) => ({
      ...contact,
      online: Boolean(findGatewayPeerByUserId(contact.userId)),
    }));

  const handleHttp = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    const origin = req.headers.origin;
    const originAllowed = isOriginAllowed(typeof origin === "string" ? origin : undefined);
    const requestUrl = new URL(req.url ?? "/", "http://localhost");
    const path = requestUrl.pathname;
    const isApiRequest = path.startsWith("/api/");

    if (typeof origin === "string" && originAllowed) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS" && isApiRequest) {
      if (!originAllowed) {
        respond(res, 403, { error: "Origin is not allowed." });
        return;
      }
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key, X-Session-Lease, apikey");
      res.writeHead(204).end();
      return;
    }
    if (isApiRequest && !originAllowed) {
      respond(res, 403, { error: "Origin is not allowed." });
      return;
    }
    if (isApiRequest) {
      const ipCheck = ipApiLimiter.consume(clientIp(req));
      if (!ipCheck.allowed) {
        res.setHeader("Retry-After", String(ipCheck.retryAfterSec));
        respond(res, 429, { error: "Quá nhiều yêu cầu từ địa chỉ này. Vui lòng thử lại sau." });
        return;
      }
    }

    const secureRequest =
      Boolean((req.socket as typeof req.socket & { encrypted?: boolean }).encrypted) ||
      (trustProxy && req.headers["x-forwarded-proto"] === "https") ||
      isLoopbackAddress(req.socket.remoteAddress);
    if (path === "/healthz" || path === "/health" || path === "/" || (req.method === "GET" && path === "/api/health")) {
      respond(res, 200, { service: "pixtel-game-server", status: "ok", version });
      return;
    }
    if (path === "/status") {
      let onlinePlayers = 0;
      for (const room of rooms.values()) onlinePlayers += room.members.size;
      onlinePlayers += gatewayPeers.size;
      respond(res, 200, {
        service: "pixtel-game-server",
        status: "ok",
        version,
        activeRooms: rooms.size,
        onlinePlayers,
      });
      return;
    }
    if (req.method === "GET" && (path === "/api/servers" || path === "/api/v1/servers")) {
      const servers: GameServerSummary[] = GAME_SERVERS.map((server) => {
        const onlinePlayers = gatewayPeersByServer.get(server.id)?.size ?? 0;
        return {
          id: server.id,
          name: server.name,
          capacity: server.capacity,
          onlinePlayers,
          status: server.maintenance
            ? "maintenance"
            : onlinePlayers >= server.capacity
              ? "full"
              : onlinePlayers >= server.capacity * 0.75
                ? "busy"
                : "available",
        };
      });
      respond(res, 200, { protocolVersion: WS_PROTOCOL_VERSION, servers });
      return;
    }
    if (req.method === "GET" && path === "/api/items/overrides") {
      const nowMs = Date.now();
      if (publicItemOverridesCache && nowMs < publicItemOverridesCache.expiresAt) {
        respond(res, 200, { overrides: publicItemOverridesCache.overrides });
        return;
      }
      let overrides: ItemCatalogOverride[] = [];
      if (repository?.listItemOverrides) {
        try {
          overrides = await repository.listItemOverrides();
          publicItemOverridesCache = {
            expiresAt: Date.now() + PUBLIC_ITEM_OVERRIDES_CACHE_TTL_MS,
            overrides,
          };
        } catch (error) {
          console.warn("Could not load public item overrides:", error);
          overrides = [];
        }
      }
      respond(res, 200, { overrides });
      return;
    }
    if (!isApiRequest) {
      res.writeHead(404).end("Not found");
      return;
    }
    if (!originAllowed) {
      respond(res, 403, { error: "Origin is not allowed." });
      return;
    }
    if (!secureRequest) {
      respond(res, 426, { error: "Tài khoản chỉ được sử dụng qua HTTPS." });
      return;
    }
    if (
      await handleOnboardingHttpRequest({
        req,
        res,
        path,
        searchParams: requestUrl.searchParams,
        clientIp,
        bearerToken,
        readBody: readRequestBody,
        respond,
        service: onboardingAuth,
      })
    ) {
      return;
    }
    const isAdminRoute = path === "/api/admin" || path.startsWith("/api/admin/");
    if (!repository || (!accountVerifier && !isAdminRoute)) {
      if (req.method === "POST" && path === "/api/internal/maintenance/cleanup") {
        if (!repository || !cleanupToken) {
          respond(res, 503, { error: "Endpoint dọn dữ liệu chưa được cấu hình." });
          return;
        }
        if (!hasMaintenanceAccess(req)) {
          respond(res, 401, { error: "Không có quyền chạy bảo trì." });
          return;
        }
        try {
          const baseRemoved = await repository.cleanupExpiredIdempotencyKeys();
          const mailboxRemoved =
            options.mailboxStore || !repository.getMailboxStore
              ? ((await defaultMailboxStore.cleanupExpiredIdempotencyKeys?.()) ?? 0)
              : 0;
          respond(res, 200, { removed: baseRemoved + mailboxRemoved });
        } catch (error) {
          console.error("Save idempotency cleanup failed:", error);
          respond(res, 503, { error: "Không thể hoàn tất dọn dữ liệu." });
        }
        return;
      }
      respond(res, 503, { error: "Dịch vụ tài khoản chưa được cấu hình Supabase." });
      return;
    }

    try {
      const reqIp = clientIp(req);
      if (req.method === "POST" && path === "/api/auth/precheck") {
        const preLimit = precheckIpLimiter.consume(reqIp);
        if (!preLimit.allowed) {
          res.setHeader("Retry-After", String(preLimit.retryAfterSec));
          respond(res, 429, {
            error: `Bạn đang kiểm tra đăng ký quá nhanh. Vui lòng thử lại sau ${preLimit.retryAfterSec} giây.`,
            code: "RATE_LIMITED",
          });
          return;
        }
        const body: unknown = await readRequestBody(req, 1_024);
        const username = isRecord(body) && typeof body.username === "string" ? body.username.trim() : "";
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
          respond(res, 200, {
            available: false,
            reason: "Tên hiển thị phải dài 3–20 ký tự, chỉ gồm chữ cái, số hoặc dấu gạch dưới _.",
          });
          return;
        }
        if (isProfanePlayerName(username)) {
          respond(res, 200, {
            available: false,
            reason: "Tên người chơi chứa từ ngữ không phù hợp. Hãy chọn tên lịch sự hơn.",
          });
          return;
        }
        if (repository.isUsernameAvailable) {
          const available = await repository.isUsernameAvailable(username);
          if (!available) {
            respond(res, 200, {
              available: false,
              reason: "Tên người chơi này đã có người sử dụng. Vui lòng chọn tên khác.",
            });
            return;
          }
        }
        respond(res, 200, { available: true });
        return;
      }
      if (req.method === "POST" && path === "/api/auth/register") {
        if (!repository.registerAccount) {
          respond(res, 503, { error: "Đăng ký qua máy chủ chưa được cấu hình." });
          return;
        }
        const preLimit = precheckIpLimiter.consume(reqIp);
        if (!preLimit.allowed) {
          res.setHeader("Retry-After", String(preLimit.retryAfterSec));
          respond(res, 429, {
            error: `Bạn thao tác đăng ký quá nhanh. Vui lòng thử lại sau ${preLimit.retryAfterSec} giây.`,
            code: "RATE_LIMITED",
          });
          return;
        }
        const body: unknown = await readRequestBody(req, 2_048);
        const email = isRecord(body) && typeof body.email === "string" ? body.email.trim() : "";
        const username = isRecord(body) && typeof body.username === "string" ? body.username.trim() : "";
        const password = isRecord(body) && typeof body.password === "string" ? body.password : "";
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
          respond(res, 400, { error: "Tên tài khoản phải dài 3–20 ký tự, chỉ gồm chữ cái, số hoặc _." });
          return;
        }
        if (isProfanePlayerName(username)) {
          respond(res, 400, { error: "Tên tài khoản chứa từ ngữ không phù hợp. Hãy chọn tên lịch sự hơn." });
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          respond(res, 400, { error: "Email là bắt buộc (dùng để lấy lại mật khẩu). Vui lòng nhập email hợp lệ." });
          return;
        }
        if (password.length < 10 || password.length > 128) {
          respond(res, 400, { error: "Mật khẩu phải dài 10–128 ký tự." });
          return;
        }
        const created = await repository.registerAccount(email, username, password);
        const leaseId = randomUUID();
        setActiveAccountSession(created.userId, { leaseId, claimedAt: Date.now(), gatewayPeer: null });
        const role = (await management?.resolveStaffRole(created.userId)) ?? "player";
        respond(res, 201, {
          session: created.session,
          account: {
            id: created.userId,
            username: created.username,
            ...(role !== "player" ? { role } : {}),
            sessionLeaseId: leaseId,
          },
        });
        return;
      }
      if (req.method === "POST" && path === "/api/auth/login") {
        if (!repository.signInWithUsernameOrEmail) {
          respond(res, 503, { error: "Đăng nhập qua máy chủ chưa được cấu hình." });
          return;
        }
        const body: unknown = await readRequestBody(req, 2_048);
        const identifier = isRecord(body)
          ? typeof body.identifier === "string"
            ? body.identifier.trim()
            : typeof body.email === "string"
              ? body.email.trim()
              : ""
          : "";
        const password = isRecord(body) && typeof body.password === "string" ? body.password : "";
        if (!identifier || !password) {
          respond(res, 400, { error: "Vui lòng nhập tên người chơi/email và mật khẩu." });
          return;
        }
        const signed = await repository.signInWithUsernameOrEmail(identifier, password);
        if (!signed) {
          const failLimit = authFailedIpLimiter.consume(reqIp);
          if (!failLimit.allowed) {
            res.setHeader("Retry-After", String(failLimit.retryAfterSec));
            respond(res, 429, {
              error: `Bạn thử đăng nhập quá nhiều lần. Vui lòng thử lại sau ${failLimit.retryAfterSec} giây.`,
              code: "RATE_LIMITED",
            });
            return;
          }
          respond(res, 401, { error: "Tên người chơi, email hoặc mật khẩu chưa đúng." });
          return;
        }
        const activeBan = await repository.getActiveBan?.(signed.userId);
        if (activeBan) {
          respond(res, 403, {
            error: activeBan.expiresAt
              ? `Tài khoản đang bị tạm khóa tới ${activeBan.expiresAt}: ${activeBan.reason}`
              : `Tài khoản đã bị khóa vĩnh viễn: ${activeBan.reason}`,
          });
          return;
        }
        const previous = activeAccountSessions.get(signed.userId);
        if (previous?.gatewayPeer) {
          kickGatewayPeerRef?.(previous.gatewayPeer, "Tài khoản vừa đăng nhập ở một cửa sổ hoặc thiết bị khác.");
        }
        const existingPeer = findGatewayPeerByUserId(signed.userId);
        if (existingPeer) {
          kickGatewayPeerRef?.(existingPeer, "Tài khoản vừa đăng nhập ở một cửa sổ hoặc thiết bị khác.");
        }
        const leaseId = randomUUID();
        setActiveAccountSession(signed.userId, { leaseId, claimedAt: Date.now(), gatewayPeer: null });
        const role = (await management?.resolveStaffRole(signed.userId)) ?? "player";
        respond(res, 200, {
          session: signed.session,
          account: {
            id: signed.userId,
            username: signed.username,
            ...(role !== "player" ? { role } : {}),
            sessionLeaseId: leaseId,
          },
        });
        return;
      }
      if (req.method === "POST" && path === "/api/auth/forgot-password") {
        const body: unknown = await readRequestBody(req, 2_048);
        const identifier = isRecord(body)
          ? typeof body.identifier === "string"
            ? body.identifier.trim()
            : typeof body.email === "string"
              ? body.email.trim()
              : ""
          : "";
        const rawRedirect = isRecord(body) && typeof body.redirectTo === "string" ? body.redirectTo.trim() : "";
        let safeRedirect = (process.env.PUBLIC_SITE_URL ?? "https://pixtel.pages.dev/").trim() || "https://pixtel.pages.dev/";
        try {
          const parsed = new URL(rawRedirect);
          if (isOriginAllowed(parsed.origin)) safeRedirect = parsed.toString();
        } catch {
          // Keep safe default redirect.
        }
        if (!identifier) {
          respond(res, 400, { error: "Vui lòng nhập email hoặc tên người chơi đã đăng ký." });
          return;
        }
        if (repository.requestPasswordResetByIdentifier) {
          await repository.requestPasswordResetByIdentifier(identifier, safeRedirect);
        }
        respond(res, 200, { ok: true });
        return;
      }
      if (req.method === "POST" && path === "/api/internal/maintenance/cleanup") {
        if (!hasMaintenanceAccess(req)) {
          respond(res, 401, { error: "Không có quyền chạy bảo trì." });
          return;
        }
        const baseRemoved = await repository.cleanupExpiredIdempotencyKeys();
        const mailboxRemoved =
          options.mailboxStore || !repository.getMailboxStore
            ? ((await defaultMailboxStore.cleanupExpiredIdempotencyKeys?.()) ?? 0)
            : 0;
        const removedMails = (await repository.cleanupExpiredMailboxMessages?.()) ?? 0;
        const removedAdminSessions = (await repository.cleanupExpiredAdminSessions?.()) ?? 0;
        respond(res, 200, { removed: baseRemoved + mailboxRemoved, removedMails, removedAdminSessions });
        return;
      }
      if (path === "/api/internal/events" || path.startsWith("/api/internal/events/")) {
        if (!hasMaintenanceAccess(req)) {
          respond(res, 401, { error: "Không có quyền quản trị sự kiện." });
          return;
        }
        const logsLimitRaw = Number(requestUrl.searchParams.get("limit") ?? 100);
        const logsLimit = Number.isInteger(logsLimitRaw) ? Math.max(1, Math.min(500, logsLimitRaw)) : 100;
        if (req.method === "GET" && path === "/api/internal/events") {
          const events = await eventService.listAllEventsAdmin();
          respond(res, 200, { events });
          return;
        }
        if (req.method === "POST" && path === "/api/internal/events") {
          const body = await readRequestBody(req, 128_000);
          const event = await eventService.upsertEventFromJson(body);
          respond(res, 200, { event });
          return;
        }
        if (req.method === "GET" && path === "/api/internal/events/logs") {
          const eventId = requestUrl.searchParams.get("eventId") ?? undefined;
          const logs = await eventService.getEventLogsAdmin(eventId || undefined, logsLimit);
          respond(res, 200, { logs });
          return;
        }
        const adminEventMatch = /^\/api\/internal\/events\/([^/]+)\/(toggle|logs)$/.exec(path);
        if (adminEventMatch) {
          const eventId = decodeURIComponent(adminEventMatch[1]!);
          if (req.method === "POST" && adminEventMatch[2] === "toggle") {
            const body = await readRequestBody(req, 1_024);
            const enabled = isRecord(body) ? body.enabled : undefined;
            const event = await eventService.toggleEvent(eventId, enabled as boolean);
            respond(res, 200, { event });
            return;
          }
          if (req.method === "GET" && adminEventMatch[2] === "logs") {
            const logs = await eventService.getEventLogsAdmin(eventId, logsLimit);
            respond(res, 200, { logs });
            return;
          }
        }
        respond(res, 404, { error: "Not found." });
        return;
      }
      if (path === "/api/internal/giftcodes" || path.startsWith("/api/internal/giftcodes/")) {
        if (!hasMaintenanceAccess(req)) {
          respond(res, 401, { error: "Không có quyền quản trị Gift Code." });
          return;
        }
        const qp = requestUrl.searchParams;
        const parseIntParam = (key: string, fallback: number, max: number) => {
          const raw = Number(qp.get(key) ?? fallback);
          return Number.isInteger(raw) ? Math.max(0, Math.min(max, raw)) : fallback;
        };
        const disabledParam = qp.get("disabled");
        const listFilter = {
          ...(qp.get("campaign") ? { campaign: qp.get("campaign")! } : {}),
          ...(disabledParam === "true" || disabledParam === "false" ? { disabled: disabledParam === "true" } : {}),
          limit: Math.max(1, parseIntParam("limit", 200, 1_000)),
          offset: parseIntParam("offset", 0, 1_000_000),
        };
        if (req.method === "GET" && path === "/api/internal/giftcodes") {
          const codes = await giftCodeService.listCodes(listFilter);
          respond(res, 200, { codes });
          return;
        }
        if (req.method === "POST" && path === "/api/internal/giftcodes") {
          const body = await readRequestBody(req, 16_384);
          if (!isRecord(body)) {
            respond(res, 400, { error: "Payload Gift Code không hợp lệ.", errorCode: "GIFT_CODE_INVALID_INPUT" });
            return;
          }
          const created = await giftCodeService.createCode(body as unknown as Parameters<GiftCodeService["createCode"]>[0]);
          respond(res, 201, created);
          return;
        }
        if (req.method === "POST" && path === "/api/internal/giftcodes/bulk") {
          const body = await readRequestBody(req, 16_384);
          if (!isRecord(body)) {
            respond(res, 400, { error: "Payload tạo hàng loạt không hợp lệ.", errorCode: "GIFT_CODE_INVALID_INPUT" });
            return;
          }
          const bulk = await giftCodeService.bulkCreateCodes(
            body as unknown as Parameters<GiftCodeService["bulkCreateCodes"]>[0]
          );
          respond(res, 201, bulk);
          return;
        }
        if (
          req.method === "GET" &&
          (path === "/api/internal/giftcodes/export" || path === "/api/internal/giftcodes/export.csv")
        ) {
          const csv = await giftCodeService.exportCodesCsv({ ...listFilter, limit: 1_000, offset: 0 });
          res.writeHead(200, {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="giftcodes.csv"',
            "Cache-Control": "no-store",
          });
          res.end(csv);
          return;
        }
        if (
          req.method === "GET" &&
          (path === "/api/internal/giftcodes/logs" || path === "/api/internal/giftcodes/history")
        ) {
          const history = await giftCodeService.getRedemptionHistory({
            ...(qp.get("code") ? { code: qp.get("code")!.trim().toUpperCase() } : {}),
            ...(qp.get("userId") ? { userId: qp.get("userId")! } : {}),
            ...(qp.get("outcome") ? { outcome: qp.get("outcome") as never } : {}),
            limit: Math.max(1, parseIntParam("limit", 100, 1_000)),
            offset: parseIntParam("offset", 0, 1_000_000),
          });
          respond(res, 200, history);
          return;
        }
        const disableMatch = /^\/api\/internal\/giftcodes\/([^/]+)\/disable$/.exec(path);
        if (req.method === "POST" && disableMatch) {
          const body = await readOptionalJsonBody(req, 1_024);
          const disabled = isRecord(body) && typeof body.disabled === "boolean" ? body.disabled : true;
          const updated = await giftCodeService.disableCode(decodeURIComponent(disableMatch[1]!), disabled);
          respond(res, 200, updated);
          return;
        }
        respond(res, 404, { error: "Not found." });
        return;
      }
      if (req.method === "POST" && path === "/api/internal/mailbox/deliver") {
        if (!hasMaintenanceAccess(req)) {
          respond(res, 401, { error: "Không có quyền gửi thư hệ thống." });
          return;
        }
        if (!management) {
          respond(res, 503, { error: "Hệ thống Hòm Thư chưa sẵn sàng." });
          return;
        }
        const body: unknown = await readRequestBody(req, 16_384);
        if (!isRecord(body)) {
          respond(res, 400, { error: "Payload gửi thư không hợp lệ." });
          return;
        }
        let recipientUserId = typeof body.recipientUserId === "string" ? body.recipientUserId.trim() : "";
        if (!recipientUserId && typeof body.recipientUsername === "string" && body.recipientUsername.trim()) {
          const contact = await repository.findUserIdByUsername?.(body.recipientUsername.trim());
          if (!contact) {
            respond(res, 404, { error: "Không tìm thấy người chơi nhận thư." });
            return;
          }
          recipientUserId = contact.userId;
        }
        if (!recipientUserId) {
          respond(res, 400, { error: "Cần cung cấp recipientUserId hoặc recipientUsername." });
          return;
        }
        const delivered = await management.deliverMailToPlayer({
          recipientUserId,
          senderName: typeof body.senderName === "string" ? body.senderName : "Hệ Thống PIXTEL",
          mailType: (typeof body.mailType === "string" ? body.mailType : "system") as "system",
          subject: typeof body.subject === "string" ? body.subject : "",
          body: typeof body.body === "string" ? body.body : "",
          attachments: body.attachments,
          sourceType: typeof body.sourceType === "string" ? body.sourceType : "system",
          sourceRef: typeof body.sourceRef === "string" ? body.sourceRef : null,
          expiresInDays: typeof body.expiresInDays === "number" ? body.expiresInDays : undefined,
        });
        respond(res, delivered.duplicate ? 200 : 201, delivered);
        return;
      }
      if (req.method === "POST" && path === "/api/internal/chat/mutes") {
        if (!hasMaintenanceAccess(req)) {
          respond(res, 401, { error: "Không có quyền kiểm duyệt chat." });
          return;
        }
        if (!repository.setChatMute) {
          respond(res, 503, { error: "Kho dữ liệu kiểm duyệt chưa được cấu hình." });
          return;
        }
        const body: unknown = await readRequestBody(req, 2_048);
        const username = isRecord(body) && typeof body.username === "string" ? body.username.trim() : "";
        const durationSeconds = isRecord(body) ? body.durationSeconds : null;
        const reason = isRecord(body) && typeof body.reason === "string"
          ? sanitizeChatText(body.reason).slice(0, 240)
          : "";
        if (
          !/^[A-Za-z0-9_]{3,20}$/.test(username) ||
          typeof durationSeconds !== "number" ||
          !Number.isInteger(durationSeconds) ||
          durationSeconds < 30 ||
          durationSeconds > 7 * 24 * 60 * 60 ||
          !reason
        ) {
          respond(res, 400, { error: "Tên, thời hạn 30 giây–7 ngày hoặc lý do mute không hợp lệ." });
          return;
        }
        const expiresAt = Date.now() + durationSeconds * 1_000;
        const muted = await repository.setChatMute(username, expiresAt, reason);
        const mutedPeer = findGatewayPeerByUserId(muted.userId);
        if (mutedPeer?.gateway) mutedPeer.gateway.mutedUntil = expiresAt;
        respond(res, 200, { user: muted, expiresAt });
        return;
      }

      // ======================================================================
      // OAUTH2 SUPER ADMIN AUTH & ADMIN DASHBOARD (SERVER-ENFORCED RBAC)
      // ======================================================================
      if (req.method === "GET" && path === "/api/admin/auth/providers") {
        respond(res, 200, {
          adminOAuthEnabled: Boolean(adminOAuth?.isConfigured),
          oauthProvider: adminOAuth?.provider ?? "gitlab",
          oauthProviderLabel: adminOAuth?.providerLabel ?? "GitLab OAuth",
          supabaseOAuthEnabled: Boolean(process.env.SUPABASE_URL),
          approvedSuperAdminCount: adminOAuth?.getWhitelistCount() ?? 3,
        });
        return;
      }
      if (req.method === "GET" && path === "/api/admin/auth/oauth/start") {
        if (!adminOAuth || !adminOAuth.isConfigured) {
          respond(res, 503, {
            error: "OAuth2 Super Admin chưa được cấu hình trên máy chủ (thiếu ADMIN_OAUTH_CLIENT_ID / ADMIN_OAUTH_CLIENT_SECRET).",
          });
          return;
        }
        const originNow = serverOriginFrom(req);
        const redirectTo = resolveSafeAdminRedirect(requestUrl.searchParams.get("redirect"), originNow);
        const { authorizeUrl } = adminOAuth.buildAuthorizeUrl({ redirectTo, serverOrigin: originNow });
        res.writeHead(302, { Location: authorizeUrl });
        res.end();
        return;
      }
      if (req.method === "GET" && path === "/api/admin/auth/oauth/callback") {
        if (!adminOAuth || !adminOAuth.isConfigured) {
          respond(res, 503, { error: "OAuth2 Super Admin chưa được cấu hình trên máy chủ." });
          return;
        }
        const code = requestUrl.searchParams.get("code") ?? "";
        const state = requestUrl.searchParams.get("state") ?? "";
        const oauthError = requestUrl.searchParams.get("error_description") ?? requestUrl.searchParams.get("error");
        const originNow = serverOriginFrom(req);
        const deviceLabel = String(req.headers["user-agent"] ?? "Unknown Browser").slice(0, 140);
        const outcome = await adminOAuth.handleCallback({
          code: oauthError ? "" : code,
          state,
          serverOrigin: originNow,
          deviceLabel,
          ipAddress: clientIp(req),
        });
        if (outcome.outcome === "authorized") {
          const hash = new URLSearchParams({ admin_code: outcome.exchangeCode }).toString();
          res.writeHead(302, { Location: `${outcome.redirectUrl}#${hash}` });
          res.end();
          return;
        }
        if (outcome.outcome === "needs_username_confirmation") {
          const hash = new URLSearchParams({
            admin_confirm: outcome.confirmToken,
            provider_id: String(outcome.providerUserId),
            expected: outcome.expectedLogin,
            actual: outcome.actualLogin,
            name: outcome.displayName,
          }).toString();
          res.writeHead(302, { Location: `${outcome.redirectUrl}#${hash}` });
          res.end();
          return;
        }
        const hash = new URLSearchParams({
          admin_error: oauthError ? `${adminOAuth.providerLabel} từ chối: ${oauthError}` : outcome.reason,
        }).toString();
        res.writeHead(302, { Location: `${outcome.redirectUrl}#${hash}` });
        res.end();
        return;
      }
      if (req.method === "POST" && path === "/api/admin/auth/exchange") {
        if (!adminOAuth) {
          respond(res, 503, { error: "Hệ thống xác thực Super Admin chưa sẵn sàng." });
          return;
        }
        const body: unknown = await readRequestBody(req, 2_048);
        const code = isRecord(body) && typeof body.code === "string" ? body.code.trim() : "";
        if (!code) {
          respond(res, 400, { error: "Thiếu mã trao đổi phiên đăng nhập." });
          return;
        }
        const exchanged = adminOAuth.redeemExchangeCode(code);
        respond(res, 200, exchanged);
        return;
      }
      if (req.method === "POST" && path === "/api/admin/auth/confirm-username") {
        if (!adminOAuth) {
          respond(res, 503, { error: "Hệ thống xác thực Super Admin chưa sẵn sàng." });
          return;
        }
        const body: unknown = await readRequestBody(req, 2_048);
        const confirmToken = isRecord(body) && typeof body.confirmToken === "string" ? body.confirmToken.trim() : "";
        const confirmed = isRecord(body) && body.confirmed === true;
        if (!confirmToken) {
          respond(res, 400, { error: "Thiếu confirmToken xác nhận danh tính OAuth." });
          return;
        }
        const result = await adminOAuth.confirmUsernameAndIssueSession(confirmToken, confirmed, clientIp(req));
        respond(res, 200, result);
        return;
      }

      if (path.startsWith("/api/admin")) {
        if (!management) {
          respond(res, 503, { error: "Hệ thống quản trị chưa được cấu hình." });
          return;
        }
        const auth = await resolveAdminAuth(req);
        if (auth.status === "unauthenticated") {
          respond(res, 401, { error: "Phiên đăng nhập quản trị không hợp lệ hoặc đã hết hạn." });
          return;
        }
        if (auth.status === "username_confirmation_required") {
          respond(res, 409, {
            code: "username_confirmation_required",
            error: `Tài khoản OAuth #${auth.providerUserId} có tên đăng nhập "${auth.actualLogin}" khác với tên dự kiến "${auth.expectedLogin}". Vui lòng đăng nhập qua nút OAuth để xác nhận liên kết.`,
            providerUserId: auth.providerUserId,
            expectedLogin: auth.expectedLogin,
            actualLogin: auth.actualLogin,
            displayName: auth.displayName,
          });
          return;
        }
        if (auth.status === "forbidden") {
          respond(res, 403, { error: auth.error });
          return;
        }

        const admRate = adminLimiter.consume(auth.admin.id);
        if (!admRate.allowed) {
          res.setHeader("Retry-After", String(admRate.retryAfterSec));
          respond(res, 429, { error: "Vượt giới hạn tốc độ truy vấn quản trị." });
          return;
        }

        const requirePerm = async (permission: AdminPermission): Promise<AdminActor> => {
          if (!hasAdminPermission(auth.actor.role, permission)) {
            await management.recordSystemEvent({
              severity: "warn",
              category: "auth",
              message: `Từ chối truy cập quản trị (${permission}) cho ${auth.actor.username} (role=${auth.actor.role}).`,
              userId: auth.actor.userId,
              metadata: { permission, role: auth.actor.role, providerUserId: auth.actor.providerUserId ?? null },
            });
            throw new PlayerDataError("Bạn không có quyền thực hiện thao tác quản trị này.", 403);
          }
          return auth.actor;
        };

        if (req.method === "GET" && path === "/api/admin/me") {
          respond(res, 200, auth.admin);
          return;
        }
        if (req.method === "POST" && path === "/api/admin/auth/logout") {
          let revoked = false;
          if (auth.sessionId && adminOAuth) {
            revoked = await adminOAuth.revokeSession(
              auth.sessionId,
              {
                username: auth.actor.username,
                providerUserId: auth.actor.providerUserId,
                ipAddress: auth.actor.ip,
              },
              "admin_logout"
            );
          }
          respond(res, 200, { loggedOut: true, revoked });
          return;
        }
        if (req.method === "GET" && path === "/api/admin/sessions") {
          await requirePerm("sessions:manage");
          const sessions = (await adminOAuth?.listActiveSessions(auth.sessionId)) ?? [];
          respond(res, 200, {
            approvedSuperAdmins: adminOAuth?.getWhitelistSummaries() ?? [],
            sessions,
          });
          return;
        }
        const sessionDeleteMatch = /^\/api\/admin\/sessions\/([^/]+)$/.exec(path);
        if (req.method === "DELETE" && sessionDeleteMatch) {
          await requirePerm("sessions:manage");
          const targetSessionId = decodeURIComponent(sessionDeleteMatch[1]);
          const revoked =
            (await adminOAuth?.revokeSession(
              targetSessionId,
              {
                username: auth.actor.username,
                providerUserId: auth.actor.providerUserId,
                ipAddress: auth.actor.ip,
              },
              "admin_session_revoke"
            )) ?? false;
          respond(res, 200, { revoked, sessionId: targetSessionId });
          return;
        }
        if (req.method === "GET" && path === "/api/admin/overview") {
          await requirePerm("monitoring:read");
          const overview = await management.getAdminOverview();
          respond(res, 200, overview);
          return;
        }
        if (req.method === "GET" && path === "/api/admin/players") {
          await requirePerm("players:read");
          const result = await management.listAdminPlayers({
            query: requestUrl.searchParams.get("q") ?? undefined,
            status: requestUrl.searchParams.get("status") ?? undefined,
            limit: Number(requestUrl.searchParams.get("limit") ?? 50) || 50,
            offset: Number(requestUrl.searchParams.get("offset") ?? 0) || 0,
          });
          respond(res, 200, result);
          return;
        }
        const playerBanMatch = /^\/api\/admin\/players\/([^/]+)\/ban$/.exec(path);
        if (req.method === "POST" && playerBanMatch) {
          const actor = await requirePerm("players:ban");
          const body: unknown = await readRequestBody(req, 4_096);
          const reason = isRecord(body) && typeof body.reason === "string" ? body.reason : "";
          const durationHours = isRecord(body) && typeof body.durationHours === "number" ? body.durationHours : null;
          const result = await management.banPlayer(
            actor,
            decodeURIComponent(playerBanMatch[1]),
            reason,
            durationHours
          );
          respond(res, 200, result);
          return;
        }
        const playerUnbanMatch = /^\/api\/admin\/players\/([^/]+)\/unban$/.exec(path);
        if (req.method === "POST" && playerUnbanMatch) {
          const actor = await requirePerm("players:ban");
          const result = await management.unbanPlayer(actor, decodeURIComponent(playerUnbanMatch[1]));
          respond(res, 200, result);
          return;
        }
        const playerMuteMatch = /^\/api\/admin\/players\/([^/]+)\/mute$/.exec(path);
        if (req.method === "POST" && playerMuteMatch) {
          const actor = await requirePerm("players:mute");
          const body: unknown = await readRequestBody(req, 4_096);
          const durationSeconds = isRecord(body) && typeof body.durationSeconds === "number" ? body.durationSeconds : 0;
          const reason = isRecord(body) && typeof body.reason === "string" ? body.reason : "";
          const result = await management.mutePlayer(
            actor,
            decodeURIComponent(playerMuteMatch[1]),
            durationSeconds,
            reason
          );
          respond(res, 200, result);
          return;
        }
        const playerRoleMatch = /^\/api\/admin\/players\/([^/]+)\/role$/.exec(path);
        if (req.method === "POST" && playerRoleMatch) {
          const actor = await requirePerm("roles:manage");
          const body: unknown = await readRequestBody(req, 2_048);
          const nextRole = isRecord(body) && typeof body.role === "string" ? (body.role as StaffRole) : ("invalid" as StaffRole);
          const result = await management.updatePlayerRole(
            actor,
            decodeURIComponent(playerRoleMatch[1]),
            nextRole
          );
          respond(res, 200, result);
          return;
        }
        const playerDetailMatch = /^\/api\/admin\/players\/([^/]+)$/.exec(path);
        if (req.method === "GET" && playerDetailMatch) {
          await requirePerm("players:read");
          const detail = await management.getAdminPlayerDetail(decodeURIComponent(playerDetailMatch[1]));
          respond(res, 200, detail);
          return;
        }
        if (req.method === "GET" && path === "/api/admin/items") {
          await requirePerm("items:read");
          const items = await management.listAdminItems({
            query: requestUrl.searchParams.get("q") ?? undefined,
            category: requestUrl.searchParams.get("category") ?? undefined,
            rarity: requestUrl.searchParams.get("rarity") ?? undefined,
          });
          respond(res, 200, { items, total: items.length });
          return;
        }
        const itemHoldersMatch = /^\/api\/admin\/items\/([^/]+)\/holders$/.exec(path);
        if (req.method === "GET" && itemHoldersMatch) {
          await requirePerm("items:read");
          const data = await management.getAdminItemHolders(decodeURIComponent(itemHoldersMatch[1]));
          respond(res, 200, data);
          return;
        }
        const itemPatchMatch = /^\/api\/admin\/items\/([^/]+)$/.exec(path);
        if (req.method === "PATCH" && itemPatchMatch) {
          const actor = await requirePerm("items:write");
          const body: unknown = await readRequestBody(req, 4_096);
          if (!isRecord(body)) {
            respond(res, 400, { error: "Dữ liệu cập nhật vật phẩm không hợp lệ." });
            return;
          }
          const updated = await management.updateAdminItemOverride(
            actor,
            decodeURIComponent(itemPatchMatch[1]),
            body as { enabled?: boolean; buyPrice?: number | null; sellPrice?: number | null; tradable?: boolean; notes?: string }
          );
          invalidatePublicItemOverridesCache();
          respond(res, 200, { override: updated });
          return;
        }
        if (req.method === "POST" && path === "/api/admin/rewards/send") {
          const actor = await requirePerm("rewards:send");
          const body: unknown = await readRequestBody(req, 32_768);
          if (!isRecord(body)) {
            respond(res, 400, { error: "Dữ liệu gửi quà không hợp lệ." });
            return;
          }
          const rawKey = req.headers["idempotency-key"];
          const idempotencyKey = typeof rawKey === "string" && isUuid(rawKey) ? rawKey : undefined;
          const result = await management.sendAdminRewards(
            actor,
            body as unknown as AdminSendRewardRequest,
            idempotencyKey
          );
          respond(res, 201, result);
          return;
        }
        if (req.method === "GET" && path === "/api/admin/rewards/history") {
          await requirePerm("monitoring:read");
          const deliveries = (await repository.listRecentMailDeliveries?.(100)) ?? [];
          respond(res, 200, { deliveries });
          return;
        }
        if (req.method === "GET" && path === "/api/admin/audit-logs") {
          await requirePerm("audit:read");
          const logs = (await repository.listAdminAuditLogs?.({
            action: requestUrl.searchParams.get("action") ?? undefined,
            actor: requestUrl.searchParams.get("actor") ?? undefined,
            limit: Number(requestUrl.searchParams.get("limit") ?? 100) || 100,
          })) ?? [];
          respond(res, 200, { logs });
          return;
        }
        if (req.method === "GET" && path === "/api/admin/monitoring/anomalies") {
          await requirePerm("monitoring:read");
          const events = (await repository.listSystemEvents?.({
            category: requestUrl.searchParams.get("category") ?? undefined,
            limit: Number(requestUrl.searchParams.get("limit") ?? 80) || 80,
          })) ?? [];
          respond(res, 200, { events });
          return;
        }
        respond(res, 404, { error: "Admin endpoint not found." });
        return;
      }

      if (req.method === "GET" && path === "/api/guilds") {
        const q = requestUrl.searchParams.get("q") ?? requestUrl.searchParams.get("query") ?? undefined;
        const joinModeRaw = requestUrl.searchParams.get("joinMode");
        const joinMode =
          joinModeRaw === "open" || joinModeRaw === "approval" || joinModeRaw === "invite_only"
            ? (joinModeRaw as GuildJoinMode)
            : undefined;
        const minLevelMaxRaw = requestUrl.searchParams.get("minLevelMax");
        const minLevelMax =
          minLevelMaxRaw !== null && Number.isFinite(Number(minLevelMaxRaw))
            ? Math.max(1, Math.min(100, Math.floor(Number(minLevelMaxRaw))))
            : undefined;
        const includeFullRaw = requestUrl.searchParams.get("includeFull");
        const includeFull =
          includeFullRaw === "false" ? false : includeFullRaw === "true" ? true : undefined;
        const limitRaw = Number(requestUrl.searchParams.get("limit") ?? 25);
        const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(100, Math.floor(limitRaw))) : 25;
        const offsetRaw = Number(requestUrl.searchParams.get("offset") ?? 0);
        const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.floor(offsetRaw)) : 0;
        const guilds = await guildService.searchGuilds({
          query: q,
          joinMode,
          minLevelMax,
          includeFull,
          limit,
          offset,
        });
        respond(res, 200, { guilds });
        return;
      }
      if (req.method === "GET" && path === "/api/guilds/rankings") {
        const limitRaw = Number(requestUrl.searchParams.get("limit") ?? 25);
        const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(100, Math.floor(limitRaw))) : 25;
        const [allGuilds, summaries] = await Promise.all([
          defaultGuildVaultBackend.listGuilds(),
          guildService.store instanceof MemoryGuildStore
            ? Promise.resolve(guildService.store.listAllGuildSummaries())
            : guildService.searchGuilds({ includeFull: true, limit: 100 }),
        ]);
        const emblemById = new Map(summaries.map((s) => [s.id, s.emblem]));
        const ranked = computeGuildRankings(allGuilds, limit).map((row) => ({
          ...row,
          emblem: emblemById.get(row.guildId) ?? { ...DEFAULT_GUILD_EMBLEM },
        }));
        respond(res, 200, { rankings: ranked });
        return;
      }
      if (req.method === "GET" && path === "/api/leaderboard") {
        const limitRaw = Number(requestUrl.searchParams.get("limit") ?? 25);
        const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(50, Math.floor(limitRaw))) : 25;
        const [allGuilds, summaries, repoPlayers] = await Promise.all([
          defaultGuildVaultBackend.listGuilds(),
          guildService.store instanceof MemoryGuildStore
            ? Promise.resolve(guildService.store.listAllGuildSummaries())
            : guildService.searchGuilds({ includeFull: true, limit: 100 }),
          repository?.getPublicPlayerLeaderboard
            ? repository.getPublicPlayerLeaderboard(limit).catch(() => [])
            : Promise.resolve([]),
        ]);
        const emblemById = new Map(summaries.map((s) => [s.id, s.emblem]));
        const guilds = computeGuildRankings(allGuilds, limit).map((row) => ({
          ...row,
          emblem: emblemById.get(row.guildId) ?? { ...DEFAULT_GUILD_EMBLEM },
        }));
        const byName = new Map<
          string,
          {
            username: string;
            classId: string;
            level: number;
            score: number;
            metricLabel: string;
            serverName?: string;
            guildTag?: string;
          }
        >();
        for (const rp of repoPlayers) {
          byName.set(rp.username.toLowerCase(), {
            username: rp.username,
            classId: rp.classId,
            level: rp.level,
            score: rp.score,
            metricLabel: rp.metricLabel,
            guildTag: rp.guildTag,
          });
        }
        for (const peer of gatewayPeers) {
          const gw = peer.gateway;
          if (!gw?.username || !gw.player) continue;
          const level = Math.max(1, Math.min(100, Math.floor(gw.player.level || 1)));
          const serverDef = GAME_SERVERS.find((s) => s.id === gw.serverId);
          const key = gw.username.toLowerCase();
          const prev = byName.get(key);
          const onlineScore = Math.max(prev?.score ?? 0, level * 1000);
          byName.set(key, {
            username: gw.username,
            classId: gw.player.classId || prev?.classId || "prism_knight",
            level: Math.max(prev?.level ?? 1, level),
            score: onlineScore,
            metricLabel: prev?.metricLabel ?? "Đang trực tuyến",
            serverName: serverDef?.name ?? "Aethel",
            guildTag: gw.guildTag ?? gw.player.guildTag ?? prev?.guildTag,
          });
        }
        const players = Array.from(byName.values())
          .sort((a, b) => b.level - a.level || b.score - a.score || a.username.localeCompare(b.username, "en"))
          .slice(0, limit)
          .map((p, idx) => ({
            rank: idx + 1,
            userId: `lb-${idx + 1}`,
            username: p.username,
            classId: p.classId,
            level: p.level,
            score: p.score,
            metricLabel: p.metricLabel,
            ...(p.serverName ? { serverName: p.serverName } : {}),
            ...(p.guildTag ? { guildTag: p.guildTag } : {}),
          }));
        respond(res, 200, {
          players,
          guilds,
          updatedAt: new Date().toISOString(),
        });
        return;
      }
      if (req.method === "GET" && path === "/api/giftcodes/public") {
        const nowMs = Date.now();
        const allCodes = await giftCodeService.listCodes({ disabled: false, limit: 50 });
        const publicCodes = allCodes
          .filter((c) => {
            if (c.disabled || c.campaign.toLowerCase() !== "public") return false;
            if (c.usedCount >= c.maxTotalUses) return false;
            if (c.startsAt && Date.parse(c.startsAt) > nowMs) return false;
            if (c.expiresAt && Date.parse(c.expiresAt) <= nowMs) return false;
            return true;
          })
          .map((c) => {
            const parts: string[] = [];
            if (typeof c.rewards.gold === "number" && c.rewards.gold > 0) {
              parts.push(`${c.rewards.gold.toLocaleString("vi-VN")} Vàng`);
            }
            for (const item of c.rewards.items ?? []) {
              parts.push(`${item.defId} ×${item.qty}`);
            }
            const remaining = Math.max(0, c.maxTotalUses - c.usedCount);
            return {
              code: c.code,
              campaign: c.campaign,
              description: "Mã quà tặng công khai — nhập trong [N] Sự Kiện hoặc [O] Điểm Danh.",
              rewardsText: parts.join(" · ") || "Quà sự kiện",
              minLevel: c.minLevel,
              minAccountAgeHours: c.minAccountAgeHours,
              expiresAt: c.expiresAt,
              remainingUses: remaining,
              maxTotalUses: c.maxTotalUses,
              status: remaining <= Math.max(5, Math.floor(c.maxTotalUses * 0.2)) ? "limited" : "active",
            };
          });
        respond(res, 200, { codes: publicCodes });
        return;
      }
      if (req.method === "GET" && path === "/api/events/active" && !bearerToken(req)) {
        const events = await eventService.getPublicActiveEvents();
        respond(res, 200, { events });
        return;
      }
      const publicGuildDetailMatch = /^\/api\/guilds\/([A-Za-z0-9_-]{1,64})$/.exec(path);
      if (
        req.method === "GET" &&
        publicGuildDetailMatch &&
        publicGuildDetailMatch[1] !== "me" &&
        publicGuildDetailMatch[1] !== "rankings"
      ) {
        const guildId = decodeURIComponent(publicGuildDetailMatch[1]!);
        const viewerCtx = await playerContext(req);
        const details = await guildService.getGuildDetails(guildId, viewerCtx?.userId);
        if (!details) {
          respond(res, 404, { error: "Không tìm thấy bang hội.", code: "guild_not_found" });
          return;
        }
        respond(res, 200, details);
        return;
      }

      const context = await playerContext(req);
      if (!context) {
        if (typeof req.headers.authorization === "string") {
          const failLimit = authFailedIpLimiter.consume(clientIp(req));
          if (!failLimit.allowed) {
            res.setHeader("Retry-After", String(failLimit.retryAfterSec));
            respond(res, 429, {
              error: `Thử xác thực quá nhiều lần. Vui lòng thử lại sau ${failLimit.retryAfterSec} giây.`,
              code: "RATE_LIMITED",
            });
            return;
          }
        }
        respond(res, 401, { error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.", code: "SESSION_INVALID" });
        return;
      }
      const activeBan = await repository.getActiveBan?.(context.userId);
      if (activeBan) {
        await management?.recordSystemEvent({
          severity: "warn",
          category: "auth",
          message: `Tài khoản bị khóa (${context.username}) cố truy cập ${req.method} ${path}.`,
          userId: context.userId,
          username: context.username,
          metadata: { reason: activeBan.reason, expiresAt: activeBan.expiresAt },
        });
        respond(res, 403, {
          error: activeBan.expiresAt
            ? `Tài khoản đang bị tạm khóa tới ${activeBan.expiresAt}: ${activeBan.reason}`
            : `Tài khoản đã bị khóa vĩnh viễn: ${activeBan.reason}`,
          banned: true,
          banReason: activeBan.reason,
          banExpiresAt: activeBan.expiresAt,
        });
        return;
      }
      if (req.method === "GET" && path === "/api/me") {
        const role = (await management?.resolveStaffRole(context.userId)) ?? "player";
        respond(res, 200, {
          id: context.userId,
          username: context.username,
          ...(role !== "player" ? { role } : {}),
        });
        return;
      }
      if (req.method === "POST" && path === "/api/session/claim") {
        const claimLimit = sessionClaimLimiter.consume(`${clientIp(req)}:${context.userId}`);
        if (!claimLimit.allowed) {
          res.setHeader("Retry-After", String(claimLimit.retryAfterSec));
          respond(res, 429, {
            error: `Bạn đang làm mới phiên quá nhanh. Vui lòng thử lại sau ${claimLimit.retryAfterSec} giây.`,
            code: "RATE_LIMITED",
          });
          return;
        }
        let kickedPrevious = false;
        const previous = activeAccountSessions.get(context.userId);
        if (previous?.gatewayPeer) {
          kickGatewayPeerRef?.(previous.gatewayPeer, "Tài khoản vừa đăng nhập ở một cửa sổ hoặc thiết bị khác.");
          kickedPrevious = true;
        }
        const existingPeer = findGatewayPeerByUserId(context.userId);
        if (existingPeer) {
          kickGatewayPeerRef?.(existingPeer, "Tài khoản vừa đăng nhập ở một cửa sổ hoặc thiết bị khác.");
          kickedPrevious = true;
        }
        const leaseId = randomUUID();
        setActiveAccountSession(context.userId, { leaseId, claimedAt: Date.now(), gatewayPeer: null });
        const role = (await management?.resolveStaffRole(context.userId)) ?? "player";
        respond(res, 200, {
          id: context.userId,
          username: context.username,
          ...(role !== "player" ? { role } : {}),
          sessionLeaseId: leaseId,
          kickedPrevious,
        });
        return;
      }
      if (req.method === "POST" && path === "/api/session/logout") {
        const suppliedLease = typeof req.headers["x-session-lease"] === "string"
          ? req.headers["x-session-lease"].trim()
          : "";
        const active = activeAccountSessions.get(context.userId);
        if (!active || !suppliedLease || active.leaseId === suppliedLease) {
          if (active?.gatewayPeer) {
            kickGatewayPeerRef?.(active.gatewayPeer, "Tài khoản đã đăng xuất.");
          }
          const existingPeer = findGatewayPeerByUserId(context.userId);
          if (existingPeer) {
            kickGatewayPeerRef?.(existingPeer, "Tài khoản đã đăng xuất.");
          }
          activeAccountSessions.delete(context.userId);
        }
        respond(res, 200, { status: "logged_out" });
        return;
      }
      if (path === "/api/social" && (req.method === "GET" || req.method === "POST")) {
        if (!socialRepositoryAvailable() || !repository.getSocialData || !repository.setSocialRelationship) {
          respond(res, 503, { error: "Tính năng xã hội chưa được cấu hình." });
          return;
        }
        if (req.method === "GET") {
          const social = await repository.getSocialData(context.userId);
          respond(res, 200, {
            friends: socialResponse(social.friends),
            blocked: social.blocked,
          });
          return;
        }
        const body: unknown = await readRequestBody(req, 2_048);
        const action = isRecord(body) && typeof body.action === "string" ? body.action : "";
        const username = isRecord(body) && typeof body.username === "string" ? body.username.trim() : "";
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
          respond(res, 400, { error: "Tên người chơi phải dài 3–20 ký tự." });
          return;
        }
        const relationAction = action === "friend_add" || action === "friend_remove" ||
          action === "block" || action === "unblock";
        if (!relationAction) {
          respond(res, 400, { error: "Thao tác xã hội không hợp lệ." });
          return;
        }
        const relation = action.startsWith("friend_") ? "friend" : "blocked";
        const enabled = action === "friend_add" || action === "block";
        const contact = await repository.setSocialRelationship(
          context.userId,
          username,
          relation,
          enabled
        );
        const currentPeer = findGatewayPeerByUserId(context.userId);
        const currentSession = currentPeer?.gateway;
        if (relation === "blocked" && currentSession) {
          if (enabled) currentSession.blockedUserIds.add(contact.userId);
          else currentSession.blockedUserIds.delete(contact.userId);
          if (enabled) {
            const activeTrade = await tradeService.getActiveSessionForUser(context.userId);
            if (
              activeTrade &&
              (activeTrade.initiator.userId === contact.userId ||
                activeTrade.partner.userId === contact.userId)
            ) {
              await tradeService.cancelTrade({
                tradeId: activeTrade.id,
                actorUserId: context.userId,
                reason: "player_blocked",
              }).catch(() => {});
            }
            const targetPeer = findGatewayPeerByUserId(contact.userId);
            if (
              currentSession.player &&
              targetPeer?.gateway?.serverId === currentSession.serverId &&
              targetPeer.gateway.mapId === currentSession.mapId &&
              targetPeer.gateway.instanceId === currentSession.instanceId
            ) {
              sendTo(targetPeer.ws, {
                op: "gateway_presence",
                action: "remove",
                mapId: currentSession.mapId,
                instanceId: currentSession.instanceId,
                playerId: context.userId,
              });
            }
            const refreshedCurrentPeer = findGatewayPeerByUserId(context.userId);
            if (
              targetPeer?.gateway?.player &&
              refreshedCurrentPeer?.gateway?.serverId === targetPeer.gateway.serverId &&
              refreshedCurrentPeer.gateway.mapId === targetPeer.gateway.mapId &&
              refreshedCurrentPeer.gateway.instanceId === targetPeer.gateway.instanceId
            ) {
              sendTo(refreshedCurrentPeer.ws, {
                op: "gateway_presence",
                action: "remove",
                mapId: targetPeer.gateway.mapId,
                instanceId: targetPeer.gateway.instanceId,
                playerId: contact.userId,
              });
            }
          }
        }
        const social = await repository.getSocialData(context.userId);
        respond(res, 200, {
          friends: socialResponse(social.friends),
          blocked: social.blocked,
        });
        return;
      }
      if (req.method === "GET" && path === "/api/chat/history") {
        const serverId = (requestUrl.searchParams.get("serverId") ?? "aethel-1").trim() || "aethel-1";
        const mapId = (requestUrl.searchParams.get("mapId") ?? "town").trim() || "town";
        const instanceId = (requestUrl.searchParams.get("instanceId") ?? "cloud-1").trim() || "cloud-1";
        const summary = serverSummary(serverId);
        if (!summary) {
          respond(res, 404, { error: "Không tìm thấy máy chủ công cộng." });
          return;
        }
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(mapId)) {
          respond(res, 400, { error: "Mã bản đồ không hợp lệ." });
          return;
        }
        const blockedByMe = new Set<string>();
        if (socialRepositoryAvailable() && repository.getSocialData) {
          const social = await repository.getSocialData(context.userId);
          for (const b of social.blocked) blockedByMe.add(b.userId);
        }
        const worldMessages = chatHistory.get(chatHistoryKey(serverId, "world", "")) ?? [];
        const areaMessages = chatHistory.get(chatHistoryKey(serverId, "area", mapId, instanceId)) ?? [];
        const whispers = (httpWhisperHistory.get(context.userId) ?? []).filter((m) => m.serverId === serverId);
        const combined = [...worldMessages, ...areaMessages, ...whispers]
          .filter((m) => !blockedByMe.has(m.senderId))
          .sort((a, b) => a.sentAt - b.sentAt)
          .slice(-80);
        respond(res, 200, {
          server: summary,
          userId: context.userId,
          username: context.username,
          messages: combined,
          blockedUserIds: Array.from(blockedByMe),
        });
        return;
      }
      if (req.method === "POST" && path === "/api/chat/send") {
        const activeLease = activeAccountSessions.get(context.userId);
        const suppliedLease = typeof req.headers["x-session-lease"] === "string"
          ? req.headers["x-session-lease"].trim()
          : "";
        if (activeLease && suppliedLease && suppliedLease !== activeLease.leaseId) {
          respond(res, 409, {
            error: "Phiên đăng nhập này đã được thay thế bởi cửa sổ hoặc thiết bị mới.",
            code: "SESSION_SUPERSEDED",
          });
          return;
        }
        const activeMute = await repository.getActiveChatMute?.(context.userId);
        if (activeMute && activeMute.expiresAt > Date.now()) {
          const remainSec = Math.max(1, Math.ceil((activeMute.expiresAt - Date.now()) / 1_000));
          respond(res, 403, { error: `Chat của bạn bị tạm khóa thêm ${remainSec} giây: ${activeMute.reason}` });
          return;
        }
        const body: unknown = await readRequestBody(req, 2_048);
        const serverId = isRecord(body) && typeof body.serverId === "string" ? body.serverId.trim() || "aethel-1" : "aethel-1";
        const mapId = isRecord(body) && typeof body.mapId === "string" ? body.mapId.trim() || "town" : "town";
        const instanceId = isRecord(body) && typeof body.instanceId === "string" ? body.instanceId.trim().slice(0, 64) || "cloud-1" : "cloud-1";
        if (!serverSummary(serverId)) {
          respond(res, 404, { error: "Không tìm thấy máy chủ công cộng." });
          return;
        }
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(mapId)) {
          respond(res, 400, { error: "Mã bản đồ không hợp lệ." });
          return;
        }
        let channel = isRecord(body) && typeof body.channel === "string" ? (body.channel as GatewayChatChannel) : ("world" as GatewayChatChannel);
        if (channel !== "world" && channel !== "area" && channel !== "whisper") {
          respond(res, 400, { error: "Kênh chat không hợp lệ." });
          return;
        }
        let recipientName = isRecord(body) && typeof body.recipientName === "string" ? body.recipientName.trim().slice(0, 20) : "";
        let text = sanitizeChatText(isRecord(body) ? body.text : "");
        const whisperCommand = /^\/w\s+([A-Za-z0-9_]{3,20})\s+([\s\S]+)$/i.exec(text);
        const replyCommand = /^\/r\s+([\s\S]+)$/i.exec(text);
        if (whisperCommand) {
          channel = "whisper";
          recipientName = whisperCommand[1];
          text = sanitizeChatText(whisperCommand[2]);
        } else if (replyCommand) {
          channel = "whisper";
          const lastTarget = httpLastWhisperFrom.get(context.userId);
          if (!lastTarget) {
            respond(res, 400, { error: "Chưa có tin nhắn thì thầm để trả lời." });
            return;
          }
          recipientName = lastTarget.username;
          text = sanitizeChatText(replyCommand[1]);
        }
        if (!text) {
          respond(res, 400, { error: "Tin nhắn không được để trống." });
          return;
        }
        const now = Date.now();
        const cooldown = httpChatCooldowns.get(context.userId) ?? { lastChatAt: 0, lastWorldChatAt: 0 };
        if (channel === "world" && now - cooldown.lastWorldChatAt < WORLD_CHAT_COOLDOWN_MS) {
          res.setHeader("Retry-After", "5");
          respond(res, 429, { error: "Chat Thế Giới có thời gian chờ 5 giây." });
          return;
        }
        if (now - cooldown.lastChatAt < CHAT_RATE_LIMIT_MS) {
          res.setHeader("Retry-After", "1");
          respond(res, 429, { error: "Bạn đang gửi tin nhắn quá nhanh." });
          return;
        }
        text = maskBannedWords(text, bannedWordMatchers);

        let targetContact: SocialContact | null = null;
        if (channel === "whisper") {
          if (!/^[A-Za-z0-9_]{3,20}$/.test(recipientName)) {
            respond(res, 400, { error: "Vui lòng nhập tên người chơi nhận thì thầm (3–20 ký tự)." });
            return;
          }
          targetContact = (await repository.findUserIdByUsername?.(recipientName)) ?? (() => {
            const online = gatewayPeerByServerUsername.get(`${serverId}\0${recipientName.toLowerCase()}`);
            return online?.gateway
              ? { userId: online.gateway.userId, username: online.gateway.username }
              : null;
          })();
          if (!targetContact) {
            respond(res, 404, { error: `Không tìm thấy người chơi "${recipientName}".` });
            return;
          }
          if (targetContact.userId === context.userId) {
            respond(res, 400, { error: "Không thể thì thầm với chính mình." });
            return;
          }
          if (socialRepositoryAvailable() && repository.getSocialData) {
            const mySocial = await repository.getSocialData(context.userId);
            const targetSocial = await repository.getSocialData(targetContact.userId);
            if (
              mySocial.blocked.some((b) => b.userId === targetContact!.userId) ||
              targetSocial.blocked.some((b) => b.userId === context.userId)
            ) {
              respond(res, 403, { error: "Không thể thì thầm với người chơi đã bị chặn." });
              return;
            }
          }
          recipientName = targetContact.username;
        }

        cooldown.lastChatAt = now;
        if (channel === "world") cooldown.lastWorldChatAt = now;
        httpChatCooldowns.delete(context.userId);
        httpChatCooldowns.set(context.userId, cooldown);
        if (httpChatCooldowns.size > MAX_HTTP_COOLDOWN_USERS) {
          const oldest = httpChatCooldowns.keys().next().value;
          if (oldest) httpChatCooldowns.delete(oldest);
        }

        const message: GatewayChatMessage = {
          id: randomUUID(),
          channel,
          serverId,
          mapId,
          instanceId,
          senderId: context.userId,
          senderName: context.username,
          ...(channel === "whisper" ? { recipientName } : {}),
          text,
          sentAt: now,
        };

        if (channel === "whisper" && targetContact) {
          for (const uid of [context.userId, targetContact.userId]) {
            const list = httpWhisperHistory.get(uid) ?? [];
            list.push(message);
            if (list.length > 50) list.splice(0, list.length - 50);
            httpWhisperHistory.delete(uid);
            httpWhisperHistory.set(uid, list);
          }
          if (httpWhisperHistory.size > MAX_HTTP_WHISPER_USERS) {
            const oldest = httpWhisperHistory.keys().next().value;
            if (oldest) httpWhisperHistory.delete(oldest);
          }
          httpLastWhisperFrom.delete(targetContact.userId);
          httpLastWhisperFrom.set(targetContact.userId, { userId: context.userId, username: context.username, updatedAt: now });
          httpLastWhisperFrom.delete(context.userId);
          httpLastWhisperFrom.set(context.userId, { userId: targetContact.userId, username: targetContact.username, updatedAt: now });
          if (httpLastWhisperFrom.size > MAX_HTTP_WHISPER_USERS) {
            const oldest = httpLastWhisperFrom.keys().next().value;
            if (oldest) httpLastWhisperFrom.delete(oldest);
          }
          const rawWhisper = JSON.stringify({ op: "gateway_chat", message } satisfies WsServerToClientMsg);
          const senderPeer = findGatewayPeerByUserId(context.userId);
          const recipientPeer = findGatewayPeerByUserId(targetContact.userId);
          if (senderPeer?.gateway?.serverId === serverId) {
            sendRaw(senderPeer.ws, rawWhisper);
          }
          if (recipientPeer && recipientPeer !== senderPeer && recipientPeer.gateway?.serverId === serverId) {
            sendRaw(recipientPeer.ws, rawWhisper);
          }
          respond(res, 201, { message });
          return;
        }

        addChatHistory(message);
        const broadcastTargets =
          channel === "area"
            ? (gatewayPeersByInstance.get(`${serverId}\0${mapId}\0${instanceId}`) ?? [])
            : (gatewayPeersByServer.get(serverId) ?? []);
        let serializedChat: string | null = null;
        for (const peer of broadcastTargets) {
          const ts = peer.gateway;
          if (!ts || ts.blockedUserIds.has(context.userId)) continue;
          if (peer.ws.readyState === WebSocket.OPEN) {
            serializedChat ??= JSON.stringify({ op: "gateway_chat", message } satisfies WsServerToClientMsg);
            peer.ws.send(serializedChat);
          }
        }
        respond(res, 201, { message });
        return;
      }
      if (req.method === "POST" && path === "/api/chat/report") {
        if (!repository.createChatReport) {
          respond(res, 503, { error: "Hệ thống báo cáo chưa được cấu hình." });
          return;
        }
        const body: unknown = await readRequestBody(req, 2_048);
        const username = isRecord(body) && typeof body.username === "string" ? body.username.trim() : "";
        const reason = isRecord(body) && typeof body.reason === "string"
          ? sanitizeChatText(body.reason).slice(0, 500)
          : "";
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username) || reason.length < 5) {
          respond(res, 400, { error: "Báo cáo cần tên người chơi và lý do dài ít nhất 5 ký tự." });
          return;
        }
        const reportCheck = reportLimiter.consume(context.userId);
        if (!reportCheck.allowed) {
          respond(res, 429, { error: "Bạn đã đạt giới hạn 5 báo cáo mỗi giờ." });
          return;
        }
        await repository.createChatReport(context.userId, username, reason);
        respond(res, 201, { status: "reported" });
        return;
      }
      if (path === "/api/save" && (req.method === "GET" || req.method === "PUT")) {
        const characterSlot = Number(requestUrl.searchParams.get("slot") ?? 1);
        if (!Number.isInteger(characterSlot) || characterSlot < 1 || characterSlot > maxCharacters) {
          respond(res, 400, { error: `Nhân vật phải nằm trong ô 1–${maxCharacters}.` });
          return;
        }
        if (req.method === "GET") {
          const record = await repository.getSave(context.userId, characterSlot);
          respond(res, 200, record
            ? { save: record.save, version: record.version, updatedAt: record.updatedAt }
            : { save: null, version: 0, updatedAt: null });
          return;
        }
        const activeLease = activeAccountSessions.get(context.userId);
        const suppliedLease = typeof req.headers["x-session-lease"] === "string"
          ? req.headers["x-session-lease"].trim()
          : "";
        if (activeLease && suppliedLease && suppliedLease !== activeLease.leaseId) {
          respond(res, 409, {
            error: "Phiên đăng nhập này đã bị thay thế bởi cửa sổ hoặc thiết bị mới.",
            code: "SESSION_SUPERSEDED",
          });
          return;
        }
        const body: unknown = await readRequestBody(req);
        const save = isRecord(body) ? sanitizeSaveData(body.save) : null;
        const expectedVersion = isRecord(body) ? body.expectedVersion : null;
        if (!save || typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion) || expectedVersion < 0) {
          respond(res, 400, { error: "Save hoặc expectedVersion không hợp lệ." });
          return;
        }
        if (Buffer.byteLength(JSON.stringify(save), "utf8") > MAX_SAVE_BYTES) {
          respond(res, 413, { error: "Save vượt quá giới hạn 64 KB." });
          return;
        }
        const idempotencyKey = req.headers["idempotency-key"];
        if (typeof idempotencyKey !== "string" || !isUuid(idempotencyKey)) {
          respond(res, 400, { error: "Idempotency-Key phải là UUID hợp lệ." });
          return;
        }
        const previousRecord = await repository.getSave(context.userId, characterSlot);
        const anomalies = detectSaveAnomalies(previousRecord?.save ?? null, save, body);
        for (const anomaly of anomalies) {
          await management?.recordSystemEvent({
            severity: anomaly.severity,
            category: "suspicious_activity",
            message: `[${context.username}] ${anomaly.message}`,
            userId: context.userId,
            username: context.username,
            metadata: { code: anomaly.code, ...anomaly.metadata },
          });
        }
        const record = await repository.putSave(
          context.userId,
          characterSlot,
          save,
          expectedVersion,
          idempotencyKey
        );
        respond(res, 200, { save: record.save, version: record.version, updatedAt: record.updatedAt });
        return;
      }
      if (req.method === "POST" && path === "/api/save/import-local") {
        const activeLease = activeAccountSessions.get(context.userId);
        const suppliedLease = typeof req.headers["x-session-lease"] === "string"
          ? req.headers["x-session-lease"].trim()
          : "";
        if (activeLease && suppliedLease && suppliedLease !== activeLease.leaseId) {
          respond(res, 409, {
            error: "Phiên đăng nhập này đã bị thay thế bởi cửa sổ hoặc thiết bị mới.",
            code: "SESSION_SUPERSEDED",
          });
          return;
        }
        const body: unknown = await readRequestBody(req);
        const save = isRecord(body) ? sanitizeSaveData(body.save) : null;
        const expectedVersion = isRecord(body) ? body.expectedVersion : null;
        if (
          !save ||
          typeof expectedVersion !== "number" ||
          !Number.isInteger(expectedVersion) ||
          expectedVersion < 0
        ) {
          respond(res, 400, { error: "Save local hoặc expectedVersion không hợp lệ." });
          return;
        }
        if (Buffer.byteLength(JSON.stringify(save), "utf8") > MAX_SAVE_BYTES) {
          respond(res, 413, { error: "Save vượt quá giới hạn 64 KB." });
          return;
        }
        const idempotencyKey = req.headers["idempotency-key"];
        if (typeof idempotencyKey !== "string" || !isUuid(idempotencyKey)) {
          respond(res, 400, { error: "Idempotency-Key phải là UUID hợp lệ." });
          return;
        }
        const characterSlot = 1;
        const record = await repository.putSave(
          context.userId,
          characterSlot,
          save,
          expectedVersion,
          idempotencyKey
        );
        respond(res, 201, { save: record.save, version: record.version, updatedAt: record.updatedAt });
        return;
      }
      if (req.method === "GET" && path === "/api/loot/pity") {
        if (!repository.getLootPityState) {
          respond(res, 503, { error: "Dịch vụ pity loot chưa được cấu hình." });
          return;
        }
        const characterSlot = Number(requestUrl.searchParams.get("slot") ?? 1);
        if (!Number.isInteger(characterSlot) || characterSlot < 1 || characterSlot > maxCharacters) {
          respond(res, 400, { error: `Nhân vật phải nằm trong ô 1–${maxCharacters}.` });
          return;
        }
        const state = await repository.getLootPityState(context.userId, characterSlot);
        respond(res, 200, state);
        return;
      }
      if (req.method === "POST" && path === "/api/loot/roll") {
        if (!lootRepositoryAvailable()) {
          respond(res, 503, { error: "Dịch vụ loot máy chủ chưa được cấu hình." });
          return;
        }
        const idempotencyKey = req.headers["idempotency-key"];
        if (typeof idempotencyKey !== "string" || !isUuid(idempotencyKey)) {
          respond(res, 400, { error: "Idempotency-Key phải là UUID hợp lệ." });
          return;
        }
        const body: unknown = await readRequestBody(req, 4_096);
        if (!isRecord(body)) {
          respond(res, 400, { error: "Yêu cầu loot không hợp lệ." });
          return;
        }
        const slotRaw = body.slot ?? requestUrl.searchParams.get("slot") ?? 1;
        const characterSlot = Number(slotRaw);
        if (!Number.isInteger(characterSlot) || characterSlot < 1 || characterSlot > maxCharacters) {
          respond(res, 400, { error: `Nhân vật phải nằm trong ô 1–${maxCharacters}.` });
          return;
        }
        const mapId = isValidMapId(body.mapId) ? body.mapId : null;
        const sourceKind =
          typeof body.sourceKind === "string" && VALID_LOOT_SOURCE_KINDS.has(body.sourceKind as LootSourceKind)
            ? (body.sourceKind as LootSourceKind)
            : null;
        const sourceId = typeof body.sourceId === "string" ? body.sourceId.trim() : "";
        if (!mapId || !sourceKind || !sourceId || sourceId.length > 96) {
          respond(res, 400, { error: "mapId, sourceKind hoặc sourceId không hợp lệ." });
          return;
        }
        const rawLevel = body.playerLevel;
        if (typeof rawLevel !== "number" || !Number.isFinite(rawLevel) || rawLevel < 1 || rawLevel > 100) {
          respond(res, 400, { error: "playerLevel phải nằm trong khoảng 1–100." });
          return;
        }
        const playerLevel = Math.floor(rawLevel);
        if (body.luck !== undefined && (typeof body.luck !== "number" || !Number.isFinite(body.luck))) {
          respond(res, 400, { error: "Tham số luck phải là số hợp lệ." });
          return;
        }
        const luck = clampLuckRating(typeof body.luck === "number" ? body.luck : 0);
        let classId: ClassId | undefined;
        if (body.classId !== undefined) {
          if (typeof body.classId !== "string" || !VALID_CLASS_IDS.has(body.classId as ClassId)) {
            respond(res, 400, { error: "classId không hợp lệ." });
            return;
          }
          classId = body.classId as ClassId;
        }
        const activeGateway = findGatewayPeerByUserId(context.userId)?.gateway;
        if (activeGateway && activeGateway.mapId !== mapId) {
          respond(res, 409, { error: "Vị trí Gateway hiện tại không khớp với bản đồ nhận loot." });
          return;
        }
        const result = await executeServerLootRollForUser({
          userId: context.userId,
          characterSlot,
          idempotencyKey,
          mapId,
          sourceKind,
          sourceId,
          playerLevel,
          luck,
          classId,
          alreadyCleared: body.alreadyCleared === true,
          restoredBiome: body.restoredBiome === true,
        });
        respond(res, 200, result);
        return;
      }
      if (req.method === "GET" && (path === "/api/trades/history" || path === "/api/trade/history")) {
        const rawLimit = Number(requestUrl.searchParams.get("limit") ?? 50);
        const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 50;
        const logs = await tradeService.getTradeHistory(context.userId, limit);
        respond(res, 200, { logs });
        return;
      }
      if (req.method === "GET" && path === "/api/trade/active") {
        const session = await tradeService.getActiveSessionForUser(context.userId);
        respond(res, 200, { session });
        return;
      }
      if (req.method === "POST" && path === "/api/trade/invite") {
        const body: unknown = await readRequestBody(req, 4_096);
        if (!isRecord(body)) {
          respond(res, 400, { error: "Yêu cầu mời giao dịch không hợp lệ." });
          return;
        }
        if (body.bossActive === true) {
          throw new TradeServiceError("Không thể giao dịch khi đang giao chiến với Boss.", 409, "trade_boss_active");
        }
        if (body.inCombat === true) {
          throw new TradeServiceError("Không thể giao dịch khi đang trong chiến đấu.", 409, "trade_in_combat");
        }
        const partnerUserId = resolveTradePartnerUserId(context.userId, body);
        if (!partnerUserId) {
          respond(res, 404, { error: "Không tìm thấy người chơi trực tuyến để mời giao dịch.", code: "trade_player_offline" });
          return;
        }
        const idempotencyKey = typeof req.headers["idempotency-key"] === "string"
          ? req.headers["idempotency-key"]
          : undefined;
        const created = await tradeService.invite({
          initiatorUserId: context.userId,
          partnerUserId,
          idempotencyKey,
        });
        respond(res, 201, created);
        return;
      }
      const tradeRouteMatch = /^\/api\/trade\/([A-Za-z0-9_-]{1,64})(?:\/(respond|offer|lock|confirm|cancel))?$/.exec(path);
      if (tradeRouteMatch) {
        const tradeId = decodeURIComponent(tradeRouteMatch[1]!);
        const subAction = tradeRouteMatch[2];
        const headerIdempotency = typeof req.headers["idempotency-key"] === "string"
          ? req.headers["idempotency-key"]
          : undefined;

        if (!subAction && req.method === "GET") {
          const session = await tradeService.getSession(tradeId);
          if (!session) {
            respond(res, 404, { error: "Không tìm thấy phiên giao dịch.", code: "trade_not_found" });
            return;
          }
          if (session.initiator.userId !== context.userId && session.partner.userId !== context.userId) {
            respond(res, 403, { error: "Bạn không thuộc phiên giao dịch này.", code: "trade_forbidden" });
            return;
          }
          const logs = await tradeService.getAuditLogs(tradeId);
          respond(res, 200, { session, logs });
          return;
        }
        if (subAction === "respond" && req.method === "POST") {
          const body: unknown = await readRequestBody(req, 2_048);
          if (!isRecord(body) || typeof body.accept !== "boolean") {
            respond(res, 400, { error: "Tham số phản hồi giao dịch không hợp lệ." });
            return;
          }
          const out = await tradeService.respond({
            tradeId,
            actorUserId: context.userId,
            accept: body.accept,
            idempotencyKey: headerIdempotency,
          });
          respond(res, 200, out);
          return;
        }
        if (subAction === "offer" && req.method === "POST") {
          const body: unknown = await readRequestBody(req, 16_384);
          const items = isRecord(body) ? parseOfferItemsInput(body.items) : null;
          if (!isRecord(body) || !items || typeof body.gold !== "number") {
            respond(res, 400, { error: "Đề nghị giao dịch không hợp lệ." });
            return;
          }
          const expectedRevision = typeof body.expectedRevision === "number" ? body.expectedRevision : undefined;
          const out = await tradeService.setOffer({
            tradeId,
            actorUserId: context.userId,
            items,
            gold: body.gold,
            expectedRevision,
            idempotencyKey: headerIdempotency,
          });
          respond(res, 200, out);
          return;
        }
        if (subAction === "lock" && req.method === "POST") {
          const body: unknown = await readRequestBody(req, 2_048);
          if (!isRecord(body) || typeof body.expectedRevision !== "number") {
            respond(res, 400, { error: "expectedRevision không hợp lệ." });
            return;
          }
          if (body.locked === false) {
            const unlocked = await tradeService.unlockOffer({
              tradeId,
              actorUserId: context.userId,
              expectedRevision: body.expectedRevision,
              idempotencyKey: headerIdempotency,
            });
            const myRefund = unlocked.refundedSaves.find((r) => r.userId === context.userId);
            respond(res, 200, {
              session: unlocked.session,
              ...(myRefund
                ? {
                    actorSave: myRefund.save,
                    actorVersion: myRefund.version,
                    updatedAt: myRefund.updatedAt,
                    saveSync: {
                      tradeId,
                      save: myRefund.save,
                      version: myRefund.version,
                      updatedAt: myRefund.updatedAt,
                      reason: "escrow_refunded",
                    },
                  }
                : {}),
            });
            return;
          }
          const out = await tradeService.lockOffer({
            tradeId,
            actorUserId: context.userId,
            expectedRevision: body.expectedRevision,
            idempotencyKey: headerIdempotency,
          });
          respond(res, 200, {
            ...out,
            saveSync: {
              tradeId,
              save: out.actorSave,
              version: out.actorVersion,
              reason: "escrow_locked",
            },
          });
          return;
        }
        if (subAction === "confirm" && req.method === "POST") {
          const body: unknown = await readRequestBody(req, 2_048);
          if (!isRecord(body) || typeof body.expectedRevision !== "number") {
            respond(res, 400, { error: "expectedRevision không hợp lệ." });
            return;
          }
          if (!headerIdempotency) {
            respond(res, 400, { error: "Idempotency-Key phải là UUID hợp lệ.", code: "invalid_idempotency_key" });
            return;
          }
          const out = await tradeService.confirmTrade({
            tradeId,
            actorUserId: context.userId,
            expectedRevision: body.expectedRevision,
            idempotencyKey: headerIdempotency,
          });
          const isInit = out.session.initiator.userId === context.userId;
          const mySave = isInit ? out.initiatorSave : out.partnerSave;
          const myVer = isInit ? out.initiatorVersion : out.partnerVersion;
          respond(res, 200, {
            settled: out.settled,
            session: out.session,
            ...(out.settled && mySave && typeof myVer === "number"
              ? {
                  saveSync: {
                    tradeId,
                    save: mySave,
                    version: myVer,
                    reason: "trade_settled",
                  },
                }
              : {}),
          });
          return;
        }
        if (subAction === "cancel" && req.method === "POST") {
          const body: unknown = await readRequestBody(req, 2_048).catch(() => ({}));
          const reason = isRecord(body) && typeof body.reason === "string" ? body.reason : undefined;
          const out = await tradeService.cancelTrade({
            tradeId,
            actorUserId: context.userId,
            reason,
            idempotencyKey: headerIdempotency,
          });
          const myRefund = out.refundedSaves.find((r) => r.userId === context.userId);
          respond(res, 200, {
            session: out.session,
            ...(myRefund
              ? {
                  saveSync: {
                    tradeId,
                    save: myRefund.save,
                    version: myRefund.version,
                    updatedAt: myRefund.updatedAt,
                    reason: "escrow_refunded",
                  },
                }
              : {}),
          });
          return;
        }
      }
      if (req.method === "GET" && path === "/api/guilds/me") {
        const [myGuild, pendingInvites] = await Promise.all([
          guildService.getPlayerGuild(context.userId),
          guildService.getPlayerInvites(context.userId),
        ]);
        respond(res, 200, {
          guild: myGuild?.guild ?? null,
          member: myGuild?.member ?? null,
          buffs: myGuild?.buffs ?? null,
          pendingInvites,
        });
        return;
      }
      if (req.method === "POST" && path === "/api/guilds") {
        const idempotencyKey = req.headers["idempotency-key"];
        if (typeof idempotencyKey !== "string" || !isUuid(idempotencyKey)) {
          respond(res, 400, { error: "Idempotency-Key phải là UUID hợp lệ.", code: "invalid_uuid" });
          return;
        }
        const body: unknown = await readRequestBody(req, 4_096);
        if (!isRecord(body) || typeof body.name !== "string" || typeof body.tag !== "string") {
          respond(res, 400, { error: "Tên và Tag bang hội không hợp lệ." });
          return;
        }
        const created = await guildService.createGuild({
          userId: context.userId,
          characterSlot: typeof body.characterSlot === "number" ? body.characterSlot : 1,
          idempotencyKey,
          name: body.name,
          tag: body.tag,
          emblem: isRecord(body.emblem) ? (body.emblem as Partial<GuildEmblem>) : undefined,
          joinMode: typeof body.joinMode === "string" ? (body.joinMode as GuildJoinMode) : undefined,
          minLevel: typeof body.minLevel === "number" ? body.minLevel : undefined,
          motd: typeof body.motd === "string" ? body.motd : undefined,
        });
        const cleanedSave = sanitizeSaveData(created.saveRecord.save);
        const peer = findGatewayPeerByUserId(context.userId);
        if (peer && cleanedSave && peer.ws.readyState === WebSocket.OPEN) {
          sendTo(peer.ws, {
            op: "save_sync",
            save: cleanedSave,
            version: created.saveRecord.version,
            updatedAt: created.saveRecord.updatedAt,
            reason: "guild_create",
            guildId: created.guild.id,
          });
        }
        respond(res, 201, {
          guild: created.guild,
          member: created.member,
          buffs: created.buffs,
          save: created.saveRecord.save,
          version: created.saveRecord.version,
          updatedAt: created.saveRecord.updatedAt,
        });
        return;
      }
      const guildActionMatch =
        /^\/api\/guilds\/([A-Za-z0-9_-]{1,64})(?:\/(apply|invite|respond|kick|promote|demote|role|transfer|leave|logs|vault|missions)|\/applications\/([A-Za-z0-9_-]{1,64})\/respond|\/missions\/([A-Za-z0-9:_-]{1,96})\/claim)?$/.exec(
          path
        );
      if (
        guildActionMatch &&
        guildActionMatch[1] !== "me" &&
        guildActionMatch[1] !== "rankings"
      ) {
        const guildId = decodeURIComponent(guildActionMatch[1]!);
        const subAction = guildActionMatch[2];
        const pathApplicationId = guildActionMatch[3]
          ? decodeURIComponent(guildActionMatch[3])
          : undefined;
        const pathMissionId = guildActionMatch[4]
          ? decodeURIComponent(guildActionMatch[4])
          : undefined;
        const headerIdempotency =
          typeof req.headers["idempotency-key"] === "string"
            ? req.headers["idempotency-key"]
            : undefined;

        if (!subAction && !pathApplicationId && !pathMissionId && req.method === "PATCH") {
          const body: unknown = await readRequestBody(req, 4_096);
          if (!isRecord(body)) {
            respond(res, 400, { error: "Cài đặt bang hội không hợp lệ." });
            return;
          }
          const updated = await guildService.updateSettings({
            actorId: context.userId,
            guildId,
            motd: typeof body.motd === "string" ? body.motd : undefined,
            emblem: isRecord(body.emblem) ? (body.emblem as Partial<GuildEmblem>) : undefined,
            joinMode: typeof body.joinMode === "string" ? (body.joinMode as GuildJoinMode) : undefined,
            minLevel: typeof body.minLevel === "number" ? body.minLevel : undefined,
          });
          respond(res, 200, updated);
          return;
        }
        if (!subAction && !pathApplicationId && !pathMissionId && req.method === "DELETE") {
          if (!headerIdempotency || !isUuid(headerIdempotency)) {
            respond(res, 400, { error: "Idempotency-Key phải là UUID hợp lệ.", code: "invalid_uuid" });
            return;
          }
          const disbanded = await guildService.disbandGuild({
            actorId: context.userId,
            guildId,
            idempotencyKey: headerIdempotency,
          });
          respond(res, 200, {
            disbanded: true,
            guildId: disbanded.guildId,
            guildName: disbanded.guildName,
            guildTag: disbanded.guildTag,
          });
          return;
        }
        if (subAction === "apply" && req.method === "POST") {
          const body: unknown = await readRequestBody(req, 2_048).catch(() => ({}));
          const message = isRecord(body) && typeof body.message === "string" ? body.message : "";
          const out = await guildService.applyToGuild({
            userId: context.userId,
            guildId,
            message,
          });
          respond(res, 200, out);
          return;
        }
        if (subAction === "invite" && req.method === "POST") {
          const body: unknown = await readRequestBody(req, 2_048);
          if (!isRecord(body)) {
            respond(res, 400, { error: "Yêu cầu mời vào bang hội không hợp lệ." });
            return;
          }
          const targetUserId =
            typeof body.userId === "string"
              ? body.userId
              : typeof body.targetUserId === "string"
                ? body.targetUserId
                : undefined;
          const targetUsername =
            typeof body.username === "string"
              ? body.username
              : typeof body.targetUsername === "string"
                ? body.targetUsername
                : undefined;
          const invite = await guildService.invitePlayer({
            actorId: context.userId,
            guildId,
            targetUserId,
            targetUsername,
            message: typeof body.message === "string" ? body.message : undefined,
          });
          respond(res, 201, invite);
          return;
        }
        if ((subAction === "respond" || pathApplicationId) && req.method === "POST") {
          const body: unknown = await readRequestBody(req, 2_048);
          if (!isRecord(body)) {
            respond(res, 400, { error: "Tham số phản hồi không hợp lệ." });
            return;
          }
          const applicationId =
            pathApplicationId ??
            (typeof body.applicationId === "string" ? body.applicationId : "");
          if (!applicationId) {
            respond(res, 400, { error: "Thiếu applicationId." });
            return;
          }
          const isApplicationReview =
            body.kind === "application" ||
            (body.kind !== "invite" && (Boolean(pathApplicationId) || typeof body.approve === "boolean"));
          if (isApplicationReview) {
            const approve =
              typeof body.approve === "boolean"
                ? body.approve
                : typeof body.accept === "boolean"
                  ? body.accept
                  : null;
            if (approve === null) {
              respond(res, 400, { error: "Thiếu cờ approve/accept." });
              return;
            }
            const out = await guildService.reviewApplication({
              actorId: context.userId,
              guildId,
              applicationId,
              approve,
            });
            respond(res, 200, out);
            return;
          }
          if (typeof body.accept !== "boolean") {
            respond(res, 400, { error: "Thiếu cờ accept." });
            return;
          }
          const out = await guildService.respondToInvite({
            userId: context.userId,
            applicationId,
            accept: body.accept,
          });
          respond(res, 200, out);
          return;
        }
        if (subAction === "kick" && req.method === "POST") {
          const body: unknown = await readRequestBody(req, 2_048);
          if (!isRecord(body) || typeof body.targetUserId !== "string" || !body.targetUserId) {
            respond(res, 400, { error: "Thiếu targetUserId cần trục xuất." });
            return;
          }
          const out = await guildService.kickMember({
            actorId: context.userId,
            guildId,
            targetUserId: body.targetUserId,
            reason: typeof body.reason === "string" ? body.reason : undefined,
          });
          respond(res, 200, out);
          return;
        }
        if (
          (subAction === "promote" || subAction === "demote" || subAction === "role") &&
          req.method === "POST"
        ) {
          const body: unknown = await readRequestBody(req, 2_048);
          if (
            !isRecord(body) ||
            typeof body.targetUserId !== "string" ||
            !body.targetUserId ||
            typeof body.nextRole !== "string"
          ) {
            respond(res, 400, { error: "Thiếu targetUserId hoặc nextRole." });
            return;
          }
          const out = await guildService.promoteOrDemoteMember({
            actorId: context.userId,
            guildId,
            targetUserId: body.targetUserId,
            nextRole: body.nextRole as GuildRole,
          });
          respond(res, 200, out);
          return;
        }
        if (subAction === "transfer" && req.method === "POST") {
          if (!headerIdempotency || !isUuid(headerIdempotency)) {
            respond(res, 400, { error: "Idempotency-Key phải là UUID hợp lệ.", code: "invalid_uuid" });
            return;
          }
          const body: unknown = await readRequestBody(req, 2_048);
          if (!isRecord(body) || typeof body.targetUserId !== "string" || !body.targetUserId) {
            respond(res, 400, { error: "Thiếu targetUserId nhận quyền Bang Chủ." });
            return;
          }
          const out = await guildService.transferLeadership({
            actorId: context.userId,
            guildId,
            targetUserId: body.targetUserId,
            idempotencyKey: headerIdempotency,
          });
          respond(res, 200, out);
          return;
        }
        if (subAction === "leave" && req.method === "POST") {
          const out = await guildService.leaveGuild({
            userId: context.userId,
            guildId,
          });
          respond(res, 200, out);
          return;
        }
        if (subAction === "logs" && req.method === "GET") {
          const limitRaw = Number(requestUrl.searchParams.get("limit") ?? 30);
          const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(100, Math.floor(limitRaw))) : 30;
          const offsetRaw = Number(requestUrl.searchParams.get("offset") ?? 0);
          const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.floor(offsetRaw)) : 0;
          const action = requestUrl.searchParams.get("action") ?? undefined;
          const logs = await guildService.getGuildLogs({
            actorId: context.userId,
            guildId,
            limit,
            offset,
            action,
          });
          respond(res, 200, { logs });
          return;
        }
        if (subAction === "vault" && req.method === "GET") {
          const snap = await guildVaultService.getVaultSnapshot(guildId, context.userId);
          respond(res, 200, formatVaultSnapshotDto(snap));
          return;
        }
        if (subAction === "vault" && req.method === "POST") {
          if (!headerIdempotency || !isUuid(headerIdempotency)) {
            respond(res, 400, { error: "Idempotency-Key phải là UUID hợp lệ.", code: "invalid_uuid" });
            return;
          }
          const body: unknown = await readRequestBody(req, 8_192);
          if (!isRecord(body) || typeof body.action !== "string") {
            respond(res, 400, { error: "Thao tác Kho Bang không hợp lệ." });
            return;
          }
          const characterSlot = typeof body.characterSlot === "number" ? body.characterSlot : 1;
          let transferResult;
          if (body.action === "deposit_item") {
            const itemUid =
              typeof body.uid === "string"
                ? body.uid
                : typeof body.itemUid === "string"
                  ? body.itemUid
                  : "";
            transferResult = await guildVaultService.depositItem({
              guildId,
              userId: context.userId,
              characterSlot,
              itemUid,
              defId: typeof body.defId === "string" ? body.defId : undefined,
              qty: typeof body.qty === "number" ? body.qty : undefined,
              idempotencyKey: headerIdempotency,
              actorName: context.username,
            });
          } else if (body.action === "withdraw_item") {
            const itemUid =
              typeof body.vaultItemId === "string"
                ? body.vaultItemId
                : typeof body.itemUid === "string"
                  ? body.itemUid
                  : typeof body.uid === "string"
                    ? body.uid
                    : "";
            transferResult = await guildVaultService.withdrawItem({
              guildId,
              userId: context.userId,
              characterSlot,
              itemUid,
              qty: typeof body.qty === "number" ? body.qty : undefined,
              idempotencyKey: headerIdempotency,
              actorName: context.username,
            });
          } else if (body.action === "deposit_gold") {
            const amount =
              typeof body.amount === "number"
                ? body.amount
                : typeof body.goldAmount === "number"
                  ? body.goldAmount
                  : 0;
            transferResult = await guildVaultService.depositGold({
              guildId,
              userId: context.userId,
              characterSlot,
              amount,
              idempotencyKey: headerIdempotency,
              actorName: context.username,
            });
          } else if (body.action === "withdraw_gold") {
            const amount =
              typeof body.amount === "number"
                ? body.amount
                : typeof body.goldAmount === "number"
                  ? body.goldAmount
                  : 0;
            transferResult = await guildVaultService.withdrawGold({
              guildId,
              userId: context.userId,
              characterSlot,
              amount,
              idempotencyKey: headerIdempotency,
              actorName: context.username,
            });
          } else {
            respond(res, 400, { error: "Hành động Kho Bang không được hỗ trợ.", code: "vault_invalid_action" });
            return;
          }

          const actorPeer = findGatewayPeerByUserId(context.userId);
          const cleanedSave = sanitizeSaveData(transferResult.save);
          if (actorPeer && cleanedSave && actorPeer.ws.readyState === WebSocket.OPEN) {
            sendTo(actorPeer.ws, {
              op: "save_sync",
              save: cleanedSave,
              version: transferResult.version,
              updatedAt: transferResult.updatedAt,
              reason: "guild_vault",
              guildId,
            });
          }
          if (!transferResult.replayed) {
            const details = await guildService.getGuildDetails(guildId, context.userId);
            const memberIds = details?.members.map((m) => m.userId) ?? [context.userId];
            let rawVaultEvent: string | null = null;
            for (const targetUserId of memberIds) {
              const memberPeer = findGatewayPeerByUserId(targetUserId);
              if (!memberPeer || memberPeer.ws.readyState !== WebSocket.OPEN) continue;
              rawVaultEvent ??= JSON.stringify({
                op: "guild_event",
                event: {
                  type: "vault_updated",
                  guildId,
                  ...(details?.guild.name ? { guildName: details.guild.name } : {}),
                  ...(details?.guild.tag ? { guildTag: details.guild.tag } : {}),
                  actorId: context.userId,
                  summary: `${context.username} vừa thực hiện giao dịch Kho Bang (${transferResult.action}).`,
                  at: transferResult.updatedAt,
                  data: { action: transferResult.action },
                },
              } satisfies WsServerToClientMsg);
              sendRaw(memberPeer.ws, rawVaultEvent);
            }
          }

          const snap = await guildVaultService.getVaultSnapshot(guildId, context.userId);
          respond(res, 200, {
            vault: formatVaultSnapshotDto(snap),
            save: transferResult.save,
            version: transferResult.version,
            updatedAt: transferResult.updatedAt,
            replayed: transferResult.replayed,
          });
          return;
        }
        if (subAction === "missions" && req.method === "GET") {
          const board = await guildMissionService.getGuildMissions(guildId, context.userId);
          const missions = [
            ...board.daily.map((m) => formatMissionDto(guildId, m)),
            ...board.weekly.map((m) => formatMissionDto(guildId, m)),
          ];
          respond(res, 200, {
            guildId,
            periodKeys: { daily: board.dailyKey, weekly: board.weeklyKey },
            nextDailyResetAtMs: board.nextDailyResetAtMs,
            nextWeeklyResetAtMs: board.nextWeeklyResetAtMs,
            daily: board.daily.map((m) => formatMissionDto(guildId, m)),
            weekly: board.weekly.map((m) => formatMissionDto(guildId, m)),
            missions,
          });
          return;
        }
        if ((subAction === "missions" || pathMissionId) && req.method === "POST") {
          if (!headerIdempotency || !isUuid(headerIdempotency)) {
            respond(res, 400, { error: "Idempotency-Key phải là UUID hợp lệ.", code: "invalid_uuid" });
            return;
          }
          const body: unknown = await readRequestBody(req, 2_048).catch(() => ({}));
          const rawMissionId =
            pathMissionId ??
            (isRecord(body) && typeof body.missionId === "string"
              ? body.missionId
              : isRecord(body) && typeof body.missionDefId === "string"
                ? body.missionDefId
                : "");
          if (!rawMissionId) {
            respond(res, 400, { error: "Thiếu missionId cần nhận thưởng." });
            return;
          }
          const parts = rawMissionId.split(":");
          const missionDefId = parts.length >= 3 ? parts.slice(2).join(":") : rawMissionId;
          const periodKey =
            isRecord(body) && typeof body.periodKey === "string"
              ? body.periodKey
              : parts.length >= 3
                ? parts[1]
                : undefined;

          const beforeDetails = await guildService.getGuildDetails(guildId, context.userId);
          const previousLevel = beforeDetails?.guild.level ?? 1;
          const claimed = await guildMissionService.claimMissionReward({
            guildId,
            userId: context.userId,
            missionDefId,
            periodKey,
            idempotencyKey: headerIdempotency,
          });
          const afterDetails = await guildService.getGuildDetails(guildId, context.userId);
          const leveledUp = (afterDetails?.guild.level ?? claimed.guildLevel) > previousLevel;

          if (!claimed.replayed && afterDetails) {
            let rawClaimEvent: string | null = null;
            let rawLevelEvent: string | null = null;
            for (const member of afterDetails.members) {
              const memberPeer = findGatewayPeerByUserId(member.userId);
              if (!memberPeer || memberPeer.ws.readyState !== WebSocket.OPEN) continue;
              rawClaimEvent ??= JSON.stringify({
                op: "guild_event",
                event: {
                  type: "mission_claimed",
                  guildId,
                  guildName: afterDetails.guild.name,
                  guildTag: afterDetails.guild.tag,
                  actorId: context.userId,
                  summary: `${context.username} đã nhận thưởng nhiệm vụ bang "${claimed.mission.title}".`,
                  at: claimed.claimedAt,
                  data: {
                    missionDefId: claimed.mission.missionDefId,
                    rewardGuildXp: claimed.rewardGuildXp,
                    rewardGuildGold: claimed.rewardGuildGold,
                  },
                },
              } satisfies WsServerToClientMsg);
              sendRaw(memberPeer.ws, rawClaimEvent);
              if (leveledUp) {
                rawLevelEvent ??= JSON.stringify({
                  op: "guild_event",
                  event: {
                    type: "guild_level_up",
                    guildId,
                    guildName: afterDetails.guild.name,
                    guildTag: afterDetails.guild.tag,
                    actorId: context.userId,
                    summary: `Bang hội [${afterDetails.guild.tag}] đã thăng lên cấp ${afterDetails.guild.level}!`,
                    at: claimed.claimedAt,
                    data: {
                      previousLevel,
                      newLevel: afterDetails.guild.level,
                      buffs: afterDetails.buffs,
                    },
                  },
                } satisfies WsServerToClientMsg);
                sendRaw(memberPeer.ws, rawLevelEvent);
              }
            }
          }

          respond(res, 200, {
            guild: afterDetails?.guild ?? null,
            mission: formatMissionDto(guildId, claimed.mission),
            leveledUp,
            replayed: claimed.replayed,
          });
          return;
        }
      }

      // ======================================================================
      // PHASE A: MAILBOX & REWARD DELIVERY ENDPOINTS
      // ======================================================================
      if (path.startsWith("/api/mailbox")) {
        if (!management) {
          respond(res, 503, { error: "Hệ thống Hòm Thư chưa sẵn sàng." });
          return;
        }
        const mbRate = mailboxLimiter.consume(context.userId);
        if (!mbRate.allowed) {
          res.setHeader("Retry-After", String(mbRate.retryAfterSec));
          respond(res, 429, { error: "Bạn thao tác Hòm Thư quá nhanh. Vui lòng chờ giây lát." });
          return;
        }
        if (req.method === "GET" && path === "/api/mailbox") {
          const mailbox = await management.getPlayerMailbox(context.userId);
          respond(res, 200, mailbox);
          return;
        }
        if (req.method === "GET" && path === "/api/mailbox/history") {
          const history = (await repository.listMailboxClaimLogs?.(context.userId, 50)) ?? [];
          respond(res, 200, { history });
          return;
        }
        if (req.method === "POST" && path === "/api/mailbox/claim-all") {
          const idempotencyKey = req.headers["idempotency-key"];
          if (typeof idempotencyKey !== "string" || !isUuid(idempotencyKey)) {
            respond(res, 400, { error: "Idempotency-Key phải là UUID hợp lệ." });
            return;
          }
          const result = await management.claimAllPlayerMails(context.userId, context.username, idempotencyKey);
          respond(res, 200, result);
          return;
        }
        if (req.method === "POST" && path === "/api/mailbox/delete-read") {
          const deletedCount = await management.deletePlayerReadClaimedMails(context.userId);
          respond(res, 200, { deletedCount });
          return;
        }
        const readMatch = /^\/api\/mailbox\/([A-Za-z0-9-]+)\/read$/.exec(path);
        if (req.method === "POST" && readMatch) {
          const mail = await management.markPlayerMailRead(context.userId, readMatch[1]);
          respond(res, 200, { mail });
          return;
        }
        const claimMatch = /^\/api\/mailbox\/([A-Za-z0-9-]+)\/claim$/.exec(path);
        if (req.method === "POST" && claimMatch) {
          const idempotencyKey = req.headers["idempotency-key"];
          if (typeof idempotencyKey !== "string" || !isUuid(idempotencyKey)) {
            respond(res, 400, { error: "Idempotency-Key phải là UUID hợp lệ." });
            return;
          }
          let attachmentIds: string[] | undefined;
          const contentLen = Number(req.headers["content-length"] ?? 0);
          if (contentLen > 0) {
            const body: unknown = await readRequestBody(req, 4_096);
            if (isRecord(body) && Array.isArray(body.attachmentIds)) {
              attachmentIds = body.attachmentIds.filter((x): x is string => typeof x === "string");
            }
          }
          const result = await management.claimPlayerMail(
            context.userId,
            context.username,
            claimMatch[1],
            idempotencyKey,
            attachmentIds
          );
          respond(res, 200, result);
          return;
        }
        const deleteMatch = /^\/api\/mailbox\/([A-Za-z0-9-]+)$/.exec(path);
        if (req.method === "DELETE" && deleteMatch) {
          await management.deletePlayerMail(context.userId, deleteMatch[1]);
          respond(res, 200, { deleted: true, id: deleteMatch[1] });
          return;
        }
      }

      // ======================================================================
      // PHASE 7: LIVEOPS MAILBOX, ATTENDANCE, EVENTS & GIFT CODES
      // ======================================================================
      const parseMailboxClaimParams = async (): Promise<{ idempotencyKey: string; characterSlot: number } | null> => {
        const idempotencyKey = req.headers["idempotency-key"];
        if (typeof idempotencyKey !== "string" || !isUuid(idempotencyKey)) {
          respond(res, 400, {
            error: "Idempotency-Key phải là UUID hợp lệ.",
            code: "MAIL_INVALID_INPUT",
          });
          return null;
        }
        const body = await readOptionalJsonBody(req, 2_048);
        const slotRaw = isRecord(body) && body.slot !== undefined
          ? body.slot
          : (requestUrl.searchParams.get("slot") ?? 1);
        const characterSlot = Number(slotRaw);
        if (!Number.isInteger(characterSlot) || characterSlot < 1 || characterSlot > maxCharacters) {
          respond(res, 400, {
            error: `Nhân vật phải nằm trong ô 1–${maxCharacters}.`,
            code: "MAIL_INVALID_INPUT",
          });
          return null;
        }
        return { idempotencyKey, characterSlot };
      };
      if (req.method === "GET" && path === "/api/mail") {
        const includeExpired =
          requestUrl.searchParams.get("includeExpired") === "1" ||
          requestUrl.searchParams.get("includeExpired") === "true";
        const result = await mailboxService.listMail(context.userId, undefined, { includeExpired });
        respond(res, 200, result);
        return;
      }
      if (req.method === "POST" && path === "/api/mail/claim-all") {
        const claimParams = await parseMailboxClaimParams();
        if (!claimParams) return;
        const result = await mailboxService.claimAllEligible(
          context.userId,
          claimParams.idempotencyKey,
          undefined,
          claimParams.characterSlot
        );
        if (
          result.claimedMailCount > 0 ||
          result.totalClaimedGold > 0 ||
          result.totalClaimedItems.length > 0 ||
          result.results.some((entry) => entry.transferred)
        ) {
          pushGatewaySaveSync(context.userId, result.save, result.version, "mailbox", mailboxClock());
        }
        respond(res, 200, result);
        return;
      }
      const mailRouteMatch = /^\/api\/mail\/([^/]+)\/(read|claim)$/.exec(path);
      if (req.method === "POST" && mailRouteMatch) {
        const mailId = decodeURIComponent(mailRouteMatch[1]!);
        const mailAction = mailRouteMatch[2];
        if (mailAction === "read") {
          const mail = await mailboxService.markRead(context.userId, mailId);
          respond(res, 200, { mail });
          return;
        }
        const claimParams = await parseMailboxClaimParams();
        if (!claimParams) return;
        const result = await mailboxService.claimMail(
          context.userId,
          mailId,
          claimParams.idempotencyKey,
          undefined,
          claimParams.characterSlot
        );
        if (result.transferred) {
          pushGatewaySaveSync(context.userId, result.save, result.version, "mailbox", mailboxClock());
        }
        respond(res, 200, result);
        return;
      }
      const resolveAttendanceClassId = async (
        userId: string,
        characterSlot: number,
        requestedClassId: unknown
      ): Promise<ClassId> => {
        if (requestedClassId !== undefined && requestedClassId !== null && requestedClassId !== "") {
          if (typeof requestedClassId !== "string" || !isValidAttendanceClassId(requestedClassId)) {
            throw new AttendanceError(400, "ClassId không hợp lệ.", "INVALID_INPUT");
          }
          return requestedClassId;
        }
        const saveRec = await repository.getSave(userId, characterSlot);
        const savedClass = saveRec?.save.classId;
        return savedClass && isValidAttendanceClassId(savedClass) ? savedClass : "prism_knight";
      };
      if (req.method === "GET" && path === "/api/attendance") {
        const slotRaw = requestUrl.searchParams.get("slot") ?? 1;
        const characterSlot = Number(slotRaw);
        if (!Number.isInteger(characterSlot) || characterSlot < 1 || characterSlot > maxCharacters) {
          respond(res, 400, {
            error: `Nhân vật phải nằm trong ô 1–${maxCharacters}.`,
            code: "INVALID_INPUT",
          });
          return;
        }
        const cycleId = requestUrl.searchParams.get("cycleId") ?? undefined;
        const classId = await resolveAttendanceClassId(
          context.userId,
          characterSlot,
          requestUrl.searchParams.get("classId") ?? undefined
        );
        const status = await attendanceService.getAttendanceStatus(context.userId, classId, {
          cycleId,
          characterSlot,
        });
        respond(res, 200, status);
        return;
      }
      if (req.method === "POST" && path === "/api/attendance/claim") {
        const idempotencyKey = req.headers["idempotency-key"];
        if (typeof idempotencyKey !== "string" || !isUuid(idempotencyKey)) {
          respond(res, 400, {
            error: "Idempotency-Key phải là UUID hợp lệ.",
            code: "INVALID_IDEMPOTENCY_KEY",
          });
          return;
        }
        const body = await readRequestBody(req, 4_096);
        if (!isRecord(body)) {
          respond(res, 400, { error: "Yêu cầu điểm danh không hợp lệ.", code: "INVALID_INPUT" });
          return;
        }
        const slotRaw = body.slot ?? requestUrl.searchParams.get("slot") ?? 1;
        const characterSlot = Number(slotRaw);
        if (!Number.isInteger(characterSlot) || characterSlot < 1 || characterSlot > maxCharacters) {
          respond(res, 400, {
            error: `Nhân vật phải nằm trong ô 1–${maxCharacters}.`,
            code: "INVALID_INPUT",
          });
          return;
        }
        const classId = await resolveAttendanceClassId(context.userId, characterSlot, body.classId);
        const cycleId = typeof body.cycleId === "string" ? body.cycleId : undefined;
        const result = await attendanceService.claimDay({
          userId: context.userId,
          classId,
          dayIndex: body.dayIndex as number,
          kind: body.kind as AttendanceClaimKind,
          idempotencyKey,
          cycleId,
          characterSlot,
        });
        if (result.save && typeof result.version === "number") {
          pushGatewaySaveSync(
            context.userId,
            result.save,
            result.version,
            "attendance_catchup",
            attendanceClock()
          );
        }
        respond(res, 200, result);
        return;
      }
      if (req.method === "GET" && path === "/api/events/active") {
        const events = await eventService.getActiveEventsForPlayer(context.userId);
        respond(res, 200, { events });
        return;
      }
      const eventClaimMatch = /^\/api\/events\/([^/]+)\/(tasks|milestones)\/([^/]+)\/claim$/.exec(path);
      if (req.method === "POST" && eventClaimMatch) {
        const idempotencyKey = req.headers["idempotency-key"];
        if (typeof idempotencyKey !== "string" || !isUuid(idempotencyKey)) {
          respond(res, 400, {
            error: "Idempotency-Key phải là UUID hợp lệ.",
            code: "invalid_idempotency_key",
          });
          return;
        }
        await readOptionalJsonBody(req, 2_048);
        const eventId = decodeURIComponent(eventClaimMatch[1]!);
        const claimKind = eventClaimMatch[2];
        const targetId = decodeURIComponent(eventClaimMatch[3]!);
        const result =
          claimKind === "tasks"
            ? await eventService.claimTask({
                userId: context.userId,
                eventId,
                taskId: targetId,
                idempotencyKey,
              })
            : await eventService.claimMilestone({
                userId: context.userId,
                eventId,
                milestoneId: targetId,
                idempotencyKey,
              });
        respond(res, 200, result);
        return;
      }
      const eventShopMatch = /^\/api\/events\/([^/]+)\/shop\/([^/]+)\/buy$/.exec(path);
      if (req.method === "POST" && eventShopMatch) {
        const idempotencyKey = req.headers["idempotency-key"];
        if (typeof idempotencyKey !== "string" || !isUuid(idempotencyKey)) {
          respond(res, 400, {
            error: "Idempotency-Key phải là UUID hợp lệ.",
            code: "invalid_idempotency_key",
          });
          return;
        }
        const body = await readOptionalJsonBody(req, 4_096);
        const rawQty = isRecord(body) && body.quantity !== undefined ? body.quantity : 1;
        const eventId = decodeURIComponent(eventShopMatch[1]!);
        const offerId = decodeURIComponent(eventShopMatch[2]!);
        const result = await eventService.buyShopOffer({
          userId: context.userId,
          eventId,
          offerId,
          quantity: typeof rawQty === "number" ? rawQty : Number(rawQty),
          idempotencyKey,
        });
        respond(res, 200, result);
        return;
      }
      if (req.method === "POST" && path === "/api/giftcodes/redeem") {
        const idempotencyKey = req.headers["idempotency-key"];
        if (typeof idempotencyKey !== "string" || !isUuid(idempotencyKey)) {
          respond(res, 400, {
            error: "Idempotency-Key phải là UUID hợp lệ.",
            errorCode: "GIFT_CODE_INVALID_INPUT",
          });
          return;
        }
        const body = await readOptionalJsonBody(req, 2_048);
        const slotRaw = isRecord(body) && body.slot !== undefined ? body.slot : 1;
        const result = await giftCodeService.redeemCode({
          userId: context.userId,
          code: isRecord(body) && typeof body.code === "string" ? body.code : "",
          idempotencyKey,
          ipOrKey: req.socket.remoteAddress ?? "",
          characterSlot: Number(slotRaw),
        });
        respond(res, 200, result);
        return;
      }

      respond(res, 404, { error: "Not found." });
    } catch (error) {
      if (error instanceof GiftCodeServiceError) {
        if (error.retryAfterSeconds !== undefined) {
          res.setHeader("Retry-After", String(error.retryAfterSeconds));
        }
        respond(res, error.statusCode, {
          error: error.message,
          errorCode: error.errorCode,
          ...(error.retryAfterSeconds !== undefined ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
        });
        return;
      }
      if (error instanceof EventServiceError) {
        respond(res, error.statusCode, { error: error.message, code: error.code });
        return;
      }
      if (error instanceof AttendanceError) {
        respond(res, error.statusCode, { error: error.message, code: error.code });
        return;
      }
      if (error instanceof MailboxError) {
        respond(res, error.statusCode, { error: error.message, code: error.code });
        return;
      }
      if (error instanceof GuildVaultMissionError) {
        respond(res, error.statusCode, { error: error.message, code: error.code });
        return;
      }
      if (error instanceof GuildServiceError) {
        respond(res, error.statusCode, { error: error.message, code: error.code });
        return;
      }
      if (error instanceof TradeServiceError) {
        respond(res, error.statusCode, { error: error.message, code: error.code });
        return;
      }
      if (error instanceof PlayerDataError) {
        respond(res, error.statusCode, { error: error.message });
        return;
      }
      const requestStatus = statusCodeFrom(error);
      if (requestStatus) {
        respond(res, requestStatus, { error: error instanceof Error ? error.message : "Request failed." });
        return;
      }
      console.error("Player API request failed:", error);
      await management?.recordSystemEvent({
        severity: "error",
        category: "system_error",
        message: error instanceof Error ? error.message : "Unknown server error",
        metadata: { method: req.method, path },
      });
      respond(res, 500, { error: "Yêu cầu không thể hoàn tất. Vui lòng thử lại." });
    }
  };

  const httpServer = http.createServer((req, res) => {
    void handleHttp(req, res);
  });

  const wss = new WebSocketServer({
    server: httpServer,
    maxPayload: 64 * 1024,
    perMessageDeflate: false,
    verifyClient: ({ origin, req }, callback) => {
      const headerOrigin = origin ?? req.headers.origin;
      if (typeof headerOrigin === "string" && !isOriginAllowed(headerOrigin)) {
        callback(false, 403, "Origin is not allowed.");
        return;
      }
      callback(true);
    },
  });

  wssRef = wss;

  const onlineCount = (serverId: string): number =>
    gatewayPeersByServer.get(serverId)?.size ?? 0;
  const serverSummary = (serverId: string): GameServerSummary | null => {
    const config = GAME_SERVER_BY_ID.get(serverId);
    if (!config) return null;
    const onlinePlayers = onlineCount(serverId);
    return {
      id: config.id,
      name: config.name,
      capacity: config.capacity,
      onlinePlayers,
      status: config.maintenance
        ? "maintenance"
        : onlinePlayers >= config.capacity
          ? "full"
          : onlinePlayers >= config.capacity * 0.75
            ? "busy"
            : "available",
    };
  };
  const chatHistoryKey = (
    serverId: string,
    channel: GatewayChatChannel,
    mapId: string,
    instanceId = ""
  ) => `${serverId}:${channel}:${channel === "area" ? `${mapId}:${instanceId}` : ""}`;
  const addChatHistory = (message: GatewayChatMessage) => {
    const key = chatHistoryKey(message.serverId, message.channel, message.mapId, message.instanceId ?? "");
    const history = chatHistory.get(key) ?? [];
    history.push(message);
    if (history.length > CHAT_HISTORY_LIMIT) history.splice(0, history.length - CHAT_HISTORY_LIMIT);
    chatHistory.delete(key);
    chatHistory.set(key, history);
    if (chatHistory.size > MAX_CHAT_CHANNELS) {
      for (const chKey of chatHistory.keys()) {
        if (chKey.includes(":area:")) {
          chatHistory.delete(chKey);
          if (chatHistory.size <= MAX_CHAT_CHANNELS) break;
        }
      }
    }
  };
  const sendGatewayError = (peer: ConnectedPeer, message: string) =>
    sendTo(peer.ws, { op: "gateway_error", message });
  const allocateMapInstance = (serverId: string, mapId: string, excludePeer?: ConnectedPeer): string => {
    const occupancy = new Map<string, number>();
    const mapPeers = gatewayPeersByServerMap.get(`${serverId}\0${mapId}`);
    if (mapPeers) {
      for (const candidate of mapPeers) {
        if (candidate === excludePeer) continue;
        const session = candidate.gateway;
        if (session) {
          occupancy.set(session.instanceId, (occupancy.get(session.instanceId) ?? 0) + 1);
        }
      }
    }
    for (let index = 1; ; index++) {
      const instanceId = `${mapId}:${index}`;
      if ((occupancy.get(instanceId) ?? 0) < MAX_MAP_INSTANCE_PLAYERS) return instanceId;
    }
  };
  const getInstancePlayers = (
    serverId: string,
    mapId: string,
    instanceId: string,
    excludePeer?: ConnectedPeer
  ): PlayerNetSnapshot[] => {
    const instancePeers = gatewayPeersByInstance.get(`${serverId}\0${mapId}\0${instanceId}`);
    if (!instancePeers || instancePeers.size === 0) return [];
    const players: PlayerNetSnapshot[] = [];
    for (const other of instancePeers) {
      if (other !== excludePeer && other.gateway?.player) {
        players.push(other.gateway.player);
      }
    }
    return players;
  };
  const gatewayMapSnapshot = (peer: ConnectedPeer, mapId: string, instanceId: string) => {
    const session = peer.gateway;
    if (!session) return;
    const worldMessages = chatHistory.get(chatHistoryKey(session.serverId, "world", "")) ?? [];
    const areaMessages =
      chatHistory.get(chatHistoryKey(session.serverId, "area", mapId, instanceId)) ?? [];
    const guildMessages = session.guildId
      ? guildChatRouter.getHistory(session.guildId, session.blockedUserIds, 50)
      : [];
    const players = getInstancePlayers(session.serverId, mapId, instanceId, peer);
    sendTo(peer.ws, {
      op: "gateway_map",
      mapId,
      instanceId,
      players,
      messages: [...worldMessages.slice(-50), ...areaMessages.slice(-50), ...guildMessages].sort((a, b) => a.sentAt - b.sentAt),
    });
  };
  const broadcastGateway = (
    serverId: string,
    mapId: string,
    message: WsServerToClientMsg,
    exceptPeer?: ConnectedPeer
  ) => {
    const isPresence = message.op === "gateway_presence";
    const targets = isPresence
      ? gatewayPeersByInstance.get(`${serverId}\0${mapId}\0${message.instanceId}`)
      : gatewayPeersByServerMap.get(`${serverId}\0${mapId}`);
    if (!targets || targets.size === 0) return;

    const sourceUserId = isPresence
      ? message.action === "upsert"
        ? message.player.id
        : message.playerId
      : null;
    const sourceSession = sourceUserId
      ? findGatewayPeerByUserId(sourceUserId)?.gateway
      : null;
    const nonCritical = isHighFreqNonCriticalWsMsg(message);
    let serialized: string | null = null;
    for (const target of targets) {
      const targetSession = target.gateway;
      if (target === exceptPeer || !targetSession) continue;
      if (
        sourceUserId &&
        isPresence &&
        message.action === "upsert" &&
        (targetSession.blockedUserIds.has(sourceUserId) ||
          sourceSession?.blockedUserIds.has(targetSession.userId))
      ) continue;
      if (canSendWsMessage(target.ws, nonCritical)) {
        serialized ??= JSON.stringify(message);
        target.ws.send(serialized);
      }
    }
  };
  refreshOnlinePeerGuildState = async (userId: string) => {
    const peer = findGatewayPeerByUserId(userId);
    if (!peer?.gateway) return;
    const pg = await guildService.getPlayerGuild(userId).catch(() => null);
    if (!peer.gateway) return;
    const prevGuildId = peer.gateway.guildId;
    const prevTag = peer.gateway.guildTag;
    const nextGuildId = pg?.guild.id ?? null;
    peer.gateway.guildId = nextGuildId;
    peer.gateway.guildTag = pg?.guild.tag ?? null;
    peer.gateway.guildRole = pg?.member.role ?? null;
    reindexGatewayPeerGuild(peer, prevGuildId, nextGuildId);
    if (peer.gateway.player && prevTag !== peer.gateway.guildTag) {
      if (peer.gateway.guildTag) {
        peer.gateway.player.guildTag = peer.gateway.guildTag;
      } else {
        delete peer.gateway.player.guildTag;
      }
      broadcastGateway(
        peer.gateway.serverId,
        peer.gateway.mapId,
        {
          op: "gateway_presence",
          action: "upsert",
          mapId: peer.gateway.mapId,
          instanceId: peer.gateway.instanceId,
          player: peer.gateway.player,
        },
        peer
      );
    }
  };
  const leaveGateway = (peer: ConnectedPeer, options?: { socketClosed?: boolean; superseded?: boolean }) => {
    const session = peer.gateway;
    if (!session) return;
    const disconnectSnapshot = buildGatewayTradeContext(session, false);
    unindexGatewayPeer(peer, session);
    peer.gateway = null;
    recentGatewayJoinAt.delete(session.userId);
    const active = activeAccountSessions.get(session.userId);
    if (active && active.gatewayPeer === peer) {
      active.gatewayPeer = null;
    }
    if (session.player) {
      broadcastGateway(session.serverId, session.mapId, {
        op: "gateway_presence",
        action: "remove",
        mapId: session.mapId,
        instanceId: session.instanceId,
        playerId: session.userId,
      });
    }
    if (options?.socketClosed) {
      disconnectedTradeContexts.delete(session.userId);
      disconnectedTradeContexts.set(session.userId, {
        ctx: disconnectSnapshot,
        expiresAt: tradeClock() + tradeReconnectGraceMs + 5_000,
      });
      if (disconnectedTradeContexts.size > MAX_DISCONNECTED_TRADE_CONTEXTS) {
        const oldest = disconnectedTradeContexts.keys().next().value;
        if (oldest) disconnectedTradeContexts.delete(oldest);
      }
      void tradeService.handleDisconnect(session.userId).catch((error: unknown) => {
        console.warn("Trade disconnect handling failed:", error);
      });
    } else if (!options?.superseded) {
      void (async () => {
        const activeTrade = await tradeService.getActiveSessionForUser(session.userId);
        if (activeTrade) {
          await tradeService.cancelTrade({
            tradeId: activeTrade.id,
            actorUserId: session.userId,
            reason: "gateway_left",
          });
        }
      })().catch(() => {});
    }
  };
  leaveGatewayRef = leaveGateway;
  kickGatewayPeerRef = (peer: ConnectedPeer, message: string) => {
    sendTo(peer.ws, { op: "session_kicked", message });
    leaveGateway(peer);
    try {
      peer.ws.close(4001, "Session superseded");
    } catch {
      peer.ws.terminate();
    }
  };
  const handleGatewayJoin = async (peer: ConnectedPeer, msg: Extract<WsClientToServerMsg, { op: "gateway_join" }>) => {
    if (msg.protocolVersion !== WS_PROTOCOL_VERSION) {
      sendGatewayError(peer, `Protocol không tương thích. Cần version ${WS_PROTOCOL_VERSION}.`);
      return;
    }
    if (typeof msg.accessToken !== "string" || msg.accessToken.length < 20 || msg.accessToken.length > 4096) {
      sendGatewayError(peer, "Token đăng nhập không hợp lệ.");
      return;
    }
    const mapId = isValidMapId(msg.mapId) ? msg.mapId : null;
    const config = GAME_SERVER_BY_ID.get(msg.serverId);
    if (!config || !mapId) {
      sendGatewayError(peer, "Máy chủ hoặc bản đồ không hợp lệ.");
      return;
    }
    if (config.maintenance) {
      sendGatewayError(peer, "Máy chủ đang bảo trì.");
      return;
    }
    if (!accountVerifier || !repository) {
      sendGatewayError(peer, "Gateway yêu cầu cấu hình Supabase Auth.");
      return;
    }
    const racedToken = pendingGatewayTokens.has(msg.accessToken);
    if (!racedToken) pendingGatewayTokens.set(msg.accessToken, peer.id);
    peer.joiningGateway = true;
    try {
      let userId = await accountVerifier.getUserId(msg.accessToken);
      if (!userId) {
        const onboarding = resolveOnboardingUser(msg.accessToken);
        if (onboarding) {
          userId = onboarding.userId;
        }
      }
      if (!userId) {
        sendGatewayError(peer, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
        return;
      }
      if (peer.ws.readyState !== WebSocket.OPEN) return;
      const activeLease = activeAccountSessions.get(userId);
      const suppliedLease = typeof msg.sessionLeaseId === "string" ? msg.sessionLeaseId.trim() : "";
      if (activeLease && suppliedLease && suppliedLease !== activeLease.leaseId) {
        sendTo(peer.ws, {
          op: "session_kicked",
          message: "Phiên đăng nhập này đã bị thay thế bởi cửa sổ mới hơn.",
        });
        try {
          peer.ws.close(4001, "Session superseded");
        } catch {
          peer.ws.terminate();
        }
        return;
      }
      const existingGatewayPeer = findGatewayPeerByUserId(userId);
      const hasOtherGatewayPeer = Boolean(existingGatewayPeer && existingGatewayPeer !== peer);
      if (
        pendingGatewayUsers.has(userId) ||
        (racedToken && hasOtherGatewayPeer)
      ) {
        sendGatewayError(peer, "Tài khoản này đang kết nối Gateway ở một cửa sổ khác.");
        return;
      }
      const existingOnTargetServerForUser =
        hasOtherGatewayPeer && existingGatewayPeer?.gateway?.serverId === config.id ? 1 : 0;
      let pendingForServer = 0;
      for (const entry of pendingGatewayUsers.values()) {
        if (entry.serverId === config.id) pendingForServer += 1;
      }
      if (onlineCount(config.id) - existingOnTargetServerForUser + pendingForServer >= config.capacity) {
        sendGatewayError(peer, "Máy chủ đã đầy.");
        return;
      }
      pendingGatewayUsers.set(userId, { serverId: config.id, peerId: peer.id });
      recentGatewayJoinAt.set(userId, Date.now());
      try {
        const activeBan = await repository.getActiveBan?.(userId);
        if (activeBan) {
          sendGatewayError(
            peer,
            activeBan.expiresAt
              ? `Tài khoản đang bị tạm khóa tới ${activeBan.expiresAt}: ${activeBan.reason}`
              : `Tài khoản đã bị khóa vĩnh viễn: ${activeBan.reason}`
          );
          return;
        }
        if (peer.ws.readyState !== WebSocket.OPEN) return;
        const username = await repository.getUsername(userId);
        if (peer.ws.readyState !== WebSocket.OPEN) return;
        if (!username) {
          sendGatewayError(peer, "Không tìm thấy hồ sơ tài khoản.");
          return;
        }
        const social = await repository.getSocialData?.(userId) ?? { friends: [], blocked: [] };
        const activeMute = await repository.getActiveChatMute?.(userId) ?? null;
        const myGuild = await guildService.getPlayerGuild(userId).catch(() => null);
        if (peer.ws.readyState !== WebSocket.OPEN) return;

        // Controlled Session Takeover: cleanly evict any stale/existing session for this userId
        const existingPeer = findGatewayPeerByUserId(userId);
        if (existingPeer && existingPeer !== peer) {
          if (existingPeer.ws.readyState === WebSocket.OPEN) {
            sendTo(existingPeer.ws, {
              op: "gateway_error",
              message: "Phiên Gateway đã được chuyển sang kết nối mới.",
            });
          }
          leaveGateway(existingPeer, { superseded: true });
          if (
            existingPeer.ws.readyState === WebSocket.OPEN ||
            existingPeer.ws.readyState === WebSocket.CONNECTING
          ) {
            existingPeer.ws.close(4001, "Superseded by new connection");
          }
        }

        peer.gateway = {
          userId,
          username,
          serverId: config.id,
          mapId,
          instanceId: allocateMapInstance(config.id, mapId),
          player: null,
          guildId: myGuild?.guild.id ?? null,
          guildTag: myGuild?.guild.tag ?? null,
          guildRole: myGuild?.member.role ?? null,
          lastChatAt: 0,
          lastWorldChatAt: 0,
          lastPresenceAt: 0,
          lastWhisperFrom: null,
          blockedUserIds: new Set(social.blocked.map((contact) => contact.userId)),
          mutedUntil: activeMute?.expiresAt ?? 0,
          lastSaveSyncVersion: 0,
        };
        indexGatewayPeer(peer);
        disconnectedTradeContexts.delete(userId);
        if (activeLease) activeLease.gatewayPeer = peer;
        const summary = serverSummary(config.id);
        if (!summary) {
          leaveGateway(peer);
          sendGatewayError(peer, "Máy chủ không khả dụng.");
          return;
        }
        const worldMessages = chatHistory.get(chatHistoryKey(config.id, "world", "")) ?? [];
        const areaMessages = chatHistory.get(
          chatHistoryKey(config.id, "area", mapId, peer.gateway.instanceId)
        ) ?? [];
        const guildMessages = peer.gateway.guildId
          ? guildChatRouter.getHistory(peer.gateway.guildId, peer.gateway.blockedUserIds, 50)
          : [];
        const players = getInstancePlayers(config.id, mapId, peer.gateway.instanceId, peer);
        sendTo(peer.ws, {
          op: "gateway_ready",
          protocolVersion: WS_PROTOCOL_VERSION,
          server: summary,
          mapId,
          instanceId: peer.gateway.instanceId,
          players,
          messages: [...worldMessages.slice(-50), ...areaMessages.slice(-50), ...guildMessages].sort((a, b) => a.sentAt - b.sentAt),
        });
        await tradeService.handleReconnect(userId).catch((error: unknown) => {
          console.warn("Trade reconnect recovery failed:", error);
        });
        if (management && repository.listMailbox) {
          void management
            .getPlayerMailbox(userId)
            .then((mb) => {
              if ((mb.unreadCount > 0 || mb.unclaimedCount > 0) && peer.ws.readyState === WebSocket.OPEN) {
                sendTo(peer.ws, {
                  op: "gateway_mail_notify",
                  notification: {
                    unreadCount: mb.unreadCount,
                    unclaimedCount: mb.unclaimedCount,
                  },
                });
              }
            })
            .catch(() => {});
        }
      } finally {
        if (pendingGatewayUsers.get(userId)?.peerId === peer.id) {
          pendingGatewayUsers.delete(userId);
        }
        if (!peer.gateway) {
          recentGatewayJoinAt.delete(userId);
        }
      }
    } catch (error) {
      console.error("Gateway authentication failed:", error);
      sendGatewayError(peer, "Không thể xác thực phiên Gateway. Vui lòng thử lại.");
    } finally {
      peer.joiningGateway = false;
      if (pendingGatewayTokens.get(msg.accessToken) === peer.id) {
        pendingGatewayTokens.delete(msg.accessToken);
      }
    }
  };
  const handleGatewayPresence = (peer: ConnectedPeer, msg: Extract<WsClientToServerMsg, { op: "gateway_presence" }>) => {
    const session = peer.gateway;
    if (!session || !isValidMapId(msg.mapId) || msg.mapId !== session.mapId) return;
    const now = Date.now();
    if (now - session.lastPresenceAt < PRESENCE_RATE_LIMIT_MS) return;
    const player = sanitizeGatewayPlayer(msg.player, session.userId, session.username, session.guildTag, session);
    if (!player) return;
    session.lastPresenceAt = now;
    session.player = player;
    const isThreatened = Boolean(player.downed || player.inCombat || player.bossActive);
    const wasThreatened = session.lastThreatenedState === true;
    session.lastThreatenedState = isThreatened;
    if (isThreatened) {
      const shouldCheckTrade =
        Boolean(options.tradeService) ||
        activeTradeUsers.has(session.userId) ||
        !wasThreatened ||
        now - (session.lastTradeCombatCheckAt ?? 0) >= 1_000;
      if (shouldCheckTrade) {
        session.lastTradeCombatCheckAt = now;
        void (async () => {
          const active = await tradeService.getActiveSessionForUser(session.userId);
          if (active) {
            const reason = player.downed
              ? "player_downed"
              : player.bossActive
                ? "boss_lock_active"
                : "entered_combat";
            await tradeService.cancelTrade({
              tradeId: active.id,
              actorUserId: session.userId,
              reason,
            });
          }
        })().catch(() => {});
      }
    }
    broadcastGateway(session.serverId, session.mapId, {
      op: "gateway_presence",
      action: "upsert",
      mapId: session.mapId,
      instanceId: session.instanceId,
      player,
    }, peer);
  };
  const resolveWhisperTarget = (session: GatewaySession, username: string) =>
    gatewayPeerByServerUsername.get(`${session.serverId}\0${username.toLowerCase()}`);
  const handleGatewayChat = (peer: ConnectedPeer, msg: Extract<WsClientToServerMsg, { op: "gateway_chat" }>) => {
    const session = peer.gateway;
    if (!session || !GATEWAY_CHAT_CHANNELS.includes(msg.channel)) return;
    const now = Date.now();
    if (session.mutedUntil > now) {
      sendGatewayError(peer, `Chat của bạn bị tạm khóa thêm ${Math.ceil((session.mutedUntil - now) / 1_000)} giây.`);
      return;
    }
    if (now - session.lastChatAt < CHAT_RATE_LIMIT_MS) {
      sendGatewayError(peer, "Bạn đang gửi tin nhắn quá nhanh.");
      return;
    }
    let channel = msg.channel;
    let recipientName = typeof msg.recipientName === "string" ? msg.recipientName.trim().slice(0, 20) : "";
    let text = sanitizeChatText(msg.text);
    const whisperCommand = /^\/w\s+([A-Za-z0-9_]{3,20})\s+([\s\S]+)$/i.exec(text);
    const replyCommand = /^\/r\s+([\s\S]+)$/i.exec(text);
    if (whisperCommand) {
      channel = "whisper";
      recipientName = whisperCommand[1];
      text = sanitizeChatText(whisperCommand[2]);
    } else if (replyCommand) {
      channel = "whisper";
      const target = session.lastWhisperFrom;
      if (!target) {
        sendGatewayError(peer, "Chưa có tin nhắn thì thầm để trả lời.");
        return;
      }
      recipientName = target.username;
      text = sanitizeChatText(replyCommand[1]);
    }
    if (!text) {
      sendGatewayError(peer, "Tin nhắn không được để trống.");
      return;
    }
    if (channel === "party") {
      sendGatewayError(peer, "Chat tổ đội cần tham gia cùng một phòng Gateway.");
      return;
    }
    if (channel === "guild") {
      const toChatPeer = (p: ConnectedPeer): GuildChatPeer | null => {
        const s = p.gateway;
        if (!s) return null;
        return {
          userId: s.userId,
          username: s.username,
          serverId: s.serverId,
          mapId: s.mapId,
          instanceId: s.instanceId,
          guildId: s.guildId,
          guildTag: s.guildTag,
          blockedUserIds: s.blockedUserIds,
          mutedUntil: s.mutedUntil,
          lastChatAt: s.lastChatAt,
          send: (payload) => sendTo(p.ws, payload),
        };
      };
      const senderChatPeer = toChatPeer(peer);
      if (!senderChatPeer) return;
      const guildMembersOnline = session.guildId ? gatewayPeersByGuild.get(session.guildId) : undefined;
      const guildChatPeers: GuildChatPeer[] = [];
      if (guildMembersOnline) {
        for (const memberPeer of guildMembersOnline) {
          const cp = memberPeer === peer ? senderChatPeer : toChatPeer(memberPeer);
          if (cp) guildChatPeers.push(cp);
        }
      } else {
        guildChatPeers.push(senderChatPeer);
      }
      const routed = guildChatRouter.sendGuildMessage(senderChatPeer, text, guildChatPeers, now);
      if (!routed.ok) {
        sendGatewayError(peer, routed.error);
        return;
      }
      session.lastChatAt = senderChatPeer.lastChatAt;
      return;
    }
    if (channel === "world" && now - session.lastWorldChatAt < WORLD_CHAT_COOLDOWN_MS) {
      sendGatewayError(peer, "Chat Thế Giới có thời gian chờ 5 giây.");
      return;
    }
    text = maskBannedWords(text, bannedWordMatchers);
    session.lastChatAt = now;
    if (channel === "world") session.lastWorldChatAt = now;
    const message: GatewayChatMessage = {
      id: randomUUID(),
      channel,
      serverId: session.serverId,
      mapId: session.mapId,
      instanceId: session.instanceId,
      senderId: session.userId,
      senderName: session.username,
      ...(channel === "whisper" ? { recipientName } : {}),
      text,
      sentAt: now,
    };
    if (channel === "whisper") {
      const target = resolveWhisperTarget(session, recipientName);
      if (!target?.gateway) {
        sendGatewayError(peer, `Người chơi "${recipientName}" không trực tuyến trên máy chủ này.`);
        return;
      }
      if (target === peer) {
        sendGatewayError(peer, "Không thể thì thầm với chính mình.");
        return;
      }
      if (
        session.blockedUserIds.has(target.gateway.userId) ||
        target.gateway.blockedUserIds.has(session.userId)
      ) {
        sendGatewayError(peer, "Không thể thì thầm với người chơi đã bị chặn.");
        return;
      }
      session.lastWhisperFrom = { userId: target.gateway.userId, username: target.gateway.username };
      target.gateway.lastWhisperFrom = { userId: session.userId, username: session.username };
      const rawWhisper = JSON.stringify({ op: "gateway_chat", message } satisfies WsServerToClientMsg);
      sendRaw(peer.ws, rawWhisper);
      sendRaw(target.ws, rawWhisper);
      return;
    }
    addChatHistory(message);
    const chatTargets =
      channel === "area"
        ? (gatewayPeersByInstance.get(`${session.serverId}\0${session.mapId}\0${session.instanceId}`) ?? [])
        : (gatewayPeersByServer.get(session.serverId) ?? []);
    let serializedChat: string | null = null;
    for (const target of chatTargets) {
      const targetSession = target.gateway;
      if (!targetSession) continue;
      if (
        targetSession.blockedUserIds.has(session.userId) ||
        session.blockedUserIds.has(targetSession.userId)
      ) continue;
      if (target.ws.readyState === WebSocket.OPEN) {
        serializedChat ??= JSON.stringify({ op: "gateway_chat", message } satisfies WsServerToClientMsg);
        target.ws.send(serializedChat);
      }
    }
  };

  const finalizeRoomSeatDeparture = (room: CoopRoom, departedId: string) => {
    room.memberLevels.delete(departedId);
    room.friendIdsByMember.delete(departedId);
    if (room.members.size === 0 && room.reservedSeats.size === 0) {
      rooms.delete(room.code);
      roomReactionEventAt.delete(room.code);
      return;
    }

    if (room.hostId === departedId) {
      if (room.members.size > 0) {
        room.hostId = room.members.keys().next().value as string;
      } else {
        const nextReserved = room.reservedSeats.values().next().value as ReservedCoopSeat | undefined;
        if (nextReserved) {
          nextReserved.wasHost = true;
          room.hostId = nextReserved.clientId;
        }
      }
    }

    if (room.members.size > 0) {
      broadcastJson(room.members.values(), {
        op: "peer_left",
        clientId: departedId,
        newHostId: room.hostId,
        memberCount: room.members.size,
      });
    }
  };

  const removePeerFromRoom = (peer: ConnectedPeer, opts: { immediate?: boolean } = {}) => {
    if (!peer.roomCode) return;
    const code = peer.roomCode;
    peer.roomCode = null;
    const prevToken = peer.rejoinToken;
    peer.rejoinToken = undefined;
    const room = rooms.get(code);
    if (!room) return;

    const wasMember = room.members.delete(peer.id);
    if (!wasMember) return;

    const immediate = Boolean(opts.immediate) || coopRejoinGraceMs <= 0;
    if (immediate) {
      if (prevToken) {
        const prevSeat = room.reservedSeats.get(prevToken);
        if (prevSeat) {
          clearTimeout(prevSeat.graceTimer);
          room.reservedSeats.delete(prevToken);
        }
      }
      finalizeRoomSeatDeparture(room, peer.id);
      return;
    }

    const token = prevToken || generateRejoinToken();
    for (const [k, existing] of room.reservedSeats) {
      if (existing.clientId === peer.id) {
        clearTimeout(existing.graceTimer);
        room.reservedSeats.delete(k);
      }
    }
    const graceTimer = setTimeout(() => {
      const activeRoom = rooms.get(code);
      if (!activeRoom) return;
      const expiredSeat = activeRoom.reservedSeats.get(token);
      if (!expiredSeat) return;
      activeRoom.reservedSeats.delete(token);
      finalizeRoomSeatDeparture(activeRoom, expiredSeat.clientId);
    }, coopRejoinGraceMs);
    graceTimer.unref();

    room.reservedSeats.set(token, {
      clientId: peer.id,
      rejoinToken: token,
      name: peer.name,
      wasHost: room.hostId === peer.id,
      reportedLevel: peer.reportedLevel,
      friendIds: peer.friendIds,
      expiresAt: Date.now() + coopRejoinGraceMs,
      graceTimer,
    });
  };

  const tryResumeCoopSeat = (
    peer: ConnectedPeer,
    requestedCode: string,
    rawRejoinToken: unknown,
    cleanName: string,
    nextIsPublic?: boolean
  ): boolean => {
    if (typeof rawRejoinToken !== "string" || !rawRejoinToken.trim()) return false;
    const rejoinToken = rawRejoinToken.trim();
    const room = rooms.get(requestedCode);
    if (!room) return false;

    const seat = room.reservedSeats.get(rejoinToken);
    if (seat) {
      if (peer.roomCode && peer.roomCode !== requestedCode) {
        removePeerFromRoom(peer, { immediate: true });
      }
      clearTimeout(seat.graceTimer);
      room.reservedSeats.delete(rejoinToken);

      peer.id = seat.clientId;
      peer.roomCode = room.code;
      peer.rejoinToken = seat.rejoinToken;
      peer.name = cleanName || seat.name;
      peer.reportedLevel = seat.reportedLevel;
      peer.friendIds = seat.friendIds;
      if (seat.wasHost) {
        room.hostId = peer.id;
      }
      room.members.set(peer.id, peer);
      if (peer.reportedLevel !== undefined) {
        room.memberLevels.set(peer.id, peer.reportedLevel);
      }
      if (peer.friendIds) {
        room.friendIdsByMember.set(peer.id, peer.friendIds);
      }
      if (typeof nextIsPublic === "boolean" && peer.id === room.hostId) {
        room.isPublic = nextIsPublic;
      }

      sendTo(peer.ws, {
        op: "room_ready",
        roomCode: room.code,
        clientId: peer.id,
        isHost: room.hostId === peer.id,
        hostId: room.hostId,
        memberCount: room.members.size,
        rejoinToken: peer.rejoinToken,
        resumed: true,
        isPublic: room.isPublic,
        memberIds: Array.from(room.members.keys()),
      });

      broadcastJson(
        room.members.values(),
        {
          op: "peer_joined",
          clientId: peer.id,
          name: peer.name,
          memberCount: room.members.size,
        },
        peer
      );
      return true;
    }

    // Half-open TCP race takeover: existing socket still listed with matching rejoinToken
    for (const existing of room.members.values()) {
      if (existing !== peer && existing.rejoinToken === rejoinToken) {
        if (peer.roomCode && peer.roomCode !== requestedCode) {
          removePeerFromRoom(peer, { immediate: true });
        }
        const savedId = existing.id;
        const savedLevel = existing.reportedLevel;
        const savedFriends = existing.friendIds;
        const wasHost = room.hostId === savedId;
        existing.roomCode = null;
        existing.rejoinToken = undefined;
        room.members.delete(savedId);
        try {
          existing.ws.close(4001, "Co-op session resumed on a new socket.");
        } catch {
          // ignore close errors
        }

        peer.id = savedId;
        peer.roomCode = room.code;
        peer.rejoinToken = rejoinToken;
        peer.name = cleanName || existing.name;
        peer.reportedLevel = savedLevel;
        peer.friendIds = savedFriends;
        if (wasHost) room.hostId = peer.id;
        room.members.set(peer.id, peer);
        if (typeof nextIsPublic === "boolean" && peer.id === room.hostId) {
          room.isPublic = nextIsPublic;
        }

        sendTo(peer.ws, {
          op: "room_ready",
          roomCode: room.code,
          clientId: peer.id,
          isHost: room.hostId === peer.id,
          hostId: room.hostId,
          memberCount: room.members.size,
          rejoinToken,
          resumed: true,
          isPublic: room.isPublic,
          memberIds: Array.from(room.members.keys()),
        });

        broadcastJson(
          room.members.values(),
          {
            op: "peer_joined",
            clientId: peer.id,
            name: peer.name,
            memberCount: room.members.size,
          },
          peer
        );
        return true;
      }
    }
    return false;
  };

  let serverDungeonInstanceSeq = 1;

  const resolvePeerLevel = (peer: ConnectedPeer, room?: CoopRoom, explicitLevel?: number): number => {
    const gatewayLv = peer.gateway?.player?.level;
    const roomLv = room?.memberLevels.get(peer.id);
    const knownLv = gatewayLv ?? roomLv ?? peer.reportedLevel;
    if (typeof explicitLevel === "number" && Number.isFinite(explicitLevel)) {
      const cleanExplicit = Math.max(1, Math.min(100, Math.floor(explicitLevel)));
      // Never allow client to inflate level above authoritative gateway/room level once known
      return typeof knownLv === "number" ? Math.min(knownLv, cleanExplicit) : cleanExplicit;
    }
    return typeof knownLv === "number" ? Math.max(1, Math.min(100, Math.floor(knownLv))) : 1;
  };

  const getRoomPartyMembers = (
    room: CoopRoom,
    explicitLevels?: Record<string, number>,
    requester?: { id: string; level?: number }
  ): PartyMemberLevelInfo[] => {
    const list: PartyMemberLevelInfo[] = [];
    for (const member of room.members.values()) {
      const explicit =
        requester && requester.id === member.id && typeof requester.level === "number"
          ? requester.level
          : explicitLevels?.[member.id];
      list.push({
        id: member.id,
        name: member.name,
        level: resolvePeerLevel(member, room, explicit),
      });
    }
    return list;
  };

  const sendRoomDungeonError = (
    wsToSend: WebSocket,
    code: "LEVEL_TOO_LOW" | "INVALID_DUNGEON" | "NOT_HOST" | "HARDCORE_FAILED",
    reason: string,
    requiredLevel?: number,
    highestUnlocked?: { dungeonId: DungeonId; difficulty: DifficultyId } | null
  ) => {
    sendTo(wsToSend, {
      op: "dungeon_error",
      code,
      reason,
      ...(requiredLevel !== undefined ? { requiredLevel } : {}),
      ...(highestUnlocked !== undefined ? { highestUnlocked } : {}),
    });
  };

  const validatePartyDungeonRequest = (
    party: PartyMemberLevelInfo[],
    rawDungeonId: unknown,
    rawDifficulty: unknown
  ) => {
    const dungeonId =
      typeof rawDungeonId === "string" && rawDungeonId in DUNGEON_DEFS
        ? (rawDungeonId as DungeonId)
        : null;
    const difficulty =
      typeof rawDifficulty === "string" && rawDifficulty in DIFFICULTY_DEFS
        ? (rawDifficulty as DifficultyId)
        : null;
    if (!dungeonId || !difficulty) {
      return {
        ok: false as const,
        code: "INVALID_DUNGEON" as const,
        reason: "Hầm ngục hoặc độ khó không hợp lệ.",
        requiredLevel: undefined,
        highestUnlocked: null,
      };
    }
    const check = canPartyEnterDungeon(party, dungeonId, difficulty);
    const lowestLv = party.length > 0 ? Math.min(...party.map((m) => m.level)) : 1;
    const highest = getHighestUnlockedRunForLevel(lowestLv);
    if (!check.allowed) {
      return {
        ok: false as const,
        code: "LEVEL_TOO_LOW" as const,
        reason:
          check.reason ??
          `Yêu cầu cấp ${getDungeonMinLevel(dungeonId, difficulty)} để vào hầm ngục này (không thể nhảy cóc).`,
        requiredLevel: getDungeonMinLevel(dungeonId, difficulty),
        highestUnlocked: highest,
      };
    }
    return {
      ok: true as const,
      dungeonId,
      difficulty,
      highestUnlocked: highest,
    };
  };

  const connectedPeers = new Set<ConnectedPeer>();

  const serverMaintenanceSweep = (now: number) => {
    for (const [uid, entry] of disconnectedTradeContexts) {
      if (now > entry.expiresAt) disconnectedTradeContexts.delete(uid);
    }
    for (const [code, ts] of roomReactionEventAt) {
      if (!rooms.has(code) || now - ts > ROOM_REACTION_THROTTLE_TTL_MS) {
        roomReactionEventAt.delete(code);
      }
    }
    for (const [uid, cooldown] of httpChatCooldowns) {
      if (now - Math.max(cooldown.lastChatAt, cooldown.lastWorldChatAt) > HTTP_COOLDOWN_TTL_MS) {
        httpChatCooldowns.delete(uid);
      }
    }
    for (const [uid, ts] of recentGatewayJoinAt) {
      if (now - ts > 60_000 && !pendingGatewayUsers.has(uid)) {
        recentGatewayJoinAt.delete(uid);
      }
    }
    for (const [chKey, msgs] of chatHistory) {
      if (!chKey.includes(":area:")) continue;
      const last = msgs[msgs.length - 1];
      if (!last || now - last.sentAt > CHAT_CHANNEL_IDLE_TTL_MS) {
        chatHistory.delete(chKey);
      }
    }
    for (const [uid, msgs] of httpWhisperHistory) {
      const last = msgs[msgs.length - 1];
      if (!last || now - last.sentAt > HTTP_WHISPER_TTL_MS) {
        httpWhisperHistory.delete(uid);
      }
    }
    for (const [uid, entry] of httpLastWhisperFrom) {
      if (now - entry.updatedAt > HTTP_WHISPER_TTL_MS) {
        httpLastWhisperFrom.delete(uid);
      }
    }
    for (const [uid, sess] of activeAccountSessions) {
      if (sess.gatewayPeer === null && now - sess.claimedAt > ACCOUNT_SESSION_STALE_TTL_MS) {
        activeAccountSessions.delete(uid);
      }
    }
  };

  const heartbeatTimer = setInterval(() => {
    for (const peer of Array.from(connectedPeers)) {
      if (!peer.alive) {
        connectedPeers.delete(peer);
        leaveGateway(peer, { socketClosed: true });
        removePeerFromRoom(peer);
        peer.ws.terminate();
        continue;
      }
      peer.alive = false;
      try {
        peer.ws.ping();
      } catch {
        connectedPeers.delete(peer);
        leaveGateway(peer, { socketClosed: true });
        removePeerFromRoom(peer);
        peer.ws.terminate();
      }
    }
    serverMaintenanceSweep(Date.now());
  }, 30_000);
  heartbeatTimer.unref();

  wss.on("connection", (ws, req) => {
    if (wss.clients.size > MAX_COOP_ROOMS * MAX_COOP_PLAYERS) {
      ws.close(1013, "Server capacity reached.");
      return;
    }
    const origin = req.headers.origin;
    if (typeof origin === "string" && !isOriginAllowed(origin)) {
      ws.close(1008, "Origin is not allowed.");
      return;
    }
    const peer: ConnectedPeer = {
      id: `c_${nextSeq++}_${Math.random().toString(36).slice(2, 6)}`,
      name: "Lữ Khách",
      ws,
      roomCode: null,
      gateway: null,
      joiningGateway: false,
      lastRoomChatAt: 0,
      alive: true,
    };
    connectedPeers.add(peer);
    ws.on("pong", () => {
      peer.alive = true;
    });

    ws.on("message", (raw) => {
      peer.alive = true;
      const rawBuffer = Array.isArray(raw)
        ? Buffer.concat(raw)
        : Buffer.isBuffer(raw)
          ? raw
          : Buffer.from(raw);
      if (rawBuffer.byteLength > 64 * 1024) {
        ws.close(1009, "Message too large.");
        return;
      }
      let msg: WsClientToServerMsg;
      try {
        msg = JSON.parse(rawBuffer.toString("utf8")) as WsClientToServerMsg;
      } catch {
        return;
      }
      if (!isRecord(msg) || typeof msg.op !== "string") return;
      if (msg.op === "gateway_join") {
        if (peer.gateway || peer.joiningGateway) {
          sendGatewayError(peer, "Gateway đã được kết nối.");
          return;
        }
        void handleGatewayJoin(peer, msg);
        return;
      }
      if (msg.op === "gateway_leave") {
        leaveGateway(peer);
        return;
      }
      if (msg.op === "gateway_presence") {
        handleGatewayPresence(peer, msg);
        return;
      }
      if (msg.op === "gateway_select_map") {
        const mapId = isValidMapId(msg.mapId) ? msg.mapId : null;
        if (!peer.gateway) return;
        if (!mapId) {
          sendGatewayError(peer, "Bản đồ không hợp lệ.");
          return;
        }
        const session = peer.gateway;
        if (session.mapId === mapId) {
          gatewayMapSnapshot(peer, mapId, session.instanceId);
          return;
        }
        if (peer.gateway.player) {
          broadcastGateway(session.serverId, session.mapId, {
            op: "gateway_presence",
            action: "remove",
            mapId: session.mapId,
            instanceId: session.instanceId,
            playerId: session.userId,
          });
        }
        const prevMapId = session.mapId;
        const prevInstanceId = session.instanceId;
        const nextInstanceId = allocateMapInstance(session.serverId, mapId, peer);
        session.mapId = mapId;
        session.instanceId = nextInstanceId;
        session.player = null;
        reindexGatewayPeerMap(peer, session.serverId, prevMapId, prevInstanceId, mapId, nextInstanceId);
        gatewayMapSnapshot(peer, mapId, session.instanceId);
        void (async () => {
          const active = await tradeService.getActiveSessionForUser(session.userId);
          if (active) {
            await tradeService.cancelTrade({
              tradeId: active.id,
              actorUserId: session.userId,
              reason: "map_changed",
            });
          }
        })().catch(() => {});
        return;
      }
      if (
        msg.op === "trade_invite" ||
        msg.op === "trade_respond" ||
        msg.op === "trade_set_offer" ||
        msg.op === "trade_lock" ||
        msg.op === "trade_confirm" ||
        msg.op === "trade_cancel"
      ) {
        const session = peer.gateway;
        const reqId = typeof msg.requestId === "string" && msg.requestId ? msg.requestId : undefined;
        if (!session) {
          sendTo(peer.ws, {
            op: "trade_error",
            ...(reqId ? { requestId: reqId } : {}),
            status: 401,
            code: "trade_guest_forbidden",
            message: "Cần đăng nhập tài khoản và kết nối Gateway để giao dịch.",
          });
          return;
        }
        void (async () => {
          const reqEntry = reqId ? { requestId: reqId, consumed: false } : null;
          if (reqEntry) {
            const queue = pendingWsTradeRequests.get(session.userId);
            if (queue) {
              queue.push(reqEntry);
            } else {
              pendingWsTradeRequests.set(session.userId, [reqEntry]);
            }
          }
          const takeOwnUnconsumedReqId = (): string | undefined => {
            if (!reqEntry || reqEntry.consumed) return undefined;
            reqEntry.consumed = true;
            return reqEntry.requestId;
          };
          try {
            if (msg.op === "trade_invite") {
              if (session.player) {
                if (msg.inCombat === true) session.player.inCombat = true;
                if (msg.bossActive === true) session.player.bossActive = true;
              }
              if (msg.bossActive === true) {
                throw new TradeServiceError("Không thể giao dịch khi đang giao chiến với Boss.", 409, "trade_boss_active");
              }
              if (msg.inCombat === true) {
                throw new TradeServiceError("Không thể giao dịch khi đang trong chiến đấu.", 409, "trade_in_combat");
              }
              const partnerUserId = resolveTradePartnerUserId(session.userId, msg);
              if (!partnerUserId) {
                throw new TradeServiceError(
                  "Không tìm thấy người chơi trực tuyến để mời giao dịch.",
                  404,
                  "trade_player_offline"
                );
              }
              const res = await tradeService.invite({
                initiatorUserId: session.userId,
                partnerUserId,
                idempotencyKey: typeof msg.idempotencyKey === "string" ? msg.idempotencyKey : undefined,
              });
              const unconsumed = takeOwnUnconsumedReqId();
              if (unconsumed) {
                sendTo(peer.ws, { op: "trade_state", requestId: unconsumed, session: res.session });
              }
            } else if (msg.op === "trade_respond") {
              if (typeof msg.tradeId !== "string" || typeof msg.accept !== "boolean") {
                throw new TradeServiceError("Tham số phản hồi giao dịch không hợp lệ.", 400, "trade_invalid");
              }
              const res = await tradeService.respond({
                tradeId: msg.tradeId,
                actorUserId: session.userId,
                accept: msg.accept,
                idempotencyKey: typeof msg.idempotencyKey === "string" ? msg.idempotencyKey : undefined,
              });
              const unconsumed = takeOwnUnconsumedReqId();
              if (unconsumed) {
                sendTo(peer.ws, {
                  op: msg.accept ? "trade_state" : "trade_cancelled",
                  requestId: unconsumed,
                  session: res.session,
                });
              }
            } else if (msg.op === "trade_set_offer") {
              const items = parseOfferItemsInput(msg.items);
              if (typeof msg.tradeId !== "string" || !items || typeof msg.gold !== "number") {
                throw new TradeServiceError("Đề nghị giao dịch không hợp lệ.", 400, "trade_offer_invalid");
              }
              const res = await tradeService.setOffer({
                tradeId: msg.tradeId,
                actorUserId: session.userId,
                items,
                gold: msg.gold,
                expectedRevision: typeof msg.expectedRevision === "number" ? msg.expectedRevision : undefined,
                idempotencyKey: typeof msg.idempotencyKey === "string" ? msg.idempotencyKey : undefined,
              });
              const unconsumed = takeOwnUnconsumedReqId();
              if (unconsumed) {
                sendTo(peer.ws, { op: "trade_state", requestId: unconsumed, session: res.session });
              }
            } else if (msg.op === "trade_lock") {
              if (typeof msg.tradeId !== "string" || typeof msg.expectedRevision !== "number") {
                throw new TradeServiceError("Tham số khóa đề nghị không hợp lệ.", 400, "invalid_revision");
              }
              if (msg.locked === false) {
                const res = await tradeService.unlockOffer({
                  tradeId: msg.tradeId,
                  actorUserId: session.userId,
                  expectedRevision: msg.expectedRevision,
                  idempotencyKey: typeof msg.idempotencyKey === "string" ? msg.idempotencyKey : undefined,
                });
                const unconsumed = takeOwnUnconsumedReqId();
                if (unconsumed) {
                  sendTo(peer.ws, { op: "trade_state", requestId: unconsumed, session: res.session });
                }
              } else {
                const res = await tradeService.lockOffer({
                  tradeId: msg.tradeId,
                  actorUserId: session.userId,
                  expectedRevision: msg.expectedRevision,
                  idempotencyKey: typeof msg.idempotencyKey === "string" ? msg.idempotencyKey : undefined,
                });
                const unconsumed = takeOwnUnconsumedReqId();
                if (unconsumed) {
                  sendTo(peer.ws, { op: "trade_state", requestId: unconsumed, session: res.session });
                }
              }
            } else if (msg.op === "trade_confirm") {
              if (
                typeof msg.tradeId !== "string" ||
                typeof msg.expectedRevision !== "number" ||
                typeof msg.idempotencyKey !== "string"
              ) {
                throw new TradeServiceError(
                  "Xác nhận giao dịch yêu cầu tradeId, expectedRevision và Idempotency-Key.",
                  400,
                  "invalid_idempotency_key"
                );
              }
              const res = await tradeService.confirmTrade({
                tradeId: msg.tradeId,
                actorUserId: session.userId,
                expectedRevision: msg.expectedRevision,
                idempotencyKey: msg.idempotencyKey,
              });
              const unconsumed = takeOwnUnconsumedReqId();
              if (unconsumed) {
                if (res.settled) {
                  const isInit = res.session.initiator.userId === session.userId;
                  const mySave = isInit ? res.initiatorSave : res.partnerSave;
                  const myVer = isInit ? res.initiatorVersion : res.partnerVersion;
                  sendTo(peer.ws, {
                    op: "trade_completed",
                    requestId: unconsumed,
                    session: res.session,
                    ...(mySave && typeof myVer === "number"
                      ? {
                          saveSync: {
                            tradeId: res.session.id,
                            save: mySave,
                            version: myVer,
                            reason: "trade_settled",
                          },
                        }
                      : {}),
                  });
                } else {
                  sendTo(peer.ws, { op: "trade_state", requestId: unconsumed, session: res.session });
                }
              }
            } else if (msg.op === "trade_cancel") {
              if (typeof msg.tradeId !== "string") {
                throw new TradeServiceError("Thiếu tradeId cần hủy.", 400, "trade_invalid");
              }
              const res = await tradeService.cancelTrade({
                tradeId: msg.tradeId,
                actorUserId: session.userId,
                reason: typeof msg.reason === "string" ? msg.reason : undefined,
                idempotencyKey: typeof msg.idempotencyKey === "string" ? msg.idempotencyKey : undefined,
              });
              const unconsumed = takeOwnUnconsumedReqId();
              if (unconsumed) {
                sendTo(peer.ws, {
                  op: "trade_cancelled",
                  requestId: unconsumed,
                  session: res.session,
                });
              }
            }
          } catch (error) {
            if (reqEntry) {
              reqEntry.consumed = true;
            }
            const tradeErr =
              error instanceof TradeServiceError
                ? error
                : new TradeServiceError("Không thể xử lý yêu cầu giao dịch.", 500, "trade_internal_error");
            sendTo(peer.ws, {
              op: "trade_error",
              ...(reqId ? { requestId: reqId } : {}),
              status: tradeErr.statusCode,
              code: tradeErr.code,
              message: tradeErr.message,
            });
          } finally {
            if (reqEntry) {
              const queue = pendingWsTradeRequests.get(session.userId);
              if (queue) {
                const idx = queue.indexOf(reqEntry);
                if (idx >= 0) queue.splice(idx, 1);
                if (queue.length === 0) {
                  pendingWsTradeRequests.delete(session.userId);
                }
              }
            }
          }
        })();
        return;
      }
      if (msg.op === "gateway_chat") {
        handleGatewayChat(peer, msg);
        return;
      }
      if (msg.op === "loot_roll_request") {
        const session = peer.gateway;
        if (!session) {
          sendGatewayError(peer, "Cần kết nối Gateway bằng tài khoản để nhận loot máy chủ.");
          return;
        }
        if (!lootRepositoryAvailable()) {
          sendGatewayError(peer, "Dịch vụ loot máy chủ chưa được cấu hình.");
          return;
        }
        if (
          typeof msg.requestId !== "string" ||
          !msg.requestId ||
          typeof msg.idempotencyKey !== "string" ||
          !isUuid(msg.idempotencyKey) ||
          !isValidMapId(msg.mapId) ||
          !VALID_LOOT_SOURCE_KINDS.has(msg.sourceKind) ||
          typeof msg.sourceId !== "string" ||
          !msg.sourceId.trim() ||
          msg.sourceId.length > 96 ||
          typeof msg.playerLevel !== "number" ||
          !Number.isFinite(msg.playerLevel) ||
          msg.playerLevel < 1 ||
          msg.playerLevel > 100
        ) {
          sendGatewayError(peer, "Yêu cầu loot Gateway không hợp lệ.");
          return;
        }
        if (msg.mapId !== session.mapId) {
          sendGatewayError(peer, "Bản đồ nhận loot không khớp vị trí Gateway hiện tại.");
          return;
        }
        const luck = clampLuckRating(typeof msg.luck === "number" ? msg.luck : 0);
        const classId =
          typeof msg.classId === "string" && VALID_CLASS_IDS.has(msg.classId)
            ? msg.classId
            : session.player?.classId;
        const recipients: ConnectedPeer[] = [peer];
        if (msg.scope === "instance_party") {
          const room = peer.roomCode ? rooms.get(peer.roomCode) : null;
          if (room) {
            for (const member of room.members.values()) {
              if (
                member !== peer &&
                member.gateway &&
                member.gateway.serverId === session.serverId &&
                member.gateway.mapId === session.mapId &&
                member.gateway.instanceId === session.instanceId
              ) {
                recipients.push(member);
              }
            }
          }
        }
        void (async () => {
          for (const targetPeer of recipients) {
            const targetSession = targetPeer.gateway;
            if (!targetSession) continue;
            const targetLevel = Math.max(
              1,
              Math.min(100, Math.floor(targetSession.player?.level ?? msg.playerLevel))
            );
            const targetClassId = targetSession.player?.classId ?? classId;
            const targetIdemKey =
              targetPeer === peer
                ? msg.idempotencyKey
                : deriveUuidFromSeed(`${msg.idempotencyKey}:${targetSession.userId}`);
            try {
              const result = await executeServerLootRollForUser({
                userId: targetSession.userId,
                characterSlot: 1,
                idempotencyKey: targetIdemKey,
                mapId: msg.mapId,
                sourceKind: msg.sourceKind,
                sourceId: msg.sourceId.trim(),
                playerLevel: targetLevel,
                luck,
                classId: targetClassId,
                alreadyCleared: msg.alreadyCleared === true,
                restoredBiome: msg.restoredBiome === true,
              });
              sendTo(targetPeer.ws, {
                op: "loot_awarded",
                requestId: msg.requestId,
                rollId: result.rollId,
                recipientUserId: targetSession.userId,
                mapId: result.mapId,
                sourceKind: result.sourceKind,
                sourceId: result.sourceId,
                drops: result.drops,
                goldBonus: result.goldBonus,
                pityCounters: result.pityCounters,
                totalRolls: result.totalRolls,
                updatedAt: result.updatedAt,
                serverAuthoritative: true,
                ...(typeof msg.x === "number" && Number.isFinite(msg.x) ? { x: msg.x } : {}),
                ...(typeof msg.y === "number" && Number.isFinite(msg.y) ? { y: msg.y } : {}),
              });
              if (
                msg.scope === "instance_party" &&
                recipients.length > 1 &&
                msg.sourceKind === "boss"
              ) {
                await eventService
                  .recordRealAction(targetSession.userId, "complete_coop", 1, {
                    source: "coop_boss_loot",
                    mapId: result.mapId,
                    roomId: peer.roomCode ?? undefined,
                    encounterId: result.rollId,
                  })
                  .catch(() => {});
              }
            } catch (error) {
              sendGatewayError(
                targetPeer,
                error instanceof PlayerDataError ? error.message : "Không thể xử lý loot máy chủ."
              );
            }
          }
        })();
        return;
      }

      if (msg.op === "create_room") {
        const cleanName =
          typeof msg.name === "string"
            ? msg.name.trim().slice(0, MAX_PLAYER_NAME_LENGTH) || "Chủ Phòng"
            : "Chủ Phòng";
        const requestedCode = normalizeRoomCode(typeof msg.roomCode === "string" ? msg.roomCode : "");
        if (
          requestedCode.length >= 4 &&
          tryResumeCoopSeat(
            peer,
            requestedCode,
            msg.rejoinToken,
            cleanName,
            typeof msg.isPublic === "boolean" ? msg.isPublic : undefined
          )
        ) {
          return;
        }
        removePeerFromRoom(peer, { immediate: true });
        peer.name = cleanName;
        if (rooms.size >= MAX_COOP_ROOMS) {
          sendTo(ws, { op: "error", message: "Máy chủ đã đủ số phòng. Vui lòng thử lại sau." });
          return;
        }
        let code = requestedCode;
        if (code.length < 4 || rooms.has(code)) {
          code = generateRoomCode(6);
        }
        const rejoinToken = generateRejoinToken();
        const isPublic = msg.isPublic === true;
        const room: CoopRoom = {
          code,
          hostId: peer.id,
          isPublic,
          members: new Map([[peer.id, peer]]),
          reservedSeats: new Map(),
          createdAt: Date.now(),
          memberLevels: new Map([[peer.id, resolvePeerLevel(peer)]]),
          friendIdsByMember: new Map(),
        };
        rooms.set(code, room);
        peer.roomCode = code;
        peer.rejoinToken = rejoinToken;
        sendTo(ws, {
          op: "room_ready",
          roomCode: code,
          clientId: peer.id,
          isHost: true,
          hostId: peer.id,
          memberCount: 1,
          rejoinToken,
          resumed: false,
          isPublic,
          memberIds: [peer.id],
        });
        return;
      }

      if (msg.op === "join_room") {
        const cleanName =
          typeof msg.name === "string"
            ? msg.name.trim().slice(0, MAX_PLAYER_NAME_LENGTH) || "Đồng Đội"
            : "Đồng Đội";
        const code = normalizeRoomCode(typeof msg.roomCode === "string" ? msg.roomCode : "");
        if (code.length >= 4 && peer.roomCode === code) {
          const existingRoom = rooms.get(code);
          if (existingRoom && existingRoom.members.has(peer.id)) {
            peer.name = cleanName;
            sendTo(ws, {
              op: "room_ready",
              roomCode: existingRoom.code,
              clientId: peer.id,
              isHost: existingRoom.hostId === peer.id,
              hostId: existingRoom.hostId,
              memberCount: existingRoom.members.size,
              ...(peer.rejoinToken ? { rejoinToken: peer.rejoinToken } : {}),
              resumed: true,
              isPublic: existingRoom.isPublic,
              memberIds: Array.from(existingRoom.members.keys()),
            });
            return;
          }
        }
        if (code.length >= 4 && tryResumeCoopSeat(peer, code, msg.rejoinToken, cleanName)) {
          return;
        }
        removePeerFromRoom(peer, { immediate: true });
        peer.name = cleanName;
        const room = rooms.get(code);
        if (!room) {
          sendTo(ws, { op: "error", message: `Phòng [${code}] không tồn tại!` });
          return;
        }
        if (room.members.size + room.reservedSeats.size >= MAX_COOP_PLAYERS) {
          sendTo(ws, {
            op: "error",
            message: `Phòng [${code}] đã đầy (${MAX_COOP_PLAYERS}/${MAX_COOP_PLAYERS})!`,
          });
          return;
        }

        const rejoinToken = generateRejoinToken();
        room.members.set(peer.id, peer);
        peer.roomCode = code;
        peer.rejoinToken = rejoinToken;
        room.memberLevels.set(peer.id, resolvePeerLevel(peer, room));

        sendTo(ws, {
          op: "room_ready",
          roomCode: code,
          clientId: peer.id,
          isHost: false,
          hostId: room.hostId,
          memberCount: room.members.size,
          rejoinToken,
          resumed: false,
          isPublic: room.isPublic,
          memberIds: Array.from(room.members.keys()),
        });

        broadcastJson(
          room.members.values(),
          {
            op: "peer_joined",
            clientId: peer.id,
            name: peer.name,
            memberCount: room.members.size,
          },
          peer
        );
        return;
      }

      if (msg.op === "leave_room") {
        removePeerFromRoom(peer, { immediate: true });
        return;
      }

      if (msg.op === "list_rooms") {
        const list: PublicCoopRoomSummary[] = [];
        for (const room of rooms.values()) {
          if (!room.isPublic) continue;
          const occupied = room.members.size + room.reservedSeats.size;
          if (room.members.size === 0 || occupied >= MAX_COOP_PLAYERS) continue;
          const hostMember = room.members.get(room.hostId);
          let reservedHostName: string | undefined;
          if (!hostMember) {
            for (const seat of room.reservedSeats.values()) {
              if (seat.wasHost || seat.clientId === room.hostId) {
                reservedHostName = seat.name;
                break;
              }
            }
          }
          const hostName = hostMember?.name ?? reservedHostName ?? "Chủ Phòng";
          const dungeonId = room.activeDungeon?.dungeonId ?? room.dungeonConfig?.dungeonId;
          list.push({
            roomCode: room.code,
            hostName,
            memberCount: occupied,
            maxMembers: MAX_COOP_PLAYERS,
            ...(room.lastHostMapId ? { mapId: room.lastHostMapId } : {}),
            ...(dungeonId ? { dungeonName: DUNGEON_DEFS[dungeonId]?.name } : {}),
            createdAt: room.createdAt,
          });
        }
        list.sort((a, b) => b.createdAt - a.createdAt);
        sendTo(ws, { op: "rooms_list", rooms: list.slice(0, MAX_PUBLIC_ROOMS_LIST) });
        return;
      }

      if (msg.op === "friend_sync") {
        const cleanFriends = Array.isArray(msg.friendIds)
          ? Array.from(
              new Set(
                msg.friendIds
                  .filter((id): id is string => typeof id === "string" && id.trim().length > 0 && id !== peer.id)
                  .map((id) => id.trim().slice(0, 96))
              )
            ).slice(0, 50)
          : [];
        peer.friendIds = cleanFriends;
        if (peer.roomCode) {
          rooms.get(peer.roomCode)?.friendIdsByMember.set(peer.id, cleanFriends);
        }
        sendTo(ws, { op: "friend_sync_ack", friendIds: cleanFriends });
        return;
      }

      if (msg.op === "trading_lobby_enter") {
        const room = peer.roomCode ? rooms.get(peer.roomCode) : undefined;
        const lv = resolvePeerLevel(peer, room, msg.playerLevel);
        const check = canEnterTradingLobby(lv, msg.tierId);
        if (!check.allowed || !check.tier) {
          const minLv = check.tier?.minLevel ?? 1;
          sendTo(ws, {
            op: "trading_lobby_ack",
            ok: false,
            tierId: msg.tierId,
            minLevel: minLv,
            reason: check.reason ?? `Sảnh Giao Dịch yêu cầu Cấp ${minLv}.`,
          });
          sendRoomDungeonError(
            ws,
            "LEVEL_TOO_LOW",
            check.reason ?? `Sảnh Giao Dịch yêu cầu Cấp ${minLv}.`,
            minLv,
            getHighestUnlockedRunForLevel(lv)
          );
          return;
        }
        const instanceId = `trd_${check.tier.id}_${++serverDungeonInstanceSeq}`;
        if (room) room.tradingLobbyTierId = check.tier.id;
        sendTo(ws, {
          op: "trading_lobby_ack",
          ok: true,
          tierId: check.tier.id,
          minLevel: check.tier.minLevel,
          instanceId,
        });
        return;
      }

      if (msg.op === "dungeon_config") {
        if (!peer.roomCode) {
          const lv = resolvePeerLevel(peer, undefined, msg.playerLevel);
          const v = validatePartyDungeonRequest(
            [{ id: peer.id, name: peer.name, level: lv }],
            msg.dungeonId,
            msg.difficulty
          );
          if (!v.ok) {
            sendRoomDungeonError(ws, v.code, v.reason, v.requiredLevel, v.highestUnlocked);
            return;
          }
          sendTo(ws, {
            op: "dungeon_config_sync",
            roomCode: "SOLO",
            dungeonId: v.dungeonId,
            difficulty: v.difficulty,
            hardcore: Boolean(msg.hardcore),
            highestUnlocked: v.highestUnlocked,
          });
          return;
        }
        const room = rooms.get(peer.roomCode);
        if (!room) return;
        if (peer.id !== room.hostId) {
          sendRoomDungeonError(ws, "NOT_HOST", "Chỉ Chủ phòng mới được cấu hình hầm ngục.");
          return;
        }
        const party = getRoomPartyMembers(room, undefined, { id: peer.id, level: msg.playerLevel });
        const v = validatePartyDungeonRequest(party, msg.dungeonId, msg.difficulty);
        if (!v.ok) {
          sendRoomDungeonError(ws, v.code, v.reason, v.requiredLevel, v.highestUnlocked);
          return;
        }
        room.dungeonConfig = {
          dungeonId: v.dungeonId,
          difficulty: v.difficulty,
          hardcore: Boolean(msg.hardcore),
        };
        broadcastJson(room.members.values(), {
          op: "dungeon_config_sync",
          roomCode: room.code,
          dungeonId: v.dungeonId,
          difficulty: v.difficulty,
          hardcore: room.dungeonConfig.hardcore,
          highestUnlocked: v.highestUnlocked,
        });
        return;
      }

      if (msg.op === "dungeon_start") {
        const room = peer.roomCode ? rooms.get(peer.roomCode) : undefined;
        if (room && peer.id !== room.hostId) {
          sendRoomDungeonError(ws, "NOT_HOST", "Chỉ Chủ phòng mới có thể khởi động hầm ngục.");
          return;
        }
        const party = room
          ? getRoomPartyMembers(room, undefined, { id: peer.id, level: msg.playerLevel })
          : [{ id: peer.id, name: peer.name, level: resolvePeerLevel(peer, undefined, msg.playerLevel) }];
        const v = validatePartyDungeonRequest(party, msg.dungeonId, msg.difficulty);
        if (!v.ok) {
          sendTo(ws, {
            op: "dungeon_start_ack",
            ok: false,
            dungeonId: msg.dungeonId,
            difficulty: msg.difficulty,
            hardcore: Boolean(msg.hardcore),
            reason: v.reason,
            highestUnlocked: v.highestUnlocked,
          });
          sendRoomDungeonError(ws, v.code, v.reason, v.requiredLevel, v.highestUnlocked);
          return;
        }
        const lobby = createDungeonPartyLobby({
          hostId: peer.id,
          hostName: peer.name,
          hostLevel: resolvePeerLevel(peer, room, msg.playerLevel),
          hostClassId: peer.gateway?.player?.classId ?? "prism_knight",
          dungeonId: v.dungeonId,
          difficulty: v.difficulty,
          hardcore: Boolean(msg.hardcore),
          members: party.map((m) => ({
            id: m.id,
            name: m.name ?? m.id,
            level: m.level,
            classId: "prism_knight",
            ready: true,
            isHost: m.id === peer.id,
          })),
        });
        const reserved = reservePrivateDungeonInstance(lobby, room?.code ?? peer.id);
        const activeInstance = {
          instanceId: `${reserved.instanceId}_${++serverDungeonInstanceSeq}`,
          dungeonId: v.dungeonId,
          difficulty: v.difficulty,
          hardcore: Boolean(msg.hardcore),
          teamLivesRemaining: getInitialTeamLives(Boolean(msg.hardcore)),
          status: "active" as const,
        };
        if (room) {
          room.activeDungeon = activeInstance;
        }
        const targets = room ? room.members.values() : [peer];
        broadcastJson(targets, {
          op: "dungeon_start_ack",
          ok: true,
          instanceId: activeInstance.instanceId,
          dungeonId: activeInstance.dungeonId,
          difficulty: activeInstance.difficulty,
          hardcore: activeInstance.hardcore,
          highestUnlocked: v.highestUnlocked,
        });
        return;
      }

      if (msg.op === "dungeon_member_death") {
        const room = peer.roomCode ? rooms.get(peer.roomCode) : undefined;
        const active = room?.activeDungeon;
        if (!room || !active || active.instanceId !== msg.instanceId || active.status !== "active") {
          return;
        }
        active.teamLivesRemaining = Math.max(0, active.teamLivesRemaining - 1);
        if (active.hardcore || active.teamLivesRemaining <= 0) {
          active.teamLivesRemaining = 0;
          active.status = "failed";
          broadcastJson(room.members.values(), {
            op: "dungeon_error",
            code: "HARDCORE_FAILED",
            reason: active.hardcore
              ? `Hardcore Thất Bại: ${peer.name} đã tử nạn (1 mạng duy nhất cho cả đội)!`
              : "Đội đã hết mạng trong Hầm Ngục!",
          });
        }
        return;
      }

      if (msg.op === "relay") {
        if (!peer.roomCode) return;
        const room = rooms.get(peer.roomCode);
        if (!room || !isRecord(msg.packet) || typeof msg.packet.type !== "string") return;

        let packet = sanitizeRelayedCoopPacket(msg.packet);
        if (HOST_ONLY_RELAY_PACKET_TYPES.has(packet.type) && peer.id !== room.hostId) {
          return;
        }
        if (packet.type === "player_state" && isRecord(packet.player)) {
          const reported = boundedNumber(packet.player.level, 1, 1, 100);
          peer.reportedLevel = Math.round(reported);
          room.memberLevels.set(peer.id, peer.reportedLevel);
          if (peer.id === room.hostId && isValidMapId(packet.mapId ?? packet.player.mapId)) {
            room.lastHostMapId = (packet.mapId ?? packet.player.mapId) as MapId;
          }
        } else if (packet.type === "hello" && isRecord(packet.player)) {
          const reported = boundedNumber(packet.player.level, 1, 1, 100);
          peer.reportedLevel = Math.round(reported);
          room.memberLevels.set(peer.id, peer.reportedLevel);
          if (peer.id === room.hostId && isValidMapId(packet.player.mapId)) {
            room.lastHostMapId = packet.player.mapId;
          }
        } else if (packet.type === "friend_sync") {
          const cleanFriends = Array.isArray(packet.friendIds)
            ? Array.from(
                new Set(
                  packet.friendIds
                    .filter((id): id is string => typeof id === "string" && id.trim().length > 0 && id !== peer.id)
                    .map((id) => id.trim().slice(0, 96))
                )
              ).slice(0, 50)
            : [];
          peer.friendIds = cleanFriends;
          room.friendIdsByMember.set(peer.id, cleanFriends);
          packet = { type: "friend_sync", playerId: peer.id, friendIds: cleanFriends };
        } else if (packet.type === "trading_lobby_tier") {
          const lv = resolvePeerLevel(peer, room);
          const check = canEnterTradingLobby(lv, packet.tierId);
          if (!check.allowed || !check.tier) {
            const minLv = check.tier?.minLevel ?? 1;
            sendTo(ws, {
              op: "trading_lobby_ack",
              ok: false,
              tierId: packet.tierId,
              minLevel: minLv,
              reason: check.reason ?? `Sảnh Giao Dịch yêu cầu Cấp ${minLv}.`,
            });
            sendRoomDungeonError(
              ws,
              "LEVEL_TOO_LOW",
              check.reason ?? `Sảnh Giao Dịch yêu cầu Cấp ${minLv}.`,
              minLv,
              getHighestUnlockedRunForLevel(lv)
            );
            return;
          }
          const instanceId = packet.instanceId || `trd_${check.tier.id}_${++serverDungeonInstanceSeq}`;
          room.tradingLobbyTierId = check.tier.id;
          packet = {
            ...packet,
            playerId: peer.id,
            minLevel: check.tier.minLevel,
            instanceId,
            ok: true,
          };
        } else if (packet.type === "dungeon_config" || packet.type === "dungeon_start") {
          if (peer.id !== room.hostId) {
            sendRoomDungeonError(ws, "NOT_HOST", "Chỉ Chủ phòng mới được điều khiển hầm ngục.");
            return;
          }
          const explicitLevels =
            packet.type === "dungeon_config" && isRecord(packet.partyLevels)
              ? (packet.partyLevels as Record<string, number>)
              : undefined;
          const party = getRoomPartyMembers(room, explicitLevels);
          const v = validatePartyDungeonRequest(party, packet.dungeonId, packet.difficulty);
          if (!v.ok) {
            sendRoomDungeonError(ws, v.code, v.reason, v.requiredLevel, v.highestUnlocked);
            return;
          }
          if (packet.type === "dungeon_config") {
            room.dungeonConfig = {
              dungeonId: v.dungeonId,
              difficulty: v.difficulty,
              hardcore: Boolean(packet.hardcore),
            };
            packet = {
              ...packet,
              highestUnlocked: v.highestUnlocked,
            };
          } else {
            const lobby = createDungeonPartyLobby({
              hostId: peer.id,
              hostName: peer.name,
              hostLevel: resolvePeerLevel(peer, room),
              hostClassId: peer.gateway?.player?.classId ?? "prism_knight",
              dungeonId: v.dungeonId,
              difficulty: v.difficulty,
              hardcore: Boolean(packet.hardcore),
              members: party.map((m) => ({
                id: m.id,
                name: m.name ?? m.id,
                level: m.level,
                classId: "prism_knight",
                ready: true,
                isHost: m.id === peer.id,
              })),
            });
            const reserved = reservePrivateDungeonInstance(lobby, room.code);
            const instanceId = `${reserved.instanceId}_${++serverDungeonInstanceSeq}`;
            room.activeDungeon = {
              instanceId,
              dungeonId: v.dungeonId,
              difficulty: v.difficulty,
              hardcore: Boolean(packet.hardcore),
              teamLivesRemaining: getInitialTeamLives(Boolean(packet.hardcore)),
              status: "active",
            };
            packet = {
              ...packet,
              instanceId,
              state: {
                ...packet.state,
                privateInstanceId: instanceId,
              },
            };
          }
        }

        if (msg.packet.type === "chat_message") {
          const now = Date.now();
          if (now - peer.lastRoomChatAt < CHAT_RATE_LIMIT_MS) {
            sendTo(ws, { op: "error", message: "Bạn đang gửi tin nhắn tổ đội quá nhanh." });
            return;
          }
          const text = sanitizeChatText(msg.packet.text);
          if (!text || msg.packet.channel !== "party") return;
          peer.lastRoomChatAt = now;
          packet = {
            type: "chat_message",
            channel: "party",
            senderName: peer.name,
            text,
            sentAt: now,
          };
        } else if (
          msg.packet.type === "reaction_vfx" &&
          peer.id === room.hostId &&
          typeof msg.packet.tag === "string" &&
          msg.packet.tag.trim()
        ) {
          const now = Date.now();
          const lastAt = roomReactionEventAt.get(room.code) ?? 0;
          if (now - lastAt >= 150) {
            roomReactionEventAt.set(room.code, now);
            const reactionTag = msg.packet.tag.trim().slice(0, 48);
            for (const member of room.members.values()) {
              if (!member.gateway) continue;
              void eventService
                .recordRealAction(member.gateway.userId, "trigger_reactions", 1, {
                  source: "coop_reaction",
                  roomId: room.code,
                  mapId: member.gateway.mapId,
                  tag: reactionTag,
                })
                .catch(() => {});
            }
          }
        }
        if (typeof msg.targetId === "string") {
          const target = room.members.get(msg.targetId);
          if (target && target.id !== peer.id) {
            sendTo(target.ws, { op: "relay", fromId: peer.id, packet });
          }
        } else {
          broadcastJson(room.members.values(), { op: "relay", fromId: peer.id, packet }, peer);
        }
      }
    });

    let peerCleaned = false;
    const cleanupPeerConnection = () => {
      if (peerCleaned) return;
      peerCleaned = true;
      connectedPeers.delete(peer);
      ws.removeAllListeners("pong");
      ws.removeAllListeners("message");
      leaveGateway(peer, { socketClosed: true });
      removePeerFromRoom(peer);
    };
    ws.on("close", () => {
      cleanupPeerConnection();
      ws.removeAllListeners();
    });
    ws.on("error", cleanupPeerConnection);
  });

  const sweepIntervalMs = options.tradeSweepIntervalMs ?? 2_000;
  const tradeSweepTimer = setInterval(() => {
    void tradeService.sweepExpiredTrades().catch((error: unknown) => {
      console.warn("Trade expiry sweep failed:", error);
    });
  }, sweepIntervalMs);
  tradeSweepTimer.unref();

  return tradeService
    .recoverIncompleteTrades()
    .catch((error: unknown) => {
      console.warn("Startup trade escrow recovery failed:", error);
      return { recoveredSessions: 0, refundedHoldings: 0 };
    })
    .then(
      () =>
        new Promise<RunningCoopServer>((resolve, reject) => {
          const onListenError = (err: Error) => {
            clearInterval(heartbeatTimer);
            clearInterval(tradeSweepTimer);
            unsubscribeGuildNotifications();
            reject(err);
          };
          httpServer.once("error", onListenError);
          httpServer.listen(port, host, () => {
            httpServer.off("error", onListenError);
            const addr = httpServer.address();
            const actualPort = typeof addr === "object" && addr ? addr.port : port;
            resolve({
              port: actualPort,
              rooms,
              management,
              tradeService,
              guildService,
              guildVaultService,
              guildMissionService,
              guildChatRouter,
              mailboxService,
              attendanceService,
              eventService,
              giftCodeService,
              onboardingAuth,
              close: () =>
                new Promise<void>((resClose) => {
                  clearInterval(heartbeatTimer);
                  clearInterval(tradeSweepTimer);
                  unsubscribeGuildNotifications();
                  for (const room of rooms.values()) {
                    for (const seat of room.reservedSeats.values()) {
                      clearTimeout(seat.graceTimer);
                    }
                    room.reservedSeats.clear();
                  }
                  const forceClose = setTimeout(() => {
                    for (const client of wss.clients) client.terminate();
                  }, 2_000);
                  forceClose.unref();
                  for (const client of wss.clients) {
                    if (client.readyState === WebSocket.OPEN) {
                      client.send(JSON.stringify({ op: "server_shutdown", retryAfterMs: 30_000 }));
                      client.close(1012, "Server restarting");
                    } else {
                      client.terminate();
                    }
                  }
                  wss.close(() => {
                    httpServer.close(() => {
                      clearTimeout(forceClose);
                      resClose();
                    });
                  });
                }),
            });
          });
        })
    );
}

// Run standalone when executed via `npm run server`
const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].endsWith("coopServer.ts") ||
    process.argv[1].endsWith("coopServer.js") ||
    process.argv[1].endsWith("coopServer.mjs"));

if (isDirectRun || process.env.PIXTEL_RUN_SERVER === "1") {
  const hasCloudRepo = Boolean(SupabasePlayerDataRepository.fromEnvironment());
  const localDevRepo =
    !hasCloudRepo && process.env.PIXTEL_DISABLE_LOCAL_FALLBACK !== "1"
      ? new InMemoryPlayerDataRepository()
      : undefined;
  startCoopServer(
    Number(process.env.PORT || 8787),
    "0.0.0.0",
    localDevRepo ? { repository: localDevRepo, accountVerifier: localDevRepo } : {}
  ).then((srv) => {
    console.log(`========================================================`);
    console.log(`  PIXTEL DEDICATED CO-OP SERVER ONLINE`);
    console.log(`  Server:    ${srv.port}`);
    console.log(`  Health:    http://127.0.0.1:${srv.port}/healthz`);
    if (localDevRepo) {
      console.log(`  Auth/Save: Local In-Memory Dev Store (set SUPABASE_URL for Cloud)`);
    }
    console.log(`========================================================`);
    let shuttingDown = false;
    const shutdown = (signal: string) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.info(`${signal} received; closing WebSocket clients and HTTP server.`);
      void srv.close().catch((error: unknown) => {
        console.error("Graceful shutdown failed:", error);
        process.exitCode = 1;
      });
    };
    process.once("SIGTERM", () => shutdown("SIGTERM"));
    process.once("SIGINT", () => shutdown("SIGINT"));
  }).catch((error: unknown) => {
    console.error("Could not start PIXTEL server:", error);
    process.exitCode = 1;
  });
}
