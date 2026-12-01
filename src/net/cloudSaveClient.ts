import type { SaveDataV2 } from "../data/types";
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
}

const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export class HttpCloudSaveProvider implements CloudSaveProvider {
  constructor(private readonly account: AccessTokenProvider) {}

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
    if (!token) throw new AccountApiError(401, "Vui lòng đăng nhập để đồng bộ save.");
    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (options.body) headers.set("Content-Type", "application/json");
    if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);
    const response = await fetch(new URL(`${API_BASE}${path}`, window.location.href), {
      method: options.method ?? "GET",
      headers,
      body: options.body,
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });
    const payload = (await response.json().catch(() => null)) as
      | (CloudSaveRecord & { error?: string })
      | null;
    if (!response.ok) {
      throw new AccountApiError(
        response.status,
        payload && typeof payload.error === "string"
          ? payload.error
          : `Cloud save trả về lỗi ${response.status}.`
      );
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
