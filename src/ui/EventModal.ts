import type { Rarity } from "../data/types";
import {
  createStandaloneModalShell,
  ensureLiveOpsStyles,
  escapeHtml,
  formatCountdownVi,
  formatGoldVi,
  readElementAttr,
  resolveItemPreview,
} from "./liveOpsStyles";

export interface EventRewardPreview {
  defId: string;
  qty: number;
  label?: string;
  rarity?: Rarity;
}

export interface EventTaskView {
  id: string;
  title: string;
  description?: string;
  actionKind: string;
  currentCount: number;
  targetCount: number;
  rewardCurrency: number;
  rewardPoints?: number;
  claimed: boolean;
  serverVerifiedLabel?: string;
}

export interface EventMilestoneView {
  id: string;
  title: string;
  pointsRequired: number;
  rewards: {
    gold?: number;
    currency?: number;
    items?: EventRewardPreview[];
  };
  claimed: boolean;
}

export interface EventShopOfferView {
  offerId: string;
  itemId: string;
  itemName?: string;
  rarity?: Rarity;
  description?: string;
  qty: number;
  cost: number;
  purchasedCount: number;
  purchaseLimitPerUser: number;
  globalRemainingStock?: number | null;
  minLevel?: number;
  eventOnly?: boolean;
}

export interface ActiveEventView {
  id: string;
  title: string;
  subtitle: string;
  bannerColor: string;
  startsAt: string;
  endsAt: string;
  enabled: boolean;
  currencyName: string;
  currencyBalance: number;
  points: number;
  tasks: EventTaskView[];
  milestones: EventMilestoneView[];
  shopItems: EventShopOfferView[];
}

export interface GiftCodeFeedbackView {
  kind: "success" | "error" | "rate_limited" | "info";
  code?: string;
  message: string;
  retryAfterSec?: number;
  mailId?: string;
  rewardsSummary?: string;
}

export type EventModalSection = "all" | "tasks" | "shop" | "giftcode";

export interface EventModalState {
  isGuest?: boolean;
  playerLevel?: number;
  nowMs?: number;
  event: ActiveEventView | null;
  events?: ActiveEventView[];
  activeSection?: EventModalSection;
  busyActionKey?: string | null;
  giftCodeInput?: string;
  giftCodeSubmitting?: boolean;
  giftCodeFeedback?: GiftCodeFeedbackView | null;
  banner?: { kind: "success" | "error" | "info"; message: string } | null;
}

export interface EventModalCallbacks {
  onClose?: () => void;
  onClaimTask?: (eventId: string, taskId: string) => void | Promise<void>;
  onClaimMilestone?: (eventId: string, milestoneId: string) => void | Promise<void>;
  onBuyShopOffer?: (eventId: string, offerId: string) => void | Promise<void>;
  onRedeemGiftCode?: (code: string) => void | Promise<void>;
  onOpenMailbox?: () => void;
  onSelectEvent?: (eventId: string) => void;
}

export interface EventModalOptions {
  root?: HTMLElement | null;
  initialState?: Partial<EventModalState>;
  callbacks?: EventModalCallbacks;
}

const ACTION_KIND_LABELS: Record<string, string> = {
  kill_enemies: "Hạ quái",
  defeat_boss: "Hạ Boss",
  mine_resources: "Khai khoáng",
  trigger_reactions: "Phản ứng nguyên tố",
  complete_coop: "Hoàn thành Co-op",
};

/**
 * PIXTEL Phase 7 Live Events & Gift Code Redemption Modal:
 * - Active event banner, countdown, currency balance & milestone progress bar
 * - Server-counted Tasks (`Nhận`) & Milestones (`Nhận Mốc`)
 * - Limited-stock Event Shop (`Đổi Quà`) with `data-review-def` tooltips
 * - Dedicated Gift Code Redemption Panel with rate-limit/error & Mailbox confirmation
 */
export class EventModalUI {
  private readonly root: HTMLElement;
  private readonly ownedRoot: boolean;
  private callbacks: EventModalCallbacks;
  private state: EventModalState;
  private visible = false;

  constructor(options: EventModalOptions = {}) {
    const shell = createStandaloneModalShell({
      root: options.root,
      modalId: "modal-events",
    });
    this.root = shell.root;
    this.ownedRoot = shell.ownedRoot;
    this.callbacks = options.callbacks ?? {};
    this.state = {
      isGuest: false,
      playerLevel: 1,
      nowMs: Date.now(),
      event: null,
      events: [],
      activeSection: "all",
      busyActionKey: null,
      giftCodeInput: "",
      giftCodeSubmitting: false,
      giftCodeFeedback: null,
      banner: null,
      ...options.initialState,
    };
    this.render();
  }

  getRoot(): HTMLElement {
    return this.root;
  }

  isVisible(): boolean {
    return this.visible && !this.root.classList.contains("hidden");
  }

  setCallbacks(callbacks: EventModalCallbacks): void {
    this.callbacks = callbacks;
  }

  setState(next: Partial<EventModalState>): void {
    this.state = { ...this.state, ...next };
    this.render();
  }

  getState(): EventModalState {
    return this.state;
  }

  show(nextState?: Partial<EventModalState>): void {
    ensureLiveOpsStyles();
    if (nextState) {
      this.state = { ...this.state, ...nextState };
    }
    this.visible = true;
    this.root.classList.remove("hidden");
    this.render();
  }

  hide(): void {
    this.visible = false;
    this.root.classList.add("hidden");
  }

  destroy(): void {
    if (this.ownedRoot && this.root.parentElement) {
      this.root.parentElement.removeChild(this.root);
    } else {
      this.root.innerHTML = "";
    }
  }

  private renderEventBanner(ev: ActiveEventView, nowMs: number): string {
    const countdown = formatCountdownVi(ev.endsAt, nowMs);
    const borderCol = ev.bannerColor || "#4be8ff";
    return `
      <div class="px-lo-event-banner" style="border-color:${escapeHtml(borderCol)}">
        <div style="display:flex;flex-direction:column;gap:4px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="font-size:16px;font-weight:700;color:#ffe066">🎉 ${escapeHtml(ev.title)}</span>
            <span class="px-lo-pill ${countdown.expired ? "red" : "cyan"}" id="ev-countdown-pill">
              ⏳ ${escapeHtml(countdown.text)}
            </span>
          </div>
          <div style="font-size:12.5px;color:#d6e0f5">${escapeHtml(ev.subtitle)}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <span class="px-lo-pill gold" id="ev-currency-pill">🌸 ${ev.currencyBalance} ${escapeHtml(ev.currencyName)}</span>
          <span class="px-lo-pill green" id="ev-points-pill">★ ${ev.points} Điểm</span>
        </div>
      </div>
    `;
  }

  private renderMilestonesSection(ev: ActiveEventView, eventEnded: boolean): string {
    if (ev.milestones.length === 0) return "";
    const maxPts = Math.max(1, ...ev.milestones.map((m) => m.pointsRequired));
    const pct = Math.min(100, Math.round((ev.points / maxPts) * 100));

    const cards = ev.milestones
      .map((ms) => {
        const reached = ev.points >= ms.pointsRequired;
        const busy = this.state.busyActionKey === `milestone:${ms.id}`;
        const disabled =
          Boolean(this.state.isGuest) || eventEnded || ms.claimed || !reached || busy;

        const itemsHtml = (ms.rewards.items ?? [])
          .map((item) => {
            const p = resolveItemPreview(item.defId, item.label, item.rarity);
            return `
              <span class="px-lo-attach-chip" data-review-def="${escapeHtml(p.defId)}" style="border-color:${escapeHtml(p.color)}">
                <span style="color:${escapeHtml(p.color)}">${escapeHtml(p.name)} x${item.qty}</span>
              </span>
            `;
          })
          .join("");

        return `
          <div class="px-lo-card" data-milestone-id="${escapeHtml(ms.id)}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
              <span style="font-weight:700;font-size:13px;color:#ffe066">${escapeHtml(ms.title)}</span>
              <span class="px-lo-pill ${ms.claimed ? "green" : reached ? "cyan" : ""}">${ms.pointsRequired} điểm</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              ${ms.rewards.gold ? `<span class="px-lo-pill gold">🪙 ${escapeHtml(formatGoldVi(ms.rewards.gold))}</span>` : ""}
              ${ms.rewards.currency ? `<span class="px-lo-pill cyan">+${ms.rewards.currency} ${escapeHtml(ev.currencyName)}</span>` : ""}
              ${itemsHtml}
            </div>
            <button
              type="button"
              class="px-lo-btn ${disabled ? "disabled" : "good"}"
              data-ev-claim-milestone="${escapeHtml(ms.id)}"
              ${disabled ? "disabled" : ""}
            >
              ${ms.claimed ? "✓ Đã Nhận Mốc" : busy ? "Đang nhận..." : reached ? "Nhận Mốc" : `Cần ${ms.pointsRequired} điểm`}
            </button>
          </div>
        `;
      })
      .join("");

    return `
      <div class="px-lo-section-hdr">
        <span>🏆 CỘT MỐC ĐIỂM SỰ KIỆN (${ev.points}/${maxPts} điểm · ${pct}%)</span>
      </div>
      <div class="px-lo-progress-track" aria-label="Tiến độ cột mốc sự kiện">
        <div class="px-lo-progress-fill" style="width:${pct}%"></div>
      </div>
      <div class="px-lo-grid-2">${cards}</div>
    `;
  }

  private renderTasksSection(ev: ActiveEventView, eventEnded: boolean): string {
    const taskCards = ev.tasks
      .map((task) => {
        const clamped = Math.min(task.targetCount, Math.max(0, task.currentCount));
        const pct = task.targetCount > 0 ? Math.round((clamped / task.targetCount) * 100) : 100;
        const completed = clamped >= task.targetCount;
        const busy = this.state.busyActionKey === `task:${task.id}`;
        const disabled =
          Boolean(this.state.isGuest) || eventEnded || task.claimed || !completed || busy;
        const actionLabel = ACTION_KIND_LABELS[task.actionKind] ?? task.actionKind;

        return `
          <div class="px-lo-card" data-task-id="${escapeHtml(task.id)}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
              <span style="font-weight:700;font-size:13px;color:#edf2ff">${escapeHtml(task.title)}</span>
              <span class="px-lo-pill cyan" style="font-size:11px">🛡 ${escapeHtml(task.serverVerifiedLabel ?? "Máy chủ tự đếm")}</span>
            </div>
            ${task.description ? `<div style="font-size:12px;color:#aab4cf">${escapeHtml(task.description)}</div>` : ""}
            <div style="display:flex;justify-content:space-between;font-size:12px;color:#c3cde6">
              <span>${escapeHtml(actionLabel)}: <b style="color:#4be8ff">${clamped}/${task.targetCount}</b></span>
              <span style="color:#ffe066">+${task.rewardCurrency} ${escapeHtml(ev.currencyName)}${task.rewardPoints ? ` · +${task.rewardPoints} điểm` : ""}</span>
            </div>
            <div class="px-lo-progress-track" style="height:10px">
              <div class="px-lo-progress-fill" style="width:${pct}%"></div>
            </div>
            <button
              type="button"
              class="px-lo-btn ${disabled ? "disabled" : "good"}"
              data-ev-claim-task="${escapeHtml(task.id)}"
              ${disabled ? "disabled" : ""}
            >
              ${task.claimed ? "✓ Đã Nhận" : busy ? "Đang nhận..." : completed ? "Nhận" : `Tiến độ ${clamped}/${task.targetCount}`}
            </button>
          </div>
        `;
      })
      .join("");

    return `
      <div class="px-lo-section-hdr">
        <span>📜 NHIỆM VỤ SỰ KIỆN (MÁY CHỦ ĐẾM THỰC)</span>
      </div>
      <div class="px-lo-grid-2">
        ${taskCards || `<div class="px-lo-empty-state">Sự kiện này chưa có nhiệm vụ nào.</div>`}
      </div>
    `;
  }

  private renderShopSection(ev: ActiveEventView, eventEnded: boolean): string {
    const playerLv = this.state.playerLevel ?? 1;
    const offerCards = ev.shopItems
      .map((offer) => {
        const preview = resolveItemPreview(offer.itemId, offer.itemName, offer.rarity);
        const remainingPerUser = Math.max(0, offer.purchaseLimitPerUser - offer.purchasedCount);
        const stockOut =
          remainingPerUser <= 0 ||
          (typeof offer.globalRemainingStock === "number" && offer.globalRemainingStock <= 0);
        const levelBlocked = typeof offer.minLevel === "number" && playerLv < offer.minLevel;
        const cantAfford = ev.currencyBalance < offer.cost;
        const busy = this.state.busyActionKey === `shop:${offer.offerId}`;
        const disabled =
          Boolean(this.state.isGuest) || eventEnded || stockOut || levelBlocked || cantAfford || busy;

        const btnLabel = busy
          ? "Đang đổi..."
          : stockOut
            ? "Đã Hết Lượt"
            : levelBlocked
              ? `Cần Cấp ${offer.minLevel}`
              : cantAfford
                ? `Thiếu ${ev.currencyName}`
                : `Đổi Quà (${offer.cost})`;

        return `
          <div class="px-lo-card" data-shop-offer="${escapeHtml(offer.offerId)}" style="border-color:${escapeHtml(preview.color)}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;flex-wrap:wrap">
              <div class="px-lo-attach-chip" data-review-def="${escapeHtml(preview.defId)}" style="border-color:${escapeHtml(preview.color)}">
                <span class="px-lo-tier-tag" style="color:${escapeHtml(preview.color)}">${escapeHtml(preview.tierBadge)}</span>
                <span style="color:${escapeHtml(preview.color)}">${escapeHtml(preview.name)}${offer.qty > 1 ? ` x${offer.qty}` : ""}</span>
              </div>
              ${offer.eventOnly ? `<span class="px-lo-pill purple" style="font-size:11px">★ Độc Quyền</span>` : ""}
            </div>
            ${offer.description ? `<div style="font-size:12px;color:#aab4cf">${escapeHtml(offer.description)}</div>` : ""}
            <div style="display:flex;justify-content:space-between;font-size:12px;color:#c3cde6;flex-wrap:wrap;gap:4px">
              <span>Giá: <b style="color:#ffe066">${offer.cost} ${escapeHtml(ev.currencyName)}</b></span>
              <span>Giới hạn: <b style="color:${remainingPerUser > 0 ? "#44ee88" : "#ff7a92"}">Còn ${remainingPerUser}/${offer.purchaseLimitPerUser}</b>${typeof offer.globalRemainingStock === "number" ? ` · Kho: ${offer.globalRemainingStock}` : ""}</span>
            </div>
            <button
              type="button"
              class="px-lo-btn ${disabled ? "disabled" : "gold"}"
              data-ev-buy-offer="${escapeHtml(offer.offerId)}"
              ${disabled ? "disabled" : ""}
            >
              ${escapeHtml(btnLabel)}
            </button>
          </div>
        `;
      })
      .join("");

    return `
      <div class="px-lo-section-hdr">
        <span>🛒 CỬA HÀNG SỰ KIỆN (GIỚI HẠN SỐ LƯỢNG)</span>
        <span style="font-size:12px;color:#ffe066">Hiện có: ${ev.currencyBalance} ${escapeHtml(ev.currencyName)}</span>
      </div>
      <div class="px-lo-grid-2">
        ${offerCards || `<div class="px-lo-empty-state">Chưa có vật phẩm đổi quà trong sự kiện này.</div>`}
      </div>
    `;
  }

  private renderGiftCodePanel(): string {
    const fb = this.state.giftCodeFeedback;
    const busy = Boolean(this.state.giftCodeSubmitting);
    const disabled = Boolean(this.state.isGuest || busy);

    let feedbackHtml = "";
    if (fb) {
      const retryNote =
        fb.kind === "rate_limited" && typeof fb.retryAfterSec === "number"
          ? ` (Thử lại sau ${fb.retryAfterSec} giây)`
          : "";
      const mailNote =
        fb.kind === "success" && !fb.message.toLowerCase().includes("hòm thư")
          ? " Quà đã gửi vào Hòm Thư!"
          : "";
      const summaryNote = fb.rewardsSummary ? ` [${fb.rewardsSummary}]` : "";
      feedbackHtml = `
        <div id="ev-giftcode-feedback" class="px-lo-banner ${escapeHtml(fb.kind)}" role="status">
          <span>${escapeHtml(`${fb.message}${retryNote}${mailNote}${summaryNote}`)}</span>
          ${
            fb.kind === "success" && this.callbacks.onOpenMailbox
              ? `<button type="button" id="btn-ev-open-mailbox-code" class="px-lo-btn good">📬 Mở Hòm Thư</button>`
              : ""
          }
        </div>
      `;
    }

    return `
      <div class="px-lo-giftcode-box" id="ev-giftcode-panel">
        <div class="px-lo-section-hdr" style="border-bottom-color:#594819">
          <span style="color:#ffe066">🎟 ĐỔI GIFT CODE</span>
          <span style="font-size:11.5px;color:#aab4cf">Quà sẽ được gửi an toàn vào Hòm Thư (kể cả khi túi đầy)</span>
        </div>
        <div class="px-lo-giftcode-row">
          <input
            type="text"
            id="ev-giftcode-input"
            class="px-lo-input"
            placeholder="Nhập Gift Code (VD: PIXTEL2026OPEN)"
            value="${escapeHtml(this.state.giftCodeInput ?? "")}"
            ${disabled ? "disabled" : ""}
          />
          <button
            type="button"
            id="btn-ev-giftcode-submit"
            class="px-lo-btn ${disabled ? "disabled" : "gold"}"
            ${disabled ? "disabled" : ""}
          >
            ${busy ? "Đang xác thực..." : "🎁 Đổi Gift Code"}
          </button>
        </div>
        ${feedbackHtml}
      </div>
    `;
  }

  render(): void {
    const nowMs = this.state.nowMs ?? Date.now();
    const section = this.state.activeSection ?? "all";
    const ev = this.state.event;
    const eventEnded = ev ? formatCountdownVi(ev.endsAt, nowMs).expired || !ev.enabled : true;

    const eventSwitcher =
      this.state.events && this.state.events.length > 1
        ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${this.state.events
              .map(
                (item) => `
                  <button
                    type="button"
                    class="px-lo-btn ${ev?.id === item.id ? "primary" : ""}"
                    data-select-event="${escapeHtml(item.id)}"
                  >
                    ${escapeHtml(item.title)}
                  </button>
                `
              )
              .join("")}
          </div>
        `
        : "";

    const navTabs = `
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button type="button" class="px-lo-btn ${section === "all" ? "primary" : ""}" data-ev-section="all">✦ Tất Cả</button>
        <button type="button" class="px-lo-btn ${section === "tasks" ? "primary" : ""}" data-ev-section="tasks">📜 Nhiệm Vụ &amp; Mốc</button>
        <button type="button" class="px-lo-btn ${section === "shop" ? "primary" : ""}" data-ev-section="shop">🛒 Cửa Hàng</button>
        <button type="button" class="px-lo-btn ${section === "giftcode" ? "primary" : ""}" data-ev-section="giftcode">🎟 Gift Code</button>
      </div>
    `;

    const guestNote = this.state.isGuest
      ? `<div class="px-lo-banner warning"><span>🔒 Bạn đang ở chế độ Khách. Đăng nhập tài khoản PixTel để tham gia nhiệm vụ sự kiện, đổi quà và nhập Gift Code.</span></div>`
      : "";
    const bannerHtml = this.state.banner
      ? `<div id="ev-banner-msg" class="px-lo-banner ${escapeHtml(this.state.banner.kind)}" role="status"><span>${escapeHtml(this.state.banner.message)}</span></div>`
      : "";

    const showTasks = section === "all" || section === "tasks";
    const showShop = section === "all" || section === "shop";
    const showGiftCode = section === "all" || section === "giftcode";

    const eventBody = ev
      ? `
        ${this.renderEventBanner(ev, nowMs)}
        ${showTasks ? this.renderMilestonesSection(ev, eventEnded) : ""}
        ${showTasks ? this.renderTasksSection(ev, eventEnded) : ""}
        ${showShop ? this.renderShopSection(ev, eventEnded) : ""}
      `
      : section !== "giftcode"
        ? `<div class="px-lo-empty-state">Hiện chưa có sự kiện live nào đang diễn ra. Bạn vẫn có thể đổi Gift Code bên dưới!</div>`
        : "";

    this.root.innerHTML = `
      <div class="px-lo-modal" role="dialog" aria-label="Sự Kiện và Gift Code">
        <div class="px-lo-header">
          <div class="px-lo-title-wrap">
            <span class="px-lo-title">🎉 SỰ KIỆN &amp; GIFT CODE</span>
          </div>
          <div class="px-lo-header-actions">
            ${
              this.callbacks.onOpenMailbox
                ? `<button type="button" id="btn-ev-open-mailbox" class="px-lo-btn primary">📬 Hòm Thư</button>`
                : ""
            }
            <button type="button" id="btn-close-events" class="px-lo-btn warn">✕ Đóng</button>
          </div>
        </div>
        <div class="px-lo-body">
          ${eventSwitcher}
          ${navTabs}
          ${guestNote}
          ${bannerHtml}
          ${eventBody}
          ${showGiftCode ? this.renderGiftCodePanel() : ""}
        </div>
      </div>
    `;

    this.bindEvents();
  }

  private bindEvents(): void {
    this.root.querySelector("#btn-close-events")?.addEventListener("click", () => {
      this.hide();
      this.callbacks.onClose?.();
    });

    this.root.querySelector("#btn-ev-open-mailbox")?.addEventListener("click", () => {
      this.callbacks.onOpenMailbox?.();
    });

    this.root.querySelector("#btn-ev-open-mailbox-code")?.addEventListener("click", () => {
      this.callbacks.onOpenMailbox?.();
    });

    this.root.querySelectorAll("[data-select-event]").forEach((el) => {
      el.addEventListener("click", () => {
        const eventId = readElementAttr(el, "data-select-event");
        if (eventId) this.callbacks.onSelectEvent?.(eventId);
      });
    });

    this.root.querySelectorAll("[data-ev-section]").forEach((el) => {
      el.addEventListener("click", () => {
        const sec = readElementAttr(el, "data-ev-section") as EventModalSection | null;
        if (!sec) return;
        this.state = { ...this.state, activeSection: sec };
        this.render();
      });
    });

    this.root.querySelectorAll("[data-ev-claim-task]").forEach((el) => {
      el.addEventListener("click", () => {
        const taskId = readElementAttr(el, "data-ev-claim-task");
        const eventId = this.state.event?.id;
        if (!taskId || !eventId || this.state.isGuest) return;
        void this.callbacks.onClaimTask?.(eventId, taskId);
      });
    });

    this.root.querySelectorAll("[data-ev-claim-milestone]").forEach((el) => {
      el.addEventListener("click", () => {
        const milestoneId = readElementAttr(el, "data-ev-claim-milestone");
        const eventId = this.state.event?.id;
        if (!milestoneId || !eventId || this.state.isGuest) return;
        void this.callbacks.onClaimMilestone?.(eventId, milestoneId);
      });
    });

    this.root.querySelectorAll("[data-ev-buy-offer]").forEach((el) => {
      el.addEventListener("click", () => {
        const offerId = readElementAttr(el, "data-ev-buy-offer");
        const eventId = this.state.event?.id;
        if (!offerId || !eventId || this.state.isGuest) return;
        void this.callbacks.onBuyShopOffer?.(eventId, offerId);
      });
    });

    const codeInput = this.root.querySelector("#ev-giftcode-input") as HTMLInputElement | null;
    codeInput?.addEventListener("input", () => {
      this.state.giftCodeInput = codeInput.value;
    });

    this.root.querySelector("#btn-ev-giftcode-submit")?.addEventListener("click", () => {
      if (this.state.isGuest || this.state.giftCodeSubmitting) return;
      const code = (codeInput?.value ?? this.state.giftCodeInput ?? "").trim().toUpperCase();
      this.state.giftCodeInput = code;
      void this.callbacks.onRedeemGiftCode?.(code);
    });
  }
}
