import type {
  GameServerSummary,
  GatewayChatChannel,
  GatewayChatMessage,
  PlayerNetSnapshot,
  WsClientToServerMsg,
  WsServerToClientMsg,
} from "./protocol";
import { WS_PROTOCOL_VERSION } from "./protocol";
import type { WebSocketFactory, WebSocketLike } from "./coopClient";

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
  onLootAwarded?: (award: Extract<WsServerToClientMsg, { op: "loot_awarded" }>) => void;
  onTradeMessage?: (message: WsServerToClientMsg) => void;
  onSaveSync?: (sync: Extract<WsServerToClientMsg, { op: "save_sync" }>) => void;
  onGuildEvent?: (event: Extract<WsServerToClientMsg, { op: "guild_event" }>["event"]) => void;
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

import { API_BASE, WS_BASE } from "../config/api";

export type GatewaySocialAction = "friend_add" | "friend_remove" | "block" | "unblock";

const DEFAULT_WS_SERVER_URL = WS_BASE;
const LAST_SERVER_KEY = "pixtel_last_game_server_v1";

export class GameGatewayClient {
  status: GatewayConnectionStatus = "offline";
  statusDetail = "";
  serverId = "";
  mapId = "town";
  instanceId = "";

  private readonly callbacks: GatewayClientCallbacks;
  private readonly wsFactory: WebSocketFactory;
  private readonly wsUrl: string;
  private socket: WebSocketLike | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryCount = 0;
  private retryAfterMs = 0;
  private desired = false;
  private token = "";
  private server: GameServerSummary | null = null;
  private pendingResolve: (() => void) | null = null;
  private pendingReject: ((error: Error) => void) | null = null;

  constructor(callbacks: GatewayClientCallbacks, wsFactory?: WebSocketFactory) {
    this.callbacks = callbacks;
    this.wsFactory =
      wsFactory ?? ((url) => new WebSocket(url) as unknown as WebSocketLike);
    this.wsUrl = DEFAULT_WS_SERVER_URL;
  }

  static async fetchServers(): Promise<GameServerSummary[]> {
    const url = new URL(`${API_BASE}/api/servers`, window.location.href);
    if (url.protocol !== "https:" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      throw new Error("Danh sách máy chủ yêu cầu HTTPS.");
    }
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    const payload = (await response.json().catch(() => null)) as
      | { servers?: GameServerSummary[]; error?: string }
      | null;
    if (!response.ok || !Array.isArray(payload?.servers)) {
      throw new Error(payload?.error || `Không tải được danh sách máy chủ (${response.status}).`);
    }
    return payload.servers;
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
    return this.requestSocialApi("/api/social", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, username }),
    });
  }

  async reportPlayer(username: string, reason: string): Promise<void> {
    await this.requestSocialApi("/api/chat/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, reason }),
    });
  }

  async connect(serverId: string, mapId: string, accessToken: string): Promise<void> {
    this.disconnect();
    if (!accessToken) throw new Error("Cần đăng nhập trước khi vào máy chủ công cộng.");
    this.serverId = serverId;
    this.mapId = mapId;
    this.token = accessToken;
    this.desired = true;
    try {
      localStorage.setItem(LAST_SERVER_KEY, serverId);
    } catch {
      // The server choice remains available for this session.
    }
    this.setStatus("connecting", "Đang kết nối máy chủ...");
    await new Promise<void>((resolve, reject) => {
      this.pendingResolve = resolve;
      this.pendingReject = reject;
      this.openSocket();
    });
  }

  sendPresence(player: PlayerNetSnapshot, mapId = this.mapId) {
    if (mapId !== this.mapId) {
      this.mapId = mapId;
      this.send({ op: "gateway_select_map", mapId });
    }
    this.send({ op: "gateway_presence", player, mapId });
  }

  selectMap(mapId: string) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(mapId)) return;
    this.mapId = mapId;
    this.send({ op: "gateway_select_map", mapId });
  }

  sendChat(channel: GatewayChatChannel, text: string, recipientName?: string): boolean {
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

  disconnect() {
    this.desired = false;
    this.token = "";
    this.instanceId = "";
    this.server = null;
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const socket = this.socket;
    this.socket = null;
    if (socket) socket.close();
    this.setStatus("offline", "Đã rời máy chủ.");
    this.pendingReject?.(new Error("Đã hủy kết nối máy chủ."));
    this.pendingResolve = null;
    this.pendingReject = null;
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
    const url = new URL(`${API_BASE}${path}`, window.location.href);
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${this.token}`,
        ...init.headers,
      },
    });
    const payload = (await response.json().catch(() => null)) as
      | (T & { error?: string })
      | null;
    if (!response.ok || !payload) {
      throw new Error(payload?.error || `Yêu cầu xã hội thất bại (${response.status}).`);
    }
    return payload;
  }

  private openSocket() {
    if (!this.desired) return;
    let socket: WebSocketLike;
    try {
      socket = this.wsFactory(this.wsUrl);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      const join: WsClientToServerMsg = {
        op: "gateway_join",
        protocolVersion: WS_PROTOCOL_VERSION,
        accessToken: this.token,
        serverId: this.serverId,
        mapId: this.mapId,
      };
      socket.send(JSON.stringify(join));
    };
    socket.onmessage = (event) => {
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
        this.serverId = message.server.id;
        this.mapId = message.mapId;
        this.instanceId = message.instanceId;
        this.server = message.server;
        this.retryCount = 0;
        this.setStatus("connected", `Đã kết nối ${message.server.name}.`);
        this.callbacks.onReady(message.server, message.mapId, message.instanceId, message.players, message.messages);
        this.pendingResolve?.();
        this.pendingResolve = null;
        this.pendingReject = null;
      } else if (message.op === "gateway_map") {
        this.mapId = message.mapId;
        this.instanceId = message.instanceId;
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
      } else if (message.op === "gateway_error" || message.op === "error") {
        this.callbacks.onError(message.message);
        if (this.status !== "connected") this.failConnection(message.message);
      } else if (message.op === "server_shutdown") {
        this.retryAfterMs = Math.max(0, message.retryAfterMs);
        socket.close();
      }
    };
    socket.onerror = () => {
      this.setStatus("connecting", "Đang đánh thức máy chủ, vui lòng chờ ~30–60 giây.");
    };
    socket.onclose = () => {
      if (this.socket === socket) this.socket = null;
      if (this.desired) this.scheduleReconnect();
    };
  }

  private scheduleReconnect() {
    if (!this.desired || this.retryTimer !== null) return;
    if (this.retryCount >= 12) {
      this.failConnection(`Không thể kết nối máy chủ (${this.wsUrl}) sau nhiều lần thử.`);
      return;
    }
    const delay = Math.max(
      Math.min(30_000, 1_000 * 2 ** Math.min(this.retryCount, 5)),
      this.retryAfterMs
    ) + Math.floor(Math.random() * 1_000);
    this.retryCount += 1;
    this.retryAfterMs = 0;
    this.setStatus("connecting", "Đang đánh thức máy chủ, vui lòng chờ ~30–60 giây.");
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.openSocket();
    }, delay);
  }

  private failConnection(message: string) {
    this.desired = false;
    this.setStatus("error", message);
    this.pendingReject?.(new Error(message));
    this.pendingResolve = null;
    this.pendingReject = null;
    this.socket?.close();
    this.socket = null;
  }

  private setStatus(status: GatewayConnectionStatus, detail: string) {
    this.status = status;
    this.statusDetail = detail;
    this.callbacks.onStatus(status, detail);
  }
}
