import { EXPANSION_MAPS, MAP_REGISTRY } from "./maps";
import type { MapId } from "./types";

export interface DropTableEntry {
  itemId: string;
  chance: number; // 0..1
  minQty?: number;
  maxQty?: number;
  enhanceLevel?: number;
}

export interface EnemyDropTable {
  guaranteed?: DropTableEntry[];
  rolls: DropTableEntry[];
}

/**
 * Bảng tỷ lệ rơi đồ (Drop Table) cho quái thường, tinh anh các quần xã
 * và 3 Boss (Blight Root, Gilded Null, World Boss The Eraser).
 */
export const ENEMY_DROP_TABLES: Record<string, EnemyDropTable> = {
  // === ĐỒNG CỎ XÁM (LV 1-5) ===
  null_slime: {
    rolls: [
      { itemId: "mat_glitch_core", chance: 0.72, minQty: 1, maxQty: 2 },
      { itemId: "pot_hp_small", chance: 0.25 },
      { itemId: "pot_stamina_minor", chance: 0.14 },
      { itemId: "hlm_meadow_crest", chance: 0.08 },
      { itemId: "bts_meadow_strider", chance: 0.08 },
      { itemId: "wpn_meadow_edge", chance: 0.06 },
      { itemId: "wpn_leaf_daggers", chance: 0.05 },
      { itemId: "key_season_spring", chance: 0.045 },
    ],
  },
  ash_hopper: {
    rolls: [
      { itemId: "mat_glitch_core", chance: 0.74, minQty: 1, maxQty: 2 },
      { itemId: "mat_iron_ore", chance: 0.42, minQty: 1, maxQty: 2 },
      { itemId: "pot_hp", chance: 0.16 },
      { itemId: "pot_might_brew", chance: 0.12 },
      { itemId: "bts_meadow_strider", chance: 0.11 },
      { itemId: "arm_meadow_mail", chance: 0.1 },
      { itemId: "rng_breeze", chance: 0.09 },
      { itemId: "mat_pigment_green", chance: 0.16 },
      { itemId: "wpn_meadow_wand", chance: 0.06 },
      { itemId: "wpn_volt_blaster", chance: 0.06 },
      { itemId: "key_season_spring", chance: 0.055 },
      { itemId: "exo_wpn_venom_claws", chance: 0.025 },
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
      { itemId: "hlm_meadow_crest", chance: 0.1 },
      { itemId: "mat_ancient_sap", chance: 0.32 },
      { itemId: "hm_moss_hood", chance: 0.07 },
      { itemId: "cs_mirage_vial", chance: 0.09 },
      { itemId: "key_season_spring", chance: 0.06 },
      { itemId: "exo_wpn_venom_claws", chance: 0.03 },
    ],
  },
  root_golem: {
    rolls: [
      { itemId: "mat_iron_ore", chance: 0.9, minQty: 2, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 0.6, minQty: 1, maxQty: 2 },
      { itemId: "mat_pigment_green", chance: 0.35 },
      { itemId: "mat_ancient_sap", chance: 0.65, minQty: 1, maxQty: 2 },
      { itemId: "arm_meadow_mail", chance: 0.24 },
      { itemId: "wpn_meadow_edge", chance: 0.2 },
      { itemId: "wpn_meadow_wand", chance: 0.18 },
      { itemId: "wp_vanguard_chipped", chance: 0.18 },
      { itemId: "ar_briar_cloak", chance: 0.12 },
      { itemId: "wp_briar_dagger", chance: 0.1 },
      { itemId: "acc_wind_feather", chance: 0.14 },
      { itemId: "key_season_spring", chance: 0.18 },
      { itemId: "exo_wpn_venom_claws", chance: 0.09 },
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
      { itemId: "rng_quartz_eye", chance: 0.08 },
      { itemId: "wpn_chroma_scepter", chance: 0.05 },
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
      { itemId: "bts_quartz_greaves", chance: 0.12 },
      { itemId: "wpn_glitch_fangs", chance: 0.08 },
      { itemId: "wpn_quartz_reaver", chance: 0.09 },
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
      { itemId: "wpn_prism_halberd", chance: 0.09 },
      { itemId: "wpn_pulse_carbine", chance: 0.09 },
      { itemId: "acc_amulet_wind", chance: 0.08 },
      { itemId: "key_season_winter", chance: 0.06 },
      { itemId: "exo_wpn_thunder_halberd", chance: 0.025 },
      { itemId: "exo_helm_frost_gaze", chance: 0.025 },
    ],
  },
  quartz_knight: {
    rolls: [
      { itemId: "mat_quartz_shard", chance: 0.95, minQty: 2, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 0.7, minQty: 1, maxQty: 3 },
      { itemId: "mat_pigment_cyan", chance: 0.38 },
      { itemId: "arm_quartz_plate", chance: 0.24 },
      { itemId: "hlm_quartz_visor", chance: 0.22 },
      { itemId: "wpn_prism_halberd", chance: 0.18 },
      { itemId: "wpn_quartz_reaver", chance: 0.18 },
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
      { itemId: "bts_amber_treads", chance: 0.12 },
      { itemId: "hlm_amber_crown", chance: 0.1 },
      { itemId: "wpn_thermal_repeater", chance: 0.06 },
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
      { itemId: "wpn_amber_fury", chance: 0.09 },
      { itemId: "wpn_amber_staff", chance: 0.07 },
      { itemId: "wpn_magma_fangs", chance: 0.07 },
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
      { itemId: "bts_amber_treads", chance: 0.22, enhanceLevel: 1 },
      { itemId: "wpn_quake_maul", chance: 0.22, enhanceLevel: 1 },
      { itemId: "wpn_amber_fury", chance: 0.2, enhanceLevel: 1 },
      { itemId: "wpn_amber_staff", chance: 0.14, enhanceLevel: 1 },
      { itemId: "wpn_magma_fangs", chance: 0.14, enhanceLevel: 1 },
      { itemId: "wpn_thermal_repeater", chance: 0.14, enhanceLevel: 1 },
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
      { itemId: "bts_void_walkers", chance: 0.06 },
      { itemId: "wpn_singularity_cannon", chance: 0.04 },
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
      { itemId: "wpn_astral_scepter", chance: 0.04 },
      { itemId: "wpn_quantum_blades", chance: 0.04 },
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
      { itemId: "bts_void_walkers", chance: 0.1, enhanceLevel: 1 },
      { itemId: "wpn_astral_scepter", chance: 0.08, enhanceLevel: 1 },
      { itemId: "wpn_quantum_blades", chance: 0.08, enhanceLevel: 1 },
      { itemId: "wpn_singularity_cannon", chance: 0.08, enhanceLevel: 1 },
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
      { itemId: "bts_void_walkers", chance: 0.22, enhanceLevel: 2 },
      { itemId: "acc_chroma_heart", chance: 0.18, enhanceLevel: 2 },
      { itemId: "rng_spectrum", chance: 0.18, enhanceLevel: 2 },
      { itemId: "wpn_void_scythe", chance: 0.18, enhanceLevel: 2 },
      { itemId: "wpn_astral_scepter", chance: 0.14, enhanceLevel: 2 },
      { itemId: "wpn_quantum_blades", chance: 0.14, enhanceLevel: 2 },
      { itemId: "wpn_singularity_cannon", chance: 0.14, enhanceLevel: 2 },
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
      { itemId: "rng_breeze", chance: 0.1 },
      { itemId: "chp_overclock", chance: 0.07 },
      { itemId: "bts_meadow_strider", chance: 0.09 },
      { itemId: "key_season_spring", chance: 0.06 },
      { itemId: "exo_wpn_venom_claws", chance: 0.03 },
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
      { itemId: "chp_prism_core", chance: 0.1 },
      { itemId: "rng_quartz_eye", chance: 0.09 },
      { itemId: "arm_quartz_plate", chance: 0.1 },
      { itemId: "key_season_winter", chance: 0.06 },
      { itemId: "exo_wpn_tesla_coilgun", chance: 0.03 },
      { itemId: "exo_helm_storm_crown", chance: 0.025 },
      { itemId: "b1_wpn_refract_lance", chance: 0.08 },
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
      { itemId: "rng_amber_heart", chance: 0.1 },
      { itemId: "key_season_summer", chance: 0.065 },
      { itemId: "exo_armor_magma_core", chance: 0.03 },
      { itemId: "exo_boots_quake_stompers", chance: 0.03 },
      { itemId: "b1_wpn_tempest_astrolabe", chance: 0.09 },
      { itemId: "b1_arm_crimson_ward", chance: 0.035 },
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
      { itemId: "hlm_prism_halo", chance: 0.2, enhanceLevel: 2 },
      { itemId: "arm_prism_mantle", chance: 0.2, enhanceLevel: 2 },
      { itemId: "bts_void_walkers", chance: 0.2, enhanceLevel: 2 },
      { itemId: "rng_spectrum", chance: 0.18, enhanceLevel: 2 },
      { itemId: "acc_chroma_heart", chance: 0.16, enhanceLevel: 2 },
      { itemId: "chp_eraser_zero", chance: 0.14, enhanceLevel: 2 },
      { itemId: "key_season_eclipse", chance: 0.2 },
      { itemId: "exo_wpn_blackhole_orb", chance: 0.09 },
      { itemId: "exo_acc_twin_prism", chance: 0.09 },
      { itemId: "exo_boots_blink_treads", chance: 0.09 },
      { itemId: "b1_wpn_chrono_disruptor", chance: 0.14, enhanceLevel: 2 },
      { itemId: "b1_wpn_tempest_astrolabe", chance: 0.12, enhanceLevel: 2 },
      { itemId: "b1_arm_crimson_ward", chance: 0.08 },
    ],
  },

  // === REGIONAL BOSSES & WORLD BOSS THE ERASER ===
  boss_xing_warden: {
    guaranteed: [
      { itemId: "mat_warden_crest", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_prism_shard", chance: 1, minQty: 2, maxQty: 4 },
      { itemId: "mat_pigment_wind", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_ancient_sap", chance: 1, minQty: 2, maxQty: 3 },
      { itemId: "wpn_warden_cleaver", chance: 1, enhanceLevel: 1 },
    ],
    rolls: [
      { itemId: "key_season_spring", chance: 0.72, minQty: 1, maxQty: 2 },
      { itemId: "exo_wpn_venom_claws", chance: 0.22, enhanceLevel: 1 },
      { itemId: "acc_wind_feather", chance: 0.55, enhanceLevel: 1 },
      { itemId: "acc_amulet_wind", chance: 0.6, enhanceLevel: 1 },
      { itemId: "arm_meadow_mail", chance: 0.55, enhanceLevel: 1 },
      { itemId: "hlm_meadow_crest", chance: 0.55, enhanceLevel: 1 },
      { itemId: "hm_moss_hood", chance: 0.45 },
      { itemId: "ar_briar_cloak", chance: 0.35 },
      { itemId: "wp_briar_dagger", chance: 0.3 },
    ],
  },
  boss_blight_root: {
    guaranteed: [
      { itemId: "mat_crystal_heart", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "mat_elder_core", chance: 1, minQty: 1, maxQty: 1 },
      { itemId: "mat_quartz_shard", chance: 1, minQty: 3, maxQty: 4 },
      { itemId: "mat_prism_shard", chance: 1, minQty: 3, maxQty: 5 },
      { itemId: "mat_pigment_cyan", chance: 1, minQty: 1, maxQty: 2 },
      { itemId: "chp_root_pulse", chance: 1, enhanceLevel: 2 },
      { itemId: "pot_hp_greater", chance: 1, minQty: 2, maxQty: 3 },
    ],
    rolls: [
      { itemId: "key_season_winter", chance: 0.75, minQty: 1, maxQty: 2 },
      { itemId: "mat_meteor_shard", chance: 0.55, minQty: 1, maxQty: 1 },
      { itemId: "wp_spark_staff", chance: 0.38 },
      { itemId: "cs_mirage_vial", chance: 0.45 },
      { itemId: "exo_wpn_thunder_halberd", chance: 0.2, enhanceLevel: 1 },
      { itemId: "exo_wpn_phantom_boomerang", chance: 0.18, enhanceLevel: 1 },
      { itemId: "exo_wpn_tesla_coilgun", chance: 0.18, enhanceLevel: 1 },
      { itemId: "exo_helm_storm_crown", chance: 0.2, enhanceLevel: 1 },
      { itemId: "exo_helm_frost_gaze", chance: 0.2, enhanceLevel: 1 },
      { itemId: "mat_pigment_green", chance: 0.7, minQty: 1, maxQty: 2 },
      { itemId: "acc_grimoire_arcane", chance: 0.55, enhanceLevel: 2 },
      { itemId: "hlm_quartz_visor", chance: 0.55, enhanceLevel: 2 },
      { itemId: "arm_quartz_plate", chance: 0.55, enhanceLevel: 2 },
      { itemId: "wpn_prism_halberd", chance: 0.35, enhanceLevel: 2 },
      { itemId: "wpn_chroma_scepter", chance: 0.35, enhanceLevel: 2 },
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
      { itemId: "bts_amber_treads", chance: 0.6, enhanceLevel: 2 },
      { itemId: "rng_amber_heart", chance: 0.5, enhanceLevel: 2 },
      { itemId: "wpn_amber_staff", chance: 0.4, enhanceLevel: 2 },
      { itemId: "wpn_magma_fangs", chance: 0.4, enhanceLevel: 2 },
      { itemId: "wpn_thermal_repeater", chance: 0.4, enhanceLevel: 2 },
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
      { itemId: "bts_void_walkers", chance: 0.7, enhanceLevel: 3 },
      { itemId: "rng_spectrum", chance: 0.65, enhanceLevel: 3 },
      { itemId: "chp_eraser_zero", chance: 0.6, enhanceLevel: 3 },
      { itemId: "wpn_astral_scepter", chance: 0.45, enhanceLevel: 3 },
      { itemId: "wpn_quantum_blades", chance: 0.45, enhanceLevel: 3 },
      { itemId: "wpn_singularity_cannon", chance: 0.45, enhanceLevel: 3 },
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
      { itemId: "arm_meadow_mail", chance: 0.5, enhanceLevel: 1 },
      { itemId: "hlm_meadow_crest", chance: 0.5, enhanceLevel: 1 },
      { itemId: "bts_meadow_strider", chance: 0.5, enhanceLevel: 1 },
      { itemId: "rng_breeze", chance: 0.45, enhanceLevel: 1 },
      { itemId: "wpn_meadow_edge", chance: 0.35, enhanceLevel: 1 },
      { itemId: "wpn_meadow_wand", chance: 0.35, enhanceLevel: 1 },
      { itemId: "wpn_leaf_daggers", chance: 0.35, enhanceLevel: 1 },
      { itemId: "wpn_volt_blaster", chance: 0.35, enhanceLevel: 1 },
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
      { itemId: "bts_quartz_greaves", chance: 0.45, enhanceLevel: 1 },
      { itemId: "wpn_quartz_reaver", chance: 0.3, enhanceLevel: 1 },
      { itemId: "wpn_chroma_scepter", chance: 0.3, enhanceLevel: 1 },
      { itemId: "wpn_glitch_fangs", chance: 0.3, enhanceLevel: 1 },
      { itemId: "wpn_pulse_carbine", chance: 0.3, enhanceLevel: 1 },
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
      { itemId: "hlm_amber_crown", chance: 0.52, enhanceLevel: 2 },
      { itemId: "arm_amber_aegis", chance: 0.52, enhanceLevel: 2 },
      { itemId: "bts_amber_treads", chance: 0.52, enhanceLevel: 2 },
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
      { itemId: "bts_void_walkers", chance: 0.45, enhanceLevel: 2 },
      { itemId: "acc_grimoire_arcane", chance: 0.45, enhanceLevel: 2 },
      { itemId: "wpn_void_scythe", chance: 0.4, enhanceLevel: 2 },
      { itemId: "wpn_astral_scepter", chance: 0.32, enhanceLevel: 2 },
      { itemId: "wpn_quantum_blades", chance: 0.32, enhanceLevel: 2 },
      { itemId: "wpn_singularity_cannon", chance: 0.32, enhanceLevel: 2 },
      { itemId: "cs_fate_die", chance: 0.4 },
    ],
  },
};

export const MAP_ENEMY_DROP_TABLES: Record<MapId, Record<string, EnemyDropTable>> = {
  town: {},
  meadow: {},
  quartz: {},
  amber: {},
  ruins: {},
  marsh: {},
  beach: {},
  ice_cave: {},
  volcano: {},
};

for (const map of Object.values(MAP_REGISTRY)) {
  for (const enemyId of [...map.enemyIds, ...map.bossIds]) {
    const table = ENEMY_DROP_TABLES[enemyId];
    if (table) MAP_ENEMY_DROP_TABLES[map.id][enemyId] = table;
  }
}

for (const map of Object.values(EXPANSION_MAPS)) {
  for (const enemyId of [...map.enemyIds, ...map.bossIds]) {
    const table = ENEMY_DROP_TABLES[enemyId];
    if (table) MAP_ENEMY_DROP_TABLES[map.id][enemyId] = table;
  }
}

export interface RolledDrop {
  itemId: string;
  qty: number;
  enhanceLevel: number;
}

/** Rolls drops only when the enemy is registered for the supplied map. */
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
