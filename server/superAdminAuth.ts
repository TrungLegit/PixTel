import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  ROLE_PERMISSIONS,
  type AdminMeResponse,
  type AdminOAuthExchangeResponse,
  type AdminOAuthProviderKind,
  type AdminSessionInfo,
  type ApprovedSuperAdminSummary,
} from "../src/net/mailboxTypes";
import { PlayerDataError, type PlayerDataRepository } from "./playerDataRepository";

export interface ApprovedSuperAdminEntry {
  readonly name: string;
  readonly expectedLogin: string;
  /** Immutable numeric user ID verified via OAuth2 provider API (GitLab or Forgejo/Codeberg). */
  readonly providerUserId: number;
  readonly role: "super_admin";
}

/**
 * Default three Super Administrators whitelist (configurable via `ADMIN_SUPER_ADMIN_WHITELIST`):
 * Format for `ADMIN_SUPER_ADMIN_WHITELIST`: `DisplayName:login:numericId,...`
 *
 * SECURITY:
 * - Authorization matches strictly on immutable numeric `providerUserId` (NEVER username alone).
 * - Other repository contributors are intentionally NOT in this whitelist unless explicitly listed.
 */
export const DEFAULT_APPROVED_SUPER_ADMINS: readonly ApprovedSuperAdminEntry[] = Object.freeze([
  Object.freeze({
    name: "Trung",
    expectedLogin: "TrungLegit",
    providerUserId: 152249507,
    role: "super_admin",
  }),
  Object.freeze({
    name: "Chương",
    expectedLogin: "chu0n6-iot",
    providerUserId: 353653686,
    role: "super_admin",
  }),
  Object.freeze({
    name: "BKhoa",
    expectedLogin: "lukhachyaros",
    providerUserId: 78089650,
    role: "super_admin",
  }),
]);

export function parseSuperAdminWhitelist(raw?: string | null): readonly ApprovedSuperAdminEntry[] {
  const clean = (raw ?? "").trim();
  if (!clean) return DEFAULT_APPROVED_SUPER_ADMINS;
  const parsed: ApprovedSuperAdminEntry[] = [];
  for (const token of clean.split(",")) {
    const parts = token.split(":").map((s) => s.trim());
    if (parts.length !== 3) continue;
    const [name, expectedLogin, idStr] = parts;
    const providerUserId = Number(idStr);
    if (!name || !expectedLogin || !Number.isSafeInteger(providerUserId) || providerUserId <= 0) {
      continue;
    }
    parsed.push(
      Object.freeze({
        name,
        expectedLogin,
        providerUserId,
        role: "super_admin" as const,
      })
    );
  }
  return parsed.length > 0 ? Object.freeze(parsed) : DEFAULT_APPROVED_SUPER_ADMINS;
}

export const APPROVED_SUPER_ADMINS: readonly ApprovedSuperAdminEntry[] = parseSuperAdminWhitelist(
  process.env.ADMIN_SUPER_ADMIN_WHITELIST
);

export interface VerifiedOAuthProfile {
  id: number;
  login: string;
  name?: string | null;
  avatarUrl?: string | null;
}

export type SuperAdminIdentityCheck =
  | {
      status: "authorized";
      entry: ApprovedSuperAdminEntry;
      profile: VerifiedOAuthProfile;
    }
  | {
      status: "needs_username_confirmation";
      entry: ApprovedSuperAdminEntry;
      profile: VerifiedOAuthProfile;
    }
  | {
      status: "denied";
      reason: string;
    };

/**
 * Strictly validates an authenticated OAuth2 profile against the approved numeric ID whitelist.
 * - Rejects any numeric ID not in whitelist even if `login` matches an approved username.
 * - Requires explicit confirmation if an approved numeric ID changed its provider username (`login`).
 */
export function verifySuperAdminIdentity(
  profile: VerifiedOAuthProfile,
  confirmedLogin?: string | null,
  whitelist: readonly ApprovedSuperAdminEntry[] = APPROVED_SUPER_ADMINS
): SuperAdminIdentityCheck {
  if (!Number.isSafeInteger(profile.id) || profile.id <= 0) {
    return { status: "denied", reason: "OAuth User ID không hợp lệ." };
  }
  const cleanLogin = typeof profile.login === "string" ? profile.login.trim() : "";
  if (!cleanLogin) {
    return { status: "denied", reason: "Không xác minh được tên tài khoản OAuth." };
  }
  const entry = whitelist.find((item) => item.providerUserId === profile.id);
  if (!entry) {
    return {
      status: "denied",
      reason: `Tài khoản "${cleanLogin}" (#${profile.id}) không nằm trong danh sách Super Admin được phê duyệt.`,
    };
  }
  const normalizedActual = cleanLogin.toLowerCase();
  const normalizedExpected = entry.expectedLogin.toLowerCase();
  const normalizedConfirmed = confirmedLogin?.trim().toLowerCase() ?? null;
  if (normalizedActual !== normalizedExpected && normalizedActual !== normalizedConfirmed) {
    return {
      status: "needs_username_confirmation",
      entry,
      profile: { ...profile, login: cleanLogin },
    };
  }
  return {
    status: "authorized",
    entry,
    profile: { ...profile, login: cleanLogin },
  };
}

export function getApprovedSuperAdminSummaries(
  whitelist: readonly ApprovedSuperAdminEntry[] = APPROVED_SUPER_ADMINS
): ApprovedSuperAdminSummary[] {
  return whitelist.map((entry) => ({
    name: entry.name,
    providerLogin: entry.expectedLogin,
    providerUserId: entry.providerUserId,
    role: entry.role,
  }));
}

export function hashAdminSessionToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export const ADMIN_SESSION_TOKEN_PREFIX = "pxadm_";
const OAUTH_STATE_TTL_MS = 10 * 60_000;
const EXCHANGE_CODE_TTL_MS = 2 * 60_000;
const USERNAME_CONFIRM_TTL_MS = 10 * 60_000;
const SESSION_TTL_MS = 24 * 60 * 60_000; // 24 hours per independent device session

interface PendingOAuthState {
  redirectUrl: string;
  createdAt: number;
}

interface PendingExchangeRecord {
  rawToken: string;
  session: AdminSessionInfo;
  admin: AdminMeResponse;
  createdAt: number;
}

interface PendingUsernameConfirmRecord {
  entry: ApprovedSuperAdminEntry;
  profile: VerifiedOAuthProfile;
  deviceLabel: string;
  ipAddress: string | null;
  createdAt: number;
}

export interface AdminOAuthConfig {
  provider: AdminOAuthProviderKind;
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  callbackUrl?: string;
  whitelist?: readonly ApprovedSuperAdminEntry[];
  fetchFn?: typeof fetch;
}

function normalizeOAuthProvider(raw?: string): AdminOAuthProviderKind {
  return raw?.trim().toLowerCase() === "forgejo" ? "forgejo" : "gitlab";
}

function defaultBaseUrlForProvider(provider: AdminOAuthProviderKind): string {
  return provider === "forgejo" ? "https://codeberg.org" : "https://gitlab.com";
}

export function getOAuthProviderLabel(provider: AdminOAuthProviderKind, baseUrl?: string): string {
  if (provider === "forgejo") {
    return baseUrl && !baseUrl.includes("codeberg.org") ? "Forgejo OAuth" : "Codeberg / Forgejo";
  }
  return "GitLab OAuth";
}

export class SuperAdminOAuthService {
  private readonly states = new Map<string, PendingOAuthState>();
  private readonly exchangeCodes = new Map<string, PendingExchangeRecord>();
  private readonly confirmTokens = new Map<string, PendingUsernameConfirmRecord>();
  private readonly fetchFn: typeof fetch;
  readonly provider: AdminOAuthProviderKind;
  readonly baseUrl: string;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly callbackUrl: string;
  private readonly whitelist: readonly ApprovedSuperAdminEntry[];
  private readonly whitelistById: Map<number, ApprovedSuperAdminEntry>;

  constructor(
    private readonly repository: PlayerDataRepository,
    config?: Partial<AdminOAuthConfig>
  ) {
    this.provider = normalizeOAuthProvider(config?.provider ?? process.env.ADMIN_OAUTH_PROVIDER);
    const rawBase = (
      config?.baseUrl ??
      process.env.ADMIN_OAUTH_BASE_URL ??
      defaultBaseUrlForProvider(this.provider)
    ).trim();
    this.baseUrl = rawBase.replace(/\/+$/, "");
    this.clientId = (config?.clientId ?? process.env.ADMIN_OAUTH_CLIENT_ID ?? "").trim();
    this.clientSecret = (config?.clientSecret ?? process.env.ADMIN_OAUTH_CLIENT_SECRET ?? "").trim();
    this.callbackUrl = (config?.callbackUrl ?? process.env.ADMIN_OAUTH_CALLBACK_URL ?? "").trim();
    this.whitelist = config?.whitelist ?? APPROVED_SUPER_ADMINS;
    this.whitelistById = new Map(this.whitelist.map((entry) => [entry.providerUserId, entry]));
    this.fetchFn = config?.fetchFn ?? globalThis.fetch.bind(globalThis);
  }

  get isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret);
  }

  get providerLabel(): string {
    return getOAuthProviderLabel(this.provider, this.baseUrl);
  }

  getWhitelistSummaries(): ApprovedSuperAdminSummary[] {
    return getApprovedSuperAdminSummaries(this.whitelist);
  }

  getWhitelistCount(): number {
    return this.whitelist.length;
  }

  private pruneExpired(now = Date.now()) {
    for (const [k, v] of this.states) {
      if (now - v.createdAt > OAUTH_STATE_TTL_MS) this.states.delete(k);
    }
    for (const [k, v] of this.exchangeCodes) {
      if (now - v.createdAt > EXCHANGE_CODE_TTL_MS) this.exchangeCodes.delete(k);
    }
    for (const [k, v] of this.confirmTokens) {
      if (now - v.createdAt > USERNAME_CONFIRM_TTL_MS) this.confirmTokens.delete(k);
    }
  }

  buildAuthorizeUrl(params: {
    redirectTo: string;
    serverOrigin: string;
  }): { authorizeUrl: string; state: string } {
    if (!this.isConfigured) {
      throw new PlayerDataError(
        `${this.providerLabel} chưa được cấu hình trên máy chủ (cần ADMIN_OAUTH_CLIENT_ID và ADMIN_OAUTH_CLIENT_SECRET).`,
        503
      );
    }
    this.pruneExpired();
    const state = randomBytes(24).toString("base64url");
    this.states.set(state, { redirectUrl: params.redirectTo, createdAt: Date.now() });
    const callback = this.callbackUrl || `${params.serverOrigin}/api/admin/auth/oauth/callback`;
    const authorizePath =
      this.provider === "forgejo" ? "/login/oauth/authorize" : "/oauth/authorize";
    const url = new URL(`${this.baseUrl}${authorizePath}`);
    url.searchParams.set("client_id", this.clientId);
    url.searchParams.set("redirect_uri", callback);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", this.provider === "forgejo" ? "read:user" : "read_user");
    url.searchParams.set("state", state);
    return { authorizeUrl: url.toString(), state };
  }

  async handleCallback(params: {
    code: string;
    state: string;
    serverOrigin: string;
    deviceLabel: string;
    ipAddress: string | null;
  }): Promise<
    | { outcome: "authorized"; redirectUrl: string; exchangeCode: string; session: AdminSessionInfo; admin: AdminMeResponse }
    | {
        outcome: "needs_username_confirmation";
        redirectUrl: string;
        confirmToken: string;
        providerUserId: number;
        expectedLogin: string;
        actualLogin: string;
        displayName: string;
      }
    | { outcome: "denied"; redirectUrl: string; reason: string }
  > {
    this.pruneExpired();
    const savedState = this.states.get(params.state);
    this.states.delete(params.state);
    if (!savedState) {
      throw new PlayerDataError("Phiên OAuth state không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.", 400);
    }
    const redirectUrl = savedState.redirectUrl;
    if (!params.code) {
      return { outcome: "denied", redirectUrl, reason: `Thiếu mã xác thực OAuth từ ${this.providerLabel}.` };
    }

    const callback = this.callbackUrl || `${params.serverOrigin}/api/admin/auth/oauth/callback`;
    const oauthToken = await this.exchangeOAuthCode(params.code, callback);
    const profile = await this.fetchOAuthUserProfile(oauthToken);

    const boundLogin = await this.repository.getConfirmedSuperAdminLogin?.(profile.id);
    const verification = verifySuperAdminIdentity(profile, boundLogin, this.whitelist);

    if (verification.status === "denied") {
      await this.repository.recordAdminAuditLog?.({
        actorUserId: null,
        actorUsername: `${profile.login} (#${profile.id})`,
        actorRole: "player",
        action: "admin_oauth_login_denied",
        targetType: "admin_auth",
        targetId: String(profile.id),
        details: {
          provider: this.provider,
          providerUserId: profile.id,
          providerLogin: profile.login,
          reason: verification.reason,
        },
        ipAddress: params.ipAddress,
      });
      await this.repository.recordSystemEvent?.({
        severity: "warn",
        category: "auth",
        message: `Từ chối đăng nhập Admin OAuth (${this.provider}) không hợp lệ: ${profile.login} (#${profile.id}).`,
        metadata: { provider: this.provider, providerUserId: profile.id, providerLogin: profile.login },
      });
      return { outcome: "denied", redirectUrl, reason: verification.reason };
    }

    if (verification.status === "needs_username_confirmation") {
      const confirmToken = randomBytes(24).toString("base64url");
      this.confirmTokens.set(confirmToken, {
        entry: verification.entry,
        profile: verification.profile,
        deviceLabel: params.deviceLabel,
        ipAddress: params.ipAddress,
        createdAt: Date.now(),
      });
      await this.repository.recordAdminAuditLog?.({
        actorUserId: null,
        actorUsername: `${verification.profile.login} (#${verification.profile.id})`,
        actorRole: "super_admin",
        action: "admin_oauth_username_confirm_required",
        targetType: "super_admin_identity",
        targetId: String(verification.entry.providerUserId),
        details: {
          provider: this.provider,
          expectedLogin: verification.entry.expectedLogin,
          actualLogin: verification.profile.login,
          providerUserId: verification.entry.providerUserId,
        },
        ipAddress: params.ipAddress,
      });
      return {
        outcome: "needs_username_confirmation",
        redirectUrl,
        confirmToken,
        providerUserId: verification.entry.providerUserId,
        expectedLogin: verification.entry.expectedLogin,
        actualLogin: verification.profile.login,
        displayName: verification.entry.name,
      };
    }

    const issued = await this.issueIndependentSession({
      entry: verification.entry,
      profile: verification.profile,
      deviceLabel: params.deviceLabel,
      ipAddress: params.ipAddress,
    });
    const exchangeCode = randomBytes(24).toString("base64url");
    this.exchangeCodes.set(exchangeCode, {
      rawToken: issued.rawToken,
      session: issued.session,
      admin: issued.admin,
      createdAt: Date.now(),
    });
    return {
      outcome: "authorized",
      redirectUrl,
      exchangeCode,
      session: issued.session,
      admin: issued.admin,
    };
  }

  redeemExchangeCode(exchangeCode: string): AdminOAuthExchangeResponse {
    this.pruneExpired();
    const record = this.exchangeCodes.get(exchangeCode);
    this.exchangeCodes.delete(exchangeCode);
    if (!record) {
      throw new PlayerDataError("Mã phiên đăng nhập không hợp lệ hoặc đã được sử dụng.", 401);
    }
    return {
      token: record.rawToken,
      session: record.session,
      admin: record.admin,
    };
  }

  async confirmUsernameAndIssueSession(
    confirmToken: string,
    confirmed: boolean,
    ipAddress: string | null
  ): Promise<AdminOAuthExchangeResponse> {
    this.pruneExpired();
    const pending = this.confirmTokens.get(confirmToken);
    this.confirmTokens.delete(confirmToken);
    if (!pending) {
      throw new PlayerDataError("Yêu cầu xác nhận tên tài khoản đã hết hạn hoặc không hợp lệ.", 400);
    }
    if (!confirmed) {
      await this.repository.recordAdminAuditLog?.({
        actorUserId: null,
        actorUsername: `${pending.profile.login} (#${pending.profile.id})`,
        actorRole: "super_admin",
        action: "admin_oauth_username_confirm_rejected",
        targetType: "super_admin_identity",
        targetId: String(pending.entry.providerUserId),
        details: {
          provider: this.provider,
          expectedLogin: pending.entry.expectedLogin,
          actualLogin: pending.profile.login,
        },
        ipAddress,
      });
      throw new PlayerDataError("Bạn đã hủy liên kết tài khoản OAuth có tên khác biệt.", 403);
    }

    await this.repository.confirmSuperAdminIdentity?.(
      pending.entry.providerUserId,
      pending.profile.login
    );
    await this.repository.recordAdminAuditLog?.({
      actorUserId: null,
      actorUsername: `${pending.profile.login} (#${pending.profile.id})`,
      actorRole: "super_admin",
      action: "admin_oauth_username_confirmed",
      targetType: "super_admin_identity",
      targetId: String(pending.entry.providerUserId),
      details: {
        provider: this.provider,
        previousExpectedLogin: pending.entry.expectedLogin,
        confirmedLogin: pending.profile.login,
        providerUserId: pending.entry.providerUserId,
      },
      ipAddress: ipAddress ?? pending.ipAddress,
    });

    const issued = await this.issueIndependentSession({
      entry: pending.entry,
      profile: pending.profile,
      deviceLabel: pending.deviceLabel,
      ipAddress: ipAddress ?? pending.ipAddress,
    });
    return {
      token: issued.rawToken,
      session: issued.session,
      admin: issued.admin,
    };
  }

  async authenticateSessionToken(rawToken: string): Promise<{
    session: AdminSessionInfo;
    admin: AdminMeResponse;
  } | null> {
    if (!rawToken.startsWith(ADMIN_SESSION_TOKEN_PREFIX)) return null;
    const tokenHash = hashAdminSessionToken(rawToken);
    const session = await this.repository.getAdminSessionByTokenHash?.(tokenHash);
    if (!session) return null;
    if (session.revokedAt) return null;
    if (Date.parse(session.expiresAt) <= Date.now()) return null;

    // Re-verify immutable numeric OAuth User ID against whitelist on EVERY request!
    const entry = this.whitelistById.get(session.providerUserId);
    if (!entry) return null;

    void this.repository.touchAdminSession?.(session.id).catch(() => {});
    const admin: AdminMeResponse = {
      id: `${this.provider}:${entry.providerUserId}`,
      username: session.providerLogin,
      displayName: entry.name,
      providerUserId: entry.providerUserId,
      providerLogin: session.providerLogin,
      sessionId: session.id,
      authProvider: "admin_oauth",
      role: "super_admin",
      permissions: ROLE_PERMISSIONS.super_admin,
    };
    return { session, admin };
  }

  async revokeSession(
    sessionId: string,
    actor: { username: string; providerUserId?: number; ipAddress: string | null },
    action: "admin_logout" | "admin_session_revoke"
  ): Promise<boolean> {
    const ok = (await this.repository.revokeAdminSession?.(sessionId)) ?? false;
    await this.repository.recordAdminAuditLog?.({
      actorUserId: null,
      actorUsername: actor.username,
      actorRole: "super_admin",
      action,
      targetType: "admin_session",
      targetId: sessionId,
      details: { providerUserId: actor.providerUserId ?? null, revoked: ok },
      ipAddress: actor.ipAddress,
    });
    return ok;
  }

  async listActiveSessions(currentSessionId?: string): Promise<AdminSessionInfo[]> {
    const sessions = (await this.repository.listActiveAdminSessions?.()) ?? [];
    return sessions.map((s) => ({
      ...s,
      current: currentSessionId ? s.id === currentSessionId : false,
    }));
  }

  private async issueIndependentSession(params: {
    entry: ApprovedSuperAdminEntry;
    profile: VerifiedOAuthProfile;
    deviceLabel: string;
    ipAddress: string | null;
  }): Promise<{ rawToken: string; session: AdminSessionInfo; admin: AdminMeResponse }> {
    if (!this.repository.createAdminSession) {
      throw new PlayerDataError("Kho phiên quản trị (admin_sessions) chưa được cấu hình.", 503);
    }
    const rawToken = `${ADMIN_SESSION_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
    const tokenHash = hashAdminSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    const session = await this.repository.createAdminSession({
      id: randomUUID(),
      tokenHash,
      providerUserId: params.entry.providerUserId,
      providerLogin: params.profile.login,
      displayName: params.entry.name,
      role: "super_admin",
      deviceLabel: params.deviceLabel.slice(0, 140) || "Unknown Device",
      ipAddress: params.ipAddress,
      expiresAt,
    });
    await this.repository.recordAdminAuditLog?.({
      actorUserId: null,
      actorUsername: `${params.profile.login} (${params.entry.name})`,
      actorRole: "super_admin",
      action: "admin_oauth_login_success",
      targetType: "admin_session",
      targetId: session.id,
      details: {
        provider: this.provider,
        providerUserId: params.entry.providerUserId,
        providerLogin: params.profile.login,
        displayName: params.entry.name,
        deviceLabel: session.deviceLabel,
      },
      ipAddress: params.ipAddress,
    });
    const admin: AdminMeResponse = {
      id: `${this.provider}:${params.entry.providerUserId}`,
      username: params.profile.login,
      displayName: params.entry.name,
      providerUserId: params.entry.providerUserId,
      providerLogin: params.profile.login,
      sessionId: session.id,
      authProvider: "admin_oauth",
      role: "super_admin",
      permissions: ROLE_PERMISSIONS.super_admin,
    };
    return { rawToken, session, admin };
  }

  private async exchangeOAuthCode(code: string, redirectUri: string): Promise<string> {
    const tokenPath = this.provider === "forgejo" ? "/login/oauth/access_token" : "/oauth/token";
    const bodyParams = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    });
    const res = await this.fetchFn(`${this.baseUrl}${tokenPath}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "PIXTEL-GameMaster-Server",
      },
      body: bodyParams.toString(),
    });
    const payload = (await res.json().catch(() => null)) as
      | { access_token?: string; error_description?: string; error?: string }
      | null;
    if (!res.ok || !payload?.access_token) {
      throw new PlayerDataError(
        payload?.error_description || payload?.error || `Không thể trao đổi mã OAuth với ${this.providerLabel}.`,
        401
      );
    }
    return payload.access_token;
  }

  private async fetchOAuthUserProfile(accessToken: string): Promise<VerifiedOAuthProfile> {
    const userPath = this.provider === "forgejo" ? "/api/v1/user" : "/api/v4/user";
    const res = await this.fetchFn(`${this.baseUrl}${userPath}`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
        "User-Agent": "PIXTEL-GameMaster-Server",
      },
    });
    const payload = (await res.json().catch(() => null)) as
      | {
          id?: unknown;
          username?: unknown;
          login?: unknown;
          name?: unknown;
          avatar_url?: unknown;
          bot?: unknown;
          state?: unknown;
        }
      | null;
    const rawLogin = typeof payload?.username === "string"
      ? payload.username
      : typeof payload?.login === "string"
        ? payload.login
        : null;
    if (!res.ok || !payload || typeof payload.id !== "number" || !rawLogin) {
      throw new PlayerDataError(`Không thể xác minh hồ sơ người dùng từ ${this.providerLabel}.`, 401);
    }
    if (payload.bot === true || (typeof payload.state === "string" && payload.state !== "active")) {
      throw new PlayerDataError("Chỉ tài khoản người dùng đang hoạt động mới được phép đăng nhập.", 403);
    }
    return {
      id: payload.id,
      login: rawLogin,
      name: typeof payload.name === "string" ? payload.name : null,
      avatarUrl: typeof payload.avatar_url === "string" ? payload.avatar_url : null,
    };
  }
}
