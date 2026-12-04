import type { SaveDataV2 } from "../data/types";
import { assertSecureTransport, requireApiBase } from "../config/api";
import { AccountApiError } from "./accountClient";

export interface CloudSaveRecord {
  save: SaveDataV2 | null;
  version: number;
  updatedAt: string | null;
}

export interface CloudSaveProvider {
  fetchSave(): Promise<CloudSaveRecord>;
  putSave(save: SaveDataV2, expectedVersion: number, idempotencyKey: string): Promise<CloudSaveRecord>;
  importLocalSave(
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<CloudSaveRecord>;
}

export interface AccessTokenProvider {
  accessToken(): Promise<string | null>;
  readonly sessionLeaseId?: string | null;
  notifySessionSuperseded?(message: string): void;
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export class HttpCloudSaveProvider implements CloudSaveProvider {
  constructor(
    private readonly account: AccessTokenProvider,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly timeoutMs = 15_000
  ) {}

  fetchSave(): Promise<CloudSaveRecord> {
    return this.request("/api/save?slot=1");
  }

  putSave(
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<CloudSaveRecord> {
    return this.request("/api/save?slot=1", {
      method: "PUT",
      body: JSON.stringify({ save, expectedVersion }),
      idempotencyKey,
    });
  }

  importLocalSave(
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<CloudSaveRecord> {
    return this.request("/api/save/import-local", {
      method: "POST",
      body: JSON.stringify({ save, expectedVersion }),
      idempotencyKey,
    });
  }

  private async request(
    path: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<CloudSaveRecord> {
    const token = await this.account.accessToken();
    if (!token) throw new AccountApiError(401, "Vui lòng đăng nhập để đồng bộ save.", "SESSION_INVALID");
    const apiBase = requireApiBase();
    const baseHref = typeof window !== "undefined" && window.location?.href
      ? window.location.href
      : "http://127.0.0.1:5173/";
    const targetUrl = new URL(`${apiBase}${path}`, baseHref);
    assertSecureTransport(targetUrl, "Đồng bộ cloud save");

    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (this.account.sessionLeaseId) headers.set("X-Session-Lease", this.account.sessionLeaseId);
    if (options.body) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

    const response = await this.fetchFn(targetUrl, {
      method: options.method ?? "GET",
      headers,
      body: options.body,
      cache: "no-store",
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const payload = (await response.json().catch(() => null)) as
      | (CloudSaveRecord & { error?: string; code?: string })
      | null;
    if (!response.ok) {
      const error = new AccountApiError(
        response.status,
        payload && typeof payload.error === "string"
          ? payload.error
          : `Cloud save trả về lỗi ${response.status}.`,
        payload?.code
      );
      if (response.status === 409 && payload?.code === "SESSION_SUPERSEDED") {
        this.account.notifySessionSuperseded?.(error.message);
      }
      throw error;
    }
    if (
      !payload ||
      !Number.isInteger(payload.version) ||
      (payload.save !== null && typeof payload.save !== "object")
    ) {
      throw new Error("Cloud save trả về dữ liệu không hợp lệ.");
    }
    return payload;
  }
}
