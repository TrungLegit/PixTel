import type { GatewayChatChannel, GatewayChatMessage } from "../net/protocol";
import type { PixTelOpenWorldGame } from "../game";

const CHANNELS: readonly GatewayChatChannel[] = ["world", "area", "party", "guild", "whisper"];
const CHANNEL_LABELS: Record<GatewayChatChannel, string> = {
  world: "Thế Giới",
  area: "Khu Vực",
  party: "Tổ Đội",
  guild: "Bang Hội",
  whisper: "Thì Thầm",
};

export function getChatUnavailableMessage(
  channel: GatewayChatChannel,
  gatewayConnected: boolean,
  partyConnected: boolean,
  hasGuild = false
): string | null {
  if (channel === "guild") {
    if (!gatewayConnected) return "Chat Bang Hội cần đăng nhập và kết nối máy chủ.";
    return hasGuild ? null : "Hãy gia nhập Bang Hội [G] để sử dụng kênh chat Bang.";
  }
  if (channel === "party") return partyConnected ? null : "Hãy tham gia phòng Co-op để chat Tổ Đội.";
  return gatewayConnected ? null : "Chat công cộng cần đăng nhập và kết nối máy chủ.";
}

export function getChatConnectionLabel(
  gatewayConnected: boolean,
  partyConnected: boolean,
  detail: string
): string {
  if (gatewayConnected) return detail || "Đã kết nối máy chủ công cộng.";
  if (partyConnected) return "Phòng Co-op đang hoạt động · chat Tổ Đội";
  return detail || "Chat công cộng cần đăng nhập và kết nối máy chủ.";
}

export class ChatPanelUI {
  private readonly game: PixTelOpenWorldGame;
  private readonly root: HTMLElement;
  private readonly header: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly messagesEl: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly recipient: HTMLInputElement;
  private readonly form: HTMLFormElement;
  private activeChannel: GatewayChatChannel = "world";
  private readonly messages = new Map<GatewayChatChannel, GatewayChatMessage[]>();
  private readonly unread = new Set<GatewayChatChannel>();

  constructor(game: PixTelOpenWorldGame) {
    this.game = game;
    this.root = document.getElementById("game-chat")!;
    this.header = document.getElementById("game-chat-header")!;
    this.statusEl = document.getElementById("game-chat-status")!;
    this.messagesEl = document.getElementById("game-chat-messages")!;
    this.input = document.getElementById("game-chat-input") as HTMLInputElement;
    this.recipient = document.getElementById("game-chat-recipient") as HTMLInputElement;
    this.form = document.getElementById("game-chat-form") as HTMLFormElement;

    this.root.querySelectorAll<HTMLButtonElement>("[data-chat-tab]").forEach((button) => {
      button.addEventListener("click", () => {
        const channel = button.dataset.chatTab as GatewayChatChannel;
        if (!CHANNELS.includes(channel)) return;
        this.activeChannel = channel;
        this.unread.delete(channel);
        this.render();
      });
    });
    document.getElementById("game-chat-collapse")?.addEventListener("click", (event) => {
      event.stopPropagation();
      this.root.classList.toggle("collapsed");
    });
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.sendMessage();
    });
    this.root.addEventListener("pointerdown", () => this.root.focus(), { passive: true });
    this.bindDrag();
    this.render();
  }

  setConnection(status: string, detail: string) {
    this.statusEl.textContent = getChatConnectionLabel(
      status === "connected",
      this.game.coop.isConnected,
      status === "connecting" || status === "error" ? detail || status : ""
    );
    this.root.classList.toggle("hidden", !this.game.running);
  }

  refreshConnection() {
    const status = this.game.gateway.status;
    this.statusEl.textContent = getChatConnectionLabel(
      status === "connected",
      this.game.coop.isConnected,
      status === "connecting" || status === "error" ? this.game.gateway.statusDetail : ""
    );
    this.root.classList.toggle("hidden", !this.game.running);
  }

  receiveHistory(messages: GatewayChatMessage[]) {
    this.messages.clear();
    for (const message of messages) this.storeMessage(message);
    this.render();
  }

  receiveMessage(message: GatewayChatMessage) {
    this.storeMessage(message);
    if (message.channel !== this.activeChannel) this.unread.add(message.channel);
    this.render();
  }

  receivePartyMessage(senderName: string, text: string, sentAt: number) {
    this.receiveMessage({
      id: `party-${sentAt}-${senderName}`,
      channel: "party",
      serverId: this.game.gateway.serverId,
      mapId: this.game.gateway.mapId,
      senderId: senderName,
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
    if (channelMessages.length > 100) channelMessages.splice(0, channelMessages.length - 100);
    this.messages.set(message.channel, channelMessages);
  }

  private sendMessage() {
    const text = this.input.value.trim();
    if (!text) return;
    if (this.handleSocialCommand(text)) {
      this.input.value = "";
      return;
    }
    const unavailable = getChatUnavailableMessage(
      this.activeChannel,
      this.game.gateway.status === "connected",
      this.game.coop.isConnected,
      Boolean(this.game.currentGuildId)
    );
    if (unavailable) {
      this.addSystemMessage(unavailable);
      return;
    }
    if (this.activeChannel === "party") {
      if (!this.game.coop.isConnected) {
        this.addSystemMessage("Chưa tham gia phòng Tổ Đội Co-op.");
      } else {
        this.game.coop.send({
          type: "chat_message",
          channel: "party",
          senderName: this.game.coop.playerName,
          text: text.slice(0, 240),
          sentAt: Date.now(),
        });
        this.receivePartyMessage(this.game.coop.playerName, text.slice(0, 240), Date.now());
      }
    } else {
      const recipientName = this.activeChannel === "whisper" ? this.recipient.value.trim() : undefined;
      if (!this.game.gateway.sendChat(this.activeChannel, text, recipientName)) {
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
      const action = actions[relationMatch[1].toLowerCase() as keyof typeof actions];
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
    this.receiveMessage({
      id: `system-${Date.now()}`,
      channel: this.activeChannel,
      serverId: this.game.gateway.serverId,
      mapId: this.game.gateway.mapId,
      senderId: "system",
      senderName: "HỆ THỐNG",
      text,
      sentAt: Date.now(),
    });
  }

  private render() {
    this.root.querySelectorAll<HTMLButtonElement>("[data-chat-tab]").forEach((button) => {
      const channel = button.dataset.chatTab as GatewayChatChannel;
      button.classList.toggle("active", channel === this.activeChannel);
      button.classList.toggle("has-unread", this.unread.has(channel));
      button.setAttribute("aria-selected", String(channel === this.activeChannel));
    });
    this.recipient.classList.toggle("hidden", this.activeChannel !== "whisper");
    this.input.placeholder = this.activeChannel === "whisper"
      ? "Nội dung, /w tên nội dung · /r trả lời · /trade tên"
      : `Nhắn ${CHANNEL_LABELS[this.activeChannel]} · /trade /friends /friend /block`;
    this.messagesEl.replaceChildren();
    for (const message of this.messages.get(this.activeChannel) ?? []) {
      const line = document.createElement("p");
      line.className = `game-chat-line${message.senderId === "system" ? " system" : ""}`;
      const time = document.createElement("span");
      time.className = "chat-time";
      time.textContent = new Date(message.sentAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const sender = document.createElement("button");
      sender.type = "button";
      sender.className = "chat-sender chat-sender-action";
      sender.textContent = `${message.senderName}: `;
      sender.addEventListener("click", () => {
        this.activeChannel = "whisper";
        this.recipient.value = message.senderName;
        this.unread.delete("whisper");
        this.render();
        this.input.focus();
      });
      const body = document.createElement("span");
      body.textContent = message.text;
      if (
        message.senderId !== "system" &&
        message.senderId !== this.game.currentAccountUserId &&
        message.senderName !== this.game.saveSys.getAccountScope()
      ) {
        const tradeBtn = document.createElement("button");
        tradeBtn.type = "button";
        tradeBtn.className = "chat-trade-btn";
        tradeBtn.title = `Mời giao dịch với ${message.senderName}`;
        tradeBtn.textContent = "🤝";
        tradeBtn.addEventListener("click", () => {
          void this.game.requestTradeByUsername(message.senderName);
        });
        line.append(time, document.createTextNode(" "), sender, tradeBtn, document.createTextNode(" "), body);
      } else {
        line.append(time, document.createTextNode(" "), sender, body);
      }
      this.messagesEl.append(line);
    }
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  private bindDrag() {
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;
    let dragging = false;
    this.header.addEventListener("pointerdown", (event) => {
      if ((event.target as HTMLElement).closest("button")) return;
      const rect = this.root.getBoundingClientRect();
      startX = event.clientX;
      startY = event.clientY;
      originLeft = rect.left;
      originTop = rect.top;
      dragging = true;
      this.header.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    this.header.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const left = Math.max(0, Math.min(window.innerWidth - this.root.offsetWidth, originLeft + event.clientX - startX));
      const top = Math.max(0, Math.min(window.innerHeight - this.root.offsetHeight, originTop + event.clientY - startY));
      this.root.style.left = `${left}px`;
      this.root.style.top = `${top}px`;
      this.root.style.bottom = "auto";
    });
    const stopDragging = () => { dragging = false; };
    this.header.addEventListener("pointerup", stopDragging);
    this.header.addEventListener("pointercancel", stopDragging);
  }
}
