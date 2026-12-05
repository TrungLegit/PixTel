import { getClassDef } from "../data/classes";
import { ELEMENT_META } from "../data/elements";
import { ENEMIES } from "../data/enemies";
import {
  CONSUMABLE_GROUP_LABELS,
  ITEMS,
  RARITY_INFO,
  SLOT_LABELS,
  canClassEquip,
  getDismantleShardYield,
  getItemEffectiveStats,
  getItemTier,
  getTierBadge,
} from "../data/items";
import { ALL_SET_BONUSES } from "../data/sets";
import {
  EQUIP_SLOTS,
  type AutoSellMode,
  type EquipSlot,
  type ItemDef,
  type ItemInstance,
  type Rarity,
  type StatAllocKey,
} from "../data/types";
import { getWeaponSkillForItem } from "../data/weaponSkills";
import { MAX_EXPANDED_BAG_SLOTS } from "../systems/inventorySystem";
import { isShareableCoopItem } from "../systems/coopActivities";
import { buildWikiItemUrl } from "../wiki/wikiLinks";
import { onCodixelReady } from "../graphics/codixelAtlas";
import { drawEquippedHeroPreview } from "../graphics/itemIcons";
import { getOrBakePixelfxHero } from "../graphics/pixelfxHeroModels";
import { uiRarityFx } from "../vfx/uiRarityFx";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import {
  getEffectiveBuyPrice,
  getEffectiveItemSellValue,
  getItemCatalogOverride,
  syncItemCatalogOverrides,
} from "./DialogueModal";

const STAT_ALLOC_ROWS: { key: StatAllocKey; label: string; effect: string }[] = [
  { key: "str", label: "STR", effect: "+3 ATK" },
  { key: "vit", label: "VIT", effect: "+18 HP,+1 DEF" },
  { key: "agi", label: "AGI", effect: "+2.5 SPD" },
  { key: "crt", label: "CRT", effect: "+1.5% Crit" },
];

export type InvFilterTab = "all" | "weapon" | "armor" | "consumable" | "material";
export type InvSortMode = "default" | "rarity" | "tier" | "power" | "price";

const RARITY_ORDER: Record<Rarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  cursed: 5,
  legendary: 6,
};

function foldVi(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function isMobileInventoryMode(): boolean {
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

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function dispatchUiSfx(kind: "equip" | "unequip" | "error" | "click" | "sell"): void {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function" || typeof CustomEvent !== "function") return;
  try {
    window.dispatchEvent(new CustomEvent("pixtel:ui-sfx", { detail: { kind } }));
  } catch {
    // ignore in headless/non-DOM environments
  }
}

type EquipSlotRole = "helmet" | "armor" | "weapon" | "boots" | "ring" | "offhand" | "gloves" | "amulet";

interface EquipSlotVisualMeta {
  acceptSlot: EquipSlot;
  role: EquipSlotRole;
  label: string;
  tag: string;
}

const LEFT_EQUIP_SLOTS: readonly EquipSlotVisualMeta[] = [
  { acceptSlot: "helmet", role: "helmet", label: "Mũ", tag: "Mũ" },
  { acceptSlot: "armor", role: "armor", label: "Áo Giáp", tag: "Giáp" },
  { acceptSlot: "weapon", role: "weapon", label: "Vũ Khí", tag: "V.Khí" },
  { acceptSlot: "boots", role: "boots", label: "Giày", tag: "Giày" },
];

const RIGHT_EQUIP_SLOTS: readonly EquipSlotVisualMeta[] = [
  { acceptSlot: "accessory", role: "ring", label: "Nhẫn / Phụ Kiện", tag: "Nhẫn" },
  { acceptSlot: "accessory", role: "offhand", label: "Khiên / Cổ Vật", tag: "Khiên" },
  { acceptSlot: "accessory", role: "gloves", label: "Găng Tay", tag: "Găng" },
  { acceptSlot: "accessory", role: "amulet", label: "Dây Chuyền", tag: "Dây Cổ" },
];

function resolveAccessoryVisualRole(iconKind?: string): EquipSlotRole {
  if (iconKind === "amulet") return "amulet";
  if (iconKind === "disc" || iconKind === "book" || iconKind === "totem") return "offhand";
  return "ring";
}

const EQUIP_PLACEHOLDER_SVGS: Record<EquipSlotRole, string> = {
  helmet:
    `<rect x="4" y="2" width="8" height="2" fill="#8b7355"/><rect x="3" y="4" width="10" height="6" fill="#705a40"/><rect x="5" y="7" width="6" height="3" fill="#231911"/><rect x="3" y="10" width="3" height="3" fill="#705a40"/><rect x="10" y="10" width="3" height="3" fill="#705a40"/>`,
  armor:
    `<rect x="3" y="2" width="3" height="3" fill="#705a40"/><rect x="10" y="2" width="3" height="3" fill="#705a40"/><rect x="4" y="4" width="8" height="9" fill="#8b7355"/><rect x="6" y="4" width="4" height="3" fill="#3a2c1e"/><rect x="5" y="8" width="6" height="2" fill="#a88c66"/>`,
  weapon:
    `<rect x="10" y="2" width="3" height="3" fill="#9ea7b8"/><rect x="8" y="4" width="3" height="3" fill="#848d9e"/><rect x="6" y="6" width="3" height="3" fill="#70788a"/><rect x="3" y="8" width="5" height="2" fill="#a88c55"/><rect x="2" y="10" width="3" height="3" fill="#6d4c2c"/>`,
  boots:
    `<rect x="3" y="3" width="4" height="7" fill="#705a40"/><rect x="9" y="3" width="4" height="7" fill="#705a40"/><rect x="3" y="10" width="5" height="3" fill="#8b7355"/><rect x="8" y="10" width="5" height="3" fill="#8b7355"/>`,
  ring:
    `<rect x="5" y="2" width="6" height="2" fill="#8fa87e"/><rect x="6" y="3" width="4" height="2" fill="#52b870"/><rect x="3" y="5" width="3" height="6" fill="#8b7355"/><rect x="10" y="5" width="3" height="6" fill="#8b7355"/><rect x="5" y="11" width="6" height="2" fill="#8b7355"/>`,
  offhand:
    `<rect x="3" y="2" width="10" height="7" fill="#705a40"/><rect x="4" y="3" width="8" height="5" fill="#8b7355"/><rect x="6" y="4" width="4" height="4" fill="#a88c66"/><rect x="4" y="9" width="8" height="2" fill="#705a40"/><rect x="6" y="11" width="4" height="3" fill="#5b462f"/>`,
  gloves:
    `<rect x="4" y="3" width="2" height="5" fill="#705a40"/><rect x="7" y="2" width="2" height="6" fill="#8b7355"/><rect x="10" y="3" width="2" height="5" fill="#705a40"/><rect x="4" y="8" width="8" height="4" fill="#8b7355"/><rect x="5" y="12" width="6" height="2" fill="#5b462f"/>`,
  amulet:
    `<rect x="3" y="2" width="2" height="4" fill="#705a40"/><rect x="11" y="2" width="2" height="4" fill="#705a40"/><rect x="5" y="5" width="6" height="2" fill="#8b7355"/><rect x="5" y="7" width="6" height="5" fill="#5b8ea8"/><rect x="6" y="8" width="4" height="3" fill="#9bd4f0"/>`,
};

function renderSlotPlaceholderSvg(role: EquipSlotRole): string {
  const rects = EQUIP_PLACEHOLDER_SVGS[role];
  return `<svg class="pd-slot-svg" viewBox="0 0 16 16" width="28" height="28" aria-hidden="true" shape-rendering="crispEdges">${rects}</svg>`;
}

/**
 * Compact 16-Bit RPG Inventory & Equipment UI [I / B] (PIXTEL v4.1):
 * - Left: Compact Paper-Doll + 5 Equipment Slots + 2 Quick Consumables + 4-col Hero Stats + 2x2 Potential Allocator
 * - Center: High-density 7–8 col Bag Grid (minimal vertical scrolling), Category Tabs, Class/Upgrade Filters, Sort, Instant Search & Collapsible Auto-Sell
 * - Right: Compact Sticky Inspector with Top-Pinned Action Bar (`TRANG BỊ`, `🎁 THẢ CHO ĐỘI`, `PHÂN RÃ`, `BÁN`)
 */
export class InventoryModalUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private heroCanvas: HTMLCanvasElement;
  private heroCtx: CanvasRenderingContext2D;
  private heroClassEl: HTMLElement;
  private equipEl: HTMLElement;
  private equipLeftEl: HTMLElement | null;
  private equipRightEl: HTMLElement | null;
  private quickConsEl: HTMLElement | null;
  private statsEl: HTMLElement;
  private allocEl: HTMLElement | null;
  private bagEl: HTMLElement;
  private detailEl: HTMLElement;
  private filterBarEl: HTMLElement | null;
  private quickSellBarEl: HTMLElement | null;
  private autoSellBarEl: HTMLElement | null;
  private bagTitleEl: HTMLElement | null;
  private buyBackpackBtn: HTMLButtonElement | null;

  private selectedUid: string | null = null;
  private hoveredUid: string | null = null;
  private quickSellMode = false;
  private selectedSellUids = new Set<string>();
  private filterTab: InvFilterTab = "all";
  private onlyClassFit = false;
  private onlyUpgrades = false;
  private hideEmptySlots = false;
  private sortMode: InvSortMode = "default";
  private searchQuery = "";
  private autoSellExpanded = false;

  private previewFacing: 1 | -1 = 1;
  private autoRotate = true;
  private animTime = 0;
  private rafId = 0;
  private lastT = 0;

  private dragPayload: {
    uid: string;
    from: "bag" | "equip";
    equipSlot?: EquipSlot;
    itemSlot?: EquipSlot | null;
    classOk?: boolean;
  } | null = null;
  private flashEquipRoles = new Set<string>();
  private flashBagUids = new Set<string>();
  private shakeBagUid: string | null = null;
  private shakeEquipRole: string | null = null;
  private mobileSheetOpen = false;
  private lastTapUid: string | null = null;
  private lastTapTime = 0;
  private dblTapGraceUntil = 0;
  private scrimGraceTimer: number | null = null;
  private bagScrollEl: HTMLElement | null;
  private statsSubEl: HTMLElement | null = null;
  private sheetScrimEl: HTMLElement | null = null;
  private closeBottomBtn: HTMLButtonElement | null = null;
  private modeObserver: MutationObserver | null = null;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-inventory")!;
    this.heroCanvas = document.getElementById("inv-hero-canvas") as HTMLCanvasElement;
    this.heroCtx = this.heroCanvas.getContext("2d")!;
    this.heroCtx.imageSmoothingEnabled = false;
    this.heroClassEl = document.getElementById("inv-hero-class")!;
    this.equipEl = document.getElementById("inv-equip-slots")!;
    this.equipLeftEl = document.getElementById("inv-equip-left");
    this.equipRightEl = document.getElementById("inv-equip-right");
    this.quickConsEl = document.getElementById("inv-quick-consumables");
    this.statsEl = document.getElementById("inv-hero-stats")!;
    this.allocEl = document.getElementById("inv-stat-alloc");
    this.bagEl = document.getElementById("inv-bag-grid")!;
    this.bagScrollEl = this.bagEl.parentElement ?? null;
    this.bagScrollEl?.classList?.add("pixel-scrollbar");
    this.detailEl = document.getElementById("inv-item-detail")!;
    this.detailEl.classList?.add("pixel-scrollbar");
    this.filterBarEl = document.getElementById("inv-filter-bar");
    this.quickSellBarEl = document.getElementById("inv-quicksell-bar");
    this.autoSellBarEl = document.getElementById("inv-autosell-bar");
    this.bagTitleEl = document.getElementById("inv-bag-title");
    this.buyBackpackBtn = document.getElementById("btn-buy-backpack") as HTMLButtonElement | null;
    this.closeBottomBtn = document.getElementById("btn-close-inventory-bottom") as HTMLButtonElement | null;
    if (this.closeBottomBtn) {
      this.closeBottomBtn.innerHTML = `ĐÓNG <span class="pc-keybind-hint">[I]</span>`;
    }

    // Create secondary compact stats line below #inv-hero-stats without modifying index.html
    if (
      typeof document.createElement === "function" &&
      typeof this.statsEl.insertAdjacentElement === "function"
    ) {
      const sub = document.createElement("div");
      if (sub && "innerHTML" in sub && "className" in sub) {
        sub.id = "inv-stats-sub";
        sub.className = "inv-stats-sub";
        this.statsEl.insertAdjacentElement("afterend", sub);
        this.statsSubEl = sub;
      }
    }

    // Create mobile bottom-sheet scrim inside #modal-inventory for tap-outside dismissal
    if (typeof document.createElement === "function" && typeof this.root.appendChild === "function") {
      const scrim = document.createElement("div");
      if (scrim && "classList" in scrim && scrim.classList && typeof scrim.addEventListener === "function") {
        scrim.id = "inv-sheet-scrim";
        scrim.className = "inv-sheet-scrim hidden";
        scrim.addEventListener("click", () => {
          sfx.playUiClick();
          this.mobileSheetOpen = false;
          this._clearDoubleTapGrace();
          this._renderDetail();
        });
        this.root.appendChild(scrim);
        this.sheetScrimEl = scrim;
      }
    }

    // Allow dropping equipped items anywhere on the bag scroll/grid container to unequip
    const bindBagDropZone = (zone: HTMLElement | null) => {
      if (!zone || typeof zone.addEventListener !== "function") return;
      zone.addEventListener("dragover", (ev) => {
        if (this.dragPayload?.from === "equip") {
          ev.preventDefault();
          zone.classList.add("drop-bag-hover");
        }
      });
      zone.addEventListener("dragleave", (ev) => {
        if (!zone.contains(ev.relatedTarget as Node | null)) {
          zone.classList.remove("drop-bag-hover");
        }
      });
      zone.addEventListener("drop", (ev) => {
        zone.classList.remove("drop-bag-hover");
        if (this.dragPayload?.from !== "equip" || !this.dragPayload.equipSlot) return;
        ev.preventDefault();
        const slot = this.dragPayload.equipSlot;
        const eq = this.game.inv.equipment[slot];
        this.dragPayload = null;
        this._clearDragHighlights();
        if (!eq) return;
        if (this.game.inv.unequipSlot(slot)) {
          this.game.recalcPlayerStats(true);
          this._triggerUnequipFlash(eq.uid);
          this.game.saveGame(false);
          this.game.refreshHud();
          this.render();
        } else {
          this._triggerErrorShake({
            equipRole: slot === "accessory" ? resolveAccessoryVisualRole(ITEMS[eq.defId]?.iconKind) : slot,
            reason: `Túi đồ đã đầy (${this.game.inv.bag.length}/${this.game.inv.bagCapacity})!`,
          });
        }
      });
    };
    bindBagDropZone(this.bagScrollEl ?? this.bagEl);

    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("resize", () => {
        if (!this.root.classList.contains("hidden")) {
          this._syncBagViewportHeight();
          this._renderDetail();
        }
      });
    }
    if (
      typeof MutationObserver !== "undefined" &&
      typeof document !== "undefined" &&
      document.documentElement &&
      document.body
    ) {
      this.modeObserver = new MutationObserver(() => {
        if (!this.root.classList.contains("hidden")) {
          if (!isMobileInventoryMode()) {
            this.mobileSheetOpen = false;
          }
          this._syncBagViewportHeight();
          this._renderDetail();
        }
      });
      this.modeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-input-mode", "data-viewport-tier"],
      });
      this.modeObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }

    this.buyBackpackBtn?.addEventListener("click", () => {
      const res = this.game.inv.buyNextBackpackUpgrade();
      if (!res.ok) {
        sfx.playForgeFail();
        this.game.uiToast(res.reason ?? "Không thể nâng cấp Balo!", "warn");
        return;
      }
      sfx.playHiddenUnlock();
      this.game.saveGame(false);
      this.game.refreshHud();
      this.game.uiToast(
        `🎒 Đã mua ${res.upgrade!.name}! Kho đồ mở rộng lên ${res.upgrade!.totalSlots} ô!`,
        "epic"
      );
      this.render();
    });

    onCodixelReady(() => {
      if (!this.root.classList.contains("hidden")) {
        this.render();
      }
    });

    const closeModal = () => {
      sfx.playUiClick();
      this.game.setModal(null);
    };
    document.getElementById("btn-close-inventory")!.addEventListener("click", closeModal);
    document.getElementById("btn-close-inventory-bottom")?.addEventListener("click", closeModal);

    const filterToggleBtn = document.getElementById("btn-inv-filters-toggle");
    const filterDrawerEl = document.getElementById("inv-filter-drawer");
    filterToggleBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      if (!filterDrawerEl) return;
      const isOpen = filterDrawerEl.classList.toggle("hidden") === false;
      filterToggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      filterToggleBtn.textContent = isOpen ? "⚙ Bộ lọc & Mở túi ▴" : "⚙ Bộ lọc & Mở túi ▾";
      this._syncBagViewportHeight();
    });

    document.getElementById("btn-equip-best")?.addEventListener("click", () => {
      const res = this.game.inv.equipBestForClass(this.game.player.classId);
      if (res.equipped.length === 0) {
        sfx.playUiClick();
        this.game.uiToast("Bạn đang mặc trang bị tốt nhất trong túi rồi!", "info");
        return;
      }
      this.game.recalcPlayerStats(true);
      this._playEquipSfx(res.equipped[0]!.slot);
      dispatchUiSfx("equip");
      for (const eqInfo of res.equipped) {
        const eqItem = this.game.inv.equipment[eqInfo.slot];
        const eqDef = eqItem ? ITEMS[eqItem.defId] : undefined;
        const role = eqInfo.slot === "accessory" ? resolveAccessoryVisualRole(eqDef?.iconKind) : eqInfo.slot;
        this.flashEquipRoles.add(role);
      }
      setTimeout(() => {
        for (const eqInfo of res.equipped) {
          const eqItem = this.game.inv.equipment[eqInfo.slot];
          const eqDef = eqItem ? ITEMS[eqItem.defId] : undefined;
          const role = eqInfo.slot === "accessory" ? resolveAccessoryVisualRole(eqDef?.iconKind) : eqInfo.slot;
          this.flashEquipRoles.delete(role);
        }
      }, 420);
      this.game.saveGame(false);
      this.game.refreshHud();
      const summary = res.equipped.map((e) => e.itemName).join(", ");
      this.game.uiToast(`⚡ Đã trang bị tối ưu: ${summary}`, "good");
      this.render();
    });

    document.getElementById("btn-toggle-quicksell")?.addEventListener("click", () => {
      sfx.playUiClick();
      if (this.quickSellMode) {
        this.quickSellMode = false;
        this.selectedSellUids.clear();
      } else {
        this._enterQuickSellMode();
      }
      this.render();
    });

    document.getElementById("inv-rot-left")!.addEventListener("click", () => {
      sfx.playUiClick();
      this.autoRotate = false;
      this.previewFacing = -1;
      this._drawPreviewFrame();
    });

    document.getElementById("inv-rot-right")!.addEventListener("click", () => {
      sfx.playUiClick();
      this.autoRotate = false;
      this.previewFacing = 1;
      this._drawPreviewFrame();
    });
  }

  private _enterQuickSellMode() {
    this.quickSellMode = true;
    this.selectedSellUids.clear();
    const classId = this.game.player.classId;
    for (const item of this.game.inv.bag) {
      const def = ITEMS[item.defId];
      if (def && def.category === "equipment" && !canClassEquip(def, classId)) {
        this.selectedSellUids.add(item.uid);
      }
    }
  }

  private _isCompactViewport(): boolean {
    return (
      typeof window !== "undefined" &&
      (window.innerWidth <= 960 || window.innerHeight <= 540)
    );
  }

  show(opts?: { quickSell?: boolean }) {
    this.root.classList.remove("hidden");
    this.hoveredUid = null;
    this.mobileSheetOpen = false;
    this.lastTapUid = null;
    this.lastTapTime = 0;
    this.dragPayload = null;
    this.autoRotate = !prefersReducedMotion();
    if (!this.selectedUid || !this.game.inv.findByUid(this.selectedUid)) {
      const firstBag = this.game.inv.bag[0]?.uid;
      const firstEq =
        this.game.inv.equipment.weapon?.uid ??
        this.game.inv.equipment.armor?.uid ??
        this.game.inv.equipment.helmet?.uid ??
        this.game.inv.equipment.accessory?.uid;
      this.selectedUid = firstBag ?? firstEq ?? null;
    }
    if (opts?.quickSell) {
      this._enterQuickSellMode();
    } else {
      this.quickSellMode = false;
      this.selectedSellUids.clear();
    }
    sfx.playBagOpen();
    this.render();
    requestAnimationFrame(() => {
      if (!this.root.classList.contains("hidden")) {
        this._syncBagViewportHeight();
      }
    });
    this._startLoop();

    void syncItemCatalogOverrides().then((changed) => {
      if (changed && !this.root.classList.contains("hidden")) {
        this.render();
      }
    });
  }

  hide() {
    this.quickSellMode = false;
    this.selectedSellUids.clear();
    this.mobileSheetOpen = false;
    this._clearDoubleTapGrace();
    this.dragPayload = null;
    this.sheetScrimEl?.classList.add("hidden");
    this.root.classList.remove("has-mobile-sheet");
    this.root.classList.add("hidden");
  }

  private _clearDoubleTapGrace() {
    if (this.scrimGraceTimer !== null) {
      globalThis.clearTimeout(this.scrimGraceTimer);
      this.scrimGraceTimer = null;
    }
    this.dblTapGraceUntil = 0;
    this.sheetScrimEl?.classList?.remove("scrim-dbltap-grace");
    this.detailEl.classList?.remove("sheet-dbltap-grace");
  }

  private _armDoubleTapGrace() {
    if (this.scrimGraceTimer !== null) {
      globalThis.clearTimeout(this.scrimGraceTimer);
      this.scrimGraceTimer = null;
    }
    this.dblTapGraceUntil = Date.now() + 360;
    this.sheetScrimEl?.classList?.add("scrim-dbltap-grace");
    this.detailEl.classList?.add("sheet-dbltap-grace");
    this.scrimGraceTimer = globalThis.setTimeout(() => {
      this._clearDoubleTapGrace();
    }, 360) as unknown as number;
  }

  private _drawStonePedestal(ctx: CanvasRenderingContext2D, cx: number, py: number) {
    // Crisp stepped pixel-art oval stone pedestal matching 5_kho_do mockup
    const rows: [number, number, string][] = [
      [-2, 22, "#2a1f15"],
      [-1, 30, "#4f4130"],
      [0, 35, "#6b5943"],
      [1, 38, "#826d52"],
      [2, 38, "#77634a"],
      [3, 35, "#5c4b37"],
      [4, 30, "#413325"],
      [5, 22, "#241b13"],
    ];
    for (const [dy, rx, col] of rows) {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(cx - rx), Math.round(py + dy), rx * 2, 1);
    }
    // Top carved stone highlight & boot contact shadow
    ctx.fillStyle = "#9c8566";
    ctx.fillRect(Math.round(cx - 26), Math.round(py + 0), 52, 1);
    ctx.fillStyle = "#2b2016";
    ctx.fillRect(Math.round(cx - 16), Math.round(py + 1), 32, 2);
  }

  private _drawPreviewFrame() {
    const p = this.game.player;
    const reduced = prefersReducedMotion();
    const walkFrame = reduced ? 0 : Math.floor(this.animTime * 4) % 4;
    const facing: 1 | -1 =
      this.autoRotate && !reduced
        ? Math.floor(this.animTime / 2.2) % 2 === 0
          ? 1
          : -1
        : this.previewFacing;
    const ctx = this.heroCtx;
    const cw = this.heroCanvas.width;
    const ch = this.heroCanvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cw, ch);
    const cx = Math.round(cw / 2);
    const py = ch - 22;
    this._drawStonePedestal(ctx, cx, py);
    try {
      const baked = getOrBakePixelfxHero(p.classId, this.game.inv.equipment, "idle", 0, facing, "down", 1.35, {
        gender: p.gender,
      });
      const z = 2;
      const dw = Math.round(baked.colorCanvas.width * z);
      const dh = Math.round(baked.colorCanvas.height * z);
      const dx = Math.round(cx - baked.anchorX * z);
      const dy = Math.round(py + 3 - baked.anchorY * z);
      ctx.drawImage(baked.colorCanvas, dx, dy, dw, dh);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(baked.lightCanvas, dx, dy, dw, dh);
      ctx.restore();
    } catch {
      drawEquippedHeroPreview(
        ctx,
        p.classId,
        this.game.inv.equipment,
        walkFrame,
        facing,
        this.animTime,
        {
          aegisActive: p.aegisTime > 0 || p.shieldTime > 0 || (p.shieldHp ?? 0) > 0,
          buffActive: p.atkBuffTime > 0,
          setAuraColor: p.activeSetAuraColor,
        }
      );
    }
  }

  private _startLoop() {
    if (this.rafId) return;
    this.lastT = performance.now();
    const tick = (now: number) => {
      if (this.root.classList.contains("hidden")) {
        this.rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastT) / 1000));
      this.lastT = now;
      this.animTime += dt;
      this._drawPreviewFrame();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private _playEquipSfx(slot: EquipSlot) {
    if (slot === "weapon") sfx.playEquipWeapon();
    else if (slot === "accessory") sfx.playEquipAccessory();
    else sfx.playEquipArmor();
  }

  private _isUpgradeOverEquipped(item: ItemInstance): boolean {
    const def = ITEMS[item.defId];
    if (!def || def.category !== "equipment" || !def.slot) return false;
    if (!canClassEquip(def, this.game.player.classId)) return false;
    const cur = this.game.inv.equipment[def.slot];
    if (!cur) return true;
    return this.game.inv.computeEquipScore(item) > this.game.inv.computeEquipScore(cur);
  }

  private _matchesBagFilter(item: ItemInstance): boolean {
    const def = ITEMS[item.defId];
    if (!def) return false;
    if (this.filterTab === "weapon" && def.slot !== "weapon") return false;
    if (
      this.filterTab === "armor" &&
      !(def.category === "equipment" && def.slot !== "weapon")
    ) {
      return false;
    }
    if (this.filterTab === "consumable" && def.category !== "consumable") return false;
    if (this.filterTab === "material" && def.category !== "material") return false;

    if (this.onlyClassFit && def.category === "equipment" && !canClassEquip(def, this.game.player.classId)) {
      return false;
    }
    if (this.onlyUpgrades && !this._isUpgradeOverEquipped(item)) {
      return false;
    }
    if (this.searchQuery.trim()) {
      const needle = foldVi(this.searchQuery.trim());
      const hay = foldVi(`${def.name} ${def.id} ${def.slot ?? ""} ${RARITY_INFO[def.rarity].label}`);
      if (!hay.includes(needle)) return false;
    }
    return true;
  }

  private _getFilteredSortedBag(): ItemInstance[] {
    const filtered = this.game.inv.bag.filter((it) => this._matchesBagFilter(it));
    if (this.sortMode === "default") return filtered;
    const copy = [...filtered];
    copy.sort((a, b) => {
      const da = ITEMS[a.defId];
      const db = ITEMS[b.defId];
      if (!da || !db) return 0;
      if (this.sortMode === "rarity") {
        return (
          RARITY_ORDER[db.rarity] - RARITY_ORDER[da.rarity] ||
          b.enhanceLevel - a.enhanceLevel ||
          getItemTier(db) - getItemTier(da)
        );
      }
      if (this.sortMode === "tier") {
        return (
          getItemTier(db) - getItemTier(da) ||
          RARITY_ORDER[db.rarity] - RARITY_ORDER[da.rarity] ||
          b.enhanceLevel - a.enhanceLevel
        );
      }
      if (this.sortMode === "power") {
        const sa = da.category === "equipment" ? this.game.inv.computeEquipScore(a) : -1;
        const sb = db.category === "equipment" ? this.game.inv.computeEquipScore(b) : -1;
        return sb - sa || RARITY_ORDER[db.rarity] - RARITY_ORDER[da.rarity];
      }
      // price
      return getEffectiveItemSellValue(b, false) - getEffectiveItemSellValue(a, false);
    });
    return copy;
  }

  private _renderFilterBar() {
    if (!this.filterBarEl) return;
    const bag = this.game.inv.bag;
    const counts: Record<InvFilterTab, number> = {
      all: bag.length,
      weapon: bag.filter((i) => ITEMS[i.defId]?.slot === "weapon").length,
      armor: bag.filter((i) => {
        const d = ITEMS[i.defId];
        return d?.category === "equipment" && d.slot !== "weapon";
      }).length,
      consumable: bag.filter((i) => ITEMS[i.defId]?.category === "consumable").length,
      material: bag.filter((i) => ITEMS[i.defId]?.category === "material").length,
    };

    if (!this.filterBarEl.querySelector("#inv-search-input")) {
      this.filterBarEl.innerHTML = `
        <div class="inv-filter-tabs">
          <button type="button" class="inv-ftab" data-ftab="all"></button>
          <button type="button" class="inv-ftab" data-ftab="weapon"></button>
          <button type="button" class="inv-ftab" data-ftab="armor"></button>
          <button type="button" class="inv-ftab" data-ftab="consumable"></button>
          <button type="button" class="inv-ftab" data-ftab="material"></button>
        </div>
        <div class="inv-filter-tools">
          <input id="inv-search-input" class="px-input inv-search-inp" type="search" maxlength="32" placeholder="🔍 Tìm tên trang bị/thuốc..." autocomplete="off" />
          <select id="inv-sort-select" class="px-input inv-sort-sel" title="Sắp xếp túi đồ">
            <option value="default">Sắp xếp: Mặc định</option>
            <option value="rarity">Phẩm chất cao ↓</option>
            <option value="tier">Cấp Tier ↓</option>
            <option value="power">Lực chiến ↓</option>
            <option value="price">Giá bán ↓</option>
          </select>
          <button type="button" id="btn-inv-classfit" class="inv-mini-toggle" title="Chỉ hiện trang bị đúng Class">✔ Đúng Class</button>
          <button type="button" id="btn-inv-upgrades" class="inv-mini-toggle" title="Chỉ hiện trang bị mạnh hơn đồ đang mặc">▲ Mạnh hơn</button>
          <button type="button" id="btn-inv-hide-empty" class="inv-mini-toggle" title="Thu gọn các ô trống để nhìn toàn bộ đồ không cần cuộn">Ẩn ô trống</button>
        </div>
      `;

      this.filterBarEl.querySelectorAll<HTMLButtonElement>("[data-ftab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          sfx.playUiClick();
          this.filterTab = btn.dataset.ftab as InvFilterTab;
          this.render();
        });
      });

      this.filterBarEl
        .querySelector<HTMLInputElement>("#inv-search-input")
        ?.addEventListener("input", (ev) => {
          this.searchQuery = (ev.currentTarget as HTMLInputElement).value;
          this._renderBagCellsOnly();
        });

      this.filterBarEl
        .querySelector<HTMLSelectElement>("#inv-sort-select")
        ?.addEventListener("change", (ev) => {
          sfx.playUiClick();
          this.sortMode = (ev.currentTarget as HTMLSelectElement).value as InvSortMode;
          this.render();
        });

      this.filterBarEl.querySelector("#btn-inv-classfit")?.addEventListener("click", () => {
        sfx.playUiClick();
        this.onlyClassFit = !this.onlyClassFit;
        this.render();
      });

      this.filterBarEl.querySelector("#btn-inv-upgrades")?.addEventListener("click", () => {
        sfx.playUiClick();
        this.onlyUpgrades = !this.onlyUpgrades;
        this.render();
      });

      this.filterBarEl.querySelector("#btn-inv-hide-empty")?.addEventListener("click", () => {
        sfx.playUiClick();
        this.hideEmptySlots = !this.hideEmptySlots;
        this.render();
      });
    }

    const tabLabels: Record<InvFilterTab, string> = {
      all: `Tất cả (${counts.all})`,
      weapon: `⚔ Vũ khí (${counts.weapon})`,
      armor: `🛡 Giáp/PK (${counts.armor})`,
      consumable: `🧪 Thuốc (${counts.consumable})`,
      material: `💎 N.Liệu (${counts.material})`,
    };
    this.filterBarEl.querySelectorAll<HTMLButtonElement>("[data-ftab]").forEach((btn) => {
      const k = btn.dataset.ftab as InvFilterTab;
      btn.textContent = tabLabels[k];
      btn.classList.toggle("active", this.filterTab === k);
    });
    const sortSel = this.filterBarEl.querySelector<HTMLSelectElement>("#inv-sort-select");
    if (sortSel && sortSel.value !== this.sortMode) sortSel.value = this.sortMode;
    this.filterBarEl.querySelector("#btn-inv-classfit")?.classList.toggle("active", this.onlyClassFit);
    this.filterBarEl.querySelector("#btn-inv-upgrades")?.classList.toggle("active", this.onlyUpgrades);
    this.filterBarEl.querySelector("#btn-inv-hide-empty")?.classList.toggle("active", this.hideEmptySlots);
  }

  private _isFilteringActive(): boolean {
    return (
      this.filterTab !== "all" ||
      this.onlyClassFit ||
      this.onlyUpgrades ||
      Boolean(this.searchQuery.trim())
    );
  }

  private _triggerEquipFlash(slot: EquipSlot, def?: ItemDef) {
    this._playEquipSfx(slot);
    dispatchUiSfx("equip");
    const role = slot === "accessory" ? resolveAccessoryVisualRole(def?.iconKind) : slot;
    this.flashEquipRoles.add(role);
    setTimeout(() => {
      this.flashEquipRoles.delete(role);
      this.equipEl
        .querySelectorAll<HTMLElement>(`.pd-slot[data-slot-role="${role}"]`)
        .forEach((el) => el.classList.remove("inv-slot-flash"));
    }, 420);
  }

  private _triggerUnequipFlash(uid: string) {
    sfx.playUnequip();
    dispatchUiSfx("unequip");
    this.flashBagUids.add(uid);
    setTimeout(() => {
      this.flashBagUids.delete(uid);
      this.bagEl
        .querySelectorAll<HTMLElement>(`.bag-cell[data-uid="${uid}"]`)
        .forEach((el) => el.classList.remove("inv-slot-flash"));
    }, 420);
  }

  private _triggerErrorShake(opts: { bagUid?: string | null; equipRole?: string | null; reason?: string }) {
    sfx.playUiError();
    dispatchUiSfx("error");
    if (opts.reason) {
      this.game.uiToast(opts.reason, "warn");
    }
    if (opts.bagUid) {
      this.shakeBagUid = opts.bagUid;
      this.bagEl.querySelectorAll<HTMLElement>(`.bag-cell[data-uid="${opts.bagUid}"]`).forEach((el) => {
        el.classList.remove("inv-shake-error");
        void el.offsetWidth;
        el.classList.add("inv-shake-error");
      });
      const uidCopy = opts.bagUid;
      setTimeout(() => {
        if (this.shakeBagUid === uidCopy) this.shakeBagUid = null;
        this.bagEl
          .querySelectorAll<HTMLElement>(`.bag-cell[data-uid="${uidCopy}"]`)
          .forEach((el) => el.classList.remove("inv-shake-error"));
      }, 320);
    }
    if (opts.equipRole) {
      this.shakeEquipRole = opts.equipRole;
      this.equipEl.querySelectorAll<HTMLElement>(`.pd-slot[data-slot-role="${opts.equipRole}"]`).forEach((el) => {
        el.classList.remove("inv-shake-error");
        void el.offsetWidth;
        el.classList.add("inv-shake-error");
      });
      const roleCopy = opts.equipRole;
      setTimeout(() => {
        if (this.shakeEquipRole === roleCopy) this.shakeEquipRole = null;
        this.equipEl
          .querySelectorAll<HTMLElement>(`.pd-slot[data-slot-role="${roleCopy}"]`)
          .forEach((el) => el.classList.remove("inv-shake-error"));
      }, 320);
    }
  }

  private _clearDragHighlights() {
    this.equipEl.querySelectorAll(".pd-slot").forEach((el) => {
      el.classList.remove("drop-valid", "drop-locked", "drag-hover");
    });
    this.bagEl.querySelectorAll(".bag-cell").forEach((el) => {
      el.classList.remove("is-dragging", "drag-hover");
    });
    this.bagScrollEl?.classList.remove("drop-bag-hover");
  }

  private _syncBagViewportHeight() {
    const scrollEl = this.bagScrollEl;
    if (!scrollEl || typeof window === "undefined" || typeof getComputedStyle !== "function") return;
    if (window.innerWidth <= 600 || window.innerHeight <= 520) {
      scrollEl.style.maxHeight = "";
      scrollEl.style.height = "";
      return;
    }
    const firstCell = this.bagEl.querySelector(".bag-cell") as HTMLElement | null;
    if (!firstCell) {
      scrollEl.style.maxHeight = "";
      scrollEl.style.height = "";
      return;
    }
    const cellH = firstCell.offsetHeight || firstCell.getBoundingClientRect().height;
    if (cellH <= 0) return;
    const cs = getComputedStyle(this.bagEl);
    const scrollCs = getComputedStyle(scrollEl);
    const padY =
      (Number.parseFloat(scrollCs.paddingTop || "0") || 0) +
      (Number.parseFloat(scrollCs.paddingBottom || "0") || 0) +
      (Number.parseFloat(scrollCs.borderTopWidth || "0") || 0) +
      (Number.parseFloat(scrollCs.borderBottomWidth || "0") || 0);
    const rowGap = Number.parseFloat(cs.rowGap || cs.gap || "6") || 6;
    const fiveRowsH = Math.ceil(cellH * 5 + rowGap * 4 + padY) + 2;
    const capH = window.innerHeight <= 540 ? Math.max(188, window.innerHeight - 156) : fiveRowsH;
    const targetH = Math.min(fiveRowsH, capH);
    scrollEl.style.height = `${targetH}px`;
    scrollEl.style.maxHeight = `${targetH}px`;
  }

  private _quickActOnUid(uid: string) {
    const inv = this.game.inv;
    const found = inv.findByUid(uid);
    if (!found) return;
    const def = ITEMS[found.item.defId];
    if (!def) return;

    if (found.location === "bag") {
      if (def.category === "equipment") {
        const res = inv.equipFromBag(uid, this.game.player.classId);
        if (!res.ok) {
          this._triggerErrorShake({
            bagUid: uid,
            reason: res.reason ?? "Không thể trang bị vật phẩm này.",
          });
          return;
        }
        this.game.recalcPlayerStats(true);
        if (res.slot) this._triggerEquipFlash(res.slot, def);
        this.mobileSheetOpen = false;
        this.game.saveGame(false);
        this.game.refreshHud();
        this.game.uiToast(`Đã trang bị ${def.name}!`, "good");
        this.render();
      } else if (def.category === "consumable") {
        if (this.game.useConsumableById(def.id)) {
          this.mobileSheetOpen = false;
          this.game.refreshHud();
          this.render();
        }
      }
      return;
    }

    const slot = found.location;
    const eqItem = found.item;
    if (inv.unequipSlot(slot)) {
      this.game.recalcPlayerStats(true);
      this._triggerUnequipFlash(eqItem.uid);
      this.mobileSheetOpen = false;
      this.game.saveGame(false);
      this.game.refreshHud();
      this.render();
    } else {
      const role = slot === "accessory" ? resolveAccessoryVisualRole(def.iconKind) : slot;
      this._triggerErrorShake({
        equipRole: role,
        reason: `Túi đồ đã đầy (${inv.bag.length}/${inv.bagCapacity})!`,
      });
    }
  }

  private _handleDropOnEquipSlot(uid: string, acceptSlot: EquipSlot, targetRole: EquipSlotRole) {
    const inv = this.game.inv;
    const found = inv.findByUid(uid);
    if (!found || found.location !== "bag") return;
    const def = ITEMS[found.item.defId];
    if (!def) return;

    if (def.category !== "equipment" || !def.slot) {
      this._triggerErrorShake({
        equipRole: targetRole,
        bagUid: uid,
        reason: "Chỉ có thể kéo trang bị vào ô trang bị!",
      });
      return;
    }

    if (!canClassEquip(def, this.game.player.classId)) {
      const reqName =
        def.requiredClass && def.requiredClass !== "all"
          ? getClassDef(def.requiredClass).vnName
          : "khác";
      this._triggerErrorShake({
        equipRole: targetRole,
        bagUid: uid,
        reason: `Chỉ dành cho Class ${reqName}!`,
      });
      return;
    }

    if (def.slot !== acceptSlot) {
      this._triggerErrorShake({
        equipRole: targetRole,
        bagUid: uid,
        reason: `Vật phẩm này thuộc ô ${SLOT_LABELS[def.slot]}!`,
      });
      return;
    }

    const res = inv.equipFromBag(uid, this.game.player.classId);
    if (!res.ok) {
      this._triggerErrorShake({ equipRole: targetRole, bagUid: uid, reason: res.reason });
      return;
    }

    this.game.recalcPlayerStats(true);
    this._triggerEquipFlash(res.slot!, def);
    this.mobileSheetOpen = false;
    this.game.saveGame(false);
    this.game.refreshHud();
    this.game.uiToast(`Đã trang bị ${def.name}!`, "good");
    this.render();
  }

  private _renderBagCellsOnly() {
    const p = this.game.player;
    const inv = this.game.inv;
    const visibleBag = this._getFilteredSortedBag();
    const compactEmpty = this.hideEmptySlots || this._isFilteringActive();
    const totalCells = compactEmpty ? visibleBag.length : inv.bagCapacity;

    if (totalCells === 0) {
      this.bagEl.innerHTML = `<div class="inv-empty-filter">Không có vật phẩm khớp bộ lọc hiện tại.</div>`;
      return;
    }

    let bagHtml = "";
    for (let i = 0; i < totalCells; i++) {
      const it = visibleBag[i];
      if (!it) {
        bagHtml += `<div class="bag-cell empty" data-bag-index="${i}"></div>`;
        continue;
      }
      const def = ITEMS[it.defId];
      if (!def) continue;
      const tInfo = getTierBadge(def);
      const sel = this.selectedUid === it.uid ? "selected" : "";
      const pickedForSell = this.quickSellMode && this.selectedSellUids.has(it.uid);
      const sellClass = pickedForSell ? "sell-picked" : "";
      const flashCls = this.flashBagUids.has(it.uid) ? "inv-slot-flash" : "";
      const shakeCls = this.shakeBagUid === it.uid ? "inv-shake-error" : "";
      const classMismatch = def.category === "equipment" && !canClassEquip(def, p.classId);
      const isUpgrade = !classMismatch && this._isUpgradeOverEquipped(it);
      const bagIndex = inv.bag.findIndex((b) => b.uid === it.uid);
      bagHtml += `
        <div class="bag-cell rarity-${def.rarity} ${sel} ${sellClass} ${flashCls} ${shakeCls}" draggable="true" data-bag-index="${bagIndex}" data-uid="${it.uid}" data-bag="1" data-review-uid="${it.uid}" title="${def.name}${it.enhanceLevel > 0 ? ` +${it.enhanceLevel}` : ""} (Chuột phải / Nhấp đúp / Kéo thả để mặc)">
          <canvas class="px-item-icon" width="44" height="44" data-icon-def="${def.id}" data-icon-enh="${it.enhanceLevel}"></canvas>
          <span class="bag-tier" style="color:${tInfo.color}">${tInfo.badge}</span>
          ${it.qty > 1 ? `<span class="bag-qty">${it.qty}</span>` : ""}
          ${it.enhanceLevel > 0 ? `<span class="bag-enh">+${it.enhanceLevel}</span>` : ""}
          ${
            pickedForSell
              ? `<span class="bag-sell-check">✓</span>`
              : classMismatch
                ? `<span class="bag-lock" title="Khác Class">✕</span>`
                : isUpgrade
                  ? `<span class="bag-up-badge" title="Mạnh hơn đồ đang mặc">▲</span>`
                  : ""
          }
        </div>
      `;
    }
    this.bagEl.innerHTML = bagHtml;
    uiRarityFx.syncContainer(this.bagEl);
    this._bindSlotInteractions(this.bagEl);
    this._syncBagViewportHeight();
  }

  private _bindSlotInteractions(scope: HTMLElement) {
    const inv = this.game.inv;
    scope.querySelectorAll<HTMLElement>("[data-uid], [data-accept-slot]").forEach((el) => {
      const uid = el.dataset.uid ?? null;
      const isBag = el.dataset.bag === "1";
      const acceptSlot = el.dataset.acceptSlot as EquipSlot | undefined;
      const slotRole = el.dataset.slotRole as EquipSlotRole | undefined;

      if (uid) {
        el.addEventListener("click", () => {
          const found = inv.findByUid(uid);
          const def = found ? ITEMS[found.item.defId] : undefined;
          const mobile = isMobileInventoryMode();

          if (this.quickSellMode && isBag) {
            sfx.playUiClick();
            if (this.selectedSellUids.has(uid)) {
              this.selectedSellUids.delete(uid);
            } else {
              this.selectedSellUids.add(uid);
            }
            this.selectedUid = uid;
            this.hoveredUid = null;
            this.render();
            return;
          }

          if (mobile) {
            const now = Date.now();
            if (this.lastTapUid === uid && now - this.lastTapTime <= 420) {
              this.lastTapUid = null;
              this.lastTapTime = 0;
              this._clearDoubleTapGrace();
              this._quickActOnUid(uid);
              return;
            }
            this.lastTapUid = uid;
            this.lastTapTime = now;
            if (def) sfx.playItemInspect(def.rarity);
            else sfx.playUiClick();
            this.selectedUid = uid;
            this.hoveredUid = null;
            this.mobileSheetOpen = true;
            this._armDoubleTapGrace();
            this.render();
            return;
          }

          // Desktop single-click: trigger error shake + error SFX on class-locked equipment
          const classLocked =
            isBag &&
            def &&
            def.category === "equipment" &&
            !canClassEquip(def, this.game.player.classId);
          this.selectedUid = uid;
          this.hoveredUid = null;
          this.render();
          if (classLocked && def) {
            const reqName =
              def.requiredClass && def.requiredClass !== "all"
                ? getClassDef(def.requiredClass).vnName
                : "khác";
            this._triggerErrorShake({
              bagUid: uid,
              reason: `Chỉ dành cho Class ${reqName}!`,
            });
          } else if (def) {
            sfx.playItemInspect(def.rarity);
          } else {
            sfx.playUiClick();
          }
        });

        el.addEventListener("dblclick", () => {
          if (this.quickSellMode || isMobileInventoryMode()) return;
          this._quickActOnUid(uid);
        });

        el.addEventListener("contextmenu", (ev) => {
          ev.preventDefault();
          if (this.quickSellMode) return;
          this._quickActOnUid(uid);
        });

        el.addEventListener("mouseenter", () => {
          if (isMobileInventoryMode()) return;
          if (this.hoveredUid !== uid) {
            this.hoveredUid = uid;
            const found = inv.findByUid(uid);
            const def = found ? ITEMS[found.item.defId] : undefined;
            if (def) sfx.playItemInspect(def.rarity);
            this._renderDetail();
          }
        });

        el.addEventListener("mouseleave", () => {
          if (this.hoveredUid === uid) {
            this.hoveredUid = null;
            this._renderDetail();
          }
        });

        // HTML5 Drag source (both .bag-cell and equipped .pd-slot)
        el.addEventListener("dragstart", (ev) => {
          const found = inv.findByUid(uid);
          if (!found) return;
          const def = ITEMS[found.item.defId];
          const classOk = def ? canClassEquip(def, this.game.player.classId) : false;
          this.dragPayload = {
            uid,
            from: found.location === "bag" ? "bag" : "equip",
            equipSlot: found.location === "bag" ? undefined : found.location,
            itemSlot: def?.slot ?? null,
            classOk,
          };
          el.classList.add("is-dragging");
          if (ev.dataTransfer) {
            ev.dataTransfer.effectAllowed = "move";
            ev.dataTransfer.setData("text/plain", uid);
          }
          if (this.dragPayload.from === "bag" && def?.category === "equipment" && def.slot) {
            this.equipEl.querySelectorAll<HTMLElement>(".pd-slot[data-accept-slot]").forEach((slotEl) => {
              if (slotEl.dataset.acceptSlot === def.slot) {
                slotEl.classList.add(classOk ? "drop-valid" : "drop-locked");
              }
            });
          } else if (this.dragPayload.from === "equip") {
            this.bagScrollEl?.classList.add("drop-bag-hover");
          }
        });

        el.addEventListener("dragend", () => {
          this.dragPayload = null;
          this._clearDragHighlights();
        });
      }

      // Equip slot drop target
      if (acceptSlot && slotRole) {
        el.addEventListener("dragover", (ev) => {
          if (!this.dragPayload || this.dragPayload.from !== "bag") return;
          ev.preventDefault();
          if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
          el.classList.add("drag-hover");
        });
        el.addEventListener("dragleave", () => {
          el.classList.remove("drag-hover");
        });
        el.addEventListener("drop", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const droppedUid = this.dragPayload?.uid || ev.dataTransfer?.getData("text/plain") || "";
          this.dragPayload = null;
          this._clearDragHighlights();
          if (droppedUid) {
            this._handleDropOnEquipSlot(droppedUid, acceptSlot, slotRole);
          }
        });
      } else if (isBag) {
        // Bag cell drop target: swap order when default sort & no filter, or unequip from equip slot
        el.addEventListener("dragover", (ev) => {
          if (!this.dragPayload) return;
          ev.preventDefault();
          el.classList.add("drag-hover");
        });
        el.addEventListener("dragleave", () => {
          el.classList.remove("drag-hover");
        });
        el.addEventListener("drop", (ev) => {
          if (!this.dragPayload) return;
          ev.preventDefault();
          ev.stopPropagation();
          const payload = this.dragPayload;
          this.dragPayload = null;
          this._clearDragHighlights();

          if (payload.from === "equip" && payload.equipSlot) {
            const eq = inv.equipment[payload.equipSlot];
            if (eq && inv.unequipSlot(payload.equipSlot)) {
              this.game.recalcPlayerStats(true);
              this._triggerUnequipFlash(eq.uid);
              this.game.saveGame(false);
              this.game.refreshHud();
              this.render();
            } else {
              this._triggerErrorShake({
                equipRole: payload.equipSlot,
                reason: `Túi đồ đã đầy (${inv.bag.length}/${inv.bagCapacity})!`,
              });
            }
            return;
          }

          if (
            payload.from === "bag" &&
            uid &&
            payload.uid !== uid &&
            this.sortMode === "default" &&
            !this._isFilteringActive()
          ) {
            const fromIdx = inv.bag.findIndex((b) => b.uid === payload.uid);
            const toIdx = inv.bag.findIndex((b) => b.uid === uid);
            if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
              const tmp = inv.bag[fromIdx]!;
              inv.bag[fromIdx] = inv.bag[toIdx]!;
              inv.bag[toIdx] = tmp;
              sfx.playUiClick();
              this.game.saveGame(false);
              this.render();
            }
          }
        });
      }
    });
  }

  render() {
    const p = this.game.player;
    const inv = this.game.inv;
    const cdef = getClassDef(p.classId);
    const shardsCount = inv.countItem("mat_prism_shard");

    this.heroClassEl.textContent = `LV.${p.level} · ${cdef.vnName}`;
    this._drawPreviewFrame();

    // 1. Clean non-duplicated 4-Stat Grid (STR, VIT, AGI, INT) fixing mockup's typo
    const allocReadout = p.allocatedStats ?? { str: 0, vit: 0, agi: 0, crt: 0 };
    this.statsEl.innerHTML = `
      <div class="stat-pill" title="Sức mạnh / Tấn công (ATK) · Đã cộng +${allocReadout.str} STR"><span>STR</span><b>${p.atk}</b></div>
      <div class="stat-pill" title="Sinh lực tối đa ${p.maxHp} (HP ${Math.ceil(p.hp)}/${p.maxHp}) · Đã cộng +${allocReadout.vit} VIT"><span>VIT</span><b>${p.maxHp}</b></div>
      <div class="stat-pill" title="Nhanh nhẹn / Tốc chạy (SPD) · CRIT ${p.crit}% · Đã cộng +${allocReadout.agi} AGI"><span>AGI</span><b>${p.spd}</b></div>
      <div class="stat-pill" title="Phép thuật (MAG) · Nguyên tố +${p.elementBonus}% · Đã cộng +${allocReadout.crt} CRT"><span>INT</span><b>${p.mag}</b></div>
    `;
    if (this.statsSubEl) {
      this.statsSubEl.innerHTML = `
        <span>DEF <b>${p.def}</b></span>
        <span>CRIT <b>${p.crit}%</b></span>
        <span>VÀNG <b style="color:#f2c96b">${inv.gold}G</b></span>
        ${shardsCount > 0 ? `<span>MẢNH <b style="color:#d4a5ff">${shardsCount}</b></span>` : ""}
      `;
    }

    // 1a. Collapsible Stat Allocation Panel (visible when points > 0 or already allocated)
    if (this.allocEl) {
      const alloc = p.allocatedStats ?? { str: 0, vit: 0, agi: 0, crt: 0 };
      const totalAlloc = alloc.str + alloc.vit + alloc.agi + alloc.crt;
      if (p.statPoints <= 0 && totalAlloc === 0) {
        this.allocEl.classList.add("hidden");
        this.allocEl.innerHTML = "";
      } else {
        this.allocEl.classList.remove("hidden");
        const rowsHtml = STAT_ALLOC_ROWS.map((r) => {
          const val = alloc[r.key];
          const dis = p.statPoints <= 0 ? "disabled" : "";
          return `
            <div class="stat-alloc-row compact">
              <span class="stat-alloc-key">${r.label} <b>${val}</b></span>
              <button class="px-btn sm ${p.statPoints > 0 ? "good" : "disabled"} stat-plus-btn" data-alloc="${r.key}" title="${r.effect}" ${dis}>+</button>
            </div>
          `;
        }).join("");
        const showGrid = p.statPoints > 0;
        this.allocEl.innerHTML = `
          <div class="stat-alloc-hdr" id="inv-alloc-toggle" style="cursor:pointer">
            <span>✨ TIỀM NĂNG: <b style="color:${p.statPoints > 0 ? "#ffe066" : "#b8a382"}">${p.statPoints}Đ</b></span>
            ${
              totalAlloc > 0
                ? `<button class="px-btn sm warn respec-btn" id="btn-respec-stats" style="padding:1px 6px;font-size:12px">↺ Tẩy (100G)</button>`
                : `<span style="color:#9e8968;font-size:12px">STR/VIT/AGI/CRT ▾</span>`
            }
          </div>
          <div class="stat-alloc-grid-2x2${showGrid ? "" : " hidden"}">${rowsHtml}</div>
        `;
        this.allocEl.querySelector("#inv-alloc-toggle")?.addEventListener("click", (ev) => {
          if ((ev?.target as HTMLElement | null)?.closest?.("#btn-respec-stats")) return;
          this.allocEl?.querySelector(".stat-alloc-grid-2x2")?.classList?.toggle("hidden");
        });
        this.allocEl.querySelectorAll("[data-alloc]").forEach((el) => {
          el.addEventListener("click", () => {
            const key = (el as HTMLElement).dataset.alloc as StatAllocKey;
            if (this.game.allocateStat(key)) {
              this.render();
            }
          });
        });
        this.allocEl.querySelector("#btn-respec-stats")?.addEventListener("click", () => {
          if (this.game.respecStats()) {
            this.render();
          }
        });
      }
    }

    // 1b. Active Set Bonuses
    const setsEl = document.getElementById("inv-set-bonuses");
    if (setsEl) {
      const sets = inv.getActiveSetBonuses(p.classId);
      if (sets.length === 0) {
        setsEl.innerHTML = "";
      } else {
        setsEl.innerHTML = sets
          .map((s) => {
            const topActive = s.def.maxPieces === 3 ? s.threeActive : s.fourActive;
            const topLabel = s.def.maxPieces === 3 ? s.def.threePieceLabel ?? "" : s.def.fourPieceLabel ?? "";
            return `
            <div class="set-pill" style="border-color:${s.def.color}">
              <b style="color:${s.def.color}">★ ${s.def.name} (${s.count}/${s.def.maxPieces})</b>
              <div style="color:${s.twoActive ? "#4ade80" : "#6c738e"}">${s.def.twoPieceLabel}</div>
              ${topLabel ? `<div style="color:${topActive ? "#facc15" : "#6c738e"}">${topLabel}</div>` : ""}
            </div>
          `;
          })
          .join("");
      }
    }

    // 2. 4 Left Slots + 4 Right Slots (mapped cleanly to game.inv.equipment)
    const accItem = inv.equipment.accessory;
    const accDef = accItem ? ITEMS[accItem.defId] : undefined;
    const accRole = accItem ? resolveAccessoryVisualRole(accDef?.iconKind) : null;

    const renderEquipTile = (meta: EquipSlotVisualMeta, occupiedItem?: ItemInstance) => {
      const flashCls = this.flashEquipRoles.has(meta.role) ? "inv-slot-flash" : "";
      const shakeCls = this.shakeEquipRole === meta.role ? "inv-shake-error" : "";
      if (!occupiedItem) {
        return `
          <div class="pd-slot empty ${flashCls} ${shakeCls}" data-accept-slot="${meta.acceptSlot}" data-slot-role="${meta.role}" title="${meta.label} (Kéo thả đồ vào đây)">
            ${renderSlotPlaceholderSvg(meta.role)}
            <span class="pd-slot-tag">${meta.tag}</span>
          </div>
        `;
      }
      const def = ITEMS[occupiedItem.defId];
      const sel = this.selectedUid === occupiedItem.uid ? "selected" : "";
      return `
        <div class="pd-slot rarity-${def.rarity} ${sel} ${flashCls} ${shakeCls}" draggable="true" data-uid="${occupiedItem.uid}" data-equip-slot="${meta.acceptSlot}" data-accept-slot="${meta.acceptSlot}" data-slot-role="${meta.role}" data-review-uid="${occupiedItem.uid}" title="${def.name}${occupiedItem.enhanceLevel > 0 ? ` +${occupiedItem.enhanceLevel}` : ""} (Chuột phải / Kéo ra túi để tháo)">
          <canvas class="px-item-icon" width="44" height="44" data-icon-def="${def.id}" data-icon-enh="${occupiedItem.enhanceLevel}"></canvas>
          <span class="pd-slot-tag">${meta.tag}</span>
          ${occupiedItem.enhanceLevel > 0 ? `<span class="bag-enh">+${occupiedItem.enhanceLevel}</span>` : ""}
        </div>
      `;
    };

    if (this.equipLeftEl && this.equipRightEl) {
      this.equipLeftEl.innerHTML = LEFT_EQUIP_SLOTS.map((m) => renderEquipTile(m, inv.equipment[m.acceptSlot])).join("");
      this.equipRightEl.innerHTML = RIGHT_EQUIP_SLOTS.map((m) =>
        renderEquipTile(m, accItem && accRole === m.role ? accItem : undefined)
      ).join("");
    } else {
      this.equipEl.innerHTML = LEFT_EQUIP_SLOTS.map((m) => renderEquipTile(m, inv.equipment[m.acceptSlot])).join("");
    }

    if (this.quickConsEl) {
      this.quickConsEl.innerHTML = "";
      this.quickConsEl.classList.add("hidden");
    }

    // 3. Bag Header + Filter Bar + High-Density Bag Grid
    if (this.bagTitleEl) {
      this.bagTitleEl.textContent = `TÚI ĐỒ (${inv.bag.length}/${inv.bagCapacity} Ô)`;
    }
    if (this.buyBackpackBtn) {
      const nextBp = inv.getNextBackpackUpgrade();
      if (!nextBp) {
        this.buyBackpackBtn.textContent = `🎒 TỐI ĐA (${MAX_EXPANDED_BAG_SLOTS} Ô)`;
        this.buyBackpackBtn.disabled = true;
        this.buyBackpackBtn.classList.remove("good");
      } else {
        this.buyBackpackBtn.textContent = `🎒 +${nextBp.bonusSlots} Ô (${nextBp.price}G)`;
        this.buyBackpackBtn.disabled = false;
        this.buyBackpackBtn.classList.toggle("good", inv.gold >= nextBp.price);
        this.buyBackpackBtn.title = `${nextBp.name} — ${nextBp.desc}`;
      }
    }
    const toggleBtn = document.getElementById("btn-toggle-quicksell");
    if (toggleBtn) {
      toggleBtn.classList.toggle("active", this.quickSellMode);
      toggleBtn.textContent = this.quickSellMode ? "Thoát bán" : "Bán nhanh";
    }

    const currentBagUids = new Set(inv.bag.map((b) => b.uid));
    for (const uid of [...this.selectedSellUids]) {
      if (!currentBagUids.has(uid)) this.selectedSellUids.delete(uid);
    }

    this._renderFilterBar();
    this._renderAutoSellBar();
    this._renderQuickSellBar();
    this._renderBagCellsOnly();

    uiRarityFx.syncContainer(this.equipEl);
    if (this.quickConsEl) uiRarityFx.syncContainer(this.quickConsEl);
    this._bindSlotInteractions(this.equipEl);
    if (this.quickConsEl) this._bindSlotInteractions(this.quickConsEl);

    this._renderDetail();
  }

  private _renderAutoSellBar() {
    if (!this.autoSellBarEl) return;
    const inv = this.game.inv;
    const mode = inv.autoSell.maxRarity;
    const offCls = Boolean(inv.autoSell.includeOffClass);
    const active = mode !== "off" || offCls;
    const modes: { id: AutoSellMode; label: string; color: string }[] = [
      { id: "off", label: "TẮT", color: "#9da4bf" },
      { id: "common", label: "TRẮNG", color: "#e5e8f0" },
      { id: "uncommon", label: "≤ LỤC", color: "#44ee88" },
      { id: "rare", label: "≤ LAM", color: "#38e8ff" },
    ];
    const sweepable = inv.bag.filter((b) => inv.shouldAutoSell(b, this.game.player.classId)).length;
    const curModeLbl = modes.find((m) => m.id === mode)?.label ?? "TẮT";

    this.autoSellBarEl.classList.toggle("active", active);
    if (!this.autoSellExpanded) {
      this.autoSellBarEl.innerHTML = `
        <div class="as-row compact">
          <button type="button" id="btn-as-expand" class="inv-as-summary-btn" title="Cấu hình tự động bán đồ phẩm chất thấp">
            ⚙ Auto-Bán: <b>${curModeLbl}${offCls ? " + Khác Class" : ""}</b> ▾
          </button>
          <button id="btn-as-sweep" class="px-btn sm ${sweepable > 0 ? "good" : ""}" ${sweepable === 0 ? "disabled" : ""} title="Quét và bán ngay các trang bị phẩm chất thấp trong túi">
            🧹 QUÉT (${sweepable})
          </button>
        </div>
      `;
    } else {
      this.autoSellBarEl.innerHTML = `
        <div class="as-row">
          <button type="button" id="btn-as-expand" class="inv-as-summary-btn">⚙ AUTO-BÁN ▴</button>
          <div class="as-pills">
            ${modes
              .map(
                (m) =>
                  `<button class="as-pill ${mode === m.id ? "on" : ""}" data-as-mode="${m.id}" style="--pill-c:${m.color}">${m.label}</button>`
              )
              .join("")}
          </div>
          <label class="as-chk" title="Tự bán luôn trang bị khác Class (trừ Huyền Thoại / Độc Lạ / Ẩn)">
            <input type="checkbox" id="chk-as-offclass" ${offCls ? "checked" : ""} />
            <span>Khác Class</span>
          </label>
          <button id="btn-as-sweep" class="px-btn sm ${sweepable > 0 ? "good" : ""}" ${sweepable === 0 ? "disabled" : ""}>
            🧹 QUÉT (${sweepable})
          </button>
        </div>
      `;
    }

    this.autoSellBarEl.querySelector("#btn-as-expand")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.autoSellExpanded = !this.autoSellExpanded;
      this._renderAutoSellBar();
    });

    this.autoSellBarEl.querySelectorAll<HTMLButtonElement>("[data-as-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        const nextMode = btn.dataset.asMode as AutoSellMode;
        inv.setAutoSell(nextMode, inv.autoSell.includeOffClass);
        this.game.saveGame(false);
        this.game.refreshHud();
        this.render();
      });
    });

    this.autoSellBarEl.querySelector<HTMLInputElement>("#chk-as-offclass")?.addEventListener("change", (ev) => {
      sfx.playUiClick();
      const checked = (ev.currentTarget as HTMLInputElement).checked;
      inv.setAutoSell(inv.autoSell.maxRarity, checked);
      this.game.saveGame(false);
      this.game.refreshHud();
      this.render();
    });

    this.autoSellBarEl.querySelector("#btn-as-sweep")?.addEventListener("click", () => {
      const res = inv.sweepAutoSellBag(this.game.player.classId);
      if (res.soldCount > 0) {
        sfx.playBuy();
        if (this.selectedUid && !inv.findByUid(this.selectedUid)) this.selectedUid = null;
        this.game.saveGame(false);
        this.game.refreshHud();
        this.game.uiToast(`🧹 Đã quét Auto-Bán ${res.soldCount} trang bị phẩm thấp → +${res.totalGold} G!`, "good");
        this.render();
      }
    });
  }

  private _renderQuickSellBar() {
    if (!this.quickSellBarEl) return;
    if (!this.quickSellMode) {
      this.quickSellBarEl.classList.add("hidden");
      this.quickSellBarEl.innerHTML = "";
      return;
    }

    const inv = this.game.inv;
    const classId = this.game.player.classId;
    let totalGold = 0;
    let itemCount = 0;
    for (const item of inv.bag) {
      if (!this.selectedSellUids.has(item.uid)) continue;
      totalGold += getEffectiveItemSellValue(item, true);
      itemCount++;
    }

    this.quickSellBarEl.classList.remove("hidden");
    this.quickSellBarEl.innerHTML = `
      <div class="qs-controls">
        <div class="qs-filters">
          <button class="px-btn sm" id="qs-pick-offclass">Khác Class</button>
          <button class="px-btn sm" id="qs-add-weaker">+ Đồ Yếu</button>
          <button class="px-btn sm" id="qs-add-common">+ Trắng</button>
          <button class="px-btn sm" id="qs-clear">Bỏ Chọn</button>
        </div>
        <div class="qs-confirm-group">
          <span class="qs-summary">Chọn: <b style="color:#ffe066">${itemCount}</b> · <b style="color:#44ee88">+${totalGold}G</b></span>
          <button class="px-btn sm ${itemCount > 0 ? "good" : "disabled"}" id="qs-confirm-sell">✔ BÁN (+${totalGold}G)</button>
          <button class="px-btn sm" id="qs-cancel">✕</button>
        </div>
      </div>
    `;

    this.quickSellBarEl.querySelector("#qs-pick-offclass")?.addEventListener("click", () => {
      sfx.playUiClick();
      this._enterQuickSellMode();
      this.render();
    });

    this.quickSellBarEl.querySelector("#qs-add-weaker")?.addEventListener("click", () => {
      sfx.playUiClick();
      for (const item of inv.bag) {
        const def = ITEMS[item.defId];
        if (!def || def.category !== "equipment" || !def.slot) continue;
        if (!canClassEquip(def, classId)) continue;
        const eq = inv.equipment[def.slot];
        if (eq && inv.computeEquipScore(item) < inv.computeEquipScore(eq)) {
          this.selectedSellUids.add(item.uid);
        }
      }
      this.render();
    });

    this.quickSellBarEl.querySelector("#qs-add-common")?.addEventListener("click", () => {
      sfx.playUiClick();
      for (const item of inv.bag) {
        const def = ITEMS[item.defId];
        if (def && def.category === "equipment" && def.rarity === "common" && item.enhanceLevel === 0) {
          this.selectedSellUids.add(item.uid);
        }
      }
      this.render();
    });

    this.quickSellBarEl.querySelector("#qs-clear")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.selectedSellUids.clear();
      this.render();
    });

    this.quickSellBarEl.querySelector("#qs-cancel")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.quickSellMode = false;
      this.selectedSellUids.clear();
      this.render();
    });

    this.quickSellBarEl.querySelector("#qs-confirm-sell")?.addEventListener("click", () => {
      if (this.selectedSellUids.size === 0) return;
      let expectedGold = 0;
      for (const item of inv.bag) {
        if (!this.selectedSellUids.has(item.uid)) continue;
        expectedGold += getEffectiveItemSellValue(item, true);
      }
      const res = inv.sellMultipleFromBag([...this.selectedSellUids]);
      if (res.soldCount > 0 && res.totalGold !== expectedGold) {
        inv.gold = Math.max(0, inv.gold + (expectedGold - res.totalGold));
      }
      this.selectedSellUids.clear();
      this.quickSellMode = false;
      if (this.selectedUid && !inv.findByUid(this.selectedUid)) {
        this.selectedUid = null;
      }
      if (res.soldCount > 0) {
        sfx.playBuy();
        this.game.saveGame(false);
        this.game.refreshHud();
        this.game.uiToast(`💰 Đã bán ${res.soldCount} vật phẩm, thu về +${expectedGold} G!`, "good");
      }
      this.render();
    });
  }

  private _paintAllIcons(container: HTMLElement) {
    uiRarityFx.syncContainer(container);
  }

  private _renderDetail() {
    const mobile = isMobileInventoryMode();
    if (mobile) {
      if (!this.mobileSheetOpen || !this.selectedUid) {
        this._clearDoubleTapGrace();
        this.detailEl.classList.add("hidden");
        this.detailEl.classList.remove("inv-mobile-sheet");
        this.sheetScrimEl?.classList.add("hidden");
        this.root.classList.remove("has-mobile-sheet");
        return;
      }
      this.root.classList.add("has-mobile-sheet");
      if (Date.now() < this.dblTapGraceUntil) {
        this.sheetScrimEl?.classList.add("scrim-dbltap-grace");
        this.detailEl.classList.add("sheet-dbltap-grace");
      } else {
        this.sheetScrimEl?.classList.remove("scrim-dbltap-grace");
        this.detailEl.classList.remove("sheet-dbltap-grace");
      }
    } else {
      this._clearDoubleTapGrace();
      this.detailEl.classList.remove("hidden", "inv-mobile-sheet");
      this.sheetScrimEl?.classList.add("hidden");
      this.root.classList.remove("has-mobile-sheet");
    }

    const activeUid = mobile ? this.selectedUid : (this.hoveredUid ?? this.selectedUid);
    if (!activeUid) {
      if (mobile) {
        this.mobileSheetOpen = false;
        this.detailEl.classList.add("hidden");
        this.sheetScrimEl?.classList.add("hidden");
        return;
      }
      this.detailEl.style.borderColor = "#6b502a";
      this.detailEl.innerHTML = `<div class="detail-empty">Rê chuột để soi · Nhấp đúp / Chuột phải / Kéo thả để mặc · Chọn đồ để Phân rã / Bán.</div>`;
      return;
    }

    const found = this.game.inv.findByUid(activeUid);
    if (!found) {
      if (this.selectedUid === activeUid) this.selectedUid = null;
      if (this.hoveredUid === activeUid) this.hoveredUid = null;
      if (mobile) {
        this.mobileSheetOpen = false;
        this.detailEl.classList.add("hidden");
        this.sheetScrimEl?.classList.add("hidden");
        return;
      }
      this.detailEl.style.borderColor = "#6b502a";
      this.detailEl.innerHTML = `<div class="detail-empty">Chọn một vật phẩm để thao tác nhanh.</div>`;
      return;
    }

    const { item, location } = found;
    const def = ITEMS[item.defId];
    const rInfo = RARITY_INFO[def.rarity];
    const tInfo = getTierBadge(def);
    this.detailEl.style.borderColor = rInfo.color;

    if (mobile) {
      this.detailEl.classList.remove("hidden");
      this.detailEl.classList.add("inv-mobile-sheet");
      this.sheetScrimEl?.classList.remove("hidden");
    }

    const classReqText =
      def.requiredClass && def.requiredClass !== "all"
        ? `Yêu cầu: ${getClassDef(def.requiredClass).vnName}`
        : "Mọi Class";
    const classMismatch =
      def.requiredClass &&
      def.requiredClass !== "all" &&
      def.requiredClass !== this.game.player.classId;
    const slotLabel = def.slot
      ? SLOT_LABELS[def.slot]
      : def.category === "consumable"
        ? "Tiêu Thụ"
        : "Nguyên Liệu";

    if (def.isHidden && !this.game.isHiddenItemUnlocked(def.id)) {
      this.detailEl.style.borderColor = "#9b7ce0";
      this.detailEl.innerHTML = `
        <div class="info-hero-card compact">
          <div class="info-icon-frame compact" style="border-color:#9b7ce0;border-style:dashed;color:#ffe066;font-size:22px;font-weight:800">?</div>
          <div class="info-hero-meta">
            <div class="info-title" style="color:#ffe066">??? — Cổ Vật Bí Ẩn</div>
            <div class="info-sub">
              <span class="tier-pill" style="color:#ffe066;background:#301b3d">✦ ẨN</span>
              <span style="color:#c266ff">[Chưa Mở Khóa]</span>
            </div>
          </div>
          ${mobile ? `<button type="button" id="inv-sheet-close" class="px-btn sm inv-sheet-close-btn" aria-label="Đóng chi tiết">✕</button>` : ""}
        </div>
        <div class="info-lore">“${def.hiddenHint ?? "Khám phá Lò Rèn Lăng Kính hoặc đánh bại Boss để giải phong ấn cổ vật này."}”</div>
      `;
      this.detailEl.querySelector("#inv-sheet-close")?.addEventListener("click", () => {
        sfx.playUiClick();
        this.mobileSheetOpen = false;
        this._renderDetail();
      });
      return;
    }

    let statsHtml = "";
    let extraNotesHtml = "";
    let consumableBodyHtml = "";
    let materialBodyHtml = "";
    let footerLeft = "";

    if (def.category === "equipment") {
      const st = getItemEffectiveStats(item);
      const diff = location === "bag" ? this.game.inv.compareWithEquipped(item) : null;
      const rows: [string, number, number | undefined, string, string, boolean?][] = [
        ["ATK (STR)", st.atk, diff?.atk, "", "STR"],
        ["MAG (INT)", st.mag, diff?.mag, "", "INT"],
        ["DEF", st.def, diff?.def, "", "DEF"],
        ["HP (VIT)", st.maxHp, diff?.maxHp, "", "VIT"],
        ["SPD (AGI)", st.spd, diff?.spd, "", "AGI"],
        ["ASPD", st.aspdPct, diff?.aspdPct, "%", "ASPD"],
        ["CRIT", st.crit, diff?.crit, "%", "CRIT"],
        ["CRIT DMG", st.critDmgPct, diff?.critDmgPct, "%", "CRIT DMG"],
        ["HÚT MÁU", st.lifestealPct, diff?.lifestealPct, "%", "HÚT MÁU"],
        ["KHÁNG LỬA", st.fireResPct, diff?.fireResPct, "%", "KHÁNG"],
        ["MOVE SPD", st.moveSpeedPct, diff?.moveSpeedPct, "%", "MOVE"],
        ["ELEM", st.elementBonus, diff?.elementBonus, "%", "ELEM"],
        ["STAM", st.maxStamina, diff?.maxStamina, "", "STAM"],
        ["PHÁ GIÁP", st.poiseBreakPct, diff?.poiseBreakPct, "%", "PHÁ GIÁP"],
        ["XUYÊN GIÁP", st.armorPenPct, diff?.armorPenPct, "%", "XUYÊN"],
        ["ST ĐẠN", st.projDmgPct, diff?.projDmgPct, "%", "ST ĐẠN"],
        ["TỐC ĐẠN", st.projSpeedPct, diff?.projSpeedPct, "%", "TỐC ĐẠN"],
        ["TẦM BẮN", st.rangePct, diff?.rangePct, "%", "TẦM"],
        ["GIẢM CD [E]", st.skillCdPct, diff?.skillCdPct, "%", "CD", true],
      ];
      statsHtml = `<div class="detail-stats">${rows
        .filter(([, val, d]) => val !== 0 || (d !== undefined && d !== 0))
        .map(([lbl, val, d, unit, deltaTag, lowerIsBetter]) => {
          const valSign = val >= 0 ? `+${val}` : `${val}`;
          const valCls = val < 0 ? "stat-neg" : "stat-pos";
          let diffBadge = "";
          if (d !== undefined && d !== 0) {
            const isUpgrade = lowerIsBetter ? d < 0 : d > 0;
            const dText = `${d > 0 ? "+" : ""}${d}${unit} ${deltaTag}`;
            diffBadge = isUpgrade
              ? `<span class="diff-up">(${dText} ▲)</span>`
              : `<span class="diff-down">(${dText} ▼)</span>`;
          }
          return `<div class="detail-stat-line"><span class="dsl-val">${lbl}: <b class="${valCls}">${valSign}${unit}</b></span>${diffBadge}</div>`;
        })
        .join("")}</div>`;

      const notes: string[] = [];
      if (item.enhanceLevel >= 5 && item.infusedElement) {
        const em = ELEMENT_META[item.infusedElement];
        notes.push(
          `<div class="info-meta-note" style="border-left-color:${em.color}">★ Khảm [+5]: <b>Hệ ${em.name}</b> (${em.infuseBonusDesc ?? "+8% ELEM"})</div>`
        );
      }
      if (item.enhanceLevel >= 10 && def.slot === "weapon") {
        notes.push(
          `<div class="info-meta-note" style="border-left-color:#ff88f2">★ Thức Tỉnh [+10]: <b>Khúc Xạ Lăng Kính</b></div>`
        );
      }
      if (def.dropOnly) {
        notes.push(
          `<div class="info-meta-note" style="border-left-color:#e03c68;color:#fda4af">★ ĐỘC LẠ · Rơi từ Quái &amp; Boss</div>`
        );
      } else if (def.seasonalBannerId) {
        notes.push(
          `<div class="info-meta-note" style="border-left-color:#c084fc;color:#e9d5ff">✦ ĐỘC QUYỀN RƯƠNG GACHA MÙA</div>`
        );
      }
      if (def.isHidden) {
        const srcTxt =
          def.hiddenSource === "craft_only"
            ? "Chế Tạo Lò Rèn Lăng Kính"
            : `Boss ${def.sourceBossId ? ENEMIES[def.sourceBossId]?.name ?? def.sourceBossId : ""}`;
        notes.push(`<div class="info-meta-note" style="border-left-color:#facc15;color:#fef08a">✦ CỔ VẬT ẨN · ${srcTxt}</div>`);
      }
      extraNotesHtml = notes.join("");

      const shards = getDismantleShardYield(item);
      footerLeft = `Phân rã: <b>+${shards} LK</b>`;
    } else if (def.category === "consumable") {
      const spec = def.consumableSpec;
      const owned = this.game.inv.countItem(def.id);
      const grp = spec?.group ? CONSUMABLE_GROUP_LABELS[spec.group] : null;
      const effects: string[] = [];
      if (spec?.hpPct) effects.push(`Hồi +${Math.round(spec.hpPct * 100)}% HP`);
      if (spec?.staminaPct) effects.push(`Hồi +${Math.round(spec.staminaPct * 100)}% Thể lực`);
      if (spec?.stealthSec) effects.push(`Tàng hình ${spec.stealthSec}s`);
      if (spec?.speedPct) effects.push(`+${Math.round(spec.speedPct * 100)}% Tốc chạy`);
      if (spec?.atkPct) effects.push(`+${Math.round(spec.atkPct * 100)}% ATK`);
      if (spec?.critBonus) effects.push(`+${spec.critBonus}% CRIT`);
      if (spec?.defPct) effects.push(`Giảm ${Math.round(spec.defPct * 100)}% ST nhận`);
      if (spec?.overdriveGain) effects.push(`+${spec.overdriveGain}% Nộ [Q]`);
      if (spec?.invulnSec) effects.push(`${spec.invulnSec}s Bất tử`);
      if (spec?.cleanseSlow) effects.push("Giải làm chậm");
      if (def.consumableKind === "fate_die") effects.push("Reroll chỉ số phụ Lò Rèn");
      if (def.consumableKind === "undying_charm") effects.push("Tự chặn chết khi giữ trong Túi");
      if (def.consumableKind === "rename_ticket") effects.push("Mở bảng Đổi Tên nhân vật (tiêu hao 1 vé)");
      const dur = spec?.shieldSec ?? spec?.durationSec;
      if (dur) effects.push(`Hiệu lực ${dur}s`);

      const hotkeyBadge =
        def.consumableKind === "fate_die"
          ? "Dùng tại Lò Rèn [F]"
          : def.consumableKind === "undying_charm"
            ? "Nội tại mang theo Túi"
            : def.consumableKind === "rename_ticket"
              ? "Bấm Sử Dụng Ngay"
              : `Phím nhanh [${spec?.group === "hp" ? 1 : spec?.group === "stamina" ? 2 : spec?.group === "power" ? 3 : 4}]${grp ? ` · ${grp.label}` : ""}`;

      consumableBodyHtml = `
        <div class="info-tags-row">
          <span class="info-tag-chip">${hotkeyBadge}</span>
          <span class="info-tag-chip">Trong túi: <b>x${owned}</b></span>
        </div>
        ${
          effects.length
            ? `<div class="info-effects-box">${effects.map((e) => `<span class="info-effect-pill">✦ ${e}</span>`).join("")}</div>`
            : ""
        }
      `;
      footerLeft = `Đang giữ: <b>x${owned}</b>`;
    } else {
      const owned = this.game.inv.countItem(def.id);
      const isGachaKey = Boolean(def.gachaKeyBiome);
      materialBodyHtml = `
        <div class="info-tags-row">
          <span class="info-tag-chip">${isGachaKey ? "🗝 Chìa Rương Gacha [K]" : "Khoáng sản &amp; Chế tác"}</span>
          <span class="info-tag-chip">Trong túi: <b>x${owned}</b></span>
        </div>
      `;
      footerLeft = `Trong túi: <b>x${owned}</b>`;
    }

    const effectiveBuyPrice = getEffectiveBuyPrice(def, getItemCatalogOverride(def.id));
    const buyText = effectiveBuyPrice !== null ? `Mua <b>${effectiveBuyPrice}G</b> · ` : "";
    const sellVal = getEffectiveItemSellValue(item, false);
    const footerRight = `${buyText}Bán <b>${sellVal}G</b>`;

    const canShare = location === "bag" && isShareableCoopItem(def);
    let btns = "";
    if (def.category === "equipment") {
      if (location === "bag") {
        const shards = getDismantleShardYield(item);
        btns += `<button class="px-btn sm ${classMismatch ? "is-locked warn" : "primary"}" id="inv-act-equip">⚔ Trang bị</button>`;
        if (canShare) {
          btns += `<button class="px-btn sm" id="inv-act-share-coop" style="border-color:#c084fc;color:#e9d5ff" title="Thả xuống đất thành gói quà chống dupe cho đồng đội nhặt [F]">🎁 Thả đội</button>`;
        }
        btns += `<button class="px-btn sm good" id="inv-act-dismantle">+${shards} LK</button>`;
        btns += `<button class="px-btn sm warn" id="inv-act-sell">Bán +${sellVal}G</button>`;
      } else {
        btns += `<button class="px-btn sm" id="inv-act-unequip">⬇ Tháo</button>`;
      }
    } else if (def.category === "consumable") {
      btns += `<button class="px-btn sm good" id="inv-act-use">🧪 Sử dụng</button>`;
      if (canShare) {
        btns += `<button class="px-btn sm" id="inv-act-share-coop" style="border-color:#c084fc;color:#e9d5ff" title="Thả 1 bình ra đất cho đồng đội nhặt [F]">🎁 Thả 1</button>`;
        if (item.qty >= 2) {
          const half = Math.max(1, Math.floor(item.qty / 2));
          btns += `<button class="px-btn sm" id="inv-act-share-half" style="border-color:#c084fc;color:#e9d5ff" title="Chia một nửa số lượng cho đồng đội">🎁 Thả ${half}</button>`;
        }
      }
      btns += `<button class="px-btn sm warn" id="inv-act-sell">Bán (+${sellVal}G)</button>`;
    } else {
      if (canShare) {
        btns += `<button class="px-btn sm" id="inv-act-share-coop" style="border-color:#c084fc;color:#e9d5ff">🎁 Thả 1</button>`;
        if (item.qty >= 2) {
          const half = Math.max(1, Math.floor(item.qty / 2));
          btns += `<button class="px-btn sm" id="inv-act-share-half" style="border-color:#c084fc;color:#e9d5ff">🎁 Thả ${half}</button>`;
        }
      }
      btns += `<button class="px-btn sm warn" id="inv-act-sell">Bán 1 (+${sellVal}G)</button>`;
    }

    const wpnSkill = def.slot === "weapon" ? getWeaponSkillForItem(def.id) : null;
    const wpnSkillLine = wpnSkill
      ? `<div class="info-skill-box" style="border-left-color:${wpnSkill.accent};color:${wpnSkill.accent}">⚔ <b>[E] ${wpnSkill.name}</b> (${wpnSkill.cooldown}s)<div class="info-skill-desc">${wpnSkill.detailDesc}</div></div>`
      : "";

    const passiveObj = def.passive;
    const isCurse = Boolean(passiveObj?.isCurse);
    const passiveTitle = passiveObj
      ? isCurse
        ? `CURSE · ${passiveObj.name}`
        : `PASSIVE · ${passiveObj.name}`
      : def.passiveDesc
        ? "PASSIVE"
        : "";
    const passiveEmblem = isCurse ? "☠" : "✦";
    const passiveCd = passiveObj?.cooldownSec ? `<span class="info-cd-pill">CD ${passiveObj.cooldownSec}s</span>` : "";
    const passiveBody = passiveObj?.description ?? def.passiveDesc ?? "";
    const passiveBox = passiveBody
      ? `<div class="info-passive-box ${isCurse ? "is-curse" : ""}">
           <div class="info-passive-emblem">${passiveEmblem}</div>
           <div class="info-passive-content">
             <div class="info-passive-hdr"><span>${passiveTitle}</span>${passiveCd}</div>
             <div class="info-passive-txt">${passiveBody}</div>
           </div>
         </div>`
      : "";

    let setHtml = "";
    if (def.setId && ALL_SET_BONUSES[def.setId]) {
      const sDef = ALL_SET_BONUSES[def.setId]!;
      let eqCount = 0;
      for (const s of EQUIP_SLOTS) {
        const eq = this.game.inv.equipment[s];
        if (eq && ITEMS[eq.defId]?.setId === def.setId) eqCount++;
      }
      const topLine = sDef.maxPieces === 3 ? sDef.threePieceLabel : sDef.fourPieceLabel;
      const topOn = sDef.maxPieces === 3 ? eqCount >= 3 : eqCount >= 4;
      setHtml = `
        <div class="info-set-box" style="border-color:${sDef.color}">
          <div class="info-set-hdr" style="color:${sDef.color}">SET: ${sDef.name} (${eqCount}/${sDef.maxPieces})</div>
          <div class="info-set-row ${eqCount >= 2 ? "on" : ""}">${sDef.twoPieceLabel}</div>
          ${topLine ? `<div class="info-set-row ${topOn ? "on" : ""}">${topLine}</div>` : ""}
        </div>
      `;
    }

    const loreText = def.lore ?? def.desc;

    this.detailEl.innerHTML = `
      <div class="info-hero-card compact">
        <div class="info-icon-frame compact rarity-${def.rarity}" style="border-color:${rInfo.color}">
          <canvas class="px-item-icon" width="52" height="52" data-icon-def="${def.id}" data-icon-enh="${item.enhanceLevel}"></canvas>
        </div>
        <div class="info-hero-meta">
          <div class="info-title" style="color:${rInfo.color}">${def.name}${item.enhanceLevel > 0 ? ` +${item.enhanceLevel}` : ""}</div>
          <div class="info-sub">
            <span class="tier-pill" style="color:${tInfo.color};background:${tInfo.bg}">${tInfo.badge}</span>
            <span style="color:${rInfo.color}">[${rInfo.label}]</span>
            <span>· ${slotLabel}</span>
            ${location !== "bag" ? `<span style="color:#facc15">· ★ ĐANG MẶC</span>` : ""}
          </div>
          ${
            def.category === "equipment"
              ? `<div class="info-class-req" style="color:${classMismatch ? "#fb7185" : "#b8c4e0"}">${classReqText}</div>`
              : ""
          }
        </div>
        ${mobile ? `<button type="button" id="inv-sheet-close" class="px-btn sm inv-sheet-close-btn" aria-label="Đóng chi tiết">✕</button>` : ""}
      </div>
      <div class="detail-actions pinned-top">${btns}<a class="px-btn sm" href="${buildWikiItemUrl(def.id)}" target="_blank" rel="noopener noreferrer" style="border-color:#5ef2ff;color:#8eeeff;text-decoration:none">WIKI</a></div>
      ${statsHtml}
      ${consumableBodyHtml}
      ${materialBodyHtml}
      ${passiveBox}
      ${wpnSkillLine}
      ${extraNotesHtml}
      ${setHtml}
      <div class="info-lore compact">“${loreText}”</div>
      <div class="info-foot-bar">
        <span>${footerLeft}</span>
        <span>${footerRight}</span>
      </div>
    `;
    this._paintAllIcons(this.detailEl);

    this.detailEl.querySelector("#inv-sheet-close")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.mobileSheetOpen = false;
      this._clearDoubleTapGrace();
      this._renderDetail();
    });

    this.detailEl.querySelector("#inv-act-equip")?.addEventListener("click", () => {
      this._quickActOnUid(item.uid);
    });

    this.detailEl.querySelector("#inv-act-share-coop")?.addEventListener("click", () => {
      const res = this.game.shareBagItemToCoop(item.uid, 1);
      if (!res.ok) {
        sfx.playForgeFail();
        this.game.uiToast(res.reason ?? "Không thể chia sẻ vật phẩm.", "warn");
        return;
      }
      if (!this.game.inv.findByUid(item.uid)) {
        this.selectedUid = this.game.inv.bag[0]?.uid ?? null;
        this.mobileSheetOpen = false;
      }
      this.render();
    });

    this.detailEl.querySelector("#inv-act-share-half")?.addEventListener("click", () => {
      const half = Math.max(1, Math.floor(item.qty / 2));
      const res = this.game.shareBagItemToCoop(item.uid, half);
      if (!res.ok) {
        sfx.playForgeFail();
        this.game.uiToast(res.reason ?? "Không thể chia sẻ vật phẩm.", "warn");
        return;
      }
      if (!this.game.inv.findByUid(item.uid)) {
        this.selectedUid = this.game.inv.bag[0]?.uid ?? null;
        this.mobileSheetOpen = false;
      }
      this.render();
    });

    this.detailEl.querySelector("#inv-act-unequip")?.addEventListener("click", () => {
      this._quickActOnUid(item.uid);
    });

    this.detailEl.querySelector("#inv-act-dismantle")?.addEventListener("click", () => {
      const res = this.game.inv.dismantleBagItem(item.uid);
      if (res.ok) {
        if (this.selectedUid === item.uid) this.selectedUid = null;
        if (this.hoveredUid === item.uid) this.hoveredUid = null;
        this.mobileSheetOpen = false;
        sfx.playDismantle();
        this.game.saveGame(false);
        this.game.refreshHud();
        this.game.uiToast(
          `Đã phân rã ${res.itemName} thành +${res.shards} Mảnh Lăng Kính!`,
          "epic"
        );
        this.render();
      }
    });

    this.detailEl.querySelector("#inv-act-use")?.addEventListener("click", () => {
      if (this.game.useConsumableById(item.defId)) {
        if (!this.game.inv.findByUid(item.uid)) {
          this.mobileSheetOpen = false;
        }
        this.game.refreshHud();
        this.render();
      }
    });

    this.detailEl.querySelector("#inv-act-sell")?.addEventListener("click", () => {
      const expectedGain = getEffectiveItemSellValue(item, false);
      if (expectedGain <= 0) {
        this._triggerErrorShake({
          bagUid: item.uid,
          reason: "Vật phẩm này hiện không có giá bán (0G).",
        });
        return;
      }
      const baseGained = this.game.inv.sellBagItem(item.uid);
      if (baseGained > 0) {
        if (baseGained !== expectedGain) {
          this.game.inv.gold = Math.max(0, this.game.inv.gold + (expectedGain - baseGained));
        }
      } else {
        const idx = this.game.inv.bag.findIndex((b) => b.uid === item.uid);
        if (idx < 0) return;
        this.game.inv.gold += expectedGain;
        if (this.game.inv.bag[idx]!.qty > 1) {
          this.game.inv.bag[idx]!.qty -= 1;
        } else {
          this.game.inv.bag.splice(idx, 1);
        }
      }
      if (!this.game.inv.findByUid(item.uid)) {
        this.mobileSheetOpen = false;
      }
      sfx.playBuy();
      dispatchUiSfx("sell");
      this.game.saveGame(false);
      this.game.refreshHud();
      this.game.uiToast(`Đã bán ${def.name}, nhận +${expectedGain} G!`, "good");
      this.render();
    });
  }
}
