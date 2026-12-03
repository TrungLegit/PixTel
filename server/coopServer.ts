import "dotenv/config";
import http from "node:http";
import { isIP } from "node:net";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import {
  AuthoritativeStateManager,
  applyAuthoritativeAction,
  applyAuthoritativePresence,
  createAuthoritativeSession,
  createDefaultCharacterSnapshot,
  validateMapTransition,
  type AuthoritativeSessionState,
} from "./authoritativeState";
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
import { isProfanePlayerName } from "../src/utils/playerName";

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
  isGuest: boolean;
  serverId: string;
  mapId: string;
  instanceId: string;
  player: PlayerNetSnapshot | null;
  state: AuthoritativeSessionState;
  lastChatAt: number;
  lastWorldChatAt: number;
  lastPresenceAt: number;
  lastWhisperFrom: { userId: string; username: string } | null;
  friendUserIds: Set<string>;
  blockedUserIds: Set<string>;
  mutedUntil: number;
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
  close: () => Promise<void>;
}

export interface CoopServerOptions {
  repository?: PlayerDataRepository;
  accountVerifier?: AccountVerifier;
  allowedOrigins?: string[];
  trustProxy?: boolean;
  version?: string;
  maintenanceToken?: string;
  autoSaveIntervalMs?: number;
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
  const bannedWords = (process.env.CHAT_BANNED_WORDS ?? "")
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, 100);
  const stateManager = new AuthoritativeStateManager(repository ?? null);
  const envAutoSave = Number(process.env.AUTO_SAVE_INTERVAL_MS);
  const autoSaveIntervalMs = options.autoSaveIntervalMs ??
    (Number.isFinite(envAutoSave) && envAutoSave >= 30_000 && envAutoSave <= 60_000
      ? envAutoSave
      : 45_000);
  const autoSaveTimer = setInterval(() => {
    for (const peer of gatewayPeers) {
      const session = peer.gateway;
      if (!session || session.isGuest) continue;
      void stateManager.flushSession(session.state).catch((err: unknown) => {
        console.error(`Periodic authoritative flush failed for ${session.userId}:`, err);
      });
    }
  }, autoSaveIntervalMs);
  autoSaveTimer.unref();
  let nextSeq = 1;

  const respond = (res: http.ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(body));
  };
  const authenticatedUserId = async (req: http.IncomingMessage): Promise<string | null> => {
    const token = bearerToken(req);
    if (!token || !accountVerifier || !repository) return null;
    return accountVerifier.getUserId(token);
  };
  const playerContext = async (req: http.IncomingMessage) => {
    const userId = await authenticatedUserId(req);
    if (!userId || !repository) return null;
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
      res.setHeader("Access-Control-Allow-Methods", "GET, PUT, POST, OPTIONS");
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
      if (req.method === "GET" && path === "/api/me") {
        const userId = await authenticatedUserId(req);
        if (!userId || !repository) {
          respond(res, 401, { error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." });
          return;
        }
        const username = await repository.getUsername(userId);
        if (!username) {
          respond(res, 200, { id: userId, username: null, needsUsername: true });
          return;
        }
        respond(res, 200, { id: userId, username });
        return;
      }
      if (req.method === "POST" && path === "/api/me/username") {
        const userId = await authenticatedUserId(req);
        if (!userId || !repository) {
          respond(res, 401, { error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." });
          return;
        }
        if (!repository.setUsername) {
          respond(res, 503, { error: "Máy chủ chưa hỗ trợ đặt tên tài khoản." });
          return;
        }
        const body: unknown = await readRequestBody(req, 1_024);
        const username = isRecord(body) && typeof body.username === "string" ? body.username.trim() : "";
        if (!/^[A-Za-z0-9_]{3,20}$/.test(username) || isProfanePlayerName(username)) {
          respond(res, 400, { error: "Tên hiển thị phải dài 3–20 ký tự (chữ, số, _) và không chứa từ cấm." });
          return;
        }
        const existing = await repository.getUsername(userId);
        if (existing) {
          respond(res, 409, { error: "Tài khoản đã có tên người chơi." });
          return;
        }
        const saved = await repository.setUsername(userId, username);
        respond(res, 200, { id: userId, username: saved });
        return;
      }
      const context = await playerContext(req);
      if (!context) {
        respond(res, 401, { error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." });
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
      messages: [...worldMessages.slice(-50), ...areaMessages.slice(-50)].sort((a, b) => a.sentAt - b.sentAt),
      character: session.state.snapshot,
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
  const leaveGateway = (peer: ConnectedPeer) => {
    const session = peer.gateway;
    if (!session) return;
    peer.gateway = null;
    gatewayPeers.delete(peer);
    if (!session.isGuest) {
      void stateManager.flushSession(session.state).catch((err: unknown) => {
        console.error(`Disconnect flush failed for ${session.userId}:`, err);
      });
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
  const handleGatewayJoin = async (peer: ConnectedPeer, msg: Extract<WsClientToServerMsg, { op: "gateway_join" }>) => {
    if (msg.protocolVersion !== WS_PROTOCOL_VERSION) {
      sendGatewayError(peer, `Protocol không tương thích. Cần version ${WS_PROTOCOL_VERSION}.`);
      return;
    }
    const isGuest = msg.isGuest === true;
    if (!isGuest && (typeof msg.accessToken !== "string" || msg.accessToken.length < 20 || msg.accessToken.length > 4096)) {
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
    if (!isGuest && (!accountVerifier || !repository)) {
      sendGatewayError(peer, "Gateway yêu cầu cấu hình Supabase Auth.");
      return;
    }
    try {
      let userId: string;
      let username: string;
      let social: { friends: SocialContact[]; blocked: SocialContact[] } = { friends: [], blocked: [] };
      let activeMute: { expiresAt: number; reason: string } | null = null;
      let snapshot;

      if (isGuest) {
        if (onlineCount(config.id) >= config.capacity) {
          sendGatewayError(peer, "Máy chủ đã đầy.");
          return;
        }
        userId = `guest_${nextSeq++}_${randomUUID().slice(0, 8)}`;
        const rawGuest = typeof msg.guestName === "string" ? sanitizeChatText(msg.guestName).slice(0, 20) : "";
        username = rawGuest || "Khách";
        snapshot = createDefaultCharacterSnapshot(userId, username, true);
        snapshot.profile.lastMapId = mapId;
      } else {
        const verifiedId = await accountVerifier!.getUserId(msg.accessToken!);
        if (!verifiedId) {
          sendGatewayError(peer, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
          return;
        }
        userId = verifiedId;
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
          const loadedUsername = await repository!.getUsername(userId);
          if (peer.ws.readyState !== WebSocket.OPEN) return;
          if (!loadedUsername) {
            sendGatewayError(peer, "Không tìm thấy hồ sơ tài khoản.");
            return;
          }
          username = loadedUsername;
          social = await repository!.getSocialData?.(userId) ?? { friends: [], blocked: [] };
          activeMute = await repository!.getActiveChatMute?.(userId) ?? null;
          snapshot = await repository!.loadAuthoritativeCharacter?.(userId)
            ?? createAuthoritativeSession(createDefaultCharacterSnapshot(userId, username, false)).snapshot;
          if (peer.ws.readyState !== WebSocket.OPEN) return;
        } finally {
          pendingGatewayUsers.delete(userId);
        }
      }

      const authSession = createAuthoritativeSession(snapshot);
      peer.gateway = {
        userId,
        username,
        isGuest,
        serverId: config.id,
        mapId,
        instanceId: allocateMapInstance(config.id, mapId),
        player: null,
        state: authSession,
        lastChatAt: 0,
        lastWorldChatAt: 0,
        lastPresenceAt: 0,
        lastWhisperFrom: null,
        friendUserIds: new Set(social.friends.map((contact) => contact.userId)),
        blockedUserIds: new Set(social.blocked.map((contact) => contact.userId)),
        mutedUntil: activeMute?.expiresAt ?? 0,
      };
      gatewayPeers.add(peer);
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
        messages: [...worldMessages.slice(-50), ...areaMessages.slice(-50)].sort((a, b) => a.sentAt - b.sentAt),
        character: authSession.snapshot,
      });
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
    const sanitized = sanitizeGatewayPlayer(msg.player, session.userId, session.username);
    if (!sanitized) return;
    const player = applyAuthoritativePresence(session.state, sanitized, msg.mapId);
    session.lastPresenceAt = now;
    session.player = player;
    broadcastGateway(session.serverId, session.mapId, {
      op: "gateway_presence",
      action: "upsert",
      mapId: session.mapId,
      instanceId: session.instanceId,
      player,
    }, peer);
  };
  const handleGatewayAction = async (
    peer: ConnectedPeer,
    msg: Extract<WsClientToServerMsg, { op: "gateway_action" }>
  ) => {
    const session = peer.gateway;
    if (!session || typeof msg.requestId !== "string" || !isRecord(msg.action)) return;
    const result = applyAuthoritativeAction(session.state, msg.action, session.serverId);
    if (result.ok && result.immediateFlush && !session.isGuest) {
      try {
        await stateManager.flushSession(session.state);
      } catch (err) {
        console.error(`Immediate flush failed for ${session.userId}:`, err);
      }
    }
    sendTo(peer.ws, {
      op: "gateway_action_result",
      requestId: msg.requestId,
      ok: result.ok,
      message: result.message,
      character: result.snapshot,
      ...(result.gachaOutcomes ? { gachaOutcomes: result.gachaOutcomes } : {}),
    });
  };
  const handleGatewaySocial = async (
    peer: ConnectedPeer,
    msg: Extract<WsClientToServerMsg, { op: "gateway_social" }>
  ) => {
    const session = peer.gateway;
    if (!session || typeof msg.requestId !== "string") return;
    if (session.isGuest) {
      sendTo(peer.ws, {
        op: "gateway_social_result",
        requestId: msg.requestId,
        ok: false,
        message: "Chế độ Khách không hỗ trợ danh sách bạn bè hoặc chặn.",
      });
      return;
    }
    if (!repository?.getSocialData || !repository.setSocialRelationship) {
      sendTo(peer.ws, {
        op: "gateway_social_result",
        requestId: msg.requestId,
        ok: false,
        message: "Tính năng xã hội chưa được cấu hình.",
      });
      return;
    }
    try {
      if (msg.command === "friends" || msg.command === "blocked") {
        const social = await repository.getSocialData(session.userId);
        session.friendUserIds = new Set(social.friends.map((c) => c.userId));
        session.blockedUserIds = new Set(social.blocked.map((c) => c.userId));
        const list = msg.command === "friends" ? socialResponse(social.friends) : social.blocked;
        const names = list.map((c) => `${c.username}${"online" in c && c.online ? " · online" : ""}`);
        const message = names.length
          ? `${msg.command === "friends" ? "Bạn bè" : "Đã chặn"}: ${names.join(", ")}`
          : `${msg.command === "friends" ? "Danh sách bạn bè" : "Danh sách chặn"} đang trống.`;
        sendTo(peer.ws, {
          op: "gateway_social_result",
          requestId: msg.requestId,
          ok: true,
          message,
          friends: socialResponse(social.friends),
          blocked: social.blocked,
        });
        return;
      }
      const username = typeof msg.username === "string" ? msg.username.trim() : "";
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
        sendTo(peer.ws, {
          op: "gateway_social_result",
          requestId: msg.requestId,
          ok: false,
          message: "Tên người chơi phải dài 3–20 ký tự.",
        });
        return;
      }
      const relation = msg.command === "friend_add" || msg.command === "friend_remove" ? "friend" : "blocked";
      const enabled = msg.command === "friend_add" || msg.command === "block";
      const contact = await repository.setSocialRelationship(session.userId, username, relation, enabled);
      if (relation === "friend") {
        if (enabled) session.friendUserIds.add(contact.userId);
        else session.friendUserIds.delete(contact.userId);
      } else {
        if (enabled) session.blockedUserIds.add(contact.userId);
        else session.blockedUserIds.delete(contact.userId);
        if (enabled) {
          const targetPeer = Array.from(gatewayPeers).find((p) => p.gateway?.userId === contact.userId);
          if (
            session.player &&
            targetPeer?.gateway?.serverId === session.serverId &&
            targetPeer.gateway.mapId === session.mapId &&
            targetPeer.gateway.instanceId === session.instanceId
          ) {
            sendTo(targetPeer.ws, {
              op: "gateway_presence",
              action: "remove",
              mapId: session.mapId,
              instanceId: session.instanceId,
              playerId: session.userId,
            });
          }
          if (
            targetPeer?.gateway?.player &&
            session.serverId === targetPeer.gateway.serverId &&
            session.mapId === targetPeer.gateway.mapId &&
            session.instanceId === targetPeer.gateway.instanceId
          ) {
            sendTo(peer.ws, {
              op: "gateway_presence",
              action: "remove",
              mapId: targetPeer.gateway.mapId,
              instanceId: targetPeer.gateway.instanceId,
              playerId: contact.userId,
            });
          }
        }
      }
      const social = await repository.getSocialData(session.userId);
      sendTo(peer.ws, {
        op: "gateway_social_result",
        requestId: msg.requestId,
        ok: true,
        message: `Đã cập nhật danh sách: ${msg.command} ${contact.username}.`,
        friends: socialResponse(social.friends),
        blocked: social.blocked,
      });
    } catch (error) {
      sendTo(peer.ws, {
        op: "gateway_social_result",
        requestId: msg.requestId,
        ok: false,
        message: error instanceof Error ? error.message : "Không thể cập nhật danh sách xã hội.",
      });
    }
  };
  const handleGatewayReport = async (
    peer: ConnectedPeer,
    msg: Extract<WsClientToServerMsg, { op: "gateway_report" }>
  ) => {
    const session = peer.gateway;
    if (!session || typeof msg.requestId !== "string") return;
    if (session.isGuest) {
      sendTo(peer.ws, {
        op: "gateway_social_result",
        requestId: msg.requestId,
        ok: false,
        message: "Chế độ Khách không thể gửi báo cáo.",
      });
      return;
    }
    if (!repository?.createChatReport) {
      sendTo(peer.ws, {
        op: "gateway_social_result",
        requestId: msg.requestId,
        ok: false,
        message: "Hệ thống báo cáo chưa được cấu hình.",
      });
      return;
    }
    const username = typeof msg.username === "string" ? msg.username.trim() : "";
    const reason = typeof msg.reason === "string" ? sanitizeChatText(msg.reason).slice(0, 500) : "";
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username) || reason.length < 5) {
      sendTo(peer.ws, {
        op: "gateway_social_result",
        requestId: msg.requestId,
        ok: false,
        message: "Báo cáo cần tên người chơi và lý do dài ít nhất 5 ký tự.",
      });
      return;
    }
    const now = Date.now();
    const bucket = reportLimits.get(session.userId);
    const current = !bucket || now - bucket.startedAt >= 60 * 60 * 1_000
      ? { startedAt: now, count: 0 }
      : bucket;
    if (current.count >= 5) {
      sendTo(peer.ws, {
        op: "gateway_social_result",
        requestId: msg.requestId,
        ok: false,
        message: "Bạn đã đạt giới hạn 5 báo cáo mỗi giờ.",
      });
      return;
    }
    try {
      current.count += 1;
      reportLimits.set(session.userId, current);
      await repository.createChatReport(session.userId, username, reason, {
        shardId: session.serverId,
        mapId: session.mapId,
        instanceId: session.instanceId,
      });
      sendTo(peer.ws, {
        op: "gateway_social_result",
        requestId: msg.requestId,
        ok: true,
        message: `Đã gửi báo cáo người chơi ${username}.`,
      });
    } catch (error) {
      sendTo(peer.ws, {
        op: "gateway_social_result",
        requestId: msg.requestId,
        ok: false,
        message: error instanceof Error ? error.message : "Không thể gửi báo cáo.",
      });
    }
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
    if (channel === "party" || channel === "guild") {
      sendGatewayError(peer, channel === "party"
        ? "Chat tổ đội cần tham gia cùng một phòng Gateway."
        : "Chat Bang Hội sẽ khả dụng khi hệ thống Bang Hội được triển khai.");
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
        const enforceLevelGate = !session.isGuest && Boolean(repository?.loadAuthoritativeCharacter);
        const transition = validateMapTransition(session.state, mapId, enforceLevelGate);
        if (!transition.ok) {
          sendGatewayError(peer, transition.reason ?? "Không thể chuyển bản đồ.");
          return;
        }
        if (!session.isGuest) {
          void stateManager.flushSession(session.state).catch((err: unknown) => {
            console.error(`Map change flush failed for ${session.userId}:`, err);
          });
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
        return;
      }
      if (msg.op === "gateway_chat") {
        handleGatewayChat(peer, msg);
        return;
      }
      if (msg.op === "gateway_action") {
        void handleGatewayAction(peer, msg);
        return;
      }
      if (msg.op === "gateway_social") {
        void handleGatewaySocial(peer, msg);
        return;
      }
      if (msg.op === "gateway_report") {
        void handleGatewayReport(peer, msg);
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
      leaveGateway(peer);
      removePeerFromRoom(peer);
    });
    ws.on("error", () => {
      leaveGateway(peer);
      removePeerFromRoom(peer);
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
        close: async () => {
          clearInterval(autoSaveTimer);
          await Promise.allSettled(
            Array.from(gatewayPeers)
              .filter((p) => p.gateway && !p.gateway.isGuest)
              .map((p) => stateManager.flushSession(p.gateway!.state))
          );
          return new Promise<void>((resClose) => {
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
          });
        },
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
