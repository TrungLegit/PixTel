import { ITEMS } from "../data/items";
import { STARTER_WEAPON_BY_CLASS } from "../data/equipments";
import {
  EQUIP_SLOTS,
  type ItemDef,
  type ItemInstance,
  type SaveDataV2,
  type SaveDataV3,
} from "../data/types";
import {
  BASE_BAG_SLOTS,
  MAX_EXPANDED_BAG_SLOTS,
  MAX_STASH_SLOTS,
} from "./inventorySystem";

export const MIN_TRADE_LEVEL = 3;
export const TRADE_MAX_DISTANCE_PX = 96;
export const TRADE_RECONNECT_GRACE_MS = 30_000;
export const TRADE_MAX_SLOTS_PER_SIDE = 12;
export const TRADE_INVITE_TTL_MS = 30_000;
export const TRADE_MAX_GOLD = 1_000_000_000;
export const TRADE_MAX_STACK_QTY = 9_999;
export const TRADE_MAX_SAVED_ITEMS = 80;
export const TRADE_MAX_SAVE_BYTES = 65_536;

const STARTER_WEAPON_IDS = new Set<string>(Object.values(STARTER_WEAPON_BY_CLASS));

export interface TradeOfferItemInput {
  uid: string;
  qty: number;
}

/**
 * Full item snapshot carried inside a trade offer so UI inspection
 * always displays complete stats, enhanceLevel, infusedElement, and bonusStats.
 */
export interface TradeItemOffer {
  uid: string;
  defId: string;
  qty: number;
  item: ItemInstance;
}

export type TradeSessionStatus =
  | "pending_invite"
  | "negotiating"
  | "locked"
  | "completing"
  | "completed"
  | "cancelled"
  | "expired";

export type TradeEscrowStatus =
  | "none"
  | "partial"
  | "locked"
  | "settling"
  | "settled"
  | "refunding"
  | "refunded";

export interface TradeSideState {
  userId: string;
  username: string;
  level: number;
  items: TradeItemOffer[];
  gold: number;
  locked: boolean;
  confirmed: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  lastReadyRevision: number;
}

export interface TradeSessionSnapshot {
  id: string;
  serverId: string;
  mapId: string;
  instanceId: string;
  status: TradeSessionStatus;
  escrowStatus: TradeEscrowStatus;
  offerRevision: number;
  initiator: TradeSideState;
  partner: TradeSideState;
  createdAt: number;
  updatedAt: number;
  expiresAt: number | null;
  disconnectDeadlineAt: number | null;
  cancelReason?: string;
  settlementId?: string;
}

export interface TradeAuditLogEntry {
  id: string;
  tradeId: string;
  actorUserId: string | null;
  initiatorId: string;
  partnerId: string;
  eventType: string;
  offerRevision: number;
  escrowStatus: TradeEscrowStatus;
  details: Record<string, unknown>;
  createdAt: number;
}

export interface TradeAuthoritativeSaveSync {
  tradeId: string;
  save: SaveDataV3;
  version: number;
  updatedAt?: string;
  reason: "escrow_locked" | "trade_settled" | "escrow_refunded";
}

export interface TradeTradabilityResult {
  tradable: boolean;
  reason?: string;
}

export interface ValidateTradeTransferInput {
  senderSave: SaveDataV2;
  receiverSave: SaveDataV2;
  items: readonly TradeOfferItemInput[];
  gold: number;
  outgoingFromReceiver?: readonly TradeOfferItemInput[];
  enforceMinLevel?: boolean;
}

export interface TradeTransferValidationResult {
  valid: boolean;
  reason?: string;
  normalizedItems: TradeItemOffer[];
  normalizedGold: number;
  newSlotsRequired: number;
  receiverSlotsUsed: number;
  receiverSlotsCapacity: number;
}

function isItemInstance(value: ItemDef | ItemInstance): value is ItemInstance {
  return "defId" in value;
}

/** Clones an ItemInstance deeply (including bonusStats) with optional quantity override. */
export function cloneItemInstance(item: ItemInstance, overrideQty?: number): ItemInstance {
  const cloned: ItemInstance = {
    uid: item.uid,
    defId: item.defId,
    qty: overrideQty ?? item.qty,
    enhanceLevel: item.enhanceLevel,
    ...(item.pityBonus !== undefined ? { pityBonus: item.pityBonus } : {}),
    ...(item.infusedElement !== undefined ? { infusedElement: item.infusedElement } : {}),
    ...(item.bonusStats ? { bonusStats: { ...item.bonusStats } } : {}),
  };
  return cloned;
}

/** Returns effective bag capacity clamped to PIXTEL's 40..80 backpack bounds. */
export function getEffectiveBagCapacity(save: SaveDataV2): number {
  const tier =
    typeof save.backpackTier === "number" && Number.isFinite(save.backpackTier)
      ? Math.max(0, Math.min(4, Math.floor(save.backpackTier)))
      : 0;
  const expectedFromTier = BASE_BAG_SLOTS + tier * 10;
  const rawCap =
    typeof save.bagCapacity === "number" && Number.isFinite(save.bagCapacity)
      ? Math.floor(save.bagCapacity)
      : expectedFromTier;
  return Math.max(
    BASE_BAG_SLOTS,
    Math.min(MAX_EXPANDED_BAG_SLOTS, Math.max(expectedFromTier, rawCap))
  );
}

/**
 * Checks whether an item definition or item instance may be traded between players.
 * Blocks equipped items, hidden relics, drop-only exotics, seasonal exclusives,
 * gacha biome keys, and unenhanced non-infused starter weapons.
 */
export function isItemTradable(
  defIdOrItem: string | ItemInstance | ItemDef,
  options?: { isEquipped?: boolean }
): TradeTradabilityResult {
  if (options?.isEquipped) {
    return {
      tradable: false,
      reason: "Trang bị đang mặc trên người không thể giao dịch. Hãy tháo vào túi đồ trước.",
    };
  }

  let def: ItemDef | undefined;
  let enhanceLevel = 0;
  let infusedElement: ItemInstance["infusedElement"] | undefined;

  if (typeof defIdOrItem === "string") {
    def = ITEMS[defIdOrItem];
  } else if (isItemInstance(defIdOrItem)) {
    def = ITEMS[defIdOrItem.defId];
    enhanceLevel = Number.isFinite(defIdOrItem.enhanceLevel)
      ? Math.max(0, Math.floor(defIdOrItem.enhanceLevel))
      : 0;
    infusedElement = defIdOrItem.infusedElement;
  } else {
    def = ITEMS[defIdOrItem.id] ?? defIdOrItem;
  }

  if (!def) {
    return { tradable: false, reason: "Vật phẩm không tồn tại trong danh mục trò chơi." };
  }
  if (def.isHidden) {
    return { tradable: false, reason: "Cổ vật Ẩn (Hidden) gắn với tiến trình cá nhân, không thể giao dịch." };
  }
  if (def.eventOnly || def.tradable === false) {
    return { tradable: false, reason: "Vật phẩm Độc Quyền Sự Kiện không thể giao dịch." };
  }
  if (def.dropOnly) {
    return { tradable: false, reason: "Trang bị Độc Lạ (Drop-Only) chỉ rơi từ quái/Boss, không thể giao dịch." };
  }
  if (def.seasonalBannerId) {
    return { tradable: false, reason: "Vật phẩm Độc Quyền Theo Mùa không thể giao dịch." };
  }
  if (def.gachaKeyBiome) {
    return { tradable: false, reason: "Chìa Khóa Rương Mùa là vật phẩm gắn tiến trình, không thể giao dịch." };
  }
  if (STARTER_WEAPON_IDS.has(def.id) && enhanceLevel === 0 && !infusedElement) {
    return {
      tradable: false,
      reason: "Vũ khí khởi đầu +0 chưa khảm sắc tố không thể giao dịch.",
    };
  }

  return { tradable: true };
}

function collectUsedUids(save: SaveDataV2): Set<string> {
  const used = new Set<string>();
  for (const slot of EQUIP_SLOTS) {
    const eq = save.equipment?.[slot];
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

function allocateTradeCreditUid(preferredUid: string, usedUids: Set<string>): string {
  if (preferredUid && preferredUid.length <= 100 && !usedUids.has(preferredUid)) {
    usedUids.add(preferredUid);
    return preferredUid;
  }
  const base = `tr_${preferredUid || "item"}`.slice(0, 84);
  let seq = 1;
  let candidate = `${base}_${seq}`;
  while (usedUids.has(candidate)) {
    seq += 1;
    candidate = `${base}_${seq}`;
  }
  usedUids.add(candidate);
  return candidate;
}

function simulateBagAfterOutgoing(
  bag: readonly ItemInstance[],
  outgoing: readonly TradeOfferItemInput[] | undefined
): ItemInstance[] {
  const copy = (bag ?? []).map((entry) => cloneItemInstance(entry));
  if (!outgoing || outgoing.length === 0) return copy;

  for (const out of outgoing) {
    const idx = copy.findIndex((entry) => entry.uid === out.uid);
    if (idx < 0) continue;
    const def = ITEMS[copy[idx].defId];
    if (!def) continue;
    if (def.category === "equipment" || copy[idx].qty <= out.qty) {
      copy.splice(idx, 1);
    } else {
      copy[idx].qty -= out.qty;
    }
  }
  return copy;
}

/**
 * Validates ownership, quantities, tradability, gold limits (0..1B),
 * and recipient bag capacity (40..80, distinguishing stack merges vs new slots).
 */
export function validateTradeTransfer(
  input: ValidateTradeTransferInput
): TradeTransferValidationResult {
  const { senderSave, receiverSave, items, gold, outgoingFromReceiver, enforceMinLevel } = input;
  const receiverCap = getEffectiveBagCapacity(receiverSave);
  const simReceiverBag = simulateBagAfterOutgoing(receiverSave.bag ?? [], outgoingFromReceiver);

  const fail = (reason: string): TradeTransferValidationResult => ({
    valid: false,
    reason,
    normalizedItems: [],
    normalizedGold: 0,
    newSlotsRequired: 0,
    receiverSlotsUsed: simReceiverBag.length,
    receiverSlotsCapacity: receiverCap,
  });

  if (enforceMinLevel) {
    const senderLv = Math.floor(senderSave.player?.level ?? 0);
    const receiverLv = Math.floor(receiverSave.player?.level ?? 0);
    if (senderLv < MIN_TRADE_LEVEL || receiverLv < MIN_TRADE_LEVEL) {
      return fail(`Cả hai người chơi phải đạt tối thiểu Cấp ${MIN_TRADE_LEVEL} để giao dịch.`);
    }
  }

  if (typeof gold !== "number" || !Number.isFinite(gold) || !Number.isInteger(gold)) {
    return fail("Số vàng giao dịch phải là số nguyên hợp lệ.");
  }
  if (gold < 0 || gold > TRADE_MAX_GOLD) {
    return fail(`Số vàng giao dịch phải nằm trong khoảng 0..${TRADE_MAX_GOLD.toLocaleString("en-US")}.`);
  }

  const senderGold = Math.floor(senderSave.player?.gold ?? 0);
  if (!Number.isFinite(senderGold) || senderGold < gold) {
    return fail("Bạn không đủ Vàng để thực hiện đề nghị giao dịch này.");
  }

  const receiverGold = Math.floor(receiverSave.player?.gold ?? 0);
  if (!Number.isFinite(receiverGold) || receiverGold + gold > TRADE_MAX_GOLD) {
    return fail("Số Vàng sau giao dịch của người nhận vượt quá giới hạn tối đa (1.000.000.000).");
  }

  if (!Array.isArray(items)) {
    return fail("Danh sách vật phẩm giao dịch không hợp lệ.");
  }
  if (items.length > TRADE_MAX_SLOTS_PER_SIDE) {
    return fail(`Mỗi bên chỉ được đặt tối đa ${TRADE_MAX_SLOTS_PER_SIDE} ô vật phẩm.`);
  }

  const equippedByUid = new Map<string, ItemInstance>();
  for (const slot of EQUIP_SLOTS) {
    const eq = senderSave.equipment?.[slot];
    if (eq?.uid) equippedByUid.set(eq.uid, eq);
  }

  const bagByUid = new Map<string, ItemInstance>();
  for (const bagItem of senderSave.bag ?? []) {
    if (bagItem?.uid) bagByUid.set(bagItem.uid, bagItem);
  }

  const seenUids = new Set<string>();
  const normalizedItems: TradeItemOffer[] = [];

  for (const entry of items) {
    if (!entry || typeof entry.uid !== "string" || entry.uid.length === 0 || entry.uid.length > 100) {
      return fail("Định danh vật phẩm giao dịch không hợp lệ.");
    }
    if (seenUids.has(entry.uid)) {
      return fail("Không thể đưa trùng cùng một vật phẩm (uid) vào đề nghị.");
    }
    seenUids.add(entry.uid);

    const equippedMatch = equippedByUid.get(entry.uid);
    if (equippedMatch) {
      const check = isItemTradable(equippedMatch, { isEquipped: true });
      return fail(check.reason ?? "Trang bị đang mặc không thể giao dịch.");
    }

    const bagMatch = bagByUid.get(entry.uid);
    if (!bagMatch) {
      return fail("Vật phẩm không tồn tại trong túi đồ của người gửi.");
    }

    const def = ITEMS[bagMatch.defId];
    if (!def) {
      return fail("Vật phẩm không thuộc danh mục hợp lệ.");
    }

    if (
      typeof entry.qty !== "number" ||
      !Number.isFinite(entry.qty) ||
      !Number.isInteger(entry.qty) ||
      entry.qty < 1 ||
      entry.qty > TRADE_MAX_STACK_QTY
    ) {
      return fail(`Số lượng giao dịch của ${def.name} phải từ 1 đến ${TRADE_MAX_STACK_QTY}.`);
    }

    if (def.category === "equipment" && entry.qty !== 1) {
      return fail(`Trang bị ${def.name} chỉ có thể giao dịch với số lượng 1.`);
    }

    if (bagMatch.qty < entry.qty) {
      return fail(`Không đủ số lượng ${def.name} trong túi đồ.`);
    }

    const tradableCheck = isItemTradable(bagMatch, { isEquipped: false });
    if (!tradableCheck.tradable) {
      return fail(tradableCheck.reason ?? `${def.name} không thể giao dịch.`);
    }

    normalizedItems.push({
      uid: bagMatch.uid,
      defId: bagMatch.defId,
      qty: entry.qty,
      item: cloneItemInstance(bagMatch, entry.qty),
    });
  }

  const stackQtyByDefId = new Map<string, number>();
  for (const existing of simReceiverBag) {
    const def = ITEMS[existing.defId];
    if (!def || def.category === "equipment") continue;
    if (!stackQtyByDefId.has(existing.defId)) {
      stackQtyByDefId.set(existing.defId, existing.qty);
    }
  }

  let newSlotsRequired = 0;
  for (const offer of normalizedItems) {
    const def = ITEMS[offer.defId];
    if (!def) return fail("Vật phẩm không hợp lệ.");

    if (def.category === "equipment") {
      newSlotsRequired += 1;
    } else {
      const existingQty = stackQtyByDefId.get(offer.defId);
      if (existingQty !== undefined) {
        if (existingQty + offer.qty > TRADE_MAX_STACK_QTY) {
          return fail(
            `Số lượng cộng dồn của ${def.name} tại túi người nhận vượt giới hạn ${TRADE_MAX_STACK_QTY}.`
          );
        }
        stackQtyByDefId.set(offer.defId, existingQty + offer.qty);
      } else {
        newSlotsRequired += 1;
        stackQtyByDefId.set(offer.defId, offer.qty);
      }
    }
  }

  if (simReceiverBag.length + newSlotsRequired > receiverCap) {
    return fail(
      `Túi đồ người nhận đã đầy (${simReceiverBag.length}/${receiverCap} ô, cần thêm ${newSlotsRequired} ô).`
    );
  }

  return {
    valid: true,
    normalizedItems,
    normalizedGold: gold,
    newSlotsRequired,
    receiverSlotsUsed: simReceiverBag.length,
    receiverSlotsCapacity: receiverCap,
  };
}

function toSaveV3(save: SaveDataV2, nowMs: number): SaveDataV3 {
  const cloned = structuredClone(save) as SaveDataV3;
  cloned.version = 3;
  cloned.savedAt = Math.max(Number.isFinite(cloned.savedAt) ? cloned.savedAt : 0, nowMs);
  if (!Array.isArray(cloned.bag)) cloned.bag = [];
  if (!Array.isArray(cloned.stash)) cloned.stash = [];
  if (!cloned.equipment) cloned.equipment = {};
  return cloned;
}

function assertSaveSizeWithinLimit(save: SaveDataV3) {
  const byteLength = new TextEncoder().encode(JSON.stringify(save)).byteLength;
  if (byteLength > TRADE_MAX_SAVE_BYTES) {
    throw new Error("Dữ liệu save sau giao dịch vượt quá giới hạn 64 KB.");
  }
}

/**
 * Atomically deducts locked offer items and gold from a player's save copy.
 * Throws if ownership, equipment lock, gold balance, or 64 KB size fails.
 */
export function deductOfferFromSave(
  save: SaveDataV2,
  items: readonly TradeItemOffer[],
  gold: number,
  nowMs = Date.now()
): SaveDataV3 {
  const next = toSaveV3(save, nowMs);

  if (!Number.isInteger(gold) || gold < 0 || gold > TRADE_MAX_GOLD) {
    throw new Error("Số vàng khấu trừ vào escrow không hợp lệ.");
  }
  const currentGold = Math.floor(next.player.gold ?? 0);
  if (currentGold < gold) {
    throw new Error("Không đủ vàng để khóa vào escrow.");
  }
  next.player.gold = currentGold - gold;

  const equippedUids = new Set(
    EQUIP_SLOTS.map((slot) => next.equipment?.[slot]?.uid).filter((uid): uid is string => Boolean(uid))
  );

  const seenUids = new Set<string>();
  for (const offer of items) {
    if (seenUids.has(offer.uid)) {
      throw new Error("Trùng uid vật phẩm khi khóa escrow.");
    }
    seenUids.add(offer.uid);
    if (equippedUids.has(offer.uid)) {
      throw new Error("Không thể đưa trang bị đang mặc vào escrow.");
    }

    const idx = next.bag.findIndex((b) => b.uid === offer.uid);
    if (idx < 0) {
      throw new Error(`Không tìm thấy vật phẩm ${offer.uid} trong túi đồ khi khóa escrow.`);
    }
    const bagItem = next.bag[idx];
    const def = ITEMS[bagItem.defId];
    if (!def || bagItem.defId !== offer.defId) {
      throw new Error("Định nghĩa vật phẩm trong túi đồ không khớp.");
    }
    const tradability = isItemTradable(bagItem, { isEquipped: false });
    if (!tradability.tradable) {
      throw new Error(tradability.reason ?? "Vật phẩm không thể giao dịch.");
    }
    if (!Number.isInteger(offer.qty) || offer.qty < 1 || offer.qty > TRADE_MAX_STACK_QTY) {
      throw new Error("Số lượng vật phẩm vào escrow không hợp lệ.");
    }
    if (def.category === "equipment" && offer.qty !== 1) {
      throw new Error("Trang bị chỉ có thể khóa số lượng 1.");
    }
    if (bagItem.qty < offer.qty) {
      throw new Error(`Số lượng ${def.name} trong túi đồ không đủ để khóa escrow.`);
    }

    if (def.category === "equipment" || bagItem.qty === offer.qty) {
      next.bag.splice(idx, 1);
    } else {
      bagItem.qty -= offer.qty;
    }
  }

  assertSaveSizeWithinLimit(next);
  return next;
}

/**
 * Credits items and gold from escrow into a player's save (settlement or refund).
 * When `enforceCapacity` is false (escrow refund), never drops items even if
 * the bag reached capacity while locked (overflows into remaining bag slots <= 80 or stash).
 */
export function creditOfferToSave(
  save: SaveDataV2,
  items: readonly TradeItemOffer[],
  gold: number,
  options: { enforceCapacity?: boolean; nowMs?: number } = {}
): SaveDataV3 {
  const enforceCapacity = options.enforceCapacity !== false;
  const next = toSaveV3(save, options.nowMs ?? Date.now());
  const cap = getEffectiveBagCapacity(next);

  if (!Number.isInteger(gold) || gold < 0 || gold > TRADE_MAX_GOLD) {
    throw new Error("Số vàng nhận từ escrow không hợp lệ.");
  }
  const nextGold = Math.floor(next.player.gold ?? 0) + gold;
  if (enforceCapacity && nextGold > TRADE_MAX_GOLD) {
    throw new Error("Số vàng sau giao dịch vượt quá 1.000.000.000.");
  }
  next.player.gold = Math.min(TRADE_MAX_GOLD, nextGold);

  const usedUids = collectUsedUids(next);
  const stash = next.stash ?? (next.stash = []);

  for (const offer of items) {
    const def = ITEMS[offer.defId];
    if (!def) {
      throw new Error(`Không tìm thấy vật phẩm ${offer.defId}.`);
    }

    if (def.category !== "equipment") {
      let remaining = offer.qty;
      const existing = next.bag.find(
        (b) => b.defId === offer.defId && b.qty + remaining <= TRADE_MAX_STACK_QTY
      );
      if (existing) {
        existing.qty += remaining;
        continue;
      }

      if (!enforceCapacity) {
        const partial = next.bag.find((b) => b.defId === offer.defId && b.qty < TRADE_MAX_STACK_QTY);
        if (partial) {
          const add = Math.min(remaining, TRADE_MAX_STACK_QTY - partial.qty);
          partial.qty += add;
          remaining -= add;
        }
        if (remaining <= 0) continue;
      } else {
        const overflowExisting = next.bag.find((b) => b.defId === offer.defId);
        if (overflowExisting && overflowExisting.qty + remaining > TRADE_MAX_STACK_QTY) {
          throw new Error(`Số lượng cộng dồn ${def.name} vượt quá ${TRADE_MAX_STACK_QTY}.`);
        }
      }

      const inst = cloneItemInstance(offer.item, remaining);
      inst.uid = allocateTradeCreditUid(inst.uid, usedUids);

      if (next.bag.length < (enforceCapacity ? cap : TRADE_MAX_SAVED_ITEMS)) {
        next.bag.push(inst);
      } else if (!enforceCapacity && stash.length < MAX_STASH_SLOTS) {
        stash.push(inst);
      } else {
        throw new Error(`Túi đồ người nhận đã đầy (${next.bag.length}/${cap} ô).`);
      }
      continue;
    }

    if (enforceCapacity && next.bag.length >= cap) {
      throw new Error(`Túi đồ người nhận đã đầy (${next.bag.length}/${cap} ô).`);
    }
    const inst = cloneItemInstance(offer.item, 1);
    inst.uid = allocateTradeCreditUid(inst.uid, usedUids);

    if (next.bag.length < (enforceCapacity ? cap : TRADE_MAX_SAVED_ITEMS)) {
      next.bag.push(inst);
    } else if (!enforceCapacity && stash.length < MAX_STASH_SLOTS) {
      stash.push(inst);
    } else {
      throw new Error(`Túi đồ người nhận đã đầy (${next.bag.length}/${cap} ô).`);
    }
  }

  assertSaveSizeWithinLimit(next);
  return next;
}
