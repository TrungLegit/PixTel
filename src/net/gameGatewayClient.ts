import type {
  AuthoritativeAction,
  AuthoritativeCharacterSnapshot,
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
    messages: GatewayChatMessage[],
    character?: AuthoritativeCharacterSnapshot
  ) => void;
  onCharacterSync?: (character: AuthoritativeCharacterSnapshot, reason?: string) => void;
  onPresence: (event: GatewayPresenceEvent) => void;
  onChat: (message: GatewayChatMessage) => void;
  onError: (message: string) => void;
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

export type GatewaySocialAction = "friend_add" | "friend_remove" | "block" | "unblock";

const API_BASE =
  (typeof import.meta.env === "object" ? import.meta.env.VITE_API_URL ?? "" : "").replace(/\/+$/, "");
const DEFAULT_WS_SERVER_URL =
  (typeof import.meta.env === "object" ? import.meta.env.VITE_WS_URL?.trim() : undefined) ||
  "ws://127.0.0.1:8787";
const LAST_SERVER_KEY = "pixtel_last_game_server_v1";

export class GameGatewayClient {
  status: GatewayConnectionStatus = "offline";
  statusDetail = "";
  serverId = "";
  mapId = "town";
  instanceId = "";
  isGuest = false;
  authoritativeCharacter: AuthoritativeCharacterSnapshot | null = null;

  private readonly callbacks: GatewayClientCallbacks;
  private readonly wsFactory: WebSocketFactory;
  private readonly wsUrl: string;
  private socket: WebSocketLike | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryCount = 0;
  private retryAfterMs = 0;
  private desired = false;
  private token = "";
  private guestName = "";
  private server: GameServerSummary | null = null;
  private pendingResolve: (() => void) | null = null;
  private pendingReject: ((error: Error) => void) | null = null;
  private readonly pendingActions = new Map<
    string,
    (res: {
      ok: boolean;
      message?: string;
      character?: AuthoritativeCharacterSnapshot;
      gachaOutcomes?: import("../systems/gachaSystem").GachaRollOutcome[];
    }) => void
  >();
  private readonly pendingSocial = new Map<
    string,
    (res: { ok: boolean; message: string; friends?: GatewaySocialContact[]; blocked?: GatewaySocialContact[] }) => void
  >();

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

  async connect(
    serverId: string,
    mapId: string,
    accessToken: string,
    options?: { isGuest?: boolean; guestName?: string }
  ): Promise<void> {
    this.disconnect();
    const isGuest = options?.isGuest === true;
    if (!isGuest && !accessToken) throw new Error("Cần đăng nhập trước khi vào máy chủ công cộng.");
    this.serverId = serverId;
    this.mapId = mapId;
    this.token = accessToken;
    this.isGuest = isGuest;
    this.guestName = options?.guestName?.trim() ?? "";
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

  async sendAction(
    action: AuthoritativeAction
  ): Promise<{
    ok: boolean;
    message?: string;
    character?: AuthoritativeCharacterSnapshot;
    gachaOutcomes?: import("../systems/gachaSystem").GachaRollOutcome[];
  }> {
    if (this.status !== "connected") {
      return { ok: false, message: "Chưa kết nối máy chủ." };
    }
    const requestId = crypto.randomUUID();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.pendingActions.delete(requestId)) {
          resolve({ ok: false, message: "Hết thời gian phản hồi từ máy chủ." });
        }
      }, 10_000);
      this.pendingActions.set(requestId, (res) => {
        clearTimeout(timer);
        resolve(res);
      });
      if (!this.send({ op: "gateway_action", requestId, action })) {
        clearTimeout(timer);
        this.pendingActions.delete(requestId);
        resolve({ ok: false, message: "Không gửi được yêu cầu tới máy chủ." });
      }
    });
  }

  async sendSocialCommand(
    command: "friends" | "blocked" | "friend_add" | "friend_remove" | "block" | "unblock",
    username?: string
  ): Promise<{ ok: boolean; message: string; friends?: GatewaySocialContact[]; blocked?: GatewaySocialContact[] }> {
    if (this.status !== "connected") {
      return { ok: false, message: "Cần kết nối máy chủ để dùng tính năng xã hội." };
    }
    const requestId = crypto.randomUUID();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.pendingSocial.delete(requestId)) {
          resolve({ ok: false, message: "Hết thời gian phản hồi từ máy chủ." });
        }
      }, 10_000);
      this.pendingSocial.set(requestId, (res) => {
        clearTimeout(timer);
        resolve(res);
      });
      if (!this.send({ op: "gateway_social", requestId, command, username })) {
        clearTimeout(timer);
        this.pendingSocial.delete(requestId);
        resolve({ ok: false, message: "Không gửi được lệnh xã hội." });
      }
    });
  }

  async sendReport(username: string, reason: string): Promise<{ ok: boolean; message: string }> {
    if (this.status !== "connected") {
      return { ok: false, message: "Cần kết nối máy chủ để gửi báo cáo." };
    }
    const requestId = crypto.randomUUID();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.pendingSocial.delete(requestId)) {
          resolve({ ok: false, message: "Hết thời gian phản hồi từ máy chủ." });
        }
      }, 10_000);
      this.pendingSocial.set(requestId, (res) => {
        clearTimeout(timer);
        resolve({ ok: res.ok, message: res.message });
      });
      if (!this.send({ op: "gateway_report", requestId, username, reason })) {
        clearTimeout(timer);
        this.pendingSocial.delete(requestId);
        resolve({ ok: false, message: "Không gửi được báo cáo." });
      }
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
        isGuest: this.isGuest,
        ...(this.isGuest && this.guestName ? { guestName: this.guestName } : {}),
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
        this.authoritativeCharacter = message.character ?? null;
        this.retryCount = 0;
        this.setStatus("connected", `Đã kết nối ${message.server.name}.`);
        this.callbacks.onReady(
          message.server,
          message.mapId,
          message.instanceId,
          message.players,
          message.messages,
          message.character
        );
        if (message.character) this.callbacks.onCharacterSync?.(message.character);
        this.pendingResolve?.();
        this.pendingResolve = null;
        this.pendingReject = null;
      } else if (message.op === "gateway_map") {
        this.mapId = message.mapId;
        this.instanceId = message.instanceId;
        if (message.character) {
          this.authoritativeCharacter = message.character;
          this.callbacks.onCharacterSync?.(message.character);
        }
        if (this.server) {
          this.callbacks.onReady(
            this.server,
            message.mapId,
            message.instanceId,
            message.players,
            message.messages,
            message.character
          );
        }
      } else if (message.op === "gateway_action_result") {
        if (message.character) {
          this.authoritativeCharacter = message.character;
          if (!message.ok) {
            this.callbacks.onCharacterSync?.(message.character, message.message);
          }
        }
        const cb = this.pendingActions.get(message.requestId);
        if (cb) {
          this.pendingActions.delete(message.requestId);
          cb({
            ok: message.ok,
            message: message.message,
            character: message.character,
            gachaOutcomes: message.gachaOutcomes,
          });
        }
      } else if (message.op === "gateway_social_result") {
        const cb = this.pendingSocial.get(message.requestId);
        if (cb) {
          this.pendingSocial.delete(message.requestId);
          cb({
            ok: message.ok,
            message: message.message,
            friends: message.friends,
            blocked: message.blocked,
          });
        } else {
          this.callbacks.onError(message.message);
        }
      } else if (message.op === "gateway_presence") {
        if (message.mapId !== this.mapId || message.instanceId !== this.instanceId) return;
        this.callbacks.onPresence(message);
      } else if (message.op === "gateway_chat") {
        this.callbacks.onChat(message.message);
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
