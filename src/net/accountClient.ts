export interface PlayerAccount {
  username: string;
}

interface AccountSession extends PlayerAccount {
  token: string;
  expiresAt: number;
}

const SESSION_KEY = "pixtel_account_session_v1";
const ACCOUNT_API_BASE = (import.meta.env.VITE_ACCOUNT_API_URL ?? "").replace(/\/+$/, "");

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

export class AccountClient {
  private session: AccountSession | null = null;

  get account(): PlayerAccount | null {
    return this.session ? { username: this.session.username } : null;
  }

  async restore(): Promise<PlayerAccount | null> {
    let raw: string | null;
    try {
      raw = window.sessionStorage.getItem(SESSION_KEY);
    } catch {
      throw new Error("Trình duyệt không cho phép lưu phiên đăng nhập an toàn.");
    }
    if (!raw) return null;
    let saved: AccountSession;
    try {
      saved = JSON.parse(raw) as AccountSession;
    } catch {
      this.clearLocalSession();
      return null;
    }
    if (
      typeof saved.token !== "string" ||
      typeof saved.username !== "string" ||
      typeof saved.expiresAt !== "number" ||
      saved.expiresAt <= Date.now()
    ) {
      this.clearLocalSession();
      return null;
    }

    this.session = saved;
    try {
      const account = await this.request<PlayerAccount>("/api/auth/me");
      this.session = { ...saved, username: account.username };
      return this.account;
    } catch (error) {
      this.clearLocalSession();
      if (error instanceof AccountApiError && error.status === 401) {
        return null;
      }
      throw error;
    }
  }

  register(username: string, password: string): Promise<PlayerAccount> {
    return this.authenticate("/api/auth/register", username, password);
  }

  login(username: string, password: string): Promise<PlayerAccount> {
    return this.authenticate("/api/auth/login", username, password);
  }

  async logout(): Promise<void> {
    try {
      await this.request("/api/auth/logout", { method: "POST" });
    } finally {
      this.clearLocalSession();
    }
  }

  private async authenticate(
    endpoint: string,
    username: string,
    password: string
  ): Promise<PlayerAccount> {
    const result = await this.request<AccountSession>(endpoint, {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    this.session = result;
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(result));
    } catch {
      this.session = null;
      throw new Error("Không thể lưu phiên đăng nhập trong bộ nhớ phiên của trình duyệt.");
    }
    return this.account!;
  }

  private clearLocalSession() {
    this.session = null;
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      throw new Error("Không thể xóa phiên đăng nhập khỏi trình duyệt.");
    }
  }

  private async request<T = void>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${ACCOUNT_API_BASE}${path}`;
    const target = new URL(url, window.location.href);
    if (
      target.protocol !== "https:" &&
      !isLoopbackHost(window.location.hostname) &&
      !isLoopbackHost(target.hostname)
    ) {
      throw new Error("Đăng nhập yêu cầu kết nối HTTPS để bảo vệ mật khẩu.");
    }

    const headers = new Headers(options.headers);
    if (options.body) headers.set("Content-Type", "application/json");
    if (this.session?.token) headers.set("Authorization", `Bearer ${this.session.token}`);
    const response = await fetch(target, {
      ...options,
      headers,
      cache: "no-store",
      signal: options.signal ?? AbortSignal.timeout(8_000),
    });
    if (response.status === 204) return undefined as T;
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    if (!response.ok) {
      throw new AccountApiError(
        response.status,
        payload?.error ?? `Dịch vụ tài khoản trả về lỗi ${response.status}.`
      );
    }
    return payload as T;
  }
}

export class AccountApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "AccountApiError";
  }
}
