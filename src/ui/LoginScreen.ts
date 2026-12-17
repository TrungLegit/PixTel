import { APP_VERSION } from "../config/onboarding";
import { GAME_NOTICES, type GameNotice } from "../data/notices";
import { getDefaultServers } from "../data/servers";
import { VI, formatI18n } from "../i18n/vi";
import type { AuthApi, ServerInfo } from "../net/authApi";
import type { AuthAccountMode } from "./AuthModal";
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
import { initLoadingScreenHook, playLoadingTransition } from "./LoadingScreen";
import { spawnGoldBurst } from "./pixelCoreKit";
import { escapeHtml, renderPixelIcon } from "./pixelUiKit";

const RAINBOW_BANDS = [
  "#f03c38",
  "#f78b28",
  "#fae338",
  "#5be254",
  "#3cd0f7",
  "#5a72fa",
  "#cc5cf7",
] as const;

const LOGIN_CANVAS_W = 512;
const LOGIN_CANVAS_H = 286;

interface PillarDustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  phase: number;
  alpha: number;
}

function createPillarDustPool(): PillarDustMote[] {
  const motes: PillarDustMote[] = [];
  for (let i = 0; i < 48; i++) {
    const inCrater = i < 34;
    motes.push({
      x: inCrater ? 0.67 + ((i * 19) % 25) * 0.01 : 0.06 + ((i * 37) % 88) * 0.01,
      y: inCrater ? 0.06 + ((i * 23) % 66) * 0.01 : 0.08 + ((i * 29) % 84) * 0.01,
      vx: ((i % 5) - 2) * 0.004,
      vy: inCrater ? -(0.045 + (i % 6) * 0.012) : -(0.02 + (i % 4) * 0.008),
      size: i % 4 === 0 ? 2 : 1,
      color: i % 9 === 0 ? "#fff6cf" : RAINBOW_BANDS[i % RAINBOW_BANDS.length],
      phase: (i * 0.67) % (Math.PI * 2),
      alpha: inCrater ? 0.65 + (i % 4) * 0.08 : 0.4 + (i % 3) * 0.12,
    });
  }
  return motes;
}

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

let cachedLoginBackdropCanvas: HTMLCanvasElement | null = null;
let cachedLoginBackdropKey = "";

/** Paints the static landscape login backdrop layers once onto a target 2D context. */
function paintLoginMockupBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.scale(w / 480, h / 270);

  // 1. Warm greyscale overcast sky gradients (stepped 16-bit horizontal bands)
  ctx.fillStyle = "#666563";
  ctx.fillRect(0, 0, 480, 34);
  ctx.fillStyle = "#706f6d";
  ctx.fillRect(0, 34, 480, 34);
  ctx.fillStyle = "#7c7b79";
  ctx.fillRect(0, 68, 480, 38);
  ctx.fillStyle = "#686765";
  ctx.fillRect(0, 106, 480, 34);
  ctx.fillStyle = "#565554";
  ctx.fillRect(0, 140, 480, 30);

  // 2. Stepped pixel cloud silhouettes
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

  // 3. Distant jagged mountain ridge horizon
  ctx.fillStyle = "#484748";
  ctx.fillRect(0, 148, 480, 46);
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

  // 4. Left crumbled gothic citadel silhouette
  const ruinDark = "#222123";
  const ruinMid = "#313032";
  const ruinHi = "#464547";
  ctx.fillStyle = ruinMid;
  ctx.fillRect(40, 52, 26, 152);
  ctx.fillRect(88, 66, 36, 138);
  ctx.fillRect(122, 92, 42, 112);
  ctx.fillRect(42, 44, 6, 8);
  ctx.fillRect(54, 46, 8, 6);
  ctx.fillRect(92, 58, 8, 8);
  ctx.fillRect(108, 60, 7, 6);
  ctx.fillRect(128, 84, 10, 8);
  ctx.fillRect(144, 88, 8, 4);

  ctx.fillStyle = ruinDark;
  ctx.fillRect(0, 32, 44, 180);
  ctx.fillRect(44, 84, 38, 128);
  ctx.fillRect(74, 116, 48, 96);
  ctx.fillRect(12, 18, 10, 14);
  ctx.fillRect(22, 24, 12, 8);
  ctx.fillRect(4, 26, 8, 8);
  ctx.fillStyle = ruinHi;
  ctx.fillRect(38, 34, 4, 154);
  ctx.fillRect(76, 86, 4, 100);
  ctx.fillRect(114, 118, 4, 72);
  ctx.fillStyle = "#6e6d6b";
  ctx.fillRect(16, 44, 8, 18);
  ctx.fillRect(18, 40, 4, 4);
  ctx.fillRect(16, 76, 8, 16);
  ctx.fillRect(56, 98, 7, 14);
  ctx.fillRect(58, 94, 3, 4);
  ctx.fillRect(96, 126, 7, 14);

  // 5. Midground crater floor
  ctx.fillStyle = "#3c3b3c";
  ctx.fillRect(0, 190, 480, 24);
  ctx.fillStyle = "#2b2a2c";
  ctx.fillRect(0, 208, 480, 22);
  ctx.fillStyle = "#1b1a1c";
  ctx.fillRect(0, 226, 480, 44);
  ctx.fillStyle = "#2b2a2c";
  ctx.fillRect(142, 178, 24, 20);
  ctx.fillRect(150, 170, 12, 8);
  ctx.fillRect(168, 186, 16, 12);

  // 6. Vivid 7-band vertical rainbow pillar & shattered glow crater (right)
  const beamX = 338;
  const bandW = 12;
  const beamW = RAINBOW_BANDS.length * bandW;
  const impactY = 188;

  ctx.fillStyle = "rgba(255, 242, 204, 0.14)";
  ctx.fillRect(beamX - 10, 0, beamW + 20, impactY + 8);
  ctx.fillStyle = "rgba(255, 250, 224, 0.18)";
  ctx.fillRect(beamX - 5, 0, beamW + 10, impactY + 4);

  RAINBOW_BANDS.forEach((col, i) => {
    const bx = beamX + i * bandW;
    ctx.fillStyle = col;
    ctx.fillRect(bx, 0, bandW, impactY);
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.fillRect(bx + 3, 0, 2, impactY);
  });

  ctx.fillStyle = "rgba(255, 242, 180, 0.42)";
  ctx.fillRect(beamX - 14, impactY - 18, beamW + 28, 30);
  ctx.fillStyle = "#fff6cf";
  ctx.fillRect(beamX - 6, impactY - 8, beamW + 12, 18);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(beamX + 6, impactY - 5, beamW - 12, 11);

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

  const rockShards: ReadonlyArray<ReadonlyArray<readonly [number, number, number, number]>> = [
    [[330, 184, 10, 4], [326, 188, 16, 4], [322, 192, 24, 5], [320, 197, 28, 6]],
    [[362, 176, 4, 4], [360, 180, 8, 4], [358, 184, 12, 5], [356, 189, 16, 5], [354, 194, 20, 6]],
    [[388, 172, 4, 4], [386, 176, 8, 5], [384, 181, 12, 5], [382, 186, 16, 5], [380, 191, 20, 7]],
    [[406, 179, 10, 5], [402, 184, 18, 5], [398, 189, 24, 5], [396, 194, 28, 7]],
  ];
  for (const shard of rockShards) {
    drawSteppedPolygon(ctx, shard, "#1c1b1d");
  }
  ctx.fillStyle = "#fff8d6";
  ctx.fillRect(362, 174, 3, 3);
  ctx.fillRect(388, 170, 3, 3);

  // 7. Foreground left gnarled dead tree & jagged fore-rocks
  drawPxLine(ctx, 72, 250, 56, 174, 5, "#151417");
  drawPxLine(ctx, 58, 200, 32, 150, 3, "#151417");
  drawPxLine(ctx, 38, 162, 24, 140, 2, "#151417");
  drawPxLine(ctx, 56, 176, 86, 150, 3, "#151417");
  drawPxLine(ctx, 78, 158, 102, 144, 2, "#151417");
  drawPxLine(ctx, 56, 174, 62, 136, 2, "#151417");
  ctx.fillStyle = "#313033";
  ctx.fillRect(70, 212, 2, 22);
  ctx.fillRect(82, 150, 6, 2);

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
  ctx.restore();
}

/** Paints the static portrait login backdrop layers once onto a target 2D context. */
function paintLoginPortraitBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.imageSmoothingEnabled = false;
  const skyBands = ["#5c5b5a", "#676664", "#737270", "#61605e", "#4e4d4c"];
  const bandH = Math.ceil((h * 0.68) / skyBands.length);
  skyBands.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(0, i * bandH, w, bandH + 1);
  });

  // Stepped distant grey ruins silhouette
  const groundY = Math.round(h * 0.66);
  ctx.fillStyle = "#343336";
  const blocks = [
    [0, 62, 26], [24, 90, 22], [44, 48, 28], [72, 72, 20],
    [138, 42, 18], [160, 70, 24], [204, 54, 30],
  ];
  for (const [bx, bh, bw] of blocks) {
    const x = Math.round((bx / 240) * w);
    ctx.fillRect(x, groundY - bh, Math.round((bw / 240) * w), bh + 6);
  }
  // Ground & fore-terrain
  ctx.fillStyle = "#2b2a2c";
  ctx.fillRect(0, groundY, w, Math.round(h * 0.14));
  ctx.fillStyle = "#1b1a1c";
  ctx.fillRect(0, groundY + Math.round(h * 0.14), w, h);

  // 7-band rainbow Color Pillar on right side
  const beamX = Math.round(w * 0.66);
  const pBandW = Math.max(4, Math.round((w * 0.25) / RAINBOW_BANDS.length));
  const totalBW = pBandW * RAINBOW_BANDS.length;
  const impactY = groundY + 12;
  ctx.fillStyle = "rgba(255, 244, 200, 0.16)";
  ctx.fillRect(beamX - 6, 0, totalBW + 12, impactY + 6);
  RAINBOW_BANDS.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(beamX + i * pBandW, 0, pBandW, impactY);
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.fillRect(beamX + i * pBandW + 1, 0, 2, impactY);
  });
  ctx.fillStyle = "#fff6cf";
  ctx.fillRect(beamX - 4, impactY - 6, totalBW + 8, 14);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(beamX + 4, impactY - 3, Math.max(4, totalBW - 8), 8);
}

/** Returns a reusable cached offscreen canvas containing the static login backdrop for `(w, h, portraitMode)`. */
function getLoginBackdropCanvas(w: number, h: number, portraitMode: boolean): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const key = `${w}x${h}:${portraitMode ? 1 : 0}`;
  if (cachedLoginBackdropCanvas && cachedLoginBackdropKey === key) {
    return cachedLoginBackdropCanvas;
  }
  const offscreen = cachedLoginBackdropCanvas ?? document.createElement("canvas");
  if (offscreen.width !== w) offscreen.width = w;
  if (offscreen.height !== h) offscreen.height = h;
  const octx = offscreen.getContext("2d");
  if (!octx) return null;
  if (portraitMode) {
    paintLoginPortraitBackdrop(octx, w, h);
  } else {
    paintLoginMockupBackdrop(octx, w, h);
  }
  cachedLoginBackdropCanvas = offscreen;
  cachedLoginBackdropKey = key;
  return offscreen;
}

function paintLoginMockupScene(canvas: HTMLCanvasElement, animT: number, reducedMotion: boolean): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.imageSmoothingEnabled = false;

  const backdrop = getLoginBackdropCanvas(w, h, false);
  if (backdrop) {
    ctx.drawImage(backdrop, 0, 0);
  } else {
    paintLoginMockupBackdrop(ctx, w, h);
  }

  if (!reducedMotion) {
    const beamX = 338;
    const bandW = 12;
    const beamW = RAINBOW_BANDS.length * bandW;
    const pulse = Math.sin(animT * 3.0);
    ctx.save();
    ctx.scale(w / 480, h / 270);
    for (let i = 0; i < 10; i++) {
      const sy = ((i * 25 - animT * 26) % 192 + 192) % 192;
      const sx = beamX - 12 + ((i * 19) % (beamW + 24));
      ctx.fillStyle = i % 2 === 0 ? "#ffffff" : RAINBOW_BANDS[i % RAINBOW_BANDS.length];
      ctx.fillRect(Math.round(sx), Math.round(sy + pulse), 2, 3);
    }
    ctx.restore();
  }
}

function isMobileLoginViewport(): boolean {
  if (typeof window === "undefined") return false;
  return window.innerWidth <= 960 || window.innerHeight <= 540;
}

function paintLoginResponsiveScene(
  canvas: HTMLCanvasElement,
  animT: number,
  reducedMotion: boolean
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  if (h <= w * 1.1) {
    paintLoginMockupScene(canvas, animT, reducedMotion);
    return;
  }
  // Portrait fallback: 1:1 square pixels with ruined skyline left and 7-color pillar right
  ctx.imageSmoothingEnabled = false;
  const backdrop = getLoginBackdropCanvas(w, h, true);
  if (backdrop) {
    ctx.drawImage(backdrop, 0, 0);
  } else {
    paintLoginPortraitBackdrop(ctx, w, h);
  }
}

function mapLoginNormToCanvas(
  nx: number,
  ny: number,
  canvas: HTMLCanvasElement
): { x: number; y: number; sx: number; sy: number } {
  const cw = canvas.width;
  const ch = canvas.height;
  return { x: nx * cw, y: ny * ch, sx: 1, sy: 1 };
}

export type LoginPlayAction = "open_auth" | "create_character" | "enter_game" | "refresh_or_auth";

export interface LoginStateDecision {
  showSwitchAccount: boolean;
  playAction: LoginPlayAction;
}

export interface LoginCardVisibility {
  isLoggedIn: boolean;
  showCredentialInputs: boolean;
  showRegisterButton: boolean;
  showAccountBanner: boolean;
  showForgotButton: boolean;
  showSwitchAccountButton: boolean;
}

/**
 * Resolves which login card UI elements are visible depending on current session validity.
 * When already logged in, credential inputs and Register are hidden while the logged-in
 * account banner, Play Now, Forgot Password, and Switch Account controls remain visible.
 */
export function resolveLoginCardVisibility(
  sessionState: "none" | "valid" | "expired"
): LoginCardVisibility {
  if (sessionState === "valid") {
    return {
      isLoggedIn: true,
      showCredentialInputs: false,
      showRegisterButton: false,
      showAccountBanner: true,
      showForgotButton: true,
      showSwitchAccountButton: true,
    };
  }
  return {
    isLoggedIn: false,
    showCredentialInputs: true,
    showRegisterButton: true,
    showAccountBanner: false,
    showForgotButton: true,
    showSwitchAccountButton: false,
  };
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
  onOpenAuth: (opts?: { mode?: AuthAccountMode; prefillIdentifier?: string }) => void;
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
  private readonly dustPool: PillarDustMote[] = createPillarDustPool();

  private loginBgProbe: HTMLImageElement | null = null;
  private loginBgReady = false;
  private loginLogoProbe: HTMLImageElement | null = null;
  private loginLogoReady = false;
  private loginLogoHasAlpha = false;
  private servers: ServerInfo[] = getDefaultServers();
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
    if (this.sceneCanvas) {
      this.sceneCanvas.width = LOGIN_CANVAS_W;
      this.sceneCanvas.height = LOGIN_CANVAS_H;
    }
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
    this.sceneRenderer.onIntroBeatChange = (beat) => this.handleIntroBeatChange(beat);
    this.sceneRenderer.hasExternalHdBackdrop = () => !isMobileLoginViewport() && this.loginBgReady;

    this.subtitleEl.textContent = VI.login.subtitle;
    this.versionEl.textContent = `${VI.login.versionPrefix} v${APP_VERSION}`;
    if (this.versionMirrorEl) this.versionMirrorEl.textContent = this.versionEl.textContent;
    this.noticesBtn.innerHTML = `${renderPixelIcon("event", 12)}<span>${escapeHtml(VI.login.noticesBtn)}</span>`;
    this.serverHintEl.textContent = VI.login.serverChangeHint;
    this.playBtn.textContent = "ĐĂNG NHẬP";
    this.switchBtn.textContent = VI.login.switchAccount;

    this.probeBgAssets();
    initLoadingScreenHook();
    this.bindEvents();
  }

  private probeBgAssets(): void {
    if (typeof Image === "undefined") return;
    if (!this.loginBgProbe) {
      this.loginBgProbe = new Image();
      this.loginBgProbe.onload = () => {
        this.loginBgReady = this.loginBgProbe !== null && this.loginBgProbe.naturalWidth > 0;
        this.root.classList.toggle("has-hd-bg", this.loginBgReady);
      };
      this.loginBgProbe.src = "./ui/login_bg.png";
    }
    if (!this.loginLogoProbe) {
      this.loginLogoProbe = new Image();
      this.loginLogoProbe.onload = () => {
        const img = this.loginLogoProbe;
        if (!img || img.naturalWidth <= 0) return;
        this.loginLogoReady = true;
        const beat = this.sceneRenderer.getIntroBeat();
        if (beat === 0 || beat === 4) {
          this.probeLoginLogoAlpha();
        }
      };
      this.loginLogoProbe.src = "./ui/login_logo.png";
    }
  }

  private loginLogoAlphaProbed = false;

  private probeLoginLogoAlpha(): void {
    if (this.loginLogoAlphaProbed) return;
    const img = this.loginLogoProbe;
    if (!img || !this.loginLogoReady || img.naturalWidth <= 0) return;
    this.loginLogoAlphaProbed = true;
    try {
      const probe = document.createElement("canvas");
      probe.width = 16;
      probe.height = 16;
      const pctx = probe.getContext("2d");
      if (pctx) {
        pctx.drawImage(img, 0, 0, 16, 16);
        const data = pctx.getImageData(0, 0, 16, 16).data;
        // Corner pixel transparency indicates cleanly cutout floating logo
        this.loginLogoHasAlpha = data[3] < 40 || data[(15 * 16 + 15) * 4 + 3] < 40;
      }
    } catch {
      this.loginLogoHasAlpha = false;
    }
    this.root.classList.toggle("has-cutout-logo", this.loginLogoHasAlpha);
  }

  private handleIntroBeatChange(beat: LoginIntroBeat): void {
    const hideMainUi = beat === 1 || beat === 2 || beat === 3;
    this.stageShellEl?.classList.toggle("is-intro-playing", hideMainUi);
    this.introBarEl?.classList.toggle("hidden", !hideMainUi);
    if (hideMainUi && this.introCaptionEl) {
      this.introCaptionEl.textContent = INTRO_CAPTIONS[beat];
    }
    if (!hideMainUi) {
      this.probeLoginLogoAlpha();
    }
    if (beat === 0) {
      this.sceneRenderer.stop();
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
      this.sceneRenderer.start();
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
      sfx.unlock();
      bgm.unlock();
      if (this.sceneRenderer.isIntroPlaying()) {
        this.sceneRenderer.skipIntro(false);
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("pixtel:ui-sfx", { detail: { kind: "confirm" } }));
      }
      void this.handlePlayClicked();
    });

    bgm.onChange(() => {
      this.syncAudioButton();
    });

    const onInpKeydown = (ev: KeyboardEvent) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        sfx.unlock();
        bgm.unlock();
        void this.handlePlayClicked();
      } else {
        this.inlineErrorEl?.classList.add("hidden");
      }
    };
    this.accountInput?.addEventListener("keydown", onInpKeydown);
    this.passwordInput?.addEventListener("keydown", onInpKeydown);

    this.coopCodeBtn?.addEventListener("click", () => {
      sfx.unlock();
      bgm.unlock();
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
      this.deps.onOpenAuth({ mode: "register" });
    });

    this.forgotBtn?.addEventListener("click", () => {
      sfx.unlock();
      sfx.playModalOpen();
      const session = this.deps.sessionStore.getSession();
      const prefillIdentifier =
        session?.email?.trim() ||
        (session?.kind === "user" ? session.username.trim() : "") ||
        this.accountInput?.value.trim() ||
        "";
      this.deps.onOpenAuth({
        mode: "forgot",
        ...(prefillIdentifier ? { prefillIdentifier } : {}),
      });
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
      this.servers[0] ??
      getDefaultServers()[0] ?? {
        id: "local_offline",
        name: VI.login.defaultServerName,
        kind: "local",
        status: "available",
      }
    );
  }

  onExternalServerSwitch(server: ServerInfo): void {
    if (!this.servers.some((s) => s.id === server.id)) {
      this.servers = [server, ...this.servers];
    }
  }

  async show(): Promise<void> {
    this.visible = true;
    this.root.classList.remove("hidden");
    this.inlineErrorEl?.classList.add("hidden");
    if (!this.hasPlayedSessionIntro && !prefersReducedMotion()) {
      this.hasPlayedSessionIntro = true;
      this.sceneRenderer.start();
      this.sceneRenderer.playIntro();
    }
    this.startLogoAnimation();
    bgm.setTrack("login");
    bgm.unlock();
    this.syncAudioButton();

    await this.refreshState();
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

  private renderLoginOverlayVfx(dt: number, reduced: boolean): void {
    if (this.sceneRenderer.isIntroPlaying()) return;
    const ctx = this.sceneCanvas.getContext("2d");
    if (!ctx) return;
    const rect = this.sceneCanvas.getBoundingClientRect?.();
    const mobileBg = isMobileLoginViewport();
    const targetW =
      mobileBg && rect && rect.height > rect.width
        ? 240
        : LOGIN_CANVAS_W;
    const targetH =
      mobileBg && rect && rect.width > 0 && rect.height > 0
        ? Math.max(160, Math.round((targetW * rect.height) / rect.width))
        : LOGIN_CANVAS_H;

    if (this.sceneCanvas.width !== targetW || this.sceneCanvas.height !== targetH) {
      this.sceneCanvas.width = targetW;
      this.sceneCanvas.height = targetH;
    }
    const w = this.sceneCanvas.width;
    const h = this.sceneCanvas.height;
    ctx.imageSmoothingEnabled = false;

    if (!this.loginBgReady || mobileBg) {
      paintLoginResponsiveScene(this.sceneCanvas, this.logoAnimT, reduced);
    } else {
      ctx.clearRect(0, 0, w, h);
    }

    // 1. Chromatic breathing shimmer across the 7-color Color Pillar (x=69.8%..88.2%, y=1%..66.4%)
    const pStart = mapLoginNormToCanvas(0.698, 0.01, this.sceneCanvas);
    const pEnd = mapLoginNormToCanvas(0.882, 0.664, this.sceneCanvas);
    const pillarW = Math.max(24, pEnd.x - pStart.x);
    const pillarH = Math.max(60, pEnd.y - pStart.y);
    const bandW = pillarW / RAINBOW_BANDS.length;

    ctx.save();
    for (let i = 0; i < RAINBOW_BANDS.length; i++) {
      const wave = reduced ? 0.45 : 0.4 + 0.4 * Math.sin(this.logoAnimT * 2.5 - i * 0.72);
      const bx = Math.round(pStart.x + i * bandW);
      const bw = Math.max(2, Math.round(bandW * 0.45));
      ctx.globalAlpha = 0.07 + wave * 0.14;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(bx + Math.round(bandW * 0.28), Math.round(pStart.y), bw, Math.round(pillarH));

      if (!reduced) {
        const pulseY =
          pStart.y + (((pillarH - 28 - ((this.logoAnimT * 36 + i * 24) % Math.max(40, pillarH))) % Math.max(40, pillarH) + Math.max(40, pillarH)) % Math.max(40, pillarH));
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = i % 2 === 0 ? "#ffffff" : RAINBOW_BANDS[i];
        ctx.fillRect(bx + 1, Math.round(pulseY), Math.max(2, Math.round(bandW - 2)), 14);
      }
    }

    // Crater radiant impact flicker
    const impact = mapLoginNormToCanvas(0.79, 0.65, this.sceneCanvas);
    const glowBreath = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(this.logoAnimT * 3.2);
    ctx.globalAlpha = 0.12 + glowBreath * 0.14;
    ctx.fillStyle = "#fff7c4";
    ctx.fillRect(
      Math.round(impact.x - pillarW * 0.45),
      Math.round(impact.y - 8),
      Math.round(pillarW * 0.9),
      14
    );

    // 2. Slow-rising multicolor pixel dust motes
    for (let i = 0; i < this.dustPool.length; i++) {
      const m = this.dustPool[i];
      if (!reduced) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < 0.02) {
          m.y = i < 34 ? 0.68 : 0.92;
          m.x = i < 34 ? 0.67 + ((i * 19 + Math.floor(this.logoAnimT * 10)) % 25) * 0.01 : 0.06 + ((i * 37) % 88) * 0.01;
        }
        if (m.x < 0.02) m.x = 0.96;
        if (m.x > 0.98) m.x = 0.04;
      }
      const pos = mapLoginNormToCanvas(m.x, m.y, this.sceneCanvas);
      const twinkle = reduced ? 0.6 : 0.45 + 0.55 * Math.sin(this.logoAnimT * 3.8 + m.phase);
      if (twinkle <= 0.12) continue;
      ctx.globalAlpha = m.alpha * twinkle;
      ctx.fillStyle = m.color;
      ctx.fillRect(Math.round(pos.x), Math.round(pos.y), m.size, m.size);
    }

    // 3. Subtle pixel prism shimmer over baked logo when login_bg.png includes PIXTEL title
    if (!mobileBg && this.loginBgReady && !this.loginLogoHasAlpha && !reduced) {
      const sweepPhase = (this.logoAnimT * 0.35) % 1;
      if (sweepPhase < 0.42) {
        const t = sweepPhase / 0.42;
        const lx = mapLoginNormToCanvas(0.30 + t * 0.38, 0.14, this.sceneCanvas);
        const lyEnd = mapLoginNormToCanvas(0.30 + t * 0.38, 0.30, this.sceneCanvas);
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = "#fff7c8";
        ctx.fillRect(Math.round(lx.x), Math.round(lx.y), 6, Math.max(12, Math.round(lyEnd.y - lx.y)));
      }
    }
    ctx.restore();
  }

  private renderLoginLogo(reduced: boolean): void {
    const floatOffset = reduced ? 0 : Math.round(Math.sin(this.logoAnimT * 2.2) * 2);
    if (this.loginLogoHasAlpha && this.loginLogoReady && this.loginLogoProbe) {
      this.logoCtx.clearRect(0, 0, this.logoCanvas.width, this.logoCanvas.height);
      this.logoCtx.imageSmoothingEnabled = false;
      this.logoCtx.drawImage(this.loginLogoProbe, 0, 0, this.logoCanvas.width, this.logoCanvas.height);
      this.logoCanvas.style.transform = `translateY(${floatOffset}px)`;
      return;
    }
    renderLoginPixtelLogo(this.logoCanvas, this.logoCtx, this.logoAnimT, reduced);
    this.logoCanvas.style.transform = `translateY(${floatOffset}px)`;
  }

  private startLogoAnimation(): void {
    if (this.logoAnimRaf) return;
    this.logoLastNow = performance.now();
    const reduced = prefersReducedMotion();
    const initBeat = this.sceneRenderer.getIntroBeat();
    if (initBeat === 0 || initBeat === 4) {
      this.renderLoginOverlayVfx(0.016, reduced);
      this.renderLoginLogo(reduced);
    }
    const tick = (now: number) => {
      if (!this.visible) {
        this.logoAnimRaf = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.logoLastNow) / 1000));
      this.logoLastNow = now;
      if (typeof document === "undefined" || !document.hidden) {
        this.logoAnimT += dt;
        const beat = this.sceneRenderer.getIntroBeat();
        if (beat === 0 || beat === 4) {
          const rm = prefersReducedMotion();
          this.renderLoginOverlayVfx(dt, rm);
          this.renderLoginLogo(rm);
        }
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
    const session = this.deps.sessionStore.getSession();
    const effectiveState: "none" | "valid" | "expired" =
      sessionState === "valid" && session ? "valid" : sessionState === "valid" ? "none" : sessionState;
    const vis = resolveLoginCardVisibility(effectiveState);

    this.root.classList.toggle("is-authenticated", vis.isLoggedIn);
    this.accountInput?.classList.toggle("hidden", !vis.showCredentialInputs);
    this.passwordInput?.classList.toggle("hidden", !vis.showCredentialInputs);
    this.registerBtn?.classList.toggle("hidden", !vis.showRegisterButton);
    this.forgotBtn?.classList.toggle("hidden", !vis.showForgotButton);
    this.switchBtn.classList.toggle("hidden", !decision.showSwitchAccount);

    if (!this.busy) {
      this.playBtn.textContent = vis.isLoggedIn ? VI.login.playNow.toUpperCase() : "ĐĂNG NHẬP";
    }
    const statusLabel =
      server.kind === "local"
        ? "Cục bộ"
        : server.status === "offline" || server.status === "maintenance"
          ? "Bảo trì"
          : "Trực tuyến";
    this.versionEl.textContent = `${VI.login.versionPrefix} v${APP_VERSION}`;
    if (this.versionMirrorEl) {
      this.versionMirrorEl.textContent = `${VI.login.versionPrefix} v${APP_VERSION} · ${statusLabel}`;
    }

    if (vis.showAccountBanner && session) {
      this.inlineErrorEl?.classList.add("hidden");
      const isLocal =
        session.kind === "guest" || server.kind === "local" || session.token.startsWith("loc_");
      const kicker =
        session.kind === "guest"
          ? VI.login.accountBannerGuestLabel
          : `${VI.login.accountBannerLabel} · ${isLocal ? VI.login.accountLocalTag : VI.login.accountCloudTag}`;
      const subText =
        session.email && session.email.toLowerCase() !== session.username.toLowerCase()
          ? session.email
          : isLocal && session.kind === "user"
            ? "Đổi sang Aethel-1 để đồng bộ nhiều trình duyệt"
            : "";
      this.accountPillEl.classList.remove("hidden");
      this.accountPillEl.classList.toggle("is-local", isLocal);
      this.accountPillEl.innerHTML =
        `<span class="ob-acc-kicker">${escapeHtml(kicker)}</span>` +
        `<strong class="ob-acc-name">${escapeHtml(session.username)}</strong>` +
        (subText ? `<span class="ob-acc-sub">${escapeHtml(subText)}</span>` : "");
    } else {
      this.accountPillEl.classList.add("hidden");
      this.accountPillEl.classList.remove("is-local");
      this.accountPillEl.innerHTML = "";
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
        spawnGoldBurst(this.playBtn, 16);
        this.deps.onEnterCreateCharacter();
      } else {
        sfx.playUiConfirm();
        spawnGoldBurst(this.playBtn, 16);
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
    if (loading) {
      this.playBtn.textContent = VI.login.playLoading;
    } else {
      const valid = this.deps.sessionStore.getSessionStatus() === "valid";
      this.playBtn.textContent = valid ? VI.login.playNow.toUpperCase() : "ĐĂNG NHẬP";
    }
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
        this.deps.sessionStore.setSelectedServerId(s.id, { explicit: true });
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
      this.deps.onOpenAuth({ mode: "login" });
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
