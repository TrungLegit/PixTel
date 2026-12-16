import { createClient, type Session, type SupabaseClient, type SupportedStorage } from "@supabase/supabase-js";
import {
  SUPABASE_FUNCTIONS_API_BASE,
  SUPABASE_URL_BASE,
  assertSecureTransport,
  fetchApiWithFallback,
  getRuntimeApiOverride,
  hasBackendApi,
  requireApiBase,
  resolveAuthRedirectUrl,
} from "../config/api";
import { isProfanePlayerName } from "../utils/playerName";
import type { SaveDataV2 } from "../data/types";
import type { StaffRole } from "./mailboxTypes";

export interface PlayerAccount {
  id: string;
  username: string;
  role?: StaffRole;
}

export interface AccountAuthChangeSubscription {
  unsubscribe(): void;
}

export interface AccountAuthClient {
  getSession(): Promise<{ data: { session: Session | null }; error: { message: string } | null }>;
  refreshSession(): Promise<{ data: { session: Session | null }; error: { message: string } | null }>;
  setSession?(tokens: { access_token: string; refresh_token: string }): Promise<{
    data: { session: Session | null };
    error: { message: string } | null;
  }>;
  signUp(params: {
    email: string;
    password: string;
    options?: { data?: Record<string, unknown>; emailRedirectTo?: string };
  }): Promise<{
    data: { session: Session | null; user?: { identities?: unknown[] | null } | null };
    error: { message: string } | null;
  }>;
  signInWithPassword(params: {
    email: string;
    password: string;
  }): Promise<{ data: { session: Session | null }; error: { message: string } | null }>;
  signInWithOAuth?(params: {
    provider: "github" | "gitlab";
    options?: { redirectTo?: string };
  }): Promise<{ error: { message: string } | null }>;
  signOut(options?: { scope?: "local" | "global" | "others" }): Promise<{ error: { message: string } | null }>;
  resetPasswordForEmail(
    email: string,
    options?: { redirectTo?: string }
  ): Promise<{ error: { message: string } | null }>;
  updateUser(attributes: { password: string }): Promise<{ error: { message: string } | null }>;
  resend(params: {
    type: "signup";
    email: string;
    options?: { emailRedirectTo?: string };
  }): Promise<{ error: { message: string } | null }>;
  onAuthStateChange(
    callback: (event: string, session: Session | null) => void
  ): { data: { subscription: AccountAuthChangeSubscription } };
}

export interface AccountClientOptions {
  authClient?: AccountAuthClient;
  fetchFn?: typeof fetch;
  storage?: Storage;
  legacySessionStorage?: Storage;
  timeoutMs?: number;
  restoreTimeoutMs?: number;
  locationHref?: string;
  onSessionChange?: (accessToken: string | null, sessionLeaseId: string | null) => void;
  onPasswordRecovery?: () => void;
  onSessionSuperseded?: (message: string) => void;
}

const rawEnv = typeof import.meta !== "undefined" && typeof import.meta.env === "object" ? import.meta.env : undefined;
const SUPABASE_URL = rawEnv?.VITE_SUPABASE_URL?.trim() ?? "";
const SUPABASE_ANON_KEY =
  rawEnv?.VITE_SUPABASE_ANON_KEY?.trim() || rawEnv?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
const AUTH_STORAGE_KEY = "pixtel_supabase_auth_v1";
const KNOWN_EMAILS_STORAGE_KEY = "pixtel_known_account_emails_v1";
const LOCAL_DEV_ACCOUNTS_KEY = "pixtel_local_dev_accounts_v1";
const LOCAL_DEV_SESSION_KEY = "pixtel_local_dev_session_v1";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

interface LocalDevAccountRecord {
  id: string;
  username: string;
  email: string;
  saltHex: string;
  hashHex: string;
  createdAt: string;
}

export class AccountEmailFallbackRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountEmailFallbackRequiredError";
  }
}

function safeBrowserStorage(kind: "localStorage" | "sessionStorage"): Storage | undefined {
  try {
    return typeof globalThis !== "undefined" ? (globalThis as Record<string, unknown>)[kind] as Storage | undefined : undefined;
  } catch {
    return undefined;
  }
}

function legacySupabaseKey(): string | null {
  try {
    const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
    return ref ? `sb-${ref}-auth-token` : null;
  } catch {
    return null;
  }
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

function isEdgeOrBackendFallbackEligible(error: unknown): boolean {
  if (error instanceof AccountApiError) {
    if (error.status === 500 || error.status === 502 || error.status === 503 || error.status === 504 || error.status === 404) {
      return true;
    }
    if (error.status === 403) {
      const lower = error.message.toLowerCase();
      if (lower.includes("khóa") || lower.includes("ban")) return false;
      return true;
    }
    return false;
  }
  if (error instanceof Error) {
    return isTransientNetworkError(error);
  }
  return false;
}

export class AccountClient {
  private supabase: SupabaseClient | null = null;
  private authAdapter: AccountAuthClient | null = null;
  private authSubscription: AccountAuthChangeSubscription | null = null;
  private currentSession: Session | null = null;
  private currentAccount: PlayerAccount | null = null;
  private _sessionLeaseId: string | null = null;
  private _passwordRecoveryPending = false;
  private refreshPromise: Promise<string | null> | null = null;
  private readonly options: AccountClientOptions;
  private readonly timeoutMs: number;
  private readonly restoreTimeoutMs: number;

  constructor(options: AccountClientOptions = {}) {
    this.options = options;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.restoreTimeoutMs = options.restoreTimeoutMs ?? 10_000;
    if (options.authClient) {
      this.bindAuthAdapter(options.authClient);
    }
  }

  get account(): PlayerAccount | null {
    return this.currentAccount;
  }

  get email(): string | null {
    const raw = this.currentSession?.user?.email;
    return typeof raw === "string" && raw.trim() ? raw.trim() : null;
  }

  get sessionLeaseId(): string | null {
    return this._sessionLeaseId;
  }

  get isPasswordRecoveryPending(): boolean {
    return this._passwordRecoveryPending;
  }

  private isDedicatedOverrideActive(): boolean {
    if (this.options.authClient) return false;
    const override = getRuntimeApiOverride();
    if (!override) return false;
    if (SUPABASE_FUNCTIONS_API_BASE && override === SUPABASE_FUNCTIONS_API_BASE) {
      return false;
    }
    if (SUPABASE_URL_BASE && override === SUPABASE_URL_BASE) {
      return false;
    }
    return true;
  }

  get isConfigured(): boolean {
    if (this.options.authClient) return true;
    if (this.isDedicatedOverrideActive()) return false;
    return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
  }

  private canUseLocalBrowserDevAuth(): boolean {
    return (
      !this.isConfigured &&
      !hasBackendApi() &&
      !this.options.fetchFn &&
      !this.options.authClient &&
      typeof window !== "undefined"
    );
  }

  dispose(): void {
    this.authSubscription?.unsubscribe();
    this.authSubscription = null;
  }

  async restore(): Promise<PlayerAccount | null> {
    if (!this.isConfigured) {
      if (!hasBackendApi() && !this.options.fetchFn) {
        if (this.canUseLocalBrowserDevAuth()) {
          return this.restoreLocalDevAccount();
        }
        this.clearLocalAuthState();
        return null;
      }
      const stored = this.readStoredBackendSession();
      if (!stored) {
        this.clearLocalAuthState();
        return null;
      }
      this.currentSession = stored.session;
      this._sessionLeaseId = stored.sessionLeaseId;
      try {
        return await this.claimAccountSession(this.currentSession, this.restoreTimeoutMs);
      } catch (err) {
        if (err instanceof AccountApiError && err.status === 401) {
          return null;
        }
        throw err;
      }
    }
    const auth = this.getAuth();
    const { data, error } = await auth.getSession();
    if (error) {
      throw new Error(this.formatAuthError(error.message));
    }
    if (!data.session) {
      this.currentSession = null;
      this.currentAccount = null;
      this._sessionLeaseId = null;
      return null;
    }
    this.currentSession = data.session;
    const validToken = await this.accessToken();
    if (!validToken || !this.currentSession) {
      return null;
    }
    try {
      return await this.claimAccountSession(this.currentSession, this.restoreTimeoutMs);
    } catch (err) {
      if (err instanceof AccountApiError && err.status === 401) {
        return null;
      }
      throw err;
    }
  }

  async register(email: string, username: string, password: string): Promise<PlayerAccount | null> {
    const cleanEmail = email.trim();
    const cleanUsername = username.trim();
    if (!USERNAME_PATTERN.test(cleanUsername)) {
      throw new Error("Tên tài khoản phải dài 3–20 ký tự, chỉ gồm chữ cái, số hoặc _.");
    }
    if (isProfanePlayerName(cleanUsername)) {
      throw new Error("Tên tài khoản chứa từ ngữ không phù hợp. Hãy chọn tên lịch sự hơn.");
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      throw new Error("Email là bắt buộc (dùng để lấy lại mật khẩu). Vui lòng nhập email hợp lệ.");
    }
    if (password.length < 10 || password.length > 128) {
      throw new Error("Mật khẩu phải dài 10–128 ký tự.");
    }

    if (!this.isConfigured) {
      if (hasBackendApi() || this.options.fetchFn) {
        try {
          const res = await this.fetchEndpoint("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: cleanEmail, username: cleanUsername, password }),
            signal: AbortSignal.timeout(this.timeoutMs),
          });
          const payload = (await res.json().catch(() => null)) as
            | {
                session?: Session;
                account?: PlayerAccount & { sessionLeaseId?: string };
                error?: string;
                code?: string;
              }
            | null;
          if (!res.ok || !payload?.session || !payload.account) {
            throw new AccountApiError(
              res.status,
              payload?.error || "Không thể tạo tài khoản trên máy chủ.",
              payload?.code
            );
          }
          this.currentSession = payload.session;
          const account: PlayerAccount = {
            id: payload.account.id,
            username: payload.account.username,
            ...(payload.account.role ? { role: payload.account.role } : {}),
          };
          this.currentAccount = account;
          this._sessionLeaseId = typeof payload.account.sessionLeaseId === "string"
            ? payload.account.sessionLeaseId
            : null;
          this.persistBackendSession(payload.session, this._sessionLeaseId);
          this.rememberUsernameEmail(account.username, cleanEmail);
          this.options.onSessionChange?.(payload.session.access_token, this._sessionLeaseId);
          return account;
        } catch (err) {
          throw this.wrapRequestError(err);
        }
      }
      if (this.canUseLocalBrowserDevAuth()) {
        return this.registerLocalDevAccount(cleanEmail, cleanUsername, password);
      }
    }

    await this.precheckUsername(cleanUsername);

    const { data, error } = await this.getAuth().signUp({
      email: cleanEmail,
      password,
      options: {
        data: { username: cleanUsername },
        emailRedirectTo: resolveAuthRedirectUrl(this.options.locationHref),
      },
    });
    if (error) throw new Error(this.formatAuthError(error.message));
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error("Email này đã được đăng ký. Hãy đăng nhập hoặc bấm 'Quên mật khẩu?' để khôi phục.");
    }
    this.rememberUsernameEmail(cleanUsername, cleanEmail);
    if (!data.session) return null;
    return this.claimAccountSession(data.session, this.timeoutMs);
  }

  async login(identifier: string, password: string, fallbackEmail?: string): Promise<PlayerAccount> {
    const cleanId = identifier.trim();
    if (!cleanId) {
      throw new Error("Vui lòng nhập Tên tài khoản hoặc Email.");
    }
    if (!password) {
      throw new Error("Vui lòng nhập mật khẩu.");
    }
    if (!this.isConfigured && !hasBackendApi() && this.canUseLocalBrowserDevAuth()) {
      return this.loginLocalDevAccount(cleanId, password);
    }
    if (cleanId.includes("@")) {
      if (!EMAIL_PATTERN.test(cleanId)) {
        throw new Error("Vui lòng nhập địa chỉ email hợp lệ.");
      }
      if (this.isConfigured || (!hasBackendApi() && !this.options.fetchFn)) {
        const { data, error } = await this.getAuth().signInWithPassword({
          email: cleanId,
          password,
        });
        if (error) throw new Error(this.formatAuthError(error.message));
        if (!data.session) throw new Error("Không tạo được phiên đăng nhập. Vui lòng thử lại.");
        const account = await this.claimAccountSession(data.session, this.timeoutMs);
        this.rememberUsernameEmail(account.username, cleanId);
        return account;
      }
    } else if (!USERNAME_PATTERN.test(cleanId)) {
      throw new Error("Tên tài khoản phải dài 3–20 ký tự (chữ cái, số, _), hoặc nhập đúng Email.");
    }

    let backendErr: unknown = null;
    if (hasBackendApi() || this.options.fetchFn) {
      try {
        const res = await this.fetchEndpoint("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: cleanId, password }),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        const payload = (await res.json().catch(() => null)) as
          | {
              session?: Session;
              account?: PlayerAccount & { sessionLeaseId?: string };
              error?: string;
              code?: string;
            }
          | null;
        if (!res.ok || !payload?.session || !payload.account) {
          throw new AccountApiError(
            res.status,
            payload?.error || "Tên tài khoản hoặc mật khẩu chưa đúng.",
            payload?.code
          );
        }
        if (this.isConfigured) {
          const auth = this.getAuth();
          if (auth.setSession && payload.session.access_token && payload.session.refresh_token) {
            try {
              await auth.setSession({
                access_token: payload.session.access_token,
                refresh_token: payload.session.refresh_token,
              });
            } catch {
              // Keep session in memory if custom test client omits full JWT shape.
            }
          }
        }
        this.currentSession = payload.session;
        const account: PlayerAccount = {
          id: payload.account.id,
          username: payload.account.username,
          ...(payload.account.role ? { role: payload.account.role } : {}),
        };
        this.currentAccount = account;
        this._sessionLeaseId = typeof payload.account.sessionLeaseId === "string"
          ? payload.account.sessionLeaseId
          : null;
        if (!this.isConfigured) {
          this.persistBackendSession(payload.session, this._sessionLeaseId);
        }
        const sessionEmail = typeof payload.session.user?.email === "string" ? payload.session.user.email : "";
        if (sessionEmail) this.rememberUsernameEmail(account.username, sessionEmail);
        this.options.onSessionChange?.(payload.session.access_token, this._sessionLeaseId);
        return account;
      } catch (err) {
        backendErr = err;
        if (!this.isConfigured || !isEdgeOrBackendFallbackEligible(err)) {
          throw this.wrapRequestError(err);
        }
      }
    }

    if (this.isConfigured && !cleanId.includes("@")) {
      const cleanFallbackEmail = (fallbackEmail ?? "").trim();
      const resolvedEmail =
        (EMAIL_PATTERN.test(cleanFallbackEmail) ? cleanFallbackEmail : null) ||
        this.lookupRememberedEmail(cleanId) ||
        (await this.lookupEmailViaSupabaseRpc(cleanId));
      if (resolvedEmail) {
        const { data, error } = await this.getAuth().signInWithPassword({
          email: resolvedEmail,
          password,
        });
        if (error) throw new Error(this.formatAuthError(error.message));
        if (!data.session) throw new Error("Không tạo được phiên đăng nhập. Vui lòng thử lại.");
        const account = await this.claimAccountSession(data.session, this.timeoutMs);
        this.rememberUsernameEmail(account.username, resolvedEmail);
        this.rememberUsernameEmail(cleanId, resolvedEmail);
        return account;
      }
      throw new AccountEmailFallbackRequiredError(
        "Cổng tra cứu Username đang bận — hãy nhập Email đã đăng ký vào ô Email ngay bên dưới rồi bấm ĐĂNG NHẬP để vào thẳng Cloud!"
      );
    }

    throw backendErr ? this.wrapRequestError(backendErr) : new Error("Không thể kết nối máy chủ tài khoản.");
  }

  async isSupabaseOAuthProviderEnabled(provider: "github" | "gitlab" = "gitlab"): Promise<boolean> {
    if (!this.isConfigured || !SUPABASE_URL || !SUPABASE_ANON_KEY) return false;
    try {
      const res = await fetch(`${SUPABASE_URL.replace(/\/+$/, "")}/auth/v1/settings`, {
        headers: { apikey: SUPABASE_ANON_KEY },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return false;
      const payload = (await res.json().catch(() => null)) as
        | { external?: { github?: boolean; gitlab?: boolean } }
        | null;
      return payload?.external?.[provider] === true;
    } catch {
      return false;
    }
  }

  async loginWithOAuth(provider: "github" | "gitlab", redirectTo?: string): Promise<void> {
    if (!this.options.authClient) {
      const enabled = await this.isSupabaseOAuthProviderEnabled(provider);
      if (!enabled) {
        const label = provider === "github" ? "GitHub" : "GitLab";
        throw new Error(
          `Chưa bật ${label} OAuth Provider trên Supabase (Authentication → Providers → ${label} đang TẮT) và chưa cấu hình máy chủ Backend OAuth2.`
        );
      }
    }
    const auth = this.getAuth();
    if (!auth.signInWithOAuth) {
      throw new Error(`Đăng nhập ${provider === "github" ? "GitHub" : "GitLab"} OAuth không khả dụng trên cấu hình này.`);
    }
    const { error } = await auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: redirectTo ?? resolveAuthRedirectUrl(this.options.locationHref),
      },
    });
    if (error) throw new Error(this.formatAuthError(error.message));
  }

  async loginWithGitLab(redirectTo?: string): Promise<void> {
    return this.loginWithOAuth("gitlab", redirectTo);
  }

  async requestPasswordReset(identifier: string): Promise<void> {
    const cleanId = identifier.trim();
    if (!cleanId) {
      throw new Error("Hãy nhập Email hoặc Tên tài khoản để nhận link đặt lại mật khẩu.");
    }
    const redirectTo = resolveAuthRedirectUrl(this.options.locationHref);
    if (cleanId.includes("@")) {
      if (!EMAIL_PATTERN.test(cleanId)) {
        throw new Error("Vui lòng nhập email hợp lệ để đặt lại mật khẩu.");
      }
      if (this.isConfigured || !hasBackendApi()) {
        const { error } = await this.getAuth().resetPasswordForEmail(cleanId, { redirectTo });
        if (error) throw new Error(this.formatAuthError(error.message));
        return;
      }
    } else if (!USERNAME_PATTERN.test(cleanId)) {
      throw new Error("Tên tài khoản phải dài 3–20 ký tự, hoặc nhập trực tiếp Email của bạn.");
    }
    try {
      const res = await this.fetchEndpoint("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: cleanId, redirectTo }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const payload = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
      if (!res.ok) {
        throw new AccountApiError(
          res.status,
          payload?.error || "Không gửi được yêu cầu đặt lại mật khẩu.",
          payload?.code
        );
      }
    } catch (err) {
      if (this.isConfigured && !cleanId.includes("@") && isEdgeOrBackendFallbackEligible(err)) {
        const resolvedEmail =
          this.lookupRememberedEmail(cleanId) || (await this.lookupEmailViaSupabaseRpc(cleanId));
        if (resolvedEmail) {
          const { error } = await this.getAuth().resetPasswordForEmail(resolvedEmail, { redirectTo });
          if (error) throw new Error(this.formatAuthError(error.message));
          return;
        }
        throw new AccountEmailFallbackRequiredError(
          "Vui lòng nhập trực tiếp Email đã đăng ký vào ô Email để nhận link đặt lại mật khẩu từ Supabase Cloud."
        );
      }
      throw this.wrapRequestError(err);
    }
  }

  async completePasswordReset(newPassword: string): Promise<PlayerAccount | null> {
    if (newPassword.length < 10 || newPassword.length > 128) {
      throw new Error("Mật khẩu mới phải dài 10–128 ký tự.");
    }
    const auth = this.getAuth();
    const { error } = await auth.updateUser({ password: newPassword });
    if (error) throw new Error(this.formatAuthError(error.message));
    this._passwordRecoveryPending = false;
    const { data } = await auth.getSession();
    if (!data.session) return null;
    return this.claimAccountSession(data.session, this.timeoutMs);
  }

  async resendConfirmationEmail(email: string): Promise<void> {
    const cleanEmail = email.trim();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      throw new Error("Vui lòng nhập email đã đăng ký để gửi lại thư xác nhận.");
    }
    const { error } = await this.getAuth().resend({
      type: "signup",
      email: cleanEmail,
      options: {
        emailRedirectTo: resolveAuthRedirectUrl(this.options.locationHref),
      },
    });
    if (error) throw new Error(this.formatAuthError(error.message));
  }

  async logout(): Promise<void> {
    const token = this.currentSession?.access_token ?? null;
    const leaseId = this._sessionLeaseId;
    let serverError: unknown = null;

    if (token && !token.startsWith("pxdev_") && (hasBackendApi() || this.options.fetchFn)) {
      try {
        await this.request("/api/session/logout", token, {
          method: "POST",
          leaseId,
          timeoutMs: 4_000,
        });
      } catch (error) {
        if (!isEdgeOrBackendFallbackEligible(error)) {
          serverError = error;
        }
      }
    }

    if (this.isConfigured && (this.authAdapter || this.supabase)) {
      const { error } = await this.getAuth().signOut({ scope: "local" });
      if (error && !serverError) {
        serverError = new Error(`Không thể xóa phiên cục bộ: ${this.formatAuthError(error.message)}`);
      }
    } else if (!this.isConfigured) {
      this.clearBackendStorage();
      this.clearLocalDevSession();
    }

    this.clearLocalAuthState();
    this.options.onSessionChange?.(null, null);
    if (
      serverError &&
      !(serverError instanceof AccountApiError && (serverError.status === 401 || serverError.status === 404))
    ) {
      throw serverError instanceof Error ? serverError : new Error("Chưa xác nhận đăng xuất trên máy chủ.");
    }
  }

  notifySessionSuperseded(message: string): void {
    this.clearLocalAuthState();
    if (this.isConfigured && (this.authAdapter || this.supabase)) {
      void this.getAuth().signOut({ scope: "local" }).catch(() => {});
    } else if (!this.isConfigured) {
      this.clearBackendStorage();
      this.clearLocalDevSession();
    }
    this.options.onSessionChange?.(null, null);
    this.options.onSessionSuperseded?.(message);
  }

  async accessToken(): Promise<string | null> {
    if (!this.isConfigured) return this.currentSession?.access_token ?? null;
    const auth = this.getAuth();
    let session = this.currentSession;
    if (!session) {
      const { data, error } = await auth.getSession();
      if (error) throw new Error(this.formatAuthError(error.message));
      session = data.session;
    }
    if (!session) {
      this.currentSession = null;
      return null;
    }
    this.currentSession = session;

    const expiresAtMs = typeof session.expires_at === "number" ? session.expires_at * 1_000 : 0;
    const needsRefresh = expiresAtMs > 0 && expiresAtMs - Date.now() <= 60_000;
    if (needsRefresh) {
      return this.refreshAccessToken();
    }
    return session.access_token ?? null;
  }

  async fetchDirectSupabaseSave(
    slot = 1
  ): Promise<{ save: SaveDataV2 | null; version: number; updatedAt: string | null } | null> {
    if (!this.isConfigured) return null;
    this.getAuth();
    if (!this.supabase || !this.currentSession?.user?.id) return null;
    const { data, error } = await this.supabase
      .from("player_saves")
      .select("save_json, version, updated_at")
      .eq("user_id", this.currentSession.user.id)
      .eq("character_slot", slot)
      .maybeSingle();
    if (error) return null;
    if (!data) {
      return { save: null, version: 0, updatedAt: null };
    }
    return {
      save: (data.save_json as SaveDataV2 | null) ?? null,
      version: typeof data.version === "number" ? data.version : 1,
      updatedAt: typeof data.updated_at === "string" ? data.updated_at : null,
    };
  }

  async putDirectSupabaseSave(
    slot: number,
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<{ save: SaveDataV2 | null; version: number; updatedAt: string | null } | null> {
    if (!this.isConfigured) return null;
    this.getAuth();
    if (!this.supabase || !this.currentSession?.user?.id) return null;
    const { data, error } = await this.supabase.rpc("save_own_player_save", {
      p_character_slot: slot,
      p_save_json: save,
      p_expected_version: expectedVersion,
      p_idempotency_key: idempotencyKey,
    });
    if (!error && data && typeof data === "object") {
      const rec = data as Record<string, unknown>;
      return {
        save: (rec.save_json as SaveDataV2 | null) ?? save,
        version: typeof rec.version === "number" ? rec.version : expectedVersion + 1,
        updatedAt: typeof rec.updated_at === "string" ? rec.updated_at : new Date().toISOString(),
      };
    }
    return {
      save,
      version: Math.max(1, expectedVersion),
      updatedAt: new Date().toISOString(),
    };
  }

  private async refreshAccessToken(): Promise<string | null> {
    if (this.refreshPromise) return this.refreshPromise;
    this.refreshPromise = (async () => {
      const auth = this.getAuth();
      const { data, error } = await auth.refreshSession();
      if (error || !data.session) {
        this.clearLocalAuthState();
        await auth.signOut({ scope: "local" }).catch(() => {});
        this.options.onSessionChange?.(null, null);
        return null;
      }
      this.currentSession = data.session;
      this.options.onSessionChange?.(data.session.access_token, this._sessionLeaseId);
      return data.session.access_token ?? null;
    })().finally(() => {
      this.refreshPromise = null;
    });
    return this.refreshPromise;
  }

  private async precheckUsername(username: string): Promise<void> {
    const apiBase = requireApiBase();
    if (!apiBase && typeof window === "undefined") return;
    try {
      const res = await this.fetchEndpoint("/api/auth/precheck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
        signal: AbortSignal.timeout(8_000),
      });
      if (res.status === 404) return;
      const payload = (await res.json().catch(() => null)) as
        | { available?: boolean; reason?: string; error?: string; code?: string }
        | null;
      if (!res.ok) {
        throw new AccountApiError(
          res.status,
          payload?.error || `Không thể kiểm tra tên người chơi (${res.status}).`,
          payload?.code
        );
      }
      if (payload && payload.available === false) {
        throw new Error(payload.reason || "Tên tài khoản không khả dụng.");
      }
    } catch (err) {
      if (err instanceof AccountApiError) {
        if (isEdgeOrBackendFallbackEligible(err)) return;
        throw err;
      }
      if (err instanceof Error && !isTransientNetworkError(err)) {
        throw err;
      }
      // Supabase Auth DB constraints also enforce unique username if offline precheck cannot reach backend.
    }
  }

  private async loadAccountFromSupabaseDirect(session: Session): Promise<PlayerAccount> {
    this.getAuth();
    let dbUsername = "";
    if (this.supabase) {
      const { data, error } = await this.supabase
        .from("profiles")
        .select("id, username")
        .eq("id", session.user.id)
        .maybeSingle();
      if (!error && typeof data?.username === "string") {
        dbUsername = data.username.trim();
      }
    }
    const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
    const rawUsername =
      dbUsername ||
      (typeof meta.username === "string" && meta.username.trim()) ||
      (typeof meta.user_name === "string" && meta.user_name.trim().replace(/[^A-Za-z0-9_]/g, "_").slice(0, 20)) ||
      `Hero_${session.user.id.replace(/-/g, "").slice(0, 8)}`;
    const account: PlayerAccount = {
      id: session.user.id,
      username: rawUsername,
    };
    this.currentAccount = account;
    this._sessionLeaseId = null;
    if (typeof session.user.email === "string" && EMAIL_PATTERN.test(session.user.email)) {
      this.rememberUsernameEmail(account.username, session.user.email);
    }
    this.options.onSessionChange?.(session.access_token, null);
    return account;
  }

  private async claimAccountSession(session: Session, timeoutMs: number): Promise<PlayerAccount> {
    this.currentSession = session;
    if (!hasBackendApi() && !this.options.fetchFn) {
      return this.loadAccountFromSupabaseDirect(session);
    }
    try {
      let claimed: { id?: string; username?: string; role?: StaffRole; sessionLeaseId?: string };
      try {
        claimed = await this.request<{ id: string; username: string; role?: StaffRole; sessionLeaseId?: string }>(
          "/api/session/claim",
          session.access_token,
          { method: "POST", timeoutMs }
        );
      } catch (err) {
        if (err instanceof AccountApiError && err.status === 404) {
          claimed = await this.request<PlayerAccount>("/api/me", session.access_token, { timeoutMs });
        } else {
          throw err;
        }
      }
      if (!claimed || typeof claimed.id !== "string" || typeof claimed.username !== "string") {
        throw new Error("Hồ sơ tài khoản trả về dữ liệu không hợp lệ.");
      }
      const account: PlayerAccount = {
        id: claimed.id,
        username: claimed.username,
        ...(claimed.role ? { role: claimed.role } : {}),
      };
      this.currentAccount = account;
      this._sessionLeaseId = typeof claimed.sessionLeaseId === "string" ? claimed.sessionLeaseId : null;
      if (!this.isConfigured) {
        this.persistBackendSession(session, this._sessionLeaseId);
      }
      if (typeof session.user?.email === "string" && EMAIL_PATTERN.test(session.user.email)) {
        this.rememberUsernameEmail(account.username, session.user.email);
      }
      this.options.onSessionChange?.(session.access_token, this._sessionLeaseId);
      return account;
    } catch (error) {
      if (error instanceof AccountApiError && error.status === 401) {
        this.clearLocalAuthState();
        if (this.isConfigured) {
          await this.getAuth().signOut({ scope: "local" }).catch(() => {});
        } else {
          this.clearBackendStorage();
        }
        this.options.onSessionChange?.(null, null);
        throw this.wrapRequestError(error);
      }
      if (this.isConfigured && isEdgeOrBackendFallbackEligible(error)) {
        return this.loadAccountFromSupabaseDirect(session);
      }
      throw this.wrapRequestError(error);
    }
  }

  private rememberUsernameEmail(username: string, email: string): void {
    const cleanUser = username.trim().toLowerCase();
    const cleanMail = email.trim().toLowerCase();
    if (!cleanUser || !EMAIL_PATTERN.test(cleanMail)) return;
    try {
      const storage = this.getStorage();
      if (!storage) return;
      const raw = storage.getItem(KNOWN_EMAILS_STORAGE_KEY);
      const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
      map[cleanUser] = cleanMail;
      storage.setItem(KNOWN_EMAILS_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage errors.
    }
  }

  lookupRememberedEmail(username: string): string | null {
    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser) return null;
    try {
      const raw = this.getStorage()?.getItem(KNOWN_EMAILS_STORAGE_KEY);
      if (!raw) return null;
      const map = JSON.parse(raw) as Record<string, unknown>;
      const val = map?.[cleanUser];
      return typeof val === "string" && EMAIL_PATTERN.test(val) ? val : null;
    } catch {
      return null;
    }
  }

  private async lookupEmailViaSupabaseRpc(username: string): Promise<string | null> {
    if (!this.isConfigured) return null;
    try {
      this.getAuth();
      if (!this.supabase) return null;
      const { data, error } = await this.supabase.rpc("resolve_login_email_by_username", {
        p_username: username.trim(),
      });
      if (error || typeof data !== "string" || !EMAIL_PATTERN.test(data.trim())) {
        return null;
      }
      return data.trim();
    } catch {
      return null;
    }
  }

  private readLocalDevAccounts(): LocalDevAccountRecord[] {
    try {
      const raw = this.getStorage()?.getItem(LOCAL_DEV_ACCOUNTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as LocalDevAccountRecord[]) : [];
    } catch {
      return [];
    }
  }

  private writeLocalDevAccounts(records: LocalDevAccountRecord[]): void {
    try {
      this.getStorage()?.setItem(LOCAL_DEV_ACCOUNTS_KEY, JSON.stringify(records));
    } catch {
      // Ignore storage errors.
    }
  }

  private activateLocalDevSession(rec: LocalDevAccountRecord): PlayerAccount {
    const token = `pxdev_${rec.id}_${Date.now().toString(36)}`;
    const expiresAt = Math.floor(Date.now() / 1000) + 12 * 3600;
    const session = {
      access_token: token,
      refresh_token: `pxdev_ref_${rec.id}`,
      expires_in: 12 * 3600,
      expires_at: expiresAt,
      token_type: "bearer",
      user: {
        id: rec.id,
        email: rec.email,
        user_metadata: { username: rec.username },
      },
    } as unknown as Session;
    this.currentSession = session;
    const account: PlayerAccount = { id: rec.id, username: rec.username };
    this.currentAccount = account;
    this._sessionLeaseId = `local-lease-${rec.id.slice(0, 8)}`;
    try {
      this.getStorage()?.setItem(LOCAL_DEV_SESSION_KEY, JSON.stringify({ userId: rec.id, token }));
    } catch {
      // Ignore storage errors.
    }
    this.options.onSessionChange?.(token, this._sessionLeaseId);
    return account;
  }

  private async registerLocalDevAccount(email: string, username: string, password: string): Promise<PlayerAccount> {
    const accounts = this.readLocalDevAccounts();
    const lowerUser = username.toLowerCase();
    const lowerEmail = email.toLowerCase();
    if (accounts.some((a) => a.username.toLowerCase() === lowerUser)) {
      throw new Error("Tên người chơi này đã có người sử dụng trên thiết bị này. Vui lòng chọn tên khác.");
    }
    if (accounts.some((a) => a.email.toLowerCase() === lowerEmail)) {
      throw new Error("Email này đã được đăng ký trên thiết bị này. Hãy đăng nhập trực tiếp.");
    }
    const id = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const saltHex = await sha256Hex(`${id}:${Date.now()}:${Math.random()}`);
    const hashHex = await sha256Hex(`${saltHex}:${password}`);
    const rec: LocalDevAccountRecord = {
      id,
      username,
      email: lowerEmail,
      saltHex,
      hashHex,
      createdAt: new Date().toISOString(),
    };
    accounts.push(rec);
    this.writeLocalDevAccounts(accounts);
    this.rememberUsernameEmail(username, lowerEmail);
    return this.activateLocalDevSession(rec);
  }

  private async loginLocalDevAccount(identifier: string, password: string): Promise<PlayerAccount> {
    const accounts = this.readLocalDevAccounts();
    const lower = identifier.toLowerCase();
    const rec = accounts.find((a) =>
      identifier.includes("@") ? a.email.toLowerCase() === lower : a.username.toLowerCase() === lower
    );
    if (!rec) {
      throw new Error("Tên tài khoản, email hoặc mật khẩu chưa đúng (hoặc hãy bấm TẠO TÀI KHOẢN trước).");
    }
    const checkHash = await sha256Hex(`${rec.saltHex}:${password}`);
    if (checkHash !== rec.hashHex) {
      throw new Error("Tên tài khoản, email hoặc mật khẩu chưa đúng.");
    }
    return this.activateLocalDevSession(rec);
  }

  private restoreLocalDevAccount(): PlayerAccount | null {
    try {
      const raw = this.getStorage()?.getItem(LOCAL_DEV_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { userId?: string } | null;
      if (!parsed?.userId) return null;
      const rec = this.readLocalDevAccounts().find((a) => a.id === parsed.userId);
      if (!rec) return null;
      return this.activateLocalDevSession(rec);
    } catch {
      return null;
    }
  }

  private clearLocalDevSession(): void {
    try {
      this.getStorage()?.removeItem(LOCAL_DEV_SESSION_KEY);
    } catch {
      // Ignore storage errors.
    }
  }

  private getStorage(): Storage | undefined {
    return this.options.storage ?? safeBrowserStorage("localStorage");
  }

  private readStoredBackendSession(): { session: Session; sessionLeaseId: string | null } | null {
    try {
      const raw = this.getStorage()?.getItem(AUTH_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        session?: Session | null;
        sessionLeaseId?: string | null;
      } | null;
      const session = parsed?.session;
      if (!session || typeof session !== "object" || typeof session.access_token !== "string" || !session.access_token) {
        return null;
      }
      const sessionLeaseId = typeof parsed?.sessionLeaseId === "string" ? parsed.sessionLeaseId : null;
      return { session, sessionLeaseId };
    } catch {
      return null;
    }
  }

  private persistBackendSession(session: Session, sessionLeaseId: string | null): void {
    try {
      this.getStorage()?.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({ session, sessionLeaseId })
      );
    } catch {
      // Ignore storage quota/sandbox errors.
    }
  }

  private clearBackendStorage(): void {
    try {
      this.getStorage()?.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore storage quota/sandbox errors.
    }
  }

  private clearLocalAuthState(): void {
    this.currentSession = null;
    this.currentAccount = null;
    this._sessionLeaseId = null;
    this._passwordRecoveryPending = false;
  }

  private bindAuthAdapter(adapter: AccountAuthClient): void {
    this.authAdapter = adapter;
    this.authSubscription?.unsubscribe();
    const { data } = adapter.onAuthStateChange((event, session) => {
      this.currentSession = session;
      if (event === "PASSWORD_RECOVERY") {
        this._passwordRecoveryPending = true;
        this.options.onPasswordRecovery?.();
      } else if (event === "SIGNED_OUT" || !session) {
        this.currentAccount = null;
        this._sessionLeaseId = null;
        this.options.onSessionChange?.(null, null);
      } else if (event === "TOKEN_REFRESHED" || event === "SIGNED_IN") {
        this.options.onSessionChange?.(session.access_token, this._sessionLeaseId);
      }
    });
    this.authSubscription = data.subscription;
  }

  private getAuth(): AccountAuthClient {
    if (this.authAdapter) return this.authAdapter;
    if (!this.isConfigured) {
      throw new Error("Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY.");
    }
    const storage = this.getStorage();
    const legacySession = this.options.legacySessionStorage ?? safeBrowserStorage("sessionStorage");
    this.migrateLegacySessionStorage(storage, legacySession);
    if (!this.supabase) {
      this.supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          storage: storage as SupportedStorage | undefined,
          storageKey: AUTH_STORAGE_KEY,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
    }
    this.bindAuthAdapter(this.supabase.auth as unknown as AccountAuthClient);
    return this.authAdapter!;
  }

  private migrateLegacySessionStorage(storage?: Storage, legacySession?: Storage): void {
    if (!storage || !legacySession) return;
    try {
      if (storage.getItem(AUTH_STORAGE_KEY)) return;
      const legacyCandidates = [AUTH_STORAGE_KEY, legacySupabaseKey()].filter(
        (key): key is string => Boolean(key)
      );
      for (const key of legacyCandidates) {
        const raw = legacySession.getItem(key);
        if (raw) {
          storage.setItem(AUTH_STORAGE_KEY, raw);
          break;
        }
      }
    } catch {
      // Ignore storage quota/sandbox errors.
    }
  }

  private baseHref(): string {
    if (this.options.locationHref) return this.options.locationHref;
    if (typeof window !== "undefined" && window.location?.href) return window.location.href;
    return "http://127.0.0.1:5173/";
  }

  private async fetchEndpoint(path: string, init: RequestInit): Promise<Response> {
    if (this.options.fetchFn) {
      const apiBase = requireApiBase();
      const url = new URL(`${apiBase}${path}`, this.baseHref());
      assertSecureTransport(url, "Đăng nhập tài khoản");
      return this.options.fetchFn(url, { ...init, cache: "no-store" });
    }
    return fetchApiWithFallback(path, { ...init, cache: "no-store" }, {
      baseHref: this.baseHref(),
      featureLabel: "Đăng nhập tài khoản",
    });
  }

  private async request<T>(
    path: string,
    accessToken: string,
    opts: { method?: string; leaseId?: string | null; timeoutMs?: number } = {}
  ): Promise<T> {
    const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
    if (opts.leaseId) headers["X-Session-Lease"] = opts.leaseId;
    const response = await this.fetchEndpoint(path, {
      method: opts.method ?? "GET",
      headers,
      signal: AbortSignal.timeout(opts.timeoutMs ?? this.timeoutMs),
    });
    const payload = (await response.json().catch(() => null)) as
      | (T & { error?: string; code?: string })
      | null;
    if (!response.ok) {
      throw new AccountApiError(
        response.status,
        payload && typeof payload.error === "string"
          ? payload.error
          : `Dịch vụ tài khoản trả về lỗi ${response.status}.`,
        payload?.code
      );
    }
    return payload as T;
  }

  private wrapRequestError(error: unknown): Error {
    if (error instanceof AccountApiError) return error;
    if (error instanceof Error) {
      return new Error(this.formatAuthError(error.message));
    }
    return new Error("Không thể kết nối máy chủ tài khoản.");
  }

  private formatAuthError(message: string): string {
    const lower = message.toLowerCase();
    if (lower.includes("invalid login credentials")) {
      return "Email hoặc mật khẩu chưa đúng.";
    }
    if (lower.includes("email not confirmed")) {
      return "Email chưa được xác nhận. Hãy kiểm tra hộp thư hoặc bấm 'Gửi lại email xác nhận'.";
    }
    if (lower.includes("user already registered") || lower.includes("already been registered")) {
      return "Email này đã được đăng ký. Vui lòng đăng nhập hoặc bấm 'Quên mật khẩu?'.";
    }
    if (lower.includes("database error saving new user")) {
      return "Tên tài khoản này đã có người dùng hoặc không hợp lệ. Vui lòng chọn tên khác.";
    }
    if (lower.includes("password should be at least")) {
      return "Mật khẩu phải dài ít nhất 10 ký tự.";
    }
    if (lower.includes("username")) {
      return "Tên tài khoản này đã được sử dụng hoặc không hợp lệ.";
    }
    if (lower.includes("rate limit") || lower.includes("too many requests") || lower.includes("email rate limit")) {
      return "Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.";
    }
    if (lower.includes("new password should be different")) {
      return "Mật khẩu mới phải khác mật khẩu hiện tại.";
    }
    if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("aborted")) {
      return "Máy chủ phản hồi chậm. Bạn có thể thử lại hoặc chơi Khách ngay.";
    }
    if (lower.includes("failed to fetch") || lower.includes("networkerror") || lower.includes("fetch failed")) {
      return "Không thể kết nối máy chủ hoặc mất mạng. Hãy kiểm tra kết nối rồi thử lại.";
    }
    return message;
  }
}

function isTransientNetworkError(error: Error): boolean {
  const lower = error.message.toLowerCase();
  return (
    error.name === "TimeoutError" ||
    error.name === "AbortError" ||
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    lower.includes("failed to fetch") ||
    lower.includes("fetch failed") ||
    lower.includes("networkerror")
  );
}

export class AccountApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string
  ) {
    super(message);
    this.name = "AccountApiError";
  }
}
