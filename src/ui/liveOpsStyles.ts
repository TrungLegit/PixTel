import { ITEMS, RARITY_INFO, getTierBadge } from "../data/items";
import type { Rarity } from "../data/types";

export const LIVEOPS_STYLES_ID = "pixtel-liveops-styles";

export const LIVEOPS_CSS = `
/* =========================================================================
   PIXTEL Phase 7 — LiveOps Modals (Mailbox · 7-Day Attendance · Events · Gift Code)
   16-bit crisp pixel borders, zero blur shadows, mobile landscape touch >= 40px
   ========================================================================= */

.px-lo-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(6, 5, 13, 0.84);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  z-index: 48;
}

.px-lo-backdrop.hidden {
  display: none !important;
}

.px-lo-modal {
  width: min(940px, 96vw);
  max-height: 92vh;
  background: #0e1320;
  color: #edf2ff;
  font-family: var(--font-ui, "Be Vietnam Pro", system-ui, sans-serif);
  font-size: var(--fs-base, 14px);
  border: 2px solid #8fa2d6;
  box-shadow:
    inset 0 0 0 2px #07060d,
    0 0 0 2px #07060d,
    4px 4px 0 0 #05040a;
  display: flex;
  flex-direction: column;
  padding: 12px 14px;
  gap: 10px;
}

.px-lo-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  border-bottom: 2px solid #383e5e;
  padding-bottom: 8px;
}

.px-lo-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.px-lo-title {
  font-size: 16px;
  font-weight: 700;
  color: #ffe066;
  letter-spacing: 0.4px;
}

.px-lo-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.px-lo-body {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
}

.px-lo-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  font-size: 12px;
  font-weight: 700;
  background: #151a2d;
  border: 2px solid #4a5275;
  color: #edf2ff;
}

.px-lo-pill.gold {
  border-color: #ffe066;
  color: #ffe066;
  background: #231d10;
}

.px-lo-pill.cyan {
  border-color: #4be8ff;
  color: #4be8ff;
  background: #0d2233;
}

.px-lo-pill.green {
  border-color: #44ee88;
  color: #44ee88;
  background: #102a1d;
}

.px-lo-pill.red {
  border-color: #ff3b5c;
  color: #ff99ab;
  background: #2e1019;
}

.px-lo-pill.purple {
  border-color: #c266ff;
  color: #e6b8ff;
  background: #241336;
}

.px-lo-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  min-width: 40px;
  padding: 6px 12px;
  font-family: inherit;
  font-size: 14px;
  font-weight: 700;
  color: #edf2ff;
  background: #272942;
  border: 2px solid #8fa2d6;
  box-shadow: inset -2px -2px 0 0 #141526, 2px 2px 0 0 #07060d;
  cursor: pointer;
  white-space: nowrap;
}

.px-lo-btn:hover:not(:disabled) {
  background: #35385c;
  border-color: #ffffff;
}

.px-lo-btn:active:not(:disabled) {
  transform: translate(1px, 1px);
  box-shadow: inset 2px 2px 0 0 #141526;
}

.px-lo-btn.primary {
  background: #18688c;
  border-color: #4be8ff;
  color: #ffffff;
}

.px-lo-btn.good {
  background: #1d7548;
  border-color: #44ee88;
  color: #ffffff;
}

.px-lo-btn.gold {
  background: #5c4612;
  border-color: #ffe066;
  color: #fff6cc;
}

.px-lo-btn.warn {
  background: #872638;
  border-color: #ff3b5c;
  color: #ffffff;
}

.px-lo-btn:disabled,
.px-lo-btn.disabled {
  background: #1a1c29;
  border-color: #464a5c;
  color: #777c91;
  cursor: not-allowed;
  box-shadow: none;
}

.px-lo-input {
  min-height: 40px;
  padding: 6px 10px;
  font-family: inherit;
  font-size: 14px;
  font-weight: 700;
  color: #edf2ff;
  background: #0b0a14;
  border: 2px solid #4be8ff;
  box-shadow: inset 2px 2px 0 0 #05040a;
  outline: none;
  text-transform: uppercase;
  letter-spacing: 0.8px;
}

.px-lo-input:focus {
  border-color: #ffe066;
}

.px-lo-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border: 2px solid #4be8ff;
  background: #102033;
  color: #e6f9ff;
  font-size: 14px;
  font-weight: 700;
}

.px-lo-banner.warning,
.px-lo-banner.partial_claim,
.px-lo-banner.full_bag {
  border-color: #ffaa33;
  background: #2b1d0c;
  color: #ffe6aa;
}

.px-lo-banner.error,
.px-lo-banner.rate_limited {
  border-color: #ff3b5c;
  background: #2e1019;
  color: #ffc2cd;
}

.px-lo-banner.success {
  border-color: #44ee88;
  background: #102b1d;
  color: #ccffe2;
}

.px-lo-empty-state,
.px-lo-guest-box {
  padding: 18px 14px;
  text-align: center;
  background: #151424;
  border: 2px solid #383e5e;
  color: #c3cde6;
  font-size: 14px;
}

.px-lo-section-hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 14px;
  font-weight: 700;
  color: #4be8ff;
  border-bottom: 2px solid #2e3454;
  padding-bottom: 4px;
}

.px-lo-attach-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  background: #151829;
  border: 2px solid #4a5275;
  font-size: 12px;
  font-weight: 700;
  color: #edf2ff;
  cursor: default;
}

.px-lo-attach-chip.is-claimed {
  opacity: 0.62;
  border-style: dashed;
}

.px-lo-tier-tag {
  font-size: 12px;
  padding: 1px 4px;
  border: 1px solid currentColor;
}

/* Mailbox layout */
.px-lo-mail-layout {
  display: grid;
  grid-template-columns: minmax(260px, 0.95fr) minmax(300px, 1.25fr);
  gap: 10px;
}

.px-lo-mail-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  max-height: 430px;
  overflow-y: auto;
}

.px-lo-mail-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
  padding: 9px 10px;
  background: #151a2b;
  border: 2px solid #383e5e;
  color: #edf2ff;
  cursor: pointer;
  min-height: 44px;
}

.px-lo-mail-card.unread {
  border-color: #4be8ff;
  background: #132136;
}

.px-lo-mail-card.selected {
  border-color: #ffe066;
  box-shadow: inset 0 0 0 1px #ffe066;
}

.px-lo-mail-card.expired {
  opacity: 0.65;
  border-color: #5e3844;
}

.px-lo-mail-detail {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  background: #141726;
  border: 2px solid #4a5275;
}

.px-lo-mail-attach-list {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

/* Attendance 7-day grid */
.px-lo-att-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.px-lo-att-day {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  padding: 9px;
  background: #151a2b;
  border: 2px solid #383e5e;
}

.px-lo-att-day.day-7 {
  grid-column: span 2;
  background: #1d172d;
  border-color: #c266ff;
}

.px-lo-att-day.status-available {
  border-color: #44ee88;
  background: #11261e;
}

.px-lo-att-day.status-catchup_available {
  border-color: #ffe066;
  background: #241e10;
}

.px-lo-att-day.status-claimed {
  border-color: #3d546e;
  background: #121724;
  opacity: 0.86;
}

.px-lo-att-day.status-locked_future {
  border-color: #2f3347;
  background: #10121c;
  opacity: 0.72;
}

.px-lo-att-prompt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  background: #261f0d;
  border: 2px solid #ffe066;
}

/* Events & Gift Code panel */
.px-lo-event-banner {
  padding: 11px 13px;
  background: #131b2e;
  border: 2px solid #4be8ff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.px-lo-progress-track {
  width: 100%;
  height: 14px;
  background: #090a12;
  border: 2px solid #4a5275;
  overflow: hidden;
}

.px-lo-progress-fill {
  height: 100%;
  background: #44ee88;
}

.px-lo-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.px-lo-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 10px;
  background: #151a2b;
  border: 2px solid #383e5e;
}

.px-lo-giftcode-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  background: #121829;
  border: 2px solid #ffe066;
}

.px-lo-giftcode-row {
  display: flex;
  align-items: stretch;
  gap: 8px;
  flex-wrap: wrap;
}

.px-lo-giftcode-row .px-lo-input {
  flex: 1 1 220px;
}

@media (max-width: 960px), (max-height: 540px) {
  .px-lo-modal {
    width: 98vw;
    max-height: 95vh;
    padding: 8px 10px;
  }

  .px-lo-mail-layout,
  .px-lo-grid-2 {
    grid-template-columns: 1fr;
  }

  .px-lo-att-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .px-lo-att-day.day-7 {
    grid-column: span 2;
  }

  .px-lo-btn,
  .px-lo-input {
    min-height: 42px;
  }
}

@media (max-width: 520px) {
  .px-lo-att-grid {
    grid-template-columns: 1fr;
  }

  .px-lo-att-day.day-7 {
    grid-column: span 1;
  }
}
`;

export function ensureLiveOpsStyles(doc?: Document): HTMLStyleElement | null {
  const targetDoc = doc ?? (typeof document !== "undefined" ? document : null);
  if (!targetDoc) return null;
  const existing = targetDoc.getElementById(LIVEOPS_STYLES_ID);
  if (existing) return existing as HTMLStyleElement;
  const styleEl = targetDoc.createElement("style") as HTMLStyleElement;
  styleEl.id = LIVEOPS_STYLES_ID;
  styleEl.textContent = LIVEOPS_CSS;
  const mountTarget = targetDoc.head ?? targetDoc.body ?? targetDoc.documentElement;
  if (mountTarget) {
    mountTarget.appendChild(styleEl);
  }
  return styleEl;
}

export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatGoldVi(amount: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")} Vàng`;
}

export interface CountdownLabel {
  text: string;
  expired: boolean;
  urgent: boolean;
}

export function formatCountdownVi(expiresAt: string | null | undefined, nowMs = Date.now()): CountdownLabel {
  if (!expiresAt) {
    return { text: "Không giới hạn", expired: false, urgent: false };
  }
  const targetMs = Date.parse(expiresAt);
  if (!Number.isFinite(targetMs)) {
    return { text: "Không rõ hạn", expired: false, urgent: false };
  }
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return { text: "Đã hết hạn", expired: true, urgent: true };
  }
  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return {
      text: `Còn ${days} ngày ${hours} giờ`,
      expired: false,
      urgent: days < 1,
    };
  }
  if (hours > 0) {
    return {
      text: `Còn ${hours} giờ ${minutes} phút`,
      expired: false,
      urgent: hours < 12,
    };
  }
  return {
    text: `Còn ${Math.max(1, minutes)} phút`,
    expired: false,
    urgent: true,
  };
}

export interface ResolvedItemPreview {
  defId: string;
  name: string;
  rarity: Rarity;
  rarityLabel: string;
  color: string;
  tierBadge: string;
  isEquipment: boolean;
}

export function resolveItemPreview(
  defId: string,
  fallbackName?: string,
  fallbackRarity: Rarity = "common"
): ResolvedItemPreview {
  const def = ITEMS[defId];
  const rarity: Rarity = def?.rarity ?? fallbackRarity;
  const rInfo = RARITY_INFO[rarity] ?? RARITY_INFO.common;
  const tInfo = getTierBadge(def);
  return {
    defId,
    name: def?.name ?? fallbackName ?? defId,
    rarity,
    rarityLabel: rInfo.label,
    color: rInfo.color,
    tierBadge: def ? tInfo.badge : `T${rInfo.tier}`,
    isEquipment: def?.category === "equipment",
  };
}

export function readElementAttr(el: Element, attrName: string): string | null {
  const direct = el.getAttribute(attrName);
  if (direct !== null) return direct;
  const ds = (el as HTMLElement).dataset;
  if (!ds || !attrName.startsWith("data-")) return null;
  const camelKey = attrName
    .slice(5)
    .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
  return typeof ds[camelKey] === "string" ? ds[camelKey]! : null;
}

export function createStandaloneModalShell(params: {
  root?: HTMLElement | null;
  modalId: string;
  boxClass?: string;
}): { root: HTMLElement; ownedRoot: boolean } {
  ensureLiveOpsStyles();
  if (params.root) {
    params.root.classList.add("px-lo-backdrop");
    return { root: params.root, ownedRoot: false };
  }
  const existing = typeof document !== "undefined" ? document.getElementById(params.modalId) : null;
  if (existing) {
    existing.classList.add("px-lo-backdrop");
    return { root: existing, ownedRoot: false };
  }
  if (typeof document === "undefined") {
    throw new Error(`Cannot mount #${params.modalId} without a DOM document or root container.`);
  }
  const backdrop = document.createElement("div");
  backdrop.id = params.modalId;
  backdrop.className = `modal-backdrop hidden px-lo-backdrop ${params.boxClass ?? ""}`.trim();
  const host = document.body ?? document.documentElement;
  if (host) host.appendChild(backdrop);
  return { root: backdrop, ownedRoot: true };
}
