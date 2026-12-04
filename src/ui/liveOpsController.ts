import {
  ATTENDANCE_7_DAY_REWARDS,
  ATTENDANCE_CATCHUP_COST_GOLD,
  getUtcPlus7DateKey,
  resolveAttendanceDayReward,
} from "../data/attendanceRewards";
import { ITEMS } from "../data/items";
import { sfx } from "../audio/chiptuneSynth";
import type { PixTelOpenWorldGame } from "../game";
import type { ClientMailView } from "../net/mailboxClient";
import type { AttendanceStatusResponse } from "../net/attendanceClient";
import type { ActiveEventView as ServerActiveEventView } from "../data/eventDefinitions";
import {
  AttendanceModalUI,
  type AttendanceDayView,
} from "./AttendanceModal";
import {
  EventModalUI,
  type ActiveEventView as EventModalEventView,
  type GiftCodeFeedbackView,
} from "./EventModal";
import { GiftCodeApiError } from "../net/giftCodeClient";
import {
  MAILBOX_FULL_BAG_WARNING,
  MailboxModalUI,
  type MailEntryView,
} from "./MailboxModal";

function summarizeGiftCodeRewards(rewards: { gold?: number; items?: Array<{ defId: string; qty: number }> }): string {
  const parts: string[] = [];
  if (rewards.gold && rewards.gold > 0) parts.push(`${rewards.gold.toLocaleString("vi-VN")} Vàng`);
  for (const item of rewards.items ?? []) {
    parts.push(`${ITEMS[item.defId]?.name ?? item.defId} x${item.qty}`);
  }
  return parts.join(" + ");
}

/** Redeems a gift code through the authoritative server and maps the outcome to modal feedback. */
export async function redeemGiftCodeForGame(
  game: PixTelOpenWorldGame,
  rawCode: string
): Promise<GiftCodeFeedbackView> {
  if (!game.giftCodeClient.hasAccount) {
    return { kind: "error", message: "Cần đăng nhập tài khoản để đổi mã quà tặng." };
  }
  try {
    const res = await game.giftCodeClient.redeemCode(rawCode);
    sfx.playChestOpen();
    void game.refreshLiveOpsBadges().catch(() => {});
    return {
      kind: "success",
      code: res.code,
      message: `Đổi mã ${res.code} thành công! Quà đã gửi vào Hòm Thư.`,
      mailId: res.mailId,
      rewardsSummary: summarizeGiftCodeRewards(res.rewards),
    };
  } catch (err) {
    if (err instanceof GiftCodeApiError && err.status === 429) {
      return {
        kind: "rate_limited",
        message: err.message,
        ...(err.retryAfterSeconds !== undefined ? { retryAfterSec: err.retryAfterSeconds } : {}),
      };
    }
    return {
      kind: "error",
      message: err instanceof Error ? err.message : "Không thể đổi mã quà tặng.",
    };
  }
}

function mapServerEventToView(ev: ServerActiveEventView): EventModalEventView {
  return {
    id: ev.id,
    title: ev.title,
    subtitle: ev.subtitle,
    bannerColor: ev.bannerColor,
    startsAt: ev.startsAt,
    endsAt: ev.endsAt,
    enabled: ev.enabled,
    currencyName: ev.currencyName,
    currencyBalance: ev.currencyBalance,
    points: ev.points,
    tasks: ev.tasks.map((task) => ({
      id: task.id,
      title: task.title,
      description: task.description,
      actionKind: task.actionKind,
      currentCount: task.currentCount,
      targetCount: task.targetCount,
      rewardCurrency: task.rewardCurrency,
      rewardPoints: task.rewardPoints,
      claimed: task.claimed,
    })),
    milestones: ev.milestones.map((ms) => ({
      id: ms.id,
      title: ms.title,
      pointsRequired: ms.pointsRequired,
      rewards: {
        gold: ms.rewards.gold,
        currency: ms.rewards.currency,
        items: (ms.rewards.items ?? []).map((item) => ({
          defId: item.defId,
          qty: item.qty,
          label: ITEMS[item.defId]?.name,
          rarity: ITEMS[item.defId]?.rarity,
        })),
      },
      claimed: ms.claimed,
    })),
    shopItems: ev.shopItems.map((offer) => ({
      offerId: offer.offerId,
      itemId: offer.itemId,
      itemName: ITEMS[offer.itemId]?.name,
      rarity: ITEMS[offer.itemId]?.rarity,
      qty: offer.qty,
      cost: offer.cost,
      purchasedCount: offer.purchasedByUser,
      purchaseLimitPerUser: offer.purchaseLimitPerUser,
      globalRemainingStock: offer.remainingGlobalStock,
      ...(offer.minLevel !== undefined ? { minLevel: offer.minLevel } : {}),
      eventOnly: ITEMS[offer.itemId]?.eventOnly === true,
    })),
  };
}

function mapClientMailToEntry(mail: ClientMailView): MailEntryView {
  return {
    id: mail.id,
    sourceKind: mail.sourceKind,
    sourceRef: mail.sourceRef ?? undefined,
    title: mail.title,
    body: mail.body,
    gold: mail.attachments.gold,
    items: mail.attachments.items.map((item) => ({
      defId: item.defId,
      qty: item.qty,
      ...(item.enhanceLevel !== undefined ? { enhanceLevel: item.enhanceLevel } : {}),
      ...(item.infusedElement !== undefined ? { infusedElement: item.infusedElement } : {}),
      ...(item.bonusStats !== undefined ? { bonusStats: item.bonusStats } : {}),
      name: ITEMS[item.defId]?.name,
      rarity: ITEMS[item.defId]?.rarity,
    })),
    claimedAttachmentIndices: [...mail.claimedAttachmentIndices],
    goldClaimed: mail.goldClaimed,
    readAt: mail.readAt,
    claimedAt: mail.claimedAt,
    expiresAt: mail.expiresAt,
    createdAt: mail.createdAt,
  };
}

function buildGuestAttendanceDays(game: PixTelOpenWorldGame): AttendanceDayView[] {
  const classId = game.player?.classId ?? "prism_knight";
  return ATTENDANCE_7_DAY_REWARDS.map((def) => {
    const resolved = resolveAttendanceDayReward(def.dayIndex, classId);
    return {
      dayIndex: def.dayIndex as AttendanceDayView["dayIndex"],
      title: resolved.title,
      status: "locked_future",
      gold: resolved.gold,
      items: resolved.items.map((item) => ({
        defId: item.defId,
        qty: item.qty,
        ...(item.enhanceLevel !== undefined ? { enhanceLevel: item.enhanceLevel } : {}),
        label: ITEMS[item.defId]?.name,
        rarity: ITEMS[item.defId]?.rarity,
      })),
      isMilestone: resolved.isMilestone,
      classPreviewNote: resolved.isMilestone ? resolved.subtitle : undefined,
      catchupCostGold: ATTENDANCE_CATCHUP_COST_GOLD,
    };
  });
}

function mapAttendanceStatusDays(status: AttendanceStatusResponse): AttendanceDayView[] {
  return status.days.map((day) => ({
    dayIndex: day.dayIndex as AttendanceDayView["dayIndex"],
    title: day.title,
    status: day.status,
    gold: day.rewards.gold,
    items: day.rewards.items.map((item) => ({
      defId: item.defId,
      qty: item.qty,
      ...(item.enhanceLevel !== undefined ? { enhanceLevel: item.enhanceLevel } : {}),
      label: ITEMS[item.defId]?.name,
      rarity: ITEMS[item.defId]?.rarity,
    })),
    isMilestone: day.isMilestone,
    classPreviewNote: day.isMilestone ? day.subtitle : undefined,
    claimedDateUtc7: day.claimedDateUtc7 ?? null,
    catchupCostGold: day.catchupCostGold,
  }));
}

export class MailboxModalController {
  readonly ui: MailboxModalUI;
  private visible = false;

  constructor(private readonly game: PixTelOpenWorldGame) {
    this.ui = new MailboxModalUI({
      callbacks: {
        onClose: () => {
          this.visible = false;
          if (this.game.activeModal === "mailbox") {
            this.game.setModal(null);
          }
        },
        onRefresh: () => this.reloadMails(),
        onMarkRead: (mailId) => {
          void this.handleMarkRead(mailId);
        },
        onClaimMail: (mailId) => {
          void this.handleClaimMail(mailId);
        },
        onClaimAll: () => {
          void this.handleClaimAll();
        },
      },
    });
  }

  show(): void {
    this.visible = true;
    const isGuest = !this.game.mailboxClient.hasAccount;
    this.ui.show({
      isGuest,
      mails: isGuest ? [] : this.game.mailboxClient.mails.map(mapClientMailToEntry),
      bagUsed: this.game.inv.bag.length,
      bagCapacity: this.game.inv.bagCapacity,
      loading: !isGuest,
      banner: null,
    });
    if (!isGuest) {
      void this.reloadMails();
    }
  }

  hide(): void {
    this.visible = false;
    this.ui.hide();
  }

  refresh(): void {
    if (!this.visible) return;
    const isGuest = !this.game.mailboxClient.hasAccount;
    this.ui.setState({
      isGuest,
      mails: isGuest ? [] : this.game.mailboxClient.mails.map(mapClientMailToEntry),
      bagUsed: this.game.inv.bag.length,
      bagCapacity: this.game.inv.bagCapacity,
      nowMs: this.game.mailboxClient.serverNow
        ? Date.parse(this.game.mailboxClient.serverNow)
        : Date.now(),
    });
  }

  async reloadMails(): Promise<void> {
    if (!this.game.mailboxClient.hasAccount) {
      this.refresh();
      return;
    }
    this.ui.setState({ loading: true });
    try {
      await this.game.mailboxClient.listMail();
      this.game.syncMailboxCountsFromClient();
      this.ui.setState({
        loading: false,
        mails: this.game.mailboxClient.mails.map(mapClientMailToEntry),
        bagUsed: this.game.inv.bag.length,
        bagCapacity: this.game.inv.bagCapacity,
        nowMs: this.game.mailboxClient.serverNow
          ? Date.parse(this.game.mailboxClient.serverNow)
          : Date.now(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể tải Hòm Thư.";
      this.ui.setState({
        loading: false,
        banner: { kind: "error", message: msg },
      });
    }
  }

  private async handleMarkRead(mailId: string): Promise<void> {
    if (!this.game.mailboxClient.hasAccount) return;
    try {
      await this.game.mailboxClient.markRead(mailId);
      this.game.syncMailboxCountsFromClient();
      this.refresh();
    } catch {
      // Non-fatal; next list refresh will sync read state.
    }
  }

  private async handleClaimMail(mailId: string): Promise<void> {
    if (!this.game.mailboxClient.hasAccount) return;
    this.ui.setState({ claimingMailId: mailId, banner: null });
    try {
      const res = await this.game.mailboxClient.claimMail(mailId);
      this.game.syncMailboxCountsFromClient();
      this.ui.setState({
        claimingMailId: null,
        mails: this.game.mailboxClient.mails.map(mapClientMailToEntry),
        bagUsed: this.game.inv.bag.length,
        bagCapacity: this.game.inv.bagCapacity,
      });
      if (res.partialClaim || res.remainingItems.length > 0) {
        sfx.playUiClick();
        this.ui.showPartialClaimWarning(
          `Còn ${res.remainingItems.length} vật phẩm chưa nhận.`,
          mailId
        );
      } else if (res.transferred) {
        sfx.playChestOpen();
        this.ui.setState({
          banner: {
            kind: "success",
            message: "🎁 Đã nhận quà vào Túi đồ an toàn!",
            mailId,
          },
        });
      } else {
        this.ui.showPartialClaimWarning(MAILBOX_FULL_BAG_WARNING, mailId);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể nhận quà từ thư.";
      this.ui.setState({
        claimingMailId: null,
        banner: { kind: "error", message: msg, mailId },
      });
    }
  }

  private async handleClaimAll(): Promise<void> {
    if (!this.game.mailboxClient.hasAccount) return;
    this.ui.setState({ claimingAll: true, banner: null });
    try {
      const res = await this.game.mailboxClient.claimAll();
      this.game.syncMailboxCountsFromClient();
      this.ui.setState({
        claimingAll: false,
        mails: this.game.mailboxClient.mails.map(mapClientMailToEntry),
        bagUsed: this.game.inv.bag.length,
        bagCapacity: this.game.inv.bagCapacity,
      });
      if (res.remainingItemsCount > 0 || res.partialMailCount > 0) {
        sfx.playUiClick();
        this.ui.showPartialClaimWarning(
          `Đã nhận ${res.claimedMailCount} thư · còn ${res.remainingItemsCount} vật phẩm giữ an toàn trong Hòm Thư.`
        );
      } else if (res.claimedMailCount > 0) {
        sfx.playChestOpen();
        this.ui.setState({
          banner: {
            kind: "success",
            message: `🎁 Đã nhận tất cả quà từ ${res.claimedMailCount} thư!`,
          },
        });
      } else {
        this.ui.setState({
          banner: {
            kind: "info",
            message: "Không có vật phẩm hoặc vàng nào có thể nhận thêm lúc này.",
          },
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể nhận tất cả thư.";
      this.ui.setState({
        claimingAll: false,
        banner: { kind: "error", message: msg },
      });
    }
  }
}

export class AttendanceModalController {
  readonly ui: AttendanceModalUI;
  private visible = false;

  constructor(private readonly game: PixTelOpenWorldGame) {
    this.ui = new AttendanceModalUI({
      callbacks: {
        onClose: () => {
          this.visible = false;
          if (this.game.activeModal === "attendance") {
            this.game.setModal(null);
          }
        },
        onClaimDay: (dayIndex, kind) => {
          void this.handleClaimDay(dayIndex, kind);
        },
        onOpenMailbox: () => {
          this.game.setModal("mailbox");
        },
        onOpenEventGiftCode: () => {
          this.game.setModal("events");
        },
        onRedeemGiftCode: async (code) => {
          const feedback = await redeemGiftCodeForGame(this.game, code);
          this.ui.setState({ giftCodeFeedback: feedback });
        },
      },
    });
  }

  show(): void {
    this.visible = true;
    const isGuest = !this.game.attendanceClient.hasAccount;
    const cached = this.game.attendanceClient.lastStatus;
    this.ui.show({
      isGuest,
      classId: this.game.player?.classId ?? "prism_knight",
      serverDateUtc7: cached?.serverDateUtc7 ?? getUtcPlus7DateKey(),
      currentDayIndex: cached?.unlockedDayIndex ?? 1,
      unlockedDayIndex: cached?.unlockedDayIndex ?? 1,
      playerGold: this.game.inv.gold,
      catchupCostGold: cached?.catchupCostGold ?? ATTENDANCE_CATCHUP_COST_GOLD,
      days: isGuest
        ? buildGuestAttendanceDays(this.game)
        : cached
          ? mapAttendanceStatusDays(cached)
          : buildGuestAttendanceDays(this.game),
      banner: null,
      pendingCatchupDay: null,
    });
    if (!isGuest) {
      void this.reloadStatus();
    }
  }

  hide(): void {
    this.visible = false;
    this.ui.hide();
  }

  refresh(): void {
    if (!this.visible) return;
    const isGuest = !this.game.attendanceClient.hasAccount;
    const cached = this.game.attendanceClient.lastStatus;
    this.ui.setState({
      isGuest,
      classId: this.game.player?.classId ?? "prism_knight",
      playerGold: this.game.inv.gold,
      ...(cached
        ? {
            serverDateUtc7: cached.serverDateUtc7,
            currentDayIndex: cached.unlockedDayIndex,
            unlockedDayIndex: cached.unlockedDayIndex,
            catchupCostGold: cached.catchupCostGold,
            days: mapAttendanceStatusDays(cached),
          }
        : isGuest
          ? { days: buildGuestAttendanceDays(this.game) }
          : {}),
    });
  }

  async reloadStatus(): Promise<void> {
    if (!this.game.attendanceClient.hasAccount) {
      this.refresh();
      return;
    }
    try {
      const status = await this.game.attendanceClient.getStatus({
        classId: this.game.player?.classId ?? "prism_knight",
      });
      this.game.syncAttendanceCountsFromClient();
      this.ui.setState({
        isGuest: false,
        classId: status.classId,
        serverDateUtc7: status.serverDateUtc7,
        currentDayIndex: status.unlockedDayIndex,
        unlockedDayIndex: status.unlockedDayIndex,
        playerGold: status.playerGold ?? this.game.inv.gold,
        catchupCostGold: status.catchupCostGold,
        days: mapAttendanceStatusDays(status),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể tải lịch điểm danh.";
      this.ui.setState({
        banner: { kind: "error", message: msg },
      });
    }
  }

  private async handleClaimDay(dayIndex: number, kind: "daily" | "catchup"): Promise<void> {
    if (!this.game.attendanceClient.hasAccount) return;
    this.ui.setState({ claimingDay: dayIndex, banner: null });
    try {
      const res = await this.game.attendanceClient.claimDay({
        dayIndex,
        kind,
        classId: this.game.player?.classId ?? "prism_knight",
      });
      this.game.syncAttendanceCountsFromClient();
      void this.game.refreshLiveOpsBadges().catch(() => {});
      sfx.playChestOpen();
      this.ui.setState({
        claimingDay: null,
        serverDateUtc7: res.status.serverDateUtc7,
        currentDayIndex: res.status.unlockedDayIndex,
        unlockedDayIndex: res.status.unlockedDayIndex,
        playerGold: res.status.playerGold ?? this.game.inv.gold,
        days: mapAttendanceStatusDays(res.status),
        banner: {
          kind: "success",
          message: `🎁 Đã điểm danh Ngày ${dayIndex}! Quà đã được gửi an toàn vào Hòm Thư.`,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể điểm danh ngày này.";
      this.ui.setState({
        claimingDay: null,
        banner: { kind: "error", message: msg },
      });
    }
  }
}


export class EventModalController {
  readonly ui: EventModalUI;
  private visible = false;
  private events: ServerActiveEventView[] = [];
  private selectedEventId: string | null = null;

  constructor(private readonly game: PixTelOpenWorldGame) {
    this.ui = new EventModalUI({
      callbacks: {
        onClose: () => {
          this.visible = false;
          if (this.game.activeModal === "events") {
            this.game.setModal(null);
          }
        },
        onClaimTask: (eventId, taskId) => this.runAction(`task:${taskId}`, async () => {
          const res = await this.game.eventClient.claimTask(eventId, taskId);
          return res.delivery.mailId
            ? "🎁 Đã nhận thưởng nhiệm vụ! Phần dư đã gửi vào Hòm Thư."
            : "🎁 Đã nhận thưởng nhiệm vụ sự kiện!";
        }),
        onClaimMilestone: (eventId, milestoneId) => this.runAction(`ms:${milestoneId}`, async () => {
          const res = await this.game.eventClient.claimMilestone(eventId, milestoneId);
          return res.delivery.mailId
            ? "🏆 Đã nhận mốc thưởng! Phần dư đã gửi vào Hòm Thư."
            : "🏆 Đã nhận mốc thưởng sự kiện!";
        }),
        onBuyShopOffer: (eventId, offerId) => this.runAction(`shop:${offerId}`, async () => {
          const res = await this.game.eventClient.buyShopOffer(eventId, offerId, 1);
          return res.delivery.mailId
            ? "🛒 Mua thành công! Túi đầy nên vật phẩm đã vào Hòm Thư."
            : "🛒 Đổi vật phẩm sự kiện thành công!";
        }),
        onRedeemGiftCode: async (code) => {
          this.ui.setState({ giftCodeSubmitting: true, giftCodeFeedback: null });
          const feedback = await redeemGiftCodeForGame(this.game, code);
          this.ui.setState({ giftCodeSubmitting: false, giftCodeFeedback: feedback });
        },
        onOpenMailbox: () => {
          this.game.setModal("mailbox");
        },
        onSelectEvent: (eventId) => {
          this.selectedEventId = eventId;
          this.render();
        },
      },
    });
  }

  show(): void {
    this.visible = true;
    const isGuest = !this.game.eventClient.hasAccount;
    this.ui.show({
      isGuest,
      playerLevel: this.game.player?.level ?? 1,
      nowMs: Date.now(),
      event: null,
      events: [],
      banner: null,
      giftCodeFeedback: null,
    });
    if (!isGuest) {
      void this.reloadEvents();
    }
  }

  hide(): void {
    this.visible = false;
    this.ui.hide();
  }

  refresh(): void {
    if (!this.visible) return;
    this.render();
  }

  async reloadEvents(): Promise<void> {
    if (!this.game.eventClient.hasAccount) {
      this.render();
      return;
    }
    try {
      this.events = await this.game.eventClient.getActiveEvents();
      if (!this.events.some((ev) => ev.id === this.selectedEventId)) {
        this.selectedEventId = this.events[0]?.id ?? null;
      }
      this.render();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể tải sự kiện.";
      this.ui.setState({ banner: { kind: "error", message: msg } });
    }
  }

  private render(): void {
    const isGuest = !this.game.eventClient.hasAccount;
    const views = isGuest ? [] : this.events.map(mapServerEventToView);
    const selected = views.find((ev) => ev.id === this.selectedEventId) ?? views[0] ?? null;
    const serverNow = this.events[0]?.serverNow;
    this.ui.setState({
      isGuest,
      playerLevel: this.game.player?.level ?? 1,
      nowMs: serverNow ? Date.parse(serverNow) : Date.now(),
      event: selected,
      events: views,
    });
  }

  private async runAction(actionKey: string, action: () => Promise<string>): Promise<void> {
    if (!this.game.eventClient.hasAccount) return;
    this.ui.setState({ busyActionKey: actionKey, banner: null });
    try {
      const message = await action();
      sfx.playChestOpen();
      await this.reloadEvents();
      void this.game.refreshLiveOpsBadges().catch(() => {});
      this.ui.setState({ busyActionKey: null, banner: { kind: "success", message } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể thực hiện thao tác sự kiện.";
      this.ui.setState({ busyActionKey: null, banner: { kind: "error", message: msg } });
    }
  }
}
