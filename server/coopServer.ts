import "dotenv/config";
import http from "node:http";
import { isIP } from "node:net";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import {
  PlayerDataError,
  SupabasePlayerDataRepository,
  type AccountVerifier,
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
import { EQUIP_SLOTS, type ClassId, type EquipSlot, type InfusableElement } from "../src/data/types";
import { MAP_CATALOG } from "../src/data/maps";
import type { MapId } from "../src/data/types";
import { GAME_SERVERS } from "./serverConfig";
import { SlidingWindowRateLimiter, extractClientIp } from "./rateLimiter";
import { isProfanePlayerName, maskChatProfanity } from "../src/utils/playerName";
import { NetTelemetry } from "../src/net/netTelemetry";
import {
  checkCombatRateLimit,
  consumePacketBudget,
  createAntiCheatState,
  grantTeleportGrace,
  validatePlayerMovement,
  type AntiCheatPeerState,
} from "./antiCheat";
import { ServerWorldAuthority } from "./worldAuthority";

interface ConnectedPeer {
  id: string;
  name: string;
  ip: string;
  ws: WebSocket;
  roomCode: string | null;
  rejoinToken: string | null;
  gateway: GatewaySession | null;
  lastRoomChatAt: number;
  lastPongAt: number;
  antiCheat: AntiCheatPeerState;
  chatBurstTimestamps: number[];
  lastChatText: string;
  lastChatTextAt: number;
}

interface GatewaySession {
  userId: string;
  username: string;
  serverId: string;
  mapId: string;
  instanceId: string;
  partyCode: string;
  player: PlayerNetSnapshot | null;
  visiblePeers: Set<string>;
  lastChatAt: number;
  lastWorldChatAt: number;
  lastPresenceAt: number;
  lastWhisperFrom: { userId: string; username: string } | null;
  blockedUserIds: Set<string>;
  mutedUntil: number;
}

interface RoomRejoinReservation {
  peerId: string;
  name: string;
  wasHost: boolean;
  disconnectedAt: number | null;
}

interface CoopRoom {
  code: string;
  hostId: string;
  members: Map<string, ConnectedPeer>;
  rejoinTokens: Map<string, RoomRejoinReservation>;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
  createdAt: number;
}

export interface RunningCoopServer {
  port: number;
  rooms: Map<string, CoopRoom>;
  close: () => Promise<void>;
}

export interface CoopServerOptions {
  repository?: PlayerDataRepository;
  accountVerifier?: AccountVerifier;
  allowedOrigins?: string[];
  trustProxy?: boolean;
  version?: string;
  maintenanceToken?: string;
  heartbeatIntervalMs?: number;
  heartbeatTimeoutMs?: number;
  roomGraceMs?: number;
}

const MAX_SAVE_BYTES = 64 * 1024;
const MAX_COOP_ROOMS = 25;
const MAX_CHAT_LENGTH = 240;
const CHAT_HISTORY_LIMIT = 100;
const CHAT_RATE_LIMIT_MS = 1_000;
const WORLD_CHAT_COOLDOWN_MS = 5_000;
const CHAT_BURST_MAX = 4;
const CHAT_BURST_WINDOW_MS = 6_000;
const CHAT_REPEAT_COOLDOWN_MS = 4_000;
const PRESENCE_RATE_LIMIT_MS = 75;
const AOI_ENTER_RADIUS = 640;
const AOI_EXIT_RADIUS = 700;
const MAX_MAP_ID_LENGTH = 64;
const MAX_MAP_INSTANCE_PLAYERS = 20;
const VALID_MAP_IDS = new Set<string>(Object.keys(MAP_CATALOG));
const DEFAULT_ORIGINS = [
  "https://trunglegit.github.io",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
];
const VALID_CLASS_IDS = new Set<ClassId>(["prism_knight", "chroma_mage", "bit_rogue", "pixel_tinker"]);
const VALID_ANIM_STATES = new Set(["idle", "run", "attack", "charge", "dash"]);
const VALID_ATTACK_KINDS = new Set([
  "punch_1", "punch_2", "punch_3", "uppercut",
  "slash_1", "slash_2", "cleave", "thrust",
  "overhead_slam", "halberd_sweep", "iaido_draw",
  "flurry_1", "flurry_2", "spin", "dual_cross_slash", "chakram_throw",
  "cast_1", "cast_2", "cast_3", "cast_heavy", "cast_ult", "orb_levitate", "staff_whirl",
  "shoot", "shoot_heavy", "beam", "recoil_barrage", "storm",
  "b1_lance_refract", "b1_astrolabe_cast", "b1_chrono_recoil",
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
  username: string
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
    accountId: userId,
    name: username,
    isHost: false,
    classId: value.classId as ClassId,
    level: Math.round(boundedNumber(value.level, 1, 1, 100)),
    hp: boundedNumber(value.hp, maxHp, 0, maxHp),
    maxHp,
    x: boundedNumber(value.x, 0, -1_000_000, 1_000_000),
    y: boundedNumber(value.y, 0, -1_000_000, 1_000_000),
    vx: boundedNumber(value.vx, 0, -1_000, 1_000),
    vy: boundedNumber(value.vy, 0, -1_000, 1_000),
    facing: value.facing === -1 ? -1 : 1,
    facingDir,
    aimAngle: boundedNumber(value.aimAngle, 0, -Math.PI * 4, Math.PI * 4),
    downed: value.downed === true,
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
  const supabaseRepository =
    !options.repository || !options.accountVerifier ? SupabasePlayerDataRepository.fromEnvironment() : null;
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
  const recentGatewayJoinAt = new Map<string, number>();
  const activeAccountSessions = new Map<string, { leaseId: string; claimedAt: number; gatewayPeer: ConnectedPeer | null }>();
  const chatHistory = new Map<string, GatewayChatMessage[]>();
  const reportLimits = new Map<string, { startedAt: number; count: number }>();
  const precheckIpLimiter = new SlidingWindowRateLimiter(20, 60_000);
  const authFailedIpLimiter = new SlidingWindowRateLimiter(12, 60_000);
  const sessionClaimLimiter = new SlidingWindowRateLimiter(15, 60_000);
  const apiIpLimiter = new SlidingWindowRateLimiter(120, 60_000);
  const saveWriteLimiter = new SlidingWindowRateLimiter(30, 60_000);
  const wsJoinIpLimiter = new SlidingWindowRateLimiter(100, 60_000);
  const wsFailedAuthLimiter = new SlidingWindowRateLimiter(10, 60_000);
  const wsAccountJoinLimiter = new SlidingWindowRateLimiter(10, 60_000);
  const bannedWords = (process.env.CHAT_BANNED_WORDS ?? "")
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, 100);
  const heartbeatIntervalMs = options.heartbeatIntervalMs ?? 15_000;
  const heartbeatTimeoutMs = options.heartbeatTimeoutMs ?? 35_000;
  const roomGraceMs = options.roomGraceMs ?? 45_000;
  const worldAuthority = new ServerWorldAuthority();
  const serverTelemetry = new NetTelemetry();
  let nextSeq = 1;

  const respond = (res: http.ServerResponse, status: number, body: unknown, extraHeaders?: Record<string, string>) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...extraHeaders });
    res.end(JSON.stringify(body));
  };
  const respondRateLimited = (res: http.ServerResponse, retryAfterSeconds: number, message: string) => {
    respond(
      res,
      429,
      { error: `${message} Vui lòng thử lại sau ${retryAfterSeconds} giây.`, code: "RATE_LIMITED" },
      { "Retry-After": String(retryAfterSeconds) }
    );
  };
  let kickGatewayPeer: (peer: ConnectedPeer, message: string) => void = () => {};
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
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key, X-Session-Lease");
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
      const net = serverTelemetry.snapshot();
      respond(res, 200, {
        service: "pixtel-game-server",
        status: "ok",
        version,
        activeRooms: rooms.size,
        onlinePlayers,
        telemetry: {
          txKBps: net.txKBps,
          rxKBps: net.rxKBps,
          txPackets: net.txPackets,
          rxPackets: net.rxPackets,
        },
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
          const removed = await repository.cleanupExpiredIdempotencyKeys();
          respond(res, 200, { removed });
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
      const clientIp = extractClientIp(req, trustProxy);
      const apiLimit = apiIpLimiter.consume(clientIp);
      if (!apiLimit.allowed) {
        respondRateLimited(res, apiLimit.retryAfterSeconds, "Quá nhiều yêu cầu tới máy chủ.");
        return;
      }
      if (req.method === "POST" && path === "/api/auth/precheck") {
        const preLimit = precheckIpLimiter.consume(clientIp);
        if (!preLimit.allowed) {
          respondRateLimited(res, preLimit.retryAfterSeconds, "Bạn đang kiểm tra đăng ký quá nhanh.");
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
      if (req.method === "POST" && path === "/api/internal/maintenance/cleanup") {
        if (!hasMaintenanceAccess(req)) {
          respond(res, 401, { error: "Không có quyền chạy bảo trì." });
          return;
        }
        const removed = await repository.cleanupExpiredIdempotencyKeys();
        respond(res, 200, { removed });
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
      const context = await playerContext(req);
      if (!context) {
        if (typeof req.headers.authorization === "string") {
          const failLimit = authFailedIpLimiter.consume(clientIp);
          if (!failLimit.allowed) {
            respondRateLimited(res, failLimit.retryAfterSeconds, "Thử xác thực quá nhiều lần.");
            return;
          }
        }
        respond(res, 401, { error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.", code: "SESSION_INVALID" });
        return;
      }
      if (req.method === "GET" && path === "/api/me") {
        respond(res, 200, { id: context.userId, username: context.username });
        return;
      }
      if (req.method === "POST" && path === "/api/session/claim") {
        const claimLimit = sessionClaimLimiter.consume(`${clientIp}:${context.userId}`);
        if (!claimLimit.allowed) {
          respondRateLimited(res, claimLimit.retryAfterSeconds, "Bạn đang làm mới phiên quá nhanh.");
          return;
        }
        let kickedPrevious = false;
        const previous = activeAccountSessions.get(context.userId);
        if (previous?.gatewayPeer) {
          kickGatewayPeer(previous.gatewayPeer, "Tài khoản vừa đăng nhập ở một cửa sổ hoặc thiết bị khác.");
          kickedPrevious = true;
        }
        for (const existingPeer of Array.from(gatewayPeers)) {
          if (existingPeer.gateway?.userId === context.userId) {
            kickGatewayPeer(existingPeer, "Tài khoản vừa đăng nhập ở một cửa sổ hoặc thiết bị khác.");
            kickedPrevious = true;
          }
        }
        const leaseId = randomUUID();
        activeAccountSessions.set(context.userId, { leaseId, claimedAt: Date.now(), gatewayPeer: null });
        respond(res, 200, {
          id: context.userId,
          username: context.username,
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
            kickGatewayPeer(active.gatewayPeer, "Tài khoản đã đăng xuất.");
          }
          for (const existingPeer of Array.from(gatewayPeers)) {
            if (existingPeer.gateway?.userId === context.userId) {
              kickGatewayPeer(existingPeer, "Tài khoản đã đăng xuất.");
            }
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
        const currentSession = Array.from(gatewayPeers)
          .find((peer) => peer.gateway?.userId === context.userId)?.gateway;
        if (relation === "blocked" && currentSession) {
          if (enabled) currentSession.blockedUserIds.add(contact.userId);
          else currentSession.blockedUserIds.delete(contact.userId);
          if (enabled) {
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
        const saveLimit = saveWriteLimiter.consume(`${clientIp}:${context.userId}`);
        if (!saveLimit.allowed) {
          respondRateLimited(res, saveLimit.retryAfterSeconds, "Bạn đang lưu save quá nhanh.");
          return;
        }
        const activeSession = activeAccountSessions.get(context.userId);
        if (activeSession) {
          const suppliedLease = typeof req.headers["x-session-lease"] === "string"
            ? req.headers["x-session-lease"].trim()
            : "";
          if (!suppliedLease || suppliedLease !== activeSession.leaseId) {
            respond(res, 409, {
              error: "Phiên đăng nhập này đã bị thay thế ở thiết bị hoặc cửa sổ khác. Đã chặn ghi đè save để bảo vệ dữ liệu.",
              code: "SESSION_SUPERSEDED",
            });
            return;
          }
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
        const saveLimit = saveWriteLimiter.consume(`${clientIp}:${context.userId}`);
        if (!saveLimit.allowed) {
          respondRateLimited(res, saveLimit.retryAfterSeconds, "Bạn đang lưu save quá nhanh.");
          return;
        }
        const activeSession = activeAccountSessions.get(context.userId);
        if (activeSession) {
          const suppliedLease = typeof req.headers["x-session-lease"] === "string"
            ? req.headers["x-session-lease"].trim()
            : "";
          if (!suppliedLease || suppliedLease !== activeSession.leaseId) {
            respond(res, 409, {
              error: "Phiên đăng nhập này đã bị thay thế ở thiết bị hoặc cửa sổ khác. Đã chặn ghi đè save để bảo vệ dữ liệu.",
              code: "SESSION_SUPERSEDED",
            });
            return;
          }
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
      respond(res, 404, { error: "Not found." });
    } catch (error) {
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
      const encoded = JSON.stringify(msg);
      serverTelemetry.recordTx(Buffer.byteLength(encoded, "utf8"));
      ws.send(encoded);
    }
  };

  const peerByWs = new Map<WebSocket, ConnectedPeer>();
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
  const allocateMapInstance = (
    serverId: string,
    mapId: string,
    partyCode = "",
    excludePeer?: ConnectedPeer
  ): string => {
    const cleanParty = normalizeRoomCode(partyCode);
    const occupancy = new Map<string, number>();
    let partyInstance = "";
    for (const candidate of gatewayPeers) {
      if (candidate === excludePeer) continue;
      const session = candidate.gateway;
      if (session?.serverId === serverId && session.mapId === mapId) {
        occupancy.set(session.instanceId, (occupancy.get(session.instanceId) ?? 0) + 1);
        if (cleanParty && session.partyCode === cleanParty && !partyInstance) {
          partyInstance = session.instanceId;
        }
      }
    }
    if (partyInstance && (occupancy.get(partyInstance) ?? 0) < MAX_MAP_INSTANCE_PLAYERS) {
      return partyInstance;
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
    const players = Array.from(gatewayPeers)
      .filter((other) =>
        other !== peer &&
        other.gateway?.serverId === session.serverId &&
        other.gateway.mapId === mapId &&
        other.gateway.instanceId === instanceId &&
        !other.gateway.blockedUserIds.has(session.userId) &&
        !session.blockedUserIds.has(other.gateway.userId)
      )
      .flatMap((other) => other.gateway?.player ? [other.gateway.player] : []);
    sendTo(peer.ws, {
      op: "gateway_map",
      mapId,
      instanceId,
      players,
      messages: [...worldMessages.slice(-50), ...areaMessages.slice(-50)].sort((a, b) => a.sentAt - b.sentAt),
    });
  };
  const deliverPresenceWithAoi = (senderPeer: ConnectedPeer, senderSession: GatewaySession, player: PlayerNetSnapshot) => {
    for (const target of gatewayPeers) {
      if (
        target === senderPeer ||
        !target.gateway ||
        target.gateway.serverId !== senderSession.serverId ||
        target.gateway.mapId !== senderSession.mapId ||
        target.gateway.instanceId !== senderSession.instanceId
      ) continue;
      if (
        target.gateway.blockedUserIds.has(senderSession.userId) ||
        senderSession.blockedUserIds.has(target.gateway.userId)
      ) {
        if (target.gateway.visiblePeers.delete(senderSession.userId)) {
          sendTo(target.ws, {
            op: "gateway_presence",
            action: "remove",
            mapId: senderSession.mapId,
            instanceId: senderSession.instanceId,
            playerId: senderSession.userId,
          });
        }
        continue;
      }
      if (!target.gateway.player) {
        sendTo(target.ws, {
          op: "gateway_presence",
          action: "upsert",
          mapId: senderSession.mapId,
          instanceId: senderSession.instanceId,
          player,
        });
        continue;
      }
      const dist = Math.hypot(player.x - target.gateway.player.x, player.y - target.gateway.player.y);
      const alreadyVisible = target.gateway.visiblePeers.has(senderSession.userId);
      const inRange = alreadyVisible ? dist <= AOI_EXIT_RADIUS : dist <= AOI_ENTER_RADIUS;
      if (inRange) {
        target.gateway.visiblePeers.add(senderSession.userId);
        sendTo(target.ws, {
          op: "gateway_presence",
          action: "upsert",
          mapId: senderSession.mapId,
          instanceId: senderSession.instanceId,
          player,
        });
        if (!senderSession.visiblePeers.has(target.gateway.userId)) {
          senderSession.visiblePeers.add(target.gateway.userId);
          sendTo(senderPeer.ws, {
            op: "gateway_presence",
            action: "upsert",
            mapId: senderSession.mapId,
            instanceId: senderSession.instanceId,
            player: target.gateway.player,
          });
        }
      } else if (alreadyVisible) {
        target.gateway.visiblePeers.delete(senderSession.userId);
        senderSession.visiblePeers.delete(target.gateway.userId);
        sendTo(target.ws, {
          op: "gateway_presence",
          action: "remove",
          mapId: senderSession.mapId,
          instanceId: senderSession.instanceId,
          playerId: senderSession.userId,
        });
        sendTo(senderPeer.ws, {
          op: "gateway_presence",
          action: "remove",
          mapId: senderSession.mapId,
          instanceId: senderSession.instanceId,
          playerId: target.gateway.userId,
        });
      }
    }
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
        (message.op !== "gateway_presence" || target.gateway.instanceId === message.instanceId) &&
        (message.op !== "gateway_combat_event" || target.gateway.instanceId === message.instanceId)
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
  const leaveGateway = (peer: ConnectedPeer) => {
    const session = peer.gateway;
    if (!session) return;
    peer.gateway = null;
    gatewayPeers.delete(peer);
    recentGatewayJoinAt.delete(session.userId);
    const active = activeAccountSessions.get(session.userId);
    if (active && active.gatewayPeer === peer) {
      active.gatewayPeer = null;
    }
    for (const other of gatewayPeers) {
      other.gateway?.visiblePeers.delete(session.userId);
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
  };
  kickGatewayPeer = (peer: ConnectedPeer, message: string) => {
    sendTo(peer.ws, { op: "session_kicked", message });
    leaveGateway(peer);
    try {
      peer.ws.close(4001, "Session superseded");
    } catch {
      peer.ws.terminate();
    }
  };
  const handleGatewayJoin = async (peer: ConnectedPeer, msg: Extract<WsClientToServerMsg, { op: "gateway_join" }>) => {
    const ipJoinLimit = wsJoinIpLimiter.consume(peer.ip);
    if (!ipJoinLimit.allowed) {
      sendGatewayError(peer, `Quá nhiều kết nối từ địa chỉ của bạn. Vui lòng thử lại sau ${ipJoinLimit.retryAfterSeconds} giây.`);
      return;
    }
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
        const failLimit = wsFailedAuthLimiter.consume(peer.ip);
        sendGatewayError(
          peer,
          failLimit.allowed
            ? "Phiên đăng nhập không hợp lệ hoặc đã hết hạn."
            : `Thử xác thực quá nhiều lần. Vui lòng thử lại sau ${failLimit.retryAfterSeconds} giây.`
        );
        return;
      }
      if (peer.ws.readyState !== WebSocket.OPEN) return;
      const acctJoinLimit = wsAccountJoinLimiter.consume(`${peer.ip}:${userId}`);
      if (!acctJoinLimit.allowed) {
        sendGatewayError(peer, `Bạn kết nối máy chủ quá nhanh. Chờ ${acctJoinLimit.retryAfterSeconds} giây rồi thử lại.`);
        return;
      }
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
      const existingGatewayPeers = Array.from(gatewayPeers).filter(
        (other) => other.gateway?.userId === userId
      );
      const lastJoinAt = recentGatewayJoinAt.get(userId) ?? 0;
      const rapidRaceWithoutNewLease =
        existingGatewayPeers.length > 0 &&
        Date.now() - lastJoinAt < 150 &&
        (!activeLease || !suppliedLease);
      if (pendingGatewayUsers.has(userId) || rapidRaceWithoutNewLease) {
        sendGatewayError(peer, "Tài khoản này đang kết nối Gateway ở một cửa sổ khác.");
        return;
      }
      for (const existingPeer of existingGatewayPeers) {
        kickGatewayPeer(existingPeer, "Tài khoản vừa đăng nhập Gateway ở một cửa sổ khác.");
      }
      const pendingForServer = Array.from(pendingGatewayUsers.values())
        .filter((serverId) => serverId === config.id).length;
      if (onlineCount(config.id) + pendingForServer >= config.capacity) {
        sendGatewayError(peer, "Máy chủ đã đầy.");
        return;
      }
      pendingGatewayUsers.set(userId, config.id);
      recentGatewayJoinAt.set(userId, Date.now());
      try {
        const username = await repository.getUsername(userId);
        if (peer.ws.readyState !== WebSocket.OPEN) return;
        if (!username) {
          sendGatewayError(peer, "Không tìm thấy hồ sơ tài khoản.");
          return;
        }
        const social = await repository.getSocialData?.(userId) ?? { friends: [], blocked: [] };
        const activeMute = await repository.getActiveChatMute?.(userId) ?? null;
        if (peer.ws.readyState !== WebSocket.OPEN) return;
        const partyCode = typeof msg.partyCode === "string" ? normalizeRoomCode(msg.partyCode) : "";
        grantTeleportGrace(peer.antiCheat, mapId, Date.now(), 2_000);
        peer.gateway = {
          userId,
          username,
          serverId: config.id,
          mapId,
          instanceId: allocateMapInstance(config.id, mapId, partyCode),
          partyCode,
          player: null,
          visiblePeers: new Set<string>(),
          lastChatAt: 0,
          lastWorldChatAt: 0,
          lastPresenceAt: 0,
          lastWhisperFrom: null,
          blockedUserIds: new Set(social.blocked.map((contact) => contact.userId)),
          mutedUntil: activeMute?.expiresAt ?? 0,
        };
        gatewayPeers.add(peer);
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
        const players = Array.from(gatewayPeers)
          .filter((other) =>
            other !== peer &&
            other.gateway?.serverId === config.id &&
            other.gateway.mapId === mapId &&
            other.gateway.instanceId === peer.gateway?.instanceId &&
            !other.gateway.blockedUserIds.has(userId) &&
            !peer.gateway?.blockedUserIds.has(other.gateway.userId)
          )
          .flatMap((other) => other.gateway?.player ? [other.gateway.player] : []);
        sendTo(peer.ws, {
          op: "gateway_ready",
          protocolVersion: WS_PROTOCOL_VERSION,
          server: summary,
          mapId,
          instanceId: peer.gateway.instanceId,
          players,
          messages: [...worldMessages.slice(-50), ...areaMessages.slice(-50)].sort((a, b) => a.sentAt - b.sentAt),
          accountId: userId,
          ...(activeLease ? { sessionLeaseId: activeLease.leaseId } : {}),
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
    const player = sanitizeGatewayPlayer(msg.player, session.userId, session.username);
    if (!player) return;

    const movement = validatePlayerMovement(peer.antiCheat, session.mapId as MapId, player.x, player.y, now);
    player.x = movement.x;
    player.y = movement.y;
    player.vx = movement.vx;
    player.vy = movement.vy;
    player.mapId = session.mapId;
    if (movement.corrected) {
      sendTo(peer.ws, {
        op: "gateway_correction",
        mapId: session.mapId,
        x: movement.x,
        y: movement.y,
        reason: movement.reason ?? "Vị trí đã được đồng bộ lại.",
      });
    }

    session.lastPresenceAt = now;
    session.player = player;
    deliverPresenceWithAoi(peer, session, player);
  };
  const resolveWhisperTarget = (session: GatewaySession, username: string) =>
    Array.from(gatewayPeers).find((candidate) =>
      candidate.gateway?.serverId === session.serverId &&
      candidate.gateway.username.toLocaleLowerCase() === username.toLocaleLowerCase()
    );
  const checkSpamGuard = (peer: ConnectedPeer, filteredText: string, now: number): string | null => {
    while (peer.chatBurstTimestamps.length > 0 && now - peer.chatBurstTimestamps[0]! >= CHAT_BURST_WINDOW_MS) {
      peer.chatBurstTimestamps.shift();
    }
    if (peer.chatBurstTimestamps.length >= CHAT_BURST_MAX) {
      return "Bạn gửi tin nhắn quá dồn dập. Hãy chờ vài giây.";
    }
    if (
      peer.lastChatText &&
      peer.lastChatText.toLowerCase() === filteredText.toLowerCase() &&
      now - peer.lastChatTextAt < CHAT_REPEAT_COOLDOWN_MS
    ) {
      return "Vui lòng không lặp lại cùng một tin nhắn liên tiếp.";
    }
    return null;
  };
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
    if (channel === "guild") {
      sendGatewayError(peer, "Chat Bang Hội sẽ khả dụng khi hệ thống Bang Hội được triển khai.");
      return;
    }
    if (channel === "party" && !session.partyCode) {
      sendGatewayError(peer, "Chat tổ đội cần tham gia cùng một phòng Gateway.");
      return;
    }
    if (channel === "world" && now - session.lastWorldChatAt < WORLD_CHAT_COOLDOWN_MS) {
      sendGatewayError(peer, "Chat Thế Giới có thời gian chờ 5 giây.");
      return;
    }
    text = maskChatProfanity(maskBannedWords(text, bannedWords), bannedWords).slice(0, MAX_CHAT_LENGTH);
    let whisperTarget: ConnectedPeer | undefined;
    if (channel === "whisper") {
      whisperTarget = resolveWhisperTarget(session, recipientName);
      if (!whisperTarget?.gateway) {
        sendGatewayError(peer, `Người chơi "${recipientName}" không trực tuyến trên máy chủ này.`);
        return;
      }
      if (whisperTarget === peer) {
        sendGatewayError(peer, "Không thể thì thầm với chính mình.");
        return;
      }
      if (
        session.blockedUserIds.has(whisperTarget.gateway.userId) ||
        whisperTarget.gateway.blockedUserIds.has(session.userId)
      ) {
        sendGatewayError(peer, "Không thể thì thầm với người chơi đã bị chặn.");
        return;
      }
    }
    const spamReason = checkSpamGuard(peer, text, now);
    if (spamReason) {
      sendGatewayError(peer, spamReason);
      return;
    }
    peer.chatBurstTimestamps.push(now);
    peer.lastChatText = text;
    peer.lastChatTextAt = now;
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
    if (channel === "whisper" && whisperTarget?.gateway) {
      session.lastWhisperFrom = { userId: whisperTarget.gateway.userId, username: whisperTarget.gateway.username };
      whisperTarget.gateway.lastWhisperFrom = { userId: session.userId, username: session.username };
      sendTo(peer.ws, { op: "gateway_chat", message });
      sendTo(whisperTarget.ws, { op: "gateway_chat", message });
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
      if (channel === "party" && targetSession.partyCode !== session.partyCode) continue;
      if (
        targetSession.blockedUserIds.has(session.userId) ||
        session.blockedUserIds.has(targetSession.userId)
      ) continue;
      sendTo(target.ws, { op: "gateway_chat", message });
    }
  };

  const removePeerFromRoom = (peer: ConnectedPeer, intentionalLeave: boolean) => {
    if (!peer.roomCode) return;
    const code = peer.roomCode;
    const rejoinToken = peer.rejoinToken;
    peer.roomCode = null;
    peer.rejoinToken = null;
    const room = rooms.get(code);
    if (!room) return;

    room.members.delete(peer.id);
    if (rejoinToken) {
      if (intentionalLeave || roomGraceMs <= 0) {
        room.rejoinTokens.delete(rejoinToken);
      } else {
        const res = room.rejoinTokens.get(rejoinToken);
        if (res) res.disconnectedAt = Date.now();
      }
    }

    if (room.members.size === 0) {
      if (intentionalLeave || room.rejoinTokens.size === 0 || roomGraceMs <= 0) {
        if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
        rooms.delete(code);
      } else {
        if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
        room.cleanupTimer = setTimeout(() => {
          room.cleanupTimer = null;
          if (room.members.size === 0) rooms.delete(code);
        }, roomGraceMs);
        room.cleanupTimer.unref();
      }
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

  const heartbeatTimer = setInterval(() => {
    const now = Date.now();
    for (const [ws, peer] of peerByWs) {
      if (now - peer.lastPongAt > heartbeatTimeoutMs) {
        peerByWs.delete(ws);
        leaveGateway(peer);
        removePeerFromRoom(peer, false);
        try {
          ws.terminate();
        } catch {
          // Ignore already closed socket.
        }
      } else if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.ping();
        } catch {
          // Ignore transient ping failure; timeout sweep handles dead sockets.
        }
      }
    }
  }, heartbeatIntervalMs);
  heartbeatTimer.unref();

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
    const nowInit = Date.now();
    const peer: ConnectedPeer = {
      id: `c_${nextSeq++}_${Math.random().toString(36).slice(2, 6)}`,
      name: "Lữ Khách",
      ip: extractClientIp(req, trustProxy),
      ws,
      roomCode: null,
      rejoinToken: null,
      gateway: null,
      lastRoomChatAt: 0,
      lastPongAt: nowInit,
      antiCheat: createAntiCheatState("town", nowInit),
      chatBurstTimestamps: [],
      lastChatText: "",
      lastChatTextAt: 0,
    };
    peerByWs.set(ws, peer);

    ws.on("pong", () => {
      peer.lastPongAt = Date.now();
    });

    ws.on("message", (raw) => {
      const nowMsg = Date.now();
      peer.lastPongAt = nowMsg;
      const rawBuffer = Array.isArray(raw)
        ? Buffer.concat(raw)
        : Buffer.isBuffer(raw)
          ? raw
          : Buffer.from(raw);
      serverTelemetry.recordRx(rawBuffer.byteLength, nowMsg);
      if (rawBuffer.byteLength > 64 * 1024) {
        ws.close(1009, "Message too large.");
        return;
      }
      if (!consumePacketBudget(peer.antiCheat, nowMsg)) {
        sendGatewayError(peer, "Tốc độ gửi gói tin vượt giới hạn.");
        return;
      }
      let msg: WsClientToServerMsg;
      try {
        msg = JSON.parse(rawBuffer.toString("utf8")) as WsClientToServerMsg;
      } catch {
        return;
      }
      if (!isRecord(msg) || typeof msg.op !== "string") return;
      if (msg.op === "ping") {
        const sentAt = typeof msg.clientSentAt === "number" && Number.isFinite(msg.clientSentAt) ? msg.clientSentAt : nowMsg;
        sendTo(ws, { op: "pong", clientSentAt: sentAt, serverTime: Date.now() });
        return;
      }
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
        const nextPartyCode = typeof msg.partyCode === "string"
          ? normalizeRoomCode(msg.partyCode)
          : session.partyCode;
        session.partyCode = nextPartyCode;
        grantTeleportGrace(peer.antiCheat, mapId, nowMsg, 2_000);
        if (session.mapId === mapId) {
          session.lastPresenceAt = 0;
          gatewayMapSnapshot(peer, mapId, session.instanceId);
          return;
        }
        for (const other of gatewayPeers) {
          other.gateway?.visiblePeers.delete(session.userId);
        }
        session.visiblePeers.clear();
        if (session.player) {
          broadcastGateway(session.serverId, session.mapId, {
            op: "gateway_presence",
            action: "remove",
            mapId: session.mapId,
            instanceId: session.instanceId,
            playerId: session.userId,
          });
        }
        session.mapId = mapId;
        session.instanceId = allocateMapInstance(session.serverId, mapId, session.partyCode, peer);
        session.player = null;
        session.lastPresenceAt = 0;
        gatewayMapSnapshot(peer, mapId, session.instanceId);
        return;
      }
      if (msg.op === "gateway_chat") {
        handleGatewayChat(peer, msg);
        return;
      }
      if (msg.op === "gateway_combat_intent") {
        const session = peer.gateway;
        if (!session || !session.player || !isValidMapId(msg.mapId) || msg.mapId !== session.mapId) return;
        if (!checkCombatRateLimit(peer.antiCheat, nowMsg)) {
          sendGatewayError(peer, "Tốc độ tấn công vượt giới hạn cho phép.");
          return;
        }
        const result = worldAuthority.processCombatIntent({
          serverId: session.serverId,
          mapId: session.mapId,
          instanceId: session.instanceId,
          attacker: session.player,
          enemyUid: msg.enemyUid,
          defId: typeof msg.defId === "string" ? msg.defId : "",
          campId: typeof msg.campId === "string" ? msg.campId : "",
          enemyX: msg.enemyX,
          enemyY: msg.enemyY,
          enemyMaxHp: msg.enemyMaxHp,
          skillMultiplier: msg.skillMultiplier,
        }, nowMsg);
        if (!result.ok) {
          sendGatewayError(peer, result.reason);
          return;
        }
        const combatEvent: WsServerToClientMsg = {
          op: "gateway_combat_event",
          mapId: session.mapId,
          instanceId: session.instanceId,
          attackerId: session.userId,
          enemyUid: msg.enemyUid,
          defId: msg.defId,
          damage: result.damage,
          hp: result.hp,
          maxHp: result.maxHp,
          killed: result.killed,
          x: result.x,
          y: result.y,
        };
        broadcastGateway(session.serverId, session.mapId, combatEvent);
        if (result.killed && result.grants.length > 0) {
          for (const grant of result.grants) {
            const ownerPeer = Array.from(gatewayPeers).find(
              (candidate) =>
                candidate.gateway?.serverId === session.serverId &&
                candidate.gateway.mapId === session.mapId &&
                candidate.gateway.instanceId === session.instanceId &&
                candidate.gateway.userId === grant.ownerId
            );
            if (ownerPeer) {
              sendTo(ownerPeer.ws, {
                ...combatEvent,
                grants: [grant],
              });
            }
          }
        }
        return;
      }
      if (msg.op === "gateway_pickup_intent") {
        const session = peer.gateway;
        if (!session || !session.player || !isValidMapId(msg.mapId) || msg.mapId !== session.mapId) return;
        const picked = worldAuthority.processPickupIntent(
          session.serverId,
          session.mapId,
          session.instanceId,
          session.userId,
          typeof msg.grantId === "string" ? msg.grantId : "",
          session.player.x,
          session.player.y,
          nowMsg
        );
        if (!picked.ok) {
          sendGatewayError(peer, picked.reason);
          return;
        }
        sendTo(peer.ws, {
          op: "gateway_loot_claimed",
          mapId: session.mapId,
          instanceId: session.instanceId,
          grantId: picked.grant.grantId,
          ownerId: picked.grant.ownerId,
          gold: picked.grant.gold,
          xp: picked.grant.xp,
          items: picked.grant.items,
        });
        return;
      }

      if (msg.op === "create_room") {
        removePeerFromRoom(peer, true);
        peer.name = typeof msg.name === "string" ? msg.name.trim().slice(0, 16) || "Chủ Phòng" : "Chủ Phòng";
        if (rooms.size >= MAX_COOP_ROOMS) {
          sendTo(ws, { op: "error", message: "Máy chủ đã đủ số phòng. Vui lòng thử lại sau." });
          return;
        }
        let code = normalizeRoomCode(typeof msg.roomCode === "string" ? msg.roomCode : generateRoomCode(6));
        if (code.length < 4 || rooms.has(code)) {
          code = generateRoomCode(6);
        }
        const rejoinToken = randomUUID();
        const room: CoopRoom = {
          code,
          hostId: peer.id,
          members: new Map([[peer.id, peer]]),
          rejoinTokens: new Map([[rejoinToken, { peerId: peer.id, name: peer.name, wasHost: true, disconnectedAt: null }]]),
          cleanupTimer: null,
          createdAt: Date.now(),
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
        });
        return;
      }

      if (msg.op === "rejoin_room") {
        const code = normalizeRoomCode(typeof msg.roomCode === "string" ? msg.roomCode : "");
        const token = typeof msg.rejoinToken === "string" ? msg.rejoinToken.trim() : "";
        const room = rooms.get(code);
        const reservation = room?.rejoinTokens.get(token);
        if (!room || !reservation || (reservation.disconnectedAt !== null && Date.now() - reservation.disconnectedAt > roomGraceMs)) {
          sendTo(ws, { op: "error", message: `Phiên tổ đội [${code}] đã hết hạn.` });
          return;
        }
        if (room.cleanupTimer) {
          clearTimeout(room.cleanupTimer);
          room.cleanupTimer = null;
        }
        removePeerFromRoom(peer, true);
        const staleMember = room.members.get(reservation.peerId);
        if (staleMember && staleMember !== peer) {
          room.members.delete(reservation.peerId);
          staleMember.roomCode = null;
          staleMember.rejoinToken = null;
        }
        peer.name = typeof msg.name === "string" ? msg.name.trim().slice(0, 16) || reservation.name : reservation.name;
        reservation.peerId = peer.id;
        reservation.disconnectedAt = null;
        if (reservation.wasHost) {
          room.hostId = peer.id;
        }
        room.members.set(peer.id, peer);
        peer.roomCode = code;
        peer.rejoinToken = token;
        sendTo(ws, {
          op: "room_ready",
          roomCode: code,
          clientId: peer.id,
          isHost: room.hostId === peer.id,
          hostId: room.hostId,
          memberCount: room.members.size,
          rejoinToken: token,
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

      if (msg.op === "join_room") {
        removePeerFromRoom(peer, true);
        peer.name = typeof msg.name === "string" ? msg.name.trim().slice(0, 16) || "Đồng Đội" : "Đồng Đội";
        const code = normalizeRoomCode(typeof msg.roomCode === "string" ? msg.roomCode : "");
        const room = rooms.get(code);
        if (!room) {
          sendTo(ws, { op: "error", message: `Phòng [${code}] không tồn tại!` });
          return;
        }
        if (room.cleanupTimer) {
          clearTimeout(room.cleanupTimer);
          room.cleanupTimer = null;
        }
        if (room.members.size >= MAX_COOP_PLAYERS) {
          sendTo(ws, {
            op: "error",
            message: `Phòng [${code}] đã đầy (${MAX_COOP_PLAYERS}/${MAX_COOP_PLAYERS})!`,
          });
          return;
        }

        const rejoinToken = randomUUID();
        room.members.set(peer.id, peer);
        room.rejoinTokens.set(rejoinToken, { peerId: peer.id, name: peer.name, wasHost: false, disconnectedAt: null });
        peer.roomCode = code;
        peer.rejoinToken = rejoinToken;

        sendTo(ws, {
          op: "room_ready",
          roomCode: code,
          clientId: peer.id,
          isHost: false,
          hostId: room.hostId,
          memberCount: room.members.size,
          rejoinToken,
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
        removePeerFromRoom(peer, true);
        return;
      }

      if (msg.op === "relay") {
        if (!peer.roomCode) return;
        const room = rooms.get(peer.roomCode);
        if (!room || !isRecord(msg.packet) || typeof msg.packet.type !== "string") return;

        const isRoomHost = room.hostId === peer.id;
        if (
          !isRoomHost &&
          (msg.packet.type === "welcome" ||
            msg.packet.type === "world_state" ||
            msg.packet.type === "party_roster" ||
            msg.packet.type === "revive_player" ||
            msg.packet.type === "enemy_killed")
        ) {
          sendTo(ws, { op: "error", message: "Chỉ Chủ phòng mới có quyền phát gói đồng bộ thế giới." });
          return;
        }

        let packet = msg.packet;
        if (msg.packet.type === "hit_enemy") {
          if (!checkCombatRateLimit(peer.antiCheat, nowMsg)) return;
          packet = {
            ...msg.packet,
            attackerId: peer.id,
            rawDamage: boundedNumber(msg.packet.rawDamage, 0, 1, 100_000),
          };
        } else if (msg.packet.type === "enemy_killed" && isRoomHost) {
          const authoritativeRewards = worldAuthority.rollCoopEnemyRewards(
            typeof msg.packet.defId === "string" ? msg.packet.defId : "",
            Array.from(room.members.keys())
          );
          if (authoritativeRewards) {
            packet = {
              ...msg.packet,
              authoritativeRewards,
            };
          }
        } else if (msg.packet.type === "chat_message") {
          if (nowMsg - peer.lastRoomChatAt < CHAT_RATE_LIMIT_MS) {
            sendTo(ws, { op: "error", message: "Bạn đang gửi tin nhắn tổ đội quá nhanh." });
            return;
          }
          const rawText = sanitizeChatText(msg.packet.text);
          if (!rawText || msg.packet.channel !== "party") return;
          const filtered = maskChatProfanity(maskBannedWords(rawText, bannedWords), bannedWords).slice(0, MAX_CHAT_LENGTH);
          const spamReason = checkSpamGuard(peer, filtered, nowMsg);
          if (spamReason) {
            sendTo(ws, { op: "error", message: spamReason });
            return;
          }
          peer.chatBurstTimestamps.push(nowMsg);
          peer.lastChatText = filtered;
          peer.lastChatTextAt = nowMsg;
          peer.lastRoomChatAt = nowMsg;
          packet = {
            type: "chat_message",
            channel: "party",
            senderName: peer.name,
            text: filtered,
            sentAt: nowMsg,
          };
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
      peerByWs.delete(ws);
      leaveGateway(peer);
      removePeerFromRoom(peer, false);
    });
    ws.on("error", () => {
      peerByWs.delete(ws);
      leaveGateway(peer);
      removePeerFromRoom(peer, false);
    });
  });

  return new Promise((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(port, host, () => {
      httpServer.off("error", reject);
      const addr = httpServer.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      resolve({
        port: actualPort,
        rooms,
        close: () =>
          new Promise<void>((resClose) => {
            clearInterval(heartbeatTimer);
            for (const room of rooms.values()) {
              if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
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
  });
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
