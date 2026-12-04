import { API_BASE } from "../config/api";
import { AccountApiError, type AccountClient } from "../net/accountClient";
import { newIdempotencyKey } from "../net/cloudSaveClient";
import type {
  AdminAuditLogEntry,
  AdminItemCatalogEntry,
  AdminItemHolder,
  AdminMeResponse,
  AdminOverviewResponse,
  AdminPlayerDetail,
  AdminPlayerSummary,
  AdminSendRewardRequest,
  AdminSendRewardResponse,
  ItemAuditLogEntry,
  ItemCatalogOverride,
  MailboxMessage,
  StaffRole,
  SystemEventRecord,
} from "../net/mailboxTypes";

export class AdminApiClient {
  constructor(private readonly account: AccountClient) {}

  async getMe(): Promise<AdminMeResponse> {
    return this.request<AdminMeResponse>("/api/admin/me");
  }

  async getOverview(): Promise<AdminOverviewResponse> {
    return this.request<AdminOverviewResponse>("/api/admin/overview");
  }

  async listPlayers(params?: {
    q?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ players: AdminPlayerSummary[]; total: number }> {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.status && params.status !== "all") qs.set("status", params.status);
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.offset) qs.set("offset", String(params.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.request(`/api/admin/players${suffix}`);
  }

  async getPlayerDetail(userId: string): Promise<AdminPlayerDetail> {
    return this.request(`/api/admin/players/${encodeURIComponent(userId)}`);
  }

  async banPlayer(userId: string, reason: string, durationHours: number | null) {
    return this.request<{ ban: unknown; kickedSessions: number }>(
      `/api/admin/players/${encodeURIComponent(userId)}/ban`,
      {
        method: "POST",
        body: JSON.stringify({ reason, durationHours }),
      }
    );
  }

  async unbanPlayer(userId: string) {
    return this.request<{ unbanned: boolean }>(
      `/api/admin/players/${encodeURIComponent(userId)}/unban`,
      { method: "POST" }
    );
  }

  async mutePlayer(userId: string, durationSeconds: number, reason: string) {
    return this.request<{ expiresAt: number }>(
      `/api/admin/players/${encodeURIComponent(userId)}/mute`,
      {
        method: "POST",
        body: JSON.stringify({ durationSeconds, reason }),
      }
    );
  }

  async setPlayerRole(userId: string, role: StaffRole) {
    return this.request<{ userId: string; role: StaffRole }>(
      `/api/admin/players/${encodeURIComponent(userId)}/role`,
      {
        method: "POST",
        body: JSON.stringify({ role }),
      }
    );
  }

  async listItems(params?: {
    q?: string;
    category?: string;
    rarity?: string;
  }): Promise<{ items: AdminItemCatalogEntry[]; total: number }> {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.category && params.category !== "all") qs.set("category", params.category);
    if (params?.rarity && params.rarity !== "all") qs.set("rarity", params.rarity);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.request(`/api/admin/items${suffix}`);
  }

  async getItemHolders(itemId: string): Promise<{
    item: AdminItemCatalogEntry;
    holders: AdminItemHolder[];
    history: ItemAuditLogEntry[];
  }> {
    return this.request(`/api/admin/items/${encodeURIComponent(itemId)}/holders`);
  }

  async updateItemOverride(
    itemId: string,
    patch: Partial<Pick<ItemCatalogOverride, "enabled" | "buyPrice" | "sellPrice" | "tradable" | "notes">>
  ): Promise<{ override: ItemCatalogOverride }> {
    return this.request(`/api/admin/items/${encodeURIComponent(itemId)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  }

  async sendRewards(payload: AdminSendRewardRequest, idempotencyKey = newIdempotencyKey()): Promise<AdminSendRewardResponse> {
    return this.request<AdminSendRewardResponse>("/api/admin/rewards/send", {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify(payload),
    });
  }

  async getRewardHistory(): Promise<{ deliveries: MailboxMessage[] }> {
    return this.request("/api/admin/rewards/history");
  }

  async getAuditLogs(params?: {
    action?: string;
    actor?: string;
    limit?: number;
  }): Promise<{ logs: AdminAuditLogEntry[] }> {
    const qs = new URLSearchParams();
    if (params?.action) qs.set("action", params.action);
    if (params?.actor) qs.set("actor", params.actor);
    if (params?.limit) qs.set("limit", String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.request(`/api/admin/audit-logs${suffix}`);
  }

  async getAnomalies(category?: string): Promise<{ events: SystemEventRecord[] }> {
    const suffix = category ? `?category=${encodeURIComponent(category)}` : "";
    return this.request(`/api/admin/monitoring/anomalies${suffix}`);
  }

  private async request<T>(
    path: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<T> {
    const token = await this.account.accessToken();
    if (!token) {
      throw new AccountApiError(401, "Vui lòng đăng nhập tài khoản quản trị.");
    }
    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (options.body) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

    const response = await fetch(new URL(`${API_BASE}${path}`, window.location.href), {
      method: options.method ?? "GET",
      headers,
      body: options.body,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!response.ok || !payload) {
      throw new AccountApiError(
        response.status,
        payload && typeof payload.error === "string"
          ? payload.error
          : `Admin API trả về lỗi ${response.status}.`
      );
    }
    return payload;
  }
}
