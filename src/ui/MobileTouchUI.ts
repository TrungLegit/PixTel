import { sfx } from "../audio/chiptuneSynth";
import { bgm } from "../audio/bgmSequencer";
import { computeEffectiveResourceCost, getClassDef } from "../data/classes";
import { getWeaponSkillForItem } from "../data/weaponSkills";
import type { PixTelOpenWorldGame } from "../game";
import { renderPixelIcon } from "./pixelUiKit";

/**
 * Phase 1 + v4.4.5 Adaptive Mobile Twin-Stick Touch Controls & Ergonomic Landscape/Portrait UX:
 * - Auto-activates on smartphones/tablets (`pointer: coarse` or `maxTouchPoints > 0`) and syncs `data-input-mode`.
 * - Multi-touch Left Virtual Analog Joystick + clean non-overlapping pill row (Auto-Aim, Chroma Ranger Reload).
 * - Multi-touch Right Thumb Arc/Grid using crisp 12x12 pixel SVG icons (sword, boots, spark, flame, potion, hand) with >=44x44px targets & cooldown sweeps.
 */
export class MobileTouchUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private joyZone: HTMLElement;
  private joyBase: HTMLElement;
  private joyKnob: HTMLElement;
  private sprintBtn: HTMLButtonElement;
  private atkBtn: HTMLElement;
  private atkSubEl: HTMLElement;
  private dashBtn: HTMLElement;
  private dashSubEl: HTMLElement;
  private skillBtn: HTMLElement;
  private skillSubEl: HTMLElement;
  private ultBtn: HTMLElement;
  private ultSubEl: HTMLElement;
  private interactBtn: HTMLElement;
  private interactSubEl: HTMLElement | null;
  private pttBtn: HTMLButtonElement | null;
  private potionBtn: HTMLElement | null;
  private potionSubEl: HTMLElement | null;
  private rotateBanner: HTMLElement;
  private autoAimBtn: HTMLButtonElement | null;
  private reloadBtn: HTMLButtonElement | null;

  private joyTouchId: number | null = null;
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private readonly joyMaxR = 38;
  private sprintLocked = false;
  private rotateBannerDismissed = false;
  private manualTouchDisabled = false;

  private atkTouchId: number | null = null;
  private atkOriginX = 0;
  private atkOriginY = 0;
  private skillTouchId: number | null = null;
  private skillOriginX = 0;
  private skillOriginY = 0;
  private skillDragging = false;
  private wasVisible = false;
  private prevDashCd = false;
  private prevSkillCd = false;
  private prevUltReady = false;
  private prevAutoAim: boolean | null = null;
  private prevPttIconKey = "";
  private prevShowRotate: boolean | null = null;
  private prevRootShown: boolean | null = null;
  private prevAtkJust: boolean | null = null;
  private prevAtkSubText: string | null = null;
  private prevShowReload: boolean | null = null;
  private prevPttVisible: boolean | null = null;
  private prevPttStateSig = "";
  private prevDashDeg: string | null = null;
  private prevDashSubText: string | null = null;
  private prevDashOnCdClass: boolean | null = null;
  private prevDashLowResClass: boolean | null = null;
  private prevSkillDeg: string | null = null;
  private prevSkillSubText: string | null = null;
  private prevSkillRecastClass: boolean | null = null;
  private prevSkillOnCdClass: boolean | null = null;
  private prevSkillLowResClass: boolean | null = null;
  private prevUltDeg: string | null = null;
  private prevUltSubText: string | null = null;
  private prevUltReadyClass: boolean | null = null;
  private prevPotSubText: string | null = null;
  private prevPotOnCd: boolean | null = null;
  private prevPotEmpty: boolean | null = null;
  private prevInteractActive: boolean | null = null;
  private prevInteractSub: string | null = null;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("mobile-touch-layer")!;
    this.joyZone = document.getElementById("touch-joy-zone")!;
    this.joyBase = document.getElementById("touch-joy-base")!;
    this.joyKnob = document.getElementById("touch-joy-knob")!;
    this.sprintBtn = document.getElementById("touch-btn-sprint") as HTMLButtonElement;
    this.autoAimBtn = document.getElementById("touch-btn-autoaim") as HTMLButtonElement | null;
    this.reloadBtn = document.getElementById("touch-btn-reload") as HTMLButtonElement | null;
    this.atkBtn = document.getElementById("touch-btn-atk")!;
    this.atkSubEl = document.getElementById("touch-atk-sub")!;
    this.dashBtn = document.getElementById("touch-btn-dash")!;
    this.dashSubEl = document.getElementById("touch-dash-sub")!;
    this.skillBtn = document.getElementById("touch-btn-skill")!;
    this.skillSubEl = document.getElementById("touch-skill-sub")!;
    this.ultBtn = document.getElementById("touch-btn-ult")!;
    this.ultSubEl = document.getElementById("touch-ult-sub")!;
    this.interactBtn = document.getElementById("touch-btn-interact")!;
    this.interactSubEl =
      document.getElementById("touch-interact-sub") ?? this.interactBtn.querySelector(".touch-btn-sub");
    this.pttBtn = document.getElementById("touch-btn-ptt") as HTMLButtonElement | null;
    this.potionBtn = document.getElementById("touch-btn-potion");
    this.potionSubEl = document.getElementById("touch-potion-sub");
    this.rotateBanner = document.getElementById("mobile-rotate-banner")!;

    this._arrangeErgonomicTouchChrome();

    const isCoarsePointer =
      typeof window !== "undefined" && Boolean(window.matchMedia?.("(pointer: coarse)").matches);
    const hasTouchEvents =
      typeof window !== "undefined" && "ontouchstart" in window;
    const isSmallTouchViewport =
      hasTouchEvents &&
      typeof navigator !== "undefined" &&
      navigator.maxTouchPoints > 0 &&
      typeof window !== "undefined" &&
      (window.innerWidth <= 960 || window.innerHeight <= 540);
    const isTouchCapable = isCoarsePointer || isSmallTouchViewport;

    this.game.mobileMode = isTouchCapable;
    this._syncInputModeAttrs(isTouchCapable);

    this._bindTouchEvents();
    this._syncDynamicViewportHeight();
    this._checkOrientation();
    window.addEventListener("resize", () => {
      this._syncDynamicViewportHeight();
      this._checkOrientation();
    });
    window.addEventListener("orientationchange", () => {
      this._syncDynamicViewportHeight();
      this._checkOrientation();
    });
    window.visualViewport?.addEventListener("resize", () => {
      this._syncDynamicViewportHeight();
      this._checkOrientation();
    });
  }

  private _syncDynamicViewportHeight() {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const h = Math.round(window.visualViewport?.height || window.innerHeight || 0);
    const w = Math.round(window.visualViewport?.width || window.innerWidth || 0);
    if (h > 0) {
      document.documentElement.style.setProperty("--app-dvh", `${h}px`);
    }
    if (w > 0) {
      document.documentElement.style.setProperty("--app-dvw", `${w}px`);
    }
  }

  private _syncInputModeAttrs(active: boolean) {
    if (typeof document === "undefined") return;
    document.body.classList.toggle("is-mobile-touch", active);
    document.documentElement.dataset.inputMode = active ? "mobile-touch" : "desktop-mouse";
    document.documentElement.classList.toggle("is-touch-ui", active);
  }

  private _arrangeErgonomicTouchChrome() {
    // Group Sprint / Auto-Aim / Reload pills cleanly: normal joystick walking costs 0 resource; Sprint is an explicit toggle
    if (this.sprintBtn) {
      this.sprintBtn.classList.remove("hidden");
      this.sprintBtn.title = "Bật/Tắt Chạy Nhanh (Đi bộ = 0 năng lượng)";
      this.sprintBtn.innerHTML = `${renderPixelIcon("boots", 13)}<span>CHẠY</span>`;
    }
    if (this.joyZone && !document.getElementById("touch-left-pills")) {
      const row = document.createElement("div");
      row.id = "touch-left-pills";
      row.className = "touch-left-pills";
      for (const btn of [this.sprintBtn, this.autoAimBtn, this.reloadBtn]) {
        if (btn) {
          btn.setAttribute("data-touch-target", "");
          row.appendChild(btn);
        }
      }
      this.joyZone.appendChild(row);
    }

    // Replace Unicode emojis & verbose labels with crisp 16-bit pixel SVG icons
    const atkIco = this.atkBtn.querySelector(".touch-atk-ico");
    if (atkIco) atkIco.innerHTML = renderPixelIcon("sword", 22);
    const dashIco = this.dashBtn.querySelector(".touch-btn-ico");
    if (dashIco) dashIco.innerHTML = renderPixelIcon("boots", 18);
    const skillIco = this.skillBtn.querySelector(".touch-btn-ico");
    if (skillIco) skillIco.innerHTML = renderPixelIcon("spark", 18);
    const ultIco = this.ultBtn.querySelector(".touch-btn-ico");
    if (ultIco) ultIco.innerHTML = renderPixelIcon("flame", 18);
    const potIco = this.potionBtn?.querySelector(".touch-btn-ico");
    if (potIco) potIco.innerHTML = renderPixelIcon("potion", 16);
    const intIco = this.interactBtn.querySelector(".touch-btn-ico");
    if (intIco) intIco.innerHTML = renderPixelIcon("hand", 16);
    if (this.interactSubEl) this.interactSubEl.textContent = "MỞ";
    if (this.reloadBtn) {
      this.reloadBtn.innerHTML = `${renderPixelIcon("reload", 13)}<span>NẠP</span>`;
    }
    if (this.autoAimBtn) {
      this.autoAimBtn.innerHTML = `${renderPixelIcon("target", 13)}<span>AUTO</span>`;
    }
    if (this.pttBtn) {
      this.pttBtn.innerHTML = renderPixelIcon("mic", 16);
    }

    for (const el of [this.atkBtn, this.dashBtn, this.skillBtn, this.ultBtn, this.interactBtn, this.potionBtn]) {
      el?.setAttribute("data-touch-target", "");
    }

    // Add dismiss button to rotate banner so portrait players can play cleanly unobstructed
    if (this.rotateBanner && !document.getElementById("btn-rotate-dismiss")) {
      const dismissBtn = document.createElement("button");
      dismissBtn.id = "btn-rotate-dismiss";
      dismissBtn.type = "button";
      dismissBtn.className = "px-btn sm";
      dismissBtn.setAttribute("aria-label", "Đóng gợi ý xoay màn hình");
      dismissBtn.textContent = "✕";
      dismissBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        sfx.playUiClick();
        this.rotateBannerDismissed = true;
        this._checkOrientation();
      });
      this.rotateBanner.appendChild(dismissBtn);
    }
  }

  toggleMobileOverlay() {
    this.game.mobileMode = !this.game.mobileMode;
    this.manualTouchDisabled = !this.game.mobileMode;
    this._syncInputModeAttrs(this.game.mobileMode);
    if (!this.game.mobileMode) {
      document.body.classList.remove("mobile-menu-open", "mobile-stats-expanded");
      this._resetAllTouches();
    }
    this.update();
    this.game.refreshHud();
    this._checkOrientation();
  }

  private _checkOrientation() {
    if (!this.rotateBanner) return;
    const isPortrait = window.innerHeight > window.innerWidth * 1.05;
    if (!isPortrait) this.rotateBannerDismissed = false;
    const showRotate = Boolean(
      this.game.mobileMode &&
        this.game.running &&
        this.game.activeModal === null &&
        isPortrait &&
        !this.rotateBannerDismissed
    );
    if (this.prevShowRotate !== showRotate) {
      this.prevShowRotate = showRotate;
      this.rotateBanner.classList.toggle("hidden", !showRotate);
      document.body.classList.toggle("has-rotate-banner", showRotate);
    }
  }

  private _resetAllTouches() {
    this.joyTouchId = null;
    this.joyPointerId = null;
    this.atkTouchId = null;
    this.skillTouchId = null;
    this.skillDragging = false;
    this.skillBtn.classList.remove("aiming", "cancel-aim");
    this.game.cancelMobileSkillAim();
    this.game.touchMoveX = 0;
    this.game.touchMoveY = 0;
    this.game.touchSprint = false;
    this.joyKnob.style.transform = `translate(0px, 0px)`;
    this.joyBase.classList.remove("active", "sprinting");
    this.atkBtn.classList.remove("pressing", "just-window");
    this.prevAtkJust = false;
    this.game.voiceChat.setPushToTalkHeld(false);
    this.pttBtn?.classList.remove("active", "speaking");
    this.prevPttStateSig = "";
    this.game.mobileEndAttack();
  }

  private _startJoystickAt(clientX: number, clientY: number) {
    const rect = this.joyZone.getBoundingClientRect();
    const halfBase = Math.max(36, Math.round((this.joyBase.offsetWidth || 78) / 2));
    const pad = halfBase + 4;
    this.joyOriginX = Math.max(rect.left + pad, Math.min(Math.max(rect.left + pad, rect.right - pad), clientX));
    this.joyOriginY = Math.max(rect.top + pad, Math.min(Math.max(rect.top + pad, rect.bottom - pad), clientY));

    this.joyBase.style.left = `${Math.round(this.joyOriginX - rect.left - halfBase)}px`;
    this.joyBase.style.top = `${Math.round(this.joyOriginY - rect.top - halfBase)}px`;
    this.joyBase.classList.add("active");
    this._updateJoystick(clientX, clientY);
  }

  private _endJoystick() {
    this.game.touchMoveX = 0;
    this.game.touchMoveY = 0;
    this.game.touchSprint = this.sprintLocked;
    this.joyKnob.style.transform = `translate(0px, 0px)`;
    this.joyBase.classList.remove("active", "sprinting");
  }

  private _bindTouchEvents() {
    // Auto-enable touch mode & unlock WebAudio on first real touch anywhere (unless user explicitly toggled touch off)!
    window.addEventListener(
      "touchstart",
      () => {
        sfx.unlock();
        bgm.unlock();
        if (!this.game.mobileMode && !this.manualTouchDisabled) {
          this.game.mobileMode = true;
          this._syncInputModeAttrs(true);
          this._checkOrientation();
          this.update();
          this.game.refreshHud();
        }
      },
      { passive: true }
    );

    document.getElementById("btn-rotate-fullscreen")?.addEventListener("click", () => {
      sfx.unlock();
      bgm.unlock();
      sfx.playUiClick();
      this.game.toggleFullscreen();
    });

    // Sprint Lock Toggle
    this.sprintBtn.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      sfx.unlock();
      bgm.unlock();
      sfx.playUiClick();
      this.sprintLocked = !this.sprintLocked;
      this.sprintBtn.classList.toggle("on", this.sprintLocked);
      this.game.touchSprint = this.sprintLocked;
    });

    // === LEFT ANALOG VIRTUAL JOYSTICK (MULTI-TOUCH + POINTER/MOUSE PREVIEW FALLBACK) ===
    this.joyZone.addEventListener(
      "touchstart",
      (ev) => {
        if (!this.game.running || this.game.activeModal !== null) return;
        if ((ev.target as HTMLElement | null)?.closest("button")) return;
        ev.preventDefault();
        sfx.unlock();
        bgm.unlock();
        if (this.joyTouchId !== null) return;
        const t = ev.changedTouches[0];
        if (!t) return;
        this.joyPointerId = null;
        this.joyTouchId = t.identifier;
        this._startJoystickAt(t.clientX, t.clientY);
      },
      { passive: false }
    );

    this.joyZone.addEventListener(
      "touchmove",
      (ev) => {
        if (this.joyTouchId === null) return;
        ev.preventDefault();
        for (let i = 0; i < ev.changedTouches.length; i++) {
          const t = ev.changedTouches[i];
          if (t.identifier === this.joyTouchId) {
            this._updateJoystick(t.clientX, t.clientY);
            break;
          }
        }
      },
      { passive: false }
    );

    const endJoy = (ev: TouchEvent) => {
      if (this.joyTouchId === null) return;
      for (let i = 0; i < ev.changedTouches.length; i++) {
        if (ev.changedTouches[i].identifier === this.joyTouchId) {
          this.joyTouchId = null;
          this._endJoystick();
          break;
        }
      }
    };
    this.joyZone.addEventListener("touchend", endJoy);
    this.joyZone.addEventListener("touchcancel", endJoy);

    // Desktop mouse / pen drag support when touch-preview overlay is enabled on PC
    this.joyZone.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType === "touch" || ev.button !== 0) return;
      if (!this.game.running || this.game.activeModal !== null) return;
      if ((ev.target as HTMLElement | null)?.closest("button")) return;
      if (this.joyTouchId !== null || this.joyPointerId !== null) return;
      ev.preventDefault();
      ev.stopPropagation();
      sfx.unlock();
      bgm.unlock();
      this.joyPointerId = ev.pointerId;
      try {
        this.joyZone.setPointerCapture?.(ev.pointerId);
      } catch {
        // Ignore capture errors in synthetic/headless environments
      }
      this._startJoystickAt(ev.clientX, ev.clientY);
    });

    window.addEventListener("pointermove", (ev) => {
      if (this.joyPointerId === null || ev.pointerId !== this.joyPointerId) return;
      this._updateJoystick(ev.clientX, ev.clientY);
    });

    const endJoyPointer = (ev: PointerEvent) => {
      if (this.joyPointerId === null || ev.pointerId !== this.joyPointerId) return;
      try {
        this.joyZone.releasePointerCapture?.(ev.pointerId);
      } catch {
        // Ignore capture errors
      }
      this.joyPointerId = null;
      this._endJoystick();
    };
    window.addEventListener("pointerup", endJoyPointer);
    window.addEventListener("pointercancel", endJoyPointer);
    window.addEventListener("blur", () => {
      if (this.joyPointerId !== null) {
        this.joyPointerId = null;
        this._endJoystick();
      }
    });

    // === RIGHT PRIMARY ATTACK + HOLD CHARGE + DRAG AIM ===
    this.atkBtn.addEventListener(
      "touchstart",
      (ev) => {
        if (!this.game.running || this.game.activeModal !== null) return;
        ev.preventDefault();
        sfx.unlock();
        bgm.unlock();
        if (this.atkTouchId !== null) return;
        const t = ev.changedTouches[0];
        if (!t) return;
        this.atkTouchId = t.identifier;
        const rect = this.atkBtn.getBoundingClientRect();
        this.atkOriginX = rect.left + rect.width / 2;
        this.atkOriginY = rect.top + rect.height / 2;
        this.atkBtn.classList.add("pressing");
        this.game.mobileStartAttack();
      },
      { passive: false }
    );

    this.atkBtn.addEventListener(
      "touchmove",
      (ev) => {
        if (this.atkTouchId === null) return;
        ev.preventDefault();
        for (let i = 0; i < ev.changedTouches.length; i++) {
          const t = ev.changedTouches[i];
          if (t.identifier === this.atkTouchId) {
            const dx = t.clientX - this.atkOriginX;
            const dy = t.clientY - this.atkOriginY;
            if (Math.hypot(dx, dy) > 14) {
              this.game.mobileUpdateAttackAim(Math.atan2(dy, dx));
            }
            break;
          }
        }
      },
      { passive: false }
    );

    const endAtk = (ev: TouchEvent) => {
      if (this.atkTouchId === null) return;
      for (let i = 0; i < ev.changedTouches.length; i++) {
        if (ev.changedTouches[i].identifier === this.atkTouchId) {
          this.atkTouchId = null;
          this.atkBtn.classList.remove("pressing", "just-window");
          this.prevAtkJust = false;
          this.game.mobileEndAttack();
          break;
        }
      }
    };
    this.atkBtn.addEventListener("touchend", endAtk);
    this.atkBtn.addEventListener("touchcancel", endAtk);

    // Also support desktop pointer testing when `📱` is toggled on PC!
    this.atkBtn.addEventListener("mousedown", (ev) => {
      if (ev.button !== 0 || this.atkTouchId !== null) return;
      ev.preventDefault();
      sfx.unlock();
      bgm.unlock();
      this.atkBtn.classList.add("pressing");
      this.game.mobileStartAttack();
    });
    window.addEventListener("mouseup", () => {
      if (this.atkTouchId === null && this.atkBtn.classList.contains("pressing")) {
        this.atkBtn.classList.remove("pressing", "just-window");
        this.prevAtkJust = false;
        this.game.mobileEndAttack();
      }
    });

    // === DASH / SKILL [E] / ULT [Q] / INTERACT [F] ===
    const bindInstantBtn = (el: HTMLElement, fn: () => void) => {
      let lastTouchAt = 0;
      el.addEventListener(
        "touchstart",
        (ev) => {
          ev.preventDefault();
          lastTouchAt = Date.now();
          sfx.unlock();
          bgm.unlock();
          fn();
        },
        { passive: false }
      );
      el.addEventListener("click", (ev) => {
        ev.preventDefault();
        if (Date.now() - lastTouchAt < 500) return;
        sfx.unlock();
        bgm.unlock();
        fn();
      });
    };

    bindInstantBtn(this.dashBtn, () => this.game.mobileDash());

    // === WILD RIFT / LOL DRAG-TO-AIM FOR SKILL [E] (Quick Tap = Smart-Cast, Drag = Aim Arrow/Zone!) ===
    let lastSkillTouchAt = 0;
    this.skillBtn.addEventListener(
      "touchstart",
      (ev) => {
        if (!this.game.running || this.game.activeModal !== null) return;
        ev.preventDefault();
        lastSkillTouchAt = Date.now();
        sfx.unlock();
        bgm.unlock();
        if (this.skillTouchId !== null) return;
        const t = ev.changedTouches[0];
        if (!t) return;
        this.skillTouchId = t.identifier;
        const rect = this.skillBtn.getBoundingClientRect();
        this.skillOriginX = rect.left + rect.width / 2;
        this.skillOriginY = rect.top + rect.height / 2;
        this.skillDragging = false;
        this.skillBtn.classList.add("aiming");
      },
      { passive: false }
    );
    this.skillBtn.addEventListener(
      "touchmove",
      (ev) => {
        if (this.skillTouchId === null) return;
        ev.preventDefault();
        for (let i = 0; i < ev.changedTouches.length; i++) {
          const t = ev.changedTouches[i];
          if (t.identifier === this.skillTouchId) {
            const dx = t.clientX - this.skillOriginX;
            const dy = t.clientY - this.skillOriginY;
            const dist = Math.hypot(dx, dy);
            if (dist >= 12) {
              this.skillDragging = true;
              const isCancel = dist > 110 && dy < -55;
              this.skillBtn.classList.toggle("cancel-aim", isCancel);
              this.game.updateMobileSkillAim(dx / 56, dy / 56, isCancel);
            }
            break;
          }
        }
      },
      { passive: false }
    );
    const endSkill = (ev: TouchEvent) => {
      if (this.skillTouchId === null) return;
      for (let i = 0; i < ev.changedTouches.length; i++) {
        if (ev.changedTouches[i].identifier === this.skillTouchId) {
          const wasDrag = this.skillDragging;
          this.skillTouchId = null;
          this.skillDragging = false;
          this.skillBtn.classList.remove("aiming", "cancel-aim");
          if (wasDrag) {
            this.game.commitMobileSkillAim();
          } else {
            this.game.cancelMobileSkillAim();
            this.game.mobileSkillE();
          }
          break;
        }
      }
    };
    this.skillBtn.addEventListener("touchend", endSkill);
    this.skillBtn.addEventListener("touchcancel", () => {
      this.skillTouchId = null;
      this.skillDragging = false;
      this.skillBtn.classList.remove("aiming", "cancel-aim");
      this.game.cancelMobileSkillAim();
    });
    this.skillBtn.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (Date.now() - lastSkillTouchAt < 500) return;
      sfx.unlock();
      bgm.unlock();
      this.game.mobileSkillE();
    });

    bindInstantBtn(this.ultBtn, () => this.game.mobileUltQ());
    bindInstantBtn(this.interactBtn, () => this.game.interactNearest());
    if (this.potionBtn) {
      bindInstantBtn(this.potionBtn, () => this.game.useConsumableSlot(1));
    }
    if (this.autoAimBtn) {
      bindInstantBtn(this.autoAimBtn, () => {
        sfx.playUiClick();
        const on = this.game.toggleSmartAutoAim();
        this.autoAimBtn?.classList.toggle("on", on);
        this.prevAutoAim = on;
        if (this.autoAimBtn) {
          this.autoAimBtn.innerHTML = `${renderPixelIcon("target", 13)}<span>${on ? "AUTO" : "TAY"}</span>`;
        }
      });
    }
    if (this.reloadBtn) {
      bindInstantBtn(this.reloadBtn, () => {
        this.game.mobileReload();
      });
    }

    if (this.pttBtn) {
      const releasePtt = () => {
        if (this.game.voiceChat.pushToTalk) {
          this.game.voiceChat.setPushToTalkHeld(false);
        }
        this.pttBtn?.classList.remove("active");
        this.prevPttStateSig = "";
      };
      this.pttBtn.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        sfx.unlock();
        bgm.unlock();
        const vc = this.game.voiceChat;
        if (!vc.joined) return;
        if (vc.pushToTalk) {
          vc.setPushToTalkHeld(true);
          this.pttBtn?.classList.add("active");
          this.prevPttStateSig = "";
          try {
            this.pttBtn?.setPointerCapture(ev.pointerId);
          } catch {
            // ignore pointer capture unavailability
          }
        } else {
          vc.toggleMute();
          sfx.playUiClick();
          this.update();
        }
      });
      this.pttBtn.addEventListener("pointerup", releasePtt);
      this.pttBtn.addEventListener("pointercancel", releasePtt);
      this.pttBtn.addEventListener("lostpointercapture", releasePtt);
    }
  }

  private _updateJoystick(clientX: number, clientY: number) {
    const dx = clientX - this.joyOriginX;
    const dy = clientY - this.joyOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(this.joyMaxR, dist);
    const ang = Math.atan2(dy, dx);
    const kx = dist > 3 ? Math.cos(ang) * clamped : 0;
    const ky = dist > 3 ? Math.sin(ang) * clamped : 0;

    this.joyKnob.style.transform = `translate(${Math.round(kx)}px, ${Math.round(ky)}px)`;

    if (dist > 6) {
      const mag = Math.min(1, dist / this.joyMaxR);
      this.game.touchMoveX = Math.cos(ang) * mag;
      this.game.touchMoveY = Math.sin(ang) * mag;
      const wantSprint = this.sprintLocked;
      this.game.touchSprint = wantSprint;
      this.joyBase.classList.toggle("sprinting", wantSprint);
    } else {
      this.game.touchMoveX = 0;
      this.game.touchMoveY = 0;
      this.game.touchSprint = this.sprintLocked;
      this.joyBase.classList.remove("sprinting");
    }
  }

  private _triggerTouchFlash(el: HTMLElement | null) {
    if (!el) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    el.classList.remove("cd-finish-flash");
    void el.offsetWidth;
    el.classList.add("cd-finish-flash");
    window.setTimeout(() => el.classList.remove("cd-finish-flash"), 440);
  }

  update() {
    this._checkOrientation();
    const show =
      this.game.mobileMode && this.game.running && this.game.activeModal === null;
    if (this.prevRootShown !== show) {
      this.prevRootShown = show;
      this.root.classList.toggle("hidden", !show);
    }
    if (!show) {
      if (
        this.wasVisible ||
        this.joyTouchId !== null ||
        this.joyPointerId !== null ||
        this.atkTouchId !== null ||
        this.atkBtn.classList.contains("pressing") ||
        this.game.touchMoveX !== 0 ||
        this.game.touchMoveY !== 0
      ) {
        this._resetAllTouches();
      }
      this.wasVisible = false;
      return;
    }
    this.wasVisible = true;

    const p = this.game.player;
    const cdef = getClassDef(p.classId);
    const eqWeapon = this.game.inv.getValidEquippedWeapon(p.classId);
    const weaponSkill =
      this.game.inv.getActiveWeaponSkillDef(p.classId) ??
      (eqWeapon ? getWeaponSkillForItem(eqWeapon.defId) : null);
    const reqCharge = this.game.getRequiredChargeSec();
    const inJust =
      p.charging && p.chargeTime >= reqCharge + 0.12 && p.chargeTime <= reqCharge + 0.34;
    if (this.prevAtkJust !== inJust) {
      this.prevAtkJust = inJust;
      this.atkBtn.classList.toggle("just-window", inJust);
    }
    const atkSubText = inJust
      ? "NHẢ!"
      : p.charging && p.chargeTime >= reqCharge
        ? "ĐẦY!"
        : p.classId === "chroma_ranger" && (p.rangerMaxAmmo ?? 0) > 0
          ? `${p.rangerAmmo ?? 0}/${p.rangerMaxAmmo}`
          : p.quickChargeTimer > 0
            ? "NHANH!"
            : `${p.comboTimer > 0 ? (p.comboStep === 0 ? 3 : p.comboStep) : 1}/3`;
    if (this.prevAtkSubText !== atkSubText) {
      this.prevAtkSubText = atkSubText;
      this.atkSubEl.textContent = atkSubText;
    }

    if (this.autoAimBtn) {
      const autoOn = p.smartAutoAim !== false;
      if (this.prevAutoAim !== autoOn) {
        this.prevAutoAim = autoOn;
        this.autoAimBtn.classList.toggle("on", autoOn);
        this.autoAimBtn.innerHTML = `${renderPixelIcon("target", 13)}<span>${autoOn ? "AUTO" : "TAY"}</span>`;
      }
    }
    if (this.reloadBtn) {
      const showReload = p.classId === "chroma_ranger" && (p.rangerMaxAmmo ?? 0) > 0 && (p.rangerAmmo ?? 0) < (p.rangerMaxAmmo ?? 0);
      if (this.prevShowReload !== showReload) {
        this.prevShowReload = showReload;
        this.reloadBtn.classList.toggle("hidden", !showReload);
      }
    }

    if (this.pttBtn) {
      const vc = this.game.voiceChat;
      if (this.prevPttVisible !== vc.joined) {
        this.prevPttVisible = vc.joined;
        this.pttBtn.classList.toggle("hidden", !vc.joined);
      }
      if (vc.joined) {
        const iconName = !vc.pushToTalk && vc.muted ? "mic_off" : "mic";
        if (this.prevPttIconKey !== iconName) {
          this.prevPttIconKey = iconName;
          this.pttBtn.innerHTML = renderPixelIcon(iconName, 16);
        }
        const pttSig = vc.pushToTalk
          ? `ptt|${vc.pttHeld ? 1 : 0}|${vc.speaking ? 1 : 0}`
          : `mic|${vc.muted ? 1 : 0}|${vc.speaking ? 1 : 0}`;
        if (this.prevPttStateSig !== pttSig) {
          this.prevPttStateSig = pttSig;
          if (vc.pushToTalk) {
            this.pttBtn.title = vc.pttHeld ? "Đang nói" : "Giữ để nói";
            this.pttBtn.classList.toggle("active", vc.pttHeld);
            this.pttBtn.classList.toggle("speaking", vc.speaking);
            this.pttBtn.classList.remove("muted");
          } else {
            this.pttBtn.title = vc.muted ? "Bật Mic" : "Tắt Mic";
            this.pttBtn.classList.toggle("muted", vc.muted);
            this.pttBtn.classList.toggle("speaking", vc.speaking);
            this.pttBtn.classList.remove("active");
          }
        }
      }
    }

    const res = cdef.resource;
    const stVal = p.stamina ?? res.max;
    const dashCost = computeEffectiveResourceCost(res.costs.dash, p.staminaCostPct);
    const dashOnCd = p.dashCd > 0;
    const dashLowRes = !dashOnCd && dashCost > 0 && stVal < dashCost;
    if (this.prevDashCd && !dashOnCd) {
      this._triggerTouchFlash(this.dashBtn);
    }
    this.prevDashCd = dashOnCd;
    const dashMax = Math.max(0.4, cdef.baseStats.dashCooldown);
    const dashDeg = dashOnCd ? Math.min(360, (p.dashCd / dashMax) * 360) : 0;
    const dashDegStr = `${dashDeg.toFixed(1)}deg`;
    if (this.prevDashDeg !== dashDegStr) {
      this.prevDashDeg = dashDegStr;
      this.dashBtn.style.setProperty("--cd-deg", dashDegStr);
    }
    const dashSubText = dashOnCd ? `${p.dashCd.toFixed(1)}s` : dashLowRes ? `${dashCost}` : "";
    if (this.prevDashSubText !== dashSubText) {
      this.prevDashSubText = dashSubText;
      this.dashSubEl.textContent = dashSubText;
    }
    if (this.prevDashOnCdClass !== dashOnCd) {
      this.prevDashOnCdClass = dashOnCd;
      this.dashBtn.classList.toggle("on-cd", dashOnCd);
    }
    if (this.prevDashLowResClass !== dashLowRes) {
      this.prevDashLowResClass = dashLowRes;
      this.dashBtn.classList.toggle("is-low-res", dashLowRes);
    }

    const recastActive = Boolean(p.skillRecastKind && (p.skillRecastTimer ?? 0) > 0);
    const skillOnCd = !recastActive && p.skillCd > 0;
    const eCost = computeEffectiveResourceCost(weaponSkill?.staminaCost ?? res.costs.skillE, p.staminaCostPct);
    const e2Cost = computeEffectiveResourceCost(res.costs.skillE2, p.staminaCostPct);
    const activeECost = recastActive ? e2Cost : eCost;
    const skillLowRes = !skillOnCd && activeECost > 0 && stVal < activeECost;
    if (this.prevSkillCd && !skillOnCd) {
      this._triggerTouchFlash(this.skillBtn);
    }
    this.prevSkillCd = skillOnCd;
    const skillMax = weaponSkill
      ? Math.max(0.5, weaponSkill.cooldown * Math.max(0.45, 1 + (p.skillCdPct || 0) / 100))
      : 4.5;
    const skillDeg = skillOnCd ? Math.min(360, (p.skillCd / skillMax) * 360) : 0;
    const skillDegStr = `${skillDeg.toFixed(1)}deg`;
    if (this.prevSkillDeg !== skillDegStr) {
      this.prevSkillDeg = skillDegStr;
      this.skillBtn.style.setProperty("--cd-deg", skillDegStr);
    }
    const skillSubText = recastActive
      ? `E2 ${(p.skillRecastTimer ?? 0).toFixed(1)}s`
      : skillOnCd
        ? `${p.skillCd.toFixed(1)}s`
        : skillLowRes
          ? `${activeECost}`
          : "";
    if (this.prevSkillSubText !== skillSubText) {
      this.prevSkillSubText = skillSubText;
      this.skillSubEl.textContent = skillSubText;
    }
    if (this.prevSkillRecastClass !== recastActive) {
      this.prevSkillRecastClass = recastActive;
      this.skillBtn.classList.toggle("recast-ready", recastActive);
    }
    if (this.prevSkillOnCdClass !== skillOnCd) {
      this.prevSkillOnCdClass = skillOnCd;
      this.skillBtn.classList.toggle("on-cd", skillOnCd);
    }
    if (this.prevSkillLowResClass !== skillLowRes) {
      this.prevSkillLowResClass = skillLowRes;
      this.skillBtn.classList.toggle("is-low-res", skillLowRes);
    }

    const ultPct = Math.floor(p.overdrive);
    const ultReady = ultPct >= 100;
    if (!this.prevUltReady && ultReady) {
      this._triggerTouchFlash(this.ultBtn);
    }
    this.prevUltReady = ultReady;
    const ultDegStr = `${Math.min(360, ultPct * 3.6).toFixed(1)}deg`;
    if (this.prevUltDeg !== ultDegStr) {
      this.prevUltDeg = ultDegStr;
      this.ultBtn.style.setProperty("--ult-deg", ultDegStr);
    }
    const ultSubText = ultReady ? "BÙNG!" : `${ultPct}%`;
    if (this.prevUltSubText !== ultSubText) {
      this.prevUltSubText = ultSubText;
      this.ultSubEl.textContent = ultSubText;
    }
    if (this.prevUltReadyClass !== ultReady) {
      this.prevUltReadyClass = ultReady;
      this.ultBtn.classList.toggle("ult-ready", ultReady);
    }

    if (this.potionBtn && this.potionSubEl) {
      const potGroup = this.game.inv.getHotkeyGroupForSlot(1);
      const potCnt = this.game.inv.countConsumableGroup(potGroup);
      const potCd = p.potCd ?? 0;
      const potSubText = potCd > 0 ? `${potCd.toFixed(1)}s` : potCnt > 0 ? `x${potCnt}` : "0";
      if (this.prevPotSubText !== potSubText) {
        this.prevPotSubText = potSubText;
        this.potionSubEl.textContent = potSubText;
      }
      const potOnCd = potCd > 0 || potCnt <= 0;
      if (this.prevPotOnCd !== potOnCd) {
        this.prevPotOnCd = potOnCd;
        this.potionBtn.classList.toggle("on-cd", potOnCd);
      }
      const potEmpty = potCnt <= 0;
      if (this.prevPotEmpty !== potEmpty) {
        this.prevPotEmpty = potEmpty;
        this.potionBtn.classList.toggle("empty-pot", potEmpty);
      }
    }

    let interactSub = "MỞ";
    let hasInteract = false;
    const reviveAlly = this.game.coop.isConnected ? this.game.getNearestDownedAlly() : null;
    if (reviveAlly) {
      const revCd = Math.ceil(this.game.getReviveCooldownRemaining?.() ?? 0);
      hasInteract = true;
      interactSub = revCd > 0 ? `${revCd}s` : "CỨU";
    } else if (
      this.game.activeShisaEntity &&
      !this.game.activeShisaEntity.claimed &&
      Math.hypot(p.x - this.game.activeShisaEntity.x, p.y - this.game.activeShisaEntity.y) <= 44
    ) {
      hasInteract = true;
      interactSub = "SHISA";
    } else {
      const now = Date.now();
      const parcelNear = this.game.coopSharedLoot
        .getParcelsForMap(this.game.currentMapId)
        .some(
          (pr) =>
            !(pr.senderId === this.game.coop.localId && now - pr.createdAt < 1_400) &&
            Math.hypot(p.x - pr.x, p.y - pr.y) <= 44
        );
      if (parcelNear) {
        hasInteract = true;
        interactSub = "QUÀ";
      } else {
        const actSt = this.game.coopActivities.state;
        const canActNode =
          Boolean(actSt && actSt.status === "active" && actSt.mapId === this.game.currentMapId) &&
          ((actSt!.kind === "capture_flag" && actSt!.flagCarrierId === this.game.coop.localId) ||
            ((actSt!.kind === "logic_circuit" || actSt!.kind === "pattern_puzzle") &&
              actSt!.nodes.some((n) => Math.hypot(p.x - n.x, p.y - n.y) <= 52)));
        if (canActNode) {
          hasInteract = true;
          interactSub = actSt!.kind === "capture_flag" ? "CỜ" : "NÚT";
        } else if (this.game.nearestInteractable) {
          hasInteract = true;
          interactSub = "MỞ";
        } else if (this.game.findNearestTradeCandidate?.()) {
          hasInteract = true;
          interactSub = "GD";
        }
      }
    }
    if (this.prevInteractActive !== hasInteract) {
      this.prevInteractActive = hasInteract;
      this.interactBtn.classList.toggle("active-target", hasInteract);
    }
    if (this.interactSubEl && this.prevInteractSub !== interactSub) {
      this.prevInteractSub = interactSub;
      this.interactSubEl.textContent = interactSub;
    }
  }
}
