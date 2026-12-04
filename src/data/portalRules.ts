import type { MapId } from "./types";

export interface PortalCostItem {
  itemId: string;
  qty: number;
}

export interface PortalStatThreshold {
  minCombatPower?: number;
  minDef?: number;
  minMaxHp?: number;
}

export interface PortalUnlockRule {
  portalId: string;
  fromMapId: MapId;
  toMapId: MapId;
  sealIndex?: number;
  title: string;
  minLevel: number;
  requiredDefeatedBossIds?: string[];
  requiredItems?: PortalCostItem[];
  minGold?: number;
  minStats?: PortalStatThreshold;
  consumesCostOnUnlock: boolean;
  alwaysCheckRequirements?: boolean;
}

export const PORTAL_UNLOCK_RULES: Readonly<Record<string, PortalUnlockRule>> = {
  town_to_meadow: {
    portalId: "town_to_meadow",
    fromMapId: "town",
    toMapId: "meadow",
    sealIndex: 1,
    title: "Phong Ấn I — Cổng Thảo Nguyên",
    minLevel: 2,
    requiredItems: [
      { itemId: "mat_glitch_core", qty: 3 },
      { itemId: "mat_iron_ore", qty: 2 },
    ],
    consumesCostOnUnlock: true,
  },
  meadow_to_beach: {
    portalId: "meadow_to_beach",
    fromMapId: "meadow",
    toMapId: "beach",
    sealIndex: 2,
    title: "Phong Ấn II — Cửa Biển San Hô",
    minLevel: 4,
    requiredDefeatedBossIds: ["boss_xing_warden"],
    requiredItems: [
      { itemId: "mat_warden_crest", qty: 1 },
      { itemId: "mat_ancient_sap", qty: 2 },
    ],
    consumesCostOnUnlock: true,
  },
  beach_to_quartz: {
    portalId: "beach_to_quartz",
    fromMapId: "beach",
    toMapId: "quartz",
    sealIndex: 3,
    title: "Phong Ấn III — Lối Rừng Thạch Anh",
    minLevel: 6,
    requiredItems: [
      { itemId: "mat_coral_pearl", qty: 2 },
      { itemId: "mat_tide_salt", qty: 3 },
    ],
    minGold: 150,
    consumesCostOnUnlock: true,
  },
  quartz_to_marsh: {
    portalId: "quartz_to_marsh",
    fromMapId: "quartz",
    toMapId: "marsh",
    sealIndex: 4,
    title: "Phong Ấn IV — Lối Đầm Lầy Mù Sương",
    minLevel: 8,
    requiredDefeatedBossIds: ["boss_blight_root"],
    requiredItems: [
      { itemId: "mat_elder_core", qty: 1 },
      { itemId: "mat_quartz_shard", qty: 4 },
      { itemId: "mat_prism_shard", qty: 2 },
    ],
    consumesCostOnUnlock: true,
  },
  marsh_to_amber: {
    portalId: "marsh_to_amber",
    fromMapId: "marsh",
    toMapId: "amber",
    sealIndex: 5,
    title: "Phong Ấn V — Cổng Hầm Mỏ Hổ Phách",
    minLevel: 11,
    requiredItems: [
      { itemId: "mat_marsh_lotus", qty: 2 },
      { itemId: "mat_marsh_peat", qty: 4 },
      { itemId: "mat_crystal_heart", qty: 1 },
    ],
    minGold: 400,
    consumesCostOnUnlock: true,
  },
  amber_to_volcano: {
    portalId: "amber_to_volcano",
    fromMapId: "amber",
    toMapId: "volcano",
    sealIndex: 6,
    title: "Phong Ấn VI — Cổng Núi Lửa Tro Đỏ",
    minLevel: 13,
    requiredDefeatedBossIds: ["boss_gilded_null"],
    requiredItems: [
      { itemId: "mat_amber_fang", qty: 1 },
      { itemId: "mat_eclipse_coal", qty: 3 },
      { itemId: "mat_amber_gem", qty: 4 },
    ],
    consumesCostOnUnlock: true,
  },
  volcano_to_ice_cave: {
    portalId: "volcano_to_ice_cave",
    fromMapId: "volcano",
    toMapId: "ice_cave",
    sealIndex: 7,
    title: "Phong Ấn VII — Lối Hang Băng Lam",
    minLevel: 15,
    requiredItems: [
      { itemId: "mat_magma_core", qty: 3 },
      { itemId: "mat_obsidian_shard", qty: 3 },
      { itemId: "mat_blood_shard", qty: 2 },
    ],
    minGold: 900,
    consumesCostOnUnlock: true,
  },
  ice_cave_to_ruins: {
    portalId: "ice_cave_to_ruins",
    fromMapId: "ice_cave",
    toMapId: "ruins",
    sealIndex: 8,
    title: "Phong Ấn VIII — Cánh Cổng Phế Tích Trắng",
    minLevel: 17,
    requiredDefeatedBossIds: ["boss_xing_warden", "boss_blight_root", "boss_gilded_null"],
    requiredItems: [
      { itemId: "mat_permafrost_core", qty: 2 },
      { itemId: "mat_frost_crystal", qty: 4 },
      { itemId: "mat_void_prism", qty: 1 },
    ],
    minGold: 1500,
    consumesCostOnUnlock: true,
  },
  town_to_dungeon: {
    portalId: "town_to_dungeon",
    fromMapId: "town",
    toMapId: "dungeon_sanctum",
    title: "Cổng Bí Cảnh Thử Thách — Đền Thờ Vô Sắc",
    minLevel: 10,
    minStats: {
      minCombatPower: 75,
      minDef: 35,
      minMaxHp: 480,
    },
    consumesCostOnUnlock: false,
    alwaysCheckRequirements: true,
  },
};

export interface PortalAccessCheckInput {
  portalId: string;
  playerLevel: number;
  gold: number;
  stats?: {
    atk: number;
    mag?: number;
    def: number;
    maxHp: number;
  };
  unlockedPortalIds?: Iterable<string>;
  defeatedBossIds?: Iterable<string>;
  getItemCount?: (itemId: string) => number;
  itemCounts?: Readonly<Record<string, number>>;
}

export interface PortalMissingItem {
  itemId: string;
  required: number;
  owned: number;
  shortfall: number;
}

export interface PortalAccessResult {
  portalId: string;
  allowed: boolean;
  alreadyUnlocked: boolean;
  requiresUnlockAction: boolean;
  consumesCostOnUnlock: boolean;
  rule: PortalUnlockRule | null;
  missingReasons: string[];
  missingLevel: number | null;
  missingBossIds: string[];
  missingItems: PortalMissingItem[];
  missingGold: number;
  failedStats: string[];
}

export function getPortalUnlockRule(portalId: string): PortalUnlockRule | null {
  if (!Object.prototype.hasOwnProperty.call(PORTAL_UNLOCK_RULES, portalId)) {
    return null;
  }
  return PORTAL_UNLOCK_RULES[portalId] ?? null;
}

export function evaluatePortalAccess(input: PortalAccessCheckInput): PortalAccessResult {
  const rule = getPortalUnlockRule(input.portalId);
  if (!rule) {
    return {
      portalId: input.portalId,
      allowed: true,
      alreadyUnlocked: true,
      requiresUnlockAction: false,
      consumesCostOnUnlock: false,
      rule: null,
      missingReasons: [],
      missingLevel: null,
      missingBossIds: [],
      missingItems: [],
      missingGold: 0,
      failedStats: [],
    };
  }

  const unlockedSet = new Set(input.unlockedPortalIds ?? []);
  const alreadyUnlocked = unlockedSet.has(rule.portalId);
  if (alreadyUnlocked && !rule.alwaysCheckRequirements) {
    return {
      portalId: rule.portalId,
      allowed: true,
      alreadyUnlocked: true,
      requiresUnlockAction: false,
      consumesCostOnUnlock: false,
      rule,
      missingReasons: [],
      missingLevel: null,
      missingBossIds: [],
      missingItems: [],
      missingGold: 0,
      failedStats: [],
    };
  }

  const missingReasons: string[] = [];
  let missingLevel: number | null = null;
  if (!Number.isFinite(input.playerLevel) || input.playerLevel < rule.minLevel) {
    missingLevel = Math.max(1, rule.minLevel - Math.floor(input.playerLevel || 0));
    missingReasons.push(`Cần đạt cấp ${rule.minLevel}`);
  }

  const defeatedSet = new Set(input.defeatedBossIds ?? []);
  const missingBossIds: string[] = [];
  for (const bossId of rule.requiredDefeatedBossIds ?? []) {
    if (!defeatedSet.has(bossId)) {
      missingBossIds.push(bossId);
      missingReasons.push(`Cần hạ Boss ${bossId}`);
    }
  }

  const missingItems: PortalMissingItem[] = [];
  for (const cost of rule.requiredItems ?? []) {
    const owned = Math.max(
      0,
      Math.floor(input.getItemCount?.(cost.itemId) ?? input.itemCounts?.[cost.itemId] ?? 0)
    );
    if (owned < cost.qty) {
      missingItems.push({
        itemId: cost.itemId,
        required: cost.qty,
        owned,
        shortfall: cost.qty - owned,
      });
      missingReasons.push(`Thiếu ${cost.itemId} (${owned}/${cost.qty})`);
    }
  }

  const reqGold = rule.minGold ?? 0;
  const curGold = Number.isFinite(input.gold) ? Math.floor(input.gold) : 0;
  const missingGold = Math.max(0, reqGold - curGold);
  if (missingGold > 0) {
    missingReasons.push(`Cần ${reqGold} Vàng`);
  }

  const failedStats: string[] = [];
  if (rule.minStats) {
    const combatPower = (input.stats?.atk ?? 0) + (input.stats?.mag ?? 0);
    const def = input.stats?.def ?? 0;
    const maxHp = input.stats?.maxHp ?? 0;
    if (rule.minStats.minCombatPower !== undefined && combatPower < rule.minStats.minCombatPower) {
      failedStats.push("combatPower");
      missingReasons.push(`Cần Lực Chiến (ATK+MAG) >= ${rule.minStats.minCombatPower}`);
    }
    if (rule.minStats.minDef !== undefined && def < rule.minStats.minDef) {
      failedStats.push("def");
      missingReasons.push(`Cần DEF >= ${rule.minStats.minDef}`);
    }
    if (rule.minStats.minMaxHp !== undefined && maxHp < rule.minStats.minMaxHp) {
      failedStats.push("maxHp");
      missingReasons.push(`Cần MaxHP >= ${rule.minStats.minMaxHp}`);
    }
  }

  const allowed = missingReasons.length === 0;
  return {
    portalId: rule.portalId,
    allowed,
    alreadyUnlocked,
    requiresUnlockAction: !alreadyUnlocked && rule.consumesCostOnUnlock,
    consumesCostOnUnlock: rule.consumesCostOnUnlock,
    rule,
    missingReasons,
    missingLevel,
    missingBossIds,
    missingItems,
    missingGold,
    failedStats,
  };
}

const PROGRESSIVE_SEAL_RULES: readonly PortalUnlockRule[] = Object.values(PORTAL_UNLOCK_RULES)
  .filter((r) => typeof r.sealIndex === "number")
  .sort((a, b) => (a.sealIndex ?? 0) - (b.sealIndex ?? 0));

export function inferUnlockedPortalsFromDiscoveredMaps(
  discoveredMapIds: Iterable<MapId>,
  defeatedBossIds?: Iterable<string>
): string[] {
  const discovered = new Set(discoveredMapIds);
  const defeated = new Set(defeatedBossIds ?? []);

  let maxSealIndex = 0;
  for (const rule of PROGRESSIVE_SEAL_RULES) {
    if (discovered.has(rule.toMapId)) {
      maxSealIndex = Math.max(maxSealIndex, rule.sealIndex ?? 0);
    }
  }
  if (defeated.has("boss_xing_warden")) maxSealIndex = Math.max(maxSealIndex, 1);
  if (defeated.has("boss_blight_root")) maxSealIndex = Math.max(maxSealIndex, 3);
  if (defeated.has("boss_gilded_null")) maxSealIndex = Math.max(maxSealIndex, 5);
  if (defeated.has("boss_the_eraser")) maxSealIndex = Math.max(maxSealIndex, 8);

  if (maxSealIndex <= 0) return [];
  return PROGRESSIVE_SEAL_RULES.filter((r) => (r.sealIndex ?? 0) <= maxSealIndex).map(
    (r) => r.portalId
  );
}
