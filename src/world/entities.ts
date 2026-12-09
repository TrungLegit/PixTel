import type {
  AllocatedStats,
  BiomeId,
  CampDef,
  CanonicalElement,
  ClassId,
  ElementType,
  ExoticSkillModId,
  InfusableElement,
  ItemInstance,
  Rarity,
  ResourceNodeDef,
} from "../data/types";
import type { HeroAttackKind } from "../graphics/paperDoll";

export interface PlayerEntity {
  name?: string;
  gender?: "male" | "female";
  downed?: boolean;
  classId: ClassId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number; // 1 = right, -1 = left
  facingDir: "down" | "up" | "left" | "right";
  aimAngle: number;
  radius: number;

  // Core RPG stats
  level: number;
  xp: number;
  xpNext: number;
  statPoints: number;
  allocatedStats: AllocatedStats;
  hp: number;
  maxHp: number;
  atk: number;
  mag?: number;
  def: number;
  spd: number;
  aspdPct?: number;
  moveSpeedPct?: number;
  crit: number; // percentage 0..100
  critMult: number;
  critDmgPct?: number;
  lifestealPct?: number;
  fireResPct?: number;
  elementBonus: number; // % bonus elemental & skill damage
  stealthTime?: number;
  shieldHp?: number;
  shieldMaxHp?: number;
  activeSetAuraColor?: string | null;

  // Stamina (Zelda / Genshin wheel)
  stamina: number;
  maxStamina: number;
  staminaRegenDelay: number;
  exhausted: boolean;
  sprinting: boolean;

  // Combat & Skills
  overdrive: number; // 0..100 (Ultimate Q gauge)
  atkCd: number;
  skillCd: number;
  dashCd: number;
  comboStep: number; // 0, 1, 2
  comboTimer: number;
  chargeTime: number; // Hold LMB duration
  charging: boolean;

  // Active combat states
  invuln: number;
  hitFlash: number;
  dashing: number;
  dashVx: number;
  dashVy: number;
  shieldTime: number; // Prism Knight E block
  stormTime: number; // Prism Knight Q spin
  stormTick: number;
  cloneTime: number; // Bit Rogue Q phantom clone
  droneTime: number; // Pixel Tinker Q overload drone
  droneTick: number;
  elementIdx: number; // Chroma Mage 0:fire, 1:ice, 2:poison
  walkTime: number;
  attackAnimTime: number;
  attackAnimDuration: number;
  attackAnimKind: HeroAttackKind;
  attackAnimAngle: number;
  attackAnimState?: "attack" | "skill_e" | "ult_q";
  activeComboStep?: 1 | 2 | 3;
  attackAnimElement?: ElementType | null;
  skillRecastAnim?: boolean;
  strafeDir?: -1 | 0 | 1;
  turnFlashTime?: number;
  prevMoveX?: number;
  animFreezeTime?: number;
  ultFlashTime?: number;
  ultShakeEchoTime?: number;

  // Derived equipment bonuses & passives
  staminaCostPct: number; // negative = cheaper charge/dash
  poiseBreakPct: number; // % bonus vs Bleach Shield
  skillCdPct: number; // negative = faster [E]
  projDmgPct?: number; // % bonus ranged projectile damage
  projSpeedPct?: number; // % bonus projectile travel speed
  rangePct?: number; // % bonus projectile range
  armorPenPct?: number; // % enemy DEF ignored on hit
  hasOrbitGrimoire: boolean;
  hasReactionAmp: boolean;
  hasVoidSiphon: boolean;
  hasWindDancer: boolean;
  hasChromaBlessing: boolean;
  hasQuakeImpact: boolean;
  hasRestoredPrismSurge: boolean;
  hasEnergySiphon: boolean;
  hasSetResonance: boolean;
  grimoireTimer: number;
  exoticMods?: Set<ExoticSkillModId>;
  exoticIcds?: Partial<Record<ExoticSkillModId, number>>;
  potCd?: number;

  // Time-Based FPS-Independent Attack Cadence & Ranger Combat State
  combatTime?: number;
  nextAttackTime?: number;
  effectiveAttackInterval?: number;
  precisionCombo?: number; // 0..6 stacks for Ranger precision rhythm
  precisionComboTimer?: number;
  chromaticHuntTime?: number; // Ranger Q Overdrive state
  quickstepBuffTime?: number; // Next basic shot empowered by Quickstep / Precision Evade
  quiverHasteTime?: number; // Ranger ws_prism_quiver +30% ASPD buff timer
  rangerWeaponDefId?: string;
  rangerAmmo?: number;
  rangerMaxAmmo?: number;
  rangerReloadTimer?: number;
  rangerReloadDuration?: number;
  smartAutoAim?: boolean;

  // Advanced 60FPS Combat Rhythm & 9-Element Reaction Buffs
  perfectDashWindow: number;
  chromaCounterTimer: number;
  dashComboPreserveTimer: number;
  quickChargeTimer: number;
  bleachDebuffTime: number;
  tectonicChargeBonus: boolean;
  chromaGustTime: number;
  chromaBloomBonusTime: number;
  totemSurgeElement: InfusableElement | null;
  totemSurgeTimer: number;

  // Consumable temporary buffs
  speedBuffTime: number;
  speedBuffPct: number;
  atkBuffTime: number;
  atkBuffPct: number;
  atkBuffCrit: number;
  defBuffTime: number;
  defBuffPct: number;
  goldBuffTime?: number;
  goldBuffPct?: number;
  aegisTime: number;
  coatingTime: number;
  coatingElement: InfusableElement | null;
  respawnWaypointId: string;

  // Class Passive & MOBA Recast Runtime States (v4.5.0)
  knightPrismStacks?: number; // 0..5 Quang Năng stacks
  knightPrismTimer?: number;
  shieldWallTime?: number; // Directional projectile-blocking wall duration (1.2s)
  shieldWallAngle?: number;
  fortressDefBuffTime?: number; // +35% DEF from Pháo Đài Cầu Vồng
  fortressCcResistTime?: number; // Light CC resistance from Pháo Đài Cầu Vồng
  rogueAmbushTimer?: number; // 1.5s window after Dash/[E] for +30% Crit DMG + Void Mark
  untargetableTime?: number; // 0.5s untargetable window on Bit Rogue [Q]
  tinkerTurretHaste?: boolean; // +10% Move Speed when standing near own turret
  rangerMarkTargetUid?: number | null; // Current target for 3-hit Điểm Yếu Sắc Độ
  rangerMarkStacks?: number; // 0..2 stacks on current target
  rangerMarkTimer?: number;
  rangerPassiveAspdStacks?: number; // 0..3 (+15% ASPD per stack for 3s)
  rangerPassiveAspdTimer?: number;
  rangerTwinShotReady?: boolean; // Next basic attack fires Song Tiễn (2 consecutive arrows)
  skillRecastKind?: "knight_prism_beam" | "rogue_shadow_return" | null;
  skillRecastTimer?: number;
  skillRecastLockout?: number;
  skillRecastAngle?: number;
  skillRecastAnchorX?: number;
  skillRecastAnchorY?: number;
  turretOverdriveIcd?: number; // Pixel Tinker turret shot +2 Overdrive ICD (0.5s)
  shieldOverdriveIcd?: number; // Prism Knight shield absorption +5 Overdrive ICD (0.4s)
}

export type EnemyFacingDir = "down" | "up" | "left" | "right";

export type EnemyAnimKind =
  | "idle"
  | "leap_slam"
  | "spit_moss"
  | "roll_charge"
  | "shell_burst"
  | "thorn_shot"
  | "vine_trap"
  | "quake_slam"
  | "root_whip"
  | "bark_shield"
  | "ground_roots"
  | "emerald_orb"
  | "leaf_storm"
  | "dive_slash"
  | "sonic_wave"
  | "claw_clamp"
  | "quartz_shield"
  | "thin_laser"
  | "refract_split"
  | "halberd_sweep"
  | "crystal_lunge"
  | "shard_rain"
  | "refract_rain"
  | "prism_breath"
  | "rainbow_storm"
  | "amber_roll"
  | "molten_slam"
  | "ember_cast"
  | "ember_volley"
  | "void_slam"
  | "void_blink"
  | "void_barrage"
  | "erase_cast"
  | "gale_crescent"
  | "pollen_vortex"
  | "flutter_scatter"
  | "prism_boomerang"
  | "volt_web_snare"
  | "static_discharge"
  | "slag_pour"
  | "crucible_mortar"
  | "furnace_overpressure"
  | "chrono_shear"
  | "null_guillotine"
  | "stasis_implosion";

export interface EnemyEntity {
  uid: number;
  defId: string;
  campId: string;
  biome: BiomeId;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  facing: number;
  facingDir: EnemyFacingDir;
  radius: number;

  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  level: number;
  isBoss: boolean;
  isWorldBoss: boolean;
  bossSummonedAdds?: boolean;
  isSummonedMinion?: boolean;

  state: "patrol" | "aggro" | "leash";
  aggroTargetId?: string;
  aggroLockTimer?: number;
  patrolTargetX: number;
  patrolTargetY: number;
  patrolWait: number;

  aiTimer: number;
  specialTimer: number;
  phase: number;
  hitFlash: number;
  walkTime: number;

  // Synchronized 4-dir skill animations, dash momentum & shield guard
  animKind: EnemyAnimKind;
  animTime: number;
  animDuration: number;
  animAngle: number;
  animImpactDone?: boolean;
  dashVx: number;
  dashVy: number;
  dashTime: number;
  guardTime: number;
  skillCycle: number;
  spawnAnimTime?: number;
  alertTimer?: number;
  hurtTilt?: number;

  // 9-Element reaction & Boss Bleach Shield / Stagger states
  element: ElementType | null;
  elementTime: number;
  reactionIcd: number;
  burnTime: number;
  burnTick: number;
  slowTime: number;
  slowPct?: number; // 0..0.55 slow strength (defaults to 0.45 when slowTime > 0)
  poisonTime: number;
  poisonTick: number;
  rootTime: number;
  stunTime: number;
  airborneTime?: number; // Visual airborne knock-up lift timer
  tauntTargetId?: string;
  tauntTime?: number;
  voidMarkStacks?: number; // 0..3 Bit Rogue Dấu Ấn Hư Không stacks
  voidMarkTimer?: number;
  rogueDeathMarkTime?: number; // Bit Rogue [E] delayed detonation mark
  rogueDeathMarkDamage?: number;
  weakenTime?: number; // Pixel Tinker Charged Laser -20% enemy/Boss damage
  weakenPct?: number;
  rangerMarkStacks?: number; // 0..2 Chroma Ranger Điểm Yếu Sắc Độ pips
  vulnTime: number; // Def-down / Boss shield-break stagger vulnerability
  critVulnTime: number; // +15% Crit taken (Superconduct)
  normalAmpTime: number; // +18% Normal/Charge DMG taken (Null Frost)
  disruptTime: number; // Disrupt: reduced enemy attack rate & accuracy (Void Arc / Maelstrom)
  blightDecayTime: number; // Bonus Void decay chip on consecutive hits (Blight Decay)
  chromaSlowBonusTime: number; // Bonus resource yield if killed while slowed (Chroma Cryo)
  enrageBuffTime: number; // Enemy speed/def buff stripped by Void!
  bleachShield: number;
  maxBleachShield: number;
  totemChannelTimer: number;
  bleedStacks?: number;
  bleedTime?: number;
  bleedTick?: number;
  counterPressure?: number;
  counterPressureTimer?: number;
  counterWindupTime?: number;
  counterCooldown?: number;
  counterAngle?: number;
  weakPointAngle?: number;
  weakPointActive?: boolean;
  weakPointIcd?: number;

  // v4.4.9 Tactical Mob Roles, Elite Affixes, MMO Threat & Boss 3-Phase / Stagger Check
  mobRole?: "bruiser" | "flanker" | "artillery" | "support";
  eliteAffixes?: ("bleach_trail" | "soul_link" | "elem_resist")[];
  resistElement?: CanonicalElement;
  threatTable?: Record<string, number>;
  staggerChannelTimer?: number;
  staggerChannelMax?: number;
  staggeredTime?: number;
  bossComboPending?: { kind: "slam" | "sweep" | "erase"; timer: number; ang: number } | null;
  phase3BleachTimer?: number;
  bleachTrailTimer?: number;
  supportCastCd?: number;
  frontShieldActive?: boolean;
}

export type PlayerHitStyle = "light" | "heavy" | "skill";

export interface ArenaTotemEntity {
  uid: number;
  element: InfusableElement;
  x: number;
  y: number;
  lit: boolean;
  hitFlash: number;
}

export interface ProjectileEntity {
  uid: number;
  owner: "player" | "enemy" | "turret";
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  damage: number;
  crit: boolean;
  pierce: number;
  life: number;
  maxLife: number;
  preset: string; // pixelfx atlas preset
  element?: ElementType;
  hitSet: Set<number>;
  homing?: boolean;
  canOverclockTurret?: boolean;
  overclockedTurrets?: Set<number>;
  hitPreset?: string;
  poiseMult?: number;
  hitStyle?: PlayerHitStyle;
  turnRate?: number;
  boomerangTime?: number;
  returnToPlayer?: boolean;
  outboundHitSet?: Set<number>;
  isRogueShuriken?: boolean;
  rogueCloneAppliesMark?: boolean;
  chainBounceCount?: number;
  chainBounceMult?: number;
  chainBounceRadius?: number;
  spreadExistingElementRadius?: number;
  isRangerMarkShot?: boolean;
  isRangerPiercingCharge?: boolean;
  knockbackCloseRange?: number;
  spawnHazardOnHit?: "moss_pool" | "volt_snare";
  hazardDamage?: number;
  armorPenPct?: number;
  pierceFalloff?: number;
  weakPointBonusMult?: number;
  critDmgPct?: number;
  canMissCombo?: boolean;
  isBolt?: boolean;
  aoeRadius?: number;
  aoeDmgMult?: number;
  shatterMult?: number;
  arrowColor?: string;
  arrowTrailColor?: string;
}

export interface TurretEntity {
  uid: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  life: number;
  maxLife: number;
  fireCd: number;
  overclockTime: number;
  superModeTime?: number; // Pixel Tinker [Q] Siêu Pháo Đạn Chùm (3-bolt spread)
  angle: number;
  hitFlash: number;
}

export interface HazardEntity {
  uid: number;
  owner: "player" | "enemy";
  kind:
    | "vortex"
    | "meteor"
    | "afterimage"
    | "acid_pool"
    | "moss_pool"
    | "null_frost"
    | "chroma_bloom"
    | "flame_trail"
    | "bleach_zone"
    | "skyfall_crystal"
    | "boss_cone"
    | "boss_slam"
    | "boss_thorns"
    | "boss_erase"
    | "boss_cross"
    | "boss_rot_cross"
    | "tempest_sigil"
    | "quantum_mine"
    | "pollen_vortex"
    | "volt_snare"
    | "parallel_beam"
    | "chrono_ring"
    | "stasis_implosion"
    | "prism_fortress"
    | "gravity_well"
    | "chroma_sanctuary";
  x: number;
  y: number;
  radius: number;
  delay: number; // telegraph countdown before detonation (0 if active DOT)
  age: number;
  maxLife: number;
  tickTimer: number;
  damage: number;
  angle?: number;
  element?: ElementType;
  ignoreReactionIcd?: boolean;
  vfxPreset?: string;
  liveVfx?: { modId: string; mode?: string; offsetY?: number; startTime?: number };
  knockback?: number;
  triggered: boolean;
  /** 3-color telegraph cue: red standard (blockable), purple/white unblockable, gold stagger_check. */
  telegraphKind?: "standard" | "unblockable" | "stagger_check";
  /** True for purple/white unblockable attacks that pierce Prism Knight shield block (must Dash/E!). */
  unblockable?: boolean;
  /** Growing Bleach Zone max radius (Phase 3 Boss expanding zones). */
  expandMaxRadius?: number;
}

export interface GroundLootEntity {
  uid: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  kind: "gold" | "item";
  gold?: number;
  item?: ItemInstance;
  rarity: Rarity;
  age: number;
  bobPhase: number;
}

export interface ResourceEntity {
  def: ResourceNodeDef;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  hitFlash: number;
}

export interface ChestEntity {
  campId: string;
  x: number;
  y: number;
  rarity: Rarity;
  state: "locked" | "unlocked" | "opened";
  openedAt?: number;
}

export interface CampRuntime {
  def: CampDef;
  respawnTimer: number;
  waitingRespawn: boolean;
}
