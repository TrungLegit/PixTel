import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  canAssignTargetRole,
  canManageTargetRole,
  clampGuildLevel,
  DEFAULT_GUILD_EMBLEM,
  getGuildBuffs,
  getGuildLevelInfo,
  getGuildMaxMembers,
  getGuildVaultCapacity,
  GUILD_APPLICATION_EXPIRY_MS,
  GUILD_APPLICATION_MESSAGE_MAX_LEN,
  GUILD_CREATE_COST_GOLD,
  GUILD_CREATE_MIN_LEVEL,
  GUILD_INVITE_EXPIRY_MS,
  GUILD_MAX_GOLD,
  GUILD_MAX_PLAYER_LEVEL,
  GUILD_MIN_PLAYER_LEVEL,
  GUILD_MOTD_MAX_LEN,
  GUILD_ROLE_RANK,
  hasGuildPermission,
  isGuildJoinMode,
  isGuildRole,
  resolveGuildLevelFromXp,
  sanitizeGuildEmblem,
  validateGuildName,
  validateGuildTag,
  type GuildEmblem,
  type GuildJoinMode,
  type GuildLevelEntry,
  type GuildPassiveBuffs,
  type GuildRole,
} from "../src/data/guildConfig";
import type { SaveDataV2 } from "../src/data/types";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import type { PlayerDataRepository, PlayerSaveRecord } from "./playerDataRepository";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class GuildServiceError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "GuildServiceError";
  }
}

export type GuildApplicationKind = "invite" | "application";
export type GuildApplicationStatus = "pending" | "accepted" | "declined" | "cancelled" | "expired";

export type GuildLogAction =
  | "guild_created"
  | "member_invited"
  | "invite_declined"
  | "application_submitted"
  | "application_declined"
  | "member_joined"
  | "member_left"
  | "member_kicked"
  | "member_promoted"
  | "member_demoted"
  | "leader_transferred"
  | "settings_updated"
  | "guild_contribution"
  | "guild_level_up"
  | "guild_disbanded";

export interface GuildRecord {
  id: string;
  name: string;
  tag: string;
  emblem: GuildEmblem;
  leaderId: string;
  level: number;
  xp: number;
  goldTreasury: number;
  vaultCapacity: number;
  joinMode: GuildJoinMode;
  minLevel: number;
  motd: string;
  weeklyContribution: number;
  createdAt: string;
  updatedAt: string;
}

export interface GuildSummary extends GuildRecord {
  memberCount: number;
  maxMembers: number;
  leaderUsername: string | null;
  buffs: GuildPassiveBuffs;
}

export interface GuildMemberRecord {
  guildId: string;
  userId: string;
  username: string;
  role: GuildRole;
  contributionXp: number;
  contributionGold: number;
  dailyWithdrawCount: number;
  dailyWithdrawGold: number;
  withdrawResetDate: string;
  joinedAt: string;
}

export interface GuildApplicationRecord {
  id: string;
  guildId: string;
  guildName?: string;
  guildTag?: string;
  userId: string;
  username: string;
  kind: GuildApplicationKind;
  invitedBy: string | null;
  invitedByUsername?: string | null;
  message: string;
  status: GuildApplicationStatus;
  expiresAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface GuildLogRecord {
  id: string;
  guildId: string;
  actorId: string | null;
  actorUsername: string | null;
  targetUserId: string | null;
  targetUsername: string | null;
  action: GuildLogAction | string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface GuildDetails {
  guild: GuildSummary;
  members: GuildMemberRecord[];
  buffs: GuildPassiveBuffs;
  levelInfo: GuildLevelEntry;
  myRole: GuildRole | null;
  pendingApplications?: GuildApplicationRecord[];
}

export type GuildNotificationType =
  | "guild_created"
  | "invite_received"
  | "invite_declined"
  | "application_received"
  | "application_reviewed"
  | "member_joined"
  | "member_left"
  | "member_kicked"
  | "member_role_changed"
  | "leader_transferred"
  | "settings_updated"
  | "guild_level_up"
  | "guild_disbanded";

export interface GuildNotificationEvent {
  type: GuildNotificationType;
  guildId: string;
  guildName?: string;
  guildTag?: string;
  actorId?: string | null;
  targetUserIds: string[];
  summary: string;
  data?: Record<string, unknown>;
  at: string;
}

export type GuildNotificationListener = (event: GuildNotificationEvent) => void;

export interface CreateGuildInput {
  userId: string;
  characterSlot?: number;
  idempotencyKey: string;
  name: string;
  tag: string;
  emblem?: Partial<GuildEmblem>;
  joinMode?: GuildJoinMode;
  minLevel?: number;
  motd?: string;
}

export interface CreateGuildResult {
  guild: GuildSummary;
  member: GuildMemberRecord;
  buffs: GuildPassiveBuffs;
  saveRecord: PlayerSaveRecord;
}

export interface SearchGuildsFilter {
  query?: string;
  joinMode?: GuildJoinMode;
  minLevelMax?: number;
  includeFull?: boolean;
  limit?: number;
  offset?: number;
}

export interface InvitePlayerInput {
  actorId: string;
  guildId: string;
  targetUserId?: string;
  targetUsername?: string;
  message?: string;
}

export interface RespondToInviteInput {
  userId: string;
  applicationId: string;
  accept: boolean;
}

export interface RespondToInviteResult {
  accepted: boolean;
  application: GuildApplicationRecord;
  guild: GuildSummary | null;
  member: GuildMemberRecord | null;
}

export interface ApplyToGuildInput {
  userId: string;
  guildId: string;
  message?: string;
}

export interface ApplyToGuildResult {
  joined: boolean;
  status: "accepted" | "pending";
  guild: GuildSummary;
  member: GuildMemberRecord | null;
  application: GuildApplicationRecord | null;
}

export interface ReviewApplicationInput {
  actorId: string;
  guildId: string;
  applicationId: string;
  approve: boolean;
}

export interface ReviewApplicationResult {
  approved: boolean;
  application: GuildApplicationRecord;
  guild: GuildSummary | null;
  member: GuildMemberRecord | null;
}

export interface KickMemberInput {
  actorId: string;
  guildId: string;
  targetUserId: string;
  reason?: string;
}

export interface PromoteOrDemoteInput {
  actorId: string;
  guildId: string;
  targetUserId: string;
  nextRole: GuildRole;
}

export interface TransferLeadershipInput {
  actorId: string;
  guildId: string;
  targetUserId: string;
  idempotencyKey: string;
}

export interface TransferLeadershipResult {
  guildId: string;
  previousLeaderId: string;
  newLeaderId: string;
  updatedAt: string;
}

export interface LeaveGuildInput {
  userId: string;
  guildId: string;
}

export interface LeaveGuildResult {
  left: true;
  disbanded: boolean;
  guildId: string;
}

export interface DisbandGuildInput {
  actorId: string;
  guildId: string;
  idempotencyKey: string;
}

export interface DisbandGuildResult {
  disbanded: true;
  guildId: string;
  guildName: string;
  guildTag: string;
  memberUserIds: string[];
}

export interface UpdateGuildSettingsInput {
  actorId: string;
  guildId: string;
  motd?: string;
  emblem?: Partial<GuildEmblem>;
  joinMode?: GuildJoinMode;
  minLevel?: number;
}

export interface AddGuildContributionInput {
  guildId: string;
  userId?: string;
  xpDelta?: number;
  goldDelta?: number;
  reason?: string;
}

export interface AddGuildContributionResult {
  guild: GuildSummary;
  previousLevel: number;
  newLevel: number;
  leveledUp: boolean;
  buffs: GuildPassiveBuffs;
}

export interface GetGuildLogsInput {
  actorId: string;
  guildId: string;
  limit?: number;
  offset?: number;
  action?: string;
}

export interface GuildStore {
  createGuild(
    params: {
      userId: string;
      characterSlot: number;
      idempotencyKey: string;
      requestHash: string;
      name: string;
      tag: string;
      emblem: GuildEmblem;
      joinMode: GuildJoinMode;
      minLevel: number;
      motd: string;
    }
  ): Promise<CreateGuildResult>;
  searchGuilds(filter: SearchGuildsFilter): Promise<GuildSummary[]>;
  getGuildDetails(guildId: string, viewerUserId?: string): Promise<GuildDetails | null>;
  getPlayerGuild(userId: string): Promise<{ guild: GuildSummary; member: GuildMemberRecord; buffs: GuildPassiveBuffs } | null>;
  getPlayerInvites(userId: string): Promise<GuildApplicationRecord[]>;
  invitePlayer(params: {
    actorId: string;
    guildId: string;
    targetUserId?: string;
    targetUsername?: string;
    message: string;
  }): Promise<GuildApplicationRecord>;
  respondToInvite(params: {
    userId: string;
    applicationId: string;
    accept: boolean;
  }): Promise<RespondToInviteResult>;
  applyToGuild(params: {
    userId: string;
    guildId: string;
    message: string;
  }): Promise<ApplyToGuildResult>;
  reviewApplication(params: {
    actorId: string;
    guildId: string;
    applicationId: string;
    approve: boolean;
  }): Promise<ReviewApplicationResult>;
  kickMember(params: {
    actorId: string;
    guildId: string;
    targetUserId: string;
    reason: string;
  }): Promise<{ guild: GuildSummary; kickedMember: GuildMemberRecord }>;
  promoteOrDemoteMember(params: {
    actorId: string;
    guildId: string;
    targetUserId: string;
    nextRole: GuildRole;
  }): Promise<{ guild: GuildSummary; member: GuildMemberRecord; previousRole: GuildRole }>;
  transferLeadership(params: {
    actorId: string;
    guildId: string;
    targetUserId: string;
    idempotencyKey: string;
    requestHash: string;
  }): Promise<TransferLeadershipResult>;
  leaveGuild(params: {
    userId: string;
    guildId: string;
  }): Promise<{ result: LeaveGuildResult; memberUserIds: string[]; guildName: string; guildTag: string }>;
  disbandGuild(params: {
    actorId: string;
    guildId: string;
    idempotencyKey: string;
    requestHash: string;
  }): Promise<DisbandGuildResult>;
  updateSettings(params: {
    actorId: string;
    guildId: string;
    motd?: string;
    emblem?: Partial<GuildEmblem>;
    joinMode?: GuildJoinMode;
    minLevel?: number;
  }): Promise<GuildSummary>;
  addGuildContribution(params: {
    guildId: string;
    userId?: string;
    xpDelta: number;
    goldDelta: number;
    reason: string;
  }): Promise<{
    contribution: AddGuildContributionResult;
    memberUserIds: string[];
  }>;
  getGuildLogs(params: {
    actorId: string;
    guildId: string;
    limit: number;
    offset: number;
    action?: string;
  }): Promise<GuildLogRecord[]>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertValidUuid(value: string, label = "Idempotency-Key"): void {
  if (typeof value !== "string" || !UUID_REGEX.test(value)) {
    throw new GuildServiceError(400, "invalid_uuid", `${label} phải là UUID hợp lệ.`);
  }
}

function hashRequest(action: string, payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify({ action, payload }))
    .digest("hex");
}

function sanitizeText(raw: string | undefined, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, maxLen);
}

function getUtcPlus7DateString(nowMs: number): string {
  const shifted = new Date(nowMs + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function cloneSave(save: SaveDataV2): SaveDataV2 {
  return structuredClone(save);
}

function buildGuildSummary(
  guild: GuildRecord,
  memberCount: number,
  leaderUsername: string | null
): GuildSummary {
  return {
    ...guild,
    emblem: { ...guild.emblem },
    memberCount,
    maxMembers: getGuildMaxMembers(guild.level),
    leaderUsername,
    buffs: getGuildBuffs(guild.level),
  };
}

class KeyedLockManager {
  private readonly queues = new Map<string, Promise<unknown>>();

  run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(key) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    const marker = next.then(
      () => undefined,
      () => undefined
    );
    this.queues.set(key, marker);
    marker.finally(() => {
      if (this.queues.get(key) === marker) {
        this.queues.delete(key);
      }
    });
    return next;
  }

  async runMany<T>(keys: string[], fn: () => Promise<T>): Promise<T> {
    const sorted = Array.from(new Set(keys)).sort();
    const step = (idx: number): Promise<T> => {
      if (idx >= sorted.length) return fn();
      return this.run(sorted[idx], () => step(idx + 1));
    };
    return step(0);
  }
}

export interface MemoryGuildStoreOptions {
  repository?: Pick<PlayerDataRepository, "getUsername" | "getSave" | "putSave">;
  resolveUserIdByUsername?: (username: string) => Promise<{ userId: string; username: string } | null>;
  now?: () => number;
}

const MAX_GUILD_MEMORY_IDEMPOTENCY = 5_000;
const MAX_GUILD_MEMORY_NON_PENDING_APPS = 5_000;
const MAX_GUILD_MEMORY_LOGS_PER_GUILD = 1_000;

export class MemoryGuildStore implements GuildStore {
  private readonly now: () => number;
  private readonly repository?: Pick<PlayerDataRepository, "getUsername" | "getSave" | "putSave">;
  private readonly resolveUserIdByUsername?: (
    username: string
  ) => Promise<{ userId: string; username: string } | null>;
  private readonly locks = new KeyedLockManager();
  private readonly profiles = new Map<string, string>();
  private readonly userIdByUsernameLower = new Map<string, string>();
  private readonly saves = new Map<string, PlayerSaveRecord>();
  private readonly guilds = new Map<string, GuildRecord>();
  private readonly guildIdByNameLower = new Map<string, string>();
  private readonly guildIdByTagLower = new Map<string, string>();
  private readonly members = new Map<string, GuildMemberRecord>();
  private readonly membersByGuild = new Map<string, Set<GuildMemberRecord>>();
  private readonly applications = new Map<string, GuildApplicationRecord>();
  private readonly pendingAppIds = new Set<string>();
  private readonly pendingAppIdsByUser = new Map<string, Set<string>>();
  private readonly pendingAppIdsByGuild = new Map<string, Set<string>>();
  private readonly logsByGuild = new Map<string, GuildLogRecord[]>();
  private readonly idempotency = new Map<
    string,
    { action: string; requestHash: string; response: unknown }
  >();

  constructor(options: MemoryGuildStoreOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.repository = options.repository;
    this.resolveUserIdByUsername = options.resolveUserIdByUsername;
  }

  private setProfile(userId: string, username: string): void {
    const prev = this.profiles.get(userId);
    if (prev && prev !== username) {
      const prevLower = prev.toLowerCase();
      if (this.userIdByUsernameLower.get(prevLower) === userId) {
        this.userIdByUsernameLower.delete(prevLower);
      }
    }
    this.profiles.set(userId, username);
    this.userIdByUsernameLower.set(username.toLowerCase(), userId);
  }

  private setMember(member: GuildMemberRecord): void {
    const prev = this.members.get(member.userId);
    if (prev) {
      const prevSet = this.membersByGuild.get(prev.guildId);
      if (prevSet) {
        prevSet.delete(prev);
        if (prevSet.size === 0) this.membersByGuild.delete(prev.guildId);
      }
    }
    this.members.set(member.userId, member);
    let set = this.membersByGuild.get(member.guildId);
    if (!set) {
      set = new Set<GuildMemberRecord>();
      this.membersByGuild.set(member.guildId, set);
    }
    set.add(member);
  }

  private deleteMember(userId: string): void {
    const existing = this.members.get(userId);
    if (!existing) return;
    this.members.delete(userId);
    const set = this.membersByGuild.get(existing.guildId);
    if (set) {
      set.delete(existing);
      if (set.size === 0) this.membersByGuild.delete(existing.guildId);
    }
  }

  private addPendingApplication(app: GuildApplicationRecord): void {
    this.applications.set(app.id, app);
    if (app.status !== "pending") return;
    this.pendingAppIds.add(app.id);
    let userSet = this.pendingAppIdsByUser.get(app.userId);
    if (!userSet) {
      userSet = new Set<string>();
      this.pendingAppIdsByUser.set(app.userId, userSet);
    }
    userSet.add(app.id);
    let guildSet = this.pendingAppIdsByGuild.get(app.guildId);
    if (!guildSet) {
      guildSet = new Set<string>();
      this.pendingAppIdsByGuild.set(app.guildId, guildSet);
    }
    guildSet.add(app.id);
  }

  private unindexPendingApplication(app: GuildApplicationRecord): void {
    this.pendingAppIds.delete(app.id);
    const userSet = this.pendingAppIdsByUser.get(app.userId);
    if (userSet) {
      userSet.delete(app.id);
      if (userSet.size === 0) this.pendingAppIdsByUser.delete(app.userId);
    }
    const guildSet = this.pendingAppIdsByGuild.get(app.guildId);
    if (guildSet) {
      guildSet.delete(app.id);
      if (guildSet.size === 0) this.pendingAppIdsByGuild.delete(app.guildId);
    }
    if (this.applications.size > MAX_GUILD_MEMORY_NON_PENDING_APPS) {
      for (const [id, entry] of this.applications) {
        if (entry.status !== "pending") {
          this.applications.delete(id);
          if (this.applications.size <= MAX_GUILD_MEMORY_NON_PENDING_APPS) break;
        }
      }
    }
  }

  private deleteGuildApplications(guildId: string): void {
    const guildSet = this.pendingAppIdsByGuild.get(guildId);
    if (guildSet) {
      for (const appId of guildSet) {
        const app = this.applications.get(appId);
        this.pendingAppIds.delete(appId);
        if (app) {
          const userSet = this.pendingAppIdsByUser.get(app.userId);
          if (userSet) {
            userSet.delete(appId);
            if (userSet.size === 0) this.pendingAppIdsByUser.delete(app.userId);
          }
        }
      }
      this.pendingAppIdsByGuild.delete(guildId);
    }
    for (const [appId, app] of this.applications.entries()) {
      if (app.guildId === guildId) {
        this.pendingAppIds.delete(appId);
        this.applications.delete(appId);
      }
    }
  }

  private recordIdempotency(
    key: string,
    entry: { action: string; requestHash: string; response: unknown }
  ): void {
    this.idempotency.delete(key);
    this.idempotency.set(key, entry);
    if (this.idempotency.size > MAX_GUILD_MEMORY_IDEMPOTENCY) {
      const oldest = this.idempotency.keys().next().value;
      if (oldest) this.idempotency.delete(oldest);
    }
  }

  seedPlayer(
    userId: string,
    username: string,
    options: { level?: number; gold?: number; save?: SaveDataV2; version?: number; slot?: number } = {}
  ): PlayerSaveRecord {
    this.setProfile(userId, username);
    const slot = options.slot ?? 1;
    const baseSave: SaveDataV2 = options.save
      ? cloneSave(options.save)
      : {
          version: 3,
          savedAt: this.now(),
          mapId: "town",
          classId: "prism_knight",
          player: {
            name: username,
            x: 1288,
            y: 1320,
            hp: 100,
            level: options.level ?? 1,
            xp: 0,
            xpNext: 100,
            gold: options.gold ?? 0,
            overdrive: 0,
            respawnWaypointId: "wp_town",
          },
          equipment: {},
          bag: [],
          unlockedWaypoints: ["wp_town"],
          openedChests: [],
          quests: {},
          stats: {
            kills: 0,
            mined: 0,
            chestsOpened: 0,
            bossesDefeated: 0,
          },
        };
    if (options.level !== undefined) baseSave.player.level = options.level;
    if (options.gold !== undefined) baseSave.player.gold = options.gold;
    const sanitized = sanitizeSaveData(baseSave) ?? baseSave;
    const record: PlayerSaveRecord = {
      save: sanitized,
      version: options.version ?? 1,
      updatedAt: new Date(this.now()).toISOString(),
    };
    this.saves.set(`${userId}:${slot}`, record);
    return { save: cloneSave(record.save), version: record.version, updatedAt: record.updatedAt };
  }

  async getPlayerSave(userId: string, slot = 1): Promise<PlayerSaveRecord | null> {
    if (this.repository) {
      return this.repository.getSave(userId, slot);
    }
    const rec = this.saves.get(`${userId}:${slot}`);
    return rec ? { save: cloneSave(rec.save), version: rec.version, updatedAt: rec.updatedAt } : null;
  }

  listAllGuildSummaries(): GuildSummary[] {
    const out: GuildSummary[] = [];
    for (const g of this.guilds.values()) {
      out.push(this.summarizeGuild(g));
    }
    return out;
  }

  syncExternalGuildState(params: {
    guildId: string;
    level?: number;
    xp?: number;
    goldTreasury?: number;
    vaultCapacity?: number;
    weeklyContribution?: number;
    member?: {
      userId: string;
      contributionXp?: number;
      contributionGold?: number;
      dailyWithdrawCount?: number;
      dailyWithdrawGold?: number;
      withdrawResetDate?: string;
    };
  }): void {
    const guild = this.guilds.get(params.guildId);
    if (!guild) return;
    if (typeof params.xp === "number" && Number.isFinite(params.xp)) {
      guild.xp = Math.max(0, Math.floor(params.xp));
    }
    if (typeof params.level === "number" && Number.isFinite(params.level)) {
      guild.level = clampGuildLevel(params.level);
      guild.vaultCapacity = getGuildVaultCapacity(guild.level);
    }
    if (typeof params.vaultCapacity === "number" && Number.isFinite(params.vaultCapacity)) {
      guild.vaultCapacity = Math.max(guild.vaultCapacity, Math.min(80, Math.floor(params.vaultCapacity)));
    }
    if (typeof params.goldTreasury === "number" && Number.isFinite(params.goldTreasury)) {
      guild.goldTreasury = Math.max(0, Math.min(GUILD_MAX_GOLD, Math.floor(params.goldTreasury)));
    }
    if (typeof params.weeklyContribution === "number" && Number.isFinite(params.weeklyContribution)) {
      guild.weeklyContribution = Math.max(0, Math.floor(params.weeklyContribution));
    }
    guild.updatedAt = new Date(this.now()).toISOString();
    if (params.member) {
      const m = this.members.get(params.member.userId);
      if (m && m.guildId === params.guildId) {
        if (typeof params.member.contributionXp === "number") {
          m.contributionXp = Math.max(0, Math.floor(params.member.contributionXp));
        }
        if (typeof params.member.contributionGold === "number") {
          m.contributionGold = Math.max(0, Math.floor(params.member.contributionGold));
        }
        if (typeof params.member.dailyWithdrawCount === "number") {
          m.dailyWithdrawCount = Math.max(0, Math.floor(params.member.dailyWithdrawCount));
        }
        if (typeof params.member.dailyWithdrawGold === "number") {
          m.dailyWithdrawGold = Math.max(0, Math.floor(params.member.dailyWithdrawGold));
        }
        if (typeof params.member.withdrawResetDate === "string") {
          m.withdrawResetDate = params.member.withdrawResetDate;
        }
      }
    }
  }

  private async getUsernameOrThrow(userId: string): Promise<string> {
    const username = this.repository
      ? await this.repository.getUsername(userId)
      : this.profiles.get(userId) ?? null;
    if (!username) {
      throw new GuildServiceError(404, "profile_not_found", "Không tìm thấy hồ sơ người chơi.");
    }
    this.setProfile(userId, username);
    return username;
  }

  private async resolveTargetUser(
    targetUserId?: string,
    targetUsername?: string
  ): Promise<{ userId: string; username: string }> {
    if (targetUserId) {
      const username = await this.getUsernameOrThrow(targetUserId);
      return { userId: targetUserId, username };
    }
    if (targetUsername) {
      const needle = targetUsername.trim().toLowerCase();
      const matchedId = this.userIdByUsernameLower.get(needle);
      if (matchedId) {
        const matchedName = this.profiles.get(matchedId);
        if (matchedName && matchedName.toLowerCase() === needle) {
          return { userId: matchedId, username: matchedName };
        }
      }
      if (this.resolveUserIdByUsername) {
        const resolved = await this.resolveUserIdByUsername(targetUsername.trim());
        if (resolved) {
          this.setProfile(resolved.userId, resolved.username);
          return resolved;
        }
      }
      throw new GuildServiceError(404, "target_not_found", "Không tìm thấy người chơi được mời.");
    }
    throw new GuildServiceError(400, "invalid_target", "Thiếu thông tin người chơi mục tiêu.");
  }

  private async getPlayerLevel(userId: string, slot = 1): Promise<number> {
    const rec = await this.getPlayerSave(userId, slot);
    return rec ? Math.max(1, Math.floor(rec.save.player.level)) : 1;
  }

  private async updateSave(
    userId: string,
    slot: number,
    nextSave: SaveDataV2,
    expectedVersion: number
  ): Promise<PlayerSaveRecord> {
    if (this.repository) {
      return this.repository.putSave(userId, slot, nextSave, expectedVersion, randomUUID());
    }
    const key = `${userId}:${slot}`;
    const existing = this.saves.get(key);
    if (!existing || existing.version !== expectedVersion) {
      throw new GuildServiceError(409, "save_conflict", "Phiên bản save đã thay đổi, vui lòng thử lại.");
    }
    const sanitized = sanitizeSaveData(nextSave);
    if (!sanitized) {
      throw new GuildServiceError(400, "save_invalid", "Dữ liệu save không hợp lệ.");
    }
    const updated: PlayerSaveRecord = {
      save: sanitized,
      version: existing.version + 1,
      updatedAt: new Date(this.now()).toISOString(),
    };
    this.saves.set(key, updated);
    return { save: cloneSave(updated.save), version: updated.version, updatedAt: updated.updatedAt };
  }

  private guildMembersList(guildId: string): GuildMemberRecord[] {
    const guildMembers = this.membersByGuild.get(guildId);
    if (!guildMembers || guildMembers.size === 0) return [];
    const list: GuildMemberRecord[] = [];
    for (const member of guildMembers) {
      list.push({ ...member });
    }
    list.sort(
      (a, b) =>
        GUILD_ROLE_RANK[b.role] - GUILD_ROLE_RANK[a.role] ||
        a.joinedAt.localeCompare(b.joinedAt)
    );
    return list;
  }

  private summarizeGuild(guild: GuildRecord): GuildSummary {
    const guildMembers = this.membersByGuild.get(guild.id);
    const memberCount = guildMembers?.size ?? 0;
    const leaderName = this.profiles.get(guild.leaderId) ?? null;
    return buildGuildSummary(guild, memberCount, leaderName);
  }

  private appendLog(
    guildId: string,
    actorId: string | null,
    targetUserId: string | null,
    action: GuildLogAction,
    details: Record<string, unknown> = {}
  ): GuildLogRecord {
    const entry: GuildLogRecord = {
      id: randomUUID(),
      guildId,
      actorId,
      actorUsername: actorId ? this.profiles.get(actorId) ?? null : null,
      targetUserId,
      targetUsername: targetUserId ? this.profiles.get(targetUserId) ?? null : null,
      action,
      details,
      createdAt: new Date(this.now()).toISOString(),
    };
    let guildLogs = this.logsByGuild.get(guildId);
    if (!guildLogs) {
      guildLogs = [];
      this.logsByGuild.set(guildId, guildLogs);
    }
    guildLogs.push(entry);
    if (guildLogs.length > MAX_GUILD_MEMORY_LOGS_PER_GUILD + 200) {
      guildLogs.splice(0, guildLogs.length - MAX_GUILD_MEMORY_LOGS_PER_GUILD);
    }
    return entry;
  }

  private cancelPendingForUser(userId: string, exceptApplicationId?: string): void {
    const userSet = this.pendingAppIdsByUser.get(userId);
    if (!userSet || userSet.size === 0) return;
    const nowIso = new Date(this.now()).toISOString();
    for (const appId of Array.from(userSet)) {
      if (appId === exceptApplicationId) continue;
      const app = this.applications.get(appId);
      if (app && app.status === "pending") {
        app.status = "cancelled";
        app.reviewedBy = userId;
        app.reviewedAt = nowIso;
        this.unindexPendingApplication(app);
      }
    }
  }

  private expireStaleApplications(): void {
    if (this.pendingAppIds.size === 0) return;
    const nowMs = this.now();
    for (const appId of Array.from(this.pendingAppIds)) {
      const app = this.applications.get(appId);
      if (!app || app.status !== "pending") {
        this.pendingAppIds.delete(appId);
        continue;
      }
      if (Date.parse(app.expiresAt) <= nowMs) {
        app.status = "expired";
        this.unindexPendingApplication(app);
      }
    }
  }

  async createGuild(params: {
    userId: string;
    characterSlot: number;
    idempotencyKey: string;
    requestHash: string;
    name: string;
    tag: string;
    emblem: GuildEmblem;
    joinMode: GuildJoinMode;
    minLevel: number;
    motd: string;
  }): Promise<CreateGuildResult> {
    return this.locks.runMany([`user:${params.userId}`, "guild:create_global"], async () => {
      const idemKey = `${params.userId}:${params.idempotencyKey}`;
      const prior = this.idempotency.get(idemKey);
      if (prior) {
        if (prior.action !== "create_guild" || prior.requestHash !== params.requestHash) {
          throw new GuildServiceError(
            409,
            "idempotency_key_reused",
            "Idempotency-Key đã được dùng cho yêu cầu tạo bang khác."
          );
        }
        return structuredClone(prior.response) as CreateGuildResult;
      }

      const username = await this.getUsernameOrThrow(params.userId);
      if (this.members.has(params.userId)) {
        throw new GuildServiceError(409, "already_in_guild", "Bạn đã gia nhập một bang hội khác.");
      }

      const saveRec = await this.getPlayerSave(params.userId, params.characterSlot);
      if (!saveRec) {
        throw new GuildServiceError(
          404,
          "player_save_not_found",
          "Cần có dữ liệu nhân vật đã lưu trước khi lập bang hội."
        );
      }

      if (saveRec.save.player.level < GUILD_CREATE_MIN_LEVEL) {
        throw new GuildServiceError(
          403,
          "guild_level_too_low",
          `Cần đạt cấp ${GUILD_CREATE_MIN_LEVEL} trở lên để thành lập bang hội.`
        );
      }

      if (saveRec.save.player.gold < GUILD_CREATE_COST_GOLD) {
        throw new GuildServiceError(
          400,
          "insufficient_gold",
          `Cần ít nhất ${GUILD_CREATE_COST_GOLD} vàng để thành lập bang hội.`
        );
      }

      const nameLower = params.name.toLowerCase();
      const tagLower = params.tag.toLowerCase();
      if (this.guildIdByNameLower.has(nameLower)) {
        throw new GuildServiceError(409, "guild_name_taken", "Tên bang hội đã tồn tại.");
      }
      if (this.guildIdByTagLower.has(tagLower)) {
        throw new GuildServiceError(409, "guild_tag_taken", "Tag bang hội đã được sử dụng.");
      }

      const nextSave = cloneSave(saveRec.save);
      nextSave.player.gold = Math.max(0, nextSave.player.gold - GUILD_CREATE_COST_GOLD);
      const updatedSave = await this.updateSave(
        params.userId,
        params.characterSlot,
        nextSave,
        saveRec.version
      );

      const nowMs = this.now();
      const nowIso = new Date(nowMs).toISOString();
      const guild: GuildRecord = {
        id: randomUUID(),
        name: params.name,
        tag: params.tag,
        emblem: { ...params.emblem },
        leaderId: params.userId,
        level: 1,
        xp: 0,
        goldTreasury: 0,
        vaultCapacity: getGuildVaultCapacity(1),
        joinMode: params.joinMode,
        minLevel: params.minLevel,
        motd: params.motd,
        weeklyContribution: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const member: GuildMemberRecord = {
        guildId: guild.id,
        userId: params.userId,
        username,
        role: "leader",
        contributionXp: 0,
        contributionGold: 0,
        dailyWithdrawCount: 0,
        dailyWithdrawGold: 0,
        withdrawResetDate: getUtcPlus7DateString(nowMs),
        joinedAt: nowIso,
      };

      try {
        this.setProfile(params.userId, username);
        this.guilds.set(guild.id, guild);
        this.guildIdByNameLower.set(nameLower, guild.id);
        this.guildIdByTagLower.set(tagLower, guild.id);
        this.setMember(member);
        this.cancelPendingForUser(params.userId);
        this.appendLog(guild.id, params.userId, params.userId, "guild_created", {
          name: guild.name,
          tag: guild.tag,
          costGold: GUILD_CREATE_COST_GOLD,
        });
      } catch (err) {
        this.deleteMember(params.userId);
        this.guilds.delete(guild.id);
        this.guildIdByNameLower.delete(nameLower);
        this.guildIdByTagLower.delete(tagLower);
        await this.updateSave(params.userId, params.characterSlot, saveRec.save, updatedSave.version);
        throw err;
      }

      const result: CreateGuildResult = {
        guild: this.summarizeGuild(guild),
        member: { ...member },
        buffs: getGuildBuffs(guild.level),
        saveRecord: updatedSave,
      };
      this.recordIdempotency(idemKey, {
        action: "create_guild",
        requestHash: params.requestHash,
        response: structuredClone(result),
      });
      return result;
    });
  }

  async searchGuilds(filter: SearchGuildsFilter): Promise<GuildSummary[]> {
    const query = (filter.query ?? "").trim().toLowerCase();
    const limit = Math.max(1, Math.min(100, filter.limit ?? 25));
    const offset = Math.max(0, filter.offset ?? 0);

    const summaries: GuildSummary[] = [];
    for (const guild of this.guilds.values()) {
      if (filter.joinMode && guild.joinMode !== filter.joinMode) continue;
      if (filter.minLevelMax !== undefined && guild.minLevel > filter.minLevelMax) continue;
      if (
        query &&
        !guild.name.toLowerCase().includes(query) &&
        !guild.tag.toLowerCase().includes(query)
      ) {
        continue;
      }
      const summary = this.summarizeGuild(guild);
      if (filter.includeFull === false && summary.memberCount >= summary.maxMembers) continue;
      summaries.push(summary);
    }

    summaries.sort(
      (a, b) =>
        b.level - a.level ||
        b.xp - a.xp ||
        b.weeklyContribution - a.weeklyContribution ||
        a.createdAt.localeCompare(b.createdAt)
    );
    return summaries.slice(offset, offset + limit);
  }

  async getGuildDetails(guildId: string, viewerUserId?: string): Promise<GuildDetails | null> {
    this.expireStaleApplications();
    const guild = this.guilds.get(guildId);
    if (!guild) return null;

    const members = this.guildMembersList(guildId);
    const viewerMember = viewerUserId ? members.find((m) => m.userId === viewerUserId) ?? null : null;
    const myRole = viewerMember?.role ?? null;
    const canViewApps =
      myRole !== null &&
      (hasGuildPermission(myRole, "approve_application") || hasGuildPermission(myRole, "invite"));

    let pendingApplications: GuildApplicationRecord[] | undefined;
    if (canViewApps) {
      pendingApplications = [];
      const guildApps = this.pendingAppIdsByGuild.get(guildId);
      if (guildApps) {
        for (const appId of guildApps) {
          const app = this.applications.get(appId);
          if (app && app.status === "pending") {
            pendingApplications.push({ ...app });
          }
        }
      }
    }

    const leader = members.find((m) => m.userId === guild.leaderId);
    return {
      guild: buildGuildSummary(guild, members.length, leader?.username ?? this.profiles.get(guild.leaderId) ?? null),
      members,
      buffs: getGuildBuffs(guild.level),
      levelInfo: getGuildLevelInfo(guild.level),
      myRole,
      ...(pendingApplications ? { pendingApplications } : {}),
    };
  }

  async getPlayerGuild(
    userId: string
  ): Promise<{ guild: GuildSummary; member: GuildMemberRecord; buffs: GuildPassiveBuffs } | null> {
    const member = this.members.get(userId);
    if (!member) return null;
    const guild = this.guilds.get(member.guildId);
    if (!guild) return null;
    return {
      guild: this.summarizeGuild(guild),
      member: { ...member },
      buffs: getGuildBuffs(guild.level),
    };
  }

  async getPlayerInvites(userId: string): Promise<GuildApplicationRecord[]> {
    this.expireStaleApplications();
    const userApps = this.pendingAppIdsByUser.get(userId);
    if (!userApps || userApps.size === 0) return [];
    const out: GuildApplicationRecord[] = [];
    for (const appId of userApps) {
      const app = this.applications.get(appId);
      if (app && app.status === "pending") {
        const guild = this.guilds.get(app.guildId);
        out.push({
          ...app,
          guildName: guild?.name,
          guildTag: guild?.tag,
        });
      }
    }
    out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return out;
  }

  async invitePlayer(params: {
    actorId: string;
    guildId: string;
    targetUserId?: string;
    targetUsername?: string;
    message: string;
  }): Promise<GuildApplicationRecord> {
    return this.locks.run(`guild:${params.guildId}`, async () => {
      this.expireStaleApplications();
      const guild = this.guilds.get(params.guildId);
      if (!guild) {
        throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
      }

      const actor = this.members.get(params.actorId);
      if (!actor || actor.guildId !== params.guildId) {
        throw new GuildServiceError(403, "forbidden", "Bạn không phải thành viên của bang hội này.");
      }
      if (!hasGuildPermission(actor.role, "invite")) {
        throw new GuildServiceError(403, "forbidden", "Chức vụ của bạn không có quyền mời thành viên.");
      }

      const target = await this.resolveTargetUser(params.targetUserId, params.targetUsername);
      if (target.userId === params.actorId) {
        throw new GuildServiceError(400, "invalid_target", "Không thể tự mời chính mình.");
      }
      if (this.members.has(target.userId)) {
        throw new GuildServiceError(409, "already_in_guild", "Người chơi này đã ở trong một bang hội.");
      }

      const memberCount = this.membersByGuild.get(params.guildId)?.size ?? 0;
      if (memberCount >= getGuildMaxMembers(guild.level)) {
        throw new GuildServiceError(409, "guild_full", "Bang hội đã đạt số thành viên tối đa.");
      }

      const targetPendingApps = this.pendingAppIdsByUser.get(target.userId);
      if (targetPendingApps) {
        for (const appId of targetPendingApps) {
          const existing = this.applications.get(appId);
          if (
            existing &&
            existing.guildId === params.guildId &&
            existing.kind === "invite" &&
            existing.status === "pending"
          ) {
            throw new GuildServiceError(409, "invite_already_exists", "Đã gửi lời mời cho người chơi này.");
          }
        }
      }

      const nowMs = this.now();
      const invite: GuildApplicationRecord = {
        id: randomUUID(),
        guildId: params.guildId,
        guildName: guild.name,
        guildTag: guild.tag,
        userId: target.userId,
        username: target.username,
        kind: "invite",
        invitedBy: params.actorId,
        invitedByUsername: actor.username,
        message: params.message,
        status: "pending",
        expiresAt: new Date(nowMs + GUILD_INVITE_EXPIRY_MS).toISOString(),
        reviewedBy: null,
        reviewedAt: null,
        createdAt: new Date(nowMs).toISOString(),
      };
      this.addPendingApplication(invite);
      this.appendLog(params.guildId, params.actorId, target.userId, "member_invited", {
        inviteId: invite.id,
        targetUsername: target.username,
      });
      return { ...invite };
    });
  }

  async respondToInvite(params: {
    userId: string;
    applicationId: string;
    accept: boolean;
  }): Promise<RespondToInviteResult> {
    const existing = this.applications.get(params.applicationId);
    if (!existing) {
      throw new GuildServiceError(404, "invite_not_found", "Không tìm thấy lời mời bang hội.");
    }
    return this.locks.runMany([`user:${params.userId}`, `guild:${existing.guildId}`], async () => {
      this.expireStaleApplications();
      const invite = this.applications.get(params.applicationId);
      if (!invite || invite.kind !== "invite" || invite.userId !== params.userId) {
        throw new GuildServiceError(404, "invite_not_found", "Không tìm thấy lời mời bang hội.");
      }
      if (invite.status === "expired") {
        throw new GuildServiceError(410, "invite_expired", "Lời mời bang hội đã hết hạn.");
      }
      if (invite.status !== "pending") {
        throw new GuildServiceError(409, "invite_not_pending", "Lời mời bang hội đã được xử lý trước đó.");
      }

      const guild = this.guilds.get(invite.guildId);
      if (!guild) {
        throw new GuildServiceError(404, "guild_not_found", "Bang hội không còn tồn tại.");
      }

      const nowMs = this.now();
      const nowIso = new Date(nowMs).toISOString();

      if (!params.accept) {
        invite.status = "declined";
        invite.reviewedBy = params.userId;
        invite.reviewedAt = nowIso;
        this.unindexPendingApplication(invite);
        this.appendLog(guild.id, params.userId, params.userId, "invite_declined", {
          inviteId: invite.id,
        });
        return {
          accepted: false,
          application: { ...invite, guildName: guild.name, guildTag: guild.tag },
          guild: null,
          member: null,
        };
      }

      const username = await this.getUsernameOrThrow(params.userId);
      if (this.members.has(params.userId)) {
        throw new GuildServiceError(409, "already_in_guild", "Bạn đã gia nhập một bang hội khác.");
      }

      const playerLevel = await this.getPlayerLevel(params.userId);
      if (playerLevel < guild.minLevel) {
        throw new GuildServiceError(
          403,
          "player_level_too_low",
          `Bang hội yêu cầu tối thiểu cấp ${guild.minLevel}.`
        );
      }

      const memberCount = this.membersByGuild.get(guild.id)?.size ?? 0;
      if (memberCount >= getGuildMaxMembers(guild.level)) {
        throw new GuildServiceError(409, "guild_full", "Bang hội đã đạt số thành viên tối đa.");
      }

      invite.status = "accepted";
      invite.reviewedBy = params.userId;
      invite.reviewedAt = nowIso;
      this.unindexPendingApplication(invite);

      const member: GuildMemberRecord = {
        guildId: guild.id,
        userId: params.userId,
        username,
        role: "member",
        contributionXp: 0,
        contributionGold: 0,
        dailyWithdrawCount: 0,
        dailyWithdrawGold: 0,
        withdrawResetDate: getUtcPlus7DateString(nowMs),
        joinedAt: nowIso,
      };
      this.setMember(member);
      this.cancelPendingForUser(params.userId, invite.id);
      this.appendLog(guild.id, invite.invitedBy ?? params.userId, params.userId, "member_joined", {
        via: "invite",
        inviteId: invite.id,
      });

      return {
        accepted: true,
        application: { ...invite, guildName: guild.name, guildTag: guild.tag },
        guild: this.summarizeGuild(guild),
        member: { ...member },
      };
    });
  }

  async applyToGuild(params: {
    userId: string;
    guildId: string;
    message: string;
  }): Promise<ApplyToGuildResult> {
    return this.locks.runMany([`user:${params.userId}`, `guild:${params.guildId}`], async () => {
      this.expireStaleApplications();
      const username = await this.getUsernameOrThrow(params.userId);
      if (this.members.has(params.userId)) {
        throw new GuildServiceError(409, "already_in_guild", "Bạn đã ở trong một bang hội.");
      }

      const guild = this.guilds.get(params.guildId);
      if (!guild) {
        throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
      }

      if (guild.joinMode === "invite_only") {
        throw new GuildServiceError(
          403,
          "guild_invite_only",
          "Bang hội này chỉ tiếp nhận thành viên qua lời mời."
        );
      }

      const playerLevel = await this.getPlayerLevel(params.userId);
      if (playerLevel < guild.minLevel) {
        throw new GuildServiceError(
          403,
          "player_level_too_low",
          `Bang hội yêu cầu nhân vật tối thiểu cấp ${guild.minLevel}.`
        );
      }

      const memberCount = this.membersByGuild.get(guild.id)?.size ?? 0;
      if (memberCount >= getGuildMaxMembers(guild.level)) {
        throw new GuildServiceError(409, "guild_full", "Bang hội đã đạt số thành viên tối đa.");
      }

      const nowMs = this.now();
      const nowIso = new Date(nowMs).toISOString();

      if (guild.joinMode === "open") {
        const member: GuildMemberRecord = {
          guildId: guild.id,
          userId: params.userId,
          username,
          role: "member",
          contributionXp: 0,
          contributionGold: 0,
          dailyWithdrawCount: 0,
          dailyWithdrawGold: 0,
          withdrawResetDate: getUtcPlus7DateString(nowMs),
          joinedAt: nowIso,
        };
        this.setMember(member);
        this.cancelPendingForUser(params.userId);
        this.appendLog(guild.id, params.userId, params.userId, "member_joined", {
          via: "open_join",
        });
        return {
          joined: true,
          status: "accepted",
          guild: this.summarizeGuild(guild),
          member: { ...member },
          application: null,
        };
      }

      const userPendingApps = this.pendingAppIdsByUser.get(params.userId);
      if (userPendingApps) {
        for (const appId of userPendingApps) {
          const existing = this.applications.get(appId);
          if (
            existing &&
            existing.guildId === guild.id &&
            existing.kind === "application" &&
            existing.status === "pending"
          ) {
            throw new GuildServiceError(
              409,
              "application_already_exists",
              "Bạn đã gửi đơn xin gia nhập bang hội này."
            );
          }
        }
      }

      const application: GuildApplicationRecord = {
        id: randomUUID(),
        guildId: guild.id,
        guildName: guild.name,
        guildTag: guild.tag,
        userId: params.userId,
        username,
        kind: "application",
        invitedBy: null,
        invitedByUsername: null,
        message: params.message,
        status: "pending",
        expiresAt: new Date(nowMs + GUILD_APPLICATION_EXPIRY_MS).toISOString(),
        reviewedBy: null,
        reviewedAt: null,
        createdAt: nowIso,
      };
      this.addPendingApplication(application);
      this.appendLog(guild.id, params.userId, params.userId, "application_submitted", {
        applicationId: application.id,
      });

      return {
        joined: false,
        status: "pending",
        guild: this.summarizeGuild(guild),
        member: null,
        application: { ...application },
      };
    });
  }

  async reviewApplication(params: {
    actorId: string;
    guildId: string;
    applicationId: string;
    approve: boolean;
  }): Promise<ReviewApplicationResult> {
    const existingApp = this.applications.get(params.applicationId);
    const lockKeys = existingApp
      ? [`user:${existingApp.userId}`, `guild:${params.guildId}`]
      : [`guild:${params.guildId}`];

    return this.locks.runMany(lockKeys, async () => {
      this.expireStaleApplications();
      const guild = this.guilds.get(params.guildId);
      if (!guild) {
        throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
      }

      const actor = this.members.get(params.actorId);
      if (!actor || actor.guildId !== params.guildId) {
        throw new GuildServiceError(403, "forbidden", "Bạn không thuộc bang hội này.");
      }
      if (!hasGuildPermission(actor.role, "approve_application")) {
        throw new GuildServiceError(403, "forbidden", "Chức vụ của bạn không có quyền duyệt đơn.");
      }

      const app = this.applications.get(params.applicationId);
      if (!app || app.guildId !== params.guildId || app.kind !== "application") {
        throw new GuildServiceError(404, "application_not_found", "Không tìm thấy đơn xin gia nhập.");
      }
      if (app.status === "expired") {
        throw new GuildServiceError(410, "application_expired", "Đơn xin gia nhập đã hết hạn.");
      }
      if (app.status !== "pending") {
        throw new GuildServiceError(409, "application_not_pending", "Đơn xin gia nhập đã được xử lý.");
      }

      const nowMs = this.now();
      const nowIso = new Date(nowMs).toISOString();

      if (!params.approve) {
        app.status = "declined";
        app.reviewedBy = params.actorId;
        app.reviewedAt = nowIso;
        this.unindexPendingApplication(app);
        this.appendLog(guild.id, params.actorId, app.userId, "application_declined", {
          applicationId: app.id,
        });
        return {
          approved: false,
          application: { ...app, guildName: guild.name, guildTag: guild.tag },
          guild: this.summarizeGuild(guild),
          member: null,
        };
      }

      if (this.members.has(app.userId)) {
        throw new GuildServiceError(
          409,
          "already_in_guild",
          "Người chơi này đã gia nhập một bang hội khác."
        );
      }

      const playerLevel = await this.getPlayerLevel(app.userId);
      if (playerLevel < guild.minLevel) {
        throw new GuildServiceError(
          403,
          "player_level_too_low",
          `Người chơi chưa đủ cấp ${guild.minLevel} để vào bang.`
        );
      }

      const memberCount = this.membersByGuild.get(guild.id)?.size ?? 0;
      if (memberCount >= getGuildMaxMembers(guild.level)) {
        throw new GuildServiceError(409, "guild_full", "Bang hội đã đạt số thành viên tối đa.");
      }

      const username = await this.getUsernameOrThrow(app.userId);
      app.status = "accepted";
      app.reviewedBy = params.actorId;
      app.reviewedAt = nowIso;
      this.unindexPendingApplication(app);

      const member: GuildMemberRecord = {
        guildId: guild.id,
        userId: app.userId,
        username,
        role: "member",
        contributionXp: 0,
        contributionGold: 0,
        dailyWithdrawCount: 0,
        dailyWithdrawGold: 0,
        withdrawResetDate: getUtcPlus7DateString(nowMs),
        joinedAt: nowIso,
      };
      this.setMember(member);
      this.cancelPendingForUser(app.userId, app.id);
      this.appendLog(guild.id, params.actorId, app.userId, "member_joined", {
        via: "application",
        applicationId: app.id,
      });

      return {
        approved: true,
        application: { ...app, guildName: guild.name, guildTag: guild.tag },
        guild: this.summarizeGuild(guild),
        member: { ...member },
      };
    });
  }

  async kickMember(params: {
    actorId: string;
    guildId: string;
    targetUserId: string;
    reason: string;
  }): Promise<{ guild: GuildSummary; kickedMember: GuildMemberRecord }> {
    return this.locks.runMany([`guild:${params.guildId}`, `user:${params.targetUserId}`], async () => {
      const guild = this.guilds.get(params.guildId);
      if (!guild) {
        throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
      }
      const actor = this.members.get(params.actorId);
      if (!actor || actor.guildId !== params.guildId) {
        throw new GuildServiceError(403, "forbidden", "Bạn không thuộc bang hội này.");
      }
      if (!hasGuildPermission(actor.role, "kick")) {
        throw new GuildServiceError(403, "forbidden", "Bạn không có quyền trục xuất thành viên.");
      }
      if (params.actorId === params.targetUserId) {
        throw new GuildServiceError(400, "invalid_target", "Không thể tự trục xuất chính mình.");
      }
      const target = this.members.get(params.targetUserId);
      if (!target || target.guildId !== params.guildId) {
        throw new GuildServiceError(404, "target_not_member", "Thành viên không nằm trong bang hội.");
      }
      if (!canManageTargetRole(actor.role, target.role)) {
        throw new GuildServiceError(
          403,
          "insufficient_rank",
          "Không thể trục xuất thành viên có cấp bậc bằng hoặc cao hơn bạn."
        );
      }

      const kicked = { ...target };
      this.deleteMember(params.targetUserId);
      this.appendLog(guild.id, params.actorId, params.targetUserId, "member_kicked", {
        targetRole: kicked.role,
        reason: params.reason,
      });

      return {
        guild: this.summarizeGuild(guild),
        kickedMember: kicked,
      };
    });
  }

  async promoteOrDemoteMember(params: {
    actorId: string;
    guildId: string;
    targetUserId: string;
    nextRole: GuildRole;
  }): Promise<{ guild: GuildSummary; member: GuildMemberRecord; previousRole: GuildRole }> {
    return this.locks.runMany([`guild:${params.guildId}`, `user:${params.targetUserId}`], async () => {
      const guild = this.guilds.get(params.guildId);
      if (!guild) {
        throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
      }
      const actor = this.members.get(params.actorId);
      if (!actor || actor.guildId !== params.guildId) {
        throw new GuildServiceError(403, "forbidden", "Bạn không thuộc bang hội này.");
      }
      if (!hasGuildPermission(actor.role, "promote_demote")) {
        throw new GuildServiceError(403, "forbidden", "Bạn không có quyền thăng/giáng chức.");
      }
      if (params.actorId === params.targetUserId) {
        throw new GuildServiceError(400, "invalid_target", "Không thể tự đổi chức vụ của chính mình.");
      }
      if (params.nextRole === "leader") {
        throw new GuildServiceError(
          400,
          "use_transfer_leader",
          "Hãy dùng chức năng Chuyển Bang Chủ để trao quyền Bang Chủ."
        );
      }
      const target = this.members.get(params.targetUserId);
      if (!target || target.guildId !== params.guildId) {
        throw new GuildServiceError(404, "target_not_member", "Thành viên không nằm trong bang hội.");
      }
      if (target.role === params.nextRole) {
        throw new GuildServiceError(400, "role_unchanged", "Thành viên đã giữ chức vụ này.");
      }
      if (!canAssignTargetRole(actor.role, target.role, params.nextRole)) {
        throw new GuildServiceError(
          403,
          "insufficient_rank",
          "Cấp bậc của bạn không đủ để thay đổi chức vụ cho thành viên này."
        );
      }

      const previousRole = target.role;
      target.role = params.nextRole;
      const action: GuildLogAction =
        GUILD_ROLE_RANK[params.nextRole] > GUILD_ROLE_RANK[previousRole]
          ? "member_promoted"
          : "member_demoted";
      this.appendLog(guild.id, params.actorId, params.targetUserId, action, {
        previousRole,
        nextRole: params.nextRole,
      });

      return {
        guild: this.summarizeGuild(guild),
        member: { ...target },
        previousRole,
      };
    });
  }

  async transferLeadership(params: {
    actorId: string;
    guildId: string;
    targetUserId: string;
    idempotencyKey: string;
    requestHash: string;
  }): Promise<TransferLeadershipResult> {
    return this.locks.runMany(
      [`user:${params.actorId}`, `user:${params.targetUserId}`, `guild:${params.guildId}`],
      async () => {
        const idemKey = `${params.actorId}:${params.idempotencyKey}`;
        const prior = this.idempotency.get(idemKey);
        if (prior) {
          if (prior.action !== "transfer_leader" || prior.requestHash !== params.requestHash) {
            throw new GuildServiceError(
              409,
              "idempotency_key_reused",
              "Idempotency-Key đã được dùng cho yêu cầu khác."
            );
          }
          return structuredClone(prior.response) as TransferLeadershipResult;
        }

        if (params.actorId === params.targetUserId) {
          throw new GuildServiceError(400, "invalid_target", "Không thể chuyển quyền Bang Chủ cho chính mình.");
        }
        const guild = this.guilds.get(params.guildId);
        if (!guild) {
          throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
        }
        const actor = this.members.get(params.actorId);
        if (!actor || actor.guildId !== params.guildId || actor.role !== "leader" || guild.leaderId !== params.actorId) {
          throw new GuildServiceError(403, "forbidden", "Chỉ Bang Chủ hiện tại mới có thể chuyển quyền.");
        }
        const target = this.members.get(params.targetUserId);
        if (!target || target.guildId !== params.guildId) {
          throw new GuildServiceError(404, "target_not_member", "Người nhận phải là thành viên của bang hội.");
        }

        actor.role = "officer";
        target.role = "leader";
        guild.leaderId = params.targetUserId;
        guild.updatedAt = new Date(this.now()).toISOString();

        this.appendLog(guild.id, params.actorId, params.targetUserId, "leader_transferred", {
          previousLeaderId: params.actorId,
          newLeaderId: params.targetUserId,
        });

        const result: TransferLeadershipResult = {
          guildId: guild.id,
          previousLeaderId: params.actorId,
          newLeaderId: params.targetUserId,
          updatedAt: guild.updatedAt,
        };
        this.recordIdempotency(idemKey, {
          action: "transfer_leader",
          requestHash: params.requestHash,
          response: structuredClone(result),
        });
        return result;
      }
    );
  }

  async leaveGuild(params: {
    userId: string;
    guildId: string;
  }): Promise<{ result: LeaveGuildResult; memberUserIds: string[]; guildName: string; guildTag: string }> {
    return this.locks.runMany([`user:${params.userId}`, `guild:${params.guildId}`], async () => {
      const guild = this.guilds.get(params.guildId);
      if (!guild) {
        throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
      }
      const member = this.members.get(params.userId);
      if (!member || member.guildId !== params.guildId) {
        throw new GuildServiceError(403, "not_in_guild", "Bạn không thuộc bang hội này.");
      }

      const guildMembers = this.membersByGuild.get(params.guildId);
      const memberUserIds: string[] = [];
      const remainingMemberIds: string[] = [];
      if (guildMembers) {
        for (const m of guildMembers) {
          memberUserIds.push(m.userId);
          if (m.userId !== params.userId) remainingMemberIds.push(m.userId);
        }
      }

      if (member.role === "leader") {
        if (memberUserIds.length > 1) {
          throw new GuildServiceError(
            409,
            "leader_must_transfer_or_disband",
            "Bang Chủ phải chuyển quyền Bang Chủ hoặc giải tán bang hội trước khi rời bang."
          );
        }
        this.deleteMember(params.userId);
        this.guilds.delete(guild.id);
        this.guildIdByNameLower.delete(guild.name.toLowerCase());
        this.guildIdByTagLower.delete(guild.tag.toLowerCase());
        this.deleteGuildApplications(guild.id);
        this.logsByGuild.delete(guild.id);
        return {
          result: { left: true, disbanded: true, guildId: guild.id },
          memberUserIds,
          guildName: guild.name,
          guildTag: guild.tag,
        };
      }

      this.deleteMember(params.userId);
      this.appendLog(guild.id, params.userId, params.userId, "member_left", {
        previousRole: member.role,
      });

      return {
        result: { left: true, disbanded: false, guildId: guild.id },
        memberUserIds: remainingMemberIds,
        guildName: guild.name,
        guildTag: guild.tag,
      };
    });
  }

  async disbandGuild(params: {
    actorId: string;
    guildId: string;
    idempotencyKey: string;
    requestHash: string;
  }): Promise<DisbandGuildResult> {
    return this.locks.runMany([`user:${params.actorId}`, `guild:${params.guildId}`], async () => {
      const idemKey = `${params.actorId}:${params.idempotencyKey}`;
      const prior = this.idempotency.get(idemKey);
      if (prior) {
        if (prior.action !== "disband_guild" || prior.requestHash !== params.requestHash) {
          throw new GuildServiceError(
            409,
            "idempotency_key_reused",
            "Idempotency-Key đã được dùng cho yêu cầu khác."
          );
        }
        return structuredClone(prior.response) as DisbandGuildResult;
      }

      const guild = this.guilds.get(params.guildId);
      if (!guild) {
        throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
      }
      const actor = this.members.get(params.actorId);
      if (!actor || actor.guildId !== params.guildId || !hasGuildPermission(actor.role, "disband") || guild.leaderId !== params.actorId) {
        throw new GuildServiceError(403, "forbidden", "Chỉ Bang Chủ mới có quyền giải tán bang hội.");
      }

      const guildMembers = this.membersByGuild.get(params.guildId);
      const memberUserIds: string[] = [];
      if (guildMembers) {
        for (const m of Array.from(guildMembers)) {
          memberUserIds.push(m.userId);
          this.deleteMember(m.userId);
        }
      }
      this.deleteGuildApplications(guild.id);
      this.logsByGuild.delete(guild.id);
      this.guilds.delete(guild.id);
      this.guildIdByNameLower.delete(guild.name.toLowerCase());
      this.guildIdByTagLower.delete(guild.tag.toLowerCase());

      const result: DisbandGuildResult = {
        disbanded: true,
        guildId: guild.id,
        guildName: guild.name,
        guildTag: guild.tag,
        memberUserIds,
      };
      this.recordIdempotency(idemKey, {
        action: "disband_guild",
        requestHash: params.requestHash,
        response: structuredClone(result),
      });
      return result;
    });
  }

  async updateSettings(params: {
    actorId: string;
    guildId: string;
    motd?: string;
    emblem?: Partial<GuildEmblem>;
    joinMode?: GuildJoinMode;
    minLevel?: number;
  }): Promise<GuildSummary> {
    return this.locks.run(`guild:${params.guildId}`, async () => {
      const guild = this.guilds.get(params.guildId);
      if (!guild) {
        throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
      }
      const actor = this.members.get(params.actorId);
      if (!actor || actor.guildId !== params.guildId || !hasGuildPermission(actor.role, "edit_settings")) {
        throw new GuildServiceError(403, "forbidden", "Chỉ Bang Chủ hoặc Phó Bang mới có thể sửa cài đặt.");
      }

      const changes: Record<string, unknown> = {};
      if (params.motd !== undefined) {
        guild.motd = sanitizeText(params.motd, GUILD_MOTD_MAX_LEN);
        changes.motd = guild.motd;
      }
      if (params.emblem !== undefined) {
        guild.emblem = sanitizeGuildEmblem({ ...guild.emblem, ...params.emblem });
        changes.emblem = guild.emblem;
      }
      if (params.joinMode !== undefined) {
        guild.joinMode = params.joinMode;
        changes.joinMode = guild.joinMode;
      }
      if (params.minLevel !== undefined) {
        guild.minLevel = params.minLevel;
        changes.minLevel = guild.minLevel;
      }
      guild.updatedAt = new Date(this.now()).toISOString();

      this.appendLog(guild.id, params.actorId, null, "settings_updated", changes);
      return this.summarizeGuild(guild);
    });
  }

  async addGuildContribution(params: {
    guildId: string;
    userId?: string;
    xpDelta: number;
    goldDelta: number;
    reason: string;
  }): Promise<{
    contribution: AddGuildContributionResult;
    memberUserIds: string[];
  }> {
    return this.locks.run(`guild:${params.guildId}`, async () => {
      const guild = this.guilds.get(params.guildId);
      if (!guild) {
        throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
      }

      const previousLevel = guild.level;
      guild.xp += params.xpDelta;
      const levelEntry = resolveGuildLevelFromXp(guild.xp);
      guild.level = levelEntry.level;
      guild.vaultCapacity = levelEntry.vaultCapacity;
      guild.goldTreasury = Math.min(GUILD_MAX_GOLD, guild.goldTreasury + params.goldDelta);
      guild.weeklyContribution += params.xpDelta + params.goldDelta;
      guild.updatedAt = new Date(this.now()).toISOString();

      if (params.userId) {
        const member = this.members.get(params.userId);
        if (member && member.guildId === params.guildId) {
          member.contributionXp += params.xpDelta;
          member.contributionGold += params.goldDelta;
        }
      }

      if (params.xpDelta > 0 || params.goldDelta > 0) {
        this.appendLog(guild.id, params.userId ?? null, params.userId ?? null, "guild_contribution", {
          xpDelta: params.xpDelta,
          goldDelta: params.goldDelta,
          reason: params.reason,
          previousLevel,
          newLevel: guild.level,
        });
      }
      const leveledUp = guild.level > previousLevel;
      if (leveledUp) {
        this.appendLog(guild.id, params.userId ?? null, params.userId ?? null, "guild_level_up", {
          previousLevel,
          newLevel: guild.level,
        });
      }

      const guildMembers = this.membersByGuild.get(guild.id);
      const memberUserIds: string[] = [];
      if (guildMembers) {
        for (const m of guildMembers) {
          memberUserIds.push(m.userId);
        }
      }
      return {
        contribution: {
          guild: this.summarizeGuild(guild),
          previousLevel,
          newLevel: guild.level,
          leveledUp,
          buffs: getGuildBuffs(guild.level),
        },
        memberUserIds,
      };
    });
  }

  async getGuildLogs(params: {
    actorId: string;
    guildId: string;
    limit: number;
    offset: number;
    action?: string;
  }): Promise<GuildLogRecord[]> {
    const guild = this.guilds.get(params.guildId);
    if (!guild) {
      throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
    }
    const actor = this.members.get(params.actorId);
    if (!actor || actor.guildId !== params.guildId) {
      throw new GuildServiceError(403, "forbidden", "Chỉ thành viên bang hội mới xem được nhật ký bang.");
    }

    const guildLogs = this.logsByGuild.get(params.guildId);
    if (!guildLogs || guildLogs.length === 0 || params.limit <= 0) return [];
    const results: GuildLogRecord[] = [];
    let matchedCount = 0;
    for (let i = guildLogs.length - 1; i >= 0; i--) {
      const entry = guildLogs[i]!;
      if (params.action && entry.action !== params.action) continue;
      if (matchedCount < params.offset) {
        matchedCount += 1;
        continue;
      }
      results.push({ ...entry, details: { ...entry.details } });
      if (results.length >= params.limit) break;
    }
    return results;
  }
}

function mapPostgresGuildError(message: string, fallbackMessage: string, cause?: unknown): GuildServiceError {
  if (message.includes("idempotency_key_reused")) {
    return new GuildServiceError(409, "idempotency_key_reused", "Idempotency-Key đã được dùng cho yêu cầu khác.", { cause });
  }
  if (message.includes("already_in_guild")) {
    return new GuildServiceError(409, "already_in_guild", "Người chơi đã ở trong một bang hội.", { cause });
  }
  if (message.includes("guild_name_taken")) {
    return new GuildServiceError(409, "guild_name_taken", "Tên bang hội đã tồn tại.", { cause });
  }
  if (message.includes("guild_tag_taken")) {
    return new GuildServiceError(409, "guild_tag_taken", "Tag bang hội đã được sử dụng.", { cause });
  }
  if (message.includes("guild_level_too_low")) {
    return new GuildServiceError(403, "guild_level_too_low", `Cần cấp ${GUILD_CREATE_MIN_LEVEL} trở lên để lập bang.`, { cause });
  }
  if (message.includes("player_level_too_low")) {
    return new GuildServiceError(403, "player_level_too_low", "Cấp nhân vật chưa đủ yêu cầu bang hội.", { cause });
  }
  if (message.includes("insufficient_gold")) {
    return new GuildServiceError(400, "insufficient_gold", `Cần ít nhất ${GUILD_CREATE_COST_GOLD} vàng.`, { cause });
  }
  if (message.includes("guild_full")) {
    return new GuildServiceError(409, "guild_full", "Bang hội đã đạt số thành viên tối đa.", { cause });
  }
  if (message.includes("profile_not_found") || message.includes("player_save_not_found")) {
    return new GuildServiceError(404, "player_save_not_found", "Không tìm thấy hồ sơ hoặc save nhân vật.", { cause });
  }
  if (message.includes("guild_not_found")) {
    return new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.", { cause });
  }
  if (message.includes("target_not_member")) {
    return new GuildServiceError(404, "target_not_member", "Người chơi không thuộc bang hội.", { cause });
  }
  if (message.includes("application_not_found")) {
    return new GuildServiceError(404, "application_not_found", "Không tìm thấy đơn hoặc lời mời.", { cause });
  }
  if (message.includes("application_expired")) {
    return new GuildServiceError(410, "application_expired", "Đơn hoặc lời mời đã hết hạn.", { cause });
  }
  if (message.includes("application_not_pending")) {
    return new GuildServiceError(409, "application_not_pending", "Yêu cầu đã được xử lý trước đó.", { cause });
  }
  if (message.includes("forbidden")) {
    return new GuildServiceError(403, "forbidden", "Bạn không có quyền thực hiện thao tác này.", { cause });
  }
  if (message.includes("save_too_large")) {
    return new GuildServiceError(413, "save_too_large", "Save vượt quá giới hạn 64 KB.", { cause });
  }
  if (message.includes("invalid") || message.includes("guild_")) {
    return new GuildServiceError(400, "invalid_request", fallbackMessage, { cause });
  }
  return new GuildServiceError(503, "database_unavailable", fallbackMessage, { cause });
}

function rowToGuildRecord(row: Record<string, unknown>): GuildRecord {
  const level = clampGuildLevel(Number(row.level ?? 1));
  return {
    id: String(row.id),
    name: String(row.name),
    tag: String(row.tag),
    emblem: sanitizeGuildEmblem(row.emblem),
    leaderId: String(row.leaderId ?? row.leader_id),
    level,
    xp: Math.max(0, Number(row.xp ?? 0)),
    goldTreasury: Math.max(0, Number(row.goldTreasury ?? row.gold_treasury ?? 0)),
    vaultCapacity: Number(row.vaultCapacity ?? row.vault_capacity ?? getGuildVaultCapacity(level)),
    joinMode: isGuildJoinMode(row.joinMode ?? row.join_mode)
      ? ((row.joinMode ?? row.join_mode) as GuildJoinMode)
      : "approval",
    minLevel: Math.max(1, Number(row.minLevel ?? row.min_level ?? 1)),
    motd: typeof row.motd === "string" ? row.motd : "",
    weeklyContribution: Math.max(0, Number(row.weeklyContribution ?? row.weekly_contribution ?? 0)),
    createdAt: String(row.createdAt ?? row.created_at ?? new Date(0).toISOString()),
    updatedAt: String(row.updatedAt ?? row.updated_at ?? new Date(0).toISOString()),
  };
}

export class SupabaseGuildStore implements GuildStore {
  private readonly now: () => number;

  constructor(private readonly client: SupabaseClient, now?: () => number) {
    this.now = now ?? (() => Date.now());
  }

  private async fetchUsernames(userIds: string[]): Promise<Map<string, string>> {
    const unique = Array.from(new Set(userIds.filter(Boolean)));
    const map = new Map<string, string>();
    if (unique.length === 0) return map;
    const { data, error } = await this.client.from("profiles").select("id, username").in("id", unique);
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể tải danh sách tên người chơi.", { cause: error });
    }
    for (const row of data ?? []) {
      if (typeof row.id === "string" && typeof row.username === "string") {
        map.set(row.id, row.username);
      }
    }
    return map;
  }

  private async fetchMemberRows(guildIds: string[]): Promise<Map<string, GuildMemberRecord[]>> {
    const unique = Array.from(new Set(guildIds.filter(Boolean)));
    const grouped = new Map<string, GuildMemberRecord[]>();
    if (unique.length === 0) return grouped;

    const { data, error } = await this.client
      .from("guild_members")
      .select(
        "guild_id, user_id, role, contribution_xp, contribution_gold, daily_withdraw_count, daily_withdraw_gold, withdraw_reset_date, joined_at"
      )
      .in("guild_id", unique);
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể tải thành viên bang hội.", { cause: error });
    }

    const rows = Array.isArray(data) ? data : [];
    const usernames = await this.fetchUsernames(rows.map((r) => String(r.user_id)));

    for (const row of rows) {
      const guildId = String(row.guild_id);
      const userId = String(row.user_id);
      const role = isGuildRole(row.role) ? row.role : "member";
      const member: GuildMemberRecord = {
        guildId,
        userId,
        username: usernames.get(userId) ?? "Unknown",
        role,
        contributionXp: Number(row.contribution_xp ?? 0),
        contributionGold: Number(row.contribution_gold ?? 0),
        dailyWithdrawCount: Number(row.daily_withdraw_count ?? 0),
        dailyWithdrawGold: Number(row.daily_withdraw_gold ?? 0),
        withdrawResetDate: String(row.withdraw_reset_date ?? getUtcPlus7DateString(this.now())),
        joinedAt: String(row.joined_at ?? new Date(0).toISOString()),
      };
      const list = grouped.get(guildId) ?? [];
      list.push(member);
      grouped.set(guildId, list);
    }

    for (const list of grouped.values()) {
      list.sort(
        (a, b) =>
          GUILD_ROLE_RANK[b.role] - GUILD_ROLE_RANK[a.role] ||
          a.joinedAt.localeCompare(b.joinedAt)
      );
    }
    return grouped;
  }

  private async summarizeGuildRecord(guild: GuildRecord): Promise<GuildSummary> {
    const membersByGuild = await this.fetchMemberRows([guild.id]);
    const members = membersByGuild.get(guild.id) ?? [];
    const leader = members.find((m) => m.userId === guild.leaderId);
    return buildGuildSummary(guild, members.length, leader?.username ?? null);
  }

  private async getPlayerLevel(userId: string): Promise<number> {
    const { data, error } = await this.client
      .from("player_saves")
      .select("save_json")
      .eq("user_id", userId)
      .eq("character_slot", 1)
      .maybeSingle();
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể kiểm tra cấp nhân vật.", { cause: error });
    }
    const save = data?.save_json ? sanitizeSaveData(data.save_json) : null;
    return save ? Math.max(1, Math.floor(save.player.level)) : 1;
  }

  private async writeLog(
    guildId: string,
    actorId: string | null,
    targetUserId: string | null,
    action: GuildLogAction,
    details: Record<string, unknown> = {}
  ): Promise<void> {
    const { error } = await this.client.from("guild_logs").insert({
      guild_id: guildId,
      actor_id: actorId,
      target_user_id: targetUserId,
      action,
      details,
    });
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể ghi nhật ký bang hội.", { cause: error });
    }
  }

  async createGuild(params: {
    userId: string;
    characterSlot: number;
    idempotencyKey: string;
    requestHash: string;
    name: string;
    tag: string;
    emblem: GuildEmblem;
    joinMode: GuildJoinMode;
    minLevel: number;
    motd: string;
  }): Promise<CreateGuildResult> {
    const { data, error } = await this.client.rpc("create_guild_atomic", {
      p_user_id: params.userId,
      p_character_slot: params.characterSlot,
      p_idempotency_key: params.idempotencyKey,
      p_request_hash: params.requestHash,
      p_name: params.name,
      p_tag: params.tag,
      p_emblem: params.emblem,
      p_join_mode: params.joinMode,
      p_min_level: params.minLevel,
      p_motd: params.motd,
    });
    if (error || !isRecord(data) || !isRecord(data.guild) || !isRecord(data.member) || !isRecord(data.saveRecord)) {
      throw mapPostgresGuildError(error?.message ?? "", "Không thể thành lập bang hội.", error ?? undefined);
    }

    const guild = rowToGuildRecord(data.guild);
    const usernames = await this.fetchUsernames([params.userId]);
    const username = usernames.get(params.userId) ?? "Leader";
    const sanitizedSave = sanitizeSaveData(data.saveRecord.save_json);
    if (!sanitizedSave) {
      throw new GuildServiceError(502, "save_invalid", "Dữ liệu save sau khi lập bang không hợp lệ.");
    }
    const member: GuildMemberRecord = {
      guildId: guild.id,
      userId: params.userId,
      username,
      role: "leader",
      contributionXp: Number(data.member.contributionXp ?? 0),
      contributionGold: Number(data.member.contributionGold ?? 0),
      dailyWithdrawCount: 0,
      dailyWithdrawGold: 0,
      withdrawResetDate: getUtcPlus7DateString(this.now()),
      joinedAt: String(data.member.joinedAt ?? guild.createdAt),
    };

    return {
      guild: buildGuildSummary(guild, 1, username),
      member,
      buffs: getGuildBuffs(guild.level),
      saveRecord: {
        save: sanitizedSave,
        version: Number(data.saveRecord.version),
        updatedAt: String(data.saveRecord.updated_at),
      },
    };
  }

  async searchGuilds(filter: SearchGuildsFilter): Promise<GuildSummary[]> {
    let query = this.client
      .from("guilds")
      .select("*")
      .order("level", { ascending: false })
      .order("xp", { ascending: false })
      .order("weekly_contribution", { ascending: false })
      .order("created_at", { ascending: true });

    if (filter.joinMode) {
      query = query.eq("join_mode", filter.joinMode);
    }
    if (filter.minLevelMax !== undefined) {
      query = query.lte("min_level", filter.minLevelMax);
    }
    const q = (filter.query ?? "").trim();
    if (q) {
      const safe = q.replace(/[%_,()]/g, "");
      if (safe) {
        query = query.or(`name.ilike.%${safe}%,tag.ilike.%${safe}%`);
      }
    }

    const limit = Math.max(1, Math.min(100, filter.limit ?? 25));
    const offset = Math.max(0, filter.offset ?? 0);
    query = query.range(offset, offset + limit - 1);

    const { data, error } = await query;
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể tìm kiếm bang hội.", { cause: error });
    }
    const guilds = (Array.isArray(data) ? data : []).map((row) =>
      rowToGuildRecord(row as Record<string, unknown>)
    );
    const memberMap = await this.fetchMemberRows(guilds.map((g) => g.id));
    const summaries: GuildSummary[] = [];
    for (const guild of guilds) {
      const members = memberMap.get(guild.id) ?? [];
      const leader = members.find((m) => m.userId === guild.leaderId);
      const summary = buildGuildSummary(guild, members.length, leader?.username ?? null);
      if (filter.includeFull === false && summary.memberCount >= summary.maxMembers) continue;
      summaries.push(summary);
    }
    return summaries;
  }

  async getGuildDetails(guildId: string, viewerUserId?: string): Promise<GuildDetails | null> {
    const { data, error } = await this.client
      .from("guilds")
      .select("*")
      .eq("id", guildId)
      .maybeSingle();
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể tải thông tin bang hội.", { cause: error });
    }
    if (!data) return null;

    const guild = rowToGuildRecord(data as Record<string, unknown>);
    const memberMap = await this.fetchMemberRows([guild.id]);
    const members = memberMap.get(guild.id) ?? [];
    const leader = members.find((m) => m.userId === guild.leaderId);
    const viewer = viewerUserId ? members.find((m) => m.userId === viewerUserId) ?? null : null;
    const myRole = viewer?.role ?? null;

    let pendingApplications: GuildApplicationRecord[] | undefined;
    if (
      myRole &&
      (hasGuildPermission(myRole, "approve_application") || hasGuildPermission(myRole, "invite"))
    ) {
      const { data: appRows, error: appErr } = await this.client
        .from("guild_applications")
        .select("*")
        .eq("guild_id", guildId)
        .eq("status", "pending")
        .gt("expires_at", new Date(this.now()).toISOString())
        .order("created_at", { ascending: false });
      if (appErr) {
        throw new GuildServiceError(503, "database_unavailable", "Không thể tải đơn xin gia nhập.", { cause: appErr });
      }
      const userIdSet = new Set<string>();
      for (const r of appRows ?? []) {
        userIdSet.add(String(r.user_id));
        if (typeof r.invited_by === "string") userIdSet.add(r.invited_by);
      }
      const names = await this.fetchUsernames(Array.from(userIdSet));
      pendingApplications = (appRows ?? []).map((r) => ({
        id: String(r.id),
        guildId: String(r.guild_id),
        guildName: guild.name,
        guildTag: guild.tag,
        userId: String(r.user_id),
        username: names.get(String(r.user_id)) ?? "Unknown",
        kind: r.kind === "invite" ? "invite" : "application",
        invitedBy: typeof r.invited_by === "string" ? r.invited_by : null,
        invitedByUsername: typeof r.invited_by === "string" ? names.get(r.invited_by) ?? null : null,
        message: typeof r.message === "string" ? r.message : "",
        status: r.status as GuildApplicationStatus,
        expiresAt: String(r.expires_at),
        reviewedBy: typeof r.reviewed_by === "string" ? r.reviewed_by : null,
        reviewedAt: typeof r.reviewed_at === "string" ? r.reviewed_at : null,
        createdAt: String(r.created_at),
      }));
    }

    return {
      guild: buildGuildSummary(guild, members.length, leader?.username ?? null),
      members,
      buffs: getGuildBuffs(guild.level),
      levelInfo: getGuildLevelInfo(guild.level),
      myRole,
      ...(pendingApplications ? { pendingApplications } : {}),
    };
  }

  async getPlayerGuild(
    userId: string
  ): Promise<{ guild: GuildSummary; member: GuildMemberRecord; buffs: GuildPassiveBuffs } | null> {
    const { data: memberRow, error } = await this.client
      .from("guild_members")
      .select("guild_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể tải bang hội hiện tại.", { cause: error });
    }
    if (!memberRow?.guild_id) return null;
    const details = await this.getGuildDetails(String(memberRow.guild_id), userId);
    if (!details) return null;
    const member = details.members.find((m) => m.userId === userId);
    if (!member) return null;
    return {
      guild: details.guild,
      member,
      buffs: details.buffs,
    };
  }

  async getPlayerInvites(userId: string): Promise<GuildApplicationRecord[]> {
    const { data: rows, error } = await this.client
      .from("guild_applications")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "pending")
      .gt("expires_at", new Date(this.now()).toISOString())
      .order("created_at", { ascending: false });
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể tải lời mời bang hội.", { cause: error });
    }
    const list = Array.isArray(rows) ? rows : [];
    if (list.length === 0) return [];
    const guildIdSet = new Set<string>();
    const userIdSet = new Set<string>([userId]);
    for (const r of list) {
      guildIdSet.add(String(r.guild_id));
      if (typeof r.invited_by === "string") userIdSet.add(r.invited_by);
    }
    const guildIds = Array.from(guildIdSet);
    const guildMeta = new Map<string, { name: string; tag: string }>();
    const [guildsRes, names] = await Promise.all([
      guildIds.length > 0
        ? this.client.from("guilds").select("id, name, tag").in("id", guildIds)
        : Promise.resolve({ data: [] as Array<{ id: string; name: string; tag: string }> }),
      this.fetchUsernames(Array.from(userIdSet)),
    ]);
    for (const g of guildsRes.data ?? []) {
      guildMeta.set(String(g.id), { name: String(g.name), tag: String(g.tag) });
    }
    return list.map((r) => {
      const meta = guildMeta.get(String(r.guild_id));
      return {
        id: String(r.id),
        guildId: String(r.guild_id),
        guildName: meta?.name,
        guildTag: meta?.tag,
        userId: String(r.user_id),
        username: names.get(String(r.user_id)) ?? "Unknown",
        kind: r.kind === "invite" ? "invite" : "application",
        invitedBy: typeof r.invited_by === "string" ? r.invited_by : null,
        invitedByUsername: typeof r.invited_by === "string" ? names.get(r.invited_by) ?? null : null,
        message: typeof r.message === "string" ? r.message : "",
        status: r.status as GuildApplicationStatus,
        expiresAt: String(r.expires_at),
        reviewedBy: typeof r.reviewed_by === "string" ? r.reviewed_by : null,
        reviewedAt: typeof r.reviewed_at === "string" ? r.reviewed_at : null,
        createdAt: String(r.created_at),
      };
    });
  }

  async invitePlayer(params: {
    actorId: string;
    guildId: string;
    targetUserId?: string;
    targetUsername?: string;
    message: string;
  }): Promise<GuildApplicationRecord> {
    const details = await this.getGuildDetails(params.guildId, params.actorId);
    if (!details) throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
    if (!details.myRole || !hasGuildPermission(details.myRole, "invite")) {
      throw new GuildServiceError(403, "forbidden", "Chức vụ của bạn không có quyền mời thành viên.");
    }
    if (details.guild.memberCount >= details.guild.maxMembers) {
      throw new GuildServiceError(409, "guild_full", "Bang hội đã đạt số thành viên tối đa.");
    }

    let targetId = params.targetUserId;
    let targetName = params.targetUsername;
    if (!targetId && targetName) {
      const { data, error } = await this.client
        .from("profiles")
        .select("id, username")
        .ilike("username", targetName.trim())
        .maybeSingle();
      if (error) throw new GuildServiceError(503, "database_unavailable", "Không thể tìm người chơi.", { cause: error });
      if (!data?.id) throw new GuildServiceError(404, "target_not_found", "Không tìm thấy người chơi được mời.");
      targetId = String(data.id);
      targetName = String(data.username);
    } else if (targetId) {
      const names = await this.fetchUsernames([targetId]);
      targetName = names.get(targetId);
      if (!targetName) throw new GuildServiceError(404, "target_not_found", "Không tìm thấy người chơi được mời.");
    } else {
      throw new GuildServiceError(400, "invalid_target", "Thiếu thông tin người chơi được mời.");
    }

    if (targetId === params.actorId) {
      throw new GuildServiceError(400, "invalid_target", "Không thể tự mời chính mình.");
    }

    const { data: existingMembership } = await this.client
      .from("guild_members")
      .select("guild_id")
      .eq("user_id", targetId)
      .maybeSingle();
    if (existingMembership) {
      throw new GuildServiceError(409, "already_in_guild", "Người chơi đã ở trong một bang hội.");
    }

    const nowIso = new Date(this.now()).toISOString();
    await this.client
      .from("guild_applications")
      .update({ status: "expired" })
      .eq("guild_id", params.guildId)
      .eq("user_id", targetId)
      .eq("kind", "invite")
      .eq("status", "pending")
      .lte("expires_at", nowIso);

    const expiresAt = new Date(this.now() + GUILD_INVITE_EXPIRY_MS).toISOString();
    const { data: inserted, error } = await this.client
      .from("guild_applications")
      .insert({
        guild_id: params.guildId,
        user_id: targetId,
        kind: "invite",
        invited_by: params.actorId,
        message: params.message,
        status: "pending",
        expires_at: expiresAt,
      })
      .select("*")
      .single();
    if (error || !inserted) {
      if (error?.code === "23505") {
        throw new GuildServiceError(409, "invite_already_exists", "Đã gửi lời mời cho người chơi này.");
      }
      throw new GuildServiceError(503, "database_unavailable", "Không thể tạo lời mời bang hội.", { cause: error ?? undefined });
    }

    await this.writeLog(params.guildId, params.actorId, targetId, "member_invited", {
      inviteId: inserted.id,
      targetUsername: targetName,
    });

    const actorMember = details.members.find((m) => m.userId === params.actorId);
    return {
      id: String(inserted.id),
      guildId: params.guildId,
      guildName: details.guild.name,
      guildTag: details.guild.tag,
      userId: targetId,
      username: targetName,
      kind: "invite",
      invitedBy: params.actorId,
      invitedByUsername: actorMember?.username ?? null,
      message: params.message,
      status: "pending",
      expiresAt: String(inserted.expires_at),
      reviewedBy: null,
      reviewedAt: null,
      createdAt: String(inserted.created_at),
    };
  }

  async respondToInvite(params: {
    userId: string;
    applicationId: string;
    accept: boolean;
  }): Promise<RespondToInviteResult> {
    const { data: app, error } = await this.client
      .from("guild_applications")
      .select("*")
      .eq("id", params.applicationId)
      .eq("user_id", params.userId)
      .eq("kind", "invite")
      .maybeSingle();
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể kiểm tra lời mời.", { cause: error });
    }
    if (!app) {
      throw new GuildServiceError(404, "invite_not_found", "Không tìm thấy lời mời bang hội.");
    }
    if (app.status !== "pending") {
      throw new GuildServiceError(409, "invite_not_pending", "Lời mời bang hội đã được xử lý.");
    }
    if (Date.parse(String(app.expires_at)) <= this.now()) {
      await this.client
        .from("guild_applications")
        .update({ status: "expired" })
        .eq("id", params.applicationId);
      throw new GuildServiceError(410, "invite_expired", "Lời mời bang hội đã hết hạn.");
    }

    const guildId = String(app.guild_id);
    const names = await this.fetchUsernames([
      params.userId,
      ...(typeof app.invited_by === "string" ? [app.invited_by] : []),
    ]);

    if (!params.accept) {
      const reviewedAt = new Date(this.now()).toISOString();
      const { error: updErr } = await this.client
        .from("guild_applications")
        .update({ status: "declined", reviewed_by: params.userId, reviewed_at: reviewedAt })
        .eq("id", params.applicationId)
        .eq("status", "pending");
      if (updErr) {
        throw new GuildServiceError(503, "database_unavailable", "Không thể từ chối lời mời.", { cause: updErr });
      }
      await this.writeLog(guildId, params.userId, params.userId, "invite_declined", {
        inviteId: params.applicationId,
      });
      return {
        accepted: false,
        application: {
          id: String(app.id),
          guildId,
          userId: params.userId,
          username: names.get(params.userId) ?? "Unknown",
          kind: "invite",
          invitedBy: typeof app.invited_by === "string" ? app.invited_by : null,
          invitedByUsername: typeof app.invited_by === "string" ? names.get(app.invited_by) ?? null : null,
          message: typeof app.message === "string" ? app.message : "",
          status: "declined",
          expiresAt: String(app.expires_at),
          reviewedBy: params.userId,
          reviewedAt,
          createdAt: String(app.created_at),
        },
        guild: null,
        member: null,
      };
    }

    const playerLevel = await this.getPlayerLevel(params.userId);
    const { data: joinData, error: joinErr } = await this.client.rpc("join_guild_atomic", {
      p_guild_id: guildId,
      p_user_id: params.userId,
      p_player_level: playerLevel,
      p_application_id: params.applicationId,
      p_actor_id: typeof app.invited_by === "string" ? app.invited_by : params.userId,
    });
    if (joinErr || !isRecord(joinData)) {
      throw mapPostgresGuildError(joinErr?.message ?? "", "Không thể gia nhập bang hội.", joinErr ?? undefined);
    }

    const details = await this.getGuildDetails(guildId, params.userId);
    const member = details?.members.find((m) => m.userId === params.userId) ?? null;
    return {
      accepted: true,
      application: {
        id: String(app.id),
        guildId,
        guildName: details?.guild.name,
        guildTag: details?.guild.tag,
        userId: params.userId,
        username: names.get(params.userId) ?? "Unknown",
        kind: "invite",
        invitedBy: typeof app.invited_by === "string" ? app.invited_by : null,
        invitedByUsername: typeof app.invited_by === "string" ? names.get(app.invited_by) ?? null : null,
        message: typeof app.message === "string" ? app.message : "",
        status: "accepted",
        expiresAt: String(app.expires_at),
        reviewedBy: params.userId,
        reviewedAt: new Date(this.now()).toISOString(),
        createdAt: String(app.created_at),
      },
      guild: details?.guild ?? null,
      member,
    };
  }

  async applyToGuild(params: {
    userId: string;
    guildId: string;
    message: string;
  }): Promise<ApplyToGuildResult> {
    const details = await this.getGuildDetails(params.guildId, params.userId);
    if (!details) {
      throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
    }
    if (details.guild.joinMode === "invite_only") {
      throw new GuildServiceError(
        403,
        "guild_invite_only",
        "Bang hội này chỉ tiếp nhận thành viên qua lời mời."
      );
    }

    const { data: existingMembership } = await this.client
      .from("guild_members")
      .select("guild_id")
      .eq("user_id", params.userId)
      .maybeSingle();
    if (existingMembership) {
      throw new GuildServiceError(409, "already_in_guild", "Bạn đã ở trong một bang hội.");
    }

    const playerLevel = await this.getPlayerLevel(params.userId);
    if (playerLevel < details.guild.minLevel) {
      throw new GuildServiceError(
        403,
        "player_level_too_low",
        `Bang hội yêu cầu nhân vật tối thiểu cấp ${details.guild.minLevel}.`
      );
    }
    if (details.guild.memberCount >= details.guild.maxMembers) {
      throw new GuildServiceError(409, "guild_full", "Bang hội đã đạt số thành viên tối đa.");
    }

    if (details.guild.joinMode === "open") {
      const { error: joinErr } = await this.client.rpc("join_guild_atomic", {
        p_guild_id: params.guildId,
        p_user_id: params.userId,
        p_player_level: playerLevel,
        p_application_id: null,
        p_actor_id: params.userId,
      });
      if (joinErr) {
        throw mapPostgresGuildError(joinErr.message, "Không thể gia nhập bang hội.", joinErr);
      }
      const updated = await this.getGuildDetails(params.guildId, params.userId);
      const member = updated?.members.find((m) => m.userId === params.userId) ?? null;
      return {
        joined: true,
        status: "accepted",
        guild: updated?.guild ?? details.guild,
        member,
        application: null,
      };
    }

    const nowIso = new Date(this.now()).toISOString();
    await this.client
      .from("guild_applications")
      .update({ status: "expired" })
      .eq("guild_id", params.guildId)
      .eq("user_id", params.userId)
      .eq("kind", "application")
      .eq("status", "pending")
      .lte("expires_at", nowIso);

    const expiresAt = new Date(this.now() + GUILD_APPLICATION_EXPIRY_MS).toISOString();
    const { data: inserted, error } = await this.client
      .from("guild_applications")
      .insert({
        guild_id: params.guildId,
        user_id: params.userId,
        kind: "application",
        invited_by: null,
        message: params.message,
        status: "pending",
        expires_at: expiresAt,
      })
      .select("*")
      .single();
    if (error || !inserted) {
      if (error?.code === "23505") {
        throw new GuildServiceError(
          409,
          "application_already_exists",
          "Bạn đã gửi đơn xin gia nhập bang hội này."
        );
      }
      throw new GuildServiceError(503, "database_unavailable", "Không thể gửi đơn xin gia nhập.", { cause: error ?? undefined });
    }

    const names = await this.fetchUsernames([params.userId]);
    await this.writeLog(params.guildId, params.userId, params.userId, "application_submitted", {
      applicationId: inserted.id,
    });

    return {
      joined: false,
      status: "pending",
      guild: details.guild,
      member: null,
      application: {
        id: String(inserted.id),
        guildId: params.guildId,
        guildName: details.guild.name,
        guildTag: details.guild.tag,
        userId: params.userId,
        username: names.get(params.userId) ?? "Unknown",
        kind: "application",
        invitedBy: null,
        invitedByUsername: null,
        message: params.message,
        status: "pending",
        expiresAt: String(inserted.expires_at),
        reviewedBy: null,
        reviewedAt: null,
        createdAt: String(inserted.created_at),
      },
    };
  }

  async reviewApplication(params: {
    actorId: string;
    guildId: string;
    applicationId: string;
    approve: boolean;
  }): Promise<ReviewApplicationResult> {
    const details = await this.getGuildDetails(params.guildId, params.actorId);
    if (!details) throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
    if (!details.myRole || !hasGuildPermission(details.myRole, "approve_application")) {
      throw new GuildServiceError(403, "forbidden", "Chức vụ của bạn không có quyền duyệt đơn.");
    }

    const { data: app, error } = await this.client
      .from("guild_applications")
      .select("*")
      .eq("id", params.applicationId)
      .eq("guild_id", params.guildId)
      .eq("kind", "application")
      .maybeSingle();
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể tải đơn xin gia nhập.", { cause: error });
    }
    if (!app) {
      throw new GuildServiceError(404, "application_not_found", "Không tìm thấy đơn xin gia nhập.");
    }
    if (app.status !== "pending") {
      throw new GuildServiceError(409, "application_not_pending", "Đơn xin gia nhập đã được xử lý.");
    }
    if (Date.parse(String(app.expires_at)) <= this.now()) {
      await this.client
        .from("guild_applications")
        .update({ status: "expired" })
        .eq("id", params.applicationId);
      throw new GuildServiceError(410, "application_expired", "Đơn xin gia nhập đã hết hạn.");
    }

    const applicantId = String(app.user_id);
    const names = await this.fetchUsernames([applicantId]);
    const nowIso = new Date(this.now()).toISOString();

    if (!params.approve) {
      const { error: updErr } = await this.client
        .from("guild_applications")
        .update({ status: "declined", reviewed_by: params.actorId, reviewed_at: nowIso })
        .eq("id", params.applicationId)
        .eq("status", "pending");
      if (updErr) {
        throw new GuildServiceError(503, "database_unavailable", "Không thể từ chối đơn.", { cause: updErr });
      }
      await this.writeLog(params.guildId, params.actorId, applicantId, "application_declined", {
        applicationId: params.applicationId,
      });
      return {
        approved: false,
        application: {
          id: String(app.id),
          guildId: params.guildId,
          guildName: details.guild.name,
          guildTag: details.guild.tag,
          userId: applicantId,
          username: names.get(applicantId) ?? "Unknown",
          kind: "application",
          invitedBy: null,
          invitedByUsername: null,
          message: typeof app.message === "string" ? app.message : "",
          status: "declined",
          expiresAt: String(app.expires_at),
          reviewedBy: params.actorId,
          reviewedAt: nowIso,
          createdAt: String(app.created_at),
        },
        guild: details.guild,
        member: null,
      };
    }

    const playerLevel = await this.getPlayerLevel(applicantId);
    const { error: joinErr } = await this.client.rpc("join_guild_atomic", {
      p_guild_id: params.guildId,
      p_user_id: applicantId,
      p_player_level: playerLevel,
      p_application_id: params.applicationId,
      p_actor_id: params.actorId,
    });
    if (joinErr) {
      throw mapPostgresGuildError(joinErr.message, "Không thể duyệt đơn gia nhập.", joinErr);
    }

    const updated = await this.getGuildDetails(params.guildId, params.actorId);
    const member = updated?.members.find((m) => m.userId === applicantId) ?? null;
    return {
      approved: true,
      application: {
        id: String(app.id),
        guildId: params.guildId,
        guildName: details.guild.name,
        guildTag: details.guild.tag,
        userId: applicantId,
        username: names.get(applicantId) ?? "Unknown",
        kind: "application",
        invitedBy: null,
        invitedByUsername: null,
        message: typeof app.message === "string" ? app.message : "",
        status: "accepted",
        expiresAt: String(app.expires_at),
        reviewedBy: params.actorId,
        reviewedAt: nowIso,
        createdAt: String(app.created_at),
      },
      guild: updated?.guild ?? details.guild,
      member,
    };
  }

  async kickMember(params: {
    actorId: string;
    guildId: string;
    targetUserId: string;
    reason: string;
  }): Promise<{ guild: GuildSummary; kickedMember: GuildMemberRecord }> {
    const details = await this.getGuildDetails(params.guildId, params.actorId);
    if (!details) throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
    if (!details.myRole) throw new GuildServiceError(403, "forbidden", "Bạn không thuộc bang hội này.");
    if (!hasGuildPermission(details.myRole, "kick")) {
      throw new GuildServiceError(403, "forbidden", "Bạn không có quyền trục xuất thành viên.");
    }
    if (params.actorId === params.targetUserId) {
      throw new GuildServiceError(400, "invalid_target", "Không thể tự trục xuất chính mình.");
    }
    const target = details.members.find((m) => m.userId === params.targetUserId);
    if (!target) {
      throw new GuildServiceError(404, "target_not_member", "Thành viên không nằm trong bang hội.");
    }
    if (!canManageTargetRole(details.myRole, target.role)) {
      throw new GuildServiceError(
        403,
        "insufficient_rank",
        "Không thể trục xuất thành viên có cấp bậc bằng hoặc cao hơn bạn."
      );
    }

    const { error } = await this.client
      .from("guild_members")
      .delete()
      .eq("guild_id", params.guildId)
      .eq("user_id", params.targetUserId);
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể trục xuất thành viên.", { cause: error });
    }
    await this.writeLog(params.guildId, params.actorId, params.targetUserId, "member_kicked", {
      targetRole: target.role,
      reason: params.reason,
    });
    const refreshed = await this.summarizeGuildRecord(details.guild);
    return { guild: refreshed, kickedMember: target };
  }

  async promoteOrDemoteMember(params: {
    actorId: string;
    guildId: string;
    targetUserId: string;
    nextRole: GuildRole;
  }): Promise<{ guild: GuildSummary; member: GuildMemberRecord; previousRole: GuildRole }> {
    const details = await this.getGuildDetails(params.guildId, params.actorId);
    if (!details) throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
    if (!details.myRole) throw new GuildServiceError(403, "forbidden", "Bạn không thuộc bang hội này.");
    if (!hasGuildPermission(details.myRole, "promote_demote")) {
      throw new GuildServiceError(403, "forbidden", "Bạn không có quyền thăng/giáng chức.");
    }
    if (params.actorId === params.targetUserId) {
      throw new GuildServiceError(400, "invalid_target", "Không thể tự đổi chức vụ của chính mình.");
    }
    if (params.nextRole === "leader") {
      throw new GuildServiceError(400, "use_transfer_leader", "Hãy dùng chức năng Chuyển Bang Chủ.");
    }
    const target = details.members.find((m) => m.userId === params.targetUserId);
    if (!target) {
      throw new GuildServiceError(404, "target_not_member", "Thành viên không nằm trong bang hội.");
    }
    if (target.role === params.nextRole) {
      throw new GuildServiceError(400, "role_unchanged", "Thành viên đã giữ chức vụ này.");
    }
    if (!canAssignTargetRole(details.myRole, target.role, params.nextRole)) {
      throw new GuildServiceError(
        403,
        "insufficient_rank",
        "Cấp bậc của bạn không đủ để thay đổi chức vụ cho thành viên này."
      );
    }

    const { error } = await this.client
      .from("guild_members")
      .update({ role: params.nextRole })
      .eq("guild_id", params.guildId)
      .eq("user_id", params.targetUserId);
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể cập nhật chức vụ.", { cause: error });
    }
    const previousRole = target.role;
    const action: GuildLogAction =
      GUILD_ROLE_RANK[params.nextRole] > GUILD_ROLE_RANK[previousRole]
        ? "member_promoted"
        : "member_demoted";
    await this.writeLog(params.guildId, params.actorId, params.targetUserId, action, {
      previousRole,
      nextRole: params.nextRole,
    });
    const updatedDetails = await this.getGuildDetails(params.guildId, params.actorId);
    const updatedMember = updatedDetails?.members.find((m) => m.userId === params.targetUserId) ?? {
      ...target,
      role: params.nextRole,
    };
    return {
      guild: updatedDetails?.guild ?? details.guild,
      member: updatedMember,
      previousRole,
    };
  }

  async transferLeadership(params: {
    actorId: string;
    guildId: string;
    targetUserId: string;
    idempotencyKey: string;
    requestHash: string;
  }): Promise<TransferLeadershipResult> {
    const { data, error } = await this.client.rpc("transfer_guild_leader_atomic", {
      p_guild_id: params.guildId,
      p_actor_id: params.actorId,
      p_target_user_id: params.targetUserId,
      p_idempotency_key: params.idempotencyKey,
      p_request_hash: params.requestHash,
    });
    if (error || !isRecord(data)) {
      throw mapPostgresGuildError(error?.message ?? "", "Không thể chuyển quyền Bang Chủ.", error ?? undefined);
    }
    return {
      guildId: String(data.guildId),
      previousLeaderId: String(data.previousLeaderId),
      newLeaderId: String(data.newLeaderId),
      updatedAt: String(data.updatedAt),
    };
  }

  async leaveGuild(params: {
    userId: string;
    guildId: string;
  }): Promise<{ result: LeaveGuildResult; memberUserIds: string[]; guildName: string; guildTag: string }> {
    const details = await this.getGuildDetails(params.guildId, params.userId);
    if (!details) throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
    const member = details.members.find((m) => m.userId === params.userId);
    if (!member) throw new GuildServiceError(403, "not_in_guild", "Bạn không thuộc bang hội này.");

    if (member.role === "leader") {
      if (details.members.length > 1) {
        throw new GuildServiceError(
          409,
          "leader_must_transfer_or_disband",
          "Bang Chủ phải chuyển quyền Bang Chủ hoặc giải tán bang hội trước khi rời bang."
        );
      }
      const disbanded = await this.disbandGuild({
        actorId: params.userId,
        guildId: params.guildId,
        idempotencyKey: randomUUID(),
        requestHash: hashRequest("leave_disband", { guildId: params.guildId }),
      });
      return {
        result: { left: true, disbanded: true, guildId: params.guildId },
        memberUserIds: disbanded.memberUserIds,
        guildName: disbanded.guildName,
        guildTag: disbanded.guildTag,
      };
    }

    const { error } = await this.client
      .from("guild_members")
      .delete()
      .eq("guild_id", params.guildId)
      .eq("user_id", params.userId);
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể rời bang hội.", { cause: error });
    }
    await this.writeLog(params.guildId, params.userId, params.userId, "member_left", {
      previousRole: member.role,
    });
    return {
      result: { left: true, disbanded: false, guildId: params.guildId },
      memberUserIds: details.members.filter((m) => m.userId !== params.userId).map((m) => m.userId),
      guildName: details.guild.name,
      guildTag: details.guild.tag,
    };
  }

  async disbandGuild(params: {
    actorId: string;
    guildId: string;
    idempotencyKey: string;
    requestHash: string;
  }): Promise<DisbandGuildResult> {
    const { data, error } = await this.client.rpc("disband_guild_atomic", {
      p_guild_id: params.guildId,
      p_actor_id: params.actorId,
      p_idempotency_key: params.idempotencyKey,
      p_request_hash: params.requestHash,
    });
    if (error || !isRecord(data)) {
      throw mapPostgresGuildError(error?.message ?? "", "Không thể giải tán bang hội.", error ?? undefined);
    }
    return {
      disbanded: true,
      guildId: String(data.guildId),
      guildName: String(data.guildName),
      guildTag: String(data.guildTag),
      memberUserIds: Array.isArray(data.memberUserIds) ? data.memberUserIds.map(String) : [],
    };
  }

  async updateSettings(params: {
    actorId: string;
    guildId: string;
    motd?: string;
    emblem?: Partial<GuildEmblem>;
    joinMode?: GuildJoinMode;
    minLevel?: number;
  }): Promise<GuildSummary> {
    const details = await this.getGuildDetails(params.guildId, params.actorId);
    if (!details) throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
    if (!details.myRole || !hasGuildPermission(details.myRole, "edit_settings")) {
      throw new GuildServiceError(403, "forbidden", "Chỉ Bang Chủ hoặc Phó Bang mới có thể sửa cài đặt.");
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date(this.now()).toISOString(),
    };
    const logDetails: Record<string, unknown> = {};
    if (params.motd !== undefined) {
      const cleanMotd = sanitizeText(params.motd, GUILD_MOTD_MAX_LEN);
      patch.motd = cleanMotd;
      logDetails.motd = cleanMotd;
    }
    if (params.emblem !== undefined) {
      const nextEmblem = sanitizeGuildEmblem({ ...details.guild.emblem, ...params.emblem });
      patch.emblem = nextEmblem;
      logDetails.emblem = nextEmblem;
    }
    if (params.joinMode !== undefined) {
      patch.join_mode = params.joinMode;
      logDetails.joinMode = params.joinMode;
    }
    if (params.minLevel !== undefined) {
      patch.min_level = params.minLevel;
      logDetails.minLevel = params.minLevel;
    }

    const { data: updated, error } = await this.client
      .from("guilds")
      .update(patch)
      .eq("id", params.guildId)
      .select("*")
      .single();
    if (error || !updated) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể cập nhật cài đặt bang hội.", { cause: error ?? undefined });
    }
    await this.writeLog(params.guildId, params.actorId, null, "settings_updated", logDetails);
    return this.summarizeGuildRecord(rowToGuildRecord(updated as Record<string, unknown>));
  }

  async addGuildContribution(params: {
    guildId: string;
    userId?: string;
    xpDelta: number;
    goldDelta: number;
    reason: string;
  }): Promise<{
    contribution: AddGuildContributionResult;
    memberUserIds: string[];
  }> {
    const { data, error } = await this.client.rpc("add_guild_contribution_atomic", {
      p_guild_id: params.guildId,
      p_user_id: params.userId ?? null,
      p_xp_delta: params.xpDelta,
      p_gold_delta: params.goldDelta,
      p_reason: params.reason,
    });
    if (error || !isRecord(data) || !isRecord(data.guild)) {
      throw mapPostgresGuildError(error?.message ?? "", "Không thể cộng đóng góp bang hội.", error ?? undefined);
    }

    const guildRecord = rowToGuildRecord(data.guild);
    const memberMap = await this.fetchMemberRows([guildRecord.id]);
    const members = memberMap.get(guildRecord.id) ?? [];
    const leader = members.find((m) => m.userId === guildRecord.leaderId);

    return {
      contribution: {
        guild: buildGuildSummary(guildRecord, members.length, leader?.username ?? null),
        previousLevel: Number(data.previousLevel ?? guildRecord.level),
        newLevel: Number(data.newLevel ?? guildRecord.level),
        leveledUp: Boolean(data.leveledUp),
        buffs: getGuildBuffs(guildRecord.level),
      },
      memberUserIds: members.map((m) => m.userId),
    };
  }

  async getGuildLogs(params: {
    actorId: string;
    guildId: string;
    limit: number;
    offset: number;
    action?: string;
  }): Promise<GuildLogRecord[]> {
    const { data: memberRow, error: memberErr } = await this.client
      .from("guild_members")
      .select("role")
      .eq("guild_id", params.guildId)
      .eq("user_id", params.actorId)
      .maybeSingle();
    if (memberErr) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể kiểm tra quyền xem nhật ký.", { cause: memberErr });
    }
    if (!memberRow) {
      const { data: guildRow, error: guildErr } = await this.client
        .from("guilds")
        .select("id")
        .eq("id", params.guildId)
        .maybeSingle();
      if (guildErr) {
        throw new GuildServiceError(503, "database_unavailable", "Không thể tải thông tin bang hội.", { cause: guildErr });
      }
      if (!guildRow) throw new GuildServiceError(404, "guild_not_found", "Không tìm thấy bang hội.");
      throw new GuildServiceError(403, "forbidden", "Chỉ thành viên bang hội mới xem được nhật ký bang.");
    }

    let query = this.client
      .from("guild_logs")
      .select("*")
      .eq("guild_id", params.guildId)
      .order("created_at", { ascending: false })
      .range(params.offset, params.offset + params.limit - 1);
    if (params.action) {
      query = query.eq("action", params.action);
    }
    const { data, error } = await query;
    if (error) {
      throw new GuildServiceError(503, "database_unavailable", "Không thể tải nhật ký bang hội.", { cause: error });
    }
    const rows = Array.isArray(data) ? data : [];
    const userIdSet = new Set<string>();
    for (const r of rows) {
      if (typeof r.actor_id === "string") userIdSet.add(r.actor_id);
      if (typeof r.target_user_id === "string") userIdSet.add(r.target_user_id);
    }
    const names = await this.fetchUsernames(Array.from(userIdSet));

    return rows.map((r) => ({
      id: String(r.id),
      guildId: String(r.guild_id),
      actorId: typeof r.actor_id === "string" ? r.actor_id : null,
      actorUsername: typeof r.actor_id === "string" ? names.get(r.actor_id) ?? null : null,
      targetUserId: typeof r.target_user_id === "string" ? r.target_user_id : null,
      targetUsername: typeof r.target_user_id === "string" ? names.get(r.target_user_id) ?? null : null,
      action: String(r.action),
      details: isRecord(r.details) ? r.details : {},
      createdAt: String(r.created_at),
    }));
  }
}

export interface GuildServiceOptions {
  store?: GuildStore;
  onNotification?: GuildNotificationListener;
  now?: () => number;
}

export class GuildService {
  readonly store: GuildStore;
  private readonly listeners = new Set<GuildNotificationListener>();
  private readonly now: () => number;

  constructor(options: GuildServiceOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.store = options.store ?? new MemoryGuildStore({ now: this.now });
    if (options.onNotification) {
      this.listeners.add(options.onNotification);
    }
  }

  onNotification(listener: GuildNotificationListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: Omit<GuildNotificationEvent, "at">): void {
    const fullEvent: GuildNotificationEvent = {
      ...event,
      at: new Date(this.now()).toISOString(),
    };
    for (const listener of this.listeners) {
      try {
        listener(fullEvent);
      } catch (err) {
        console.error("Guild notification listener error:", err);
      }
    }
  }

  async createGuild(input: CreateGuildInput): Promise<CreateGuildResult> {
    assertValidUuid(input.idempotencyKey);
    const nameCheck = validateGuildName(input.name);
    if (!nameCheck.valid) {
      throw new GuildServiceError(400, "guild_name_invalid", nameCheck.error ?? "Tên bang hội không hợp lệ.");
    }
    const tagCheck = validateGuildTag(input.tag);
    if (!tagCheck.valid) {
      throw new GuildServiceError(400, "guild_tag_invalid", tagCheck.error ?? "Tag bang hội không hợp lệ.");
    }

    const joinMode: GuildJoinMode = input.joinMode ?? "approval";
    if (!isGuildJoinMode(joinMode)) {
      throw new GuildServiceError(400, "guild_join_mode_invalid", "Chế độ gia nhập không hợp lệ.");
    }
    const minLevel = input.minLevel ?? 1;
    if (
      !Number.isInteger(minLevel) ||
      minLevel < GUILD_MIN_PLAYER_LEVEL ||
      minLevel > GUILD_MAX_PLAYER_LEVEL
    ) {
      throw new GuildServiceError(400, "guild_min_level_invalid", "Cấp yêu cầu phải từ 1 đến 100.");
    }

    const characterSlot = input.characterSlot ?? 1;
    if (!Number.isInteger(characterSlot) || characterSlot < 1 || characterSlot > 3) {
      throw new GuildServiceError(400, "guild_invalid_slot", "Ô nhân vật không hợp lệ.");
    }

    const emblem = sanitizeGuildEmblem(input.emblem ?? DEFAULT_GUILD_EMBLEM);
    const motd = sanitizeText(input.motd, GUILD_MOTD_MAX_LEN);
    const requestHash = hashRequest("create_guild", {
      characterSlot,
      name: nameCheck.normalized,
      tag: tagCheck.normalized,
      emblem,
      joinMode,
      minLevel,
      motd,
    });

    const result = await this.store.createGuild({
      userId: input.userId,
      characterSlot,
      idempotencyKey: input.idempotencyKey,
      requestHash,
      name: nameCheck.normalized,
      tag: tagCheck.normalized,
      emblem,
      joinMode,
      minLevel,
      motd,
    });

    this.emit({
      type: "guild_created",
      guildId: result.guild.id,
      guildName: result.guild.name,
      guildTag: result.guild.tag,
      actorId: input.userId,
      targetUserIds: [input.userId],
      summary: `Bang hội [${result.guild.tag}] ${result.guild.name} đã được thành lập.`,
      data: { saveVersion: result.saveRecord.version },
    });

    return result;
  }

  searchGuilds(filter: SearchGuildsFilter = {}): Promise<GuildSummary[]> {
    return this.store.searchGuilds(filter);
  }

  getGuildDetails(guildId: string, viewerUserId?: string): Promise<GuildDetails | null> {
    return this.store.getGuildDetails(guildId, viewerUserId);
  }

  getPlayerGuild(userId: string) {
    return this.store.getPlayerGuild(userId);
  }

  getPlayerInvites(userId: string): Promise<GuildApplicationRecord[]> {
    return this.store.getPlayerInvites(userId);
  }

  async invitePlayer(input: InvitePlayerInput): Promise<GuildApplicationRecord> {
    const invite = await this.store.invitePlayer({
      actorId: input.actorId,
      guildId: input.guildId,
      targetUserId: input.targetUserId,
      targetUsername: input.targetUsername,
      message: sanitizeText(input.message, GUILD_APPLICATION_MESSAGE_MAX_LEN),
    });

    this.emit({
      type: "invite_received",
      guildId: invite.guildId,
      guildName: invite.guildName,
      guildTag: invite.guildTag,
      actorId: input.actorId,
      targetUserIds: [invite.userId],
      summary: `Bạn nhận được lời mời gia nhập bang hội [${invite.guildTag ?? ""}] ${invite.guildName ?? ""}.`,
      data: { applicationId: invite.id },
    });
    return invite;
  }

  async respondToInvite(input: RespondToInviteInput): Promise<RespondToInviteResult> {
    const result = await this.store.respondToInvite({
      userId: input.userId,
      applicationId: input.applicationId,
      accept: Boolean(input.accept),
    });

    if (result.accepted && result.guild) {
      const details = await this.store.getGuildDetails(result.guild.id, input.userId);
      this.emit({
        type: "member_joined",
        guildId: result.guild.id,
        guildName: result.guild.name,
        guildTag: result.guild.tag,
        actorId: input.userId,
        targetUserIds: details?.members.map((m) => m.userId) ?? [input.userId],
        summary: `${result.member?.username ?? "Thành viên mới"} đã gia nhập bang hội.`,
        data: { userId: input.userId },
      });
    } else {
      this.emit({
        type: "invite_declined",
        guildId: result.application.guildId,
        guildName: result.application.guildName,
        guildTag: result.application.guildTag,
        actorId: input.userId,
        targetUserIds: result.application.invitedBy ? [result.application.invitedBy] : [],
        summary: `${result.application.username} đã từ chối lời mời vào bang hội.`,
        data: { applicationId: result.application.id },
      });
    }
    return result;
  }

  async applyToGuild(input: ApplyToGuildInput): Promise<ApplyToGuildResult> {
    const result = await this.store.applyToGuild({
      userId: input.userId,
      guildId: input.guildId,
      message: sanitizeText(input.message, GUILD_APPLICATION_MESSAGE_MAX_LEN),
    });

    if (result.joined) {
      const details = await this.store.getGuildDetails(result.guild.id, input.userId);
      this.emit({
        type: "member_joined",
        guildId: result.guild.id,
        guildName: result.guild.name,
        guildTag: result.guild.tag,
        actorId: input.userId,
        targetUserIds: details?.members.map((m) => m.userId) ?? [input.userId],
        summary: `${result.member?.username ?? "Thành viên mới"} đã gia nhập bang hội.`,
        data: { userId: input.userId },
      });
    } else if (result.application) {
      const details = await this.store.getGuildDetails(result.guild.id);
      const managers =
        details?.members
          .filter((m) => hasGuildPermission(m.role, "approve_application"))
          .map((m) => m.userId) ?? [result.guild.leaderId];
      this.emit({
        type: "application_received",
        guildId: result.guild.id,
        guildName: result.guild.name,
        guildTag: result.guild.tag,
        actorId: input.userId,
        targetUserIds: managers,
        summary: `${result.application.username} đã gửi đơn xin gia nhập bang hội.`,
        data: { applicationId: result.application.id },
      });
    }

    return result;
  }

  async reviewApplication(input: ReviewApplicationInput): Promise<ReviewApplicationResult> {
    const result = await this.store.reviewApplication({
      actorId: input.actorId,
      guildId: input.guildId,
      applicationId: input.applicationId,
      approve: Boolean(input.approve),
    });

    const guildName = result.guild?.name ?? result.application.guildName;
    const guildTag = result.guild?.tag ?? result.application.guildTag;

    this.emit({
      type: "application_reviewed",
      guildId: input.guildId,
      guildName,
      guildTag,
      actorId: input.actorId,
      targetUserIds: [result.application.userId],
      summary: result.approved
        ? `Đơn xin vào bang [${guildTag ?? ""}] ${guildName ?? ""} đã được chấp thuận.`
        : `Đơn xin vào bang [${guildTag ?? ""}] ${guildName ?? ""} đã bị từ chối.`,
      data: { approved: result.approved, applicationId: result.application.id },
    });

    if (result.approved && result.guild) {
      const details = await this.store.getGuildDetails(result.guild.id, input.actorId);
      this.emit({
        type: "member_joined",
        guildId: result.guild.id,
        guildName: result.guild.name,
        guildTag: result.guild.tag,
        actorId: result.application.userId,
        targetUserIds: details?.members.map((m) => m.userId) ?? [result.application.userId],
        summary: `${result.application.username} đã gia nhập bang hội.`,
        data: { userId: result.application.userId },
      });
    }

    return result;
  }

  async kickMember(input: KickMemberInput): Promise<{ guild: GuildSummary; kickedMember: GuildMemberRecord }> {
    const result = await this.store.kickMember({
      actorId: input.actorId,
      guildId: input.guildId,
      targetUserId: input.targetUserId,
      reason: sanitizeText(input.reason, 160),
    });
    const details = await this.store.getGuildDetails(input.guildId, input.actorId);
    const recipients = Array.from(
      new Set([input.targetUserId, ...(details?.members.map((m) => m.userId) ?? [])])
    );

    this.emit({
      type: "member_kicked",
      guildId: result.guild.id,
      guildName: result.guild.name,
      guildTag: result.guild.tag,
      actorId: input.actorId,
      targetUserIds: recipients,
      summary: `${result.kickedMember.username} đã bị trục xuất khỏi bang hội.`,
      data: { targetUserId: input.targetUserId },
    });
    return result;
  }

  async promoteOrDemoteMember(
    input: PromoteOrDemoteInput
  ): Promise<{ guild: GuildSummary; member: GuildMemberRecord; previousRole: GuildRole }> {
    if (!isGuildRole(input.nextRole)) {
      throw new GuildServiceError(400, "invalid_role", "Chức vụ mục tiêu không hợp lệ.");
    }
    const result = await this.store.promoteOrDemoteMember({
      actorId: input.actorId,
      guildId: input.guildId,
      targetUserId: input.targetUserId,
      nextRole: input.nextRole,
    });
    const details = await this.store.getGuildDetails(input.guildId, input.actorId);

    this.emit({
      type: "member_role_changed",
      guildId: result.guild.id,
      guildName: result.guild.name,
      guildTag: result.guild.tag,
      actorId: input.actorId,
      targetUserIds: details?.members.map((m) => m.userId) ?? [input.targetUserId],
      summary: `${result.member.username} được điều chỉnh chức vụ từ ${result.previousRole} thành ${result.member.role}.`,
      data: {
        targetUserId: input.targetUserId,
        previousRole: result.previousRole,
        nextRole: result.member.role,
      },
    });
    return result;
  }

  async transferLeadership(input: TransferLeadershipInput): Promise<TransferLeadershipResult> {
    assertValidUuid(input.idempotencyKey);
    const requestHash = hashRequest("transfer_leader", {
      guildId: input.guildId,
      targetUserId: input.targetUserId,
    });
    const result = await this.store.transferLeadership({
      actorId: input.actorId,
      guildId: input.guildId,
      targetUserId: input.targetUserId,
      idempotencyKey: input.idempotencyKey,
      requestHash,
    });
    const details = await this.store.getGuildDetails(input.guildId, input.targetUserId);

    this.emit({
      type: "leader_transferred",
      guildId: input.guildId,
      guildName: details?.guild.name,
      guildTag: details?.guild.tag,
      actorId: input.actorId,
      targetUserIds: details?.members.map((m) => m.userId) ?? [input.actorId, input.targetUserId],
      summary: "Quyền Bang Chủ đã được chuyển giao.",
      data: { previousLeaderId: result.previousLeaderId, newLeaderId: result.newLeaderId },
    });
    return result;
  }

  async leaveGuild(input: LeaveGuildInput): Promise<LeaveGuildResult> {
    const { result, memberUserIds, guildName, guildTag } = await this.store.leaveGuild({
      userId: input.userId,
      guildId: input.guildId,
    });

    if (result.disbanded) {
      this.emit({
        type: "guild_disbanded",
        guildId: input.guildId,
        guildName,
        guildTag,
        actorId: input.userId,
        targetUserIds: memberUserIds,
        summary: `Bang hội [${guildTag}] ${guildName} đã giải tán.`,
      });
    } else {
      this.emit({
        type: "member_left",
        guildId: input.guildId,
        guildName,
        guildTag,
        actorId: input.userId,
        targetUserIds: memberUserIds,
        summary: "Một thành viên đã rời khỏi bang hội.",
        data: { userId: input.userId },
      });
    }

    return result;
  }

  async disbandGuild(input: DisbandGuildInput): Promise<DisbandGuildResult> {
    assertValidUuid(input.idempotencyKey);
    const requestHash = hashRequest("disband_guild", { guildId: input.guildId });
    const result = await this.store.disbandGuild({
      actorId: input.actorId,
      guildId: input.guildId,
      idempotencyKey: input.idempotencyKey,
      requestHash,
    });

    this.emit({
      type: "guild_disbanded",
      guildId: result.guildId,
      guildName: result.guildName,
      guildTag: result.guildTag,
      actorId: input.actorId,
      targetUserIds: result.memberUserIds,
      summary: `Bang hội [${result.guildTag}] ${result.guildName} đã được giải tán.`,
    });
    return result;
  }

  async updateSettings(input: UpdateGuildSettingsInput): Promise<GuildSummary> {
    if (input.joinMode !== undefined && !isGuildJoinMode(input.joinMode)) {
      throw new GuildServiceError(400, "guild_join_mode_invalid", "Chế độ gia nhập không hợp lệ.");
    }
    if (
      input.minLevel !== undefined &&
      (!Number.isInteger(input.minLevel) ||
        input.minLevel < GUILD_MIN_PLAYER_LEVEL ||
        input.minLevel > GUILD_MAX_PLAYER_LEVEL)
    ) {
      throw new GuildServiceError(400, "guild_min_level_invalid", "Cấp yêu cầu phải từ 1 đến 100.");
    }

    const guild = await this.store.updateSettings({
      actorId: input.actorId,
      guildId: input.guildId,
      motd: input.motd,
      emblem: input.emblem,
      joinMode: input.joinMode,
      minLevel: input.minLevel,
    });
    const details = await this.store.getGuildDetails(input.guildId, input.actorId);

    this.emit({
      type: "settings_updated",
      guildId: guild.id,
      guildName: guild.name,
      guildTag: guild.tag,
      actorId: input.actorId,
      targetUserIds: details?.members.map((m) => m.userId) ?? [input.actorId],
      summary: "Thông tin cài đặt bang hội đã được cập nhật.",
    });
    return guild;
  }

  async addGuildContribution(input: AddGuildContributionInput): Promise<AddGuildContributionResult> {
    const xpDelta = input.xpDelta ?? 0;
    const goldDelta = input.goldDelta ?? 0;
    if (
      !Number.isFinite(xpDelta) ||
      !Number.isFinite(goldDelta) ||
      xpDelta < 0 ||
      goldDelta < 0 ||
      !Number.isInteger(xpDelta) ||
      !Number.isInteger(goldDelta)
    ) {
      throw new GuildServiceError(
        400,
        "guild_contribution_invalid",
        "Giá trị đóng góp XP/Vàng phải là số nguyên không âm."
      );
    }

    const { contribution, memberUserIds } = await this.store.addGuildContribution({
      guildId: input.guildId,
      userId: input.userId,
      xpDelta,
      goldDelta,
      reason: sanitizeText(input.reason, 120),
    });

    if (contribution.leveledUp) {
      this.emit({
        type: "guild_level_up",
        guildId: contribution.guild.id,
        guildName: contribution.guild.name,
        guildTag: contribution.guild.tag,
        actorId: input.userId ?? null,
        targetUserIds: memberUserIds,
        summary: `Bang hội [${contribution.guild.tag}] đã thăng lên cấp ${contribution.newLevel}!`,
        data: {
          previousLevel: contribution.previousLevel,
          newLevel: contribution.newLevel,
          buffs: contribution.buffs,
        },
      });
    }

    return contribution;
  }

  getGuildLogs(input: GetGuildLogsInput): Promise<GuildLogRecord[]> {
    const limit = Math.max(1, Math.min(100, Math.floor(input.limit ?? 30)));
    const offset = Math.max(0, Math.floor(input.offset ?? 0));
    return this.store.getGuildLogs({
      actorId: input.actorId,
      guildId: input.guildId,
      limit,
      offset,
      action: input.action,
    });
  }
}
