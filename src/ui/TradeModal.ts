import { CLASS_DISPLAY_NAMES } from "../data/items";
import { ITEMS } from "../data/items";
import type { ClassId, ItemInstance } from "../data/types";
import {
  createDomNode,
  createItemSlotNode,
  ensureTradeGuildStyles,
  formatGold,
  getItemTradabilityInfo,
  renderItemInspectorContent,
  type ItemTradabilityInfo,
} from "./tradeGuildStyles";

export const TRADE_MAX_SLOTS = 12;
export const TRADE_MAX_GOLD = 1_000_000_000;

export interface TradeItemOffer {
  uid: string;
  defId: string;
  qty: number;
  item: ItemInstance;
}

export interface TradeSideOfferView {
  userId: string;
  username: string;
  level?: number;
  classId?: ClassId;
  items: TradeItemOffer[];
  gold: number;
  locked: boolean;
  confirmed: boolean;
  disconnectedAt?: number | null;
}

export interface TradeInviteView {
  tradeId: string;
  fromUserId: string;
  fromUsername: string;
  fromLevel?: number;
  fromClassId?: ClassId;
  expiresAt: number;
  remainingSec?: number;
}

export type TradeSessionPhase =
  | "idle"
  | "pending_outgoing"
  | "negotiating"
  | "locked"
  | "confirmed"
  | "settling"
  | "settled"
  | "cancelled"
  | "expired"
  | "failed";

export interface TradeSessionView {
  tradeId: string;
  status: TradeSessionPhase;
  offerRevision: number;
  escrowStatus?: "none" | "holding" | "settling" | "settled" | "refunded";
  revisionChangedNotice?: string | null;
  partnerDisconnected?: boolean;
  disconnectDeadlineAt?: number | null;
  disconnectRemainingSec?: number;
  mySide: TradeSideOfferView;
  partnerSide: TradeSideOfferView;
  settledReason?: string;
}

export interface TradeBagItemEntry {
  item: ItemInstance;
  tradable?: boolean;
  untradableReason?: string;
}

export interface TradeModalViewState {
  connected: boolean;
  isGuest?: boolean;
  playerLevel?: number;
  playerGold: number;
  bagCapacity?: number;
  bag: (ItemInstance | TradeBagItemEntry)[];
  pendingInvite?: TradeInviteView | null;
  session?: TradeSessionView | null;
  errorMessage?: string | null;
  statusMessage?: string | null;
  busy?: boolean;
  nowMs?: number;
}

export interface TradeOfferDraftItem {
  uid: string;
  qty: number;
}

export interface TradeModalCallbacks {
  onAcceptInvite?: (tradeId: string) => void;
  onDeclineInvite?: (tradeId: string) => void;
  onCancelTrade?: (tradeId: string) => void;
  onSetOffer?: (
    tradeId: string,
    items: TradeOfferDraftItem[],
    gold: number,
    expectedRevision: number
  ) => void;
  onLockOffer?: (tradeId: string, locked: boolean, expectedRevision: number) => void;
  onConfirmTrade?: (tradeId: string, expectedRevision: number) => void;
  onClose?: () => void;
  onDismissError?: () => void;
  syncItemIcons?: (container: HTMLElement) => void;
}

export interface TradeModalOptions {
  root?: HTMLElement;
  inviteRoot?: HTMLElement;
  doc?: Document;
  initialState?: TradeModalViewState;
  callbacks?: TradeModalCallbacks;
}

function isBagEntryWrapper(entry: ItemInstance | TradeBagItemEntry): entry is TradeBagItemEntry {
  return "item" in entry && typeof entry.item === "object" && entry.item !== null;
}

function normalizeBagEntry(entry: ItemInstance | TradeBagItemEntry): {
  item: ItemInstance;
  tradability: ItemTradabilityInfo;
} {
  if (isBagEntryWrapper(entry)) {
    return {
      item: entry.item,
      tradability: getItemTradabilityInfo(entry.item, {
        tradable: entry.tradable,
        untradableReason: entry.untradableReason,
      }),
    };
  }
  return {
    item: entry,
    tradability: getItemTradabilityInfo(entry),
  };
}

const TRADE_PHASE_LABELS_VI: Record<TradeSessionPhase, string> = {
  idle: "Chờ giao dịch",
  pending_outgoing: "Đang chờ phản hồi",
  negotiating: "Đang thương lượng",
  locked: "Đã khóa đề nghị",
  confirmed: "Đã xác nhận",
  settling: "Đang tất toán",
  settled: "Hoàn tất",
  cancelled: "Đã hủy",
  expired: "Đã hết hạn",
  failed: "Thất bại",
};

const TRADE_CANCEL_REASON_VI: Record<string, string> = {
  user_cancelled: "Người chơi đã hủy",
  partner_cancelled: "Đối phương đã hủy",
  declined: "Đối phương đã từ chối",
  invite_declined: "Đối phương đã từ chối lời mời",
  invite_expired: "Lời mời đã hết hạn",
  expired: "Phiên giao dịch đã hết hạn",
  gateway_left: "Rời khỏi máy chủ",
  disconnect_timeout: "Hết thời gian chờ kết nối lại",
  combat_entered: "Đang vào chiến đấu",
  distance_exceeded: "Khoảng cách quá xa",
};

function formatTradePhaseVi(phase: TradeSessionPhase): string {
  return TRADE_PHASE_LABELS_VI[phase] ?? phase;
}

function formatTradeReasonVi(reason: string | undefined): string | undefined {
  if (!reason) return undefined;
  return TRADE_CANCEL_REASON_VI[reason] ?? reason;
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.floor(val)));
}

export class TradeModalUI {
  private readonly doc: Document;
  private readonly root: HTMLElement;
  private readonly inviteRoot: HTMLElement;
  private callbacks: TradeModalCallbacks;
  private state: TradeModalViewState;

  private bagFilter: "all" | "tradable" = "all";
  private bagSearch = "";
  private inspectedItem: { item: ItemInstance; sourceLabel: string; tradability?: ItemTradabilityInfo } | null = null;
  private pickerUid: string | null = null;
  private pickerQty = 1;
  private goldDraft: number | null = null;

  private lastSessionId: string | null = null;
  private lastOfferRevision: number | null = null;
  private lastHadLock = false;
  private revisionFlashNotice: string | null = null;

  private inspectorEl: HTMLElement | null = null;

  constructor(options: TradeModalOptions = {}) {
    const doc = options.doc ?? document;
    this.doc = doc;
    ensureTradeGuildStyles(doc);

    this.callbacks = options.callbacks ?? {};
    this.state = options.initialState ?? {
      connected: false,
      isGuest: true,
      playerGold: 0,
      bag: [],
    };

    const existingRoot = options.root ?? doc.getElementById("modal-trade");
    if (existingRoot) {
      this.root = existingRoot;
      this.root.classList.add("ptg-backdrop");
    } else {
      this.root = createDomNode(doc, "div", {
        id: "modal-trade",
        className: "modal-backdrop ptg-backdrop hidden",
      });
      doc.body?.appendChild(this.root);
    }

    const existingInvite = options.inviteRoot ?? doc.getElementById("trade-invite-toast");
    if (existingInvite) {
      this.inviteRoot = existingInvite;
      this.inviteRoot.classList.add("ptg-invite-toast");
    } else {
      this.inviteRoot = createDomNode(doc, "div", {
        id: "trade-invite-toast",
        className: "ptg-invite-toast hidden",
      });
      doc.body?.appendChild(this.inviteRoot);
    }

    this._syncRevisionTracking(this.state.session ?? null);
    this.render();
  }

  getRoot(): HTMLElement {
    return this.root;
  }

  getInviteRoot(): HTMLElement {
    return this.inviteRoot;
  }

  isVisible(): boolean {
    return !this.root.classList.contains("hidden");
  }

  setCallbacks(callbacks: TradeModalCallbacks): void {
    this.callbacks = callbacks;
  }

  getState(): TradeModalViewState {
    return this.state;
  }

  setState(nextState: TradeModalViewState): void {
    this.state = nextState;
    this.goldDraft = null;
    this._syncRevisionTracking(nextState.session ?? null);
    this.render();
  }

  show(nextState?: TradeModalViewState): void {
    if (nextState) {
      this.state = nextState;
      this.goldDraft = null;
      this._syncRevisionTracking(nextState.session ?? null);
    }
    this.root.classList.remove("hidden");
    this.render();
  }

  hide(): void {
    this.root.classList.add("hidden");
  }

  destroy(): void {
    this.root.replaceChildren();
    this.inviteRoot.replaceChildren();
  }

  private _syncRevisionTracking(session: TradeSessionView | null): void {
    if (!session) {
      this.lastSessionId = null;
      this.lastOfferRevision = null;
      this.lastHadLock = false;
      this.revisionFlashNotice = null;
      return;
    }

    if (session.tradeId !== this.lastSessionId) {
      this.lastSessionId = session.tradeId;
      this.lastOfferRevision = session.offerRevision;
      this.lastHadLock = session.mySide.locked || session.partnerSide.locked || session.mySide.confirmed || session.partnerSide.confirmed;
      this.revisionFlashNotice = session.revisionChangedNotice ?? null;
      return;
    }

    const revChanged = this.lastOfferRevision !== null && session.offerRevision > this.lastOfferRevision;
    const anyLockedNow = session.mySide.locked || session.partnerSide.locked || session.mySide.confirmed || session.partnerSide.confirmed;

    if (session.revisionChangedNotice) {
      this.revisionFlashNotice = session.revisionChangedNotice;
    } else if (revChanged && (this.lastHadLock || (!session.mySide.locked && !session.partnerSide.locked))) {
      this.revisionFlashNotice = "Đề nghị đã thay đổi — cần khóa lại!";
    } else if (anyLockedNow && !revChanged) {
      this.revisionFlashNotice = null;
    }

    this.lastOfferRevision = session.offerRevision;
    this.lastHadLock = anyLockedNow;
  }

  private _getNowMs(): number {
    return this.state.nowMs ?? Date.now();
  }

  private _renderInviteToast(): void {
    const inv = this.state.pendingInvite;
    this.inviteRoot.replaceChildren();
    if (!inv) {
      this.inviteRoot.classList.add("hidden");
      return;
    }

    this.inviteRoot.classList.remove("hidden");
    const sec =
      typeof inv.remainingSec === "number"
        ? Math.max(0, Math.ceil(inv.remainingSec))
        : Math.max(0, Math.ceil((inv.expiresAt - this._getNowMs()) / 1000));

    const header = createDomNode(this.doc, "div", {
      className: "ptg-title-wrap",
      children: [
        createDomNode(this.doc, "span", { className: "ptg-title", text: "⚖ LỜI MỜI GIAO DỊCH" }),
        createDomNode(this.doc, "span", {
          className: "ptg-chip gold",
          dataset: { tradeInviteTimer: "true" },
          text: `⏱ ${sec}s`,
        }),
      ],
    });

    const classNameTxt = inv.fromClassId ? ` · ${CLASS_DISPLAY_NAMES[inv.fromClassId]}` : "";
    const levelTxt = inv.fromLevel !== undefined ? `Cấp ${inv.fromLevel}` : "Người chơi gần đây";
    const body = createDomNode(this.doc, "div", {
      text: `${inv.fromUsername} (${levelTxt}${classNameTxt}) muốn giao dịch an toàn với bạn.`,
    });

    const acceptBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn good",
      text: "✓ Chấp Nhận",
      attrs: { type: "button" },
      dataset: { action: "accept-invite", tradeId: inv.tradeId },
    });
    acceptBtn.addEventListener("click", () => this.callbacks.onAcceptInvite?.(inv.tradeId));

    const declineBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn warn",
      text: "✕ Từ Chối",
      attrs: { type: "button" },
      dataset: { action: "decline-invite", tradeId: inv.tradeId },
    });
    declineBtn.addEventListener("click", () => this.callbacks.onDeclineInvite?.(inv.tradeId));

    const actions = createDomNode(this.doc, "div", {
      className: "ptg-action-row",
      children: [acceptBtn, declineBtn],
    });

    this.inviteRoot.appendChild(header);
    this.inviteRoot.appendChild(body);
    this.inviteRoot.appendChild(actions);
  }

  private _inspect(item: ItemInstance, sourceLabel: string, tradability?: ItemTradabilityInfo): void {
    this.inspectedItem = { item, sourceLabel, tradability };
    if (this.inspectorEl) {
      renderItemInspectorContent(this.doc, this.inspectorEl, item, { sourceLabel, tradability });
    }
  }

  private _emitOfferUpdate(session: TradeSessionView, nextItems: TradeOfferDraftItem[], nextGold: number): void {
    const safeGold = clampInt(nextGold, 0, Math.min(TRADE_MAX_GOLD, Math.max(0, this.state.playerGold)));
    this.callbacks.onSetOffer?.(session.tradeId, nextItems, safeGold, session.offerRevision);
  }

  render(): void {
    this._renderInviteToast();

    this.root.replaceChildren();
    const session = this.state.session ?? null;

    const box = createDomNode(this.doc, "div", { className: "ptg-modal-box" });
    this.root.appendChild(box);

    // Header
    const titleWrap = createDomNode(this.doc, "div", {
      className: "ptg-title-wrap",
      children: [
        createDomNode(this.doc, "span", { className: "ptg-title", text: "⚖ GIAO DỊCH AN TOÀN (ESCROW)" }),
        session
          ? createDomNode(this.doc, "span", {
              className: "ptg-chip cyan",
              dataset: { tradeRevisionChip: String(session.offerRevision) },
              text: `Phiên #${session.offerRevision}`,
            })
          : null,
        session?.escrowStatus
          ? createDomNode(this.doc, "span", {
              className: session.escrowStatus === "holding" ? "ptg-chip gold" : "ptg-chip",
              text:
                session.escrowStatus === "holding"
                  ? "🔒 Escrow đang giữ"
                  : session.escrowStatus === "settled"
                    ? "✅ Đã tất toán"
                    : session.escrowStatus === "refunded"
                      ? "↩ Đã hoàn trả"
                      : `Trạng thái: ${formatTradePhaseVi(session.status)}`,
            })
          : null,
      ],
    });

    const closeBtn = createDomNode(this.doc, "button", {
      id: "btn-close-trade",
      className: "ptg-btn sm",
      text: "✕ Đóng",
      attrs: { type: "button" },
      dataset: { action: "close-trade" },
    });
    closeBtn.addEventListener("click", () => {
      this.hide();
      this.callbacks.onClose?.();
    });

    box.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-header",
        children: [titleWrap, closeBtn],
      })
    );

    const scroll = createDomNode(this.doc, "div", { className: "ptg-scroll" });
    box.appendChild(scroll);

    // Top banners: Error, Disconnect countdown, Revision flash, Status
    if (this.state.errorMessage) {
      const dismissBtn = createDomNode(this.doc, "button", {
        className: "ptg-btn sm",
        text: "Đã hiểu",
        attrs: { type: "button" },
        dataset: { action: "dismiss-trade-error" },
      });
      dismissBtn.addEventListener("click", () => this.callbacks.onDismissError?.());
      scroll.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-banner error",
          dataset: { tradeError: "true" },
          children: [
            createDomNode(this.doc, "span", { text: `⚠ ${this.state.errorMessage}` }),
            dismissBtn,
          ],
        })
      );
    }

    if (session && (session.partnerDisconnected || session.partnerSide.disconnectedAt != null)) {
      const sec =
        typeof session.disconnectRemainingSec === "number"
          ? Math.max(0, Math.ceil(session.disconnectRemainingSec))
          : session.disconnectDeadlineAt
            ? Math.max(0, Math.ceil((session.disconnectDeadlineAt - this._getNowMs()) / 1000))
            : 30;
      scroll.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-banner warn",
          dataset: { tradeDisconnect: "true" },
          text: `⏳ Đối phương mất kết nối — giữ escrow ${sec}s...`,
        })
      );
    }

    if (session && this.revisionFlashNotice) {
      scroll.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-banner warn ptg-revision-flash",
          dataset: { tradeRevisionBanner: "true" },
          text: `⚠ ${this.revisionFlashNotice}`,
        })
      );
    }

    if (this.state.statusMessage) {
      scroll.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-banner info",
          dataset: { tradeStatusBanner: "true" },
          text: this.state.statusMessage,
        })
      );
    }

    // Guest / Offline / No active session states
    if (this.state.isGuest || !this.state.connected) {
      scroll.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-panel",
          children: [
            createDomNode(this.doc, "div", {
              className: "ptg-panel-hdr",
              text: "🔒 Cần Đăng Nhập & Kết Nối Máy Chủ",
            }),
            createDomNode(this.doc, "div", {
              className: "ptg-muted",
              text: this.state.isGuest
                ? "Tài khoản Khách (Guest) không thể giao dịch. Hãy đăng nhập tài khoản PixTel và kết nối Gateway để giao dịch an toàn qua Escrow."
                : "Kết nối máy chủ Gateway hiện chưa sẵn sàng. Hãy vào lại khu vực trực tuyến để mở giao dịch.",
            }),
          ],
        })
      );
      return;
    }

    if (!session) {
      scroll.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-panel",
          children: [
            createDomNode(this.doc, "div", {
              className: "ptg-panel-hdr",
              text: "Chưa có phiên giao dịch nào đang mở",
            }),
            createDomNode(this.doc, "div", {
              className: "ptg-muted",
              text: "Hãy đứng gần người chơi khác (trong Thị Trấn, <= 96px, cấp >= 3) và gửi lời mời giao dịch hoặc chấp nhận lời mời đến.",
            }),
          ],
        })
      );
      return;
    }

    if (session.status === "settled" || session.status === "cancelled" || session.status === "expired" || session.status === "failed") {
      const cls = session.status === "settled" ? "ptg-banner good" : "ptg-banner warn";
      const reasonVi = formatTradeReasonVi(session.settledReason);
      const msg =
        session.status === "settled"
          ? `✅ Giao dịch hoàn tất! Vật phẩm & Vàng đã được chuyển nguyên tử qua Escrow.`
          : session.status === "cancelled"
            ? `↩ Giao dịch đã hủy (${reasonVi ?? "Escrow đã hoàn trả vật phẩm về túi"}).`
            : session.status === "expired"
              ? `⏱ Phiên giao dịch đã hết hạn — toàn bộ vật phẩm & Vàng được hoàn trả.`
              : `⚠ Giao dịch thất bại (${reasonVi ?? "đã hoàn trả an toàn"}).`;
      scroll.appendChild(
        createDomNode(this.doc, "div", {
          className: cls,
          dataset: { tradeTerminalState: session.status },
          text: msg,
        })
      );
    }

    if (session.status === "pending_outgoing") {
      const cancelBtn = createDomNode(this.doc, "button", {
        className: "ptg-btn warn",
        text: "Hủy Lời Mời",
        attrs: { type: "button" },
        dataset: { action: "cancel-trade" },
      });
      cancelBtn.addEventListener("click", () => this.callbacks.onCancelTrade?.(session.tradeId));

      scroll.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-panel",
          children: [
            createDomNode(this.doc, "div", {
              className: "ptg-panel-hdr",
              text: `⏳ Đang chờ ${session.partnerSide.username} phản hồi lời mời...`,
            }),
            createDomNode(this.doc, "div", { className: "ptg-action-row", children: [cancelBtn] }),
          ],
        })
      );
      return;
    }

    const canEditOffer =
      !this.state.busy &&
      !session.mySide.locked &&
      !session.mySide.confirmed &&
      session.status !== "settling" &&
      session.status !== "settled" &&
      session.status !== "cancelled" &&
      session.status !== "expired" &&
      session.status !== "failed";

    // Dual-pane Trade Window
    const panes = createDomNode(this.doc, "div", { className: "ptg-trade-panes" });
    scroll.appendChild(panes);

    // LEFT PANE: Your Offer
    const leftPane = createDomNode(this.doc, "div", {
      className: `ptg-panel${this.revisionFlashNotice ? " ptg-revision-flash" : ""}`,
      dataset: { tradePane: "mine" },
    });
    panes.appendChild(leftPane);

    const myBadges = createDomNode(this.doc, "div", {
      className: "ptg-gold-row",
      children: [
        createDomNode(this.doc, "span", {
          className: session.mySide.locked ? "ptg-chip gold" : "ptg-chip",
          dataset: { tradeMyLockBadge: String(session.mySide.locked) },
          text: session.mySide.locked ? "🔒 Đã khóa" : "🔓 Chưa khóa",
        }),
        createDomNode(this.doc, "span", {
          className: session.mySide.confirmed ? "ptg-chip good" : "ptg-chip",
          dataset: { tradeMyConfirmBadge: String(session.mySide.confirmed) },
          text: session.mySide.confirmed ? "✅ Đã xác nhận" : "Chưa xác nhận",
        }),
      ],
    });

    leftPane.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        children: [
          createDomNode(this.doc, "span", {
            text: `BẠN: ${session.mySide.username} (${session.mySide.items.length}/${TRADE_MAX_SLOTS})`,
          }),
          myBadges,
        ],
      })
    );

    const myGrid = createDomNode(this.doc, "div", {
      className: "ptg-slot-grid",
      dataset: { tradeMyGrid: "true" },
    });
    for (let i = 0; i < TRADE_MAX_SLOTS; i++) {
      const offer = session.mySide.items[i];
      if (!offer) {
        if (i < Math.max(4, session.mySide.items.length + 1)) {
          myGrid.appendChild(
            createDomNode(this.doc, "div", {
              className: "ptg-item-slot empty",
              text: "Trống",
            })
          );
        }
        continue;
      }
      const slot = createItemSlotNode(this.doc, offer.item, {
        qtyOverride: offer.qty,
        sourceLabel: "Đề nghị của bạn",
        selected: this.inspectedItem?.item.uid === offer.uid,
        onInspect: (inst) => this._inspect(inst, "Đề nghị của bạn"),
        onRemove: canEditOffer
          ? () => {
              const nextItems = session.mySide.items
                .filter((x) => x.uid !== offer.uid)
                .map((x) => ({ uid: x.uid, qty: x.qty }));
              this._emitOfferUpdate(session, nextItems, this.goldDraft ?? session.mySide.gold);
            }
          : undefined,
      });
      myGrid.appendChild(slot);
    }
    leftPane.appendChild(myGrid);

    // Gold input row
    const maxAllowedGold = Math.min(TRADE_MAX_GOLD, Math.max(0, this.state.playerGold));
    const currentGoldVal = this.goldDraft ?? session.mySide.gold;
    const goldInput = createDomNode(this.doc, "input", {
      className: "ptg-input",
      attrs: {
        type: "number",
        min: "0",
        max: String(maxAllowedGold),
        value: String(currentGoldVal),
        ...(canEditOffer ? {} : { disabled: "true" }),
      },
      dataset: { tradeGoldInput: "true" },
    }) as HTMLInputElement;
    goldInput.value = String(currentGoldVal);

    goldInput.addEventListener("input", () => {
      this.goldDraft = clampInt(Number(goldInput.value), 0, maxAllowedGold);
    });
    goldInput.addEventListener("change", () => {
      if (!canEditOffer) return;
      const parsed = clampInt(Number(goldInput.value), 0, maxAllowedGold);
      this.goldDraft = parsed;
      const itemsDraft = session.mySide.items.map((x) => ({ uid: x.uid, qty: x.qty }));
      this._emitOfferUpdate(session, itemsDraft, parsed);
    });

    const applyGoldBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn sm",
      text: "Đặt Vàng",
      attrs: { type: "button", ...(canEditOffer ? {} : { disabled: "true" }) },
      dataset: { action: "apply-gold" },
    });
    applyGoldBtn.addEventListener("click", () => {
      if (!canEditOffer) return;
      const parsed = clampInt(Number(goldInput.value), 0, maxAllowedGold);
      this.goldDraft = parsed;
      const itemsDraft = session.mySide.items.map((x) => ({ uid: x.uid, qty: x.qty }));
      this._emitOfferUpdate(session, itemsDraft, parsed);
    });

    leftPane.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-gold-row",
        children: [
          createDomNode(this.doc, "span", { text: "💰 Vàng đặt:" }),
          goldInput,
          applyGoldBtn,
          createDomNode(this.doc, "span", {
            className: "ptg-muted",
            text: `Có sẵn: ${formatGold(this.state.playerGold)}`,
          }),
        ],
      })
    );

    // Lock / Confirm / Cancel actions
    const isTerminal =
      session.status === "settled" ||
      session.status === "cancelled" ||
      session.status === "expired" ||
      session.status === "failed" ||
      session.status === "settling";

    const lockDisabled = Boolean(this.state.busy || isTerminal || session.mySide.confirmed);
    const lockBtn = createDomNode(this.doc, "button", {
      className: session.mySide.locked ? "ptg-btn gold" : "ptg-btn primary",
      text: session.mySide.locked ? "🔓 Mở Khóa Đề Nghị" : "🔒 Khóa Đề Nghị",
      attrs: { type: "button", ...(lockDisabled ? { disabled: "true" } : {}) },
      dataset: { action: session.mySide.locked ? "unlock" : "lock" },
    });
    lockBtn.addEventListener("click", () => {
      if (lockDisabled) return;
      this.callbacks.onLockOffer?.(session.tradeId, !session.mySide.locked, session.offerRevision);
    });

    const canConfirm =
      !this.state.busy &&
      !isTerminal &&
      session.mySide.locked &&
      session.partnerSide.locked &&
      !session.mySide.confirmed &&
      !session.partnerDisconnected;
    const confirmBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn good",
      text: session.mySide.confirmed ? "✅ Đã Xác Nhận" : "✔ Xác Nhận Giao Dịch",
      attrs: { type: "button", ...(canConfirm ? {} : { disabled: "true" }) },
      dataset: { action: "confirm" },
    });
    confirmBtn.addEventListener("click", () => {
      if (!canConfirm) return;
      this.callbacks.onConfirmTrade?.(session.tradeId, session.offerRevision);
    });

    const cancelBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn warn",
      text: "✕ Hủy",
      attrs: { type: "button", ...(isTerminal || this.state.busy ? { disabled: "true" } : {}) },
      dataset: { action: "cancel" },
    });
    cancelBtn.addEventListener("click", () => {
      if (isTerminal || this.state.busy) return;
      this.callbacks.onCancelTrade?.(session.tradeId);
    });

    leftPane.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-action-row",
        children: [lockBtn, confirmBtn, cancelBtn],
      })
    );

    // RIGHT PANE: Partner Offer
    const rightPane = createDomNode(this.doc, "div", {
      className: `ptg-panel${this.revisionFlashNotice ? " ptg-revision-flash" : ""}`,
      dataset: { tradePane: "partner" },
    });
    panes.appendChild(rightPane);

    const partnerBadges = createDomNode(this.doc, "div", {
      className: "ptg-gold-row",
      children: [
        session.partnerDisconnected || session.partnerSide.disconnectedAt != null
          ? createDomNode(this.doc, "span", { className: "ptg-chip danger", text: "● Mất kết nối" })
          : createDomNode(this.doc, "span", { className: "ptg-chip good", text: "● Trực tuyến" }),
        createDomNode(this.doc, "span", {
          className: session.partnerSide.locked ? "ptg-chip gold" : "ptg-chip",
          dataset: { tradePartnerLockBadge: String(session.partnerSide.locked) },
          text: session.partnerSide.locked ? "🔒 Đã khóa" : "🔓 Chưa khóa",
        }),
        createDomNode(this.doc, "span", {
          className: session.partnerSide.confirmed ? "ptg-chip good" : "ptg-chip",
          dataset: { tradePartnerConfirmBadge: String(session.partnerSide.confirmed) },
          text: session.partnerSide.confirmed ? "✅ Đã xác nhận" : "Chưa xác nhận",
        }),
      ],
    });

    const pLvl = session.partnerSide.level !== undefined ? ` · Cấp ${session.partnerSide.level}` : "";
    rightPane.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        children: [
          createDomNode(this.doc, "span", {
            text: `ĐỐI PHƯƠNG: ${session.partnerSide.username}${pLvl} (${session.partnerSide.items.length}/${TRADE_MAX_SLOTS})`,
          }),
          partnerBadges,
        ],
      })
    );

    const partnerGrid = createDomNode(this.doc, "div", {
      className: "ptg-slot-grid",
      dataset: { tradePartnerGrid: "true" },
    });
    if (session.partnerSide.items.length === 0) {
      partnerGrid.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-item-slot empty",
          text: "Chưa đặt món",
        })
      );
    } else {
      for (const offer of session.partnerSide.items) {
        const slot = createItemSlotNode(this.doc, offer.item, {
          qtyOverride: offer.qty,
          sourceLabel: `Từ ${session.partnerSide.username}`,
          selected: this.inspectedItem?.item.uid === offer.uid,
          onInspect: (inst) => this._inspect(inst, `Từ ${session.partnerSide.username}`),
          onClick: (inst) => this._inspect(inst, `Từ ${session.partnerSide.username}`),
        });
        partnerGrid.appendChild(slot);
      }
    }
    rightPane.appendChild(partnerGrid);

    rightPane.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-gold-row",
        children: [
          createDomNode(this.doc, "span", { text: "💰 Vàng đối phương đặt:" }),
          createDomNode(this.doc, "span", {
            className: "ptg-chip gold",
            dataset: { tradePartnerGold: String(session.partnerSide.gold) },
            text: formatGold(session.partnerSide.gold),
          }),
        ],
      })
    );

    rightPane.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-muted",
        text: "💡 Di chuột hoặc chạm vào bất kỳ vật phẩm nào của đối phương để kiểm tra đủ chỉ số, +cường hóa, sắc tố & dòng phụ.",
      })
    );

    // BOTTOM: Bag Picker + Detail Inspector
    const bottom = createDomNode(this.doc, "div", { className: "ptg-trade-bottom" });
    scroll.appendChild(bottom);

    // Bag Picker Panel
    const bagPanel = createDomNode(this.doc, "div", { className: "ptg-panel" });
    bottom.appendChild(bagPanel);

    const filterAllBtn = createDomNode(this.doc, "button", {
      className: `ptg-btn sm${this.bagFilter === "all" ? " active" : ""}`,
      text: "Tất cả",
      attrs: { type: "button" },
      dataset: { tradeBagFilter: "all" },
    });
    filterAllBtn.addEventListener("click", () => {
      this.bagFilter = "all";
      this.render();
    });

    const filterTradableBtn = createDomNode(this.doc, "button", {
      className: `ptg-btn sm${this.bagFilter === "tradable" ? " active" : ""}`,
      text: "Có thể giao dịch",
      attrs: { type: "button" },
      dataset: { tradeBagFilter: "tradable" },
    });
    filterTradableBtn.addEventListener("click", () => {
      this.bagFilter = "tradable";
      this.render();
    });

    const searchInput = createDomNode(this.doc, "input", {
      className: "ptg-input",
      attrs: { type: "text", placeholder: "Tìm vật phẩm trong túi...", value: this.bagSearch },
      dataset: { tradeBagSearch: "true" },
    }) as HTMLInputElement;
    searchInput.value = this.bagSearch;
    const bagGrid = createDomNode(this.doc, "div", {
      className: "ptg-slot-grid",
      dataset: { tradeBagGrid: "true" },
    });

    const offeredQtyByUid = new Map<string, number>();
    for (const o of session.mySide.items) {
      offeredQtyByUid.set(o.uid, (offeredQtyByUid.get(o.uid) ?? 0) + o.qty);
    }

    const getFilteredBag = () =>
      this.state.bag.map(normalizeBagEntry).filter(({ item, tradability }) => {
        if (this.bagFilter === "tradable" && !tradability.tradable) return false;
        if (this.bagSearch) {
          const name = (ITEMS[item.defId]?.name ?? item.defId).toLowerCase();
          if (!name.includes(this.bagSearch) && !item.defId.toLowerCase().includes(this.bagSearch)) return false;
        }
        return true;
      });

    const populateBagGrid = () => {
      bagGrid.replaceChildren();
      const filteredBag = getFilteredBag();
      for (const { item, tradability } of filteredBag) {
        const def = ITEMS[item.defId];
        const offeredQty = offeredQtyByUid.get(item.uid) ?? 0;
        const availQty = Math.max(0, item.qty - offeredQty);
        const isStackable = def ? def.category !== "equipment" || item.qty > 1 : item.qty > 1;

        const slot = createItemSlotNode(this.doc, item, {
          qtyOverride: availQty > 0 ? availQty : item.qty,
          tradability,
          sourceLabel: "Trong túi",
          selected: this.pickerUid === item.uid || this.inspectedItem?.item.uid === item.uid,
          onInspect: (inst) => this._inspect(inst, "Trong túi", tradability),
          onClick: (inst) => {
            this._inspect(inst, "Trong túi", tradability);
            if (!tradability.tradable || !canEditOffer || availQty <= 0) return;

            if (isStackable) {
              this.pickerUid = inst.uid;
              this.pickerQty = clampInt(this.pickerQty, 1, availQty);
              this.render();
              return;
            }

            if (session.mySide.items.length >= TRADE_MAX_SLOTS) return;
            const nextItems = [
              ...session.mySide.items.map((x) => ({ uid: x.uid, qty: x.qty })),
              { uid: inst.uid, qty: 1 },
            ];
            this._emitOfferUpdate(session, nextItems, this.goldDraft ?? session.mySide.gold);
          },
        });
        bagGrid.appendChild(slot);
      }
      if (filteredBag.length === 0) {
        bagGrid.appendChild(
          createDomNode(this.doc, "div", {
            className: "ptg-muted",
            text: "Không có vật phẩm phù hợp bộ lọc.",
          })
        );
      }
      this.callbacks.syncItemIcons?.(bagGrid);
    };

    searchInput.addEventListener("input", () => {
      this.bagSearch = searchInput.value.trim().toLowerCase();
      populateBagGrid();
    });

    bagPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        children: [
          createDomNode(this.doc, "span", {
            text: `🎒 TÚI ĐỒ (${this.state.bag.length}${this.state.bagCapacity ? `/${this.state.bagCapacity}` : ""})`,
          }),
          createDomNode(this.doc, "div", {
            className: "ptg-filter-row",
            children: [filterAllBtn, filterTradableBtn],
          }),
        ],
      })
    );
    bagPanel.appendChild(searchInput);
    populateBagGrid();
    bagPanel.appendChild(bagGrid);

    const normalizedBag = getFilteredBag();

    // Inline Stackable Quantity Picker
    if (this.pickerUid) {
      const pickedEntry = normalizedBag.find((e) => e.item.uid === this.pickerUid);
      const pickedItem = pickedEntry?.item;
      const offeredQty = pickedItem ? offeredQtyByUid.get(pickedItem.uid) ?? 0 : 0;
      const avail = pickedItem ? Math.max(0, pickedItem.qty - offeredQty) : 0;
      if (pickedItem && avail > 0 && pickedEntry?.tradability.tradable) {
        const clamped = clampInt(this.pickerQty, 1, avail);
        this.pickerQty = clamped;

        const qtyInput = createDomNode(this.doc, "input", {
          className: "ptg-input",
          attrs: { type: "number", min: "1", max: String(avail), value: String(clamped) },
          dataset: { tradeQtyInput: "true" },
        }) as HTMLInputElement;
        qtyInput.value = String(clamped);
        qtyInput.addEventListener("input", () => {
          this.pickerQty = clampInt(Number(qtyInput.value), 1, avail);
        });
        qtyInput.addEventListener("change", () => {
          this.pickerQty = clampInt(Number(qtyInput.value), 1, avail);
          qtyInput.value = String(this.pickerQty);
        });

        const maxBtn = createDomNode(this.doc, "button", {
          className: "ptg-btn sm",
          text: `Max (${avail})`,
          attrs: { type: "button" },
          dataset: { action: "qty-max" },
        });
        maxBtn.addEventListener("click", () => {
          this.pickerQty = avail;
          qtyInput.value = String(avail);
        });

        const addBtn = createDomNode(this.doc, "button", {
          className: "ptg-btn primary sm",
          text: "Thêm Vào Đề Nghị",
          attrs: { type: "button", ...(canEditOffer ? {} : { disabled: "true" }) },
          dataset: { action: "add-offered-qty", uid: pickedItem.uid },
        });
        addBtn.addEventListener("click", () => {
          if (!canEditOffer) return;
          const amount = clampInt(Number(qtyInput.value), 1, avail);
          const existingIdx = session.mySide.items.findIndex((x) => x.uid === pickedItem.uid);
          const nextItems = session.mySide.items.map((x) => ({ uid: x.uid, qty: x.qty }));
          if (existingIdx >= 0) {
            nextItems[existingIdx] = { uid: pickedItem.uid, qty: nextItems[existingIdx].qty + amount };
          } else if (nextItems.length < TRADE_MAX_SLOTS) {
            nextItems.push({ uid: pickedItem.uid, qty: amount });
          }
          this.pickerUid = null;
          this._emitOfferUpdate(session, nextItems, this.goldDraft ?? session.mySide.gold);
        });

        bagPanel.appendChild(
          createDomNode(this.doc, "div", {
            className: "ptg-qty-picker",
            dataset: { tradeQtyPicker: pickedItem.uid },
            children: [
              createDomNode(this.doc, "span", {
                text: `Chọn số lượng (${ITEMS[pickedItem.defId]?.name ?? pickedItem.defId}, tối đa ${avail}):`,
              }),
              qtyInput,
              maxBtn,
              addBtn,
            ],
          })
        );
      }
    }

    // Detail Inspector Panel (never hides stats on partner items!)
    const inspectorWrap = createDomNode(this.doc, "div", { className: "ptg-panel" });
    bottom.appendChild(inspectorWrap);

    inspectorWrap.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        text: "🔍 SOI CHI TIẾT VẬT PHẨM",
      })
    );

    const inspectorBody = createDomNode(this.doc, "div", {
      className: "ptg-inspector",
      dataset: { tradeInspector: "true" },
    });
    this.inspectorEl = inspectorBody;

    const defaultInspect =
      this.inspectedItem ??
      (session.partnerSide.items[0]
        ? { item: session.partnerSide.items[0].item, sourceLabel: `Từ ${session.partnerSide.username}` }
        : session.mySide.items[0]
          ? { item: session.mySide.items[0].item, sourceLabel: "Đề nghị của bạn" }
          : null);

    renderItemInspectorContent(
      this.doc,
      inspectorBody,
      defaultInspect?.item ?? null,
      defaultInspect
        ? { sourceLabel: defaultInspect.sourceLabel, tradability: defaultInspect.tradability }
        : undefined
    );
    inspectorWrap.appendChild(inspectorBody);

    this.callbacks.syncItemIcons?.(this.root);
  }
}
