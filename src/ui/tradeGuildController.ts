import { hasBackendApi } from "../config/api";
import { hasGuildPermission } from "../data/guildConfig";
import { isItemTradable, type TradeSessionSnapshot } from "../systems/tradeRules";
import { uiRarityFx } from "../vfx/uiRarityFx";
import type { PixTelOpenWorldGame } from "../game";
import {
  GuildModalUI,
  type GuildDetailView,
  type GuildModalViewState,
  type GuildTabId,
} from "./GuildModal";
import {
  TradeModalUI,
  type TradeBagItemEntry,
  type TradeModalViewState,
  type TradeSessionPhase,
  type TradeSessionView,
  type TradeSideOfferView,
} from "./TradeModal";

function mapSideView(
  side: TradeSessionSnapshot["initiator"]
): TradeSideOfferView {
  return {
    userId: side.userId,
    username: side.username,
    items: side.items.map((entry) => ({
      uid: entry.uid,
      defId: entry.defId,
      qty: entry.qty,
      item: entry.item,
    })),
    gold: side.gold,
    locked: side.locked,
    confirmed: side.confirmed,
    disconnectedAt: side.disconnectedAt ?? null,
  };
}

export class TradeModalController {
  readonly ui: TradeModalUI;
  private busy = false;
  private statusMessage: string | null = null;
  private userDismissedSessionId: string | null = null;

  constructor(private readonly game: PixTelOpenWorldGame) {
    this.ui = new TradeModalUI({
      callbacks: {
        onAcceptInvite: (tradeId) => {
          void this.runAction(async () => {
            await this.game.tradeClient.respond(tradeId, true);
            if (this.game.activeModal !== "trade") {
              this.game.setModal("trade");
            }
          });
        },
        onDeclineInvite: (tradeId) => {
          void this.runAction(async () => {
            await this.game.tradeClient.respond(tradeId, false);
          });
        },
        onCancelTrade: (tradeId) => {
          void this.runAction(async () => {
            await this.game.tradeClient.cancelTrade(tradeId, "user_cancelled");
          });
        },
        onSetOffer: (tradeId, items, gold, expectedRevision) => {
          void this.runAction(async () => {
            await this.game.tradeClient.setOffer(tradeId, items, gold, expectedRevision);
          });
        },
        onLockOffer: (tradeId, locked, expectedRevision) => {
          void this.runAction(async () => {
            if (locked) {
              await this.game.tradeClient.lockOffer(tradeId, expectedRevision);
            } else {
              await this.game.tradeClient.unlockOffer(tradeId, expectedRevision);
            }
          });
        },
        onConfirmTrade: (tradeId, expectedRevision) => {
          void this.runAction(async () => {
            await this.game.tradeClient.confirmTrade(tradeId, expectedRevision);
          });
        },
        onClose: () => {
          this.userDismissedSessionId = this.game.tradeClient.session?.id ?? null;
          this.game.setModal(null);
        },
        onDismissError: () => {
          this.game.tradeClient.lastError = null;
          this.refresh();
        },
        syncItemIcons: (container) => {
          uiRarityFx.syncContainer(container);
        },
      },
    });
  }

  private async runAction(fn: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.refresh();
    try {
      await fn();
    } catch {
      // TradeClient already records lastError and triggers onError
    } finally {
      this.busy = false;
      this.refresh();
    }
  }

  buildViewState(): TradeModalViewState {
    const isGuest = this.game.saveSys.isGuestMode;
    const connected = this.game.gateway.status === "connected";
    const boundUids = this.game.getEquippedAndStarterUids();
    const bag: TradeBagItemEntry[] = this.game.inv.bag.map((item) => {
      const check = isItemTradable(item, { isEquipped: boundUids.has(item.uid) });
      return {
        item,
        tradable: check.tradable,
        untradableReason: check.reason,
      };
    });

    const snap = this.game.tradeClient.session;
    const myUserId = this.game.currentAccountUserId;
    let pendingInvite: TradeModalViewState["pendingInvite"] = null;
    let sessionView: TradeSessionView | null = null;

    if (snap) {
      const isPartner = myUserId ? snap.partner.userId === myUserId : false;
      if (snap.status === "pending_invite" && isPartner) {
        pendingInvite = {
          tradeId: snap.id,
          fromUserId: snap.initiator.userId,
          fromUsername: snap.initiator.username,
          expiresAt: snap.expiresAt ?? Date.now() + 30_000,
        };
      } else {
        const mySideRaw =
          myUserId && snap.partner.userId === myUserId ? snap.partner : snap.initiator;
        const partnerSideRaw =
          mySideRaw === snap.initiator ? snap.partner : snap.initiator;
        let phase: TradeSessionPhase = "negotiating";
        if (snap.status === "pending_invite") phase = "pending_outgoing";
        else if (snap.status === "locked") {
          phase = mySideRaw.confirmed && partnerSideRaw.confirmed ? "settling" : mySideRaw.confirmed ? "confirmed" : "locked";
        } else if (snap.status === "completed") phase = "settled";
        else if (snap.status === "cancelled") phase = "cancelled";
        else if (snap.status === "expired") phase = "expired";

        const remMs = this.game.tradeClient.getDisconnectRemainingMs();
        sessionView = {
          tradeId: snap.id,
          status: phase,
          offerRevision: snap.offerRevision,
          escrowStatus:
            snap.escrowStatus === "locked"
              ? "holding"
              : snap.escrowStatus === "settled"
                ? "settled"
                : snap.escrowStatus === "refunded"
                  ? "refunded"
                  : "none",
          partnerDisconnected: this.game.tradeClient.isPartnerDisconnected(),
          disconnectDeadlineAt: snap.disconnectDeadlineAt,
          disconnectRemainingSec: remMs !== null ? Math.ceil(remMs / 1000) : undefined,
          mySide: mapSideView(mySideRaw),
          partnerSide: mapSideView(partnerSideRaw),
          settledReason: snap.cancelReason ?? undefined,
        };
      }
    }

    const connError =
      !isGuest && !connected
        ? "Đang mất kết nối Gateway — giao dịch tạm dừng (giữ phiên tối đa 30 giây)."
        : null;

    return {
      connected,
      isGuest,
      playerLevel: this.game.player?.level ?? 1,
      playerGold: this.game.inv.gold,
      bagCapacity: this.game.inv.bagCapacity,
      bag,
      pendingInvite,
      session: sessionView,
      errorMessage: this.game.tradeClient.lastError?.message ?? connError,
      statusMessage: this.statusMessage,
      busy: this.busy,
      nowMs: Date.now(),
    };
  }

  refresh(): void {
    const state = this.buildViewState();
    this.ui.setState(state);
    if (!state.session) {
      if (this.ui.isVisible()) {
        this.ui.hide();
      }
      if (this.game.activeModal === "trade") {
        this.game.setModal(null);
      }
      return;
    }
    if (
      state.session.status === "pending_outgoing" &&
      this.userDismissedSessionId !== state.session.tradeId &&
      !this.ui.isVisible() &&
      this.game.running &&
      this.game.activeModal === null
    ) {
      this.game.setModal("trade");
    }
  }

  show(): void {
    const state = this.buildViewState();
    if (!state.session) {
      this.ui.setState(state);
      this.ui.hide();
      if (this.game.activeModal === "trade") {
        this.game.setModal(null);
      }
      return;
    }
    if (this.userDismissedSessionId === state.session.tradeId) {
      this.userDismissedSessionId = null;
    }
    this.ui.show(state);
  }

  hide(): void {
    this.ui.hide();
  }
}

export class GuildModalController {
  readonly ui: GuildModalUI;
  private busy = false;
  private errorMessage: string | null = null;
  private statusMessage: string | null = null;
  private activeTab: GuildTabId = "members";
  private searchQuery = "";
  private cachedGuild: GuildDetailView | null = null;
  private cachedSearch: GuildModalViewState["searchResults"] = [];
  private cachedInvites: GuildModalViewState["pendingInvites"] = [];
  private cachedRankings: GuildModalViewState["rankings"] = [];

  constructor(private readonly game: PixTelOpenWorldGame) {
    this.ui = new GuildModalUI({
      callbacks: {
        onTabChange: (tab) => {
          this.activeTab = tab;
          void this.reloadGuildData();
        },
        onSearchGuilds: (query) => {
          this.searchQuery = query;
          void this.runAction(async () => {
            if (!hasBackendApi()) {
              this.cachedSearch = [];
              return;
            }
            const list = await this.game.guildClient.searchGuilds({ query, limit: 25 });
            this.cachedSearch = list.map((g) => ({
              id: g.id,
              name: g.name,
              tag: g.tag,
              level: g.level,
              memberCount: g.memberCount,
              maxMembers: g.maxMembers,
              joinMode: g.joinMode,
              minLevel: g.minLevel,
              motd: g.motd,
              leaderName: g.leaderUsername ?? undefined,
            }));
          });
        },
        onCreateGuild: (input) => {
          void this.runAction(async () => {
            const res = await this.game.guildClient.createGuild(input);
            this.game.currentGuildId = res.guild.id;
            this.game.currentGuildTag = res.guild.tag;
            this.statusMessage = `Đã thành lập bang hội [${res.guild.tag}] ${res.guild.name}!`;
            await this.reloadGuildData();
          });
        },
        onApplyGuild: (guildId) => {
          void this.runAction(async () => {
            const res = await this.game.guildClient.applyToGuild(guildId);
            this.statusMessage = res.joined
              ? `Đã gia nhập bang hội [${res.guild.tag}] ${res.guild.name}!`
              : `Đã gửi đơn xin gia nhập [${res.guild.tag}] ${res.guild.name}.`;
            await this.reloadGuildData();
          });
        },
        onRespondInvite: (inviteId, accept) => {
          void this.runAction(async () => {
            const inv = this.cachedInvites?.find((i) => i.id === inviteId);
            if (!inv) return;
            await this.game.guildClient.respondToInvite(inv.guildId, inviteId, accept);
            this.statusMessage = accept ? "Đã chấp nhận lời mời vào bang hội!" : "Đã từ chối lời mời.";
            await this.reloadGuildData();
          });
        },
        onInvitePlayer: (username) => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.invitePlayer(this.cachedGuild.id, { username });
            this.statusMessage = `Đã gửi lời mời bang hội tới ${username}.`;
          });
        },
        onReviewApplication: (applicationId, accept) => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.reviewApplication(this.cachedGuild.id, applicationId, accept);
            await this.reloadGuildData();
          });
        },
        onPromoteDemote: (targetUserId, newRole) => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.promoteOrDemoteMember(this.cachedGuild.id, targetUserId, newRole);
            await this.reloadGuildData();
          });
        },
        onTransferLeader: (targetUserId) => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.transferLeadership(this.cachedGuild.id, targetUserId);
            this.statusMessage = "Đã chuyển giao quyền Bang Chủ.";
            await this.reloadGuildData();
          });
        },
        onKickMember: (targetUserId) => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.kickMember(this.cachedGuild.id, targetUserId);
            await this.reloadGuildData();
          });
        },
        onLeaveGuild: () => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.leaveGuild(this.cachedGuild.id);
            this.game.currentGuildId = null;
            this.game.currentGuildTag = null;
            this.cachedGuild = null;
            this.statusMessage = "Bạn đã rời khỏi bang hội.";
            await this.reloadGuildData();
          });
        },
        onDepositVaultItem: (uid, qty) => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.depositVaultItem(this.cachedGuild.id, uid, qty);
            await this.reloadGuildData();
          });
        },
        onWithdrawVaultItem: (uid, qty) => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.withdrawVaultItem(this.cachedGuild.id, uid, qty);
            await this.reloadGuildData();
          });
        },
        onDepositGold: (amount) => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.depositVaultGold(this.cachedGuild.id, amount);
            await this.reloadGuildData();
          });
        },
        onWithdrawGold: (amount) => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.withdrawVaultGold(this.cachedGuild.id, amount);
            await this.reloadGuildData();
          });
        },
        onClaimMission: (missionId) => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.claimMission(this.cachedGuild.id, missionId);
            this.statusMessage = "Đã nhận thưởng nhiệm vụ Bang Hội!";
            await this.reloadGuildData();
          });
        },
        onRefreshRankings: () => {
          void this.runAction(async () => {
            if (!hasBackendApi()) {
              this.cachedRankings = [];
              return;
            }
            const ranks = await this.game.guildClient.getRankings(25);
            this.cachedRankings = ranks.map((r) => ({
              rank: r.rank,
              guildId: r.guildId,
              name: r.name,
              tag: r.tag,
              level: r.level,
              xp: r.xp,
              weeklyContribution: r.weeklyContribution,
              memberCount: r.memberCount,
            }));
          });
        },
        onUpdateSettings: (input) => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.updateSettings(this.cachedGuild.id, input);
            this.statusMessage = "Đã lưu cài đặt Bang Hội.";
            await this.reloadGuildData();
          });
        },
        onDisbandGuild: () => {
          void this.runAction(async () => {
            if (!this.cachedGuild) return;
            await this.game.guildClient.disbandGuild(this.cachedGuild.id);
            this.game.currentGuildId = null;
            this.game.currentGuildTag = null;
            this.cachedGuild = null;
            this.statusMessage = "Bang hội đã được giải tán.";
            await this.reloadGuildData();
          });
        },
        onClose: () => {
          this.game.setModal(null);
        },
        onDismissError: () => {
          this.errorMessage = null;
          this.refresh();
        },
        syncItemIcons: (container) => {
          uiRarityFx.syncContainer(container);
        },
      },
    });
  }

  private async runAction(fn: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.errorMessage = null;
    this.refresh();
    try {
      await fn();
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : "Thao tác Bang Hội thất bại.";
    } finally {
      this.busy = false;
      this.refresh();
    }
  }

  async reloadGuildData(): Promise<void> {
    const isGuest = this.game.saveSys.isGuestMode || !this.game.guildClient.hasAccount;
    if (!hasBackendApi()) {
      this.cachedRankings = [];
      this.cachedSearch = [];
      if (isGuest) {
        this.cachedGuild = null;
      }
      this.refresh();
      return;
    }
    try {
      const ranksPromise = this.game.guildClient.getRankings(25).catch(() => []);
      if (isGuest) {
        const ranks = await ranksPromise;
        this.cachedRankings = ranks.map((r) => ({
          rank: r.rank,
          guildId: r.guildId,
          name: r.name,
          tag: r.tag,
          level: r.level,
          xp: r.xp,
          weeklyContribution: r.weeklyContribution,
          memberCount: r.memberCount,
        }));
        this.cachedGuild = null;
        this.refresh();
        return;
      }

      const [me, ranks] = await Promise.all([
        this.game.guildClient.getMyGuild(),
        ranksPromise,
      ]);
      this.cachedRankings = ranks.map((r) => ({
        rank: r.rank,
        guildId: r.guildId,
        name: r.name,
        tag: r.tag,
        level: r.level,
        xp: r.xp,
        weeklyContribution: r.weeklyContribution,
        memberCount: r.memberCount,
      }));
      this.cachedInvites = me.pendingInvites.map((inv) => ({
        id: inv.id,
        guildId: inv.guildId,
        guildName: inv.guildName,
        guildTag: inv.guildTag,
        userId: inv.userId,
        username: inv.username,
        kind: inv.kind,
        createdAt: Date.parse(inv.createdAt) || Date.now(),
      }));

      if (!me.guild || !me.member) {
        this.game.currentGuildId = null;
        this.game.currentGuildTag = null;
        this.cachedGuild = null;
        const found = await this.game.guildClient.searchGuilds({ query: this.searchQuery, limit: 25 }).catch(() => []);
        this.cachedSearch = found.map((g) => ({
          id: g.id,
          name: g.name,
          tag: g.tag,
          level: g.level,
          memberCount: g.memberCount,
          maxMembers: g.maxMembers,
          joinMode: g.joinMode,
          minLevel: g.minLevel,
          motd: g.motd,
          leaderName: g.leaderUsername ?? undefined,
        }));
        this.refresh();
        return;
      }

      this.game.currentGuildId = me.guild.id;
      this.game.currentGuildTag = me.guild.tag;
      const guildId = me.guild.id;
      const [details, vault, missionsRes, logs] = await Promise.all([
        this.game.guildClient.getGuildDetails(guildId),
        this.game.guildClient.getVault(guildId).catch(() => null),
        this.game.guildClient.getMissions(guildId).catch(() => null),
        this.game.guildClient.getLogs(guildId, { limit: 40 }).catch(() => []),
      ]);

      const myRole = details.myRole ?? me.member.role;
      const onlineIds = new Set<string>([
        ...(this.game.currentAccountUserId ? [this.game.currentAccountUserId] : []),
        ...Array.from(this.game.publicPlayers.keys()),
      ]);

      this.cachedGuild = {
        id: details.guild.id,
        name: details.guild.name,
        tag: details.guild.tag,
        level: details.guild.level,
        xp: details.guild.xp,
        xpNext: Math.max(details.guild.xp, details.levelInfo.totalXpRequired + details.levelInfo.xpToNextLevel),
        goldTreasury: vault?.goldTreasury ?? details.guild.goldTreasury,
        vaultCapacity: vault?.capacity ?? details.guild.vaultCapacity,
        vaultItems: vault ? vault.items.map((v) => v.item) : [],
        joinMode: details.guild.joinMode,
        minLevel: details.guild.minLevel,
        motd: details.guild.motd,
        maxMembers: details.guild.maxMembers,
        buffs: details.buffs,
        myRole,
        members: details.members.map((m) => ({
          userId: m.userId,
          username: m.username,
          role: m.role,
          contributionXp: m.contributionXp,
          contributionGold: m.contributionGold,
          online: onlineIds.has(m.userId),
          joinedAt: Date.parse(m.joinedAt) || undefined,
        })),
        applications: (details.pendingApplications ?? []).map((a) => ({
          id: a.id,
          guildId: a.guildId,
          userId: a.userId,
          username: a.username,
          kind: a.kind,
          createdAt: Date.parse(a.createdAt) || Date.now(),
        })),
        vaultQuota: vault?.myDailyQuota
          ? {
              role: myRole,
              usedItemsToday: vault.myDailyQuota.itemsUsed,
              maxItemsPerDay: vault.myDailyQuota.itemsLimit,
              usedGoldToday: vault.myDailyQuota.goldUsed,
              maxGoldPerDay: vault.myDailyQuota.goldLimit,
              resetLabel: `${vault.myDailyQuota.resetDate} 00:00 UTC+7`,
            }
          : undefined,
        missions: missionsRes?.missions.map((m) => ({
          id: m.id,
          missionDefId: m.missionDefId,
          period: m.periodType,
          periodKey: m.periodKey,
          title: m.title,
          description: m.description,
          progress: m.progress,
          target: m.target,
          rewardXp: m.xpReward,
          rewardGold: m.goldReward,
          completed: m.completedAt !== null || m.progress >= m.target,
          claimed: m.claimedAt !== null,
          canClaim: hasGuildPermission(myRole, "claim_mission"),
        })),
        logs: logs.map((l) => ({
          id: l.id,
          action: l.action,
          actorName: l.actorUsername ?? "Hệ Thống",
          summary: `${l.actorUsername ?? "Hệ Thống"} · ${l.action}${l.targetUsername ? ` → ${l.targetUsername}` : ""}`,
          createdAt: Date.parse(l.createdAt) || Date.now(),
        })),
      };
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : "Không thể tải dữ liệu Bang Hội.";
    }
    this.refresh();
  }

  buildViewState(): GuildModalViewState {
    const isGuest = this.game.saveSys.isGuestMode || !this.game.guildClient.hasAccount;
    const connected = this.game.gateway.status === "connected" || this.game.guildClient.hasAccount;
    const mode: GuildModalViewState["mode"] = isGuest
      ? "guest"
      : this.cachedGuild
        ? "member"
        : "guildless";
    const connectionBanner =
      !isGuest && this.game.gateway.status !== "connected"
        ? "Gateway chưa kết nối trực tiếp — thông báo & chat Bang Hội thời gian thực đang tạm ngắt."
        : null;

    return {
      mode,
      connected,
      isGuest,
      currentUserId: this.game.currentAccountUserId ?? undefined,
      playerLevel: this.game.player?.level ?? 1,
      playerGold: this.game.inv.gold,
      bag: this.game.inv.bag,
      guild: this.cachedGuild,
      searchResults: this.cachedSearch,
      searchQuery: this.searchQuery,
      pendingInvites: this.cachedInvites,
      rankings: this.cachedRankings,
      activeTab: this.activeTab,
      connectionBanner,
      errorMessage: this.errorMessage,
      statusMessage: this.statusMessage,
      busy: this.busy,
      nowMs: Date.now(),
    };
  }

  refresh(): void {
    this.ui.setState(this.buildViewState());
  }

  show(initialTab?: GuildTabId): void {
    if (initialTab) this.activeTab = initialTab;
    this.ui.show(this.buildViewState());
    void this.reloadGuildData();
  }

  hide(): void {
    this.ui.hide();
  }
}
