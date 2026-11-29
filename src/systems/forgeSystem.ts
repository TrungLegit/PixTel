import {
  ITEMS,
  createItemInstance,
  getItemEffectiveStats,
  pickRandomEquipByRarity,
  type NormalizedEquipStats,
} from "../data/items";
import { FORGE_RECIPES } from "../data/recipes";
import type { ClassId, InfusableElement, ItemInstance, Rarity, RecipeDef, StatBonus } from "../data/types";
import type { InventorySystem } from "./inventorySystem";
import type { QuestSystem } from "./questSystem";

export const MAX_ENHANCE_LEVEL = 10;
export const CATALYST_SHARD_COST = 2;
export const CATALYST_BONUS_PCT = 15;
export const INFUSE_GOLD_COST = 40;
export const RANDOM_FORGE_GOLD_COST = 150;
export const RANDOM_FORGE_SACRIFICE_COUNT = 3;

const RANDOM_FORGE_RARITIES: readonly Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];
const RANDOM_FORGE_RARITY_RANK: Record<Rarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  cursed: 3,
  legendary: 4,
};
const RANDOM_FORGE_WEIGHTS = [45, 30, 18, 7] as const;

export interface RandomForgeInfo {
  canForge: boolean;
  reason?: string;
  odds: { rarity: Rarity; chance: number }[];
}

export const PIGMENT_IDS: readonly string[] = [
  "mat_pigment_red",
  "mat_pigment_cyan",
  "mat_pigment_green",
  "mat_pigment_gold",
  "mat_pigment_void",
  "mat_pigment_chroma",
  "mat_pigment_wind",
  "mat_pigment_quake",
];

export const ELEMENT_DISPLAY: Record<
  InfusableElement,
  { label: string; color: string; pigmentId: string; bonusHint: string }
> = {
  fire: { label: "HỎA", color: "#ff5533", pigmentId: "mat_pigment_red", bonusHint: "+8% ELEM, +4 ATK" },
  ice: { label: "BĂNG", color: "#38e8ff", pigmentId: "mat_pigment_cyan", bonusHint: "+8% ELEM, +4% CRIT" },
  nature: { label: "MỘC", color: "#44ee88", pigmentId: "mat_pigment_green", bonusHint: "+8% ELEM, +20 HP" },
  volt: { label: "LÔI", color: "#ffee44", pigmentId: "mat_pigment_gold", bonusHint: "+8% ELEM, -5% CD [E]" },
  void: { label: "HƯ KHÔNG", color: "#b266ff", pigmentId: "mat_pigment_void", bonusHint: "+8% ELEM, -6% CD [E]" },
  chroma: { label: "SẮC ĐỘ", color: "#ff66c4", pigmentId: "mat_pigment_chroma", bonusHint: "+12% ELEM, Hồi lực" },
  wind: { label: "GIÓ", color: "#5ef2d6", pigmentId: "mat_pigment_wind", bonusHint: "+8% ELEM, +6 SPD, +8 STAM" },
  quake: { label: "CHẤN ĐỘNG", color: "#ff9933", pigmentId: "mat_pigment_quake", bonusHint: "+8% ELEM, +15% Phá Giáp" },
};

export interface EnhanceCostInfo {
  canEnhance: boolean;
  nextLevel: number;
  goldCost: number;
  materials: { defId: string; qty: number }[];
  baseRate: number;
  pityBonus: number;
  catalystBonus: number;
  canUseCatalyst: boolean;
  successRate: number; // 0..100
  reason?: string;
}

export interface ForgeActionResult {
  ok: boolean;
  succeeded: boolean;
  message: string;
  item?: ItemInstance;
  beforeStats?: NormalizedEquipStats;
  afterStats?: NormalizedEquipStats;
  rolledBonusText?: string;
  newPityBonus?: number;
}

const BASE_RATES: Record<number, number> = {
  1: 100,
  2: 100,
  3: 100,
  4: 90,
  5: 80,
  6: 70,
  7: 60,
  8: 50,
  9: 42,
  10: 35,
};

/**
 * Blacksmith Prism Forge v2.5:
 * - Safe +0 -> +10 enhancement (never breaks or downgrades items)
 * - Prism Resonance Pity (+20% / +25% failstack accumulated per failure up to 100%)
 * - Optional Prism Catalyst (+15% success rate using 2 Prism Shards)
 * - +5 Chroma Pigment Elemental Infusion (fire / ice / nature / volt)
 * - Rare / Epic / Legendary / Boss-Core equipment crafting
 */
export class ForgeSystem {
  getEnhanceInfo(
    item: ItemInstance,
    inv: InventorySystem,
    useCatalyst = false
  ): EnhanceCostInfo {
    const def = ITEMS[item.defId];
    if (!def || def.category !== "equipment") {
      return {
        canEnhance: false,
        nextLevel: item.enhanceLevel,
        goldCost: 0,
        materials: [],
        baseRate: 0,
        pityBonus: 0,
        catalystBonus: 0,
        canUseCatalyst: false,
        successRate: 0,
        reason: "Vật phẩm này không thể cường hóa.",
      };
    }

    if (item.enhanceLevel >= MAX_ENHANCE_LEVEL) {
      return {
        canEnhance: false,
        nextLevel: MAX_ENHANCE_LEVEL,
        goldCost: 0,
        materials: [],
        baseRate: 0,
        pityBonus: 0,
        catalystBonus: 0,
        canUseCatalyst: false,
        successRate: 0,
        reason: "Đã đạt cấp cường hóa tối đa (+10 Thức Tỉnh)!",
      };
    }

    const nextLevel = item.enhanceLevel + 1;
    const goldCost = 30 + nextLevel * 28;
    const materials: { defId: string; qty: number }[] = [
      { defId: "mat_iron_ore", qty: 1 + Math.floor(nextLevel / 2) },
      { defId: "mat_glitch_core", qty: 1 + Math.floor(nextLevel / 3) },
    ];
    if (nextLevel >= 5) {
      materials.push({ defId: "mat_quartz_shard", qty: nextLevel - 4 });
    }
    if (nextLevel >= 7) {
      materials.push({ defId: "mat_amber_gem", qty: nextLevel - 6 });
    }
    if (nextLevel >= 9) {
      materials.push({ defId: "mat_void_prism", qty: nextLevel - 8 });
    }

    const baseRate = BASE_RATES[nextLevel] ?? 50;
    const pityBonus = item.pityBonus ?? 0;
    const canUseCatalyst =
      nextLevel >= 4 &&
      baseRate + pityBonus < 100 &&
      inv.countItem("mat_prism_shard") >= CATALYST_SHARD_COST;
    const catalystBonus = useCatalyst && canUseCatalyst ? CATALYST_BONUS_PCT : 0;

    if (catalystBonus > 0) {
      materials.push({ defId: "mat_prism_shard", qty: CATALYST_SHARD_COST });
    }

    const successRate = Math.min(100, baseRate + pityBonus + catalystBonus);

    let canEnhance = inv.gold >= goldCost;
    let reason: string | undefined;
    if (!canEnhance) reason = "Không đủ Vàng.";
    for (const m of materials) {
      if (inv.countItem(m.defId) < m.qty) {
        canEnhance = false;
        reason = `Thiếu ${ITEMS[m.defId]?.name ?? m.defId}.`;
        break;
      }
    }

    return {
      canEnhance,
      nextLevel,
      goldCost,
      materials,
      baseRate,
      pityBonus,
      catalystBonus,
      canUseCatalyst,
      successRate,
      reason,
    };
  }

  enhanceItem(
    uid: string,
    inv: InventorySystem,
    quests: QuestSystem,
    useCatalyst = false
  ): ForgeActionResult {
    const found = inv.findByUid(uid);
    if (!found) return { ok: false, succeeded: false, message: "Không tìm thấy trang bị." };
    const info = this.getEnhanceInfo(found.item, inv, useCatalyst);
    if (!info.canEnhance) {
      return { ok: false, succeeded: false, message: info.reason ?? "Không đủ điều kiện." };
    }

    inv.gold -= info.goldCost;
    for (const m of info.materials) inv.consumeItem(m.defId, m.qty);

    const roll = Math.random() * 100;
    const def = ITEMS[found.item.defId];
    if (info.successRate >= 100 || roll <= info.successRate) {
      const beforeStats = getItemEffectiveStats(found.item);
      found.item.enhanceLevel = info.nextLevel;
      found.item.pityBonus = 0;

      // Infuse random bonus substat via Matrix Transmutation!
      const pool: { key: keyof StatBonus; min: number; max: number; label: string }[] = [
        { key: "atk", min: 2, max: 4, label: "ATK" },
        { key: "def", min: 1, max: 3, label: "DEF" },
        { key: "maxHp", min: 12, max: 24, label: "HP" },
        { key: "spd", min: 2, max: 4, label: "SPD" },
        { key: "crit", min: 1, max: 3, label: "CRIT%" },
      ];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const addVal = pick.min + Math.floor(Math.random() * (pick.max - pick.min + 1));
      found.item.bonusStats = { ...(found.item.bonusStats ?? {}) };
      found.item.bonusStats[pick.key] = (found.item.bonusStats[pick.key] ?? 0) + addVal;
      const rolledBonusText = `+${addVal} ${pick.label}`;
      const afterStats = getItemEffectiveStats(found.item);

      quests.recordEvent("enhance_item", undefined, 1);

      let milestoneNote = "";
      if (found.item.enhanceLevel === 3) {
        milestoneNote = " ★ Đột phá [+3 Tôi Luyện] đã kích hoạt!";
      } else if (found.item.enhanceLevel === 5) {
        milestoneNote = " ★ Đột phá [+5]: Đã mở KHE NHUỘM BỘT SẮC TỐ NGUYÊN TỐ!";
      } else if (found.item.enhanceLevel === 7) {
        milestoneNote = " ★ Đột phá [+7 Hào Quang]: Mở khóa hào quang & giảm tiêu hao chiến đấu!";
      } else if (found.item.enhanceLevel === 10) {
        milestoneNote = " ★★★ THỨC TỈNH THẦN KHÍ [+10]: Cộng hưởng Lăng Kính tối thượng!";
      }

      return {
        ok: true,
        succeeded: true,
        item: found.item,
        beforeStats,
        afterStats,
        rolledBonusText,
        newPityBonus: 0,
        message: `Luyện Ma Trận thành công! ${def?.name ?? ""} đạt +${found.item.enhanceLevel} (${rolledBonusText})!${milestoneNote}`,
      };
    }

    const gainPity = info.nextLevel === 10 ? 25 : 20;
    found.item.pityBonus = Math.min(100, (found.item.pityBonus ?? 0) + gainPity);

    return {
      ok: true,
      succeeded: false,
      item: found.item,
      newPityBonus: found.item.pityBonus,
      message: `Trận pháp phản phệ (tỉ lệ ${info.successRate}%). Trang bị an toàn ở +${found.item.enhanceLevel} & tích lũy Bảo Hiểm Pity +${found.item.pityBonus}% cho lần luyện kế!`,
    };
  }

  /** Infuses a +5..+10 equipment item with a Chroma Pigment element (fire/ice/nature/volt). */
  infuseElement(
    uid: string,
    element: InfusableElement,
    inv: InventorySystem,
    quests: QuestSystem
  ): ForgeActionResult {
    const found = inv.findByUid(uid);
    if (!found) return { ok: false, succeeded: false, message: "Không tìm thấy trang bị." };
    const item = found.item;
    const def = ITEMS[item.defId];
    if (!def || def.category !== "equipment") {
      return { ok: false, succeeded: false, message: "Vật phẩm không hỗ trợ khảm sắc tố." };
    }
    if (item.enhanceLevel < 5) {
      return {
        ok: false,
        succeeded: false,
        message: "Cần cường hóa trang bị đạt tối thiểu +5 để mở Khe Nhuộm Sắc Tố!",
      };
    }
    const elInfo = ELEMENT_DISPLAY[element];
    if (inv.gold < INFUSE_GOLD_COST) {
      return { ok: false, succeeded: false, message: `Cần ${INFUSE_GOLD_COST} Vàng để nhuộm sắc tố.` };
    }
    if (inv.countItem(elInfo.pigmentId) < 1) {
      return {
        ok: false,
        succeeded: false,
        message: `Thiếu ${ITEMS[elInfo.pigmentId]?.name ?? elInfo.pigmentId}! Tìm tại Bia Ký, Boss hoặc Tiệm Mira.`,
      };
    }

    inv.gold -= INFUSE_GOLD_COST;
    inv.consumeItem(elInfo.pigmentId, 1);
    item.infusedElement = element;
    quests.recordEvent("infuse_item", element, 1);

    return {
      ok: true,
      succeeded: true,
      item,
      message: `Đã khảm sắc tố [${elInfo.label}] vào ${def.name} +${item.enhanceLevel}! (+8% ELEM & đòn đánh cộng hưởng nguyên tố)`,
    };
  }

  canCraft(
    recipe: RecipeDef,
    inv: InventorySystem,
    playerLevel = 1,
    isHiddenUnlocked = true
  ): { ok: boolean; reason?: string } {
    if ((recipe.isHidden || recipe.isHiddenRecipe) && !isHiddenUnlocked) {
      return { ok: false, reason: recipe.unlockHint ?? "Công thức ẩn chưa được mở khóa!" };
    }
    if (recipe.requiredLevel && playerLevel < recipe.requiredLevel) {
      return { ok: false, reason: `Cần đạt cấp LV.${recipe.requiredLevel} để rèn cổ vật này.` };
    }
    if (inv.bag.length >= inv.bagCapacity) {
      return { ok: false, reason: `Túi đồ đã đầy (${inv.bag.length}/${inv.bagCapacity}).` };
    }
    if (inv.gold < recipe.goldCost) return { ok: false, reason: "Không đủ Vàng." };
    for (const m of recipe.materials) {
      if (inv.countItem(m.defId) < m.qty) {
        return { ok: false, reason: `Thiếu ${ITEMS[m.defId]?.name ?? m.defId}.` };
      }
    }
    return { ok: true };
  }

  craftRecipe(
    recipeId: string,
    inv: InventorySystem,
    playerLevel = 1,
    isHiddenUnlocked = true
  ): ForgeActionResult {
    const recipe = FORGE_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return { ok: false, succeeded: false, message: "Công thức không tồn tại." };
    const check = this.canCraft(recipe, inv, playerLevel, isHiddenUnlocked);
    if (!check.ok) return { ok: false, succeeded: false, message: check.reason ?? "Không đủ nguyên liệu." };

    inv.gold -= recipe.goldCost;
    for (const m of recipe.materials) inv.consumeItem(m.defId, m.qty);
    inv.addItem(recipe.resultDefId, 1, 0);
    const def = ITEMS[recipe.resultDefId];
    return {
      ok: true,
      succeeded: true,
      message: `Chế tạo thành công [${def?.name ?? recipe.resultDefId}]! Đã thêm vào Túi đồ.`,
    };
  }

  getRandomForgeInfo(uids: readonly string[], inv: InventorySystem): RandomForgeInfo {
    if (uids.length !== RANDOM_FORGE_SACRIFICE_COUNT || new Set(uids).size !== uids.length) {
      return { canForge: false, reason: `Chọn đúng ${RANDOM_FORGE_SACRIFICE_COUNT} trang bị trong túi.`, odds: [] };
    }

    const sacrifices = uids.map((uid) => inv.bag.find((item) => item.uid === uid));
    if (sacrifices.some((item) => !item || ITEMS[item.defId]?.category !== "equipment")) {
      return { canForge: false, reason: "Chỉ có thể hiến trang bị đang nằm trong túi đồ.", odds: [] };
    }
    if (
      sacrifices.some((item) => {
        const def = ITEMS[item!.defId];
        return def.dropOnly || def.isHidden || Boolean(def.seasonalBannerId);
      })
    ) {
      return { canForge: false, reason: "Trang bị Độc Lạ, Bí Ẩn hoặc Theo Mùa không thể hiến tế.", odds: [] };
    }

    const averageRank =
      sacrifices.reduce((sum, item) => sum + RANDOM_FORGE_RARITY_RANK[ITEMS[item!.defId].rarity], 0) /
      RANDOM_FORGE_SACRIFICE_COUNT;
    const minimumRank = Math.min(4, Math.floor(averageRank) + 1);
    const eligible = RANDOM_FORGE_RARITIES.slice(minimumRank);
    const rawWeights = eligible.map((_, index) => RANDOM_FORGE_WEIGHTS[index] ?? 0);
    const totalWeight = rawWeights.reduce((sum, weight) => sum + weight, 0);
    const odds = eligible.map((rarity, index) => ({
      rarity,
      chance: Math.floor((rawWeights[index] / totalWeight) * 100),
    }));
    const remainingPercent = 100 - odds.reduce((sum, entry) => sum + entry.chance, 0);
    const remainderOrder = eligible
      .map((_, index) => ({
        index,
        remainder: ((rawWeights[index] / totalWeight) * 100) % 1,
      }))
      .sort((a, b) => b.remainder - a.remainder);
    for (let i = 0; i < remainingPercent; i++) odds[remainderOrder[i].index].chance += 1;
    if (inv.gold < RANDOM_FORGE_GOLD_COST) {
      return { canForge: false, reason: `Cần ${RANDOM_FORGE_GOLD_COST} Vàng.`, odds };
    }
    return { canForge: true, odds };
  }

  forgeRandomEquipment(
    uids: readonly string[],
    inv: InventorySystem,
    classId: ClassId
  ): ForgeActionResult {
    const info = this.getRandomForgeInfo(uids, inv);
    if (!info.canForge) {
      return { ok: false, succeeded: false, message: info.reason ?? "Chưa đủ điều kiện rèn." };
    }
    const sacrificed = uids.map((uid) => inv.bag.find((item) => item.uid === uid)!);
    const averageRank =
      sacrificed.reduce((sum, item) => sum + RANDOM_FORGE_RARITY_RANK[ITEMS[item.defId].rarity], 0) /
      RANDOM_FORGE_SACRIFICE_COUNT;
    const minimumRank = Math.min(4, Math.floor(averageRank) + 1);
    const roll = Math.random() * info.odds.reduce((sum, entry) => sum + entry.chance, 0);
    let remaining = roll;
    let rarity = info.odds[info.odds.length - 1].rarity;
    for (const entry of info.odds) {
      remaining -= entry.chance;
      if (remaining < 0) {
        rarity = entry.rarity;
        break;
      }
    }

    const reward = createItemInstance(pickRandomEquipByRarity(rarity, classId), 1, 0);
    if (RANDOM_FORGE_RARITY_RANK[rarity] > minimumRank && Math.random() < 0.35) {
      const bonusCount = 1 + Math.floor(Math.random() * 3);
      const bonusPool: { key: keyof StatBonus; min: number; max: number; label: string }[] = [
        { key: "atk", min: 2, max: 7, label: "ATK" },
        { key: "mag", min: 2, max: 7, label: "MAG" },
        { key: "def", min: 1, max: 5, label: "DEF" },
        { key: "maxHp", min: 10, max: 35, label: "HP" },
        { key: "spd", min: 1, max: 6, label: "SPD" },
        { key: "crit", min: 1, max: 4, label: "CRIT%" },
      ];
      const shuffled = [...bonusPool].sort(() => Math.random() - 0.5).slice(0, bonusCount);
      reward.bonusStats = {};
      for (const bonus of shuffled) {
        reward.bonusStats[bonus.key] =
          bonus.min + Math.floor(Math.random() * (bonus.max - bonus.min + 1));
      }
    }

    for (const item of sacrificed) {
      const index = inv.bag.indexOf(item);
      if (index >= 0) inv.bag.splice(index, 1);
    }
    inv.gold -= RANDOM_FORGE_GOLD_COST;
    if (!inv.addExistingInstance(reward)) {
      throw new Error("Random forge could not add the reward after consuming sacrifices.");
    }

    const def = ITEMS[reward.defId];
    if (!def) throw new Error(`Random forge generated unknown equipment '${reward.defId}'.`);
    return {
      ok: true,
      succeeded: true,
      item: reward,
      rolledBonusText: reward.bonusStats
        ? Object.entries(reward.bonusStats)
            .map(([key, value]) => `+${value} ${key.toUpperCase()}`)
            .join(" · ")
        : undefined,
      message: `Lò Rèn Vận Mệnh tiêu hủy ${RANDOM_FORGE_SACRIFICE_COUNT} món và ${RANDOM_FORGE_GOLD_COST} Vàng: nhận [${def.name}] phẩm ${def.rarity.toUpperCase()}${reward.bonusStats ? ` với ${Object.entries(reward.bonusStats).length} dòng phụ!` : "!"}`,
    };
  }

  /** Xúc Xắc Đổi Mệnh: rerolls random bonus substats (`bonusStats`) on an equipment instance. */
  rerollSubstatsWithFateDie(uid: string, inv: InventorySystem): ForgeActionResult {
    const found = inv.findByUid(uid);
    if (!found) return { ok: false, succeeded: false, message: "Không tìm thấy trang bị." };
    const item = found.item;
    const def = ITEMS[item.defId];
    if (!def || def.category !== "equipment") {
      return { ok: false, succeeded: false, message: "Chỉ có thể Đổi Mệnh cho trang bị." };
    }
    if (!inv.consumeItem("cs_fate_die", 1)) {
      return { ok: false, succeeded: false, message: "Cần ít nhất 1 Xúc Xắc Đổi Mệnh trong túi!" };
    }

    const beforeStats = getItemEffectiveStats(item);
    const tierScale = def.rarity === "legendary" ? 2.2 : def.rarity === "epic" || def.rarity === "cursed" ? 1.7 : def.rarity === "rare" ? 1.35 : 1.0;
    const rollCount = def.rarity === "legendary" || def.rarity === "epic" || def.rarity === "cursed" ? 3 : 2;
    const pool: { key: keyof StatBonus; min: number; max: number; label: string }[] = [
      { key: "atk", min: 3, max: 7, label: "ATK" },
      { key: "mag", min: 3, max: 7, label: "MAG" },
      { key: "def", min: 2, max: 5, label: "DEF" },
      { key: "maxHp", min: 15, max: 35, label: "HP" },
      { key: "spd", min: 3, max: 7, label: "SPD" },
      { key: "crit", min: 2, max: 5, label: "CRIT%" },
      { key: "aspdPct", min: 3, max: 8, label: "ASPD%" },
      { key: "critDmgPct", min: 6, max: 14, label: "CRIT DMG%" },
    ];

    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, rollCount);
    const fresh: StatBonus = {};
    const rolledBits: string[] = [];
    for (const pick of shuffled) {
      const val = Math.max(1, Math.round((pick.min + Math.random() * (pick.max - pick.min)) * tierScale));
      fresh[pick.key] = val;
      rolledBits.push(`+${val} ${pick.label}`);
    }
    item.bonusStats = fresh;
    const afterStats = getItemEffectiveStats(item);
    const rolledBonusText = rolledBits.join(" · ");
    return {
      ok: true,
      succeeded: true,
      item,
      beforeStats,
      afterStats,
      rolledBonusText,
      message: `🎲 Tung Xúc Xắc Đổi Mệnh thành công cho ${def.name}: ${rolledBonusText}!`,
    };
  }
}
