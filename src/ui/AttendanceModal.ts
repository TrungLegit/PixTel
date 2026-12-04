import { CLASS_DISPLAY_NAMES } from "../data/items";
import type { ClassId, Rarity } from "../data/types";
import {
  createStandaloneModalShell,
  ensureLiveOpsStyles,
  escapeHtml,
  formatGoldVi,
  readElementAttr,
  resolveItemPreview,
} from "./liveOpsStyles";

export type AttendanceDayStatus =
  | "claimed"
  | "available"
  | "catchup_available"
  | "locked_future";

export interface AttendanceRewardItemView {
  defId: string;
  qty: number;
  enhanceLevel?: number;
  label?: string;
  rarity?: Rarity;
}

export interface AttendanceDayView {
  dayIndex: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  title: string;
  status: AttendanceDayStatus;
  gold: number;
  items: AttendanceRewardItemView[];
  isMilestone?: boolean;
  classPreviewNote?: string;
  claimedDateUtc7?: string | null;
  catchupCostGold?: number;
}

export interface AttendanceGiftCodeFeedback {
  kind: "success" | "error" | "rate_limited" | "info";
  message: string;
  retryAfterSec?: number;
}

export interface AttendanceModalState {
  isGuest?: boolean;
  classId: ClassId;
  classDisplayName?: string;
  serverDateUtc7: string;
  serverTimeUtc7Label?: string;
  currentDayIndex: number;
  unlockedDayIndex: number;
  playerGold: number;
  catchupCostGold: number;
  days: AttendanceDayView[];
  pendingCatchupDay?: number | null;
  claimingDay?: number | null;
  giftCodeInputValue?: string;
  giftCodeBusy?: boolean;
  giftCodeFeedback?: AttendanceGiftCodeFeedback | null;
  banner?: { kind: "success" | "error" | "info"; message: string } | null;
}

export interface AttendanceModalCallbacks {
  onClose?: () => void;
  onClaimDay?: (dayIndex: number, kind: "daily" | "catchup") => void | Promise<void>;
  onRedeemGiftCode?: (code: string) => void | Promise<void>;
  onOpenMailbox?: () => void;
  onOpenEventGiftCode?: () => void;
}

export interface AttendanceModalOptions {
  root?: HTMLElement | null;
  initialState?: Partial<AttendanceModalState>;
  callbacks?: AttendanceModalCallbacks;
}

const DAY_STATUS_BADGE: Record<AttendanceDayStatus, { label: string; pillClass: string }> = {
  claimed: { label: "✓ Đã nhận", pillClass: "green" },
  available: { label: "★ Có thể nhận", pillClass: "cyan" },
  catchup_available: { label: "↺ Có thể bù", pillClass: "gold" },
  locked_future: { label: "🔒 Chưa mở", pillClass: "" },
};

/**
 * PIXTEL Phase 7 7-Day Beginner Attendance Modal (Điểm Danh 7 Ngày UTC+7):
 * - 7-day calendar grid (`Ngày 1..7`) showing server UTC+7 date
 * - Claimed / available / catch-up / future-locked visual states
 * - Class-aware Day 3 & Day 7 equipment preview (`data-review-def`)
 * - Inline catch-up gold cost prompt + Gift Code quick input & Event tab link
 */
export class AttendanceModalUI {
  private readonly root: HTMLElement;
  private readonly ownedRoot: boolean;
  private callbacks: AttendanceModalCallbacks;
  private state: AttendanceModalState;
  private visible = false;

  constructor(options: AttendanceModalOptions = {}) {
    const shell = createStandaloneModalShell({
      root: options.root,
      modalId: "modal-attendance",
    });
    this.root = shell.root;
    this.ownedRoot = shell.ownedRoot;
    this.callbacks = options.callbacks ?? {};
    this.state = {
      isGuest: false,
      classId: "prism_knight",
      serverDateUtc7: "2026-12-04",
      serverTimeUtc7Label: "Reset 00:00 UTC+7",
      currentDayIndex: 1,
      unlockedDayIndex: 1,
      playerGold: 0,
      catchupCostGold: 50,
      days: [],
      pendingCatchupDay: null,
      claimingDay: null,
      giftCodeInputValue: "",
      giftCodeBusy: false,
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

  setCallbacks(callbacks: AttendanceModalCallbacks): void {
    this.callbacks = callbacks;
  }

  setState(next: Partial<AttendanceModalState>): void {
    this.state = { ...this.state, ...next };
    this.render();
  }

  getState(): AttendanceModalState {
    return this.state;
  }

  show(nextState?: Partial<AttendanceModalState>): void {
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

  private resolveClassName(): string {
    return (
      this.state.classDisplayName ??
      CLASS_DISPLAY_NAMES[this.state.classId] ??
      this.state.classId
    );
  }

  private renderCatchupPrompt(): string {
    const pendingDay = this.state.pendingCatchupDay;
    if (!pendingDay) return "";
    const dayObj = this.state.days.find((d) => d.dayIndex === pendingDay);
    if (!dayObj || dayObj.status !== "catchup_available") return "";
    const cost = dayObj.catchupCostGold ?? this.state.catchupCostGold;
    const canAfford = this.state.playerGold >= cost;
    const busy = this.state.claimingDay === pendingDay;

    return `
      <div id="att-catchup-prompt" class="px-lo-att-prompt" role="alertdialog">
        <div>
          <div style="font-weight:700;color:#ffe066;font-size:13.5px">
            ↺ Xác nhận điểm danh bù Ngày ${pendingDay}
          </div>
          <div style="font-size:12.5px;color:#edf2ff">
            Chi phí điểm danh bù: <b>${escapeHtml(formatGoldVi(cost))}</b> · Hiện có: <b>${escapeHtml(formatGoldVi(this.state.playerGold))}</b>
            ${!canAfford ? `<span style="color:#ff7a92"> (Không đủ Vàng!)</span>` : ""}
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button
            type="button"
            id="btn-att-confirm-catchup"
            class="px-lo-btn ${canAfford && !busy ? "gold" : "disabled"}"
            data-att-confirm-catchup="${pendingDay}"
            ${!canAfford || busy ? "disabled" : ""}
          >
            ${busy ? "Đang xử lý..." : `✓ Xác Nhận Bù (${cost} G)`}
          </button>
          <button type="button" id="btn-att-cancel-catchup" class="px-lo-btn">✕ Hủy</button>
        </div>
      </div>
    `;
  }

  private renderDayCard(day: AttendanceDayView): string {
    const badge = DAY_STATUS_BADGE[day.status];
    const isMilestone = Boolean(day.isMilestone || day.dayIndex === 3 || day.dayIndex === 7);
    const className = this.resolveClassName();
    const catchupCost = day.catchupCostGold ?? this.state.catchupCostGold;
    const isBusy = this.state.claimingDay === day.dayIndex;

    const itemChips = day.items
      .map((item) => {
        const preview = resolveItemPreview(item.defId, item.label, item.rarity);
        const qtySuffix = item.qty > 1 || !preview.isEquipment ? ` x${item.qty}` : "";
        const enhSuffix = item.enhanceLevel && item.enhanceLevel > 0 ? ` +${item.enhanceLevel}` : "";
        return `
          <div
            class="px-lo-attach-chip"
            data-review-def="${escapeHtml(preview.defId)}"
            style="border-color:${escapeHtml(preview.color)}"
          >
            <span class="px-lo-tier-tag" style="color:${escapeHtml(preview.color)}">${escapeHtml(preview.tierBadge)}</span>
            <span style="color:${escapeHtml(preview.color)}">${escapeHtml(preview.name)}${escapeHtml(enhSuffix)}${escapeHtml(qtySuffix)}</span>
          </div>
        `;
      })
      .join("");

    let actionBtn = "";
    if (day.status === "available") {
      const disabled = Boolean(this.state.isGuest || isBusy);
      actionBtn = `
        <button
          type="button"
          class="px-lo-btn ${disabled ? "disabled" : "good"}"
          data-att-claim="${day.dayIndex}"
          ${disabled ? "disabled" : ""}
        >
          ${isBusy ? "Đang nhận..." : "🎁 Điểm Danh"}
        </button>
      `;
    } else if (day.status === "catchup_available") {
      const disabled = Boolean(this.state.isGuest || isBusy);
      actionBtn = `
        <button
          type="button"
          class="px-lo-btn ${disabled ? "disabled" : "gold"}"
          data-att-catchup="${day.dayIndex}"
          ${disabled ? "disabled" : ""}
        >
          ↺ Bù (${catchupCost} G)
        </button>
      `;
    } else if (day.status === "claimed") {
      actionBtn = `
        <button type="button" class="px-lo-btn disabled" disabled>
          ${day.claimedDateUtc7 ? `✓ Đã nhận (${escapeHtml(day.claimedDateUtc7)})` : "✓ Đã nhận"}
        </button>
      `;
    } else {
      actionBtn = `
        <button type="button" class="px-lo-btn disabled" disabled>
          🔒 Chưa mở (00:00 UTC+7)
        </button>
      `;
    }

    const milestoneBanner = isMilestone
      ? `<div class="px-lo-pill purple" style="font-size:11px">★ Thưởng Class ${escapeHtml(className)}${day.classPreviewNote ? ` · ${escapeHtml(day.classPreviewNote)}` : ""}</div>`
      : "";

    return `
      <div
        class="px-lo-att-day day-${day.dayIndex} status-${day.status}"
        data-att-day="${day.dayIndex}"
      >
        <div style="display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
            <span style="font-weight:700;font-size:14px;color:${isMilestone ? "#ffe066" : "#edf2ff"}">
              ${escapeHtml(day.title || `Ngày ${day.dayIndex}`)}
            </span>
            <span class="px-lo-pill ${badge.pillClass}">${badge.label}</span>
          </div>
          ${milestoneBanner}
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${day.gold > 0 ? `<span class="px-lo-pill gold">🪙 ${escapeHtml(formatGoldVi(day.gold))}</span>` : ""}
            ${itemChips}
          </div>
        </div>
        ${actionBtn}
      </div>
    `;
  }

  private renderGiftCodeQuickPanel(): string {
    const fb = this.state.giftCodeFeedback;
    const busy = Boolean(this.state.giftCodeBusy);
    const disabled = Boolean(this.state.isGuest || busy);

    const feedbackHtml = fb
      ? `
        <div id="att-giftcode-feedback" class="px-lo-banner ${escapeHtml(fb.kind)}" role="status">
          <span>${escapeHtml(fb.message)}</span>
          ${
            fb.kind === "success" && this.callbacks.onOpenMailbox
              ? `<button type="button" id="btn-att-open-mail-from-code" class="px-lo-btn good">📬 Mở Hòm Thư</button>`
              : ""
          }
        </div>
      `
      : "";

    return `
      <div class="px-lo-giftcode-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span style="font-weight:700;color:#ffe066;font-size:13.5px">🎟 ĐỔI NHANH GIFT CODE</span>
          ${
            this.callbacks.onOpenEventGiftCode
              ? `<button type="button" id="btn-att-goto-events" class="px-lo-btn primary">🎉 Mở Sự Kiện &amp; Kho Quà</button>`
              : ""
          }
        </div>
        <div class="px-lo-giftcode-row">
          <input
            type="text"
            id="att-giftcode-input"
            class="px-lo-input"
            placeholder="Nhập mã quà tặng (VD: PIXTEL2026)"
            value="${escapeHtml(this.state.giftCodeInputValue ?? "")}"
            ${disabled ? "disabled" : ""}
          />
          <button
            type="button"
            id="btn-att-giftcode-submit"
            class="px-lo-btn ${disabled ? "disabled" : "gold"}"
            ${disabled ? "disabled" : ""}
          >
            ${busy ? "Đang kiểm tra..." : "🎁 Đổi Mã"}
          </button>
        </div>
        ${feedbackHtml}
      </div>
    `;
  }

  render(): void {
    const className = this.resolveClassName();
    const bannerHtml = this.state.banner
      ? `<div id="att-banner" class="px-lo-banner ${escapeHtml(this.state.banner.kind)}" role="status"><span>${escapeHtml(this.state.banner.message)}</span></div>`
      : "";
    const guestNote = this.state.isGuest
      ? `<div class="px-lo-banner warning"><span>🔒 Chế độ Khách chỉ xem trước lịch điểm danh. Đăng nhập tài khoản để nhận thưởng vào Hòm Thư!</span></div>`
      : "";

    const gridHtml =
      this.state.days.length > 0
        ? `<div class="px-lo-att-grid">${this.state.days.map((d) => this.renderDayCard(d)).join("")}</div>`
        : `<div class="px-lo-empty-state">Đang tải bảng điểm danh 7 ngày từ máy chủ UTC+7...</div>`;

    this.root.innerHTML = `
      <div class="px-lo-modal" role="dialog" aria-label="Điểm Danh 7 Ngày">
        <div class="px-lo-header">
          <div class="px-lo-title-wrap">
            <span class="px-lo-title">📅 ĐIỂM DANH TÂN THỦ 7 NGÀY</span>
            <span class="px-lo-pill cyan" id="att-server-date">🕒 UTC+7: ${escapeHtml(this.state.serverDateUtc7)}</span>
            <span class="px-lo-pill purple">⚔ Class: ${escapeHtml(className)}</span>
            <span class="px-lo-pill gold">🪙 ${escapeHtml(formatGoldVi(this.state.playerGold))}</span>
          </div>
          <div class="px-lo-header-actions">
            ${
              this.callbacks.onOpenMailbox
                ? `<button type="button" id="btn-att-open-mailbox" class="px-lo-btn primary">📬 Hòm Thư</button>`
                : ""
            }
            <button type="button" id="btn-close-attendance" class="px-lo-btn warn">✕ Đóng</button>
          </div>
        </div>
        <div class="px-lo-body">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:#aab4cf">
            <span>Ngày hiệu lực máy chủ: <b style="color:#4be8ff">${escapeHtml(this.state.serverDateUtc7)}</b> (${escapeHtml(this.state.serverTimeUtc7Label ?? "Reset 00:00 Asia/Ho_Chi_Minh")})</span>
            <span>Đang mở tới: <b style="color:#44ee88">Ngày ${this.state.unlockedDayIndex}/7</b> · Quà gửi thẳng vào Hòm Thư an toàn</span>
          </div>
          ${guestNote}
          ${bannerHtml}
          ${this.renderCatchupPrompt()}
          ${gridHtml}
          ${this.renderGiftCodeQuickPanel()}
        </div>
      </div>
    `;

    this.bindEvents();
  }

  private bindEvents(): void {
    this.root.querySelector("#btn-close-attendance")?.addEventListener("click", () => {
      this.hide();
      this.callbacks.onClose?.();
    });

    this.root.querySelector("#btn-att-open-mailbox")?.addEventListener("click", () => {
      this.callbacks.onOpenMailbox?.();
    });

    this.root.querySelector("#btn-att-open-mail-from-code")?.addEventListener("click", () => {
      this.callbacks.onOpenMailbox?.();
    });

    this.root.querySelector("#btn-att-goto-events")?.addEventListener("click", () => {
      this.callbacks.onOpenEventGiftCode?.();
    });

    this.root.querySelectorAll("[data-att-claim]").forEach((el) => {
      el.addEventListener("click", () => {
        const raw = readElementAttr(el, "data-att-claim");
        const dayIndex = raw ? Number(raw) : 0;
        if (!dayIndex || this.state.isGuest) return;
        void this.callbacks.onClaimDay?.(dayIndex, "daily");
      });
    });

    this.root.querySelectorAll("[data-att-catchup]").forEach((el) => {
      el.addEventListener("click", () => {
        const raw = readElementAttr(el, "data-att-catchup");
        const dayIndex = raw ? Number(raw) : 0;
        if (!dayIndex || this.state.isGuest) return;
        this.state = { ...this.state, pendingCatchupDay: dayIndex };
        this.render();
      });
    });

    this.root.querySelector("#btn-att-cancel-catchup")?.addEventListener("click", () => {
      this.state = { ...this.state, pendingCatchupDay: null };
      this.render();
    });

    this.root.querySelector("#btn-att-confirm-catchup")?.addEventListener("click", (ev) => {
      const btn = ev.currentTarget as Element;
      const raw = readElementAttr(btn, "data-att-confirm-catchup");
      const dayIndex = raw ? Number(raw) : this.state.pendingCatchupDay ?? 0;
      if (!dayIndex || this.state.isGuest) return;
      this.state = { ...this.state, pendingCatchupDay: null };
      this.render();
      void this.callbacks.onClaimDay?.(dayIndex, "catchup");
    });

    const inputEl = this.root.querySelector("#att-giftcode-input") as HTMLInputElement | null;
    inputEl?.addEventListener("input", () => {
      this.state.giftCodeInputValue = inputEl.value;
    });

    this.root.querySelector("#btn-att-giftcode-submit")?.addEventListener("click", () => {
      if (this.state.isGuest || this.state.giftCodeBusy) return;
      const code = (inputEl?.value ?? this.state.giftCodeInputValue ?? "").trim().toUpperCase();
      this.state.giftCodeInputValue = code;
      void this.callbacks.onRedeemGiftCode?.(code);
    });
  }
}
