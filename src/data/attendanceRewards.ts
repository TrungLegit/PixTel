import { ITEMS, canClassEquip } from "./items";
import type { ClassId, Rarity } from "./types";

/** Fixed UTC+7 offset in milliseconds (Asia/Ho_Chi_Minh, no DST). */
export const UTC7_OFFSET_MS = 7 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const ATTENDANCE_CYCLE_ID = "beginner_7d" as const;
export const ATTENDANCE_TOTAL_DAYS = 7 as const;
export const ATTENDANCE_CATCHUP_COST_GOLD = 50 as const;
export const ATTENDANCE_MAX_CATCHUP_DAYS = 6 as const;
export const ATTENDANCE_MAIL_EXPIRY_DAYS = 30 as const;

export const VALID_ATTENDANCE_CLASSES: readonly ClassId[] = [
  "prism_knight",
  "chroma_mage",
  "bit_rogue",
  "pixel_tinker",
  "chroma_ranger",
] as const;

export type AttendanceClaimKind = "daily" | "catchup";

export type AttendanceDayStatusKind =
  | "claimed"
  | "available"
  | "catchup_available"
  | "locked_future";

export interface AttendanceRewardItem {
  defId: string;
  qty: number;
  enhanceLevel?: number;
}

export interface AttendanceDayRewardDef {
  dayIndex: number;
  title: string;
  subtitle: string;
  isMilestone: boolean;
  highlightRarity: Rarity;
  gold: number;
  baseItems: AttendanceRewardItem[];
  classItems?: Record<ClassId, AttendanceRewardItem[]>;
}

export interface ResolvedAttendanceReward {
  dayIndex: number;
  title: string;
  subtitle: string;
  isMilestone: boolean;
  highlightRarity: Rarity;
  gold: number;
  items: AttendanceRewardItem[];
}

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Returns the canonical `YYYY-MM-DD` calendar date in UTC+7 (`Asia/Ho_Chi_Minh`)
 * derived strictly from an epoch millisecond timestamp.
 */
export function getUtcPlus7DateKey(nowMs: number = Date.now()): string {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const shifted = new Date(safeMs + UTC7_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a strict `YYYY-MM-DD` date key into UTC-midnight milliseconds for integer day math.
 * Throws if the string is malformed or represents a non-existent calendar date.
 */
export function parseUtcPlus7DateKeyToUtcMidnightMs(dateKey: string): number {
  const match = DATE_KEY_PATTERN.exec(dateKey.trim());
  if (!match) {
    throw new Error(`Invalid UTC+7 date key: "${dateKey}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Non-existent UTC+7 calendar date: "${dateKey}".`);
  }
  return utcMs;
}

/**
 * Normalizes an ISO timestamp, `YYYY-MM-DD` UTC+7 date key, or epoch ms to its UTC+7 `YYYY-MM-DD` key.
 */
export function normalizeToUtcPlus7DateKey(fromIsoOrMs: string | number): string {
  if (typeof fromIsoOrMs === "number") {
    if (!Number.isFinite(fromIsoOrMs)) {
      throw new Error("Invalid timestamp number for UTC+7 conversion.");
    }
    return getUtcPlus7DateKey(fromIsoOrMs);
  }
  if (typeof fromIsoOrMs === "string") {
    const trimmed = fromIsoOrMs.trim();
    if (DATE_KEY_PATTERN.test(trimmed)) {
      parseUtcPlus7DateKeyToUtcMidnightMs(trimmed);
      return trimmed;
    }
    const parsedMs = Date.parse(trimmed);
    if (!Number.isFinite(parsedMs)) {
      throw new Error(`Invalid ISO timestamp for UTC+7 conversion: "${fromIsoOrMs}".`);
    }
    return getUtcPlus7DateKey(parsedMs);
  }
  throw new Error("Unsupported date input for UTC+7 conversion.");
}

/**
 * Computes the signed UTC+7 calendar day difference (`toDateKey - fromDateKey`).
 * Example: `2026-12-04T16:59:00Z` (23:59 UTC+7) -> `2026-12-04T17:01:00Z` (00:01 UTC+7) returns `1`.
 */
export function diffUtcPlus7Days(fromIsoOrMs: string | number, toMs: number = Date.now()): number {
  const fromKey = normalizeToUtcPlus7DateKey(fromIsoOrMs);
  const toKey = getUtcPlus7DateKey(toMs);
  const fromMidnight = parseUtcPlus7DateKeyToUtcMidnightMs(fromKey);
  const toMidnight = parseUtcPlus7DateKeyToUtcMidnightMs(toKey);
  return Math.round((toMidnight - fromMidnight) / MS_PER_DAY);
}

/**
 * Computes the exact epoch ms and ISO timestamp of the next UTC+7 midnight rollover.
 */
export function getUtcPlus7NextMidnightMs(nowMs: number = Date.now()): number {
  const todayKey = getUtcPlus7DateKey(nowMs);
  const todayUtcMidnightInShifted = parseUtcPlus7DateKeyToUtcMidnightMs(todayKey);
  const nextUtcMidnightInShifted = todayUtcMidnightInShifted + MS_PER_DAY;
  return nextUtcMidnightInShifted - UTC7_OFFSET_MS;
}

export function msUntilUtcPlus7Midnight(nowMs: number = Date.now()): number {
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  return Math.max(0, getUtcPlus7NextMidnightMs(safeNow) - safeNow);
}

/**
 * Escalating 7-Day Beginner Attendance rewards.
 * Every `defId` is verified against `ITEMS` and class equipment is matched to `ClassId`.
 */
export const ATTENDANCE_7_DAY_REWARDS: readonly AttendanceDayRewardDef[] = [
  {
    dayIndex: 1,
    title: "Khởi Hành Tân Thủ",
    subtitle: "Hành trang hồi phục ngày đầu tại Thị Trấn Khởi Nguyên",
    isMilestone: false,
    highlightRarity: "common",
    gold: 100,
    baseItems: [
      { defId: "pot_hp_small", qty: 5 },
      { defId: "pot_stamina_minor", qty: 3 },
    ],
  },
  {
    dayIndex: 2,
    title: "Hành Trang Lăng Kính",
    subtitle: "Nguyên liệu tôi luyện & bình thuốc tăng tốc khám phá",
    isMilestone: false,
    highlightRarity: "uncommon",
    gold: 150,
    baseItems: [
      { defId: "mat_prism_shard", qty: 8 },
      { defId: "pot_hp", qty: 3 },
      { defId: "pot_stamina", qty: 2 },
    ],
  },
  {
    dayIndex: 3,
    title: "Vũ Khí Đồng Hành",
    subtitle: "Mốc 3 ngày: Vũ khí Thảo Nguyên +1 đúng hệ Class!",
    isMilestone: true,
    highlightRarity: "uncommon",
    gold: 250,
    baseItems: [
      { defId: "mat_prism_shard", qty: 12 },
      { defId: "pot_hp", qty: 4 },
    ],
    classItems: {
      prism_knight: [{ defId: "wpn_meadow_edge", qty: 1, enhanceLevel: 1 }],
      chroma_mage: [{ defId: "wpn_meadow_wand", qty: 1, enhanceLevel: 1 }],
      bit_rogue: [{ defId: "wpn_leaf_daggers", qty: 1, enhanceLevel: 1 }],
      pixel_tinker: [{ defId: "wpn_volt_blaster", qty: 1, enhanceLevel: 1 }],
      chroma_ranger: [{ defId: "wpn_emerald_recurve", qty: 1, enhanceLevel: 1 }],
    },
  },
  {
    dayIndex: 4,
    title: "Tôi Luyện Sắc Tố",
    subtitle: "Tích trữ Mảnh Lăng Kính & Tinh Thể Thạch Anh",
    isMilestone: false,
    highlightRarity: "rare",
    gold: 350,
    baseItems: [
      { defId: "mat_prism_shard", qty: 18 },
      { defId: "mat_quartz_shard", qty: 4 },
      { defId: "pot_stamina", qty: 4 },
    ],
  },
  {
    dayIndex: 5,
    title: "Giáp Hộ Thân Thảo Nguyên",
    subtitle: "Áo Giáp Lá Ngọc +2 & Dược phẩm tăng sức bền",
    isMilestone: false,
    highlightRarity: "uncommon",
    gold: 450,
    baseItems: [
      { defId: "arm_meadow_mail", qty: 1, enhanceLevel: 2 },
      { defId: "pot_hp_greater", qty: 3 },
      { defId: "pot_stamina", qty: 3 },
    ],
  },
  {
    dayIndex: 6,
    title: "Chìa Khóa Đột Phá",
    subtitle: "Chìa Rương Mùa Xuân mở kho báu + Dược Phẩm Quang Phổ",
    isMilestone: false,
    highlightRarity: "rare",
    gold: 600,
    baseItems: [
      { defId: "key_season_spring", qty: 1 },
      { defId: "mat_prism_shard", qty: 25 },
      { defId: "pot_tonic", qty: 3 },
    ],
  },
  {
    dayIndex: 7,
    title: "Chiến Binh Thất Sắc",
    subtitle: "Đại Mốc Ngày 7: Vũ Khí Sử Thi theo Class + Giáp Thạch Anh +2!",
    isMilestone: true,
    highlightRarity: "epic",
    gold: 1000,
    baseItems: [
      { defId: "arm_quartz_plate", qty: 1, enhanceLevel: 2 },
      { defId: "mat_prism_shard", qty: 35 },
      { defId: "pot_hp_greater", qty: 5 },
      { defId: "pot_stamina", qty: 5 },
    ],
    classItems: {
      prism_knight: [{ defId: "wpn_amber_fury", qty: 1, enhanceLevel: 0 }],
      chroma_mage: [{ defId: "wpn_amber_staff", qty: 1, enhanceLevel: 0 }],
      bit_rogue: [{ defId: "wpn_magma_fangs", qty: 1, enhanceLevel: 0 }],
      pixel_tinker: [{ defId: "wpn_thermal_repeater", qty: 1, enhanceLevel: 0 }],
      chroma_ranger: [{ defId: "wpn_blaze_elem_bow", qty: 1, enhanceLevel: 0 }],
    },
  },
];

export function isValidAttendanceClassId(value: unknown): value is ClassId {
  return typeof value === "string" && (VALID_ATTENDANCE_CLASSES as readonly string[]).includes(value);
}

/**
 * Resolves the concrete, server-validated rewards for a given day (1..7) and player class.
 * Verifies every item `defId` exists in `ITEMS` and equipment rewards match `classId`.
 */
export function resolveAttendanceDayReward(
  dayIndex: number,
  classId: ClassId
): ResolvedAttendanceReward {
  if (!Number.isInteger(dayIndex) || dayIndex < 1 || dayIndex > ATTENDANCE_TOTAL_DAYS) {
    throw new Error(`Invalid attendance dayIndex: ${dayIndex}. Must be 1..${ATTENDANCE_TOTAL_DAYS}.`);
  }
  if (!isValidAttendanceClassId(classId)) {
    throw new Error(`Invalid classId for attendance reward: ${String(classId)}.`);
  }
  const def = ATTENDANCE_7_DAY_REWARDS.find((entry) => entry.dayIndex === dayIndex);
  if (!def) {
    throw new Error(`Missing attendance reward definition for day ${dayIndex}.`);
  }

  const combined: AttendanceRewardItem[] = [
    ...(def.classItems?.[classId] ?? []),
    ...def.baseItems,
  ].map((item) => {
    const itemDef = ITEMS[item.defId];
    if (!itemDef) {
      throw new Error(`Attendance reward references unknown item "${item.defId}" on day ${dayIndex}.`);
    }
    if (itemDef.category === "equipment" && !canClassEquip(itemDef, classId)) {
      throw new Error(
        `Attendance reward item "${item.defId}" on day ${dayIndex} is not equippable by "${classId}".`
      );
    }
    return {
      defId: item.defId,
      qty: Math.max(1, Math.floor(item.qty)),
      ...(itemDef.category === "equipment"
        ? { enhanceLevel: Math.max(0, Math.min(10, Math.floor(item.enhanceLevel ?? 0))) }
        : {}),
    };
  });

  return {
    dayIndex: def.dayIndex,
    title: def.title,
    subtitle: def.subtitle,
    isMilestone: def.isMilestone,
    highlightRarity: def.highlightRarity,
    gold: Math.max(0, Math.floor(def.gold)),
    items: combined,
  };
}
