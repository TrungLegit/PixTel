import "dotenv/config";
import http from "node:http";
import { isIP } from "node:net";
import { createHash, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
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
import {
  GATEWAY_CHAT_CHANNELS,
  MAX_COOP_PLAYERS,
  WS_PROTOCOL_VERSION,
  generateRoomCode,
  normalizeRoomCode,
  type GameServerSummary,
  type GatewayChatChannel,
  type GatewayChatMessage,
  type PlayerNetSnapshot,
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
import { GAME_SERVERS } from "./serverConfig";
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
  MailboxError,
  MailboxService,
  MemoryMailboxStore,
  type MailboxStore,
} from "./mailboxService";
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

interface ConnectedPeer {
  id: string;
  name: string;
  ws: WebSocket;
  roomCode: string | null;
  gateway: GatewaySession | null;
  lastRoomChatAt: number;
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
}

interface CoopRoom {
  code: string;
  hostId: string;
  members: Map<string, ConnectedPeer>;
  createdAt: number;
}

export interface RunningCoopServer {
  port: number;
  rooms: Map<string, CoopRoom>;
  tradeService: TradeService;
  guildService: GuildService;
  guildVaultService: GuildVaultService;
  guildMissionService: GuildMissionService;
  guildChatRouter: GuildChatRouter;
  mailboxService: MailboxService;
  attendanceService: AttendanceService;
  eventService: EventService;
  giftCodeService: GiftCodeService;
  close: () => Promise<void>;
}

export interface CoopServerOptions {
  repository?: PlayerDataRepository;
  accountVerifier?: AccountVerifier;
  allowedOrigins?: string[];
  trustProxy?: boolean;
  version?: string;
  maintenanceToken?: string;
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
}

const MAX_SAVE_BYTES = 64 * 1024;
const MAX_COOP_ROOMS = 25;
const MAX_CHAT_LENGTH = 240;
const CHAT_HISTORY_LIMIT = 100;
const CHAT_RATE_LIMIT_MS = 1_000;
const WORLD_CHAT_COOLDOWN_MS = 5_000;
const PRESENCE_RATE_LIMIT_MS = 80;
const MAX_MAP_ID_LENGTH = 64;
const MAX_MAP_INSTANCE_PLAYERS = 20;
const VALID_MAP_IDS = new Set<string>(Object.keys(MAP_CATALOG));
const VALID_LOOT_SOURCE_KINDS = new Set<LootSourceKind>(["enemy", "boss", "chest", "mine"]);

function cryptoRandomFloat(): number {
  return randomInt(0, 0x1_0000_0000) / 0x1_0000_0000;
}

function deriveUuidFromSeed(seed: string): string {
  const bytes = createHash("sha256").update(seed).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
const DEFAULT_ORIGINS = [
  "https://trunglegit.github.io",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
];
const VALID_CLASS_IDS = new Set<ClassId>(["prism_knight", "chroma_mage", "bit_rogue", "pixel_tinker"]);
const VALID_ANIM_STATES = new Set(["idle", "run", "attack", "charge", "dash"]);
const VALID_ATTACK_KINDS = new Set([
  "punch_1", "punch_2", "punch_3", "uppercut", "slash_1", "slash_2", "cleave", "thrust",
  "overhead_slam", "halberd_sweep", "iaido_draw", "flurry_1", "flurry_2", "spin",
  "dual_cross_slash", "chakram_throw", "cast_1", "cast_2", "cast_3",
]);
const VALID_ELEMENTS = new Set([
  "fire", "ice", "nature", "volt", "wind", "quake", "void", "chroma", "prism",
]);

function boundedNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback;
}

function isValidMapId(value: unknown): value is MapId {
  return typeof value === "string" && value.length <= MAX_MAP_ID_LENGTH && VALID_MAP_IDS.has(value);
}

function sanitizeGatewayPlayer(
  value: unknown,
  userId: string,
  username: string,
  guildTag?: string | null
): PlayerNetSnapshot | null {
  if (!isRecord(value) || typeof value.classId !== "string" || !VALID_CLASS_IDS.has(value.classId as ClassId)) {
    return null;
  }
  const equipSource = isRecord(value.equip) ? value.equip : {};
  const equip: Record<EquipSlot, PlayerNetSnapshot["equip"][EquipSlot]> = {
    helmet: null,
    armor: null,
    weapon: null,
    boots: null,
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
  const facingDir = ["down", "up", "left", "right"].includes(String(value.facingDir))
    ? value.facingDir as PlayerNetSnapshot["facingDir"]
    : "down";
  return {
    id: userId,
    name: username,
    isHost: false,
    classId: value.classId as ClassId,
    level: Math.round(boundedNumber(value.level, 1, 1, 100)),
    hp: boundedNumber(value.hp, maxHp, 0, maxHp),
    maxHp,
    x: boundedNumber(value.x, 0, -1_000_000, 1_000_000),
    y: boundedNumber(value.y, 0, -1_000_000, 1_000_000),
    facing: value.facing === -1 ? -1 : 1,
    facingDir,
    aimAngle: boundedNumber(value.aimAngle, 0, -Math.PI * 4, Math.PI * 4),
    downed: value.downed === true,
    ...(value.inCombat === true ? { inCombat: true } : {}),
    ...(value.bossActive === true ? { bossActive: true } : {}),
    ...(guildTag ? { guildTag: guildTag.slice(0, 5) } : {}),
    title: typeof value.title === "string" ? value.title.slice(0, 64) : undefined,
    aura: typeof value.aura === "string" ? value.aura.slice(0, 64) : undefined,
    animState: typeof value.animState === "string" && VALID_ANIM_STATES.has(value.animState)
      ? value.animState as PlayerNetSnapshot["animState"]
      : "idle",
    attackKind: typeof value.attackKind === "string" && VALID_ATTACK_KINDS.has(value.attackKind)
      ? value.attackKind as PlayerNetSnapshot["attackKind"]
      : "punch_1",
    attackProgress: boundedNumber(value.attackProgress, 0, 0, 1),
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

function maskBannedWords(value: string, bannedWords: readonly string[]): string {
  let result = value;
  for (const word of bannedWords) {
    const clean = word.trim();
    if (!clean) continue;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(escaped, "giu"), (match) => "*".repeat(match.length));
  }
  return result;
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
  const accountVerifier = options.accountVerifier ?? supabaseRepository;
  const allowedOrigins = new Set(
    options.allowedOrigins ??
      (process.env.ALLOWED_ORIGINS ?? DEFAULT_ORIGINS.join(","))
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
  );
  const trustProxy = options.trustProxy ?? process.env.TRUST_PROXY === "1";
  const version = options.version ?? process.env.npm_package_version ?? "0.0.0";
  const maxCharacters = Math.min(3, Math.max(1, Number(process.env.MAX_CHARACTERS_PER_ACCOUNT) || 1));
  const rooms = new Map<string, CoopRoom>();
  const gatewayPeers = new Set<ConnectedPeer>();
  const pendingGatewayUsers = new Map<string, string>();
  const chatHistory = new Map<string, GatewayChatMessage[]>();
  const reportLimits = new Map<string, { startedAt: number; count: number }>();
  const roomReactionEventAt = new Map<string, number>();
  const lootUserLocks = new Map<string, Promise<unknown>>();
  const tradeClock = options.tradeClock ?? (() => Date.now());
  const tradeReconnectGraceMs = options.tradeReconnectGraceMs ?? TRADE_RECONNECT_GRACE_MS;
  const disconnectedTradeContexts = new Map<string, { ctx: TradePlayerContext; expiresAt: number }>();
  const pendingWsTradeRequests = new Map<string, Array<{ requestId: string; consumed: boolean }>>();

  const findGatewayPeerByUserId = (userId: string): ConnectedPeer | undefined =>
    Array.from(gatewayPeers).find((peer) => peer.gateway?.userId === userId);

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
      saveBridge: repository
        ? {
            getSave: async (userId, slot) => {
              const rec = await repository.getSave(userId, slot);
              if (!rec) return null;
              const cleaned = sanitizeSaveData(rec.save);
              if (!cleaned) return null;
              return { save: cleaned, version: rec.version, updatedAt: rec.updatedAt };
            },
            putSave: async (userId, slot, save, expectedVersion, idempotencyKey) =>
              repository.putSave(userId, slot, save, expectedVersion, idempotencyKey),
          }
        : null,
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
      const match = Array.from(gatewayPeers).find(
        (p) =>
          p.gateway &&
          p.gateway.userId !== initiatorUserId &&
          (!initiatorPeer?.gateway || p.gateway.serverId === initiatorPeer.gateway.serverId) &&
          p.gateway.username.toLowerCase() === targetLower
      );
      if (match?.gateway) return match.gateway.userId;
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
        const online = Array.from(gatewayPeers).find(
          (p) => p.gateway && p.gateway.username.toLowerCase() === needle
        );
        if (online?.gateway) {
          return { userId: online.gateway.userId, username: online.gateway.username };
        }
        return null;
      },
    });

  const bannedWords = (process.env.CHAT_BANNED_WORDS ?? "")
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, 100);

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
    for (const targetUserId of event.targetUserIds) {
      const peer = findGatewayPeerByUserId(targetUserId);
      if (!peer || peer.ws.readyState !== WebSocket.OPEN) continue;
      peer.ws.send(
        JSON.stringify({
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
        } satisfies WsServerToClientMsg)
      );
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
      guildId: log.guildId,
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
  let nextSeq = 1;

  const respond = (res: http.ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(body));
  };
  const playerContext = async (req: http.IncomingMessage) => {
    const token = bearerToken(req);
    if (!token || !accountVerifier || !repository) return null;
    const userId = await accountVerifier.getUserId(token);
    if (!userId) return null;
    const username = await repository.getUsername(userId);
    return username ? { userId, username } : null;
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
      online: Array.from(gatewayPeers).some((peer) => peer.gateway?.userId === contact.userId),
    }));

  const handleHttp = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const origin = req.headers.origin;
    const originAllowed = typeof origin !== "string" || allowedOrigins.has(origin);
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
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key");
      res.writeHead(204).end();
      return;
    }
    if (isApiRequest && !originAllowed) {
      respond(res, 403, { error: "Origin is not allowed." });
      return;
    }

    const secureRequest =
      Boolean((req.socket as typeof req.socket & { encrypted?: boolean }).encrypted) ||
      (trustProxy && req.headers["x-forwarded-proto"] === "https") ||
      isLoopbackAddress(req.socket.remoteAddress);
    if (path === "/healthz" || path === "/health" || path === "/") {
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
    if (req.method === "GET" && path === "/api/servers") {
      const servers: GameServerSummary[] = GAME_SERVERS.map((server) => {
        const onlinePlayers = Array.from(gatewayPeers).filter((peer) => peer.gateway?.serverId === server.id).length;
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
    if (!repository || !accountVerifier) {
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
        respond(res, 200, { removed: baseRemoved + mailboxRemoved });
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
        for (const peer of gatewayPeers) {
          if (peer.gateway?.userId === muted.userId) peer.gateway.mutedUntil = expiresAt;
        }
        respond(res, 200, { user: muted, expiresAt });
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
        respond(res, 401, { error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." });
        return;
      }
      if (req.method === "GET" && path === "/api/me") {
        respond(res, 200, { id: context.userId, username: context.username });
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
        const currentSession = Array.from(gatewayPeers)
          .find((peer) => peer.gateway?.userId === context.userId)?.gateway;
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
            const targetPeer = Array.from(gatewayPeers)
              .find((peer) => peer.gateway?.userId === contact.userId);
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
            const currentPeer = Array.from(gatewayPeers)
              .find((peer) => peer.gateway?.userId === context.userId);
            if (
              targetPeer?.gateway?.player &&
              currentPeer?.gateway?.serverId === targetPeer.gateway.serverId &&
              currentPeer.gateway.mapId === targetPeer.gateway.mapId &&
              currentPeer.gateway.instanceId === targetPeer.gateway.instanceId
            ) {
              sendTo(currentPeer.ws, {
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
        const now = Date.now();
        for (const [userId, limit] of reportLimits) {
          if (now - limit.startedAt >= 60 * 60 * 1_000) reportLimits.delete(userId);
        }
        const bucket = reportLimits.get(context.userId);
        const current = !bucket || now - bucket.startedAt >= 60 * 60 * 1_000
          ? { startedAt: now, count: 0 }
          : bucket;
        if (current.count >= 5) {
          respond(res, 429, { error: "Bạn đã đạt giới hạn 5 báo cáo mỗi giờ." });
          return;
        }
        current.count += 1;
        reportLimits.set(context.userId, current);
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
        const activeGateway = Array.from(gatewayPeers).find(
          (peer) => peer.gateway?.userId === context.userId
        )?.gateway;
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
            for (const targetUserId of memberIds) {
              const memberPeer = findGatewayPeerByUserId(targetUserId);
              if (!memberPeer || memberPeer.ws.readyState !== WebSocket.OPEN) continue;
              sendTo(memberPeer.ws, {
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
              });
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
            const memberIds = afterDetails.members.map((m) => m.userId);
            for (const targetUserId of memberIds) {
              const memberPeer = findGatewayPeerByUserId(targetUserId);
              if (!memberPeer || memberPeer.ws.readyState !== WebSocket.OPEN) continue;
              sendTo(memberPeer.ws, {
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
              });
              if (leveledUp) {
                sendTo(memberPeer.ws, {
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
                });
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
      if (typeof headerOrigin === "string" && !allowedOrigins.has(headerOrigin)) {
        callback(false, 403, "Origin is not allowed.");
        return;
      }
      callback(true);
    },
  });

  const sendTo = (ws: WebSocket, msg: WsServerToClientMsg) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  };

  const onlineCount = (serverId: string): number =>
    Array.from(gatewayPeers).filter((peer) => peer.gateway?.serverId === serverId).length;
  const serverSummary = (serverId: string): GameServerSummary | null => {
    const config = GAME_SERVERS.find((server) => server.id === serverId);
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
    chatHistory.set(key, history);
  };
  const sendGatewayError = (peer: ConnectedPeer, message: string) =>
    sendTo(peer.ws, { op: "gateway_error", message });
  const allocateMapInstance = (serverId: string, mapId: string, excludePeer?: ConnectedPeer): string => {
    const occupancy = new Map<string, number>();
    for (const candidate of gatewayPeers) {
      if (candidate === excludePeer) continue;
      const session = candidate.gateway;
      if (session?.serverId === serverId && session.mapId === mapId) {
        occupancy.set(session.instanceId, (occupancy.get(session.instanceId) ?? 0) + 1);
      }
    }
    for (let index = 1; ; index++) {
      const instanceId = `${mapId}:${index}`;
      if ((occupancy.get(instanceId) ?? 0) < MAX_MAP_INSTANCE_PLAYERS) return instanceId;
    }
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
    const players = Array.from(gatewayPeers)
      .filter((other) =>
        other !== peer &&
        other.gateway?.serverId === session.serverId &&
        other.gateway.mapId === mapId &&
        other.gateway.instanceId === instanceId
      )
      .flatMap((other) => other.gateway?.player ? [other.gateway.player] : []);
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
    const sourceUserId = message.op === "gateway_presence"
      ? message.action === "upsert"
        ? message.player.id
        : message.playerId
      : null;
    const sourceSession = sourceUserId
      ? Array.from(gatewayPeers).find((peer) => peer.gateway?.userId === sourceUserId)?.gateway
      : null;
    for (const target of gatewayPeers) {
      if (
        target !== exceptPeer &&
        target.gateway?.serverId === serverId &&
        target.gateway.mapId === mapId &&
        (message.op !== "gateway_presence" || target.gateway.instanceId === message.instanceId)
      ) {
        if (
          sourceUserId &&
          message.op === "gateway_presence" &&
          message.action === "upsert" &&
          (target.gateway.blockedUserIds.has(sourceUserId) ||
            sourceSession?.blockedUserIds.has(target.gateway.userId))
        ) continue;
        sendTo(target.ws, message);
      }
    }
  };
  refreshOnlinePeerGuildState = async (userId: string) => {
    const peer = findGatewayPeerByUserId(userId);
    if (!peer?.gateway) return;
    const pg = await guildService.getPlayerGuild(userId).catch(() => null);
    if (!peer.gateway) return;
    const prevTag = peer.gateway.guildTag;
    peer.gateway.guildId = pg?.guild.id ?? null;
    peer.gateway.guildTag = pg?.guild.tag ?? null;
    peer.gateway.guildRole = pg?.member.role ?? null;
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
  const leaveGateway = (peer: ConnectedPeer, options?: { socketClosed?: boolean }) => {
    const session = peer.gateway;
    if (!session) return;
    const disconnectSnapshot = buildGatewayTradeContext(session, false);
    peer.gateway = null;
    gatewayPeers.delete(peer);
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
      disconnectedTradeContexts.set(session.userId, {
        ctx: disconnectSnapshot,
        expiresAt: tradeClock() + tradeReconnectGraceMs + 5_000,
      });
      void tradeService.handleDisconnect(session.userId).catch((error: unknown) => {
        console.warn("Trade disconnect handling failed:", error);
      });
    } else {
      void (async () => {
        const active = await tradeService.getActiveSessionForUser(session.userId);
        if (active) {
          await tradeService.cancelTrade({
            tradeId: active.id,
            actorUserId: session.userId,
            reason: "gateway_left",
          });
        }
      })().catch(() => {});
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
    const config = GAME_SERVERS.find((server) => server.id === msg.serverId);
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
    try {
      const userId = await accountVerifier.getUserId(msg.accessToken);
      if (!userId) {
        sendGatewayError(peer, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
        return;
      }
      if (peer.ws.readyState !== WebSocket.OPEN) return;
      if (
        pendingGatewayUsers.has(userId) ||
        Array.from(gatewayPeers).some((other) => other.gateway?.userId === userId)
      ) {
        sendGatewayError(peer, "Tài khoản này đang kết nối Gateway ở một cửa sổ khác.");
        return;
      }
      const pendingForServer = Array.from(pendingGatewayUsers.values())
        .filter((serverId) => serverId === config.id).length;
      if (onlineCount(config.id) + pendingForServer >= config.capacity) {
        sendGatewayError(peer, "Máy chủ đã đầy.");
        return;
      }
      pendingGatewayUsers.set(userId, config.id);
      try {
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
        gatewayPeers.add(peer);
        disconnectedTradeContexts.delete(userId);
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
        const players = Array.from(gatewayPeers)
          .filter((other) =>
            other !== peer &&
            other.gateway?.serverId === config.id &&
            other.gateway.mapId === mapId &&
            other.gateway.instanceId === peer.gateway?.instanceId
          )
          .flatMap((other) => other.gateway?.player ? [other.gateway.player] : []);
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
      } finally {
        pendingGatewayUsers.delete(userId);
      }
    } catch (error) {
      console.error("Gateway authentication failed:", error);
      sendGatewayError(peer, "Không thể xác thực phiên Gateway. Vui lòng thử lại.");
    }
  };
  const handleGatewayPresence = (peer: ConnectedPeer, msg: Extract<WsClientToServerMsg, { op: "gateway_presence" }>) => {
    const session = peer.gateway;
    if (!session || !isValidMapId(msg.mapId) || msg.mapId !== session.mapId) return;
    const now = Date.now();
    if (now - session.lastPresenceAt < PRESENCE_RATE_LIMIT_MS) return;
    const player = sanitizeGatewayPlayer(msg.player, session.userId, session.username, session.guildTag);
    if (!player) return;
    session.lastPresenceAt = now;
    session.player = player;
    if (player.downed || player.inCombat || player.bossActive) {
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
    broadcastGateway(session.serverId, session.mapId, {
      op: "gateway_presence",
      action: "upsert",
      mapId: session.mapId,
      instanceId: session.instanceId,
      player,
    }, peer);
  };
  const resolveWhisperTarget = (session: GatewaySession, username: string) =>
    Array.from(gatewayPeers).find((candidate) =>
      candidate.gateway?.serverId === session.serverId &&
      candidate.gateway.username.toLocaleLowerCase() === username.toLocaleLowerCase()
    );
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
      const allChatPeers = Array.from(gatewayPeers)
        .map(toChatPeer)
        .filter((cp): cp is GuildChatPeer => cp !== null);
      const routed = guildChatRouter.sendGuildMessage(senderChatPeer, text, allChatPeers, now);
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
    text = maskBannedWords(text, bannedWords);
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
      sendTo(peer.ws, { op: "gateway_chat", message });
      sendTo(target.ws, { op: "gateway_chat", message });
      return;
    }
    addChatHistory(message);
    for (const target of gatewayPeers) {
      const targetSession = target.gateway;
      if (!targetSession || targetSession.serverId !== session.serverId) continue;
      if (
        channel === "area" &&
        (targetSession.mapId !== session.mapId || targetSession.instanceId !== session.instanceId)
      ) continue;
      if (
        targetSession.blockedUserIds.has(session.userId) ||
        session.blockedUserIds.has(targetSession.userId)
      ) continue;
      sendTo(target.ws, { op: "gateway_chat", message });
    }
  };

  const removePeerFromRoom = (peer: ConnectedPeer) => {
    if (!peer.roomCode) return;
    const code = peer.roomCode;
    peer.roomCode = null;
    const room = rooms.get(code);
    if (!room) return;

    room.members.delete(peer.id);
    if (room.members.size === 0) {
      rooms.delete(code);
      return;
    }

    if (room.hostId === peer.id) {
      const nextHost = room.members.keys().next().value as string;
      room.hostId = nextHost;
    }

    for (const member of room.members.values()) {
      sendTo(member.ws, {
        op: "peer_left",
        clientId: peer.id,
        newHostId: room.hostId,
        memberCount: room.members.size,
      });
    }
  };

  wss.on("connection", (ws, req) => {
    if (wss.clients.size > MAX_COOP_ROOMS * MAX_COOP_PLAYERS) {
      ws.close(1013, "Server capacity reached.");
      return;
    }
    const origin = req.headers.origin;
    if (typeof origin === "string" && !allowedOrigins.has(origin)) {
      ws.close(1008, "Origin is not allowed.");
      return;
    }
    const peer: ConnectedPeer = {
      id: `c_${nextSeq++}_${Math.random().toString(36).slice(2, 6)}`,
      name: "Lữ Khách",
      ws,
      roomCode: null,
      gateway: null,
      lastRoomChatAt: 0,
    };

    ws.on("message", (raw) => {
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
        if (peer.gateway) {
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
        session.mapId = mapId;
        session.instanceId = allocateMapInstance(session.serverId, mapId, peer);
        session.player = null;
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
        removePeerFromRoom(peer);
        peer.name = typeof msg.name === "string" ? msg.name.trim().slice(0, 16) || "Chủ Phòng" : "Chủ Phòng";
        if (rooms.size >= MAX_COOP_ROOMS) {
          sendTo(ws, { op: "error", message: "Máy chủ đã đủ số phòng. Vui lòng thử lại sau." });
          return;
        }
        let code = normalizeRoomCode(typeof msg.roomCode === "string" ? msg.roomCode : generateRoomCode(6));
        if (code.length < 4 || rooms.has(code)) {
          code = generateRoomCode(6);
        }
        const room: CoopRoom = {
          code,
          hostId: peer.id,
          members: new Map([[peer.id, peer]]),
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        peer.roomCode = code;
        sendTo(ws, {
          op: "room_ready",
          roomCode: code,
          clientId: peer.id,
          isHost: true,
          hostId: peer.id,
          memberCount: 1,
        });
        return;
      }

      if (msg.op === "join_room") {
        removePeerFromRoom(peer);
        peer.name = typeof msg.name === "string" ? msg.name.trim().slice(0, 16) || "Đồng Đội" : "Đồng Đội";
        const code = normalizeRoomCode(typeof msg.roomCode === "string" ? msg.roomCode : "");
        const room = rooms.get(code);
        if (!room) {
          sendTo(ws, { op: "error", message: `Phòng [${code}] không tồn tại!` });
          return;
        }
        if (room.members.size >= MAX_COOP_PLAYERS) {
          sendTo(ws, {
            op: "error",
            message: `Phòng [${code}] đã đầy (${MAX_COOP_PLAYERS}/${MAX_COOP_PLAYERS})!`,
          });
          return;
        }

        room.members.set(peer.id, peer);
        peer.roomCode = code;

        sendTo(ws, {
          op: "room_ready",
          roomCode: code,
          clientId: peer.id,
          isHost: false,
          hostId: room.hostId,
          memberCount: room.members.size,
        });

        for (const member of room.members.values()) {
          if (member.id !== peer.id) {
            sendTo(member.ws, {
              op: "peer_joined",
              clientId: peer.id,
              name: peer.name,
              memberCount: room.members.size,
            });
          }
        }
        return;
      }

      if (msg.op === "leave_room") {
        removePeerFromRoom(peer);
        return;
      }

      if (msg.op === "relay") {
        if (!peer.roomCode) return;
        const room = rooms.get(peer.roomCode);
        if (!room || !isRecord(msg.packet) || typeof msg.packet.type !== "string") return;

        let packet = msg.packet;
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
          for (const member of room.members.values()) {
            if (member.id !== peer.id) {
              sendTo(member.ws, { op: "relay", fromId: peer.id, packet });
            }
          }
        }
      }
    });

    ws.on("close", () => {
      leaveGateway(peer, { socketClosed: true });
      removePeerFromRoom(peer);
    });
    ws.on("error", () => {
      leaveGateway(peer, { socketClosed: true });
      removePeerFromRoom(peer);
    });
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
              tradeService,
              guildService,
              guildVaultService,
              guildMissionService,
              guildChatRouter,
              mailboxService,
              attendanceService,
              eventService,
              giftCodeService,
              close: () =>
                new Promise<void>((resClose) => {
                  clearInterval(tradeSweepTimer);
                  unsubscribeGuildNotifications();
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
  startCoopServer().then((srv) => {
    console.log(`========================================================`);
    console.log(`  PIXTEL DEDICATED CO-OP SERVER ONLINE`);
    console.log(`  Server:    ${srv.port}`);
    console.log(`  Health:    http://127.0.0.1:${srv.port}/healthz`);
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
