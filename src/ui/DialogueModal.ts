import {
  CLASS_DISPLAY_NAMES,
  ITEMS,
  MERCHANT_STOCK,
  RARITY_INFO,
  canClassEquip,
  createItemInstance,
  getItemTier,
  getTierBadge,
  resolveClassReward,
} from "../data/items";
import { getQuestDef } from "../data/quests";
import type { ItemDef, ItemInstance } from "../data/types";
import { TOWN_NPCS } from "../data/worldConfig";
import { drawCodixelIcon, onCodixelReady } from "../graphics/codixelAtlas";
import { drawPa1NpcPortrait } from "../graphics/npcModels";
import { BACKPACK_UPGRADES, MAX_STASH_SLOTS } from "../systems/inventorySystem";
import { uiRarityFx } from "../vfx/uiRarityFx";
import type { PixTelOpenWorldGame } from "../game";
import { sfx } from "../audio/chiptuneSynth";
import { DEFAULT_HERO_NAME, sanitizePlayerName } from "../utils/playerName";
import { getApiBase, hasBackendApi } from "../config/api";
import type { ItemCatalogOverride } from "../net/mailboxTypes";
import { escapeHtml, renderPixelIcon, type PixelIconName } from "./pixelUiKit";

const OVERRIDES_CACHE_TTL_MS = 15_000;
let itemOverridesCache = new Map<string, ItemCatalogOverride>();
let lastOverridesSyncAt = 0;
let overridesSyncedOnce = false;
let overridesInFlight: Promise<boolean> | null = null;
let overridesSyncSeq = 0;

function publishOverridesGlobal() {
  try {
    (globalThis as { __pixtelItemOverrides?: Map<string, ItemCatalogOverride> }).__pixtelItemOverrides =
      itemOverridesCache;
  } catch {
    // Ignore read-only global environments
  }
}

function overrideSignaturesMatch(
  prev: Map<string, ItemCatalogOverride>,
  next: Map<string, ItemCatalogOverride>
): boolean {
  if (prev.size !== next.size) return false;
  for (const [id, a] of prev) {
    const b = next.get(id);
    if (!b) return false;
    if (
      a.enabled !== b.enabled ||
      a.buyPrice !== b.buyPrice ||
      a.sellPrice !== b.sellPrice ||
      a.tradable !== b.tradable ||
      a.notes !== b.notes
    ) {
      return false;
    }
  }
  return true;
}

export function getItemCatalogOverride(itemId: string): ItemCatalogOverride | undefined {
  return itemOverridesCache.get(itemId);
}

export function getEffectiveBuyPrice(
  def: ItemDef | undefined,
  override = def ? getItemCatalogOverride(def.id) : undefined
): number | null {
  if (!def || override?.enabled === false) return null;
  if (
    override &&
    typeof override.buyPrice === "number" &&
    Number.isFinite(override.buyPrice) &&
    override.buyPrice >= 0
  ) {
    return override.buyPrice;
  }
  if (typeof def.buyPrice === "number" && Number.isFinite(def.buyPrice) && def.buyPrice >= 0) {
    return def.buyPrice;
  }
  return null;
}

export function getEffectiveBaseSellPrice(
  def: ItemDef | undefined,
  override = def ? getItemCatalogOverride(def.id) : undefined
): number {
  if (!def) return 0;
  if (
    override &&
    typeof override.sellPrice === "number" &&
    Number.isFinite(override.sellPrice) &&
    override.sellPrice >= 0
  ) {
    return override.sellPrice;
  }
  return def.sellPrice;
}

export function getEffectiveItemSellValue(item: ItemInstance, fullStack = false): number {
  const def = ITEMS[item.defId];
  if (!def) return 0;
  const baseSell = getEffectiveBaseSellPrice(def);
  if (def.category === "equipment") {
    return baseSell + item.enhanceLevel * 12;
  }
  return baseSell * (fullStack ? item.qty : 1);
}

export async function syncItemCatalogOverrides(force = false): Promise<boolean> {
  if (!hasBackendApi() || typeof fetch !== "function") return false;
  const now = Date.now();
  if (!force && overridesSyncedOnce && now - lastOverridesSyncAt < OVERRIDES_CACHE_TTL_MS) {
    return false;
  }
  if (!force && overridesInFlight) {
    return overridesInFlight;
  }

  const seq = ++overridesSyncSeq;
  const run = (async () => {
    try {
      const base = getApiBase();
      const rawPath = `${base}/api/items/overrides`;
      const url =
        base || typeof window === "undefined" || !window.location?.href
          ? rawPath
          : new URL(rawPath, window.location.href).toString();
      const signal =
        typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(5_000)
          : undefined;
      const response = await fetch(url, {
        method: "GET",
        cache: "no-store",
        ...(signal ? { signal } : {}),
      });
      if (seq !== overridesSyncSeq) return false;
      lastOverridesSyncAt = Date.now();
      overridesSyncedOnce = true;
      if (!response.ok) return false;
      const payload = (await response.json().catch(() => null)) as
        | { overrides?: ItemCatalogOverride[] }
        | ItemCatalogOverride[]
        | null;
      if (seq !== overridesSyncSeq) return false;
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.overrides)
          ? payload.overrides
          : null;
      if (!list) return false;

      const nextMap = new Map<string, ItemCatalogOverride>();
      for (const entry of list) {
        if (entry && typeof entry.itemId === "string" && entry.itemId) {
          nextMap.set(entry.itemId, entry);
        }
      }
      const changed = !overrideSignaturesMatch(itemOverridesCache, nextMap);
      itemOverridesCache = nextMap;
      publishOverridesGlobal();
      return changed;
    } catch {
      if (seq === overridesSyncSeq) {
        lastOverridesSyncAt = Date.now();
        overridesSyncedOnce = true;
      }
      return false;
    } finally {
      if (seq === overridesSyncSeq) {
        overridesInFlight = null;
      }
    }
  })();

  overridesInFlight = run;
  return run;
}

/**
 * RPG NPC Dialogue Modal:
 * - Elder Elian: Accept / Turn-In Main & Bounty quests
 * - Blacksmith Kael: Launch Prism Forge + Mining Bounty quest
 * - Merchant Mira: Buy Potions & Materials + Backpack Upgrades + Sell / Quick-sell items
 */
export class DialogueModalUI {
  private game: PixTelOpenWorldGame;
  private root: HTMLElement;
  private bodyEl: HTMLElement;
  private titleEl: HTMLElement;
  private currentNpcId = "npc_elder";
  private typeTimer = 0;
  private animateGreetingOnce = false;
  private shopSellView = false;

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("modal-dialogue")!;
    this.titleEl = document.getElementById("dialogue-npc-title")!;
    this.bodyEl = document.getElementById("dialogue-body")!;
    this.bodyEl.classList?.add("pixel-scrollbar");

    document.getElementById("btn-close-dialogue")!.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });

    onCodixelReady(() => {
      if (!this.root.classList.contains("hidden")) {
        this.render();
      }
    });
  }

  private _stopTypewriter() {
    if (this.typeTimer) {
      window.clearInterval(this.typeTimer);
      this.typeTimer = 0;
    }
  }

  async syncItemOverrides(force = false): Promise<boolean> {
    return syncItemCatalogOverrides(force);
  }

  show(npcId: string) {
    this._stopTypewriter();
    this.currentNpcId = npcId;
    this.shopSellView = false;
    this.animateGreetingOnce = true;
    this.root.classList.remove("hidden");
    sfx.playNpcVoice(npcId, "a", this.game.player.classId);
    this.render();

    const npc = TOWN_NPCS.find((n) => n.id === npcId);
    if (npc?.kind === "merchant") {
      void this.syncItemOverrides().then((changed) => {
        if (changed && !this.root.classList.contains("hidden") && this.currentNpcId === npcId) {
          this.render();
        }
      });
    }
  }

  hide() {
    this._stopTypewriter();
    this.shopSellView = false;
    this.root.classList.add("hidden");
  }

  private _canFitQuestRewards(items: readonly { defId: string; qty: number }[]): boolean {
    const inv = this.game.inv;
    let bagLen = inv.bag.length;
    const bagStackDefs = new Set(
      inv.bag.filter((b) => ITEMS[b.defId]?.category !== "equipment").map((b) => b.defId)
    );
    let stashLen = inv.stash.length;
    const stashStackDefs = new Set(
      inv.stash.filter((s) => ITEMS[s.defId]?.category !== "equipment").map((s) => s.defId)
    );

    for (const ri of items) {
      const def = ITEMS[ri.defId];
      if (!def || ri.qty <= 0) continue;
      if (def.category !== "equipment") {
        if (bagStackDefs.has(ri.defId)) continue;
        if (bagLen < inv.bagCapacity) {
          bagLen += 1;
          bagStackDefs.add(ri.defId);
          continue;
        }
        if (stashStackDefs.has(ri.defId)) continue;
        if (stashLen < MAX_STASH_SLOTS) {
          stashLen += 1;
          stashStackDefs.add(ri.defId);
          continue;
        }
        return false;
      }
      for (let i = 0; i < ri.qty; i++) {
        if (bagLen < inv.bagCapacity) {
          bagLen += 1;
        } else if (stashLen < MAX_STASH_SLOTS) {
          stashLen += 1;
        } else {
          return false;
        }
      }
    }
    return true;
  }

  private _depositRewardToStash(defId: string, qty: number) {
    const def = ITEMS[defId];
    if (!def || qty <= 0) return;
    if (def.category !== "equipment") {
      const existing = this.game.inv.stash.find((s) => s.defId === defId);
      if (existing) {
        existing.qty += qty;
        return;
      }
    }
    if (this.game.inv.stash.length < MAX_STASH_SLOTS) {
      this.game.inv.stash.push(createItemInstance(defId, qty, 0));
    }
  }

  render() {
    this._stopTypewriter();
    const npc = TOWN_NPCS.find((n) => n.id === this.currentNpcId) ?? TOWN_NPCS[0];
    const npcIcon: PixelIconName =
      npc.kind === "blacksmith" ? "anvil" : npc.kind === "merchant" ? "coin" : "quest";

    this.titleEl.innerHTML = `
      <span class="dlg-header-title">
        ${renderPixelIcon(npcIcon, 16)}
        <span class="dlg-title-name" style="color:${npc.accent}">${escapeHtml(npc.name)}</span>
        <small class="dlg-title-role">— ${escapeHtml(npc.role)}</small>
      </span>
    `;

    const heroName = sanitizePlayerName(
      this.game.player.name || this.game.pendingPlayerName,
      DEFAULT_HERO_NAME
    );
    const shouldType = this.animateGreetingOnce;
    this.animateGreetingOnce = false;

    let html = `
      <div class="npc-dialogue-hero">
        <div class="pixel-slot dlg-portrait-pedestal" style="--tier-color:${npc.accent};--npc-accent:${npc.accent}">
          <canvas class="npc-portrait-cv" id="dialogue-npc-portrait" width="84" height="84"></canvas>
        </div>
        <div class="dlg-speech-wrap">
          <div class="pixel-nameplate dlg-npc-nameplate" style="border-color:${npc.accent};color:${npc.accent}">
            <span>${escapeHtml(npc.name)}</span>
            <span class="dlg-nameplate-role">— ${escapeHtml(npc.role)}</span>
          </div>
          <div class="npc-speech pixel-panel" id="dialogue-speech-box" title="Nhấn để hiện nhanh lời thoại">
            Chào <b style="color:#ffe066">${escapeHtml(heroName)}</b>! "<span id="dialogue-greeting-text">${shouldType ? "" : escapeHtml(npc.greeting)}</span>"
            <span class="dlg-advance-tri" aria-hidden="true">▼</span>
          </div>
        </div>
      </div>
    `;

    // Blacksmith Forge launch button
    if (npc.kind === "blacksmith") {
      html += `
        <div class="npc-action-row">
          <button type="button" class="px-btn primary dlg-forge-cta" data-action="open-forge">
            ${renderPixelIcon("anvil", 14)}
            <span>MỞ MA TRẬN LUYỆN KHÍ (Luyện Trận, Khảm Sắc &amp; Chế Tạo)</span>
          </button>
        </div>
      `;
    }

    // Merchant Mira Shop
    if (npc.kind === "merchant") {
      const bagLen = this.game.inv.bag.length;
      const bagCap = this.game.inv.bagCapacity;
      const isFull = bagLen >= bagCap;
      const isNearFull = !isFull && bagLen >= Math.max(1, bagCap - 4);
      const bagStateCls = isFull ? "is-full" : isNearFull ? "is-near-full" : "";
      const bagWarnBadge = isFull
        ? `<span class="shop-bag-warn-tag">ĐẦY!</span>`
        : isNearFull
          ? `<span class="shop-bag-warn-tag" style="background:#8a5612;border-color:#ffe066">SẮP ĐẦY</span>`
          : "";

      html += `
        <div class="pixel-panel shop-status-strip">
          <div class="shop-status-metrics">
            <div class="shop-stat-pill gold-pill">
              ${renderPixelIcon("coin", 16)}
              <span>VÀNG HIỆN CÓ:</span>
              <b class="shop-gold-val">${this.game.inv.gold} G</b>
            </div>
            <div class="shop-stat-pill bag-pill ${bagStateCls}">
              ${renderPixelIcon("bag", 16)}
              <span>KHO ĐỒ:</span>
              <b class="shop-bag-val">${bagLen}/${bagCap} Ô</b>
              ${bagWarnBadge}
            </div>
          </div>
          <div class="shop-status-actions">
            <button type="button" class="px-btn sm warn" data-action="open-quicksell">
              ${renderPixelIcon("coin", 12)} BÁN NHANH (ĐỒ DƯ)
            </button>
            <button type="button" class="px-btn sm ${this.shopSellView ? "primary" : ""}" data-action="toggle-shop-sell">
              ${renderPixelIcon("bag", 12)} ${this.shopSellView ? "ẨN QUẦY BÁN LẺ" : `BÁN LẺ TẠI QUẦY (${bagLen})`}
            </button>
          </div>
        </div>
      `;

      // Retail Sell View right under status strip when toggled ON
      if (this.shopSellView) {
        html += `<div class="shop-sell-drawer">`;
        html += `<div class="shop-cat-hdr" style="margin-top:0;color:#ff8ea3">${renderPixelIcon("coin", 14)} Quầy Thu Mua — Bán Vật Phẩm Trong Túi Đồ (${bagLen}/${bagCap} Ô)</div>`;
        if (bagLen === 0) {
          html += `<div class="detail-empty">Túi đồ đang trống, chưa có vật phẩm để bán.</div>`;
        } else {
          html += `<div class="shop-grid">`;
          for (const it of this.game.inv.bag) {
            const def = ITEMS[it.defId];
            if (!def) continue;
            const unitSell = getEffectiveItemSellValue(it, false);
            const tier = getItemTier(def);
            const tInfo = getTierBadge(def);
            const rColor = RARITY_INFO[def.rarity].color;
            const enhTxt = it.enhanceLevel > 0 ? ` +${it.enhanceLevel}` : "";
            const qtyTxt = it.qty > 1 ? ` · ×${it.qty}` : "";
            html += `
              <div class="pixel-card shop-item tier-${tier} rarity-${def.rarity}" data-review-uid="${it.uid}" style="border-color:${rColor}">
                <div class="shop-item-top">
                  <div class="item-well tier-${tier} rarity-${def.rarity}">
                    <canvas class="px-item-icon" width="32" height="32" data-icon-def="${def.id}" data-icon-enh="${it.enhanceLevel}"></canvas>
                  </div>
                  <div class="shop-item-info">
                    <div class="shop-item-title-row" style="color:${rColor}">
                      <span class="tier-pill" style="color:${tInfo.color};background:${tInfo.bg}">${tInfo.badge}</span>
                      <span>${escapeHtml(def.name)}${enhTxt}</span>
                    </div>
                    <div class="shop-desc">Giá thu mua: <b style="color:#ffe066">${unitSell}G</b>${qtyTxt}</div>
                  </div>
                </div>
                <div class="shop-item-foot">
                  <div class="shop-meta-pills">
                    <span class="shop-owned-pill">Trong túi: <b>${it.qty}</b></span>
                  </div>
                  <button type="button" class="px-btn sm ${unitSell > 0 ? "warn" : "disabled"} shop-sell-btn" data-sell-uid="${it.uid}">${renderPixelIcon("coin", 12)} Bán 1 · +${unitSell}G</button>
                </div>
              </div>
            `;
          }
          html += `</div>`;
        }
        html += `</div>`;
      }

      // Backpack Expansion Upgrades (40 -> 50 -> 60 -> 70 -> 80 slots)
      html += `<div class="shop-cat-hdr">${renderPixelIcon("bag", 14)} Mở Rộng Balo Hành Trang (Tối đa 80 Ô)</div><div class="backpack-shop-grid">`;
      for (const bp of BACKPACK_UPGRADES) {
        const owned = this.game.inv.backpackTier >= bp.tier;
        const isNext = this.game.inv.backpackTier + 1 === bp.tier;
        const canBuy = isNext && this.game.inv.gold >= bp.price;
        const bpVisualTier = Math.min(5, bp.tier + 1);
        const btn = owned
          ? `<span class="bp-owned-tag">✓ ĐÃ SỞ HỮU</span>`
          : isNext
            ? `<button type="button" class="px-btn sm ${canBuy ? "good is-affordable" : "disabled is-unaffordable"} shop-buy-btn" data-buy-backpack="${bp.tier}">${renderPixelIcon("coin", 12)} Mua · ${bp.price}G</button>`
            : `<span class="bp-lock-tag">${renderPixelIcon("lock", 12)} Cần Balo cấp ${bp.tier - 1}</span>`;
        html += `
          <div class="pixel-card backpack-card ${owned ? "owned" : isNext ? "next" : "locked"}" style="border-color:${owned ? "#44ee88" : bp.color}">
            <div class="item-well tier-${bpVisualTier}" style="--tier-color:${owned ? "#44ee88" : bp.color}">
              <canvas class="bp-icon-cv" data-bp-icon="${bp.iconKey}" width="32" height="32"></canvas>
            </div>
            <div class="bp-info">
              <div class="bp-head-row">
                <span class="tier-pill" style="color:${bp.color};background:#0b0d1b">T${bp.tier}</span>
                <span class="bp-name" style="color:${bp.color}">${escapeHtml(bp.name)}</span>
              </div>
              <div class="bp-desc">${escapeHtml(bp.desc)}</div>
            </div>
            <div class="bp-act">${btn}</div>
          </div>
        `;
      }
      html += `</div>`;

      const isEnabledShopItem = (id: string): boolean => {
        const def = ITEMS[id];
        if (!def) return false;
        const ov = getItemCatalogOverride(id);
        if (ov?.enabled === false) return false;
        return getEffectiveBuyPrice(def, ov) !== null;
      };

      const groups: { title: string; icon: PixelIconName; ids: string[] }[] = [
        {
          title: "Dược Phẩm Tiêu Thụ (Đa Tier)",
          icon: "heart",
          ids: MERCHANT_STOCK.filter((id) => ITEMS[id]?.category === "consumable" && isEnabledShopItem(id)),
        },
        {
          title: "Vũ Khí & Trang Bị",
          icon: "sword",
          ids: MERCHANT_STOCK.filter((id) => ITEMS[id]?.category === "equipment" && isEnabledShopItem(id)),
        },
        {
          title: "Nguyên Liệu Rèn",
          icon: "anvil",
          ids: MERCHANT_STOCK.filter((id) => ITEMS[id]?.category === "material" && isEnabledShopItem(id)),
        },
      ];

      for (const g of groups) {
        if (g.ids.length === 0) continue;
        html += `<div class="shop-cat-hdr">${renderPixelIcon(g.icon, 14)} ${g.title}</div><div class="shop-grid">`;
        for (const id of g.ids) {
          const def = ITEMS[id];
          if (!def) continue;
          const ov = getItemCatalogOverride(id);
          if (ov?.enabled === false) continue;
          const buyPrice = getEffectiveBuyPrice(def, ov);
          if (buyPrice === null) continue;
          const sellPrice = getEffectiveBaseSellPrice(def, ov);
          const owned = this.game.inv.countItem(id);
          const canAfford = this.game.inv.gold >= buyPrice;
          const tier = getItemTier(def);
          const tInfo = getTierBadge(def);
          const rColor = RARITY_INFO[def.rarity].color;
          const usable = def.category !== "equipment" || canClassEquip(def, this.game.player.classId);
          const classBadge =
            def.category === "equipment" && def.requiredClass && def.requiredClass !== "all"
              ? `<span class="shop-class-tag ${usable ? "class-req-ok" : "class-req-bad"}">${usable ? "✓" : "✕"} Hệ: ${escapeHtml(CLASS_DISPLAY_NAMES[def.requiredClass])}</span>`
              : "";
          html += `
            <div class="pixel-card shop-item tier-${tier} rarity-${def.rarity}" data-review-def="${def.id}" style="border-color:${rColor}">
              <div class="shop-item-top">
                <div class="item-well tier-${tier} rarity-${def.rarity}">
                  <canvas class="px-item-icon" width="32" height="32" data-icon-def="${def.id}" data-icon-enh="0"></canvas>
                </div>
                <div class="shop-item-info">
                  <div class="shop-item-title-row" style="color:${rColor}">
                    <span class="tier-pill" style="color:${tInfo.color};background:${tInfo.bg}">${tInfo.badge}</span>
                    <span>${escapeHtml(def.name)}</span>
                  </div>
                  ${classBadge ? `<div>${classBadge}</div>` : ""}
                  <div class="shop-desc">${escapeHtml(def.desc)}</div>
                </div>
              </div>
              <div class="shop-item-foot">
                <div class="shop-meta-pills">
                  <span class="shop-owned-pill">Đang có: <b>${owned}</b></span>
                  <span class="shop-sell-pill">Bán: ${sellPrice}G</span>
                </div>
                <button type="button" class="px-btn shop-buy-btn ${canAfford ? "good is-affordable" : "disabled is-unaffordable"}" data-buy="${def.id}">${renderPixelIcon("coin", 12)} <span>Mua · ${buyPrice}G</span></button>
              </div>
            </div>
          `;
        }
        html += `</div>`;
      }
    }

    // Quests offered by this NPC (Guild Commission / Quest Board Cards)
    const quests = this.game.quests.getQuestsForNpc(npc.id);
    if (quests.length > 0) {
      html += `<div class="section-hdr">${renderPixelIcon("quest", 14)} BẢNG ỦY THÁC NHIỆM VỤ — ${escapeHtml(npc.name.toUpperCase())}</div>`;
      for (const { def, state } of quests) {
        const allRewards = [
          ...(def.rewards.items ?? []),
          ...(def.rewards.classRewards ?? []).map((key) => ({
            defId: resolveClassReward(this.game.player.classId, key),
            qty: 1,
          })),
        ];
        const rewardItems = allRewards
          .map((ri) => {
            const rDef = ITEMS[ri.defId];
            const tier = getItemTier(rDef);
            const tInfo = getTierBadge(rDef);
            const rColor = rDef ? RARITY_INFO[rDef.rarity].color : "#44ee88";
            return `<span class="reward-item-pill tier-${tier}" data-review-def="${escapeHtml(ri.defId)}" style="--tier-color:${rColor}"><span class="reward-tier-tag" style="color:${tInfo.color}">${escapeHtml(tInfo.badge)}</span><span>${escapeHtml(rDef?.name ?? ri.defId)}</span><b>×${ri.qty}</b></span>`;
          })
          .join("");

        const speech =
          state === "completable"
            ? def.dialogueComplete
            : state === "active"
              ? def.dialogueActive
              : def.dialogueStart;

        const qCat = def.category ?? (def.isMain ? "main" : "bounty");
        const qTagClass = qCat === "main" ? "main" : qCat === "side" ? "side-chain" : "side";
        const qTagLabel = qCat === "main" ? "CHÍNH TUYẾN" : qCat === "side" ? "NHIỆM VỤ PHỤ" : "TRUY NÃ";
        const metaHint = [
          def.chainName,
          def.recommendedLevel ? `LV.${def.recommendedLevel}` : "",
        ]
          .filter(Boolean)
          .join(" · ");

        const sealCls =
          state === "completable"
            ? "seal-completable"
            : state === "available"
              ? "seal-available"
              : "seal-active";
        const sealGlyph = state === "completable" ? "★" : state === "available" ? "!" : "⏳";

        const btnHtml =
          state === "completable"
            ? `<button type="button" class="px-btn good dlg-quest-btn" data-turnin="${def.id}">★ TRẢ NHIỆM VỤ &amp; NHẬN THƯỞNG</button>`
            : state === "available"
              ? `<button type="button" class="px-btn primary dlg-quest-btn" data-accept="${def.id}">! NHẬN NHIỆM VỤ</button>`
              : `<span class="badge-active">⏳ ĐANG THỰC HIỆN</span>`;

        html += `
          <div class="pixel-card quest-card dlg-quest-card state-${state} qcat-${qCat}">
            ${metaHint ? `<div class="quest-chain-hint">${escapeHtml(metaHint)}</div>` : ""}
            <div class="quest-card-top">
              <div class="dlg-quest-head">
                <span class="dlg-quest-seal ${sealCls}" aria-hidden="true">${sealGlyph}</span>
                <div class="j-quest-title-wrap">
                  <span class="quest-tag ${qTagClass}">${qTagLabel}</span>
                  <b class="j-quest-title">${escapeHtml(def.title)}</b>
                </div>
              </div>
              ${btnHtml}
            </div>
            <div class="quest-speech">"${escapeHtml(speech)}"</div>
            <div class="j-rewards-row">
              <span class="j-rewards-lbl">Thưởng:</span>
              <span class="j-reward-badge reward-gold">${renderPixelIcon("coin", 12)} <b>${def.rewards.gold} G</b></span>
              <span class="j-reward-badge reward-xp">${renderPixelIcon("spark", 12)} <b>${def.rewards.xp} XP</b></span>
              ${rewardItems}
            </div>
          </div>
        `;
      }
    } else if (npc.kind === "elder") {
      html += `<div class="pixel-card quest-done-note">${renderPixelIcon("trophy", 14)} Tất cả nhiệm vụ cốt truyện đã hoàn tất! Bạn đã trở thành Huyền Thoại của PIXTEL!</div>`;
    }

    this.bodyEl.innerHTML = html;

    const portraitCv = this.bodyEl.querySelector<HTMLCanvasElement>("#dialogue-npc-portrait");
    const portraitCtx = portraitCv?.getContext("2d");
    if (portraitCv && portraitCtx) {
      drawPa1NpcPortrait(portraitCtx, npc.kind, portraitCv.width, this.game.time, npc.accent);
    }

    if (shouldType) {
      const greetEl = this.bodyEl.querySelector<HTMLElement>("#dialogue-greeting-text");
      const speechBox = this.bodyEl.querySelector<HTMLElement>("#dialogue-speech-box");
      if (greetEl) {
        const full = npc.greeting;
        let idx = 0;
        const finishNow = () => {
          this._stopTypewriter();
          greetEl.textContent = full;
        };
        speechBox?.addEventListener("click", finishNow, { once: true });
        this.typeTimer = window.setInterval(() => {
          if (this.root.classList.contains("hidden")) {
            this._stopTypewriter();
            return;
          }
          idx = Math.min(full.length, idx + 2);
          greetEl.textContent = full.slice(0, idx);
          const ch = full[idx - 1] ?? "a";
          sfx.playNpcVoice(npc.id, ch, this.game.player.classId);
          if (idx >= full.length) {
            this._stopTypewriter();
          }
        }, 28);
      }
    }

    // Paint codixel icons & attach live pixelfx high-rarity slot auras
    uiRarityFx.syncContainer(this.bodyEl);
    this.bodyEl.querySelectorAll<HTMLCanvasElement>("[data-bp-icon]").forEach((cv) => {
      const ctx = cv.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, cv.width, cv.height);
        drawCodixelIcon(ctx, cv.dataset.bpIcon, 0, 0, cv.width);
      }
    });

    // Bind dynamic buttons
    this.bodyEl.querySelectorAll("[data-buy-backpack]").forEach((el) => {
      el.addEventListener("click", () => {
        const res = this.game.inv.buyNextBackpackUpgrade();
        if (!res.ok) {
          sfx.playForgeFail();
          this.game.uiToast(res.reason ?? "Không thể mua Balo!", "warn");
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
    });

    this.bodyEl.querySelectorAll("[data-action='open-forge']").forEach((el) => {
      el.addEventListener("click", () => {
        sfx.playUiClick();
        this.game.setModal("forge");
      });
    });

    this.bodyEl.querySelectorAll("[data-buy]").forEach((el) => {
      el.addEventListener("click", () => {
        const defId = (el as HTMLElement).dataset.buy!;
        const def = ITEMS[defId];
        const ov = getItemCatalogOverride(defId);
        if (!def || ov?.enabled === false) {
          sfx.playForgeFail();
          this.game.uiToast("Vật phẩm này hiện tạm ngừng bán.", "warn");
          return;
        }
        const buyPrice = getEffectiveBuyPrice(def, ov);
        if (buyPrice === null) return;
        if (this.game.inv.gold < buyPrice) {
          sfx.playForgeFail();
          this.game.uiToast("Không đủ Vàng!", "warn");
          return;
        }
        if (!this.game.inv.addItem(defId, 1, 0)) {
          sfx.playForgeFail();
          this.game.uiToast(
            `Túi đồ đã đầy (${this.game.inv.bag.length}/${this.game.inv.bagCapacity})! Hãy mua Balo lớn hơn hoặc cất vào Rương Cá Nhân!`,
            "warn"
          );
          return;
        }
        this.game.inv.gold -= buyPrice;
        sfx.playBuy();
        this.game.saveGame(false);
        this.game.uiToast(`Đã mua ${def.name}!`, "good");
        this.game.refreshHud();
        this.render();
      });
    });

    this.bodyEl.querySelectorAll("[data-action='open-quicksell']").forEach((el) => {
      el.addEventListener("click", () => {
        sfx.playUiClick();
        this.game.setModal("inventory", { quickSell: true });
      });
    });

    this.bodyEl.querySelectorAll("[data-action='toggle-shop-sell']").forEach((el) => {
      el.addEventListener("click", () => {
        sfx.playUiClick();
        this.shopSellView = !this.shopSellView;
        this.render();
      });
    });

    this.bodyEl.querySelectorAll("[data-sell-uid]").forEach((el) => {
      el.addEventListener("click", () => {
        const uid = (el as HTMLElement).dataset.sellUid;
        if (!uid) return;
        const found = this.game.inv.findByUid(uid);
        if (!found || found.location !== "bag") return;
        const item = found.item;
        const def = ITEMS[item.defId];
        if (!def) return;
        const unitSell = getEffectiveItemSellValue(item, false);
        if (unitSell <= 0) {
          sfx.playForgeFail();
          this.game.uiToast("Vật phẩm này hiện không có giá bán (0G).", "warn");
          return;
        }
        const baseGained = this.game.inv.sellBagItem(uid);
        if (baseGained > 0) {
          if (baseGained !== unitSell) {
            this.game.inv.gold = Math.max(0, this.game.inv.gold + (unitSell - baseGained));
          }
        } else {
          const idx = this.game.inv.bag.findIndex((b) => b.uid === uid);
          if (idx < 0) return;
          this.game.inv.gold += unitSell;
          if (this.game.inv.bag[idx].qty > 1) {
            this.game.inv.bag[idx].qty -= 1;
          } else {
            this.game.inv.bag.splice(idx, 1);
          }
        }
        sfx.playBuy();
        this.game.saveGame(false);
        this.game.refreshHud();
        this.game.uiToast(`Đã bán ${def.name}, nhận +${unitSell} G!`, "good");
        this.render();
      });
    });

    this.bodyEl.querySelectorAll("[data-accept]").forEach((el) => {
      el.addEventListener("click", () => {
        const qid = (el as HTMLElement).dataset.accept!;
        if (this.game.quests.acceptQuest(qid)) {
          sfx.playQuestComplete();
          this.game.uiToast("Đã nhận nhiệm vụ mới! Xem tiến độ ở góc phải hoặc nhấn [J].", "good");
          this.game.saveGame(false);
          this.game.refreshHud();
          this.render();
        }
      });
    });

    this.bodyEl.querySelectorAll("[data-turnin]").forEach((el) => {
      el.addEventListener("click", () => {
        const qid = (el as HTMLElement).dataset.turnin!;
        const qDef = getQuestDef(qid);
        if (!qDef || this.game.quests.getState(qid) !== "completable") return;

        const plannedRewardItems: { defId: string; qty: number }[] = [
          ...(qDef.rewards.items ?? []).map((ri) => ({ ...ri })),
          ...(qDef.rewards.classRewards ?? []).map((key) => ({
            defId: resolveClassReward(this.game.player.classId, key),
            qty: 1,
          })),
        ];

        if (!this._canFitQuestRewards(plannedRewardItems)) {
          sfx.playForgeFail();
          this.game.uiToast(
            `Túi đồ (${this.game.inv.bag.length}/${this.game.inv.bagCapacity}) và Rương Cá Nhân (${this.game.inv.stash.length}/${MAX_STASH_SLOTS}) đều đã đầy! Hãy dọn ít nhất 1 ô trống trước khi trả nhiệm vụ.`,
            "warn"
          );
          return;
        }

        const reward = this.game.quests.turnInQuest(qid, this.game.player.classId);
        if (!reward) return;
        this.game.inv.gold += reward.gold;
        let movedToStash = false;
        for (const ri of reward.items) {
          const def = ITEMS[ri.defId];
          if (!def || ri.qty <= 0) continue;
          if (def.category === "equipment") {
            for (let i = 0; i < ri.qty; i++) {
              if (!this.game.inv.addItem(ri.defId, 1, 0)) {
                this._depositRewardToStash(ri.defId, 1);
                movedToStash = true;
              }
            }
          } else {
            if (!this.game.inv.addItem(ri.defId, ri.qty, 0)) {
              this._depositRewardToStash(ri.defId, ri.qty);
              movedToStash = true;
            }
          }
        }
        this.game.gainXp(reward.xp);
        sfx.playLevelUp();
        this.game.uiToast(`Hoàn thành "${reward.quest.title}"! +${reward.gold}G, +${reward.xp} XP!`, "epic");
        if (movedToStash) {
          this.game.uiToast("📦 Túi đồ đầy — phần thưởng nhiệm vụ đã được chuyển vào Rương Cá Nhân!", "warn");
        }
        const nextMainQuest = this.game.quests.acceptNextMainQuest(reward.quest.id);
        if (nextMainQuest) {
          this.game.uiToast(`Nhiệm vụ tiếp theo: ${nextMainQuest.title}. La bàn góc phải đang dẫn đường!`, "good");
        }
        this.game.saveGame(false);
        this.game.refreshHud();
        this.render();
      });
    });
  }
}
