import { ENEMIES } from "./enemies";
import { canClassEquip, getItemTier, ITEMS, pickRandomEquipByRarity } from "./items";
import { EXPANSION_MAPS, MAP_CATALOG, MAP_REGISTRY } from "./maps";
import type {
  BiomeId,
  ClassId,
  LootConditions,
  LootRollInput,
  LootRollOutcome,
  LootSourceKind,
  MapId,
  PityRule,
  QualityWeights,
  Rarity,
  RolledDrop,
} from "./types";
import { WAYPOINTS, WORLD_CAMPS, WORLD_RESOURCES } from "./worldConfig";

export type {
  LootConditions,
  LootRollInput,
  LootRollOutcome,
  LootSourceKind,
  PityRule,
  QualityWeights,
  RolledDrop,
} from "./types";

export type LootRng = () => number;

export interface DropTableEntry {
  itemId: string;
  chance: number; // 0..1
  minQty?: number;
  maxQty?: number;
  enhanceLevel?: number;
  conditions?: LootConditions;
  exclusiveToMaps?: MapId[];
  luckScale?: number;
}

export interface EnemyDropTable {
  guaranteed?: DropTableEntry[];
  rolls: DropTableEntry[];
}

export interface SourceLootTable {
  sourceId: string;
  sourceKind: LootSourceKind;
  mapId: MapId;
  label: string;
  conditions?: LootConditions;
  qualityWeights: QualityWeights;
  exclusiveToMaps?: MapId[];
  exclusiveItemIds?: string[];
  pity?: PityRule;
  goldRange?: [number, number];
  guaranteed?: DropTableEntry[];
  rolls: DropTableEntry[];
  bonusEquipmentRolls?: number;
  equipmentEnhanceLevel?: number;
  maxEquipmentTier?: number;
  enhanceRange?: [number, number];
}

export interface MapSourceCell {
  safeZone: boolean;
  tables: Record<string, SourceLootTable>;
}

export interface MapSourceLootMatrixEntry {
  mapId: MapId;
  safeZone: boolean;
  exclusiveItemIds: string[];
  qualityWeights: QualityWeights;
  sources: Record<LootSourceKind, MapSourceCell>;
}

export interface LootMatrixGap {
  mapId: MapId;
  sourceKind: LootSourceKind | "matrix";
  sourceId: string;
  reason: string;
}

/**
 * Bảng tỷ lệ rơi đồ (Drop Table) cho quái thường, tinh anh các quần xã
 * và 4 Boss (Xing Warden, Blight Root, Gilded Null, World Boss The Eraser).
 */
export const ENEMY_DROP_TABLES: Record<string, EnemyDropTable> = {
  // === ĐỒNG CỎ XÁM (LV 1-5) ===
  null_slime: {
    rolls: [
      { itemId: "mat_glitch_core", chance: 0.72, minQty: 1, maxQty: 2 },
      { itemId: "pot_hp_small", chance: 0.25 },
      { itemId: "pot_stamina_minor", chance: 0.14 },
      { itemId: "hlm_meadow_crest", chance: 0.08 },
      { itemId: "hlm_ranger_hood", chance: 0.065 },
      { itemId: "wpn_meadow_edge", chance: 0.06 },
      { itemId: "wpn_leaf_daggers", chance: 0.05 },
      { itemId: "wpn_emerald_recurve", chance: 0.055 },
      { itemId: "ars_wpn_verdant_thornbow", chance: 0.05 },
      { itemId: "key_season_spring", chance: 0.045 },
    ],
  },
  ash_hopper: {
    rolls: [
      { itemId: "mat_glitch_core", chance: 0.74, minQty: 1, maxQty: 2 },
      { itemId: "mat_iron_ore", chance: 0.42, minQty: 1, maxQty: 2 },
      { itemId: "pot_hp", chance: 0.16 },
      { itemId: "pot_might_brew", chance: 0.12 },
      { itemId: "arm_meadow_mail", chance: 0.1 },
      { itemId: "arm_ranger_mantle", chance: 0.08 },
      { itemId: "rng_breeze", chance: 0.09 },
      { itemId: "ars_hlm_tidecaller_circlet", chance: 0.075 },
      { itemId: "mat_pigment_green", chance: 0.16 },
      { itemId: "wpn_meadow_wand", chance: 0.06 },
      { itemId: "wpn_volt_blaster", chance: 0.06 },
      { itemId: "wpn_scout_light_crossbow", chance: 0.06 },
      { itemId: "ars_wpn_tidal_bolter", chance: 0.055 },
      { itemId: "ars_wpn_knight_stormblade", chance: 0.055 },
      { itemId: "key_season_spring", chance: 0.055 },
    ],
  },
  thorn_archer: {
    rolls: [
      { itemId: "mat_glitch_core", chance: 0.74, minQty: 1, maxQty: 2 },
      { itemId: "mat_iron_ore", chance: 0.46, minQty: 1, maxQty: 2 },
      { itemId: "mat_pigment_green", chance: 0.2 },
      { itemId: "pot_stamina", chance: 0.18 },
      { itemId: "wpn_leaf_daggers", chance: 0.08 },
      { itemId: "wpn_volt_blaster", chance: 0.08 },
      { itemId: "wpn_emerald_recurve", chance: 0.09 },
      { itemId: "wpn_scout_light_crossbow", chance: 0.085 },
      { itemId: "ars_wpn_verdant_thornbow", chance: 0.08 },
      { itemId: "ars_wpn_tidal_bolter", chance: 0.075 },
      { itemId: "ars_wpn_tinker_nature_sprayer", chance: 0.065 },
      { itemId: "exp_wpn_neon_kukri", chance: 0.065 },
      { itemId: "exp_wpn_cryo_scattergun", chance: 0.065 },
      { itemId: "hlm_meadow_crest", chance: 0.1 },
      { itemId: "hlm_ranger_hood", chance: 0.09 },
      { itemId: "arm_ranger_mantle", chance: 0.085 },
      { itemId: "mat_ancient_sap", chance: 0.32 },
      { itemId: "hm_moss_hood", chance: 0.07 },
      { itemId: "cs_mirage_vial", chance: 0.09 },
      { itemId: "key_season_spring", chance: 0.06 },
    ],
  },
  root_golem: {
    rolls: [
      { itemId: "mat_iron_ore", chance: 0.9, minQty: 2, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 0.6, minQty: 1, maxQty: 2 },
      { itemId: "mat_pigment_green", chance: 0.35 },
      { itemId: "mat_ancient_sap", chance: 0.65, minQty: 1, maxQty: 2 },
      { itemId: "arm_meadow_mail", chance: 0.24 },
      { itemId: "arm_ranger_mantle", chance: 0.18 },
      { itemId: "hlm_ranger_hood", chance: 0.18 },
      { itemId: "wpn_meadow_edge", chance: 0.2 },
      { itemId: "wpn_meadow_wand", chance: 0.18 },
      { itemId: "wpn_emerald_recurve", chance: 0.18 },
      { itemId: "wpn_scout_light_crossbow", chance: 0.16 },
      { itemId: "ars_wpn_verdant_thornbow", chance: 0.14 },
      { itemId: "ars_wpn_knight_stormblade", chance: 0.13 },
      { itemId: "ars_wpn_mage_tidal_orb", chance: 0.13 },
      { itemId: "ars_wpn_tinker_nature_sprayer", chance: 0.13 },
      { itemId: "ars_rng_tectonic_sigil", chance: 0.15 },
      { itemId: "exp_wpn_glacier_halberd", chance: 0.14 },
      { itemId: "exp_wpn_prismatic_scepter", chance: 0.12 },
      { itemId: "exp_wpn_neon_kukri", chance: 0.12 },
      { itemId: "exp_wpn_cryo_scattergun", chance: 0.12 },
      { itemId: "wp_vanguard_chipped", chance: 0.18 },
      { itemId: "chp_overclock", chance: 0.12 },
      { itemId: "key_season_spring", chance: 0.14 },
    ],
  },

  // === RỪNG THẠCH ANH (LV 5-10) ===
  static_imp: {
    rolls: [
      { itemId: "mat_glitch_core", chance: 0.75, minQty: 1, maxQty: 2 },
      { itemId: "mat_quartz_shard", chance: 0.5, minQty: 1, maxQty: 2 },
      { itemId: "mat_pigment_gold", chance: 0.18 },
      { itemId: "pot_stamina", chance: 0.2 },
      { itemId: "pot_aegis_flask", chance: 0.1 },
      { itemId: "hlm_quartz_visor", chance: 0.1 },
      { itemId: "ars_arm_stormscale_coat", chance: 0.08 },
      { itemId: "ars_rng_cyclone_band", chance: 0.08 },
      { itemId: "rng_quartz_eye", chance: 0.08 },
      { itemId: "wpn_chroma_scepter", chance: 0.05 },
      { itemId: "wpn_volt_repeating_crossbow", chance: 0.075 },
      { itemId: "ars_wpn_stormfeather_bow", chance: 0.07 },
      { itemId: "ars_wpn_rogue_volt_fangs", chance: 0.065 },
      { itemId: "key_season_winter", chance: 0.05 },
      { itemId: "exo_wpn_tesla_coilgun", chance: 0.025 },
      { itemId: "exo_helm_storm_crown", chance: 0.02 },
    ],
  },
  bleach_hound: {
    rolls: [
      { itemId: "mat_glitch_core", chance: 0.78, minQty: 1, maxQty: 2 },
      { itemId: "mat_quartz_shard", chance: 0.55, minQty: 1, maxQty: 2 },
      { itemId: "mat_pigment_cyan", chance: 0.2 },
      { itemId: "pot_hp_greater", chance: 0.15 },
      { itemId: "wpn_glitch_fangs", chance: 0.08 },
      { itemId: "wpn_quartz_reaver", chance: 0.09 },
      { itemId: "wpn_frost_longbow", chance: 0.085 },
      { itemId: "ars_hlm_crystal_hawkeye", chance: 0.08 },
      { itemId: "ars_arm_windrunner_jerkin", chance: 0.08 },
      { itemId: "ars_wpn_venom_repeater", chance: 0.07 },
      { itemId: "exp_wpn_frostfang_edge", chance: 0.07 },
      { itemId: "key_season_winter", chance: 0.055 },
      { itemId: "exo_wpn_phantom_boomerang", chance: 0.028 },
      { itemId: "exo_helm_frost_gaze", chance: 0.022 },
    ],
  },
  quartz_stalker: {
    rolls: [
      { itemId: "mat_quartz_shard", chance: 0.85, minQty: 1, maxQty: 3 },
      { itemId: "mat_prism_shard", chance: 0.35 },
      { itemId: "mat_pigment_cyan", chance: 0.25 },
      { itemId: "arm_quartz_plate", chance: 0.14 },
      { itemId: "hlm_quartz_visor", chance: 0.12 },
      { itemId: "ars_hlm_crystal_hawkeye", chance: 0.1 },
      { itemId: "ars_arm_windrunner_jerkin", chance: 0.1 },
      { itemId: "wpn_prism_halberd", chance: 0.09 },
      { itemId: "wpn_pulse_carbine", chance: 0.09 },
      { itemId: "wpn_frost_longbow", chance: 0.09 },
      { itemId: "wpn_volt_repeating_crossbow", chance: 0.09 },
      { itemId: "ars_wpn_stormfeather_bow", chance: 0.08 },
      { itemId: "ars_wpn_venom_repeater", chance: 0.085 },
      { itemId: "ars_wpn_mage_quake_codex", chance: 0.075 },
      { itemId: "ars_wpn_tinker_magma_mortar", chance: 0.075 },
      { itemId: "exp_wpn_amber_railcarbine", chance: 0.07 },
      { itemId: "chp_quiver_feather", chance: 0.07 },
      { itemId: "acc_amulet_wind", chance: 0.08 },
      { itemId: "key_season_winter", chance: 0.06 },
      { itemId: "exo_wpn_thunder_halberd", chance: 0.025 },
      { itemId: "exo_helm_frost_gaze", chance: 0.025 },
      { itemId: "exo_wpn_venom_claws", chance: 0.035 },
    ],
  },
  quartz_knight: {
    rolls: [
      { itemId: "mat_quartz_shard", chance: 0.95, minQty: 2, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 0.7, minQty: 1, maxQty: 3 },
      { itemId: "mat_pigment_cyan", chance: 0.38 },
      { itemId: "arm_quartz_plate", chance: 0.24 },
      { itemId: "hlm_quartz_visor", chance: 0.22 },
      { itemId: "ars_hlm_crystal_hawkeye", chance: 0.18 },
      { itemId: "ars_arm_windrunner_jerkin", chance: 0.18 },
      { itemId: "ars_arm_stormscale_coat", chance: 0.16 },
      { itemId: "ars_rng_cyclone_band", chance: 0.16 },
      { itemId: "wpn_prism_halberd", chance: 0.18 },
      { itemId: "wpn_quartz_reaver", chance: 0.18 },
      { itemId: "wpn_frost_longbow", chance: 0.17 },
      { itemId: "wpn_volt_repeating_crossbow", chance: 0.17 },
      { itemId: "ars_wpn_stormfeather_bow", chance: 0.15 },
      { itemId: "ars_wpn_venom_repeater", chance: 0.14 },
      { itemId: "ars_wpn_mage_quake_codex", chance: 0.14 },
      { itemId: "ars_wpn_rogue_volt_fangs", chance: 0.14 },
      { itemId: "ars_wpn_tinker_magma_mortar", chance: 0.14 },
      { itemId: "exp_wpn_crimson_claymore", chance: 0.14 },
      { itemId: "exp_wpn_frostweaver_rod", chance: 0.14 },
      { itemId: "exp_wpn_frostfang_edge", chance: 0.12 },
      { itemId: "exp_wpn_amber_railcarbine", chance: 0.12 },
      { itemId: "rng_quartz_eye", chance: 0.16 },
      { itemId: "wp_spark_staff", chance: 0.14 },
      { itemId: "wp_briar_dagger", chance: 0.1 },
      { itemId: "cs_mirage_vial", chance: 0.16 },
      { itemId: "key_season_winter", chance: 0.18 },
      { itemId: "exo_wpn_thunder_halberd", chance: 0.09 },
      { itemId: "exo_wpn_phantom_boomerang", chance: 0.08 },
      { itemId: "exo_wpn_tesla_coilgun", chance: 0.08 },
      { itemId: "exo_helm_storm_crown", chance: 0.08 },
      { itemId: "exo_helm_frost_gaze", chance: 0.08 },
    ],
  },

  // === HẦM MỎ HỔ PHÁCH (LV 10-15) ===
  amber_beetle: {
    rolls: [
      { itemId: "mat_amber_gem", chance: 0.7, minQty: 1, maxQty: 2 },
      { itemId: "mat_iron_ore", chance: 0.55, minQty: 2, maxQty: 3 },
      { itemId: "mat_pigment_gold", chance: 0.24 },
      { itemId: "pot_hp_supreme", chance: 0.14 },
      { itemId: "arm_amber_aegis", chance: 0.11 },
      { itemId: "hlm_amber_crown", chance: 0.1 },
      { itemId: "wpn_thermal_repeater", chance: 0.06 },
      { itemId: "wpn_amber_heavy_crossbow", chance: 0.075 },
      { itemId: "ars_wpn_void_arbalest", chance: 0.065 },
      { itemId: "ars_arm_abyssal_carapace", chance: 0.07 },
      { itemId: "hlm_deadeye_monocle", chance: 0.06 },
      { itemId: "arm_galeforce_brigandine", chance: 0.06 },
      { itemId: "key_season_summer", chance: 0.055 },
      { itemId: "exo_armor_magma_core", chance: 0.025 },
      { itemId: "exo_boots_quake_stompers", chance: 0.025 },
    ],
  },
  cinder_imp: {
    rolls: [
      { itemId: "mat_amber_gem", chance: 0.72, minQty: 1, maxQty: 2 },
      { itemId: "mat_glitch_core", chance: 0.8, minQty: 1, maxQty: 3 },
      { itemId: "mat_pigment_red", chance: 0.28 },
      { itemId: "pot_tonic", chance: 0.25 },
      { itemId: "pot_wind_surge", chance: 0.12 },
      { itemId: "rng_amber_heart", chance: 0.12 },
      { itemId: "ars_rng_prismatic_resonator", chance: 0.075 },
      { itemId: "ars_hlm_permafrost_crown", chance: 0.07 },
      { itemId: "wpn_amber_fury", chance: 0.09 },
      { itemId: "wpn_amber_staff", chance: 0.07 },
      { itemId: "wpn_magma_fangs", chance: 0.07 },
      { itemId: "wpn_blaze_elem_bow", chance: 0.08 },
      { itemId: "ars_wpn_magma_siegebow", chance: 0.07 },
      { itemId: "ars_wpn_rogue_frost_stiletto", chance: 0.065 },
      { itemId: "exp_wpn_verdant_tome_staff", chance: 0.06 },
      { itemId: "exp_wpn_amber_mantis_claws", chance: 0.06 },
      { itemId: "key_season_summer", chance: 0.055 },
      { itemId: "exo_wpn_phoenix_rod", chance: 0.026 },
      { itemId: "exo_wpn_rocket_barrage", chance: 0.026 },
    ],
  },
  amber_warrior: {
    rolls: [
      { itemId: "mat_amber_gem", chance: 0.95, minQty: 2, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 0.75, minQty: 2, maxQty: 3 },
      { itemId: "mat_pigment_red", chance: 0.38 },
      { itemId: "mat_pigment_quake", chance: 0.32 },
      { itemId: "pot_hp_supreme", chance: 0.35 },
      { itemId: "arm_amber_aegis", chance: 0.24, enhanceLevel: 1 },
      { itemId: "hlm_amber_crown", chance: 0.22, enhanceLevel: 1 },
      { itemId: "wpn_quake_maul", chance: 0.22, enhanceLevel: 1 },
      { itemId: "wpn_amber_fury", chance: 0.2, enhanceLevel: 1 },
      { itemId: "wpn_amber_staff", chance: 0.14, enhanceLevel: 1 },
      { itemId: "wpn_magma_fangs", chance: 0.14, enhanceLevel: 1 },
      { itemId: "wpn_thermal_repeater", chance: 0.14, enhanceLevel: 1 },
      { itemId: "wpn_blaze_elem_bow", chance: 0.15, enhanceLevel: 1 },
      { itemId: "wpn_amber_heavy_crossbow", chance: 0.15, enhanceLevel: 1 },
      { itemId: "ars_wpn_magma_siegebow", chance: 0.14, enhanceLevel: 1 },
      { itemId: "ars_wpn_void_arbalest", chance: 0.14, enhanceLevel: 1 },
      { itemId: "ars_wpn_knight_void_bastion", chance: 0.13, enhanceLevel: 1 },
      { itemId: "ars_wpn_rogue_frost_stiletto", chance: 0.13, enhanceLevel: 1 },
      { itemId: "ars_hlm_permafrost_crown", chance: 0.13, enhanceLevel: 1 },
      { itemId: "ars_arm_abyssal_carapace", chance: 0.13, enhanceLevel: 1 },
      { itemId: "ars_rng_prismatic_resonator", chance: 0.13, enhanceLevel: 1 },
      { itemId: "exp_wpn_aegis_waraxe", chance: 0.13, enhanceLevel: 1 },
      { itemId: "exp_wpn_verdant_tome_staff", chance: 0.12, enhanceLevel: 1 },
      { itemId: "exp_wpn_amber_mantis_claws", chance: 0.12, enhanceLevel: 1 },
      { itemId: "exp_wpn_voltaic_arc_cannon", chance: 0.12, enhanceLevel: 1 },
      { itemId: "hlm_deadeye_monocle", chance: 0.12, enhanceLevel: 1 },
      { itemId: "arm_galeforce_brigandine", chance: 0.12, enhanceLevel: 1 },
      { itemId: "rng_amber_heart", chance: 0.16 },
      { itemId: "mat_eclipse_coal", chance: 0.6, minQty: 1, maxQty: 2 },
      { itemId: "mat_blood_shard", chance: 0.42 },
      { itemId: "hm_ash_visor", chance: 0.16 },
      { itemId: "ac_ember_crest", chance: 0.14 },
      { itemId: "wp_forge_hammer", chance: 0.1 },
      { itemId: "cs_fate_die", chance: 0.09 },
      { itemId: "key_season_summer", chance: 0.18 },
      { itemId: "exo_wpn_blood_greatsword", chance: 0.09 },
      { itemId: "exo_wpn_phoenix_rod", chance: 0.08 },
      { itemId: "exo_wpn_rocket_barrage", chance: 0.08 },
      { itemId: "exo_armor_magma_core", chance: 0.08 },
      { itemId: "exo_boots_quake_stompers", chance: 0.08 },
      { itemId: "exo_acc_meteor_band", chance: 0.07 },
    ],
  },

  // === PHẾ TÍCH VÔ SẮC (LV 15-20) ===
  prism_golem: {
    rolls: [
      { itemId: "mat_void_prism", chance: 0.65, minQty: 1, maxQty: 2 },
      { itemId: "mat_prism_shard", chance: 0.6, minQty: 1, maxQty: 2 },
      { itemId: "mat_pigment_quake", chance: 0.24 },
      { itemId: "mat_pigment_chroma", chance: 0.18 },
      { itemId: "pot_coating", chance: 0.25 },
      { itemId: "pot_hp_supreme", chance: 0.2 },
      { itemId: "pot_elixir_chroma", chance: 0.06 },
      { itemId: "arm_amber_aegis", chance: 0.16, enhanceLevel: 2 },
      { itemId: "hlm_amber_crown", chance: 0.15, enhanceLevel: 2 },
      { itemId: "arm_prism_mantle", chance: 0.05 },
      { itemId: "wpn_singularity_cannon", chance: 0.04 },
      { itemId: "wpn_prism_wind_bow", chance: 0.045 },
      { itemId: "ars_wpn_glacial_starbow", chance: 0.045 },
      { itemId: "exp_wpn_solaris_lance", chance: 0.038 },
      { itemId: "exp_wpn_orbital_pulse_launcher", chance: 0.038 },
      { itemId: "key_season_eclipse", chance: 0.06 },
      { itemId: "exo_acc_twin_prism", chance: 0.022 },
      { itemId: "exo_armor_void_shroud", chance: 0.02 },
    ],
  },
  void_wraith: {
    rolls: [
      { itemId: "mat_void_prism", chance: 0.7, minQty: 1, maxQty: 2 },
      { itemId: "mat_glitch_core", chance: 0.9, minQty: 2, maxQty: 3 },
      { itemId: "mat_pigment_void", chance: 0.26 },
      { itemId: "pot_tonic", chance: 0.28 },
      { itemId: "pot_overdrive_vial", chance: 0.07 },
      { itemId: "wpn_void_scythe", chance: 0.08, enhanceLevel: 2 },
      { itemId: "wpn_amber_fury", chance: 0.16, enhanceLevel: 2 },
      { itemId: "hlm_prism_halo", chance: 0.06 },
      { itemId: "rng_spectrum", chance: 0.05 },
      { itemId: "ars_rng_singularity_loop", chance: 0.05 },
      { itemId: "wpn_astral_scepter", chance: 0.04 },
      { itemId: "wpn_quantum_blades", chance: 0.04 },
      { itemId: "wpn_deadeye_crossbow", chance: 0.045 },
      { itemId: "exp_wpn_astral_monolith_staff", chance: 0.038 },
      { itemId: "exp_wpn_eclipse_twinblade", chance: 0.038 },
      { itemId: "chp_piercing_sight", chance: 0.045 },
      { itemId: "key_season_eclipse", chance: 0.06 },
      { itemId: "exo_boots_blink_treads", chance: 0.03 },
      { itemId: "exo_wpn_blackhole_orb", chance: 0.02 },
    ],
  },
  null_knight: {
    rolls: [
      { itemId: "mat_void_prism", chance: 0.75, minQty: 1, maxQty: 2 },
      { itemId: "mat_prism_shard", chance: 0.68, minQty: 1, maxQty: 3 },
      { itemId: "mat_pigment_void", chance: 0.28 },
      { itemId: "mat_pigment_chroma", chance: 0.22 },
      { itemId: "pot_hp_supreme", chance: 0.22 },
      { itemId: "wpn_void_scythe", chance: 0.14, enhanceLevel: 2 },
      { itemId: "hlm_prism_halo", chance: 0.1, enhanceLevel: 1 },
      { itemId: "arm_prism_mantle", chance: 0.1, enhanceLevel: 1 },
      { itemId: "wpn_astral_scepter", chance: 0.08, enhanceLevel: 1 },
      { itemId: "wpn_quantum_blades", chance: 0.08, enhanceLevel: 1 },
      { itemId: "wpn_singularity_cannon", chance: 0.08, enhanceLevel: 1 },
      { itemId: "wpn_prism_wind_bow", chance: 0.08, enhanceLevel: 1 },
      { itemId: "wpn_deadeye_crossbow", chance: 0.08, enhanceLevel: 1 },
      { itemId: "ars_wpn_glacial_starbow", chance: 0.07, enhanceLevel: 1 },
      { itemId: "ars_rng_singularity_loop", chance: 0.075, enhanceLevel: 1 },
      { itemId: "exp_wpn_solaris_lance", chance: 0.065, enhanceLevel: 1 },
      { itemId: "exp_wpn_astral_monolith_staff", chance: 0.065, enhanceLevel: 1 },
      { itemId: "exp_wpn_eclipse_twinblade", chance: 0.065, enhanceLevel: 1 },
      { itemId: "exp_wpn_orbital_pulse_launcher", chance: 0.065, enhanceLevel: 1 },
      { itemId: "chp_piercing_sight", chance: 0.075, enhanceLevel: 1 },
      { itemId: "key_season_eclipse", chance: 0.075 },
      { itemId: "exo_wpn_blood_greatsword", chance: 0.035 },
      { itemId: "exo_boots_blink_treads", chance: 0.035 },
    ],
  },
  void_gatekeeper: {
    rolls: [
      { itemId: "mat_void_prism", chance: 0.95, minQty: 2, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 0.85, minQty: 2, maxQty: 4 },
      { itemId: "mat_pigment_void", chance: 0.42 },
      { itemId: "mat_pigment_chroma", chance: 0.36 },
      { itemId: "pot_elixir_chroma", chance: 0.22 },
      { itemId: "pot_overdrive_vial", chance: 0.22 },
      { itemId: "arm_prism_mantle", chance: 0.22, enhanceLevel: 2 },
      { itemId: "hlm_prism_halo", chance: 0.22, enhanceLevel: 2 },
      { itemId: "acc_chroma_heart", chance: 0.18, enhanceLevel: 2 },
      { itemId: "rng_spectrum", chance: 0.18, enhanceLevel: 2 },
      { itemId: "ars_rng_singularity_loop", chance: 0.15, enhanceLevel: 2 },
      { itemId: "wpn_void_scythe", chance: 0.18, enhanceLevel: 2 },
      { itemId: "wpn_astral_scepter", chance: 0.14, enhanceLevel: 2 },
      { itemId: "wpn_quantum_blades", chance: 0.14, enhanceLevel: 2 },
      { itemId: "wpn_singularity_cannon", chance: 0.14, enhanceLevel: 2 },
      { itemId: "wpn_prism_wind_bow", chance: 0.14, enhanceLevel: 2 },
      { itemId: "wpn_deadeye_crossbow", chance: 0.14, enhanceLevel: 2 },
      { itemId: "ars_wpn_glacial_starbow", chance: 0.12, enhanceLevel: 2 },
      { itemId: "ars_wpn_spectrum_ballista", chance: 0.09, enhanceLevel: 2 },
      { itemId: "mat_blood_shard", chance: 0.72, minQty: 1, maxQty: 2 },
      { itemId: "mat_meteor_shard", chance: 0.18 },
      { itemId: "ar_bloodstone_plate", chance: 0.12 },
      { itemId: "wp_eclipse_reaver", chance: 0.1 },
      { itemId: "ac_cracked_pact", chance: 0.08 },
      { itemId: "cs_fate_die", chance: 0.15 },
      { itemId: "key_season_eclipse", chance: 0.2 },
      { itemId: "exo_wpn_blackhole_orb", chance: 0.09 },
      { itemId: "exo_armor_void_shroud", chance: 0.09 },
      { itemId: "exo_acc_twin_prism", chance: 0.09 },
      { itemId: "exo_boots_blink_treads", chance: 0.09 },
      { itemId: "exo_acc_meteor_band", chance: 0.08 },
      { itemId: "b1_wpn_chrono_disruptor", chance: 0.06, enhanceLevel: 2 },
      { itemId: "exp_wpn_solaris_lance", chance: 0.11, enhanceLevel: 2 },
      { itemId: "exp_wpn_orbital_pulse_launcher", chance: 0.11, enhanceLevel: 2 },
      { itemId: "chp_piercing_sight", chance: 0.12, enhanceLevel: 2 },
    ],
  },
  zephyr_moth: {
    rolls: [
      { itemId: "mat_glitch_core", chance: 0.74, minQty: 1, maxQty: 2 },
      { itemId: "mat_iron_ore", chance: 0.44, minQty: 1, maxQty: 2 },
      { itemId: "mat_ancient_sap", chance: 0.38 },
      { itemId: "mat_pigment_wind", chance: 0.18 },
      { itemId: "mat_pigment_green", chance: 0.14 },
      { itemId: "pot_stamina", chance: 0.2 },
      { itemId: "pot_wind_surge", chance: 0.1 },
      { itemId: "wpn_meadow_wand", chance: 0.07 },
      { itemId: "wpn_leaf_daggers", chance: 0.07 },
      { itemId: "wpn_emerald_recurve", chance: 0.075 },
      { itemId: "wpn_scout_light_crossbow", chance: 0.075 },
      { itemId: "ars_wpn_tidal_bolter", chance: 0.08 },
      { itemId: "ars_wpn_mage_tidal_orb", chance: 0.075 },
      { itemId: "ars_hlm_tidecaller_circlet", chance: 0.08 },
      { itemId: "ars_rng_tectonic_sigil", chance: 0.07 },
      { itemId: "rng_breeze", chance: 0.1 },
      { itemId: "chp_overclock", chance: 0.07 },
      { itemId: "exp_wpn_prismatic_scepter", chance: 0.065 },
      { itemId: "key_season_spring", chance: 0.06 },
    ],
  },
  prism_arachnid: {
    rolls: [
      { itemId: "mat_quartz_shard", chance: 0.82, minQty: 1, maxQty: 3 },
      { itemId: "mat_glitch_core", chance: 0.76, minQty: 1, maxQty: 2 },
      { itemId: "mat_prism_shard", chance: 0.4 },
      { itemId: "mat_pigment_gold", chance: 0.22 },
      { itemId: "mat_pigment_cyan", chance: 0.18 },
      { itemId: "pot_stamina", chance: 0.22 },
      { itemId: "pot_aegis_flask", chance: 0.12 },
      { itemId: "wpn_pulse_carbine", chance: 0.09 },
      { itemId: "wpn_glitch_fangs", chance: 0.08 },
      { itemId: "wpn_frost_longbow", chance: 0.09 },
      { itemId: "wpn_volt_repeating_crossbow", chance: 0.09 },
      { itemId: "ars_wpn_stormfeather_bow", chance: 0.085 },
      { itemId: "ars_wpn_rogue_volt_fangs", chance: 0.08 },
      { itemId: "ars_hlm_crystal_hawkeye", chance: 0.09 },
      { itemId: "ars_arm_windrunner_jerkin", chance: 0.09 },
      { itemId: "ars_arm_stormscale_coat", chance: 0.08 },
      { itemId: "ars_rng_cyclone_band", chance: 0.08 },
      { itemId: "chp_prism_core", chance: 0.1 },
      { itemId: "rng_quartz_eye", chance: 0.09 },
      { itemId: "arm_quartz_plate", chance: 0.1 },
      { itemId: "key_season_winter", chance: 0.06 },
      { itemId: "exo_wpn_tesla_coilgun", chance: 0.03 },
      { itemId: "exo_helm_storm_crown", chance: 0.025 },
      { itemId: "b1_wpn_refract_lance", chance: 0.08 },
      { itemId: "exo_chroma_gale_bow", chance: 0.025 },
      { itemId: "exp_wpn_crimson_claymore", chance: 0.08 },
      { itemId: "exp_wpn_frostweaver_rod", chance: 0.08 },
      { itemId: "chp_quiver_feather", chance: 0.09 },
    ],
  },
  amber_crucible: {
    rolls: [
      { itemId: "mat_amber_gem", chance: 0.8, minQty: 1, maxQty: 3 },
      { itemId: "mat_eclipse_coal", chance: 0.48, minQty: 1, maxQty: 2 },
      { itemId: "mat_iron_ore", chance: 0.55, minQty: 2, maxQty: 3 },
      { itemId: "mat_pigment_quake", chance: 0.28 },
      { itemId: "mat_pigment_red", chance: 0.22 },
      { itemId: "pot_hp_supreme", chance: 0.18 },
      { itemId: "pot_tonic", chance: 0.22 },
      { itemId: "arm_amber_aegis", chance: 0.12 },
      { itemId: "hlm_amber_crown", chance: 0.11 },
      { itemId: "wpn_quake_maul", chance: 0.09 },
      { itemId: "wpn_thermal_repeater", chance: 0.08 },
      { itemId: "wpn_blaze_elem_bow", chance: 0.09 },
      { itemId: "wpn_amber_heavy_crossbow", chance: 0.09 },
      { itemId: "ars_wpn_magma_siegebow", chance: 0.085 },
      { itemId: "ars_wpn_void_arbalest", chance: 0.085 },
      { itemId: "ars_wpn_knight_void_bastion", chance: 0.08 },
      { itemId: "ars_wpn_rogue_frost_stiletto", chance: 0.08 },
      { itemId: "ars_hlm_permafrost_crown", chance: 0.08 },
      { itemId: "ars_arm_abyssal_carapace", chance: 0.08 },
      { itemId: "ars_rng_prismatic_resonator", chance: 0.08 },
      { itemId: "rng_amber_heart", chance: 0.1 },
      { itemId: "key_season_summer", chance: 0.065 },
      { itemId: "exo_armor_magma_core", chance: 0.03 },
      { itemId: "exo_boots_quake_stompers", chance: 0.03 },
      { itemId: "exo_piercing_arbalest", chance: 0.025 },
      { itemId: "b1_wpn_tempest_astrolabe", chance: 0.09 },
      { itemId: "b1_arm_crimson_ward", chance: 0.035 },
      { itemId: "exp_wpn_aegis_waraxe", chance: 0.08 },
      { itemId: "exp_wpn_voltaic_arc_cannon", chance: 0.08 },
      { itemId: "hlm_deadeye_monocle", chance: 0.08 },
      { itemId: "arm_galeforce_brigandine", chance: 0.08 },
    ],
  },
  chrono_arbiter: {
    rolls: [
      { itemId: "mat_void_prism", chance: 0.95, minQty: 2, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 0.85, minQty: 2, maxQty: 4 },
      { itemId: "mat_blood_shard", chance: 0.72, minQty: 1, maxQty: 2 },
      { itemId: "mat_meteor_shard", chance: 0.2 },
      { itemId: "mat_pigment_void", chance: 0.4 },
      { itemId: "mat_pigment_chroma", chance: 0.36 },
      { itemId: "pot_elixir_chroma", chance: 0.22 },
      { itemId: "pot_overdrive_vial", chance: 0.22 },
      { itemId: "wpn_astral_scepter", chance: 0.16, enhanceLevel: 2 },
      { itemId: "wpn_quantum_blades", chance: 0.16, enhanceLevel: 2 },
      { itemId: "wpn_singularity_cannon", chance: 0.14, enhanceLevel: 2 },
      { itemId: "wpn_prism_wind_bow", chance: 0.15, enhanceLevel: 2 },
      { itemId: "wpn_deadeye_crossbow", chance: 0.15, enhanceLevel: 2 },
      { itemId: "ars_wpn_glacial_starbow", chance: 0.13, enhanceLevel: 2 },
      { itemId: "ars_wpn_spectrum_ballista", chance: 0.11, enhanceLevel: 2 },
      { itemId: "ars_rng_singularity_loop", chance: 0.14, enhanceLevel: 2 },
      { itemId: "hlm_prism_halo", chance: 0.2, enhanceLevel: 2 },
      { itemId: "arm_prism_mantle", chance: 0.2, enhanceLevel: 2 },
      { itemId: "rng_spectrum", chance: 0.18, enhanceLevel: 2 },
      { itemId: "acc_chroma_heart", chance: 0.16, enhanceLevel: 2 },
      { itemId: "chp_eraser_zero", chance: 0.14, enhanceLevel: 2 },
      { itemId: "key_season_eclipse", chance: 0.2 },
      { itemId: "exo_wpn_blackhole_orb", chance: 0.09 },
      { itemId: "exo_acc_twin_prism", chance: 0.09 },
      { itemId: "exo_boots_blink_treads", chance: 0.09 },
      { itemId: "exo_chroma_gale_bow", chance: 0.09 },
      { itemId: "exo_piercing_arbalest", chance: 0.09 },
      { itemId: "b1_wpn_chrono_disruptor", chance: 0.14, enhanceLevel: 2 },
      { itemId: "b1_wpn_chrono_bow", chance: 0.12, enhanceLevel: 2 },
      { itemId: "b1_wpn_tempest_astrolabe", chance: 0.12, enhanceLevel: 2 },
      { itemId: "b1_arm_crimson_ward", chance: 0.08 },
      { itemId: "exp_wpn_astral_monolith_staff", chance: 0.12, enhanceLevel: 2 },
      { itemId: "exp_wpn_eclipse_twinblade", chance: 0.12, enhanceLevel: 2 },
      { itemId: "chp_piercing_sight", chance: 0.12, enhanceLevel: 2 },
    ],
  },

  // === REGIONAL BOSSES & WORLD BOSS THE ERASER ===
  boss_xing_warden: {
    guaranteed: [
      { itemId: "mat_warden_crest", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_prism_shard", chance: 1, minQty: 2, maxQty: 4 },
      { itemId: "mat_pigment_wind", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_ancient_sap", chance: 1, minQty: 2, maxQty: 3 },
      { itemId: "wpn_meadow_edge", chance: 1, enhanceLevel: 0 },
    ],
    rolls: [
      { itemId: "key_season_spring", chance: 0.72, minQty: 1, maxQty: 2 },
      { itemId: "arm_meadow_mail", chance: 0.55, enhanceLevel: 0 },
      { itemId: "hlm_meadow_crest", chance: 0.55, enhanceLevel: 0 },
      { itemId: "hlm_ranger_hood", chance: 0.48, enhanceLevel: 0 },
      { itemId: "arm_ranger_mantle", chance: 0.48, enhanceLevel: 0 },
      { itemId: "rng_breeze", chance: 0.48, enhanceLevel: 0 },
      { itemId: "ars_rng_tectonic_sigil", chance: 0.42, enhanceLevel: 0 },
      { itemId: "ars_hlm_tidecaller_circlet", chance: 0.4, enhanceLevel: 0 },
      { itemId: "chp_overclock", chance: 0.42, enhanceLevel: 0 },
      { itemId: "wpn_leaf_daggers", chance: 0.35, enhanceLevel: 0 },
      { itemId: "wpn_meadow_wand", chance: 0.35, enhanceLevel: 0 },
      { itemId: "wpn_volt_blaster", chance: 0.35, enhanceLevel: 0 },
      { itemId: "wpn_emerald_recurve", chance: 0.4, enhanceLevel: 0 },
      { itemId: "wpn_scout_light_crossbow", chance: 0.38, enhanceLevel: 0 },
      { itemId: "ars_wpn_verdant_thornbow", chance: 0.35, enhanceLevel: 0 },
      { itemId: "ars_wpn_knight_stormblade", chance: 0.32, enhanceLevel: 0 },
      { itemId: "ars_wpn_tinker_nature_sprayer", chance: 0.32, enhanceLevel: 0 },
      { itemId: "exp_wpn_glacier_halberd", chance: 0.3, enhanceLevel: 0 },
      { itemId: "exp_wpn_prismatic_scepter", chance: 0.3, enhanceLevel: 0 },
      { itemId: "hm_moss_hood", chance: 0.45, enhanceLevel: 0 },
    ],
  },
  boss_blight_root: {
    guaranteed: [
      { itemId: "mat_crystal_heart", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_elder_core", chance: 1, minQty: 1, maxQty: 1 },
      { itemId: "mat_quartz_shard", chance: 1, minQty: 3, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 1, minQty: 3, maxQty: 5 },
      { itemId: "mat_pigment_cyan", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "chp_prism_core", chance: 1, enhanceLevel: 1 },
      { itemId: "pot_hp_greater", chance: 1, minQty: 2, maxQty: 3 },
    ],
    rolls: [
      { itemId: "key_season_winter", chance: 0.75, minQty: 1, maxQty: 2 },
      { itemId: "mat_meteor_shard", chance: 0.4, minQty: 1, maxQty: 1 },
      { itemId: "wp_spark_staff", chance: 0.38 },
      { itemId: "cs_mirage_vial", chance: 0.45 },
      { itemId: "exo_wpn_thunder_halberd", chance: 0.2, enhanceLevel: 1 },
      { itemId: "exo_wpn_phantom_boomerang", chance: 0.18, enhanceLevel: 1 },
      { itemId: "exo_wpn_tesla_coilgun", chance: 0.18, enhanceLevel: 1 },
      { itemId: "exo_helm_storm_crown", chance: 0.2, enhanceLevel: 1 },
      { itemId: "exo_helm_frost_gaze", chance: 0.2, enhanceLevel: 1 },
      { itemId: "mat_pigment_green", chance: 0.7, minQty: 1, maxQty: 2 },
      { itemId: "hlm_quartz_visor", chance: 0.55, enhanceLevel: 1 },
      { itemId: "arm_quartz_plate", chance: 0.55, enhanceLevel: 1 },
      { itemId: "ars_hlm_crystal_hawkeye", chance: 0.45, enhanceLevel: 1 },
      { itemId: "ars_arm_windrunner_jerkin", chance: 0.45, enhanceLevel: 1 },
      { itemId: "ars_arm_stormscale_coat", chance: 0.4, enhanceLevel: 1 },
      { itemId: "ars_rng_cyclone_band", chance: 0.4, enhanceLevel: 1 },
      { itemId: "wpn_prism_halberd", chance: 0.35, enhanceLevel: 1 },
      { itemId: "wpn_chroma_scepter", chance: 0.35, enhanceLevel: 1 },
      { itemId: "wpn_frost_longbow", chance: 0.42, enhanceLevel: 1 },
      { itemId: "wpn_volt_repeating_crossbow", chance: 0.42, enhanceLevel: 1 },
      { itemId: "ars_wpn_stormfeather_bow", chance: 0.36, enhanceLevel: 1 },
      { itemId: "ars_wpn_mage_quake_codex", chance: 0.34, enhanceLevel: 1 },
      { itemId: "ars_wpn_rogue_volt_fangs", chance: 0.34, enhanceLevel: 1 },
      { itemId: "exp_wpn_crimson_claymore", chance: 0.32, enhanceLevel: 1 },
      { itemId: "exp_wpn_frostweaver_rod", chance: 0.32, enhanceLevel: 1 },
    ],
  },
  boss_gilded_null: {
    guaranteed: [
      { itemId: "mat_amber_fang", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_eclipse_coal", chance: 1, minQty: 2, maxQty: 3 },
      { itemId: "mat_amber_gem", chance: 1, minQty: 3, maxQty: 5 },
      { itemId: "mat_void_prism", chance: 1, minQty: 2, maxQty: 3 },
      { itemId: "mat_pigment_quake", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "wpn_amber_fury", chance: 1, enhanceLevel: 3 },
      { itemId: "pot_hp_supreme", chance: 1, minQty: 2, maxQty: 3 },
    ],
    rolls: [
      { itemId: "key_season_summer", chance: 0.78, minQty: 1, maxQty: 2 },
      { itemId: "mat_blood_shard", chance: 0.65, minQty: 1, maxQty: 2 },
      { itemId: "wp_forge_hammer", chance: 0.35 },
      { itemId: "hm_ash_visor", chance: 0.4 },
      { itemId: "ac_ember_crest", chance: 0.38 },
      { itemId: "cs_fate_die", chance: 0.35 },
      { itemId: "exo_wpn_blood_greatsword", chance: 0.22, enhanceLevel: 2 },
      { itemId: "exo_wpn_phoenix_rod", chance: 0.2, enhanceLevel: 2 },
      { itemId: "exo_wpn_rocket_barrage", chance: 0.2, enhanceLevel: 2 },
      { itemId: "exo_armor_magma_core", chance: 0.2, enhanceLevel: 2 },
      { itemId: "exo_boots_quake_stompers", chance: 0.2, enhanceLevel: 2 },
      { itemId: "exo_acc_meteor_band", chance: 0.2, enhanceLevel: 2 },
      { itemId: "wpn_quake_maul", chance: 0.55, enhanceLevel: 2 },
      { itemId: "acc_disc_spectrum", chance: 0.6, enhanceLevel: 2 },
      { itemId: "hlm_amber_crown", chance: 0.6, enhanceLevel: 2 },
      { itemId: "arm_amber_aegis", chance: 0.6, enhanceLevel: 2 },
      { itemId: "rng_amber_heart", chance: 0.5, enhanceLevel: 2 },
      { itemId: "wpn_amber_staff", chance: 0.4, enhanceLevel: 2 },
      { itemId: "wpn_magma_fangs", chance: 0.4, enhanceLevel: 2 },
      { itemId: "wpn_thermal_repeater", chance: 0.4, enhanceLevel: 2 },
      { itemId: "wpn_blaze_elem_bow", chance: 0.44, enhanceLevel: 2 },
      { itemId: "wpn_amber_heavy_crossbow", chance: 0.44, enhanceLevel: 2 },
      { itemId: "ars_wpn_magma_siegebow", chance: 0.38, enhanceLevel: 2 },
      { itemId: "ars_wpn_void_arbalest", chance: 0.38, enhanceLevel: 2 },
      { itemId: "ars_wpn_knight_void_bastion", chance: 0.36, enhanceLevel: 2 },
      { itemId: "ars_wpn_rogue_frost_stiletto", chance: 0.36, enhanceLevel: 2 },
      { itemId: "ars_hlm_permafrost_crown", chance: 0.38, enhanceLevel: 2 },
      { itemId: "ars_arm_abyssal_carapace", chance: 0.38, enhanceLevel: 2 },
      { itemId: "ars_rng_prismatic_resonator", chance: 0.38, enhanceLevel: 2 },
      { itemId: "exp_wpn_aegis_waraxe", chance: 0.35, enhanceLevel: 2 },
      { itemId: "exp_wpn_verdant_tome_staff", chance: 0.35, enhanceLevel: 2 },
      { itemId: "exp_wpn_amber_mantis_claws", chance: 0.35, enhanceLevel: 2 },
      { itemId: "exp_wpn_voltaic_arc_cannon", chance: 0.35, enhanceLevel: 2 },
      { itemId: "hlm_deadeye_monocle", chance: 0.38, enhanceLevel: 2 },
      { itemId: "arm_galeforce_brigandine", chance: 0.38, enhanceLevel: 2 },
    ],
  },
  boss_the_eraser: {
    guaranteed: [
      { itemId: "mat_origin_star", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_eclipse_heart", chance: 1, minQty: 1, maxQty: 1 },
      { itemId: "mat_meteor_shard", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_void_prism", chance: 1, minQty: 4, maxQty: 6 },
      { itemId: "mat_prism_shard", chance: 1, minQty: 8, maxQty: 12 },
      { itemId: "mat_pigment_void", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_pigment_chroma", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "wpn_chroma_sovereign", chance: 1, enhanceLevel: 4 },
      { itemId: "charm_undying", chance: 1, minQty: 1, maxQty: 1 },
      { itemId: "pot_elixir_chroma", chance: 1, minQty: 2, maxQty: 2 },
      { itemId: "pot_overdrive_vial", chance: 1, minQty: 2, maxQty: 2 },
      { itemId: "key_season_eclipse", chance: 1, minQty: 1, maxQty: 2 },
    ],
    rolls: [
      { itemId: "wp_eclipse_reaver", chance: 0.4 },
      { itemId: "ar_bloodstone_plate", chance: 0.4 },
      { itemId: "ac_cracked_pact", chance: 0.25 },
      { itemId: "cs_fate_die", chance: 0.55 },
      { itemId: "exo_wpn_blackhole_orb", chance: 0.25, enhanceLevel: 3 },
      { itemId: "exo_armor_void_shroud", chance: 0.25, enhanceLevel: 3 },
      { itemId: "exo_acc_twin_prism", chance: 0.25, enhanceLevel: 3 },
      { itemId: "exo_boots_blink_treads", chance: 0.25, enhanceLevel: 3 },
      { itemId: "exo_acc_meteor_band", chance: 0.22, enhanceLevel: 3 },
      { itemId: "acc_chroma_heart", chance: 0.65, enhanceLevel: 3 },
      { itemId: "wpn_void_scythe", chance: 0.55, enhanceLevel: 3 },
      { itemId: "hlm_prism_halo", chance: 0.7, enhanceLevel: 3 },
      { itemId: "arm_prism_mantle", chance: 0.7, enhanceLevel: 3 },
      { itemId: "rng_spectrum", chance: 0.65, enhanceLevel: 3 },
      { itemId: "ars_rng_singularity_loop", chance: 0.46, enhanceLevel: 3 },
      { itemId: "chp_eraser_zero", chance: 0.6, enhanceLevel: 3 },
      { itemId: "wpn_astral_scepter", chance: 0.45, enhanceLevel: 3 },
      { itemId: "wpn_quantum_blades", chance: 0.45, enhanceLevel: 3 },
      { itemId: "wpn_singularity_cannon", chance: 0.45, enhanceLevel: 3 },
      { itemId: "wpn_prism_wind_bow", chance: 0.46, enhanceLevel: 3 },
      { itemId: "wpn_deadeye_crossbow", chance: 0.46, enhanceLevel: 3 },
      { itemId: "ars_wpn_glacial_starbow", chance: 0.42, enhanceLevel: 3 },
      { itemId: "ars_wpn_spectrum_ballista", chance: 0.38, enhanceLevel: 3 },
      { itemId: "exp_wpn_solaris_lance", chance: 0.38, enhanceLevel: 3 },
      { itemId: "exp_wpn_astral_monolith_staff", chance: 0.38, enhanceLevel: 3 },
      { itemId: "exp_wpn_eclipse_twinblade", chance: 0.38, enhanceLevel: 3 },
      { itemId: "exp_wpn_orbital_pulse_launcher", chance: 0.38, enhanceLevel: 3 },
      { itemId: "chp_piercing_sight", chance: 0.4, enhanceLevel: 3 },
    ],
  },

  // === EXPANSION MAP BOSSES (BEACH, MARSH, VOLCANO, ICE CAVE) ===
  boss_beach_warden: {
    guaranteed: [
      { itemId: "mat_warden_crest", chance: 1, minQty: 1, maxQty: 1 },
      { itemId: "mat_prism_shard", chance: 1, minQty: 2, maxQty: 3 },
      { itemId: "mat_pigment_wind", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_iron_ore", chance: 1, minQty: 2, maxQty: 4 },
      { itemId: "pot_hp", chance: 1, minQty: 2, maxQty: 3 },
    ],
    rolls: [
      { itemId: "key_season_spring", chance: 0.65, minQty: 1, maxQty: 2 },
      { itemId: "wpn_warden_cleaver", chance: 0.45, enhanceLevel: 1 },
      { itemId: "exo_wpn_venom_claws", chance: 0.16, enhanceLevel: 1 },
      { itemId: "acc_wind_feather", chance: 0.45, enhanceLevel: 1 },
      { itemId: "acc_amulet_wind", chance: 0.5, enhanceLevel: 1 },
      { itemId: "ars_hlm_tidecaller_circlet", chance: 0.48, enhanceLevel: 1 },
      { itemId: "ars_arm_stormscale_coat", chance: 0.38, enhanceLevel: 1 },
      { itemId: "ars_rng_cyclone_band", chance: 0.38, enhanceLevel: 1 },
      { itemId: "arm_meadow_mail", chance: 0.5, enhanceLevel: 1 },
      { itemId: "hlm_meadow_crest", chance: 0.5, enhanceLevel: 1 },
      { itemId: "hlm_ranger_hood", chance: 0.46, enhanceLevel: 1 },
      { itemId: "arm_ranger_mantle", chance: 0.46, enhanceLevel: 1 },
      { itemId: "rng_breeze", chance: 0.45, enhanceLevel: 1 },
      { itemId: "wpn_meadow_edge", chance: 0.35, enhanceLevel: 1 },
      { itemId: "wpn_meadow_wand", chance: 0.35, enhanceLevel: 1 },
      { itemId: "wpn_leaf_daggers", chance: 0.35, enhanceLevel: 1 },
      { itemId: "wpn_volt_blaster", chance: 0.35, enhanceLevel: 1 },
      { itemId: "wpn_emerald_recurve", chance: 0.4, enhanceLevel: 1 },
      { itemId: "wpn_scout_light_crossbow", chance: 0.4, enhanceLevel: 1 },
      { itemId: "ars_wpn_tidal_bolter", chance: 0.42, enhanceLevel: 1 },
      { itemId: "ars_wpn_knight_stormblade", chance: 0.36, enhanceLevel: 1 },
      { itemId: "ars_wpn_mage_tidal_orb", chance: 0.38, enhanceLevel: 1 },
      { itemId: "exp_wpn_neon_kukri", chance: 0.3, enhanceLevel: 1 },
      { itemId: "exp_wpn_cryo_scattergun", chance: 0.3, enhanceLevel: 1 },
      { itemId: "cs_mirage_vial", chance: 0.35 },
    ],
  },
  boss_marsh_blight: {
    guaranteed: [
      { itemId: "mat_crystal_heart", chance: 1, minQty: 1, maxQty: 1 },
      { itemId: "mat_ancient_sap", chance: 1, minQty: 3, maxQty: 5 },
      { itemId: "mat_quartz_shard", chance: 1, minQty: 2, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 1, minQty: 3, maxQty: 4 },
      { itemId: "mat_pigment_green", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "pot_hp_greater", chance: 1, minQty: 2, maxQty: 3 },
    ],
    rolls: [
      { itemId: "key_season_winter", chance: 0.65, minQty: 1, maxQty: 1 },
      { itemId: "key_season_spring", chance: 0.45, minQty: 1, maxQty: 1 },
      { itemId: "chp_root_pulse", chance: 0.5, enhanceLevel: 1 },
      { itemId: "mat_elder_core", chance: 0.45, minQty: 1, maxQty: 1 },
      { itemId: "wp_spark_staff", chance: 0.32 },
      { itemId: "ar_briar_cloak", chance: 0.35 },
      { itemId: "hm_moss_hood", chance: 0.38 },
      { itemId: "cs_mirage_vial", chance: 0.4 },
      { itemId: "exo_wpn_venom_claws", chance: 0.16, enhanceLevel: 1 },
      { itemId: "exo_helm_frost_gaze", chance: 0.15, enhanceLevel: 1 },
      { itemId: "exo_helm_storm_crown", chance: 0.15, enhanceLevel: 1 },
      { itemId: "hlm_quartz_visor", chance: 0.48, enhanceLevel: 1 },
      { itemId: "arm_quartz_plate", chance: 0.48, enhanceLevel: 1 },
      { itemId: "ars_hlm_crystal_hawkeye", chance: 0.44, enhanceLevel: 1 },
      { itemId: "ars_arm_windrunner_jerkin", chance: 0.44, enhanceLevel: 1 },
      { itemId: "wpn_quartz_reaver", chance: 0.3, enhanceLevel: 1 },
      { itemId: "wpn_chroma_scepter", chance: 0.3, enhanceLevel: 1 },
      { itemId: "wpn_glitch_fangs", chance: 0.3, enhanceLevel: 1 },
      { itemId: "wpn_pulse_carbine", chance: 0.3, enhanceLevel: 1 },
      { itemId: "wpn_frost_longbow", chance: 0.36, enhanceLevel: 1 },
      { itemId: "wpn_volt_repeating_crossbow", chance: 0.36, enhanceLevel: 1 },
      { itemId: "ars_wpn_venom_repeater", chance: 0.42, enhanceLevel: 1 },
      { itemId: "ars_wpn_stormfeather_bow", chance: 0.34, enhanceLevel: 1 },
      { itemId: "ars_wpn_tinker_nature_sprayer", chance: 0.36, enhanceLevel: 1 },
      { itemId: "exp_wpn_frostfang_edge", chance: 0.28, enhanceLevel: 1 },
      { itemId: "exp_wpn_amber_railcarbine", chance: 0.28, enhanceLevel: 1 },
      { itemId: "chp_quiver_feather", chance: 0.34, enhanceLevel: 1 },
    ],
  },
  boss_volcano_null: {
    guaranteed: [
      { itemId: "mat_amber_fang", chance: 1, minQty: 1, maxQty: 1 },
      { itemId: "mat_eclipse_coal", chance: 1, minQty: 2, maxQty: 3 },
      { itemId: "mat_amber_gem", chance: 1, minQty: 3, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 1, minQty: 4, maxQty: 6 },
      { itemId: "mat_pigment_red", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "pot_hp_supreme", chance: 1, minQty: 2, maxQty: 3 },
    ],
    rolls: [
      { itemId: "key_season_summer", chance: 0.7, minQty: 1, maxQty: 2 },
      { itemId: "mat_blood_shard", chance: 0.55, minQty: 1, maxQty: 2 },
      { itemId: "wp_forge_hammer", chance: 0.28 },
      { itemId: "hm_ash_visor", chance: 0.34 },
      { itemId: "ac_ember_crest", chance: 0.32 },
      { itemId: "cs_fate_die", chance: 0.28 },
      { itemId: "exo_wpn_phoenix_rod", chance: 0.16, enhanceLevel: 2 },
      { itemId: "exo_wpn_rocket_barrage", chance: 0.16, enhanceLevel: 2 },
      { itemId: "exo_armor_magma_core", chance: 0.16, enhanceLevel: 2 },
      { itemId: "exo_boots_quake_stompers", chance: 0.16, enhanceLevel: 2 },
      { itemId: "exo_acc_meteor_band", chance: 0.16, enhanceLevel: 2 },
      { itemId: "wpn_amber_fury", chance: 0.5, enhanceLevel: 2 },
      { itemId: "wpn_amber_staff", chance: 0.38, enhanceLevel: 2 },
      { itemId: "wpn_magma_fangs", chance: 0.38, enhanceLevel: 2 },
      { itemId: "wpn_thermal_repeater", chance: 0.38, enhanceLevel: 2 },
      { itemId: "wpn_blaze_elem_bow", chance: 0.44, enhanceLevel: 2 },
      { itemId: "wpn_amber_heavy_crossbow", chance: 0.44, enhanceLevel: 2 },
      { itemId: "ars_wpn_magma_siegebow", chance: 0.44, enhanceLevel: 2 },
      { itemId: "ars_wpn_void_arbalest", chance: 0.38, enhanceLevel: 2 },
      { itemId: "ars_wpn_tinker_magma_mortar", chance: 0.4, enhanceLevel: 2 },
      { itemId: "ars_wpn_knight_void_bastion", chance: 0.36, enhanceLevel: 2 },
      { itemId: "ars_arm_abyssal_carapace", chance: 0.38, enhanceLevel: 2 },
      { itemId: "ars_rng_prismatic_resonator", chance: 0.38, enhanceLevel: 2 },
      { itemId: "hlm_deadeye_monocle", chance: 0.4, enhanceLevel: 2 },
      { itemId: "arm_galeforce_brigandine", chance: 0.4, enhanceLevel: 2 },
      { itemId: "hlm_amber_crown", chance: 0.52, enhanceLevel: 2 },
      { itemId: "arm_amber_aegis", chance: 0.52, enhanceLevel: 2 },
      { itemId: "rng_amber_heart", chance: 0.45, enhanceLevel: 2 },
    ],
  },
  boss_ice_cave_null: {
    guaranteed: [
      { itemId: "mat_crystal_heart", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_void_prism", chance: 1, minQty: 3, maxQty: 4 },
      { itemId: "mat_quartz_shard", chance: 1, minQty: 4, maxQty: 6 },
      { itemId: "mat_prism_shard", chance: 1, minQty: 5, maxQty: 8 },
      { itemId: "mat_pigment_cyan", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "pot_hp_supreme", chance: 1, minQty: 2, maxQty: 3 },
    ],
    rolls: [
      { itemId: "key_season_winter", chance: 0.55, minQty: 1, maxQty: 2 },
      { itemId: "key_season_eclipse", chance: 0.72, minQty: 1, maxQty: 2 },
      { itemId: "mat_meteor_shard", chance: 0.45, minQty: 1, maxQty: 1 },
      { itemId: "mat_blood_shard", chance: 0.65, minQty: 1, maxQty: 2 },
      { itemId: "pot_elixir_chroma", chance: 0.35 },
      { itemId: "pot_overdrive_vial", chance: 0.35 },
      { itemId: "exo_helm_frost_gaze", chance: 0.22, enhanceLevel: 2 },
      { itemId: "exo_wpn_tesla_coilgun", chance: 0.18, enhanceLevel: 2 },
      { itemId: "exo_wpn_thunder_halberd", chance: 0.18, enhanceLevel: 2 },
      { itemId: "exo_armor_void_shroud", chance: 0.18, enhanceLevel: 3 },
      { itemId: "exo_boots_blink_treads", chance: 0.2, enhanceLevel: 2 },
      { itemId: "exo_acc_twin_prism", chance: 0.18, enhanceLevel: 3 },
      { itemId: "hlm_prism_halo", chance: 0.45, enhanceLevel: 2 },
      { itemId: "arm_prism_mantle", chance: 0.45, enhanceLevel: 2 },
      { itemId: "ars_hlm_permafrost_crown", chance: 0.46, enhanceLevel: 2 },
      { itemId: "ars_arm_abyssal_carapace", chance: 0.42, enhanceLevel: 2 },
      { itemId: "ars_rng_singularity_loop", chance: 0.38, enhanceLevel: 2 },
      { itemId: "acc_grimoire_arcane", chance: 0.45, enhanceLevel: 2 },
      { itemId: "wpn_void_scythe", chance: 0.4, enhanceLevel: 2 },
      { itemId: "ars_wpn_rogue_frost_stiletto", chance: 0.38, enhanceLevel: 2 },
      { itemId: "wpn_astral_scepter", chance: 0.32, enhanceLevel: 2 },
      { itemId: "wpn_quantum_blades", chance: 0.32, enhanceLevel: 2 },
      { itemId: "wpn_singularity_cannon", chance: 0.32, enhanceLevel: 2 },
      { itemId: "wpn_prism_wind_bow", chance: 0.34, enhanceLevel: 2 },
      { itemId: "wpn_deadeye_crossbow", chance: 0.34, enhanceLevel: 2 },
      { itemId: "ars_wpn_glacial_starbow", chance: 0.38, enhanceLevel: 2 },
      { itemId: "ars_wpn_spectrum_ballista", chance: 0.28, enhanceLevel: 2 },
      { itemId: "b1_wpn_chrono_bow", chance: 0.26, enhanceLevel: 2 },
      { itemId: "exp_wpn_solaris_lance", chance: 0.28, enhanceLevel: 2 },
      { itemId: "exp_wpn_astral_monolith_staff", chance: 0.28, enhanceLevel: 2 },
      { itemId: "exp_wpn_eclipse_twinblade", chance: 0.28, enhanceLevel: 2 },
      { itemId: "exp_wpn_orbital_pulse_launcher", chance: 0.28, enhanceLevel: 2 },
      { itemId: "chp_piercing_sight", chance: 0.3, enhanceLevel: 2 },
      { itemId: "cs_fate_die", chance: 0.4 },
    ],
  },
};

export const MAP_ENEMY_DROP_TABLES: Record<MapId, Record<string, EnemyDropTable>> = {
  town: {},
  meadow: {},
  beach: {},
  quartz: {},
  marsh: {},
  amber: {},
  volcano: {},
  ruins: {},
  ice_cave: {},
  dungeon_sanctum: {},
};

for (const map of Object.values(MAP_CATALOG)) {
  if (map.safeZone) continue;
  for (const enemyId of [...map.enemyIds, ...map.bossIds]) {
    const table = ENEMY_DROP_TABLES[enemyId];
    if (table) MAP_ENEMY_DROP_TABLES[map.id][enemyId] = table;
  }
}

/** Rolls drops only when the enemy is registered for the supplied map (legacy compat). */
export function rollEnemyDropTable(enemyId: string, mapId?: MapId): RolledDrop[] {
  const table = mapId ? MAP_ENEMY_DROP_TABLES[mapId]?.[enemyId] : ENEMY_DROP_TABLES[enemyId];
  if (!table) return [];
  const out: RolledDrop[] = [];

  const processList = (list: DropTableEntry[], alwaysDrop: boolean) => {
    for (const entry of list) {
      if (!alwaysDrop && Math.random() > entry.chance) continue;
      const minQ = entry.minQty ?? 1;
      const maxQ = entry.maxQty ?? minQ;
      const qty = minQ + Math.floor(Math.random() * (maxQ - minQ + 1));
      out.push({
        itemId: entry.itemId,
        qty,
        enhanceLevel: entry.enhanceLevel ?? 0,
      });
    }
  };

  if (table.guaranteed) processList(table.guaranteed, true);
  processList(table.rolls, false);
  return out;
}

// ============================================================================
// PHASE 4 ITEM 1 — COMPLETE MAP × SOURCE LOOT MATRIX, LUCK & PITY ENGINE
// ============================================================================

const RARITY_ORDER: readonly Rarity[] = ["common", "uncommon", "rare", "epic", "cursed", "legendary"];
const RARITY_SET = new Set<string>(RARITY_ORDER);

export const MAP_EXCLUSIVE_ITEM_IDS: Readonly<Record<MapId, readonly string[]>> = {
  town: [],
  meadow: ["mat_warden_crest", "hid_boss_warden_mantle"],
  beach: ["mat_coral_pearl", "mat_tide_salt"],
  quartz: ["mat_crystal_heart", "mat_elder_core", "hid_boss_prism_visor"],
  marsh: ["mat_marsh_peat", "mat_marsh_lotus"],
  amber: ["mat_amber_fang", "hid_boss_null_treads"],
  volcano: ["mat_magma_core", "mat_obsidian_shard"],
  ruins: ["mat_origin_star", "mat_eclipse_heart", "hid_boss_eraser_edge", "hm_eclipse_crown"],
  ice_cave: ["mat_frost_crystal", "mat_permafrost_core"],
  dungeon_sanctum: [],
};

const ITEM_EXCLUSIVE_MAP_LOOKUP: ReadonlyMap<string, readonly MapId[]> = (() => {
  const lookup = new Map<string, MapId[]>();
  for (const [mapId, ids] of Object.entries(MAP_EXCLUSIVE_ITEM_IDS) as [MapId, readonly string[]][]) {
    for (const id of ids) {
      const existing = lookup.get(id) ?? [];
      if (!existing.includes(mapId)) existing.push(mapId);
      lookup.set(id, existing);
    }
  }
  for (const item of Object.values(ITEMS)) {
    if (item.exclusiveToMaps?.length) {
      const existing = lookup.get(item.id) ?? [];
      for (const mapId of item.exclusiveToMaps) {
        if (!existing.includes(mapId)) existing.push(mapId);
      }
      lookup.set(item.id, existing);
    }
  }
  return lookup;
})();

export const MAP_QUALITY_WEIGHTS: Readonly<Record<MapId, QualityWeights>> = {
  town: {},
  meadow: { common: 48, uncommon: 34, rare: 15, epic: 2.5, legendary: 0.5 },
  beach: { common: 40, uncommon: 36, rare: 19, epic: 4, legendary: 1 },
  quartz: { common: 22, uncommon: 38, rare: 29, epic: 9, legendary: 2 },
  marsh: { common: 18, uncommon: 36, rare: 32, epic: 11.5, legendary: 2.5 },
  amber: { common: 8, uncommon: 24, rare: 38, epic: 23, legendary: 7 },
  volcano: { common: 6, uncommon: 20, rare: 39, epic: 26, legendary: 9 },
  ruins: { common: 2, uncommon: 12, rare: 34, epic: 36, legendary: 16 },
  ice_cave: { common: 2, uncommon: 11, rare: 33, epic: 37, legendary: 17 },
  dungeon_sanctum: { common: 2, uncommon: 14, rare: 36, epic: 34, legendary: 14 },
};

const SOURCE_QUALITY_MULT: Readonly<Record<LootSourceKind, Record<Rarity, number>>> = {
  enemy: { common: 1.0, uncommon: 1.0, rare: 1.0, epic: 1.0, cursed: 1.0, legendary: 1.0 },
  mine: { common: 1.1, uncommon: 1.15, rare: 1.05, epic: 0.9, cursed: 0.5, legendary: 0.85 },
  chest: { common: 0.35, uncommon: 0.9, rare: 1.45, epic: 1.65, cursed: 1.1, legendary: 1.55 },
  boss: { common: 0.15, uncommon: 0.65, rare: 1.35, epic: 2.2, cursed: 1.4, legendary: 2.8 },
};

const LUCK_QUALITY_SHIFT: Readonly<Record<Rarity, number>> = {
  common: -0.45,
  uncommon: -0.1,
  rare: 0.55,
  epic: 1.15,
  cursed: 0.85,
  legendary: 1.8,
};

export function clampLuckRating(luck?: number): number {
  if (typeof luck !== "number" || !Number.isFinite(luck)) return 0;
  return Math.max(0, Math.min(1, luck));
}

export function derivePlayerLuckRating(stats?: {
  crit?: number;
  elementBonus?: number;
  buffActive?: boolean;
  level?: number;
  luckBonus?: number;
}): number {
  if (!stats) return 0;
  const critPart = Math.max(0, (stats.crit ?? 5) - 5) * 0.008;
  const elemPart = Math.max(0, stats.elementBonus ?? 0) * 0.002;
  const levelPart = Math.max(0, (stats.level ?? 1) - 1) * 0.005;
  const buffPart = stats.buffActive ? 0.1 : 0;
  const bonusPart = stats.luckBonus ?? 0;
  return clampLuckRating(critPart + elemPart + levelPart + buffPart + bonusPart);
}

export function scaleDropChanceWithLuck(baseChance: number, luckRating: number, luckScale = 1): number {
  if (!Number.isFinite(baseChance) || baseChance <= 0) return 0;
  if (baseChance >= 1) return 1;
  const luck = clampLuckRating(luckRating);
  const scale = Number.isFinite(luckScale) ? Math.max(0, luckScale) : 1;
  const boosted = baseChance * (1 + luck * 0.65 * scale);
  return Math.min(0.995, boosted);
}

export function computeEffectiveQualityWeights(
  baseWeights: QualityWeights,
  luckRating = 0
): QualityWeights {
  const luck = clampLuckRating(luckRating);
  const out: QualityWeights = {};
  for (const rarity of RARITY_ORDER) {
    const raw = baseWeights[rarity];
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) continue;
    const factor = Math.max(0.1, 1 + LUCK_QUALITY_SHIFT[rarity] * luck);
    out[rarity] = Number((raw * factor).toFixed(4));
  }
  return out;
}

function buildSourceQualityWeights(mapId: MapId, sourceKind: LootSourceKind): QualityWeights {
  const base = MAP_QUALITY_WEIGHTS[mapId];
  const mult = SOURCE_QUALITY_MULT[sourceKind];
  const out: QualityWeights = {};
  for (const rarity of RARITY_ORDER) {
    const w = base[rarity];
    if (typeof w !== "number" || w <= 0) continue;
    out[rarity] = Number((w * mult[rarity]).toFixed(4));
  }
  return out;
}

function selectRarityFromWeights(weights: QualityWeights, rng: LootRng): Rarity {
  const pairs: [Rarity, number][] = [];
  let total = 0;
  for (const rarity of RARITY_ORDER) {
    const w = weights[rarity];
    if (typeof w === "number" && Number.isFinite(w) && w > 0) {
      pairs.push([rarity, w]);
      total += w;
    }
  }
  if (pairs.length === 0 || total <= 0) return "uncommon";
  let cursor = rng() * total;
  for (const [rarity, w] of pairs) {
    cursor -= w;
    if (cursor <= 0) return rarity;
  }
  return pairs[pairs.length - 1][0];
}

export function pickEquipmentForMapSource(
  mapId: MapId,
  rarity: Rarity,
  preferredClassId?: ClassId,
  preferredClassBonus = 0,
  rng: LootRng = Math.random,
  maxTier?: number
): string {
  const isAllowedForMap = (itemId: string) => {
    const allowed = ITEM_EXCLUSIVE_MAP_LOOKUP.get(itemId);
    return !allowed || allowed.includes(mapId);
  };
  const findCandidates = (targetRarity: Rarity, enforceTier = true) =>
    Object.values(ITEMS).filter(
      (it) =>
        it.category === "equipment" &&
        it.rarity === targetRarity &&
        !it.isHidden &&
        !it.dropOnly &&
        !it.seasonalBannerId &&
        !(it as { eventOnly?: boolean }).eventOnly &&
        it.rarity !== "cursed" &&
        (!enforceTier || maxTier === undefined || getItemTier(it) <= maxTier) &&
        isAllowedForMap(it.id)
    );
  const fallbacks: Rarity[] =
    rarity === "legendary"
      ? ["legendary", "epic", "rare", "uncommon", "common"]
      : rarity === "epic"
        ? ["epic", "rare", "uncommon", "common"]
        : rarity === "rare"
          ? ["rare", "uncommon", "common"]
          : rarity === "uncommon"
            ? ["uncommon", "rare", "common"]
            : ["common", "uncommon", "rare"];
  let pool = findCandidates(rarity, true);
  if (pool.length === 0) {
    for (const candidateRarity of fallbacks) {
      if (maxTier === 2 && (candidateRarity === "epic" || candidateRarity === "legendary")) continue;
      if (maxTier === 3 && (candidateRarity === "epic" || candidateRarity === "legendary")) continue;
      pool = findCandidates(candidateRarity, true);
      if (pool.length > 0) break;
    }
  }
  if (pool.length === 0) {
    for (const candidateRarity of fallbacks) {
      pool = findCandidates(candidateRarity, false);
      if (pool.length > 0) break;
    }
  }
  if (pool.length === 0) {
    return pickRandomEquipByRarity(rarity, preferredClassId, rng);
  }
  const classBias = Math.min(0.9, 0.6 + Math.max(0, preferredClassBonus));
  if (preferredClassId && rng() < classBias) {
    const classPool = pool.filter((it) => canClassEquip(it, preferredClassId));
    if (classPool.length > 0) {
      return classPool[Math.floor(rng() * classPool.length)].id;
    }
  }
  return pool[Math.floor(rng() * pool.length)].id;
}

function getAllowedMapsForItem(entry: DropTableEntry): readonly MapId[] | undefined {
  const itemAllowed = ITEM_EXCLUSIVE_MAP_LOOKUP.get(entry.itemId);
  if (entry.exclusiveToMaps?.length && itemAllowed?.length) {
    return entry.exclusiveToMaps.filter((m) => itemAllowed.includes(m));
  }
  return entry.exclusiveToMaps ?? itemAllowed;
}

function cloneEntryForMap(entry: DropTableEntry, mapId: MapId): DropTableEntry {
  const allowed = getAllowedMapsForItem(entry);
  return {
    ...entry,
    ...(allowed ? { exclusiveToMaps: [...allowed] } : {}),
  };
}

function sanitizeRollsForMap(
  entries: readonly DropTableEntry[],
  mapId: MapId,
  extraEntries: readonly DropTableEntry[] = [],
  maxEquipmentTier?: number
): DropTableEntry[] {
  const allowsTier = (itemId: string): boolean => {
    if (maxEquipmentTier === undefined) return true;
    const def = ITEMS[itemId];
    return !(def?.category === "equipment" && getItemTier(def) > maxEquipmentTier);
  };
  const filtered = entries
    .filter((entry) => {
      if (!allowsTier(entry.itemId)) return false;
      const allowed = getAllowedMapsForItem(entry);
      return !allowed || allowed.includes(mapId);
    })
    .map((entry) => cloneEntryForMap(entry, mapId));
  const seen = new Set(filtered.map((e) => e.itemId));
  for (const extra of extraEntries) {
    if (!allowsTier(extra.itemId)) continue;
    const allowed = getAllowedMapsForItem(extra);
    if (allowed && !allowed.includes(mapId)) continue;
    if (!seen.has(extra.itemId)) {
      filtered.push(cloneEntryForMap(extra, mapId));
      seen.add(extra.itemId);
    }
  }
  return filtered;
}

function makeEnemyTable(mapId: MapId, enemyId: string): SourceLootTable {
  const edef = ENEMIES[enemyId];
  const base = ENEMY_DROP_TABLES[enemyId] ?? { rolls: [] };
  const mapDef = MAP_CATALOG[mapId];
  const extraByMap: Partial<Record<MapId, DropTableEntry[]>> = {
    meadow: [{ itemId: "mat_warden_crest", chance: 0.035, exclusiveToMaps: ["meadow"] }],
    beach: [
      { itemId: "mat_tide_salt", chance: 0.34, minQty: 1, maxQty: 2, exclusiveToMaps: ["beach"] },
      { itemId: "mat_coral_pearl", chance: 0.08, exclusiveToMaps: ["beach"] },
      { itemId: "key_season_spring", chance: 0.05 },
    ],
    quartz: [{ itemId: "mat_elder_core", chance: 0.03, exclusiveToMaps: ["quartz"] }],
    marsh: [
      { itemId: "mat_marsh_peat", chance: 0.36, minQty: 1, maxQty: 2, exclusiveToMaps: ["marsh"] },
      { itemId: "mat_marsh_lotus", chance: 0.075, exclusiveToMaps: ["marsh"] },
      { itemId: "mat_ancient_sap", chance: 0.25 },
      { itemId: "key_season_winter", chance: 0.055 },
    ],
    amber: [{ itemId: "mat_amber_fang", chance: 0.025, exclusiveToMaps: ["amber"] }],
    volcano: [
      { itemId: "mat_magma_core", chance: 0.26, exclusiveToMaps: ["volcano"] },
      { itemId: "mat_obsidian_shard", chance: 0.085, exclusiveToMaps: ["volcano"] },
      { itemId: "mat_eclipse_coal", chance: 0.3 },
      { itemId: "key_season_summer", chance: 0.065 },
    ],
    ruins: [{ itemId: "mat_origin_star", chance: 0.02, exclusiveToMaps: ["ruins"] }],
    ice_cave: [
      { itemId: "mat_frost_crystal", chance: 0.24, exclusiveToMaps: ["ice_cave"] },
      { itemId: "mat_permafrost_core", chance: 0.075, exclusiveToMaps: ["ice_cave"] },
      { itemId: "mat_pigment_cyan", chance: 0.26 },
      { itemId: "pot_aegis_flask", chance: 0.14 },
      { itemId: "key_season_eclipse", chance: 0.065 },
    ],
    dungeon_sanctum: [
      { itemId: "mat_void_prism", chance: 0.28 },
      { itemId: "mat_prism_shard", chance: 0.42, minQty: 1, maxQty: 2 },
      { itemId: "pot_overdrive_vial", chance: 0.14 },
    ],
  };

  const targetByMap: Record<MapId, (Rarity | string)[]> = {
    town: [],
    meadow: ["rare", "mat_warden_crest"],
    beach: ["rare", "epic", "legendary", "mat_coral_pearl"],
    quartz: ["epic", "legendary", "exo_wpn_tesla_coilgun", "exo_helm_storm_crown", "mat_elder_core"],
    marsh: ["epic", "legendary", "mat_marsh_lotus", "exo_wpn_phantom_boomerang"],
    amber: ["epic", "legendary", "mat_amber_fang", "exo_armor_magma_core"],
    volcano: ["epic", "legendary", "mat_obsidian_shard", "exo_wpn_phoenix_rod"],
    ruins: ["legendary", "exo_wpn_blackhole_orb", "exo_armor_void_shroud", "mat_origin_star"],
    ice_cave: ["epic", "legendary", "mat_permafrost_core", "exo_helm_frost_gaze"],
    dungeon_sanctum: ["epic", "legendary", "exo_wpn_blackhole_orb", "b1_wpn_chrono_disruptor"],
  };

  return {
    sourceId: enemyId,
    sourceKind: "enemy",
    mapId,
    label: edef?.name ?? enemyId,
    conditions: {
      minPlayerLevel: mapDef.minLevel,
      preferredClassBonus: 0.25,
    },
    qualityWeights: buildSourceQualityWeights(mapId, "enemy"),
    exclusiveItemIds: [...MAP_EXCLUSIVE_ITEM_IDS[mapId]],
    pity: {
      poolId: `pity_${mapId}_enemy`,
      softPityStart: 8,
      softPityStep: 0.05,
      hardPity: 15,
      targetRarityOrItemIds: targetByMap[mapId],
    },
    goldRange: edef?.gold ?? [12, 24],
    guaranteed: base.guaranteed ? sanitizeRollsForMap(base.guaranteed, mapId) : undefined,
    rolls: sanitizeRollsForMap(base.rolls, mapId, extraByMap[mapId] ?? []),
  };
}

function makeBossTable(mapId: MapId, bossId: string): SourceLootTable {
  const edef = ENEMIES[bossId];
  const mapDef = MAP_CATALOG[mapId];
  const base = ENEMY_DROP_TABLES[bossId] ?? { guaranteed: [], rolls: [] };

  const customGuaranteedByMap: Partial<Record<MapId, DropTableEntry[]>> = {
    beach: [
      { itemId: "mat_coral_pearl", chance: 1, minQty: 2, maxQty: 3, exclusiveToMaps: ["beach"] },
      { itemId: "mat_tide_salt", chance: 1, minQty: 3, maxQty: 5, exclusiveToMaps: ["beach"] },
      { itemId: "mat_prism_shard", chance: 1, minQty: 3, maxQty: 4 },
      { itemId: "mat_pigment_wind", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "wpn_meadow_edge", chance: 1, enhanceLevel: 0 },
    ],
    marsh: [
      { itemId: "mat_marsh_lotus", chance: 1, minQty: 1, maxQty: 2, exclusiveToMaps: ["marsh"] },
      { itemId: "mat_marsh_peat", chance: 1, minQty: 3, maxQty: 5, exclusiveToMaps: ["marsh"] },
      { itemId: "mat_ancient_sap", chance: 1, minQty: 3, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 1, minQty: 3, maxQty: 5 },
      { itemId: "mat_pigment_green", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "chp_prism_core", chance: 1, enhanceLevel: 1 },
    ],
    volcano: [
      { itemId: "mat_magma_core", chance: 1, minQty: 2, maxQty: 3, exclusiveToMaps: ["volcano"] },
      { itemId: "mat_eclipse_coal", chance: 1, minQty: 3, maxQty: 5 },
      { itemId: "mat_amber_gem", chance: 1, minQty: 3, maxQty: 5 },
      { itemId: "mat_pigment_red", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "wpn_amber_fury", chance: 1, enhanceLevel: 2 },
      { itemId: "pot_hp_supreme", chance: 1, minQty: 2, maxQty: 3 },
    ],
    ice_cave: [
      { itemId: "mat_frost_crystal", chance: 1, minQty: 2, maxQty: 4, exclusiveToMaps: ["ice_cave"] },
      { itemId: "mat_quartz_shard", chance: 1, minQty: 4, maxQty: 6 },
      { itemId: "mat_void_prism", chance: 1, minQty: 2, maxQty: 3 },
      { itemId: "mat_pigment_cyan", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "pot_aegis_flask", chance: 1, minQty: 2, maxQty: 3 },
    ],
    dungeon_sanctum: [
      { itemId: "mat_void_prism", chance: 1, minQty: 3, maxQty: 5 },
      { itemId: "mat_amber_fang", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_eclipse_coal", chance: 1, minQty: 2, maxQty: 4 },
      { itemId: "pot_elixir_chroma", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "wpn_amber_fury", chance: 1, enhanceLevel: 2 },
    ],
  };

  const extraRollsByMap: Partial<Record<MapId, DropTableEntry[]>> = {
    meadow: [
      {
        itemId: "hid_boss_warden_mantle",
        chance: 1.0,
        enhanceLevel: 0,
        exclusiveToMaps: ["meadow"],
        conditions: { firstClearOnly: true },
      },
      {
        itemId: "hid_boss_warden_mantle",
        chance: 0.4,
        enhanceLevel: 0,
        exclusiveToMaps: ["meadow"],
      },
    ],
    beach: [
      { itemId: "mat_coral_pearl", chance: 0.65, minQty: 1, maxQty: 2, exclusiveToMaps: ["beach"] },
      { itemId: "key_season_spring", chance: 0.78, minQty: 1, maxQty: 2 },
      { itemId: "exo_wpn_venom_claws", chance: 0.24, enhanceLevel: 0 },
    ],
    quartz: [
      {
        itemId: "hid_boss_prism_visor",
        chance: 1.0,
        enhanceLevel: 1,
        exclusiveToMaps: ["quartz"],
        conditions: { firstClearOnly: true },
      },
      {
        itemId: "hid_boss_prism_visor",
        chance: 0.4,
        enhanceLevel: 1,
        exclusiveToMaps: ["quartz"],
      },
    ],
    marsh: [
      { itemId: "mat_marsh_lotus", chance: 0.6, minQty: 1, maxQty: 2, exclusiveToMaps: ["marsh"] },
      { itemId: "cs_mirage_vial", chance: 0.55 },
      { itemId: "key_season_winter", chance: 0.75, minQty: 1, maxQty: 2 },
    ],
    amber: [
      {
        itemId: "hid_boss_null_treads",
        chance: 1.0,
        enhanceLevel: 2,
        exclusiveToMaps: ["amber"],
        conditions: { firstClearOnly: true },
      },
      {
        itemId: "hid_boss_null_treads",
        chance: 0.4,
        enhanceLevel: 2,
        exclusiveToMaps: ["amber"],
      },
    ],
    volcano: [
      { itemId: "mat_obsidian_shard", chance: 0.65, minQty: 1, maxQty: 2, exclusiveToMaps: ["volcano"] },
      { itemId: "exo_armor_magma_core", chance: 0.24, enhanceLevel: 2 },
      { itemId: "exo_boots_quake_stompers", chance: 0.24, enhanceLevel: 2 },
      { itemId: "exo_wpn_phoenix_rod", chance: 0.22, enhanceLevel: 2 },
    ],
    ruins: [
      {
        itemId: "hid_boss_eraser_edge",
        chance: 1.0,
        enhanceLevel: 3,
        exclusiveToMaps: ["ruins"],
        conditions: { firstClearOnly: true },
      },
      {
        itemId: "hid_boss_eraser_edge",
        chance: 0.45,
        enhanceLevel: 3,
        exclusiveToMaps: ["ruins"],
      },
      {
        itemId: "hm_eclipse_crown",
        chance: 0.08,
        enhanceLevel: 0,
        exclusiveToMaps: ["ruins"],
      },
    ],
    ice_cave: [
      { itemId: "mat_permafrost_core", chance: 0.55, minQty: 1, maxQty: 2, exclusiveToMaps: ["ice_cave"] },
      { itemId: "exo_helm_frost_gaze", chance: 0.26, enhanceLevel: 2 },
      { itemId: "exo_armor_void_shroud", chance: 0.22, enhanceLevel: 2 },
      { itemId: "exo_boots_blink_treads", chance: 0.22, enhanceLevel: 2 },
    ],
    dungeon_sanctum: [
      { itemId: "exo_wpn_blood_greatsword", chance: 0.24, enhanceLevel: 2 },
      { itemId: "exo_acc_twin_prism", chance: 0.22, enhanceLevel: 2 },
      { itemId: "b1_arm_crimson_ward", chance: 0.14, enhanceLevel: 1 },
    ],
  };

  const bossPityTargets: Record<MapId, (Rarity | string)[]> = {
    town: [],
    meadow: ["rare", "uncommon", "arm_meadow_mail", "hlm_meadow_crest"],
    beach: ["rare", "exo_wpn_venom_claws"],
    quartz: ["rare", "exo_wpn_thunder_halberd", "exo_helm_storm_crown", "exo_helm_frost_gaze", "mat_meteor_shard"],
    marsh: ["rare", "exo_wpn_thunder_halberd", "exo_wpn_phantom_boomerang", "mat_meteor_shard"],
    amber: ["exo_wpn_blood_greatsword", "exo_wpn_phoenix_rod", "exo_armor_magma_core", "wp_forge_hammer"],
    volcano: ["mat_obsidian_shard", "exo_wpn_phoenix_rod", "exo_armor_magma_core", "exo_boots_quake_stompers"],
    ruins: ["exo_wpn_blackhole_orb", "exo_armor_void_shroud", "exo_acc_twin_prism", "hm_eclipse_crown"],
    ice_cave: ["mat_permafrost_core", "exo_helm_frost_gaze", "exo_armor_void_shroud", "exo_boots_blink_treads"],
    dungeon_sanctum: ["epic", "legendary", "exo_wpn_blood_greatsword", "exo_acc_twin_prism"],
  };

  const isBossOne =
    bossId === "boss_xing_warden" ||
    bossId === "boss_beach_warden" ||
    mapId === "meadow";
  const isBossTwo =
    bossId === "boss_blight_root" ||
    bossId === "boss_marsh_blight";
  const isBossFour =
    bossId === "boss_the_eraser" ||
    bossId === "boss_ice_cave_null" ||
    mapId === "ice_cave" ||
    mapId === "dungeon_sanctum";
  const maxEquipmentTier = isBossOne ? 2 : isBossTwo ? 3 : isBossFour ? 5 : 4;
  const enhanceRange: [number, number] = isBossOne
    ? [0, 0]
    : isBossTwo
      ? [0, 1]
      : isBossFour
        ? [2, 3]
        : [0, 2];
  const qualityWeights: QualityWeights = isBossOne
    ? { common: 25, uncommon: 55, rare: 20 }
    : isBossTwo
      ? { common: 12, uncommon: 34, rare: 46, epic: 8 }
      : maxEquipmentTier <= 4
        ? { uncommon: 16, rare: 44, epic: 40 }
        : buildSourceQualityWeights(mapId, "boss");

  const guaranteedRaw = customGuaranteedByMap[mapId] ?? base.guaranteed ?? [];
  return {
    sourceId: bossId,
    sourceKind: "boss",
    mapId,
    label: edef?.name ?? bossId,
    conditions: {
      minPlayerLevel: mapDef.minLevel,
      preferredClassBonus: 0.3,
    },
    qualityWeights,
    exclusiveItemIds: [...MAP_EXCLUSIVE_ITEM_IDS[mapId]],
    pity: {
      poolId: `pity_${mapId}_boss`,
      softPityStart: 2,
      softPityStep: 0.15,
      hardPity: 5,
      targetRarityOrItemIds: bossPityTargets[mapId],
    },
    goldRange: edef?.gold ?? [200, 320],
    guaranteed: sanitizeRollsForMap(guaranteedRaw, mapId, [], maxEquipmentTier),
    rolls: sanitizeRollsForMap(base.rolls, mapId, extraRollsByMap[mapId] ?? [], maxEquipmentTier),
    bonusEquipmentRolls: 1,
    equipmentEnhanceLevel: enhanceRange[1],
    maxEquipmentTier,
    enhanceRange,
  };
}

function makeChestTable(mapId: MapId, chestId: string, label: string): SourceLootTable {
  const mapDef = MAP_CATALOG[mapId];
  const isBossChest = chestId.includes("boss") || chestId.includes("cache") || chestId.includes("coffer");
  const isLegacyBossKey: Partial<Record<string, string>> = {
    camp_meadow_boss: "key_season_spring",
    camp_quartz_boss: "key_season_winter",
    camp_amber_boss: "key_season_summer",
    camp_world_boss: "key_season_eclipse",
  };

  const shardQty = mapDef.difficultyTier.rank >= 4 ? 6 : mapDef.difficultyTier.rank >= 2 ? 4 : 2;
  const goldRange: [number, number] =
    mapDef.difficultyTier.rank >= 5
      ? [240, 320]
      : mapDef.difficultyTier.rank >= 3
        ? [135, 195]
        : [65, 115];

  const guaranteed: DropTableEntry[] = [{ itemId: "mat_prism_shard", chance: 1, minQty: shardQty, maxQty: shardQty + 2 }];
  const bossKey = isLegacyBossKey[chestId];
  if (bossKey) {
    guaranteed.push({ itemId: bossKey, chance: 1, minQty: 1, maxQty: 1 });
  }

  const rollsByMap: Record<MapId, DropTableEntry[]> = {
    town: [],
    meadow: [
      { itemId: "mat_warden_crest", chance: 0.35, exclusiveToMaps: ["meadow"] },
      { itemId: "mat_ancient_sap", chance: 0.6, minQty: 1, maxQty: 2 },
      { itemId: "pot_hp", chance: 0.75, minQty: 2, maxQty: 3 },
      { itemId: "key_season_spring", chance: 0.25 },
      { itemId: "mat_pigment_wind", chance: 0.35, conditions: { requiresRestoredBiome: true } },
    ],
    beach: [
      { itemId: "mat_coral_pearl", chance: 0.55, minQty: 1, maxQty: 2, exclusiveToMaps: ["beach"] },
      { itemId: "mat_tide_salt", chance: 0.85, minQty: 2, maxQty: 4, exclusiveToMaps: ["beach"] },
      { itemId: "pot_stamina", chance: 0.65, minQty: 1, maxQty: 2 },
      { itemId: "key_season_spring", chance: 0.35 },
      { itemId: "pot_wind_surge", chance: 0.35, conditions: { requiresRestoredBiome: true } },
    ],
    quartz: [
      { itemId: "mat_crystal_heart", chance: 0.35, exclusiveToMaps: ["quartz"] },
      { itemId: "mat_quartz_shard", chance: 0.85, minQty: 2, maxQty: 4 },
      { itemId: "pot_hp_greater", chance: 0.75, minQty: 2, maxQty: 3 },
      { itemId: "key_season_winter", chance: 0.3 },
      { itemId: "mat_pigment_cyan", chance: 0.4, conditions: { requiresRestoredBiome: true } },
    ],
    marsh: [
      { itemId: "mat_marsh_lotus", chance: 0.52, minQty: 1, maxQty: 2, exclusiveToMaps: ["marsh"] },
      { itemId: "mat_marsh_peat", chance: 0.85, minQty: 2, maxQty: 4, exclusiveToMaps: ["marsh"] },
      { itemId: "cs_mirage_vial", chance: 0.45, minQty: 1, maxQty: 2 },
      { itemId: "key_season_winter", chance: 0.35 },
      { itemId: "mat_pigment_green", chance: 0.4, conditions: { requiresRestoredBiome: true } },
    ],
    amber: [
      { itemId: "mat_amber_fang", chance: 0.35, exclusiveToMaps: ["amber"] },
      { itemId: "mat_amber_gem", chance: 0.85, minQty: 2, maxQty: 4 },
      { itemId: "mat_eclipse_coal", chance: 0.6, minQty: 1, maxQty: 2 },
      { itemId: "key_season_summer", chance: 0.35 },
      { itemId: "cs_fate_die", chance: 0.25, conditions: { requiresRestoredBiome: true } },
    ],
    volcano: [
      { itemId: "mat_obsidian_shard", chance: 0.48, minQty: 1, maxQty: 2, exclusiveToMaps: ["volcano"] },
      { itemId: "mat_magma_core", chance: 0.8, minQty: 2, maxQty: 3, exclusiveToMaps: ["volcano"] },
      { itemId: "mat_eclipse_coal", chance: 0.7, minQty: 1, maxQty: 3 },
      { itemId: "key_season_summer", chance: 0.4 },
      { itemId: "mat_pigment_red", chance: 0.45, conditions: { requiresRestoredBiome: true } },
    ],
    ruins: [
      { itemId: "mat_origin_star", chance: 0.3, exclusiveToMaps: ["ruins"] },
      { itemId: "mat_void_prism", chance: 0.85, minQty: 2, maxQty: 3 },
      { itemId: "mat_meteor_shard", chance: 0.35 },
      { itemId: "cs_fate_die", chance: 0.38 },
      { itemId: "key_season_eclipse", chance: 0.4 },
    ],
    ice_cave: [
      { itemId: "mat_permafrost_core", chance: 0.42, minQty: 1, maxQty: 2, exclusiveToMaps: ["ice_cave"] },
      { itemId: "mat_frost_crystal", chance: 0.82, minQty: 2, maxQty: 4, exclusiveToMaps: ["ice_cave"] },
      { itemId: "pot_aegis_flask", chance: 0.6, minQty: 1, maxQty: 2 },
      { itemId: "key_season_eclipse", chance: 0.38 },
      { itemId: "mat_pigment_chroma", chance: 0.32, conditions: { requiresRestoredBiome: true } },
    ],
    dungeon_sanctum: [
      { itemId: "mat_void_prism", chance: 0.85, minQty: 2, maxQty: 4 },
      { itemId: "mat_blood_shard", chance: 0.6, minQty: 1, maxQty: 2 },
      { itemId: "cs_fate_die", chance: 0.35 },
      { itemId: "pot_elixir_chroma", chance: 0.5, minQty: 1, maxQty: 2 },
    ],
  };

  const chestPityTargets: Record<MapId, (Rarity | string)[]> = {
    town: [],
    meadow: ["epic", "legendary", "mat_warden_crest"],
    beach: ["epic", "legendary", "mat_coral_pearl"],
    quartz: ["epic", "legendary", "mat_crystal_heart"],
    marsh: ["epic", "legendary", "mat_marsh_lotus"],
    amber: ["legendary", "mat_amber_fang", "cs_fate_die"],
    volcano: ["epic", "legendary", "mat_obsidian_shard"],
    ruins: ["legendary", "mat_origin_star", "mat_meteor_shard"],
    ice_cave: ["legendary", "mat_permafrost_core"],
    dungeon_sanctum: ["epic", "legendary", "cs_fate_die", "mat_void_prism"],
  };

  return {
    sourceId: chestId,
    sourceKind: "chest",
    mapId,
    label,
    conditions: {
      minPlayerLevel: mapDef.minLevel,
      preferredClassBonus: 0.25,
    },
    qualityWeights: buildSourceQualityWeights(mapId, "chest"),
    exclusiveItemIds: [...MAP_EXCLUSIVE_ITEM_IDS[mapId]],
    pity: {
      poolId: `pity_${mapId}_chest`,
      softPityStart: 2,
      softPityStep: 0.16,
      hardPity: 4,
      targetRarityOrItemIds: chestPityTargets[mapId],
    },
    goldRange,
    guaranteed,
    rolls: rollsByMap[mapId],
    bonusEquipmentRolls: 1,
    equipmentEnhanceLevel: mapDef.difficultyTier.rank >= 4 ? 2 : isBossChest ? 1 : 0,
  };
}

function makeMineTable(
  mapId: MapId,
  mineId: string,
  label: string,
  primaryItemId: string,
  primaryQty: [number, number],
  rolls: DropTableEntry[],
  pityTargets: (Rarity | string)[]
): SourceLootTable {
  const mapDef = MAP_CATALOG[mapId];
  return {
    sourceId: mineId,
    sourceKind: "mine",
    mapId,
    label,
    conditions: {
      minPlayerLevel: mapDef.minLevel,
    },
    qualityWeights: buildSourceQualityWeights(mapId, "mine"),
    exclusiveItemIds: [...MAP_EXCLUSIVE_ITEM_IDS[mapId]],
    pity: {
      poolId: `pity_${mapId}_mine`,
      softPityStart: 5,
      softPityStep: 0.1,
      hardPity: 10,
      targetRarityOrItemIds: pityTargets,
    },
    goldRange: [4, 14],
    guaranteed: [{ itemId: primaryItemId, chance: 1, minQty: primaryQty[0], maxQty: primaryQty[1] }],
    rolls,
  };
}

function buildMapSourceLootMatrix(): Readonly<Record<MapId, MapSourceLootMatrixEntry>> {
  const matrix = {} as Record<MapId, MapSourceLootMatrixEntry>;

  for (const mapId of Object.keys(MAP_CATALOG) as MapId[]) {
    const mapDef = MAP_CATALOG[mapId];
    if (mapDef.safeZone) {
      matrix[mapId] = {
        mapId,
        safeZone: true,
        exclusiveItemIds: [],
        qualityWeights: {},
        sources: {
          enemy: { safeZone: true, tables: {} },
          boss: { safeZone: true, tables: {} },
          chest: { safeZone: true, tables: {} },
          mine: { safeZone: true, tables: {} },
        },
      };
      continue;
    }

    const enemyTables: Record<string, SourceLootTable> = {};
    for (const enemyId of mapDef.enemyIds) {
      if (ENEMIES[enemyId]?.isBoss) continue;
      enemyTables[enemyId] = makeEnemyTable(mapId, enemyId);
    }

    const bossTables: Record<string, SourceLootTable> = {};
    for (const bossId of mapDef.bossIds) {
      bossTables[bossId] = makeBossTable(mapId, bossId);
    }

    const chestTables: Record<string, SourceLootTable> = {};
    for (const chestId of mapDef.chestIds) {
      const label = chestId.startsWith("wp_chest_")
        ? `Rương Trụ ${WAYPOINTS.find((w) => `wp_chest_${w.id}` === chestId)?.name ?? chestId}`
        : chestId.includes("boss")
          ? `Rương Thủ Lĩnh ${mapDef.name}`
          : `Kho Báu ${mapDef.name}`;
      chestTables[chestId] = makeChestTable(mapId, chestId, label);
    }

    const mineTables: Record<string, SourceLootTable> = {};
    if (mapId in MAP_REGISTRY) {
      for (const rdef of WORLD_RESOURCES.filter((r) => r.biome === mapId)) {
        const extraMineRolls: Record<BiomeId, DropTableEntry[]> = {
          town: [],
          meadow: [
            { itemId: "mat_prism_shard", chance: 0.22 },
            { itemId: "mat_ancient_sap", chance: 0.25 },
            { itemId: "mat_warden_crest", chance: 0.04, exclusiveToMaps: ["meadow"] },
            { itemId: "mat_pigment_green", chance: 0.12, conditions: { requiresRestoredBiome: true } },
          ],
          quartz: [
            { itemId: "mat_prism_shard", chance: 0.3 },
            { itemId: "mat_pigment_cyan", chance: 0.16 },
            { itemId: "mat_elder_core", chance: 0.045, exclusiveToMaps: ["quartz"] },
            { itemId: "mat_crystal_heart", chance: 0.035, exclusiveToMaps: ["quartz"], conditions: { requiresRestoredBiome: true } },
          ],
          amber: [
            { itemId: "mat_eclipse_coal", chance: 0.34 },
            { itemId: "mat_pigment_quake", chance: 0.18 },
            { itemId: "mat_amber_fang", chance: 0.04, exclusiveToMaps: ["amber"] },
            { itemId: "mat_blood_shard", chance: 0.15, conditions: { requiresRestoredBiome: true } },
          ],
          ruins: [
            { itemId: "mat_blood_shard", chance: 0.35 },
            { itemId: "mat_meteor_shard", chance: 0.12 },
            { itemId: "mat_origin_star", chance: 0.04, exclusiveToMaps: ["ruins"] },
            { itemId: "mat_pigment_chroma", chance: 0.2, conditions: { requiresRestoredBiome: true } },
          ],
        };
        const minePityTargets: Record<BiomeId, (Rarity | string)[]> = {
          town: [],
          meadow: ["mat_warden_crest", "mat_ancient_sap"],
          quartz: ["mat_elder_core", "mat_crystal_heart", "mat_pigment_cyan"],
          amber: ["mat_amber_fang", "mat_blood_shard", "mat_eclipse_coal"],
          ruins: ["mat_origin_star", "mat_meteor_shard", "mat_blood_shard"],
        };
        mineTables[rdef.id] = makeMineTable(
          mapId,
          rdef.id,
          `${mapDef.name} (${rdef.kind})`,
          rdef.dropItemId,
          rdef.dropQty,
          extraMineRolls[mapId as BiomeId],
          minePityTargets[mapId as BiomeId]
        );
      }
    } else {
      const expansionMineSpecs: Record<
        string,
        {
          label: string;
          primaryItemId: string;
          primaryQty: [number, number];
          rolls: DropTableEntry[];
          pityTargets: (Rarity | string)[];
        }
      > = {
        marsh_sap_pool: {
          label: "Hồ Nhựa Cổ Đầm Lầy",
          primaryItemId: "mat_ancient_sap",
          primaryQty: [2, 4],
          rolls: [
            { itemId: "mat_marsh_lotus", chance: 0.22, exclusiveToMaps: ["marsh"] },
            { itemId: "mat_pigment_green", chance: 0.24 },
            { itemId: "cs_mirage_vial", chance: 0.14 },
            { itemId: "mat_prism_shard", chance: 0.28, conditions: { requiresRestoredBiome: true } },
          ],
          pityTargets: ["mat_marsh_lotus", "cs_mirage_vial"],
        },
        marsh_peat_vein: {
          label: "Mạch Than Bùn Đầm Sương",
          primaryItemId: "mat_marsh_peat",
          primaryQty: [2, 4],
          rolls: [
            { itemId: "mat_iron_ore", chance: 0.55, minQty: 2, maxQty: 3 },
            { itemId: "mat_prism_shard", chance: 0.3 },
            { itemId: "mat_marsh_lotus", chance: 0.15, exclusiveToMaps: ["marsh"] },
          ],
          pityTargets: ["mat_marsh_lotus"],
        },
        beach_coral_node: {
          label: "Rạn San Hô Phát Sáng",
          primaryItemId: "mat_coral_pearl",
          primaryQty: [1, 3],
          rolls: [
            { itemId: "mat_quartz_shard", chance: 0.42, minQty: 1, maxQty: 2 },
            { itemId: "mat_pigment_wind", chance: 0.2 },
            { itemId: "mat_prism_shard", chance: 0.26 },
          ],
          pityTargets: ["mat_pigment_wind", "mat_prism_shard"],
        },
        beach_salt_crystal: {
          label: "Tinh Thể Muối Triều",
          primaryItemId: "mat_tide_salt",
          primaryQty: [2, 4],
          rolls: [
            { itemId: "mat_iron_ore", chance: 0.5, minQty: 1, maxQty: 3 },
            { itemId: "mat_coral_pearl", chance: 0.24, exclusiveToMaps: ["beach"] },
            { itemId: "pot_stamina", chance: 0.2 },
          ],
          pityTargets: ["mat_coral_pearl"],
        },
        ice_blue_crystal: {
          label: "Mỏ Tinh Thể Băng Lam",
          primaryItemId: "mat_frost_crystal",
          primaryQty: [2, 3],
          rolls: [
            { itemId: "mat_quartz_shard", chance: 0.65, minQty: 2, maxQty: 4 },
            { itemId: "mat_pigment_cyan", chance: 0.3 },
            { itemId: "mat_permafrost_core", chance: 0.14, exclusiveToMaps: ["ice_cave"] },
          ],
          pityTargets: ["mat_permafrost_core"],
        },
        ice_frost_vein: {
          label: "Mạch Băng Vĩnh Cửu",
          primaryItemId: "mat_frost_crystal",
          primaryQty: [2, 4],
          rolls: [
            { itemId: "mat_permafrost_core", chance: 0.25, exclusiveToMaps: ["ice_cave"] },
            { itemId: "mat_void_prism", chance: 0.32 },
            { itemId: "mat_prism_shard", chance: 0.48, minQty: 1, maxQty: 3 },
            { itemId: "pot_aegis_flask", chance: 0.16 },
          ],
          pityTargets: ["mat_permafrost_core", "mat_void_prism"],
        },
        volcano_magma_vein: {
          label: "Mạch Dung Nham Sôi",
          primaryItemId: "mat_magma_core",
          primaryQty: [2, 3],
          rolls: [
            { itemId: "mat_eclipse_coal", chance: 0.65, minQty: 1, maxQty: 3 },
            { itemId: "mat_pigment_red", chance: 0.28 },
            { itemId: "mat_obsidian_shard", chance: 0.18, exclusiveToMaps: ["volcano"] },
          ],
          pityTargets: ["mat_obsidian_shard"],
        },
        volcano_obsidian: {
          label: "Mỏ Hắc Diệu Thạch",
          primaryItemId: "mat_obsidian_shard",
          primaryQty: [1, 3],
          rolls: [
            { itemId: "mat_amber_gem", chance: 0.65, minQty: 2, maxQty: 3 },
            { itemId: "mat_blood_shard", chance: 0.3 },
            { itemId: "mat_magma_core", chance: 0.45, exclusiveToMaps: ["volcano"] },
          ],
          pityTargets: ["mat_blood_shard", "mat_amber_gem"],
        },
        sanctum_prism_vein: {
          label: "Mạch Lăng Kính Thánh Điện",
          primaryItemId: "mat_prism_shard",
          primaryQty: [3, 5],
          rolls: [
            { itemId: "mat_void_prism", chance: 0.4, minQty: 1, maxQty: 2 },
            { itemId: "mat_quartz_shard", chance: 0.65, minQty: 2, maxQty: 4 },
            { itemId: "mat_pigment_chroma", chance: 0.22 },
          ],
          pityTargets: ["mat_void_prism", "mat_pigment_chroma"],
        },
        sanctum_void_crystal: {
          label: "Tinh Thể Hư Không Thử Thách",
          primaryItemId: "mat_void_prism",
          primaryQty: [2, 4],
          rolls: [
            { itemId: "mat_blood_shard", chance: 0.35, minQty: 1, maxQty: 2 },
            { itemId: "mat_amber_gem", chance: 0.55, minQty: 2, maxQty: 3 },
            { itemId: "pot_overdrive_vial", chance: 0.18 },
          ],
          pityTargets: ["mat_blood_shard", "pot_overdrive_vial"],
        },
      };

      for (const mineId of mapDef.mineIds) {
        const spec = expansionMineSpecs[mineId];
        if (!spec) continue;
        mineTables[mineId] = makeMineTable(
          mapId,
          mineId,
          spec.label,
          spec.primaryItemId,
          spec.primaryQty,
          spec.rolls,
          spec.pityTargets
        );
      }
    }

    matrix[mapId] = {
      mapId,
      safeZone: false,
      exclusiveItemIds: [...MAP_EXCLUSIVE_ITEM_IDS[mapId]],
      qualityWeights: { ...MAP_QUALITY_WEIGHTS[mapId] },
      sources: {
        enemy: { safeZone: false, tables: enemyTables },
        boss: { safeZone: false, tables: bossTables },
        chest: { safeZone: false, tables: chestTables },
        mine: { safeZone: false, tables: mineTables },
      },
    };
  }

  return matrix;
}

export const MAP_SOURCE_LOOT_MATRIX: Readonly<Record<MapId, MapSourceLootMatrixEntry>> =
  buildMapSourceLootMatrix();

export function getMapSourceLootTable(
  mapId: MapId,
  sourceKind: LootSourceKind,
  sourceId: string
): SourceLootTable | null {
  const mapEntry = MAP_SOURCE_LOOT_MATRIX[mapId];
  if (!mapEntry || mapEntry.safeZone) return null;
  const direct = mapEntry.sources[sourceKind]?.tables[sourceId];
  if (direct) return direct;
  if (sourceKind === "enemy" && ENEMIES[sourceId]?.isBoss) {
    return mapEntry.sources.boss.tables[sourceId] ?? null;
  }
  return null;
}

export function findLootMatrixGaps(): LootMatrixGap[] {
  const gaps: LootMatrixGap[] = [];
  const sourceKinds: readonly LootSourceKind[] = ["enemy", "boss", "chest", "mine"];

  for (const mapDef of Object.values(MAP_CATALOG)) {
    const entry = MAP_SOURCE_LOOT_MATRIX[mapDef.id];
    if (!entry) {
      gaps.push({
        mapId: mapDef.id,
        sourceKind: "matrix",
        sourceId: mapDef.id,
        reason: "Missing map entry in MAP_SOURCE_LOOT_MATRIX",
      });
      continue;
    }

    if (mapDef.safeZone) {
      if (!entry.safeZone) {
        gaps.push({
          mapId: mapDef.id,
          sourceKind: "matrix",
          sourceId: mapDef.id,
          reason: "Safe-zone map must have safeZone=true",
        });
      }
      for (const kind of sourceKinds) {
        const cell = entry.sources[kind];
        if (!cell?.safeZone || Object.keys(cell.tables).length > 0) {
          gaps.push({
            mapId: mapDef.id,
            sourceKind: kind,
            sourceId: "*",
            reason: "Safe-zone map must not contain combat/boss/chest/mine loot tables",
          });
        }
      }
      continue;
    }

    const expectedByKind: Record<LootSourceKind, readonly string[]> = {
      enemy: mapDef.enemyIds.filter((id) => !ENEMIES[id]?.isBoss),
      boss: mapDef.bossIds,
      chest: mapDef.chestIds,
      mine: mapDef.mineIds,
    };

    const producedItemIds = new Set<string>();
    for (const kind of sourceKinds) {
      const cell = entry.sources[kind];
      if (!cell || cell.safeZone) {
        gaps.push({
          mapId: mapDef.id,
          sourceKind: kind,
          sourceId: "*",
          reason: `Combat map missing active ${kind} source cell`,
        });
        continue;
      }
      if (Object.keys(cell.tables).length === 0) {
        gaps.push({
          mapId: mapDef.id,
          sourceKind: kind,
          sourceId: "*",
          reason: `Combat map has zero ${kind} loot tables`,
        });
      }
      for (const expectedId of expectedByKind[kind]) {
        if (!cell.tables[expectedId]) {
          gaps.push({
            mapId: mapDef.id,
            sourceKind: kind,
            sourceId: expectedId,
            reason: `Missing ${kind} loot table for '${expectedId}'`,
          });
        }
      }
      for (const table of Object.values(cell.tables)) {
        const qualityTotal = Object.values(table.qualityWeights).reduce(
          (sum, v) => sum + (typeof v === "number" && v > 0 ? v : 0),
          0
        );
        if (qualityTotal <= 0) {
          gaps.push({
            mapId: mapDef.id,
            sourceKind: kind,
            sourceId: table.sourceId,
            reason: "qualityWeights total must be > 0",
          });
        }
        if (table.pity) {
          if (table.pity.hardPity < table.pity.softPityStart || table.pity.softPityStart < 1) {
            gaps.push({
              mapId: mapDef.id,
              sourceKind: kind,
              sourceId: table.sourceId,
              reason: `Invalid pity bounds for pool '${table.pity.poolId}'`,
            });
          }
        }
        for (const dropEntry of [...(table.guaranteed ?? []), ...table.rolls]) {
          if (!ITEMS[dropEntry.itemId]) {
            gaps.push({
              mapId: mapDef.id,
              sourceKind: kind,
              sourceId: table.sourceId,
              reason: `Unknown itemId '${dropEntry.itemId}'`,
            });
          }
          const allowed = getAllowedMapsForItem(dropEntry);
          if (allowed && !allowed.includes(mapDef.id)) {
            gaps.push({
              mapId: mapDef.id,
              sourceKind: kind,
              sourceId: table.sourceId,
              reason: `Map-exclusive item '${dropEntry.itemId}' leaked into '${mapDef.id}'`,
            });
          }
          producedItemIds.add(dropEntry.itemId);
        }
      }
    }

    for (const exclusiveId of entry.exclusiveItemIds) {
      if (!ITEMS[exclusiveId]) {
        gaps.push({
          mapId: mapDef.id,
          sourceKind: "matrix",
          sourceId: exclusiveId,
          reason: `Exclusive itemId '${exclusiveId}' does not exist in ITEMS`,
        });
      } else if (!producedItemIds.has(exclusiveId)) {
        gaps.push({
          mapId: mapDef.id,
          sourceKind: "matrix",
          sourceId: exclusiveId,
          reason: `Exclusive itemId '${exclusiveId}' never appears in ${mapDef.id} drop tables`,
        });
      }
    }
  }

  return gaps;
}

function passesConditions(conditions: LootConditions | undefined, input: LootRollInput): boolean {
  if (!conditions) return true;
  if (conditions.minPlayerLevel !== undefined && input.playerLevel < conditions.minPlayerLevel) {
    return false;
  }
  if (conditions.firstClearOnly && input.alreadyCleared) {
    return false;
  }
  if (conditions.requiresRestoredBiome && !input.restoredBiome) {
    return false;
  }
  if (conditions.allowedClasses?.length && input.classId && !conditions.allowedClasses.includes(input.classId)) {
    return false;
  }
  return true;
}

function isEntryAllowedInInput(entry: DropTableEntry, input: LootRollInput): boolean {
  if (!ITEMS[entry.itemId]) return false;
  const allowed = getAllowedMapsForItem(entry);
  if (allowed && !allowed.includes(input.mapId)) return false;
  return passesConditions(entry.conditions, input);
}

export function isPityTargetItem(itemId: string, pity: PityRule): boolean {
  if (pity.targetRarityOrItemIds.includes(itemId)) return true;
  const def = ITEMS[itemId];
  if (!def) return false;
  return pity.targetRarityOrItemIds.some((token) => RARITY_SET.has(token) && token === def.rarity);
}

export function computeEffectiveEntryChance(
  entry: DropTableEntry,
  input: Pick<LootRollInput, "luck" | "classId" | "pityCounters">,
  table?: Pick<SourceLootTable, "conditions" | "pity">
): number {
  if (entry.chance >= 1) return 1;
  if (entry.chance <= 0) return 0;

  let base = entry.chance;
  const classBonus = entry.conditions?.preferredClassBonus ?? table?.conditions?.preferredClassBonus ?? 0;
  if (classBonus > 0 && input.classId) {
    const def = ITEMS[entry.itemId];
    if (def?.category === "equipment" && canClassEquip(def, input.classId)) {
      base = Math.min(0.99, base * (1 + classBonus));
    }
  }

  let effective = scaleDropChanceWithLuck(base, input.luck ?? 0, entry.luckScale ?? 1);
  if (table?.pity && isPityTargetItem(entry.itemId, table.pity)) {
    const prev = Math.max(0, Math.floor(input.pityCounters?.[table.pity.poolId] ?? 0));
    const attempt = prev + 1;
    if (attempt >= table.pity.hardPity) {
      return 1;
    }
    if (attempt >= table.pity.softPityStart) {
      const steps = attempt - table.pity.softPityStart + 1;
      effective = Math.min(0.995, effective + steps * table.pity.softPityStep);
    }
  }
  return effective;
}

function sanitizePityCounters(raw?: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, val] of Object.entries(raw)) {
    if (typeof key === "string" && key.length <= 96 && typeof val === "number" && Number.isFinite(val) && val >= 0) {
      out[key] = Math.floor(val);
    }
  }
  return out;
}

function rollQty(entry: DropTableEntry, rng: LootRng): number {
  const minQ = Math.max(1, entry.minQty ?? 1);
  const maxQ = Math.max(minQ, entry.maxQty ?? minQ);
  return minQ + Math.floor(rng() * (maxQ - minQ + 1));
}

export function rollMapSourceLoot(
  input: LootRollInput,
  rng: LootRng = Math.random
): LootRollOutcome {
  const luckApplied = clampLuckRating(input.luck);
  const pityCounters = sanitizePityCounters(input.pityCounters);
  const mapEntry = MAP_SOURCE_LOOT_MATRIX[input.mapId];
  const mapDef = MAP_CATALOG[input.mapId];

  const blockedOutcome = (reason: string): LootRollOutcome => ({
    mapId: input.mapId,
    sourceKind: input.sourceKind,
    sourceId: input.sourceId,
    drops: [],
    goldBonus: 0,
    pityCounters,
    pityHitPoolId: null,
    softPityActive: false,
    hardPityTriggered: false,
    luckApplied,
    blockedReason: reason,
  });

  if (!mapEntry || !mapDef) return blockedOutcome("unknown_map");
  if (mapEntry.safeZone || mapDef.safeZone) return blockedOutcome("safe_zone");
  if (!Number.isFinite(input.playerLevel) || input.playerLevel < mapDef.minLevel) {
    return blockedOutcome("player_level_too_low");
  }

  const table = getMapSourceLootTable(input.mapId, input.sourceKind, input.sourceId);
  if (!table) return blockedOutcome("unknown_source");
  if (table.exclusiveToMaps && !table.exclusiveToMaps.includes(input.mapId)) {
    return blockedOutcome("map_exclusive");
  }
  if (!passesConditions(table.conditions, input)) {
    return blockedOutcome("condition_not_met");
  }

  const drops: RolledDrop[] = [];
  const chaseDrops: RolledDrop[] = [];

  const clampEnhance = (lvl: number): number => {
    if (!table.enhanceRange) return lvl;
    const [eMin, eMax] = table.enhanceRange;
    return Math.max(eMin, Math.min(eMax, lvl));
  };

  for (const entry of table.guaranteed ?? []) {
    if (!isEntryAllowedInInput(entry, input)) continue;
    const def = ITEMS[entry.itemId];
    drops.push({
      itemId: entry.itemId,
      qty: rollQty(entry, rng),
      enhanceLevel: def?.category === "equipment" ? clampEnhance(entry.enhanceLevel ?? 0) : entry.enhanceLevel ?? 0,
      rarity: def?.rarity,
    });
  }

  const pityRule = table.pity;
  const prevPity = pityRule ? (pityCounters[pityRule.poolId] ?? 0) : 0;
  const attemptCount = prevPity + 1;
  const softPityActive = Boolean(
    pityRule && attemptCount >= pityRule.softPityStart && attemptCount < pityRule.hardPity
  );
  const hardPityDue = Boolean(pityRule && attemptCount >= pityRule.hardPity);
  const softPityBonus =
    pityRule && softPityActive
      ? (attemptCount - pityRule.softPityStart + 1) * pityRule.softPityStep
      : 0;

  const eligibleRolls = table.rolls.filter((entry) => isEntryAllowedInInput(entry, input));
  for (const entry of eligibleRolls) {
    let base = entry.chance;
    const classBonus = entry.conditions?.preferredClassBonus ?? table.conditions?.preferredClassBonus ?? 0;
    if (classBonus > 0 && input.classId) {
      const def = ITEMS[entry.itemId];
      if (def?.category === "equipment" && canClassEquip(def, input.classId)) {
        base = Math.min(0.99, base * (1 + classBonus));
      }
    }
    let effective = scaleDropChanceWithLuck(base, luckApplied, entry.luckScale ?? 1);
    if (pityRule && softPityActive && isPityTargetItem(entry.itemId, pityRule) && effective < 1) {
      effective = Math.min(0.995, effective + softPityBonus);
    }
    if (rng() < effective) {
      const def = ITEMS[entry.itemId];
      const drop: RolledDrop = {
        itemId: entry.itemId,
        qty: rollQty(entry, rng),
        enhanceLevel: def?.category === "equipment" ? clampEnhance(entry.enhanceLevel ?? 0) : entry.enhanceLevel ?? 0,
        rarity: def?.rarity,
      };
      drops.push(drop);
      chaseDrops.push(drop);
    }
  }

  if (table.bonusEquipmentRolls && table.bonusEquipmentRolls > 0) {
    const effectiveWeights = computeEffectiveQualityWeights(table.qualityWeights, luckApplied);
    for (let i = 0; i < table.bonusEquipmentRolls; i++) {
      const rarity = selectRarityFromWeights(effectiveWeights, rng);
      const eqId = pickEquipmentForMapSource(
        input.mapId,
        rarity,
        input.classId,
        table.conditions?.preferredClassBonus ?? 0,
        rng,
        table.maxEquipmentTier
      );
      const def = ITEMS[eqId];
      if (def) {
        const rawEnh = table.equipmentEnhanceLevel ?? (def.rarity === "legendary" ? 2 : def.rarity === "epic" ? 1 : 0);
        const eqDrop: RolledDrop = {
          itemId: eqId,
          qty: 1,
          enhanceLevel: clampEnhance(rawEnh),
          rarity: def.rarity,
        };
        drops.push(eqDrop);
        chaseDrops.push(eqDrop);
      }
    }
  }

  let pityHitPoolId: string | null = null;
  let hardPityTriggered = false;
  if (pityRule) {
    const hitNaturalChase = chaseDrops.some((d) => isPityTargetItem(d.itemId, pityRule));
    if (hitNaturalChase) {
      pityCounters[pityRule.poolId] = 0;
      pityHitPoolId = pityRule.poolId;
    } else if (hardPityDue) {
      const pityCandidates = eligibleRolls.filter((entry) => isPityTargetItem(entry.itemId, pityRule));
      if (pityCandidates.length > 0) {
        const totalWeight = pityCandidates.reduce((sum, entry) => sum + Math.max(0.01, entry.chance), 0);
        let cursor = rng() * totalWeight;
        let chosen = pityCandidates[pityCandidates.length - 1];
        for (const candidate of pityCandidates) {
          cursor -= Math.max(0.01, candidate.chance);
          if (cursor <= 0) {
            chosen = candidate;
            break;
          }
        }
        const def = ITEMS[chosen.itemId];
        drops.push({
          itemId: chosen.itemId,
          qty: rollQty(chosen, rng),
          enhanceLevel: def?.category === "equipment" ? clampEnhance(chosen.enhanceLevel ?? 0) : chosen.enhanceLevel ?? 0,
          rarity: def?.rarity,
          pityTriggered: true,
        });
      } else {
        // Fallback: award a pity equipment drop at the highest targeted rarity
        const fallbackRarity =
          pityRule.targetRarityOrItemIds.find((tok): tok is Rarity => RARITY_SET.has(tok)) ?? "epic";
        const eqId = pickEquipmentForMapSource(
          input.mapId,
          fallbackRarity,
          input.classId,
          table.conditions?.preferredClassBonus ?? 0,
          rng,
          table.maxEquipmentTier
        );
        drops.push({
          itemId: eqId,
          qty: 1,
          enhanceLevel: clampEnhance(table.equipmentEnhanceLevel ?? 1),
          rarity: ITEMS[eqId]?.rarity ?? fallbackRarity,
          pityTriggered: true,
        });
      }
      pityCounters[pityRule.poolId] = 0;
      pityHitPoolId = pityRule.poolId;
      hardPityTriggered = true;
    } else {
      pityCounters[pityRule.poolId] = attemptCount;
    }
  }

  let goldBonus = 0;
  if (table.goldRange) {
    const [gMin, gMax] = table.goldRange;
    const baseGold = gMin + Math.floor(rng() * (gMax - gMin + 1));
    goldBonus = Math.round(baseGold * (1 + luckApplied * 0.25));
  }

  return {
    mapId: input.mapId,
    sourceKind: input.sourceKind,
    sourceId: input.sourceId,
    drops,
    goldBonus,
    pityCounters,
    pityHitPoolId,
    softPityActive,
    hardPityTriggered,
    luckApplied,
    blockedReason: null,
  };
}
