import type { GatewayChatChannel, GatewayChatMessage } from "../net/protocol";
import { COOP_EMOTES, COOP_PING_DEFS } from "../systems/coopActivities";
import type { PixTelOpenWorldGame } from "../game";

export type ChatViewTab = "all" | GatewayChatChannel;

const CHANNELS: readonly GatewayChatChannel[] = ["world", "area", "party", "guild", "whisper"];
const VIEW_TABS: readonly ChatViewTab[] = ["all", ...CHANNELS];
const CHANNEL_LABELS: Record<ChatViewTab, string> = {
  all: "Tổng",
  world: "Thế Giới",
  area: "Khu Vực",
  party: "Tổ Đội",
  guild: "Bang Hội",
  whisper: "Thì Thầm",
};
const CHANNEL_SHORT_TAGS: Record<GatewayChatChannel, { tag: string; color: string }> = {
  world: { tag: "TG", color: "#5ef2ff" },
  area: { tag: "KV", color: "#a5f3fc" },
  party: { tag: "TĐ", color: "#70f0b4" },
  guild: { tag: "BANG", color: "#ffe066" },
  whisper: { tag: "MẬT", color: "#f472b6" },
};

export interface ChatAvailabilityContext {
  hasGuild?: boolean;
  accountLoggedIn?: boolean;
  gatewayConnecting?: boolean;
}

export function getChatUnavailableMessage(
  channel: GatewayChatChannel,
  gatewayConnected: boolean,
  partyConnected: boolean,
  fourth: boolean | ChatAvailabilityContext = false,
  fifth = false
): string | null {
  const ctx: ChatAvailabilityContext =
    typeof fourth === "object" && fourth !== null
      ? fourth
      : channel === "guild"
        ? { hasGuild: fourth, accountLoggedIn: fifth, gatewayConnecting: false }
        : { hasGuild: false, accountLoggedIn: fourth, gatewayConnecting: fifth };
  if (channel === "guild") {
    if (!gatewayConnected) {
      return ctx.accountLoggedIn
        ? ctx.gatewayConnecting
          ? "Đang kết nối kênh chat Bang Hội — vui lòng chờ giây lát..."
          : "Chat Bang Hội cần đăng nhập và kết nối máy chủ."
        : "Chat Bang Hội cần đăng nhập và kết nối máy chủ.";
    }
    return ctx.hasGuild ? null : "Hãy gia nhập Bang Hội [G] để sử dụng kênh chat Bang.";
  }
  if (channel === "party") return partyConnected ? null : "Hãy tham gia phòng Co-op để chat Tổ Đội.";
  if (gatewayConnected) return null;
  if (ctx.accountLoggedIn) {
    return ctx.gatewayConnecting
      ? "Đang kết nối kênh chat máy chủ — vui lòng chờ giây lát..."
      : "Chưa kết nối kênh chat máy chủ. Hãy bấm Chọn Máy Chủ hoặc thử gửi lại sau giây lát.";
  }
  return "Chat công cộng cần đăng nhập và kết nối máy chủ.";
}

export function getChatConnectionLabel(
  gatewayConnected: boolean,
  partyConnected: boolean,
  detail: string,
  accountLoggedIn = false
): string {
  if (gatewayConnected && partyConnected) {
    return `${detail || "Máy chủ công cộng"} · Phòng Co-op`;
  }
  if (gatewayConnected) return detail || "Đã kết nối máy chủ công cộng.";
  if (partyConnected) return "Phòng Co-op đang hoạt động · chat Tổ Đội";
  if (accountLoggedIn) return detail || "Đã đăng nhập · đang kết nối kênh chat máy chủ...";
  return detail || "Chat công cộng cần đăng nhập · Co-op [P] chat Tổ Đội miễn phí.";
}

export interface ChatTradeButtonContext {
  gatewayConnected: boolean;
  isGuestMode?: boolean;
  currentAccountUserId?: string | null;
  accountScope?: string | null;
  coopLocalId?: string | null;
  coopPlayerName?: string | null;
  playerName?: string | null;
  activeAccountLabel?: string | null;
}

function normIdentity(raw: string | null | undefined): string {
  return (raw ?? "").normalize("NFC").trim().toLowerCase();
}

export function shouldShowChatTradeButton(
  message: Pick<GatewayChatMessage, "senderId" | "senderName">,
  ctx: ChatTradeButtonContext
): boolean {
  if (!ctx.gatewayConnected || ctx.isGuestMode || !ctx.currentAccountUserId) {
    return false;
  }
  if (!message.senderId || message.senderId === "system") {
    return false;
  }
  if (message.senderId === ctx.currentAccountUserId) {
    return false;
  }
  if (ctx.coopLocalId && message.senderId === ctx.coopLocalId) {
    return false;
  }
  const senderNorm = normIdentity(message.senderName);
  if (!senderNorm) return false;
  for (const selfAlias of [
    ctx.accountScope,
    ctx.playerName,
    ctx.coopPlayerName,
    ctx.activeAccountLabel,
  ]) {
    if (selfAlias && normIdentity(selfAlias) === senderNorm) {
      return false;
    }
  }
  return true;
}

export const MAX_CHAT_DOM_MESSAGES = 80;

const CHAT_TIME_FORMATTER =
  typeof Intl !== "undefined"
    ? new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" })
    : null;

function formatChatTime(ts: number): string {
  const d = new Date(ts);
  if (CHAT_TIME_FORMATTER) return CHAT_TIME_FORMATTER.format(d);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export class ChatPanelUI {
  private readonly game: PixTelOpenWorldGame;
  private readonly root: HTMLElement;
  private readonly header: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly messagesEl: HTMLElement;
  private readonly quickBarEl: HTMLElement | null;
  private readonly input: HTMLInputElement;
  private readonly recipient: HTMLInputElement;
  private readonly form: HTMLFormElement;
  private readonly collapseBtn: HTMLButtonElement | null;
  private readonly tabButtons: HTMLButtonElement[];
  private activeChannel: ChatViewTab = "all";
  private quickDrawerMode: "none" | "emotes" | "pings" = "none";
  private collapsed = true;
  private keyboardAdjusted = false;
  private wasCompact = false;
  private messagesDirty = true;
  private renderedChannel: ChatViewTab | null = null;
  private showingEmpty = false;
  private lastTabsSig = "";
  private lastMaxHeight = "";
  private lastKeyboardTop = "";
  private readonly messages = new Map<GatewayChatChannel, GatewayChatMessage[]>();
  private readonly allFeed: GatewayChatMessage[] = [];
  private readonly unreadCounts = new Map<GatewayChatChannel, number>();

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("game-chat")!;
    this.header = document.getElementById("game-chat-header")!;
    this.statusEl = document.getElementById("game-chat-status")!;
    this.messagesEl = document.getElementById("game-chat-messages")!;
    this.quickBarEl = document.getElementById("game-chat-quickbar");
    this.input = document.getElementById("game-chat-input") as HTMLInputElement;
    this.recipient = document.getElementById("game-chat-recipient") as HTMLInputElement;
    this.form = document.getElementById("game-chat-form") as HTMLFormElement;
    this.collapseBtn = document.getElementById("game-chat-collapse") as HTMLButtonElement | null;
    this.tabButtons = Array.from(this.root.querySelectorAll<HTMLButtonElement>("[data-chat-tab]"));

    for (const button of this.tabButtons) {
      button.addEventListener("click", () => {
        const tab = button.dataset.chatTab as ChatViewTab;
        if (!VIEW_TABS.includes(tab)) return;
        this.activeChannel = tab;
        if (tab === "all") {
          this.unreadCounts.clear();
        } else {
          this.unreadCounts.delete(tab);
        }
        this.messagesDirty = true;
        this.render();
      });
    }

    this.messagesEl.addEventListener("click", (event) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const tradeBtn = target.closest?.("[data-chat-trade]") as HTMLElement | null;
      if (tradeBtn?.dataset.chatTrade) {
        void this.game.requestTradeByUsername(tradeBtn.dataset.chatTrade);
        return;
      }
      const whisperBtn = target.closest?.("[data-chat-whisper]") as HTMLElement | null;
      if (whisperBtn?.dataset.chatWhisper) {
        this.activeChannel = "whisper";
        this.recipient.value = whisperBtn.dataset.chatWhisper;
        this.unreadCounts.delete("whisper");
        this.collapsed = false;
        this.messagesDirty = true;
        this.syncCollapsedUi();
        this.render();
        this.input.focus();
      }
    });

    document.getElementById("btn-chat-emotes")?.addEventListener("click", () => {
      this.quickDrawerMode = this.quickDrawerMode === "emotes" ? "none" : "emotes";
      this.renderQuickDrawer();
    });

    document.getElementById("btn-chat-pings")?.addEventListener("click", () => {
      this.quickDrawerMode = this.quickDrawerMode === "pings" ? "none" : "pings";
      this.renderQuickDrawer();
    });

    this.collapseBtn?.addEventListener("click", (event) => {
      event.stopPropagation();
      this.collapsed = !this.collapsed;
      if (this.collapsed) {
        this.quickDrawerMode = "none";
        this.renderQuickDrawer();
      } else if (this.activeChannel === "all") {
        this.unreadCounts.clear();
      } else {
        this.unreadCounts.delete(this.activeChannel);
      }
      this.syncCollapsedUi();
      this.render();
      this.updateViewportOffset();
    });
    this.header.addEventListener("click", (event) => {
      if ((event.target as HTMLElement).closest("button")) return;
      if (this.collapsed) {
        this.collapsed = false;
        if (this.activeChannel === "all") this.unreadCounts.clear();
        else this.unreadCounts.delete(this.activeChannel);
        this.syncCollapsedUi();
        this.render();
        this.updateViewportOffset();
      }
    });
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.sendMessage();
    });
    const onFieldKeydown = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === "Escape" || event.code === "Escape") {
        event.preventDefault();
        (event.currentTarget as HTMLElement).blur();
        if (this.isCompactViewport()) {
          this.collapsed = true;
          this.syncCollapsedUi();
        }
        this.updateViewportOffset();
      }
    };
    this.input.addEventListener("keydown", onFieldKeydown);
    this.recipient.addEventListener("keydown", onFieldKeydown);
    this.input.addEventListener("focus", () => this.updateViewportOffset());
    this.recipient.addEventListener("focus", () => this.updateViewportOffset());
    this.input.addEventListener("blur", () => {
      window.setTimeout(() => this.updateViewportOffset(), 80);
    });
    this.recipient.addEventListener("blur", () => {
      window.setTimeout(() => this.updateViewportOffset(), 80);
    });

    window.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.code !== "Enter") return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (!this.isGameplayActive()) return;
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT" ||
        activeTag === "BUTTON"
      ) {
        return;
      }
      event.preventDefault();
      this.collapsed = false;
      if (this.activeChannel === "all") this.unreadCounts.clear();
      else this.unreadCounts.delete(this.activeChannel);
      this.syncCollapsedUi();
      this.render();
      this.input.focus();
      this.updateViewportOffset();
    });

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener("resize", () => this.updateViewportOffset());
      vv.addEventListener("scroll", () => this.updateViewportOffset());
    }
    window.addEventListener("resize", () => {
      const compact = this.isCompactViewport();
      if (!this.wasCompact && compact && !this.root.contains(document.activeElement)) {
        this.collapsed = true;
        this.quickDrawerMode = "none";
        this.renderQuickDrawer();
      }
      this.wasCompact = compact;
      if (compact && !this.keyboardAdjusted) {
        this.clearInlinePosition();
      }
      this.syncCollapsedUi();
      this.updateViewportOffset();
    });

    this.root.addEventListener(
      "pointerdown",
      (event) => {
        if (!(event.target as HTMLElement | null)?.closest("input, button, textarea, select")) {
          this.root.focus();
        }
      },
      { passive: true }
    );
    this.wasCompact = this.isCompactViewport();
    this.bindDrag();
    this.syncCollapsedUi();
    this.renderQuickDrawer();
    this.render();
  }

  private isCompactViewport(): boolean {
    return (
      window.innerWidth <= 960 ||
      window.innerHeight <= 540 ||
      Boolean(window.matchMedia?.("(pointer: coarse)").matches)
    );
  }

  private isGameplayActive(): boolean {
    if (!this.game.running || this.game.activeModal !== null) return false;
    const homeScreen = document.getElementById("screen-home") ?? document.getElementById("home-screen");
    if (homeScreen && !homeScreen.classList.contains("hidden")) return false;
    const classScreen = document.getElementById("screen-class-select");
    if (classScreen && !classScreen.classList.contains("hidden")) return false;
    if (document.querySelector(".modal-backdrop:not(.hidden), .modal-overlay:not(.hidden)")) return false;
    return true;
  }

  private clearInlinePosition() {
    this.root.style.removeProperty("left");
    this.root.style.removeProperty("top");
    this.root.style.removeProperty("bottom");
  }

  private _sumUnread(): number {
    let total = 0;
    for (const n of this.unreadCounts.values()) total += n;
    return total;
  }

  private syncCollapsedUi() {
    const totalUnread = this._sumUnread();
    this.root.classList.toggle("collapsed", this.collapsed);
    this.root.classList.toggle("has-unread", this.collapsed && totalUnread > 0);
    if (this.collapseBtn) {
      this.collapseBtn.textContent = this.collapsed
        ? totalUnread > 0
          ? `+${Math.min(99, totalUnread)}`
          : "+"
        : "−";
      this.collapseBtn.setAttribute("aria-label", this.collapsed ? "Mở rộng chat" : "Thu gọn chat");
      this.collapseBtn.setAttribute("aria-expanded", String(!this.collapsed));
    }
    if (this.isCompactViewport() && !this.keyboardAdjusted) {
      this.clearInlinePosition();
    }
  }

  private renderQuickDrawer() {
    if (!this.quickBarEl) return;
    document
      .getElementById("btn-chat-emotes")
      ?.classList.toggle("active", this.quickDrawerMode === "emotes");
    document
      .getElementById("btn-chat-pings")
      ?.classList.toggle("active", this.quickDrawerMode === "pings");

    if (this.quickDrawerMode === "none" || this.collapsed) {
      this.quickBarEl.classList.add("hidden");
      this.quickBarEl.replaceChildren();
      return;
    }
    this.quickBarEl.classList.remove("hidden");
    if (this.quickDrawerMode === "emotes") {
      this.quickBarEl.innerHTML = COOP_EMOTES.map(
        (em) =>
          `<button type="button" class="chat-quick-chip" data-emote-id="${em.id}" title="${em.bubbleText}">${em.icon} <span>${em.label}</span></button>`
      ).join("");
      this.quickBarEl.querySelectorAll<HTMLButtonElement>("[data-emote-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.emoteId as (typeof COOP_EMOTES)[number]["id"];
          this.game.sendCoopEmote(id);
          this.quickDrawerMode = "none";
          this.renderQuickDrawer();
        });
      });
    } else {
      this.quickBarEl.innerHTML = COOP_PING_DEFS.map(
        (pg) =>
          `<button type="button" class="chat-quick-chip" data-ping-kind="${pg.kind}" style="border-color:${pg.color}66" title="Phát tín hiệu ${pg.beaconText}">${pg.icon} <span>${pg.shortLabel}</span></button>`
      ).join("");
      this.quickBarEl.querySelectorAll<HTMLButtonElement>("[data-ping-kind]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const kind = btn.dataset.pingKind as (typeof COOP_PING_DEFS)[number]["kind"];
          this.game.sendCoopPing(undefined, kind);
          this.quickDrawerMode = "none";
          this.renderQuickDrawer();
        });
      });
    }
  }

  private updateViewportOffset() {
    const vv = window.visualViewport;
    if (!vv) return;
    const keyboardOpen = window.innerHeight - vv.height > 80;
    if (!keyboardOpen || this.collapsed || !this.game.running) {
      if (this.lastMaxHeight !== "") {
        this.lastMaxHeight = "";
        this.root.style.removeProperty("max-height");
      }
      if (this.keyboardAdjusted) {
        this.keyboardAdjusted = false;
        this.lastKeyboardTop = "";
        this.clearInlinePosition();
      }
      return;
    }
    const visibleTop = vv.offsetTop + 6;
    const visibleBottom = vv.offsetTop + vv.height - 6;
    const availH = Math.max(118, Math.round(vv.height - 12));
    // Read geometry BEFORE mutating max-height/top styles to avoid forced synchronous reflow
    const rect = this.root.getBoundingClientRect();
    const nextMaxH = `${availH}px`;
    if (this.lastMaxHeight !== nextMaxH) {
      this.lastMaxHeight = nextMaxH;
      this.root.style.maxHeight = nextMaxH;
    }
    this.keyboardAdjusted = true;
    const clampedH = Math.min(rect.height || availH, availH);
    const effectiveBottom = rect.top + clampedH;
    if (effectiveBottom > visibleBottom || rect.top < visibleTop) {
      const targetTop = `${Math.round(Math.max(visibleTop, visibleBottom - clampedH))}px`;
      if (this.lastKeyboardTop !== targetTop) {
        this.lastKeyboardTop = targetTop;
        this.root.style.top = targetTop;
        this.root.style.bottom = "auto";
      }
    }
  }

  setConnection(status: string, detail: string) {
    this.statusEl.textContent = getChatConnectionLabel(
      status === "connected",
      this.game.coop.isConnected,
      status === "connecting" || status === "error" ? detail || status : "",
      this.game.accountLoggedIn
    );
    this.root.classList.toggle("hidden", !this.game.running);
    if (!this.game.running && (document.activeElement === this.input || document.activeElement === this.recipient)) {
      (document.activeElement as HTMLElement).blur();
    }
    this.syncCollapsedUi();
  }

  refreshConnection() {
    const status = this.game.gateway.status;
    this.statusEl.textContent = getChatConnectionLabel(
      status === "connected",
      this.game.coop.isConnected,
      status === "connecting" || status === "error" ? this.game.gateway.statusDetail : "",
      this.game.accountLoggedIn
    );
    this.root.classList.toggle("hidden", !this.game.running);
    if (!this.game.running && (document.activeElement === this.input || document.activeElement === this.recipient)) {
      (document.activeElement as HTMLElement).blur();
    }
    this.syncCollapsedUi();
  }

  receiveHistory(messages: GatewayChatMessage[]) {
    for (const ch of CHANNELS) {
      if (ch !== "party") this.messages.delete(ch);
    }
    const keptParty = this.messages.get("party") ?? [];
    this.allFeed.length = 0;
    for (const pm of keptParty) this.allFeed.push(pm);
    for (const message of messages) this.storeMessage(message);
    this.allFeed.sort((a, b) => a.sentAt - b.sentAt);
    if (this.allFeed.length > MAX_CHAT_DOM_MESSAGES) {
      this.allFeed.splice(0, this.allFeed.length - MAX_CHAT_DOM_MESSAGES);
    }
    this.messagesDirty = true;
    this.render();
  }

  receiveMessage(message: GatewayChatMessage) {
    this.storeMessage(message);
    const matchesActive = this.activeChannel === "all" || this.activeChannel === message.channel;
    const visibleNow = !this.collapsed && matchesActive;
    if (!visibleNow && message.senderId !== "system") {
      this.unreadCounts.set(message.channel, (this.unreadCounts.get(message.channel) ?? 0) + 1);
    }
    this.syncCollapsedUi();
    this._updateTabsAndInputs();

    if (this.collapsed) {
      if (matchesActive) this.messagesDirty = true;
      return;
    }

    if (!this.messagesDirty && this.renderedChannel === this.activeChannel) {
      if (!matchesActive) return;
      if (this.showingEmpty) {
        this.messagesEl.replaceChildren();
        this.showingEmpty = false;
      }
      this.messagesEl.append(this._createMessageLine(message));
      let pruneGuard = 0;
      while (this.messagesEl.childElementCount > MAX_CHAT_DOM_MESSAGES && pruneGuard++ < 128) {
        const first = this.messagesEl.firstElementChild;
        if (!first) break;
        const prevCount = this.messagesEl.childElementCount;
        if (typeof first.remove === "function") first.remove();
        else this.messagesEl.removeChild?.(first);
        if (this.messagesEl.childElementCount >= prevCount) break;
      }
      this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
      return;
    }

    this.render();
  }

  receivePartyMessage(senderName: string, text: string, sentAt: number, senderId?: string) {
    this.receiveMessage({
      id: `party-${sentAt}-${senderName}-${Math.random().toString(36).slice(2, 6)}`,
      channel: "party",
      serverId: this.game.gateway.serverId,
      mapId: this.game.gateway.mapId,
      senderId: senderId || senderName,
      senderName,
      text,
      sentAt,
    });
  }

  showSystemMessage(text: string) {
    this.addSystemMessage(text);
  }

  private storeMessage(message: GatewayChatMessage) {
    const channelMessages = this.messages.get(message.channel) ?? [];
    channelMessages.push(message);
    if (channelMessages.length > MAX_CHAT_DOM_MESSAGES) {
      channelMessages.splice(0, channelMessages.length - MAX_CHAT_DOM_MESSAGES);
    }
    this.messages.set(message.channel, channelMessages);

    this.allFeed.push(message);
    if (this.allFeed.length > MAX_CHAT_DOM_MESSAGES) {
      this.allFeed.splice(0, this.allFeed.length - MAX_CHAT_DOM_MESSAGES);
    }
  }

  private resolveTargetSendChannel(rawText: string): {
    channel: GatewayChatChannel;
    body: string;
    recipientOverride?: string;
  } {
    const partyPrefix = /^\/(p|party)\s+([\s\S]+)$/i.exec(rawText);
    if (partyPrefix) return { channel: "party", body: partyPrefix[2]!.trim() };
    const areaPrefix = /^\/(a|area)\s+([\s\S]+)$/i.exec(rawText);
    if (areaPrefix) return { channel: "area", body: areaPrefix[2]!.trim() };
    const guildPrefix = /^\/(g|guild)\s+([\s\S]+)$/i.exec(rawText);
    if (guildPrefix) return { channel: "guild", body: guildPrefix[2]!.trim() };
    const whisperPrefix = /^\/w\s+([A-Za-z0-9_]{3,20})\s+([\s\S]+)$/i.exec(rawText);
    if (whisperPrefix) {
      return {
        channel: "whisper",
        body: whisperPrefix[2]!.trim(),
        recipientOverride: whisperPrefix[1]!.trim(),
      };
    }

    if (this.activeChannel !== "all") {
      return { channel: this.activeChannel, body: rawText };
    }
    if (this.game.coop.isConnected && this.game.gateway.status !== "connected") {
      return { channel: "party", body: rawText };
    }
    return { channel: "world", body: rawText };
  }

  private sendMessage() {
    const rawText = this.input.value.trim();
    if (!rawText) return;
    if (/^\/trade\s+[A-Za-z0-9_]{3,20}$/i.test(rawText) && this.handleSocialCommand(rawText)) {
      this.input.value = "";
      return;
    }
    if (this.handleSocialCommand(rawText)) {
      this.input.value = "";
      return;
    }

    const { channel, body, recipientOverride } = this.resolveTargetSendChannel(rawText);
    if (!body) return;

    const unavailable = getChatUnavailableMessage(
      channel,
      this.game.gateway.status === "connected",
      this.game.coop.isConnected,
      {
        hasGuild: Boolean(this.game.currentGuildId),
        accountLoggedIn: this.game.accountLoggedIn,
        gatewayConnecting: this.game.gateway.status === "connecting",
      }
    );
    if (unavailable) {
      if (this.game.accountLoggedIn && this.game.gateway.status !== "connected" && this.game.gateway.status !== "connecting") {
        void this.game.gateway.reconnectIfConfigured();
      }
      this.addSystemMessage(unavailable);
      return;
    }
    if (channel === "party") {
      if (!this.game.coop.isConnected) {
        this.addSystemMessage("Chưa tham gia phòng Tổ Đội Co-op.");
      } else {
        const now = Date.now();
        this.game.coop.send({
          type: "chat_message",
          channel: "party",
          senderName: this.game.coop.playerName,
          text: body.slice(0, 240),
          sentAt: now,
        });
        this.receivePartyMessage(
          this.game.coop.playerName,
          body.slice(0, 240),
          now,
          this.game.coop.localId
        );
      }
    } else {
      const recipientName =
        recipientOverride ?? (channel === "whisper" ? this.recipient.value.trim() : undefined);
      if (!this.game.gateway.sendChat(channel, body, recipientName)) {
        this.addSystemMessage("Kết nối máy chủ bị gián đoạn; tin nhắn chưa được gửi. Vui lòng thử lại.");
        return;
      }
    }
    this.input.value = "";
  }

  private handleSocialCommand(text: string): boolean {
    if (/^\/(friends|blocked)$/i.test(text)) {
      void this.game.gateway.fetchSocialLists()
        .then((social) => {
          const list = text.toLowerCase() === "/friends" ? social.friends : social.blocked;
          const names = list.map((contact) =>
            `${contact.username}${contact.online ? " · online" : ""}`
          );
          this.addSystemMessage(names.length
            ? `${text.toLowerCase() === "/friends" ? "Bạn bè" : "Đã chặn"}: ${names.join(", ")}`
            : `${text.toLowerCase() === "/friends" ? "Danh sách bạn bè" : "Danh sách chặn"} đang trống.`);
        })
        .catch((error: unknown) => this.addSystemMessage(error instanceof Error ? error.message : "Không tải được bạn bè."));
      return true;
    }
    const relationMatch = /^\/(friend|unfriend|block|unblock)\s+([A-Za-z0-9_]{3,20})$/i.exec(text);
    if (relationMatch) {
      const actions = {
        friend: "friend_add",
        unfriend: "friend_remove",
        block: "block",
        unblock: "unblock",
      } as const;
      const action = actions[relationMatch[1]!.toLowerCase() as keyof typeof actions];
      void this.game.gateway.updateSocial(action, relationMatch[2]!)
        .then(() => this.addSystemMessage(`Đã cập nhật danh sách: ${relationMatch[1]} ${relationMatch[2]}.`))
        .catch((error: unknown) => this.addSystemMessage(error instanceof Error ? error.message : "Không cập nhật được danh sách."));
      return true;
    }
    const tradeMatch = /^\/trade\s+([A-Za-z0-9_]{3,20})$/i.exec(text);
    if (tradeMatch) {
      void this.game.requestTradeByUsername(tradeMatch[1]!);
      return true;
    }
    const reportMatch = /^\/report\s+([A-Za-z0-9_]{3,20})\s+([\s\S]{5,500})$/i.exec(text);
    if (reportMatch) {
      void this.game.gateway.reportPlayer(reportMatch[1]!, reportMatch[2]!)
        .then(() => this.addSystemMessage(`Đã gửi báo cáo người chơi ${reportMatch[1]}.`))
        .catch((error: unknown) => this.addSystemMessage(error instanceof Error ? error.message : "Không gửi được báo cáo."));
      return true;
    }
    return false;
  }

  private addSystemMessage(text: string) {
    const targetCh: GatewayChatChannel =
      this.activeChannel === "all"
        ? this.game.coop.isConnected && this.game.gateway.status !== "connected"
          ? "party"
          : "world"
        : this.activeChannel;
    this.receiveMessage({
      id: `system-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      channel: targetCh,
      serverId: this.game.gateway.serverId,
      mapId: this.game.gateway.mapId,
      senderId: "system",
      senderName: "HỆ THỐNG",
      text,
      sentAt: Date.now(),
    });
  }

  private _updateTabsAndInputs() {
    const totalUnread = this._sumUnread();
    const partyDef = this.game.coop.isConnected && this.game.gateway.status !== "connected";
    let tabsSig = `${this.activeChannel}|${totalUnread}|${partyDef ? 1 : 0}`;
    for (const ch of CHANNELS) {
      tabsSig += `|${this.unreadCounts.get(ch) ?? 0}`;
    }
    if (tabsSig === this.lastTabsSig) return;
    this.lastTabsSig = tabsSig;

    for (const button of this.tabButtons) {
      const tab = button.dataset.chatTab as ChatViewTab;
      const unread = tab === "all" ? totalUnread : (this.unreadCounts.get(tab) ?? 0);
      button.classList.toggle("active", tab === this.activeChannel);
      button.classList.toggle("has-unread", unread > 0 && tab !== this.activeChannel);
      const baseLbl = CHANNEL_LABELS[tab] ?? tab;
      button.textContent =
        unread > 0 && tab !== this.activeChannel ? `${baseLbl} (${unread > 9 ? "9+" : unread})` : baseLbl;
      button.setAttribute("aria-selected", String(tab === this.activeChannel));
    }
    this.recipient.classList.toggle("hidden", this.activeChannel !== "whisper");
    if (this.activeChannel === "whisper") {
      this.input.placeholder = "Nội dung, /w tên nội dung · /r trả lời · /trade tên";
    } else if (this.activeChannel === "all") {
      const defTarget = partyDef ? "Tổ Đội" : "Thế Giới";
      this.input.placeholder = `Chat Tổng (gửi ${defTarget}) · /p đội · /a khu · /g bang · /w tên`;
    } else {
      this.input.placeholder = `Nhắn ${CHANNEL_LABELS[this.activeChannel]} · /trade /friends /block`;
    }
  }

  private _createMessageLine(message: GatewayChatMessage): HTMLParagraphElement {
    const line = document.createElement("p");
    line.className = `game-chat-line${message.senderId === "system" ? " system" : ""}`;

    const time = document.createElement("span");
    time.className = "chat-time";
    time.textContent = formatChatTime(message.sentAt);

    const chMeta = CHANNEL_SHORT_TAGS[message.channel];
    const badge = document.createElement("span");
    badge.className = "chat-ch-badge";
    badge.style.color = chMeta.color;
    badge.style.borderColor = `${chMeta.color}66`;
    badge.textContent = chMeta.tag;

    const sender = document.createElement("button");
    sender.type = "button";
    sender.className = "chat-sender chat-sender-action";
    sender.dataset.chatWhisper = message.senderName;
    sender.textContent = `${message.senderName}: `;

    const body = document.createElement("span");
    body.textContent = message.text;

    if (
      shouldShowChatTradeButton(message, {
        gatewayConnected: this.game.gateway.status === "connected",
        isGuestMode: this.game.saveSys.isGuestMode,
        currentAccountUserId: this.game.currentAccountUserId,
        accountScope: this.game.saveSys.getAccountScope(),
        coopLocalId: this.game.coop.localId,
        coopPlayerName: this.game.coop.playerName,
        playerName: this.game.player?.name ?? "",
        activeAccountLabel: this.game.activeAccountLabel,
      })
    ) {
      const tradeBtn = document.createElement("button");
      tradeBtn.type = "button";
      tradeBtn.className = "chat-trade-btn";
      tradeBtn.dataset.chatTrade = message.senderName;
      tradeBtn.title = `Mời giao dịch với ${message.senderName}`;
      tradeBtn.textContent = "🤝";
      line.append(
        time,
        document.createTextNode(" "),
        badge,
        document.createTextNode(" "),
        sender,
        tradeBtn,
        document.createTextNode(" "),
        body
      );
    } else {
      line.append(time, document.createTextNode(" "), badge, document.createTextNode(" "), sender, body);
    }
    return line;
  }

  private render() {
    this._updateTabsAndInputs();
    if (this.collapsed) {
      this.messagesDirty = true;
      return;
    }

    const list =
      this.activeChannel === "all" ? this.allFeed : (this.messages.get(this.activeChannel) ?? []);
    if (list.length === 0) {
      this.renderedChannel = this.activeChannel;
      this.messagesDirty = false;
      this.showingEmpty = true;
      const empty = document.createElement("p");
      empty.className = "game-chat-line system";
      empty.textContent =
        "💡 Chưa có tin nhắn. Bấm 😊 gửi Emote [Y], 📍 Ping chiến thuật [T], hoặc gõ /p để nhắn Tổ Đội!";
      this.messagesEl.replaceChildren(empty);
      return;
    }

    this.showingEmpty = false;
    this.renderedChannel = this.activeChannel;
    this.messagesDirty = false;

    const startIdx = Math.max(0, list.length - MAX_CHAT_DOM_MESSAGES);
    if (typeof document.createDocumentFragment === "function") {
      const frag = document.createDocumentFragment();
      for (let i = startIdx; i < list.length; i++) {
        frag.append(this._createMessageLine(list[i]!));
      }
      this.messagesEl.replaceChildren(frag);
    } else {
      this.messagesEl.replaceChildren();
      for (let i = startIdx; i < list.length; i++) {
        this.messagesEl.append(this._createMessageLine(list[i]!));
      }
    }
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  private bindDrag() {
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;
    let maxLeft = 0;
    let maxTop = 0;
    let dragging = false;
    this.header.addEventListener("pointerdown", (event) => {
      if (this.isCompactViewport() || (event.target as HTMLElement).closest("button")) return;
      const rect = this.root.getBoundingClientRect();
      startX = event.clientX;
      startY = event.clientY;
      originLeft = rect.left;
      originTop = rect.top;
      maxLeft = Math.max(0, window.innerWidth - rect.width);
      maxTop = Math.max(0, window.innerHeight - rect.height);
      dragging = true;
      this.header.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    this.header.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const left = Math.max(0, Math.min(maxLeft, originLeft + event.clientX - startX));
      const top = Math.max(0, Math.min(maxTop, originTop + event.clientY - startY));
      this.root.style.left = `${left}px`;
      this.root.style.top = `${top}px`;
      this.root.style.bottom = "auto";
    });
    const stopDragging = () => { dragging = false; };
    this.header.addEventListener("pointerup", stopDragging);
    this.header.addEventListener("pointercancel", stopDragging);
  }
}
