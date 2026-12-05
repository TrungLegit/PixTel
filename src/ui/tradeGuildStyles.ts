import { STARTER_WEAPON_BY_CLASS } from "../data/equipments";
import { ELEMENT_META } from "../data/elements";
import { ENEMIES } from "../data/enemies";
import {
  CONSUMABLE_GROUP_LABELS,
  ITEMS,
  RARITY_INFO,
  SLOT_LABELS,
  getDismantleShardYield,
  getItemEffectiveStats,
  getTierBadge,
} from "../data/items";
import { ALL_SET_BONUSES } from "../data/sets";
import type { ItemDef, ItemInstance } from "../data/types";
import { getWeaponSkillForItem } from "../data/weaponSkills";

export const TRADE_GUILD_STYLE_ID = "pixtel-trade-guild-styles";

export const TRADE_GUILD_CSS = `
/* =========================================================================
   PIXTEL Phase 3 — 16-Bit Pixel Trade & Guild Modals
   Crisp stepped pixel borders, #0e1320 slate, zero blur shadows, mobile-ready
   ========================================================================= */

.ptg-backdrop {
  position: fixed;
  inset: 0;
  z-index: 55;
  background: rgba(6, 8, 16, 0.84);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
}

.ptg-backdrop.hidden {
  display: none !important;
}

.ptg-modal-box {
  width: min(1120px, 96vw);
  max-height: 92vh;
  background: #0e1320;
  color: #edf2ff;
  border: 2px solid #8fa2d6;
  box-shadow:
    inset 0 0 0 2px #07060d,
    0 0 0 2px #07060d,
    4px 4px 0 0 #05040a;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  font-family: var(--font-ui, "Be Vietnam Pro", system-ui, sans-serif);
  font-size: var(--fs-base, 14px);
  line-height: 1.4;
}

.ptg-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  border-bottom: 2px solid #2e3858;
  padding-bottom: 8px;
}

.ptg-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ptg-title {
  font-size: 18px;
  font-weight: 700;
  color: #ffe066;
  letter-spacing: 0.4px;
}

.ptg-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  font-size: 12px;
  font-weight: 700;
  border: 2px solid #4a5275;
  background: #171e33;
  color: #cbd5e1;
}

.ptg-chip.gold {
  border-color: #facc15;
  color: #ffe066;
  background: #2b230d;
}

.ptg-chip.cyan {
  border-color: #4be8ff;
  color: #9bf3ff;
  background: #0e2838;
}

.ptg-chip.good {
  border-color: #44ee88;
  color: #86efac;
  background: #102b1d;
}

.ptg-chip.warn {
  border-color: #fb923c;
  color: #fed7aa;
  background: #2f1a0d;
}

.ptg-chip.danger {
  border-color: #ff3b5c;
  color: #fecdd3;
  background: #33101b;
}

.ptg-chip.purple {
  border-color: #c084fc;
  color: #e9d5ff;
  background: #26143b;
}

.ptg-scroll {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
  min-height: 0;
}

.ptg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 6px 12px;
  font-family: inherit;
  font-size: 14px;
  font-weight: 700;
  color: #edf2ff;
  background: #232a44;
  border: 2px solid #8fa2d6;
  box-shadow: inset -2px -2px 0 0 #121728, 2px 2px 0 0 #05040a;
  cursor: pointer;
  letter-spacing: 0.2px;
}

.ptg-btn:hover:not(:disabled) {
  background: #303a5e;
  border-color: #ffffff;
}

.ptg-btn:active:not(:disabled) {
  transform: translate(1px, 1px);
  box-shadow: inset 2px 2px 0 0 #121728;
}

.ptg-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  border-color: #47506d;
  background: #191d2b;
  color: #8b95b3;
}

.ptg-btn.primary {
  background: #165e82;
  border-color: #4be8ff;
  color: #ffffff;
}

.ptg-btn.primary:hover:not(:disabled) {
  background: #1e7aa8;
}

.ptg-btn.good {
  background: #1a6d43;
  border-color: #44ee88;
  color: #ffffff;
}

.ptg-btn.good:hover:not(:disabled) {
  background: #228a55;
}

.ptg-btn.gold {
  background: #6c5112;
  border-color: #ffe066;
  color: #fff8d6;
}

.ptg-btn.gold:hover:not(:disabled) {
  background: #8a6718;
}

.ptg-btn.warn {
  background: #7c2235;
  border-color: #ff3b5c;
  color: #ffffff;
}

.ptg-btn.warn:hover:not(:disabled) {
  background: #9e2c44;
}

.ptg-btn.active {
  background: #283663;
  border-color: #ffe066;
  color: #ffe066;
}

.ptg-btn.sm {
  min-height: 40px;
  padding: 5px 10px;
  font-size: 12px;
}

.ptg-input,
.ptg-select,
.ptg-textarea {
  min-height: 40px;
  background: #0a0e19;
  color: #edf2ff;
  border: 2px solid #4a5275;
  padding: 6px 10px;
  font-family: inherit;
  font-size: 14px;
  outline: none;
}

.ptg-input:focus,
.ptg-select:focus,
.ptg-textarea:focus {
  border-color: #4be8ff;
}

.ptg-textarea {
  min-height: 64px;
  resize: vertical;
}

.ptg-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border: 2px solid #4a5275;
  background: #151c2f;
  font-size: 14px;
  font-weight: 700;
}

.ptg-banner.error {
  border-color: #ff3b5c;
  background: #2d111a;
  color: #ffd5dc;
}

.ptg-banner.warn {
  border-color: #fb923c;
  background: #2d1b0d;
  color: #ffe2c4;
}

.ptg-banner.good {
  border-color: #44ee88;
  background: #102a1d;
  color: #c8ffde;
}

.ptg-banner.info {
  border-color: #4be8ff;
  background: #102536;
  color: #ccf7ff;
}

.ptg-revision-flash {
  border-color: #ffe066 !important;
  box-shadow: inset 0 0 0 2px #f59e0b;
}

.ptg-panel {
  background: #141a2b;
  border: 2px solid #394468;
  box-shadow: inset 0 0 0 1px #080b14;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ptg-panel-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding-bottom: 6px;
  border-bottom: 1px solid #2c3654;
  font-weight: 700;
  color: #4be8ff;
}

/* Trade Layout */
.ptg-trade-panes {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
}

.ptg-trade-bottom {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  gap: 10px;
}

.ptg-slot-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
  gap: 6px;
}

.ptg-item-slot {
  position: relative;
  min-height: 64px;
  padding: 4px;
  background: #101626;
  border: 2px solid #4a5275;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 2px;
  cursor: pointer;
  color: #edf2ff;
  font-family: inherit;
  font-size: 12px;
  text-align: center;
}

.ptg-item-slot:hover {
  background: #1b243d;
  border-color: #ffffff;
}

.ptg-item-slot.selected {
  box-shadow: inset 0 0 0 2px #ffe066;
}

.ptg-item-slot.is-untradable {
  opacity: 0.56;
  background: #18141d;
  border-style: dashed;
}

.ptg-item-slot.empty {
  cursor: default;
  opacity: 0.35;
  border-style: dashed;
}

.ptg-item-slot .px-item-icon {
  width: 32px;
  height: 32px;
  image-rendering: pixelated;
  flex-shrink: 0;
}

.ptg-slot-name {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 700;
}

.ptg-slot-badges {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2px;
  font-size: 12px;
  font-weight: 700;
}

.ptg-slot-tag {
  display: inline-block;
  padding: 1px 4px;
  font-size: 12px;
  font-weight: 700;
  border: 1px solid #090b14;
  background: #1e2438;
  color: #f8fafc;
}

.ptg-slot-tag.bound {
  background: #44192a;
  border-color: #f43f5e;
  color: #fecdd3;
}

.ptg-slot-remove {
  position: absolute;
  top: 2px;
  right: 2px;
  min-width: 22px;
  min-height: 22px;
  padding: 0 4px;
  border: 1px solid #ff3b5c;
  background: #4c1421;
  color: #ffffff;
  font-weight: 700;
  font-size: 12px;
  cursor: pointer;
}

.ptg-rarity-common { border-color: #cbd5e1; }
.ptg-rarity-uncommon { border-color: #4ade80; }
.ptg-rarity-rare { border-color: #60a5fa; }
.ptg-rarity-epic { border-color: #c084fc; }
.ptg-rarity-cursed { border-color: #f43f5e; }
.ptg-rarity-legendary { border-color: #facc15; }

.ptg-gold-row,
.ptg-action-row,
.ptg-filter-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ptg-qty-picker {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 8px;
  background: #10192b;
  border: 2px solid #4be8ff;
}

/* Inspector */
.ptg-inspector {
  background: #101524;
  border: 2px solid #4a5275;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ptg-inspector-title {
  font-size: 14px;
  font-weight: 700;
}

.ptg-stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 10px;
  font-size: 12px;
}

.ptg-stat-line {
  display: flex;
  justify-content: space-between;
  border-bottom: 1px dashed #29324d;
  padding-bottom: 2px;
}

.ptg-note-box {
  padding: 5px 8px;
  background: #171f35;
  border-left: 3px solid #ffe066;
  font-size: 12px;
}

/* Incoming Trade Invite Toast */
.ptg-invite-toast {
  position: fixed;
  top: 14px;
  right: 14px;
  z-index: 68;
  width: min(360px, 92vw);
  background: #0e1320;
  color: #edf2ff;
  border: 2px solid #ffe066;
  box-shadow:
    inset 0 0 0 2px #07060d,
    4px 4px 0 0 #05040a;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ptg-invite-toast.hidden {
  display: none !important;
}

/* Guild Layout */
.ptg-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  border-bottom: 2px solid #2e3858;
  padding-bottom: 8px;
}

.ptg-guild-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
}

.ptg-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ptg-row-card {
  background: #101626;
  border: 2px solid #354063;
  padding: 8px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.ptg-progress-track {
  width: 100%;
  height: 12px;
  background: #090c14;
  border: 2px solid #394468;
  overflow: hidden;
}

.ptg-progress-fill {
  height: 100%;
  background: #44ee88;
}

.ptg-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.ptg-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ptg-field label {
  font-size: 12px;
  font-weight: 700;
  color: #aab4cf;
}

.ptg-muted {
  color: #9ba6c4;
  font-size: 12px;
}

@media (max-width: 960px), (max-height: 540px) {
  .ptg-modal-box {
    width: 98vw;
    max-height: 95vh;
    padding: 8px 10px;
  }

  .ptg-trade-panes,
  .ptg-trade-bottom,
  .ptg-guild-split,
  .ptg-form-grid {
    grid-template-columns: 1fr;
  }

  .ptg-tabs {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 6px;
  }

  .ptg-tabs .ptg-btn {
    flex: 0 0 auto;
  }
}
`;

export function ensureTradeGuildStyles(doc: Document | undefined = typeof document !== "undefined" ? document : undefined): HTMLStyleElement | null {
  if (!doc) return null;
  const existing = typeof doc.getElementById === "function" ? doc.getElementById(TRADE_GUILD_STYLE_ID) : null;
  if (existing) return existing as HTMLStyleElement;
  if (typeof doc.createElement !== "function") return null;

  const styleEl = doc.createElement("style") as HTMLStyleElement;
  styleEl.id = TRADE_GUILD_STYLE_ID;
  if (typeof styleEl.setAttribute === "function") {
    styleEl.setAttribute("id", TRADE_GUILD_STYLE_ID);
  }
  styleEl.textContent = TRADE_GUILD_CSS;

  const targetParent = doc.head ?? doc.documentElement ?? doc.body;
  if (targetParent && typeof targetParent.appendChild === "function") {
    targetParent.appendChild(styleEl);
  }
  return styleEl;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatGold(amount: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  return `${safe.toLocaleString("en-US")} Vàng`;
}

export interface ItemTradabilityInfo {
  tradable: boolean;
  badgeLabel: string;
  reason?: string;
}

export function getItemTradabilityInfo(
  item: ItemInstance,
  override?: { tradable?: boolean; untradableReason?: string }
): ItemTradabilityInfo {
  if (override && override.tradable === false) {
    return {
      tradable: false,
      badgeLabel: "Khóa",
      reason: override.untradableReason ?? "Vật phẩm không thể giao dịch.",
    };
  }
  if (override && override.tradable === true) {
    return { tradable: true, badgeLabel: "Giao dịch" };
  }

  const def: ItemDef | undefined = ITEMS[item.defId];
  if (!def) {
    return { tradable: false, badgeLabel: "Không rõ", reason: "Vật phẩm không tồn tại trong dữ liệu." };
  }
  if (def.dropOnly) {
    return {
      tradable: false,
      badgeLabel: "Độc Lạ",
      reason: "Trang bị Độc Lạ (dropOnly) chỉ rơi từ Quái/Boss — không thể giao dịch hoặc cất kho bang.",
    };
  }
  if (def.isHidden) {
    return {
      tradable: false,
      badgeLabel: "Ẩn",
      reason: "Cổ vật Ẩn gắn liền với tiến trình mở khóa cá nhân — không thể giao dịch.",
    };
  }
  if (def.seasonalBannerId) {
    return {
      tradable: false,
      badgeLabel: "Theo Mùa",
      reason: "Trang bị Độc Quyền Theo Mùa không thể giao dịch.",
    };
  }
  if (def.gachaKeyBiome) {
    return {
      tradable: false,
      badgeLabel: "Chìa Khóa",
      reason: "Chìa Khóa Gacha Mùa bị khóa tài khoản — không thể giao dịch.",
    };
  }
  const starterIds = Object.values(STARTER_WEAPON_BY_CLASS);
  if (starterIds.includes(def.id) && item.enhanceLevel === 0 && !item.infusedElement) {
    return {
      tradable: false,
      badgeLabel: "Khởi Đầu",
      reason: "Vũ khí Khởi Đầu (+0 chưa khảm) không thể giao dịch.",
    };
  }
  return { tradable: true, badgeLabel: "Giao dịch" };
}

export interface DomChildSpec {
  tag?: string;
  className?: string;
  text?: string;
  attrs?: Record<string, string>;
  dataset?: Record<string, string>;
}

export function createDomNode<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  opts?: {
    id?: string;
    className?: string;
    text?: string;
    attrs?: Record<string, string>;
    dataset?: Record<string, string>;
    children?: (Node | string | null | undefined)[];
  }
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (opts?.id) {
    node.id = opts.id;
    node.setAttribute?.("id", opts.id);
  }
  if (opts?.className) {
    node.className = opts.className;
    node.setAttribute?.("class", opts.className);
  }
  if (opts?.text !== undefined) {
    node.textContent = opts.text;
  }
  if (opts?.attrs) {
    for (const [k, v] of Object.entries(opts.attrs)) {
      node.setAttribute?.(k, v);
      if (k === "type" && "type" in node) {
        (node as unknown as { type: string }).type = v;
      }
      if (k === "value" && "value" in node) {
        (node as unknown as { value: string }).value = v;
      }
      if (k === "placeholder" && "placeholder" in node) {
        (node as unknown as { placeholder: string }).placeholder = v;
      }
      if (k === "disabled") {
        (node as unknown as { disabled: boolean }).disabled = true;
      }
    }
  }
  if (opts?.dataset) {
    for (const [k, v] of Object.entries(opts.dataset)) {
      if (node.dataset) {
        node.dataset[k] = v;
      }
      const attrName = `data-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
      node.setAttribute?.(attrName, v);
    }
  }
  if (opts?.children) {
    for (const child of opts.children) {
      if (child == null) continue;
      if (typeof child === "string") {
        node.appendChild(doc.createTextNode(child));
      } else {
        node.appendChild(child);
      }
    }
  }
  return node;
}

const STAT_DISPLAY_LABELS: [keyof ReturnType<typeof getItemEffectiveStats>, string, string][] = [
  ["atk", "CÔNG (ATK)", ""],
  ["mag", "PHÉP (MAG)", ""],
  ["def", "THỦ (DEF)", ""],
  ["maxHp", "MÁU (HP)", ""],
  ["aspdPct", "TỐC ĐÁNH", "%"],
  ["crit", "CHÍ MẠNG", "%"],
  ["critDmgPct", "ST CHÍ MẠNG", "%"],
  ["lifestealPct", "HÚT MÁU", "%"],
  ["fireResPct", "KHÁNG LỬA", "%"],
  ["spd", "TỐC CHẠY", ""],
  ["moveSpeedPct", "TỐC CHẠY %", "%"],
  ["elementBonus", "NGUYÊN TỐ", "%"],
  ["maxStamina", "THỂ LỰC", ""],
  ["staminaCostPct", "TIÊU HAO TL", "%"],
  ["poiseBreakPct", "PHÁ GIÁP", "%"],
  ["armorPenPct", "XUYÊN GIÁP", "%"],
  ["projDmgPct", "ST ĐẠN", "%"],
  ["projSpeedPct", "TỐC ĐẠN", "%"],
  ["rangePct", "TẦM BẮN", "%"],
  ["skillCdPct", "GIẢM CD [E]", "%"],
];

const BONUS_STAT_LABELS: Record<string, [string, string]> = {
  atk: ["ATK phụ", ""],
  mag: ["MAG phụ", ""],
  def: ["DEF phụ", ""],
  maxHp: ["HP phụ", ""],
  spd: ["SPD phụ", ""],
  moveSpeed: ["SPD phụ", ""],
  crit: ["Crit phụ", "%"],
  critRate: ["Crit phụ", "%"],
  aspdPct: ["ASPD phụ", "%"],
  critDmgPct: ["Crit DMG phụ", "%"],
  lifestealPct: ["Hút máu phụ", "%"],
  fireResPct: ["Kháng lửa phụ", "%"],
  elementBonus: ["Nguyên tố phụ", "%"],
  maxStamina: ["Thể lực phụ", ""],
  staminaCostPct: ["Tiêu hao TL phụ", "%"],
  poiseBreakPct: ["Phá giáp phụ", "%"],
  armorPenPct: ["Xuyên giáp phụ", "%"],
  projDmgPct: ["ST đạn phụ", "%"],
  projSpeedPct: ["Tốc đạn phụ", "%"],
  rangePct: ["Tầm bắn phụ", "%"],
  skillCdPct: ["Giảm CD [E] phụ", "%"],
};

export function renderItemInspectorContent(
  doc: Document,
  container: HTMLElement,
  item: ItemInstance | null,
  options?: {
    emptyText?: string;
    sourceLabel?: string;
    tradability?: ItemTradabilityInfo;
  }
): void {
  container.replaceChildren();
  if (!item) {
    container.appendChild(
      createDomNode(doc, "div", {
        className: "ptg-muted",
        text: options?.emptyText ?? "Di chuột hoặc chạm vào một vật phẩm để xem toàn bộ chỉ số, +cường hóa, sắc tố & dòng phụ.",
      })
    );
    return;
  }

  const def = ITEMS[item.defId];
  if (!def) {
    container.appendChild(
      createDomNode(doc, "div", {
        className: "ptg-muted",
        text: `Không tìm thấy định nghĩa vật phẩm (${item.defId}).`,
      })
    );
    return;
  }

  const rInfo = RARITY_INFO[def.rarity];
  const tInfo = getTierBadge(def);
  const slotLabel = def.slot
    ? SLOT_LABELS[def.slot]
    : def.category === "consumable"
      ? "Tiêu Thụ"
      : "Nguyên Liệu";

  const enhText = item.enhanceLevel > 0 ? ` +${item.enhanceLevel}` : "";
  const header = createDomNode(doc, "div", {
    className: "ptg-inspector-title",
    text: `${def.name}${enhText}`,
  });
  header.style.color = rInfo.color;
  container.appendChild(header);

  const badgeRow = createDomNode(doc, "div", { className: "ptg-gold-row" });
  badgeRow.appendChild(createDomNode(doc, "span", { className: "ptg-chip", text: `${tInfo.badge} · ${rInfo.label}` }));
  badgeRow.appendChild(createDomNode(doc, "span", { className: "ptg-chip", text: slotLabel }));
  if (item.qty > 1) {
    badgeRow.appendChild(createDomNode(doc, "span", { className: "ptg-chip cyan", text: `Số lượng: x${item.qty}` }));
  }
  if (options?.sourceLabel) {
    badgeRow.appendChild(createDomNode(doc, "span", { className: "ptg-chip gold", text: options.sourceLabel }));
  }
  if (options?.tradability && !options.tradability.tradable) {
    badgeRow.appendChild(
      createDomNode(doc, "span", {
        className: "ptg-chip danger",
        text: `🔒 ${options.tradability.badgeLabel}`,
      })
    );
  }
  container.appendChild(badgeRow);

  if (def.category === "equipment") {
    const eff = getItemEffectiveStats(item);
    const statsGrid = createDomNode(doc, "div", { className: "ptg-stats-grid" });
    let hasStats = false;
    for (const [key, label, unit] of STAT_DISPLAY_LABELS) {
      const val = eff[key];
      if (!val) continue;
      hasStats = true;
      const sign = val > 0 ? "+" : "";
      const row = createDomNode(doc, "div", {
        className: "ptg-stat-line",
        children: [
          createDomNode(doc, "span", { text: label }),
          createDomNode(doc, "b", { text: `${sign}${val}${unit}` }),
        ],
      });
      statsGrid.appendChild(row);
    }
    if (hasStats) {
      container.appendChild(statsGrid);
    }

    if (item.infusedElement) {
      const elem = ELEMENT_META[item.infusedElement];
      const infNote = createDomNode(doc, "div", {
        className: "ptg-note-box",
        text: `✦ Khảm Sắc Tố: Hệ ${elem?.name ?? item.infusedElement}${elem?.infuseBonusDesc ? ` (${elem.infuseBonusDesc})` : ""}`,
      });
      if (elem?.color) infNote.style.borderLeftColor = elem.color;
      container.appendChild(infNote);
    }

    if (item.bonusStats) {
      const bonusEntries = Object.entries(item.bonusStats).filter(([, v]) => typeof v === "number" && v !== 0);
      if (bonusEntries.length > 0) {
        const parts = bonusEntries.map(([k, v]) => {
          const [lbl, unit] = BONUS_STAT_LABELS[k] ?? [k, ""];
          const num = Number(v);
          return `${lbl}: ${num > 0 ? `+${num}` : num}${unit}`;
        });
        const bonusNote = createDomNode(doc, "div", {
          className: "ptg-note-box",
          text: `★ Dòng Phụ Thức Tỉnh (bonusStats): ${parts.join(" · ")}`,
        });
        bonusNote.style.borderLeftColor = "#4be8ff";
        container.appendChild(bonusNote);
      }
    }

    const ws = def.slot === "weapon" ? getWeaponSkillForItem(def.id) : null;
    if (ws) {
      const wsNote = createDomNode(doc, "div", {
        className: "ptg-note-box",
        text: `⚔ Kỹ Năng Vũ Khí [E]: ${ws.name} (${ws.cooldown}s · ${ELEMENT_META[ws.element]?.name ?? ws.element})`,
      });
      wsNote.style.borderLeftColor = ws.accent;
      container.appendChild(wsNote);
    }

    if (def.passive) {
      container.appendChild(
        createDomNode(doc, "div", {
          className: "ptg-note-box",
          text: `✦ ${def.passive.name}: ${def.passive.description}`,
        })
      );
    } else if (def.passiveDesc) {
      container.appendChild(
        createDomNode(doc, "div", {
          className: "ptg-note-box",
          text: `✦ ${def.passiveDesc}`,
        })
      );
    }

    if (def.setId && ALL_SET_BONUSES[def.setId]) {
      const setDef = ALL_SET_BONUSES[def.setId];
      container.appendChild(
        createDomNode(doc, "div", {
          className: "ptg-note-box",
          text: `✦ Bộ ${setDef.name}: ${setDef.twoPieceLabel}`,
        })
      );
    }

    if (def.isHidden) {
      const src =
        def.hiddenSource === "craft_only"
          ? "Chế tạo Lò Rèn"
          : `Boss ${def.sourceBossId ? ENEMIES[def.sourceBossId]?.name ?? def.sourceBossId : ""}`;
      container.appendChild(
        createDomNode(doc, "div", {
          className: "ptg-note-box",
          text: `✦ Cổ Vật Ẩn (${src})`,
        })
      );
    }

    const shards = getDismantleShardYield(item);
    container.appendChild(
      createDomNode(doc, "div", {
        className: "ptg-muted",
        text: `${def.desc} · Bán ${def.sellPrice + item.enhanceLevel * 12}G · Phân rã +${shards} Mảnh LK`,
      })
    );
  } else if (def.category === "consumable") {
    const spec = def.consumableSpec;
    const grp = spec?.group ? CONSUMABLE_GROUP_LABELS[spec.group] : null;
    const effects: string[] = [];
    if (spec?.hpPct) effects.push(`Hồi +${Math.round(spec.hpPct * 100)}% HP`);
    if (spec?.staminaPct) effects.push(`Hồi +${Math.round(spec.staminaPct * 100)}% Thể lực`);
    if (spec?.speedPct) effects.push(`+${Math.round(spec.speedPct * 100)}% Tốc chạy`);
    if (spec?.atkPct) effects.push(`+${Math.round(spec.atkPct * 100)}% ATK`);
    if (spec?.critBonus) effects.push(`+${spec.critBonus}% CRIT`);
    if (spec?.defPct) effects.push(`Giảm ${Math.round(spec.defPct * 100)}% ST nhận`);
    if (spec?.overdriveGain) effects.push(`+${spec.overdriveGain}% Nộ [Q]`);
    if (spec?.invulnSec) effects.push(`${spec.invulnSec}s Bất tử`);
    container.appendChild(
      createDomNode(doc, "div", {
        className: "ptg-note-box",
        text: `${grp ? `[${grp.label}] ` : ""}${effects.length ? effects.join(" · ") : def.desc}`,
      })
    );
    container.appendChild(
      createDomNode(doc, "div", {
        className: "ptg-muted",
        text: `${def.desc} · Giá bán ${def.sellPrice}G`,
      })
    );
  } else {
    container.appendChild(
      createDomNode(doc, "div", {
        className: "ptg-muted",
        text: `${def.desc} · Giá bán ${def.sellPrice}G`,
      })
    );
  }

  if (options?.tradability && !options.tradability.tradable && options.tradability.reason) {
    const warnBox = createDomNode(doc, "div", {
      className: "ptg-note-box",
      text: `⚠ ${options.tradability.reason}`,
    });
    warnBox.style.borderLeftColor = "#ff3b5c";
    container.appendChild(warnBox);
  }
}

export function createItemSlotNode(
  doc: Document,
  item: ItemInstance,
  options?: {
    qtyOverride?: number;
    selected?: boolean;
    tradability?: ItemTradabilityInfo;
    sourceLabel?: string;
    onInspect?: (item: ItemInstance) => void;
    onClick?: (item: ItemInstance) => void;
    onRemove?: (item: ItemInstance) => void;
  }
): HTMLButtonElement {
  const def = ITEMS[item.defId];
  const rInfo = def ? RARITY_INFO[def.rarity] : RARITY_INFO.common;
  const tInfo = getTierBadge(def);
  const qty = options?.qtyOverride ?? item.qty;
  const untradable = options?.tradability && !options.tradability.tradable;

  const classes = [
    "ptg-item-slot",
    `ptg-rarity-${def?.rarity ?? "common"}`,
    options?.selected ? "selected" : "",
    untradable ? "is-untradable" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const slot = createDomNode(doc, "button", {
    className: classes,
    attrs: {
      type: "button",
      title: def ? `${def.name}${item.enhanceLevel > 0 ? ` +${item.enhanceLevel}` : ""}` : item.defId,
    },
    dataset: {
      reviewDef: item.defId,
      reviewUid: item.uid,
      ...(options?.sourceLabel ? { reviewSource: options.sourceLabel } : {}),
    },
  });
  slot.style.borderColor = rInfo.color;

  const topRow = createDomNode(doc, "div", {
    className: "ptg-slot-badges",
    children: [
      createDomNode(doc, "span", { className: "ptg-slot-tag", text: tInfo.badge }),
      createDomNode(doc, "span", {
        className: "ptg-slot-tag",
        text:
          def?.category === "equipment"
            ? item.enhanceLevel > 0
              ? `+${item.enhanceLevel}`
              : "+0"
            : `x${qty}`,
      }),
    ],
  });
  slot.appendChild(topRow);

  const canvas = createDomNode(doc, "canvas", {
    className: "px-item-icon",
    attrs: { width: "32", height: "32" },
    dataset: {
      iconDef: item.defId,
      iconEnh: String(item.enhanceLevel),
    },
  });
  slot.appendChild(canvas);

  const nameEl = createDomNode(doc, "div", {
    className: "ptg-slot-name",
    text: def?.name ?? item.defId,
  });
  nameEl.style.color = rInfo.color;
  slot.appendChild(nameEl);

  if (untradable && options?.tradability) {
    slot.appendChild(
      createDomNode(doc, "span", {
        className: "ptg-slot-tag bound",
        text: options.tradability.badgeLabel,
      })
    );
  } else if (item.infusedElement) {
    const elem = ELEMENT_META[item.infusedElement];
    const elemTag = createDomNode(doc, "span", {
      className: "ptg-slot-tag",
      text: elem?.shortLabel ?? item.infusedElement.toUpperCase(),
    });
    if (elem?.color) elemTag.style.borderColor = elem.color;
    slot.appendChild(elemTag);
  }

  if (options?.onRemove) {
    const rmBtn = createDomNode(doc, "span", {
      className: "ptg-slot-remove",
      text: "×",
      attrs: { role: "button", title: "Gỡ khỏi đề nghị" },
      dataset: { action: "remove-offer-item", uid: item.uid },
    });
    rmBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      options.onRemove?.(item);
    });
    slot.appendChild(rmBtn);
  }

  const triggerInspect = () => options?.onInspect?.(item);
  slot.addEventListener("mouseenter", triggerInspect);
  slot.addEventListener("mouseover", triggerInspect);
  slot.addEventListener("focus", triggerInspect);
  slot.addEventListener("click", () => {
    triggerInspect();
    options?.onClick?.(item);
  });

  return slot;
}
