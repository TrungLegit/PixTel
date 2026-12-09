import { getApiBase } from "../config/api";
import type { InfusableElement, StatBonus } from "../data/types";
import type { AccessTokenProvider } from "./cloudSaveClient";

export type AdminTokenProvider =
  | (() => Promise<string | null> | string | null)
  | { accessToken(): Promise<string | null> | string | null };

/** Structured HTTP API error returned by Gift Code endpoints. */
export class GiftCodeApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly errorCode?: string,
    readonly retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "GiftCodeApiError";
  }
}

export interface GiftCodeRewardItemDto {
  defId: string;
  qty: number;
  enhanceLevel?: number;
  infusedElement?: InfusableElement;
  bonusStats?: StatBonus;
}

export interface GiftCodeRewardsDto {
  gold?: number;
  items?: GiftCodeRewardItemDto[];
}

export interface RedeemGiftCodeRequest {
  code: string;
  slot?: number;
}

export interface RedeemGiftCodeResponse {
  ok: true;
  idempotentReplay: boolean;
  code: string;
  campaign: string;
  redemptionId: string;
  mailId: string;
  rewards: GiftCodeRewardsDto;
  remainingUses: number;
  message: string;
}

export interface GiftCodeSummaryDto {
  code: string;
  campaign: string;
  rewards: GiftCodeRewardsDto;
  maxTotalUses: number;
  usedCount: number;
  minLevel: number;
  minAccountAgeHours: number;
  startsAt: string | null;
  expiresAt: string | null;
  disabled: boolean;
  disabledAt: string | null;
  createdAt: string;
}

export interface CreateGiftCodeRequest {
  code: string;
  campaign?: string;
  rewards: GiftCodeRewardsDto;
  maxTotalUses: number;
  minLevel?: number;
  minAccountAgeHours?: number;
  startsAt?: string | null;
  expiresAt?: string | null;
  disabled?: boolean;
}

export interface BulkCreateGiftCodesRequest {
  prefix?: string;
  count: number;
  randomLength?: number;
  campaign?: string;
  rewards: GiftCodeRewardsDto;
  maxTotalUses?: number;
  minLevel?: number;
  minAccountAgeHours?: number;
  startsAt?: string | null;
  expiresAt?: string | null;
  disabled?: boolean;
}

export interface BulkCreateGiftCodesResponse {
  codes: GiftCodeSummaryDto[];
  generatedCodes: string[];
}

export interface GiftCodeRedemptionDto {
  id: string;
  code: string;
  userId: string;
  status: "redeemed" | "delivered" | "revoked";
  mailId: string | null;
  idempotencyKey: string | null;
  createdAt: string;
}

export interface GiftCodeAuditLogDto {
  id: string;
  code: string;
  userId: string | null;
  outcome: string;
  reason: string;
  ipOrKey: string;
  createdAt: string;
}

export interface GiftCodeHistoryResponse {
  redemptions: GiftCodeRedemptionDto[];
  auditLogs: GiftCodeAuditLogDto[];
  totalRedemptions: number;
  totalAuditLogs: number;
}

export interface GiftCodeListFilterDto {
  campaign?: string;
  disabled?: boolean;
  limit?: number;
  offset?: number;
}

export interface GiftCodeHistoryFilterDto {
  code?: string;
  userId?: string;
  outcome?: string;
  limit?: number;
  offset?: number;
}

function buildQueryString(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") {
      sp.set(k, String(v));
    }
  }
  const encoded = sp.toString();
  return encoded ? `?${encoded}` : "";
}

/** Typed REST client for player gift code redemption and authorized LiveOps admin operations. */
export class GiftCodeClient {
  private account: AccessTokenProvider | null;
  private adminTokenProvider: AdminTokenProvider | null;
  private readonly fetchImpl: typeof fetch;
  private readonly explicitApiBase: string | null;

  constructor(
    account: AccessTokenProvider | null = null,
    fetchImpl: typeof fetch = (...args) => globalThis.fetch(...args),
    apiBase?: string,
    adminTokenProvider: AdminTokenProvider | null = null
  ) {
    this.account = account;
    this.fetchImpl = fetchImpl;
    this.explicitApiBase = apiBase !== undefined ? apiBase.replace(/\/+$/, "") : null;
    this.adminTokenProvider = adminTokenProvider;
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

  setAdminTokenProvider(provider: AdminTokenProvider | null) {
    this.adminTokenProvider = provider;
  }

  async redeemCode(
    code: string,
    options: { slot?: number; idempotencyKey?: string } = {}
  ): Promise<RedeemGiftCodeResponse> {
    if (!this.account) {
      throw new GiftCodeApiError(401, "Cần đăng nhập để đổi mã quà tặng.");
    }
    const token = await this.account.accessToken();
    if (!token) {
      throw new GiftCodeApiError(401, "Phiên đăng nhập không hợp lệ.");
    }
    const normalized = code.trim().toUpperCase();
    const idempotencyKey = options.idempotencyKey ?? crypto.randomUUID();
    const payload: RedeemGiftCodeRequest = {
      code: normalized,
      ...(options.slot !== undefined ? { slot: options.slot } : {}),
    };
    return this.requestJson<RedeemGiftCodeResponse>("/api/giftcodes/redeem", token, {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify(payload),
    });
  }

  async createCode(input: CreateGiftCodeRequest): Promise<GiftCodeSummaryDto> {
    const token = await this.requireAdminToken();
    return this.requestJson<GiftCodeSummaryDto>("/api/internal/giftcodes", token, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  async bulkCreateCodes(input: BulkCreateGiftCodesRequest): Promise<BulkCreateGiftCodesResponse> {
    const token = await this.requireAdminToken();
    return this.requestJson<BulkCreateGiftCodesResponse>("/api/internal/giftcodes/bulk", token, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  async listCodes(filter: GiftCodeListFilterDto = {}): Promise<{ codes: GiftCodeSummaryDto[] }> {
    const token = await this.requireAdminToken();
    const qs = buildQueryString({
      campaign: filter.campaign,
      disabled: filter.disabled,
      limit: filter.limit,
      offset: filter.offset,
    });
    return this.requestJson<{ codes: GiftCodeSummaryDto[] }>(`/api/internal/giftcodes${qs}`, token);
  }

  async disableCode(code: string, disabled = true): Promise<GiftCodeSummaryDto> {
    const token = await this.requireAdminToken();
    const normalized = encodeURIComponent(code.trim().toUpperCase());
    return this.requestJson<GiftCodeSummaryDto>(
      `/api/internal/giftcodes/${normalized}/disable`,
      token,
      {
        method: "POST",
        body: JSON.stringify({ disabled }),
      }
    );
  }

  async exportCodesCsv(filter: Pick<GiftCodeListFilterDto, "campaign" | "disabled"> = {}): Promise<string> {
    const token = await this.requireAdminToken();
    const qs = buildQueryString({
      campaign: filter.campaign,
      disabled: filter.disabled,
    });
    const response = await this.executeFetch(`/api/internal/giftcodes/export.csv${qs}`, token);
    if (!response.ok) {
      await this.throwApiError(response);
    }
    return response.text();
  }

  async getRedemptionHistory(filter: GiftCodeHistoryFilterDto = {}): Promise<GiftCodeHistoryResponse> {
    const token = await this.requireAdminToken();
    const qs = buildQueryString({
      code: filter.code,
      userId: filter.userId,
      outcome: filter.outcome,
      limit: filter.limit,
      offset: filter.offset,
    });
    return this.requestJson<GiftCodeHistoryResponse>(
      `/api/internal/giftcodes/history${qs}`,
      token
    );
  }

  private async requireAdminToken(): Promise<string> {
    if (!this.adminTokenProvider) {
      throw new GiftCodeApiError(401, "Chưa cung cấp mã xác thực quản trị.");
    }
    const token =
      typeof this.adminTokenProvider === "function"
        ? await this.adminTokenProvider()
        : await this.adminTokenProvider.accessToken();
    if (!token) {
      throw new GiftCodeApiError(401, "Mã xác thực quản trị không hợp lệ.");
    }
    return token;
  }

  private async executeFetch(
    path: string,
    token: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<Response> {
    const baseHref = typeof window !== "undefined" ? window.location.href : "http://127.0.0.1";
    const url = new URL(`${this.resolveApiBase()}${path}`, baseHref);
    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (options.body) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

    return this.fetchImpl(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  }

  private async requestJson<T>(
    path: string,
    token: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<T> {
    const response = await this.executeFetch(path, token, options);
    if (!response.ok) {
      await this.throwApiError(response);
    }
    const payload = (await response.json().catch(() => null)) as T | null;
    if (!payload) {
      throw new GiftCodeApiError(502, "Phản hồi từ dịch vụ Gift Code không hợp lệ.");
    }
    return payload;
  }

  private async throwApiError(response: Response): Promise<never> {
    const rawHeader = response.headers.get("Retry-After");
    const headerRetry = rawHeader ? Number.parseInt(rawHeader, 10) : NaN;
    const payload = (await response.json().catch(() => null)) as {
      error?: string;
      message?: string;
      errorCode?: string;
      retryAfterSeconds?: number;
    } | null;

    const retryAfterSeconds =
      typeof payload?.retryAfterSeconds === "number" && Number.isFinite(payload.retryAfterSeconds)
        ? payload.retryAfterSeconds
        : Number.isFinite(headerRetry) && headerRetry > 0
          ? headerRetry
          : undefined;
    const msg =
      (typeof payload?.error === "string" && payload.error) ||
      (typeof payload?.message === "string" && payload.message) ||
      `Dịch vụ Gift Code trả về lỗi ${response.status}.`;
    throw new GiftCodeApiError(response.status, msg, payload?.errorCode, retryAfterSeconds);
  }
}
