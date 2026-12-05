import { assertSecureTransport } from "../config/api";
import { VI } from "../i18n/vi";
import { SessionStore } from "../systems/sessionStore";
import {
  AuthError,
  type AuthApi,
  type AuthErrorCode,
  type AuthSession,
  type CharacterProfile,
  type CreateCharacterPayload,
  type NameCheckResult,
  type ServerInfo,
} from "./authApi";

const VALID_AUTH_ERROR_CODES = new Set<AuthErrorCode>([
  "INVALID_EMAIL",
  "INVALID_USERNAME",
  "USERNAME_BANNED",
  "WEAK_PASSWORD",
  "INVALID_CREDENTIALS",
  "EMAIL_TAKEN",
  "USERNAME_TAKEN",
  "RATE_LIMITED",
  "ACCOUNT_LOCKED",
  "UNAUTHORIZED",
  "SESSION_EXPIRED",
  "NOT_GUEST",
  "CHARACTER_EXISTS",
  "NAME_TAKEN",
  "INVALID_NAME",
  "MISSING_RENAME_TICKET",
  "SAVE_TAMPERED",
  "NETWORK_ERROR",
]);

export interface RemoteAuthApiOptions {
  baseUrl: string;
  serverId: string;
  sessionStore: SessionStore;
  fetchFn?: typeof fetch;
  onTicketConsumed?: (ticketItemId: string) => void;
}

interface ErrorResponsePayload {
  error?: string;
  code?: string;
  vars?: Record<string, string | number>;
  retryAfterSec?: number;
}

export class RemoteAuthApi implements AuthApi {
  readonly serverId: string;
  readonly kind = "online" as const;

  private readonly baseUrl: string;
  private readonly sessionStore: SessionStore;
  private readonly fetchFn: typeof fetch;
  private readonly onTicketConsumed?: (ticketItemId: string) => void;

  constructor(opts: RemoteAuthApiOptions) {
    this.baseUrl = opts.baseUrl.trim().replace(/\/+$/, "");
    this.serverId = opts.serverId;
    this.sessionStore = opts.sessionStore;
    this.fetchFn = opts.fetchFn ?? fetch.bind(globalThis);
    this.onTicketConsumed = opts.onTicketConsumed;
  }

  private getEndpoint(path: string): string {
    let parsed: URL;
    try {
      parsed = new URL(`${this.baseUrl}${path}`);
    } catch {
      throw new AuthError("NETWORK_ERROR");
    }
    try {
      assertSecureTransport(parsed, "Tài khoản trực tuyến");
    } catch (err) {
      const msg = err instanceof Error ? err.message : VI.errors.NETWORK_ERROR;
      throw new AuthError("NETWORK_ERROR", msg);
    }
    return parsed.toString();
  }

  private async requestJson<T>(
    path: string,
    options: {
      method?: "GET" | "POST";
      body?: unknown;
      token?: string;
      signal?: AbortSignal;
    } = {}
  ): Promise<T> {
    const endpoint = this.getEndpoint(path);
    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    if (options.token) {
      headers["Authorization"] = `Bearer ${options.token}`;
    }

    let res: Response;
    try {
      res = await this.fetchFn(endpoint, {
        method: options.method ?? "GET",
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: options.signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw err;
      }
      throw new AuthError("NETWORK_ERROR");
    }

    const payload = (await res.json().catch(() => null)) as (T & ErrorResponsePayload) | null;
    if (!res.ok) {
      const rawCode = payload?.code;
      let code: AuthErrorCode =
        typeof rawCode === "string" && VALID_AUTH_ERROR_CODES.has(rawCode as AuthErrorCode)
          ? (rawCode as AuthErrorCode)
          : res.status === 429
            ? "RATE_LIMITED"
            : res.status === 401
              ? "UNAUTHORIZED"
              : "NETWORK_ERROR";

      const retryHeader = Number(res.headers.get("Retry-After"));
      const retryAfterSec =
        typeof payload?.retryAfterSec === "number"
          ? payload.retryAfterSec
          : Number.isFinite(retryHeader) && retryHeader > 0
            ? retryHeader
            : undefined;

      throw new AuthError(code, payload?.error, payload?.vars, retryAfterSec);
    }

    return (payload ?? {}) as T;
  }

  private async authedRequestJson<T>(
    path: string,
    options: { method?: "GET" | "POST"; body?: unknown; signal?: AbortSignal } = {}
  ): Promise<T> {
    const session = this.sessionStore.getSession();
    if (!session?.token) {
      throw new AuthError("UNAUTHORIZED");
    }
    try {
      return await this.requestJson<T>(path, { ...options, token: session.token });
    } catch (err) {
      if (
        err instanceof AuthError &&
        (err.code === "UNAUTHORIZED" || err.code === "SESSION_EXPIRED") &&
        session.refreshToken
      ) {
        const refreshed = await this.refresh();
        return await this.requestJson<T>(path, { ...options, token: refreshed.token });
      }
      throw err;
    }
  }

  async register(email: string, username: string, password: string): Promise<AuthSession> {
    const res = await this.requestJson<{ session: AuthSession }>("/api/v1/auth/register", {
      method: "POST",
      body: { email, username, password, serverId: this.serverId },
    });
    return res.session;
  }

  async login(identifier: string, password: string): Promise<AuthSession> {
    const res = await this.requestJson<{ session: AuthSession }>("/api/v1/auth/login", {
      method: "POST",
      body: { identifier, password, serverId: this.serverId },
    });
    return res.session;
  }

  async guestLogin(deviceId: string): Promise<AuthSession> {
    const res = await this.requestJson<{ session: AuthSession }>("/api/v1/auth/guest", {
      method: "POST",
      body: { deviceId, serverId: this.serverId },
    });
    return res.session;
  }

  async linkEmail(email: string, username: string, password: string): Promise<AuthSession> {
    const res = await this.authedRequestJson<{ session: AuthSession }>("/api/v1/auth/link-email", {
      method: "POST",
      body: { email, username, password },
    });
    return res.session;
  }

  async logout(): Promise<void> {
    const cur = this.sessionStore.getSession();
    try {
      await this.requestJson<{ ok: boolean }>("/api/v1/auth/logout", {
        method: "POST",
        token: cur?.token,
        body: { refreshToken: cur?.refreshToken },
      });
    } finally {
      this.sessionStore.clearSession(true);
    }
  }

  async refresh(): Promise<AuthSession> {
    const cur = this.sessionStore.getSession();
    if (!cur?.refreshToken) {
      throw new AuthError("SESSION_EXPIRED");
    }
    try {
      const res = await this.requestJson<{ session: AuthSession }>("/api/v1/auth/refresh", {
        method: "POST",
        body: { refreshToken: cur.refreshToken, serverId: this.serverId },
      });
      this.sessionStore.setSession(res.session);
      return res.session;
    } catch (err) {
      if (err instanceof AuthError && (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHORIZED")) {
        this.sessionStore.clearSession(false);
      }
      throw err;
    }
  }

  async checkName(name: string, signal?: AbortSignal): Promise<NameCheckResult> {
    const query = new URLSearchParams({
      name,
      serverId: this.serverId,
    });
    return await this.requestJson<NameCheckResult>(`/api/v1/characters/check-name?${query.toString()}`, {
      method: "GET",
      signal,
    });
  }

  async getCharacter(signal?: AbortSignal): Promise<CharacterProfile | null> {
    const query = new URLSearchParams({ serverId: this.serverId });
    const res = await this.authedRequestJson<{ character: CharacterProfile | null }>(
      `/api/v1/characters/me?${query.toString()}`,
      { method: "GET", signal }
    );
    return res.character ?? null;
  }

  async createCharacter(payload: CreateCharacterPayload): Promise<CharacterProfile> {
    const res = await this.authedRequestJson<{ character: CharacterProfile }>("/api/v1/characters", {
      method: "POST",
      body: { ...payload, serverId: this.serverId },
    });
    return res.character;
  }

  async renameCharacter(newName: string, ticketItemId: string): Promise<CharacterProfile> {
    const res = await this.authedRequestJson<{ character: CharacterProfile }>("/api/v1/characters/rename", {
      method: "POST",
      body: { newName, ticketItemId, serverId: this.serverId },
    });
    this.onTicketConsumed?.(ticketItemId);
    return res.character;
  }

  async purchaseRenameTicket(): Promise<{ tickets: number; gold: number }> {
    return await this.authedRequestJson<{ tickets: number; gold: number }>(
      "/api/v1/characters/purchase-ticket",
      {
        method: "POST",
        body: { serverId: this.serverId },
      }
    );
  }

  async syncSaveIntegrity(save: { player?: { name?: string; gold?: number }; character?: { name?: string } }): Promise<{ ok: true }> {
    return await this.authedRequestJson<{ ok: true }>("/api/v1/characters/save", {
      method: "POST",
      body: { serverId: this.serverId, save },
    });
  }

  async getServers(): Promise<ServerInfo[]> {
    const res = await this.requestJson<{ servers?: Array<Partial<ServerInfo>> }>("/api/v1/servers", {
      method: "GET",
    });
    const list = Array.isArray(res.servers) ? res.servers : [];
    return list
      .filter((s) => typeof s.id === "string" && typeof s.name === "string")
      .map((s) => ({
        id: s.id as string,
        name: s.name as string,
        kind: "online" as const,
        url: this.baseUrl,
        status: s.status ?? "available",
        ...(typeof s.onlinePlayers === "number" ? { onlinePlayers: s.onlinePlayers } : {}),
        ...(typeof s.capacity === "number" ? { capacity: s.capacity } : {}),
      }));
  }
}
