import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import type {
  GameServerSummary,
  GatewayChatChannel,
  GatewayChatMessage,
  PlayerNetSnapshot,
  WsClientToServerMsg,
  WsServerToClientMsg,
} from "./protocol";
import { WS_PROTOCOL_VERSION } from "./protocol";
import {
  compactPlayerSnapshot,
  isIdleDirtyCheckEligible,
  matchesCompactIdlePlayer,
  type WebSocketFactory,
  type WebSocketLike,
} from "./coopClient";
import {
  EXPLICIT_API_BASE,
  EXPLICIT_WS_BASE,
  SUPABASE_FUNCTIONS_API_BASE,
  assertSecureTransport,
  fetchApiWithFallback,
  getApiBase,
  getCoopWsUrl,
  getQueryWsOverride,
  isGatewayWsConfigured,
  requireApiBase,
} from "../config/api";
import { EXPANSION_MAPS } from "../data/maps";

const GATEWAY_IDLE_HEARTBEAT_MS = 3_000;
const CLOUD_REMOTE_PLAYER_TTL_MS = 60_000;
const MAX_CLOUD_REMOTE_PLAYERS = 200;

function detachSocketHandlers(socket: WebSocketLike | null | undefined): void {
  if (!socket) return;
  socket.onopen = null;
  socket.onmessage = null;
  socket.onerror = null;
  socket.onclose = null;
}

export function getGatewayWorldInstanceKey(mapId?: string | null): string {
  const clean = (mapId ?? "").trim();
  if (clean && Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, clean)) {
    return clean;
  }
  return "overworld";
}

export function areSameGatewayWorld(a?: string | null, b?: string | null): boolean {
  return getGatewayWorldInstanceKey(a) === getGatewayWorldInstanceKey(b);
}

export type GatewayConnectionStatus = "offline" | "connecting" | "connected" | "error";
export type GatewayPresenceEvent =
  | { action: "upsert"; mapId: string; instanceId: string; player: PlayerNetSnapshot }
  | { action: "remove"; mapId: string; instanceId: string; playerId: string };

export interface GatewayClientCallbacks {
  onStatus: (status: GatewayConnectionStatus, detail: string) => void;
  onReady: (
    server: GameServerSummary,
    mapId: string,
    instanceId: string,
    players: PlayerNetSnapshot[],
    messages: GatewayChatMessage[]
  ) => void;
  onPresence: (event: GatewayPresenceEvent) => void;
  onChat: (message: GatewayChatMessage) => void;
  onError: (message: string) => void;
  onMailNotify?: (notification: import("./mailboxTypes").MailboxNotificationPayload) => void;
  onKicked?: (reason: string) => void;
  onLootAwarded?: (award: Extract<WsServerToClientMsg, { op: "loot_awarded" }>) => void;
  onTradeMessage?: (message: WsServerToClientMsg) => void;
  onSaveSync?: (sync: Extract<WsServerToClientMsg, { op: "save_sync" }>) => void;
  onGuildEvent?: (event: Extract<WsServerToClientMsg, { op: "guild_event" }>["event"]) => void;
}

export interface GatewayClientOptions {
  forceCloudMode?: boolean;
  cloudFetchFn?: typeof fetch;
}

export interface GatewaySocialContact {
  userId: string;
  username: string;
  online?: boolean;
}

export interface GatewaySocialLists {
  friends: GatewaySocialContact[];
  blocked: GatewaySocialContact[];
}

interface CloudChatHistoryResponse {
  server: GameServerSummary;
  userId: string;
  username: string;
  messages: GatewayChatMessage[];
  blockedUserIds?: string[];
}

export type GatewaySocialAction = "friend_add" | "friend_remove" | "block" | "unblock";

const rawEnv = typeof import.meta !== "undefined" && typeof import.meta.env === "object" ? import.meta.env : undefined;
const SUPABASE_URL = rawEnv?.VITE_SUPABASE_URL?.trim() ?? "";
const SUPABASE_ANON_KEY = rawEnv?.VITE_SUPABASE_ANON_KEY?.trim() ?? "";
const LAST_SERVER_KEY = "pixtel_last_game_server_v1";

export class GatewayCloudError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string
  ) {
    super(message);
    this.name = "GatewayCloudError";
  }
}

const CLOUD_FALLBACK_SERVERS: GameServerSummary[] = [
  { id: "aethel-1", name: "Aethel-1 · Khởi Nguyên", capacity: 50, onlinePlayers: 0, status: "available" },
  { id: "aethel-2", name: "Aethel-2 · Thạch Anh", capacity: 50, onlinePlayers: 0, status: "available" },
  { id: "aethel-3", name: "Aethel-3 · Hổ Phách", capacity: 50, onlinePlayers: 0, status: "available" },
  { id: "aethel-4", name: "Aethel-4 · Vô Sắc", capacity: 50, onlinePlayers: 0, status: "available" },
  { id: "aethel-5", name: "Aethel-5 · Tinh Vân", capacity: 50, onlinePlayers: 0, status: "available" },
];

function isGatewayEdgeFallbackEligible(err: unknown): boolean {
  if (err instanceof GatewayCloudError) {
    return err.status === 403 || err.status === 404 || err.status === 500 || err.status === 502 || err.status === 503 || err.status === 504;
  }
  if (err instanceof Error) {
    const lower = err.message.toLowerCase();
    return (
      err.name === "TimeoutError" ||
      err.name === "AbortError" ||
      lower.includes("failed to fetch") ||
      lower.includes("fetch failed") ||
      lower.includes("networkerror") ||
      lower.includes("timeout")
    );
  }
  return false;
}

export class GameGatewayClient {
  status: GatewayConnectionStatus = "offline";
  statusDetail = "";
  serverId = "";
  mapId = "town";
  instanceId = "";

  private readonly callbacks: GatewayClientCallbacks;
  private readonly wsFactory: WebSocketFactory;
  private readonly hasCustomWsFactory: boolean;
  private readonly options?: GatewayClientOptions;
  private readonly wsUrl?: string;
  private socket: WebSocketLike | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryCount = 0;
  private retryAfterMs = 0;
  private desired = false;
  private hasConnectedOnce = false;
  private hadWsReady = false;
  private lastGatewayError = "";
  private lastGatewayErrorAt = 0;
  private token = "";
  private sessionLeaseId: string | null = null;
  private server: GameServerSummary | null = null;
  private pendingResolve: (() => void) | null = null;
  private pendingReject: ((error: Error) => void) | null = null;

  private cloudMode = false;
  private cloudDirectRealtimeOnly = false;
  private cloudPollTimer: ReturnType<typeof setTimeout> | null = null;
  private cloudSupabase: SupabaseClient | null = null;
  private cloudChannel: RealtimeChannel | null = null;
  private cloudUserId = "";
  private cloudUsername = "";
  private cloudLastWhisperFrom = "";
  private cloudBlockedUserIds = new Set<string>();
  private cloudSeenMessageIds = new Set<string>();
  private cloudRemotePlayers = new Map<string, { snap: PlayerNetSnapshot; mapId: string; lastSeenAt: number }>();
  private connectEpoch = 0;
  private preferCloudMode = false;
  private cloudChannelSubscribed = false;
  private cloudRealtimeRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private cloudRealtimeRetryCount = 0;
  private cloudHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private cloudCoopRoomCode: string | null = null;
  private cloudLastLocalSnapshot: PlayerNetSnapshot | null = null;
  private cloudPageHideHandler: (() => void) | null = null;
  private cloudVisibilityChangeHandler: (() => void) | null = null;
  private cloudLastReplyBroadcastAt = 0;
  private cloudLastPresenceBroadcastAt = 0;
  private lastPresencePlayer: PlayerNetSnapshot | null = null;
  private lastPresenceMapId = "";
  private lastPresenceSentAt = 0;
  private cloudLastConfig: {
    serverId: string;
    mapId: string;
    accessToken: string;
    sessionLeaseId?: string | null;
    preferCloud?: boolean;
  } | null = null;

  constructor(
    callbacks: GatewayClientCallbacks,
    wsFactory?: WebSocketFactory,
    options?: GatewayClientOptions
  ) {
    this.callbacks = callbacks;
    this.hasCustomWsFactory = Boolean(wsFactory);
    this.wsFactory =
      wsFactory ?? ((url) => new WebSocket(url) as unknown as WebSocketLike);
    this.options = options;
  }

  static async fetchServers(): Promise<GameServerSummary[]> {
    try {
      const response = await fetchApiWithFallback(
        "/api/servers",
        { cache: "no-store", signal: AbortSignal.timeout(15_000) },
        { featureLabel: "Danh sách máy chủ" }
      );
      const payload = (await response.json().catch(() => null)) as
        | { servers?: GameServerSummary[]; error?: string }
        | null;
      if (!response.ok || !Array.isArray(payload?.servers)) {
        if (SUPABASE_URL && SUPABASE_ANON_KEY && (response.status === 403 || response.status >= 500)) {
          return CLOUD_FALLBACK_SERVERS.map((s) => ({ ...s }));
        }
        throw new Error(payload?.error || `Không tải được danh sách máy chủ (${response.status}).`);
      }
      return payload.servers;
    } catch (err) {
      if (SUPABASE_URL && SUPABASE_ANON_KEY && isGatewayEdgeFallbackEligible(err)) {
        return CLOUD_FALLBACK_SERVERS.map((s) => ({ ...s }));
      }
      throw err;
    }
  }

  static getLastServerId(): string {
    try {
      return localStorage.getItem(LAST_SERVER_KEY) || "aethel-1";
    } catch {
      return "aethel-1";
    }
  }

  async fetchSocialLists(): Promise<GatewaySocialLists> {
    return this.requestSocialApi("/api/social");
  }

  async updateSocial(action: GatewaySocialAction, username: string): Promise<GatewaySocialLists> {
    const res = await this.requestSocialApi("/api/social", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, username }),
    });
    if (this.cloudMode && Array.isArray(res.blocked)) {
      this.cloudBlockedUserIds = new Set(res.blocked.map((b) => b.userId));
    }
    return res;
  }

  async reportPlayer(username: string, reason: string): Promise<void> {
    await this.requestSocialApi("/api/chat/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, reason }),
    });
  }

  isActiveFor(serverId: string): boolean {
    return Boolean(
      this.desired &&
        serverId &&
        this.serverId === serverId &&
        (this.status === "connected" || this.status === "connecting")
    );
  }

  setCoopRoomCode(roomCode: string | null) {
    const clean = typeof roomCode === "string" ? roomCode.trim().toUpperCase() : "";
    const normalized = clean && /^[A-Za-z0-9_-]{2,16}$/.test(clean) ? clean : null;
    if (this.cloudCoopRoomCode === normalized) return;
    this.cloudCoopRoomCode = normalized;
    if (
      this.cloudMode &&
      this.status === "connected" &&
      !this.cloudDirectRealtimeOnly &&
      !this.options?.cloudFetchFn
    ) {
      void this.postCloudPresenceHeartbeat();
    }
  }

  async connect(
    serverId: string,
    mapId: string,
    accessToken: string,
    sessionLeaseId?: string | null,
    options?: { preferCloud?: boolean }
  ): Promise<void> {
    this.disconnect();
    if (!accessToken) throw new Error("Cần đăng nhập trước khi vào máy chủ công cộng.");
    const epoch = ++this.connectEpoch;
    this.serverId = serverId;
    this.mapId = mapId;
    this.token = accessToken;
    this.sessionLeaseId = sessionLeaseId ?? null;
    this.preferCloudMode = Boolean(options?.preferCloud);
    this.desired = true;
    this.hasConnectedOnce = false;
    this.retryCount = 0;
    this.retryAfterMs = 0;
    this.cloudLastConfig = {
      serverId,
      mapId,
      accessToken,
      sessionLeaseId,
      preferCloud: this.preferCloudMode,
    };
    try {
      localStorage.setItem(LAST_SERVER_KEY, serverId);
    } catch {
      // The server choice remains available for this session.
    }
    this.setStatus("connecting", "Đang kết nối máy chủ...");

    if (this.shouldUseCloudModeDirectly()) {
      await this.connectCloud(epoch);
      return;
    }

    await new Promise<void>((resolve, reject) => {
      this.pendingResolve = resolve;
      this.pendingReject = reject;
      this.openSocket();
    });
  }

  async reconnectIfConfigured(): Promise<void> {
    if (this.status === "connected" || this.status === "connecting") return;
    const cfg = this.cloudLastConfig;
    if (!cfg || !cfg.accessToken) return;
    await this.connect(cfg.serverId, this.mapId || cfg.mapId, cfg.accessToken, cfg.sessionLeaseId, {
      preferCloud: cfg.preferCloud,
    });
  }

  private resetPresenceCache() {
    this.lastPresencePlayer = null;
    this.lastPresenceMapId = "";
    this.lastPresenceSentAt = 0;
  }

  private sweepStaleCloudRemotePlayers(now = Date.now()) {
    for (const [userId, entry] of this.cloudRemotePlayers.entries()) {
      if (now - entry.lastSeenAt > CLOUD_REMOTE_PLAYER_TTL_MS) {
        this.cloudRemotePlayers.delete(userId);
        if (this.cloudMode && this.status === "connected") {
          this.callbacks.onPresence({
            action: "remove",
            mapId: this.mapId,
            instanceId: this.instanceId,
            playerId: userId,
          });
        }
      }
    }
    while (this.cloudRemotePlayers.size > MAX_CLOUD_REMOTE_PLAYERS) {
      const oldestKey = this.cloudRemotePlayers.keys().next().value;
      if (!oldestKey) break;
      this.cloudRemotePlayers.delete(oldestKey);
    }
  }

  sendPresence(player: PlayerNetSnapshot, mapId = this.mapId, force = false) {
    const now = Date.now();
    const mapChanged = mapId !== this.mapId;
    if (
      !force &&
      !mapChanged &&
      this.status === "connected" &&
      this.lastPresencePlayer &&
      mapId === this.lastPresenceMapId &&
      now - this.lastPresenceSentAt < GATEWAY_IDLE_HEARTBEAT_MS &&
      isIdleDirtyCheckEligible(player) &&
      matchesCompactIdlePlayer(player, this.lastPresencePlayer)
    ) {
      return;
    }

    const compactPlayer = compactPlayerSnapshot(player);
    this.cloudLastLocalSnapshot = compactPlayer;
    if (mapChanged) {
      this.selectMap(mapId);
      if (this.cloudMode) return;
    }
    if (this.cloudMode) {
      if (this.status !== "connected" || !this.cloudChannel || !this.cloudChannelSubscribed) return;
      if (!force && now - this.cloudLastPresenceBroadcastAt < 120) return;
      this.cloudLastPresenceBroadcastAt = now;
      const uid = this.cloudUserId || compactPlayer.id;
      const normalizedPlayer: PlayerNetSnapshot = {
        ...compactPlayer,
        id: uid,
        ...(uid ? { accountId: uid } : {}),
        mapId: this.mapId as PlayerNetSnapshot["mapId"],
      };
      this.lastPresencePlayer = compactPlayer;
      this.lastPresenceMapId = this.mapId;
      this.lastPresenceSentAt = now;
      void this.cloudChannel.send({
        type: "broadcast",
        event: "presence",
        payload: { userId: uid, mapId: this.mapId, player: normalizedPlayer },
      });
      return;
    }
    if (this.send({ op: "gateway_presence", player: compactPlayer, mapId })) {
      this.lastPresencePlayer = compactPlayer;
      this.lastPresenceMapId = mapId;
      this.lastPresenceSentAt = now;
    }
  }

  selectMap(mapId: string) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(mapId)) return;
    const changed = this.mapId !== mapId;
    this.mapId = mapId;
    if (changed) {
      this.resetPresenceCache();
    }
    if (this.cloudLastConfig) this.cloudLastConfig.mapId = mapId;
    if (this.cloudMode) {
      if (changed && this.status === "connected") {
        void this.pollCloudHistory(true).catch(() => {});
        if (!this.cloudDirectRealtimeOnly && !this.options?.cloudFetchFn) {
          void this.postCloudPresenceHeartbeat();
        }
        if (this.cloudLastLocalSnapshot) {
          this.sendPresence(this.cloudLastLocalSnapshot, mapId, true);
        }
      }
      return;
    }
    this.send({ op: "gateway_select_map", mapId });
  }

  sendChat(channel: GatewayChatChannel, text: string, recipientName?: string): boolean {
    if (this.cloudMode) {
      if (this.status !== "connected") return false;
      void this.postCloudChat(channel, text, recipientName);
      return true;
    }
    return this.send({ op: "gateway_chat", channel, text, recipientName });
  }

  requestLootRoll(
    req: Omit<Extract<WsClientToServerMsg, { op: "loot_roll_request" }>, "op">
  ): boolean {
    return this.send({ op: "loot_roll_request", ...req });
  }

  get isSocketConnected(): boolean {
    return this.status === "connected" && this.socket?.readyState === 1;
  }

  sendMessage(message: WsClientToServerMsg): boolean {
    return this.send(message);
  }

  updateAccessToken(accessToken: string | null, sessionLeaseId?: string | null) {
    if (accessToken) {
      this.token = accessToken;
      if (this.cloudLastConfig) this.cloudLastConfig.accessToken = accessToken;
      if (this.cloudSupabase) {
        void this.cloudSupabase.realtime.setAuth(accessToken);
      }
    }
    if (sessionLeaseId !== undefined) {
      this.sessionLeaseId = sessionLeaseId;
      if (this.cloudLastConfig) this.cloudLastConfig.sessionLeaseId = sessionLeaseId;
    }
  }

  disconnect() {
    const wasCloud = this.cloudMode;
    const wasDirectOnly = this.cloudDirectRealtimeOnly;
    const prevToken = this.token;
    const prevLease = this.sessionLeaseId;
    this.connectEpoch += 1;
    this.desired = false;
    this.hasConnectedOnce = false;
    this.hadWsReady = false;
    this.cloudMode = false;
    this.cloudDirectRealtimeOnly = false;
    this.preferCloudMode = false;
    this.cloudCoopRoomCode = null;
    this.cloudLastLocalSnapshot = null;
    this.resetPresenceCache();
    this.retryCount = 0;
    this.retryAfterMs = 0;
    this.lastGatewayError = "";
    this.lastGatewayErrorAt = 0;
    this.token = "";
    this.sessionLeaseId = null;
    this.instanceId = "";
    this.server = null;
    this.cloudLastConfig = null;
    this.cloudBlockedUserIds.clear();
    this.cloudSeenMessageIds.clear();
    this.cloudRemotePlayers.clear();
    this.cloudLastWhisperFrom = "";
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.teardownCloudTransport();
    if (wasCloud && prevToken && !wasDirectOnly && !this.options?.cloudFetchFn) {
      void this.postCloudPresenceLeave(prevToken, prevLease, false);
    }
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      detachSocketHandlers(socket);
      try {
        socket.close();
      } catch {
        // ignore socket close error
      }
    }
    this.setStatus("offline", "Đã rời máy chủ.");
    this.pendingReject?.(new Error("Đã hủy kết nối máy chủ."));
    this.pendingResolve = null;
    this.pendingReject = null;
  }

  private shouldUseCloudModeDirectly(): boolean {
    if (this.options?.forceCloudMode) return true;
    if (this.hasCustomWsFactory) return false;
    if (this.preferCloudMode) return true;
    return !isGatewayWsConfigured();
  }

  private teardownCloudTransport() {
    if (this.cloudPollTimer !== null) {
      clearTimeout(this.cloudPollTimer);
      this.cloudPollTimer = null;
    }
    if (this.cloudHeartbeatTimer !== null) {
      clearInterval(this.cloudHeartbeatTimer);
      this.cloudHeartbeatTimer = null;
    }
    if (this.cloudRealtimeRetryTimer !== null) {
      clearTimeout(this.cloudRealtimeRetryTimer);
      this.cloudRealtimeRetryTimer = null;
    }
    this.cloudRealtimeRetryCount = 0;
    this.cloudChannelSubscribed = false;
    if (this.cloudPageHideHandler && typeof window !== "undefined" && typeof window.removeEventListener === "function") {
      window.removeEventListener("pagehide", this.cloudPageHideHandler);
    }
    this.cloudPageHideHandler = null;
    if (
      this.cloudVisibilityChangeHandler &&
      typeof document !== "undefined" &&
      typeof document.removeEventListener === "function"
    ) {
      document.removeEventListener("visibilitychange", this.cloudVisibilityChangeHandler);
    }
    this.cloudVisibilityChangeHandler = null;
    const ch = this.cloudChannel;
    this.cloudChannel = null;
    if (ch && this.cloudSupabase) {
      void this.cloudSupabase.removeChannel(ch).catch(() => {});
    } else if (ch) {
      try {
        void ch.unsubscribe?.();
      } catch {
        // ignore unsubscribe errors
      }
    }
  }

  private async cloudRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!this.token) {
      throw new GatewayCloudError(401, "Vui lòng đăng nhập tài khoản để sử dụng chat.", "SESSION_INVALID");
    }
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${this.token}`);
    if (this.sessionLeaseId) headers.set("X-Session-Lease", this.sessionLeaseId);
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

    let response: Response;
    if (this.options?.cloudFetchFn) {
      const baseHref =
        typeof window !== "undefined" && window.location?.href ? window.location.href : "http://127.0.0.1:5173/";
      const apiBase = requireApiBase();
      const url = new URL(`${apiBase}${path}`, baseHref);
      assertSecureTransport(url, "Kênh chat máy chủ");
      response = await this.options.cloudFetchFn(url, {
        ...init,
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
    } else {
      response = await fetchApiWithFallback(
        path,
        {
          ...init,
          headers,
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        },
        { featureLabel: "Kênh chat máy chủ" }
      );
    }
    const payload = (await response.json().catch(() => null)) as
      | (T & { error?: string; code?: string })
      | null;
    if (!response.ok || !payload) {
      throw new GatewayCloudError(
        response.status,
        payload?.error || `Kênh chat trả về lỗi ${response.status}.`,
        payload?.code
      );
    }
    return payload;
  }

  private ensureDirectCloudSupabase(): SupabaseClient | null {
    if (this.options?.cloudFetchFn || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
    if (!this.cloudSupabase) {
      this.cloudSupabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: this.token
          ? { headers: { Authorization: `Bearer ${this.token}` } }
          : undefined,
      });
    }
    return this.cloudSupabase;
  }

  private async loadDirectSupabaseCloudHistory(): Promise<CloudChatHistoryResponse | null> {
    const sb = this.ensureDirectCloudSupabase();
    if (!sb || !this.token) return null;
    const { data: userRes, error: userErr } = await sb.auth.getUser(this.token);
    if (userErr || !userRes?.user) return null;
    const userId = userRes.user.id;
    const meta = (userRes.user.user_metadata ?? {}) as Record<string, unknown>;
    let username =
      (typeof meta.username === "string" && meta.username.trim()) ||
      `Hero_${userId.replace(/-/g, "").slice(0, 8)}`;
    const { data: prof } = await sb
      .from("profiles")
      .select("username")
      .eq("id", userId)
      .maybeSingle();
    if (typeof prof?.username === "string" && prof.username.trim()) {
      username = prof.username.trim();
    }
    const server =
      CLOUD_FALLBACK_SERVERS.find((s) => s.id === this.serverId) ?? CLOUD_FALLBACK_SERVERS[0]!;
    const { data: rows } = await sb
      .from("chat_messages")
      .select("id, server_id, map_id, instance_id, channel, sender_id, sender_name, recipient_name, body, created_at")
      .eq("server_id", server.id)
      .order("created_at", { ascending: false })
      .limit(40);
    const messages: GatewayChatMessage[] = Array.isArray(rows)
      ? rows
          .slice()
          .reverse()
          .map((row: Record<string, unknown>) => ({
            id: String(row.id ?? ""),
            channel: (row.channel as GatewayChatChannel) || "world",
            senderId: String(row.sender_id ?? ""),
            senderName: String(row.sender_name ?? "Lữ Khách"),
            ...(typeof row.recipient_name === "string" ? { recipientName: row.recipient_name } : {}),
            text: String(row.body ?? ""),
            sentAt:
              typeof row.created_at === "string" ? Date.parse(row.created_at) || Date.now() : Date.now(),
            serverId: String(row.server_id ?? server.id),
            mapId: String(row.map_id ?? this.mapId),
            instanceId: String(row.instance_id ?? "cloud-1"),
          }))
      : [];
    return {
      server: { ...server },
      userId,
      username,
      messages,
      blockedUserIds: [],
    };
  }

  private async connectCloud(epoch = this.connectEpoch): Promise<void> {
    const historyUrl = `/api/chat/history?serverId=${encodeURIComponent(this.serverId)}&mapId=${encodeURIComponent(this.mapId)}`;
    let data: CloudChatHistoryResponse;
    try {
      data = await this.cloudRequest<CloudChatHistoryResponse>(historyUrl);
      this.cloudDirectRealtimeOnly = false;
    } catch (err) {
      if (!this.options?.cloudFetchFn && isGatewayEdgeFallbackEligible(err)) {
        const direct = await this.loadDirectSupabaseCloudHistory();
        if (direct) {
          data = direct;
          this.cloudDirectRealtimeOnly = true;
        } else {
          throw err;
        }
      } else {
        throw err;
      }
    }
    if (!this.desired || epoch !== this.connectEpoch) return;

    this.cloudMode = true;
    this.cloudUserId = data.userId;
    this.cloudUsername = data.username;
    this.cloudBlockedUserIds = new Set(data.blockedUserIds ?? []);
    this.instanceId = "cloud-1";
    this.server = data.server;
    this.retryCount = 0;
    this.cloudSeenMessageIds.clear();
    for (const msg of data.messages) {
      this.rememberCloudMessage(msg);
    }
    this.setStatus("connected", `Đã kết nối ${data.server.name}.`);
    const areaPlayers = Array.from(this.cloudRemotePlayers.values())
      .filter((p) => areSameGatewayWorld(p.mapId, this.mapId))
      .map((p) => p.snap);
    this.callbacks.onReady(data.server, this.mapId, this.instanceId, areaPlayers, data.messages);

    this.startCloudRealtime(epoch);
    this.startCloudPresenceHeartbeat(epoch);
    this.attachCloudVisibilityListener(epoch);
    this.scheduleCloudPoll(epoch);
  }

  private scheduleCloudPoll(epoch: number) {
    if (this.cloudPollTimer !== null) {
      clearTimeout(this.cloudPollTimer);
      this.cloudPollTimer = null;
    }
    if (!this.desired || !this.cloudMode || this.cloudDirectRealtimeOnly || epoch !== this.connectEpoch) {
      return;
    }
    const intervalMs = this.cloudChannelSubscribed ? 25_000 : 6_000;
    this.cloudPollTimer = setTimeout(() => {
      this.cloudPollTimer = null;
      if (this.cloudMode && this.status === "connected" && !this.cloudDirectRealtimeOnly && epoch === this.connectEpoch) {
        void this.pollCloudHistory(false).catch(() => {});
        this.scheduleCloudPoll(epoch);
      }
    }, intervalMs);
    (this.cloudPollTimer as unknown as { unref?: () => void }).unref?.();
  }

  private attachCloudVisibilityListener(epoch: number) {
    if (
      this.cloudVisibilityChangeHandler &&
      typeof document !== "undefined" &&
      typeof document.removeEventListener === "function"
    ) {
      document.removeEventListener("visibilitychange", this.cloudVisibilityChangeHandler);
    }
    this.cloudVisibilityChangeHandler = null;
    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      this.cloudVisibilityChangeHandler = () => {
        const isVisible =
          typeof document.visibilityState === "string"
            ? document.visibilityState === "visible"
            : !document.hidden;
        if (
          isVisible &&
          this.desired &&
          this.cloudMode &&
          this.status === "connected" &&
          epoch === this.connectEpoch
        ) {
          void this.pollCloudHistory(false).catch(() => {});
        }
      };
      document.addEventListener("visibilitychange", this.cloudVisibilityChangeHandler);
    }
  }

  private async fallbackToCloudConnect(): Promise<void> {
    if (!this.desired || this.cloudMode) return;
    const sock = this.socket;
    this.socket = null;
    if (sock) {
      detachSocketHandlers(sock);
      try {
        sock.close();
      } catch {
        // ignore close errors
      }
    }
    try {
      await this.connectCloud();
      this.pendingResolve?.();
      this.pendingResolve = null;
      this.pendingReject = null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể kết nối máy chủ.";
      this.failConnection(msg);
    }
  }

  private rememberCloudMessage(message: GatewayChatMessage) {
    this.cloudSeenMessageIds.add(message.id);
    if (this.cloudSeenMessageIds.size > 400) {
      const oldest = this.cloudSeenMessageIds.values().next().value;
      if (oldest) this.cloudSeenMessageIds.delete(oldest);
    }
    if (message.channel === "whisper" && message.senderId !== this.cloudUserId && message.senderName) {
      this.cloudLastWhisperFrom = message.senderName;
    }
  }

  private handleIncomingCloudMessage(message: GatewayChatMessage, recipientId?: string | null) {
    if (this.cloudSeenMessageIds.has(message.id)) return;
    if (this.cloudBlockedUserIds.has(message.senderId)) return;
    if (message.serverId && message.serverId !== this.serverId) return;
    if (message.channel === "area" && message.mapId !== this.mapId) return;
    if (message.channel === "whisper") {
      const toMeById = recipientId ? recipientId === this.cloudUserId : false;
      const toMeByName =
        Boolean(message.recipientName) &&
        message.recipientName!.toLowerCase() === this.cloudUsername.toLowerCase();
      if (message.senderId !== this.cloudUserId && !toMeById && !toMeByName) return;
    }
    this.rememberCloudMessage(message);
    this.callbacks.onChat(message);
  }

  async pollCloudHistory(replaceMapView = false): Promise<void> {
    if (!this.cloudMode || !this.token) return;
    if (!replaceMapView && typeof document !== "undefined" && document.hidden) return;
    if (this.cloudDirectRealtimeOnly) {
      const direct = await this.loadDirectSupabaseCloudHistory();
      if (!direct || !this.cloudMode) return;
      if (replaceMapView && this.server) {
        this.cloudSeenMessageIds.clear();
        for (const msg of direct.messages) this.rememberCloudMessage(msg);
        const areaPlayers = Array.from(this.cloudRemotePlayers.values())
          .filter((p) => areSameGatewayWorld(p.mapId, this.mapId))
          .map((p) => p.snap);
        this.callbacks.onReady(this.server, this.mapId, this.instanceId, areaPlayers, direct.messages);
        return;
      }
      for (const msg of direct.messages) this.handleIncomingCloudMessage(msg);
      return;
    }
    const historyUrl = `/api/chat/history?serverId=${encodeURIComponent(this.serverId)}&mapId=${encodeURIComponent(this.mapId)}`;
    const data = await this.cloudRequest<CloudChatHistoryResponse>(historyUrl);
    if (!this.cloudMode) return;
    this.cloudBlockedUserIds = new Set(data.blockedUserIds ?? []);
    if (replaceMapView && this.server) {
      this.cloudSeenMessageIds.clear();
      for (const msg of data.messages) this.rememberCloudMessage(msg);
      const areaPlayers = Array.from(this.cloudRemotePlayers.values())
        .filter((p) => areSameGatewayWorld(p.mapId, this.mapId))
        .map((p) => p.snap);
      this.callbacks.onReady(this.server, this.mapId, this.instanceId, areaPlayers, data.messages);
      return;
    }
    for (const msg of data.messages) {
      this.handleIncomingCloudMessage(msg);
    }
  }

  private async postCloudChat(
    channel: GatewayChatChannel,
    text: string,
    recipientName?: string
  ): Promise<void> {
    let cleanRecipient = recipientName?.trim() || undefined;
    if (/^\/r\s+/i.test(text.trim()) && !cleanRecipient && this.cloudLastWhisperFrom) {
      cleanRecipient = this.cloudLastWhisperFrom;
    }
    const cleanedText = text.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/<[^>]*>/g, "").trim().slice(0, 240);
    if (!cleanedText) return;

    const broadcastRealtimeFallback = () => {
      if (!this.cloudMode || !this.cloudChannel) return false;
      const msg: GatewayChatMessage = {
        id: typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `rt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        channel,
        senderId: this.cloudUserId,
        senderName: this.cloudUsername || "Lữ Khách",
        ...(cleanRecipient ? { recipientName: cleanRecipient } : {}),
        text: cleanedText.replace(/^\/r\s+/i, ""),
        sentAt: Date.now(),
        serverId: this.serverId,
        mapId: this.mapId,
        instanceId: this.instanceId || "cloud-1",
      };
      this.handleIncomingCloudMessage(msg, null);
      void this.cloudChannel.send({
        type: "broadcast",
        event: "chat",
        payload: msg,
      });
      return true;
    };

    if (this.cloudDirectRealtimeOnly) {
      broadcastRealtimeFallback();
      return;
    }

    try {
      const res = await this.cloudRequest<{ message: GatewayChatMessage }>("/api/chat/send", {
        method: "POST",
        body: JSON.stringify({
          serverId: this.serverId,
          mapId: this.mapId,
          instanceId: this.instanceId || "cloud-1",
          channel,
          text,
          recipientName: cleanRecipient,
        }),
      });
      if (!this.cloudMode) return;
      this.handleIncomingCloudMessage(res.message, null);
      if (this.cloudChannel) {
        void this.cloudChannel.send({
          type: "broadcast",
          event: "chat",
          payload: res.message,
        });
      }
    } catch (err) {
      if (err instanceof GatewayCloudError && err.status === 409 && err.code === "SESSION_SUPERSEDED") {
        this.callbacks.onError(err.message);
        this.callbacks.onKicked?.(err.message);
        this.disconnect();
        return;
      }
      if (!this.options?.cloudFetchFn && isGatewayEdgeFallbackEligible(err)) {
        this.cloudDirectRealtimeOnly = true;
        if (broadcastRealtimeFallback()) return;
      }
      this.callbacks.onError(err instanceof Error ? err.message : "Không thể gửi tin nhắn.");
    }
  }

  private startCloudRealtime(epoch = this.connectEpoch) {
    if (this.options?.cloudFetchFn || !SUPABASE_URL || !SUPABASE_ANON_KEY) return;
    if (!this.desired || !this.cloudMode || epoch !== this.connectEpoch) return;
    try {
      this.cloudChannelSubscribed = false;
      if (this.cloudRealtimeRetryTimer !== null) {
        clearTimeout(this.cloudRealtimeRetryTimer);
        this.cloudRealtimeRetryTimer = null;
      }
      if (!this.cloudSupabase) {
        this.cloudSupabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
        });
      }
      void this.cloudSupabase.realtime.setAuth(this.token);
      if (this.cloudChannel) {
        const oldCh = this.cloudChannel;
        this.cloudChannel = null;
        void this.cloudSupabase.removeChannel(oldCh).catch(() => {});
      }
      const ch = this.cloudSupabase.channel(`pixtel-gw:${this.serverId}`, {
        config: {
          broadcast: { self: false },
          presence: { key: this.cloudUserId },
        },
      });
      ch.on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `server_id=eq.${this.serverId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown> | null;
          if (!row) return;
          const msg: GatewayChatMessage = {
            id: String(row.id),
            channel: String(row.channel) as GatewayChatChannel,
            serverId: String(row.server_id),
            mapId: String(row.map_id),
            instanceId: typeof row.instance_id === "string" ? row.instance_id : "cloud-1",
            senderId: String(row.sender_id),
            senderName: String(row.sender_name),
            ...(typeof row.recipient_name === "string" && row.recipient_name
              ? { recipientName: row.recipient_name }
              : {}),
            text: String(row.body ?? ""),
            sentAt: row.created_at ? new Date(String(row.created_at)).getTime() : Date.now(),
          };
          const recId = typeof row.recipient_id === "string" ? row.recipient_id : null;
          this.handleIncomingCloudMessage(msg, recId);
        }
      );
      ch.on("broadcast", { event: "chat" }, ({ payload }) => {
        if (epoch !== this.connectEpoch || !this.cloudMode) return;
        if (!payload || typeof payload !== "object") return;
        this.handleIncomingCloudMessage(payload as GatewayChatMessage);
      });
      ch.on("broadcast", { event: "presence" }, ({ payload }) => {
        if (epoch !== this.connectEpoch || !this.cloudMode) return;
        const p = payload as { userId?: string; mapId?: string; player?: PlayerNetSnapshot } | null;
        if (!p?.userId || !p.player || p.userId === this.cloudUserId) return;
        const mapId = p.mapId || "town";
        const now = Date.now();
        const normalizedPlayer: PlayerNetSnapshot = {
          ...p.player,
          id: p.userId,
          accountId: p.userId,
          mapId: (p.player.mapId ?? mapId) as PlayerNetSnapshot["mapId"],
        };
        this.cloudRemotePlayers.set(p.userId, { snap: normalizedPlayer, mapId, lastSeenAt: now });
        if (this.cloudRemotePlayers.size > MAX_CLOUD_REMOTE_PLAYERS) {
          this.sweepStaleCloudRemotePlayers(now);
        }
        if (areSameGatewayWorld(mapId, this.mapId)) {
          this.callbacks.onPresence({
            action: "upsert",
            mapId: this.mapId,
            instanceId: this.instanceId,
            player: normalizedPlayer,
          });
        } else {
          this.callbacks.onPresence({
            action: "remove",
            mapId: this.mapId,
            instanceId: this.instanceId,
            playerId: p.userId,
          });
        }
      });
      ch.on("broadcast", { event: "presence_request" }, ({ payload }) => {
        if (epoch !== this.connectEpoch || !this.cloudMode) return;
        const req = payload as { userId?: string } | null;
        if (!req?.userId || req.userId === this.cloudUserId) return;
        const now = Date.now();
        if (now - this.cloudLastReplyBroadcastAt < 250) return;
        if (!this.cloudChannel || !this.cloudChannelSubscribed || !this.cloudLastLocalSnapshot) return;
        this.cloudLastReplyBroadcastAt = now;
        this.sendPresence(this.cloudLastLocalSnapshot, this.mapId, true);
      });
      ch.on("presence", { event: "leave" }, ({ key }) => {
        if (epoch !== this.connectEpoch || !this.cloudMode) return;
        if (!key || key === this.cloudUserId) return;
        this.cloudRemotePlayers.delete(key);
        this.callbacks.onPresence({
          action: "remove",
          mapId: this.mapId,
          instanceId: this.instanceId,
          playerId: key,
        });
      });
      this.cloudChannel = ch;
      ch.subscribe((status) => {
        if (epoch !== this.connectEpoch || !this.cloudMode || ch !== this.cloudChannel) return;
        if (status === "SUBSCRIBED") {
          this.cloudChannelSubscribed = true;
          this.cloudRealtimeRetryCount = 0;
          this.resetPresenceCache();
          this.scheduleCloudPoll(epoch);
          void ch.track({ userId: this.cloudUserId, username: this.cloudUsername, mapId: this.mapId });
          void ch.send({
            type: "broadcast",
            event: "presence_request",
            payload: { userId: this.cloudUserId, mapId: this.mapId },
          });
          if (this.cloudLastLocalSnapshot) {
            this.sendPresence(this.cloudLastLocalSnapshot, this.mapId, true);
          }
          return;
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          this.cloudChannelSubscribed = false;
          this.scheduleCloudPoll(epoch);
          this.scheduleCloudRealtimeReconnect(epoch, ch);
        }
      });
    } catch {
      // Fall back cleanly to HTTP history polling when Realtime WS is unavailable.
    }
  }

  private scheduleCloudRealtimeReconnect(epoch: number, failedChannel: RealtimeChannel) {
    if (
      this.cloudRealtimeRetryTimer !== null ||
      !this.desired ||
      !this.cloudMode ||
      epoch !== this.connectEpoch ||
      failedChannel !== this.cloudChannel
    ) {
      return;
    }
    const attempt = this.cloudRealtimeRetryCount++;
    const base = Math.min(15_000, 1_000 * 2 ** Math.min(attempt, 4));
    const delay = Math.round(base + Math.random() * 400);
    this.cloudRealtimeRetryTimer = setTimeout(() => {
      this.cloudRealtimeRetryTimer = null;
      if (this.desired && this.cloudMode && epoch === this.connectEpoch) {
        this.startCloudRealtime(epoch);
      }
    }, delay);
    (this.cloudRealtimeRetryTimer as unknown as { unref?: () => void }).unref?.();
  }

  private startCloudPresenceHeartbeat(epoch: number) {
    if (this.options?.cloudFetchFn || this.cloudDirectRealtimeOnly) return;
    if (!this.desired || !this.cloudMode || epoch !== this.connectEpoch) return;
    if (this.cloudHeartbeatTimer !== null) {
      clearInterval(this.cloudHeartbeatTimer);
      this.cloudHeartbeatTimer = null;
    }
    void this.postCloudPresenceHeartbeat();
    this.cloudHeartbeatTimer = setInterval(() => {
      if (
        this.desired &&
        this.cloudMode &&
        this.status === "connected" &&
        !this.cloudDirectRealtimeOnly &&
        epoch === this.connectEpoch
      ) {
        this.sweepStaleCloudRemotePlayers();
        void this.postCloudPresenceHeartbeat();
      }
    }, 15_000);
    (this.cloudHeartbeatTimer as unknown as { unref?: () => void }).unref?.();

    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      if (this.cloudPageHideHandler) {
        window.removeEventListener("pagehide", this.cloudPageHideHandler);
      }
      this.cloudPageHideHandler = () => {
        if (this.cloudMode && this.token && !this.cloudDirectRealtimeOnly && !this.options?.cloudFetchFn) {
          void this.postCloudPresenceLeave(this.token, this.sessionLeaseId, true);
        }
      };
      window.addEventListener("pagehide", this.cloudPageHideHandler);
    }
  }

  private async postCloudPresenceHeartbeat(): Promise<void> {
    if (!this.token || !this.cloudMode || this.cloudDirectRealtimeOnly || this.options?.cloudFetchFn) return;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      "Content-Type": "application/json",
    };
    if (this.sessionLeaseId) {
      headers["X-Session-Lease"] = this.sessionLeaseId;
    }
    try {
      await fetchApiWithFallback(
        "/api/presence/heartbeat",
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            serverId: this.serverId || "aethel-1",
            mapId: this.mapId || "town",
            coopRoomCode: this.cloudCoopRoomCode,
          }),
        },
        { featureLabel: "Đồng bộ trạng thái online" }
      );
    } catch {
      // Silently ignore 404/network errors on heartbeat so older backends or transient drops never kick sessions.
    }
  }

  private async postCloudPresenceLeave(
    accessToken: string,
    sessionLeaseId: string | null,
    keepalive: boolean
  ): Promise<void> {
    if (!accessToken || this.options?.cloudFetchFn) return;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    };
    if (sessionLeaseId) {
      headers["X-Session-Lease"] = sessionLeaseId;
    }
    try {
      await fetchApiWithFallback(
        "/api/presence/leave",
        {
          method: "POST",
          headers,
          body: JSON.stringify({ leaseId: sessionLeaseId ?? "" }),
          keepalive,
        },
        { featureLabel: "Rời máy chủ" }
      );
    } catch {
      // Best-effort presence cleanup on disconnect or tab close.
    }
  }

  private send(message: WsClientToServerMsg): boolean {
    if (this.status !== "connected" || this.socket?.readyState !== 1) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  private async requestSocialApi<T = GatewaySocialLists>(
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    if (!this.token) throw new Error("Hãy vào máy chủ bằng tài khoản trước khi dùng tính năng xã hội.");
    if (this.options?.cloudFetchFn) {
      return this.cloudRequest<T>(path, init);
    }
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${this.token}`);
    if (this.sessionLeaseId) headers.set("X-Session-Lease", this.sessionLeaseId);
    const response = await fetchApiWithFallback(
      path,
      {
        ...init,
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
        headers,
      },
      { featureLabel: "Tính năng xã hội" }
    );
    const payload = (await response.json().catch(() => null)) as
      | (T & { error?: string })
      | null;
    if (!response.ok || !payload) {
      throw new Error(payload?.error || `Yêu cầu xã hội thất bại (${response.status}).`);
    }
    return payload;
  }

  private isFatalGatewayError(message: string): boolean {
    const lower = message.toLowerCase();
    return (
      lower.includes("protocol") ||
      lower.includes("tạm khóa") ||
      lower.includes("khóa vĩnh viễn") ||
      lower.includes("hết hạn") ||
      lower.includes("token đăng nhập không hợp lệ") ||
      lower.includes("không tìm thấy hồ sơ") ||
      lower.includes("máy chủ hoặc bản đồ không hợp lệ") ||
      lower.includes("supabase auth")
    );
  }

  private canFallbackToCloudEdge(): boolean {
    if (this.hadWsReady || this.hasCustomWsFactory || !SUPABASE_FUNCTIONS_API_BASE) {
      return false;
    }
    const apiBase = getApiBase();
    if (apiBase && apiBase !== SUPABASE_FUNCTIONS_API_BASE) {
      return false;
    }
    const wsUrl = getCoopWsUrl();
    if (getQueryWsOverride() || EXPLICIT_WS_BASE || (wsUrl && wsUrl !== "ws://127.0.0.1:8787")) {
      return false;
    }
    return !EXPLICIT_API_BASE;
  }

  private openSocket() {
    if (!this.desired) return;
    const epoch = this.connectEpoch;
    let socket: WebSocketLike;
    try {
      socket = this.wsFactory(this.wsUrl ?? getCoopWsUrl());
    } catch {
      if (this.canFallbackToCloudEdge()) {
        void this.fallbackToCloudConnect();
        return;
      }
      this.scheduleReconnect();
      return;
    }
    if (this.socket && this.socket !== socket) {
      detachSocketHandlers(this.socket);
    }
    this.socket = socket;
    this.lastGatewayError = "";
    this.lastGatewayErrorAt = 0;
    socket.onopen = () => {
      if (this.socket !== socket || epoch !== this.connectEpoch || !this.desired) return;
      const join: WsClientToServerMsg = {
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: this.token,
        serverId: this.serverId,
        mapId: this.mapId,
        ...(this.sessionLeaseId ? { sessionLeaseId: this.sessionLeaseId } : {}),
      };
      socket.send(JSON.stringify(join));
    };
    socket.onmessage = (event) => {
      if (this.socket !== socket || epoch !== this.connectEpoch) return;
      let message: WsServerToClientMsg;
      try {
        message = JSON.parse(String(event.data)) as WsServerToClientMsg;
      } catch {
        return;
      }
      if (message.op === "gateway_ready") {
        if (message.protocolVersion !== WS_PROTOCOL_VERSION) {
          this.failConnection("Gateway protocol không tương thích.");
          return;
        }
        this.hadWsReady = true;
        this.serverId = message.server.id;
        this.mapId = message.mapId;
        this.instanceId = message.instanceId;
        this.server = message.server;
        this.hasConnectedOnce = true;
        this.retryCount = 0;
        this.retryAfterMs = 0;
        this.lastGatewayError = "";
        this.lastGatewayErrorAt = 0;
        this.resetPresenceCache();
        this.setStatus("connected", `Đã kết nối ${message.server.name}.`);
        this.callbacks.onReady(message.server, message.mapId, message.instanceId, message.players, message.messages);
        this.pendingResolve?.();
        this.pendingResolve = null;
        this.pendingReject = null;
      } else if (message.op === "gateway_map") {
        this.mapId = message.mapId;
        this.instanceId = message.instanceId;
        this.resetPresenceCache();
        if (this.server) {
          this.callbacks.onReady(this.server, message.mapId, message.instanceId, message.players, message.messages);
        }
      } else if (message.op === "gateway_presence") {
        if (message.mapId !== this.mapId || message.instanceId !== this.instanceId) return;
        this.callbacks.onPresence(message);
      } else if (message.op === "gateway_chat") {
        this.callbacks.onChat(message.message);
      } else if (message.op === "loot_awarded") {
        this.callbacks.onLootAwarded?.(message);
      } else if (message.op === "save_sync") {
        this.callbacks.onSaveSync?.(message);
      } else if (message.op === "guild_event") {
        this.callbacks.onGuildEvent?.(message.event);
      } else if (typeof message.op === "string" && message.op.startsWith("trade_")) {
        this.callbacks.onTradeMessage?.(message);
      } else if (message.op === "gateway_mail_notify") {
        this.callbacks.onMailNotify?.(message.notification);
      } else if (message.op === "gateway_kicked") {
        this.desired = false;
        this.callbacks.onKicked?.(message.reason);
        this.failConnection(message.reason);
      } else if (message.op === "session_kicked") {
        this.desired = false;
        this.callbacks.onError(message.message);
        this.failConnection(message.message);
      } else if (message.op === "gateway_error" || message.op === "error") {
        this.lastGatewayError = message.message;
        this.lastGatewayErrorAt = Date.now();
        this.callbacks.onError(message.message);
        if (this.status !== "connected") {
          if (!this.hasConnectedOnce || this.isFatalGatewayError(message.message)) {
            this.failConnection(message.message);
          } else {
            socket.close();
          }
        }
      } else if (message.op === "server_shutdown") {
        this.retryAfterMs = Math.max(0, message.retryAfterMs);
        socket.close();
      }
    };
    socket.onerror = () => {
      if (this.socket !== socket || epoch !== this.connectEpoch || !this.desired) return;
      if (this.canFallbackToCloudEdge()) {
        void this.fallbackToCloudConnect();
        return;
      }
      this.setStatus(
        "connecting",
        this.hasConnectedOnce
          ? "Mất kết nối máy chủ — đang tự động kết nối lại..."
          : "Đang đánh thức máy chủ, vui lòng chờ ~30–60 giây."
      );
    };
    socket.onclose = (event) => {
      detachSocketHandlers(socket);
      if (this.socket !== socket || epoch !== this.connectEpoch) return;
      this.socket = null;
      this.resetPresenceCache();
      if (!this.desired) return;

      const closeEv = event as { code?: unknown; reason?: unknown } | undefined;
      const closeCode = typeof closeEv?.code === "number" ? closeEv.code : 0;
      const closeReason = typeof closeEv?.reason === "string" ? closeEv.reason.trim() : "";

      if (closeCode === 4001) {
        const supersededMsg = "Phiên Gateway đã được chuyển sang kết nối mới.";
        const recentlyNotified =
          this.lastGatewayError !== "" && Date.now() - this.lastGatewayErrorAt < 2_000;
        this.desired = false;
        this.hasConnectedOnce = false;
        this.instanceId = "";
        this.server = null;
        this.retryCount = 0;
        this.retryAfterMs = 0;
        if (this.retryTimer !== null) {
          clearTimeout(this.retryTimer);
          this.retryTimer = null;
        }
        if (!recentlyNotified) {
          this.callbacks.onError(supersededMsg);
        }
        this.lastGatewayError = "";
        this.lastGatewayErrorAt = 0;
        this.setStatus("offline", supersededMsg);
        this.pendingReject?.(new Error(closeReason || supersededMsg));
        this.pendingResolve = null;
        this.pendingReject = null;
        return;
      }

      if (closeCode === 4003) {
        this.failConnection(closeReason || "Kết nối Gateway đã bị đóng bởi máy chủ.");
        return;
      }

      if (this.canFallbackToCloudEdge()) {
        void this.fallbackToCloudConnect();
        return;
      }
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect() {
    if (!this.desired || this.retryTimer !== null) return;
    const epoch = this.connectEpoch;
    if (!this.hasConnectedOnce && this.retryCount >= 12) {
      this.failConnection(
        `Không thể kết nối máy chủ (${this.wsUrl ?? getCoopWsUrl()}) sau nhiều lần thử.`
      );
      return;
    }
    const delay = Math.max(
      Math.min(30_000, 1_000 * 2 ** Math.min(this.retryCount, 5)),
      this.retryAfterMs
    ) + Math.floor(Math.random() * 1_000);
    this.retryCount += 1;
    this.retryAfterMs = 0;
    this.setStatus(
      "connecting",
      this.hasConnectedOnce
        ? "Mất kết nối máy chủ — đang tự động kết nối lại..."
        : "Đang đánh thức máy chủ, vui lòng chờ ~30–60 giây."
    );
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.desired || epoch !== this.connectEpoch) return;
      this.openSocket();
    }, delay);
  }

  private failConnection(message: string) {
    this.desired = false;
    this.hasConnectedOnce = false;
    this.instanceId = "";
    this.server = null;
    this.retryCount = 0;
    this.retryAfterMs = 0;
    this.resetPresenceCache();
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      detachSocketHandlers(socket);
    }
    this.setStatus("error", message);
    this.pendingReject?.(new Error(message));
    this.pendingResolve = null;
    this.pendingReject = null;
    try {
      socket?.close();
    } catch {
      // ignore close errors
    }
  }

  private setStatus(status: GatewayConnectionStatus, detail: string) {
    this.status = status;
    this.statusDetail = detail;
    this.callbacks.onStatus(status, detail);
  }
}
