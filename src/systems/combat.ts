import { computeEffectiveResourceCost, getClassDef, getClassResource } from "../data/classes";
import { ENEMIES } from "../data/enemies";
import { rollBossHiddenDrops } from "../data/hiddenItems";
import { ITEMS, RARITY_INFO, getItemTier } from "../data/items";
import { maxAllowedEquipTierForLevel } from "./inventorySystem";
import {
  curateMonsterKillDrops,
  derivePlayerLuckRating,
  getMapSourceLootTable,
  rollEnemyDropTable,
  rollMapSourceLoot,
} from "../data/lootTables";
import { MAP_CATALOG } from "../data/maps";
import { WEAPON_SKILLS, getWeaponSkillForItem } from "../data/weaponSkills";
import { computeDungeonCarryDamageMultiplier } from "./dungeonRooms";
import { CHROMA_RAINBOW } from "../data/worldConfig";
import {
  ELEMENT_META,
  INFUSABLE_ELEMENTS,
  PRISM_PEAK_PARTNER,
  REACTION_BY_KEY,
  makeReactionKey,
  normalizeElement,
} from "../data/elements";
import type {
  ActiveBossLock,
  BiomeId,
  CanonicalElement,
  ClassId,
  ElementType,
  ExoticSkillModId,
  InfusableElement,
  LootSourceKind,
  MapId,
} from "../data/types";
import type {
  EnemyAnimKind,
  EnemyEntity,
  HazardEntity,
  PlayerEntity,
  PlayerHitStyle,
  ProjectileEntity,
  TurretEntity,
} from "../world/entities";
import type { WorldMap } from "../world/worldMap";
import { WorldSpawner, nextEntityUid } from "../world/spawner";
import type { ColorRestorationSystem } from "../graphics/colorRestoration";
import type { HeroAttackKind } from "../graphics/paperDoll";
import { sprites } from "../graphics/pixelSprites";
import type { GroundDecalKind, LiveFxEntry, VfxManager } from "../vfx/vfxManager";
import { PAL } from "../vfx/pixelfx/core/index.js";
import { sfx } from "../audio/chiptuneSynth";
import type { InventorySystem } from "./inventorySystem";
import { ItemEffectSystem, type PassiveDamageFn } from "./ItemEffectSystem";
import type { QuestSystem } from "./questSystem";
import {
  computeAttackSpeedSnapshot,
  getRangerWeaponSpec,
  isAttackReadyAtTime,
  remainingAttackCooldown,
  scheduleNextAttackTime,
} from "./attackSpeed";
import {
  type TargetCandidate,
  computeBossPhaseForHp,
  decayEnemyThreat,
  pickTacticalTarget,
  recordEnemyThreat,
  resolveMobRole,
} from "./mobTactics";

export interface RemoteAttackerOverride {
  id: string;
  level: number;
  classId?: ClassId;
  atk?: number;
  elementBonus?: number;
  weaponTier?: number;
  armorPenPct?: number;
  poiseBreakPct?: number;
}

export function computeCoopXpMultiplier(partySize: number): number {
  const n = Math.max(1, Math.min(4, Math.floor(partySize)));
  return Math.max(0.65, Number((1 - 0.1 * (n - 1)).toFixed(2)));
}

export interface CombatContext {
  player: PlayerEntity;
  world: WorldMap;
  spawner: WorldSpawner;
  vfx: VfxManager;
  colorSys: ColorRestorationSystem;
  inv: InventorySystem;
  quests: QuestSystem;
  itemEffects?: ItemEffectSystem;
  projectiles: ProjectileEntity[];
  turrets: TurretEntity[];
  hazards: HazardEntity[];
  safeZone?: boolean;
  addShake: (amt: number) => void;
  addHitstop: (sec: number) => void;
  notify: (msg: string, tone?: "info" | "good" | "warn" | "epic") => void;
  onGainXp: (amount: number) => void;
  defeatedBossIds?: Set<string>;
  onHiddenLootDropped?: (defId: string, x: number, y: number) => void;
  getBossLock?: () => ActiveBossLock | null;
  onBossLockTrigger?: (enemy: EnemyEntity) => void;
  onBossDefeated: (enemy: EnemyEntity) => void;
  onPlayerDefeated: () => void;
  mapId?: MapId;
  luckRating?: number;
  pityCounters?: Record<string, number>;
  onPityCountersUpdated?: (counters: Record<string, number>) => void;
  onRequestAuthoritativeLoot?: (req: {
    mapId: MapId;
    sourceKind: LootSourceKind;
    sourceId: string;
    x: number;
    y: number;
    alreadyCleared?: boolean;
    restoredBiome?: boolean;
  }) => boolean;
  isCoopGuest?: boolean;
  coopPartySize?: number;
  skillTargetX?: number;
  skillTargetY?: number;
  suppressOptimisticHitText?: boolean;
  coopTargets?: ReadonlyArray<{
    id: string;
    x: number;
    y: number;
    hp: number;
    shieldGuard?: boolean;
    classId?: ClassId;
  }>;
  onCoopEnemyDirectStrike?: (strike: {
    targetId: string;
    enemyUid: number;
    damage: number;
    kind: "cone" | "line" | "counter";
    x: number;
    y: number;
    angle: number;
  }) => void;
  onCoopClientHitEnemy?: (hit: {
    enemyUid: number;
    rawDamage: number;
    crit: boolean;
    hitPreset: string;
    element?: ElementType;
    kbX: number;
    kbY: number;
    poiseMult: number;
    hitStyle: PlayerHitStyle;
    armorPenPct?: number;
    poiseBreakPct?: number;
    hitWeakPoint?: boolean;
  }) => void;
  onCoopClientLightTotem?: (totemIdx: number, element?: ElementType) => void;
  onCoopEnemyKilled?: (kill: {
    enemyUid: number;
    defId: string;
    campId: string;
    x: number;
    y: number;
    isBoss: boolean;
    isWorldBoss: boolean;
  }) => void;
  onCoopReactionVfx?: (rx: { x: number; y: number; tag: string; color: string }) => void;
  onCoopPartySupport?: (support: {
    kind: "shield" | "fortress" | "heal" | "elem_boost";
    x: number;
    y: number;
    radius: number;
    amount: number;
    duration: number;
  }) => void;
  onJustCharge?: () => void;
  onClutchKill?: () => void;
  inDungeonRoom?: boolean;
  stats: {
    kills: number;
    mined: number;
    chestsOpened: number;
    bossesDefeated: number;
    reactionsTriggered?: number;
  };
}

const MAGE_ELEMENT_CYCLE: readonly InfusableElement[] = [
  "fire",
  "ice",
  "volt",
];

const ELEMENT_HIT_PRESET: Record<ElementType, string> = {
  fire: "hit-fire",
  ice: "hit-ice",
  poison: "hit-poison",
  nature: "hit-poison",
  volt: "zap-hit",
  prism: "crit-gold",
  void: "explode-plasma",
  chroma: "crit-gold",
  wind: "hit-cyan",
  quake: "ground-slam",
};

function elementToGroundDecal(el?: ElementType | null): GroundDecalKind {
  if (!el) return "quake";
  const norm = normalizeElement(el);
  if (norm === "fire") return "scorch";
  if (norm === "ice") return "frost";
  if (norm === "volt" || norm === "prism") return "volt";
  if (norm === "void" || norm === "chroma") return "void";
  return "quake";
}

function presetToGroundDecal(preset?: string | null, el?: ElementType | null): GroundDecalKind {
  if (preset) {
    if (preset.includes("fire") || preset.includes("amber")) return "scorch";
    if (preset.includes("ice") || preset.includes("frost")) return "frost";
    if (preset.includes("volt") || preset.includes("zap") || preset.includes("emp")) return "volt";
    if (preset.includes("void") || preset.includes("plasma")) return "void";
    if (preset.includes("slam") || preset.includes("thorns")) return "quake";
  }
  return elementToGroundDecal(el);
}

function sparkColorForHit(crit: boolean, el?: CanonicalElement | null, hitStyle?: PlayerHitStyle): string {
  if (el) return ELEMENT_META[el]?.color ?? "#ffe066";
  if (crit) return "#ffe25a";
  if (hitStyle === "skill") return "#5ef2ff";
  return "#ffffff";
}

/**
 * PIXTEL v2.6 Real-Time 60FPS 9-Element Action Combat Engine:
 * - 9 Elements: fire, ice, nature, volt, prism, void, chroma, wind, quake
 * - 28 Pairwise Reactions + Universal Prismatic Refraction (3 homing bolts, preserves Primer aura!)
 * - 4 Classes with 3-step N1->N2->N3 combos, Dash-Offset, Chroma Dodge, Quick/Just-Charge & Just-Parry
 * - Bleach Shield poise breaking, 4 Bosses & 3-Phase The Eraser with Phase 2/3 Elemental Totems
 */
interface EnemyCounterProfile {
  threshold: number;
  pressureWindow: number;
  windup: number;
  range: number;
  halfCone: number;
  damageMult: number;
  cooldown: number;
  vulnerableTime: number;
}

const ENEMY_COUNTER_PROFILES: Record<string, EnemyCounterProfile> = {
  quartz_stalker: {
    threshold: 3,
    pressureWindow: 2.8,
    windup: 0.62,
    range: 38,
    halfCone: 0.82,
    damageMult: 0.72,
    cooldown: 3.5,
    vulnerableTime: 2.2,
  },
  root_golem: {
    threshold: 4,
    pressureWindow: 3.2,
    windup: 0.78,
    range: 46,
    halfCone: 1.0,
    damageMult: 0.84,
    cooldown: 4.2,
    vulnerableTime: 2.6,
  },
  quartz_knight: {
    threshold: 4,
    pressureWindow: 3.0,
    windup: 0.7,
    range: 48,
    halfCone: 0.9,
    damageMult: 0.96,
    cooldown: 4.0,
    vulnerableTime: 2.5,
  },
  amber_warrior: {
    threshold: 4,
    pressureWindow: 3.0,
    windup: 0.82,
    range: 54,
    halfCone: 1.0,
    damageMult: 1.05,
    cooldown: 4.2,
    vulnerableTime: 2.8,
  },
  void_gatekeeper: {
    threshold: 4,
    pressureWindow: 3.0,
    windup: 0.72,
    range: 48,
    halfCone: 0.92,
    damageMult: 0.92,
    cooldown: 4.0,
    vulnerableTime: 2.6,
  },
  chrono_arbiter: {
    threshold: 3,
    pressureWindow: 2.6,
    windup: 0.6,
    range: 50,
    halfCone: 0.88,
    damageMult: 0.98,
    cooldown: 3.8,
    vulnerableTime: 2.4,
  },
};

const MAP_RECOMMENDED_TIER: Record<MapId, number> = {
  town: 1,
  meadow: 2,
  beach: 2,
  quartz: 3,
  marsh: 3,
  amber: 4,
  volcano: 4,
  dungeon_sanctum: 4,
  ice_cave: 5,
  ruins: 5,
};

const TURRET_SPREAD_SINGLE: readonly number[] = [0];
const TURRET_SPREAD_SUPER: readonly number[] = [-0.16, 0, 0.16];
const VORTEX_POOL: readonly InfusableElement[] = ["void", "fire", "ice", "volt", "chroma"];
const METEOR_ELEMS: readonly ElementType[] = ["fire", "chroma", "prism"];
const CROSS_ANGLES_STD: readonly number[] = [0, Math.PI / 2];
const CROSS_ANGLES_DIAG: readonly number[] = [Math.PI / 4, (Math.PI * 3) / 4];
const HOUND_SONIC_OFFSETS: readonly number[] = [-0.18, 0, 0.18];
const IMP_PRESETS: readonly string[] = ["proj-icelance", "proj-laser", "proj-amber"];
const BEETLE_FIRE_OFFSETS: readonly number[] = [-0.14, 0, 0.14];
const WRAITH_BLADE_OFFSETS: readonly number[] = [-0.15, 0.15];
const BEAM_FRACS_GATEKEEPER: readonly number[] = [0.4, 0.78];
const BEAM_FRACS_ROOT: readonly number[] = [0.42, 0.78];
const BEAM_FRACS_ERASER: readonly number[] = [0.35, 0.72];
const BOSS_AMBER_OFFSETS: readonly number[] = [-0.2, 0, 0.2];

export function computeRegionalWeaponTierMultiplier(
  weaponTier: number,
  mapRecommendedTier: number,
  isBossTarget: boolean
): number {
  if (!isBossTarget || weaponTier >= mapRecommendedTier) return 1;
  const gap = mapRecommendedTier - weaponTier;
  return gap >= 2 ? 0.82 : 0.92;
}

function clampBossSingleHitDamage(e: EnemyEntity, dmg: number, partySize = 1): number {
  const isBossTarget = Boolean(ENEMIES[e.defId]?.isBoss || e.isBoss);
  if (isBossTarget && e.maxHp > 0) {
    const basePct = e.level >= 16 ? 0.045 : e.level >= 10 ? 0.08 : 0.14;
    const coopMult = partySize > 1 ? Math.max(0.55, 1 - (partySize - 1) * 0.15) : 1.0;
    const cap = Math.max(28, Math.round(e.maxHp * basePct * coopMult));
    return Math.min(dmg, e.level >= 16 ? Math.min(cap, partySize > 1 ? 850 : 1250) : cap);
  }
  return dmg;
}

export class CombatSystem {
  private lastLevelWarnTime = 0;
  private fallbackItemEffects = new ItemEffectSystem();
  private _mineLiveFx = new Map<number, LiveFxEntry>();
  private _finisherProjTokens = new Map<number, { refunded: boolean }>();
  private _comboShotTokens = new Map<number, { hit: boolean; penalized: boolean }>();
  private _pendingShatterTicks: Array<{
    delay: number;
    enemyUid: number;
    rawDamage: number;
    crit: boolean;
    element?: ElementType;
    armorPenPct: number;
    poiseMult: number;
    hitPreset: string;
  }> = [];

  private lastLowResourceCueAt = 0;
  private _skillOverdriveSuppress = 0;
  private _teamResonanceSuppress = 0;
  private _simTime = 0;
  private _teamResonanceTrackers = new Map<
    number,
    { lastAttackerId: string; lastHitTime: number; auraOwnerId: string | null; icdUntil: number }
  >();

  // Reusable scratch buffers & pools to avoid per-frame GC allocations in hot loops
  private _numSetPool: Set<number>[] = [];
  private _activeProjUidScratch = new Set<number>();
  private _activeMineUidScratch = new Set<number>();
  private _killedHiddenIdsScratch = new Set<string>();
  private _guaranteedDropIdsScratch = new Set<string>();
  private _enemySnapPool: EnemyEntity[][] = [];
  private _enemySnapDepth = 0;
  private _nearestBuf: EnemyEntity[] = [];
  private _nearestDistSqBuf: number[] = [];
  private _bounceScratch: EnemyEntity[] = [];
  private _chainScratch: EnemyEntity[] = [];
  private _alongEnemiesScratch: EnemyEntity[] = [];
  private _alongValsScratch: number[] = [];
  private _litTotemsScratch: Array<{ element: InfusableElement; x: number; y: number; lit: boolean; hitFlash: number }> = [];
  private _targetCandidatesScratch: TargetCandidate[] = [];
  private _targetCandidatePool: TargetCandidate[] = [];
  private _validCoopTargetsScratch: Array<{ id: string; x: number; y: number; shieldGuard: boolean; classId?: ClassId }> = [];
  private _validCoopPool: Array<{ id: string; x: number; y: number; shieldGuard: boolean; classId?: ClassId }> = [];

  private _passiveCtx: CombatContext | null = null;
  private readonly _passiveDmg02: PassiveDamageFn = (tgt, pdmg, c, preset, el, kx = 0, ky = 0, pm = 0.2) => {
    if (this._passiveCtx) this.damageEnemy(this._passiveCtx, tgt, pdmg, c, preset, el, kx, ky, pm, true);
  };
  private readonly _passiveDmg05: PassiveDamageFn = (tgt, pdmg, c, preset, el, kx = 0, ky = 0, pm = 0.5) => {
    if (this._passiveCtx) this.damageEnemy(this._passiveCtx, tgt, pdmg, c, preset, el, kx, ky, pm, true);
  };
  private readonly _passiveDmg06: PassiveDamageFn = (tgt, pdmg, c, preset, el, kx = 0, ky = 0, pm = 0.6) => {
    if (this._passiveCtx) this.damageEnemy(this._passiveCtx, tgt, pdmg, c, preset, el, kx, ky, pm, true);
  };
  private readonly _onHitOpts = {
    fromPassive: false,
    dealPassiveDamage: this._passiveDmg05,
  };

  private _acquireNumSet(): Set<number> {
    return this._numSetPool.pop() ?? new Set<number>();
  }

  private _releaseNumSet(s: Set<number> | undefined | null): void {
    if (!s) return;
    s.clear();
    if (this._numSetPool.length < 256) {
      this._numSetPool.push(s);
    }
  }

  private _removeProjectileSwap(projectiles: ProjectileEntity[], idx: number): void {
    const p = projectiles[idx];
    this._releaseNumSet(p.hitSet);
    if (p.outboundHitSet) {
      this._releaseNumSet(p.outboundHitSet);
      p.outboundHitSet = undefined;
    }
    if (p.overclockedTurrets) {
      this._releaseNumSet(p.overclockedTurrets);
      p.overclockedTurrets = undefined;
    }
    const last = projectiles.pop()!;
    if (idx < projectiles.length) {
      projectiles[idx] = last;
    }
  }

  private _acquireEnemySnap(enemies: readonly EnemyEntity[]): EnemyEntity[] {
    let buf = this._enemySnapPool[this._enemySnapDepth];
    if (!buf) {
      buf = [];
      this._enemySnapPool[this._enemySnapDepth] = buf;
    }
    this._enemySnapDepth++;
    const len = enemies.length;
    buf.length = len;
    for (let i = 0; i < len; i++) {
      buf[i] = enemies[i];
    }
    return buf;
  }

  private _releaseEnemySnap(buf: EnemyEntity[]): void {
    buf.length = 0;
    this._enemySnapDepth--;
  }

  private _collectNearestEnemies(
    enemies: readonly EnemyEntity[],
    cx: number,
    cy: number,
    baseRadius: number,
    addEnemyRadius: boolean,
    maxCount: number,
    excludeEnemy?: EnemyEntity,
    excludeSet?: ReadonlySet<number>
  ): number {
    let count = 0;
    const buf = this._nearestBuf;
    const dists = this._nearestDistSqBuf;
    const hasRadiusCap = baseRadius < Infinity;
    const len = enemies.length;
    for (let i = 0; i < len; i++) {
      const en = enemies[i];
      if (en === excludeEnemy || en.hp <= 0) continue;
      if (excludeSet && excludeSet.has(en.uid)) continue;
      const dx = en.x - cx;
      const dy = en.y - cy;
      if (hasRadiusCap) {
        const r = addEnemyRadius ? baseRadius + en.radius : baseRadius;
        if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
        const dSq = dx * dx + dy * dy;
        if (dSq > r * r) continue;
        if (count < maxCount) {
          let pos = count;
          while (pos > 0 && dSq < dists[pos - 1]) {
            buf[pos] = buf[pos - 1];
            dists[pos] = dists[pos - 1];
            pos--;
          }
          buf[pos] = en;
          dists[pos] = dSq;
          count++;
        } else if (dSq < dists[maxCount - 1]) {
          let pos = maxCount - 1;
          while (pos > 0 && dSq < dists[pos - 1]) {
            buf[pos] = buf[pos - 1];
            dists[pos] = dists[pos - 1];
            pos--;
          }
          buf[pos] = en;
          dists[pos] = dSq;
        }
      } else {
        const dSq = dx * dx + dy * dy;
        if (count < maxCount) {
          let pos = count;
          while (pos > 0 && dSq < dists[pos - 1]) {
            buf[pos] = buf[pos - 1];
            dists[pos] = dists[pos - 1];
            pos--;
          }
          buf[pos] = en;
          dists[pos] = dSq;
          count++;
        } else if (dSq < dists[maxCount - 1]) {
          let pos = maxCount - 1;
          while (pos > 0 && dSq < dists[pos - 1]) {
            buf[pos] = buf[pos - 1];
            dists[pos] = dists[pos - 1];
            pos--;
          }
          buf[pos] = en;
          dists[pos] = dSq;
        }
      }
    }
    return count;
  }

  private _notifyInsufficientResource(ctx: CombatContext, needed: number, actionTag: string): void {
    const now = Date.now();
    if (now - this.lastLowResourceCueAt < 650) return;
    this.lastLowResourceCueAt = now;
    const res = getClassResource(ctx.player.classId);
    ctx.vfx.spawnDamageText(
      ctx.player.x,
      ctx.player.y - 20,
      `THIẾU ${res.name.toUpperCase()} (${Math.floor(ctx.player.stamina)}/${needed})`,
      { color: res.color }
    );
    ctx.notify(
      `Không đủ ${res.name} cho ${actionTag} (${Math.floor(ctx.player.stamina)}/${needed})!`,
      "warn"
    );
  }

  public reset(): void {
    this._mineLiveFx.clear();
    this._finisherProjTokens.clear();
    this._comboShotTokens.clear();
    this._pendingShatterTicks.length = 0;
    this.lastLowResourceCueAt = 0;
    this._skillOverdriveSuppress = 0;
    this._teamResonanceSuppress = 0;
    this._simTime = 0;
    this._teamResonanceTrackers.clear();
    this._activeProjUidScratch.clear();
    this._activeMineUidScratch.clear();
    this._killedHiddenIdsScratch.clear();
    this._guaranteedDropIdsScratch.clear();
    this._enemySnapDepth = 0;
    this._nearestBuf.length = 0;
    this._bounceScratch.length = 0;
    this._chainScratch.length = 0;
    this._alongEnemiesScratch.length = 0;
    this._litTotemsScratch.length = 0;
    this._targetCandidatesScratch.length = 0;
    this._validCoopTargetsScratch.length = 0;
    this._passiveCtx = null;
  }

  private _getCoopPartySize(ctx: CombatContext): number {
    return Math.max(
      1,
      ctx.coopPartySize ?? 1,
      ctx.spawner.getCoopPartySize(),
      1 + (ctx.coopTargets?.length ?? 0)
    );
  }

  private _pruneProjTokens(ctx: CombatContext): void {
    if (this._finisherProjTokens.size === 0 && this._comboShotTokens.size === 0) return;
    const activeUids = this._activeProjUidScratch;
    activeUids.clear();
    const projs = ctx.projectiles;
    for (let i = 0; i < projs.length; i++) {
      activeUids.add(projs[i].uid);
    }
    if (this._finisherProjTokens.size > 0) {
      for (const uid of this._finisherProjTokens.keys()) {
        if (!activeUids.has(uid)) this._finisherProjTokens.delete(uid);
      }
    }
    if (this._comboShotTokens.size > 0) {
      for (const uid of this._comboShotTokens.keys()) {
        if (!activeUids.has(uid)) this._comboShotTokens.delete(uid);
      }
    }
    activeUids.clear();
  }

  private _pruneMineLiveFx(ctx: CombatContext): void {
    if (this._mineLiveFx.size === 0) return;
    const activeMineUids = this._activeMineUidScratch;
    activeMineUids.clear();
    const hazards = ctx.hazards;
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      if (h.kind === "quantum_mine") activeMineUids.add(h.uid);
    }
    const livePool = (ctx.vfx as unknown as { livePool?: readonly LiveFxEntry[] } | null | undefined)?.livePool;
    const hasLivePool = Array.isArray(livePool);
    for (const [mUid, mFx] of this._mineLiveFx) {
      const hazardMissing = !activeMineUids.has(mUid);
      const fxFinished = mFx.fx.done() || (mFx.maxLife !== null && mFx.age >= mFx.maxLife);
      const fxEvicted = hasLivePool && !livePool.includes(mFx);
      if (hazardMissing || fxFinished || fxEvicted) {
        this._mineLiveFx.delete(mUid);
      }
    }
    activeMineUids.clear();
  }

  private _fx(ctx: CombatContext): ItemEffectSystem {
    return ctx.itemEffects ?? this.fallbackItemEffects;
  }

  private _consumeExoticMod(player: PlayerEntity, modId: ExoticSkillModId, icdSec: number): boolean {
    if (!player.exoticMods || !player.exoticMods.has(modId)) return false;
    if (!player.exoticIcds) player.exoticIcds = {};
    if ((player.exoticIcds[modId] ?? 0) > 0) return false;
    player.exoticIcds[modId] = icdSec;
    return true;
  }

  private _triggerChainLightning(ctx: CombatContext, ox: number, oy: number, mult = 0.55, maxTargets = 3) {
    const { vfx, spawner } = ctx;
    const count = this._collectNearestEnemies(spawner.enemies, ox, oy, 135, false, maxTargets);
    if (count === 0) return;
    const cands = this._chainScratch;
    cands.length = count;
    for (let i = 0; i < count; i++) cands[i] = this._nearestBuf[i];
    for (let i = 0; i < count; i++) {
      const tgt = cands[i];
      cands[i] = undefined!;
      if (!tgt || tgt.hp <= 0) continue;
      const { dmg, crit } = this._rollDamage(ctx, mult, 8, true, tgt);
      vfx.spawnPooled("zap-hit", { x: tgt.x, y: tgt.y - 8, scale: 0.9 });
      this.damageEnemy(ctx, tgt, dmg, crit, "zap-hit", "volt", 0, 0, 0.9);
    }
    cands.length = 0;
    sfx.playShoot(980);
  }

  private _triggerFlameRing(ctx: CombatContext, mult = 0.65) {
    const { player, vfx, spawner } = ctx;
    vfx.spawnPooled("explode-fire", { x: player.x, y: player.y - 6, scale: 1.0 });
    vfx.spawnGroundDecal?.(player.x, player.y, "scorch", 1.15);
    const snap = this._acquireEnemySnap(spawner.enemies);
    try {
      for (let i = 0; i < snap.length; i++) {
        const en = snap[i];
        const r = 54 + en.radius;
        const dx = en.x - player.x;
        const dy = en.y - player.y;
        if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
        const dSq = dx * dx + dy * dy;
        if (dSq <= r * r) {
          const d = Math.sqrt(dSq) || 1;
          const { dmg, crit } = this._rollDamage(ctx, mult, 6, true, en);
          en.burnTime = Math.max(en.burnTime, 2.5);
          this.damageEnemy(ctx, en, dmg, crit, "hit-fire", "fire", dx / d, dy / d, 0.9);
        }
      }
    } finally {
      this._releaseEnemySnap(snap);
    }
  }

  private _alertCampPack(ctx: CombatContext, src: EnemyEntity) {
    const enemies = ctx.spawner.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const ally = enemies[i];
      if (ally === src || ally.state !== "patrol" || ally.campId !== src.campId) continue;
      const dx = ally.x - src.x;
      const dy = ally.y - src.y;
      if (Math.abs(dx) > 125 || Math.abs(dy) > 125) continue;
      if (dx * dx + dy * dy <= 15625) {
        ally.state = "aggro";
        ally.alertTimer = 0.72;
        ally.aiTimer = Math.min(ally.aiTimer, 0.65 + Math.random() * 0.4);
      }
    }
  }

  private _enemyEffectiveAtk(e: EnemyEntity): number {
    const weaken = (e.weakenTime ?? 0) > 0 ? Math.max(0.5, 1 - (e.weakenPct ?? 0.2)) : 1.0;
    return Math.max(1, Math.round(e.atk * weaken));
  }

  /** Prism Knight Passive — Phản Chiếu Lăng Kính: +1 Quang Năng (max 5; hitting 5 refunds +15 Thể Lực). */
  private _gainKnightPrismStack(ctx: CombatContext, amount = 1) {
    const { player, vfx } = ctx;
    if (player.classId !== "prism_knight") return;
    const prev = player.knightPrismStacks ?? 0;
    const next = Math.min(5, prev + amount);
    player.knightPrismStacks = next;
    player.knightPrismTimer = 10.0;
    if (next === 5 && prev < 5) {
      player.stamina = Math.min(player.maxStamina, player.stamina + 15);
      vfx.spawnDamageText(player.x, player.y - 20, "✦ QUANG NĂNG 5/5! +15 TL", {
        crit: true,
        color: "#f5b942",
      });
    }
  }

  /** Prism Knight Passive Burst at 5 Quang Năng: [Prism] shockwave, -20% White Armor, 8% MaxHP Shield for self & nearby allies! */
  private _consumeKnightPrismBurst(ctx: CombatContext) {
    const { player, spawner, vfx } = ctx;
    if (player.classId !== "prism_knight" || (player.knightPrismStacks ?? 0) < 5) return;
    player.knightPrismStacks = 0;
    player.knightPrismTimer = 0;

    sfx.playExplosion();
    ctx.addShake(3.2);
    vfx.spawnLive("pixtel/rainbow-burst", {
      x: player.x,
      y: player.y - 6,
      priority: 5,
      maxLife: 0.52,
    });
    const shieldAmt = Math.max(8, Math.round(player.maxHp * 0.08));
    const fxSys = this._fx(ctx);
    fxSys.addShield(shieldAmt, 6.0, Math.max(shieldAmt, Math.round(player.maxHp * 0.24)));
    player.shieldHp = fxSys.shieldHp;
    player.shieldMaxHp = fxSys.shieldMaxHp;
    vfx.spawnDamageText(player.x, player.y - 22, `✦ PHẢN CHIẾU! +${shieldAmt} KHIÊN`, {
      crit: true,
      color: "#5ef2ff",
    });

    ctx.onCoopPartySupport?.({
      kind: "shield",
      x: player.x,
      y: player.y,
      radius: 130,
      amount: shieldAmt,
      duration: 6.0,
    });

    const waveBase = Math.max(8, Math.round(player.atk * 0.95 + player.def * 0.6));
    const snap = this._acquireEnemySnap(spawner.enemies);
    try {
      for (let i = 0; i < snap.length; i++) {
        const en = snap[i];
        if (en.hp <= 0) continue;
        const r = 68 + en.radius;
        const dx = en.x - player.x;
        const dy = en.y - player.y;
        if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
        const dSq = dx * dx + dy * dy;
        if (dSq <= r * r) {
          const d = Math.sqrt(dSq) || 1;
          this._damageShieldPct(ctx, en, 0.2, 20);
          this.damageEnemy(
            ctx,
            en,
            waveBase,
            false,
            "crit-gold",
            "prism",
            dx / d,
            dy / d,
            1.4,
            true,
            "skill"
          );
        }
      }
    } finally {
      this._releaseEnemySnap(snap);
    }
  }

  /** Chroma Mage Passive — Cộng Hưởng Sắc Độ: 2-element reaction explodes AoE, refunds +12 Ma Lực, +8 Overdrive, -0.5s [E] CD & +10% Move Speed 1.5s. */
  private _triggerMageResonancePassive(ctx: CombatContext, target: EnemyEntity) {
    const { player, spawner, vfx } = ctx;
    if (player.classId !== "chroma_mage") return;
    const mageRes = getClassResource("chroma_mage");
    player.stamina = Math.min(player.maxStamina, player.stamina + 12);
    player.overdrive = Math.min(100, player.overdrive + mageRes.overdriveGain.special);
    player.skillCd = Math.max(0, player.skillCd - 0.5);
    player.speedBuffTime = Math.max(player.speedBuffTime, 1.5);
    player.speedBuffPct = Math.max(player.speedBuffPct, 0.1);
    const pulseDmg = Math.max(5, Math.round((player.atk + (player.mag ?? 0)) * 0.45));
    vfx.spawnPooled("arcane-burst", { x: target.x, y: target.y - 6, scale: 0.78 });
    vfx.spawnDamageText(target.x, target.y - 22, "✦ CỘNG HƯỞNG (+12 ML · -0.5s E)", {
      color: "#3b9eff",
    });
    const tx = target.x;
    const ty = target.y;
    const snap = this._acquireEnemySnap(spawner.enemies);
    try {
      for (let i = 0; i < snap.length; i++) {
        const en = snap[i];
        if (en.hp <= 0) continue;
        const r = 44 + en.radius;
        const dx = en.x - tx;
        const dy = en.y - ty;
        if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
        if (dx * dx + dy * dy <= r * r) {
          this.damageEnemy(ctx, en, pulseDmg, false, "crit-gold", undefined, 0, 0, 0.4, true, "skill");
        }
      }
    } finally {
      this._releaseEnemySnap(snap);
    }
  }

  /** Bit Rogue Passive — Đột Kích Điểm Ảnh: apply Dấu Ấn Hư Không [Void] (max 3 stacks). */
  private _applyRogueVoidMark(ctx: CombatContext, e: EnemyEntity, stacks = 1) {
    if (e.hp <= 0 || stacks <= 0) return;
    const prev = e.voidMarkStacks ?? 0;
    const next = Math.min(3, prev + stacks);
    e.voidMarkStacks = next;
    e.voidMarkTimer = 6.0;
    if (next > prev) {
      ctx.vfx.spawnPooled("explode-void", { x: e.x, y: e.y - 8, scale: 0.45 });
    }
  }

  /** Bit Rogue N3 Execute: detonate all Dấu Ấn Hư Không stacks for % missing HP [Void] damage, refunding +15 Nội Năng (and +10 Overdrive at 3 stacks). */
  private _detonateRogueVoidMarks(ctx: CombatContext, e: EnemyEntity) {
    const { player, vfx } = ctx;
    const stacks = e.voidMarkStacks ?? 0;
    if (stacks <= 0 || e.hp <= 0) return;
    e.voidMarkStacks = 0;
    e.voidMarkTimer = 0;
    player.stamina = Math.min(player.maxStamina, player.stamina + 15);
    if (stacks >= 3) {
      const rogueRes = getClassResource("bit_rogue");
      player.overdrive = Math.min(100, player.overdrive + rogueRes.overdriveGain.special);
    }
    const missingHp = Math.max(0, e.maxHp - e.hp);
    const pctMissing = 0.045 * stacks;
    const minDmg = Math.max(6, Math.round(player.atk * 0.45 * stacks));
    const maxDmg = Math.max(minDmg, Math.round(player.atk * 1.45 * stacks));
    const rawExec = Math.max(minDmg, Math.min(maxDmg, Math.round(missingHp * pctMissing + player.atk * 0.35 * stacks)));
    vfx.spawnPooled("explode-void", { x: e.x, y: e.y - 6, scale: 0.96 });
    vfx.spawnGroundDecal?.(e.x, e.y, "void", stacks >= 3 ? 1.25 : 0.95);
    vfx.spawnImpactSparks?.(
      e.x,
      e.y - 6,
      Math.atan2(e.y - player.y, e.x - player.x),
      "#d56bff",
      stacks >= 3 ? 10 : 7
    );
    vfx.spawnDamageText(
      e.x,
      e.y - 22,
      stacks >= 3 ? `✦ KÍCH NỔ x3! +15 NN · +10% Q` : `✦ KÍCH NỔ x${stacks}! +15 NN`,
      {
        crit: true,
        color: "#d56bff",
      }
    );
    sfx.playExplosion();
    this.damageEnemy(ctx, e, rawExec, true, "explode-void", "void", 0, 0, 1.15, true, "heavy");
  }

  /** Pixel Tinker Passive — Mạch Quá Tải: heal 15% MaxHP & activate Overclock (+35% fire rate for 3s). */
  private _overclockTurret(ctx: CombatContext, t: TurretEntity) {
    const heal = Math.max(10, Math.round(t.maxHp * 0.15));
    t.hp = Math.min(t.maxHp, t.hp + heal);
    t.overclockTime = Math.max(t.overclockTime, 3.0);
    ctx.vfx.spawnPooled("heal-burst", { x: t.x, y: t.y - 6 });
    ctx.vfx.spawnDamageText(t.x, t.y - 14, "⚡ QUÁ TẢI +35%!", { color: "#44ee88" });
    sfx.playBlock();
  }

  /** Chroma Ranger Passive — Điểm Yếu Sắc Độ: 3 consecutive hits pop %MaxHP [Wind] dmg, +12 Tập Trung, +8 Overdrive & +15% ASPD (max 3 stacks). */
  private _onRangerMarkHit(ctx: CombatContext, e: EnemyEntity) {
    const { player, spawner, vfx } = ctx;
    if (player.classId !== "chroma_ranger" || e.hp <= 0) return;

    if (player.rangerMarkTargetUid !== e.uid) {
      if (player.rangerMarkTargetUid != null) {
        const prevUid = player.rangerMarkTargetUid;
        const enemies = spawner.enemies;
        for (let ei = 0; ei < enemies.length; ei++) {
          if (enemies[ei].uid === prevUid) {
            enemies[ei].rangerMarkStacks = 0;
            break;
          }
        }
      }
      player.rangerMarkTargetUid = e.uid;
      player.rangerMarkStacks = 1;
      e.rangerMarkStacks = 1;
      player.rangerMarkTimer = 5.0;
      return;
    }

    const next = (player.rangerMarkStacks ?? 0) + 1;
    player.rangerMarkTimer = 5.0;
    if (next < 3) {
      player.rangerMarkStacks = next;
      e.rangerMarkStacks = next;
      return;
    }

    // 3rd consecutive hit -> POP Điểm Yếu Sắc Độ!
    player.rangerMarkStacks = 0;
    e.rangerMarkStacks = 0;
    const rangerRes = getClassResource("chroma_ranger");
    player.stamina = Math.min(player.maxStamina, player.stamina + 12);
    player.overdrive = Math.min(100, player.overdrive + rangerRes.overdriveGain.special);
    player.rangerPassiveAspdStacks = Math.min(3, (player.rangerPassiveAspdStacks ?? 0) + 1);
    player.rangerPassiveAspdTimer = 3.0;

    const pctRate = e.isBoss ? 0.055 : 0.09;
    const minProc = Math.max(8, Math.round(player.atk * 1.15));
    const maxProc = Math.max(minProc, Math.round(player.atk * 3.8));
    const procDmg = Math.max(minProc, Math.min(maxProc, Math.round(e.maxHp * pctRate)));

    sfx.playWeakPointHit();
    vfx.spawnPooled("ranger-prism", { x: e.x, y: e.y - 6, scale: 0.9 });
    vfx.spawnDamageText(
      e.x,
      e.y - 22,
      `✦ ĐIỂM YẾU! +12 TT · +${(player.rangerPassiveAspdStacks ?? 1) * 15}% ASPD`,
      { crit: true, color: "#38e89e" }
    );
    this.damageEnemy(ctx, e, procDmg, true, "crit-gold", "wind", 0, 0, 1.2, true, "heavy", undefined, 85, true);
  }

  private _rollDamage(
    ctx: CombatContext,
    mult = 1,
    extraCrit = 0,
    isElemental = false,
    target?: EnemyEntity,
    isNormalOrCharge = false,
    extraCritDmgPct = 0
  ): { dmg: number; crit: boolean; counterUsed: boolean } {
    const { player, colorSys } = ctx;
    const buffMult = player.atkBuffTime > 0 ? 1 + (player.atkBuffPct || 0.3) : 1.0;
    const counterUsed = player.chromaCounterTimer > 0;
    const counterMult = counterUsed ? 1.35 : 1.0;
    const coatingBonus = player.coatingTime > 0 ? 20 : 0;
    const bloomBonus = player.chromaBloomBonusTime > 0 ? 15 : 0;
    const restoredPrismActive =
      player.hasRestoredPrismSurge && colorSys.isWorldPosRestored(player.x, player.y);
    const prismSurgeElem = restoredPrismActive ? 22 : 0;
    const prismSurgeAtkMult = restoredPrismActive ? 1.1 : 1.0;
    const bleachPenalty = player.bleachDebuffTime > 0 && isElemental ? -25 : 0;
    const elemMult = isElemental
      ? Math.max(0.65, 1 + ((player.elementBonus || 0) + coatingBonus + bloomBonus + prismSurgeElem + bleachPenalty) / 100)
      : 1.0;

    // Null Frost (+18% Normal/Charge DMG taken)
    const nullFrostMult = isNormalOrCharge && target && target.normalAmpTime > 0 ? 1.18 : 1.0;

    // Chroma-Walker Resonance when >= 8 Waypoints are awakened against World Boss!
    const resonanceMult =
      target?.isWorldBoss && colorSys.unlockedWaypoints.size >= 8 ? 1.2 : 1.0;
    // +10 Weapon bonus vs Bosses
    const wpnLv = ctx.inv.getWeaponEnhanceLevel();
    const bossSlayerMult = target?.isBoss && wpnLv >= 10 ? 1.2 : 1.0;

    const vulnCrit =
      (target && target.vulnTime > 0 ? 15 : 0) +
      (target && target.critVulnTime > 0 ? 15 : 0);
    const precisionCrit = player.classId === "chroma_ranger" ? Math.min(18, (player.precisionCombo ?? 0) * 3) : 0;
    const critChance =
      player.crit +
      extraCrit +
      vulnCrit +
      precisionCrit +
      (counterUsed ? 25 : 0) +
      (player.cloneTime > 0 ? 20 : 0) +
      (player.atkBuffTime > 0 ? (player.atkBuffCrit || 15) : 0);
    const crit = Math.random() * 100 < critChance;
    const basePower =
      player.atk +
      (player.mag ? (player.classId === "chroma_mage" ? player.mag : isElemental ? Math.round(player.mag * 0.65) : 0) : 0);
    const base =
      basePower *
      mult *
      buffMult *
      counterMult *
      elemMult *
      nullFrostMult *
      resonanceMult *
      bossSlayerMult *
      prismSurgeAtkMult *
      (0.94 + Math.random() * 0.12);
    const effCritMult = player.critMult + (extraCritDmgPct > 0 ? extraCritDmgPct / 100 : 0);

    return {
      dmg: Math.max(1, Math.round(crit ? base * effCritMult : base)),
      crit,
      counterUsed,
    };
  }

  /** Computes current time-based attack cadence snapshot for the active hero & weapon. */
  getPlayerAttackSnapshot(ctx: CombatContext) {
    const { player, inv } = ctx;
    const wpn = inv.getValidEquippedWeapon(player.classId);
    const wpnDef = wpn ? ITEMS[wpn.defId] : undefined;
    const precisionBonus = player.classId === "chroma_ranger" ? Math.min(0.3, (player.precisionCombo ?? 0) * 0.05) : 0;
    const rangerPassiveAspd =
      player.classId === "chroma_ranger" ? Math.min(0.45, (player.rangerPassiveAspdStacks ?? 0) * 0.15) : 0;
    const huntBonus = (player.chromaticHuntTime ?? 0) > 0 ? 0.3 : 0;
    const buffBonus = player.atkBuffTime > 0 ? 0.12 : 0;
    const quiverBonus = (player.quiverHasteTime ?? 0) > 0 ? 0.3 : 0;
    return computeAttackSpeedSnapshot({
      classId: player.classId,
      weaponDef: wpnDef,
      equipmentAttackSpeedBonusPct: player.aspdPct ?? 0,
      temporaryAttackSpeedBuff: precisionBonus + rangerPassiveAspd + huntBonus + buffBonus + quiverBonus,
      cloneActive: player.cloneTime > 0,
    });
  }

  /** Manual or auto reload [R] for Ranger crossbows / repeating weapons. */
  triggerRangerReload(ctx: CombatContext, silent = false): boolean {
    const { player } = ctx;
    if (player.classId !== "chroma_ranger") return false;
    const maxAmmo = player.rangerMaxAmmo ?? 0;
    if (maxAmmo <= 0) return false;
    if ((player.rangerReloadTimer ?? 0) > 0) return false;
    if ((player.rangerAmmo ?? 0) >= maxAmmo) return false;
    const baseDur = player.rangerReloadDuration ?? 0.8;
    const aspdPct = Math.max(-25, Math.min(150, player.aspdPct ?? 0));
    const aspdScale = 1 + (aspdPct / 100) * 0.45;
    const dur = Math.max(0.28, baseDur / Math.max(0.65, aspdScale));
    player.rangerReloadTimer = dur;
    sfx.playRangerReload();
    if (!silent) {
      ctx.vfx.spawnDamageText(player.x, player.y - 18, "NẠP NỎ...", { color: "#ffe066" });
    }
    return true;
  }

  /** Resolves bonus element from Totem Surge, Coating [4], +10 Prism Awakening, +5 8-Element Infusion, Innate Weapon Element, or Archetype Passives. */
  private _resolveWeaponElement(
    ctx: CombatContext,
    isHeavyOrFinisher: boolean,
    comboStep?: number
  ): ElementType | undefined {
    const { player, inv } = ctx;
    const wpn = inv.getValidEquippedWeapon(player.classId);
    const wpnDef = wpn ? ITEMS[wpn.defId] : undefined;
    const infused = wpn && wpn.enhanceLevel >= 5 ? wpn.infusedElement : undefined;
    if (player.totemSurgeTimer > 0 && player.totemSurgeElement) {
      return player.totemSurgeElement;
    }
    if (wpn && wpn.enhanceLevel >= 10 && isHeavyOrFinisher) {
      return "prism";
    }
    if (player.coatingTime > 0) {
      const next = INFUSABLE_ELEMENTS[player.elementIdx % INFUSABLE_ELEMENTS.length];
      player.elementIdx = (player.elementIdx + 1) % INFUSABLE_ELEMENTS.length;
      player.coatingElement = next;
      return next;
    }
    if (player.chromaCounterTimer > 0) {
      if (infused) return infused;
      if (wpnDef?.innateElement) return wpnDef.innateElement;
      return "volt";
    }
    if (isHeavyOrFinisher) {
      if (infused) return infused;
      if (wpnDef?.innateElement) return wpnDef.innateElement;
      if (player.hasVoidSiphon) return "void";
      if (player.hasQuakeImpact) return "quake";
      if (player.hasChromaBlessing) return "chroma";
    }
    if (comboStep === 1 && player.classId !== "chroma_ranger") {
      if (infused) return infused;
      if (wpnDef?.innateElement) return wpnDef.innateElement;
    }
    return undefined;
  }

  private _syncFacingFromAngle(player: PlayerEntity, ang: number) {
    const cx = Math.cos(ang);
    const sy = Math.sin(ang);
    player.facing = cx < 0 ? -1 : 1;
    if (Math.abs(cx) >= Math.abs(sy)) {
      player.facingDir = cx < 0 ? "left" : "right";
    } else {
      player.facingDir = sy < 0 ? "up" : "down";
    }
  }

  private _startAttackAnim(
    player: PlayerEntity,
    kind: HeroAttackKind,
    duration: number,
    ang: number,
    animState: "attack" | "skill_e" | "ult_q" = "attack",
    comboStep: 1 | 2 | 3 = 1,
    elem: ElementType | null = null,
    skillRecast = false
  ) {
    player.attackAnimKind = kind;
    player.attackAnimDuration = duration;
    player.attackAnimTime = duration;
    player.attackAnimAngle = ang;
    player.attackAnimState = animState;
    player.activeComboStep = comboStep;
    player.attackAnimElement = elem;
    player.skillRecastAnim = skillRecast;
    this._syncFacingFromAngle(player, ang);
  }

  private _toDirectionalVfx(
    ang: number,
    maxPitch = Math.PI * 0.48
  ): { flip: boolean; angle: number } {
    const cx = Math.cos(ang);
    const sy = Math.sin(ang);
    const flip = cx < 0;
    const raw = flip ? Math.atan2(-sy, -cx) : Math.atan2(sy, cx);
    const angle = Math.max(-maxPitch, Math.min(maxPitch, raw));
    return { flip, angle };
  }

  private _weaponOrigin(
    player: PlayerEntity,
    ang: number,
    reach = 12,
    ctx?: CombatContext
  ): { x: number; y: number } {
    let effectiveReach = reach;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    if (ctx) {
      let nearestFrontDistSq = 324; // 18 * 18
      const enemies = ctx.spawner.enemies;
      for (let ei = 0; ei < enemies.length; ei++) {
        const e = enemies[ei];
        if (e.hp <= 0) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        if (Math.abs(dx) >= 18 || Math.abs(dy) >= 18) continue;
        const dSq = dx * dx + dy * dy;
        if (dSq < nearestFrontDistSq && dx * cosA + dy * sinA >= -2) {
          nearestFrontDistSq = dSq;
        }
      }
      if (nearestFrontDistSq < 324) {
        effectiveReach = Math.min(reach, Math.max(0, Math.sqrt(nearestFrontDistSq) * 0.45));
      }
    }
    const targetX = player.x + cosA * effectiveReach;
    const targetY = player.y - 13 + sinA * effectiveReach * 0.72;
    if (ctx && ctx.world.getTileAtWorld(targetX, targetY) === 2) {
      for (let t = 0.75; t >= 0; t -= 0.25) {
        const cx = player.x + (targetX - player.x) * t;
        const cy = player.y + (targetY - player.y) * t;
        if (ctx.world.getTileAtWorld(cx, cy) !== 2) {
          return { x: cx, y: cy };
        }
      }
      return { x: player.x, y: player.y };
    }
    return {
      x: targetX,
      y: targetY,
    };
  }

  /** Triggered on normal LMB press: 3-step combo rhythm for all 5 Classes with FPS-independent cadence! */
  performPrimaryAttack(ctx: CombatContext) {
    const { player, vfx } = ctx;
    if (player.atkCd > 0) return;
    const nowTime = player.combatTime ?? 0;
    if (player.classId === "chroma_ranger" && (player.rangerReloadTimer ?? 0) > 0) return;

    const wpnInst = ctx.inv.getValidEquippedWeapon(player.classId);
    const wpnDef = wpnInst ? ITEMS[wpnInst.defId] : undefined;
    const rSpec = player.classId === "chroma_ranger" ? getRangerWeaponSpec(wpnDef) : null;
    if (player.classId === "chroma_ranger" && rSpec?.magazineSize && (player.rangerAmmo ?? 0) <= 0) {
      this.triggerRangerReload(ctx, false);
      return;
    }

    const aspdSnap = this.getPlayerAttackSnapshot(ctx);
    player.effectiveAttackInterval = aspdSnap.effectiveAttackInterval;
    player.nextAttackTime = scheduleNextAttackTime(nowTime, aspdSnap.effectiveAttackInterval, player.nextAttackTime);
    player.atkCd = remainingAttackCooldown(nowTime, player.nextAttackTime);

    const step = player.comboStep % 3;
    const comboStepNum = (step + 1) as 1 | 2 | 3;
    player.comboStep = (step + 1) % 3;
    player.comboTimer = 0.95;
    if (step === 2) {
      player.quickChargeTimer = 1.3; // Quick-Charge window unlocked after N3!
    }

    const isFinisher = step === 2;
    const bonusElem = this._resolveWeaponElement(ctx, isFinisher, step);
    const ang = player.aimAngle;

    // Exotic Mũ Lôi Đế: N3 finisher chains lightning to 3 targets!
    if (isFinisher && this._consumeExoticMod(player, "mod_chain_lightning", 1.6)) {
      this._triggerChainLightning(ctx, player.x + Math.cos(ang) * 24, player.y + Math.sin(ang) * 24, 0.52, 3);
    }

    // Unarmed Bare-Handed Punch Combo when no valid class Weapon is equipped
    if (!ctx.inv.hasValidEquippedWeapon(player.classId)) {
      const punchMults = [0.72, 0.85, 1.1];
      const punchKinds: HeroAttackKind[] = ["punch_1", "punch_2", "punch_3"];
      this._startAttackAnim(player, punchKinds[step], isFinisher ? 0.28 : 0.22, ang, "attack", comboStepNum, bonusElem ?? null);
      const wpPos = this._weaponOrigin(player, ang, 14, ctx);
      sfx.playPunch();
      vfx.spawnPooled(isFinisher ? "crit-gold" : "hit-cyan", {
        x: wpPos.x,
        y: wpPos.y,
        scale: isFinisher ? 0.88 : 0.75,
      });
      for (let i = 0; i < 4; i++) {
        const sp = 42 + i * 16;
        vfx.spawnPixelDot(
          wpPos.x,
          wpPos.y,
          Math.cos(ang) * sp + (Math.random() - 0.5) * 18,
          Math.sin(ang) * sp + (Math.random() - 0.5) * 18,
          isFinisher ? "#ffe066" : "#62c8f4",
          0.16,
          2
        );
      }
      this._meleeArcHit(
        ctx,
        player.x,
        player.y,
        ang,
        30,
        1.25,
        punchMults[step],
        "hit-cyan",
        bonusElem,
        isFinisher ? 1.25 : 0.8,
        isFinisher,
        isFinisher ? "heavy" : "light"
      );
      player.chromaCounterTimer = 0;
      return;
    }

    const equippedWpnId = ctx.inv.equipment.weapon?.defId ?? "";

    if (player.classId === "prism_knight") {
      const mults = [0.92, 1.05, 1.4];
      const radii = [40, 44, 58];
      const modIds = ["melee/sword-slash", "melee/double-slash", "melee/heavy-cleave"];
      const kinds: HeroAttackKind[] = ["slash_1", "slash_2", "cleave"];
      const durations = [0.28, 0.32, 0.38];
      const pals = [PAL.cyber, PAL.water, PAL.volt];
      const knightElem: ElementType | undefined = isFinisher ? (bonusElem ?? "quake") : bonusElem;

      const animKind = this._pickWeaponComboAnim(player.classId, equippedWpnId, step, kinds[step]);
      const animDur =
        animKind === "overhead_slam" ? 0.42 :
        animKind === "halberd_sweep" ? 0.36 :
        animKind === "iaido_draw" ? 0.34 : durations[step];
      this._startAttackAnim(player, animKind, animDur, ang, "attack", comboStepNum, knightElem ?? null);
      const dir = this._toDirectionalVfx(ang, isFinisher ? 0.32 : 0.72);
      const offX = Math.cos(ang) * (isFinisher ? 4 : 5);
      const offY = isFinisher ? 0 : -13 + Math.sin(ang) * 4;
      const vfxPal =
        animKind === "iaido_draw" ? PAL.candy :
        animKind === "overhead_slam" ? PAL.holy :
        animKind === "halberd_sweep" ? PAL.electric : pals[step];
      const vfxMod =
        animKind === "halberd_sweep" && step >= 1 ? "melee/spin-slash" :
        animKind === "overhead_slam" ? "melee/heavy-cleave" : modIds[step];

      vfx.spawnLive(vfxMod, {
        x: player.x + offX,
        y: player.y + offY,
        follow: player,
        offsetX: offX,
        offsetY: offY,
        angle: vfxMod === "melee/spin-slash" ? 0 : dir.angle,
        flip: dir.flip,
        startTime: vfxMod === "melee/heavy-cleave" ? 0.14 : 0,
        durationScale: 1.45,
        maxLife: isFinisher ? 0.52 : step === 1 ? 0.42 : 0.36,
        options: { palette: vfxPal, radius: radii[step] + (animKind === "halberd_sweep" ? 6 : 0) },
        priority: 3,
      });
      if (isFinisher || animKind === "overhead_slam") {
        // N3 Shield-Slam [Quake] shockwave cone!
        const slamX = player.x + Math.cos(ang) * 28;
        const slamY = player.y + Math.sin(ang) * 28;
        vfx.spawnPooled("ground-slam", {
          x: slamX,
          y: slamY,
          scale: isFinisher ? 0.85 : 0.78,
        });
        vfx.spawnGroundDecal?.(
          slamX,
          slamY,
          knightElem ? elementToGroundDecal(knightElem) : "quake",
          isFinisher ? 1.05 : 0.9
        );
      }
      sfx.playClassAttack(player.classId, step, isFinisher);
      const hadFiveStacks = (player.knightPrismStacks ?? 0) >= 5;
      const hitEnemies = this._meleeArcHit(
        ctx,
        player.x,
        player.y,
        ang,
        radii[step] + (animKind === "halberd_sweep" ? 6 : 0),
        animKind === "halberd_sweep" ? 1.75 : isFinisher ? 1.35 : 1.45,
        mults[step],
        knightElem ? ELEMENT_HIT_PRESET[knightElem] : "hit-cyan",
        knightElem,
        isFinisher ? 1.75 : 1.0,
        isFinisher,
        isFinisher ? "heavy" : "light"
      );
      if (isFinisher) {
        ctx.addShake(2.4);
        // N3 Tam Liên Trảm: shield-slam cone [Quake], 25% slow 1.5s + high Aggro/Taunt!
        for (const en of hitEnemies) {
          if (en.hp <= 0) continue;
          en.slowTime = Math.max(en.slowTime, 1.5);
          en.slowPct = Math.max(en.slowPct ?? 0, 0.25);
          en.tauntTargetId = "__host__";
          en.tauntTime = Math.max(en.tauntTime ?? 0, 3.0);
          en.aggroTargetId = "__host__";
          en.aggroLockTimer = Math.max(en.aggroLockTimer ?? 0, 3.0);
        }
      }
      if (hitEnemies.length > 0) {
        if (hadFiveStacks) {
          this._consumeKnightPrismBurst(ctx);
        } else {
          this._gainKnightPrismStack(ctx, 1);
        }
      }
      player.chromaCounterTimer = 0;
      return;
    }

    if (player.classId === "chroma_mage") {
      const castKinds: HeroAttackKind[] = ["cast_1", "cast_2", "cast_3"];
      const animKind = this._pickWeaponComboAnim(player.classId, equippedWpnId, step, castKinds[step]);
      // Ngũ Sắc Luân Chuyển: strictly rotates Hỏa -> Băng -> Lôi (totem/coating/+10 finisher can override)
      const overrideElem: ElementType | undefined =
        player.totemSurgeTimer > 0 && player.totemSurgeElement
          ? player.totemSurgeElement
          : ctx.inv.getWeaponEnhanceLevel() >= 10 && isFinisher
            ? "prism"
            : player.coatingTime > 0
              ? bonusElem
              : undefined;
      const elem: ElementType =
        overrideElem ?? MAGE_ELEMENT_CYCLE[player.elementIdx % MAGE_ELEMENT_CYCLE.length];
      player.elementIdx = (player.elementIdx + 1) % MAGE_ELEMENT_CYCLE.length;
      this._startAttackAnim(player, animKind, isFinisher ? 0.32 : 0.25, ang, "attack", comboStepNum, elem);
      const wpPos = this._weaponOrigin(player, ang, 14, ctx);
      const preset =
        elem === "fire" || elem === "quake"
          ? "proj-fireball"
          : elem === "ice" || elem === "wind"
            ? "proj-icelance"
            : elem === "volt" || elem === "prism" || elem === "chroma"
              ? "proj-amber"
              : elem === "void"
                ? "proj-void"
                : "proj-poison";
      const { dmg, crit } = this._rollDamage(ctx, isFinisher ? 1.08 : 0.86, 0, true, undefined, true);
      sfx.playClassAttack(player.classId, step, isFinisher);
      vfx.spawnPooled(ELEMENT_HIT_PRESET[elem], {
        x: wpPos.x,
        y: wpPos.y,
        scale: animKind === "orb_levitate" || animKind === "staff_whirl" ? 0.78 : 0.58,
      });
      this._spawnPlayerProj(ctx, {
        x: wpPos.x,
        y: wpPos.y,
        angle: ang,
        speed: isFinisher ? 245 : 225,
        radius: isFinisher ? 7 : 6,
        damage: dmg,
        crit,
        pierce: isFinisher ? 1 : 0,
        maxLife: 1.05,
        preset,
        element: elem,
        hitPreset: ELEMENT_HIT_PRESET[elem],
        poiseMult: isFinisher ? 1.4 : 1.0,
        hitStyle: isFinisher ? "heavy" : "light",
        isFinisher,
        chainBounceCount: elem === "volt" ? 1 : 0,
        chainBounceMult: elem === "volt" ? 0.45 : undefined,
        chainBounceRadius: elem === "volt" ? 78 : undefined,
      });
      player.chromaCounterTimer = 0;
      return;
    }

    if (player.classId === "bit_rogue") {
      sfx.playClassAttack(player.classId, step, isFinisher);
      const rogueElem: ElementType | undefined = isFinisher ? (bonusElem ?? "wind") : bonusElem;
      const defaultKind: HeroAttackKind = isFinisher ? "spin" : step === 0 ? "flurry_1" : "flurry_2";
      const animKind = this._pickWeaponComboAnim(player.classId, equippedWpnId, step, defaultKind);
      const finisherToken = isFinisher ? { refunded: false } : undefined;
      if (isFinisher && animKind !== "chakram_throw") {
        this._startAttackAnim(player, animKind, 0.30, ang, "attack", comboStepNum, rogueElem ?? "wind");
        vfx.spawnLive("melee/spin-slash", {
          x: player.x,
          y: player.y - 11,
          follow: player,
          offsetX: 0,
          offsetY: -11,
          angle: 0,
          flip: Math.cos(ang) < 0,
          durationScale: 1.45,
          maxLife: 0.42,
          options: { palette: animKind === "dual_cross_slash" ? PAL.cyber : PAL.neon },
          priority: 2,
        });
      } else {
        this._startAttackAnim(player, animKind, animKind === "dual_cross_slash" ? 0.26 : 0.22, ang, "attack", comboStepNum, rogueElem ?? null);
        const dir = this._toDirectionalVfx(ang, 0.72);
        const offX = Math.cos(ang) * 5;
        const offY = -13 + Math.sin(ang) * 4;
        vfx.spawnLive(animKind === "dual_cross_slash" ? "melee/double-slash" : "melee/dagger-flurry", {
          x: player.x + offX,
          y: player.y + offY,
          follow: player,
          offsetX: offX,
          offsetY: offY,
          angle: dir.angle,
          flip: dir.flip,
          startTime: step === 1 ? 0.11 : 0,
          durationScale: 1.9,
          maxLife: 0.26,
          options: { palette: animKind === "chakram_throw" ? PAL.ice : PAL.neon },
          priority: 2,
        });
        if (animKind === "chakram_throw") {
          const wpPos = this._weaponOrigin(player, ang, 14, ctx);
          const { dmg, crit } = this._rollDamage(ctx, isFinisher ? 0.85 : 0.62, 6, true, undefined, true);
          this._spawnPlayerProj(ctx, {
            x: wpPos.x,
            y: wpPos.y,
            angle: ang,
            speed: 260,
            radius: 6,
            damage: dmg,
            crit,
            pierce: 2,
            maxLife: 0.52,
            preset: "proj-shuriken",
            element: rogueElem ?? "wind",
            hitPreset: ELEMENT_HIT_PRESET[rogueElem ?? "wind"],
            poiseMult: 0.85,
            hitStyle: isFinisher ? "heavy" : "light",
            isFinisher,
            finisherToken,
          });
        }
      }
      const hitEnemies = this._meleeArcHit(
        ctx,
        player.x,
        player.y,
        ang,
        isFinisher ? 46 : 36,
        isFinisher ? Math.PI : 1.45,
        isFinisher ? 1.48 : step === 1 ? 1.12 : 1.0,
        rogueElem ? ELEMENT_HIT_PRESET[rogueElem] : "hit-gold",
        rogueElem,
        isFinisher ? 1.35 : 1.0,
        isFinisher,
        isFinisher ? "heavy" : "light",
        finisherToken
      );

      // Vũ Điệu Phân Thân [Q]: 2 Shadow Clones synchronize melee slashes (40% dmg each) & rapidly build Void Marks!
      if (player.cloneTime > 0) {
        const flankAngles = [ang + Math.PI * 0.5, ang - Math.PI * 0.5];
        for (let ci = 0; ci < 2; ci++) {
          const fa = flankAngles[ci];
          const mirrorX = player.x + Math.cos(ang) * 20 + Math.cos(fa) * 14;
          const mirrorY = player.y + Math.sin(ang) * 20 + Math.sin(fa) * 10;
          const mDir = this._toDirectionalVfx(ang + Math.PI, 0.72);
          vfx.spawnLive(isFinisher ? "melee/spin-slash" : "melee/double-slash", {
            x: mirrorX,
            y: mirrorY - 12,
            angle: isFinisher ? 0 : mDir.angle,
            flip: mDir.flip,
            durationScale: 1.7,
            maxLife: isFinisher ? 0.34 : 0.24,
            options: { palette: ci === 0 ? PAL.cyber : PAL.neon, radius: isFinisher ? 44 : 34 },
            priority: 3,
          });
          const cloneHits = this._meleeArcHit(
            ctx,
            player.x,
            player.y,
            ang,
            isFinisher ? 48 : 38,
            isFinisher ? Math.PI : 1.45,
            0.4,
            "hit-gold",
            rogueElem,
            0.55,
            false,
            isFinisher ? "heavy" : "light",
            undefined,
            true
          );
          for (const ce of cloneHits) {
            this._applyRogueVoidMark(ctx, ce, 1);
          }
        }
        const echoPos = this._weaponOrigin(player, ang, 16, ctx);
        vfx.spawnPooled("crit-gold", { x: echoPos.x, y: echoPos.y, scale: 0.78 });
      }

      // Song Đao Liên Vũ N3 (360° [Wind]): detonate all Dấu Ấn Hư Không stacks for % missing HP execute!
      if (isFinisher) {
        for (const en of hitEnemies) {
          if (en.hp > 0 && (en.voidMarkStacks ?? 0) > 0) {
            this._detonateRogueVoidMarks(ctx, en);
          }
        }
      }
      player.chromaCounterTimer = 0;
      return;
    }

    if (player.classId === "pixel_tinker") {
      const defaultKind: HeroAttackKind = isFinisher ? "shoot_heavy" : "shoot";
      const animKind = this._pickWeaponComboAnim(player.classId, equippedWpnId, step, defaultKind);
      // Súng Mạch Hạt: medium-range [Volt] bolt, bounces to 1 nearest enemy (50% dmg) & overclocks own turrets!
      const tinkerElem: ElementType = bonusElem ?? "volt";
      this._startAttackAnim(
        player,
        animKind,
        isFinisher || animKind === "recoil_barrage" ? 0.28 : 0.20,
        ang,
        "attack",
        comboStepNum,
        tinkerElem
      );
      const wpPos = this._weaponOrigin(player, ang, 14, ctx);
      sfx.playClassAttack(player.classId, step, isFinisher);
      vfx.spawnPooled("muzzle-pistol", {
        x: wpPos.x,
        y: wpPos.y,
        angle: ang,
      });
      if (isFinisher || animKind === "recoil_barrage") {
        ctx.addShake(isFinisher ? 1.8 : 1.6);
      }
      const { dmg, crit } = this._rollDamage(ctx, isFinisher ? 1.18 : 0.94, 0, true, undefined, true);
      this._spawnPlayerProj(ctx, {
        x: wpPos.x,
        y: wpPos.y,
        angle: ang,
        speed: isFinisher ? 295 : 272,
        radius: isFinisher ? 7 : 5,
        damage: dmg,
        crit,
        pierce: isFinisher ? 1 : 0,
        maxLife: 0.85,
        preset: "proj-laser",
        element: tinkerElem,
        hitPreset: "zap-hit",
        canOverclockTurret: true,
        chainBounceCount: 1,
        chainBounceMult: 0.5,
        chainBounceRadius: 92,
        poiseMult: isFinisher ? 1.35 : 1.0,
        hitStyle: isFinisher ? "heavy" : "light",
        isFinisher,
      });
      player.chromaCounterTimer = 0;
      return;
    }

    if (player.classId === "chroma_ranger") {
      const spec = rSpec ?? {
        family: "bow" as const,
        subtype: "shortbow" as const,
        attackSpeedMult: 1.48,
        damageMult: 0.78,
        critBonus: 4,
        critDmgBonus: 8,
        armorPenPct: 5,
        projectileSpeed: 285,
        range: 195,
        projectileColor: "#44ee88",
        trailColor: "#b8ffcf",
      };
      const isCrossbow = spec.family === "crossbow";
      const quickBuff = (player.quickstepBuffTime ?? 0) > 0;
      const twinShotActive = Boolean(player.rangerTwinShotReady);
      if (quickBuff) player.quickstepBuffTime = 0;
      if (twinShotActive) player.rangerTwinShotReady = false;
      const huntActive = (player.chromaticHuntTime ?? 0) > 0;

      // Consume bolt if weapon uses magazine
      if (isCrossbow && spec.magazineSize && spec.magazineSize > 0) {
        player.rangerAmmo = Math.max(0, (player.rangerAmmo ?? spec.magazineSize) - 1);
      }

      const defaultKind: HeroAttackKind = isCrossbow ? "crossbow_snap" : "bow_quick_shot";
      const animKind = this._pickWeaponComboAnim(player.classId, equippedWpnId, step, defaultKind);
      const elem: ElementType | undefined =
        bonusElem ?? spec.element ?? wpnDef?.innateElement ?? (huntActive ? "prism" : undefined);
      const rangerAnimDur = huntActive
        ? Math.max(0.20, aspdSnap.attackAnimDuration / 1.3)
        : Math.max(0.20, aspdSnap.attackAnimDuration);
      this._startAttackAnim(player, animKind, rangerAnimDur, ang, "attack", comboStepNum, elem ?? "wind");

      const wpPos = this._weaponOrigin(player, ang, 14, ctx);
      const speedMult = 1 + (player.projSpeedPct ?? 0) / 100;
      const rangeMult = (1 + (player.rangePct ?? 0) / 100) * (huntActive ? 1.15 : 1.0);
      const projDmgMult = 1 + (player.projDmgPct ?? 0) / 100;
      const projSpeed = Math.round(spec.projectileSpeed * speedMult);
      const maxLife = Math.max(0.32, (spec.range * rangeMult) / Math.max(80, projSpeed));

      const dmgMult =
        spec.damageMult *
        projDmgMult *
        (isFinisher ? 1.15 : 1.0) *
        (quickBuff && !twinShotActive ? 1.35 : 1.0);
      const extraCrit = (spec.critBonus ?? 0) + (quickBuff ? 45 : 0);
      const totalArmorPen = Math.min(
        85,
        (player.armorPenPct ?? 0) + (spec.armorPenPct ?? 0) + (huntActive ? 20 : 0) + (quickBuff ? 15 : 0)
      );

      const baseCount =
        spec.subtype === "repeating_crossbow"
          ? (spec.burstCount ?? 2)
          : spec.subtype === "recurve_bow" && (isFinisher || quickBuff)
            ? 2
            : 1;
      const shootCount = twinShotActive ? Math.max(2, baseCount) : baseCount;
      const spreadAngles =
        twinShotActive && shootCount === 2
          ? [0, 0]
          : shootCount === 2
            ? [-0.055, 0.055]
            : [0];
      const comboToken = { hit: false, penalized: false };
      const shatterMult =
        spec.subtype === "heavy_crossbow"
          ? 0.58
          : spec.subtype === "precision_crossbow"
            ? 0.36
            : undefined;

      let anyCrit = false;
      for (let si = 0; si < spreadAngles.length; si++) {
        const offsetAng = spreadAngles[si];
        const shotAng = ang + offsetAng;
        const perMult = twinShotActive ? dmgMult * 0.78 : shootCount > 1 ? dmgMult * 0.68 : dmgMult;
        const { dmg, crit } = this._rollDamage(ctx, perMult, extraCrit, !!elem, undefined, true);
        if (crit) anyCrit = true;
        // Song Tiễn staggers the 2nd arrow slightly behind the 1st along the shot axis so BOTH connect cleanly!
        const staggerBack = twinShotActive && si === 1 ? -9 : 0;
        this._spawnPlayerProj(ctx, {
          x: wpPos.x + Math.cos(shotAng) * staggerBack,
          y: wpPos.y + Math.sin(shotAng) * staggerBack,
          angle: shotAng,
          speed: projSpeed,
          radius: isCrossbow ? 5 : 4,
          damage: dmg,
          crit,
          pierce: (spec.pierceCount ?? 0) + (huntActive ? 1 : 0),
          maxLife,
          preset: isCrossbow ? "proj-bolt" : elem === "fire" ? "proj-fire" : elem === "ice" ? "proj-ice" : elem === "volt" ? "proj-laser" : "proj-wind",
          element: elem,
          hitPreset: crit ? "crit-gold" : elem ? ELEMENT_HIT_PRESET[elem] : "hit-cyan",
          poiseMult: isCrossbow ? 1.25 : 0.9,
          hitStyle: isFinisher || quickBuff || twinShotActive ? "heavy" : "light",
          isFinisher,
          armorPenPct: totalArmorPen,
          pierceFalloff: 0.85,
          weakPointBonusMult: spec.subtype === "precision_crossbow" || spec.subtype === "longbow" ? 1.42 : 1.32,
          canMissCombo: true,
          comboToken,
          shatterMult,
          isBolt: isCrossbow,
          isRangerMarkShot: true,
          knockbackCloseRange: twinShotActive ? 68 : undefined,
          arrowColor: twinShotActive ? "#ffe066" : (spec.projectileColor ?? (isCrossbow ? "#ffe066" : "#38e89e")),
          arrowTrailColor: spec.trailColor ?? "#ffffff",
        });
      }

      // Săn Mồi Sắc Độ [Q]: every basic shot fires 1 extra homing spirit arrow seeking nearby targets!
      if (huntActive) {
        const echo = this._rollDamage(ctx, spec.damageMult * 0.45 * projDmgMult, 15, true, undefined, true);
        this._spawnPlayerProj(ctx, {
          x: wpPos.x,
          y: wpPos.y,
          angle: ang + (step % 2 === 0 ? 0.16 : -0.16),
          speed: projSpeed * 1.12,
          radius: 4,
          damage: echo.dmg,
          crit: echo.crit,
          pierce: 0,
          maxLife: maxLife * 1.05,
          preset: "proj-prism",
          element: bonusElem ?? "prism",
          hitPreset: "crit-gold",
          homing: true,
          poiseMult: 0.9,
          hitStyle: "light",
          armorPenPct: Math.min(85, totalArmorPen),
          weakPointBonusMult: 1.35,
          isBolt: isCrossbow,
          isRangerMarkShot: true,
          arrowColor: "#ff66d8",
          arrowTrailColor: "#5ef2ff",
        });
      }

      sfx.playRangerWeaponFire(isCrossbow, spec.subtype, anyCrit);
      vfx.spawnPixelDot(
        wpPos.x,
        wpPos.y,
        Math.cos(ang) * 70,
        Math.sin(ang) * 70,
        spec.projectileColor ?? "#38e89e",
        0.16,
        2
      );
      if (isCrossbow && spec.magazineSize && (player.rangerAmmo ?? 0) <= 0) {
        this.triggerRangerReload(ctx, true);
      }
      player.chromaCounterTimer = 0;
    }
  }

  /**
   * Resolves weapon-family specific normal-attack animations while keeping
   * starter class weapons on their signature classic combo poses.
   */
  private _pickWeaponComboAnim(
    classId: PlayerEntity["classId"],
    wpnId: string,
    step: number,
    fallback: HeroAttackKind
  ): HeroAttackKind {
    if (!wpnId) return fallback;
    if (classId === "prism_knight") {
      if (wpnId === "sea_wpn_spring_katana" || wpnId === "hid_craft_prism_blade" || wpnId === "wpn_chroma_sovereign") {
        return step === 2 ? "iaido_draw" : fallback;
      }
      if (
        wpnId === "wpn_prism_halberd" ||
        wpnId === "wpn_warden_cleaver" ||
        wpnId === "exo_wpn_thunder_halberd" ||
        wpnId === "wpn_void_scythe"
      ) {
        return step >= 1 ? "halberd_sweep" : fallback;
      }
      if (wpnId === "wpn_quake_maul" || wpnId === "exo_wpn_blood_greatsword" || wpnId === "hid_boss_eraser_edge") {
        return step === 2 ? "overhead_slam" : fallback;
      }
      if (wpnId === "b1_wpn_refract_lance") {
        return step >= 1 ? "b1_lance_refract" : fallback;
      }
    } else if (classId === "chroma_mage") {
      if (
        wpnId === "exo_wpn_blackhole_orb" ||
        wpnId === "wpn_astral_scepter" ||
        wpnId === "hid_craft_nebula_staff" ||
        wpnId === "sea_wpn_winter_staff"
      ) {
        return step === 2 ? "orb_levitate" : fallback;
      }
      if (wpnId === "exo_wpn_phoenix_rod" || wpnId === "wpn_amber_staff") {
        return step >= 1 ? "staff_whirl" : fallback;
      }
      if (wpnId === "b1_wpn_tempest_astrolabe") {
        return step >= 1 ? "b1_astrolabe_cast" : fallback;
      }
    } else if (classId === "bit_rogue") {
      if (wpnId === "exo_wpn_phantom_boomerang") {
        return "chakram_throw";
      }
      if (
        wpnId === "exo_wpn_venom_claws" ||
        wpnId === "sea_wpn_summer_blades" ||
        wpnId === "wpn_quantum_blades" ||
        wpnId === "hid_craft_eclipse_fangs"
      ) {
        return step === 1 ? "dual_cross_slash" : fallback;
      }
    } else if (classId === "pixel_tinker") {
      if (
        wpnId === "exo_wpn_rocket_barrage" ||
        wpnId === "exo_wpn_tesla_coilgun" ||
        wpnId === "sea_wpn_eclipse_cannon" ||
        wpnId === "hid_craft_nova_railgun" ||
        wpnId === "wpn_singularity_cannon"
      ) {
        return step === 2 ? "recoil_barrage" : fallback;
      }
      if (wpnId === "b1_wpn_chrono_disruptor") {
        return step === 2 ? "b1_chrono_recoil" : fallback;
      }
    } else if (classId === "chroma_ranger") {
      const def = ITEMS[wpnId];
      const st = def?.rangerSpec?.subtype;
      if (st === "longbow") return "bow_long_pierce";
      if (st === "recurve_bow") return step === 2 ? "bow_recurve_volley" : "bow_quick_shot";
      if (st === "elemental_bow") return "bow_elem_shot";
      if (st === "heavy_crossbow") return "crossbow_heavy_bolt";
      if (st === "precision_crossbow") return "crossbow_deadeye";
      if (st === "repeating_crossbow") return "crossbow_repeater";
      if (st === "light_crossbow") return "crossbow_snap";
      return "bow_quick_shot";
    }
    return fallback;
  }

  /**
   * Triggered when player holds LMB >= threshold and releases.
   * Supports `justCharge` (perfect release window -> bonus DMG, Stamina refund & heavy Poise Break!)
   * and `tectonicChargeBonus` (+35% DMG after Tectonic Shatter!).
   */
  performChargedAttack(ctx: CombatContext, justCharge = false) {
    const { player, vfx } = ctx;
    if (player.classId === "chroma_ranger") {
      if ((player.rangerReloadTimer ?? 0) > 0) return;
      const eqWpn = ctx.inv.getValidEquippedWeapon(player.classId);
      const eqWpnDef = eqWpn ? ITEMS[eqWpn.defId] : undefined;
      const eqSpec = getRangerWeaponSpec(eqWpnDef);
      if (eqSpec?.family === "crossbow" && eqSpec.magazineSize && eqSpec.magazineSize > 0 && (player.rangerAmmo ?? 0) <= 0) {
        this.triggerRangerReload(ctx, false);
        return;
      }
    }
    const res = getClassResource(player.classId);
    const stamCost = computeEffectiveResourceCost(res.costs.charge, player.staminaCostPct);

    if (player.stamina < stamCost) {
      this._notifyInsufficientResource(ctx, stamCost, "Tụ Lực");
      this.performPrimaryAttack(ctx);
      return;
    }

    const netCost = justCharge ? Math.max(4, stamCost - 6) : stamCost;
    player.stamina = Math.max(0, player.stamina - netCost);
    player.staminaRegenDelay = res.regenDelay;
    const nowTime = player.combatTime ?? 0;
    const chgSnap = this.getPlayerAttackSnapshot(ctx);
    const chgInterval = Math.max(0.28, chgSnap.effectiveAttackInterval * 1.15);
    player.effectiveAttackInterval = chgInterval;
    player.nextAttackTime = scheduleNextAttackTime(nowTime, chgInterval);
    player.atkCd = remainingAttackCooldown(nowTime, player.nextAttackTime);
    player.quickChargeTimer = 0;

    const tectonicMult = player.tectonicChargeBonus ? 1.35 : 1.0;
    player.tectonicChargeBonus = false;

    const justMult = (justCharge ? 1.26 : 1.0) * tectonicMult;
    const hasSolarCharm = Boolean(player.exoticMods?.has("mod_summer_solar_burn"));
    const poiseMult = (justCharge ? 2.5 : 1.85) + (hasSolarCharm ? 0.3 : 0);
    const bonusElem = this._resolveWeaponElement(ctx, true) ?? (hasSolarCharm ? "fire" : undefined);

    const ang = player.aimAngle;
    this._syncFacingFromAngle(player, ang);
    if (ctx.inv.hasValidEquippedWeapon(player.classId)) {
      sfx.playClassCharge(player.classId, justCharge);
    } else {
      sfx.playChargeRelease();
    }
    ctx.addShake(justCharge ? 4.4 : 3.2);
    if (justCharge) {
      ctx.addHitstop(0.055);
      vfx.spawnDamageText(player.x, player.y - 18, "JUST CHARGE!", {
        crit: true,
        color: "#ffe066",
      });
      ctx.onJustCharge?.();
    }

    // Unarmed Bare-Handed Charged Uppercut when no valid class Weapon is equipped
    if (!ctx.inv.hasValidEquippedWeapon(player.classId)) {
      this._startAttackAnim(player, "uppercut", 0.34, ang, "attack", 3, bonusElem ?? null);
      const wpPos = this._weaponOrigin(player, ang, 14, ctx);
      sfx.playPunch();
      vfx.spawnPooled("crit-gold", {
        x: wpPos.x,
        y: wpPos.y,
        scale: 0.95,
      });
      for (let i = 0; i < 6; i++) {
        vfx.spawnPixelDot(
          wpPos.x + (Math.random() - 0.5) * 6,
          wpPos.y,
          Math.cos(ang) * (25 + Math.random() * 25),
          -55 - Math.random() * 35,
          "#ffe066",
          0.26,
          2
        );
      }
      this._meleeArcHit(
        ctx,
        player.x,
        player.y,
        ang,
        36,
        1.45,
        1.55 * justMult,
        "hit-cyan",
        bonusElem,
        poiseMult,
        true,
        "heavy"
      );
      player.chromaCounterTimer = 0;
      return;
    }

    if (player.classId === "prism_knight") {
      const slamElem: ElementType = bonusElem ?? "prism";
      this._startAttackAnim(player, "overhead_slam", 0.44, ang, "attack", 3, slamElem);
      // Thánh Kiếm Phá Địa: targeted leap slam to cursor/target position!
      const tgt = this._resolveZoneTarget(ctx, ang, 115, 58);
      const ldx = tgt.x - player.x;
      const ldy = tgt.y - player.y;
      const lDistSq = ldx * ldx + ldy * ldy;
      if (lDistSq > 16) {
        const lDist = Math.sqrt(lDistSq);
        const steps = Math.max(1, Math.ceil(lDist / 14));
        for (let s = 0; s < steps; s++) {
          ctx.world.moveWithCollision(player, ldx / steps, ldy / steps, player.radius);
        }
      }
      player.invuln = Math.max(player.invuln, 0.3);
      sfx.playExplosion();
      ctx.addShake(justCharge ? 5.2 : 4.0);
      const dir = this._toDirectionalVfx(ang, 0.45);
      const offX = Math.cos(ang) * 8;
      const offY = -10 + Math.sin(ang) * 4;
      const sx = player.x + Math.cos(ang) * 16;
      const sy = player.y + Math.sin(ang) * 16;
      vfx.spawnLive("melee/heavy-cleave", {
        x: player.x + offX,
        y: player.y + offY,
        follow: player,
        offsetX: offX,
        offsetY: offY,
        angle: dir.angle,
        flip: dir.flip,
        startTime: 0.06,
        durationScale: 1.35,
        maxLife: 0.46,
        options: { palette: justCharge ? PAL.gold : PAL.holy, radius: 68 },
        priority: 4,
      });
      vfx.spawnPooled("ground-slam", {
        x: sx,
        y: sy,
        scale: justCharge ? 1.25 : 1.0,
      });
      vfx.spawnGroundDecal?.(sx, sy, elementToGroundDecal(slamElem), justCharge ? 1.3 : 1.05);
      vfx.spawnLive("holy/smite", {
        x: sx,
        y: sy,
        priority: 5,
        maxLife: 0.55,
        options: { palette: justCharge ? PAL.gold : PAL.cyber },
      });
      const hadFiveStacks = (player.knightPrismStacks ?? 0) >= 5;
      const hitEnemies = this._meleeArcHit(
        ctx,
        sx,
        sy,
        ang,
        68,
        Math.PI,
        1.85 * justMult,
        ELEMENT_HIT_PRESET[slamElem],
        slamElem,
        poiseMult * 1.65,
        true,
        "heavy"
      );
      for (const en of hitEnemies) {
        if (en.hp <= 0) continue;
        // 0.8s airborne knock-up + strong Boss shield shred
        en.stunTime = Math.max(en.stunTime, 0.8);
        en.airborneTime = Math.max(en.airborneTime ?? 0, 0.8);
        this._damageShieldPct(ctx, en, 0.22, 35);
      }
      if (hitEnemies.length > 0) {
        if (hadFiveStacks) this._consumeKnightPrismBurst(ctx);
        else this._gainKnightPrismStack(ctx, 1);
      }
      player.chromaCounterTimer = 0;
      return;
    }

    if (player.classId === "chroma_mage") {
      this._startAttackAnim(player, "cast_heavy", 0.32, ang, "attack", 3, bonusElem ?? "prism");
      const wpPos = this._weaponOrigin(player, ang, 14, ctx);
      vfx.spawnPooled("crit-gold", { x: wpPos.x, y: wpPos.y, scale: 0.72 });
      // Tam Nguyên Hội Tụ: fires Hỏa – Băng – Gió (+Prism on Just-Charge) along straight line, spreading existing elemental aura!
      const count = justCharge ? 4 : 3;
      const volleyElems: ElementType[] = ["fire", "ice", "wind", "prism"];
      const presets = ["proj-fireball", "proj-icelance", "proj-wind", "proj-amber"];
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      for (let i = 0; i < count; i++) {
        const backOff = i * 9;
        const elem: ElementType =
          ctx.inv.getWeaponEnhanceLevel() >= 10 && i === 2 ? "prism" : volleyElems[i % volleyElems.length];
        const { dmg, crit } = this._rollDamage(ctx, 0.62 * justMult, justCharge ? 12 : 0, true, undefined, true);
        this._spawnPlayerProj(ctx, {
          x: player.x + cosA * Math.max(4, 14 - backOff),
          y: player.y - 6 + sinA * Math.max(4, 14 - backOff),
          angle: ang,
          speed: 268 - i * 10,
          radius: 6,
          damage: dmg,
          crit,
          pierce: 2,
          maxLife: 1.08,
          preset: presets[i % presets.length],
          element: elem,
          hitPreset: ELEMENT_HIT_PRESET[elem],
          poiseMult: 1.5,
          hitStyle: "heavy",
          spreadExistingElementRadius: 72,
        });
      }
      player.chromaCounterTimer = 0;
      return;
    }

    if (player.classId === "bit_rogue") {
      const fanElem: ElementType = bonusElem ?? "wind";
      this._startAttackAnim(player, "spin", 0.28, ang, "attack", 3, fanElem);
      // Slight tactical backstep on Phi Tiêu Điểm Ảnh
      player.dashing = 0.08;
      player.dashVx = -Math.cos(ang) * 145;
      player.dashVy = -Math.sin(ang) * 145;
      const dir = this._toDirectionalVfx(ang, 0.72);
      const offX = Math.cos(ang) * 5;
      const offY = -13 + Math.sin(ang) * 4;
      vfx.spawnLive("melee/double-slash", {
        x: player.x + offX,
        y: player.y + offY,
        follow: player,
        offsetX: offX,
        offsetY: offY,
        angle: dir.angle,
        flip: dir.flip,
        durationScale: 1.8,
        maxLife: 0.32,
        options: { palette: PAL.neon },
        priority: 3,
      });
      const wpPos = this._weaponOrigin(player, ang, 11, ctx);
      for (let i = -2; i <= 2; i++) {
        const { dmg, crit } = this._rollDamage(ctx, 0.88 * justMult, 16, true, undefined, true);
        this._spawnPlayerProj(ctx, {
          x: wpPos.x,
          y: wpPos.y,
          angle: ang + i * 0.14,
          speed: 285,
          radius: 5,
          damage: dmg,
          crit,
          pierce: 4,
          maxLife: 1.28,
          preset: "proj-shuriken",
          element: fanElem,
          hitPreset: "crit-gold",
          poiseMult: 1.35,
          hitStyle: "heavy",
          boomerangTime: 0.6,
          returnToPlayer: true,
          isRogueShuriken: true,
        });
      }
      // Vũ Điệu Phân Thân [Q]: 2 Shadow Clones synchronize shurikens at 40% damage & rapidly apply Void Marks!
      if (player.cloneTime > 0) {
        const perpX = -Math.sin(ang);
        const perpY = Math.cos(ang);
        for (const side of [-1, 1]) {
          for (const off of [-0.12, 0, 0.12]) {
            const echo = this._rollDamage(ctx, 0.88 * 0.4 * justMult, 12, true, undefined, true);
            this._spawnPlayerProj(ctx, {
              x: wpPos.x + perpX * side * 14,
              y: wpPos.y + perpY * side * 14,
              angle: ang + off,
              speed: 295,
              radius: 5,
              damage: echo.dmg,
              crit: echo.crit,
              pierce: 3,
              maxLife: 1.25,
              preset: "proj-shuriken",
              element: fanElem,
              hitPreset: "hit-gold",
              poiseMult: 0.85,
              hitStyle: "heavy",
              boomerangTime: 0.6,
              returnToPlayer: true,
              isRogueShuriken: true,
              rogueCloneAppliesMark: true,
            });
          }
        }
      }
      player.chromaCounterTimer = 0;
      return;
    }

    if (player.classId === "pixel_tinker") {
      const railElem: ElementType = bonusElem ?? "quake";
      this._startAttackAnim(player, "beam", 0.36, ang, "attack", 3, railElem);
      const wpPos = this._weaponOrigin(player, ang, 13, ctx);
      const offX = wpPos.x - player.x;
      const offY = wpPos.y - player.y;
      vfx.spawnLive("pixtel/prism-beam", {
        x: wpPos.x,
        y: wpPos.y,
        follow: player,
        offsetX: offX,
        offsetY: offY,
        angle: ang,
        startTime: 0.05,
        maxLife: 0.65,
        options: { length: 166, palette: justCharge ? PAL.volt : PAL.cyber },
        priority: 4,
      });
      // Pháo Xung Chấn Điện Từ: piercing [Quake + Volt] laser, shreds White Armor & weakens Boss/enemies -20% DMG for 3s!
      const hitEnemies = this._linePierceHit(
        ctx,
        player.x,
        player.y,
        ang,
        168,
        18,
        2.15 * justMult,
        ELEMENT_HIT_PRESET[railElem],
        railElem,
        poiseMult * 1.45,
        "heavy"
      );
      let primaryTarget: EnemyEntity | null = null;
      for (const en of hitEnemies) {
        if (en.hp <= 0) continue;
        if (!primaryTarget || en.isBoss) primaryTarget = en;
        en.weakenTime = Math.max(en.weakenTime ?? 0, 3.0);
        en.weakenPct = Math.max(en.weakenPct ?? 0, 0.2);
        this._applyElement(ctx, en, "volt");
        vfx.spawnDamageText(en.x, en.y - 20, "⚡ SUY YẾU (-20% DMG)", { color: "#ffe066" });
      }
      // Every active turret heals 15%, activates Overclock & fires a synchronized empowered laser at the same target!
      const aimX = primaryTarget ? primaryTarget.x : player.x + Math.cos(ang) * 120;
      const aimY = primaryTarget ? primaryTarget.y : player.y + Math.sin(ang) * 120;
      for (const t of ctx.turrets) {
        this._overclockTurret(ctx, t);
        const bdx = aimX - t.x;
        const bdy = aimY - t.y;
        const tAng = Math.atan2(bdy, bdx);
        t.angle = tAng;
        const beamLen = Math.max(120, Math.min(200, Math.sqrt(bdx * bdx + bdy * bdy) + 28));
        vfx.spawnLive("pixtel/prism-beam", {
          x: t.x,
          y: t.y - 6,
          angle: tAng,
          startTime: 0.05,
          maxLife: 0.45,
          options: { length: beamLen, palette: PAL.volt },
          priority: 4,
        });
        this._linePierceHit(ctx, t.x, t.y, tAng, beamLen, 14, 0.95 * justMult, "zap-hit", "volt", 1.4, "heavy");
      }
      player.chromaCounterTimer = 0;
      return;
    }

    if (player.classId === "chroma_ranger") {
      const wpn = ctx.inv.getValidEquippedWeapon(player.classId);
      const wpnDef = wpn ? ITEMS[wpn.defId] : undefined;
      const spec = getRangerWeaponSpec(wpnDef);
      const isCrossbow = spec?.family === "crossbow";
      const huntActive = (player.chromaticHuntTime ?? 0) > 0;
      if (isCrossbow && spec?.magazineSize && spec.magazineSize > 0) {
        player.rangerAmmo = Math.max(0, (player.rangerAmmo ?? spec.magazineSize) - 1);
      }
      const elem: ElementType = bonusElem ?? spec?.element ?? wpnDef?.innateElement ?? "prism";
      this._startAttackAnim(player, isCrossbow ? "crossbow_heavy_bolt" : "bow_long_pierce", 0.34, ang, "attack", 3, elem);
      const wpPos = this._weaponOrigin(player, ang, 14, ctx);
      // Draw scaling up to 1.0s: increases both range (+35%) and damage (1.75x -> 2.45x)
      const drawRatio = Math.max(0, Math.min(1, ((player.chargeTime || 0.38) - 0.32) / 0.68));
      const speedMult = 1 + (player.projSpeedPct ?? 0) / 100;
      const rangeMult = (1 + (player.rangePct ?? 0) / 100) * (1 + drawRatio * 0.35) * (huntActive ? 1.15 : 1.0);
      const projDmgMult = 1 + (player.projDmgPct ?? 0) / 100;
      const spd = Math.round((spec?.projectileSpeed ?? 330) * 1.32 * speedMult);
      const maxLife = Math.max(0.62, ((spec?.range ?? 240) * 1.25 * rangeMult) / Math.max(90, spd));
      const isSlowCrossbow =
        isCrossbow && (spec?.subtype === "heavy_crossbow" || spec?.subtype === "precision_crossbow");
      const chargeScaleMult = 1.75 + drawRatio * 0.7;
      const { dmg, crit } = this._rollDamage(
        ctx,
        chargeScaleMult * justMult * projDmgMult * (spec ? Math.max(0.9, spec.damageMult) : 1),
        (spec?.critBonus ?? 10) + (justCharge ? 28 : 14),
        true,
        undefined,
        true
      );
      this._spawnPlayerProj(ctx, {
        x: wpPos.x,
        y: wpPos.y,
        angle: ang,
        speed: spd,
        radius: 6,
        damage: dmg,
        crit,
        pierce: 99,
        maxLife,
        preset: isCrossbow ? "proj-bolt" : ELEMENT_HIT_PRESET[elem],
        element: elem,
        hitPreset: "crit-gold",
        poiseMult: poiseMult * 1.25,
        hitStyle: "heavy",
        isFinisher: true,
        armorPenPct: Math.min(85, (player.armorPenPct ?? 0) + (spec?.armorPenPct ?? 15) + (huntActive ? 20 : 0) + 22),
        pierceFalloff: 0.94,
        weakPointBonusMult: justCharge ? 1.48 : 1.38,
        shatterMult: isSlowCrossbow ? (justCharge ? 0.92 : 0.72) : undefined,
        isBolt: isCrossbow,
        isRangerMarkShot: true,
        isRangerPiercingCharge: true,
        arrowColor: "#ffe066",
        arrowTrailColor: spec?.trailColor ?? "#5ef2ff",
      });
      if (isCrossbow && spec?.magazineSize && (player.rangerAmmo ?? 0) <= 0) {
        this.triggerRangerReload(ctx, true);
      }
      player.chromaCounterTimer = 0;
    }
  }

  /** Weapon-Driven Active Skill [E] with LoL-style Recast [E2] support! */
  performSkillE(ctx: CombatContext) {
    const { player, vfx } = ctx;
    const wpn = ctx.inv.getValidEquippedWeapon(player.classId);
    if (!wpn) {
      sfx.playForgeFail();
      ctx.notify("🔒 Cần trang bị Vũ Khí đúng Class để mở khóa Kỹ Năng Vũ Khí [E]!", "warn");
      return;
    }

    const overrideSkillId = ctx.inv.getEquippedAbilityId?.() ?? ctx.inv.equippedAbilityId ?? null;
    const overrideAvailable =
      overrideSkillId && WEAPON_SKILLS[overrideSkillId]
        ? (ctx.inv.getAvailableAbilityIds?.(player.classId)?.includes(overrideSkillId) ?? true)
        : false;
    const ws =
      ctx.inv.getActiveWeaponSkillDef?.(player.classId) ??
      (overrideAvailable && overrideSkillId ? WEAPON_SKILLS[overrideSkillId] : null) ??
      getWeaponSkillForItem(wpn.defId);
    const wsId = ws?.id ?? "ws_shield_bash";

    const cdef = getClassDef(player.classId);
    const res = cdef.resource;

    // Active Recast [E2] executes immediately during the recast window while base skillCd ticks,
    // unless the player swapped to a different weapon skill or their cooldown was fully reset!
    if (player.skillRecastKind && (player.skillRecastTimer ?? 0) > 0) {
      const recastMatchesWeapon =
        (player.skillRecastKind === "knight_prism_beam" &&
          (wsId === "ws_shield_bash" || wsId === "ws_prism_judgment")) ||
        (player.skillRecastKind === "rogue_shadow_return" && wsId === "ws_shadow_step");
      if (recastMatchesWeapon && player.skillCd > 0) {
        if ((player.skillRecastLockout ?? 0) > 0) return;
        const e2Cost = computeEffectiveResourceCost(res.costs.skillE2, player.staminaCostPct);
        if (e2Cost > 0) {
          if (player.stamina < e2Cost) {
            this._notifyInsufficientResource(ctx, e2Cost, "[E2]");
            return;
          }
          player.stamina = Math.max(0, player.stamina - e2Cost);
          player.staminaRegenDelay = res.regenDelay;
        }
        this._skillOverdriveSuppress++;
        try {
          this._executeSkillRecastE(ctx);
        } finally {
          this._skillOverdriveSuppress--;
        }
        return;
      }
      // Weapon changed or CD fully reset: clear stale recast state and proceed with fresh E1 cast
      player.skillRecastKind = undefined;
      player.skillRecastTimer = 0;
      player.skillRecastLockout = 0;
    }

    if (player.skillCd > 0) return;

    const eCost = computeEffectiveResourceCost(ws?.staminaCost ?? res.costs.skillE, player.staminaCostPct);
    if (eCost > 0 && player.stamina < eCost) {
      this._notifyInsufficientResource(ctx, eCost, ws?.name ?? "[E]");
      return;
    }
    if (eCost > 0) {
      player.stamina = Math.max(0, player.stamina - eCost);
      player.staminaRegenDelay = res.regenDelay;
    }
    player.overdrive = Math.min(100, player.overdrive + res.overdriveGain.skillE);

    const cdMult = Math.max(0.55, 1 + (player.skillCdPct || 0) / 100);
    const huntCdMult =
      player.classId === "chroma_ranger" && (player.chromaticHuntTime ?? 0) > 0 ? 0.6 : 1.0;
    player.skillCd = (ws?.cooldown ?? cdef.baseStats.skillCooldown) * cdMult * huntCdMult;
    player.quickChargeTimer = 1.3; // Link E -> Quick Charge!
    if (player.classId === "bit_rogue") {
      // Đột Kích Điểm Ảnh: 1.5s ambush window after Dash / [E]
      player.rogueAmbushTimer = 1.5;
    }
    const ang = player.aimAngle;
    const bonusElem = this._resolveWeaponElement(ctx, true);
    const wpnDef = ITEMS[wpn.defId];
    const rangerSpecElem = player.classId === "chroma_ranger" ? getRangerWeaponSpec(wpnDef)?.element : undefined;
    const skillElem: ElementType = bonusElem ?? rangerSpecElem ?? ws?.element ?? "prism";
    const wpPos = this._weaponOrigin(player, ang, 13, ctx);

    // Execute Weapon-Specific Skill + Element-tinted 16-bit SFX!
    sfx.playWeaponSkill(wsId, skillElem);
    this._skillOverdriveSuppress++;
    try {
      this._executeWeaponSkill(ctx, wsId, ang, skillElem, wpPos);
    } finally {
      this._skillOverdriveSuppress--;
    }

    // Ensure every [E] weapon skill runs in the dedicated "skill_e" animation state with element smear color!
    if (player.attackAnimTime > 0) {
      player.attackAnimState = "skill_e";
      player.attackAnimElement = skillElem;
      player.skillRecastAnim = false;
    }

    // Apply Exotic / Seasonal Skill-Altering Modifiers on [E]!
    if (this._consumeExoticMod(player, "mod_chain_lightning", 1.6)) {
      this._triggerChainLightning(ctx, player.x + Math.cos(ang) * 32, player.y + Math.sin(ang) * 32, 0.55, 3);
    }
    if (this._consumeExoticMod(player, "mod_flame_retaliate", 2.2)) {
      this._triggerFlameRing(ctx, 0.62);
    }
    if (this._consumeExoticMod(player, "mod_skill_twin_prism", 2.0)) {
      for (const off of [-0.28, 0.28]) {
        const { dmg, crit } = this._rollDamage(ctx, 0.58, 10, true);
        this._spawnPlayerProj(ctx, {
          x: wpPos.x,
          y: wpPos.y,
          angle: ang + off,
          speed: 270,
          radius: 5,
          damage: dmg,
          crit,
          pierce: 0,
          maxLife: 0.95,
          preset: off < 0 ? "proj-icelance" : "proj-laser",
          element: "prism",
          hitPreset: "crit-gold",
          homing: true,
          poiseMult: 1.1,
        });
      }
    }
    if (this._consumeExoticMod(player, "mod_eclipse_void_echo", 2.5)) {
      player.overdrive = Math.min(100, player.overdrive + 6);
      player.stamina = Math.min(player.maxStamina, player.stamina + 10);
      vfx.spawnPooled("collect-burst-epic", { x: player.x, y: player.y - 10, scale: 0.7 });
    }
  }

  /** Executes 2nd-press Recast [E2] for Prism Knight (DEF-scaled Prism Beam) and Bit Rogue (Shadow Return Blink). */
  private _executeSkillRecastE(ctx: CombatContext) {
    const { player, vfx } = ctx;
    const kind = player.skillRecastKind;
    const savedAng = player.skillRecastAngle ?? player.aimAngle;
    const anchorX = player.skillRecastAnchorX ?? player.x;
    const anchorY = player.skillRecastAnchorY ?? player.y;

    player.skillRecastKind = null;
    player.skillRecastTimer = 0;
    player.skillRecastLockout = 0;

    if (kind === "knight_prism_beam") {
      const beamAng = Number.isFinite(player.aimAngle) ? player.aimAngle : savedAng;
      this._startAttackAnim(player, "beam", 0.34, beamAng, "skill_e", 2, "prism", true);
      ctx.addShake(2.4);
      ctx.addHitstop(0.032);
      const defScaleBonus = Math.max(4, Math.round(player.def * 1.4));
      const baseAtk = Math.max(1, player.atk);
      const totalMult = 1.85 + defScaleBonus / baseAtk;
      vfx.spawnDamageText(player.x, player.y - 22, `✦ TIA LĂNG KÍNH (+${defScaleBonus} DEF)`, {
        crit: true,
        color: "#5ef2ff",
      });
      this.firePrismBeam(ctx, beamAng, totalMult, "prism");
      return;
    }

    if (kind === "rogue_shadow_return") {
      const oldX = player.x;
      const oldY = player.y;
      let dstX = anchorX;
      let dstY = anchorY;
      // Respect active Boss Arena perimeter if needed
      const lock = ctx.getBossLock?.();
      if (lock) {
        const dx = dstX - lock.cx;
        const dy = dstY - lock.cy;
        const maxR = lock.radius - player.radius - 4;
        const dSq = dx * dx + dy * dy;
        if (dSq > maxR * maxR && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          dstX = lock.cx + (dx / d) * maxR;
          dstY = lock.cy + (dy / d) * maxR;
        }
      }
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        vfx.spawnPixelDot(
          oldX,
          oldY - 10,
          Math.cos(a) * 48,
          Math.sin(a) * 38 - 10,
          k % 2 === 0 ? "#b855ff" : "#2ef2ff",
          0.26,
          2
        );
      }
      if (!ctx.world.isBlocked(dstX, dstY, player.radius)) {
        player.x = dstX;
        player.y = dstY;
      }
      player.dashing = 0;
      player.invuln = Math.max(player.invuln, 0.35);
      player.rogueAmbushTimer = 1.5;
      this._startAttackAnim(player, "dual_cross_slash", 0.32, player.aimAngle, "skill_e", 2, "void", true);
      sfx.playDash();
      vfx.spawnLive("spawn/poof", {
        x: oldX,
        y: oldY - 6,
        options: { palette: PAL.neon, stars: PAL.cyber },
        priority: 4,
        maxLife: 0.4,
      });
      vfx.spawnPooled("dash-rogue", {
        x: player.x,
        y: player.y - 9,
        angle: Math.atan2(player.y - oldY, player.x - oldX),
        layer: "back",
        scale: 0.95,
      });
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        vfx.spawnPixelDot(
          player.x + Math.cos(a) * 14,
          player.y - 10 + Math.sin(a) * 10,
          -Math.cos(a) * 40,
          -Math.sin(a) * 30,
          k % 2 === 0 ? "#2ef2ff" : "#ff2e63",
          0.22,
          2
        );
      }
      vfx.spawnDamageText(player.x, player.y - 20, "⚡ BIẾN VỀ BÓNG!", {
        crit: true,
        color: "#2ef2ff",
      });
    }
  }

  private _getDashPresetForClass(classId: ClassId): string {
    switch (classId) {
      case "chroma_mage":
        return "dash-mage";
      case "bit_rogue":
        return "dash-rogue";
      case "pixel_tinker":
        return "dash-tinker";
      case "chroma_ranger":
        return "dash-ranger";
      default:
        return "dash-knight";
    }
  }

  /** Resolves LoL-style ground-targeted (x, y) clamped within cast range (uses cursor/reticle coords when provided). */
  private _resolveZoneTarget(
    ctx: CombatContext,
    ang: number,
    maxRange: number,
    fallbackDist: number
  ): { x: number; y: number } {
    const { player } = ctx;
    if (
      typeof ctx.skillTargetX === "number" &&
      typeof ctx.skillTargetY === "number" &&
      Number.isFinite(ctx.skillTargetX) &&
      Number.isFinite(ctx.skillTargetY)
    ) {
      const dx = ctx.skillTargetX - player.x;
      const dy = ctx.skillTargetY - player.y;
      const distSq = dx * dx + dy * dy;
      if (distSq <= maxRange * maxRange) {
        return { x: ctx.skillTargetX, y: ctx.skillTargetY };
      }
      const dist = Math.sqrt(distSq) || 1;
      const scale = maxRange / dist;
      return { x: player.x + dx * scale, y: player.y + dy * scale };
    }
    // Smart-cast fallback: lock onto nearest enemy roughly along aim angle within maxRange
    let bestEnemy: EnemyEntity | null = null;
    let bestDistSq = maxRange * maxRange;
    const enemies = ctx.spawner.enemies;
    for (let ei = 0; ei < enemies.length; ei++) {
      const e = enemies[ei];
      if (e.hp <= 0) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      if (Math.abs(dx) > maxRange || Math.abs(dy) > maxRange) continue;
      const dSq = dx * dx + dy * dy;
      if (dSq > bestDistSq) continue;
      let diff = Math.atan2(dy, dx) - ang;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) <= 0.65) {
        bestDistSq = dSq;
        bestEnemy = e;
      }
    }
    if (bestEnemy) return { x: bestEnemy.x, y: bestEnemy.y };
    return {
      x: player.x + Math.cos(ang) * Math.min(maxRange, fallbackDist),
      y: player.y + Math.sin(ang) * Math.min(maxRange, fallbackDist),
    };
  }

  private _executeWeaponSkill(
    ctx: CombatContext,
    wsId: string,
    ang: number,
    elem: ElementType,
    wpPos: { x: number; y: number }
  ) {
    const { player, vfx } = ctx;
    const dir = this._toDirectionalVfx(ang, 0.65);

    switch (wsId) {
      case "ws_shield_bash":
      case "ws_prism_judgment": {
        // Xung Kích Khiên Lăng Kính: lunge, stun FIRST target 1.0s, erect directional Shield Wall blocking projectiles 1.2s, open E2 Recast!
        player.shieldTime = 1.2;
        player.shieldWallTime = 1.2;
        player.shieldWallAngle = ang;
        player.skillRecastKind = "knight_prism_beam";
        player.skillRecastTimer = 2.0;
        player.skillRecastLockout = 0.14;
        player.skillRecastAngle = ang;
        this._startAttackAnim(player, "beam", 0.34, ang, "skill_e", 1, elem, false);
        sfx.playBlock();
        player.dashing = 0.16;
        player.invuln = Math.max(player.invuln, 0.24);
        player.dashVx = Math.cos(ang) * 285;
        player.dashVy = Math.sin(ang) * 285;
        vfx.spawnPooled("dash-knight", {
          x: player.x,
          y: player.y - 9,
          angle: ang,
          layer: "back",
          scale: 0.92,
        });
        vfx.spawnLive("pixtel/shield-slam", {
          x: player.x,
          y: player.y,
          follow: player,
          offsetX: 0,
          offsetY: 0,
          angle: dir.angle,
          flip: dir.flip,
          options: {
            palette: wsId === "ws_prism_judgment" ? PAL.holy : PAL.gold,
            accent: wsId === "ws_prism_judgment" ? PAL.candy : PAL.fire,
          },
          priority: 5,
          maxLife: 0.58,
        });
        vfx.spawnGroundDecal?.(
          player.x + Math.cos(ang) * 32,
          player.y + Math.sin(ang) * 32,
          elem ? elementToGroundDecal(elem) : "quake",
          1.15
        );
        // Impact along lunge corridor: stun the FIRST enemy hit for 1.0s & deal DEF-boosted Prism bash
        const dirX = Math.cos(ang);
        const dirY = Math.sin(ang);
        const alongEnemies = this._alongEnemiesScratch;
        const alongVals = this._alongValsScratch;
        alongEnemies.length = 0;
        const enemies = ctx.spawner.enemies;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (e.hp <= 0) continue;
          const rx = e.x - player.x;
          const ry = e.y - player.y;
          const along = rx * dirX + ry * dirY;
          if (along < -8 || along > 92 + e.radius) continue;
          const perp = Math.abs(rx * -dirY + ry * dirX);
          if (perp <= 26 + e.radius) {
            let pos = alongEnemies.length;
            while (pos > 0 && along < alongVals[pos - 1]) {
              alongEnemies[pos] = alongEnemies[pos - 1];
              alongVals[pos] = alongVals[pos - 1];
              pos--;
            }
            alongEnemies[pos] = e;
            alongVals[pos] = along;
          }
        }

        const defExtraMult = Math.round(player.def * 0.5) / Math.max(1, player.atk);
        const hitCount = alongEnemies.length;
        for (let ai = 0; ai < hitCount; ai++) {
          const e = alongEnemies[ai];
          if (ai === 0) {
            e.stunTime = Math.max(e.stunTime, 1.0);
            vfx.spawnDamageText(e.x, e.y - 20, "🛡 CHOÁNG 1.0s!", { crit: true, color: "#5ef2ff" });
          }
          const { dmg, crit } = this._rollDamage(ctx, 1.25 + defExtraMult, 10, true, e, false);
          this.damageEnemy(ctx, e, dmg, crit, "crit-gold", elem, dirX, dirY, 1.9, false, "skill");
        }
        alongEnemies.length = 0;
        if (hitCount > 0) {
          this._gainKnightPrismStack(ctx, 1);
        }
        if (wsId === "ws_prism_judgment") {
          this.firePrismBeam(ctx, ang, 1.85 + defExtraMult, elem);
        }
        return;
      }
      case "ws_gale_slash":
      case "ws_seven_prism_arc":
      case "ws_frost_crescent": {
        this._startAttackAnim(player, "cleave", 0.34, ang);
        sfx.playSlash(2);
        const pal = wsId === "ws_frost_crescent" ? PAL.ice : wsId === "ws_gale_slash" ? PAL.heal : PAL.candy;
        vfx.spawnLive("melee/heavy-cleave", {
          x: player.x + Math.cos(ang) * 8,
          y: player.y - 14 + Math.sin(ang) * 4,
          follow: player,
          offsetX: Math.cos(ang) * 8,
          offsetY: -14 + Math.sin(ang) * 4,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.5,
          maxLife: 0.36,
          options: { palette: pal },
          priority: 4,
        });
        if (wsId === "ws_seven_prism_arc") {
          vfx.spawnLive("pixtel/rainbow-burst", {
            x: wpPos.x,
            y: wpPos.y,
            priority: 4,
            maxLife: 0.48,
          });
        }
        const count = wsId === "ws_seven_prism_arc" ? 3 : wsId === "ws_frost_crescent" ? 2 : 1;
        const mult = count === 3 ? 0.92 : count === 2 ? 1.15 : 1.75;
        const preset = wsId === "ws_frost_crescent" ? "proj-icelance" : wsId === "ws_gale_slash" ? "proj-emerald" : "proj-laser";
        for (let i = 0; i < count; i++) {
          const spread = count === 1 ? 0 : (i - (count - 1) / 2) * 0.22;
          const { dmg, crit } = this._rollDamage(ctx, mult, 10, true);
          this._spawnPlayerProj(ctx, {
            x: wpPos.x,
            y: wpPos.y,
            angle: ang + spread,
            speed: 265,
            radius: 7,
            damage: dmg,
            crit,
            pierce: 2,
            maxLife: 0.72,
            preset,
            element: elem,
            hitPreset: ELEMENT_HIT_PRESET[elem],
            poiseMult: 1.5,
          });
        }
        return;
      }
      case "ws_warden_cleave":
      case "ws_tectonic_slam": {
        this._startAttackAnim(player, "overhead_slam", 0.44, ang);
        sfx.playExplosion();
        ctx.addShake(4.0);
        const isQuake = wsId === "ws_tectonic_slam";
        vfx.spawnLive("melee/heavy-cleave", {
          x: wpPos.x,
          y: wpPos.y,
          follow: player,
          offsetX: wpPos.x - player.x,
          offsetY: wpPos.y - player.y,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.45,
          maxLife: 0.38,
          options: { palette: isQuake ? PAL.fire : PAL.poison },
          priority: 4,
        });
        vfx.spawnPooled(isQuake ? "ground-slam-fire" : "ground-slam-nature", {
          x: isQuake ? player.x : player.x + Math.cos(ang) * 22,
          y: isQuake ? player.y : player.y + Math.sin(ang) * 22,
        });
        vfx.spawnGroundDecal?.(
          isQuake ? player.x : player.x + Math.cos(ang) * 22,
          isQuake ? player.y : player.y + Math.sin(ang) * 22,
          isQuake ? "scorch" : "quake",
          isQuake ? 1.3 : 1.1
        );
        const cx = isQuake ? player.x : player.x + Math.cos(ang) * 20;
        const cy = isQuake ? player.y : player.y + Math.sin(ang) * 20;
        const rad = isQuake ? 70 : 58;
        const cleaveMult = isQuake ? 2.15 : 2.1;
        const cleavePreset = isQuake ? "ground-slam" : "hit-poison";
        const snap = this._acquireEnemySnap(ctx.spawner.enemies);
        try {
          for (let ei = 0; ei < snap.length; ei++) {
            const e = snap[ei];
            const r = rad + e.radius;
            const dx = e.x - cx;
            const dy = e.y - cy;
            if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
            const dSq = dx * dx + dy * dy;
            if (dSq <= r * r) {
              const d = Math.sqrt(dSq) || 1;
              const { dmg, crit } = this._rollDamage(ctx, cleaveMult, 10, true, e);
              if (!e.isBoss) e.rootTime = Math.max(e.rootTime, 1.15);
              this.damageEnemy(ctx, e, dmg, crit, cleavePreset, elem, dx / d, dy / d, 2.5);
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
        return;
      }
      case "ws_halberd_impale":
      case "ws_void_sever":
      case "ws_sakura_iaido":
      case "ws_shadow_step":
      case "ws_quantum_cross": {
        const dashAnim: HeroAttackKind =
          wsId === "ws_sakura_iaido" ? "iaido_draw" :
          wsId === "ws_halberd_impale" ? "halberd_sweep" :
          wsId === "ws_quantum_cross" || wsId === "ws_shadow_step" ? "dual_cross_slash" :
          wsId === "ws_void_sever" ? "iaido_draw" : "thrust";
        this._startAttackAnim(player, dashAnim, 0.36, ang, "skill_e", 1, wsId === "ws_shadow_step" ? "void" : elem, false);
        sfx.playDash();
        vfx.spawnPooled(this._getDashPresetForClass(player.classId), {
          x: player.x,
          y: player.y - 9,
          angle: ang,
          layer: "back",
          scale: 0.96,
        });
        if (wsId === "ws_shadow_step") {
          vfx.spawnPooled("bleed-slash", { x: wpPos.x, y: wpPos.y, angle: ang, scale: 0.92 });
        }
        player.dashing = 0.18;
        player.invuln = Math.max(player.invuln, 0.3);
        player.dashVx = Math.cos(ang) * 320;
        player.dashVy = Math.sin(ang) * 320;
        const pal =
          wsId === "ws_void_sever" || wsId === "ws_shadow_step" ? PAL.shadow :
          wsId === "ws_sakura_iaido" ? PAL.candy :
          wsId === "ws_quantum_cross" ? PAL.neon : PAL.gold;
        vfx.spawnLive(
          wsId === "ws_quantum_cross" || wsId === "ws_shadow_step"
            ? "melee/double-slash"
            : "melee/thrust",
          {
            x: wpPos.x,
            y: wpPos.y,
            follow: player,
            offsetX: wpPos.x - player.x,
            offsetY: wpPos.y - player.y,
            angle: dir.angle,
            flip: dir.flip,
            durationScale: 1.45,
            maxLife: 0.38,
            options: { palette: pal },
            priority: 4,
          }
        );
        const originX = player.x;
        const originY = player.y;
        if (wsId === "ws_shadow_step") {
          player.speedBuffTime = Math.max(player.speedBuffTime, 1.6);
          player.speedBuffPct = Math.max(player.speedBuffPct, 0.28);
          // Ảnh Kích Đột Nhập: leave Shadow Anchor at origin for 3.0s (Recast [E2] to blink back!)
          player.skillRecastKind = "rogue_shadow_return";
          player.skillRecastTimer = 3.0;
          player.skillRecastLockout = 0.14;
          player.skillRecastAnchorX = originX;
          player.skillRecastAnchorY = originY;
          vfx.spawnLive("pixtel/frame-skip", {
            x: originX,
            y: originY,
            options: { actor: sprites.getHero(player.classId, 0).actor },
            priority: 4,
            maxLife: 1.2,
          });
          const markX = originX + Math.cos(ang) * 52;
          const markY = originY + Math.sin(ang) * 52;
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "player",
            kind: "afterimage",
            x: markX,
            y: markY,
            radius: 40,
            delay: 0.38,
            age: 0,
            maxLife: 0.56,
            tickTimer: 0,
            damage: Math.max(6, Math.round(player.atk * 0.65)),
            triggered: false,
          });
        }
        if (wsId === "ws_sakura_iaido") {
          player.stamina = Math.min(player.maxStamina, player.stamina + 12);
        }
        const hitDashEnemies = this._linePierceHit(
          ctx,
          originX,
          originY,
          ang,
          wsId === "ws_halberd_impale" ? 115 : 105,
          20,
          wsId === "ws_void_sever" ? 2.25 : 1.95,
          ELEMENT_HIT_PRESET[wsId === "ws_shadow_step" ? "void" : elem],
          wsId === "ws_shadow_step" ? "void" : elem,
          1.9
        );
        if (wsId === "ws_shadow_step") {
          for (const en of hitDashEnemies) {
            if (en.hp <= 0) continue;
            en.rogueDeathMarkTime = 2.0;
            en.rogueDeathMarkDamage = Math.max(8, Math.round(player.atk * 1.15));
            this._applyRogueVoidMark(ctx, en, 1);
            vfx.spawnDamageText(en.x, en.y - 20, "✦ ẤN NỔ TRỄ!", { color: "#ff2e63" });
          }
        }
        return;
      }
      case "ws_magma_eruption":
      case "ws_phoenix_sweep": {
        this._startAttackAnim(player, wsId === "ws_phoenix_sweep" ? "staff_whirl" : "overhead_slam", 0.4, ang);
        sfx.playExplosion();
        vfx.spawnLive("melee/heavy-cleave", {
          x: wpPos.x,
          y: wpPos.y,
          follow: player,
          offsetX: wpPos.x - player.x,
          offsetY: wpPos.y - player.y,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.4,
          maxLife: 0.4,
          options: { palette: PAL.fire },
          priority: 4,
        });
        for (const off of [-0.2, 0, 0.2]) {
          const { dmg, crit } = this._rollDamage(ctx, 0.95, 8, true);
          this._spawnPlayerProj(ctx, {
            x: wpPos.x,
            y: wpPos.y,
            angle: ang + off,
            speed: 245,
            radius: 6,
            damage: dmg,
            crit,
            pierce: 2,
            maxLife: 0.72,
            preset: "proj-fireball",
            element: "fire",
            hitPreset: "hit-fire",
            poiseMult: 1.3,
          });
        }
        for (let k = 1; k <= 2; k++) {
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "player",
            kind: "flame_trail",
            x: player.x + Math.cos(ang) * (28 * k),
            y: player.y + Math.sin(ang) * (28 * k),
            radius: 26,
            delay: 0,
            age: 0,
            maxLife: 3.1,
            tickTimer: 0.2,
            damage: Math.max(5, Math.round(player.atk * 0.48)),
            triggered: true,
          });
        }
        return;
      }
      case "ws_crimson_reap": {
        this._startAttackAnim(player, "overhead_slam", 0.42, ang);
        sfx.playSlash(2);
        vfx.spawnLive("melee/heavy-cleave", {
          x: wpPos.x,
          y: wpPos.y,
          follow: player,
          offsetX: wpPos.x - player.x,
          offsetY: wpPos.y - player.y,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.4,
          maxLife: 0.42,
          options: { palette: PAL.blood },
          priority: 4,
        });
        vfx.spawnPooled("eclipse-reap", { x: wpPos.x, y: wpPos.y, scale: 0.85 });
        let hitAny = false;
        const snap = this._acquireEnemySnap(ctx.spawner.enemies);
        try {
          for (let ei = 0; ei < snap.length; ei++) {
            const e = snap[ei];
            const r = 66 + e.radius;
            const dx = e.x - player.x;
            const dy = e.y - player.y;
            if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
            const dSq = dx * dx + dy * dy;
            if (dSq > r * r) continue;
            let hitCone = dSq <= 400;
            if (!hitCone) {
              let diff = Math.atan2(dy, dx) - ang;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              hitCone = Math.abs(diff) <= 1.25;
            }
            if (hitCone) {
              const d = Math.sqrt(dSq) || 1;
              hitAny = true;
              const { dmg, crit } = this._rollDamage(ctx, 2.05, 12, true, e);
              this.damageEnemy(ctx, e, dmg, crit, "hit-fire", elem, dx / d, dy / d, 1.6);
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
        if (hitAny) {
          const heal = Math.max(6, Math.round(player.maxHp * 0.08));
          player.hp = Math.min(player.maxHp, player.hp + heal);
          vfx.spawnPooled("heal-burst", { x: player.x, y: player.y - 8, scale: 0.85 });
          vfx.spawnDamageText(player.x, player.y - 16, `+${heal} HP`, { color: "#ff6688" });
        }
        return;
      }
      case "ws_thunder_smite": {
        this._startAttackAnim(player, "halberd_sweep", 0.4, ang);
        sfx.playExplosion();
        ctx.addShake(3.4);
        for (let k = 1; k <= 3; k++) {
          const bx = player.x + Math.cos(ang) * (28 * k);
          const by = player.y + Math.sin(ang) * (28 * k);
          vfx.spawnPooled("boss-smite", { x: bx, y: by, scale: 0.82 });
          vfx.spawnPooled("crit-gold", { x: bx, y: by - 6, scale: 0.9 });
          const snap = this._acquireEnemySnap(ctx.spawner.enemies);
          try {
            for (let ei = 0; ei < snap.length; ei++) {
              const e = snap[ei];
              const r = 32 + e.radius;
              const dx = e.x - bx;
              const dy = e.y - by;
              if (Math.abs(dx) <= r && Math.abs(dy) <= r && dx * dx + dy * dy <= r * r) {
                const { dmg, crit } = this._rollDamage(ctx, 1.35, 10, true, e);
                if (!e.isBoss) e.stunTime = Math.max(e.stunTime, 0.45);
                this.damageEnemy(ctx, e, dmg, crit, "crit-gold", "volt", 0, 0, 1.4);
              }
            }
          } finally {
            this._releaseEnemySnap(snap);
          }
        }
        return;
      }
      case "ws_arcane_nova":
      case "ws_blizzard_spire": {
        this._startAttackAnim(player, wsId === "ws_blizzard_spire" ? "orb_levitate" : "staff_whirl", 0.36, ang);
        sfx.playMagic(1);
        const isIce = wsId === "ws_blizzard_spire";
        const tgt = this._resolveZoneTarget(ctx, ang, isIce ? 135 : 145, 72);
        const cx = tgt.x;
        const cy = tgt.y;
        vfx.spawnLive("pixtel/arcane-burst", {
          x: cx,
          y: cy,
          options: {
            palette: isIce ? PAL.ice : PAL.arcane,
            accent: isIce ? PAL.arcane : PAL.gold,
          },
          priority: 5,
          maxLife: 0.74,
        });
        vfx.spawnGroundDecal?.(cx, cy, isIce ? "frost" : elementToGroundDecal(elem), 1.2);
        if (isIce) {
          vfx.spawnPooled("ice-shatter", { x: cx, y: cy - 4, scale: 0.95 });
          const snap = this._acquireEnemySnap(ctx.spawner.enemies);
          try {
            for (let ei = 0; ei < snap.length; ei++) {
              const e = snap[ei];
              const r = 58 + e.radius;
              const dx = e.x - cx;
              const dy = e.y - cy;
              if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
              const dSq = dx * dx + dy * dy;
              if (dSq <= r * r) {
                const d = Math.sqrt(dSq) || 1;
                const { dmg, crit } = this._rollDamage(ctx, 1.75, 8, true, e);
                e.slowTime = Math.max(e.slowTime, 3.2);
                this.damageEnemy(ctx, e, dmg, crit, "hit-ice", elem, dx / d, dy / d, 1.45);
              }
            }
          } finally {
            this._releaseEnemySnap(snap);
          }
          for (let k = 0; k < 6; k++) {
            const a = ang + (k / 6) * Math.PI * 2;
            const { dmg, crit } = this._rollDamage(ctx, 0.72, 6, true);
            this._spawnPlayerProj(ctx, {
              x: cx,
              y: cy - 6,
              angle: a,
              speed: 225,
              radius: 5,
              damage: dmg,
              crit,
              pierce: 1,
              maxLife: 0.65,
              preset: "proj-icelance",
              element: "ice",
              hitPreset: "hit-ice",
              poiseMult: 0.9,
            });
          }
          return;
        }
        // Tinh Trận Trọng Lực (Chroma Mage [E]): summon rune circle at cursor -> after 0.4s pull all mobs to center, root 1.2s & explode [Chroma]!
        player.speedBuffTime = Math.max(player.speedBuffTime, 1.2);
        player.speedBuffPct = Math.max(player.speedBuffPct, 0.2);
        this._pullEnemiesAround(ctx, cx, cy, 68, 12);
        vfx.spawnLive("pixtel/boss-telegraph", {
          x: cx,
          y: cy,
          options: { radius: 56, shape: "circle", palette: PAL.candy },
          priority: 4,
          maxLife: 0.44,
        });
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "player",
          kind: "gravity_well",
          x: cx,
          y: cy,
          radius: 64,
          delay: 0.4,
          age: 0,
          maxLife: 0.62,
          tickTimer: 0,
          damage: Math.max(10, Math.round((player.atk + (player.mag ?? 0)) * 1.95)),
          element: "chroma",
          triggered: false,
        });
        return;
      }
      case "ws_thorn_bloom": {
        this._startAttackAnim(player, "cast_heavy", 0.34, ang);
        sfx.playMagic(2);
        const tgt = this._resolveZoneTarget(ctx, ang, 130, 62);
        const tx = tgt.x;
        const ty = tgt.y;
        vfx.spawnPooled("boss-thorns", { x: tx, y: ty, scale: 0.95 });
        vfx.spawnPooled("acid-splash", { x: tx, y: ty - 4, scale: 0.9 });
        const snap = this._acquireEnemySnap(ctx.spawner.enemies);
        try {
          for (let ei = 0; ei < snap.length; ei++) {
            const e = snap[ei];
            const r = 48 + e.radius;
            const dx = e.x - tx;
            const dy = e.y - ty;
            if (Math.abs(dx) <= r && Math.abs(dy) <= r && dx * dx + dy * dy <= r * r) {
              const { dmg, crit } = this._rollDamage(ctx, 1.85, 8, true, e);
              if (!e.isBoss) e.rootTime = Math.max(e.rootTime, 1.2);
              this.damageEnemy(ctx, e, dmg, crit, "hit-poison", "nature", 0, 0, 1.4);
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "player",
          kind: "acid_pool",
          x: tx,
          y: ty,
          radius: 34,
          delay: 0,
          age: 0,
          maxLife: 2.8,
          tickTimer: 0.3,
          damage: Math.max(4, Math.round(player.atk * 0.45)),
          triggered: true,
        });
        return;
      }
      case "ws_chroma_vortex":
      case "ws_nebula_collapse":
      case "ws_blackhole_singularity": {
        this._startAttackAnim(player, "orb_levitate", 0.4, ang);
        vfx.spawnPooled("arcane-burst", { x: wpPos.x, y: wpPos.y + 6, scale: 0.58 });
        const tgt = this._resolveZoneTarget(ctx, ang, 145, 72);
        const tx = tgt.x;
        const ty = tgt.y;
        sfx.playMagic(1);
        const rad = wsId === "ws_blackhole_singularity" ? 68 : 56;
        vfx.spawnLive("pixtel/chroma-vortex", {
          x: tx,
          y: ty,
          options: { radius: rad - 10 },
          priority: 4,
          maxLife: 3.1,
        });
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "player",
          kind: "vortex",
          x: tx,
          y: ty,
          radius: rad,
          delay: 0,
          age: 0,
          maxLife: wsId === "ws_blackhole_singularity" ? 3.4 : 3.1,
          tickTimer: 0,
          damage: Math.round(player.atk * (wsId === "ws_blackhole_singularity" ? 0.68 : 0.58)),
          triggered: true,
        });
        if (wsId === "ws_nebula_collapse") {
          for (let k = 0; k < 6; k++) {
            const sa = ang + (k / 6) * Math.PI * 2;
            const { dmg, crit } = this._rollDamage(ctx, 0.58, 10, true);
            this._spawnPlayerProj(ctx, {
              x: tx,
              y: ty - 6,
              angle: sa,
              speed: 225,
              radius: 5,
              damage: dmg,
              crit,
              pierce: 0,
              maxLife: 0.9,
              preset: "proj-void",
              element: elem,
              hitPreset: "explode-void",
              homing: true,
              poiseMult: 0.9,
            });
          }
        }
        return;
      }
      case "ws_solar_flare":
      case "ws_starfall_barrage":
      case "ws_napalm_mortar":
      case "ws_orbital_strike": {
        const castAnim: HeroAttackKind =
          wsId === "ws_orbital_strike" || wsId === "ws_napalm_mortar" ? "recoil_barrage" :
          wsId === "ws_starfall_barrage" ? "orb_levitate" : "staff_whirl";
        this._startAttackAnim(player, castAnim, 0.4, ang);
        sfx.playMagic(2);
        const count = wsId === "ws_starfall_barrage" ? 3 : wsId === "ws_solar_flare" ? 1 : 2;
        if (wsId === "ws_orbital_strike") {
          this.firePrismBeam(ctx, ang, 1.55, elem);
        }
        const centerTgt = this._resolveZoneTarget(ctx, ang, 145, 76);
        for (let k = 0; k < count; k++) {
          const offsetScale = count === 1 ? 0 : (k - (count - 1) / 2) * 26;
          const mx = centerTgt.x + Math.cos(ang + Math.PI / 2) * offsetScale;
          const my = centerTgt.y + Math.sin(ang + Math.PI / 2) * offsetScale;
          const delay = 0.32 + k * 0.14;
          vfx.spawnLive("pixtel/boss-telegraph", {
            x: mx,
            y: my,
            options: { radius: 30, shape: "circle", palette: wsId === "ws_starfall_barrage" ? PAL.candy : PAL.fire },
            priority: 4,
            maxLife: delay + 0.08,
          });
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "player",
            kind: "meteor",
            x: mx,
            y: my,
            radius: 40,
            delay,
            age: 0,
            maxLife: delay + 0.28,
            tickTimer: 0,
            damage: Math.round(player.atk * (count === 1 ? 2.15 : 1.45)),
            triggered: false,
          });
        }
        return;
      }
      case "ws_frame_skip":
      case "ws_eclipse_ambush": {
        const ox = player.x;
        const oy = player.y;
        this._syncFacingFromAngle(player, ang);
        this._startAttackAnim(
          player,
          wsId === "ws_eclipse_ambush" ? "dual_cross_slash" : "iaido_draw",
          0.32,
          ang
        );
        sfx.playDash();
        vfx.spawnPooled("dash-rogue", {
          x: ox,
          y: oy - 9,
          angle: ang,
          layer: "back",
          scale: 0.96,
        });
        vfx.spawnLive("pixtel/frame-skip", {
          x: ox,
          y: oy,
          options: { actor: sprites.getHero(player.classId, 0).actor },
          priority: 4,
          maxLife: 1.16,
        });
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "player",
          kind: "afterimage",
          x: ox,
          y: oy,
          radius: 46,
          delay: 0.72,
          age: 0,
          maxLife: 0.96,
          tickTimer: 0,
          damage: Math.round(player.atk * 1.85),
          triggered: false,
        });
        player.dashing = 0.2;
        player.invuln = Math.max(player.invuln, 0.34);
        player.perfectDashWindow = 0.14;
        player.dashVx = Math.cos(ang) * 335;
        player.dashVy = Math.sin(ang) * 335;
        if (wsId === "ws_eclipse_ambush") {
          for (const off of [-0.22, 0, 0.22]) {
            const { dmg, crit } = this._rollDamage(ctx, 0.78, 20, true);
            this._spawnPlayerProj(ctx, {
              x: wpPos.x,
              y: wpPos.y,
              angle: ang + off,
              speed: 285,
              radius: 5,
              damage: dmg,
              crit,
              pierce: 1,
              maxLife: 0.7,
              preset: "proj-void",
              element: "void",
              hitPreset: "explode-void",
              poiseMult: 1.1,
            });
          }
        }
        return;
      }
      case "ws_gale_daggers":
      case "ws_boomerang_chakram":
      case "ws_arc_shotgun": {
        this._startAttackAnim(player, wsId === "ws_arc_shotgun" ? "recoil_barrage" : "chakram_throw", 0.32, ang);
        sfx.playShoot(wsId === "ws_arc_shotgun" ? 780 : 620);
        const isChakram = wsId === "ws_boomerang_chakram";
        vfx.spawnPooled(wsId === "ws_arc_shotgun" ? "muzzle-fire" : "ranger-volley", {
          x: wpPos.x,
          y: wpPos.y,
          angle: ang,
          scale: wsId === "ws_arc_shotgun" ? 1.1 : 0.78,
        });
        const count = isChakram ? 2 : 5;
        const spreadStep = isChakram ? 0.18 : 0.14;
        for (let i = 0; i < count; i++) {
          const sa = ang + (i - (count - 1) / 2) * spreadStep;
          const { dmg, crit } = this._rollDamage(ctx, isChakram ? 1.25 : 0.62, 14, true);
          this._spawnPlayerProj(ctx, {
            x: wpPos.x,
            y: wpPos.y,
            angle: sa,
            speed: isChakram ? 255 : 295,
            radius: isChakram ? 7 : 5,
            damage: dmg,
            crit,
            pierce: isChakram ? 3 : 1,
            maxLife: isChakram ? 0.92 : 0.65,
            preset: wsId === "ws_arc_shotgun" ? "proj-laser" : "proj-shuriken",
            element: elem,
            hitPreset: ELEMENT_HIT_PRESET[elem],
            poiseMult: 1.1,
          });
        }
        return;
      }
      case "ws_blazing_flurry":
      case "ws_solstice_spin":
      case "ws_reaper_hook":
      case "ws_venom_flurry": {
        const spinAnim: HeroAttackKind =
          wsId === "ws_reaper_hook" ? "halberd_sweep" :
          wsId === "ws_venom_flurry" || wsId === "ws_solstice_spin" ? "dual_cross_slash" : "spin";
        this._startAttackAnim(player, spinAnim, 0.38, ang);
        sfx.playSlash(2);
        const pal =
          wsId === "ws_venom_flurry" ? PAL.poison :
          wsId === "ws_reaper_hook" ? PAL.shadow : PAL.fire;
        vfx.spawnLive("melee/spin-slash", {
          x: player.x,
          y: player.y - 12,
          follow: player,
          offsetX: 0,
          offsetY: -12,
          angle: 0,
          durationScale: 1.5,
          maxLife: 0.4,
          options: { palette: pal, radius: 54 },
          priority: 4,
        });
        if (wsId === "ws_reaper_hook") {
          this._pullEnemiesAround(ctx, player.x, player.y, 76, 22);
        }
        if (wsId === "ws_solstice_spin") {
          player.speedBuffTime = Math.max(player.speedBuffTime, 2.5);
          player.speedBuffPct = Math.max(player.speedBuffPct, 0.25);
          for (let k = 0; k < 6; k++) {
            const a = ang + (k / 6) * Math.PI * 2;
            const { dmg, crit } = this._rollDamage(ctx, 0.65, 12, true);
            this._spawnPlayerProj(ctx, {
              x: player.x,
              y: player.y - 10,
              angle: a,
              speed: 230,
              radius: 5,
              damage: dmg,
              crit,
              pierce: 0,
              maxLife: 0.62,
              preset: "proj-amber",
              element: "fire",
              hitPreset: "hit-fire",
              poiseMult: 0.9,
            });
          }
        }
        const snap = this._acquireEnemySnap(ctx.spawner.enemies);
        try {
          const hitPresetSpin = ELEMENT_HIT_PRESET[elem];
          for (let ei = 0; ei < snap.length; ei++) {
            const e = snap[ei];
            const r = 58 + e.radius;
            const dx = e.x - player.x;
            const dy = e.y - player.y;
            if (Math.abs(dx) <= r && Math.abs(dy) <= r && dx * dx + dy * dy <= r * r) {
              const { dmg, crit } = this._rollDamage(ctx, 1.95, 16, true, e);
              if (wsId === "ws_reaper_hook") e.enrageBuffTime = 0;
              this.damageEnemy(ctx, e, dmg, crit, hitPresetSpin, elem, 0, 0, 1.4);
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
        if (wsId === "ws_venom_flurry") {
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "player",
            kind: "acid_pool",
            x: player.x + Math.cos(ang) * 20,
            y: player.y + Math.sin(ang) * 20,
            radius: 32,
            delay: 0,
            age: 0,
            maxLife: 3.0,
            tickTimer: 0.3,
            damage: Math.max(4, Math.round(player.atk * 0.45)),
            triggered: true,
          });
        }
        return;
      }
      case "ws_compile_turret":
      case "ws_tesla_pylon": {
        this._startAttackAnim(player, "cast_1", 0.28, ang);
        vfx.spawnPooled("forge-sparks", { x: wpPos.x, y: wpPos.y, scale: 0.72 });
        const tgt = this._resolveZoneTarget(ctx, ang, 125, 48);
        const safeX = ctx.world.isBlocked(tgt.x, tgt.y, 6) ? player.x : tgt.x;
        const safeY = ctx.world.isBlocked(tgt.x, tgt.y, 6) ? player.y : tgt.y;
        if (ctx.turrets.length >= 2) {
          ctx.turrets.shift();
        }
        ctx.turrets.push({
          uid: nextEntityUid(),
          x: safeX,
          y: safeY,
          hp: 95 + player.level * 14,
          maxHp: 95 + player.level * 14,
          life: 0,
          maxLife: 18,
          fireCd: 0.25,
          overclockTime: wsId === "ws_tesla_pylon" ? 4.0 : 3.0,
          superModeTime: player.droneTime > 0 ? player.droneTime : 0,
          angle: ang,
          hitFlash: 0,
        });
        sfx.playBlock();
        vfx.spawnLive("pixtel/compile-turret", {
          x: safeX,
          y: safeY,
          priority: 4,
          maxLife: 0.85,
        });
        // Impact shockwave when turret drops onto targeted zone!
        const snap = this._acquireEnemySnap(ctx.spawner.enemies);
        try {
          for (let ei = 0; ei < snap.length; ei++) {
            const e = snap[ei];
            const r = 44 + e.radius;
            const dx = e.x - safeX;
            const dy = e.y - safeY;
            if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
            const dSq = dx * dx + dy * dy;
            if (dSq <= r * r) {
              const d = Math.sqrt(dSq) || 1;
              e.slowTime = Math.max(e.slowTime, 2.5);
              e.slowPct = Math.max(e.slowPct ?? 0, 0.3);
              const { dmg, crit } = this._rollDamage(ctx, 1.15, 8, true, e);
              this.damageEnemy(ctx, e, dmg, crit, "crit-gold", "volt", dx / d, dy / d, 1.3);
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
        if (wsId === "ws_tesla_pylon") {
          this._triggerChainLightning(ctx, safeX, safeY, 0.85, 3);
        }
        // Jet-Thruster Escape: if an enemy is crowding close (<= 56px), backpack thrusters slide Tinker backward!
        let closeEnemy: EnemyEntity | null = null;
        let closeDistSq = 3136; // 56 * 56
        const enemies = ctx.spawner.enemies;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (e.hp <= 0) continue;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          if (Math.abs(dx) > 56 || Math.abs(dy) > 56) continue;
          const dSq = dx * dx + dy * dy;
          if (dSq <= closeDistSq) {
            closeDistSq = dSq;
            closeEnemy = e;
          }
        }
        if (closeEnemy) {
          const awayAng = Math.atan2(player.y - closeEnemy.y, player.x - closeEnemy.x);
          player.dashing = 0.14;
          player.invuln = Math.max(player.invuln, 0.22);
          player.dashVx = Math.cos(awayAng) * 230;
          player.dashVy = Math.sin(awayAng) * 230;
          vfx.spawnPooled("dash-tinker", {
            x: player.x,
            y: player.y - 9,
            angle: awayAng,
            layer: "back",
            scale: 0.86,
          });
        }
        return;
      }
      case "ws_pulse_grenade": {
        // Triển Khai Pháo Xung Kích (Pixel Tinker [E]): drop Volt Turret at cursor, EMP knockback + 30% slow, and jetpack recoil if mobs are close or dropped near self!
        this._startAttackAnim(player, "recoil_barrage", 0.32, ang);
        sfx.playExplosion();
        ctx.addShake(2.8);
        vfx.spawnPooled("muzzle-fire", { x: wpPos.x, y: wpPos.y, angle: ang, scale: 1.05 });
        const tgt = this._resolveZoneTarget(ctx, ang, 135, 68);
        const tx = tgt.x;
        const ty = tgt.y;
        const safeX = ctx.world.isBlocked(tx, ty, 6) ? player.x : tx;
        const safeY = ctx.world.isBlocked(tx, ty, 6) ? player.y : ty;
        if (ctx.turrets.length >= 2) {
          ctx.turrets.shift();
        }
        ctx.turrets.push({
          uid: nextEntityUid(),
          x: safeX,
          y: safeY,
          hp: 95 + player.level * 14,
          maxHp: 95 + player.level * 14,
          life: 0,
          maxLife: 18,
          fireCd: 0.25,
          overclockTime: 0,
          superModeTime: player.droneTime > 0 ? player.droneTime : 0,
          angle: ang,
          hitFlash: 0,
        });
        vfx.spawnLive("pixtel/compile-turret", {
          x: safeX,
          y: safeY,
          priority: 4,
          maxLife: 0.85,
        });
        vfx.spawnPooled("emp-blast", { x: tx, y: ty, scale: 0.98 });
        vfx.spawnGroundDecal?.(tx, ty, "volt", 1.25);
        vfx.spawnPooled("crit-gold", { x: tx, y: ty - 6, scale: 0.95 });
        this._knockbackEnemiesAround(ctx, tx, ty, 54, 22);
        const snap = this._acquireEnemySnap(ctx.spawner.enemies);
        try {
          for (let ei = 0; ei < snap.length; ei++) {
            const e = snap[ei];
            const r = 54 + e.radius;
            const dx = e.x - tx;
            const dy = e.y - ty;
            if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
            const dSq = dx * dx + dy * dy;
            if (dSq <= r * r) {
              const d = Math.sqrt(dSq) || 1;
              e.slowTime = Math.max(e.slowTime, 2.5);
              e.slowPct = Math.max(e.slowPct ?? 0, 0.3);
              const { dmg, crit } = this._rollDamage(ctx, 1.55, 10, true, e);
              this.damageEnemy(ctx, e, dmg, crit, "crit-gold", "volt", dx / d, dy / d, 1.6);
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
        // Jetpack Escape: triggers if any enemy is crowding Tinker (<= 62px) OR when dropped near self (<= 56px)
        const sdx = tx - player.x;
        const sdy = ty - player.y;
        const selfDist = Math.sqrt(sdx * sdx + sdy * sdy);
        let nearestThreat: EnemyEntity | null = null;
        let nearestThreatDist = 62;
        const enemies = ctx.spawner.enemies;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (e.hp <= 0) continue;
          const r = nearestThreatDist + e.radius;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
          const dSq = dx * dx + dy * dy;
          if (dSq <= r * r) {
            const ed = Math.sqrt(dSq) - e.radius;
            if (ed <= nearestThreatDist) {
              nearestThreatDist = ed;
              nearestThreat = e;
            }
          }
        }
        if (selfDist <= 56 || nearestThreat) {
          const awayAng =
            selfDist <= 56
              ? selfDist > 4
                ? Math.atan2(player.y - ty, player.x - tx)
                : ang + Math.PI
              : Math.atan2(player.y - nearestThreat!.y, player.x - nearestThreat!.x);
          player.dashing = 0.14;
          player.invuln = Math.max(player.invuln, 0.24);
          player.dashVx = Math.cos(awayAng) * 240;
          player.dashVy = Math.sin(awayAng) * 240;
          vfx.spawnPooled("dash-tinker", {
            x: player.x,
            y: player.y - 9,
            angle: awayAng,
            layer: "back",
            scale: 0.86,
          });
        }
        return;
      }
      case "ws_homing_rockets": {
        this._startAttackAnim(player, "recoil_barrage", 0.36, ang);
        sfx.playShoot(480);
        ctx.addShake(2.2);
        vfx.spawnPooled("muzzle-fire", { x: wpPos.x, y: wpPos.y, angle: ang, scale: 1.15 });
        vfx.spawnPooled("dash-tinker", {
          x: player.x,
          y: player.y - 9,
          angle: ang + Math.PI,
          layer: "back",
          scale: 0.72,
        });
        for (let k = 0; k < 5; k++) {
          const sa = ang + (k - 2) * 0.24;
          const { dmg, crit } = this._rollDamage(ctx, 0.68, 8, true);
          this._spawnPlayerProj(ctx, {
            x: wpPos.x,
            y: wpPos.y,
            angle: sa,
            speed: 235,
            radius: 5,
            damage: dmg,
            crit,
            pierce: 0,
            maxLife: 1.05,
            preset: "proj-fireball",
            element: "fire",
            hitPreset: "explode-fire",
            homing: true,
            poiseMult: 1.1,
          });
        }
        return;
      }
      case "ws_gravity_beam":
      case "ws_eclipse_beam": {
        this._startAttackAnim(player, "beam", 0.36, ang);
        sfx.playLaser();
        vfx.spawnLive("pixtel/prism-beam", {
          x: wpPos.x,
          y: wpPos.y,
          follow: player,
          offsetX: wpPos.x - player.x,
          offsetY: wpPos.y - player.y,
          angle: ang,
          startTime: 0.04,
          maxLife: 0.65,
          options: { length: 155, palette: PAL.neon },
          priority: 5,
        });
        this._linePierceHit(ctx, player.x, player.y, ang, 156, 18, 2.15, "explode-void", "void", 1.8);
        if (wsId === "ws_gravity_beam") {
          this._pullEnemiesAround(ctx, player.x + Math.cos(ang) * 76, player.y + Math.sin(ang) * 76, 65, 22);
        } else {
          for (const off of [-0.26, 0.26]) {
            const { dmg, crit } = this._rollDamage(ctx, 0.72, 10, true);
            this._spawnPlayerProj(ctx, {
              x: wpPos.x,
              y: wpPos.y,
              angle: ang + off,
              speed: 250,
              radius: 5,
              damage: dmg,
              crit,
              pierce: 0,
              maxLife: 0.95,
              preset: "proj-void",
              element: "void",
              hitPreset: "explode-void",
              homing: true,
              poiseMult: 1.0,
            });
          }
        }
        return;
      }
      case "ws_refract_lance": {
        this._startAttackAnim(player, "b1_lance_refract", 0.36, ang);
        sfx.playDash();
        const thrustElem: ElementType = elem === "prism" ? "ice" : elem;
        this._linePierceHit(ctx, player.x, player.y, ang, 76, 16, 1.55, ELEMENT_HIT_PRESET[thrustElem], thrustElem, 1.6);
        const tipX = player.x + Math.cos(ang) * 52;
        const tipY = player.y + Math.sin(ang) * 52;
        vfx.spawnLive("pixtel/b1_item_refract_lance", {
          x: tipX,
          y: tipY - 6,
          angle: ang,
          flip: false,
          priority: 5,
          maxLife: 0.65,
        });
        for (const off of [-0.52, 0, 0.52]) {
          const { dmg, crit } = this._rollDamage(ctx, 0.42, 10, true);
          this._spawnPlayerProj(ctx, {
            x: tipX,
            y: tipY - 6,
            angle: ang + off,
            speed: 255,
            radius: 5,
            damage: dmg,
            crit,
            pierce: 1,
            maxLife: 0.45,
            preset: "proj-laser",
            element: "prism",
            hitPreset: "crit-gold",
            poiseMult: 0.9,
          });
        }
        return;
      }
      case "ws_tri_prism_cascade": {
        this._startAttackAnim(player, "b1_astrolabe_cast", 0.4, ang);
        sfx.playMagic(1);
        const tgt = this._resolveZoneTarget(ctx, ang, 135, 62);
        const tx = tgt.x;
        const ty = tgt.y;
        this._pullEnemiesAround(ctx, tx, ty, 62, 20);
        const snap = this._acquireEnemySnap(ctx.spawner.enemies);
        try {
          for (let ei = 0; ei < snap.length; ei++) {
            const e = snap[ei];
            const r = 60 + e.radius;
            const dx = e.x - tx;
            const dy = e.y - ty;
            if (Math.abs(dx) <= r && Math.abs(dy) <= r && dx * dx + dy * dy <= r * r) {
              const { dmg, crit } = this._rollDamage(ctx, 0.65, 8, true, e);
              this.damageEnemy(ctx, e, dmg, crit, ELEMENT_HIT_PRESET["wind"], "wind", 0, 0, 1.0);
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
        vfx.spawnLive("pixtel/b1_item_tempest_astrolabe", {
          x: tx,
          y: ty,
          priority: 5,
          maxLife: 0.78,
        });
        vfx.spawnLive("pixtel/boss-telegraph", {
          x: tx,
          y: ty,
          options: { radius: 46, shape: "circle", palette: PAL.volt },
          priority: 3,
          maxLife: 0.48,
        });
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "player",
          kind: "tempest_sigil",
          x: tx,
          y: ty,
          radius: 56,
          delay: 0.45,
          age: 0,
          maxLife: 0.65,
          tickTimer: 0,
          damage: Math.round(player.atk * 1.75),
          triggered: false,
        });
        return;
      }
      case "ws_chrono_minefield": {
        this._startAttackAnim(player, "b1_chrono_recoil", 0.34, ang);
        sfx.playShoot(680);
        vfx.spawnPooled("dash-tinker", {
          x: player.x,
          y: player.y - 9,
          angle: ang + Math.PI,
          layer: "back",
          scale: 0.85,
        });
        vfx.spawnPooled("muzzle-fire", { x: wpPos.x, y: wpPos.y, angle: ang, scale: 0.95 });
        player.dashing = 0.14;
        player.invuln = Math.max(player.invuln, 0.24);
        player.dashVx = -Math.cos(ang) * 210;
        player.dashVy = -Math.sin(ang) * 210;
        for (const t of ctx.turrets) {
          t.overclockTime = Math.max(t.overclockTime, 5.0);
          t.hp = Math.min(t.maxHp, t.hp + 15);
        }
        this._pruneMineLiveFx(ctx);
        const offsets = [-0.36, 0, 0.36];
        const dists = [46, 62, 46];
        for (let k = 0; k < 3; k++) {
          const mx = player.x + Math.cos(ang + offsets[k]) * dists[k];
          const my = player.y + Math.sin(ang + offsets[k]) * dists[k];
          const mineUid = nextEntityUid();
          const mineFx = vfx.spawnLive("pixtel/b1_item_chrono_disruptor", {
            x: mx,
            y: my,
            priority: 4,
            maxLife: 1.55,
          });
          if (mineFx) this._mineLiveFx.set(mineUid, mineFx);
          ctx.hazards.push({
            uid: mineUid,
            owner: "player",
            kind: "quantum_mine",
            x: mx,
            y: my,
            radius: 38,
            delay: 1.25,
            age: 0,
            maxLife: 1.45,
            tickTimer: 0,
            damage: Math.round(player.atk * 0.85),
            angle: k,
            triggered: false,
          });
        }
        return;
      }
      case "ws_quickstep_shot": {
        // Lộn Gió Bắn Xuyên (Chroma Ranger [E]): rapid movement tumble, immediate AA reset & empower next shot into Song Tiễn!
        this._startAttackAnim(player, "ranger_quickstep", 0.26, ang);
        sfx.playDash();
        const dashAng = (Math.abs(player.vx) > 4 || Math.abs(player.vy) > 4)
          ? Math.atan2(player.vy, player.vx)
          : ang + Math.PI;
        vfx.spawnPooled("dash-ranger", {
          x: player.x,
          y: player.y - 9,
          angle: dashAng,
          layer: "back",
          scale: 0.92,
        });
        vfx.spawnPooled("ranger-shot", { x: wpPos.x, y: wpPos.y, angle: ang, scale: 0.92 });
        player.dashing = 0.16;
        player.invuln = Math.max(player.invuln, 0.24);
        player.perfectDashWindow = 0.24;
        player.dashVx = Math.cos(dashAng) * 235;
        player.dashVy = Math.sin(dashAng) * 235;
        player.speedBuffTime = Math.max(player.speedBuffTime, 2.0);
        player.speedBuffPct = Math.max(player.speedBuffPct, 0.25);
        // Immediately reset basic attack cooldown & arm Song Tiễn (2 consecutive arrows, +2 Điểm Yếu & close peel)
        player.atkCd = 0;
        player.nextAttackTime = player.combatTime ?? 0;
        player.quickstepBuffTime = 3.5;
        player.rangerTwinShotReady = true;
        if ((player.rangerMaxAmmo ?? 0) > 0) {
          player.rangerAmmo = player.rangerMaxAmmo!;
          player.rangerReloadTimer = 0;
        }
        vfx.spawnDamageText(player.x, player.y - 20, "✦ SONG TIỄN SẴN SÀNG!", { color: "#38e89e" });
        const perpX = -Math.sin(ang) * 4;
        const perpY = Math.cos(ang) * 4;
        for (const side of [-1, 1] as const) {
          const { dmg, crit } = this._rollDamage(
            ctx,
            0.62 * (1 + (player.projDmgPct ?? 0) / 100),
            18,
            true,
            undefined,
            true
          );
          this._spawnPlayerProj(ctx, {
            x: wpPos.x + perpX * side,
            y: wpPos.y + perpY * side,
            angle: ang,
            speed: 340,
            radius: 5,
            damage: dmg,
            crit,
            pierce: 1,
            maxLife: 0.72,
            preset: "proj-wind",
            element: elem,
            hitPreset: "crit-gold",
            poiseMult: 0.85,
            hitStyle: "skill",
            armorPenPct: Math.min(85, (player.armorPenPct ?? 0) + 18),
            weakPointBonusMult: 1.38,
            isRangerMarkShot: true,
            knockbackCloseRange: 68,
            arrowColor: "#38e89e",
            arrowTrailColor: "#ffe066",
          });
        }
        return;
      }
      case "ws_piercing_shot": {
        this._startAttackAnim(player, "bow_long_pierce", 0.34, ang);
        sfx.playLaser();
        ctx.addShake(2.4);
        vfx.spawnLive("pixtel/ranger-shot", {
          x: wpPos.x,
          y: wpPos.y,
          angle: ang,
          options: { palette: PAL.holy, accent: PAL.candy, rays: 1, heavy: true },
          priority: 4,
          maxLife: 0.50,
        });
        const projDmgMult = 1 + (player.projDmgPct ?? 0) / 100;
        const speedMult = 1 + (player.projSpeedPct ?? 0) / 100;
        const rangeMult = 1 + (player.rangePct ?? 0) / 100;
        const { dmg, crit } = this._rollDamage(ctx, 2.15 * projDmgMult, 18, true, undefined, true);
        this._spawnPlayerProj(ctx, {
          x: wpPos.x,
          y: wpPos.y,
          angle: ang,
          speed: Math.round(410 * speedMult),
          radius: 6,
          damage: dmg,
          crit,
          pierce: 4,
          maxLife: 0.85 * rangeMult,
          preset: "proj-prism",
          element: elem ?? "prism",
          hitPreset: "crit-gold",
          poiseMult: 1.65,
          hitStyle: "skill",
          armorPenPct: Math.min(85, (player.armorPenPct ?? 0) + 28),
          pierceFalloff: 0.85,
          weakPointBonusMult: 1.45,
          arrowColor: "#5ef2ff",
          arrowTrailColor: "#ffffff",
        });
        return;
      }
      case "ws_volley_rain": {
        this._startAttackAnim(player, "bow_recurve_volley", 0.32, ang);
        sfx.playRangerWeaponFire(false, "recurve_bow", true);
        vfx.spawnPooled("ranger-volley", { x: wpPos.x, y: wpPos.y, angle: ang, scale: 0.96 });
        const projDmgMult = 1 + (player.projDmgPct ?? 0) / 100;
        const spread = [-0.34, -0.17, 0, 0.17, 0.34];
        for (const off of spread) {
          const { dmg, crit } = this._rollDamage(ctx, 0.78 * projDmgMult, 10, true, undefined, true);
          this._spawnPlayerProj(ctx, {
            x: wpPos.x,
            y: wpPos.y,
            angle: ang + off,
            speed: 310,
            radius: 4,
            damage: dmg,
            crit,
            pierce: 0,
            maxLife: 0.78,
            preset: "proj-wind",
            element: elem,
            hitPreset: ELEMENT_HIT_PRESET[elem] ?? "hit-gold",
            poiseMult: 0.75,
            hitStyle: "skill",
            armorPenPct: Math.min(85, (player.armorPenPct ?? 0) + 10),
            weakPointBonusMult: 1.25,
            arrowColor: "#ffe066",
            arrowTrailColor: "#b8ffcf",
          });
        }
        return;
      }
      case "ws_elemental_arrow": {
        this._startAttackAnim(player, "bow_elem_shot", 0.30, ang);
        sfx.playRangerWeaponFire(false, "elemental_bow", true);
        const projDmgMult = 1 + (player.projDmgPct ?? 0) / 100;
        const eArrow: ElementType = elem ?? "fire";
        const elemPal =
          eArrow === "ice" ? PAL.ice :
          eArrow === "nature" ? PAL.poison :
          eArrow === "volt" ? PAL.volt :
          eArrow === "void" ? PAL.shadow : PAL.fire;
        vfx.spawnLive("pixtel/ranger-shot", {
          x: wpPos.x,
          y: wpPos.y,
          angle: ang,
          options: { palette: elemPal, accent: PAL.gold, rays: 1, heavy: true },
          priority: 4,
          maxLife: 0.50,
        });
        const { dmg, crit } = this._rollDamage(ctx, 1.75 * projDmgMult, 14, true, undefined, true);
        this._spawnPlayerProj(ctx, {
          x: wpPos.x,
          y: wpPos.y,
          angle: ang,
          speed: 335,
          radius: 6,
          damage: dmg,
          crit,
          pierce: 1,
          maxLife: 0.8,
          preset: ELEMENT_HIT_PRESET[eArrow],
          element: eArrow,
          hitPreset: ELEMENT_HIT_PRESET[eArrow],
          poiseMult: 1.35,
          hitStyle: "skill",
          armorPenPct: Math.min(85, (player.armorPenPct ?? 0) + 15),
          weakPointBonusMult: 1.34,
          aoeRadius: 34,
          aoeDmgMult: 0.72,
          arrowColor: ELEMENT_META[normalizeElement(eArrow)]?.color ?? "#ff7b54",
          arrowTrailColor: "#ffe066",
        });
        return;
      }
      case "ws_rapid_bolts": {
        this._startAttackAnim(player, "ranger_quickstep", 0.28, ang);
        sfx.playRangerWeaponFire(true, "light_crossbow", false);
        vfx.spawnPooled("dash-ranger", {
          x: player.x,
          y: player.y - 9,
          angle: ang + Math.PI,
          layer: "back",
          scale: 0.85,
        });
        vfx.spawnPooled("ranger-shot", { x: wpPos.x, y: wpPos.y, angle: ang, scale: 0.88 });
        player.dashing = 0.14;
        player.invuln = Math.max(player.invuln, 0.22);
        player.dashVx = -Math.cos(ang) * 200;
        player.dashVy = -Math.sin(ang) * 200;
        if ((player.rangerMaxAmmo ?? 0) > 0) {
          player.rangerAmmo = player.rangerMaxAmmo!;
          player.rangerReloadTimer = 0;
        }
        for (const off of [-0.06, 0.06]) {
          const { dmg, crit } = this._rollDamage(ctx, 0.95 * (1 + (player.projDmgPct ?? 0) / 100), 12, true, undefined, true);
          this._spawnPlayerProj(ctx, {
            x: wpPos.x,
            y: wpPos.y,
            angle: ang + off,
            speed: 360,
            radius: 5,
            damage: dmg,
            crit,
            pierce: 0,
            maxLife: 0.72,
            preset: "proj-bolt",
            element: elem,
            hitPreset: "crit-gold",
            poiseMult: 1.15,
            hitStyle: "skill",
            armorPenPct: Math.min(85, (player.armorPenPct ?? 0) + 18),
            isBolt: true,
            arrowColor: "#ffe066",
            arrowTrailColor: "#ffffff",
          });
        }
        return;
      }
      case "ws_siege_bolt": {
        this._startAttackAnim(player, "crossbow_heavy_bolt", 0.36, ang);
        sfx.playRangerWeaponFire(true, "heavy_crossbow", true);
        ctx.addShake(3.0);
        vfx.spawnPooled("ranger-heavy", { x: wpPos.x, y: wpPos.y, angle: ang, scale: 1.02 });
        const { dmg, crit } = this._rollDamage(ctx, 2.45 * (1 + (player.projDmgPct ?? 0) / 100), 16, true, undefined, true);
        this._spawnPlayerProj(ctx, {
          x: wpPos.x,
          y: wpPos.y,
          angle: ang,
          speed: 385,
          radius: 7,
          damage: dmg,
          crit,
          pierce: 3,
          maxLife: 0.78,
          preset: "proj-bolt",
          element: elem ?? "quake",
          hitPreset: "ground-slam",
          poiseMult: 2.2,
          hitStyle: "heavy",
          armorPenPct: Math.min(85, (player.armorPenPct ?? 0) + 60),
          pierceFalloff: 0.9,
          weakPointBonusMult: 1.44,
          shatterMult: 0.92,
          isBolt: true,
          arrowColor: "#ff9944",
          arrowTrailColor: "#ffe066",
        });
        return;
      }
      case "ws_repeater_salvo": {
        this._startAttackAnim(player, "crossbow_repeater", 0.30, ang);
        sfx.playRangerWeaponFire(true, "repeating_crossbow", false);
        vfx.spawnPooled("ranger-volley", { x: wpPos.x, y: wpPos.y, angle: ang, scale: 0.9 });
        if ((player.rangerMaxAmmo ?? 0) > 0) {
          player.rangerAmmo = player.rangerMaxAmmo!;
          player.rangerReloadTimer = 0;
        }
        const fan = [-0.12, -0.04, 0.04, 0.12];
        for (const off of fan) {
          const { dmg, crit } = this._rollDamage(ctx, 0.68 * (1 + (player.projDmgPct ?? 0) / 100), 10, true, undefined, true);
          this._spawnPlayerProj(ctx, {
            x: wpPos.x,
            y: wpPos.y,
            angle: ang + off,
            speed: 350,
            radius: 4,
            damage: dmg,
            crit,
            pierce: 0,
            maxLife: 0.68,
            preset: "proj-bolt",
            element: elem ?? "volt",
            hitPreset: "crit-gold",
            poiseMult: 0.85,
            hitStyle: "skill",
            armorPenPct: Math.min(85, (player.armorPenPct ?? 0) + 12),
            isBolt: true,
            arrowColor: "#ffe066",
            arrowTrailColor: "#fff6c4",
          });
        }
        return;
      }
      case "ws_deadeye_snipe": {
        this._startAttackAnim(player, "crossbow_deadeye", 0.36, ang);
        sfx.playRangerWeaponFire(true, "precision_crossbow", true);
        ctx.addShake(2.8);
        vfx.spawnPooled("ranger-prism", { x: wpPos.x, y: wpPos.y, angle: ang, scale: 1.0 });
        const { dmg, crit } = this._rollDamage(ctx, 2.35 * (1 + (player.projDmgPct ?? 0) / 100), 45, true, undefined, true);
        this._spawnPlayerProj(ctx, {
          x: wpPos.x,
          y: wpPos.y,
          angle: ang,
          speed: 440,
          radius: 6,
          damage: dmg,
          crit,
          pierce: 2,
          maxLife: 0.8,
          preset: "proj-bolt",
          element: elem ?? "prism",
          hitPreset: "crit-gold",
          poiseMult: 1.7,
          hitStyle: "heavy",
          armorPenPct: Math.min(85, (player.armorPenPct ?? 0) + 38),
          pierceFalloff: 0.9,
          weakPointBonusMult: 1.5,
          critDmgPct: 60,
          shatterMult: 0.92,
          isBolt: true,
          arrowColor: "#ff55aa",
          arrowTrailColor: "#ffffff",
        });
        return;
      }
      case "ws_prism_quiver": {
        this._startAttackAnim(player, "bow_recurve_volley", 0.32, ang);
        sfx.playRangerWeaponFire(false, "recurve_bow", true);
        vfx.spawnLive("pixtel/ranger-shot", {
          x: wpPos.x,
          y: wpPos.y,
          angle: ang,
          options: { palette: PAL.candy, accent: PAL.gold, rays: 5 },
          priority: 4,
          maxLife: 0.50,
        });
        player.quiverHasteTime = Math.max(player.quiverHasteTime ?? 0, 4.0);
        player.precisionCombo = Math.min(6, (player.precisionCombo ?? 0) + 1);
        player.precisionComboTimer = 4.5;
        for (const off of [-0.28, -0.14, 0, 0.14, 0.28]) {
          const { dmg, crit } = this._rollDamage(ctx, 0.88 * (1 + (player.projDmgPct ?? 0) / 100), 15, true, undefined, true);
          this._spawnPlayerProj(ctx, {
            x: wpPos.x,
            y: wpPos.y,
            angle: ang + off,
            speed: 350,
            radius: 5,
            damage: dmg,
            crit,
            pierce: 2,
            maxLife: 0.8,
            preset: "proj-prism",
            element: elem ?? "prism",
            hitPreset: "crit-gold",
            homing: true,
            poiseMult: 1.05,
            hitStyle: "skill",
            pierceFalloff: 0.85,
            armorPenPct: Math.min(85, (player.armorPenPct ?? 0) + 20),
            weakPointBonusMult: 1.35,
            arrowColor: "#ff77ee",
            arrowTrailColor: "#ffe066",
          });
        }
        return;
      }
      case "ws_eclipse_ballista": {
        this._startAttackAnim(player, "crossbow_deadeye", 0.36, ang);
        sfx.playRangerWeaponFire(true, "precision_crossbow", true);
        ctx.addShake(3.0);
        vfx.spawnPooled("ranger-prism", { x: wpPos.x, y: wpPos.y, angle: ang, scale: 1.05 });
        for (const off of [-0.11, 0, 0.11]) {
          const { dmg, crit } = this._rollDamage(ctx, 1.25 * (1 + (player.projDmgPct ?? 0) / 100), 22, true, undefined, true);
          this._spawnPlayerProj(ctx, {
            x: wpPos.x,
            y: wpPos.y,
            angle: ang + off,
            speed: 395,
            radius: 6,
            damage: dmg,
            crit,
            pierce: 2,
            maxLife: 0.82,
            preset: "proj-void",
            element: "void",
            hitPreset: "explode-void",
            poiseMult: 1.45,
            hitStyle: "heavy",
            armorPenPct: Math.min(85, (player.armorPenPct ?? 0) + 55),
            pierceFalloff: 0.88,
            weakPointBonusMult: 1.42,
            shatterMult: 0.55,
            isBolt: true,
            arrowColor: "#d56bff",
            arrowTrailColor: "#ffe066",
          });
        }
        return;
      }
      default: {
        this.firePrismBeam(ctx, ang, 1.8, elem);
      }
    }
  }

  /** Fixed Character Class Signature Skill [Q] (1 fixed skill per Class — unlocked whenever Overdrive = 100%) */
  performUltimateQ(ctx: CombatContext) {
    const { player, vfx, colorSys } = ctx;
    if (player.overdrive < 100) {
      ctx.notify(`Chưa đủ năng lượng Tuyệt Kỹ (${Math.floor(player.overdrive)}/100)!`, "warn");
      return;
    }
    player.overdrive = 0;
    player.bleachDebuffTime = 0;
    player.ultFlashTime = 0.22;
    sfx.playOverdrive();
    sfx.playClassUltimate(player.classId);
    ctx.addShake(4.6);
    ctx.addHitstop(0.068);

    // Every Ultimate [Q] unleashes a local Chroma Restoration burst & erases Phase-3 Bleach Zones!
    const isColorAnchor = player.classId === "chroma_mage" || player.classId === "prism_knight";
    const cleanseRadius = isColorAnchor ? 190 : 145;
    colorSys.triggerWave(player.x, player.y, isColorAnchor ? 140 : 110, 250);
    let cleansedZones = 0;
    const hazards = ctx.hazards;
    for (let i = hazards.length - 1; i >= 0; i--) {
      const hz = hazards[i];
      if (hz.kind === "bleach_zone") {
        const r = cleanseRadius + hz.radius;
        const dx = hz.x - player.x;
        const dy = hz.y - player.y;
        if (Math.abs(dx) <= r && Math.abs(dy) <= r && dx * dx + dy * dy <= r * r) {
          const last = hazards.pop()!;
          if (i < hazards.length) hazards[i] = last;
          cleansedZones++;
        }
      }
    }
    if (cleansedZones > 0) {
      vfx.spawnDamageText(player.x, player.y - 24, `XÓA ${cleansedZones} VÙNG TẨY!`, {
        crit: true,
        color: "#66f7ff",
      });
      ctx.notify(`🌈 Tuyệt Kỹ [Q] đã khôi phục sắc màu, xóa ${cleansedZones} Vùng Tẩy Trắng!`, "epic");
    }
    // Prism Knight Ultimate generates massive ×2.5 Tank Threat to lock Boss aggro in Co-op raids!
    if (player.classId === "prism_knight") {
      const enemies = ctx.spawner.enemies;
      const threatVal = Math.max(40, player.atk * 2.2);
      for (let ei = 0; ei < enemies.length; ei++) {
        const en = enemies[ei];
        if (en.hp <= 0) continue;
        const dx = en.x - player.x;
        const dy = en.y - player.y;
        if (Math.abs(dx) <= 220 && Math.abs(dy) <= 220 && dx * dx + dy * dy <= 48400) {
          recordEnemyThreat(en, "__host__", threatVal, "prism_knight", true);
        }
      }
    }

    // Exotic Áo Choàng Hư Ảnh: Ultimate [Q] also summons a pulling Void Vortex!
    if (player.exoticMods?.has("mod_ult_void_rift")) {
      const vx = player.x + Math.cos(player.aimAngle) * 44;
      const vy = player.y + Math.sin(player.aimAngle) * 44;
      vfx.spawnLive("pixtel/chroma-vortex", { x: vx, y: vy, options: { radius: 46 }, priority: 4, maxLife: 3.0 });
      ctx.hazards.push({
        uid: nextEntityUid(),
        owner: "player",
        kind: "vortex",
        x: vx,
        y: vy,
        radius: 58,
        delay: 0,
        age: 0,
        maxLife: 3.0,
        tickTimer: 0,
        damage: Math.round(player.atk * 0.62),
        triggered: true,
      });
    }

    vfx.spawnLive("pixtel/overdrive-aura", {
      x: player.x,
      y: player.y,
      follow: player,
      priority: 5,
      maxLife: 1.2,
    });

    if (player.classId === "prism_knight") {
      // Pháo Đài Cầu Vồng (5s): plant sword sanctuary -> push small mobs, taunt Boss, +35% DEF & light CC resist for party, [Prism+Quake] pulse every 1s!
      this._startAttackAnim(player, "overhead_slam", 0.56, player.aimAngle, "ult_q", 3, "prism");
      player.stormTime = 0.55;
      player.stormTick = 0.99;
      player.ultShakeEchoTime = 0.24;
      player.invuln = Math.max(player.invuln, 0.75);
      player.fortressDefBuffTime = Math.max(player.fortressDefBuffTime ?? 0, 1.5);
      player.fortressCcResistTime = Math.max(player.fortressCcResistTime ?? 0, 1.5);
      const fx = player.x;
      const fy = player.y;
      vfx.spawnLive("pixtel/prism-storm", {
        x: fx,
        y: fy - 11,
        priority: 5,
        maxLife: 1.15,
      });
      vfx.spawnPooled("ground-slam", { x: fx, y: fy, scale: 1.25 });
      vfx.spawnGroundDecal?.(fx, fy, "quake", 1.45);
      const snap = this._acquireEnemySnap(ctx.spawner.enemies);
      try {
        for (let ei = 0; ei < snap.length; ei++) {
          const e = snap[ei];
          if (e.hp <= 0) continue;
          const tauntR = 140 + e.radius;
          const dx = e.x - fx;
          const dy = e.y - fy;
          if (Math.abs(dx) > tauntR || Math.abs(dy) > tauntR) continue;
          const dSq = dx * dx + dy * dy;
          if (dSq > tauntR * tauntR) continue;
          const pushR = 92 + e.radius;
          if (!e.isBoss && dSq <= pushR * pushR) {
            const d = Math.sqrt(dSq) || 1;
            ctx.world.moveWithCollision(e, (dx / d) * 28, (dy / d) * 28, e.radius * 0.7);
          }
          e.tauntTargetId = "__host__";
          e.tauntTime = Math.max(e.tauntTime ?? 0, 5.0);
          e.aggroTargetId = "__host__";
          e.aggroLockTimer = Math.max(e.aggroLockTimer ?? 0, 5.0);
          if (e.isBoss) {
            vfx.spawnDamageText(e.x, e.y - 22, "🛡 KHIÊU KHÍCH!", { crit: true, color: "#5ef2ff" });
          }
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
      ctx.hazards.push({
        uid: nextEntityUid(),
        owner: "player",
        kind: "prism_fortress",
        x: fx,
        y: fy,
        radius: 86,
        delay: 0,
        age: 0,
        maxLife: 5.0,
        tickTimer: 0,
        damage: Math.max(10, Math.round(player.atk * 0.85 + player.def * 0.5)),
        element: "prism",
        triggered: true,
      });
      ctx.onCoopPartySupport?.({
        kind: "fortress",
        x: fx,
        y: fy,
        radius: 86,
        amount: 35,
        duration: 1.5,
      });
      ctx.notify("PHÁO ĐÀI CẦU VỒNG! (+35% Giáp & Kháng Khống Chế Tổ Đội · 5s)", "epic");
      return;
    }

    if (player.classId === "chroma_mage") {
      // Nhật Thực Thất Sắc: ground-targeted 5-wave meteors (Hỏa -> Băng -> Lôi -> Gió -> Lăng Kính) + 6s +15% Elemental Damage Sanctuary!
      this._startAttackAnim(player, "cast_ult", 0.54, player.aimAngle, "ult_q", 3, "chroma");
      const tgt = this._resolveZoneTarget(ctx, player.aimAngle, 155, 76);
      const tx = tgt.x;
      const ty = tgt.y;
      const eclipseElems: ElementType[] = ["fire", "ice", "volt", "wind", "prism"];
      const eclipsePals = [PAL.fire, PAL.ice, PAL.volt, PAL.heal, PAL.candy];
      for (let i = 0; i < 5; i++) {
        const ringA = (i / 5) * Math.PI * 2;
        const rOff = i === 4 ? 0 : 18;
        const mx = tx + Math.cos(ringA) * rOff;
        const my = ty + Math.sin(ringA) * rOff;
        const delay = 0.28 + i * 0.26;
        vfx.spawnLive("pixtel/boss-telegraph", {
          x: mx,
          y: my,
          options: { radius: 42, shape: "circle", palette: eclipsePals[i] },
          priority: 4,
          maxLife: delay + 0.1,
        });
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "player",
          kind: "meteor",
          x: mx,
          y: my,
          radius: 54,
          delay,
          age: 0,
          maxLife: delay + 0.3,
          tickTimer: 0,
          damage: Math.max(12, Math.round((player.atk + (player.mag ?? 0)) * 1.45)),
          element: eclipseElems[i],
          ignoreReactionIcd: true,
          triggered: false,
        });
      }
      colorSys.triggerWave(tx, ty, 120, 240);
      ctx.hazards.push({
        uid: nextEntityUid(),
        owner: "player",
        kind: "chroma_sanctuary",
        x: tx,
        y: ty,
        radius: 78,
        delay: 0,
        age: 0,
        maxLife: 6.0,
        tickTimer: 0,
        damage: 0,
        element: "chroma",
        triggered: true,
      });
      ctx.onCoopPartySupport?.({
        kind: "elem_boost",
        x: tx,
        y: ty,
        radius: 78,
        amount: 15,
        duration: 1.5,
      });
      ctx.notify("NHẬT THỰC THẤT SẮC! (5 Đợt Thiên Thạch & +15% ST Nguyên Tố · 6s)", "epic");
      return;
    }

    if (player.classId === "bit_rogue") {
      // Vũ Điệu Phân Thân: 0.5s untargetable -> 2 Shadow Clones for 6.0s (40% dmg LMB & Shurikens), +40% ASPD & +20% Crit!
      this._startAttackAnim(player, "cast_ult", 0.48, player.aimAngle, "ult_q", 3, "void");
      player.untargetableTime = 0.5;
      player.invuln = Math.max(player.invuln, 0.5);
      player.cloneTime = 6.0;
      player.rogueAmbushTimer = 1.5;
      sfx.playDash();
      sfx.playSlash(2);
      vfx.spawnLive("spawn/poof", {
        x: player.x,
        y: player.y - 6,
        options: { palette: PAL.neon, stars: PAL.cyber },
        priority: 4,
        maxLife: 0.48,
      });
      vfx.spawnLive("pixtel/sonic-wave", {
        x: player.x,
        y: player.y - 10,
        options: { palette: PAL.cyber, radius: 54 },
        priority: 4,
        maxLife: 0.55,
      });
      vfx.spawnLive("melee/spin-slash", {
        x: player.x,
        y: player.y - 12,
        follow: player,
        offsetX: 0,
        offsetY: -12,
        durationScale: 1.55,
        maxLife: 0.44,
        options: { palette: PAL.neon, radius: 52 },
        priority: 5,
      });
      vfx.spawnLive("status/haste", {
        x: player.x,
        y: player.y,
        follow: player,
        options: { palette: PAL.cyber },
        priority: 4,
        maxLife: 1.6,
      });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const sp = 55 + (i % 3) * 28;
        vfx.spawnPixelDot(
          player.x,
          player.y - 10,
          Math.cos(a) * sp,
          Math.sin(a) * sp * 0.7 - 16,
          i % 2 === 0 ? "#2ef2ff" : "#ff2e63",
          0.38,
          2
        );
      }
      ctx.notify("VŨ ĐIỆU PHÂN THÂN! (2 Phân Thân 6s · +40% Tốc Đánh & +20% Crit)", "epic");
      return;
    }

    if (player.classId === "pixel_tinker") {
      // Giao Thức Siêu Mạch (7s): Drone locks priority targets ([Chroma+Volt]), heals self/allies/turrets/sec & upgrades ALL turrets to Super Cluster Mode!
      this._startAttackAnim(player, "cast_ult", 0.48, player.aimAngle, "ult_q", 3, "volt");
      player.droneTime = 7.0;
      player.droneTick = 0;
      for (const t of ctx.turrets) {
        t.superModeTime = Math.max(t.superModeTime ?? 0, 7.0);
        t.overclockTime = Math.max(t.overclockTime, 7.0);
        t.hp = t.maxHp;
        vfx.spawnPooled("heal-burst", { x: t.x, y: t.y - 6, scale: 1.0 });
        vfx.spawnDamageText(t.x, t.y - 16, "★ SIÊU PHÁO ĐẠN CHÙM!", { crit: true, color: "#ffe066" });
      }
      vfx.spawnPooled("heal-aoe", { x: player.x, y: player.y });
      ctx.notify("GIAO THỨC SIÊU MẠCH! (Drone Hồi HP Tổ Đội & Siêu Pháo Đạn Chùm · 7s)", "epic");
      return;
    }

    if (player.classId === "chroma_ranger") {
      // Săn Mồi Sắc Độ (7s): +30% ASPD, +20% SPD, +20% Armor Pen, +15% Range, -40% E CD, +1 Homing Arrow every LMB!
      this._startAttackAnim(player, "ranger_chromatic_hunt", 0.48, player.aimAngle, "ult_q", 3, "wind");
      player.chromaticHuntTime = 7.0;
      player.invuln = Math.max(player.invuln, 0.35);
      player.skillCd = Math.max(0, player.skillCd * 0.6);
      player.dashCd = 0;
      if ((player.rangerMaxAmmo ?? 0) > 0) {
        player.rangerAmmo = player.rangerMaxAmmo!;
        player.rangerReloadTimer = 0;
      }
      vfx.spawnLive("status/haste", {
        x: player.x,
        y: player.y,
        follow: player,
        options: { palette: PAL.cyber },
        priority: 4,
        maxLife: 2.0,
      });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        vfx.spawnPixelDot(
          player.x,
          player.y - 8,
          Math.cos(a) * 65,
          Math.sin(a) * 65 - 12,
          i % 2 === 0 ? "#38e89e" : "#ffe066",
          0.36,
          2
        );
      }
      ctx.notify("SĂN MỒI SẮC ĐỘ! (+30% ASPD, +20% SPD/Xuyên Giáp, -40% CD [E] · 7s)", "epic");
    }
  }

  /** Dash [Space] — consumes Class Resource & sets regenDelay (no slow-walk exhaustion), with i-frames, Combo-Offset & Chroma Dodge window */
  performDash(ctx: CombatContext, moveX: number, moveY: number) {
    const { player, vfx } = ctx;
    if (player.dashCd > 0) return;
    const cdef = getClassDef(player.classId);
    const res = cdef.resource;
    const dashCost = computeEffectiveResourceCost(res.costs.dash, player.staminaCostPct);
    if (dashCost > 0 && player.stamina < dashCost) {
      this._notifyInsufficientResource(ctx, dashCost, "Lướt [SPACE]");
      return;
    }
    if (dashCost > 0) {
      player.stamina = Math.max(0, player.stamina - dashCost);
      player.staminaRegenDelay = res.regenDelay;
    }
    const huntDashMult = player.classId === "chroma_ranger" && (player.chromaticHuntTime ?? 0) > 0 ? 0.55 : 1.0;
    const cdMult = Math.max(0.65, 1 + (player.skillCdPct || 0) / 200);
    player.dashCd = Math.max(0.45, cdef.baseStats.dashCooldown * huntDashMult * cdMult);
    player.exhausted = false;
    if (player.classId === "bit_rogue") {
      // Đột Kích Điểm Ảnh: 1.5s ambush window after Dash
      player.rogueAmbushTimer = 1.5;
    }

    // Dash-Offset: preserve current combo chain across a tactical dodge!
    if (player.comboTimer > 0) {
      player.dashComboPreserveTimer = 0.55;
      player.comboTimer = Math.max(player.comboTimer, 0.8);
    }
    if (player.classId === "chroma_ranger" && (player.precisionCombo ?? 0) > 0) {
      player.precisionComboTimer = Math.max(player.precisionComboTimer ?? 0, 4.5);
    }
    if (player.classId === "chroma_ranger" && (player.chromaticHuntTime ?? 0) > 0) {
      player.quickstepBuffTime = Math.max(player.quickstepBuffTime ?? 0, 2.5);
    }

    const ang = moveX !== 0 || moveY !== 0 ? Math.atan2(moveY, moveX) : player.aimAngle;
    if (player.attackAnimTime <= 0) {
      this._syncFacingFromAngle(player, ang);
    }
    const prevDashCtx = this._passiveCtx;
    this._passiveCtx = ctx;
    try {
      this._fx(ctx).onDash(ctx, this._passiveDmg06);
    } finally {
      this._passiveCtx = prevDashCtx;
    }
    player.dashing = 0.16;
    player.invuln = Math.max(player.invuln, 0.28);
    player.perfectDashWindow = 0.14; // First ~8.5 frames = Chroma Dodge window!
    player.dashVx = Math.cos(ang) * 295;
    player.dashVy = Math.sin(ang) * 295;
    sfx.playDash();

    vfx.spawnPooled(this._getDashPresetForClass(player.classId), {
      x: player.x,
      y: player.y - 9,
      angle: ang,
      layer: "back",
      scale: 0.94,
    });
    for (let i = 0; i < 6; i++) {
      vfx.spawnPixelDot(
        player.x + (Math.random() - 0.5) * 8,
        player.y - 6 + (Math.random() - 0.5) * 8,
        -Math.cos(ang) * (35 + Math.random() * 45),
        -Math.sin(ang) * (35 + Math.random() * 45),
        CHROMA_RAINBOW[i % CHROMA_RAINBOW.length],
        0.24,
        2
      );
    }

    // Wind Dancer passive (Lông Vũ Phong Lưu): Dash unleashes a 44px Wind gust spreading elements!
    if (player.hasWindDancer) {
      vfx.spawnPooled("ranger-shot", { x: player.x, y: player.y - 8, angle: ang, scale: 0.85 });
      const wdDmg = Math.max(4, Math.round(player.atk * 0.45));
      const snap = this._acquireEnemySnap(ctx.spawner.enemies);
      try {
        for (let ei = 0; ei < snap.length; ei++) {
          const e = snap[ei];
          const r = 46 + e.radius;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          if (Math.abs(dx) <= r && Math.abs(dy) <= r && dx * dx + dy * dy <= r * r) {
            this.damageEnemy(ctx, e, wdDmg, false, "hit-poison", "wind", 0, 0, 0.8);
          }
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    }

    // Exotic Dash Modifiers (balanced with ICDs!)
    if (this._consumeExoticMod(player, "mod_dash_frost_nova", 2.4)) {
      vfx.spawnPooled("ice-shatter", { x: player.x, y: player.y - 4, scale: 0.95 });
      const frostDmg = Math.max(5, Math.round(player.atk * 0.58));
      const snap = this._acquireEnemySnap(ctx.spawner.enemies);
      try {
        for (let ei = 0; ei < snap.length; ei++) {
          const e = snap[ei];
          const r = 54 + e.radius;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          if (Math.abs(dx) <= r && Math.abs(dy) <= r && dx * dx + dy * dy <= r * r) {
            e.slowTime = Math.max(e.slowTime, 2.6);
            this.damageEnemy(ctx, e, frostDmg, false, "hit-ice", "ice", 0, 0, 0.9);
          }
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    }
    if (this._consumeExoticMod(player, "mod_dash_glitch_bomb", 2.2)) {
      vfx.spawnLive("pixtel/frame-skip", {
        x: player.x,
        y: player.y,
        options: { actor: sprites.getHero(player.classId, 0).actor },
        priority: 3,
        maxLife: 0.85,
      });
      ctx.hazards.push({
        uid: nextEntityUid(),
        owner: "player",
        kind: "afterimage",
        x: player.x,
        y: player.y,
        radius: 42,
        delay: 0.6,
        age: 0,
        maxLife: 0.85,
        tickTimer: 0,
        damage: Math.round(player.atk * 1.35),
        triggered: false,
      });
    }
    if (this._consumeExoticMod(player, "mod_dash_quake_stomp", 2.4)) {
      vfx.spawnPooled("ground-slam-fire", { x: player.x, y: player.y, scale: 0.85 });
      vfx.spawnGroundDecal?.(player.x, player.y, "scorch", 1.0);
      const stompDmg = Math.max(6, Math.round(player.atk * 1.2));
      const snap = this._acquireEnemySnap(ctx.spawner.enemies);
      try {
        for (let ei = 0; ei < snap.length; ei++) {
          const e = snap[ei];
          const r = 52 + e.radius;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
          const dSq = dx * dx + dy * dy;
          if (dSq <= r * r) {
            const d = Math.sqrt(dSq) || 1;
            this.damageEnemy(ctx, e, stompDmg, false, "ground-slam", "quake", dx / d, dy / d, 1.8);
          }
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    }
  }

  /** Grants Stamina refund, Overdrive, E cooldown cut, and empowered Chroma Counter on Perfect Dash! */
  triggerChromaDodge(ctx: CombatContext) {
    const { player, vfx } = ctx;
    if (player.perfectDashWindow <= 0) return;
    player.perfectDashWindow = 0;
    player.invuln = Math.max(player.invuln, 0.32);
    player.stamina = Math.min(player.maxStamina, player.stamina + 18);
    player.exhausted = false;
    player.overdrive = Math.min(100, player.overdrive + 12);
    player.skillCd = Math.max(0, player.skillCd - 1.5);
    player.chromaCounterTimer = 2.2;
    player.bleachDebuffTime = 0;
    if (player.classId === "chroma_ranger") {
      player.quickstepBuffTime = Math.max(player.quickstepBuffTime ?? 0, 3.8);
      if ((player.rangerMaxAmmo ?? 0) > 0) {
        player.rangerAmmo = Math.min(player.rangerMaxAmmo!, (player.rangerAmmo ?? 0) + 1);
      }
    }

    sfx.playBlock();
    ctx.addHitstop(0.045);
    ctx.addShake(2.2);
    vfx.spawnPooled("crit-gold", { x: player.x, y: player.y - 6 });
    vfx.spawnDamageText(player.x, player.y - 16, "CHROMA DODGE!", {
      crit: true,
      color: "#ffe066",
    });
  }

  firePrismBeam(ctx: CombatContext, angle: number, mult = 2.0, elem?: ElementType) {
    const { player, vfx } = ctx;
    sfx.playLaser();
    ctx.addShake(3.6);
    const wpPos = this._weaponOrigin(player, angle, 12, ctx);
    const beamPal =
      elem === "fire" ? PAL.fire :
      elem === "ice" ? PAL.ice :
      elem === "nature" ? PAL.poison :
      elem === "volt" ? PAL.volt :
      elem === "void" ? PAL.neon :
      undefined;
    vfx.spawnLive("pixtel/prism-beam", {
      x: wpPos.x,
      y: wpPos.y,
      follow: player,
      offsetX: wpPos.x - player.x,
      offsetY: wpPos.y - player.y,
      angle,
      startTime: 0.04,
      options: beamPal ? { length: 165, palette: beamPal } : { length: 165 },
      priority: 5,
    });
    this._linePierceHit(
      ctx,
      player.x,
      player.y,
      angle,
      168,
      20,
      mult,
      elem ? ELEMENT_HIT_PRESET[elem] : "crit-gold",
      elem,
      2.0,
      "skill"
    );
  }

  private _spawnPlayerProj(
    ctx: CombatContext,
    p: {
      x: number;
      y: number;
      angle: number;
      speed: number;
      radius: number;
      damage: number;
      crit: boolean;
      pierce: number;
      maxLife: number;
      preset: string;
      element?: ElementType;
      hitPreset?: string;
      canOverclockTurret?: boolean;
      poiseMult?: number;
      hitStyle?: PlayerHitStyle;
      isFinisher?: boolean;
      finisherToken?: { refunded: boolean };
      homing?: boolean;
      ignoreUid?: number;
      boomerangTime?: number;
      returnToPlayer?: boolean;
      isRogueShuriken?: boolean;
      rogueCloneAppliesMark?: boolean;
      chainBounceCount?: number;
      chainBounceMult?: number;
      chainBounceRadius?: number;
      spreadExistingElementRadius?: number;
      isRangerMarkShot?: boolean;
      isRangerPiercingCharge?: boolean;
      knockbackCloseRange?: number;
      armorPenPct?: number;
      pierceFalloff?: number;
      weakPointBonusMult?: number;
      critDmgPct?: number;
      canMissCombo?: boolean;
      comboToken?: { hit: boolean; penalized: boolean };
      isBolt?: boolean;
      aoeRadius?: number;
      aoeDmgMult?: number;
      shatterMult?: number;
      arrowColor?: string;
      arrowTrailColor?: string;
    }
  ) {
    const uid = nextEntityUid();
    const hitSet = this._acquireNumSet();
    if (p.ignoreUid !== undefined) hitSet.add(p.ignoreUid);
    if (p.finisherToken || p.isFinisher) {
      this._finisherProjTokens.set(uid, p.finisherToken ?? { refunded: false });
    }
    if (p.comboToken) {
      this._comboShotTokens.set(uid, p.comboToken);
    }
    ctx.projectiles.push({
      uid,
      owner: "player",
      x: p.x,
      y: p.y,
      vx: Math.cos(p.angle) * p.speed,
      vy: Math.sin(p.angle) * p.speed,
      angle: p.angle,
      radius: p.radius,
      damage: p.damage,
      crit: p.crit,
      pierce: p.pierce,
      life: 0,
      maxLife: p.maxLife,
      preset: p.preset,
      element: p.element,
      hitSet,
      homing: p.homing,
      canOverclockTurret: p.canOverclockTurret,
      overclockedTurrets: undefined,
      hitPreset: p.hitPreset,
      poiseMult: p.poiseMult,
      hitStyle: p.hitStyle ?? (this._skillOverdriveSuppress > 0 ? "skill" : undefined),
      boomerangTime: p.boomerangTime,
      returnToPlayer: p.returnToPlayer,
      isRogueShuriken: p.isRogueShuriken,
      rogueCloneAppliesMark: p.rogueCloneAppliesMark,
      chainBounceCount: p.chainBounceCount,
      chainBounceMult: p.chainBounceMult,
      chainBounceRadius: p.chainBounceRadius,
      spreadExistingElementRadius: p.spreadExistingElementRadius,
      isRangerMarkShot: p.isRangerMarkShot,
      isRangerPiercingCharge: p.isRangerPiercingCharge,
      knockbackCloseRange: p.knockbackCloseRange,
      armorPenPct: p.armorPenPct,
      pierceFalloff: p.pierceFalloff,
      weakPointBonusMult: p.weakPointBonusMult,
      critDmgPct: p.critDmgPct,
      canMissCombo: p.canMissCombo,
      isBolt: p.isBolt,
      aoeRadius: p.aoeRadius,
      aoeDmgMult: p.aoeDmgMult,
      shatterMult: p.shatterMult,
      arrowColor: p.arrowColor,
      arrowTrailColor: p.arrowTrailColor,
    });
  }

  private _meleeArcHit(
    ctx: CombatContext,
    ox: number,
    oy: number,
    aimAngle: number,
    range: number,
    halfConeRad: number,
    mult: number,
    hitPreset: string,
    element?: ElementType,
    poiseMult = 1.0,
    isFinisher = false,
    hitStyle: PlayerHitStyle = isFinisher ? "heavy" : "light",
    finisherToken?: { refunded: boolean },
    fromPassive = false
  ): EnemyEntity[] {
    const { spawner, player } = ctx;
    const hitEnemies: EnemyEntity[] = [];
    const ambushWindowActive =
      !fromPassive && player.classId === "bit_rogue" && (player.rogueAmbushTimer ?? 0) > 0;
    let consumedAmbush = false;
    const snap = this._acquireEnemySnap(spawner.enemies);
    try {
      for (let ei = 0; ei < snap.length; ei++) {
        const e = snap[ei];
        if (!e || e.hp <= 0) continue;
        const r = range + e.radius;
        const dx = e.x - ox;
        const dy = e.y - oy;
        if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
        const dSq = dx * dx + dy * dy;
        if (dSq > r * r) continue;
        let hitCone = dSq < 256;
        if (!hitCone) {
          let diff = Math.atan2(dy, dx) - aimAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          hitCone = Math.abs(diff) <= halfConeRad;
        }
        if (hitCone) {
          const d = Math.sqrt(dSq) || 1;
          const behind = player.classId === "bit_rogue" && dx * e.facing > 0;
          const ambushHit = !fromPassive && player.classId === "bit_rogue" && (behind || ambushWindowActive);
          if (ambushWindowActive) consumedAmbush = true;
          const { dmg, crit } = this._rollDamage(
            ctx,
            mult,
            ambushHit ? 15 : 0,
            !!element,
            e,
            true,
            ambushHit ? 30 : 0
          );
          this.damageEnemy(
            ctx,
            e,
            dmg,
            crit,
            hitPreset,
            element,
            dx / d,
            dy / d,
            poiseMult,
            fromPassive,
            hitStyle
          );
          if (ambushHit && e.hp > 0) {
            this._applyRogueVoidMark(ctx, e, 1);
          }
          hitEnemies.push(e);
        }
      }
    } finally {
      this._releaseEnemySnap(snap);
    }
    if (consumedAmbush) {
      player.rogueAmbushTimer = 0;
    }

    if (hitEnemies.length > 0 && isFinisher && !fromPassive && (!finisherToken || !finisherToken.refunded)) {
      if (finisherToken) finisherToken.refunded = true;
      player.stamina = Math.min(player.maxStamina, player.stamina + 6);
      ctx.addHitstop(player.classId === "prism_knight" ? 0.045 : 0.04);
    }

    // Light Arena Chroma Totems (The Eraser Boss Phase 2/3)
    if (!fromPassive) {
      this._checkHitArenaTotems(ctx, ox, oy, range + 10, element);

      // Mine Ore & Crystal nodes
      const resR = range + 10;
      const resRSq = resR * resR;
      const resources = spawner.resources;
      for (let ri = 0; ri < resources.length; ri++) {
        const res = resources[ri];
        if (!res.alive) continue;
        const rdx = res.x - ox;
        const rdy = res.y - oy;
        if (Math.abs(rdx) <= resR && Math.abs(rdy) <= resR && rdx * rdx + rdy * rdy <= resRSq) {
          this.damageResource(ctx, res, Math.round(player.atk * mult));
        }
      }
    }
    return hitEnemies;
  }

  private _linePierceHit(
    ctx: CombatContext,
    ox: number,
    oy: number,
    angle: number,
    length: number,
    halfWidth: number,
    mult: number,
    hitPreset: string,
    element?: ElementType,
    poiseMult = 1.8,
    hitStyle?: PlayerHitStyle
  ): EnemyEntity[] {
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const hitEnemies: EnemyEntity[] = [];
    const snap = this._acquireEnemySnap(ctx.spawner.enemies);
    try {
      for (let ei = 0; ei < snap.length; ei++) {
        const e = snap[ei];
        if (!e || e.hp <= 0) continue;
        const rx = e.x - ox;
        const ry = e.y - oy;
        const along = rx * dirX + ry * dirY;
        if (along < -8 || along > length + e.radius) continue;
        const perp = Math.abs(rx * -dirY + ry * dirX);
        if (perp <= halfWidth + e.radius) {
          const { dmg, crit } = this._rollDamage(ctx, mult, 10, !!element, e, true);
          this.damageEnemy(ctx, e, dmg, crit, hitPreset, element, dirX, dirY, poiseMult, false, hitStyle);
          hitEnemies.push(e);
        }
      }
    } finally {
      this._releaseEnemySnap(snap);
    }

    const totems = ctx.spawner.arenaTotems;
    for (let ti = 0; ti < totems.length; ti++) {
      const totem = totems[ti];
      if (totem.lit) continue;
      const rx = totem.x - ox;
      const ry = totem.y - oy;
      const along = rx * dirX + ry * dirY;
      const perp = Math.abs(rx * -dirY + ry * dirX);
      if (along >= -6 && along <= length + 10 && perp <= halfWidth + 12) {
        this._lightArenaTotem(ctx, totem, element);
      }
    }

    const resources = ctx.spawner.resources;
    for (let ri = 0; ri < resources.length; ri++) {
      const res = resources[ri];
      if (!res.alive) continue;
      const rx = res.x - ox;
      const ry = res.y - oy;
      const along = rx * dirX + ry * dirY;
      if (along < 0 || along > length) continue;
      const perp = Math.abs(rx * -dirY + ry * dirX);
      if (perp <= halfWidth + 10) {
        this.damageResource(ctx, res, Math.round(ctx.player.atk * mult));
      }
    }
    return hitEnemies;
  }

  private _checkHitArenaTotems(
    ctx: CombatContext,
    x: number,
    y: number,
    radius: number,
    element?: ElementType
  ) {
    const totems = ctx.spawner.arenaTotems;
    if (totems.length === 0) return;
    const rSq = radius * radius;
    for (let ti = 0; ti < totems.length; ti++) {
      const totem = totems[ti];
      if (totem.lit) continue;
      const dx = totem.x - x;
      const dy = totem.y - y;
      if (Math.abs(dx) <= radius && Math.abs(dy) <= radius && dx * dx + dy * dy <= rSq) {
        this._lightArenaTotem(ctx, totem, element);
      }
    }
  }

  /**
   * 9-Element Arena Totem Resonance:
   * - Lighting a Totem imbues the player with that Totem's element (`totemSurgeElement` for 6s) & refunds +12 Stamina.
   * - Lighting >= 2 Totems triggers converging Prism Break on The Eraser!
   * - If lit using a reacting element (or Phase 3 Primordial Totems), triggers SUPER CONVERGENCE:
   *   12% Max HP True Damage, 5.5s Stagger, and spawns a `chroma_bloom` Sanctuary Field!
   */
  lightArenaTotemByIndex(ctx: CombatContext, totemIdx: number, hitElem?: ElementType) {
    const t = ctx.spawner.arenaTotems[totemIdx];
    if (t && !t.lit) {
      this._lightArenaTotem(ctx, t, hitElem);
    }
  }

  private _lightArenaTotem(
    ctx: CombatContext,
    totem: { element: InfusableElement; x: number; y: number; lit: boolean; hitFlash: number },
    hitElem?: ElementType
  ) {
    if (totem.lit) return;
    const meta = ELEMENT_META[totem.element];
    let eraser: EnemyEntity | undefined;
    const enemies = ctx.spawner.enemies;
    for (let ei = 0; ei < enemies.length; ei++) {
      if (enemies[ei].defId === "boss_the_eraser") {
        eraser = enemies[ei];
        break;
      }
    }
    if (
      (eraser?.phase ?? 0) >= 3 &&
      hitElem !== "prism" &&
      (!hitElem || normalizeElement(hitElem) !== totem.element)
    ) {
      ctx.vfx.spawnDamageText(totem.x, totem.y - 14, `CẦN ${meta.shortLabel}!`, {
        color: "#ff6655",
      });
      sfx.playBlock();
      return;
    }
    if (ctx.isCoopGuest) {
      const idx = ctx.spawner.arenaTotems.indexOf(totem as never);
      totem.hitFlash = 0.25;
      sfx.playWaypoint();
      ctx.vfx.spawnPooled("collect-burst", { x: totem.x, y: totem.y - 6 });
      ctx.player.totemSurgeElement = totem.element;
      ctx.player.totemSurgeTimer = 6.0;
      if (idx >= 0) ctx.onCoopClientLightTotem?.(idx, hitElem);
      return;
    }
    totem.lit = true;
    totem.hitFlash = 0.25;
    const reactedOnStrike =
      hitElem !== undefined && normalizeElement(hitElem) !== totem.element;

    ctx.player.totemSurgeElement = totem.element;
    ctx.player.totemSurgeTimer = 6.0;
    ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 12);

    sfx.playWaypoint();
    ctx.vfx.spawnPooled("collect-burst", { x: totem.x, y: totem.y - 6 });
    ctx.colorSys.triggerWave(totem.x, totem.y, 76, 220);
    ctx.vfx.spawnDamageText(
      totem.x,
      totem.y - 16,
      `TRỤ ${meta.shortLabel} THỨC TỈNH!`,
      {
        crit: true,
        color: meta.color,
      }
    );

    const litTotems = this._litTotemsScratch;
    litTotems.length = 0;
    const allTotems = ctx.spawner.arenaTotems;
    for (let ti = 0; ti < allTotems.length; ti++) {
      if (allTotems[ti].lit) litTotems.push(allTotems[ti]);
    }
    if (litTotems.length >= 2) {
      if (eraser) {
        const tA = litTotems[0].element;
        const tB = litTotems[1].element;
        const pairSpec = REACTION_BY_KEY.get(makeReactionKey(tA, tB));
        const isSuperResonance = reactedOnStrike || eraser.phase >= 3;

        for (let ti = 0; ti < litTotems.length; ti++) {
          const t = litTotems[ti];
          const dx = eraser.x - t.x;
          const dy = eraser.y - t.y;
          const ang = Math.atan2(dy, dx);
          const dist = Math.sqrt(dx * dx + dy * dy);
          ctx.vfx.spawnLive("pixtel/prism-beam", {
            x: t.x,
            y: t.y - 8,
            angle: ang,
            options: { length: dist, palette: isSuperResonance ? PAL.volt : PAL.cyber },
            priority: 6,
          });
        }
        litTotems.length = 0;
        ctx.spawner.arenaTotems.length = 0;
        eraser.totemChannelTimer = 0;
        eraser.bleachShield = 0;
        eraser.enrageBuffTime = 0;
        eraser.stunTime = isSuperResonance ? 5.2 : 4.5;
        eraser.vulnTime = isSuperResonance ? 7.0 : 6.0;
        const pct = isSuperResonance ? 0.12 : 0.08;
        const trueDmg = Math.round(eraser.maxHp * pct);
        eraser.hp = Math.max(1, eraser.hp - trueDmg);
        ctx.player.stamina = ctx.player.maxStamina;
        ctx.player.overdrive = Math.min(100, ctx.player.overdrive + 50);
        ctx.colorSys.triggerWave(eraser.x, eraser.y, 280, 320);

        if (isSuperResonance) {
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "player",
            kind: "chroma_bloom",
            x: ctx.player.x,
            y: ctx.player.y,
            radius: 54,
            delay: 0,
            age: 0,
            maxLife: 4.5,
            tickTimer: 0.5,
            damage: 0,
            triggered: true,
          });
        }

        ctx.addShake(6.5);
        ctx.addHitstop(0.08);
        sfx.playExplosion();
        const tag = pairSpec ? pairSpec.shortTag : "PRISM BREAK";
        ctx.vfx.spawnDamageText(eraser.x, eraser.y - 22, `${tag} -${trueDmg}!`, {
          crit: true,
          color: pairSpec?.color ?? "#ffe066",
        });
        ctx.notify(
          `CỘNG HƯỞNG TRỤ [${ELEMENT_META[tA].shortLabel} + ${ELEMENT_META[tB].shortLabel} → ${pairSpec?.vnName ?? "Phá Khiên"}]! THE ERASER SỤP ĐỔ (${eraser.stunTime.toFixed(1)}s)!`,
          "epic"
        );
      }
    }
  }

  damageResource(
    ctx: CombatContext,
    res: {
      def: { id?: string; biome?: BiomeId; dropItemId: string; dropQty: [number, number]; respawnSec: number };
      x: number;
      y: number;
      hp: number;
      alive: boolean;
      respawnTimer: number;
      hitFlash: number;
    },
    rawDmg: number
  ) {
    if (!res.alive) return;
    res.hp -= Math.max(8, rawDmg);
    res.hitFlash = 0.14;
    ctx.vfx.spawnPooled("mine-hit", { x: res.x, y: res.y - 4 });
    ctx.addShake(1.4);

    if (res.hp <= 0) {
      res.alive = false;
      res.respawnTimer = res.def.respawnSec;
      sfx.playMine(true);
      ctx.vfx.spawnPooled("mine-break", { x: res.x, y: res.y - 2 });
      const worldMapId = (ctx.world as { mapId?: MapId | null } | undefined)?.mapId ?? undefined;
      const mapId: MapId = ctx.mapId ?? worldMapId ?? res.def.biome ?? "meadow";
      const sourceId = res.def.id ?? "";
      const restoredBiome = ctx.colorSys.unlockedWaypoints.size > 0;
      const delegated =
        Boolean(sourceId) &&
        Boolean(getMapSourceLootTable(mapId, "mine", sourceId)) &&
        Boolean(
          ctx.onRequestAuthoritativeLoot?.({
            mapId,
            sourceKind: "mine",
            sourceId,
            x: res.x,
            y: res.y,
            restoredBiome,
          })
        );
      let displayQty = 0;
      if (!delegated) {
        if (sourceId && getMapSourceLootTable(mapId, "mine", sourceId)) {
          const minMapLevel = MAP_CATALOG[mapId].minLevel;
          const outcome = rollMapSourceLoot({
            mapId,
            sourceKind: "mine",
            sourceId,
            playerLevel: Math.max(ctx.player.level, minMapLevel),
            luck:
              ctx.luckRating ??
              derivePlayerLuckRating({
                crit: ctx.player.crit,
                elementBonus: ctx.player.elementBonus,
                level: ctx.player.level,
              }),
            classId: ctx.player.classId,
            restoredBiome,
            pityCounters: ctx.pityCounters,
          });
          ctx.onPityCountersUpdated?.(outcome.pityCounters);
          if (outcome.goldBonus > 0) {
            ctx.spawner.spawnGoldLoot(res.x - 4, res.y + 4, outcome.goldBonus);
          }
          for (const d of outcome.drops) {
            ctx.spawner.spawnItemLoot(res.x, res.y, d.itemId, d.qty, d.enhanceLevel);
            displayQty += d.qty;
          }
        } else {
          const [minQ, maxQ] = res.def.dropQty;
          const qty = minQ + Math.floor(Math.random() * (maxQ - minQ + 1));
          ctx.spawner.spawnItemLoot(res.x, res.y, res.def.dropItemId, qty);
          displayQty = qty;
        }
      }
      ctx.stats.mined += 1;
      const completed = ctx.quests.recordEvent("mine_resource", res.def.dropItemId, 1);
      for (const q of completed) {
        sfx.playQuestComplete();
        ctx.notify(`Hoàn thành mục tiêu nhiệm vụ: ${q.title}! Quay về gặp NPC.`, "good");
      }
      ctx.vfx.spawnDamageText(
        res.x,
        res.y - 10,
        displayQty > 0 ? `+${displayQty} ORE` : "MINED!",
        { color: "#ffe066" }
      );
    } else {
      sfx.playMine(false);
    }
  }

  private _findCoopTargetPos(ctx: CombatContext, id: string): { x: number; y: number } {
    const coopTargets = ctx.coopTargets;
    if (coopTargets) {
      for (let i = 0; i < coopTargets.length; i++) {
        if (coopTargets[i].id === id) return coopTargets[i];
      }
    }
    return ctx.player;
  }

  damageEnemy(
    ctx: CombatContext,
    e: EnemyEntity,
    rawDamage: number,
    crit: boolean,
    hitPreset = "hit-cyan",
    element?: ElementType,
    kbX = 0,
    kbY = 0,
    poiseMult = 1.0,
    fromPassive = false,
    hitStyle: PlayerHitStyle = poiseMult >= 1.55 ? "heavy" : poiseMult >= 1.25 ? "skill" : "light",
    remoteAttacker?: RemoteAttackerOverride,
    armorPenOverridePct?: number,
    hitWeakPoint = false
  ): number {
    if (e.hp <= 0 || ctx.spawner.enemies.indexOf(e) < 0) return 0;

    if (ctx.isCoopGuest) {
      e.hitFlash = 0.13;
      sfx.playHit(crit);
      ctx.vfx.spawnPooled(crit ? "crit-gold" : hitPreset, { x: e.x, y: e.y - 6 });
      if (!ctx.suppressOptimisticHitText) {
        ctx.vfx.spawnDamageText(e.x, e.y - 10, crit ? `CRIT!` : `HIT`, {
          crit,
          color: crit ? "#ffe25a" : "#ffffff",
        });
      }
      if (this._skillOverdriveSuppress === 0 && !fromPassive && (hitStyle === "light" || hitStyle === "heavy")) {
        const lmbOd = getClassResource(ctx.player.classId).overdriveGain.lmb;
        ctx.player.overdrive = Math.min(100, ctx.player.overdrive + lmbOd);
      }
      const resolvedArmorPenPct = Math.min(85, Math.max(0, armorPenOverridePct ?? ctx.player.armorPenPct ?? 0));
      const resolvedPoiseBreakPct = Math.min(80, Math.max(0, ctx.player.poiseBreakPct ?? 0));
      ctx.onCoopClientHitEnemy?.({
        enemyUid: e.uid,
        rawDamage,
        crit,
        hitPreset,
        element,
        kbX,
        kbY,
        poiseMult,
        hitStyle,
        armorPenPct: resolvedArmorPenPct,
        poiseBreakPct: resolvedPoiseBreakPct,
        ...(hitWeakPoint ? { hitWeakPoint: true } : {}),
      });
      return 0;
    }

    const partySize = this._getCoopPartySize(ctx);

    // Trigger Boss Territory Lock-In on first hit against any Boss!
    if (e.isBoss && ctx.onBossLockTrigger && !ctx.getBossLock?.()) {
      ctx.onBossLockTrigger(e);
    }

    const edef = ENEMIES[e.defId];
    const normEl = element ? normalizeElement(element) : undefined;

    // Striking an enemy marked with `chroma` (Dấu Sắc Độ) refunds Stamina, HP & [E] CDR for local attacker
    if (e.element === "chroma" && !remoteAttacker) {
      ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 3);
      const microHeal = Math.max(1, Math.round(ctx.player.maxHp * 0.015));
      ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + microHeal);
      ctx.player.skillCd = Math.max(0, ctx.player.skillCd - 0.15);
    }

    const attackerAtk = remoteAttacker?.atk ?? ctx.player.atk;
    // Blight Decay (`void + nature`): consecutive hits deal bonus Void decay chip!
    const decayChip = e.blightDecayTime > 0 ? Math.max(2, Math.round(attackerAtk * 0.22)) : 0;

    // Smooth DEF mitigation + Phase/Endgame resilience + Level-Gap toughness penalty + Armor Penetration
    const phaseArmorMult =
      e.vulnTime > 0 ? 0.45 : e.phase >= 3 ? 1.45 : e.phase >= 2 ? 1.25 : e.enrageBuffTime > 0 ? 1.25 : 1.0;
    const armorPen = Math.min(
      85,
      Math.max(0, armorPenOverridePct ?? (remoteAttacker ? (remoteAttacker.armorPenPct ?? 0) : ctx.player.armorPenPct ?? 0))
    );
    const effDef = e.def * phaseArmorMult * (e.level >= 12 && e.vulnTime <= 0 ? 1.15 : 1.0) * (1 - armorPen / 100);
    const defMult = 100 / (100 + effDef * 2.8);
    const partyMitMult = partySize > 1 ? 1 / (1 + (partySize - 1) * 0.12) : 1.0;
    const attackerLevel = remoteAttacker ? remoteAttacker.level : ctx.player.level;
    const gapMult = computeDungeonCarryDamageMultiplier(
      attackerLevel,
      e.level,
      Boolean(ctx.inDungeonRoom)
    );
    const weaponInst = ctx.inv?.equipment?.weapon;
    const weaponDef = weaponInst ? ITEMS[weaponInst.defId] : undefined;
    const weaponTier = remoteAttacker?.weaponTier ?? (weaponDef ? getItemTier(weaponDef) : 1);
    const activeMapId: MapId =
      ctx.mapId ??
      ((ctx.world as { mapId?: MapId | null } | undefined)?.mapId ?? undefined) ??
      e.biome;
    const mapRecommendedTier =
      MAP_RECOMMENDED_TIER[activeMapId] ??
      maxAllowedEquipTierForLevel(MAP_CATALOG[activeMapId]?.recommendedLevel ?? 1);
    const weaponTierMult = computeRegionalWeaponTierMultiplier(
      weaponTier,
      mapRecommendedTier,
      Boolean(edef?.isBoss || e.isBoss)
    );
    let mitigated =
      Math.max(2, Math.round(rawDamage * defMult * gapMult * weaponTierMult * partyMitMult)) + decayChip;
    if (e.vulnTime > 0) {
      mitigated = Math.round(mitigated * 1.38 * (hitStyle === "light" ? 1 : 1.2));
    }
    if ((e.staggeredTime ?? 0) > 0) {
      mitigated = Math.round(mitigated * 1.35);
    }

    // Elite Affix: Kháng Nguyên Tố (45% damage reduction against resisted element -> forces reaction rotation!)
    if (e.eliteAffixes?.includes("elem_resist") && normEl && normEl === e.resistElement) {
      mitigated = Math.max(1, Math.round(mitigated * 0.55));
      if (!fromPassive && e.hitFlash <= 0.01) {
        ctx.vfx.spawnDamageText(e.x, e.y - 22, "KHÁNG HỆ!", { color: "#ffaa33" });
      }
    }

    if (!remoteAttacker && gapMult < 0.7 && Date.now() - this.lastLevelWarnTime > 4500) {
      this.lastLevelWarnTime = Date.now();
      ctx.notify(`Địch LV.${e.level} vượt cấp bạn (LV.${ctx.player.level})! Hãy lên cấp & luyện trang bị.`, "warn");
    }

    // Bruiser Frontal Bleach Shield: flanking behind a regular Shielder/Bruiser bypasses frontal shield (+35% backstab)!
    const attackerPos = remoteAttacker ? this._findCoopTargetPos(ctx, remoteAttacker.id) : ctx.player;
    const isBruiserBackstab =
      !e.isBoss &&
      Boolean(e.frontShieldActive) &&
      e.bleachShield > 0 &&
      ((attackerPos.x - e.x) * e.facing < -3 || (kbX !== 0 && kbX * e.facing > 0.25));

    // Bleach Shield (White Armor) absorbs 55% HP damage until shattered by Poise / Quake / Reactions!
    if (e.bleachShield > 0 && !isBruiserBackstab) {
      const weaknessBonus =
        normEl && (normEl === edef?.elementWeakness || normEl === "quake" || normEl === "prism")
          ? 1.3
          : 1.0;
      const stylePoise = hitStyle === "heavy" ? 1.55 : hitStyle === "skill" ? 1.3 : 0.72;
      const poiseBonusPct = remoteAttacker
        ? Math.min(80, Math.max(0, remoteAttacker.poiseBreakPct ?? 0))
        : (ctx.player.poiseBreakPct || 0);
      const poiseBreak = Math.round(
        rawDamage * poiseMult * stylePoise * weaknessBonus * (1 + poiseBonusPct / 100)
      );
      e.bleachShield = Math.max(0, e.bleachShield - poiseBreak);
      mitigated = Math.max(1, Math.round(mitigated * 0.45));

      if (e.bleachShield <= 0) {
        this._triggerGuardBreak(ctx, e);
      }
    } else if (isBruiserBackstab) {
      mitigated = Math.round(mitigated * 1.35);
      if (!fromPassive) {
        ctx.vfx.spawnDamageText(e.x, e.y - 20, "LÉN LƯNG!", { crit: true, color: "#ff77cc" });
      }
    }

    if (e.guardTime > 0) {
      if (hitStyle === "light") {
        mitigated = Math.max(1, Math.round(mitigated * 0.55));
        ctx.vfx.spawnPooled(e.defId === "root_golem" ? "hit-poison" : "hit-cyan", {
          x: e.x,
          y: e.y - 8,
          scale: 0.72,
        });
      } else {
        e.guardTime = 0;
        ctx.vfx.spawnPooled("crit-gold", { x: e.x, y: e.y - 8, scale: 0.78 });
        ctx.vfx.spawnImpactSparks?.(
          e.x,
          e.y - 8,
          Math.atan2(e.y - attackerPos.y, e.x - attackerPos.x),
          "#ffe066",
          7
        );
        ctx.vfx.spawnDamageText(e.x, e.y - 18, "GUARD CRACK!", { crit: true, color: "#ffe066" });
      }
    }

    mitigated = clampBossSingleHitDamage(e, mitigated, partySize);
    if (!Number.isFinite(mitigated) || mitigated < 0) mitigated = 0;
    e.hp = Number.isFinite(e.hp) ? e.hp - mitigated : 0;

    // Hit feedback separation: Regular mobs get crisp 60-70ms white flash + knockback;
    // Bosses are 100% knockback immune and trigger local ±1.5px micro-shake via hurtTilt!
    e.hitFlash = e.isBoss ? 0.09 : 0.07;
    e.hurtTilt = 0.16;

    // Record MMO Threat Table (Prism Knight generates ×2.5 Threat on N3 / Charge / Heavy / Skill / Shield / Q!)
    const attackerId = remoteAttacker ? remoteAttacker.id : "__host__";
    const attackerClassId: ClassId | undefined = remoteAttacker
      ? remoteAttacker.classId
      : ctx.player.classId;
    const isTankThreatSkill =
      hitStyle === "heavy" ||
      hitStyle === "skill" ||
      (!remoteAttacker &&
        (ctx.player.comboStep === 2 || ctx.player.stormTime > 0 || ctx.player.shieldTime > 0));
    recordEnemyThreat(e, attackerId, mitigated, attackerClassId, isTankThreatSkill);

    // Elite Affix: Liên Kết (shares 30% damage to up to 3 nearby allies within 92px cleanly without recursion)
    if (!fromPassive && e.eliteAffixes?.includes("soul_link") && mitigated > 3) {
      const shareDmg = Math.max(1, Math.round(mitigated * 0.3));
      let linkedCount = 0;
      const snap = this._acquireEnemySnap(ctx.spawner.enemies);
      try {
        for (let ai2 = 0; ai2 < snap.length; ai2++) {
          if (linkedCount >= 3) break;
          const ally = snap[ai2];
          if (ally.uid === e.uid || ally.hp <= 0) continue;
          const adx = ally.x - e.x;
          const ady = ally.y - e.y;
          if (Math.abs(adx) > 92 || Math.abs(ady) > 92 || adx * adx + ady * ady > 8464) continue;
          linkedCount++;
          ally.hp = Math.max(0, ally.hp - shareDmg);
          ally.hitFlash = 0.07;
          ctx.vfx.spawnDamageText(ally.x, ally.y - 14, `-${shareDmg}`, { color: "#5ef2ff" });
          if (ally.hp <= 0) {
            this._killEnemy(ctx, ally);
          }
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    }

    if (e.state === "patrol") {
      e.state = "aggro";
      e.alertTimer = 0.65;
      this._alertCampPack(ctx, e);
    }

    // Bosses are 100% knockback immune (local micro-shake replaces sliding); regular mobs get crisp knockback!
    const kb = e.isBoss ? 0 : 7;
    if (kb > 0 && (kbX !== 0 || kbY !== 0)) {
      ctx.world.moveWithCollision(e, kbX * kb, kbY * kb, e.radius * 0.7);
    }

    sfx.playHit(crit);
    ctx.vfx.spawnPooled(crit ? "crit-gold" : hitPreset, { x: e.x, y: e.y - 6 });
    if (!fromPassive && (crit || hitStyle === "heavy" || hitStyle === "skill" || poiseMult >= 1.3)) {
      const sparkAngle =
        kbX !== 0 || kbY !== 0
          ? Math.atan2(kbY, kbX)
          : Math.atan2(e.y - attackerPos.y, e.x - attackerPos.x);
      const isHeavyOrSkill = hitStyle === "heavy" || hitStyle === "skill" || poiseMult >= 1.3;
      const sparkCount = crit && isHeavyOrSkill ? 10 : crit ? 8 : hitStyle === "heavy" ? 7 : 5;
      ctx.vfx.spawnImpactSparks?.(
        e.x,
        e.y - 6,
        sparkAngle,
        sparkColorForHit(crit, normEl, hitStyle),
        sparkCount
      );
    }
    ctx.vfx.spawnDamageText(e.x, e.y - 10, crit ? `CRIT ${mitigated}!` : `${mitigated}`, {
      crit,
      color: e.vulnTime > 0 ? "#ff9944" : crit ? "#ffe25a" : "#ffffff",
    });

    if (crit && !remoteAttacker) {
      ctx.addShake(2.0);
      ctx.addHitstop(0.025);
      // Exotic Nhẫn Mưa Sao Băng: Crits call a falling meteor (ICD 3.0s)
      if (this._consumeExoticMod(ctx.player, "mod_crit_meteor", 3.0)) {
        ctx.vfx.spawnLive("pixtel/boss-telegraph", {
          x: e.x,
          y: e.y,
          options: { radius: 24, shape: "circle", palette: PAL.fire },
          priority: 3,
          maxLife: 0.42,
        });
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "player",
          kind: "meteor",
          x: e.x,
          y: e.y,
          radius: 32,
          delay: 0.38,
          age: 0,
          maxLife: 0.62,
          tickTimer: 0,
          damage: Math.round(ctx.player.atk * 1.45),
          triggered: false,
        });
      }
    }

    if (this._skillOverdriveSuppress === 0 && !remoteAttacker && !fromPassive && (hitStyle === "light" || hitStyle === "heavy")) {
      const lmbOd = getClassResource(ctx.player.classId).overdriveGain.lmb;
      const odGain =
        lmbOd * (e.isWorldBoss && ctx.colorSys.unlockedWaypoints.size >= 8 ? 1.5 : 1.0);
      ctx.player.overdrive = Math.min(100, ctx.player.overdrive + odGain);
    }

    let crossPlayerReaction = false;
    if (element) {
      crossPlayerReaction = this._applyElement(ctx, e, element, remoteAttacker);
    }

    if (!fromPassive && this._teamResonanceSuppress === 0) {
      mitigated += this._resolveTeamElementalResonance(
        ctx,
        e,
        attackerId,
        mitigated,
        crossPlayerReaction
      );
    }

    if (!fromPassive && (hitStyle === "heavy" || hitStyle === "skill")) {
      this._interruptCounter(ctx, e, hitStyle === "heavy" ? "PARRY BREAK!" : "SKILL BREAK!");
    }
    if (!fromPassive) this._registerCounterPressure(ctx, e, hitStyle, remoteAttacker);

    if (!fromPassive && !remoteAttacker) {
      const prevPassiveCtx = this._passiveCtx;
      this._passiveCtx = ctx;
      try {
        this._fx(ctx).onHit(ctx, e, mitigated, crit, this._onHitOpts);
      } finally {
        this._passiveCtx = prevPassiveCtx;
      }
    }

    if (!Number.isFinite(e.hp) || e.hp <= 0) {
      e.hp = 0;
      this._killEnemy(ctx, e);
    }
    return mitigated;
  }

  private _registerCounterPressure(
    ctx: CombatContext,
    e: EnemyEntity,
    hitStyle: PlayerHitStyle,
    remoteAttacker?: RemoteAttackerOverride
  ) {
    const profile = ENEMY_COUNTER_PROFILES[e.defId];
    if (
      !profile ||
      hitStyle === "skill" ||
      (e.counterWindupTime ?? 0) > 0 ||
      e.hp <= 0 ||
      e.stunTime > 0 ||
      (e.counterCooldown ?? 0) > 0
    ) {
      return;
    }
    if ((e.counterPressureTimer ?? 0) <= 0) e.counterPressure = 0;
    e.counterPressure = (e.counterPressure ?? 0) + 1;
    e.counterPressureTimer = profile.pressureWindow;
    if (e.counterPressure < profile.threshold) return;

    e.counterPressure = 0;
    e.counterWindupTime = profile.windup;
    const tgt = remoteAttacker ? this._findCoopTargetPos(ctx, remoteAttacker.id) : ctx.player;
    e.counterAngle = Math.atan2(tgt.y - e.y, tgt.x - e.x);
    e.alertTimer = profile.windup;
    e.aiTimer = Math.max(e.aiTimer, profile.windup);
    ctx.vfx.spawnDamageText(e.x, e.y - 18, "!", { crit: true, color: "#ff6655" });
    ctx.vfx.spawnLive("pixtel/boss-telegraph", {
      x: e.x,
      y: e.y,
      options: { radius: profile.range, shape: "circle", palette: PAL.fire },
      priority: 4,
      maxLife: profile.windup,
    });
  }

  private _interruptCounter(ctx: CombatContext, e: EnemyEntity, label: string) {
    if ((e.counterWindupTime ?? 0) <= 0) return;
    e.counterWindupTime = 0;
    e.counterPressure = 0;
    e.counterCooldown = 2.2;
    e.stunTime = Math.max(e.stunTime, 0.42);
    e.vulnTime = Math.max(e.vulnTime, 2.4);
    ctx.vfx.spawnPooled("crit-gold", { x: e.x, y: e.y - 8, scale: 0.9 });
    ctx.vfx.spawnDamageText(e.x, e.y - 20, label, { crit: true, color: "#ffe066" });
    ctx.addHitstop(0.035);
  }

  private _triggerGuardBreak(ctx: CombatContext, e: EnemyEntity) {
    const brokeStaggerCheck = e.isBoss && (e.staggerChannelTimer ?? 0) > 0;
    e.bleachShield = 0;
    e.frontShieldActive = false;
    e.staggerChannelTimer = 0;
    e.bossComboPending = undefined;
    const staggerDur = brokeStaggerCheck ? 3.5 : e.isBoss ? 2.6 : 1.4;
    e.stunTime = Math.max(e.stunTime, staggerDur);
    e.vulnTime = Math.max(e.vulnTime, 4.5);
    if (e.isBoss) {
      e.staggeredTime = Math.max(e.staggeredTime ?? 0, staggerDur);
      e.weakPointActive = true;
      e.weakPointAngle = Math.atan2(ctx.player.y - e.y, ctx.player.x - e.x);
    }
    ctx.addShake(brokeStaggerCheck ? 5.2 : 4.0);
    ctx.addHitstop(brokeStaggerCheck ? 0.075 : 0.068);
    sfx.playExplosion();
    ctx.vfx.spawnPooled("crit-gold", { x: e.x, y: e.y - 8, scale: brokeStaggerCheck ? 1.25 : 1.0 });
    ctx.vfx.spawnImpactSparks?.(
      e.x,
      e.y - 8,
      Math.atan2(e.y - ctx.player.y, e.x - ctx.player.x),
      brokeStaggerCheck ? "#ffe066" : "#5ef2ff",
      brokeStaggerCheck ? 14 : 10
    );
    ctx.vfx.spawnGroundDecal?.(e.x, e.y, "quake", brokeStaggerCheck ? 1.35 : 1.05);
    ctx.vfx.spawnDamageText(e.x, e.y - 22, brokeStaggerCheck ? "STAGGER BREAK!" : "GUARD BREAK!", {
      crit: true,
      color: brokeStaggerCheck ? "#ffe066" : "#5ef2ff",
    });
    if (brokeStaggerCheck) {
      ctx.notify("⚡ PHÁ CHIÊU THÀNH CÔNG! Boss CHOÁNG 3.5s (+35% DMG) & lộ Điểm Yếu!", "epic");
    } else if (e.isBoss) {
      ctx.notify("ĐÃ PHÁ VỠ GIÁP NHIỄU TRẮNG! Boss bị choáng & lộ Điểm Yếu (+35% DMG)!", "epic");
    }
  }

  private _damageShieldPct(ctx: CombatContext, e: EnemyEntity, pctOfMax: number, flatMin: number) {
    if (e.bleachShield <= 0) return;
    const refMax = Math.max(e.maxBleachShield, e.bleachShield);
    const shred = Math.max(flatMin, Math.round(refMax * pctOfMax));
    e.bleachShield = Math.max(0, e.bleachShield - shred);
    if (e.bleachShield <= 0) {
      this._triggerGuardBreak(ctx, e);
    }
  }

  private _pullEnemiesAround(ctx: CombatContext, cx: number, cy: number, radius: number, pullPx: number) {
    const enemies = ctx.spawner.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const o = enemies[i];
      const r = radius + o.radius;
      const dx = cx - o.x;
      const dy = cy - o.y;
      if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
      const dSq = dx * dx + dy * dy;
      if (dSq > 16 && dSq <= r * r) {
        const d = Math.sqrt(dSq);
        const amt = o.isBoss ? pullPx * 0.35 : pullPx;
        ctx.world.moveWithCollision(o, (dx / d) * amt, (dy / d) * amt, o.radius * 0.7);
      }
    }
  }

  private _knockbackEnemiesAround(ctx: CombatContext, cx: number, cy: number, radius: number, pushPx: number) {
    const enemies = ctx.spawner.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const o = enemies[i];
      const r = radius + o.radius;
      const dx = o.x - cx;
      const dy = o.y - cy;
      if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
      const dSq = dx * dx + dy * dy;
      if (dSq <= r * r) {
        const d = Math.sqrt(dSq) || 1;
        const amt = o.isBoss ? pushPx * 0.35 : pushPx;
        ctx.world.moveWithCollision(o, (dx / d) * amt, (dy / d) * amt, o.radius * 0.7);
      }
    }
  }

  private _aoeReactionSplash(
    ctx: CombatContext,
    primary: EnemyEntity,
    radius: number,
    splashDmg: number,
    spreadAura?: InfusableElement
  ): number {
    const partySize = this._getCoopPartySize(ctx);
    const tunedSplash = Math.max(2, Math.round(splashDmg * 0.45));
    let hitCount = 1;
    const px = primary.x;
    const py = primary.y;
    const snap = this._acquireEnemySnap(ctx.spawner.enemies);
    try {
      for (let i = 0; i < snap.length; i++) {
        const other = snap[i];
        if (other === primary) continue;
        if (hitCount >= 4) break;
        const r = radius + other.radius;
        const dx = other.x - px;
        const dy = other.y - py;
        if (Math.abs(dx) > r || Math.abs(dy) > r || dx * dx + dy * dy > r * r) continue;
        hitCount++;
        other.hp -= clampBossSingleHitDamage(other, tunedSplash, partySize);
        other.hitFlash = 0.13;
        if (spreadAura && !other.element) {
          other.element = spreadAura;
          other.elementTime = 4.5;
          if (spreadAura === "fire") other.burnTime = Math.max(other.burnTime, 2.0);
          if (spreadAura === "ice") other.slowTime = Math.max(other.slowTime, 2.5);
          if (spreadAura === "nature") other.poisonTime = Math.max(other.poisonTime, 2.5);
        }
        if (other.hp <= 0) this._killEnemy(ctx, other);
      }
    } finally {
      this._releaseEnemySnap(snap);
    }
    return hitCount;
  }

  private _resolveTeamElementalResonance(
    ctx: CombatContext,
    e: EnemyEntity,
    attackerId: string,
    mitigated: number,
    crossPlayerReaction: boolean
  ): number {
    let tracker = this._teamResonanceTrackers.get(e.uid);
    if (!tracker) {
      if (this._teamResonanceTrackers.size >= 256) {
        this._teamResonanceTrackers.clear();
      }
      tracker = {
        lastAttackerId: attackerId,
        lastHitTime: this._simTime,
        auraOwnerId: null,
        icdUntil: -Infinity,
      };
      this._teamResonanceTrackers.set(e.uid, tracker);
    }

    const prevAttackerId = tracker.lastAttackerId;
    const hasRecentPartnerHit =
      prevAttackerId !== attackerId && this._simTime - tracker.lastHitTime <= 2.5;
    let bonusDmg = 0;

    if ((hasRecentPartnerHit || crossPlayerReaction) && this._simTime >= tracker.icdUntil) {
      tracker.icdUntil = this._simTime + 4.0;
      bonusDmg = Math.max(1, Math.round(mitigated * 0.08));
      if (e.hp > 0) {
        e.hp = Math.max(0, e.hp - bonusDmg);
      }
      if (!ctx.player.downed && ctx.player.hp > 0) {
        const dx = ctx.player.x - e.x;
        const dy = ctx.player.y - e.y;
        if (
          attackerId === "__host__" ||
          prevAttackerId === "__host__" ||
          (Math.abs(dx) <= 420 && Math.abs(dy) <= 420 && dx * dx + dy * dy <= 176400)
        ) {
          ctx.player.overdrive = Math.min(100, ctx.player.overdrive + 5);
        }
      }
      ctx.colorSys.triggerWave(e.x, e.y, 44, 150);
      ctx.vfx.spawnPooled("explode-plasma", { x: e.x, y: e.y - 6, scale: 0.78 });
      ctx.vfx.spawnGroundDecal?.(e.x, e.y, "void", 1.15);
      ctx.vfx.spawnDamageText(e.x, e.y - 26, `✦ CỘNG HƯỞNG TỔ ĐỘI! +${bonusDmg}`, {
        crit: true,
        color: "#ff88f2",
      });
      ctx.onCoopReactionVfx?.({
        x: e.x,
        y: e.y,
        tag: "✦ CỘNG HƯỞNG TỔ ĐỘI!",
        color: "#ff88f2",
      });
    }

    tracker.lastAttackerId = attackerId;
    tracker.lastHitTime = this._simTime;
    return bonusDmg;
  }

  /**
   * 9-Element Reaction Matrix:
   * - 6 Original Reactions (fire, ice, nature, volt)
   * - 22 Expanded Reactions (void, chroma, wind, quake)
   * - Universal Prismatic Refraction (`prism`): triggers peak reaction WITHOUT removing Primer aura + fires 3 homing bolts!
   */
  private _applyElement(
    ctx: CombatContext,
    e: EnemyEntity,
    rawIncoming: ElementType,
    remoteAttacker?: RemoteAttackerOverride
  ): boolean {
    const incoming = normalizeElement(rawIncoming);
    const existing = e.element ? normalizeElement(e.element) : null;
    const attackerId = remoteAttacker ? remoteAttacker.id : "__host__";
    let tracker = this._teamResonanceTrackers.get(e.uid);
    if (!tracker) {
      if (this._teamResonanceTrackers.size >= 256) {
        this._teamResonanceTrackers.clear();
      }
      tracker = {
        lastAttackerId: attackerId,
        lastHitTime: this._simTime,
        auraOwnerId: null,
        icdUntil: -Infinity,
      };
      this._teamResonanceTrackers.set(e.uid, tracker);
    }

    if (existing && existing !== incoming && e.reactionIcd <= 0) {
      this._interruptCounter(ctx, e, "REACTION!");
      e.reactionIcd = 0.85;
      const prevAuraOwner = tracker.auraOwnerId;
      const crossPlayerReaction = Boolean(prevAuraOwner && prevAuraOwner !== attackerId);
      const coatingBonus = !remoteAttacker && ctx.player.coatingTime > 0 ? 20 : 0;
      const bloomBonus = !remoteAttacker && ctx.player.chromaBloomBonusTime > 0 ? 15 : 0;
      const baseElemBonus = remoteAttacker
        ? (remoteAttacker.elementBonus ?? 0)
        : (ctx.player.elementBonus || 0);
      const elemScale =
        (1 + (baseElemBonus + coatingBonus + bloomBonus) / 100) *
        (!remoteAttacker && ctx.player.hasReactionAmp ? 1.25 : 1.0);

      // Local Chroma Splash pushes back Bleached fog!
      ctx.colorSys.triggerWave(e.x, e.y, 48, 180);
      ctx.stats.reactionsTriggered = (ctx.stats.reactionsTriggered ?? 0) + 1;

      if (!remoteAttacker) {
        if (ctx.player.hasReactionAmp) {
          ctx.player.overdrive = Math.min(100, ctx.player.overdrive + 6);
        }
        if (ctx.player.hasChromaBlessing) {
          const blessHeal = Math.max(2, Math.round(ctx.player.maxHp * 0.04));
          ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + blessHeal);
          ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 10);
        }
        if (ctx.inv.getWeaponEnhanceLevel() >= 10) {
          const heal = Math.max(2, Math.round(ctx.player.maxHp * 0.04));
          ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + heal);
        }
      }

      const doneReacts = ctx.quests.recordEvent("trigger_reaction", undefined, 1);
      for (let qi = 0; qi < doneReacts.length; qi++) {
        sfx.playQuestComplete();
        ctx.notify(`Hoàn thành mục tiêu nhiệm vụ: ${doneReacts[qi].title}!`, "good");
      }

      // === C. SPECIAL RULE WITH PRISM: PRISMATIC REFRACTION ===
      if (incoming === "prism" || existing === "prism") {
        const baseElem = (incoming === "prism" ? existing : incoming) as InfusableElement;
        const partner = PRISM_PEAK_PARTNER[baseElem] ?? "fire";
        // Preserve underlying aura!
        e.element = baseElem;
        e.elementTime = 5.0;
        tracker.auraOwnerId = prevAuraOwner ?? attackerId;

        // Trigger the strongest reaction of that element + 3 homing refraction bolts!
        this._executePairReaction(ctx, e, baseElem, partner, elemScale, true, remoteAttacker);
        if (!remoteAttacker && ctx.player.classId === "chroma_mage") {
          this._triggerMageResonancePassive(ctx, e);
        }

        const boltCount = this._collectNearestEnemies(ctx.spawner.enemies, e.x, e.y, Infinity, false, 3, e);
        const bT0 = boltCount > 0 ? this._nearestBuf[0] : undefined;
        const bT1 = boltCount > 1 ? this._nearestBuf[1] : undefined;
        const bT2 = boltCount > 2 ? this._nearestBuf[2] : undefined;
        const boltAtk = remoteAttacker?.atk ?? ctx.player.atk;
        const boltDmg = Math.max(4, Math.round(boltAtk * 0.35 * (1 + (elemScale - 1) * 0.65)));
        for (let bIdx = 0; bIdx < 3; bIdx++) {
          const tgt =
            boltCount === 0
              ? undefined
              : bIdx % boltCount === 0
                ? bT0
                : bIdx % boltCount === 1
                  ? bT1
                  : bT2;
          const ang = tgt
            ? Math.atan2(tgt.y - e.y, tgt.x - e.x) + (bIdx - 1) * 0.08
            : (bIdx * Math.PI * 2) / 3;
          this._spawnPlayerProj(ctx, {
            x: e.x,
            y: e.y - 4,
            angle: ang,
            speed: 265,
            radius: 5,
            damage: boltDmg,
            crit: false,
            pierce: 0,
            maxLife: 0.72,
            preset: "proj-amber",
            element: baseElem,
            hitPreset: "crit-gold",
            homing: true,
            ignoreUid: e.uid,
          });
        }
        ctx.vfx.spawnDamageText(e.x, e.y - 26, `KHÚC XẠ CẦU VỒNG!`, {
          crit: true,
          color: "#ff88f2",
        });
        return crossPlayerReaction;
      }

      // Consume primer aura for standard 2-element reactions (some chroma reactions re-apply chroma below!)
      e.element = null;
      e.elementTime = 0;
      this._executePairReaction(
        ctx,
        e,
        existing as InfusableElement,
        incoming as InfusableElement,
        elemScale,
        false,
        remoteAttacker
      );
      tracker.auraOwnerId = e.element ? attackerId : null;
      if (!remoteAttacker && ctx.player.classId === "chroma_mage") {
        this._triggerMageResonancePassive(ctx, e);
      }
      return crossPlayerReaction;
    }

    // Apply base aura when no reaction triggered
    if (incoming !== "prism") {
      const wasSameAura = e.element === incoming && e.elementTime > 2.5;
      e.element = incoming;
      e.elementTime = 5.0;
      tracker.auraOwnerId = attackerId;
      if (!wasSameAura) {
        sfx.playElementAura(incoming);
      }
      if (incoming === "fire") e.burnTime = Math.max(e.burnTime, 3.2);
      else if (incoming === "ice") e.slowTime = Math.max(e.slowTime, 3.0);
      else if (incoming === "nature") e.poisonTime = Math.max(e.poisonTime, 3.6);
      else if (incoming === "void") {
        e.enrageBuffTime = 0; // Void strips enemy buff!
        if (!e.isBoss) {
          const actor = remoteAttacker ? this._findCoopTargetPos(ctx, remoteAttacker.id) : ctx.player;
          const dx = actor.x - e.x;
          const dy = actor.y - e.y;
          const dSq = dx * dx + dy * dy;
          if (dSq > 196) {
            const d = Math.sqrt(dSq);
            ctx.world.moveWithCollision(e, (dx / d) * 6, (dy / d) * 6, e.radius * 0.7);
          }
        }
      } else if (incoming === "chroma") {
        ctx.colorSys.triggerWave(e.x, e.y, 26, 140);
      } else if (incoming === "quake") {
        this._damageShieldPct(ctx, e, 0.08, 14);
      }
    }
    return false;
  }

  private _executePairReaction(
    ctx: CombatContext,
    e: EnemyEntity,
    a: InfusableElement,
    b: InfusableElement,
    elemScale: number,
    fromPrism: boolean,
    remoteAttacker?: RemoteAttackerOverride
  ) {
    const pair = a <= b ? `${a}+${b}` : `${b}+${a}`;
    const spec = REACTION_BY_KEY.get(pair);
    const mult = spec?.atkMult ?? 1.5;
    const attackerAtk = remoteAttacker?.atk ?? ctx.player.atk;
    const attackerPos = remoteAttacker ? this._findCoopTargetPos(ctx, remoteAttacker.id) : ctx.player;
    const reactScale = 1 + (elemScale - 1) * 0.65;
    const dmg = Math.max(4, Math.round(attackerAtk * mult * reactScale));
    let appliedDmg = clampBossSingleHitDamage(e, dmg, this._getCoopPartySize(ctx));
    if (!Number.isFinite(appliedDmg) || appliedDmg < 0) appliedDmg = 0;
    const color = spec?.color ?? "#ffe066";
    const label = spec?.shortTag ?? "PHẢN ỨNG";

    e.hp = Number.isFinite(e.hp) ? e.hp - appliedDmg : 0;
    sfx.playReaction(a, b, fromPrism);
    ctx.onCoopReactionVfx?.({ x: e.x, y: e.y, tag: `${label}!`, color });
    const reactionDecal: GroundDecalKind =
      a === "void" || b === "void"
        ? "void"
        : a === "quake" || b === "quake"
          ? "quake"
          : a === "fire" || b === "fire"
            ? "scorch"
            : a === "ice" || b === "ice"
              ? "frost"
              : a === "volt" || b === "volt"
                ? "volt"
                : "quake";
    ctx.vfx.spawnGroundDecal?.(e.x, e.y, reactionDecal, fromPrism ? 1.25 : 1.0);
    ctx.vfx.spawnImpactSparks?.(
      e.x,
      e.y - 6,
      Math.atan2(e.y - attackerPos.y, e.x - attackerPos.x),
      color,
      fromPrism ? 9 : 6
    );

    if (pair === "fire+ice") {
      // Sốc Nhiệt (Thermal Shatter): 1.85x ATK, -25% DEF 4s, 36px ice shard splash
      e.vulnTime = Math.max(e.vulnTime, 4.0);
      this._damageShieldPct(ctx, e, 0.22, 40);
      this._aoeReactionSplash(ctx, e, 36, Math.round(dmg * 0.65));
      ctx.vfx.spawnPooled("explode-fire", { x: e.x, y: e.y - 4 });
      ctx.vfx.spawnPooled("ice-shatter", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
      ctx.addShake(3.2);
    } else if (pair === "fire+nature") {
      // Bùng Độc Viêm (Toxic Eruption): 56px AoE + 3.5s Acid Pool (0.35x ATK / 0.5s)
      this._aoeReactionSplash(ctx, e, 56, Math.round(dmg * 0.75));
      ctx.vfx.spawnPooled("explode-plasma", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
      ctx.hazards.push({
        uid: nextEntityUid(),
        owner: "player",
        kind: "acid_pool",
        x: e.x,
        y: e.y,
        radius: 36,
        delay: 0,
        age: 0,
        maxLife: 3.5,
        tickTimer: 0.5,
        damage: Math.max(4, Math.round(attackerAtk * 0.35)),
        triggered: true,
      });
    } else if (pair === "ice+nature") {
      // Kết Tinh Bào Tử (Cryo-Root): Root 1.8s (Boss slow 45% 2.5s) + %maxHP corrosion (capped 2.2x ATK)
      const hpCorrosion = clampBossSingleHitDamage(
        e,
        Math.min(Math.round(attackerAtk * 2.2), Math.round(e.maxHp * 0.06))
      );
      e.hp -= hpCorrosion;
      e.rootTime = e.isBoss ? 0 : Math.max(e.rootTime, 1.8);
      e.slowTime = Math.max(e.slowTime, 2.8);
      e.poisonTime = Math.max(e.poisonTime, 3.5);
      ctx.vfx.spawnPooled("ice-nova", { x: e.x, y: e.y - 4 });
      ctx.vfx.spawnPooled("acid-splash", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
    } else if (pair === "ice+volt") {
      // Siêu Dẫn Lăng Kính (Superconduct): Chain up to 4 targets in 72px, Micro-Stun 0.4s & +15% Crit taken 5s
      e.critVulnTime = Math.max(e.critVulnTime, 5.0);
      e.vulnTime = Math.max(e.vulnTime, 4.0);
      if (!e.isBoss) e.stunTime = Math.max(e.stunTime, 0.4);
      ctx.vfx.spawnPooled("zap-hit", { x: e.x, y: e.y - 4 });
      sfx.playLaser();
      let chains = 1;
      const ex = e.x;
      const ey = e.y;
      const snap = this._acquireEnemySnap(ctx.spawner.enemies);
      try {
        for (let oi = 0; oi < snap.length; oi++) {
          const other = snap[oi];
          if (other === e) continue;
          if (chains >= 4) break;
          const r = 72 + other.radius;
          const dx = other.x - ex;
          const dy = other.y - ey;
          if (Math.abs(dx) > r || Math.abs(dy) > r || dx * dx + dy * dy > r * r) continue;
          chains++;
          other.hp -= clampBossSingleHitDamage(other, Math.round(dmg * 0.85));
          other.critVulnTime = Math.max(other.critVulnTime, 5.0);
          if (!other.isBoss) other.stunTime = Math.max(other.stunTime, 0.4);
          other.hitFlash = 0.14;
          ctx.vfx.spawnPooled("zap-hit", { x: other.x, y: other.y - 4 });
          if (other.hp <= 0) this._killEnemy(ctx, other);
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    } else if (pair === "fire+volt") {
      // Quá Tải Xung Kích (Overload Blast): 1.6x ATK, Knockback 26px, shreds 40% Bleach Shield!
      this._damageShieldPct(ctx, e, 0.4, 95);
      const ang = Math.atan2(e.y - attackerPos.y, e.x - attackerPos.x);
      const kb = e.isBoss ? 10 : 26;
      ctx.world.moveWithCollision(e, Math.cos(ang) * kb, Math.sin(ang) * kb, e.radius * 0.7);
      ctx.vfx.spawnPooled("explode-fire", { x: e.x, y: e.y - 4 });
      ctx.vfx.spawnPooled("zap-hit", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
      ctx.addShake(3.6);
    } else if (pair === "nature+volt") {
      // Xúc Tác Mạch Sáng (Catalyze): +16 Stamina & +10 Overdrive [Q] + 2 Chroma Motes
      if (!remoteAttacker) {
        ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 16);
        ctx.player.exhausted = false;
        ctx.player.overdrive = Math.min(100, ctx.player.overdrive + 10);
        ctx.vfx.spawnPooled("heal-burst", { x: ctx.player.x, y: ctx.player.y - 6 });
        sfx.playOverdrive();
      }
    } else if (pair === "fire+void") {
      // Phản Vật Chất Hỏa (Void Flare Burst): 52px AoE, pulls nearby enemies inward & strips buffs!
      e.enrageBuffTime = 0;
      this._pullEnemiesAround(ctx, e.x, e.y, 52, 16);
      this._aoeReactionSplash(ctx, e, 52, Math.round(dmg * 0.75));
      this._damageShieldPct(ctx, e, 0.25, 45);
      ctx.vfx.spawnPooled("explode-plasma", { x: e.x, y: e.y - 4 });
      ctx.vfx.spawnPooled("explode-fire", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
      ctx.addShake(3.2);
    } else if (pair === "ice+void") {
      // Đóng Băng Hư Vô (Null Frost): 48px frost zone 2.5s, 45% slow & +18% Normal/Charge DMG taken!
      e.slowTime = Math.max(e.slowTime, 2.8);
      e.normalAmpTime = Math.max(e.normalAmpTime, 3.5);
      ctx.vfx.spawnPooled("ice-nova", { x: e.x, y: e.y - 4 });
      ctx.hazards.push({
        uid: nextEntityUid(),
        owner: "player",
        kind: "null_frost",
        x: e.x,
        y: e.y,
        radius: 48,
        delay: 0,
        age: 0,
        maxLife: 2.5,
        tickTimer: 0.4,
        damage: Math.max(3, Math.round(attackerAtk * 0.25)),
        triggered: true,
      });
      sfx.playExplosion();
    } else if (pair === "void+volt") {
      // Đoản Mạch Hư Không (Void Arc): Chain up to 4 targets (1.35x ATK) & Disrupt 2.2s!
      e.disruptTime = Math.max(e.disruptTime, 2.2);
      e.enrageBuffTime = 0;
      ctx.vfx.spawnPooled("zap-hit", { x: e.x, y: e.y - 4 });
      sfx.playLaser();
      let chains = 1;
      const ex = e.x;
      const ey = e.y;
      const snap = this._acquireEnemySnap(ctx.spawner.enemies);
      try {
        for (let oi = 0; oi < snap.length; oi++) {
          const other = snap[oi];
          if (other === e) continue;
          if (chains >= 4) break;
          const r = 76 + other.radius;
          const dx = other.x - ex;
          const dy = other.y - ey;
          if (Math.abs(dx) > r || Math.abs(dy) > r || dx * dx + dy * dy > r * r) continue;
          chains++;
          other.hp -= clampBossSingleHitDamage(other, Math.round(dmg * 0.82));
          other.disruptTime = Math.max(other.disruptTime, 2.2);
          other.hitFlash = 0.14;
          ctx.vfx.spawnPooled("zap-hit", { x: other.x, y: other.y - 4 });
          if (other.hp <= 0) this._killEnemy(ctx, other);
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    } else if (pair === "nature+void") {
      // Thối Rữa Hư Không (Blight Decay): spreads Void decay & amplifies consecutive hits for 3.0s
      e.blightDecayTime = Math.max(e.blightDecayTime, 3.0);
      e.poisonTime = Math.max(e.poisonTime, 3.0);
      const enemies = ctx.spawner.enemies;
      for (let oi = 0; oi < enemies.length; oi++) {
        const other = enemies[oi];
        if (other === e) continue;
        const dx = other.x - e.x;
        const dy = other.y - e.y;
        if (Math.abs(dx) <= 50 && Math.abs(dy) <= 50 && dx * dx + dy * dy <= 2500) {
          other.blightDecayTime = Math.max(other.blightDecayTime, 3.0);
          other.poisonTime = Math.max(other.poisonTime, 2.5);
        }
      }
      ctx.vfx.spawnPooled("acid-splash", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
    } else if (pair === "chroma+fire") {
      // Nhật Thực Sắc Lửa (Chroma Ignis): 58px burst (1.65x ATK), heals +10% HP & re-applies Chroma mark!
      if (!remoteAttacker) {
        const heal = Math.max(4, Math.round(ctx.player.maxHp * 0.1));
        ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + heal);
        ctx.vfx.spawnPooled("heal-burst", { x: ctx.player.x, y: ctx.player.y - 6 });
      }
      if (!fromPrism) {
        e.element = "chroma";
        e.elementTime = 4.5;
      }
      this._aoeReactionSplash(ctx, e, 58, Math.round(dmg * 0.72), "chroma");
      ctx.colorSys.triggerWave(e.x, e.y, 72, 210);
      ctx.vfx.spawnPooled("explode-fire", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
    } else if (pair === "chroma+volt") {
      // Cực Quang Xung Điện (Chroma Surge): Chain up to 4 targets, +18 Stamina & -0.8s [E] CD!
      if (!remoteAttacker) {
        ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 18);
        ctx.player.exhausted = false;
        ctx.player.skillCd = Math.max(0, ctx.player.skillCd - 0.8);
        sfx.playOverdrive();
      }
      ctx.vfx.spawnPooled("zap-hit", { x: e.x, y: e.y - 4 });
      let chains = 1;
      const ex = e.x;
      const ey = e.y;
      const snap = this._acquireEnemySnap(ctx.spawner.enemies);
      try {
        for (let oi = 0; oi < snap.length; oi++) {
          const other = snap[oi];
          if (other === e) continue;
          if (chains >= 4) break;
          const r = 74 + other.radius;
          const dx = other.x - ex;
          const dy = other.y - ey;
          if (Math.abs(dx) > r || Math.abs(dy) > r || dx * dx + dy * dy > r * r) continue;
          chains++;
          other.hp -= clampBossSingleHitDamage(other, Math.round(dmg * 0.8));
          other.hitFlash = 0.14;
          ctx.vfx.spawnPooled("zap-hit", { x: other.x, y: other.y - 4 });
          if (other.hp <= 0) this._killEnemy(ctx, other);
        }
      } finally {
        this._releaseEnemySnap(snap);
      }
    } else if (pair === "chroma+nature") {
      // Nở Rộ Sắc Màu (Chroma Bloom): 54px radiant sanctuary 3.5s (heals & +15% Element Bonus inside)
      ctx.colorSys.triggerWave(e.x, e.y, 76, 210);
      ctx.vfx.spawnPooled("heal-aoe", { x: e.x, y: e.y });
      ctx.hazards.push({
        uid: nextEntityUid(),
        owner: "player",
        kind: "chroma_bloom",
        x: e.x,
        y: e.y,
        radius: 54,
        delay: 0,
        age: 0,
        maxLife: 3.5,
        tickTimer: 0.6,
        damage: 0,
        triggered: true,
      });
      sfx.playOverdrive();
    } else if (pair === "chroma+ice") {
      // Lăng Kính Băng Sắc (Chroma Cryo): 1.55x ATK, slows & marks target to grant extra resources on kill
      e.slowTime = Math.max(e.slowTime, 3.5);
      e.chromaSlowBonusTime = Math.max(e.chromaSlowBonusTime, 5.0);
      this._aoeReactionSplash(ctx, e, 50, Math.round(dmg * 0.68));
      ctx.vfx.spawnPooled("ice-shatter", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
    } else if (pair === "fire+wind") {
      // Bão Lửa Cuốn (Firestorm Vortex): 54px fire cyclone, pulls, burns 2.0s & spreads Fire aura!
      e.burnTime = Math.max(e.burnTime, 2.2);
      this._pullEnemiesAround(ctx, e.x, e.y, 54, 14);
      this._aoeReactionSplash(ctx, e, 54, Math.round(dmg * 0.78), "fire");
      ctx.vfx.spawnPooled("explode-fire", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
    } else if (pair === "ice+wind") {
      // Gió Tuyết Cắt (Cryo Gale): 1.6x ATK frost gale, 40% slow 2.5s & light knockback
      e.slowTime = Math.max(e.slowTime, 2.5);
      this._aoeReactionSplash(ctx, e, 52, Math.round(dmg * 0.75), "ice");
      this._knockbackEnemiesAround(ctx, ctx.player.x, ctx.player.y, 56, 12);
      ctx.vfx.spawnPooled("ice-nova", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
    } else if (pair === "volt+wind") {
      // Lốc Sét Cộng Hưởng (Arc Tempest): bounces shock gale, 0.35s micro-stun & refunds Stamina per target!
      if (!e.isBoss) e.stunTime = Math.max(e.stunTime, 0.35);
      const hits = this._aoeReactionSplash(ctx, e, 68, Math.round(dmg * 0.8), "volt");
      if (!remoteAttacker) {
        ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + Math.min(18, hits * 4));
      }
      ctx.vfx.spawnPooled("zap-hit", { x: e.x, y: e.y - 4 });
      sfx.playLaser();
    } else if (pair === "nature+wind") {
      // Lốc Bào Tử Rừng (Spore Cyclone): 56px spore vortex pulls enemies & spreads 2.5s poison!
      e.poisonTime = Math.max(e.poisonTime, 2.5);
      this._pullEnemiesAround(ctx, e.x, e.y, 56, 14);
      this._aoeReactionSplash(ctx, e, 56, Math.round(dmg * 0.75), "nature");
      ctx.vfx.spawnPooled("acid-splash", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
    } else if (pair === "void+wind") {
      // Xoáy Hư Không (Void Maëlstrom): Strong pull 58px (1.7x ATK) & Disrupts enemy aim 2.0s!
      e.disruptTime = Math.max(e.disruptTime, 2.0);
      e.enrageBuffTime = 0;
      this._pullEnemiesAround(ctx, e.x, e.y, 58, 22);
      this._aoeReactionSplash(ctx, e, 58, Math.round(dmg * 0.8));
      ctx.vfx.spawnPooled("explode-plasma", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
      ctx.addShake(3.2);
    } else if (pair === "chroma+wind") {
      // Lốc Sắc Cầu Vồng (Chroma Gust): spreads Chroma mark & grants player +18% SPD / Stamina regen 3.0s!
      if (!remoteAttacker) {
        ctx.player.chromaGustTime = Math.max(ctx.player.chromaGustTime, 3.0);
        ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 10);
        sfx.playOverdrive();
      }
      if (!fromPrism) {
        e.element = "chroma";
        e.elementTime = 4.5;
      }
      this._aoeReactionSplash(ctx, e, 56, Math.round(dmg * 0.75), "chroma");
      ctx.colorSys.triggerWave(e.x, e.y, 70, 200);
      ctx.vfx.spawnPooled("crit-gold", { x: e.x, y: e.y - 4 });
    } else if (pair === "fire+quake") {
      // Địa Nhiệt Bùng Nổ (Magma Quake): 60px AoE (1.8x ATK), 24px knockback & 35% Bleach Shield shred!
      this._damageShieldPct(ctx, e, 0.35, 85);
      this._aoeReactionSplash(ctx, e, 60, Math.round(dmg * 0.8));
      this._knockbackEnemiesAround(ctx, e.x, e.y, 60, 24);
      ctx.vfx.spawnPooled("ground-slam", { x: e.x, y: e.y });
      ctx.vfx.spawnPooled("explode-fire", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
      ctx.addShake(4.0);
    } else if (pair === "quake+volt") {
      // Sét Chấn Động (Thunder Slam): 1.5x ATK shock slam, massive Stagger / Bleach Shield break!
      this._damageShieldPct(ctx, e, 0.42, 100);
      if (!e.isBoss) e.stunTime = Math.max(e.stunTime, 0.85);
      this._aoeReactionSplash(ctx, e, 56, Math.round(dmg * 0.78));
      ctx.vfx.spawnPooled("ground-slam", { x: e.x, y: e.y });
      ctx.vfx.spawnPooled("zap-hit", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
      ctx.addShake(3.8);
    } else if (pair === "ice+quake") {
      // Băng Nứt Địa Chấn (Tectonic Shatter): 1.75x ATK, shreds DEF & empowers next Charged Attack +35%!
      e.vulnTime = Math.max(e.vulnTime, 4.5);
      if (!remoteAttacker) {
        ctx.player.tectonicChargeBonus = true;
        ctx.player.quickChargeTimer = Math.max(ctx.player.quickChargeTimer, 2.0);
      }
      this._damageShieldPct(ctx, e, 0.3, 70);
      this._aoeReactionSplash(ctx, e, 54, Math.round(dmg * 0.75));
      ctx.vfx.spawnPooled("ground-slam", { x: e.x, y: e.y });
      ctx.vfx.spawnPooled("ice-shatter", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
      ctx.addShake(3.6);
    } else if (pair === "nature+quake") {
      // Động Đất Rừng Sâu (Root Tremor): 56px tremor, roots 1.2s (or slows Boss) & stuns small mobs!
      if (e.isBoss) {
        e.slowTime = Math.max(e.slowTime, 2.5);
      } else {
        e.rootTime = Math.max(e.rootTime, 1.2);
        e.stunTime = Math.max(e.stunTime, 0.45);
      }
      this._aoeReactionSplash(ctx, e, 56, Math.round(dmg * 0.75));
      ctx.vfx.spawnPooled("ground-slam", { x: e.x, y: e.y });
      ctx.vfx.spawnPooled("boss-thorns", { x: e.x, y: e.y });
      sfx.playExplosion();
    } else if (pair === "quake+wind") {
      // Chấn Phong Địa Chấn (Quake Gale): 1.75x ATK shockwave gale, strong knockback & heavy Stagger!
      this._damageShieldPct(ctx, e, 0.38, 90);
      this._aoeReactionSplash(ctx, e, 60, Math.round(dmg * 0.8));
      this._knockbackEnemiesAround(ctx, attackerPos.x, attackerPos.y, 64, 24);
      ctx.vfx.spawnPooled("ground-slam", { x: e.x, y: e.y });
      sfx.playExplosion();
      ctx.addShake(3.8);
    } else if (pair === "chroma+void") {
      // Nhật Thực Hư Sắc (Chroma Eclipse)
      e.enrageBuffTime = 0;
      if (!remoteAttacker) {
        ctx.player.overdrive = Math.min(100, ctx.player.overdrive + 12);
      }
      ctx.colorSys.triggerWave(e.x, e.y, 80, 220);
      this._aoeReactionSplash(ctx, e, 56, Math.round(dmg * 0.78));
      ctx.vfx.spawnPooled("explode-plasma", { x: e.x, y: e.y - 4 });
      sfx.playExplosion();
    } else if (pair === "quake+void") {
      // Sụp Đổ Trọng Trường (Gravity Collapse)
      e.enrageBuffTime = 0;
      this._pullEnemiesAround(ctx, e.x, e.y, 58, 18);
      this._damageShieldPct(ctx, e, 0.35, 85);
      this._aoeReactionSplash(ctx, e, 58, Math.round(dmg * 0.8));
      ctx.vfx.spawnPooled("ground-slam", { x: e.x, y: e.y });
      sfx.playExplosion();
      ctx.addShake(3.8);
    } else {
      // Địa Mạch Thất Sắc (chroma+quake)
      if (!remoteAttacker) {
        ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 14);
      }
      if (!fromPrism) {
        e.element = "chroma";
        e.elementTime = 4.5;
      }
      this._damageShieldPct(ctx, e, 0.32, 75);
      this._aoeReactionSplash(ctx, e, 58, Math.round(dmg * 0.78), "chroma");
      ctx.colorSys.triggerWave(e.x, e.y, 74, 210);
      ctx.vfx.spawnPooled("ground-slam", { x: e.x, y: e.y });
      sfx.playExplosion();
    }

    // Seasonal Vòng Hoa Xuân Sắc: Elemental reactions heal +4% MaxHP (ICD 4.0s)
    if (!remoteAttacker && this._consumeExoticMod(ctx.player, "mod_spring_bloom_heal", 4.0)) {
      const hAmt = Math.max(4, Math.round(ctx.player.maxHp * 0.04));
      ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + hAmt);
      ctx.vfx.spawnPooled("heal-burst", { x: ctx.player.x, y: ctx.player.y - 8, scale: 0.72 });
    }

    ctx.vfx.spawnDamageText(e.x, e.y - 18, `${label} ${appliedDmg}!`, {
      crit: true,
      color,
    });
  }

  private _killEnemy(ctx: CombatContext, e: EnemyEntity) {
    this._teamResonanceTrackers.delete(e.uid);
    const enemies = ctx.spawner.enemies;
    const idx = enemies.indexOf(e);
    if (idx < 0) return;
    if (e.hp > 0) e.hp = 0;
    const last = enemies.pop()!;
    if (idx < enemies.length) enemies[idx] = last;
    if (e.defId === "boss_the_eraser") {
      ctx.spawner.arenaTotems.length = 0;
    }

    // Chroma Cryo bonus when defeating a slowed enemy marked by Chroma Cryo!
    if (e.chromaSlowBonusTime > 0) {
      ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 14);
      ctx.player.overdrive = Math.min(100, ctx.player.overdrive + 8);
    }

    if (ctx.player.hasEnergySiphon) {
      ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + Math.round(ctx.player.maxStamina * 0.08));
      ctx.player.overdrive = Math.min(100, ctx.player.overdrive + 6);
    }

    // Bit Rogue [E] Ảnh Kích Đột Nhập: hạ gục mục tiêu mang dấu ấn giảm 50% hồi chiêu [E]!
    if (
      ctx.player.classId === "bit_rogue" &&
      ((e.rogueDeathMarkTime ?? 0) > 0 || (e.voidMarkStacks ?? 0) > 0)
    ) {
      ctx.player.skillCd = Math.max(0, ctx.player.skillCd * 0.5);
      ctx.vfx.spawnDamageText(ctx.player.x, ctx.player.y - 22, "⚡ -50% CD [E]!", {
        crit: true,
        color: "#ff66d8",
      });
    }

    this._fx(ctx).onKill(ctx, e);

    const edef = ENEMIES[e.defId];
    ctx.stats.kills += 1;
    if (ctx.player.maxHp > 0 && ctx.player.hp > 0 && ctx.player.hp <= ctx.player.maxHp * 0.15) {
      ctx.onClutchKill?.();
    }

    ctx.vfx.spawnPooled(e.isBoss ? "explode-plasma" : "death-poof", { x: e.x, y: e.y - 6 });
    if (e.biome === "meadow") {
      ctx.vfx.spawnPooled("acid-splash", { x: e.x, y: e.y - 5, scale: e.isBoss ? 1.15 : 0.8 });
      if (e.isBoss) ctx.vfx.spawnPooled("heal-aoe", { x: e.x, y: e.y - 4 });
    } else if (e.biome === "quartz") {
      ctx.vfx.spawnPooled("ice-shatter", { x: e.x, y: e.y - 5, scale: e.isBoss ? 1.15 : 0.85 });
      if (e.isBoss || e.defId === "quartz_knight") {
        ctx.vfx.spawnPooled("ice-nova", { x: e.x, y: e.y - 4, scale: 0.88 });
      }
    } else if (e.biome === "amber") {
      ctx.vfx.spawnPooled("explode-fire", { x: e.x, y: e.y - 6, scale: e.isBoss ? 1.2 : 0.9 });
      if (e.isBoss) ctx.vfx.spawnPooled("ground-slam-fire", { x: e.x, y: e.y });
    } else {
      ctx.vfx.spawnPooled("explode-void", { x: e.x, y: e.y - 6, scale: e.isBoss ? 1.2 : 0.85 });
      ctx.vfx.spawnLive(e.isBoss ? "scifi/glitch" : "spawn/disintegrate", {
        x: e.x,
        y: e.y - 8,
        priority: 3,
        maxLife: 0.65,
      });
    }
    if (e.isBoss) {
      const bossDecal: GroundDecalKind =
        e.defId === "boss_the_eraser" || e.biome === "ruins"
          ? "void"
          : e.biome === "quartz"
            ? "frost"
            : e.biome === "amber"
              ? "scorch"
              : "quake";
      ctx.vfx.spawnGroundDecal?.(e.x, e.y, bossDecal, 1.5);
    }
    const waveR = e.isWorldBoss ? 480 : e.isBoss ? 260 : 62;
    ctx.colorSys.triggerWave(e.x, e.y, waveR, e.isBoss ? 280 : 180);
    if (e.isBoss) {
      ctx.vfx.spawnLive("pixtel/color-wave", {
        x: e.x,
        y: e.y,
        options: { radius: Math.min(180, waveR) },
        priority: 5,
        maxLife: 1.4,
      });
    } else {
      // Crisp lightweight kill sparks (no distracting yellow/rainbow shockwave circle on regular mob kills!)
      const sparkCols =
        e.biome === "meadow"
          ? ["#6effa8", "#38e8ff"]
          : e.biome === "quartz"
            ? ["#7ef2ff", "#d4b5ff"]
            : e.biome === "amber"
              ? ["#ff8c42", "#ff5566"]
              : ["#cc66ff", "#7ee8ff"];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.random() * 0.45;
        const sp = 36 + Math.random() * 44;
        ctx.vfx.spawnPixelDot(
          e.x,
          e.y - 6,
          Math.cos(a) * sp,
          Math.sin(a) * sp - 12,
          sparkCols[i % sparkCols.length],
          0.26,
          2
        );
      }
    }

    const spawnedHiddenIds = this._killedHiddenIdsScratch;
    spawnedHiddenIds.clear();
    let lootHandledByServer = false;
    const worldMapId = (ctx.world as { mapId?: MapId | null } | undefined)?.mapId ?? undefined;
    const mapId: MapId = ctx.mapId ?? worldMapId ?? e.biome;
    const alreadyDefeatedBoss = e.isBoss
      ? Boolean(ctx.defeatedBossIds?.has(e.defId)) || Boolean(ctx.defeatedBossIds?.has(`${mapId}:${e.defId}`))
      : false;
    const restoredBiome = ctx.colorSys.unlockedWaypoints.size > 0;
    if (edef) {
      const partySize = Math.max(1, ctx.coopPartySize ?? ctx.spawner.getCoopPartySize());
      const scaledXp = Math.max(1, Math.round(edef.xp * computeCoopXpMultiplier(partySize)));
      const goldScale = !e.isBoss && partySize >= 2 ? 0.8 : 1;
      const goldBlessingMult =
        (ctx.player.goldBuffTime ?? 0) > 0 ? 1 + (ctx.player.goldBuffPct ?? 0.25) : 1;
      const isMiniBoss = !e.isBoss && edef.ai.startsWith("mini_");
      ctx.onGainXp(scaledXp);
      const sourceKind: LootSourceKind = e.isBoss ? "boss" : "enemy";
      lootHandledByServer = Boolean(
        getMapSourceLootTable(mapId, sourceKind, e.defId) &&
          ctx.onRequestAuthoritativeLoot?.({
            mapId,
            sourceKind,
            sourceId: e.defId,
            x: e.x,
            y: e.y,
            alreadyCleared: alreadyDefeatedBoss,
            restoredBiome,
          })
      );

      if (!lootHandledByServer) {
        const matrixTable = getMapSourceLootTable(mapId, sourceKind, e.defId);
        if (matrixTable) {
          const minMapLevel = MAP_CATALOG[mapId].minLevel;
          const outcome = rollMapSourceLoot({
            mapId,
            sourceKind,
            sourceId: e.defId,
            playerLevel: Math.max(ctx.player.level, minMapLevel),
            luck:
              ctx.luckRating ??
              derivePlayerLuckRating({
                crit: ctx.player.crit,
                elementBonus: ctx.player.elementBonus,
                level: ctx.player.level,
              }),
            classId: ctx.player.classId,
            alreadyCleared: alreadyDefeatedBoss,
            restoredBiome,
            pityCounters: ctx.pityCounters,
          });
          ctx.onPityCountersUpdated?.(outcome.pityCounters);
          const guaranteedIds = this._guaranteedDropIdsScratch;
          guaranteedIds.clear();
          const guaranteedList = matrixTable.guaranteed;
          if (guaranteedList) {
            for (let gi = 0; gi < guaranteedList.length; gi++) {
              guaranteedIds.add(guaranteedList[gi].itemId);
            }
          }
          const curated = curateMonsterKillDrops(outcome.drops, {
            classId: ctx.player.classId,
            isBoss: e.isBoss,
            isMiniBoss,
            guaranteedItemIds: guaranteedIds,
          });
          guaranteedIds.clear();
          const totalGold = Math.round((outcome.goldBonus + curated.convertedGold) * goldScale * goldBlessingMult);
          if (totalGold > 0) {
            ctx.spawner.spawnGoldLoot(e.x, e.y, Math.max(1, totalGold));
          }
          for (const d of curated.drops) {
            ctx.spawner.spawnItemLoot(e.x, e.y, d.itemId, d.qty, d.enhanceLevel);
            const dropDef = ITEMS[d.itemId];
            if (dropDef?.isHidden) {
              spawnedHiddenIds.add(d.itemId);
              sfx.playHiddenDrop();
              ctx.vfx.spawnLive("pixtel/rainbow-burst", {
                x: e.x,
                y: e.y - 6,
                priority: 6,
                maxLife: 1.4,
              });
              ctx.vfx.spawnPooled("waypoint-pillar", { x: e.x, y: e.y });
              ctx.notify(`✦ RƠI CỔ VẬT ẨN [${RARITY_INFO[dropDef.rarity].label}]: ${dropDef.name}!`, "epic");
              ctx.onHiddenLootDropped?.(d.itemId, e.x, e.y);
            } else if (
              dropDef &&
              dropDef.category === "equipment" &&
              (dropDef.rarity === "rare" || dropDef.rarity === "epic" || dropDef.rarity === "legendary")
            ) {
              ctx.notify(`Rơi trang bị [${RARITY_INFO[dropDef.rarity].label}] ${dropDef.name}!`, "epic");
            }
          }
        } else {
          const [gMin, gMax] = edef.gold;
          const rawGold = gMin + Math.floor(Math.random() * (gMax - gMin + 1));

          const fallbackMapId = e.biome === "town" ? undefined : mapId === "town" ? undefined : mapId;
          const rawDrops = rollEnemyDropTable(e.defId, fallbackMapId);
          const curated = curateMonsterKillDrops(rawDrops, {
            classId: ctx.player.classId,
            isBoss: e.isBoss,
            isMiniBoss,
          });
          const totalGold = Math.max(1, Math.round((rawGold + curated.convertedGold) * goldScale * goldBlessingMult));
          ctx.spawner.spawnGoldLoot(e.x, e.y, totalGold);
          for (const d of curated.drops) {
            ctx.spawner.spawnItemLoot(e.x, e.y, d.itemId, d.qty, d.enhanceLevel);
            const dropDef = ITEMS[d.itemId];
            if (
              dropDef &&
              dropDef.category === "equipment" &&
              (dropDef.rarity === "rare" || dropDef.rarity === "epic" || dropDef.rarity === "legendary")
            ) {
              ctx.notify(`Rơi trang bị [${RARITY_INFO[dropDef.rarity].label}] ${dropDef.name}!`, "epic");
            }
          }
        }
      }
    }

    const done1 = ctx.quests.recordEvent("kill_enemy", e.defId, 1);
    for (let qi = 0; qi < done1.length; qi++) {
      sfx.playQuestComplete();
      ctx.notify(`Hoàn thành mục tiêu: ${done1[qi].title}! Về thị trấn trả nhiệm vụ.`, "good");
    }
    const done2 = ctx.quests.recordEvent("kill_any", undefined, 1);
    for (let qi = 0; qi < done2.length; qi++) {
      sfx.playQuestComplete();
      ctx.notify(`Hoàn thành mục tiêu: ${done2[qi].title}! Về thị trấn trả nhiệm vụ.`, "good");
    }

    const campRes = ctx.spawner.onEnemyRemoved(e.campId, ctx.vfx);
    if (campRes.chestUnlocked) {
      sfx.playQuestComplete();
      ctx.notify("Trại quái đã sạch bóng! Rương Kho Báu đã mở khóa!", "good");
    }

    if (e.isBoss) {
      if (!lootHandledByServer) {
        const hiddenDrops = rollBossHiddenDrops(e.defId, alreadyDefeatedBoss);
        for (const hd of hiddenDrops) {
          if (spawnedHiddenIds.has(hd.itemId)) continue;
          ctx.spawner.spawnItemLoot(e.x, e.y, hd.itemId, hd.qty, hd.enhanceLevel);
          const hDef = ITEMS[hd.itemId];
          sfx.playHiddenDrop();
          ctx.vfx.spawnLive("pixtel/rainbow-burst", {
            x: e.x,
            y: e.y - 6,
            priority: 6,
            maxLife: 1.4,
          });
          ctx.vfx.spawnPooled("waypoint-pillar", { x: e.x, y: e.y });
          if (hDef) {
            ctx.notify(`✦ RƠI CỔ VẬT ẨN [${RARITY_INFO[hDef.rarity].label}]: ${hDef.name}!`, "epic");
          }
          ctx.onHiddenLootDropped?.(hd.itemId, e.x, e.y);
        }
      }
      ctx.defeatedBossIds?.add(e.defId);

      ctx.stats.bossesDefeated += 1;
      ctx.onBossDefeated(e);
    }
    spawnedHiddenIds.clear();

    ctx.onCoopEnemyKilled?.({
      enemyUid: e.uid,
      defId: e.defId,
      campId: e.campId,
      x: e.x,
      y: e.y,
      isBoss: e.isBoss,
      isWorldBoss: e.isWorldBoss,
    });
  }

  /**
   * Applies damage to player, handling:
   * - Chroma Dodge (Perfect Dash in first 0.14s!)
   * - Prism Knight Just-Parry / E Shield counter-laser
   * - Undying Totem Charm auto-save from lethal damage!
   */
  damagePlayer(
    ctx: CombatContext,
    rawAmount: number,
    srcX: number,
    srcY: number,
    appliesBleach = false,
    attackerLevel?: number,
    unblockable = false
  ) {
    const { player, vfx } = ctx;
    if (ctx.safeZone || ctx.world.isInSafeTown(player.x, player.y)) return;
    if ((player.untargetableTime ?? 0) > 0) return;

    // 1. Chroma Dodge (Perfect Dash) — dodges ALL attacks including Purple/White Unblockables!
    if (player.perfectDashWindow > 0) {
      this.triggerChromaDodge(ctx);
      return;
    }

    if (player.invuln > 0) return;

    // 2. Prism Knight E Shield Block & Just-Parry (Standard red telegraphs only — Unblockable pierces shield!)
    if (player.shieldTime > 0 && !unblockable) {
      const isJustParry = player.shieldTime >= 0.8;
      sfx.playBlock();
      this._gainKnightPrismStack(ctx, 1);
      if (player.classId === "prism_knight") {
        const blockOd = getClassResource("prism_knight").overdriveGain.special;
        player.overdrive = Math.min(100, player.overdrive + blockOd);
      }
      const ang = Math.atan2(srcY - player.y, srcX - player.x);
      vfx.spawnDamageText(
        player.x,
        player.y - 16,
        isJustParry ? "JUST PARRY! +5% Q" : "PARRY! +5% Q",
        { crit: true, color: isJustParry ? "#ffe066" : "#5ef2ff" }
      );
      if (isJustParry) {
        ctx.addHitstop(0.06);
        player.skillCd = Math.max(0, player.skillCd * 0.5);
        player.stamina = Math.min(player.maxStamina, player.stamina + 15);
      }
      this.firePrismBeam(ctx, ang, isJustParry ? 2.15 : 1.75, "prism");
      player.invuln = 0.28;
      return;
    } else if (player.shieldTime > 0 && unblockable) {
      vfx.spawnDamageText(player.x, player.y - 22, "⚡ KHÔNG THỂ ĐỠ!", {
        crit: true,
        color: "#e2b8ff",
      });
    }

    const gap = attackerLevel !== undefined ? attackerLevel - player.level : 0;
    const threatMult = gap > 1 ? 1 + Math.min(1.1, (gap - 1) * 0.14) : 1.0;
    const effectiveDef =
      Math.max(0, player.def) * ((player.fortressDefBuffTime ?? 0) > 0 ? 1.35 : 1.0);
    const defMult = 100 / (100 + effectiveDef * 2.0);
    const mitigated = Math.max(2, Math.round(rawAmount * threatMult * defMult));
    const shieldScale = player.defBuffTime > 0 || player.aegisTime > 0 ? 1 - Math.min(0.6, player.defBuffPct || 0.35) : 1;
    let baseDmg = Math.max(1, Math.round(mitigated * shieldScale));
    // Co-op anti-one-shot protection: when fighting level-appropriate Bosses in Co-op,
    // cap single hit so teams aren't wiped in 1 hit (Co-op scales HP/Shield, not unfair one-shots!).
    if ((ctx.coopPartySize ?? 1) >= 2 && gap <= 2) {
      baseDmg = Math.min(baseDmg, Math.max(12, Math.round(player.maxHp * 0.58)));
    }
    const isFire = appliesBleach === false && rawAmount > 0 && false; // normal hit; fire hazards pass through burn/fire check
    const prevShieldHp = player.shieldHp ?? 0;
    const prevPassiveCtx = this._passiveCtx;
    this._passiveCtx = ctx;
    let dmg: number;
    try {
      dmg = this._fx(ctx).onTakeDamage(ctx, baseDmg, srcX, srcY, isFire, this._passiveDmg02);
    } finally {
      this._passiveCtx = prevPassiveCtx;
    }
    if (
      player.classId === "prism_knight" &&
      (player.shieldHp ?? 0) < prevShieldHp &&
      (player.shieldOverdriveIcd ?? 0) <= 0
    ) {
      const shieldOd = getClassResource("prism_knight").overdriveGain.special;
      player.overdrive = Math.min(100, player.overdrive + shieldOd);
      player.shieldOverdriveIcd = 0.4;
    }
    player.hp = Math.max(0, player.hp - dmg);
    player.hitFlash = 0.22;
    player.invuln = 0.28;

    // Exotic / Seasonal Defensive Retaliations!
    if (this._consumeExoticMod(player, "mod_flame_retaliate", 2.2)) {
      this._triggerFlameRing(ctx, 0.58);
    }
    if (this._consumeExoticMod(player, "mod_winter_frost_barrier", 3.5)) {
      vfx.spawnPooled("ice-shatter", { x: player.x, y: player.y - 6, scale: 0.85 });
      const enemies = ctx.spawner.enemies;
      for (let ei = 0; ei < enemies.length; ei++) {
        const en = enemies[ei];
        const r = 58 + en.radius;
        const dx = en.x - player.x;
        const dy = en.y - player.y;
        if (Math.abs(dx) <= r && Math.abs(dy) <= r && dx * dx + dy * dy <= r * r) {
          en.slowTime = Math.max(en.slowTime, 2.5);
        }
      }
    }
    if (appliesBleach && (player.fortressCcResistTime ?? 0) <= 0) {
      player.bleachDebuffTime = 4.5;
    }
    sfx.playPlayerHit();
    ctx.addShake(3.8);
    vfx.spawnPooled(player.aegisTime > 0 ? "hit-cyan" : "hit-fire", { x: player.x, y: player.y - 6 });
    vfx.spawnDamageText(player.x, player.y - 12, `-${dmg}`, { color: player.aegisTime > 0 ? "#5ef2ff" : "#ff4466" });

    if (player.hp <= 0) {
      if (this._fx(ctx).onFatalDamage(ctx)) {
        return;
      }
      // Check Undying Totem Charm in bag before defeat!
      if (ctx.inv.consumeItem("charm_undying", 1)) {
        player.hp = Math.max(15, Math.round(player.maxHp * 0.4));
        player.stamina = player.maxStamina;
        player.exhausted = false;
        player.invuln = 1.6;
        sfx.playWaypoint();
        ctx.addShake(4.5);
        vfx.spawnPooled("heal-aoe", { x: player.x, y: player.y });
        vfx.spawnDamageText(player.x, player.y - 18, "UNDYING TOTEM!", {
          crit: true,
          color: "#ffe066",
        });
        ctx.notify("Bùa Hộ Mệnh Bất Diệt đã vỡ thay mạng, hồi 40% HP & 100% Thể lực!", "epic");
        return;
      }
      ctx.onPlayerDefeated();
      return;
    }

    const prevPostCtx = this._passiveCtx;
    this._passiveCtx = ctx;
    try {
      this._fx(ctx).onPostTakeDamage(ctx, this._passiveDmg05);
    } finally {
      this._passiveCtx = prevPostCtx;
    }
  }

  /** Updates projectiles, turrets, hazards, passives, status DOTs, active Ultimates, and enemy/boss AI. */
  update(ctx: CombatContext, dt: number) {
    this._simTime += dt;
    const { player, spawner, vfx, world } = ctx;
    this._pruneMineLiveFx(ctx);
    this._pruneProjTokens(ctx);

    const prevPassiveCtx = this._passiveCtx;
    this._passiveCtx = ctx;
    try {
      this._fx(ctx).update(ctx, dt, this._passiveDmg02);
    } finally {
      this._passiveCtx = prevPassiveCtx;
    }

    const shatterTicks = this._pendingShatterTicks;
    for (let i = shatterTicks.length - 1; i >= 0; i--) {
      const st = shatterTicks[i];
      st.delay -= dt;
      if (st.delay <= 0) {
        const last = shatterTicks.pop()!;
        if (i < shatterTicks.length) shatterTicks[i] = last;
        let tgt: EnemyEntity | undefined;
        const enemies = spawner.enemies;
        for (let ei = 0; ei < enemies.length; ei++) {
          if (enemies[ei].uid === st.enemyUid) {
            tgt = enemies[ei];
            break;
          }
        }
        if (tgt && tgt.hp > 0) {
          vfx.spawnPooled("crit-gold", { x: tgt.x, y: tgt.y - 6, scale: 0.72 });
          this.damageEnemy(
            ctx,
            tgt,
            st.rawDamage,
            st.crit,
            st.hitPreset,
            st.element,
            0,
            0,
            st.poiseMult,
            true,
            "heavy",
            undefined,
            st.armorPenPct
          );
        }
      }
    }

    // 1. Active Combat Rhythm, Time-Based Attack Clock & Buff Timers
    player.combatTime = (player.combatTime ?? 0) + dt;
    if (player.nextAttackTime !== undefined) {
      player.atkCd = remainingAttackCooldown(player.combatTime, player.nextAttackTime);
    }
    if (player.perfectDashWindow > 0) player.perfectDashWindow = Math.max(0, player.perfectDashWindow - dt);
    if (player.chromaCounterTimer > 0) player.chromaCounterTimer = Math.max(0, player.chromaCounterTimer - dt);
    if (player.quickChargeTimer > 0) player.quickChargeTimer = Math.max(0, player.quickChargeTimer - dt);
    if (player.bleachDebuffTime > 0) player.bleachDebuffTime = Math.max(0, player.bleachDebuffTime - dt);
    if (player.coatingTime > 0) player.coatingTime = Math.max(0, player.coatingTime - dt);
    if ((player.chromaticHuntTime ?? 0) > 0) {
      player.chromaticHuntTime = Math.max(0, (player.chromaticHuntTime ?? 0) - dt);
    }
    if ((player.quickstepBuffTime ?? 0) > 0) {
      player.quickstepBuffTime = Math.max(0, (player.quickstepBuffTime ?? 0) - dt);
    }
    if ((player.quiverHasteTime ?? 0) > 0) {
      player.quiverHasteTime = Math.max(0, (player.quiverHasteTime ?? 0) - dt);
    }
    if ((player.precisionComboTimer ?? 0) > 0) {
      player.precisionComboTimer = Math.max(0, (player.precisionComboTimer ?? 0) - dt);
      if (player.precisionComboTimer <= 0) player.precisionCombo = 0;
    }
    if ((player.rangerReloadTimer ?? 0) > 0) {
      player.rangerReloadTimer = Math.max(0, (player.rangerReloadTimer ?? 0) - dt);
      if (player.rangerReloadTimer <= 0 && (player.rangerMaxAmmo ?? 0) > 0) {
        player.rangerAmmo = player.rangerMaxAmmo!;
        sfx.playRangerReload();
        vfx.spawnDamageText(player.x, player.y - 18, "ĐẦY BĂNG!", { color: "#38e89e" });
      }
    }
    if (player.chromaGustTime > 0) {
      player.chromaGustTime = Math.max(0, player.chromaGustTime - dt);
      player.stamina = Math.min(player.maxStamina, player.stamina + 12 * dt);
    }
    if (player.chromaBloomBonusTime > 0) {
      player.chromaBloomBonusTime = Math.max(0, player.chromaBloomBonusTime - dt);
    }
    if (player.totemSurgeTimer > 0) {
      player.totemSurgeTimer = Math.max(0, player.totemSurgeTimer - dt);
      if (player.totemSurgeTimer <= 0) player.totemSurgeElement = null;
    }

    if (player.dashComboPreserveTimer > 0) {
      player.dashComboPreserveTimer = Math.max(0, player.dashComboPreserveTimer - dt);
    } else if (player.comboTimer > 0) {
      player.comboTimer -= dt;
      if (player.comboTimer <= 0) player.comboStep = 0;
    }

    if (player.shieldTime > 0) player.shieldTime = Math.max(0, player.shieldTime - dt);
    if (player.cloneTime > 0) player.cloneTime = Math.max(0, player.cloneTime - dt);
    if ((player.knightPrismTimer ?? 0) > 0) {
      player.knightPrismTimer = Math.max(0, (player.knightPrismTimer ?? 0) - dt);
      if (player.knightPrismTimer <= 0) player.knightPrismStacks = 0;
    }
    if ((player.shieldWallTime ?? 0) > 0) {
      player.shieldWallTime = Math.max(0, (player.shieldWallTime ?? 0) - dt);
    }
    if ((player.fortressDefBuffTime ?? 0) > 0) {
      player.fortressDefBuffTime = Math.max(0, (player.fortressDefBuffTime ?? 0) - dt);
    }
    if ((player.fortressCcResistTime ?? 0) > 0) {
      player.fortressCcResistTime = Math.max(0, (player.fortressCcResistTime ?? 0) - dt);
    }
    if ((player.rogueAmbushTimer ?? 0) > 0) {
      player.rogueAmbushTimer = Math.max(0, (player.rogueAmbushTimer ?? 0) - dt);
    }
    if ((player.untargetableTime ?? 0) > 0) {
      player.untargetableTime = Math.max(0, (player.untargetableTime ?? 0) - dt);
    }
    if ((player.rangerMarkTimer ?? 0) > 0) {
      player.rangerMarkTimer = Math.max(0, (player.rangerMarkTimer ?? 0) - dt);
      if (player.rangerMarkTimer <= 0) {
        if (player.rangerMarkTargetUid != null) {
          const targetUid = player.rangerMarkTargetUid;
          const enemies = spawner.enemies;
          for (let ei = 0; ei < enemies.length; ei++) {
            if (enemies[ei].uid === targetUid) {
              enemies[ei].rangerMarkStacks = 0;
              break;
            }
          }
        }
        player.rangerMarkTargetUid = undefined;
        player.rangerMarkStacks = 0;
      }
    }
    if ((player.rangerPassiveAspdTimer ?? 0) > 0) {
      player.rangerPassiveAspdTimer = Math.max(0, (player.rangerPassiveAspdTimer ?? 0) - dt);
      if (player.rangerPassiveAspdTimer <= 0) player.rangerPassiveAspdStacks = 0;
    }
    if ((player.skillRecastLockout ?? 0) > 0) {
      player.skillRecastLockout = Math.max(0, (player.skillRecastLockout ?? 0) - dt);
    }
    if ((player.skillRecastTimer ?? 0) > 0) {
      player.skillRecastTimer = Math.max(0, (player.skillRecastTimer ?? 0) - dt);
      if (player.skillRecastTimer <= 0) {
        player.skillRecastKind = undefined;
        player.skillRecastAngle = undefined;
        player.skillRecastAnchorX = undefined;
        player.skillRecastAnchorY = undefined;
      }
    }
    if ((player.turretOverdriveIcd ?? 0) > 0) {
      player.turretOverdriveIcd = Math.max(0, (player.turretOverdriveIcd ?? 0) - dt);
    }
    if ((player.shieldOverdriveIcd ?? 0) > 0) {
      player.shieldOverdriveIcd = Math.max(0, (player.shieldOverdriveIcd ?? 0) - dt);
    }
    let hasTinkerHaste = false;
    if (player.classId === "pixel_tinker") {
      const turrets = ctx.turrets;
      for (let ti = 0; ti < turrets.length; ti++) {
        const t = turrets[ti];
        if (t.hp <= 0) continue;
        const dx = t.x - player.x;
        const dy = t.y - player.y;
        if (Math.abs(dx) <= 128 && Math.abs(dy) <= 128 && dx * dx + dy * dy <= 16384) {
          hasTinkerHaste = true;
          break;
        }
      }
    }
    player.tinkerTurretHaste = hasTinkerHaste;

    if (player.speedBuffTime > 0) {
      player.speedBuffTime = Math.max(0, player.speedBuffTime - dt);
      if (player.speedBuffTime <= 0) player.speedBuffPct = 0;
    }
    if (player.atkBuffTime > 0) {
      player.atkBuffTime = Math.max(0, player.atkBuffTime - dt);
      if (player.atkBuffTime <= 0) {
        player.atkBuffPct = 0;
        player.atkBuffCrit = 0;
      }
    }
    if (player.defBuffTime > 0) {
      player.defBuffTime = Math.max(0, player.defBuffTime - dt);
      if (player.defBuffTime <= 0) player.defBuffPct = 0;
    }
    if ((player.goldBuffTime ?? 0) > 0) {
      player.goldBuffTime = Math.max(0, (player.goldBuffTime ?? 0) - dt);
      if (player.goldBuffTime <= 0) player.goldBuffPct = 0;
    }
    if (player.aegisTime > 0) player.aegisTime = Math.max(0, player.aegisTime - dt);
    if (player.potCd && player.potCd > 0) player.potCd = Math.max(0, player.potCd - dt);
    if (player.exoticIcds) {
      const exoticIcds = player.exoticIcds;
      for (const k in exoticIcds) {
        const key = k as ExoticSkillModId;
        const v = exoticIcds[key];
        if (v && v > 0) exoticIcds[key] = v > dt ? v - dt : 0;
      }
    }

    // Orbiting Grimoire / Satellite Passive (cycles all 8 Infusable Elements!)
    if (player.hasOrbitGrimoire) {
      player.grimoireTimer -= dt;
      if (player.grimoireTimer <= 0) {
        const target = this._findNearestEnemy(spawner.enemies, player.x, player.y, 175);
        if (target) {
          player.grimoireTimer = 4.0;
          const ang = Math.atan2(target.y - player.y, target.x - player.x);
          const elem = INFUSABLE_ELEMENTS[player.elementIdx % INFUSABLE_ELEMENTS.length];
          player.elementIdx = (player.elementIdx + 1) % INFUSABLE_ELEMENTS.length;
          const { dmg, crit } = this._rollDamage(ctx, 0.85, 5, true, target);
          sfx.playMagic(0);
          this._spawnPlayerProj(ctx, {
            x: player.x,
            y: player.y - 12,
            angle: ang,
            speed: 255,
            radius: 5,
            damage: dmg,
            crit,
            pierce: 0,
            maxLife: 0.9,
            preset: "proj-amber",
            element: elem,
            hitPreset: ELEMENT_HIT_PRESET[elem],
          });
        } else {
          player.grimoireTimer = 0.5;
        }
      }
    }

    // Prism Knight Q Storm ticks (retained for legacy effects)
    if (player.stormTime > 0) {
      const prevStorm = player.stormTime;
      player.stormTime -= dt;
      if (
        Math.floor(prevStorm / 0.95) !== Math.floor(Math.max(0, player.stormTime) / 0.95) &&
        player.stormTime > 0.25
      ) {
        vfx.spawnLive("pixtel/prism-storm", {
          x: player.x,
          y: player.y - 11,
          follow: player,
          offsetX: 0,
          offsetY: -11,
          priority: 5,
          maxLife: 1.05,
        });
      }
      player.stormTick -= dt;
      if (player.stormTick <= 0) {
        player.stormTick = 0.3;
        const snap = this._acquireEnemySnap(spawner.enemies);
        try {
          for (let ei = 0; ei < snap.length; ei++) {
            const e = snap[ei];
            const r = 68 + e.radius;
            const dx = e.x - player.x;
            const dy = e.y - player.y;
            if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
            const dSq = dx * dx + dy * dy;
            if (dSq <= r * r) {
              const d = Math.sqrt(dSq) || 1;
              const { dmg, crit } = this._rollDamage(ctx, 0.56, 10, true, e);
              this.damageEnemy(
                ctx,
                e,
                dmg,
                crit,
                "hit-cyan",
                "prism",
                dx / d,
                dy / d,
                1.4
              );
            }
          }
        } finally {
          this._releaseEnemySnap(snap);
        }
      }
    }

    // Pixel Tinker Q — Giao Thức Siêu Mạch Drone: targets Boss > Elite > Nearest, fires [Chroma+Volt] & heals party + turrets!
    if (player.droneTime > 0) {
      const prevDroneSec = Math.floor(player.droneTime);
      player.droneTime = Math.max(0, player.droneTime - dt);
      const currDroneSec = Math.floor(player.droneTime);
      if (currDroneSec !== prevDroneSec) {
        const partyHeal = Math.max(6, Math.round(player.maxHp * 0.06));
        player.hp = Math.min(player.maxHp, player.hp + partyHeal);
        for (let ti = 0; ti < ctx.turrets.length; ti++) {
          const t = ctx.turrets[ti];
          t.hp = Math.min(t.maxHp, t.hp + Math.max(10, Math.round(t.maxHp * 0.15)));
        }
        vfx.spawnPooled("heal-burst", { x: player.x, y: player.y - 6, scale: 0.78 });
        ctx.onCoopPartySupport?.({
          kind: "heal",
          x: player.x,
          y: player.y,
          radius: 130,
          amount: partyHeal,
          duration: 1.0,
        });
      }
      player.droneTick -= dt;
      if (player.droneTick <= 0) {
        player.droneTick = 0.3;
        let target: EnemyEntity | null = null;
        let bestScore = Infinity;
        const enemies = spawner.enemies;
        for (let ei = 0; ei < enemies.length; ei++) {
          const en = enemies[ei];
          if (en.hp <= 0) continue;
          const r = 195 + en.radius;
          const dx = en.x - player.x;
          const dy = en.y - player.y;
          if (Math.abs(dx) > r || Math.abs(dy) > r) continue;
          const dSq = dx * dx + dy * dy;
          if (dSq > r * r) continue;
          const d = Math.sqrt(dSq);
          const prio = en.isBoss ? -200 : en.maxBleachShield > 0 ? -90 : 0;
          const score = d + prio;
          if (score < bestScore) {
            bestScore = score;
            target = en;
          }
        }
        if (target) {
          const ang = Math.atan2(target.y - player.y, target.x - player.x);
          const { dmg, crit } = this._rollDamage(ctx, 0.72, 0, true, target);
          sfx.playShoot(920);
          const el: ElementType = Math.round(player.droneTime * 10) % 2 === 0 ? "chroma" : "volt";
          const droneOrbPhase = performance.now() * 0.006;
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "turret",
            x: player.x + Math.cos(droneOrbPhase) * 16,
            y: player.y - 12 + Math.sin(droneOrbPhase) * 10,
            vx: Math.cos(ang) * 295,
            vy: Math.sin(ang) * 295,
            angle: ang,
            radius: 4,
            damage: dmg,
            crit,
            pierce: 0,
            life: 0,
            maxLife: 0.72,
            preset: "proj-laser",
            element: el,
            hitSet: this._acquireNumSet(),
            hitPreset: "zap-hit",
          });
        }
      }
    }

    // Update Arena Totem hitFlash
    for (let ti = 0; ti < spawner.arenaTotems.length; ti++) {
      const totem = spawner.arenaTotems[ti];
      if (totem.hitFlash > 0) totem.hitFlash = Math.max(0, totem.hitFlash - dt);
    }

    // 2. Update Compile Turrets (Overclock +35% fire rate; Q Siêu Pháo Đạn Chùm = 3-bolt spread!)
    for (let i = ctx.turrets.length - 1; i >= 0; i--) {
      const t = ctx.turrets[i];
      t.life += dt;
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
      if (t.overclockTime > 0) t.overclockTime = Math.max(0, t.overclockTime - dt);
      if ((t.superModeTime ?? 0) > 0) t.superModeTime = Math.max(0, (t.superModeTime ?? 0) - dt);
      if (t.life >= t.maxLife || t.hp <= 0) {
        vfx.spawnPooled("death-poof", { x: t.x, y: t.y - 4 });
        if (i === ctx.turrets.length - 1) ctx.turrets.pop();
        else ctx.turrets.splice(i, 1);
        continue;
      }
      t.fireCd -= dt;
      if (t.fireCd <= 0) {
        const target = this._findNearestEnemy(spawner.enemies, t.x, t.y, 170);
        if (target) {
          t.angle = Math.atan2(target.y - t.y, target.x - t.x);
          // Pixel Tinker Overdrive source: Turret shot grants +2 Overdrive (0.5s ICD)
          if (player.classId === "pixel_tinker" && (player.turretOverdriveIcd ?? 0) <= 0) {
            const turretOd = getClassResource("pixel_tinker").overdriveGain.special;
            player.overdrive = Math.min(100, player.overdrive + turretOd);
            player.turretOverdriveIcd = 0.5;
          }
          // Overclock grants exact +35% fire rate (0.45 / 1.35 = 0.333s)
          t.fireCd = t.overclockTime > 0 ? 0.45 / 1.35 : 0.45;
          const isSuper = (t.superModeTime ?? 0) > 0;
          const { dmg, crit } = this._rollDamage(
            ctx,
            isSuper ? 0.62 : t.overclockTime > 0 ? 0.72 : 0.62
          );
          sfx.playShoot(isSuper ? 940 : t.overclockTime > 0 ? 860 : 620);
          vfx.spawnPooled("muzzle-smg", {
            x: t.x + Math.cos(t.angle) * 8,
            y: t.y - 6 + Math.sin(t.angle) * 8,
            angle: t.angle,
          });
          const spreads = isSuper ? TURRET_SPREAD_SUPER : TURRET_SPREAD_SINGLE;
          for (let si = 0; si < spreads.length; si++) {
            const off = spreads[si];
            const shotAng = t.angle + off;
            const cosS = Math.cos(shotAng);
            const sinS = Math.sin(shotAng);
            ctx.projectiles.push({
              uid: nextEntityUid(),
              owner: "turret",
              x: t.x + cosS * 8,
              y: t.y - 6 + sinS * 8,
              vx: cosS * 265,
              vy: sinS * 265,
              angle: shotAng,
              radius: 4,
              damage: dmg,
              crit,
              pierce: 0,
              life: 0,
              maxLife: 0.75,
              preset: isSuper ? "proj-laser" : "proj-bullet",
              element: isSuper && off === 0 ? "chroma" : "volt",
              hitSet: this._acquireNumSet(),
              hitPreset: isSuper ? "zap-hit" : "hit-gold",
            });
          }
        } else {
          t.fireCd = 0.2;
        }
      }
    }

    // 3. Update Projectiles
    for (let i = ctx.projectiles.length - 1; i >= 0; i--) {
      const p = ctx.projectiles[i];
      p.life += dt;
      if (!p.hitSet) p.hitSet = this._acquireNumSet();
      if (p.homing && p.owner === "player") {
        let bestTgt: EnemyEntity | null = null;
        let bestDSq = 24025; // 155 * 155
        const enemies = spawner.enemies;
        for (let ei = 0; ei < enemies.length; ei++) {
          const cand = enemies[ei];
          if (cand.hp <= 0 || p.hitSet.has(cand.uid)) continue;
          const dx = cand.x - p.x;
          const dy = cand.y - 4 - p.y;
          if (Math.abs(dx) > 155 || Math.abs(dy) > 155) continue;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDSq) {
            bestDSq = dSq;
            bestTgt = cand;
          }
        }
        if (bestTgt) {
          const spd = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 260;
          const desired = Math.atan2(bestTgt.y - 4 - p.y, bestTgt.x - p.x);
          let diff = desired - p.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = 7.5 * dt;
          p.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
          p.vx = Math.cos(p.angle) * spd;
          p.vy = Math.sin(p.angle) * spd;
        }
      }
      if (p.turnRate) {
        p.angle += p.turnRate * dt;
        const spd = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        p.vx = Math.cos(p.angle) * spd;
        p.vy = Math.sin(p.angle) * spd;
      }
      if (p.boomerangTime !== undefined && p.life >= p.boomerangTime) {
        p.boomerangTime = undefined;
        if (p.returnToPlayer) {
          if (p.outboundHitSet) this._releaseNumSet(p.outboundHitSet);
          p.outboundHitSet = p.hitSet;
          p.hitSet = this._acquireNumSet();
          const spd = Math.max(230, Math.sqrt(p.vx * p.vx + p.vy * p.vy));
          const retAng = Math.atan2(player.y - 4 - p.y, player.x - p.x);
          p.angle = retAng;
          p.vx = Math.cos(retAng) * spd;
          p.vy = Math.sin(retAng) * spd;
        } else {
          p.vx = -p.vx;
          p.vy = -p.vy;
          p.angle += Math.PI;
          p.hitSet.clear();
        }
      }
      if (p.returnToPlayer && p.outboundHitSet) {
        const dxP = player.x - p.x;
        const dyP = player.y - 4 - p.y;
        const distPSq = dxP * dxP + dyP * dyP;
        if (Math.abs(dxP) <= 14 && Math.abs(dyP) <= 14 && distPSq <= 196) {
          this._finisherProjTokens.delete(p.uid);
          this._comboShotTokens.delete(p.uid);
          this._removeProjectileSwap(ctx.projectiles, i);
          continue;
        }
        const distP = Math.sqrt(distPSq) || 1;
        const spd = Math.max(245, Math.sqrt(p.vx * p.vx + p.vy * p.vy));
        p.angle = Math.atan2(dyP, dxP);
        p.vx = (dxP / distP) * spd;
        p.vy = (dyP / distP) * spd;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.life >= p.maxLife || (!p.returnToPlayer && world.getTileAtWorld(p.x, p.y) === 2)) {
        if (p.owner === "enemy") this._onEnemyProjectileEnd(ctx, p);
        const comboToken = this._comboShotTokens.get(p.uid);
        if (
          p.owner === "player" &&
          p.canMissCombo &&
          p.hitSet.size === 0 &&
          player.classId === "chroma_ranger" &&
          (player.precisionCombo ?? 0) > 0 &&
          (!comboToken || (!comboToken.hit && !comboToken.penalized))
        ) {
          let anySiblingLeft = false;
          if (comboToken !== undefined) {
            const projs = ctx.projectiles;
            for (let pi = 0; pi < projs.length; pi++) {
              const other = projs[pi];
              if (other !== p && this._comboShotTokens.get(other.uid) === comboToken) {
                anySiblingLeft = true;
                break;
              }
            }
          }
          if (!anySiblingLeft) {
            if (comboToken) comboToken.penalized = true;
            player.precisionCombo = Math.max(0, (player.precisionCombo ?? 0) - 1);
          }
        }
        this._finisherProjTokens.delete(p.uid);
        this._comboShotTokens.delete(p.uid);
        this._removeProjectileSwap(ctx.projectiles, i);
        continue;
      }

      if (p.owner === "player" || p.owner === "turret") {
        if (p.canOverclockTurret) {
          const turrets = ctx.turrets;
          for (let ti = 0; ti < turrets.length; ti++) {
            const t = turrets[ti];
            if (p.overclockedTurrets?.has(t.uid)) continue;
            const dx = t.x - p.x;
            const dy = t.y - 4 - p.y;
            if (Math.abs(dx) <= 15 && Math.abs(dy) <= 15 && dx * dx + dy * dy <= 225) {
              if (!p.overclockedTurrets) p.overclockedTurrets = this._acquireNumSet();
              p.overclockedTurrets.add(t.uid);
              this._overclockTurret(ctx, t);
            }
          }
        }

        // Hit Arena Chroma Totems!
        let litTotem = false;
        const totems = spawner.arenaTotems;
        if (totems.length > 0) {
          const totR = 12 + p.radius;
          const totRSq = totR * totR;
          for (let ti = 0; ti < totems.length; ti++) {
            const totem = totems[ti];
            if (totem.lit) continue;
            const dx = totem.x - p.x;
            const dy = totem.y - 6 - p.y;
            if (Math.abs(dx) <= totR && Math.abs(dy) <= totR && dx * dx + dy * dy <= totRSq) {
              this._lightArenaTotem(ctx, totem, p.element);
              litTotem = true;
              break;
            }
          }
        }
        if (litTotem && p.pierce <= 0) {
          this._finisherProjTokens.delete(p.uid);
          this._comboShotTokens.delete(p.uid);
          this._removeProjectileSwap(ctx.projectiles, i);
          continue;
        }

        // Hit enemies (pierce === 0 exits immediately on first hit, so no enemy array snapshot needed)
        let consumed = false;
        const useSnap = p.pierce > 0;
        const enemyList = useSnap ? this._acquireEnemySnap(spawner.enemies) : spawner.enemies;
        try {
          for (let ei = 0; ei < enemyList.length; ei++) {
            const e = enemyList[ei];
            if (e.hp <= 0 || p.hitSet.has(e.uid)) continue;
            const hitR = e.radius + p.radius;
            const dx = e.x - p.x;
            const dy = e.y - 4 - p.y;
            if (Math.abs(dx) > hitR || Math.abs(dy) > hitR || dx * dx + dy * dy > hitR * hitR) continue;

            p.hitSet.add(e.uid);
            const comboToken = this._comboShotTokens.get(p.uid);
            if (comboToken) comboToken.hit = true;
            const spd = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
            const hitStyle: PlayerHitStyle = p.hitStyle ?? "skill";
            let shotDmg = p.damage;
            let shotCrit = p.crit;
            let hitWeakPoint = false;

            // Chroma Mage Hold-LMB: Tam Nguyên Hội Tụ spreads existing elemental aura to nearby enemies!
            if (p.spreadExistingElementRadius && p.spreadExistingElementRadius > 0 && e.element) {
              const spreadEl = e.element;
              const spreadBaseR = p.spreadExistingElementRadius;
              let spreadAny = false;
              const enemiesAll = spawner.enemies;
              for (let oi = 0; oi < enemiesAll.length; oi++) {
                const other = enemiesAll[oi];
                if (other === e || other.hp <= 0) continue;
                const sr = spreadBaseR + other.radius;
                const sdx = other.x - e.x;
                const sdy = other.y - e.y;
                if (Math.abs(sdx) > sr || Math.abs(sdy) > sr || sdx * sdx + sdy * sdy > sr * sr) continue;
                if (!other.element) {
                  other.element = spreadEl;
                  other.elementTime = Math.max(other.elementTime, 5.0);
                  if (spreadEl === "fire") other.burnTime = Math.max(other.burnTime, 3.0);
                  else if (spreadEl === "ice") other.slowTime = Math.max(other.slowTime, 2.8);
                  spreadAny = true;
                }
              }
              if (spreadAny) {
                vfx.spawnPooled("arcane-burst", { x: e.x, y: e.y - 6, scale: 0.72 });
                vfx.spawnDamageText(e.x, e.y - 22, "✦ KHUẾCH TÁN!", { color: "#ff88f2" });
              }
            }

            // Boss & Elite Weak Point Evaluation (0.28s ICD + 135° crossfire shift + non-crit CritMult)
            if (
              e.weakPointActive &&
              e.weakPointAngle !== undefined &&
              p.owner === "player" &&
              (e.weakPointIcd ?? 0) <= 0
            ) {
              const incomingSide = Math.atan2(p.y - (e.y - 4), p.x - e.x);
              let diff = incomingSide - e.weakPointAngle;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              if (Math.abs(diff) <= Math.PI * 0.36) {
                hitWeakPoint = true;
                e.weakPointIcd = 0.28;
                e.weakPointAngle = ((e.weakPointAngle ?? 0) + Math.PI * 0.75) % (Math.PI * 2);
                const wpCap = Math.min(1.5, Math.max(1.2, p.weakPointBonusMult ?? 1.32));
                if (!shotCrit) {
                  shotCrit = true;
                  shotDmg = Math.round(shotDmg * Math.max(1.2, player.critMult || 1.9));
                }
                shotDmg = Math.round(shotDmg * wpCap);
                player.overdrive = Math.min(100, player.overdrive + 2.5);
                sfx.playWeakPointHit();
                vfx.spawnDamageText(e.x, e.y - 18, "WEAK POINT!", {
                  crit: true,
                  color: "#ff55aa",
                });
              }
            }

            // Chroma Ranger Hold-LMB Tiễn Xuyên Phá: bonus Crit Rate & Crit DMG vs targets with >= 2 Điểm Yếu stacks!
            if (
              p.isRangerPiercingCharge &&
              ((e.rangerMarkStacks ?? 0) >= 2 ||
                (player.rangerMarkTargetUid === e.uid && (player.rangerMarkStacks ?? 0) >= 2))
            ) {
              if (!shotCrit) {
                shotCrit = true;
                shotDmg = Math.round(shotDmg * Math.max(1.3, player.critMult || 1.95));
              }
              shotDmg = Math.round(shotDmg * 1.35);
              vfx.spawnDamageText(e.x, e.y - 24, "✦ XUYÊN ĐIỂM YẾU!", {
                crit: true,
                color: "#38e89e",
              });
            }

            if (shotCrit && (p.critDmgPct ?? 0) > 0) {
              shotDmg = Math.round(shotDmg * (1 + (p.critDmgPct ?? 0) / 180));
            }

            // Bit Rogue Hold-LMB Phi Tiêu Điểm Ảnh: dual hit (outbound + return) slows 35% & applies 2 Void Marks!
            if (p.isRogueShuriken && p.outboundHitSet?.has(e.uid)) {
              e.slowTime = Math.max(e.slowTime, 2.5);
              e.slowPct = Math.max(e.slowPct ?? 0, 0.35);
              this._applyRogueVoidMark(ctx, e, 2);
              vfx.spawnDamageText(e.x, e.y - 22, "✦ SONG PHI TIÊU (+2 ẤN)", {
                crit: true,
                color: "#d56bff",
              });
            } else if (p.rogueCloneAppliesMark) {
              this._applyRogueVoidMark(ctx, e, 1);
            }

            // Chroma Ranger [E] Song Tiễn: lightly knocks back close enemies!
            if (p.knockbackCloseRange) {
              const kbr = p.knockbackCloseRange + e.radius;
              const kdx = e.x - player.x;
              const kdy = e.y - player.y;
              if (Math.abs(kdx) <= kbr && Math.abs(kdy) <= kbr && kdx * kdx + kdy * kdy <= kbr * kbr) {
                const kbAng = Math.atan2(kdy, kdx);
                const kbDist = e.isBoss ? 8 : 18;
                world.moveWithCollision(e, Math.cos(kbAng) * kbDist, Math.sin(kbAng) * kbDist, e.radius * 0.7);
              }
            }

            // Ranger Precision Combo accumulation on hit
            if (p.owner === "player" && player.classId === "chroma_ranger") {
              player.precisionCombo = Math.min(6, (player.precisionCombo ?? 0) + (hitWeakPoint ? 2 : 1));
              player.precisionComboTimer = 4.5;
            }

            this.damageEnemy(
              ctx,
              e,
              shotDmg,
              shotCrit,
              p.hitPreset ?? "hit-cyan",
              p.element,
              p.vx / spd,
              p.vy / spd,
              (p.poiseMult ?? 1.0) * (hitWeakPoint ? 1.25 : 1.0),
              p.owner === "turret",
              hitStyle,
              undefined,
              p.armorPenPct,
              hitWeakPoint
            );

            // Chroma Ranger Passive — Điểm Yếu Sắc Độ (3 consecutive hits on same target!)
            if (p.isRangerMarkShot && e.hp > 0) {
              this._onRangerMarkHit(ctx, e);
            }

            // Pixel Tinker LMB — Súng Mạch Hạt: bounces to 1 nearest enemy for 50% [Volt] damage!
            if (p.chainBounceCount && p.chainBounceCount > 0 && p.owner === "player") {
              const bounceR = p.chainBounceRadius ?? 92;
              const bounceMult = p.chainBounceMult ?? 0.5;
              const bCount = this._collectNearestEnemies(
                spawner.enemies,
                e.x,
                e.y,
                bounceR,
                true,
                p.chainBounceCount,
                e,
                p.hitSet
              );
              if (bCount > 0) {
                const bDmg = Math.max(2, Math.round(shotDmg * bounceMult));
                if (bCount === 1) {
                  const bTgt = this._nearestBuf[0];
                  vfx.spawnPooled("zap-hit", { x: bTgt.x, y: bTgt.y - 6, scale: 0.78 });
                  this.damageEnemy(ctx, bTgt, bDmg, false, "zap-hit", "volt", 0, 0, 0.45, true, "light");
                } else {
                  const bTargets = this._bounceScratch;
                  bTargets.length = bCount;
                  for (let bi = 0; bi < bCount; bi++) bTargets[bi] = this._nearestBuf[bi];
                  for (let bi = 0; bi < bCount; bi++) {
                    const bTgt = bTargets[bi];
                    bTargets[bi] = undefined!;
                    if (bTgt.hp <= 0) continue;
                    vfx.spawnPooled("zap-hit", { x: bTgt.x, y: bTgt.y - 6, scale: 0.78 });
                    this.damageEnemy(ctx, bTgt, bDmg, false, "zap-hit", "volt", 0, 0, 0.45, true, "light");
                  }
                  bTargets.length = 0;
                }
              }
            }

            // Elemental Arrow 34px AoE splash
            if (p.aoeRadius && p.aoeRadius > 0 && p.owner === "player") {
              const aoeR = p.aoeRadius;
              const aoeMult = p.aoeDmgMult ?? 0.72;
              p.aoeRadius = 0;
              vfx.spawnPooled(
                p.element === "ice" ? "ice-nova" : p.element === "volt" ? "zap-hit" : "explode-fire",
                { x: e.x, y: e.y - 4, scale: 0.82 }
              );
              this._checkHitArenaTotems(ctx, e.x, e.y, aoeR, p.element);
              const splashSnap = this._acquireEnemySnap(spawner.enemies);
              try {
                const splashDmg = Math.max(2, Math.round(shotDmg * aoeMult));
                const ex = e.x;
                const ey = e.y;
                for (let oi = 0; oi < splashSnap.length; oi++) {
                  const other = splashSnap[oi];
                  if (other === e || other.hp <= 0 || p.hitSet.has(other.uid)) continue;
                  const sr = aoeR + other.radius;
                  const odx = other.x - ex;
                  const ody = other.y - ey;
                  if (Math.abs(odx) > sr || Math.abs(ody) > sr) continue;
                  const odSq = odx * odx + ody * ody;
                  if (odSq <= sr * sr) {
                    const od = Math.sqrt(odSq) || 1;
                    p.hitSet.add(other.uid);
                    this.damageEnemy(
                      ctx,
                      other,
                      splashDmg,
                      shotCrit,
                      p.hitPreset ?? "hit-fire",
                      p.element,
                      odx / od,
                      ody / od,
                      (p.poiseMult ?? 1.0) * 0.85,
                      false,
                      hitStyle,
                      undefined,
                      p.armorPenPct
                    );
                  }
                }
              } finally {
                this._releaseEnemySnap(splashSnap);
              }
            }

            // Slow heavy/precision Crossbow armor-pierce shatter follow-up for Boss-cap parity
            if (
              p.owner === "player" &&
              p.shatterMult &&
              p.shatterMult > 0 &&
              (e.isBoss || e.maxBleachShield > 0) &&
              e.hp > 0
            ) {
              const pen = Math.min(85, (p.armorPenPct ?? 0) + 12);
              if (p.shatterMult >= 0.85) {
                this._pendingShatterTicks.push(
                  {
                    delay: 0.10,
                    enemyUid: e.uid,
                    rawDamage: Math.max(2, Math.round(shotDmg * p.shatterMult * 0.55)),
                    crit: shotCrit,
                    element: p.element,
                    armorPenPct: pen,
                    poiseMult: (p.poiseMult ?? 1.0) * 0.85,
                    hitPreset: p.hitPreset ?? "crit-gold",
                  },
                  {
                    delay: 0.20,
                    enemyUid: e.uid,
                    rawDamage: Math.max(2, Math.round(shotDmg * p.shatterMult * 0.55)),
                    crit: shotCrit,
                    element: p.element,
                    armorPenPct: pen,
                    poiseMult: (p.poiseMult ?? 1.0) * 0.85,
                    hitPreset: p.hitPreset ?? "crit-gold",
                  }
                );
              } else {
                this._pendingShatterTicks.push({
                  delay: 0.10,
                  enemyUid: e.uid,
                  rawDamage: Math.max(2, Math.round(shotDmg * p.shatterMult)),
                  crit: shotCrit,
                  element: p.element,
                  armorPenPct: pen,
                  poiseMult: (p.poiseMult ?? 1.0) * 0.9,
                  hitPreset: p.hitPreset ?? "crit-gold",
                });
              }
            }

            if (p.owner === "player") {
              const finisherToken = this._finisherProjTokens.get(p.uid);
              if (finisherToken && !finisherToken.refunded) {
                finisherToken.refunded = true;
                player.stamina = Math.min(player.maxStamina, player.stamina + 6);
                ctx.addHitstop(player.classId === "chroma_ranger" ? 0.038 : 0.04);
                if (
                  p.element === "volt" &&
                  (player.classId === "pixel_tinker" || player.classId === "chroma_mage")
                ) {
                  this._triggerChainLightning(ctx, e.x, e.y, 0.45, 2);
                }
              }
            }
            if (p.pierce > 0) {
              p.pierce--;
              if (p.pierceFalloff && p.pierceFalloff > 0 && p.pierceFalloff < 1) {
                p.damage = Math.max(2, Math.round(p.damage * p.pierceFalloff));
              }
            } else {
              consumed = true;
              break;
            }
          }
        } finally {
          if (useSnap) this._releaseEnemySnap(enemyList);
        }
        if (consumed) {
          this._finisherProjTokens.delete(p.uid);
          this._comboShotTokens.delete(p.uid);
          this._removeProjectileSwap(ctx.projectiles, i);
          continue;
        }

        // Hit mining resource nodes
        const resR = 12 + p.radius;
        const resRSq = resR * resR;
        const resources = spawner.resources;
        for (let ri = 0; ri < resources.length; ri++) {
          const res = resources[ri];
          if (!res.alive) continue;
          const rdx = res.x - p.x;
          const rdy = res.y - 4 - p.y;
          if (Math.abs(rdx) <= resR && Math.abs(rdy) <= resR && rdx * rdx + rdy * rdy <= resRSq) {
            this.damageResource(ctx, res, p.damage);
            this._finisherProjTokens.delete(p.uid);
            this._comboShotTokens.delete(p.uid);
            this._removeProjectileSwap(ctx.projectiles, i);
            consumed = true;
            break;
          }
        }
        if (consumed) continue;
      } else {
        // Prism Knight [E] Frontal Shield Wall blocks incoming enemy projectiles & grants +1 Quang Năng!
        if ((player.shieldWallTime ?? 0) > 0 && player.shieldWallAngle !== undefined) {
          const wallR = 28 + p.radius;
          const wdx = player.x - p.x;
          const wdy = player.y - 4 - p.y;
          if (Math.abs(wdx) <= wallR && Math.abs(wdy) <= wallR && wdx * wdx + wdy * wdy <= wallR * wallR) {
            const fromPlayerAng = Math.atan2(-wdy, -wdx);
            let diff = fromPlayerAng - player.shieldWallAngle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) <= 1.22) {
              sfx.playBlock();
              vfx.spawnPooled("hit-cyan", { x: p.x, y: p.y });
              if (player.classId === "prism_knight") {
                const wallOd = getClassResource("prism_knight").overdriveGain.special;
                player.overdrive = Math.min(100, player.overdrive + wallOd);
              }
              vfx.spawnDamageText(player.x, player.y - 18, "🛡 CHẶN ĐẠN! +5% Q", {
                crit: true,
                color: "#5ef2ff",
              });
              this._gainKnightPrismStack(ctx, 1);
              this._removeProjectileSwap(ctx.projectiles, i);
              continue;
            }
          }
        }

        const hitDist = player.perfectDashWindow > 0 ? player.radius + p.radius + 7 : player.radius + p.radius;
        const pdx = player.x - p.x;
        const pdy = player.y - 4 - p.y;
        if (
          (player.untargetableTime ?? 0) <= 0 &&
          Math.abs(pdx) <= hitDist &&
          Math.abs(pdy) <= hitDist &&
          pdx * pdx + pdy * pdy <= hitDist * hitDist
        ) {
          this.damagePlayer(ctx, p.damage, p.x, p.y, p.preset === "proj-void");
          this._onEnemyProjectileEnd(ctx, p);
          this._removeProjectileSwap(ctx.projectiles, i);
          continue;
        }
        const turR = 9 + p.radius;
        const turRSq = turR * turR;
        const turrets = ctx.turrets;
        for (let ti = 0; ti < turrets.length; ti++) {
          const t = turrets[ti];
          const tdx = t.x - p.x;
          const tdy = t.y - 4 - p.y;
          if (Math.abs(tdx) <= turR && Math.abs(tdy) <= turR && tdx * tdx + tdy * tdy <= turRSq) {
            t.hp -= p.damage;
            t.hitFlash = 0.12;
            vfx.spawnPooled("hit-fire", { x: t.x, y: t.y - 4 });
            this._onEnemyProjectileEnd(ctx, p);
            this._removeProjectileSwap(ctx.projectiles, i);
            break;
          }
        }
      }
    }

    // 4. Update Hazards & Ground Fields (Vortex, Acid Pool, Null Frost, Chroma Bloom, Flame Trail, Bleach Zone, Boss Telegraphs)
    const hazards = ctx.hazards;
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.age += dt;

      if (h.kind === "prism_fortress") {
        // Prism Knight [Q] — Pháo Đài Cầu Vồng (5s): +35% DEF & light CC resist for party, [Prism+Quake] dmg/sec & Boss taunt!
        const pr = h.radius + player.radius;
        const pdx = player.x - h.x;
        const pdy = player.y - h.y;
        if (Math.abs(pdx) <= pr && Math.abs(pdy) <= pr && pdx * pdx + pdy * pdy <= pr * pr) {
          player.fortressDefBuffTime = Math.max(player.fortressDefBuffTime ?? 0, 1.25);
          player.fortressCcResistTime = Math.max(player.fortressCcResistTime ?? 0, 1.25);
        }
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 1.0;
          const pulseEl: ElementType = Math.floor(h.age) % 2 === 0 ? "prism" : "quake";
          ctx.colorSys.triggerWave(h.x, h.y, h.radius, 180);
          vfx.spawnPooled(pulseEl === "prism" ? "crit-gold" : "ground-slam", {
            x: h.x,
            y: h.y,
            scale: 0.9,
          });
          ctx.onCoopPartySupport?.({
            kind: "fortress",
            x: h.x,
            y: h.y,
            radius: h.radius,
            amount: 35,
            duration: 1.25,
          });
          const snap = this._acquireEnemySnap(spawner.enemies);
          try {
            for (let ei = 0; ei < snap.length; ei++) {
              const e = snap[ei];
              if (e.hp <= 0) continue;
              const er = h.radius + e.radius;
              const edx = e.x - h.x;
              const edy = e.y - h.y;
              if (Math.abs(edx) > er || Math.abs(edy) > er || edx * edx + edy * edy > er * er) continue;
              if (e.isBoss) {
                e.tauntTargetId = "__host__";
                e.tauntTime = Math.max(e.tauntTime ?? 0, 1.6);
              }
              this.damageEnemy(
                ctx,
                e,
                h.damage,
                false,
                pulseEl === "prism" ? "hit-cyan" : "ground-slam",
                pulseEl,
                0,
                0,
                1.3,
                true,
                "skill"
              );
            }
          } finally {
            this._releaseEnemySnap(snap);
          }
        }
      } else if (h.kind === "gravity_well") {
        // Chroma Mage [E] — Tinh Trận Trọng Lực: 0.4s windup pull -> snaps enemies to center, roots 1.2s & explodes [Chroma]!
        if (!h.triggered) {
          const pullR = h.radius + 14;
          const pullRSq = pullR * pullR;
          const enemies = spawner.enemies;
          for (let ei = 0; ei < enemies.length; ei++) {
            const e = enemies[ei];
            if (e.hp <= 0) continue;
            const dx = h.x - e.x;
            const dy = h.y - e.y;
            if (Math.abs(dx) > pullR || Math.abs(dy) > pullR) continue;
            const dSq = dx * dx + dy * dy;
            if (dSq > 36 && dSq <= pullRSq) {
              const d = Math.sqrt(dSq);
              const pull = (e.isBoss ? 14 : 38) * dt;
              world.moveWithCollision(e, (dx / d) * pull, (dy / d) * pull, e.radius * 0.7);
            }
          }
          if (h.age >= h.delay) {
            h.triggered = true;
            h.age = h.maxLife;
            sfx.playExplosion();
            ctx.addShake(3.4);
            ctx.colorSys.triggerWave(h.x, h.y, h.radius + 20, 210);
            vfx.spawnPooled("arcane-burst", { x: h.x, y: h.y - 4, scale: 1.2 });
            this._pullEnemiesAround(ctx, h.x, h.y, pullR, 38);
            const snap = this._acquireEnemySnap(spawner.enemies);
            try {
              for (let ei = 0; ei < snap.length; ei++) {
                const e = snap[ei];
                if (e.hp <= 0) continue;
                const er = pullR + e.radius;
                const edx = e.x - h.x;
                const edy = e.y - h.y;
                if (Math.abs(edx) > er || Math.abs(edy) > er || edx * edx + edy * edy > er * er) continue;
                e.enrageBuffTime = 0;
                if (e.isBoss) {
                  e.slowTime = Math.max(e.slowTime, 1.2);
                  e.slowPct = Math.max(e.slowPct ?? 0, 0.35);
                } else {
                  e.rootTime = Math.max(e.rootTime, 1.2);
                }
                this.damageEnemy(ctx, e, h.damage, false, "arcane-burst", "chroma", 0, 0, 1.4, false, "skill");
              }
            } finally {
              this._releaseEnemySnap(snap);
            }
          }
        }
      } else if (h.kind === "chroma_sanctuary") {
        // Chroma Mage [Q] — Vùng Phục Hồi Màu Sắc (6s): +15% elemental damage for allies inside!
        const sr = h.radius + player.radius;
        const sdx = player.x - h.x;
        const sdy = player.y - h.y;
        if (Math.abs(sdx) <= sr && Math.abs(sdy) <= sr && sdx * sdx + sdy * sdy <= sr * sr) {
          player.chromaBloomBonusTime = Math.max(player.chromaBloomBonusTime, 0.5);
        }
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 1.0;
          ctx.colorSys.triggerWave(h.x, h.y, h.radius, 180);
          ctx.onCoopPartySupport?.({
            kind: "elem_boost",
            x: h.x,
            y: h.y,
            radius: h.radius,
            amount: 15,
            duration: 1.25,
          });
        }
      } else if (h.kind === "vortex") {
        // Chroma Mage [E] Void-Chroma Vortex: pulls enemies, strips buffs & pulses elements!
        h.tickTimer -= dt;
        const pullR = h.radius + 14;
        const pullRSq = pullR * pullR;
        const enemies = spawner.enemies;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          const dx = h.x - e.x;
          const dy = h.y - e.y;
          if (Math.abs(dx) >= pullR || Math.abs(dy) >= pullR) continue;
          const dSq = dx * dx + dy * dy;
          if (dSq > 16 && dSq < pullRSq) {
            const d = Math.sqrt(dSq);
            e.enrageBuffTime = 0;
            const pull = (e.isBoss ? 24 : 68) * dt;
            world.moveWithCollision(e, (dx / d) * pull, (dy / d) * pull, e.radius * 0.7);
          }
        }
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.36;
          const snap = this._acquireEnemySnap(spawner.enemies);
          try {
            for (let ei = 0; ei < snap.length; ei++) {
              const e = snap[ei];
              const er = h.radius + e.radius;
              const edx = e.x - h.x;
              const edy = e.y - h.y;
              if (Math.abs(edx) > er || Math.abs(edy) > er || edx * edx + edy * edy > er * er) continue;
              const el = VORTEX_POOL[Math.floor(Math.random() * VORTEX_POOL.length)];
              this.damageEnemy(ctx, e, h.damage, false, ELEMENT_HIT_PRESET[el], el);
            }
          } finally {
            this._releaseEnemySnap(snap);
          }
        }
      } else if (h.kind === "acid_pool") {
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.5;
          const snap = this._acquireEnemySnap(spawner.enemies);
          try {
            for (let ei = 0; ei < snap.length; ei++) {
              const e = snap[ei];
              const er = h.radius + e.radius;
              const edx = e.x - h.x;
              const edy = e.y - h.y;
              if (Math.abs(edx) > er || Math.abs(edy) > er || edx * edx + edy * edy > er * er) continue;
              this.damageEnemy(ctx, e, h.damage, false, "hit-poison", "nature", 0, 0, 0.5);
            }
          } finally {
            this._releaseEnemySnap(snap);
          }
        }
      } else if (h.kind === "moss_pool") {
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.6;
          const pr = h.radius + player.radius;
          const pdx = player.x - h.x;
          const pdy = player.y - h.y;
          if (Math.abs(pdx) <= pr && Math.abs(pdy) <= pr && pdx * pdx + pdy * pdy <= pr * pr) {
            this.damagePlayer(ctx, h.damage, h.x, h.y);
          }
        }
      } else if (h.kind === "null_frost") {
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.5;
          const snap = this._acquireEnemySnap(spawner.enemies);
          try {
            for (let ei = 0; ei < snap.length; ei++) {
              const e = snap[ei];
              const er = h.radius + e.radius;
              const edx = e.x - h.x;
              const edy = e.y - h.y;
              if (Math.abs(edx) > er || Math.abs(edy) > er || edx * edx + edy * edy > er * er) continue;
              e.slowTime = Math.max(e.slowTime, 0.5);
              e.normalAmpTime = Math.max(e.normalAmpTime, 0.8);
              this.damageEnemy(ctx, e, h.damage, false, "hit-ice", undefined, 0, 0, 0.4);
            }
          } finally {
            this._releaseEnemySnap(snap);
          }
        } else {
          const enemies = spawner.enemies;
          for (let ei = 0; ei < enemies.length; ei++) {
            const e = enemies[ei];
            const er = h.radius + e.radius;
            const edx = e.x - h.x;
            const edy = e.y - h.y;
            if (Math.abs(edx) > er || Math.abs(edy) > er || edx * edx + edy * edy > er * er) continue;
            e.slowTime = Math.max(e.slowTime, 0.5);
            e.normalAmpTime = Math.max(e.normalAmpTime, 0.8);
          }
        }
      } else if (h.kind === "chroma_bloom") {
        const pr = h.radius + player.radius;
        const pdx = player.x - h.x;
        const pdy = player.y - h.y;
        const inBloom = Math.abs(pdx) <= pr && Math.abs(pdy) <= pr && pdx * pdx + pdy * pdy <= pr * pr;
        if (inBloom) {
          player.chromaBloomBonusTime = Math.max(player.chromaBloomBonusTime, 0.5);
        }
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.65;
          if (inBloom) {
            const heal = Math.max(2, Math.round(player.maxHp * 0.03));
            player.hp = Math.min(player.maxHp, player.hp + heal);
            player.stamina = Math.min(player.maxStamina, player.stamina + 6);
          }
        }
      } else if (h.kind === "flame_trail") {
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.45;
          const pr = h.radius + player.radius;
          const pdx = player.x - h.x;
          const pdy = player.y - h.y;
          if (Math.abs(pdx) <= pr && Math.abs(pdy) <= pr && pdx * pdx + pdy * pdy <= pr * pr) {
            this.damagePlayer(ctx, h.damage, h.x, h.y);
          }
        }
      } else if (h.kind === "bleach_zone") {
        if (h.expandMaxRadius && h.radius < h.expandMaxRadius) {
          h.radius = Math.min(h.expandMaxRadius, h.radius + 7 * dt);
        }
        const pr = h.radius + player.radius;
        const pdx = player.x - h.x;
        const pdy = player.y - h.y;
        if (Math.abs(pdx) <= pr && Math.abs(pdy) <= pr && pdx * pdx + pdy * pdy <= pr * pr) {
          player.stamina = Math.max(0, player.stamina - 10 * dt);
          if ((player.fortressCcResistTime ?? 0) <= 0) {
            player.bleachDebuffTime = Math.max(player.bleachDebuffTime, 1.0);
          }
        }
      } else if (h.kind === "quantum_mine") {
        if (!h.triggered && h.age >= 0.25) {
          let earlyTrigger = false;
          if (h.age < h.delay) {
            const enemies = spawner.enemies;
            for (let ei = 0; ei < enemies.length; ei++) {
              const e = enemies[ei];
              const tr = 28 + e.radius;
              const edx = e.x - h.x;
              const edy = e.y - h.y;
              if (Math.abs(edx) <= tr && Math.abs(edy) <= tr && edx * edx + edy * edy <= tr * tr) {
                earlyTrigger = true;
                break;
              }
            }
          }
          if (h.age >= h.delay || earlyTrigger) {
            h.triggered = true;
            h.age = h.maxLife;
            const linkedFx = this._mineLiveFx.get(h.uid);
            if (linkedFx) {
              if (earlyTrigger) vfx.expireLive?.(linkedFx);
              this._mineLiveFx.delete(h.uid);
            }
            const mineEl: ElementType = Math.round(h.angle ?? 0) % 2 === 1 ? "quake" : "ice";
            sfx.playExplosion();
            ctx.addShake(2.6);
            vfx.spawnPooled(mineEl === "ice" ? "ice-shatter" : "ground-slam", { x: h.x, y: h.y, scale: 0.9 });
            vfx.spawnGroundDecal?.(h.x, h.y, mineEl === "ice" ? "frost" : "quake", 1.05);
            const snap = this._acquireEnemySnap(spawner.enemies);
            try {
              for (let ei = 0; ei < snap.length; ei++) {
                const e = snap[ei];
                const er = h.radius + e.radius;
                const edx = e.x - h.x;
                const edy = e.y - h.y;
                if (Math.abs(edx) > er || Math.abs(edy) > er || edx * edx + edy * edy > er * er) continue;
                const { dmg, crit } = this._rollDamage(ctx, 0.85, 10, true, e);
                this.damageEnemy(ctx, e, dmg, crit, ELEMENT_HIT_PRESET[mineEl], mineEl, 0, 0, 1.4);
              }
            } finally {
              this._releaseEnemySnap(snap);
            }
          }
        }
      } else if (!h.triggered && h.age >= h.delay) {
        h.triggered = true;
        if (h.kind === "tempest_sigil") {
          sfx.playExplosion();
          ctx.addShake(3.4);
          vfx.spawnPooled("zap-hit", { x: h.x, y: h.y - 4, scale: 1.1 });
          vfx.spawnGroundDecal?.(h.x, h.y, "volt", 1.25);
          const snap = this._acquireEnemySnap(spawner.enemies);
          try {
            for (let ei = 0; ei < snap.length; ei++) {
              const e = snap[ei];
              const er = h.radius + e.radius;
              const edx = e.x - h.x;
              const edy = e.y - h.y;
              if (Math.abs(edx) > er || Math.abs(edy) > er || edx * edx + edy * edy > er * er) continue;
              const { dmg, crit } = this._rollDamage(ctx, 1.75, 12, true, e);
              if (!e.isBoss) e.stunTime = Math.max(e.stunTime, 0.45);
              this.damageEnemy(ctx, e, dmg, crit, "zap-hit", "volt", 0, 0, 1.8);
            }
          } finally {
            this._releaseEnemySnap(snap);
          }
        } else if (h.kind === "meteor") {
          sfx.playExplosion();
          ctx.addShake(3.0);
          vfx.spawnPooled("boss-starfall", { x: h.x, y: h.y });
          vfx.spawnPooled("explode-fire", { x: h.x, y: h.y });
          const mEl: ElementType = h.element ?? METEOR_ELEMS[h.uid % METEOR_ELEMS.length];
          vfx.spawnGroundDecal?.(h.x, h.y, elementToGroundDecal(mEl), 1.25);
          const hitPreset = ELEMENT_HIT_PRESET[mEl] ?? "hit-fire";
          const snap = this._acquireEnemySnap(spawner.enemies);
          try {
            for (let ei = 0; ei < snap.length; ei++) {
              const e = snap[ei];
              const er = h.radius + e.radius;
              const edx = e.x - h.x;
              const edy = e.y - h.y;
              if (Math.abs(edx) > er || Math.abs(edy) > er || edx * edx + edy * edy > er * er) continue;
              if (h.ignoreReactionIcd) e.reactionIcd = 0;
              this.damageEnemy(
                ctx,
                e,
                h.damage,
                Math.random() < 0.35,
                hitPreset,
                mEl,
                0,
                0,
                1.5
              );
            }
          } finally {
            this._releaseEnemySnap(snap);
          }
        } else if (h.kind === "afterimage") {
          // Bit Rogue [E] Frame-Skip Afterimage: Void pull + crimson-violet cross-slash execution!
          sfx.playExplosion();
          ctx.addShake(3.2);
          vfx.spawnPooled("eclipse-reap", { x: h.x, y: h.y - 4, scale: 1.05 });
          vfx.spawnPooled("bleed-slash", { x: h.x, y: h.y - 6, scale: 1.0 });
          vfx.spawnGroundDecal?.(h.x, h.y, "void", 1.15);
          this._pullEnemiesAround(ctx, h.x, h.y, h.radius + 10, 14);
          const snap = this._acquireEnemySnap(spawner.enemies);
          try {
            for (let ei = 0; ei < snap.length; ei++) {
              const e = snap[ei];
              const er = h.radius + e.radius;
              const edx = e.x - h.x;
              const edy = e.y - h.y;
              if (Math.abs(edx) > er || Math.abs(edy) > er || edx * edx + edy * edy > er * er) continue;
              this.damageEnemy(ctx, e, h.damage, true, "bleed-slash", "void", 0, 0, 1.6);
            }
          } finally {
            this._releaseEnemySnap(snap);
          }
        } else if (h.owner === "enemy") {
          const isUnblockable = Boolean(
            h.unblockable ||
              h.telegraphKind === "unblockable" ||
              h.kind === "boss_erase" ||
              h.kind === "boss_cross" ||
              h.kind === "boss_rot_cross" ||
              h.kind === "parallel_beam" ||
              h.kind === "chrono_ring"
          );
          sfx.playExplosion();
          ctx.addShake(3.2);
          if (h.kind === "boss_thorns") {
            vfx.spawnPooled("boss-thorns", { x: h.x, y: h.y });
            vfx.spawnGroundDecal?.(h.x, h.y, "quake", 1.1);
          } else if (h.kind === "skyfall_crystal") {
            vfx.spawnPooled("ice-shatter", { x: h.x, y: h.y });
            vfx.spawnGroundDecal?.(h.x, h.y, "frost", 1.0);
          } else if (h.kind === "pollen_vortex") {
            vfx.spawnLive("pixtel/b1_mob_zephyr_moth", {
              x: h.x,
              y: h.y - 6,
              startTime: 0.18,
              options: { mode: "vortex" },
              priority: 4,
              maxLife: 0.65,
            });
          } else if (h.kind === "volt_snare") {
            vfx.spawnLive("pixtel/b1_mob_prism_arachnid", {
              x: h.x,
              y: h.y - 4,
              options: { mode: "web" },
              priority: 4,
              maxLife: 0.62,
            });
          } else if (h.kind === "parallel_beam") {
            vfx.spawnLive("pixtel/prism-beam", {
              x: h.x,
              y: h.y - 14,
              angle: h.angle ?? 0,
              startTime: 0.03,
              maxLife: 0.65,
              options: { length: Math.min(180, h.radius), palette: PAL.neon },
              priority: 5,
            });
            if (h.liveVfx) {
              vfx.spawnLive(h.liveVfx.modId, {
                x: h.x,
                y: h.y + (h.liveVfx.offsetY ?? 0),
                angle: h.angle ?? 0,
                startTime: h.liveVfx.startTime,
                options: h.liveVfx.mode ? { mode: h.liveVfx.mode } : undefined,
                priority: 4,
              });
            }
          } else if (h.kind === "chrono_ring") {
            vfx.spawnLive("pixtel/b1_mob_chrono_arbiter", {
              x: h.x,
              y: h.y - 14,
              options: { mode: "shear" },
              priority: 4,
              maxLife: 0.72,
            });
          } else if (h.kind === "stasis_implosion") {
            vfx.spawnPooled("explode-void", { x: h.x, y: h.y });
            vfx.spawnGroundDecal?.(h.x, h.y, "void", 1.2);
            vfx.spawnLive("pixtel/b1_mob_chrono_arbiter", {
              x: h.x,
              y: h.y - 8,
              startTime: 0.2,
              options: { mode: "implosion" },
              priority: 4,
              maxLife: 0.72,
            });
          } else if (h.kind === "boss_slam" || h.kind === "boss_cone") {
            vfx.spawnPooled(h.vfxPreset ?? "ground-slam", { x: h.x, y: h.y });
            vfx.spawnGroundDecal?.(h.x, h.y, presetToGroundDecal(h.vfxPreset, null), 1.35);
            if (h.vfxPreset === "ground-slam-nature") {
              vfx.spawnPooled("dirt-puff", { x: h.x, y: h.y - 2, scale: 0.65 });
            }
            if (h.liveVfx) {
              vfx.spawnLive(h.liveVfx.modId, {
                x: h.x,
                y: h.y + (h.liveVfx.offsetY ?? 0),
                angle: h.angle ?? 0,
                startTime: h.liveVfx.startTime,
                options: h.liveVfx.mode ? { mode: h.liveVfx.mode } : undefined,
                priority: 4,
              });
            }
          } else if (h.kind === "boss_erase") {
            vfx.spawnPooled("boss-smite", { x: h.x, y: h.y });
            vfx.spawnGroundDecal?.(h.x, h.y, "void", 1.45);
            ctx.hazards.push({
              uid: nextEntityUid(),
              owner: "enemy",
              kind: "bleach_zone",
              x: h.x,
              y: h.y,
              radius: 26,
              delay: 0,
              age: 0,
              maxLife: 3.2,
              tickTimer: 0,
              damage: 0,
              triggered: true,
            });
          } else if (h.kind === "boss_cross" || h.kind === "boss_rot_cross") {
            const angles = h.kind === "boss_rot_cross" ? CROSS_ANGLES_DIAG : CROSS_ANGLES_STD;
            for (let ai = 0; ai < angles.length; ai++) {
              const a = angles[ai];
              vfx.spawnLive("pixtel/prism-beam", {
                x: h.x - Math.cos(a) * 90,
                y: h.y - Math.sin(a) * 90,
                angle: a,
                options: { length: 180, palette: PAL.neon },
                priority: 4,
              });
            }
          }

          if (h.kind === "boss_cross") {
            const onH = Math.abs(player.y - h.y) <= 18 && Math.abs(player.x - h.x) <= 95;
            const onV = Math.abs(player.x - h.x) <= 18 && Math.abs(player.y - h.y) <= 95;
            if (onH || onV) this.damagePlayer(ctx, h.damage, h.x, h.y, true, undefined, isUnblockable);
          } else if (h.kind === "boss_rot_cross") {
            const rx = player.x - h.x;
            const ry = player.y - h.y;
            const d1 = Math.abs(rx * 0.7071 - ry * 0.7071);
            const d2 = Math.abs(rx * 0.7071 + ry * 0.7071);
            if ((d1 <= 18 || d2 <= 18) && rx * rx + ry * ry <= 9604) {
              this.damagePlayer(ctx, h.damage, h.x, h.y, true, undefined, isUnblockable);
            }
          } else if (h.kind === "boss_cone") {
            const dx = player.x - h.x;
            const dy = player.y - h.y;
            const pr = h.radius + player.radius;
            if (Math.abs(dx) <= pr && Math.abs(dy) <= pr && dx * dx + dy * dy <= pr * pr) {
              let diff = Math.atan2(dy, dx) - (h.angle ?? 0);
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              if (Math.abs(diff) <= 0.85) {
                this.damagePlayer(ctx, h.damage, h.x, h.y, false, undefined, isUnblockable);
              }
            }
          } else if (h.kind === "parallel_beam") {
            const a = h.angle ?? 0;
            const dirX = Math.cos(a);
            const dirY = Math.sin(a);
            const rx = player.x - h.x;
            const ry = player.y - h.y;
            const along = rx * dirX + ry * dirY;
            const perp = Math.abs(rx * -dirY + ry * dirX);
            if (along >= 0 && along <= h.radius && perp <= 11 + player.radius) {
              this.damagePlayer(ctx, h.damage, h.x, h.y, true, undefined, isUnblockable);
            }
          } else if (h.kind === "pollen_vortex") {
            const dx = h.x - player.x;
            const dy = h.y - player.y;
            const maxPullR = 48 + player.radius;
            const hitR = h.radius + player.radius;
            const checkR = Math.max(maxPullR, hitR);
            if (Math.abs(dx) <= checkR && Math.abs(dy) <= checkR) {
              const dSq = dx * dx + dy * dy;
              if (dSq > 16 && dSq <= maxPullR * maxPullR) {
                const d = Math.sqrt(dSq);
                const pull = Math.min(16, d - 4);
                world.moveWithCollision(player, (dx / d) * pull, (dy / d) * pull, player.radius);
              }
              if (dSq <= hitR * hitR) {
                this.damagePlayer(ctx, h.damage, h.x, h.y, false, undefined, isUnblockable);
              }
            }
          } else if (h.kind === "volt_snare") {
            const pr = h.radius + player.radius;
            const pdx = player.x - h.x;
            const pdy = player.y - h.y;
            if (Math.abs(pdx) <= pr && Math.abs(pdy) <= pr && pdx * pdx + pdy * pdy <= pr * pr) {
              if (player.perfectDashWindow <= 0 && player.invuln <= 0) {
                player.stamina = Math.max(0, player.stamina - 12);
              }
              this.damagePlayer(ctx, h.damage, h.x, h.y, false, undefined, isUnblockable);
            }
          } else {
            const pr = h.radius + player.radius;
            const dx = player.x - h.x;
            const dy = player.y - h.y;
            if (Math.abs(dx) <= pr && Math.abs(dy) <= pr) {
              const dSq = dx * dx + dy * dy;
              if (dSq <= pr * pr) {
                if (h.knockback && h.knockback > 0 && player.perfectDashWindow <= 0 && player.invuln <= 0) {
                  const d = Math.sqrt(dSq) || 1;
                  world.moveWithCollision(player, (dx / d) * h.knockback, (dy / d) * h.knockback, player.radius);
                }
                this.damagePlayer(
                  ctx,
                  h.damage,
                  h.x,
                  h.y,
                  h.kind === "boss_erase" || h.kind === "chrono_ring",
                  undefined,
                  isUnblockable
                );
              }
            }
          }
        }
      }

      if (h.age >= h.maxLife) {
        if (h.kind === "quantum_mine") this._mineLiveFx.delete(h.uid);
        const last = hazards.pop()!;
        if (i < hazards.length) hazards[i] = last;
      }
    }

    // 5. Update Enemies & Bosses
    const safeZone = Boolean(ctx.safeZone);
    const playerInTown = safeZone || world.isInSafeTown(player.x, player.y);
    const hostTargetable = !playerInTown && (player.untargetableTime ?? 0) <= 0;
    const hostShieldGuard = player.shieldTime > 0 || (player.shieldWallTime ?? 0) > 0;
    const hasCoopTargets = Boolean(ctx.coopTargets && ctx.coopTargets.length > 0);
    const validCoop = this._validCoopTargetsScratch;
    validCoop.length = 0;
    if (!ctx.isCoopGuest && hasCoopTargets) {
      const coopTargets = ctx.coopTargets!;
      for (let ci = 0; ci < coopTargets.length; ci++) {
        const ct = coopTargets[ci];
        if (ct.hp <= 0) continue;
        if (safeZone || world.isInSafeTown(ct.x, ct.y)) continue;
        let slot = this._validCoopPool[validCoop.length];
        if (!slot) {
          slot = { id: "", x: 0, y: 0, shieldGuard: false, classId: undefined };
          this._validCoopPool[validCoop.length] = slot;
        }
        slot.id = ct.id;
        slot.x = ct.x;
        slot.y = ct.y;
        slot.shieldGuard = Boolean(ct.shieldGuard);
        slot.classId = ct.classId;
        validCoop.push(slot);
      }
    }
    const hasValidCoopTargets = validCoop.length > 0;
    const aggroRadiusMult = ctx.isCoopGuest ? 1 : this._fx(ctx).getAggroMultiplier(ctx.inv, player.classId);
    const partySize = this._getCoopPartySize(ctx);
    const coopCadenceMult = 1 + Math.max(0, partySize - 1) * 0.1;

    const enemySnap = this._acquireEnemySnap(spawner.enemies);
    try {
      for (let ei = 0; ei < enemySnap.length; ei++) {
        const e = enemySnap[ei];
        if (!e || e.hp <= 0) continue;
        if (e.isBoss || e.maxBleachShield > 0) {
          if (!e.weakPointActive) {
            e.weakPointActive = true;
            e.weakPointAngle = ((e.uid % 4) * Math.PI) / 2;
          } else {
            e.weakPointAngle = (e.weakPointAngle ?? 0) + (e.isBoss ? 0.55 : 0.35) * dt;
          }
        }
        if (e.weakPointIcd && e.weakPointIcd > 0) e.weakPointIcd = Math.max(0, e.weakPointIcd - dt);
        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
        if (e.spawnAnimTime && e.spawnAnimTime > 0) e.spawnAnimTime = Math.max(0, e.spawnAnimTime - dt);
        if (e.alertTimer && e.alertTimer > 0) e.alertTimer = Math.max(0, e.alertTimer - dt);
        if (e.hurtTilt && e.hurtTilt > 0) e.hurtTilt = Math.max(0, e.hurtTilt - dt);
        if (e.reactionIcd > 0) e.reactionIcd = Math.max(0, e.reactionIcd - dt);
        if (e.rootTime > 0) e.rootTime = Math.max(0, e.rootTime - dt);
        if (e.stunTime > 0) e.stunTime = Math.max(0, e.stunTime - dt);
        if ((e.airborneTime ?? 0) > 0) e.airborneTime = Math.max(0, (e.airborneTime ?? 0) - dt);
        if ((e.staggeredTime ?? 0) > 0) e.staggeredTime = Math.max(0, (e.staggeredTime ?? 0) - dt);
        if ((e.tauntTime ?? 0) > 0) {
          e.tauntTime = Math.max(0, (e.tauntTime ?? 0) - dt);
          if (e.tauntTime <= 0) e.tauntTargetId = undefined;
        }
        if ((e.voidMarkTimer ?? 0) > 0) {
          e.voidMarkTimer = Math.max(0, (e.voidMarkTimer ?? 0) - dt);
          if (e.voidMarkTimer <= 0) e.voidMarkStacks = 0;
        }
        if ((e.weakenTime ?? 0) > 0) {
          e.weakenTime = Math.max(0, (e.weakenTime ?? 0) - dt);
          if (e.weakenTime <= 0) e.weakenPct = 0;
        }
        if ((e.rogueDeathMarkTime ?? 0) > 0) {
          e.rogueDeathMarkTime = Math.max(0, (e.rogueDeathMarkTime ?? 0) - dt);
          if (e.rogueDeathMarkTime <= 0 && e.hp > 0) {
            const dmDmg = Math.max(6, e.rogueDeathMarkDamage ?? Math.round(player.atk * 1.4));
            e.rogueDeathMarkDamage = 0;
            sfx.playExplosion();
            vfx.spawnPooled("eclipse-reap", { x: e.x, y: e.y - 6, scale: 1.05 });
            vfx.spawnDamageText(e.x, e.y - 24, `✦ TỬ ẤN NỔ!`, { crit: true, color: "#ff55aa" });
            this._applyRogueVoidMark(ctx, e, 1);
            this.damageEnemy(ctx, e, dmDmg, true, "explode-void", "void", 0, 0, 1.4, true, "heavy");
            if (e.hp <= 0) continue;
          }
        }
        if (e.vulnTime > 0) e.vulnTime = Math.max(0, e.vulnTime - dt);
        if ((e.supportCastCd ?? 0) > 0) e.supportCastCd = Math.max(0, (e.supportCastCd ?? 0) - dt);
        if ((e.bleachTrailTimer ?? 0) > 0) e.bleachTrailTimer = Math.max(0, (e.bleachTrailTimer ?? 0) - dt);
        decayEnemyThreat(e, dt);
        if (e.critVulnTime > 0) e.critVulnTime = Math.max(0, e.critVulnTime - dt);
        if (e.normalAmpTime > 0) e.normalAmpTime = Math.max(0, e.normalAmpTime - dt);
        if (e.disruptTime > 0) e.disruptTime = Math.max(0, e.disruptTime - dt);
        if (e.blightDecayTime > 0) e.blightDecayTime = Math.max(0, e.blightDecayTime - dt);
        if (e.chromaSlowBonusTime > 0) e.chromaSlowBonusTime = Math.max(0, e.chromaSlowBonusTime - dt);
        if (e.enrageBuffTime > 0) e.enrageBuffTime = Math.max(0, e.enrageBuffTime - dt);
        if (e.guardTime > 0) e.guardTime = Math.max(0, e.guardTime - dt);
        if (e.dashTime > 0) e.dashTime = Math.max(0, e.dashTime - dt);
        if (e.aggroLockTimer && e.aggroLockTimer > 0) e.aggroLockTimer = Math.max(0, e.aggroLockTimer - dt);
        if (e.counterCooldown && e.counterCooldown > 0) {
          e.counterCooldown = Math.max(0, e.counterCooldown - dt);
        }
        if (e.counterPressureTimer && e.counterPressureTimer > 0) {
          e.counterPressureTimer = Math.max(0, e.counterPressureTimer - dt);
          if (e.counterPressureTimer === 0) e.counterPressure = 0;
        }
        if (e.counterWindupTime && e.counterWindupTime > 0) {
          if (e.stunTime > 0 || e.rootTime > 0) {
            e.counterWindupTime = 0;
          } else {
            e.counterWindupTime = Math.max(0, e.counterWindupTime - dt);
            if (e.counterWindupTime === 0 && e.hp > 0) {
              const profile = ENEMY_COUNTER_PROFILES[e.defId];
              if (profile) {
                const angle = e.counterAngle ?? Math.atan2(player.y - e.y, player.x - e.x);
                const dir = this._toDirectionalVfx(angle, 0.7);
                e.counterCooldown = profile.cooldown;
                e.vulnTime = Math.max(e.vulnTime, profile.vulnerableTime);
                e.counterPressure = 0;
                vfx.spawnLive("melee/heavy-cleave", {
                  x: e.x,
                  y: e.y - 12,
                  angle: dir.angle,
                  flip: dir.flip,
                  maxLife: 0.42,
                  options: { palette: PAL.fire, radius: profile.range },
                  priority: 4,
                });
                const hpBefore = player.hp;
                this._enemyConeHitPlayer(
                  ctx,
                  e,
                  angle,
                  profile.range,
                  profile.halfCone,
                  profile.damageMult,
                  "counter"
                );
                if (player.hp < hpBefore) {
                  ctx.addShake(2.4);
                  ctx.addHitstop(0.04);
                }
              }
            }
          }
        }
        if (e.animTime > 0) {
          e.animTime = Math.max(0, e.animTime - dt);
          const animProgress = Math.min(1, Math.max(0, 1 - e.animTime / Math.max(0.05, e.animDuration)));
          if (e.animKind === "leap_slam" && !e.animImpactDone && animProgress >= 0.74) {
            e.animImpactDone = true;
            vfx.spawnPooled("acid-splash", { x: e.x, y: e.y - 3, scale: 0.92 });
            for (let d = 0; d < 8; d++) {
              const da = (d / 8) * Math.PI * 2;
              vfx.spawnPixelDot(
                e.x + Math.cos(da) * 5,
                e.y - 2 + Math.sin(da) * 4,
                Math.cos(da) * 42,
                Math.sin(da) * 30 - 18,
                d % 2 === 0 ? "#66ff77" : "#b8ff77",
                0.26,
                2
              );
            }
            sfx.playHit();
            this._enemyConeHitPlayer(ctx, e, e.animAngle, 34, Math.PI, 1.08);
          }
          if (e.animKind === "roll_charge" && !e.animImpactDone && animProgress >= 0.42) {
            e.animImpactDone = true;
            vfx.spawnPooled("dirt-puff", { x: e.x, y: e.y - 2, scale: 0.42 });
          }
          if (e.animKind === "chrono_shear" && !e.animImpactDone && animProgress >= 0.88) {
            e.animImpactDone = true;
            const bAng = e.animAngle + Math.PI / 2;
            e.dashTime = 0.14;
            e.dashVx = Math.cos(bAng) * 230;
            e.dashVy = Math.sin(bAng) * 230;
          }
          if (e.animTime === 0) e.animKind = "idle";
        }

        if (e.elementTime > 0) {
          e.elementTime -= dt;
          if (e.elementTime <= 0) {
            e.element = null;
            const tr = this._teamResonanceTrackers.get(e.uid);
            if (tr) tr.auraOwnerId = null;
          }
        }
        if (e.slowTime > 0) {
          e.slowTime = Math.max(0, e.slowTime - dt);
          if (e.slowTime <= 0) e.slowPct = 0;
        }
        if (e.burnTime > 0) {
          e.burnTime -= dt;
          e.burnTick -= dt;
          if (e.burnTick <= 0) {
            e.burnTick = 0.6;
            this._teamResonanceSuppress++;
            try {
              this.damageEnemy(ctx, e, Math.max(4, Math.round(player.atk * 0.3)), false, "hit-fire", undefined, 0, 0, 0.25);
            } finally {
              this._teamResonanceSuppress--;
            }
            if (e.hp <= 0) continue;
          }
        }
        if (e.poisonTime > 0) {
          e.poisonTime -= dt;
          e.poisonTick -= dt;
          if (e.poisonTick <= 0) {
            e.poisonTick = 0.7;
            this._teamResonanceSuppress++;
            try {
              this.damageEnemy(ctx, e, Math.max(4, Math.round(player.atk * 0.28)), false, "hit-poison", undefined, 0, 0, 0.25);
            } finally {
              this._teamResonanceSuppress--;
            }
            if (e.hp <= 0) continue;
          }
        }

        const edef = ENEMIES[e.defId];
        if (!edef) continue;

        const pdx = player.x - e.x;
        const pdy = player.y - e.y;

        if (ctx.isCoopGuest) {
          // Authoritative enemy movement, AI, projectiles, hazards & direct strikes run on Room Host and sync to Guest; Guest still checks local contact damage!
          if (e.state === "aggro" && e.stunTime <= 0 && (player.untargetableTime ?? 0) <= 0) {
            const contactDist =
              player.perfectDashWindow > 0 ? e.radius + player.radius + 5 : e.radius + player.radius;
            if (Math.abs(pdx) <= contactDist && Math.abs(pdy) <= contactDist && pdx * pdx + pdy * pdy <= contactDist * contactDist) {
              this.damagePlayer(ctx, this._enemyEffectiveAtk(e), e.x, e.y, false, e.level);
            }
          }
          continue;
        }

        const localPlayerDist = Math.sqrt(pdx * pdx + pdy * pdy);

        // Multi-player target selection: Prism Knight hard taunt + MMO Threat Table (Boss/Bruiser) + Flanker backline dive!
        let chosenId: string | undefined;
        let tgtX = player.x;
        let tgtY = player.y;
        let tgtInTown = true;
        let distToPlayer = localPlayerDist;

        if (!hasValidCoopTargets) {
          if (hostTargetable) {
            chosenId = "__host__";
            tgtInTown = false;
          }
        } else {
          const candidates = this._targetCandidatesScratch;
          candidates.length = 0;
          let candIdx = 0;
          if (hostTargetable) {
            let slot = this._targetCandidatePool[candIdx];
            if (!slot) {
              slot = { id: "", x: 0, y: 0, d: 0, shieldGuard: false, classId: undefined };
              this._targetCandidatePool[candIdx] = slot;
            }
            slot.id = "__host__";
            slot.x = player.x;
            slot.y = player.y;
            slot.d = localPlayerDist;
            slot.shieldGuard = hostShieldGuard;
            slot.classId = player.classId;
            candidates.push(slot);
            candIdx++;
          }
          for (let ci = 0; ci < validCoop.length; ci++) {
            const ct = validCoop[ci];
            let slot = this._targetCandidatePool[candIdx];
            if (!slot) {
              slot = { id: "", x: 0, y: 0, d: 0, shieldGuard: false, classId: undefined };
              this._targetCandidatePool[candIdx] = slot;
            }
            const cdx = ct.x - e.x;
            const cdy = ct.y - e.y;
            slot.id = ct.id;
            slot.x = ct.x;
            slot.y = ct.y;
            slot.d = Math.sqrt(cdx * cdx + cdy * cdy);
            slot.shieldGuard = ct.shieldGuard;
            slot.classId = ct.classId;
            candidates.push(slot);
            candIdx++;
          }

          let chosen: TargetCandidate | undefined;
          if ((e.tauntTime ?? 0) > 0 && e.tauntTargetId) {
            const tauntId = e.tauntTargetId;
            for (let ci = 0; ci < candidates.length; ci++) {
              if (candidates[ci].id === tauntId) {
                chosen = candidates[ci];
                break;
              }
            }
          }
          if (!chosen) {
            chosen = pickTacticalTarget(e, edef, candidates);
          }
          if (chosen) {
            chosenId = chosen.id;
            tgtX = chosen.x;
            tgtY = chosen.y;
            tgtInTown = false;
            distToPlayer = chosen.d;
          }
        }

        if (chosenId && chosenId !== e.aggroTargetId) {
          e.aggroTargetId = chosenId;
          e.aggroLockTimer = 1.2;
        }

        if (distToPlayer > 460 && e.state === "patrol") continue;

        if (distToPlayer < 260 && Math.random() < dt * 2.2) {
          const ambCol =
            e.biome === "meadow"
              ? "#78ff8a"
              : e.biome === "quartz"
                ? "#9befff"
                : e.biome === "amber"
                  ? "#ffaa3b"
                  : "#c97aff";
          vfx.spawnPixelDot(
            e.x + (Math.random() - 0.5) * 18,
            e.y - 8 - Math.random() * 14,
            (Math.random() - 0.5) * 10,
            -10 - Math.random() * 12,
            ambCol,
            0.45,
            Math.random() < 0.4 ? 2 : 1
          );
        }

        if (e.state === "patrol") {
          const effAggroRadius = edef.aggroRadius * aggroRadiusMult;
          if (!tgtInTown && (player.stealthTime ?? 0) <= 0 && distToPlayer <= effAggroRadius) {
            e.state = "aggro";
            e.alertTimer = 0.72;
            this._alertCampPack(ctx, e);
            if (e.isBoss) sfx.playBossPhaseRoar(e.defId, 1);
          }
        } else if (e.state === "aggro") {
          if ((player.stealthTime ?? 0) > 0 && !hasCoopTargets) {
            e.state = "patrol";
          } else {
            const hdx = e.homeX - e.x;
            const hdy = e.homeY - e.y;
            const leashR = edef.leashRadius;
            if (tgtInTown || hdx * hdx + hdy * hdy > leashR * leashR || distToPlayer > leashR + 60) {
              e.state = "leash";
              if (e.defId === "boss_the_eraser") spawner.arenaTotems.length = 0;
            }
          }
        } else if (e.state === "leash") {
          e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.22 * dt);
          const hdx = e.homeX - e.x;
          const hdy = e.homeY - e.y;
          if (Math.abs(hdx) < 14 && Math.abs(hdy) < 14 && hdx * hdx + hdy * hdy < 196) {
            e.state = "patrol";
            e.phase = 1;
            e.bleachShield = e.isBoss ? Math.round(e.maxBleachShield * 0.4) : e.maxBleachShield;
          }
        }

        // Stunned / Shield-broken / Airborne enemies skip movement & attacks!
        if (e.stunTime > 0 || (e.airborneTime ?? 0) > 0) continue;

        const enrageSpd = e.enrageBuffTime > 0 ? 1.18 : 1.0;
        const slowFactor = e.slowTime > 0 ? Math.max(0.45, 1 - (e.slowPct && e.slowPct > 0 ? e.slowPct : 0.45)) : 1.0;
        const moveSpd = e.rootTime > 0 ? 0 : e.spd * enrageSpd * slowFactor;

        if (e.state === "leash") {
          const ang = Math.atan2(e.homeY - e.y, e.homeX - e.x);
          this._setEnemyDirFromAngle(e, ang);
          world.moveWithCollision(e, Math.cos(ang) * e.spd * 1.35 * dt, Math.sin(ang) * e.spd * 1.35 * dt, e.radius * 0.7);
          e.walkTime += dt * 1.3;
          continue;
        }

        if (e.state === "patrol") {
          e.patrolWait -= dt;
          const patDx = e.patrolTargetX - e.x;
          const patDy = e.patrolTargetY - e.y;
          if (e.patrolWait <= 0 || (Math.abs(patDx) < 6 && Math.abs(patDy) < 6 && patDx * patDx + patDy * patDy < 36)) {
            const ang = Math.random() * Math.PI * 2;
            const r = 14 + Math.random() * 26;
            e.patrolTargetX = e.homeX + Math.cos(ang) * r;
            e.patrolTargetY = e.homeY + Math.sin(ang) * r;
            e.patrolWait = 2.0 + Math.random() * 2.4;
          } else {
            const ang = Math.atan2(patDy, patDx);
            this._setEnemyDirFromAngle(e, ang);
            world.moveWithCollision(e, Math.cos(ang) * moveSpd * 0.42 * dt, Math.sin(ang) * moveSpd * 0.42 * dt, e.radius * 0.7);
            e.walkTime += dt * 0.6;
          }
          continue;
        }

        // === AGGRO COMBAT AI ===
        const rawAng = Math.atan2(tgtY - e.y, tgtX - e.x);
        if (e.animTime <= 0) {
          this._setEnemyDirFromAngle(e, rawAng);
        }
        const cdRate = (e.disruptTime > 0 ? 0.78 : 1.3) * coopCadenceMult; // Sharper enemy cadence + Co-op party pressure!
        e.aiTimer -= dt * cdRate;
        e.specialTimer -= dt * cdRate;
        e.walkTime += dt;

        const prevProjLen = ctx.projectiles.length;
        const prevHazLen = ctx.hazards.length;

        // Elite Affix: Tẩy Màu (leaves white slowing bleach_zone patches behind while aggro!)
        if (e.eliteAffixes?.includes("bleach_trail") && (e.bleachTrailTimer ?? 0) <= 0) {
          e.bleachTrailTimer = 1.35;
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "enemy",
            kind: "bleach_zone",
            x: e.x,
            y: e.y,
            radius: 18,
            delay: 0,
            age: 0,
            maxLife: 3.4,
            tickTimer: 0,
            damage: 0,
            triggered: true,
          });
        }

        const mobRole = e.mobRole ?? resolveMobRole(edef);

        // Role 4 — Hỗ Trợ (Bleach Weaver): stays back & periodically shields or heals injured allies!
        if (!e.isBoss && mobRole === "support" && (e.supportCastCd ?? 0) <= 0) {
          let bestAlly: EnemyEntity | null = null;
          let bestPriority = 0;
          const enemies = spawner.enemies;
          for (let ai2 = 0; ai2 < enemies.length; ai2++) {
            const ally = enemies[ai2];
            if (ally.uid === e.uid || ally.hp <= 0) continue;
            const adx = ally.x - e.x;
            const ady = ally.y - e.y;
            if (Math.abs(adx) > 138 || Math.abs(ady) > 138 || adx * adx + ady * ady > 19044) continue;
            const missingPct = 1 - ally.hp / Math.max(1, ally.maxHp);
            const needsShield = ally.bleachShield <= 0 ? 0.35 : 0;
            const score = missingPct + needsShield + (ally.isBoss ? 0.25 : 0);
            if (score > bestPriority) {
              bestPriority = score;
              bestAlly = ally;
            }
          }
          if (bestAlly) {
            e.supportCastCd = 3.6;
            this._startEnemyAnim(e, "ember_cast", 0.42, Math.atan2(bestAlly.y - e.y, bestAlly.x - e.x));
            if (bestAlly.hp < bestAlly.maxHp * 0.72) {
              const healAmt = Math.max(8, Math.round(bestAlly.maxHp * 0.14));
              bestAlly.hp = Math.min(bestAlly.maxHp, bestAlly.hp + healAmt);
              vfx.spawnPooled("heal-burst", { x: bestAlly.x, y: bestAlly.y - 6, scale: 0.78 });
              vfx.spawnDamageText(bestAlly.x, bestAlly.y - 16, `+${healAmt} HP`, { color: "#78ff9a" });
            } else {
              const shieldGrant = Math.max(14, Math.round(bestAlly.maxHp * 0.22));
              bestAlly.maxBleachShield = Math.max(bestAlly.maxBleachShield, shieldGrant);
              bestAlly.bleachShield = Math.min(bestAlly.maxBleachShield, bestAlly.bleachShield + shieldGrant);
              vfx.spawnPooled("hit-cyan", { x: bestAlly.x, y: bestAlly.y - 6, scale: 0.85 });
              vfx.spawnDamageText(bestAlly.x, bestAlly.y - 16, "+GIÁP TRẮNG!", { color: "#e6eef8" });
            }
          }
        }

        if (e.dashTime > 0 && e.rootTime <= 0) {
          const dashProgress =
            e.animTime > 0 ? 1 - e.animTime / Math.max(0.05, e.animDuration) : 0.5;
          const dashActiveNow =
            e.animKind !== "leap_slam" || (dashProgress >= 0.2 && dashProgress <= 0.74);
          if (dashActiveNow) {
            world.moveWithCollision(e, e.dashVx * dt, e.dashVy * dt, e.radius * 0.7);
            if (e.animKind !== "leap_slam" && Math.random() < 0.7) {
              const dotCol =
                e.biome === "meadow"
                  ? Math.random() < 0.4
                    ? "#bfa77a"
                    : "#66ff88"
                  : e.biome === "amber"
                    ? "#ffaa33"
                    : e.biome === "ruins"
                      ? "#cc66ff"
                      : "#66f7ff";
              vfx.spawnPixelDot(
                e.x + (Math.random() - 0.5) * 8,
                e.y - 4 + (Math.random() - 0.5) * 6,
                -e.dashVx * 0.16,
                -e.dashVy * 0.16 - 12,
                dotCol,
                0.22,
                2
              );
            }
          }
        } else if (!e.isBoss && mobRole === "support") {
          // Bleach Weaver holds backline at ~112px behind frontline mobs
          const idealDist = 112;
          if (distToPlayer > idealDist + 16) {
            world.moveWithCollision(e, Math.cos(rawAng) * moveSpd * dt, Math.sin(rawAng) * moveSpd * dt, e.radius * 0.7);
          } else if (distToPlayer < idealDist - 24) {
            world.moveWithCollision(e, -Math.cos(rawAng) * moveSpd * 0.75 * dt, -Math.sin(rawAng) * moveSpd * 0.75 * dt, e.radius * 0.7);
          }
          if (e.aiTimer <= 0 && distToPlayer <= 155) {
            this._triggerEnemySkill(ctx, e, edef.ai, rawAng, distToPlayer);
          }
        } else if (edef.ai === "ranged") {
          const idealDist = 96;
          if (distToPlayer > idealDist + 15) {
            world.moveWithCollision(e, Math.cos(rawAng) * moveSpd * dt, Math.sin(rawAng) * moveSpd * dt, e.radius * 0.7);
          } else if (distToPlayer < idealDist - 22) {
            world.moveWithCollision(e, -Math.cos(rawAng) * moveSpd * 0.7 * dt, -Math.sin(rawAng) * moveSpd * 0.7 * dt, e.radius * 0.7);
          }
          if (e.aiTimer <= 0) {
            // Artillery weaves delayed Red explosion zones into its rotation (every 3rd cast, preserving 2-skill signatures!)
            if (e.skillCycle >= 2 && e.skillCycle % 3 === 2 && distToPlayer <= 165) {
              e.skillCycle++;
              e.aiTimer = 2.0;
              this._startEnemyAnim(e, "ember_cast", 0.42, rawAng);
              ctx.hazards.push({
                uid: nextEntityUid(),
                owner: "enemy",
                kind: "boss_slam",
                x: tgtX,
                y: tgtY,
                radius: 24,
                delay: 0.92,
                age: 0,
                maxLife: 1.15,
                tickTimer: 0,
                damage: Math.round(e.atk * 1.15),
                vfxPreset: "ground-slam",
                telegraphKind: "standard",
                triggered: false,
              });
            } else {
              this._triggerEnemySkill(ctx, e, edef.ai, rawAng, distToPlayer);
            }
          }
        } else if (edef.ai === "flanker") {
          const strafe = rawAng + Math.sin(e.walkTime * 3.2) * 0.65;
          world.moveWithCollision(e, Math.cos(strafe) * moveSpd * dt, Math.sin(strafe) * moveSpd * dt, e.radius * 0.7);
          if (e.aiTimer <= 0 && distToPlayer <= 125) {
            this._triggerEnemySkill(ctx, e, edef.ai, rawAng, distToPlayer);
          }
        } else if (
          edef.ai === "boss_warden" ||
          edef.ai === "boss_root" ||
          edef.ai === "boss_amber" ||
          edef.ai === "boss_eraser"
        ) {
          this._updateBossAi(ctx, e, edef.ai, rawAng, moveSpd, distToPlayer, dt);
        } else {
          if (distToPlayer > e.radius + player.radius + 2) {
            world.moveWithCollision(e, Math.cos(rawAng) * moveSpd * dt, Math.sin(rawAng) * moveSpd * dt, e.radius * 0.7);
          }
          if (
            e.aiTimer <= 0 &&
            distToPlayer <=
              (edef.ai === "mini_root_golem" ||
              edef.ai === "mini_quartz_knight" ||
              edef.ai === "mini_amber_warrior" ||
              edef.ai === "mini_void_gatekeeper" ||
              edef.ai === "mini_chrono_arbiter"
                ? 122
                : 95)
          ) {
            this._triggerEnemySkill(ctx, e, edef.ai, rawAng, distToPlayer);
          }
        }

        // Pixel Tinker Hold-LMB Weaken (-20% damage) scales any enemy projectiles & hazards spawned this frame!
        if ((e.weakenTime ?? 0) > 0) {
          const weakenScale = Math.max(0.5, 1 - (e.weakenPct ?? 0.2));
          for (let pi = prevProjLen; pi < ctx.projectiles.length; pi++) {
            if (ctx.projectiles[pi].owner === "enemy") {
              ctx.projectiles[pi].damage = Math.max(1, Math.round(ctx.projectiles[pi].damage * weakenScale));
            }
          }
          for (let hi = prevHazLen; hi < ctx.hazards.length; hi++) {
            if (ctx.hazards[hi].owner === "enemy" && ctx.hazards[hi].damage > 0) {
              ctx.hazards[hi].damage = Math.max(1, Math.round(ctx.hazards[hi].damage * weakenScale));
            }
          }
        }

        // Contact damage against Host player (Guests compute local contact damage independently)
        const contactDist = player.perfectDashWindow > 0 ? e.radius + player.radius + 5 : e.radius + player.radius;
        if (!playerInTown && (player.untargetableTime ?? 0) <= 0 && localPlayerDist <= contactDist) {
          this.damagePlayer(ctx, this._enemyEffectiveAtk(e), e.x, e.y, false, e.level);
        }
      }
    } finally {
      this._releaseEnemySnap(enemySnap);
    }
  }

  private _setEnemyDirFromAngle(e: EnemyEntity, ang: number) {
    const cx = Math.cos(ang);
    const sy = Math.sin(ang);
    e.facing = cx < 0 ? -1 : 1;
    if (Math.abs(cx) >= Math.abs(sy)) {
      e.facingDir = cx < 0 ? "left" : "right";
    } else {
      e.facingDir = sy < 0 ? "up" : "down";
    }
  }

  private _onEnemyProjectileEnd(ctx: CombatContext, p: ProjectileEntity) {
    if (p.spawnHazardOnHit === "moss_pool") {
      ctx.vfx.spawnPooled("acid-splash", { x: p.x, y: p.y - 2, scale: 0.65 });
      ctx.hazards.push({
        uid: nextEntityUid(),
        owner: "enemy",
        kind: "moss_pool",
        x: p.x,
        y: p.y,
        radius: 20,
        delay: 0,
        age: 0,
        maxLife: 3.0,
        tickTimer: 0.35,
        damage: p.hazardDamage ?? Math.max(3, Math.round(p.damage * 0.45)),
        triggered: true,
      });
    }
  }

  private _startEnemyAnim(
    e: EnemyEntity,
    kind: EnemyAnimKind,
    duration: number,
    ang: number,
    lockFront = false
  ) {
    e.animKind = kind;
    e.animDuration = duration;
    e.animTime = duration;
    e.animAngle = ang;
    e.animImpactDone = false;
    this._setEnemyDirFromAngle(e, ang);
    if (lockFront) e.facingDir = "down";
  }

  private _enemyConeHitPlayer(
    ctx: CombatContext,
    e: EnemyEntity,
    aimAngle: number,
    range: number,
    halfCone: number,
    mult: number,
    strikeKind: "cone" | "line" | "counter" = "cone"
  ) {
    const { player, world } = ctx;
    const hitDamage = Math.round(this._enemyEffectiveAtk(e) * mult);
    const inCone = (px: number, py: number, pr: number) => {
      const dx = px - e.x;
      const dy = py - e.y;
      const r = range + pr;
      if (Math.abs(dx) > r || Math.abs(dy) > r) return false;
      const dSq = dx * dx + dy * dy;
      if (dSq > r * r) return false;
      if (dSq <= 256) return true;
      let diff = Math.atan2(dy, dx) - aimAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      return Math.abs(diff) <= halfCone;
    };
    if (inCone(player.x, player.y, player.radius)) {
      this.damagePlayer(ctx, hitDamage, e.x, e.y, false, e.level);
    }
    if (ctx.coopTargets && ctx.onCoopEnemyDirectStrike) {
      for (const ct of ctx.coopTargets) {
        if (ct.hp <= 0) continue;
        if (Boolean(ctx.safeZone) || world.isInSafeTown(ct.x, ct.y)) continue;
        if (inCone(ct.x, ct.y, player.radius)) {
          ctx.onCoopEnemyDirectStrike({
            targetId: ct.id,
            enemyUid: e.uid,
            damage: hitDamage,
            kind: strikeKind,
            x: e.x,
            y: e.y,
            angle: aimAngle,
          });
        }
      }
    }
  }

  private _enemyLineHitPlayer(
    ctx: CombatContext,
    e: EnemyEntity,
    aimAngle: number,
    length: number,
    halfWidth: number,
    mult: number
  ) {
    const { player, world } = ctx;
    const hitDamage = Math.round(this._enemyEffectiveAtk(e) * mult);
    const dirX = Math.cos(aimAngle);
    const dirY = Math.sin(aimAngle);
    const inLine = (px: number, py: number, pr: number) => {
      const rx = px - e.x;
      const ry = py - e.y;
      const along = rx * dirX + ry * dirY;
      const perp = Math.abs(rx * -dirY + ry * dirX);
      return along >= 0 && along <= length && perp <= halfWidth + pr;
    };
    if (inLine(player.x, player.y, player.radius)) {
      this.damagePlayer(ctx, hitDamage, e.x, e.y, false, e.level);
    }
    if (ctx.coopTargets && ctx.onCoopEnemyDirectStrike) {
      for (const ct of ctx.coopTargets) {
        if (ct.hp <= 0) continue;
        if (Boolean(ctx.safeZone) || world.isInSafeTown(ct.x, ct.y)) continue;
        if (inLine(ct.x, ct.y, player.radius)) {
          ctx.onCoopEnemyDirectStrike({
            targetId: ct.id,
            enemyUid: e.uid,
            damage: hitDamage,
            kind: "line",
            x: e.x,
            y: e.y,
            angle: aimAngle,
          });
        }
      }
    }
  }

  private _triggerEnemySkill(
    ctx: CombatContext,
    e: EnemyEntity,
    ai: string,
    rawAng: number,
    distToPlayer: number
  ) {
    const { player, vfx } = ctx;
    const jitter = e.disruptTime > 0 ? (Math.random() - 0.5) * 0.48 : 0;
    const ang = rawAng + jitter;
    const step = e.skillCycle++;

    // 1. SLIME RÊU (null_slime): Nhảy Đập (trì hoãn nổ lúc chạm đất) / Phun Dịch Rêu (nổ vũng rêu khi trúng/rơi)
    if (e.defId === "null_slime") {
      if ((step & 1) === 0) {
        this._startEnemyAnim(e, "leap_slam", 0.68, ang);
        e.aiTimer = 2.05;
        e.dashTime = 0.52;
        e.dashVx = Math.cos(ang) * 148;
        e.dashVy = Math.sin(ang) * 148;
      } else {
        this._startEnemyAnim(e, "spit_moss", 0.48, ang);
        e.aiTimer = 2.0;
        const sx = e.x + Math.cos(ang) * 8;
        const sy = e.y - 8 + Math.sin(ang) * 6;
        vfx.spawnPooled("muzzle-poison", { x: sx, y: sy, angle: ang, scale: 0.72 });
        ctx.projectiles.push({
          uid: nextEntityUid(),
          owner: "enemy",
          x: sx,
          y: sy,
          vx: Math.cos(ang) * 145,
          vy: Math.sin(ang) * 145,
          angle: ang,
          radius: 5,
          damage: e.atk,
          crit: false,
          pierce: 0,
          life: 0,
          maxLife: 0.85,
          preset: "proj-poison",
          hitSet: this._acquireNumSet(),
          spawnHazardOnHit: "moss_pool",
          hazardDamage: Math.max(3, Math.round(e.atk * 0.45)),
        });
      }
      return;
    }

    // 2. BỌ DIỆP LỤC (ash_hopper): Cuộn Tròn Húc (bụi + haste) / Bung Gai Vỏ
    if (e.defId === "ash_hopper") {
      if ((step & 1) === 0) {
        this._startEnemyAnim(e, "roll_charge", 0.62, ang);
        e.aiTimer = 2.2;
        e.dashTime = 0.42;
        e.dashVx = Math.cos(ang) * 190;
        e.dashVy = Math.sin(ang) * 190;
        vfx.spawnPooled("dirt-puff", {
          x: e.x - Math.cos(ang) * 8,
          y: e.y - 2,
          scale: 0.48,
        });
        vfx.spawnLive("status/haste", {
          x: e.x,
          y: e.y - 6,
          follow: e,
          offsetY: -6,
          options: { palette: PAL.poison },
          priority: 2,
          maxLife: 0.45,
        });
      } else {
        this._startEnemyAnim(e, "shell_burst", 0.48, ang);
        e.aiTimer = 2.1;
        vfx.spawnPooled("parry-poison", { x: e.x, y: e.y, scale: 0.72 });
        vfx.spawnPooled("acid-splash", { x: e.x, y: e.y - 6, scale: 0.88 });
        for (let k = 0; k < 8; k++) {
          const sa = (k / 8) * Math.PI * 2;
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "enemy",
            x: e.x + Math.cos(sa) * 6,
            y: e.y - 8 + Math.sin(sa) * 6,
            vx: Math.cos(sa) * 130,
            vy: Math.sin(sa) * 130,
            angle: sa,
            radius: 4,
            damage: Math.round(e.atk * 0.85),
            crit: false,
            pierce: 0,
            life: 0,
            maxLife: 0.9,
            preset: "proj-poison",
            hitSet: this._acquireNumSet(),
          });
        }
      }
      return;
    }

    // 3. XẠ THỦ GAI (thorn_archer): Bắn Phi Tiêu Gai / Rải Bẫy Dây Leo
    if (e.defId === "thorn_archer") {
      if (step % 3 === 2) {
        this._startEnemyAnim(e, "vine_trap", 0.52, ang);
        e.aiTimer = 2.1;
        vfx.spawnPooled("hit-poison", { x: e.x + Math.cos(ang) * 8, y: e.y - 10, scale: 0.7 });
        vfx.spawnLive("pixtel/boss-telegraph", {
          x: player.x,
          y: player.y,
          options: { radius: 22, shape: "circle", palette: PAL.poison },
          priority: 3,
          maxLife: 0.72,
        });
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "enemy",
          kind: "boss_thorns",
          x: player.x,
          y: player.y,
          radius: 24,
          delay: 0.68,
          age: 0,
          maxLife: 0.95,
          tickTimer: 0,
          damage: Math.round(e.atk * 1.1),
          triggered: false,
        });
      } else {
        this._startEnemyAnim(e, "thorn_shot", 0.4, ang);
        e.aiTimer = 1.6;
        const sx = e.x + Math.cos(ang) * 10;
        const sy = e.y - 10 + Math.sin(ang) * 7;
        vfx.spawnPooled("muzzle-poison", { x: sx, y: sy, angle: ang, scale: 0.68 });
        ctx.projectiles.push({
          uid: nextEntityUid(),
          owner: "enemy",
          x: sx,
          y: sy,
          vx: Math.cos(ang) * 175,
          vy: Math.sin(ang) * 175,
          angle: ang,
          radius: 4,
          damage: e.atk,
          crit: false,
          pierce: 0,
          life: 0,
          maxLife: 1.5,
          preset: "proj-poison",
          hitSet: this._acquireNumSet(),
        });
      }
      return;
    }

    // 4. GOLEM RỄ CÂY — BOSS PHỤ (root_golem): Đập Đất Lục Bảo / Quét Rễ / Giáp Lục Giác Cổ Thụ
    if (e.defId === "root_golem") {
      const m = step % 3;
      if (m === 0) {
        this._startEnemyAnim(e, "root_whip", 0.5, ang);
        e.aiTimer = 1.9;
        const dir = this._toDirectionalVfx(ang, 0.65);
        const offX = Math.cos(ang) * 6;
        const offY = -16 + Math.sin(ang) * 4;
        vfx.spawnLive("melee/sword-slash", {
          x: e.x + offX,
          y: e.y + offY,
          follow: e,
          offsetX: offX,
          offsetY: offY,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.35,
          maxLife: 0.42,
          options: { palette: PAL.poison, radius: 46 },
          priority: 3,
        });
        this._enemyConeHitPlayer(ctx, e, ang, 46, 1.35, 1.15);
      } else if (m === 1) {
        this._startEnemyAnim(e, "quake_slam", 0.7, ang);
        e.aiTimer = 2.2;
        vfx.spawnLive("pixtel/boss-telegraph", {
          x: e.x,
          y: e.y,
          options: { radius: 42, shape: "circle", palette: PAL.poison },
          priority: 4,
          maxLife: 0.72,
        });
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "enemy",
          kind: "boss_slam",
          x: e.x,
          y: e.y,
          radius: 44,
          delay: 0.68,
          age: 0,
          maxLife: 0.95,
          tickTimer: 0,
          damage: Math.round(e.atk * 1.25),
          vfxPreset: "ground-slam-nature",
          triggered: false,
        });
      } else {
        this._startEnemyAnim(e, "bark_shield", 0.55, ang);
        e.aiTimer = 2.1;
        e.guardTime = 2.6;
        vfx.spawnLive("impacts/shield-block", {
          x: e.x,
          y: e.y,
          follow: e,
          offsetX: 0,
          offsetY: 0,
          flip: Math.cos(ang) < 0,
          angle: 0,
          options: { palette: PAL.poison },
          priority: 3,
          maxLife: 0.45,
        });
        vfx.spawnLive("pixtel/hex-shield", {
          x: e.x,
          y: e.y - 18,
          follow: e,
          offsetX: 0,
          offsetY: -18,
          options: { palette: PAL.heal, radius: 23 },
          priority: 4,
          maxLife: 2.5,
        });
      }
      return;
    }

    // 6. DƠI PHA LÊ (bleach_hound): Lao Cắt Chéo / Sóng Âm Pha Lê (Sonic Rings!)
    if (e.defId === "bleach_hound") {
      if ((step & 1) === 0) {
        this._startEnemyAnim(e, "dive_slash", 0.52, ang);
        e.aiTimer = 2.0;
        e.dashTime = 0.3;
        e.dashVx = Math.cos(ang) * 210;
        e.dashVy = Math.sin(ang) * 210;
        const dir = this._toDirectionalVfx(ang, 0.85);
        const offX = Math.cos(ang) * 8;
        const offY = -13 + Math.sin(ang) * 5;
        vfx.spawnLive("melee/thrust", {
          x: e.x + offX,
          y: e.y + offY,
          follow: e,
          offsetX: offX,
          offsetY: offY,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.45,
          maxLife: 0.4,
          options: { palette: PAL.ice },
          priority: 3,
        });
      } else {
        this._startEnemyAnim(e, "sonic_wave", 0.5, ang);
        e.aiTimer = 1.9;
        const offX = Math.cos(ang) * 8;
        const offY = -12 + Math.sin(ang) * 5;
        vfx.spawnLive("pixtel/sonic-wave", {
          x: e.x + offX,
          y: e.y + offY,
          follow: e,
          offsetX: offX,
          offsetY: offY,
          angle: ang,
          flip: false,
          options: { palette: PAL.ice, range: 102 },
          priority: 3,
          maxLife: 0.62,
        });
        for (let oi = 0; oi < HOUND_SONIC_OFFSETS.length; oi++) {
          const sa = ang + HOUND_SONIC_OFFSETS[oi];
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "enemy",
            x: e.x + Math.cos(sa) * 8,
            y: e.y - 11 + Math.sin(sa) * 6,
            vx: Math.cos(sa) * 160,
            vy: Math.sin(sa) * 160,
            angle: sa,
            radius: 4,
            damage: Math.round(e.atk * 0.8),
            crit: false,
            pierce: 0,
            life: 0,
            maxLife: 1.1,
            preset: "proj-icelance",
            hitSet: this._acquireNumSet(),
          });
        }
      }
      return;
    }

    // 7. CUA THẠCH ANH (quartz_stalker): Kẹp Càng Pha Lê (Parry 4-Point Cross-Star) / Khiên Lục Giác Thạch Anh
    if (e.defId === "quartz_stalker") {
      if (step % 3 === 2) {
        this._startEnemyAnim(e, "quartz_shield", 0.52, ang);
        e.aiTimer = 2.0;
        e.guardTime = 2.4;
        vfx.spawnLive("impacts/shield-block", {
          x: e.x,
          y: e.y,
          follow: e,
          offsetX: 0,
          offsetY: 0,
          flip: Math.cos(ang) < 0,
          angle: 0,
          options: { palette: PAL.ice },
          priority: 3,
          maxLife: 0.45,
        });
        vfx.spawnLive("pixtel/hex-shield", {
          x: e.x,
          y: e.y - 12,
          follow: e,
          offsetX: 0,
          offsetY: -12,
          options: { palette: PAL.ice, radius: 18 },
          priority: 4,
          maxLife: 2.3,
        });
      } else {
        this._startEnemyAnim(e, "claw_clamp", 0.46, ang);
        e.aiTimer = 1.75;
        const dir = this._toDirectionalVfx(ang, 0.65);
        const offX = Math.cos(ang) * 7;
        const offY = -12 + Math.sin(ang) * 4;
        vfx.spawnLive("melee/double-slash", {
          x: e.x + offX,
          y: e.y + offY,
          follow: e,
          offsetX: offX,
          offsetY: offY,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.5,
          maxLife: 0.38,
          options: { palette: PAL.ice },
          priority: 3,
        });
        vfx.spawnPooled("parry-cyan", {
          x: e.x + Math.cos(ang) * 14,
          y: e.y - 2 + Math.sin(ang) * 6,
          scale: 0.85,
        });
        this._enemyConeHitPlayer(ctx, e, ang, 38, 1.25, 1.1);
      }
      return;
    }

    // 8. LĂNG KÍNH TRÔI (static_imp): Tia Laser Mảnh / Tách Ảnh Khúc Xạ
    if (e.defId === "static_imp") {
      if ((step & 1) === 0) {
        this._startEnemyAnim(e, "thin_laser", 0.58, ang);
        e.aiTimer = 1.85;
        const offX = Math.cos(ang) * 8;
        const offY = -13 + Math.sin(ang) * 5;
        vfx.spawnPooled("parry-cyan", { x: e.x + offX, y: e.y + offY + 6, scale: 0.52 });
        vfx.spawnLive("pixtel/prism-beam", {
          x: e.x + offX,
          y: e.y + offY,
          follow: e,
          offsetX: offX,
          offsetY: offY,
          angle: ang,
          startTime: 0.03,
          maxLife: 0.55,
          options: { length: 120, palette: PAL.ice },
          priority: 3,
        });
        this._enemyLineHitPlayer(ctx, e, ang, 122, 10, 1.05);
      } else {
        this._startEnemyAnim(e, "refract_split", 0.48, ang);
        e.aiTimer = 1.75;
        vfx.spawnPooled("parry-cyan", {
          x: e.x + Math.cos(ang) * 8,
          y: e.y - 6 + Math.sin(ang) * 4,
          scale: 0.65,
        });
        for (let k = -1; k <= 1; k++) {
          const sa = ang + k * 0.24;
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "enemy",
            x: e.x + Math.cos(sa) * 7,
            y: e.y - 12 + Math.sin(sa) * 5,
            vx: Math.cos(sa) * 155,
            vy: Math.sin(sa) * 155,
            angle: sa,
            radius: 4,
            damage: Math.round(e.atk * 0.85),
            crit: false,
            pierce: 0,
            life: 0,
            maxLife: 1.5,
            preset: IMP_PRESETS[k + 1],
            hitSet: this._acquireNumSet(),
          });
        }
      }
      return;
    }

    // 9. KỴ SĨ THẠCH ANH — BOSS PHỤ (quartz_knight): Quét Kích / Lướt Đâm / Mưa Mảnh
    if (e.defId === "quartz_knight") {
      const m = step % 3;
      if (m === 0) {
        this._startEnemyAnim(e, "halberd_sweep", 0.52, ang);
        e.aiTimer = 1.85;
        const dir = this._toDirectionalVfx(ang, 0.65);
        const offX = Math.cos(ang) * 7;
        const offY = -17 + Math.sin(ang) * 5;
        vfx.spawnLive("melee/sword-slash", {
          x: e.x + offX,
          y: e.y + offY,
          follow: e,
          offsetX: offX,
          offsetY: offY,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.35,
          maxLife: 0.42,
          options: { palette: PAL.ice, radius: 48 },
          priority: 3,
        });
        this._enemyConeHitPlayer(ctx, e, ang, 48, 1.4, 1.15);
      } else if (m === 1) {
        this._startEnemyAnim(e, "crystal_lunge", 0.55, ang);
        e.aiTimer = 2.0;
        e.dashTime = 0.32;
        e.dashVx = Math.cos(ang) * 220;
        e.dashVy = Math.sin(ang) * 220;
        const dir = this._toDirectionalVfx(ang, 0.85);
        const offX = Math.cos(ang) * 9;
        const offY = -17 + Math.sin(ang) * 6;
        vfx.spawnLive("melee/thrust", {
          x: e.x + offX,
          y: e.y + offY,
          follow: e,
          offsetX: offX,
          offsetY: offY,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.35,
          maxLife: 0.45,
          options: { palette: PAL.ice },
          priority: 4,
        });
      } else {
        this._startEnemyAnim(e, "shard_rain", 0.65, ang);
        e.aiTimer = 2.1;
        vfx.spawnPooled("ice-nova", { x: e.x, y: e.y - 4, scale: 0.68 });
        for (let k = 0; k < 3; k++) {
          const tx = player.x + (k === 0 ? 0 : k === 1 ? -26 : 26);
          const ty = player.y + (k === 0 ? 0 : 12);
          vfx.spawnLive("pixtel/boss-telegraph", {
            x: tx,
            y: ty,
            options: { radius: 24, shape: "circle", palette: PAL.ice },
            priority: 4,
            maxLife: 0.78,
          });
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "enemy",
            kind: "skyfall_crystal",
            x: tx,
            y: ty,
            radius: 26,
            delay: 0.74,
            age: 0,
            maxLife: 1.0,
            tickTimer: 0,
            damage: Math.round(e.atk * 1.15),
            triggered: false,
          });
        }
      }
      return;
    }

    // 11. THẰN LẰN DUNG NHAM (amber_beetle): Phun Vệt Dung Nham / Quật Đuôi Gai Lửa
    if (e.defId === "amber_beetle") {
      if ((step & 1) === 0) {
        this._startEnemyAnim(e, "ember_cast", 0.56, ang);
        e.aiTimer = 2.05;
        const sx = e.x + Math.cos(ang) * 10;
        const sy = e.y - 7 + Math.sin(ang) * 5;
        vfx.spawnPooled("muzzle-fire", { x: sx, y: sy, angle: ang, scale: 0.85 });
        for (let oi = 0; oi < BEETLE_FIRE_OFFSETS.length; oi++) {
          const sa = ang + BEETLE_FIRE_OFFSETS[oi];
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "enemy",
            x: sx,
            y: sy,
            vx: Math.cos(sa) * 142,
            vy: Math.sin(sa) * 142,
            angle: sa,
            radius: 4,
            damage: Math.round(e.atk * 0.82),
            crit: false,
            pierce: 0,
            life: 0,
            maxLife: 1.1,
            preset: "proj-fireball",
            hitSet: this._acquireNumSet(),
          });
        }
        // Bubbling lava streak hazard ahead of the salamander
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "enemy",
          kind: "flame_trail",
          x: e.x + Math.cos(ang) * 30,
          y: e.y + Math.sin(ang) * 30,
          radius: 22,
          delay: 0,
          age: 0,
          maxLife: 3.0,
          tickTimer: 0.35,
          damage: Math.max(5, Math.round(e.atk * 0.48)),
          triggered: true,
        });
      } else {
        // Quật Đuôi Gai Lửa: fiery sweeping tail arc!
        this._startEnemyAnim(e, "claw_clamp", 0.54, ang);
        e.aiTimer = 1.95;
        const dir = this._toDirectionalVfx(ang, 0.65);
        vfx.spawnLive("melee/spin-slash", {
          x: e.x,
          y: e.y - 6,
          follow: e,
          offsetX: 0,
          offsetY: -6,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.35,
          maxLife: 0.44,
          options: { palette: PAL.fire, radius: 40 },
          priority: 3,
        });
        vfx.spawnPooled("explode-fire", {
          x: e.x + Math.cos(ang) * 16,
          y: e.y - 4 + Math.sin(ang) * 10,
          scale: 0.65,
        });
        this._enemyConeHitPlayer(ctx, e, ang, 42, 1.7, 1.18);
      }
      return;
    }

    // 12. HỎA HỒN NHỰA CÂY (cinder_imp): Lao Nổ Nhựa Lửa / Vụ Nổ Tự Hủy
    if (e.defId === "cinder_imp") {
      if ((step & 1) === 0) {
        // Lao Nổ Nhựa Lửa: blazing comet dash + fire burst!
        this._startEnemyAnim(e, "amber_roll", 0.54, ang);
        e.aiTimer = 1.9;
        e.dashTime = 0.32;
        e.dashVx = Math.cos(ang) * 208;
        e.dashVy = Math.sin(ang) * 208;
        vfx.spawnPooled("explode-fire", { x: e.x, y: e.y - 8, scale: 0.62 });
        vfx.spawnLive("status/haste", {
          x: e.x,
          y: e.y - 8,
          follow: e,
          offsetY: -8,
          options: { palette: PAL.fire },
          priority: 2,
          maxLife: 0.4,
        });
        const sx = e.x + Math.cos(ang) * 9;
        const sy = e.y - 9 + Math.sin(ang) * 5;
        ctx.projectiles.push({
          uid: nextEntityUid(),
          owner: "enemy",
          x: sx,
          y: sy,
          vx: Math.cos(ang) * 168,
          vy: Math.sin(ang) * 168,
          angle: ang,
          radius: 4,
          damage: e.atk,
          crit: false,
          pierce: 0,
          life: 0,
          maxLife: 1.45,
          preset: "proj-fireball",
          hitSet: this._acquireNumSet(),
        });
      } else {
        // Vụ Nổ Tự Hủy: superheated resin detonation + radial sparks!
        this._startEnemyAnim(e, "ember_volley", 0.68, ang);
        e.aiTimer = 2.2;
        vfx.spawnLive("pixtel/boss-telegraph", {
          x: e.x,
          y: e.y,
          options: { radius: 36, shape: "circle", palette: PAL.fire },
          priority: 3,
          maxLife: 0.66,
        });
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "enemy",
          kind: "boss_slam",
          x: e.x,
          y: e.y,
          radius: 38,
          delay: 0.62,
          age: 0,
          maxLife: 0.9,
          tickTimer: 0,
          damage: Math.round(e.atk * 1.25),
          vfxPreset: "ground-slam-fire",
          triggered: false,
        });
        for (let k = 0; k < 6; k++) {
          const sa = ang + (k / 6) * Math.PI * 2;
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "enemy",
            x: e.x + Math.cos(sa) * 6,
            y: e.y - 9 + Math.sin(sa) * 5,
            vx: Math.cos(sa) * 130,
            vy: Math.sin(sa) * 130,
            angle: sa,
            radius: 4,
            damage: Math.round(e.atk * 0.78),
            crit: false,
            pierce: 0,
            life: 0,
            maxLife: 0.95,
            preset: "proj-amber",
            hitSet: this._acquireNumSet(),
          });
        }
      }
      return;
    }

    // 13. CHIẾN BINH HỔ PHÁCH — BOSS PHỤ (amber_warrior): Đập Búa Chấn Động / Sóng Nham Thạch / Cuồng Nộ Hổ Phách
    if (e.defId === "amber_warrior") {
      const m = step % 3;
      if (m === 0) {
        // Đập Búa Chấn Động: molten hammer ring slam!
        this._startEnemyAnim(e, "molten_slam", 0.74, ang);
        e.aiTimer = 2.15;
        vfx.spawnLive("pixtel/boss-telegraph", {
          x: e.x,
          y: e.y,
          options: { radius: 46, shape: "circle", palette: PAL.fire },
          priority: 4,
          maxLife: 0.74,
        });
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "enemy",
          kind: "boss_slam",
          x: e.x,
          y: e.y,
          radius: 48,
          delay: 0.7,
          age: 0,
          maxLife: 0.95,
          tickTimer: 0,
          damage: Math.round(e.atk * 1.32),
          vfxPreset: "ground-slam-fire",
          triggered: false,
        });
      } else if (m === 1) {
        // Sóng Nham Thạch: directional erupting magma spikes!
        this._startEnemyAnim(e, "ember_cast", 0.62, ang);
        e.aiTimer = 2.1;
        const dir = this._toDirectionalVfx(ang, 0.7);
        vfx.spawnLive("melee/heavy-cleave", {
          x: e.x + Math.cos(ang) * 10,
          y: e.y - 14 + Math.sin(ang) * 6,
          follow: e,
          offsetX: Math.cos(ang) * 10,
          offsetY: -14 + Math.sin(ang) * 6,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.35,
          maxLife: 0.45,
          options: { palette: PAL.fire },
          priority: 4,
        });
        for (let k = 0; k < 3; k++) {
          const tx = e.x + Math.cos(ang) * (32 + k * 32);
          const ty = e.y + Math.sin(ang) * (32 + k * 32);
          vfx.spawnLive("pixtel/boss-telegraph", {
            x: tx,
            y: ty,
            options: { radius: 22, shape: "circle", palette: PAL.fire },
            priority: 4,
            maxLife: 0.56 + k * 0.14,
          });
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "enemy",
            kind: "boss_slam",
            x: tx,
            y: ty,
            radius: 24,
            delay: 0.52 + k * 0.14,
            age: 0,
            maxLife: 0.8 + k * 0.14,
            tickTimer: 0,
            damage: Math.round(e.atk * 1.15),
            vfxPreset: "ground-slam-fire",
            triggered: false,
          });
        }
      } else {
        // Cuồng Nộ Hổ Phách: flame aura rage buff + radial amber shards!
        this._startEnemyAnim(e, "ember_volley", 0.64, ang, true);
        e.aiTimer = 2.1;
        e.enrageBuffTime = 5.5;
        e.guardTime = 1.6;
        vfx.spawnPooled("explode-fire", { x: e.x, y: e.y - 12, scale: 0.95 });
        vfx.spawnLive("pixtel/overdrive-aura", {
          x: e.x,
          y: e.y - 14,
          follow: e,
          offsetX: 0,
          offsetY: -14,
          options: { palette: PAL.fire },
          priority: 4,
          maxLife: 1.6,
        });
        for (let k = 0; k < 6; k++) {
          const sa = ang + (k / 6) * Math.PI * 2;
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "enemy",
            x: e.x + Math.cos(sa) * 8,
            y: e.y - 14 + Math.sin(sa) * 6,
            vx: Math.cos(sa) * 145,
            vy: Math.sin(sa) * 145,
            angle: sa,
            radius: 4,
            damage: Math.round(e.atk * 0.88),
            crit: false,
            pierce: 0,
            life: 0,
            maxLife: 1.3,
            preset: "proj-amber",
            hitSet: this._acquireNumSet(),
          });
        }
      }
      return;
    }

    // 14. KHỐI LỖI CỔ ĐẠI (prism_golem): Bắn Đạn Dấu Cộng (8 hướng) / Xung Điện Lỗi
    if (e.defId === "prism_golem") {
      if ((step & 1) === 0) {
        // Bắn Đạn Dấu Cộng: 8-way glowing violet cross bolts!
        this._startEnemyAnim(e, "void_barrage", 0.54, ang);
        e.aiTimer = 1.95;
        vfx.spawnPooled("explode-void", { x: e.x, y: e.y - 10, scale: 0.82 });
        for (let k = 0; k < 8; k++) {
          const sa = (k / 8) * Math.PI * 2;
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "enemy",
            x: e.x + Math.cos(sa) * 8,
            y: e.y - 10 + Math.sin(sa) * 6,
            vx: Math.cos(sa) * 142,
            vy: Math.sin(sa) * 142,
            angle: sa,
            radius: 4,
            damage: Math.round(e.atk * 0.88),
            crit: false,
            pierce: 0,
            life: 0,
            maxLife: 1.4,
            preset: (k & 1) === 0 ? "proj-void" : "proj-laser",
            hitSet: this._acquireNumSet(),
          });
        }
      } else {
        // Xung Điện Lỗi: glitch lightning shockwave ring!
        this._startEnemyAnim(e, "void_slam", 0.7, ang);
        e.aiTimer = 2.15;
        vfx.spawnLive("pixtel/boss-telegraph", {
          x: e.x,
          y: e.y,
          options: { radius: 42, shape: "circle", palette: PAL.neon },
          priority: 3,
          maxLife: 0.7,
        });
        for (let k = 0; k < 4; k++) {
          const za = (k / 4) * Math.PI * 2 + 0.4;
          vfx.spawnPooled("zap-hit", {
            x: e.x + Math.cos(za) * 24,
            y: e.y - 8 + Math.sin(za) * 18,
            scale: 0.72,
          });
        }
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "enemy",
          kind: "boss_slam",
          x: e.x,
          y: e.y,
          radius: 44,
          delay: 0.65,
          age: 0,
          maxLife: 0.92,
          tickTimer: 0,
          damage: Math.round(e.atk * 1.28),
          vfxPreset: "ground-slam-void",
          triggered: false,
        });
      }
      return;
    }

    // 15. BÓNG NHIỄU (void_wraith): Dịch Chuyển Glitch / Cào Nhiễu Trắng
    if (e.defId === "void_wraith") {
      if ((step & 1) === 0) {
        // Dịch Chuyển Glitch: static blink dash!
        const dashAng = ang + (Math.random() < 0.5 ? 0.95 : -0.95);
        this._startEnemyAnim(e, "void_blink", 0.44, dashAng);
        e.aiTimer = 1.5;
        e.dashTime = 0.25;
        e.dashVx = Math.cos(dashAng) * 218;
        e.dashVy = Math.sin(dashAng) * 218;
        vfx.spawnLive("scifi/glitch", { x: e.x, y: e.y - 10, follow: e, offsetY: -10, priority: 3, maxLife: 0.42 });
        vfx.spawnLive("pixtel/frame-skip", { x: e.x, y: e.y - 10, priority: 2, maxLife: 0.35 });
      } else {
        // Cào Nhiễu Trắng: white-violet glitch claw rake + static blades!
        this._startEnemyAnim(e, "dive_slash", 0.48, ang);
        e.aiTimer = 1.65;
        e.dashTime = 0.2;
        e.dashVx = Math.cos(ang) * 175;
        e.dashVy = Math.sin(ang) * 175;
        const dir = this._toDirectionalVfx(ang, 0.7);
        const offX = Math.cos(ang) * 8;
        const offY = -12 + Math.sin(ang) * 5;
        vfx.spawnLive("melee/double-slash", {
          x: e.x + offX,
          y: e.y + offY,
          follow: e,
          offsetX: offX,
          offsetY: offY,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.45,
          maxLife: 0.38,
          options: { palette: PAL.neon },
          priority: 3,
        });
        vfx.spawnPooled("muzzle-void", { x: e.x + offX, y: e.y + offY, angle: ang, scale: 0.75 });
        this._enemyConeHitPlayer(ctx, e, ang, 40, 1.25, 1.05);
        for (let oi = 0; oi < WRAITH_BLADE_OFFSETS.length; oi++) {
          const sa = ang + WRAITH_BLADE_OFFSETS[oi];
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "enemy",
            x: e.x + Math.cos(sa) * 7,
            y: e.y - 10 + Math.sin(sa) * 5,
            vx: Math.cos(sa) * 162,
            vy: Math.sin(sa) * 162,
            angle: sa,
            radius: 4,
            damage: Math.round(e.atk * 0.84),
            crit: false,
            pierce: 0,
            life: 0,
            maxLife: 1.35,
            preset: "proj-void",
            hitSet: this._acquireNumSet(),
          });
        }
      }
      return;
    }

    // 16. HIỆP SĨ VÔ SẮC (null_knight): Liên Trảm Vô Sắc / Lướt Chém Nhiễu
    if (e.defId === "null_knight") {
      if ((step & 1) === 0) {
        // Liên Trảm Vô Sắc: twin silver-void greatsword cross slashes!
        this._startEnemyAnim(e, "halberd_sweep", 0.52, ang);
        e.aiTimer = 1.75;
        const dir = this._toDirectionalVfx(ang, 0.65);
        const offX = Math.cos(ang) * 8;
        const offY = -16 + Math.sin(ang) * 5;
        vfx.spawnLive("melee/double-slash", {
          x: e.x + offX,
          y: e.y + offY,
          follow: e,
          offsetX: offX,
          offsetY: offY,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.35,
          maxLife: 0.42,
          options: { palette: PAL.ice, radius: 46 },
          priority: 3,
        });
        vfx.spawnPooled("parry-cyan", {
          x: e.x + Math.cos(ang) * 16,
          y: e.y - 12 + Math.sin(ang) * 8,
          scale: 0.78,
        });
        this._enemyConeHitPlayer(ctx, e, ang, 46, 1.38, 1.18);
      } else {
        // Lướt Chém Nhiễu: glitch-phantom greatsword dash!
        this._startEnemyAnim(e, "crystal_lunge", 0.56, ang);
        e.aiTimer = 1.95;
        e.dashTime = 0.3;
        e.dashVx = Math.cos(ang) * 235;
        e.dashVy = Math.sin(ang) * 235;
        const dir = this._toDirectionalVfx(ang, 0.85);
        const offX = Math.cos(ang) * 10;
        const offY = -16 + Math.sin(ang) * 6;
        vfx.spawnLive("scifi/glitch", { x: e.x, y: e.y - 14, follow: e, offsetY: -14, priority: 3, maxLife: 0.42 });
        vfx.spawnLive("pixtel/frame-skip", { x: e.x, y: e.y - 14, priority: 3, maxLife: 0.38 });
        vfx.spawnLive("melee/thrust", {
          x: e.x + offX,
          y: e.y + offY,
          follow: e,
          offsetX: offX,
          offsetY: offY,
          angle: dir.angle,
          flip: dir.flip,
          durationScale: 1.35,
          maxLife: 0.44,
          options: { palette: PAL.neon },
          priority: 4,
        });
        this._enemyLineHitPlayer(ctx, e, ang, 76, 14, 1.1);
      }
      return;
    }

    // 17. KẺ GÁC CỔNG HƯ VÔ — BOSS PHỤ (void_gatekeeper): Vòng Cổ Ngữ Đa Hướng / Khiên Nhiễu Trắng / Tia Hư Vô
    if (e.defId === "void_gatekeeper") {
      const m = step % 3;
      if (m === 0) {
        // Vòng Cổ Ngữ Đa Hướng: 8-direction violet rune circle volley!
        this._startEnemyAnim(e, "void_barrage", 0.62, ang, true);
        e.aiTimer = 2.0;
        vfx.spawnPooled("portal-void", { x: e.x, y: e.y - 18, scale: 0.95 });
        vfx.spawnPooled("explode-void", { x: e.x, y: e.y - 18, scale: 0.78 });
        for (let k = 0; k < 8; k++) {
          const sa = ang + (k / 8) * Math.PI * 2;
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "enemy",
            x: e.x + Math.cos(sa) * 12,
            y: e.y - 18 + Math.sin(sa) * 8,
            vx: Math.cos(sa) * 150,
            vy: Math.sin(sa) * 150,
            angle: sa,
            radius: 5,
            damage: Math.round(e.atk * 0.9),
            crit: false,
            pierce: 0,
            life: 0,
            maxLife: 1.55,
            preset: "proj-void",
            hitSet: this._acquireNumSet(),
          });
        }
      } else if (m === 1) {
        // Khiên Nhiễu Trắng: white-violet glitch hexagonal shield barrier!
        this._startEnemyAnim(e, "quartz_shield", 0.58, ang, true);
        e.aiTimer = 2.05;
        e.guardTime = 2.8;
        if (e.maxBleachShield > 0 && e.bleachShield < e.maxBleachShield * 0.4) {
          e.bleachShield = Math.min(e.maxBleachShield, e.bleachShield + Math.round(e.maxBleachShield * 0.25));
        }
        const enemies = ctx.spawner.enemies;
        for (let ai2 = 0; ai2 < enemies.length; ai2++) {
          const ally = enemies[ai2];
          if (ally === e || ally.hp <= 0) continue;
          const adx = ally.x - e.x;
          const ady = ally.y - e.y;
          if (Math.abs(adx) > 76 || Math.abs(ady) > 76 || adx * adx + ady * ady > 5776) continue;
          ally.guardTime = Math.max(ally.guardTime, 2.1);
          ally.enrageBuffTime = Math.max(ally.enrageBuffTime, 3.0);
          vfx.spawnLive("impacts/shield-block", {
            x: ally.x,
            y: ally.y - 4,
            follow: ally,
            offsetY: -4,
            options: { palette: PAL.neon },
            priority: 3,
            maxLife: 0.46,
          });
          vfx.spawnDamageText(ally.x, ally.y - 18, "RUNE GUARD", { color: "#d9a6ff" });
        }
        vfx.spawnLive("impacts/shield-block", {
          x: e.x,
          y: e.y - 4,
          follow: e,
          offsetX: 0,
          offsetY: -4,
          flip: Math.cos(ang) < 0,
          angle: 0,
          options: { palette: PAL.neon },
          priority: 4,
          maxLife: 0.48,
        });
        vfx.spawnLive("pixtel/hex-shield", {
          x: e.x,
          y: e.y - 19,
          follow: e,
          offsetX: 0,
          offsetY: -19,
          options: { palette: PAL.neon, radius: 24 },
          priority: 4,
          maxLife: 2.7,
        });
        vfx.spawnLive("scifi/glitch", { x: e.x, y: e.y - 18, follow: e, offsetY: -18, priority: 3, maxLife: 0.45 });
      } else {
        // Tia Hư Vô: devastating violet void beam!
        this._startEnemyAnim(e, "thin_laser", 0.72, ang);
        e.aiTimer = 2.15;
        const offX = Math.cos(ang) * 12;
        const offY = -19 + Math.sin(ang) * 6;
        vfx.spawnPooled("muzzle-void", { x: e.x + offX, y: e.y + offY, angle: ang, scale: 0.9 });
        vfx.spawnLive("pixtel/prism-beam", {
          x: e.x + offX,
          y: e.y + offY,
          follow: e,
          offsetX: offX,
          offsetY: offY,
          angle: ang,
          startTime: 0.03,
          maxLife: 0.68,
          options: { length: 148, palette: PAL.neon },
          priority: 5,
        });
        for (let fi = 0; fi < BEAM_FRACS_GATEKEEPER.length; fi++) {
          const frac = BEAM_FRACS_GATEKEEPER[fi];
          vfx.spawnPooled("zap-hit", {
            x: e.x + offX + Math.cos(ang) * 140 * frac,
            y: e.y + offY + Math.sin(ang) * 140 * frac,
            scale: 0.68,
          });
        }
        this._enemyLineHitPlayer(ctx, e, ang, 150, 13, 1.24);
      }
      return;
    }

    // Generic fallback
    if (ai === "ranged") {
      this._startEnemyAnim(e, "ember_cast", 0.4, ang);
      e.aiTimer = 1.65;
      const preset = e.biome === "amber" ? "proj-fireball" : "proj-void";
      ctx.projectiles.push({
        uid: nextEntityUid(),
        owner: "enemy",
        x: e.x,
        y: e.y - 4,
        vx: Math.cos(ang) * 145,
        vy: Math.sin(ang) * 145,
        angle: ang,
        radius: 4,
        damage: e.atk,
        crit: false,
        pierce: 0,
        life: 0,
        maxLife: 1.8,
        preset,
        hitSet: this._acquireNumSet(),
      });
    } else if (distToPlayer <= 42) {
      e.aiTimer = 1.8;
    }
  }

  private _updateBossAi(
    ctx: CombatContext,
    b: EnemyEntity,
    ai: "boss_warden" | "boss_root" | "boss_amber" | "boss_eraser",
    toPlayerAng: number,
    moveSpd: number,
    distToPlayer: number,
    dt: number
  ) {
    const { player, vfx, world, spawner, colorSys } = ctx;

    // Meadow Waypoint Synergy: if wp_meadow_west is unlocked, player gets soothing Wind Stamina regen!
    if (ai === "boss_warden" && colorSys.unlockedWaypoints.has("wp_meadow_west")) {
      player.stamina = Math.min(player.maxStamina, player.stamina + 9 * dt);
    }

    // === Standardized 3-Phase Raid Boss Transitions (100% -> 65% -> 30% HP) ===
    const targetPhase = computeBossPhaseForHp(b.hp, b.maxHp);
    if (b.phase < 2 && targetPhase >= 2) {
      b.phase = 2;
      b.bleachShield = Math.max(1, b.maxBleachShield);
      b.enrageBuffTime = 9.0;
      b.staggerChannelTimer = 3.5;
      b.staggerChannelMax = 3.5;
      spawner.spawnBossAdds(b, vfx);
      if (ai === "boss_eraser") {
        b.totemChannelTimer = 12.0;
        spawner.spawnEraserTotems(b.homeX, b.homeY, vfx, 2);
      }
      sfx.playBossPhaseRoar(b.defId, 2);
      ctx.notify(
        ai === "boss_eraser"
          ? "THE ERASER vào PHASE 2! Phá Giáp Vàng trong 3.5s hoặc thắp >=2/4 Trụ Cơ Bản để làm Boss CHOÁNG!"
          : `${ENEMIES[b.defId]?.name ?? "BOSS"} vào PHASE 2 (65% HP)! Dồn chiêu phá Giáp Vàng trong 3.5s để ngắt chiêu & gọi Choáng!`,
        "warn"
      );
    }
    if (b.phase < 3 && targetPhase >= 3) {
      b.phase = 3;
      b.bleachShield = Math.max(1, Math.round(b.maxBleachShield * 1.15));
      b.enrageBuffTime = 10.0;
      b.staggerChannelTimer = 3.8;
      b.staggerChannelMax = 3.8;
      b.phase3BleachTimer = 4.2;
      ctx.hazards.push({
        uid: nextEntityUid(),
        owner: "enemy",
        kind: "bleach_zone",
        x: b.x + Math.cos(toPlayerAng) * 32,
        y: b.y + Math.sin(toPlayerAng) * 32,
        radius: 26,
        expandMaxRadius: 42,
        delay: 0,
        age: 0,
        maxLife: 12.0,
        tickTimer: 0,
        damage: 0,
        triggered: true,
      });
      if (ai === "boss_eraser") {
        b.totemChannelTimer = 12.0;
        spawner.spawnEraserTotems(b.homeX, b.homeY, vfx, 3);
      }
      sfx.playBossPhaseRoar(b.defId, 3);
      ctx.notify(
        `${ENEMIES[b.defId]?.name ?? "BOSS"} vào PHASE 3 CUỒNG NỘ TẨY MÀU! Phá Giáp Vàng & dùng Tuyệt Kỹ [Q] xóa Vùng Tẩy Trắng!`,
        "epic"
      );
    }

    if (ai === "boss_eraser" && b.totemChannelTimer > 0) {
      b.totemChannelTimer -= dt;
      if (b.totemChannelTimer <= 0 && spawner.arenaTotems.length > 0) {
        spawner.arenaTotems.length = 0;
        sfx.playExplosion();
        ctx.addShake(6.0);
        ctx.hazards.push({
          uid: nextEntityUid(),
          owner: "enemy",
          kind: "boss_erase",
          x: player.x,
          y: player.y,
          radius: 62,
          delay: 0.85,
          age: 0,
          maxLife: 1.1,
          tickTimer: 0,
          damage: Math.round(b.atk * 1.75),
          telegraphKind: "unblockable",
          unblockable: true,
          triggered: false,
        });
        ctx.notify("Chu kỳ rút sắc hoàn tất! Lướt Dash né Xung Kích Tím KHÔNG THỂ ĐỠ!", "warn");
      }
    }

    // Active Prism Gold Stagger Check Channel (3.5–3.8s break window!)
    if ((b.staggerChannelTimer ?? 0) > 0) {
      if (b.bleachShield <= 0) {
        b.staggerChannelTimer = 0;
      } else {
        b.staggerChannelTimer = Math.max(0, (b.staggerChannelTimer ?? 0) - dt);
        if (b.staggerChannelTimer <= 0) {
          sfx.playExplosion();
          ctx.addShake(5.5);
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "enemy",
            kind: "boss_erase",
            x: b.x,
            y: b.y,
            radius: 68,
            delay: 0.72,
            age: 0,
            maxLife: 0.98,
            tickTimer: 0,
            damage: Math.round(b.atk * 1.65),
            telegraphKind: "unblockable",
            unblockable: true,
            triggered: false,
          });
          ctx.notify("⚡ Boss gồng xong! Né Xung Kích Tím KHÔNG THỂ ĐỠ bằng Dash / [E]!", "warn");
        }
        return;
      }
    }

    // Phase 3 (<30% HP): Periodic expanding Bleach Zones on the arena floor (cleansed by Ultimate [Q]!)
    if (b.phase >= 3) {
      b.phase3BleachTimer = (b.phase3BleachTimer ?? 4.2) - dt;
      if (b.phase3BleachTimer <= 0) {
        b.phase3BleachTimer = 4.6;
        let activeBleachZones = 0;
        const hazards = ctx.hazards;
        for (let hi = 0; hi < hazards.length; hi++) {
          if (hazards[hi].kind === "bleach_zone") activeBleachZones++;
        }
        if (activeBleachZones < 5) {
          const ang = toPlayerAng + (Math.random() - 0.5) * 0.9;
          const dist = 24 + Math.random() * 44;
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "enemy",
            kind: "bleach_zone",
            x: b.x + Math.cos(ang) * dist,
            y: b.y + Math.sin(ang) * dist,
            radius: 24,
            expandMaxRadius: 40,
            delay: 0,
            age: 0,
            maxLife: 11.0,
            tickTimer: 0,
            damage: 0,
            triggered: true,
          });
        }
      }
    }

    // Phase 2+ 2-Hit Combo Chain execution (e.g. lunge -> unblockable circular sweep or red slam!)
    if (b.bossComboPending) {
      b.bossComboPending.timer -= dt;
      if (b.bossComboPending.timer <= 0) {
        const followKind = b.bossComboPending.kind;
        b.bossComboPending = undefined;
        sfx.playBossSkill("telegraph");
        if (followKind === "sweep") {
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "enemy",
            kind: "boss_slam",
            x: b.x,
            y: b.y,
            radius: 56,
            delay: 0.72,
            age: 0,
            maxLife: 0.96,
            tickTimer: 0,
            damage: Math.round(b.atk * 1.42),
            vfxPreset: "ground-slam",
            telegraphKind: "unblockable",
            unblockable: true,
            triggered: false,
          });
        } else {
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "enemy",
            kind: "boss_slam",
            x: player.x,
            y: player.y,
            radius: 34,
            delay: 0.78,
            age: 0,
            maxLife: 1.02,
            tickTimer: 0,
            damage: Math.round(b.atk * 1.25),
            vfxPreset: "ground-slam",
            telegraphKind: "standard",
            triggered: false,
          });
        }
      }
    }

    const enraged = b.phase >= 2;
    const speedBoost = b.phase === 3 ? 1.32 : enraged ? 1.18 : 1.0;

    if (distToPlayer > 46) {
      world.moveWithCollision(
        b,
        Math.cos(toPlayerAng) * moveSpd * speedBoost * dt,
        Math.sin(toPlayerAng) * moveSpd * speedBoost * dt,
        b.radius * 0.7
      );
    }

    // Radial / Crescent Projectile Volley & Boss Signature Attacks (with Disrupt accuracy jitter)
    if (b.aiTimer <= 0) {
      b.aiTimer = b.phase === 3 ? 1.35 : enraged ? 1.65 : 2.15;
      const disruptJitter = b.disruptTime > 0 ? (Math.random() - 0.5) * 0.42 : 0;

      if (ai === "boss_warden") {
        // Hộ Vệ Cổ Thụ: Cầu Lục Bảo fired from chest heart!
        sfx.playBossSkill("barrage");
        this._startEnemyAnim(b, "emerald_orb", 0.54, toPlayerAng);
        const count = enraged ? 5 : 3;
        const mid = Math.floor(count / 2);
        const hx = b.x + Math.cos(toPlayerAng) * 10;
        const hy = b.y - 20 + Math.sin(toPlayerAng) * 4;
        vfx.spawnPooled("heal-burst", { x: hx, y: hy, scale: 0.95 });
        for (let k = 0; k < 8; k++) {
          const sa = toPlayerAng + (Math.random() - 0.5) * 0.9;
          vfx.spawnPixelDot(hx, hy, Math.cos(sa) * 75, Math.sin(sa) * 58, "#88ffaa", 0.28, 2);
        }
        for (let i = 0; i < count; i++) {
          const a = toPlayerAng + (i - mid) * 0.25 + disruptJitter;
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "enemy",
            x: b.x + Math.cos(a) * 10,
            y: b.y - 20 + Math.sin(a) * 6,
            vx: Math.cos(a) * (i === mid ? 165 : 152),
            vy: Math.sin(a) * (i === mid ? 165 : 152),
            angle: a,
            radius: i === mid ? 6 : 5,
            damage: Math.round(b.atk * (i === mid ? 0.95 : 0.82)),
            crit: false,
            pierce: 0,
            life: 0,
            maxLife: 2.0,
            preset: i === mid ? "proj-emerald" : "proj-poison",
            hitSet: this._acquireNumSet(),
          });
        }
        if (enraged && !b.bossComboPending) {
          b.bossComboPending = { timer: 0.55, kind: "slam", ang: toPlayerAng };
        }
      } else if (ai === "boss_root") {
        // Rồng Lăng Kính: Hơi Thở Lăng Kính (Prism Breath Beam + crackling lightning + crystal spread)!
        sfx.playBossSkill("beam");
        this._startEnemyAnim(b, "prism_breath", 0.78, toPlayerAng);
        const offX = Math.cos(toPlayerAng) * 14;
        const offY = -22 + Math.sin(toPlayerAng) * 8;
        const beamAng = toPlayerAng + disruptJitter;
        vfx.spawnLive("pixtel/prism-beam", {
          x: b.x + offX,
          y: b.y + offY,
          follow: b,
          offsetX: offX,
          offsetY: offY,
          angle: beamAng,
          startTime: 0.04,
          maxLife: 0.74,
          options: { length: 160 },
          priority: 5,
        });
        for (let fi = 0; fi < BEAM_FRACS_ROOT.length; fi++) {
          const frac = BEAM_FRACS_ROOT[fi];
          vfx.spawnPooled("zap-hit", {
            x: b.x + offX + Math.cos(beamAng) * 145 * frac,
            y: b.y + offY + Math.sin(beamAng) * 145 * frac,
            scale: 0.72,
          });
        }
        this._enemyLineHitPlayer(ctx, b, beamAng, 158, 14, 1.05);
        for (let i = -1; i <= 1; i++) {
          const a = toPlayerAng + i * 0.22 + disruptJitter;
          ctx.projectiles.push({
            uid: nextEntityUid(),
            owner: "enemy",
            x: b.x + offX,
            y: b.y + offY,
            vx: Math.cos(a) * 165,
            vy: Math.sin(a) * 165,
            angle: a,
            radius: 5,
            damage: Math.round(b.atk * 0.75),
            crit: false,
            pierce: 0,
            life: 0,
            maxLife: 1.8,
            preset: i === 0 ? "proj-laser" : "proj-icelance",
            hitSet: this._acquireNumSet(),
          });
        }
        if (enraged && !b.bossComboPending) {
          b.bossComboPending = { timer: 0.62, kind: "sweep", ang: toPlayerAng };
        }
      } else if (ai === "boss_amber") {
        // CHÚA TỂ HỔ PHÁCH (boss_gilded_null): Kẹp Càng Dung Nham / Mưa Mảnh Hổ Phách!
        const alt = (b.skillCycle++) & 1;
        if (alt === 0) {
          sfx.playBossSkill("slam");
          this._startEnemyAnim(b, "claw_clamp", 0.56, toPlayerAng);
          b.dashTime = 0.26;
          b.dashVx = Math.cos(toPlayerAng) * 195;
          b.dashVy = Math.sin(toPlayerAng) * 195;
          const dir = this._toDirectionalVfx(toPlayerAng, 0.65);
          const offX = Math.cos(toPlayerAng) * 12;
          const offY = -18 + Math.sin(toPlayerAng) * 6;
          vfx.spawnLive("melee/heavy-cleave", {
            x: b.x + offX,
            y: b.y + offY,
            follow: b,
            offsetX: offX,
            offsetY: offY,
            angle: dir.angle,
            flip: dir.flip,
            durationScale: 1.35,
            maxLife: 0.45,
            options: { palette: PAL.fire },
            priority: 5,
          });
          vfx.spawnPooled("explode-fire", { x: b.x + offX, y: b.y + offY, scale: 0.9 });
          this._enemyConeHitPlayer(ctx, b, toPlayerAng, 56, 1.35, 1.2);
          for (let oi = 0; oi < BOSS_AMBER_OFFSETS.length; oi++) {
            const a = toPlayerAng + BOSS_AMBER_OFFSETS[oi] + disruptJitter;
            ctx.projectiles.push({
              uid: nextEntityUid(),
              owner: "enemy",
              x: b.x + offX,
              y: b.y + offY,
              vx: Math.cos(a) * 160,
              vy: Math.sin(a) * 160,
              angle: a,
              radius: 5,
              damage: Math.round(b.atk * 0.85),
              crit: false,
              pierce: 0,
              life: 0,
              maxLife: 1.7,
              preset: "proj-fireball",
              hitSet: this._acquireNumSet(),
            });
          }
          if (enraged && !b.bossComboPending) {
            b.bossComboPending = { timer: 0.48, kind: "sweep", ang: toPlayerAng };
          }
        } else {
          sfx.playBossSkill("barrage");
          this._startEnemyAnim(b, "ember_volley", 0.54, toPlayerAng, true);
          vfx.spawnPooled("explode-fire", { x: b.x, y: b.y - 16, scale: 0.92 });
          const count = enraged ? 8 : 6;
          for (let i = 0; i < count; i++) {
            const a = toPlayerAng + (i * Math.PI * 2) / count + disruptJitter;
            ctx.projectiles.push({
              uid: nextEntityUid(),
              owner: "enemy",
              x: b.x,
              y: b.y - 16,
              vx: Math.cos(a) * 145,
              vy: Math.sin(a) * 145,
              angle: a,
              radius: 5,
              damage: Math.round(b.atk * 0.85),
              crit: false,
              pierce: 0,
              life: 0,
              maxLife: 2.0,
              preset: (i & 1) === 0 ? "proj-amber" : "proj-fireball",
              hitSet: this._acquireNumSet(),
            });
          }
        }
      } else {
        // THE ERASER: Quét Xóa Sắc Màu / Tia Tẩy Trắng!
        const alt = (b.skillCycle++) & 1;
        if (alt === 0) {
          sfx.playBossSkill("glitch");
          this._startEnemyAnim(b, "void_barrage", 0.58, toPlayerAng);
          const dir = this._toDirectionalVfx(toPlayerAng, 0.65);
          const offX = Math.cos(toPlayerAng) * 12;
          const offY = -20 + Math.sin(toPlayerAng) * 6;
          vfx.spawnLive("melee/heavy-cleave", {
            x: b.x + offX,
            y: b.y + offY,
            follow: b,
            offsetX: offX,
            offsetY: offY,
            angle: dir.angle,
            flip: dir.flip,
            durationScale: 1.3,
            maxLife: 0.48,
            options: { palette: PAL.neon },
            priority: 5,
          });
          vfx.spawnLive("scifi/glitch", { x: b.x, y: b.y - 18, follow: b, offsetY: -18, priority: 4, maxLife: 0.48 });
          const count = b.phase === 3 ? 12 : 9;
          for (let i = 0; i < count; i++) {
            const a = toPlayerAng + (i * Math.PI * 2) / count + disruptJitter;
            ctx.projectiles.push({
              uid: nextEntityUid(),
              owner: "enemy",
              x: b.x,
              y: b.y - 18,
              vx: Math.cos(a) * 146,
              vy: Math.sin(a) * 146,
              angle: a,
              radius: 5,
              damage: Math.round(b.atk * 0.85),
              crit: false,
              pierce: 0,
              life: 0,
              maxLife: 2.0,
              preset: (i & 1) === 0 ? "proj-void" : "proj-laser",
              hitSet: this._acquireNumSet(),
            });
          }
          if (enraged && !b.bossComboPending) {
            b.bossComboPending = { timer: 0.58, kind: "sweep", ang: toPlayerAng };
          }
        } else {
          sfx.playBossSkill("beam");
          this._startEnemyAnim(b, "thin_laser", 0.78, toPlayerAng);
          const beamAng = toPlayerAng + disruptJitter;
          const offX = Math.cos(beamAng) * 14;
          const offY = -22 + Math.sin(beamAng) * 6;
          vfx.spawnLive("pixtel/prism-beam", {
            x: b.x + offX,
            y: b.y + offY,
            follow: b,
            offsetX: offX,
            offsetY: offY,
            angle: beamAng,
            startTime: 0.04,
            maxLife: 0.74,
            options: { length: 175, palette: PAL.neon },
            priority: 6,
          });
          for (let fi = 0; fi < BEAM_FRACS_ERASER.length; fi++) {
            const frac = BEAM_FRACS_ERASER[fi];
            vfx.spawnPooled("zap-hit", {
              x: b.x + offX + Math.cos(beamAng) * 165 * frac,
              y: b.y + offY + Math.sin(beamAng) * 165 * frac,
              scale: 0.8,
            });
          }
          this._enemyLineHitPlayer(ctx, b, beamAng, 174, 15, 1.15);
        }
      }
    }

    // Telegraphed Signature Specials (Red Standard = Blockable/Dodgeable, Purple/White = Unblockable!)
    if (b.specialTimer <= 0) {
      b.specialTimer = b.phase === 3 ? 2.0 : enraged ? 2.45 : 3.1;

      if (ai === "boss_warden") {
        const alt = (b.skillCycle++) & 1;
        if (alt === 0) {
          sfx.playBossSkill("telegraph");
          this._startEnemyAnim(b, "ground_roots", 0.68, toPlayerAng);
          for (let k = 0; k < (enraged ? 4 : 3); k++) {
            const tx = b.x + Math.cos(toPlayerAng) * (32 + k * 28);
            const ty = b.y + Math.sin(toPlayerAng) * (32 + k * 28);
            ctx.hazards.push({
              uid: nextEntityUid(),
              owner: "enemy",
              kind: "boss_thorns",
              x: tx,
              y: ty,
              radius: 28,
              delay: 0.74,
              age: 0,
              maxLife: 1.0,
              tickTimer: 0,
              damage: Math.round(b.atk * 1.25),
              telegraphKind: "standard",
              triggered: false,
            });
          }
        } else {
          sfx.playBossSkill("slam");
          this._startEnemyAnim(b, "leaf_storm", 0.85, toPlayerAng, true);
          vfx.spawnLive("pixtel/leaf-storm", {
            x: b.x,
            y: b.y - 20,
            follow: b,
            offsetX: 0,
            offsetY: -20,
            maxLife: 0.92,
            priority: 5,
          });
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "enemy",
            kind: "boss_slam",
            x: b.x,
            y: b.y,
            radius: 58,
            delay: 0.72,
            age: 0,
            maxLife: 0.98,
            tickTimer: 0,
            damage: Math.round(b.atk * 1.35),
            vfxPreset: "ground-slam-nature",
            telegraphKind: "unblockable",
            unblockable: true,
            triggered: false,
          });
        }
      } else if (ai === "boss_root") {
        const alt = (b.skillCycle++) & 1;
        if (alt === 0) {
          sfx.playBossSkill("telegraph");
          this._startEnemyAnim(b, "refract_rain", 0.72, toPlayerAng);
          vfx.spawnPooled("ice-nova", { x: b.x, y: b.y - 4, scale: 0.85 });
          for (let k = 0; k < (enraged ? 4 : 3); k++) {
            const tx = player.x + (k === 0 ? 0 : (Math.random() - 0.5) * 72);
            const ty = player.y + (k === 0 ? 0 : (Math.random() - 0.5) * 72);
            ctx.hazards.push({
              uid: nextEntityUid(),
              owner: "enemy",
              kind: "skyfall_crystal",
              x: tx,
              y: ty,
              radius: 30,
              delay: 0.85,
              age: 0,
              maxLife: 1.15,
              tickTimer: 0,
              damage: Math.round(b.atk * 1.28),
              telegraphKind: "standard",
              triggered: false,
            });
          }
        } else {
          sfx.playBossSkill("summon");
          this._startEnemyAnim(b, "rainbow_storm", 0.9, toPlayerAng, true);
          vfx.spawnLive("pixtel/rainbow-burst", {
            x: b.x,
            y: b.y - 22,
            follow: b,
            offsetX: 0,
            offsetY: -22,
            maxLife: 0.9,
            priority: 5,
          });
          vfx.spawnLive("pixtel/prism-storm", {
            x: b.x,
            y: b.y - 20,
            follow: b,
            offsetX: 0,
            offsetY: -20,
            maxLife: 1.05,
            priority: 4,
          });
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            ctx.projectiles.push({
              uid: nextEntityUid(),
              owner: "enemy",
              x: b.x,
              y: b.y - 20,
              vx: Math.cos(a) * 145,
              vy: Math.sin(a) * 145,
              angle: a,
              radius: 5,
              damage: Math.round(b.atk * 0.9),
              crit: false,
              pierce: 0,
              life: 0,
              maxLife: 1.8,
              preset: k % 2 === 0 ? "proj-amber" : "proj-icelance",
              hitSet: this._acquireNumSet(),
            });
          }
        }
      } else if (ai === "boss_amber") {
        const alt = (b.skillCycle++) & 1;
        if (alt === 0) {
          sfx.playBossSkill("telegraph");
          this._startEnemyAnim(b, "shard_rain", 0.78, toPlayerAng, true);
          vfx.spawnPooled("explode-fire", { x: b.x, y: b.y - 16, scale: 0.92 });
          for (let k = 0; k < (enraged ? 4 : 3); k++) {
            const tx = player.x + (k === 0 ? 0 : (Math.random() - 0.5) * 76);
            const ty = player.y + (k === 0 ? 0 : (Math.random() - 0.5) * 76);
            ctx.hazards.push({
              uid: nextEntityUid(),
              owner: "enemy",
              kind: "boss_slam",
              x: tx,
              y: ty,
              radius: 30,
              delay: 0.82,
              age: 0,
              maxLife: 1.08,
              tickTimer: 0,
              damage: Math.round(b.atk * 1.28),
              vfxPreset: "ground-slam-fire",
              telegraphKind: "standard",
              triggered: false,
            });
          }
        } else {
          sfx.playBossSkill("slam");
          this._startEnemyAnim(b, "molten_slam", 0.82, toPlayerAng);
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "enemy",
            kind: "boss_slam",
            x: b.x,
            y: b.y,
            radius: 56,
            delay: 0.85,
            age: 0,
            maxLife: 1.1,
            tickTimer: 0,
            damage: Math.round(b.atk * 1.38),
            vfxPreset: "ground-slam-fire",
            telegraphKind: "unblockable",
            unblockable: true,
            triggered: false,
          });
          const poolCount = enraged ? 3 : 2;
          for (let k = 0; k < poolCount; k++) {
            const pa = toPlayerAng + (k - 0.5) * 1.1;
            ctx.hazards.push({
              uid: nextEntityUid(),
              owner: "enemy",
              kind: "flame_trail",
              x: k === 0 ? b.x : b.x + Math.cos(pa) * 38,
              y: k === 0 ? b.y : b.y + Math.sin(pa) * 38,
              radius: 30,
              delay: 0,
              age: 0,
              maxLife: 3.6,
              tickTimer: 0.3,
              damage: Math.round(b.atk * 0.55),
              triggered: true,
            });
          }
        }
      } else {
        sfx.playBossSkill("glitch");
        this._startEnemyAnim(b, "erase_cast", 0.88, toPlayerAng, true);
        vfx.spawnLive("pixtel/prism-storm", {
          x: b.x,
          y: b.y - 20,
          follow: b,
          offsetX: 0,
          offsetY: -20,
          maxLife: 1.0,
          priority: 5,
        });
        for (let k = 0; k < (b.phase === 3 ? 4 : 3); k++) {
          const tx = player.x + (k === 0 ? 0 : (Math.random() - 0.5) * 92);
          const ty = player.y + (k === 0 ? 0 : (Math.random() - 0.5) * 92);
          vfx.spawnPooled("zap-hit", { x: tx, y: ty - 8, scale: 0.75 });
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "enemy",
            kind: "boss_erase",
            x: tx,
            y: ty,
            radius: 34,
            delay: 0.92,
            age: 0,
            maxLife: 1.2,
            tickTimer: 0,
            damage: Math.round(b.atk * 1.45),
            telegraphKind: "unblockable",
            unblockable: true,
            triggered: false,
          });
        }

        if (enraged) {
          const isDiag = b.phase === 3 && Math.random() < 0.5;
          ctx.hazards.push({
            uid: nextEntityUid(),
            owner: "enemy",
            kind: isDiag ? "boss_rot_cross" : "boss_cross",
            x: b.x,
            y: b.y,
            radius: 95,
            delay: 0.98,
            age: 0,
            maxLife: 1.25,
            tickTimer: 0,
            damage: Math.round(b.atk * 1.5),
            telegraphKind: "unblockable",
            unblockable: true,
            triggered: false,
          });
        }
      }
    }
  }

  private _findNearestEnemy(
    enemies: EnemyEntity[],
    x: number,
    y: number,
    maxRange: number
  ): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDistSq = maxRange * maxRange;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const dx = e.x - x;
      const dy = e.y - y;
      if (Math.abs(dx) > maxRange || Math.abs(dy) > maxRange) continue;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }
}
