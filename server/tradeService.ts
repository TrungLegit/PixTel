import { createHash, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ITEMS } from "../src/data/items";
import type { ItemInstance, SaveDataV2, SaveDataV3 } from "../src/data/types";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import {
  MIN_TRADE_LEVEL,
  TRADE_INVITE_TTL_MS,
  TRADE_MAX_DISTANCE_PX,
  TRADE_RECONNECT_GRACE_MS,
  cloneItemInstance,
  creditOfferToSave,
  deductOfferFromSave,
  validateTradeTransfer,
  type TradeAuditLogEntry,
  type TradeAuthoritativeSaveSync,
  type TradeEscrowStatus,
  type TradeItemOffer,
  type TradeOfferItemInput,
  type TradeSessionSnapshot,
  type TradeSessionStatus,
  type TradeSideState,
} from "../src/systems/tradeRules";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class TradeServiceError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "TradeServiceError";
  }
}

export interface TradePlayerContext {
  userId: string;
  username: string;
  isGuest?: boolean;
  serverId: string;
  mapId: string;
  instanceId: string;
  x: number;
  y: number;
  level: number;
  downed?: boolean;
  inCombat?: boolean;
  bossActive?: boolean;
  connected?: boolean;
  blockedUserIds?: ReadonlySet<string> | readonly string[];
  characterSlot?: number;
}

export interface TradePresenceProvider {
  getPlayerContext(userId: string): TradePlayerContext | null | Promise<TradePlayerContext | null>;
}

export class InMemoryTradePresence implements TradePresenceProvider {
  private readonly players = new Map<string, TradePlayerContext>();

  upsert(ctx: TradePlayerContext) {
    this.players.set(ctx.userId, {
      ...ctx,
      blockedUserIds: ctx.blockedUserIds ? new Set(ctx.blockedUserIds) : new Set<string>(),
    });
  }

  remove(userId: string) {
    this.players.delete(userId);
  }

  getPlayerContext(userId: string): TradePlayerContext | null {
    return this.players.get(userId) ?? null;
  }
}

export interface TradeEscrowHolding {
  id: string;
  tradeId: string;
  ownerUserId: string;
  characterSlot: number;
  gold: number;
  items: TradeItemOffer[];
  status: "held" | "settled" | "refunded";
  lockedAt: number;
  releasedAt: number | null;
}

export interface TradeSaveRecord {
  save: SaveDataV3;
  version: number;
  updatedAt: string;
}

export type TradeFaultStage = "after_initiator_credit" | "before_settle_commit" | "during_lock";

export type TradeFaultHook = (
  stage: TradeFaultStage,
  context: { tradeId: string; actorUserId?: string }
) => void | Promise<void>;

export type TradeServiceEvent =
  | { type: "trade_invite"; recipientUserId: string; session: TradeSessionSnapshot }
  | { type: "trade_state"; targetUserIds: string[]; session: TradeSessionSnapshot }
  | {
      type: "trade_completed";
      targetUserIds: string[];
      session: TradeSessionSnapshot;
      saves: Array<{ userId: string; sync: TradeAuthoritativeSaveSync }>;
    }
  | {
      type: "trade_cancelled";
      targetUserIds: string[];
      session: TradeSessionSnapshot;
      reason?: string;
      saves: Array<{ userId: string; sync: TradeAuthoritativeSaveSync }>;
    }
  | { type: "authoritative_save_sync"; userId: string; sync: TradeAuthoritativeSaveSync };

export interface StoreSetOfferInput {
  tradeId: string;
  actorUserId: string;
  characterSlot: number;
  items: readonly TradeOfferItemInput[];
  gold: number;
  expectedRevision?: number;
  nowMs: number;
  actorLevel: number;
  partnerLevel: number;
}

export interface StoreSetOfferOutput {
  session: TradeSessionSnapshot;
  refundedSaves: Array<{ userId: string; save: SaveDataV3; version: number; updatedAt: string }>;
}

export interface StoreLockOfferInput {
  tradeId: string;
  actorUserId: string;
  characterSlot: number;
  expectedRevision: number;
  idempotencyKey: string;
  requestHash: string;
  nowMs: number;
}

export interface StoreLockOfferOutput {
  session: TradeSessionSnapshot;
  actorSave: SaveDataV3;
  actorVersion: number;
  updatedAt: string;
  idempotentReplay: boolean;
}

export interface StoreSettleInput {
  tradeId: string;
  actorUserId: string;
  characterSlot: number;
  expectedRevision: number;
  idempotencyKey: string;
  requestHash: string;
  nowMs: number;
}

export interface StoreSettleOutput {
  settled: boolean;
  session: TradeSessionSnapshot;
  initiatorSave?: SaveDataV3;
  initiatorVersion?: number;
  partnerSave?: SaveDataV3;
  partnerVersion?: number;
  updatedAt?: string;
  idempotentReplay: boolean;
}

export interface StoreRefundInput {
  tradeId: string;
  actorUserId: string | null;
  characterSlot: number;
  reason: string;
  nextStatus: "negotiating" | "cancelled" | "expired";
  idempotencyKey: string;
  requestHash: string;
  nowMs: number;
}

export interface StoreRefundOutput {
  session: TradeSessionSnapshot;
  refundedCount: number;
  refundedSaves: Array<{ userId: string; save: SaveDataV3; version: number; updatedAt: string }>;
  idempotentReplay: boolean;
}

export interface TradeStore {
  getSave(userId: string, characterSlot: number): Promise<TradeSaveRecord | null>;
  getSession(tradeId: string): Promise<TradeSessionSnapshot | null>;
  getActiveSessionForUser(userId: string): Promise<TradeSessionSnapshot | null>;
  createSession(
    session: TradeSessionSnapshot,
    auditEntry: TradeAuditLogEntry
  ): Promise<TradeSessionSnapshot>;
  saveSessionTransition(
    session: TradeSessionSnapshot,
    auditEntry?: TradeAuditLogEntry
  ): Promise<TradeSessionSnapshot>;
  setOfferAtomic(input: StoreSetOfferInput): Promise<StoreSetOfferOutput>;
  lockOfferAtomic(input: StoreLockOfferInput): Promise<StoreLockOfferOutput>;
  settleTradeAtomic(input: StoreSettleInput): Promise<StoreSettleOutput>;
  refundEscrowAtomic(input: StoreRefundInput): Promise<StoreRefundOutput>;
  listSessionsPastDeadline(nowMs: number): Promise<TradeSessionSnapshot[]>;
  listIncompleteSessions(): Promise<TradeSessionSnapshot[]>;
  listSessionsWithHeldEscrow(): Promise<string[]>;
  getAuditLogs(tradeId: string): Promise<TradeAuditLogEntry[]>;
  getTradeHistory(userId: string, limit: number): Promise<TradeAuditLogEntry[]>;
}

function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

function sha256Hex(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function cloneSide(side: TradeSideState): TradeSideState {
  return {
    ...side,
    items: side.items.map((entry) => ({
      uid: entry.uid,
      defId: entry.defId,
      qty: entry.qty,
      item: cloneItemInstance(entry.item, entry.qty),
    })),
  };
}

function cloneSession(session: TradeSessionSnapshot): TradeSessionSnapshot {
  return {
    ...session,
    initiator: cloneSide(session.initiator),
    partner: cloneSide(session.partner),
  };
}

function isActiveStatus(status: TradeSessionStatus): boolean {
  return (
    status === "pending_invite" ||
    status === "negotiating" ||
    status === "locked" ||
    status === "completing"
  );
}

function hasBlockedUser(
  blocked: ReadonlySet<string> | readonly string[] | undefined,
  targetUserId: string
): boolean {
  if (!blocked) return false;
  if (blocked instanceof Set) return blocked.has(targetUserId);
  return Array.isArray(blocked) && blocked.includes(targetUserId);
}

function isBlockedBetween(a: TradePlayerContext, b: TradePlayerContext): boolean {
  return hasBlockedUser(a.blockedUserIds, b.userId) || hasBlockedUser(b.blockedUserIds, a.userId);
}

function enrichOfferItemsWithCategory(items: readonly TradeItemOffer[]) {
  return items.map((entry) => ({
    uid: entry.uid,
    defId: entry.defId,
    qty: entry.qty,
    category: ITEMS[entry.defId]?.category ?? "equipment",
    item: cloneItemInstance(entry.item, entry.qty),
  }));
}

export interface MemoryTradeSaveBridge {
  getSave: (userId: string, characterSlot: number) => Promise<TradeSaveRecord | null>;
  putSave: (
    userId: string,
    characterSlot: number,
    save: SaveDataV3,
    expectedVersion: number,
    idempotencyKey: string
  ) => Promise<unknown>;
  restoreSave?: (userId: string, characterSlot: number, prev: TradeSaveRecord | null) => Promise<void>;
}

const MAX_MEMORY_TRADE_IDEMPOTENCY = 5_000;
const MAX_MEMORY_TRADE_SESSIONS = 2_000;
const MAX_MEMORY_TRADE_AUDIT_LOGS = 10_000;

/**
 * Deterministic mutex + snapshot-rollback transactional in-memory trade store.
 * Mirrors PostgreSQL lock ordering (ascending userId) and atomic escrow isolation
 * for unit tests and local single-node server mode.
 */
export class MemoryTradeStore implements TradeStore {
  private readonly saves = new Map<string, TradeSaveRecord>();
  private readonly sessions = new Map<string, TradeSessionSnapshot>();
  private readonly activeSessionIds = new Set<string>();
  private readonly activeSessionIdByUser = new Map<string, string>();
  private readonly holdings = new Map<string, TradeEscrowHolding>();
  private readonly heldHoldingKeys = new Set<string>();
  private readonly idempotency = new Map<
    string,
    { operation: string; requestHash: string; response: unknown; createdAt: number }
  >();
  private readonly auditLogs: TradeAuditLogEntry[] = [];
  private readonly auditLogsByTrade = new Map<string, TradeAuditLogEntry[]>();
  private readonly auditLogsByUser = new Map<string, TradeAuditLogEntry[]>();
  private readonly userMutexTails = new Map<string, Promise<void>>();
  private readonly tradeMutexTails = new Map<string, Promise<void>>();
  private faultHook: TradeFaultHook | null = null;
  private saveBridge: MemoryTradeSaveBridge | null = null;

  constructor(options?: { faultHook?: TradeFaultHook; saveBridge?: MemoryTradeSaveBridge | null }) {
    this.faultHook = options?.faultHook ?? null;
    this.saveBridge = options?.saveBridge ?? null;
  }

  private syncSessionIndexes(
    tradeId: string,
    session: TradeSessionSnapshot | null,
    fallbackUserIds?: readonly string[]
  ): void {
    if (session && isActiveStatus(session.status)) {
      this.activeSessionIds.add(tradeId);
      this.activeSessionIdByUser.set(session.initiator.userId, tradeId);
      this.activeSessionIdByUser.set(session.partner.userId, tradeId);
      return;
    }
    this.activeSessionIds.delete(tradeId);
    const userIds = session
      ? [session.initiator.userId, session.partner.userId]
      : (fallbackUserIds ?? []);
    for (const uid of userIds) {
      if (this.activeSessionIdByUser.get(uid) === tradeId) {
        this.activeSessionIdByUser.delete(uid);
      }
    }
  }

  private syncHoldingIndex(holdingKey: string, holding: TradeEscrowHolding | null): void {
    if (holding && holding.status === "held") {
      this.heldHoldingKeys.add(holdingKey);
    } else {
      this.heldHoldingKeys.delete(holdingKey);
    }
  }

  private pushAuditLog(entry: TradeAuditLogEntry, txAuditEntries?: TradeAuditLogEntry[]): void {
    this.auditLogs.push(entry);
    txAuditEntries?.push(entry);

    let tradeList = this.auditLogsByTrade.get(entry.tradeId);
    if (!tradeList) {
      tradeList = [];
      this.auditLogsByTrade.set(entry.tradeId, tradeList);
    }
    tradeList.push(entry);

    let initList = this.auditLogsByUser.get(entry.initiatorId);
    if (!initList) {
      initList = [];
      this.auditLogsByUser.set(entry.initiatorId, initList);
    }
    initList.push(entry);

    if (entry.partnerId !== entry.initiatorId) {
      let partList = this.auditLogsByUser.get(entry.partnerId);
      if (!partList) {
        partList = [];
        this.auditLogsByUser.set(entry.partnerId, partList);
      }
      partList.push(entry);
    }
  }

  private pruneBoundedHistoryWhenIdle(): void {
    if (this.tradeMutexTails.size > 0 || this.userMutexTails.size > 0) return;

    while (this.idempotency.size > MAX_MEMORY_TRADE_IDEMPOTENCY) {
      const oldest = this.idempotency.keys().next().value;
      if (!oldest) break;
      this.idempotency.delete(oldest);
    }

    if (this.sessions.size > MAX_MEMORY_TRADE_SESSIONS) {
      for (const [id, sess] of this.sessions) {
        if (!isActiveStatus(sess.status)) {
          this.sessions.delete(id);
          const hkInit = `${id}:${sess.initiator.userId}`;
          const hkPart = `${id}:${sess.partner.userId}`;
          this.holdings.delete(hkInit);
          this.holdings.delete(hkPart);
          this.heldHoldingKeys.delete(hkInit);
          this.heldHoldingKeys.delete(hkPart);
          if (this.sessions.size <= MAX_MEMORY_TRADE_SESSIONS) break;
        }
      }
    }

    if (this.auditLogs.length > MAX_MEMORY_TRADE_AUDIT_LOGS + 500) {
      const removeCount = this.auditLogs.length - MAX_MEMORY_TRADE_AUDIT_LOGS;
      const removed = this.auditLogs.splice(0, removeCount);
      const removedIds = new Set(removed.map((e) => e.id));
      for (const [tid, list] of this.auditLogsByTrade) {
        const filtered = list.filter((e) => !removedIds.has(e.id));
        if (filtered.length === 0) this.auditLogsByTrade.delete(tid);
        else if (filtered.length !== list.length) this.auditLogsByTrade.set(tid, filtered);
      }
      for (const [uid, list] of this.auditLogsByUser) {
        const filtered = list.filter((e) => !removedIds.has(e.id));
        if (filtered.length === 0) this.auditLogsByUser.delete(uid);
        else if (filtered.length !== list.length) this.auditLogsByUser.set(uid, filtered);
      }
    }
  }

  setFaultHook(hook: TradeFaultHook | null) {
    this.faultHook = hook;
  }

  setSave(userId: string, save: SaveDataV2, version = 1, characterSlot = 1): TradeSaveRecord {
    const cleaned = sanitizeSaveData(save);
    if (!cleaned) {
      throw new TradeServiceError("Save không hợp lệ.", 400, "invalid_save");
    }
    const record: TradeSaveRecord = {
      save: structuredClone(cleaned),
      version: Math.max(1, Math.floor(version)),
      updatedAt: new Date().toISOString(),
    };
    this.saves.set(`${userId}:${characterSlot}`, record);
    return structuredClone(record);
  }

  async getSave(userId: string, characterSlot = 1): Promise<TradeSaveRecord | null> {
    if (this.saveBridge) {
      const ext = await this.saveBridge.getSave(userId, characterSlot);
      const local = this.saves.get(`${userId}:${characterSlot}`);
      if (ext && (!local || ext.version >= local.version)) {
        this.setSave(userId, ext.save, ext.version, characterSlot);
      }
    }
    const rec = this.saves.get(`${userId}:${characterSlot}`);
    return rec ? structuredClone(rec) : null;
  }

  getHolding(tradeId: string, ownerUserId: string): TradeEscrowHolding | null {
    const h = this.holdings.get(`${tradeId}:${ownerUserId}`);
    return h ? structuredClone(h) : null;
  }

  getAllHoldings(tradeId: string): TradeEscrowHolding[] {
    const out: TradeEscrowHolding[] = [];
    const sess = this.sessions.get(tradeId);
    if (sess) {
      const h1 = this.holdings.get(`${tradeId}:${sess.initiator.userId}`);
      if (h1) out.push(structuredClone(h1));
      if (sess.partner.userId !== sess.initiator.userId) {
        const h2 = this.holdings.get(`${tradeId}:${sess.partner.userId}`);
        if (h2) out.push(structuredClone(h2));
      }
      return out;
    }
    for (const h of this.holdings.values()) {
      if (h.tradeId === tradeId) out.push(structuredClone(h));
    }
    return out;
  }

  seedRawSession(session: TradeSessionSnapshot, holdings: TradeEscrowHolding[] = []) {
    const cloned = cloneSession(session);
    this.sessions.set(session.id, cloned);
    this.syncSessionIndexes(session.id, cloned);
    for (const h of holdings) {
      const hk = `${h.tradeId}:${h.ownerUserId}`;
      const clonedH = structuredClone(h);
      this.holdings.set(hk, clonedH);
      this.syncHoldingIndex(hk, clonedH);
    }
  }

  async getSession(tradeId: string): Promise<TradeSessionSnapshot | null> {
    const s = this.sessions.get(tradeId);
    return s ? cloneSession(s) : null;
  }

  async getActiveSessionForUser(userId: string): Promise<TradeSessionSnapshot | null> {
    const tradeId = this.activeSessionIdByUser.get(userId);
    if (!tradeId) return null;
    const session = this.sessions.get(tradeId);
    if (!session || !isActiveStatus(session.status)) {
      this.syncSessionIndexes(tradeId, session ?? null, [userId]);
      return null;
    }
    return cloneSession(session);
  }

  async createSession(
    session: TradeSessionSnapshot,
    auditEntry: TradeAuditLogEntry
  ): Promise<TradeSessionSnapshot> {
    return this.withUserLocks([session.initiator.userId, session.partner.userId], () => {
      const initActive = this.activeSessionIdByUser.get(session.initiator.userId);
      const partActive = this.activeSessionIdByUser.get(session.partner.userId);
      const existingInit = initActive ? this.sessions.get(initActive) : undefined;
      const existingPart = partActive ? this.sessions.get(partActive) : undefined;
      if (
        (existingInit && isActiveStatus(existingInit.status)) ||
        (existingPart && isActiveStatus(existingPart.status))
      ) {
        throw new TradeServiceError(
          "Một trong hai người chơi đang ở trong phiên giao dịch khác.",
          409,
          "trade_already_active"
        );
      }
      const cloned = cloneSession(session);
      this.sessions.set(session.id, cloned);
      this.syncSessionIndexes(session.id, cloned);
      this.pushAuditLog(structuredClone(auditEntry));
      return cloneSession(cloned);
    });
  }

  async saveSessionTransition(
    session: TradeSessionSnapshot,
    auditEntry?: TradeAuditLogEntry
  ): Promise<TradeSessionSnapshot> {
    return this.withTradeAndUserLocks(session.id, [session.initiator.userId, session.partner.userId], () => {
      const cloned = cloneSession(session);
      this.sessions.set(session.id, cloned);
      this.syncSessionIndexes(session.id, cloned);
      if (auditEntry) this.pushAuditLog(structuredClone(auditEntry));
      return cloneSession(cloned);
    });
  }

  async setOfferAtomic(input: StoreSetOfferInput): Promise<StoreSetOfferOutput> {
    const initial = this.sessions.get(input.tradeId);
    if (!initial) {
      throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
    }
    const users = [initial.initiator.userId, initial.partner.userId];
    return this.withTradeAndUserLocks(input.tradeId, users, () =>
      this.runSnapshotTx(input.tradeId, users, (tx) => {
        const session = this.sessions.get(input.tradeId);
        if (!session) {
          throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
        }
        if (
          input.actorUserId !== session.initiator.userId &&
          input.actorUserId !== session.partner.userId
        ) {
          throw new TradeServiceError("Bạn không thuộc phiên giao dịch này.", 403, "trade_forbidden");
        }
        if (session.status !== "negotiating" && session.status !== "locked") {
          throw new TradeServiceError(
            "Không thể chỉnh sửa đề nghị ở trạng thái hiện tại.",
            409,
            "trade_invalid_state"
          );
        }
        if (
          input.expectedRevision !== undefined &&
          session.offerRevision !== input.expectedRevision
        ) {
          throw new TradeServiceError(
            "Đề nghị đã thay đổi bởi thao tác khác (revision mismatch).",
            409,
            "trade_revision_mismatch"
          );
        }

        const refundedSaves = this.refundHeldEscrowInternal(session, input.characterSlot, input.nowMs);

        const isInitiator = input.actorUserId === session.initiator.userId;
        const actorSide = isInitiator ? session.initiator : session.partner;
        const partnerSide = isInitiator ? session.partner : session.initiator;

        const actorRec = this.saves.get(`${actorSide.userId}:${input.characterSlot}`);
        const partnerRec = this.saves.get(`${partnerSide.userId}:${input.characterSlot}`);
        if (!actorRec || !partnerRec) {
          throw new TradeServiceError("Không tìm thấy dữ liệu save người chơi.", 404, "trade_save_not_found");
        }

        actorSide.level = input.actorLevel;
        partnerSide.level = input.partnerLevel;

        const validation = validateTradeTransfer({
          senderSave: actorRec.save,
          receiverSave: partnerRec.save,
          items: input.items,
          gold: input.gold,
          outgoingFromReceiver: partnerSide.items.map((entry) => ({
            uid: entry.uid,
            qty: entry.qty,
          })),
        });
        if (!validation.valid) {
          throw new TradeServiceError(
            validation.reason ?? "Đề nghị giao dịch không hợp lệ.",
            400,
            "trade_offer_invalid"
          );
        }

        actorSide.items = validation.normalizedItems;
        actorSide.gold = validation.normalizedGold;

        // Mandatory anti-race rule: editing an offer unlocks and unconfirms BOTH sides!
        session.initiator.locked = false;
        session.initiator.confirmed = false;
        session.partner.locked = false;
        session.partner.confirmed = false;
        session.offerRevision += 1;
        session.status = "negotiating";
        session.escrowStatus = "none";
        session.updatedAt = input.nowMs;
        this.syncSessionIndexes(session.id, session);

        this.pushAuditLog(
          {
            id: randomUUID(),
            tradeId: session.id,
            actorUserId: input.actorUserId,
            initiatorId: session.initiator.userId,
            partnerId: session.partner.userId,
            eventType: "offer_updated",
            offerRevision: session.offerRevision,
            escrowStatus: session.escrowStatus,
            details: {
              gold: validation.normalizedGold,
              itemCount: validation.normalizedItems.length,
              refundedEscrowCount: refundedSaves.length,
            },
            createdAt: input.nowMs,
          },
          tx.pushedAuditEntries
        );

        return {
          session: cloneSession(session),
          refundedSaves,
        };
      })
    );
  }

  async lockOfferAtomic(input: StoreLockOfferInput): Promise<StoreLockOfferOutput> {
    const initial = this.sessions.get(input.tradeId);
    if (!initial) {
      throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
    }
    const users = [initial.initiator.userId, initial.partner.userId];
    return this.withTradeAndUserLocks(input.tradeId, users, () =>
      this.runSnapshotTx(input.tradeId, users, async (tx) => {
        const idemKey = `${input.actorUserId}:${input.idempotencyKey}`;
        const prior = this.idempotency.get(idemKey);
        if (prior) {
          if (prior.operation !== "lock" || prior.requestHash !== input.requestHash) {
            throw new TradeServiceError(
              "Idempotency-Key đã được dùng cho yêu cầu khác.",
              409,
              "idempotency_key_reused"
            );
          }
          return {
            ...(structuredClone(prior.response) as Omit<StoreLockOfferOutput, "idempotentReplay">),
            idempotentReplay: true,
          };
        }

        const session = this.sessions.get(input.tradeId);
        if (!session) {
          throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
        }
        if (
          input.actorUserId !== session.initiator.userId &&
          input.actorUserId !== session.partner.userId
        ) {
          throw new TradeServiceError("Bạn không thuộc phiên giao dịch này.", 403, "trade_forbidden");
        }
        if (session.status !== "negotiating" && session.status !== "locked") {
          throw new TradeServiceError("Phiên giao dịch không ở trạng thái khóa đề nghị.", 409, "trade_invalid_state");
        }
        if (session.offerRevision !== input.expectedRevision) {
          throw new TradeServiceError(
            "Đề nghị đã thay đổi — vui lòng kiểm tra và khóa lại.",
            409,
            "trade_revision_mismatch"
          );
        }

        const isInitiator = input.actorUserId === session.initiator.userId;
        const actorSide = isInitiator ? session.initiator : session.partner;
        const partnerSide = isInitiator ? session.partner : session.initiator;

        if (actorSide.locked) {
          throw new TradeServiceError("Bạn đã khóa đề nghị ở phiên bản này rồi.", 409, "trade_already_locked");
        }

        const actorKey = `${actorSide.userId}:${input.characterSlot}`;
        const partnerKey = `${partnerSide.userId}:${input.characterSlot}`;
        const actorRec = this.saves.get(actorKey);
        const partnerRec = this.saves.get(partnerKey);
        if (!actorRec || !partnerRec) {
          throw new TradeServiceError("Không tìm thấy save của người chơi.", 404, "trade_save_not_found");
        }

        const validation = validateTradeTransfer({
          senderSave: actorRec.save,
          receiverSave: partnerRec.save,
          items: actorSide.items.map((entry) => ({ uid: entry.uid, qty: entry.qty })),
          gold: actorSide.gold,
          outgoingFromReceiver: partnerSide.locked
            ? []
            : partnerSide.items.map((entry) => ({ uid: entry.uid, qty: entry.qty })),
        });
        if (!validation.valid) {
          throw new TradeServiceError(
            validation.reason ?? "Không thể khóa vật phẩm vào escrow.",
            409,
            "trade_validation_failed"
          );
        }

        const nextActorSave = deductOfferFromSave(
          actorRec.save,
          validation.normalizedItems,
          validation.normalizedGold,
          input.nowMs
        );
        const nextVersion = actorRec.version + 1;
        const updatedAt = new Date(input.nowMs).toISOString();

        if (this.faultHook) {
          await this.faultHook("during_lock", { tradeId: session.id, actorUserId: input.actorUserId });
        }

        this.saves.set(actorKey, {
          save: nextActorSave,
          version: nextVersion,
          updatedAt,
        });

        const holdingKey = `${session.id}:${actorSide.userId}`;
        const existingHolding = this.holdings.get(holdingKey);
        if (existingHolding && existingHolding.status === "held") {
          throw new TradeServiceError("Escrow đã được giữ trước đó.", 409, "trade_escrow_conflict");
        }

        const heldRecord: TradeEscrowHolding = {
          id: existingHolding?.id ?? randomUUID(),
          tradeId: session.id,
          ownerUserId: actorSide.userId,
          characterSlot: input.characterSlot,
          gold: validation.normalizedGold,
          items: validation.normalizedItems.map((entry) => ({
            ...entry,
            item: cloneItemInstance(entry.item, entry.qty),
          })),
          status: "held",
          lockedAt: input.nowMs,
          releasedAt: null,
        };
        this.holdings.set(holdingKey, heldRecord);
        this.syncHoldingIndex(holdingKey, heldRecord);

        actorSide.items = validation.normalizedItems;
        actorSide.gold = validation.normalizedGold;
        actorSide.locked = true;
        actorSide.lastReadyRevision = session.offerRevision;

        if (session.initiator.locked && session.partner.locked) {
          session.escrowStatus = "locked";
          session.status = "locked";
        } else {
          session.escrowStatus = "partial";
          session.status = "negotiating";
        }
        session.updatedAt = input.nowMs;
        this.syncSessionIndexes(session.id, session);

        this.pushAuditLog(
          {
            id: randomUUID(),
            tradeId: session.id,
            actorUserId: input.actorUserId,
            initiatorId: session.initiator.userId,
            partnerId: session.partner.userId,
            eventType: "escrow_locked",
            offerRevision: session.offerRevision,
            escrowStatus: session.escrowStatus,
            details: {
              gold: validation.normalizedGold,
              itemCount: validation.normalizedItems.length,
              saveVersion: nextVersion,
            },
            createdAt: input.nowMs,
          },
          tx.pushedAuditEntries
        );

        const output: Omit<StoreLockOfferOutput, "idempotentReplay"> = {
          session: cloneSession(session),
          actorSave: structuredClone(nextActorSave),
          actorVersion: nextVersion,
          updatedAt,
        };
        tx.setIdempotency(idemKey, {
          operation: "lock",
          requestHash: input.requestHash,
          response: structuredClone(output),
          createdAt: input.nowMs,
        });

        return { ...output, idempotentReplay: false };
      })
    );
  }

  async settleTradeAtomic(input: StoreSettleInput): Promise<StoreSettleOutput> {
    const initial = this.sessions.get(input.tradeId);
    if (!initial) {
      throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
    }
    const users = [initial.initiator.userId, initial.partner.userId];
    return this.withTradeAndUserLocks(input.tradeId, users, () =>
      this.runSnapshotTx(input.tradeId, users, async (tx) => {
        const idemKey = `${input.actorUserId}:${input.idempotencyKey}`;
        const prior = this.idempotency.get(idemKey);
        if (prior) {
          if (prior.operation !== "settle" || prior.requestHash !== input.requestHash) {
            throw new TradeServiceError(
              "Idempotency-Key đã được dùng cho yêu cầu giao dịch khác.",
              409,
              "idempotency_key_reused"
            );
          }
          return {
            ...(structuredClone(prior.response) as Omit<StoreSettleOutput, "idempotentReplay">),
            idempotentReplay: true,
          };
        }

        const session = this.sessions.get(input.tradeId);
        if (!session) {
          throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
        }
        if (
          input.actorUserId !== session.initiator.userId &&
          input.actorUserId !== session.partner.userId
        ) {
          throw new TradeServiceError("Bạn không thuộc phiên giao dịch này.", 403, "trade_forbidden");
        }
        if (session.status !== "locked" || !session.initiator.locked || !session.partner.locked) {
          throw new TradeServiceError(
            "Cả hai bên phải khóa đề nghị trước khi xác nhận hoàn tất.",
            409,
            "trade_not_locked"
          );
        }
        if (session.offerRevision !== input.expectedRevision) {
          throw new TradeServiceError(
            "Đề nghị đã thay đổi — cần khóa lại trước khi xác nhận.",
            409,
            "trade_revision_mismatch"
          );
        }

        const isInitiator = input.actorUserId === session.initiator.userId;
        if (isInitiator) session.initiator.confirmed = true;
        else session.partner.confirmed = true;
        session.updatedAt = input.nowMs;

        if (!session.initiator.confirmed || !session.partner.confirmed) {
          this.pushAuditLog(
            {
              id: randomUUID(),
              tradeId: session.id,
              actorUserId: input.actorUserId,
              initiatorId: session.initiator.userId,
              partnerId: session.partner.userId,
              eventType: "trade_confirmed",
              offerRevision: session.offerRevision,
              escrowStatus: session.escrowStatus,
              details: { waitingPartner: true },
              createdAt: input.nowMs,
            },
            tx.pushedAuditEntries
          );

          const partialOut: Omit<StoreSettleOutput, "idempotentReplay"> = {
            settled: false,
            session: cloneSession(session),
          };
          tx.setIdempotency(idemKey, {
            operation: "settle",
            requestHash: input.requestHash,
            response: structuredClone(partialOut),
            createdAt: input.nowMs,
          });
          return { ...partialOut, idempotentReplay: false };
        }

        session.status = "completing";
        session.escrowStatus = "settling";

        const initHoldingKey = `${session.id}:${session.initiator.userId}`;
        const partHoldingKey = `${session.id}:${session.partner.userId}`;
        const initHolding = this.holdings.get(initHoldingKey);
        const partHolding = this.holdings.get(partHoldingKey);
        if (
          !initHolding ||
          !partHolding ||
          initHolding.status !== "held" ||
          partHolding.status !== "held"
        ) {
          throw new TradeServiceError("Tài sản escrow không đầy đủ để tất toán.", 409, "trade_escrow_missing");
        }

        const initKey = `${session.initiator.userId}:${input.characterSlot}`;
        const partKey = `${session.partner.userId}:${input.characterSlot}`;
        const initRec = this.saves.get(initKey);
        const partRec = this.saves.get(partKey);
        if (!initRec || !partRec) {
          throw new TradeServiceError("Không tìm thấy save để hoàn tất giao dịch.", 404, "trade_save_not_found");
        }

        const nextInitSave = creditOfferToSave(
          initRec.save,
          partHolding.items,
          partHolding.gold,
          { enforceCapacity: true, nowMs: input.nowMs }
        );
        const updatedAt = new Date(input.nowMs).toISOString();
        const nextInitVer = initRec.version + 1;

        this.saves.set(initKey, {
          save: nextInitSave,
          version: nextInitVer,
          updatedAt,
        });

        // Fault point between crediting party A and crediting party B: verifies transactional rollback!
        if (this.faultHook) {
          await this.faultHook("after_initiator_credit", {
            tradeId: session.id,
            actorUserId: input.actorUserId,
          });
        }

        const nextPartSave = creditOfferToSave(
          partRec.save,
          initHolding.items,
          initHolding.gold,
          { enforceCapacity: true, nowMs: input.nowMs }
        );
        const nextPartVer = partRec.version + 1;

        this.saves.set(partKey, {
          save: nextPartSave,
          version: nextPartVer,
          updatedAt,
        });

        if (this.faultHook) {
          await this.faultHook("before_settle_commit", {
            tradeId: session.id,
            actorUserId: input.actorUserId,
          });
        }

        initHolding.status = "settled";
        initHolding.releasedAt = input.nowMs;
        partHolding.status = "settled";
        partHolding.releasedAt = input.nowMs;
        this.syncHoldingIndex(initHoldingKey, initHolding);
        this.syncHoldingIndex(partHoldingKey, partHolding);

        const settlementId = randomUUID();
        session.status = "completed";
        session.escrowStatus = "settled";
        session.settlementId = settlementId;
        session.disconnectDeadlineAt = null;
        session.updatedAt = input.nowMs;
        this.syncSessionIndexes(session.id, session);

        this.pushAuditLog(
          {
            id: randomUUID(),
            tradeId: session.id,
            actorUserId: input.actorUserId,
            initiatorId: session.initiator.userId,
            partnerId: session.partner.userId,
            eventType: "trade_settled",
            offerRevision: session.offerRevision,
            escrowStatus: "settled",
            details: {
              settlementId,
              initiatorGoldSent: initHolding.gold,
              initiatorItemCount: initHolding.items.length,
              partnerGoldSent: partHolding.gold,
              partnerItemCount: partHolding.items.length,
            },
            createdAt: input.nowMs,
          },
          tx.pushedAuditEntries
        );

        const settledOut: Omit<StoreSettleOutput, "idempotentReplay"> = {
          settled: true,
          session: cloneSession(session),
          initiatorSave: structuredClone(nextInitSave),
          initiatorVersion: nextInitVer,
          partnerSave: structuredClone(nextPartSave),
          partnerVersion: nextPartVer,
          updatedAt,
        };
        tx.setIdempotency(idemKey, {
          operation: "settle",
          requestHash: input.requestHash,
          response: structuredClone(settledOut),
          createdAt: input.nowMs,
        });

        return { ...settledOut, idempotentReplay: false };
      })
    );
  }

  async refundEscrowAtomic(input: StoreRefundInput): Promise<StoreRefundOutput> {
    const initial = this.sessions.get(input.tradeId);
    if (!initial) {
      throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
    }
    const users = [initial.initiator.userId, initial.partner.userId];
    return this.withTradeAndUserLocks(input.tradeId, users, () =>
      this.runSnapshotTx(input.tradeId, users, (tx) => {
        if (input.actorUserId) {
          const idemKey = `${input.actorUserId}:${input.idempotencyKey}`;
          const prior = this.idempotency.get(idemKey);
          if (prior) {
            if (prior.operation !== "refund" || prior.requestHash !== input.requestHash) {
              throw new TradeServiceError(
                "Idempotency-Key đã được dùng cho yêu cầu khác.",
                409,
                "idempotency_key_reused"
              );
            }
            return {
              ...(structuredClone(prior.response) as Omit<StoreRefundOutput, "idempotentReplay">),
              idempotentReplay: true,
            };
          }
        }

        const session = this.sessions.get(input.tradeId);
        if (!session) {
          throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
        }
        if (session.status === "completed") {
          throw new TradeServiceError("Giao dịch đã hoàn tất, không thể hoàn escrow.", 409, "trade_already_completed");
        }
        if (
          input.nextStatus === "negotiating" &&
          (session.status === "cancelled" || session.status === "expired")
        ) {
          throw new TradeServiceError("Phiên giao dịch đã đóng.", 409, "trade_already_finalized");
        }

        const refundedSaves = this.refundHeldEscrowInternal(session, input.characterSlot, input.nowMs);
        const hadHeldOrRefunded =
          refundedSaves.length > 0 ||
          session.escrowStatus === "partial" ||
          session.escrowStatus === "locked" ||
          session.escrowStatus === "settling" ||
          session.escrowStatus === "refunded";

        session.initiator.locked = false;
        session.initiator.confirmed = false;
        session.partner.locked = false;
        session.partner.confirmed = false;
        session.updatedAt = input.nowMs;

        let eventType: string;
        if (input.nextStatus === "negotiating") {
          session.status = "negotiating";
          session.escrowStatus = "none";
          session.offerRevision += 1;
          eventType = "escrow_unlocked_for_edit";
        } else {
          session.status = input.nextStatus;
          session.escrowStatus = hadHeldOrRefunded ? "refunded" : "none";
          session.cancelReason = input.reason || session.cancelReason;
          session.disconnectDeadlineAt = null;
          eventType =
            input.reason === "server_crash_recovery"
              ? "crash_recovery_refund"
              : refundedSaves.length > 0
                ? "escrow_refunded"
                : input.nextStatus === "expired"
                  ? "trade_expired"
                  : "trade_cancelled";
        }
        this.syncSessionIndexes(session.id, session);

        this.pushAuditLog(
          {
            id: randomUUID(),
            tradeId: session.id,
            actorUserId: input.actorUserId,
            initiatorId: session.initiator.userId,
            partnerId: session.partner.userId,
            eventType,
            offerRevision: session.offerRevision,
            escrowStatus: session.escrowStatus,
            details: {
              reason: input.reason,
              refundedCount: refundedSaves.length,
              nextStatus: input.nextStatus,
            },
            createdAt: input.nowMs,
          },
          tx.pushedAuditEntries
        );

        const responseToCache: Omit<StoreRefundOutput, "idempotentReplay"> = {
          session: cloneSession(session),
          refundedCount: refundedSaves.length,
          refundedSaves,
        };
        if (input.actorUserId) {
          tx.setIdempotency(`${input.actorUserId}:${input.idempotencyKey}`, {
            operation: "refund",
            requestHash: input.requestHash,
            response: structuredClone(responseToCache),
            createdAt: input.nowMs,
          });
        }

        return { ...responseToCache, idempotentReplay: false };
      })
    );
  }

  async listSessionsPastDeadline(nowMs: number): Promise<TradeSessionSnapshot[]> {
    if (this.activeSessionIds.size === 0) return [];
    const out: TradeSessionSnapshot[] = [];
    for (const tradeId of this.activeSessionIds) {
      const session = this.sessions.get(tradeId);
      if (!session || !isActiveStatus(session.status)) continue;
      if (session.status === "pending_invite" && session.expiresAt !== null && nowMs >= session.expiresAt) {
        out.push(cloneSession(session));
        continue;
      }
      if (session.disconnectDeadlineAt !== null && nowMs >= session.disconnectDeadlineAt) {
        out.push(cloneSession(session));
      }
    }
    return out;
  }

  async listIncompleteSessions(): Promise<TradeSessionSnapshot[]> {
    if (this.activeSessionIds.size === 0) return [];
    const out: TradeSessionSnapshot[] = [];
    for (const tradeId of this.activeSessionIds) {
      const session = this.sessions.get(tradeId);
      if (session && isActiveStatus(session.status)) out.push(cloneSession(session));
    }
    return out;
  }

  async listSessionsWithHeldEscrow(): Promise<string[]> {
    if (this.heldHoldingKeys.size === 0) return [];
    const ids = new Set<string>();
    for (const hKey of this.heldHoldingKeys) {
      const h = this.holdings.get(hKey);
      if (h && h.status === "held") ids.add(h.tradeId);
    }
    return Array.from(ids);
  }

  async getAuditLogs(tradeId: string): Promise<TradeAuditLogEntry[]> {
    const entries = this.auditLogsByTrade.get(tradeId);
    if (!entries || entries.length === 0) return [];
    const sorted = entries.slice().sort((a, b) => a.createdAt - b.createdAt);
    return sorted.map((entry) => structuredClone(entry));
  }

  async getTradeHistory(userId: string, limit: number): Promise<TradeAuditLogEntry[]> {
    const entries = this.auditLogsByUser.get(userId);
    if (!entries || entries.length === 0 || limit <= 0) return [];
    const safeLimit = Math.max(1, limit);
    const sorted = entries.slice().sort((a, b) => b.createdAt - a.createdAt);
    return sorted.slice(0, safeLimit).map((entry) => structuredClone(entry));
  }

  private refundHeldEscrowInternal(
    session: TradeSessionSnapshot,
    characterSlot: number,
    nowMs: number
  ): Array<{ userId: string; save: SaveDataV3; version: number; updatedAt: string }> {
    const refundedSaves: Array<{ userId: string; save: SaveDataV3; version: number; updatedAt: string }> = [];
    const sortedUsers = [session.initiator.userId, session.partner.userId].sort();
    const updatedAt = new Date(nowMs).toISOString();

    for (const userId of sortedUsers) {
      const holdingKey = `${session.id}:${userId}`;
      const holding = this.holdings.get(holdingKey);
      if (!holding || holding.status !== "held") continue;

      const slot = holding.characterSlot || characterSlot;
      const saveKey = `${userId}:${slot}`;
      const rec = this.saves.get(saveKey);
      if (rec) {
        const nextSave = creditOfferToSave(rec.save, holding.items, holding.gold, {
          enforceCapacity: false,
          nowMs,
        });
        const nextVersion = rec.version + 1;
        this.saves.set(saveKey, {
          save: nextSave,
          version: nextVersion,
          updatedAt,
        });
        refundedSaves.push({
          userId,
          save: structuredClone(nextSave),
          version: nextVersion,
          updatedAt,
        });
      }

      holding.status = "refunded";
      holding.releasedAt = nowMs;
      this.syncHoldingIndex(holdingKey, holding);
    }

    return refundedSaves;
  }

  private async runSnapshotTx<T>(
    tradeId: string,
    userIds: string[],
    fn: (tx: {
      pushedAuditEntries: TradeAuditLogEntry[];
      setIdempotency: (
        key: string,
        value: { operation: string; requestHash: string; response: unknown; createdAt: number }
      ) => void;
    }) => T | Promise<T>
  ): Promise<T> {
    if (this.saveBridge) {
      for (const userId of userIds) {
        const ext = await this.saveBridge.getSave(userId, 1);
        const local = this.saves.get(`${userId}:1`);
        if (ext && (!local || ext.version >= local.version)) {
          this.setSave(userId, ext.save, ext.version, 1);
        }
      }
    }
    const saveSnapshot = new Map<string, TradeSaveRecord>();
    for (const userId of userIds) {
      for (const slot of [1, 2, 3]) {
        const key = `${userId}:${slot}`;
        const rec = this.saves.get(key);
        if (rec) saveSnapshot.set(key, structuredClone(rec));
      }
    }
    const sessionSnap = this.sessions.get(tradeId)
      ? cloneSession(this.sessions.get(tradeId)!)
      : null;
    const holdingSnapshot = new Map<string, TradeEscrowHolding>();
    for (const userId of userIds) {
      const hKey = `${tradeId}:${userId}`;
      const h = this.holdings.get(hKey);
      if (h) holdingSnapshot.set(hKey, structuredClone(h));
    }
    const addedIdempotencyKeys: string[] = [];
    const pushedAuditEntries: TradeAuditLogEntry[] = [];
    const auditLengthBefore = this.auditLogs.length;
    const syncedExternal: Array<{
      userId: string;
      slot: number;
      prev: TradeSaveRecord | null;
      committedVersion: number;
    }> = [];

    const tx = {
      pushedAuditEntries,
      setIdempotency: (
        key: string,
        value: { operation: string; requestHash: string; response: unknown; createdAt: number }
      ) => {
        if (!this.idempotency.has(key)) {
          addedIdempotencyKeys.push(key);
        }
        this.idempotency.set(key, value);
      },
    };

    try {
      const output = await fn(tx);
      if (this.saveBridge) {
        for (const userId of [...new Set(userIds)].sort()) {
          for (const slot of [1, 2, 3]) {
            const key = `${userId}:${slot}`;
            const prev = saveSnapshot.get(key) ?? null;
            const next = this.saves.get(key);
            if (next && next.version > (prev?.version ?? 0)) {
              const expectedVer = prev?.version ?? 0;
              await this.saveBridge.putSave(
                userId,
                slot,
                next.save,
                expectedVer,
                randomUUID()
              );
              syncedExternal.push({
                userId,
                slot,
                prev,
                committedVersion: expectedVer + 1,
              });
            }
          }
        }
      }
      return output;
    } catch (error) {
      if (this.saveBridge) {
        for (const entry of syncedExternal) {
          if (this.saveBridge.restoreSave) {
            await this.saveBridge.restoreSave(entry.userId, entry.slot, entry.prev);
          } else if (entry.prev) {
            await this.saveBridge.putSave(
              entry.userId,
              entry.slot,
              entry.prev.save,
              entry.committedVersion,
              randomUUID()
            );
            saveSnapshot.set(`${entry.userId}:${entry.slot}`, {
              ...entry.prev,
              version: entry.committedVersion + 1,
            });
          }
        }
      }
      for (const userId of userIds) {
        for (const slot of [1, 2, 3]) {
          const key = `${userId}:${slot}`;
          const prev = saveSnapshot.get(key);
          if (prev) this.saves.set(key, prev);
          else this.saves.delete(key);
        }
      }
      if (sessionSnap) {
        this.sessions.set(tradeId, sessionSnap);
      } else {
        this.sessions.delete(tradeId);
      }
      this.syncSessionIndexes(tradeId, sessionSnap, userIds);
      for (const userId of userIds) {
        const hKey = `${tradeId}:${userId}`;
        const prevH = holdingSnapshot.get(hKey) ?? null;
        if (prevH) this.holdings.set(hKey, prevH);
        else this.holdings.delete(hKey);
        this.syncHoldingIndex(hKey, prevH);
      }
      for (const k of addedIdempotencyKeys) {
        this.idempotency.delete(k);
      }
      if (pushedAuditEntries.length > 0) {
        const rolledBackIds = new Set(pushedAuditEntries.map((e) => e.id));
        const tradeLogs = this.auditLogsByTrade.get(tradeId);
        if (tradeLogs) {
          const kept = tradeLogs.filter((e) => !rolledBackIds.has(e.id));
          if (kept.length === 0) this.auditLogsByTrade.delete(tradeId);
          else this.auditLogsByTrade.set(tradeId, kept);
        }
        for (const uid of new Set(userIds)) {
          const userLogs = this.auditLogsByUser.get(uid);
          if (userLogs) {
            const kept = userLogs.filter((e) => !rolledBackIds.has(e.id));
            if (kept.length === 0) this.auditLogsByUser.delete(uid);
            else this.auditLogsByUser.set(uid, kept);
          }
        }
      }
      this.auditLogs.length = auditLengthBefore;
      throw error;
    }
  }

  private async withUserLocks<T>(userIds: string[], fn: () => T | Promise<T>): Promise<T> {
    const sorted = [...new Set(userIds)].sort();
    const releases: Array<() => void> = [];
    for (const uid of sorted) {
      releases.push(await acquireMapMutex(this.userMutexTails, uid));
    }
    try {
      return await fn();
    } finally {
      for (let i = releases.length - 1; i >= 0; i--) {
        releases[i]();
      }
      this.pruneBoundedHistoryWhenIdle();
    }
  }

  private async withTradeAndUserLocks<T>(
    tradeId: string,
    userIds: string[],
    fn: () => T | Promise<T>
  ): Promise<T> {
    const releaseTrade = await acquireMapMutex(this.tradeMutexTails, tradeId);
    try {
      return await this.withUserLocks(userIds, fn);
    } finally {
      releaseTrade();
      this.pruneBoundedHistoryWhenIdle();
    }
  }
}

async function acquireMapMutex(
  tails: Map<string, Promise<void>>,
  key: string
): Promise<() => void> {
  const prev = tails.get(key) ?? Promise.resolve();
  let releaseCurrent!: () => void;
  const current = new Promise<void>((resolve) => {
    releaseCurrent = resolve;
  });
  const nextTail = prev.then(() => current, () => current);
  tails.set(key, nextTail);
  await prev;
  return () => {
    releaseCurrent();
    if (tails.get(key) === nextTail) {
      tails.delete(key);
    }
  };
}

function mapSupabaseError(error: { message: string }, fallback: string): TradeServiceError {
  const msg = error.message || "";
  if (msg.includes("idempotency_key_reused")) {
    return new TradeServiceError("Idempotency-Key đã được dùng cho yêu cầu giao dịch khác.", 409, "idempotency_key_reused", { cause: error });
  }
  if (msg.includes("trade_revision_mismatch")) {
    return new TradeServiceError("Đề nghị đã thay đổi — cần kiểm tra và khóa lại.", 409, "trade_revision_mismatch", { cause: error });
  }
  if (msg.includes("trade_bag_full") || msg.includes("trade_stack_overflow")) {
    return new TradeServiceError("Túi đồ người nhận không đủ chỗ trống.", 409, "trade_bag_full", { cause: error });
  }
  if (msg.includes("trade_gold_cap_exceeded")) {
    return new TradeServiceError("Số Vàng sau giao dịch vượt giới hạn tối đa.", 409, "trade_gold_cap_exceeded", { cause: error });
  }
  if (msg.includes("trade_already_locked")) {
    return new TradeServiceError("Đề nghị đã được khóa trước đó.", 409, "trade_already_locked", { cause: error });
  }
  if (msg.includes("trade_not_locked")) {
    return new TradeServiceError("Cả hai bên phải khóa đề nghị trước khi xác nhận.", 409, "trade_not_locked", { cause: error });
  }
  if (msg.includes("trade_already_active")) {
    return new TradeServiceError("Một trong hai người chơi đang có giao dịch khác đang diễn ra.", 409, "trade_already_active", { cause: error });
  }
  if (msg.includes("trade_self_forbidden")) {
    return new TradeServiceError("Không thể tự giao dịch với chính mình.", 400, "trade_self", { cause: error });
  }
  if (msg.includes("trade_already_completed") || msg.includes("trade_already_finalized")) {
    return new TradeServiceError("Giao dịch đã kết thúc.", 409, "trade_already_finalized", { cause: error });
  }
  if (msg.includes("trade_not_found") || msg.includes("trade_save_not_found")) {
    return new TradeServiceError("Không tìm thấy phiên giao dịch hoặc dữ liệu save.", 404, "trade_not_found", { cause: error });
  }
  if (msg.includes("trade_forbidden")) {
    return new TradeServiceError("Bạn không có quyền thao tác trên phiên giao dịch này.", 403, "trade_forbidden", { cause: error });
  }
  if (msg.includes("save_too_large")) {
    return new TradeServiceError("Save vượt quá giới hạn 64 KB.", 413, "save_too_large", { cause: error });
  }
  if (msg.includes("trade_")) {
    return new TradeServiceError(fallback, 400, "trade_invalid", { cause: error });
  }
  return new TradeServiceError(fallback, 503, "trade_db_error", { cause: error });
}

function parseOfferJson(raw: unknown): { items: TradeItemOffer[]; gold: number } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { items: [], gold: 0 };
  const record = raw as Record<string, unknown>;
  const gold =
    typeof record.gold === "number" && Number.isFinite(record.gold)
      ? Math.max(0, Math.floor(record.gold))
      : 0;
  const rawItems = Array.isArray(record.items) ? record.items : [];
  const items: TradeItemOffer[] = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const rawItem = (obj.item && typeof obj.item === "object" ? obj.item : obj) as Record<string, unknown>;
    const uid = typeof obj.uid === "string" ? obj.uid : String(rawItem.uid ?? "");
    const defId = typeof obj.defId === "string" ? obj.defId : String(rawItem.defId ?? "");
    const qty = typeof obj.qty === "number" ? Math.max(1, Math.floor(obj.qty)) : 1;
    if (!uid || !defId) continue;
    const itemInst: ItemInstance = {
      uid,
      defId,
      qty,
      enhanceLevel: typeof rawItem.enhanceLevel === "number" ? Math.max(0, Math.floor(rawItem.enhanceLevel)) : 0,
      ...(typeof rawItem.pityBonus === "number" ? { pityBonus: rawItem.pityBonus } : {}),
      ...(typeof rawItem.infusedElement === "string"
        ? { infusedElement: rawItem.infusedElement as ItemInstance["infusedElement"] }
        : {}),
      ...(rawItem.bonusStats && typeof rawItem.bonusStats === "object"
        ? { bonusStats: rawItem.bonusStats as ItemInstance["bonusStats"] }
        : {}),
    };
    items.push({ uid, defId, qty, item: itemInst });
  }
  return { items, gold };
}

function parseEpochMs(value: unknown, fallback: number | null): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) return ms;
  }
  return fallback;
}

/**
 * Supabase persistence adapter backed by PostgreSQL SECURITY DEFINER RPCs
 * (`set_trade_offer_atomic`, `lock_trade_escrow_atomic`, `settle_trade_escrow_atomic`,
 * `refund_trade_escrow_atomic`) and `trade_sessions` / `trade_audit_logs`.
 */
export class SupabaseTradeStore implements TradeStore {
  constructor(private readonly client: SupabaseClient) {}

  static fromEnvironment(): SupabaseTradeStore | null {
    const url = process.env.SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url || !serviceKey) return null;
    return new SupabaseTradeStore(
      createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    );
  }

  async getSave(userId: string, characterSlot = 1): Promise<TradeSaveRecord | null> {
    const { data, error } = await this.client
      .from("player_saves")
      .select("save_json, version, updated_at")
      .eq("user_id", userId)
      .eq("character_slot", characterSlot)
      .maybeSingle();
    if (error) {
      throw new TradeServiceError("Không thể tải save cloud.", 503, "trade_db_error", { cause: error });
    }
    if (!data) return null;
    const cleaned = sanitizeSaveData(data.save_json);
    if (!cleaned) {
      throw new TradeServiceError("Save cloud không hợp lệ.", 502, "invalid_save");
    }
    return {
      save: cleaned,
      version: data.version as number,
      updatedAt: String(data.updated_at),
    };
  }

  async getSession(tradeId: string): Promise<TradeSessionSnapshot | null> {
    const { data, error } = await this.client
      .from("trade_sessions")
      .select("*")
      .eq("id", tradeId)
      .maybeSingle();
    if (error) {
      throw new TradeServiceError("Không thể tải phiên giao dịch.", 503, "trade_db_error", { cause: error });
    }
    if (!data) return null;
    return this.hydrateSessionRow(data as Record<string, unknown>);
  }

  async getActiveSessionForUser(userId: string): Promise<TradeSessionSnapshot | null> {
    const { data, error } = await this.client
      .from("trade_sessions")
      .select("*")
      .in("status", ["pending_invite", "negotiating", "locked", "completing"])
      .or(`initiator_id.eq.${userId},partner_id.eq.${userId}`)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      throw new TradeServiceError("Không thể kiểm tra giao dịch đang hoạt động.", 503, "trade_db_error", { cause: error });
    }
    if (!data) return null;
    return this.hydrateSessionRow(data as Record<string, unknown>);
  }

  async createSession(
    session: TradeSessionSnapshot,
    auditEntry: TradeAuditLogEntry
  ): Promise<TradeSessionSnapshot> {
    const { data, error } = await this.client.rpc("create_trade_session_atomic", {
      p_trade_id: session.id,
      p_server_id: session.serverId,
      p_map_id: session.mapId,
      p_instance_id: session.instanceId,
      p_initiator_id: session.initiator.userId,
      p_partner_id: session.partner.userId,
      p_expires_at: session.expiresAt ? new Date(session.expiresAt).toISOString() : null,
      p_audit_id: auditEntry.id,
      p_event_type: auditEntry.eventType,
      p_audit_details: auditEntry.details,
    });
    if (error || !data) {
      throw mapSupabaseError(error ?? { message: "unknown" }, "Không thể tạo phiên giao dịch.");
    }
    return this.hydrateSessionRow(data as Record<string, unknown>, session);
  }

  async saveSessionTransition(
    session: TradeSessionSnapshot,
    auditEntry?: TradeAuditLogEntry
  ): Promise<TradeSessionSnapshot> {
    const { data, error } = await this.client
      .from("trade_sessions")
      .update({
        status: session.status,
        escrow_status: session.escrowStatus,
        offer_revision: session.offerRevision,
        initiator_disconnected_at: session.initiator.disconnectedAt
          ? new Date(session.initiator.disconnectedAt).toISOString()
          : null,
        partner_disconnected_at: session.partner.disconnectedAt
          ? new Date(session.partner.disconnectedAt).toISOString()
          : null,
        disconnect_deadline_at: session.disconnectDeadlineAt
          ? new Date(session.disconnectDeadlineAt).toISOString()
          : null,
        expires_at: session.expiresAt ? new Date(session.expiresAt).toISOString() : null,
        cancel_reason: session.cancelReason ?? null,
        updated_at: new Date(session.updatedAt).toISOString(),
      })
      .eq("id", session.id)
      .select("*")
      .single();
    if (error || !data) {
      throw new TradeServiceError("Không thể cập nhật phiên giao dịch.", 503, "trade_db_error", {
        cause: error ?? undefined,
      });
    }
    if (auditEntry) await this.insertAuditEntry(auditEntry);
    return this.hydrateSessionRow(data as Record<string, unknown>, session);
  }

  async setOfferAtomic(input: StoreSetOfferInput): Promise<StoreSetOfferOutput> {
    const current = await this.getSession(input.tradeId);
    if (!current) {
      throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
    }
    const isInitiator = input.actorUserId === current.initiator.userId;
    const actorSide = isInitiator ? current.initiator : current.partner;
    const partnerSide = isInitiator ? current.partner : current.initiator;
    const [actorSaveRec, partnerSaveRec] = await Promise.all([
      this.getSave(actorSide.userId, input.characterSlot),
      this.getSave(partnerSide.userId, input.characterSlot),
    ]);
    if (!actorSaveRec || !partnerSaveRec) {
      throw new TradeServiceError("Không tìm thấy save người chơi.", 404, "trade_save_not_found");
    }

    // Build post-refund save views when either side currently holds items/gold in escrow.
    const effectiveActorSave = actorSide.locked
      ? creditOfferToSave(actorSaveRec.save, actorSide.items, actorSide.gold, {
          enforceCapacity: false,
          nowMs: input.nowMs,
        })
      : actorSaveRec.save;
    const effectivePartnerSave = partnerSide.locked
      ? creditOfferToSave(partnerSaveRec.save, partnerSide.items, partnerSide.gold, {
          enforceCapacity: false,
          nowMs: input.nowMs,
        })
      : partnerSaveRec.save;

    const validation = validateTradeTransfer({
      senderSave: effectiveActorSave,
      receiverSave: effectivePartnerSave,
      items: input.items,
      gold: input.gold,
      outgoingFromReceiver: partnerSide.items.map((entry) => ({
        uid: entry.uid,
        qty: entry.qty,
      })),
    });

    if (!validation.valid) {
      throw new TradeServiceError(
        validation.reason ?? "Đề nghị giao dịch không hợp lệ.",
        400,
        "trade_offer_invalid"
      );
    }

    const rpcItems = enrichOfferItemsWithCategory(validation.normalizedItems);

    const { data, error } = await this.client.rpc("set_trade_offer_atomic", {
      p_trade_id: input.tradeId,
      p_actor_user_id: input.actorUserId,
      p_character_slot: input.characterSlot,
      p_items: rpcItems,
      p_gold: input.gold,
      p_expected_revision: input.expectedRevision ?? null,
    });
    if (error || !data) {
      throw mapSupabaseError(error ?? { message: "unknown" }, "Không thể cập nhật đề nghị giao dịch.");
    }

    const payload = data as Record<string, unknown>;
    const session = await this.hydrateSessionRow(
      payload.session as Record<string, unknown>,
      current
    );
    const refundedSaves = this.extractRefundedSaves(session, payload);
    return { session, refundedSaves };
  }

  async lockOfferAtomic(input: StoreLockOfferInput): Promise<StoreLockOfferOutput> {
    const current = await this.getSession(input.tradeId);
    if (!current) {
      throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
    }
    const isInitiator = input.actorUserId === current.initiator.userId;
    const actorSide = isInitiator ? current.initiator : current.partner;
    const partnerSide = isInitiator ? current.partner : current.initiator;

    const [actorSaveRec, partnerSaveRec] = await Promise.all([
      this.getSave(actorSide.userId, input.characterSlot),
      this.getSave(partnerSide.userId, input.characterSlot),
    ]);
    if (!actorSaveRec || !partnerSaveRec) {
      throw new TradeServiceError("Không tìm thấy save người chơi.", 404, "trade_save_not_found");
    }

    const validation = validateTradeTransfer({
      senderSave: actorSaveRec.save,
      receiverSave: partnerSaveRec.save,
      items: actorSide.items.map((entry) => ({ uid: entry.uid, qty: entry.qty })),
      gold: actorSide.gold,
      outgoingFromReceiver: partnerSide.locked
        ? []
        : partnerSide.items.map((entry) => ({ uid: entry.uid, qty: entry.qty })),
    });
    if (!validation.valid) {
      throw new TradeServiceError(
        validation.reason ?? "Không thể khóa đề nghị vào escrow.",
        409,
        "trade_validation_failed"
      );
    }

    const rpcItems = enrichOfferItemsWithCategory(validation.normalizedItems);
    const { data, error } = await this.client.rpc("lock_trade_escrow_atomic", {
      p_trade_id: input.tradeId,
      p_actor_user_id: input.actorUserId,
      p_character_slot: input.characterSlot,
      p_expected_revision: input.expectedRevision,
      p_items: rpcItems,
      p_gold: validation.normalizedGold,
      p_idempotency_key: input.idempotencyKey,
      p_request_hash: input.requestHash,
    });
    if (error || !data) {
      throw mapSupabaseError(error ?? { message: "unknown" }, "Không thể khóa escrow giao dịch.");
    }
    const payload = data as Record<string, unknown>;
    const session = await this.hydrateSessionRow(
      payload.session as Record<string, unknown>,
      current
    );
    const actorSave = sanitizeSaveData(payload.actorSave);
    if (!actorSave) {
      throw new TradeServiceError("Dữ liệu save sau khi khóa escrow không hợp lệ.", 502, "invalid_save");
    }
    return {
      session,
      actorSave,
      actorVersion: payload.actorVersion as number,
      updatedAt: new Date(session.updatedAt).toISOString(),
      idempotentReplay: payload.idempotentReplay === true,
    };
  }

  async settleTradeAtomic(input: StoreSettleInput): Promise<StoreSettleOutput> {
    const current = await this.getSession(input.tradeId);
    if (!current) {
      throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
    }
    const { data, error } = await this.client.rpc("settle_trade_escrow_atomic", {
      p_trade_id: input.tradeId,
      p_actor_user_id: input.actorUserId,
      p_character_slot: input.characterSlot,
      p_expected_revision: input.expectedRevision,
      p_idempotency_key: input.idempotencyKey,
      p_request_hash: input.requestHash,
    });
    if (error || !data) {
      throw mapSupabaseError(error ?? { message: "unknown" }, "Không thể hoàn tất giao dịch.");
    }
    const payload = data as Record<string, unknown>;
    const session = await this.hydrateSessionRow(
      payload.session as Record<string, unknown>,
      current
    );
    const idempotentReplay = payload.idempotentReplay === true;
    const settled = payload.settled === true;
    if (!settled) {
      return { settled: false, session, idempotentReplay };
    }
    const initiatorSave = sanitizeSaveData(payload.initiatorSave);
    const partnerSave = sanitizeSaveData(payload.partnerSave);
    if (!initiatorSave || !partnerSave) {
      throw new TradeServiceError("Dữ liệu save sau tất toán không hợp lệ.", 502, "invalid_save");
    }
    return {
      settled: true,
      session,
      initiatorSave,
      initiatorVersion: payload.initiatorVersion as number,
      partnerSave,
      partnerVersion: payload.partnerVersion as number,
      updatedAt: new Date(session.updatedAt).toISOString(),
      idempotentReplay,
    };
  }

  async refundEscrowAtomic(input: StoreRefundInput): Promise<StoreRefundOutput> {
    const current = await this.getSession(input.tradeId);
    const { data, error } = await this.client.rpc("refund_trade_escrow_atomic", {
      p_trade_id: input.tradeId,
      p_actor_user_id: input.actorUserId,
      p_character_slot: input.characterSlot,
      p_reason: input.reason,
      p_next_status: input.nextStatus,
      p_idempotency_key: input.idempotencyKey,
      p_request_hash: input.requestHash,
    });
    if (error || !data) {
      throw mapSupabaseError(error ?? { message: "unknown" }, "Không thể hoàn trả escrow.");
    }
    const payload = data as Record<string, unknown>;
    const session = await this.hydrateSessionRow(
      payload.session as Record<string, unknown>,
      current ?? undefined
    );
    return {
      session,
      refundedCount: Number(payload.refundedCount ?? 0),
      refundedSaves: this.extractRefundedSaves(session, payload),
      idempotentReplay: payload.idempotentReplay === true,
    };
  }

  async listSessionsPastDeadline(nowMs: number): Promise<TradeSessionSnapshot[]> {
    const iso = new Date(nowMs).toISOString();
    const { data, error } = await this.client
      .from("trade_sessions")
      .select("*")
      .in("status", ["pending_invite", "negotiating", "locked", "completing"])
      .or(`expires_at.lte.${iso},disconnect_deadline_at.lte.${iso}`);
    if (error || !data || data.length === 0) return [];
    return this.hydrateSessionRows(data as Array<Record<string, unknown>>);
  }

  async listIncompleteSessions(): Promise<TradeSessionSnapshot[]> {
    const { data, error } = await this.client
      .from("trade_sessions")
      .select("*")
      .in("status", ["pending_invite", "negotiating", "locked", "completing"]);
    if (error || !data || data.length === 0) return [];
    return this.hydrateSessionRows(data as Array<Record<string, unknown>>);
  }

  async listSessionsWithHeldEscrow(): Promise<string[]> {
    const { data, error } = await this.client
      .from("trade_escrow_holdings")
      .select("trade_id")
      .eq("status", "held");
    if (error || !data) return [];
    const ids = new Set<string>();
    for (const r of data) {
      if (r.trade_id) ids.add(String(r.trade_id));
    }
    return Array.from(ids);
  }

  async getAuditLogs(tradeId: string): Promise<TradeAuditLogEntry[]> {
    const { data, error } = await this.client
      .from("trade_audit_logs")
      .select("*")
      .eq("trade_id", tradeId)
      .order("created_at", { ascending: true });
    if (error || !data) return [];
    return data.map((row) => this.mapAuditRow(row as Record<string, unknown>));
  }

  async getTradeHistory(userId: string, limit: number): Promise<TradeAuditLogEntry[]> {
    const { data, error } = await this.client
      .from("trade_audit_logs")
      .select("*")
      .or(`initiator_id.eq.${userId},partner_id.eq.${userId}`)
      .order("created_at", { ascending: false })
      .limit(Math.max(1, limit));
    if (error || !data) return [];
    return data.map((row) => this.mapAuditRow(row as Record<string, unknown>));
  }

  async cleanupExpiredIdempotencyKeys(): Promise<number> {
    const { data, error } = await this.client.rpc("cleanup_expired_trade_idempotency_keys");
    if (error || typeof data !== "number") return 0;
    return data;
  }

  private async insertAuditEntry(entry: TradeAuditLogEntry): Promise<void> {
    await this.client.from("trade_audit_logs").insert({
      id: entry.id,
      trade_id: entry.tradeId,
      actor_user_id: entry.actorUserId,
      initiator_id: entry.initiatorId,
      partner_id: entry.partnerId,
      event_type: entry.eventType,
      offer_revision: entry.offerRevision,
      escrow_status: entry.escrowStatus,
      details: entry.details,
    });
  }

  private mapAuditRow(row: Record<string, unknown>): TradeAuditLogEntry {
    return {
      id: String(row.id),
      tradeId: String(row.trade_id),
      actorUserId: typeof row.actor_user_id === "string" ? row.actor_user_id : null,
      initiatorId: String(row.initiator_id),
      partnerId: String(row.partner_id),
      eventType: String(row.event_type),
      offerRevision: Number(row.offer_revision ?? 1),
      escrowStatus: (row.escrow_status as TradeEscrowStatus) ?? "none",
      details:
        row.details && typeof row.details === "object" && !Array.isArray(row.details)
          ? (row.details as Record<string, unknown>)
          : {},
      createdAt: parseEpochMs(row.created_at, Date.now()) ?? Date.now(),
    };
  }

  private extractRefundedSaves(
    session: TradeSessionSnapshot,
    payload: Record<string, unknown>
  ): Array<{ userId: string; save: SaveDataV3; version: number; updatedAt: string }> {
    const out: Array<{ userId: string; save: SaveDataV3; version: number; updatedAt: string }> = [];
    const updatedAt = new Date(session.updatedAt).toISOString();
    if (payload.initiatorSave && typeof payload.initiatorVersion === "number") {
      const cleaned = sanitizeSaveData(payload.initiatorSave);
      if (cleaned) {
        out.push({
          userId: session.initiator.userId,
          save: cleaned,
          version: payload.initiatorVersion,
          updatedAt,
        });
      }
    }
    if (payload.partnerSave && typeof payload.partnerVersion === "number") {
      const cleaned = sanitizeSaveData(payload.partnerSave);
      if (cleaned) {
        out.push({
          userId: session.partner.userId,
          save: cleaned,
          version: payload.partnerVersion,
          updatedAt,
        });
      }
    }
    return out;
  }

  private async hydrateSessionRows(
    rows: Array<Record<string, unknown>>
  ): Promise<TradeSessionSnapshot[]> {
    if (rows.length === 0) return [];
    const userIdSet = new Set<string>();
    for (const row of rows) {
      if (typeof row.initiator_id === "string" && row.initiator_id) userIdSet.add(row.initiator_id);
      if (typeof row.partner_id === "string" && row.partner_id) userIdSet.add(row.partner_id);
    }
    const profileNames = new Map<string, string>();
    if (userIdSet.size > 0) {
      const { data: profiles } = await this.client
        .from("profiles")
        .select("id, username")
        .in("id", Array.from(userIdSet));
      for (const prof of profiles ?? []) {
        if (typeof prof.id === "string" && typeof prof.username === "string") {
          profileNames.set(prof.id, prof.username);
        }
      }
    }
    const out: TradeSessionSnapshot[] = [];
    for (const row of rows) {
      out.push(await this.hydrateSessionRow(row, undefined, profileNames));
    }
    return out;
  }

  private async hydrateSessionRow(
    row: Record<string, unknown>,
    hint?: TradeSessionSnapshot,
    profileNames?: ReadonlyMap<string, string>
  ): Promise<TradeSessionSnapshot> {
    const initiatorId = String(row.initiator_id);
    const partnerId = String(row.partner_id);
    const initOffer = parseOfferJson(row.initiator_offer);
    const partOffer = parseOfferJson(row.partner_offer);
    const offerRevision = Number(row.offer_revision ?? 1);
    const initDiscAt = parseEpochMs(row.initiator_disconnected_at, null);
    const partDiscAt = parseEpochMs(row.partner_disconnected_at, null);

    let initName = hint?.initiator.username ?? profileNames?.get(initiatorId) ?? initiatorId.slice(0, 12);
    let partName = hint?.partner.username ?? profileNames?.get(partnerId) ?? partnerId.slice(0, 12);
    let initLevel = hint?.initiator.level ?? MIN_TRADE_LEVEL;
    let partLevel = hint?.partner.level ?? MIN_TRADE_LEVEL;

    if (!hint && !profileNames) {
      const { data: profiles } = await this.client
        .from("profiles")
        .select("id, username")
        .in("id", [initiatorId, partnerId]);
      for (const prof of profiles ?? []) {
        if (prof.id === initiatorId && typeof prof.username === "string") initName = prof.username;
        if (prof.id === partnerId && typeof prof.username === "string") partName = prof.username;
      }
    }

    return {
      id: String(row.id),
      serverId: String(row.server_id),
      mapId: String(row.map_id),
      instanceId: String(row.instance_id),
      status: row.status as TradeSessionStatus,
      escrowStatus: (row.escrow_status as TradeEscrowStatus) ?? "none",
      offerRevision,
      initiator: {
        userId: initiatorId,
        username: initName,
        level: initLevel,
        items: initOffer.items,
        gold: initOffer.gold,
        locked: row.initiator_locked === true,
        confirmed: row.initiator_confirmed === true,
        connected: initDiscAt === null,
        disconnectedAt: initDiscAt,
        lastReadyRevision: row.initiator_locked === true ? offerRevision : 0,
      },
      partner: {
        userId: partnerId,
        username: partName,
        level: partLevel,
        items: partOffer.items,
        gold: partOffer.gold,
        locked: row.partner_locked === true,
        confirmed: row.partner_confirmed === true,
        connected: partDiscAt === null,
        disconnectedAt: partDiscAt,
        lastReadyRevision: row.partner_locked === true ? offerRevision : 0,
      },
      createdAt: parseEpochMs(row.created_at, Date.now()) ?? Date.now(),
      updatedAt: parseEpochMs(row.updated_at, Date.now()) ?? Date.now(),
      expiresAt: parseEpochMs(row.expires_at, null),
      disconnectDeadlineAt: parseEpochMs(row.disconnect_deadline_at, null),
      ...(typeof row.cancel_reason === "string" ? { cancelReason: row.cancel_reason } : {}),
      ...(typeof row.settlement_id === "string" ? { settlementId: row.settlement_id } : {}),
    };
  }
}

export interface TradeServiceOptions {
  store?: TradeStore;
  presence?: TradePresenceProvider;
  clock?: () => number;
  inviteTtlMs?: number;
  reconnectGraceMs?: number;
  onEvent?: (event: TradeServiceEvent) => void;
}

/**
 * Authoritative server-side Player-to-Player Trade service.
 * Enforces proximity/combat/level/block/guest checks, transactional escrow isolation,
 * offerRevision anti-race unlocking, Idempotency-Key deduplication, 30s disconnect recovery,
 * and server crash recovery.
 */
export class TradeService {
  readonly store: TradeStore;
  readonly presence: TradePresenceProvider;
  private readonly clock: () => number;
  private readonly inviteTtlMs: number;
  private readonly reconnectGraceMs: number;
  private readonly onEvent?: (event: TradeServiceEvent) => void;

  constructor(options: TradeServiceOptions = {}) {
    this.store = options.store ?? new MemoryTradeStore();
    this.presence = options.presence ?? new InMemoryTradePresence();
    this.clock = options.clock ?? (() => Date.now());
    this.inviteTtlMs = options.inviteTtlMs ?? TRADE_INVITE_TTL_MS;
    this.reconnectGraceMs = options.reconnectGraceMs ?? TRADE_RECONNECT_GRACE_MS;
    this.onEvent = options.onEvent;
  }

  async invite(input: {
    initiatorUserId: string;
    partnerUserId: string;
    idempotencyKey?: string;
  }): Promise<{ session: TradeSessionSnapshot }> {
    const now = this.clock();
    if (input.initiatorUserId === input.partnerUserId) {
      throw new TradeServiceError("Không thể tự giao dịch với chính mình.", 400, "trade_self");
    }

    const { initiator, partner, initLevel, partLevel } = await this.validateLiveEligibility(
      input.initiatorUserId,
      input.partnerUserId,
      { requireBothConnected: true }
    );

    const [activeA, activeB] = await Promise.all([
      this.store.getActiveSessionForUser(initiator.userId),
      this.store.getActiveSessionForUser(partner.userId),
    ]);
    if (activeA || activeB) {
      throw new TradeServiceError(
        "Một trong hai người chơi đang có giao dịch khác đang diễn ra.",
        409,
        "trade_already_active"
      );
    }

    const tradeId = randomUUID();
    const session: TradeSessionSnapshot = {
      id: tradeId,
      serverId: initiator.serverId,
      mapId: initiator.mapId,
      instanceId: initiator.instanceId,
      status: "pending_invite",
      escrowStatus: "none",
      offerRevision: 1,
      initiator: {
        userId: initiator.userId,
        username: initiator.username,
        level: initLevel,
        items: [],
        gold: 0,
        locked: false,
        confirmed: false,
        connected: true,
        disconnectedAt: null,
        lastReadyRevision: 0,
      },
      partner: {
        userId: partner.userId,
        username: partner.username,
        level: partLevel,
        items: [],
        gold: 0,
        locked: false,
        confirmed: false,
        connected: true,
        disconnectedAt: null,
        lastReadyRevision: 0,
      },
      createdAt: now,
      updatedAt: now,
      expiresAt: now + this.inviteTtlMs,
      disconnectDeadlineAt: null,
    };

    const created = await this.store.createSession(session, {
      id: randomUUID(),
      tradeId,
      actorUserId: initiator.userId,
      initiatorId: initiator.userId,
      partnerId: partner.userId,
      eventType: "trade_invited",
      offerRevision: 1,
      escrowStatus: "none",
      details: {
        serverId: initiator.serverId,
        mapId: initiator.mapId,
        instanceId: initiator.instanceId,
      },
      createdAt: now,
    });

    this.emit({ type: "trade_invite", recipientUserId: partner.userId, session: created });
    this.emit({
      type: "trade_state",
      targetUserIds: [initiator.userId, partner.userId],
      session: created,
    });
    return { session: created };
  }

  async respond(input: {
    tradeId: string;
    actorUserId: string;
    accept: boolean;
    idempotencyKey?: string;
  }): Promise<{ session: TradeSessionSnapshot }> {
    const now = this.clock();
    const session = await this.requireSession(input.tradeId);

    if (session.partner.userId !== input.actorUserId) {
      throw new TradeServiceError(
        "Chỉ người được mời mới có quyền phản hồi lời mời giao dịch.",
        403,
        "trade_forbidden"
      );
    }
    if (session.status !== "pending_invite") {
      throw new TradeServiceError("Lời mời giao dịch không còn ở trạng thái chờ.", 409, "trade_invalid_state");
    }

    if (session.expiresAt !== null && now >= session.expiresAt) {
      const expired: TradeSessionSnapshot = {
        ...session,
        status: "expired",
        cancelReason: "invite_expired",
        updatedAt: now,
      };
      const saved = await this.store.saveSessionTransition(expired, {
        id: randomUUID(),
        tradeId: session.id,
        actorUserId: input.actorUserId,
        initiatorId: session.initiator.userId,
        partnerId: session.partner.userId,
        eventType: "trade_expired",
        offerRevision: session.offerRevision,
        escrowStatus: session.escrowStatus,
        details: { reason: "invite_expired" },
        createdAt: now,
      });
      this.emit({
        type: "trade_cancelled",
        targetUserIds: [session.initiator.userId, session.partner.userId],
        session: saved,
        reason: "invite_expired",
        saves: [],
      });
      throw new TradeServiceError("Lời mời giao dịch đã hết hạn.", 409, "trade_invite_expired");
    }

    if (!input.accept) {
      const declined: TradeSessionSnapshot = {
        ...session,
        status: "cancelled",
        cancelReason: "declined",
        expiresAt: null,
        updatedAt: now,
      };
      const saved = await this.store.saveSessionTransition(declined, {
        id: randomUUID(),
        tradeId: session.id,
        actorUserId: input.actorUserId,
        initiatorId: session.initiator.userId,
        partnerId: session.partner.userId,
        eventType: "trade_declined",
        offerRevision: session.offerRevision,
        escrowStatus: session.escrowStatus,
        details: { declinedBy: input.actorUserId },
        createdAt: now,
      });
      this.emit({
        type: "trade_cancelled",
        targetUserIds: [session.initiator.userId, session.partner.userId],
        session: saved,
        reason: "declined",
        saves: [],
      });
      return { session: saved };
    }

    const { initLevel, partLevel } = await this.validateLiveEligibility(
      session.initiator.userId,
      session.partner.userId,
      { requireBothConnected: true }
    );

    const accepted: TradeSessionSnapshot = {
      ...session,
      status: "negotiating",
      expiresAt: null,
      updatedAt: now,
      initiator: { ...session.initiator, level: initLevel },
      partner: { ...session.partner, level: partLevel },
    };
    const saved = await this.store.saveSessionTransition(accepted, {
      id: randomUUID(),
      tradeId: session.id,
      actorUserId: input.actorUserId,
      initiatorId: session.initiator.userId,
      partnerId: session.partner.userId,
      eventType: "trade_accepted",
      offerRevision: session.offerRevision,
      escrowStatus: session.escrowStatus,
      details: {},
      createdAt: now,
    });
    this.emit({
      type: "trade_state",
      targetUserIds: [session.initiator.userId, session.partner.userId],
      session: saved,
    });
    return { session: saved };
  }

  async setOffer(input: {
    tradeId: string;
    actorUserId: string;
    items: readonly TradeOfferItemInput[];
    gold: number;
    expectedRevision?: number;
    idempotencyKey?: string;
  }): Promise<{ session: TradeSessionSnapshot }> {
    const now = this.clock();
    const current = await this.requireSession(input.tradeId);
    const { initiator, partner, initLevel, partLevel } = await this.validateLiveEligibility(
      current.initiator.userId,
      current.partner.userId,
      { requireBothConnected: false, actorUserId: input.actorUserId }
    );
    const actorCtx = input.actorUserId === initiator.userId ? initiator : partner;
    const result = await this.store.setOfferAtomic({
      tradeId: input.tradeId,
      actorUserId: input.actorUserId,
      characterSlot: actorCtx.characterSlot ?? 1,
      items: input.items,
      gold: input.gold,
      expectedRevision: input.expectedRevision,
      nowMs: now,
      actorLevel: input.actorUserId === initiator.userId ? initLevel : partLevel,
      partnerLevel: input.actorUserId === initiator.userId ? partLevel : initLevel,
    });

    for (const r of result.refundedSaves) {
      this.emit({
        type: "authoritative_save_sync",
        userId: r.userId,
        sync: {
          tradeId: result.session.id,
          save: r.save,
          version: r.version,
          updatedAt: r.updatedAt,
          reason: "escrow_refunded",
        },
      });
    }
    this.emit({
      type: "trade_state",
      targetUserIds: [result.session.initiator.userId, result.session.partner.userId],
      session: result.session,
    });
    return { session: result.session };
  }

  async lockOffer(input: {
    tradeId: string;
    actorUserId: string;
    expectedRevision: number;
    idempotencyKey?: string;
  }): Promise<{ session: TradeSessionSnapshot; actorSave: SaveDataV3; actorVersion: number }> {
    const now = this.clock();
    const idempotencyKey = input.idempotencyKey ?? randomUUID();
    if (!isUuid(idempotencyKey)) {
      throw new TradeServiceError("Idempotency-Key không đúng định dạng UUID.", 400, "invalid_idempotency_key");
    }
    if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) {
      throw new TradeServiceError("expectedRevision không hợp lệ.", 400, "invalid_revision");
    }

    const current = await this.requireSession(input.tradeId);
    const { initiator, partner } = await this.validateLiveEligibility(
      current.initiator.userId,
      current.partner.userId,
      { requireBothConnected: true }
    );
    const actorCtx = input.actorUserId === initiator.userId ? initiator : partner;
    const slot = actorCtx.characterSlot ?? 1;

    const locked = await this.store.lockOfferAtomic({
      tradeId: input.tradeId,
      actorUserId: input.actorUserId,
      characterSlot: slot,
      expectedRevision: input.expectedRevision,
      idempotencyKey,
      requestHash: sha256Hex({
        op: "lock",
        tradeId: input.tradeId,
        actorUserId: input.actorUserId,
        expectedRevision: input.expectedRevision,
      }),
      nowMs: now,
    });

    if (!locked.idempotentReplay) {
      this.emit({
        type: "authoritative_save_sync",
        userId: input.actorUserId,
        sync: {
          tradeId: locked.session.id,
          save: locked.actorSave,
          version: locked.actorVersion,
          updatedAt: locked.updatedAt,
          reason: "escrow_locked",
        },
      });
      this.emit({
        type: "trade_state",
        targetUserIds: [locked.session.initiator.userId, locked.session.partner.userId],
        session: locked.session,
      });
    }

    return {
      session: locked.session,
      actorSave: locked.actorSave,
      actorVersion: locked.actorVersion,
    };
  }

  async unlockOffer(input: {
    tradeId: string;
    actorUserId: string;
    expectedRevision?: number;
    idempotencyKey?: string;
  }): Promise<{
    session: TradeSessionSnapshot;
    refundedSaves: Array<{ userId: string; save: SaveDataV3; version: number; updatedAt: string }>;
  }> {
    const now = this.clock();
    const idempotencyKey = input.idempotencyKey ?? randomUUID();
    if (!isUuid(idempotencyKey)) {
      throw new TradeServiceError("Idempotency-Key không đúng định dạng UUID.", 400, "invalid_idempotency_key");
    }
    const session = await this.requireSession(input.tradeId);
    if (
      input.actorUserId !== session.initiator.userId &&
      input.actorUserId !== session.partner.userId
    ) {
      throw new TradeServiceError("Bạn không thuộc phiên giao dịch này.", 403, "trade_forbidden");
    }
    const result = await this.store.refundEscrowAtomic({
      tradeId: input.tradeId,
      actorUserId: input.actorUserId,
      characterSlot: 1,
      reason: "unlocked_by_player",
      nextStatus: "negotiating",
      idempotencyKey,
      requestHash: sha256Hex({
        op: "unlock",
        tradeId: input.tradeId,
        actorUserId: input.actorUserId,
      }),
      nowMs: now,
    });
    if (!result.idempotentReplay) {
      for (const s of result.refundedSaves) {
        this.emit({
          type: "authoritative_save_sync",
          userId: s.userId,
          sync: {
            tradeId: result.session.id,
            save: s.save,
            version: s.version,
            updatedAt: s.updatedAt,
            reason: "escrow_refunded",
          },
        });
      }
      this.emit({
        type: "trade_state",
        targetUserIds: [result.session.initiator.userId, result.session.partner.userId],
        session: result.session,
      });
    }
    return {
      session: result.session,
      refundedSaves: result.refundedSaves,
    };
  }

  async confirmTrade(input: {
    tradeId: string;
    actorUserId: string;
    expectedRevision: number;
    idempotencyKey: string;
  }): Promise<{
    settled: boolean;
    session: TradeSessionSnapshot;
    initiatorSave?: SaveDataV3;
    initiatorVersion?: number;
    partnerSave?: SaveDataV3;
    partnerVersion?: number;
  }> {
    const now = this.clock();
    if (!input.idempotencyKey || !isUuid(input.idempotencyKey)) {
      throw new TradeServiceError(
        "Xác nhận giao dịch bắt buộc phải kèm Idempotency-Key UUID.",
        400,
        "invalid_idempotency_key"
      );
    }
    if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) {
      throw new TradeServiceError("expectedRevision không hợp lệ.", 400, "invalid_revision");
    }

    const current = await this.requireSession(input.tradeId);
    // Allow idempotency replay after completion without failing live checks.
    if (current.status !== "completed") {
      await this.validateLiveEligibility(current.initiator.userId, current.partner.userId, {
        requireBothConnected: true,
      });
    }

    const actorCtx = await this.presence.getPlayerContext(input.actorUserId);
    const slot = actorCtx?.characterSlot ?? 1;

    const result = await this.store.settleTradeAtomic({
      tradeId: input.tradeId,
      actorUserId: input.actorUserId,
      characterSlot: slot,
      expectedRevision: input.expectedRevision,
      idempotencyKey: input.idempotencyKey,
      requestHash: sha256Hex({
        op: "settle",
        tradeId: input.tradeId,
        actorUserId: input.actorUserId,
        expectedRevision: input.expectedRevision,
      }),
      nowMs: now,
    });

    if (!result.idempotentReplay) {
      if (result.settled && result.initiatorSave && result.partnerSave) {
        const saves: Array<{ userId: string; sync: TradeAuthoritativeSaveSync }> = [
          {
            userId: result.session.initiator.userId,
            sync: {
              tradeId: result.session.id,
              save: result.initiatorSave,
              version: result.initiatorVersion ?? 1,
              updatedAt: result.updatedAt,
              reason: "trade_settled",
            },
          },
          {
            userId: result.session.partner.userId,
            sync: {
              tradeId: result.session.id,
              save: result.partnerSave,
              version: result.partnerVersion ?? 1,
              updatedAt: result.updatedAt,
              reason: "trade_settled",
            },
          },
        ];
        for (const entry of saves) {
          this.emit({ type: "authoritative_save_sync", userId: entry.userId, sync: entry.sync });
        }
        this.emit({
          type: "trade_completed",
          targetUserIds: [result.session.initiator.userId, result.session.partner.userId],
          session: result.session,
          saves,
        });
      } else {
        this.emit({
          type: "trade_state",
          targetUserIds: [result.session.initiator.userId, result.session.partner.userId],
          session: result.session,
        });
      }
    }

    return {
      settled: result.settled,
      session: result.session,
      ...(result.initiatorSave ? { initiatorSave: result.initiatorSave } : {}),
      ...(result.initiatorVersion !== undefined ? { initiatorVersion: result.initiatorVersion } : {}),
      ...(result.partnerSave ? { partnerSave: result.partnerSave } : {}),
      ...(result.partnerVersion !== undefined ? { partnerVersion: result.partnerVersion } : {}),
    };
  }

  async cancelTrade(input: {
    tradeId: string;
    actorUserId: string;
    reason?: string;
    idempotencyKey?: string;
  }): Promise<{
    session: TradeSessionSnapshot;
    refundedCount: number;
    refundedSaves: Array<{ userId: string; save: SaveDataV3; version: number; updatedAt: string }>;
  }> {
    const now = this.clock();
    const session = await this.requireSession(input.tradeId);
    const isSystem = input.actorUserId === "system";
    if (
      !isSystem &&
      input.actorUserId !== session.initiator.userId &&
      input.actorUserId !== session.partner.userId
    ) {
      throw new TradeServiceError("Bạn không có quyền hủy phiên giao dịch này.", 403, "trade_forbidden");
    }
    if (session.status === "completed") {
      throw new TradeServiceError("Giao dịch đã hoàn tất, không thể hủy.", 409, "trade_already_completed");
    }

    const idempotencyKey = input.idempotencyKey ?? randomUUID();
    if (!isUuid(idempotencyKey)) {
      throw new TradeServiceError("Idempotency-Key không hợp lệ.", 400, "invalid_idempotency_key");
    }

    const reason = input.reason?.trim() || "cancelled_by_player";
    const result = await this.store.refundEscrowAtomic({
      tradeId: input.tradeId,
      actorUserId: isSystem ? null : input.actorUserId,
      characterSlot: 1,
      reason,
      nextStatus: "cancelled",
      idempotencyKey,
      requestHash: sha256Hex({ op: "cancel", tradeId: input.tradeId, reason }),
      nowMs: now,
    });

    if (!result.idempotentReplay) {
      const eventSaves = result.refundedSaves.map((entry) => ({
        userId: entry.userId,
        sync: {
          tradeId: result.session.id,
          save: entry.save,
          version: entry.version,
          updatedAt: entry.updatedAt,
          reason: "escrow_refunded" as const,
        },
      }));
      for (const s of eventSaves) {
        this.emit({ type: "authoritative_save_sync", userId: s.userId, sync: s.sync });
      }
      this.emit({
        type: "trade_cancelled",
        targetUserIds: [result.session.initiator.userId, result.session.partner.userId],
        session: result.session,
        reason,
        saves: eventSaves,
      });
    }

    return {
      session: result.session,
      refundedCount: result.refundedCount,
      refundedSaves: result.refundedSaves,
    };
  }

  async handleDisconnect(userId: string, nowMs = this.clock()): Promise<TradeSessionSnapshot | null> {
    const session = await this.store.getActiveSessionForUser(userId);
    if (!session) return null;

    if (session.status === "pending_invite") {
      const res = await this.cancelTrade({
        tradeId: session.id,
        actorUserId: "system",
        reason: "partner_disconnected",
      });
      return res.session;
    }

    const isInitiator = session.initiator.userId === userId;
    const updated: TradeSessionSnapshot = cloneSession(session);
    if (isInitiator) {
      updated.initiator.connected = false;
      updated.initiator.disconnectedAt = updated.initiator.disconnectedAt ?? nowMs;
    } else {
      updated.partner.connected = false;
      updated.partner.disconnectedAt = updated.partner.disconnectedAt ?? nowMs;
    }
    const candidateDeadline = nowMs + this.reconnectGraceMs;
    updated.disconnectDeadlineAt =
      updated.disconnectDeadlineAt !== null
        ? Math.min(updated.disconnectDeadlineAt, candidateDeadline)
        : candidateDeadline;
    updated.updatedAt = nowMs;

    const saved = await this.store.saveSessionTransition(updated, {
      id: randomUUID(),
      tradeId: session.id,
      actorUserId: userId,
      initiatorId: session.initiator.userId,
      partnerId: session.partner.userId,
      eventType: "player_disconnected",
      offerRevision: session.offerRevision,
      escrowStatus: session.escrowStatus,
      details: { disconnectDeadlineAt: updated.disconnectDeadlineAt },
      createdAt: nowMs,
    });

    this.emit({
      type: "trade_state",
      targetUserIds: [saved.initiator.userId, saved.partner.userId],
      session: saved,
    });
    return saved;
  }

  async handleReconnect(userId: string, nowMs = this.clock()): Promise<TradeSessionSnapshot | null> {
    const session = await this.store.getActiveSessionForUser(userId);
    if (!session) return null;

    if (session.disconnectDeadlineAt !== null && nowMs >= session.disconnectDeadlineAt) {
      await this.sweepExpiredTrades(nowMs);
      return null;
    }

    const isInitiator = session.initiator.userId === userId;
    const updated = cloneSession(session);
    if (isInitiator) {
      updated.initiator.connected = true;
      updated.initiator.disconnectedAt = null;
    } else {
      updated.partner.connected = true;
      updated.partner.disconnectedAt = null;
    }

    const deadlines: number[] = [];
    if (!updated.initiator.connected && updated.initiator.disconnectedAt !== null) {
      deadlines.push(updated.initiator.disconnectedAt + this.reconnectGraceMs);
    }
    if (!updated.partner.connected && updated.partner.disconnectedAt !== null) {
      deadlines.push(updated.partner.disconnectedAt + this.reconnectGraceMs);
    }
    updated.disconnectDeadlineAt = deadlines.length > 0 ? Math.min(...deadlines) : null;
    updated.updatedAt = nowMs;

    const saved = await this.store.saveSessionTransition(updated, {
      id: randomUUID(),
      tradeId: session.id,
      actorUserId: userId,
      initiatorId: session.initiator.userId,
      partnerId: session.partner.userId,
      eventType: "player_reconnected",
      offerRevision: session.offerRevision,
      escrowStatus: session.escrowStatus,
      details: { remainingGraceMs: updated.disconnectDeadlineAt ? updated.disconnectDeadlineAt - nowMs : 0 },
      createdAt: nowMs,
    });

    this.emit({
      type: "trade_state",
      targetUserIds: [saved.initiator.userId, saved.partner.userId],
      session: saved,
    });
    return saved;
  }

  async sweepExpiredTrades(nowMs = this.clock()): Promise<TradeSessionSnapshot[]> {
    const candidates = await this.store.listSessionsPastDeadline(nowMs);
    const expired: TradeSessionSnapshot[] = [];

    for (const session of candidates) {
      if (session.status === "completed" || session.status === "cancelled" || session.status === "expired") {
        continue;
      }
      const reason =
        session.status === "pending_invite" ? "invite_expired" : "disconnect_timeout";
      const result = await this.store.refundEscrowAtomic({
        tradeId: session.id,
        actorUserId: null,
        characterSlot: 1,
        reason,
        nextStatus: "expired",
        idempotencyKey: randomUUID(),
        requestHash: sha256Hex({ op: "expire", tradeId: session.id, reason }),
        nowMs,
      });
      expired.push(result.session);

      const eventSaves = result.refundedSaves.map((entry) => ({
        userId: entry.userId,
        sync: {
          tradeId: result.session.id,
          save: entry.save,
          version: entry.version,
          updatedAt: entry.updatedAt,
          reason: "escrow_refunded" as const,
        },
      }));
      for (const s of eventSaves) {
        this.emit({ type: "authoritative_save_sync", userId: s.userId, sync: s.sync });
      }
      this.emit({
        type: "trade_cancelled",
        targetUserIds: [result.session.initiator.userId, result.session.partner.userId],
        session: result.session,
        reason,
        saves: eventSaves,
      });
    }

    return expired;
  }

  /**
   * Startup crash recovery: refunds all escrow holdings left in incomplete/crashed sessions
   * (`pending_invite`, `negotiating`, `locked`, `completing`) back to their original owners
   * with zero duplication and zero loss.
   */
  async recoverIncompleteTrades(nowMs = this.clock()): Promise<{
    recoveredSessions: number;
    refundedHoldings: number;
  }> {
    const incomplete = await this.store.listIncompleteSessions();
    const heldTradeIds = await this.store.listSessionsWithHeldEscrow();
    const targetIds = [...new Set([...incomplete.map((s) => s.id), ...heldTradeIds])];

    let recoveredSessions = 0;
    let refundedHoldings = 0;

    for (const tradeId of targetIds) {
      const session = await this.store.getSession(tradeId);
      if (!session || session.status === "completed") continue;

      const result = await this.store.refundEscrowAtomic({
        tradeId,
        actorUserId: null,
        characterSlot: 1,
        reason: "server_crash_recovery",
        nextStatus: "expired",
        idempotencyKey: randomUUID(),
        requestHash: sha256Hex({ op: "crash_recovery", tradeId }),
        nowMs,
      });

      recoveredSessions += 1;
      refundedHoldings += result.refundedCount;

      for (const entry of result.refundedSaves) {
        this.emit({
          type: "authoritative_save_sync",
          userId: entry.userId,
          sync: {
            tradeId: result.session.id,
            save: entry.save,
            version: entry.version,
            updatedAt: entry.updatedAt,
            reason: "escrow_refunded",
          },
        });
      }
    }

    return { recoveredSessions, refundedHoldings };
  }

  async getSession(tradeId: string): Promise<TradeSessionSnapshot | null> {
    return this.store.getSession(tradeId);
  }

  async getActiveSessionForUser(userId: string): Promise<TradeSessionSnapshot | null> {
    return this.store.getActiveSessionForUser(userId);
  }

  async getAuditLogs(tradeId: string): Promise<TradeAuditLogEntry[]> {
    return this.store.getAuditLogs(tradeId);
  }

  async getTradeHistory(userId: string, limit = 50): Promise<TradeAuditLogEntry[]> {
    return this.store.getTradeHistory(userId, limit);
  }

  private async requireSession(tradeId: string): Promise<TradeSessionSnapshot> {
    const session = await this.store.getSession(tradeId);
    if (!session) {
      throw new TradeServiceError("Không tìm thấy phiên giao dịch.", 404, "trade_not_found");
    }
    return session;
  }

  private async validateLiveEligibility(
    initiatorId: string,
    partnerId: string,
    options: { requireBothConnected: boolean; actorUserId?: string }
  ): Promise<{
    initiator: TradePlayerContext;
    partner: TradePlayerContext;
    initLevel: number;
    partLevel: number;
  }> {
    const [initiator, partner] = await Promise.all([
      this.presence.getPlayerContext(initiatorId),
      this.presence.getPlayerContext(partnerId),
    ]);
    if (!initiator || !partner) {
      throw new TradeServiceError(
        "Người chơi không trực tuyến trên máy chủ.",
        409,
        "trade_player_offline"
      );
    }
    if (initiator.isGuest || partner.isGuest) {
      throw new TradeServiceError(
        "Tài khoản Khách (Guest) không thể giao dịch. Hãy đăng nhập tài khoản!",
        403,
        "trade_guest_forbidden"
      );
    }
    if (options.requireBothConnected && (initiator.connected === false || partner.connected === false)) {
      throw new TradeServiceError(
        "Cả hai người chơi phải đang kết nối ổn định để thực hiện thao tác này.",
        409,
        "trade_player_disconnected"
      );
    }
    if (options.actorUserId) {
      const actor = options.actorUserId === initiatorId ? initiator : partner;
      if (actor.connected === false) {
        throw new TradeServiceError("Bạn đang mất kết nối.", 409, "trade_player_disconnected");
      }
    }
    if (isBlockedBetween(initiator, partner)) {
      throw new TradeServiceError(
        "Không thể giao dịch khi một trong hai người chơi đã chặn nhau.",
        403,
        "trade_blocked"
      );
    }
    if (
      initiator.serverId !== partner.serverId ||
      initiator.mapId !== partner.mapId ||
      initiator.instanceId !== partner.instanceId
    ) {
      throw new TradeServiceError(
        "Hai người chơi phải đứng cùng kênh máy chủ, bản đồ và phân khu.",
        409,
        "trade_wrong_instance"
      );
    }

    const distance = Math.hypot(initiator.x - partner.x, initiator.y - partner.y);
    if (!Number.isFinite(distance) || distance > TRADE_MAX_DISTANCE_PX) {
      throw new TradeServiceError(
        `Hai người chơi phải đứng gần nhau trong phạm vi ${TRADE_MAX_DISTANCE_PX}px để giao dịch.`,
        409,
        "trade_too_far"
      );
    }

    if (initiator.downed || partner.downed) {
      throw new TradeServiceError("Không thể giao dịch khi có người chơi đang bị gục.", 409, "trade_downed");
    }
    if (initiator.inCombat || partner.inCombat) {
      throw new TradeServiceError("Không thể giao dịch khi đang trong chiến đấu.", 409, "trade_in_combat");
    }
    if (initiator.bossActive || partner.bossActive) {
      throw new TradeServiceError("Không thể giao dịch khi đang giao chiến với Boss.", 409, "trade_boss_active");
    }

    const [initSave, partSave] = await Promise.all([
      this.store.getSave(initiator.userId, initiator.characterSlot ?? 1),
      this.store.getSave(partner.userId, partner.characterSlot ?? 1),
    ]);
    if (!initSave || !partSave) {
      throw new TradeServiceError(
        "Cần có dữ liệu save máy chủ để tham gia giao dịch.",
        409,
        "trade_save_missing"
      );
    }

    const initLevel = Math.min(Math.floor(initiator.level), Math.floor(initSave.save.player.level ?? 1));
    const partLevel = Math.min(Math.floor(partner.level), Math.floor(partSave.save.player.level ?? 1));
    if (initLevel < MIN_TRADE_LEVEL || partLevel < MIN_TRADE_LEVEL) {
      throw new TradeServiceError(
        `Cả hai người chơi phải đạt tối thiểu Cấp ${MIN_TRADE_LEVEL} để giao dịch.`,
        403,
        "trade_level_too_low"
      );
    }

    return { initiator, partner, initLevel, partLevel };
  }

  private emit(event: TradeServiceEvent) {
    this.onEvent?.(event);
  }
}
