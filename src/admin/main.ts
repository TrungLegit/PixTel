import { ITEMS, RARITY_INFO } from "../data/items";
import { EQUIP_SLOTS, type EquipSlot } from "../data/types";
import { AccountClient, AccountEmailFallbackRequiredError } from "../net/accountClient";
import type {
  AdminAuditLogEntry,
  AdminAuthProvidersResponse,
  AdminItemCatalogEntry,
  AdminItemHolder,
  AdminMeResponse,
  AdminOverviewResponse,
  AdminPendingUsernameConfirm,
  AdminPermission,
  AdminPlayerDetail,
  AdminPlayerSummary,
  AdminSessionInfo,
  ApprovedSuperAdminSummary,
  ItemAuditLogEntry,
  MailAttachmentInput,
  MailboxMessage,
  MailType,
  StaffRole,
} from "../net/mailboxTypes";
import { AdminApiClient } from "./adminClient";

type AdminTab = "overview" | "players" | "items" | "rewards" | "audit" | "sessions";

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function roleBadgeClass(role: string): string {
  if (role === "super_admin") return "super_admin";
  if (role === "admin") return "admin";
  return "mod";
}

function roleBadgeLabel(role: string): string {
  if (role === "super_admin") return "SUPER ADMIN";
  return role.toUpperCase();
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function fmtUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}h ${m}m ${s}s`;
}

class PixTelAdminApp {
  private readonly root: HTMLElement;
  private readonly account = new AccountClient();
  private readonly api = new AdminApiClient(this.account);

  private me: AdminMeResponse | null = null;
  private authLoading = true;
  private authError: string | null = null;
  private authInfo: string | null = null;
  private authProviders: AdminAuthProvidersResponse = {
    adminOAuthEnabled: false,
    oauthProvider: "github",
    oauthProviderLabel: "GitHub OAuth",
    supabaseOAuthEnabled: false,
    approvedSuperAdminCount: 3,
    backendReachable: false,
  };
  private pendingConfirm: AdminPendingUsernameConfirm | null = null;
  private showPassword = false;
  private forgotPasswordMode = false;
  private loginIdentifierDraft = "";

  private activeTab: AdminTab = "overview";
  private tabLoading = false;
  private livePollTimer: number | null = null;
  private livePollInFlight = false;
  private banner: { tone: "good" | "error" | "info"; text: string } | null = null;

  private overview: AdminOverviewResponse | null = null;
  private players: AdminPlayerSummary[] = [];
  private playersTotal = 0;
  private playerSearch = "";
  private playerStatusFilter = "all";
  private inspectedPlayer: AdminPlayerDetail | null = null;

  private items: AdminItemCatalogEntry[] = [];
  private itemSearch = "";
  private itemCategory = "all";
  private itemRarity = "all";
  private inspectedItem: {
    item: AdminItemCatalogEntry;
    holders: AdminItemHolder[];
    history: ItemAuditLogEntry[];
  } | null = null;

  private rewardDeliveries: MailboxMessage[] = [];
  private rewardItemFilter = "";
  private rewardDraft: {
    targetMode: "single" | "group" | "online" | "all";
    recipientsText: string;
    mailType: MailType;
    subject: string;
    body: string;
    expiresInDays: number;
    attachments: MailAttachmentInput[];
  } = {
    targetMode: "single",
    recipientsText: "",
    mailType: "admin",
    subject: "",
    body: "",
    expiresInDays: 14,
    attachments: [],
  };

  private auditLogs: AdminAuditLogEntry[] = [];
  private auditActorFilter = "";
  private auditActionFilter = "";

  private approvedSuperAdmins: ApprovedSuperAdminSummary[] = [];
  private activeSessions: AdminSessionInfo[] = [];

  private getSortedRewardCatalogItems() {
    const categoryRank: Record<string, number> = {
      equipment: 0,
      consumable: 1,
      material: 2,
    };
    return Object.values(ITEMS).sort((a, b) => {
      const ra = categoryRank[a.category] ?? 9;
      const rb = categoryRank[b.category] ?? 9;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name, "vi") || a.id.localeCompare(b.id);
    });
  }

  private renderRewardItemOptions(filterText = this.rewardItemFilter): string {
    const q = filterText.trim().toLowerCase();
    const matched = this.getSortedRewardCatalogItems().filter(
      (it) =>
        !q ||
        it.name.toLowerCase().includes(q) ||
        it.id.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q)
    );
    if (matched.length === 0) {
      return `<option value="" disabled>Không tìm thấy vật phẩm khớp "${esc(filterText)}"</option>`;
    }
    return matched
      .map((it) => `<option value="${esc(it.id)}">[${esc(it.category)}] ${esc(it.name)} (${esc(it.id)})</option>`)
      .join("");
  }

  constructor(root: HTMLElement) {
    this.root = root;
    void this.init();
  }

  private can(perm: AdminPermission): boolean {
    return Boolean(this.me?.permissions.includes(perm));
  }

  private async init() {
    this.authLoading = true;
    this.render();
    try {
      this.authProviders = await this.api.getAuthProviders().catch(() => this.authProviders);

      // Inspect OAuth callback fragment (#admin_code, #admin_confirm, #admin_error)
      const rawHash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
      if (rawHash) {
        const params = new URLSearchParams(rawHash);
        const adminCode = params.get("admin_code");
        const adminConfirm = params.get("admin_confirm");
        const adminError = params.get("admin_error");

        if (adminCode || adminConfirm || adminError) {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }

        if (adminError) {
          this.authError = adminError;
          this.authLoading = false;
          this.render();
          return;
        }

        if (adminConfirm) {
          this.pendingConfirm = {
            confirmToken: adminConfirm,
            providerUserId: Number(params.get("provider_id") ?? 0),
            expectedLogin: params.get("expected") ?? "",
            actualLogin: params.get("actual") ?? "",
            displayName: params.get("name") ?? "Super Admin",
          };
          this.authLoading = false;
          this.render();
          return;
        }

        if (adminCode) {
          const exchanged = await this.api.exchangeCode(adminCode);
          this.me = exchanged.admin;
          this.authLoading = false;
          this.render();
          this.startLivePolling();
          await this.loadActiveTab();
          return;
        }
      }

      if (this.authProviders.backendReachable || this.api.hasBackendServer() || this.account.isConfigured) {
        // 1. Restore existing independent OAuth2 Super Admin session
        if (this.api.hasAdminSessionToken() && (this.authProviders.backendReachable || this.api.hasBackendServer())) {
          try {
            this.me = await this.api.getMe();
            this.authLoading = false;
            this.render();
            this.startLivePolling();
            await this.loadActiveTab();
            return;
          } catch {
            this.api.clearAdminSessionToken();
          }
        }

        // 2. Fallback: Restore Supabase session (Recovery link or Staff/Super Admin account)
        const restored = await this.account.restore().catch(() => null);
        if (
          restored &&
          !this.account.isPasswordRecoveryPending &&
          (this.authProviders.backendReachable || this.api.hasBackendServer())
        ) {
          this.me = await this.api.getMe();
          this.authLoading = false;
          this.render();
          this.startLivePolling();
          await this.loadActiveTab();
          return;
        }
      }
    } catch (error) {
      this.authError = error instanceof Error ? error.message : "Không thể xác thực quyền quản trị.";
      this.me = null;
    }
    this.authLoading = false;
    this.render();
  }

  private async handleSaveBackendUrl(rawUrl: string) {
    this.authError = null;
    this.authInfo = null;
    this.authLoading = true;
    this.render();
    const saved = this.api.setBackendOverride(rawUrl);
    this.authProviders = await this.api.getAuthProviders();
    this.authLoading = false;
    if (this.authProviders.backendReachable) {
      this.authInfo = `✓ Đã kết nối máy chủ (${saved || "PixTel Cloud API"})${
        this.authProviders.adminOAuthEnabled
          ? ` · ${this.authProviders.oauthProviderLabel} đã sẵn sàng!`
          : " · Sẵn sàng đăng nhập bằng tài khoản Quản Trị."
      }`;
    } else if (saved) {
      this.authError = `Không thể kết nối tới "${saved}/api/admin/auth/providers". Hãy kiểm tra máy chủ đang chạy và ALLOWED_ORIGINS cho phép ${window.location.origin}.`;
    } else {
      this.authError = "Không thể kết nối tới PixTel Cloud API mặc định. Vui lòng kiểm tra kết nối mạng.";
    }
    this.render();
  }

  private async handleOAuthSignIn() {
    this.authError = null;
    this.authInfo = null;
    this.authLoading = true;
    this.render();
    this.authProviders = await this.api.getAuthProviders();
    if (!this.authProviders.backendReachable && !this.api.hasBackendServer()) {
      this.authLoading = false;
      this.authError =
        "Chưa kết nối được API quản trị (PixTel Cloud API). Kiểm tra mạng hoặc nhập URL máy chủ Backend tùy chỉnh.";
      this.render();
      return;
    }
    if (this.authProviders.adminOAuthEnabled) {
      window.location.assign(this.api.getOAuthStartUrl());
      return;
    }
    const oauthKind = this.authProviders.oauthProvider === "github" ? "github" : "gitlab";
    if (this.account.isConfigured) {
      const supaEnabled =
        this.authProviders.supabaseOAuthEnabled || (await this.account.isSupabaseOAuthProviderEnabled(oauthKind));
      if (supaEnabled) {
        try {
          await this.account.loginWithOAuth(oauthKind, `${window.location.origin}${window.location.pathname}`);
        } catch (error) {
          this.authError = error instanceof Error ? error.message : `Không thể mở ${this.authProviders.oauthProviderLabel}.`;
          this.authLoading = false;
          this.render();
        }
        return;
      }
    }
    this.authLoading = false;
    this.authError =
      `Máy chủ chưa bật ${this.authProviders.oauthProviderLabel} (ADMIN_OAUTH_CLIENT_ID / SECRET). Vui lòng đăng nhập bằng Tài khoản & Mật khẩu ở form chính.`;
    this.render();
  }

  private async handleConfirmUsername(confirmed: boolean) {
    if (!this.pendingConfirm) return;
    const token = this.pendingConfirm.confirmToken;
    this.authLoading = true;
    this.authError = null;
    this.render();
    try {
      const exchanged = await this.api.confirmUsername(token, confirmed);
      this.pendingConfirm = null;
      this.me = exchanged.admin;
      this.authLoading = false;
      this.banner = {
        tone: "good",
        text: `Đã xác nhận và liên kết tài khoản @${exchanged.admin.providerLogin ?? exchanged.admin.username} cho Super Admin #${exchanged.admin.providerUserId}.`,
      };
      this.render();
      this.startLivePolling();
      await this.loadActiveTab();
    } catch (error) {
      this.pendingConfirm = null;
      this.authError = error instanceof Error ? error.message : "Xác nhận tên tài khoản thất bại.";
      this.authLoading = false;
      this.render();
    }
  }

  private async handleLogin(identifier: string, password: string) {
    this.authError = null;
    this.authInfo = null;
    this.loginIdentifierDraft = identifier;
    this.authLoading = true;
    this.render();
    try {
      this.api.clearAdminSessionToken();
      await this.account.login(identifier, password);
      this.me = await this.api.getMe();
      this.authLoading = false;
      this.render();
      this.startLivePolling();
      await this.loadActiveTab();
    } catch (error) {
      this.me = null;
      this.authError = error instanceof Error ? error.message : "Đăng nhập thất bại.";
      this.authLoading = false;
      this.render();
    }
  }

  private async handleForgotPassword(identifier: string) {
    this.authError = null;
    this.authInfo = null;
    this.loginIdentifierDraft = identifier;
    this.authLoading = true;
    this.render();
    try {
      await this.account.requestPasswordReset(identifier);
      this.forgotPasswordMode = false;
      this.authInfo =
        "✓ Đã gửi email đặt lại mật khẩu! Vui lòng kiểm tra hộp thư đến (hoặc Spam) và mở liên kết để tạo mật khẩu mới.";
    } catch (error) {
      if (error instanceof AccountEmailFallbackRequiredError) {
        this.authError = error.message;
      } else {
        this.authError = error instanceof Error ? error.message : "Không thể gửi yêu cầu đặt lại mật khẩu.";
      }
    } finally {
      this.authLoading = false;
      this.render();
    }
  }

  private async handleCompleteRecovery(newPassword: string, confirmPassword: string) {
    this.authError = null;
    this.authInfo = null;
    if (newPassword !== confirmPassword) {
      this.authError = "Mật khẩu nhập lại không khớp.";
      this.render();
      return;
    }
    this.authLoading = true;
    this.render();
    try {
      await this.account.completePasswordReset(newPassword);
      this.me = await this.api.getMe();
      this.authLoading = false;
      this.render();
      this.startLivePolling();
      await this.loadActiveTab();
    } catch (error) {
      this.me = null;
      this.authError = error instanceof Error ? error.message : "Không thể lưu mật khẩu mới.";
      this.authLoading = false;
      this.render();
    }
  }

  private stopLivePolling() {
    if (this.livePollTimer !== null) {
      window.clearInterval(this.livePollTimer);
      this.livePollTimer = null;
    }
  }

  private startLivePolling() {
    this.stopLivePolling();
    this.livePollTimer = window.setInterval(() => {
      void this.refreshLivePresenceQuietly();
    }, 10_000);
  }

  private isAdminInteractiveOverlayOpen(): boolean {
    if (this.inspectedPlayer || this.inspectedItem) return true;
    const active = document.activeElement as HTMLElement | null;
    if (
      active &&
      this.root.contains(active) &&
      (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT")
    ) {
      return true;
    }
    return Boolean(this.root.querySelector(".modal-backdrop, .drawer-backdrop, [role='dialog']"));
  }

  private async refreshLivePresenceQuietly() {
    if (!this.me || this.tabLoading || this.livePollInFlight) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    if (this.activeTab !== "overview" && this.activeTab !== "players") return;
    if (this.isAdminInteractiveOverlayOpen()) return;
    this.livePollInFlight = true;
    try {
      if (this.activeTab === "overview") {
        this.overview = await this.api.getOverview();
      } else {
        const res = await this.api.listPlayers({
          q: this.playerSearch || undefined,
          status: this.playerStatusFilter !== "all" ? this.playerStatusFilter : undefined,
        });
        this.players = res.players;
        this.playersTotal = res.total;
      }
      if (!this.tabLoading && !this.isAdminInteractiveOverlayOpen()) {
        this.render();
      }
    } catch {
      // Giữ nguyên trạng thái hiện tại nếu polling nền gặp lỗi mạng thoáng qua
    } finally {
      this.livePollInFlight = false;
    }
  }

  private async handleLogout() {
    this.stopLivePolling();
    await this.api.logoutAdminSession().catch(() => {});
    await this.account.logout().catch(() => {});
    this.me = null;
    this.overview = null;
    this.inspectedPlayer = null;
    this.inspectedItem = null;
    this.pendingConfirm = null;
    this.showPassword = false;
    this.forgotPasswordMode = false;
    this.authError = null;
    this.authInfo = null;
    this.banner = null;
    this.render();
  }

  private async switchTab(tab: AdminTab) {
    this.activeTab = tab;
    this.banner = null;
    this.inspectedPlayer = null;
    this.inspectedItem = null;
    this.render();
    await this.loadActiveTab();
  }

  private async loadActiveTab() {
    if (!this.me) return;
    this.tabLoading = true;
    this.render();
    try {
      if (this.activeTab === "overview") {
        this.overview = await this.api.getOverview();
      } else if (this.activeTab === "players") {
        const res = await this.api.listPlayers({
          q: this.playerSearch,
          status: this.playerStatusFilter,
          limit: 100,
        });
        this.players = res.players;
        this.playersTotal = res.total;
      } else if (this.activeTab === "items") {
        const res = await this.api.listItems({
          q: this.itemSearch,
          category: this.itemCategory,
          rarity: this.itemRarity,
        });
        this.items = res.items;
      } else if (this.activeTab === "rewards") {
        const res = await this.api.getRewardHistory();
        this.rewardDeliveries = res.deliveries;
      } else if (this.activeTab === "audit") {
        const res = await this.api.getAuditLogs({
          actor: this.auditActorFilter || undefined,
          action: this.auditActionFilter || undefined,
          limit: 120,
        });
        this.auditLogs = res.logs;
      } else if (this.activeTab === "sessions") {
        const res = await this.api.listSessions();
        this.approvedSuperAdmins = res.approvedSuperAdmins;
        this.activeSessions = res.sessions;
      }
    } catch (error) {
      this.banner = {
        tone: "error",
        text: error instanceof Error ? error.message : "Không thể tải dữ liệu từ máy chủ.",
      };
    } finally {
      this.tabLoading = false;
      this.render();
    }
  }

  private async openPlayerDrawer(userId: string) {
    try {
      this.inspectedPlayer = await this.api.getPlayerDetail(userId);
      this.render();
    } catch (error) {
      this.banner = {
        tone: "error",
        text: error instanceof Error ? error.message : "Không thể tải chi tiết người chơi.",
      };
      this.render();
    }
  }

  private async openItemDrawer(itemId: string) {
    try {
      this.inspectedItem = await this.api.getItemHolders(itemId);
      this.render();
    } catch (error) {
      this.banner = {
        tone: "error",
        text: error instanceof Error ? error.message : "Không thể tải chi tiết vật phẩm.",
      };
      this.render();
    }
  }

  private render() {
    if (!this.me) {
      this.renderAuthGate();
      return;
    }

    const navItems: { id: AdminTab; icon: string; label: string }[] = [
      { id: "overview", icon: "📊", label: "Dashboard & Monitoring" },
      { id: "players", icon: "👥", label: "Player Management" },
      { id: "items", icon: "⚔", label: "Item Management" },
      { id: "rewards", icon: "🎁", label: "Mailbox Rewards" },
      { id: "audit", icon: "📜", label: "Audit Logs" },
      ...(this.can("sessions:manage")
        ? [{ id: "sessions" as const, icon: "🔐", label: "Super Admins & Sessions" }]
        : []),
    ];

    this.root.innerHTML = `
      <div class="admin-shell">
        <aside class="sidebar">
          <div class="brand-row">
            <span class="brand-badge">◈</span>
            <span>PIXTEL GameMaster</span>
          </div>
          <div>
            <div class="nav-section-lbl">Operations</div>
            <div class="nav-list">
              ${navItems
                .map(
                  (n) => `
                <button type="button" class="nav-btn ${this.activeTab === n.id ? "active" : ""}" data-nav="${n.id}">
                  <span>${n.icon}</span>
                  <span>${n.label}</span>
                </button>`
                )
                .join("")}
            </div>
          </div>
          <div class="sidebar-foot">
            <div class="staff-pill">
              <div class="staff-name">${esc(this.me.displayName ? `${this.me.displayName} (@${this.me.providerLogin ?? this.me.username})` : this.me.username)}</div>
              ${
                this.me.providerUserId
                  ? `<div class="mono" style="color:var(--muted);margin-top:2px">OAuth ID #${this.me.providerUserId}</div>`
                  : ""
              }
              <div style="margin-top:6px;display:flex;align-items:center;justify-content:space-between;gap:6px">
                <span class="badge ${roleBadgeClass(this.me.role)}">${roleBadgeLabel(this.me.role)}</span>
                <span class="mono" style="color:var(--muted)">${this.me.authProvider === "admin_oauth" ? esc(this.authProviders.oauthProviderLabel) : "Verified"}</span>
              </div>
            </div>
            <a class="btn sm" href="./index.html">🎮 Quay về Game</a>
            <button id="btn-admin-logout" class="btn sm danger" type="button">Đăng xuất thiết bị này</button>
          </div>
        </aside>
        <main class="main-area">
          ${this.banner ? `<div class="banner ${this.banner.tone}">${esc(this.banner.text)}</div>` : ""}
          ${this.renderTabContent()}
        </main>
      </div>
      ${this.inspectedPlayer ? this.renderPlayerDrawer(this.inspectedPlayer) : ""}
      ${this.inspectedItem ? this.renderItemDrawer(this.inspectedItem) : ""}
    `;

    this.bindEvents();
  }

  private renderAuthGate() {
    if (this.pendingConfirm) {
      const pc = this.pendingConfirm;
      this.root.innerHTML = `
        <div class="auth-shell">
          <div class="auth-card">
            <div class="brand-row">
              <span class="brand-badge">◈</span>
              <span>Xác Nhận Danh Tính OAuth</span>
            </div>
            <p class="auth-sub">
              Numeric User ID của bạn khớp với Super Admin được phê duyệt, nhưng tên tài khoản hiện tại khác với tên đăng ký ban đầu.
            </p>
            <div class="confirm-box">
              <div><b>Super Admin:</b> ${esc(pc.displayName)}</div>
              <div class="mono" style="margin-top:4px">OAuth Numeric ID: <b>#${pc.providerUserId}</b></div>
              <div class="mono" style="margin-top:4px">Tên dự kiến: <b>@${esc(pc.expectedLogin)}</b></div>
              <div class="mono" style="margin-top:4px;color:var(--warn)">Tên thực tế từ OAuth: <b>@${esc(pc.actualLogin)}</b></div>
            </div>
            <p class="auth-sub" style="margin-top:0">
              Vui lòng xác nhận bạn đã đổi tên tài khoản trước khi liên kết và kích hoạt phiên Super Admin.
            </p>
            <div style="display:flex;gap:10px">
              <button id="btn-confirm-oauth-yes" class="btn primary" style="flex:1" type="button" ${this.authLoading ? "disabled" : ""}>
                ✓ Xác nhận &amp; Liên kết
              </button>
              <button id="btn-confirm-oauth-no" class="btn danger" type="button" ${this.authLoading ? "disabled" : ""}>
                Hủy
              </button>
            </div>
          </div>
        </div>
      `;
      this.root.querySelector("#btn-confirm-oauth-yes")?.addEventListener("click", () => void this.handleConfirmUsername(true));
      this.root.querySelector("#btn-confirm-oauth-no")?.addEventListener("click", () => void this.handleConfirmUsername(false));
      return;
    }

    const backendConnected = this.authProviders.backendReachable;
    const hasOverride = Boolean(this.api.getBackendOverride());
    const currentApiUrl = this.api.getBackendOverride() || this.api.getBackendUrl();
    const oauthReady = this.authProviders.adminOAuthEnabled || this.authProviders.supabaseOAuthEnabled;
    const oauthIconSvg =
      this.authProviders.oauthProvider === "github"
        ? `<svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>`
        : `<svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M15.66 6.72l-.02-.06L13.5 1.09a.53.53 0 00-1.01.03L11.04 5.5H4.96L3.51 1.12A.53.53 0 002.5 1.09L.36 6.66l-.02.06a3.77 3.77 0 001.25 4.35l.01.01 3.12 2.34 1.54 1.17.94.71a.93.93 0 001.12 0l.94-.71 1.54-1.17 3.13-2.35h.01a3.77 3.77 0 001.72-4.35z"/></svg>`;
    const oauthButtonHtml = `
      <button id="btn-admin-oauth" class="btn oauth" type="button" ${this.authLoading ? "disabled" : ""}>
        ${oauthIconSvg}
        <span>${this.authLoading ? "⏳ Đang xác thực..." : `Đăng nhập Super Admin (${esc(this.authProviders.oauthProviderLabel)})`}</span>
      </button>
    `;

    if (this.account.isPasswordRecoveryPending) {
      this.root.innerHTML = `
        <div class="auth-shell">
          <div class="auth-card">
            <div class="brand-row" style="justify-content:space-between">
              <div style="display:flex;align-items:center;gap:10px">
                <span class="brand-badge">◈</span>
                <span>Đặt Lại Mật Khẩu Admin</span>
              </div>
              <span class="badge ${backendConnected ? "online" : "offline"}">
                ${backendConnected ? "● CLOUD ONLINE" : "● NGOẠI TUYẾN"}
              </span>
            </div>
            <p class="auth-sub">Nhập mật khẩu mới (10–128 ký tự) để hoàn tất khôi phục và vào Bảng Điều Khiển Quản Trị.</p>
            ${this.authError ? `<div class="banner error">${esc(this.authError)}</div>` : ""}
            ${this.authInfo ? `<div class="banner good">${esc(this.authInfo)}</div>` : ""}
            <form id="admin-reset-pass-form">
              <div class="field">
                <label for="adm-new-pass">Mật khẩu mới</label>
                <input id="adm-new-pass" class="input" type="password" required minlength="10" maxlength="128" placeholder="Tối thiểu 10 ký tự" autocomplete="new-password" />
              </div>
              <div class="field">
                <label for="adm-new-pass-confirm">Nhập lại mật khẩu mới</label>
                <input id="adm-new-pass-confirm" class="input" type="password" required minlength="10" maxlength="128" placeholder="Nhập lại giống ở trên" autocomplete="new-password" />
              </div>
              <button class="btn primary" style="width:100%;margin-top:4px" type="submit" ${this.authLoading ? "disabled" : ""}>
                ${this.authLoading ? "⏳ Đang lưu mật khẩu..." : "✓ Lưu mật khẩu & Đăng nhập"}
              </button>
              <button id="btn-adm-cancel-recovery" class="btn" style="width:100%;margin-top:8px" type="button" ${this.authLoading ? "disabled" : ""}>
                ← Hủy &amp; Quay lại đăng nhập
              </button>
            </form>
          </div>
        </div>
      `;
      this.root.querySelector<HTMLFormElement>("#admin-reset-pass-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const p1 = (this.root.querySelector("#adm-new-pass") as HTMLInputElement).value;
        const p2 = (this.root.querySelector("#adm-new-pass-confirm") as HTMLInputElement).value;
        void this.handleCompleteRecovery(p1, p2);
      });
      this.root.querySelector("#btn-adm-cancel-recovery")?.addEventListener("click", () => void this.handleLogout());
      return;
    }

    if (this.forgotPasswordMode) {
      this.root.innerHTML = `
        <div class="auth-shell">
          <div class="auth-card">
            <div class="brand-row" style="justify-content:space-between">
              <div style="display:flex;align-items:center;gap:10px">
                <span class="brand-badge">◈</span>
                <span>Khôi Phục Mật Khẩu</span>
              </div>
              <span class="badge ${backendConnected ? "online" : "offline"}">
                ${backendConnected ? "● CLOUD ONLINE" : "● NGOẠI TUYẾN"}
              </span>
            </div>
            <p class="auth-sub">Nhập Tên tài khoản hoặc Email đã đăng ký để nhận liên kết đặt lại mật khẩu về hộp thư của bạn.</p>
            ${this.authError ? `<div class="banner error">${esc(this.authError)}</div>` : ""}
            ${this.authInfo ? `<div class="banner good">${esc(this.authInfo)}</div>` : ""}
            <form id="admin-forgot-form">
              <div class="field">
                <label for="adm-forgot-id">Tên tài khoản hoặc Email quản trị</label>
                <input id="adm-forgot-id" class="input" type="text" required placeholder="TrungLegit hoặc email@domain.com" autocomplete="username" value="${esc(this.loginIdentifierDraft)}" />
              </div>
              <button class="btn primary" style="width:100%;margin-top:4px" type="submit" ${this.authLoading ? "disabled" : ""}>
                ${this.authLoading ? "⏳ Đang gửi..." : "📧 Gửi link đặt lại mật khẩu"}
              </button>
              <button id="btn-adm-back-login" class="btn" style="width:100%;margin-top:8px" type="button" ${this.authLoading ? "disabled" : ""}>
                ← Quay lại đăng nhập
              </button>
            </form>
          </div>
        </div>
      `;
      this.root.querySelector<HTMLFormElement>("#admin-forgot-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const identifier = (this.root.querySelector("#adm-forgot-id") as HTMLInputElement).value.trim();
        void this.handleForgotPassword(identifier);
      });
      this.root.querySelector("#btn-adm-back-login")?.addEventListener("click", () => {
        this.forgotPasswordMode = false;
        this.authError = null;
        this.authInfo = null;
        this.render();
      });
      return;
    }

    this.root.innerHTML = `
      <div class="auth-shell">
        <div class="auth-card">
          <div class="brand-row" style="justify-content:space-between">
            <div style="display:flex;align-items:center;gap:10px">
              <span class="brand-badge">◈</span>
              <span>PIXTEL GameMaster</span>
            </div>
            <span class="badge ${backendConnected ? "online" : "offline"}">
              ${backendConnected ? "● CLOUD ONLINE" : "● NGOẠI TUYẾN"}
            </span>
          </div>
          <p class="auth-sub">
            Cổng quản trị &amp; vận hành <b>PixTel</b>. Đăng nhập trực tiếp bằng tài khoản <b>Super Admin / Admin / Moderator</b> (${this.authProviders.approvedSuperAdminCount} Super Admin đã kích hoạt).
          </p>
          ${this.authError ? `<div class="banner error">${esc(this.authError)}</div>` : ""}
          ${this.authInfo ? `<div class="banner good">${esc(this.authInfo)}</div>` : ""}
          ${
            oauthReady
              ? `${oauthButtonHtml}<div class="auth-divider">Hoặc tài khoản Quản Trị PixTel</div>`
              : ""
          }
          ${
            !this.account.isConfigured
              ? `<div class="banner info">Chưa cấu hình <code>VITE_SUPABASE_URL</code> / <code>VITE_SUPABASE_ANON_KEY</code>.</div>`
              : ""
          }
          <form id="admin-login-form">
            <div class="field">
              <label for="adm-email">Tên tài khoản hoặc Email quản trị</label>
              <input id="adm-email" class="input" type="text" required placeholder="TrungLegit hoặc email@domain.com" autocomplete="username" value="${esc(this.loginIdentifierDraft)}" />
            </div>
            <div class="field">
              <label for="adm-pass">Mật khẩu</label>
              <div class="input-pass-wrap">
                <input id="adm-pass" class="input" type="${this.showPassword ? "text" : "password"}" required minlength="6" placeholder="••••••••••" autocomplete="current-password" />
                <button id="btn-adm-toggle-pass" class="pass-eye-btn" type="button" title="Hiện / Ẩn mật khẩu" aria-pressed="${this.showPassword ? "true" : "false"}">
                  ${this.showPassword ? "🙈" : "👁"}
                </button>
              </div>
            </div>
            <div class="auth-row-actions">
              <span style="font-size:11.5px;color:var(--muted)">Dùng chung tài khoản trong game</span>
              <button id="btn-admin-forgot" class="link-btn" type="button">Quên mật khẩu?</button>
            </div>
            <button id="btn-admin-login-submit" class="btn primary" style="width:100%" type="submit" ${this.authLoading ? "disabled" : ""}>
              ${this.authLoading ? "⏳ Đang xác thực..." : "🔐 Đăng nhập Quản Trị"}
            </button>
          </form>
          <div class="auth-note">
            Hỗ trợ đăng nhập đa thiết bị · Mọi thao tác đều ghi Audit Log
          </div>

          <details class="details-staff" style="margin-top:16px" ${!backendConnected || hasOverride ? "open" : ""}>
            <summary>Tùy chọn nâng cao (OAuth / Máy chủ Backend)</summary>
            ${
              !oauthReady
                ? `<div style="margin-bottom:12px">
                    ${oauthButtonHtml}
                    <div style="margin-top:6px;font-size:11px;color:var(--muted)">
                      OAuth (${esc(this.authProviders.oauthProviderLabel)}) chỉ hoạt động khi máy chủ có cấu hình Client ID &amp; Secret.
                    </div>
                  </div>`
                : ""
            }
            <div class="confirm-box" style="margin-bottom:4px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
                <b style="font-size:12px">Endpoint API Quản Trị</b>
                <span class="badge ${backendConnected ? "online" : "warn"}">
                  ${backendConnected ? "ONLINE" : "CHƯA KẾT NỐI"}
                </span>
              </div>
              <div style="font-size:11.5px;color:var(--muted);margin-bottom:8px">
                Mặc định dùng <b>PixTel Cloud API</b> (Supabase Edge). Chỉ đổi khi cần nối máy chủ Node riêng (Render hoặc <code>http://127.0.0.1:8787</code>):
              </div>
              <form id="admin-api-url-form" style="display:flex;gap:6px;flex-wrap:wrap">
                <input id="adm-api-url" class="input" style="flex:1;min-width:170px" type="url" placeholder="https://pixtel-game-server.onrender.com" value="${esc(currentApiUrl)}" />
                <button class="btn primary sm" type="submit" ${this.authLoading ? "disabled" : ""}>Kết nối</button>
                ${
                  hasOverride
                    ? `<button id="btn-adm-reset-backend" class="btn sm" type="button" ${this.authLoading ? "disabled" : ""}>Dùng Cloud mặc định</button>`
                    : ""
                }
              </form>
            </div>
          </details>

          <div style="margin-top:14px;text-align:center">
            <a href="./index.html" style="color:var(--muted);font-size:12px">← Quay lại PIXTEL Game</a>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector<HTMLFormElement>("#admin-api-url-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = (this.root.querySelector("#adm-api-url") as HTMLInputElement).value.trim();
      void this.handleSaveBackendUrl(val);
    });
    this.root.querySelector("#btn-adm-reset-backend")?.addEventListener("click", () => {
      void this.handleSaveBackendUrl("");
    });
    this.root.querySelector("#btn-admin-oauth")?.addEventListener("click", () => void this.handleOAuthSignIn());
    this.root.querySelector("#btn-adm-toggle-pass")?.addEventListener("click", () => {
      this.showPassword = !this.showPassword;
      const passInput = this.root.querySelector<HTMLInputElement>("#adm-pass");
      const eyeBtn = this.root.querySelector<HTMLButtonElement>("#btn-adm-toggle-pass");
      if (passInput) passInput.type = this.showPassword ? "text" : "password";
      if (eyeBtn) {
        eyeBtn.textContent = this.showPassword ? "🙈" : "👁";
        eyeBtn.setAttribute("aria-pressed", this.showPassword ? "true" : "false");
      }
    });
    this.root.querySelector("#btn-admin-forgot")?.addEventListener("click", () => {
      this.loginIdentifierDraft = (this.root.querySelector<HTMLInputElement>("#adm-email")?.value ?? "").trim();
      this.forgotPasswordMode = true;
      this.authError = null;
      this.authInfo = null;
      this.render();
    });
    const form = this.root.querySelector<HTMLFormElement>("#admin-login-form");
    form?.addEventListener("submit", (e) => {
      e.preventDefault();
      const identifier = (this.root.querySelector("#adm-email") as HTMLInputElement).value.trim();
      const pass = (this.root.querySelector("#adm-pass") as HTMLInputElement).value;
      void this.handleLogin(identifier, pass);
    });
  }

  private renderTabContent(): string {
    if (this.activeTab === "overview") return this.renderOverviewTab();
    if (this.activeTab === "players") return this.renderPlayersTab();
    if (this.activeTab === "items") return this.renderItemsTab();
    if (this.activeTab === "rewards") return this.renderRewardsTab();
    if (this.activeTab === "sessions") return this.renderSessionsTab();
    return this.renderAuditTab();
  }

  private renderOverviewTab(): string {
    const ov = this.overview;
    if (this.tabLoading && !ov) {
      return `<div class="card"><div class="empty-state">⏳ Đang tải chỉ số vận hành trực tiếp...</div></div>`;
    }
    if (!ov) {
      return `<div class="card"><div class="empty-state">Không có dữ liệu tổng quan. <button id="btn-reload-tab" class="btn sm primary">Thử lại</button></div></div>`;
    }
    const maxCap = Math.max(1, ...ov.shards.map((s) => s.capacity));
    const barW = 72;
    const svgBars = ov.shards
      .map((s, idx) => {
        const pct = Math.min(1, s.onlinePlayers / maxCap);
        const h = Math.max(6, Math.round(pct * 125));
        const x = 36 + idx * (barW + 24);
        const y = 148 - h;
        return `
          <rect x="${x}" y="22" width="${barW}" height="126" rx="6" fill="#172035" />
          <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="6" fill="url(#shardGrad)" />
          <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" fill="#eef3ff" font-size="11" font-weight="700">${s.onlinePlayers}/${s.capacity}</text>
          <text x="${x + barW / 2}" y="168" text-anchor="middle" fill="#8b99b8" font-size="11">${esc(s.id)}</text>
        `;
      })
      .join("");

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Dashboard Overview</h1>
          <p class="page-subtitle">Giám sát vận hành PIXTEL theo thời gian thực · Cập nhật ${fmtDate(ov.timestamp)}</p>
        </div>
        <button id="btn-reload-tab" class="btn primary" type="button">${this.tabLoading ? "⏳ Đang tải..." : "↻ Làm mới"}</button>
      </div>

      <div class="kpi-grid">
        <div class="card kpi-card">
          <div class="kpi-top"><span>Tổng người chơi</span><span>👥</span></div>
          <div class="kpi-val">${ov.kpis.totalPlayers.toLocaleString("en-US")}</div>
          <div class="kpi-meta">${ov.kpis.activeBans} đang bị khóa · ${ov.kpis.openReports} báo cáo mở</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Người chơi Online</span><span>🟢</span></div>
          <div class="kpi-val" style="color:var(--good)">${ov.kpis.onlinePlayers}</div>
          <div class="kpi-meta">${ov.kpis.activeCoopRooms} phòng Co-op · ${ov.serviceHealth.wsConnections} kết nối WS</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Mailbox (24 giờ)</span><span>🎁</span></div>
          <div class="kpi-val" style="color:var(--cyan)">${ov.kpis.mailsDelivered24h} / ${ov.kpis.mailsClaimed24h}</div>
          <div class="kpi-meta">Đã gửi / Đã nhận thưởng trong 24h</div>
        </div>
        <div class="card kpi-card">
          <div class="kpi-top"><span>Cảnh báo &amp; Lỗi (24h)</span><span>⚠</span></div>
          <div class="kpi-val" style="color:${ov.kpis.suspiciousEvents24h + ov.kpis.systemErrors24h > 0 ? "var(--warn)" : "var(--good)"}">${ov.kpis.suspiciousEvents24h + ov.kpis.systemErrors24h}</div>
          <div class="kpi-meta">${ov.kpis.systemErrors24h} lỗi hệ thống · ${ov.kpis.suspiciousEvents24h} giao dịch bất thường</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h2 class="card-title">Tải Gateway Theo Shard</h2>
          <p class="card-desc">Số người chơi trực tuyến trên 5 cụm máy chủ Aethel</p>
          <svg class="chart-svg" viewBox="0 0 520 185" role="img" aria-label="Biểu đồ tải các shard">
            <defs>
              <linearGradient id="shardGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#38e8ff" />
                <stop offset="100%" stop-color="#2f6bff" />
              </linearGradient>
            </defs>
            ${svgBars}
          </svg>
        </div>

        <div class="card">
          <h2 class="card-title">Trạng Thái Dịch Vụ &amp; Database</h2>
          <p class="card-desc">Phiên bản v${esc(ov.serviceHealth.version)} · Uptime ${fmtUptime(ov.serviceHealth.uptimeSec)}</p>
          <div class="bar-row">
            <div class="bar-head"><span>Database Health</span><span class="badge ${ov.serviceHealth.databaseStatus === "ok" ? "online" : "banned"}">${ov.serviceHealth.databaseStatus.toUpperCase()} (${ov.serviceHealth.databaseLatencyMs}ms)</span></div>
          </div>
          <div class="bar-row">
            <div class="bar-head"><span>V8 Heap Memory</span><span>${ov.serviceHealth.memoryHeapUsedMb} / ${ov.serviceHealth.memoryHeapTotalMb} MB</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.round((ov.serviceHealth.memoryHeapUsedMb / Math.max(1, ov.serviceHealth.memoryHeapTotalMb)) * 100))}%"></div></div>
          </div>
          <div class="bar-row">
            <div class="bar-head"><span>Process RSS (384MB Budget)</span><span>${ov.serviceHealth.memoryRssMb} MB</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.round((ov.serviceHealth.memoryRssMb / 512) * 100))}%"></div></div>
          </div>
          ${ov.shards
            .map(
              (s) => `
            <div class="bar-row">
              <div class="bar-head"><span>${esc(s.name)}</span><span>${s.onlinePlayers}/${s.capacity}</span></div>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.round((s.onlinePlayers / Math.max(1, s.capacity)) * 100))}%"></div></div>
            </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="grid-equal">
        <div class="card">
          <h2 class="card-title">Hoạt Động Quản Trị Gần Đây</h2>
          <p class="card-desc">Ghi nhận trực tiếp từ bảng Audit Log</p>
          ${
            ov.recentActivity.length === 0
              ? `<div class="empty-state">Chưa có hoạt động quản trị nào.</div>`
              : `<div class="table-wrap"><table>
                  <thead><tr><th>Staff</th><th>Thao tác</th><th>Mục tiêu</th><th>Thời gian</th></tr></thead>
                  <tbody>
                    ${ov.recentActivity
                      .slice(0, 8)
                      .map(
                        (a) => `<tr>
                          <td><b>${esc(a.actorUsername)}</b> <span class="badge ${roleBadgeClass(a.actorRole)}">${roleBadgeLabel(a.actorRole)}</span></td>
                          <td class="mono">${esc(a.action)}</td>
                          <td class="mono">${esc(a.targetId ?? a.targetType)}</td>
                          <td>${fmtDate(a.createdAt)}</td>
                        </tr>`
                      )
                      .join("")}
                  </tbody>
                </table></div>`
          }
        </div>

        <div class="card">
          <h2 class="card-title">Lỗi Hệ Thống &amp; Giao Dịch Bất Thường</h2>
          <p class="card-desc">Cảnh báo anomaly save, vượt giới hạn &amp; lỗi server</p>
          ${
            ov.suspiciousAlerts.length + ov.recentErrors.length === 0
              ? `<div class="empty-state">✓ Không ghi nhận lỗi hệ thống hoặc bất thường nào.</div>`
              : `<div class="table-wrap"><table>
                  <thead><tr><th>Mức độ</th><th>Loại</th><th>Chi tiết</th><th>Thời gian</th></tr></thead>
                  <tbody>
                    ${[...ov.suspiciousAlerts, ...ov.recentErrors]
                      .slice(0, 10)
                      .map(
                        (ev) => `<tr>
                          <td><span class="badge ${ev.severity === "critical" || ev.severity === "error" ? "banned" : "warn"}">${esc(ev.severity.toUpperCase())}</span></td>
                          <td class="mono">${esc(ev.category)}</td>
                          <td>${esc(ev.message)}</td>
                          <td>${fmtDate(ev.createdAt)}</td>
                        </tr>`
                      )
                      .join("")}
                  </tbody>
                </table></div>`
          }
        </div>
      </div>
    `;
  }

  private renderPlayersTab(): string {
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Player Management</h1>
          <p class="page-subtitle">Tìm kiếm, tra cứu nhân vật, túi đồ, tiền tệ và kiểm duyệt (${this.playersTotal} tài khoản)</p>
        </div>
        <button id="btn-reload-tab" class="btn primary" type="button">↻ Làm mới</button>
      </div>

      <div class="card">
        <div class="toolbar">
          <input id="player-search-input" class="input" style="min-width:260px" placeholder="Tìm theo tên hoặc UUID..." value="${esc(this.playerSearch)}" />
          <select id="player-status-select" class="select">
            <option value="all" ${this.playerStatusFilter === "all" ? "selected" : ""}>Tất cả trạng thái</option>
            <option value="online" ${this.playerStatusFilter === "online" ? "selected" : ""}>Đang Online</option>
            <option value="offline" ${this.playerStatusFilter === "offline" ? "selected" : ""}>Offline</option>
            <option value="banned" ${this.playerStatusFilter === "banned" ? "selected" : ""}>Đang bị Ban</option>
          </select>
          <button id="btn-player-search" class="btn primary" type="button">Tìm kiếm</button>
        </div>

        ${
          this.tabLoading
            ? `<div class="empty-state">⏳ Đang tải danh sách người chơi...</div>`
            : this.players.length === 0
              ? `<div class="empty-state">Không tìm thấy người chơi phù hợp.</div>`
              : `<div class="table-wrap"><table>
                  <thead>
                    <tr>
                      <th>Người chơi</th>
                      <th>Trạng thái</th>
                      <th>Class / Cấp</th>
                      <th>Vàng</th>
                      <th>Túi đồ</th>
                      <th>Bản đồ</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${this.players
                      .map(
                        (p) => `<tr>
                          <td>
                            <div style="font-weight:700">${esc(p.username)} ${p.role !== "player" ? `<span class="badge ${roleBadgeClass(p.role)}">${roleBadgeLabel(p.role)}</span>` : ""}</div>
                            <div class="mono" style="color:var(--muted)">${esc(p.userId)}</div>
                          </td>
                          <td>
                            ${p.banned ? `<span class="badge banned">BANNED</span>` : p.online ? `<span class="badge online">ONLINE · ${esc(p.serverId ?? "")}</span>` : `<span class="badge offline">OFFLINE</span>`}
                          </td>
                          <td>${esc(p.classId ?? "Chưa tạo")} · <b>LV.${p.level}</b></td>
                          <td style="color:var(--warn);font-weight:700">${p.gold.toLocaleString("en-US")} G</td>
                          <td>${p.bagCount}/${p.bagCapacity}</td>
                          <td class="mono">${esc(p.mapId ?? "town")}</td>
                          <td>
                            <button class="btn sm primary" type="button" data-inspect-player="${esc(p.userId)}">Chi tiết</button>
                          </td>
                        </tr>`
                      )
                      .join("")}
                  </tbody>
                </table></div>`
        }
      </div>
    `;
  }

  private renderPlayerDrawer(p: AdminPlayerDetail): string {
    const save = p.save;
    const eqEntries = save
      ? EQUIP_SLOTS.map((slot) => {
          const inst = save.equipment[slot as EquipSlot];
          if (!inst) return `<span class="chip">${slot}: Trống</span>`;
          const def = ITEMS[inst.defId];
          return `<span class="chip">${slot}: <b>${esc(def?.name ?? inst.defId)} +${inst.enhanceLevel}</b></span>`;
        }).join("")
      : `<span class="chip">Chưa có save cloud</span>`;

    return `
      <div class="drawer-backdrop" id="drawer-backdrop">
        <div class="drawer-panel">
          <div class="drawer-head">
            <div>
              <h2 style="margin:0">${esc(p.username)} <span class="badge ${p.online ? "online" : "offline"}">${p.online ? "ONLINE" : "OFFLINE"}</span></h2>
              <div class="mono" style="color:var(--muted);margin-top:3px">${esc(p.userId)}</div>
            </div>
            <button id="btn-close-drawer" class="btn sm" type="button">✕ Đóng</button>
          </div>

          <div class="card" style="margin-bottom:14px">
            <h3 class="card-title">Thông Tin Nhân Vật &amp; Tiến Trình</h3>
            <div class="chip-list" style="margin-top:8px">
              <span class="chip">Role: <b>${esc(p.role)}</b></span>
              <span class="chip">Class: <b>${esc(p.classId ?? "—")}</b></span>
              <span class="chip">Cấp độ: <b>LV.${p.level}</b></span>
              <span class="chip" style="color:var(--warn)">Vàng: <b>${p.gold.toLocaleString("en-US")} G</b></span>
              <span class="chip">Map: <b>${esc(p.mapId ?? "town")}</b></span>
              <span class="chip">Save v${p.saveVersion} (${fmtDate(p.lastSavedAt)})</span>
              ${
                save
                  ? `<span class="chip">HP: ${save.player.hp}</span>
                     <span class="chip">STR ${save.player.allocatedStats?.str ?? 0} / VIT ${save.player.allocatedStats?.vit ?? 0} / AGI ${save.player.allocatedStats?.agi ?? 0} / CRT ${save.player.allocatedStats?.crt ?? 0}</span>
                     <span class="chip">Hạ quái: ${save.stats.kills} · Boss: ${save.stats.bossesDefeated}</span>
                     <span class="chip">Bản đồ đã mở: ${(save.discoveredMapIds ?? []).length}</span>`
                  : ""
              }
            </div>
          </div>

          <div class="card" style="margin-bottom:14px">
            <h3 class="card-title">Trang Bị &amp; Túi Đồ (${p.bagCount}/${p.bagCapacity})</h3>
            <div class="chip-list" style="margin-bottom:10px">${eqEntries}</div>
            ${
              save && save.bag.length > 0
                ? `<div class="chip-list">${save.bag
                    .slice(0, 30)
                    .map((b) => `<span class="chip">${esc(ITEMS[b.defId]?.name ?? b.defId)} x${b.qty}${b.enhanceLevel ? ` +${b.enhanceLevel}` : ""}</span>`)
                    .join("")}</div>`
                : `<div style="color:var(--muted);font-size:12px">Túi đồ trống.</div>`
            }
          </div>

          <div class="card" style="margin-bottom:14px">
            <h3 class="card-title">Kiểm Duyệt &amp; Quản Trị Tài Khoản</h3>
            ${
              p.banned
                ? `<div class="banner error">Đang bị khóa: ${esc(p.banReason)} (${p.banExpiresAt ? `tới ${fmtDate(p.banExpiresAt)}` : "Vĩnh viễn"})</div>
                   <button id="btn-drawer-unban" class="btn good" type="button">✓ Mở khóa (Unban)</button>`
                : `<div class="field">
                     <label>Lý do khóa tài khoản</label>
                     <input id="drawer-ban-reason" class="input" placeholder="Ví dụ: Gian lận / lạm dụng lỗi..." />
                   </div>
                   <div class="toolbar">
                     <select id="drawer-ban-hours" class="select">
                       <option value="24">Khóa 24 giờ</option>
                       <option value="72">Khóa 3 ngày</option>
                       <option value="168">Khóa 7 ngày</option>
                       ${this.can("players:ban_permanent") ? `<option value="perm">Khóa vĩnh viễn (Admin)</option>` : ""}
                     </select>
                     <button id="btn-drawer-ban" class="btn danger" type="button">🚫 Ban người chơi</button>
                   </div>`
            }
            <div style="border-top:1px solid var(--border);margin:14px 0;padding-top:12px">
              <div class="toolbar">
                <input id="drawer-mute-reason" class="input" style="flex:1" placeholder="Lý do mute chat..." />
                <select id="drawer-mute-sec" class="select">
                  <option value="300">Mute 5 phút</option>
                  <option value="3600">Mute 1 giờ</option>
                  <option value="86400">Mute 24 giờ</option>
                </select>
                <button id="btn-drawer-mute" class="btn" type="button">🔇 Mute</button>
              </div>
            </div>
            ${
              this.can("roles:manage")
                ? `<div style="border-top:1px solid var(--border);margin-top:12px;padding-top:12px" class="toolbar">
                     <label style="color:var(--muted);font-size:12px">Phân quyền:</label>
                     <select id="drawer-role-select" class="select">
                       <option value="player" ${p.role === "player" ? "selected" : ""}>Player</option>
                       <option value="moderator" ${p.role === "moderator" ? "selected" : ""}>Moderator</option>
                       <option value="admin" ${p.role === "admin" ? "selected" : ""}>Admin</option>
                     </select>
                     <button id="btn-drawer-role" class="btn primary sm" type="button">Lưu quyền</button>
                   </div>`
                : ""
            }
            ${
              this.can("rewards:send")
                ? `<div style="margin-top:10px">
                     <button id="btn-drawer-quick-gift" class="btn primary sm" type="button">🎁 Gửi quà Mailbox cho ${esc(p.username)}</button>
                   </div>`
                : ""
            }
          </div>

          <div class="card">
            <h3 class="card-title">Lịch Sử Vật Phẩm Gần Đây (${p.itemHistory.length})</h3>
            ${
              p.itemHistory.length === 0
                ? `<div style="color:var(--muted);font-size:12px">Chưa có biến động vật phẩm nào được ghi nhận.</div>`
                : `<div class="table-wrap"><table>
                    <thead><tr><th>Nguồn</th><th>Vật phẩm / Vàng</th><th>Thời gian</th></tr></thead>
                    <tbody>
                      ${p.itemHistory
                        .slice(0, 15)
                        .map(
                          (h) => `<tr>
                            <td class="mono">${esc(h.source)}</td>
                            <td>${h.itemId ? `${esc(ITEMS[h.itemId]?.name ?? h.itemId)} (${h.qtyDelta >= 0 ? "+" : ""}${h.qtyDelta})` : ""}${h.goldDelta ? ` ${h.goldDelta >= 0 ? "+" : ""}${h.goldDelta}G` : ""}</td>
                            <td>${fmtDate(h.createdAt)}</td>
                          </tr>`
                        )
                        .join("")}
                    </tbody>
                  </table></div>`
            }
          </div>
        </div>
      </div>
    `;
  }

  private renderItemsTab(): string {
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Item Management</h1>
          <p class="page-subtitle">Tra cứu dữ liệu vật phẩm, theo dõi người sở hữu trong Inventory và lịch sử biến động (${this.items.length} vật phẩm)</p>
        </div>
        <button id="btn-reload-tab" class="btn primary" type="button">↻ Làm mới</button>
      </div>

      <div class="card">
        <div class="toolbar">
          <input id="item-search-input" class="input" style="min-width:240px" placeholder="Tìm theo tên hoặc ID..." value="${esc(this.itemSearch)}" />
          <select id="item-cat-select" class="select">
            <option value="all" ${this.itemCategory === "all" ? "selected" : ""}>Tất cả loại</option>
            <option value="equipment" ${this.itemCategory === "equipment" ? "selected" : ""}>Trang bị</option>
            <option value="consumable" ${this.itemCategory === "consumable" ? "selected" : ""}>Tiêu hao</option>
            <option value="material" ${this.itemCategory === "material" ? "selected" : ""}>Nguyên liệu</option>
          </select>
          <select id="item-rarity-select" class="select">
            <option value="all" ${this.itemRarity === "all" ? "selected" : ""}>Tất cả phẩm chất</option>
            <option value="common" ${this.itemRarity === "common" ? "selected" : ""}>Thường</option>
            <option value="uncommon" ${this.itemRarity === "uncommon" ? "selected" : ""}>Hiếm Nhẹ</option>
            <option value="rare" ${this.itemRarity === "rare" ? "selected" : ""}>Quý Hiếm</option>
            <option value="epic" ${this.itemRarity === "epic" ? "selected" : ""}>Sử Thi</option>
            <option value="cursed" ${this.itemRarity === "cursed" ? "selected" : ""}>Nguyền Rủa</option>
            <option value="legendary" ${this.itemRarity === "legendary" ? "selected" : ""}>Huyền Thoại</option>
          </select>
          <button id="btn-item-search" class="btn primary" type="button">Lọc</button>
        </div>

        ${
          this.tabLoading
            ? `<div class="empty-state">⏳ Đang quét danh mục vật phẩm...</div>`
            : `<div class="table-wrap"><table>
                <thead>
                  <tr><th>Vật phẩm</th><th>Loại / Phẩm chất</th><th>Giá Bán / Mua</th><th>Đang sở hữu</th><th>Trạng thái</th><th>Thao tác</th></tr>
                </thead>
                <tbody>
                  ${this.items
                    .slice(0, 120)
                    .map((it) => {
                      const col = RARITY_INFO[it.rarity]?.color ?? "#eef3ff";
                      return `<tr>
                        <td>
                          <div style="font-weight:700;color:${col}">${esc(it.name)}</div>
                          <div class="mono" style="color:var(--muted)">${esc(it.id)}</div>
                        </td>
                        <td>${esc(it.category)} · <span style="color:${col}">${esc(it.rarity)}</span></td>
                        <td>${it.sellPrice}G / ${it.buyPrice !== null ? `${it.buyPrice}G` : "—"}</td>
                        <td><b>${it.totalHolders}</b> người (x${it.totalQuantity})</td>
                        <td>
                          <span class="badge ${it.enabled ? "online" : "banned"}">${it.enabled ? "ACTIVE" : "DISABLED"}</span>
                          ${it.tradable ? "" : `<span class="badge warn">BOUND</span>`}
                        </td>
                        <td><button class="btn sm primary" type="button" data-inspect-item="${esc(it.id)}">Theo dõi / Sửa</button></td>
                      </tr>`;
                    })
                    .join("")}
                </tbody>
              </table></div>`
        }
      </div>
    `;
  }

  private renderItemDrawer(data: { item: AdminItemCatalogEntry; holders: AdminItemHolder[]; history: ItemAuditLogEntry[] }): string {
    const { item, holders, history } = data;
    return `
      <div class="drawer-backdrop" id="drawer-backdrop">
        <div class="drawer-panel">
          <div class="drawer-head">
            <div>
              <h2 style="margin:0;color:${RARITY_INFO[item.rarity]?.color ?? "#fff"}">${esc(item.name)}</h2>
              <div class="mono" style="color:var(--muted)">${esc(item.id)} · ${esc(item.category)} · ${esc(item.rarity)}</div>
            </div>
            <button id="btn-close-drawer" class="btn sm" type="button">✕ Đóng</button>
          </div>

          <div class="card" style="margin-bottom:14px">
            <h3 class="card-title">Quản Lý Cấu Hình Vật Phẩm (Server Override)</h3>
            <div class="toolbar">
              <label class="chip"><input id="item-ov-enabled" type="checkbox" ${item.enabled ? "checked" : ""} ${!this.can("items:write") ? "disabled" : ""} /> Kích hoạt</label>
              <label class="chip"><input id="item-ov-tradable" type="checkbox" ${item.tradable ? "checked" : ""} ${!this.can("items:write") ? "disabled" : ""} /> Cho phép giao dịch</label>
            </div>
            <div class="grid-equal" style="margin-bottom:8px">
              <div class="field"><label>Giá bán (Sell G)</label><input id="item-ov-sell" class="input" type="number" min="0" value="${item.sellPrice}" ${!this.can("items:write") ? "disabled" : ""} /></div>
              <div class="field"><label>Giá mua (Buy G, trống = không bán)</label><input id="item-ov-buy" class="input" type="number" min="0" value="${item.buyPrice ?? ""}" ${!this.can("items:write") ? "disabled" : ""} /></div>
            </div>
            <div class="field">
              <label>Ghi chú vận hành</label>
              <input id="item-ov-notes" class="input" value="${esc(item.notes)}" placeholder="Ghi chú cân bằng / bảo trì..." ${!this.can("items:write") ? "disabled" : ""} />
            </div>
            ${
              this.can("items:write")
                ? `<button id="btn-save-item-override" class="btn primary" type="button">💾 Lưu cấu hình (Ghi Audit Log)</button>`
                : `<div style="color:var(--muted);font-size:12px">Chỉ tài khoản Admin mới được phép chỉnh sửa cấu hình vật phẩm.</div>`
            }
          </div>

          <div class="card" style="margin-bottom:14px">
            <h3 class="card-title">Người Chơi Đang Sở Hữu (${holders.length})</h3>
            ${
              holders.length === 0
                ? `<div style="color:var(--muted);font-size:12px">Hiện chưa có người chơi nào giữ vật phẩm này.</div>`
                : `<div class="table-wrap"><table>
                    <thead><tr><th>Người chơi</th><th>Vị trí</th><th>Số lượng</th><th>Cường hóa</th></tr></thead>
                    <tbody>
                      ${holders
                        .map(
                          (h) => `<tr>
                            <td><b>${esc(h.username)}</b> ${h.online ? `<span class="badge online">ON</span>` : ""}</td>
                            <td class="mono">${esc(h.location)}</td>
                            <td>x${h.qty}</td>
                            <td>+${h.enhanceLevel}</td>
                          </tr>`
                        )
                        .join("")}
                    </tbody>
                  </table></div>`
            }
          </div>

          <div class="card">
            <h3 class="card-title">Lịch Sử Thay Đổi Vật Phẩm (${history.length})</h3>
            ${
              history.length === 0
                ? `<div style="color:var(--muted);font-size:12px">Chưa có lịch sử biến động cho vật phẩm này.</div>`
                : `<div class="table-wrap"><table>
                    <thead><tr><th>Thao tác</th><th>Số lượng</th><th>Nguồn</th><th>Thời gian</th></tr></thead>
                    <tbody>
                      ${history
                        .map(
                          (h) => `<tr>
                            <td class="mono">${esc(h.action)}</td>
                            <td>${h.qtyDelta >= 0 ? "+" : ""}${h.qtyDelta}</td>
                            <td class="mono">${esc(h.source)}</td>
                            <td>${fmtDate(h.createdAt)}</td>
                          </tr>`
                        )
                        .join("")}
                    </tbody>
                  </table></div>`
            }
          </div>
        </div>
      </div>
    `;
  }

  private renderRewardsTab(): string {
    const itemOptions = this.renderRewardItemOptions();

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Reward Management (Mailbox Dispatch)</h1>
          <p class="page-subtitle">Gửi quà tới 1 người, nhóm người chơi, tất cả Online hoặc toàn server — tự động thông báo trực tuyến</p>
        </div>
        <button id="btn-reload-tab" class="btn primary" type="button">↻ Làm mới lịch sử</button>
      </div>

      ${
        this.can("rewards:send")
          ? `<div class="card" style="margin-bottom:18px">
              <h2 class="card-title">Soạn Thư Phát Quà Mới</h2>
              <div class="grid-equal" style="margin-bottom:0">
                <div class="field">
                  <label>Đối tượng nhận quà</label>
                  <select id="rw-target-mode" class="select">
                    <option value="single" ${this.rewardDraft.targetMode === "single" ? "selected" : ""}>1 Người chơi (Username hoặc UUID)</option>
                    <option value="group" ${this.rewardDraft.targetMode === "group" ? "selected" : ""}>Nhóm người chơi (phân tách bằng dấu phẩy)</option>
                    <option value="online" ${this.rewardDraft.targetMode === "online" ? "selected" : ""}>Tất cả người chơi đang Online</option>
                    <option value="all" ${this.rewardDraft.targetMode === "all" ? "selected" : ""}>Toàn bộ tài khoản trên server</option>
                  </select>
                </div>
                <div class="field">
                  <label>Loại thư &amp; Thời hạn</label>
                  <div style="display:flex;gap:8px">
                    <select id="rw-mail-type" class="select" style="flex:1">
                      <option value="admin" ${this.rewardDraft.mailType === "admin" ? "selected" : ""}>Admin / GM</option>
                      <option value="reward" ${this.rewardDraft.mailType === "reward" ? "selected" : ""}>Phần thưởng</option>
                      <option value="system" ${this.rewardDraft.mailType === "system" ? "selected" : ""}>Hệ thống</option>
                      <option value="event" ${this.rewardDraft.mailType === "event" ? "selected" : ""}>Sự kiện</option>
                      <option value="gift_code" ${this.rewardDraft.mailType === "gift_code" ? "selected" : ""}>Gift Code</option>
                    </select>
                    <input id="rw-expiry" class="input" type="number" min="1" max="90" style="width:92px" value="${this.rewardDraft.expiresInDays}" title="Số ngày hết hạn" />
                  </div>
                </div>
              </div>
              ${
                this.rewardDraft.targetMode === "single" || this.rewardDraft.targetMode === "group"
                  ? `<div class="field">
                      <label>Danh sách Username nhận quà</label>
                      <input id="rw-recipients" class="input" value="${esc(this.rewardDraft.recipientsText)}" placeholder="Ví dụ: AlphaPlayer, BetaHero" />
                    </div>`
                  : ""
              }
              <div class="field">
                <label>Tiêu đề thư</label>
                <input id="rw-subject" class="input" maxlength="120" value="${esc(this.rewardDraft.subject)}" placeholder="Ví dụ: Quà Đền Bù Bảo Trì / Phần Thưởng Sự Kiện" />
              </div>
              <div class="field">
                <label>Nội dung thư</label>
                <textarea id="rw-body" class="textarea" maxlength="2000" placeholder="Nhập lời nhắn gửi người chơi...">${esc(this.rewardDraft.body)}</textarea>
              </div>

              <div style="border-top:1px solid var(--border);padding-top:12px;margin-top:8px">
                <div style="font-weight:700;margin-bottom:8px">Đính kèm phần thưởng (${this.rewardDraft.attachments.length}/12)</div>
                <div class="toolbar">
                  <select id="rw-att-kind" class="select">
                    <option value="gold">💰 Vàng (Gold)</option>
                    <option value="prism_shards">💎 Mảnh Lăng Kính</option>
                    <option value="item">⚔ Vật phẩm (Catalog)</option>
                  </select>
                  <input id="rw-att-item-filter" class="input" type="search" style="width:170px" placeholder="Lọc vật phẩm..." value="${esc(this.rewardItemFilter)}" />
                  <select id="rw-att-item" class="select" style="max-width:260px">${itemOptions}</select>
                  <input id="rw-att-qty" class="input" type="number" min="1" value="500" style="width:110px" placeholder="Số lượng" />
                  <input id="rw-att-enh" class="input" type="number" min="0" max="10" value="0" style="width:76px" title="Cường hóa +0..+10 (chỉ trang bị)" />
                  <button id="btn-rw-add-att" class="btn" type="button">+ Thêm quà</button>
                </div>
                <div class="chip-list" style="margin-bottom:14px">
                  ${
                    this.rewardDraft.attachments.length === 0
                      ? `<span style="color:var(--muted);font-size:12px">Chưa đính kèm quà (có thể gửi thư thông báo thuần túy).</span>`
                      : this.rewardDraft.attachments
                          .map((att, idx) => {
                            const label =
                              att.kind === "currency"
                                ? `${att.currency === "gold" ? "Vàng" : "Mảnh Lăng Kính"} x${att.amount.toLocaleString("en-US")}`
                                : `${ITEMS[att.defId]?.name ?? att.defId} x${att.qty}${att.enhanceLevel ? ` +${att.enhanceLevel}` : ""}`;
                            return `<span class="chip">${esc(label)} <button type="button" class="btn sm danger" data-remove-att="${idx}">×</button></span>`;
                          })
                          .join("")
                  }
                </div>
                <button id="btn-rw-send" class="btn primary" type="button">🚀 Gửi quà qua Mailbox</button>
              </div>
            </div>`
          : `<div class="banner info">Tài khoản Moderator chỉ có quyền xem lịch sử gửi/nhận quà. Chỉ Admin được phát quà.</div>`
      }

      <div class="card">
        <h2 class="card-title">Lịch Sử Gửi &amp; Nhận Quà Gần Đây (${this.rewardDeliveries.length})</h2>
        ${
          this.rewardDeliveries.length === 0
            ? `<div class="empty-state">Chưa có thư quà nào được phát.</div>`
            : `<div class="table-wrap"><table>
                <thead><tr><th>Thời gian</th><th>Người gửi</th><th>Người nhận ID</th><th>Tiêu đề</th><th>Đính kèm</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  ${this.rewardDeliveries
                    .slice(0, 80)
                    .map(
                      (m) => `<tr>
                        <td>${fmtDate(m.createdAt)}</td>
                        <td>${esc(m.senderName)}</td>
                        <td class="mono">${esc(m.recipientUserId.slice(0, 12))}…</td>
                        <td><b>${esc(m.subject)}</b></td>
                        <td>${m.attachments.length} mục</td>
                        <td>${m.claimedAt ? `<span class="badge online">ĐÃ NHẬN</span>` : m.attachments.length > 0 ? `<span class="badge warn">CHỜ NHẬN</span>` : `<span class="badge offline">THÔNG BÁO</span>`}</td>
                      </tr>`
                    )
                    .join("")}
                </tbody>
              </table></div>`
        }
      </div>
    `;
  }

  private renderAuditTab(): string {
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Audit Logs</h1>
          <p class="page-subtitle">Nhật ký bất biến ghi lại mọi thao tác quản trị (Ai làm · Lúc nào · Thay đổi gì)</p>
        </div>
        <button id="btn-reload-tab" class="btn primary" type="button">↻ Làm mới</button>
      </div>

      <div class="card">
        <div class="toolbar">
          <input id="audit-actor-input" class="input" placeholder="Lọc theo tên Admin/Mod..." value="${esc(this.auditActorFilter)}" />
          <input id="audit-action-input" class="input" placeholder="Lọc theo mã hành động..." value="${esc(this.auditActionFilter)}" />
          <button id="btn-audit-filter" class="btn primary" type="button">Lọc</button>
        </div>
        ${
          this.auditLogs.length === 0
            ? `<div class="empty-state">Chưa có bản ghi kiểm toán nào.</div>`
            : `<div class="table-wrap"><table>
                <thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Hành động</th><th>Đối tượng</th><th>Chi tiết</th></tr></thead>
                <tbody>
                  ${this.auditLogs
                    .map(
                      (l) => `<tr>
                        <td>${fmtDate(l.createdAt)}</td>
                        <td><b>${esc(l.actorUsername)}</b> <span class="badge ${roleBadgeClass(l.actorRole)}">${roleBadgeLabel(l.actorRole)}</span></td>
                        <td class="mono">${esc(l.action)}</td>
                        <td class="mono">${esc(l.targetType)}:${esc(l.targetId ?? "—")}</td>
                        <td class="mono" style="max-width:340px;word-break:break-all;color:var(--muted)">${esc(JSON.stringify(l.details))}</td>
                      </tr>`
                    )
                    .join("")}
                </tbody>
              </table></div>`
        }
      </div>
    `;
  }

  private renderSessionsTab(): string {
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Super Admins &amp; Cross-Device Sessions</h1>
          <p class="page-subtitle">Danh sách ${this.approvedSuperAdmins.length} Super Admin được xác minh qua Numeric OAuth User ID và quản lý phiên độc lập trên nhiều thiết bị</p>
        </div>
        <button id="btn-reload-tab" class="btn primary" type="button">↻ Làm mới</button>
      </div>

      <div class="card" style="margin-bottom:18px">
        <h2 class="card-title">Approved Super Administrators (Immutable Whitelist · ${this.approvedSuperAdmins.length})</h2>
        <p class="card-desc">Xác thực bằng ${esc(this.authProviders.oauthProviderLabel)} + đối chiếu Numeric User ID bất biến phía máy chủ. Các tài khoản có quyền ngang nhau tuyệt đối.</p>
        <div class="table-wrap"><table>
          <thead><tr><th>Tên</th><th>OAuth Username</th><th>Immutable Numeric User ID</th><th>Vai trò</th><th>Phạm vi quyền</th></tr></thead>
          <tbody>
            ${this.approvedSuperAdmins
              .map(
                (sa) => `<tr>
                  <td><b>${esc(sa.name)}</b></td>
                  <td class="mono">@${esc(sa.providerLogin)}</td>
                  <td class="mono">#${sa.providerUserId}</td>
                  <td><span class="badge super_admin">SUPER ADMIN</span></td>
                  <td>Toàn quyền quản trị (Players, Items, Rewards, Audit, Sessions)</td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table></div>
      </div>

      <div class="card">
        <h2 class="card-title">Phiên Đăng Nhập Đa Thiết Bị Đang Hoạt Động (${this.activeSessions.length})</h2>
        <p class="card-desc">Mỗi thiết bị sở hữu một phiên độc lập (lưu hash SHA-256). Thu hồi 1 thiết bị sẽ không ảnh hưởng các thiết bị hoặc Super Admin khác.</p>
        ${
          this.tabLoading
            ? `<div class="empty-state">⏳ Đang tải danh sách phiên...</div>`
            : this.activeSessions.length === 0
              ? `<div class="empty-state">Chưa có phiên OAuth trực tiếp nào đang hoạt động.</div>`
              : `<div class="table-wrap"><table>
                  <thead><tr><th>Super Admin</th><th>Thiết bị / Trình duyệt</th><th>IP</th><th>Đăng nhập lúc</th><th>Hoạt động cuối</th><th>Thao tác</th></tr></thead>
                  <tbody>
                    ${this.activeSessions
                      .map(
                        (s) => `<tr>
                          <td>
                            <b>${esc(s.displayName)}</b> <span class="mono">@${esc(s.providerLogin)}</span>
                            <div class="mono" style="color:var(--muted)">#${s.providerUserId} ${s.current ? `<span class="badge online">PHIÊN HIỆN TẠI</span>` : ""}</div>
                          </td>
                          <td class="mono" style="max-width:280px;word-break:break-word">${esc(s.deviceLabel)}</td>
                          <td class="mono">${esc(s.ipAddress ?? "—")}</td>
                          <td>${fmtDate(s.createdAt)}</td>
                          <td>${fmtDate(s.lastSeenAt)}</td>
                          <td>
                            <button class="btn sm danger" type="button" data-revoke-session="${esc(s.id)}">Thu hồi</button>
                          </td>
                        </tr>`
                      )
                      .join("")}
                  </tbody>
                </table></div>`
        }
      </div>
    `;
  }

  private bindEvents() {
    this.root.querySelectorAll<HTMLButtonElement>("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => void this.switchTab(btn.dataset.nav as AdminTab));
    });
    this.root.querySelector("#btn-admin-logout")?.addEventListener("click", () => void this.handleLogout());
    this.root.querySelector("#btn-reload-tab")?.addEventListener("click", () => void this.loadActiveTab());

    // Players tab
    this.root.querySelector("#btn-player-search")?.addEventListener("click", () => {
      this.playerSearch = (this.root.querySelector("#player-search-input") as HTMLInputElement)?.value.trim() ?? "";
      this.playerStatusFilter = (this.root.querySelector("#player-status-select") as HTMLSelectElement)?.value ?? "all";
      void this.loadActiveTab();
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-inspect-player]").forEach((btn) => {
      btn.addEventListener("click", () => void this.openPlayerDrawer(btn.dataset.inspectPlayer!));
    });

    // Items tab
    this.root.querySelector("#btn-item-search")?.addEventListener("click", () => {
      this.itemSearch = (this.root.querySelector("#item-search-input") as HTMLInputElement)?.value.trim() ?? "";
      this.itemCategory = (this.root.querySelector("#item-cat-select") as HTMLSelectElement)?.value ?? "all";
      this.itemRarity = (this.root.querySelector("#item-rarity-select") as HTMLSelectElement)?.value ?? "all";
      void this.loadActiveTab();
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-inspect-item]").forEach((btn) => {
      btn.addEventListener("click", () => void this.openItemDrawer(btn.dataset.inspectItem!));
    });

    // Drawer close
    const closeDrawer = () => {
      this.inspectedPlayer = null;
      this.inspectedItem = null;
      this.render();
    };
    this.root.querySelector("#btn-close-drawer")?.addEventListener("click", closeDrawer);
    this.root.querySelector("#drawer-backdrop")?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeDrawer();
    });

    // Player drawer actions
    if (this.inspectedPlayer) {
      const target = this.inspectedPlayer;
      this.root.querySelector("#btn-drawer-ban")?.addEventListener("click", async () => {
        const reason = (this.root.querySelector("#drawer-ban-reason") as HTMLInputElement)?.value.trim() ?? "";
        const rawHours = (this.root.querySelector("#drawer-ban-hours") as HTMLSelectElement)?.value;
        const durationHours = rawHours === "perm" ? null : Number(rawHours);
        try {
          await this.api.banPlayer(target.userId, reason, durationHours);
          this.banner = { tone: "good", text: `Đã khóa tài khoản ${target.username} và ghi nhận Audit Log.` };
          await this.openPlayerDrawer(target.userId);
          void this.loadActiveTab();
        } catch (err) {
          this.banner = { tone: "error", text: err instanceof Error ? err.message : "Ban thất bại." };
          this.render();
        }
      });
      this.root.querySelector("#btn-drawer-unban")?.addEventListener("click", async () => {
        try {
          await this.api.unbanPlayer(target.userId);
          this.banner = { tone: "good", text: `Đã mở khóa tài khoản ${target.username}.` };
          await this.openPlayerDrawer(target.userId);
          void this.loadActiveTab();
        } catch (err) {
          this.banner = { tone: "error", text: err instanceof Error ? err.message : "Unban thất bại." };
          this.render();
        }
      });
      this.root.querySelector("#btn-drawer-mute")?.addEventListener("click", async () => {
        const reason = (this.root.querySelector("#drawer-mute-reason") as HTMLInputElement)?.value.trim() ?? "";
        const sec = Number((this.root.querySelector("#drawer-mute-sec") as HTMLSelectElement)?.value ?? 300);
        try {
          await this.api.mutePlayer(target.userId, sec, reason);
          this.banner = { tone: "good", text: `Đã mute chat ${target.username} trong ${sec} giây.` };
          await this.openPlayerDrawer(target.userId);
        } catch (err) {
          this.banner = { tone: "error", text: err instanceof Error ? err.message : "Mute thất bại." };
          this.render();
        }
      });
      this.root.querySelector("#btn-drawer-role")?.addEventListener("click", async () => {
        const role = (this.root.querySelector("#drawer-role-select") as HTMLSelectElement)?.value as StaffRole;
        try {
          await this.api.setPlayerRole(target.userId, role);
          this.banner = { tone: "good", text: `Đã cập nhật vai trò ${target.username} -> ${role}.` };
          await this.openPlayerDrawer(target.userId);
          void this.loadActiveTab();
        } catch (err) {
          this.banner = { tone: "error", text: err instanceof Error ? err.message : "Cập nhật quyền thất bại." };
          this.render();
        }
      });
      this.root.querySelector("#btn-drawer-quick-gift")?.addEventListener("click", () => {
        this.rewardDraft.targetMode = "single";
        this.rewardDraft.recipientsText = target.username;
        this.inspectedPlayer = null;
        void this.switchTab("rewards");
      });
    }

    // Item drawer actions
    if (this.inspectedItem) {
      const targetItem = this.inspectedItem.item;
      this.root.querySelector("#btn-save-item-override")?.addEventListener("click", async () => {
        const enabled = (this.root.querySelector("#item-ov-enabled") as HTMLInputElement).checked;
        const tradable = (this.root.querySelector("#item-ov-tradable") as HTMLInputElement).checked;
        const sellVal = (this.root.querySelector("#item-ov-sell") as HTMLInputElement).value.trim();
        const buyVal = (this.root.querySelector("#item-ov-buy") as HTMLInputElement).value.trim();
        const notes = (this.root.querySelector("#item-ov-notes") as HTMLInputElement).value;
        try {
          await this.api.updateItemOverride(targetItem.id, {
            enabled,
            tradable,
            sellPrice: sellVal === "" ? null : Number(sellVal),
            buyPrice: buyVal === "" ? null : Number(buyVal),
            notes,
          });
          this.banner = { tone: "good", text: `Đã lưu cấu hình vật phẩm ${targetItem.name}.` };
          await this.openItemDrawer(targetItem.id);
          void this.loadActiveTab();
        } catch (err) {
          this.banner = { tone: "error", text: err instanceof Error ? err.message : "Lưu cấu hình thất bại." };
          this.render();
        }
      });
    }

    // Rewards tab actions
    const syncRewardDraftFromDom = () => {
      const modeEl = this.root.querySelector("#rw-target-mode") as HTMLSelectElement | null;
      const typeEl = this.root.querySelector("#rw-mail-type") as HTMLSelectElement | null;
      const recEl = this.root.querySelector("#rw-recipients") as HTMLInputElement | null;
      const subjEl = this.root.querySelector("#rw-subject") as HTMLInputElement | null;
      const bodyEl = this.root.querySelector("#rw-body") as HTMLTextAreaElement | null;
      const expEl = this.root.querySelector("#rw-expiry") as HTMLInputElement | null;
      if (modeEl) this.rewardDraft.targetMode = modeEl.value as typeof this.rewardDraft.targetMode;
      if (typeEl) this.rewardDraft.mailType = typeEl.value as MailType;
      if (recEl) this.rewardDraft.recipientsText = recEl.value;
      if (subjEl) this.rewardDraft.subject = subjEl.value;
      if (bodyEl) this.rewardDraft.body = bodyEl.value;
      if (expEl) this.rewardDraft.expiresInDays = Math.max(1, Math.min(90, Number(expEl.value) || 14));
    };

    this.root.querySelector("#rw-target-mode")?.addEventListener("change", () => {
      syncRewardDraftFromDom();
      this.render();
    });
    this.root.querySelector<HTMLInputElement>("#rw-att-item-filter")?.addEventListener("input", (e) => {
      this.rewardItemFilter = (e.currentTarget as HTMLInputElement).value;
      const itemSelect = this.root.querySelector<HTMLSelectElement>("#rw-att-item");
      if (itemSelect) {
        itemSelect.innerHTML = this.renderRewardItemOptions(this.rewardItemFilter);
      }
    });
    this.root.querySelector("#btn-rw-add-att")?.addEventListener("click", () => {
      syncRewardDraftFromDom();
      const kind = (this.root.querySelector("#rw-att-kind") as HTMLSelectElement).value;
      const qty = Math.max(1, Math.floor(Number((this.root.querySelector("#rw-att-qty") as HTMLInputElement).value) || 1));
      const enh = Math.max(0, Math.min(10, Math.floor(Number((this.root.querySelector("#rw-att-enh") as HTMLInputElement).value) || 0)));
      const itemId = (this.root.querySelector("#rw-att-item") as HTMLSelectElement).value;
      if (kind === "gold" || kind === "prism_shards") {
        this.rewardDraft.attachments.push({ kind: "currency", currency: kind, amount: qty });
      } else {
        if (!itemId || !ITEMS[itemId]) return;
        this.rewardDraft.attachments.push({ kind: "item", defId: itemId, qty, enhanceLevel: enh });
      }
      this.render();
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-remove-att]").forEach((btn) => {
      btn.addEventListener("click", () => {
        syncRewardDraftFromDom();
        const idx = Number(btn.dataset.removeAtt);
        this.rewardDraft.attachments.splice(idx, 1);
        this.render();
      });
    });
    this.root.querySelector("#btn-rw-send")?.addEventListener("click", async () => {
      syncRewardDraftFromDom();
      const names = this.rewardDraft.recipientsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      try {
        const res = await this.api.sendRewards({
          targetMode: this.rewardDraft.targetMode,
          targetUsernames: names,
          mailType: this.rewardDraft.mailType,
          subject: this.rewardDraft.subject,
          body: this.rewardDraft.body,
          expiresInDays: this.rewardDraft.expiresInDays,
          attachments: this.rewardDraft.attachments,
        });
        this.banner = {
          tone: "good",
          text: `✓ Đã phát quà thành công cho ${res.deliveredCount}/${res.recipientCount} người chơi (${res.notifiedOnlineCount} nhận thông báo trực tiếp)!`,
        };
        this.rewardDraft.subject = "";
        this.rewardDraft.body = "";
        this.rewardDraft.attachments = [];
        await this.loadActiveTab();
      } catch (err) {
        this.banner = { tone: "error", text: err instanceof Error ? err.message : "Gửi quà thất bại." };
        this.render();
      }
    });

    // Audit tab
    this.root.querySelector("#btn-audit-filter")?.addEventListener("click", () => {
      this.auditActorFilter = (this.root.querySelector("#audit-actor-input") as HTMLInputElement)?.value.trim() ?? "";
      this.auditActionFilter = (this.root.querySelector("#audit-action-input") as HTMLInputElement)?.value.trim() ?? "";
      void this.loadActiveTab();
    });

    // Sessions tab
    this.root.querySelectorAll<HTMLButtonElement>("[data-revoke-session]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const sessionId = btn.dataset.revokeSession!;
        try {
          await this.api.revokeSession(sessionId);
          if (this.me?.sessionId === sessionId) {
            await this.handleLogout();
            return;
          }
          this.banner = { tone: "good", text: `Đã thu hồi phiên quản trị ${sessionId.slice(0, 8)}… và ghi Audit Log.` };
          await this.loadActiveTab();
        } catch (err) {
          this.banner = { tone: "error", text: err instanceof Error ? err.message : "Thu hồi phiên thất bại." };
          this.render();
        }
      });
    });
  }
}

window.addEventListener("DOMContentLoaded", () => {
  const root = document.getElementById("admin-root");
  if (root) new PixTelAdminApp(root);
});
