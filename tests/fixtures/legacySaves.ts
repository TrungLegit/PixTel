import { ITEMS } from "../../src/data/items";
import { TILE_SIZE } from "../../src/data/worldConfig";
import type { ItemInstance, SaveDataV2 } from "../../src/data/types";

export type LegacySaveFixtureId =
  | "fresh_starter"
  | "midgame_adventurer"
  | "endgame_veteran"
  | "full_bag_hoarder"
  | "dangerous_map_stranded"
  | "corrupted_partial_save";

function deepClone<T>(value: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function buildValidInventoryPool(count: number, uidPrefix: string): ItemInstance[] {
  const poolIds = [
    "pot_hp_small",
    "pot_hp",
    "pot_hp_greater",
    "pot_hp_supreme",
    "pot_elixir_chroma",
    "pot_stamina_minor",
    "pot_stamina",
    "pot_wind_surge",
    "pot_might_brew",
    "pot_tonic",
    "pot_overdrive_vial",
    "pot_coating",
    "charm_undying",
    "pot_aegis_flask",
    "mat_iron_ore",
    "mat_glitch_core",
    "mat_prism_shard",
    "mat_quartz_shard",
    "mat_amber_gem",
    "mat_void_prism",
    "mat_pigment_red",
    "mat_pigment_cyan",
    "mat_pigment_green",
    "mat_pigment_gold",
    "mat_pigment_void",
    "mat_pigment_chroma",
    "mat_pigment_wind",
    "mat_pigment_quake",
    "mat_warden_crest",
    "mat_crystal_heart",
    "mat_amber_fang",
    "mat_origin_star",
    "mat_ancient_sap",
    "mat_elder_core",
    "mat_blood_shard",
    "mat_eclipse_coal",
    "mat_meteor_shard",
    "mat_eclipse_heart",
    "wpn_meadow_edge",
    "wpn_meadow_wand",
    "wpn_leaf_daggers",
    "wpn_volt_blaster",
    "hlm_meadow_crest",
    "arm_meadow_mail",
    "bts_meadow_strider",
    "rng_breeze",
    "chp_overclock",
    "wpn_quartz_reaver",
    "hlm_quartz_visor",
    "arm_quartz_plate",
    "bts_quartz_greaves",
    "rng_quartz_eye",
    "chp_prism_core",
    "wpn_amber_fury",
    "wpn_amber_staff",
    "wpn_magma_fangs",
    "wpn_thermal_repeater",
    "hlm_amber_crown",
    "arm_amber_aegis",
    "bts_amber_treads",
    "rng_amber_heart",
    "chp_root_pulse",
    "wp_vanguard_chipped",
    "wp_briar_dagger",
    "wp_spark_staff",
    "ar_briar_cloak",
    "hm_moss_hood",
    "key_season_spring",
    "key_season_winter",
    "key_season_summer",
    "key_season_eclipse",
    "exo_helm_storm_crown",
    "exo_acc_twin_prism",
    "sea_wpn_spring_katana",
    "sea_hlm_spring_crown",
    "hid_craft_prism_blade",
    "hid_boss_warden_mantle",
    "cs_mirage_vial",
    "cs_fate_die",
    "acc_amulet_wind",
  ];

  const items: ItemInstance[] = [];
  for (let i = 0; i < count; i += 1) {
    const defId = poolIds[i % poolIds.length];
    const def = ITEMS[defId];
    const isEquip = def?.category === "equipment";
    items.push({
      uid: `${uidPrefix}_${i}`,
      defId,
      qty: isEquip ? 1 : (i % 9) + 1,
      enhanceLevel: isEquip ? (i % 6) : 0,
      ...(isEquip && i % 6 >= 5 ? { infusedElement: "chroma" as const } : {}),
      ...(isEquip && i % 2 === 0 ? { pityBonus: 10 } : {}),
    });
  }
  return items;
}

/** Fixture 1: Fresh level 1 V2 starter save standing in Meadow near Town. */
export function createFreshStarterV2(): SaveDataV2 {
  return {
    version: 2,
    savedAt: 1_732_000_000_000,
    classId: "prism_knight",
    player: {
      name: "TanBinh",
      x: 56 * TILE_SIZE + 8,
      y: 76 * TILE_SIZE + 8,
      hp: 100,
      level: 1,
      xp: 0,
      xpNext: 100,
      gold: 30,
      overdrive: 0,
      statPoints: 0,
      allocatedStats: { str: 0, vit: 0, agi: 0, crt: 0 },
      respawnWaypointId: "wp_town",
    },
    equipment: {},
    bag: [
      { uid: "fresh_pot_hp", defId: "pot_hp", qty: 2, enhanceLevel: 0 },
      { uid: "fresh_coating", defId: "pot_coating", qty: 1, enhanceLevel: 0 },
    ],
    bagCapacity: 40,
    backpackTier: 0,
    stash: [],
    autoSell: { maxRarity: "off", includeOffClass: false },
    unlockedWaypoints: ["wp_town"],
    openedChests: [],
    discoveredLore: [],
    unlockedHiddenItems: [],
    unlockedHiddenRecipes: [],
    defeatedBossIds: [],
    seenCutscenes: ["scene_intro"],
    tutorialCompleted: false,
    quests: {
      q_intro_slime: {
        questId: "q_intro_slime",
        state: "active",
        counts: { slimes: 2 },
        completions: 0,
      },
    },
    stats: {
      kills: 2,
      mined: 0,
      chestsOpened: 0,
      bossesDefeated: 0,
      reactionsTriggered: 0,
    },
  };
}

/** Fixture 2: Midgame level 8 V2 adventurer in Quartz with active/completed quests and infused gear. */
export function createMidgameAdventurerV2(): SaveDataV2 {
  return {
    version: 2,
    savedAt: 1_732_100_000_000,
    classId: "chroma_mage",
    player: {
      name: "LyraQuartz",
      x: 108 * TILE_SIZE + 8,
      y: 54 * TILE_SIZE + 8,
      hp: 215,
      level: 8,
      xp: 420,
      xpNext: 850,
      gold: 1450,
      overdrive: 45,
      statPoints: 4,
      allocatedStats: { str: 2, vit: 6, agi: 3, crt: 5 },
      respawnWaypointId: "wp_quartz_south",
    },
    equipment: {
      weapon: {
        uid: "mid_eq_wpn",
        defId: "wpn_chroma_scepter",
        qty: 1,
        enhanceLevel: 5,
        pityBonus: 15,
        infusedElement: "fire",
        bonusStats: { mag: 8, elementBonus: 10 },
      },
      helmet: {
        uid: "mid_eq_hlm",
        defId: "hlm_quartz_visor",
        qty: 1,
        enhanceLevel: 3,
      },
      armor: {
        uid: "mid_eq_arm",
        defId: "arm_quartz_plate",
        qty: 1,
        enhanceLevel: 4,
        bonusStats: { maxHp: 22 },
      },
      boots: {
        uid: "mid_eq_bts",
        defId: "bts_meadow_strider",
        qty: 1,
        enhanceLevel: 2,
      },
      accessory: {
        uid: "mid_eq_acc",
        defId: "rng_quartz_eye",
        qty: 1,
        enhanceLevel: 3,
        bonusStats: { critRate: 4 },
      },
    },
    bag: [
      { uid: "mid_bag_hp", defId: "pot_hp", qty: 8, enhanceLevel: 0 },
      { uid: "mid_bag_stam", defId: "pot_stamina", qty: 4, enhanceLevel: 0 },
      { uid: "mid_bag_coat", defId: "pot_coating", qty: 3, enhanceLevel: 0 },
      { uid: "mid_bag_qtz", defId: "mat_quartz_shard", qty: 15, enhanceLevel: 0 },
      { uid: "mid_bag_pig_red", defId: "mat_pigment_red", qty: 2, enhanceLevel: 0 },
      { uid: "mid_bag_iron", defId: "mat_iron_ore", qty: 12, enhanceLevel: 0 },
      {
        uid: "mid_bag_wand_backup",
        defId: "wpn_meadow_wand",
        qty: 1,
        enhanceLevel: 5,
        infusedElement: "volt",
      },
      { uid: "mid_bag_chip", defId: "chp_prism_core", qty: 1, enhanceLevel: 2 },
    ],
    bagCapacity: 50,
    backpackTier: 1,
    stash: [
      { uid: "mid_stash_core", defId: "mat_glitch_core", qty: 10, enhanceLevel: 0 },
      { uid: "mid_stash_mail", defId: "arm_meadow_mail", qty: 1, enhanceLevel: 1 },
    ],
    autoSell: { maxRarity: "common", includeOffClass: true },
    unlockedWaypoints: ["wp_town", "wp_meadow_east", "wp_meadow_west", "wp_quartz_south"],
    openedChests: ["camp_meadow_1", "camp_meadow_2", "camp_quartz_1"],
    discoveredLore: ["lore_town_prism", "lore_town_forge", "lore_meadow_oath"],
    unlockedHiddenItems: [],
    unlockedHiddenRecipes: [],
    defeatedBossIds: ["boss_xing_warden"],
    seenCutscenes: ["scene_intro", "scene_boss_warden"],
    tutorialCompleted: true,
    quests: {
      q_intro_slime: { questId: "q_intro_slime", state: "completed", counts: { slimes: 5 }, completions: 1 },
      q_lore_echo: { questId: "q_lore_echo", state: "completed", counts: { lore1: 1 }, completions: 1 },
      q_mine_crystal: { questId: "q_mine_crystal", state: "completed", counts: { mine: 3 }, completions: 1 },
      q_forge_enhance: { questId: "q_forge_enhance", state: "completed", counts: { enh: 1 }, completions: 1 },
      q_waypoint_meadow: { questId: "q_waypoint_meadow", state: "completed", counts: { wp: 1 }, completions: 1 },
      q_clear_camp: { questId: "q_clear_camp", state: "completed", counts: { chest: 1 }, completions: 1 },
      q_meadow_boss: { questId: "q_meadow_boss", state: "completed", counts: { boss_warden: 1 }, completions: 1 },
      q_quartz_boss: { questId: "q_quartz_boss", state: "active", counts: { boss_root: 0 }, completions: 0 },
      sq_kael_3: { questId: "sq_kael_3", state: "active", counts: { k_inf: 1, k_stk: 3 }, completions: 0 },
    },
    stats: {
      kills: 84,
      mined: 29,
      chestsOpened: 3,
      bossesDefeated: 1,
      reactionsTriggered: 31,
    },
  };
}

/** Fixture 3: Endgame level 20 V2 veteran in Ruins with +5/+8 infused gear, gacha pity, hidden unlocks, and shrines. */
export function createEndgameVeteranV2(): SaveDataV2 {
  return {
    version: 2,
    savedAt: 1_732_200_000_000,
    classId: "bit_rogue",
    player: {
      name: "VaelorShadow",
      x: 128 * TILE_SIZE + 8,
      y: 126 * TILE_SIZE + 8,
      hp: 580,
      level: 20,
      xp: 2800,
      xpNext: 5000,
      gold: 18500,
      overdrive: 100,
      statPoints: 12,
      allocatedStats: { str: 16, vit: 14, agi: 18, crt: 12 },
      respawnWaypointId: "wp_ruins_sanctum",
    },
    equipment: {
      weapon: {
        uid: "end_eq_wpn",
        defId: "wpn_quantum_blades",
        qty: 1,
        enhanceLevel: 8,
        pityBonus: 20,
        infusedElement: "void",
        bonusStats: { atk: 14, critRate: 6, critDmgPct: 25 },
      },
      helmet: {
        uid: "end_eq_hlm",
        defId: "hlm_prism_halo",
        qty: 1,
        enhanceLevel: 6,
        infusedElement: "chroma",
        bonusStats: { def: 6, maxHp: 45 },
      },
      armor: {
        uid: "end_eq_arm",
        defId: "arm_prism_mantle",
        qty: 1,
        enhanceLevel: 7,
        infusedElement: "wind",
        bonusStats: { def: 10, maxHp: 60 },
      },
      boots: {
        uid: "end_eq_bts",
        defId: "bts_void_walkers",
        qty: 1,
        enhanceLevel: 5,
        infusedElement: "volt",
        bonusStats: { moveSpeed: 5 },
      },
      accessory: {
        uid: "end_eq_acc",
        defId: "chp_eraser_zero",
        qty: 1,
        enhanceLevel: 6,
        infusedElement: "quake",
        bonusStats: { skillCdPct: -8, elementBonus: 12 },
      },
    },
    bag: [
      { uid: "end_bag_sup", defId: "pot_hp_supreme", qty: 12, enhanceLevel: 0 },
      { uid: "end_bag_elix", defId: "pot_elixir_chroma", qty: 5, enhanceLevel: 0 },
      { uid: "end_bag_charm", defId: "charm_undying", qty: 2, enhanceLevel: 0 },
      { uid: "end_bag_star", defId: "mat_origin_star", qty: 3, enhanceLevel: 0 },
      { uid: "end_bag_exo", defId: "exo_wpn_phantom_boomerang", qty: 1, enhanceLevel: 5, infusedElement: "wind" },
      { uid: "end_bag_sea", defId: "sea_wpn_summer_blades", qty: 1, enhanceLevel: 5, infusedElement: "fire" },
    ],
    bagCapacity: 80,
    backpackTier: 4,
    stash: [
      { uid: "end_stash_hid", defId: "hid_craft_eclipse_fangs", qty: 1, enhanceLevel: 7, infusedElement: "void" },
      { uid: "end_stash_key", defId: "key_season_eclipse", qty: 4, enhanceLevel: 0 },
      { uid: "end_stash_heart", defId: "mat_eclipse_heart", qty: 6, enhanceLevel: 0 },
    ],
    autoSell: { maxRarity: "rare", includeOffClass: false },
    unlockedWaypoints: [
      "wp_town",
      "wp_meadow_east",
      "wp_meadow_west",
      "wp_quartz_south",
      "wp_quartz_north",
      "wp_amber_north",
      "wp_amber_deep",
      "wp_ruins_gate",
      "wp_ruins_sanctum",
    ],
    openedChests: ["camp_meadow_boss", "camp_quartz_boss", "camp_amber_boss", "camp_ruins_boss"],
    discoveredLore: [
      "lore_town_prism",
      "lore_town_forge",
      "lore_meadow_oath",
      "lore_meadow_wind",
      "lore_quartz_tears",
      "lore_amber_pact",
      "lore_ruins_vaelor",
      "lore_ruins_sanctum",
    ],
    unlockedHiddenItems: ["hid_craft_eclipse_fangs", "hid_boss_eraser_edge", "hid_boss_null_treads"],
    unlockedHiddenRecipes: ["rec_hid_craft_eclipse_fangs", "rec_hid_craft_aethel_crown"],
    defeatedBossIds: ["boss_xing_warden", "boss_blight_root", "boss_gilded_null", "boss_the_eraser"],
    seenCutscenes: [
      "scene_intro",
      "scene_boss_warden",
      "scene_boss_blight",
      "scene_boss_gilded",
      "scene_boss_eraser",
      "scene_ending",
    ],
    tutorialCompleted: true,
    gachaState: {
      pityEpic: { banner_spring: 4, banner_eclipse: 7 },
      pityLegend: { banner_spring: 14, banner_eclipse: 22 },
      totalRolls: 68,
      history: [
        {
          itemId: "sea_wpn_spring_katana",
          rarity: "legendary",
          bannerId: "banner_spring",
          at: 1_732_150_000_000,
        },
        {
          itemId: "sea_hlm_eclipse_halo",
          rarity: "epic",
          bannerId: "banner_eclipse",
          at: 1_732_190_000_000,
        },
      ],
    },
    progression: {
      completedTrials: ["trial_meadow", "trial_quartz", "trial_amber", "trial_eraser_echo"],
      chronicleEntries: ["first_waypoint", "first_reaction", "first_lore", "first_trial"],
      selectedTitle: "trial_champion",
      selectedAura: "void",
    },
    quests: {
      q_final_eraser: { questId: "q_final_eraser", state: "completed", counts: { eraser: 1 }, completions: 1 },
      q_bounty_hunt: { questId: "q_bounty_hunt", state: "completable", counts: { any_mobs: 8 }, completions: 3 },
    },
    stats: {
      kills: 742,
      mined: 164,
      chestsOpened: 4,
      bossesDefeated: 9,
      reactionsTriggered: 245,
    },
  };
}

/** Fixture 4: Full-bag V2 hoarder (supports both 40/40 and 80/80 bag capacity + 80/80 stash + 5 equipped items). */
export function createFullBagHoarderV2(bagSlots: 40 | 80 = 80): SaveDataV2 {
  const backpackTier = bagSlots === 80 ? 4 : 0;
  return {
    version: 2,
    savedAt: 1_732_300_000_000,
    classId: "pixel_tinker",
    player: {
      name: "HoarderTinker",
      x: 52 * TILE_SIZE + 8,
      y: 108 * TILE_SIZE + 8,
      hp: 410,
      level: 16,
      xp: 1200,
      xpNext: 2600,
      gold: 9999,
      overdrive: 70,
      statPoints: 2,
      allocatedStats: { str: 10, vit: 10, agi: 8, crt: 10 },
      respawnWaypointId: "wp_amber_north",
    },
    equipment: {
      weapon: { uid: "hoarder_eq_wpn", defId: "wpn_singularity_cannon", qty: 1, enhanceLevel: 6, infusedElement: "volt" },
      helmet: { uid: "hoarder_eq_hlm", defId: "hlm_amber_crown", qty: 1, enhanceLevel: 5, infusedElement: "fire" },
      armor: { uid: "hoarder_eq_arm", defId: "arm_amber_aegis", qty: 1, enhanceLevel: 5, infusedElement: "quake" },
      boots: { uid: "hoarder_eq_bts", defId: "bts_amber_treads", qty: 1, enhanceLevel: 4 },
      accessory: { uid: "hoarder_eq_acc", defId: "rng_spectrum", qty: 1, enhanceLevel: 5, infusedElement: "chroma" },
    },
    bag: buildValidInventoryPool(bagSlots, `hoarder_bag_${bagSlots}`),
    bagCapacity: bagSlots,
    backpackTier,
    stash: buildValidInventoryPool(80, `hoarder_stash_${bagSlots}`),
    autoSell: { maxRarity: "off", includeOffClass: false },
    unlockedWaypoints: ["wp_town", "wp_meadow_east", "wp_quartz_south", "wp_amber_north"],
    openedChests: ["camp_meadow_boss", "camp_quartz_boss"],
    discoveredLore: ["lore_town_prism", "lore_amber_pact"],
    unlockedHiddenItems: ["hid_craft_nova_railgun"],
    unlockedHiddenRecipes: ["rec_hid_craft_nova_railgun"],
    defeatedBossIds: ["boss_xing_warden", "boss_blight_root"],
    seenCutscenes: ["scene_intro", "scene_boss_warden", "scene_boss_blight"],
    tutorialCompleted: true,
    quests: {
      q_amber_boss: { questId: "q_amber_boss", state: "active", counts: { boss_amber: 0 }, completions: 0 },
    },
    stats: {
      kills: 410,
      mined: 95,
      chestsOpened: 2,
      bossesDefeated: 2,
      reactionsTriggered: 112,
    },
  };
}

/** Fixture 5: Dangerous-map stranded saves (V2 deep inside Ruins/The Eraser AND V3 with invalid mapId "abyss_deleted"). */
export function createDangerousMapStrandedSaves(): {
  v2Ruins: SaveDataV2;
  v3InvalidMap: Record<string, unknown>;
} {
  const v2Ruins: SaveDataV2 = {
    version: 2,
    savedAt: 1_732_400_000_000,
    classId: "prism_knight",
    player: {
      name: "StrandedHero",
      x: 140 * TILE_SIZE,
      y: 140 * TILE_SIZE,
      hp: 350,
      level: 18,
      xp: 900,
      xpNext: 3400,
      gold: 4200,
      overdrive: 85,
      statPoints: 5,
      allocatedStats: { str: 14, vit: 16, agi: 6, crt: 8 },
      respawnWaypointId: "wp_ruins_sanctum",
    },
    equipment: {
      weapon: { uid: "str_eq_wpn", defId: "wpn_chroma_sovereign", qty: 1, enhanceLevel: 6, infusedElement: "prism" as never },
      armor: { uid: "str_eq_arm", defId: "arm_prism_mantle", qty: 1, enhanceLevel: 5, infusedElement: "fire" },
    },
    bag: [
      { uid: "str_bag_1", defId: "pot_hp_supreme", qty: 6, enhanceLevel: 0 },
      { uid: "str_bag_2", defId: "mat_void_prism", qty: 9, enhanceLevel: 0 },
    ],
    bagCapacity: 60,
    backpackTier: 2,
    stash: [{ uid: "str_stash_1", defId: "mat_amber_fang", qty: 3, enhanceLevel: 0 }],
    unlockedWaypoints: ["wp_town", "wp_ruins_gate", "wp_ruins_sanctum"],
    openedChests: ["camp_amber_boss"],
    discoveredLore: ["lore_ruins_vaelor", "lore_ruins_sanctum"],
    defeatedBossIds: ["boss_xing_warden", "boss_blight_root", "boss_gilded_null"],
    seenCutscenes: ["scene_intro", "scene_boss_eraser"],
    tutorialCompleted: true,
    quests: {
      q_final_eraser: { questId: "q_final_eraser", state: "active", counts: { eraser: 0 }, completions: 0 },
    },
    stats: {
      kills: 512,
      mined: 78,
      chestsOpened: 3,
      bossesDefeated: 3,
      reactionsTriggered: 160,
    },
  };
  // Use a valid infusable element on weapon so equipment preserves infusion too
  v2Ruins.equipment.weapon!.infusedElement = "chroma";

  const v3InvalidMap: Record<string, unknown> = {
    ...deepClone(v2Ruins),
    version: 3,
    mapId: "abyss_deleted",
    discoveredMapIds: ["meadow", "abyss_deleted"],
    player: {
      ...deepClone(v2Ruins.player),
      name: "StrandedAbyss",
      x: 140 * TILE_SIZE,
      y: 140 * TILE_SIZE,
      respawnWaypointId: "wp_abyss_99",
    },
  };

  return { v2Ruins, v3InvalidMap };
}

/** Fixture 6: Heavily corrupted/partial V2 save testing defensive sanitization & deterministic recovery. */
export function createCorruptedPartialSave(): Record<string, unknown> {
  return {
    version: 2,
    // savedAt intentionally omitted
    classId: "chroma_mage",
    player: {
      name: "  CorruptMage  ",
      x: Number.NaN,
      y: -999_999,
      hp: Number.NaN,
      level: 9999,
      xp: -250,
      xpNext: 0,
      gold: -5000,
      overdrive: 500,
      statPoints: Number.POSITIVE_INFINITY,
      // allocatedStats intentionally omitted
      respawnWaypointId: "../../bad_waypoint",
    },
    equipment: {
      weapon: { uid: "dup_uid_shared", defId: "wpn_chroma_scepter", qty: 1, enhanceLevel: 99, infusedElement: "ice" },
      helmet: { uid: "bad_hlm", defId: "not_a_helmet", qty: 1, enhanceLevel: 5 },
      armor: { uid: "corrupt_arm", defId: "arm_quartz_plate", qty: 1, enhanceLevel: -4 },
    },
    bag: [
      { uid: "dup_uid_shared", defId: "pot_hp", qty: 50_000, enhanceLevel: 8 },
      { uid: "invalid_item_1", defId: "bogus_def_id", qty: 3, enhanceLevel: 2 },
      { uid: "dup_uid_shared", defId: "mat_iron_ore", qty: 12, enhanceLevel: 0 },
      { uid: "", defId: "wpn_meadow_wand", qty: 1, enhanceLevel: 4, infusedElement: "bad_elem" },
    ],
    bagCapacity: 999,
    backpackTier: 99,
    stash: [
      { uid: "dup_uid_shared", defId: "mat_prism_shard", qty: 7, enhanceLevel: 0 },
      { uid: "invalid_stash_item", defId: "deleted_relic_404", qty: 1, enhanceLevel: 3 },
    ],
    unlockedWaypoints: ["wp_town", "../../pixtel_openworld_save_v3", "wp_town"],
    openedChests: ["camp_meadow_1", "bad/chest/path"],
    discoveredMapIds: ["abyss_deleted", "meadow"],
    gachaState: {
      pityEpic: "not-an-object",
      pityLegend: { banner_spring: -12, bad_nan: Number.NaN, valid_banner: 9 },
      totalRolls: Number.NaN,
      history: [
        { itemId: 123, bannerId: "banner_spring", rarity: "legendary", at: 100 },
        { itemId: "sea_wpn_spring_katana", bannerId: "banner_spring", rarity: "mythic_invalid", at: 100 },
        { itemId: "sea_wpn_spring_katana", bannerId: "banner_spring", rarity: "legendary", at: "bad_at" },
      ],
    },
    // quests intentionally omitted
    // stats intentionally omitted
  };
}

export function getLegacySaveFixtures(): Record<LegacySaveFixtureId, unknown> {
  return {
    fresh_starter: createFreshStarterV2(),
    midgame_adventurer: createMidgameAdventurerV2(),
    endgame_veteran: createEndgameVeteranV2(),
    full_bag_hoarder: createFullBagHoarderV2(80),
    dangerous_map_stranded: createDangerousMapStrandedSaves(),
    corrupted_partial_save: createCorruptedPartialSave(),
  };
}
