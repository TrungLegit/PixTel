import { createHash, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  EVENT_ACTION_KINDS,
  SAMPLE_FESTIVAL_EVENT,
  validateEventDefinitionJson,
  type ActiveEventView,
  type AdminEventRecord,
  type EventActionKind,
  type EventAuditLogEntry,
  type EventClaimResponse,
  type EventRewardAttachmentItem,
  type EventRewardDeliverySummary,
  type EventShopBuyResponse,
  type GameEventDefinition,
  type PlayerEventProgressState,
} from "../src/data/eventDefinitions";
import { getEventOrBaseItem } from "../src/data/eventItems";
import type { ItemInstance, SaveDataV2 } from "../src/data/types";

export const EVENT_ACTION_SANITY_CAPS: Record<EventActionKind, number> = {
  kill_enemies: 25,
  defeat_boss: 3,
  mine_resources: 20,
  trigger_reactions: 50,
  complete_coop: 5,
};

const VALID_ACTION_SET = new Set<string>(EVENT_ACTION_KINDS);
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class EventServiceError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly code = "event_error",
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "EventServiceError";
  }
}

export interface EventActionSourceMeta {
  source?: string;
  mapId?: string;
  roomId?: string;
  encounterId?: string;
  clientUntrusted?: boolean;
  [key: string]: unknown;
}

export interface RecordEventActionResult {
  actionKind: EventActionKind;
  requestedCount: number;
  appliedCount: number;
  sanityCapped: boolean;
  updatedEvents: {
    eventId: string;
    actionCounts: Partial<Record<EventActionKind, number>>;
    points: number;
    currencyBalance: number;
  }[];
}

export interface EventRewardDeliveryRequest {
  userId: string;
  sourceKind: "event_task" | "event_milestone" | "event_shop";
  sourceRef: string;
  title: string;
  body: string;
  gold: number;
  items: EventRewardAttachmentItem[];
}

export type EventRewardDeliverer = (
  req: EventRewardDeliveryRequest
) => Promise<EventRewardDeliverySummary>;

export interface EventServiceOptions {
  store?: EventStore;
  nowProvider?: () => number;
  deliverRewards?: EventRewardDeliverer;
  getPlayerLevel?: (userId: string) => Promise<number>;
}

export interface EventStore {
  listActiveEvents(nowMs: number): Promise<AdminEventRecord[]>;
  listAllEventsAdmin(): Promise<AdminEventRecord[]>;
  getEventRecord(eventId: string): Promise<AdminEventRecord | null>;
  upsertEvent(def: GameEventDefinition, nowMs: number): Promise<AdminEventRecord>;
  toggleEvent(eventId: string, enabled: boolean, nowMs: number): Promise<AdminEventRecord>;
  getPlayerProgress(eventId: string, userId: string): Promise<PlayerEventProgressState>;
  recordRealAction(params: {
    userId: string;
    actionKind: EventActionKind;
    appliedCount: number;
    requestedCount: number;
    sanityCapped: boolean;
    sourceMeta: EventActionSourceMeta;
    nowMs: number;
  }): Promise<RecordEventActionResult["updatedEvents"]>;
  claimReward(params: {
    userId: string;
    eventId: string;
    claimKind: "task" | "milestone";
    targetId: string;
    idempotencyKey: string;
    requestHash: string;
    nowMs: number;
    deliver: (grant: {
      gold: number;
      items: EventRewardAttachmentItem[];
      sourceRef: string;
      title: string;
      body: string;
    }) => Promise<EventRewardDeliverySummary>;
  }): Promise<EventClaimResponse>;
  buyShopOffer(params: {
    userId: string;
    eventId: string;
    offerId: string;
    quantity: number;
    playerLevel: number;
    idempotencyKey: string;
    requestHash: string;
    nowMs: number;
    deliver: (grant: {
      itemId: string;
      qty: number;
      sourceRef: string;
      title: string;
      body: string;
    }) => Promise<EventRewardDeliverySummary>;
  }): Promise<EventShopBuyResponse>;
  listLogsAdmin(eventId?: string, limit?: number): Promise<EventAuditLogEntry[]>;
}

class KeyedAsyncMutex {
  private readonly tails = new Map<string, Promise<unknown>>();

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const prev = this.tails.get(key) ?? Promise.resolve();
    const next = prev.then(task);
    const tracked = next
      .then(
        () => undefined,
        () => undefined
      )
      .finally(() => {
        if (this.tails.get(key) === tracked) {
          this.tails.delete(key);
        }
      });
    this.tails.set(key, tracked);
    return next;
  }
}

function hashRequest(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function emptyProgress(eventId: string, userId: string, nowIso: string): PlayerEventProgressState {
  return {
    eventId,
    userId,
    actionCounts: {},
    points: 0,
    currencyBalance: 0,
    claimedTaskIds: [],
    claimedMilestoneIds: [],
    shopPurchaseCounts: {},
    updatedAt: nowIso,
  };
}

function sanitizeCountMap(raw: unknown): Record<string, number> {
  if (!isRecord(raw)) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof key === "string" && typeof value === "number" && Number.isFinite(value) && value >= 0) {
      out[key] = Math.floor(value);
    }
  }
  return out;
}

function createItemUid(defId: string): string {
  return `ev_${defId}_${randomUUID().slice(0, 12)}`;
}

/**
 * Giao vật phẩm sự kiện an toàn vào Túi đồ; nếu Túi đầy (40..80 ô), phần dư tự động chuyển
 * vào Hòm Thư để người chơi không bao giờ bị mất vật phẩm!
 */
export async function deliverEventRewardsWithBagFallback(params: {
  save: SaveDataV2;
  req: EventRewardDeliveryRequest;
  sendToMailbox: (mailReq: EventRewardDeliveryRequest) => Promise<{ mailId: string }>;
}): Promise<EventRewardDeliverySummary> {
  const { save, req, sendToMailbox } = params;
  const backpackTier = Math.max(0, Math.min(4, Math.floor(save.backpackTier ?? 0)));
  const bagCapacity = Math.max(
    40,
    Math.min(80, Math.floor(save.bagCapacity ?? 40 + backpackTier * 10))
  );

  // Stage mutations on clones so save remains completely untouched if validation or sendToMailbox throws.
  const stagedBag: ItemInstance[] = save.bag.map((slot) => ({ ...slot }));
  const goldDelivered = Math.max(0, Math.floor(req.gold));
  const stagedGold =
    goldDelivered > 0
      ? Math.min(1_000_000_000, Math.max(0, Math.floor(save.player.gold)) + goldDelivered)
      : save.player.gold;

  const bagAddedItems: EventRewardAttachmentItem[] = [];
  const overflowItems: EventRewardAttachmentItem[] = [];

  for (const attachment of req.items) {
    const def = getEventOrBaseItem(attachment.defId);
    if (!def) {
      throw new EventServiceError(400, `Vật phẩm "${attachment.defId}" không tồn tại.`, "unknown_item");
    }
    const qty = Math.max(1, Math.floor(attachment.qty));
    const enhanceLevel =
      def.category === "equipment"
        ? Math.max(0, Math.min(10, Math.floor(attachment.enhanceLevel ?? 0)))
        : 0;

    if (def.category !== "equipment") {
      let remaining = qty;
      let addedToBag = 0;

      for (const slot of stagedBag) {
        if (remaining <= 0) break;
        if (slot.defId !== def.id || slot.qty >= 9999) continue;
        const canMerge = Math.min(remaining, 9999 - slot.qty);
        slot.qty += canMerge;
        remaining -= canMerge;
        addedToBag += canMerge;
      }

      while (remaining > 0 && stagedBag.length < bagCapacity) {
        const stackQty = Math.min(9999, remaining);
        const newSlot: ItemInstance = {
          uid: createItemUid(def.id),
          defId: def.id,
          qty: stackQty,
          enhanceLevel: 0,
        };
        stagedBag.push(newSlot);
        remaining -= stackQty;
        addedToBag += stackQty;
      }

      if (addedToBag > 0) {
        bagAddedItems.push({ defId: def.id, qty: addedToBag });
      }
      if (remaining > 0) {
        overflowItems.push({ defId: def.id, qty: remaining });
      }
    } else {
      let addedCount = 0;
      let overflowCount = 0;
      for (let i = 0; i < qty; i++) {
        if (stagedBag.length < bagCapacity) {
          stagedBag.push({
            uid: createItemUid(def.id),
            defId: def.id,
            qty: 1,
            enhanceLevel,
          });
          addedCount += 1;
        } else {
          overflowCount += 1;
        }
      }
      if (addedCount > 0) {
        bagAddedItems.push({ defId: def.id, qty: addedCount, enhanceLevel });
      }
      if (overflowCount > 0) {
        overflowItems.push({ defId: def.id, qty: overflowCount, enhanceLevel });
      }
    }
  }

  let mailId: string | undefined;
  if (overflowItems.length > 0) {
    const mailResult = await sendToMailbox({
      ...req,
      gold: 0,
      items: overflowItems,
    });
    mailId = mailResult.mailId;
  }

  // Commit staged mutations only after mailbox delivery succeeds.
  save.bagCapacity = bagCapacity;
  save.player.gold = stagedGold;
  save.bag.splice(0, save.bag.length, ...stagedBag);

  const deliveredVia: EventRewardDeliverySummary["deliveredVia"] =
    overflowItems.length === 0
      ? "bag"
      : bagAddedItems.length === 0 && goldDelivered === 0
        ? "mailbox"
        : "hybrid";

  return {
    deliveredVia,
    ...(mailId ? { mailId } : {}),
    bagAddedItems,
    mailboxItems: overflowItems,
    goldDelivered,
  };
}

interface StoredIdempotencyRecord {
  operation: string;
  requestHash: string;
  response: unknown;
}

export class MemoryEventStore implements EventStore {
  private readonly events = new Map<string, AdminEventRecord>();
  private readonly progress = new Map<string, PlayerEventProgressState>();
  private readonly idempotency = new Map<string, StoredIdempotencyRecord>();
  private readonly logs: EventAuditLogEntry[] = [];
  private readonly mutex = new KeyedAsyncMutex();

  constructor(initialEvents: readonly GameEventDefinition[] = [SAMPLE_FESTIVAL_EVENT], nowMs = Date.now()) {
    const iso = new Date(nowMs).toISOString();
    for (const def of initialEvents) {
      const validated = validateEventDefinitionJson(def);
      if (!validated.ok) {
        throw new EventServiceError(400, validated.errors.join(" "), "invalid_event_seed");
      }
      this.events.set(validated.value.id, {
        definition: cloneJson(validated.value),
        shopStockCounts: {},
        createdAt: iso,
        updatedAt: iso,
      });
    }
  }

  private progressKey(eventId: string, userId: string): string {
    return `${eventId}::${userId}`;
  }

  private idemKey(userId: string, idempotencyKey: string): string {
    return `${userId}::${idempotencyKey}`;
  }

  async listActiveEvents(nowMs: number): Promise<AdminEventRecord[]> {
    const out: AdminEventRecord[] = [];
    for (const rec of this.events.values()) {
      const def = rec.definition;
      if (!def.enabled) continue;
      const starts = Date.parse(def.startsAt);
      const ends = Date.parse(def.endsAt);
      if (nowMs >= starts && nowMs <= ends) {
        out.push(cloneJson(rec));
      }
    }
    out.sort((a, b) => Date.parse(a.definition.startsAt) - Date.parse(b.definition.startsAt));
    return out;
  }

  async listAllEventsAdmin(): Promise<AdminEventRecord[]> {
    return Array.from(this.events.values())
      .map((rec) => cloneJson(rec))
      .sort((a, b) => Date.parse(b.definition.startsAt) - Date.parse(a.definition.startsAt));
  }

  async getEventRecord(eventId: string): Promise<AdminEventRecord | null> {
    const rec = this.events.get(eventId);
    return rec ? cloneJson(rec) : null;
  }

  async upsertEvent(def: GameEventDefinition, nowMs: number): Promise<AdminEventRecord> {
    return this.mutex.run(`event:${def.id}`, async () => {
      const iso = new Date(nowMs).toISOString();
      const existing = this.events.get(def.id);
      const next: AdminEventRecord = {
        definition: cloneJson(def),
        shopStockCounts: existing ? { ...existing.shopStockCounts } : {},
        createdAt: existing ? existing.createdAt : iso,
        updatedAt: iso,
      };
      this.events.set(def.id, next);
      this.logs.unshift({
        id: randomUUID(),
        eventId: def.id,
        userId: null,
        logKind: "admin_upsert",
        refId: def.id,
        delta: 0,
        meta: { enabled: def.enabled, startsAt: def.startsAt, endsAt: def.endsAt },
        createdAt: iso,
      });
      return cloneJson(next);
    });
  }

  async toggleEvent(eventId: string, enabled: boolean, nowMs: number): Promise<AdminEventRecord> {
    return this.mutex.run(`event:${eventId}`, async () => {
      const existing = this.events.get(eventId);
      if (!existing) {
        throw new EventServiceError(404, "Không tìm thấy sự kiện.", "event_not_found");
      }
      const iso = new Date(nowMs).toISOString();
      existing.definition.enabled = enabled;
      existing.updatedAt = iso;
      this.logs.unshift({
        id: randomUUID(),
        eventId,
        userId: null,
        logKind: "admin_toggle",
        refId: eventId,
        delta: enabled ? 1 : 0,
        meta: { enabled },
        createdAt: iso,
      });
      return cloneJson(existing);
    });
  }

  async getPlayerProgress(eventId: string, userId: string): Promise<PlayerEventProgressState> {
    const existing = this.progress.get(this.progressKey(eventId, userId));
    return existing ? cloneJson(existing) : emptyProgress(eventId, userId, new Date(0).toISOString());
  }

  async recordRealAction(params: {
    userId: string;
    actionKind: EventActionKind;
    appliedCount: number;
    requestedCount: number;
    sanityCapped: boolean;
    sourceMeta: EventActionSourceMeta;
    nowMs: number;
  }): Promise<RecordEventActionResult["updatedEvents"]> {
    return this.mutex.run(`user:${params.userId}`, async () => {
      const iso = new Date(params.nowMs).toISOString();
      const updated: RecordEventActionResult["updatedEvents"] = [];
      const activeIds = Array.from(this.events.values())
        .filter((rec) => {
          if (!rec.definition.enabled) return false;
          const starts = Date.parse(rec.definition.startsAt);
          const ends = Date.parse(rec.definition.endsAt);
          return params.nowMs >= starts && params.nowMs <= ends;
        })
        .map((rec) => rec.definition.id)
        .sort();

      for (const eventId of activeIds) {
        const key = this.progressKey(eventId, params.userId);
        const prog = this.progress.get(key) ?? emptyProgress(eventId, params.userId, iso);
        const prev = prog.actionCounts[params.actionKind] ?? 0;
        prog.actionCounts[params.actionKind] = prev + params.appliedCount;
        prog.updatedAt = iso;
        this.progress.set(key, prog);

        this.logs.unshift({
          id: randomUUID(),
          eventId,
          userId: params.userId,
          logKind: "action",
          refId: params.actionKind,
          delta: params.appliedCount,
          meta: {
            ...params.sourceMeta,
            requestedCount: params.requestedCount,
            appliedCount: params.appliedCount,
            sanityCapped: params.sanityCapped,
          },
          createdAt: iso,
        });

        updated.push({
          eventId,
          actionCounts: cloneJson(prog.actionCounts),
          points: prog.points,
          currencyBalance: prog.currencyBalance,
        });
      }

      return updated;
    });
  }

  async claimReward(params: {
    userId: string;
    eventId: string;
    claimKind: "task" | "milestone";
    targetId: string;
    idempotencyKey: string;
    requestHash: string;
    nowMs: number;
    deliver: (grant: {
      gold: number;
      items: EventRewardAttachmentItem[];
      sourceRef: string;
      title: string;
      body: string;
    }) => Promise<EventRewardDeliverySummary>;
  }): Promise<EventClaimResponse> {
    return this.mutex.run(`event:${params.eventId}`, () =>
      this.mutex.run(`user:${params.userId}`, async () => {
        const iKey = this.idemKey(params.userId, params.idempotencyKey);
        const prior = this.idempotency.get(iKey);
        if (prior) {
          if (prior.requestHash !== params.requestHash) {
            throw new EventServiceError(
              409,
              "Idempotency-Key đã được dùng cho yêu cầu khác.",
              "idempotency_key_reused"
            );
          }
          return cloneJson(prior.response as EventClaimResponse);
        }

        const eventRec = this.events.get(params.eventId);
        if (!eventRec) {
          throw new EventServiceError(404, "Không tìm thấy sự kiện.", "event_not_found");
        }
        const def = eventRec.definition;
        if (!def.enabled) {
          throw new EventServiceError(409, "Sự kiện hiện đang tạm tắt.", "event_disabled");
        }
        const starts = Date.parse(def.startsAt);
        const ends = Date.parse(def.endsAt);
        if (params.nowMs < starts) {
          throw new EventServiceError(409, "Sự kiện chưa bắt đầu.", "event_not_started");
        }
        if (params.nowMs > ends) {
          throw new EventServiceError(410, "Sự kiện đã kết thúc.", "event_ended");
        }

        const iso = new Date(params.nowMs).toISOString();
        const pKey = this.progressKey(params.eventId, params.userId);
        const prog = this.progress.get(pKey) ?? emptyProgress(params.eventId, params.userId, iso);
        const snapshot = cloneJson(prog);

        let grantedPoints = 0;
        let grantedCurrency = 0;
        let grantedGold = 0;
        let grantedItems: EventRewardAttachmentItem[] = [];
        let title = "";
        let body = "";

        if (params.claimKind === "task") {
          if (prog.claimedTaskIds.includes(params.targetId)) {
            throw new EventServiceError(409, "Bạn đã nhận thưởng nhiệm vụ này rồi.", "task_already_claimed");
          }
          const task = def.tasks.find((t) => t.id === params.targetId);
          if (!task) {
            throw new EventServiceError(404, "Không tìm thấy nhiệm vụ sự kiện.", "task_not_found");
          }
          const count = prog.actionCounts[task.actionKind] ?? 0;
          if (count < task.targetCount) {
            throw new EventServiceError(
              409,
              `Nhiệm vụ chưa đạt tiến độ (${count}/${task.targetCount}).`,
              "task_not_completed"
            );
          }
          grantedPoints = task.rewardPoints;
          grantedCurrency = task.rewardCurrency;
          grantedGold = task.rewardGold ?? 0;
          grantedItems = cloneJson(task.rewardItems ?? []);
          title = `[Sự Kiện] Thưởng Nhiệm Vụ: ${task.title}`;
          body = `Phần thưởng hoàn thành nhiệm vụ "${task.title}" trong sự kiện ${def.title}.`;

          prog.points += grantedPoints;
          prog.currencyBalance += grantedCurrency;
          prog.claimedTaskIds.push(params.targetId);
        } else {
          if (prog.claimedMilestoneIds.includes(params.targetId)) {
            throw new EventServiceError(
              409,
              "Bạn đã nhận mốc thưởng sự kiện này rồi.",
              "milestone_already_claimed"
            );
          }
          const ms = def.milestones.find((m) => m.id === params.targetId);
          if (!ms) {
            throw new EventServiceError(404, "Không tìm thấy mốc thưởng sự kiện.", "milestone_not_found");
          }
          if (prog.points < ms.pointsRequired) {
            throw new EventServiceError(
              409,
              `Cần ${ms.pointsRequired} điểm sự kiện (hiện có ${prog.points}).`,
              "milestone_points_insufficient"
            );
          }
          grantedCurrency = ms.rewards.currency ?? 0;
          grantedGold = ms.rewards.gold ?? 0;
          grantedItems = cloneJson(ms.rewards.items ?? []);
          title = `[Sự Kiện] Thưởng Mốc: ${ms.title}`;
          body = `Phần thưởng đạt ${ms.pointsRequired} điểm trong sự kiện ${def.title}.`;

          prog.currencyBalance += grantedCurrency;
          prog.claimedMilestoneIds.push(params.targetId);
        }

        prog.updatedAt = iso;
        this.progress.set(pKey, prog);

        let delivery: EventRewardDeliverySummary = {
          deliveredVia: "bag",
          bagAddedItems: [],
          mailboxItems: [],
          goldDelivered: 0,
        };

        if (grantedGold > 0 || grantedItems.length > 0) {
          try {
            delivery = await params.deliver({
              gold: grantedGold,
              items: grantedItems,
              sourceRef: `event:${params.eventId}:${params.claimKind}:${params.targetId}:${params.userId}`,
              title,
              body,
            });
          } catch (err) {
            this.progress.set(pKey, snapshot);
            throw err;
          }
        }

        this.logs.unshift({
          id: randomUUID(),
          eventId: params.eventId,
          userId: params.userId,
          logKind: params.claimKind === "task" ? "claim_task" : "claim_milestone",
          refId: params.targetId,
          delta: grantedCurrency,
          meta: { grantedPoints, grantedGold, grantedItems },
          createdAt: iso,
        });

        const response: EventClaimResponse = {
          eventId: params.eventId,
          claimKind: params.claimKind,
          targetId: params.targetId,
          grantedPoints,
          grantedCurrency,
          grantedGold,
          grantedItems,
          delivery,
          progress: cloneJson(prog),
        };
        this.idempotency.set(iKey, {
          operation: `claim_${params.claimKind}`,
          requestHash: params.requestHash,
          response: cloneJson(response),
        });
        return response;
      })
    );
  }

  async buyShopOffer(params: {
    userId: string;
    eventId: string;
    offerId: string;
    quantity: number;
    playerLevel: number;
    idempotencyKey: string;
    requestHash: string;
    nowMs: number;
    deliver: (grant: {
      itemId: string;
      qty: number;
      sourceRef: string;
      title: string;
      body: string;
    }) => Promise<EventRewardDeliverySummary>;
  }): Promise<EventShopBuyResponse> {
    return this.mutex.run(`event:${params.eventId}`, () =>
      this.mutex.run(`user:${params.userId}`, async () => {
        const iKey = this.idemKey(params.userId, params.idempotencyKey);
        const prior = this.idempotency.get(iKey);
        if (prior) {
          if (prior.requestHash !== params.requestHash) {
            throw new EventServiceError(
              409,
              "Idempotency-Key đã được dùng cho giao dịch cửa hàng khác.",
              "idempotency_key_reused"
            );
          }
          return cloneJson(prior.response as EventShopBuyResponse);
        }

        const eventRec = this.events.get(params.eventId);
        if (!eventRec) {
          throw new EventServiceError(404, "Không tìm thấy sự kiện.", "event_not_found");
        }
        const def = eventRec.definition;
        if (!def.enabled) {
          throw new EventServiceError(409, "Sự kiện hiện đang tạm tắt.", "event_disabled");
        }
        const starts = Date.parse(def.startsAt);
        const ends = Date.parse(def.endsAt);
        if (params.nowMs < starts) {
          throw new EventServiceError(409, "Sự kiện chưa bắt đầu.", "event_not_started");
        }
        if (params.nowMs > ends) {
          throw new EventServiceError(410, "Sự kiện đã kết thúc.", "event_ended");
        }

        const offer = def.shopItems.find((s) => s.offerId === params.offerId);
        if (!offer) {
          throw new EventServiceError(404, "Mặt hàng sự kiện không tồn tại.", "offer_not_found");
        }
        const minLevel = offer.minLevel ?? 1;
        if (params.playerLevel < minLevel) {
          throw new EventServiceError(
            403,
            `Cần nhân vật đạt cấp ${minLevel} để đổi vật phẩm này.`,
            "offer_min_level"
          );
        }

        const iso = new Date(params.nowMs).toISOString();
        const pKey = this.progressKey(params.eventId, params.userId);
        const prog = this.progress.get(pKey) ?? emptyProgress(params.eventId, params.userId, iso);
        const progSnapshot = cloneJson(prog);
        const stockSnapshot = { ...eventRec.shopStockCounts };

        const userBought = prog.shopPurchaseCounts[params.offerId] ?? 0;
        if (userBought + params.quantity > offer.purchaseLimitPerUser) {
          throw new EventServiceError(
            409,
            `Đã đạt giới hạn mua (${userBought}/${offer.purchaseLimitPerUser}) cho mặt hàng này.`,
            "offer_user_limit_reached"
          );
        }

        if (offer.globalStockLimit !== undefined) {
          const globalBought = eventRec.shopStockCounts[params.offerId] ?? 0;
          if (globalBought + params.quantity > offer.globalStockLimit) {
            throw new EventServiceError(
              409,
              "Mặt hàng trong Cửa Hàng Sự Kiện đã hết tồn kho.",
              "offer_out_of_stock"
            );
          }
        }

        const totalCost = offer.cost * params.quantity;
        if (prog.currencyBalance < totalCost) {
          throw new EventServiceError(
            400,
            `Không đủ ${def.currencyName} (cần ${totalCost}, hiện có ${prog.currencyBalance}).`,
            "insufficient_event_currency"
          );
        }

        prog.currencyBalance -= totalCost;
        prog.shopPurchaseCounts[params.offerId] = userBought + params.quantity;
        prog.updatedAt = iso;
        this.progress.set(pKey, prog);

        if (offer.globalStockLimit !== undefined) {
          eventRec.shopStockCounts[params.offerId] =
            (eventRec.shopStockCounts[params.offerId] ?? 0) + params.quantity;
          eventRec.updatedAt = iso;
        }

        const grantedQty = offer.qty * params.quantity;
        const itemDef = getEventOrBaseItem(offer.itemId);
        const itemLabel = itemDef?.name ?? offer.itemId;

        let delivery: EventRewardDeliverySummary;
        try {
          delivery = await params.deliver({
            itemId: offer.itemId,
            qty: grantedQty,
            sourceRef: `event:${params.eventId}:shop:${params.offerId}:${params.idempotencyKey}`,
            title: `[Cửa Hàng Sự Kiện] Đổi ${itemLabel}`,
            body: `Vật phẩm đổi từ sự kiện ${def.title} (${grantedQty}× ${itemLabel}).`,
          });
        } catch (err) {
          this.progress.set(pKey, progSnapshot);
          eventRec.shopStockCounts = stockSnapshot;
          throw err;
        }

        this.logs.unshift({
          id: randomUUID(),
          eventId: params.eventId,
          userId: params.userId,
          logKind: "buy_shop",
          refId: params.offerId,
          delta: -totalCost,
          meta: { itemId: offer.itemId, quantityBought: params.quantity, grantedQty },
          createdAt: iso,
        });

        const response: EventShopBuyResponse = {
          eventId: params.eventId,
          offerId: params.offerId,
          itemId: offer.itemId,
          quantityBought: params.quantity,
          grantedQty,
          costPaid: totalCost,
          delivery,
          progress: cloneJson(prog),
          shopStockCounts: { ...eventRec.shopStockCounts },
        };
        this.idempotency.set(iKey, {
          operation: "buy_shop",
          requestHash: params.requestHash,
          response: cloneJson(response),
        });
        return response;
      })
    );
  }

  async listLogsAdmin(eventId?: string, limit = 100): Promise<EventAuditLogEntry[]> {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    const filtered = eventId ? this.logs.filter((l) => l.eventId === eventId) : this.logs;
    return cloneJson(filtered.slice(0, safeLimit));
  }

  /** Helper cho unit test hoặc admin seed điểm/tiền tệ sự kiện trong môi trường nhớ */
  grantTestProgress(
    eventId: string,
    userId: string,
    patch: { currencyBalance?: number; points?: number; actionCounts?: Partial<Record<EventActionKind, number>> }
  ): PlayerEventProgressState {
    const iso = new Date().toISOString();
    const key = this.progressKey(eventId, userId);
    const prog = this.progress.get(key) ?? emptyProgress(eventId, userId, iso);
    if (patch.currencyBalance !== undefined) prog.currencyBalance = Math.max(0, Math.floor(patch.currencyBalance));
    if (patch.points !== undefined) prog.points = Math.max(0, Math.floor(patch.points));
    if (patch.actionCounts) {
      prog.actionCounts = { ...prog.actionCounts, ...patch.actionCounts };
    }
    prog.updatedAt = iso;
    this.progress.set(key, prog);
    return cloneJson(prog);
  }
}

function mapSupabaseRpcError(error: { message: string }): EventServiceError {
  const msg = error.message || "";
  if (msg.includes("idempotency_key_reused")) {
    return new EventServiceError(409, "Idempotency-Key đã được dùng cho yêu cầu khác.", "idempotency_key_reused", { cause: error });
  }
  if (msg.includes("event_not_found")) {
    return new EventServiceError(404, "Không tìm thấy sự kiện.", "event_not_found", { cause: error });
  }
  if (msg.includes("event_disabled")) {
    return new EventServiceError(409, "Sự kiện hiện đang tạm tắt.", "event_disabled", { cause: error });
  }
  if (msg.includes("event_outside_window")) {
    return new EventServiceError(410, "Sự kiện hiện không trong thời gian diễn ra.", "event_outside_window", { cause: error });
  }
  if (msg.includes("task_already_claimed")) {
    return new EventServiceError(409, "Bạn đã nhận thưởng nhiệm vụ này rồi.", "task_already_claimed", { cause: error });
  }
  if (msg.includes("task_not_found")) {
    return new EventServiceError(404, "Không tìm thấy nhiệm vụ sự kiện.", "task_not_found", { cause: error });
  }
  if (msg.includes("task_not_completed")) {
    return new EventServiceError(409, "Nhiệm vụ chưa hoàn thành đủ tiến độ.", "task_not_completed", { cause: error });
  }
  if (msg.includes("milestone_already_claimed")) {
    return new EventServiceError(409, "Bạn đã nhận mốc thưởng sự kiện này rồi.", "milestone_already_claimed", { cause: error });
  }
  if (msg.includes("milestone_not_found")) {
    return new EventServiceError(404, "Không tìm thấy mốc thưởng sự kiện.", "milestone_not_found", { cause: error });
  }
  if (msg.includes("milestone_points_insufficient")) {
    return new EventServiceError(409, "Chưa đủ điểm sự kiện để nhận mốc này.", "milestone_points_insufficient", { cause: error });
  }
  if (msg.includes("offer_not_found")) {
    return new EventServiceError(404, "Mặt hàng sự kiện không tồn tại.", "offer_not_found", { cause: error });
  }
  if (msg.includes("offer_min_level")) {
    return new EventServiceError(403, "Cấp nhân vật chưa đủ để mua vật phẩm này.", "offer_min_level", { cause: error });
  }
  if (msg.includes("offer_user_limit_reached")) {
    return new EventServiceError(409, "Đã đạt giới hạn mua cho vật phẩm này.", "offer_user_limit_reached", { cause: error });
  }
  if (msg.includes("offer_out_of_stock")) {
    return new EventServiceError(409, "Mặt hàng sự kiện đã hết tồn kho.", "offer_out_of_stock", { cause: error });
  }
  if (msg.includes("insufficient_event_currency")) {
    return new EventServiceError(400, "Không đủ tiền tệ sự kiện để đổi vật phẩm.", "insufficient_event_currency", { cause: error });
  }
  if (msg.includes("profile_not_found")) {
    return new EventServiceError(404, "Không tìm thấy hồ sơ người chơi.", "profile_not_found", { cause: error });
  }
  return new EventServiceError(503, "Không thể xử lý sự kiện trên cơ sở dữ liệu.", "supabase_error", { cause: error });
}

function rowToAdminRecord(row: Record<string, unknown>): AdminEventRecord {
  const validated = validateEventDefinitionJson(row.definition_json);
  if (!validated.ok) {
    throw new EventServiceError(502, `Dữ liệu sự kiện từ CSDL không hợp lệ: ${validated.errors.join(" ")}`, "corrupt_event_row");
  }
  const def = validated.value;
  if (typeof row.enabled === "boolean") {
    def.enabled = row.enabled;
  }
  return {
    definition: def,
    shopStockCounts: sanitizeCountMap(row.shop_stock_counts),
    createdAt: typeof row.created_at === "string" ? row.created_at : new Date(0).toISOString(),
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : new Date(0).toISOString(),
  };
}

function rowToProgress(eventId: string, userId: string, row: Record<string, unknown> | null): PlayerEventProgressState {
  if (!row) return emptyProgress(eventId, userId, new Date(0).toISOString());
  return {
    eventId,
    userId,
    actionCounts: sanitizeCountMap(row.action_counts ?? row.actionCounts) as Partial<Record<EventActionKind, number>>,
    points: typeof row.points === "number" && Number.isFinite(row.points) ? Math.max(0, Math.floor(row.points)) : 0,
    currencyBalance:
      typeof row.currency_balance === "number" && Number.isFinite(row.currency_balance)
        ? Math.max(0, Math.floor(row.currency_balance))
        : typeof row.currencyBalance === "number" && Number.isFinite(row.currencyBalance)
          ? Math.max(0, Math.floor(row.currencyBalance))
          : 0,
    claimedTaskIds: Array.isArray(row.claimed_task_ids)
      ? row.claimed_task_ids.filter((x): x is string => typeof x === "string")
      : Array.isArray(row.claimedTaskIds)
        ? row.claimedTaskIds.filter((x): x is string => typeof x === "string")
        : [],
    claimedMilestoneIds: Array.isArray(row.claimed_milestone_ids)
      ? row.claimed_milestone_ids.filter((x): x is string => typeof x === "string")
      : Array.isArray(row.claimedMilestoneIds)
        ? row.claimedMilestoneIds.filter((x): x is string => typeof x === "string")
        : [],
    shopPurchaseCounts: sanitizeCountMap(row.shop_purchase_counts ?? row.shopPurchaseCounts),
    updatedAt:
      typeof row.updated_at === "string"
        ? row.updated_at
        : typeof row.updatedAt === "string"
          ? row.updatedAt
          : new Date(0).toISOString(),
  };
}

function parseStoredDelivery(raw: unknown): EventRewardDeliverySummary | null {
  if (!isRecord(raw)) return null;
  const via = raw.deliveredVia;
  if (via !== "bag" && via !== "mailbox" && via !== "hybrid") return null;
  const sanitizeItems = (arr: unknown): EventRewardAttachmentItem[] => {
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(isRecord)
      .flatMap((it) => {
        if (typeof it.defId !== "string" || typeof it.qty !== "number") return [];
        const entry: EventRewardAttachmentItem = {
          defId: it.defId,
          qty: Math.max(1, Math.floor(it.qty)),
        };
        if (typeof it.enhanceLevel === "number" && Number.isFinite(it.enhanceLevel)) {
          entry.enhanceLevel = Math.max(0, Math.min(10, Math.floor(it.enhanceLevel)));
        }
        return [entry];
      });
  };
  return {
    deliveredVia: via,
    ...(typeof raw.mailId === "string" && raw.mailId ? { mailId: raw.mailId } : {}),
    bagAddedItems: sanitizeItems(raw.bagAddedItems),
    mailboxItems: sanitizeItems(raw.mailboxItems),
    goldDelivered:
      typeof raw.goldDelivered === "number" && Number.isFinite(raw.goldDelivered)
        ? Math.max(0, Math.floor(raw.goldDelivered))
        : 0,
  };
}

export class SupabaseEventStore implements EventStore {
  constructor(private readonly client: SupabaseClient) {}

  static fromEnvironment(): SupabaseEventStore | null {
    const url = process.env.SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url && !serviceKey) return null;
    if (!url || !serviceKey) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must both be configured.");
    }
    return new SupabaseEventStore(
      createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    );
  }

  async listActiveEvents(nowMs: number): Promise<AdminEventRecord[]> {
    const isoNow = new Date(nowMs).toISOString();
    const { data, error } = await this.client
      .from("live_events")
      .select("*")
      .eq("enabled", true)
      .lte("starts_at", isoNow)
      .gte("ends_at", isoNow)
      .order("starts_at", { ascending: true });
    if (error) {
      throw new EventServiceError(503, "Không thể tải danh sách sự kiện đang diễn ra.", "supabase_error", { cause: error });
    }
    return (data ?? []).map((row) => rowToAdminRecord(row as Record<string, unknown>));
  }

  async listAllEventsAdmin(): Promise<AdminEventRecord[]> {
    const { data, error } = await this.client
      .from("live_events")
      .select("*")
      .order("starts_at", { ascending: false });
    if (error) {
      throw new EventServiceError(503, "Không thể tải danh sách sự kiện quản trị.", "supabase_error", { cause: error });
    }
    return (data ?? []).map((row) => rowToAdminRecord(row as Record<string, unknown>));
  }

  async getEventRecord(eventId: string): Promise<AdminEventRecord | null> {
    const { data, error } = await this.client
      .from("live_events")
      .select("*")
      .eq("id", eventId)
      .maybeSingle();
    if (error) {
      throw new EventServiceError(503, "Không thể tải thông tin sự kiện.", "supabase_error", { cause: error });
    }
    return data ? rowToAdminRecord(data as Record<string, unknown>) : null;
  }

  async upsertEvent(def: GameEventDefinition, nowMs: number): Promise<AdminEventRecord> {
    const isoNow = new Date(nowMs).toISOString();
    const { data, error } = await this.client
      .from("live_events")
      .upsert(
        {
          id: def.id,
          title: def.title,
          subtitle: def.subtitle,
          banner_color: def.bannerColor,
          currency_id: def.currencyId,
          currency_name: def.currencyName,
          starts_at: def.startsAt,
          ends_at: def.endsAt,
          enabled: def.enabled,
          definition_json: def,
          updated_at: isoNow,
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();
    if (error || !data) {
      throw new EventServiceError(503, "Không thể lưu sự kiện vào cơ sở dữ liệu.", "supabase_error", {
        cause: error ?? undefined,
      });
    }
    await this.client.from("event_logs").insert({
      event_id: def.id,
      user_id: null,
      log_kind: "admin_upsert",
      ref_id: def.id,
      delta: 0,
      meta: { enabled: def.enabled, startsAt: def.startsAt, endsAt: def.endsAt },
    });
    return rowToAdminRecord(data as Record<string, unknown>);
  }

  async toggleEvent(eventId: string, enabled: boolean, nowMs: number): Promise<AdminEventRecord> {
    const { data: existing, error: fetchErr } = await this.client
      .from("live_events")
      .select("*")
      .eq("id", eventId)
      .maybeSingle();
    if (fetchErr) {
      throw new EventServiceError(503, "Không thể kiểm tra sự kiện.", "supabase_error", { cause: fetchErr });
    }
    if (!existing) {
      throw new EventServiceError(404, "Không tìm thấy sự kiện.", "event_not_found");
    }
    const existingRecord = rowToAdminRecord(existing as Record<string, unknown>);
    existingRecord.definition.enabled = enabled;

    const { data: updated, error: updateErr } = await this.client
      .from("live_events")
      .update({
        enabled,
        definition_json: existingRecord.definition,
        updated_at: new Date(nowMs).toISOString(),
      })
      .eq("id", eventId)
      .select("*")
      .single();
    if (updateErr || !updated) {
      throw new EventServiceError(503, "Không thể cập nhật trạng thái sự kiện.", "supabase_error", {
        cause: updateErr ?? undefined,
      });
    }
    await this.client.from("event_logs").insert({
      event_id: eventId,
      user_id: null,
      log_kind: "admin_toggle",
      ref_id: eventId,
      delta: enabled ? 1 : 0,
      meta: { enabled },
    });
    return rowToAdminRecord(updated as Record<string, unknown>);
  }

  async getPlayerProgress(eventId: string, userId: string): Promise<PlayerEventProgressState> {
    const { data, error } = await this.client
      .from("player_event_progress")
      .select("*")
      .eq("event_id", eventId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) {
      throw new EventServiceError(503, "Không thể tải tiến độ sự kiện người chơi.", "supabase_error", { cause: error });
    }
    return rowToProgress(eventId, userId, (data as Record<string, unknown> | null) ?? null);
  }

  async recordRealAction(params: {
    userId: string;
    actionKind: EventActionKind;
    appliedCount: number;
    requestedCount: number;
    sanityCapped: boolean;
    sourceMeta: EventActionSourceMeta;
    nowMs: number;
  }): Promise<RecordEventActionResult["updatedEvents"]> {
    const { data, error } = await this.client.rpc("record_event_action_atomic", {
      p_user_id: params.userId,
      p_action_kind: params.actionKind,
      p_count: params.appliedCount,
      p_source_meta: {
        ...params.sourceMeta,
        requestedCount: params.requestedCount,
        sanityCapped: params.sanityCapped,
      },
    });
    if (error) {
      throw mapSupabaseRpcError(error);
    }
    if (!Array.isArray(data)) return [];
    return data
      .filter(isRecord)
      .map((entry) => ({
        eventId: String(entry.eventId ?? ""),
        actionCounts: sanitizeCountMap(entry.actionCounts) as Partial<Record<EventActionKind, number>>,
        points: typeof entry.points === "number" ? Math.max(0, Math.floor(entry.points)) : 0,
        currencyBalance:
          typeof entry.currencyBalance === "number" ? Math.max(0, Math.floor(entry.currencyBalance)) : 0,
      }));
  }

  async claimReward(params: {
    userId: string;
    eventId: string;
    claimKind: "task" | "milestone";
    targetId: string;
    idempotencyKey: string;
    requestHash: string;
    nowMs: number;
    deliver: (grant: {
      gold: number;
      items: EventRewardAttachmentItem[];
      sourceRef: string;
      title: string;
      body: string;
    }) => Promise<EventRewardDeliverySummary>;
  }): Promise<EventClaimResponse> {
    const { data, error } = await this.client.rpc("claim_event_reward_atomic", {
      p_user_id: params.userId,
      p_event_id: params.eventId,
      p_claim_kind: params.claimKind,
      p_target_id: params.targetId,
      p_idempotency_key: params.idempotencyKey,
      p_request_hash: params.requestHash,
    });
    if (error || !isRecord(data)) {
      throw mapSupabaseRpcError(error ?? { message: "claim_event_reward_atomic failed" });
    }

    const replayed = data.replayed === true;
    const deliveryRecorded = data.deliveryRecorded === true;
    const grantedGold =
      typeof data.grantedGold === "number" ? Math.max(0, Math.floor(data.grantedGold)) : 0;
    const grantedItems = Array.isArray(data.grantedItems)
      ? (data.grantedItems as EventRewardAttachmentItem[])
      : [];

    let delivery: EventRewardDeliverySummary;
    const storedDelivery = replayed ? parseStoredDelivery(data.delivery) : null;
    if (replayed && storedDelivery) {
      delivery = storedDelivery;
    } else if (replayed && deliveryRecorded) {
      delivery = {
        deliveredVia: "bag",
        bagAddedItems: [],
        mailboxItems: [],
        goldDelivered: 0,
      };
    } else if (grantedGold > 0 || grantedItems.length > 0) {
      try {
        delivery = await params.deliver({
          gold: grantedGold,
          items: grantedItems,
          sourceRef: `event:${params.eventId}:${params.claimKind}:${params.targetId}:${params.userId}`,
          title: `[Sự Kiện] Phần thưởng ${params.claimKind === "task" ? "Nhiệm Vụ" : "Mốc"}`,
          body: `Phần thưởng từ sự kiện ${params.eventId} (${params.targetId}).`,
        });
      } catch (deliverErr) {
        try {
          await this.client.rpc("rollback_event_claim_atomic", {
            p_user_id: params.userId,
            p_event_id: params.eventId,
            p_claim_kind: params.claimKind,
            p_target_id: params.targetId,
            p_idempotency_key: params.idempotencyKey,
          });
        } catch {
          // Preserve the delivery failure so caller sees the root error
        }
        throw deliverErr;
      }
      await this.finalizeDelivery(params.userId, params.idempotencyKey, delivery);
    } else {
      delivery = {
        deliveredVia: "bag",
        bagAddedItems: [],
        mailboxItems: [],
        goldDelivered: 0,
      };
      await this.finalizeDelivery(params.userId, params.idempotencyKey, delivery);
    }

    return {
      eventId: String(data.eventId ?? params.eventId),
      claimKind: params.claimKind,
      targetId: params.targetId,
      grantedPoints: typeof data.grantedPoints === "number" ? Math.max(0, Math.floor(data.grantedPoints)) : 0,
      grantedCurrency:
        typeof data.grantedCurrency === "number" ? Math.max(0, Math.floor(data.grantedCurrency)) : 0,
      grantedGold,
      grantedItems,
      delivery,
      progress: rowToProgress(
        params.eventId,
        params.userId,
        isRecord(data.progress) ? data.progress : null
      ),
    };
  }

  async buyShopOffer(params: {
    userId: string;
    eventId: string;
    offerId: string;
    quantity: number;
    playerLevel: number;
    idempotencyKey: string;
    requestHash: string;
    nowMs: number;
    deliver: (grant: {
      itemId: string;
      qty: number;
      sourceRef: string;
      title: string;
      body: string;
    }) => Promise<EventRewardDeliverySummary>;
  }): Promise<EventShopBuyResponse> {
    const { data, error } = await this.client.rpc("buy_event_shop_atomic", {
      p_user_id: params.userId,
      p_event_id: params.eventId,
      p_offer_id: params.offerId,
      p_quantity: params.quantity,
      p_player_level: params.playerLevel,
      p_idempotency_key: params.idempotencyKey,
      p_request_hash: params.requestHash,
    });
    if (error || !isRecord(data)) {
      throw mapSupabaseRpcError(error ?? { message: "buy_event_shop_atomic failed" });
    }

    const replayed = data.replayed === true;
    const deliveryRecorded = data.deliveryRecorded === true;
    const itemId = String(data.itemId ?? "");
    const grantedQty =
      typeof data.grantedQty === "number" ? Math.max(1, Math.floor(data.grantedQty)) : params.quantity;

    let delivery: EventRewardDeliverySummary;
    const storedDelivery = replayed ? parseStoredDelivery(data.delivery) : null;
    if (replayed && storedDelivery) {
      delivery = storedDelivery;
    } else if (replayed && deliveryRecorded) {
      delivery = {
        deliveredVia: "bag",
        bagAddedItems: [],
        mailboxItems: [],
        goldDelivered: 0,
      };
    } else {
      try {
        delivery = await params.deliver({
          itemId,
          qty: grantedQty,
          sourceRef: `event:${params.eventId}:shop:${params.offerId}:${params.idempotencyKey}`,
          title: `[Cửa Hàng Sự Kiện] ${getEventOrBaseItem(itemId)?.name ?? itemId}`,
          body: `Vật phẩm đổi từ cửa hàng sự kiện ${params.eventId}.`,
        });
      } catch (deliverErr) {
        try {
          await this.client.rpc("rollback_event_shop_buy_atomic", {
            p_user_id: params.userId,
            p_event_id: params.eventId,
            p_offer_id: params.offerId,
            p_idempotency_key: params.idempotencyKey,
          });
        } catch {
          // Preserve the delivery failure so caller sees the root error
        }
        throw deliverErr;
      }
      await this.finalizeDelivery(params.userId, params.idempotencyKey, delivery);
    }

    return {
      eventId: String(data.eventId ?? params.eventId),
      offerId: params.offerId,
      itemId,
      quantityBought: params.quantity,
      grantedQty,
      costPaid: typeof data.costPaid === "number" ? Math.max(0, Math.floor(data.costPaid)) : 0,
      delivery,
      progress: rowToProgress(
        params.eventId,
        params.userId,
        isRecord(data.progress) ? data.progress : null
      ),
      shopStockCounts: sanitizeCountMap(data.shopStockCounts),
    };
  }

  private async finalizeDelivery(
    userId: string,
    idempotencyKey: string,
    delivery: EventRewardDeliverySummary
  ): Promise<void> {
    try {
      await this.client.rpc("finalize_event_delivery_atomic", {
        p_user_id: userId,
        p_idempotency_key: idempotencyKey,
        p_delivery: delivery,
      });
    } catch {
      // Delivery already completed; do not roll back delivered rewards on metadata update failure
    }
  }

  async listLogsAdmin(eventId?: string, limit = 100): Promise<EventAuditLogEntry[]> {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    let query = this.client
      .from("event_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(safeLimit);
    if (eventId) {
      query = query.eq("event_id", eventId);
    }
    const { data, error } = await query;
    if (error) {
      throw new EventServiceError(503, "Không thể tải nhật ký sự kiện.", "supabase_error", { cause: error });
    }
    return (data ?? []).map((row) => ({
      id: String(row.id),
      eventId: String(row.event_id),
      userId: typeof row.user_id === "string" ? row.user_id : null,
      logKind: row.log_kind as EventAuditLogEntry["logKind"],
      refId: String(row.ref_id ?? ""),
      delta: typeof row.delta === "number" ? Math.floor(row.delta) : 0,
      meta: isRecord(row.meta) ? row.meta : {},
      createdAt: typeof row.created_at === "string" ? row.created_at : new Date(0).toISOString(),
    }));
  }
}

export class EventService {
  readonly store: EventStore;
  private readonly nowProvider: () => number;
  private readonly deliverRewards: EventRewardDeliverer;
  private readonly getPlayerLevel?: (userId: string) => Promise<number>;
  private readonly fallbackMailbox = new Map<string, (EventRewardDeliveryRequest & { mailId: string; createdAt: string })[]>();

  constructor(options: EventServiceOptions = {}) {
    this.store = options.store ?? new MemoryEventStore();
    this.nowProvider = options.nowProvider ?? (() => Date.now());
    this.getPlayerLevel = options.getPlayerLevel;
    this.deliverRewards =
      options.deliverRewards ??
      (async (req) => {
        const list = this.fallbackMailbox.get(req.userId) ?? [];
        const existing = list.find((m) => m.sourceRef === req.sourceRef);
        if (existing) {
          return {
            deliveredVia: "mailbox",
            mailId: existing.mailId,
            bagAddedItems: [],
            mailboxItems: cloneJson(existing.items),
            goldDelivered: existing.gold,
          };
        }
        const mailId = randomUUID();
        list.push({
          ...cloneJson(req),
          mailId,
          createdAt: new Date(this.nowProvider()).toISOString(),
        });
        this.fallbackMailbox.set(req.userId, list);
        return {
          deliveredVia: "mailbox",
          mailId,
          bagAddedItems: [],
          mailboxItems: cloneJson(req.items),
          goldDelivered: req.gold,
        };
      });
  }

  static fromEnvironment(options: Omit<EventServiceOptions, "store"> = {}): EventService {
    const supabaseStore = SupabaseEventStore.fromEnvironment();
    return new EventService({
      ...options,
      store: supabaseStore ?? new MemoryEventStore(),
    });
  }

  getFallbackMailboxForUser(userId: string) {
    return cloneJson(this.fallbackMailbox.get(userId) ?? []);
  }

  /**
   * CHỈ gọi từ các hook gameplay phía máy chủ (combat/kill, boss defeat, mining, reaction, co-op clear).
   * Tuyệt đối không mở API cho client tự tăng tiến độ!
   */
  async recordRealAction(
    userId: string,
    actionKind: EventActionKind,
    count = 1,
    sourceMeta: EventActionSourceMeta = {}
  ): Promise<RecordEventActionResult> {
    if (typeof userId !== "string" || !userId.trim()) {
      throw new EventServiceError(400, "Thiếu userId hợp lệ.", "invalid_user");
    }
    if (!VALID_ACTION_SET.has(actionKind)) {
      throw new EventServiceError(400, `Loại hành động "${actionKind}" không hợp lệ.`, "invalid_action_kind");
    }
    if (sourceMeta.clientUntrusted === true) {
      throw new EventServiceError(
        403,
        "Tiến độ sự kiện chỉ được ghi nhận từ hành động hợp lệ trên máy chủ.",
        "untrusted_client_action"
      );
    }
    if (typeof count !== "number" || !Number.isInteger(count) || !Number.isFinite(count) || count < 1) {
      throw new EventServiceError(400, "Số lần hành động phải là số nguyên dương.", "invalid_action_count");
    }

    const cap = EVENT_ACTION_SANITY_CAPS[actionKind];
    const appliedCount = Math.min(count, cap);
    const sanityCapped = count > cap;
    const nowMs = this.nowProvider();

    const updatedEvents = await this.store.recordRealAction({
      userId: userId.trim(),
      actionKind,
      appliedCount,
      requestedCount: count,
      sanityCapped,
      sourceMeta,
      nowMs,
    });

    return {
      actionKind,
      requestedCount: count,
      appliedCount,
      sanityCapped,
      updatedEvents,
    };
  }

  /** Public read-only view of active LiveOps events for the Wiki & unauthenticated previews (no player PII/progress). */
  async getPublicActiveEvents(): Promise<ActiveEventView[]> {
    const nowMs = this.nowProvider();
    const serverNow = new Date(nowMs).toISOString();
    const activeRecords = await this.store.listActiveEvents(nowMs);
    return activeRecords.map((rec) => {
      const def = rec.definition;
      return {
        id: def.id,
        title: def.title,
        subtitle: def.subtitle,
        bannerColor: def.bannerColor,
        startsAt: def.startsAt,
        endsAt: def.endsAt,
        enabled: def.enabled,
        currencyId: def.currencyId,
        currencyName: def.currencyName,
        serverNow,
        points: 0,
        currencyBalance: 0,
        tasks: def.tasks.map((task) => ({
          ...cloneJson(task),
          currentCount: 0,
          claimed: false,
          canClaim: false,
        })),
        milestones: def.milestones.map((ms) => ({
          ...cloneJson(ms),
          claimed: false,
          canClaim: false,
        })),
        shopItems: def.shopItems.map((offer) => {
          const globalPurchased = rec.shopStockCounts[offer.offerId] ?? 0;
          return {
            ...cloneJson(offer),
            purchasedByUser: 0,
            remainingUserQuota: offer.purchaseLimitPerUser,
            globalPurchased,
            remainingGlobalStock:
              offer.globalStockLimit !== undefined
                ? Math.max(0, offer.globalStockLimit - globalPurchased)
                : null,
          };
        }),
      };
    });
  }

  async getActiveEventsForPlayer(userId: string): Promise<ActiveEventView[]> {
    if (typeof userId !== "string" || !userId.trim()) {
      throw new EventServiceError(400, "Thiếu userId hợp lệ.", "invalid_user");
    }
    const nowMs = this.nowProvider();
    const serverNow = new Date(nowMs).toISOString();
    const activeRecords = await this.store.listActiveEvents(nowMs);
    const out: ActiveEventView[] = [];

    for (const rec of activeRecords) {
      const def = rec.definition;
      const progress = await this.store.getPlayerProgress(def.id, userId.trim());
      out.push({
        id: def.id,
        title: def.title,
        subtitle: def.subtitle,
        bannerColor: def.bannerColor,
        startsAt: def.startsAt,
        endsAt: def.endsAt,
        enabled: def.enabled,
        currencyId: def.currencyId,
        currencyName: def.currencyName,
        serverNow,
        points: progress.points,
        currencyBalance: progress.currencyBalance,
        tasks: def.tasks.map((task) => {
          const currentCount = progress.actionCounts[task.actionKind] ?? 0;
          const claimed = progress.claimedTaskIds.includes(task.id);
          return {
            ...cloneJson(task),
            currentCount,
            claimed,
            canClaim: !claimed && currentCount >= task.targetCount,
          };
        }),
        milestones: def.milestones.map((ms) => {
          const claimed = progress.claimedMilestoneIds.includes(ms.id);
          return {
            ...cloneJson(ms),
            claimed,
            canClaim: !claimed && progress.points >= ms.pointsRequired,
          };
        }),
        shopItems: def.shopItems.map((offer) => {
          const purchasedByUser = progress.shopPurchaseCounts[offer.offerId] ?? 0;
          const globalPurchased = rec.shopStockCounts[offer.offerId] ?? 0;
          return {
            ...cloneJson(offer),
            purchasedByUser,
            remainingUserQuota: Math.max(0, offer.purchaseLimitPerUser - purchasedByUser),
            globalPurchased,
            remainingGlobalStock:
              offer.globalStockLimit !== undefined
                ? Math.max(0, offer.globalStockLimit - globalPurchased)
                : null,
          };
        }),
      });
    }

    return out;
  }

  async claimTask(params: {
    userId: string;
    eventId: string;
    taskId: string;
    idempotencyKey: string;
  }): Promise<EventClaimResponse> {
    this.assertClaimInputs(params.userId, params.eventId, params.taskId, params.idempotencyKey);
    const requestHash = hashRequest({
      op: "claim_task",
      eventId: params.eventId,
      taskId: params.taskId,
    });
    return this.store.claimReward({
      userId: params.userId.trim(),
      eventId: params.eventId.trim(),
      claimKind: "task",
      targetId: params.taskId.trim(),
      idempotencyKey: params.idempotencyKey,
      requestHash,
      nowMs: this.nowProvider(),
      deliver: (grant) =>
        this.deliverRewards({
          userId: params.userId.trim(),
          sourceKind: "event_task",
          sourceRef: grant.sourceRef,
          title: grant.title,
          body: grant.body,
          gold: grant.gold,
          items: grant.items,
        }),
    });
  }

  async claimMilestone(params: {
    userId: string;
    eventId: string;
    milestoneId: string;
    idempotencyKey: string;
  }): Promise<EventClaimResponse> {
    this.assertClaimInputs(params.userId, params.eventId, params.milestoneId, params.idempotencyKey);
    const requestHash = hashRequest({
      op: "claim_milestone",
      eventId: params.eventId,
      milestoneId: params.milestoneId,
    });
    return this.store.claimReward({
      userId: params.userId.trim(),
      eventId: params.eventId.trim(),
      claimKind: "milestone",
      targetId: params.milestoneId.trim(),
      idempotencyKey: params.idempotencyKey,
      requestHash,
      nowMs: this.nowProvider(),
      deliver: (grant) =>
        this.deliverRewards({
          userId: params.userId.trim(),
          sourceKind: "event_milestone",
          sourceRef: grant.sourceRef,
          title: grant.title,
          body: grant.body,
          gold: grant.gold,
          items: grant.items,
        }),
    });
  }

  async buyShopOffer(params: {
    userId: string;
    eventId: string;
    offerId: string;
    quantity?: number;
    playerLevel?: number;
    idempotencyKey: string;
  }): Promise<EventShopBuyResponse> {
    if (typeof params.userId !== "string" || !params.userId.trim()) {
      throw new EventServiceError(400, "Thiếu userId hợp lệ.", "invalid_user");
    }
    if (typeof params.eventId !== "string" || !params.eventId.trim()) {
      throw new EventServiceError(400, "Thiếu eventId hợp lệ.", "invalid_event_id");
    }
    if (typeof params.offerId !== "string" || !params.offerId.trim()) {
      throw new EventServiceError(400, "Thiếu offerId hợp lệ.", "invalid_offer_id");
    }
    if (typeof params.idempotencyKey !== "string" || !UUID_PATTERN.test(params.idempotencyKey)) {
      throw new EventServiceError(400, "Idempotency-Key phải là UUID hợp lệ.", "invalid_idempotency_key");
    }
    const quantity = params.quantity ?? 1;
    if (!Number.isInteger(quantity) || !Number.isFinite(quantity) || quantity < 1 || quantity > 99) {
      throw new EventServiceError(400, "Số lượng mua phải là số nguyên 1–99.", "invalid_quantity");
    }

    const userId = params.userId.trim();
    const resolvedLevel = this.getPlayerLevel
      ? await this.getPlayerLevel(userId)
      : params.playerLevel ?? 1;
    if (!Number.isInteger(resolvedLevel) || !Number.isFinite(resolvedLevel) || resolvedLevel < 1 || resolvedLevel > 100) {
      throw new EventServiceError(400, "Cấp nhân vật không hợp lệ.", "invalid_player_level");
    }

    const requestHash = hashRequest({
      op: "buy_shop",
      eventId: params.eventId.trim(),
      offerId: params.offerId.trim(),
      quantity,
    });

    return this.store.buyShopOffer({
      userId,
      eventId: params.eventId.trim(),
      offerId: params.offerId.trim(),
      quantity,
      playerLevel: resolvedLevel,
      idempotencyKey: params.idempotencyKey,
      requestHash,
      nowMs: this.nowProvider(),
      deliver: (grant) =>
        this.deliverRewards({
          userId,
          sourceKind: "event_shop",
          sourceRef: grant.sourceRef,
          title: grant.title,
          body: grant.body,
          gold: 0,
          items: [{ defId: grant.itemId, qty: grant.qty }],
        }),
    });
  }

  async upsertEventFromJson(rawJson: unknown): Promise<GameEventDefinition> {
    const validation = validateEventDefinitionJson(rawJson);
    if (!validation.ok) {
      throw new EventServiceError(400, validation.errors.join(" "), "invalid_event_json");
    }
    const record = await this.store.upsertEvent(validation.value, this.nowProvider());
    return record.definition;
  }

  async toggleEvent(eventId: string, enabled: boolean): Promise<GameEventDefinition> {
    if (typeof eventId !== "string" || !eventId.trim()) {
      throw new EventServiceError(400, "Thiếu eventId hợp lệ.", "invalid_event_id");
    }
    if (typeof enabled !== "boolean") {
      throw new EventServiceError(400, "enabled phải là boolean.", "invalid_enabled_flag");
    }
    const record = await this.store.toggleEvent(eventId.trim(), enabled, this.nowProvider());
    return record.definition;
  }

  async listAllEventsAdmin(): Promise<AdminEventRecord[]> {
    return this.store.listAllEventsAdmin();
  }

  async getEventLogsAdmin(eventId?: string, limit = 100): Promise<EventAuditLogEntry[]> {
    return this.store.listLogsAdmin(eventId, limit);
  }

  private assertClaimInputs(
    userId: string,
    eventId: string,
    targetId: string,
    idempotencyKey: string
  ): void {
    if (typeof userId !== "string" || !userId.trim()) {
      throw new EventServiceError(400, "Thiếu userId hợp lệ.", "invalid_user");
    }
    if (typeof eventId !== "string" || !eventId.trim()) {
      throw new EventServiceError(400, "Thiếu eventId hợp lệ.", "invalid_event_id");
    }
    if (typeof targetId !== "string" || !targetId.trim()) {
      throw new EventServiceError(400, "Thiếu mã nhiệm vụ hoặc mốc thưởng.", "invalid_target_id");
    }
    if (typeof idempotencyKey !== "string" || !UUID_PATTERN.test(idempotencyKey)) {
      throw new EventServiceError(400, "Idempotency-Key phải là UUID hợp lệ.", "invalid_idempotency_key");
    }
  }
}
