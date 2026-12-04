/**
 * Declarative animation specifications & frame-event timetables for PixTel (Phase G2).
 * Conforms to docs/ART_STYLE.md (§4–§5) and docs/VFX_STYLE.md (§1.5 Frame Events).
 * Pure data module with zero DOM or cross-chunk runtime dependencies.
 */

export type AnimPhase = "anticipation" | "active" | "recovery" | "loop";

export type AnimEventKind =
  | "onHitFrame"
  | "onVfxFrame"
  | "onFootstep"
  | "onAfterimage"
  | "onAudioCue"
  | "onIFrameEnd";

export interface AnimFrameEvent {
  /** Frame cursor position in [0, frames] at which the event triggers once per pass. */
  readonly frame: number;
  readonly kind: AnimEventKind;
  /** Semantic VFX preset, audio cue, or footstep identifier. */
  readonly tag?: string;
  /** Optional relative scale multiplier for spawned VFX. */
  readonly scale?: number;
}

export interface AnimClipSpec<TId extends string = string> {
  readonly id: TId;
  readonly frames: number;
  readonly fps: number;
  readonly loop: boolean;
  readonly speedScale: number;
  /** Frame cursor from which lower-priority states (e.g. walk/combo/dash) may cancel this clip. */
  readonly cancelableFromFrame: number;
  readonly events: readonly AnimFrameEvent[];
  /** Optional per-keyframe [scaleX, scaleY] squash-and-stretch curve (sX * sY ≈ 1). */
  readonly squashStretch?: readonly (readonly [number, number])[];
  /** Optional priority override used by AnimStateMachine interruption checks. */
  readonly priority?: number;
  /** Minimum incoming priority required to interrupt before cancelableFromFrame. */
  readonly interruptPriority?: number;
  /** First frame of the active strike window (non-looping clips). */
  readonly activeFrame?: number;
  /** First frame of the recovery follow-through window (non-looping clips). */
  readonly recoveryFrame?: number;
  /** Keep terminal frame locked after completion (e.g. downed, death). */
  readonly holdOnEnd?: boolean;
  /** Explicit allow-list of states permitted to exit a holdOnEnd clip. */
  readonly canExitTo?: readonly string[];
}

export type HeroAnimClipId =
  | "idle"
  | "walk"
  | "run"
  | "sprint"
  | "attack_1"
  | "attack_2"
  | "attack_3"
  | "charge"
  | "skill_e"
  | "ult_q"
  | "dash"
  | "hurt"
  | "downed"
  | "revive"
  | "sit_rest";

export type NpcAnimClipId = "idle" | "talk" | "quest_alert";

export type EnemyAnimClipId =
  | "idle"
  | "move"
  | "windup"
  | "attack"
  | "counter_windup"
  | "hurt"
  | "death";

export type BossAnimClipId =
  | EnemyAnimClipId
  | "boss_intro"
  | "phase_shift"
  | "signature";

export const HERO_ANIM_CLIPS: Readonly<Record<HeroAnimClipId, AnimClipSpec<HeroAnimClipId>>> = {
  idle: {
    id: "idle",
    frames: 4,
    fps: 4.5,
    loop: true,
    speedScale: 1,
    cancelableFromFrame: 0,
    priority: 0,
    events: [],
    squashStretch: [
      [1, 1],
      [1.02, 0.98],
      [1, 1],
      [0.99, 1.01],
    ],
  },
  walk: {
    id: "walk",
    frames: 4,
    fps: 8,
    loop: true,
    speedScale: 1,
    cancelableFromFrame: 0,
    priority: 10,
    events: [
      { frame: 1, kind: "onFootstep", tag: "footstep_l" },
      { frame: 1, kind: "onVfxFrame", tag: "walk-dust-tiny", scale: 0.25 },
      { frame: 3, kind: "onFootstep", tag: "footstep_r" },
      { frame: 3, kind: "onVfxFrame", tag: "walk-dust-tiny", scale: 0.25 },
    ],
    squashStretch: [
      [1, 1],
      [1.03, 0.97],
      [1, 1],
      [1.03, 0.97],
    ],
  },
  run: {
    id: "run",
    frames: 4,
    fps: 10,
    loop: true,
    speedScale: 1,
    cancelableFromFrame: 0,
    priority: 12,
    events: [
      { frame: 1, kind: "onFootstep", tag: "footstep_l" },
      { frame: 1, kind: "onVfxFrame", tag: "dirt-puff", scale: 0.22 },
      { frame: 3, kind: "onFootstep", tag: "footstep_r" },
      { frame: 3, kind: "onVfxFrame", tag: "dirt-puff", scale: 0.22 },
    ],
    squashStretch: [
      [1.02, 0.98],
      [0.97, 1.03],
      [1.02, 0.98],
      [0.97, 1.03],
    ],
  },
  sprint: {
    id: "sprint",
    frames: 6,
    fps: 13.6,
    loop: true,
    speedScale: 1,
    cancelableFromFrame: 0,
    priority: 15,
    events: [
      { frame: 1, kind: "onFootstep", tag: "footstep_l" },
      { frame: 1, kind: "onVfxFrame", tag: "dirt-puff", scale: 0.34 },
      { frame: 4, kind: "onFootstep", tag: "footstep_r" },
      { frame: 4, kind: "onVfxFrame", tag: "dirt-puff", scale: 0.34 },
    ],
    squashStretch: [
      [1.04, 0.96],
      [0.96, 1.05],
      [1, 1],
      [1.04, 0.96],
      [0.96, 1.05],
      [1, 1],
    ],
  },
  attack_1: {
    id: "attack_1",
    frames: 5,
    fps: 18,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 3,
    activeFrame: 1,
    recoveryFrame: 2,
    priority: 30,
    events: [
      { frame: 0, kind: "onAudioCue", tag: "windup" },
      { frame: 1, kind: "onVfxFrame", tag: "slash_smear" },
      { frame: 1.4, kind: "onHitFrame", tag: "hit_primary" },
    ],
    squashStretch: [
      [1.1, 0.9],
      [0.92, 1.12],
      [0.96, 1.04],
      [1.02, 0.98],
      [1, 1],
    ],
  },
  attack_2: {
    id: "attack_2",
    frames: 5,
    fps: 17,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 3,
    activeFrame: 1,
    recoveryFrame: 2,
    priority: 30,
    events: [
      { frame: 0, kind: "onAudioCue", tag: "windup" },
      { frame: 1, kind: "onVfxFrame", tag: "slash_smear_rev" },
      { frame: 1.4, kind: "onHitFrame", tag: "hit_secondary" },
    ],
    squashStretch: [
      [1.1, 0.9],
      [0.91, 1.12],
      [0.96, 1.04],
      [1.02, 0.98],
      [1, 1],
    ],
  },
  attack_3: {
    id: "attack_3",
    frames: 6,
    fps: 16,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 4,
    activeFrame: 2,
    recoveryFrame: 3,
    priority: 32,
    events: [
      { frame: 0, kind: "onAudioCue", tag: "finisher_windup" },
      { frame: 1.6, kind: "onVfxFrame", tag: "heavy-smear" },
      { frame: 2, kind: "onHitFrame", tag: "hit_finisher" },
    ],
    squashStretch: [
      [1.12, 0.89],
      [1.14, 0.88],
      [0.9, 1.14],
      [0.95, 1.06],
      [1.03, 0.97],
      [1, 1],
    ],
  },
  charge: {
    id: "charge",
    frames: 6,
    fps: 15,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 4,
    activeFrame: 2,
    recoveryFrame: 3,
    priority: 35,
    events: [
      { frame: 0, kind: "onVfxFrame", tag: "charge-ready" },
      { frame: 1.4, kind: "onVfxFrame", tag: "charge-release" },
      { frame: 1.8, kind: "onHitFrame", tag: "hit_charge" },
      { frame: 1.8, kind: "onAfterimage", tag: "charge_lunge" },
    ],
    squashStretch: [
      [1.16, 0.86],
      [1.2, 0.84],
      [0.89, 1.15],
      [0.95, 1.06],
      [1.03, 0.97],
      [1, 1],
    ],
  },
  skill_e: {
    id: "skill_e",
    frames: 6,
    fps: 15,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 4,
    activeFrame: 2,
    recoveryFrame: 3,
    priority: 45,
    events: [
      { frame: 0.3, kind: "onAudioCue", tag: "skill_cast" },
      { frame: 1.6, kind: "onVfxFrame", tag: "weapon_skill_fx" },
      { frame: 2, kind: "onHitFrame", tag: "hit_skill_e" },
    ],
    squashStretch: [
      [1.12, 0.89],
      [1.15, 0.87],
      [0.91, 1.13],
      [0.96, 1.05],
      [1.02, 0.98],
      [1, 1],
    ],
  },
  ult_q: {
    id: "ult_q",
    frames: 8,
    fps: 13,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 6,
    activeFrame: 2,
    recoveryFrame: 5,
    priority: 60,
    interruptPriority: 90,
    events: [
      { frame: 0, kind: "onAudioCue", tag: "ult-charge" },
      { frame: 0, kind: "onVfxFrame", tag: "overdrive-aura" },
      { frame: 2.2, kind: "onVfxFrame", tag: "ult_burst" },
      { frame: 2.4, kind: "onHitFrame", tag: "hit_ult_q" },
      { frame: 3.5, kind: "onAfterimage", tag: "ult_echo" },
    ],
    squashStretch: [
      [1.14, 0.88],
      [1.2, 0.84],
      [0.88, 1.18],
      [0.92, 1.12],
      [0.96, 1.05],
      [1.02, 0.98],
      [1.01, 0.99],
      [1, 1],
    ],
  },
  dash: {
    id: "dash",
    frames: 3,
    fps: 16.5,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 2,
    activeFrame: 1,
    recoveryFrame: 2,
    priority: 50,
    interruptPriority: 90,
    events: [
      { frame: 0, kind: "onVfxFrame", tag: "dash-trail" },
      { frame: 0, kind: "onAudioCue", tag: "dash" },
      { frame: 0.54, kind: "onAfterimage", tag: "dash_ghost_1" },
      { frame: 1.26, kind: "onAfterimage", tag: "dash_ghost_2" },
      { frame: 1.95, kind: "onAfterimage", tag: "dash_ghost_3" },
      { frame: 2.55, kind: "onIFrameEnd", tag: "dash_iframe_end" },
    ],
    squashStretch: [
      [1.14, 0.88],
      [0.86, 1.16],
      [1.05, 0.95],
    ],
  },
  hurt: {
    id: "hurt",
    frames: 3,
    fps: 15,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 2,
    activeFrame: 0,
    recoveryFrame: 1,
    priority: 75,
    events: [
      { frame: 0, kind: "onVfxFrame", tag: "hit-spark" },
      { frame: 0, kind: "onAudioCue", tag: "player_hurt" },
    ],
    squashStretch: [
      [1.16, 0.86],
      [0.94, 1.06],
      [1, 1],
    ],
  },
  downed: {
    id: "downed",
    frames: 4,
    fps: 8,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: Number.POSITIVE_INFINITY,
    activeFrame: 1,
    recoveryFrame: 3,
    priority: 95,
    holdOnEnd: true,
    canExitTo: ["revive", "death"],
    events: [
      { frame: 1.2, kind: "onAudioCue", tag: "downed" },
      { frame: 3.8, kind: "onVfxFrame", tag: "downed-ring" },
    ],
    squashStretch: [
      [1.08, 0.92],
      [1.14, 0.86],
      [1.22, 0.78],
      [1.25, 0.75],
    ],
  },
  revive: {
    id: "revive",
    frames: 5,
    fps: 8.333,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 4,
    activeFrame: 1,
    recoveryFrame: 3,
    priority: 96,
    interruptPriority: 100,
    events: [
      { frame: 1, kind: "onVfxFrame", tag: "heal-burst" },
      { frame: 1, kind: "onAudioCue", tag: "revive" },
      { frame: 5, kind: "onIFrameEnd", tag: "revive_iframe_end" },
    ],
    squashStretch: [
      [1.18, 0.84],
      [1.08, 0.92],
      [0.95, 1.06],
      [1.02, 0.98],
      [1, 1],
    ],
  },
  sit_rest: {
    id: "sit_rest",
    frames: 4,
    fps: 3,
    loop: true,
    speedScale: 1,
    cancelableFromFrame: 0,
    priority: 5,
    events: [{ frame: 2, kind: "onVfxFrame", tag: "heal-mote", scale: 0.5 }],
    squashStretch: [
      [1.06, 0.94],
      [1.08, 0.92],
      [1.06, 0.94],
      [1.05, 0.95],
    ],
  },
};

export const NPC_ANIM_CLIPS: Readonly<Record<NpcAnimClipId, AnimClipSpec<NpcAnimClipId>>> = {
  idle: {
    id: "idle",
    frames: 4,
    fps: 2.4,
    loop: true,
    speedScale: 1,
    cancelableFromFrame: 0,
    priority: 0,
    events: [{ frame: 2, kind: "onVfxFrame", tag: "npc_craft_spark", scale: 0.4 }],
    squashStretch: [
      [1, 1],
      [1.02, 0.98],
      [1, 1],
      [0.99, 1.01],
    ],
  },
  talk: {
    id: "talk",
    frames: 4,
    fps: 5,
    loop: true,
    speedScale: 1,
    cancelableFromFrame: 0,
    priority: 10,
    events: [{ frame: 1, kind: "onAudioCue", tag: "npc_voice_blip" }],
    squashStretch: [
      [1, 1],
      [0.97, 1.04],
      [1.02, 0.98],
      [1, 1],
    ],
  },
  quest_alert: {
    id: "quest_alert",
    frames: 4,
    fps: 4,
    loop: true,
    speedScale: 1,
    cancelableFromFrame: 0,
    priority: 20,
    events: [
      { frame: 0, kind: "onVfxFrame", tag: "quest_glint" },
      { frame: 0, kind: "onAudioCue", tag: "quest_ping" },
    ],
    squashStretch: [
      [1.04, 0.96],
      [0.95, 1.06],
      [1.02, 0.98],
      [1, 1],
    ],
  },
};

export const ENEMY_ANIM_CLIPS: Readonly<Record<EnemyAnimClipId, AnimClipSpec<EnemyAnimClipId>>> = {
  idle: {
    id: "idle",
    frames: 3,
    fps: 3.2,
    loop: true,
    speedScale: 1,
    cancelableFromFrame: 0,
    priority: 0,
    events: [],
    squashStretch: [
      [1, 1],
      [1.03, 0.97],
      [0.98, 1.02],
    ],
  },
  move: {
    id: "move",
    frames: 4,
    fps: 7.5,
    loop: true,
    speedScale: 1,
    cancelableFromFrame: 0,
    priority: 10,
    events: [
      { frame: 1, kind: "onFootstep", tag: "enemy_step_l" },
      { frame: 3, kind: "onFootstep", tag: "enemy_step_r" },
    ],
    squashStretch: [
      [1.02, 0.98],
      [0.96, 1.04],
      [1.02, 0.98],
      [0.96, 1.04],
    ],
  },
  windup: {
    id: "windup",
    frames: 3,
    fps: 7.5,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 3,
    activeFrame: 2,
    recoveryFrame: 3,
    priority: 30,
    events: [
      { frame: 0, kind: "onVfxFrame", tag: "telegraph" },
      { frame: 0, kind: "onAudioCue", tag: "telegraph" },
      { frame: 1, kind: "onVfxFrame", tag: "danger_glint" },
    ],
    squashStretch: [
      [1.06, 0.94],
      [1.12, 0.89],
      [1.16, 0.86],
    ],
  },
  attack: {
    id: "attack",
    frames: 2,
    fps: 5.5,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 2,
    activeFrame: 1,
    recoveryFrame: 2,
    priority: 35,
    events: [
      { frame: 0, kind: "onVfxFrame", tag: "danger_glint" },
      { frame: 1, kind: "onVfxFrame", tag: "enemy_slash_smear" },
      { frame: 1, kind: "onHitFrame", tag: "enemy_hit" },
    ],
    squashStretch: [
      [1.14, 0.88],
      [0.9, 1.14],
    ],
  },
  counter_windup: {
    id: "counter_windup",
    frames: 4,
    fps: 6,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 4,
    activeFrame: 2,
    recoveryFrame: 3,
    priority: 45,
    events: [
      { frame: 0, kind: "onVfxFrame", tag: "counter_telegraph" },
      { frame: 0, kind: "onAudioCue", tag: "counter_glint" },
      { frame: 2.5, kind: "onHitFrame", tag: "counter_strike" },
    ],
    squashStretch: [
      [1.08, 0.92],
      [1.15, 0.86],
      [0.92, 1.12],
      [1.02, 0.98],
    ],
  },
  hurt: {
    id: "hurt",
    frames: 3,
    fps: 15,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 2,
    activeFrame: 0,
    recoveryFrame: 1,
    priority: 75,
    events: [{ frame: 0, kind: "onVfxFrame", tag: "hit-spark" }],
    squashStretch: [
      [1.18, 0.84],
      [0.94, 1.07],
      [1, 1],
    ],
  },
  death: {
    id: "death",
    frames: 4,
    fps: 8,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: Number.POSITIVE_INFINITY,
    activeFrame: 1,
    recoveryFrame: 3,
    priority: 100,
    holdOnEnd: true,
    events: [
      { frame: 0, kind: "onAudioCue", tag: "enemy_death" },
      { frame: 1, kind: "onVfxFrame", tag: "disintegrate" },
    ],
    squashStretch: [
      [1.12, 0.88],
      [1.2, 0.8],
      [1.28, 0.65],
      [1.35, 0.45],
    ],
  },
};

export const BOSS_ANIM_CLIPS: Readonly<Record<BossAnimClipId, AnimClipSpec<BossAnimClipId>>> = {
  ...ENEMY_ANIM_CLIPS,
  boss_intro: {
    id: "boss_intro",
    frames: 7,
    fps: 8.5,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 7,
    activeFrame: 3,
    recoveryFrame: 5,
    priority: 85,
    interruptPriority: 100,
    events: [
      { frame: 0, kind: "onVfxFrame", tag: "portal_entrance" },
      { frame: 3, kind: "onAudioCue", tag: "boss_roar" },
      { frame: 4, kind: "onVfxFrame", tag: "ground-slam" },
    ],
    squashStretch: [
      [0.85, 1.18],
      [0.92, 1.08],
      [1.12, 0.88],
      [1.2, 0.82],
      [0.94, 1.08],
      [1.02, 0.98],
      [1, 1],
    ],
  },
  phase_shift: {
    id: "phase_shift",
    frames: 6,
    fps: 6.5,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 6,
    activeFrame: 3,
    recoveryFrame: 4,
    priority: 88,
    interruptPriority: 100,
    events: [
      { frame: 0, kind: "onAudioCue", tag: "phase_charge" },
      { frame: 3, kind: "onVfxFrame", tag: "phase-burst" },
      { frame: 3.1, kind: "onHitFrame", tag: "phase_knockback" },
    ],
    squashStretch: [
      [1.14, 0.88],
      [1.2, 0.83],
      [1.24, 0.8],
      [0.88, 1.16],
      [0.96, 1.05],
      [1, 1],
    ],
  },
  signature: {
    id: "signature",
    frames: 8,
    fps: 8.5,
    loop: false,
    speedScale: 1,
    cancelableFromFrame: 6,
    activeFrame: 3,
    recoveryFrame: 5,
    priority: 55,
    interruptPriority: 85,
    events: [
      { frame: 0, kind: "onVfxFrame", tag: "telegraph" },
      { frame: 0, kind: "onAudioCue", tag: "telegraph" },
      { frame: 1.5, kind: "onVfxFrame", tag: "danger_glint" },
      { frame: 3.2, kind: "onVfxFrame", tag: "signature_burst" },
      { frame: 3.4, kind: "onHitFrame", tag: "signature_hit" },
      { frame: 4, kind: "onAfterimage", tag: "boss_afterimage" },
    ],
    squashStretch: [
      [1.06, 0.94],
      [1.14, 0.88],
      [1.2, 0.83],
      [0.88, 1.15],
      [0.92, 1.1],
      [0.97, 1.03],
      [1.02, 0.98],
      [1, 1],
    ],
  },
};

const DEFAULT_PRIORITY_BY_ID: Readonly<Record<string, number>> = {
  idle: 0,
  sit_rest: 5,
  walk: 10,
  move: 10,
  talk: 10,
  run: 12,
  sprint: 15,
  quest_alert: 20,
  attack_1: 30,
  attack_2: 30,
  windup: 30,
  attack_3: 32,
  attack: 35,
  charge: 35,
  skill_e: 45,
  counter_windup: 45,
  dash: 50,
  signature: 55,
  ult_q: 60,
  hurt: 75,
  boss_intro: 85,
  phase_shift: 88,
  downed: 95,
  revive: 96,
  death: 100,
};

/**
 * Resolves a clip's interruption priority even when custom AnimClipSpec definitions omit `priority`.
 */
export function resolveClipPriority(clip: Pick<AnimClipSpec, "id" | "loop" | "priority">): number {
  if (typeof clip.priority === "number" && Number.isFinite(clip.priority)) {
    return clip.priority;
  }
  const known = DEFAULT_PRIORITY_BY_ID[clip.id];
  if (known !== undefined) return known;
  return clip.loop ? 10 : 30;
}
