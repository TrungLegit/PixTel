import { ALL_ELEMENTS, INFUSABLE_ELEMENTS } from "../src/data/elements";
import { ENEMIES } from "../src/data/enemies";
import { ITEMS, canClassEquip, createItemInstance } from "../src/data/items";
import { rollEnemyDropTable } from "../src/data/lootTables";
import { MAP_CATALOG } from "../src/data/maps";
import { FORGE_RECIPES } from "../src/data/recipes";
import {
  EQUIP_SLOTS,
  type BiomeId,
  type CanonicalElement,
  type ClassId,
  type EquipSlot,
  type InfusableElement,
  type ItemInstance,
  type MapId,
  type Rarity,
  type StatAllocKey,
  type StatBonus,
} from "../src/data/types";
import { WAYPOINTS } from "../src/data/worldConfig";
import type {
  AuthoritativeAction,
  AuthoritativeCharacterSnapshot,
  PlayerNetSnapshot,
} from "../src/net/protocol";
import { ForgeSystem } from "../src/systems/forgeSystem";
import { GachaSystem, type GachaRollOutcome } from "../src/systems/gachaSystem";
import { InventorySystem } from "../src/systems/inventorySystem";
import type {
  AuthoritativeDirtyFlags,
  PlayerDataRepository,
} from "./playerDataRepository";

const VALID_CLASSES = new Set<ClassId>(["prism_knight", "chroma_mage", "bit_rogue", "pixel_tinker"]);
const VALID_ELEMENTS = new Set<CanonicalElement>(ALL_ELEMENTS);
const VALID_INFUSABLE = new Set<InfusableElement>(INFUSABLE_ELEMENTS);
const VALID_ALLOC_STATS = new Set<StatAllocKey>(["str", "vit", "agi", "crt"]);
const VALID_MAP_IDS = new Set<string>(Object.keys(MAP_CATALOG));
const DROP_TABLE_BIOMES = new Set<string>(["town", "meadow", "quartz", "amber", "ruins"]);
const HIGH_VALUE_RARITIES = new Set<Rarity>(["rare", "epic", "cursed", "legendary"]);

const MAX_COMBAT_XP_PER_MSG = 5_000;
const MAX_COMBAT_GOLD_PER_MSG = 2_000;
const MAX_COMBAT_KILLS_PER_MSG = 20;
const MAX_COMBAT_REACTIONS_PER_MSG = 30;
const MAX_PICKUP_QTY = 999;
const MAX_SHOP_BUY_QTY = 99;
const RESPEC_GOLD_COST = 100;
const CLIENT_UID_RE = /^[A-Za-z0-9_-]{4,64}$/;

function isUidAvailable(inv: InventorySystem, uid: string): boolean {
  if (!CLIENT_UID_RE.test(uid)) return false;
  if (inv.bag.some((it) => it.uid === uid)) return false;
  if (inv.stash.some((it) => it.uid === uid)) return false;
  for (const slot of EQUIP_SLOTS) {
    if (inv.equipment[slot]?.uid === uid) return false;
  }
  return true;
}

function isServerHiddenRecipeUnlocked(
  recipe: (typeof FORGE_RECIPES)[number],
  state: AuthoritativeSessionState
): boolean {
  if (!recipe.isHidden && !recipe.isHiddenRecipe) return true;
  if (
    state.snapshot.progress.unlockedHiddenRecipes.includes(recipe.id) ||
    state.snapshot.progress.unlockedHiddenItems.includes(recipe.resultDefId)
  ) {
    return true;
  }
  if (recipe.hiddenUnlockRule === "dual_armor_owned") {
    return (
      state.inv.hasItemAnywhere("ar_bloodstone_plate") &&
      state.inv.hasItemAnywhere("ar_briar_cloak")
    );
  }
  if (recipe.hiddenUnlockRule === "vanguard_boss2_kill") {
    return false;
  }
  if (recipe.revealMaterialId && state.inv.countItem(recipe.revealMaterialId) > 0) {
    return true;
  }
  return false;
}

export interface AuthoritativeSessionState {
  snapshot: AuthoritativeCharacterSnapshot;
  inv: InventorySystem;
  forge: ForgeSystem;
  gacha: GachaSystem;
  dirty: AuthoritativeDirtyFlags;
  lastFlushAt: number;
  flushInFlight: Promise<void> | null;
}

export interface ActionExecutionResult {
  ok: boolean;
  message?: string;
  immediateFlush: boolean;
  snapshot: AuthoritativeCharacterSnapshot;
  gachaOutcomes?: GachaRollOutcome[];
}

export function createDefaultCharacterSnapshot(
  userId: string,
  username: string,
  isGuest: boolean,
  initialClass: ClassId = "prism_knight"
): AuthoritativeCharacterSnapshot {
  return {
    isGuest,
    profile: {
      userId,
      username,
      activeClass: initialClass,
      level: 1,
      xp: 0,
      xpNext: 100,
      gold: 0,
      hp: 120,
      statPoints: 0,
      allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
      respawnWaypointId: "wp_town",
      lastMapId: "town",
      lastX: 0,
      lastY: 0,
      updatedAt: new Date().toISOString(),
    },
    equipment: {},
    bag: [],
    stash: [],
    bagCapacity: 40,
    backpackTier: 0,
    progress: {
      unlockedElements: [],
      unlockedWaypoints: ["wp_town"],
      unlockedMapWaypoints: {},
      discoveredMapIds: ["town"],
      openedChests: {},
      defeatedBossIds: [],
      worldBossKills: {
        the_eraser: { kills: 0, lastKilledAt: null, lastShardId: null },
      },
      discoveredLore: [],
      unlockedHiddenItems: [],
      unlockedHiddenRecipes: [],
      quests: {},
      stats: {
        kills: 0,
        mined: 0,
        chestsOpened: 0,
        bossesDefeated: 0,
        reactionsTriggered: 0,
      },
      progression: {
        completedTrials: [],
        chronicleEntries: [],
        selectedTitle: "wanderer",
        selectedAura: "none",
      },
    },
  };
}

export function createAuthoritativeSession(
  snapshot: AuthoritativeCharacterSnapshot
): AuthoritativeSessionState {
  const inv = new InventorySystem();
  inv.loadState(snapshot.profile.gold, snapshot.equipment, snapshot.bag, {
    bagCapacity: snapshot.bagCapacity,
    backpackTier: snapshot.backpackTier,
    stash: snapshot.stash,
  });
  return {
    snapshot,
    inv,
    forge: new ForgeSystem(),
    gacha: new GachaSystem(),
    dirty: { profile: false, inventory: false, progress: false },
    lastFlushAt: Date.now(),
    flushInFlight: null,
  };
}

function syncSnapshotFromInventory(state: AuthoritativeSessionState): AuthoritativeCharacterSnapshot {
  state.snapshot.profile.gold = state.inv.gold;
  state.snapshot.equipment = { ...state.inv.equipment };
  state.snapshot.bag = state.inv.bag.map((item) => ({ ...item }));
  state.snapshot.stash = state.inv.stash.map((item) => ({ ...item }));
  state.snapshot.bagCapacity = state.inv.bagCapacity;
  state.snapshot.backpackTier = state.inv.backpackTier;
  state.snapshot.profile.updatedAt = new Date().toISOString();
  return state.snapshot;
}

function grantXpAndLevel(state: AuthoritativeSessionState, rawXp: number): void {
  const profile = state.snapshot.profile;
  profile.xp += Math.max(0, rawXp);
  while (profile.level < 100 && profile.xp >= profile.xpNext) {
    profile.xp -= profile.xpNext;
    profile.level += 1;
    profile.statPoints += 3;
    profile.xpNext = Math.round(100 * Math.pow(1.22, profile.level - 1));
  }
  if (profile.level >= 100) {
    profile.xp = Math.min(profile.xp, profile.xpNext);
  }
}

function sanitizeBonusStats(raw: unknown): StatBonus | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: Partial<StatBonus> = {};
  const allowed: (keyof StatBonus)[] = [
    "atk", "mag", "def", "maxHp", "spd", "aspdPct", "crit", "critRate",
    "critDmgPct", "moveSpeed", "moveSpeedPct", "lifestealPct", "fireResPct",
    "elementBonus", "maxStamina", "staminaCostPct", "poiseBreakPct", "skillCdPct",
  ];
  for (const key of allowed) {
    const v = src[key];
    if (typeof v === "number" && Number.isFinite(v)) {
      out[key] = Math.max(-500, Math.min(500, v));
    }
  }
  return Object.keys(out).length > 0 ? (out as StatBonus) : undefined;
}

export function applyAuthoritativeAction(
  state: AuthoritativeSessionState,
  action: AuthoritativeAction,
  serverId: string
): ActionExecutionResult {
  const fail = (message: string): ActionExecutionResult => ({
    ok: false,
    message,
    immediateFlush: false,
    snapshot: syncSnapshotFromInventory(state),
  });

  switch (action.type) {
    case "equip_item": {
      const idx = state.inv.bag.findIndex((it) => it.uid === action.itemUid);
      if (idx < 0) return fail("Không tìm thấy trang bị trong túi đồ.");
      const item = state.inv.bag[idx];
      const def = ITEMS[item.defId];
      if (!def || def.category !== "equipment" || !def.slot) {
        return fail("Vật phẩm không phải trang bị hợp lệ.");
      }
      if (!canClassEquip(def, state.snapshot.profile.activeClass)) {
        return fail("Trang bị này bị khóa theo Class khác.");
      }
      const res = state.inv.equipFromBag(action.itemUid, state.snapshot.profile.activeClass);
      if (!res.ok) return fail(res.reason ?? "Không thể trang bị vật phẩm.");
      state.dirty.inventory = true;
      return { ok: true, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    case "unequip_item": {
      if (!EQUIP_SLOTS.includes(action.slot)) return fail("Ô trang bị không hợp lệ.");
      const ok = state.inv.unequipSlot(action.slot);
      if (!ok) return fail("Không thể tháo trang bị (túi đầy hoặc ô trống).");
      state.dirty.inventory = true;
      return { ok: true, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    case "switch_class": {
      if (!VALID_CLASSES.has(action.classId)) return fail("Class không hợp lệ.");
      if (state.snapshot.profile.activeClass !== action.classId) {
        state.snapshot.profile.activeClass = action.classId;
        state.inv.unequipIncompatibleForClass(action.classId);
        state.dirty.profile = true;
        state.dirty.inventory = true;
      }
      return { ok: true, immediateFlush: true, snapshot: syncSnapshotFromInventory(state) };
    }

    case "allocate_stat": {
      if (!VALID_ALLOC_STATS.has(action.stat)) return fail("Chỉ số tiềm năng không hợp lệ.");
      const amount = Math.max(1, Math.min(100, Math.floor(action.amount ?? 1)));
      if (state.snapshot.profile.statPoints < amount) {
        return fail("Không đủ điểm tiềm năng.");
      }
      state.snapshot.profile.statPoints -= amount;
      state.snapshot.profile.allocatedStats[action.stat] += amount;
      state.dirty.profile = true;
      return { ok: true, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    case "respec_stats": {
      const alloc = state.snapshot.profile.allocatedStats;
      const total = alloc.str + alloc.vit + alloc.agi + alloc.crt;
      if (total <= 0) {
        return fail("Chưa có điểm tiềm năng nào được cộng để tẩy.");
      }
      if (state.inv.gold < RESPEC_GOLD_COST) {
        return fail(`Cần ${RESPEC_GOLD_COST}G để tẩy điểm tiềm năng.`);
      }
      state.inv.gold -= RESPEC_GOLD_COST;
      state.snapshot.profile.statPoints += total;
      state.snapshot.profile.allocatedStats = { str: 0, vit: 0, agi: 0, crt: 0 };
      state.dirty.profile = true;
      return { ok: true, immediateFlush: true, snapshot: syncSnapshotFromInventory(state) };
    }

    case "forge_enhance": {
      const dummyQuests = { recordEvent: () => {} } as never;
      const res = state.forge.enhanceItem(
        action.itemUid,
        state.inv,
        dummyQuests,
        Boolean(action.useCatalyst)
      );
      if (!res.ok) return fail(res.message);
      state.dirty.profile = true;
      state.dirty.inventory = true;
      return { ok: true, message: res.message, immediateFlush: true, snapshot: syncSnapshotFromInventory(state) };
    }

    case "forge_infuse": {
      if (!VALID_INFUSABLE.has(action.element)) return fail("Nguyên tố khảm không hợp lệ.");
      const dummyQuests = { recordEvent: () => {} } as never;
      const res = state.forge.infuseElement(action.itemUid, action.element, state.inv, dummyQuests);
      if (!res.ok) return fail(res.message);
      if (!state.snapshot.progress.unlockedElements.includes(action.element)) {
        state.snapshot.progress.unlockedElements.push(action.element);
        state.dirty.progress = true;
      }
      state.dirty.profile = true;
      state.dirty.inventory = true;
      return { ok: true, message: res.message, immediateFlush: true, snapshot: syncSnapshotFromInventory(state) };
    }

    case "forge_craft": {
      const recipe = FORGE_RECIPES.find((r) => r.id === action.recipeId);
      if (!recipe) return fail("Công thức chế tạo không tồn tại.");
      const isHiddenUnlocked = isServerHiddenRecipeUnlocked(recipe, state);
      const res = state.forge.craftRecipe(
        recipe.id,
        state.inv,
        state.snapshot.profile.level,
        isHiddenUnlocked
      );
      if (!res.ok) return fail(res.message);
      if (ITEMS[recipe.resultDefId]?.isHidden && !state.snapshot.progress.unlockedHiddenItems.includes(recipe.resultDefId)) {
        state.snapshot.progress.unlockedHiddenItems.push(recipe.resultDefId);
        state.dirty.progress = true;
      }
      state.dirty.profile = true;
      state.dirty.inventory = true;
      return { ok: true, message: res.message, immediateFlush: true, snapshot: syncSnapshotFromInventory(state) };
    }

    case "forge_random": {
      const uids = Array.isArray(action.itemUids)
        ? action.itemUids.filter((u): u is string => typeof u === "string")
        : [];
      const res = state.forge.forgeRandomEquipment(uids, state.inv, state.snapshot.profile.activeClass);
      if (!res.ok) return fail(res.message);
      state.dirty.profile = true;
      state.dirty.inventory = true;
      return { ok: true, message: res.message, immediateFlush: true, snapshot: syncSnapshotFromInventory(state) };
    }

    case "forge_reroll": {
      const res = state.forge.rerollSubstatsWithFateDie(action.itemUid, state.inv);
      if (!res.ok) return fail(res.message);
      state.dirty.inventory = true;
      return { ok: true, message: res.message, immediateFlush: true, snapshot: syncSnapshotFromInventory(state) };
    }

    case "gacha_roll": {
      const count = action.count === 5 ? 5 : 1;
      const res = state.gacha.roll(action.bannerId, count, state.inv);
      if (!res.ok) return fail(res.reason ?? "Không thể mở Rương Mùa.");
      state.dirty.profile = true;
      state.dirty.inventory = true;
      return {
        ok: true,
        immediateFlush: true,
        snapshot: syncSnapshotFromInventory(state),
        gachaOutcomes: res.outcomes,
      };
    }

    case "roll_enemy_drop": {
      const enemy = ENEMIES[action.enemyDefId];
      if (!enemy) return fail("Quái không tồn tại.");
      const targetMapId = action.mapId && VALID_MAP_IDS.has(action.mapId)
        ? action.mapId
        : state.snapshot.profile.lastMapId;
      const biomeForDrop = DROP_TABLE_BIOMES.has(targetMapId) ? (targetMapId as BiomeId) : undefined;
      const drops = rollEnemyDropTable(enemy.id, biomeForDrop);
      const [gMin, gMax] = enemy.gold;
      const goldGain = gMin + Math.floor(Math.random() * (Math.max(gMin, gMax) - gMin + 1));
      if (goldGain > 0) {
        state.inv.gold += goldGain;
        state.dirty.profile = true;
      }
      let hasHighValueDrop = Boolean(enemy.isBoss || enemy.isWorldBoss);
      for (const drop of drops) {
        const def = ITEMS[drop.itemId];
        if (!def) continue;
        const instance = createItemInstance(def.id, drop.qty, drop.enhanceLevel ?? 0);
        if (state.inv.addExistingInstance(instance)) {
          state.dirty.inventory = true;
          if (def.isHidden && !state.snapshot.progress.unlockedHiddenItems.includes(def.id)) {
            state.snapshot.progress.unlockedHiddenItems.push(def.id);
            state.dirty.progress = true;
          }
          if (def.isHidden || HIGH_VALUE_RARITIES.has(def.rarity)) {
            hasHighValueDrop = true;
          }
        }
      }
      return {
        ok: true,
        immediateFlush: hasHighValueDrop,
        snapshot: syncSnapshotFromInventory(state),
      };
    }

    case "pickup_loot": {
      const def = ITEMS[action.defId];
      if (!def) return fail("Vật phẩm không tồn tại.");
      const qty = def.category === "equipment"
        ? 1
        : Math.max(1, Math.min(MAX_PICKUP_QTY, Math.floor(action.qty || 1)));
      const enhanceLevel = def.category === "equipment"
        ? Math.max(0, Math.min(10, Math.floor(action.enhanceLevel ?? 0)))
        : 0;
      const instance: ItemInstance = createItemInstance(def.id, qty, enhanceLevel);
      if (action.itemUid && isUidAvailable(state.inv, action.itemUid)) {
        instance.uid = action.itemUid;
      }
      if (def.category === "equipment") {
        if (action.infusedElement && VALID_INFUSABLE.has(action.infusedElement)) {
          instance.infusedElement = action.infusedElement;
        }
        const bonus = sanitizeBonusStats(action.bonusStats);
        if (bonus) instance.bonusStats = bonus;
      }
      const added = state.inv.addExistingInstance(instance);
      if (!added) return fail("Túi đồ đã đầy.");
      if (def.isHidden && !state.snapshot.progress.unlockedHiddenItems.includes(def.id)) {
        state.snapshot.progress.unlockedHiddenItems.push(def.id);
        state.dirty.progress = true;
      }
      state.dirty.inventory = true;
      const isImportant = Boolean(action.isBossDrop) ||
        def.isHidden === true ||
        HIGH_VALUE_RARITIES.has(def.rarity);
      return { ok: true, immediateFlush: isImportant, snapshot: syncSnapshotFromInventory(state) };
    }

    case "shop_buy": {
      const def = ITEMS[action.defId];
      if (!def || typeof def.buyPrice !== "number" || def.buyPrice <= 0) {
        return fail("Vật phẩm này không được bán.");
      }
      const qty = def.category === "equipment"
        ? 1
        : Math.max(1, Math.min(MAX_SHOP_BUY_QTY, Math.floor(action.qty || 1)));
      const totalCost = def.buyPrice * qty;
      if (state.inv.gold < totalCost) return fail("Không đủ Vàng.");
      const instance = createItemInstance(def.id, qty, 0);
      if (action.itemUid && isUidAvailable(state.inv, action.itemUid)) {
        instance.uid = action.itemUid;
      }
      if (!state.inv.addExistingInstance(instance)) return fail("Túi đồ đã đầy.");
      state.inv.gold -= totalCost;
      state.dirty.profile = true;
      state.dirty.inventory = true;
      return { ok: true, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    case "shop_sell": {
      const qty = Math.max(1, Math.min(MAX_PICKUP_QTY, Math.floor(action.qty ?? 1)));
      let earned = 0;
      for (let i = 0; i < qty; i++) {
        const unitEarned = state.inv.sellBagItem(action.itemUid);
        if (unitEarned <= 0) break;
        earned += unitEarned;
      }
      if (earned <= 0) return fail("Không thể bán vật phẩm này.");
      state.dirty.profile = true;
      state.dirty.inventory = true;
      return { ok: true, message: `Đã bán nhận ${earned}G.`, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    case "dismantle_item": {
      const res = state.inv.dismantleBagItem(action.itemUid);
      if (!res.ok) return fail(res.reason ?? "Không thể phân rã trang bị này.");
      state.dirty.inventory = true;
      return { ok: true, message: `Đã phân rã ${res.itemName} (+${res.shards} Mảnh Lăng Kính).`, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    case "stash_deposit": {
      const res = state.inv.depositToStash(action.itemUid);
      if (!res.ok) return fail(res.reason ?? "Không thể cất vào Rương Cá Nhân.");
      state.dirty.inventory = true;
      return { ok: true, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    case "stash_withdraw": {
      const res = state.inv.withdrawFromStash(action.itemUid);
      if (!res.ok) return fail(res.reason ?? "Không thể lấy từ Rương Cá Nhân.");
      state.dirty.inventory = true;
      return { ok: true, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    case "stash_deposit_materials": {
      const moved = state.inv.depositAllMaterialsToStash();
      if (moved <= 0) return fail("Không có nguyên liệu thường nào trong túi để cất.");
      state.dirty.inventory = true;
      return { ok: true, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    case "use_consumable": {
      const def = ITEMS[action.defId];
      if (!def || def.category !== "consumable") {
        return fail("Vật phẩm không phải tiêu hao hợp lệ.");
      }
      if (!state.inv.consumeItem(action.defId, 1)) {
        return fail("Không còn vật phẩm tiêu hao này trong túi.");
      }
      state.dirty.inventory = true;
      return { ok: true, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    case "buy_backpack": {
      const res = state.inv.buyNextBackpackUpgrade();
      if (!res.ok) return fail(res.reason ?? "Không thể nâng cấp Balo.");
      state.dirty.profile = true;
      state.dirty.inventory = true;
      return { ok: true, immediateFlush: true, snapshot: syncSnapshotFromInventory(state) };
    }

    case "unlock_waypoint": {
      const mapId = action.mapId && VALID_MAP_IDS.has(action.mapId)
        ? action.mapId
        : state.snapshot.profile.lastMapId;
      const isLegacyWp = WAYPOINTS.some((w) => w.id === action.waypointId);
      const mapEntry = MAP_CATALOG[mapId];
      const isMapWp = "waypointIds" in mapEntry && mapEntry.waypointIds.includes(action.waypointId);
      if (!isLegacyWp && !isMapWp) return fail("Trụ Sắc Màu / Waypoint không hợp lệ.");
      if (isLegacyWp && !state.snapshot.progress.unlockedWaypoints.includes(action.waypointId)) {
        state.snapshot.progress.unlockedWaypoints.push(action.waypointId);
      }
      const list = state.snapshot.progress.unlockedMapWaypoints[mapId] ?? [];
      if (!list.includes(action.waypointId)) {
        state.snapshot.progress.unlockedMapWaypoints[mapId] = [...list, action.waypointId];
      }
      state.dirty.progress = true;
      return { ok: true, immediateFlush: true, snapshot: syncSnapshotFromInventory(state) };
    }

    case "unlock_element": {
      if (!VALID_ELEMENTS.has(action.element)) return fail("Nguyên tố không hợp lệ.");
      if (!state.snapshot.progress.unlockedElements.includes(action.element)) {
        state.snapshot.progress.unlockedElements.push(action.element);
        state.dirty.progress = true;
      }
      return { ok: true, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    case "record_boss_kill": {
      const enemy = ENEMIES[action.bossId];
      if (!enemy || (!enemy.isBoss && !enemy.isWorldBoss)) {
        return fail("Boss không hợp lệ.");
      }
      if (!state.snapshot.progress.defeatedBossIds.includes(action.bossId)) {
        state.snapshot.progress.defeatedBossIds.push(action.bossId);
      }
      state.snapshot.progress.stats.bossesDefeated += 1;
      if (action.bossId === "boss_the_eraser" || action.isWorldBoss) {
        state.snapshot.progress.worldBossKills.the_eraser.kills += 1;
        state.snapshot.progress.worldBossKills.the_eraser.lastKilledAt = new Date().toISOString();
        state.snapshot.progress.worldBossKills.the_eraser.lastShardId = serverId;
      }
      const xpGain = Math.max(0, Math.min(MAX_COMBAT_XP_PER_MSG, Math.round(action.xpGain ?? enemy.xp)));
      const goldGain = Math.max(0, Math.min(MAX_COMBAT_GOLD_PER_MSG, Math.round(action.goldGain ?? enemy.gold[1])));
      grantXpAndLevel(state, xpGain);
      state.inv.gold += goldGain;
      state.dirty.profile = true;
      state.dirty.progress = true;
      return { ok: true, immediateFlush: true, snapshot: syncSnapshotFromInventory(state) };
    }

    case "reward_combat": {
      const xpGain = Math.max(0, Math.min(MAX_COMBAT_XP_PER_MSG, Math.round(action.xpGain || 0)));
      const goldGain = Math.max(0, Math.min(MAX_COMBAT_GOLD_PER_MSG, Math.round(action.goldGain || 0)));
      const killsDelta = Math.max(0, Math.min(MAX_COMBAT_KILLS_PER_MSG, Math.floor(action.killsDelta ?? 0)));
      const reactionsDelta = Math.max(0, Math.min(MAX_COMBAT_REACTIONS_PER_MSG, Math.floor(action.reactionsDelta ?? 0)));
      if (xpGain > 0) grantXpAndLevel(state, xpGain);
      if (goldGain > 0) state.inv.gold += goldGain;
      if (killsDelta > 0) state.snapshot.progress.stats.kills += killsDelta;
      if (reactionsDelta > 0) state.snapshot.progress.stats.reactionsTriggered += reactionsDelta;
      if (xpGain > 0 || goldGain > 0) state.dirty.profile = true;
      if (killsDelta > 0 || reactionsDelta > 0) state.dirty.progress = true;
      return { ok: true, immediateFlush: false, snapshot: syncSnapshotFromInventory(state) };
    }

    default:
      return fail("Thao tác không được hỗ trợ.");
  }
}

export function applyAuthoritativePresence(
  state: AuthoritativeSessionState,
  clientSnapshot: PlayerNetSnapshot,
  mapId: MapId
): PlayerNetSnapshot {
  const profile = state.snapshot.profile;
  profile.lastMapId = mapId;
  profile.lastX = clientSnapshot.x;
  profile.lastY = clientSnapshot.y;
  profile.hp = Math.max(0, Math.min(clientSnapshot.maxHp, Math.round(clientSnapshot.hp)));
  state.dirty.profile = true;

  const authEquip: Record<EquipSlot, PlayerNetSnapshot["equip"][EquipSlot]> = {
    helmet: null,
    armor: null,
    weapon: null,
    boots: null,
    accessory: null,
  };
  for (const slot of EQUIP_SLOTS) {
    const item = state.inv.equipment[slot];
    if (!item) continue;
    authEquip[slot] = {
      defId: item.defId,
      enh: item.enhanceLevel,
      ...(item.infusedElement ? { inf: item.infusedElement } : {}),
    };
  }

  return {
    ...clientSnapshot,
    id: profile.userId,
    name: profile.username,
    isHost: false,
    classId: profile.activeClass,
    level: profile.level,
    equip: authEquip,
  };
}

export function validateMapTransition(
  state: AuthoritativeSessionState,
  targetMapId: MapId,
  enforceLevelGate = true
): { ok: boolean; reason?: string } {
  const entry = MAP_CATALOG[targetMapId];
  if (!entry) return { ok: false, reason: "Bản đồ không tồn tại." };
  if (enforceLevelGate && state.snapshot.profile.level < entry.minLevel) {
    return {
      ok: false,
      reason: `Cần đạt cấp ${entry.minLevel} để tiến vào ${entry.name}.`,
    };
  }
  state.snapshot.profile.lastMapId = targetMapId;
  if (!state.snapshot.progress.discoveredMapIds.includes(targetMapId)) {
    state.snapshot.progress.discoveredMapIds.push(targetMapId);
    state.dirty.progress = true;
  }
  state.dirty.profile = true;
  return { ok: true };
}

export class AuthoritativeStateManager {
  constructor(private readonly repository: PlayerDataRepository | null) {}

  async flushSession(state: AuthoritativeSessionState): Promise<void> {
    if (state.snapshot.isGuest) return;
    if (!this.repository?.flushAuthoritativeCharacter) return;
    if (!state.dirty.profile && !state.dirty.inventory && !state.dirty.progress) return;

    if (state.flushInFlight) {
      await state.flushInFlight;
      if (!state.dirty.profile && !state.dirty.inventory && !state.dirty.progress) return;
    }

    const dirtyCopy: AuthoritativeDirtyFlags = { ...state.dirty };
    syncSnapshotFromInventory(state);

    const run = this.repository
      .flushAuthoritativeCharacter(state.snapshot, dirtyCopy)
      .then(() => {
        if (dirtyCopy.profile) state.dirty.profile = false;
        if (dirtyCopy.inventory) state.dirty.inventory = false;
        if (dirtyCopy.progress) state.dirty.progress = false;
        state.lastFlushAt = Date.now();
      })
      .finally(() => {
        if (state.flushInFlight === run) state.flushInFlight = null;
      });

    state.flushInFlight = run;
    await run;
  }
}
