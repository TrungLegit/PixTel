import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  BAG_MAX_CAPACITY,
  BAG_MIN_CAPACITY,
  GUILD_CHAT_HISTORY_LIMIT,
  GUILD_CHAT_MAX_LENGTH,
  GUILD_CHAT_RATE_LIMIT_MS,
  GUILD_GOLD_MAX,
  GUILD_MISSION_BY_ID,
  GUILD_MISSION_CATALOG,
  GUILD_VAULT_DEFAULT_CAPACITY,
  GUILD_VAULT_MAX_CAPACITY,
  MAX_VAULT_STACK_QTY,
  VAULT_ROLE_DAILY_LIMITS,
  computeGuildLevelFromXp,
  getGuildMissionPeriodKey,
  getUtcPlus7PeriodKeys,
  getVaultRoleDailyLimit,
  isGuildVaultItemTradable,
  type GuildMissionDef,
  type GuildMissionKind,
  type GuildMissionPeriod,
  type GuildMissionProgressRecord,
  type GuildRankingEntry,
  type GuildRankingInput,
  type GuildRole,
  type GuildVaultAction,
  type GuildVaultItemEntry,
  type GuildVaultLogEntry,
  type VaultRoleDailyLimit,
} from "../src/data/guildVaultMissionTypes";
import { ITEMS } from "../src/data/items";
import type { ItemInstance, SaveDataV2, SaveDataV3 } from "../src/data/types";
import type { GatewayChatMessage } from "../src/net/protocol";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import type { PlayerDataRepository, PlayerSaveRecord } from "./playerDataRepository";

export class GuildVaultMissionError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string = "guild_vault_mission_error",
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "GuildVaultMissionError";
  }
}

export interface GuildVaultGuildRecord {
  guildId: string;
  name: string;
  tag: string;
  leaderId: string;
  level: number;
  xp: number;
  goldTreasury: number;
  vaultCapacity: number;
  weeklyContribution: number;
  memberCount: number;
  joinMode?: "open" | "approval" | "invite_only";
  minLevel?: number;
}

export interface GuildVaultMemberRecord {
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

export interface MemberDailyVaultQuota {
  role: GuildRole;
  limits: VaultRoleDailyLimit;
  usedItems: number;
  usedGold: number;
  remainingItems: number;
  remainingGold: number;
  withdrawResetDate: string;
}

export interface GuildVaultSnapshot {
  guildId: string;
  goldTreasury: number;
  vaultCapacity: number;
  items: GuildVaultItemEntry[];
  logs: GuildVaultLogEntry[];
  quota: MemberDailyVaultQuota;
}

export interface GuildVaultTransferResult {
  action: GuildVaultAction;
  guildId: string;
  save: SaveDataV3;
  version: number;
  updatedAt: string;
  goldTreasury: number;
  vaultCapacity: number;
  items: GuildVaultItemEntry[];
  quota: MemberDailyVaultQuota;
  log: GuildVaultLogEntry;
  replayed: boolean;
}

export interface DepositItemInput {
  guildId: string;
  userId: string;
  characterSlot?: number;
  itemUid: string;
  defId?: string;
  qty?: number;
  idempotencyKey: string;
  actorName?: string;
  nowMs?: number;
}

export interface WithdrawItemInput {
  guildId: string;
  userId: string;
  characterSlot?: number;
  itemUid: string;
  qty?: number;
  idempotencyKey: string;
  actorName?: string;
  nowMs?: number;
}

export interface DepositGoldInput {
  guildId: string;
  userId: string;
  characterSlot?: number;
  amount: number;
  idempotencyKey: string;
  actorName?: string;
  nowMs?: number;
}

export interface WithdrawGoldInput {
  guildId: string;
  userId: string;
  characterSlot?: number;
  amount: number;
  idempotencyKey: string;
  actorName?: string;
  nowMs?: number;
}

export interface GuildMissionsBoard {
  guildId: string;
  dailyKey: string;
  weeklyKey: string;
  nextDailyResetAtMs: number;
  nextWeeklyResetAtMs: number;
  daily: GuildMissionProgressRecord[];
  weekly: GuildMissionProgressRecord[];
}

export interface RecordMissionProgressInput {
  guildId: string;
  userId: string;
  kind: GuildMissionKind;
  amount: number;
  nowMs?: number;
  sourceEventId?: string;
}

export interface RecordMissionProgressResult {
  guildId: string;
  dailyKey: string;
  weeklyKey: string;
  updatedMissions: GuildMissionProgressRecord[];
  newlyCompletedIds: string[];
  deduplicated: boolean;
}

export interface ClaimMissionRewardInput {
  guildId: string;
  userId: string;
  missionDefId: string;
  periodKey?: string;
  idempotencyKey: string;
  nowMs?: number;
}

export interface ClaimMissionRewardResult {
  guildId: string;
  mission: GuildMissionProgressRecord;
  rewardGuildXp: number;
  rewardGuildGold: number;
  rewardMemberContribution: number;
  guildLevel: number;
  guildXp: number;
  guildGoldTreasury: number;
  claimedAt: string;
  claimedByUserId: string;
  replayed: boolean;
}

interface StoredIdempotencyRecord<T> {
  operation: string;
  requestHash: string;
  response: T;
  createdAtMs: number;
}

class KeyedAsyncMutex {
  private readonly queues = new Map<string, Promise<void>>();

  async runExclusive<T>(keys: readonly string[], task: () => Promise<T>): Promise<T> {
    const orderedKeys = Array.from(new Set(keys)).sort();
    return this.acquireAndRun(orderedKeys, 0, task);
  }

  private async acquireAndRun<T>(
    keys: readonly string[],
    index: number,
    task: () => Promise<T>
  ): Promise<T> {
    if (index >= keys.length) {
      return task();
    }
    const key = keys[index];
    const previous = this.queues.get(key) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(
      () => gate,
      () => gate
    );
    this.queues.set(key, chained);
    await previous;
    try {
      return await this.acquireAndRun(keys, index + 1, task);
    } finally {
      release();
      if (this.queues.get(key) === chained) {
        this.queues.delete(key);
      }
    }
  }
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function hashPayload(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function cloneItem(item: ItemInstance): ItemInstance {
  return {
    ...item,
    ...(item.bonusStats ? { bonusStats: { ...item.bonusStats } } : {}),
  };
}

function cloneVaultEntry(entry: GuildVaultItemEntry): GuildVaultItemEntry {
  return {
    ...entry,
    item: cloneItem(entry.item),
  };
}

function cloneMissionRecord(record: GuildMissionProgressRecord): GuildMissionProgressRecord {
  return { ...record };
}

function normalizeIdempotencyKey(key: unknown): string {
  if (typeof key !== "string") {
    throw new GuildVaultMissionError("Thiếu Idempotency-Key.", 400, "missing_idempotency_key");
  }
  const trimmed = key.trim();
  if (trimmed.length === 0 || trimmed.length > 128) {
    throw new GuildVaultMissionError("Idempotency-Key không hợp lệ.", 400, "invalid_idempotency_key");
  }
  return trimmed;
}

function normalizeCharacterSlot(slot: unknown): number {
  if (slot === undefined || slot === null) return 1;
  if (typeof slot !== "number" || !Number.isInteger(slot) || slot < 1 || slot > 3) {
    throw new GuildVaultMissionError("Ô nhân vật không hợp lệ.", 400, "invalid_character_slot");
  }
  return slot;
}

function collectSaveUids(save: SaveDataV2): Set<string> {
  const used = new Set<string>();
  for (const item of save.bag) used.add(item.uid);
  for (const item of save.stash ?? []) used.add(item.uid);
  for (const eq of Object.values(save.equipment)) {
    if (eq) used.add(eq.uid);
  }
  return used;
}

function allocateSaveUniqueUid(preferredUid: string, usedUids: Set<string>): string {
  if (preferredUid && preferredUid.length <= 100 && !usedUids.has(preferredUid)) {
    usedUids.add(preferredUid);
    return preferredUid;
  }
  const uid = `gv_${randomUUID().replace(/-/g, "")}`;
  usedUids.add(uid);
  return uid;
}

function computeQuota(member: GuildVaultMemberRecord, todayUtcPlus7: string): MemberDailyVaultQuota {
  const limits = getVaultRoleDailyLimit(member.role);
  const needsReset = !member.withdrawResetDate || member.withdrawResetDate < todayUtcPlus7;
  const usedItems = needsReset ? 0 : Math.max(0, member.dailyWithdrawCount);
  const usedGold = needsReset ? 0 : Math.max(0, member.dailyWithdrawGold);
  return {
    role: member.role,
    limits,
    usedItems,
    usedGold,
    remainingItems: Math.max(0, limits.maxItems - usedItems),
    remainingGold: Math.max(0, limits.maxGold - usedGold),
    withdrawResetDate: needsReset ? todayUtcPlus7 : member.withdrawResetDate,
  };
}

export interface GuildVaultAndMissionBackend {
  getGuild(guildId: string): Promise<GuildVaultGuildRecord | null>;
  listGuilds(): Promise<GuildVaultGuildRecord[]>;
  getMember(guildId: string, userId: string): Promise<GuildVaultMemberRecord | null>;
  getVaultItems(guildId: string): Promise<GuildVaultItemEntry[]>;
  getVaultLogs(guildId: string, limit?: number): Promise<GuildVaultLogEntry[]>;
  executeVaultTransfer(params: {
    action: GuildVaultAction;
    guildId: string;
    userId: string;
    characterSlot: number;
    idempotencyKey: string;
    requestHash: string;
    itemUid?: string;
    defId?: string;
    qty?: number;
    goldAmount?: number;
    actorName?: string;
    nowMs: number;
    onSuccess?: (result: GuildVaultTransferResult) => Promise<void> | void;
  }): Promise<GuildVaultTransferResult>;
  ensureGuildMissions(guildId: string, nowMs: number): Promise<GuildMissionsBoard>;
  recordGuildMissionProgress(params: {
    guildId: string;
    userId: string;
    kind: GuildMissionKind;
    amount: number;
    nowMs: number;
    sourceEventId?: string;
  }): Promise<RecordMissionProgressResult>;
  claimGuildMissionReward(params: {
    guildId: string;
    userId: string;
    missionDefId: string;
    periodKey?: string;
    idempotencyKey: string;
    requestHash: string;
    nowMs: number;
    canClaimRole?: (role: GuildRole) => boolean;
    levelForXp?: (xp: number) => number;
  }): Promise<ClaimMissionRewardResult>;
}

export interface MemoryGuildBridge {
  getGuildDetails(guildId: string): Promise<{
    guild: {
      id: string;
      name: string;
      tag: string;
      leaderId: string;
      level: number;
      xp: number;
      goldTreasury: number;
      vaultCapacity: number;
      weeklyContribution: number;
      memberCount: number;
      joinMode?: "open" | "approval" | "invite_only";
      minLevel?: number;
    };
    members: Array<{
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
    }>;
  } | null>;
  listGuilds?: () => Promise<
    Array<{
      id: string;
      name: string;
      tag: string;
      leaderId: string;
      level: number;
      xp: number;
      goldTreasury: number;
      vaultCapacity: number;
      weeklyContribution: number;
      memberCount: number;
      joinMode?: "open" | "approval" | "invite_only";
      minLevel?: number;
    }>
  >;
  syncGuildState?: (params: {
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
  }) => Promise<void> | void;
}

export interface MemoryGuildVaultMissionStoreOptions {
  playerRepo?: PlayerDataRepository;
  simulatedAsyncDelayMs?: number;
  levelForXp?: (xp: number) => number;
  guildBridge?: MemoryGuildBridge;
}

/**
 * Transactional in-memory backend implementing atomic locking, save versioning,
 * idempotency replay, UTC+7 resets, and mission rotation for tests and local server mode.
 */
export class MemoryGuildVaultMissionStore implements GuildVaultAndMissionBackend {
  private readonly mutex = new KeyedAsyncMutex();
  private readonly guilds = new Map<string, GuildVaultGuildRecord>();
  private readonly members = new Map<string, GuildVaultMemberRecord>();
  private readonly vaultItems = new Map<string, GuildVaultItemEntry[]>();
  private readonly vaultLogs = new Map<string, GuildVaultLogEntry[]>();
  private readonly missions = new Map<string, Map<string, GuildMissionProgressRecord>>();
  private readonly saves = new Map<string, PlayerSaveRecord>();
  private readonly vaultIdempotency = new Map<
    string,
    StoredIdempotencyRecord<GuildVaultTransferResult>
  >();
  private readonly missionIdempotency = new Map<
    string,
    StoredIdempotencyRecord<ClaimMissionRewardResult>
  >();
  private readonly seenMissionEventIds = new Set<string>();
  private readonly playerRepo?: PlayerDataRepository;
  private readonly simulatedAsyncDelayMs: number;
  private readonly levelForXp: (xp: number) => number;
  private readonly guildBridge?: MemoryGuildBridge;

  constructor(options: MemoryGuildVaultMissionStoreOptions = {}) {
    this.playerRepo = options.playerRepo;
    this.simulatedAsyncDelayMs = Math.max(0, options.simulatedAsyncDelayMs ?? 0);
    this.levelForXp = options.levelForXp ?? computeGuildLevelFromXp;
    this.guildBridge = options.guildBridge;
  }

  private async refreshGuildFromBridge(guildId: string): Promise<void> {
    if (!this.guildBridge) return;
    const details = await this.guildBridge.getGuildDetails(guildId);
    if (!details) {
      this.guilds.delete(guildId);
      for (const key of Array.from(this.members.keys())) {
        if (key.startsWith(`${guildId}:`)) this.members.delete(key);
      }
      return;
    }
    const g = details.guild;
    this.guilds.set(guildId, {
      guildId: g.id,
      name: g.name,
      tag: g.tag,
      leaderId: g.leaderId,
      level: g.level,
      xp: g.xp,
      goldTreasury: g.goldTreasury,
      vaultCapacity: g.vaultCapacity,
      weeklyContribution: g.weeklyContribution,
      memberCount: g.memberCount,
      joinMode: g.joinMode,
      minLevel: g.minLevel,
    });
    if (!this.vaultItems.has(guildId)) this.vaultItems.set(guildId, []);
    if (!this.vaultLogs.has(guildId)) this.vaultLogs.set(guildId, []);
    const activeKeys = new Set<string>();
    for (const m of details.members) {
      const k = this.memberKey(guildId, m.userId);
      activeKeys.add(k);
      this.members.set(k, { ...m });
    }
    for (const key of Array.from(this.members.keys())) {
      if (key.startsWith(`${guildId}:`) && !activeKeys.has(key)) {
        this.members.delete(key);
      }
    }
  }

  private async maybeDelay(): Promise<void> {
    if (this.simulatedAsyncDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.simulatedAsyncDelayMs));
    }
  }

  private memberKey(guildId: string, userId: string): string {
    return `${guildId}:${userId}`;
  }

  private saveKey(userId: string, slot: number): string {
    return `${userId}:${slot}`;
  }

  seedGuild(guild: Partial<GuildVaultGuildRecord> & { guildId: string; name: string; tag: string; leaderId: string }): GuildVaultGuildRecord {
    const record: GuildVaultGuildRecord = {
      guildId: guild.guildId,
      name: guild.name,
      tag: guild.tag,
      leaderId: guild.leaderId,
      level: clampInt(guild.level, 1, 20, 1),
      xp: Math.max(0, Math.floor(guild.xp ?? 0)),
      goldTreasury: clampInt(guild.goldTreasury, 0, GUILD_GOLD_MAX, 0),
      vaultCapacity: clampInt(
        guild.vaultCapacity,
        GUILD_VAULT_DEFAULT_CAPACITY,
        GUILD_VAULT_MAX_CAPACITY,
        GUILD_VAULT_DEFAULT_CAPACITY
      ),
      weeklyContribution: Math.max(0, Math.floor(guild.weeklyContribution ?? 0)),
      memberCount: Math.max(1, Math.floor(guild.memberCount ?? 1)),
      joinMode: guild.joinMode ?? "open",
      minLevel: clampInt(guild.minLevel, 1, 100, 1),
    };
    this.guilds.set(record.guildId, record);
    if (!this.vaultItems.has(record.guildId)) this.vaultItems.set(record.guildId, []);
    if (!this.vaultLogs.has(record.guildId)) this.vaultLogs.set(record.guildId, []);
    return { ...record };
  }

  seedMember(member: Partial<GuildVaultMemberRecord> & { guildId: string; userId: string; username: string; role: GuildRole }): GuildVaultMemberRecord {
    const today = getUtcPlus7PeriodKeys().dailyKey;
    const record: GuildVaultMemberRecord = {
      guildId: member.guildId,
      userId: member.userId,
      username: member.username,
      role: member.role,
      contributionXp: Math.max(0, Math.floor(member.contributionXp ?? 0)),
      contributionGold: Math.max(0, Math.floor(member.contributionGold ?? 0)),
      dailyWithdrawCount: Math.max(0, Math.floor(member.dailyWithdrawCount ?? 0)),
      dailyWithdrawGold: Math.max(0, Math.floor(member.dailyWithdrawGold ?? 0)),
      withdrawResetDate: member.withdrawResetDate ?? today,
      joinedAt: member.joinedAt ?? new Date().toISOString(),
    };
    this.members.set(this.memberKey(record.guildId, record.userId), record);
    const guild = this.guilds.get(record.guildId);
    if (guild) {
      const count = Array.from(this.members.values()).filter((m) => m.guildId === guild.guildId).length;
      guild.memberCount = Math.max(guild.memberCount, count);
    }
    return { ...record };
  }

  seedPlayerSave(userId: string, save: SaveDataV2, version = 1, characterSlot = 1): PlayerSaveRecord {
    const sanitized = sanitizeSaveData(save);
    if (!sanitized) {
      throw new GuildVaultMissionError("Dữ liệu save thử nghiệm không hợp lệ.", 400, "invalid_save");
    }
    const record: PlayerSaveRecord = {
      save: sanitized,
      version: Math.max(1, Math.floor(version)),
      updatedAt: new Date().toISOString(),
    };
    this.saves.set(this.saveKey(userId, characterSlot), record);
    return {
      save: sanitizeSaveData(record.save)!,
      version: record.version,
      updatedAt: record.updatedAt,
    };
  }

  seedVaultItems(guildId: string, entries: GuildVaultItemEntry[]): void {
    this.vaultItems.set(
      guildId,
      entries.map((entry) => cloneVaultEntry(entry))
    );
  }

  async getPlayerSave(userId: string, characterSlot = 1): Promise<PlayerSaveRecord | null> {
    if (this.playerRepo) {
      return this.playerRepo.getSave(userId, characterSlot);
    }
    const rec = this.saves.get(this.saveKey(userId, characterSlot));
    if (!rec) return null;
    const cloned = sanitizeSaveData(rec.save);
    return cloned ? { save: cloned, version: rec.version, updatedAt: rec.updatedAt } : null;
  }

  private async savePlayerSave(
    userId: string,
    characterSlot: number,
    nextSave: SaveDataV3,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<PlayerSaveRecord> {
    if (this.playerRepo) {
      return this.playerRepo.putSave(userId, characterSlot, nextSave, expectedVersion, idempotencyKey);
    }
    const key = this.saveKey(userId, characterSlot);
    const existing = this.saves.get(key);
    if (!existing || existing.version !== expectedVersion) {
      throw new GuildVaultMissionError("Xung đột phiên bản save.", 409, "save_conflict");
    }
    const nextRecord: PlayerSaveRecord = {
      save: sanitizeSaveData(nextSave) ?? nextSave,
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };
    this.saves.set(key, nextRecord);
    return {
      save: sanitizeSaveData(nextRecord.save)!,
      version: nextRecord.version,
      updatedAt: nextRecord.updatedAt,
    };
  }

  async getGuild(guildId: string): Promise<GuildVaultGuildRecord | null> {
    await this.refreshGuildFromBridge(guildId);
    const guild = this.guilds.get(guildId);
    return guild ? { ...guild } : null;
  }

  async listGuilds(): Promise<GuildVaultGuildRecord[]> {
    if (this.guildBridge?.listGuilds) {
      const external = await this.guildBridge.listGuilds();
      return external.map((g) => ({
        guildId: g.id,
        name: g.name,
        tag: g.tag,
        leaderId: g.leaderId,
        level: g.level,
        xp: g.xp,
        goldTreasury: g.goldTreasury,
        vaultCapacity: g.vaultCapacity,
        weeklyContribution: g.weeklyContribution,
        memberCount: g.memberCount,
        joinMode: g.joinMode,
        minLevel: g.minLevel,
      }));
    }
    return Array.from(this.guilds.values()).map((guild) => ({ ...guild }));
  }

  async getMember(guildId: string, userId: string): Promise<GuildVaultMemberRecord | null> {
    await this.refreshGuildFromBridge(guildId);
    const member = this.members.get(this.memberKey(guildId, userId));
    return member ? { ...member } : null;
  }

  async getVaultItems(guildId: string): Promise<GuildVaultItemEntry[]> {
    return (this.vaultItems.get(guildId) ?? []).map(cloneVaultEntry);
  }

  async getVaultLogs(guildId: string, limit = 50): Promise<GuildVaultLogEntry[]> {
    const safeLimit = clampInt(limit, 1, 200, 50);
    const logs = this.vaultLogs.get(guildId) ?? [];
    return logs.slice(-safeLimit).reverse().map((entry) => ({ ...entry }));
  }

  async executeVaultTransfer(params: {
    action: GuildVaultAction;
    guildId: string;
    userId: string;
    characterSlot: number;
    idempotencyKey: string;
    requestHash: string;
    itemUid?: string;
    defId?: string;
    qty?: number;
    goldAmount?: number;
    actorName?: string;
    nowMs: number;
    onSuccess?: (result: GuildVaultTransferResult) => Promise<void> | void;
  }): Promise<GuildVaultTransferResult> {
    return this.mutex.runExclusive([`guild:${params.guildId}`, `user:${params.userId}`], async () => {
      await this.maybeDelay();
      await this.refreshGuildFromBridge(params.guildId);

      const idemKey = `${params.userId}:${params.idempotencyKey}`;
      const prior = this.vaultIdempotency.get(idemKey);
      if (prior) {
        if (prior.operation !== params.action || prior.requestHash !== params.requestHash) {
          throw new GuildVaultMissionError(
            "Idempotency-Key đã được dùng cho giao dịch Kho Bang khác.",
            409,
            "idempotency_key_reused"
          );
        }
        return {
          ...prior.response,
          save: sanitizeSaveData(prior.response.save) ?? prior.response.save,
          items: prior.response.items.map(cloneVaultEntry),
          quota: { ...prior.response.quota, limits: { ...prior.response.quota.limits } },
          log: { ...prior.response.log },
          replayed: true,
        };
      }

      const guild = this.guilds.get(params.guildId);
      if (!guild) {
        throw new GuildVaultMissionError("Không tìm thấy bang hội.", 404, "guild_not_found");
      }

      const member = this.members.get(this.memberKey(params.guildId, params.userId));
      if (!member) {
        throw new GuildVaultMissionError("Bạn không phải thành viên của bang hội này.", 403, "not_guild_member");
      }

      const saveRecord = await this.getPlayerSave(params.userId, params.characterSlot);
      if (!saveRecord) {
        throw new GuildVaultMissionError("Không tìm thấy dữ liệu nhân vật trên máy chủ.", 404, "save_not_found");
      }

      const nextSave = sanitizeSaveData(saveRecord.save);
      if (!nextSave) {
        throw new GuildVaultMissionError("Dữ liệu save không hợp lệ.", 400, "invalid_save");
      }

      const today = getUtcPlus7PeriodKeys(params.nowMs).dailyKey;
      const nextMember: GuildVaultMemberRecord = { ...member };
      if (!nextMember.withdrawResetDate || nextMember.withdrawResetDate < today) {
        nextMember.dailyWithdrawCount = 0;
        nextMember.dailyWithdrawGold = 0;
        nextMember.withdrawResetDate = today;
      }

      const nextGuild: GuildVaultGuildRecord = { ...guild };
      const currentVault = (this.vaultItems.get(params.guildId) ?? []).map(cloneVaultEntry);
      const limits = getVaultRoleDailyLimit(nextMember.role);
      const vaultCapacity = clampInt(
        nextGuild.vaultCapacity,
        GUILD_VAULT_DEFAULT_CAPACITY,
        GUILD_VAULT_MAX_CAPACITY,
        GUILD_VAULT_DEFAULT_CAPACITY
      );
      const bagCapacity = clampInt(nextSave.bagCapacity, BAG_MIN_CAPACITY, BAG_MAX_CAPACITY, BAG_MIN_CAPACITY);
      const nowIso = new Date(params.nowMs).toISOString();
      const actorName = (params.actorName?.trim() || nextMember.username).slice(0, 32);

      let logEntry: GuildVaultLogEntry;

      if (params.action === "deposit_gold") {
        const amount = params.goldAmount ?? 0;
        if (!Number.isInteger(amount) || amount < 1 || amount > GUILD_GOLD_MAX) {
          throw new GuildVaultMissionError("Số Vàng gửi không hợp lệ.", 400, "invalid_gold_amount");
        }
        if (nextSave.player.gold < amount) {
          throw new GuildVaultMissionError("Không đủ Vàng trong túi đồ.", 400, "insufficient_player_gold");
        }
        if (nextGuild.goldTreasury + amount > GUILD_GOLD_MAX) {
          throw new GuildVaultMissionError("Ngân khố Bang đã đạt giới hạn tối đa.", 400, "guild_treasury_full");
        }
        nextSave.player.gold -= amount;
        nextGuild.goldTreasury += amount;
        nextGuild.weeklyContribution += amount;
        nextMember.contributionGold += amount;
        logEntry = {
          id: randomUUID(),
          guildId: nextGuild.guildId,
          actorId: nextMember.userId,
          actorName,
          action: "deposit_gold",
          goldAmount: amount,
          createdAt: nowIso,
        };
      } else if (params.action === "withdraw_gold") {
        const amount = params.goldAmount ?? 0;
        if (!Number.isInteger(amount) || amount < 1 || amount > GUILD_GOLD_MAX) {
          throw new GuildVaultMissionError("Số Vàng rút không hợp lệ.", 400, "invalid_gold_amount");
        }
        if (limits.maxGold <= 0) {
          throw new GuildVaultMissionError(
            "Chức vụ hiện tại không có quyền rút Vàng từ Kho Bang.",
            403,
            "role_withdraw_forbidden"
          );
        }
        if (nextMember.dailyWithdrawGold + amount > limits.maxGold) {
          throw new GuildVaultMissionError(
            `Vượt giới hạn rút Vàng trong ngày (${nextMember.dailyWithdrawGold}/${limits.maxGold}).`,
            403,
            "daily_gold_limit_exceeded"
          );
        }
        if (nextGuild.goldTreasury < amount) {
          throw new GuildVaultMissionError("Ngân khố Bang không đủ Vàng.", 400, "insufficient_guild_gold");
        }
        if (nextSave.player.gold + amount > GUILD_GOLD_MAX) {
          throw new GuildVaultMissionError("Số Vàng nhân vật sẽ vượt giới hạn 1 tỷ.", 400, "player_gold_limit_exceeded");
        }
        nextGuild.goldTreasury -= amount;
        nextSave.player.gold += amount;
        nextMember.dailyWithdrawGold += amount;
        logEntry = {
          id: randomUUID(),
          guildId: nextGuild.guildId,
          actorId: nextMember.userId,
          actorName,
          action: "withdraw_gold",
          goldAmount: amount,
          createdAt: nowIso,
        };
      } else if (params.action === "deposit_item") {
        const itemUid = params.itemUid?.trim() ?? "";
        if (!itemUid) {
          throw new GuildVaultMissionError("Thiếu mã vật phẩm (uid).", 400, "missing_item_uid");
        }
        const bagIdx = nextSave.bag.findIndex((entry) => entry.uid === itemUid);
        if (bagIdx < 0) {
          throw new GuildVaultMissionError("Không tìm thấy vật phẩm trong túi đồ.", 404, "bag_item_not_found");
        }
        const bagItem = nextSave.bag[bagIdx];
        if (params.defId && bagItem.defId !== params.defId) {
          throw new GuildVaultMissionError("Mã vật phẩm không khớp với túi đồ.", 400, "bag_item_mismatch");
        }
        const tradability = isGuildVaultItemTradable(bagItem);
        if (!tradability.tradable) {
          throw new GuildVaultMissionError(
            tradability.reason ?? "Vật phẩm không thể gửi vào Kho Bang.",
            400,
            "item_not_tradable"
          );
        }
        const qty = params.qty ?? bagItem.qty;
        if (!Number.isInteger(qty) || qty < 1 || qty > MAX_VAULT_STACK_QTY) {
          throw new GuildVaultMissionError("Số lượng vật phẩm không hợp lệ.", 400, "invalid_qty");
        }
        if (!tradability.isStackable && qty !== 1) {
          throw new GuildVaultMissionError("Trang bị chỉ có thể gửi 1 món mỗi lần.", 400, "invalid_equipment_qty");
        }
        if (bagItem.qty < qty) {
          throw new GuildVaultMissionError("Số lượng vật phẩm trong túi không đủ.", 400, "insufficient_item_quantity");
        }

        if (bagItem.qty === qty) {
          nextSave.bag.splice(bagIdx, 1);
        } else {
          nextSave.bag[bagIdx] = { ...bagItem, qty: bagItem.qty - qty };
        }

        const mergeTarget = tradability.isStackable
          ? currentVault.find(
              (entry) =>
                entry.item.defId === bagItem.defId && entry.item.qty + qty <= MAX_VAULT_STACK_QTY
            )
          : undefined;

        let targetVaultUid: string;
        if (mergeTarget) {
          mergeTarget.item.qty += qty;
          mergeTarget.updatedAt = nowIso;
          targetVaultUid = mergeTarget.item.uid;
        } else {
          if (currentVault.length >= vaultCapacity) {
            throw new GuildVaultMissionError(
              `Kho Bang đã đầy (${currentVault.length}/${vaultCapacity}).`,
              400,
              "vault_full"
            );
          }
          const uidExistsInVault = currentVault.some((entry) => entry.item.uid === bagItem.uid);
          targetVaultUid = uidExistsInVault ? `gv_${randomUUID().replace(/-/g, "")}` : bagItem.uid;
          currentVault.push({
            item: {
              ...cloneItem(bagItem),
              uid: targetVaultUid,
              qty,
            },
            depositedBy: nextMember.userId,
            depositedByName: actorName,
            depositedAt: nowIso,
            updatedAt: nowIso,
          });
        }

        logEntry = {
          id: randomUUID(),
          guildId: nextGuild.guildId,
          actorId: nextMember.userId,
          actorName,
          action: "deposit_item",
          itemUid: targetVaultUid,
          itemDefId: bagItem.defId,
          qty,
          createdAt: nowIso,
        };
      } else {
        // withdraw_item
        const itemUid = params.itemUid?.trim() ?? "";
        if (!itemUid) {
          throw new GuildVaultMissionError("Thiếu mã vật phẩm Kho Bang (uid).", 400, "missing_item_uid");
        }
        if (limits.maxItems <= 0) {
          throw new GuildVaultMissionError(
            "Chức vụ hiện tại không có quyền rút vật phẩm từ Kho Bang.",
            403,
            "role_withdraw_forbidden"
          );
        }
        if (nextMember.dailyWithdrawCount + 1 > limits.maxItems) {
          throw new GuildVaultMissionError(
            `Đã đạt giới hạn rút vật phẩm trong ngày (${nextMember.dailyWithdrawCount}/${limits.maxItems}).`,
            403,
            "daily_item_limit_exceeded"
          );
        }

        const vaultIdx = currentVault.findIndex((entry) => entry.item.uid === itemUid);
        if (vaultIdx < 0) {
          throw new GuildVaultMissionError("Vật phẩm không còn trong Kho Bang.", 404, "vault_item_not_found");
        }
        const vaultEntry = currentVault[vaultIdx];
        const tradability = isGuildVaultItemTradable(vaultEntry.item);
        if (!tradability.tradable) {
          throw new GuildVaultMissionError(
            tradability.reason ?? "Vật phẩm bị khóa giao dịch.",
            400,
            "item_not_tradable"
          );
        }
        const qty = params.qty ?? vaultEntry.item.qty;
        if (!Number.isInteger(qty) || qty < 1 || qty > MAX_VAULT_STACK_QTY) {
          throw new GuildVaultMissionError("Số lượng vật phẩm rút không hợp lệ.", 400, "invalid_qty");
        }
        if (!tradability.isStackable && qty !== 1) {
          throw new GuildVaultMissionError("Trang bị chỉ có thể rút từng món.", 400, "invalid_equipment_qty");
        }
        if (vaultEntry.item.qty < qty) {
          throw new GuildVaultMissionError("Số lượng trong Kho Bang không đủ.", 400, "insufficient_vault_item_quantity");
        }

        const mergeBagIdx = tradability.isStackable
          ? nextSave.bag.findIndex(
              (entry) =>
                entry.defId === vaultEntry.item.defId && entry.qty + qty <= MAX_VAULT_STACK_QTY
            )
          : -1;

        let withdrawnUid: string;
        if (mergeBagIdx >= 0) {
          nextSave.bag[mergeBagIdx] = {
            ...nextSave.bag[mergeBagIdx],
            qty: nextSave.bag[mergeBagIdx].qty + qty,
          };
          withdrawnUid = nextSave.bag[mergeBagIdx].uid;
        } else {
          if (nextSave.bag.length >= bagCapacity) {
            throw new GuildVaultMissionError(
              `Túi đồ đã đầy (${nextSave.bag.length}/${bagCapacity}), không thể rút vật phẩm.`,
              400,
              "bag_full"
            );
          }
          const usedUids = collectSaveUids(nextSave);
          withdrawnUid = allocateSaveUniqueUid(vaultEntry.item.uid, usedUids);
          nextSave.bag.push({
            ...cloneItem(vaultEntry.item),
            uid: withdrawnUid,
            qty,
          });
        }

        if (vaultEntry.item.qty === qty) {
          currentVault.splice(vaultIdx, 1);
        } else {
          vaultEntry.item.qty -= qty;
          vaultEntry.updatedAt = nowIso;
        }
        nextMember.dailyWithdrawCount += 1;

        logEntry = {
          id: randomUUID(),
          guildId: nextGuild.guildId,
          actorId: nextMember.userId,
          actorName,
          action: "withdraw_item",
          itemUid: withdrawnUid,
          itemDefId: vaultEntry.item.defId,
          qty,
          createdAt: nowIso,
        };
      }

      nextSave.savedAt = Math.max(nextSave.savedAt, Math.floor(params.nowMs));
      const finalSanitized = sanitizeSaveData(nextSave);
      if (!finalSanitized) {
        throw new GuildVaultMissionError("Save sau giao dịch không hợp lệ.", 500, "invalid_post_save");
      }

      const persistedSave = await this.savePlayerSave(
        params.userId,
        params.characterSlot,
        finalSanitized,
        saveRecord.version,
        params.idempotencyKey
      );

      // Commit guild, member, vault, and log atomically only after save persistence succeeds
      this.guilds.set(nextGuild.guildId, nextGuild);
      this.members.set(this.memberKey(nextGuild.guildId, nextMember.userId), nextMember);
      await this.guildBridge?.syncGuildState?.({
        guildId: nextGuild.guildId,
        goldTreasury: nextGuild.goldTreasury,
        vaultCapacity,
        weeklyContribution: nextGuild.weeklyContribution,
        member: {
          userId: nextMember.userId,
          contributionGold: nextMember.contributionGold,
          dailyWithdrawCount: nextMember.dailyWithdrawCount,
          dailyWithdrawGold: nextMember.dailyWithdrawGold,
          withdrawResetDate: nextMember.withdrawResetDate,
        },
      });
      this.vaultItems.set(nextGuild.guildId, currentVault);
      const logs = this.vaultLogs.get(nextGuild.guildId) ?? [];
      logs.push(logEntry);
      if (logs.length > 500) logs.splice(0, logs.length - 500);
      this.vaultLogs.set(nextGuild.guildId, logs);

      const response: GuildVaultTransferResult = {
        action: params.action,
        guildId: nextGuild.guildId,
        save: persistedSave.save as SaveDataV3,
        version: persistedSave.version,
        updatedAt: persistedSave.updatedAt,
        goldTreasury: nextGuild.goldTreasury,
        vaultCapacity,
        items: currentVault.map(cloneVaultEntry),
        quota: computeQuota(nextMember, today),
        log: { ...logEntry },
        replayed: false,
      };

      this.vaultIdempotency.set(idemKey, {
        operation: params.action,
        requestHash: params.requestHash,
        response: {
          ...response,
          save: sanitizeSaveData(response.save) ?? response.save,
          items: response.items.map(cloneVaultEntry),
          quota: { ...response.quota, limits: { ...response.quota.limits } },
          log: { ...response.log },
        },
        createdAtMs: params.nowMs,
      });

      if (params.onSuccess) {
        await params.onSuccess(response);
      }

      return response;
    });
  }

  private ensureMissionPeriodRows(guildId: string, nowMs: number): {
    dailyKey: string;
    weeklyKey: string;
    nextDailyResetAtMs: number;
    nextWeeklyResetAtMs: number;
    daily: GuildMissionProgressRecord[];
    weekly: GuildMissionProgressRecord[];
  } {
    const keys = getUtcPlus7PeriodKeys(nowMs);
    let guildMap = this.missions.get(guildId);
    if (!guildMap) {
      guildMap = new Map();
      this.missions.set(guildId, guildMap);
    }

    const daily: GuildMissionProgressRecord[] = [];
    const weekly: GuildMissionProgressRecord[] = [];

    for (const def of GUILD_MISSION_CATALOG) {
      const periodKey = def.period === "daily" ? keys.dailyKey : keys.weeklyKey;
      const mapKey = `${def.period}:${periodKey}:${def.id}`;
      let record = guildMap.get(mapKey);
      if (!record) {
        record = {
          missionDefId: def.id,
          period: def.period,
          periodKey,
          kind: def.kind,
          title: def.title,
          description: def.description,
          progress: 0,
          target: def.target,
          rewardGuildXp: def.rewardGuildXp,
          rewardGuildGold: def.rewardGuildGold,
          rewardMemberContribution: def.rewardMemberContribution,
          completed: false,
          completedAt: null,
          claimed: false,
          claimedAt: null,
          claimedByUserId: null,
        };
        guildMap.set(mapKey, record);
      }
      if (def.period === "daily") daily.push(cloneMissionRecord(record));
      else weekly.push(cloneMissionRecord(record));
    }

    return {
      dailyKey: keys.dailyKey,
      weeklyKey: keys.weeklyKey,
      nextDailyResetAtMs: keys.nextDailyResetAtMs,
      nextWeeklyResetAtMs: keys.nextWeeklyResetAtMs,
      daily,
      weekly,
    };
  }

  async ensureGuildMissions(guildId: string, nowMs: number): Promise<GuildMissionsBoard> {
    return this.mutex.runExclusive([`missions:${guildId}`], async () => {
      await this.refreshGuildFromBridge(guildId);
      if (!this.guilds.has(guildId)) {
        throw new GuildVaultMissionError("Không tìm thấy bang hội.", 404, "guild_not_found");
      }
      const synced = this.ensureMissionPeriodRows(guildId, nowMs);
      return {
        guildId,
        ...synced,
      };
    });
  }

  async recordGuildMissionProgress(params: {
    guildId: string;
    userId: string;
    kind: GuildMissionKind;
    amount: number;
    nowMs: number;
    sourceEventId?: string;
  }): Promise<RecordMissionProgressResult> {
    return this.mutex.runExclusive([`missions:${params.guildId}`], async () => {
      await this.refreshGuildFromBridge(params.guildId);
      const guild = this.guilds.get(params.guildId);
      if (!guild) {
        throw new GuildVaultMissionError("Không tìm thấy bang hội.", 404, "guild_not_found");
      }
      const member = this.members.get(this.memberKey(params.guildId, params.userId));
      if (!member) {
        throw new GuildVaultMissionError("Người chơi không thuộc bang hội này.", 403, "not_guild_member");
      }
      if (!Number.isInteger(params.amount) || params.amount < 1 || params.amount > 1_000_000) {
        throw new GuildVaultMissionError("Giá trị tiến độ nhiệm vụ không hợp lệ.", 400, "invalid_progress_amount");
      }

      if (params.sourceEventId) {
        const eventKey = `${params.guildId}:${params.sourceEventId}`;
        if (this.seenMissionEventIds.has(eventKey)) {
          const synced = this.ensureMissionPeriodRows(params.guildId, params.nowMs);
          return {
            guildId: params.guildId,
            dailyKey: synced.dailyKey,
            weeklyKey: synced.weeklyKey,
            updatedMissions: [],
            newlyCompletedIds: [],
            deduplicated: true,
          };
        }
        this.seenMissionEventIds.add(eventKey);
      }

      const synced = this.ensureMissionPeriodRows(params.guildId, params.nowMs);
      const guildMap = this.missions.get(params.guildId)!;
      const nowIso = new Date(params.nowMs).toISOString();
      const updatedMissions: GuildMissionProgressRecord[] = [];
      const newlyCompletedIds: string[] = [];

      for (const def of GUILD_MISSION_CATALOG) {
        if (def.kind !== params.kind) continue;
        const periodKey = def.period === "daily" ? synced.dailyKey : synced.weeklyKey;
        const mapKey = `${def.period}:${periodKey}:${def.id}`;
        const record = guildMap.get(mapKey);
        if (!record) continue;
        if (record.progress < record.target) {
          record.progress = Math.min(record.target, record.progress + params.amount);
          if (record.progress >= record.target) {
            record.completed = true;
            if (!record.completedAt) {
              record.completedAt = nowIso;
              newlyCompletedIds.push(def.id);
            }
          }
          updatedMissions.push(cloneMissionRecord(record));
        }
      }

      return {
        guildId: params.guildId,
        dailyKey: synced.dailyKey,
        weeklyKey: synced.weeklyKey,
        updatedMissions,
        newlyCompletedIds,
        deduplicated: false,
      };
    });
  }

  async claimGuildMissionReward(params: {
    guildId: string;
    userId: string;
    missionDefId: string;
    periodKey?: string;
    idempotencyKey: string;
    requestHash: string;
    nowMs: number;
    canClaimRole?: (role: GuildRole) => boolean;
    levelForXp?: (xp: number) => number;
  }): Promise<ClaimMissionRewardResult> {
    return this.mutex.runExclusive(
      [`guild:${params.guildId}`, `missions:${params.guildId}`, `user:${params.userId}`],
      async () => {
        await this.maybeDelay();
        await this.refreshGuildFromBridge(params.guildId);

        const idemKey = `${params.userId}:${params.idempotencyKey}`;
        const prior = this.missionIdempotency.get(idemKey);
        if (prior) {
          if (prior.operation !== "claim_mission" || prior.requestHash !== params.requestHash) {
            throw new GuildVaultMissionError(
              "Idempotency-Key đã được dùng cho yêu cầu nhận thưởng khác.",
              409,
              "idempotency_key_reused"
            );
          }
          return {
            ...prior.response,
            mission: cloneMissionRecord(prior.response.mission),
            replayed: true,
          };
        }

        const guild = this.guilds.get(params.guildId);
        if (!guild) {
          throw new GuildVaultMissionError("Không tìm thấy bang hội.", 404, "guild_not_found");
        }
        const member = this.members.get(this.memberKey(params.guildId, params.userId));
        if (!member) {
          throw new GuildVaultMissionError("Bạn không phải thành viên của bang hội này.", 403, "not_guild_member");
        }
        if (params.canClaimRole && !params.canClaimRole(member.role)) {
          throw new GuildVaultMissionError("Chức vụ hiện tại không có quyền nhận thưởng nhiệm vụ.", 403, "role_claim_forbidden");
        }

        const missionDef = GUILD_MISSION_BY_ID[params.missionDefId];
        if (!missionDef) {
          throw new GuildVaultMissionError("Không tìm thấy định nghĩa nhiệm vụ bang hội.", 404, "mission_def_not_found");
        }

        const synced = this.ensureMissionPeriodRows(params.guildId, params.nowMs);
        const currentPeriodKey =
          missionDef.period === "daily" ? synced.dailyKey : synced.weeklyKey;
        const targetPeriodKey = params.periodKey ?? currentPeriodKey;
        if (targetPeriodKey !== currentPeriodKey) {
          throw new GuildVaultMissionError(
            "Nhiệm vụ chu kỳ cũ đã hết hạn và được xoay vòng sang chu kỳ mới.",
            400,
            "mission_period_expired"
          );
        }

        const guildMap = this.missions.get(params.guildId)!;
        const mapKey = `${missionDef.period}:${currentPeriodKey}:${missionDef.id}`;
        const record = guildMap.get(mapKey);
        if (!record) {
          throw new GuildVaultMissionError("Không tìm thấy tiến độ nhiệm vụ.", 404, "mission_not_found");
        }
        if (!record.completed || record.progress < record.target) {
          throw new GuildVaultMissionError("Nhiệm vụ chưa hoàn thành mục tiêu.", 400, "mission_not_completed");
        }
        if (record.claimed) {
          throw new GuildVaultMissionError("Phần thưởng nhiệm vụ này đã được nhận.", 409, "mission_already_claimed");
        }

        const nowIso = new Date(params.nowMs).toISOString();
        record.claimed = true;
        record.claimedAt = nowIso;
        record.claimedByUserId = params.userId;

        guild.xp += record.rewardGuildXp;
        guild.level = Math.max(
          guild.level,
          (params.levelForXp ?? this.levelForXp)(guild.xp)
        );
        guild.goldTreasury = Math.min(GUILD_GOLD_MAX, guild.goldTreasury + record.rewardGuildGold);
        guild.weeklyContribution += record.rewardMemberContribution;
        member.contributionXp += record.rewardMemberContribution;
        await this.guildBridge?.syncGuildState?.({
          guildId: guild.guildId,
          level: guild.level,
          xp: guild.xp,
          goldTreasury: guild.goldTreasury,
          weeklyContribution: guild.weeklyContribution,
          member: {
            userId: member.userId,
            contributionXp: member.contributionXp,
          },
        });

        const result: ClaimMissionRewardResult = {
          guildId: guild.guildId,
          mission: cloneMissionRecord(record),
          rewardGuildXp: record.rewardGuildXp,
          rewardGuildGold: record.rewardGuildGold,
          rewardMemberContribution: record.rewardMemberContribution,
          guildLevel: guild.level,
          guildXp: guild.xp,
          guildGoldTreasury: guild.goldTreasury,
          claimedAt: nowIso,
          claimedByUserId: params.userId,
          replayed: false,
        };

        this.missionIdempotency.set(idemKey, {
          operation: "claim_mission",
          requestHash: params.requestHash,
          response: { ...result, mission: cloneMissionRecord(result.mission) },
          createdAtMs: params.nowMs,
        });

        return result;
      }
    );
  }
}

/**
 * Supabase adapter backed by `public.guild_vault_transfer_atomic`,
 * `public.claim_guild_mission_atomic`, and `public.guild_missions` / `guild_vault_*` tables.
 */
export class SupabaseGuildVaultMissionStore implements GuildVaultAndMissionBackend {
  constructor(private readonly client: SupabaseClient) {}

  private mapRpcError(error: { message?: string }, fallbackMsg: string): GuildVaultMissionError {
    const msg = error.message ?? "";
    if (msg.includes("idempotency_key_reused")) {
      return new GuildVaultMissionError("Idempotency-Key đã được dùng cho yêu cầu khác.", 409, "idempotency_key_reused");
    }
    if (msg.includes("guild_not_found") || msg.includes("vault_item_not_found") || msg.includes("mission_not_found")) {
      return new GuildVaultMissionError(fallbackMsg, 404, msg);
    }
    if (msg.includes("not_guild_member") || msg.includes("daily_item_limit_exceeded") || msg.includes("daily_gold_limit_exceeded")) {
      return new GuildVaultMissionError(msg, 403, msg);
    }
    if (msg.includes("mission_already_claimed")) {
      return new GuildVaultMissionError("Phần thưởng nhiệm vụ đã được nhận.", 409, "mission_already_claimed");
    }
    if (msg.includes("save_too_large")) {
      return new GuildVaultMissionError("Dữ liệu save vượt quá giới hạn 64 KB.", 413, "save_too_large");
    }
    if (
      msg.includes("item_not_tradable") ||
      msg.includes("vault_full") ||
      msg.includes("bag_full") ||
      msg.includes("insufficient_") ||
      msg.includes("mission_not_completed") ||
      msg.includes("vault_invalid_")
    ) {
      return new GuildVaultMissionError(msg, 400, msg);
    }
    return new GuildVaultMissionError(fallbackMsg, 503, "supabase_error", { cause: error });
  }

  async getGuild(guildId: string): Promise<GuildVaultGuildRecord | null> {
    const { data, error } = await this.client
      .from("guilds")
      .select("id, name, tag, leader_id, level, xp, gold_treasury, vault_capacity, weekly_contribution, join_mode, min_level")
      .eq("id", guildId)
      .maybeSingle();
    if (error) throw new GuildVaultMissionError("Không thể tải dữ liệu bang hội.", 503, "supabase_error", { cause: error });
    if (!data) return null;
    const { count } = await this.client
      .from("guild_members")
      .select("user_id", { count: "exact", head: true })
      .eq("guild_id", guildId);
    return {
      guildId: String(data.id),
      name: String(data.name),
      tag: String(data.tag),
      leaderId: String(data.leader_id),
      level: Number(data.level ?? 1),
      xp: Number(data.xp ?? 0),
      goldTreasury: Number(data.gold_treasury ?? 0),
      vaultCapacity: Number(data.vault_capacity ?? GUILD_VAULT_DEFAULT_CAPACITY),
      weeklyContribution: Number(data.weekly_contribution ?? 0),
      memberCount: count ?? 1,
      joinMode: data.join_mode,
      minLevel: Number(data.min_level ?? 1),
    };
  }

  async listGuilds(): Promise<GuildVaultGuildRecord[]> {
    const { data, error } = await this.client
      .from("guilds")
      .select("id, name, tag, leader_id, level, xp, gold_treasury, vault_capacity, weekly_contribution, join_mode, min_level");
    if (error) throw new GuildVaultMissionError("Không thể tải danh sách bang hội.", 503, "supabase_error", { cause: error });
    const rows = Array.isArray(data) ? data : [];
    const { data: members } = await this.client.from("guild_members").select("guild_id");
    const counts = new Map<string, number>();
    for (const m of members ?? []) {
      const gid = String(m.guild_id);
      counts.set(gid, (counts.get(gid) ?? 0) + 1);
    }
    return rows.map((row) => ({
      guildId: String(row.id),
      name: String(row.name),
      tag: String(row.tag),
      leaderId: String(row.leader_id),
      level: Number(row.level ?? 1),
      xp: Number(row.xp ?? 0),
      goldTreasury: Number(row.gold_treasury ?? 0),
      vaultCapacity: Number(row.vault_capacity ?? GUILD_VAULT_DEFAULT_CAPACITY),
      weeklyContribution: Number(row.weekly_contribution ?? 0),
      memberCount: counts.get(String(row.id)) ?? 0,
      joinMode: row.join_mode,
      minLevel: Number(row.min_level ?? 1),
    }));
  }

  async getMember(guildId: string, userId: string): Promise<GuildVaultMemberRecord | null> {
    const { data, error } = await this.client
      .from("guild_members")
      .select("guild_id, user_id, role, contribution_xp, contribution_gold, daily_withdraw_count, daily_withdraw_gold, withdraw_reset_date, joined_at")
      .eq("guild_id", guildId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new GuildVaultMissionError("Không thể tải thành viên bang.", 503, "supabase_error", { cause: error });
    if (!data) return null;
    const { data: profile } = await this.client.from("profiles").select("username").eq("id", userId).maybeSingle();
    return {
      guildId: String(data.guild_id),
      userId: String(data.user_id),
      username: typeof profile?.username === "string" ? profile.username : "",
      role: data.role as GuildRole,
      contributionXp: Number(data.contribution_xp ?? 0),
      contributionGold: Number(data.contribution_gold ?? 0),
      dailyWithdrawCount: Number(data.daily_withdraw_count ?? 0),
      dailyWithdrawGold: Number(data.daily_withdraw_gold ?? 0),
      withdrawResetDate: String(data.withdraw_reset_date ?? getUtcPlus7PeriodKeys().dailyKey),
      joinedAt: String(data.joined_at ?? new Date().toISOString()),
    };
  }

  async getVaultItems(guildId: string): Promise<GuildVaultItemEntry[]> {
    const { data, error } = await this.client
      .from("guild_vault_items")
      .select("item_uid, item_json, deposited_by, deposited_at, updated_at")
      .eq("guild_id", guildId)
      .order("deposited_at", { ascending: true });
    if (error) throw new GuildVaultMissionError("Không thể tải Kho Bang.", 503, "supabase_error", { cause: error });
    return (data ?? []).map((row) => ({
      item: row.item_json as ItemInstance,
      depositedBy: String(row.deposited_by ?? ""),
      depositedAt: String(row.deposited_at),
      updatedAt: String(row.updated_at),
    }));
  }

  async getVaultLogs(guildId: string, limit = 50): Promise<GuildVaultLogEntry[]> {
    const safeLimit = clampInt(limit, 1, 200, 50);
    const { data, error } = await this.client
      .from("guild_vault_logs")
      .select("id, guild_id, actor_id, actor_name, action, item_uid, item_def_id, qty, gold_amount, created_at")
      .eq("guild_id", guildId)
      .order("created_at", { ascending: false })
      .limit(safeLimit);
    if (error) throw new GuildVaultMissionError("Không thể tải nhật ký Kho Bang.", 503, "supabase_error", { cause: error });
    return (data ?? []).map((row) => ({
      id: String(row.id),
      guildId: String(row.guild_id),
      actorId: String(row.actor_id ?? ""),
      actorName: String(row.actor_name ?? ""),
      action: row.action as GuildVaultAction,
      ...(row.item_uid ? { itemUid: String(row.item_uid) } : {}),
      ...(row.item_def_id ? { itemDefId: String(row.item_def_id) } : {}),
      ...(typeof row.qty === "number" ? { qty: row.qty } : {}),
      ...(typeof row.gold_amount === "number" ? { goldAmount: row.gold_amount } : {}),
      createdAt: String(row.created_at),
    }));
  }

  async executeVaultTransfer(params: {
    action: GuildVaultAction;
    guildId: string;
    userId: string;
    characterSlot: number;
    idempotencyKey: string;
    requestHash: string;
    itemUid?: string;
    defId?: string;
    qty?: number;
    goldAmount?: number;
    actorName?: string;
    nowMs: number;
    onSuccess?: (result: GuildVaultTransferResult) => Promise<void> | void;
  }): Promise<GuildVaultTransferResult> {
    let isStackable = false;
    let isTradable = true;
    let resolvedDefId = params.defId ?? null;
    let resolvedQty = params.qty;

    if (params.action === "deposit_item" && params.itemUid) {
      if (!resolvedDefId || resolvedQty === undefined) {
        const { data: saveRow, error: saveError } = await this.client
          .from("player_saves")
          .select("save_json")
          .eq("user_id", params.userId)
          .eq("character_slot", params.characterSlot)
          .maybeSingle();
        if (saveError) {
          throw new GuildVaultMissionError("Không thể kiểm tra vật phẩm trong túi đồ.", 503, "supabase_error", { cause: saveError });
        }
        const saveJson = saveRow?.save_json as { bag?: unknown } | undefined;
        const bag = Array.isArray(saveJson?.bag) ? saveJson.bag : [];
        const bagItem = bag.find(
          (entry): entry is Record<string, unknown> =>
            typeof entry === "object" && entry !== null && (entry as Record<string, unknown>).uid === params.itemUid
        );
        if (bagItem && typeof bagItem.defId === "string") {
          if (resolvedDefId && bagItem.defId !== resolvedDefId) {
            throw new GuildVaultMissionError("Mã vật phẩm không khớp với túi đồ.", 400, "bag_item_mismatch");
          }
          resolvedDefId = bagItem.defId;
          if (resolvedQty === undefined) {
            resolvedQty = typeof bagItem.qty === "number" && Number.isFinite(bagItem.qty)
              ? Math.max(1, Math.floor(bagItem.qty))
              : 1;
          }
        }
      }
      if (resolvedDefId) {
        const check = isGuildVaultItemTradable(resolvedDefId);
        isStackable = check.isStackable;
        isTradable = check.tradable;
      }
      if (!isTradable) {
        throw new GuildVaultMissionError("Vật phẩm bị khóa giao dịch, không thể chuyển qua Kho Bang.", 400, "item_not_tradable");
      }
    } else if (params.action === "withdraw_item" && params.itemUid) {
      if (!resolvedDefId || resolvedQty === undefined) {
        const items = await this.getVaultItems(params.guildId);
        const match = items.find((i) => i.item.uid === params.itemUid);
        if (match) {
          resolvedDefId = resolvedDefId ?? match.item.defId;
          resolvedQty = resolvedQty ?? match.item.qty;
        }
      }
      if (resolvedDefId) {
        const check = isGuildVaultItemTradable(resolvedDefId);
        isStackable = check.isStackable;
        isTradable = check.tradable;
      }
      if (!isTradable) {
        throw new GuildVaultMissionError("Vật phẩm bị khóa giao dịch, không thể chuyển qua Kho Bang.", 400, "item_not_tradable");
      }
    }

    const { data, error } = await this.client.rpc("guild_vault_transfer_atomic", {
      p_guild_id: params.guildId,
      p_user_id: params.userId,
      p_character_slot: params.characterSlot,
      p_action: params.action,
      p_idempotency_key: params.idempotencyKey,
      p_request_hash: params.requestHash,
      p_item_uid: params.itemUid ?? null,
      p_item_def_id: resolvedDefId,
      p_qty: resolvedQty ?? 1,
      p_is_stackable: isStackable,
      p_is_tradable: isTradable,
      p_gold_amount: params.goldAmount ?? 0,
      p_actor_name: params.actorName ?? "",
    });
    if (error) {
      throw this.mapRpcError(error, "Không thể thực hiện giao dịch Kho Bang.");
    }

    const rpcData = data as Record<string, unknown>;
    const replayed = Boolean(rpcData.replayed);
    const save = sanitizeSaveData(rpcData.save_json);
    if (!save) {
      throw new GuildVaultMissionError("Save sau giao dịch từ cơ sở dữ liệu không hợp lệ.", 502, "invalid_db_save");
    }
    const logId = String(rpcData.logId ?? randomUUID());
    const [guild, member, items, logs] = await Promise.all([
      this.getGuild(params.guildId),
      this.getMember(params.guildId, params.userId),
      this.getVaultItems(params.guildId),
      this.getVaultLogs(params.guildId, 10),
    ]);
    const matchedLog = logs.find((entry) => entry.id === logId);
    const isItemAction = params.action === "deposit_item" || params.action === "withdraw_item";
    const fallbackLog: GuildVaultLogEntry = {
      id: logId,
      guildId: params.guildId,
      actorId: params.userId,
      actorName: params.actorName ?? member?.username ?? "",
      action: params.action,
      ...(isItemAction && (rpcData.itemUid || params.itemUid)
        ? { itemUid: String(rpcData.itemUid ?? params.itemUid) }
        : {}),
      ...(isItemAction && (rpcData.itemDefId || resolvedDefId)
        ? { itemDefId: String(rpcData.itemDefId ?? resolvedDefId) }
        : {}),
      ...(isItemAction ? { qty: Number(rpcData.qty ?? resolvedQty ?? 1) } : {}),
      ...(!isItemAction && (rpcData.goldAmount ?? params.goldAmount)
        ? { goldAmount: Number(rpcData.goldAmount ?? params.goldAmount) }
        : {}),
      createdAt: String(rpcData.updatedAt ?? new Date(params.nowMs).toISOString()),
    };
    const today = getUtcPlus7PeriodKeys(params.nowMs).dailyKey;
    const quota = member
      ? computeQuota(member, today)
      : {
          role: "member" as GuildRole,
          limits: VAULT_ROLE_DAILY_LIMITS.member,
          usedItems: 0,
          usedGold: 0,
          remainingItems: 0,
          remainingGold: 0,
          withdrawResetDate: today,
        };
    const result: GuildVaultTransferResult = {
      action: params.action,
      guildId: params.guildId,
      save,
      version: Number(rpcData.version ?? 1),
      updatedAt: String(rpcData.updatedAt ?? new Date(params.nowMs).toISOString()),
      goldTreasury: Number(rpcData.goldTreasury ?? guild?.goldTreasury ?? 0),
      vaultCapacity: guild?.vaultCapacity ?? GUILD_VAULT_DEFAULT_CAPACITY,
      items,
      quota,
      log: matchedLog ?? fallbackLog,
      replayed,
    };

    if (params.onSuccess) {
      await params.onSuccess(result);
    }
    return result;
  }

  async ensureGuildMissions(guildId: string, nowMs: number): Promise<GuildMissionsBoard> {
    const keys = getUtcPlus7PeriodKeys(nowMs);
    const seedRows = GUILD_MISSION_CATALOG.map((def) => ({
      guild_id: guildId,
      period_type: def.period,
      period_key: def.period === "daily" ? keys.dailyKey : keys.weeklyKey,
      mission_def_id: def.id,
      mission_kind: def.kind,
      progress: 0,
      target: def.target,
      reward_guild_xp: def.rewardGuildXp,
      reward_guild_gold: def.rewardGuildGold,
    }));

    const { error: upsertErr } = await this.client
      .from("guild_missions")
      .upsert(seedRows, { onConflict: "guild_id,period_type,period_key,mission_def_id", ignoreDuplicates: true });
    if (upsertErr) {
      throw new GuildVaultMissionError("Không thể khởi tạo nhiệm vụ bang hội.", 503, "supabase_error", { cause: upsertErr });
    }

    const { data, error } = await this.client
      .from("guild_missions")
      .select("*")
      .eq("guild_id", guildId)
      .in("period_key", [keys.dailyKey, keys.weeklyKey]);
    if (error) {
      throw new GuildVaultMissionError("Không thể tải nhiệm vụ bang hội.", 503, "supabase_error", { cause: error });
    }

    const daily: GuildMissionProgressRecord[] = [];
    const weekly: GuildMissionProgressRecord[] = [];
    for (const row of data ?? []) {
      const def = GUILD_MISSION_BY_ID[String(row.mission_def_id)];
      if (!def) continue;
      const expectedKey = def.period === "daily" ? keys.dailyKey : keys.weeklyKey;
      if (row.period_type !== def.period || row.period_key !== expectedKey) continue;
      const progress = Number(row.progress ?? 0);
      const target = Number(row.target ?? def.target);
      const record: GuildMissionProgressRecord = {
        missionDefId: def.id,
        period: def.period,
        periodKey: expectedKey,
        kind: def.kind,
        title: def.title,
        description: def.description,
        progress,
        target,
        rewardGuildXp: def.rewardGuildXp,
        rewardGuildGold: def.rewardGuildGold,
        rewardMemberContribution: def.rewardMemberContribution,
        completed: progress >= target,
        completedAt: row.completed_at ? String(row.completed_at) : null,
        claimed: Boolean(row.claimed_at),
        claimedAt: row.claimed_at ? String(row.claimed_at) : null,
        claimedByUserId: row.claimed_by ? String(row.claimed_by) : null,
      };
      if (def.period === "daily") daily.push(record);
      else weekly.push(record);
    }

    return {
      guildId,
      dailyKey: keys.dailyKey,
      weeklyKey: keys.weeklyKey,
      nextDailyResetAtMs: keys.nextDailyResetAtMs,
      nextWeeklyResetAtMs: keys.nextWeeklyResetAtMs,
      daily,
      weekly,
    };
  }

  async recordGuildMissionProgress(params: {
    guildId: string;
    userId: string;
    kind: GuildMissionKind;
    amount: number;
    nowMs: number;
  }): Promise<RecordMissionProgressResult> {
    const member = await this.getMember(params.guildId, params.userId);
    if (!member) {
      throw new GuildVaultMissionError("Người chơi không thuộc bang hội.", 403, "not_guild_member");
    }
    const board = await this.ensureGuildMissions(params.guildId, params.nowMs);
    const updatedMissions: GuildMissionProgressRecord[] = [];
    const newlyCompletedIds: string[] = [];
    const nowIso = new Date(params.nowMs).toISOString();

    for (const mission of [...board.daily, ...board.weekly]) {
      if (mission.kind !== params.kind || mission.progress >= mission.target) continue;
      const nextProgress = Math.min(mission.target, mission.progress + params.amount);
      const nowCompleted = nextProgress >= mission.target;
      const completedAt = mission.completedAt ?? (nowCompleted ? nowIso : null);
      const { error } = await this.client
        .from("guild_missions")
        .update({
          progress: nextProgress,
          completed_at: completedAt,
          updated_at: nowIso,
        })
        .eq("guild_id", params.guildId)
        .eq("period_type", mission.period)
        .eq("period_key", mission.periodKey)
        .eq("mission_def_id", mission.missionDefId);
      if (error) {
        throw new GuildVaultMissionError("Không thể cập nhật tiến độ nhiệm vụ.", 503, "supabase_error", { cause: error });
      }
      if (nowCompleted && !mission.completedAt) newlyCompletedIds.push(mission.missionDefId);
      updatedMissions.push({
        ...mission,
        progress: nextProgress,
        completed: nowCompleted,
        completedAt,
      });
    }

    return {
      guildId: params.guildId,
      dailyKey: board.dailyKey,
      weeklyKey: board.weeklyKey,
      updatedMissions,
      newlyCompletedIds,
      deduplicated: false,
    };
  }

  async claimGuildMissionReward(params: {
    guildId: string;
    userId: string;
    missionDefId: string;
    periodKey?: string;
    idempotencyKey: string;
    requestHash: string;
    nowMs: number;
    canClaimRole?: (role: GuildRole) => boolean;
    levelForXp?: (xp: number) => number;
  }): Promise<ClaimMissionRewardResult> {
    const def = GUILD_MISSION_BY_ID[params.missionDefId];
    if (!def) {
      throw new GuildVaultMissionError("Không tìm thấy nhiệm vụ.", 404, "mission_def_not_found");
    }
    const member = await this.getMember(params.guildId, params.userId);
    if (!member) {
      throw new GuildVaultMissionError("Không phải thành viên bang hội.", 403, "not_guild_member");
    }
    if (params.canClaimRole && !params.canClaimRole(member.role)) {
      throw new GuildVaultMissionError("Không đủ quyền nhận thưởng nhiệm vụ.", 403, "role_claim_forbidden");
    }

    const currentKey = getGuildMissionPeriodKey(def.period, params.nowMs);
    const periodKey = params.periodKey ?? currentKey;
    if (periodKey !== currentKey) {
      throw new GuildVaultMissionError("Nhiệm vụ chu kỳ cũ đã hết hạn.", 400, "mission_period_expired");
    }

    const { data, error } = await this.client.rpc("claim_guild_mission_atomic", {
      p_guild_id: params.guildId,
      p_user_id: params.userId,
      p_period_type: def.period,
      p_period_key: periodKey,
      p_mission_def_id: def.id,
      p_idempotency_key: params.idempotencyKey,
      p_request_hash: params.requestHash,
      p_reward_member_contribution: def.rewardMemberContribution,
    });
    if (error) {
      throw this.mapRpcError(error, "Không thể nhận thưởng nhiệm vụ.");
    }

    const payload = data as Record<string, unknown>;
    const guildXp = Number(payload.guildXp ?? 0);
    const levelForXp = params.levelForXp ?? computeGuildLevelFromXp;
    const guildLevel = levelForXp(guildXp);
    const board = await this.ensureGuildMissions(params.guildId, params.nowMs);
    const mission = [...board.daily, ...board.weekly].find((m) => m.missionDefId === def.id);
    if (!mission) {
      throw new GuildVaultMissionError("Không tìm thấy nhiệm vụ sau khi nhận thưởng.", 502, "mission_missing");
    }
    return {
      guildId: params.guildId,
      mission,
      rewardGuildXp: def.rewardGuildXp,
      rewardGuildGold: def.rewardGuildGold,
      rewardMemberContribution: def.rewardMemberContribution,
      guildLevel,
      guildXp,
      guildGoldTreasury: Number(payload.guildGoldTreasury ?? 0),
      claimedAt: String(payload.claimedAt ?? new Date(params.nowMs).toISOString()),
      claimedByUserId: String(payload.claimedBy ?? params.userId),
      replayed: Boolean(payload.replayed),
    };
  }
}

export interface GuildVaultServiceOptions {
  nowMs?: () => number;
  onContribution?: (event: {
    guildId: string;
    userId: string;
    amount: number;
    nowMs: number;
  }) => Promise<void> | void;
}

export class GuildVaultService {
  private readonly nowMs: () => number;
  private readonly onContribution?: GuildVaultServiceOptions["onContribution"];

  constructor(
    private readonly backend: GuildVaultAndMissionBackend,
    options: GuildVaultServiceOptions = {}
  ) {
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.onContribution = options.onContribution;
  }

  async getVaultSnapshot(
    guildId: string,
    userId: string,
    nowMs: number = this.nowMs()
  ): Promise<GuildVaultSnapshot> {
    const guild = await this.backend.getGuild(guildId);
    if (!guild) {
      throw new GuildVaultMissionError("Không tìm thấy bang hội.", 404, "guild_not_found");
    }
    const member = await this.backend.getMember(guildId, userId);
    if (!member) {
      throw new GuildVaultMissionError("Bạn không phải thành viên của bang hội này.", 403, "not_guild_member");
    }
    const [items, logs] = await Promise.all([
      this.backend.getVaultItems(guildId),
      this.backend.getVaultLogs(guildId, 100),
    ]);
    const today = getUtcPlus7PeriodKeys(nowMs).dailyKey;
    return {
      guildId: guild.guildId,
      goldTreasury: guild.goldTreasury,
      vaultCapacity: guild.vaultCapacity,
      items,
      logs,
      quota: computeQuota(member, today),
    };
  }

  async getVaultLogs(guildId: string, userId: string, limit = 50): Promise<GuildVaultLogEntry[]> {
    const member = await this.backend.getMember(guildId, userId);
    if (!member) {
      throw new GuildVaultMissionError("Bạn không phải thành viên của bang hội này.", 403, "not_guild_member");
    }
    return this.backend.getVaultLogs(guildId, limit);
  }

  async depositItem(input: DepositItemInput): Promise<GuildVaultTransferResult> {
    const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);
    const characterSlot = normalizeCharacterSlot(input.characterSlot);
    const nowMs = input.nowMs ?? this.nowMs();
    const requestHash = hashPayload({
      action: "deposit_item",
      guildId: input.guildId,
      userId: input.userId,
      characterSlot,
      itemUid: input.itemUid,
      defId: input.defId ?? null,
      qty: input.qty ?? null,
    });

    return this.backend.executeVaultTransfer({
      action: "deposit_item",
      guildId: input.guildId,
      userId: input.userId,
      characterSlot,
      idempotencyKey,
      requestHash,
      itemUid: input.itemUid,
      defId: input.defId,
      qty: input.qty,
      actorName: input.actorName,
      nowMs,
      onSuccess: async (result) => {
        if (!result.replayed && this.onContribution && result.log.itemDefId) {
          const def = ITEMS[result.log.itemDefId];
          const unitVal = Math.max(10, def?.sellPrice ?? 10);
          const contrib = unitVal * (result.log.qty ?? 1);
          await this.onContribution({
            guildId: input.guildId,
            userId: input.userId,
            amount: contrib,
            nowMs,
          });
        }
      },
    });
  }

  async withdrawItem(input: WithdrawItemInput): Promise<GuildVaultTransferResult> {
    const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);
    const characterSlot = normalizeCharacterSlot(input.characterSlot);
    const nowMs = input.nowMs ?? this.nowMs();
    const requestHash = hashPayload({
      action: "withdraw_item",
      guildId: input.guildId,
      userId: input.userId,
      characterSlot,
      itemUid: input.itemUid,
      qty: input.qty ?? null,
    });

    return this.backend.executeVaultTransfer({
      action: "withdraw_item",
      guildId: input.guildId,
      userId: input.userId,
      characterSlot,
      idempotencyKey,
      requestHash,
      itemUid: input.itemUid,
      qty: input.qty,
      actorName: input.actorName,
      nowMs,
    });
  }

  async depositGold(input: DepositGoldInput): Promise<GuildVaultTransferResult> {
    const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);
    const characterSlot = normalizeCharacterSlot(input.characterSlot);
    const nowMs = input.nowMs ?? this.nowMs();
    const requestHash = hashPayload({
      action: "deposit_gold",
      guildId: input.guildId,
      userId: input.userId,
      characterSlot,
      goldAmount: input.amount,
    });

    return this.backend.executeVaultTransfer({
      action: "deposit_gold",
      guildId: input.guildId,
      userId: input.userId,
      characterSlot,
      idempotencyKey,
      requestHash,
      goldAmount: input.amount,
      actorName: input.actorName,
      nowMs,
      onSuccess: async (result) => {
        if (!result.replayed && this.onContribution) {
          await this.onContribution({
            guildId: input.guildId,
            userId: input.userId,
            amount: input.amount,
            nowMs,
          });
        }
      },
    });
  }

  async withdrawGold(input: WithdrawGoldInput): Promise<GuildVaultTransferResult> {
    const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);
    const characterSlot = normalizeCharacterSlot(input.characterSlot);
    const nowMs = input.nowMs ?? this.nowMs();
    const requestHash = hashPayload({
      action: "withdraw_gold",
      guildId: input.guildId,
      userId: input.userId,
      characterSlot,
      goldAmount: input.amount,
    });

    return this.backend.executeVaultTransfer({
      action: "withdraw_gold",
      guildId: input.guildId,
      userId: input.userId,
      characterSlot,
      idempotencyKey,
      requestHash,
      goldAmount: input.amount,
      actorName: input.actorName,
      nowMs,
    });
  }
}

export interface GuildMissionServiceOptions {
  nowMs?: () => number;
  canClaimRole?: (role: GuildRole) => boolean;
  levelForXp?: (xp: number) => number;
}

export class GuildMissionService {
  private readonly nowMs: () => number;
  private readonly canClaimRole?: (role: GuildRole) => boolean;
  private readonly levelForXp: (xp: number) => number;

  constructor(
    private readonly backend: GuildVaultAndMissionBackend,
    options: GuildMissionServiceOptions = {}
  ) {
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.canClaimRole = options.canClaimRole;
    this.levelForXp = options.levelForXp ?? computeGuildLevelFromXp;
  }

  async getGuildMissions(
    guildId: string,
    userId?: string,
    nowMs: number = this.nowMs()
  ): Promise<GuildMissionsBoard> {
    if (userId) {
      const member = await this.backend.getMember(guildId, userId);
      if (!member) {
        throw new GuildVaultMissionError("Bạn không phải thành viên của bang hội này.", 403, "not_guild_member");
      }
    }
    return this.backend.ensureGuildMissions(guildId, nowMs);
  }

  async recordProgress(input: RecordMissionProgressInput): Promise<RecordMissionProgressResult> {
    const nowMs = input.nowMs ?? this.nowMs();
    return this.backend.recordGuildMissionProgress({
      guildId: input.guildId,
      userId: input.userId,
      kind: input.kind,
      amount: input.amount,
      nowMs,
      sourceEventId: input.sourceEventId,
    });
  }

  async claimMissionReward(input: ClaimMissionRewardInput): Promise<ClaimMissionRewardResult> {
    const idempotencyKey = normalizeIdempotencyKey(input.idempotencyKey);
    const nowMs = input.nowMs ?? this.nowMs();
    const def = GUILD_MISSION_BY_ID[input.missionDefId];
    const resolvedPeriodKey =
      input.periodKey ?? (def ? getGuildMissionPeriodKey(def.period, nowMs) : "");
    const requestHash = hashPayload({
      action: "claim_mission",
      guildId: input.guildId,
      userId: input.userId,
      missionDefId: input.missionDefId,
      periodKey: resolvedPeriodKey,
    });

    return this.backend.claimGuildMissionReward({
      guildId: input.guildId,
      userId: input.userId,
      missionDefId: input.missionDefId,
      periodKey: input.periodKey,
      idempotencyKey,
      requestHash,
      nowMs,
      canClaimRole: this.canClaimRole,
      levelForXp: this.levelForXp,
    });
  }
}

/**
 * Deterministic guild leaderboard ranking:
 * `level DESC, xp DESC, weeklyContribution DESC, memberCount DESC`,
 * with name & guildId tie-breakers so order is always stable.
 */
export function computeGuildRankings(
  guilds: readonly GuildRankingInput[],
  limit = 50
): GuildRankingEntry[] {
  const safeLimit = Number.isFinite(limit)
    ? Math.max(0, Math.min(500, Math.floor(limit)))
    : 50;
  if (safeLimit === 0 || guilds.length === 0) return [];

  const sorted = [...guilds].sort((a, b) => {
    if (b.level !== a.level) return b.level - a.level;
    if (b.xp !== a.xp) return b.xp - a.xp;
    if (b.weeklyContribution !== a.weeklyContribution) {
      return b.weeklyContribution - a.weeklyContribution;
    }
    if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
    const nameCompare = a.name.localeCompare(b.name, "en");
    if (nameCompare !== 0) return nameCompare;
    return a.guildId.localeCompare(b.guildId, "en");
  });

  return sorted.slice(0, safeLimit).map((guild, index) => ({
    rank: index + 1,
    guildId: guild.guildId,
    name: guild.name,
    tag: guild.tag,
    level: guild.level,
    xp: guild.xp,
    weeklyContribution: guild.weeklyContribution,
    memberCount: guild.memberCount,
    maxMembers:
      guild.maxMembers ?? Math.min(60, 20 + Math.max(0, guild.level - 1) * 2),
    ...(guild.joinMode ? { joinMode: guild.joinMode } : {}),
    ...(guild.minLevel !== undefined ? { minLevel: guild.minLevel } : {}),
  }));
}

export interface GuildChatPeer {
  userId: string;
  username: string;
  serverId: string;
  mapId: string;
  instanceId?: string;
  guildId: string | null;
  guildTag?: string | null;
  blockedUserIds: ReadonlySet<string>;
  mutedUntil: number;
  lastChatAt: number;
  send: (payload: { op: "gateway_chat"; message: GatewayChatMessage }) => void;
}

export interface GuildChatRouterOptions {
  historyLimit?: number;
  rateLimitMs?: number;
  maxLength?: number;
  bannedWords?: readonly string[];
  scopeByServerId?: boolean;
}

export type GuildChatRouteResult =
  | {
      ok: true;
      message: GatewayChatMessage;
      deliveredUserIds: string[];
      skippedBlockedUserIds: string[];
    }
  | {
      ok: false;
      statusCode: 400 | 403 | 429;
      error: string;
    };

export function sanitizeGuildChatText(
  value: unknown,
  maxLength: number = GUILD_CHAT_MAX_LENGTH
): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/<[^>]*>/g, "")
    .trim()
    .slice(0, maxLength);
}

function maskChatBannedWords(value: string, bannedWords: readonly string[]): string {
  let result = value;
  for (const word of bannedWords) {
    const clean = word.trim();
    if (!clean) continue;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(escaped, "giu"), (match) => "*".repeat(match.length));
  }
  return result;
}

/**
 * Routes guild chat exclusively to online members sharing the sender's `guildId`,
 * enforcing block lists, mutes, rate limits, sanitization, and bounded per-guild history (<= 100).
 */
export class GuildChatRouter {
  private readonly history = new Map<string, GatewayChatMessage[]>();
  private readonly historyLimit: number;
  private readonly rateLimitMs: number;
  private readonly maxLength: number;
  private readonly bannedWords: readonly string[];
  private readonly scopeByServerId: boolean;

  constructor(options: GuildChatRouterOptions = {}) {
    this.historyLimit = clampInt(options.historyLimit, 1, GUILD_CHAT_HISTORY_LIMIT, GUILD_CHAT_HISTORY_LIMIT);
    this.rateLimitMs = Math.max(0, options.rateLimitMs ?? GUILD_CHAT_RATE_LIMIT_MS);
    this.maxLength = clampInt(options.maxLength, 1, 500, GUILD_CHAT_MAX_LENGTH);
    this.bannedWords = options.bannedWords ?? [];
    this.scopeByServerId = options.scopeByServerId === true;
  }

  sendGuildMessage(
    sender: GuildChatPeer,
    rawText: unknown,
    peers: Iterable<GuildChatPeer>,
    nowMs: number = Date.now()
  ): GuildChatRouteResult {
    const guildId = typeof sender.guildId === "string" ? sender.guildId.trim() : "";
    if (!guildId) {
      return {
        ok: false,
        statusCode: 403,
        error: "Bạn cần gia nhập một Bang Hội để sử dụng kênh chat Bang.",
      };
    }

    if (sender.mutedUntil > nowMs) {
      const remainingSec = Math.max(1, Math.ceil((sender.mutedUntil - nowMs) / 1_000));
      return {
        ok: false,
        statusCode: 403,
        error: `Chat của bạn bị tạm khóa thêm ${remainingSec} giây.`,
      };
    }

    if (sender.lastChatAt > 0 && nowMs - sender.lastChatAt < this.rateLimitMs) {
      return {
        ok: false,
        statusCode: 429,
        error: "Bạn đang gửi tin nhắn Bang quá nhanh.",
      };
    }

    let text = sanitizeGuildChatText(rawText, this.maxLength);
    if (!text) {
      return {
        ok: false,
        statusCode: 400,
        error: "Tin nhắn Bang Hội không được để trống.",
      };
    }
    if (this.bannedWords.length > 0) {
      text = maskChatBannedWords(text, this.bannedWords);
    }

    sender.lastChatAt = nowMs;

    const message: GatewayChatMessage = {
      id: randomUUID(),
      channel: "guild",
      serverId: sender.serverId,
      mapId: sender.mapId,
      instanceId: sender.instanceId,
      senderId: sender.userId,
      senderName: sender.username,
      text,
      sentAt: nowMs,
    };

    const existingHistory = this.history.get(guildId) ?? [];
    existingHistory.push(message);
    if (existingHistory.length > this.historyLimit) {
      existingHistory.splice(0, existingHistory.length - this.historyLimit);
    }
    this.history.set(guildId, existingHistory);

    const deliveredUserIds: string[] = [];
    const skippedBlockedUserIds: string[] = [];

    for (const target of peers) {
      if (target.guildId !== guildId) continue;
      if (this.scopeByServerId && target.serverId !== sender.serverId) continue;
      if (
        target.userId !== sender.userId &&
        (target.blockedUserIds.has(sender.userId) || sender.blockedUserIds.has(target.userId))
      ) {
        skippedBlockedUserIds.push(target.userId);
        continue;
      }
      target.send({ op: "gateway_chat", message: { ...message } });
      deliveredUserIds.push(target.userId);
    }

    return {
      ok: true,
      message,
      deliveredUserIds,
      skippedBlockedUserIds,
    };
  }

  getHistory(
    guildId: string,
    viewerBlockedUserIds?: ReadonlySet<string>,
    limit: number = this.historyLimit
  ): GatewayChatMessage[] {
    const safeLimit = clampInt(limit, 0, this.historyLimit, this.historyLimit);
    if (safeLimit === 0) return [];
    const items = this.history.get(guildId) ?? [];
    const filtered = viewerBlockedUserIds && viewerBlockedUserIds.size > 0
      ? items.filter((msg) => !viewerBlockedUserIds.has(msg.senderId))
      : items;
    return filtered.slice(-safeLimit).map((msg) => ({ ...msg }));
  }

  getHistorySize(guildId: string): number {
    return (this.history.get(guildId) ?? []).length;
  }

  clearHistory(guildId: string): void {
    this.history.delete(guildId);
  }
}
