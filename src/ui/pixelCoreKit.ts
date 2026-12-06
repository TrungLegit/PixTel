/**
 * PIXTEL v4.3 — Adaptive Device Mode, 16-Bit UI Audio Hooks & Gold Particle Burst Pool
 * Exports:
 *   initPixelUiCore(), isMobileTouchMode(), getInputMode(),
 *   getViewportTier(), spawnGoldBurst(anchor, count?), triggerUiSfx(kind)
 */

import { sfx } from "../audio/chiptuneSynth";

export type InputMode = "desktop-mouse" | "mobile-touch";

export type ViewportTier =
  | "ultrawide"
  | "desktop"
  | "laptop"
  | "mobile-landscape"
  | "mobile-portrait";

export type UiSfxKind =
  | "hover"
  | "click"
  | "confirm"
  | "modal_open"
  | "modal_close"
  | "equip"
  | "equip_armor"
  | "equip_accessory"
  | "error"
  | "quest_complete"
  | "waypoint"
  | "inspect";

interface GoldParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

const GOLD_PALETTE = ["#fff7b8", "#ffe066", "#f4ce64", "#ffbe3b", "#e68e1e"] as const;
const MAX_GOLD_PARTICLES = 128;

const particlePool: GoldParticle[] = Array.from({ length: MAX_GOLD_PARTICLES }, () => ({
  active: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  size: 4,
  life: 0,
  maxLife: 0.45,
  color: GOLD_PALETTE[0],
}));

let fxCanvas: HTMLCanvasElement | null = null;
let fxCtx: CanvasRenderingContext2D | null = null;
let fxRafId = 0;
let fxLastTs = 0;
let activeCount = 0;

let initialized = false;
let cleanupFn: (() => void) | null = null;

function isReducedMotionPreferred(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Computes current InputMode from coarse pointer, mobile body class, or touch viewport. */
export function detectInputMode(): InputMode {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return "desktop-mouse";
  }
  if (document.body?.classList.contains("is-mobile-touch")) {
    return "mobile-touch";
  }
  const hasCoarse = Boolean(window.matchMedia?.("(pointer: coarse)").matches);
  if (hasCoarse) {
    return "mobile-touch";
  }
  const hasTouch =
    (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0) ||
    "ontouchstart" in window;
  if (hasTouch && (window.innerWidth <= 960 || window.innerHeight <= 540)) {
    return "mobile-touch";
  }
  return "desktop-mouse";
}

/** Returns current active InputMode ("desktop-mouse" or "mobile-touch"). */
export function getInputMode(): InputMode {
  if (typeof document === "undefined") return "desktop-mouse";
  const ds = document.documentElement.dataset.inputMode;
  if (ds === "mobile-touch" || ds === "desktop-mouse") {
    return ds;
  }
  return detectInputMode();
}

/** Convenience helper checking whether mobile touch UX is active. */
export function isMobileTouchMode(): boolean {
  return getInputMode() === "mobile-touch";
}

/** Returns responsive viewport tier label matching device geometry. */
export function getViewportTier(): ViewportTier {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w <= 960 || h <= 540) {
    return h > w ? "mobile-portrait" : "mobile-landscape";
  }
  if (w > 1920) return "ultrawide";
  if (w >= 1366) return "desktop";
  return "laptop";
}

/** Syncs `data-input-mode` and `data-viewport-tier` on `<html>` + keybind visibility. */
function syncDeviceState(): void {
  if (typeof document === "undefined") return;
  const mode = detectInputMode();
  const tier = getViewportTier();
  const root = document.documentElement;
  if (root.dataset.inputMode !== mode) {
    root.dataset.inputMode = mode;
  }
  if (root.dataset.viewportTier !== tier) {
    root.dataset.viewportTier = tier;
  }
  root.classList.toggle("is-touch-ui", mode === "mobile-touch");
}

/** Dispatches a 16-bit UI sound effect through the hybrid ChiptuneSynth engine. */
export function triggerUiSfx(kind: UiSfxKind | string): void {
  try {
    switch (kind) {
      case "hover":
        sfx.playUiHover();
        break;
      case "click":
        sfx.playUiClick();
        break;
      case "confirm":
        sfx.playUiConfirm();
        break;
      case "modal_open":
        sfx.playModalOpen();
        break;
      case "modal_close":
        sfx.playModalClose();
        break;
      case "equip":
        sfx.playEquipWeapon();
        break;
      case "equip_armor":
        sfx.playEquipArmor();
        break;
      case "equip_accessory":
        sfx.playEquipAccessory();
        break;
      case "error":
        sfx.playUiError();
        break;
      case "quest_complete":
        sfx.playQuestComplete();
        break;
      case "waypoint":
        sfx.playWaypoint();
        break;
      case "inspect":
        sfx.playItemInspect();
        break;
      default:
        sfx.playUiClick();
        break;
    }
  } catch {
    // Safe fallback in headless/non-audio environments
  }
}

function ensureFxCanvas(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined" || typeof window === "undefined") return null;
  if (!fxCanvas || !document.body.contains(fxCanvas)) {
    const existing = document.getElementById("pixtel-ui-fx-canvas") as HTMLCanvasElement | null;
    fxCanvas = existing ?? document.createElement("canvas");
    fxCanvas.id = "pixtel-ui-fx-canvas";
    fxCanvas.setAttribute("aria-hidden", "true");
    if (!fxCanvas.parentElement && document.body) {
      document.body.appendChild(fxCanvas);
    }
    fxCtx = fxCanvas.getContext("2d");
  }
  const targetW = Math.max(1, Math.floor(window.innerWidth));
  const targetH = Math.max(1, Math.floor(window.innerHeight));
  if (fxCanvas.width !== targetW || fxCanvas.height !== targetH) {
    fxCanvas.width = targetW;
    fxCanvas.height = targetH;
  }
  if (fxCtx) fxCtx.imageSmoothingEnabled = false;
  return fxCtx;
}

function tickGoldBurst(ts: number): void {
  const ctx = ensureFxCanvas();
  if (!ctx || !fxCanvas) {
    fxRafId = 0;
    return;
  }
  const dt = fxLastTs > 0 ? Math.min(0.05, Math.max(0.008, (ts - fxLastTs) / 1000)) : 0.016;
  fxLastTs = ts;

  ctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);

  let alive = 0;
  for (let i = 0; i < MAX_GOLD_PARTICLES; i++) {
    const p = particlePool[i];
    if (!p.active) continue;
    p.life += dt;
    if (p.life >= p.maxLife) {
      p.active = false;
      continue;
    }
    alive++;
    p.vy += 260 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const t = p.life / p.maxLife;
    const stepAlpha = t < 0.55 ? 1 : t < 0.8 ? 0.65 : 0.35;
    const sz = t > 0.7 ? Math.max(2, p.size - 1) : p.size;
    ctx.globalAlpha = stepAlpha;
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x - sz * 0.5), Math.round(p.y - sz * 0.5), sz, sz);
  }
  ctx.globalAlpha = 1;
  activeCount = alive;

  if (alive > 0) {
    fxRafId = window.requestAnimationFrame(tickGoldBurst);
  } else {
    fxRafId = 0;
    fxLastTs = 0;
    ctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  }
}

/**
 * Spawns a crisp 16-bit square gold pixel particle burst at an element or viewport coordinate.
 * Uses a zero-allocation pool and auto-pauses RAF when idle.
 */
export function spawnGoldBurst(
  anchor?: Element | { x: number; y: number } | null,
  count = 16
): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (isReducedMotionPreferred()) return;
  if (!ensureFxCanvas()) return;

  let originX = window.innerWidth * 0.5;
  let originY = window.innerHeight * 0.5;
  if (anchor && "getBoundingClientRect" in anchor) {
    const rect = anchor.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      originX = rect.left + rect.width * 0.5;
      originY = rect.top + rect.height * 0.5;
    }
  } else if (anchor && typeof anchor === "object" && "x" in anchor && "y" in anchor) {
    if (Number.isFinite(anchor.x) && Number.isFinite(anchor.y)) {
      originX = anchor.x;
      originY = anchor.y;
    }
  }

  const spawnN = Math.max(1, Math.min(36, Math.round(count)));
  let spawned = 0;
  for (let i = 0; i < MAX_GOLD_PARTICLES && spawned < spawnN; i++) {
    const p = particlePool[i];
    if (p.active) continue;
    const angle = (Math.PI * 2 * spawned) / spawnN + (Math.random() - 0.5) * 0.45;
    const speed = 55 + Math.random() * 145;
    p.active = true;
    p.x = originX + (Math.random() - 0.5) * 12;
    p.y = originY + (Math.random() - 0.5) * 10;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - 65;
    p.size = Math.random() > 0.45 ? 4 : 3;
    p.life = 0;
    p.maxLife = 0.34 + Math.random() * 0.24;
    p.color = GOLD_PALETTE[(spawned + Math.floor(Math.random() * GOLD_PALETTE.length)) % GOLD_PALETTE.length];
    spawned++;
    activeCount++;
  }

  if (activeCount > 0 && fxRafId === 0) {
    fxLastTs = 0;
    fxRafId = window.requestAnimationFrame(tickGoldBurst);
  }
}

const UI_ASSET_CSS_VARS: ReadonlyArray<readonly [string, string]> = [
  ["--ui-frame-outer-bronze", "frame_outer_bronze.png"],
  ["--ui-frame-bronze-9slice", "frame_bronze_9slice.png"],
  ["--ui-frame-wood-9slice", "frame_wood_9slice.png"],
  ["--ui-frame-hud-outer", "frame_hud_outer.png"],
  ["--ui-frame-card-filigree", "frame_card_filigree.png"],
  ["--ui-panel-navy", "panel_navy_bg.png"],
  ["--ui-btn-gold", "btn_gold.png"],
  ["--ui-btn-dark", "btn_dark.png"],
  ["--ui-btn-crimson", "btn_crimson.png"],
  ["--ui-btn-blue-travel", "btn_blue_travel.png"],
  ["--ui-input-well", "input_well.png"],
  ["--ui-slot-well", "slot_well.png"],
  ["--ui-slot-well-gold", "slot_well_gold.png"],
  ["--ui-tooltip-frame", "tooltip_frame.png"],
  ["--ui-tab-active", "tab_active.png"],
  ["--ui-tab-inactive", "tab_inactive.png"],
  ["--ui-bar-hp", "bar_hp.png"],
  ["--ui-bar-stamina", "bar_stamina.png"],
  ["--ui-bar-xp", "bar_xp.png"],
  ["--ui-login-bg", "login_bg.png"],
  ["--ui-login-logo", "login_logo.png"],
  ["--ui-loading-bg", "loading_bg.png"],
  ["--ui-loading-zone-pill", "loading_zone_pill.png"],
  ["--ui-class-select-bg", "class_select_bg.png"],
  ["--ui-card-prism-knight", "card_prism_knight.png"],
  ["--ui-card-chroma-mage", "card_chroma_mage.png"],
  ["--ui-card-bit-rogue", "card_bit_rogue.png"],
  ["--ui-card-pixel-tinker", "card_pixel_tinker.png"],
  ["--ui-card-chroma-ranger", "card_chroma_ranger.png"],
  ["--ui-skill-pedestal-passive", "skill_pedestal_passive.png"],
  ["--ui-skill-cs-1", "skill_cs_1.png"],
  ["--ui-skill-cs-2", "skill_cs_2.png"],
  ["--ui-skill-cs-3", "skill_cs_3.png"],
  ["--ui-skill-cs-4", "skill_cs_4.png"],
  ["--ui-hud-hero-plate", "hud_hero_plate.png"],
  ["--ui-hud-hero-portrait", "hud_hero_portrait.png"],
  ["--ui-hud-ico-heart", "hud_ico_heart.png"],
  ["--ui-hud-ico-mana", "hud_ico_mana.png"],
  ["--ui-hud-ico-xp", "hud_ico_xp.png"],
  ["--ui-hud-ally-1", "hud_ally_1.png"],
  ["--ui-hud-ally-2", "hud_ally_2.png"],
  ["--ui-hud-ally-3", "hud_ally_3.png"],
  ["--ui-hud-zone-ribbon", "hud_zone_ribbon.png"],
  ["--ui-hud-minimap-ring", "hud_minimap_ring.png"],
  ["--ui-hud-quest-box", "hud_quest_box.png"],
  ["--ui-hud-buff-1", "hud_buff_1.png"],
  ["--ui-hud-buff-2", "hud_buff_2.png"],
  ["--ui-hud-buff-3", "hud_buff_3.png"],
  ["--ui-hud-buff-4", "hud_buff_4.png"],
  ["--ui-hud-buff-5", "hud_buff_5.png"],
  ["--ui-hud-buff-empty", "hud_buff_empty.png"],
  ["--ui-hud-skill-1", "hud_skill_1.png"],
  ["--ui-hud-skill-2", "hud_skill_2.png"],
  ["--ui-hud-skill-3", "hud_skill_3.png"],
  ["--ui-hud-skill-4", "hud_skill_4.png"],
  ["--ui-hud-skill-5", "hud_skill_5.png"],
  ["--ui-hud-skill-6", "hud_skill_6.png"],
  ["--ui-hud-auto-btn", "hud_auto_btn.png"],
  ["--ui-hud-chat-gear-btn", "hud_chat_gear_btn.png"],
  ["--ui-inventory-panel-bg", "inventory_panel_bg.png"],
  ["--ui-equip-helm", "equip_helm.png"],
  ["--ui-equip-armor", "equip_armor.png"],
  ["--ui-equip-weapon", "equip_weapon.png"],
  ["--ui-equip-boots", "equip_boots.png"],
  ["--ui-equip-earring", "equip_earring.png"],
  ["--ui-equip-neck", "equip_neck.png"],
  ["--ui-equip-ring", "equip_ring.png"],
  ["--ui-equip-offhand", "equip_offhand.png"],
  ["--ui-dialogue-panel-bg", "dialogue_panel_bg.png"],
  ["--ui-dialogue-elian-halo-bg", "dialogue_elian_halo_bg.png"],
  ["--ui-npc-elian-portrait", "npc_elian_portrait.png"],
  ["--ui-parchment-scroll", "parchment_scroll.png"],
  ["--ui-reward-exp", "reward_exp.png"],
  ["--ui-reward-gold", "reward_gold.png"],
  ["--ui-reward-sword", "reward_sword.png"],
  ["--ui-world-map-bg", "world_map_bg.png"],
  ["--ui-wmap-full-frame", "wmap_full_frame.png"],
  ["--ui-wmap-parchment-clean", "wmap_parchment_clean.png"],
  ["--ui-wmap-sidebar-panel", "wmap_sidebar_panel.png"],
];

/** Initializes PixTel v4.3 core UI infrastructure (adaptive device detection, SFX hooks, modal pop). */
export function initPixelUiCore(): () => void {
  if (initialized && cleanupFn) return cleanupFn;
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }
  initialized = true;
  const baseHref = document.baseURI || window.location.href;
  for (const [cssVar, file] of UI_ASSET_CSS_VARS) {
    try {
      const resolvedUrl = new URL(`ui/${file}`, baseHref).toString();
      document.documentElement.style.setProperty(cssVar, `url("${resolvedUrl}")`);
    } catch {
      document.documentElement.style.setProperty(cssVar, `url("./ui/${file}")`);
    }
  }
  syncDeviceState();

  const onResize = () => syncDeviceState();
  const onTouchSeen = () => syncDeviceState();
  const coarseMq = window.matchMedia?.("(pointer: coarse)");
  const onMqChange = () => syncDeviceState();

  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("orientationchange", onResize, { passive: true });
  window.addEventListener("touchstart", onTouchSeen, { passive: true });
  coarseMq?.addEventListener?.("change", onMqChange);

  const onUiSfxEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<{ kind?: string } | string>).detail;
    const kind = typeof detail === "string" ? detail : detail?.kind;
    if (kind) triggerUiSfx(kind);
  };
  const onGoldBurstEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<{ anchor?: Element | { x: number; y: number }; count?: number }>).detail;
    spawnGoldBurst(detail?.anchor ?? null, detail?.count ?? 16);
  };
  window.addEventListener("pixtel:ui-sfx", onUiSfxEvent);
  window.addEventListener("pixtel:gold-burst", onGoldBurstEvent);

  const interactiveSelector =
    "button, .px-btn, .pixel-btn, .hud-mini-btn, .dlg-folder-tab, .dlg-ledger-row, .ob-class-card, .wmap-region-btn, .skill-slot, .bag-cell";

  let lastHoverEl: EventTarget | null = null;
  const onPointerOver = (ev: PointerEvent) => {
    if (ev.pointerType === "touch" || isMobileTouchMode()) return;
    const target = (ev.target as Element | null)?.closest?.(interactiveSelector);
    if (!target || target === lastHoverEl) return;
    if ((target as HTMLButtonElement).disabled || target.classList.contains("disabled")) return;
    lastHoverEl = target;
    triggerUiSfx("hover");
  };

  const onPointerDown = (ev: PointerEvent) => {
    const target = (ev.target as Element | null)?.closest?.(interactiveSelector);
    if (!target) return;
    try {
      sfx.unlock();
    } catch {
      // ignore
    }
    if ((target as HTMLButtonElement).disabled || target.classList.contains("disabled")) {
      triggerUiSfx("error");
      return;
    }
    if (target.matches(".mockup-gold-btn, .cta-start")) {
      triggerUiSfx("confirm");
    } else {
      triggerUiSfx("click");
    }
  };

  document.addEventListener("pointerover", onPointerOver, { passive: true });
  document.addEventListener("pointerdown", onPointerDown, { passive: true });

  // Sync body.is-mobile-touch mutations and modal open/close audio cues
  const modalVisibleState = new WeakMap<Element, boolean>();
  document.querySelectorAll(".modal-backdrop, .ob-modal-backdrop").forEach((el) => {
    modalVisibleState.set(el, !el.classList.contains("hidden"));
  });

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type !== "attributes" || m.attributeName !== "class") continue;
      const el = m.target as HTMLElement;
      if (el === document.body) {
        syncDeviceState();
        continue;
      }
      if (el.classList.contains("modal-backdrop") || el.classList.contains("ob-modal-backdrop")) {
        const wasOpen = modalVisibleState.get(el) ?? false;
        const isOpen = !el.classList.contains("hidden");
        if (wasOpen !== isOpen) {
          modalVisibleState.set(el, isOpen);
          triggerUiSfx(isOpen ? "modal_open" : "modal_close");
        }
      }
    }
  });

  if (document.body) {
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["class"],
      subtree: true,
    });
  }

  document.documentElement.dataset.pixtelCoreReady = "1";
  (window as unknown as { __pixtelCore?: Record<string, unknown> }).__pixtelCore = {
    getInputMode,
    getViewportTier,
    isMobileTouchMode,
    spawnGoldBurst,
    triggerUiSfx,
  };

  cleanupFn = () => {
    initialized = false;
    cleanupFn = null;
    observer.disconnect();
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
    window.removeEventListener("touchstart", onTouchSeen);
    coarseMq?.removeEventListener?.("change", onMqChange);
    window.removeEventListener("pixtel:ui-sfx", onUiSfxEvent);
    window.removeEventListener("pixtel:gold-burst", onGoldBurstEvent);
    document.removeEventListener("pointerover", onPointerOver);
    document.removeEventListener("pointerdown", onPointerDown);
    if (fxRafId) {
      window.cancelAnimationFrame(fxRafId);
      fxRafId = 0;
    }
  };
  return cleanupFn;
}
