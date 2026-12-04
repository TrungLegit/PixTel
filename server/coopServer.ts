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
  type NetGamePacket,
  type PlayerNetSnapshot,
  type WsClientToServerMsg,
  type WsServerToClientMsg,
} from "../src/net/protocol";
import { EQUIP_SLOTS, type ClassId, type EquipSlot, type InfusableElement } from "../src/data/types";
import { MAP_CATALOG } from "../src/data/maps";
import type { MapId } from "../src/data/types";
import type { HeroAttackKind } from "../src/graphics/paperDoll";
import { GAME_SERVERS } from "./serverConfig";
import {
  GameManagementService,
  SlidingWindowRateLimiter,
  type AdminActor,
  type ServerRuntimeBridge,
} from "./adminService";
import { detectSaveAnomalies } from "./mailboxService";
import { isProfanePlayerName } from "../src/utils/playerName";
import {
  APPROVED_SUPER_ADMINS,
  ADMIN_SESSION_TOKEN_PREFIX,
  GitHubSuperAdminOAuthService,
  getApprovedSuperAdminSummaries,
  verifyGitHubSuperAdminIdentity,
  type GitHubOAuthConfig,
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

interface ConnectedPeer {
  id: string;
  name: string;
  ws: WebSocket;
  roomCode: string | null;
  gateway: GatewaySession | null;
  joiningGateway: boolean;
  lastRoomChatAt: number;
  alive: boolean;
}

interface GatewaySession {
  userId: string;
  username: string;
  serverId: string;
  mapId: string;
  instanceId: string;
  player: PlayerNetSnapshot | null;
  lastChatAt: number;
  lastWorldChatAt: number;
  lastPresenceAt: number;
  lastWhisperFrom: { userId: string; username: string } | null;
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
  management?: GameManagementService;
  close: () => Promise<void>;
}

export interface CoopServerOptions {
  repository?: PlayerDataRepository;
  accountVerifier?: AccountVerifier;
  allowedOrigins?: string[];
  trustProxy?: boolean;
  version?: string;
  maintenanceToken?: string;
  bootstrapAdminIds?: string[];
  bootstrapModeratorIds?: string[];
  githubOAuth?: Partial<GitHubOAuthConfig>;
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
};
const VALID_ATTACK_KINDS = new Set<string>(Object.keys(VALID_ATTACK_KIND_MAP));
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
      return {
        ...base,
        players: base.players.map((pl) => sanitizeSnapshotMapField(pl)),
      };
    }
    return base;
  }
  if (rawPacket.type === "player_state") {
    const base = sanitizeSnapshotMapField(rawPacket);
    if (isRecord(base.player)) {
      return {
        ...base,
        player: sanitizeSnapshotMapField(base.player),
      };
    }
    return base;
  }
  if (rawPacket.type === "world_state") {
    return sanitizeSnapshotMapField(rawPacket);
  }
  return rawPacket;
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
    ...(isValidMapId(value.mapId) ? { mapId: value.mapId } : {}),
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
  const startedAt = Date.now();
  const maxCharacters = Math.min(3, Math.max(1, Number(process.env.MAX_CHARACTERS_PER_ACCOUNT) || 1));
  const rooms = new Map<string, CoopRoom>();
  const gatewayPeers = new Set<ConnectedPeer>();
  const pendingGatewayUsers = new Map<string, { serverId: string; peerId: string }>();
  const pendingGatewayTokens = new Map<string, string>();
  const recentGatewayJoinAt = new Map<string, number>();
  const activeAccountSessions = new Map<string, { leaseId: string; claimedAt: number; gatewayPeer: ConnectedPeer | null }>();
  const chatHistory = new Map<string, GatewayChatMessage[]>();
  const httpWhisperHistory = new Map<string, GatewayChatMessage[]>();
  const httpChatCooldowns = new Map<string, { lastChatAt: number; lastWorldChatAt: number }>();
  const httpLastWhisperFrom = new Map<string, { userId: string; username: string }>();
  const reportLimits = new Map<string, { startedAt: number; count: number }>();
  const ipApiLimiter = new SlidingWindowRateLimiter(300, 60_000);
  const precheckIpLimiter = new SlidingWindowRateLimiter(25, 60_000);
  const authFailedIpLimiter = new SlidingWindowRateLimiter(12, 60_000);
  const sessionClaimLimiter = new SlidingWindowRateLimiter(20, 60_000);
  const mailboxLimiter = new SlidingWindowRateLimiter(40, 60_000);
  const adminLimiter = new SlidingWindowRateLimiter(120, 60_000);
  const bannedWords = (process.env.CHAT_BANNED_WORDS ?? "")
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, 100);
  let nextSeq = 1;
  let wssRef: WebSocketServer | null = null;
  let leaveGatewayRef: ((peer: ConnectedPeer) => void) | null = null;
  let kickGatewayPeerRef: ((peer: ConnectedPeer, message: string) => void) | null = null;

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
      let sent = false;
      for (const peer of gatewayPeers) {
        if (peer.gateway?.userId === userId && peer.ws.readyState === WebSocket.OPEN) {
          peer.ws.send(JSON.stringify({ op: "gateway_mail_notify", notification }));
          sent = true;
        }
      }
      return sent;
    },
    kickOnlineUser: (userId, reason) => {
      let kicked = 0;
      for (const peer of Array.from(gatewayPeers)) {
        if (peer.gateway?.userId === userId) {
          if (peer.ws.readyState === WebSocket.OPEN) {
            peer.ws.send(JSON.stringify({ op: "gateway_kicked", reason }));
            peer.ws.close(4003, reason.slice(0, 120));
          }
          leaveGatewayRef?.(peer);
          kicked += 1;
        }
      }
      return kicked;
    },
    applyLiveMute: (userId, expiresAt) => {
      for (const peer of gatewayPeers) {
        if (peer.gateway?.userId === userId) peer.gateway.mutedUntil = expiresAt;
      }
    },
  };

  const management = repository
    ? new GameManagementService(repository, runtimeBridge, {
        bootstrapAdminIds: options.bootstrapAdminIds,
        bootstrapModeratorIds: options.bootstrapModeratorIds,
      })
    : undefined;
  const githubOAuth = repository
    ? new GitHubSuperAdminOAuthService(repository, options.githubOAuth)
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
      if (allowedOrigins.has(parsed.origin) || parsed.origin === serverOrigin) {
        parsed.hash = "";
        return parsed.toString();
      }
      return fallback;
    } catch {
      return fallback;
    }
  };
  const playerContext = async (req: http.IncomingMessage) => {
    const token = bearerToken(req);
    if (!token || !accountVerifier || !repository) return null;
    const userId = await accountVerifier.getUserId(token);
    if (!userId) return null;
    const username = await repository.getUsername(userId);
    return username ? { userId, username } : null;
  };
  type ResolvedAdminAuth =
    | { status: "ok"; admin: AdminMeResponse; actor: AdminActor; sessionId?: string }
    | { status: "unauthenticated" }
    | { status: "forbidden"; error: string }
    | {
        status: "username_confirmation_required";
        githubUserId: number;
        expectedLogin: string;
        actualLogin: string;
        displayName: string;
      };
  const resolveAdminAuth = async (req: http.IncomingMessage): Promise<ResolvedAdminAuth> => {
    const token = bearerToken(req);
    if (!token || !repository || !management) return { status: "unauthenticated" };
    const ip = clientIp(req);

    // 1. Primary path: Independent GitHub OAuth Super Admin session token (pxadm_...)
    if (token.startsWith(ADMIN_SESSION_TOKEN_PREFIX)) {
      if (!githubOAuth) return { status: "unauthenticated" };
      const verified = await githubOAuth.authenticateSessionToken(token);
      if (!verified) return { status: "unauthenticated" };
      return {
        status: "ok",
        admin: verified.admin,
        actor: {
          userId: null,
          username: `${verified.admin.githubLogin} (${verified.admin.displayName ?? verified.admin.username})`,
          role: "super_admin",
          ip,
          githubUserId: verified.admin.githubUserId,
        },
        sessionId: verified.session.id,
      };
    }

    // 2. Secondary path: Supabase GitHub OAuth provider identity (strictly checked against 3-ID whitelist)
    if (accountVerifier?.getVerifiedGitHubIdentity) {
      const gh = await accountVerifier.getVerifiedGitHubIdentity(token);
      if (gh) {
        const boundLogin = await repository.getConfirmedSuperAdminLogin?.(gh.githubUserId);
        const check = verifyGitHubSuperAdminIdentity(
          { id: gh.githubUserId, login: gh.githubLogin },
          boundLogin
        );
        if (check.status === "authorized") {
          const admin: AdminMeResponse = {
            id: gh.supabaseUserId,
            username: gh.githubLogin,
            displayName: check.entry.name,
            githubUserId: check.entry.githubUserId,
            githubLogin: gh.githubLogin,
            authProvider: "supabase_github",
            role: "super_admin",
            permissions: ROLE_PERMISSIONS.super_admin,
          };
          return {
            status: "ok",
            admin,
            actor: {
              userId: gh.supabaseUserId,
              username: `${gh.githubLogin} (${check.entry.name})`,
              role: "super_admin",
              ip,
              githubUserId: check.entry.githubUserId,
            },
          };
        }
        if (check.status === "needs_username_confirmation") {
          return {
            status: "username_confirmation_required",
            githubUserId: check.entry.githubUserId,
            expectedLogin: check.entry.expectedLogin,
            actualLogin: gh.githubLogin,
            displayName: check.entry.name,
          };
        }
        await repository.recordAdminAuditLog?.({
          actorUserId: gh.supabaseUserId,
          actorUsername: `${gh.githubLogin} (#${gh.githubUserId})`,
          actorRole: "player",
          action: "admin_github_login_denied",
          targetType: "admin_auth",
          targetId: String(gh.githubUserId),
          details: { githubUserId: gh.githubUserId, githubLogin: gh.githubLogin, reason: check.reason },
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
      online: Array.from(gatewayPeers).some((peer) => peer.gateway?.userId === contact.userId),
    }));

  const handleHttp = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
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
    if (req.method === "GET" && path === "/api/items/overrides") {
      let overrides: ItemCatalogOverride[] = [];
      if (repository?.listItemOverrides) {
        try {
          overrides = await repository.listItemOverrides();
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
        for (const existingPeer of Array.from(gatewayPeers)) {
          if (existingPeer.gateway?.userId === signed.userId) {
            kickGatewayPeerRef?.(existingPeer, "Tài khoản vừa đăng nhập ở một cửa sổ hoặc thiết bị khác.");
          }
        }
        const leaseId = randomUUID();
        activeAccountSessions.set(signed.userId, { leaseId, claimedAt: Date.now(), gatewayPeer: null });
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
        let safeRedirect = "https://trunglegit.github.io/PixTel/";
        try {
          const parsed = new URL(rawRedirect);
          if (allowedOrigins.has(parsed.origin)) safeRedirect = parsed.toString();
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
        const removed = await repository.cleanupExpiredIdempotencyKeys();
        const removedMails = (await repository.cleanupExpiredMailboxMessages?.()) ?? 0;
        const removedAdminSessions = (await repository.cleanupExpiredAdminSessions?.()) ?? 0;
        respond(res, 200, { removed, removedMails, removedAdminSessions });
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
        for (const peer of gatewayPeers) {
          if (peer.gateway?.userId === muted.userId) peer.gateway.mutedUntil = expiresAt;
        }
        respond(res, 200, { user: muted, expiresAt });
        return;
      }

      // ======================================================================
      // GITHUB OAUTH SUPER ADMIN AUTH & ADMIN DASHBOARD (SERVER-ENFORCED RBAC)
      // ======================================================================
      if (req.method === "GET" && path === "/api/admin/auth/providers") {
        respond(res, 200, {
          githubOAuthEnabled: Boolean(githubOAuth?.isConfigured),
          supabaseOAuthEnabled: Boolean(process.env.SUPABASE_URL),
          approvedSuperAdminCount: APPROVED_SUPER_ADMINS.length,
        });
        return;
      }
      if (req.method === "GET" && path === "/api/admin/auth/github/start") {
        if (!githubOAuth || !githubOAuth.isConfigured) {
          respond(res, 503, {
            error: "GitHub OAuth chưa được cấu hình trên máy chủ (thiếu GITHUB_OAUTH_CLIENT_ID / GITHUB_OAUTH_CLIENT_SECRET).",
          });
          return;
        }
        const originNow = serverOriginFrom(req);
        const redirectTo = resolveSafeAdminRedirect(requestUrl.searchParams.get("redirect"), originNow);
        const { authorizeUrl } = githubOAuth.buildAuthorizeUrl({ redirectTo, serverOrigin: originNow });
        res.writeHead(302, { Location: authorizeUrl });
        res.end();
        return;
      }
      if (req.method === "GET" && path === "/api/admin/auth/github/callback") {
        if (!githubOAuth || !githubOAuth.isConfigured) {
          respond(res, 503, { error: "GitHub OAuth chưa được cấu hình trên máy chủ." });
          return;
        }
        const code = requestUrl.searchParams.get("code") ?? "";
        const state = requestUrl.searchParams.get("state") ?? "";
        const oauthError = requestUrl.searchParams.get("error_description") ?? requestUrl.searchParams.get("error");
        const originNow = serverOriginFrom(req);
        const deviceLabel = String(req.headers["user-agent"] ?? "Unknown Browser").slice(0, 140);
        const outcome = await githubOAuth.handleCallback({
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
            github_id: String(outcome.githubUserId),
            expected: outcome.expectedLogin,
            actual: outcome.actualLogin,
            name: outcome.displayName,
          }).toString();
          res.writeHead(302, { Location: `${outcome.redirectUrl}#${hash}` });
          res.end();
          return;
        }
        const hash = new URLSearchParams({
          admin_error: oauthError ? `GitHub OAuth từ chối: ${oauthError}` : outcome.reason,
        }).toString();
        res.writeHead(302, { Location: `${outcome.redirectUrl}#${hash}` });
        res.end();
        return;
      }
      if (req.method === "POST" && path === "/api/admin/auth/exchange") {
        if (!githubOAuth) {
          respond(res, 503, { error: "Hệ thống xác thực Super Admin chưa sẵn sàng." });
          return;
        }
        const body: unknown = await readRequestBody(req, 2_048);
        const code = isRecord(body) && typeof body.code === "string" ? body.code.trim() : "";
        if (!code) {
          respond(res, 400, { error: "Thiếu mã trao đổi phiên đăng nhập." });
          return;
        }
        const exchanged = githubOAuth.redeemExchangeCode(code);
        respond(res, 200, exchanged);
        return;
      }
      if (req.method === "POST" && path === "/api/admin/auth/confirm-username") {
        if (!githubOAuth) {
          respond(res, 503, { error: "Hệ thống xác thực Super Admin chưa sẵn sàng." });
          return;
        }
        const body: unknown = await readRequestBody(req, 2_048);
        const confirmToken = isRecord(body) && typeof body.confirmToken === "string" ? body.confirmToken.trim() : "";
        const confirmed = isRecord(body) && body.confirmed === true;
        if (!confirmToken) {
          respond(res, 400, { error: "Thiếu confirmToken xác nhận danh tính GitHub." });
          return;
        }
        const result = await githubOAuth.confirmUsernameAndIssueSession(confirmToken, confirmed, clientIp(req));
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
            error: `Tài khoản GitHub #${auth.githubUserId} có tên đăng nhập "${auth.actualLogin}" khác với tên dự kiến "${auth.expectedLogin}". Vui lòng đăng nhập qua nút GitHub OAuth để xác nhận liên kết.`,
            githubUserId: auth.githubUserId,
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
              metadata: { permission, role: auth.actor.role, githubUserId: auth.actor.githubUserId ?? null },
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
          if (auth.sessionId && githubOAuth) {
            revoked = await githubOAuth.revokeSession(
              auth.sessionId,
              {
                username: auth.actor.username,
                githubUserId: auth.actor.githubUserId,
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
          const sessions = (await githubOAuth?.listActiveSessions(auth.sessionId)) ?? [];
          respond(res, 200, {
            approvedSuperAdmins: getApprovedSuperAdminSummaries(),
            sessions,
          });
          return;
        }
        const sessionDeleteMatch = /^\/api\/admin\/sessions\/([^/]+)$/.exec(path);
        if (req.method === "DELETE" && sessionDeleteMatch) {
          await requirePerm("sessions:manage");
          const targetSessionId = decodeURIComponent(sessionDeleteMatch[1]);
          const revoked =
            (await githubOAuth?.revokeSession(
              targetSessionId,
              {
                username: auth.actor.username,
                githubUserId: auth.actor.githubUserId,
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
        for (const existingPeer of Array.from(gatewayPeers)) {
          if (existingPeer.gateway?.userId === context.userId) {
            kickGatewayPeerRef?.(existingPeer, "Tài khoản vừa đăng nhập ở một cửa sổ hoặc thiết bị khác.");
            kickedPrevious = true;
          }
        }
        const leaseId = randomUUID();
        activeAccountSessions.set(context.userId, { leaseId, claimedAt: Date.now(), gatewayPeer: null });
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
          for (const existingPeer of Array.from(gatewayPeers)) {
            if (existingPeer.gateway?.userId === context.userId) {
              kickGatewayPeerRef?.(existingPeer, "Tài khoản đã đăng xuất.");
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
        text = maskBannedWords(text, bannedWords);

        let targetContact: SocialContact | null = null;
        if (channel === "whisper") {
          if (!/^[A-Za-z0-9_]{3,20}$/.test(recipientName)) {
            respond(res, 400, { error: "Vui lòng nhập tên người chơi nhận thì thầm (3–20 ký tự)." });
            return;
          }
          targetContact = (await repository.findUserIdByUsername?.(recipientName)) ?? (() => {
            const online = Array.from(gatewayPeers).find(
              (p) =>
                p.gateway?.serverId === serverId &&
                p.gateway.username.toLocaleLowerCase() === recipientName.toLocaleLowerCase()
            );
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
        httpChatCooldowns.set(context.userId, cooldown);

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
            httpWhisperHistory.set(uid, list);
          }
          httpLastWhisperFrom.set(targetContact.userId, { userId: context.userId, username: context.username });
          httpLastWhisperFrom.set(context.userId, { userId: targetContact.userId, username: targetContact.username });
          for (const peer of gatewayPeers) {
            if (
              peer.gateway &&
              peer.gateway.serverId === serverId &&
              (peer.gateway.userId === context.userId || peer.gateway.userId === targetContact.userId)
            ) {
              sendTo(peer.ws, { op: "gateway_chat", message });
            }
          }
          respond(res, 201, { message });
          return;
        }

        addChatHistory(message);
        for (const peer of gatewayPeers) {
          const ts = peer.gateway;
          if (!ts || ts.serverId !== serverId) continue;
          if (channel === "area" && (ts.mapId !== mapId || ts.instanceId !== instanceId)) continue;
          if (ts.blockedUserIds.has(context.userId)) continue;
          sendTo(peer.ws, { op: "gateway_chat", message });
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
      if (typeof headerOrigin === "string" && !allowedOrigins.has(headerOrigin)) {
        callback(false, 403, "Origin is not allowed.");
        return;
      }
      callback(true);
    },
  });

  wssRef = wss;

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
    const racedToken = pendingGatewayTokens.has(msg.accessToken);
    if (!racedToken) pendingGatewayTokens.set(msg.accessToken, peer.id);
    peer.joiningGateway = true;
    try {
      const userId = await accountVerifier.getUserId(msg.accessToken);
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
      const existingGatewayPeers = Array.from(gatewayPeers).filter(
        (other) => other !== peer && other.gateway?.userId === userId
      );
      if (
        pendingGatewayUsers.has(userId) ||
        (racedToken && existingGatewayPeers.length > 0)
      ) {
        sendGatewayError(peer, "Tài khoản này đang kết nối Gateway ở một cửa sổ khác.");
        return;
      }
      const existingOnTargetServerForUser = existingGatewayPeers.filter(
        (other) => other.gateway?.serverId === config.id
      ).length;
      const pendingForServer = Array.from(pendingGatewayUsers.values())
        .filter((entry) => entry.serverId === config.id).length;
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
        if (peer.ws.readyState !== WebSocket.OPEN) return;

        // Controlled Session Takeover: cleanly evict any stale/existing session for this userId
        for (const other of Array.from(gatewayPeers)) {
          if (other !== peer && other.gateway?.userId === userId) {
            if (other.ws.readyState === WebSocket.OPEN) {
              sendTo(other.ws, {
                op: "gateway_error",
                message: "Phiên Gateway đã được chuyển sang kết nối mới.",
              });
            }
            leaveGateway(other);
            if (
              other.ws.readyState === WebSocket.OPEN ||
              other.ws.readyState === WebSocket.CONNECTING
            ) {
              other.ws.close(4001, "Superseded by new connection");
            }
          }
        }

        peer.gateway = {
          userId,
          username,
          serverId: config.id,
          mapId,
          instanceId: allocateMapInstance(config.id, mapId),
          player: null,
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
    const player = sanitizeGatewayPlayer(msg.player, session.userId, session.username);
    if (!player) return;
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

  const connectedPeers = new Set<ConnectedPeer>();

  const heartbeatTimer = setInterval(() => {
    for (const peer of Array.from(connectedPeers)) {
      if (!peer.alive) {
        connectedPeers.delete(peer);
        leaveGateway(peer);
        removePeerFromRoom(peer);
        peer.ws.terminate();
        continue;
      }
      peer.alive = false;
      try {
        peer.ws.ping();
      } catch {
        connectedPeers.delete(peer);
        leaveGateway(peer);
        removePeerFromRoom(peer);
        peer.ws.terminate();
      }
    }
  }, 30_000);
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

        let packet = sanitizeRelayedCoopPacket(msg.packet);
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
      connectedPeers.delete(peer);
      leaveGateway(peer);
      removePeerFromRoom(peer);
    });
    ws.on("error", () => {
      connectedPeers.delete(peer);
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
        management,
        close: () =>
          new Promise<void>((resClose) => {
            clearInterval(heartbeatTimer);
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
