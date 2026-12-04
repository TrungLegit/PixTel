import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { hasBackendApi, requireApiBase } from "../config/api";

import type { StaffRole } from "./mailboxTypes";

export interface PlayerAccount {
  id: string;
  username: string;
  role?: StaffRole;
}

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
      options: {
        data: { username },
        emailRedirectTo: window.location.origin + import.meta.env.BASE_URL,
      },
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

  async isSupabaseGitHubProviderEnabled(): Promise<boolean> {
    if (!this.isConfigured) return false;
    try {
      const res = await fetch(`${SUPABASE_URL.replace(/\/+$/, "")}/auth/v1/settings`, {
        headers: { apikey: SUPABASE_ANON_KEY },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return false;
      const payload = (await res.json().catch(() => null)) as
        | { external?: { github?: boolean } }
        | null;
      return payload?.external?.github === true;
    } catch {
      return false;
    }
  }

  async loginWithGitHub(redirectTo?: string): Promise<void> {
    const enabled = await this.isSupabaseGitHubProviderEnabled();
    if (!enabled) {
      throw new Error(
        "Chưa bật GitHub OAuth Provider trên Supabase (Authentication → Providers → GitHub đang TẮT) và chưa cấu hình máy chủ Backend GitHub OAuth (VITE_API_URL + GITHUB_OAUTH_CLIENT_ID)."
      );
    }
    const { error } = await this.getClient().auth.signInWithOAuth({
      provider: "github",
      options: {
        redirectTo: redirectTo ?? `${window.location.origin}${window.location.pathname}`,
      },
    });
    if (error) throw new Error(this.formatAuthError(error.message));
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

  private async loadAccountFromSupabaseDirect(session: Session): Promise<PlayerAccount> {
    const { data, error } = await this.getClient()
      .from("profiles")
      .select("id, username")
      .eq("id", session.user.id)
      .maybeSingle();
    if (error) {
      throw new Error(`Không thể tải hồ sơ người chơi từ Supabase: ${error.message}`);
    }
    const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
    const rawUsername =
      (typeof data?.username === "string" && data.username.trim()) ||
      (typeof meta.username === "string" && meta.username.trim()) ||
      (typeof meta.user_name === "string" && meta.user_name.trim().replace(/[^A-Za-z0-9_]/g, "_").slice(0, 20)) ||
      `Hero_${session.user.id.replace(/-/g, "").slice(0, 8)}`;
    const account: PlayerAccount = {
      id: session.user.id,
      username: rawUsername,
    };
    this.currentAccount = account;
    return account;
  }

  private async loadAccount(session: Session): Promise<PlayerAccount> {
    this.currentSession = session;
    if (!hasBackendApi()) {
      return this.loadAccountFromSupabaseDirect(session);
    }
    try {
      const account = await this.request<PlayerAccount>("/api/me", session.access_token);
      if (!account || typeof account.id !== "string" || typeof account.username !== "string") {
        throw new Error("Hồ sơ tài khoản trả về dữ liệu không hợp lệ.");
      }
      this.currentAccount = account;
      return account;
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

  private async request<T>(path: string, accessToken: string): Promise<T> {
    const apiBase = requireApiBase();
    const url = new URL(`${apiBase}${path}`, window.location.href);
    if (
      url.protocol !== "https:" &&
      !isLoopbackHost(window.location.hostname) &&
      !isLoopbackHost(url.hostname)
    ) {
      throw new Error("Đăng nhập yêu cầu kết nối HTTPS để bảo vệ phiên.");
    }
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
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
