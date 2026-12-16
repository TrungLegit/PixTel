import { getClassDef } from "../data/classes";
import { drawPixelfxHero, getClassShowcaseEquipment } from "../graphics/pixelfxHeroModels";
import { createFrame, clearFrame, createFx } from "../vfx/pixelfx/core/index.js";
import { PIXELFX_MODS } from "../vfx/vfxManager";
import type { PixelfxFrame, PixelfxInstance } from "../vfx/pixelfxTypes";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import { bgm } from "../audio/bgmSequencer";
import { DEFAULT_HERO_NAME, isProfanePlayerName, MAX_PLAYER_NAME_LENGTH, sanitizePlayerName } from "../utils/playerName";
import { RandomHeroNameRoller } from "../utils/randomHeroNames";
import {
  hasBackendApi,
  isGatewayWsConfigured,
} from "../config/api";
import {
  AccountClient,
  AccountEmailFallbackRequiredError,
  type PlayerAccount,
} from "../net/accountClient";
import { HttpCloudSaveProvider } from "../net/cloudSaveClient";
import { MailboxClient } from "../net/mailboxClient";
import { GameGatewayClient } from "../net/gameGatewayClient";
import type { GameServerSummary } from "../net/protocol";
import { renderPixtelLogo } from "./pixelLogo";
import { escapeHtml, renderPixelIcon } from "./pixelUiKit";
import { applyUiFontScale, loadUiFontScale } from "../utils/typography";
import { buildWikiUrl } from "../wiki/wikiLinks";

const LAST_NAME_KEY = "pixtel_last_player_name";

/**
 * Dedicated Home / Title Screen shown on first launch:
 * Account flow: Sign in -> choose a public server -> select class -> start adventure.
 */
export interface HomeScreenOptions {
  onboardingManaged?: boolean;
}

export class HomeScreenUI {
  private readonly onboardingManaged: boolean;
  private root: HTMLElement;
  private bgCanvas: HTMLCanvasElement;
  private bgCtx: CanvasRenderingContext2D;
  private logoCanvas: HTMLCanvasElement;
  private logoCtx: CanvasRenderingContext2D;
  private logoBuffer: HTMLCanvasElement;
  private logoBufferCtx: CanvasRenderingContext2D;
  private nameInput: HTMLInputElement;
  private nameHintEl: HTMLElement;
  private continueBtn: HTMLButtonElement;
  private inviteBannerEl: HTMLElement;

  // Live pixelfx two-buffer compositor for floating prism waves on the Home canvas
  private fxFrame: PixelfxFrame;
  private fxColorCv: HTMLCanvasElement;
  private fxColorCtx: CanvasRenderingContext2D;
  private fxColorImg: ImageData;
  private fxColorU32: Uint32Array;
  private fxLightCv: HTMLCanvasElement;
  private fxLightCtx: CanvasRenderingContext2D;
  private fxLightImg: ImageData;
  private fxLightU32: Uint32Array;
  private activeFx: PixelfxInstance[] = [];
  private fxWaveTimer = 0.2;
  private fxBurstTimer = 1.1;

  private pendingRoomCode = "";
  private readonly nameRoller = new RandomHeroNameRoller();
  private rafId = 0;
  private lastT = 0;
  private animT = 0;
  private game: PixTelOpenWorldGame;
  private accountRestorePending = false;
  private cloudOnlySessionReady = false;
  private currentAccount: PlayerAccount | null = null;
  private readonly accountClient = new AccountClient({
    onSessionChange: (token, leaseId) => {
      if (this.onboardingManaged) return;
      this.game.gateway.updateAccessToken(token, leaseId);
    },
    onPasswordRecovery: () => {
      if (this.onboardingManaged) return;
      this._enterPasswordRecoveryMode();
    },
    onSessionSuperseded: (message) => {
      if (this.onboardingManaged) return;
      void this._handleSessionSuperseded(message);
    },
  });
  private readonly accountStatusEl: HTMLElement;
  private readonly accountFormEl: HTMLElement;
  private readonly accountEmailInput: HTMLInputElement;
  private readonly accountUsernameInput: HTMLInputElement;
  private readonly accountPasswordInput: HTMLInputElement;
  private readonly accountForgotButton: HTMLButtonElement | null;
  private readonly accountResendButton: HTMLButtonElement | null;
  private readonly accountLoginButton: HTMLButtonElement;
  private readonly accountRegisterButton: HTMLButtonElement;
  private readonly recoveryFormEl: HTMLElement | null;
  private readonly recoveryPasswordInput: HTMLInputElement | null;
  private readonly recoverySaveButton: HTMLButtonElement | null;
  private readonly recoveryCancelButton: HTMLButtonElement | null;
  private readonly accountLogoutButton: HTMLButtonElement;
  private readonly accountImportButton: HTMLButtonElement;
  private readonly serverPanel: HTMLElement;
  private readonly serverSelect: HTMLSelectElement;
  private readonly serverStatus: HTMLElement;
  private readonly serverConnectButton: HTMLButtonElement;
  private loadingServers = false;
  private serverConnectInFlight = false;
  private pendingPostConnectAction: "class_select" | "continue" = "class_select";

  constructor(game: PixTelOpenWorldGame, options: HomeScreenOptions = {}) {
    this.game = game;
    this.onboardingManaged = Boolean(options.onboardingManaged);
    this.root = document.getElementById("screen-home")!;
    this.bgCanvas = document.getElementById("home-bg-canvas") as HTMLCanvasElement;
    this.bgCtx = this.bgCanvas.getContext("2d")!;
    this.bgCtx.imageSmoothingEnabled = false;

    this.logoCanvas = document.getElementById("pixtel-home-logo") as HTMLCanvasElement;
    this.logoCtx = this.logoCanvas.getContext("2d")!;
    this.logoCtx.imageSmoothingEnabled = false;
    this.logoBuffer = document.createElement("canvas");
    this.logoBuffer.width = 240;
    this.logoBuffer.height = 88;
    this.logoBufferCtx = this.logoBuffer.getContext("2d")!;
    this.logoBufferCtx.imageSmoothingEnabled = false;

    this.nameInput = document.getElementById("home-name-input") as HTMLInputElement;
    this.nameHintEl = document.getElementById("home-name-hint")!;
    this.continueBtn = document.getElementById("btn-home-continue") as HTMLButtonElement;
    this.inviteBannerEl = document.getElementById("home-room-invite-banner")!;
    this.accountStatusEl = document.getElementById("home-account-status")!;
    this.accountFormEl = document.getElementById("home-account-form")!;
    this.accountEmailInput = document.getElementById("home-account-email") as HTMLInputElement;
    this.accountUsernameInput = document.getElementById("home-account-username") as HTMLInputElement;
    this.accountPasswordInput = document.getElementById("home-account-password") as HTMLInputElement;
    this.accountForgotButton = document.getElementById("btn-account-forgot") as HTMLButtonElement | null;
    this.accountResendButton = document.getElementById("btn-account-resend") as HTMLButtonElement | null;
    this.accountLoginButton = document.getElementById("btn-account-login") as HTMLButtonElement;
    this.accountRegisterButton = document.getElementById("btn-account-register") as HTMLButtonElement;
    this.recoveryFormEl = document.getElementById("home-recovery-form");
    this.recoveryPasswordInput = document.getElementById("home-recovery-password") as HTMLInputElement | null;
    this.recoverySaveButton = document.getElementById("btn-account-save-password") as HTMLButtonElement | null;
    this.recoveryCancelButton = document.getElementById("btn-account-cancel-recovery") as HTMLButtonElement | null;
    this.accountLogoutButton = document.getElementById("btn-account-logout") as HTMLButtonElement;
    this.accountImportButton = document.getElementById("btn-account-import-save") as HTMLButtonElement;
    this.serverPanel = document.getElementById("home-server-panel")!;
    this.serverSelect = document.getElementById("home-server-select") as HTMLSelectElement;
    this.serverStatus = document.getElementById("home-server-status")!;
    this.serverConnectButton = document.getElementById("btn-home-server-connect") as HTMLButtonElement;

    const w = this.bgCanvas.width;
    const h = this.bgCanvas.height;
    this.fxFrame = createFrame(w, h, 0, 0);
    this.fxColorCv = document.createElement("canvas");
    this.fxColorCv.width = w;
    this.fxColorCv.height = h;
    this.fxColorCtx = this.fxColorCv.getContext("2d")!;
    this.fxColorImg = this.fxColorCtx.createImageData(w, h);
    this.fxColorU32 = new Uint32Array(this.fxColorImg.data.buffer);

    this.fxLightCv = document.createElement("canvas");
    this.fxLightCv.width = w;
    this.fxLightCv.height = h;
    this.fxLightCtx = this.fxLightCv.getContext("2d")!;
    this.fxLightImg = this.fxLightCtx.createImageData(w, h);
    this.fxLightU32 = new Uint32Array(this.fxLightImg.data.buffer);

    // Restore last entered name if present (automatically purge profane legacy names!)
    applyUiFontScale(loadUiFontScale());
    this._cleanAndRestoreStoredName();
    this._decorateButtons();

    document.getElementById("btn-home-random-name")?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playUiClick();
      const roll = this.nameRoller.roll(this.nameInput.value);
      this.nameInput.value = roll.name;
      this.game.pendingPlayerName = roll.name;
      this.game.coop.playerName = roll.name;
      this._persistLastName(roll.name);
      this._setHint(`Đã chọn danh hiệu: ★ ${roll.name}`, "#5ef2ff");
    });

    this.nameInput.addEventListener("input", () => {
      const val = this.nameInput.value.replace(/\s+/g, " ").trim().slice(0, MAX_PLAYER_NAME_LENGTH);
      if (!val) {
        this._setHint(`Nhập tên nhân vật (1–${MAX_PLAYER_NAME_LENGTH} ký tự) hoặc nhấn 🎲 Ngẫu Nhiên!`, "#ffe066");
      } else if (isProfanePlayerName(val)) {
        this._setHint("⚠ Tên nhân vật chứa từ ngữ không phù hợp. Hãy chọn tên lịch sự hơn nhé!", "#ff6677");
      } else {
        this.game.pendingPlayerName = val;
        this._setHint(`Tên hiển thị trong thế giới & Co-op: ★ ${val}`, "#88e6ff");
      }
    });

    this.nameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        this._proceedToClassSelect();
      }
    });

    document.getElementById("btn-home-next-class")?.addEventListener("click", () => {
      this._proceedToClassSelect();
    });

    this.continueBtn.addEventListener("click", () => {
      void this._continueSavedGame();
    });

    document.getElementById("btn-home-watch-story")?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playUiClick();
      const chosen = this._resolveValidName(false);
      this.game.pendingPlayerName = chosen;
      this.game.player.name = chosen;
      this.game.playCutscene("scene_intro", "home");
    });

    document.getElementById("btn-home-select-server")?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playUiClick();
      this._focusServerPanel();
    });

    document.getElementById("btn-home-tutorial")?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playUiClick();
      this.game.openTutorialFromTitle("home");
    });

    document.getElementById("btn-home-wiki")?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playUiClick();
      window.open(buildWikiUrl("home"), "_blank", "noopener,noreferrer");
    });

    this.accountLoginButton.addEventListener("click", () => void this._authenticateAccount(false));
    this.accountRegisterButton.addEventListener("click", () => void this._authenticateAccount(true));
    this.accountForgotButton?.addEventListener("click", () => void this._handleForgotPassword());
    this.accountResendButton?.addEventListener("click", () => void this._handleResendConfirmation());
    this.recoverySaveButton?.addEventListener("click", () => void this._handleSaveRecoveredPassword());
    this.recoveryCancelButton?.addEventListener("click", () => this._exitPasswordRecoveryMode());
    this.accountUsernameInput.addEventListener("blur", () => {
      if (!this.accountEmailInput.value.trim()) {
        const remembered = this.accountClient.lookupRememberedEmail(this.accountUsernameInput.value);
        if (remembered) {
          this.accountEmailInput.value = remembered;
        }
      }
    });
    this.accountEmailInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !this.accountLoginButton.disabled && this.accountPasswordInput.value) {
        e.preventDefault();
        void this._authenticateAccount(false);
      }
    });
    this.accountPasswordInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !this.accountLoginButton.disabled) {
        e.preventDefault();
        void this._authenticateAccount(false);
      }
    });
    this.accountLogoutButton.addEventListener("click", () => void this._logoutAccount());
    this.accountImportButton.addEventListener("click", () => void this._importLocalSave());
    document.getElementById("btn-home-server-refresh")?.addEventListener("click", () => void this._loadServers());
    this.serverConnectButton.addEventListener("click", () => void this._connectGameServer());
    window.setInterval(() => {
      if (!this.onboardingManaged && this.currentAccount && hasBackendApi() && !this.root.classList.contains("hidden")) {
        void this._loadServers();
      }
    }, 15_000);
    this.game.saveSys.onCloudStatusChange((status) => {
      const state = document.getElementById("hud-save-sync-state");
      if (state) {
        const labels = {
          idle: ["◇", "Chỉ lưu trong phiên"],
          pending: ["◌", "Đang chờ đồng bộ save"],
          syncing: ["◌", "Đang đồng bộ save"],
          saved: ["✓", "Save đã đồng bộ"],
          offline: ["◌", "Đang đánh thức máy chủ / chờ mạng"],
          conflict: ["!", "Có xung đột save — cần chọn nhập local"],
          session_expired: ["!", "Phiên đăng nhập hết hạn — hãy đăng nhập lại"],
          error: ["!", "Lỗi đồng bộ save"],
        } as const;
        const [icon, label] = labels[status];
        state.textContent = icon;
        state.title = label;
        state.setAttribute("aria-label", label);
        state.dataset.state = status;
      }
      if (status === "session_expired") {
        this.accountStatusEl.textContent = "⚠ Phiên đăng nhập hết hạn — hãy đăng nhập lại để tiếp tục lưu cloud.";
        this.accountStatusEl.style.color = "#ffcc66";
        if (this.game.running) {
          this.game.uiToast("⚠ Phiên đăng nhập hết hạn — hãy đăng nhập lại để lưu cloud.", "warn");
        }
      }
    });
    const saveAndFlush = () => {
      if (this.game.running) this.game.saveGame(false);
      void this.game.saveSys.flushCloudSave().catch((error: unknown) => {
        console.warn("Could not flush cloud save before leaving the page.", error);
      });
    };
    window.setInterval(() => {
      if (this.game.running) {
        this.game.saveGame(false);
        void this.game.saveSys.flushCloudSave().catch((error: unknown) => {
          console.warn("Periodic cloud save failed.", error);
        });
      }
    }, 45_000);
    window.addEventListener("pagehide", saveAndFlush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveAndFlush();
    });
    if (!this.onboardingManaged) {
      this._setTitleActionsDisabled(true);
      void this._restoreAccount();
    } else {
      this.accountRestorePending = false;
      this._setTitleActionsDisabled(false);
    }
  }

  private async _restoreAccount() {
    if (this.onboardingManaged) {
      this.accountRestorePending = false;
      this._setTitleActionsDisabled(false);
      return;
    }
    try {
      const account = await this.accountClient.restore();
      await this._setAccount(account);
      if (this.accountClient.isPasswordRecoveryPending) {
        this._enterPasswordRecoveryMode();
      } else if (!account && !this.accountClient.isConfigured && !hasBackendApi()) {
        this.accountStatusEl.textContent =
          "Khách — có thể Tạo Tài Khoản / Đăng Nhập ngay bên dưới hoặc bấm CHƠI NGAY tạm thời.";
      }
      if (!this.root.classList.contains("hidden")) this.show();
    } catch (error) {
      this.accountStatusEl.textContent =
        error instanceof Error ? error.message : "Không thể khôi phục phiên tài khoản.";
      this.accountStatusEl.style.color = "#ff8899";
    } finally {
      this.accountRestorePending = false;
      this._setTitleActionsDisabled(false);
    }
  }

  private _setTitleActionsDisabled(disabled: boolean) {
    for (const selector of [
      "#btn-account-login",
      "#btn-account-register",
      "#btn-account-forgot",
    ]) {
      const button = document.querySelector<HTMLButtonElement>(selector);
      if (button) button.disabled = disabled;
    }
  }

  private _requiresGatewayBeforePlay(): boolean {
    return (
      Boolean(this.currentAccount) &&
      hasBackendApi() &&
      isGatewayWsConfigured() &&
      !this.cloudOnlySessionReady &&
      this.game.gateway.status !== "connected"
    );
  }

  private async _authenticateAccount(register: boolean) {
    const email = this.accountEmailInput.value.trim();
    const username = this.accountUsernameInput.value.trim();
    const password = this.accountPasswordInput.value;
    this.accountResendButton?.classList.add("hidden");
    this.accountEmailInput.style.borderColor = "";
    this._setTitleActionsDisabled(true);
    this.accountStatusEl.textContent = register ? "Đang tạo tài khoản..." : "Đang đăng nhập...";
    this.accountStatusEl.style.color = "#bdc9df";
    try {
      const identifier = email || username;
      const account = register
        ? await this.accountClient.register(email, username, password)
        : await this.accountClient.login(identifier, password, email);
      this.accountPasswordInput.value = "";
      if (!account) {
        this.accountStatusEl.textContent = "Đã tạo tài khoản. Hãy mở email xác nhận rồi đăng nhập để lưu cloud.";
        this.accountStatusEl.style.color = "#70f0b4";
        this.accountResendButton?.classList.remove("hidden");
      } else {
        await this._setAccount(account);
        this.show();
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Không thể xác thực tài khoản.";
      const needsEmail = error instanceof AccountEmailFallbackRequiredError;
      this.accountStatusEl.textContent = msg;
      this.accountStatusEl.style.color = needsEmail ? "#ffcc66" : "#ff8899";
      if (needsEmail) {
        this.accountEmailInput.style.borderColor = "#ffe066";
        this.accountEmailInput.focus();
      }
      if (!register && msg.toLowerCase().includes("xác nhận") && email) {
        this.accountResendButton?.classList.remove("hidden");
      }
    } finally {
      this._setTitleActionsDisabled(false);
    }
  }

  private async _handleForgotPassword() {
    const identifier = this.accountEmailInput.value.trim() || this.accountUsernameInput.value.trim();
    this._setTitleActionsDisabled(true);
    this.accountStatusEl.textContent = "Đang gửi link đặt lại mật khẩu...";
    this.accountStatusEl.style.color = "#bdc9df";
    try {
      await this.accountClient.requestPasswordReset(identifier);
      this.accountStatusEl.textContent =
        "Nếu tài khoản tồn tại, email khôi phục mật khẩu đã được gửi! Hãy kiểm tra hộp thư (cả mục Spam).";
      this.accountStatusEl.style.color = "#70f0b4";
    } catch (error) {
      this.accountStatusEl.textContent =
        error instanceof Error ? error.message : "Không thể gửi yêu cầu khôi phục mật khẩu.";
      this.accountStatusEl.style.color = "#ff8899";
    } finally {
      this._setTitleActionsDisabled(false);
    }
  }

  private async _handleResendConfirmation() {
    const email = this.accountEmailInput.value.trim();
    if (!this.accountResendButton) return;
    this.accountResendButton.disabled = true;
    try {
      await this.accountClient.resendConfirmationEmail(email);
      this.accountStatusEl.textContent = "Đã gửi lại email xác nhận. Vui lòng kiểm tra hộp thư của bạn.";
      this.accountStatusEl.style.color = "#70f0b4";
      this.accountResendButton.classList.add("hidden");
    } catch (error) {
      this.accountStatusEl.textContent =
        error instanceof Error ? error.message : "Không thể gửi lại email xác nhận.";
      this.accountStatusEl.style.color = "#ff8899";
    } finally {
      this.accountResendButton.disabled = false;
    }
  }

  private _enterPasswordRecoveryMode() {
    this.accountFormEl.classList.add("hidden");
    this.recoveryFormEl?.classList.remove("hidden");
    this.accountStatusEl.textContent = "🔐 Nhập mật khẩu mới (10–128 ký tự) để hoàn tất khôi phục tài khoản.";
    this.accountStatusEl.style.color = "#5ef2ff";
    this.recoveryPasswordInput?.focus();
  }

  private _exitPasswordRecoveryMode() {
    this.recoveryFormEl?.classList.add("hidden");
    if (this.recoveryPasswordInput) this.recoveryPasswordInput.value = "";
    this.accountFormEl.classList.toggle("hidden", Boolean(this.currentAccount));
    if (!this.currentAccount) {
      this.accountStatusEl.textContent = "Khách — tiến trình chỉ tạm thời trong phiên này, không lưu vĩnh viễn.";
      this.accountStatusEl.style.color = "#bdc9df";
    }
  }

  private async _handleSaveRecoveredPassword() {
    const newPassword = this.recoveryPasswordInput?.value ?? "";
    if (this.recoverySaveButton) this.recoverySaveButton.disabled = true;
    this.accountStatusEl.textContent = "Đang cập nhật mật khẩu mới...";
    this.accountStatusEl.style.color = "#bdc9df";
    try {
      const account = await this.accountClient.completePasswordReset(newPassword);
      this._exitPasswordRecoveryMode();
      await this._setAccount(account);
      this.accountStatusEl.textContent = account
        ? `Đã cập nhật mật khẩu và đăng nhập lại: ${account.username}.`
        : "Đã cập nhật mật khẩu mới! Hãy đăng nhập lại.";
      this.accountStatusEl.style.color = "#70f0b4";
      this.show();
    } catch (error) {
      this.accountStatusEl.textContent =
        error instanceof Error ? error.message : "Không thể cập nhật mật khẩu mới.";
      this.accountStatusEl.style.color = "#ff8899";
    } finally {
      if (this.recoverySaveButton) this.recoverySaveButton.disabled = false;
    }
  }

  private async _handleSessionSuperseded(message: string) {
    if (this.onboardingManaged) return;
    await this._setAccount(null);
    this.accountStatusEl.textContent = message;
    this.accountStatusEl.style.color = "#ffcc66";
    if (this.game.running) {
      this.game.uiToast(`⚠ ${message}`, "warn");
    }
    this.show();
  }

  private async _logoutAccount() {
    if (this.onboardingManaged) return;
    this.accountLogoutButton.disabled = true;
    try {
      await this.accountClient.logout();
      await this._setAccount(null);
      this.show();
    } catch (error) {
      await this._setAccount(null);
      this.accountStatusEl.textContent =
        error instanceof Error ? `Đã xóa phiên trên thiết bị; máy chủ chưa xác nhận đăng xuất: ${error.message}` :
          "Đã xóa phiên trên thiết bị; máy chủ chưa xác nhận đăng xuất.";
      this.accountStatusEl.style.color = "#ffcc66";
      this.show();
    } finally {
      this.accountLogoutButton.disabled = false;
    }
  }

  private async _setAccount(account: PlayerAccount | null) {
    if (this.onboardingManaged) return;
    this.currentAccount = account;
    this.game.accountLoggedIn = Boolean(account);
    const backendReady = hasBackendApi();
    this.cloudOnlySessionReady = Boolean(account) && !isGatewayWsConfigured();
    if (account && this.game.saveSys.hasGuestProgress()) {
      this.game.saveSys.promoteGuestToAccount(account.username);
    }
    this.game.saveSys.setAccountScope(account?.username ?? null);
    this.game.saveSys.setCloudProvider(
      account && backendReady ? new HttpCloudSaveProvider(this.accountClient) : null
    );
    this.game.configureSocialAccount(account ? this.accountClient : null, account?.id ?? null);
    this.game.setMailboxClient(
      account && backendReady ? new MailboxClient(this.accountClient) : null,
      account?.role ?? "player"
    );
    const adminBtn = document.getElementById("btn-home-admin");
    if (adminBtn) {
      const isStaff =
        account?.role === "admin" || account?.role === "moderator" || account?.role === "super_admin";
      adminBtn.classList.toggle("hidden", !isStaff);
    }
    this.accountFormEl.classList.toggle("hidden", Boolean(account) || this.accountClient.isPasswordRecoveryPending);
    if (!this.accountClient.isPasswordRecoveryPending) {
      this.recoveryFormEl?.classList.add("hidden");
    }
    this.accountLogoutButton.classList.toggle("hidden", !account);
    this.accountImportButton.classList.add("hidden");
    if (!account) {
      this.serverPanel.classList.add("hidden");
      this.game.gateway.disconnect();
      this.accountStatusEl.textContent = "Khách — tiến trình chỉ tạm thời trong phiên này, không lưu vĩnh viễn.";
      this.accountStatusEl.style.color = "#bdc9df";
      return;
    }
    const token = await this.accountClient.accessToken();
    this.game.gateway.updateAccessToken(token, this.accountClient.sessionLeaseId);
    if (!this.nameInput.value.trim() || this.nameInput.value.trim() === DEFAULT_HERO_NAME) {
      const cleanName = sanitizePlayerName(account.username, DEFAULT_HERO_NAME);
      this.nameInput.value = cleanName;
      this.game.pendingPlayerName = cleanName;
    }
    if (!backendReady) {
      this.cloudOnlySessionReady = true;
      this.serverPanel.classList.add("hidden");
      this.game.gateway.disconnect();
      this.accountStatusEl.textContent =
        `Đã đăng nhập: ${account.username} · Lưu tiến trình theo tài khoản trên thiết bị (cấu hình VITE_SUPABASE_URL / VITE_API_URL để đồng bộ Cloud).`;
      this.accountStatusEl.style.color = "#70f0b4";
      return;
    }
    if (token && !isGatewayWsConfigured()) {
      const autoServerId = this.serverSelect.value || GameGatewayClient.getLastServerId();
      void this.game.gateway
        .connect(autoServerId, this.game.currentMapId, token, this.accountClient.sessionLeaseId)
        .catch(() => {});
    }
    this.serverPanel.classList.remove("hidden");
    void this._loadServers();
    void this.game.syncServerLootState().catch((error: unknown) => {
      console.warn("Could not sync server loot pity state on login:", error);
    });

    this.accountStatusEl.textContent = `Đang tải save cloud cho ${account.username}...`;
    this.accountStatusEl.style.color = "#bdc9df";
    try {
      const result = await this.game.saveSys.restoreCloudSave();
      if (result === "local-needs-import") {
        if (!this.game.saveSys.hasCloudSave) {
          try {
            await this.game.saveSys.importLocalSave();
            this.accountStatusEl.textContent = `Đã đăng nhập: ${account.username} · tiến trình đã được tự động đồng bộ lên cloud!`;
            this.accountStatusEl.style.color = "#70f0b4";
            return;
          } catch {
            // Fall back to explicit manual import button below if network failed.
          }
        }
        this.accountImportButton.classList.remove("hidden");
        this.accountStatusEl.textContent = "Có save local chưa nhập lên tài khoản. Hãy chọn nhập trước khi chơi tiếp.";
        this.accountStatusEl.style.color = "#ffcc66";
      } else if (result === "cloud") {
        this.accountStatusEl.textContent = `Đã đăng nhập: ${account.username} · save đã khôi phục từ cloud.`;
        this.accountStatusEl.style.color = "#70f0b4";
      } else {
        this.accountStatusEl.textContent = `Đã đăng nhập: ${account.username} · save mới sẽ được đồng bộ lên cloud.`;
        this.accountStatusEl.style.color = "#70f0b4";
      }
    } catch (error) {
      this.accountStatusEl.textContent = error instanceof Error
        ? `Đã đăng nhập, nhưng chưa tải được save cloud: ${error.message}`
        : "Đã đăng nhập, nhưng chưa tải được save cloud.";
      this.accountStatusEl.style.color = "#ffcc66";
    }
  }

  private async _loadServers() {
    if (this.loadingServers) return;
    this.loadingServers = true;
    this.serverStatus.textContent = "Đang tải danh sách máy chủ...";
    try {
      const servers = await GameGatewayClient.fetchServers();
      const previous = this.serverSelect.value || GameGatewayClient.getLastServerId();
      this.serverSelect.replaceChildren();
      for (const server of servers) {
        const option = document.createElement("option");
        option.value = server.id;
        option.textContent = this._serverOptionLabel(server);
        option.disabled = server.status === "full" || server.status === "maintenance";
        this.serverSelect.append(option);
      }
      if (servers.some((server) => server.id === previous && server.status !== "full" && server.status !== "maintenance")) {
        this.serverSelect.value = previous;
      }
      if (this.currentAccount) {
        this.serverStatus.textContent = servers.length
          ? "Chọn máy chủ (tối đa 50 người) rồi tiếp tục tới màn hình chọn Class."
          : "Chưa có máy chủ công cộng khả dụng.";
        this.serverStatus.style.color = "#bdc9df";
      } else {
        this.serverStatus.textContent = servers.length
          ? "Đang xem danh sách máy chủ công cộng. Đăng nhập để vào thế giới chung, hoặc dùng CHƠI NGAY → [P] Co-op không cần đăng nhập."
          : "Chưa có máy chủ công cộng khả dụng. Bạn vẫn có thể chơi Khách & lập phòng Co-op [P].";
        this.serverStatus.style.color = "#ffcc66";
      }
    } catch (error) {
      this.serverStatus.textContent = error instanceof Error
        ? `Không tải được danh sách máy chủ: ${error.message}`
        : "Không tải được danh sách máy chủ.";
      this.serverStatus.style.color = "#ffcc66";
    } finally {
      this.loadingServers = false;
    }
  }

  private _serverOptionLabel(server: GameServerSummary): string {
    const status = {
      available: "Thông thoáng",
      busy: "Đông",
      full: "Đầy",
      maintenance: "Bảo trì",
    }[server.status];
    return `${server.name} · ${server.onlinePlayers}/${server.capacity} · ${status}`;
  }

  private _focusServerPanel() {
    this.serverPanel.classList.remove("hidden");
    this.serverPanel.scrollIntoView({ behavior: "smooth", block: "center" });
    void this._loadServers();
    if (!this.currentAccount) {
      this.accountStatusEl.textContent =
        "Chế độ Khách: bạn có thể xem trạng thái máy chủ hoặc vào game dùng phòng Co-op [P]. Đăng nhập để kết nối máy chủ công cộng.";
      this.accountStatusEl.style.color = "#ffcc66";
      this.serverStatus.textContent =
        "Đăng nhập để kết nối máy chủ công cộng (tối đa 50 người), hoặc nhấn CHƠI NGAY và mở [P] Co-op.";
      this.serverStatus.style.color = "#ffcc66";
      return;
    }
    this.serverSelect.focus();
  }

  private async _connectGameServer(afterConnect?: "class_select" | "continue") {
    if (this.serverConnectInFlight) return;
    const nextAction = afterConnect ?? this.pendingPostConnectAction;
    this.serverConnectInFlight = true;
    this.serverConnectButton.disabled = true;
    this.serverStatus.style.color = "#bdc9df";
    this.serverStatus.textContent = "Đang lấy phiên đăng nhập...";
    try {
      if (!this.currentAccount) throw new Error("Hãy đăng nhập tài khoản trước khi chọn máy chủ.");
      const requireStrictName = nextAction !== "continue";
      const chosen = this._resolveValidName(requireStrictName);
      if (!chosen && requireStrictName) {
        sfx.playForgeFail();
        return;
      }
      if (chosen) {
        this.game.pendingPlayerName = chosen;
        this.game.player.name = chosen;
        this._persistLastName(chosen);
      }
      const token = await this.accountClient.accessToken();
      if (!token) throw new Error("Hãy đăng nhập tài khoản trước khi chọn máy chủ.");
      const serverId = this.serverSelect.value || GameGatewayClient.getLastServerId();
      if (!serverId) throw new Error("Chưa có máy chủ khả dụng.");

      await this.game.gateway.connect(serverId, this.game.currentMapId, token, this.accountClient.sessionLeaseId);
      if (!isGatewayWsConfigured()) {
        this.cloudOnlySessionReady = true;
      }
      this.serverStatus.textContent =
        this.game.gateway.statusDetail || "Đã kết nối máy chủ · Cloud Chat & Save Supabase sẵn sàng!";
      this.serverStatus.style.color = "#70f0b4";
      this.pendingPostConnectAction = "class_select";
      if (nextAction === "continue" && this.game.saveSys.hasSave()) {
        await this._continueSavedGame({ skipGatewayAutoConnect: true });
      } else {
        await this._proceedToClassSelect({ skipGatewayAutoConnect: true });
      }
    } catch (error) {
      this.serverStatus.textContent = error instanceof Error ? error.message : "Không thể kết nối máy chủ.";
      this.serverStatus.style.color = "#ff8899";
      this._focusServerPanel();
    } finally {
      this.serverConnectInFlight = false;
      this.serverConnectButton.disabled = false;
    }
  }

  private async _importLocalSave() {
    if (
      this.game.saveSys.hasCloudSave &&
      !window.confirm("Save local sẽ ghi đè phiên bản cloud hiện tại. Bạn có muốn tiếp tục không?")
    ) {
      return;
    }
    this.accountImportButton.disabled = true;
    this.accountStatusEl.textContent = this.game.saveSys.hasCloudSave
      ? "Đang thay thế save cloud bằng bản local..."
      : "Đang nhập save local lên cloud...";
    try {
      await this.game.saveSys.importLocalSave();
      this.accountImportButton.classList.add("hidden");
      this.accountStatusEl.textContent = "Đã nhập save local lên tài khoản. Tiến trình sẽ tự đồng bộ.";
      this.accountStatusEl.style.color = "#70f0b4";
      this.show();
    } catch (error) {
      this.accountStatusEl.textContent = error instanceof Error
        ? `Không thể nhập save local: ${error.message}`
        : "Không thể nhập save local.";
      this.accountStatusEl.style.color = "#ff8899";
    } finally {
      this.accountImportButton.disabled = false;
    }
  }

  setPendingRoomInvite(code: string) {
    this.pendingRoomCode = code.trim().toUpperCase();
    this._renderInviteBanner();
  }

  private _cleanAndRestoreStoredName() {
    try {
      const savedName = localStorage.getItem(LAST_NAME_KEY);
      if (savedName !== null) {
        if (isProfanePlayerName(savedName)) {
          localStorage.setItem(LAST_NAME_KEY, DEFAULT_HERO_NAME);
          this.nameInput.value = DEFAULT_HERO_NAME;
          this.game.pendingPlayerName = DEFAULT_HERO_NAME;
        } else if (savedName.trim()) {
          const clean = sanitizePlayerName(savedName, DEFAULT_HERO_NAME);
          this.nameInput.value = clean;
          this.game.pendingPlayerName = clean;
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private _persistLastName(name: string) {
    const clean = sanitizePlayerName(name, DEFAULT_HERO_NAME);
    try {
      localStorage.setItem(LAST_NAME_KEY, clean);
    } catch {
      // ignore
    }
  }

  private _setHint(text: string, color: string) {
    this.nameHintEl.textContent = text;
    this.nameHintEl.style.color = color;
  }

  private _triggerInputError(msg: string) {
    this.nameInput.focus();
    this.nameInput.classList.remove("shake-err");
    void this.nameInput.offsetWidth;
    this.nameInput.classList.add("shake-err");
    window.setTimeout(() => this.nameInput.classList.remove("shake-err"), 340);
    this._setHint(msg, "#ff6677");
  }

  private _resolveValidName(strict: boolean): string {
    const raw = this.nameInput.value.replace(/\s+/g, " ").trim().slice(0, MAX_PLAYER_NAME_LENGTH);
    if (!raw && strict) {
      this._triggerInputError("⚠ Vui lòng nhập tên nhân vật trước khi chọn Class!");
      return "";
    }
    if (raw && isProfanePlayerName(raw)) {
      if (strict) {
        this._triggerInputError("⚠ Tên nhân vật chứa từ ngữ không phù hợp. Vui lòng chọn tên lịch sự hơn!");
        return "";
      }
      return sanitizePlayerName(this.game.pendingPlayerName, DEFAULT_HERO_NAME);
    }
    return sanitizePlayerName(raw || this.game.pendingPlayerName, DEFAULT_HERO_NAME);
  }

  private async _continueSavedGame(opts: { skipGatewayAutoConnect?: boolean } = {}): Promise<void> {
    if (this.accountRestorePending) return;
    if (!opts.skipGatewayAutoConnect && this.serverConnectInFlight) return;
    sfx.unlock();
    this.pendingPostConnectAction = "continue";
    if (!opts.skipGatewayAutoConnect && this._requiresGatewayBeforePlay()) {
      if (!this.serverSelect.value) {
        await this._loadServers();
      }
      const targetServerId = this.serverSelect.value || GameGatewayClient.getLastServerId();
      if (targetServerId) {
        if (!this.serverSelect.value) {
          this.serverSelect.value = targetServerId;
        }
        await this._connectGameServer("continue");
        return;
      }
      this.serverStatus.textContent = "Đăng nhập xong, hãy chọn một máy chủ còn chỗ trước khi tiếp tục.";
      this.serverStatus.style.color = "#ffcc66";
      this._focusServerPanel();
      return;
    }
    sfx.playUiClick();
    this.pendingPostConnectAction = "class_select";
    this.game.loadSavedGame();
  }

  private async _proceedToClassSelect(opts: { skipGatewayAutoConnect?: boolean } = {}): Promise<void> {
    if (this.accountRestorePending) return;
    if (!opts.skipGatewayAutoConnect && this.serverConnectInFlight) return;
    sfx.unlock();
    this.pendingPostConnectAction = "class_select";
    const chosen = this._resolveValidName(true);
    if (!chosen) {
      sfx.playForgeFail();
      return;
    }
    if (!opts.skipGatewayAutoConnect && this._requiresGatewayBeforePlay()) {
      if (!this.serverSelect.value) {
        await this._loadServers();
      }
      const targetServerId = this.serverSelect.value || GameGatewayClient.getLastServerId();
      if (targetServerId) {
        if (!this.serverSelect.value) {
          this.serverSelect.value = targetServerId;
        }
        await this._connectGameServer("class_select");
        return;
      }
      this.serverStatus.textContent = "Đăng nhập xong, hãy chọn một máy chủ còn chỗ trước khi chọn Class.";
      this.serverStatus.style.color = "#ffcc66";
      this._focusServerPanel();
      return;
    }
    sfx.playUiClick();
    this.game.pendingPlayerName = chosen;
    this.game.player.name = chosen;
    this.game.coop.playerName = chosen;
    this._persistLastName(chosen);
    this.game.setModal("class_select", { switching: false });
  }

  private _renderInviteBanner() {
    if (!this.pendingRoomCode) {
      this.inviteBannerEl.classList.add("hidden");
      return;
    }
    this.inviteBannerEl.classList.remove("hidden");
    this.inviteBannerEl.innerHTML = `
      <div class="coop-invite-text">
        🤝 Lời mời Tổ Đội Co-op <b>[${this.pendingRoomCode}]</b> — Đặt tên rồi chọn Class hoặc bấm Co-op để vào phòng!
      </div>
    `;
  }

  show() {
    this.root.classList.remove("hidden");
    bgm.setTrack("login");
    bgm.unlock();
    if (this.currentAccount && hasBackendApi()) void this._loadServers();
    try {
      const rawLast = localStorage.getItem(LAST_NAME_KEY);
      if (rawLast && isProfanePlayerName(rawLast)) {
        localStorage.setItem(LAST_NAME_KEY, DEFAULT_HERO_NAME);
        if (!this.nameInput.value.trim() || isProfanePlayerName(this.nameInput.value)) {
          this.nameInput.value = DEFAULT_HERO_NAME;
        }
        this.game.pendingPlayerName = DEFAULT_HERO_NAME;
      } else if (isProfanePlayerName(this.nameInput.value)) {
        this.nameInput.value = DEFAULT_HERO_NAME;
        this.game.pendingPlayerName = DEFAULT_HERO_NAME;
      }
    } catch {
      // ignore
    }

    const saved = this.game.saveSys.load();
    if (saved) {
      const cls = getClassDef(saved.classId);
      const savedName = sanitizePlayerName(saved.player.name, DEFAULT_HERO_NAME);
      if (saved.player.name !== savedName) {
        saved.player.name = savedName;
        this.game.saveSys.save(saved);
      }
      this.continueBtn.classList.remove("hidden");
      this.continueBtn.innerHTML = `${renderPixelIcon("spark", 16)}<span>▶ TIẾP TỤC: ${escapeHtml(savedName)} (${escapeHtml(cls.vnName)} · LV.${saved.player.level})</span>`;
      if (!this.nameInput.value.trim() && savedName) {
        this.nameInput.value = savedName;
        this.game.pendingPlayerName = savedName;
      }
    } else {
      this.continueBtn.classList.add("hidden");
    }
    this._renderInviteBanner();
    const curVal = sanitizePlayerName(this.nameInput.value, "");
    if (curVal) {
      this._setHint(`Tên nhân vật sẵn sàng: ★ ${curVal} — Nhấn Enter hoặc Chọn Class!`, "#70f0b4");
    } else {
      this._setHint(`Nhập tên anh hùng của bạn (1–${MAX_PLAYER_NAME_LENGTH} ký tự), rồi chọn Class để bắt đầu!`, "#a8d8ff");
    }

    if (!this.rafId) {
      this.lastT = performance.now();
      const loop = (now: number) => {
        if (this.root.classList.contains("hidden")) {
          this.rafId = 0;
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastT) / 1000));
        this.lastT = now;
        this._tick(dt);
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }
  }

  hide() {
    this.root.classList.add("hidden");
  }

  private _decorateButtons() {
    const setBtn = (id: string, icon: Parameters<typeof renderPixelIcon>[0], size: number, label: string) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = `${renderPixelIcon(icon, size)}<span>${label}</span>`;
    };
    setBtn("btn-home-random-name", "spark", 12, "NGẪU NHIÊN");
    setBtn("btn-home-next-class", "sword", 16, "TIẾP TỤC → CHỌN CLASS");
    setBtn("btn-home-watch-story", "film", 14, "XEM PHIM CỐT TRUYỆN MỞ ĐẦU");
    setBtn("btn-home-select-server", "compass", 14, "CHỌN MÁY CHỦ");
    setBtn("btn-home-tutorial", "book", 14, "CẨM NANG TÂN THỦ [H]");
    setBtn("btn-home-wiki", "wiki", 14, "MỞ PIXTEL WIKI");
    setBtn("btn-home-admin", "shield", 14, "ADMIN DASHBOARD");
  }

  private _tick(dt: number) {
    this.animT += dt;
    renderPixtelLogo(this.logoBuffer, this.logoBufferCtx, this.logoCanvas, this.logoCtx, this.animT);

    // Spawn periodic pixelfx prism waves & rainbow bursts on the backdrop
    this.fxWaveTimer -= dt;
    if (this.fxWaveTimer <= 0) {
      this.fxWaveTimer = 2.6;
      const mod = PIXELFX_MODS["pixtel/color-wave"];
      if (mod) this.activeFx.push(createFx(mod, { x: 240, y: 126, radius: 135, seed: Math.floor(this.animT * 10) }));
    }
    this.fxBurstTimer -= dt;
    if (this.fxBurstTimer <= 0) {
      this.fxBurstTimer = 2.1;
      const mod = PIXELFX_MODS["pixtel/rainbow-burst"];
      if (mod) {
        this.activeFx.push(
          createFx(mod, {
            x: 240 + Math.round(Math.sin(this.animT) * 18),
            y: 110 + Math.round(Math.cos(this.animT * 1.4) * 8),
            seed: Math.floor(this.animT * 31) + 7,
          })
        );
      }
    }

    for (let i = this.activeFx.length - 1; i >= 0; i--) {
      this.activeFx[i].update(dt);
      if (this.activeFx[i].done()) this.activeFx.splice(i, 1);
    }

    this._renderBackdrop();
  }

  private _renderBackdrop() {
    const ctx = this.bgCtx;
    const w = this.bgCanvas.width;
    const h = this.bgCanvas.height;

    // 1. Night Aethel-16 sky gradient bands (crisp pixel bands)
    const skyBands = ["#060814", "#0a0e22", "#111632", "#191c42", "#221e4a", "#2b204d"];
    const bandH = Math.ceil(162 / skyBands.length);
    for (let i = 0; i < skyBands.length; i++) {
      ctx.fillStyle = skyBands[i];
      ctx.fillRect(0, i * bandH, w, bandH);
    }

    // 2. Twinkling 16-bit stars & floating chroma pixels
    for (let i = 0; i < 48; i++) {
      const sx = (i * 73 + 19) % w;
      const sy = (i * 41 + 9) % 132;
      const tw = Math.sin(this.animT * 2.5 + i * 1.3);
      if (tw > -0.25) {
        const cols = ["#ffe066", "#5ef2ff", "#ff88cc", "#70f0b4", "#ffffff"];
        ctx.fillStyle = cols[i % cols.length];
        ctx.fillRect(sx, sy, i % 6 === 0 ? 2 : 1, i % 6 === 0 ? 2 : 1);
      }
    }

    // 3. Distant 4-Biome silhouette mountain range (Meadow -> Quartz -> Amber -> Void)
    for (let x = 0; x < w; x += 4) {
      const mH = Math.round(
        26 +
          Math.sin(x * 0.018) * 18 +
          Math.cos(x * 0.044 + 1.2) * 10 +
          Math.sin(x * 0.09) * 5
      );
      const biomeCol =
        x < 120 ? "#132c26" : x < 240 ? "#162646" : x < 360 ? "#381e1c" : "#1c1330";
      ctx.fillStyle = biomeCol;
      ctx.fillRect(x, 168 - mH, 4, mH + 14);
      const ridgeCol =
        x < 120 ? "#245440" : x < 240 ? "#28507c" : x < 360 ? "#6a3324" : "#3a2460";
      ctx.fillStyle = ridgeCol;
      ctx.fillRect(x, 168 - mH, 4, 2);
    }

    // 4. Foreground grassy/stone ridge of Origin Town
    ctx.fillStyle = "#0c1220";
    ctx.fillRect(0, 178, w, h - 178);
    ctx.fillStyle = "#1a2840";
    ctx.fillRect(0, 178, w, 4);
    ctx.fillStyle = "#2d4868";
    for (let x = 0; x < w; x += 12) {
      ctx.fillRect(x, 178, 6, 2);
    }

    // 5. Center floating Great Chroma Prism Pillar
    const bob = Math.round(Math.sin(this.animT * 2.4) * 4);
    const cx = 240;
    const cy = 122 + bob;
    // Pedestal
    ctx.fillStyle = "#182238";
    ctx.fillRect(cx - 26, 170, 52, 10);
    ctx.fillStyle = "#2f446c";
    ctx.fillRect(cx - 22, 168, 44, 4);
    ctx.fillStyle = "#5ef2ff";
    ctx.fillRect(cx - 16, 170, 32, 2);

    // Prism Diamond
    const prismColors = ["#ff5577", "#ffe066", "#44ee88", "#4be8ff", "#c478ff"];
    for (let dy = -22; dy <= 22; dy += 2) {
      const halfW = Math.max(2, Math.round((1 - Math.abs(dy) / 24) * 14));
      const band = prismColors[Math.floor(((dy + 22 + this.animT * 18) / 9) % prismColors.length + prismColors.length) % prismColors.length];
      ctx.fillStyle = "#080a14";
      ctx.fillRect(cx - halfW - 1, cy + dy, halfW * 2 + 2, 2);
      ctx.fillStyle = band;
      ctx.fillRect(cx - halfW, cy + dy, halfW * 2, 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx - Math.max(1, Math.floor(halfW * 0.45)), cy + dy, 2, 2);
    }

    // 6. All 5 Hero Classes standing guard along the Origin Town ridge (left & right!)
    const walkFrame = Math.floor(this.animT * 4) % 4;
    const heroes: { id: "prism_knight" | "chroma_mage" | "bit_rogue" | "pixel_tinker" | "chroma_ranger"; x: number; facing: 1 | -1 }[] = [
      { id: "prism_knight", x: 54, facing: 1 },
      { id: "chroma_mage", x: 108, facing: 1 },
      { id: "chroma_ranger", x: 240, facing: 1 },
      { id: "bit_rogue", x: 372, facing: -1 },
      { id: "pixel_tinker", x: 426, facing: -1 },
    ];
    for (const hHero of heroes) {
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(hHero.x - 10, 188, 20, 4);
      drawPixelfxHero(ctx, {
        classId: hHero.id,
        equipment: getClassShowcaseEquipment(hHero.id),
        x: hHero.x,
        y: 190,
        rigScale: 1.0,
        drawScale: 1,
        walkFrame,
        facing: hHero.facing,
        animState: "idle",
        time: this.animT,
      });
    }

    // 7. Composite live pixelfx color + additive light buffers onto backdrop!
    if (this.activeFx.length > 0) {
      clearFrame(this.fxFrame);
      for (const fx of this.activeFx) {
        fx.draw(this.fxFrame, "back");
        fx.draw(this.fxFrame, "front");
      }
      this.fxColorU32.set(this.fxFrame.color);
      this.fxColorCtx.putImageData(this.fxColorImg, 0, 0);
      ctx.drawImage(this.fxColorCv, 0, 0);

      this.fxLightU32.set(this.fxFrame.light);
      this.fxLightCtx.putImageData(this.fxLightImg, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(this.fxLightCv, 0, 0);
      ctx.restore();
    }
  }
}
