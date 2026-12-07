export type ClassId = "prism_knight" | "chroma_mage" | "bit_rogue" | "pixel_tinker" | "chroma_ranger";

export type BiomeId = "town" | "meadow" | "quartz" | "amber" | "ruins";

export type MapId = BiomeId | "marsh" | "beach" | "ice_cave" | "volcano" | "dungeon_sanctum";

export type ExpansionMapId = Exclude<MapId, BiomeId>;

export type Rarity = "common" | "uncommon" | "rare" | "epic" | "cursed" | "legendary";

export type ItemTier = 1 | 2 | 3 | 4 | 5;

export type StatAllocKey = "str" | "vit" | "agi" | "crt";

export type AllocatedStats = Record<StatAllocKey, number>;

export type GearVisualTier = "none" | "common" | "uncommon" | "rare" | "epic" | "legendary";

export interface HeroVisualLoadout {
  weaponTier: GearVisualTier;
  armorTier: GearVisualTier;
  ringTier: GearVisualTier;
  chipTier: GearVisualTier;
  weaponEnhance: number;
}

export type ClassRewardKey =
  | "starter_weapon"
  | "meadow_weapon"
  | "quartz_weapon"
  | "amber_weapon"
  | "ruins_weapon";

export interface ActiveBossLock {
  bossUid: number;
  bossDefId: string;
  bossName: string;
  cx: number;
  cy: number;
  radius: number;
}

export type ConsumableGroup = "hp" | "stamina" | "power" | "aegis";

export interface ConsumableSpec {
  group: ConsumableGroup;
  hpPct?: number;
  staminaPct?: number;
  speedPct?: number;
  atkPct?: number;
  critBonus?: number;
  defPct?: number;
  shieldSec?: number;
  invulnSec?: number;
  stealthSec?: number;
  overdriveGain?: number;
  durationSec?: number;
  cleanseSlow?: boolean;
}

export type EquipSlot = "weapon" | "helmet" | "armor" | "accessory";

export const EQUIP_SLOTS: readonly EquipSlot[] = [
  "weapon",
  "helmet",
  "armor",
  "accessory",
];

export type DungeonQuestCategory =
  | "weapons"
  | "armors"
  | "rings"
  | "abilities"
  | "cosmetics";

export const DUNGEON_QUEST_CATEGORIES: readonly DungeonQuestCategory[] = [
  "weapons",
  "armors",
  "rings",
  "abilities",
  "cosmetics",
];

export const DUNGEON_QUEST_CATEGORY_LABELS: Record<DungeonQuestCategory, string> = {
  weapons: "Weapons",
  armors: "Armors",
  rings: "Rings",
  abilities: "Abilities",
  cosmetics: "Cosmetics",
};

export function getDungeonQuestCategory(
  def: Pick<ItemDef, "category" | "slot" | "isCosmetic">,
): DungeonQuestCategory | null {
  if (def.category !== "equipment") return null;
  if (def.isCosmetic) return "cosmetics";
  if (def.slot === "weapon") return "weapons";
  if (def.slot === "helmet" || def.slot === "armor") return "armors";
  if (def.slot === "accessory") return "rings";
  return "cosmetics";
}

export type ItemType = "equipment" | "material" | "consumable";
export type ItemCategory = ItemType;

export type ItemIconKind =
  | "sword"
  | "axe"
  | "staff"
  | "dagger"
  | "gun"
  | "bow"
  | "crossbow"
  | "helmet"
  | "armor"
  | "boots"
  | "accessory"
  | "amulet"
  | "book"
  | "disc"
  | "totem"
  | "pigment"
  | "potion"
  | "ore"
  | "shard"
  | "core";

export type EquipVisualShape =
  | "hood"
  | "visor"
  | "crest"
  | "crown"
  | "halo"
  | "tunic"
  | "mail"
  | "plate"
  | "aegis"
  | "mantle"
  | "leather"
  | "strider"
  | "greaves"
  | "treads"
  | "void_step"
  | "blade"
  | "greatsword"
  | "halberd"
  | "staff"
  | "daggers"
  | "carbine"
  | "sovereign"
  | "shortbow"
  | "longbow"
  | "recurve_bow"
  | "elemental_bow"
  | "light_crossbow"
  | "heavy_crossbow"
  | "repeating_crossbow"
  | "precision_crossbow"
  | "ring_orb"
  | "chip_orb"
  | "halo_orb";

export type RangerWeaponFamily = "bow" | "crossbow";

export type RangerWeaponSubtype =
  | "shortbow"
  | "longbow"
  | "recurve_bow"
  | "elemental_bow"
  | "light_crossbow"
  | "heavy_crossbow"
  | "repeating_crossbow"
  | "precision_crossbow";

export interface RangerWeaponSpec {
  family: RangerWeaponFamily;
  subtype: RangerWeaponSubtype;
  attackSpeedMult: number;
  damageMult: number;
  critBonus?: number;
  critDmgBonus?: number;
  armorPenPct?: number;
  projectileSpeed: number;
  range: number;
  moveSpeedWhileAiming?: number;
  magazineSize?: number;
  reloadTime?: number;
  burstCount?: number;
  pierceCount?: number;
  chargeMaxSec?: number;
  element?: CanonicalElement;
  projectileColor?: string;
  trailColor?: string;
}

export interface EquipVisualStyle {
  outline: string;
  primary: string;
  accent: string;
  shape: EquipVisualShape;
  offsetX?: number;
  offsetY?: number;
}

export type InfusableElement =
  | "fire"
  | "ice"
  | "nature"
  | "volt"
  | "void"
  | "chroma"
  | "wind"
  | "quake";

export type CanonicalElement = InfusableElement | "prism";
export type ElementType = CanonicalElement | "poison";

export type EquipPassiveId =
  | "guard_breaker"
  | "reaction_amp"
  | "orbit_grimoire"
  | "stamina_flow"
  | "void_siphon"
  | "wind_dancer"
  | "chroma_blessing"
  | "quake_impact"
  | "restored_prism_surge"
  | "energy_siphon_magnet"
  | "set_resonance_echo";

export type WeaponSkillId =
  // Knight weapon skills
  | "ws_shield_bash"
  | "ws_gale_slash"
  | "ws_warden_cleave"
  | "ws_frost_crescent"
  | "ws_halberd_impale"
  | "ws_magma_eruption"
  | "ws_tectonic_slam"
  | "ws_prism_judgment"
  | "ws_seven_prism_arc"
  | "ws_void_sever"
  | "ws_crimson_reap"
  | "ws_thunder_smite"
  | "ws_sakura_iaido"
  | "ws_refract_lance"
  // Mage weapon skills
  | "ws_arcane_nova"
  | "ws_thorn_bloom"
  | "ws_chroma_vortex"
  | "ws_solar_flare"
  | "ws_starfall_barrage"
  | "ws_nebula_collapse"
  | "ws_blackhole_singularity"
  | "ws_phoenix_sweep"
  | "ws_blizzard_spire"
  | "ws_tri_prism_cascade"
  // Rogue weapon skills
  | "ws_shadow_step"
  | "ws_gale_daggers"
  | "ws_frame_skip"
  | "ws_blazing_flurry"
  | "ws_reaper_hook"
  | "ws_quantum_cross"
  | "ws_eclipse_ambush"
  | "ws_boomerang_chakram"
  | "ws_venom_flurry"
  | "ws_solstice_spin"
  // Tinker weapon skills
  | "ws_pulse_grenade"
  | "ws_arc_shotgun"
  | "ws_compile_turret"
  | "ws_napalm_mortar"
  | "ws_gravity_beam"
  | "ws_orbital_strike"
  | "ws_tesla_pylon"
  | "ws_homing_rockets"
  | "ws_eclipse_beam"
  | "ws_chrono_minefield"
  // Ranger weapon skills
  | "ws_quickstep_shot"
  | "ws_piercing_shot"
  | "ws_volley_rain"
  | "ws_elemental_arrow"
  | "ws_rapid_bolts"
  | "ws_siege_bolt"
  | "ws_repeater_salvo"
  | "ws_deadeye_snipe"
  | "ws_prism_quiver"
  | "ws_eclipse_ballista";

export type ExoticSkillModId =
  | "mod_chain_lightning"
  | "mod_dash_frost_nova"
  | "mod_flame_retaliate"
  | "mod_ult_void_rift"
  | "mod_dash_glitch_bomb"
  | "mod_dash_quake_stomp"
  | "mod_crit_meteor"
  | "mod_skill_twin_prism"
  | "mod_spring_bloom_heal"
  | "mod_winter_frost_barrier"
  | "mod_summer_solar_burn"
  | "mod_eclipse_void_echo";

export interface GachaSaveState {
  pityEpic: Record<string, number>;
  pityLegend: Record<string, number>;
  totalRolls: number;
  history: { itemId: string; rarity: Rarity; bannerId: string; at: number }[];
}

export type AutoSellMode = "off" | "common" | "uncommon" | "rare";

export interface AutoSellSettings {
  maxRarity: AutoSellMode;
  includeOffClass?: boolean;
}

export type HiddenSource = "craft_only" | "boss_only";

export interface HiddenCraftRecipeSpec {
  goldCost: number;
  materials: { defId: string; qty: number }[];
  requiredLevel?: number;
  revealMaterialId?: string;
  unlockHint: string;
}

export interface StatBonus {
  atk?: number;
  mag?: number;
  def?: number;
  maxHp?: number;
  hpRegen?: number;
  spd?: number;
  aspdPct?: number;
  crit?: number; // percentage points, e.g. 5 = +5%
  critRate?: number; // alias for crit
  critDmgPct?: number; // bonus crit damage % (e.g. 35 = +35% crit multiplier)
  moveSpeed?: number; // alias for spd
  moveSpeedPct?: number; // % speed modifier (e.g. -8 = -8% move speed)
  lifestealPct?: number; // % damage healed as HP
  fireResPct?: number; // % fire/burn damage reduction
  elementBonus?: number; // % bonus elemental & skill damage
  maxStamina?: number; // bonus max stamina capacity
  staminaCostPct?: number; // negative = reduced stamina cost (e.g. -15)
  poiseBreakPct?: number; // % bonus Bleach Shield break damage
  skillCdPct?: number; // negative = faster [E] cooldown
  projDmgPct?: number; // % bonus projectile & bow/crossbow damage
  projSpeedPct?: number; // % bonus projectile travel speed
  rangePct?: number; // % bonus projectile travel range
  armorPenPct?: number; // % enemy DEF ignored on hit
}

export interface ItemDef {
  id: string;
  name: string;
  category: ItemType;
  rarity: Rarity;
  tier?: ItemTier;
  slot?: EquipSlot;
  iconColor: string;
  iconKind?: ItemIconKind;
  spriteKey?: string;
  spritesheetCell?: [number, number];
  paperDollKey?: string;
  capeKey?: string;
  visualColor?: string;
  accentColor?: string;
  visualStyle?: EquipVisualStyle;
  requiredClass?: ClassId | "all";
  requiredLevel?: number;
  isCosmetic?: boolean;
  biomeTheme?: BiomeId;
  setId?: string;
  dismantleShards?: number;
  isHidden?: boolean;
  hiddenSource?: HiddenSource;
  sourceBossId?: string;
  hiddenDropChance?: number;
  hiddenHint?: string;
  craftRecipe?: HiddenCraftRecipeSpec;
  desc: string;
  lore?: string;
  passive?: import("../types/item").ItemPassive;
  passiveId?: EquipPassiveId;
  passiveDesc?: string;
  weaponSkillId?: WeaponSkillId;
  rangerSpec?: RangerWeaponSpec;
  exoticModId?: ExoticSkillModId;
  dropOnly?: boolean;
  exclusiveToMaps?: MapId[];
  seasonalBannerId?: string;
  gachaKeyBiome?: BiomeId;
  eventOnly?: boolean;
  tradable?: boolean;
  eventId?: string;
  innateElement?: CanonicalElement;
  pigmentElement?: InfusableElement;
  sellPrice: number;
  buyPrice?: number;
  baseStats?: StatBonus;
  consumableKind?:
    | "hp_potion"
    | "stamina_elixir"
    | "chroma_tonic"
    | "chroma_coating"
    | "undying_charm"
    | "mirage_vial"
    | "fate_die"
    | "rename_ticket";
  consumableSpec?: ConsumableSpec;
}

export interface ItemInstance {
  uid: string;
  defId: string;
  qty: number;
  enhanceLevel: number; // +0 .. +10 for equipment
  requiredLevel?: number; // minimum player level required to equip (tradable regardless)
  pityBonus?: number; // accumulated failstack % bonus (+0..+100)
  infusedElement?: InfusableElement; // unlocked at +5 via Chroma Pigments
  bonusStats?: StatBonus; // awakened substats rolled on Matrix Forge +1 success
}

export interface RecipeDef {
  id: string;
  resultDefId: string;
  goldCost: number;
  materials: { defId: string; qty: number }[];
  desc: string;
  requiredLevel?: number;
  isHidden?: boolean;
  isHiddenRecipe?: boolean;
  hiddenUnlockRule?: "vanguard_boss2_kill" | "dual_armor_owned";
  revealMaterialId?: string;
  unlockHint?: string;
}

export type QuestObjectiveKind =
  | "kill_enemy"
  | "kill_any"
  | "mine_resource"
  | "enhance_item"
  | "infuse_item"
  | "activate_waypoint"
  | "open_chest"
  | "read_lore"
  | "trigger_reaction";

export interface QuestObjectiveDef {
  id: string;
  kind: QuestObjectiveKind;
  targetId?: string; // enemyId, biomeId, or loreId
  required: number;
  label: string;
}

export interface QuestDef {
  id: string;
  chapter?: string;
  category?: "main" | "side" | "bounty";
  chainName?: string;
  recommendedLevel?: number;
  title: string;
  giverNpcId: string;
  prereqQuestId?: string;
  repeatable?: boolean;
  isMain?: boolean;
  summary: string;
  loreNote?: string;
  dialogueStart: string;
  dialogueActive: string;
  dialogueComplete: string;
  objectives: QuestObjectiveDef[];
  rewards: {
    gold: number;
    xp: number;
    items?: { defId: string; qty: number }[];
    classRewards?: ClassRewardKey[];
  };
}

export type QuestState = "available" | "active" | "completable" | "completed";

export interface QuestProgress {
  questId: string;
  state: QuestState;
  counts: Record<string, number>;
  completions: number;
}

export interface LoreTabletDef {
  id: string;
  chapter: string;
  title: string;
  biome: BiomeId;
  tx: number;
  ty: number;
  author: string;
  accent: string;
  excerpt: string;
  body: string[];
  rewardXp: number;
  rewardGold: number;
  rewardItem?: { defId: string; qty: number };
}

export interface WaypointDef {
  id: string;
  name: string;
  biome: BiomeId;
  tx: number;
  ty: number;
  restoreRadiusTiles: number;
  initiallyUnlocked?: boolean;
}

export type NpcKind =
  | "elder"
  | "blacksmith"
  | "merchant"
  | "gatekeeper"
  | "scout"
  | "artisan"
  | "scholar"
  | "herbalist"
  | "smelter"
  | "pyromancer"
  | "cryomancer"
  | "chronicle"
  | "curator";

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  kind: NpcKind;
  mapId?: MapId;
  tx: number;
  ty: number;
  accent: string;
  greeting: string;
}

export interface CampDef {
  id: string;
  biome: BiomeId;
  tx: number;
  ty: number;
  enemies: { typeId: string; count: number }[];
  hasLockedChest: boolean;
  chestRarity: Rarity;
  respawnSec: number;
}

export interface ResourceNodeDef {
  id: string;
  kind: "iron_vein" | "quartz_cluster" | "amber_crystal" | "void_crystal";
  biome: BiomeId;
  tx: number;
  ty: number;
  dropItemId: string;
  dropQty: [number, number];
  maxHp: number;
  respawnSec: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  biome: BiomeId;
  level: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  radius: number;
  aggroRadius: number;
  leashRadius: number;
  xp: number;
  gold: [number, number];
  isBoss?: boolean;
  isWorldBoss?: boolean;
  bleachShield?: number;
  elementAffinity?: CanonicalElement;
  elementWeakness?: CanonicalElement;
  ai:
    | "melee"
    | "ranged"
    | "flanker"
    | "bruiser"
    | "mini_root_golem"
    | "mini_quartz_knight"
    | "mini_amber_warrior"
    | "mini_void_gatekeeper"
    | "mini_chrono_arbiter"
    | "boss_warden"
    | "boss_root"
    | "boss_amber"
    | "boss_eraser";
  lootMaterials: { defId: string; chance: number }[];
  equipDropChance: number;
  minRarity: Rarity;
}

export type HeroGender = "male" | "female";

export interface SavedCharacterMeta {
  name: string;
  nameLocked: boolean;
  nameChangeCount: number;
  classId: ClassId;
  appearance: {
    gender: HeroGender;
  };
  createdAt: number;
  updatedAt: number;
}

export interface SaveDataV2 {
  version: number;
  schemaVersion?: number;
  savedAt: number;
  mapId?: MapId;
  accountId?: string;
  classId: ClassId;
  character?: SavedCharacterMeta;
  player: {
    name?: string;
    gender?: HeroGender;
    x: number;
    y: number;
    hp: number;
    level: number;
    xp: number;
    xpNext: number;
    gold: number;
    overdrive: number;
    statPoints?: number;
    allocatedStats?: AllocatedStats;
    respawnWaypointId: string;
  };
  equipment: Partial<Record<EquipSlot, ItemInstance>>;
  bag: ItemInstance[];
  bagCapacity?: number;
  backpackTier?: number;
  stash?: ItemInstance[];
  autoSell?: AutoSellSettings;
  unlockedWaypoints: string[];
  openedChests: string[];
  openedChestsByMap?: Partial<Record<MapId, string[]>>;
  unlockedMapWaypointsByMap?: Partial<Record<MapId, string[]>>;
  discoveredMapIds?: MapId[];
  unlockedPortalIds?: string[];
  dungeonChallengeTier?: number;
  equippedAbilityId?: WeaponSkillId;
  friendIds?: string[];
  discoveredLore?: string[];
  unlockedHiddenItems?: string[];
  unlockedHiddenRecipes?: string[];
  defeatedBossIds?: string[];
  seenCutscenes?: string[];
  tutorialCompleted?: boolean;
  gachaState?: GachaSaveState;
  progression?: {
    completedTrials: string[];
    chronicleEntries: string[];
    selectedTitle: string;
    selectedAura: string;
    profile?: import("./achievements").PlayerProfileCustomization;
    unlockedAchievements?: string[];
    achievementCounters?: Record<string, number>;
  };
  quests: Record<string, QuestProgress>;
  stats: {
    kills: number;
    mined: number;
    chestsOpened: number;
    bossesDefeated: number;
    reactionsTriggered?: number;
  };
}

export type SaveDataV3 = Omit<SaveDataV2, "version"> & { version: 3 };

export type LootSourceKind = "enemy" | "boss" | "chest" | "mine";

export type QualityWeights = Partial<Record<Rarity, number>>;

export interface LootConditions {
  minPlayerLevel?: number;
  firstClearOnly?: boolean;
  requiresRestoredBiome?: boolean;
  allowedClasses?: ClassId[];
  preferredClassBonus?: number;
}

export interface PityRule {
  poolId: string;
  softPityStart: number;
  softPityStep: number;
  hardPity: number;
  targetRarityOrItemIds: (Rarity | string)[];
}

export interface RolledDrop {
  itemId: string;
  qty: number;
  enhanceLevel: number;
  rarity?: Rarity;
  pityTriggered?: boolean;
}

export interface LootRollInput {
  mapId: MapId;
  sourceKind: LootSourceKind;
  sourceId: string;
  playerLevel: number;
  luck?: number;
  classId?: ClassId;
  alreadyCleared?: boolean;
  restoredBiome?: boolean;
  pityCounters?: Record<string, number>;
}

export interface LootRollOutcome {
  mapId: MapId;
  sourceKind: LootSourceKind;
  sourceId: string;
  drops: RolledDrop[];
  goldBonus: number;
  pityCounters: Record<string, number>;
  pityHitPoolId: string | null;
  softPityActive: boolean;
  hardPityTriggered: boolean;
  luckApplied: number;
  blockedReason: string | null;
}
