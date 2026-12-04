import { ELEMENT_META, REACTION_BY_KEY } from "./elements";
import type { QualityTier } from "./gfxSettings";
import { RARITY_INFO } from "./items";
import type { CanonicalElement, Rarity } from "./types";

/**
 * Pure data definitions for PixTel's VFX Budgets & Data-Driven Cue Registry.
 * IMPORTANT: Never import from `src/vfx/*` or `src/graphics/*` here to keep Vite chunks acyclic.
 */

export type VfxLayerKind =
  | "back-ground"
  | "y-sorted-back"
  | "y-sorted-front"
  | "front-additive";

export type VfxPriority = 0 | 1 | 2 | 3 | 4;

export const VFX_PRIORITY = {
  CRITICAL_TELEGRAPH: 0 as VfxPriority,
  LOCAL_CORE: 1 as VfxPriority,
  ENEMY_COMBAT: 2 as VfxPriority,
  COOP_ALLY: 3 as VfxPriority,
  DECORATIVE: 4 as VfxPriority,
} as const;

export interface VfxQualityBudget {
  readonly tier: QualityTier;
  readonly maxLiveFx: number;
  readonly maxPooledFx: number;
  readonly maxDots: number;
  readonly maxTexts: number;
  readonly maxTelegraphs: 24;
  readonly maxAfterimages: number;
  readonly coopAllyVfxScale: number;
  readonly coopAllyAlphaMult: number;
  readonly coopAllyCap: number;
  readonly enableLighterPass: boolean;
  readonly lighterMaxSlots: number;
  readonly weatherScale: number;
  readonly particleDensity: number;
  readonly uiAuraFps: number;
  readonly gachaConfettiCount: number;
}

export const VFX_QUALITY_BUDGETS: Record<QualityTier, VfxQualityBudget> = {
  high: {
    tier: "high",
    maxLiveFx: 26,
    maxPooledFx: 200,
    maxDots: 180,
    maxTexts: 64,
    maxTelegraphs: 24,
    maxAfterimages: 24,
    coopAllyVfxScale: 0.9,
    coopAllyAlphaMult: 0.85,
    coopAllyCap: 10,
    enableLighterPass: true,
    lighterMaxSlots: 26,
    weatherScale: 1,
    particleDensity: 1,
    uiAuraFps: 20,
    gachaConfettiCount: 130,
  },
  medium: {
    tier: "medium",
    maxLiveFx: 16,
    maxPooledFx: 120,
    maxDots: 90,
    maxTexts: 40,
    maxTelegraphs: 24,
    maxAfterimages: 12,
    coopAllyVfxScale: 0.8,
    coopAllyAlphaMult: 0.6,
    coopAllyCap: 5,
    enableLighterPass: true,
    lighterMaxSlots: 14,
    weatherScale: 0.5,
    particleDensity: 0.6,
    uiAuraFps: 15,
    gachaConfettiCount: 65,
  },
  low: {
    tier: "low",
    maxLiveFx: 8,
    maxPooledFx: 64,
    maxDots: 32,
    maxTexts: 24,
    maxTelegraphs: 24,
    maxAfterimages: 6,
    coopAllyVfxScale: 0.65,
    coopAllyAlphaMult: 0.4,
    coopAllyCap: 2,
    enableLighterPass: false,
    lighterMaxSlots: 0,
    weatherScale: 0.2,
    particleDensity: 0.3,
    uiAuraFps: 10,
    gachaConfettiCount: 25,
  },
  off: {
    tier: "off",
    maxLiveFx: 4,
    maxPooledFx: 32,
    maxDots: 0,
    maxTexts: 20,
    maxTelegraphs: 24,
    maxAfterimages: 0,
    coopAllyVfxScale: 0,
    coopAllyAlphaMult: 0,
    coopAllyCap: 0,
    enableLighterPass: false,
    lighterMaxSlots: 0,
    weatherScale: 0,
    particleDensity: 0,
    uiAuraFps: 0,
    gachaConfettiCount: 0,
  },
};

/** Computes effective runtime budget applying OS/user Reduced Motion and Reduced Flash overrides. */
export function getEffectiveVfxBudget(
  tier: QualityTier,
  reducedMotion = false,
  reducedFlash = false
): VfxQualityBudget {
  const base = VFX_QUALITY_BUDGETS[tier];
  if (!reducedMotion && !reducedFlash) return base;
  return {
    ...base,
    maxLiveFx: reducedMotion ? Math.min(base.maxLiveFx, 6) : base.maxLiveFx,
    maxPooledFx: reducedMotion ? Math.min(base.maxPooledFx, 48) : base.maxPooledFx,
    maxDots: reducedMotion ? Math.min(base.maxDots, 16) : base.maxDots,
    maxTexts: reducedMotion ? Math.min(base.maxTexts, 24) : base.maxTexts,
    maxAfterimages: reducedMotion ? Math.min(base.maxAfterimages, 4) : base.maxAfterimages,
    enableLighterPass: reducedFlash ? false : base.enableLighterPass,
    lighterMaxSlots: reducedFlash ? 0 : base.lighterMaxSlots,
    weatherScale: reducedMotion ? 0 : base.weatherScale,
    particleDensity: reducedMotion ? Math.min(base.particleDensity, 0.35) : base.particleDensity,
    uiAuraFps: reducedMotion ? 0 : base.uiAuraFps,
    gachaConfettiCount: reducedMotion ? Math.min(base.gachaConfettiCount, 12) : base.gachaConfettiCount,
  };
}

export type VfxSpawnSource = "local" | "ally" | "enemy" | "system";

export interface CoopThrottleDecision {
  allow: boolean;
  scaleMult: number;
  alphaMult: number;
  allowDots: boolean;
}

/** O(1) Co-op & crowd VFX throttle per `docs/VFX_STYLE.md §5.3`. */
export function shouldSpawnWithCoopThrottle(
  source: VfxSpawnSource,
  priority: number,
  quality: QualityTier,
  allyActiveCount: number,
  enemiesInView: number
): CoopThrottleDecision {
  const budget = VFX_QUALITY_BUDGETS[quality];
  if (priority === VFX_PRIORITY.CRITICAL_TELEGRAPH) {
    return { allow: true, scaleMult: 1, alphaMult: 1, allowDots: quality === "high" };
  }
  if (source === "ally") {
    if (quality === "off") {
      return { allow: false, scaleMult: 0, alphaMult: 0, allowDots: false };
    }
    if (allyActiveCount >= budget.coopAllyCap && priority >= VFX_PRIORITY.COOP_ALLY) {
      return { allow: false, scaleMult: 0, alphaMult: 0, allowDots: false };
    }
    return {
      allow: true,
      scaleMult: budget.coopAllyVfxScale,
      alphaMult: budget.coopAllyAlphaMult,
      allowDots: false,
    };
  }
  if (enemiesInView > 12 && priority >= VFX_PRIORITY.DECORATIVE) {
    return { allow: false, scaleMult: 1, alphaMult: 1, allowDots: false };
  }
  return { allow: true, scaleMult: 1, alphaMult: 1, allowDots: budget.maxDots > 0 };
}

export type TelegraphShape = "circle" | "cone" | "line" | "cross" | "safe_zone";
export type ShakeDecayKind = "linear_fast" | "linear_med" | "exp_12" | "exp_10" | "exp_7";

export interface VfxCueJuiceSpec {
  hitstopMs: number;
  coopTargetFreezeMs: number;
  shakePx: number;
  shakeDecay: ShakeDecayKind;
  shakeFreqHz?: number;
  hitFlashWhiteFrames: number;
  hitFlashTintFrames: number;
  hitFlashTintHex?: string;
}

export interface VfxCueSpec {
  id: string;
  category:
    | "combat"
    | "element"
    | "reaction"
    | "telegraph"
    | "loot"
    | "forge"
    | "progression"
    | "status";
  kind: "atlas" | "live" | "composite";
  atlasPreset?: string;
  liveModId?: string;
  layer: VfxLayerKind;
  priority: VfxPriority;
  palette?: readonly string[];
  scale?: number;
  durationMs: number;
  lightK: number;
  telegraphShape?: TelegraphShape;
  telegraphRadius?: number;
  telegraphTier?: 1 | 2 | 3 | 4;
  juice?: VfxCueJuiceSpec;
  coopRule: {
    scaleMult: number;
    alphaMult: number;
    hideInMinimal: boolean;
  };
  reducedMotion: {
    disableShake: boolean;
    capLightK: number;
    staticFallback?: string;
  };
  subCues?: readonly string[];
}

const DEFAULT_COOP_RULE = { scaleMult: 0.8, alphaMult: 0.6, hideInMinimal: true } as const;
const CORE_COOP_RULE = { scaleMult: 0.85, alphaMult: 0.72, hideInMinimal: false } as const;
const CRITICAL_COOP_RULE = { scaleMult: 1, alphaMult: 1, hideInMinimal: false } as const;

const ELEMENT_PALETTES: Record<CanonicalElement, readonly string[]> = {
  fire: ["#1f0b10", "#4a1118", "#8c1d1c", "#cc3a1a", "#f2701f", "#ffae35", "#fff8d6"],
  ice: ["#0c1430", "#162c5c", "#1f4f94", "#2f7fcc", "#58b4ec", "#9bdcff", "#ffffff"],
  nature: ["#0d1a0c", "#173a14", "#265e18", "#3f8a1e", "#6cb82a", "#a8e04a", "#e0ff8a"],
  volt: ["#24160a", "#5e3a0c", "#a8680f", "#e8a218", "#ffd23c", "#fff08a", "#ffffff"],
  prism: ["#3b114a", "#701560", "#c438b8", "#ff88f2", "#78f9ff", "#ffe066", "#ffffff"],
  void: ["#050308", "#1c0933", "#432468", "#6721b8", "#b266ff", "#e2b8ff", "#ffffff"],
  chroma: ["#3d0e36", "#8c1d5e", "#ff66c4", "#ffe066", "#5ef2ff", "#78ffae", "#ffffff"],
  wind: ["#0a3633", "#125c54", "#1aa38b", "#5ef2d6", "#a8fff0", "#e0fff9", "#ffffff"],
  quake: ["#1e0d04", "#3d1b06", "#7a350a", "#b85314", "#ff9933", "#ffe28a", "#ffffff"],
};

const TELEGRAPH_PALETTES = {
  tier1: ["#2a1204", "#5e2808", "#a84a0c", "#ffaa33", "#ffcc66", "#ffe8b0", "#ffffff"],
  tier2: ["#240808", "#5c1412", "#a8241c", "#ff5533", "#ff8866", "#ffd2c2", "#ffffff"],
  tier3: ["#24040a", "#660c1c", "#b8182e", "#ff3044", "#ff7766", "#ffd0b8", "#ffffff"],
  tier4: ["#1a0516", "#520a3a", "#a8185e", "#ff3044", "#ff88f2", "#ffd2f6", "#ffffff"],
  safe: ["#08201a", "#0f3f2c", "#17663e", "#24924e", "#44ee88", "#7ee88a", "#ffffff"],
} as const;

const CHEST_BURST_BY_RARITY: Record<Rarity, string> = {
  common: "collect-burst",
  uncommon: "collect-burst",
  rare: "collect-burst-rare",
  epic: "collect-burst-epic",
  cursed: "collect-burst-epic",
  legendary: "collect-burst-legendary",
};

const LOOT_AURA_BY_RARITY: Partial<Record<Rarity, string>> = {
  rare: "item-aura-rare",
  epic: "item-aura-epic",
  cursed: "item-aura-cursed",
  legendary: "item-aura-legendary",
};

function makeElementCue(el: CanonicalElement): VfxCueSpec {
  const meta = ELEMENT_META[el];
  return {
    id: `cue_elem_${el}`,
    category: "element",
    kind: "atlas",
    atlasPreset: meta.hitPreset,
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    palette: ELEMENT_PALETTES[el],
    scale: el === "prism" || el === "void" ? 1.05 : 0.95,
    durationMs: 420,
    lightK: 0.9,
    juice: {
      hitstopMs: 17,
      coopTargetFreezeMs: 0,
      shakePx: 1.4,
      shakeDecay: "linear_fast",
      shakeFreqHz: 34,
      hitFlashWhiteFrames: 1,
      hitFlashTintFrames: 3,
      hitFlashTintHex: meta.color,
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: meta.hitPreset },
  };
}

function makeReactionCue(
  id: string,
  reactionKey: string,
  atlasPreset: string,
  subCues: readonly string[] | undefined,
  shakePx: number,
  hitstopMs: number
): VfxCueSpec {
  const rx = REACTION_BY_KEY.get(reactionKey);
  return {
    id,
    category: "reaction",
    kind: subCues && subCues.length > 0 ? "composite" : "atlas",
    atlasPreset,
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    scale: 1.05,
    durationMs: 650,
    lightK: 1.0,
    juice: {
      hitstopMs,
      coopTargetFreezeMs: Math.min(60, Math.round(hitstopMs * 0.8)),
      shakePx,
      shakeDecay: "exp_12",
      shakeFreqHz: 42,
      hitFlashWhiteFrames: 2,
      hitFlashTintFrames: 4,
      hitFlashTintHex: rx?.color ?? "#ff88f2",
    },
    coopRule: CORE_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.45, staticFallback: atlasPreset },
    subCues,
  };
}

function makeChestCue(rarity: Rarity): VfxCueSpec {
  const info = RARITY_INFO[rarity];
  const isHigh = rarity === "epic" || rarity === "cursed" || rarity === "legendary";
  return {
    id: `cue_chest_open_${rarity}`,
    category: "loot",
    kind: "composite",
    atlasPreset: "chest-open",
    layer: "y-sorted-front",
    priority: isHigh ? VFX_PRIORITY.LOCAL_CORE : VFX_PRIORITY.ENEMY_COMBAT,
    scale: rarity === "legendary" ? 1.18 : isHigh ? 1.08 : 0.96,
    durationMs: 850,
    lightK: rarity === "legendary" ? 1.1 : 0.75,
    juice: isHigh
      ? {
          hitstopMs: 0,
          coopTargetFreezeMs: 0,
          shakePx: rarity === "legendary" ? 3.5 : 2.2,
          shakeDecay: "exp_10",
          shakeFreqHz: 32,
          hitFlashWhiteFrames: 1,
          hitFlashTintFrames: 2,
          hitFlashTintHex: info.color,
        }
      : undefined,
    coopRule: CORE_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35, staticFallback: CHEST_BURST_BY_RARITY[rarity] },
    subCues: [CHEST_BURST_BY_RARITY[rarity]],
  };
}

function makeLootBeamCue(rarity: Rarity): VfxCueSpec {
  const info = RARITY_INFO[rarity];
  const auraPreset = LOOT_AURA_BY_RARITY[rarity];
  return {
    id: `cue_loot_beam_${rarity}`,
    category: "loot",
    kind: auraPreset ? "composite" : "atlas",
    atlasPreset: info.beamPreset,
    layer: "back-ground",
    priority: rarity === "legendary" ? VFX_PRIORITY.ENEMY_COMBAT : VFX_PRIORITY.DECORATIVE,
    scale: rarity === "legendary" ? 1.1 : 1.0,
    durationMs: 1200,
    lightK: rarity === "common" ? 0.35 : rarity === "legendary" ? 1.0 : 0.7,
    coopRule: CORE_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: info.beamPreset },
    subCues: auraPreset ? [auraPreset] : undefined,
  };
}

export const VFX_CUES: Record<string, VfxCueSpec> = {
  // =========================================================================
  // 1. BASIC COMBAT & CLASS STRIKES
  // =========================================================================
  cue_hit_basic: {
    id: "cue_hit_basic",
    category: "combat",
    kind: "atlas",
    atlasPreset: "hit-cyan",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    scale: 0.95,
    durationMs: 280,
    lightK: 0.75,
    juice: {
      hitstopMs: 14,
      coopTargetFreezeMs: 0,
      shakePx: 1.0,
      shakeDecay: "linear_fast",
      shakeFreqHz: 32,
      hitFlashWhiteFrames: 1,
      hitFlashTintFrames: 2,
      hitFlashTintHex: "#5ef2ff",
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: "hit-cyan" },
  },
  cue_slash_knight_n1: {
    id: "cue_slash_knight_n1",
    category: "combat",
    kind: "live",
    liveModId: "melee/sword-slash",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    durationMs: 260,
    lightK: 0.85,
    juice: {
      hitstopMs: 16,
      coopTargetFreezeMs: 0,
      shakePx: 1.2,
      shakeDecay: "linear_fast",
      shakeFreqHz: 32,
      hitFlashWhiteFrames: 1,
      hitFlashTintFrames: 2,
      hitFlashTintHex: "#9bdcff",
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: "hit-cyan" },
  },
  cue_slash_knight_n3: {
    id: "cue_slash_knight_n3",
    category: "combat",
    kind: "live",
    liveModId: "melee/heavy-cleave",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    durationMs: 380,
    lightK: 1.0,
    juice: {
      hitstopMs: 42,
      coopTargetFreezeMs: 33,
      shakePx: 2.6,
      shakeDecay: "linear_med",
      shakeFreqHz: 36,
      hitFlashWhiteFrames: 2,
      hitFlashTintFrames: 3,
      hitFlashTintHex: "#5ef2ff",
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.45, staticFallback: "ground-slam" },
  },
  cue_slash_rogue_n1: {
    id: "cue_slash_rogue_n1",
    category: "combat",
    kind: "live",
    liveModId: "melee/double-slash",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    durationMs: 240,
    lightK: 0.85,
    juice: {
      hitstopMs: 12,
      coopTargetFreezeMs: 0,
      shakePx: 1.0,
      shakeDecay: "linear_fast",
      shakeFreqHz: 34,
      hitFlashWhiteFrames: 1,
      hitFlashTintFrames: 2,
      hitFlashTintHex: "#ff66c4",
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: "hit-cyan" },
  },
  cue_slash_rogue_flurry: {
    id: "cue_slash_rogue_flurry",
    category: "combat",
    kind: "live",
    liveModId: "melee/dagger-flurry",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    durationMs: 340,
    lightK: 0.9,
    juice: {
      hitstopMs: 28,
      coopTargetFreezeMs: 24,
      shakePx: 2.2,
      shakeDecay: "linear_fast",
      shakeFreqHz: 38,
      hitFlashWhiteFrames: 1,
      hitFlashTintFrames: 3,
      hitFlashTintHex: "#ff88f2",
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: "hit-cyan" },
  },
  cue_shot_tinker_basic: {
    id: "cue_shot_tinker_basic",
    category: "combat",
    kind: "atlas",
    atlasPreset: "muzzle-pistol",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    durationMs: 200,
    lightK: 0.75,
    juice: {
      hitstopMs: 10,
      coopTargetFreezeMs: 0,
      shakePx: 0.9,
      shakeDecay: "linear_fast",
      shakeFreqHz: 32,
      hitFlashWhiteFrames: 1,
      hitFlashTintFrames: 2,
      hitFlashTintHex: "#44ee88",
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35, staticFallback: "muzzle-pistol" },
  },
  cue_cast_mage_basic: {
    id: "cue_cast_mage_basic",
    category: "combat",
    kind: "atlas",
    atlasPreset: "proj-amber",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    durationMs: 300,
    lightK: 0.85,
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: "hit-gold" },
  },
  cue_charge_hit: {
    id: "cue_charge_hit",
    category: "combat",
    kind: "atlas",
    atlasPreset: "hit-gold",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    scale: 1.1,
    durationMs: 360,
    lightK: 0.95,
    juice: {
      hitstopMs: 46,
      coopTargetFreezeMs: 40,
      shakePx: 3.5,
      shakeDecay: "linear_med",
      shakeFreqHz: 38,
      hitFlashWhiteFrames: 2,
      hitFlashTintFrames: 3,
      hitFlashTintHex: "#fff09a",
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.45, staticFallback: "hit-gold" },
  },
  cue_just_charge: {
    id: "cue_just_charge",
    category: "combat",
    kind: "composite",
    atlasPreset: "crit-gold",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    scale: 1.15,
    durationMs: 420,
    lightK: 1.1,
    juice: {
      hitstopMs: 62,
      coopTargetFreezeMs: 48,
      shakePx: 4.6,
      shakeDecay: "exp_12",
      shakeFreqHz: 40,
      hitFlashWhiteFrames: 2,
      hitFlashTintFrames: 4,
      hitFlashTintHex: "#ffe066",
    },
    coopRule: CORE_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.45, staticFallback: "hit-gold" },
    subCues: ["hit-gold"],
  },
  cue_crit_hit: {
    id: "cue_crit_hit",
    category: "combat",
    kind: "atlas",
    atlasPreset: "crit-gold",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    scale: 1.05,
    durationMs: 360,
    lightK: 1.0,
    juice: {
      hitstopMs: 28,
      coopTargetFreezeMs: 22,
      shakePx: 2.2,
      shakeDecay: "linear_fast",
      shakeFreqHz: 38,
      hitFlashWhiteFrames: 2,
      hitFlashTintFrames: 3,
      hitFlashTintHex: "#ffe25a",
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: "hit-gold" },
  },
  cue_chroma_dodge: {
    id: "cue_chroma_dodge",
    category: "combat",
    kind: "composite",
    atlasPreset: "parry-cyan",
    layer: "y-sorted-front",
    priority: VFX_PRIORITY.LOCAL_CORE,
    durationMs: 350,
    lightK: 0.95,
    juice: {
      hitstopMs: 52,
      coopTargetFreezeMs: 35,
      shakePx: 2.5,
      shakeDecay: "exp_12",
      shakeFreqHz: 42,
      hitFlashWhiteFrames: 1,
      hitFlashTintFrames: 3,
      hitFlashTintHex: "#5ef2ff",
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: "parry-cyan" },
    subCues: ["crit-gold"],
  },
  cue_guard_break: {
    id: "cue_guard_break",
    category: "combat",
    kind: "composite",
    atlasPreset: "ground-slam",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    scale: 1.15,
    durationMs: 540,
    lightK: 1.1,
    juice: {
      hitstopMs: 85,
      coopTargetFreezeMs: 60,
      shakePx: 5.8,
      shakeDecay: "exp_10",
      shakeFreqHz: 45,
      hitFlashWhiteFrames: 2,
      hitFlashTintFrames: 4,
      hitFlashTintHex: "#5ef2ff",
    },
    coopRule: CORE_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.45, staticFallback: "crit-gold" },
    subCues: ["crit-gold"],
  },
  cue_parry_break: {
    id: "cue_parry_break",
    category: "combat",
    kind: "composite",
    atlasPreset: "parry-cyan",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    scale: 1.1,
    durationMs: 480,
    lightK: 1.0,
    juice: {
      hitstopMs: 80,
      coopTargetFreezeMs: 58,
      shakePx: 5.2,
      shakeDecay: "exp_10",
      shakeFreqHz: 44,
      hitFlashWhiteFrames: 2,
      hitFlashTintFrames: 4,
      hitFlashTintHex: "#ffe066",
    },
    coopRule: CORE_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.45, staticFallback: "crit-gold" },
    subCues: ["crit-gold"],
  },
  cue_player_hurt: {
    id: "cue_player_hurt",
    category: "combat",
    kind: "atlas",
    atlasPreset: "hit-fire",
    layer: "y-sorted-front",
    priority: VFX_PRIORITY.LOCAL_CORE,
    durationMs: 300,
    lightK: 0.75,
    juice: {
      hitstopMs: 40,
      coopTargetFreezeMs: 0,
      shakePx: 4.2,
      shakeDecay: "linear_med",
      shakeFreqHz: 36,
      hitFlashWhiteFrames: 2,
      hitFlashTintFrames: 4,
      hitFlashTintHex: "#ff4466",
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35, staticFallback: "hit-fire" },
  },
  cue_dash_trail: {
    id: "cue_dash_trail",
    category: "combat",
    kind: "atlas",
    atlasPreset: "death-poof",
    layer: "back-ground",
    priority: VFX_PRIORITY.DECORATIVE,
    scale: 0.7,
    durationMs: 260,
    lightK: 0.3,
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.2, staticFallback: "death-poof" },
  },

  // =========================================================================
  // 2. ALL 9 CANONICAL ELEMENTS
  // =========================================================================
  cue_elem_fire: makeElementCue("fire"),
  cue_elem_ice: makeElementCue("ice"),
  cue_elem_nature: makeElementCue("nature"),
  cue_elem_volt: makeElementCue("volt"),
  cue_elem_prism: makeElementCue("prism"),
  cue_elem_void: makeElementCue("void"),
  cue_elem_chroma: makeElementCue("chroma"),
  cue_elem_wind: makeElementCue("wind"),
  cue_elem_quake: makeElementCue("quake"),

  // =========================================================================
  // 3. REPRESENTATIVE ELEMENTAL REACTIONS (6 BASE + EXPANDED + PRISM)
  // =========================================================================
  cue_rx_fire_ice: makeReactionCue("cue_rx_fire_ice", "fire+ice", "explode-fire", ["ice-shatter"], 3.2, 55),
  cue_rx_fire_nature: makeReactionCue("cue_rx_fire_nature", "fire+nature", "explode-plasma", ["acid-splash"], 2.8, 48),
  cue_rx_ice_nature: makeReactionCue("cue_rx_ice_nature", "ice+nature", "ice-nova", ["acid-splash"], 2.4, 48),
  cue_rx_ice_volt: makeReactionCue("cue_rx_ice_volt", "ice+volt", "zap-hit", ["hit-ice"], 2.8, 50),
  cue_rx_fire_volt: makeReactionCue("cue_rx_fire_volt", "fire+volt", "explode-fire", ["zap-hit"], 3.6, 65),
  cue_rx_nature_volt: makeReactionCue("cue_rx_nature_volt", "nature+volt", "heal-burst", ["zap-hit"], 1.8, 35),
  cue_rx_fire_void: makeReactionCue("cue_rx_fire_void", "fire+void", "explode-void", ["explode-fire"], 3.2, 55),
  cue_rx_ice_void: makeReactionCue("cue_rx_ice_void", "ice+void", "ice-nova", ["explode-void"], 2.6, 50),
  cue_rx_void_volt: makeReactionCue("cue_rx_void_volt", "void+volt", "zap-hit", ["explode-void"], 3.0, 52),
  cue_rx_chroma_fire: makeReactionCue("cue_rx_chroma_fire", "chroma+fire", "explode-fire", ["heal-burst"], 3.0, 55),
  cue_rx_fire_quake: makeReactionCue("cue_rx_fire_quake", "fire+quake", "ground-slam-fire", ["explode-fire"], 4.0, 68),
  cue_rx_quake_void: makeReactionCue("cue_rx_quake_void", "quake+void", "ground-slam-void", ["explode-void"], 3.8, 65),
  cue_rx_any_prism: {
    id: "cue_rx_any_prism",
    category: "reaction",
    kind: "live",
    liveModId: "pixtel/rainbow-burst",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    palette: ELEMENT_PALETTES.prism,
    durationMs: 750,
    lightK: 1.05,
    juice: {
      hitstopMs: 65,
      coopTargetFreezeMs: 50,
      shakePx: 4.5,
      shakeDecay: "exp_12",
      shakeFreqHz: 42,
      hitFlashWhiteFrames: 2,
      hitFlashTintFrames: 4,
      hitFlashTintHex: "#ff88f2",
    },
    coopRule: CORE_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.45, staticFallback: "crit-gold" },
  },

  // =========================================================================
  // 4. 4-TIER BOSS TELEGRAPHS (ALL 5 GEOMETRIES: circle, cone, line, cross, safe_zone)
  // =========================================================================
  cue_telegraph_t1_circle: {
    id: "cue_telegraph_t1_circle",
    category: "telegraph",
    kind: "live",
    liveModId: "pixtel/boss-telegraph",
    layer: "back-ground",
    priority: VFX_PRIORITY.CRITICAL_TELEGRAPH,
    telegraphShape: "circle",
    telegraphRadius: 22,
    telegraphTier: 1,
    palette: TELEGRAPH_PALETTES.tier1,
    durationMs: 420,
    lightK: 0.6,
    coopRule: CRITICAL_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35 },
  },
  cue_telegraph_t2_cone: {
    id: "cue_telegraph_t2_cone",
    category: "telegraph",
    kind: "live",
    liveModId: "pixtel/boss-telegraph",
    layer: "back-ground",
    priority: VFX_PRIORITY.CRITICAL_TELEGRAPH,
    telegraphShape: "cone",
    telegraphRadius: 42,
    telegraphTier: 2,
    palette: TELEGRAPH_PALETTES.tier2,
    durationMs: 650,
    lightK: 0.75,
    coopRule: CRITICAL_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35 },
  },
  cue_telegraph_t2_line: {
    id: "cue_telegraph_t2_line",
    category: "telegraph",
    kind: "live",
    liveModId: "pixtel/boss-telegraph",
    layer: "back-ground",
    priority: VFX_PRIORITY.CRITICAL_TELEGRAPH,
    telegraphShape: "line",
    telegraphRadius: 40,
    telegraphTier: 2,
    palette: TELEGRAPH_PALETTES.tier2,
    durationMs: 650,
    lightK: 0.75,
    coopRule: CRITICAL_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35 },
  },
  cue_telegraph_t3_circle: {
    id: "cue_telegraph_t3_circle",
    category: "telegraph",
    kind: "live",
    liveModId: "pixtel/boss-telegraph",
    layer: "back-ground",
    priority: VFX_PRIORITY.CRITICAL_TELEGRAPH,
    telegraphShape: "circle",
    telegraphRadius: 46,
    telegraphTier: 3,
    palette: TELEGRAPH_PALETTES.tier3,
    durationMs: 900,
    lightK: 0.85,
    coopRule: CRITICAL_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35 },
  },
  cue_telegraph_t3_cone: {
    id: "cue_telegraph_t3_cone",
    category: "telegraph",
    kind: "live",
    liveModId: "pixtel/boss-telegraph",
    layer: "back-ground",
    priority: VFX_PRIORITY.CRITICAL_TELEGRAPH,
    telegraphShape: "cone",
    telegraphRadius: 56,
    telegraphTier: 3,
    palette: TELEGRAPH_PALETTES.tier3,
    durationMs: 900,
    lightK: 0.85,
    coopRule: CRITICAL_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35 },
  },
  cue_telegraph_t3_line: {
    id: "cue_telegraph_t3_line",
    category: "telegraph",
    kind: "live",
    liveModId: "pixtel/boss-telegraph",
    layer: "back-ground",
    priority: VFX_PRIORITY.CRITICAL_TELEGRAPH,
    telegraphShape: "line",
    telegraphRadius: 56,
    telegraphTier: 3,
    palette: TELEGRAPH_PALETTES.tier3,
    durationMs: 950,
    lightK: 0.85,
    coopRule: CRITICAL_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35 },
  },
  cue_telegraph_t4_cross: {
    id: "cue_telegraph_t4_cross",
    category: "telegraph",
    kind: "live",
    liveModId: "pixtel/boss-telegraph",
    layer: "back-ground",
    priority: VFX_PRIORITY.CRITICAL_TELEGRAPH,
    telegraphShape: "cross",
    telegraphRadius: 38,
    telegraphTier: 4,
    palette: TELEGRAPH_PALETTES.tier4,
    durationMs: 1100,
    lightK: 0.95,
    coopRule: CRITICAL_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35 },
  },
  cue_telegraph_t4_safe_zone: {
    id: "cue_telegraph_t4_safe_zone",
    category: "telegraph",
    kind: "live",
    liveModId: "pixtel/boss-telegraph",
    layer: "back-ground",
    priority: VFX_PRIORITY.CRITICAL_TELEGRAPH,
    telegraphShape: "safe_zone",
    telegraphRadius: 40,
    telegraphTier: 4,
    palette: TELEGRAPH_PALETTES.safe,
    durationMs: 1400,
    lightK: 0.75,
    coopRule: CRITICAL_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35 },
  },

  // =========================================================================
  // 5. CHEST OPENING (6 RARITIES) & LOOT BEAMS (6 RARITIES)
  // =========================================================================
  cue_chest_open_common: makeChestCue("common"),
  cue_chest_open_uncommon: makeChestCue("uncommon"),
  cue_chest_open_rare: makeChestCue("rare"),
  cue_chest_open_epic: makeChestCue("epic"),
  cue_chest_open_cursed: makeChestCue("cursed"),
  cue_chest_open_legendary: makeChestCue("legendary"),

  cue_loot_beam_common: makeLootBeamCue("common"),
  cue_loot_beam_uncommon: makeLootBeamCue("uncommon"),
  cue_loot_beam_rare: makeLootBeamCue("rare"),
  cue_loot_beam_epic: makeLootBeamCue("epic"),
  cue_loot_beam_cursed: makeLootBeamCue("cursed"),
  cue_loot_beam_legendary: makeLootBeamCue("legendary"),

  // =========================================================================
  // 6. FORGE, LEVEL UP & DOWNED / REVIVE
  // =========================================================================
  cue_forge_channel: {
    id: "cue_forge_channel",
    category: "forge",
    kind: "atlas",
    atlasPreset: "forge-sparks",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    durationMs: 1250,
    lightK: 0.85,
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35, staticFallback: "forge-sparks" },
  },
  cue_forge_success: {
    id: "cue_forge_success",
    category: "forge",
    kind: "composite",
    atlasPreset: "forge-sparks",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    scale: 1.15,
    durationMs: 900,
    lightK: 1.05,
    juice: {
      hitstopMs: 0,
      coopTargetFreezeMs: 0,
      shakePx: 3.0,
      shakeDecay: "exp_10",
      shakeFreqHz: 34,
      hitFlashWhiteFrames: 1,
      hitFlashTintFrames: 3,
      hitFlashTintHex: "#ffe066",
    },
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: "collect-burst-legendary" },
    subCues: ["collect-burst-legendary"],
  },
  cue_forge_fail: {
    id: "cue_forge_fail",
    category: "forge",
    kind: "atlas",
    atlasPreset: "death-poof",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    scale: 0.9,
    durationMs: 600,
    lightK: 0.45,
    coopRule: DEFAULT_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.3, staticFallback: "death-poof" },
  },
  cue_level_up: {
    id: "cue_level_up",
    category: "progression",
    kind: "live",
    liveModId: "ui/level-up",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    durationMs: 1400,
    lightK: 1.0,
    juice: {
      hitstopMs: 0,
      coopTargetFreezeMs: 0,
      shakePx: 2.0,
      shakeDecay: "exp_10",
      shakeFreqHz: 32,
      hitFlashWhiteFrames: 1,
      hitFlashTintFrames: 3,
      hitFlashTintHex: "#ffe066",
    },
    coopRule: CORE_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: "waypoint-pillar" },
  },
  cue_downed_ring: {
    id: "cue_downed_ring",
    category: "status",
    kind: "live",
    liveModId: "pixtel/boss-telegraph",
    layer: "back-ground",
    priority: VFX_PRIORITY.CRITICAL_TELEGRAPH,
    telegraphShape: "circle",
    telegraphRadius: 14,
    palette: TELEGRAPH_PALETTES.tier3,
    durationMs: 1000,
    lightK: 0.55,
    coopRule: CRITICAL_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.35 },
  },
  cue_revive: {
    id: "cue_revive",
    category: "progression",
    kind: "composite",
    atlasPreset: "heal-aoe",
    layer: "front-additive",
    priority: VFX_PRIORITY.LOCAL_CORE,
    scale: 1.05,
    durationMs: 1000,
    lightK: 0.9,
    coopRule: CORE_COOP_RULE,
    reducedMotion: { disableShake: true, capLightK: 0.4, staticFallback: "heal-burst" },
    subCues: ["waypoint-pillar"],
  },
};

export function getVfxCue(cueId: string): VfxCueSpec | null {
  return VFX_CUES[cueId] ?? null;
}

export function getElementVfxCue(el: CanonicalElement): VfxCueSpec {
  return VFX_CUES[`cue_elem_${el}`] ?? VFX_CUES.cue_hit_basic;
}

export function getReactionVfxCue(reactionKey: string): VfxCueSpec | null {
  const cueId = `cue_rx_${reactionKey.replace(/\+/g, "_")}`;
  return VFX_CUES[cueId] ?? null;
}

export function getChestOpenCue(rarity: Rarity): VfxCueSpec {
  return VFX_CUES[`cue_chest_open_${rarity}`] ?? VFX_CUES.cue_chest_open_common;
}

export function getLootBeamCue(rarity: Rarity): VfxCueSpec {
  return VFX_CUES[`cue_loot_beam_${rarity}`] ?? VFX_CUES.cue_loot_beam_common;
}
