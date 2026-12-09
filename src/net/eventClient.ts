import { getApiBase } from "../config/api";
import type {
  ActiveEventView,
  AdminEventRecord,
  EventAuditLogEntry,
  EventClaimResponse,
  EventShopBuyResponse,
  GameEventDefinition,
} from "../data/eventDefinitions";
import type { AccessTokenProvider } from "./cloudSaveClient";

export class EventApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "EventApiError";
  }
}

export interface ActiveEventsResponse {
  events: ActiveEventView[];
}

export interface EventShopBuyRequest {
  quantity?: number;
}

export class EventClient {
  private account: AccessTokenProvider | null;
  private readonly fetchImpl: typeof fetch;
  private readonly explicitApiBase: string | null;
  private readonly onRewardSync?: (payload: EventClaimResponse | EventShopBuyResponse) => void;

  constructor(
    account: AccessTokenProvider | null = null,
    fetchImpl: typeof fetch = (...args) => globalThis.fetch(...args),
    apiBase?: string,
    onRewardSync?: (payload: EventClaimResponse | EventShopBuyResponse) => void
  ) {
    this.account = account;
    this.fetchImpl = fetchImpl;
    this.explicitApiBase = apiBase !== undefined ? apiBase.replace(/\/+$/, "") : null;
    this.onRewardSync = onRewardSync;
  }

  private resolveApiBase(): string {
    return this.explicitApiBase !== null ? this.explicitApiBase : getApiBase().replace(/\/+$/, "");
  }

  get hasAccount(): boolean {
    return this.account !== null;
  }

  setAccountProvider(account: AccessTokenProvider | null) {
    this.account = account;
  }

  async getActiveEvents(): Promise<ActiveEventView[]> {
    const token = await this.requirePlayerToken();
    const payload = await this.request<ActiveEventsResponse | ActiveEventView[]>(
      "/api/events/active",
      token
    );
    return Array.isArray(payload) ? payload : Array.isArray(payload.events) ? payload.events : [];
  }

  async claimTask(
    eventId: string,
    taskId: string,
    idempotencyKey = crypto.randomUUID()
  ): Promise<EventClaimResponse> {
    const token = await this.requirePlayerToken();
    const path = `/api/events/${encodeURIComponent(eventId)}/tasks/${encodeURIComponent(taskId)}/claim`;
    const result = await this.request<EventClaimResponse>(path, token, {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify({}),
    });
    this.onRewardSync?.(result);
    return result;
  }

  async claimMilestone(
    eventId: string,
    milestoneId: string,
    idempotencyKey = crypto.randomUUID()
  ): Promise<EventClaimResponse> {
    const token = await this.requirePlayerToken();
    const path = `/api/events/${encodeURIComponent(eventId)}/milestones/${encodeURIComponent(milestoneId)}/claim`;
    const result = await this.request<EventClaimResponse>(path, token, {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify({}),
    });
    this.onRewardSync?.(result);
    return result;
  }

  async buyShopOffer(
    eventId: string,
    offerId: string,
    quantity = 1,
    idempotencyKey = crypto.randomUUID()
  ): Promise<EventShopBuyResponse> {
    const token = await this.requirePlayerToken();
    const path = `/api/events/${encodeURIComponent(eventId)}/shop/${encodeURIComponent(offerId)}/buy`;
    const body: EventShopBuyRequest = { quantity };
    const result = await this.request<EventShopBuyResponse>(path, token, {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify(body),
    });
    this.onRewardSync?.(result);
    return result;
  }

  // === ADMIN ENDPOINTS (Bearer MAINTENANCE_TOKEN) ===

  async listAllEventsAdmin(adminToken: string): Promise<AdminEventRecord[]> {
    const payload = await this.request<{ events: AdminEventRecord[] } | AdminEventRecord[]>(
      "/api/internal/events",
      adminToken
    );
    return Array.isArray(payload) ? payload : Array.isArray(payload.events) ? payload.events : [];
  }

  async upsertEventAdmin(
    adminToken: string,
    eventJson: GameEventDefinition | Record<string, unknown> | string
  ): Promise<GameEventDefinition> {
    const rawBody = typeof eventJson === "string" ? eventJson : JSON.stringify(eventJson);
    const payload = await this.request<{ event: GameEventDefinition } | GameEventDefinition>(
      "/api/internal/events",
      adminToken,
      {
        method: "POST",
        body: rawBody,
      }
    );
    return "event" in payload ? payload.event : payload;
  }

  async toggleEventAdmin(
    adminToken: string,
    eventId: string,
    enabled: boolean
  ): Promise<GameEventDefinition> {
    const path = `/api/internal/events/${encodeURIComponent(eventId)}/toggle`;
    const payload = await this.request<{ event: GameEventDefinition } | GameEventDefinition>(
      path,
      adminToken,
      {
        method: "POST",
        body: JSON.stringify({ enabled }),
      }
    );
    return "event" in payload ? payload.event : payload;
  }

  async getEventLogsAdmin(
    adminToken: string,
    eventId?: string,
    limit = 100
  ): Promise<EventAuditLogEntry[]> {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (eventId) qs.set("eventId", eventId);
    const payload = await this.request<{ logs: EventAuditLogEntry[] } | EventAuditLogEntry[]>(
      `/api/internal/events/logs?${qs.toString()}`,
      adminToken
    );
    return Array.isArray(payload) ? payload : Array.isArray(payload.logs) ? payload.logs : [];
  }

  private async requirePlayerToken(): Promise<string> {
    if (!this.account) {
      throw new EventApiError(401, "Cần đăng nhập để tham gia sự kiện.");
    }
    const token = await this.account.accessToken();
    if (!token) {
      throw new EventApiError(401, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
    }
    return token;
  }

  private async request<T>(
    path: string,
    token: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<T> {
    const baseHref = typeof window !== "undefined" ? window.location.href : "http://127.0.0.1";
    const url = new URL(`${this.resolveApiBase()}${path}`, baseHref);
    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (options.body !== undefined) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

    const response = await this.fetchImpl(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!response.ok || !payload) {
      throw new EventApiError(
        response.status,
        payload && typeof payload.error === "string"
          ? payload.error
          : `Dịch vụ sự kiện trả về lỗi ${response.status}.`
      );
    }
    return payload;
  }
}
