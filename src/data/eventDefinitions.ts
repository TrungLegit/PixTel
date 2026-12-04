import { DEFAULT_EVENT_CURRENCY_ID, getEventOrBaseItem } from "./eventItems";

export const EVENT_ACTION_KINDS = [
  "kill_enemies",
  "defeat_boss",
  "mine_resources",
  "trigger_reactions",
  "complete_coop",
] as const;

export type EventActionKind = (typeof EVENT_ACTION_KINDS)[number];

export interface EventRewardItemSpec {
  defId: string;
  qty: number;
}

export interface GameEventTaskDef {
  id: string;
  title: string;
  description?: string;
  actionKind: EventActionKind;
  targetCount: number;
  rewardPoints: number;
  rewardCurrency: number;
  rewardGold?: number;
  rewardItems?: EventRewardItemSpec[];
}

export interface GameEventMilestoneRewards {
  gold?: number;
  currency?: number;
  items?: EventRewardItemSpec[];
}

export interface GameEventMilestoneDef {
  id: string;
  title: string;
  pointsRequired: number;
  rewards: GameEventMilestoneRewards;
}

export interface GameEventShopOfferDef {
  offerId: string;
  itemId: string;
  qty: number;
  cost: number;
  purchaseLimitPerUser: number;
  globalStockLimit?: number;
  minLevel?: number;
}

export interface GameEventDefinition {
  id: string;
  title: string;
  subtitle: string;
  bannerColor: string;
  startsAt: string;
  endsAt: string;
  enabled: boolean;
  currencyId: string;
  currencyName: string;
  tasks: GameEventTaskDef[];
  milestones: GameEventMilestoneDef[];
  shopItems: GameEventShopOfferDef[];
}

export interface PlayerEventProgressState {
  eventId: string;
  userId: string;
  actionCounts: Partial<Record<EventActionKind, number>>;
  points: number;
  currencyBalance: number;
  claimedTaskIds: string[];
  claimedMilestoneIds: string[];
  shopPurchaseCounts: Record<string, number>;
  updatedAt: string;
}

export interface ActiveEventTaskView extends GameEventTaskDef {
  currentCount: number;
  claimed: boolean;
  canClaim: boolean;
}

export interface ActiveEventMilestoneView extends GameEventMilestoneDef {
  claimed: boolean;
  canClaim: boolean;
}

export interface ActiveEventShopOfferView extends GameEventShopOfferDef {
  purchasedByUser: number;
  remainingUserQuota: number;
  globalPurchased: number;
  remainingGlobalStock: number | null;
}

export interface ActiveEventView {
  id: string;
  title: string;
  subtitle: string;
  bannerColor: string;
  startsAt: string;
  endsAt: string;
  enabled: boolean;
  currencyId: string;
  currencyName: string;
  serverNow: string;
  points: number;
  currencyBalance: number;
  tasks: ActiveEventTaskView[];
  milestones: ActiveEventMilestoneView[];
  shopItems: ActiveEventShopOfferView[];
}

export interface EventRewardAttachmentItem {
  defId: string;
  qty: number;
  enhanceLevel?: number;
}

export interface EventRewardDeliverySummary {
  deliveredVia: "bag" | "mailbox" | "hybrid";
  mailId?: string;
  bagAddedItems: EventRewardAttachmentItem[];
  mailboxItems: EventRewardAttachmentItem[];
  goldDelivered: number;
}

export interface EventClaimResponse {
  eventId: string;
  claimKind: "task" | "milestone";
  targetId: string;
  grantedPoints: number;
  grantedCurrency: number;
  grantedGold: number;
  grantedItems: EventRewardAttachmentItem[];
  delivery: EventRewardDeliverySummary;
  progress: PlayerEventProgressState;
}

export interface EventShopBuyResponse {
  eventId: string;
  offerId: string;
  itemId: string;
  quantityBought: number;
  grantedQty: number;
  costPaid: number;
  delivery: EventRewardDeliverySummary;
  progress: PlayerEventProgressState;
  shopStockCounts: Record<string, number>;
}

export interface AdminEventRecord {
  definition: GameEventDefinition;
  shopStockCounts: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

export interface EventAuditLogEntry {
  id: string;
  eventId: string;
  userId: string | null;
  logKind:
    | "action"
    | "claim_task"
    | "claim_milestone"
    | "buy_shop"
    | "rollback_claim"
    | "rollback_buy"
    | "admin_upsert"
    | "admin_toggle";
  refId: string;
  delta: number;
  meta: Record<string, unknown>;
  createdAt: string;
}

export type EventValidationResult =
  | { ok: true; value: GameEventDefinition }
  | { ok: false; errors: string[] };

const EVENT_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{2,63}$/;
const SUB_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const CURRENCY_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{1,47}$/;
const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const ISO_PREFIX_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const VALID_ACTION_SET = new Set<string>(EVENT_ACTION_KINDS);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isFiniteInt(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}

function validateRewardItems(
  rawItems: unknown,
  path: string,
  errors: string[]
): EventRewardItemSpec[] {
  if (rawItems === undefined) return [];
  if (!Array.isArray(rawItems)) {
    errors.push(`${path} phải là mảng vật phẩm.`);
    return [];
  }
  if (rawItems.length > 16) {
    errors.push(`${path} không được vượt quá 16 vật phẩm.`);
    return [];
  }
  const out: EventRewardItemSpec[] = [];
  for (let i = 0; i < rawItems.length; i++) {
    const entry = rawItems[i];
    const itemPath = `${path}[${i}]`;
    if (!isPlainRecord(entry)) {
      errors.push(`${itemPath} phải là object { defId, qty }.`);
      continue;
    }
    const defId = typeof entry.defId === "string" ? entry.defId.trim() : "";
    const def = defId ? getEventOrBaseItem(defId) : undefined;
    if (!def) {
      errors.push(`${itemPath}.defId "${defId}" không tồn tại trong danh mục vật phẩm.`);
      continue;
    }
    const maxQty = def.category === "equipment" ? 20 : 9999;
    if (!isFiniteInt(entry.qty, 1, maxQty)) {
      errors.push(`${itemPath}.qty phải là số nguyên trong khoảng 1..${maxQty}.`);
      continue;
    }
    out.push({ defId: def.id, qty: entry.qty });
  }
  return out;
}

/**
 * Kiểm tra nghiêm ngặt cấu trúc JSON sự kiện từ Admin trước khi lưu DB / bộ nhớ.
 */
export function validateEventDefinitionJson(raw: unknown): EventValidationResult {
  const errors: string[] = [];
  let parsed: unknown = raw;

  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) {
      return { ok: false, errors: ["JSON sự kiện không được để trống."] };
    }
    if (trimmed.length > 128_000) {
      return { ok: false, errors: ["JSON sự kiện vượt quá giới hạn 128 KB."] };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { ok: false, errors: ["JSON sự kiện không đúng cú pháp."] };
    }
  }

  if (!isPlainRecord(parsed)) {
    return { ok: false, errors: ["Payload sự kiện phải là JSON object hợp lệ."] };
  }

  const id = typeof parsed.id === "string" ? parsed.id.trim() : "";
  if (!EVENT_ID_PATTERN.test(id)) {
    errors.push("id sự kiện phải khớp /^[a-z0-9][a-z0-9_-]{2,63}$/.");
  }

  const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
  if (title.length < 2 || title.length > 120) {
    errors.push("title phải có độ dài 2–120 ký tự.");
  }

  const subtitle = typeof parsed.subtitle === "string" ? parsed.subtitle.trim() : "";
  if (subtitle.length < 1 || subtitle.length > 280) {
    errors.push("subtitle phải có độ dài 1–280 ký tự.");
  }

  const bannerColor = typeof parsed.bannerColor === "string" ? parsed.bannerColor.trim() : "";
  if (!HEX_COLOR_PATTERN.test(bannerColor)) {
    errors.push("bannerColor phải là mã màu hex hợp lệ (vd: #ff66c4).");
  }

  const startsAtRaw = typeof parsed.startsAt === "string" ? parsed.startsAt.trim() : "";
  const endsAtRaw = typeof parsed.endsAt === "string" ? parsed.endsAt.trim() : "";
  const startsMs = ISO_PREFIX_PATTERN.test(startsAtRaw) ? Date.parse(startsAtRaw) : Number.NaN;
  const endsMs = ISO_PREFIX_PATTERN.test(endsAtRaw) ? Date.parse(endsAtRaw) : Number.NaN;
  if (!Number.isFinite(startsMs)) {
    errors.push("startsAt phải là chuỗi thời gian ISO-8601 hợp lệ.");
  }
  if (!Number.isFinite(endsMs)) {
    errors.push("endsAt phải là chuỗi thời gian ISO-8601 hợp lệ.");
  }
  if (Number.isFinite(startsMs) && Number.isFinite(endsMs) && endsMs <= startsMs) {
    errors.push("endsAt phải lớn hơn startsAt.");
  }

  if (typeof parsed.enabled !== "boolean") {
    errors.push("enabled phải là giá trị boolean.");
  }

  const currencyName = typeof parsed.currencyName === "string" ? parsed.currencyName.trim() : "";
  if (currencyName.length < 2 || currencyName.length > 64) {
    errors.push("currencyName phải có độ dài 2–64 ký tự.");
  }

  let currencyId = DEFAULT_EVENT_CURRENCY_ID;
  if (parsed.currencyId !== undefined) {
    if (typeof parsed.currencyId !== "string" || !CURRENCY_ID_PATTERN.test(parsed.currencyId.trim())) {
      errors.push("currencyId không hợp lệ.");
    } else {
      currencyId = parsed.currencyId.trim();
    }
  }

  const tasks: GameEventTaskDef[] = [];
  if (!Array.isArray(parsed.tasks) || parsed.tasks.length === 0 || parsed.tasks.length > 32) {
    errors.push("tasks phải là mảng gồm 1–32 nhiệm vụ.");
  } else {
    const seenTaskIds = new Set<string>();
    for (let i = 0; i < parsed.tasks.length; i++) {
      const t = parsed.tasks[i];
      const path = `tasks[${i}]`;
      if (!isPlainRecord(t)) {
        errors.push(`${path} phải là object.`);
        continue;
      }
      const taskId = typeof t.id === "string" ? t.id.trim() : "";
      if (!SUB_ID_PATTERN.test(taskId)) {
        errors.push(`${path}.id không hợp lệ.`);
      } else if (seenTaskIds.has(taskId)) {
        errors.push(`${path}.id "${taskId}" bị trùng lặp.`);
      } else {
        seenTaskIds.add(taskId);
      }

      const taskTitle = typeof t.title === "string" ? t.title.trim() : "";
      if (taskTitle.length < 2 || taskTitle.length > 120) {
        errors.push(`${path}.title phải có độ dài 2–120 ký tự.`);
      }

      let description: string | undefined;
      if (t.description !== undefined) {
        if (typeof t.description !== "string" || t.description.trim().length > 240) {
          errors.push(`${path}.description tối đa 240 ký tự.`);
        } else {
          description = t.description.trim();
        }
      }

      const actionKind = typeof t.actionKind === "string" ? t.actionKind.trim() : "";
      if (!VALID_ACTION_SET.has(actionKind)) {
        errors.push(`${path}.actionKind "${actionKind}" không hợp lệ.`);
      }

      if (!isFiniteInt(t.targetCount, 1, 1_000_000)) {
        errors.push(`${path}.targetCount phải là số nguyên 1..1000000.`);
      }
      if (!isFiniteInt(t.rewardPoints, 0, 100_000)) {
        errors.push(`${path}.rewardPoints phải là số nguyên 0..100000.`);
      }
      if (!isFiniteInt(t.rewardCurrency, 0, 100_000)) {
        errors.push(`${path}.rewardCurrency phải là số nguyên 0..100000.`);
      }

      let rewardGold = 0;
      if (t.rewardGold !== undefined) {
        if (!isFiniteInt(t.rewardGold, 0, 10_000_000)) {
          errors.push(`${path}.rewardGold phải là số nguyên 0..10000000.`);
        } else {
          rewardGold = t.rewardGold;
        }
      }

      const rewardItems = validateRewardItems(t.rewardItems, `${path}.rewardItems`, errors);

      if (
        (t.rewardPoints as number) === 0 &&
        (t.rewardCurrency as number) === 0 &&
        rewardGold === 0 &&
        rewardItems.length === 0
      ) {
        errors.push(`${path} phải có ít nhất một phần thưởng.`);
      }

      if (errors.length === 0) {
        tasks.push({
          id: taskId,
          title: taskTitle,
          ...(description ? { description } : {}),
          actionKind: actionKind as EventActionKind,
          targetCount: t.targetCount as number,
          rewardPoints: t.rewardPoints as number,
          rewardCurrency: t.rewardCurrency as number,
          ...(rewardGold > 0 ? { rewardGold } : {}),
          ...(rewardItems.length > 0 ? { rewardItems } : {}),
        });
      }
    }
  }

  const milestones: GameEventMilestoneDef[] = [];
  if (!Array.isArray(parsed.milestones) || parsed.milestones.length > 32) {
    errors.push("milestones phải là mảng tối đa 32 mốc.");
  } else {
    const seenMilestoneIds = new Set<string>();
    const seenPoints = new Set<number>();
    for (let i = 0; i < parsed.milestones.length; i++) {
      const m = parsed.milestones[i];
      const path = `milestones[${i}]`;
      if (!isPlainRecord(m)) {
        errors.push(`${path} phải là object.`);
        continue;
      }
      const msId = typeof m.id === "string" ? m.id.trim() : "";
      if (!SUB_ID_PATTERN.test(msId)) {
        errors.push(`${path}.id không hợp lệ.`);
      } else if (seenMilestoneIds.has(msId)) {
        errors.push(`${path}.id "${msId}" bị trùng lặp.`);
      } else {
        seenMilestoneIds.add(msId);
      }

      const msTitle = typeof m.title === "string" ? m.title.trim() : "";
      if (msTitle.length < 2 || msTitle.length > 120) {
        errors.push(`${path}.title phải có độ dài 2–120 ký tự.`);
      }

      if (!isFiniteInt(m.pointsRequired, 1, 1_000_000)) {
        errors.push(`${path}.pointsRequired phải là số nguyên 1..1000000.`);
      } else if (seenPoints.has(m.pointsRequired)) {
        errors.push(`${path}.pointsRequired (${m.pointsRequired}) bị trùng lặp.`);
      } else {
        seenPoints.add(m.pointsRequired);
      }

      if (!isPlainRecord(m.rewards)) {
        errors.push(`${path}.rewards phải là object.`);
        continue;
      }

      let gold = 0;
      if (m.rewards.gold !== undefined) {
        if (!isFiniteInt(m.rewards.gold, 0, 10_000_000)) {
          errors.push(`${path}.rewards.gold không hợp lệ.`);
        } else {
          gold = m.rewards.gold;
        }
      }

      let currency = 0;
      if (m.rewards.currency !== undefined) {
        if (!isFiniteInt(m.rewards.currency, 0, 100_000)) {
          errors.push(`${path}.rewards.currency không hợp lệ.`);
        } else {
          currency = m.rewards.currency;
        }
      }

      const items = validateRewardItems(m.rewards.items, `${path}.rewards.items`, errors);
      if (gold === 0 && currency === 0 && items.length === 0) {
        errors.push(`${path}.rewards phải có ít nhất vàng, tiền tệ sự kiện hoặc vật phẩm.`);
      }

      if (errors.length === 0) {
        milestones.push({
          id: msId,
          title: msTitle,
          pointsRequired: m.pointsRequired as number,
          rewards: {
            ...(gold > 0 ? { gold } : {}),
            ...(currency > 0 ? { currency } : {}),
            ...(items.length > 0 ? { items } : {}),
          },
        });
      }
    }
  }

  const shopItems: GameEventShopOfferDef[] = [];
  if (!Array.isArray(parsed.shopItems) || parsed.shopItems.length > 64) {
    errors.push("shopItems phải là mảng tối đa 64 mặt hàng.");
  } else {
    const seenOfferIds = new Set<string>();
    for (let i = 0; i < parsed.shopItems.length; i++) {
      const s = parsed.shopItems[i];
      const path = `shopItems[${i}]`;
      if (!isPlainRecord(s)) {
        errors.push(`${path} phải là object.`);
        continue;
      }
      const offerId = typeof s.offerId === "string" ? s.offerId.trim() : "";
      if (!SUB_ID_PATTERN.test(offerId)) {
        errors.push(`${path}.offerId không hợp lệ.`);
      } else if (seenOfferIds.has(offerId)) {
        errors.push(`${path}.offerId "${offerId}" bị trùng lặp.`);
      } else {
        seenOfferIds.add(offerId);
      }

      const itemId = typeof s.itemId === "string" ? s.itemId.trim() : "";
      const itemDef = itemId ? getEventOrBaseItem(itemId) : undefined;
      if (!itemDef) {
        errors.push(`${path}.itemId "${itemId}" không tồn tại trong danh mục vật phẩm.`);
      }
      const maxQty = itemDef?.category === "equipment" ? 10 : 9999;
      if (!isFiniteInt(s.qty, 1, maxQty)) {
        errors.push(`${path}.qty phải là số nguyên 1..${maxQty}.`);
      }
      if (!isFiniteInt(s.cost, 1, 1_000_000)) {
        errors.push(`${path}.cost phải là số nguyên 1..1000000.`);
      }
      if (!isFiniteInt(s.purchaseLimitPerUser, 1, 10_000)) {
        errors.push(`${path}.purchaseLimitPerUser phải là số nguyên 1..10000.`);
      }

      let globalStockLimit: number | undefined;
      if (s.globalStockLimit !== undefined) {
        if (!isFiniteInt(s.globalStockLimit, 1, 1_000_000)) {
          errors.push(`${path}.globalStockLimit phải là số nguyên 1..1000000.`);
        } else {
          globalStockLimit = s.globalStockLimit;
        }
      }

      let minLevel: number | undefined;
      if (s.minLevel !== undefined) {
        if (!isFiniteInt(s.minLevel, 1, 100)) {
          errors.push(`${path}.minLevel phải là số nguyên 1..100.`);
        } else {
          minLevel = s.minLevel;
        }
      }

      if (errors.length === 0 && itemDef) {
        shopItems.push({
          offerId,
          itemId: itemDef.id,
          qty: s.qty as number,
          cost: s.cost as number,
          purchaseLimitPerUser: s.purchaseLimitPerUser as number,
          ...(globalStockLimit !== undefined ? { globalStockLimit } : {}),
          ...(minLevel !== undefined ? { minLevel } : {}),
        });
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  milestones.sort((a, b) => a.pointsRequired - b.pointsRequired);

  return {
    ok: true,
    value: {
      id,
      title,
      subtitle,
      bannerColor,
      startsAt: new Date(startsMs).toISOString(),
      endsAt: new Date(endsMs).toISOString(),
      enabled: parsed.enabled as boolean,
      currencyId,
      currencyName,
      tasks,
      milestones,
      shopItems,
    },
  };
}

export function parseEventDefinitionJson(raw: unknown): GameEventDefinition {
  const result = validateEventDefinitionJson(raw);
  if (!result.ok) {
    throw new Error(result.errors.join(" "));
  }
  return result.value;
}

/**
 * Sự kiện mẫu hoàn chỉnh: "Lễ Hội Sắc Quang Rực Rỡ"
 * - 4 nhiệm vụ đếm tiến độ từ máy chủ (server-counted)
 * - 4 mốc thưởng điểm sự kiện
 * - 4 mặt hàng Cửa Hàng Sự Kiện (kết hợp vật phẩm độc quyền sự kiện & vật phẩm ITEMS chuẩn)
 */
export const SAMPLE_FESTIVAL_EVENT: GameEventDefinition = {
  id: "ev_chroma_festival_2026",
  title: "Lễ Hội Sắc Quang Rực Rỡ",
  subtitle:
    "Hoàn thành nhiệm vụ thực chiến, tích lũy Điểm Sắc Quang và thu thập Cánh Hoa Sắc Quang để đổi trang bị giới hạn!",
  bannerColor: "#ff66c4",
  startsAt: "2026-12-01T00:00:00+07:00",
  endsAt: "2026-12-31T23:59:59+07:00",
  enabled: true,
  currencyId: DEFAULT_EVENT_CURRENCY_ID,
  currencyName: "Cánh Hoa Sắc Quang",
  tasks: [
    {
      id: "task_festival_hunt",
      title: "Thanh Tẩy Nhiễu Trắng",
      description: "Tiêu diệt 30 quái vật trong các bản đồ chiến đấu.",
      actionKind: "kill_enemies",
      targetCount: 30,
      rewardPoints: 150,
      rewardCurrency: 80,
      rewardGold: 150,
    },
    {
      id: "task_festival_mine",
      title: "Thu Hoạch Khoáng Sắc",
      description: "Khai thác 15 mỏ tinh thể hoặc quặng nguyên tố.",
      actionKind: "mine_resources",
      targetCount: 15,
      rewardPoints: 150,
      rewardCurrency: 70,
      rewardItems: [{ defId: "mat_prism_shard", qty: 5 }],
    },
    {
      id: "task_festival_reaction",
      title: "Cộng Hưởng Thất Sắc",
      description: "Kích hoạt 20 Phản Ứng Nguyên Tố trong giao tranh.",
      actionKind: "trigger_reactions",
      targetCount: 20,
      rewardPoints: 200,
      rewardCurrency: 100,
      rewardItems: [{ defId: "ev_festival_elixir", qty: 1 }],
    },
    {
      id: "task_festival_boss",
      title: "Hạ Gục Thủ Lĩnh Lễ Hội",
      description: "Đánh bại 3 Boss vùng đất hoặc Boss Thế Giới.",
      actionKind: "defeat_boss",
      targetCount: 3,
      rewardPoints: 300,
      rewardCurrency: 150,
      rewardGold: 400,
    },
  ],
  milestones: [
    {
      id: "ms_festival_150",
      title: "Mốc I · Khởi Sắc Lễ Hội",
      pointsRequired: 150,
      rewards: {
        gold: 200,
        currency: 40,
        items: [{ defId: "pot_hp_greater", qty: 3 }],
      },
    },
    {
      id: "ms_festival_300",
      title: "Mốc II · Ánh Sáng Cộng Hưởng",
      pointsRequired: 300,
      rewards: {
        gold: 350,
        currency: 60,
        items: [{ defId: "mat_pigment_chroma", qty: 2 }],
      },
    },
    {
      id: "ms_festival_500",
      title: "Mốc III · Hào Quang Bảy Sắc",
      pointsRequired: 500,
      rewards: {
        gold: 600,
        currency: 90,
        items: [{ defId: "ev_festival_elixir", qty: 2 }],
      },
    },
    {
      id: "ms_festival_800",
      title: "Mốc IV · Vương Miện Sắc Quang",
      pointsRequired: 800,
      rewards: {
        gold: 1000,
        currency: 120,
        items: [{ defId: "ev_starlight_crest", qty: 1 }],
      },
    },
  ],
  shopItems: [
    {
      offerId: "offer_festival_elixir",
      itemId: "ev_festival_elixir",
      qty: 1,
      cost: 35,
      purchaseLimitPerUser: 5,
    },
    {
      offerId: "offer_prism_lantern",
      itemId: "ev_prism_lantern",
      qty: 1,
      cost: 120,
      purchaseLimitPerUser: 1,
    },
    {
      offerId: "offer_chroma_banner_blade",
      itemId: "ev_chroma_banner_blade",
      qty: 1,
      cost: 220,
      purchaseLimitPerUser: 1,
      minLevel: 5,
    },
    {
      offerId: "offer_void_prism",
      itemId: "mat_void_prism",
      qty: 1,
      cost: 90,
      purchaseLimitPerUser: 3,
      globalStockLimit: 250,
    },
  ],
};
