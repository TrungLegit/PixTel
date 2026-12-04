import { randomInt, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ITEMS } from "../src/data/items";
import type { InfusableElement, StatBonus } from "../src/data/types";

export const GIFT_CODE_REGEX = /^[A-Z0-9_-]{4,32}$/;
export const GIFT_CODE_PREFIX_REGEX = /^[A-Z0-9_-]{1,20}$/;
export const GIFT_CODE_NON_AMBIGUOUS_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const DEFAULT_GIFT_CODE_RATE_LIMIT_WINDOW_MS = 60_000;
export const DEFAULT_GIFT_CODE_MAX_ATTEMPTS_PER_USER = 5;
export const DEFAULT_GIFT_CODE_MAX_ATTEMPTS_PER_KEY = 5;
export const DEFAULT_GIFT_CODE_MAIL_TTL_DAYS = 30;
export const MAX_BULK_GIFT_CODE_COUNT = 1_000;
export const MAX_GIFT_CODE_GOLD = 1_000_000_000;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RATE_LIMIT_BUCKETS = 50_000;
const VALID_INFUSABLE_ELEMENTS = new Set<InfusableElement>([
  "fire",
  "ice",
  "nature",
  "volt",
  "void",
  "chroma",
  "wind",
  "quake",
]);

export type GiftCodeAuditOutcome =
  | "redeemed"
  | "idempotent_replay"
  | "invalid_format"
  | "not_found"
  | "disabled"
  | "not_started"
  | "expired"
  | "exhausted"
  | "already_redeemed"
  | "level_too_low"
  | "account_too_young"
  | "rate_limited"
  | "invalid_reward"
  | "error";

export type GiftCodeErrorCode =
  | "UNAUTHORIZED"
  | "PROFILE_NOT_FOUND"
  | "GIFT_CODE_RATE_LIMITED"
  | "GIFT_CODE_INVALID_FORMAT"
  | "GIFT_CODE_INVALID_INPUT"
  | "GIFT_CODE_NOT_FOUND"
  | "GIFT_CODE_DISABLED"
  | "GIFT_CODE_NOT_STARTED"
  | "GIFT_CODE_EXPIRED"
  | "GIFT_CODE_EXHAUSTED"
  | "GIFT_CODE_ALREADY_REDEEMED"
  | "GIFT_CODE_LEVEL_TOO_LOW"
  | "GIFT_CODE_ACCOUNT_TOO_YOUNG"
  | "GIFT_CODE_IDEMPOTENCY_CONFLICT"
  | "GIFT_CODE_CONFLICT"
  | "GIFT_CODE_MAILBOX_ERROR"
  | "GIFT_CODE_STORAGE_ERROR";

/** Typed domain error carrying HTTP status and structured Vietnamese error code. */
export class GiftCodeServiceError extends Error {
  constructor(
    readonly statusCode: number,
    readonly errorCode: GiftCodeErrorCode,
    message: string,
    readonly retryAfterSeconds?: number,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "GiftCodeServiceError";
  }
}

export interface GiftCodeRewardItem {
  defId: string;
  qty: number;
  enhanceLevel?: number;
  infusedElement?: InfusableElement;
  bonusStats?: StatBonus;
}

export interface GiftCodeRewards {
  gold?: number;
  items?: GiftCodeRewardItem[];
}

export interface GiftCodeRecord {
  code: string;
  campaign: string;
  rewards: GiftCodeRewards;
  maxTotalUses: number;
  usedCount: number;
  minLevel: number;
  minAccountAgeHours: number;
  startsAt: string | null;
  expiresAt: string | null;
  disabled: boolean;
  disabledAt: string | null;
  createdAt: string;
}

export interface GiftCodeRedemptionRecord {
  id: string;
  code: string;
  userId: string;
  status: "redeemed" | "delivered" | "revoked";
  mailId: string | null;
  idempotencyKey: string | null;
  createdAt: string;
}

export interface GiftCodeAuditLogRecord {
  id: string;
  code: string;
  userId: string | null;
  outcome: GiftCodeAuditOutcome;
  reason: string;
  ipOrKey: string;
  createdAt: string;
}

export interface DeliverGiftCodeMailInput {
  userId: string;
  code: string;
  campaign: string;
  title: string;
  body: string;
  rewards: GiftCodeRewards;
  expiresAt: string;
  sourceRef: string;
}

export interface DeliverGiftCodeMailResult {
  mailId: string;
  expiresAt?: string;
}

/** Port abstracting Phase 7 Mailbox persistence so gift codes never drop items on full bags. */
export interface MailboxDeliveryPort {
  deliverGiftCodeMail(input: DeliverGiftCodeMailInput): Promise<DeliverGiftCodeMailResult>;
}

export interface PlayerGiftCodeEligibilityContext {
  userId: string;
  level: number;
  accountCreatedAt: string | null;
}

/** Authoritative server lookup for player level and account creation timestamp. */
export interface GiftCodeEligibilityProvider {
  getPlayerContext(
    userId: string,
    characterSlot?: number
  ): Promise<PlayerGiftCodeEligibilityContext | null>;
}

export interface RedeemGiftCodeInput {
  userId: string;
  code: string;
  idempotencyKey: string;
  ipOrKey?: string;
  characterSlot?: number;
  playerLevel?: number;
}

export interface RedeemGiftCodeResult {
  ok: true;
  idempotentReplay: boolean;
  code: string;
  campaign: string;
  redemptionId: string;
  mailId: string;
  rewards: GiftCodeRewards;
  remainingUses: number;
  message: string;
}

export interface CreateGiftCodeInput {
  code: string;
  campaign?: string;
  rewards: GiftCodeRewards;
  maxTotalUses: number;
  minLevel?: number;
  minAccountAgeHours?: number;
  startsAt?: string | null;
  expiresAt?: string | null;
  disabled?: boolean;
}

export interface BulkCreateGiftCodesInput {
  prefix?: string;
  count: number;
  randomLength?: number;
  campaign?: string;
  rewards: GiftCodeRewards;
  maxTotalUses?: number;
  minLevel?: number;
  minAccountAgeHours?: number;
  startsAt?: string | null;
  expiresAt?: string | null;
  disabled?: boolean;
}

export interface BulkCreateGiftCodesResult {
  codes: GiftCodeRecord[];
  generatedCodes: string[];
}

export interface GiftCodeListFilter {
  campaign?: string;
  disabled?: boolean;
  limit?: number;
  offset?: number;
}

export interface GiftCodeHistoryFilter {
  code?: string;
  userId?: string;
  outcome?: GiftCodeAuditOutcome;
  limit?: number;
  offset?: number;
}

export interface GiftCodeHistoryResult {
  redemptions: GiftCodeRedemptionRecord[];
  auditLogs: GiftCodeAuditLogRecord[];
  totalRedemptions: number;
  totalAuditLogs: number;
}

export interface GiftCodeRateLimitOptions {
  windowMs?: number;
  maxUserAttempts?: number;
  maxKeyAttempts?: number;
}

export interface GiftCodeServiceOptions {
  store?: GiftCodeStore;
  mailboxPort?: MailboxDeliveryPort;
  eligibilityProvider?: GiftCodeEligibilityProvider;
  nowProvider?: () => number;
  rateLimit?: GiftCodeRateLimitOptions;
  mailTtlDays?: number;
}

export interface StoreRedeemContext {
  userId: string;
  rawCode: string;
  normalizedCode: string;
  idempotencyKey: string;
  ipOrKey: string;
  characterSlot: number;
  fallbackPlayerLevel?: number;
  nowMs: number;
  mailTtlDays: number;
  mailboxPort: MailboxDeliveryPort;
  eligibilityProvider?: GiftCodeEligibilityProvider;
}

/** Persistence backend contract implemented by MemoryGiftCodeStore and SupabaseGiftCodeStore. */
export interface GiftCodeStore {
  redeemCode(ctx: StoreRedeemContext): Promise<RedeemGiftCodeResult>;
  createCode(record: GiftCodeRecord): Promise<GiftCodeRecord>;
  bulkCreateCodes(records: GiftCodeRecord[]): Promise<GiftCodeRecord[]>;
  setCodeDisabled(code: string, disabled: boolean, nowMs: number): Promise<GiftCodeRecord>;
  getCode(code: string): Promise<GiftCodeRecord | null>;
  listCodes(filter?: GiftCodeListFilter): Promise<GiftCodeRecord[]>;
  getRedemptionHistory(filter?: GiftCodeHistoryFilter): Promise<GiftCodeHistoryResult>;
  recordAuditLog(entry: Omit<GiftCodeAuditLogRecord, "id" | "createdAt">, nowMs: number): Promise<void>;
}

/** Normalizes user-entered gift codes into canonical uppercase trimmed format. */
export function normalizeGiftCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/** Validates whether a normalized string conforms to the canonical gift code alphabet. */
export function isValidGiftCodeFormat(normalizedCode: string): boolean {
  return GIFT_CODE_REGEX.test(normalizedCode);
}

/** Generates a random non-ambiguous gift code with optional prefix. */
export function generateRandomGiftCode(prefix = "", randomLength = 8): string {
  const normalizedPrefix = prefix.trim().toUpperCase();
  if (normalizedPrefix && !GIFT_CODE_PREFIX_REGEX.test(normalizedPrefix)) {
    throw new GiftCodeServiceError(
      400,
      "GIFT_CODE_INVALID_INPUT",
      "Tiền tố gift code chỉ được chứa 1–20 ký tự A-Z, 0-9, _ hoặc -."
    );
  }
  if (!Number.isInteger(randomLength) || randomLength < 4 || randomLength > 24) {
    throw new GiftCodeServiceError(
      400,
      "GIFT_CODE_INVALID_INPUT",
      "Độ dài phần ngẫu nhiên phải nằm trong khoảng 4–24 ký tự."
    );
  }
  const joiner =
    normalizedPrefix.length === 0
      ? ""
      : normalizedPrefix.endsWith("-") || normalizedPrefix.endsWith("_")
        ? ""
        : "-";
  const totalLen = normalizedPrefix.length + joiner.length + randomLength;
  if (totalLen < 4 || totalLen > 32) {
    throw new GiftCodeServiceError(
      400,
      "GIFT_CODE_INVALID_INPUT",
      "Tổng độ dài mã quà tặng phải nằm trong khoảng 4–32 ký tự."
    );
  }
  let suffix = "";
  for (let i = 0; i < randomLength; i += 1) {
    suffix += GIFT_CODE_NON_AMBIGUOUS_ALPHABET[randomInt(0, GIFT_CODE_NON_AMBIGUOUS_ALPHABET.length)];
  }
  return `${normalizedPrefix}${joiner}${suffix}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cloneBonusStats(stats: StatBonus | undefined): StatBonus | undefined {
  if (!stats) return undefined;
  const copy: StatBonus = {};
  for (const [k, v] of Object.entries(stats)) {
    if (typeof v === "number" && Number.isFinite(v)) {
      (copy as Record<string, number>)[k] = v;
    }
  }
  return Object.keys(copy).length > 0 ? copy : undefined;
}

export function cloneGiftCodeRewards(rewards: GiftCodeRewards): GiftCodeRewards {
  const out: GiftCodeRewards = {};
  if (typeof rewards.gold === "number" && rewards.gold > 0) {
    out.gold = Math.floor(rewards.gold);
  }
  if (Array.isArray(rewards.items) && rewards.items.length > 0) {
    out.items = rewards.items.map((item) => ({
      defId: item.defId,
      qty: item.qty,
      ...(item.enhanceLevel !== undefined ? { enhanceLevel: item.enhanceLevel } : {}),
      ...(item.infusedElement !== undefined ? { infusedElement: item.infusedElement } : {}),
      ...(item.bonusStats ? { bonusStats: cloneBonusStats(item.bonusStats) } : {}),
    }));
  }
  return out;
}

function cloneGiftCodeRecord(record: GiftCodeRecord): GiftCodeRecord {
  return {
    ...record,
    rewards: cloneGiftCodeRewards(record.rewards),
  };
}

/** Validates and normalizes gift code rewards against the canonical item catalog. */
export function sanitizeGiftCodeRewards(raw: unknown): GiftCodeRewards {
  if (!isRecord(raw)) {
    throw new GiftCodeServiceError(
      400,
      "GIFT_CODE_INVALID_INPUT",
      "Phần thưởng gift code không hợp lệ."
    );
  }
  let gold = 0;
  if (raw.gold !== undefined) {
    if (
      typeof raw.gold !== "number" ||
      !Number.isInteger(raw.gold) ||
      raw.gold < 0 ||
      raw.gold > MAX_GIFT_CODE_GOLD
    ) {
      throw new GiftCodeServiceError(
        400,
        "GIFT_CODE_INVALID_INPUT",
        "Số Vàng thưởng phải là số nguyên từ 0 đến 1.000.000.000."
      );
    }
    gold = raw.gold;
  }

  const items: GiftCodeRewardItem[] = [];
  if (raw.items !== undefined) {
    if (!Array.isArray(raw.items) || raw.items.length > 20) {
      throw new GiftCodeServiceError(
        400,
        "GIFT_CODE_INVALID_INPUT",
        "Danh sách vật phẩm thưởng tối đa 20 mục."
      );
    }
    for (const entry of raw.items) {
      if (!isRecord(entry) || typeof entry.defId !== "string") {
        throw new GiftCodeServiceError(
          400,
          "GIFT_CODE_INVALID_INPUT",
          "Vật phẩm thưởng thiếu defId hợp lệ."
        );
      }
      const defId = entry.defId.trim();
      const def = ITEMS[defId];
      if (!def) {
        throw new GiftCodeServiceError(
          400,
          "GIFT_CODE_INVALID_INPUT",
          `Vật phẩm "${defId}" không tồn tại trong kho dữ liệu.`
        );
      }
      if (
        typeof entry.qty !== "number" ||
        !Number.isInteger(entry.qty) ||
        entry.qty < 1 ||
        entry.qty > 9999
      ) {
        throw new GiftCodeServiceError(
          400,
          "GIFT_CODE_INVALID_INPUT",
          `Số lượng vật phẩm "${defId}" phải từ 1 đến 9999.`
        );
      }
      if (def.category === "equipment" && entry.qty !== 1) {
        throw new GiftCodeServiceError(
          400,
          "GIFT_CODE_INVALID_INPUT",
          `Trang bị "${defId}" chỉ được đặt số lượng 1 mỗi dòng.`
        );
      }

      const sanitized: GiftCodeRewardItem = { defId, qty: entry.qty };
      if (entry.enhanceLevel !== undefined) {
        if (
          def.category !== "equipment" ||
          typeof entry.enhanceLevel !== "number" ||
          !Number.isInteger(entry.enhanceLevel) ||
          entry.enhanceLevel < 0 ||
          entry.enhanceLevel > 10
        ) {
          throw new GiftCodeServiceError(
            400,
            "GIFT_CODE_INVALID_INPUT",
            `Mức cường hóa của "${defId}" không hợp lệ (0–10).`
          );
        }
        sanitized.enhanceLevel = entry.enhanceLevel;
      }
      if (entry.infusedElement !== undefined) {
        if (
          def.category !== "equipment" ||
          typeof entry.infusedElement !== "string" ||
          !VALID_INFUSABLE_ELEMENTS.has(entry.infusedElement as InfusableElement)
        ) {
          throw new GiftCodeServiceError(
            400,
            "GIFT_CODE_INVALID_INPUT",
            `Nguyên tố khảm của "${defId}" không hợp lệ.`
          );
        }
        sanitized.infusedElement = entry.infusedElement as InfusableElement;
      }
      if (entry.bonusStats !== undefined) {
        if (def.category !== "equipment" || !isRecord(entry.bonusStats)) {
          throw new GiftCodeServiceError(
            400,
            "GIFT_CODE_INVALID_INPUT",
            `Chỉ số phụ của "${defId}" không hợp lệ.`
          );
        }
        const cleanedStats: StatBonus = {};
        for (const [k, v] of Object.entries(entry.bonusStats)) {
          if (typeof v === "number" && Number.isFinite(v) && v >= -10_000 && v <= 10_000) {
            (cleanedStats as Record<string, number>)[k] = v;
          }
        }
        if (Object.keys(cleanedStats).length > 0) {
          sanitized.bonusStats = cleanedStats;
        }
      }
      items.push(sanitized);
    }
  }

  if (gold <= 0 && items.length === 0) {
    throw new GiftCodeServiceError(
      400,
      "GIFT_CODE_INVALID_INPUT",
      "Gift code phải có ít nhất 1 phần thưởng Vàng hoặc vật phẩm."
    );
  }
  return {
    ...(gold > 0 ? { gold } : {}),
    ...(items.length > 0 ? { items } : {}),
  };
}

function parseOptionalIsoDate(raw: string | null | undefined, fieldLabel: string): string | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) {
    throw new GiftCodeServiceError(
      400,
      "GIFT_CODE_INVALID_INPUT",
      `Thời gian ${fieldLabel} không hợp lệ.`
    );
  }
  return new Date(parsed).toISOString();
}

function buildMailPayload(code: string, campaign: string, rewards: GiftCodeRewards, expiresAt: string) {
  const cleanCampaign = campaign.trim();
  const title =
    !cleanCampaign || cleanCampaign.toLowerCase() === "general"
      ? `Quà Gift Code: ${code}`
      : `${cleanCampaign} · ${code}`;
  const body = `Phần thưởng từ mã quà tặng ${code}. Vật phẩm chưa nhận sẽ được giữ an toàn trong Hòm Thư.`;
  return { title, body, rewards: cloneGiftCodeRewards(rewards), expiresAt, sourceRef: code };
}

function csvEscapeCell(value: string, sanitizeFormula = false): string {
  let text = value;
  if (sanitizeFormula && /^[=+@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** Keyed async mutex ensuring deterministic serial execution across await boundaries. */
class KeyedAsyncMutex {
  private readonly tails = new Map<string, Promise<void>>();

  async runExclusive<T>(keys: readonly string[], fn: () => Promise<T>): Promise<T> {
    const orderedKeys = [...new Set(keys)];
    const releaseFns: Array<() => void> = [];

    for (const key of orderedKeys) {
      const prev = this.tails.get(key) ?? Promise.resolve();
      let release!: () => void;
      const next = new Promise<void>((resolve) => {
        release = resolve;
      });
      const tail = prev.then(() => next);
      this.tails.set(key, tail);
      await prev;
      releaseFns.push(() => {
        release();
        if (this.tails.get(key) === tail) {
          this.tails.delete(key);
        }
      });
    }

    try {
      return await fn();
    } finally {
      for (let i = releaseFns.length - 1; i >= 0; i -= 1) {
        releaseFns[i]();
      }
    }
  }
}

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterMs: number;
  retryAfterSeconds: number;
  scope?: "user" | "key";
}

/** Sliding-window rate limiter enforcing per-user and per-IP/key redemption throttling. */
export class SlidingWindowRateLimiter {
  private readonly windowMs: number;
  private readonly maxUserAttempts: number;
  private readonly maxKeyAttempts: number;
  private readonly buckets = new Map<string, number[]>();

  constructor(options: GiftCodeRateLimitOptions = {}) {
    this.windowMs = Math.max(1_000, Math.floor(options.windowMs ?? DEFAULT_GIFT_CODE_RATE_LIMIT_WINDOW_MS));
    this.maxUserAttempts = Math.max(1, Math.floor(options.maxUserAttempts ?? DEFAULT_GIFT_CODE_MAX_ATTEMPTS_PER_USER));
    this.maxKeyAttempts = Math.max(1, Math.floor(options.maxKeyAttempts ?? DEFAULT_GIFT_CODE_MAX_ATTEMPTS_PER_KEY));
  }

  private getActiveTimestamps(bucketKey: string, nowMs: number): number[] {
    const cutoff = nowMs - this.windowMs;
    const raw = this.buckets.get(bucketKey);
    if (!raw || raw.length === 0) return [];
    const active = raw.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      this.buckets.delete(bucketKey);
    } else if (active.length !== raw.length) {
      this.buckets.set(bucketKey, active);
    }
    return active;
  }

  private pushTimestamp(bucketKey: string, nowMs: number, active: number[]) {
    if (!this.buckets.has(bucketKey) && this.buckets.size >= MAX_RATE_LIMIT_BUCKETS) {
      const oldestKey = this.buckets.keys().next().value;
      if (typeof oldestKey === "string") {
        this.buckets.delete(oldestKey);
      }
    }
    this.buckets.set(bucketKey, [...active, nowMs]);
  }

  consume(userId: string, ipOrKey: string, nowMs: number): RateLimitCheckResult {
    const userBucket = `user:${userId}`;
    const userActive = this.getActiveTimestamps(userBucket, nowMs);
    if (userActive.length >= this.maxUserAttempts) {
      const retryAfterMs = Math.max(1, userActive[0] + this.windowMs - nowMs);
      return {
        allowed: false,
        retryAfterMs,
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        scope: "user",
      };
    }

    const trimmedKey = ipOrKey.trim();
    const keyBucket = trimmedKey ? `key:${trimmedKey}` : null;
    const keyActive = keyBucket ? this.getActiveTimestamps(keyBucket, nowMs) : [];
    if (keyBucket && keyActive.length >= this.maxKeyAttempts) {
      const retryAfterMs = Math.max(1, keyActive[0] + this.windowMs - nowMs);
      return {
        allowed: false,
        retryAfterMs,
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        scope: "key",
      };
    }

    this.pushTimestamp(userBucket, nowMs, userActive);
    if (keyBucket) {
      this.pushTimestamp(keyBucket, nowMs, keyActive);
    }
    return { allowed: true, retryAfterMs: 0, retryAfterSeconds: 0 };
  }
}

/** Simple in-memory MailboxDeliveryPort fallback for standalone local mode and unit tests. */
export class InMemoryMailboxDeliveryPort implements MailboxDeliveryPort {
  readonly mails: Array<DeliverGiftCodeMailInput & { id: string; createdAt: string }> = [];

  async deliverGiftCodeMail(input: DeliverGiftCodeMailInput): Promise<DeliverGiftCodeMailResult> {
    const id = randomUUID();
    this.mails.push({
      ...input,
      rewards: cloneGiftCodeRewards(input.rewards),
      id,
      createdAt: new Date().toISOString(),
    });
    return { mailId: id, expiresAt: input.expiresAt };
  }
}

/** Transactional, mutex-locked in-memory store for deterministic concurrency & unit tests. */
export class MemoryGiftCodeStore implements GiftCodeStore {
  private readonly mutex = new KeyedAsyncMutex();
  private readonly codes = new Map<string, GiftCodeRecord>();
  private readonly redemptions: GiftCodeRedemptionRecord[] = [];
  private readonly redemptionByCodeUser = new Map<string, GiftCodeRedemptionRecord>();
  private readonly redemptionByUserIdem = new Map<string, GiftCodeRedemptionRecord>();
  private readonly auditLogs: GiftCodeAuditLogRecord[] = [];
  private readonly playerProfiles = new Map<string, PlayerGiftCodeEligibilityContext>();

  setPlayerContext(userId: string, context: { level: number; accountCreatedAt: string | null }) {
    this.playerProfiles.set(userId, {
      userId,
      level: Math.max(1, Math.floor(context.level)),
      accountCreatedAt: context.accountCreatedAt,
    });
  }

  private appendAuditLog(
    entry: Omit<GiftCodeAuditLogRecord, "id" | "createdAt">,
    nowMs: number
  ) {
    this.auditLogs.push({
      id: randomUUID(),
      code: entry.code,
      userId: entry.userId,
      outcome: entry.outcome,
      reason: entry.reason,
      ipOrKey: entry.ipOrKey,
      createdAt: new Date(nowMs).toISOString(),
    });
  }

  async recordAuditLog(
    entry: Omit<GiftCodeAuditLogRecord, "id" | "createdAt">,
    nowMs: number
  ): Promise<void> {
    this.appendAuditLog(entry, nowMs);
  }

  async createCode(record: GiftCodeRecord): Promise<GiftCodeRecord> {
    return this.mutex.runExclusive([`code:${record.code}`], async () => {
      if (this.codes.has(record.code)) {
        throw new GiftCodeServiceError(
          409,
          "GIFT_CODE_CONFLICT",
          `Mã quà tặng "${record.code}" đã tồn tại.`
        );
      }
      const copy = cloneGiftCodeRecord(record);
      this.codes.set(copy.code, copy);
      return cloneGiftCodeRecord(copy);
    });
  }

  async bulkCreateCodes(records: GiftCodeRecord[]): Promise<GiftCodeRecord[]> {
    const lockKeys = records.map((r) => `code:${r.code}`).sort();
    return this.mutex.runExclusive(lockKeys, async () => {
      for (const rec of records) {
        if (this.codes.has(rec.code)) {
          throw new GiftCodeServiceError(
            409,
            "GIFT_CODE_CONFLICT",
            `Mã quà tặng "${rec.code}" đã tồn tại.`
          );
        }
      }
      const saved: GiftCodeRecord[] = [];
      for (const rec of records) {
        const copy = cloneGiftCodeRecord(rec);
        this.codes.set(copy.code, copy);
        saved.push(cloneGiftCodeRecord(copy));
      }
      return saved;
    });
  }

  async setCodeDisabled(code: string, disabled: boolean, nowMs: number): Promise<GiftCodeRecord> {
    return this.mutex.runExclusive([`code:${code}`], async () => {
      const existing = this.codes.get(code);
      if (!existing) {
        throw new GiftCodeServiceError(404, "GIFT_CODE_NOT_FOUND", "Mã quà tặng không tồn tại.");
      }
      existing.disabled = disabled;
      existing.disabledAt = disabled ? new Date(nowMs).toISOString() : null;
      return cloneGiftCodeRecord(existing);
    });
  }

  async getCode(code: string): Promise<GiftCodeRecord | null> {
    const existing = this.codes.get(code);
    return existing ? cloneGiftCodeRecord(existing) : null;
  }

  async listCodes(filter: GiftCodeListFilter = {}): Promise<GiftCodeRecord[]> {
    let rows = Array.from(this.codes.values());
    if (filter.campaign !== undefined) {
      const target = filter.campaign.trim().toLowerCase();
      rows = rows.filter((r) => r.campaign.toLowerCase() === target);
    }
    if (filter.disabled !== undefined) {
      rows = rows.filter((r) => r.disabled === filter.disabled);
    }
    rows.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const offset = Math.max(0, Math.floor(filter.offset ?? 0));
    const limit = Math.max(1, Math.min(1000, Math.floor(filter.limit ?? 500)));
    return rows.slice(offset, offset + limit).map(cloneGiftCodeRecord);
  }

  async getRedemptionHistory(filter: GiftCodeHistoryFilter = {}): Promise<GiftCodeHistoryResult> {
    const codeFilter = filter.code ? normalizeGiftCode(filter.code) : undefined;
    const userFilter = filter.userId?.trim() || undefined;
    const outcomeFilter = filter.outcome;

    let matchedRedemptions = this.redemptions.filter((r) => {
      if (codeFilter && r.code !== codeFilter) return false;
      if (userFilter && r.userId !== userFilter) return false;
      return true;
    });
    matchedRedemptions = matchedRedemptions
      .slice()
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    let matchedLogs = this.auditLogs.filter((log) => {
      if (codeFilter && log.code !== codeFilter) return false;
      if (userFilter && log.userId !== userFilter) return false;
      if (outcomeFilter && log.outcome !== outcomeFilter) return false;
      return true;
    });
    matchedLogs = matchedLogs
      .slice()
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const offset = Math.max(0, Math.floor(filter.offset ?? 0));
    const limit = Math.max(1, Math.min(1000, Math.floor(filter.limit ?? 200)));

    return {
      redemptions: matchedRedemptions.slice(offset, offset + limit).map((r) => ({ ...r })),
      auditLogs: matchedLogs.slice(offset, offset + limit).map((l) => ({ ...l })),
      totalRedemptions: matchedRedemptions.length,
      totalAuditLogs: matchedLogs.length,
    };
  }

  async redeemCode(ctx: StoreRedeemContext): Promise<RedeemGiftCodeResult> {
    // Lock user first, then code (matching SQL lock hierarchy: profiles -> gift_codes).
    const lockKeys = isValidGiftCodeFormat(ctx.normalizedCode)
      ? [`user:${ctx.userId}`, `code:${ctx.normalizedCode}`]
      : [`user:${ctx.userId}`];

    return this.mutex.runExclusive(lockKeys, async () => {
      const priorByIdem = this.redemptionByUserIdem.get(`${ctx.userId}:${ctx.idempotencyKey}`);
      if (priorByIdem) {
        if (priorByIdem.code !== ctx.normalizedCode) {
          this.appendAuditLog(
            {
              code: ctx.normalizedCode || ctx.rawCode.slice(0, 64),
              userId: ctx.userId,
              outcome: "error",
              reason: "Idempotency-Key đã được dùng cho mã khác.",
              ipOrKey: ctx.ipOrKey,
            },
            ctx.nowMs
          );
          throw new GiftCodeServiceError(
            409,
            "GIFT_CODE_IDEMPOTENCY_CONFLICT",
            "Idempotency-Key đã được sử dụng cho một mã quà tặng khác."
          );
        }
        const priorCode = this.codes.get(priorByIdem.code);
        this.appendAuditLog(
          {
            code: priorByIdem.code,
            userId: ctx.userId,
            outcome: "idempotent_replay",
            reason: "Phản hồi lại giao dịch đổi mã theo Idempotency-Key.",
            ipOrKey: ctx.ipOrKey,
          },
          ctx.nowMs
        );
        return {
          ok: true,
          idempotentReplay: true,
          code: priorByIdem.code,
          campaign: priorCode?.campaign ?? "general",
          redemptionId: priorByIdem.id,
          mailId: priorByIdem.mailId ?? "",
          rewards: cloneGiftCodeRewards(priorCode?.rewards ?? {}),
          remainingUses: priorCode ? Math.max(0, priorCode.maxTotalUses - priorCode.usedCount) : 0,
          message: "Đổi mã quà tặng thành công! Vui lòng kiểm tra Hòm Thư để nhận quà.",
        };
      }

      if (!isValidGiftCodeFormat(ctx.normalizedCode)) {
        const msg = "Mã quà tặng phải dài 4–32 ký tự (chỉ gồm A-Z, 0-9, _ hoặc -).";
        this.appendAuditLog(
          {
            code: ctx.normalizedCode || ctx.rawCode.trim().toUpperCase().slice(0, 64),
            userId: ctx.userId,
            outcome: "invalid_format",
            reason: msg,
            ipOrKey: ctx.ipOrKey,
          },
          ctx.nowMs
        );
        throw new GiftCodeServiceError(400, "GIFT_CODE_INVALID_FORMAT", msg);
      }

      const codeRow = this.codes.get(ctx.normalizedCode);
      if (!codeRow) {
        const msg = "Mã quà tặng không tồn tại.";
        this.appendAuditLog(
          {
            code: ctx.normalizedCode,
            userId: ctx.userId,
            outcome: "not_found",
            reason: msg,
            ipOrKey: ctx.ipOrKey,
          },
          ctx.nowMs
        );
        throw new GiftCodeServiceError(404, "GIFT_CODE_NOT_FOUND", msg);
      }

      if (codeRow.disabled) {
        const msg = "Mã quà tặng đã bị vô hiệu hóa.";
        this.appendAuditLog(
          {
            code: codeRow.code,
            userId: ctx.userId,
            outcome: "disabled",
            reason: msg,
            ipOrKey: ctx.ipOrKey,
          },
          ctx.nowMs
        );
        throw new GiftCodeServiceError(410, "GIFT_CODE_DISABLED", msg);
      }

      if (codeRow.startsAt && ctx.nowMs < Date.parse(codeRow.startsAt)) {
        const msg = "Mã quà tặng chưa đến thời gian mở đổi.";
        this.appendAuditLog(
          {
            code: codeRow.code,
            userId: ctx.userId,
            outcome: "not_started",
            reason: msg,
            ipOrKey: ctx.ipOrKey,
          },
          ctx.nowMs
        );
        throw new GiftCodeServiceError(400, "GIFT_CODE_NOT_STARTED", msg);
      }

      if (codeRow.expiresAt && ctx.nowMs >= Date.parse(codeRow.expiresAt)) {
        const msg = "Mã quà tặng đã hết hạn sử dụng.";
        this.appendAuditLog(
          {
            code: codeRow.code,
            userId: ctx.userId,
            outcome: "expired",
            reason: msg,
            ipOrKey: ctx.ipOrKey,
          },
          ctx.nowMs
        );
        throw new GiftCodeServiceError(410, "GIFT_CODE_EXPIRED", msg);
      }

      const existingUserClaim = this.redemptionByCodeUser.get(`${codeRow.code}:${ctx.userId}`);
      if (existingUserClaim) {
        const msg = "Bạn đã đổi mã quà tặng này rồi.";
        this.appendAuditLog(
          {
            code: codeRow.code,
            userId: ctx.userId,
            outcome: "already_redeemed",
            reason: msg,
            ipOrKey: ctx.ipOrKey,
          },
          ctx.nowMs
        );
        throw new GiftCodeServiceError(409, "GIFT_CODE_ALREADY_REDEEMED", msg);
      }

      if (codeRow.usedCount >= codeRow.maxTotalUses) {
        const msg = "Mã quà tặng đã hết lượt sử dụng.";
        this.appendAuditLog(
          {
            code: codeRow.code,
            userId: ctx.userId,
            outcome: "exhausted",
            reason: msg,
            ipOrKey: ctx.ipOrKey,
          },
          ctx.nowMs
        );
        throw new GiftCodeServiceError(410, "GIFT_CODE_EXHAUSTED", msg);
      }

      const providedCtx = ctx.eligibilityProvider
        ? await ctx.eligibilityProvider.getPlayerContext(ctx.userId, ctx.characterSlot)
        : null;
      const storedCtx = this.playerProfiles.get(ctx.userId) ?? null;
      const resolvedLevel = Math.max(
        1,
        Math.floor(providedCtx?.level ?? storedCtx?.level ?? ctx.fallbackPlayerLevel ?? 1)
      );
      const resolvedCreatedAt = providedCtx?.accountCreatedAt ?? storedCtx?.accountCreatedAt ?? null;

      if (resolvedLevel < codeRow.minLevel) {
        const msg = `Nhân vật cần đạt cấp ${codeRow.minLevel} để đổi mã này (hiện tại cấp ${resolvedLevel}).`;
        this.appendAuditLog(
          {
            code: codeRow.code,
            userId: ctx.userId,
            outcome: "level_too_low",
            reason: msg,
            ipOrKey: ctx.ipOrKey,
          },
          ctx.nowMs
        );
        throw new GiftCodeServiceError(403, "GIFT_CODE_LEVEL_TOO_LOW", msg);
      }

      if (codeRow.minAccountAgeHours > 0) {
        const createdMs = resolvedCreatedAt ? Date.parse(resolvedCreatedAt) : NaN;
        const ageHours = Number.isFinite(createdMs) ? (ctx.nowMs - createdMs) / 3_600_000 : -1;
        if (!Number.isFinite(createdMs) || ageHours < codeRow.minAccountAgeHours) {
          const msg = `Tài khoản cần hoạt động tối thiểu ${codeRow.minAccountAgeHours} giờ để đổi mã này.`;
          this.appendAuditLog(
            {
              code: codeRow.code,
              userId: ctx.userId,
              outcome: "account_too_young",
              reason: msg,
              ipOrKey: ctx.ipOrKey,
            },
            ctx.nowMs
          );
          throw new GiftCodeServiceError(403, "GIFT_CODE_ACCOUNT_TOO_YOUNG", msg);
        }
      }

      // Reserve slot before async mailbox delivery, and rollback cleanly on failure.
      codeRow.usedCount += 1;
      const mailExpiresAt = new Date(ctx.nowMs + ctx.mailTtlDays * 86_400_000).toISOString();
      const mailPayload = buildMailPayload(codeRow.code, codeRow.campaign, codeRow.rewards, mailExpiresAt);

      let mailResult: DeliverGiftCodeMailResult;
      try {
        mailResult = await ctx.mailboxPort.deliverGiftCodeMail({
          userId: ctx.userId,
          code: codeRow.code,
          campaign: codeRow.campaign,
          ...mailPayload,
        });
      } catch (error) {
        codeRow.usedCount -= 1;
        this.appendAuditLog(
          {
            code: codeRow.code,
            userId: ctx.userId,
            outcome: "error",
            reason: error instanceof Error ? error.message : "Lỗi gửi quà vào Hòm Thư.",
            ipOrKey: ctx.ipOrKey,
          },
          ctx.nowMs
        );
        throw new GiftCodeServiceError(
          503,
          "GIFT_CODE_MAILBOX_ERROR",
          "Không thể gửi phần thưởng vào Hòm Thư. Vui lòng thử lại sau.",
          undefined,
          { cause: error }
        );
      }

      const redemption: GiftCodeRedemptionRecord = {
        id: randomUUID(),
        code: codeRow.code,
        userId: ctx.userId,
        status: "redeemed",
        mailId: mailResult.mailId,
        idempotencyKey: ctx.idempotencyKey,
        createdAt: new Date(ctx.nowMs).toISOString(),
      };
      this.redemptions.push(redemption);
      this.redemptionByCodeUser.set(`${codeRow.code}:${ctx.userId}`, redemption);
      this.redemptionByUserIdem.set(`${ctx.userId}:${ctx.idempotencyKey}`, redemption);

      this.appendAuditLog(
        {
          code: codeRow.code,
          userId: ctx.userId,
          outcome: "redeemed",
          reason: "Đổi mã thành công, đã gửi phần thưởng vào Hòm Thư.",
          ipOrKey: ctx.ipOrKey,
        },
        ctx.nowMs
      );

      return {
        ok: true,
        idempotentReplay: false,
        code: codeRow.code,
        campaign: codeRow.campaign,
        redemptionId: redemption.id,
        mailId: mailResult.mailId,
        rewards: cloneGiftCodeRewards(codeRow.rewards),
        remainingUses: Math.max(0, codeRow.maxTotalUses - codeRow.usedCount),
        message: "Đổi mã quà tặng thành công! Vui lòng kiểm tra Hòm Thư để nhận quà.",
      };
    });
  }
}

interface GiftCodeDbRow {
  code: string;
  campaign: string;
  rewards: unknown;
  max_total_uses: number;
  used_count: number;
  min_level: number;
  min_account_age_hours: number;
  starts_at: string | null;
  expires_at: string | null;
  disabled: boolean;
  disabled_at: string | null;
  created_at: string;
}

function giftCodeFromRow(row: GiftCodeDbRow): GiftCodeRecord {
  const rawRewards = isRecord(row.rewards) ? row.rewards : {};
  const rewards: GiftCodeRewards = {};
  if (typeof rawRewards.gold === "number" && Number.isFinite(rawRewards.gold) && rawRewards.gold > 0) {
    rewards.gold = Math.floor(rawRewards.gold);
  }
  if (Array.isArray(rawRewards.items) && rawRewards.items.length > 0) {
    rewards.items = rawRewards.items as GiftCodeRewardItem[];
  }
  return {
    code: row.code,
    campaign: row.campaign,
    rewards,
    maxTotalUses: row.max_total_uses,
    usedCount: row.used_count,
    minLevel: row.min_level,
    minAccountAgeHours: row.min_account_age_hours,
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    disabled: row.disabled,
    disabledAt: row.disabled_at,
    createdAt: row.created_at,
  };
}

/** Supabase service-role persistence adapter backed by public.gift_codes and redeem_gift_code_atomic RPC. */
export class SupabaseGiftCodeStore implements GiftCodeStore {
  constructor(private readonly client: SupabaseClient) {}

  static fromEnvironment(): SupabaseGiftCodeStore | null {
    const url = process.env.SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url && !serviceKey) return null;
    if (!url || !serviceKey) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must both be configured.");
    }
    return new SupabaseGiftCodeStore(
      createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    );
  }

  async recordAuditLog(
    entry: Omit<GiftCodeAuditLogRecord, "id" | "createdAt">,
    _nowMs: number
  ): Promise<void> {
    const { error } = await this.client.from("gift_code_audit_logs").insert({
      code: entry.code,
      user_id: entry.userId,
      outcome: entry.outcome,
      reason: entry.reason,
      ip_or_key: entry.ipOrKey,
    });
    if (error) {
      throw new GiftCodeServiceError(
        503,
        "GIFT_CODE_STORAGE_ERROR",
        "Không thể ghi nhật ký kiểm tra mã quà tặng.",
        undefined,
        { cause: error }
      );
    }
  }

  async createCode(record: GiftCodeRecord): Promise<GiftCodeRecord> {
    const { data, error } = await this.client
      .from("gift_codes")
      .insert({
        code: record.code,
        campaign: record.campaign,
        rewards: record.rewards,
        max_total_uses: record.maxTotalUses,
        used_count: record.usedCount,
        min_level: record.minLevel,
        min_account_age_hours: record.minAccountAgeHours,
        starts_at: record.startsAt,
        expires_at: record.expiresAt,
        disabled: record.disabled,
        disabled_at: record.disabledAt,
      })
      .select("*")
      .single();
    if (error) {
      if (error.code === "23505") {
        throw new GiftCodeServiceError(
          409,
          "GIFT_CODE_CONFLICT",
          `Mã quà tặng "${record.code}" đã tồn tại.`,
          undefined,
          { cause: error }
        );
      }
      throw new GiftCodeServiceError(
        503,
        "GIFT_CODE_STORAGE_ERROR",
        "Không thể tạo mã quà tặng trên cơ sở dữ liệu.",
        undefined,
        { cause: error }
      );
    }
    return giftCodeFromRow(data as GiftCodeDbRow);
  }

  async bulkCreateCodes(records: GiftCodeRecord[]): Promise<GiftCodeRecord[]> {
    const { data, error } = await this.client
      .from("gift_codes")
      .insert(
        records.map((record) => ({
          code: record.code,
          campaign: record.campaign,
          rewards: record.rewards,
          max_total_uses: record.maxTotalUses,
          used_count: record.usedCount,
          min_level: record.minLevel,
          min_account_age_hours: record.minAccountAgeHours,
          starts_at: record.startsAt,
          expires_at: record.expiresAt,
          disabled: record.disabled,
          disabled_at: record.disabledAt,
        }))
      )
      .select("*");
    if (error) {
      if (error.code === "23505") {
        throw new GiftCodeServiceError(
          409,
          "GIFT_CODE_CONFLICT",
          "Một hoặc nhiều mã trong lô bị trùng.",
          undefined,
          { cause: error }
        );
      }
      throw new GiftCodeServiceError(
        503,
        "GIFT_CODE_STORAGE_ERROR",
        "Không thể tạo hàng loạt mã quà tặng.",
        undefined,
        { cause: error }
      );
    }
    return (Array.isArray(data) ? data : []).map((row) => giftCodeFromRow(row as GiftCodeDbRow));
  }

  async setCodeDisabled(code: string, disabled: boolean, nowMs: number): Promise<GiftCodeRecord> {
    const { data, error } = await this.client
      .from("gift_codes")
      .update({
        disabled,
        disabled_at: disabled ? new Date(nowMs).toISOString() : null,
      })
      .eq("code", code)
      .select("*")
      .maybeSingle();
    if (error) {
      throw new GiftCodeServiceError(
        503,
        "GIFT_CODE_STORAGE_ERROR",
        "Không thể cập nhật trạng thái mã quà tặng.",
        undefined,
        { cause: error }
      );
    }
    if (!data) {
      throw new GiftCodeServiceError(404, "GIFT_CODE_NOT_FOUND", "Mã quà tặng không tồn tại.");
    }
    return giftCodeFromRow(data as GiftCodeDbRow);
  }

  async getCode(code: string): Promise<GiftCodeRecord | null> {
    const { data, error } = await this.client
      .from("gift_codes")
      .select("*")
      .eq("code", code)
      .maybeSingle();
    if (error) {
      throw new GiftCodeServiceError(
        503,
        "GIFT_CODE_STORAGE_ERROR",
        "Không thể truy vấn mã quà tặng.",
        undefined,
        { cause: error }
      );
    }
    return data ? giftCodeFromRow(data as GiftCodeDbRow) : null;
  }

  async listCodes(filter: GiftCodeListFilter = {}): Promise<GiftCodeRecord[]> {
    let query = this.client
      .from("gift_codes")
      .select("*")
      .order("created_at", { ascending: false });
    if (filter.campaign !== undefined) {
      query = query.eq("campaign", filter.campaign.trim());
    }
    if (filter.disabled !== undefined) {
      query = query.eq("disabled", filter.disabled);
    }
    const offset = Math.max(0, Math.floor(filter.offset ?? 0));
    const limit = Math.max(1, Math.min(1000, Math.floor(filter.limit ?? 500)));
    query = query.range(offset, offset + limit - 1);
    const { data, error } = await query;
    if (error) {
      throw new GiftCodeServiceError(
        503,
        "GIFT_CODE_STORAGE_ERROR",
        "Không thể tải danh sách mã quà tặng.",
        undefined,
        { cause: error }
      );
    }
    return (Array.isArray(data) ? data : []).map((row) => giftCodeFromRow(row as GiftCodeDbRow));
  }

  async getRedemptionHistory(filter: GiftCodeHistoryFilter = {}): Promise<GiftCodeHistoryResult> {
    const offset = Math.max(0, Math.floor(filter.offset ?? 0));
    const limit = Math.max(1, Math.min(1000, Math.floor(filter.limit ?? 200)));
    const codeFilter = filter.code ? normalizeGiftCode(filter.code) : undefined;
    const userFilter = filter.userId?.trim() || undefined;

    let redQuery = this.client
      .from("gift_code_redemptions")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });
    if (codeFilter) redQuery = redQuery.eq("code", codeFilter);
    if (userFilter) redQuery = redQuery.eq("user_id", userFilter);
    redQuery = redQuery.range(offset, offset + limit - 1);

    let logQuery = this.client
      .from("gift_code_audit_logs")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });
    if (codeFilter) logQuery = logQuery.eq("code", codeFilter);
    if (userFilter) logQuery = logQuery.eq("user_id", userFilter);
    if (filter.outcome) logQuery = logQuery.eq("outcome", filter.outcome);
    logQuery = logQuery.range(offset, offset + limit - 1);

    const [redRes, logRes] = await Promise.all([redQuery, logQuery]);
    if (redRes.error || logRes.error) {
      throw new GiftCodeServiceError(
        503,
        "GIFT_CODE_STORAGE_ERROR",
        "Không thể tải lịch sử đổi mã quà tặng.",
        undefined,
        { cause: redRes.error ?? logRes.error ?? undefined }
      );
    }

    const redemptions: GiftCodeRedemptionRecord[] = (redRes.data ?? []).map((r) => ({
      id: r.id,
      code: r.code,
      userId: r.user_id,
      status: r.status,
      mailId: r.mail_id ?? null,
      idempotencyKey: r.idempotency_key ?? null,
      createdAt: r.created_at,
    }));
    const auditLogs: GiftCodeAuditLogRecord[] = (logRes.data ?? []).map((l) => ({
      id: l.id,
      code: l.code,
      userId: l.user_id ?? null,
      outcome: l.outcome as GiftCodeAuditOutcome,
      reason: l.reason ?? "",
      ipOrKey: l.ip_or_key ?? "",
      createdAt: l.created_at,
    }));

    return {
      redemptions,
      auditLogs,
      totalRedemptions: redRes.count ?? redemptions.length,
      totalAuditLogs: logRes.count ?? auditLogs.length,
    };
  }

  async redeemCode(ctx: StoreRedeemContext): Promise<RedeemGiftCodeResult> {
    const { data, error } = await this.client.rpc("redeem_gift_code_atomic", {
      p_user_id: ctx.userId,
      p_code: ctx.rawCode,
      p_idempotency_key: ctx.idempotencyKey,
      p_ip_or_key: ctx.ipOrKey,
      p_character_slot: ctx.characterSlot,
      p_player_level:
        ctx.fallbackPlayerLevel !== undefined
          ? Math.max(1, Math.min(100, Math.floor(ctx.fallbackPlayerLevel)))
          : null,
    });
    if (error) {
      throw new GiftCodeServiceError(
        503,
        "GIFT_CODE_STORAGE_ERROR",
        "Dịch vụ đổi mã quà tặng tạm thời không phản hồi.",
        undefined,
        { cause: error }
      );
    }
    if (!isRecord(data)) {
      throw new GiftCodeServiceError(
        502,
        "GIFT_CODE_STORAGE_ERROR",
        "Dữ liệu phản hồi đổi mã từ máy chủ không hợp lệ."
      );
    }
    if (data.ok !== true) {
      const status = typeof data.statusCode === "number" ? data.statusCode : 400;
      const errCode =
        typeof data.errorCode === "string"
          ? (data.errorCode as GiftCodeErrorCode)
          : "GIFT_CODE_STORAGE_ERROR";
      const message =
        typeof data.message === "string" ? data.message : "Không thể đổi mã quà tặng.";
      throw new GiftCodeServiceError(status, errCode, message);
    }
    return {
      ok: true,
      idempotentReplay: data.idempotentReplay === true,
      code: String(data.code ?? ctx.normalizedCode),
      campaign: String(data.campaign ?? "general"),
      redemptionId: String(data.redemptionId ?? ""),
      mailId: String(data.mailId ?? ""),
      rewards: cloneGiftCodeRewards((isRecord(data.rewards) ? data.rewards : {}) as GiftCodeRewards),
      remainingUses:
        typeof data.remainingUses === "number" ? Math.max(0, Math.floor(data.remainingUses)) : 0,
      message:
        typeof data.message === "string"
          ? data.message
          : "Đổi mã quà tặng thành công! Vui lòng kiểm tra Hòm Thư để nhận quà.",
    };
  }
}

/** Rate-limited, concurrency-safe Gift Code redemption and admin management service. */
export class GiftCodeService {
  readonly store: GiftCodeStore;
  private readonly mailboxPort: MailboxDeliveryPort;
  private readonly eligibilityProvider?: GiftCodeEligibilityProvider;
  private readonly nowProvider: () => number;
  private readonly rateLimiter: SlidingWindowRateLimiter;
  private readonly mailTtlDays: number;

  constructor(options: GiftCodeServiceOptions = {}) {
    this.store = options.store ?? new MemoryGiftCodeStore();
    this.mailboxPort = options.mailboxPort ?? new InMemoryMailboxDeliveryPort();
    this.eligibilityProvider = options.eligibilityProvider;
    this.nowProvider = options.nowProvider ?? (() => Date.now());
    this.rateLimiter = new SlidingWindowRateLimiter(options.rateLimit);
    this.mailTtlDays = Math.max(1, Math.min(365, Math.floor(options.mailTtlDays ?? DEFAULT_GIFT_CODE_MAIL_TTL_DAYS)));
  }

  /** Redeems a gift code for an authenticated player and delivers rewards via MailboxDeliveryPort. */
  async redeemCode(input: RedeemGiftCodeInput): Promise<RedeemGiftCodeResult> {
    const nowMs = this.nowProvider();
    const userId = typeof input.userId === "string" ? input.userId.trim() : "";
    if (!userId) {
      throw new GiftCodeServiceError(401, "UNAUTHORIZED", "Vui lòng đăng nhập để đổi mã quà tặng.");
    }
    if (typeof input.idempotencyKey !== "string" || !UUID_REGEX.test(input.idempotencyKey)) {
      throw new GiftCodeServiceError(
        400,
        "GIFT_CODE_INVALID_INPUT",
        "Idempotency-Key phải là UUID hợp lệ."
      );
    }
    const characterSlot = input.characterSlot ?? 1;
    if (!Number.isInteger(characterSlot) || characterSlot < 1 || characterSlot > 3) {
      throw new GiftCodeServiceError(400, "GIFT_CODE_INVALID_INPUT", "Ô nhân vật không hợp lệ.");
    }

    const rawCode = typeof input.code === "string" ? input.code : "";
    const normalizedCode = normalizeGiftCode(rawCode);
    const ipOrKey = (input.ipOrKey ?? "").trim().slice(0, 128);

    const limitResult = this.rateLimiter.consume(userId, ipOrKey, nowMs);
    if (!limitResult.allowed) {
      const msg = `Bạn đã thử nhập mã quá nhiều lần. Vui lòng thử lại sau ${limitResult.retryAfterSeconds} giây.`;
      await this.store.recordAuditLog(
        {
          code: normalizedCode || rawCode.trim().toUpperCase().slice(0, 64),
          userId,
          outcome: "rate_limited",
          reason: msg,
          ipOrKey,
        },
        nowMs
      );
      throw new GiftCodeServiceError(
        429,
        "GIFT_CODE_RATE_LIMITED",
        msg,
        limitResult.retryAfterSeconds
      );
    }

    return this.store.redeemCode({
      userId,
      rawCode,
      normalizedCode,
      idempotencyKey: input.idempotencyKey,
      ipOrKey,
      characterSlot,
      fallbackPlayerLevel: input.playerLevel,
      nowMs,
      mailTtlDays: this.mailTtlDays,
      mailboxPort: this.mailboxPort,
      eligibilityProvider: this.eligibilityProvider,
    });
  }

  /** Creates a single gift code with validated rewards, eligibility, and usage window. */
  async createCode(input: CreateGiftCodeInput): Promise<GiftCodeRecord> {
    const nowMs = this.nowProvider();
    const code = normalizeGiftCode(input.code ?? "");
    if (!isValidGiftCodeFormat(code)) {
      throw new GiftCodeServiceError(
        400,
        "GIFT_CODE_INVALID_FORMAT",
        "Mã quà tặng phải dài 4–32 ký tự (chỉ gồm A-Z, 0-9, _ hoặc -)."
      );
    }
    const record = this.buildValidatedRecord(code, input, nowMs);
    return this.store.createCode(record);
  }

  /** Generates and persists a batch of unique non-ambiguous gift codes with a shared configuration. */
  async bulkCreateCodes(input: BulkCreateGiftCodesInput): Promise<BulkCreateGiftCodesResult> {
    const nowMs = this.nowProvider();
    if (!Number.isInteger(input.count) || input.count < 1 || input.count > MAX_BULK_GIFT_CODE_COUNT) {
      throw new GiftCodeServiceError(
        400,
        "GIFT_CODE_INVALID_INPUT",
        `Số lượng mã tạo hàng loạt phải từ 1 đến ${MAX_BULK_GIFT_CODE_COUNT}.`
      );
    }
    const randomLength = input.randomLength ?? 8;
    const prefix = (input.prefix ?? "").trim().toUpperCase();
    // Validate base config before generating random suffixes.
    const sampleCode = generateRandomGiftCode(prefix, randomLength);
    const baseTemplate = this.buildValidatedRecord(
      sampleCode,
      {
        code: sampleCode,
        campaign: input.campaign,
        rewards: input.rewards,
        maxTotalUses: input.maxTotalUses ?? 1,
        minLevel: input.minLevel,
        minAccountAgeHours: input.minAccountAgeHours,
        startsAt: input.startsAt,
        expiresAt: input.expiresAt,
        disabled: input.disabled,
      },
      nowMs
    );

    const existing = new Set((await this.store.listCodes({ limit: 1000 })).map((c) => c.code));
    const generated = new Set<string>();
    const maxAttempts = input.count * 25;
    let attempts = 0;

    while (generated.size < input.count && attempts < maxAttempts) {
      attempts += 1;
      const candidate = generateRandomGiftCode(prefix, randomLength);
      if (existing.has(candidate) || generated.has(candidate)) continue;
      generated.add(candidate);
    }

    if (generated.size < input.count) {
      throw new GiftCodeServiceError(
        409,
        "GIFT_CODE_CONFLICT",
        "Không thể sinh đủ mã duy nhất với độ dài đã chọn."
      );
    }

    const records: GiftCodeRecord[] = Array.from(generated).map((code) => ({
      ...cloneGiftCodeRecord(baseTemplate),
      code,
    }));
    const saved = await this.store.bulkCreateCodes(records);
    return {
      codes: saved,
      generatedCodes: saved.map((c) => c.code),
    };
  }

  /** Immediately disables or re-enables a gift code. */
  async disableCode(code: string, disabled = true): Promise<GiftCodeRecord> {
    const normalized = normalizeGiftCode(code ?? "");
    if (!isValidGiftCodeFormat(normalized)) {
      throw new GiftCodeServiceError(
        400,
        "GIFT_CODE_INVALID_FORMAT",
        "Mã quà tặng phải dài 4–32 ký tự (chỉ gồm A-Z, 0-9, _ hoặc -)."
      );
    }
    return this.store.setCodeDisabled(normalized, disabled, this.nowProvider());
  }

  async getCode(code: string): Promise<GiftCodeRecord | null> {
    const normalized = normalizeGiftCode(code ?? "");
    if (!isValidGiftCodeFormat(normalized)) return null;
    return this.store.getCode(normalized);
  }

  async listCodes(filter?: GiftCodeListFilter): Promise<GiftCodeRecord[]> {
    return this.store.listCodes(filter);
  }

  /** Exports matching gift codes as RFC 4180 CSV for operations and partner distribution. */
  async exportCodesCsv(filter?: GiftCodeListFilter): Promise<string> {
    const codes = await this.store.listCodes(filter);
    const header = [
      "code",
      "campaign",
      "max_total_uses",
      "used_count",
      "remaining_uses",
      "min_level",
      "min_account_age_hours",
      "starts_at",
      "expires_at",
      "disabled",
      "disabled_at",
      "gold",
      "items_json",
      "created_at",
    ].join(",");

    const lines = codes.map((c) => {
      const remaining = Math.max(0, c.maxTotalUses - c.usedCount);
      return [
        csvEscapeCell(c.code),
        csvEscapeCell(c.campaign, true),
        String(c.maxTotalUses),
        String(c.usedCount),
        String(remaining),
        String(c.minLevel),
        String(c.minAccountAgeHours),
        csvEscapeCell(c.startsAt ?? ""),
        csvEscapeCell(c.expiresAt ?? ""),
        c.disabled ? "true" : "false",
        csvEscapeCell(c.disabledAt ?? ""),
        String(c.rewards.gold ?? 0),
        csvEscapeCell(JSON.stringify(c.rewards.items ?? []), true),
        csvEscapeCell(c.createdAt),
      ].join(",");
    });

    return [header, ...lines].join("\n");
  }

  async getRedemptionHistory(filter?: GiftCodeHistoryFilter): Promise<GiftCodeHistoryResult> {
    return this.store.getRedemptionHistory(filter);
  }

  private buildValidatedRecord(
    code: string,
    input: Omit<CreateGiftCodeInput, "code"> & { code?: string },
    nowMs: number
  ): GiftCodeRecord {
    const campaign = (input.campaign ?? "general").trim().slice(0, 64) || "general";
    const rewards = sanitizeGiftCodeRewards(input.rewards);

    if (
      typeof input.maxTotalUses !== "number" ||
      !Number.isInteger(input.maxTotalUses) ||
      input.maxTotalUses < 1 ||
      input.maxTotalUses > 1_000_000
    ) {
      throw new GiftCodeServiceError(
        400,
        "GIFT_CODE_INVALID_INPUT",
        "Số lượt sử dụng tối đa phải là số nguyên từ 1 đến 1.000.000."
      );
    }

    const minLevel = input.minLevel ?? 1;
    if (!Number.isInteger(minLevel) || minLevel < 1 || minLevel > 100) {
      throw new GiftCodeServiceError(
        400,
        "GIFT_CODE_INVALID_INPUT",
        "Cấp độ tối thiểu phải từ 1 đến 100."
      );
    }

    const minAccountAgeHours = input.minAccountAgeHours ?? 0;
    if (!Number.isInteger(minAccountAgeHours) || minAccountAgeHours < 0 || minAccountAgeHours > 100_000) {
      throw new GiftCodeServiceError(
        400,
        "GIFT_CODE_INVALID_INPUT",
        "Tuổi tài khoản tối thiểu (giờ) phải >= 0."
      );
    }

    const startsAt = parseOptionalIsoDate(input.startsAt, "bắt đầu");
    const expiresAt = parseOptionalIsoDate(input.expiresAt, "hết hạn");
    if (startsAt && expiresAt && Date.parse(expiresAt) <= Date.parse(startsAt)) {
      throw new GiftCodeServiceError(
        400,
        "GIFT_CODE_INVALID_INPUT",
        "Thời gian hết hạn phải sau thời gian bắt đầu."
      );
    }

    const disabled = input.disabled === true;
    const nowIso = new Date(nowMs).toISOString();

    return {
      code,
      campaign,
      rewards,
      maxTotalUses: input.maxTotalUses,
      usedCount: 0,
      minLevel,
      minAccountAgeHours,
      startsAt,
      expiresAt,
      disabled,
      disabledAt: disabled ? nowIso : null,
      createdAt: nowIso,
    };
  }
}
