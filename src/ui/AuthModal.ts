import { sfx } from "../audio/chiptuneSynth";
import { VI } from "../i18n/vi";
import {
  AuthError,
  type AuthApi,
  type AuthErrorCode,
  type AuthSession,
  type ServerInfo,
  formatAuthErrorMessage,
} from "../net/authApi";
import type { SessionStore } from "../systems/sessionStore";
import {
  getPasswordStrength,
  validateEmail,
  validatePassword,
  validateUsername,
} from "../systems/validators";

export type AuthModalTab = "account" | "guest";
export type AuthAccountMode = "login" | "register" | "linkEmail" | "forgot" | "recovery";

export interface AuthModalDeps {
  sessionStore: SessionStore;
  getAuthApi: () => AuthApi;
  onAuthenticated: (session: AuthSession, context: { mode: AuthModalTab | AuthAccountMode }) => void | Promise<void>;
  onCancel?: () => void;
  getServerInfo?: () => ServerInfo;
  onSwitchToCloudServer?: () => ServerInfo | null;
}

export interface AuthModalOpenOptions {
  tab?: AuthModalTab;
  mode?: AuthAccountMode;
  prefillStatusError?: string;
  prefillIdentifier?: string;
}

export function resolveAuthErrorField(
  code: AuthErrorCode,
  mode: AuthAccountMode
): "email" | "username" | "identifier" | "password" | "form" {
  const usesIdentifier = mode === "login" || mode === "forgot";
  switch (code) {
    case "INVALID_EMAIL":
    case "EMAIL_TAKEN":
      return usesIdentifier ? "identifier" : "email";
    case "INVALID_USERNAME":
    case "USERNAME_BANNED":
    case "USERNAME_TAKEN":
      return usesIdentifier ? "identifier" : "username";
    case "WEAK_PASSWORD":
      return "password";
    default:
      return "form";
  }
}

export class AuthModalUI {
  private readonly modalEl: HTMLElement;
  private readonly boxEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly tabsEl: HTMLElement;
  private readonly accountTabBtn: HTMLButtonElement;
  private readonly guestTabBtn: HTMLButtonElement;
  private readonly accountPaneEl: HTMLElement;
  private readonly guestPaneEl: HTMLElement;
  private readonly localWarnEl: HTMLElement | null;
  private readonly linkNoteEl: HTMLElement;
  private readonly formEl: HTMLFormElement;

  private readonly emailGroupEl: HTMLElement;
  private readonly emailInput: HTMLInputElement;
  private readonly emailErrEl: HTMLElement;

  private readonly usernameGroupEl: HTMLElement;
  private readonly usernameInput: HTMLInputElement;
  private readonly usernameErrEl: HTMLElement;

  private readonly identifierGroupEl: HTMLElement;
  private readonly identifierInput: HTMLInputElement;
  private readonly identifierErrEl: HTMLElement;

  private readonly passwordGroupEl: HTMLElement | null;
  private readonly passwordInput: HTMLInputElement;
  private readonly togglePassBtn: HTMLButtonElement;
  private readonly strengthWrapEl: HTMLElement;
  private readonly strengthSegs: HTMLElement[];
  private readonly strengthLabelEl: HTMLElement;
  private readonly passwordErrEl: HTMLElement;

  private readonly formStatusEl: HTMLElement;
  private readonly submitBtn: HTMLButtonElement;
  private readonly switchModeBtn: HTMLButtonElement;

  private readonly guestHeadingEl: HTMLElement;
  private readonly guestWarningEl: HTMLElement;
  private readonly guestStatusEl: HTMLElement;
  private readonly guestSubmitBtn: HTMLButtonElement;

  private readonly deps: AuthModalDeps;
  private activeTab: AuthModalTab = "account";
  private accountMode: AuthAccountMode = "login";
  private passwordVisible = false;
  private submitting = false;
  private openState = false;
  private returnFocusEl: HTMLElement | null = null;
  private lockoutTimer: ReturnType<typeof setInterval> | null = null;
  private lockoutExpiresAt = 0;

  private readonly handleWindowKeydown: (e: KeyboardEvent) => void;
  private readonly handleBackdropClick: (e: MouseEvent) => void;

  constructor(deps: AuthModalDeps) {
    this.deps = deps;

    this.modalEl = document.getElementById("modal-auth")!;
    this.boxEl = this.modalEl.querySelector(".ob-auth-box") as HTMLElement;
    this.titleEl = document.getElementById("auth-modal-title")!;
    this.closeBtn = document.getElementById("btn-close-auth") as HTMLButtonElement;
    this.tabsEl = document.getElementById("auth-tabs")!;
    this.accountTabBtn = document.getElementById("tab-auth-account") as HTMLButtonElement;
    this.guestTabBtn = document.getElementById("tab-auth-guest") as HTMLButtonElement;
    this.accountPaneEl = document.getElementById("pane-auth-account")!;
    this.guestPaneEl = document.getElementById("pane-auth-guest")!;
    this.localWarnEl = document.getElementById("auth-local-warning");
    this.linkNoteEl = document.getElementById("auth-link-note")!;
    this.formEl = document.getElementById("auth-account-form") as HTMLFormElement;

    this.emailGroupEl = document.getElementById("auth-field-email")!;
    this.emailInput = document.getElementById("auth-inp-email") as HTMLInputElement;
    this.emailErrEl = document.getElementById("auth-err-email")!;

    this.usernameGroupEl = document.getElementById("auth-field-username")!;
    this.usernameInput = document.getElementById("auth-inp-username") as HTMLInputElement;
    this.usernameErrEl = document.getElementById("auth-err-username")!;

    this.identifierGroupEl = document.getElementById("auth-field-identifier")!;
    this.identifierInput = document.getElementById("auth-inp-identifier") as HTMLInputElement;
    this.identifierErrEl = document.getElementById("auth-err-identifier")!;

    this.passwordGroupEl = document.getElementById("auth-field-password");
    this.passwordInput = document.getElementById("auth-inp-password") as HTMLInputElement;
    this.togglePassBtn = document.getElementById("btn-auth-toggle-pass") as HTMLButtonElement;
    this.strengthWrapEl = document.getElementById("auth-strength-wrap")!;
    this.strengthSegs = Array.from(this.strengthWrapEl.querySelectorAll(".ob-strength-seg"));
    this.strengthLabelEl = document.getElementById("auth-strength-label")!;
    this.passwordErrEl = document.getElementById("auth-err-password")!;

    this.formStatusEl = document.getElementById("auth-form-status")!;
    this.submitBtn = document.getElementById("btn-auth-submit") as HTMLButtonElement;
    this.switchModeBtn = document.getElementById("btn-auth-switch-mode") as HTMLButtonElement;

    this.guestHeadingEl = document.getElementById("auth-guest-heading")!;
    this.guestWarningEl = document.getElementById("auth-guest-warning")!;
    this.guestStatusEl = document.getElementById("auth-guest-status")!;
    this.guestSubmitBtn = document.getElementById("btn-auth-guest-submit") as HTMLButtonElement;

    this.applyStaticTexts();

    this.handleWindowKeydown = (e) => this.onKeydown(e);
    this.handleBackdropClick = (e) => {
      if (e.target === this.modalEl && !this.submitting) {
        this.close(true);
      }
    };

    this.bindEvents();
  }

  private applyStaticTexts(): void {
    this.closeBtn.setAttribute("aria-label", VI.auth.closeAria);
    this.accountTabBtn.textContent = VI.auth.tabAccount;
    this.guestTabBtn.textContent = VI.auth.tabGuest;
    this.emailInput.placeholder = VI.auth.emailPlaceholder;
    this.usernameInput.placeholder = VI.auth.usernamePlaceholder;
    this.identifierInput.placeholder = VI.auth.identifierPlaceholder;
    this.passwordInput.placeholder = VI.auth.passwordPlaceholder;
    this.guestHeadingEl.textContent = VI.auth.guestHeading;
    this.guestWarningEl.textContent = VI.auth.guestWarning;
    this.guestSubmitBtn.textContent = VI.auth.submitGuest;
    this.linkNoteEl.textContent = VI.auth.linkEmailHint;
    this.syncPasswordToggleUi();
  }

  private bindEvents(): void {
    const hoverCue = () => sfx.playUiHover();
    for (const btn of [
      this.closeBtn,
      this.accountTabBtn,
      this.guestTabBtn,
      this.togglePassBtn,
      this.submitBtn,
      this.switchModeBtn,
      this.guestSubmitBtn,
    ]) {
      btn.addEventListener("pointerenter", hoverCue);
    }

    this.closeBtn.addEventListener("click", () => {
      if (this.submitting) return;
      this.close(true);
    });

    this.accountTabBtn.addEventListener("click", () => {
      if (this.submitting) return;
      sfx.playUiClick();
      this.setTab("account");
    });

    this.guestTabBtn.addEventListener("click", () => {
      if (this.submitting || this.areTabsLockedForMode()) return;
      sfx.playUiClick();
      this.setTab("guest");
    });

    const handleTabArrow = (e: KeyboardEvent) => {
      if (this.areTabsLockedForMode()) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        sfx.playUiClick();
        const next: AuthModalTab = this.activeTab === "account" ? "guest" : "account";
        this.setTab(next);
        (next === "account" ? this.accountTabBtn : this.guestTabBtn).focus();
      }
    };
    this.accountTabBtn.addEventListener("keydown", handleTabArrow);
    this.guestTabBtn.addEventListener("keydown", handleTabArrow);

    this.switchModeBtn.addEventListener("click", () => {
      if (this.submitting || this.accountMode === "linkEmail" || this.accountMode === "recovery") return;
      sfx.playUiClick();
      if (this.accountMode === "forgot") {
        this.setAccountMode("login");
      } else {
        this.setAccountMode(this.accountMode === "login" ? "register" : "login");
      }
      this.focusFirstField();
    });

    this.togglePassBtn.addEventListener("click", () => {
      sfx.playUiClick();
      this.passwordVisible = !this.passwordVisible;
      this.syncPasswordToggleUi();
    });

    this.emailInput.addEventListener("input", () => {
      if (this.emailErrEl.textContent) this.validateEmailField(false);
      this.clearStatusBanner();
    });
    this.emailInput.addEventListener("blur", () => {
      if (this.emailInput.value.trim()) this.validateEmailField(true);
    });

    this.usernameInput.addEventListener("input", () => {
      if (this.usernameErrEl.textContent) this.validateUsernameField(false);
      this.clearStatusBanner();
    });
    this.usernameInput.addEventListener("blur", () => {
      if (this.usernameInput.value.trim()) this.validateUsernameField(true);
    });

    this.identifierInput.addEventListener("input", () => {
      this.identifierErrEl.textContent = "";
      this.clearStatusBanner();
    });

    this.passwordInput.addEventListener("input", () => {
      this.updatePasswordStrength();
      if (this.passwordErrEl.textContent) this.validatePasswordField(false);
      this.clearStatusBanner();
    });
    this.passwordInput.addEventListener("blur", () => {
      if (this.passwordInput.value && this.accountMode !== "login" && this.accountMode !== "forgot") {
        this.validatePasswordField(true);
      }
    });

    this.formEl.addEventListener("submit", (e) => {
      e.preventDefault();
      void this.handleAccountSubmit();
    });

    this.guestSubmitBtn.addEventListener("click", () => {
      void this.handleGuestSubmit();
    });

    this.modalEl.addEventListener("click", this.handleBackdropClick);
    window.addEventListener("keydown", this.handleWindowKeydown);
  }

  isOpen(): boolean {
    return this.openState;
  }

  private areTabsLockedForMode(mode: AuthAccountMode = this.accountMode): boolean {
    return mode === "linkEmail" || mode === "forgot" || mode === "recovery";
  }

  private refreshServerWarning(): void {
    if (!this.localWarnEl) return;
    const server = this.deps.getServerInfo?.();
    if (!server || server.kind !== "local" || this.accountMode === "recovery") {
      this.localWarnEl.classList.add("hidden");
      this.localWarnEl.innerHTML = "";
      return;
    }

    this.localWarnEl.innerHTML = "";
    const msgEl = document.createElement("span");
    msgEl.textContent = VI.auth.localServerWarning;
    this.localWarnEl.appendChild(msgEl);

    if (this.deps.onSwitchToCloudServer) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-btn sm primary ob-switch-cloud-btn";
      btn.textContent = VI.auth.switchToCloudBtn;
      btn.addEventListener("click", () => {
        if (this.submitting) return;
        sfx.playUiClick();
        this.deps.onSwitchToCloudServer?.();
        this.clearStatusBanner();
        this.refreshServerWarning();
      });
      this.localWarnEl.appendChild(btn);
    }

    this.localWarnEl.classList.remove("hidden");
  }

  open(opts: AuthModalOpenOptions = {}): void {
    this.returnFocusEl = document.activeElement as HTMLElement | null;
    this.clearAllErrors();
    this.passwordVisible = false;
    this.syncPasswordToggleUi();
    this.passwordInput.value = "";
    this.updatePasswordStrength();

    if (opts.prefillIdentifier !== undefined) {
      this.identifierInput.value = opts.prefillIdentifier.trim();
    }

    const mode = opts.mode ?? "login";
    this.setAccountMode(mode);
    this.setTab(this.areTabsLockedForMode(mode) ? "account" : (opts.tab ?? "account"));

    if (opts.prefillStatusError) {
      this.setFormStatus(opts.prefillStatusError, true);
    }

    this.openState = true;
    this.modalEl.classList.remove("hidden");
    sfx.unlock();
    sfx.playModalOpen();
    this.focusFirstField();
  }

  close(notifyCancel = false): void {
    if (!this.openState) return;
    this.openState = false;
    this.stopLockoutCountdown();
    this.setSubmitting(false);
    this.modalEl.classList.add("hidden");
    sfx.playModalClose();

    if (this.returnFocusEl && typeof this.returnFocusEl.focus === "function" && this.returnFocusEl.isConnected) {
      this.returnFocusEl.focus();
    }
    this.returnFocusEl = null;

    if (notifyCancel) {
      this.deps.onCancel?.();
    }
  }

  private setTab(tab: AuthModalTab): void {
    const resolvedTab: AuthModalTab = this.areTabsLockedForMode() ? "account" : tab;
    this.activeTab = resolvedTab;
    const isAccount = resolvedTab === "account";

    this.accountTabBtn.classList.toggle("active", isAccount);
    this.accountTabBtn.setAttribute("aria-selected", isAccount ? "true" : "false");
    this.guestTabBtn.classList.toggle("active", !isAccount);
    this.guestTabBtn.setAttribute("aria-selected", !isAccount ? "true" : "false");

    this.accountPaneEl.classList.toggle("hidden", !isAccount);
    this.guestPaneEl.classList.toggle("hidden", isAccount);
    this.clearStatusBanner();
  }

  private resolveSubmitButtonLabel(mode: AuthAccountMode = this.accountMode): string {
    switch (mode) {
      case "linkEmail":
        return VI.auth.submitLinkEmail;
      case "register":
        return VI.auth.submitRegister;
      case "forgot":
        return VI.auth.submitForgot;
      case "recovery":
        return VI.auth.submitRecovery;
      default:
        return VI.auth.submitLogin;
    }
  }

  private setAccountMode(mode: AuthAccountMode): void {
    this.accountMode = mode;
    this.clearAllErrors();

    const isLogin = mode === "login";
    const isRegister = mode === "register";
    const isLink = mode === "linkEmail";
    const isForgot = mode === "forgot";
    const isRecovery = mode === "recovery";
    const tabsLocked = this.areTabsLockedForMode(mode);

    this.tabsEl.classList.toggle("hidden", tabsLocked);
    this.linkNoteEl.classList.toggle("hidden", !(isLink || isForgot || isRecovery));
    if (isLink) {
      this.linkNoteEl.textContent = VI.auth.linkEmailHint;
    } else if (isForgot) {
      this.linkNoteEl.textContent = VI.auth.forgotHint;
    } else if (isRecovery) {
      this.linkNoteEl.textContent = VI.auth.recoveryHint;
    }

    this.emailGroupEl.classList.toggle("hidden", !(isRegister || isLink));
    this.usernameGroupEl.classList.toggle("hidden", !(isRegister || isLink));
    this.identifierGroupEl.classList.toggle("hidden", !(isLogin || isForgot));
    this.passwordGroupEl?.classList.toggle("hidden", isForgot);
    this.strengthWrapEl.classList.toggle("hidden", !(isRegister || isLink || isRecovery));
    this.switchModeBtn.classList.toggle("hidden", isLink || isRecovery);

    this.passwordInput.autocomplete = isLogin ? "current-password" : "new-password";

    if (isLink) {
      this.titleEl.textContent = VI.auth.titleLinkEmail;
    } else if (isForgot) {
      this.titleEl.textContent = VI.auth.titleForgot;
      this.switchModeBtn.textContent = VI.auth.backToLogin;
    } else if (isRecovery) {
      this.titleEl.textContent = VI.auth.titleRecovery;
    } else if (isRegister) {
      this.titleEl.textContent = `${VI.auth.titleAccount} · ${VI.auth.modeRegister}`;
      this.switchModeBtn.textContent = VI.auth.switchToLogin;
    } else {
      this.titleEl.textContent = `${VI.auth.titleAccount} · ${VI.auth.modeLogin}`;
      this.switchModeBtn.textContent = VI.auth.switchToRegister;
    }
    this.submitBtn.textContent = this.resolveSubmitButtonLabel(mode);
    this.refreshServerWarning();
    this.updatePasswordStrength();
  }

  private focusFirstField(): void {
    if (this.activeTab === "guest") {
      this.guestSubmitBtn.focus();
      return;
    }
    if (this.accountMode === "login" || this.accountMode === "forgot") {
      this.identifierInput.focus();
      return;
    }
    if (this.accountMode === "recovery") {
      this.passwordInput.focus();
      return;
    }
    this.emailInput.focus();
  }

  private syncPasswordToggleUi(): void {
    this.passwordInput.type = this.passwordVisible ? "text" : "password";
    const label = this.passwordVisible ? VI.auth.hidePassword : VI.auth.showPassword;
    this.togglePassBtn.setAttribute("aria-label", label);
    this.togglePassBtn.setAttribute("aria-pressed", this.passwordVisible ? "true" : "false");
    this.togglePassBtn.textContent = this.passwordVisible ? "🙈" : "👁";
  }

  private updatePasswordStrength(): void {
    if (this.accountMode === "login" || this.accountMode === "forgot") return;
    const val = this.passwordInput.value;
    const strength = val ? getPasswordStrength(val) : 0;
    for (let i = 0; i < this.strengthSegs.length; i++) {
      const seg = this.strengthSegs[i];
      seg.classList.remove("on-1", "on-2", "on-3", "on-4");
      if (val && strength > 0 && i < strength) {
        seg.classList.add(`on-${strength}`);
      }
    }
    this.strengthLabelEl.textContent = val ? VI.auth.strengthLabels[strength] : "";
  }

  private validateEmailField(announce = true): boolean {
    const res = validateEmail(this.emailInput.value);
    this.emailErrEl.textContent = res.ok ? "" : VI.errors.INVALID_EMAIL;
    if (!res.ok && announce) {
      this.emailInput.setAttribute("aria-invalid", "true");
    } else {
      this.emailInput.removeAttribute("aria-invalid");
    }
    return res.ok;
  }

  private validateUsernameField(announce = true): boolean {
    const res = validateUsername(this.usernameInput.value);
    if (!res.ok && res.code) {
      this.usernameErrEl.textContent = VI.errors[res.code];
      if (announce) this.usernameInput.setAttribute("aria-invalid", "true");
      return false;
    }
    this.usernameErrEl.textContent = "";
    this.usernameInput.removeAttribute("aria-invalid");
    return true;
  }

  private validateIdentifierField(): boolean {
    const val = this.identifierInput.value.trim();
    if (!val || val.length < 3) {
      this.identifierErrEl.textContent = VI.errors.INVALID_CREDENTIALS;
      this.identifierInput.setAttribute("aria-invalid", "true");
      return false;
    }
    this.identifierErrEl.textContent = "";
    this.identifierInput.removeAttribute("aria-invalid");
    return true;
  }

  private validatePasswordField(checkComplexity: boolean): boolean {
    const val = this.passwordInput.value;
    if (!checkComplexity) {
      const ok = val.length > 0;
      this.passwordErrEl.textContent = ok ? "" : VI.errors.WEAK_PASSWORD;
      if (!ok) this.passwordInput.setAttribute("aria-invalid", "true");
      else this.passwordInput.removeAttribute("aria-invalid");
      return ok;
    }
    const res = validatePassword(val);
    this.passwordErrEl.textContent = res.ok ? "" : VI.errors.WEAK_PASSWORD;
    if (!res.ok) this.passwordInput.setAttribute("aria-invalid", "true");
    else this.passwordInput.removeAttribute("aria-invalid");
    return res.ok;
  }

  private clearAllErrors(): void {
    this.stopLockoutCountdown();
    this.emailErrEl.textContent = "";
    this.usernameErrEl.textContent = "";
    this.identifierErrEl.textContent = "";
    this.passwordErrEl.textContent = "";
    this.emailInput.removeAttribute("aria-invalid");
    this.usernameInput.removeAttribute("aria-invalid");
    this.identifierInput.removeAttribute("aria-invalid");
    this.passwordInput.removeAttribute("aria-invalid");
    this.clearStatusBanner();
  }

  private clearStatusBanner(): void {
    this.formStatusEl.textContent = "";
    this.formStatusEl.classList.remove("error", "success");
    this.guestStatusEl.textContent = "";
    this.guestStatusEl.classList.remove("error");
  }

  private setFormStatus(message: string, isError: boolean, isSuccess = false): void {
    this.formStatusEl.textContent = message;
    this.formStatusEl.classList.toggle("error", isError);
    this.formStatusEl.classList.toggle("success", !isError && isSuccess);
  }

  private setGuestStatus(message: string, isError: boolean): void {
    this.guestStatusEl.textContent = message;
    this.guestStatusEl.classList.toggle("error", isError);
  }

  private setSubmitting(busy: boolean): void {
    this.submitting = busy;
    this.submitBtn.disabled = busy;
    this.guestSubmitBtn.disabled = busy;
    this.switchModeBtn.disabled = busy;
    this.closeBtn.disabled = busy;
    this.accountTabBtn.disabled = busy;
    this.guestTabBtn.disabled = busy;

    if (busy) {
      this.submitBtn.textContent = VI.auth.submitting;
      this.guestSubmitBtn.textContent = VI.auth.submitting;
    } else {
      this.submitBtn.textContent = this.resolveSubmitButtonLabel();
      this.guestSubmitBtn.textContent = VI.auth.submitGuest;
    }
  }

  private stopLockoutCountdown(): void {
    if (this.lockoutTimer) {
      clearInterval(this.lockoutTimer);
      this.lockoutTimer = null;
    }
    this.lockoutExpiresAt = 0;
  }

  private startLockoutCountdown(seconds: number): void {
    this.stopLockoutCountdown();
    this.lockoutExpiresAt = Date.now() + Math.max(1, seconds) * 1000;
    const renderTick = () => {
      const rem = Math.max(0, Math.ceil((this.lockoutExpiresAt - Date.now()) / 1000));
      if (rem <= 0) {
        this.stopLockoutCountdown();
        if (this.openState) this.setFormStatus("", false);
        return;
      }
      this.setFormStatus(formatAuthErrorMessage("ACCOUNT_LOCKED", { seconds: rem }), true);
    };
    renderTick();
    this.lockoutTimer = setInterval(renderTick, 1000);
  }

  private presentApiError(err: unknown, targetPane: "account" | "guest"): void {
    sfx.playUiError();
    if (err instanceof AuthError) {
      if (targetPane === "guest") {
        this.setGuestStatus(err.message, true);
        return;
      }
      if (err.code === "ACCOUNT_LOCKED" && err.retryAfterSec) {
        this.startLockoutCountdown(err.retryAfterSec);
        return;
      }
      const target = resolveAuthErrorField(err.code, this.accountMode);
      if (target === "email") {
        this.emailErrEl.textContent = err.message;
        this.emailInput.setAttribute("aria-invalid", "true");
        this.emailInput.focus();
      } else if (target === "username") {
        this.usernameErrEl.textContent = err.message;
        this.usernameInput.setAttribute("aria-invalid", "true");
        this.usernameInput.focus();
      } else if (target === "identifier") {
        this.identifierErrEl.textContent = err.message;
        this.identifierInput.setAttribute("aria-invalid", "true");
        this.identifierInput.focus();
      } else if (target === "password") {
        this.passwordErrEl.textContent = err.message;
        this.passwordInput.setAttribute("aria-invalid", "true");
        this.passwordInput.focus();
      } else {
        this.setFormStatus(err.message, true);
      }
      return;
    }

    const fallback = VI.errors.NETWORK_ERROR;
    if (targetPane === "guest") {
      this.setGuestStatus(fallback, true);
    } else {
      this.setFormStatus(fallback, true);
    }
  }

  private async handleAccountSubmit(): Promise<void> {
    if (this.submitting) return;
    this.clearStatusBanner();

    if (this.accountMode === "login") {
      const idOk = this.validateIdentifierField();
      const passOk = this.validatePasswordField(false);
      if (!idOk || !passOk) {
        sfx.playUiError();
        if (!idOk) this.identifierInput.focus();
        else this.passwordInput.focus();
        return;
      }
    } else if (this.accountMode === "forgot") {
      const idOk = this.validateIdentifierField();
      if (!idOk) {
        sfx.playUiError();
        this.identifierInput.focus();
        return;
      }
    } else if (this.accountMode === "recovery") {
      const passOk = this.validatePasswordField(true);
      if (!passOk) {
        sfx.playUiError();
        this.passwordInput.focus();
        return;
      }
    } else {
      const emailOk = this.validateEmailField(true);
      const userOk = this.validateUsernameField(true);
      const passOk = this.validatePasswordField(true);
      if (!emailOk || !userOk || !passOk) {
        sfx.playUiError();
        if (!emailOk) this.emailInput.focus();
        else if (!userOk) this.usernameInput.focus();
        else this.passwordInput.focus();
        return;
      }
    }

    this.setSubmitting(true);
    const mode = this.accountMode;
    try {
      const api = this.deps.getAuthApi();

      if (mode === "forgot") {
        if (!api.requestPasswordReset) {
          sfx.playUiError();
          this.setFormStatus(VI.auth.forgotUnsupported, true);
          return;
        }
        await api.requestPasswordReset(this.identifierInput.value.trim());
        sfx.playUiConfirm();
        this.setFormStatus(VI.auth.forgotSuccess, false, true);
        return;
      }

      if (mode === "recovery") {
        if (!api.completePasswordReset) {
          sfx.playUiError();
          this.setFormStatus(VI.auth.forgotUnsupported, true);
          return;
        }
        const recovered = await api.completePasswordReset(this.passwordInput.value);
        this.passwordInput.value = "";
        sfx.playUiConfirm();
        if (recovered) {
          this.deps.sessionStore.setSession(recovered);
          this.close(false);
          await this.deps.onAuthenticated(recovered, { mode });
        } else {
          this.setAccountMode("login");
          this.setFormStatus(VI.auth.recoverySuccess, false, true);
        }
        return;
      }

      let session: AuthSession;
      if (mode === "register") {
        session = await api.register(
          this.emailInput.value.trim(),
          this.usernameInput.value.trim(),
          this.passwordInput.value
        );
      } else if (mode === "linkEmail") {
        session = await api.linkEmail(
          this.emailInput.value.trim(),
          this.usernameInput.value.trim(),
          this.passwordInput.value
        );
      } else {
        session = await api.login(this.identifierInput.value.trim(), this.passwordInput.value);
      }

      this.deps.sessionStore.setSession(session);
      this.passwordInput.value = "";
      sfx.playUiConfirm();
      this.close(false);
      await this.deps.onAuthenticated(session, { mode });
    } catch (err) {
      this.presentApiError(err, "account");
    } finally {
      this.setSubmitting(false);
    }
  }

  private async handleGuestSubmit(): Promise<void> {
    if (this.submitting || this.accountMode === "linkEmail") return;
    this.clearStatusBanner();
    this.setSubmitting(true);
    try {
      const api = this.deps.getAuthApi();
      const deviceId = this.deps.sessionStore.getDeviceId();
      const session = await api.guestLogin(deviceId);
      this.deps.sessionStore.setSession(session);
      sfx.playUiConfirm();
      this.close(false);
      await this.deps.onAuthenticated(session, { mode: "guest" });
    } catch (err) {
      this.presentApiError(err, "guest");
    } finally {
      this.setSubmitting(false);
    }
  }

  private getFocusableElements(): HTMLElement[] {
    const candidates = Array.from(
      this.boxEl.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
    return candidates.filter((el) => {
      if (el.offsetParent === null) return false;
      if (el.closest(".hidden")) return false;
      return true;
    });
  }

  private onKeydown(e: KeyboardEvent): void {
    if (!this.openState) return;
    if (e.key === "Escape") {
      if (!this.submitting) {
        e.preventDefault();
        this.close(true);
      }
      return;
    }
    if (e.key === "Tab") {
      const focusables = this.getFocusableElements();
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (!active || active === first || !this.boxEl.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (!active || active === last || !this.boxEl.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  }

  dispose(): void {
    this.stopLockoutCountdown();
    this.modalEl.removeEventListener("click", this.handleBackdropClick);
    window.removeEventListener("keydown", this.handleWindowKeydown);
  }
}
