import { APP_VERSION } from "../config/onboarding";
import { GAME_NOTICES, type GameNotice } from "../data/notices";
import { VI, formatI18n } from "../i18n/vi";
import type { AuthApi, ServerInfo } from "../net/authApi";
import { SessionStore } from "../systems/sessionStore";
import { sfx } from "../audio/chiptuneSynth";
import { bgm } from "../audio/bgmSequencer";
import {
  INTRO_CAPTIONS,
  LoginSceneRenderer,
  prefersReducedMotion,
  type LoginIntroBeat,
} from "../graphics/loginScene";
import { renderLoginPixtelLogo } from "./pixelLogo";
import { escapeHtml, renderPixelIcon } from "./pixelUiKit";

export type LoginPlayAction = "open_auth" | "create_character" | "enter_game" | "refresh_or_auth";

export interface LoginStateDecision {
  showSwitchAccount: boolean;
  playAction: LoginPlayAction;
}

/**
 * Pure 4-row Login state matrix from Section 2.3:
 * 1) none                  -> Switch HIDDEN, Play opens Auth Modal
 * 2) valid + no char       -> Switch VISIBLE, Play enters Character Creation
 * 3) valid + has char      -> Switch VISIBLE, Play enters Game directly
 * 4) expired               -> Switch HIDDEN, Play tries refresh, else clears session & opens Auth Modal
 */
export function resolveLoginStateAction(
  sessionState: "none" | "valid" | "expired",
  hasCharacterOnServer: boolean
): LoginStateDecision {
  if (sessionState === "none") {
    return { showSwitchAccount: false, playAction: "open_auth" };
  }
  if (sessionState === "expired") {
    return { showSwitchAccount: false, playAction: "refresh_or_auth" };
  }
  if (hasCharacterOnServer) {
    return { showSwitchAccount: true, playAction: "enter_game" };
  }
  return { showSwitchAccount: true, playAction: "create_character" };
}

export interface LoginScreenDeps {
  sessionStore: SessionStore;
  getAuthApi: (server: ServerInfo) => AuthApi;
  loadServers: () => Promise<ServerInfo[]>;
  checkHasCharacterOnServer: (server: ServerInfo, api: AuthApi) => Promise<boolean>;
  onOpenAuth: () => void;
  onEnterCreateCharacter: () => void;
  onEnterGame: () => void;
  onServerChanged: (server: ServerInfo) => void;
  notices?: readonly GameNotice[];
}

export class LoginScreenUI {
  private readonly root: HTMLElement;
  private readonly stageShellEl: HTMLElement | null;
  private readonly sceneCanvas: HTMLCanvasElement;
  private readonly logoCanvas: HTMLCanvasElement;
  private readonly logoCtx: CanvasRenderingContext2D;
  private readonly subtitleEl: HTMLElement;
  private readonly versionEl: HTMLElement;
  private readonly introReplayBtn: HTMLButtonElement | null;
  private readonly introBarEl: HTMLElement | null;
  private readonly introCaptionEl: HTMLElement | null;
  private readonly skipIntroBtn: HTMLButtonElement | null;
  private readonly noticesBtn: HTMLButtonElement;
  private readonly audioBtn: HTMLButtonElement;
  private readonly serverRibbonBtn: HTMLButtonElement;
  private readonly serverNameEl: HTMLElement;
  private readonly serverHintEl: HTMLElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly switchBtn: HTMLButtonElement;
  private readonly accountPillEl: HTMLElement;
  private readonly inviteBannerEl: HTMLElement;
  private readonly storageWarningEl: HTMLElement;

  // Sub-modals inside Login
  private readonly noticesModal: HTMLElement;
  private readonly noticesBody: HTMLElement;
  private readonly serversModal: HTMLElement;
  private readonly serversBody: HTMLElement;
  private readonly confirmModal: HTMLElement;
  private readonly confirmTitleEl: HTMLElement;
  private readonly confirmBodyEl: HTMLElement;
  private readonly confirmYesBtn: HTMLButtonElement;
  private readonly confirmCancelBtn: HTMLButtonElement;

  private readonly sceneRenderer: LoginSceneRenderer;
  private readonly deps: LoginScreenDeps;
  private readonly notices: readonly GameNotice[];

  private servers: ServerInfo[] = [];
  private hasCharacter = false;
  private busy = false;
  private visible = false;
  private hasPlayedSessionIntro = false;
  private audioUnlockedForIntro = false;
  private logoAnimRaf = 0;
  private logoLastNow = 0;
  private logoAnimT = 0;
  private returnFocusEl: HTMLElement | null = null;
  private unsubSession: (() => void) | null = null;
  private unsubWarning: (() => void) | null = null;
  private unsubSfx: (() => void) | null = null;
  private keydownHandler: ((e: KeyboardEvent) => void) | null = null;

  constructor(deps: LoginScreenDeps) {
    this.deps = deps;
    this.notices = deps.notices ?? GAME_NOTICES;

    this.root = document.getElementById("screen-login")!;
    this.stageShellEl =
      document.getElementById("login-stage-shell") ??
      this.root.querySelector<HTMLElement>(".ob-stage-shell");
    this.sceneCanvas = document.getElementById("login-bg-canvas") as HTMLCanvasElement;
    this.logoCanvas = document.getElementById("login-pixtel-logo") as HTMLCanvasElement;
    this.logoCtx = this.logoCanvas.getContext("2d")!;
    this.subtitleEl = document.getElementById("login-subtitle")!;
    this.versionEl = document.getElementById("login-version")!;
    this.introReplayBtn = document.getElementById("btn-login-intro") as HTMLButtonElement | null;
    this.introBarEl = document.getElementById("login-intro-bar");
    this.introCaptionEl = document.getElementById("login-intro-caption");
    this.skipIntroBtn = document.getElementById("btn-login-skip-intro") as HTMLButtonElement | null;
    this.noticesBtn = document.getElementById("btn-login-notices") as HTMLButtonElement;
    this.audioBtn = document.getElementById("btn-login-audio") as HTMLButtonElement;
    this.serverRibbonBtn = document.getElementById("btn-login-server") as HTMLButtonElement;
    this.serverNameEl = document.getElementById("login-server-name")!;
    this.serverHintEl = document.getElementById("login-server-hint")!;
    this.playBtn = document.getElementById("btn-login-play") as HTMLButtonElement;
    this.switchBtn = document.getElementById("btn-login-switch-account") as HTMLButtonElement;
    this.accountPillEl = document.getElementById("login-account-pill")!;
    this.inviteBannerEl = document.getElementById("login-room-invite")!;
    this.storageWarningEl = document.getElementById("login-storage-warning")!;

    this.noticesModal = document.getElementById("modal-notices")!;
    this.noticesBody = document.getElementById("notices-modal-body")!;
    this.serversModal = document.getElementById("modal-servers")!;
    this.serversBody = document.getElementById("servers-modal-body")!;
    this.confirmModal = document.getElementById("modal-confirm-dialog")!;
    this.confirmTitleEl = document.getElementById("confirm-dialog-title")!;
    this.confirmBodyEl = document.getElementById("confirm-dialog-body")!;
    this.confirmYesBtn = document.getElementById("btn-confirm-yes") as HTMLButtonElement;
    this.confirmCancelBtn = document.getElementById("btn-confirm-cancel") as HTMLButtonElement;

    this.sceneRenderer = new LoginSceneRenderer(this.sceneCanvas);
    this.sceneRenderer.onIntroBeatChange = (beat) => this.handleIntroBeatChange(beat);

    this.subtitleEl.textContent = VI.login.subtitle;
    this.versionEl.textContent = `${VI.login.versionPrefix} v${APP_VERSION}`;
    this.noticesBtn.innerHTML = `${renderPixelIcon("event", 12)}<span>${escapeHtml(VI.login.noticesBtn)}</span>`;
    this.serverHintEl.textContent = VI.login.serverChangeHint;
    this.playBtn.textContent = VI.login.playNow;
    this.switchBtn.textContent = VI.login.switchAccount;

    this.bindEvents();
  }

  private handleIntroBeatChange(beat: LoginIntroBeat): void {
    const hideMainUi = beat === 1 || beat === 2 || beat === 3;
    this.stageShellEl?.classList.toggle("is-intro-playing", hideMainUi);
    this.introBarEl?.classList.toggle("hidden", !hideMainUi);
    if (hideMainUi && this.introCaptionEl) {
      this.introCaptionEl.textContent = INTRO_CAPTIONS[beat];
    }

    if (this.audioUnlockedForIntro && !sfx.muted) {
      try {
        if (beat === 1) sfx.playWaypoint();
        else if (beat === 2) sfx.playDash();
        else if (beat === 3) sfx.playBossRoar();
        else if (beat === 4) sfx.playOverdrive();
      } catch {
        // Ignore WebAudio errors in headless environments
      }
    }
  }

  private bindEvents(): void {
    const hoverCue = () => sfx.playUiHover();
    for (const btn of [
      this.introReplayBtn,
      this.noticesBtn,
      this.audioBtn,
      this.serverRibbonBtn,
      this.playBtn,
      this.switchBtn,
    ]) {
      btn?.addEventListener("pointerenter", hoverCue);
    }

    this.introReplayBtn?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.audioUnlockedForIntro = true;
      sfx.unlock();
      bgm.unlock();
      bgm.setTrack("login");
      this.sceneRenderer.playIntro();
    });

    this.skipIntroBtn?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.audioUnlockedForIntro = true;
      sfx.unlock();
      bgm.unlock();
      sfx.playUiConfirm();
      this.sceneRenderer.skipIntro(true);
    });

    this.stageShellEl?.addEventListener("pointerdown", (ev) => {
      this.audioUnlockedForIntro = true;
      sfx.unlock();
      bgm.unlock();
      if (!this.sceneRenderer.isIntroPlaying()) return;
      const target = ev.target as HTMLElement | null;
      if (target?.closest("button")) return;
      ev.preventDefault();
      sfx.playUiConfirm();
      this.sceneRenderer.skipIntro(true);
    });

    this.noticesBtn.addEventListener("click", () => {
      sfx.unlock();
      bgm.unlock();
      sfx.playModalOpen();
      this.openNoticesModal();
    });

    document.getElementById("btn-close-notices")?.addEventListener("click", () => {
      sfx.playModalClose();
      this.closeSubModal(this.noticesModal);
    });

    this.audioBtn.addEventListener("click", () => {
      this.audioUnlockedForIntro = true;
      sfx.unlock();
      bgm.unlock();
      const nextMuted = sfx.toggleMute();
      bgm.setMuted(nextMuted);
      if (!nextMuted) {
        sfx.playUiClick();
        bgm.setTrack("login");
      }
      this.syncAudioButton();
    });

    this.serverRibbonBtn.addEventListener("click", () => {
      sfx.unlock();
      bgm.unlock();
      sfx.playModalOpen();
      void this.openServersModal();
    });

    document.getElementById("btn-close-servers")?.addEventListener("click", () => {
      sfx.playModalClose();
      this.closeSubModal(this.serversModal);
    });

    this.playBtn.addEventListener("click", () => {
      if (this.sceneRenderer.isIntroPlaying()) {
        this.sceneRenderer.skipIntro(false);
      }
      void this.handlePlayClicked();
    });

    this.switchBtn.addEventListener("click", () => {
      sfx.unlock();
      sfx.playModalOpen();
      this.openSwitchAccountConfirm();
    });

    this.confirmCancelBtn.addEventListener("click", () => {
      sfx.playModalClose();
      this.closeSubModal(this.confirmModal);
    });

    this.unsubSfx = sfx.onChange(() => this.syncAudioButton());
    this.unsubSession = this.deps.sessionStore.onChange(() => {
      if (this.visible) void this.refreshState();
    });
    this.unsubWarning = this.deps.sessionStore.onStorageWarning((msg) => {
      this.storageWarningEl.textContent = msg;
      this.storageWarningEl.classList.remove("hidden");
    });

    this.keydownHandler = (e: KeyboardEvent) => {
      if (!this.visible) return;
      if (
        this.sceneRenderer.isIntroPlaying() &&
        (e.key === "Escape" || e.key === "Enter" || e.key === " ")
      ) {
        e.preventDefault();
        this.audioUnlockedForIntro = true;
        sfx.unlock();
        bgm.unlock();
        sfx.playUiConfirm();
        this.sceneRenderer.skipIntro(true);
        return;
      }
      if (e.key === "Escape") {
        if (!this.confirmModal.classList.contains("hidden")) {
          e.preventDefault();
          sfx.playModalClose();
          this.closeSubModal(this.confirmModal);
          return;
        }
        if (!this.noticesModal.classList.contains("hidden")) {
          e.preventDefault();
          sfx.playModalClose();
          this.closeSubModal(this.noticesModal);
          return;
        }
        if (!this.serversModal.classList.contains("hidden")) {
          e.preventDefault();
          sfx.playModalClose();
          this.closeSubModal(this.serversModal);
        }
      }
    };
    window.addEventListener("keydown", this.keydownHandler);
  }

  getSelectedServer(): ServerInfo {
    const id = this.deps.sessionStore.getSelectedServerId();
    const found = this.servers.find((s) => s.id === id);
    if (found) return found;
    return (
      this.servers[0] ?? {
        id: "local_offline",
        name: VI.login.defaultServerName,
        kind: "local",
        status: "available",
      }
    );
  }

  async show(): Promise<void> {
    this.visible = true;
    this.root.classList.remove("hidden");
    this.sceneRenderer.start();
    if (!this.hasPlayedSessionIntro && !prefersReducedMotion()) {
      this.hasPlayedSessionIntro = true;
      this.sceneRenderer.playIntro();
    }
    this.startLogoAnimation();
    this.syncAudioButton();
    bgm.setTrack("login");

    this.servers = await this.deps.loadServers();
    await this.refreshState();
  }

  hide(): void {
    this.visible = false;
    this.root.classList.add("hidden");
    this.sceneRenderer.skipIntro(false);
    this.sceneRenderer.stop();
    if (this.logoAnimRaf) {
      cancelAnimationFrame(this.logoAnimRaf);
      this.logoAnimRaf = 0;
    }
    this.closeSubModal(this.noticesModal, false);
    this.closeSubModal(this.serversModal, false);
    this.closeSubModal(this.confirmModal, false);
  }

  private startLogoAnimation(): void {
    if (this.logoAnimRaf) return;
    this.logoLastNow = performance.now();
    renderLoginPixtelLogo(this.logoCanvas, this.logoCtx, this.logoAnimT, prefersReducedMotion());
    const tick = (now: number) => {
      if (!this.visible) {
        this.logoAnimRaf = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.logoLastNow) / 1000));
      this.logoLastNow = now;
      if (typeof document === "undefined" || !document.hidden) {
        this.logoAnimT += dt;
        renderLoginPixtelLogo(this.logoCanvas, this.logoCtx, this.logoAnimT, prefersReducedMotion());
      }
      this.logoAnimRaf = requestAnimationFrame(tick);
    };
    this.logoAnimRaf = requestAnimationFrame(tick);
  }

  async refreshState(): Promise<void> {
    const server = this.getSelectedServer();
    this.serverNameEl.textContent = server.name;

    const sessionState = this.deps.sessionStore.getSessionStatus();
    if (sessionState === "valid") {
      const api = this.deps.getAuthApi(server);
      try {
        this.hasCharacter = await this.deps.checkHasCharacterOnServer(server, api);
      } catch {
        this.hasCharacter = false;
      }
    } else {
      this.hasCharacter = false;
    }

    const decision = resolveLoginStateAction(sessionState, this.hasCharacter);
    this.switchBtn.classList.toggle("hidden", !decision.showSwitchAccount);

    const session = this.deps.sessionStore.getSession();
    if (sessionState === "valid" && session) {
      this.accountPillEl.classList.remove("hidden");
      this.accountPillEl.textContent =
        session.kind === "guest"
          ? formatI18n(VI.login.accountTagGuest, { name: session.username })
          : formatI18n(VI.login.accountTagUser, { name: session.username });
    } else {
      this.accountPillEl.classList.add("hidden");
      this.accountPillEl.textContent = "";
    }

    const pendingRoom = this.deps.sessionStore.peekPendingRoomInvite();
    if (pendingRoom) {
      this.inviteBannerEl.classList.remove("hidden");
      this.inviteBannerEl.textContent = formatI18n(VI.login.roomInviteBadge, { code: pendingRoom });
    } else {
      this.inviteBannerEl.classList.add("hidden");
    }

    if (this.deps.sessionStore.isMemoryFallback) {
      this.storageWarningEl.textContent = VI.login.storageMemoryWarning;
      this.storageWarningEl.classList.remove("hidden");
    }
  }

  private async handlePlayClicked(): Promise<void> {
    if (this.busy) return;
    sfx.unlock();
    bgm.unlock();
    bgm.setTrack("login");

    this.setPlayLoading(true);
    try {
      const server = this.getSelectedServer();
      const api = this.deps.getAuthApi(server);
      const status = this.deps.sessionStore.getSessionStatus();

      if (status === "expired") {
        try {
          await api.refresh();
        } catch {
          this.deps.sessionStore.clearSession(false);
          sfx.playModalOpen();
          await this.refreshState();
          this.deps.onOpenAuth();
          return;
        }
      }

      const freshStatus = this.deps.sessionStore.getSessionStatus();
      if (freshStatus === "valid") {
        this.hasCharacter = await this.deps.checkHasCharacterOnServer(server, api);
      } else {
        this.hasCharacter = false;
      }

      const decision = resolveLoginStateAction(freshStatus, this.hasCharacter);
      await this.refreshState();

      if (decision.playAction === "open_auth" || decision.playAction === "refresh_or_auth") {
        sfx.playModalOpen();
        this.deps.onOpenAuth();
      } else if (decision.playAction === "create_character") {
        sfx.playUiConfirm();
        this.deps.onEnterCreateCharacter();
      } else {
        sfx.playUiConfirm();
        this.deps.onEnterGame();
      }
    } finally {
      this.setPlayLoading(false);
    }
  }

  private setPlayLoading(loading: boolean): void {
    this.busy = loading;
    this.playBtn.disabled = loading;
    this.playBtn.classList.toggle("is-loading", loading);
    this.playBtn.textContent = loading ? VI.login.playLoading : VI.login.playNow;
  }

  private syncAudioButton(): void {
    const isMuted = sfx.muted && bgm.isMuted();
    this.audioBtn.innerHTML = `${renderPixelIcon(isMuted ? "mute" : "sfx", 12)}<span>${
      isMuted ? VI.login.audioOff : VI.login.audioOn
    }</span>`;
    this.audioBtn.setAttribute("aria-pressed", isMuted ? "false" : "true");
  }

  private openNoticesModal(): void {
    this.returnFocusEl = document.activeElement as HTMLElement | null;
    if (this.notices.length === 0) {
      this.noticesBody.innerHTML = `<div class="ob-empty-state">${escapeHtml(VI.login.noticesEmpty)}</div>`;
    } else {
      this.noticesBody.innerHTML = this.notices
        .map(
          (n) => `
        <article class="pixel-card ob-notice-card">
          <div class="ob-notice-meta">
            <span class="ob-notice-tag">${escapeHtml(n.tag)}</span>
            <span class="ob-notice-date">${escapeHtml(n.date)}</span>
          </div>
          <h3 class="ob-notice-title">${escapeHtml(n.title)}</h3>
          ${n.paragraphs.map((p) => `<p class="ob-notice-p">${escapeHtml(p)}</p>`).join("")}
        </article>`
        )
        .join("");
    }
    this.noticesModal.classList.remove("hidden");
    document.getElementById("btn-close-notices")?.focus();
  }

  private async openServersModal(): Promise<void> {
    this.returnFocusEl = document.activeElement as HTMLElement | null;
    this.serversModal.classList.remove("hidden");
    this.serversBody.innerHTML = `<div class="ob-empty-state">${escapeHtml(VI.login.serversLoading)}</div>`;
    document.getElementById("btn-close-servers")?.focus();

    this.servers = await this.deps.loadServers();
    const activeId = this.getSelectedServer().id;
    this.serversBody.innerHTML = "";

    for (const s of this.servers) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `px-btn ob-server-row ${s.id === activeId ? "active" : ""}`;
      const statusText =
        s.kind === "local"
          ? VI.login.serverStatusOffline
          : s.status === "busy"
            ? VI.login.serverStatusBusy
            : s.status === "full"
              ? VI.login.serverStatusFull
              : s.status === "maintenance"
                ? VI.login.serverStatusMaintenance
                : s.status === "offline"
                  ? "Ngoại tuyến"
                  : VI.login.serverStatusOnline;

      const countText =
        typeof s.onlinePlayers === "number" && typeof s.capacity === "number"
          ? `${s.onlinePlayers}/${s.capacity}`
          : s.kind === "local"
            ? "1P / P2P"
            : "—";

      btn.innerHTML = `
        <span class="ob-server-row-name">${escapeHtml(s.name)}</span>
        <span class="ob-server-row-meta">
          <span class="ob-status-dot status-${escapeHtml(s.status)}"></span>
          <span>${escapeHtml(statusText)} · ${escapeHtml(countText)}</span>
        </span>
      `;
      btn.addEventListener("click", () => {
        sfx.playUiConfirm();
        this.deps.sessionStore.setSelectedServerId(s.id);
        this.closeSubModal(this.serversModal);
        this.deps.onServerChanged(s);
        void this.refreshState();
      });
      this.serversBody.appendChild(btn);
    }
  }

  private openSwitchAccountConfirm(): void {
    const session = this.deps.sessionStore.getSession();
    if (!session) return;
    this.returnFocusEl = document.activeElement as HTMLElement | null;
    this.confirmTitleEl.textContent = VI.login.switchConfirmTitle;
    this.confirmBodyEl.textContent = formatI18n(VI.login.switchConfirmBody, {
      account: session.username,
    });
    this.confirmYesBtn.textContent = VI.login.switchConfirmYes;
    this.confirmCancelBtn.textContent = VI.login.switchConfirmCancel;

    this.confirmYesBtn.onclick = async () => {
      sfx.playUiConfirm();
      const server = this.getSelectedServer();
      const api = this.deps.getAuthApi(server);
      try {
        await api.logout();
      } catch {
        this.deps.sessionStore.clearSession(true);
      }
      this.closeSubModal(this.confirmModal);
      await this.refreshState();
      this.deps.onOpenAuth();
    };

    this.confirmModal.classList.remove("hidden");
    this.confirmCancelBtn.focus();
  }

  private closeSubModal(modal: HTMLElement, restoreFocus = true): void {
    if (modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    if (restoreFocus && this.returnFocusEl && typeof this.returnFocusEl.focus === "function") {
      this.returnFocusEl.focus();
      this.returnFocusEl = null;
    }
  }

  dispose(): void {
    this.hide();
    this.unsubSession?.();
    this.unsubWarning?.();
    this.unsubSfx?.();
    if (this.keydownHandler) {
      window.removeEventListener("keydown", this.keydownHandler);
      this.keydownHandler = null;
    }
  }
}
