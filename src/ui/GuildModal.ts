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

export type GuildRole = "leader" | "officer" | "veteran" | "member";
export type GuildJoinMode = "open" | "approval" | "invite_only";
export type GuildTabId = "members" | "vault" | "missions" | "logs" | "settings";

export const GUILD_TABS: readonly { id: GuildTabId; label: string }[] = [
  { id: "members", label: "Thành Viên" },
  { id: "vault", label: "Kho Bang" },
  { id: "missions", label: "Nhiệm Vụ" },
  { id: "logs", label: "Nhật Ký" },
  { id: "settings", label: "Cài Đặt" },
];

export const GUILD_ROLE_LABELS: Record<GuildRole, string> = {
  leader: "Bang Chủ",
  officer: "Phó Bang",
  veteran: "Kỳ Cựu",
  member: "Thành Viên",
};

export const GUILD_ROLE_RANK: Record<GuildRole, number> = {
  leader: 4,
  officer: 3,
  veteran: 2,
  member: 1,
};

export const GUILD_JOIN_MODE_LABELS: Record<GuildJoinMode, string> = {
  open: "Mở Tự Do",
  approval: "Duyệt Đơn",
  invite_only: "Chỉ Mời",
};

export const GUILD_VAULT_DAILY_CAPS: Record<GuildRole, { maxItems: number; maxGold: number }> = {
  leader: { maxItems: 50, maxGold: 100_000_000 },
  officer: { maxItems: 10, maxGold: 50_000 },
  veteran: { maxItems: 3, maxGold: 10_000 },
  member: { maxItems: 0, maxGold: 0 },
};

export const GUILD_CREATE_MIN_LEVEL = 5;
export const GUILD_CREATE_COST_GOLD = 500;

export interface GuildMemberView {
  userId: string;
  username: string;
  role: GuildRole;
  level?: number;
  classId?: ClassId;
  contributionXp: number;
  contributionGold: number;
  online: boolean;
  joinedAt?: number;
}

export interface GuildApplicationView {
  id: string;
  guildId: string;
  guildName?: string;
  guildTag?: string;
  userId: string;
  username: string;
  level?: number;
  kind: "application" | "invite";
  createdAt: number;
}

export interface GuildSearchEntry {
  id: string;
  name: string;
  tag: string;
  level: number;
  memberCount: number;
  maxMembers: number;
  joinMode: GuildJoinMode;
  minLevel: number;
  motd?: string;
  leaderName?: string;
  alreadyApplied?: boolean;
}

export interface GuildVaultQuotaView {
  role: GuildRole;
  usedItemsToday: number;
  maxItemsPerDay: number;
  usedGoldToday: number;
  maxGoldPerDay: number;
  resetLabel?: string;
}

export interface GuildMissionView {
  id: string;
  missionDefId: string;
  period: "daily" | "weekly";
  periodKey: string;
  title: string;
  description?: string;
  progress: number;
  target: number;
  rewardXp: number;
  rewardGold: number;
  completed: boolean;
  claimed: boolean;
  canClaim?: boolean;
}

export interface GuildRankingEntry {
  rank: number;
  guildId: string;
  name: string;
  tag: string;
  level: number;
  xp: number;
  weeklyContribution: number;
  memberCount: number;
}

export interface GuildLogEntry {
  id: string;
  action: string;
  actorName: string;
  summary: string;
  createdAt: number;
}

export interface GuildBuffSummary {
  xpBonusPct: number;
  goldBonusPct: number;
  luckBonusPct: number;
}

export interface GuildDetailView {
  id: string;
  name: string;
  tag: string;
  level: number;
  xp: number;
  xpNext: number;
  goldTreasury: number;
  vaultCapacity: number;
  vaultItems: ItemInstance[];
  joinMode: GuildJoinMode;
  minLevel: number;
  motd: string;
  maxMembers: number;
  buffs?: GuildBuffSummary;
  myRole: GuildRole;
  members: GuildMemberView[];
  applications?: GuildApplicationView[];
  vaultQuota?: GuildVaultQuotaView;
  missions?: GuildMissionView[];
  dailyResetCountdown?: string;
  weeklyResetCountdown?: string;
  logs?: GuildLogEntry[];
}

export interface GuildModalViewState {
  mode: "guest" | "guildless" | "member";
  connected: boolean;
  isGuest: boolean;
  currentUserId?: string;
  playerLevel: number;
  playerGold: number;
  bag: ItemInstance[];
  guild?: GuildDetailView | null;
  searchResults?: GuildSearchEntry[];
  searchQuery?: string;
  pendingInvites?: GuildApplicationView[];
  rankings?: GuildRankingEntry[];
  activeTab?: GuildTabId;
  connectionBanner?: string | null;
  errorMessage?: string | null;
  statusMessage?: string | null;
  busy?: boolean;
  nowMs?: number;
}

export interface GuildModalCallbacks {
  onTabChange?: (tab: GuildTabId) => void;
  onSearchGuilds?: (query: string) => void;
  onCreateGuild?: (input: { name: string; tag: string; joinMode: GuildJoinMode; minLevel: number }) => void;
  onApplyGuild?: (guildId: string) => void;
  onRespondInvite?: (inviteId: string, accept: boolean) => void;
  onInvitePlayer?: (username: string) => void;
  onReviewApplication?: (applicationId: string, accept: boolean) => void;
  onPromoteDemote?: (targetUserId: string, newRole: GuildRole) => void;
  onTransferLeader?: (targetUserId: string) => void;
  onKickMember?: (targetUserId: string) => void;
  onLeaveGuild?: () => void;
  onDepositVaultItem?: (uid: string, qty: number) => void;
  onWithdrawVaultItem?: (uid: string, qty: number) => void;
  onDepositGold?: (amount: number) => void;
  onWithdrawGold?: (amount: number) => void;
  onClaimMission?: (missionId: string) => void;
  onRefreshRankings?: () => void;
  onUpdateSettings?: (input: { motd: string; joinMode: GuildJoinMode; minLevel: number }) => void;
  onDisbandGuild?: () => void;
  onClose?: () => void;
  onDismissError?: () => void;
  syncItemIcons?: (container: HTMLElement) => void;
}

export interface GuildModalOptions {
  root?: HTMLElement;
  doc?: Document;
  initialState?: GuildModalViewState;
  callbacks?: GuildModalCallbacks;
}

const UTC_PLUS_7_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function formatUtcPlus7ResetCountdowns(nowMs: number): {
  daily: string;
  weekly: string;
} {
  const shifted = nowMs + UTC_PLUS_7_MS;
  const msIntoDay = ((shifted % DAY_MS) + DAY_MS) % DAY_MS;
  const remDaySec = Math.max(0, Math.floor((DAY_MS - msIntoDay) / 1000));
  const dH = Math.floor(remDaySec / 3600);
  const dM = Math.floor((remDaySec % 3600) / 60);
  const dS = remDaySec % 60;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const daily = `${pad2(dH)}:${pad2(dM)}:${pad2(dS)}`;

  // 1970-01-01 was Thursday (day index 4 in Sun=0..Sat=6, or Mon=0 -> index 3)
  const totalDaysSinceEpoch = Math.floor(shifted / DAY_MS);
  const weekdayMon0 = (((totalDaysSinceEpoch + 3) % 7) + 7) % 7; // Mon=0 .. Sun=6
  const daysLeftAfterToday = 6 - weekdayMon0;
  const remWeekSec = daysLeftAfterToday * 86400 + remDaySec;
  const wD = Math.floor(remWeekSec / 86400);
  const wH = Math.floor((remWeekSec % 86400) / 3600);
  const wM = Math.floor((remWeekSec % 3600) / 60);
  const weekly = `${wD}d ${pad2(wH)}:${pad2(wM)}`;
  return { daily, weekly };
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.floor(val)));
}

function formatLogTime(ts: number): string {
  const d = new Date(ts + UTC_PLUS_7_MS);
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} UTC+7`;
}

export class GuildModalUI {
  private readonly doc: Document;
  private readonly root: HTMLElement;
  private callbacks: GuildModalCallbacks;
  private state: GuildModalViewState;
  private activeTab: GuildTabId = "members";

  // Local UI state
  private searchDraft = "";
  private createNameDraft = "";
  private createTagDraft = "";
  private createJoinMode: GuildJoinMode = "approval";
  private createMinLevel = 5;
  private localFormError: string | null = null;

  private inviteUsernameDraft = "";
  private selectedVaultItem: { item: ItemInstance; sourceLabel: string; tradability?: ItemTradabilityInfo } | null = null;
  private vaultInspectorEl: HTMLElement | null = null;
  private selectedDepositUid: string | null = null;
  private depositQty = 1;
  private selectedWithdrawUid: string | null = null;
  private withdrawQty = 1;
  private goldDepositDraft = 100;
  private goldWithdrawDraft = 100;

  private settingsMotdDraft: string | null = null;
  private settingsJoinModeDraft: GuildJoinMode | null = null;
  private settingsMinLevelDraft: number | null = null;
  private confirmDisbandOpen = false;

  constructor(options: GuildModalOptions = {}) {
    const doc = options.doc ?? document;
    this.doc = doc;
    ensureTradeGuildStyles(doc);

    this.callbacks = options.callbacks ?? {};
    this.state = options.initialState ?? {
      mode: "guest",
      connected: false,
      isGuest: true,
      playerLevel: 1,
      playerGold: 0,
      bag: [],
    };
    if (this.state.activeTab) {
      this.activeTab = this.state.activeTab;
    }

    const existingRoot = options.root ?? doc.getElementById("modal-guild");
    if (existingRoot) {
      this.root = existingRoot;
      this.root.classList.add("ptg-backdrop");
    } else {
      this.root = createDomNode(doc, "div", {
        id: "modal-guild",
        className: "modal-backdrop ptg-backdrop hidden",
      });
      doc.body?.appendChild(this.root);
    }

    this.render();
  }

  getRoot(): HTMLElement {
    return this.root;
  }

  isVisible(): boolean {
    return !this.root.classList.contains("hidden");
  }

  getActiveTab(): GuildTabId {
    return this.activeTab;
  }

  setTab(tab: GuildTabId): void {
    this.activeTab = tab;
    this.confirmDisbandOpen = false;
    this.callbacks.onTabChange?.(tab);
    this.render();
  }

  setCallbacks(callbacks: GuildModalCallbacks): void {
    this.callbacks = callbacks;
  }

  getState(): GuildModalViewState {
    return this.state;
  }

  setState(nextState: GuildModalViewState): void {
    this.state = nextState;
    if (nextState.activeTab) {
      this.activeTab = nextState.activeTab;
    }
    this.localFormError = null;
    this.settingsMotdDraft = null;
    this.settingsJoinModeDraft = null;
    this.settingsMinLevelDraft = null;
    this.render();
  }

  show(nextState?: GuildModalViewState): void {
    if (nextState) {
      this.state = nextState;
      if (nextState.activeTab) {
        this.activeTab = nextState.activeTab;
      }
      this.localFormError = null;
    }
    this.root.classList.remove("hidden");
    this.render();
  }

  hide(): void {
    this.root.classList.add("hidden");
  }

  destroy(): void {
    this.root.replaceChildren();
  }

  private _inspectVaultItem(item: ItemInstance, sourceLabel: string, tradability?: ItemTradabilityInfo): void {
    this.selectedVaultItem = { item, sourceLabel, tradability };
    if (this.vaultInspectorEl) {
      renderItemInspectorContent(this.doc, this.vaultInspectorEl, item, { sourceLabel, tradability });
    }
  }

  private _renderTopBanners(scroll: HTMLElement): void {
    const connText =
      this.state.connectionBanner ??
      (this.state.connected
        ? "🟢 Kết nối Gateway thời gian thực: Hoạt động"
        : "🔴 Chưa kết nối máy chủ Gateway — dữ liệu bang hội cần tài khoản & kết nối trực tuyến.");
    scroll.appendChild(
      createDomNode(this.doc, "div", {
        className: `ptg-banner ${this.state.connected ? "info" : "warn"}`,
        dataset: { guildConnectionBanner: "true" },
        text: connText,
      })
    );

    const err = this.state.errorMessage || this.localFormError;
    if (err) {
      const dismissBtn = createDomNode(this.doc, "button", {
        className: "ptg-btn sm",
        text: "Đóng",
        attrs: { type: "button" },
        dataset: { action: "dismiss-guild-error" },
      });
      dismissBtn.addEventListener("click", () => {
        this.localFormError = null;
        this.callbacks.onDismissError?.();
        this.render();
      });
      scroll.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-banner error",
          dataset: { guildError: "true" },
          children: [
            createDomNode(this.doc, "span", { text: `⚠ ${err}` }),
            dismissBtn,
          ],
        })
      );
    }

    if (this.state.statusMessage) {
      scroll.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-banner good",
          dataset: { guildStatusBanner: "true" },
          text: this.state.statusMessage,
        })
      );
    }
  }

  private _renderRankingsPanel(parent: HTMLElement): void {
    const panel = createDomNode(this.doc, "div", {
      className: "ptg-panel",
      dataset: { guildRankingsPanel: "true" },
    });

    const refreshBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn sm",
      text: "↻ Làm Mới BXH",
      attrs: { type: "button" },
      dataset: { action: "refresh-rankings" },
    });
    refreshBtn.addEventListener("click", () => this.callbacks.onRefreshRankings?.());

    panel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        children: [
          createDomNode(this.doc, "span", { text: "🏆 Bảng Xếp Hạng Bang Hội" }),
          refreshBtn,
        ],
      })
    );

    const rankings = this.state.rankings ?? [];
    if (rankings.length === 0) {
      panel.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-muted",
          text: "Chưa có dữ liệu bảng xếp hạng bang hội.",
        })
      );
    } else {
      const list = createDomNode(this.doc, "div", { className: "ptg-list" });
      for (const row of rankings) {
        list.appendChild(
          createDomNode(this.doc, "div", {
            className: "ptg-row-card",
            children: [
              createDomNode(this.doc, "div", {
                className: "ptg-gold-row",
                children: [
                  createDomNode(this.doc, "span", {
                    className: row.rank <= 3 ? "ptg-chip gold" : "ptg-chip",
                    text: `#${row.rank}`,
                  }),
                  createDomNode(this.doc, "span", {
                    className: "ptg-chip cyan",
                    text: `[${row.tag}]`,
                  }),
                  createDomNode(this.doc, "b", { text: row.name }),
                ],
              }),
              createDomNode(this.doc, "div", {
                className: "ptg-gold-row",
                children: [
                  createDomNode(this.doc, "span", { className: "ptg-chip", text: `Cấp ${row.level}` }),
                  createDomNode(this.doc, "span", { className: "ptg-chip", text: `${row.xp} XP` }),
                  createDomNode(this.doc, "span", { className: "ptg-chip good", text: `Tuần: ${row.weeklyContribution}` }),
                  createDomNode(this.doc, "span", { className: "ptg-muted", text: `${row.memberCount} TV` }),
                ],
              }),
            ],
          })
        );
      }
      panel.appendChild(list);
    }

    parent.appendChild(panel);
  }

  private _renderGuestView(scroll: HTMLElement): void {
    scroll.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel",
        dataset: { guildView: "guest" },
        children: [
          createDomNode(this.doc, "div", {
            className: "ptg-panel-hdr",
            text: "🔒 Yêu Cầu Tài Khoản & Kết Nối Gateway",
          }),
          createDomNode(this.doc, "div", {
            text: this.state.isGuest
              ? "Bạn đang chơi chế độ Khách (Guest). Bang Hội, Kho Bang, Nhiệm Vụ Bang và Chat Bang Hội yêu cầu đăng nhập tài khoản PixTel và kết nối máy chủ Gateway."
              : "Không có kết nối tới máy chủ Gateway. Hãy đăng nhập và kết nối lại shard để truy cập Bang Hội.",
          }),
          createDomNode(this.doc, "div", {
            className: "ptg-muted",
            text: "Gợi ý: Đăng nhập từ màn hình chính, chọn máy chủ, sau đó nhấn [G] để tạo hoặc gia nhập Bang Hội (yêu cầu Cấp >= 5 & 500 Vàng).",
          }),
        ],
      })
    );

    if (this.state.rankings) {
      this._renderRankingsPanel(scroll);
    }
  }

  private _renderGuildlessView(scroll: HTMLElement): void {
    const split = createDomNode(this.doc, "div", {
      className: "ptg-guild-split",
      dataset: { guildView: "guildless" },
    });
    scroll.appendChild(split);

    // Left: Search Guilds + Pending Invites
    const leftCol = createDomNode(this.doc, "div", { className: "ptg-list" });
    split.appendChild(leftCol);

    // Invites card
    const invites = this.state.pendingInvites ?? [];
    if (invites.length > 0) {
      const invPanel = createDomNode(this.doc, "div", { className: "ptg-panel" });
      invPanel.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-panel-hdr",
          text: `📩 Lời Mời Gia Nhập Bang (${invites.length})`,
        })
      );
      for (const inv of invites) {
        const acceptBtn = createDomNode(this.doc, "button", {
          className: "ptg-btn good sm",
          text: "Chấp Nhận",
          attrs: { type: "button" },
          dataset: { action: "accept-guild-invite", inviteId: inv.id },
        });
        acceptBtn.addEventListener("click", () => this.callbacks.onRespondInvite?.(inv.id, true));

        const declineBtn = createDomNode(this.doc, "button", {
          className: "ptg-btn warn sm",
          text: "Từ Chối",
          attrs: { type: "button" },
          dataset: { action: "decline-guild-invite", inviteId: inv.id },
        });
        declineBtn.addEventListener("click", () => this.callbacks.onRespondInvite?.(inv.id, false));

        invPanel.appendChild(
          createDomNode(this.doc, "div", {
            className: "ptg-row-card",
            children: [
              createDomNode(this.doc, "span", {
                text: `[${inv.guildTag ?? "GUILD"}] ${inv.guildName ?? inv.guildId}`,
              }),
              createDomNode(this.doc, "div", {
                className: "ptg-action-row",
                children: [acceptBtn, declineBtn],
              }),
            ],
          })
        );
      }
      leftCol.appendChild(invPanel);
    }

    // Search Guilds Panel
    const searchPanel = createDomNode(this.doc, "div", { className: "ptg-panel" });
    leftCol.appendChild(searchPanel);

    searchPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        text: "🔎 Tìm Kiếm Bang Hội",
      })
    );

    const initialSearch = this.searchDraft || this.state.searchQuery || "";
    const searchInp = createDomNode(this.doc, "input", {
      className: "ptg-input",
      attrs: { type: "text", placeholder: "Nhập tên hoặc [TAG] bang hội...", value: initialSearch },
      dataset: { guildSearchInput: "true" },
    }) as HTMLInputElement;
    searchInp.value = initialSearch;

    const searchBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn primary sm",
      text: "Tìm",
      attrs: { type: "button" },
      dataset: { action: "search-guilds" },
    });

    const resultsBox = createDomNode(this.doc, "div", {
      className: "ptg-list",
      dataset: { guildSearchResults: "true" },
    });

    const renderGuildResults = () => {
      resultsBox.replaceChildren();
      const q = this.searchDraft.trim().toLowerCase();
      const all = this.state.searchResults ?? [];
      const filtered = q
        ? all.filter((g) => g.name.toLowerCase().includes(q) || g.tag.toLowerCase().includes(q))
        : all;

      if (filtered.length === 0) {
        resultsBox.appendChild(
          createDomNode(this.doc, "div", {
            className: "ptg-muted",
            text: "Không tìm thấy bang hội nào phù hợp.",
          })
        );
        return;
      }

      for (const g of filtered) {
        const levelOk = this.state.playerLevel >= g.minLevel;
        const full = g.memberCount >= g.maxMembers;
        const canApply = !this.state.busy && g.joinMode !== "invite_only" && levelOk && !full && !g.alreadyApplied;
        const applyLabel = g.alreadyApplied
          ? "Đã Gửi Đơn"
          : g.joinMode === "invite_only"
            ? "Chỉ Mời"
            : g.joinMode === "open"
              ? "Gia Nhập"
              : "Xin Gia Nhập";

        const applyBtn = createDomNode(this.doc, "button", {
          className: `ptg-btn sm ${g.joinMode === "open" ? "good" : "primary"}`,
          text: applyLabel,
          attrs: { type: "button", ...(canApply ? {} : { disabled: "true" }) },
          dataset: { action: "apply-guild", guildId: g.id },
        });
        applyBtn.addEventListener("click", () => {
          if (canApply) this.callbacks.onApplyGuild?.(g.id);
        });

        resultsBox.appendChild(
          createDomNode(this.doc, "div", {
            className: "ptg-row-card",
            children: [
              createDomNode(this.doc, "div", {
                className: "ptg-field",
                children: [
                  createDomNode(this.doc, "div", {
                    className: "ptg-gold-row",
                    children: [
                      createDomNode(this.doc, "span", { className: "ptg-chip cyan", text: `[${g.tag}]` }),
                      createDomNode(this.doc, "b", { text: g.name }),
                      createDomNode(this.doc, "span", { className: "ptg-chip", text: `Cấp ${g.level}` }),
                    ],
                  }),
                  createDomNode(this.doc, "div", {
                    className: "ptg-gold-row",
                    children: [
                      createDomNode(this.doc, "span", {
                        className: g.joinMode === "open" ? "ptg-chip good" : g.joinMode === "approval" ? "ptg-chip gold" : "ptg-chip warn",
                        text: GUILD_JOIN_MODE_LABELS[g.joinMode],
                      }),
                      createDomNode(this.doc, "span", {
                        className: levelOk ? "ptg-chip" : "ptg-chip danger",
                        text: `Yêu cầu Cấp >= ${g.minLevel}`,
                      }),
                      createDomNode(this.doc, "span", {
                        className: "ptg-muted",
                        text: `${g.memberCount}/${g.maxMembers} thành viên`,
                      }),
                    ],
                  }),
                ],
              }),
              applyBtn,
            ],
          })
        );
      }
    };

    searchInp.addEventListener("input", () => {
      this.searchDraft = searchInp.value;
      renderGuildResults();
    });
    searchBtn.addEventListener("click", () => {
      this.searchDraft = searchInp.value;
      this.callbacks.onSearchGuilds?.(this.searchDraft.trim());
      renderGuildResults();
    });

    searchPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-action-row",
        children: [searchInp, searchBtn],
      })
    );
    renderGuildResults();
    searchPanel.appendChild(resultsBox);

    // Right: Create Guild Form
    const createPanel = createDomNode(this.doc, "div", {
      className: "ptg-panel",
      dataset: { guildCreateForm: "true" },
    });
    split.appendChild(createPanel);

    createPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        text: "🏰 Lập Bang Hội Mới",
      })
    );

    const lvlMet = this.state.playerLevel >= GUILD_CREATE_MIN_LEVEL;
    const goldMet = this.state.playerGold >= GUILD_CREATE_COST_GOLD;
    createPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-gold-row",
        children: [
          createDomNode(this.doc, "span", {
            className: lvlMet ? "ptg-chip good" : "ptg-chip danger",
            text: `Điều kiện: Cấp >= ${GUILD_CREATE_MIN_LEVEL} (Hiện tại: ${this.state.playerLevel})`,
          }),
          createDomNode(this.doc, "span", {
            className: goldMet ? "ptg-chip gold" : "ptg-chip danger",
            text: `Phí lập bang: ${GUILD_CREATE_COST_GOLD} Vàng (Có: ${this.state.playerGold})`,
          }),
        ],
      })
    );

    const nameInput = createDomNode(this.doc, "input", {
      className: "ptg-input",
      attrs: { type: "text", maxlength: "24", placeholder: "VD: Quang Phổ Hội (3–24 ký tự)", value: this.createNameDraft },
      dataset: { guildCreateName: "true" },
    }) as HTMLInputElement;
    nameInput.value = this.createNameDraft;
    nameInput.addEventListener("input", () => {
      this.createNameDraft = nameInput.value;
    });

    const tagInput = createDomNode(this.doc, "input", {
      className: "ptg-input",
      attrs: { type: "text", maxlength: "5", placeholder: "VD: PXT (2–5 ký tự IN HOA)", value: this.createTagDraft },
      dataset: { guildCreateTag: "true" },
    }) as HTMLInputElement;
    tagInput.value = this.createTagDraft;
    tagInput.addEventListener("input", () => {
      const upper = tagInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
      this.createTagDraft = upper;
      tagInput.value = upper;
    });

    const modeSelect = createDomNode(this.doc, "select", {
      className: "ptg-select",
      dataset: { guildCreateJoinMode: "true" },
      children: [
        createDomNode(this.doc, "option", { attrs: { value: "open" }, text: "Mở Tự Do" }),
        createDomNode(this.doc, "option", { attrs: { value: "approval" }, text: "Duyệt Đơn" }),
        createDomNode(this.doc, "option", { attrs: { value: "invite_only" }, text: "Chỉ Mời" }),
      ],
    }) as HTMLSelectElement;
    modeSelect.value = this.createJoinMode;
    modeSelect.addEventListener("change", () => {
      this.createJoinMode = modeSelect.value as GuildJoinMode;
    });

    const minLvlInput = createDomNode(this.doc, "input", {
      className: "ptg-input",
      attrs: { type: "number", min: "1", max: "100", value: String(this.createMinLevel) },
      dataset: { guildCreateMinLevel: "true" },
    }) as HTMLInputElement;
    minLvlInput.value = String(this.createMinLevel);
    minLvlInput.addEventListener("input", () => {
      this.createMinLevel = clampInt(Number(minLvlInput.value), 1, 100);
    });

    createPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-form-grid",
        children: [
          createDomNode(this.doc, "div", {
            className: "ptg-field",
            children: [createDomNode(this.doc, "label", { text: "Tên Bang Hội" }), nameInput],
          }),
          createDomNode(this.doc, "div", {
            className: "ptg-field",
            children: [createDomNode(this.doc, "label", { text: "Tag Bang (2–5 ký tự)" }), tagInput],
          }),
          createDomNode(this.doc, "div", {
            className: "ptg-field",
            children: [createDomNode(this.doc, "label", { text: "Chế Độ Gia Nhập" }), modeSelect],
          }),
          createDomNode(this.doc, "div", {
            className: "ptg-field",
            children: [createDomNode(this.doc, "label", { text: "Cấp Tối Thiểu" }), minLvlInput],
          }),
        ],
      })
    );

    const createBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn gold",
      text: `🏰 Lập Bang (${GUILD_CREATE_COST_GOLD} Vàng)`,
      attrs: { type: "button", ...(this.state.busy || !lvlMet || !goldMet ? { disabled: "true" } : {}) },
      dataset: { action: "create-guild" },
    });
    createBtn.addEventListener("click", () => {
      const cleanName = nameInput.value.trim();
      const cleanTag = tagInput.value.trim().toUpperCase();
      const modeVal = (modeSelect.value || "approval") as GuildJoinMode;
      const minLvl = clampInt(Number(minLvlInput.value), 1, 100);
      this.createNameDraft = cleanName;
      this.createTagDraft = cleanTag;
      this.createJoinMode = modeVal;
      this.createMinLevel = minLvl;

      if (cleanName.length < 3 || cleanName.length > 24) {
        this.localFormError = "Tên bang hội phải từ 3 đến 24 ký tự.";
        this.render();
        return;
      }
      if (!/^[A-Z0-9]{2,5}$/.test(cleanTag)) {
        this.localFormError = "Tag bang hội phải gồm 2–5 ký tự chữ IN HOA hoặc số (A-Z, 0-9).";
        this.render();
        return;
      }
      if (!lvlMet || !goldMet) {
        this.localFormError = `Cần đạt Cấp >= ${GUILD_CREATE_MIN_LEVEL} và có đủ ${GUILD_CREATE_COST_GOLD} Vàng.`;
        this.render();
        return;
      }
      this.localFormError = null;
      this.callbacks.onCreateGuild?.({
        name: cleanName,
        tag: cleanTag,
        joinMode: modeVal,
        minLevel: minLvl,
      });
    });

    createPanel.appendChild(createBtn);

    if (this.state.rankings) {
      this._renderRankingsPanel(scroll);
    }
  }

  private _renderMemberGuildView(scroll: HTMLElement, guild: GuildDetailView): void {
    // Summary bar
    scroll.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel",
        children: [
          createDomNode(this.doc, "div", {
            className: "ptg-gold-row",
            children: [
              createDomNode(this.doc, "span", { className: "ptg-chip cyan", text: `[${guild.tag}]` }),
              createDomNode(this.doc, "b", { text: guild.name }),
              createDomNode(this.doc, "span", { className: "ptg-chip gold", text: `Bang Cấp ${guild.level}` }),
              createDomNode(this.doc, "span", {
                className: "ptg-chip",
                text: `Vai trò: ${GUILD_ROLE_LABELS[guild.myRole]}`,
              }),
              createDomNode(this.doc, "span", {
                className: "ptg-chip",
                text: `${guild.members.length}/${guild.maxMembers} Thành viên`,
              }),
              createDomNode(this.doc, "span", {
                className: "ptg-chip gold",
                text: `Quỹ Bang: ${formatGold(guild.goldTreasury)}`,
              }),
            ],
          }),
          guild.motd
            ? createDomNode(this.doc, "div", {
                className: "ptg-muted",
                text: `📢 Thông báo bang: ${guild.motd}`,
              })
            : null,
        ],
      })
    );

    // 5 Explicit Tabs
    const tabBar = createDomNode(this.doc, "div", {
      className: "ptg-tabs",
      dataset: { guildTabs: "true" },
    });
    for (const tab of GUILD_TABS) {
      const btn = createDomNode(this.doc, "button", {
        className: `ptg-btn sm${this.activeTab === tab.id ? " active" : ""}`,
        text: tab.label,
        attrs: {
          type: "button",
          "aria-selected": String(this.activeTab === tab.id),
        },
        dataset: { guildTab: tab.id },
      });
      btn.addEventListener("click", () => this.setTab(tab.id));
      tabBar.appendChild(btn);
    }
    scroll.appendChild(tabBar);

    // Active Tab Content
    if (this.activeTab === "members") {
      this._renderMembersTab(scroll, guild);
    } else if (this.activeTab === "vault") {
      this._renderVaultTab(scroll, guild);
    } else if (this.activeTab === "missions") {
      this._renderMissionsTab(scroll, guild);
    } else if (this.activeTab === "logs") {
      this._renderLogsTab(scroll, guild);
    } else {
      this._renderSettingsTab(scroll, guild);
    }
  }

  private _renderMembersTab(scroll: HTMLElement, guild: GuildDetailView): void {
    const canInviteOrApprove = guild.myRole === "leader" || guild.myRole === "officer";
    const myRank = GUILD_ROLE_RANK[guild.myRole];

    const tabRoot = createDomNode(this.doc, "div", {
      className: "ptg-list",
      dataset: { guildTabPanel: "members" },
    });
    scroll.appendChild(tabRoot);

    // Invite bar (role-gated)
    const invitePanel = createDomNode(this.doc, "div", { className: "ptg-panel" });
    const inviteInp = createDomNode(this.doc, "input", {
      className: "ptg-input",
      attrs: {
        type: "text",
        placeholder: "Nhập tên nhân vật cần mời...",
        value: this.inviteUsernameDraft,
        ...(canInviteOrApprove ? {} : { disabled: "true" }),
      },
      dataset: { guildInviteInput: "true" },
    }) as HTMLInputElement;
    inviteInp.value = this.inviteUsernameDraft;
    inviteInp.addEventListener("input", () => {
      this.inviteUsernameDraft = inviteInp.value;
    });

    const inviteBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn primary sm",
      text: "Mời",
      attrs: { type: "button", ...(canInviteOrApprove && !this.state.busy ? {} : { disabled: "true" }) },
      dataset: { action: "guild-invite" },
    });
    inviteBtn.addEventListener("click", () => {
      const target = inviteInp.value.trim();
      if (!canInviteOrApprove || !target) return;
      this.inviteUsernameDraft = "";
      this.callbacks.onInvitePlayer?.(target);
    });

    invitePanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-action-row",
        children: [
          createDomNode(this.doc, "span", { text: "✉ Mời thành viên:" }),
          inviteInp,
          inviteBtn,
          !canInviteOrApprove
            ? createDomNode(this.doc, "span", {
                className: "ptg-muted",
                text: "(Chỉ Bang Chủ / Phó Bang có quyền mời & duyệt đơn)",
              })
            : null,
        ],
      })
    );
    tabRoot.appendChild(invitePanel);

    // Applications panel (role-gated)
    const apps = (guild.applications ?? []).filter((a) => a.kind === "application");
    if (canInviteOrApprove && apps.length > 0) {
      const appPanel = createDomNode(this.doc, "div", { className: "ptg-panel" });
      appPanel.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-panel-hdr",
          text: `📋 Đơn Xin Gia Nhập (${apps.length})`,
        })
      );
      for (const app of apps) {
        const approveBtn = createDomNode(this.doc, "button", {
          className: "ptg-btn good sm",
          text: "Duyệt đơn",
          attrs: { type: "button" },
          dataset: { action: "approve-application", applicationId: app.id },
        });
        approveBtn.addEventListener("click", () => this.callbacks.onReviewApplication?.(app.id, true));

        const rejectBtn = createDomNode(this.doc, "button", {
          className: "ptg-btn warn sm",
          text: "Từ chối",
          attrs: { type: "button" },
          dataset: { action: "reject-application", applicationId: app.id },
        });
        rejectBtn.addEventListener("click", () => this.callbacks.onReviewApplication?.(app.id, false));

        appPanel.appendChild(
          createDomNode(this.doc, "div", {
            className: "ptg-row-card",
            children: [
              createDomNode(this.doc, "span", {
                text: `${app.username}${app.level !== undefined ? ` · Cấp ${app.level}` : ""}`,
              }),
              createDomNode(this.doc, "div", {
                className: "ptg-action-row",
                children: [approveBtn, rejectBtn],
              }),
            ],
          })
        );
      }
      tabRoot.appendChild(appPanel);
    }

    // Roster
    const rosterPanel = createDomNode(this.doc, "div", { className: "ptg-panel" });
    rosterPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        text: `👥 Danh Sách Thành Viên (${guild.members.length}/${guild.maxMembers})`,
      })
    );

    const sortedMembers = [...guild.members].sort((a, b) => {
      const rankDiff = GUILD_ROLE_RANK[b.role] - GUILD_ROLE_RANK[a.role];
      if (rankDiff !== 0) return rankDiff;
      if (a.online !== b.online) return a.online ? -1 : 1;
      return b.contributionXp - a.contributionXp;
    });

    for (const member of sortedMembers) {
      const isSelf = Boolean(this.state.currentUserId && member.userId === this.state.currentUserId);
      const targetRank = GUILD_ROLE_RANK[member.role];
      const canManage = !isSelf && myRank >= 3 && myRank > targetRank;

      const roleChipClass =
        member.role === "leader"
          ? "ptg-chip gold"
          : member.role === "officer"
            ? "ptg-chip purple"
            : member.role === "veteran"
              ? "ptg-chip cyan"
              : "ptg-chip";

      const rowActions = createDomNode(this.doc, "div", { className: "ptg-action-row" });

      if (canManage) {
        const promoRole: GuildRole | null =
          member.role === "member"
            ? "veteran"
            : member.role === "veteran" && guild.myRole === "leader"
              ? "officer"
              : null;
        const demoRole: GuildRole | null =
          member.role === "officer" && guild.myRole === "leader"
            ? "veteran"
            : member.role === "veteran"
              ? "member"
              : null;

        if (promoRole) {
          const promoBtn = createDomNode(this.doc, "button", {
            className: "ptg-btn primary sm",
            text: `Thăng (${GUILD_ROLE_LABELS[promoRole]})`,
            attrs: { type: "button" },
            dataset: { action: "promote-member", userId: member.userId, nextRole: promoRole },
          });
          promoBtn.addEventListener("click", () => this.callbacks.onPromoteDemote?.(member.userId, promoRole));
          rowActions.appendChild(promoBtn);
        }

        if (demoRole) {
          const demoBtn = createDomNode(this.doc, "button", {
            className: "ptg-btn sm",
            text: `Giáng (${GUILD_ROLE_LABELS[demoRole]})`,
            attrs: { type: "button" },
            dataset: { action: "demote-member", userId: member.userId, nextRole: demoRole },
          });
          demoBtn.addEventListener("click", () => this.callbacks.onPromoteDemote?.(member.userId, demoRole));
          rowActions.appendChild(demoBtn);
        }

        if (guild.myRole === "leader") {
          const transferBtn = createDomNode(this.doc, "button", {
            className: "ptg-btn gold sm",
            text: "Chuyển Bang Chủ",
            attrs: { type: "button" },
            dataset: { action: "transfer-leader", userId: member.userId },
          });
          transferBtn.addEventListener("click", () => this.callbacks.onTransferLeader?.(member.userId));
          rowActions.appendChild(transferBtn);
        }

        const kickBtn = createDomNode(this.doc, "button", {
          className: "ptg-btn warn sm",
          text: "Kick",
          attrs: { type: "button" },
          dataset: { action: "kick-member", userId: member.userId },
        });
        kickBtn.addEventListener("click", () => this.callbacks.onKickMember?.(member.userId));
        rowActions.appendChild(kickBtn);
      }

      rosterPanel.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-row-card",
          dataset: { guildMemberRow: member.userId },
          children: [
            createDomNode(this.doc, "div", {
              className: "ptg-gold-row",
              children: [
                createDomNode(this.doc, "span", {
                  className: member.online ? "ptg-chip good" : "ptg-chip",
                  text: member.online ? "● Online" : "○ Offline",
                }),
                createDomNode(this.doc, "b", {
                  text: `${member.username}${isSelf ? " (Bạn)" : ""}`,
                }),
                createDomNode(this.doc, "span", {
                  className: roleChipClass,
                  text: GUILD_ROLE_LABELS[member.role],
                }),
                member.level !== undefined
                  ? createDomNode(this.doc, "span", { className: "ptg-muted", text: `Lv.${member.level}` })
                  : null,
                createDomNode(this.doc, "span", {
                  className: "ptg-muted",
                  text: `Đóng góp: ${member.contributionXp} XP · ${member.contributionGold}G`,
                }),
              ],
            }),
            rowActions,
          ],
        })
      );
    }

    // Leave Guild action
    const leaderBlockedLeave = guild.myRole === "leader" && guild.members.length > 1;
    const leaveBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn warn",
      text: "Rời Bang",
      attrs: { type: "button", ...(leaderBlockedLeave || this.state.busy ? { disabled: "true" } : {}) },
      dataset: { action: "leave-guild" },
    });
    leaveBtn.addEventListener("click", () => {
      if (!leaderBlockedLeave) this.callbacks.onLeaveGuild?.();
    });

    rosterPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-action-row",
        children: [
          leaveBtn,
          leaderBlockedLeave
            ? createDomNode(this.doc, "span", {
                className: "ptg-muted",
                text: "Bang Chủ cần Chuyển Bang Chủ hoặc Giải Tán Bang trước khi rời.",
              })
            : null,
        ],
      })
    );

    tabRoot.appendChild(rosterPanel);
  }

  private _renderVaultTab(scroll: HTMLElement, guild: GuildDetailView): void {
    const cap = GUILD_VAULT_DAILY_CAPS[guild.myRole];
    const quota: GuildVaultQuotaView = guild.vaultQuota ?? {
      role: guild.myRole,
      usedItemsToday: 0,
      maxItemsPerDay: cap.maxItems,
      usedGoldToday: 0,
      maxGoldPerDay: cap.maxGold,
    };

    const remItems = Math.max(0, quota.maxItemsPerDay - quota.usedItemsToday);
    const remGold = Math.max(0, quota.maxGoldPerDay - quota.usedGoldToday);

    const tabRoot = createDomNode(this.doc, "div", {
      className: "ptg-list",
      dataset: { guildTabPanel: "vault" },
    });
    scroll.appendChild(tabRoot);

    // Quota & Gold Treasury Panel
    const treasuryPanel = createDomNode(this.doc, "div", { className: "ptg-panel" });
    treasuryPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        children: [
          createDomNode(this.doc, "span", {
            text: `🏦 Kho Bang (${guild.vaultItems.length}/${guild.vaultCapacity} ô) · Quỹ: ${formatGold(guild.goldTreasury)}`,
          }),
          createDomNode(this.doc, "span", {
            className: remItems > 0 ? "ptg-chip cyan" : "ptg-chip danger",
            dataset: { guildVaultQuota: "true" },
            text: `Hạn mức rút hôm nay (${GUILD_ROLE_LABELS[quota.role]}): Còn ${remItems}/${quota.maxItemsPerDay} món · Còn ${remGold.toLocaleString("en-US")}/${quota.maxGoldPerDay.toLocaleString("en-US")} Vàng (Reset 00:00 UTC+7)`,
          }),
        ],
      })
    );

    const depGoldInp = createDomNode(this.doc, "input", {
      className: "ptg-input",
      attrs: { type: "number", min: "1", max: String(Math.max(1, this.state.playerGold)), value: String(this.goldDepositDraft) },
      dataset: { guildDepositGoldInput: "true" },
    }) as HTMLInputElement;
    depGoldInp.value = String(this.goldDepositDraft);
    depGoldInp.addEventListener("input", () => {
      this.goldDepositDraft = Math.max(1, Math.floor(Number(depGoldInp.value) || 0));
    });

    const depGoldBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn good sm",
      text: "Gửi Quỹ Vàng",
      attrs: { type: "button", ...(this.state.busy || this.state.playerGold <= 0 ? { disabled: "true" } : {}) },
      dataset: { action: "vault-deposit-gold" },
    });
    depGoldBtn.addEventListener("click", () => {
      const amt = clampInt(Number(depGoldInp.value), 1, Math.max(1, this.state.playerGold));
      if (this.state.playerGold >= amt && amt > 0) this.callbacks.onDepositGold?.(amt);
    });

    const wdGoldMax = Math.min(guild.goldTreasury, remGold);
    const wdGoldInp = createDomNode(this.doc, "input", {
      className: "ptg-input",
      attrs: { type: "number", min: "1", max: String(Math.max(1, wdGoldMax)), value: String(this.goldWithdrawDraft) },
      dataset: { guildWithdrawGoldInput: "true" },
    }) as HTMLInputElement;
    wdGoldInp.value = String(this.goldWithdrawDraft);
    wdGoldInp.addEventListener("input", () => {
      this.goldWithdrawDraft = Math.max(1, Math.floor(Number(wdGoldInp.value) || 0));
    });

    const wdGoldBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn gold sm",
      text: "Rút Quỹ Vàng",
      attrs: { type: "button", ...(this.state.busy || wdGoldMax <= 0 ? { disabled: "true" } : {}) },
      dataset: { action: "vault-withdraw-gold" },
    });
    wdGoldBtn.addEventListener("click", () => {
      const amt = clampInt(Number(wdGoldInp.value), 1, Math.max(1, wdGoldMax));
      if (wdGoldMax >= amt && amt > 0) this.callbacks.onWithdrawGold?.(amt);
    });

    treasuryPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-gold-row",
        children: [
          depGoldInp,
          depGoldBtn,
          wdGoldInp,
          wdGoldBtn,
          createDomNode(this.doc, "span", {
            className: "ptg-muted",
            text: `Túi bạn: ${formatGold(this.state.playerGold)}`,
          }),
        ],
      })
    );
    tabRoot.appendChild(treasuryPanel);

    // Split: Vault Slots vs Deposit Bag + Inspector
    const split = createDomNode(this.doc, "div", { className: "ptg-guild-split" });
    tabRoot.appendChild(split);

    // Left: Vault Grid + Withdraw action
    const vaultPanel = createDomNode(this.doc, "div", { className: "ptg-panel" });
    split.appendChild(vaultPanel);

    vaultPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        text: `📦 Vật Phẩm Trong Kho Bang (${guild.vaultItems.length}/${guild.vaultCapacity})`,
      })
    );

    const vaultGrid = createDomNode(this.doc, "div", {
      className: "ptg-slot-grid",
      dataset: { guildVaultGrid: "true" },
    });

    for (const item of guild.vaultItems) {
      const slot = createItemSlotNode(this.doc, item, {
        sourceLabel: "Kho Bang",
        selected: this.selectedWithdrawUid === item.uid || this.selectedVaultItem?.item.uid === item.uid,
        onInspect: (inst) => this._inspectVaultItem(inst, "Kho Bang"),
        onClick: (inst) => {
          this._inspectVaultItem(inst, "Kho Bang");
          this.selectedWithdrawUid = inst.uid;
          this.withdrawQty = clampInt(this.withdrawQty, 1, inst.qty);
          this.render();
        },
      });
      vaultGrid.appendChild(slot);
    }
    if (guild.vaultItems.length === 0) {
      vaultGrid.appendChild(
        createDomNode(this.doc, "div", { className: "ptg-item-slot empty", text: "Kho trống" })
      );
    }
    vaultPanel.appendChild(vaultGrid);

    const wdItem = this.selectedWithdrawUid ? guild.vaultItems.find((x) => x.uid === this.selectedWithdrawUid) : null;
    if (wdItem) {
      const wdQtyInp = createDomNode(this.doc, "input", {
        className: "ptg-input",
        attrs: { type: "number", min: "1", max: String(wdItem.qty), value: String(clampInt(this.withdrawQty, 1, wdItem.qty)) },
        dataset: { guildWithdrawQtyInput: "true" },
      }) as HTMLInputElement;
      wdQtyInp.value = String(clampInt(this.withdrawQty, 1, wdItem.qty));
      wdQtyInp.addEventListener("input", () => {
        this.withdrawQty = clampInt(Number(wdQtyInp.value), 1, wdItem.qty);
      });

      const wdBtn = createDomNode(this.doc, "button", {
        className: "ptg-btn gold sm",
        text: remItems > 0 ? "Rút Vật Phẩm" : "Hết Hạn Mức Rút",
        attrs: { type: "button", ...(remItems > 0 && !this.state.busy ? {} : { disabled: "true" }) },
        dataset: { action: "vault-withdraw-item", uid: wdItem.uid },
      });
      wdBtn.addEventListener("click", () => {
        if (remItems <= 0 || this.state.busy) return;
        const qty = clampInt(Number(wdQtyInp.value), 1, wdItem.qty);
        this.callbacks.onWithdrawVaultItem?.(wdItem.uid, qty);
      });

      vaultPanel.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-qty-picker",
          children: [
            createDomNode(this.doc, "span", {
              text: `Rút ${ITEMS[wdItem.defId]?.name ?? wdItem.defId} (x${wdItem.qty}):`,
            }),
            wdItem.qty > 1 ? wdQtyInp : null,
            wdBtn,
          ],
        })
      );
    }

    // Right: Deposit from Bag + Inspector
    const rightCol = createDomNode(this.doc, "div", { className: "ptg-list" });
    split.appendChild(rightCol);

    const bagPanel = createDomNode(this.doc, "div", { className: "ptg-panel" });
    rightCol.appendChild(bagPanel);

    bagPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        text: `🎒 Gửi Từ Túi Đồ (${this.state.bag.length} ô)`,
      })
    );

    const bagGrid = createDomNode(this.doc, "div", {
      className: "ptg-slot-grid",
      dataset: { guildBagGrid: "true" },
    });

    for (const item of this.state.bag) {
      const tradability = getItemTradabilityInfo(item);
      const slot = createItemSlotNode(this.doc, item, {
        tradability,
        sourceLabel: "Túi cá nhân",
        selected: this.selectedDepositUid === item.uid || this.selectedVaultItem?.item.uid === item.uid,
        onInspect: (inst) => this._inspectVaultItem(inst, "Túi cá nhân", tradability),
        onClick: (inst) => {
          this._inspectVaultItem(inst, "Túi cá nhân", tradability);
          if (!tradability.tradable) return;
          this.selectedDepositUid = inst.uid;
          this.depositQty = clampInt(this.depositQty, 1, inst.qty);
          this.render();
        },
      });
      bagGrid.appendChild(slot);
    }
    bagPanel.appendChild(bagGrid);

    const depItem = this.selectedDepositUid ? this.state.bag.find((x) => x.uid === this.selectedDepositUid) : null;
    if (depItem && getItemTradabilityInfo(depItem).tradable) {
      const depQtyInp = createDomNode(this.doc, "input", {
        className: "ptg-input",
        attrs: { type: "number", min: "1", max: String(depItem.qty), value: String(clampInt(this.depositQty, 1, depItem.qty)) },
        dataset: { guildDepositQtyInput: "true" },
      }) as HTMLInputElement;
      depQtyInp.value = String(clampInt(this.depositQty, 1, depItem.qty));
      depQtyInp.addEventListener("input", () => {
        this.depositQty = clampInt(Number(depQtyInp.value), 1, depItem.qty);
      });

      const depBtn = createDomNode(this.doc, "button", {
        className: "ptg-btn good sm",
        text: "Gửi Kho Bang",
        attrs: { type: "button", ...(this.state.busy ? { disabled: "true" } : {}) },
        dataset: { action: "vault-deposit-item", uid: depItem.uid },
      });
      depBtn.addEventListener("click", () => {
        if (this.state.busy) return;
        const qty = clampInt(Number(depQtyInp.value), 1, depItem.qty);
        this.callbacks.onDepositVaultItem?.(depItem.uid, qty);
      });

      bagPanel.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-qty-picker",
          children: [
            createDomNode(this.doc, "span", {
              text: `Gửi ${ITEMS[depItem.defId]?.name ?? depItem.defId} (x${depItem.qty}):`,
            }),
            depItem.qty > 1 ? depQtyInp : null,
            depBtn,
          ],
        })
      );
    }

    const inspectorBox = createDomNode(this.doc, "div", {
      className: "ptg-inspector",
      dataset: { guildVaultInspector: "true" },
    });
    this.vaultInspectorEl = inspectorBox;
    const defaultInspect =
      this.selectedVaultItem ??
      (guild.vaultItems[0] ? { item: guild.vaultItems[0], sourceLabel: "Kho Bang" } : null);
    renderItemInspectorContent(
      this.doc,
      inspectorBox,
      defaultInspect?.item ?? null,
      defaultInspect
        ? { sourceLabel: defaultInspect.sourceLabel, tradability: defaultInspect.tradability }
        : { emptyText: "Chọn hoặc di chuột vào vật phẩm Kho Bang / Túi đồ để kiểm tra chỉ số." }
    );
    rightCol.appendChild(inspectorBox);
  }

  private _renderMissionsTab(scroll: HTMLElement, guild: GuildDetailView): void {
    const tabRoot = createDomNode(this.doc, "div", {
      className: "ptg-list",
      dataset: { guildTabPanel: "missions" },
    });
    scroll.appendChild(tabRoot);

    const countdowns = formatUtcPlus7ResetCountdowns(this.state.nowMs ?? Date.now());
    const dailyReset = guild.dailyResetCountdown ?? countdowns.daily;
    const weeklyReset = guild.weeklyResetCountdown ?? countdowns.weekly;

    tabRoot.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-banner info",
        dataset: { guildResetCountdown: "true" },
        text: `⏱ Reset Nhiệm Vụ Ngày (UTC+7): ${dailyReset} · Reset Tuần (UTC+7): ${weeklyReset}`,
      })
    );

    const missions = guild.missions ?? [];
    const renderGroup = (title: string, list: GuildMissionView[]) => {
      const panel = createDomNode(this.doc, "div", { className: "ptg-panel" });
      panel.appendChild(createDomNode(this.doc, "div", { className: "ptg-panel-hdr", text: title }));
      if (list.length === 0) {
        panel.appendChild(createDomNode(this.doc, "div", { className: "ptg-muted", text: "Chưa có nhiệm vụ." }));
      } else {
        for (const m of list) {
          const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
          const roleAllowed = m.canClaim ?? (guild.myRole === "leader" || guild.myRole === "officer");
          const canClaim = !this.state.busy && m.completed && !m.claimed && roleAllowed;

          const claimBtn = createDomNode(this.doc, "button", {
            className: `ptg-btn sm ${m.claimed ? "" : canClaim ? "good" : ""}`,
            text: m.claimed ? "✅ Đã Nhận" : "Nhận Thưởng",
            attrs: { type: "button", ...(canClaim ? {} : { disabled: "true" }) },
            dataset: { action: "claim-mission", missionId: m.id },
          });
          claimBtn.addEventListener("click", () => {
            if (canClaim) this.callbacks.onClaimMission?.(m.id);
          });

          const fill = createDomNode(this.doc, "div", { className: "ptg-progress-fill" });
          fill.style.width = `${pct}%`;

          const card = createDomNode(this.doc, "div", {
            className: "ptg-row-card",
            dataset: { guildMissionId: m.id },
            children: [
              createDomNode(this.doc, "div", {
                className: "ptg-field",
                children: [
                  createDomNode(this.doc, "b", { text: `${m.title} (${m.progress}/${m.target})` }),
                  m.description ? createDomNode(this.doc, "span", { className: "ptg-muted", text: m.description }) : null,
                  createDomNode(this.doc, "div", { className: "ptg-progress-track", children: [fill] }),
                  createDomNode(this.doc, "div", {
                    className: "ptg-gold-row",
                    children: [
                      createDomNode(this.doc, "span", { className: "ptg-chip cyan", text: `+${m.rewardXp} Guild XP` }),
                      createDomNode(this.doc, "span", { className: "ptg-chip gold", text: `+${m.rewardGold} Quỹ Bang` }),
                    ],
                  }),
                ],
              }),
              claimBtn,
            ],
          });
          panel.appendChild(card);
        }
      }
      tabRoot.appendChild(panel);
    };

    renderGroup("📅 Nhiệm Vụ Ngày (Daily)", missions.filter((m) => m.period === "daily"));
    renderGroup("🗓 Nhiệm Vụ Tuần (Weekly)", missions.filter((m) => m.period === "weekly"));

    this._renderRankingsPanel(tabRoot);
  }

  private _renderLogsTab(scroll: HTMLElement, guild: GuildDetailView): void {
    const panel = createDomNode(this.doc, "div", {
      className: "ptg-panel",
      dataset: { guildTabPanel: "logs" },
    });
    panel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        text: "📜 Nhật Ký Hoạt Động Bang Hội",
      })
    );

    const logs = guild.logs ?? [];
    if (logs.length === 0) {
      panel.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-muted",
          text: "Chưa có sự kiện nào được ghi nhận.",
        })
      );
    } else {
      const list = createDomNode(this.doc, "div", { className: "ptg-list" });
      for (const entry of logs) {
        list.appendChild(
          createDomNode(this.doc, "div", {
            className: "ptg-row-card",
            dataset: { guildLogId: entry.id },
            children: [
              createDomNode(this.doc, "div", {
                className: "ptg-gold-row",
                children: [
                  createDomNode(this.doc, "span", { className: "ptg-chip cyan", text: entry.action }),
                  createDomNode(this.doc, "b", { text: entry.actorName }),
                  createDomNode(this.doc, "span", { text: entry.summary }),
                ],
              }),
              createDomNode(this.doc, "span", {
                className: "ptg-muted",
                text: formatLogTime(entry.createdAt),
              }),
            ],
          })
        );
      }
      panel.appendChild(list);
    }
    scroll.appendChild(panel);
  }

  private _renderSettingsTab(scroll: HTMLElement, guild: GuildDetailView): void {
    const canEdit = guild.myRole === "leader" || guild.myRole === "officer";
    const isLeader = guild.myRole === "leader";

    const tabRoot = createDomNode(this.doc, "div", {
      className: "ptg-list",
      dataset: { guildTabPanel: "settings" },
    });
    scroll.appendChild(tabRoot);

    // Level / XP / Buff Summary
    const xpPct = Math.min(100, Math.round((guild.xp / Math.max(1, guild.xpNext)) * 100));
    const xpFill = createDomNode(this.doc, "div", { className: "ptg-progress-fill" });
    xpFill.style.width = `${xpPct}%`;

    const buffs = guild.buffs ?? {
      xpBonusPct: guild.level * 2,
      goldBonusPct: guild.level * 2,
      luckBonusPct: Math.min(20, guild.level),
    };

    tabRoot.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel",
        children: [
          createDomNode(this.doc, "div", {
            className: "ptg-panel-hdr",
            text: `✨ Cấp Độ Bang & Phúc Lợi Nội Tại (Cấp ${guild.level})`,
          }),
          createDomNode(this.doc, "div", {
            text: `Kinh nghiệm Bang: ${guild.xp}/${guild.xpNext} XP (${xpPct}%)`,
          }),
          createDomNode(this.doc, "div", { className: "ptg-progress-track", children: [xpFill] }),
          createDomNode(this.doc, "div", {
            className: "ptg-gold-row",
            children: [
              createDomNode(this.doc, "span", { className: "ptg-chip good", text: `+${buffs.xpBonusPct}% XP Quái` }),
              createDomNode(this.doc, "span", { className: "ptg-chip gold", text: `+${buffs.goldBonusPct}% Vàng Rơi` }),
              createDomNode(this.doc, "span", { className: "ptg-chip cyan", text: `+${buffs.luckBonusPct}% May Mắn Loot` }),
            ],
          }),
        ],
      })
    );

    // Edit Settings Form
    const settingsPanel = createDomNode(this.doc, "div", { className: "ptg-panel" });
    settingsPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        text: "⚙ Thiết Lập Tuyển Thành Viên & Thông Báo (MOTD)",
      })
    );

    const motdVal = this.settingsMotdDraft ?? guild.motd;
    const joinVal = this.settingsJoinModeDraft ?? guild.joinMode;
    const minLvlVal = this.settingsMinLevelDraft ?? guild.minLevel;

    const motdInp = createDomNode(this.doc, "textarea", {
      className: "ptg-textarea",
      attrs: { maxlength: "240", ...(canEdit ? {} : { disabled: "true" }) },
      dataset: { guildSettingsMotd: "true" },
    }) as HTMLTextAreaElement;
    motdInp.value = motdVal;
    motdInp.addEventListener("input", () => {
      this.settingsMotdDraft = motdInp.value;
    });

    const joinSel = createDomNode(this.doc, "select", {
      className: "ptg-select",
      attrs: { ...(canEdit ? {} : { disabled: "true" }) },
      dataset: { guildSettingsJoinMode: "true" },
      children: [
        createDomNode(this.doc, "option", { attrs: { value: "open" }, text: "Mở Tự Do" }),
        createDomNode(this.doc, "option", { attrs: { value: "approval" }, text: "Duyệt Đơn" }),
        createDomNode(this.doc, "option", { attrs: { value: "invite_only" }, text: "Chỉ Mời" }),
      ],
    }) as HTMLSelectElement;
    joinSel.value = joinVal;
    joinSel.addEventListener("change", () => {
      this.settingsJoinModeDraft = joinSel.value as GuildJoinMode;
    });

    const minLvlInp = createDomNode(this.doc, "input", {
      className: "ptg-input",
      attrs: { type: "number", min: "1", max: "100", value: String(minLvlVal), ...(canEdit ? {} : { disabled: "true" }) },
      dataset: { guildSettingsMinLevel: "true" },
    }) as HTMLInputElement;
    minLvlInp.value = String(minLvlVal);
    minLvlInp.addEventListener("input", () => {
      this.settingsMinLevelDraft = clampInt(Number(minLvlInp.value), 1, 100);
    });

    const saveBtn = createDomNode(this.doc, "button", {
      className: "ptg-btn primary",
      text: "💾 Lưu Cài Đặt",
      attrs: { type: "button", ...(canEdit && !this.state.busy ? {} : { disabled: "true" }) },
      dataset: { action: "save-guild-settings" },
    });
    saveBtn.addEventListener("click", () => {
      if (!canEdit || this.state.busy) return;
      this.callbacks.onUpdateSettings?.({
        motd: motdInp.value.trim(),
        joinMode: (joinSel.value || "approval") as GuildJoinMode,
        minLevel: clampInt(Number(minLvlInp.value), 1, 100),
      });
    });

    settingsPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-field",
        children: [createDomNode(this.doc, "label", { text: "Thông báo Bang (MOTD)" }), motdInp],
      })
    );
    settingsPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-form-grid",
        children: [
          createDomNode(this.doc, "div", {
            className: "ptg-field",
            children: [createDomNode(this.doc, "label", { text: "Chế Độ Gia Nhập" }), joinSel],
          }),
          createDomNode(this.doc, "div", {
            className: "ptg-field",
            children: [createDomNode(this.doc, "label", { text: "Cấp Tối Thiểu" }), minLvlInp],
          }),
        ],
      })
    );
    settingsPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-action-row",
        children: [
          saveBtn,
          !canEdit
            ? createDomNode(this.doc, "span", {
                className: "ptg-muted",
                text: "(Chỉ Bang Chủ hoặc Phó Bang có thể chỉnh sửa cài đặt)",
              })
            : null,
        ],
      })
    );
    tabRoot.appendChild(settingsPanel);

    // Disband section (Leader only!)
    const dangerPanel = createDomNode(this.doc, "div", {
      className: "ptg-panel",
      dataset: { guildDisbandZone: "true" },
    });
    dangerPanel.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-panel-hdr",
        text: "⚠ Vùng Nguy Hiểm — Giải Tán Bang Hội",
      })
    );

    if (!isLeader) {
      dangerPanel.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-muted",
          text: "Chỉ Bang Chủ mới có quyền giải tán Bang Hội.",
        })
      );
    } else if (!this.confirmDisbandOpen) {
      const reqBtn = createDomNode(this.doc, "button", {
        className: "ptg-btn warn",
        text: "Giải Tán Bang",
        attrs: { type: "button", ...(this.state.busy ? { disabled: "true" } : {}) },
        dataset: { action: "disband-request" },
      });
      reqBtn.addEventListener("click", () => {
        this.confirmDisbandOpen = true;
        this.render();
      });
      dangerPanel.appendChild(reqBtn);
    } else {
      const confirmBtn = createDomNode(this.doc, "button", {
        className: "ptg-btn warn",
        text: "Xác Nhận Giải Tán Vĩnh Viễn",
        attrs: { type: "button", ...(this.state.busy ? { disabled: "true" } : {}) },
        dataset: { action: "disband-confirm" },
      });
      confirmBtn.addEventListener("click", () => {
        this.confirmDisbandOpen = false;
        this.callbacks.onDisbandGuild?.();
      });

      const abortBtn = createDomNode(this.doc, "button", {
        className: "ptg-btn sm",
        text: "Hủy",
        attrs: { type: "button" },
        dataset: { action: "disband-cancel" },
      });
      abortBtn.addEventListener("click", () => {
        this.confirmDisbandOpen = false;
        this.render();
      });

      dangerPanel.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-banner error",
          text: `Xác nhận giải tán [${guild.tag}] ${guild.name}? Hành động này xóa vĩnh viễn bang hội và không thể hoàn tác!`,
        })
      );
      dangerPanel.appendChild(
        createDomNode(this.doc, "div", {
          className: "ptg-action-row",
          children: [confirmBtn, abortBtn],
        })
      );
    }
    tabRoot.appendChild(dangerPanel);
  }

  render(): void {
    this.root.replaceChildren();
    const box = createDomNode(this.doc, "div", { className: "ptg-modal-box" });
    this.root.appendChild(box);

    const closeBtn = createDomNode(this.doc, "button", {
      id: "btn-close-guild",
      className: "ptg-btn sm",
      text: "✕ Đóng [ESC]",
      attrs: { type: "button" },
      dataset: { action: "close-guild" },
    });
    closeBtn.addEventListener("click", () => {
      this.hide();
      this.callbacks.onClose?.();
    });

    box.appendChild(
      createDomNode(this.doc, "div", {
        className: "ptg-header",
        children: [
          createDomNode(this.doc, "div", {
            className: "ptg-title-wrap",
            children: [
              createDomNode(this.doc, "span", { className: "ptg-title", text: "🏰 BANG HỘI [G]" }),
              this.state.guild
                ? createDomNode(this.doc, "span", {
                    className: "ptg-chip cyan",
                    text: `[${this.state.guild.tag}] ${this.state.guild.name}`,
                  })
                : null,
            ],
          }),
          closeBtn,
        ],
      })
    );

    const scroll = createDomNode(this.doc, "div", { className: "ptg-scroll" });
    box.appendChild(scroll);

    this._renderTopBanners(scroll);

    if (this.state.isGuest || !this.state.connected || this.state.mode === "guest") {
      this._renderGuestView(scroll);
    } else if (this.state.mode === "member" && this.state.guild) {
      this._renderMemberGuildView(scroll, this.state.guild);
    } else {
      this._renderGuildlessView(scroll);
    }

    this.callbacks.syncItemIcons?.(this.root);
  }
}
