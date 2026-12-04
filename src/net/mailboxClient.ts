import { API_BASE } from "../config/api";
import type { InfusableElement, SaveDataV3, StatBonus } from "../data/types";
import type { AccessTokenProvider } from "./cloudSaveClient";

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
}

export interface ClaimMailRequestOptions {
  slot?: number;
  idempotencyKey?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Typed REST client for Player Mailbox endpoints with UUID idempotency and save sync hooks. */
export class MailboxClient {
  mails: ClientMailView[] = [];
  unreadCount = 0;
  claimableCount = 0;
  serverNow: string | null = null;

  private account: AccessTokenProvider | null;
  private readonly fetchImpl: typeof fetch;
  private readonly apiBase: string;
  private onSaveSync: MailboxSaveSyncCallback | null;

  constructor(
    account: AccessTokenProvider | null = null,
    optionsOrFetch: MailboxClientOptions | typeof fetch = {},
    apiBase = API_BASE
  ) {
    this.account = account;
    if (typeof optionsOrFetch === "function") {
      this.fetchImpl = optionsOrFetch;
      this.apiBase = apiBase.replace(/\/+$/, "");
      this.onSaveSync = null;
    } else {
      this.fetchImpl = optionsOrFetch.fetchImpl ?? ((...args) => globalThis.fetch(...args));
      this.apiBase = (optionsOrFetch.apiBase ?? apiBase).replace(/\/+$/, "");
      this.onSaveSync = optionsOrFetch.onSaveSync ?? null;
    }
  }

  get hasAccount(): boolean {
    return this.account !== null;
  }

  setAccountProvider(account: AccessTokenProvider | null) {
    this.account = account;
    if (!account) this.resetLocalState();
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

  async listMail(options?: { includeExpired?: boolean }): Promise<ListMailResponse> {
    const token = await this.requireAccessToken();
    const query = options?.includeExpired ? "?includeExpired=1" : "";
    const payload = await this.request<ListMailResponse>(`/api/mail${query}`, token);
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

  async markRead(mailId: string): Promise<ClientMailView> {
    const cleanId = mailId.trim();
    if (!cleanId) {
      throw new MailboxApiError(400, "Thiếu mã thư cần đánh dấu đã đọc.", "MAIL_INVALID_INPUT");
    }
    const token = await this.requireAccessToken();
    const raw = await this.request<ClientMailView | { mail: ClientMailView }>(
      `/api/mail/${encodeURIComponent(cleanId)}/read`,
      token,
      { method: "POST", body: JSON.stringify({}) }
    );
    const mail = isRecord(raw) && isRecord(raw.mail) ? (raw.mail as unknown as ClientMailView) : (raw as ClientMailView);
    this.upsertCachedMail(mail);
    return mail;
  }

  async claimMail(
    mailId: string,
    optionsOrKey?: string | ClaimMailRequestOptions
  ): Promise<ClaimMailResponse> {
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
    const token = await this.requireAccessToken();
    const payload = await this.request<ClaimMailResponse>(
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

  async claimAll(optionsOrKey?: string | ClaimMailRequestOptions): Promise<ClaimAllMailResponse> {
    const opts = typeof optionsOrKey === "string" ? { idempotencyKey: optionsOrKey } : (optionsOrKey ?? {});
    const idempotencyKey = opts.idempotencyKey ?? crypto.randomUUID();
    if (!UUID_REGEX.test(idempotencyKey)) {
      throw new MailboxApiError(400, "Idempotency-Key phải là UUID hợp lệ.", "MAIL_INVALID_INPUT");
    }
    const slot = opts.slot ?? 1;
    const token = await this.requireAccessToken();
    const payload = await this.request<ClaimAllMailResponse>("/api/mail/claim-all", token, {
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

  private async requireAccessToken(): Promise<string> {
    if (!this.account) {
      throw new MailboxApiError(401, "Cần đăng nhập để sử dụng Hòm Thư.", "MAIL_UNAUTHORIZED");
    }
    const token = await this.account.accessToken();
    if (!token) {
      throw new MailboxApiError(401, "Phiên đăng nhập không hợp lệ.", "MAIL_UNAUTHORIZED");
    }
    return token;
  }

  private async request<T>(
    path: string,
    token: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<T> {
    const baseHref = typeof window !== "undefined" ? window.location.href : "http://127.0.0.1";
    const url = new URL(`${this.apiBase}${path}`, baseHref);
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
}
