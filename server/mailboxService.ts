import { randomUUID } from "node:crypto";
import { ITEMS } from "../src/data/items";
import type { InfusableElement, ItemInstance, SaveDataV2, SaveDataV3 } from "../src/data/types";
import { sanitizeSaveData } from "../src/systems/saveSystem";
import { BASE_BAG_SLOTS, MAX_EXPANDED_BAG_SLOTS } from "../src/systems/inventorySystem";
import {
  MAIL_CURRENCIES,
  MAIL_RETENTION_DAYS,
  MAIL_TYPES,
  type MailAttachment,
  type MailAttachmentInput,
  type MailboxMessage,
  type MailType,
} from "../src/net/mailboxTypes";

const VALID_ELEMENTS = new Set<InfusableElement>([
  "fire",
  "ice",
  "nature",
  "volt",
  "void",
  "chroma",
  "wind",
  "quake",
]);

const MAX_GOLD = 1_000_000_000;
const MAX_STACK_QTY = 9_999;
const MAX_ATTACHMENTS_PER_MAIL = 12;

export function sanitizeMailText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}]/gu, (ch) => (ch === "\n" ? "\n" : " "))
    .replace(/<[^>]*>/g, "")
    .trim()
    .slice(0, maxLen);
}

export function isValidMailType(value: unknown): value is MailType {
  return typeof value === "string" && (MAIL_TYPES as readonly string[]).includes(value);
}

/**
 * Validates and normalizes mail reward attachments on the server against the canonical ITEMS catalog.
 * Rejects unknown items, non-positive amounts, out-of-range enhancements, or excessive counts.
 */
export function validateMailAttachments(inputs: unknown): {
  ok: true;
  attachments: MailAttachment[];
} | {
  ok: false;
  error: string;
} {
  if (inputs === undefined || inputs === null) {
    return { ok: true, attachments: [] };
  }
  if (!Array.isArray(inputs)) {
    return { ok: false, error: "Danh sách đính kèm không hợp lệ." };
  }
  if (inputs.length > MAX_ATTACHMENTS_PER_MAIL) {
    return { ok: false, error: `Mỗi thư chỉ hỗ trợ tối đa ${MAX_ATTACHMENTS_PER_MAIL} phần thưởng đính kèm.` };
  }
  const normalized: MailAttachment[] = [];
  const usedIds = new Set<string>();
  for (let i = 0; i < inputs.length; i++) {
    const raw = inputs[i] as Partial<MailAttachmentInput> | null;
    if (!raw || typeof raw !== "object") {
      return { ok: false, error: `Phần thưởng thứ ${i + 1} không hợp lệ.` };
    }
    const rawId =
      typeof raw.attachmentId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(raw.attachmentId)
        ? raw.attachmentId
        : `att_${i + 1}_${randomUUID().slice(0, 8)}`;
    const attachmentId = usedIds.has(rawId) ? `att_${i + 1}_${randomUUID().slice(0, 8)}` : rawId;
    usedIds.add(attachmentId);

    if (raw.kind === "currency") {
      const currency = raw.currency;
      const amount = raw.amount;
      if (
        typeof currency !== "string" ||
        !(MAIL_CURRENCIES as readonly string[]).includes(currency)
      ) {
        return { ok: false, error: `Loại tiền tệ "${String(currency)}" không được hỗ trợ.` };
      }
      if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1 || amount > 50_000_000) {
        return { ok: false, error: "Số lượng tiền tệ phải là số nguyên từ 1 đến 50.000.000." };
      }
      normalized.push({
        attachmentId,
        kind: "currency",
        currency: currency as MailAttachment & { kind: "currency" } extends { currency: infer C } ? C : never,
        amount,
        claimed: false,
      });
      continue;
    }

    if (raw.kind === "item") {
      const defId = raw.defId;
      const qty = raw.qty;
      if (typeof defId !== "string" || !ITEMS[defId]) {
        return { ok: false, error: `Vật phẩm "${String(defId)}" không tồn tại trong dữ liệu game.` };
      }
      const def = ITEMS[defId];
      const maxQty = def.category === "equipment" ? 10 : MAX_STACK_QTY;
      if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > maxQty) {
        return { ok: false, error: `Số lượng vật phẩm "${def.name}" phải từ 1 đến ${maxQty}.` };
      }
      const enhanceLevel =
        def.category === "equipment" && typeof raw.enhanceLevel === "number"
          ? Math.max(0, Math.min(10, Math.floor(raw.enhanceLevel)))
          : 0;
      const infusedElement =
        def.category === "equipment" &&
        enhanceLevel >= 5 &&
        typeof raw.infusedElement === "string" &&
        VALID_ELEMENTS.has(raw.infusedElement as InfusableElement)
          ? (raw.infusedElement as InfusableElement)
          : undefined;
      normalized.push({
        attachmentId,
        kind: "item",
        defId,
        qty,
        ...(enhanceLevel > 0 ? { enhanceLevel } : {}),
        ...(infusedElement ? { infusedElement } : {}),
        claimed: false,
      });
      continue;
    }

    return { ok: false, error: `Loại phần thưởng thứ ${i + 1} không được hỗ trợ.` };
  }

  return { ok: true, attachments: normalized };
}

export function createStarterSaveForUser(username: string): SaveDataV3 {
  return sanitizeSaveData({
    version: 3,
    savedAt: Date.now(),
    mapId: "town",
    classId: "prism_knight",
    player: {
      name: username,
      x: 1280,
      y: 1280,
      hp: 155,
      level: 1,
      xp: 0,
      xpNext: 90,
      gold: 30,
      overdrive: 0,
      statPoints: 0,
      allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag: [
      {
        uid: `mail_init_pot_${randomUUID().slice(0, 8)}`,
        defId: "pot_hp",
        qty: 2,
        enhanceLevel: 0,
      },
    ],
    bagCapacity: BASE_BAG_SLOTS,
    backpackTier: 0,
    stash: [],
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    quests: {},
    stats: { kills: 0, mined: 0, chestsOpened: 0, bossesDefeated: 0, reactionsTriggered: 0 },
  })!;
}

export interface AttachmentApplyResult {
  nextSave: SaveDataV3;
  updatedAttachments: MailAttachment[];
  claimedAttachments: MailAttachment[];
  remainingAttachments: MailAttachment[];
  status: "claimed" | "partial_inventory_full";
  fullyClaimed: boolean;
  goldDelta: number;
  itemDeltas: { itemId: string; qtyDelta: number }[];
}

/**
 * Pure, deterministic, full-inventory-safe attachment applier.
 * - Never loses any item if bag is full: items that don't fit stay `claimed: false` in the mail.
 * - Stackable items stack onto existing bag entries without requiring a new slot (respecting 9999 cap).
 * - Equipment items require 1 free bag slot per unit.
 * - Currencies (`gold` -> player.gold, `prism_shards` -> `mat_prism_shard` stack) are safely applied.
 * - Optionally accepts `onlyAttachmentIds` to claim specific individual attachments.
 */
export function applyMailAttachmentsToSave(
  baseSave: SaveDataV2,
  attachments: readonly MailAttachment[],
  onlyAttachmentIds?: readonly string[]
): AttachmentApplyResult {
  const sanitized = sanitizeSaveData(baseSave);
  if (!sanitized) {
    throw new Error("Save người chơi không hợp lệ.");
  }
  // Deep clone save so caller state is never mutated on error
  const nextSave: SaveDataV3 = JSON.parse(JSON.stringify(sanitized)) as SaveDataV3;
  const bagCapacity = Math.max(
    BASE_BAG_SLOTS,
    Math.min(MAX_EXPANDED_BAG_SLOTS, nextSave.bagCapacity ?? BASE_BAG_SLOTS)
  );
  const bag: ItemInstance[] = nextSave.bag;
  const filterSet = onlyAttachmentIds && onlyAttachmentIds.length > 0 ? new Set(onlyAttachmentIds) : null;

  const updatedAttachments: MailAttachment[] = [];
  const claimedAttachments: MailAttachment[] = [];
  const remainingAttachments: MailAttachment[] = [];
  let goldDelta = 0;
  const itemDeltaMap = new Map<string, number>();

  const recordItemDelta = (defId: string, qty: number) => {
    itemDeltaMap.set(defId, (itemDeltaMap.get(defId) ?? 0) + qty);
  };

  const tryAddStackable = (defId: string, qty: number): boolean => {
    const existing = bag.find((entry) => entry.defId === defId && entry.qty + qty <= MAX_STACK_QTY);
    if (existing) {
      existing.qty += qty;
      return true;
    }
    if (bag.length >= bagCapacity) return false;
    bag.push({
      uid: `mail_${defId}_${randomUUID().slice(0, 10)}`,
      defId,
      qty: Math.min(MAX_STACK_QTY, qty),
      enhanceLevel: 0,
    });
    return true;
  };

  const tryAddEquipment = (
    defId: string,
    qty: number,
    enhanceLevel = 0,
    infusedElement?: InfusableElement
  ): boolean => {
    if (bag.length + qty > bagCapacity) return false;
    for (let i = 0; i < qty; i++) {
      bag.push({
        uid: `mail_${defId}_${randomUUID().slice(0, 10)}`,
        defId,
        qty: 1,
        enhanceLevel: Math.max(0, Math.min(10, enhanceLevel)),
        ...(infusedElement && enhanceLevel >= 5 ? { infusedElement } : {}),
      });
    }
    return true;
  };

  for (const raw of attachments) {
    const att: MailAttachment = { ...raw };
    if (att.claimed) {
      updatedAttachments.push(att);
      continue;
    }
    if (filterSet && !filterSet.has(att.attachmentId)) {
      updatedAttachments.push(att);
      remainingAttachments.push(att);
      continue;
    }

    if (att.kind === "currency") {
      if (att.currency === "gold") {
        const before = nextSave.player.gold;
        nextSave.player.gold = Math.min(MAX_GOLD, before + att.amount);
        goldDelta += nextSave.player.gold - before;
        att.claimed = true;
        updatedAttachments.push(att);
        claimedAttachments.push(att);
        continue;
      }
      if (att.currency === "prism_shards") {
        const shardDefId = ITEMS.mat_prism_shard ? "mat_prism_shard" : null;
        if (!shardDefId) {
          updatedAttachments.push(att);
          remainingAttachments.push(att);
          continue;
        }
        const ok = tryAddStackable(shardDefId, att.amount);
        if (ok) {
          recordItemDelta(shardDefId, att.amount);
          att.claimed = true;
          updatedAttachments.push(att);
          claimedAttachments.push(att);
        } else {
          updatedAttachments.push(att);
          remainingAttachments.push(att);
        }
        continue;
      }
    }

    if (att.kind === "item") {
      const def = ITEMS[att.defId];
      if (!def) {
        updatedAttachments.push(att);
        remainingAttachments.push(att);
        continue;
      }
      const ok =
        def.category === "equipment"
          ? tryAddEquipment(att.defId, att.qty, att.enhanceLevel ?? 0, att.infusedElement)
          : tryAddStackable(att.defId, att.qty);
      if (ok) {
        recordItemDelta(att.defId, att.qty);
        att.claimed = true;
        updatedAttachments.push(att);
        claimedAttachments.push(att);
      } else {
        updatedAttachments.push(att);
        remainingAttachments.push(att);
      }
    }
  }

  nextSave.savedAt = Date.now();
  const revalidated = sanitizeSaveData(nextSave);
  if (!revalidated) {
    throw new Error("Không thể xác thực save sau khi nhận thưởng.");
  }

  const allClaimed = updatedAttachments.every((a) => a.claimed === true);
  const status: "claimed" | "partial_inventory_full" =
    remainingAttachments.length > 0 && !filterSet ? "partial_inventory_full" : "claimed";

  return {
    nextSave: revalidated,
    updatedAttachments,
    claimedAttachments,
    remainingAttachments,
    status: filterSet && remainingAttachments.length > 0 && claimedAttachments.length === 0
      ? "partial_inventory_full"
      : status,
    fullyClaimed: allClaimed,
    goldDelta,
    itemDeltas: Array.from(itemDeltaMap.entries()).map(([itemId, qtyDelta]) => ({ itemId, qtyDelta })),
  };
}

export function hasUnclaimedAttachments(mail: Pick<MailboxMessage, "attachments" | "claimedAt">): boolean {
  if (mail.claimedAt) return false;
  return mail.attachments.some((att) => !att.claimed);
}

export function computeMailboxCounters(messages: readonly MailboxMessage[], now = Date.now()): {
  unreadCount: number;
  unclaimedCount: number;
} {
  let unreadCount = 0;
  let unclaimedCount = 0;
  for (const mail of messages) {
    const exp = Date.parse(mail.expiresAt);
    if (Number.isFinite(exp) && exp <= now) continue;
    if (!mail.isRead) unreadCount += 1;
    if (hasUnclaimedAttachments(mail)) unclaimedCount += 1;
  }
  return { unreadCount, unclaimedCount };
}

export function resolveMailExpiryIso(expiresInDays?: number, now = Date.now()): string {
  const days =
    typeof expiresInDays === "number" && Number.isFinite(expiresInDays)
      ? Math.max(1, Math.min(90, Math.round(expiresInDays)))
      : MAIL_RETENTION_DAYS;
  return new Date(now + days * 24 * 60 * 60 * 1000).toISOString();
}

export interface SaveAnomaly {
  code: string;
  severity: "warn" | "critical";
  message: string;
  metadata: Record<string, unknown>;
}

/**
 * Inspects transitions between previous cloud save and incoming client save to detect
 * anomalous currency/level jumps or client tampering attempts for Admin System Monitoring.
 */
export function detectSaveAnomalies(
  previous: SaveDataV2 | null,
  incoming: SaveDataV2,
  rawBody: unknown
): SaveAnomaly[] {
  const anomalies: SaveAnomaly[] = [];
  if (rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)) {
    const rawSave = (rawBody as { save?: Record<string, unknown> }).save;
    if (rawSave && typeof rawSave === "object" && rawSave.player && typeof rawSave.player === "object") {
      const rp = rawSave.player as Record<string, unknown>;
      if (typeof rp.gold === "number" && rp.gold > MAX_GOLD) {
        anomalies.push({
          code: "gold_overflow_attempt",
          severity: "critical",
          message: `Client gửi gold vượt ngưỡng hợp lệ (${rp.gold}).`,
          metadata: { rawGold: rp.gold },
        });
      }
      if (typeof rp.level === "number" && rp.level > 100) {
        anomalies.push({
          code: "level_overflow_attempt",
          severity: "critical",
          message: `Client gửi cấp độ vượt giới hạn (${rp.level}).`,
          metadata: { rawLevel: rp.level },
        });
      }
    }
  }

  if (previous) {
    const goldDelta = incoming.player.gold - previous.player.gold;
    if (goldDelta >= 50_000) {
      anomalies.push({
        code: "large_gold_jump",
        severity: goldDelta >= 250_000 ? "critical" : "warn",
        message: `Tăng đột biến +${goldDelta.toLocaleString("en-US")}G trong một lần lưu save.`,
        metadata: { previousGold: previous.player.gold, nextGold: incoming.player.gold, goldDelta },
      });
    }
    const levelDelta = incoming.player.level - previous.player.level;
    if (levelDelta >= 10) {
      anomalies.push({
        code: "large_level_jump",
        severity: "critical",
        message: `Tăng đột biến +${levelDelta} cấp trong một lần lưu save (${previous.player.level} -> ${incoming.player.level}).`,
        metadata: { previousLevel: previous.player.level, nextLevel: incoming.player.level, levelDelta },
      });
    }
  }

  return anomalies;
}
