import { fetchAvailableServers } from "../data/servers";
import type { SaveDataV2 } from "../data/types";
import { VI } from "../i18n/vi";
import type { SessionStore, StorageLike } from "../systems/sessionStore";
import {
  toCharacterNameUniqueKey,
  validateCharacterName,
  type NameErrorCode,
} from "../systems/validators";
import {
  AccountClient,
  AccountEmailFallbackRequiredError,
} from "./accountClient";
import {
  AuthError,
  type AuthApi,
  type AuthSession,
  type CharacterProfile,
  type CreateCharacterPayload,
  type NameCheckResult,
  type ServerInfo,
} from "./authApi";
import type { LocalAuthApi } from "./localAuthApi";

const CLOUD_CHAR_CACHE_PREFIX = "pixtel_cloud_char_v1:";

export type CloudAuthAccountClient = Pick<
  AccountClient,
  | "account"
  | "register"
  | "login"
  | "logout"
  | "restore"
  | "accessToken"
  | "fetchDirectSupabaseSave"
> & {
  readonly email?: string | null;
  requestPasswordReset?: AccountClient["requestPasswordReset"];
  completePasswordReset?: AccountClient["completePasswordReset"];
};

export interface SupabaseCloudAuthApiOptions {
  serverId: string;
  serverUrl: string;
  accountClient: CloudAuthAccountClient;
  sessionStore: SessionStore;
  localFallback: LocalAuthApi;
  fetchFn?: typeof fetch;
  storage?: StorageLike | null;
  consumeTicket?: (ticketItemId: string) => boolean;
  refundTicket?: (ticketItemId: string) => void;
  clock?: () => number;
}

function getDefaultBrowserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export class SupabaseCloudAuthApi implements AuthApi {
  readonly serverId: string;
  readonly kind = "online" as const;

  private readonly serverUrl: string;
  private readonly accountClient: CloudAuthAccountClient;
  private readonly sessionStore: SessionStore;
  private readonly localFallback: LocalAuthApi;
  private readonly fetchFn: typeof fetch;
  private readonly storage: StorageLike | null;
  private readonly memoryCache = new Map<string, string>();
  private readonly consumeTicketFn?: (ticketItemId: string) => boolean;
  private readonly refundTicketFn?: (ticketItemId: string) => void;
  private readonly clock: () => number;

  constructor(opts: SupabaseCloudAuthApiOptions) {
    this.serverId = opts.serverId;
    this.serverUrl = opts.serverUrl.trim().replace(/\/+$/, "");
    this.accountClient = opts.accountClient;
    this.sessionStore = opts.sessionStore;
    this.localFallback = opts.localFallback;
    this.fetchFn = opts.fetchFn ?? fetch.bind(globalThis);
    this.storage = opts.storage === undefined ? getDefaultBrowserStorage() : opts.storage;
    this.consumeTicketFn = opts.consumeTicket;
    this.refundTicketFn = opts.refundTicket;
    this.clock = opts.clock ?? (() => Date.now());
  }

  private cacheKey(accountId: string): string {
    return `${CLOUD_CHAR_CACHE_PREFIX}${accountId}:${this.serverId}`;
  }

  private readCachedCharacter(accountId: string): CharacterProfile | null {
    const key = this.cacheKey(accountId);
    let raw: string | null = null;
    if (this.storage) {
      try {
        raw = this.storage.getItem(key);
      } catch {
        raw = this.memoryCache.get(key) ?? null;
      }
    } else {
      raw = this.memoryCache.get(key) ?? null;
    }
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<CharacterProfile>;
      if (
        typeof parsed.accountId === "string" &&
        typeof parsed.name === "string" &&
        parsed.name.trim().length > 0 &&
        typeof parsed.classId === "string" &&
        parsed.appearance &&
        (parsed.appearance.gender === "male" || parsed.appearance.gender === "female")
      ) {
        return {
          accountId: parsed.accountId,
          serverId: this.serverId,
          name: parsed.name,
          nameUniqueKey: parsed.nameUniqueKey || toCharacterNameUniqueKey(parsed.name),
          nameLocked: parsed.nameLocked ?? true,
          nameChangeCount: typeof parsed.nameChangeCount === "number" ? parsed.nameChangeCount : 0,
          classId: parsed.classId,
          appearance: { gender: parsed.appearance.gender },
          createdAt: typeof parsed.createdAt === "number" ? parsed.createdAt : this.clock(),
          updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : this.clock(),
        };
      }
    } catch {
      // Ignore corrupt cached character payload
    }
    return null;
  }

  private writeCachedCharacter(profile: CharacterProfile): void {
    const key = this.cacheKey(profile.accountId);
    const serialized = JSON.stringify(profile);
    this.memoryCache.set(key, serialized);
    if (!this.storage) return;
    try {
      this.storage.setItem(key, serialized);
    } catch {
      // Retain memoryCache fallback when storage write fails
    }
  }

  private toAuthSession(
    token: string,
    kind: "user" | "guest" = "user",
    fallbackUsername = "Player",
    email?: string
  ): AuthSession {
    const acct = this.accountClient.account;
    const resolvedEmail =
      email?.trim() ||
      this.accountClient.email?.trim() ||
      this.sessionStore.getSession()?.email?.trim() ||
      undefined;
    return {
      accountId: acct?.id ?? this.sessionStore.getSession()?.accountId ?? "cloud_user",
      username: acct?.username ?? fallbackUsername,
      ...(resolvedEmail ? { email: resolvedEmail } : {}),
      token: token.startsWith("sbcloud_") ? token : `sbcloud_${token}`,
      refreshToken: "supabase_managed",
      expiresAt: this.clock() + 50 * 60_000,
      kind,
      serverId: this.serverId,
    };
  }

  private mapAccountError(err: unknown): AuthError {
    if (err instanceof AuthError) return err;
    const msg = err instanceof Error ? err.message : VI.errors.NETWORK_ERROR;
    const lower = msg.toLowerCase();

    if (err instanceof AccountEmailFallbackRequiredError) {
      return new AuthError("INVALID_CREDENTIALS", msg);
    }
    if (
      lower.includes("chưa đúng") ||
      lower.includes("không đúng") ||
      lower.includes("invalid login") ||
      lower.includes("credentials") ||
      lower.includes("khóa")
    ) {
      return new AuthError("INVALID_CREDENTIALS", msg);
    }
    if (
      lower.includes("email") &&
      (lower.includes("đã") || lower.includes("already") || lower.includes("registered"))
    ) {
      return new AuthError("EMAIL_TAKEN", msg);
    }
    if (lower.includes("email") && (lower.includes("hợp lệ") || lower.includes("bắt buộc"))) {
      return new AuthError("INVALID_EMAIL", msg);
    }
    if (lower.includes("tên tài khoản phải")) {
      return new AuthError("INVALID_USERNAME", msg);
    }
    if (
      (lower.includes("tên tài khoản") ||
        lower.includes("tên người chơi") ||
        lower.includes("tên đăng nhập") ||
        lower.includes("username")) &&
      (lower.includes("đã") ||
        lower.includes("taken") ||
        lower.includes("tồn tại") ||
        lower.includes("có người"))
    ) {
      return new AuthError("USERNAME_TAKEN", msg);
    }
    if (lower.includes("không phù hợp") || lower.includes("banned")) {
      return new AuthError("USERNAME_BANNED", msg);
    }
    if (
      lower.includes("quá nhiều") ||
      lower.includes("rate") ||
      lower.includes("too many") ||
      lower.includes("429")
    ) {
      return new AuthError("RATE_LIMITED", msg, { sec: 60 }, 60);
    }
    if (lower.includes("mật khẩu") || lower.includes("password") || lower.includes("weak")) {
      return new AuthError("WEAK_PASSWORD", msg, { min: 10 });
    }
    return new AuthError("NETWORK_ERROR", msg);
  }

  async register(email: string, username: string, password: string): Promise<AuthSession> {
    try {
      const account = await this.accountClient.register(email, username, password);
      if (!account) {
        throw new AuthError(
          "UNAUTHORIZED",
          "Đã gửi email xác nhận. Vui lòng xác nhận hộp thư rồi đăng nhập!"
        );
      }
      const token = (await this.accountClient.accessToken()) ?? "sb_session";
      return this.toAuthSession(token, "user", account.username, email.trim());
    } catch (err) {
      throw this.mapAccountError(err);
    }
  }

  async login(identifier: string, password: string): Promise<AuthSession> {
    try {
      const account = await this.accountClient.login(identifier, password);
      const token = (await this.accountClient.accessToken()) ?? "sb_session";
      const cleanId = identifier.trim();
      return this.toAuthSession(
        token,
        "user",
        account.username,
        cleanId.includes("@") ? cleanId : undefined
      );
    } catch (err) {
      throw this.mapAccountError(err);
    }
  }

  async guestLogin(deviceId: string): Promise<AuthSession> {
    const guestSession = await this.localFallback.guestLogin(deviceId);
    return {
      ...guestSession,
      serverId: this.serverId,
      token: guestSession.token.replace(/^loc_/, "sbguest_"),
    };
  }

  async linkEmail(email: string, username: string, password: string): Promise<AuthSession> {
    const current = this.sessionStore.getSession();
    if (!current || current.kind !== "guest") {
      throw new AuthError("NOT_GUEST");
    }
    const previousProfile = this.readCachedCharacter(current.accountId);
    const upgraded = await this.register(email, username, password);
    if (previousProfile) {
      this.writeCachedCharacter({
        ...previousProfile,
        accountId: upgraded.accountId,
        serverId: this.serverId,
        updatedAt: this.clock(),
      });
    }
    return upgraded;
  }

  async logout(): Promise<void> {
    const current = this.sessionStore.getSession();
    if (current?.kind === "guest") {
      await this.localFallback.logout();
      return;
    }
    await this.accountClient.logout();
  }

  async refresh(): Promise<AuthSession> {
    const current = this.sessionStore.getSession();
    if (!current) {
      throw new AuthError("SESSION_EXPIRED");
    }
    if (current.kind === "guest") {
      return {
        ...current,
        serverId: this.serverId,
        expiresAt: this.clock() + 24 * 60 * 60_000,
      };
    }
    const restored = await this.accountClient.restore().catch(() => null);
    const token = await this.accountClient.accessToken().catch(() => null);
    if (!token) {
      throw new AuthError("SESSION_EXPIRED");
    }
    return this.toAuthSession(
      token,
      "user",
      restored?.username ?? current.username,
      current.email
    );
  }

  async requestPasswordReset(identifier: string): Promise<void> {
    if (!this.accountClient.requestPasswordReset) {
      throw new AuthError("NETWORK_ERROR", "Chức năng quên mật khẩu chưa sẵn sàng trên máy chủ này.");
    }
    try {
      await this.accountClient.requestPasswordReset(identifier);
    } catch (err) {
      throw this.mapAccountError(err);
    }
  }

  async completePasswordReset(newPassword: string): Promise<AuthSession | null> {
    if (!this.accountClient.completePasswordReset) {
      throw new AuthError("NETWORK_ERROR", "Chức năng đặt lại mật khẩu chưa sẵn sàng trên máy chủ này.");
    }
    try {
      const account = await this.accountClient.completePasswordReset(newPassword);
      if (!account) return null;
      const token = (await this.accountClient.accessToken()) ?? "sb_session";
      return this.toAuthSession(token, "user", account.username, this.accountClient.email ?? undefined);
    } catch (err) {
      throw this.mapAccountError(err);
    }
  }

  async checkName(name: string, signal?: AbortSignal): Promise<NameCheckResult> {
    const local = validateCharacterName(name);
    if (!local.ok) {
      return { ok: false, reason: local.code };
    }
    const sess = this.sessionStore.getSession();
    if (!this.serverUrl || sess?.kind === "guest") {
      return { ok: true };
    }
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const token = await this.accountClient.accessToken().catch(() => null);
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const res = await this.fetchFn(`${this.serverUrl}/api/auth/check-name`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name: local.normalized, serverId: this.serverId }),
        signal,
      });
      if (!res.ok) return { ok: true };
      const payload = (await res.json().catch(() => null)) as
        | { ok?: boolean; reason?: NameErrorCode }
        | null;
      if (payload && typeof payload.ok === "boolean") {
        return {
          ok: payload.ok,
          ...(payload.reason ? { reason: payload.reason } : {}),
        };
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw err;
      }
    }
    return { ok: true };
  }

  private profileFromSave(accountId: string, save: SaveDataV2): CharacterProfile | null {
    const rawName = (save.character?.name || save.player?.name || "").trim();
    if (!rawName) return null;
    const gender = save.character?.appearance?.gender ?? save.player?.gender ?? "male";
    const classId = save.character?.classId ?? save.classId;
    const createdAt = save.character?.createdAt ?? save.savedAt ?? this.clock();
    const updatedAt = save.character?.updatedAt ?? save.savedAt ?? createdAt;
    return {
      accountId,
      serverId: this.serverId,
      name: rawName,
      nameUniqueKey: toCharacterNameUniqueKey(rawName),
      nameLocked: save.character?.nameLocked ?? true,
      nameChangeCount: save.character?.nameChangeCount ?? 0,
      classId,
      appearance: { gender },
      createdAt,
      updatedAt,
    };
  }

  async getCharacter(signal?: AbortSignal): Promise<CharacterProfile | null> {
    const sess = this.sessionStore.getSession();
    if (!sess) return null;

    const cached = this.readCachedCharacter(sess.accountId);
    if (cached) return cached;

    if (sess.kind !== "user") {
      const localChar = await this.localFallback?.getCharacter?.();
      if (localChar) {
        this.writeCachedCharacter(localChar);
        return localChar;
      }
      return null;
    }

    if (!this.accountClient.account) {
      await this.accountClient.restore().catch(() => null);
    }

    let remote = await this.accountClient.fetchDirectSupabaseSave(1).catch(() => null);
    if (!remote?.save && this.serverUrl) {
      const token = await this.accountClient.accessToken().catch(() => null);
      if (token) {
        try {
          const res = await this.fetchFn(`${this.serverUrl}/api/save?slot=1`, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` },
            signal,
          });
          if (res.ok) {
            remote = (await res.json().catch(() => null)) as typeof remote;
          }
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") throw err;
        }
      }
    }

    if (!remote?.save) return null;
    const synthesized = this.profileFromSave(sess.accountId, remote.save);
    if (synthesized) {
      this.writeCachedCharacter(synthesized);
    }
    return synthesized;
  }

  async createCharacter(payload: CreateCharacterPayload): Promise<CharacterProfile> {
    const sess = this.sessionStore.getSession();
    if (!sess) {
      throw new AuthError("UNAUTHORIZED");
    }
    const existing = await this.getCharacter();
    if (existing) {
      throw new AuthError("CHARACTER_EXISTS");
    }

    const local = validateCharacterName(payload.name);
    if (!local.ok) {
      throw new AuthError("INVALID_NAME");
    }
    const availability = await this.checkName(local.normalized);
    if (!availability.ok) {
      throw new AuthError(availability.reason === "TAKEN" ? "NAME_TAKEN" : "INVALID_NAME");
    }

    const now = this.clock();
    const profile: CharacterProfile = {
      accountId: sess.accountId,
      serverId: this.serverId,
      name: local.normalized,
      nameUniqueKey: local.uniqueKey,
      nameLocked: true,
      nameChangeCount: 0,
      classId: payload.classId,
      appearance: { gender: payload.gender },
      createdAt: now,
      updatedAt: now,
    };
    this.writeCachedCharacter(profile);
    return profile;
  }

  async renameCharacter(newName: string, ticketItemId: string): Promise<CharacterProfile> {
    const sess = this.sessionStore.getSession();
    if (!sess) {
      throw new AuthError("UNAUTHORIZED");
    }
    const existing = await this.getCharacter();
    if (!existing) {
      throw new AuthError("UNAUTHORIZED", "Bạn chưa tạo nhân vật trên máy chủ này.");
    }
    if (!ticketItemId || (this.consumeTicketFn && !this.consumeTicketFn(ticketItemId))) {
      throw new AuthError("MISSING_RENAME_TICKET");
    }

    try {
      const local = validateCharacterName(newName);
      if (!local.ok) {
        throw new AuthError("INVALID_NAME");
      }
      const availability = await this.checkName(local.normalized);
      if (!availability.ok && local.uniqueKey !== existing.nameUniqueKey) {
        throw new AuthError(availability.reason === "TAKEN" ? "NAME_TAKEN" : "INVALID_NAME");
      }

      const updated: CharacterProfile = {
        ...existing,
        name: local.normalized,
        nameUniqueKey: local.uniqueKey,
        nameLocked: true,
        nameChangeCount: existing.nameChangeCount + 1,
        updatedAt: this.clock(),
      };
      this.writeCachedCharacter(updated);
      return updated;
    } catch (err) {
      this.refundTicketFn?.(ticketItemId);
      throw err;
    }
  }

  async getServers(): Promise<ServerInfo[]> {
    return fetchAvailableServers(undefined, this.fetchFn);
  }
}
