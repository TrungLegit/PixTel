import type { InfusableElement, Rarity, StatBonus } from "../data/types";
import {
  createStandaloneModalShell,
  ensureLiveOpsStyles,
  escapeHtml,
  formatCountdownVi,
  formatGoldVi,
  readElementAttr,
  resolveItemPreview,
} from "./liveOpsStyles";

export const MAILBOX_FULL_BAG_WARNING =
  "Túi đầy! Vật phẩm chưa nhận vẫn an toàn trong Hòm Thư.";

export interface MailAttachmentItem {
  defId: string;
  qty: number;
  enhanceLevel?: number;
  infusedElement?: InfusableElement;
  bonusStats?: StatBonus;
  uid?: string;
  name?: string;
  rarity?: Rarity;
}

export interface MailEntryView {
  id: string;
  sourceKind: string;
  sourceRef?: string;
  title: string;
  body: string;
  gold: number;
  items: MailAttachmentItem[];
  claimedAttachmentIndices: number[];
  goldClaimed: boolean;
  readAt: string | null;
  claimedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface MailboxBannerState {
  kind: "partial_claim" | "full_bag" | "error" | "success" | "info";
  message: string;
  mailId?: string;
}

export interface MailboxModalState {
  isGuest?: boolean;
  mails: MailEntryView[];
  selectedMailId?: string | null;
  nowMs?: number;
  bagUsed?: number;
  bagCapacity?: number;
  loading?: boolean;
  claimingMailId?: string | null;
  claimingAll?: boolean;
  banner?: MailboxBannerState | null;
}

export interface MailboxModalCallbacks {
  onClose?: () => void;
  onRefresh?: () => void | Promise<void>;
  onSelectMail?: (mailId: string) => void | Promise<void>;
  onMarkRead?: (mailId: string) => void | Promise<void>;
  onClaimMail?: (mailId: string) => void | Promise<void>;
  onClaimAll?: () => void | Promise<void>;
}

export interface MailboxModalOptions {
  root?: HTMLElement | null;
  initialState?: Partial<MailboxModalState>;
  callbacks?: MailboxModalCallbacks;
}

const SOURCE_KIND_LABELS: Record<string, string> = {
  attendance: "Điểm Danh",
  event: "Sự Kiện",
  giftcode: "Gift Code",
  compensation: "Bồi Thường",
  system: "Hệ Thống",
};

function hasRemainingGold(mail: MailEntryView): boolean {
  return mail.gold > 0 && !mail.goldClaimed;
}

function getUnclaimedItemIndices(mail: MailEntryView): number[] {
  const claimedSet = new Set(mail.claimedAttachmentIndices);
  const indices: number[] = [];
  for (let i = 0; i < mail.items.length; i++) {
    if (!claimedSet.has(i)) indices.push(i);
  }
  return indices;
}

function isMailFullyClaimed(mail: MailEntryView): boolean {
  if (mail.claimedAt) return true;
  return !hasRemainingGold(mail) && getUnclaimedItemIndices(mail).length === 0;
}

function isMailPartiallyClaimed(mail: MailEntryView): boolean {
  if (isMailFullyClaimed(mail)) return false;
  return mail.goldClaimed || mail.claimedAttachmentIndices.length > 0;
}

function isMailExpired(mail: MailEntryView, nowMs: number): boolean {
  return formatCountdownVi(mail.expiresAt, nowMs).expired;
}

function isMailClaimable(mail: MailEntryView, nowMs: number): boolean {
  if (isMailExpired(mail, nowMs)) return false;
  return !isMailFullyClaimed(mail);
}

/**
 * PIXTEL Phase 7 Persistent Mailbox Modal (Hòm Thư):
 * - Unread badges, expiry countdowns, gold & item attachments (`data-review-def`)
 * - Single-mail `Nhận Quà` and batch `Nhận Tất Cả` actions
 * - Explicit partial-claim / full-bag safety warning banner
 */
export class MailboxModalUI {
  private readonly root: HTMLElement;
  private readonly ownedRoot: boolean;
  private callbacks: MailboxModalCallbacks;
  private state: MailboxModalState;
  private visible = false;

  constructor(options: MailboxModalOptions = {}) {
    const shell = createStandaloneModalShell({
      root: options.root,
      modalId: "modal-mailbox",
    });
    this.root = shell.root;
    this.ownedRoot = shell.ownedRoot;
    this.callbacks = options.callbacks ?? {};
    this.state = {
      isGuest: false,
      mails: [],
      selectedMailId: null,
      nowMs: Date.now(),
      bagUsed: 0,
      bagCapacity: 40,
      loading: false,
      claimingMailId: null,
      claimingAll: false,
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

  setCallbacks(callbacks: MailboxModalCallbacks): void {
    this.callbacks = callbacks;
  }

  setState(next: Partial<MailboxModalState>): void {
    this.state = { ...this.state, ...next };
    if (
      this.state.selectedMailId &&
      !this.state.mails.some((m) => m.id === this.state.selectedMailId)
    ) {
      this.state.selectedMailId = this.state.mails[0]?.id ?? null;
    }
    this.render();
  }

  getState(): MailboxModalState {
    return this.state;
  }

  showPartialClaimWarning(customMessage?: string, mailId?: string): void {
    const message = customMessage?.includes(MAILBOX_FULL_BAG_WARNING)
      ? customMessage
      : customMessage
        ? `${MAILBOX_FULL_BAG_WARNING} ${customMessage}`
        : MAILBOX_FULL_BAG_WARNING;
    this.setState({
      banner: {
        kind: "partial_claim",
        message,
        mailId,
      },
    });
  }

  show(nextState?: Partial<MailboxModalState>): void {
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

  private resolveSelectedMail(): MailEntryView | null {
    if (this.state.mails.length === 0) return null;
    if (this.state.selectedMailId) {
      const found = this.state.mails.find((m) => m.id === this.state.selectedMailId);
      if (found) return found;
    }
    return this.state.mails[0] ?? null;
  }

  private renderWarningBanner(nowMs: number): string {
    const banner = this.state.banner;
    const bagFull =
      typeof this.state.bagUsed === "number" &&
      typeof this.state.bagCapacity === "number" &&
      this.state.bagUsed >= this.state.bagCapacity;
    const hasUnclaimedItems = this.state.mails.some(
      (m) => !isMailExpired(m, nowMs) && getUnclaimedItemIndices(m).length > 0
    );

    if (banner) {
      const needsSafeText =
        (banner.kind === "partial_claim" || banner.kind === "full_bag") &&
        !banner.message.includes(MAILBOX_FULL_BAG_WARNING);
      const displayMsg = needsSafeText
        ? `${MAILBOX_FULL_BAG_WARNING} ${banner.message}`
        : banner.message;
      return `
        <div id="mailbox-banner" class="px-lo-banner ${escapeHtml(banner.kind)}" role="status">
          <span>${escapeHtml(displayMsg)}</span>
        </div>
      `;
    }

    if (bagFull && hasUnclaimedItems) {
      return `
        <div id="mailbox-banner" class="px-lo-banner full_bag" role="status">
          <span>⚠ ${escapeHtml(MAILBOX_FULL_BAG_WARNING)} (${this.state.bagUsed}/${this.state.bagCapacity} ô)</span>
        </div>
      `;
    }

    return "";
  }

  private renderMailCard(mail: MailEntryView, selectedId: string | null, nowMs: number): string {
    const isUnread = !mail.readAt;
    const isSelected = mail.id === selectedId;
    const countdown = formatCountdownVi(mail.expiresAt, nowMs);
    const fullyClaimed = isMailFullyClaimed(mail);
    const partial = isMailPartiallyClaimed(mail);
    const sourceLabel = SOURCE_KIND_LABELS[mail.sourceKind] ?? mail.sourceKind;
    const remainingItems = getUnclaimedItemIndices(mail).length;

    const statusBadge = countdown.expired
      ? `<span class="px-lo-pill red">Hết hạn</span>`
      : fullyClaimed
        ? `<span class="px-lo-pill">Đã nhận</span>`
        : partial
          ? `<span class="px-lo-pill gold">Còn ${remainingItems} món</span>`
          : `<span class="px-lo-pill green">Có quà</span>`;

    const cardClasses = [
      "px-lo-mail-card",
      isUnread ? "unread" : "",
      isSelected ? "selected" : "",
      countdown.expired ? "expired" : "",
    ]
      .filter(Boolean)
      .join(" ");

    return `
      <button type="button" class="${cardClasses}" data-mail-select="${escapeHtml(mail.id)}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;width:100%;flex-wrap:wrap">
          <span style="font-weight:700;font-size:13px;color:#edf2ff">
            ${isUnread ? `<span class="px-lo-pill cyan" data-unread-badge="true">CHƯA ĐỌC</span> ` : ""}
            ${escapeHtml(mail.title)}
          </span>
          ${statusBadge}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;width:100%;font-size:11.5px;color:#aab4cf;flex-wrap:wrap">
          <span>[${escapeHtml(sourceLabel)}]${mail.gold > 0 ? ` · ${formatGoldVi(mail.gold)}` : ""}${mail.items.length > 0 ? ` · ${mail.items.length} vật phẩm` : ""}</span>
          <span style="color:${countdown.expired ? "#ff7a92" : countdown.urgent ? "#ffe066" : "#aab4cf"}">${escapeHtml(countdown.text)}</span>
        </div>
      </button>
    `;
  }

  private renderAttachmentChip(mail: MailEntryView, item: MailAttachmentItem, index: number): string {
    const claimed = mail.claimedAttachmentIndices.includes(index);
    const preview = resolveItemPreview(item.defId, item.name, item.rarity);
    const enhLabel = item.enhanceLevel && item.enhanceLevel > 0 ? ` +${item.enhanceLevel}` : "";
    const qtyLabel = item.qty > 1 || !preview.isEquipment ? ` x${item.qty}` : "";
    const uidAttr = item.uid ? ` data-review-uid="${escapeHtml(item.uid)}"` : "";
    return `
      <div
        class="px-lo-attach-chip ${claimed ? "is-claimed" : ""}"
        data-review-def="${escapeHtml(preview.defId)}"${uidAttr}
        style="border-color:${escapeHtml(preview.color)}"
      >
        <span class="px-lo-tier-tag" style="color:${escapeHtml(preview.color)}">${escapeHtml(preview.tierBadge)}</span>
        <span style="color:${escapeHtml(preview.color)}">${escapeHtml(preview.name)}${escapeHtml(enhLabel)}${escapeHtml(qtyLabel)}</span>
        <span style="font-size:11px;color:${claimed ? "#44ee88" : "#ffe066"}">${claimed ? "✓ Đã nhận" : "Chưa nhận"}</span>
      </div>
    `;
  }

  private renderDetailPane(mail: MailEntryView | null, nowMs: number): string {
    if (!mail) {
      return `
        <div class="px-lo-empty-state">
          Chọn một thư ở danh sách bên trái để xem chi tiết và nhận quà.
        </div>
      `;
    }

    const countdown = formatCountdownVi(mail.expiresAt, nowMs);
    const claimable = isMailClaimable(mail, nowMs);
    const isBusy = this.state.claimingAll || this.state.claimingMailId === mail.id;
    const disableClaim = this.state.isGuest || !claimable || isBusy;
    const sourceLabel = SOURCE_KIND_LABELS[mail.sourceKind] ?? mail.sourceKind;
    const partial = isMailPartiallyClaimed(mail);

    const goldChip =
      mail.gold > 0
        ? `
          <div class="px-lo-attach-chip ${mail.goldClaimed ? "is-claimed" : ""}" style="border-color:#ffe066">
            <span style="color:#ffe066">🪙 ${escapeHtml(formatGoldVi(mail.gold))}</span>
            <span style="font-size:11px;color:${mail.goldClaimed ? "#44ee88" : "#ffe066"}">${mail.goldClaimed ? "✓ Đã nhận" : "Chưa nhận"}</span>
          </div>
        `
        : "";

    const itemChips = mail.items.map((item, idx) => this.renderAttachmentChip(mail, item, idx)).join("");

    return `
      <div class="px-lo-mail-detail" data-selected-mail="${escapeHtml(mail.id)}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
          <div>
            <div style="font-size:15px;font-weight:700;color:#ffe066">${escapeHtml(mail.title)}</div>
            <div style="font-size:12px;color:#aab4cf">Nguồn: ${escapeHtml(sourceLabel)} · Hạn: <b style="color:${countdown.expired ? "#ff7a92" : "#4be8ff"}">${escapeHtml(countdown.text)}</b></div>
          </div>
          ${!mail.readAt ? `<span class="px-lo-pill cyan">MỚI</span>` : ""}
        </div>

        <div style="padding:8px 10px;background:#0e1220;border:2px solid #2b324f;font-size:13px;line-height:1.5;color:#edf2ff">
          ${escapeHtml(mail.body)}
        </div>

        <div class="px-lo-section-hdr">
          <span>PHẦN THƯỞNG ĐÍNH KÈM</span>
          ${partial ? `<span style="color:#ffaa33;font-size:11.5px">Đã nhận một phần · Vật phẩm còn lại được giữ an toàn</span>` : ""}
        </div>

        <div class="px-lo-mail-attach-list">
          ${goldChip || itemChips ? `${goldChip}${itemChips}` : `<span style="font-size:12.5px;color:#aab4cf">Thư thông báo không kèm vật phẩm.</span>`}
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:4px">
          ${
            !mail.readAt && !this.state.isGuest
              ? `<button type="button" class="px-lo-btn" data-mark-read="${escapeHtml(mail.id)}">✓ Đánh Dấu Đã Đọc</button>`
              : ""
          }
          <button
            type="button"
            id="btn-mail-claim-one"
            class="px-lo-btn ${disableClaim ? "disabled" : "good"}"
            data-claim-mail="${escapeHtml(mail.id)}"
            ${disableClaim ? "disabled" : ""}
          >
            ${
              this.state.claimingMailId === mail.id
                ? "Đang nhận..."
                : countdown.expired
                  ? "Đã Hết Hạn"
                  : isMailFullyClaimed(mail)
                    ? "Đã Nhận Hết"
                    : "🎁 Nhận Quà"
            }
          </button>
        </div>
      </div>
    `;
  }

  render(): void {
    const nowMs = this.state.nowMs ?? Date.now();
    const unreadCount = this.state.mails.filter((m) => !m.readAt).length;
    const claimableCount = this.state.mails.filter((m) => isMailClaimable(m, nowMs)).length;
    const selectedMail = this.resolveSelectedMail();
    const disableClaimAll =
      Boolean(this.state.isGuest) ||
      Boolean(this.state.loading) ||
      Boolean(this.state.claimingAll) ||
      claimableCount === 0;

    const bagInfo =
      typeof this.state.bagUsed === "number" && typeof this.state.bagCapacity === "number"
        ? `<span class="px-lo-pill ${this.state.bagUsed >= this.state.bagCapacity ? "red" : "cyan"}">🎒 Túi: ${this.state.bagUsed}/${this.state.bagCapacity}</span>`
        : "";

    const bodyHtml = this.state.isGuest
      ? `
        <div class="px-lo-guest-box">
          <div style="font-size:15px;font-weight:700;color:#ffe066;margin-bottom:6px">🔒 HÒM THƯ CẦN TÀI KHOẢN PIXTEL</div>
          <div>Bạn đang ở chế độ Khách (Guest). Đăng nhập tài khoản PixTel ở màn hình chính để nhận thư Điểm Danh, Sự Kiện và Gift Code xuyên thiết bị.</div>
        </div>
      `
      : this.state.mails.length === 0
        ? `
          <div class="px-lo-empty-state">
            ${
              this.state.loading
                ? "Đang tải hòm thư từ máy chủ..."
                : "📭 Hòm thư đang trống. Quà Điểm Danh 7 Ngày, Sự Kiện và Gift Code sẽ được gửi về đây!"
            }
          </div>
        `
        : `
          <div class="px-lo-mail-layout">
            <div class="px-lo-mail-list">
              ${this.state.mails.map((m) => this.renderMailCard(m, selectedMail?.id ?? null, nowMs)).join("")}
            </div>
            ${this.renderDetailPane(selectedMail, nowMs)}
          </div>
        `;

    this.root.innerHTML = `
      <div class="px-lo-modal" role="dialog" aria-label="Hòm Thư PixTel">
        <div class="px-lo-header">
          <div class="px-lo-title-wrap">
            <span class="px-lo-title">📬 HÒM THƯ</span>
            <span class="px-lo-pill ${unreadCount > 0 ? "cyan" : ""}" id="mailbox-unread-pill">${unreadCount} chưa đọc</span>
            ${bagInfo}
          </div>
          <div class="px-lo-header-actions">
            <button type="button" id="btn-mailbox-refresh" class="px-lo-btn" ${this.state.loading ? "disabled" : ""}>↻ Làm Mới</button>
            <button
              type="button"
              id="btn-mailbox-claim-all"
              class="px-lo-btn ${disableClaimAll ? "disabled" : "gold"}"
              ${disableClaimAll ? "disabled" : ""}
            >
              ${this.state.claimingAll ? "Đang nhận..." : `🎁 Nhận Tất Cả (${claimableCount})`}
            </button>
            <button type="button" id="btn-close-mailbox" class="px-lo-btn warn">✕ Đóng</button>
          </div>
        </div>
        <div class="px-lo-body">
          ${this.renderWarningBanner(nowMs)}
          ${bodyHtml}
        </div>
      </div>
    `;

    this.bindEvents();
  }

  private bindEvents(): void {
    this.root.querySelector("#btn-close-mailbox")?.addEventListener("click", () => {
      this.hide();
      this.callbacks.onClose?.();
    });

    this.root.querySelector("#btn-mailbox-refresh")?.addEventListener("click", () => {
      void this.callbacks.onRefresh?.();
    });

    this.root.querySelector("#btn-mailbox-claim-all")?.addEventListener("click", () => {
      if (this.state.isGuest || this.state.claimingAll) return;
      void this.callbacks.onClaimAll?.();
    });

    this.root.querySelectorAll("[data-mail-select]").forEach((el) => {
      el.addEventListener("click", () => {
        const mailId = readElementAttr(el, "data-mail-select");
        if (!mailId) return;
        const target = this.state.mails.find((m) => m.id === mailId);
        this.state = { ...this.state, selectedMailId: mailId };
        this.render();
        void this.callbacks.onSelectMail?.(mailId);
        if (target && !target.readAt) {
          void this.callbacks.onMarkRead?.(mailId);
        }
      });
    });

    this.root.querySelectorAll("[data-mark-read]").forEach((el) => {
      el.addEventListener("click", () => {
        const mailId = readElementAttr(el, "data-mark-read");
        if (mailId) void this.callbacks.onMarkRead?.(mailId);
      });
    });

    this.root.querySelectorAll("[data-claim-mail]").forEach((el) => {
      el.addEventListener("click", () => {
        const mailId = readElementAttr(el, "data-claim-mail");
        if (!mailId || this.state.isGuest) return;
        void this.callbacks.onClaimMail?.(mailId);
      });
    });
  }
}
