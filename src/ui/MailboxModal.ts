import { ITEMS, RARITY_INFO } from "../data/items";
import { drawItemIcon } from "../graphics/itemIcons";
import { sfx } from "../audio/chiptuneSynth";
import type { PixTelOpenWorldGame } from "../game";
import type {
  MailAttachment,
  MailboxClaimLogEntry,
  MailboxMessage,
  MailType,
} from "../net/mailboxTypes";

const MAIL_TYPE_META: Record<MailType, { label: string; color: string; icon: string }> = {
  system: { label: "HỆ THỐNG", color: "#5ef2ff", icon: "✉" },
  admin: { label: "GM / ADMIN", color: "#ff88d1", icon: "👑" },
  reward: { label: "PHẦN THƯỞNG", color: "#ffe066", icon: "🎁" },
  event: { label: "SỰ KIỆN", color: "#6effa8", icon: "★" },
  gift_code: { label: "GIFT CODE", color: "#c27aff", icon: "🎟" },
  trade_recovery: { label: "KHÔI PHỤC", color: "#ffaa44", icon: "🛡" },
  checkin: { label: "ĐIỂM DANH", color: "#7cc8ff", icon: "📅" },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
 * 16-Bit Mailbox & Reward Delivery Modal [L]:
 * Two-column layout (Mail List + Detail / Attachment Grid) + Reward Claim History tab,
 * supporting single attachment claim, full mail claim, Claim & Delete, Claim All,
 * Delete All Read, and full-inventory safety retention.
 */
export class MailboxModalUI {
  private readonly root: HTMLElement;
  private readonly bannerEl: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly detailEl: HTMLElement;
  private readonly historyEl: HTMLElement;
  private readonly inboxWrapEl: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly tabInboxBtn: HTMLButtonElement;
  private readonly tabHistoryBtn: HTMLButtonElement;
  private readonly btnClaimAll: HTMLButtonElement;
  private readonly btnDeleteRead: HTMLButtonElement;
  private readonly btnClaim: HTMLButtonElement;
  private readonly btnClaimDelete: HTMLButtonElement;
  private readonly btnDeleteOne: HTMLButtonElement;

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

  constructor(private readonly game: PixTelOpenWorldGame) {
    this.root = document.getElementById("modal-mailbox")!;
    this.bannerEl = document.getElementById("mailbox-retention-banner")!;
    this.listEl = document.getElementById("mailbox-list")!;
    this.detailEl = document.getElementById("mailbox-detail")!;
    this.historyEl = document.getElementById("mailbox-history")!;
    this.inboxWrapEl = document.getElementById("mailbox-inbox-layout")!;
    this.statusEl = document.getElementById("mailbox-feedback")!;
    this.tabInboxBtn = document.getElementById("btn-mailbox-tab-inbox") as HTMLButtonElement;
    this.tabHistoryBtn = document.getElementById("btn-mailbox-tab-history") as HTMLButtonElement;
    this.btnClaimAll = document.getElementById("btn-mailbox-claim-all") as HTMLButtonElement;
    this.btnDeleteRead = document.getElementById("btn-mailbox-delete-read") as HTMLButtonElement;
    this.btnClaim = document.getElementById("btn-mailbox-claim") as HTMLButtonElement;
    this.btnClaimDelete = document.getElementById("btn-mailbox-claim-delete") as HTMLButtonElement;
    this.btnDeleteOne = document.getElementById("btn-mailbox-delete-one") as HTMLButtonElement;

    document.getElementById("btn-close-mailbox")?.addEventListener("click", () => {
      sfx.playUiClick();
      this.game.setModal(null);
    });
    document.getElementById("btn-mailbox-refresh")?.addEventListener("click", () => {
      sfx.playUiClick();
      void this.refresh();
    });
    this.tabInboxBtn.addEventListener("click", () => {
      sfx.playUiClick();
      this.activeTab = "inbox";
      this.render();
    });
    this.tabHistoryBtn.addEventListener("click", () => {
      sfx.playUiClick();
      this.activeTab = "history";
      this.render();
    });
    this.btnClaimAll.addEventListener("click", () => {
      void this.handleClaimAll();
    });
    this.btnDeleteRead.addEventListener("click", () => {
      void this.handleDeleteRead();
    });
    this.btnClaim.addEventListener("click", () => {
      void this.handleClaimSelected(false);
    });
    this.btnClaimDelete.addEventListener("click", () => {
      void this.handleClaimSelected(true);
    });
    this.btnDeleteOne.addEventListener("click", () => {
      void this.handleDeleteSelected();
    });
  }

  show() {
    this.root.classList.remove("hidden");
    this.feedback = null;
    this.errorMsg = null;
    void this.refresh();
  }

  hide() {
    this.root.classList.add("hidden");
  }

  async refresh() {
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
      this.game.updateMailboxBadge(data.unreadCount, data.unclaimedCount);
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

  private async markSelectedRead(mailId: string) {
    if (!this.game.mailboxClient) return;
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
    const unread = this.messages.filter((m) => !m.isRead).length;
    const unclaimed = this.messages.filter((m) => hasUnclaimed(m)).length;
    this.game.updateMailboxBadge(unread, unclaimed);
  }

  private getSelectedMail(): MailboxMessage | null {
    return this.messages.find((m) => m.id === this.selectedId) ?? null;
  }

  private reportCloudSyncError(error?: unknown) {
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
    if (!mail || !this.game.mailboxClient || this.busy) return;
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
        const summary = res.claimedAttachments.map((a) => {
          const info = attachmentLabel(a);
          return `${info.name} ${info.qtyText}`;
        }).join(", ");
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
    if (!this.game.mailboxClient || this.busy) return;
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
      this.game.updateMailboxBadge(res.unreadCount, res.unclaimedCount);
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
    if (!mail || !this.game.mailboxClient || this.busy) return;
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
    if (!this.game.mailboxClient || this.busy) return;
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

  private render() {
    this.bannerEl.textContent = `⏳ Lưu giữ ${this.retentionDays} ngày · Giới hạn ${this.messages.length}/${this.maxMessages} thư · Hãy nhận thưởng trước khi hết hạn để tránh thất lạc!`;

    this.tabInboxBtn.classList.toggle("active", this.activeTab === "inbox");
    this.tabHistoryBtn.classList.toggle("active", this.activeTab === "history");
    this.inboxWrapEl.classList.toggle("hidden", this.activeTab !== "inbox");
    this.historyEl.classList.toggle("hidden", this.activeTab !== "history");

    // Feedback bar
    if (this.feedback) {
      this.statusEl.className = `mailbox-feedback tone-${this.feedback.tone}`;
      this.statusEl.innerHTML = `
        <span>${escapeHtml(this.feedback.text)}</span>
        ${this.feedback.showBagAction ? `<button id="btn-mailbox-open-bag" class="px-btn sm primary" type="button">🎒 MỞ TÚI ĐỒ [I]</button>` : ""}
      `;
      this.statusEl.querySelector("#btn-mailbox-open-bag")?.addEventListener("click", () => {
        sfx.playUiClick();
        this.game.setModal("inventory");
      });
    } else {
      this.statusEl.className = "mailbox-feedback hidden";
      this.statusEl.innerHTML = "";
    }

    // Guest / unauthenticated guard
    if (this.game.saveSys.isGuestMode || !this.game.mailboxClient) {
      this.listEl.innerHTML = `<div class="mailbox-empty">🔐 Chế độ Khách (Guest) không kết nối Hòm Thư máy chủ.<br/>Hãy đăng nhập tài khoản tại Màn Hình Chính để nhận quà Sự Kiện, Admin & Hệ Thống!</div>`;
      this.detailEl.innerHTML = `<div class="mailbox-empty">Đăng nhập tài khoản để đồng bộ Hòm Thư và bảo toàn phần thưởng trên Cloud.</div>`;
      this.historyEl.innerHTML = `<div class="mailbox-empty">Chưa có lịch sử nhận thưởng ở chế độ Khách.</div>`;
      this.btnClaimAll.disabled = true;
      this.btnDeleteRead.disabled = true;
      this.btnClaim.disabled = true;
      this.btnClaimDelete.disabled = true;
      this.btnDeleteOne.disabled = true;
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

    // Inbox list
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

    // Selected mail detail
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
              // Crisp pixel gold coin icon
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

    // Footer buttons state
    const anyClaimable = this.messages.some((m) => hasUnclaimed(m));
    const anyDeletableRead = this.messages.some((m) => m.isRead && !hasUnclaimed(m));
    const selUnclaimed = selected ? hasUnclaimed(selected) : false;

    this.btnClaimAll.disabled = this.busy || !anyClaimable;
    this.btnDeleteRead.disabled = this.busy || !anyDeletableRead;
    this.btnClaim.disabled = this.busy || !selected || !selUnclaimed;
    this.btnClaimDelete.disabled = this.busy || !selected || !selUnclaimed;
    this.btnDeleteOne.disabled = this.busy || !selected || selUnclaimed;
  }

  private renderHistory() {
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
    this.btnClaimAll.disabled = disabled;
    this.btnDeleteRead.disabled = disabled;
    this.btnClaim.disabled = disabled;
    this.btnClaimDelete.disabled = disabled;
    this.btnDeleteOne.disabled = disabled;
  }
}
