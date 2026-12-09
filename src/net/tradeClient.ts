import { getApiBase } from "../config/api";
import type { SaveDataV3 } from "../data/types";
import type {
  TradeAuditLogEntry,
  TradeAuthoritativeSaveSync,
  TradeOfferItemInput,
  TradeSessionSnapshot,
  TradeSideState,
} from "../systems/tradeRules";
import type { AccessTokenProvider } from "./cloudSaveClient";

export class TradeApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string
  ) {
    super(message);
    this.name = "TradeApiError";
  }
}

export interface TradeClientErrorState {
  status?: number;
  code?: string;
  message: string;
  at: number;
}

export type TradeWsClientMsg =
  | {
      op: "trade_invite";
      requestId: string;
      idempotencyKey?: string;
      partnerUserId?: string;
      partnerUsername?: string;
    }
  | {
      op: "trade_respond";
      requestId: string;
      idempotencyKey?: string;
      tradeId: string;
      accept: boolean;
    }
  | {
      op: "trade_set_offer";
      requestId: string;
      idempotencyKey?: string;
      tradeId: string;
      items: TradeOfferItemInput[];
      gold: number;
      expectedRevision?: number;
    }
  | {
      op: "trade_lock";
      requestId: string;
      idempotencyKey: string;
      tradeId: string;
      expectedRevision: number;
      locked?: boolean;
    }
  | {
      op: "trade_confirm";
      requestId: string;
      idempotencyKey: string;
      tradeId: string;
      expectedRevision: number;
    }
  | {
      op: "trade_cancel";
      requestId: string;
      idempotencyKey?: string;
      tradeId: string;
      reason?: string;
    };

export type TradeWsServerMsg =
  | {
      op: "trade_invite";
      requestId?: string;
      session: TradeSessionSnapshot;
    }
  | {
      op: "trade_state";
      requestId?: string;
      session: TradeSessionSnapshot;
    }
  | {
      op: "trade_completed";
      requestId?: string;
      session: TradeSessionSnapshot;
      saveSync?: TradeAuthoritativeSaveSync;
    }
  | {
      op: "trade_cancelled";
      requestId?: string;
      session: TradeSessionSnapshot;
      reason?: string;
      saveSync?: TradeAuthoritativeSaveSync;
    }
  | {
      op: "trade_save_sync";
      requestId?: string;
      saveSync: TradeAuthoritativeSaveSync;
    }
  | {
      op: "trade_error";
      requestId?: string;
      status?: number;
      code?: string;
      message: string;
    };

export interface TradeWsTransport {
  isConnected?: () => boolean;
  send: (message: TradeWsClientMsg) => boolean;
}

export interface TradeClientCallbacks {
  onSessionChange?: (session: TradeSessionSnapshot | null) => void;
  onInviteReceived?: (session: TradeSessionSnapshot) => void;
  onOfferRevisionChanged?: (session: TradeSessionSnapshot, prevRevision: number) => void;
  onDisconnectCountdown?: (remainingMs: number | null, session: TradeSessionSnapshot | null) => void;
  onTradeCompleted?: (session: TradeSessionSnapshot) => void;
  onTradeCancelled?: (session: TradeSessionSnapshot, reason?: string) => void;
  onError?: (error: TradeClientErrorState) => void;
  onAuthoritativeSaveSync?: (sync: TradeAuthoritativeSaveSync) => void;
}

export interface TradeClientOptions {
  account?: AccessTokenProvider | null;
  currentUserId?: string | null;
  wsTransport?: TradeWsTransport | null;
  preferWs?: boolean;
  fetchImpl?: typeof fetch;
  apiBase?: string;
  requestTimeoutMs?: number;
  countdownIntervalMs?: number;
  now?: () => number;
  callbacks?: TradeClientCallbacks;
}

interface PendingWsRequest {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const TERMINAL_STATUSES = new Set(["completed", "cancelled", "expired"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Typed client wrapper for PIXTEL realtime P2P Trade.
 * Supports WebSocket RPC/push (`handleServerMessage`) and HTTP REST endpoints,
 * tracks `TradeSessionSnapshot` & `offerRevision`, exposes 30s disconnect countdowns,
 * surfaces structured errors, and fires `onAuthoritativeSaveSync`.
 */
export class TradeClient {
  session: TradeSessionSnapshot | null = null;
  lastError: TradeClientErrorState | null = null;
  currentUserId: string | null;

  private account: AccessTokenProvider | null;
  private wsTransport: TradeWsTransport | null;
  private preferWs: boolean;
  private readonly fetchImpl: typeof fetch;
  private readonly explicitApiBase: string | null;
  private readonly requestTimeoutMs: number;
  private readonly countdownIntervalMs: number;
  private readonly now: () => number;
  private callbacks: TradeClientCallbacks;
  private readonly pendingWs = new Map<string, PendingWsRequest>();
  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: TradeClientOptions = {}) {
    this.account = options.account ?? null;
    this.currentUserId = options.currentUserId ?? null;
    this.wsTransport = options.wsTransport ?? null;
    this.preferWs = options.preferWs ?? true;
    this.fetchImpl = options.fetchImpl ?? ((...args) => globalThis.fetch(...args));
    this.explicitApiBase = options.apiBase !== undefined ? options.apiBase.replace(/\/+$/, "") : null;
    this.requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.countdownIntervalMs = options.countdownIntervalMs ?? 500;
    this.now = options.now ?? (() => Date.now());
    this.callbacks = options.callbacks ?? {};
  }

  private resolveApiBase(): string {
    return this.explicitApiBase !== null ? this.explicitApiBase : getApiBase().replace(/\/+$/, "");
  }

  setAccountProvider(account: AccessTokenProvider | null, userId?: string | null) {
    this.account = account;
    if (userId !== undefined) this.currentUserId = userId;
    if (!account && !this.wsTransport) {
      this.reset();
    }
  }

  setCurrentUserId(userId: string | null) {
    this.currentUserId = userId;
  }

  setWsTransport(transport: TradeWsTransport | null, preferWs = true) {
    this.wsTransport = transport;
    this.preferWs = preferWs;
  }

  setCallbacks(callbacks: TradeClientCallbacks) {
    this.callbacks = callbacks;
  }

  getMySide(): TradeSideState | null {
    if (!this.session || !this.currentUserId) return null;
    if (this.session.initiator.userId === this.currentUserId) return this.session.initiator;
    if (this.session.partner.userId === this.currentUserId) return this.session.partner;
    return null;
  }

  getPartnerSide(): TradeSideState | null {
    if (!this.session || !this.currentUserId) return null;
    if (this.session.initiator.userId === this.currentUserId) return this.session.partner;
    if (this.session.partner.userId === this.currentUserId) return this.session.initiator;
    return null;
  }

  getPendingInvite(): TradeSessionSnapshot | null {
    if (!this.session || this.session.status !== "pending_invite") return null;
    if (this.currentUserId && this.session.partner.userId !== this.currentUserId) return null;
    return this.session;
  }

  isPartnerDisconnected(): boolean {
    if (!this.session) return false;
    const partner = this.getPartnerSide();
    if (partner) return !partner.connected;
    return !this.session.initiator.connected || !this.session.partner.connected;
  }

  getDisconnectRemainingMs(nowMs = this.now()): number | null {
    if (!this.session || this.session.disconnectDeadlineAt === null) return null;
    if (TERMINAL_STATUSES.has(this.session.status)) return null;
    return Math.max(0, this.session.disconnectDeadlineAt - nowMs);
  }

  getDisconnectRemainingSec(nowMs = this.now()): number | null {
    const ms = this.getDisconnectRemainingMs(nowMs);
    return ms === null ? null : Math.ceil(ms / 1000);
  }

  clearError() {
    this.lastError = null;
  }

  reset() {
    this.stopCountdownTimer();
    this.rejectAllPending(new TradeApiError(499, "Đã đặt lại phiên giao dịch.", "trade_reset"));
    this.session = null;
    this.lastError = null;
    this.callbacks.onDisconnectCountdown?.(null, null);
    this.callbacks.onSessionChange?.(null);
  }

  dispose() {
    this.stopCountdownTimer();
    this.rejectAllPending(new TradeApiError(499, "TradeClient đã đóng.", "trade_disposed"));
  }

  async invite(
    partnerUserId: string,
    idempotencyKey = crypto.randomUUID()
  ): Promise<TradeSessionSnapshot> {
    if (this.canUseWs()) {
      const msg = await this.sendWsRequest<Extract<TradeWsServerMsg, { op: "trade_state" | "trade_invite" }>>({
        op: "trade_invite",
        requestId: crypto.randomUUID(),
        idempotencyKey,
        partnerUserId,
      });
      return msg.session;
    }

    const res = await this.requestHttp<{ session: TradeSessionSnapshot }>("/api/trade/invite", {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify({ partnerUserId }),
    });
    this.applySessionUpdate(res.session);
    return res.session;
  }

  async inviteByUsername(
    partnerUsername: string,
    idempotencyKey = crypto.randomUUID()
  ): Promise<TradeSessionSnapshot> {
    if (this.canUseWs()) {
      const msg = await this.sendWsRequest<Extract<TradeWsServerMsg, { op: "trade_state" | "trade_invite" }>>({
        op: "trade_invite",
        requestId: crypto.randomUUID(),
        idempotencyKey,
        partnerUsername,
      });
      return msg.session;
    }

    const res = await this.requestHttp<{ session: TradeSessionSnapshot }>("/api/trade/invite", {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify({ partnerUsername }),
    });
    this.applySessionUpdate(res.session);
    return res.session;
  }

  async respond(
    tradeId: string,
    accept: boolean,
    idempotencyKey = crypto.randomUUID()
  ): Promise<TradeSessionSnapshot> {
    if (this.canUseWs()) {
      const msg = await this.sendWsRequest<
        Extract<TradeWsServerMsg, { op: "trade_state" | "trade_cancelled" }>
      >({
        op: "trade_respond",
        requestId: crypto.randomUUID(),
        idempotencyKey,
        tradeId,
        accept,
      });
      return msg.session;
    }

    const res = await this.requestHttp<{ session: TradeSessionSnapshot }>(
      `/api/trade/${encodeURIComponent(tradeId)}/respond`,
      {
        method: "POST",
        idempotencyKey,
        body: JSON.stringify({ accept }),
      }
    );
    this.applySessionUpdate(res.session);
    return res.session;
  }

  async setOffer(
    tradeId: string,
    items: readonly TradeOfferItemInput[],
    gold: number,
    expectedRevision?: number,
    idempotencyKey = crypto.randomUUID()
  ): Promise<TradeSessionSnapshot> {
    const cleanItems = items.map((entry) => ({ uid: entry.uid, qty: entry.qty }));
    if (this.canUseWs()) {
      const msg = await this.sendWsRequest<Extract<TradeWsServerMsg, { op: "trade_state" }>>({
        op: "trade_set_offer",
        requestId: crypto.randomUUID(),
        idempotencyKey,
        tradeId,
        items: cleanItems,
        gold,
        ...(expectedRevision !== undefined ? { expectedRevision } : {}),
      });
      return msg.session;
    }

    const res = await this.requestHttp<{
      session: TradeSessionSnapshot;
      saveSync?: TradeAuthoritativeSaveSync;
    }>(`/api/trade/${encodeURIComponent(tradeId)}/offer`, {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify({
        items: cleanItems,
        gold,
        ...(expectedRevision !== undefined ? { expectedRevision } : {}),
      }),
    });
    if (res.saveSync) this.callbacks.onAuthoritativeSaveSync?.(res.saveSync);
    this.applySessionUpdate(res.session);
    return res.session;
  }

  async lockOffer(
    tradeId: string,
    expectedRevision: number,
    idempotencyKey = crypto.randomUUID(),
    locked = true
  ): Promise<TradeSessionSnapshot> {
    if (this.canUseWs()) {
      const msg = await this.sendWsRequest<Extract<TradeWsServerMsg, { op: "trade_state" }>>({
        op: "trade_lock",
        requestId: crypto.randomUUID(),
        idempotencyKey,
        tradeId,
        expectedRevision,
        locked,
      });
      return msg.session;
    }

    const res = await this.requestHttp<{
      session: TradeSessionSnapshot;
      actorSave?: SaveDataV3;
      actorVersion?: number;
      updatedAt?: string;
      saveSync?: TradeAuthoritativeSaveSync;
    }>(`/api/trade/${encodeURIComponent(tradeId)}/lock`, {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify({ expectedRevision, locked }),
    });
    if (res.saveSync) {
      this.callbacks.onAuthoritativeSaveSync?.(res.saveSync);
    } else if (res.actorSave && typeof res.actorVersion === "number") {
      this.callbacks.onAuthoritativeSaveSync?.({
        tradeId,
        save: res.actorSave,
        version: res.actorVersion,
        updatedAt: res.updatedAt,
        reason: locked ? "escrow_locked" : "escrow_refunded",
      });
    }
    this.applySessionUpdate(res.session);
    return res.session;
  }

  async unlockOffer(
    tradeId: string,
    expectedRevision: number,
    idempotencyKey = crypto.randomUUID()
  ): Promise<TradeSessionSnapshot> {
    return this.lockOffer(tradeId, expectedRevision, idempotencyKey, false);
  }

  async confirmTrade(
    tradeId: string,
    expectedRevision: number,
    idempotencyKey = crypto.randomUUID()
  ): Promise<{ settled: boolean; session: TradeSessionSnapshot }> {
    if (this.canUseWs()) {
      const msg = await this.sendWsRequest<
        Extract<TradeWsServerMsg, { op: "trade_state" | "trade_completed" }>
      >({
        op: "trade_confirm",
        requestId: crypto.randomUUID(),
        idempotencyKey,
        tradeId,
        expectedRevision,
      });
      return {
        settled: msg.op === "trade_completed" || msg.session.status === "completed",
        session: msg.session,
      };
    }

    const res = await this.requestHttp<{
      settled: boolean;
      session: TradeSessionSnapshot;
      saveSync?: TradeAuthoritativeSaveSync;
    }>(`/api/trade/${encodeURIComponent(tradeId)}/confirm`, {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify({ expectedRevision }),
    });
    if (res.saveSync) {
      this.callbacks.onAuthoritativeSaveSync?.(res.saveSync);
    }
    this.applySessionUpdate(res.session);
    return { settled: res.settled, session: res.session };
  }

  async cancelTrade(
    tradeId: string,
    reason?: string,
    idempotencyKey = crypto.randomUUID()
  ): Promise<TradeSessionSnapshot> {
    if (this.canUseWs()) {
      const msg = await this.sendWsRequest<Extract<TradeWsServerMsg, { op: "trade_cancelled" }>>({
        op: "trade_cancel",
        requestId: crypto.randomUUID(),
        idempotencyKey,
        tradeId,
        ...(reason ? { reason } : {}),
      });
      return msg.session;
    }

    const res = await this.requestHttp<{
      session: TradeSessionSnapshot;
      saveSync?: TradeAuthoritativeSaveSync;
    }>(`/api/trade/${encodeURIComponent(tradeId)}/cancel`, {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify({ reason }),
    });
    if (res.saveSync) this.callbacks.onAuthoritativeSaveSync?.(res.saveSync);
    this.applySessionUpdate(res.session);
    return res.session;
  }

  async fetchActiveTrade(): Promise<TradeSessionSnapshot | null> {
    const res = await this.requestHttp<{ session: TradeSessionSnapshot | null }>("/api/trade/active");
    if (res.session) {
      this.applySessionUpdate(res.session);
    } else if (this.session) {
      this.session = null;
      this.stopCountdownTimer();
      this.callbacks.onSessionChange?.(null);
    }
    return this.session;
  }

  async fetchHistory(limit = 30): Promise<TradeAuditLogEntry[]> {
    const res = await this.requestHttp<{ logs: TradeAuditLogEntry[] }>(
      `/api/trade/history?limit=${Math.max(1, Math.floor(limit))}`
    );
    return Array.isArray(res.logs) ? res.logs : [];
  }

  /**
   * Processes incoming WebSocket trade packets from `coopServer` / `GameGatewayClient`.
   * Returns `true` if the message belonged to trade protocol and was consumed.
   */
  handleServerMessage(raw: unknown): boolean {
    if (!isRecord(raw) || typeof raw.op !== "string") return false;
    if (!raw.op.startsWith("trade_")) return false;

    const msg = raw as TradeWsServerMsg;
    const requestId = "requestId" in msg && typeof msg.requestId === "string" ? msg.requestId : undefined;

    switch (msg.op) {
      case "trade_save_sync": {
        this.callbacks.onAuthoritativeSaveSync?.(msg.saveSync);
        this.resolvePending(requestId, msg);
        return true;
      }
      case "trade_invite": {
        this.applySessionUpdate(msg.session, { isInvitePush: true });
        this.resolvePending(requestId, msg);
        return true;
      }
      case "trade_state": {
        this.applySessionUpdate(msg.session);
        this.resolvePending(requestId, msg);
        return true;
      }
      case "trade_completed": {
        if (msg.saveSync) {
          this.callbacks.onAuthoritativeSaveSync?.(msg.saveSync);
        }
        this.applySessionUpdate(msg.session);
        this.callbacks.onTradeCompleted?.(msg.session);
        this.resolvePending(requestId, msg);
        return true;
      }
      case "trade_cancelled": {
        if (msg.saveSync) {
          this.callbacks.onAuthoritativeSaveSync?.(msg.saveSync);
        }
        this.applySessionUpdate(msg.session);
        this.callbacks.onTradeCancelled?.(msg.session, msg.reason ?? msg.session.cancelReason);
        this.resolvePending(requestId, msg);
        return true;
      }
      case "trade_error": {
        const errState: TradeClientErrorState = {
          status: msg.status,
          code: msg.code,
          message: msg.message,
          at: this.now(),
        };
        this.lastError = errState;
        this.callbacks.onError?.(errState);
        this.rejectPending(
          requestId,
          new TradeApiError(msg.status ?? 400, msg.message, msg.code)
        );
        return true;
      }
      default:
        return false;
    }
  }

  private applySessionUpdate(
    next: TradeSessionSnapshot,
    options: { isInvitePush?: boolean } = {}
  ) {
    const prev = this.session;
    const prevRevision = prev && prev.id === next.id ? prev.offerRevision : null;

    this.session = next;
    this.lastError = null;

    if (options.isInvitePush && next.status === "pending_invite") {
      this.callbacks.onInviteReceived?.(next);
    }

    if (prevRevision !== null && next.offerRevision > prevRevision) {
      this.callbacks.onOfferRevisionChanged?.(next, prevRevision);
    }

    this.syncCountdownTimer();
    this.callbacks.onSessionChange?.(next);
  }

  private syncCountdownTimer() {
    const remaining = this.getDisconnectRemainingMs();
    if (remaining === null) {
      this.stopCountdownTimer();
      this.callbacks.onDisconnectCountdown?.(null, this.session);
      return;
    }

    this.callbacks.onDisconnectCountdown?.(remaining, this.session);
    if (this.countdownTimer === null && this.countdownIntervalMs > 0) {
      this.countdownTimer = setInterval(() => {
        const ms = this.getDisconnectRemainingMs();
        this.callbacks.onDisconnectCountdown?.(ms, this.session);
        if (ms === null || ms <= 0) {
          this.stopCountdownTimer();
        }
      }, this.countdownIntervalMs);
      const maybeTimer = this.countdownTimer as unknown as { unref?: () => void };
      maybeTimer.unref?.();
    }
  }

  private stopCountdownTimer() {
    if (this.countdownTimer !== null) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private canUseWs(): boolean {
    if (!this.preferWs || !this.wsTransport) return false;
    return this.wsTransport.isConnected ? this.wsTransport.isConnected() : true;
  }

  private sendWsRequest<T>(message: TradeWsClientMsg): Promise<T> {
    if (!this.wsTransport) {
      return Promise.reject(new TradeApiError(503, "Chưa kết nối WebSocket giao dịch.", "ws_offline"));
    }
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingWs.delete(message.requestId);
        const err = new TradeApiError(408, "Hết thời gian chờ phản hồi giao dịch.", "trade_timeout");
        this.recordError(err);
        reject(err);
      }, this.requestTimeoutMs);
      const maybeTimer = timer as unknown as { unref?: () => void };
      maybeTimer.unref?.();

      this.pendingWs.set(message.requestId, {
        resolve: resolve as (v: unknown) => void,
        reject,
        timer,
      });

      const sent = this.wsTransport!.send(message);
      if (!sent) {
        clearTimeout(timer);
        this.pendingWs.delete(message.requestId);
        const err = new TradeApiError(503, "Không thể gửi yêu cầu giao dịch qua WebSocket.", "ws_send_failed");
        this.recordError(err);
        reject(err);
      }
    });
  }

  private resolvePending(requestId: string | undefined, value: unknown) {
    if (!requestId) return;
    const entry = this.pendingWs.get(requestId);
    if (!entry) return;
    this.pendingWs.delete(requestId);
    clearTimeout(entry.timer);
    entry.resolve(value);
  }

  private rejectPending(requestId: string | undefined, error: Error) {
    if (!requestId) return;
    const entry = this.pendingWs.get(requestId);
    if (!entry) return;
    this.pendingWs.delete(requestId);
    clearTimeout(entry.timer);
    entry.reject(error);
  }

  private rejectAllPending(error: Error) {
    for (const [id, entry] of this.pendingWs.entries()) {
      clearTimeout(entry.timer);
      entry.reject(error);
      this.pendingWs.delete(id);
    }
  }

  private recordError(error: TradeApiError) {
    const state: TradeClientErrorState = {
      status: error.status,
      code: error.code,
      message: error.message,
      at: this.now(),
    };
    this.lastError = state;
    this.callbacks.onError?.(state);
  }

  private async requestHttp<T>(
    path: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<T> {
    if (!this.account) {
      const err = new TradeApiError(401, "Vui lòng đăng nhập tài khoản để giao dịch.", "unauthorized");
      this.recordError(err);
      throw err;
    }
    const token = await this.account.accessToken();
    if (!token) {
      const err = new TradeApiError(401, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.", "unauthorized");
      this.recordError(err);
      throw err;
    }

    const baseHref = typeof window !== "undefined" ? window.location.href : "http://127.0.0.1";
    const url = new URL(`${this.resolveApiBase()}${path}`, baseHref);
    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (options.body) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: options.method ?? "GET",
        headers,
        body: options.body,
        cache: "no-store",
        signal: AbortSignal.timeout(this.requestTimeoutMs),
      });
    } catch (error) {
      const err = new TradeApiError(
        503,
        error instanceof Error ? error.message : "Không thể kết nối máy chủ giao dịch.",
        "network_error"
      );
      this.recordError(err);
      throw err;
    }

    const payload = (await response.json().catch(() => null)) as
      | (T & { error?: string; message?: string; code?: string })
      | null;
    if (!response.ok || !payload) {
      const message =
        payload && typeof payload.error === "string"
          ? payload.error
          : payload && typeof payload.message === "string"
            ? payload.message
            : `Dịch vụ giao dịch trả về lỗi ${response.status}.`;
      const err = new TradeApiError(response.status, message, payload?.code);
      this.recordError(err);
      throw err;
    }

    return payload;
  }
}
