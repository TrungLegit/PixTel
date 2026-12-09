import { getApiBase } from "../config/api";
import type { ClassId, LootSourceKind, MapId, RolledDrop } from "../data/types";
import type { AccessTokenProvider } from "./cloudSaveClient";

export class LootApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "LootApiError";
  }
}

export interface LootPityStateResponse {
  pityCounters: Record<string, number>;
  totalRolls: number;
  updatedAt: string;
}

export interface ServerLootRollRequest {
  slot?: number;
  mapId: MapId;
  sourceKind: LootSourceKind;
  sourceId: string;
  playerLevel: number;
  luck?: number;
  classId?: ClassId;
  alreadyCleared?: boolean;
  restoredBiome?: boolean;
}

export interface ServerLootRollResponse {
  rollId: string;
  mapId: MapId;
  sourceKind: LootSourceKind;
  sourceId: string;
  drops: RolledDrop[];
  goldBonus: number;
  pityCounters: Record<string, number>;
  totalRolls: number;
  updatedAt: string;
  serverAuthoritative: true;
}

function sanitizePityCounters(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === "string" && typeof v === "number" && Number.isFinite(v) && v >= 0) {
      out[k] = Math.floor(v);
    }
  }
  return out;
}

export class LootClient {
  pityCounters: Record<string, number> = {};
  totalRolls = 0;
  updatedAt: string | null = null;

  private account: AccessTokenProvider | null;
  private readonly fetchImpl: typeof fetch;
  private readonly explicitApiBase: string | null;

  constructor(
    account: AccessTokenProvider | null = null,
    fetchImpl: typeof fetch = (...args) => globalThis.fetch(...args),
    apiBase?: string
  ) {
    this.account = account;
    this.fetchImpl = fetchImpl;
    this.explicitApiBase = apiBase !== undefined ? apiBase.replace(/\/+$/, "") : null;
  }

  private resolveApiBase(): string {
    return this.explicitApiBase !== null ? this.explicitApiBase : getApiBase().replace(/\/+$/, "");
  }

  get hasAccount(): boolean {
    return this.account !== null;
  }

  setAccountProvider(account: AccessTokenProvider | null) {
    this.account = account;
    if (!account) this.resetLocalState();
  }

  resetLocalState() {
    this.pityCounters = {};
    this.totalRolls = 0;
    this.updatedAt = null;
  }

  applyServerPity(
    pityCounters: Record<string, number>,
    totalRolls?: number,
    updatedAt?: string | null
  ) {
    this.pityCounters = sanitizePityCounters(pityCounters);
    if (typeof totalRolls === "number" && Number.isFinite(totalRolls) && totalRolls >= 0) {
      this.totalRolls = Math.floor(totalRolls);
    }
    if (typeof updatedAt === "string") {
      this.updatedAt = updatedAt;
    }
  }

  async syncPity(slot = 1): Promise<LootPityStateResponse | null> {
    if (!this.account) return null;
    const token = await this.account.accessToken();
    if (!token) return null;
    const payload = await this.request<LootPityStateResponse>(`/api/loot/pity?slot=${slot}`, token);
    this.applyServerPity(payload.pityCounters, payload.totalRolls, payload.updatedAt);
    return {
      pityCounters: { ...this.pityCounters },
      totalRolls: this.totalRolls,
      updatedAt: this.updatedAt ?? payload.updatedAt,
    };
  }

  async rollLoot(
    req: ServerLootRollRequest,
    idempotencyKey = crypto.randomUUID()
  ): Promise<ServerLootRollResponse> {
    if (!this.account) {
      throw new LootApiError(401, "Cần đăng nhập để nhận loot từ máy chủ.");
    }
    const token = await this.account.accessToken();
    if (!token) {
      throw new LootApiError(401, "Phiên đăng nhập không hợp lệ.");
    }
    const payload = await this.request<ServerLootRollResponse>("/api/loot/roll", token, {
      method: "POST",
      idempotencyKey,
      body: JSON.stringify(req),
    });
    this.applyServerPity(payload.pityCounters, payload.totalRolls, payload.updatedAt);
    return {
      ...payload,
      pityCounters: { ...this.pityCounters },
    };
  }

  private async request<T>(
    path: string,
    token: string,
    options: { method?: string; body?: string; idempotencyKey?: string } = {}
  ): Promise<T> {
    const baseHref = typeof window !== "undefined" ? window.location.href : "http://127.0.0.1";
    const url = new URL(`${this.resolveApiBase()}${path}`, baseHref);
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
    const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!response.ok || !payload) {
      throw new LootApiError(
        response.status,
        payload && typeof payload.error === "string"
          ? payload.error
          : `Dịch vụ loot trả về lỗi ${response.status}.`
      );
    }
    return payload;
  }
}
