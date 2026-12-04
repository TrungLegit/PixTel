import { createHash, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ITEMS } from "../src/data/items";
import type {
  InfusableElement,
  ItemDef,
  ItemInstance,
  SaveDataV2,
  SaveDataV3,
  StatBonus,
} from "../src/data/types";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import { PlayerDataError } from "./playerDataError";
import type { PlayerSaveRecord } from "./playerDataRepository";

export const MIN_BAG_CAPACITY = 40;
export const MAX_BAG_CAPACITY = 80;
export const MAX_STACK_QTY = 9999;
export const MAX_PLAYER_GOLD = 1_000_000_000;
export const MAX_ATTACHMENTS_PER_MAIL = 50;
export const DEFAULT_MAIL_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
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
const BONUS_STAT_KEYS: readonly (keyof StatBonus)[] = [
  "atk",
  "mag",
  "def",
  "maxHp",
  "spd",
  "aspdPct",
  "crit",
  "critRate",
  "critDmgPct",
  "moveSpeed",
  "moveSpeedPct",
  "lifestealPct",
  "fireResPct",
  "elementBonus",
  "maxStamina",
  "staminaCostPct",
  "poiseBreakPct",
  "skillCdPct",
];

export type MailboxErrorCode =
  | "MAIL_INVALID_INPUT"
  | "MAIL_NOT_FOUND"
  | "MAIL_EXPIRED"
  | "MAIL_ALREADY_CLAIMED"
  | "MAIL_IDEMPOTENCY_REUSED"
  | "MAIL_SAVE_NOT_FOUND"
  | "MAIL_SAVE_TOO_LARGE"
  | "MAIL_PROFILE_NOT_FOUND"
  | "MAIL_STORE_UNAVAILABLE";

/** Domain error for mailbox operations, inheriting PlayerDataError HTTP status mapping. */
export class MailboxError extends PlayerDataError {
  constructor(
    message: string,
    statusCode: number,
    readonly code: MailboxErrorCode,
    options?: ErrorOptions
  ) {
    super(message, statusCode, options);
    this.name = "MailboxError";
  }
}

export interface MailItemAttachment {
  defId: string;
  qty: number;
  enhanceLevel?: number;
  infusedElement?: InfusableElement;
  bonusStats?: StatBonus;
}

export interface MailAttachments {
  gold?: number;
  items?: MailItemAttachment[];
}

export interface PlayerMailRecord {
  id: string;
  userId: string;
  sourceKind: string;
  sourceRef: string | null;
  title: string;
  body: string;
  attachments: {
    gold: number;
    items: MailItemAttachment[];
  };
  claimedAttachmentIndices: number[];
  goldClaimed: boolean;
  readAt: string | null;
  claimedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface PlayerMailView extends PlayerMailRecord {
  isRead: boolean;
  isExpired: boolean;
  remainingGold: number;
  remainingItems: MailItemAttachment[];
  partialClaim: boolean;
  fullyClaimed: boolean;
  hasUnclaimedRewards: boolean;
}

export interface SendMailInput {
  userId: string;
  sourceKind: string;
  sourceRef?: string | null;
  title: string;
  body?: string;
  attachments?: MailAttachments;
  expiresAt?: string | number | Date | null;
}

export interface SendMailResult {
  mail: PlayerMailView;
  deduplicated: boolean;
}

export interface ListMailOptions {
  includeExpired?: boolean;
}

export interface ListMailResult {
  mails: PlayerMailView[];
  unreadCount: number;
  claimableCount: number;
  serverNow: string;
}

export interface ClaimMailResult {
  claimedGold: number;
  claimedItems: MailItemAttachment[];
  remainingItems: MailItemAttachment[];
  partialClaim: boolean;
  fullyClaimed: boolean;
  transferred: boolean;
  mail: PlayerMailView;
  save: SaveDataV3;
  version: number;
}

export interface ClaimAllEligibleResult {
  results: ClaimMailResult[];
  claimedMailCount: number;
  partialMailCount: number;
  fullyClaimedMailCount: number;
  totalClaimedGold: number;
  totalClaimedItems: MailItemAttachment[];
  remainingItemsCount: number;
  save: SaveDataV3;
  version: number;
}

/** Injected port for Phase 7 systems (Attendance, Events, Gift Codes) to deliver full-bag-safe rewards. */
export interface MailboxDeliveryPort {
  sendMail(input: SendMailInput, now?: number): Promise<SendMailResult>;
}

export interface ValidatedSendMailInput {
  userId: string;
  sourceKind: string;
  sourceRef: string | null;
  title: string;
  body: string;
  attachments: {
    gold: number;
    items: MailItemAttachment[];
  };
  expiresAt: string | null;
  nowMs: number;
}

export interface ClaimStoreContext {
  userId: string;
  mailId: string;
  characterSlot: number;
  idempotencyKey: string;
  requestHash: string;
  nowMs: number;
  itemLookup: (defId: string) => ItemDef | undefined;
  stackableDefIds: string[];
}

export interface ClaimAllStoreContext {
  userId: string;
  characterSlot: number;
  idempotencyKeyPrefix: string;
  batchIdempotencyKey: string;
  requestHash: string;
  nowMs: number;
  itemLookup: (defId: string) => ItemDef | undefined;
  stackableDefIds: string[];
}

export interface MailboxStore {
  sendMail(input: ValidatedSendMailInput): Promise<{ mail: PlayerMailRecord; deduplicated: boolean }>;
  listMail(userId: string): Promise<PlayerMailRecord[]>;
  markRead(userId: string, mailId: string, nowMs: number): Promise<PlayerMailRecord>;
  claimMailAtomic(ctx: ClaimStoreContext): Promise<ClaimMailResult>;
  claimAllAtomic(ctx: ClaimAllStoreContext): Promise<ClaimAllEligibleResult>;
  cleanupExpiredIdempotencyKeys?(): Promise<number>;
}

export interface MailboxSaveAdapter {
  getSave(userId: string, characterSlot: number): Promise<PlayerSaveRecord | null>;
  putSave(
    userId: string,
    characterSlot: number,
    save: SaveDataV2,
    expectedVersion: number,
    idempotencyKey: string
  ): Promise<PlayerSaveRecord>;
}

export interface MailboxServiceOptions {
  nowProvider?: () => number;
  itemLookup?: (defId: string) => ItemDef | undefined;
  getAllItems?: () => Record<string, ItemDef>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

function deriveUuidFromSeed(seed: string): string {
  const bytes = createHash("sha256").update(seed).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function sanitizeBonusStats(raw: unknown): StatBonus | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Partial<StatBonus> = {};
  for (const key of BONUS_STAT_KEYS) {
    const val = raw[key];
    if (typeof val === "number") {
      if (!Number.isFinite(val)) {
        throw new MailboxError("Chỉ số phụ trang bị đính kèm không hợp lệ.", 400, "MAIL_INVALID_INPUT");
      }
      const clamped = Math.max(-10_000, Math.min(10_000, val));
      out[key] = Object.is(clamped, -0) ? 0 : clamped;
    }
  }
  return Object.keys(out).length > 0 ? (out as StatBonus) : undefined;
}

function cloneAttachment(item: MailItemAttachment): MailItemAttachment {
  return {
    defId: item.defId,
    qty: item.qty,
    ...(item.enhanceLevel !== undefined ? { enhanceLevel: item.enhanceLevel } : {}),
    ...(item.infusedElement !== undefined ? { infusedElement: item.infusedElement } : {}),
    ...(item.bonusStats ? { bonusStats: { ...item.bonusStats } } : {}),
  };
}

function computeBagCapacity(save: SaveDataV2): number {
  const backpackTier = Math.max(0, Math.min(4, Math.floor(save.backpackTier ?? 0)));
  const tierCap = MIN_BAG_CAPACITY + backpackTier * 10;
  const rawCap = typeof save.bagCapacity === "number" && Number.isFinite(save.bagCapacity)
    ? Math.floor(save.bagCapacity)
    : MIN_BAG_CAPACITY;
  return Math.max(MIN_BAG_CAPACITY, Math.min(MAX_BAG_CAPACITY, Math.max(tierCap, rawCap)));
}

function collectUsedUids(save: SaveDataV2): Set<string> {
  const used = new Set<string>();
  for (const eq of Object.values(save.equipment ?? {})) {
    if (eq?.uid) used.add(eq.uid);
  }
  for (const item of save.bag ?? []) {
    if (item?.uid) used.add(item.uid);
  }
  for (const item of save.stash ?? []) {
    if (item?.uid) used.add(item.uid);
  }
  return used;
}

function allocateMailItemUid(
  mailId: string,
  attachmentIdx: number,
  copySeq: number,
  usedUids: Set<string>
): string {
  const cleanMail = mailId.replace(/-/g, "").slice(0, 32);
  let suffix = 0;
  let candidate = `mail_${cleanMail}_${attachmentIdx}_${copySeq}`.slice(0, 96);
  while (usedUids.has(candidate)) {
    suffix += 1;
    candidate = `mail_${cleanMail}_${attachmentIdx}_${copySeq}_${suffix}`.slice(0, 96);
  }
  usedUids.add(candidate);
  return candidate;
}

export function isMailExpired(mail: Pick<PlayerMailRecord, "expiresAt">, nowMs: number): boolean {
  if (!mail.expiresAt) return false;
  const expiresMs = Date.parse(mail.expiresAt);
  return Number.isFinite(expiresMs) && expiresMs <= nowMs;
}

/** Derives UI-safe view flags (remainingGold, remainingItems, partialClaim, fullyClaimed) from raw mail row. */
export function buildMailView(mail: PlayerMailRecord, nowMs: number): PlayerMailView {
  const claimedSet = new Set(mail.claimedAttachmentIndices);
  const items = mail.attachments.items ?? [];
  const remainingItems = items
    .filter((_, idx) => !claimedSet.has(idx))
    .map(cloneAttachment);
  const goldTotal = Math.max(0, Math.floor(mail.attachments.gold ?? 0));
  const remainingGold = !mail.goldClaimed && goldTotal > 0 ? goldTotal : 0;
  const goldDone = mail.goldClaimed || goldTotal === 0;
  const fullyClaimed = mail.claimedAt !== null || (goldDone && remainingItems.length === 0);
  const anyClaimed = mail.goldClaimed || claimedSet.size > 0;
  const partialClaim = !fullyClaimed && anyClaimed;
  const hasUnclaimedRewards = remainingGold > 0 || remainingItems.length > 0;

  return {
    ...deepClone(mail),
    isRead: mail.readAt !== null,
    isExpired: isMailExpired(mail, nowMs),
    remainingGold,
    remainingItems,
    partialClaim,
    fullyClaimed,
    hasUnclaimedRewards,
  };
}

/**
 * Pure transactional claim helper: transfers gold + any items that fit bag capacity/stacks,
 * keeping all unfitting equipment/overflow items safely unclaimed inside the mailbox.
 */
function applyMailClaimToSnapshot(
  mailInput: PlayerMailRecord,
  saveRecord: PlayerSaveRecord,
  nowMs: number,
  itemLookup: (defId: string) => ItemDef | undefined
): {
  result: ClaimMailResult;
  nextMail: PlayerMailRecord;
  nextSave: SaveDataV3;
  nextVersion: number;
} {
  const mail = deepClone(mailInput);
  const sanitizedBase = sanitizeSaveData(saveRecord.save);
  if (!sanitizedBase) {
    throw new MailboxError("Dữ liệu save không hợp lệ.", 502, "MAIL_SAVE_NOT_FOUND");
  }
  const save = deepClone(sanitizedBase);
  const bagCapacity = computeBagCapacity(save);
  save.bagCapacity = bagCapacity;
  const usedUids = collectUsedUids(save);

  const claimedIndices = new Set<number>(mail.claimedAttachmentIndices);
  let claimedGold = 0;
  let nextGoldClaimed = mail.goldClaimed;
  const mailGold = Math.max(0, Math.floor(mail.attachments.gold ?? 0));

  if (!mail.goldClaimed && mailGold > 0) {
    const currentGold = Math.max(0, Math.floor(save.player.gold ?? 0));
    if (currentGold + mailGold <= MAX_PLAYER_GOLD) {
      save.player.gold = currentGold + mailGold;
      claimedGold = mailGold;
      nextGoldClaimed = true;
    }
  }

  const claimedItems: MailItemAttachment[] = [];
  let stackSeq = 0;

  for (let idx = 0; idx < mail.attachments.items.length; idx += 1) {
    if (claimedIndices.has(idx)) continue;
    const att = mail.attachments.items[idx];
    const def = itemLookup(att.defId);
    if (!def) continue;

    if (def.category !== "equipment") {
      // Non-equipment stacks merge into existing stacks up to 9999 without using new slots.
      let existingSpace = 0;
      for (const slot of save.bag) {
        if (slot.defId === att.defId && slot.qty < MAX_STACK_QTY) {
          existingSpace += MAX_STACK_QTY - slot.qty;
        }
      }
      const overflow = Math.max(0, att.qty - existingSpace);
      const slotsNeeded = overflow > 0 ? Math.ceil(overflow / MAX_STACK_QTY) : 0;
      const freeSlots = Math.max(0, bagCapacity - save.bag.length);

      if (slotsNeeded <= freeSlots) {
        let remaining = att.qty;
        for (const slot of save.bag) {
          if (remaining <= 0) break;
          if (slot.defId === att.defId && slot.qty < MAX_STACK_QTY) {
            const add = Math.min(remaining, MAX_STACK_QTY - slot.qty);
            slot.qty += add;
            remaining -= add;
          }
        }
        while (remaining > 0) {
          const chunk = Math.min(remaining, MAX_STACK_QTY);
          stackSeq += 1;
          save.bag.push({
            uid: allocateMailItemUid(mail.id, idx, stackSeq, usedUids),
            defId: att.defId,
            qty: chunk,
            enhanceLevel: 0,
            pityBonus: 0,
          });
          remaining -= chunk;
        }
        claimedIndices.add(idx);
        claimedItems.push(cloneAttachment(att));
      }
    } else {
      // Equipment items are never stacked: each piece requires 1 bag slot.
      const freeSlots = Math.max(0, bagCapacity - save.bag.length);
      if (att.qty <= freeSlots) {
        const enhanceLevel = Math.max(0, Math.min(10, Math.floor(att.enhanceLevel ?? 0)));
        for (let copy = 1; copy <= att.qty; copy += 1) {
          const instance: ItemInstance = {
            uid: allocateMailItemUid(mail.id, idx, copy, usedUids),
            defId: att.defId,
            qty: 1,
            enhanceLevel,
            pityBonus: 0,
          };
          if (att.infusedElement && VALID_INFUSABLE_ELEMENTS.has(att.infusedElement)) {
            instance.infusedElement = att.infusedElement;
          }
          if (att.bonusStats) {
            instance.bonusStats = { ...att.bonusStats };
          }
          save.bag.push(instance);
        }
        claimedIndices.add(idx);
        claimedItems.push(cloneAttachment(att));
      }
    }
  }

  const transferred = claimedGold > 0 || claimedItems.length > 0;
  const nowIso = new Date(nowMs).toISOString();

  const sortedClaimedIndices = Array.from(claimedIndices).sort((a, b) => a - b);
  mail.goldClaimed = nextGoldClaimed;
  mail.claimedAttachmentIndices = sortedClaimedIndices;

  const goldDone = nextGoldClaimed || mailGold === 0;
  const remainingItems = mail.attachments.items
    .filter((_, idx) => !claimedIndices.has(idx))
    .map(cloneAttachment);
  const fullyClaimed = goldDone && remainingItems.length === 0;
  const anyClaimed = nextGoldClaimed || sortedClaimedIndices.length > 0;
  const partialClaim = !fullyClaimed && anyClaimed;

  if (transferred) {
    save.savedAt = nowMs;
    mail.readAt = mail.readAt ?? nowIso;
    mail.claimedAt = fullyClaimed ? nowIso : null;
  }

  const nextVersion = transferred ? saveRecord.version + 1 : saveRecord.version;
  const mailView = buildMailView(mail, nowMs);

  return {
    result: {
      claimedGold,
      claimedItems,
      remainingItems,
      partialClaim,
      fullyClaimed,
      transferred,
      mail: mailView,
      save: deepClone(save),
      version: nextVersion,
    },
    nextMail: mail,
    nextSave: save,
    nextVersion,
  };
}

/** Transactional in-memory MailboxStore with per-user async mutex lock for local mode and tests. */
export class MemoryMailboxStore implements MailboxStore {
  private readonly mails = new Map<string, PlayerMailRecord>();
  private readonly sourceRefIndex = new Map<string, string>();
  private readonly saves = new Map<string, PlayerSaveRecord>();
  private readonly idempotency = new Map<
    string,
    { requestHash: string; response: ClaimMailResult | ClaimAllEligibleResult }
  >();
  private readonly userLocks = new Map<string, Promise<void>>();
  private readonly saveAdapter?: MailboxSaveAdapter;
  private readonly profiles?: Set<string>;

  constructor(options?: { saveAdapter?: MailboxSaveAdapter; registeredProfiles?: Iterable<string> }) {
    this.saveAdapter = options?.saveAdapter;
    if (options?.registeredProfiles) {
      this.profiles = new Set(options.registeredProfiles);
    }
  }

  registerProfile(userId: string) {
    this.profiles?.add(userId);
  }

  async setSave(userId: string, save: SaveDataV2, version = 1, characterSlot = 1): Promise<PlayerSaveRecord> {
    const cleaned = sanitizeSaveData(save);
    if (!cleaned) {
      throw new MailboxError("Save nhân vật không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }
    const rec: PlayerSaveRecord = {
      save: deepClone(cleaned),
      version: Math.max(1, Math.floor(version)),
      updatedAt: new Date().toISOString(),
    };
    if (this.saveAdapter) {
      const existing = await this.saveAdapter.getSave(userId, characterSlot);
      const expectedVersion = existing?.version ?? 0;
      return this.saveAdapter.putSave(userId, characterSlot, rec.save, expectedVersion, randomUUID());
    }
    this.saves.set(`${userId}:${characterSlot}`, rec);
    return deepClone(rec);
  }

  async getSave(userId: string, characterSlot = 1): Promise<PlayerSaveRecord | null> {
    if (this.saveAdapter) {
      return this.saveAdapter.getSave(userId, characterSlot);
    }
    const rec = this.saves.get(`${userId}:${characterSlot}`);
    return rec ? deepClone(rec) : null;
  }

  private withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.userLocks.get(userId) ?? Promise.resolve();
    const run = prev.catch(() => undefined).then(fn);
    const guard = run.then(
      () => undefined,
      () => undefined
    );
    this.userLocks.set(userId, guard);
    return run.finally(() => {
      if (this.userLocks.get(userId) === guard) {
        this.userLocks.delete(userId);
      }
    });
  }

  private async loadSaveOrThrow(userId: string, characterSlot: number): Promise<PlayerSaveRecord> {
    const rec = await this.getSave(userId, characterSlot);
    if (!rec) {
      throw new MailboxError("Không tìm thấy dữ liệu lưu nhân vật.", 404, "MAIL_SAVE_NOT_FOUND");
    }
    return rec;
  }

  private async persistSaveUpdate(
    userId: string,
    characterSlot: number,
    nextSave: SaveDataV3,
    currentVersion: number,
    nowMs: number
  ): Promise<PlayerSaveRecord> {
    if (this.saveAdapter) {
      return this.saveAdapter.putSave(userId, characterSlot, nextSave, currentVersion, randomUUID());
    }
    const updated: PlayerSaveRecord = {
      save: deepClone(nextSave),
      version: currentVersion + 1,
      updatedAt: new Date(nowMs).toISOString(),
    };
    this.saves.set(`${userId}:${characterSlot}`, updated);
    return deepClone(updated);
  }

  async sendMail(input: ValidatedSendMailInput): Promise<{ mail: PlayerMailRecord; deduplicated: boolean }> {
    return this.withUserLock(input.userId, async () => {
      if (this.profiles && !this.profiles.has(input.userId)) {
        throw new MailboxError("Không tìm thấy hồ sơ người chơi.", 404, "MAIL_PROFILE_NOT_FOUND");
      }

      if (input.sourceRef !== null) {
        const dedupKey = `${input.userId}:${input.sourceKind}:${input.sourceRef}`;
        const existingId = this.sourceRefIndex.get(dedupKey);
        if (existingId) {
          const existing = this.mails.get(existingId);
          if (existing) {
            return { mail: deepClone(existing), deduplicated: true };
          }
        }
      }

      const id = randomUUID();
      const record: PlayerMailRecord = {
        id,
        userId: input.userId,
        sourceKind: input.sourceKind,
        sourceRef: input.sourceRef,
        title: input.title,
        body: input.body,
        attachments: {
          gold: input.attachments.gold,
          items: input.attachments.items.map(cloneAttachment),
        },
        claimedAttachmentIndices: [],
        goldClaimed: false,
        readAt: null,
        claimedAt: null,
        expiresAt: input.expiresAt,
        createdAt: new Date(input.nowMs).toISOString(),
      };

      this.mails.set(id, record);
      if (input.sourceRef !== null) {
        this.sourceRefIndex.set(`${input.userId}:${input.sourceKind}:${input.sourceRef}`, id);
      }

      return { mail: deepClone(record), deduplicated: false };
    });
  }

  async listMail(userId: string): Promise<PlayerMailRecord[]> {
    const out: PlayerMailRecord[] = [];
    for (const mail of this.mails.values()) {
      if (mail.userId === userId) {
        out.push(deepClone(mail));
      }
    }
    out.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id));
    return out;
  }

  async markRead(userId: string, mailId: string, nowMs: number): Promise<PlayerMailRecord> {
    return this.withUserLock(userId, async () => {
      const mail = this.mails.get(mailId);
      if (!mail || mail.userId !== userId) {
        throw new MailboxError("Không tìm thấy thư.", 404, "MAIL_NOT_FOUND");
      }
      if (isMailExpired(mail, nowMs)) {
        throw new MailboxError("Thư đã hết hạn.", 410, "MAIL_EXPIRED");
      }
      if (mail.readAt === null) {
        mail.readAt = new Date(nowMs).toISOString();
      }
      return deepClone(mail);
    });
  }

  async claimMailAtomic(ctx: ClaimStoreContext): Promise<ClaimMailResult> {
    return this.withUserLock(ctx.userId, async () => {
      const idemMapKey = `${ctx.userId}:single:${ctx.idempotencyKey}`;
      const cached = this.idempotency.get(idemMapKey);
      if (cached) {
        if (cached.requestHash !== ctx.requestHash) {
          throw new MailboxError("Idempotency-Key đã được dùng cho yêu cầu khác.", 409, "MAIL_IDEMPOTENCY_REUSED");
        }
        return deepClone(cached.response as ClaimMailResult);
      }

      const mail = this.mails.get(ctx.mailId);
      if (!mail || mail.userId !== ctx.userId) {
        throw new MailboxError("Không tìm thấy thư.", 404, "MAIL_NOT_FOUND");
      }
      if (isMailExpired(mail, ctx.nowMs)) {
        throw new MailboxError("Thư đã hết hạn, không thể nhận quà.", 410, "MAIL_EXPIRED");
      }

      const view = buildMailView(mail, ctx.nowMs);
      if (view.fullyClaimed || !view.hasUnclaimedRewards) {
        throw new MailboxError("Thư này đã được nhận hết phần thưởng.", 409, "MAIL_ALREADY_CLAIMED");
      }

      const saveRecord = await this.loadSaveOrThrow(ctx.userId, ctx.characterSlot);
      const outcome = applyMailClaimToSnapshot(mail, saveRecord, ctx.nowMs, ctx.itemLookup);

      if (outcome.result.transferred) {
        const saved = await this.persistSaveUpdate(
          ctx.userId,
          ctx.characterSlot,
          outcome.nextSave,
          saveRecord.version,
          ctx.nowMs
        );
        outcome.result.save = deepClone(saved.save as SaveDataV3);
        outcome.result.version = saved.version;
        this.mails.set(mail.id, outcome.nextMail);
      }

      this.idempotency.set(idemMapKey, {
        requestHash: ctx.requestHash,
        response: deepClone(outcome.result),
      });

      return deepClone(outcome.result);
    });
  }

  async claimAllAtomic(ctx: ClaimAllStoreContext): Promise<ClaimAllEligibleResult> {
    return this.withUserLock(ctx.userId, async () => {
      const batchMapKey = `${ctx.userId}:batch:${ctx.batchIdempotencyKey}`;
      const cached = this.idempotency.get(batchMapKey);
      if (cached) {
        if (cached.requestHash !== ctx.requestHash) {
          throw new MailboxError("Idempotency-Key đã được dùng cho yêu cầu khác.", 409, "MAIL_IDEMPOTENCY_REUSED");
        }
        return deepClone(cached.response as ClaimAllEligibleResult);
      }

      let saveRecord = await this.loadSaveOrThrow(ctx.userId, ctx.characterSlot);
      const eligible = Array.from(this.mails.values())
        .filter((mail) => mail.userId === ctx.userId && !isMailExpired(mail, ctx.nowMs))
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id))
        .filter((mail) => buildMailView(mail, ctx.nowMs).hasUnclaimedRewards);

      const results: ClaimMailResult[] = [];
      let totalClaimedGold = 0;
      const totalClaimedItems: MailItemAttachment[] = [];
      let claimedMailCount = 0;
      let partialMailCount = 0;
      let fullyClaimedMailCount = 0;
      let remainingItemsCount = 0;

      for (const mail of eligible) {
        const outcome = applyMailClaimToSnapshot(mail, saveRecord, ctx.nowMs, ctx.itemLookup);
        if (outcome.result.transferred) {
          saveRecord = await this.persistSaveUpdate(
            ctx.userId,
            ctx.characterSlot,
            outcome.nextSave,
            saveRecord.version,
            ctx.nowMs
          );
          outcome.result.save = deepClone(saveRecord.save as SaveDataV3);
          outcome.result.version = saveRecord.version;
          this.mails.set(mail.id, outcome.nextMail);
          claimedMailCount += 1;
        }
        if (outcome.result.fullyClaimed) {
          fullyClaimedMailCount += 1;
        } else if (outcome.result.partialClaim) {
          partialMailCount += 1;
        }
        totalClaimedGold += outcome.result.claimedGold;
        totalClaimedItems.push(...outcome.result.claimedItems.map(cloneAttachment));
        remainingItemsCount += outcome.result.remainingItems.length;
        results.push(outcome.result);
      }

      const finalSave = sanitizeSaveData(saveRecord.save);
      if (!finalSave) {
        throw new MailboxError("Dữ liệu save không hợp lệ.", 502, "MAIL_SAVE_NOT_FOUND");
      }

      const response: ClaimAllEligibleResult = {
        results,
        claimedMailCount,
        partialMailCount,
        fullyClaimedMailCount,
        totalClaimedGold,
        totalClaimedItems,
        remainingItemsCount,
        save: deepClone(finalSave),
        version: saveRecord.version,
      };

      this.idempotency.set(batchMapKey, {
        requestHash: ctx.requestHash,
        response: deepClone(response),
      });

      return deepClone(response);
    });
  }

  async cleanupExpiredIdempotencyKeys(): Promise<number> {
    return 0;
  }
}

function mapPostgresMailboxError(error: { message?: string }, fallbackMessage: string): MailboxError {
  const msg = error.message ?? "";
  if (msg.includes("profile_not_found")) {
    return new MailboxError("Không tìm thấy hồ sơ người chơi.", 404, "MAIL_PROFILE_NOT_FOUND", { cause: error });
  }
  if (msg.includes("mail_not_found")) {
    return new MailboxError("Không tìm thấy thư.", 404, "MAIL_NOT_FOUND", { cause: error });
  }
  if (msg.includes("mail_expired")) {
    return new MailboxError("Thư đã hết hạn, không thể nhận quà.", 410, "MAIL_EXPIRED", { cause: error });
  }
  if (msg.includes("mail_already_claimed")) {
    return new MailboxError("Thư này đã được nhận hết phần thưởng.", 409, "MAIL_ALREADY_CLAIMED", { cause: error });
  }
  if (msg.includes("idempotency_key_reused")) {
    return new MailboxError("Idempotency-Key đã được dùng cho yêu cầu khác.", 409, "MAIL_IDEMPOTENCY_REUSED", {
      cause: error,
    });
  }
  if (msg.includes("save_not_found")) {
    return new MailboxError("Không tìm thấy dữ liệu lưu nhân vật.", 404, "MAIL_SAVE_NOT_FOUND", { cause: error });
  }
  if (msg.includes("save_too_large")) {
    return new MailboxError("Dữ liệu túi đồ vượt quá giới hạn 64 KB.", 413, "MAIL_SAVE_TOO_LARGE", { cause: error });
  }
  if (msg.includes("mail_invalid")) {
    return new MailboxError("Tham số thư không hợp lệ.", 400, "MAIL_INVALID_INPUT", { cause: error });
  }
  return new MailboxError(fallbackMessage, 503, "MAIL_STORE_UNAVAILABLE", { cause: error });
}

function parseAttachmentList(list: unknown): MailItemAttachment[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.defId !== "string" || typeof entry.qty !== "number") return [];
    const item: MailItemAttachment = {
      defId: entry.defId,
      qty: Math.max(1, Math.floor(entry.qty)),
    };
    if (typeof entry.enhanceLevel === "number" && Number.isFinite(entry.enhanceLevel)) {
      item.enhanceLevel = Math.max(0, Math.min(10, Math.floor(entry.enhanceLevel)));
    }
    if (typeof entry.infusedElement === "string" && VALID_INFUSABLE_ELEMENTS.has(entry.infusedElement as InfusableElement)) {
      item.infusedElement = entry.infusedElement as InfusableElement;
    }
    const bonusStats = sanitizeBonusStats(entry.bonusStats);
    if (bonusStats) item.bonusStats = bonusStats;
    return [item];
  });
}

function parseMailRecordFromDatabase(raw: unknown): PlayerMailRecord {
  if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.userId !== "string") {
    throw new MailboxError("Dữ liệu thư từ cơ sở dữ liệu không hợp lệ.", 502, "MAIL_STORE_UNAVAILABLE");
  }
  const attachmentsRaw = isRecord(raw.attachments) ? raw.attachments : {};
  const gold =
    typeof attachmentsRaw.gold === "number" && Number.isFinite(attachmentsRaw.gold)
      ? Math.max(0, Math.floor(attachmentsRaw.gold))
      : 0;
  const items = parseAttachmentList(attachmentsRaw.items);
  const claimedIndices = Array.isArray(raw.claimedAttachmentIndices)
    ? raw.claimedAttachmentIndices.filter((v): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0)
    : [];

  return {
    id: raw.id,
    userId: raw.userId,
    sourceKind: typeof raw.sourceKind === "string" ? raw.sourceKind : "system",
    sourceRef: typeof raw.sourceRef === "string" ? raw.sourceRef : null,
    title: typeof raw.title === "string" ? raw.title : "",
    body: typeof raw.body === "string" ? raw.body : "",
    attachments: { gold, items },
    claimedAttachmentIndices: claimedIndices,
    goldClaimed: raw.goldClaimed === true,
    readAt: typeof raw.readAt === "string" ? raw.readAt : null,
    claimedAt: typeof raw.claimedAt === "string" ? raw.claimedAt : null,
    expiresAt: typeof raw.expiresAt === "string" ? raw.expiresAt : null,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString(),
  };
}

function parseMailRowSnakeCase(row: Record<string, unknown>): PlayerMailRecord {
  return parseMailRecordFromDatabase({
    id: row.id,
    userId: row.user_id,
    sourceKind: row.source_kind,
    sourceRef: row.source_ref,
    title: row.title,
    body: row.body,
    attachments: row.attachments,
    claimedAttachmentIndices: row.claimed_attachment_indices,
    goldClaimed: row.gold_claimed,
    readAt: row.read_at,
    claimedAt: row.claimed_at,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  });
}

function parseClaimResultFromDatabase(raw: unknown, nowMs: number): ClaimMailResult {
  if (!isRecord(raw) || typeof raw.version !== "number" || !isRecord(raw.save) || !isRecord(raw.mail)) {
    throw new MailboxError("Kết quả nhận thư từ cơ sở dữ liệu không hợp lệ.", 502, "MAIL_STORE_UNAVAILABLE");
  }
  const save = sanitizeSaveData(raw.save);
  if (!save) {
    throw new MailboxError("Dữ liệu save trả về không hợp lệ.", 502, "MAIL_STORE_UNAVAILABLE");
  }
  const mailRecord = parseMailRecordFromDatabase(raw.mail);
  const mailView = buildMailView(mailRecord, nowMs);

  return {
    claimedGold: typeof raw.claimedGold === "number" ? Math.max(0, Math.floor(raw.claimedGold)) : 0,
    claimedItems: parseAttachmentList(raw.claimedItems),
    remainingItems: parseAttachmentList(raw.remainingItems),
    partialClaim: raw.partialClaim === true,
    fullyClaimed: raw.fullyClaimed === true,
    transferred: raw.transferred === true,
    mail: mailView,
    save,
    version: raw.version,
  };
}

/** Supabase-backed MailboxStore invoking service_role SECURITY DEFINER RPCs. */
export class SupabaseMailboxStore implements MailboxStore {
  constructor(private readonly client: SupabaseClient) {}

  static fromEnvironment(): SupabaseMailboxStore | null {
    const url = process.env.SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url && !serviceKey) return null;
    if (!url || !serviceKey) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must both be configured.");
    }
    return new SupabaseMailboxStore(
      createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    );
  }

  private assertUuid(value: string, label: string) {
    if (!isUuid(value)) {
      throw new MailboxError(`${label} phải là UUID hợp lệ.`, 400, "MAIL_INVALID_INPUT");
    }
  }

  async sendMail(input: ValidatedSendMailInput): Promise<{ mail: PlayerMailRecord; deduplicated: boolean }> {
    this.assertUuid(input.userId, "userId");
    const { data, error } = await this.client.rpc("send_player_mail", {
      p_user_id: input.userId,
      p_source_kind: input.sourceKind,
      p_source_ref: input.sourceRef,
      p_title: input.title,
      p_body: input.body,
      p_attachments: input.attachments,
      p_expires_at: input.expiresAt,
    });
    if (error) {
      throw mapPostgresMailboxError(error, "Không thể gửi thư vào hộp thư người chơi.");
    }
    if (!isRecord(data)) {
      throw new MailboxError("Phản hồi gửi thư không hợp lệ.", 502, "MAIL_STORE_UNAVAILABLE");
    }
    return {
      mail: parseMailRecordFromDatabase(data.mail),
      deduplicated: data.deduplicated === true,
    };
  }

  async listMail(userId: string): Promise<PlayerMailRecord[]> {
    this.assertUuid(userId, "userId");
    const { data, error } = await this.client
      .from("player_mailbox")
      .select(
        "id, user_id, source_kind, source_ref, title, body, attachments, claimed_attachment_indices, gold_claimed, read_at, claimed_at, expires_at, created_at"
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) {
      throw mapPostgresMailboxError(error, "Không thể tải danh sách hòm thư.");
    }
    return (Array.isArray(data) ? data : []).flatMap((row) =>
      isRecord(row) ? [parseMailRowSnakeCase(row)] : []
    );
  }

  async markRead(userId: string, mailId: string): Promise<PlayerMailRecord> {
    this.assertUuid(userId, "userId");
    this.assertUuid(mailId, "mailId");
    const { data, error } = await this.client.rpc("mark_player_mail_read", {
      p_user_id: userId,
      p_mail_id: mailId,
    });
    if (error) {
      throw mapPostgresMailboxError(error, "Không thể đánh dấu đã đọc thư.");
    }
    return parseMailRecordFromDatabase(data);
  }

  async claimMailAtomic(ctx: ClaimStoreContext): Promise<ClaimMailResult> {
    this.assertUuid(ctx.userId, "userId");
    this.assertUuid(ctx.mailId, "mailId");
    this.assertUuid(ctx.idempotencyKey, "Idempotency-Key");
    const { data, error } = await this.client.rpc("claim_player_mail_atomic", {
      p_user_id: ctx.userId,
      p_mail_id: ctx.mailId,
      p_character_slot: ctx.characterSlot,
      p_idempotency_key: ctx.idempotencyKey,
      p_request_hash: ctx.requestHash,
      p_stackable_def_ids: ctx.stackableDefIds,
    });
    if (error) {
      throw mapPostgresMailboxError(error, "Không thể nhận vật phẩm từ hòm thư.");
    }
    return parseClaimResultFromDatabase(data, ctx.nowMs);
  }

  async claimAllAtomic(ctx: ClaimAllStoreContext): Promise<ClaimAllEligibleResult> {
    this.assertUuid(ctx.userId, "userId");
    this.assertUuid(ctx.batchIdempotencyKey, "Idempotency-Key");
    const { data, error } = await this.client.rpc("claim_all_player_mail_atomic", {
      p_user_id: ctx.userId,
      p_character_slot: ctx.characterSlot,
      p_idempotency_key: ctx.batchIdempotencyKey,
      p_request_hash: ctx.requestHash,
      p_stackable_def_ids: ctx.stackableDefIds,
    });
    if (error) {
      throw mapPostgresMailboxError(error, "Không thể nhận tất cả vật phẩm từ hòm thư.");
    }
    if (!isRecord(data) || !Array.isArray(data.results) || !isRecord(data.save) || typeof data.version !== "number") {
      throw new MailboxError("Phản hồi nhận tất cả thư không hợp lệ.", 502, "MAIL_STORE_UNAVAILABLE");
    }
    const save = sanitizeSaveData(data.save);
    if (!save) {
      throw new MailboxError("Dữ liệu save trả về không hợp lệ.", 502, "MAIL_STORE_UNAVAILABLE");
    }
    const results = data.results.map((entry) => parseClaimResultFromDatabase(entry, ctx.nowMs));
    const totalClaimedItems = Array.isArray(data.totalClaimedItems)
      ? parseAttachmentList(data.totalClaimedItems)
      : results.flatMap((r) => r.claimedItems);

    return {
      results,
      claimedMailCount: typeof data.claimedMailCount === "number" ? Math.max(0, Math.floor(data.claimedMailCount)) : 0,
      partialMailCount: typeof data.partialMailCount === "number" ? Math.max(0, Math.floor(data.partialMailCount)) : 0,
      fullyClaimedMailCount:
        typeof data.fullyClaimedMailCount === "number" ? Math.max(0, Math.floor(data.fullyClaimedMailCount)) : 0,
      totalClaimedGold: typeof data.totalClaimedGold === "number" ? Math.max(0, Math.floor(data.totalClaimedGold)) : 0,
      totalClaimedItems,
      remainingItemsCount:
        typeof data.remainingItemsCount === "number" ? Math.max(0, Math.floor(data.remainingItemsCount)) : 0,
      save,
      version: data.version,
    };
  }

  async cleanupExpiredIdempotencyKeys(): Promise<number> {
    const { data, error } = await this.client.rpc("cleanup_expired_mailbox_idempotency_keys");
    if (error || typeof data !== "number") {
      throw new MailboxError("Không thể dọn khóa idempotency hòm thư.", 503, "MAIL_STORE_UNAVAILABLE", {
        cause: error ?? undefined,
      });
    }
    return data;
  }
}

/**
 * Persistent Mailbox Service guaranteeing item validation, full-bag/stacking safety,
 * atomic partial claims, expiry rejection, and strict idempotency under concurrency.
 */
export class MailboxService implements MailboxDeliveryPort {
  private readonly nowProvider: () => number;
  private readonly itemLookup: (defId: string) => ItemDef | undefined;
  private readonly getAllItems: () => Record<string, ItemDef>;

  constructor(
    private readonly store: MailboxStore,
    options?: MailboxServiceOptions
  ) {
    this.nowProvider = options?.nowProvider ?? (() => Date.now());
    this.itemLookup = options?.itemLookup ?? ((defId) => ITEMS[defId]);
    this.getAllItems = options?.getAllItems ?? (() => ITEMS);
  }

  private resolveNow(now?: number): number {
    if (now === undefined) return this.nowProvider();
    if (typeof now !== "number" || !Number.isFinite(now)) {
      throw new MailboxError("Mốc thời gian không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }
    return now;
  }

  private getStackableDefIds(): string[] {
    const catalog = this.getAllItems();
    return Object.values(catalog)
      .filter((def) => def && def.category !== "equipment")
      .map((def) => def.id);
  }

  private validateUserId(userId: string): string {
    const trimmed = typeof userId === "string" ? userId.trim() : "";
    if (!trimmed || trimmed.length > 128) {
      throw new MailboxError("userId không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }
    return trimmed;
  }

  private validateMailId(mailId: string): string {
    const trimmed = typeof mailId === "string" ? mailId.trim() : "";
    if (!trimmed || trimmed.length > 128) {
      throw new MailboxError("mailId không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }
    return trimmed;
  }

  private validateExpiresAt(raw: SendMailInput["expiresAt"], nowMs: number): string | null {
    if (raw === undefined) {
      return new Date(nowMs + DEFAULT_MAIL_TTL_MS).toISOString();
    }
    if (raw === null) {
      return null;
    }
    let ms: number;
    if (raw instanceof Date) {
      ms = raw.getTime();
    } else if (typeof raw === "number") {
      ms = raw;
    } else if (typeof raw === "string" && raw.trim().length > 0) {
      ms = Date.parse(raw);
    } else {
      throw new MailboxError("Thời gian hết hạn thư không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }
    if (!Number.isFinite(ms)) {
      throw new MailboxError("Thời gian hết hạn thư không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }
    if (ms <= nowMs) {
      throw new MailboxError("Thời gian hết hạn thư phải lớn hơn thời điểm hiện tại.", 400, "MAIL_INVALID_INPUT");
    }
    return new Date(ms).toISOString();
  }

  private validateAttachments(raw: MailAttachments | undefined): {
    gold: number;
    items: MailItemAttachment[];
  } {
    if (!raw) return { gold: 0, items: [] };
    if (!isRecord(raw)) {
      throw new MailboxError("Đính kèm thư không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }

    let gold = 0;
    if (raw.gold !== undefined) {
      if (
        typeof raw.gold !== "number" ||
        !Number.isFinite(raw.gold) ||
        !Number.isInteger(raw.gold) ||
        raw.gold < 0 ||
        raw.gold > MAX_PLAYER_GOLD
      ) {
        throw new MailboxError("Số vàng đính kèm phải là số nguyên không âm hợp lệ.", 400, "MAIL_INVALID_INPUT");
      }
      gold = raw.gold;
    }

    const items: MailItemAttachment[] = [];
    if (raw.items !== undefined) {
      if (!Array.isArray(raw.items)) {
        throw new MailboxError("Danh sách vật phẩm đính kèm không hợp lệ.", 400, "MAIL_INVALID_INPUT");
      }
      if (raw.items.length > MAX_ATTACHMENTS_PER_MAIL) {
        throw new MailboxError(
          `Mỗi thư chỉ tối đa ${MAX_ATTACHMENTS_PER_MAIL} vật phẩm đính kèm.`,
          400,
          "MAIL_INVALID_INPUT"
        );
      }
      for (const entry of raw.items) {
        if (!isRecord(entry) || typeof entry.defId !== "string") {
          throw new MailboxError("Vật phẩm đính kèm không đúng định dạng.", 400, "MAIL_INVALID_INPUT");
        }
        const defId = entry.defId.trim();
        const def = this.itemLookup(defId);
        if (!def) {
          throw new MailboxError(`Vật phẩm '${defId}' không tồn tại trong hệ thống.`, 400, "MAIL_INVALID_INPUT");
        }
        if (
          typeof entry.qty !== "number" ||
          !Number.isFinite(entry.qty) ||
          !Number.isInteger(entry.qty) ||
          entry.qty < 1 ||
          entry.qty > (def.category === "equipment" ? 20 : MAX_STACK_QTY)
        ) {
          throw new MailboxError(`Số lượng vật phẩm '${defId}' không hợp lệ.`, 400, "MAIL_INVALID_INPUT");
        }

        const sanitized: MailItemAttachment = { defId, qty: entry.qty };

        if (entry.enhanceLevel !== undefined) {
          if (
            typeof entry.enhanceLevel !== "number" ||
            !Number.isFinite(entry.enhanceLevel) ||
            !Number.isInteger(entry.enhanceLevel) ||
            entry.enhanceLevel < 0 ||
            entry.enhanceLevel > 10
          ) {
            throw new MailboxError("Cấp cường hóa vật phẩm đính kèm phải từ 0 đến 10.", 400, "MAIL_INVALID_INPUT");
          }
          if (def.category === "equipment") {
            sanitized.enhanceLevel = entry.enhanceLevel;
          }
        }

        if (entry.infusedElement !== undefined) {
          if (
            typeof entry.infusedElement !== "string" ||
            !VALID_INFUSABLE_ELEMENTS.has(entry.infusedElement as InfusableElement)
          ) {
            throw new MailboxError("Nguyên tố khảm đính kèm không hợp lệ.", 400, "MAIL_INVALID_INPUT");
          }
          if (def.category === "equipment") {
            sanitized.infusedElement = entry.infusedElement as InfusableElement;
          }
        }

        if (entry.bonusStats !== undefined) {
          const bonusStats = sanitizeBonusStats(entry.bonusStats);
          if (def.category === "equipment" && bonusStats) {
            sanitized.bonusStats = bonusStats;
          }
        }

        items.push(sanitized);
      }
    }

    return { gold, items };
  }

  async sendMail(input: SendMailInput, now?: number): Promise<SendMailResult> {
    const nowMs = this.resolveNow(now);
    const userId = this.validateUserId(input.userId);
    const sourceKind = typeof input.sourceKind === "string" ? input.sourceKind.trim() : "";
    if (!sourceKind || sourceKind.length > 64) {
      throw new MailboxError("sourceKind không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }
    let sourceRef: string | null = null;
    if (input.sourceRef !== undefined && input.sourceRef !== null) {
      if (typeof input.sourceRef !== "string") {
        throw new MailboxError("sourceRef không hợp lệ.", 400, "MAIL_INVALID_INPUT");
      }
      const trimmedRef = input.sourceRef.trim();
      if (trimmedRef.length > 128) {
        throw new MailboxError("sourceRef vượt quá 128 ký tự.", 400, "MAIL_INVALID_INPUT");
      }
      sourceRef = trimmedRef.length > 0 ? trimmedRef : null;
    }

    const title = typeof input.title === "string" ? input.title.trim() : "";
    if (!title || title.length > 200) {
      throw new MailboxError("Tiêu đề thư phải từ 1 đến 200 ký tự.", 400, "MAIL_INVALID_INPUT");
    }
    const body = typeof input.body === "string" ? input.body : "";
    if (body.length > 2000) {
      throw new MailboxError("Nội dung thư không được vượt quá 2000 ký tự.", 400, "MAIL_INVALID_INPUT");
    }

    const attachments = this.validateAttachments(input.attachments);
    const expiresAt = this.validateExpiresAt(input.expiresAt, nowMs);

    const { mail, deduplicated } = await this.store.sendMail({
      userId,
      sourceKind,
      sourceRef,
      title,
      body,
      attachments,
      expiresAt,
      nowMs,
    });

    return {
      mail: buildMailView(mail, nowMs),
      deduplicated,
    };
  }

  async listMail(userId: string, now?: number, options?: ListMailOptions): Promise<ListMailResult> {
    const nowMs = this.resolveNow(now);
    const validUserId = this.validateUserId(userId);
    const includeExpired = options?.includeExpired === true;
    const allRecords = await this.store.listMail(validUserId);
    const views = allRecords.map((row) => buildMailView(row, nowMs));
    const filtered = includeExpired ? views : views.filter((mail) => !mail.isExpired);

    const unreadCount = views.filter((mail) => !mail.isExpired && !mail.isRead).length;
    const claimableCount = views.filter((mail) => !mail.isExpired && mail.hasUnclaimedRewards).length;

    return {
      mails: filtered,
      unreadCount,
      claimableCount,
      serverNow: new Date(nowMs).toISOString(),
    };
  }

  async markRead(userId: string, mailId: string, now?: number): Promise<PlayerMailView> {
    const nowMs = this.resolveNow(now);
    const validUserId = this.validateUserId(userId);
    const validMailId = this.validateMailId(mailId);
    const record = await this.store.markRead(validUserId, validMailId, nowMs);
    return buildMailView(record, nowMs);
  }

  async claimMail(
    userId: string,
    mailId: string,
    idempotencyKey: string,
    now?: number,
    characterSlot = 1
  ): Promise<ClaimMailResult> {
    const nowMs = this.resolveNow(now);
    const validUserId = this.validateUserId(userId);
    const validMailId = this.validateMailId(mailId);
    const cleanKey = typeof idempotencyKey === "string" ? idempotencyKey.trim() : "";
    if (!cleanKey || cleanKey.length > 128) {
      throw new MailboxError("Idempotency-Key không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }
    if (!Number.isInteger(characterSlot) || characterSlot < 1 || characterSlot > 3) {
      throw new MailboxError("Ô nhân vật không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }

    const requestHash = createHash("sha256")
      .update(`claim:${validUserId}:${validMailId}:${characterSlot}`)
      .digest("hex");

    return this.store.claimMailAtomic({
      userId: validUserId,
      mailId: validMailId,
      characterSlot,
      idempotencyKey: cleanKey,
      requestHash,
      nowMs,
      itemLookup: this.itemLookup,
      stackableDefIds: this.getStackableDefIds(),
    });
  }

  async claimAllEligible(
    userId: string,
    idempotencyKeyPrefix: string,
    now?: number,
    characterSlot = 1
  ): Promise<ClaimAllEligibleResult> {
    const nowMs = this.resolveNow(now);
    const validUserId = this.validateUserId(userId);
    const cleanPrefix = typeof idempotencyKeyPrefix === "string" ? idempotencyKeyPrefix.trim() : "";
    if (!cleanPrefix || cleanPrefix.length > 128) {
      throw new MailboxError("Idempotency-Key không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }
    if (!Number.isInteger(characterSlot) || characterSlot < 1 || characterSlot > 3) {
      throw new MailboxError("Ô nhân vật không hợp lệ.", 400, "MAIL_INVALID_INPUT");
    }

    const batchIdempotencyKey = isUuid(cleanPrefix)
      ? cleanPrefix
      : deriveUuidFromSeed(`claim-all:${validUserId}:${characterSlot}:${cleanPrefix}`);
    const requestHash = createHash("sha256")
      .update(`claim-all:${validUserId}:${characterSlot}`)
      .digest("hex");

    return this.store.claimAllAtomic({
      userId: validUserId,
      characterSlot,
      idempotencyKeyPrefix: cleanPrefix,
      batchIdempotencyKey,
      requestHash,
      nowMs,
      itemLookup: this.itemLookup,
      stackableDefIds: this.getStackableDefIds(),
    });
  }
}
