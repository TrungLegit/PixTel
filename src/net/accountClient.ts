import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";

export interface PlayerAccount {
  id: string;
  username: string;
  needsUsername?: boolean;
}

const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? "";

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

export class AccountClient {
  private client: SupabaseClient | null = null;
  private currentSession: Session | null = null;
  private currentAccount: PlayerAccount | null = null;

  get account(): PlayerAccount | null {
    return this.currentAccount;
  }

  get isConfigured(): boolean {
    return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
  }

  async restore(): Promise<PlayerAccount | null> {
    if (!this.isConfigured) return null;
    const { data, error } = await this.getClient().auth.getSession();
    if (error) throw new Error(`Không thể khôi phục phiên Supabase: ${error.message}`);
    if (!data.session) return null;
    return this.loadAccount(data.session);
  }

  async register(email: string, username: string, password: string): Promise<PlayerAccount | null> {
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
      throw new Error("Tên hiển thị phải dài 3–20 ký tự, chỉ gồm chữ, số hoặc _.");
    }
    const { data, error } = await this.getClient().auth.signUp({
      email: email.trim(),
      password,
      options: { data: { username } },
    });
    if (error) throw new Error(this.formatAuthError(error.message));
    if (!data.session) return null;
    return this.loadAccount(data.session);
  }

  async login(email: string, password: string): Promise<PlayerAccount> {
    const { data, error } = await this.getClient().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw new Error(this.formatAuthError(error.message));
    if (!data.session) throw new Error("Supabase không tạo được phiên đăng nhập.");
    return this.loadAccount(data.session);
  }

  async loginWithGoogle(): Promise<void> {
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { error } = await this.getClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error) throw new Error(this.formatAuthError(error.message));
  }

  async setUsername(username: string): Promise<PlayerAccount> {
    const clean = username.trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(clean)) {
      throw new Error("Tên hiển thị phải dài 3–20 ký tự, chỉ gồm chữ, số hoặc _.");
    }
    const token = await this.accessToken();
    if (!token) throw new Error("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.");
    const account = await this.request<{ id: string; username: string }>("/api/me/username", token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: clean }),
    });
    this.currentAccount = { id: account.id, username: account.username };
    return this.currentAccount;
  }

  async logout(): Promise<void> {
    if (this.client) {
      const { error } = await this.client.auth.signOut({ scope: "local" });
      if (error) throw new Error(`Không thể đăng xuất khỏi Supabase: ${error.message}`);
    }
    this.currentSession = null;
    this.currentAccount = null;
  }

  async accessToken(): Promise<string | null> {
    if (!this.isConfigured) return null;
    const { data, error } = await this.getClient().auth.getSession();
    if (error) throw new Error(`Không thể đọc phiên Supabase: ${error.message}`);
    this.currentSession = data.session;
    return data.session?.access_token ?? null;
  }

  private async loadAccount(session: Session): Promise<PlayerAccount> {
    this.currentSession = session;
    try {
      const account = await this.request<{ id: string; username: string | null; needsUsername?: boolean }>(
        "/api/me",
        session.access_token
      );
      if (!account || typeof account.id !== "string") {
        throw new Error("Hồ sơ tài khoản trả về dữ liệu không hợp lệ.");
      }
      if (account.needsUsername || !account.username) {
        this.currentAccount = { id: account.id, username: "", needsUsername: true };
        return this.currentAccount;
      }
      this.currentAccount = { id: account.id, username: account.username };
      return this.currentAccount;
    } catch (error) {
      if (error instanceof AccountApiError && error.status === 401) {
        await this.getClient().auth.signOut({ scope: "local" });
        this.currentSession = null;
        this.currentAccount = null;
      }
      throw error;
    }
  }

  private getClient(): SupabaseClient {
    if (!this.isConfigured) {
      throw new Error("Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY.");
    }
    if (!this.client) {
      this.client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          storage: window.sessionStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
    }
    return this.client;
  }

  private async request<T>(path: string, accessToken: string, init: RequestInit = {}): Promise<T> {
    const url = new URL(`${API_BASE}${path}`, window.location.href);
    if (
      url.protocol !== "https:" &&
      !isLoopbackHost(window.location.hostname) &&
      !isLoopbackHost(url.hostname)
    ) {
      throw new Error("Đăng nhập yêu cầu kết nối HTTPS để bảo vệ phiên.");
    }
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...init.headers,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });
    const payload = (await response.json().catch(() => null)) as
      | (T & { error?: string })
      | null;
    if (!response.ok) {
      throw new AccountApiError(
        response.status,
        payload && typeof payload.error === "string"
          ? payload.error
          : `Dịch vụ tài khoản trả về lỗi ${response.status}.`
      );
    }
    return payload as T;
  }

  private formatAuthError(message: string): string {
    if (message.toLowerCase().includes("username")) {
      return "Tên người chơi này đã được sử dụng hoặc không hợp lệ.";
    }
    return message;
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
