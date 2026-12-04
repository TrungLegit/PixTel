import { fetchApiWithFallback, getApiBase } from "../config/api";
import type { InfusableElement, SaveDataV3, StatBonus } from "../data/types";
import { AccountApiError } from "./accountClient";
import { newIdempotencyKey, type AccessTokenProvider } from "./cloudSaveClient";
import type {
  MailboxClaimAllResponse,
  MailboxClaimLogEntry,
  MailboxClaimResponse,
  MailboxListResponse,
  MailboxMessage,
} from "./mailboxTypes";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class MailboxApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string
  ) {
    super(message);
    this.name = "MailboxApiError";
  }
}

export interface ClientMailAttachment {
  defId: string;
  qty: number;
  enhanceLevel?: number;
  infusedElement?: InfusableElement;
  bonusStats?: StatBonus;
}

export interface ClientMailView {
  id: string;
  userId: string;
  sourceKind: string;
  sourceRef: string | null;
  title: string;
  body: string;
  attachments: {
    gold: number;
    items: ClientMailAttachment[];
  };
  claimedAttachmentIndices: number[];
  goldClaimed: boolean;
  readAt: string | null;
  claimedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  isRead: boolean;
  isExpired: boolean;
  remainingGold: number;
  remainingItems: ClientMailAttachment[];
  partialClaim: boolean;
  fullyClaimed: boolean;
  hasUnclaimedRewards: boolean;
}

export interface ListMailResponse {
  mails: ClientMailView[];
  unreadCount: number;
  claimableCount: number;
  serverNow: string;
}

export interface ClaimMailResponse {
  claimedGold: number;
  claimedItems: ClientMailAttachment[];
  remainingItems: ClientMailAttachment[];
  partialClaim: boolean;
  fullyClaimed: boolean;
  transferred: boolean;
  mail: ClientMailView;
  save: SaveDataV3;
  version: number;
}

export interface ClaimAllMailResponse {
  results: ClaimMailResponse[];
  claimedMailCount: number;
  partialMailCount: number;
  fullyClaimedMailCount: number;
  totalClaimedGold: number;
  totalClaimedItems: ClientMailAttachment[];
  remainingItemsCount: number;
  save: SaveDataV3;
  version: number;
}

export interface MailboxSaveSyncMeta {
  claimedGold: number;
  claimedItems: ClientMailAttachment[];
  remainingItems: ClientMailAttachment[];
  partialClaim: boolean;
  fullyClaimed: boolean;
  transferred: boolean;
}

export type MailboxSaveSyncCallback = (
  save: SaveDataV3,
  version: number,
  meta: MailboxSaveSyncMeta
) => void;

export interface MailboxClientOptions {
  fetchImpl?: typeof fetch;
  apiBase?: string;
  onSaveSync?: MailboxSaveSyncCallback;
  useLegacyMailboxRoutes?: boolean;
}

export interface ClaimMailRequestOptions {
  slot?: number;
  idempotencyKey?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Dual-compatible REST client supporting both:
 * - Phase A `/api/mailbox*` endpoints (`list`, `history`, `claim`, `deleteMail`, `deleteReadClaimed`, and legacy `markRead`/`claimAll`)
 * - Phase 7 `/api/mail*` endpoints (`listMail`, `claimMail`, `claimAllEligible`, `onSaveSync`, and Phase 7 `markRead`/`claimAll`)
 */
export class MailboxClient {
  mails: ClientMailView[] = [];
  unreadCount = 0;
  claimableCount = 0;
  serverNow: string | null = null;

  private account: AccessTokenProvider | null;
  private readonly fetchImpl: typeof fetch;
  private readonly explicitApiBase: string | null;
  private readonly useLegacyMailboxRoutes: boolean;
  private activeRouteMode: "legacy" | "phase7" | null = null;
  private onSaveSync: MailboxSaveSyncCallback | null;

  private readonly pendingClaimKeys = new Map<string, string>();
  private pendingClaimAllKey: string | null = null;

  constructor(
    account: AccessTokenProvider | null = null,
    optionsOrFetch?: MailboxClientOptions | typeof fetch,
    apiBaseArg?: string
  ) {
    this.account = account;
    if (typeof optionsOrFetch === "function") {
      this.fetchImpl = optionsOrFetch;
      this.explicitApiBase = typeof apiBaseArg === "string" ? apiBaseArg.replace(/\/+$/, "") : null;
      this.onSaveSync = null;
      this.useLegacyMailboxRoutes = false;
    } else if (optionsOrFetch && typeof optionsOrFetch === "object") {
      this.fetchImpl = optionsOrFetch.fetchImpl ?? ((...args) => globalThis.fetch(...args));
      const rawBase = optionsOrFetch.apiBase ?? apiBaseArg;
      this.explicitApiBase = typeof rawBase === "string" ? rawBase.replace(/\/+$/, "") : null;
      this.onSaveSync = optionsOrFetch.onSaveSync ?? null;
      this.useLegacyMailboxRoutes = optionsOrFetch.useLegacyMailboxRoutes ?? false;
    } else {
      this.fetchImpl = (...args) => globalThis.fetch(...args);
      this.explicitApiBase = typeof apiBaseArg === "string" ? apiBaseArg.replace(/\/+$/, "") : null;
      this.onSaveSync = null;
      // Legacy constructor `new MailboxClient(accountClient)` omits `optionsOrFetch` and `apiBaseArg`
      this.useLegacyMailboxRoutes = account !== null && apiBaseArg === undefined;
    }
  }

  get hasAccount(): boolean {
    return this.account !== null;
  }

  setAccountProvider(account: AccessTokenProvider | null) {
    this.account = account;
    if (!account) {
      this.resetLocalState();
      this.pendingClaimKeys.clear();
      this.pendingClaimAllKey = null;
    }
  }

  setOnSaveSync(callback: MailboxSaveSyncCallback | null) {
    this.onSaveSync = callback;
  }

  resetLocalState() {
    this.mails = [];
    this.unreadCount = 0;
    this.claimableCount = 0;
    this.serverNow = null;
  }

  // ==========================================================================
  // Phase A `/api/mailbox*` API
  // ==========================================================================

  async list(): Promise<MailboxListResponse> {
    this.activeRouteMode = "legacy";
    return this.requestLegacy<MailboxListResponse>("/api/mailbox");
  }

  async history(): Promise<MailboxClaimLogEntry[]> {
    const res = await this.requestLegacy<{ history: MailboxClaimLogEntry[] }>("/api/mailbox/history");
    return res.history ?? [];
  }

  async claim(mailId: string, attachmentIds?: string[]): Promise<MailboxClaimResponse> {
    this.activeRouteMode = "legacy";
    const keyScope = attachmentIds?.length ? `${mailId}:${attachmentIds.join(",")}` : mailId;
    const key = this.pendingClaimKeys.get(keyScope) ?? newIdempotencyKey();
    this.pendingClaimKeys.set(keyScope, key);
    try {
      const res = await this.requestLegacy<MailboxClaimResponse>(
        `/api/mailbox/${encodeURIComponent(mailId)}/claim`,
        {
          method: "POST",
          idempotencyKey: key,
          body: attachmentIds?.length ? JSON.stringify({ attachmentIds }) : undefined,
        }
      );
      this.pendingClaimKeys.delete(keyScope);
      return res;
    } catch (error) {
      if (error instanceof AccountApiError && error.status >= 400 && error.status < 500) {
        this.pendingClaimKeys.delete(keyScope);
      }
      throw error;
    }
  }

  async deleteMail(mailId: string): Promise<void> {
    await this.requestLegacy<{ deleted: boolean }>(`/api/mailbox/${encodeURIComponent(mailId)}`, {
      method: "DELETE",
    });
  }

  async deleteReadClaimed(): Promise<number> {
    const res = await this.requestLegacy<{ deletedCount: number }>("/api/mailbox/delete-read", {
      method: "POST",
    });
    return res.deletedCount ?? 0;
  }

  // ==========================================================================
  // Phase 7 `/api/mail*` API
  // ==========================================================================

  async listMail(options?: { includeExpired?: boolean }): Promise<ListMailResponse> {
    this.activeRouteMode = "phase7";
    const token = await this.requirePhase7AccessToken();
    const query = options?.includeExpired ? "?includeExpired=1" : "";
    const payload = await this.requestPhase7<ListMailResponse>(`/api/mail${query}`, token);
    const mails = Array.isArray(payload.mails) ? payload.mails : [];
    this.mails = mails;
    this.unreadCount =
      typeof payload.unreadCount === "number"
        ? payload.unreadCount
        : mails.filter((m) => !m.isExpired && !m.isRead).length;
    this.claimableCount =
      typeof payload.claimableCount === "number"
        ? payload.claimableCount
        : mails.filter((m) => !m.isExpired && m.hasUnclaimedRewards).length;
    this.serverNow = typeof payload.serverNow === "string" ? payload.serverNow : new Date().toISOString();
    return {
      mails: this.mails.slice(),
      unreadCount: this.unreadCount,
      claimableCount: this.claimableCount,
      serverNow: this.serverNow,
    };
  }

  async claimMail(
    mailId: string,
    optionsOrKey?: string | ClaimMailRequestOptions
  ): Promise<ClaimMailResponse> {
    this.activeRouteMode = "phase7";
    const cleanId = mailId.trim();
    if (!cleanId) {
      throw new MailboxApiError(400, "Thiếu mã thư cần nhận quà.", "MAIL_INVALID_INPUT");
    }
    const opts = typeof optionsOrKey === "string" ? { idempotencyKey: optionsOrKey } : (optionsOrKey ?? {});
    const idempotencyKey = opts.idempotencyKey ?? crypto.randomUUID();
    if (!UUID_REGEX.test(idempotencyKey)) {
      throw new MailboxApiError(400, "Idempotency-Key phải là UUID hợp lệ.", "MAIL_INVALID_INPUT");
    }
    const slot = opts.slot ?? 1;
    const token = await this.requirePhase7AccessToken();
    const payload = await this.requestPhase7<ClaimMailResponse>(
      `/api/mail/${encodeURIComponent(cleanId)}/claim`,
      token,
      {
        method: "POST",
        idempotencyKey,
        body: JSON.stringify({ slot }),
      }
    );

    if (payload.mail) {
      this.upsertCachedMail(payload.mail);
    }

    const transferred = payload.transferred === true || payload.claimedGold > 0 || payload.claimedItems.length > 0;
    if (transferred && payload.save && typeof payload.version === "number") {
      this.onSaveSync?.(payload.save, payload.version, {
        claimedGold: payload.claimedGold,
        claimedItems: payload.claimedItems,
        remainingItems: payload.remainingItems,
        partialClaim: payload.partialClaim,
        fullyClaimed: payload.fullyClaimed,
        transferred: true,
      });
    }

    return payload;
  }

  async claimAllEligible(optionsOrKey?: string | ClaimMailRequestOptions): Promise<ClaimAllMailResponse> {
    return this.claimAllPhase7(optionsOrKey);
  }

  // ==========================================================================
  // Dual-routed methods (`markRead`, `claimAll`)
  // ==========================================================================

  private shouldUseLegacyRoutes(): boolean {
    if (this.activeRouteMode === "legacy") return true;
    if (this.activeRouteMode === "phase7") return false;
    return this.useLegacyMailboxRoutes;
  }

  async markRead(mailId: string): Promise<MailboxMessage & ClientMailView> {
    if (this.shouldUseLegacyRoutes()) {
      const res = await this.requestLegacy<{ mail: MailboxMessage }>(
        `/api/mailbox/${encodeURIComponent(mailId)}/read`,
        { method: "POST" }
      );
      return res.mail as unknown as MailboxMessage & ClientMailView;
    }

    const cleanId = mailId.trim();
    if (!cleanId) {
      throw new MailboxApiError(400, "Thiếu mã thư cần đánh dấu đã đọc.", "MAIL_INVALID_INPUT");
    }
    const token = await this.requirePhase7AccessToken();
    const raw = await this.requestPhase7<ClientMailView | { mail: ClientMailView }>(
      `/api/mail/${encodeURIComponent(cleanId)}/read`,
      token,
      { method: "POST", body: JSON.stringify({}) }
    );
    const mail = isRecord(raw) && isRecord(raw.mail)
      ? (raw.mail as unknown as ClientMailView)
      : (raw as ClientMailView);
    this.upsertCachedMail(mail);
    return mail as unknown as MailboxMessage & ClientMailView;
  }

  async claimAll(
    optionsOrKey?: string | ClaimMailRequestOptions
  ): Promise<ClaimAllMailResponse & MailboxClaimAllResponse> {
    if (optionsOrKey === undefined && this.shouldUseLegacyRoutes()) {
      const key = this.pendingClaimAllKey ?? newIdempotencyKey();
      this.pendingClaimAllKey = key;
      try {
        const res = await this.requestLegacy<MailboxClaimAllResponse>("/api/mailbox/claim-all", {
          method: "POST",
          idempotencyKey: key,
        });
        this.pendingClaimAllKey = null;
        return res as unknown as ClaimAllMailResponse & MailboxClaimAllResponse;
      } catch (error) {
        if (error instanceof AccountApiError && error.status >= 400 && error.status < 500) {
          this.pendingClaimAllKey = null;
        }
        throw error;
      }
    }

    const phase7Res = await this.claimAllPhase7(optionsOrKey);
    return phase7Res as unknown as ClaimAllMailResponse & MailboxClaimAllResponse;
  }

  private async claimAllPhase7(
    optionsOrKey?: string | ClaimMailRequestOptions
  ): Promise<ClaimAllMailResponse> {
    const opts = typeof optionsOrKey === "string" ? { idempotencyKey: optionsOrKey } : (optionsOrKey ?? {});
    const idempotencyKey = opts.idempotencyKey ?? crypto.randomUUID();
    if (!UUID_REGEX.test(idempotencyKey)) {
      throw new MailboxApiError(400, "Idempotency-Key phải là UUID hợp lệ.", "MAIL_INVALID_INPUT");
    }
    const slot = opts.slot ?? 1;
    const token = await this.requirePhase7AccessToken();
    const payload = await this.requestPhase7<ClaimAllMailResponse>("/api/mail/claim-all", token, {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify({ slot }),
    });

    if (Array.isArray(payload.results)) {
      for (const entry of payload.results) {
        if (entry?.mail) this.upsertCachedMail(entry.mail);
      }
    }

    const anyTransferred =
      payload.totalClaimedGold > 0 ||
      payload.totalClaimedItems.length > 0 ||
      (Array.isArray(payload.results) && payload.results.some((r) => r.transferred));

    if (anyTransferred && payload.save && typeof payload.version === "number") {
      const remainingItems = Array.isArray(payload.results)
        ? payload.results.flatMap((r) => r.remainingItems ?? [])
        : [];
      this.onSaveSync?.(payload.save, payload.version, {
        claimedGold: payload.totalClaimedGold,
        claimedItems: payload.totalClaimedItems,
        remainingItems,
        partialClaim: payload.partialMailCount > 0,
        fullyClaimed: payload.remainingItemsCount === 0,
        transferred: true,
      });
    }

    return payload;
  }

  private upsertCachedMail(updated: ClientMailView) {
    const idx = this.mails.findIndex((m) => m.id === updated.id);
    if (idx >= 0) {
      this.mails[idx] = updated;
    } else {
      this.mails.unshift(updated);
    }
    this.unreadCount = this.mails.filter((m) => !m.isExpired && !m.isRead).length;
    this.claimableCount = this.mails.filter((m) => !m.isExpired && m.hasUnclaimedRewards).length;
  }

  private resolvePhase7ApiBase(): string {
    if (this.explicitApiBase !== null) return this.explicitApiBase;
    return getApiBase().replace(/\/+$/, "");
  }

  private async requirePhase7AccessToken(): Promise<string> {
    if (!this.account) {
      throw new MailboxApiError(401, "Cần đăng nhập để sử dụng Hòm Thư.", "MAIL_UNAUTHORIZED");
    }
    const token = await this.account.accessToken();
    if (!token) {
      throw new MailboxApiError(401, "Phiên đăng nhập không hợp lệ.", "MAIL_UNAUTHORIZED");
    }
    return token;
  }

  private async requestPhase7<T>(
    path: string,
    token: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<T> {
    const baseHref = typeof window !== "undefined" ? window.location.href : "http://127.0.0.1";
    const apiBase = this.resolvePhase7ApiBase();
    const url = new URL(`${apiBase}${path}`, baseHref);
    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (options.body) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

    const response = await this.fetchImpl(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });

    const payload = (await response.json().catch(() => null)) as
      | (T & { error?: string; code?: string })
      | null;
    if (!response.ok || !payload) {
      throw new MailboxApiError(
        response.status,
        payload && typeof payload.error === "string"
          ? payload.error
          : `Dịch vụ Hòm Thư trả về lỗi ${response.status}.`,
        payload && typeof payload.code === "string" ? payload.code : undefined
      );
    }
    return payload;
  }

  private async requestLegacy<T>(
    path: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<T> {
    if (!this.account) {
      throw new AccountApiError(401, "Vui lòng đăng nhập tài khoản để sử dụng Hòm Thư.");
    }
    const token = await this.account.accessToken();
    if (!token) {
      throw new AccountApiError(401, "Vui lòng đăng nhập tài khoản để sử dụng Hòm Thư.");
    }
    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (options.body) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

    const response = await fetchApiWithFallback(
      path,
      {
        method: options.method ?? "GET",
        headers,
        body: options.body,
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      },
      { featureLabel: "Hòm thư" }
    );
    const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!response.ok || !payload) {
      throw new AccountApiError(
        response.status,
        payload && typeof payload.error === "string"
          ? payload.error
          : `Hòm thư trả về lỗi ${response.status}.`
      );
    }
    return payload;
  }
}
