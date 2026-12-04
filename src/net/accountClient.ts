import { createClient, type Session, type SupabaseClient, type SupportedStorage } from "@supabase/supabase-js";
import { assertSecureTransport, requireApiBase, resolveAuthRedirectUrl } from "../config/api";
import { isProfanePlayerName } from "../utils/playerName";

export interface PlayerAccount {
  id: string;
  username: string;
}

export interface AccountAuthChangeSubscription {
  unsubscribe(): void;
}

export interface AccountAuthClient {
  getSession(): Promise<{ data: { session: Session | null }; error: { message: string } | null }>;
  refreshSession(): Promise<{ data: { session: Session | null }; error: { message: string } | null }>;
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
const SUPABASE_ANON_KEY = rawEnv?.VITE_SUPABASE_ANON_KEY?.trim() ?? "";
const AUTH_STORAGE_KEY = "pixtel_supabase_auth_v1";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

  get sessionLeaseId(): string | null {
    return this._sessionLeaseId;
  }

  get isPasswordRecoveryPending(): boolean {
    return this._passwordRecoveryPending;
  }

  get isConfigured(): boolean {
    return Boolean(this.options.authClient || (SUPABASE_URL && SUPABASE_ANON_KEY));
  }

  dispose(): void {
    this.authSubscription?.unsubscribe();
    this.authSubscription = null;
  }

  async restore(): Promise<PlayerAccount | null> {
    if (!this.isConfigured) return null;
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
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      throw new Error("Vui lòng nhập địa chỉ email hợp lệ.");
    }
    if (!/^[A-Za-z0-9_]{3,20}$/.test(cleanUsername)) {
      throw new Error("Tên hiển thị phải dài 3–20 ký tự, chỉ gồm chữ, số hoặc _.");
    }
    if (isProfanePlayerName(cleanUsername)) {
      throw new Error("Tên hiển thị chứa từ ngữ không phù hợp. Hãy chọn tên lịch sự hơn.");
    }
    if (password.length < 10 || password.length > 128) {
      throw new Error("Mật khẩu phải dài 10–128 ký tự.");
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
    if (!data.session) return null;
    return this.claimAccountSession(data.session, this.timeoutMs);
  }

  async login(email: string, password: string): Promise<PlayerAccount> {
    const cleanEmail = email.trim();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      throw new Error("Vui lòng nhập địa chỉ email hợp lệ.");
    }
    if (!password) {
      throw new Error("Vui lòng nhập mật khẩu.");
    }
    const { data, error } = await this.getAuth().signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) throw new Error(this.formatAuthError(error.message));
    if (!data.session) throw new Error("Không tạo được phiên đăng nhập. Vui lòng thử lại.");
    return this.claimAccountSession(data.session, this.timeoutMs);
  }

  async requestPasswordReset(email: string): Promise<void> {
    const cleanEmail = email.trim();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      throw new Error("Vui lòng nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.");
    }
    const { error } = await this.getAuth().resetPasswordForEmail(cleanEmail, {
      redirectTo: resolveAuthRedirectUrl(this.options.locationHref),
    });
    if (error) throw new Error(this.formatAuthError(error.message));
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

    if (token) {
      try {
        await this.request("/api/session/logout", token, {
          method: "POST",
          leaseId,
          timeoutMs: 4_000,
        });
      } catch (error) {
        serverError = error;
      }
    }

    if (this.authAdapter || this.supabase) {
      const { error } = await this.getAuth().signOut({ scope: "local" });
      if (error && !serverError) {
        serverError = new Error(`Không thể xóa phiên cục bộ: ${this.formatAuthError(error.message)}`);
      }
    }

    this.clearLocalAuthState();
    this.options.onSessionChange?.(null, null);
    if (serverError && !(serverError instanceof AccountApiError && (serverError.status === 401 || serverError.status === 404))) {
      throw serverError instanceof Error ? serverError : new Error("Chưa xác nhận đăng xuất trên máy chủ.");
    }
  }

  notifySessionSuperseded(message: string): void {
    this.clearLocalAuthState();
    if (this.authAdapter || this.supabase) {
      void this.getAuth().signOut({ scope: "local" }).catch(() => {});
    }
    this.options.onSessionChange?.(null, null);
    this.options.onSessionSuperseded?.(message);
  }

  async accessToken(): Promise<string | null> {
    if (!this.isConfigured) return null;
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
      const url = new URL(`${apiBase}/api/auth/precheck`, this.baseHref());
      assertSecureTransport(url, "Kiểm tra đăng ký");
      const doFetch = this.options.fetchFn ?? fetch;
      const res = await doFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
        cache: "no-store",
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
        throw new Error(payload.reason || "Tên hiển thị không khả dụng.");
      }
    } catch (err) {
      if (err instanceof AccountApiError) throw err;
      if (err instanceof Error && !isTransientNetworkError(err)) {
        throw err;
      }
      // When the API is temporarily unreachable during registration precheck, Supabase Auth still enforces uniqueness cleanly.
    }
  }

  private async claimAccountSession(session: Session, timeoutMs: number): Promise<PlayerAccount> {
    this.currentSession = session;
    try {
      let claimed: { id?: string; username?: string; sessionLeaseId?: string };
      try {
        claimed = await this.request<{ id: string; username: string; sessionLeaseId?: string }>(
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
      const account: PlayerAccount = { id: claimed.id, username: claimed.username };
      this.currentAccount = account;
      this._sessionLeaseId = typeof claimed.sessionLeaseId === "string" ? claimed.sessionLeaseId : null;
      this.options.onSessionChange?.(session.access_token, this._sessionLeaseId);
      return account;
    } catch (error) {
      if (error instanceof AccountApiError && error.status === 401) {
        this.clearLocalAuthState();
        await this.getAuth().signOut({ scope: "local" }).catch(() => {});
        this.options.onSessionChange?.(null, null);
      }
      throw this.wrapRequestError(error);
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
    const storage = this.options.storage ?? safeBrowserStorage("localStorage");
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
      // Ignore storage quota/sandbox errors during migration.
    }
  }

  private baseHref(): string {
    if (this.options.locationHref) return this.options.locationHref;
    if (typeof window !== "undefined" && window.location?.href) return window.location.href;
    return "http://127.0.0.1:5173/";
  }

  private async request<T>(
    path: string,
    accessToken: string,
    opts: { method?: string; leaseId?: string | null; timeoutMs?: number } = {}
  ): Promise<T> {
    const apiBase = requireApiBase();
    const url = new URL(`${apiBase}${path}`, this.baseHref());
    assertSecureTransport(url, "Đăng nhập tài khoản");
    const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
    if (opts.leaseId) headers["X-Session-Lease"] = opts.leaseId;
    const doFetch = this.options.fetchFn ?? fetch;
    const response = await doFetch(url, {
      method: opts.method ?? "GET",
      headers,
      cache: "no-store",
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
      return "Email này đã được đăng ký. Vui lòng đăng nhập hoặc đặt lại mật khẩu.";
    }
    if (lower.includes("database error saving new user")) {
      return "Tên người chơi này đã có người dùng hoặc không hợp lệ. Vui lòng chọn tên khác.";
    }
    if (lower.includes("password should be at least")) {
      return "Mật khẩu phải dài ít nhất 10 ký tự.";
    }
    if (lower.includes("username")) {
      return "Tên người chơi này đã được sử dụng hoặc không hợp lệ.";
    }
    if (lower.includes("rate limit") || lower.includes("too many requests") || lower.includes("email rate limit")) {
      return "Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.";
    }
    if (lower.includes("new password should be different")) {
      return "Mật khẩu mới phải khác mật khẩu hiện tại.";
    }
    if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("aborted")) {
      return "Máy chủ đang khởi động hoặc phản hồi chậm (~30–60 giây). Bạn có thể thử lại hoặc chơi Khách ngay.";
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
