import type { CanonicalElement, ClassId, EnemyDef } from "../data/types";
import type { EnemyEntity } from "../world/entities";

/** 4 tactical roles differentiating regular mobs so every Class has high-value counterplay. */
export type MobRole = "bruiser" | "flanker" | "artillery" | "support";

/** Visual + mechanical affixes attached to Elites & Mini-Bosses (1–2 per elite). */
export type EliteAffix = "bleach_trail" | "soul_link" | "elem_resist";

/** 3-color readable Boss/Enemy telegraph categories. */
export type TelegraphKind = "standard" | "unblockable" | "stagger_check";

export const MOB_LIGHT_LOD_THRESHOLD = 25;

export const ELITE_AFFIX_META: Record<
  EliteAffix,
  { name: string; color: string; shortTag: string }
> = {
  bleach_trail: { name: "Tẩy Màu", color: "#e6eef8", shortTag: "TẨY" },
  soul_link: { name: "Liên Kết", color: "#5ef2ff", shortTag: "LIÊN" },
  elem_resist: { name: "Kháng Hệ", color: "#ffaa33", shortTag: "KHÁNG" },
};

export const TELEGRAPH_COLORS: Record<
  TelegraphKind,
  { fill: string; stroke: string; glow: string; label: string }
> = {
  standard: {
    fill: "rgba(255, 64, 78, 0.24)",
    stroke: "#ff4455",
    glow: "#ff8899",
    label: "ĐỠ/NÉ",
  },
  unblockable: {
    fill: "rgba(196, 86, 255, 0.28)",
    stroke: "#e2b8ff",
    glow: "#c266ff",
    label: "KHÔNG ĐỠ!",
  },
  stagger_check: {
    fill: "rgba(255, 224, 102, 0.22)",
    stroke: "#ffe066",
    glow: "#fff7c2",
    label: "PHÁ GIÁP!",
  },
};

/** Maps every EnemyDef to one of the 4 tactical combat roles. */
export function resolveMobRole(edef: EnemyDef | undefined): MobRole {
  if (!edef) return "bruiser";
  if (
    edef.id === "void_wraith" ||
    edef.ai === "mini_void_gatekeeper" ||
    edef.ai === "mini_chrono_arbiter"
  ) {
    return "support";
  }
  if (edef.ai === "flanker") return "flanker";
  if (edef.ai === "ranged") return "artillery";
  // bruiser, melee, mini_root_golem, mini_quartz_knight, mini_amber_warrior, bosses
  return "bruiser";
}

export function isEliteDef(edef: EnemyDef | undefined): boolean {
  if (!edef || edef.isBoss) return false;
  return (
    edef.ai === "mini_root_golem" ||
    edef.ai === "mini_quartz_knight" ||
    edef.ai === "mini_amber_warrior" ||
    edef.ai === "mini_void_gatekeeper" ||
    edef.ai === "mini_chrono_arbiter"
  );
}

const AFFIX_POOL: readonly EliteAffix[] = ["bleach_trail", "soul_link", "elem_resist"];

/** Deterministically assigns 1–2 readable affixes + optional resisted element for Elites/Mini-Bosses. */
export function assignEliteAffixes(
  edef: EnemyDef,
  seed: number
): { affixes: EliteAffix[]; resistElement?: CanonicalElement } {
  const s = Math.abs(Math.floor(seed)) || 1;
  const first = AFFIX_POOL[s % AFFIX_POOL.length];
  const affixes: EliteAffix[] = [first];
  // Higher-level elites (Lv >= 9) gain a 2nd affix for layered tactical priority
  if (edef.level >= 9) {
    const second = AFFIX_POOL[(s + 1 + (s % 2)) % AFFIX_POOL.length];
    if (second !== first) affixes.push(second);
  }
  const resistElement: CanonicalElement | undefined = affixes.includes("elem_resist")
    ? edef.elementAffinity ??
      (edef.biome === "meadow"
        ? "nature"
        : edef.biome === "quartz"
          ? "ice"
          : edef.biome === "amber"
            ? "fire"
            : "void")
    : undefined;
  return { affixes, resistElement };
}

/**
 * Standardized 3-Phase Boss HP thresholds (100% -> 65% -> 30%).
 * Phase 1: > 65%, Phase 2: 65%..30%, Phase 3: <= 30%.
 */
export function computeBossPhaseForHp(hp: number, maxHp: number): 1 | 2 | 3 {
  const pct = maxHp > 0 ? hp / maxHp : 1;
  if (pct <= 0.3) return 3;
  if (pct <= 0.65) return 2;
  return 1;
}

/**
 * Records simple MMO Threat on an enemy/boss.
 * Prism Knight receives a 2.5x Tank threat multiplier on heavy/N3/Ultimate/shield hits.
 */
export function recordEnemyThreat(
  e: EnemyEntity,
  attackerId: string,
  damage: number,
  attackerClassId?: ClassId,
  isTankThreatSkill = false
): number {
  if (!e.threatTable) e.threatTable = {};
  const base = Math.max(1, damage);
  const tankMult =
    attackerClassId === "prism_knight" ? (isTankThreatSkill ? 2.5 : 1.45) : 1.0;
  const next = (e.threatTable[attackerId] ?? 0) + base * tankMult;
  e.threatTable[attackerId] = next;
  return next;
}

const hasOwn = Object.prototype.hasOwnProperty;

export function decayEnemyThreat(e: EnemyEntity, dt: number) {
  const tbl = e.threatTable;
  if (!tbl) return;
  const factor = Math.max(0, 1 - 0.08 * dt);
  for (const id in tbl) {
    if (!hasOwn.call(tbl, id)) continue;
    const next = tbl[id] * factor;
    if (next < 0.5) delete tbl[id];
    else tbl[id] = next;
  }
}

export interface TargetCandidate {
  id: string;
  x: number;
  y: number;
  d: number;
  shieldGuard: boolean;
  classId?: ClassId;
}

/**
 * Selects target using Role-Aware AI + MMO Threat Table:
 * - Bosses & Bruisers prioritize highest Threat (so Prism Knight holds aggro with x2.5 threat!).
 * - Flankers deliberately bypass Tanks/ShieldGuards to dive backline squishies (Mage/Ranger/Tinker).
 */
export function pickTacticalTarget(
  e: EnemyEntity,
  edef: EnemyDef | undefined,
  candidates: readonly TargetCandidate[]
): TargetCandidate | undefined {
  const len = candidates.length;
  if (len === 0) return undefined;
  const maxFocusDist = (edef?.leashRadius ?? 220) + 60;
  const aggroId = e.aggroTargetId;
  if (aggroId && (e.aggroLockTimer ?? 0) > 0) {
    for (let i = 0; i < len; i++) {
      const c = candidates[i];
      if (c.id === aggroId && c.d <= maxFocusDist) return c;
    }
  }

  const role: MobRole = e.mobRole ?? resolveMobRole(edef);

  // Flankers actively bypass passive frontline Tanks to dive backline squishies (Mage/Ranger/Tinker)!
  // Active Shield Guard [E] peel can still intercept a Flanker.
  if (!e.isBoss && role === "flanker" && len > 1) {
    let hasActivePeel = false;
    let bestBackline: TargetCandidate | undefined;
    let bestBacklineScore = Infinity;
    let bestAny = candidates[0];
    let bestAnyScore = Infinity;
    for (let i = 0; i < len; i++) {
      const c = candidates[i];
      if (c.shieldGuard && c.d <= maxFocusDist) {
        hasActivePeel = true;
        break;
      }
      const score = c.d - (c.id === aggroId ? 14 : 0);
      if (score < bestAnyScore) {
        bestAnyScore = score;
        bestAny = c;
      }
      if (c.classId !== "prism_knight" && c.d <= maxFocusDist && score < bestBacklineScore) {
        bestBacklineScore = score;
        bestBackline = c;
      }
    }
    if (!hasActivePeel) {
      return bestBackline ?? bestAny;
    }
  }

  // Bosses & frontline mobs respect MMO Threat Table + Prism Knight shield pull
  const threat = e.threatTable;
  const distWeight = e.isBoss ? 0.45 : 1.05;
  let best = candidates[0];
  let bestScore = -Infinity;
  for (let i = 0; i < len; i++) {
    const c = candidates[i];
    const rawThreat = threat ? (threat[c.id] ?? 0) : 0;
    const shieldPull = c.shieldGuard ? 85 : c.classId === "prism_knight" ? 28 : 0;
    const sticky = c.id === aggroId ? 24 : 0;
    // Higher score wins: Threat dominates on Bosses, distance keeps mobs responsive
    const score = rawThreat + shieldPull + sticky - c.d * distWeight;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

/**
 * Dynamic Light-Pass LOD for high-density waves/Co-op:
 * When > 25 enemies are visible, skip additive light passes on regular mobs while
 * preserving full glows for Bosses, Elites, and Players.
 */
export function shouldSkipMobLightPass(
  visibleEnemyCount: number,
  isBoss: boolean,
  isElite: boolean
): boolean {
  if (isBoss || isElite) return false;
  return visibleEnemyCount > MOB_LIGHT_LOD_THRESHOLD;
}
