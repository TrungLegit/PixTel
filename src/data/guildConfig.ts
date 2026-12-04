export const GUILD_ROLES = ["leader", "officer", "veteran", "member"] as const;
export type GuildRole = (typeof GUILD_ROLES)[number];

export const GUILD_ROLE_RANK: Readonly<Record<GuildRole, number>> = {
  leader: 4,
  officer: 3,
  veteran: 2,
  member: 1,
};

export const GUILD_ROLE_LABELS: Readonly<Record<GuildRole, string>> = {
  leader: "Bang Chủ",
  officer: "Phó Bang",
  veteran: "Kỳ Cựu",
  member: "Thành Viên",
};

export const GUILD_JOIN_MODES = ["open", "approval", "invite_only"] as const;
export type GuildJoinMode = (typeof GUILD_JOIN_MODES)[number];

export const GUILD_JOIN_MODE_LABELS: Readonly<Record<GuildJoinMode, string>> = {
  open: "Tự Do",
  approval: "Xét Duyệt",
  invite_only: "Chỉ Mời",
};

export const GUILD_PERMISSIONS = [
  "invite",
  "approve_application",
  "kick",
  "promote_demote",
  "transfer_leader",
  "edit_settings",
  "disband",
  "vault_deposit",
  "vault_withdraw",
  "claim_mission",
  "guild_chat",
] as const;

export type GuildPermission = (typeof GUILD_PERMISSIONS)[number];

export const GUILD_ROLE_PERMISSIONS: Readonly<Record<GuildRole, readonly GuildPermission[]>> = {
  leader: [
    "invite",
    "approve_application",
    "kick",
    "promote_demote",
    "transfer_leader",
    "edit_settings",
    "disband",
    "vault_deposit",
    "vault_withdraw",
    "claim_mission",
    "guild_chat",
  ],
  officer: [
    "invite",
    "approve_application",
    "kick",
    "promote_demote",
    "edit_settings",
    "vault_deposit",
    "vault_withdraw",
    "claim_mission",
    "guild_chat",
  ],
  veteran: [
    "invite",
    "vault_deposit",
    "vault_withdraw",
    "guild_chat",
  ],
  member: [
    "vault_deposit",
    "guild_chat",
  ],
};

const ROLE_PERMISSION_SETS: Readonly<Record<GuildRole, ReadonlySet<GuildPermission>>> = {
  leader: new Set(GUILD_ROLE_PERMISSIONS.leader),
  officer: new Set(GUILD_ROLE_PERMISSIONS.officer),
  veteran: new Set(GUILD_ROLE_PERMISSIONS.veteran),
  member: new Set(GUILD_ROLE_PERMISSIONS.member),
};

export function isGuildRole(value: unknown): value is GuildRole {
  return typeof value === "string" && (GUILD_ROLES as readonly string[]).includes(value);
}

export function isGuildJoinMode(value: unknown): value is GuildJoinMode {
  return typeof value === "string" && (GUILD_JOIN_MODES as readonly string[]).includes(value);
}

export function hasGuildPermission(role: GuildRole, permission: GuildPermission): boolean {
  return ROLE_PERMISSION_SETS[role]?.has(permission) ?? false;
}

/**
 * Only management roles (`leader`, `officer`) may manage strictly lower-ranked members.
 */
export function canManageTargetRole(actorRole: GuildRole, targetRole: GuildRole): boolean {
  return (
    GUILD_ROLE_RANK[actorRole] >= GUILD_ROLE_RANK.officer &&
    GUILD_ROLE_RANK[actorRole] > GUILD_ROLE_RANK[targetRole]
  );
}

/**
 * Validates promoting/demoting `targetCurrentRole` to `nextRole`.
 * Officers can promote/demote between `member` and `veteran`, but only `leader`
 * can assign or revoke `officer`. Leadership transfer uses `transferLeadership`.
 */
export function canAssignTargetRole(
  actorRole: GuildRole,
  targetCurrentRole: GuildRole,
  nextRole: GuildRole
): boolean {
  if (!hasGuildPermission(actorRole, "promote_demote")) return false;
  if (!canManageTargetRole(actorRole, targetCurrentRole)) return false;
  if (nextRole === "leader") return false;
  if (GUILD_ROLE_RANK[actorRole] <= GUILD_ROLE_RANK[nextRole]) return false;
  return targetCurrentRole !== nextRole;
}

export const GUILD_CREATE_MIN_LEVEL = 5;
export const GUILD_CREATE_COST_GOLD = 500;
export const GUILD_MIN_LEVEL = 1;
export const GUILD_MAX_LEVEL = 20;
export const GUILD_MIN_PLAYER_LEVEL = 1;
export const GUILD_MAX_PLAYER_LEVEL = 100;
export const GUILD_MAX_GOLD = 1_000_000_000;
export const GUILD_NAME_MIN_LEN = 3;
export const GUILD_NAME_MAX_LEN = 24;
export const GUILD_NAME_REGEX = /^[\p{L}\p{N}][\p{L}\p{N} _'-]{1,22}[\p{L}\p{N}]$/u;
export const GUILD_TAG_REGEX = /^[A-Z0-9]{2,5}$/;
export const GUILD_MOTD_MAX_LEN = 200;
export const GUILD_APPLICATION_MESSAGE_MAX_LEN = 200;
export const GUILD_INVITE_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;
export const GUILD_APPLICATION_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

export const GUILD_EMBLEM_ICONS = [
  "prism",
  "sword",
  "shield",
  "flame",
  "crown",
  "crystal",
  "wing",
  "star",
] as const;
export type GuildEmblemIcon = (typeof GUILD_EMBLEM_ICONS)[number];

export interface GuildEmblem {
  icon: GuildEmblemIcon;
  primaryColor: string;
  secondaryColor: string;
}

export const DEFAULT_GUILD_EMBLEM: GuildEmblem = {
  icon: "prism",
  primaryColor: "#38bdf8",
  secondaryColor: "#fbbf24",
};

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function sanitizeGuildEmblem(raw: unknown): GuildEmblem {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_GUILD_EMBLEM };
  }
  const obj = raw as Record<string, unknown>;
  const icon =
    typeof obj.icon === "string" && (GUILD_EMBLEM_ICONS as readonly string[]).includes(obj.icon)
      ? (obj.icon as GuildEmblemIcon)
      : DEFAULT_GUILD_EMBLEM.icon;
  const primaryColor =
    typeof obj.primaryColor === "string" && HEX_COLOR_REGEX.test(obj.primaryColor)
      ? obj.primaryColor.toLowerCase()
      : DEFAULT_GUILD_EMBLEM.primaryColor;
  const secondaryColor =
    typeof obj.secondaryColor === "string" && HEX_COLOR_REGEX.test(obj.secondaryColor)
      ? obj.secondaryColor.toLowerCase()
      : DEFAULT_GUILD_EMBLEM.secondaryColor;
  return { icon, primaryColor, secondaryColor };
}

export function normalizeGuildName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function validateGuildName(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeGuildName(raw);
  if (normalized.length < GUILD_NAME_MIN_LEN || normalized.length > GUILD_NAME_MAX_LEN) {
    return {
      valid: false,
      normalized,
      error: `Tên bang hội phải dài ${GUILD_NAME_MIN_LEN}–${GUILD_NAME_MAX_LEN} ký tự.`,
    };
  }
  if (!GUILD_NAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Tên bang hội chỉ được chứa chữ cái, số, khoảng trắng, dấu gạch ngang hoặc gạch dưới.",
    };
  }
  return { valid: true, normalized };
}

export function normalizeGuildTag(raw: string): string {
  return raw.trim().toUpperCase();
}

export function validateGuildTag(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeGuildTag(raw);
  if (!GUILD_TAG_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Tag bang hội phải gồm 2–5 ký tự chữ in hoa A–Z hoặc số 0–9.",
    };
  }
  return { valid: true, normalized };
}

export function clampGuildLevel(level: number): number {
  if (!Number.isFinite(level)) return GUILD_MIN_LEVEL;
  return Math.max(GUILD_MIN_LEVEL, Math.min(GUILD_MAX_LEVEL, Math.floor(level)));
}

export function getGuildMaxMembers(level: number): number {
  const lvl = clampGuildLevel(level);
  return 20 + (lvl - 1) * 2;
}

export function getGuildVaultCapacity(level: number): number {
  const lvl = clampGuildLevel(level);
  return Math.min(80, 40 + Math.floor(lvl / 5) * 10);
}

export interface GuildPassiveBuffs {
  xpBonusPct: number;
  goldBonusPct: number;
  luckBonusPct: number;
}

export interface GuildLevelEntry {
  level: number;
  totalXpRequired: number;
  xpToNextLevel: number;
  maxMembers: number;
  vaultCapacity: number;
  buffs: GuildPassiveBuffs;
}

export const GUILD_LEVEL_TABLE: readonly GuildLevelEntry[] = (() => {
  const rows: GuildLevelEntry[] = [];
  let cumulativeXp = 0;
  for (let level = GUILD_MIN_LEVEL; level <= GUILD_MAX_LEVEL; level++) {
    const xpToNextLevel = level < GUILD_MAX_LEVEL ? 500 + level * 500 : 0;
    rows.push({
      level,
      totalXpRequired: cumulativeXp,
      xpToNextLevel,
      maxMembers: getGuildMaxMembers(level),
      vaultCapacity: getGuildVaultCapacity(level),
      buffs: {
        xpBonusPct: 1 + level,
        goldBonusPct: level,
        luckBonusPct: Math.ceil(level / 2),
      },
    });
    cumulativeXp += xpToNextLevel;
  }
  return rows;
})();

export function getGuildLevelInfo(level: number): GuildLevelEntry {
  const lvl = clampGuildLevel(level);
  return GUILD_LEVEL_TABLE[lvl - 1] ?? GUILD_LEVEL_TABLE[0];
}

export function getGuildBuffs(level: number): GuildPassiveBuffs {
  return { ...getGuildLevelInfo(level).buffs };
}

export function resolveGuildLevelFromXp(totalXp: number): GuildLevelEntry {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, Math.floor(totalXp)) : 0;
  let resolved = GUILD_LEVEL_TABLE[0];
  for (const entry of GUILD_LEVEL_TABLE) {
    if (safeXp >= entry.totalXpRequired) {
      resolved = entry;
    } else {
      break;
    }
  }
  return resolved;
}

export interface GuildVaultDailyLimit {
  itemsPerDay: number;
  goldPerDay: number;
}

export const DAILY_VAULT_LIMITS: Readonly<Record<GuildRole, GuildVaultDailyLimit>> = {
  leader: { itemsPerDay: 50, goldPerDay: 100_000_000 },
  officer: { itemsPerDay: 10, goldPerDay: 50_000 },
  veteran: { itemsPerDay: 3, goldPerDay: 10_000 },
  member: { itemsPerDay: 0, goldPerDay: 0 },
};

export function getDailyVaultLimit(role: GuildRole): GuildVaultDailyLimit {
  return { ...DAILY_VAULT_LIMITS[role] };
}
