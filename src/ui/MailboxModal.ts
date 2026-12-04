import { ITEMS, RARITY_INFO } from "../data/items";
import type { InfusableElement, Rarity, StatBonus } from "../data/types";
import { drawItemIcon } from "../graphics/itemIcons";
import { sfx } from "../audio/chiptuneSynth";
import type { PixTelOpenWorldGame } from "../game";
import type {
  MailAttachment,
  MailboxClaimLogEntry,
  MailboxMessage,
  MailType,
} from "../net/mailboxTypes";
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

const MAIL_TYPE_META: Record<MailType, { label: string; color: string; icon: string }> = {
  system: { label: "HỆ THỐNG", color: "#5ef2ff", icon: "✉" },
  admin: { label: "GM / ADMIN", color: "#ff88d1", icon: "👑" },
  reward: { label: "PHẦN THƯỞNG", color: "#ffe066", icon: "🎁" },
  event: { label: "SỰ KIỆN", color: "#6effa8", icon: "★" },
  gift_code: { label: "GIFT CODE", color: "#c27aff", icon: "🎟" },
  trade_recovery: { label: "KHÔI PHỤC", color: "#ffaa44", icon: "🛡" },
  checkin: { label: "ĐIỂM DANH", color: "#7cc8ff", icon: "📅" },
};

function isGameInstance(arg: unknown): arg is PixTelOpenWorldGame {
  return Boolean(arg && typeof arg === "object" && "saveSys" in arg && "setModal" in arg);
}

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

function formatDateTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatRemainingTime(expiresIso: string): { text: string; urgent: boolean } {
  const diffMs = Date.parse(expiresIso) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return { text: "Đã hết hạn", urgent: true };
  const totalHours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return { text: `Còn lại: ${days}N ${hours}G`, urgent: days <= 1 };
  const mins = Math.max(1, Math.floor((diffMs % 3_600_000) / 60_000));
  return { text: `Còn lại: ${hours}G ${mins}P`, urgent: true };
}

function hasUnclaimed(mail: MailboxMessage): boolean {
  if (mail.claimedAt) return false;
  return mail.attachments.some((a) => !a.claimed);
}

function attachmentLabel(att: MailAttachment): { name: string; color: string; qtyText: string } {
  if (att.kind === "currency") {
    if (att.currency === "gold") {
      return { name: "Vàng (Gold)", color: "#ffe066", qtyText: `${att.amount.toLocaleString("en-US")}G` };
    }
    return { name: "Mảnh Lăng Kính", color: "#c27aff", qtyText: `x${att.amount}` };
  }
  const def = ITEMS[att.defId];
  const rarityColor = def ? RARITY_INFO[def.rarity]?.color ?? "#d8e0ff" : "#d8e0ff";
  const enh = att.enhanceLevel ? ` +${att.enhanceLevel}` : "";
  return {
    name: def ? `${def.name}${enh}` : att.defId,
    color: rarityColor,
    qtyText: `x${att.qty}`,
  };
}

/**
 * Unified 16-Bit Mailbox Modal [L]:
 * Supports BOTH:
 * 1) `new MailboxModalUI(options: MailboxModalOptions)` (Phase 7 LiveOps controller & DOM tests)
 * 2) `new MailboxModalUI(game: PixTelOpenWorldGame)` (Phase A static DOM shell & admin/history view)
 */
export class MailboxModalUI {
  private readonly root: HTMLElement;
  private readonly ownedRoot: boolean;
  private readonly game: PixTelOpenWorldGame | null = null;
  private callbacks: MailboxModalCallbacks = {};
  private state: MailboxModalState;
  private visible = false;

  // Legacy Phase A static shell references (populated only in game mode)
  private bannerEl: HTMLElement | null = null;
  private listEl: HTMLElement | null = null;
  private detailEl: HTMLElement | null = null;
  private historyEl: HTMLElement | null = null;
  private inboxWrapEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private tabInboxBtn: HTMLButtonElement | null = null;
  private tabHistoryBtn: HTMLButtonElement | null = null;
  private btnClaimAll: HTMLButtonElement | null = null;
  private btnDeleteRead: HTMLButtonElement | null = null;
  private btnClaim: HTMLButtonElement | null = null;
  private btnClaimDelete: HTMLButtonElement | null = null;
  private btnDeleteOne: HTMLButtonElement | null = null;

  private activeTab: "inbox" | "history" = "inbox";
  private messages: MailboxMessage[] = [];
  private history: MailboxClaimLogEntry[] = [];
  private selectedId: string | null = null;
  private maxMessages = 200;
  private retentionDays = 14;
  private loading = false;
  private busy = false;
  private errorMsg: string | null = null;
  private feedback: { tone: "good" | "warn" | "info"; text: string; showBagAction?: boolean } | null = null;

  constructor(gameOrOptions: PixTelOpenWorldGame | MailboxModalOptions = {}) {
    if (isGameInstance(gameOrOptions)) {
      this.game = gameOrOptions;
      this.ownedRoot = false;
      this.root = document.getElementById("modal-mailbox")!;
      this.state = {
        isGuest: gameOrOptions.saveSys.isGuestMode,
        mails: [],
        selectedMailId: null,
        nowMs: Date.now(),
        bagUsed: 0,
        bagCapacity: 40,
        loading: false,
        claimingMailId: null,
        claimingAll: false,
        banner: null,
      };
      this.initGameShell();
      return;
    }

    const options = gameOrOptions ?? {};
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

  private initGameShell(): void {
    const game = this.game!;
    this.bannerEl = document.getElementById("mailbox-retention-banner");
    this.listEl = document.getElementById("mailbox-list");
    this.detailEl = document.getElementById("mailbox-detail");
    this.historyEl = document.getElementById("mailbox-history");
    this.inboxWrapEl = document.getElementById("mailbox-inbox-layout");
    this.statusEl = document.getElementById("mailbox-feedback");
    this.tabInboxBtn = document.getElementById("btn-mailbox-tab-inbox") as HTMLButtonElement | null;
    this.tabHistoryBtn = document.getElementById("btn-mailbox-tab-history") as HTMLButtonElement | null;
    this.btnClaimAll = document.getElementById("btn-mailbox-claim-all") as HTMLButtonElement | null;
    this.btnDeleteRead = document.getElementById("btn-mailbox-delete-read") as HTMLButtonElement | null;
    this.btnClaim = document.getElementById("btn-mailbox-claim") as HTMLButtonElement | null;
    this.btnClaimDelete = document.getElementById("btn-mailbox-claim-delete") as HTMLButtonElement | null;
    this.btnDeleteOne = document.getElementById("btn-mailbox-delete-one") as HTMLButtonElement | null;

    document.getElementById("btn-close-mailbox")?.addEventListener("click", () => {
      sfx.playUiClick();
      game.setModal(null);
    });
    document.getElementById("btn-mailbox-refresh")?.addEventListener("click", () => {
      sfx.playUiClick();
      void this.refresh();
    });
    this.tabInboxBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      this.activeTab = "inbox";
      this.render();
    });
    this.tabHistoryBtn?.addEventListener("click", () => {
      sfx.playUiClick();
      this.activeTab = "history";
      this.render();
    });
    this.btnClaimAll?.addEventListener("click", () => {
      void this.handleClaimAll();
    });
    this.btnDeleteRead?.addEventListener("click", () => {
      void this.handleDeleteRead();
    });
    this.btnClaim?.addEventListener("click", () => {
      void this.handleClaimSelected(false);
    });
    this.btnClaimDelete?.addEventListener("click", () => {
      void this.handleClaimSelected(true);
    });
    this.btnDeleteOne?.addEventListener("click", () => {
      void this.handleDeleteSelected();
    });
  }

  getRoot(): HTMLElement {
    return this.root;
  }

  isVisible(): boolean {
    if (this.game) {
      return !this.root.classList.contains("hidden");
    }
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
    if (this.game) {
      this.visible = true;
      this.root.classList.remove("hidden");
      this.feedback = null;
      this.errorMsg = null;
      void this.refresh();
      return;
    }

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
    } else if (!this.game) {
      this.root.innerHTML = "";
    }
  }

  async refresh(): Promise<void> {
    if (!this.game) {
      await this.callbacks.onRefresh?.();
      return;
    }
    if (!this.game.mailboxClient || this.game.saveSys.isGuestMode) {
      this.loading = false;
      this.messages = [];
      this.history = [];
      this.errorMsg = null;
      this.render();
      return;
    }
    this.loading = true;
    this.errorMsg = null;
    this.render();
    try {
      const data = await this.game.mailboxClient.list();
      this.messages = data.messages;
      this.history = data.history;
      this.maxMessages = data.maxMessages;
      this.retentionDays = data.retentionDays;
      this.game.updateMailboxBadge?.(data.unreadCount, data.unclaimedCount);
      if (!this.selectedId || !this.messages.some((m) => m.id === this.selectedId)) {
        this.selectedId = this.messages[0]?.id ?? null;
      }
      if (this.selectedId) {
        const selected = this.messages.find((m) => m.id === this.selectedId);
        if (selected && !selected.isRead) {
          void this.markSelectedRead(selected.id);
        }
      }
    } catch (error) {
      this.errorMsg = error instanceof Error ? error.message : "Không thể tải Hòm Thư.";
    } finally {
      this.loading = false;
      this.render();
    }
  }

  // =========================================================================
  // Phase 7 Options Mode Render & Handlers
  // =========================================================================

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
          <span style="font-weight:700;font-size:14px;color:#edf2ff">
            ${isUnread ? `<span class="px-lo-pill cyan" data-unread-badge="true">CHƯA ĐỌC</span> ` : ""}
            ${escapeHtml(mail.title)}
          </span>
          ${statusBadge}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;width:100%;font-size:12px;color:#aab4cf;flex-wrap:wrap">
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
        <span style="font-size:12px;color:${claimed ? "#44ee88" : "#ffe066"}">${claimed ? "✓ Đã nhận" : "Chưa nhận"}</span>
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
            <span style="font-size:12px;color:${mail.goldClaimed ? "#44ee88" : "#ffe066"}">${mail.goldClaimed ? "✓ Đã nhận" : "Chưa nhận"}</span>
          </div>
        `
        : "";

    const itemChips = mail.items.map((item, idx) => this.renderAttachmentChip(mail, item, idx)).join("");

    return `
      <div class="px-lo-mail-detail" data-selected-mail="${escapeHtml(mail.id)}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
          <div>
            <div style="font-size:16px;font-weight:700;color:#ffe066">${escapeHtml(mail.title)}</div>
            <div style="font-size:12px;color:#aab4cf">Nguồn: ${escapeHtml(sourceLabel)} · Hạn: <b style="color:${countdown.expired ? "#ff7a92" : "#4be8ff"}">${escapeHtml(countdown.text)}</b></div>
          </div>
          ${!mail.readAt ? `<span class="px-lo-pill cyan">MỚI</span>` : ""}
        </div>

        <div style="padding:8px 10px;background:#0e1220;border:2px solid #2b324f;font-size:14px;line-height:1.5;color:#edf2ff">
          ${escapeHtml(mail.body)}
        </div>

        <div class="px-lo-section-hdr">
          <span>PHẦN THƯỞNG ĐÍNH KÈM</span>
          ${partial ? `<span style="color:#ffaa33;font-size:12px">Đã nhận một phần · Vật phẩm còn lại được giữ an toàn</span>` : ""}
        </div>

        <div class="px-lo-mail-attach-list">
          ${goldChip || itemChips ? `${goldChip}${itemChips}` : `<span style="font-size:12px;color:#aab4cf">Thư thông báo không kèm vật phẩm.</span>`}
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:4px">
          ${
            !mail.readAt && !this.state.isGuest
              ? `<button type="button" class="px-lo-btn" data-mark-read="${escapeHtml(mail.id)}">✓ Đánh Dấu Đã Đọc</button>`
              : ""
          }
          <button
            type="button"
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

  private renderOptionsModal(): void {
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
          <div style="font-size:16px;font-weight:700;color:#ffe066;margin-bottom:6px">🔒 HÒM THƯ CẦN TÀI KHOẢN PIXTEL</div>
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

    this.bindOptionsEvents();
  }

  private bindOptionsEvents(): void {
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

  // =========================================================================
  // Legacy Game-Bound Phase A Render & Handlers
  // =========================================================================

  private async markSelectedRead(mailId: string) {
    if (!this.game?.mailboxClient) return;
    try {
      const updated = await this.game.mailboxClient.markRead(mailId);
      const idx = this.messages.findIndex((m) => m.id === mailId);
      if (idx >= 0) this.messages[idx] = updated;
      this.syncLocalBadge();
      this.render();
    } catch {
      // Non-critical read marker error
    }
  }

  private syncLocalBadge() {
    if (!this.game) return;
    const unread = this.messages.filter((m) => !m.isRead).length;
    const unclaimed = this.messages.filter((m) => hasUnclaimed(m)).length;
    this.game.updateMailboxBadge?.(unread, unclaimed);
  }

  private getSelectedMail(): MailboxMessage | null {
    return this.messages.find((m) => m.id === this.selectedId) ?? null;
  }

  private reportCloudSyncError(error?: unknown) {
    if (!this.game) return;
    sfx.playForgeFail();
    const status = this.game.saveSys.cloudSyncStatus;
    let text: string;
    if (status === "conflict") {
      text = "⚠ Dữ liệu Save đang xung đột với Cloud! Vui lòng đồng bộ lại ở Màn Hình Chính rồi thử nhận thưởng lại.";
    } else if (status === "offline") {
      text = "⚠ Chưa thể đồng bộ Save lên Cloud (mất kết nối hoặc máy chủ bận). Vui lòng kiểm tra mạng và bấm Nhận Thưởng lại!";
    } else {
      const detail = error instanceof Error && error.message ? ` (${error.message})` : "";
      text = `⚠ Chưa đồng bộ xong Save mới nhất lên Cloud${detail}. Vui lòng thử nhận thưởng lại!`;
    }
    this.feedback = { tone: "warn", text };
    this.game.uiToast(text, "warn");
  }

  private async ensureCloudSaveFlushed(): Promise<boolean> {
    if (!this.game) return true;
    const saveSys = this.game.saveSys;
    if (saveSys.isGuestMode) return true;
    if (
      !saveSys.hasPendingCloudSave() &&
      saveSys.cloudSyncStatus !== "conflict" &&
      saveSys.cloudSyncStatus !== "session_expired"
    ) {
      return true;
    }
    try {
      const synced = await saveSys.flushCloudSave();
      if (
        !synced ||
        saveSys.cloudSyncStatus === "offline" ||
        saveSys.cloudSyncStatus === "conflict" ||
        saveSys.cloudSyncStatus === "error" ||
        saveSys.cloudSyncStatus === "session_expired"
      ) {
        this.reportCloudSyncError();
        return false;
      }
      return true;
    } catch (error) {
      this.reportCloudSyncError(error);
      return false;
    }
  }

  private async handleClaimSelected(deleteAfter: boolean, onlyAttachmentIds?: string[]) {
    const mail = this.getSelectedMail();
    if (!mail || !this.game?.mailboxClient || this.busy) return;
    this.busy = true;
    this.feedback = null;
    this.render();
    try {
      if (!(await this.ensureCloudSaveFlushed())) return;
      const res = await this.game.mailboxClient.claim(mail.id, onlyAttachmentIds);
      this.game.applyAuthoritativeServerSave(res.save, res.version);
      const idx = this.messages.findIndex((m) => m.id === mail.id);
      if (idx >= 0) this.messages[idx] = res.mail;

      if (res.status === "partial_inventory_full") {
        sfx.playForgeFail();
        this.feedback = {
          tone: "warn",
          text: `⚠ Túi đồ đã đầy! Đã nhận ${res.claimedAttachments.length} phần thưởng; ${res.remainingAttachments.length} vật phẩm còn lại vẫn được giữ an toàn trong thư.`,
          showBagAction: true,
        };
        this.game.uiToast("Túi đồ đầy — vật phẩm chưa nhận vẫn được giữ nguyên trong Hòm Thư!", "warn");
      } else {
        sfx.playRewardClaim();
        const summary = res.claimedAttachments
          .map((a) => {
            const info = attachmentLabel(a);
            return `${info.name} ${info.qtyText}`;
          })
          .join(", ");
        this.feedback = {
          tone: "good",
          text: `✓ Đã nhận thưởng thành công: ${summary || "Hoàn tất"}!`,
        };
        this.game.uiToast(`🎁 Nhận thưởng thành công: ${summary}`, "epic");
        if (deleteAfter && !hasUnclaimed(res.mail)) {
          await this.game.mailboxClient.deleteMail(mail.id);
          this.messages = this.messages.filter((m) => m.id !== mail.id);
          this.selectedId = this.messages[0]?.id ?? null;
        }
      }
      this.history = await this.game.mailboxClient.history().catch(() => this.history);
      this.syncLocalBadge();
    } catch (error) {
      sfx.playForgeFail();
      const msg = error instanceof Error ? error.message : "Nhận thưởng thất bại.";
      this.feedback = {
        tone: "warn",
        text: msg,
        showBagAction: msg.toLowerCase().includes("túi đồ"),
      };
      this.game.uiToast(msg, "warn");
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private async handleClaimAll() {
    if (!this.game?.mailboxClient || this.busy) return;
    this.busy = true;
    this.feedback = null;
    this.render();
    try {
      if (!(await this.ensureCloudSaveFlushed())) return;
      const res = await this.game.mailboxClient.claimAll();
      if (res.save) {
        this.game.applyAuthoritativeServerSave(res.save, res.version);
      }
      this.messages = res.messages;
      this.game.updateMailboxBadge?.(res.unreadCount, res.unclaimedCount);
      if (res.claimedAttachments.length === 0 && res.inventoryFull) {
        sfx.playForgeFail();
        this.feedback = {
          tone: "warn",
          text: "⚠ Túi đồ đã đầy! Hãy dọn bớt ô trống hoặc cất đồ vào Rương Cá Nhân rồi thử Nhận Tất Cả lại.",
          showBagAction: true,
        };
      } else if (res.claimedAttachments.length === 0) {
        sfx.playUiClick();
        this.feedback = { tone: "info", text: "Hiện không có phần thưởng nào chưa nhận." };
      } else if (res.inventoryFull) {
        sfx.playRewardClaim();
        this.feedback = {
          tone: "warn",
          text: `✓ Đã nhận ${res.claimedAttachments.length} phần thưởng. Còn ${res.remainingAttachmentsCount} vật phẩm được giữ an toàn vì túi đồ đã đầy!`,
          showBagAction: true,
        };
        this.game.uiToast(`🎁 Nhận ${res.claimedAttachments.length} quà (túi đầy, giữ lại phần dư)!`, "warn");
      } else {
        sfx.playRewardClaim();
        this.feedback = {
          tone: "good",
          text: `★ Đã nhận toàn bộ ${res.claimedAttachments.length} phần thưởng từ ${res.claimedMailIds.length} thư!`,
        };
        this.game.uiToast(`★ Đã nhận tất cả ${res.claimedAttachments.length} phần thưởng Hòm Thư!`, "epic");
      }
      this.history = await this.game.mailboxClient.history().catch(() => this.history);
    } catch (error) {
      sfx.playForgeFail();
      const msg = error instanceof Error ? error.message : "Nhận tất cả thất bại.";
      this.feedback = { tone: "warn", text: msg };
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private async handleDeleteSelected() {
    const mail = this.getSelectedMail();
    if (!mail || !this.game?.mailboxClient || this.busy) return;
    if (hasUnclaimed(mail)) {
      sfx.playForgeFail();
      this.feedback = { tone: "warn", text: "Hãy nhận hết phần thưởng trước khi xóa thư này." };
      this.render();
      return;
    }
    this.busy = true;
    try {
      await this.game.mailboxClient.deleteMail(mail.id);
      sfx.playUiClick();
      this.messages = this.messages.filter((m) => m.id !== mail.id);
      this.selectedId = this.messages[0]?.id ?? null;
      this.feedback = { tone: "info", text: "Đã xóa thư." };
      this.syncLocalBadge();
    } catch (error) {
      this.feedback = { tone: "warn", text: error instanceof Error ? error.message : "Không thể xóa thư." };
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private async handleDeleteRead() {
    if (!this.game?.mailboxClient || this.busy) return;
    this.busy = true;
    try {
      const count = await this.game.mailboxClient.deleteReadClaimed();
      sfx.playUiClick();
      this.feedback = {
        tone: "info",
        text: count > 0 ? `Đã dọn ${count} thư đã đọc & đã nhận thưởng.` : "Không có thư đã đọc nào có thể xóa.",
      };
      await this.refresh();
    } catch (error) {
      this.feedback = { tone: "warn", text: error instanceof Error ? error.message : "Không thể dọn thư." };
    } finally {
      this.busy = false;
      this.render();
    }
  }

  render(): void {
    if (!this.game) {
      this.renderOptionsModal();
      return;
    }

    if (
      !this.bannerEl ||
      !this.listEl ||
      !this.detailEl ||
      !this.historyEl ||
      !this.inboxWrapEl ||
      !this.statusEl ||
      !this.tabInboxBtn ||
      !this.tabHistoryBtn
    ) {
      return;
    }

    this.bannerEl.textContent = `⏳ Lưu giữ ${this.retentionDays} ngày · Giới hạn ${this.messages.length}/${this.maxMessages} thư · Hãy nhận thưởng trước khi hết hạn để tránh thất lạc!`;

    this.tabInboxBtn.classList.toggle("active", this.activeTab === "inbox");
    this.tabHistoryBtn.classList.toggle("active", this.activeTab === "history");
    this.inboxWrapEl.classList.toggle("hidden", this.activeTab !== "inbox");
    this.historyEl.classList.toggle("hidden", this.activeTab !== "history");

    if (this.feedback) {
      this.statusEl.className = `mailbox-feedback tone-${this.feedback.tone}`;
      this.statusEl.innerHTML = `
        <span>${escapeHtml(this.feedback.text)}</span>
        ${this.feedback.showBagAction ? `<button id="btn-mailbox-open-bag" class="px-btn sm primary" type="button">🎒 MỞ TÚI ĐỒ [I]</button>` : ""}
      `;
      this.statusEl.querySelector("#btn-mailbox-open-bag")?.addEventListener("click", () => {
        sfx.playUiClick();
        this.game!.setModal("inventory");
      });
    } else {
      this.statusEl.className = "mailbox-feedback hidden";
      this.statusEl.innerHTML = "";
    }

    if (this.game.saveSys.isGuestMode || !this.game.mailboxClient) {
      this.listEl.innerHTML = `<div class="mailbox-empty">🔐 Chế độ Khách (Guest) không kết nối Hòm Thư máy chủ.<br/>Hãy đăng nhập tài khoản tại Màn Hình Chính để nhận quà Sự Kiện, Admin & Hệ Thống!</div>`;
      this.detailEl.innerHTML = `<div class="mailbox-empty">Đăng nhập tài khoản để đồng bộ Hòm Thư và bảo toàn phần thưởng trên Cloud.</div>`;
      this.historyEl.innerHTML = `<div class="mailbox-empty">Chưa có lịch sử nhận thưởng ở chế độ Khách.</div>`;
      this.disableAllActions(true);
      return;
    }

    if (this.loading) {
      this.listEl.innerHTML = `<div class="mailbox-empty">⏳ Đang tải Hòm Thư từ máy chủ...</div>`;
      this.detailEl.innerHTML = `<div class="mailbox-empty">⏳ Đang đồng bộ dữ liệu...</div>`;
      this.disableAllActions(true);
      return;
    }

    if (this.errorMsg) {
      this.listEl.innerHTML = `
        <div class="mailbox-empty mailbox-error">
          <div>⚠ ${escapeHtml(this.errorMsg)}</div>
          <button id="btn-mailbox-retry" class="px-btn sm primary" type="button">↻ THỬ LẠI</button>
        </div>
      `;
      this.listEl.querySelector("#btn-mailbox-retry")?.addEventListener("click", () => void this.refresh());
      this.detailEl.innerHTML = `<div class="mailbox-empty">Không thể hiển thị nội dung thư khi mất kết nối máy chủ.</div>`;
      this.disableAllActions(true);
      return;
    }

    if (this.activeTab === "history") {
      this.renderHistory();
      this.disableAllActions(true);
      return;
    }

    if (this.messages.length === 0) {
      this.listEl.innerHTML = `<div class="mailbox-empty">📭 Hòm thư hiện đang trống.<br/>Quà hệ thống, phần thưởng sự kiện và quà từ GM sẽ hiển thị tại đây!</div>`;
      this.detailEl.innerHTML = `<div class="mailbox-empty">Chọn một bức thư để xem nội dung và nhận phần thưởng đính kèm.</div>`;
      this.disableAllActions(true);
      return;
    }

    this.listEl.innerHTML = this.messages
      .map((mail) => {
        const meta = MAIL_TYPE_META[mail.mailType] ?? MAIL_TYPE_META.system;
        const active = mail.id === this.selectedId;
        const unclaimed = hasUnclaimed(mail);
        return `
          <button type="button" class="mailbox-row ${active ? "selected" : ""} ${mail.isRead ? "read" : "unread"}" data-mail-id="${escapeHtml(mail.id)}">
            <div class="mailbox-row-ico ${unclaimed ? "has-gift" : ""}">
              <span>${unclaimed ? "🎁" : meta.icon}</span>
              ${!mail.isRead ? `<i class="mailbox-unread-dot" aria-label="Chưa đọc"></i>` : ""}
            </div>
            <div class="mailbox-row-copy">
              <div class="mailbox-row-top">
                <span class="mailbox-type-pill" style="color:${meta.color};border-color:${meta.color}55">${meta.label}</span>
                ${unclaimed ? `<span class="mailbox-gift-tag">CHƯA NHẬN</span>` : mail.attachments.length > 0 ? `<span class="mailbox-done-tag">✓ ĐÃ NHẬN</span>` : ""}
              </div>
              <div class="mailbox-row-subject">${escapeHtml(mail.subject)}</div>
              <div class="mailbox-row-date">${escapeHtml(formatDateTime(mail.createdAt))}</div>
            </div>
          </button>
        `;
      })
      .join("");

    this.listEl.querySelectorAll<HTMLButtonElement>("[data-mail-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.playUiClick();
        const id = btn.dataset.mailId!;
        this.selectedId = id;
        const found = this.messages.find((m) => m.id === id);
        if (found && !found.isRead) {
          void this.markSelectedRead(id);
        } else {
          this.render();
        }
      });
    });

    const selected = this.getSelectedMail();
    if (!selected) {
      this.detailEl.innerHTML = `<div class="mailbox-empty">Chọn một bức thư bên trái để xem chi tiết.</div>`;
    } else {
      const meta = MAIL_TYPE_META[selected.mailType] ?? MAIL_TYPE_META.system;
      const rem = formatRemainingTime(selected.expiresAt);
      const unclaimed = hasUnclaimed(selected);
      this.detailEl.innerHTML = `
        <div class="mailbox-detail-head">
          <div>
            <div class="mailbox-detail-subject">${escapeHtml(selected.subject)}</div>
            <div class="mailbox-detail-meta">
              <span style="color:${meta.color}">${meta.icon} ${meta.label}</span>
              <span>· Người gửi: <b>${escapeHtml(selected.senderName)}</b></span>
              <span>· ${escapeHtml(formatDateTime(selected.createdAt))}</span>
            </div>
          </div>
          <div class="mailbox-expiry ${rem.urgent ? "urgent" : ""}">${escapeHtml(rem.text)}</div>
        </div>
        <div class="mailbox-detail-body">${escapeHtml(selected.body).replace(/\n/g, "<br/>")}</div>
        ${
          selected.attachments.length > 0
            ? `
          <div class="mailbox-att-section">
            <div class="mailbox-att-title">
              <span>🎁 VẬT PHẨM ĐÍNH KÈM (${selected.attachments.filter((a) => !a.claimed).length}/${selected.attachments.length} chưa nhận)</span>
              ${unclaimed ? `<span class="mailbox-att-hint">Bấm vào từng ô để nhận riêng lẻ</span>` : ""}
            </div>
            <div id="mailbox-att-grid" class="mailbox-att-grid"></div>
          </div>
        `
            : `<div class="mailbox-no-att">Thư thông báo — không có vật phẩm đính kèm.</div>`
        }
      `;

      const attGrid = this.detailEl.querySelector("#mailbox-att-grid");
      if (attGrid) {
        selected.attachments.forEach((att) => {
          const info = attachmentLabel(att);
          const card = document.createElement("button");
          card.type = "button";
          card.className = `mailbox-att-card ${att.claimed ? "claimed" : ""}`;
          card.style.borderColor = info.color;
          card.disabled = Boolean(att.claimed) || this.busy;
          card.title = att.claimed ? `${info.name} (Đã nhận)` : `Nhấn để nhận riêng: ${info.name} (${info.qtyText})`;

          const cv = document.createElement("canvas");
          cv.width = 36;
          cv.height = 36;
          cv.className = "mailbox-att-canvas";
          const ctx = cv.getContext("2d");
          if (ctx) {
            ctx.imageSmoothingEnabled = false;
            if (att.kind === "item" && ITEMS[att.defId]) {
              drawItemIcon(ctx, ITEMS[att.defId], 36);
            } else if (att.kind === "currency" && att.currency === "prism_shards" && ITEMS.mat_prism_shard) {
              drawItemIcon(ctx, ITEMS.mat_prism_shard, 36);
            } else {
              ctx.fillStyle = "#5c3b00";
              ctx.fillRect(10, 6, 16, 24);
              ctx.fillRect(6, 10, 24, 16);
              ctx.fillStyle = "#ffcc33";
              ctx.fillRect(10, 8, 16, 20);
              ctx.fillRect(8, 10, 20, 16);
              ctx.fillStyle = "#fff4a3";
              ctx.fillRect(12, 10, 6, 6);
              ctx.fillStyle = "#cc8800";
              ctx.fillRect(16, 14, 4, 10);
            }
          }
          card.appendChild(cv);

          const qty = document.createElement("span");
          qty.className = "mailbox-att-qty";
          qty.textContent = info.qtyText;
          card.appendChild(qty);

          const name = document.createElement("span");
          name.className = "mailbox-att-name";
          name.style.color = info.color;
          name.textContent = info.name;
          card.appendChild(name);

          if (att.claimed) {
            const stamp = document.createElement("span");
            stamp.className = "mailbox-att-claimed-stamp";
            stamp.textContent = "✓ ĐÃ NHẬN";
            card.appendChild(stamp);
          } else {
            card.addEventListener("click", () => {
              void this.handleClaimSelected(false, [att.attachmentId]);
            });
          }
          attGrid.appendChild(card);
        });
      }
    }

    const anyClaimable = this.messages.some((m) => hasUnclaimed(m));
    const anyDeletableRead = this.messages.some((m) => m.isRead && !hasUnclaimed(m));
    const selUnclaimed = selected ? hasUnclaimed(selected) : false;

    if (this.btnClaimAll) this.btnClaimAll.disabled = this.busy || !anyClaimable;
    if (this.btnDeleteRead) this.btnDeleteRead.disabled = this.busy || !anyDeletableRead;
    if (this.btnClaim) this.btnClaim.disabled = this.busy || !selected || !selUnclaimed;
    if (this.btnClaimDelete) this.btnClaimDelete.disabled = this.busy || !selected || !selUnclaimed;
    if (this.btnDeleteOne) this.btnDeleteOne.disabled = this.busy || !selected || selUnclaimed;
  }

  private renderHistory() {
    if (!this.historyEl) return;
    if (this.history.length === 0) {
      this.historyEl.innerHTML = `<div class="mailbox-empty">📜 Bạn chưa có lịch sử nhận thưởng nào.</div>`;
      return;
    }
    this.historyEl.innerHTML = `
      <div class="mailbox-history-list">
        ${this.history
          .map((entry) => {
            const rewards = entry.claimedAttachments
              .map((a) => {
                const info = attachmentLabel(a);
                return `<span class="mailbox-hist-pill" style="border-color:${info.color}66;color:${info.color}">${escapeHtml(info.name)} ${escapeHtml(info.qtyText)}</span>`;
              })
              .join(" ");
            const statusTag =
              entry.status === "partial_inventory_full"
                ? `<span class="mailbox-hist-status partial">NHẬN 1 PHẦN (TÚI ĐẦY)</span>`
                : `<span class="mailbox-hist-status ok">ĐÃ NHẬN</span>`;
            return `
              <div class="mailbox-hist-row">
                <div class="mailbox-hist-top">
                  <span>${escapeHtml(formatDateTime(entry.createdAt))}</span>
                  ${statusTag}
                </div>
                <div class="mailbox-hist-items">${rewards || "Không có vật phẩm"}</div>
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  private disableAllActions(disabled: boolean) {
    if (this.btnClaimAll) this.btnClaimAll.disabled = disabled;
    if (this.btnDeleteRead) this.btnDeleteRead.disabled = disabled;
    if (this.btnClaim) this.btnClaim.disabled = disabled;
    if (this.btnClaimDelete) this.btnClaimDelete.disabled = disabled;
    if (this.btnDeleteOne) this.btnDeleteOne.disabled = disabled;
  }
}
