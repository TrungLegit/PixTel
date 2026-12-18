import { getClassDef } from "../data/classes";
import { STARTER_WEAPON_BY_CLASS } from "../data/equipments";
import { ALL_SET_BONUSES } from "../data/sets";
import type { SetBonusDefinition } from "../types/item";
import {
  COSMETIC_AURAS,
  COSMETIC_TITLES,
} from "../data/progression";
import {
  CONSUMABLE_HOTKEY_GROUPS,
  ITEMS,
  RARITY_INFO,
  canClassEquip,
  createItemInstance,
  getDismantleShardYield,
  getItemEffectiveStats,
  getItemTier,
  type NormalizedEquipStats,
} from "../data/items";
import {
  DUNGEON_QUEST_CATEGORIES,
  EQUIP_SLOTS,
  getDungeonQuestCategory,
  type AutoSellMode,
  type AutoSellSettings,
  type ClassId,
  type ConsumableGroup,
  type DungeonQuestCategory,
  type EquipSlot,
  type ExoticSkillModId,
  type ItemDef,
  type ItemInstance,
  type ItemTier,
  type Rarity,
  type WeaponSkillId,
} from "../data/types";
import {
  WEAPON_SKILLS,
  getWeaponSkillForItem,
  getWeaponSkillId,
  type WeaponSkillDef,
} from "../data/weaponSkills";

export function maxAllowedEquipTierForLevel(playerLevel: number): ItemTier {
  if (playerLevel <= 2) return 1;
  if (playerLevel <= 5) return 2;
  if (playerLevel <= 10) return 3;
  if (playerLevel <= 14) return 4;
  return 5;
}

export function computeEquipLevelSyncFactor(equipTier: number, playerLevel: number): number {
  const maxTier = maxAllowedEquipTierForLevel(playerLevel);
  if (equipTier <= maxTier) return 1;
  return Math.max(0.45, Number((1 - (equipTier - maxTier) * 0.22).toFixed(2)));
}

export function getItemRequiredLevel(
  def?: Pick<ItemDef, "requiredLevel"> | null,
  instance?: Pick<ItemInstance, "requiredLevel"> | null
): number {
  return Math.max(1, Math.floor(Math.max(def?.requiredLevel ?? 1, instance?.requiredLevel ?? 1)));
}

export function canEquipItem(
  instance: ItemInstance,
  playerClassId?: ClassId,
  playerLevel?: number
): { ok: boolean; reason?: string; requiredLevel: number } {
  const def = ITEMS[instance.defId];
  if (!def || def.category !== "equipment" || !def.slot) {
    return { ok: false, reason: "Vật phẩm này không thể trang bị.", requiredLevel: 1 };
  }
  const reqLv = getItemRequiredLevel(def, instance);
  if (playerClassId && !canClassEquip(def, playerClassId)) {
    const reqName =
      def.requiredClass && def.requiredClass !== "all"
        ? getClassDef(def.requiredClass).vnName
        : "khác";
    return { ok: false, reason: `Chỉ dành cho Class ${reqName}!`, requiredLevel: reqLv };
  }
  if (playerLevel !== undefined && playerLevel < reqLv) {
    return {
      ok: false,
      reason: `Yêu cầu Cấp ${reqLv} (hiện tại Lv.${playerLevel}) để trang bị.`,
      requiredLevel: reqLv,
    };
  }
  return { ok: true, requiredLevel: reqLv };
}

function isWeaponSkillCompatibleWithClass(skillId: WeaponSkillId, classId: ClassId): boolean {
  const starterId = STARTER_WEAPON_BY_CLASS[classId];
  if (getWeaponSkillId(starterId) === skillId) return true;
  for (const def of Object.values(ITEMS)) {
    if (def.category !== "equipment" || def.slot !== "weapon") continue;
    if (!canClassEquip(def, classId)) continue;
    if (getWeaponSkillId(def.id) === skillId) return true;
  }
  return false;
}

export function getAvailableAbilityIds(
  classId: ClassId,
  weaponDef?: Pick<ItemDef, "id" | "slot" | "requiredClass" | "weaponSkillId"> | null,
  bag: readonly Pick<ItemInstance, "defId">[] = [],
  equippedIds: readonly string[] = []
): WeaponSkillId[] {
  const out: WeaponSkillId[] = [];
  const pushSkill = (skillId: WeaponSkillId | null | undefined) => {
    if (!skillId || !WEAPON_SKILLS[skillId] || out.includes(skillId)) return;
    out.push(skillId);
  };

  if (weaponDef && (!weaponDef.slot || weaponDef.slot === "weapon")) {
    if (canClassEquip(weaponDef as ItemDef, classId)) {
      pushSkill(weaponDef.weaponSkillId ?? getWeaponSkillId(weaponDef.id));
    }
  }

  for (const id of equippedIds) {
    const def = ITEMS[id];
    if (def) {
      if (def.category === "equipment" && def.slot === "weapon" && canClassEquip(def, classId)) {
        pushSkill(def.weaponSkillId ?? getWeaponSkillId(def.id));
      }
      continue;
    }
    const maybeSkill = id as WeaponSkillId;
    if (WEAPON_SKILLS[maybeSkill] && isWeaponSkillCompatibleWithClass(maybeSkill, classId)) {
      pushSkill(maybeSkill);
    }
  }

  const starterWeaponId = STARTER_WEAPON_BY_CLASS[classId];
  pushSkill(getWeaponSkillId(starterWeaponId));

  for (const inst of bag) {
    const def = ITEMS[inst.defId];
    if (!def || def.category !== "equipment" || def.slot !== "weapon") continue;
    if (!canClassEquip(def, classId)) continue;
    pushSkill(def.weaponSkillId ?? getWeaponSkillId(def.id));
  }

  return out;
}

export interface CosmeticUnlockState {
  waypoints?: number;
  reactions?: number;
  bosses?: number;
  trials?: number;
  postgame?: boolean;
}

export interface CosmeticOptionEntry {
  id: string;
  kind: "title" | "aura";
  label: string;
  requirement: string;
  unlocked: boolean;
  color?: string | null;
}

export function getCosmeticCatalogEntries(progress: CosmeticUnlockState = {}): {
  titles: CosmeticOptionEntry[];
  auras: CosmeticOptionEntry[];
} {
  const waypoints = progress.waypoints ?? 0;
  const reactions = progress.reactions ?? 0;
  const bosses = progress.bosses ?? 0;
  const trials = progress.trials ?? 0;
  const postgame = Boolean(progress.postgame);

  return {
    titles: COSMETIC_TITLES.map((t) => ({
      id: t.id,
      kind: "title",
      label: t.label,
      requirement: t.requirement,
      unlocked:
        (t.waypoints === undefined || waypoints >= t.waypoints) &&
        (t.reactions === undefined || reactions >= t.reactions) &&
        (t.bosses === undefined || bosses >= t.bosses) &&
        (t.trials === undefined || trials >= t.trials),
    })),
    auras: COSMETIC_AURAS.map((a) => ({
      id: a.id,
      kind: "aura",
      label: a.label,
      requirement: a.requirement,
      color: a.color,
      unlocked: (a.trials === undefined || trials >= a.trials) && (!a.postgame || postgame),
    })),
  };
}
import type { PlayerEntity } from "../world/entities";

export const MAX_BAG_SLOTS = 40;
export const BASE_BAG_SLOTS = 40;
export const MAX_EXPANDED_BAG_SLOTS = 80;
export const MAX_STASH_SLOTS = 80;

export interface BackpackUpgradeDef {
  tier: number;
  id: string;
  name: string;
  bonusSlots: number;
  totalSlots: number;
  price: number;
  iconKey: string;
  color: string;
  desc: string;
}

export const BACKPACK_UPGRADES: BackpackUpgradeDef[] = [
  {
    tier: 1,
    id: "bp_upgrade_1",
    name: "Balo Du Mục (+10 Ô)",
    bonusSlots: 10,
    totalSlots: 50,
    price: 380,
    iconKey: "ui_backpack_t1",
    color: "#44ee88",
    desc: "Mở rộng vĩnh viễn kho đồ hành trang từ 40 lên 50 ô.",
  },
  {
    tier: 2,
    id: "bp_upgrade_2",
    name: "Balo Thám Hiểm Thạch Anh (+10 Ô)",
    bonusSlots: 10,
    totalSlots: 60,
    price: 650,
    iconKey: "ui_backpack_t2",
    color: "#38e8ff",
    desc: "Balo gia cố tinh thể Thạch Anh, mở rộng kho đồ lên 60 ô.",
  },
  {
    tier: 3,
    id: "bp_upgrade_3",
    name: "Balo Hành Quân Hổ Phách (+10 Ô)",
    bonusSlots: 10,
    totalSlots: 70,
    price: 1400,
    iconKey: "ui_backpack_t3",
    color: "#ffaa33",
    desc: "Balo bọc giáp Hổ Phách rộng rãi, nâng sức chứa lên 70 ô.",
  },
  {
    tier: 4,
    id: "bp_upgrade_4",
    name: "Balo Không Gian Lăng Kính (+10 Ô)",
    bonusSlots: 10,
    totalSlots: 80,
    price: 2800,
    iconKey: "ui_backpack_t4",
    color: "#d266ff",
    desc: "Balo không gian Lăng Kính tối thượng, mở tối đa 80 ô hành trang!",
  },
];

const AUTO_SELL_RARITY_RANK: Record<Rarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  cursed: 5,
  legendary: 5,
};

const AUTO_SELL_THRESHOLD_RANK: Record<AutoSellMode, number> = {
  off: 0,
  common: 1,
  uncommon: 2,
  rare: 3,
};

export const HOTKEY_CONSUMABLES: readonly string[] = [
  "pot_hp",
  "pot_stamina",
  "pot_tonic",
  "pot_coating",
];

export interface ActiveSetStatus {
  def: SetBonusDefinition;
  count: number;
  maxPieces: 3 | 4;
  twoActive: boolean;
  threeActive: boolean;
  fourActive: boolean;
}

/**
 * Recomputes total player stats (maxHp, atk, mag, def, spd, crit, elementBonus, maxStamina, passives)
 * from base class stats + level progression + equipped gear + enhancement milestones + Set Bonuses.
 */
export function recalculatePlayerStats(
  player: PlayerEntity,
  inv: InventorySystem,
  preserveHpRatio = true
) {
  inv.setOwnerLevel(player.level);
  const prevMax = Math.max(1, player.maxHp);
  const ratio = player.hp / prevMax;
  const cdef = getClassDef(player.classId);
  const eq = inv.getTotalEquipBonuses(player.classId, player.level);
  const sets = inv.getActiveSetBonusStats(player.classId);
  const lv = Math.max(0, player.level - 1);
  const g = cdef.statGrowth;
  const alloc = player.allocatedStats ?? { str: 0, vit: 0, agi: 0, crt: 0 };

  player.maxHp = Math.round(cdef.baseStats.hp + lv * g.hp + alloc.vit * 18 + eq.maxHp + sets.maxHp);
  player.atk = Math.round(cdef.baseStats.atk + lv * g.atk + alloc.str * 3 + eq.atk + sets.atk);
  player.mag = eq.mag + sets.mag;
  player.def = Math.max(0, Math.round(cdef.baseStats.def + lv * g.def + alloc.vit * 1 + eq.def + sets.def));
  const moveSpeedPct = eq.moveSpeedPct + sets.moveSpeedPct;
  const rawSpd = cdef.baseStats.spd + alloc.agi * 2.5 + eq.spd + sets.spd;
  player.spd = Math.max(45, Math.round(rawSpd * (1 + moveSpeedPct / 100)));
  const eqWpn = inv.getValidEquippedWeapon(player.classId);
  const eqWpnDef = eqWpn ? ITEMS[eqWpn.defId] : undefined;
  const rSpec = eqWpnDef?.rangerSpec;
  const wpnCritDmgBonus = player.classId === "chroma_ranger" ? (rSpec?.critDmgBonus ?? 0) : 0;

  player.aspdPct = eq.aspdPct + sets.aspdPct;
  player.moveSpeedPct = moveSpeedPct;
  player.critDmgPct = eq.critDmgPct + sets.critDmgPct + wpnCritDmgBonus;
  player.lifestealPct = eq.lifestealPct + sets.lifestealPct;
  player.fireResPct = Math.min(90, eq.fireResPct + sets.fireResPct);
  player.crit = Math.min(
    95,
    Math.round((cdef.baseStats.crit + lv * g.crit + alloc.crt * 1.5 + eq.crit + sets.crit) * 10) / 10
  );
  player.critMult = Number((cdef.baseStats.critMult + alloc.crt * 0.03 + player.critDmgPct / 100).toFixed(2));
  player.elementBonus = eq.elementBonus + sets.elementBonus;

  const baseResourceMax = (cdef.resource?.max ?? 100) + lv * (cdef.resource?.perLevel ?? 0);
  player.maxStamina = Math.max(baseResourceMax, baseResourceMax + eq.maxStamina + sets.maxStamina);
  player.stamina = preserveHpRatio
    ? Math.min(player.maxStamina, player.stamina)
    : player.maxStamina;
  player.staminaCostPct = Math.max(-45, eq.staminaCostPct + sets.staminaCostPct);
  player.poiseBreakPct = eq.poiseBreakPct + sets.poiseBreakPct;
  player.skillCdPct = Math.max(-40, eq.skillCdPct + sets.skillCdPct);
  player.projDmgPct = eq.projDmgPct + sets.projDmgPct;
  player.projSpeedPct = eq.projSpeedPct + sets.projSpeedPct;
  player.rangePct = eq.rangePct + sets.rangePct;
  player.armorPenPct = Math.min(85, eq.armorPenPct + sets.armorPenPct);

  // Sync Ranger crossbow magazine metadata & cadence interval when equipping/updating weapon
  const curWpnDefId = eqWpn?.defId;
  const weaponChanged = curWpnDefId !== player.rangerWeaponDefId;
  player.rangerWeaponDefId = curWpnDefId;
  if (player.classId === "chroma_ranger" && rSpec?.magazineSize && rSpec.magazineSize > 0) {
    const prevMaxAmmo = player.rangerMaxAmmo ?? 0;
    player.rangerMaxAmmo = rSpec.magazineSize;
    player.rangerReloadDuration = rSpec.reloadTime ?? 0.8;
    if (weaponChanged || prevMaxAmmo !== rSpec.magazineSize || player.rangerAmmo === undefined) {
      player.rangerAmmo = rSpec.magazineSize;
      player.rangerReloadTimer = 0;
    } else {
      player.rangerAmmo = Math.min(player.rangerAmmo, rSpec.magazineSize);
    }
  } else {
    player.rangerMaxAmmo = 0;
    player.rangerAmmo = 0;
    player.rangerReloadTimer = 0;
    player.rangerReloadDuration = 0;
  }

  const passives = inv.getActivePassives(player.classId);
  player.hasOrbitGrimoire = passives.has("orbit_grimoire");
  player.hasReactionAmp = passives.has("reaction_amp");
  player.hasVoidSiphon = passives.has("void_siphon");
  player.hasWindDancer = passives.has("wind_dancer");
  player.hasChromaBlessing = passives.has("chroma_blessing");
  player.hasQuakeImpact = passives.has("quake_impact");
  player.hasRestoredPrismSurge = passives.has("restored_prism_surge");
  player.hasEnergySiphon = passives.has("energy_siphon_magnet");
  player.hasSetResonance = passives.has("set_resonance_echo");
  player.exoticMods = inv.getActiveExoticMods(player.classId);
  if (!player.exoticIcds) player.exoticIcds = {};

  const activeSets = inv.getActiveSetBonuses(player.classId);
  player.activeSetAuraColor =
    activeSets.find((s) => s.threeActive && s.def.threePieceAuraColor)?.def.threePieceAuraColor ?? null;

  if (player.hasSetResonance) {
    const hasActiveSet = activeSets.length > 0;
    const pct = hasActiveSet ? 0.08 : 0.04;
    player.atk = Math.round(player.atk * (1 + pct));
    player.def = Math.round(player.def * (1 + pct));
    player.elementBonus += hasActiveSet ? 10 : 6;
  }

  if (preserveHpRatio) {
    player.hp = Math.min(player.maxHp, Math.max(1, Math.round(ratio * player.maxHp)));
  } else {
    player.hp = player.maxHp;
  }
}

/**
 * Manages player gold, 5 equipment slots (helmet, armor, weapon, boots, accessory),
 * 32-slot bag, stat comparisons, active set bonuses, dismantling, and smart 1-4 consumables.
 */
export class InventorySystem {
  gold = 30;
  equipment: Partial<Record<EquipSlot, ItemInstance>> = {};
  bag: ItemInstance[] = [];
  bagCapacity = BASE_BAG_SLOTS;
  backpackTier = 0;
  stash: ItemInstance[] = [];
  autoSell: AutoSellSettings = { maxRarity: "off", includeOffClass: false };
  ownerLevel?: number;
  equippedAbilityId: WeaponSkillId | null = null;
  selectedTitle = "wanderer";
  selectedAura = "none";

  setOwnerLevel(level?: number) {
    if (typeof level === "number" && Number.isFinite(level)) {
      this.ownerLevel = Math.max(1, Math.floor(level));
    } else {
      this.ownerLevel = undefined;
    }
  }

  resetStarterKit(classId: ClassId = "prism_knight") {
    this.gold = 30;
    this.equipment = {};
    const starterWeaponId = STARTER_WEAPON_BY_CLASS[classId];
    if (starterWeaponId && ITEMS[starterWeaponId]) {
      this.equipment.weapon = createItemInstance(starterWeaponId, 1, 0);
    }
    this.bag = [
      createItemInstance("pot_hp_small", 3, 0),
      createItemInstance("pot_stamina_minor", 2, 0),
      createItemInstance("pot_might_brew", 1, 0),
    ];
    this.bagCapacity = BASE_BAG_SLOTS;
    this.backpackTier = 0;
    this.stash = [];
    this.autoSell = { maxRarity: "off", includeOffClass: false };
    this.equippedAbilityId = null;
    this.selectedTitle = "wanderer";
    this.selectedAura = "none";
  }

  /**
   * Loads saved gold, equipment, bag, backpack capacity, personal stash & auto-sell settings.
   * Automatically migrates legacy v2 saves that used `"ring"` / `"chip"` slots into `"accessory"`.
   */
  loadState(
    gold: number,
    equipment: Record<string, ItemInstance | undefined>,
    bag: ItemInstance[],
    extras?: {
      bagCapacity?: number;
      backpackTier?: number;
      stash?: ItemInstance[];
      autoSell?: AutoSellSettings;
      equippedAbilityId?: WeaponSkillId | null;
      ownerLevel?: number;
      selectedTitle?: string;
      selectedAura?: string;
    }
  ) {
    this.gold = Math.max(0, Math.floor(gold));
    this.equipment = {};
    if (typeof extras?.ownerLevel === "number" && Number.isFinite(extras.ownerLevel)) {
      this.ownerLevel = Math.max(1, Math.floor(extras.ownerLevel));
    }
    this.equippedAbilityId =
      extras?.equippedAbilityId && WEAPON_SKILLS[extras.equippedAbilityId]
        ? extras.equippedAbilityId
        : null;
    if (typeof extras?.selectedTitle === "string" && extras.selectedTitle) {
      this.selectedTitle = extras.selectedTitle;
    }
    if (typeof extras?.selectedAura === "string" && extras.selectedAura) {
      this.selectedAura = extras.selectedAura;
    }
    this.backpackTier = Math.max(0, Math.min(BACKPACK_UPGRADES.length, Math.floor(extras?.backpackTier ?? 0)));
    const expectedCap = BASE_BAG_SLOTS + this.backpackTier * 10;
    this.bagCapacity = Math.max(
      BASE_BAG_SLOTS,
      Math.min(MAX_EXPANDED_BAG_SLOTS, Math.max(expectedCap, Math.floor(extras?.bagCapacity ?? BASE_BAG_SLOTS)))
    );
    this.bag = bag.filter((b) => ITEMS[b.defId]).map((b) => ({ ...b }));
    this.stash = Array.isArray(extras?.stash)
      ? extras!.stash.filter((s) => ITEMS[s.defId]).map((s) => ({ ...s }))
      : [];
    const savedMode = extras?.autoSell?.maxRarity;
    this.autoSell = {
      maxRarity:
        savedMode === "common" || savedMode === "uncommon" || savedMode === "rare" ? savedMode : "off",
      includeOffClass: Boolean(extras?.autoSell?.includeOffClass),
    };

    for (const slot of EQUIP_SLOTS) {
      const it = equipment[slot];
      if (it && ITEMS[it.defId]) {
        this.equipment[slot] = { ...it };
      }
    }

    // Migrate legacy "ring" and "chip" slots safely
    for (const legacySlot of ["ring", "chip"] as const) {
      const legacyItem = equipment[legacySlot];
      if (!legacyItem || !ITEMS[legacyItem.defId]) continue;
      if (!this.equipment.accessory) {
        this.equipment.accessory = { ...legacyItem };
      } else if (this.bag.length < this.bagCapacity) {
        this.bag.push({ ...legacyItem });
      }
    }
  }

  addItem(defId: string, qty = 1, enhanceLevel = 0): boolean {
    const def = ITEMS[defId];
    if (!def || qty <= 0) return false;

    if (def.category !== "equipment") {
      const existing = this.bag.find((b) => b.defId === defId);
      if (existing) {
        existing.qty += qty;
        return true;
      }
      if (this.bag.length >= this.bagCapacity) return false;
      this.bag.push(createItemInstance(defId, qty, 0));
      return true;
    }

    for (let i = 0; i < qty; i++) {
      if (this.bag.length >= this.bagCapacity) return false;
      this.bag.push(createItemInstance(defId, 1, enhanceLevel));
    }
    return true;
  }

  addExistingInstance(inst: ItemInstance): boolean {
    const def = ITEMS[inst.defId];
    if (!def) return false;
    if (def.category !== "equipment") {
      return this.addItem(inst.defId, inst.qty, 0);
    }
    if (this.bag.length >= this.bagCapacity) return false;
    this.bag.push({ ...inst });
    return true;
  }

  countItem(defId: string): number {
    let total = 0;
    for (const b of this.bag) {
      if (b.defId === defId) total += b.qty;
    }
    return total;
  }

  consumeItem(defId: string, qty = 1): boolean {
    if (this.countItem(defId) < qty) return false;
    let remaining = qty;
    for (let i = this.bag.length - 1; i >= 0 && remaining > 0; i--) {
      if (this.bag[i].defId !== defId) continue;
      const take = Math.min(remaining, this.bag[i].qty);
      this.bag[i].qty -= take;
      remaining -= take;
      if (this.bag[i].qty <= 0) this.bag.splice(i, 1);
    }
    return true;
  }

  findByUid(uid: string): { location: "bag" | EquipSlot; item: ItemInstance } | null {
    for (const slot of EQUIP_SLOTS) {
      const eq = this.equipment[slot];
      if (eq && eq.uid === uid) return { location: slot, item: eq };
    }
    const bagIt = this.bag.find((b) => b.uid === uid);
    if (bagIt) return { location: "bag", item: bagIt };
    return null;
  }

  equipFromBag(
    uid: string,
    playerClassId?: ClassId,
    playerLevel: number | undefined = this.ownerLevel
  ): { ok: boolean; slot?: EquipSlot; reason?: string } {
    const idx = this.bag.findIndex((b) => b.uid === uid);
    if (idx < 0) return { ok: false, reason: "Không tìm thấy vật phẩm trong túi." };
    const item = this.bag[idx];
    const def = ITEMS[item.defId];
    const check = canEquipItem(item, playerClassId, playerLevel);
    if (!check.ok || !def?.slot) {
      return { ok: false, reason: check.reason ?? "Vật phẩm này không thể trang bị." };
    }

    const prev = this.equipment[def.slot];
    this.equipment[def.slot] = item;
    if (prev) {
      this.bag[idx] = prev;
    } else {
      this.bag.splice(idx, 1);
    }
    return { ok: true, slot: def.slot };
  }

  unequipSlot(slot: EquipSlot): boolean {
    const eq = this.equipment[slot];
    if (!eq) return false;
    if (this.bag.length >= this.bagCapacity) return false;
    this.bag.push(eq);
    delete this.equipment[slot];
    return true;
  }

  // =========================================================================
  // BACKPACK EXPANSION UPGRADES (40 -> 50 -> 60 -> 70 -> 80 SLOTS)
  // =========================================================================

  getNextBackpackUpgrade(): BackpackUpgradeDef | null {
    return BACKPACK_UPGRADES.find((u) => u.tier === this.backpackTier + 1) ?? null;
  }

  buyNextBackpackUpgrade(): { ok: boolean; reason?: string; upgrade?: BackpackUpgradeDef } {
    const next = this.getNextBackpackUpgrade();
    if (!next) {
      return { ok: false, reason: `Balo đã đạt cấp tối đa (${this.bagCapacity}/${MAX_EXPANDED_BAG_SLOTS} ô)!` };
    }
    if (this.gold < next.price) {
      return { ok: false, reason: `Cần ${next.price} G để mua ${next.name} (hiện có ${this.gold} G).` };
    }
    this.gold -= next.price;
    this.backpackTier = next.tier;
    this.bagCapacity = next.totalSlots;
    return { ok: true, upgrade: next };
  }

  // =========================================================================
  // AUTO-SELL LOW-RARITY EQUIPMENT (PROTECTS EXOTIC / HIDDEN / SEASONAL / +N)
  // =========================================================================

  setAutoSell(mode: AutoSellMode, includeOffClass = this.autoSell.includeOffClass ?? false) {
    this.autoSell = { maxRarity: mode, includeOffClass };
  }

  shouldAutoSell(inst: ItemInstance, playerClassId?: ClassId): boolean {
    const thresh = AUTO_SELL_THRESHOLD_RANK[this.autoSell.maxRarity] ?? 0;
    const sellOffClass = Boolean(this.autoSell.includeOffClass);
    if (thresh <= 0 && !sellOffClass) return false;

    const def = ITEMS[inst.defId];
    if (!def || def.category !== "equipment") return false;
    // Strict safety guard: never auto-sell Hidden Relics, Drop-Only Exotics, Seasonal Gacha Exclusives, Cursed, or Enhanced items!
    if (def.isHidden || def.dropOnly || def.seasonalBannerId || def.rarity === "cursed" || inst.enhanceLevel > 0) return false;

    const rank = AUTO_SELL_RARITY_RANK[def.rarity] ?? 99;
    if (thresh > 0 && rank <= thresh) return true;
    if (sellOffClass && playerClassId && !canClassEquip(def, playerClassId) && def.rarity !== "legendary") {
      return true;
    }
    return false;
  }

  tryAutoSellInstance(
    inst: ItemInstance,
    playerClassId?: ClassId
  ): { sold: boolean; gold: number; itemName: string } {
    const def = ITEMS[inst.defId];
    if (!def || !this.shouldAutoSell(inst, playerClassId)) {
      return { sold: false, gold: 0, itemName: def?.name ?? "" };
    }
    const val = this.getItemSellValue(inst, false);
    if (val <= 0) return { sold: false, gold: 0, itemName: def.name };
    this.gold += val;
    return { sold: true, gold: val, itemName: def.name };
  }

  sweepAutoSellBag(playerClassId?: ClassId): { soldCount: number; totalGold: number } {
    let soldCount = 0;
    let totalGold = 0;
    for (let i = this.bag.length - 1; i >= 0; i--) {
      const item = this.bag[i];
      if (!this.shouldAutoSell(item, playerClassId)) continue;
      const val = this.getItemSellValue(item, false);
      totalGold += val;
      soldCount += 1;
      this.bag.splice(i, 1);
    }
    this.gold += totalGold;
    return { soldCount, totalGold };
  }

  // =========================================================================
  // PERSONAL STORAGE CHEST AT SPAWN (STASH — UP TO 80 SLOTS)
  // =========================================================================

  findInStash(uid: string): ItemInstance | undefined {
    return this.stash.find((s) => s.uid === uid);
  }

  hasItemAnywhere(defId: string): boolean {
    for (const slot of EQUIP_SLOTS) {
      if (this.equipment[slot]?.defId === defId) return true;
    }
    if (this.bag.some((b) => b.defId === defId && b.qty > 0)) return true;
    return this.stash.some((s) => s.defId === defId && s.qty > 0);
  }

  depositToStash(uid: string): { ok: boolean; reason?: string; itemName?: string } {
    const idx = this.bag.findIndex((b) => b.uid === uid);
    if (idx < 0) return { ok: false, reason: "Không tìm thấy vật phẩm trong túi đồ." };
    const item = this.bag[idx];
    const def = ITEMS[item.defId];
    if (!def) return { ok: false, reason: "Vật phẩm không hợp lệ." };

    if (def.category !== "equipment") {
      const existing = this.stash.find((s) => s.defId === item.defId);
      if (existing) {
        existing.qty += item.qty;
        this.bag.splice(idx, 1);
        return { ok: true, itemName: def.name };
      }
    }
    if (this.stash.length >= MAX_STASH_SLOTS) {
      return { ok: false, reason: `Rương Cá Nhân đã đầy (${MAX_STASH_SLOTS}/${MAX_STASH_SLOTS} ô)!` };
    }
    this.stash.push({ ...item });
    this.bag.splice(idx, 1);
    return { ok: true, itemName: def.name };
  }

  withdrawFromStash(uid: string): { ok: boolean; reason?: string; itemName?: string } {
    const idx = this.stash.findIndex((s) => s.uid === uid);
    if (idx < 0) return { ok: false, reason: "Không tìm thấy vật phẩm trong Rương." };
    const item = this.stash[idx];
    const def = ITEMS[item.defId];
    if (!def) return { ok: false, reason: "Vật phẩm không hợp lệ." };

    if (def.category !== "equipment") {
      const existing = this.bag.find((b) => b.defId === item.defId);
      if (existing) {
        existing.qty += item.qty;
        this.stash.splice(idx, 1);
        return { ok: true, itemName: def.name };
      }
    }
    if (this.bag.length >= this.bagCapacity) {
      return { ok: false, reason: `Túi đồ đã đầy (${this.bag.length}/${this.bagCapacity} ô)! Hãy bán bớt hoặc mua Balo lớn hơn.` };
    }
    this.bag.push({ ...item });
    this.stash.splice(idx, 1);
    return { ok: true, itemName: def.name };
  }

  depositAllMaterialsToStash(): number {
    let moved = 0;
    for (let i = this.bag.length - 1; i >= 0; i--) {
      const item = this.bag[i];
      const def = ITEMS[item.defId];
      if (!def || def.category !== "material" || def.gachaKeyBiome) continue;
      const res = this.depositToStash(item.uid);
      if (res.ok) moved++;
    }
    return moved;
  }

  getEquippedDef(slot: EquipSlot) {
    const eq = this.equipment[slot];
    return eq ? ITEMS[eq.defId] : undefined;
  }

  getValidEquippedWeapon(classId: ClassId): ItemInstance | undefined {
    const wpn = this.equipment.weapon;
    if (!wpn) return undefined;
    const def = ITEMS[wpn.defId];
    if (!def || !canClassEquip(def, classId)) return undefined;
    return wpn;
  }

  hasValidEquippedWeapon(classId: ClassId): boolean {
    return Boolean(this.getValidEquippedWeapon(classId));
  }

  /** Counts equipped gear incompatible with `classId` so callers can verify free bag + stash slots before switching. */
  countIncompatibleEquipped(classId: ClassId): number {
    let count = 0;
    for (const slot of EQUIP_SLOTS) {
      const eq = this.equipment[slot];
      if (!eq) continue;
      const def = ITEMS[eq.defId];
      if (!def) continue;
      if (!canClassEquip(def, classId)) {
        count += 1;
      }
    }
    return count;
  }

  /** Moves any equipped gear incompatible with `classId` safely back into the bag (or personal stash if bag is full) on Class Altar switch or save migration. */
  unequipIncompatibleForClass(classId: ClassId): string[] {
    const removed: string[] = [];
    for (const slot of EQUIP_SLOTS) {
      const eq = this.equipment[slot];
      if (!eq) continue;
      const def = ITEMS[eq.defId];
      if (!def) continue;
      if (!canClassEquip(def, classId)) {
        if (this.bag.length < this.bagCapacity) {
          this.bag.push(eq);
        } else if (this.stash.length < MAX_STASH_SLOTS) {
          this.stash.push(eq);
        } else {
          // Last-resort controlled headroom (saveSystem MAX_SAVED_ITEMS headroom preserves it without truncation)
          this.bag.push(eq);
        }
        delete this.equipment[slot];
        removed.push(def.name);
      }
    }
    return removed;
  }

  dismantleBagItem(uid: string): { ok: boolean; shards: number; itemName: string; reason?: string } {
    const idx = this.bag.findIndex((b) => b.uid === uid);
    if (idx < 0) return { ok: false, shards: 0, itemName: "", reason: "Không tìm thấy vật phẩm." };
    const item = this.bag[idx];
    const def = ITEMS[item.defId];
    if (!def || def.category !== "equipment") {
      return { ok: false, shards: 0, itemName: def?.name ?? "", reason: "Chỉ có thể phân rã trang bị." };
    }
    const shards = getDismantleShardYield(item);
    this.bag.splice(idx, 1);
    this.addItem("mat_prism_shard", shards, 0);
    return { ok: true, shards, itemName: def.name };
  }

  getItemSellValue(item: ItemInstance, fullStack = false): number {
    const def = ITEMS[item.defId];
    if (!def) return 0;
    if (def.category === "equipment") {
      return def.sellPrice + item.enhanceLevel * 12;
    }
    return def.sellPrice * (fullStack ? item.qty : 1);
  }

  sellBagItem(uid: string): number {
    const idx = this.bag.findIndex((b) => b.uid === uid);
    if (idx < 0) return 0;
    const item = this.bag[idx];
    const unitVal = this.getItemSellValue(item, false);
    if (unitVal <= 0) return 0;
    this.gold += unitVal;
    if (item.qty > 1) {
      item.qty -= 1;
    } else {
      this.bag.splice(idx, 1);
    }
    return unitVal;
  }

  /** Sells every selected bag stack at once after user confirmation and returns sold count + gold earned. */
  sellMultipleFromBag(uids: string[]): { soldCount: number; totalGold: number } {
    const picked = new Set(uids);
    let soldCount = 0;
    let totalGold = 0;
    for (let i = this.bag.length - 1; i >= 0; i--) {
      const item = this.bag[i];
      if (!picked.has(item.uid)) continue;
      const val = this.getItemSellValue(item, true);
      totalGold += val;
      soldCount += ITEMS[item.defId]?.category === "equipment" ? 1 : item.qty;
      this.bag.splice(i, 1);
    }
    this.gold += totalGold;
    return { soldCount, totalGold };
  }

  /** Scores an equipment item to identify upgrades for "Equip Best". */
  computeEquipScore(item: ItemInstance): number {
    const def = ITEMS[item.defId];
    if (!def || def.category !== "equipment") return -1;
    const st = getItemEffectiveStats(item);
    const rarityIdx = RARITY_INFO[def.rarity].tier;
    return (
      st.atk * 4.5 +
      st.mag * 3.8 +
      st.def * 3.2 +
      st.maxHp * 0.45 +
      st.crit * 3.0 +
      st.critDmgPct * 1.2 +
      st.aspdPct * 1.9 +
      st.spd * 2.0 +
      st.elementBonus * 1.8 +
      st.maxStamina * 0.5 +
      st.poiseBreakPct * 1.1 +
      st.armorPenPct * 1.6 +
      st.projDmgPct * 1.8 +
      st.projSpeedPct * 0.7 +
      st.rangePct * 0.9 +
      Math.abs(st.skillCdPct) * 1.6 +
      (def.passiveId ? 18 : 0) +
      rarityIdx * 4
    );
  }

  /** Automatically equips the highest-scoring compatible item from bag for each of the 5 slots. */
  equipBestForClass(
    classId: ClassId,
    playerLevel: number | undefined = this.ownerLevel
  ): { equipped: { slot: EquipSlot; itemName: string }[] } {
    const equipped: { slot: EquipSlot; itemName: string }[] = [];
    for (const slot of EQUIP_SLOTS) {
      const cur = this.equipment[slot];
      let bestScore = cur ? this.computeEquipScore(cur) : -1;
      let bestUid: string | null = null;
      for (const bagIt of this.bag) {
        const def = ITEMS[bagIt.defId];
        if (!def || def.category !== "equipment" || def.slot !== slot) continue;
        if (!canEquipItem(bagIt, classId, playerLevel).ok) continue;
        const sc = this.computeEquipScore(bagIt);
        if (sc > bestScore) {
          bestScore = sc;
          bestUid = bagIt.uid;
        }
      }
      if (bestUid) {
        const res = this.equipFromBag(bestUid, classId, playerLevel);
        if (res.ok && res.slot) {
          const nowEq = this.equipment[res.slot];
          const nm = nowEq ? ITEMS[nowEq.defId]?.name ?? nowEq.defId : bestUid;
          equipped.push({ slot: res.slot, itemName: nm });
        }
      }
    }
    return { equipped };
  }

  // =========================================================================
  // 5-CATEGORY DUNGEON QUEST LAYER: WEAPONS / ARMORS / RINGS / ABILITIES / COSMETICS
  // =========================================================================

  getDungeonCategories() {
    return DUNGEON_QUEST_CATEGORIES;
  }

  getEquippedAbilityId(): WeaponSkillId | null {
    return this.equippedAbilityId;
  }

  setEquippedAbilityId(
    abilityId: WeaponSkillId | null,
    classId?: ClassId
  ): { ok: boolean; abilityId: WeaponSkillId | null; reason?: string } {
    if (!abilityId) {
      this.equippedAbilityId = null;
      return { ok: true, abilityId: null };
    }
    if (!WEAPON_SKILLS[abilityId]) {
      return {
        ok: false,
        abilityId: this.equippedAbilityId,
        reason: "Kỹ năng không tồn tại.",
      };
    }
    if (classId) {
      const available = this.getAvailableAbilityIds(classId);
      if (!available.includes(abilityId)) {
        return {
          ok: false,
          abilityId: this.equippedAbilityId,
          reason: "Chưa mở khóa kỹ năng này hoặc không phù hợp Class hiện tại.",
        };
      }
    }
    this.equippedAbilityId = abilityId;
    return { ok: true, abilityId };
  }

  getAvailableAbilityIds(classId: ClassId, includeStash = true): WeaponSkillId[] {
    const equippedWeaponDef = this.getValidEquippedWeapon(classId);
    const weaponDef = equippedWeaponDef ? ITEMS[equippedWeaponDef.defId] ?? null : null;
    const equippedIds = EQUIP_SLOTS.map((slot) => this.equipment[slot]?.defId).filter(
      (id): id is string => Boolean(id)
    );
    const owned = includeStash ? [...this.bag, ...this.stash] : this.bag;
    return getAvailableAbilityIds(classId, weaponDef, owned, equippedIds);
  }

  getActiveWeaponSkillDef(classId: ClassId): WeaponSkillDef | null {
    if (this.equippedAbilityId && WEAPON_SKILLS[this.equippedAbilityId]) {
      const available = this.getAvailableAbilityIds(classId);
      if (available.includes(this.equippedAbilityId)) {
        return WEAPON_SKILLS[this.equippedAbilityId];
      }
    }
    const wpn = this.getValidEquippedWeapon(classId);
    return wpn ? getWeaponSkillForItem(wpn.defId) : null;
  }

  getCosmeticEntries(progress?: CosmeticUnlockState): {
    titles: CosmeticOptionEntry[];
    auras: CosmeticOptionEntry[];
    selectedTitle: string;
    selectedAura: string;
  } {
    const entries = getCosmeticCatalogEntries(progress);
    return {
      ...entries,
      selectedTitle: this.selectedTitle,
      selectedAura: this.selectedAura,
    };
  }

  getItemsByDungeonCategory(category: DungeonQuestCategory): {
    equipped: boolean;
    slot?: EquipSlot;
    item: ItemInstance;
    def: ItemDef;
    requiredLevel: number;
  }[] {
    const out: {
      equipped: boolean;
      slot?: EquipSlot;
      item: ItemInstance;
      def: ItemDef;
      requiredLevel: number;
    }[] = [];
    for (const slot of EQUIP_SLOTS) {
      const eq = this.equipment[slot];
      if (!eq) continue;
      const def = ITEMS[eq.defId];
      if (!def || getDungeonQuestCategory(def) !== category) continue;
      out.push({
        equipped: true,
        slot,
        item: eq,
        def,
        requiredLevel: getItemRequiredLevel(def, eq),
      });
    }
    for (const b of this.bag) {
      const def = ITEMS[b.defId];
      if (!def || getDungeonQuestCategory(def) !== category) continue;
      out.push({
        equipped: false,
        slot: def.slot,
        item: b,
        def,
        requiredLevel: getItemRequiredLevel(def, b),
      });
    }
    return out;
  }

  getAllEquipmentInstances(): { slotLabel: string; equipped: boolean; item: ItemInstance }[] {
    const out: { slotLabel: string; equipped: boolean; item: ItemInstance }[] = [];
    for (const slot of EQUIP_SLOTS) {
      const eq = this.equipment[slot];
      if (eq) out.push({ slotLabel: slot, equipped: true, item: eq });
    }
    for (const b of this.bag) {
      const def = ITEMS[b.defId];
      if (def?.category === "equipment") {
        out.push({ slotLabel: def.slot ?? "weapon", equipped: false, item: b });
      }
    }
    return out;
  }

  getActivePassives(classId?: ClassId): Set<string> {
    const set = new Set<string>();
    for (const slot of EQUIP_SLOTS) {
      const eq = this.equipment[slot];
      if (!eq) continue;
      const def = ITEMS[eq.defId];
      if (!def || (classId && !canClassEquip(def, classId))) continue;
      if (def.passiveId) set.add(def.passiveId);
    }
    return set;
  }

  getActiveExoticMods(classId?: ClassId): Set<ExoticSkillModId> {
    const set = new Set<ExoticSkillModId>();
    for (const slot of EQUIP_SLOTS) {
      const eq = this.equipment[slot];
      if (!eq) continue;
      const def = ITEMS[eq.defId];
      if (!def || (classId && !canClassEquip(def, classId))) continue;
      if (def.exoticModId) set.add(def.exoticModId);
    }
    return set;
  }

  getTotalEquipBonuses(classId?: ClassId, playerLevel?: number): NormalizedEquipStats {
    const sum: NormalizedEquipStats = {
      atk: 0,
      mag: 0,
      def: 0,
      maxHp: 0,
      spd: 0,
      aspdPct: 0,
      moveSpeedPct: 0,
      crit: 0,
      critDmgPct: 0,
      lifestealPct: 0,
      fireResPct: 0,
      elementBonus: 0,
      maxStamina: 0,
      staminaCostPct: 0,
      poiseBreakPct: 0,
      skillCdPct: 0,
      projDmgPct: 0,
      projSpeedPct: 0,
      rangePct: 0,
      armorPenPct: 0,
    };
    const scalePos = (val: number, sync: number): number =>
      sync >= 1 || val <= 0 ? val : Math.round(val * sync);
    const scaleNeg = (val: number, sync: number): number =>
      sync >= 1 || val >= 0 ? val : Math.round(val * sync);
    for (const slot of EQUIP_SLOTS) {
      const eq = this.equipment[slot];
      if (!eq) continue;
      const def = ITEMS[eq.defId];
      if (!def || (classId && !canClassEquip(def, classId))) continue;
      const st = getItemEffectiveStats(eq);
      const sync =
        typeof playerLevel === "number" && Number.isFinite(playerLevel)
          ? computeEquipLevelSyncFactor(getItemTier(def), playerLevel)
          : 1;
      sum.atk += scalePos(st.atk, sync);
      sum.mag += scalePos(st.mag, sync);
      sum.def += scalePos(st.def, sync);
      sum.maxHp += scalePos(st.maxHp, sync);
      sum.spd += scalePos(st.spd, sync);
      sum.aspdPct += scalePos(st.aspdPct, sync);
      sum.moveSpeedPct += scalePos(st.moveSpeedPct, sync);
      sum.crit += sync >= 1 || st.crit <= 0 ? st.crit : Math.round(st.crit * sync * 10) / 10;
      sum.critDmgPct += scalePos(st.critDmgPct, sync);
      sum.lifestealPct += scalePos(st.lifestealPct, sync);
      sum.fireResPct += scalePos(st.fireResPct, sync);
      sum.elementBonus += scalePos(st.elementBonus, sync);
      sum.maxStamina += scalePos(st.maxStamina, sync);
      sum.staminaCostPct += scaleNeg(st.staminaCostPct, sync);
      sum.poiseBreakPct += scalePos(st.poiseBreakPct, sync);
      sum.skillCdPct += scaleNeg(st.skillCdPct, sync);
      sum.projDmgPct += scalePos(st.projDmgPct, sync);
      sum.projSpeedPct += scalePos(st.projSpeedPct, sync);
      sum.rangePct += scalePos(st.rangePct, sync);
      sum.armorPenPct += scalePos(st.armorPenPct, sync);
    }
    return sum;
  }

  /** Returns stat delta if `candidate` were equipped in place of current slot item. */
  compareWithEquipped(candidate: ItemInstance): NormalizedEquipStats | null {
    const def = ITEMS[candidate.defId];
    if (!def || def.category !== "equipment" || !def.slot) return null;
    const candStats = getItemEffectiveStats(candidate);
    const cur = this.equipment[def.slot];
    if (!cur) return candStats;
    if (cur.uid === candidate.uid) {
      return {
        atk: 0,
        mag: 0,
        def: 0,
        maxHp: 0,
        spd: 0,
        aspdPct: 0,
        moveSpeedPct: 0,
        crit: 0,
        critDmgPct: 0,
        lifestealPct: 0,
        fireResPct: 0,
        elementBonus: 0,
        maxStamina: 0,
        staminaCostPct: 0,
        poiseBreakPct: 0,
        skillCdPct: 0,
        projDmgPct: 0,
        projSpeedPct: 0,
        rangePct: 0,
        armorPenPct: 0,
      };
    }
    const curStats = getItemEffectiveStats(cur);
    return {
      atk: candStats.atk - curStats.atk,
      mag: candStats.mag - curStats.mag,
      def: candStats.def - curStats.def,
      maxHp: candStats.maxHp - curStats.maxHp,
      spd: candStats.spd - curStats.spd,
      aspdPct: candStats.aspdPct - curStats.aspdPct,
      moveSpeedPct: candStats.moveSpeedPct - curStats.moveSpeedPct,
      crit: candStats.crit - curStats.crit,
      critDmgPct: candStats.critDmgPct - curStats.critDmgPct,
      lifestealPct: candStats.lifestealPct - curStats.lifestealPct,
      fireResPct: candStats.fireResPct - curStats.fireResPct,
      elementBonus: candStats.elementBonus - curStats.elementBonus,
      maxStamina: candStats.maxStamina - curStats.maxStamina,
      staminaCostPct: candStats.staminaCostPct - curStats.staminaCostPct,
      poiseBreakPct: candStats.poiseBreakPct - curStats.poiseBreakPct,
      skillCdPct: candStats.skillCdPct - curStats.skillCdPct,
      projDmgPct: candStats.projDmgPct - curStats.projDmgPct,
      projSpeedPct: candStats.projSpeedPct - curStats.projSpeedPct,
      rangePct: candStats.rangePct - curStats.rangePct,
      armorPenPct: candStats.armorPenPct - curStats.armorPenPct,
    };
  }

  getWeaponEnhanceLevel(): number {
    return this.equipment.weapon?.enhanceLevel ?? 0;
  }

  /** Returns active Set Bonuses for any equipped setId >= 2 pieces. */
  getActiveSetBonuses(classId?: ClassId): ActiveSetStatus[] {
    const counts: Record<string, number> = {};
    for (const slot of EQUIP_SLOTS) {
      const eq = this.equipment[slot];
      const def = eq ? ITEMS[eq.defId] : undefined;
      if (def && classId && !canClassEquip(def, classId)) continue;
      if (def?.setId && ALL_SET_BONUSES[def.setId]) {
        counts[def.setId] = (counts[def.setId] ?? 0) + 1;
      }
    }
    const out: ActiveSetStatus[] = [];
    for (const [setId, count] of Object.entries(counts)) {
      const def = ALL_SET_BONUSES[setId];
      if (!def || count < 2) continue;
      out.push({
        def,
        count,
        maxPieces: def.maxPieces,
        twoActive: count >= 2,
        threeActive: def.maxPieces === 3 ? count >= 3 : false,
        fourActive: def.maxPieces === 4 ? count >= 4 : false,
      });
    }
    return out;
  }

  getActiveSetBonusStats(classId?: ClassId): NormalizedEquipStats {
    const sum: NormalizedEquipStats = {
      atk: 0,
      mag: 0,
      def: 0,
      maxHp: 0,
      spd: 0,
      aspdPct: 0,
      moveSpeedPct: 0,
      crit: 0,
      critDmgPct: 0,
      lifestealPct: 0,
      fireResPct: 0,
      elementBonus: 0,
      maxStamina: 0,
      staminaCostPct: 0,
      poiseBreakPct: 0,
      skillCdPct: 0,
      projDmgPct: 0,
      projSpeedPct: 0,
      rangePct: 0,
      armorPenPct: 0,
    };
    for (const st of this.getActiveSetBonuses(classId)) {
      const apply = (b: {
        atk?: number;
        mag?: number;
        def?: number;
        maxHp?: number;
        spd?: number;
        aspdPct?: number;
        moveSpeedPct?: number;
        crit?: number;
        critDmgPct?: number;
        lifestealPct?: number;
        fireResPct?: number;
        elementBonus?: number;
        poiseBreakPct?: number;
        projDmgPct?: number;
        projSpeedPct?: number;
        rangePct?: number;
        armorPenPct?: number;
      }) => {
        sum.atk += b.atk ?? 0;
        sum.mag += b.mag ?? 0;
        sum.def += b.def ?? 0;
        sum.maxHp += b.maxHp ?? 0;
        sum.spd += b.spd ?? 0;
        sum.aspdPct += b.aspdPct ?? 0;
        sum.moveSpeedPct += b.moveSpeedPct ?? 0;
        sum.crit += b.crit ?? 0;
        sum.critDmgPct += b.critDmgPct ?? 0;
        sum.lifestealPct += b.lifestealPct ?? 0;
        sum.fireResPct += b.fireResPct ?? 0;
        sum.elementBonus += b.elementBonus ?? 0;
        sum.poiseBreakPct += b.poiseBreakPct ?? 0;
        sum.projDmgPct += b.projDmgPct ?? 0;
        sum.projSpeedPct += b.projSpeedPct ?? 0;
        sum.rangePct += b.rangePct ?? 0;
        sum.armorPenPct += b.armorPenPct ?? 0;
      };
      if (st.twoActive) apply(st.def.twoPiece);
      if (st.threeActive && st.def.threePiece) apply(st.def.threePiece);
      if (st.fourActive && st.def.fourPiece) apply(st.def.fourPiece);
    }
    return sum;
  }

  /** Finds the highest-tier consumable available in bag matching a hotkey group (hp/stamina/power/aegis). */
  findBestConsumableForGroup(group: ConsumableGroup): string | null {
    let bestId: string | null = null;
    let bestTier = -1;
    for (const b of this.bag) {
      if (b.qty <= 0) continue;
      const def = ITEMS[b.defId];
      if (!def || def.category !== "consumable") continue;
      const g = def.consumableSpec?.group;
      if (g !== group) continue;
      const t = getItemTier(def);
      if (t > bestTier) {
        bestTier = t;
        bestId = def.id;
      }
    }
    return bestId;
  }

  countConsumableGroup(group: ConsumableGroup): number {
    let total = 0;
    for (const b of this.bag) {
      const def = ITEMS[b.defId];
      if (def?.category === "consumable" && def.consumableSpec?.group === group) {
        total += b.qty;
      }
    }
    return total;
  }

  getHotkeyGroupForSlot(slot1Based: 1 | 2 | 3 | 4): ConsumableGroup {
    return CONSUMABLE_HOTKEY_GROUPS[slot1Based - 1] ?? "hp";
  }
}
