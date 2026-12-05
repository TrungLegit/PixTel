import type { SaveDataV2 } from "../data/types";
import { assertSecureTransport, fetchApiWithFallback, requireApiBase } from "../config/api";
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
  sessionLeaseId?: string | null;
  notifySessionSuperseded?: (message: string) => void;
  fetchDirectSupabaseSave?: (
    slot?: number
  ) => Promise<{ save: SaveDataV2 | null; version: number; updatedAt: string | null } | null>;
  putDirectSupabaseSave?: (
    slot: number,
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ) => Promise<{ save: SaveDataV2 | null; version: number; updatedAt: string | null } | null>;
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

function isDirectSaveFallbackEligible(err: unknown): boolean {
  if (err instanceof AccountApiError) {
    return err.status === 403 || err.status === 404 || err.status === 500 || err.status === 502 || err.status === 503 || err.status === 504;
  }
  if (err instanceof Error) {
    const lower = err.message.toLowerCase();
    return (
      err.name === "TimeoutError" ||
      err.name === "AbortError" ||
      lower.includes("failed to fetch") ||
      lower.includes("fetch failed") ||
      lower.includes("networkerror") ||
      lower.includes("timeout")
    );
  }
  return false;
}

export class HttpCloudSaveProvider implements CloudSaveProvider {
  constructor(
    private readonly account: AccessTokenProvider,
    private readonly fetchFn?: typeof fetch
  ) {}

  async fetchSave(): Promise<CloudSaveRecord> {
    try {
      return await this.request("/api/save?slot=1");
    } catch (err) {
      if (!this.fetchFn && isDirectSaveFallbackEligible(err) && this.account.fetchDirectSupabaseSave) {
        const direct = await this.account.fetchDirectSupabaseSave(1);
        if (direct) return direct;
      }
      throw err;
    }
  }

  async putSave(
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<CloudSaveRecord> {
    try {
      return await this.request("/api/save?slot=1", {
        method: "PUT",
        body: JSON.stringify({ save, expectedVersion }),
        idempotencyKey,
      });
    } catch (err) {
      if (!this.fetchFn && isDirectSaveFallbackEligible(err) && this.account.putDirectSupabaseSave) {
        const direct = await this.account.putDirectSupabaseSave(1, save, expectedVersion, idempotencyKey);
        if (direct) return direct;
      }
      throw err;
    }
  }

  async importLocalSave(
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<CloudSaveRecord> {
    try {
      return await this.request("/api/save/import-local", {
        method: "POST",
        body: JSON.stringify({ save, expectedVersion }),
        idempotencyKey,
      });
    } catch (err) {
      if (!this.fetchFn && isDirectSaveFallbackEligible(err) && this.account.putDirectSupabaseSave) {
        const direct = await this.account.putDirectSupabaseSave(1, save, expectedVersion, idempotencyKey);
        if (direct) return direct;
      }
      throw err;
    }
  }

  private async request(
    path: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<CloudSaveRecord> {
    const token = await this.account.accessToken();
    if (!token) throw new AccountApiError(401, "Vui lòng đăng nhập để đồng bộ save.", "SESSION_INVALID");

    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (options.body) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);
    if (this.account.sessionLeaseId) headers.set("X-Session-Lease", this.account.sessionLeaseId);

    let response: Response;
    if (this.fetchFn) {
      const apiBase = requireApiBase();
      const baseHref = typeof window !== "undefined" && window.location?.href
        ? window.location.href
        : "http://127.0.0.1:5173/";
      const url = new URL(`${apiBase}${path}`, baseHref);
      assertSecureTransport(url, "Cloud save");
      response = await this.fetchFn(url, {
        method: options.method ?? "GET",
        headers,
        body: options.body,
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
    } else {
      response = await fetchApiWithFallback(
        path,
        {
          method: options.method ?? "GET",
          headers,
          body: options.body,
          cache: "no-store",
          signal: AbortSignal.timeout(30_000),
        },
        { featureLabel: "Cloud save" }
      );
    }

    const payload = (await response.json().catch(() => null)) as
      | (CloudSaveRecord & { error?: string; code?: string })
      | null;
    if (!response.ok) {
      const message =
        payload && typeof payload.error === "string"
          ? payload.error
          : `Cloud save trả về lỗi ${response.status}.`;
      if (response.status === 409 && payload?.code === "SESSION_SUPERSEDED") {
        this.account.notifySessionSuperseded?.(message);
      }
      throw new AccountApiError(response.status, message, payload?.code);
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
