import { getClassDef } from "../data/classes";
import { drawPixelfxHero, getClassShowcaseEquipment } from "../graphics/pixelfxHeroModels";
import { createFrame, clearFrame, createFx } from "../vfx/pixelfx/core/index.js";
import { PIXELFX_MODS } from "../vfx/vfxManager";
import type { PixelfxFrame, PixelfxInstance } from "../vfx/pixelfxTypes";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import { DEFAULT_HERO_NAME, isProfanePlayerName, sanitizePlayerName } from "../utils/playerName";
import { AccountClient, type PlayerAccount } from "../net/accountClient";
import { HttpCloudSaveProvider } from "../net/cloudSaveClient";
import { GameGatewayClient } from "../net/gameGatewayClient";
import type { GameServerSummary } from "../net/protocol";
import { renderPixtelLogo } from "./pixelLogo";

const LAST_NAME_KEY = "pixtel_last_player_name";

const RANDOM_HERO_NAMES = [
  "Aetherion",
  "Kaelen",
  "Quang Khải",
  "Tinh Vân",
  "Lăng Kính Sư",
  "Hỏa Long",
  "Sắc Ảnh",
  "Bạch Vũ",
  "Cầu Vồng",
  "Thiên Phong",
  "Lục Bảo",
  "Vệ Binh Lam",
];

/**
 * Dedicated Home / Title Screen shown on first launch:
 * Account flow: Sign in -> choose a public server -> select class -> start adventure.
 */
export class HomeScreenUI {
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
  private randomIdx = 0;
  private rafId = 0;
  private lastT = 0;
  private animT = 0;
  private game: PixTelOpenWorldGame;
  private currentAccount: PlayerAccount | null = null;
  private readonly accountClient: AccountClient;
  private readonly accountStatusEl: HTMLElement;
  private readonly accountFormEl: HTMLElement;
  private readonly accountEmailInput: HTMLInputElement;
  private readonly accountUsernameInput: HTMLInputElement;
  private readonly accountPasswordInput: HTMLInputElement;
  private readonly accountLoginButton: HTMLButtonElement;
  private readonly accountRegisterButton: HTMLButtonElement;
  private readonly accountForgotButton: HTMLButtonElement;
  private readonly accountResendButton: HTMLButtonElement;
  private readonly passwordResetBox: HTMLElement;
  private readonly newPasswordInput: HTMLInputElement;
  private readonly resetSubmitButton: HTMLButtonElement;
  private readonly resetCancelButton: HTMLButtonElement;
  private readonly accountLogoutButton: HTMLButtonElement;
  private readonly accountImportButton: HTMLButtonElement;
  private readonly serverPanel: HTMLElement;
  private readonly serverSelect: HTMLSelectElement;
  private readonly serverStatus: HTMLElement;
  private readonly serverConnectButton: HTMLButtonElement;
  private loadingServers = false;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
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
    this.accountClient = new AccountClient({
      onSessionChange: (token, leaseId) => {
        this.game.gateway.updateAccessToken(token, leaseId);
      },
      onPasswordRecovery: () => {
        this._showPasswordRecoveryBox();
      },
      onSessionSuperseded: (message) => {
        void this._handleSessionSuperseded(message);
      },
    });
    this.game.gateway.setTokenProvider(() => this.accountClient.accessToken());
    this.accountStatusEl = document.getElementById("home-account-status")!;
    this.accountFormEl = document.getElementById("home-account-form")!;
    this.accountEmailInput = document.getElementById("home-account-email") as HTMLInputElement;
    this.accountUsernameInput = document.getElementById("home-account-username") as HTMLInputElement;
    this.accountPasswordInput = document.getElementById("home-account-password") as HTMLInputElement;
    this.accountLoginButton = document.getElementById("btn-account-login") as HTMLButtonElement;
    this.accountRegisterButton = document.getElementById("btn-account-register") as HTMLButtonElement;
    this.accountForgotButton = document.getElementById("btn-account-forgot") as HTMLButtonElement;
    this.accountResendButton = document.getElementById("btn-account-resend") as HTMLButtonElement;
    this.passwordResetBox = document.getElementById("home-password-reset-box")!;
    this.newPasswordInput = document.getElementById("home-account-new-password") as HTMLInputElement;
    this.resetSubmitButton = document.getElementById("btn-account-reset-submit") as HTMLButtonElement;
    this.resetCancelButton = document.getElementById("btn-account-reset-cancel") as HTMLButtonElement;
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
    this._cleanAndRestoreStoredName();

    document.getElementById("btn-home-random-name")?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playUiClick();
      this.randomIdx = (this.randomIdx + 1) % RANDOM_HERO_NAMES.length;
      const pick = RANDOM_HERO_NAMES[this.randomIdx];
      this.nameInput.value = pick;
      this.game.pendingPlayerName = pick;
      this._persistLastName(pick);
      this._setHint(`Đã chọn danh hiệu: ★ ${pick}`, "#5ef2ff");
    });

    this.nameInput.addEventListener("input", () => {
      const val = this.nameInput.value.replace(/\s+/g, " ").trim().slice(0, 16);
      if (!val) {
        this._setHint("Nhập tên nhân vật (1–16 ký tự) hoặc nhấn 🎲 Ngẫu Nhiên!", "#ffe066");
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
      sfx.unlock();
      sfx.playUiClick();
      if (this.currentAccount && this.game.gateway.status !== "connected") {
        this._focusServerPanel();
        return;
      }
      this.game.loadSavedGame();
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

    this.accountLoginButton.addEventListener("click", () => void this._authenticateAccount(false));
    this.accountRegisterButton.addEventListener("click", () => void this._authenticateAccount(true));
    this.accountForgotButton.addEventListener("click", () => void this._requestPasswordReset());
    this.accountResendButton.addEventListener("click", () => void this._resendConfirmation());
    this.resetSubmitButton.addEventListener("click", () => void this._submitNewPassword());
    this.resetCancelButton.addEventListener("click", () => {
      this.newPasswordInput.value = "";
      this.passwordResetBox.classList.add("hidden");
    });
    this.accountLogoutButton.addEventListener("click", () => void this._logoutAccount());
    this.accountImportButton.addEventListener("click", () => void this._importLocalSave());
    document.getElementById("btn-home-server-refresh")?.addEventListener("click", () => void this._loadServers());
    this.serverConnectButton.addEventListener("click", () => void this._connectGameServer());
    window.setInterval(() => {
      if (this.currentAccount && !this.root.classList.contains("hidden")) {
        void this._loadServers();
      }
    }, 15_000);
    this.game.saveSys.onCloudStatusChange((status) => {
      const state = document.getElementById("hud-save-sync-state");
      if (state) {
        const labels = {
          idle: ["◇", "Chỉ lưu trong phiên"],
          syncing: ["◌", "Đang đồng bộ save"],
          saved: ["✓", "Save đã đồng bộ"],
          offline: ["◌", "Đang đánh thức máy chủ / chờ mạng"],
          conflict: ["!", "Có xung đột save — cần chọn nhập local"],
          session_expired: ["!", "Phiên đăng nhập hết hạn hoặc đã mở ở nơi khác — hãy đăng nhập lại"],
          error: ["!", "Lỗi đồng bộ save"],
        } as const;
        const [icon, label] = labels[status];
        state.textContent = icon;
        state.title = label;
        state.setAttribute("aria-label", label);
        state.dataset.state = status;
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
    this._setAuthActionsDisabled(true);
    void this._restoreAccount();
  }

  private async _restoreAccount() {
    try {
      const account = await this.accountClient.restore();
      if (this.game.running && !this.currentAccount && !account) {
        return;
      }
      if (this.game.running && account) {
        this.accountStatusEl.textContent = `Đã khôi phục phiên ${account.username} ở nền.`;
        return;
      }
      await this._setAccount(account);
      if (!account && !this.accountClient.isConfigured) {
        this.accountStatusEl.textContent = "Khách — cấu hình Supabase để đăng nhập và lưu cloud.";
      }
      if (!this.root.classList.contains("hidden")) this.show();
    } catch (error) {
      this.accountStatusEl.textContent =
        error instanceof Error ? error.message : "Không thể khôi phục phiên tài khoản.";
      this.accountStatusEl.style.color = "#ffcc66";
    } finally {
      this._setAuthActionsDisabled(false);
    }
  }

  private _setAuthActionsDisabled(disabled: boolean) {
    for (const button of [
      this.accountLoginButton,
      this.accountRegisterButton,
      this.accountForgotButton,
      this.accountResendButton,
    ]) {
      button.disabled = disabled;
    }
  }

  private async _authenticateAccount(register: boolean) {
    const email = this.accountEmailInput.value.trim();
    const username = this.accountUsernameInput.value.trim();
    const password = this.accountPasswordInput.value;
    this._setAuthActionsDisabled(true);
    this.accountStatusEl.textContent = register ? "Đang tạo tài khoản..." : "Đang đăng nhập...";
    this.accountStatusEl.style.color = "#bdc9df";
    try {
      const account = register
        ? await this.accountClient.register(email, username, password)
        : await this.accountClient.login(email, password);
      this.accountPasswordInput.value = "";
      if (!account) {
        this.accountStatusEl.textContent =
          "Đã tạo tài khoản! Hãy kiểm tra email xác nhận (hoặc bấm 'Gửi lại email xác nhận') rồi đăng nhập.";
        this.accountStatusEl.style.color = "#70f0b4";
      } else {
        await this._setAccount(account);
        this.show();
      }
    } catch (error) {
      this.accountStatusEl.textContent =
        error instanceof Error ? error.message : "Không thể xác thực tài khoản.";
      this.accountStatusEl.style.color = "#ff8899";
    } finally {
      this._setAuthActionsDisabled(false);
    }
  }

  private async _requestPasswordReset() {
    const email = this.accountEmailInput.value.trim();
    this._setAuthActionsDisabled(true);
    this.accountStatusEl.textContent = "Đang gửi email đặt lại mật khẩu...";
    this.accountStatusEl.style.color = "#bdc9df";
    try {
      await this.accountClient.requestPasswordReset(email);
      this.accountStatusEl.textContent =
        `Đã gửi liên kết đặt lại mật khẩu tới ${email}. Mở liên kết trong email để đặt mật khẩu mới.`;
      this.accountStatusEl.style.color = "#70f0b4";
    } catch (error) {
      this.accountStatusEl.textContent =
        error instanceof Error ? error.message : "Không thể gửi yêu cầu đặt lại mật khẩu.";
      this.accountStatusEl.style.color = "#ff8899";
    } finally {
      this._setAuthActionsDisabled(false);
    }
  }

  private async _resendConfirmation() {
    const email = this.accountEmailInput.value.trim();
    this._setAuthActionsDisabled(true);
    this.accountStatusEl.textContent = "Đang gửi lại email xác nhận...";
    this.accountStatusEl.style.color = "#bdc9df";
    try {
      await this.accountClient.resendConfirmationEmail(email);
      this.accountStatusEl.textContent =
        `Đã gửi lại email xác nhận tới ${email}. Vui lòng kiểm tra cả hộp thư Spam/Quảng cáo.`;
      this.accountStatusEl.style.color = "#70f0b4";
    } catch (error) {
      this.accountStatusEl.textContent =
        error instanceof Error ? error.message : "Không thể gửi lại email xác nhận.";
      this.accountStatusEl.style.color = "#ff8899";
    } finally {
      this._setAuthActionsDisabled(false);
    }
  }

  private _showPasswordRecoveryBox() {
    this.passwordResetBox.classList.remove("hidden");
    this.accountStatusEl.textContent = "Xác thực khôi phục hợp lệ — hãy nhập mật khẩu mới bên dưới.";
    this.accountStatusEl.style.color = "#5ef2ff";
    this.newPasswordInput.focus();
  }

  private async _submitNewPassword() {
    const nextPassword = this.newPasswordInput.value;
    this.resetSubmitButton.disabled = true;
    this.accountStatusEl.textContent = "Đang cập nhật mật khẩu mới...";
    this.accountStatusEl.style.color = "#bdc9df";
    try {
      const account = await this.accountClient.completePasswordReset(nextPassword);
      this.newPasswordInput.value = "";
      this.passwordResetBox.classList.add("hidden");
      if (account) {
        await this._setAccount(account);
        this.show();
      } else {
        this.accountStatusEl.textContent = "Đã cập nhật mật khẩu mới! Hãy đăng nhập bằng mật khẩu vừa đặt.";
        this.accountStatusEl.style.color = "#70f0b4";
      }
    } catch (error) {
      this.accountStatusEl.textContent =
        error instanceof Error ? error.message : "Không thể cập nhật mật khẩu mới.";
      this.accountStatusEl.style.color = "#ff8899";
    } finally {
      this.resetSubmitButton.disabled = false;
    }
  }

  private async _handleSessionSuperseded(message: string) {
    if (!this.currentAccount) return;
    await this._setAccount(null);
    this.accountStatusEl.textContent = message;
    this.accountStatusEl.style.color = "#ff8899";
    if (this.game.running) {
      this.game.uiToast(message, "warn");
    } else if (!this.root.classList.contains("hidden")) {
      this.show();
    }
  }

  private async _logoutAccount() {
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
    this.currentAccount = account;
    if (!account) {
      this.game.saveSys.setAccountScope(null);
      this.game.saveSys.setCloudProvider(null);
      this.accountFormEl.classList.remove("hidden");
      this.accountLogoutButton.classList.add("hidden");
      this.accountImportButton.classList.add("hidden");
      this.serverPanel.classList.add("hidden");
      this.game.gateway.disconnect();
      this.accountStatusEl.textContent = "Khách — tiến trình chỉ tạm thời trong phiên này, không lưu vĩnh viễn.";
      this.accountStatusEl.style.color = "#bdc9df";
      return;
    }

    const promotedGuest = this.game.saveSys.promoteGuestToAccount(account.username);
    this.game.saveSys.setCloudProvider(new HttpCloudSaveProvider(this.accountClient));
    this.accountFormEl.classList.add("hidden");
    this.accountLogoutButton.classList.remove("hidden");
    this.accountImportButton.classList.add("hidden");
    this.serverPanel.classList.remove("hidden");
    void this._loadServers();

    this.accountStatusEl.textContent = `Đang tải save cloud cho ${account.username}...`;
    this.accountStatusEl.style.color = "#bdc9df";
    try {
      const result = await this.game.saveSys.restoreCloudSave();
      if (result === "local-needs-import" && !this.game.saveSys.hasCloudSave) {
        await this.game.saveSys.importLocalSave();
        this.accountStatusEl.textContent = promotedGuest
          ? `Đã nâng cấp tiến trình Khách lên tài khoản ${account.username} và đồng bộ cloud!`
          : `Đã đồng bộ save trên máy lên tài khoản ${account.username}!`;
        this.accountStatusEl.style.color = "#70f0b4";
      } else if (result === "local-needs-import") {
        this.accountImportButton.classList.remove("hidden");
        this.accountStatusEl.textContent = promotedGuest
          ? "Tài khoản đã có save cloud, và tiến trình Khách vừa chơi đã được giữ ở máy. Bấm nhập nếu muốn ghi đè lên cloud."
          : "Có save local mới hơn cloud. Hãy chọn nhập nếu muốn cập nhật lên cloud.";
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
      this.serverStatus.textContent = servers.length
        ? "Chọn máy chủ (tối đa 50 người) rồi tiếp tục tới màn hình chọn Class."
        : "Chưa có máy chủ công cộng khả dụng.";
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
    if (!this.currentAccount) {
      this.accountStatusEl.textContent = "Hãy đăng nhập tài khoản trước, sau đó chọn máy chủ để tiếp tục.";
      this.accountStatusEl.style.color = "#ffcc66";
      this.accountEmailInput.focus();
      return;
    }
    this.serverPanel.classList.remove("hidden");
    this.serverPanel.scrollIntoView({ behavior: "smooth", block: "center" });
    void this._loadServers();
    this.serverSelect.focus();
  }

  private async _connectGameServer() {
    this.serverConnectButton.disabled = true;
    this.serverStatus.style.color = "#bdc9df";
    this.serverStatus.textContent = "Đang lấy phiên đăng nhập...";
    try {
      if (!this.currentAccount) throw new Error("Hãy đăng nhập tài khoản trước khi chọn máy chủ.");
      const chosen = this._resolveValidName(true);
      if (!chosen) {
        sfx.playForgeFail();
        return;
      }
      this.game.pendingPlayerName = chosen;
      this.game.player.name = chosen;
      this._persistLastName(chosen);
      const token = await this.accountClient.accessToken();
      if (!token) throw new Error("Hãy đăng nhập tài khoản trước khi chọn máy chủ.");
      const serverId = this.serverSelect.value;
      if (!serverId) throw new Error("Chưa có máy chủ khả dụng.");
      await this.game.gateway.connect(
        serverId,
        this.game.currentMapId,
        token,
        this.accountClient.sessionLeaseId
      );
      this.serverStatus.textContent = this.game.gateway.statusDetail;
      this.serverStatus.style.color = "#70f0b4";
      this._proceedToClassSelect();
    } catch (error) {
      this.serverStatus.textContent = error instanceof Error ? error.message : "Không thể kết nối máy chủ.";
      this.serverStatus.style.color = "#ff8899";
    } finally {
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
    const raw = this.nameInput.value.replace(/\s+/g, " ").trim().slice(0, 16);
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

  private _proceedToClassSelect() {
    if (this.currentAccount && this.game.gateway.status !== "connected") {
      this.serverStatus.textContent = "Đăng nhập xong, hãy chọn một máy chủ còn chỗ trước khi chọn Class.";
      this.serverStatus.style.color = "#ffcc66";
      this._focusServerPanel();
      return;
    }
    sfx.unlock();
    const chosen = this._resolveValidName(true);
    if (!chosen) {
      sfx.playForgeFail();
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
    if (this.currentAccount) void this._loadServers();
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
      this.continueBtn.textContent = `▶ TIẾP TỤC: ${savedName} (${cls.vnName} · LV.${saved.player.level})`;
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
      this._setHint("Nhập tên anh hùng của bạn (1–16 ký tự), rồi chọn Class để bắt đầu!", "#a8d8ff");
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

    // 6. All 4 Hero Classes standing guard along the Origin Town ridge (left & right!)
    const walkFrame = Math.floor(this.animT * 4) % 4;
    const heroes: { id: "prism_knight" | "chroma_mage" | "bit_rogue" | "pixel_tinker"; x: number; facing: 1 | -1 }[] = [
      { id: "prism_knight", x: 64, facing: 1 },
      { id: "chroma_mage", x: 118, facing: 1 },
      { id: "bit_rogue", x: 362, facing: -1 },
      { id: "pixel_tinker", x: 416, facing: -1 },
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
