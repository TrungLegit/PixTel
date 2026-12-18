import { computeEffectiveResourceCost, getClassDef } from "../data/classes";
import { ENEMIES } from "../data/enemies";
import { GACHA_BANNERS } from "../data/gacha";
import { CONSUMABLE_GROUP_LABELS, ITEMS, getTierBadge } from "../data/items";
import { LORE_TABLETS } from "../data/lore";
import { EXPANSION_MAPS } from "../data/maps";
import { TRIAL_SHRINES } from "../data/progression";
import type { ClassId, ExpansionMapId } from "../data/types";
import { getWeaponSkillForItem } from "../data/weaponSkills";
import { getNpcsForMap } from "../data/regionalNpcs";
import {
  BIOME_CONFIGS,
  TILE_SIZE,
  WAYPOINTS,
  WORLD_CAMPS,
  WORLD_COLS,
  WORLD_ROWS,
} from "../data/worldConfig";
import { drawCodixelIcon, onCodixelReady } from "../graphics/codixelAtlas";
import { drawItemIcon } from "../graphics/itemIcons";
import { getOrBakePixelfxHero } from "../graphics/pixelfxHeroModels";
import { drawProfileAvatar } from "../graphics/profileCosmeticsRenderer";
import type { ProfileAvatarId } from "../data/achievements";
import { ELEMENT_META } from "../data/elements";
import { ELEMENT_DISPLAY } from "../systems/forgeSystem";
import { BACKPACK_UPGRADES } from "../systems/inventorySystem";
import {
  DIFFICULTY_DEFS,
  DUNGEON_DEFS,
  computeFriendExpBonus,
  countFriendsInRoom,
} from "../systems/dungeonRooms";
import { BEGINNER_PRACTICE_STEPS } from "../data/tutorialSteps";
import { uiRarityFx } from "../vfx/uiRarityFx";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "../utils/playerName";
import { buildWikiGuideUrl } from "../wiki/wikiLinks";
import {
  compactBossTitle,
  escapeHtml,
  renderKeycap,
  renderPixelIcon,
  renderPixelProgressBar,
  type PixelIconName,
} from "./pixelUiKit";
import { isMobileTouchMode, spawnGoldBurst, triggerUiSfx } from "./pixelCoreKit";

const CLASS_SKILL_ICONS: Record<ClassId, { lmb: string; skill: string; ult: string }> = {
  prism_knight: { lmb: "skill_knight_lmb", skill: "skill_knight_e", ult: "skill_knight_q" },
  chroma_mage: { lmb: "skill_mage_lmb", skill: "skill_mage_e", ult: "skill_mage_q" },
  bit_rogue: { lmb: "skill_rogue_lmb", skill: "skill_rogue_e", ult: "skill_rogue_q" },
  pixel_tinker: { lmb: "skill_tinker_lmb", skill: "skill_tinker_e", ult: "skill_tinker_q" },
  chroma_ranger: { lmb: "skill_ranger_lmb", skill: "skill_ranger_e", ult: "skill_ranger_q" },
};

type HudTipKind = "bag" | "gacha" | "lmb" | "skill" | "ult" | "dash";

const PILLAR_PULSE_COLORS = ["#5ef2ff", "#ffe066", "#ff66c4", "#44ee88", "#66ccff"] as const;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function stripPcKeybindTags(raw: string): string {
  return raw
    .replace(/\s*·?\s*\[(?:F|I|J|M|P|K|E|Q|R|H|V|ESC|SPACE|[1-6])\]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function getOffscreenPartyDirection(dx: number, dy: number): string {
  if (Math.abs(dx) <= 220 && Math.abs(dy) <= 125) return "";
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? "←" : "→";
  return dy < 0 ? "↑" : "↓";
}

const ELEMENT_LABELS = [
  { name: "HỎA", color: "#ff7b54" },
  { name: "BĂNG", color: "#38e8ff" },
  { name: "MỘC", color: "#44ee88" },
  { name: "LÔI", color: "#ffee44" },
  { name: "SẮC ĐỘ", color: "#ff66c4" },
];

/**
 * In-game HUD v4.3:
 * - Top-left Hero Plate (Name [Lv.X], portrait, 3 icon-prefixed bars + delayed damage trail + <25% HP red alert) & collapsible Co-op Party
 * - Top-center Boss HP + Phase + Bleach Shield + Guided Beginner Banner
 * - Top-right Bronze Region Plaque + Circular Minimap (rotating player arrow, enemies, Color Pillar radar ping pulses) + collapsible Numbered Quest Tracker
 * - Bottom-center 2-Row Hotbar (7 mini buff/utility slots + 6 action/skill slots with cost/hotkey/sweeping CD veil/ready flash + circular Chat/Settings button)
 */
export class HudUI {
  private game: PixTelOpenWorldGame;
  private hudRoot: HTMLElement;
  private miniCanvas: HTMLCanvasElement;
  private miniCtx: CanvasRenderingContext2D;
  private toastContainer: HTMLElement;
  private tutorialBannerEl: HTMLElement | null;
  private partyBoxEl: HTMLElement | null;
  private dungeonPillEl: HTMLElement | null;
  private skillTooltipEl: HTMLElement | null;
  private hoveredTipKind: HudTipKind | null = null;
  private hoveredSlotEl: HTMLElement | null = null;
  private lastTipSig = "";
  private lastTutorialStepKey = "";
  private lastPartySig = "";
  private lastDungeonSig = "";
  private lastStatusHtml = "";
  private lastQuestSig = "";
  private lastAvatarSig = "";
  private lastWeaponMiniSig = "";
  private lastGoldRendered = -1;
  private lastLevelRendered = -1;
  private lastCompactHudRendered: boolean | null = null;
  private lastSaveBtnSig = "";
  private lastBossTitleSig = "";
  private lastBuffSig = "";
  private lastRegionNameRendered = "";
  private cachedHotbarIcons = ["", "", "", ""];
  private cachedSkillIcons: Record<string, string> = {};
  private toastTimers = new WeakMap<HTMLElement, { fade: number; remove?: number }>();
  private elCache = new Map<string, HTMLElement>();
  private lastFullscreenRendered: boolean | null = null;
  private lastBadgeSig = "";
  private lastSessionSig = "";
  private lastDownedSig = "";
  private lastHpWidth = "";
  private lastHpText = "";
  private lastIsLowHp: boolean | null = null;
  private lastStWidth = "";
  private lastStText = "";
  private lastXpWidth = "";
  private lastXpText = "";
  private lastHpTrailWidth = "";
  private lastBossTrailWidth = "";
  private lastBiomeText = "";
  private lastRestoreText = "";
  private lastGoalSig = "";
  private lastTrialSig: string | null = null;
  private lastStatPtsRendered = -1;
  private lastMailBadgeCount = -1;
  private lastAttBadgeCount = -1;
  private lastEvBadgeCount = -1;
  private lastMenuDotVisible: boolean | null = null;
  private lastPerfVisible: boolean | null = null;
  private lastPerfText = "";
  private lastDojoFocusSig: string | null = null;
  private lastTutorialVisible: boolean | null = null;
  private lastBossVisible: boolean | null = null;
  private lastHasBossOrActBar: boolean | null = null;
  private lastBossFillWidth = "";
  private lastBossHpText = "";
  private lastBossLockSig: string | null = null;
  private lastBossShieldSig: string | null = null;
  private lastGuideVisible: boolean | null = null;
  private lastGuideSig = "";
  private lastBagCountRendered = -1;
  private lastBagPtsRendered = -1;
  private lastGachaKeysRendered = -1;
  private lastHasStatPtsRendered: boolean | null = null;
  private lastMobileMenuDotVisible: boolean | null = null;
  private lastLmbSubSig: string | null = null;
  private lastSkillESig = "";
  private lastSkillQSig = "";
  private lastDashSig = "";
  private lastResBarSig = "";
  private lastHotbarSlotSigs = ["", "", "", ""];
  private lastChatGearBadgeSig: string | null = null;
  private lastInteractPromptSig: string | null = null;
  private lastPartyVisible: boolean | null = null;
  private lastDungeonVisible: boolean | null = null;
  private lastDungeonHardcore: boolean | null = null;

  // 60FPS HUD VFX state (damage trail bar, low-HP alert, cooldown finish flashes, mobile collapses)
  private hpTrailPct = 100;
  private lastTargetHpPct = 100;
  private hpTrailHold = 0;
  private bossTrailPct = 100;
  private lastBossTargetPct = 100;
  private bossTrailHold = 0;
  private trailRafId = 0;
  private lastTrailTs = 0;
  private hpHitTimer = 0;
  private prevSkillOnCd = false;
  private prevDashOnCd = false;
  private prevPotOnCd = false;
  private prevUltReady = false;
  private partyCollapsed = false;
  private partyCollapseUserToggled = false;
  private questCollapsed = false;
  private questCollapseUserToggled = false;
  private hpTrailEl: HTMLElement | null = null;
  private bossTrailEl: HTMLElement | null = null;
  private heroPlateEl: HTMLElement | null = null;
  private questBoxEl: HTMLElement | null = null;
  private chatGearBtn: HTMLButtonElement | null = null;
  private chatGearBadge: HTMLElement | null = null;
  private goldGuideOpen = false;
  private goldGuideEl: HTMLElement | null = null;
  private stTagEl: HTMLElement | null = null;
  private stBarWrapEl: HTMLElement | null = null;
  private lastResourceClassRendered: ClassId | "" = "";

  // Offscreen static minimap terrain + restoration + static landmark cache
  private minimapStaticCanvas: HTMLCanvasElement | null = null;
  private minimapStaticCtx: CanvasRenderingContext2D | null = null;
  private minimapStaticKey = "";
  private cachedMinimapNpcMapId = "";
  private cachedMinimapNpcs: ReadonlyArray<ReturnType<typeof getNpcsForMap>[number]> = [];

  // Skill tooltip geometry cache (eliminates per-frame getBoundingClientRect & offsetWidth/Height)
  private cachedTipSlotEl: HTMLElement | null = null;
  private cachedTipSlotRect: { left: number; top: number; width: number } | null = null;
  private cachedTipSize: { w: number; h: number } | null = null;
  private lastTipViewport = "";
  private lastTipLeft = "";
  private lastTipTop = "";

  // Reusable scratch arrays for zero-GC 60fps HUD diffing
  private readonly statusBitsScratch: string[] = [];
  private readonly buffEntriesScratch: { icon: PixelIconName; countTxt: string; color: string; title: string }[] = [];

  onToggleTouch?: () => void;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.hudRoot = document.getElementById("hud-layer")!;
    this.miniCanvas = document.getElementById("minimap-canvas") as HTMLCanvasElement;
    this.miniCtx = this.miniCanvas.getContext("2d")!;
    this.miniCtx.imageSmoothingEnabled = false;
    this.toastContainer = document.getElementById("toast-stack")!;
    this.tutorialBannerEl = document.getElementById("hud-tutorial-banner");
    this.partyBoxEl = document.getElementById("hud-party-box");
    this.goldGuideEl = document.getElementById("hud-gold-guide");
    const hudGoldBtn = document.getElementById("hud-gold");
    hudGoldBtn?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      sfx.unlock();
      sfx.playUiClick();
      this.goldGuideOpen = !this.goldGuideOpen;
      hudGoldBtn.setAttribute("aria-expanded", String(this.goldGuideOpen));
      this._renderGoldGuide();
    });
    this.goldGuideEl?.addEventListener("click", (ev) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const act = target.closest<HTMLElement>("[data-gold-act]")?.dataset.goldAct;
      if (!act) return;
      ev.stopPropagation();
      sfx.playUiClick();
      this.goldGuideOpen = false;
      hudGoldBtn?.setAttribute("aria-expanded", "false");
      this.goldGuideEl?.classList.add("hidden");
      if (act === "gacha") this.game.setModal("gacha");
      else if (act === "bag") this.game.setModal("inventory");
      else if (act === "close") return;
    });
    const avatarTriggerEl =
      this.hudRoot.querySelector<HTMLElement>(".hud-avatar-frame") ??
      document.getElementById("hud-hero-avatar");
    avatarTriggerEl?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      sfx.unlock();
      sfx.playUiClick();
      this.game.toggleModal("hero_profile");
    });
    avatarTriggerEl?.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        ev.stopPropagation();
        sfx.unlock();
        sfx.playUiClick();
        this.game.toggleModal("hero_profile");
      }
    });
    this.dungeonPillEl = document.getElementById("hud-dungeon-pill");
    this.dungeonPillEl?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.toggleModal("coop");
    });
    this.heroPlateEl = this.hudRoot.querySelector<HTMLElement>(".hud-top-left");
    if (this.heroPlateEl && !this.heroPlateEl.id) {
      this.heroPlateEl.id = "hud-hero-plate";
    }
    this.questBoxEl = this.hudRoot.querySelector<HTMLElement>(".quest-tracker");
    if (this.questBoxEl && !this.questBoxEl.id) {
      this.questBoxEl.id = "hud-quest-box";
    }
    const bottomDockEl = this.hudRoot.querySelector<HTMLElement>(".hud-bottom-bar");
    if (bottomDockEl && !bottomDockEl.id) {
      bottomDockEl.id = "hud-action-dock";
    }

    this._initVfxAndChrome();

    this.partyBoxEl?.addEventListener("click", (ev) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const collapseBtn = target.closest<HTMLElement>("#hud-party-collapse-btn");
      if (collapseBtn) {
        ev.stopPropagation();
        triggerUiSfx("click");
        this.partyCollapseUserToggled = true;
        this.partyCollapsed = !this.partyCollapsed;
        this._syncPartyCollapseState();
        return;
      }
      const tpBtn = target.closest<HTMLElement>("[data-hud-tp]");
      if (tpBtn) {
        ev.stopPropagation();
        const peerId = tpBtn.dataset.hudTp;
        if (peerId) this.game.teleportToCoopPeer(peerId);
        return;
      }
      const profileBtn = target.closest<HTMLElement>("[data-hud-profile]");
      if (profileBtn) {
        ev.stopPropagation();
        sfx.playUiClick();
        const peerId = profileBtn.dataset.hudProfile;
        if (peerId) this.game.openPeerProfile(peerId);
        return;
      }
      const voiceBtn = target.closest<HTMLElement>("[data-hud-voice-toggle]");
      if (voiceBtn) {
        ev.stopPropagation();
        const vc = this.game.voiceChat;
        if (!vc.joined) {
          void vc.joinVoice(Array.from(this.game.remotePlayers.keys()));
        } else {
          vc.toggleMute();
        }
        return;
      }
      const cancelActBtn = target.closest<HTMLElement>("[data-hud-act-cancel]");
      if (cancelActBtn) {
        ev.stopPropagation();
        this.game.cancelCoopActivity();
        return;
      }
      if (target.closest("#hud-party-open")) {
        this.game.toggleModal("coop");
      }
    });
    this.skillTooltipEl = document.getElementById("hud-skill-tooltip");
    document.getElementById("hud-objective-guide")?.addEventListener("click", () => {
      this.game.toggleModal("world_map");
    });

    this._decorateStaticDock();

    onCodixelReady(() => {
      this.cachedHotbarIcons.fill("");
      this.cachedSkillIcons = {};
      this.lastWeaponMiniSig = "";
      this.lastTipSig = "";
      this.update();
    });

    // Quick toolbar buttons + collapsible top-right menu & hero plate drawer
    const plateToggleBtn = document.getElementById("hud-plate-toggle");
    const plateExtraEl = document.getElementById("hud-plate-extra");
    plateToggleBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      if (!plateExtraEl) return;
      const expanded = plateExtraEl.classList.toggle("hidden") === false;
      plateToggleBtn.setAttribute("aria-expanded", expanded ? "true" : "false");
      plateToggleBtn.textContent = expanded ? "▴" : "▾";
    });
    const menuToggleBtn = document.getElementById("hud-btn-menu-toggle");
    const toolbarEl = document.getElementById("hud-toolbar");
    menuToggleBtn?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      sfx.unlock();
      sfx.playUiClick();
      if (!toolbarEl) return;
      const open = !toolbarEl.classList.contains("is-open");
      this._setMobileMenuOpen(open);
    });
    document.addEventListener("pointerdown", (ev) => {
      if (!toolbarEl || !toolbarEl.classList.contains("is-open")) return;
      const t = ev.target as Node | null;
      if (t && !toolbarEl.contains(t) && !menuToggleBtn?.contains(t)) {
        this._setMobileMenuOpen(false);
      }
    });
    window.addEventListener(
      "resize",
      () => {
        this.cachedTipSlotRect = null;
        this.cachedTipSize = null;
        this._syncResponsiveCollapseDefaults();
      },
      { passive: true }
    );

    document.getElementById("hud-plate-profile-btn")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.toggleModal("hero_profile");
    });
    document.getElementById("hud-btn-profile")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.toggleModal("hero_profile");
    });
    document.getElementById("hud-btn-guild")?.addEventListener("click", () => this.game.toggleModal("guild"));
    document.getElementById("hud-btn-mail")?.addEventListener("click", () => this.game.toggleModal("mailbox"));
    document.getElementById("hud-btn-mailbox")?.addEventListener("click", () => this.game.toggleModal("mailbox"));
    document.getElementById("hud-btn-attendance")?.addEventListener("click", () => this.game.toggleModal("attendance"));
    document.getElementById("hud-btn-events")?.addEventListener("click", () => this.game.toggleModal("events"));
    document.getElementById("hud-btn-gacha")?.addEventListener("click", () => this.game.toggleModal("gacha"));
    document.getElementById("hud-btn-coop")?.addEventListener("click", () => this.game.toggleModal("coop"));
    document.getElementById("hud-btn-hud")?.addEventListener("click", () => {
      sfx.playUiClick();
      const on = this.game.toggleCompactHud();
      this.toast(
        on ? "👁 Đã thu gọn HUD chiến đấu (Nhấn [V] để hiện đầy đủ)" : "👁 Đã hiện đầy đủ HUD",
        "info"
      );
    });
    document.getElementById("hud-btn-touch")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.onToggleTouch?.();
    });
    document.getElementById("hud-btn-fs")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.toggleFullscreen();
    });
    document.addEventListener("fullscreenchange", () => this._syncFullscreenBtn());
    document.getElementById("hud-btn-help")?.addEventListener("click", () => this.game.toggleModal("tutorial"));
    document.getElementById("hud-btn-wiki")?.addEventListener("click", () => {
      sfx.playUiClick();
      window.open(buildWikiGuideUrl("first-7-days"), "_blank", "noopener,noreferrer");
    });
    document.getElementById("hud-btn-map")!.addEventListener("click", () => this.game.toggleModal("world_map"));
    document.getElementById("hud-btn-bag")!.addEventListener("click", () => this.game.toggleModal("inventory"));
    document.getElementById("slot-bag")?.addEventListener("click", () => this.game.toggleModal("inventory"));
    document.getElementById("slot-gacha")?.addEventListener("click", () => this.game.toggleModal("gacha"));
    document.getElementById("hud-stat-pts-btn")?.addEventListener("click", () => this.game.toggleModal("inventory"));
    document.getElementById("hud-btn-quest")!.addEventListener("click", () => this.game.toggleModal("journal"));
    this.hudRoot.querySelector(".qt-hdr")?.addEventListener("click", () => this.game.toggleModal("journal"));
    document.getElementById("hud-btn-save")!.addEventListener("click", () => this.game.saveGame(true));
    document.getElementById("hud-btn-mute")!.addEventListener("click", () => {
      sfx.unlock();
      const muted = sfx.toggleMute();
      if (!muted) sfx.playUiClick();
      this._syncMuteBtn();
      this.toast(
        muted
          ? "🔇 Đã tắt âm thanh SFX (Nhấn lại hoặc vào [ESC] để bật)"
          : `🔊 Đã bật âm thanh SFX (${Math.round(sfx.getVolume() * 100)}%)`,
        "info"
      );
    });
    sfx.onChange(() => this._syncMuteBtn());
    this._syncMuteBtn();
    document.getElementById("hud-btn-pause")!.addEventListener("click", () => this.game.toggleModal("pause"));

    const mobileMenuBtn = document.getElementById("hud-btn-mobile-menu");
    mobileMenuBtn?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      sfx.unlock();
      sfx.playUiClick();
      const nextOpen = !document.body.classList.contains("mobile-menu-open");
      this._setMobileMenuOpen(nextOpen);
    });

    toolbarEl?.addEventListener("click", (ev) => {
      const btn = (ev.target as HTMLElement | null)?.closest("button");
      if (btn && btn.id !== "hud-btn-mobile-menu" && document.body.classList.contains("mobile-menu-open")) {
        this._setMobileMenuOpen(false);
      }
    });

    window.addEventListener(
      "pointerdown",
      (ev) => {
        if (!document.body.classList.contains("mobile-menu-open")) return;
        const target = ev.target as HTMLElement | null;
        if (target?.closest(".hud-toolbar") || target?.closest("#hud-btn-menu-toggle")) return;
        this._setMobileMenuOpen(false);
      },
      { passive: true }
    );

    const topLeftPlate = this.hudRoot.querySelector<HTMLElement>(".hud-top-left");
    topLeftPlate?.addEventListener("click", (ev) => {
      if (!document.body.classList.contains("is-mobile-touch")) return;
      const target = ev.target as HTMLElement | null;
      if (
        target?.closest("button") ||
        target?.closest("#hud-weapon-mini") ||
        target?.closest(".hud-avatar-frame") ||
        target?.closest("#hud-hero-avatar")
      ) {
        return;
      }
      sfx.playUiClick();
      document.body.classList.toggle("mobile-stats-expanded");
    });

    const minimapWrap = document.getElementById("hud-minimap-wrap") ?? this.miniCanvas;
    minimapWrap.addEventListener("click", () => this.game.toggleModal("world_map"));

    // Hover tooltips for Pixel Backpack & Skill Icons (only shows description on hover!)
    const tipSlots = this.hudRoot.querySelectorAll<HTMLElement>("[data-hud-tip]");
    tipSlots.forEach((slotEl) => {
      const kind = slotEl.dataset.hudTip as HudTipKind;
      slotEl.addEventListener("mouseenter", () => {
        this.hoveredTipKind = kind;
        this.hoveredSlotEl = slotEl;
        this.lastTipSig = "";
        this.cachedTipSlotEl = null;
        this.cachedTipSlotRect = null;
        this.cachedTipSize = null;
        this._renderSkillTooltip();
      });
      slotEl.addEventListener("mouseleave", () => {
        if (this.hoveredSlotEl === slotEl) {
          this.hideSkillTooltip();
        }
      });
    });

    // Clickable consumable buttons [1]-[4]
    document.getElementById("slot-c1")!.addEventListener("click", () => this.game.useConsumableSlot(1));
    document.getElementById("slot-c2")!.addEventListener("click", () => this.game.useConsumableSlot(2));
    document.getElementById("slot-c3")!.addEventListener("click", () => this.game.useConsumableSlot(3));
    document.getElementById("slot-c4")!.addEventListener("click", () => this.game.useConsumableSlot(4));

    document.getElementById("interact-prompt")!.addEventListener("click", () => this.game.interactNearest());
  }

  private _initVfxAndChrome() {
    document.getElementById("hud-plate-toggle")?.setAttribute("data-touch-target", "");
    document.getElementById("hud-btn-menu-toggle")?.setAttribute("data-touch-target", "");
    document.getElementById("hud-stat-pts-btn")?.setAttribute("data-touch-target", "");

    // 1. Replace text bar tags ("HP", "ST", "XP") with crisp pixel icons from public/ui/
    const tagEls = this.hudRoot.querySelectorAll<HTMLElement>(".hud-bar-tag");
    const iconMeta: { cls: string; label: string }[] = [
      { cls: "hud-ico-heart", label: "Máu (HP)" },
      { cls: "hud-ico-mana", label: "Thể Lực / Mana (ST)" },
      { cls: "hud-ico-xp", label: "Kinh Nghiệm (EXP)" },
    ];
    tagEls.forEach((tag, idx) => {
      const m = iconMeta[idx];
      if (!m) return;
      tag.textContent = "";
      tag.setAttribute("aria-label", m.label);
      tag.title = m.label;
      tag.classList.add("hud-bar-ico", m.cls);
      if (idx === 1) this.stTagEl = tag;
    });
    this.stBarWrapEl = document.getElementById("hud-st-fill")?.parentElement ?? null;

    // 2. Inject Delayed Damage Trail elements inside Hero & Boss HP bars
    const hpBarWrap = document.getElementById("hud-hp-fill")?.parentElement;
    if (hpBarWrap && !document.getElementById("hud-hp-trail")) {
      const trail = document.createElement("div");
      trail.id = "hud-hp-trail";
      trail.className = "px-bar-trail";
      trail.setAttribute("aria-hidden", "true");
      hpBarWrap.insertBefore(trail, hpBarWrap.firstChild);
      this.hpTrailEl = trail;
    } else {
      this.hpTrailEl = document.getElementById("hud-hp-trail");
    }

    const bossBarWrap = document.getElementById("hud-boss-fill")?.parentElement;
    if (bossBarWrap && !document.getElementById("hud-boss-trail")) {
      const bTrail = document.createElement("div");
      bTrail.id = "hud-boss-trail";
      bTrail.className = "px-bar-trail";
      bTrail.setAttribute("aria-hidden", "true");
      bossBarWrap.insertBefore(bTrail, bossBarWrap.firstChild);
      this.bossTrailEl = bTrail;
    } else {
      this.bossTrailEl = document.getElementById("hud-boss-trail");
    }

    // 3. Inject Quest Tracker collapse/expand toggle button (compact on mobile!)
    const qtHdr = this.questBoxEl?.querySelector<HTMLElement>(".qt-hdr");
    if (qtHdr) {
      qtHdr.innerHTML =
        `<span class="qt-hdr-title">NHIỆM VỤ <kbd class="pixel-keycap">J</kbd></span>` +
        `<button id="hud-quest-collapse-btn" class="hud-collapse-toggle" type="button" data-touch-target aria-expanded="true" title="Thu gọn / Mở rộng bảng nhiệm vụ">▾</button>`;
      const qBtn = qtHdr.querySelector<HTMLButtonElement>("#hud-quest-collapse-btn");
      qBtn?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        triggerUiSfx("click");
        this.questCollapseUserToggled = true;
        this.questCollapsed = !this.questCollapsed;
        this._syncQuestCollapseState();
      });
    }
    this._syncResponsiveCollapseDefaults();

    // 4. Inject cost badges, HP potion veil, and circular bronze Chat/Settings quick button
    const slotIds = ["slot-c1", "slot-c2", "slot-c3", "slot-c4", "slot-skill-e", "slot-skill-q", "slot-dash"];
    for (const sid of slotIds) {
      const slotEl = document.getElementById(sid);
      if (!slotEl) continue;
      if (!slotEl.querySelector(".slot-cost")) {
        const costEl = document.createElement("span");
        costEl.id = `cost-${sid}`;
        costEl.className = "slot-cost";
        slotEl.appendChild(costEl);
      }
    }
    const c1Slot = document.getElementById("slot-c1");
    if (c1Slot && !document.getElementById("c1-veil")) {
      const veil = document.createElement("div");
      veil.id = "c1-veil";
      veil.className = "skill-cd-veil";
      c1Slot.insertBefore(veil, c1Slot.firstChild);
    }

    const hotbarRow = this.hudRoot.querySelector<HTMLElement>(".hud-main-hotbar-row");
    if (hotbarRow && !document.getElementById("hud-btn-chat-gear")) {
      const btn = document.createElement("button");
      btn.id = "hud-btn-chat-gear";
      btn.type = "button";
      btn.className = "skill-slot hud-chat-gear-btn";
      btn.setAttribute("data-touch-target", "");
      btn.setAttribute("aria-label", "Mở Chat hoặc Cài đặt");
      btn.title = "Chạm trái/giữa: Mở Chat [Enter] · Chạm góc phải (⚙) hoặc Chuột phải: Cài đặt [ESC]";
      const badge = document.createElement("span");
      badge.id = "hud-chat-gear-badge";
      badge.className = "hud-chat-gear-badge hidden";
      badge.textContent = "0";
      btn.appendChild(badge);
      hotbarRow.appendChild(btn);
      this.chatGearBtn = btn;
      this.chatGearBadge = badge;

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const rect = btn.getBoundingClientRect();
        const isGearZone = ev.shiftKey || (rect.width > 0 && ev.clientX - rect.left >= rect.width * 0.62);
        this._toggleChatOrSettings(isGearZone ? "settings" : "chat");
      });
      btn.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this._toggleChatOrSettings("settings");
      });
    } else {
      this.chatGearBtn = document.getElementById("hud-btn-chat-gear") as HTMLButtonElement | null;
      this.chatGearBadge = document.getElementById("hud-chat-gear-badge");
    }
  }

  private _el<T extends HTMLElement = HTMLElement>(id: string): T | null {
    if (typeof document === "undefined") return null;
    const cached = this.elCache.get(id);
    if (cached && (cached.isConnected === undefined || cached.isConnected)) {
      return cached as T;
    }
    const el = document.getElementById(id) as T | null;
    if (el) {
      this.elCache.set(id, el);
    } else {
      this.elCache.delete(id);
    }
    return el;
  }

  private _toggleChatOrSettings(mode: "chat" | "settings") {
    triggerUiSfx("click");
    if (mode === "settings") {
      this.game.toggleModal("pause");
      return;
    }
    const chatCollapse = this._el<HTMLButtonElement>("game-chat-collapse");
    const chatEl = this._el("game-chat");
    if (!chatEl) {
      this.game.toggleModal("pause");
      return;
    }
    chatEl.classList.remove("hidden");
    if (chatCollapse) {
      chatCollapse.click();
    } else {
      chatEl.classList.toggle("collapsed");
    }
  }

  private _syncResponsiveCollapseDefaults() {
    const isMobileViewport =
      this.game.mobileMode ||
      isMobileTouchMode() ||
      (typeof window !== "undefined" && (window.innerWidth <= 960 || window.innerHeight <= 540));
    if (!this.questCollapseUserToggled) {
      this.questCollapsed = isMobileViewport;
    }
    if (!this.partyCollapseUserToggled) {
      this.partyCollapsed = isMobileViewport;
    }
    this._syncQuestCollapseState();
    this._syncPartyCollapseState();
  }

  private _syncPartyCollapseState() {
    if (!this.partyBoxEl) return;
    this.partyBoxEl.classList.toggle("is-party-collapsed", this.partyCollapsed);
    const btn = this._el("hud-party-collapse-btn");
    if (btn) {
      btn.setAttribute("aria-expanded", this.partyCollapsed ? "false" : "true");
      btn.textContent = this.partyCollapsed ? "▸" : "▾";
    }
  }

  private _syncQuestCollapseState() {
    if (!this.questBoxEl) return;
    this.questBoxEl.classList.toggle("is-quest-collapsed", this.questCollapsed);
    const btn = this._el("hud-quest-collapse-btn");
    if (btn) {
      btn.setAttribute("aria-expanded", this.questCollapsed ? "false" : "true");
      btn.textContent = this.questCollapsed ? "▸" : "▾";
    }
  }

  private _triggerSlotFlash(slotEl: HTMLElement | null, withGoldBurst = false) {
    if (!slotEl || prefersReducedMotion()) return;
    slotEl.classList.remove("cd-finish-flash");
    void slotEl.offsetWidth;
    slotEl.classList.add("cd-finish-flash");
    window.setTimeout(() => slotEl.classList.remove("cd-finish-flash"), 460);
    if (withGoldBurst) {
      spawnGoldBurst(slotEl, 8);
    }
  }

  private _updateDamageTrails(hpPct: number, bossPct: number | null) {
    const reduced = prefersReducedMotion();
    if (reduced) {
      this.hpTrailPct = hpPct;
      this.lastTargetHpPct = hpPct;
      const hpW = `${hpPct}%`;
      if (this.hpTrailEl && this.lastHpTrailWidth !== hpW) {
        this.lastHpTrailWidth = hpW;
        this.hpTrailEl.style.width = hpW;
      }
      if (bossPct !== null) {
        this.bossTrailPct = bossPct;
        this.lastBossTargetPct = bossPct;
        const bossW = `${bossPct}%`;
        if (this.bossTrailEl && this.lastBossTrailWidth !== bossW) {
          this.lastBossTrailWidth = bossW;
          this.bossTrailEl.style.width = bossW;
        }
      }
      return;
    }

    if (hpPct < this.lastTargetHpPct - 0.4) {
      this.hpTrailPct = Math.max(this.hpTrailPct, this.lastTargetHpPct);
      this.hpTrailHold = 0.12;
      this.hpHitTimer = 0.18;
      this.hpTrailEl?.parentElement?.classList.add("is-hit");
    } else if (hpPct > this.hpTrailPct) {
      this.hpTrailPct = hpPct;
    }
    this.lastTargetHpPct = hpPct;

    if (bossPct !== null) {
      if (bossPct < this.lastBossTargetPct - 0.3) {
        this.bossTrailPct = Math.max(this.bossTrailPct, this.lastBossTargetPct);
        this.bossTrailHold = 0.12;
      } else if (bossPct > this.bossTrailPct) {
        this.bossTrailPct = bossPct;
      }
      this.lastBossTargetPct = bossPct;
    } else {
      this.bossTrailPct = 100;
      this.lastBossTargetPct = 100;
    }

    const hpW = `${this.hpTrailPct.toFixed(2)}%`;
    if (this.hpTrailEl && this.lastHpTrailWidth !== hpW) {
      this.lastHpTrailWidth = hpW;
      this.hpTrailEl.style.width = hpW;
    }
    if (this.bossTrailEl && bossPct !== null) {
      const bossW = `${this.bossTrailPct.toFixed(2)}%`;
      if (this.lastBossTrailWidth !== bossW) {
        this.lastBossTrailWidth = bossW;
        this.bossTrailEl.style.width = bossW;
      }
    }

    const needAnim =
      this.hpTrailPct > this.lastTargetHpPct + 0.15 ||
      this.hpHitTimer > 0 ||
      (bossPct !== null && this.bossTrailPct > this.lastBossTargetPct + 0.15);

    if (needAnim && this.trailRafId === 0 && typeof window !== "undefined") {
      this.lastTrailTs = performance.now();
      const tick = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.008, (now - this.lastTrailTs) / 1000));
        this.lastTrailTs = now;

        if (this.hpHitTimer > 0) {
          this.hpHitTimer = Math.max(0, this.hpHitTimer - dt);
          if (this.hpHitTimer <= 0) {
            this.hpTrailEl?.parentElement?.classList.remove("is-hit");
          }
        }

        if (this.hpTrailPct > this.lastTargetHpPct) {
          if (this.hpTrailHold > 0) {
            this.hpTrailHold = Math.max(0, this.hpTrailHold - dt);
          } else {
            const diff = this.hpTrailPct - this.lastTargetHpPct;
            const step = Math.max(22 * dt, (diff / 0.45) * dt * 2.1);
            this.hpTrailPct = Math.max(this.lastTargetHpPct, this.hpTrailPct - step);
          }
          const nextHpW = `${this.hpTrailPct.toFixed(2)}%`;
          if (this.hpTrailEl && this.lastHpTrailWidth !== nextHpW) {
            this.lastHpTrailWidth = nextHpW;
            this.hpTrailEl.style.width = nextHpW;
          }
        }

        if (this.bossTrailPct > this.lastBossTargetPct) {
          if (this.bossTrailHold > 0) {
            this.bossTrailHold = Math.max(0, this.bossTrailHold - dt);
          } else {
            const diff = this.bossTrailPct - this.lastBossTargetPct;
            const step = Math.max(20 * dt, (diff / 0.45) * dt * 2.1);
            this.bossTrailPct = Math.max(this.lastBossTargetPct, this.bossTrailPct - step);
          }
          const nextBossW = `${this.bossTrailPct.toFixed(2)}%`;
          if (this.bossTrailEl && this.lastBossTrailWidth !== nextBossW) {
            this.lastBossTrailWidth = nextBossW;
            this.bossTrailEl.style.width = nextBossW;
          }
        }

        const stillActive =
          this.hpTrailPct > this.lastTargetHpPct + 0.15 ||
          this.hpHitTimer > 0 ||
          this.bossTrailPct > this.lastBossTargetPct + 0.15;
        if (stillActive) {
          this.trailRafId = window.requestAnimationFrame(tick);
        } else {
          this.trailRafId = 0;
          this.hpTrailPct = this.lastTargetHpPct;
          this.bossTrailPct = this.lastBossTargetPct;
          const finalHpW = `${this.hpTrailPct.toFixed(2)}%`;
          if (this.hpTrailEl && this.lastHpTrailWidth !== finalHpW) {
            this.lastHpTrailWidth = finalHpW;
            this.hpTrailEl.style.width = finalHpW;
          }
          const finalBossW = `${this.bossTrailPct.toFixed(2)}%`;
          if (this.bossTrailEl && this.lastBossTrailWidth !== finalBossW) {
            this.lastBossTrailWidth = finalBossW;
            this.bossTrailEl.style.width = finalBossW;
          }
          this.hpTrailEl?.parentElement?.classList.remove("is-hit");
        }
      };
      this.trailRafId = window.requestAnimationFrame(tick);
    }
  }

  private _setMobileMenuOpen(open: boolean) {
    document.body.classList.toggle("mobile-menu-open", open);
    const toolbarEl = this._el("hud-toolbar");
    toolbarEl?.classList.toggle("is-open", open);
    toolbarEl?.classList.toggle("is-collapsed", !open);
    const menuToggleBtn = this._el("hud-btn-menu-toggle");
    menuToggleBtn?.setAttribute("aria-expanded", open ? "true" : "false");
    const btn = this._el("hud-btn-mobile-menu");
    if (!btn) return;
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.classList.toggle("active", open);
    const badge = this._el("hud-mobile-menu-badge");
    const badgeHidden = badge ? badge.classList.contains("hidden") : true;
    btn.innerHTML = `${open ? "✕" : "☰"}<span id="hud-mobile-menu-badge" class="hud-btn-badge${badgeHidden || open ? " hidden" : ""}">!</span>`;
    this.elCache.delete("hud-mobile-menu-badge");
    this.lastMobileMenuDotVisible = null;
  }

  setVisible(show: boolean) {
    this.hudRoot.classList.toggle("hidden", !show);
    if (!show) {
      this.hideSkillTooltip();
      this._setMobileMenuOpen(false);
      this.lastHasBossOrActBar = null;
      if (typeof document !== "undefined" && document.body) {
        document.body.classList.remove("has-boss-bar");
      }
    }
  }

  hideSkillTooltip() {
    this.hoveredTipKind = null;
    this.hoveredSlotEl = null;
    this.lastTipSig = "";
    this.cachedTipSlotEl = null;
    this.cachedTipSlotRect = null;
    this.cachedTipSize = null;
    this.lastTipLeft = "";
    this.lastTipTop = "";
    this.skillTooltipEl?.classList.add("hidden");
  }

  private _paintCodixelCanvas(canvasId: string, iconKey: string) {
    if (this.cachedSkillIcons[canvasId] === iconKey) return;
    const cv = this._el<HTMLCanvasElement>(canvasId);
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (drawCodixelIcon(ctx, iconKey, 0, 0, cv.width)) {
      this.cachedSkillIcons[canvasId] = iconKey;
    }
  }

  private _syncFullscreenBtn() {
    const fsBtn = this._el("hud-btn-fs");
    if (!fsBtn) return;
    const isFs = Boolean(typeof document !== "undefined" && document.fullscreenElement);
    if (this.lastFullscreenRendered !== isFs) {
      this.lastFullscreenRendered = isFs;
      fsBtn.classList.toggle("active", isFs);
    }
  }

  private _decorateStaticDock() {
    const setPrimary = (id: string, icon: PixelIconName, label: string, key: string) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = `${renderPixelIcon(icon, 13)}<span class="hud-dock-lbl">${label}</span>${renderKeycap(key)}`;
    };
    setPrimary("hud-btn-bag", "bag", "TÚI", "I");
    setPrimary("hud-btn-profile", "profile", "HỒ SƠ", "C");
    setPrimary("hud-btn-map", "map", "MAP", "M");
    setPrimary("hud-btn-quest", "quest", "SỔ", "J");
    setPrimary("hud-btn-guild", "shield", "BANG", "G");
    setPrimary("hud-btn-gacha", "gacha", "GACHA", "K");
    setPrimary("hud-btn-coop", "coop", "COOP", "P");
    const plateProf = document.getElementById("hud-plate-profile-btn");
    if (plateProf) {
      plateProf.innerHTML = `${renderPixelIcon("profile", 13)}<span class="hud-dock-lbl">HỒ SƠ</span>${renderKeycap("C")}`;
    }
    const invProf = document.getElementById("btn-inv-open-profile");
    if (invProf) {
      invProf.innerHTML = `${renderPixelIcon("profile", 13)}<span>Hồ sơ</span>${renderKeycap("C")}`;
    }

    const mailBtn = document.getElementById("hud-btn-mail");
    if (mailBtn) {
      mailBtn.innerHTML =
        `${renderPixelIcon("mail", 13)}<span class="hud-dock-lbl">THƯ</span>${renderKeycap("L")}` +
        `<span id="hud-mail-badge" class="hud-mail-badge hidden">0</span>`;
    }
    const mailboxBtn = document.getElementById("hud-btn-mailbox");
    if (mailboxBtn) {
      mailboxBtn.innerHTML =
        `${renderPixelIcon("mail", 13)}<span class="hud-dock-lbl">THƯ</span>${renderKeycap("L")}` +
        `<span id="hud-mailbox-badge" class="hud-btn-badge hidden">0</span>`;
    }
    const attBtn = document.getElementById("hud-btn-attendance");
    if (attBtn) {
      attBtn.innerHTML =
        `${renderPixelIcon("attendance", 13)}<span class="hud-dock-lbl">Đ.DANH</span>${renderKeycap("O")}` +
        `<span id="hud-attendance-badge" class="hud-btn-badge hidden">!</span>`;
    }
    const evBtn = document.getElementById("hud-btn-events");
    if (evBtn) {
      evBtn.innerHTML =
        `${renderPixelIcon("event", 13)}<span class="hud-dock-lbl">S.KIỆN</span>${renderKeycap("N")}` +
        `<span id="hud-events-badge" class="hud-btn-badge hidden">!</span>`;
    }

    const setSystem = (id: string, icon: PixelIconName, label?: string, key?: string) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.innerHTML =
        `${renderPixelIcon(icon, 12)}` +
        (label ? `<span class="hud-sys-lbl">${label}</span>` : "") +
        (key ? renderKeycap(key) : "");
    };
    setSystem("hud-btn-fs", "fullscreen", undefined, "F11");
    setSystem("hud-btn-touch", "touch");
    setSystem("hud-btn-wiki", "wiki", "WIKI");
    setSystem("hud-btn-help", "guide", "HDẪN", "H");
    setSystem("hud-btn-pause", "pause", undefined, "ESC");

    const mmTag = document.getElementById("hud-minimap-tag");
    if (mmTag) {
      mmTag.innerHTML = `${renderKeycap("M")}`;
    }
  }

  private _syncMuteBtn() {
    const muteBtn = this._el("hud-btn-mute");
    if (!muteBtn) return;
    const isMuted = sfx.muted || sfx.getVolume() <= 0;
    muteBtn.innerHTML = `${renderPixelIcon(isMuted ? "mute" : "sfx", 12)}<span class="hud-sys-lbl">${isMuted ? "MUTE" : "SFX"}</span>`;
    muteBtn.classList.toggle("muted", isMuted);
    muteBtn.title = isMuted
      ? "Âm thanh đang TẮT (Nhấn để bật lại)"
      : `Âm thanh SFX: ${Math.round(sfx.getVolume() * 100)}% (Nhấn để tắt · Chỉnh % trong [ESC])`;
  }

  private _clearToastTimer(el: HTMLElement) {
    const prev = this.toastTimers.get(el);
    if (prev) {
      window.clearTimeout(prev.fade);
      if (prev.remove !== undefined) window.clearTimeout(prev.remove);
      this.toastTimers.delete(el);
    }
  }

  private _scheduleToastDismiss(el: HTMLElement) {
    this._clearToastTimer(el);
    el.classList.remove("fade-out");
    const fade = window.setTimeout(() => {
      el.classList.add("fade-out");
      const remove = window.setTimeout(() => {
        this._clearToastTimer(el);
        el.remove();
      }, 220);
      this.toastTimers.set(el, { fade, remove });
    }, 2500);
    this.toastTimers.set(el, { fade });
  }

  toast(msg: string, tone: "info" | "good" | "warn" | "epic" = "info") {
    for (let i = 0; i < this.toastContainer.children.length; i++) {
      const child = this.toastContainer.children[i] as HTMLElement;
      if (child.dataset.toastMsg === msg) {
        child.className = `pixel-toast tone-${tone}`;
        this._scheduleToastDismiss(child);
        return;
      }
    }

    const el = document.createElement("div");
    el.className = `pixel-toast tone-${tone}`;
    el.dataset.toastMsg = msg;
    el.textContent = msg;
    this.toastContainer.appendChild(el);
    while (this.toastContainer.children.length > 2) {
      const oldest = this.toastContainer.firstElementChild as HTMLElement | null;
      if (!oldest) break;
      this._clearToastTimer(oldest);
      oldest.remove();
    }
    this._scheduleToastDismiss(el);
  }

  update() {
    if (!this.game.running) return;
    const p = this.game.player;
    const cdef = getClassDef(p.classId);
    const biomeCfg = BIOME_CONFIGS[this.game.currentBiome];
    const touchMode = isMobileTouchMode() || this.game.mobileMode;

    const hudBtn = this._el("hud-btn-hud");
    if (hudBtn) {
      if (this.lastCompactHudRendered !== this.game.compactHud) {
        this.lastCompactHudRendered = this.game.compactHud;
        hudBtn.classList.toggle("active", this.game.compactHud);
        hudBtn.innerHTML = `${renderPixelIcon("eye", 12)}<span class="hud-sys-lbl">${this.game.compactHud ? "HIỆN" : "HUD"}</span>${renderKeycap("V")}`;
      }
    }
    this._syncFullscreenBtn();

    this._updateHeroAvatarAndWeapon();

    const badge = this._el("hud-class-badge");
    const heroName = sanitizePlayerName(p.name || this.game.pendingPlayerName, DEFAULT_HERO_NAME);
    const titleLabel = this.game.getSelectedTitleLabel();
    const badgeText = heroName === DEFAULT_HERO_NAME ? cdef.vnName : heroName;
    const badgeTitle = `${heroName} · ${cdef.vnName} · LV.${p.level} · ${titleLabel}`;
    const badgeSig = `${badgeText}|${badgeTitle}`;
    if (badge && this.lastBadgeSig !== badgeSig) {
      this.lastBadgeSig = badgeSig;
      badge.textContent = badgeText;
      badge.title = badgeTitle;
      badge.style.color = "#f6eedb";
    }
    if (touchMode && !this.partyCollapseUserToggled && !this.partyCollapsed) {
      this.partyCollapsed = true;
      this._syncPartyCollapseState();
    }
    if (touchMode && !this.questCollapseUserToggled && !this.questCollapsed) {
      this.questCollapsed = true;
      this._syncQuestCollapseState();
    }
    const levelSig = p.level * 1000 + (touchMode ? Math.min(999, p.statPoints) : 0);
    if (this.lastLevelRendered !== levelSig) {
      this.lastLevelRendered = levelSig;
      const lvPill = this._el("hud-level-pill");
      if (lvPill) {
        lvPill.textContent =
          touchMode && p.statPoints > 0 ? `[Lv.${p.level} +${p.statPoints}★]` : `[Lv.${p.level}]`;
      }
    }
    const sessionBadge = this._el("hud-session-badge");
    const saveButton = this._el<HTMLButtonElement>("hud-btn-save");
    if (sessionBadge) {
      const scope = this.game.saveSys.getAccountScope();
      const isGuestScope = Boolean(scope && (scope.startsWith("guest_") || scope.includes(":guest_")));
      const accountLabel = this.game.activeAccountLabel?.trim();
      const acctDisplay = isGuestScope
        ? `KHÁCH · ${heroName}`
        : scope
          ? `TÀI KHOẢN · ${accountLabel || scope}`
          : "GUEST · KHÔNG LƯU VĨNH VIỄN";
      const isAcct = Boolean(scope && !isGuestScope);
      const sessionSig = `${acctDisplay}|${isAcct ? 1 : 0}`;
      if (this.lastSessionSig !== sessionSig) {
        this.lastSessionSig = sessionSig;
        sessionBadge.textContent = acctDisplay;
        sessionBadge.classList.toggle("account-session", isAcct);
      }
    }
    const downedBanner = this._el("hud-downed-banner");
    if (downedBanner) {
      const downedSec = p.downed ? Math.ceil(this.game.downedTimer) : -1;
      const downedSig = `${p.downed ? 1 : 0}|${touchMode ? 1 : 0}|${downedSec}`;
      if (this.lastDownedSig !== downedSig) {
        this.lastDownedSig = downedSig;
        downedBanner.textContent = touchMode
          ? `BẠN ĐÃ GỤC · ĐỒNG ĐỘI CHẠM CỨU · ${Math.ceil(this.game.downedTimer)}S`
          : `BẠN ĐÃ GỤC · ĐỒNG ĐỘI NHẤN [F] ĐỂ CỨU · ${Math.ceil(this.game.downedTimer)}S`;
        downedBanner.classList.toggle("hidden", !p.downed);
      }
    }
    if (saveButton) {
      const isEphemeralGuest = this.game.saveSys.isGuestMode;
      const saveSig = isEphemeralGuest ? "guest" : "acct";
      if (this.lastSaveBtnSig !== saveSig) {
        this.lastSaveBtnSig = saveSig;
        saveButton.disabled = isEphemeralGuest;
        saveButton.innerHTML = `${renderPixelIcon("save", 12)}<span class="hud-sys-lbl">${isEphemeralGuest ? "GUEST" : "LƯU"}</span>`;
        saveButton.title = isEphemeralGuest
          ? "Guest không thể lưu vĩnh viễn; tiến trình chỉ tồn tại trong phiên hiện tại."
          : "Lưu tiến trình vào trình duyệt.";
      }
    }

    const hpPct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100));
    const hpWidth = `${hpPct}%`;
    if (this.lastHpWidth !== hpWidth) {
      this.lastHpWidth = hpWidth;
      const hpFillEl = this._el("hud-hp-fill");
      if (hpFillEl) hpFillEl.style.width = hpWidth;
    }
    const hpText = `${Math.ceil(p.hp)}/${p.maxHp}`;
    if (this.lastHpText !== hpText) {
      this.lastHpText = hpText;
      const hpTextEl = this._el("hud-hp-text");
      if (hpTextEl) hpTextEl.textContent = hpText;
    }
    const isLowHp = (p.hp > 0 && hpPct < 25) || Boolean(p.downed);
    if (this.lastIsLowHp !== isLowHp) {
      this.lastIsLowHp = isLowHp;
      this.heroPlateEl?.classList.toggle("is-low-hp", isLowHp);
      this.hpTrailEl?.parentElement?.classList.toggle("is-low-hp", isLowHp);
    }

    const res = cdef.resource;
    const maxSt = Math.max(1, Math.round(p.maxStamina ?? res.max));
    const stVal = Math.max(0, Math.round(p.stamina ?? maxSt));
    const stPct = Math.max(0, Math.min(100, (stVal / maxSt) * 100));
    const stFillEl = this._el("hud-st-fill");
    if (this.lastResourceClassRendered !== p.classId) {
      this.lastResourceClassRendered = p.classId;
      if (stFillEl) {
        stFillEl.style.background = res.barGradient;
        stFillEl.style.boxShadow = res.barShadow;
      }
      if (this.stTagEl) {
        this.stTagEl.setAttribute("aria-label", `${res.name} (${res.shortTag})`);
        this.stTagEl.title = `${res.name} (${res.shortTag}) · +${res.perLevel}/cấp · Hồi ${res.regenPerSec}/s (1.5× thám hiểm · 2× Làng An Toàn · chạy Làng miễn phí) · ${res.passiveRefundDesc}`;
        this.stTagEl.dataset.resTag = res.shortTag;
        this.stTagEl.dataset.classId = p.classId;
        this.stTagEl.style.setProperty("--res-color", res.color);
      }
      if (this.stBarWrapEl) {
        this.stBarWrapEl.dataset.resourceName = res.name;
        this.stBarWrapEl.dataset.resourceTag = res.shortTag;
        this.stBarWrapEl.style.setProperty("--res-color", res.color);
      }
    }
    const stWidth = `${stPct}%`;
    if (this.lastStWidth !== stWidth) {
      this.lastStWidth = stWidth;
      if (stFillEl) stFillEl.style.width = stWidth;
    }
    const stText = `${res.shortTag} · ${stVal}/${maxSt}`;
    if (this.lastStText !== stText) {
      this.lastStText = stText;
      const stTextEl = this._el("hud-st-text");
      if (stTextEl) stTextEl.textContent = stText;
    }
    if (this.stBarWrapEl) {
      const lowResThresh = Math.min(
        computeEffectiveResourceCost(res.costs.dash, p.staminaCostPct),
        computeEffectiveResourceCost(res.costs.skillE, p.staminaCostPct)
      );
      const isLowRes = stVal < lowResThresh;
      const tinkerBoost = p.classId === "pixel_tinker" && Boolean(p.tinkerTurretHaste);
      const resBarSig = `${p.classId}|${stVal}/${maxSt}|${isLowRes ? 1 : 0}|${tinkerBoost ? 1 : 0}`;
      if (this.lastResBarSig !== resBarSig) {
        this.lastResBarSig = resBarSig;
        this.stBarWrapEl.classList.toggle("is-low-res", isLowRes);
        this.stBarWrapEl.classList.toggle("is-boosted-regen", tinkerBoost);
        this.stBarWrapEl.title =
          `${res.name} (${res.shortTag}): ${stVal}/${maxSt} (+${res.perLevel}/cấp) · Hồi ${
            tinkerBoost ? `${Math.round(res.regenPerSec * 1.4)}/s (+40% gần Trụ)` : `${res.regenPerSec}/s`
          } · Đi bộ = 0 · Chạy Làng = 0 · ${res.passiveRefundDesc}`;
      }
    }

    const xpPct = Math.max(0, Math.min(100, (p.xp / Math.max(1, p.xpNext)) * 100));
    const xpWidth = `${xpPct}%`;
    if (this.lastXpWidth !== xpWidth) {
      this.lastXpWidth = xpWidth;
      const xpFillEl = this._el("hud-xp-fill");
      if (xpFillEl) xpFillEl.style.width = xpWidth;
    }
    const xpText = `${p.xp}/${p.xpNext}`;
    if (this.lastXpText !== xpText) {
      this.lastXpText = xpText;
      const xpTextEl = this._el("hud-xp-text");
      if (xpTextEl) xpTextEl.textContent = xpText;
    }

    if (this.lastGoldRendered !== this.game.inv.gold) {
      this.lastGoldRendered = this.game.inv.gold;
      const goldEl = this._el("hud-gold");
      if (goldEl) {
        goldEl.innerHTML = `${renderPixelIcon("coin", 12)}<span>${this.game.inv.gold} G</span><span class="hud-gold-hint" aria-hidden="true">?</span>`;
      }
      if (this.goldGuideOpen) {
        this._renderGoldGuide();
      }
    }
    const expMap = Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, this.game.currentMapId)
      ? EXPANSION_MAPS[this.game.currentMapId as ExpansionMapId]
      : null;
    const biomeTitle = expMap
      ? expMap.name
      : biomeCfg.name
          .toLowerCase()
          .replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
    const dojoBiomeTitle = this.game.inTutorialDojo ? "SÂN TẬP KHỞI NGUYÊN" : biomeTitle;
    if (this.lastRegionNameRendered !== dojoBiomeTitle) {
      this.lastRegionNameRendered = dojoBiomeTitle;
      const regionBannerEl = this._el("hud-minimap-region");
      if (regionBannerEl) regionBannerEl.textContent = dojoBiomeTitle;
    }
    const biomeText = this.game.inTutorialDojo
      ? "⚔ SÂN TẬP KHỞI NGUYÊN (THỰC HÀNH)"
      : expMap
        ? `${expMap.name.toUpperCase()} (LV ${expMap.enemyLevelRange[0]}–${expMap.enemyLevelRange[1]})`
        : `${biomeCfg.name} (${biomeCfg.levelRange})`;
    if (this.lastBiomeText !== biomeText) {
      this.lastBiomeText = biomeText;
      const biomeEl = this._el("hud-biome");
      if (biomeEl) biomeEl.textContent = biomeText;
    }
    const restoreText = `Màu: ${this.game.colorSys.getProgressPct()}% · Trụ ${this.game.colorSys.unlockedWaypoints.size}/${WAYPOINTS.length} · Bia Ký ${this.game.discoveredLore.size}/${LORE_TABLETS.length}`;
    if (this.lastRestoreText !== restoreText) {
      this.lastRestoreText = restoreText;
      const restoreEl = this._el("hud-restore");
      if (restoreEl) restoreEl.textContent = restoreText;
    }
    const goalEl = this._el("hud-goal-line");
    if (goalEl) {
      const goal = this.game.getMicroGoal();
      const goalSig = `${goal.text}|${goal.current}|${goal.target}`;
      if (this.lastGoalSig !== goalSig) {
        this.lastGoalSig = goalSig;
        goalEl.innerHTML = `MỤC TIÊU · ${escapeHtml(goal.text)} ${goal.current}/${goal.target}<span class="pc-keybind-hint"> · [J]</span>`;
      }
    }
    const trialEl = this._el("hud-trial-banner");
    if (trialEl) {
      const trialActive = Boolean(this.game.activeTrial);
      const trialText = this.game.getActiveTrialHudText();
      const trialSig = `${trialActive ? 1 : 0}|${trialText}`;
      if (this.lastTrialSig !== trialSig) {
        this.lastTrialSig = trialSig;
        trialEl.textContent = trialText;
        trialEl.classList.toggle("hidden", !trialActive);
      }
    }

    // Stat Points pulsing button + Active buffs / Class / Weapon Infusion / Counter status
    const statPtsBtn = this._el("hud-stat-pts-btn");
    if (statPtsBtn) {
      const ptsSig = p.statPoints > 0 ? p.statPoints : 0;
      if (this.lastStatPtsRendered !== ptsSig) {
        this.lastStatPtsRendered = ptsSig;
        statPtsBtn.classList.toggle("hidden", ptsSig <= 0);
        if (ptsSig > 0) {
          statPtsBtn.innerHTML = `✨ +${ptsSig} ĐIỂM TIỀM NĂNG <span class="pc-keybind-hint">[I]</span>`;
        }
      }
    }

    const wpn = this.game.inv.getValidEquippedWeapon(p.classId);
    const extraBits = this.statusBitsScratch;
    extraBits.length = 0;
    if (!wpn) {
      extraBits.push(`<span class="hud-unarmed-pill">✊ TAY KHÔNG</span>`);
    }
    if (p.classId === "chroma_mage") {
      const el = ELEMENT_LABELS[p.elementIdx % ELEMENT_LABELS.length];
      extraBits.push(`<span style="color:${el.color}">Hệ: ${el.name}</span>`);
    } else if (p.classId === "pixel_tinker") {
      extraBits.push(`<span style="color:#44ee88">Trụ: ${this.game.turrets.length}/2</span>`);
    } else if (p.classId === "chroma_ranger") {
      if ((p.rangerReloadTimer ?? 0) > 0) {
        extraBits.push(`<span style="color:#ffe066">⟳ NẠP NỎ ${p.rangerReloadTimer!.toFixed(1)}s</span>`);
      } else if ((p.rangerMaxAmmo ?? 0) > 0) {
        extraBits.push(`<span style="color:#ffe066">Nỏ: ${p.rangerAmmo ?? 0}/${p.rangerMaxAmmo} [R]</span>`);
      }
      if ((p.precisionCombo ?? 0) > 0) {
        extraBits.push(`<span style="color:#38e89e">🎯 Chính Xác: ${p.precisionCombo}/6</span>`);
      }
      if ((p.chromaticHuntTime ?? 0) > 0) {
        extraBits.push(`<span style="color:#ff66d8">★ SĂN MỒI ${Math.ceil(p.chromaticHuntTime!)}s</span>`);
      }
      if ((p.quiverHasteTime ?? 0) > 0) {
        extraBits.push(`<span style="color:#ff88f2">ASPD+30% (${Math.ceil(p.quiverHasteTime!)}s)</span>`);
      }
    }

    if (wpn && wpn.enhanceLevel > 0) {
      const inf = wpn.enhanceLevel >= 5 && wpn.infusedElement ? ` [${ELEMENT_DISPLAY[wpn.infusedElement].label}]` : "";
      extraBits.push(`<span style="color:#ffe066">VK +${wpn.enhanceLevel}${inf}</span>`);
    }
    if (p.chromaCounterTimer > 0) {
      extraBits.push(`<span style="color:#ffe066">★ PHẢN KÍCH!</span>`);
    }
    if (p.totemSurgeElement && p.totemSurgeTimer > 0) {
      const tm = ELEMENT_META[p.totemSurgeElement];
      extraBits.push(`<span style="color:${tm.color}">⚡ TRỤ ${tm.shortLabel} (${Math.ceil(p.totemSurgeTimer)}s)</span>`);
    }
    if (p.tectonicChargeBonus) {
      extraBits.push(`<span style="color:#ff9933">★ ĐỊA CHẤN TỤ +35%</span>`);
    }
    if (p.chromaBloomBonusTime > 0) {
      extraBits.push(`<span style="color:#ff66c4">NỞ RỘ +15% ELEM</span>`);
    }
    if (p.chromaGustTime > 0) {
      extraBits.push(`<span style="color:#5ef2d6">GIÓ +18% (${Math.ceil(p.chromaGustTime)}s)</span>`);
    }
    if (p.coatingTime > 0) {
      const coatLbl = p.coatingElement ? ELEMENT_META[p.coatingElement].shortLabel : "QUANG PHỔ";
      extraBits.push(`<span style="color:#ff66d8">PHỦ ${coatLbl} (${Math.ceil(p.coatingTime)}s)</span>`);
    }
    if (p.atkBuffTime > 0) {
      extraBits.push(`<span style="color:#ffee44">ATK+${Math.round((p.atkBuffPct || 0.3) * 100)}% (${Math.ceil(p.atkBuffTime)}s)</span>`);
    }
    if (p.speedBuffTime > 0) {
      extraBits.push(`<span style="color:#44ee88">SPD+${Math.round((p.speedBuffPct || 0.28) * 100)}% (${Math.ceil(p.speedBuffTime)}s)</span>`);
    }
    if (p.aegisTime > 0) {
      extraBits.push(`<span style="color:#5ef2ff">AEGIS -${Math.round((p.defBuffPct || 0.35) * 100)}% (${Math.ceil(p.aegisTime)}s)</span>`);
    }
    if (p.bleachDebuffTime > 0) {
      extraBits.push(`<span style="color:#b8c2d6">PHAI SẮC (${Math.ceil(p.bleachDebuffTime)}s)</span>`);
    }
    const nextStatusHtml = extraBits.join(`<span style="color:#6d78a0">·</span>`);
    if (this.lastStatusHtml !== nextStatusHtml) {
      this.lastStatusHtml = nextStatusHtml;
      const statusEl = this._el("hud-status-line");
      if (statusEl) statusEl.innerHTML = nextStatusHtml;
    }

    // LiveOps unread / unclaimed badges sync (Mailbox [L], Attendance [O], Events [N])
    const gCounts = this.game as unknown as {
      mailboxUnreadCount?: number;
      mailboxUnclaimedCount?: number;
      mailboxClaimableCount?: number;
      attendanceAvailableCount?: number;
      eventClaimableCount?: number;
    };
    const badgeCount = Math.max(
      gCounts.mailboxUnreadCount ?? 0,
      gCounts.mailboxUnclaimedCount ?? 0,
      gCounts.mailboxClaimableCount ?? 0
    );
    if (this.lastMailBadgeCount !== badgeCount) {
      this.lastMailBadgeCount = badgeCount;
      const mailBadge = this._el("hud-mail-badge");
      const mailBtn = this._el("hud-btn-mail");
      if (mailBadge) {
        mailBadge.classList.toggle("hidden", badgeCount <= 0);
        if (badgeCount > 0) mailBadge.textContent = badgeCount > 99 ? "99+" : String(badgeCount);
      }
      mailBtn?.classList.toggle("has-unread", badgeCount > 0);
      mailBtn?.classList.toggle("has-alert", badgeCount > 0);

      const legacyMailboxBadge = this._el("hud-mailbox-badge");
      const legacyMailboxBtn = this._el("hud-btn-mailbox");
      if (legacyMailboxBadge) {
        legacyMailboxBadge.classList.toggle("hidden", badgeCount <= 0);
        if (badgeCount > 0) legacyMailboxBadge.textContent = badgeCount > 99 ? "99+" : String(badgeCount);
      }
      legacyMailboxBtn?.classList.toggle("has-alert", badgeCount > 0);
    }

    const attCount = gCounts.attendanceAvailableCount ?? 0;
    if (this.lastAttBadgeCount !== attCount) {
      this.lastAttBadgeCount = attCount;
      const attBtn = this._el("hud-btn-attendance");
      const attBadge = this._el("hud-attendance-badge");
      if (attBadge) {
        attBadge.textContent = attCount > 0 ? String(attCount) : "";
        attBadge.classList.toggle("hidden", attCount <= 0);
      }
      attBtn?.classList.toggle("has-alert", attCount > 0);
    }

    const evCount = gCounts.eventClaimableCount ?? 0;
    if (this.lastEvBadgeCount !== evCount) {
      this.lastEvBadgeCount = evCount;
      const evBtn = this._el("hud-btn-events");
      const evBadge = this._el("hud-events-badge");
      if (evBadge) {
        evBadge.textContent = evCount > 99 ? "99+" : evCount > 0 ? String(evCount) : "";
        evBadge.classList.toggle("hidden", evCount <= 0);
      }
      evBtn?.classList.toggle("has-alert", evCount > 0);
    }

    const showMenuDot = badgeCount + attCount + evCount > 0;
    if (this.lastMenuDotVisible !== showMenuDot) {
      this.lastMenuDotVisible = showMenuDot;
      const menuDotEl = this._el("hud-menu-alert-dot");
      if (menuDotEl) {
        menuDotEl.classList.toggle("hidden", !showMenuDot);
      }
    }

    // Active buffs/class status squares above the main hotbar (#hud-buff-strip)
    const buffStripEl = this._el("hud-buff-strip");
    if (buffStripEl) {
      const buffEntries = this.buffEntriesScratch;
      buffEntries.length = 0;
      if (p.atkBuffTime > 0) {
        buffEntries.push({
          icon: "sword",
          countTxt: `${Math.ceil(p.atkBuffTime)}`,
          color: "#ff724c",
          title: `Tăng Công +${Math.round((p.atkBuffPct || 0.3) * 100)}% (${Math.ceil(p.atkBuffTime)}s)`,
        });
      }
      if (p.aegisTime > 0) {
        buffEntries.push({
          icon: "shield",
          countTxt: `${Math.ceil(p.aegisTime)}`,
          color: "#5ef2ff",
          title: `Khiên Hộ Thể -${Math.round((p.defBuffPct || 0.35) * 100)}% (${Math.ceil(p.aegisTime)}s)`,
        });
      }
      if (p.speedBuffTime > 0) {
        buffEntries.push({
          icon: "boots",
          countTxt: `${Math.ceil(p.speedBuffTime)}`,
          color: "#44ee88",
          title: `Tăng Tốc +${Math.round((p.speedBuffPct || 0.28) * 100)}% (${Math.ceil(p.speedBuffTime)}s)`,
        });
      }
      if (p.coatingTime > 0) {
        const coatLbl = p.coatingElement ? ELEMENT_META[p.coatingElement].shortLabel : "QUANG PHỔ";
        buffEntries.push({
          icon: "spark",
          countTxt: `${Math.ceil(p.coatingTime)}`,
          color: "#ff66d8",
          title: `Phủ ${coatLbl} (${Math.ceil(p.coatingTime)}s)`,
        });
      }
      if (p.totemSurgeElement && p.totemSurgeTimer > 0) {
        const tm = ELEMENT_META[p.totemSurgeElement];
        buffEntries.push({
          icon: "compass",
          countTxt: `${Math.ceil(p.totemSurgeTimer)}`,
          color: tm.color,
          title: `Trụ ${tm.shortLabel} (${Math.ceil(p.totemSurgeTimer)}s)`,
        });
      }
      if (p.chromaBloomBonusTime > 0) {
        buffEntries.push({
          icon: "heart",
          countTxt: `${Math.ceil(p.chromaBloomBonusTime)}`,
          color: "#ff99cc",
          title: `Nở Rộ +15% Nguyên Tố (${Math.ceil(p.chromaBloomBonusTime)}s)`,
        });
      }
      if (p.chromaGustTime > 0) {
        buffEntries.push({
          icon: "wiki",
          countTxt: `${Math.ceil(p.chromaGustTime)}`,
          color: "#5ef2d6",
          title: `Gió Sắc Độ +18% (${Math.ceil(p.chromaGustTime)}s)`,
        });
      }
      if ((p.goldBuffTime ?? 0) > 0) {
        buffEntries.push({
          icon: "coin",
          countTxt: `${Math.ceil(p.goldBuffTime ?? 0)}`,
          color: "#ffe066",
          title: `Chúc Phúc Săn Báu +${Math.round((p.goldBuffPct ?? 0.25) * 100)}% Vàng rơi (${Math.ceil(p.goldBuffTime ?? 0)}s)`,
        });
      }
      if (p.bleachDebuffTime > 0) {
        buffEntries.push({
          icon: "skull",
          countTxt: `${Math.ceil(p.bleachDebuffTime)}`,
          color: "#b8c2d6",
          title: `Phai Sắc (${Math.ceil(p.bleachDebuffTime)}s)`,
        });
      }
      let buffSig = "";
      const maxBuffs = Math.min(4, buffEntries.length);
      for (let i = 0; i < maxBuffs; i++) {
        const b = buffEntries[i]!;
        buffSig += `${i > 0 ? "|" : ""}${b.icon}:${b.countTxt}:${b.color}`;
      }
      if (this.lastBuffSig !== buffSig) {
        this.lastBuffSig = buffSig;
        this.cachedTipSlotRect = null;
        const slots = buffStripEl.querySelectorAll<HTMLElement>(".hud-buff-sq");
        slots.forEach((sq, idx) => {
          const b = buffEntries[idx];
          if (b) {
            sq.classList.add("has-buff");
            sq.style.setProperty("--buff-color", b.color);
            sq.title = b.title;
            sq.innerHTML = `${renderPixelIcon(b.icon, 20, "hud-buff-svg")}<span class="mini-sq-count">${b.countTxt}</span>`;
          } else {
            sq.classList.remove("has-buff");
            sq.style.removeProperty("--buff-color");
            sq.title = "Ô hiệu ứng trống";
            sq.innerHTML = "";
          }
        });
      }
    }

    // Optional [F3] Performance Telemetry Overlay
    const perfEl = this._el("hud-perf-overlay");
    if (perfEl) {
      if (this.lastPerfVisible !== this.game.showPerfOverlay) {
        this.lastPerfVisible = this.game.showPerfOverlay;
        perfEl.classList.toggle("hidden", !this.game.showPerfOverlay);
      }
      if (this.game.showPerfOverlay) {
        const snap = this.game.perfMonitor.getSnapshot({
          enemies: this.game.spawner.enemies.length,
          projectiles: this.game.projectiles.length,
          vfxActive: this.game.vfx.liveCount ?? 0,
        });
        const memTxt = snap.heapUsedMb !== null ? ` · RAM ${snap.heapUsedMb}MB` : "";
        const perfTxt =
          `FPS ${snap.fps} · ${snap.avgFrameMs}ms (p95 ${snap.p95FrameMs}ms)${memTxt} · Mob ${snap.enemies} · Proj ${snap.projectiles}`;
        if (this.lastPerfText !== perfTxt) {
          this.lastPerfText = perfTxt;
          perfEl.textContent = perfTxt;
        }
      }
    }

    // Sync live Tutorial Dojo focus attribute on body so CSS pulses the exact required button & dims locked ones!
    if (typeof document !== "undefined" && document.body) {
      const inDojo = Boolean(!this.game.cinemaMode && this.game.inTutorialDojo && this.game.tutorialActive);
      const focusVal = inDojo ? this.game.getTutorialFocus() : "";
      const dojoSig = `${inDojo ? 1 : 0}|${focusVal}`;
      if (this.lastDojoFocusSig !== dojoSig) {
        this.lastDojoFocusSig = dojoSig;
        document.body.classList.toggle("is-tutorial-dojo", inDojo);
        if (inDojo) {
          document.body.dataset.tutFocus = focusVal;
        } else if (document.body.dataset.tutFocus) {
          delete document.body.dataset.tutFocus;
        }
      }
    }

    // Sleek Action-Only Beginner Prompt Bar (NO walls of text — giant keycap/button + 3-5 word verb + progress dots!)
    if (this.tutorialBannerEl) {
      const bossActive = Boolean(this.game.getActiveBoss());
      const stepDef = BEGINNER_PRACTICE_STEPS[this.game.tutorialStep];
      if (!this.game.cinemaMode && this.game.tutorialActive && stepDef && !bossActive) {
        if (this.lastTutorialVisible !== true) {
          this.lastTutorialVisible = true;
          this.tutorialBannerEl.classList.remove("hidden");
        }
        const isTouchUi = touchMode;
        const inDojo = this.game.inTutorialDojo;
        const subPhase = this.game.tutorialDojoSubPhase;
        const stepKey = `${this.game.tutorialStep}:${subPhase}:${this.game.tutorialComboHits}:${inDojo}:${isTouchUi}`;
        if (this.lastTutorialStepKey !== stepKey) {
          this.lastTutorialStepKey = stepKey;
          let badgeText = isTouchUi ? (stepDef.touchGoalText ?? stepDef.keyBadge) : stepDef.keyBadge;
          let actionVerb = isTouchUi
            ? stripPcKeybindTags(stepDef.touchInstruction ?? stepDef.desc)
            : stepDef.desc;

          if (stepDef.id === "combo3") {
            const hits = Math.min(3, this.game.tutorialComboHits);
            actionVerb = `Đánh Mộc Nhân (${hits}/3)`;
          } else if (stepDef.id === "world_ui" && inDojo) {
            if (subPhase === "potion") {
              badgeText = isTouchUi ? "🧪 HỒI MÁU" : "1";
              actionVerb = isTouchUi ? "Chạm 🧪 uống Bình Máu" : "Bấm [1] uống Bình Máu";
            } else if (subPhase === "sparring") {
              badgeText = isTouchUi ? "⚔ + ⚡" : "LMB + E";
              actionVerb = "Hạ Slime Tập Sự!";
            } else {
              badgeText = isTouchUi ? "🌀 / 🖐" : "F / ĐI VÀO";
              actionVerb = "Bước vào Cổng về Thị Trấn!";
            }
          }

          const dotsHtml = BEGINNER_PRACTICE_STEPS.map((_, idx) => {
            const cls =
              idx < this.game.tutorialStep
                ? "tut-dot done"
                : idx === this.game.tutorialStep
                  ? "tut-dot active"
                  : "tut-dot";
            return `<span class="${cls}"></span>`;
          }).join("");

          this.tutorialBannerEl.innerHTML = `
            <div class="tut-action-bar">
              <span class="tut-action-badge">${escapeHtml(badgeText)}</span>
              <span class="tut-action-verb">${escapeHtml(actionVerb)}</span>
              <span class="tut-dots" aria-label="Bước ${this.game.tutorialStep + 1}/${BEGINNER_PRACTICE_STEPS.length}">${dotsHtml}</span>
              <button id="hud-tut-skip" class="hud-mini-btn tut-skip-btn" data-touch-target title="Bỏ qua vào Thị Trấn">Bỏ qua ⏭</button>
            </div>
          `;
          this.tutorialBannerEl.querySelector("#hud-tut-skip")?.addEventListener("click", () => {
            sfx.playUiClick();
            this.game.skipGuidedTutorial();
          });
        }
      } else {
        if (this.lastTutorialVisible !== false) {
          this.lastTutorialVisible = false;
          this.tutorialBannerEl.classList.add("hidden");
          this.tutorialBannerEl.classList.remove("warn-step");
        }
        this.lastTutorialStepKey = "";
      }
    }

    // Boss HP Bar + Phase + Bleach Shield + Territory Lock Tag
    const boss = this.game.getActiveBoss();
    const bossBox = this._el("hud-boss-bar");
    const shieldWrap = this._el("hud-boss-shield-wrap");
    const lockTag = this._el("hud-boss-lock-tag");
    const bossShown = Boolean(boss);
    const coopActBannerActive = Boolean(
      this.game.coopActivities.state && this.game.coopActivities.state.status === "active"
    );
    const hasBossOrActBar = bossShown || coopActBannerActive;
    if (this.lastHasBossOrActBar !== hasBossOrActBar) {
      this.lastHasBossOrActBar = hasBossOrActBar;
      if (typeof document !== "undefined" && document.body) {
        document.body.classList.toggle("has-boss-bar", hasBossOrActBar);
      }
    }
    if (this.lastBossVisible !== bossShown) {
      this.lastBossVisible = bossShown;
      this.toastContainer.classList.toggle("boss-up", bossShown);
      if (bossShown) {
        bossBox?.classList.remove("hidden");
      } else {
        bossBox?.classList.add("hidden");
        lockTag?.classList.add("hidden");
        this.lastBossLockSig = null;
      }
    }
    let bossHpPctForTrail: number | null = null;
    if (boss) {
      const bdef = ENEMIES[boss.defId];
      const rawBossName = bdef?.name ?? "BOSS";
      const bossTitleSig = `${rawBossName}|${boss.level}|${boss.phase}`;
      if (this.lastBossTitleSig !== bossTitleSig) {
        this.lastBossTitleSig = bossTitleSig;
        const bossNameEl = this._el("hud-boss-name");
        if (bossNameEl) {
          const titleInfo = compactBossTitle(rawBossName, 36);
          bossNameEl.classList.toggle("is-compact", titleInfo.compact);
          bossNameEl.innerHTML =
            `<span class="boss-title-text" title="${escapeHtml(rawBossName)}">${escapeHtml(titleInfo.text)}</span> ` +
            `<span class="boss-meta-pills"><span class="boss-lv-pill">LV.${boss.level}</span> <span class="boss-phase-pill">PHASE ${boss.phase}</span></span>`;
        }
      }
      const bpct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
      bossHpPctForTrail = bpct;
      const bossFillWidth = `${bpct}%`;
      if (this.lastBossFillWidth !== bossFillWidth) {
        this.lastBossFillWidth = bossFillWidth;
        const bossFillEl = this._el("hud-boss-fill");
        if (bossFillEl) bossFillEl.style.width = bossFillWidth;
      }
      const bossHpText = `${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`;
      if (this.lastBossHpText !== bossHpText) {
        this.lastBossHpText = bossHpText;
        const bossHpEl = this._el("hud-boss-hp");
        if (bossHpEl) bossHpEl.textContent = bossHpText;
      }

      const lock = this.game.activeBossLock;
      if (lockTag) {
        const lockSig = lock ? `1|${lock.bossName}` : "0";
        if (this.lastBossLockSig !== lockSig) {
          this.lastBossLockSig = lockSig;
          lockTag.classList.toggle("hidden", !lock);
          if (lock) {
            lockTag.textContent = `🔒 LÃNH ĐỊA ${lock.bossName} PHONG ẤN — KHÔNG THỂ THOÁT`;
          }
        }
      }

      if (shieldWrap) {
        const shieldFill = this._el("hud-boss-shield-fill");
        const shieldLbl = this._el("hud-boss-shield-lbl");
        let shieldSig = "hidden";
        let shieldW = "";
        let shieldBg = "";
        let shieldText = "";
        if (boss.totemChannelTimer > 0 && this.game.spawner.arenaTotems.length > 0) {
          const lit = this.game.spawner.arenaTotems.filter((t) => t.lit).length;
          const nextTotem = this.game.spawner.arenaTotems.find((t) => !t.lit);
          shieldW = `${Math.min(100, (boss.totemChannelTimer / 12) * 100)}%`;
          shieldBg = "#c266ff";
          shieldText =
            boss.phase >= 3 && nextTotem
              ? `⚡ TRỤ ${nextTotem.element.toUpperCase()} · ĐÚNG HỆ (${lit}/2)`
              : `⚡ THẮP TRỤ NGUYÊN TỐ ${lit}/2 (${boss.totemChannelTimer.toFixed(1)}s)`;
          shieldSig = `totem|${shieldW}|${shieldText}`;
        } else if (boss.bleachShield > 0 && boss.maxBleachShield > 0) {
          const spct = Math.max(0, Math.min(100, (boss.bleachShield / boss.maxBleachShield) * 100));
          shieldW = `${spct}%`;
          shieldBg = "#9fb6d6";
          shieldText = `GIÁP NHIỄU TRẮNG ${Math.ceil(boss.bleachShield)}/${boss.maxBleachShield}`;
          shieldSig = `bleach|${shieldW}|${shieldText}`;
        } else if (boss.vulnTime > 0) {
          shieldW = "100%";
          shieldBg = "#ffe066";
          shieldText = `★ VỠ GIÁP (+38% DMG · ${boss.vulnTime.toFixed(1)}s)`;
          shieldSig = `vuln|${shieldText}`;
        }
        if (this.lastBossShieldSig !== shieldSig) {
          this.lastBossShieldSig = shieldSig;
          if (shieldSig === "hidden") {
            shieldWrap.classList.add("hidden");
          } else {
            shieldWrap.classList.remove("hidden");
            if (shieldFill) {
              shieldFill.style.width = shieldW;
              shieldFill.style.background = shieldBg;
            }
            if (shieldLbl) shieldLbl.textContent = shieldText;
          }
        }
      }
    }

    // Run 60FPS Delayed Damage Trail update for Hero HP & Boss HP
    this._updateDamageTrails(hpPct, bossHpPctForTrail);

    // Quest Tracker (Right Panel — numbered 1. 2. 3.)
    const guide = this._el("hud-objective-guide");
    const guideTarget = this.game.getQuestGuideTarget();
    const showGuide = Boolean(guide && guideTarget);
    if (this.lastGuideVisible !== showGuide) {
      this.lastGuideVisible = showGuide;
      guide?.classList.toggle("hidden", !showGuide);
    }
    if (guide && guideTarget) {
      const distText = `${Math.round(Math.hypot(guideTarget.x - p.x, guideTarget.y - p.y) / TILE_SIZE)} ô`;
      const angle = Math.atan2(guideTarget.y - p.y, guideTarget.x - p.x);
      const rotStr = `rotate(${angle * (180 / Math.PI)}deg)`;
      const guideSig = `${guideTarget.label}|${distText}|${rotStr}`;
      if (this.lastGuideSig !== guideSig) {
        this.lastGuideSig = guideSig;
        const lblEl = this._el("hud-guide-label");
        const distEl = this._el("hud-guide-distance");
        const arrowEl = this._el("hud-guide-arrow");
        if (lblEl) lblEl.textContent = guideTarget.label;
        if (distEl) distEl.textContent = distText;
        if (arrowEl) arrowEl.style.transform = rotStr;
      }
    }

    const tracker = this._el("hud-quest-list")!;
    const tracked = this.game.quests.getTrackedQuests();
    let questSig = `${touchMode ? 1 : 0}`;
    const maxTracked = Math.min(3, tracked.length);
    for (let i = 0; i < maxTracked; i++) {
      const { def, progress } = tracked[i]!;
      questSig += `|${def.id}:${progress.state}:`;
      for (let j = 0; j < def.objectives.length; j++) {
        if (j > 0) questSig += ",";
        questSig += progress.counts[def.objectives[j]!.id] ?? 0;
      }
    }
    if (this.lastQuestSig !== questSig) {
      this.lastQuestSig = questSig;
      if (tracked.length === 0) {
        tracker.innerHTML = touchMode
          ? `<div class="qt-empty">Chạm tiêu đề để mở Biên Niên Sử.</div>`
          : `<div class="qt-empty">Nhấn <b style="color:#ffd875">[J]</b> để xem Biên Niên Sử.</div>`;
      } else {
        let trackerHtml = "";
        for (let idx = 0; idx < maxTracked; idx++) {
          const { def, progress } = tracked[idx]!;
          const ready = progress.state === "completable";
          let objs = "";
          if (!ready) {
            for (let j = 0; j < def.objectives.length; j++) {
              const o = def.objectives[j]!;
              const cur = progress.counts[o.id] ?? 0;
              objs += `<div class="qt-obj ${cur >= o.required ? "done" : ""}">${escapeHtml(o.label)} ${cur}/${o.required}</div>`;
            }
          }
          trackerHtml += `
            <div class="qt-item ${ready ? "ready" : ""}">
              <div class="qt-title"><span class="qt-num" aria-hidden="true">${idx + 1}. </span><span class="qt-title-txt">${escapeHtml(def.title)}</span></div>
              ${ready ? `<div class="qt-ready-note">★ Sẵn sàng trả nhiệm vụ cho NPC!</div>` : objs}
            </div>
          `;
        }
        tracker.innerHTML = trackerHtml;
      }
    }

    // Pixel Backpack & Seasonal Gacha Chest Buttons (top mini row)
    const bpTier = this.game.inv.backpackTier;
    const bagIconKey = bpTier > 0 ? `ui_backpack_t${Math.min(4, bpTier)}` : "ui_backpack";
    this._paintCodixelCanvas("bag-slot-icon", bagIconKey);
    const bagLen = this.game.inv.bag.length;
    if (this.lastBagCountRendered !== bagLen) {
      this.lastBagCountRendered = bagLen;
      const bagCountEl = this._el("bag-slot-count");
      if (bagCountEl) bagCountEl.textContent = `${bagLen}`;
    }
    if (this.lastBagPtsRendered !== p.statPoints) {
      this.lastBagPtsRendered = p.statPoints;
      const bagPtsEl = this._el("bag-slot-pts");
      if (bagPtsEl) {
        bagPtsEl.classList.toggle("hidden", p.statPoints <= 0);
        if (p.statPoints > 0) bagPtsEl.textContent = `+${p.statPoints}`;
      }
    }

    this._paintCodixelCanvas("gacha-slot-icon", "ui_gacha_chest");
    let totalGachaKeys = 0;
    for (let i = 0; i < GACHA_BANNERS.length; i++) {
      totalGachaKeys += this.game.inv.countItem(GACHA_BANNERS[i]!.keyItemId);
    }
    if (this.lastGachaKeysRendered !== totalGachaKeys) {
      this.lastGachaKeysRendered = totalGachaKeys;
      const gachaCntEl = this._el("gacha-slot-count");
      if (gachaCntEl) gachaCntEl.textContent = `${totalGachaKeys}`;
      this._el("slot-gacha")?.classList.toggle("has-keys", totalGachaKeys > 0);
      this._el("hud-btn-gacha")?.classList.toggle("has-keys", totalGachaKeys > 0);
    }
    const hasStatPts = p.statPoints > 0;
    if (this.lastHasStatPtsRendered !== hasStatPts) {
      this.lastHasStatPtsRendered = hasStatPts;
      this._el("hud-btn-bag")?.classList.toggle("has-stat-pts", hasStatPts);
    }

    if (this.game.activeModal !== null && document.body.classList.contains("mobile-menu-open")) {
      this._setMobileMenuOpen(false);
    }
    if (this.game.activeModal !== null && this.goldGuideOpen) {
      this.goldGuideOpen = false;
      this._el("hud-gold")?.setAttribute("aria-expanded", "false");
      this.goldGuideEl?.classList.add("hidden");
    }
    const mobileMenuBadge = this._el("hud-mobile-menu-badge");
    if (mobileMenuBadge) {
      const hasMail = !this._el("hud-mail-badge")?.classList.contains("hidden");
      const hasAtt = !this._el("hud-attendance-badge")?.classList.contains("hidden");
      const hasEv = !this._el("hud-events-badge")?.classList.contains("hidden");
      const showDot = (hasMail || hasAtt || hasEv || totalGachaKeys > 0) && !document.body.classList.contains("mobile-menu-open");
      if (this.lastMobileMenuDotVisible !== showDot) {
        this.lastMobileMenuDotVisible = showDot;
        mobileMenuBadge.classList.toggle("hidden", !showDot);
      }
    }

    // Weapon-Driven Pixel Skill Icon Bar:
    const eqWeapon = this.game.inv.getValidEquippedWeapon(p.classId);
    const weaponSkill =
      this.game.inv.getActiveWeaponSkillDef(p.classId) ??
      (eqWeapon ? getWeaponSkillForItem(eqWeapon.defId) : null);
    const skillSet = CLASS_SKILL_ICONS[p.classId] ?? CLASS_SKILL_ICONS.prism_knight;

    if (p.classId === "chroma_ranger" && eqWeapon && ITEMS[eqWeapon.defId]) {
      const lmbCv = this._el<HTMLCanvasElement>("skill-lmb-icon");
      const wpnSig = `ranger:${eqWeapon.defId}`;
      if (lmbCv && this.cachedSkillIcons["skill-lmb-icon"] !== wpnSig) {
        const lctx = lmbCv.getContext("2d");
        if (lctx) {
          lctx.clearRect(0, 0, lmbCv.width, lmbCv.height);
          drawItemIcon(lctx, ITEMS[eqWeapon.defId], 0, 0, lmbCv.width);
          this.cachedSkillIcons["skill-lmb-icon"] = wpnSig;
        }
      }
    } else {
      this._paintCodixelCanvas("skill-lmb-icon", eqWeapon ? skillSet.lmb : "skill_unarmed");
    }
    this._paintCodixelCanvas("skill-e-icon", weaponSkill ? weaponSkill.iconKey : skillSet.skill);
    this._paintCodixelCanvas("skill-q-icon", skillSet.ult);
    this._paintCodixelCanvas("skill-dash-icon", "skill_dash");

    const lmbSub = this._el("skill-lmb-sub");
    if (lmbSub) {
      let badgeTxt = "";
      if (p.classId === "chroma_ranger") {
        if ((p.rangerReloadTimer ?? 0) > 0) badgeTxt = "⟳";
        else if ((p.rangerMaxAmmo ?? 0) > 0) badgeTxt = `${p.rangerAmmo ?? 0}/${p.rangerMaxAmmo}`;
        else if ((p.precisionCombo ?? 0) > 0) badgeTxt = `🎯${p.precisionCombo}`;
        else if (eqWeapon && p.quickChargeTimer > 0) badgeTxt = "⚡";
      } else if (eqWeapon && p.quickChargeTimer > 0) {
        badgeTxt = "⚡";
      } else if (p.comboTimer > 0) {
        badgeTxt = `${p.comboStep === 0 ? 3 : p.comboStep}/3`;
      }
      if (this.lastLmbSubSig !== badgeTxt) {
        this.lastLmbSubSig = badgeTxt;
        lmbSub.textContent = badgeTxt;
        lmbSub.classList.toggle("hidden", badgeTxt.length === 0);
      }
    }

    // [E] Weapon Skill Slot (cost, sweeping CD veil, golden finish flash)
    const slotE = this._el("slot-skill-e");
    const eLock = this._el("skill-e-lock");
    const eCdEl = this._el("skill-e-cd");
    const eVeil = this._el("skill-e-veil");
    const eCostEl = this._el("cost-slot-skill-e");
    if (!eqWeapon || !weaponSkill) {
      this.prevSkillOnCd = false;
      if (this.lastSkillESig !== "locked") {
        this.lastSkillESig = "locked";
        if (slotE) {
          slotE.classList.add("locked");
          slotE.classList.remove("on-cd", "recast-ready", "is-low-res");
          slotE.style.removeProperty("--ws-accent");
        }
        eLock?.classList.remove("hidden");
        if (eCdEl) {
          eCdEl.style.removeProperty("color");
          eCdEl.textContent = "";
          eCdEl.classList.add("hidden");
        }
        if (eCostEl) {
          eCostEl.textContent = "VK";
          eCostEl.classList.add("is-insufficient");
          eCostEl.classList.remove("hidden");
        }
        if (eVeil) {
          eVeil.style.height = "0%";
          eVeil.style.setProperty("--cd-deg", "0deg");
        }
      }
      this._paintCodixelCanvas("skill-e-lock", "ui_lock");
    } else {
      const recastActive = Boolean(p.skillRecastKind && (p.skillRecastTimer ?? 0) > 0);
      const onCd = !recastActive && p.skillCd > 0;
      if (this.prevSkillOnCd && !onCd) {
        this._triggerSlotFlash(slotE);
      }
      this.prevSkillOnCd = onCd;
      const eCdTxt = recastActive
        ? `E2 ${(p.skillRecastTimer ?? 0).toFixed(1)}s`
        : onCd
          ? `${p.skillCd.toFixed(1)}s`
          : "";
      const eStamCost = computeEffectiveResourceCost(weaponSkill.staminaCost ?? res.costs.skillE, p.staminaCostPct);
      const e2StamCost = computeEffectiveResourceCost(res.costs.skillE2, p.staminaCostPct);
      const activeCost = recastActive ? e2StamCost : eStamCost;
      const eInsuff = activeCost > 0 && stVal < activeCost;
      const eLowRes = !onCd && eInsuff;
      const eCostTxt = recastActive
        ? e2StamCost > 0
          ? `${e2StamCost}`
          : "E2"
        : `${eStamCost}`;
      const eCostHidden = !recastActive && eStamCost <= 0;
      const effMaxCd = Math.max(0.5, weaponSkill.cooldown * Math.max(0.45, 1 + (p.skillCdPct || 0) / 100));
      const ratio = onCd ? Math.min(1, p.skillCd / effMaxCd) : 0;
      const eVeilHeight = `${(ratio * 100).toFixed(1)}%`;
      const eVeilDeg = `${(ratio * 360).toFixed(1)}deg`;
      const eSig = `unlocked|${weaponSkill.accent}|${res.color}|${recastActive ? 1 : 0}|${onCd ? 1 : 0}|${eCdTxt}|${eCostTxt}|${eCostHidden ? 1 : 0}|${eInsuff ? 1 : 0}|${eLowRes ? 1 : 0}|${eVeilHeight}|${eVeilDeg}`;
      if (this.lastSkillESig !== eSig) {
        this.lastSkillESig = eSig;
        if (slotE) {
          slotE.classList.remove("locked");
          slotE.style.setProperty("--ws-accent", weaponSkill.accent);
          slotE.classList.toggle("recast-ready", recastActive);
          slotE.classList.toggle("on-cd", onCd);
          slotE.classList.toggle("is-low-res", eLowRes);
        }
        eLock?.classList.add("hidden");
        if (eCdEl) {
          if (recastActive) {
            eCdEl.style.color = "#5ef2ff";
            eCdEl.textContent = eCdTxt;
            eCdEl.classList.remove("hidden");
          } else {
            eCdEl.style.removeProperty("color");
            eCdEl.textContent = eCdTxt;
            eCdEl.classList.toggle("hidden", !onCd);
          }
        }
        if (eCostEl) {
          eCostEl.textContent = eCostTxt;
          eCostEl.classList.toggle("hidden", eCostHidden);
          eCostEl.classList.toggle("is-insufficient", eInsuff);
          eCostEl.style.setProperty("--res-color", res.color);
        }
        if (eVeil) {
          eVeil.style.height = eVeilHeight;
          eVeil.style.setProperty("--cd-deg", eVeilDeg);
        }
      }
    }

    // [Q] Class Signature Ultimate (100 Overdrive cost, sweeping gauge, golden ready flash + burst)
    const ultPct = Math.floor(p.overdrive);
    const ultReady = ultPct >= 100;
    const slotQ = this._el("slot-skill-q");
    if (!this.prevUltReady && ultReady) {
      this._triggerSlotFlash(slotQ, true);
    }
    this.prevUltReady = ultReady;
    const qSig = `${ultPct}|${ultReady ? 1 : 0}`;
    if (this.lastSkillQSig !== qSig) {
      this.lastSkillQSig = qSig;
      const qLock = this._el("skill-q-lock");
      const qCdEl = this._el("skill-q-cd");
      const qGauge = this._el("skill-q-gauge");
      const qCostEl = this._el("cost-slot-skill-q");
      slotQ?.classList.remove("locked");
      qLock?.classList.add("hidden");
      if (qCdEl) {
        qCdEl.classList.toggle("hidden", !ultReady);
        qCdEl.textContent = ultReady ? "★" : "";
      }
      slotQ?.classList.toggle("ult-ready", ultReady);
      if (qGauge) qGauge.style.height = `${Math.min(100, ultPct)}%`;
      if (qCostEl) {
        qCostEl.textContent = ultReady ? "100%" : `${ultPct}%`;
        qCostEl.classList.toggle("is-insufficient", !ultReady);
      }
    }

    // [Space] Chroma Dash in Top Mini Row (class resource cost + sweeping veil, finish flash)
    const dashSlot = this._el("slot-dash");
    const dashOnCd = p.dashCd > 0;
    if (this.prevDashOnCd && !dashOnCd) {
      this._triggerSlotFlash(dashSlot);
    }
    this.prevDashOnCd = dashOnCd;
    const dashCost = computeEffectiveResourceCost(res.costs.dash, p.staminaCostPct);
    const dashInsufficient = dashCost > 0 && stVal < dashCost;
    const dashLowRes = !dashOnCd && dashInsufficient;
    const dashCdTxt = dashOnCd ? `${p.dashCd.toFixed(1)}s` : "";
    const dashRatio = dashOnCd ? Math.min(1, p.dashCd / Math.max(0.4, cdef.baseStats.dashCooldown)) : 0;
    const dashVeilHeight = `${(dashRatio * 100).toFixed(1)}%`;
    const dashVeilDeg = `${(dashRatio * 360).toFixed(1)}deg`;
    const dashSig = `${dashOnCd ? 1 : 0}|${dashCdTxt}|${dashCost}|${dashInsufficient ? 1 : 0}|${dashLowRes ? 1 : 0}|${res.color}|${dashVeilHeight}|${dashVeilDeg}`;
    if (this.lastDashSig !== dashSig) {
      this.lastDashSig = dashSig;
      const dashCdEl = this._el("skill-dash-cd");
      const dashVeil = this._el("skill-dash-veil");
      const dashCostEl = this._el("cost-slot-dash");
      if (dashCdEl) {
        dashCdEl.textContent = dashCdTxt;
        dashCdEl.classList.toggle("hidden", !dashOnCd);
      }
      dashSlot?.classList.toggle("on-cd", dashOnCd);
      dashSlot?.classList.toggle("is-low-res", dashLowRes);
      if (dashCostEl) {
        dashCostEl.textContent = dashCost > 0 ? `${dashCost}` : "";
        dashCostEl.classList.toggle("hidden", dashCost <= 0);
        dashCostEl.classList.toggle("is-insufficient", dashInsufficient);
        dashCostEl.style.setProperty("--res-color", res.color);
      }
      if (dashVeil) {
        dashVeil.style.height = dashVeilHeight;
        dashVeil.style.setProperty("--cd-deg", dashVeilDeg);
      }
    }

    if (this.game.activeModal !== null) {
      this.hideSkillTooltip();
    } else if (this.hoveredTipKind) {
      this._renderSkillTooltip();
    }

    // Quick Smart Consumables [1] [2] [3] [4] with crisp codixel icons, cost/status, count, sweeping veil & finish flash
    const fallbackDefIds = ["pot_hp_small", "pot_stamina_minor", "pot_might_brew", "pot_aegis_flask"];
    for (let i = 0; i < 4; i++) {
      const slotNum = (i + 1) as 1 | 2 | 3 | 4;
      const group = this.game.inv.getHotkeyGroupForSlot(slotNum);
      const bestId = this.game.inv.findBestConsumableForGroup(group);
      const totalCnt = this.game.inv.countConsumableGroup(group);
      const activeId = bestId ?? fallbackDefIds[i];
      const def = ITEMS[activeId];
      const tInfo = getTierBadge(def);
      const grpInfo = CONSUMABLE_GROUP_LABELS[group];

      const btnEl = this._el(`slot-c${slotNum}`);
      const isHpPotCd = slotNum === 1 && (p.potCd ?? 0) > 0;
      if (slotNum === 1) {
        if (this.prevPotOnCd && !isHpPotCd) {
          this._triggerSlotFlash(btnEl);
        }
        this.prevPotOnCd = isHpPotCd;
      }

      const potCdTxt = isHpPotCd ? `${(p.potCd ?? 0).toFixed(1)}s` : "";
      const potRatio = isHpPotCd ? Math.min(1, (p.potCd ?? 0) / 2.5) : 0;
      const potVeilH = slotNum === 1 ? `${(potRatio * 100).toFixed(1)}%` : "";
      const potVeilDeg = slotNum === 1 ? `${(potRatio * 360).toFixed(1)}deg` : "";
      const slotSig = `${activeId}|${totalCnt}|${isHpPotCd ? 1 : 0}|${potCdTxt}|${potVeilH}|${potVeilDeg}|${touchMode ? 1 : 0}|${tInfo.badge}|${tInfo.color}|${def?.rarity ?? ""}`;
      if (this.lastHotbarSlotSigs[i] !== slotSig) {
        this.lastHotbarSlotSigs[i] = slotSig;
        if (btnEl) {
          btnEl.classList.toggle("empty", totalCnt <= 0);
          btnEl.classList.toggle("rarity-rare", def?.rarity === "rare");
          btnEl.classList.toggle("rarity-epic", def?.rarity === "epic");
          btnEl.classList.toggle("rarity-legendary", def?.rarity === "legendary");
          btnEl.dataset.reviewDef = activeId;
          btnEl.dataset.reviewSource = "hud";
          if (def) {
            btnEl.removeAttribute("title");
          } else {
            btnEl.title = touchMode ? grpInfo.label : `[${slotNum}] ${grpInfo.label}`;
          }
          btnEl.classList.toggle("on-cd", isHpPotCd);
        }
        if (slotNum === 1) {
          const c1Veil = this._el("c1-veil");
          if (c1Veil) {
            c1Veil.style.height = potVeilH;
            c1Veil.style.setProperty("--cd-deg", potVeilDeg);
          }
        }
        const qtyEl = this._el(`c${slotNum}-qty`);
        if (qtyEl) qtyEl.textContent = `${totalCnt}`;
        const costEl = this._el(`cost-slot-c${slotNum}`);
        if (costEl) {
          if (isHpPotCd) {
            costEl.textContent = potCdTxt;
            costEl.classList.remove("hidden");
            costEl.classList.add("is-insufficient");
          } else {
            costEl.textContent = "";
            costEl.classList.add("hidden");
            costEl.classList.remove("is-insufficient");
          }
        }
        const tierEl = this._el(`c${slotNum}-tier`);
        if (tierEl) {
          tierEl.textContent = tInfo.badge;
          tierEl.style.color = tInfo.color;
          tierEl.style.borderColor = tInfo.color;
        }
      }

      if (this.cachedHotbarIcons[i] !== activeId && def) {
        this.cachedHotbarIcons[i] = activeId;
        const cv = this._el<HTMLCanvasElement>(`c${slotNum}-icon`);
        if (cv) {
          cv.dataset.iconDef = activeId;
          cv.dataset.iconEnh = "0";
          uiRarityFx.paintIconCanvas(cv);
        }
      }
    }

    // Sync unread badge on circular Chat/Settings quick button
    if (this.chatGearBadge) {
      const chatCollapseTxt = this._el("game-chat-collapse")?.textContent?.trim() ?? "";
      const unreadMatch = /^\+(\d+)$/.exec(chatCollapseTxt);
      const unread = unreadMatch ? Number(unreadMatch[1]) : 0;
      const badgeTxt = unread > 0 ? (unread > 9 ? "9+" : String(unread)) : "";
      if (this.lastChatGearBadgeSig !== badgeTxt) {
        this.lastChatGearBadgeSig = badgeTxt;
        this.chatGearBadge.classList.toggle("hidden", unread <= 0);
        if (unread > 0) this.chatGearBadge.textContent = badgeTxt;
      }
    }

    // [F] Interact Prompt (hide [F] badge when mobile-touch is active)
    const promptEl = this._el("interact-prompt");
    const modalClosed = this.game.activeModal === null;
    const reviveAlly =
      this.game.coop.isConnected && modalClosed
        ? this.game.getNearestDownedAlly()
        : null;
    let promptText = "";
    let promptCoopHighlight = false;
    if (p.downed && this.game.coop.isConnected && modalClosed) {
      promptText = touchMode
        ? "ĐANG GỤC · CHỜ ĐỒNG ĐỘI CỨU"
        : "ĐANG GỤC · ĐỒNG ĐỘI NHẤN [F] ĐỂ CỨU";
      promptCoopHighlight = true;
    } else if (reviveAlly) {
      const allyName = sanitizePlayerName(reviveAlly.snap.name, DEFAULT_HERO_NAME);
      const revCd = Math.ceil(this.game.getReviveCooldownRemaining?.() ?? 0);
      promptText =
        revCd > 0
          ? `⏳ Hồi cứu (${revCd}s) · ${allyName}`
          : touchMode
            ? `🤝 CHẠM CỨU ${allyName}`
            : `🤝 [F] CỨU ${allyName}`;
      promptCoopHighlight = true;
    } else if (
      modalClosed &&
      this.game.activeShisaEntity &&
      !this.game.activeShisaEntity.claimed &&
      (p.x - this.game.activeShisaEntity.x) * (p.x - this.game.activeShisaEntity.x) +
        (p.y - this.game.activeShisaEntity.y) * (p.y - this.game.activeShisaEntity.y) <=
        44 * 44
    ) {
      promptText = touchMode
        ? "🍗 HẠ KHÔ GÀ SHISA (+Thưởng Kho Báu!)"
        : "🍗 [F] HẠ KHÔ GÀ SHISA (+Thưởng Kho Báu!)";
      promptCoopHighlight = true;
    } else {
      const now = Date.now();
      const nearParcel = modalClosed
        ? this.game.coopSharedLoot
            .getParcelsForMap(this.game.currentMapId)
            .find(
              (pr) =>
                !(pr.senderId === this.game.coop.localId && now - pr.createdAt < 1_400) &&
                (p.x - pr.x) * (p.x - pr.x) + (p.y - pr.y) * (p.y - pr.y) <= 44 * 44
            )
        : undefined;
      if (nearParcel) {
        const pDef = ITEMS[nearParcel.item.defId];
        promptText = touchMode
          ? `🎁 NHẶT QUÀ ĐỘI: ${pDef?.name ?? nearParcel.item.defId}`
          : `🎁 [F] NHẶT QUÀ ĐỘI: ${pDef?.name ?? nearParcel.item.defId}`;
        promptCoopHighlight = true;
      } else {
        const actSt = modalClosed ? this.game.coopActivities.state : null;
        const nearActNode =
          actSt &&
          actSt.status === "active" &&
          actSt.mapId === this.game.currentMapId &&
          ((actSt.kind === "capture_flag" && actSt.flagCarrierId === this.game.coop.localId) ||
            ((actSt.kind === "logic_circuit" || actSt.kind === "pattern_puzzle") &&
              actSt.nodes.some((n) => (p.x - n.x) * (p.x - n.x) + (p.y - n.y) * (p.y - n.y) <= 52 * 52)));
        if (nearActNode && actSt) {
          promptText =
            actSt.kind === "capture_flag"
              ? touchMode
                ? "🚩 CHUYỀN CỜ CHO ĐỒNG ĐỘI"
                : "🚩 [F] CHUYỀN CỜ CHO ĐỒNG ĐỘI"
              : touchMode
                ? `🧩 KÍCH HOẠT ${actSt.title.toUpperCase()}`
                : `🧩 [F] KÍCH HOẠT ${actSt.title.toUpperCase()}`;
          promptCoopHighlight = true;
        } else if (this.game.nearestInteractable && modalClosed) {
          promptText = touchMode
            ? stripPcKeybindTags(this.game.nearestInteractable.prompt)
            : this.game.nearestInteractable.prompt;
        } else {
          const tradeTarget = modalClosed ? this.game.findNearestTradeCandidate?.() : null;
          if (tradeTarget) {
            promptText = touchMode
              ? `🤝 Mời Giao Dịch: ${tradeTarget.name}`
              : `[F] 🤝 Mời Giao Dịch: ${tradeTarget.name}`;
            promptCoopHighlight = true;
          }
        }
      }
    }
    const promptSig = promptText ? `${promptCoopHighlight ? 1 : 0}|${promptText}` : "";
    if (promptEl && this.lastInteractPromptSig !== promptSig) {
      this.lastInteractPromptSig = promptSig;
      if (promptText) {
        promptEl.textContent = promptText;
        promptEl.classList.remove("hidden");
        promptEl.classList.toggle("is-coop-highlight", promptCoopHighlight);
      } else {
        promptEl.classList.add("hidden");
        promptEl.classList.remove("is-coop-highlight");
      }
    }

    // Co-op Party Roster Box + Active Co-op Activity HUD Banner (Top-Left below Hero Panel)
    if (this.partyBoxEl) {
      const coop = this.game.coop;
      const vc = this.game.voiceChat;
      const act = this.game.coopActivities.state;
      if (coop.isConnected || act) {
        if (this.lastPartyVisible !== true) {
          this.lastPartyVisible = true;
          this.partyBoxEl.classList.remove("hidden");
        }
        const remoteCount = this.game.remotePlayers.size;
        const compactPartyHdr =
          touchMode ||
          this.game.compactHud ||
          (typeof window !== "undefined" && window.innerWidth <= 1200);
        const voiceSig = `${vc.joined ? 1 : 0}:${vc.muted ? 1 : 0}:${vc.speaking ? 1 : 0}:${vc.deafened ? 1 : 0}`;
        const actSig = act ? `${act.activityId}:${act.status}` : "";
        let structSig = `${touchMode ? 1 : 0}|${compactPartyHdr ? 1 : 0}|${coop.isConnected ? coop.roomCode : "SOLO"}|${coop.isHost ? 1 : 0}|${voiceSig}|${actSig}|${remoteCount}|`;
        if (remoteCount > 0) {
          for (const r of this.game.remotePlayers.values()) {
            const isDowned = r.snap.downed === true || r.snap.hp <= 0;
            const pv = vc.getPeerStatus(r.snap.id);
            structSig += `${r.snap.id}:${r.snap.name}:${r.snap.classId}:${r.snap.avatarId ?? "auto"}:${r.snap.tagname ?? ""}:${isDowned ? 1 : 0}:${pv.joined ? 1 : 0}:${pv.speaking ? 1 : 0}:${pv.muted ? 1 : 0},`;
          }
        }
        if (structSig !== this.lastPartySig) {
          this.lastPartySig = structSig;
          const remotes = remoteCount > 0 ? Array.from(this.game.remotePlayers.values()) : [];
          const voiceIcon = !vc.joined
            ? "🎙+"
            : vc.speaking
              ? "🗣"
              : !vc.isTransmittingAllowed
                ? "🔇"
                : "🎙";
          const rows = !coop.isConnected
            ? ""
            : remotes.length === 0
              ? `<div class="hud-party-empty">${
                  touchMode
                    ? "Đang chờ bạn bè vào phòng... Chạm ☰ để gửi mã!"
                    : "Đang chờ bạn bè vào phòng... Bấm [P] để gửi mã!"
                }</div>`
              : remotes
                  .map((rp) => {
                    const rc = getClassDef(rp.snap.classId);
                    const safePeerName = sanitizePlayerName(rp.snap.name, DEFAULT_HERO_NAME);
                    const pct = Math.max(0, Math.min(100, (rp.snap.hp / Math.max(1, rp.snap.maxHp)) * 100));
                    const isDowned = rp.snap.downed === true || rp.snap.hp <= 0;
                    const dx = rp.renderX - this.game.player.x;
                    const dy = rp.renderY - this.game.player.y;
                    const direction = getOffscreenPartyDirection(dx, dy);
                    const pv = vc.getPeerStatus(rp.snap.id);
                    const pvIcon = pv.joined ? (pv.speaking ? " 🗣" : pv.muted ? " 🔇" : " 🎙") : "";
                    const peerTagHtml = rp.snap.tagname
                      ? ` <span class="hud-party-tagname">#${escapeHtml(rp.snap.tagname)}</span>`
                      : "";
                    return `
                      <div class="hud-party-row${pv.speaking ? " is-speaking" : ""}">
                        <div class="hud-party-avatar-wrap" style="border-color:${rc.accent}">
                          <canvas class="hud-party-avatar" width="32" height="32" data-party-class="${rp.snap.classId}" data-party-avatar="${escapeHtml(rp.snap.avatarId ?? "auto")}"></canvas>
                        </div>
                        <div class="hud-party-info">
                          <div class="hud-party-name">
                            <span class="hud-party-peer-label">${escapeHtml(safePeerName)}${pvIcon}</span>${peerTagHtml}${" "}<span class="hud-party-lv">LV.${rp.snap.level}</span>
                          </div>
                          <div class="hud-party-bars">
                            <div class="hud-party-hp"><div style="width:${pct}%"></div></div>
                            <div class="hud-party-st"><div style="width:${isDowned ? 0 : 100}%"></div></div>
                          </div>
                          ${
                            isDowned
                              ? `<div class="hud-party-downed">${
                                  touchMode ? "GỤC · ĐẾN GẦN CHẠM CỨU" : "GỤC · ĐẾN GẦN NHẤN [F] CỨU"
                                }</div>`
                              : ""
                          }
                          <div class="hud-party-direction${direction ? "" : " hidden"}">${direction ? `ĐỒNG ĐỘI ${direction}` : ""}</div>
                        </div>
                        <div class="hud-party-actions">
                          <button type="button" class="hud-mini-btn hud-tp-btn" data-touch-target data-hud-profile="${escapeHtml(rp.snap.id)}" title="Xem Danh Thiếp &amp; Ấn Ký đồng đội">🪪</button>
                          <button type="button" class="hud-mini-btn hud-tp-btn" data-touch-target data-hud-tp="${escapeHtml(rp.snap.id)}" title="Dịch chuyển tới đồng đội">⚡</button>
                        </div>
                      </div>
                    `;
                  })
                  .join("");
          const actHtml = act
            ? `
              <div class="hud-coop-act-box">
                <div class="hud-coop-act-top">
                  <b class="hud-coop-act-title">${escapeHtml(act.title)}</b>
                  <span class="hud-coop-act-meta">${Math.floor(act.progress)}/${act.targetProgress} · ${Math.ceil(act.timeLeft)}s</span>
                  <button type="button" class="hud-mini-btn" data-hud-act-cancel="1" title="Hủy thử thách">✕</button>
                </div>
                <div class="hud-coop-act-desc">${escapeHtml(act.objectiveText)}</div>
              </div>
            `
            : "";
          this.partyBoxEl.innerHTML = `
            ${
              coop.isConnected
                ? `
                  <div class="hud-party-hdr" id="hud-party-open">
                    <span class="hud-party-title" title="Phòng ${escapeHtml(coop.roomCode)} (${1 + remotes.length}/4)">🤝 ${compactPartyHdr ? "" : `<span class="hud-party-room-lbl">PHÒNG </span>`}<b>${escapeHtml(coop.roomCode)}</b> <span class="hud-party-count">(${1 + remotes.length}/4)</span></span>
                    <span class="hud-party-hdr-actions">
                      <button type="button" class="hud-mini-btn hud-voice-btn${vc.speaking ? " speaking" : ""}" data-touch-target data-hud-voice-toggle="1" title="Voice Chat">${voiceIcon}</button>
                      <span class="pc-keybind-hint">[P]</span>
                      <button type="button" id="hud-party-collapse-btn" class="hud-collapse-toggle" data-touch-target aria-expanded="${this.partyCollapsed ? "false" : "true"}" title="Thu gọn / Mở rộng tổ đội">${this.partyCollapsed ? "▸" : "▾"}</button>
                    </span>
                  </div>
                `
                : ""
            }
            <div class="hud-party-body">
              ${rows}
              ${actHtml}
            </div>
          `;
          this.elCache.delete("hud-party-collapse-btn");
          this._paintPartyAvatars();
          this._syncPartyCollapseState();
        } else {
          if (act) {
            const metaEl = this.partyBoxEl.querySelector<HTMLElement>(".hud-coop-act-meta");
            if (metaEl) {
              const nextMeta = `${Math.floor(act.progress)}/${act.targetProgress} · ${Math.ceil(act.timeLeft)}s`;
              if (metaEl.textContent !== nextMeta) metaEl.textContent = nextMeta;
            }
          }
          if (remoteCount > 0) {
            const rowEls = this.partyBoxEl.querySelectorAll<HTMLElement>(".hud-party-row");
            let idx = 0;
            for (const rp of this.game.remotePlayers.values()) {
              const rowEl = rowEls[idx++];
              if (!rowEl) continue;
              const lvEl = rowEl.querySelector<HTMLElement>(".hud-party-lv");
              if (lvEl) {
                const nextLv = `LV.${rp.snap.level}`;
                if (lvEl.textContent !== nextLv) lvEl.textContent = nextLv;
              }
              const hpFillEl = rowEl.querySelector<HTMLElement>(".hud-party-hp > div");
              if (hpFillEl) {
                const pct = Math.max(0, Math.min(100, (rp.snap.hp / Math.max(1, rp.snap.maxHp)) * 100));
                const nextWidth = `${pct}%`;
                if (hpFillEl.style.width !== nextWidth) hpFillEl.style.width = nextWidth;
              }
              const dirEl = rowEl.querySelector<HTMLElement>(".hud-party-direction");
              if (dirEl) {
                const dx = rp.renderX - this.game.player.x;
                const dy = rp.renderY - this.game.player.y;
                const direction = getOffscreenPartyDirection(dx, dy);
                dirEl.classList.toggle("hidden", !direction);
                const nextDir = direction ? `ĐỒNG ĐỘI ${direction}` : "";
                if (dirEl.textContent !== nextDir) dirEl.textContent = nextDir;
              }
            }
          }
        }
      } else {
        if (this.lastPartyVisible !== false) {
          this.lastPartyVisible = false;
          this.partyBoxEl.classList.add("hidden");
        }
        this.lastPartySig = "";
      }
    }

    // Compact Non-Overlapping Dungeon Room Indicator Pill (#hud-dungeon-pill)
    if (this.dungeonPillEl) {
      if (this.game.isInDungeonRoom()) {
        const localRun = this.game.activeDungeonRun;
        const netRun = localRun ? null : this.game.syncedDungeonState;
        const dId = localRun?.dungeonId ?? netRun?.dungeonId;
        const diffId = localRun?.difficulty ?? netRun?.difficulty;
        const roomIdx = (localRun?.currentRoomIndex ?? netRun?.currentRoomIndex ?? 0) + 1;
        const totalRooms = localRun ? localRun.rooms.length : (netRun?.totalRooms ?? 5);
        const hardcore = localRun ? localRun.hardcore : Boolean(netRun?.hardcore);
        const lives = localRun?.teamLivesRemaining ?? netRun?.teamLivesRemaining ?? 1;
        const initLives = localRun?.initialTeamLives ?? netRun?.initialTeamLives ?? (hardcore ? 1 : 3);
        const shisaReady = Boolean(this.game.activeShisaEntity && !this.game.activeShisaEntity.claimed);
        const partyIds = this.game.getDungeonLobbyPartyMembers().map((m) => m.id);
        const friendsInRoom = countFriendsInRoom(partyIds, this.game.getFriendIds(), this.game.coop.localId);
        const friendPct = Math.round(computeFriendExpBonus(friendsInRoom) * 100);
        const dName = dId ? (DUNGEON_DEFS[dId]?.name ?? dId) : "Dungeon";
        const diffName = diffId ? (DIFFICULTY_DEFS[diffId]?.shortLabel ?? diffId) : "";
        const dSig = `${dId}|${diffId}|${roomIdx}/${totalRooms}|${hardcore ? 1 : 0}|${lives}/${initLives}|${friendPct}|${shisaReady ? 1 : 0}`;
        if (this.lastDungeonVisible !== true) {
          this.lastDungeonVisible = true;
          this.dungeonPillEl.classList.remove("hidden");
        }
        if (this.lastDungeonHardcore !== hardcore) {
          this.lastDungeonHardcore = hardcore;
          this.dungeonPillEl.classList.toggle("is-hardcore", hardcore);
        }
        if (dSig !== this.lastDungeonSig) {
          this.lastDungeonSig = dSig;
          this.dungeonPillEl.innerHTML = `
            <span class="dp-main">🏰 <b>${escapeHtml(dName)}</b> · ${escapeHtml(diffName)} · Phòng ${roomIdx}/${totalRooms}</span>
            <span class="dp-meta">${hardcore ? `Hardcore ❤️` : `❤️ ${lives}/${initLives}`}${friendPct > 0 ? ` · +${friendPct}% Bạn Bè` : ""}${shisaReady ? ` · <b class="dp-shisa">🍗 SHISA!</b>` : ""}</span>
          `;
        }
      } else {
        if (this.lastDungeonVisible !== false) {
          this.lastDungeonVisible = false;
          this.dungeonPillEl.classList.add("hidden");
        }
        this.lastDungeonHardcore = null;
        this.lastDungeonSig = "";
      }
    }

    if (this.game.running && this.game.activeModal === null) {
      this._drawMinimap();
    }
  }

  private _findSpriteTopY(canvas: HTMLCanvasElement): number {
    const ctx = canvas.getContext("2d");
    if (!ctx) return 0;
    const { width, height } = canvas;
    try {
      const data = ctx.getImageData(0, 0, width, height).data;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (data[(y * width + x) * 4 + 3] > 24) return y;
        }
      }
    } catch {
      // Safe fallback
    }
    return Math.round(height * 0.25);
  }

  private _drawBustPortrait(
    canvas: HTMLCanvasElement,
    classId: ClassId,
    eq: Partial<Record<import("../data/types").EquipSlot, import("../data/types").ItemInstance>>,
    rigScale: number,
    opts?: { gender?: "male" | "female"; downed?: boolean }
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cw = canvas.width;
    const ch = canvas.height;
    const cdef = getClassDef(classId);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#1a1410";
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = "#261d17";
    ctx.fillRect(2, 2, cw - 4, ch - 6);
    ctx.fillStyle = `${cdef.accent}24`;
    ctx.fillRect(4, 4, cw - 8, ch - 10);
    ctx.fillStyle = "#8a6530";
    ctx.fillRect(0, ch - 2, cw, 2);
    try {
      const baked = getOrBakePixelfxHero(classId, eq, "idle", 0, 1, "down", rigScale, {
        gender: opts?.gender,
      });
      const src = opts?.downed ? baked.bleachedCanvas : baked.colorCanvas;
      const topY = this._findSpriteTopY(baked.colorCanvas);
      const dx = Math.round(cw / 2 - baked.anchorX);
      const dy = Math.round(4 - topY);
      ctx.drawImage(src, dx, dy);
      if (!opts?.downed) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.drawImage(baked.lightCanvas, dx, dy);
        ctx.restore();
      }
    } catch {
      // Safe fallback in headless mocks
    }
  }

  private _paintPartyAvatars() {
    if (!this.partyBoxEl) return;
    const canvases = this.partyBoxEl.querySelectorAll<HTMLCanvasElement>(".hud-party-avatar");
    canvases.forEach((cv) => {
      const cid = (cv.dataset.partyClass as ClassId | undefined) ?? "prism_knight";
      const avatarId = (cv.dataset.partyAvatar as ProfileAvatarId | undefined) ?? "auto";
      drawProfileAvatar(cv, avatarId, (targetCv) => {
        this._drawBustPortrait(targetCv, cid, {}, 1.24);
      });
    });
  }

  private _updateHeroAvatarAndWeapon() {
    const p = this.game.player;
    const eq = this.game.inv.equipment;
    const customAvatar = this.game.profile.avatarId;

    const avatarSig = `${customAvatar}|${p.classId}|${p.gender ?? "male"}|${eq.helmet?.defId ?? ""}:${eq.helmet?.enhanceLevel ?? 0}|${eq.armor?.defId ?? ""}:${eq.armor?.enhanceLevel ?? 0}|${eq.weapon?.defId ?? ""}:${eq.weapon?.enhanceLevel ?? 0}|${eq.accessory?.defId ?? ""}:${eq.accessory?.enhanceLevel ?? 0}|${p.downed ? 1 : 0}`;
    if (avatarSig !== this.lastAvatarSig) {
      this.lastAvatarSig = avatarSig;
      const avatarCv = this._el<HTMLCanvasElement>("hud-hero-avatar");
      if (avatarCv) {
        drawProfileAvatar(avatarCv, customAvatar, (targetCv) => {
          this._drawBustPortrait(targetCv, p.classId, eq, 1.75, {
            gender: p.gender,
            downed: p.downed,
          });
        });
      }
    }

    const wpn = this.game.inv.getValidEquippedWeapon(p.classId);
    const wpnSig = wpn ? `${wpn.defId}:${wpn.enhanceLevel}` : `unarmed:${p.classId}`;
    if (wpnSig !== this.lastWeaponMiniSig) {
      this.lastWeaponMiniSig = wpnSig;
      const slotEl = this._el("hud-weapon-mini");
      const cv = this._el<HTMLCanvasElement>("hud-weapon-mini-cv");
      const ctx = cv?.getContext("2d");
      if (slotEl) {
        slotEl.classList.remove("tier-1", "tier-2", "tier-3", "tier-4", "tier-5", "unarmed");
      }
      if (cv && ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, cv.width, cv.height);
        const wDef = wpn ? ITEMS[wpn.defId] : undefined;
        if (wpn && wDef) {
          const tierCls =
            wDef.rarity === "legendary"
              ? "tier-5"
              : wDef.rarity === "epic" || wDef.rarity === "cursed"
                ? "tier-4"
                : wDef.rarity === "rare"
                  ? "tier-3"
                  : wDef.rarity === "uncommon"
                    ? "tier-2"
                    : "tier-1";
          slotEl?.classList.add(tierCls);
          if (slotEl) {
            slotEl.title = `${wDef.name}${wpn.enhanceLevel > 0 ? ` +${wpn.enhanceLevel}` : ""}`;
            slotEl.dataset.reviewDef = wpn.defId;
            slotEl.dataset.reviewUid = wpn.uid;
          }
          drawItemIcon(ctx, wDef, 20, 2, 2);
        } else {
          slotEl?.classList.add("unarmed");
          if (slotEl) {
            slotEl.title = "Tay không — hãy trang bị Vũ Khí đúng Class!";
            delete slotEl.dataset.reviewDef;
            delete slotEl.dataset.reviewUid;
          }
          if (!drawCodixelIcon(ctx, "skill_unarmed", 2, 2, 20)) {
            ctx.fillStyle = "#6d7591";
            ctx.fillRect(8, 8, 8, 8);
          }
        }
      }
    }
  }

  private _ensureMinimapStaticLayer(
    activeMapId: string,
    mapCols: number,
    mapRows: number,
    expMap: (typeof EXPANSION_MAPS)[ExpansionMapId] | null
  ): boolean {
    const staticScale = 2;
    const staticW = mapCols * staticScale;
    const staticH = mapRows * staticScale;

    if (!this.minimapStaticCanvas && typeof document !== "undefined" && typeof document.createElement === "function") {
      try {
        const cv = document.createElement("canvas");
        const octx = cv?.getContext?.("2d") ?? null;
        if (cv && octx) {
          this.minimapStaticCanvas = cv;
          this.minimapStaticCtx = octx;
        }
      } catch {
        this.minimapStaticCanvas = null;
        this.minimapStaticCtx = null;
      }
    }

    const sCanvas = this.minimapStaticCanvas;
    const sCtx = this.minimapStaticCtx;
    if (!sCanvas || !sCtx) return false;

    const restoredCount = this.game.colorSys?.restoredCount ?? 0;
    const wpCount = this.game.colorSys?.unlockedWaypoints?.size ?? 0;
    const loreCount = this.game.discoveredLore?.size ?? 0;
    const trialCount = this.game.completedTrials?.size ?? 0;
    const postgame = this.game.getPostgameUnlocked?.() ? 1 : 0;
    const dojoFlag = this.game.inTutorialDojo ? 1 : 0;
    let expWpMask = 0;
    if (expMap) {
      for (let i = 0; i < expMap.waypoints.length; i++) {
        if (this.game.isMapWaypointUnlocked(expMap.id, expMap.waypoints[i]!.id)) {
          expWpMask |= 1 << i;
        }
      }
    }

    const restorationVersion = `${restoredCount}:${wpCount}:${expWpMask}:${loreCount}:${trialCount}:${postgame}:${dojoFlag}`;
    const nextKey = `${activeMapId}|${mapCols}x${mapRows}|${restorationVersion}`;
    const dirtyOverview = Boolean(this.game.colorSys?.dirtyMapPixels);
    const sizeChanged = sCanvas.width !== staticW || sCanvas.height !== staticH;

    if (!sizeChanged && !dirtyOverview && this.minimapStaticKey === nextKey) {
      return true;
    }

    this.minimapStaticKey = nextKey;
    if (sizeChanged) {
      sCanvas.width = staticW;
      sCanvas.height = staticH;
    }
    this.game.tileRenderer?.syncOverviewMap?.(this.game.world, this.game.colorSys);

    sCtx.imageSmoothingEnabled = false;
    sCtx.fillStyle = "#0e0c18";
    sCtx.fillRect(0, 0, staticW, staticH);
    const ov = this.game.tileRenderer?.overviewCanvas;
    if (ov) {
      sCtx.drawImage(ov, 0, 0, mapCols, mapRows, 0, 0, staticW, staticH);
    }

    const plotStatic = (tx: number, ty: number, color: string, size = 3) => {
      const x = Math.round(tx * staticScale);
      const y = Math.round(ty * staticScale);
      const sz = Math.max(2, Math.round(size));
      sCtx.fillStyle = "#0e0c18";
      sCtx.fillRect(x - 1, y - 1, sz + 2, sz + 2);
      sCtx.fillStyle = color;
      sCtx.fillRect(x, y, sz, sz);
    };

    if (expMap) {
      for (let i = 0; i < expMap.waypoints.length; i++) {
        const wp = expMap.waypoints[i]!;
        const on = (expWpMask & (1 << i)) !== 0;
        plotStatic(wp.tx, wp.ty, on ? "#38f2ff" : "#e2e8f0", 4);
      }
      for (const portal of expMap.portals) {
        plotStatic(portal.x / TILE_SIZE, portal.y / TILE_SIZE, "#c266ff", 4);
      }
      for (const mine of expMap.mines) {
        plotStatic(mine.tx, mine.ty, "#5ef2ff", 2);
      }
    } else {
      for (const wp of WAYPOINTS) {
        const on = this.game.colorSys.unlockedWaypoints.has(wp.id);
        plotStatic(wp.tx, wp.ty, on ? "#38f2ff" : "#e2e8f0", 4);
      }
      for (const lore of LORE_TABLETS) {
        if (!this.game.discoveredLore.has(lore.id)) {
          plotStatic(lore.tx, lore.ty, "#c266ff", 3);
        }
      }
      for (const trial of TRIAL_SHRINES) {
        if (trial.id === "trial_eraser_echo" && !postgame) continue;
        const complete = this.game.completedTrials.has(trial.id);
        plotStatic(trial.tx, trial.ty, complete ? "#44ee88" : "#ffcc55", 3);
      }
      for (const camp of WORLD_CAMPS) {
        const isBoss = camp.id.includes("boss");
        plotStatic(camp.tx, camp.ty, isBoss ? "#ff3355" : "#ff9944", isBoss ? 5 : 2);
      }
    }
    return true;
  }

  private _drawMinimap() {
    if (!this.game.running || this.game.activeModal !== null) return;
    const ctx = this.miniCtx;
    const w = this.miniCanvas.width;
    const h = this.miniCanvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    if (typeof ctx.clip === "function") ctx.clip();

    const p = this.game.player;
    const mapCols = this.game.world.cols ?? WORLD_COLS;
    const mapRows = this.game.world.rows ?? WORLD_ROWS;
    const span = Math.min(Math.min(mapCols, mapRows), Math.max(64, Math.ceil(this.game.viewW / TILE_SIZE) + 16));
    const ptx = p.x / TILE_SIZE;
    const pty = p.y / TILE_SIZE;
    const sx0 = Math.max(0, Math.min(mapCols - span, Math.round(ptx - span / 2)));
    const sy0 = Math.max(0, Math.min(mapRows - span, Math.round(pty - span / 2)));
    const scale = w / span;

    const activeExpId =
      this.game.world.mapId ??
      (Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, this.game.currentMapId)
        ? (this.game.currentMapId as ExpansionMapId)
        : null);
    const expMap = activeExpId ? EXPANSION_MAPS[activeExpId] : null;
    const activeMapId = String(this.game.currentMapId ?? this.game.world?.mapId ?? "town");

    const hasStaticCache = this._ensureMinimapStaticLayer(activeMapId, mapCols, mapRows, expMap);
    if (hasStaticCache && this.minimapStaticCanvas) {
      ctx.drawImage(this.minimapStaticCanvas, sx0 * 2, sy0 * 2, span * 2, span * 2, 0, 0, w, h);
    } else {
      ctx.fillStyle = "#0e0c18";
      ctx.fillRect(0, 0, w, h);
      if (this.game.tileRenderer?.overviewCanvas) {
        ctx.drawImage(this.game.tileRenderer.overviewCanvas, sx0, sy0, span, span, 0, 0, w, h);
      }
    }

    const plot = (tx: number, ty: number, color: string, size = 3) => {
      const x = Math.round((tx - sx0) * scale);
      const y = Math.round((ty - sy0) * scale);
      if (x < -4 || y < -4 || x > w + 4 || y > h + 4) return;
      ctx.fillStyle = "#0e0c18";
      ctx.fillRect(x - 1, y - 1, size + 2, size + 2);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, size, size);
    };

    if (!hasStaticCache) {
      if (expMap) {
        for (const wp of expMap.waypoints) {
          const on = this.game.isMapWaypointUnlocked(expMap.id, wp.id);
          plot(wp.tx, wp.ty, on ? "#38f2ff" : "#e2e8f0", 4);
        }
        for (const portal of expMap.portals) {
          plot(portal.x / TILE_SIZE, portal.y / TILE_SIZE, "#c266ff", 4);
        }
        for (const mine of expMap.mines) {
          plot(mine.tx, mine.ty, "#5ef2ff", 2);
        }
      } else {
        for (const wp of WAYPOINTS) {
          const on = this.game.colorSys.unlockedWaypoints.has(wp.id);
          plot(wp.tx, wp.ty, on ? "#38f2ff" : "#e2e8f0", 4);
        }
        for (const lore of LORE_TABLETS) {
          if (!this.game.discoveredLore.has(lore.id)) {
            plot(lore.tx, lore.ty, "#c266ff", 3);
          }
        }
        for (const trial of TRIAL_SHRINES) {
          if (trial.id === "trial_eraser_echo" && !this.game.getPostgameUnlocked()) continue;
          const complete = this.game.completedTrials.has(trial.id);
          plot(trial.tx, trial.ty, complete ? "#44ee88" : "#ffcc55", 3);
        }
        for (const camp of WORLD_CAMPS) {
          const isBoss = camp.id.includes("boss");
          plot(camp.tx, camp.ty, isBoss ? "#ff3355" : "#ff9944", isBoss ? 5 : 2);
        }
      }
    }

    // Dynamic Waypoint Radar Pings (zero extra save/restore; restore globalAlpha directly)
    const reducedMotion = prefersReducedMotion();
    const radarClock = this.game.time > 0 ? this.game.time : (typeof performance !== "undefined" ? performance.now() / 1000 : 0);
    let pingDrawn = false;
    const drawPillarPing = (tx: number, ty: number, unlocked: boolean, idx: number) => {
      const cx = Math.round((tx - sx0) * scale) + 1.5;
      const cy = Math.round((ty - sy0) * scale) + 1.5;
      if (cx < -16 || cy < -16 || cx > w + 16 || cy > h + 16) return;
      pingDrawn = true;
      if (reducedMotion) {
        ctx.strokeStyle = unlocked ? "rgba(94, 242, 255, 0.72)" : "rgba(255, 224, 102, 0.78)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.stroke();
        return;
      }
      const phase = (radarClock * 0.65 + idx * 0.21) % 1;
      const r1 = 3.5 + phase * 9.5;
      const alpha1 = Math.max(0, (1 - phase) * 0.9);
      const col = unlocked
        ? PILLAR_PULSE_COLORS[(Math.floor(radarClock * 2.5) + idx) % PILLAR_PULSE_COLORS.length]
        : "#5ef2ff";
      ctx.globalAlpha = alpha1;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r1, 0, Math.PI * 2);
      ctx.stroke();
      if (!unlocked) {
        const phase2 = (phase + 0.5) % 1;
        ctx.globalAlpha = Math.max(0, (1 - phase2) * 0.65);
        ctx.strokeStyle = "#ffe066";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 3 + phase2 * 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    };

    if (expMap) {
      for (let i = 0; i < expMap.waypoints.length; i++) {
        const wp = expMap.waypoints[i]!;
        drawPillarPing(wp.tx, wp.ty, this.game.isMapWaypointUnlocked(expMap.id, wp.id), i);
      }
    } else {
      for (let i = 0; i < WAYPOINTS.length; i++) {
        const wp = WAYPOINTS[i]!;
        drawPillarPing(wp.tx, wp.ty, this.game.colorSys.unlockedWaypoints.has(wp.id), i);
      }
    }
    if (pingDrawn) {
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
    }

    // Dynamic Chests, Enemies & Bosses (single pass over enemies)
    if (expMap) {
      if (this.game.spawner.chests.length > 0) {
        for (const ch of this.game.spawner.chests) {
          if (ch.state !== "opened") {
            plot(ch.x / TILE_SIZE, ch.y / TILE_SIZE, ch.state === "unlocked" ? "#ffe066" : "#ff6688", 3);
          }
        }
      } else {
        for (const ch of expMap.chests) {
          plot(ch.tx, ch.ty, "#ffe066", 3);
        }
      }
      let activeBossX = 0;
      let activeBossY = 0;
      let hasActiveBoss = false;
      for (const e of this.game.spawner.enemies) {
        if (e.hp <= 0) continue;
        if (e.isBoss) {
          activeBossX = e.x;
          activeBossY = e.y;
          hasActiveBoss = true;
        } else {
          plot(e.x / TILE_SIZE, e.y / TILE_SIZE, "#ff9944", 2);
        }
      }
      if (hasActiveBoss) {
        plot(activeBossX / TILE_SIZE, activeBossY / TILE_SIZE, "#ff3355", 5);
      } else {
        for (const bossId of expMap.bossIds) {
          if (
            this.game.defeatedBossIds.has(bossId) ||
            this.game.defeatedBossIds.has(`${expMap.id}:${bossId}`)
          ) {
            continue;
          }
          const arena = expMap.bossArenas[bossId];
          if (arena) plot(arena.cx / TILE_SIZE, arena.cy / TILE_SIZE, "#ff3355", 5);
        }
      }
    } else {
      for (const e of this.game.spawner.enemies) {
        if (e.hp > 0) {
          plot(e.x / TILE_SIZE, e.y / TILE_SIZE, e.isBoss ? "#ff3355" : "#ff9944", e.isBoss ? 5 : 2);
        }
      }
      for (const ch of this.game.spawner.chests) {
        if (ch.state !== "opened") {
          plot(ch.x / TILE_SIZE, ch.y / TILE_SIZE, ch.state === "unlocked" ? "#ffe066" : "#ff6688", 3);
        }
      }
    }

    if (this.cachedMinimapNpcMapId !== activeMapId) {
      this.cachedMinimapNpcMapId = activeMapId;
      this.cachedMinimapNpcs = getNpcsForMap(activeMapId);
    }
    for (let i = 0; i < this.cachedMinimapNpcs.length; i++) {
      const npc = this.cachedMinimapNpcs[i]!;
      const m = this.game.quests.getNpcMarker(npc.id);
      plot(npc.tx, npc.ty, m === "?" ? "#44ee88" : m === "!" ? "#ffe066" : "#ffaa44", 3);
    }

    // Co-op teammates on the same world instance (green dots)
    const myWorldId = this.game.world.mapId;
    for (const rp of this.game.remotePlayers.values()) {
      const rpWorldId =
        rp.snap.mapId && Object.prototype.hasOwnProperty.call(EXPANSION_MAPS, rp.snap.mapId)
          ? rp.snap.mapId
          : null;
      if (rpWorldId !== myWorldId) continue;
      plot(rp.renderX / TILE_SIZE, rp.renderY / TILE_SIZE, "#44ee88", 4);
    }

    const coopAct = this.game.coopActivities.state;
    if (coopAct && coopAct.mapId === this.game.currentMapId) {
      plot(coopAct.originX / TILE_SIZE, coopAct.originY / TILE_SIZE, "#ffe066", 5);
    }
    for (const pcl of this.game.coopSharedLoot.getParcelsForMap(this.game.currentMapId)) {
      plot(pcl.x / TILE_SIZE, pcl.y / TILE_SIZE, "#c084fc", 3);
    }
    for (const ping of this.game.activePingBeacons) {
      plot(ping.x / TILE_SIZE, ping.y / TILE_SIZE, ping.color, 4);
    }

    // Current camera FOV box on minimap
    const vx0 = Math.round((this.game.camX / TILE_SIZE - sx0) * scale);
    const vy0 = Math.round((this.game.camY / TILE_SIZE - sy0) * scale);
    const vw = Math.max(4, Math.round((this.game.viewW / TILE_SIZE) * scale));
    const vh = Math.max(4, Math.round((this.game.viewH / TILE_SIZE) * scale));
    ctx.strokeStyle = "rgba(94, 242, 255, 0.72)";
    ctx.lineWidth = 1;
    ctx.strokeRect(vx0 + 0.5, vy0 + 0.5, vw, vh);

    // Live rotating player directional arrow aligned to movement / facing
    const px = Math.round((ptx - sx0) * scale);
    const py = Math.round((pty - sy0) * scale);
    let headingAngle: number;
    if (p.vx * p.vx + p.vy * p.vy > 16) {
      headingAngle = Math.atan2(p.vy, p.vx);
    } else if (Number.isFinite(p.aimAngle)) {
      headingAngle = p.aimAngle;
    } else {
      headingAngle =
        p.facingDir === "left"
          ? Math.PI
          : p.facingDir === "up"
            ? -Math.PI / 2
            : p.facingDir === "down"
              ? Math.PI / 2
              : 0;
    }
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(headingAngle);
    ctx.fillStyle = "#080910";
    ctx.beginPath();
    ctx.moveTo(6.5, 0);
    ctx.lineTo(-4.5, -4.5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-4.5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(-3.5, -3);
    ctx.lineTo(-1.8, 0);
    ctx.lineTo(-3.5, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#5ef2ff";
    ctx.fillRect(-1, -1, 3, 2);
    ctx.restore();

    ctx.restore();
  }

  private _renderSkillTooltip() {
    const tipEl = this.skillTooltipEl;
    const kind = this.hoveredTipKind;
    const slotEl = this.hoveredSlotEl;
    if (!tipEl || !kind || !slotEl || !this.game.running || this.game.activeModal !== null) {
      tipEl?.classList.add("hidden");
      return;
    }

    const p = this.game.player;
    const cdef = getClassDef(p.classId);
    const skillSet = CLASS_SKILL_ICONS[p.classId] ?? CLASS_SKILL_ICONS.prism_knight;
    const eqWeapon = this.game.inv.getValidEquippedWeapon(p.classId);
    const eqWpnDef = eqWeapon ? ITEMS[eqWeapon.defId] : undefined;
    const weaponSkill =
      this.game.inv.getActiveWeaponSkillDef(p.classId) ??
      (eqWeapon ? getWeaponSkillForItem(eqWeapon.defId) : null);

    let iconKey = "ui_backpack";
    let name = "";
    let keyTag = "";
    let statusCls: "ok" | "cd" | "warn" | "gold" = "ok";
    let statusTxt = "";
    let desc = "";
    let extraBlock = "";
    let footLeft = "";
    let footRight = "";

    if (kind === "bag") {
      const bpTier = this.game.inv.backpackTier;
      iconKey = bpTier > 0 ? `ui_backpack_t${Math.min(4, bpTier)}` : "ui_backpack";
      name = "Túi Đồ & Trang Bị";
      keyTag = "I / B";
      const asMode = this.game.inv.autoSell.maxRarity;
      const asLbl =
        asMode === "common" ? "Trắng" : asMode === "uncommon" ? "≤ Lục" : asMode === "rare" ? "≤ Lam" : "Tắt";
      statusCls = p.statPoints > 0 ? "gold" : "ok";
      statusTxt =
        p.statPoints > 0
          ? `✨ Có +${p.statPoints} Điểm Tiềm Năng chưa cộng!`
          : `Kho đồ ${this.game.inv.bag.length}/${this.game.inv.bagCapacity} ô · Auto-Bán: ${asLbl}`;
      desc =
        "Mở hành trang mở rộng tới 80 ô, bật Auto-Bán đồ phẩm thấp, mua nâng cấp Balo, cộng Điểm Tiềm Năng & quản lý 5 ô trang bị.";
      extraBlock = `<b>Rương Cá Nhân tại Spawn:</b> Đang cất ${this.game.inv.stash.length}/80 ô · Lại gần nhấn [F] để cất/lấy đồ.`;
      footLeft = `💰 Vàng: ${this.game.inv.gold} G`;
      footRight = "Nhấn chuột để mở";
    } else if (kind === "gacha") {
      iconKey = "ui_gacha_chest";
      name = "Đài Rương Gacha Theo Mùa";
      keyTag = "K";
      const keyParts = GACHA_BANNERS.map(
        (b) => `${b.seasonTag.split("·")[0].trim()}: <b>x${this.game.inv.countItem(b.keyItemId)}</b>`
      );
      const totalKeys = GACHA_BANNERS.reduce((s, b) => s + this.game.inv.countItem(b.keyItemId), 0);
      statusCls = totalKeys > 0 ? "gold" : "cd";
      statusTxt = totalKeys > 0 ? `🗝 Đang sở hữu ${totalKeys} Chìa Rương Mùa!` : "Săn quái từng vùng hoặc rèn tại Kael để kiếm Chìa!";
      desc =
        "Mở 4 Rương Mùa (Xuân / Đông / Hạ / Nhật Thực) bằng Chìa Khóa riêng từng quần xã. Bảo hiểm Pity 10/25 minh bạch & cơ chế Lật Kèo Đổi Màu siêu hồi hộp!";
      extraBlock = `<b>Chìa hiện có:</b> ${keyParts.join(" · ")}`;
      footLeft = `Tổng lượt mở: ${this.game.gacha.totalRolls}`;
      footRight = "Nhấn [K] để mở";
    } else if (kind === "lmb") {
      const res = cdef.resource;
      const chargeCost = computeEffectiveResourceCost(res.costs.charge, p.staminaCostPct);
      iconKey = eqWeapon ? skillSet.lmb : "skill_unarmed";
      keyTag = "LMB / GIỮ";
      if (!eqWeapon) {
        name = "Đấm Tay Không";
        statusCls = "warn";
        statusTxt = `✊ Chưa cầm vũ khí (${cdef.weaponType})`;
        desc =
          "Combo 3 cú đấm cận chiến cơ bản & Đấm Móc Tụ Lực (Giữ LMB). Hãy nhặt hoặc mua vũ khí đúng Class để mở khóa bộ chiêu thức đặc trưng!";
        extraBlock = `<b>Chiêu khi có vũ khí:</b> ${cdef.skills.lmb.name} — ${cdef.skills.lmb.desc}`;
      } else {
        name = cdef.skills.lmb.name;
        statusCls = p.quickChargeTimer > 0 ? "gold" : "ok";
        statusTxt =
          p.quickChargeTimer > 0
            ? "⚡ TỤ NHANH SẴN SÀNG (Just-Charge)"
            : `⚔ ${eqWpnDef?.name ?? cdef.weaponType}${eqWeapon.enhanceLevel > 0 ? ` +${eqWeapon.enhanceLevel}` : ""}`;
        desc = cdef.skills.lmb.desc;
        const passiveLive =
          p.classId === "prism_knight"
            ? ` (${p.knightPrismStacks ?? 0}/5 Quang Năng)`
            : p.classId === "chroma_ranger" && (p.rangerPassiveAspdStacks ?? 0) > 0
              ? ` (+${(p.rangerPassiveAspdStacks ?? 0) * 15}% ASPD)`
              : p.classId === "pixel_tinker" && p.tinkerTurretHaste
                ? " (+10% SPD · +40% hồi ĐN)"
                : "";
        extraBlock = `<b>${cdef.skills.charge.name}:</b> ${cdef.skills.charge.desc}<br/><b>Nội tại — ${cdef.passive.name}${passiveLive}:</b> ${cdef.passive.desc}`;
      }
      footLeft = `Tụ Lực: ${chargeCost} ${res.name} · LMB +${res.overdriveGain.lmb}% Q`;
      const liveInt = p.effectiveAttackInterval ?? cdef.baseStats.atkCooldown;
      footRight = `Tốc đánh: ${liveInt.toFixed(2)}s (${(1 / Math.max(0.1, liveInt)).toFixed(1)}/s)`;
    } else if (kind === "skill") {
      const res = cdef.resource;
      iconKey = weaponSkill ? weaponSkill.iconKey : skillSet.skill;
      name = weaponSkill ? weaponSkill.name : "Kỹ Năng Vũ Khí";
      keyTag = "E / RMB";
      if (!eqWeapon || !weaponSkill) {
        statusCls = "warn";
        statusTxt = `🔒 KHÓA — Cần cầm ${cdef.weaponType} đúng Class`;
        desc = "Mỗi vũ khí mang 1 Kỹ Năng [E] hoàn toàn riêng biệt. Đổi vũ khí sẽ đổi ngay biểu tượng, chiêu thức & hiệu ứng chiến đấu!";
        footLeft = "Gắn vào Vũ Khí đang cầm";
        footRight = cdef.vnName;
      } else {
        const effCd = Math.max(0.5, weaponSkill.cooldown * Math.max(0.45, 1 + (p.skillCdPct || 0) / 100));
        const eCost = computeEffectiveResourceCost(weaponSkill.staminaCost ?? res.costs.skillE, p.staminaCostPct);
        const e2Cost = computeEffectiveResourceCost(res.costs.skillE2, p.staminaCostPct);
        const elMeta = ELEMENT_META[weaponSkill.element];
        const recastActive = Boolean(p.skillRecastKind && (p.skillRecastTimer ?? 0) > 0);
        if (recastActive) {
          statusCls = "gold";
          const recastLabel =
            p.skillRecastKind === "knight_prism_beam"
              ? `Tia Lăng Kính (${e2Cost} ${res.name})`
              : `Rút về Bóng Điểm Ảnh (${e2Cost} ${res.name})`;
          statusTxt = `✦ TÁI KÍCH HOẠT [E2] (${(p.skillRecastTimer ?? 0).toFixed(1)}s) · ${recastLabel}`;
        } else if (p.skillCd > 0) {
          statusCls = "cd";
          statusTxt = `⏳ Đang hồi chiêu (${p.skillCd.toFixed(1)}s) · ${eqWpnDef?.name ?? ""}`;
        } else if (p.stamina < eCost) {
          statusCls = "warn";
          statusTxt = `⚠ Thiếu ${res.name} (${Math.floor(p.stamina)}/${eCost})`;
        } else {
          statusCls = "gold";
          statusTxt = `✦ SKILL VŨ KHÍ · ${eqWpnDef?.name ?? cdef.weaponType}`;
        }
        desc = weaponSkill.detailDesc;
        const modCnt = p.exoticMods?.size ?? 0;
        const e2Note =
          p.classId === "prism_knight"
            ? ` · E2 tốn ${e2Cost} ${res.shortTag}`
            : p.classId === "bit_rogue"
              ? ` · E2 miễn phí (0 ${res.shortTag})`
              : "";
        extraBlock = `<b>Hệ nguyên tố:</b> <span style="color:${elMeta.color}">${elMeta.name}</span> · +${res.overdriveGain.skillE}% Nộ [Q]${e2Note}${
          modCnt > 0 ? ` · <span style="color:#ffe066">★ ${modCnt} Biến Thể Độc Lạ</span>` : ""
        }`;
        footLeft = `Tốn: ${eCost} ${res.name} · CD ${effCd.toFixed(1)}s`;
        footRight = `Vũ khí ${cdef.vnName}`;
      }
    } else if (kind === "ult") {
      const res = cdef.resource;
      iconKey = skillSet.ult;
      name = cdef.skills.ult.name.replace(/\s*\(Q\)/, "");
      keyTag = "Q · CỐ ĐỊNH";
      const ultPct = Math.floor(p.overdrive);
      if (ultPct >= 100) {
        statusCls = "gold";
        statusTxt = "★ NỘ 100% — SẴN SÀNG KÍCH NỔ TUYỆT KỸ CLASS!";
      } else {
        statusCls = "cd";
        statusTxt = `⚡ Kỹ Năng Cố Định Class · Nộ ${ultPct}% / 100%`;
      }
      desc = cdef.skills.ult.desc;
      extraBlock = `<b>Nguồn tích Nộ [Q] (${cdef.vnName}):</b> LMB +${res.overdriveGain.lmb}% · [E] +${res.overdriveGain.skillE}% · <span style="color:${res.color}">${res.overdriveGain.specialDesc}%</span>`;
      footLeft = `Hồi tài nguyên: ${res.passiveRefundDesc}`;
      footRight = cdef.vnName;
    } else {
      const res = cdef.resource;
      const dashCost = computeEffectiveResourceCost(res.costs.dash, p.staminaCostPct);
      iconKey = "skill_dash";
      name = "Chroma Dash & Né Hoàn Hảo";
      keyTag = "SPACE";
      if (p.dashCd > 0) {
        statusCls = "cd";
        statusTxt = `⏳ Đang hồi chiêu (${p.dashCd.toFixed(1)}s)`;
      } else if (p.stamina < dashCost) {
        statusCls = "warn";
        statusTxt = `⚠ Thiếu ${res.name} (${Math.floor(p.stamina)}/${dashCost})`;
      } else {
        statusCls = "ok";
        statusTxt = `💨 SẴN SÀNG LƯỚT NÉ (${dashCost} ${res.shortTag})`;
      }
      desc =
        `Lướt nhanh bất tử thoáng qua theo hướng di chuyển (tốn ${dashCost} ${res.name}; đi bộ = 0, chạy nhanh tốn ${res.costs.sprintPerSec}/s khi giao tranh, giảm 50% khi thám hiểm & MIỄN PHÍ trong Làng An Toàn). Lướt đúng khoảnh khắc đòn đánh địch chạm tới kích hoạt CHROMA DODGE — làm chậm thời gian, hồi +18 ${res.name} & +12% Nộ [Q]!`;
      footLeft = `Tốn: ${dashCost} ${res.name} · CD ${cdef.baseStats.dashCooldown}s`;
      footRight = `${res.name}: ${Math.floor(p.stamina)}/${p.maxStamina} (+${res.regenPerSec}/s)`;
    }

    const sig = `${kind}|${p.classId}|${iconKey}|${statusTxt}|${footLeft}|${footRight}`;
    const contentChanged = sig !== this.lastTipSig;
    if (contentChanged) {
      this.lastTipSig = sig;
      tipEl.innerHTML = `
        <div class="hst-head">
          <div class="hst-icon-wrap">
            <canvas id="hst-icon-cv" class="hst-icon" width="34" height="34"></canvas>
          </div>
          <div class="hst-title-col">
            <div class="hst-name-row">
              <span class="hst-name">${name}</span>
              <span class="hst-key">${keyTag}</span>
            </div>
            <div class="hst-status ${statusCls}">${statusTxt}</div>
          </div>
        </div>
        <div class="hst-desc">${desc}</div>
        ${extraBlock ? `<div class="hst-sub-block">${extraBlock}</div>` : ""}
        <div class="hst-foot">
          <span>${footLeft}</span>
          <span>${footRight}</span>
        </div>
      `;
      const iconCv = tipEl.querySelector("#hst-icon-cv") as HTMLCanvasElement | null;
      if (iconCv) {
        const ictx = iconCv.getContext("2d");
        if (ictx) {
          ictx.imageSmoothingEnabled = false;
          drawCodixelIcon(ictx, iconKey, 0, 0, iconCv.width);
        }
      }
    }

    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 720;
    const vpKey = `${vw}x${vh}`;
    const wasHidden = tipEl.classList.contains("hidden");
    if (wasHidden) {
      tipEl.classList.remove("hidden");
    }

    if (this.cachedTipSlotEl !== slotEl || !this.cachedTipSlotRect || this.lastTipViewport !== vpKey) {
      const rect = slotEl.getBoundingClientRect();
      this.cachedTipSlotEl = slotEl;
      this.cachedTipSlotRect = { left: rect.left, top: rect.top, width: rect.width };
    }
    if (contentChanged || wasHidden || !this.cachedTipSize || this.lastTipViewport !== vpKey) {
      this.cachedTipSize = {
        w: tipEl.offsetWidth || 286,
        h: tipEl.offsetHeight || 130,
      };
    }
    this.lastTipViewport = vpKey;

    const slotRect = this.cachedTipSlotRect;
    const tw = this.cachedTipSize.w;
    const th = this.cachedTipSize.h;
    const nextLeft = `${Math.round(Math.max(10, Math.min(vw - tw - 10, slotRect.left + slotRect.width / 2 - tw / 2)))}px`;
    const nextTop = `${Math.round(Math.max(10, slotRect.top - th - 10))}px`;
    if (this.lastTipLeft !== nextLeft) {
      this.lastTipLeft = nextLeft;
      tipEl.style.left = nextLeft;
    }
    if (this.lastTipTop !== nextTop) {
      this.lastTipTop = nextTop;
      tipEl.style.top = nextTop;
    }
  }

  private _renderGoldGuide() {
    const el = this.goldGuideEl;
    if (!el) return;
    if (!this.goldGuideOpen) {
      el.classList.add("hidden");
      return;
    }

    const gold = this.game.inv.gold;
    const nextBp = BACKPACK_UPGRADES.find((u) => u.tier === this.game.inv.backpackTier + 1);
    const wpn = this.game.inv.getValidEquippedWeapon(this.game.player.classId);
    const enhInfo = wpn ? this.game.forge.getEnhanceInfo(wpn, this.game.inv, false) : null;
    const enhancePrice = enhInfo && enhInfo.goldCost > 0 ? enhInfo.goldCost : 58;
    const biomeBanner =
      GACHA_BANNERS.find((b) => b.biome === this.game.currentBiome) ?? GACHA_BANNERS[0];
    const gachaKeyPrice = this.game.gacha.getKeyGoldPrice(biomeBanner.id);
    const hunterSec = Math.ceil(this.game.player.goldBuffTime ?? 0);

    const statusBadge = (cost: number) =>
      gold >= cost
        ? `<span class="hgg-ok">Đủ (${cost}G)</span>`
        : `<span class="hgg-need">${cost}G</span>`;

    const bpRow = nextBp
      ? `<li><span class="hgg-row-lbl">${renderPixelIcon("bag", 13)} Balo → ${nextBp.totalSlots} ô</span>${statusBadge(nextBp.price)}</li>`
      : `<li><span class="hgg-row-lbl">${renderPixelIcon("bag", 13)} Balo</span><span class="hgg-ok">MAX 80</span></li>`;

    el.innerHTML = `
      <div class="hgg-head">
        <span>${renderPixelIcon("coin", 14)} <b>${gold} G</b></span>
        <button type="button" class="hgg-close" data-gold-act="close" aria-label="Đóng">✕</button>
      </div>
      ${hunterSec > 0 ? `<div class="hgg-active-buff">${renderPixelIcon("spark", 12)} +25% Vàng (${hunterSec}s)</div>` : ""}
      <ul class="hgg-list">
        <li><span class="hgg-row-lbl">${renderPixelIcon("anvil", 13)} Cường hóa &amp; Rèn</span>${statusBadge(enhancePrice)}</li>
        <li><span class="hgg-row-lbl">${renderPixelIcon("spark", 13)} Chúc Phúc 5p (+ATK/+25% G)</span>${statusBadge(100)}</li>
        <li><span class="hgg-row-lbl">${renderPixelIcon("potion", 13)} Thuốc &amp; Bùa (Mira)</span>${statusBadge(20)}</li>
        ${bpRow}
        <li><span class="hgg-row-lbl">${renderPixelIcon("gacha", 13)} Chìa Gacha (${escapeHtml(biomeBanner.seasonTag.split("·")[0].trim())})</span>${statusBadge(gachaKeyPrice)}</li>
      </ul>
      <div class="hgg-foot">
        <button type="button" class="px-btn sm warn" data-gold-act="gacha">${renderPixelIcon("gacha", 13)} Gacha</button>
        <button type="button" class="px-btn sm" data-gold-act="bag">${renderPixelIcon("bag", 13)} Balo [I]</button>
      </div>
    `;
    el.classList.remove("hidden");
  }
}
