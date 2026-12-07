import { getClassDef } from "../data/classes";
import type {
  ClassId,
  ItemDef,
  RangerWeaponSpec,
  RangerWeaponSubtype,
} from "../data/types";

export interface HeroAttackCadenceProfile {
  classId: ClassId;
  baseAttackInterval: number;
  heroAttackSpeedMultiplier: number;
  minInterval: number;
  maxInterval: number;
  releaseNormalizedTime: number;
}

export const HERO_ATTACK_CADENCE_PROFILES: Record<ClassId, HeroAttackCadenceProfile> = {
  prism_knight: {
    classId: "prism_knight",
    baseAttackInterval: 0.36,
    heroAttackSpeedMultiplier: 1.0,
    minInterval: 0.16,
    maxInterval: 1.4,
    releaseNormalizedTime: 0.4,
  },
  chroma_mage: {
    classId: "chroma_mage",
    baseAttackInterval: 0.36,
    heroAttackSpeedMultiplier: 1.0,
    minInterval: 0.16,
    maxInterval: 1.4,
    releaseNormalizedTime: 0.34,
  },
  bit_rogue: {
    classId: "bit_rogue",
    baseAttackInterval: 0.26,
    heroAttackSpeedMultiplier: 1.0,
    minInterval: 0.11,
    maxInterval: 1.2,
    releaseNormalizedTime: 0.3,
  },
  pixel_tinker: {
    classId: "pixel_tinker",
    baseAttackInterval: 0.28,
    heroAttackSpeedMultiplier: 1.0,
    minInterval: 0.11,
    maxInterval: 1.15,
    releaseNormalizedTime: 0.26,
  },
  chroma_ranger: {
    classId: "chroma_ranger",
    baseAttackInterval: 0.26,
    heroAttackSpeedMultiplier: 1.0,
    minInterval: 0.12,
    maxInterval: 1.35,
    releaseNormalizedTime: 0.32,
  },
};

import { RANGER_WEAPON_SUBTYPE_PRESETS } from "../data/rangerPresets";
export { RANGER_WEAPON_SUBTYPE_PRESETS };

export interface AttackSpeedComputationInput {
  classId: ClassId;
  weaponDef?: ItemDef | null;
  equipmentAttackSpeedBonusPct?: number; // e.g. 25 for +25%
  temporaryAttackSpeedBuff?: number; // fractional multiplier boost (e.g. 0.35 for +35%)
  cloneActive?: boolean;
}

export interface AttackSpeedSnapshot {
  baseAttackInterval: number;
  weaponAttackSpeedMultiplier: number;
  heroAttackSpeedMultiplier: number;
  equipmentAttackSpeedBonus: number;
  temporaryAttackSpeedBuff: number;
  totalAttackSpeedMultiplier: number;
  effectiveAttackInterval: number;
  attacksPerSecond: number;
  attackAnimDuration: number;
  releaseNormalizedTime: number;
  minInterval: number;
  maxInterval: number;
}

export function clampNumber(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function getRangerWeaponSpec(weaponDef?: ItemDef | null): RangerWeaponSpec | null {
  if (!weaponDef) return null;
  if (weaponDef.rangerSpec) return weaponDef.rangerSpec;
  const shape = weaponDef.visualStyle?.shape;
  if (shape && shape in RANGER_WEAPON_SUBTYPE_PRESETS) {
    return RANGER_WEAPON_SUBTYPE_PRESETS[shape as RangerWeaponSubtype];
  }
  if (weaponDef.iconKind === "crossbow") return RANGER_WEAPON_SUBTYPE_PRESETS.light_crossbow;
  if (weaponDef.iconKind === "bow") return RANGER_WEAPON_SUBTYPE_PRESETS.shortbow;
  return null;
}

/**
 * Computes per-hero, per-weapon effective attack interval independently of render FPS.
 */
export function computeAttackSpeedSnapshot(input: AttackSpeedComputationInput): AttackSpeedSnapshot {
  const profile = HERO_ATTACK_CADENCE_PROFILES[input.classId] ?? HERO_ATTACK_CADENCE_PROFILES.prism_knight;
  const cdef = getClassDef(input.classId);
  const baseAttackInterval = Math.max(0.14, cdef?.baseStats?.atkCooldown ?? profile.baseAttackInterval);

  const rangerSpec = getRangerWeaponSpec(input.weaponDef);
  const weaponAttackSpeedMultiplier = rangerSpec
    ? clampNumber(rangerSpec.attackSpeedMult, 0.45, 2.2)
    : 1.0;

  const equipmentAttackSpeedBonus = clampNumber((input.equipmentAttackSpeedBonusPct ?? 0) / 100, -0.4, 2.5);
  const cloneBonus = input.cloneActive ? 0.4 : 0;
  const temporaryAttackSpeedBuff = clampNumber((input.temporaryAttackSpeedBuff ?? 0) + cloneBonus, -0.35, 2.0);

  // Additive gear + temp speed bonus scaled by weapon and hero cadence multipliers
  const cadenceBonusFactor = Math.max(0.45, 1 + equipmentAttackSpeedBonus + temporaryAttackSpeedBuff);
  const totalAttackSpeedMultiplier = clampNumber(
    profile.heroAttackSpeedMultiplier * weaponAttackSpeedMultiplier * cadenceBonusFactor,
    0.35,
    4.2
  );

  const effectiveAttackInterval = clampNumber(
    baseAttackInterval / totalAttackSpeedMultiplier,
    profile.minInterval,
    profile.maxInterval
  );

  // Synchronize attack animation duration cleanly with attack cadence
  const attackAnimDuration = clampNumber(
    Math.min(0.44, effectiveAttackInterval * 0.92),
    Math.min(0.11, profile.minInterval * 0.85),
    0.48
  );

  return {
    baseAttackInterval,
    weaponAttackSpeedMultiplier,
    heroAttackSpeedMultiplier: profile.heroAttackSpeedMultiplier,
    equipmentAttackSpeedBonus,
    temporaryAttackSpeedBuff,
    totalAttackSpeedMultiplier,
    effectiveAttackInterval,
    attacksPerSecond: Number((1 / effectiveAttackInterval).toFixed(2)),
    attackAnimDuration,
    releaseNormalizedTime: profile.releaseNormalizedTime,
    minInterval: profile.minInterval,
    maxInterval: profile.maxInterval,
  };
}

/**
 * Deterministic time-based scheduling helper for the main combat loop.
 * Decouples attack timing from variable frame rates (30 / 60 / 120+ FPS).
 */
export function isAttackReadyAtTime(combatTime: number, nextAttackTime: number): boolean {
  return combatTime + 1e-6 >= nextAttackTime;
}

export function scheduleNextAttackTime(
  combatTime: number,
  effectiveInterval: number,
  prevNextAttackTime?: number
): number {
  const safeNow = Number.isFinite(combatTime) ? combatTime : 0;
  const safeInterval = Math.max(0.08, effectiveInterval);
  if (
    prevNextAttackTime !== undefined &&
    Number.isFinite(prevNextAttackTime) &&
    prevNextAttackTime > 0 &&
    safeNow >= prevNextAttackTime &&
    safeNow - prevNextAttackTime <= Math.min(0.05, safeInterval * 0.5)
  ) {
    return prevNextAttackTime + safeInterval;
  }
  return safeNow + safeInterval;
}

export function remainingAttackCooldown(combatTime: number, nextAttackTime: number): number {
  if (!Number.isFinite(combatTime) || !Number.isFinite(nextAttackTime)) return 0;
  return Math.max(0, nextAttackTime - combatTime);
}

/**
 * Server/Host validation bound: returns minimum permissible interval (ms) for a class/weapon
 * before rapid-fire spam is rejected or throttled.
 */
export function getServerMinAttackIntervalMs(classId: ClassId): number {
  const profile = HERO_ATTACK_CADENCE_PROFILES[classId] ?? HERO_ATTACK_CADENCE_PROFILES.prism_knight;
  // Allow burst/combo/latency tolerance (0.6x hard minInterval) while still catching cheats
  return Math.max(55, Math.round(profile.minInterval * 600));
}
