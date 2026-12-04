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
  onMailNotify?: (notification: import("./mailboxTypes").MailboxNotificationPayload) => void;
  onKicked?: (reason: string) => void;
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

import { getApiBase, getWsBase } from "../config/api";

export type GatewaySocialAction = "friend_add" | "friend_remove" | "block" | "unblock";

const LAST_SERVER_KEY = "pixtel_last_game_server_v1";

export class GameGatewayClient {
  status: GatewayConnectionStatus = "offline";
  statusDetail = "";
  serverId = "";
  mapId = "town";
  instanceId = "";

  private readonly callbacks: GatewayClientCallbacks;
  private readonly wsFactory: WebSocketFactory;
  private readonly wsUrl?: string;
  private socket: WebSocketLike | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryCount = 0;
  private retryAfterMs = 0;
  private desired = false;
  private hasConnectedOnce = false;
  private lastGatewayError = "";
  private lastGatewayErrorAt = 0;
  private token = "";
  private server: GameServerSummary | null = null;
  private pendingResolve: (() => void) | null = null;
  private pendingReject: ((error: Error) => void) | null = null;

  constructor(callbacks: GatewayClientCallbacks, wsFactory?: WebSocketFactory) {
    this.callbacks = callbacks;
    this.wsFactory =
      wsFactory ?? ((url) => new WebSocket(url) as unknown as WebSocketLike);
  }

  static async fetchServers(): Promise<GameServerSummary[]> {
    const url = new URL(`${getApiBase()}/api/servers`, window.location.href);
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
    this.hasConnectedOnce = false;
    this.retryCount = 0;
    this.retryAfterMs = 0;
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

  disconnect() {
    this.desired = false;
    this.hasConnectedOnce = false;
    this.retryCount = 0;
    this.retryAfterMs = 0;
    this.lastGatewayError = "";
    this.lastGatewayErrorAt = 0;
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
    const url = new URL(`${getApiBase()}${path}`, window.location.href);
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

  private openSocket() {
    if (!this.desired) return;
    let socket: WebSocketLike;
    try {
      socket = this.wsFactory(this.wsUrl ?? getWsBase());
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;
    this.lastGatewayError = "";
    this.lastGatewayErrorAt = 0;
    socket.onopen = () => {
      if (this.socket !== socket || !this.desired) return;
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
      if (this.socket && this.socket !== socket) return;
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
        this.hasConnectedOnce = true;
        this.retryCount = 0;
        this.retryAfterMs = 0;
        this.lastGatewayError = "";
        this.lastGatewayErrorAt = 0;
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
      } else if (message.op === "gateway_mail_notify") {
        this.callbacks.onMailNotify?.(message.notification);
      } else if (message.op === "gateway_kicked") {
        this.desired = false;
        this.callbacks.onKicked?.(message.reason);
        this.failConnection(message.reason);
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
      if (this.socket && this.socket !== socket) return;
      if (!this.desired) return;
      this.setStatus(
        "connecting",
        this.hasConnectedOnce
          ? "Mất kết nối máy chủ — đang tự động kết nối lại..."
          : "Đang đánh thức máy chủ, vui lòng chờ ~30–60 giây."
      );
    };
    socket.onclose = (event) => {
      if (this.socket && this.socket !== socket) return;
      if (this.socket === socket) this.socket = null;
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

      this.scheduleReconnect();
    };
  }

  private scheduleReconnect() {
    if (!this.desired || this.retryTimer !== null) return;
    if (!this.hasConnectedOnce && this.retryCount >= 12) {
      this.failConnection(
        `Không thể kết nối máy chủ (${this.wsUrl ?? getWsBase()}) sau nhiều lần thử.`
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
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    const socket = this.socket;
    this.socket = null;
    this.setStatus("error", message);
    this.pendingReject?.(new Error(message));
    this.pendingResolve = null;
    this.pendingReject = null;
    socket?.close();
  }

  private setStatus(status: GatewayConnectionStatus, detail: string) {
    this.status = status;
    this.statusDetail = detail;
    this.callbacks.onStatus(status, detail);
  }
}
