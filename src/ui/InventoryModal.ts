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
  DUNGEON_QUEST_CATEGORIES,
  DUNGEON_QUEST_CATEGORY_LABELS,
  EQUIP_SLOTS,
  getDungeonQuestCategory,
  type AutoSellMode,
  type DungeonQuestCategory,
  type EquipSlot,
  type ItemInstance,
  type Rarity,
  type StatAllocKey,
  type WeaponSkillId,
} from "../data/types";
import { WEAPON_SKILLS, getWeaponSkillForItem } from "../data/weaponSkills";
import {
  MAX_EXPANDED_BAG_SLOTS,
  canEquipItem,
  getItemRequiredLevel,
  type CosmeticUnlockState,
} from "../systems/inventorySystem";
import { isShareableCoopItem } from "../systems/coopActivities";
import { buildWikiItemUrl } from "../wiki/wikiLinks";
import { onCodixelReady, drawCodixelIcon } from "../graphics/codixelAtlas";
import { drawEquippedHeroPreview } from "../graphics/itemIcons";
import { uiRarityFx } from "../vfx/uiRarityFx";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import {
  getEffectiveBuyPrice,
  getEffectiveItemSellValue,
  getItemCatalogOverride,
  syncItemCatalogOverrides,
} from "./DialogueModal";
import { escapeHtml } from "./pixelUiKit";

const STAT_ALLOC_ROWS: { key: StatAllocKey; label: string; effect: string }[] = [
  { key: "str", label: "STR", effect: "+3 ATK" },
  { key: "vit", label: "VIT", effect: "+18 HP,+1 DEF" },
  { key: "agi", label: "AGI", effect: "+2.5 SPD" },
  { key: "crt", label: "CRT", effect: "+1.5% Crit" },
];

export type InvFilterTab = DungeonQuestCategory | "extras" | "all";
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

/**
 * Compact 16-Bit RPG Inventory & Equipment UI [I / B] (PIXTEL v4.2):
 * - Left: Compact Paper-Doll + 5 canonical Equipment Slots + 2 Quick Consumables + 2-col Hero Stats + 2x2 Potential Allocator
 * - Center: 5 Dungeon Quest Categories (Weapons / Armors / Rings / Abilities / Cosmetics) + compact Bag Extras (Potions & Materials) + All Grid
 * - Right: Compact Sticky Inspector with Top-Pinned Action Bar (`TRANG BỊ`, `🔒 Cần LV.X`, `🎁 THẢ CHO ĐỘI`, `PHÂN RÃ`, `BÁN`)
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
  private selectedAbilityId: WeaponSkillId | null = null;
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
    this.detailEl = document.getElementById("inv-item-detail")!;
    this.filterBarEl = document.getElementById("inv-filter-bar");
    this.quickSellBarEl = document.getElementById("inv-quicksell-bar");
    this.autoSellBarEl = document.getElementById("inv-autosell-bar");
    this.bagTitleEl = document.getElementById("inv-bag-title");
    this.buyBackpackBtn = document.getElementById("btn-buy-backpack") as HTMLButtonElement | null;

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

    document.getElementById("btn-close-inventory")!.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });

    document.getElementById("btn-equip-best")?.addEventListener("click", () => {
      const res = this.game.inv.equipBestForClass(this.game.player.classId, this.game.player.level);
      if (res.equipped.length === 0) {
        sfx.playUiClick();
        this.game.uiToast("Bạn đang mặc trang bị tốt nhất trong túi rồi!", "info");
        return;
      }
      this.game.recalcPlayerStats(true);
      this._playEquipSfx(res.equipped[0]!.slot);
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
        if (this.filterTab === "abilities" || this.filterTab === "cosmetics") {
          this.filterTab = "all";
        }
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
    this.autoRotate = true;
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
    this.root.classList.add("hidden");
  }

  private _drawPreviewFrame() {
    const p = this.game.player;
    const walkFrame = Math.floor(this.animTime * 4) % 4;
    const facing: 1 | -1 = this.autoRotate
      ? Math.floor(this.animTime / 2.2) % 2 === 0
        ? 1
        : -1
      : this.previewFacing;
    drawEquippedHeroPreview(
      this.heroCtx,
      p.classId,
      this.game.inv.equipment,
      walkFrame,
      facing,
      this.animTime,
      {
        aegisActive: p.aegisTime > 0 || p.shieldTime > 0 || (p.shieldHp ?? 0) > 0,
        buffActive: p.atkBuffTime > 0,
        setAuraColor: p.activeSetAuraColor ?? this.game.getSelectedAuraColor(),
      }
    );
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
    if (!canEquipItem(item, this.game.player.classId, this.game.player.level).ok) return false;
    const cur = this.game.inv.equipment[def.slot];
    if (!cur) return true;
    return this.game.inv.computeEquipScore(item) > this.game.inv.computeEquipScore(cur);
  }

  private _matchesBagFilter(item: ItemInstance): boolean {
    const def = ITEMS[item.defId];
    if (!def) return false;
    if (this.filterTab === "weapons" || this.filterTab === "armors" || this.filterTab === "rings") {
      if (getDungeonQuestCategory(def) !== this.filterTab) return false;
    } else if (this.filterTab === "extras") {
      if (def.category !== "consumable" && def.category !== "material") return false;
    } else if (this.filterTab === "cosmetics") {
      if (getDungeonQuestCategory(def) !== "cosmetics") return false;
    }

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
      return getEffectiveItemSellValue(b, false) - getEffectiveItemSellValue(a, false);
    });
    return copy;
  }

  private _getCosmeticProgressState(): CosmeticUnlockState {
    return {
      waypoints: this.game.colorSys.unlockedWaypoints.size,
      reactions: this.game.stats.reactionsTriggered ?? 0,
      bosses: this.game.stats.bossesDefeated,
      trials: this.game.completedTrials.size,
      postgame: this.game.getPostgameUnlocked(),
    };
  }

  private _renderFilterBar() {
    if (!this.filterBarEl) return;
    const inv = this.game.inv;
    const bag = inv.bag;
    const availAbilities = this.game.getAvailableAbilityIds();
    const cosmeticEntries = inv.getCosmeticEntries(this._getCosmeticProgressState());
    const cosmeticTotalCount =
      cosmeticEntries.titles.filter((t) => t.unlocked).length +
      cosmeticEntries.auras.filter((a) => a.unlocked).length +
      inv.getItemsByDungeonCategory("cosmetics").length;

    const counts: Record<InvFilterTab, number> = {
      weapons: inv.getItemsByDungeonCategory("weapons").length,
      armors: inv.getItemsByDungeonCategory("armors").length,
      rings: inv.getItemsByDungeonCategory("rings").length,
      abilities: availAbilities.length,
      cosmetics: cosmeticTotalCount,
      extras: bag.filter((i) => {
        const c = ITEMS[i.defId]?.category;
        return c === "consumable" || c === "material";
      }).length,
      all: bag.length,
    };

    if (!this.filterBarEl.querySelector("#inv-search-input")) {
      const catButtonsHtml = DUNGEON_QUEST_CATEGORIES.map(
        (cat) => `<button type="button" class="inv-ftab inv-ftab-quest" data-ftab="${cat}"></button>`
      ).join("");
      this.filterBarEl.innerHTML = `
        <div class="inv-filter-tabs" role="tablist" aria-label="Danh mục hành trang">
          ${catButtonsHtml}
          <button type="button" class="inv-ftab inv-ftab-extra" data-ftab="extras" title="Bình thuốc, dầu phủ &amp; nguyên liệu chế tác"></button>
          <button type="button" class="inv-ftab inv-ftab-all" data-ftab="all" title="Xem toàn bộ ô túi đồ"></button>
        </div>
        <div class="inv-filter-tools">
          <input id="inv-search-input" class="px-input inv-search-inp" type="search" maxlength="32" placeholder="🔍 Tìm tên trang bị/thuốc/kỹ năng..." autocomplete="off" />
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
          if (this.filterTab === "abilities") {
            const avail = this.game.getAvailableAbilityIds();
            if (!this.selectedAbilityId || !avail.includes(this.selectedAbilityId)) {
              this.selectedAbilityId = this.game.getEquippedAbilityId() ?? avail[0] ?? null;
            }
          }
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

    const catIcons: Record<DungeonQuestCategory, string> = {
      weapons: "⚔",
      armors: "🛡",
      rings: "💍",
      abilities: "✦",
      cosmetics: "👑",
    };
    const tabLabels: Record<InvFilterTab, string> = {
      weapons: `${catIcons.weapons} ${DUNGEON_QUEST_CATEGORY_LABELS.weapons} (${counts.weapons})`,
      armors: `${catIcons.armors} ${DUNGEON_QUEST_CATEGORY_LABELS.armors} (${counts.armors})`,
      rings: `${catIcons.rings} ${DUNGEON_QUEST_CATEGORY_LABELS.rings} (${counts.rings})`,
      abilities: `${catIcons.abilities} ${DUNGEON_QUEST_CATEGORY_LABELS.abilities} (${counts.abilities})`,
      cosmetics: `${catIcons.cosmetics} ${DUNGEON_QUEST_CATEGORY_LABELS.cosmetics} (${counts.cosmetics})`,
      extras: `🧪 Tiêu hao & N.Liệu (${counts.extras})`,
      all: `🎒 Tất cả (${counts.all})`,
    };
    this.filterBarEl.querySelectorAll<HTMLButtonElement>("[data-ftab]").forEach((btn) => {
      const k = btn.dataset.ftab as InvFilterTab;
      btn.textContent = tabLabels[k];
      btn.classList.toggle("active", this.filterTab === k);
      btn.setAttribute("aria-selected", String(this.filterTab === k));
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

  private _renderAbilitiesView() {
    const p = this.game.player;
    const cdef = getClassDef(p.classId);
    const availIds = this.game.getAvailableAbilityIds();
    const overrideId = this.game.getEquippedAbilityId();
    const activeSkill = this.game.inv.getActiveWeaponSkillDef(p.classId);
    const needle = this.searchQuery.trim() ? foldVi(this.searchQuery.trim()) : "";

    const filteredIds = availIds.filter((id) => {
      const ws = WEAPON_SKILLS[id];
      if (!ws) return false;
      if (!needle) return true;
      return foldVi(`${ws.name} ${ws.shortDesc} ${ws.detailDesc} ${ELEMENT_META[ws.element].name}`).includes(needle);
    });

    const cardsHtml = filteredIds
      .map((id) => {
        const ws = WEAPON_SKILLS[id];
        if (!ws) return "";
        const elMeta = ELEMENT_META[ws.element];
        const isActive = activeSkill?.id === ws.id;
        const isPinned = overrideId === ws.id;
        const isSelected = this.selectedAbilityId === ws.id;
        const stamCost = ws.staminaCost ?? 0;
        const effCd = Math.max(0.5, ws.cooldown * Math.max(0.45, 1 + (p.skillCdPct ?? 0)));
        return `
          <div class="inv-ability-card ${isActive ? "is-active" : ""} ${isSelected ? "selected" : ""}" data-ability-id="${ws.id}" style="border-color:${isActive ? "#ffe066" : ws.accent}">
            <div class="inv-ability-head">
              <div class="inv-ability-icon-wrap" style="border-color:${ws.accent}">
                <canvas class="px-skill-icon" width="32" height="32" data-skill-icon="${ws.iconKey}"></canvas>
              </div>
              <div class="inv-ability-title-col">
                <div class="inv-ability-title-row">
                  <b style="color:${ws.accent}">${escapeHtml(ws.name)}</b>
                  ${
                    isPinned
                      ? `<span class="inv-active-badge pinned">★ ACTIVE [E]</span>`
                      : isActive
                        ? `<span class="inv-active-badge">✦ TỪ VŨ KHÍ [E]</span>`
                        : ""
                  }
                </div>
                <div class="inv-ability-meta">
                  <span style="color:${elMeta.color}">${elMeta.name}</span>
                  <span>⏱ CD ${effCd.toFixed(1)}s</span>
                  <span>⚡ ${stamCost > 0 ? `${stamCost} Thể lực` : "0 Thể lực"}</span>
                </div>
              </div>
            </div>
            <div class="inv-ability-desc">${escapeHtml(ws.detailDesc)}</div>
            <div class="inv-ability-foot">
              <button type="button" class="px-btn sm ${isPinned ? "good" : "primary"} inv-ability-equip-btn" data-equip-ability="${isPinned ? "" : ws.id}">
                ${isPinned ? "✓ ĐANG TRANG BỊ [E]" : "⚡ TRANG BỊ [E]"}
              </button>
            </div>
          </div>
        `;
      })
      .join("");

    const ult = cdef.skills.ult;
    this.bagEl.classList.add("is-list-mode");
    this.bagEl.innerHTML = `
      <div class="inv-ability-panel">
        <div class="inv-ability-banner">
          <div>
            <b>✦ Kỹ năng [E] đang kích hoạt:</b>
            <span style="color:${activeSkill?.accent ?? "#ffe066"}">${escapeHtml(activeSkill?.name ?? "Chưa cầm vũ khí")}</span>
            ${overrideId ? `<span class="inv-mode-chip">Đã chọn cố định</span>` : `<span class="inv-mode-chip">Tự động theo vũ khí</span>`}
          </div>
          ${overrideId ? `<button type="button" class="px-btn sm" data-equip-ability="">↺ Theo Vũ Khí</button>` : ""}
        </div>
        ${filteredIds.length === 0 ? `<div class="inv-empty-filter">Không tìm thấy kỹ năng phù hợp.</div>` : `<div class="inv-ability-grid">${cardsHtml}</div>`}
        <div class="inv-ult-ref-card">
          <div><b>🔥 Tuyệt Kỹ Cố Định Class [Q]:</b> <span style="color:${cdef.accent}">${escapeHtml(ult.name)}</span></div>
          <div class="inv-ability-desc">${escapeHtml(ult.desc)}</div>
        </div>
      </div>
    `;

    this.bagEl.querySelectorAll<HTMLCanvasElement>("[data-skill-icon]").forEach((cv) => {
      const key = cv.dataset.skillIcon;
      if (!key) return;
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, cv.width, cv.height);
      drawCodixelIcon(ctx, key, 0, 0, cv.width);
    });

    this.bagEl.querySelectorAll<HTMLElement>("[data-ability-id]").forEach((card) => {
      card.addEventListener("click", (ev) => {
        if ((ev.target as HTMLElement).closest("[data-equip-ability]")) return;
        sfx.playUiClick();
        this.selectedAbilityId = card.dataset.abilityId as WeaponSkillId;
        this.hoveredUid = null;
        this.selectedUid = null;
        this.render();
      });
    });

    this.bagEl.querySelectorAll<HTMLButtonElement>("[data-equip-ability]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const raw = btn.dataset.equipAbility ?? "";
        const nextId = raw ? (raw as WeaponSkillId) : null;
        const res = this.game.setEquippedAbilityId(nextId);
        if (!res.ok) {
          sfx.playForgeFail();
          return;
        }
        sfx.playEquipWeapon();
        if (nextId) {
          this.selectedAbilityId = nextId;
          this.game.uiToast(`✦ Đã trang bị kỹ năng [E]: ${WEAPON_SKILLS[nextId]?.name ?? nextId}!`, "good");
        } else {
          this.game.uiToast("↺ Đã chuyển kỹ năng [E] về tự động theo vũ khí đang cầm.", "info");
        }
        this.game.refreshHud();
        this.render();
      });
    });
  }

  private _renderCosmeticsView() {
    const cosmetics = this.game.inv.getCosmeticEntries(this._getCosmeticProgressState());
    const cosmeticItems = this.game.inv.getItemsByDungeonCategory("cosmetics");
    const needle = this.searchQuery.trim() ? foldVi(this.searchQuery.trim()) : "";

    const titles = cosmetics.titles.filter(
      (t) => !needle || foldVi(`${t.label} ${t.requirement}`).includes(needle)
    );
    const auras = cosmetics.auras.filter(
      (a) => !needle || foldVi(`${a.label} ${a.requirement}`).includes(needle)
    );

    const equipCards = cosmeticItems
      .map((entry) => {
        const rCol = RARITY_INFO[entry.def.rarity].color;
        const sel = this.selectedUid === entry.item.uid ? "selected" : "";
        return `
          <div class="inv-cat-card rarity-${entry.def.rarity} ${sel}" data-uid="${entry.item.uid}" data-bag="${entry.equipped ? "0" : "1"}" data-review-uid="${entry.item.uid}" style="border-color:${rCol}">
            <canvas class="px-item-icon" width="44" height="44" data-icon-def="${entry.def.id}" data-icon-enh="${entry.item.enhanceLevel}"></canvas>
            <div class="inv-cat-meta">
              <div class="inv-cat-name" style="color:${rCol}">${escapeHtml(entry.def.name)}</div>
              <div class="inv-cat-badges">
                ${entry.equipped ? `<span class="inv-cat-pill eq">★ ĐANG MẶC</span>` : `<span class="inv-cat-pill">Trong túi</span>`}
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    const titlesHtml = titles
      .map((t) => {
        const selected = this.game.selectedTitle === t.id;
        return `
          <div class="inv-cosmetic-card ${selected ? "active" : ""} ${t.unlocked ? "" : "locked"}">
            <div class="inv-cosmetic-info">
              <div class="inv-cosmetic-name">
                <b>${escapeHtml(t.label)}</b>
                ${selected ? `<span class="inv-active-badge pinned">✓ ĐANG ĐEO</span>` : t.unlocked ? `<span class="inv-cosmetic-ok">✔ Đã mở</span>` : `<span class="inv-req-lv-badge locked">🔒 Khóa</span>`}
              </div>
              <div class="inv-cosmetic-req">${escapeHtml(t.requirement)}</div>
            </div>
            <button type="button" class="px-btn sm ${selected ? "good" : t.unlocked ? "primary" : "disabled"} inv-cosmetic-btn" data-select-title="${t.id}" ${t.unlocked ? "" : "disabled"}>
              ${selected ? "Đang đeo" : t.unlocked ? "Trang bị" : "Chưa mở"}
            </button>
          </div>
        `;
      })
      .join("");

    const aurasHtml = auras
      .map((a) => {
        const selected = this.game.selectedAura === a.id;
        return `
          <div class="inv-cosmetic-card ${selected ? "active" : ""} ${a.unlocked ? "" : "locked"}">
            <div class="inv-cosmetic-info">
              <div class="inv-cosmetic-name">
                <span class="aura-swatch" style="background:${a.color ?? "#1f2438"}"></span>
                <b>${escapeHtml(a.label)}</b>
                ${selected ? `<span class="inv-active-badge pinned">✓ ĐANG BẬT</span>` : a.unlocked ? `<span class="inv-cosmetic-ok">✔ Đã mở</span>` : `<span class="inv-req-lv-badge locked">🔒 Khóa</span>`}
              </div>
              <div class="inv-cosmetic-req">${escapeHtml(a.requirement)}</div>
            </div>
            <button type="button" class="px-btn sm ${selected ? "good" : a.unlocked ? "primary" : "disabled"} inv-cosmetic-btn" data-select-aura="${a.id}" ${a.unlocked ? "" : "disabled"}>
              ${selected ? "Đang bật" : a.unlocked ? "Xem & Bật" : "Chưa mở"}
            </button>
          </div>
        `;
      })
      .join("");

    this.bagEl.classList.add("is-list-mode");
    this.bagEl.innerHTML = `
      <div class="inv-cosmetics-panel">
        ${equipCards ? `<div class="inv-cos-sec-hdr">👑 TRANG PHỤC NGOẠI TRANG</div><div class="inv-quest-cat-grid">${equipCards}</div>` : ""}
        <div class="inv-cos-sec-hdr">🏷 DANH HIỆU ANH HÙNG (${titles.filter((t) => t.unlocked).length}/${titles.length})</div>
        <div class="inv-cosmetic-grid">${titlesHtml}</div>
        <div class="inv-cos-sec-hdr">✨ HÀO QUANG NHÂN VẬT (${auras.filter((a) => a.unlocked).length}/${auras.length})</div>
        <div class="inv-cosmetic-grid">${aurasHtml}</div>
      </div>
    `;

    uiRarityFx.syncContainer(this.bagEl);
    this._bindSlotInteractions(this.bagEl);

    this.bagEl.querySelectorAll<HTMLButtonElement>("[data-select-title]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.selectTitle;
        if (id && this.game.selectCosmeticTitle(id)) {
          sfx.playHiddenUnlock();
          this.render();
        }
      });
    });

    this.bagEl.querySelectorAll<HTMLButtonElement>("[data-select-aura]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.selectAura;
        if (id && this.game.selectCosmeticAura(id)) {
          sfx.playHiddenUnlock();
          this.render();
        }
      });
    });
  }

  private _renderQuestCategoryCards(category: "weapons" | "armors" | "rings") {
    const p = this.game.player;
    const inv = this.game.inv;
    const entries = inv.getItemsByDungeonCategory(category);
    const needle = this.searchQuery.trim() ? foldVi(this.searchQuery.trim()) : "";

    const filtered = entries.filter((entry) => {
      if (this.onlyClassFit && !canClassEquip(entry.def, p.classId)) return false;
      if (this.onlyUpgrades && (entry.equipped || !this._isUpgradeOverEquipped(entry.item))) return false;
      if (needle) {
        const hay = foldVi(`${entry.def.name} ${entry.def.id} ${entry.def.slot ?? ""} ${RARITY_INFO[entry.def.rarity].label}`);
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    if (this.sortMode !== "default") {
      filtered.sort((a, b) => {
        if (a.equipped !== b.equipped) return a.equipped ? -1 : 1;
        if (this.sortMode === "rarity") {
          return RARITY_ORDER[b.def.rarity] - RARITY_ORDER[a.def.rarity] || b.item.enhanceLevel - a.item.enhanceLevel;
        }
        if (this.sortMode === "tier") {
          return getItemTier(b.def) - getItemTier(a.def) || RARITY_ORDER[b.def.rarity] - RARITY_ORDER[a.def.rarity];
        }
        if (this.sortMode === "power") {
          return inv.computeEquipScore(b.item) - inv.computeEquipScore(a.item);
        }
        return getEffectiveItemSellValue(b.item, false) - getEffectiveItemSellValue(a.item, false);
      });
    }

    this.bagEl.classList.add("is-list-mode");
    if (filtered.length === 0) {
      this.bagEl.innerHTML = `<div class="inv-empty-filter">Chưa có vật phẩm nào trong mục ${DUNGEON_QUEST_CATEGORY_LABELS[category]}.</div>`;
      return;
    }

    const cardsHtml = filtered
      .map((entry) => {
        const { item, def, equipped, requiredLevel } = entry;
        const col = RARITY_INFO[def.rarity].color;
        const tInfo = getTierBadge(def);
        const sel = this.selectedUid === item.uid ? "selected" : "";
        const pickedForSell = !equipped && this.quickSellMode && this.selectedSellUids.has(item.uid);
        const sellClass = pickedForSell ? "sell-picked" : "";
        const levelLocked = p.level < requiredLevel;
        const classMismatch = !canClassEquip(def, p.classId);
        const isUpgrade = !equipped && !levelLocked && !classMismatch && this._isUpgradeOverEquipped(item);
        const slotLbl = def.slot ? SLOT_LABELS[def.slot] : "";
        const equipStatusBadge = equipped
          ? `<span class="inv-cat-pill eq">★ ĐANG MẶC</span>`
          : levelLocked
            ? `<span class="inv-req-lv-badge locked" title="Yêu cầu Cấp ${requiredLevel} — vẫn có thể Giao Dịch!">🔒 Cần LV.${requiredLevel}</span>`
            : classMismatch
              ? `<span class="inv-cat-pill mismatch">✕ Khác Class</span>`
              : isUpgrade
                ? `<span class="inv-cat-pill up">▲ Mạnh hơn</span>`
                : requiredLevel > 1
                  ? `<span class="inv-cat-pill lv">LV.${requiredLevel}</span>`
                  : "";
        return `
          <div class="inv-cat-card rarity-${def.rarity} ${sel} ${sellClass} ${levelLocked ? "is-lv-locked" : ""}" data-uid="${item.uid}" data-bag="${equipped ? "0" : "1"}" data-review-uid="${item.uid}" style="border-color:${col}">
            <div class="inv-cat-icon-box">
              <canvas class="px-item-icon" width="44" height="44" data-icon-def="${def.id}" data-icon-enh="${item.enhanceLevel}"></canvas>
              ${item.enhanceLevel > 0 ? `<span class="bag-enh">+${item.enhanceLevel}</span>` : ""}
              <span class="bag-tier" style="color:${tInfo.color}">${tInfo.badge}</span>
            </div>
            <div class="inv-cat-meta">
              <div class="inv-cat-name" style="color:${col}">${escapeHtml(def.name)}${item.enhanceLevel > 0 ? ` +${item.enhanceLevel}` : ""}</div>
              <div class="inv-cat-badges">
                ${slotLbl ? `<span class="inv-cat-pill">${escapeHtml(slotLbl)}</span>` : ""}
                ${equipStatusBadge}
                ${pickedForSell ? `<span class="inv-cat-pill sell">✓ BÁN</span>` : ""}
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    this.bagEl.innerHTML = `<div class="inv-quest-cat-grid">${cardsHtml}</div>`;
    uiRarityFx.syncContainer(this.bagEl);
    this._bindSlotInteractions(this.bagEl);
  }

  private _renderBagCellsOnly() {
    if (this.filterTab === "abilities") {
      this._renderAbilitiesView();
      return;
    }
    if (this.filterTab === "cosmetics") {
      this._renderCosmeticsView();
      return;
    }
    if (this.filterTab === "weapons" || this.filterTab === "armors" || this.filterTab === "rings") {
      this._renderQuestCategoryCards(this.filterTab);
      return;
    }

    this.bagEl.classList.remove("is-list-mode");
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
        bagHtml += `<div class="bag-cell empty"></div>`;
        continue;
      }
      const def = ITEMS[it.defId];
      if (!def) continue;
      const col = RARITY_INFO[def.rarity].color;
      const tInfo = getTierBadge(def);
      const sel = this.selectedUid === it.uid ? "selected" : "";
      const pickedForSell = this.quickSellMode && this.selectedSellUids.has(it.uid);
      const sellClass = pickedForSell ? "sell-picked" : "";
      const classMismatch =
        def.category === "equipment" &&
        def.requiredClass &&
        def.requiredClass !== "all" &&
        def.requiredClass !== p.classId;
      const reqLv = def.category === "equipment" ? getItemRequiredLevel(def, it) : 1;
      const levelLocked = def.category === "equipment" && p.level < reqLv;
      const isUpgrade = !classMismatch && !levelLocked && this._isUpgradeOverEquipped(it);
      const lockTooltip = levelLocked ? ` · 🔒 Cần LV.${reqLv} (vẫn có thể Giao Dịch!)` : "";
      bagHtml += `
        <div class="bag-cell rarity-${def.rarity} ${sel} ${sellClass} ${levelLocked ? "is-lv-locked" : ""}" data-uid="${it.uid}" data-bag="1" data-review-uid="${it.uid}" style="border-color:${col}" title="${escapeHtml(def.name)}${it.enhanceLevel > 0 ? ` +${it.enhanceLevel}` : ""}${lockTooltip} (Nhấp đúp để mặc/dùng nhanh)">
          <canvas class="px-item-icon" width="44" height="44" data-icon-def="${def.id}" data-icon-enh="${it.enhanceLevel}"></canvas>
          <span class="bag-tier" style="color:${tInfo.color}">${tInfo.badge}</span>
          ${it.qty > 1 ? `<span class="bag-qty">x${it.qty}</span>` : ""}
          ${it.enhanceLevel > 0 ? `<span class="bag-enh">+${it.enhanceLevel}</span>` : ""}
          ${
            pickedForSell
              ? `<span class="bag-sell-check">✓</span>`
              : levelLocked
                ? `<span class="bag-lv-lock" title="🔒 Cần LV.${reqLv} — vẫn có thể Giao Dịch!">🔒${reqLv}</span>`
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
  }

  private _bindSlotInteractions(scope: HTMLElement) {
    const inv = this.game.inv;
    scope.querySelectorAll("[data-uid]").forEach((el) => {
      const uid = (el as HTMLElement).dataset.uid ?? null;
      const isBag = (el as HTMLElement).dataset.bag === "1";
      el.addEventListener("click", () => {
        const found = uid ? inv.findByUid(uid) : null;
        const def = found ? ITEMS[found.item.defId] : undefined;
        if (def && !this.quickSellMode) {
          sfx.playItemInspect(def.rarity);
        } else {
          sfx.playUiClick();
        }
        if (this.quickSellMode && isBag && uid) {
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
        this.selectedUid = uid;
        this.hoveredUid = null;
        this.render();
        if (this._isCompactViewport()) {
          this.detailEl.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
        }
      });
      el.addEventListener("dblclick", () => {
        if (this.quickSellMode || !uid) return;
        const found = inv.findByUid(uid);
        if (!found) return;
        const def = ITEMS[found.item.defId];
        if (!def) return;
        if (found.location === "bag" && def.category === "equipment") {
          const res = inv.equipFromBag(uid, this.game.player.classId, this.game.player.level);
          if (res.ok) {
            this.game.recalcPlayerStats(true);
            if (res.slot) this._playEquipSfx(res.slot);
            this.game.saveGame(false);
            this.game.refreshHud();
            this.game.uiToast(`Đã trang bị ${def.name}!`, "good");
            this.render();
          } else if (res.reason) {
            sfx.playForgeFail();
            this.game.uiToast(`🔒 ${res.reason}`, "warn");
          }
        } else if (found.location === "bag" && def.category === "consumable") {
          if (this.game.useConsumableById(def.id)) {
            this.game.refreshHud();
            this.render();
          }
        }
      });
      el.addEventListener("mouseenter", () => {
        if (this.hoveredUid !== uid) {
          this.hoveredUid = uid;
          const found = uid ? inv.findByUid(uid) : null;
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
    });
  }

  render() {
    const p = this.game.player;
    const inv = this.game.inv;
    const cdef = getClassDef(p.classId);
    const shardsCount = inv.countItem("mat_prism_shard");

    this.heroClassEl.textContent = `LV.${p.level} · ${cdef.vnName}`;
    this._drawPreviewFrame();

    // 1. Derived Hero Stats (compact 4-col grid)
    this.statsEl.innerHTML = `
      <div class="stat-pill"><span>HP</span><b style="color:#4ade80">${Math.ceil(p.hp)}/${p.maxHp}</b></div>
      <div class="stat-pill"><span>ATK</span><b style="color:#fb923c">${p.atk}</b></div>
      <div class="stat-pill"><span>MAG</span><b style="color:#60a5fa">${p.mag ?? 0}</b></div>
      <div class="stat-pill"><span>DEF</span><b style="color:#5ef2ff">${p.def}</b></div>
      <div class="stat-pill"><span>CRIT</span><b style="color:#f472b6">${p.crit}%</b></div>
      <div class="stat-pill"><span>SPD</span><b style="color:#fde047">${p.spd}</b></div>
      <div class="stat-pill"><span>MẢNH</span><b style="color:#c084fc">${shardsCount}</b></div>
      <div class="stat-pill"><span>VÀNG</span><b style="color:#facc15">${inv.gold}G</b></div>
    `;

    // 1a. Compact 2x2 Stat Allocation Panel (STR / VIT / AGI / CRT)
    if (this.allocEl) {
      const alloc = p.allocatedStats ?? { str: 0, vit: 0, agi: 0, crt: 0 };
      const totalAlloc = alloc.str + alloc.vit + alloc.agi + alloc.crt;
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
      this.allocEl.innerHTML = `
        <div class="stat-alloc-hdr">
          <span>TIỀM NĂNG: <b style="color:${p.statPoints > 0 ? "#ffe066" : "#8b94b8"}">${p.statPoints}Đ</b></span>
          ${
            totalAlloc > 0
              ? `<button class="px-btn sm warn respec-btn" id="btn-respec-stats" style="padding:1px 6px;font-size:12px">↺ Tẩy (100G)</button>`
              : ""
          }
        </div>
        <div class="stat-alloc-grid-2x2">${rowsHtml}</div>
      `;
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

    // 2. Equipment Slots around Paper-Doll + 2 Quick Consumables
    const renderEquipTile = (slot: EquipSlot) => {
      const it = inv.equipment[slot];
      if (!it) {
        return `
          <div class="pd-slot empty" title="${SLOT_LABELS[slot]}">
            <span class="pd-slot-tag">${SLOT_LABELS[slot]}</span>
            <span class="pd-slot-empty">—</span>
          </div>
        `;
      }
      const def = ITEMS[it.defId];
      const col = RARITY_INFO[def.rarity].color;
      const sel = this.selectedUid === it.uid ? "selected" : "";
      return `
        <div class="pd-slot rarity-${def.rarity} ${sel}" data-uid="${it.uid}" data-review-uid="${it.uid}" style="border-color:${col}" title="${def.name}">
          <canvas class="px-item-icon" width="44" height="44" data-icon-def="${def.id}" data-icon-enh="${it.enhanceLevel}"></canvas>
          <span class="pd-slot-tag">${SLOT_LABELS[slot]}</span>
          ${it.enhanceLevel > 0 ? `<span class="bag-enh">+${it.enhanceLevel}</span>` : ""}
        </div>
      `;
    };

    if (this.equipLeftEl && this.equipRightEl) {
      this.equipLeftEl.innerHTML = (["helmet", "armor", "weapon"] as EquipSlot[]).map(renderEquipTile).join("");
      this.equipRightEl.innerHTML = (["boots", "accessory"] as EquipSlot[]).map(renderEquipTile).join("");
    } else {
      this.equipEl.innerHTML = EQUIP_SLOTS.map(renderEquipTile).join("");
    }

    if (this.quickConsEl) {
      const quickItems = inv.bag.filter((b) => ITEMS[b.defId]?.category === "consumable").slice(0, 2);
      let qHtml = "";
      for (let i = 0; i < 2; i++) {
        const qIt = quickItems[i];
        if (!qIt) {
          qHtml += `<div class="pd-slot quick-cons empty" title="Tiêu hao nhanh [${i + 1}]"><span class="pd-slot-tag">Dùng [${i + 1}]</span><span class="pd-slot-empty">—</span></div>`;
        } else {
          const qDef = ITEMS[qIt.defId];
          const col = RARITY_INFO[qDef.rarity].color;
          const sel = this.selectedUid === qIt.uid ? "selected" : "";
          qHtml += `
            <div class="pd-slot quick-cons rarity-${qDef.rarity} ${sel}" data-uid="${qIt.uid}" data-bag="1" data-quick-use="${qDef.id}" data-review-uid="${qIt.uid}" style="border-color:${col}" title="${qDef.name}">
              <canvas class="px-item-icon" width="44" height="44" data-icon-def="${qDef.id}" data-icon-enh="0"></canvas>
              <span class="bag-qty">x${qIt.qty}</span>
              <span class="pd-slot-tag">${qDef.name}</span>
            </div>
          `;
        }
      }
      this.quickConsEl.innerHTML = qHtml;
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
      toggleBtn.textContent = this.quickSellMode ? "✕ THOÁT BÁN" : "💰 BÁN NHANH";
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
    const activeUid = this.hoveredUid ?? this.selectedUid;
    if (!activeUid) {
      if (this.filterTab === "abilities" && this.selectedAbilityId && WEAPON_SKILLS[this.selectedAbilityId]) {
        const ws = WEAPON_SKILLS[this.selectedAbilityId]!;
        const p = this.game.player;
        const elMeta = ELEMENT_META[ws.element];
        const overrideId = this.game.getEquippedAbilityId();
        const activeSkill = this.game.inv.getActiveWeaponSkillDef(p.classId);
        const isPinned = overrideId === ws.id;
        const isActive = activeSkill?.id === ws.id;
        const effCd = Math.max(0.5, ws.cooldown * Math.max(0.45, 1 + (p.skillCdPct ?? 0)));
        const stamCost = ws.staminaCost ?? 0;
        this.detailEl.style.borderColor = isActive ? "#ffe066" : ws.accent;
        this.detailEl.innerHTML = `
          <div class="info-hero-card compact">
            <div class="info-icon-frame compact" style="border-color:${ws.accent}">
              <canvas class="px-skill-icon" width="48" height="48" data-detail-skill-icon="${ws.iconKey}"></canvas>
            </div>
            <div class="info-hero-meta">
              <div class="info-title" style="color:${ws.accent}">${escapeHtml(ws.name)}</div>
              <div class="info-sub">
                <span style="color:${elMeta.color}">${elMeta.name}</span>
                <span>· CD ${effCd.toFixed(1)}s</span>
                <span>· ${stamCost > 0 ? `${stamCost} Thể lực` : "0 Thể lực"}</span>
                ${isPinned ? `<span style="color:#facc15">· ★ ĐÃ CHỌN [E]</span>` : isActive ? `<span style="color:#6ee7b7">· ✦ ĐANG DÙNG [E]</span>` : ""}
              </div>
            </div>
          </div>
          <div class="detail-actions pinned-top">
            <button type="button" class="px-btn sm ${isPinned ? "good" : "primary"}" id="inv-act-equip-ability">
              ${isPinned ? "↺ DÙNG THEO VŨ KHÍ" : "⚡ TRANG BỊ KỸ NĂNG [E]"}
            </button>
            ${this._isCompactViewport() ? `<button class="px-btn sm" id="inv-act-back-bag">⬆ DANH SÁCH</button>` : ""}
          </div>
          <div class="info-skill-box" style="border-left-color:${ws.accent};color:${ws.accent}">
            ⚔ <b>[E] ${escapeHtml(ws.name)}</b> — ${escapeHtml(ws.shortDesc)}
            <div class="info-skill-desc">${escapeHtml(ws.detailDesc)}</div>
          </div>
          <div class="info-lore compact">Kỹ năng đã mở khóa có thể gắn cố định cho phím [E] trong Dungeon hoặc chuyển về tự động theo vũ khí đang cầm.</div>
        `;
        const skCv = this.detailEl.querySelector<HTMLCanvasElement>("[data-detail-skill-icon]");
        if (skCv) {
          const sctx = skCv.getContext("2d");
          if (sctx) {
            sctx.imageSmoothingEnabled = false;
            drawCodixelIcon(sctx, ws.iconKey, 0, 0, skCv.width);
          }
        }
        this.detailEl.querySelector("#inv-act-equip-ability")?.addEventListener("click", () => {
          const nextId = isPinned ? null : ws.id;
          const res = this.game.setEquippedAbilityId(nextId);
          if (!res.ok) {
            sfx.playForgeFail();
            return;
          }
          sfx.playEquipWeapon();
          this.game.uiToast(
            nextId
              ? `✦ Đã trang bị kỹ năng [E]: ${ws.name}!`
              : "↺ Đã chuyển kỹ năng [E] về tự động theo vũ khí.",
            nextId ? "good" : "info"
          );
          this.game.refreshHud();
          this.render();
        });
        this.detailEl.querySelector("#inv-act-back-bag")?.addEventListener("click", () => {
          sfx.playUiClick();
          (this.bagTitleEl ?? this.bagEl).scrollIntoView?.({ block: "start", behavior: "smooth" });
        });
        return;
      }

      this.detailEl.style.borderColor = "#444b70";
      this.detailEl.innerHTML = `<div class="detail-empty">Chọn vật phẩm để xem chỉ số, so sánh ▲/▼, Trang bị nhanh hoặc <b>🎁 Thả Cho Đồng Đội Co-op</b>.</div>`;
      return;
    }

    const found = this.game.inv.findByUid(activeUid);
    if (!found) {
      if (this.selectedUid === activeUid) this.selectedUid = null;
      if (this.hoveredUid === activeUid) this.hoveredUid = null;
      this.detailEl.style.borderColor = "#444b70";
      this.detailEl.innerHTML = `<div class="detail-empty">Chọn một vật phẩm để xem chi tiết.</div>`;
      return;
    }

    const { item, location } = found;
    const def = ITEMS[item.defId];
    const rInfo = RARITY_INFO[def.rarity];
    const tInfo = getTierBadge(def);
    this.detailEl.style.borderColor = rInfo.color;

    const classReqText =
      def.requiredClass && def.requiredClass !== "all"
        ? `Yêu cầu: ${getClassDef(def.requiredClass).vnName}`
        : "Mọi Class";
    const classMismatch = Boolean(
      def.requiredClass &&
        def.requiredClass !== "all" &&
        def.requiredClass !== this.game.player.classId
    );
    const reqLevel = def.category === "equipment" ? getItemRequiredLevel(def, item) : 1;
    const levelLocked = def.category === "equipment" && this.game.player.level < reqLevel;
    const equipCheck: { ok: boolean; reason?: string; requiredLevel: number } =
      def.category === "equipment"
        ? canEquipItem(item, this.game.player.classId, this.game.player.level)
        : { ok: true, requiredLevel: 1 };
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
        </div>
        <div class="info-lore">“${def.hiddenHint ?? "Khám phá Lò Rèn Lăng Kính hoặc đánh bại Boss để giải phong ấn cổ vật này."}”</div>
      `;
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
      const rows: [string, number, number | undefined, string][] = [
        ["ATK", st.atk, diff?.atk, ""],
        ["MAG", st.mag, diff?.mag, ""],
        ["DEF", st.def, diff?.def, ""],
        ["MAX HP", st.maxHp, diff?.maxHp, ""],
        ["ASPD", st.aspdPct, diff?.aspdPct, "%"],
        ["CRIT", st.crit, diff?.crit, "%"],
        ["CRIT DMG", st.critDmgPct, diff?.critDmgPct, "%"],
        ["HÚT MÁU", st.lifestealPct, diff?.lifestealPct, "%"],
        ["KHÁNG LỬA", st.fireResPct, diff?.fireResPct, "%"],
        ["SPD", st.spd, diff?.spd, ""],
        ["MOVE SPD", st.moveSpeedPct, diff?.moveSpeedPct, "%"],
        ["ELEM", st.elementBonus, diff?.elementBonus, "%"],
        ["STAM", st.maxStamina, diff?.maxStamina, ""],
        ["PHÁ GIÁP", st.poiseBreakPct, diff?.poiseBreakPct, "%"],
        ["XUYÊN GIÁP", st.armorPenPct, diff?.armorPenPct, "%"],
        ["ST ĐẠN", st.projDmgPct, diff?.projDmgPct, "%"],
        ["TỐC ĐẠN", st.projSpeedPct, diff?.projSpeedPct, "%"],
        ["TẦM BẮN", st.rangePct, diff?.rangePct, "%"],
        ["GIẢM CD [E]", st.skillCdPct, diff?.skillCdPct, "%"],
      ];
      statsHtml = `<div class="detail-stats">${rows
        .filter(([, val, d]) => val !== 0 || (d !== undefined && d !== 0))
        .map(([lbl, val, d, unit]) => {
          const valSign = val >= 0 ? `+${val}` : `${val}`;
          const valCls = val < 0 ? "stat-neg" : "stat-pos";
          let diffBadge = "";
          if (d !== undefined && d !== 0) {
            diffBadge =
              d > 0
                ? `<span class="diff-up">(+${d}${unit} ▲)</span>`
                : `<span class="diff-down">(${d}${unit} ▼)</span>`;
          }
          return `<div class="detail-stat-line"><span class="dsl-val">${lbl}: <b class="${valCls}">${valSign}${unit}</b></span>${diffBadge}</div>`;
        })
        .join("")}</div>`;

      const notes: string[] = [];
      if (levelLocked) {
        notes.push(
          `<div class="info-meta-note is-lock" style="border-left-color:#f43f5e;color:#fda4af">🔒 <b>Yêu cầu Cấp ${reqLevel}</b> (hiện LV.${this.game.player.level}) — vẫn có thể Giao Dịch!</div>`
        );
      }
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
    const equipDisabled = !equipCheck.ok;
    const equipTitle = levelLocked
      ? `Yêu cầu Cấp ${reqLevel} — vẫn có thể Giao Dịch!`
      : classMismatch
        ? equipCheck.reason ?? classReqText
        : "Trang bị vật phẩm này";
    let btns = "";
    if (def.category === "equipment") {
      if (location === "bag") {
        const shards = getDismantleShardYield(item);
        btns += `<button class="px-btn sm ${equipDisabled ? "disabled" : "primary"}" id="inv-act-equip" ${equipDisabled ? "disabled aria-disabled=\"true\"" : ""} title="${escapeHtml(equipTitle)}">${levelLocked ? `🔒 CẦN LV.${reqLevel}` : "⚔ TRANG BỊ"}</button>`;
        if (canShare) {
          btns += `<button class="px-btn sm" id="inv-act-share-coop" style="border-color:#c084fc;color:#e9d5ff" title="Thả xuống đất thành gói quà chống dupe cho đồng đội nhặt [F]">🎁 THẢ CHO ĐỘI</button>`;
        }
        btns += `<button class="px-btn sm good" id="inv-act-dismantle">+${shards} LK</button>`;
        btns += `<button class="px-btn sm warn" id="inv-act-sell">+${sellVal}G</button>`;
      } else {
        btns += `<button class="px-btn sm" id="inv-act-unequip">⬇ THÁO XUỐNG TÚI</button>`;
      }
    } else if (def.category === "consumable") {
      btns += `<button class="px-btn sm good" id="inv-act-use">🧪 DÙNG NGAY</button>`;
      if (canShare) {
        btns += `<button class="px-btn sm" id="inv-act-share-coop" style="border-color:#c084fc;color:#e9d5ff" title="Thả 1 bình ra đất cho đồng đội nhặt [F]">🎁 THẢ 1</button>`;
        const half = Math.floor(item.qty / 2);
        if (half > 1) {
          btns += `<button class="px-btn sm" id="inv-act-share-half" style="border-color:#c084fc;color:#e9d5ff" title="Chia một nửa số lượng cho đồng đội">🎁 THẢ ${half}</button>`;
        }
      }
      btns += `<button class="px-btn sm warn" id="inv-act-sell">BÁN (+${sellVal}G)</button>`;
    } else {
      if (canShare) {
        btns += `<button class="px-btn sm" id="inv-act-share-coop" style="border-color:#c084fc;color:#e9d5ff">🎁 THẢ 1</button>`;
        const half = Math.floor(item.qty / 2);
        if (half > 1) {
          btns += `<button class="px-btn sm" id="inv-act-share-half" style="border-color:#c084fc;color:#e9d5ff">🎁 THẢ ${half}</button>`;
        }
      }
      btns += `<button class="px-btn sm warn" id="inv-act-sell">BÁN 1 (+${sellVal}G)</button>`;
    }
    if (this._isCompactViewport()) {
      btns += `<button class="px-btn sm" id="inv-act-back-bag">⬆ TÚI</button>`;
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
            ${reqLevel > 1 ? `<span class="inv-req-lv-badge ${levelLocked ? "locked" : "ok"}">${levelLocked ? `🔒 Cần LV.${reqLevel}` : `LV.${reqLevel}`}</span>` : ""}
            ${location !== "bag" ? `<span style="color:#facc15">· ★ ĐANG MẶC</span>` : ""}
          </div>
          ${
            def.category === "equipment"
              ? `<div class="info-class-req" style="color:${classMismatch ? "#f43f5e" : "#94a3b8"}">${classReqText}${levelLocked ? ` · <span style="color:#fda4af">Yêu cầu Cấp ${reqLevel} — vẫn có thể Giao Dịch!</span>` : ""}</div>`
              : ""
          }
        </div>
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

    this.detailEl.querySelector("#inv-act-equip")?.addEventListener("click", () => {
      const res = this.game.inv.equipFromBag(item.uid, this.game.player.classId, this.game.player.level);
      if (!res.ok) {
        sfx.playForgeFail();
        this.game.uiToast(res.reason ?? "Không thể trang bị vật phẩm này.", "warn");
        return;
      }
      this.game.recalcPlayerStats(true);
      if (res.slot) this._playEquipSfx(res.slot);
      this.game.saveGame(false);
      this.game.refreshHud();
      this.game.uiToast(`Đã trang bị ${def.name}!`, "good");
      this.render();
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
      }
      this.render();
    });

    this.detailEl.querySelector("#inv-act-unequip")?.addEventListener("click", () => {
      if (location !== "bag" && this.game.inv.unequipSlot(location)) {
        this.game.recalcPlayerStats(true);
        sfx.playUnequip();
        this.game.saveGame(false);
        this.game.refreshHud();
        this.render();
      } else if (location !== "bag") {
        sfx.playForgeFail();
        this.game.uiToast(
          `Túi đồ đã đầy (${this.game.inv.bag.length}/${this.game.inv.bagCapacity})!`,
          "warn"
        );
      }
    });

    this.detailEl.querySelector("#inv-act-dismantle")?.addEventListener("click", () => {
      const res = this.game.inv.dismantleBagItem(item.uid);
      if (res.ok) {
        if (this.selectedUid === item.uid) this.selectedUid = null;
        if (this.hoveredUid === item.uid) this.hoveredUid = null;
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
        this.game.refreshHud();
        this.render();
      }
    });

    this.detailEl.querySelector("#inv-act-sell")?.addEventListener("click", () => {
      const expectedGain = getEffectiveItemSellValue(item, false);
      if (expectedGain <= 0) {
        sfx.playForgeFail();
        this.game.uiToast("Vật phẩm này hiện không có giá bán (0G).", "warn");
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
      sfx.playBuy();
      this.game.saveGame(false);
      this.game.refreshHud();
      this.game.uiToast(`Đã bán ${def.name}, nhận +${expectedGain} G!`, "good");
      this.render();
    });

    this.detailEl.querySelector("#inv-act-back-bag")?.addEventListener("click", () => {
      sfx.playUiClick();
      (this.bagTitleEl ?? this.bagEl).scrollIntoView?.({ block: "start", behavior: "smooth" });
    });
  }
}
