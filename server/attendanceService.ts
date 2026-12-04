import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ATTENDANCE_CATCHUP_COST_GOLD,
  ATTENDANCE_CYCLE_ID,
  ATTENDANCE_MAIL_EXPIRY_DAYS,
  ATTENDANCE_MAX_CATCHUP_DAYS,
  ATTENDANCE_TOTAL_DAYS,
  diffUtcPlus7Days,
  getUtcPlus7DateKey,
  getUtcPlus7NextMidnightMs,
  isValidAttendanceClassId,
  msUntilUtcPlus7Midnight,
  resolveAttendanceDayReward,
  type AttendanceClaimKind,
  type AttendanceDayStatusKind,
  type AttendanceRewardItem,
} from "../src/data/attendanceRewards";
import type { ClassId, Rarity, SaveDataV2 } from "../src/data/types";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import type { PlayerSaveRecord } from "./playerDataRepository";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CYCLE_ID_PATTERN = /^[a-z0-9_]{3,32}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type AttendanceErrorCode =
  | "INVALID_INPUT"
  | "INVALID_IDEMPOTENCY_KEY"
  | "IDEMPOTENCY_CONFLICT"
  | "DAY_LOCKED_FUTURE"
  | "REQUIRES_CATCHUP"
  | "CATCHUP_ONLY_PAST_DAYS"
  | "CATCHUP_WINDOW_EXPIRED"
  | "ALREADY_CLAIMED"
  | "INSUFFICIENT_GOLD"
  | "PROFILE_NOT_FOUND"
  | "SAVE_CONFLICT"
  | "MAILBOX_UNAVAILABLE"
  | "DATABASE_ERROR";

export class AttendanceError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly code: AttendanceErrorCode = "INVALID_INPUT",
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "AttendanceError";
  }
}

export interface AttendanceClaimRecord {
  id: string;
  dayIndex: number;
  claimKind: AttendanceClaimKind;
  claimedDateUtc7: string;
  goldSpent: number;
  rewards: {
    gold: number;
    items: AttendanceRewardItem[];
  };
  mailId: string | null;
  createdAt: string;
}

export interface AttendanceDayView {
  dayIndex: number;
  title: string;
  subtitle: string;
  isMilestone: boolean;
  highlightRarity: Rarity;
  status: AttendanceDayStatusKind;
  catchupCostGold: number;
  rewards: {
    gold: number;
    items: AttendanceRewardItem[];
  };
  claimedAt?: string;
  claimKind?: AttendanceClaimKind;
  claimedDateUtc7?: string;
  mailId?: string | null;
}

export interface AttendanceStatusResult {
  cycleId: string;
  classId: ClassId;
  startDateUtc7: string;
  serverDateUtc7: string;
  serverNowIso: string;
  nextResetAtUtc7Iso: string;
  msUntilNextReset: number;
  unlockedDayIndex: number;
  claimedCount: number;
  totalDays: number;
  catchupCostGold: number;
  maxCatchupDaysBehind: number;
  playerGold?: number;
  days: AttendanceDayView[];
}

export interface ClaimAttendanceInput {
  userId: string;
  classId: ClassId;
  dayIndex: number;
  kind: AttendanceClaimKind;
  idempotencyKey: string;
  cycleId?: string;
  characterSlot?: number;
}

export interface ClaimAttendanceResult {
  status: AttendanceStatusResult;
  claim: AttendanceClaimRecord;
  mailId: string | null;
  idempotentReplay: boolean;
  save?: SaveDataV2;
  version?: number;
  updatedAt?: string;
}

export interface AttendanceMailDeliveryRequest {
  userId: string;
  cycleId: string;
  dayIndex: number;
  claimKind: AttendanceClaimKind;
  claimedDateUtc7: string;
  sourceKind: "attendance";
  sourceRef: string;
  title: string;
  body: string;
  rewards: {
    gold: number;
    items: AttendanceRewardItem[];
  };
  expiresAt: string;
  idempotencyKey: string;
}

export interface AttendanceMailDeliveryResult {
  mailId: string;
  deliveredViaMailbox?: boolean;
  save?: SaveDataV2;
  version?: number;
  updatedAt?: string;
}

export type AttendanceMailDeliveryCallback = (
  req: AttendanceMailDeliveryRequest
) => Promise<AttendanceMailDeliveryResult>;

export interface AttendanceSavePort {
  getSave(userId: string, characterSlot: number): Promise<PlayerSaveRecord | null>;
  putSave(
    userId: string,
    characterSlot: number,
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<PlayerSaveRecord>;
}

export interface AttendanceStoreCycleSnapshot {
  cycleId: string;
  startDateUtc7: string;
  serverDateUtc7: string;
  unlockedDayIndex: number;
  claims: AttendanceClaimRecord[];
}

export interface StoreClaimAtomicParams {
  userId: string;
  cycleId: string;
  dayIndex: number;
  kind: AttendanceClaimKind;
  catchupCostGold: number;
  rewards: {
    gold: number;
    items: AttendanceRewardItem[];
  };
  mailTitle: string;
  mailBody: string;
  mailExpiresAt: string;
  idempotencyKey: string;
  requestHash: string;
  characterSlot: number;
  nowMs: number;
  deliverViaMailCallback: (
    claimedDateUtc7: string
  ) => Promise<AttendanceMailDeliveryResult>;
}

export interface StoreClaimAtomicResult {
  cycleSnapshot: AttendanceStoreCycleSnapshot;
  claim: AttendanceClaimRecord;
  mailId: string | null;
  idempotentReplay: boolean;
  save?: SaveDataV2;
  version?: number;
  updatedAt?: string;
}

export interface AttendanceStore {
  getOrInitCycleStatus(
    userId: string,
    cycleId: string,
    nowMs: number
  ): Promise<AttendanceStoreCycleSnapshot>;
  claimDayAtomic(params: StoreClaimAtomicParams): Promise<StoreClaimAtomicResult>;
}

class KeyedAsyncMutex {
  private readonly tails = new Map<string, Promise<void>>();

  async runExclusive<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.tails.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = prev.then(() => next, () => next);
    this.tails.set(key, tail);

    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.tails.get(key) === tail) {
        this.tails.delete(key);
      }
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function computeUnlockedDayIndex(startDateUtc7: string, nowMs: number): number {
  const diffDays = diffUtcPlus7Days(startDateUtc7, nowMs);
  const rawOffset = Math.max(0, diffDays) + 1;
  return Math.max(1, Math.min(ATTENDANCE_TOTAL_DAYS, rawOffset));
}

function computeRequestHash(payload: {
  cycleId: string;
  dayIndex: number;
  kind: AttendanceClaimKind;
  classId: ClassId;
  characterSlot: number;
}): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function buildSyntheticUuidFromHash(seed: string): string {
  const hex = createHash("sha256").update(seed).digest("hex");
  const part1 = hex.slice(0, 8);
  const part2 = hex.slice(8, 12);
  const part3 = `4${hex.slice(13, 16)}`;
  const variantNibble = (8 + (parseInt(hex[16], 16) % 4)).toString(16);
  const part4 = `${variantNibble}${hex.slice(17, 20)}`;
  const part5 = hex.slice(20, 32);
  return `${part1}-${part2}-${part3}-${part4}-${part5}`;
}

export interface MemoryAttendanceStoreOptions {
  savePort?: AttendanceSavePort;
}

interface StoredCycle {
  userId: string;
  cycleId: string;
  startDateUtc7: string;
  createdAt: string;
  updatedAt: string;
}

export class MemoryAttendanceStore implements AttendanceStore {
  private readonly mutex = new KeyedAsyncMutex();
  private readonly cycles = new Map<string, StoredCycle>();
  private readonly claims = new Map<string, AttendanceClaimRecord>();
  private readonly idempotency = new Map<
    string,
    { requestHash: string; response: StoreClaimAtomicResult }
  >();
  private readonly localSaves = new Map<string, PlayerSaveRecord>();
  private readonly externalSavePort: AttendanceSavePort | null;

  constructor(options: MemoryAttendanceStoreOptions = {}) {
    this.externalSavePort = options.savePort ?? null;
  }

  seedSave(userId: string, save: SaveDataV2, version = 1, characterSlot = 1): void {
    const cloned = cloneJson(save);
    this.localSaves.set(`${userId}:${characterSlot}`, {
      save: cloned,
      version,
      updatedAt: new Date().toISOString(),
    });
  }

  getLocalSave(userId: string, characterSlot = 1): PlayerSaveRecord | null {
    const rec = this.localSaves.get(`${userId}:${characterSlot}`);
    return rec ? { save: cloneJson(rec.save), version: rec.version, updatedAt: rec.updatedAt } : null;
  }

  async readSaveRecord(userId: string, characterSlot = 1): Promise<PlayerSaveRecord | null> {
    if (this.externalSavePort) {
      return this.externalSavePort.getSave(userId, characterSlot);
    }
    return this.getLocalSave(userId, characterSlot);
  }

  async getOrInitCycleStatus(
    userId: string,
    cycleId: string,
    nowMs: number
  ): Promise<AttendanceStoreCycleSnapshot> {
    return this.mutex.runExclusive(`user:${userId}`, async () => {
      return this.buildSnapshotUnlocked(userId, cycleId, nowMs);
    });
  }

  async claimDayAtomic(params: StoreClaimAtomicParams): Promise<StoreClaimAtomicResult> {
    return this.mutex.runExclusive(`user:${params.userId}`, async () => {
      const idemKey = `${params.userId}:${params.idempotencyKey}`;
      const existingIdem = this.idempotency.get(idemKey);
      if (existingIdem) {
        if (existingIdem.requestHash !== params.requestHash) {
          throw new AttendanceError(
            409,
            "Idempotency-Key đã được dùng cho yêu cầu điểm danh khác.",
            "IDEMPOTENCY_CONFLICT"
          );
        }
        const replayed = cloneJson(existingIdem.response);
        replayed.idempotentReplay = true;
        return replayed;
      }

      const todayUtc7 = getUtcPlus7DateKey(params.nowMs);
      const cycle = this.ensureCycleUnlocked(params.userId, params.cycleId, todayUtc7, params.nowMs);
      const unlockedDayIndex = computeUnlockedDayIndex(cycle.startDateUtc7, params.nowMs);

      if (params.dayIndex > unlockedDayIndex) {
        throw new AttendanceError(
          403,
          "Chưa mở khóa phần thưởng ngày này theo giờ máy chủ (UTC+7).",
          "DAY_LOCKED_FUTURE"
        );
      }
      if (params.kind === "daily" && params.dayIndex !== unlockedDayIndex) {
        throw new AttendanceError(
          409,
          "Ngày đã qua chỉ có thể nhận qua Điểm danh bù.",
          "REQUIRES_CATCHUP"
        );
      }
      if (params.kind === "catchup" && params.dayIndex >= unlockedDayIndex) {
        throw new AttendanceError(
          400,
          "Ngày hôm nay là điểm danh miễn phí, không cần điểm danh bù.",
          "CATCHUP_ONLY_PAST_DAYS"
        );
      }
      if (params.kind === "catchup" && unlockedDayIndex - params.dayIndex > ATTENDANCE_MAX_CATCHUP_DAYS) {
        throw new AttendanceError(
          409,
          "Đã vượt quá số ngày tối đa có thể điểm danh bù.",
          "CATCHUP_WINDOW_EXPIRED"
        );
      }

      const claimKey = `${params.userId}:${params.cycleId}:${params.dayIndex}`;
      if (this.claims.has(claimKey)) {
        throw new AttendanceError(
          409,
          "Bạn đã điểm danh ngày này rồi.",
          "ALREADY_CLAIMED"
        );
      }

      let previousSaveSnapshot: PlayerSaveRecord | null = null;
      let updatedSaveRecord: PlayerSaveRecord | null = null;
      if (params.kind === "catchup" && params.catchupCostGold > 0) {
        previousSaveSnapshot = await this.readSaveRecord(params.userId, params.characterSlot);
        const currentGold = previousSaveSnapshot?.save.player.gold ?? 0;
        if (!previousSaveSnapshot || currentGold < params.catchupCostGold) {
          throw new AttendanceError(
            400,
            `Không đủ vàng để điểm danh bù (cần ${params.catchupCostGold} Vàng).`,
            "INSUFFICIENT_GOLD"
          );
        }
        const nextSave = cloneJson(previousSaveSnapshot.save);
        nextSave.player.gold = currentGold - params.catchupCostGold;
        updatedSaveRecord = await this.writeSaveRecord(
          params.userId,
          params.characterSlot,
          nextSave,
          previousSaveSnapshot.version,
          buildSyntheticUuidFromHash(`attendance:catchup:${params.userId}:${params.idempotencyKey}`),
          params.nowMs
        );
      }

      let deliveryResult: AttendanceMailDeliveryResult;
      try {
        deliveryResult = await params.deliverViaMailCallback(todayUtc7);
      } catch (error) {
        if (updatedSaveRecord && previousSaveSnapshot) {
          await this.rollbackSaveRecord(
            params.userId,
            params.characterSlot,
            previousSaveSnapshot,
            updatedSaveRecord.version,
            params.idempotencyKey,
            params.nowMs
          );
        }
        throw error;
      }

      const createdAtIso = new Date(params.nowMs).toISOString();
      const claimRecord: AttendanceClaimRecord = {
        id: buildSyntheticUuidFromHash(`claim:${params.userId}:${params.cycleId}:${params.dayIndex}`),
        dayIndex: params.dayIndex,
        claimKind: params.kind,
        claimedDateUtc7: todayUtc7,
        goldSpent: params.catchupCostGold,
        rewards: cloneJson(params.rewards),
        mailId: deliveryResult.mailId ?? null,
        createdAt: createdAtIso,
      };
      this.claims.set(claimKey, claimRecord);
      cycle.updatedAt = createdAtIso;

      const snapshot = this.buildSnapshotUnlocked(params.userId, params.cycleId, params.nowMs);
      const result: StoreClaimAtomicResult = {
        cycleSnapshot: snapshot,
        claim: cloneJson(claimRecord),
        mailId: claimRecord.mailId,
        idempotentReplay: false,
        ...(deliveryResult.save
          ? {
              save: cloneJson(deliveryResult.save),
              version: deliveryResult.version,
              updatedAt: deliveryResult.updatedAt,
            }
          : updatedSaveRecord
            ? {
                save: cloneJson(updatedSaveRecord.save),
                version: updatedSaveRecord.version,
                updatedAt: updatedSaveRecord.updatedAt,
              }
            : {}),
      };

      this.idempotency.set(idemKey, {
        requestHash: params.requestHash,
        response: cloneJson(result),
      });
      return result;
    });
  }

  private ensureCycleUnlocked(
    userId: string,
    cycleId: string,
    todayUtc7: string,
    nowMs: number
  ): StoredCycle {
    const key = `${userId}:${cycleId}`;
    const existing = this.cycles.get(key);
    if (existing) return existing;
    const iso = new Date(nowMs).toISOString();
    const created: StoredCycle = {
      userId,
      cycleId,
      startDateUtc7: todayUtc7,
      createdAt: iso,
      updatedAt: iso,
    };
    this.cycles.set(key, created);
    return created;
  }

  private buildSnapshotUnlocked(
    userId: string,
    cycleId: string,
    nowMs: number
  ): AttendanceStoreCycleSnapshot {
    const serverDateUtc7 = getUtcPlus7DateKey(nowMs);
    const cycle = this.ensureCycleUnlocked(userId, cycleId, serverDateUtc7, nowMs);
    const unlockedDayIndex = computeUnlockedDayIndex(cycle.startDateUtc7, nowMs);
    const claims: AttendanceClaimRecord[] = [];
    for (let day = 1; day <= ATTENDANCE_TOTAL_DAYS; day++) {
      const rec = this.claims.get(`${userId}:${cycleId}:${day}`);
      if (rec) claims.push(cloneJson(rec));
    }
    return {
      cycleId,
      startDateUtc7: cycle.startDateUtc7,
      serverDateUtc7,
      unlockedDayIndex,
      claims,
    };
  }

  private async writeSaveRecord(
    userId: string,
    characterSlot: number,
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string,
    nowMs: number
  ): Promise<PlayerSaveRecord> {
    if (this.externalSavePort) {
      try {
        return await this.externalSavePort.putSave(
          userId,
          characterSlot,
          save,
          expectedVersion,
          idempotencyKey
        );
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.toLowerCase().includes("conflict") || msg.includes("409")) {
          throw new AttendanceError(
            409,
            "Dữ liệu nhân vật đã thay đổi, vui lòng thử lại.",
            "SAVE_CONFLICT",
            { cause: error }
          );
        }
        throw error;
      }
    }
    const key = `${userId}:${characterSlot}`;
    const existing = this.localSaves.get(key);
    if ((existing?.version ?? 0) !== expectedVersion) {
      throw new AttendanceError(
        409,
        "Dữ liệu nhân vật đã thay đổi, vui lòng thử lại.",
        "SAVE_CONFLICT"
      );
    }
    const nextRecord: PlayerSaveRecord = {
      save: cloneJson(save),
      version: expectedVersion + 1,
      updatedAt: new Date(nowMs).toISOString(),
    };
    this.localSaves.set(key, nextRecord);
    return cloneJson(nextRecord);
  }

  private async rollbackSaveRecord(
    userId: string,
    characterSlot: number,
    previous: PlayerSaveRecord,
    currentVersion: number,
    idempotencyKey: string,
    nowMs: number
  ): Promise<void> {
    if (this.externalSavePort) {
      try {
        await this.externalSavePort.putSave(
          userId,
          characterSlot,
          previous.save,
          currentVersion,
          buildSyntheticUuidFromHash(`attendance:rollback:${userId}:${idempotencyKey}`)
        );
      } catch {
        // Best-effort compensation when external save port was already updated.
      }
      return;
    }
    this.localSaves.set(`${userId}:${characterSlot}`, {
      save: cloneJson(previous.save),
      version: currentVersion + 1,
      updatedAt: new Date(nowMs).toISOString(),
    });
  }
}

export interface SupabaseAttendanceStoreOptions {
  deliverInSql?: boolean;
}

function parseClaimRecordFromJson(raw: unknown): AttendanceClaimRecord {
  if (
    !isRecord(raw) ||
    typeof raw.id !== "string" ||
    typeof raw.dayIndex !== "number" ||
    (raw.claimKind !== "daily" && raw.claimKind !== "catchup") ||
    typeof raw.claimedDateUtc7 !== "string" ||
    !isRecord(raw.rewards)
  ) {
    throw new AttendanceError(502, "Dữ liệu điểm danh từ cơ sở dữ liệu không hợp lệ.", "DATABASE_ERROR");
  }
  const itemsRaw = Array.isArray(raw.rewards.items) ? raw.rewards.items : [];
  const items: AttendanceRewardItem[] = itemsRaw.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.defId !== "string" || typeof entry.qty !== "number") {
      return [];
    }
    return [
      {
        defId: entry.defId,
        qty: Math.max(1, Math.floor(entry.qty)),
        ...(typeof entry.enhanceLevel === "number"
          ? { enhanceLevel: Math.max(0, Math.floor(entry.enhanceLevel)) }
          : {}),
      },
    ];
  });
  return {
    id: raw.id,
    dayIndex: Math.floor(raw.dayIndex),
    claimKind: raw.claimKind,
    claimedDateUtc7: raw.claimedDateUtc7,
    goldSpent: typeof raw.goldSpent === "number" ? Math.max(0, Math.floor(raw.goldSpent)) : 0,
    rewards: {
      gold: typeof raw.rewards.gold === "number" ? Math.max(0, Math.floor(raw.rewards.gold)) : 0,
      items,
    },
    mailId: typeof raw.mailId === "string" ? raw.mailId : null,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString(),
  };
}

function mapSupabaseAttendanceRpcError(message: string, cause: unknown): AttendanceError {
  if (message.includes("attendance_day_locked_future")) {
    return new AttendanceError(
      403,
      "Chưa mở khóa phần thưởng ngày này theo giờ máy chủ (UTC+7).",
      "DAY_LOCKED_FUTURE",
      { cause }
    );
  }
  if (message.includes("attendance_requires_catchup")) {
    return new AttendanceError(
      409,
      "Ngày đã qua chỉ có thể nhận qua Điểm danh bù.",
      "REQUIRES_CATCHUP",
      { cause }
    );
  }
  if (message.includes("attendance_catchup_only_past_days")) {
    return new AttendanceError(
      400,
      "Ngày hôm nay là điểm danh miễn phí, không cần điểm danh bù.",
      "CATCHUP_ONLY_PAST_DAYS",
      { cause }
    );
  }
  if (message.includes("attendance_catchup_window_expired")) {
    return new AttendanceError(
      409,
      "Đã vượt quá số ngày tối đa có thể điểm danh bù.",
      "CATCHUP_WINDOW_EXPIRED",
      { cause }
    );
  }
  if (message.includes("attendance_already_claimed") || message.includes("player_attendance_claims_unique_day")) {
    return new AttendanceError(409, "Bạn đã điểm danh ngày này rồi.", "ALREADY_CLAIMED", { cause });
  }
  if (message.includes("attendance_insufficient_gold")) {
    return new AttendanceError(
      400,
      `Không đủ vàng để điểm danh bù (cần ${ATTENDANCE_CATCHUP_COST_GOLD} Vàng).`,
      "INSUFFICIENT_GOLD",
      { cause }
    );
  }
  if (message.includes("idempotency_key_reused")) {
    return new AttendanceError(
      409,
      "Idempotency-Key đã được dùng cho yêu cầu điểm danh khác.",
      "IDEMPOTENCY_CONFLICT",
      { cause }
    );
  }
  if (message.includes("profile_not_found")) {
    return new AttendanceError(404, "Không tìm thấy hồ sơ người chơi.", "PROFILE_NOT_FOUND", { cause });
  }
  if (message.includes("save_conflict")) {
    return new AttendanceError(
      409,
      "Dữ liệu nhân vật đã thay đổi, vui lòng thử lại.",
      "SAVE_CONFLICT",
      { cause }
    );
  }
  if (message.includes("attendance_invalid")) {
    return new AttendanceError(400, "Tham số điểm danh không hợp lệ.", "INVALID_INPUT", { cause });
  }
  return new AttendanceError(
    503,
    "Không thể xử lý điểm danh trên cơ sở dữ liệu.",
    "DATABASE_ERROR",
    { cause }
  );
}

export class SupabaseAttendanceStore implements AttendanceStore {
  private readonly deliverInSql: boolean;

  constructor(
    private readonly client: SupabaseClient,
    options: SupabaseAttendanceStoreOptions = {}
  ) {
    this.deliverInSql = options.deliverInSql ?? true;
  }

  async getOrInitCycleStatus(
    userId: string,
    cycleId: string
  ): Promise<AttendanceStoreCycleSnapshot> {
    const { data, error } = await this.client.rpc("get_or_init_attendance_status", {
      p_user_id: userId,
      p_cycle_id: cycleId,
    });
    if (error) {
      throw mapSupabaseAttendanceRpcError(error.message, error);
    }
    if (
      !isRecord(data) ||
      typeof data.cycleId !== "string" ||
      typeof data.startDateUtc7 !== "string" ||
      typeof data.serverDateUtc7 !== "string" ||
      typeof data.unlockedDayIndex !== "number"
    ) {
      throw new AttendanceError(502, "Trạng thái điểm danh từ DB không hợp lệ.", "DATABASE_ERROR");
    }
    const claims = Array.isArray(data.claims)
      ? data.claims.map((entry) => parseClaimRecordFromJson(entry))
      : [];
    return {
      cycleId: data.cycleId,
      startDateUtc7: data.startDateUtc7,
      serverDateUtc7: data.serverDateUtc7,
      unlockedDayIndex: Math.max(1, Math.min(ATTENDANCE_TOTAL_DAYS, Math.floor(data.unlockedDayIndex))),
      claims,
    };
  }

  async claimDayAtomic(params: StoreClaimAtomicParams): Promise<StoreClaimAtomicResult> {
    const { data, error } = await this.client.rpc("claim_attendance_day_atomic", {
      p_user_id: params.userId,
      p_cycle_id: params.cycleId,
      p_day_index: params.dayIndex,
      p_claim_kind: params.kind,
      p_catchup_cost_gold: params.catchupCostGold,
      p_rewards: params.rewards,
      p_mail_title: params.mailTitle,
      p_mail_body: params.mailBody,
      p_mail_expires_at: params.mailExpiresAt,
      p_idempotency_key: params.idempotencyKey,
      p_request_hash: params.requestHash,
      p_character_slot: params.characterSlot,
      p_deliver_to_mailbox: this.deliverInSql,
    });
    if (error) {
      throw mapSupabaseAttendanceRpcError(error.message, error);
    }
    if (!isRecord(data) || !isRecord(data.claim) || typeof data.serverDateUtc7 !== "string") {
      throw new AttendanceError(502, "Kết quả điểm danh từ DB không hợp lệ.", "DATABASE_ERROR");
    }

    const claim = parseClaimRecordFromJson(data.claim);
    let mailId = typeof data.mailId === "string" ? data.mailId : claim.mailId;
    const deliveredToMailbox = data.deliveredToMailbox === true;
    const idempotentReplay = data.idempotentReplay === true;

    let save: SaveDataV2 | undefined;
    let version: number | undefined;
    let updatedAt: string | undefined;
    if (isRecord(data.saveJson) && typeof data.saveVersion === "number") {
      const sanitized = sanitizeSaveData(data.saveJson);
      if (sanitized) {
        save = sanitized;
        version = data.saveVersion;
        updatedAt = typeof data.saveUpdatedAt === "string" ? data.saveUpdatedAt : undefined;
      }
    }

    if (!deliveredToMailbox && !idempotentReplay) {
      const delivery = await params.deliverViaMailCallback(data.serverDateUtc7);
      mailId = delivery.mailId ?? mailId;
      if (!save && delivery.save) {
        save = delivery.save;
        version = delivery.version;
        updatedAt = delivery.updatedAt;
      }
    }

    const refreshed = await this.getOrInitCycleStatus(params.userId, params.cycleId);
    return {
      cycleSnapshot: refreshed,
      claim: { ...claim, mailId },
      mailId,
      idempotentReplay,
      ...(save ? { save, version, updatedAt } : {}),
    };
  }
}

export interface AttendanceServiceOptions {
  store?: AttendanceStore;
  nowProvider?: () => number;
  mailDeliveryCallback?: AttendanceMailDeliveryCallback;
  savePort?: AttendanceSavePort;
}

export class AttendanceService {
  private readonly store: AttendanceStore;
  private readonly nowProvider: () => number;
  private readonly mailDeliveryCallback: AttendanceMailDeliveryCallback;
  private readonly savePort: AttendanceSavePort | null;

  constructor(options: AttendanceServiceOptions = {}) {
    this.nowProvider = options.nowProvider ?? (() => Date.now());
    this.savePort = options.savePort ?? null;
    this.store = options.store ?? new MemoryAttendanceStore({ savePort: this.savePort ?? undefined });
    this.mailDeliveryCallback =
      options.mailDeliveryCallback ??
      (async () => {
        throw new AttendanceError(
          503,
          "Dịch vụ hòm thư chưa được cấu hình để giao quà điểm danh.",
          "MAILBOX_UNAVAILABLE"
        );
      });
  }

  async getAttendanceStatus(
    userId: string,
    classId: ClassId,
    options: { cycleId?: string; characterSlot?: number } = {}
  ): Promise<AttendanceStatusResult> {
    this.assertValidUserId(userId);
    this.assertValidClassId(classId);
    const cycleId = this.normalizeCycleId(options.cycleId);
    const characterSlot = this.normalizeCharacterSlot(options.characterSlot);
    const nowMs = this.readServerNowMs();

    const snapshot = await this.store.getOrInitCycleStatus(userId, cycleId, nowMs);
    const playerGold = await this.tryReadPlayerGold(userId, characterSlot);
    return this.buildStatusResult(snapshot, classId, nowMs, playerGold);
  }

  async claimDay(input: ClaimAttendanceInput): Promise<ClaimAttendanceResult> {
    this.assertValidUserId(input.userId);
    this.assertValidClassId(input.classId);

    const cycleId = this.normalizeCycleId(input.cycleId);
    const characterSlot = this.normalizeCharacterSlot(input.characterSlot);

    if (
      typeof input.dayIndex !== "number" ||
      !Number.isInteger(input.dayIndex) ||
      input.dayIndex < 1 ||
      input.dayIndex > ATTENDANCE_TOTAL_DAYS
    ) {
      throw new AttendanceError(
        400,
        `Ngày điểm danh phải là số nguyên từ 1 đến ${ATTENDANCE_TOTAL_DAYS}.`,
        "INVALID_INPUT"
      );
    }
    if (input.kind !== "daily" && input.kind !== "catchup") {
      throw new AttendanceError(
        400,
        "Loại điểm danh phải là 'daily' hoặc 'catchup'.",
        "INVALID_INPUT"
      );
    }
    if (typeof input.idempotencyKey !== "string" || !UUID_PATTERN.test(input.idempotencyKey)) {
      throw new AttendanceError(
        400,
        "Idempotency-Key phải là UUID hợp lệ.",
        "INVALID_IDEMPOTENCY_KEY"
      );
    }

    // Strictly server-driven clock: any client timestamps/headers are ignored.
    const nowMs = this.readServerNowMs();
    const resolved = resolveAttendanceDayReward(input.dayIndex, input.classId);
    const catchupCostGold = input.kind === "catchup" ? ATTENDANCE_CATCHUP_COST_GOLD : 0;
    const mailTitle = `Quà Điểm Danh Ngày ${input.dayIndex} — ${resolved.title}`;
    const mailExpiresAt = new Date(nowMs + ATTENDANCE_MAIL_EXPIRY_DAYS * MS_PER_DAY).toISOString();
    const requestHash = computeRequestHash({
      cycleId,
      dayIndex: input.dayIndex,
      kind: input.kind,
      classId: input.classId,
      characterSlot,
    });

    const rewardsPayload = {
      gold: resolved.gold,
      items: resolved.items,
    };

    const outcome = await this.store.claimDayAtomic({
      userId: input.userId,
      cycleId,
      dayIndex: input.dayIndex,
      kind: input.kind,
      catchupCostGold,
      rewards: rewardsPayload,
      mailTitle,
      mailBody: `${resolved.subtitle} (Ngày máy chủ UTC+7: ${getUtcPlus7DateKey(nowMs)}).`,
      mailExpiresAt,
      idempotencyKey: input.idempotencyKey,
      requestHash,
      characterSlot,
      nowMs,
      deliverViaMailCallback: async (claimedDateUtc7) => {
        return this.mailDeliveryCallback({
          userId: input.userId,
          cycleId,
          dayIndex: input.dayIndex,
          claimKind: input.kind,
          claimedDateUtc7,
          sourceKind: "attendance",
          sourceRef: `${cycleId}:day:${input.dayIndex}`,
          title: mailTitle,
          body: `${resolved.subtitle} (Ngày máy chủ UTC+7: ${claimedDateUtc7}).`,
          rewards: rewardsPayload,
          expiresAt: mailExpiresAt,
          idempotencyKey: input.idempotencyKey,
        });
      },
    });

    const playerGold = outcome.save
      ? outcome.save.player.gold
      : await this.tryReadPlayerGold(input.userId, characterSlot);
    const status = this.buildStatusResult(
      outcome.cycleSnapshot,
      input.classId,
      nowMs,
      playerGold
    );

    return {
      status,
      claim: outcome.claim,
      mailId: outcome.mailId,
      idempotentReplay: outcome.idempotentReplay,
      ...(outcome.save
        ? {
            save: outcome.save,
            version: outcome.version,
            updatedAt: outcome.updatedAt,
          }
        : {}),
    };
  }

  private readServerNowMs(): number {
    const raw = this.nowProvider();
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
      throw new AttendanceError(500, "Đồng hồ máy chủ không hợp lệ.", "DATABASE_ERROR");
    }
    return raw;
  }

  private assertValidUserId(userId: string): void {
    if (typeof userId !== "string" || userId.trim().length === 0 || userId.length > 128) {
      throw new AttendanceError(400, "Định danh người chơi không hợp lệ.", "INVALID_INPUT");
    }
  }

  private assertValidClassId(classId: ClassId): void {
    if (!isValidAttendanceClassId(classId)) {
      throw new AttendanceError(400, "ClassId không hợp lệ.", "INVALID_INPUT");
    }
  }

  private normalizeCycleId(cycleId?: string): string {
    const normalized = (cycleId ?? ATTENDANCE_CYCLE_ID).trim();
    if (!CYCLE_ID_PATTERN.test(normalized)) {
      throw new AttendanceError(400, "Mã chu kỳ điểm danh không hợp lệ.", "INVALID_INPUT");
    }
    return normalized;
  }

  private normalizeCharacterSlot(slot?: number): number {
    const resolved = slot ?? 1;
    if (!Number.isInteger(resolved) || resolved < 1 || resolved > 3) {
      throw new AttendanceError(400, "Ô nhân vật phải nằm trong khoảng 1–3.", "INVALID_INPUT");
    }
    return resolved;
  }

  private async tryReadPlayerGold(
    userId: string,
    characterSlot: number
  ): Promise<number | undefined> {
    if (this.savePort) {
      const rec = await this.savePort.getSave(userId, characterSlot);
      return rec?.save.player.gold;
    }
    if (this.store instanceof MemoryAttendanceStore) {
      const rec = await this.store.readSaveRecord(userId, characterSlot);
      return rec?.save.player.gold;
    }
    return undefined;
  }

  private buildStatusResult(
    snapshot: AttendanceStoreCycleSnapshot,
    classId: ClassId,
    nowMs: number,
    playerGold?: number
  ): AttendanceStatusResult {
    const claimsByDay = new Map<number, AttendanceClaimRecord>();
    for (const claim of snapshot.claims) {
      claimsByDay.set(claim.dayIndex, claim);
    }

    const days: AttendanceDayView[] = [];
    for (let dayIndex = 1; dayIndex <= ATTENDANCE_TOTAL_DAYS; dayIndex++) {
      const resolved = resolveAttendanceDayReward(dayIndex, classId);
      const claim = claimsByDay.get(dayIndex);
      let status: AttendanceDayStatusKind;
      let catchupCostGold = 0;

      if (claim) {
        status = "claimed";
      } else if (dayIndex > snapshot.unlockedDayIndex) {
        status = "locked_future";
      } else if (dayIndex === snapshot.unlockedDayIndex) {
        status = "available";
      } else if (snapshot.unlockedDayIndex - dayIndex <= ATTENDANCE_MAX_CATCHUP_DAYS) {
        status = "catchup_available";
        catchupCostGold = ATTENDANCE_CATCHUP_COST_GOLD;
      } else {
        status = "locked_future";
      }

      days.push({
        dayIndex,
        title: resolved.title,
        subtitle: resolved.subtitle,
        isMilestone: resolved.isMilestone,
        highlightRarity: resolved.highlightRarity,
        status,
        catchupCostGold,
        rewards: {
          gold: resolved.gold,
          items: resolved.items,
        },
        ...(claim
          ? {
              claimedAt: claim.createdAt,
              claimKind: claim.claimKind,
              claimedDateUtc7: claim.claimedDateUtc7,
              mailId: claim.mailId,
            }
          : {}),
      });
    }

    return {
      cycleId: snapshot.cycleId,
      classId,
      startDateUtc7: snapshot.startDateUtc7,
      serverDateUtc7: snapshot.serverDateUtc7,
      serverNowIso: new Date(nowMs).toISOString(),
      nextResetAtUtc7Iso: new Date(getUtcPlus7NextMidnightMs(nowMs)).toISOString(),
      msUntilNextReset: msUntilUtcPlus7Midnight(nowMs),
      unlockedDayIndex: snapshot.unlockedDayIndex,
      claimedCount: claimsByDay.size,
      totalDays: ATTENDANCE_TOTAL_DAYS,
      catchupCostGold: ATTENDANCE_CATCHUP_COST_GOLD,
      maxCatchupDaysBehind: ATTENDANCE_MAX_CATCHUP_DAYS,
      ...(typeof playerGold === "number" ? { playerGold } : {}),
      days,
    };
  }
}
