import { DAILY_VAULT_LIMITS, GUILD_ROLES, type GuildRole } from "./guildConfig";
import { ITEMS } from "./items";
import type { ItemInstance } from "./types";

export { GUILD_ROLES, type GuildRole };

export interface VaultRoleDailyLimit {
  maxItems: number;
  maxGold: number;
}

export const VAULT_ROLE_DAILY_LIMITS: Record<GuildRole, VaultRoleDailyLimit> = {
  leader: { maxItems: DAILY_VAULT_LIMITS.leader.itemsPerDay, maxGold: DAILY_VAULT_LIMITS.leader.goldPerDay },
  officer: { maxItems: DAILY_VAULT_LIMITS.officer.itemsPerDay, maxGold: DAILY_VAULT_LIMITS.officer.goldPerDay },
  veteran: { maxItems: DAILY_VAULT_LIMITS.veteran.itemsPerDay, maxGold: DAILY_VAULT_LIMITS.veteran.goldPerDay },
  member: { maxItems: DAILY_VAULT_LIMITS.member.itemsPerDay, maxGold: DAILY_VAULT_LIMITS.member.goldPerDay },
};

export const GUILD_VAULT_DEFAULT_CAPACITY = 40;
export const GUILD_VAULT_MAX_CAPACITY = 80;
export const GUILD_GOLD_MAX = 1_000_000_000;
export const BAG_MIN_CAPACITY = 40;
export const BAG_MAX_CAPACITY = 80;
export const MAX_VAULT_STACK_QTY = 9999;

export const GUILD_CHAT_HISTORY_LIMIT = 100;
export const GUILD_CHAT_MAX_LENGTH = 240;
export const GUILD_CHAT_RATE_LIMIT_MS = 1_000;

export const UTC_PLUS_7_OFFSET_MS = 7 * 60 * 60 * 1000;

export type GuildMissionPeriod = "daily" | "weekly";

export type GuildMissionKind =
  | "kill_enemies"
  | "defeat_boss"
  | "mine_resources"
  | "guild_contribute";

export interface GuildMissionDef {
  id: string;
  period: GuildMissionPeriod;
  kind: GuildMissionKind;
  title: string;
  description: string;
  target: number;
  rewardGuildXp: number;
  rewardGuildGold: number;
  rewardMemberContribution: number;
}

export const GUILD_MISSION_CATALOG: readonly GuildMissionDef[] = [
  {
    id: "daily_kill_enemies",
    period: "daily",
    kind: "kill_enemies",
    title: "Tuần Tra Quần Xã",
    description: "Các thành viên bang hội cùng hạ gục 30 quái vật trong ngày.",
    target: 30,
    rewardGuildXp: 120,
    rewardGuildGold: 300,
    rewardMemberContribution: 40,
  },
  {
    id: "daily_mine_resources",
    period: "daily",
    kind: "mine_resources",
    title: "Khai Thác Tiếp Tế",
    description: "Các thành viên bang khai thác tổng cộng 15 mỏ quặng hoặc tinh thể.",
    target: 15,
    rewardGuildXp: 100,
    rewardGuildGold: 250,
    rewardMemberContribution: 35,
  },
  {
    id: "daily_defeat_boss",
    period: "daily",
    kind: "defeat_boss",
    title: "Săn Thủ Lĩnh Ngày",
    description: "Thành viên bang hội đánh bại 2 Boss bất kỳ trong ngày.",
    target: 2,
    rewardGuildXp: 180,
    rewardGuildGold: 500,
    rewardMemberContribution: 60,
  },
  {
    id: "daily_guild_contribute",
    period: "daily",
    kind: "guild_contribute",
    title: "Chung Tay Xây Quỹ Bang",
    description: "Đóng góp tổng cộng 500 điểm quỹ (Vàng hoặc vật phẩm) vào Kho Bang.",
    target: 500,
    rewardGuildXp: 150,
    rewardGuildGold: 200,
    rewardMemberContribution: 50,
  },
  {
    id: "weekly_kill_enemies",
    period: "weekly",
    kind: "kill_enemies",
    title: "Chiến Dịch Thanh Trừng",
    description: "Toàn bang tiêu diệt 250 quái vật trong tuần.",
    target: 250,
    rewardGuildXp: 700,
    rewardGuildGold: 2_000,
    rewardMemberContribution: 250,
  },
  {
    id: "weekly_defeat_boss",
    period: "weekly",
    kind: "defeat_boss",
    title: "Chinh Phục Thủ Lĩnh Tuần",
    description: "Toàn bang hạ gục 12 Boss trên các bản đồ trong tuần.",
    target: 12,
    rewardGuildXp: 900,
    rewardGuildGold: 3_000,
    rewardMemberContribution: 320,
  },
  {
    id: "weekly_mine_resources",
    period: "weekly",
    kind: "mine_resources",
    title: "Kho Dự Trữ Tuần",
    description: "Khai thác 100 lần tài nguyên cho kho hậu cần bang hội.",
    target: 100,
    rewardGuildXp: 600,
    rewardGuildGold: 1_500,
    rewardMemberContribution: 200,
  },
  {
    id: "weekly_guild_contribute",
    period: "weekly",
    kind: "guild_contribute",
    title: "Ngân Khố Hùng Cường",
    description: "Đóng góp tổng cộng 5.000 điểm quỹ vào Kho Bang trong tuần.",
    target: 5_000,
    rewardGuildXp: 800,
    rewardGuildGold: 1_500,
    rewardMemberContribution: 280,
  },
];

export const GUILD_MISSION_BY_ID: Record<string, GuildMissionDef> = Object.fromEntries(
  GUILD_MISSION_CATALOG.map((mission) => [mission.id, mission])
);

export function getGuildMissionsByPeriod(period: GuildMissionPeriod): GuildMissionDef[] {
  return GUILD_MISSION_CATALOG.filter((mission) => mission.period === period);
}

export interface UtcPlus7PeriodKeys {
  dailyKey: string;
  weeklyKey: string;
  dateKey: string;
  weekKey: string;
  nextDailyResetAtMs: number;
  nextWeeklyResetAtMs: number;
}

/**
 * Computes canonical UTC+7 (`Asia/Ho_Chi_Minh`) daily (`YYYY-MM-DD`) and
 * ISO-8601 weekly (`YYYY-Www`) period keys independent of server/process timezone.
 */
export function getUtcPlus7PeriodKeys(nowMs: number = Date.now()): UtcPlus7PeriodKeys {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const shifted = new Date(safeMs + UTC_PLUS_7_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();

  const dailyKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  // ISO-8601 week number computed strictly in UTC+7 calendar space.
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  const isoDayNum = calendarDate.getUTCDay() || 7; // Mon=1 .. Sun=7
  const thursday = new Date(calendarDate.getTime());
  thursday.setUTCDate(calendarDate.getUTCDate() + 4 - isoDayNum);
  const isoYear = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  const weeklyKey = `${isoYear}-W${String(weekNo).padStart(2, "0")}`;

  const nextDailyResetAtMs = Date.UTC(year, month - 1, day + 1) - UTC_PLUS_7_OFFSET_MS;
  const daysUntilNextMonday = 8 - isoDayNum;
  const nextWeeklyResetAtMs =
    Date.UTC(year, month - 1, day + daysUntilNextMonday) - UTC_PLUS_7_OFFSET_MS;

  return {
    dailyKey,
    weeklyKey,
    dateKey: dailyKey,
    weekKey: weeklyKey,
    nextDailyResetAtMs,
    nextWeeklyResetAtMs,
  };
}

export function getGuildMissionPeriodKey(
  period: GuildMissionPeriod,
  nowMs: number = Date.now()
): string {
  const keys = getUtcPlus7PeriodKeys(nowMs);
  return period === "daily" ? keys.dailyKey : keys.weeklyKey;
}

export function getVaultRoleDailyLimit(role: GuildRole): VaultRoleDailyLimit {
  return VAULT_ROLE_DAILY_LIMITS[role] ?? VAULT_ROLE_DAILY_LIMITS.member;
}

export interface VaultItemTradabilityResult {
  tradable: boolean;
  reason?: string;
  isStackable: boolean;
}

/**
 * Checks whether an item can be deposited into or withdrawn from a Guild Vault.
 * Blocks exclusive items (`isHidden`, `dropOnly`, `seasonalBannerId`, `gachaKeyBiome`).
 */
export function isGuildVaultItemTradable(
  defIdOrItem: string | Pick<ItemInstance, "defId">
): VaultItemTradabilityResult {
  const defId = typeof defIdOrItem === "string" ? defIdOrItem : defIdOrItem.defId;
  const def = ITEMS[defId];
  if (!def) {
    return {
      tradable: false,
      reason: "Vật phẩm không hợp lệ hoặc không tồn tại trong danh mục.",
      isStackable: false,
    };
  }
  const isStackable = def.category !== "equipment";
  if (def.isHidden) {
    return {
      tradable: false,
      reason: "Vật phẩm Ẩn bị khóa với nhân vật, không thể giao dịch qua Kho Bang.",
      isStackable,
    };
  }
  if (def.eventOnly || def.tradable === false) {
    return {
      tradable: false,
      reason: "Vật phẩm Độc Quyền Sự Kiện bị khóa tài khoản, không thể gửi vào Kho Bang.",
      isStackable,
    };
  }
  if (def.dropOnly) {
    return {
      tradable: false,
      reason: "Trang bị Độc Lạ (Drop-Only) không thể gửi vào Kho Bang.",
      isStackable,
    };
  }
  if (def.seasonalBannerId) {
    return {
      tradable: false,
      reason: "Vật phẩm Độc Quyền Mùa bị khóa tài khoản, không thể gửi vào Kho Bang.",
      isStackable,
    };
  }
  if (def.gachaKeyBiome) {
    return {
      tradable: false,
      reason: "Chìa Rương Mùa không thể gửi vào Kho Bang.",
      isStackable,
    };
  }
  return { tradable: true, isStackable };
}

export type GuildVaultAction =
  | "deposit_item"
  | "withdraw_item"
  | "deposit_gold"
  | "withdraw_gold";

export interface GuildVaultItemEntry {
  item: ItemInstance;
  depositedBy: string;
  depositedByName?: string;
  depositedAt: string;
  updatedAt: string;
}

export interface GuildVaultLogEntry {
  id: string;
  guildId: string;
  actorId: string;
  actorName: string;
  action: GuildVaultAction;
  itemUid?: string;
  itemDefId?: string;
  qty?: number;
  goldAmount?: number;
  createdAt: string;
}

export interface GuildMissionProgressRecord {
  missionDefId: string;
  period: GuildMissionPeriod;
  periodKey: string;
  kind: GuildMissionKind;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardGuildXp: number;
  rewardGuildGold: number;
  rewardMemberContribution: number;
  completed: boolean;
  completedAt: string | null;
  claimed: boolean;
  claimedAt: string | null;
  claimedByUserId: string | null;
}

export interface GuildRankingInput {
  guildId: string;
  name: string;
  tag: string;
  level: number;
  xp: number;
  weeklyContribution: number;
  memberCount: number;
  maxMembers?: number;
  joinMode?: "open" | "approval" | "invite_only";
  minLevel?: number;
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
  maxMembers: number;
  joinMode?: "open" | "approval" | "invite_only";
  minLevel?: number;
}

export const GUILD_MAX_LEVEL = 20;

/** Cumulative Guild XP thresholds for levels 1..20. */
export const GUILD_LEVEL_XP_THRESHOLDS: readonly number[] = Array.from(
  { length: GUILD_MAX_LEVEL },
  (_, index) => {
    if (index === 0) return 0;
    return Math.round(250 * index * (index + 1));
  }
);

export function computeGuildLevelFromXp(xp: number): number {
  const safeXp = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  let level = 1;
  for (let i = 1; i < GUILD_LEVEL_XP_THRESHOLDS.length; i++) {
    if (safeXp >= GUILD_LEVEL_XP_THRESHOLDS[i]) {
      level = i + 1;
    } else {
      break;
    }
  }
  return Math.min(GUILD_MAX_LEVEL, level);
}
