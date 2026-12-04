import { fetchApiWithFallback } from "../config/api";
import { AccountApiError } from "./accountClient";
import { newIdempotencyKey, type AccessTokenProvider } from "./cloudSaveClient";
import type {
  MailboxClaimAllResponse,
  MailboxClaimLogEntry,
  MailboxClaimResponse,
  MailboxListResponse,
  MailboxMessage,
} from "./mailboxTypes";

/**
 * Client for server-authoritative Mailbox & Reward Delivery APIs.
 * Preserves per-operation Idempotency-Key across transient network failures / reconnects
 * so retries never duplicate rewards.
 */
export class MailboxClient {
  private readonly pendingClaimKeys = new Map<string, string>();
  private pendingClaimAllKey: string | null = null;

  constructor(private readonly account: AccessTokenProvider) {}

  async list(): Promise<MailboxListResponse> {
    return this.request<MailboxListResponse>("/api/mailbox");
  }

  async history(): Promise<MailboxClaimLogEntry[]> {
    const res = await this.request<{ history: MailboxClaimLogEntry[] }>("/api/mailbox/history");
    return res.history ?? [];
  }

  async markRead(mailId: string): Promise<MailboxMessage> {
    const res = await this.request<{ mail: MailboxMessage }>(
      `/api/mailbox/${encodeURIComponent(mailId)}/read`,
      { method: "POST" }
    );
    return res.mail;
  }

  async claim(mailId: string, attachmentIds?: string[]): Promise<MailboxClaimResponse> {
    const keyScope = attachmentIds?.length ? `${mailId}:${attachmentIds.join(",")}` : mailId;
    const key = this.pendingClaimKeys.get(keyScope) ?? newIdempotencyKey();
    this.pendingClaimKeys.set(keyScope, key);
    try {
      const res = await this.request<MailboxClaimResponse>(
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
      // Clear key on deterministic 4xx client/business errors; keep key on 5xx/network errors for safe retry!
      if (error instanceof AccountApiError && error.status >= 400 && error.status < 500) {
        this.pendingClaimKeys.delete(keyScope);
      }
      throw error;
    }
  }

  async claimAll(): Promise<MailboxClaimAllResponse> {
    const key = this.pendingClaimAllKey ?? newIdempotencyKey();
    this.pendingClaimAllKey = key;
    try {
      const res = await this.request<MailboxClaimAllResponse>("/api/mailbox/claim-all", {
        method: "POST",
        idempotencyKey: key,
      });
      this.pendingClaimAllKey = null;
      return res;
    } catch (error) {
      if (error instanceof AccountApiError && error.status >= 400 && error.status < 500) {
        this.pendingClaimAllKey = null;
      }
      throw error;
    }
  }

  async deleteMail(mailId: string): Promise<void> {
    await this.request<{ deleted: boolean }>(`/api/mailbox/${encodeURIComponent(mailId)}`, {
      method: "DELETE",
    });
  }

  async deleteReadClaimed(): Promise<number> {
    const res = await this.request<{ deletedCount: number }>("/api/mailbox/delete-read", {
      method: "POST",
    });
    return res.deletedCount ?? 0;
  }

  private async request<T>(
    path: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<T> {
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
