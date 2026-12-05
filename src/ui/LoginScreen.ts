import { APP_VERSION } from "../config/onboarding";
import { GAME_NOTICES, type GameNotice } from "../data/notices";
import { VI, formatI18n } from "../i18n/vi";
import type { AuthApi, ServerInfo } from "../net/authApi";
import { SessionStore } from "../systems/sessionStore";
import { sfx } from "../audio/chiptuneSynth";
import { bgm } from "../audio/bgmSequencer";
import { LoginSceneRenderer, prefersReducedMotion } from "../graphics/loginScene";
import { renderLoginPixtelLogo } from "./pixelLogo";
import { initLoadingScreenHook, playLoadingTransition } from "./LoadingScreen";
import { escapeHtml, renderPixelIcon } from "./pixelUiKit";

function drawPxLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string
): void {
  ctx.fillStyle = color;
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  const half = Math.floor(thickness / 2);
  for (let i = 0; i <= steps; i++) {
    const px = Math.round(x0 + ((x1 - x0) * i) / steps);
    const py = Math.round(y0 + ((y1 - y0) * i) / steps);
    ctx.fillRect(px - half, py - half, thickness, thickness);
  }
}

function drawSteppedPolygon(
  ctx: CanvasRenderingContext2D,
  spans: ReadonlyArray<readonly [number, number, number, number]>,
  color: string
): void {
  ctx.fillStyle = color;
  for (const [x, y, w, h] of spans) {
    ctx.fillRect(x, y, w, h);
  }
}

function paintLoginMockupScene(canvas: HTMLCanvasElement, animT: number, reducedMotion: boolean): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.imageSmoothingEnabled = false;

  // 1. Warm greyscale overcast sky gradients (stepped 16-bit horizontal bands)
  ctx.fillStyle = "#666563";
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = "#706f6d";
  ctx.fillRect(0, 34, w, 34);
  ctx.fillStyle = "#7c7b79";
  ctx.fillRect(0, 68, w, 38);
  ctx.fillStyle = "#686765";
  ctx.fillRect(0, 106, w, 34);
  ctx.fillStyle = "#565554";
  ctx.fillRect(0, 140, w, 30);

  // 2. Stepped pixel cloud silhouettes drifting across upper & mid sky
  const cloudBanks: ReadonlyArray<{ x: number; y: number; w: number; tiers: number; dir: number }> = [
    { x: 34, y: 16, w: 96, tiers: 5, dir: 1 },
    { x: 158, y: 10, w: 122, tiers: 5, dir: -1 },
    { x: 292, y: 20, w: 72, tiers: 4, dir: 1 },
    { x: 404, y: 12, w: 68, tiers: 4, dir: -1 },
    { x: 88, y: 48, w: 108, tiers: 4, dir: 1 },
    { x: 224, y: 42, w: 106, tiers: 4, dir: -1 },
    { x: 180, y: 82, w: 146, tiers: 3, dir: 1 },
  ];
  for (const cb of cloudBanks) {
    for (let t = 0; t < cb.tiers; t++) {
      const insetL = t === 0 ? 10 : Math.max(0, (cb.tiers - t) * 4 + (cb.dir > 0 ? 2 : 8));
      const insetR = t === 0 ? 14 : Math.max(0, (cb.tiers - t) * 5 + (cb.dir < 0 ? 2 : 10));
      const rw = Math.max(12, cb.w - insetL - insetR);
      ctx.fillStyle = t < 2 ? "#8b8a88" : t === 2 ? "#979694" : "#7e7d7b";
      ctx.fillRect(cb.x + insetL, cb.y + t * 3, rw, 3);
    }
  }

  // 3. Distant jagged mountain ridge horizon across center & right
  ctx.fillStyle = "#484748";
  ctx.fillRect(0, 148, w, 46);
  const farPeaks: ReadonlyArray<readonly [number, number, number, number]> = [
    [138, 126, 44, 24],
    [152, 118, 22, 12],
    [226, 130, 56, 20],
    [244, 120, 24, 12],
    [296, 124, 48, 26],
    [396, 116, 46, 34],
    [412, 108, 18, 12],
  ];
  for (const [px, py, pw, ph] of farPeaks) {
    ctx.fillStyle = "#535254";
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = "#626162";
    ctx.fillRect(px + Math.floor(pw * 0.55), py + 2, Math.max(4, Math.floor(pw * 0.35)), Math.max(4, ph - 4));
  }

  // 4. Left crumbled gothic citadel silhouette (tiered battlements, broken arches, stone rubble)
  const ruinDark = "#222123";
  const ruinMid = "#313032";
  const ruinHi = "#464547";
  // Far rear broken battlement behind main keep
  ctx.fillStyle = ruinMid;
  ctx.fillRect(40, 52, 26, 152);
  ctx.fillRect(88, 66, 36, 138);
  ctx.fillRect(122, 92, 42, 112);
  // Broken toothed roofline on rear walls
  ctx.fillRect(42, 44, 6, 8);
  ctx.fillRect(54, 46, 8, 6);
  ctx.fillRect(92, 58, 8, 8);
  ctx.fillRect(108, 60, 7, 6);
  ctx.fillRect(128, 84, 10, 8);
  ctx.fillRect(144, 88, 8, 4);

  // Main foreground left tower (crumbling upper-left spire + gothic slit windows)
  ctx.fillStyle = ruinDark;
  ctx.fillRect(0, 32, 44, 180);
  ctx.fillRect(44, 84, 38, 128);
  ctx.fillRect(74, 116, 48, 96);
  // Broken spire & jagged masonry steps at tower top
  ctx.fillRect(12, 18, 10, 14);
  ctx.fillRect(22, 24, 12, 8);
  ctx.fillRect(4, 26, 8, 8);
  // Stone masonry highlight ridges on right edges
  ctx.fillStyle = ruinHi;
  ctx.fillRect(38, 34, 4, 154);
  ctx.fillRect(76, 86, 4, 100);
  ctx.fillRect(114, 118, 4, 72);
  // Broken gothic window openings showing pale overcast sky inside
  ctx.fillStyle = "#6e6d6b";
  ctx.fillRect(16, 44, 8, 18);
  ctx.fillRect(18, 40, 4, 4);
  ctx.fillRect(16, 76, 8, 16);
  ctx.fillRect(56, 98, 7, 14);
  ctx.fillRect(58, 94, 3, 4);
  ctx.fillRect(96, 126, 7, 14);

  // 5. Midground crater floor & debris mounds
  ctx.fillStyle = "#3c3b3c";
  ctx.fillRect(0, 190, w, 24);
  ctx.fillStyle = "#2b2a2c";
  ctx.fillRect(0, 208, w, 22);
  ctx.fillStyle = "#1b1a1c";
  ctx.fillRect(0, 226, w, h - 226);

  // Scattered ruined rubble silhouettes on left-center plain
  ctx.fillStyle = "#2b2a2c";
  ctx.fillRect(142, 178, 24, 20);
  ctx.fillRect(150, 170, 12, 8);
  ctx.fillRect(168, 186, 16, 12);

  // 6. Vivid 7-band vertical rainbow pillar & shattered glow crater (right)
  const bands = ["#f03c38", "#f78b28", "#fae338", "#5be254", "#3cd0f7", "#5a72fa", "#cc5cf7"];
  const beamX = 346;
  const bandW = 8;
  const beamW = bands.length * bandW;
  const impactY = 208;
  const pulse = reducedMotion ? 0 : Math.sin(animT * 3.4);

  // Soft outer spectral haze halo around upper/lower beam
  ctx.fillStyle = "rgba(255, 242, 204, 0.14)";
  ctx.fillRect(beamX - 10, 0, beamW + 20, impactY + 8);
  ctx.fillStyle = "rgba(255, 250, 224, 0.18)";
  ctx.fillRect(beamX - 5, 0, beamW + 10, impactY + 4);

  bands.forEach((col, i) => {
    const bx = beamX + i * bandW;
    ctx.fillStyle = col;
    ctx.fillRect(bx, 0, bandW, impactY);
    ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
    ctx.fillRect(bx + 2, 0, 2, impactY);
  });

  // Radiant golden-white impact bloom at ground contact
  ctx.fillStyle = "rgba(255, 242, 180, 0.42)";
  ctx.fillRect(beamX - 14, impactY - 18, beamW + 28, 30);
  ctx.fillStyle = "#fff6cf";
  ctx.fillRect(beamX - 6, impactY - 8, beamW + 12, 18);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(beamX + 6, impactY - 5, beamW - 12, 11);

  // Rainbow liquid pools & crystal sparks across shattered floor
  const splashes: ReadonlyArray<readonly [number, number, number, number, string]> = [
    [beamX - 30, impactY + 12, 24, 4, "#f04444"],
    [beamX - 14, impactY + 18, 32, 5, "#facc15"],
    [beamX + 18, impactY + 16, 26, 4, "#4ade80"],
    [beamX + 42, impactY + 14, 24, 4, "#38bdf8"],
    [beamX + 58, impactY + 9, 20, 4, "#c084fc"],
    [beamX - 22, impactY + 25, 42, 3, "#f97316"],
    [beamX + 16, impactY + 26, 36, 3, "#38bdf8"],
  ];
  for (const [sx, sy, sw, sh, sc] of splashes) {
    ctx.fillStyle = sc;
    ctx.fillRect(sx, sy, sw, sh);
  }

  // Jagged shattered dark rock shards erupting in front of the beam base (solid pixel silhouettes)
  const rockShards: ReadonlyArray<ReadonlyArray<readonly [number, number, number, number]>> = [
    [
      [330, 204, 10, 4],
      [326, 208, 16, 4],
      [322, 212, 24, 5],
      [320, 217, 28, 6],
    ],
    [
      [362, 196, 4, 4],
      [360, 200, 8, 4],
      [358, 204, 12, 5],
      [356, 209, 16, 5],
      [354, 214, 20, 6],
    ],
    [
      [388, 192, 4, 4],
      [386, 196, 8, 5],
      [384, 201, 12, 5],
      [382, 206, 16, 5],
      [380, 211, 20, 7],
    ],
    [
      [406, 199, 10, 5],
      [402, 204, 18, 5],
      [398, 209, 24, 5],
      [396, 214, 28, 7],
    ],
  ];
  for (const shard of rockShards) {
    drawSteppedPolygon(ctx, shard, "#1c1b1d");
  }
  // Bright edge rim sparks along rock shard tips
  ctx.fillStyle = "#fff8d6";
  ctx.fillRect(362, 194, 3, 3);
  ctx.fillRect(388, 190, 3, 3);

  if (!reducedMotion) {
    for (let i = 0; i < 10; i++) {
      const sy = ((i * 25 - animT * 26) % 192 + 192) % 192;
      const sx = beamX - 12 + ((i * 19) % (beamW + 24));
      ctx.fillStyle = i % 2 === 0 ? "#ffffff" : bands[i % bands.length];
      ctx.fillRect(Math.round(sx), Math.round(sy + pulse), 2, 3);
    }
  }

  // 7. Foreground left gnarled dead tree & jagged fore-rocks (matching ref_1_login.png)
  drawPxLine(ctx, 72, 250, 56, 174, 5, "#151417");
  drawPxLine(ctx, 58, 200, 32, 150, 3, "#151417");
  drawPxLine(ctx, 38, 162, 24, 140, 2, "#151417");
  drawPxLine(ctx, 56, 176, 86, 150, 3, "#151417");
  drawPxLine(ctx, 78, 158, 102, 144, 2, "#151417");
  drawPxLine(ctx, 56, 174, 62, 136, 2, "#151417");
  // Subtle ash rim on dead tree
  ctx.fillStyle = "#313033";
  ctx.fillRect(70, 212, 2, 22);
  ctx.fillRect(82, 150, 6, 2);

  // Foreground bottom-left dark crags & right steep silhouette cliff (contiguous solid slabs)
  drawSteppedPolygon(
    ctx,
    [
      [0, 200, 22, 6],
      [0, 206, 32, 7],
      [0, 213, 46, 8],
      [0, 221, 64, 49],
      [454, 92, 26, 12],
      [448, 104, 32, 16],
      [444, 120, 36, 18],
      [438, 138, 42, 24],
      [432, 162, 48, 26],
      [424, 188, 56, 22],
      [416, 210, 64, 60],
    ],
    "#141316"
  );
}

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
  private readonly sceneCanvas: HTMLCanvasElement;
  private readonly logoCanvas: HTMLCanvasElement;
  private readonly logoCtx: CanvasRenderingContext2D;
  private readonly subtitleEl: HTMLElement;
  private readonly versionEl: HTMLElement;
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
  private readonly accountInput: HTMLInputElement | null;
  private readonly passwordInput: HTMLInputElement | null;
  private readonly inlineErrorEl: HTMLElement | null;
  private readonly registerBtn: HTMLButtonElement | null;
  private readonly forgotBtn: HTMLButtonElement | null;
  private readonly coopCodeBtn: HTMLButtonElement | null;
  private readonly roomCodeWrap: HTMLElement | null;
  private readonly roomCodeInput: HTMLInputElement | null;
  private readonly versionMirrorEl: HTMLElement | null;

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
    this.sceneCanvas = document.getElementById("login-bg-canvas") as HTMLCanvasElement;
    this.logoCanvas = document.getElementById("login-pixtel-logo") as HTMLCanvasElement;
    this.logoCtx = this.logoCanvas.getContext("2d")!;
    this.subtitleEl = document.getElementById("login-subtitle")!;
    this.versionEl = document.getElementById("login-version")!;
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
    this.accountInput = document.getElementById("login-inp-account") as HTMLInputElement | null;
    this.passwordInput = document.getElementById("login-inp-password") as HTMLInputElement | null;
    this.inlineErrorEl = document.getElementById("login-inline-error");
    this.registerBtn = document.getElementById("btn-login-register") as HTMLButtonElement | null;
    this.forgotBtn = document.getElementById("btn-login-forgot") as HTMLButtonElement | null;
    this.coopCodeBtn = document.getElementById("btn-login-coop-code") as HTMLButtonElement | null;
    this.roomCodeWrap = document.getElementById("login-room-code-wrap");
    this.roomCodeInput = document.getElementById("login-inp-room-code") as HTMLInputElement | null;
    this.versionMirrorEl = document.getElementById("login-version-mirror");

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

    this.subtitleEl.textContent = VI.login.subtitle;
    this.versionEl.textContent = `${VI.login.versionPrefix} v${APP_VERSION}`;
    if (this.versionMirrorEl) this.versionMirrorEl.textContent = this.versionEl.textContent;
    this.noticesBtn.innerHTML = `${renderPixelIcon("event", 12)}<span>${escapeHtml(VI.login.noticesBtn)}</span>`;
    this.serverHintEl.textContent = VI.login.serverChangeHint;
    this.playBtn.textContent = "ĐĂNG NHẬP";
    this.switchBtn.textContent = VI.login.switchAccount;

    initLoadingScreenHook();
    this.bindEvents();
  }

  private bindEvents(): void {
    const hoverCue = () => sfx.playUiHover();
    for (const btn of [
      this.noticesBtn,
      this.audioBtn,
      this.serverRibbonBtn,
      this.playBtn,
      this.switchBtn,
    ]) {
      btn.addEventListener("pointerenter", hoverCue);
    }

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
      void this.handlePlayClicked();
    });

    const onInpKeydown = (ev: KeyboardEvent) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        void this.handlePlayClicked();
      } else {
        this.inlineErrorEl?.classList.add("hidden");
      }
    };
    this.accountInput?.addEventListener("keydown", onInpKeydown);
    this.passwordInput?.addEventListener("keydown", onInpKeydown);

    this.coopCodeBtn?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playUiClick();
      if (!this.roomCodeWrap) return;
      const nowHidden = this.roomCodeWrap.classList.toggle("hidden");
      if (!nowHidden) {
        this.roomCodeInput?.focus();
      }
    });

    this.roomCodeInput?.addEventListener("input", () => {
      if (!this.roomCodeInput) return;
      const clean = this.roomCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
      if (this.roomCodeInput.value !== clean) {
        this.roomCodeInput.value = clean;
      }
      this.deps.sessionStore.setPendingRoomInvite(clean);
      if (clean) {
        this.inviteBannerEl.classList.remove("hidden");
        this.inviteBannerEl.textContent = formatI18n(VI.login.roomInviteBadge, { code: clean });
      } else {
        this.inviteBannerEl.classList.add("hidden");
      }
    });
    this.roomCodeInput?.addEventListener("keydown", onInpKeydown);

    this.registerBtn?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playModalOpen();
      this.deps.onOpenAuth();
      if (typeof document !== "undefined") {
        const accountTab = document.getElementById("tab-auth-account");
        accountTab?.click();
        const switchMode = document.getElementById("btn-auth-switch-mode");
        const emailRow = document.getElementById("auth-field-email");
        if (switchMode && emailRow?.classList.contains("hidden")) {
          switchMode.click();
        }
      }
    });

    this.forgotBtn?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playModalOpen();
      this.deps.onOpenAuth();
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
    this.inlineErrorEl?.classList.add("hidden");
    this.startLogoAnimation();
    this.syncAudioButton();
    bgm.setTrack("login");

    this.servers = await this.deps.loadServers();
    await this.refreshState();
  }

  hide(): void {
    this.visible = false;
    this.root.classList.add("hidden");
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
    const reduced = prefersReducedMotion();
    paintLoginMockupScene(this.sceneCanvas, this.logoAnimT, reduced);
    renderLoginPixtelLogo(this.logoCanvas, this.logoCtx, this.logoAnimT, reduced);
    const tick = (now: number) => {
      if (!this.visible) {
        this.logoAnimRaf = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.logoLastNow) / 1000));
      this.logoLastNow = now;
      if (typeof document === "undefined" || !document.hidden) {
        this.logoAnimT += dt;
        const rm = prefersReducedMotion();
        paintLoginMockupScene(this.sceneCanvas, this.logoAnimT, rm);
        renderLoginPixtelLogo(this.logoCanvas, this.logoCtx, this.logoAnimT, rm);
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
    if (!this.busy) {
      this.playBtn.textContent = sessionState === "valid" ? VI.login.playNow : "ĐĂNG NHẬP";
    }
    if (this.versionMirrorEl) {
      this.versionMirrorEl.textContent = this.versionEl.textContent;
    }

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
      this.roomCodeWrap?.classList.remove("hidden");
      if (this.roomCodeInput && document.activeElement !== this.roomCodeInput) {
        this.roomCodeInput.value = pendingRoom;
      }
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
      let status = this.deps.sessionStore.getSessionStatus();

      const rawIdentifier = this.accountInput?.value.trim() ?? "";
      const rawPassword = this.passwordInput?.value ?? "";
      if (status !== "valid" && (rawIdentifier.length > 0 || rawPassword.length > 0)) {
        if (!rawIdentifier || !rawPassword) {
          if (this.inlineErrorEl) {
            this.inlineErrorEl.textContent = "Vui lòng nhập đầy đủ Tài khoản và Mật khẩu.";
            this.inlineErrorEl.classList.remove("hidden");
          }
          return;
        }
        try {
          const session = await api.login(rawIdentifier, rawPassword);
          this.deps.sessionStore.setSession(session);
          if (this.passwordInput) this.passwordInput.value = "";
          this.inlineErrorEl?.classList.add("hidden");
          status = this.deps.sessionStore.getSessionStatus();
        } catch (err) {
          if (this.inlineErrorEl) {
            this.inlineErrorEl.textContent =
              err instanceof Error && err.message ? err.message : "Đăng nhập thất bại. Kiểm tra lại thông tin.";
            this.inlineErrorEl.classList.remove("hidden");
          }
          return;
        }
      }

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
        await playLoadingTransition({
          zone: "THỊ TRẤN KHỞI NGUYÊN — LV 1–5",
          durationMs: 380,
        });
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
