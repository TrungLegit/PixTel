import { getClassDef } from "../data/classes";
import { ELEMENT_META } from "../data/elements";
import { ENEMIES } from "../data/enemies";
import { ALL_SET_BONUSES } from "../data/sets";
import {
  CONSUMABLE_GROUP_LABELS,
  ITEMS,
  RARITY_INFO,
  SLOT_LABELS,
  getDismantleShardYield,
  getItemEffectiveStats,
  getTierBadge,
} from "../data/items";
import { EQUIP_SLOTS, type EquipSlot, type ItemDef, type ItemInstance } from "../data/types";
import { getWeaponSkillForItem } from "../data/weaponSkills";
import { drawItemIcon } from "../graphics/itemIcons";
import { clearFrame, createFrame, createFx } from "../vfx/pixelfx/core/index.js";
import * as rarityAuraMod from "../vfx/pixelfx/fx/pixtel/rarity-aura.js";
import * as cursedAuraMod from "../vfx/pixelfx/fx/pixtel/cursed-aura.js";
import type { PixelfxFrame, PixelfxInstance, PixelfxModule } from "../vfx/pixelfxTypes";
import {
  RARITY_PAL_BY_AURA,
  RARITY_TIER_BY_AURA,
  resolveUiAuraKind,
  type UiAuraKind,
} from "../vfx/uiRarityFx";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import { buildWikiItemUrl } from "../wiki/wikiLinks";

import type { ItemCatalogOverride } from "../net/mailboxTypes";

const INTERACTIVE_ACTION_SELECTOR =
  "button, [data-buy], [data-buy-backpack], [data-upgrade-bag], [data-accept], [data-turnin], [data-craft], a, input, select";
const EXPLICIT_ACTION_SELECTOR =
  "[data-buy], [data-buy-backpack], [data-upgrade-bag], [data-accept], [data-turnin], [data-craft], a, input, select";

const CAPE_LABELS: Record<string, string> = {
  cape_t1: "Khăn Choàng Du Mục",
  cape_t2: "Áo Choàng Thảo Nguyên",
  cape_t3: "Áo Choàng Khúc Xạ",
  cape_t4: "Áo Choàng Dung Nham",
  cape_t5: "Cánh Quang Phổ",
};

const RANGER_SUBTYPE_LABELS: Record<string, string> = {
  shortbow: "Đoản Cung (Tốc Bắn Cao)",
  recurve_bow: "Cung Phản Khúc (Bắn Đôi N3)",
  longbow: "Trường Cung (Tầm Xa · Xuyên Đích)",
  elemental_bow: "Cung Nguyên Tố (Khuếch Đại Phản Ứng)",
  light_crossbow: "Nỏ Nhẹ (Nạp Nhanh · Cơ Động)",
  repeating_crossbow: "Liên Nỏ (Xả Tên Đôi Liên Hoàn)",
  heavy_crossbow: "Trọng Nỏ (Xuyên Giáp · Phá Khiên)",
  precision_crossbow: "Nỏ Bắn Tỉa (Chí Mạng Điểm Yếu)",
};

/** High-contrast ink colors for item names inside the dark walnut plaque */
const PLAQUE_NAME_COLORS: Record<string, string> = {
  common: "#f0ede4",
  uncommon: "#4ade80",
  rare: "#60a5fa",
  epic: "#c084fc",
  cursed: "#fb7185",
  legendary: "#facc15",
};

interface ResolvedReviewItem {
  def: ItemDef;
  inst: ItemInstance;
  isEquipped: boolean;
  equippedSlot: EquipSlot | null;
  sourceKind: string;
}

function isMobileTouchActive(): boolean {
  if (typeof document !== "undefined") {
    if (document.documentElement?.dataset?.inputMode === "mobile-touch") return true;
    if (document.body?.classList?.contains?.("is-mobile-touch")) return true;
    if (document.documentElement?.dataset?.inputMode === "desktop-mouse") return false;
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      return window.matchMedia("(pointer: coarse)").matches && (window.innerWidth <= 960 || window.innerHeight <= 540);
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Global Hover Item Review Frame:
 * Renders a 16-bit carved bronze / vintage scroll plaque whenever hovering items
 * across Inventory, Equipment, Shop, Forge, Quests, or HUD Hotbar.
 * Features a live 72x72 pixelfx showcase pedestal, smart viewport edge-flipping,
 * and color-coded stat delta comparison against currently equipped gear.
 */
export class ItemReviewTooltip {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private activeTargetEl: HTMLElement | null = null;
  private currentDef: ItemDef | null = null;
  private currentAura: UiAuraKind | null = null;

  // Live 72x72 two-buffer pixelfx showcase pedestal
  private readonly fxSize = 72;
  private fxFrame: PixelfxFrame;
  private colorCanvas: HTMLCanvasElement;
  private colorCtx: CanvasRenderingContext2D;
  private colorImg: ImageData;
  private colorU32: Uint32Array;
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private lightImg: ImageData;
  private lightU32: Uint32Array;
  private liveFx: PixelfxInstance | null = null;
  private pedestalCanvas: HTMLCanvasElement | null = null;
  private pedestalCtx: CanvasRenderingContext2D | null = null;
  private pedestalBgCanvas: HTMLCanvasElement | null = null;

  private rafId = 0;
  private lastT = 0;
  private fxAccum = 0;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private lastTouchAt = 0;
  private cachedRootWidth = 0;
  private cachedRootHeight = 0;
  private cachedTargetFallbackPos: { right: number; top: number } | null = null;
  private lastMaxHeight = "";
  private lastFlipX = "";
  private lastFlipY = "";
  private lastLeftPx = Number.NaN;
  private lastTopPx = Number.NaN;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("item-review-tooltip")!;

    const s = this.fxSize;
    this.fxFrame = createFrame(s, s, 0, 0);

    this.colorCanvas = document.createElement("canvas");
    this.colorCanvas.width = s;
    this.colorCanvas.height = s;
    this.colorCtx = this.colorCanvas.getContext("2d")!;
    this.colorImg = this.colorCtx.createImageData(s, s);
    this.colorU32 = new Uint32Array(this.colorImg.data.buffer);

    this.lightCanvas = document.createElement("canvas");
    this.lightCanvas.width = s;
    this.lightCanvas.height = s;
    this.lightCtx = this.lightCanvas.getContext("2d")!;
    this.lightImg = this.lightCtx.createImageData(s, s);
    this.lightU32 = new Uint32Array(this.lightImg.data.buffer);

    this._bakePedestalBg();
    this._bindGlobalEvents();
  }

  private _bakePedestalBg() {
    if (typeof document === "undefined") return;
    const s = this.fxSize;
    const bg = document.createElement("canvas");
    bg.width = s;
    bg.height = s;
    const ctx = bg.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    // Dark recessed obsidian showcase well with antique brass pins
    ctx.fillStyle = "#16101c";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#2b1d12";
    ctx.fillRect(2, 2, s - 4, s - 4);
    ctx.fillStyle = "#120e1a";
    ctx.fillRect(4, 4, s - 8, s - 8);

    // Subtle pixel floor pedestal line
    ctx.fillStyle = "#261f33";
    ctx.fillRect(14, s - 14, s - 28, 3);
    ctx.fillStyle = "#3a2e4d";
    ctx.fillRect(18, s - 15, s - 36, 1);

    // Brass rivets on pedestal corners
    ctx.fillStyle = "#e8c86a";
    ctx.fillRect(4, 4, 2, 2);
    ctx.fillRect(s - 6, 4, 2, 2);
    ctx.fillRect(4, s - 6, 2, 2);
    ctx.fillRect(s - 6, s - 6, 2, 2);
    this.pedestalBgCanvas = bg;
  }

  private _asElement(node: EventTarget | null): HTMLElement | null {
    if (!node) return null;
    if (typeof (node as HTMLElement).closest === "function") return node as HTMLElement;
    return (node as Node).parentElement ?? null;
  }

  private _bindGlobalEvents() {
    document.addEventListener("mouseover", (ev) => {
      const raw = this._asElement(ev.target);
      const actionEl = raw?.closest(INTERACTIVE_ACTION_SELECTOR) as HTMLElement | null;
      if (Date.now() - this.lastTouchAt < 750) {
        return;
      }

      const target = raw?.closest("[data-review-uid], [data-review-def]") as HTMLElement | null;
      if (actionEl) {
        const isExplicitAction = actionEl.matches(EXPLICIT_ACTION_SELECTOR);
        if (isExplicitAction || !target || actionEl !== target) {
          this.hide();
          return;
        }
      }

      if (!target) return;
      if (isMobileTouchActive() && target.closest("#modal-inventory")) {
        this.hide();
        return;
      }
      this.lastMouseX = ev.clientX;
      this.lastMouseY = ev.clientY;
      if (target !== this.activeTargetEl) {
        this.activeTargetEl = target;
        this._showForTarget(target, ev.clientX, ev.clientY);
      } else {
        this._position(ev.clientX, ev.clientY);
      }
    });

    document.addEventListener("mousemove", (ev) => {
      this.lastMouseX = ev.clientX;
      this.lastMouseY = ev.clientY;
      if (!this.activeTargetEl) return;
      if (this.activeTargetEl.isConnected === false) {
        this.hide();
        return;
      }
      this._position(ev.clientX, ev.clientY);
    });

    document.addEventListener("mouseout", (ev) => {
      if (!this.activeTargetEl) return;
      if (Date.now() - this.lastTouchAt < 750) return;
      const related = this._asElement(ev.relatedTarget);
      if (!related || !this.activeTargetEl.contains(related)) {
        const nextTarget = related?.closest("[data-review-uid], [data-review-def]") as HTMLElement | null;
        if (!nextTarget) {
          this.hide();
        }
      }
    });

    document.addEventListener(
      "pointerdown",
      (ev) => {
        const raw = this._asElement(ev.target);
        if (raw && this.root.contains(raw)) return;
        if (ev.pointerType === "touch") {
          this.lastTouchAt = Date.now();
        }
        if (raw?.closest(INTERACTIVE_ACTION_SELECTOR)) {
          this.hide();
          return;
        }
      },
      true
    );

    document.addEventListener(
      "click",
      (ev) => {
        const raw = this._asElement(ev.target);
        if (raw && this.root.contains(raw)) return;
        if (raw?.closest(INTERACTIVE_ACTION_SELECTOR)) {
          this.hide();
          return;
        }
      },
      true
    );

    document.addEventListener(
      "touchstart",
      (ev) => {
        const raw = this._asElement(ev.target);
        if (raw && this.root.contains(raw)) return;
        this.lastTouchAt = Date.now();
        if (raw?.closest(INTERACTIVE_ACTION_SELECTOR)) {
          this.hide();
          return;
        }
        const target = raw?.closest("[data-review-uid], [data-review-def]") as HTMLElement | null;
        if (!target || target.dataset.reviewSource === "hud" || target.closest("#modal-inventory")) {
          if (this.activeTargetEl) this.hide();
          return;
        }
        const t = ev.changedTouches[0];
        if (!t) return;
        this.lastMouseX = t.clientX;
        this.lastMouseY = t.clientY;
        this.activeTargetEl = target;
        this._showForTarget(target, t.clientX, t.clientY);
      },
      { passive: true }
    );

    document.addEventListener("scroll", () => this.hide(), true);
    window.addEventListener("blur", () => this.hide());
    window.addEventListener(
      "resize",
      () => {
        this.cachedRootWidth = 0;
        this.cachedRootHeight = 0;
        this.cachedTargetFallbackPos = null;
      },
      { passive: true }
    );
    window.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") this.hide();
    });
  }

  hide() {
    this.activeTargetEl = null;
    this.currentDef = null;
    this.currentAura = null;
    this.liveFx = null;
    this.pedestalCanvas = null;
    this.pedestalCtx = null;
    this.cachedRootWidth = 0;
    this.cachedRootHeight = 0;
    this.cachedTargetFallbackPos = null;
    this.lastMaxHeight = "";
    this.lastFlipX = "";
    this.lastFlipY = "";
    this.lastLeftPx = Number.NaN;
    this.lastTopPx = Number.NaN;
    this.root.classList.remove("inv-mockup-tooltip", "inv-bronze-tooltip");
    this.root.removeAttribute("data-flip-x");
    this.root.removeAttribute("data-flip-y");
    this.root.style.width = "";
    this.root.style.height = "";
    this.root.style.maxHeight = "";
    this.root.classList.add("hidden");
    this.root.setAttribute("aria-hidden", "true");
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private _resolveTarget(target: HTMLElement): ResolvedReviewItem | null {
    const uid = target.dataset.reviewUid;
    const sourceKind = target.dataset.reviewSource ?? "";
    if (uid) {
      const found = this.game.inv.findByUid(uid);
      if (found) {
        const def = ITEMS[found.item.defId];
        if (!def) return null;
        return {
          def,
          inst: found.item,
          isEquipped: found.location !== "bag",
          equippedSlot: found.location === "bag" ? null : found.location,
          sourceKind,
        };
      }
      const inStash = this.game.inv.findInStash(uid);
      if (inStash) {
        const def = ITEMS[inStash.defId];
        if (!def) return null;
        return {
          def,
          inst: inStash,
          isEquipped: false,
          equippedSlot: null,
          sourceKind: "stash",
        };
      }
    }

    const defId = target.dataset.reviewDef;
    if (!defId) return null;
    const def = ITEMS[defId];
    if (!def) return null;
    const enh = Number(target.dataset.reviewEnh || 0) || 0;
    const owned = Math.max(0, this.game.inv.countItem(defId));

    return {
      def,
      inst: { uid: "", defId, qty: Math.max(1, owned), enhanceLevel: enh },
      isEquipped: false,
      equippedSlot: null,
      sourceKind,
    };
  }

  private _showForTarget(target: HTMLElement, mx: number, my: number) {
    const resolved = this._resolveTarget(target);
    if (!resolved) {
      this.hide();
      return;
    }
    sfx.playItemInspect(resolved.def.rarity);

    const { def, inst, isEquipped, sourceKind } = resolved;

    // Mask un-unlocked hidden items completely to avoid leaking secrets
    if (def.isHidden && !this.game.isHiddenItemUnlocked(def.id)) {
      this.root.innerHTML = `
        <div class="review-head-plaque">
          <div style="width:72px;height:72px;border:2px dashed #9b7ce0;background:#120e1a;display:flex;align-items:center;justify-content:center;color:#ffe066;font-size:24px;font-weight:700">?</div>
          <div class="review-head-meta">
            <div class="review-badges-row">
              <span class="review-wax-seal" style="color:#ffe066;border-color:#ff9922;background:#301b3d">✦ ẨN</span>
              <span class="review-rarity-txt" style="color:#c266ff">[Cổ Vật Bí Ẩn]</span>
            </div>
            <div class="review-item-name" style="color:#ffe066">??? — Cổ Vật Chưa Mở Khóa</div>
            <div class="review-sub-line">Thông số & danh tính bị phong ấn</div>
          </div>
        </div>
        <div class="rope-divider"></div>
        <div class="review-lore">“${def.hiddenHint ?? "Khám phá Lò Rèn Lăng Kính hoặc đánh bại Boss để giải phong ấn cổ vật này."}”</div>
      `;
      this.pedestalCanvas = null;
      this.pedestalCtx = null;
      this.currentDef = null;
      this.liveFx = null;
      this.root.classList.remove("hidden");
      this.root.setAttribute("aria-hidden", "false");
      this._position(mx, my);
      return;
    }

    const rInfo = RARITY_INFO[def.rarity];
    const tInfo = getTierBadge(def);
    const aura = resolveUiAuraKind(def.rarity, inst.enhanceLevel);

    const classReqName =
      def.requiredClass && def.requiredClass !== "all"
        ? getClassDef(def.requiredClass).vnName
        : "Tất cả Class";
    const classMismatch =
      def.requiredClass &&
      def.requiredClass !== "all" &&
      def.requiredClass !== this.game.player.classId;

    const slotLabel = def.slot
      ? SLOT_LABELS[def.slot]
      : def.category === "consumable"
        ? "Tiêu Thụ"
        : "Nguyên Liệu";

    // Body sections
    let bodyHtml = "";
    let footerLeft = "";

    if (def.category === "equipment") {
      const st = getItemEffectiveStats(inst);
      const diff = !isEquipped ? this.game.inv.compareWithEquipped(inst) : null;
      const curEquipped = !isEquipped && def.slot ? this.game.inv.equipment[def.slot] : undefined;
      const curEquippedDef = curEquipped ? ITEMS[curEquipped.defId] : undefined;
      const compareBannerHtml = !isEquipped && def.slot
        ? `<div class="review-compare-banner">${
            curEquippedDef
              ? `So với đang mặc: <b>${curEquippedDef.name}${curEquipped!.enhanceLevel > 0 ? ` +${curEquipped!.enhanceLevel}` : ""}</b>`
              : `Ô ${SLOT_LABELS[def.slot]} đang trống (+Toàn bộ chỉ số)`
          }</div>`
        : "";
      // [label, val, diffVal, unit, deltaTag, lowerIsBetter]
      const rows: [string, number, number | undefined, string, string, boolean?][] = [
        ["ATK (STR)", st.atk, diff?.atk, "", "STR"],
        ["MAG (INT)", st.mag, diff?.mag, "", "INT"],
        ["DEF", st.def, diff?.def, "", "DEF"],
        ["HP (VIT)", st.maxHp, diff?.maxHp, "", "VIT"],
        ["SPD (AGI)", st.spd, diff?.spd, "", "AGI"],
        ["TỐC ĐÁNH", st.aspdPct, diff?.aspdPct, "%", "ASPD"],
        ["CHÍ MẠNG", st.crit, diff?.crit, "%", "CRIT"],
        ["ST CHÍ MẠNG", st.critDmgPct, diff?.critDmgPct, "%", "CRIT DMG"],
        ["HÚT MÁU", st.lifestealPct, diff?.lifestealPct, "%", "HÚT MÁU"],
        ["KHÁNG LỬA", st.fireResPct, diff?.fireResPct, "%", "KHÁNG"],
        ["TỐC CHẠY %", st.moveSpeedPct, diff?.moveSpeedPct, "%", "MOVE"],
        ["NGUYÊN TỐ", st.elementBonus, diff?.elementBonus, "%", "ELEM"],
        ["THỂ LỰC", st.maxStamina, diff?.maxStamina, "", "STAM"],
        ["PHÁ GIÁP", st.poiseBreakPct, diff?.poiseBreakPct, "%", "PHÁ GIÁP"],
        ["XUYÊN GIÁP", st.armorPenPct, diff?.armorPenPct, "%", "XUYÊN"],
        ["ST ĐẠN", st.projDmgPct, diff?.projDmgPct, "%", "ST ĐẠN"],
        ["TỐC ĐẠN", st.projSpeedPct, diff?.projSpeedPct, "%", "TỐC ĐẠN"],
        ["TẦM BẮN", st.rangePct, diff?.rangePct, "%", "TẦM"],
        ["GIẢM CD [E]", st.skillCdPct, diff?.skillCdPct, "%", "CD", true],
      ];

      const statLines = rows
        .filter(([, val, d]) => val !== 0 || (d !== undefined && d !== 0))
        .map(([lbl, val, d, unit, deltaTag, lowerIsBetter]) => {
          const valSign = val >= 0 ? `+${val}` : `${val}`;
          let diffHtml = "";
          if (d !== undefined && d !== 0) {
            const isUpgrade = lowerIsBetter ? d < 0 : d > 0;
            const dText = `${d > 0 ? "+" : ""}${d}${unit} ${deltaTag}`;
            diffHtml = isUpgrade
              ? `<span class="review-diff-up">${dText} ▲</span>`
              : `<span class="review-diff-down">${dText} ▼</span>`;
          }
          return `<div class="review-stat-row"><span>${lbl}</span><b>${valSign}${unit}</b>${diffHtml}</div>`;
        })
        .join("");

      const dollFeatures: string[] = [];
      if (def.capeKey && CAPE_LABELS[def.capeKey]) {
        dollFeatures.push(`Kèm ${CAPE_LABELS[def.capeKey]}`);
      } else if (def.slot === "weapon") {
        dollFeatures.push(inst.enhanceLevel >= 5 ? "Vũ khí cầm tay (+5 phát sáng)" : "Hiển thị vũ khí cầm tay");
      } else if (def.slot === "helmet") {
        dollFeatures.push("Thay đổi Mũ nhân vật");
      } else if (def.slot === "armor") {
        dollFeatures.push("Thay đổi Giáp thân");
      } else if (def.slot === "accessory") {
        dollFeatures.push("Nhẫn quang phổ bay quanh");
      }

      let infuseNote = "";
      if (def.rangerSpec) {
        const subLbl = RANGER_SUBTYPE_LABELS[def.rangerSpec.subtype] ?? def.rangerSpec.subtype;
        const magLbl = def.rangerSpec.magazineSize ? ` · Băng ${def.rangerSpec.magazineSize} phát [R]` : "";
        infuseNote += `<div class="review-doll-note" style="border-left-color:#38e89e;color:#d1fae5">🏹 Phân nhánh: <b>${subLbl}</b>${magLbl}</div>`;
      }
      const innateEl = def.innateElement ?? def.rangerSpec?.element;
      if (innateEl && ELEMENT_META[innateEl]) {
        const iem = ELEMENT_META[innateEl];
        infuseNote += `<div class="review-doll-note" style="border-left-color:${iem.color};color:${iem.color}">◈ Nguyên tố gốc: <b>Hệ ${iem.name}</b> (Kích phản ứng ngay từ +0)</div>`;
      }
      if (inst.enhanceLevel >= 5 && inst.infusedElement) {
        const em = ELEMENT_META[inst.infusedElement];
        infuseNote += `<div class="review-doll-note" style="border-left-color:${em.color}">★ Khảm Sắc Tố [+5]: <b>Hệ ${em.name}</b> (${em.infuseBonusDesc ?? "+8% ELEM"})</div>`;
      }
      if (inst.enhanceLevel >= 10 && def.slot === "weapon") {
        infuseNote += `<div class="review-doll-note" style="border-left-color:#ff88f2">★ Thức Tỉnh [+10]: <b>Khúc Xạ Lăng Kính (Prism)</b></div>`;
      }

      const weaponSkill = def.slot === "weapon" ? getWeaponSkillForItem(def.id) : null;
      const weaponSkillHtml = weaponSkill
        ? `<div class="review-doll-note review-skill-note" style="border-left-color:${weaponSkill.accent};color:#f6eedb">⚔ <b style="color:${weaponSkill.accent}">Kỹ Năng Vũ Khí [E]: ${weaponSkill.name}</b> (${weaponSkill.cooldown}s · ${ELEMENT_META[weaponSkill.element].name})<br/>${weaponSkill.detailDesc}</div>`
        : "";
      const exoticSourceHtml = def.dropOnly
        ? `<div class="review-doll-note" style="border-left-color:#e03c68;color:#fda4af">★ TRANG BỊ ĐỘC LẠ · Chỉ rơi khi hạ Quái & Boss (Không bán/không rèn)</div>`
        : def.seasonalBannerId
          ? `<div class="review-doll-note" style="border-left-color:#c084fc;color:#e9d5ff">✦ ĐỘC QUYỀN RƯƠNG GACHA MÙA [K]</div>`
          : "";
      const passiveHtml = def.passive
        ? `<div class="review-doll-note" style="border-left-color:${def.passive.isCurse ? "#f43f5e" : "#f59e0b"};color:${def.passive.isCurse ? "#fda4af" : "#fef08a"}">✦ <b>${def.passive.name}</b>${def.passive.cooldownSec ? ` (CD ${def.passive.cooldownSec}s)` : ""}: ${def.passive.description}</div>`
        : def.passiveDesc
          ? `<div class="review-doll-note" style="border-left-color:#f59e0b;color:#fde68a">✦ ${def.passiveDesc}</div>`
          : "";
      const hiddenSourceNote = def.isHidden
        ? `<div class="review-doll-note" style="border-left-color:#ff9922;color:#fed7aa">✦ CỔ VẬT ẨN · ${
            def.hiddenSource === "craft_only"
              ? "Nguồn: Chỉ Chế Tạo tại Lò Rèn Lăng Kính"
              : `Nguồn: Độc quyền Boss ${def.sourceBossId ? ENEMIES[def.sourceBossId]?.name ?? def.sourceBossId : ""}`
          }</div>`
        : "";

      // Set bonus block
      let setHtml = "";
      if (def.setId && ALL_SET_BONUSES[def.setId]) {
        const setDef = ALL_SET_BONUSES[def.setId];
        let equippedPieces = 0;
        for (const s of EQUIP_SLOTS) {
          const eq = this.game.inv.equipment[s];
          if (eq && ITEMS[eq.defId]?.setId === def.setId) equippedPieces++;
        }
        const topLine = setDef.maxPieces === 3 ? setDef.threePieceLabel : setDef.fourPieceLabel;
        const topActive = setDef.maxPieces === 3 ? equippedPieces >= 3 : equippedPieces >= 4;
        setHtml = `
          <div class="review-set-box">
            <div class="review-set-title">✦ BỘ: ${setDef.name} (${equippedPieces}/${setDef.maxPieces})</div>
            <div class="review-set-line ${equippedPieces >= 2 ? "on" : ""}">${setDef.twoPieceLabel}</div>
            ${topLine ? `<div class="review-set-line ${topActive ? "on" : ""}">${topLine}</div>` : ""}
          </div>
        `;
      }

      const shards = getDismantleShardYield(inst);
      footerLeft = `Phân rã: <b>+${shards} Mảnh LK</b>`;

      bodyHtml = `
        ${compareBannerHtml}
        <div class="review-stats-grid">${statLines}</div>
        ${weaponSkillHtml}
        ${exoticSourceHtml}
        ${infuseNote}
        ${hiddenSourceNote}
        ${passiveHtml}
        ${dollFeatures.length ? `<div class="review-doll-note">✦ Paper-Doll: ${dollFeatures.join(" · ")}</div>` : ""}
        ${setHtml}
      `;
    } else if (def.category === "consumable") {
      const spec = def.consumableSpec;
      const owned = this.game.inv.countItem(def.id);
      const grp = spec?.group ? CONSUMABLE_GROUP_LABELS[spec.group] : null;
      const effects: string[] = [];
      if (spec?.hpPct) effects.push(`Hồi +${Math.round(spec.hpPct * 100)}% HP`);
      if (spec?.staminaPct) effects.push(`Hồi +${Math.round(spec.staminaPct * 100)}% Thể lực`);
      if (spec?.speedPct) effects.push(`+${Math.round(spec.speedPct * 100)}% Tốc chạy`);
      if (spec?.atkPct) effects.push(`+${Math.round(spec.atkPct * 100)}% ATK`);
      if (spec?.critBonus) effects.push(`+${spec.critBonus}% CRIT`);
      if (spec?.defPct) effects.push(`Giảm ${Math.round(spec.defPct * 100)}% ST nhận (+12 DEF)`);
      if (spec?.overdriveGain) effects.push(`+${spec.overdriveGain}% Nộ [Q]`);
      if (spec?.invulnSec) effects.push(`${spec.invulnSec}s Bất tử`);
      if (spec?.cleanseSlow) effects.push("Giải làm chậm");
      const dur = spec?.shieldSec ?? spec?.durationSec;
      if (dur) effects.push(`Hiệu lực ${dur}s`);

      const hotkeyIndex =
        spec?.group === "hp" ? 1 : spec?.group === "stamina" ? 2 : spec?.group === "power" ? 3 : 4;
      bodyHtml = `
        <div class="review-tags-row">
          <span class="review-tag-chip">Phím nhanh [${hotkeyIndex}] ${grp ? `· ${grp.label}` : ""}</span>
          <span class="review-tag-chip">Trong túi: <b>x${owned}</b></span>
        </div>
        <div class="review-effects-box">${effects.map((e) => `<span class="review-effect-pill">✦ ${e}</span>`).join("")}</div>
      `;
      footerLeft = sourceKind === "hud" ? "Click phím để dùng ngay" : `Đang giữ: <b>x${owned}</b>`;
    } else {
      const owned = this.game.inv.countItem(def.id);
      const isGachaKey = Boolean(def.gachaKeyBiome);
      bodyHtml = `
        <div class="review-tags-row">
          <span class="review-tag-chip">${isGachaKey ? "🗝 Chìa Rương Gacha Mùa [K]" : "Khoáng sản & Chế tác"}</span>
          <span class="review-tag-chip">Trong túi: <b>x${owned}</b></span>
        </div>
        ${isGachaKey ? `<div class="review-doll-note" style="border-left-color:#c084fc;color:#e9d5ff">★ Nhấn phím [K] hoặc lại Đài Gacha Thị Trấn để mở Rương Mùa!</div>` : ""}
      `;
      footerLeft = `Trong túi: <b>x${owned}</b>`;
    }

    const overrides = (globalThis as { __pixtelItemOverrides?: Map<string, ItemCatalogOverride> })
      .__pixtelItemOverrides;
    const ov = overrides?.get(def.id);
    const effectiveBuyPrice =
      ov?.enabled === false
        ? null
        : ov && typeof ov.buyPrice === "number" && Number.isFinite(ov.buyPrice) && ov.buyPrice >= 0
          ? ov.buyPrice
          : typeof def.buyPrice === "number" && def.buyPrice >= 0
            ? def.buyPrice
            : null;
    const effectiveBaseSell =
      ov && typeof ov.sellPrice === "number" && Number.isFinite(ov.sellPrice) && ov.sellPrice >= 0
        ? ov.sellPrice
        : def.sellPrice;
    const buyText = effectiveBuyPrice !== null ? `Mua <b>${effectiveBuyPrice}G</b> · ` : "";
    const sellVal =
      def.category === "equipment" ? effectiveBaseSell + inst.enhanceLevel * 12 : effectiveBaseSell;
    const footerRight = `${buyText}Bán <b>${sellVal}G</b>`;

    const enhBadge =
      inst.enhanceLevel > 0 ? ` <span class="review-enh-badge">+${inst.enhanceLevel}</span>` : "";
    const reqLv = Math.max(1, inst.requiredLevel ?? def.requiredLevel ?? 1);
    const lvLocked = def.category === "equipment" && this.game.player.level < reqLv;
    const reqLvSuffix = reqLv > 1 ? ` · ${lvLocked ? `🔒 LV.${reqLv}` : `LV.${reqLv}`}` : "";

    this.root.innerHTML = `
      <div class="review-head-plaque">
        <canvas id="review-pedestal-cv" class="review-pedestal" width="72" height="72"></canvas>
        <div class="review-head-meta">
          <div class="review-badges-row">
            <span class="review-wax-seal" style="color:${tInfo.color};border-color:${tInfo.color};background:${tInfo.bg}">${tInfo.badge}</span>
            <span class="review-rarity-txt" style="color:${rInfo.color}">[${rInfo.label}]</span>
            ${isEquipped ? `<span class="review-equipped-tag">★ ĐANG MẶC</span>` : ""}
          </div>
          <div class="review-item-name" style="color:${PLAQUE_NAME_COLORS[def.rarity] ?? rInfo.color}">
            ${def.name}${enhBadge}
          </div>
          <div class="review-sub-line">
            ${tInfo.label} · ${slotLabel}
          </div>
          ${
            def.category === "equipment"
              ? `<div class="review-class-line ${classMismatch || lvLocked ? "mismatch" : ""}">Yêu cầu: ${classReqName}${reqLvSuffix}</div>`
              : ""
          }
        </div>
      </div>
      <div class="rope-divider"></div>
      ${bodyHtml}
      <div class="review-lore">“${def.lore ?? def.desc}”</div>
      <div class="rope-divider"></div>
      <div class="review-foot">
        <span>${footerLeft}</span>
        <a class="review-wiki-link" href="${buildWikiItemUrl(def.id)}" target="_blank" rel="noopener noreferrer" style="color:#1b4f72;text-decoration:underline">🌐 Wiki</a>
        <span>${footerRight}</span>
      </div>
    `;

    this.pedestalCanvas = this.root.querySelector("#review-pedestal-cv") as HTMLCanvasElement | null;
    this.pedestalCtx = this.pedestalCanvas?.getContext("2d") ?? null;
    this.currentDef = def;
    this.currentAura = aura;

    if (aura) {
      const mod = (aura === "cursed" ? cursedAuraMod : rarityAuraMod) as PixelfxModule;
      this.liveFx = createFx(mod, {
        x: this.fxSize / 2,
        y: this.fxSize / 2,
        palette: RARITY_PAL_BY_AURA[aura],
        tier: RARITY_TIER_BY_AURA[aura],
        radius: 23,
        seed: aura === "legendary" ? 73 : aura === "cursed" ? 66 : aura === "epic" ? 47 : 31,
      });
    } else {
      this.liveFx = null;
    }

    this._renderPedestalFrame();

    this.cachedRootWidth = 0;
    this.cachedRootHeight = 0;
    this.cachedTargetFallbackPos = null;
    this.lastLeftPx = Number.NaN;
    this.lastTopPx = Number.NaN;
    this.root.style.width = "";
    this.root.style.height = "";
    this.root.classList.remove("inv-mockup-tooltip");
    this.root.classList.toggle("inv-bronze-tooltip", Boolean(target.closest("#modal-inventory")));
    this.root.classList.remove("hidden");
    this.root.setAttribute("aria-hidden", "false");
    this._position(mx, my);

    if (this.liveFx) {
      this._startLoop();
    } else if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private _renderPedestalFrame() {
    const ctx = this.pedestalCtx;
    const def = this.currentDef;
    if (!ctx || !def) return;

    const s = this.fxSize;
    ctx.imageSmoothingEnabled = false;

    if (this.pedestalBgCanvas) {
      ctx.drawImage(this.pedestalBgCanvas, 0, 0);
    } else {
      ctx.fillStyle = "#16101c";
      ctx.fillRect(0, 0, s, s);
    }

    if (this.liveFx) {
      clearFrame(this.fxFrame);
      this.liveFx.draw(this.fxFrame, "back");
      this._blitFrame(ctx);
    }

    // Crisp 2x codixel icon (48x48) centered on the 72x72 pedestal
    drawItemIcon(ctx, def, 48, 12, 12);

    if (this.liveFx) {
      clearFrame(this.fxFrame);
      this.liveFx.draw(this.fxFrame, "front");
      this._blitFrame(ctx);
    }
  }

  private _blitFrame(ctx: CanvasRenderingContext2D) {
    this.colorU32.set(this.fxFrame.color);
    this.colorCtx.putImageData(this.colorImg, 0, 0);
    ctx.drawImage(this.colorCanvas, 0, 0);

    this.lightU32.set(this.fxFrame.light);
    this.lightCtx.putImageData(this.lightImg, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(this.lightCanvas, 0, 0);
    ctx.restore();
  }

  private _startLoop() {
    if (this.rafId) return;
    this.lastT = performance.now();
    this.fxAccum = 0;
    const tick = (now: number) => {
      if (
        !this.activeTargetEl ||
        this.activeTargetEl.isConnected === false ||
        this.root.isConnected === false ||
        this.root.classList.contains("hidden")
      ) {
        this.hide();
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastT) / 1000));
      this.lastT = now;

      if (this.liveFx && (typeof document === "undefined" || !document.hidden)) {
        this.fxAccum += dt;
        if (this.fxAccum >= 0.033) {
          this.liveFx.update(this.fxAccum);
          this.fxAccum = 0;
          this._renderPedestalFrame();
        }
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private _position(mx: number, my: number) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 12;
    const offset = 18;
    const nextMaxHeight = `${Math.max(180, vh - pad * 2)}px`;
    if (this.lastMaxHeight !== nextMaxHeight) {
      this.lastMaxHeight = nextMaxHeight;
      this.root.style.maxHeight = nextMaxHeight;
      this.cachedRootWidth = 0;
      this.cachedRootHeight = 0;
    }

    if (this.cachedRootWidth <= 0 || this.cachedRootHeight <= 0) {
      const rect = this.root.getBoundingClientRect();
      this.cachedRootWidth = rect.width;
      this.cachedRootHeight = rect.height;
    }
    const rw = this.cachedRootWidth;
    const rh = this.cachedRootHeight;

    let ax = mx;
    let ay = my;
    if ((!Number.isFinite(ax) || !Number.isFinite(ay) || (ax === 0 && ay === 0)) && this.activeTargetEl) {
      if (!this.cachedTargetFallbackPos) {
        const tb = this.activeTargetEl.getBoundingClientRect();
        this.cachedTargetFallbackPos = { right: tb.right, top: tb.top };
      }
      ax = this.cachedTargetFallbackPos.right;
      ay = this.cachedTargetFallbackPos.top;
    }

    // Smart horizontal placement & auto-flip so tooltip is never clipped by viewport edges
    let flipX: "left" | "right" = "right";
    let left = ax + offset;
    if (left + rw > vw - pad) {
      const flippedLeft = ax - rw - offset;
      if (flippedLeft >= pad || ax > vw * 0.5) {
        left = flippedLeft;
        flipX = "left";
      }
    }
    left = Math.max(pad, Math.min(vw - rw - pad, left));

    // Smart vertical placement & auto-flip so tooltip never overflows bottom/top
    let flipY: "up" | "down" = "down";
    let top = ay + 12;
    if (top + rh > vh - pad) {
      const flippedTop = ay - rh - 12;
      if (flippedTop >= pad || ay > vh * 0.5) {
        top = flippedTop;
        flipY = "up";
      }
    }
    top = Math.max(pad, Math.min(vh - rh - pad, top));

    const rx = Math.round(left);
    const ry = Math.round(top);
    if (this.lastFlipX !== flipX) {
      this.lastFlipX = flipX;
      this.root.dataset.flipX = flipX;
    }
    if (this.lastFlipY !== flipY) {
      this.lastFlipY = flipY;
      this.root.dataset.flipY = flipY;
    }
    if (this.lastLeftPx !== rx) {
      this.lastLeftPx = rx;
      this.root.style.left = `${rx}px`;
    }
    if (this.lastTopPx !== ry) {
      this.lastTopPx = ry;
      this.root.style.top = `${ry}px`;
    }
  }
}
