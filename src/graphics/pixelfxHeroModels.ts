import { CLASSES } from "../data/classes";
import { ITEMS, RARITY_INFO } from "../data/items";
import { ELEMENT_META, normalizeElement } from "../data/elements";
import type {
  ClassId,
  ElementType,
  EquipSlot,
  EquipVisualShape,
  ItemDef,
  ItemInstance,
} from "../data/types";
import {
  clearFrame,
  createFrame,
  hex,
  mix,
  poseAt,
  posedStyled,
  READY,
} from "../vfx/pixelfx/core/index.js";
import type {
  PixelfxActor,
  PixelfxFrame,
  PixelfxModule,
  PixelfxPosedSprite,
  PixelfxPosedTheme,
} from "../vfx/pixelfxTypes";
import { FxAtlas, type BakedAtlas } from "../vfx/fxAtlas";
import {
  clampFinite,
  createSafeCanvas,
  isCanvasDrawable,
  releaseCanvas,
  safeDrawSubImage,
} from "../vfx/graphicsSafety";
import * as setAuraMod from "../vfx/pixelfx/fx/pixtel/set-aura.js";

type SetAuraTheme = "forest" | "forge" | "eclipse";
const setAuraAtlas = new FxAtlas();

function resolveSetAuraTheme(color: string): SetAuraTheme {
  const lc = color.toLowerCase();
  if (lc === "#4ade80" || lc.includes("4ade")) return "forest";
  if (lc === "#c084fc" || lc.includes("c084")) return "eclipse";
  return "forge";
}

function getSetAuraDrawSpec(
  theme: SetAuraTheme,
  layer: "back" | "front",
  x: number,
  y: number,
  rigScale: number,
  drawScale: number,
  time: number
) {
  const atlas: BakedAtlas = setAuraAtlas.get(`hero-set-aura-${theme}-${layer}`, setAuraMod as PixelfxModule, {
    options: { theme, radius: 22, seed: 17 },
    fps: 20,
    downscale: 1,
    layer,
  });
  const count = Math.max(1, atlas.count);
  const safeTime = Number.isFinite(time) ? time : 0;
  const rawIdx = Math.floor(safeTime * atlas.fps);
  const idx = ((rawIdx % count) + count) % count;
  const gx = (idx % Math.max(1, atlas.cols)) * atlas.fw;
  const gy = Math.floor(idx / Math.max(1, atlas.cols)) * atlas.fh;
  const s = (rigScale / 0.68) * drawScale;
  const dw = Math.max(1, Math.round(atlas.fw * s));
  const dh = Math.max(1, Math.round(atlas.fh * s));
  const dx = Math.round(x - atlas.pivotX * s);
  const dy = Math.round(y - atlas.pivotY * s);
  return { atlas, gx, gy, dw, dh, dx, dy };
}

export type PixelfxHeroAnimState =
  | "idle"
  | "run"
  | "attack"
  | "charge"
  | "dash"
  | "skill_e"
  | "ult_q";

export interface AnimTimingSpec {
  anticipationFrames: readonly [number, number];
  activeFrames: readonly [number, number];
  recoveryFrames: readonly [number, number];
  hitstopMs: readonly [number, number];
  defaultDurationSec: number;
}

/** 60fps reference timing table for Anticipation / Active / Recovery & Hitstop across all 5 classes. */
export const ANIM_TIMING_TABLE: Record<
  "combo_n1_n2" | "combo_n3" | "charge" | "skill_e" | "ult_q",
  AnimTimingSpec
> = {
  combo_n1_n2: {
    anticipationFrames: [2, 3],
    activeFrames: [3, 4],
    recoveryFrames: [3, 5],
    hitstopMs: [0, 0],
    defaultDurationSec: 0.22,
  },
  combo_n3: {
    anticipationFrames: [4, 5],
    activeFrames: [4, 5],
    recoveryFrames: [6, 8],
    hitstopMs: [35, 45],
    defaultDurationSec: 0.34,
  },
  charge: {
    anticipationFrames: [3, 4],
    activeFrames: [4, 6],
    recoveryFrames: [6, 8],
    hitstopMs: [40, 55],
    defaultDurationSec: 0.36,
  },
  skill_e: {
    anticipationFrames: [2, 4],
    activeFrames: [5, 8],
    recoveryFrames: [4, 6],
    hitstopMs: [0, 35],
    defaultDurationSec: 0.34,
  },
  ult_q: {
    anticipationFrames: [8, 12],
    activeFrames: [10, 15],
    recoveryFrames: [8, 10],
    hitstopMs: [60, 75],
    defaultDurationSec: 0.50,
  },
};

export type HeroAttackKind =
  | "punch_1"
  | "punch_2"
  | "punch_3"
  | "uppercut"
  | "slash_1"
  | "slash_2"
  | "cleave"
  | "thrust"
  | "overhead_slam"
  | "halberd_sweep"
  | "iaido_draw"
  | "flurry_1"
  | "flurry_2"
  | "spin"
  | "dual_cross_slash"
  | "chakram_throw"
  | "cast_1"
  | "cast_2"
  | "cast_3"
  | "cast_heavy"
  | "cast_ult"
  | "orb_levitate"
  | "staff_whirl"
  | "shoot"
  | "shoot_heavy"
  | "beam"
  | "recoil_barrage"
  | "storm"
  | "b1_lance_refract"
  | "b1_astrolabe_cast"
  | "b1_chrono_recoil"
  | "bow_quick_shot"
  | "bow_recurve_volley"
  | "bow_long_pierce"
  | "bow_elem_shot"
  | "crossbow_snap"
  | "crossbow_heavy_bolt"
  | "crossbow_repeater"
  | "crossbow_deadeye"
  | "ranger_quickstep"
  | "ranger_chromatic_hunt";

export interface PixelfxHeroDrawOptions {
  classId: ClassId;
  gender?: "male" | "female";
  equipment: Partial<Record<EquipSlot, ItemInstance>>;
  x: number;
  y: number;
  rigScale?: number;
  drawScale?: number;
  walkFrame: number;
  facing: number;
  facingDir?: "down" | "up" | "left" | "right";
  animState?: PixelfxHeroAnimState;
  attackKind?: HeroAttackKind;
  attackProgress?: number;
  comboStep?: 1 | 2 | 3;
  skillRecast?: boolean;
  sprinting?: boolean;
  strafeDir?: -1 | 0 | 1;
  turnFlash?: boolean;
  huntActive?: boolean;
  attackElement?: ElementType | null;
  aimAngle?: number;
  dashAngle?: number;
  shieldGuard?: boolean;
  hitFlash?: boolean;
  bleached?: boolean;
  silhouette?: boolean;
  silhouetteColor?: string;
  time?: number;
  chargePct?: number;
  aegisActive?: boolean;
  buffActive?: boolean;
  setAuraColor?: string | null;
  // v4.4.7 Class Signature Live Visual Telemetry (all optional for full showcase/back-compat)
  /** Prism Knight: 0..5 Quang Năng stacks lighting up crystal pips along the shield rim. */
  prismStacks?: number;
  /** Chroma Mage: next cast element coloring staff tip & active orbiting back orb. */
  mageNextElement?: ElementType;
  /** Bit Rogue: highlights twin blade edges with [Void] glow when next hit is crit-empowered. */
  rogueCritEmpowered?: boolean;
  /** Bit Rogue: brief post-dash 1px micro-glitch pulse. */
  roguePostDashGlitch?: boolean;
  /** Pixel Tinker: screen-space offset from hero feet (x,y) to nearby Turret for electric tether arc. */
  tinkerTurretTether?: { dx: number; dy: number; overclocked?: boolean } | null;
  /** Chroma Ranger: 0..6 Precision / Weak Point stacks empowering wind swirl & glowing circlet feather. */
  rangerPrecisionStacks?: number;
  /** Chroma Ranger: Chromatic Hunt / Quickstep empowered wind glow. */
  rangerWindEmpowered?: boolean;
}

export interface BakedPixelfxHero {
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  colorCanvas: HTMLCanvasElement;
  lightCanvas: HTMLCanvasElement;
  /** Lazily allocated only when bleached state is actually rendered. */
  readonly bleachedCanvas: HTMLCanvasElement;
  /** Lazily allocated only when hitFlash / silhouette / dash tint actually needs it. */
  readonly whiteCanvas: HTMLCanvasElement;
  /** Non-allocating inspection helpers for cache telemetry & tests. */
  hasWhiteCanvas(): boolean;
  hasBleachedCanvas(): boolean;
  /** Cached per-color tinted canvases (eliminates 2x per-frame silCv source-in re-tinting on dash!). */
  getTintedCanvas(colorHex: string): HTMLCanvasElement;
  getTintedCount(): number;
  /** Releases all allocated backing canvases cleanly on LRU eviction. */
  dispose?(): void;
  actor: PixelfxActor;
}

type PoseRecord = Record<string, number | string | boolean | undefined>;
type PoseKey = [number, PoseRecord] | [number, PoseRecord, "in" | "out" | "line" | "snap"];

const posedFn = posedStyled as unknown as (
  pose: PoseRecord,
  theme?: PixelfxPosedTheme,
  scale?: number
) => PixelfxPosedSprite;

const poseAtFn = poseAt as unknown as (track: PoseKey[], t: number) => PoseRecord;
const READY_POSE = READY as unknown as PoseRecord;

function computeLocalPitch(aimAngle: number | undefined): number {
  if (aimAngle === undefined) return 0;
  const raw = Math.atan2(Math.sin(aimAngle), Math.abs(Math.cos(aimAngle)));
  if (raw < -0.35) return -0.42;
  if (raw > 0.35) return 0.42;
  return 0;
}

const INK_DEFAULT = hex("#0e0c18") >>> 0;
const SEAM_DEFAULT = hex("#222436") >>> 0;
const SKIN_RAMP = ["#ffe0c4", "#f0b98e", "#c98b63", "#8f5940"].map((c) => hex(c) >>> 0);
const NOVICE_BOOTS_RAMP = ["#9c7352", "#785338", "#573924", "#362214"].map((c) => hex(c) >>> 0);
const HERO_HEADGEAR_BY_SHAPE: Partial<
  Record<EquipVisualShape, NonNullable<PixelfxPosedTheme["headgear"]>>
> = {
  hood: "gear_hood",
  visor: "gear_visor",
  crest: "gear_crest",
  crown: "gear_crown",
  halo: "gear_halo",
};
const ACCESSORY_PIXELS: Record<"ring_orb" | "chip_orb" | "halo_orb", string[]> = {
  ring_orb: ["..xxx..", ".xpppx.", "xp...px", "xp...px", "xp...px", ".xpppx.", "..xxx.."],
  halo_orb: ["..xxx..", ".xpppx.", "xp...px", "xp.a.px", "xp...px", ".xpppx.", "..xxx.."],
  chip_orb: ["xxxxxxx", "xpppppx", "xppappx", "xpapapx", "xppappx", "xpppppx", "xxxxxxx"],
};

const ACCESSORY_SPRITE_CACHE = new Map<string, HTMLCanvasElement>();
const MAX_ACCESSORY_SPRITE_CACHE = 96;

function getOrBakeAccessorySprite(
  shape: "ring_orb" | "chip_orb" | "halo_orb",
  primaryHex: string,
  accentHex: string
): HTMLCanvasElement {
  const key = `${shape}|${primaryHex}|${accentHex}`;
  const cached = ACCESSORY_SPRITE_CACHE.get(key);
  if (cached) {
    // True LRU recency bump
    ACCESSORY_SPRITE_CACHE.delete(key);
    ACCESSORY_SPRITE_CACHE.set(key, cached);
    return cached;
  }
  if (ACCESSORY_SPRITE_CACHE.size >= MAX_ACCESSORY_SPRITE_CACHE) {
    const oldest = ACCESSORY_SPRITE_CACHE.keys().next().value;
    if (oldest !== undefined) {
      releaseCanvas(ACCESSORY_SPRITE_CACHE.get(oldest));
      ACCESSORY_SPRITE_CACHE.delete(oldest);
    }
  }
  const [cv, cctx] = makeCanvas(7, 7);
  if (cctx) {
    const pattern = ACCESSORY_PIXELS[shape];
    for (let py = 0; py < 7; py++) {
      const row = pattern[py];
      for (let px = 0; px < 7; px++) {
        const cell = row[px];
        if (cell === ".") continue;
        cctx.fillStyle = cell === "x" ? "#100c18" : cell === "a" ? accentHex : primaryHex;
        cctx.fillRect(px, py, 1, 1);
      }
    }
  }
  ACCESSORY_SPRITE_CACHE.set(key, cv);
  return cv;
}

type HeroGearShapeBySlot = {
  weapon: Extract<
    EquipVisualShape,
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
  >;
  helmet: Extract<EquipVisualShape, "hood" | "visor" | "crest" | "crown" | "halo">;
  armor: Extract<EquipVisualShape, "tunic" | "mail" | "plate" | "aegis" | "mantle" | "leather">;
  boots: Extract<EquipVisualShape, "greaves" | "treads" | "void_step" | "strider">;
  accessory: Extract<EquipVisualShape, "ring_orb" | "chip_orb" | "halo_orb">;
};

const HERO_GEAR_SHAPES: { [K in keyof HeroGearShapeBySlot]: readonly HeroGearShapeBySlot[K][] } = {
  weapon: [
    "blade",
    "greatsword",
    "halberd",
    "staff",
    "daggers",
    "carbine",
    "sovereign",
    "shortbow",
    "longbow",
    "recurve_bow",
    "elemental_bow",
    "light_crossbow",
    "heavy_crossbow",
    "repeating_crossbow",
    "precision_crossbow",
  ],
  helmet: ["hood", "visor", "crest", "crown", "halo"],
  armor: ["tunic", "mail", "plate", "aegis", "mantle", "leather"],
  boots: ["greaves", "treads", "void_step", "strider"],
  accessory: ["ring_orb", "chip_orb", "halo_orb"],
};

export function resolveHeroGearShape(
  slot: "helmet",
  shape?: EquipVisualShape
): HeroGearShapeBySlot["helmet"] | undefined;
export function resolveHeroGearShape(
  slot: "armor",
  shape?: EquipVisualShape
): HeroGearShapeBySlot["armor"] | undefined;
export function resolveHeroGearShape(
  slot: "boots",
  shape?: EquipVisualShape
): HeroGearShapeBySlot["boots"] | undefined;
export function resolveHeroGearShape(
  slot: "accessory",
  shape?: EquipVisualShape
): HeroGearShapeBySlot["accessory"] | undefined;
export function resolveHeroGearShape(
  slot: "weapon",
  shape?: EquipVisualShape
): HeroGearShapeBySlot["weapon"] | undefined;
export function resolveHeroGearShape<K extends keyof HeroGearShapeBySlot>(
  slot: K,
  shape?: EquipVisualShape
): HeroGearShapeBySlot[K] | undefined {
  const allowed: readonly EquipVisualShape[] = HERO_GEAR_SHAPES[slot];
  return shape && allowed.includes(shape) ? (shape as HeroGearShapeBySlot[K]) : undefined;
}

function rampFromHex(baseHex: string, darkHex = "#111322", hiHex = "#ffffff"): number[] {
  const b = hex(baseHex) >>> 0;
  const d = hex(darkHex) >>> 0;
  const h = hex(hiHex) >>> 0;
  return [
    mix(b, h, 0.42) >>> 0,
    b,
    mix(b, d, 0.38) >>> 0,
    mix(b, d, 0.68) >>> 0,
  ];
}

function rampList(list: [string, string, string, string]): number[] {
  return list.map((c) => hex(c) >>> 0);
}

interface ClassVisualPreset {
  headgear: PixelfxPosedTheme["headgear"];
  backAccessory: PixelfxPosedTheme["backAccessory"];
  shieldedByWeapon: boolean;
  hairRamp: number[];
  noviceTunic: number[];
  noviceCore: number[];
  armorRamp: number[];
  armorCore: number[];
  cloakRamp: number[];
  shieldRamp: number[];
  eyeHex: string;
  markHex: string;
  noviceEyeHex: string;
}

const CLASS_VISUAL_PRESETS: Record<ClassId, ClassVisualPreset> = {
  prism_knight: {
    headgear: "plume_helm",
    backAccessory: "cape",
    shieldedByWeapon: true,
    hairRamp: rampList(["#8ceeff", "#48b6e6", "#2a70a6", "#193e66"]),
    noviceTunic: rampList(["#b8c6de", "#7e8fb0", "#51607d", "#333d54"]),
    noviceCore: rampList(["#7d8ca8", "#566480", "#3a4559", "#242c3b"]),
    armorRamp: rampList(["#ffffff", "#b8daf8", "#5b9be0", "#2f579e"]),
    armorCore: rampList(["#637ea6", "#42587a", "#2b3a54", "#1b2538"]),
    cloakRamp: rampList(["#7af4ff", "#30a6e8", "#1c5eb8", "#103275"]),
    shieldRamp: rampList(["#ffffff", "#66eeff", "#268bd6", "#164882"]),
    eyeHex: "#7af8ff",
    markHex: "#5ef2ff",
    noviceEyeHex: "#263147",
  },
  chroma_mage: {
    headgear: "wizard_hat",
    backAccessory: "chroma_halo",
    shieldedByWeapon: false,
    hairRamp: rampList(["#fff2ff", "#e8a8ff", "#ab66cf", "#6b388c"]),
    noviceTunic: rampList(["#e6d0fa", "#a882d4", "#6e4e99", "#462f69"]),
    noviceCore: rampList(["#8a6eb5", "#604885", "#433163", "#2b1d42"]),
    armorRamp: rampList(["#ff9ef2", "#d848ba", "#8e248a", "#4e1454"]),
    armorCore: rampList(["#704494", "#4d2b6b", "#331c4a", "#1f0e30"]),
    cloakRamp: rampList(["#ffeb8a", "#e68af0", "#9132bd", "#4e1578"]),
    shieldRamp: rampList(["#ffe066", "#d848ba", "#7c1fa0", "#42105e"]),
    eyeHex: "#ffee66",
    markHex: "#ff7ae2",
    noviceEyeHex: "#552c7a",
  },
  bit_rogue: {
    headgear: "assassin_hood",
    backAccessory: "scarf",
    shieldedByWeapon: false,
    hairRamp: rampList(["#ff92ac", "#e03866", "#8c1b3e", "#4f0c24"]),
    noviceTunic: rampList(["#807994", "#554e69", "#373147", "#211d2e"]),
    noviceCore: rampList(["#605875", "#413a52", "#2b2638", "#1b1724"]),
    armorRamp: rampList(["#6f779c", "#424663", "#27293d", "#161724"]),
    armorCore: rampList(["#ff5986", "#c42152", "#751232", "#42091c"]),
    cloakRamp: rampList(["#ff6b93", "#e62458", "#8f133b", "#4f0821"]),
    shieldRamp: rampList(["#66f7ff", "#21b8cf", "#156d82", "#0c3d4c"]),
    eyeHex: "#ff3366",
    markHex: "#38f2ff",
    noviceEyeHex: "#421526",
  },
  pixel_tinker: {
    headgear: "tinker_goggles",
    backAccessory: "volt_pack",
    shieldedByWeapon: false,
    hairRamp: rampList(["#ffd48a", "#d49144", "#8c531e", "#542e0c"]),
    noviceTunic: rampList(["#9fd4b3", "#5da37a", "#3a6e51", "#224532"]),
    noviceCore: rampList(["#8f7b62", "#665440", "#453728", "#2b2218"]),
    armorRamp: rampList(["#9effc8", "#3fd482", "#208c54", "#114f31"]),
    armorCore: rampList(["#ffd970", "#bd862a", "#785016", "#472d0a"]),
    cloakRamp: rampList(["#ffee7a", "#44ee88", "#20995c", "#115435"]),
    shieldRamp: rampList(["#ffe066", "#44ee88", "#1f8c54", "#0e472b"]),
    eyeHex: "#ffe066",
    markHex: "#44ee88",
    noviceEyeHex: "#214030",
  },
  chroma_ranger: {
    headgear: "ranger_circlet",
    backAccessory: "quiver_cloak",
    shieldedByWeapon: false,
    hairRamp: rampList(["#d8ffbf", "#8de683", "#4ca34b", "#295e2c"]),
    noviceTunic: rampList(["#b0deb6", "#6da877", "#44734d", "#28472e"]),
    noviceCore: rampList(["#8a7052", "#5e4a33", "#3d2f20", "#261c12"]),
    armorRamp: rampList(["#9cffca", "#38e89e", "#1d9462", "#0e5437"]),
    armorCore: rampList(["#ffe680", "#cfa236", "#87631a", "#4a330a"]),
    cloakRamp: rampList(["#96ffd6", "#29c484", "#177850", "#0b422c"]),
    shieldRamp: rampList(["#ffe066", "#38e89e", "#198055", "#0c422b"]),
    eyeHex: "#ffe066",
    markHex: "#38e89e",
    noviceEyeHex: "#1c3826",
  },
};

export function getClassSilhouetteProfile(classId: ClassId): {
  headgear: PixelfxPosedTheme["headgear"];
  backAccessory: PixelfxPosedTheme["backAccessory"];
} {
  const p = CLASS_VISUAL_PRESETS[classId];
  return { headgear: p.headgear, backAccessory: p.backAccessory };
}

function isBowWeapon(w?: string): boolean {
  return w === "bow" || w === "shortbow" || w === "longbow" || w === "recurve_bow" || w === "elemental_bow";
}

function isCrossbowWeapon(w?: string): boolean {
  return (
    w === "crossbow" ||
    w === "heavy_crossbow" ||
    w === "repeating_crossbow" ||
    w === "precision_crossbow"
  );
}

function isGunWeapon(w?: string): boolean {
  return (
    w === "pistol" ||
    w === "pulse_carbine" ||
    w === "launcher" ||
    w === "rail_cannon" ||
    w === "b1_chrono_disruptor"
  );
}

function isStaffWeapon(w?: string): boolean {
  return (
    w === "staff" ||
    w === "runic_staff" ||
    w === "astral_staff" ||
    w === "grimoire_staff" ||
    w === "b1_tempest_astrolabe"
  );
}

function isTwoHandedMelee(w?: string): boolean {
  return (
    w === "greatsword" ||
    w === "prism_blade" ||
    w === "null_sever" ||
    w === "greataxe" ||
    w === "axe" ||
    w === "halberd" ||
    w === "hammer" ||
    w === "scythe" ||
    w === "spear" ||
    w === "b1_refract_lance"
  );
}

function isDualDaggerWeapon(w?: string): boolean {
  return w === "dagger" || w === "twin_quantum";
}

function mapWeaponToRig(
  def: ItemDef | undefined,
  inst: ItemInstance | undefined,
  classId: ClassId
): {
  weapon?: string;
  offWeapon?: string;
  weaponColors?: Record<string, number>;
  glowColor: number;
  weaponTier: number;
  weaponCursed: boolean;
} {
  if (!def) {
    return {
      glowColor: hex(CLASSES.find((c) => c.id === classId)?.accent ?? "#ffffff") >>> 0,
      weaponTier: 1,
      weaponCursed: false,
    };
  }

  const shape = def.visualStyle?.shape;
  const kind = def.iconKind;
  const tier = def.tier ?? 1;
  const rSub = def.rangerSpec?.subtype ?? shape;

  let weapon = "sword";
  let offWeapon: string | undefined;

  if (def.id === "hid_boss_eraser_edge" || def.id === "exo_wpn_blood_greatsword") {
    weapon = "null_sever";
  } else if (
    def.id === "wp_starfall_blade" ||
    def.id === "hid_craft_prism_blade" ||
    def.id === "wpn_chroma_sovereign" ||
    def.id === "sea_wpn_spring_katana"
  ) {
    weapon = "prism_blade";
  } else if (def.id === "wp_eclipse_reaver" || def.id === "wpn_void_scythe") {
    weapon = "scythe";
  } else if (def.id === "wpn_warden_cleaver") {
    weapon = "greataxe";
  } else if (def.id === "exo_wpn_thunder_halberd") {
    weapon = "halberd";
  } else if (def.id === "wp_forge_hammer" || def.id === "wpn_quake_maul") {
    weapon = "hammer";
  } else if (
    def.id === "wp_spark_staff" ||
    def.id === "hid_craft_nebula_staff" ||
    def.id === "wpn_astral_scepter" ||
    def.id === "wpn_chroma_scepter" ||
    def.id === "exo_wpn_blackhole_orb" ||
    def.id === "exo_wpn_phoenix_rod" ||
    def.id === "sea_wpn_winter_staff"
  ) {
    weapon = "astral_staff";
  } else if (
    def.id === "wp_briar_dagger" ||
    def.id === "hid_craft_eclipse_fangs" ||
    def.id === "wpn_quantum_blades" ||
    def.id === "wpn_magma_fangs" ||
    def.id === "exo_wpn_phantom_boomerang" ||
    def.id === "exo_wpn_venom_claws" ||
    def.id === "sea_wpn_summer_blades"
  ) {
    weapon = def.id === "wp_briar_dagger" ? "dagger" : "twin_quantum";
    offWeapon = def.id === "wp_briar_dagger" ? "dagger" : "twin_quantum";
  } else if (
    def.id === "hid_craft_nova_railgun" ||
    def.id === "wpn_singularity_cannon" ||
    def.id === "wpn_thermal_repeater" ||
    def.id === "exo_wpn_tesla_coilgun" ||
    def.id === "exo_wpn_rocket_barrage" ||
    def.id === "sea_wpn_eclipse_cannon"
  ) {
    weapon = "rail_cannon";
  } else if (def.id === "b1_wpn_refract_lance") {
    weapon = "b1_refract_lance";
  } else if (def.id === "b1_wpn_tempest_astrolabe") {
    weapon = "b1_tempest_astrolabe";
  } else if (def.id === "b1_wpn_chrono_disruptor") {
    weapon = "b1_chrono_disruptor";
  } else if (rSub === "precision_crossbow") {
    weapon = "precision_crossbow";
  } else if (rSub === "heavy_crossbow") {
    weapon = "heavy_crossbow";
  } else if (rSub === "repeating_crossbow") {
    weapon = "repeating_crossbow";
  } else if (kind === "crossbow" || rSub === "light_crossbow") {
    weapon = "crossbow";
  } else if (rSub === "elemental_bow") {
    weapon = "elemental_bow";
  } else if (rSub === "recurve_bow") {
    weapon = "recurve_bow";
  } else if (rSub === "longbow") {
    weapon = "longbow";
  } else if (rSub === "shortbow") {
    weapon = "shortbow";
  } else if (kind === "bow") {
    weapon = "bow";
  } else if (kind === "book") {
    weapon = "grimoire_staff";
  } else if (kind === "dagger" || shape === "daggers") {
    weapon = tier >= 3 ? "twin_quantum" : "dagger";
    offWeapon = weapon;
  } else if (kind === "staff" || kind === "totem" || shape === "staff") {
    weapon = tier >= 4 ? "astral_staff" : tier === 3 ? "runic_staff" : "staff";
  } else if (kind === "gun" || shape === "carbine") {
    weapon = tier >= 5 ? "rail_cannon" : tier === 4 ? "launcher" : tier >= 2 ? "pulse_carbine" : "pistol";
  } else if (shape === "halberd") {
    weapon = "halberd";
  } else if (kind === "axe") {
    weapon = tier >= 4 || shape === "sovereign" ? "greataxe" : "axe";
  } else if (shape === "sovereign" || tier >= 5) {
    weapon = "prism_blade";
  } else if (shape === "greatsword" || tier >= 3) {
    weapon = "greatsword";
  }

  // Wire BOTH +5 infusedElement AND def.innateElement (158 weapons!) + rangerSpec.element + cursed rarity!
  const infusedEl =
    inst && inst.enhanceLevel >= 5 && inst.infusedElement
      ? normalizeElement(inst.infusedElement)
      : null;
  const innateEl = def.innateElement
    ? normalizeElement(def.innateElement)
    : def.rangerSpec?.element
      ? normalizeElement(def.rangerSpec.element)
      : null;
  const activeEl = infusedEl ?? innateEl;
  const isCursed = def.rarity === "cursed";

  const elemHex = activeEl
    ? ELEMENT_META[activeEl].color
    : isCursed
      ? "#ff2a6d"
      : def.accentColor ?? RARITY_INFO[def.rarity].color;

  const baseHex = def.visualStyle?.primary ?? def.visualColor ?? RARITY_INFO[def.rarity].color;
  const rawBU = hex(baseHex) >>> 0;
  const eU = hex(elemHex) >>> 0;
  const wU = hex("#ffffff") >>> 0;
  const cursedCrim = hex("#ff2a6d") >>> 0;
  const cursedDark = hex("#1b0816") >>> 0;
  const bU = isCursed ? (mix(rawBU, cursedDark, 0.36) >>> 0) : rawBU;
  const glowU = isCursed ? (mix(eU, cursedCrim, 0.55) >>> 0) : eU;

  const weaponColors: Record<string, number> = {
    hi: mix(glowU, wU, isCursed ? 0.42 : 0.55) >>> 0,
    a: mix(bU, isCursed ? cursedCrim : wU, isCursed ? 0.22 : 0.25) >>> 0,
    b: bU,
    d: mix(bU, hex(isCursed ? "#120410" : "#161524") >>> 0, 0.45) >>> 0,
    gold: glowU,
    goldD: mix(glowU, hex(isCursed ? "#28051a" : "#2a1b10") >>> 0, 0.45) >>> 0,
  };

  if (
    isStaffWeapon(weapon) ||
    isBowWeapon(weapon) ||
    weapon === "halberd" ||
    weapon === "axe" ||
    weapon === "greataxe" ||
    weapon === "hammer" ||
    weapon === "spear"
  ) {
    weaponColors.wood = mix(bU, hex("#5e3c24") >>> 0, 0.4) >>> 0;
    weaponColors.woodD = mix(weaponColors.wood, hex("#180e08") >>> 0, 0.55) >>> 0;
  } else if (
    weapon === "pulse_carbine" ||
    weapon === "launcher" ||
    weapon === "rail_cannon" ||
    weapon === "b1_chrono_disruptor"
  ) {
    weaponColors.olive = bU;
    weaponColors.oliveA = mix(bU, wU, 0.35) >>> 0;
    weaponColors.oliveD = mix(bU, hex("#101418") >>> 0, 0.5) >>> 0;
  }

  return {
    weapon,
    offWeapon,
    weaponColors,
    glowColor: glowU,
    weaponTier: tier,
    weaponCursed: isCursed,
  };
}

interface StrideLegSample {
  ffx: number;
  ffy: number;
  fbx: number;
  fby: number;
  crouch: number;
  lean: number;
  y?: number;
  armShift: number;
  toeF?: boolean;
  toeB?: boolean;
}

/**
 * Class-specific 4-phase run/sprint stride tables.
 * Shared by both normal locomotion ("run" / sprinting) and Upper/Lower Body Split (Strafe & Kite).
 */
function getClassStrideSample(classId: ClassId, wf: number, sprinting: boolean): StrideLegSample {
  const sLean = sprinting ? 3.5 : 0;
  if (classId === "prism_knight") {
    // Short heavy grounded steps, lowered center of mass; sprint hugs shield tight with strong lean
    const base = [
      { crouch: 2.2, lean: 2.4 + sLean, ffx: sprinting ? 6 : 4, ffy: -3.2, fbx: sprinting ? -6 : -4, fby: -2.8, armShift: 2 },
      { crouch: 3.1, lean: 2.8 + sLean, ffx: 1, ffy: -4.2, fbx: 1, fby: -2.4, armShift: 0 },
      { crouch: 2.2, lean: 2.4 + sLean, ffx: sprinting ? -6 : -4, ffy: -2.8, fbx: sprinting ? 6 : 4, fby: -3.2, armShift: -2 },
      { crouch: 3.1, lean: 2.8 + sLean, ffx: -1, ffy: -2.4, fbx: -1, fby: -4.2, armShift: 0 },
    ][wf];
    return { ...base, toeB: sprinting && (wf === 0 || wf === 2) };
  }
  if (classId === "chroma_mage") {
    // Levitation Hover Glide (2-3px off ground with swept-back ankles; sprint leans further forward!)
    const hoverY = sprinting ? -1.4 : -0.4;
    const mageCrouch = [-3.0, -3.8, -3.3, -2.7][wf];
    const mageLean = [3.6, 4.4, 4.0, 3.4][wf] + sLean;
    const armShift = [1, 0, -1, 0][wf];
    return {
      crouch: mageCrouch,
      lean: mageLean,
      y: hoverY,
      ffx: -2,
      ffy: -9.5,
      fbx: -7,
      fby: -10.5,
      armShift,
      toeF: true,
      toeB: true,
    };
  }
  if (classId === "bit_rogue") {
    // Deep shinobi forward crouch, longest agile stride & sharpest sprint lean
    const reach = sprinting ? 10 : 8;
    const base = [
      { crouch: sprinting ? 6.0 : 4.6, lean: 5.0 + sLean, ffx: reach, ffy: -3.8, fbx: -reach, fby: -3.0, armShift: 3, toeB: true },
      { crouch: sprinting ? 6.8 : 5.4, lean: 5.5 + sLean, ffx: 2, ffy: -5.2, fbx: 1, fby: -2.4, armShift: 0 },
      { crouch: sprinting ? 6.0 : 4.6, lean: 5.0 + sLean, ffx: -reach, ffy: -3.0, fbx: reach, fby: -3.8, armShift: -3, toeB: true },
      { crouch: sprinting ? 6.8 : 5.4, lean: 5.5 + sLean, ffx: -1, ffy: -2.4, fbx: -2, fby: -5.2, armShift: 0 },
    ][wf];
    return base;
  }
  if (classId === "chroma_ranger") {
    // Light bouncy orb-walk stride, agile spring on alternating frames
    const reach = sprinting ? 8 : 6;
    const bounce = sprinting ? -2.0 : -1.4;
    const base = [
      { crouch: 1.4, lean: 2.6 + sLean, y: 0, ffx: reach, ffy: -3.8, fbx: -reach, fby: -3.2, armShift: 2, toeB: sprinting },
      { crouch: 0.8, lean: 3.2 + sLean, y: bounce, ffx: 1, ffy: -5.2, fbx: 0, fby: -2.6, armShift: 0, toeF: true },
      { crouch: 1.4, lean: 2.6 + sLean, y: 0, ffx: -reach, ffy: -3.2, fbx: reach, fby: -3.8, armShift: -2, toeB: sprinting },
      { crouch: 0.8, lean: 3.2 + sLean, y: bounce, ffx: 0, ffy: -2.6, fbx: -1, fby: -5.2, armShift: 0, toeF: true },
    ][wf];
    return base;
  }
  // pixel_tinker: steady stride with counter-phase pack bob & locked aim torso
  const reach = sprinting ? 7 : 5;
  return [
    { crouch: 1.8, lean: 2.2 + sLean, ffx: reach, ffy: -3.4, fbx: -reach, fby: -3.0, armShift: 2 },
    { crouch: 2.8, lean: 2.6 + sLean, ffx: 1, ffy: -4.6, fbx: 1, fby: -2.5, armShift: 0 },
    { crouch: 1.8, lean: 2.2 + sLean, ffx: -reach, ffy: -3.0, fbx: reach, fby: -3.4, armShift: -2 },
    { crouch: 2.8, lean: 2.6 + sLean, ffx: -1, ffy: -2.5, fbx: -1, fby: -4.6, armShift: 0 },
  ][wf];
}

/**
 * Upper/Lower Body Split (Strafe & Kite):
 * Injects animated lower-body leg stride (forward when strafeDir=1, reversed backpedal when strafeDir=-1)
 * onto an attacking/charging/skill pose while keeping torso, shoulders, and weapon locked onto cursor aim!
 */
function applyStrafeLegs(
  pose: PoseRecord,
  classId: ClassId,
  frameIdx: number,
  strafeDir: -1 | 0 | 1,
  sprinting: boolean
): PoseRecord {
  if (strafeDir === 0) return pose;
  const wf = ((frameIdx % 4) + 4) % 4;
  const legIdx = strafeDir < 0 ? ((3 - wf) + 4) % 4 : wf;
  const stride = getClassStrideSample(classId, legIdx, sprinting);
  const backScale = strafeDir < 0 ? 0.85 : 1.0;
  const out: PoseRecord = {
    ...pose,
    ffx: Math.round(stride.ffx * backScale * 10) / 10,
    ffy: stride.ffy,
    fbx: Math.round(stride.fbx * backScale * 10) / 10,
    fby: stride.fby,
  };
  if (stride.toeF) out.toeF = true;
  else delete out.toeF;
  if (stride.toeB || strafeDir < 0) out.toeB = true;
  else delete out.toeB;
  if (classId === "chroma_mage") {
    out.y = Math.min(typeof pose.y === "number" ? pose.y : 0, -2.4);
  } else if (classId === "chroma_ranger" && typeof stride.y === "number" && typeof pose.y !== "number") {
    out.y = stride.y * 0.6;
  }
  return out;
}

function buildAttackPose(
  base: PoseRecord,
  classId: ClassId,
  attackKind: HeroAttackKind,
  phase: number,
  pitch: number,
  hasWeapon: boolean,
  weaponName: string | undefined,
  comboStep: 1 | 2 | 3
): PoseRecord {
  // 8-phase quantized sampling for crisp Anticipation -> Active -> Recovery beats
  const u = (phase + 0.5) / 8;

  if (attackKind === "storm") {
    return {
      ...base,
      crouch: 5,
      lean: 4,
      yaw: -(phase / 8) * Math.PI * 2,
      fx: 21,
      fy: -21,
      sa: 0.05,
      bx: -9,
      by: -23,
      ffx: 11,
      fbx: -11,
      two: hasWeapon && isTwoHandedMelee(weaponName),
    };
  }

  let track: PoseKey[];
  let forceTwo = false;

  switch (attackKind) {
    case "punch_1":
      track = [
        [0, { ...READY_POSE, crouch: 3, lean: 1, fx: 2, fy: -18, bx: 9, by: -20, armsFront: true, ffx: 8, fbx: -7 }],
        [0.22, { ...READY_POSE, crouch: 3, lean: 5, fx: 21, fy: -23 + pitch * 7, bx: 2, by: -19, twist: 2, armsFront: true, ffx: 10, fbx: -8 }],
        [0.55, { ...READY_POSE, crouch: 3, lean: 4, fx: 20, fy: -23 + pitch * 7, bx: 3, by: -19, twist: 2, armsFront: true, ffx: 10, fbx: -8 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, fx: 7, fy: -18, bx: 10, by: -19, armsFront: true, ffx: 7, fbx: -7 }],
      ];
      break;
    case "punch_2":
      track = [
        [0, { ...READY_POSE, crouch: 4, lean: 2, fx: 6, fy: -19, bx: -1, by: -20, armsFront: true, ffx: 8, fbx: -7 }],
        [0.22, { ...READY_POSE, crouch: 4, lean: 6, fx: -3, fy: -20, bx: 22, by: -22 + pitch * 7, twist: 4, armsFront: true, ffx: 11, fbx: -9 }],
        [0.55, { ...READY_POSE, crouch: 4, lean: 5, fx: -2, fy: -20, bx: 21, by: -22 + pitch * 7, twist: 4, armsFront: true, ffx: 11, fbx: -9 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, fx: 7, fy: -18, bx: 10, by: -19, armsFront: true, ffx: 7, fbx: -7 }],
      ];
      break;
    case "punch_3":
      track = [
        [0, { ...READY_POSE, crouch: 6, lean: -3, fx: -5, fy: -18, bx: 6, by: -19, armsFront: true, ffx: 8, fbx: -8 }],
        [0.22, { ...READY_POSE, crouch: 6.5, lean: -4, fx: -7, fy: -19, bx: 5, by: -19, armsFront: true, ffx: 8, fbx: -9 }],
        [0.34, { ...READY_POSE, crouch: 5, lean: 8, fx: 23, fy: -24 + pitch * 6, bx: -9, by: -22, twist: 5, armsFront: true, ffx: 13, fbx: -10, toeB: true }],
        [0.64, { ...READY_POSE, crouch: 5, lean: 7, fx: 22, fy: -24 + pitch * 6, bx: -8, by: -22, twist: 4, armsFront: true, ffx: 13, fbx: -10, toeB: true }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 2, fx: 8, fy: -18, bx: 10, by: -19, armsFront: true, ffx: 7, fbx: -7 }],
      ];
      break;
    case "uppercut":
      track = [
        [0, { ...READY_POSE, crouch: 7, lean: 3, fx: 8, fy: -15, bx: 4, by: -17, armsFront: true, ffx: 9, fbx: -8 }],
        [0.26, { ...READY_POSE, crouch: -2, y: -3, lean: 4, fx: 16, fy: -38, bx: -7, by: -19, armsFront: true, ffx: 8, fbx: -6, toeF: true }],
        [0.62, { ...READY_POSE, crouch: -1, y: -2, lean: 3, fx: 16, fy: -37, bx: -6, by: -19, armsFront: true, ffx: 8, fbx: -6 }],
        [1.0, { ...READY_POSE, crouch: 3, y: 0, lean: 1, fx: 8, fy: -18, bx: 10, by: -19, armsFront: true, ffx: 7, fbx: -7 }],
      ];
      break;
    case "slash_1":
      // Knight N1: Right-to-left crisp horizontal slash with gold-white smear arc
      track = [
        [0, { ...READY_POSE, x: -1, crouch: 2.5, lean: 1, twist: -3, fx: 15, fy: -34, sa: -1.45 + pitch * 0.4, bx: 9, by: -22, ffx: 10, fbx: -9 }],
        [0.22, { ...READY_POSE, x: 2, crouch: 5, lean: 6, twist: 5, fx: 21, fy: -21 + pitch * 4, sa: 0.62 + pitch * 0.5, bx: -6, by: -23, ffx: 13, fbx: -10, toeB: true }],
        [0.56, { ...READY_POSE, x: 2, crouch: 5.5, lean: 5, twist: 4, fx: 20, fy: -20 + pitch * 4, sa: 0.68 + pitch * 0.5, bx: -5, by: -23, ffx: 13, fbx: -10, toeB: true }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, twist: 0, fx: 12, fy: -20, sa: -0.35 + pitch * 0.4, bx: 8, by: -20, ffx: 8, fbx: -7 }],
      ];
      break;
    case "slash_2":
      // Knight N2: Reverse upward slash from low-left opening shoulder & twisting hip
      track = [
        [0, { ...READY_POSE, crouch: 5.5, lean: 3, twist: 4, fx: 14, fy: -16, sa: 0.95, bx: -6, by: -22, ffx: 11, fbx: -9 }],
        [0.24, { ...READY_POSE, crouch: 3, lean: 5, twist: -3, fx: 22, fy: -27 + pitch * 4, sa: 0.05 + pitch * 0.5, bx: 7, by: -22, ffx: 13, fbx: -10, toeB: true }],
        [0.54, { ...READY_POSE, crouch: 1, lean: 6, twist: -6, fx: 19, fy: -38 + pitch * 4, sa: -1.18 + pitch * 0.4, bx: 11, by: -21, ffx: 13, fbx: -8 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 2, twist: 0, fx: 13, fy: -21, sa: -0.6, bx: 9, by: -20, ffx: 8, fbx: -7 }],
      ];
      break;
    case "cleave":
      // Knight N3 Finisher: Anticipation coil -> front-foot stomp & heavy shield + blade ground slam!
      forceTwo = hasWeapon && classId !== "prism_knight";
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 2, lean: -3.5, fx: 0, fy: -40, sa: -2.42, bx: 11, by: -30, ffx: 7, fbx: -8 }],
        [0.22, { ...READY_POSE, two: forceTwo, crouch: 0.5, y: -2, lean: -2, fx: 6, fy: -42, sa: -1.85, bx: 13, by: -32, ffx: 9, fbx: -7, toeF: true }],
        [0.36, { ...READY_POSE, two: forceTwo, crouch: 7.5, y: 0, lean: 7.5, fx: 19, fy: -15, sa: 0.88, bx: 15, by: -13, ffx: 15, fbx: -11, toeB: true }],
        [0.68, { ...READY_POSE, two: forceTwo, crouch: 7.0, y: 0, lean: 6.5, fx: 18, fy: -16, sa: 0.84, bx: 14, by: -14, ffx: 14, fbx: -11, toeB: true }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 3, y: 0, lean: 1, fx: 11, fy: -21, sa: -0.5, bx: 9, by: -19, ffx: 8, fbx: -7 }],
      ];
      break;
    case "thrust":
      track = [
        [0, { ...READY_POSE, crouch: 5, lean: -3, fx: -2, fy: -19, sa: -0.05 + pitch * 0.5, bx: 8, by: -28, armsFront: true, ffx: 10, fbx: -8 }],
        [0.18, { ...READY_POSE, crouch: 6, lean: 7, fx: 23, fy: -20 + pitch * 6, sa: pitch, bx: -8, by: -24, ffx: 15, fbx: -11, toeB: true }],
        [0.68, { ...READY_POSE, crouch: 5, lean: 6, fx: 22, fy: -20 + pitch * 6, sa: pitch, bx: -8, by: -24, ffx: 15, fbx: -11, toeB: true }],
        [1.0, { ...READY_POSE, crouch: 3, lean: 1, fx: 12, fy: -21, sa: -0.3, bx: 6, by: -20, ffx: 7, fbx: -7 }],
      ];
      break;
    case "overhead_slam":
      // Knight Charge Release: Leap high with glowing blade -> slam straight down toward aim!
      forceTwo = hasWeapon;
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 1, y: -3, lean: -3, fx: -1, fy: -42, sa: -2.45, ffx: 7, fbx: -7 }],
        [0.22, { ...READY_POSE, two: forceTwo, crouch: -2, y: -7.5, lean: 1, fx: 8, fy: -44, sa: -1.65, ffx: 9, fbx: -5, toeF: true }],
        [0.38, { ...READY_POSE, two: forceTwo, crouch: 7.8, y: 0, lean: 7.5, fx: 21, fy: -14, sa: 0.94, ffx: 14, fbx: -11, toeB: true }],
        [0.72, { ...READY_POSE, two: forceTwo, crouch: 8.0, y: 0, lean: 6.5, fx: 20, fy: -14, sa: 0.98, ffx: 14, fbx: -11, toeB: true }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 3, y: 0, lean: 1, fx: 11, fy: -22, sa: -0.45, ffx: 8, fbx: -7 }],
      ];
      break;
    case "halberd_sweep":
      forceTwo = hasWeapon;
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 4, lean: -4, yaw: 0.55, fx: -7, fy: -24, sa: -2.55, ffx: 9, fbx: -9 }],
        [0.24, { ...READY_POSE, two: forceTwo, crouch: 5, lean: 4, yaw: -0.25, fx: 23, fy: -22 + pitch * 5, sa: 0.12 + pitch * 0.4, ffx: 14, fbx: -10, toeB: true }],
        [0.54, { ...READY_POSE, two: forceTwo, crouch: 6, lean: 6, yaw: -0.78, fx: 16, fy: -17, sa: 1.05, ffx: 14, fbx: -11, toeB: true }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 2, lean: 1, yaw: 0, fx: 11, fy: -21, sa: -0.38, ffx: 8, fbx: -7 }],
      ];
      break;
    case "iaido_draw":
      track = [
        [0, { ...READY_POSE, crouch: 7, lean: 4, fx: -4, fy: -16, sa: -2.85, bx: 5, by: -17, ffx: 10, fbx: -9 }],
        [0.18, { ...READY_POSE, crouch: 5, lean: 8, fx: 24, fy: -23 + pitch * 5, sa: -0.05 + pitch * 0.4, bx: -10, by: -22, ffx: 15, fbx: -11, toeB: true }],
        [0.52, { ...READY_POSE, crouch: 3, lean: 5, fx: 19, fy: -34, sa: -1.15, bx: -8, by: -20, ffx: 13, fbx: -9 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, fx: 10, fy: -19, sa: -0.55, bx: 4, by: -19, ffx: 8, fbx: -7 }],
      ];
      break;
    case "dual_cross_slash":
      track = [
        [0, { ...READY_POSE, crouch: 6, lean: 2, fx: -4, fy: -26, sa: -2.2, bx: -4, by: -16, sb: 1.8, ffx: 9, fbx: -8, armsFront: true }],
        [0.24, { ...READY_POSE, crouch: 1, y: -3, lean: 7, fx: 22, fy: -20 + pitch * 5, sa: 0.45 + pitch, bx: 21, by: -30 + pitch * 5, sb: -0.65 + pitch, ffx: 13, fbx: -10, armsFront: true }],
        [0.62, { ...READY_POSE, crouch: 5, y: 0, lean: 6, fx: 21, fy: -18, sa: 0.65, bx: 19, by: -28, sb: -0.75, ffx: 13, fbx: -10, toeB: true, armsFront: true }],
        [1.0, { ...READY_POSE, crouch: 3, y: 0, lean: 2, fx: 10, fy: -19, sa: -0.8, bx: 8, by: -21, sb: -0.4, ffx: 9, fbx: -7 }],
      ];
      break;
    case "chakram_throw":
      track = [
        [0, { ...READY_POSE, crouch: 4, lean: -3, yaw: 0.65, fx: -8, fy: -23, sa: -2.6, bx: 10, by: -22, ffx: 9, fbx: -9 }],
        [0.22, { ...READY_POSE, crouch: 4, lean: 6, yaw: -0.55, fx: 24, fy: -24 + pitch * 6, sa: pitch, bx: -9, by: -21, ffx: 14, fbx: -10, toeB: true }],
        [0.58, { ...READY_POSE, crouch: 4, lean: 5, yaw: -0.7, fx: 21, fy: -23 + pitch * 6, sa: 0.25 + pitch, bx: -8, by: -21, ffx: 13, fbx: -9 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, yaw: 0, fx: 10, fy: -19, sa: -0.7, bx: 7, by: -20, ffx: 8, fbx: -7 }],
      ];
      break;
    case "orb_levitate":
      forceTwo = isStaffWeapon(weaponName);
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 3, y: -2, lean: 0, fx: 8, fy: -24, sa: -1.4, ffx: 8, fbx: -7 }],
        [0.26, { ...READY_POSE, two: forceTwo, crouch: -1, y: -5.0, lean: -2, fx: 11, fy: -38, sa: -1.58, bx: -4, by: -26, ffx: 6, fbx: -6 }],
        [0.68, { ...READY_POSE, two: forceTwo, crouch: 0, y: -4.2, lean: 3, fx: 18, fy: -31 + pitch * 5, sa: -0.35 + pitch * 0.6, bx: -5, by: -24, ffx: 8, fbx: -7 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 2, y: -2, lean: 1, fx: 9, fy: -19, sa: -1.1, ffx: 7, fbx: -7 }],
      ];
      break;
    case "staff_whirl":
      track = [
        [0, { ...READY_POSE, crouch: 3, y: -2, lean: -2, yaw: 0.5, fx: -5, fy: -26, sa: -2.2, bx: 7, by: -21, ffx: 8, fbx: -8 }],
        [0.26, { ...READY_POSE, crouch: 2, y: -3, lean: 4, yaw: -0.5, fx: 20, fy: -28 + pitch * 5, sa: -0.25 + pitch * 0.5, bx: -7, by: -23, ffx: 12, fbx: -9 }],
        [0.58, { ...READY_POSE, crouch: 3, y: -2, lean: 6, yaw: -0.95, fx: 18, fy: -21 + pitch * 5, sa: 0.45 + pitch * 0.5, bx: -8, by: -21, ffx: 12, fbx: -9 }],
        [1.0, { ...READY_POSE, crouch: 2, y: -1.5, lean: 1, yaw: 0, fx: 9, fy: -18, sa: -1.1, bx: -3, by: -17, ffx: 7, fbx: -7 }],
      ];
      break;
    case "recoil_barrage":
      forceTwo = weaponName === "pulse_carbine" || weaponName === "launcher" || weaponName === "rail_cannon" || weaponName === "b1_chrono_disruptor";
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 5, lean: 3, fx: 16, fy: -25 + pitch * 5, bx: 8, by: -23, sa: pitch, ffx: 11, fbx: -9 }],
        [0.18, { ...READY_POSE, two: forceTwo, crouch: 6.5, lean: -5, fx: 5, fy: -28 + pitch * 4, bx: 2, by: -24, sa: pitch - 0.52, ffx: 10, fbx: -11, toeF: true }],
        [0.44, { ...READY_POSE, two: forceTwo, crouch: 5.5, lean: 2, fx: 15, fy: -25 + pitch * 5, bx: 7, by: -23, sa: pitch - 0.08, ffx: 11, fbx: -9 }],
        [0.64, { ...READY_POSE, two: forceTwo, crouch: 6.5, lean: -4, fx: 6, fy: -27 + pitch * 4, bx: 3, by: -24, sa: pitch - 0.45, ffx: 10, fbx: -10 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 3, lean: 1, fx: 13, fy: -22 + pitch * 5, bx: 6, by: -21, sa: pitch, ffx: 8, fbx: -7 }],
      ];
      break;
    case "flurry_1":
      // Bit Rogue N1: Hyper-fast right-hand diagonal thrust with thin cyan smear
      track = [
        [0, { ...READY_POSE, crouch: 5.5, lean: 3, twist: -2, fx: -3, fy: -20, sa: -2.4, bx: 6, by: -21, sb: -0.9, ffx: 10, fbx: -9, armsFront: true }],
        [0.24, { ...READY_POSE, crouch: 4.5, lean: 7.5, twist: 4, fx: 23, fy: -25 + pitch * 5, sa: -0.18 + pitch, bx: -7, by: -22, sb: -2.4, ffx: 13, fbx: -10, toeB: true, armsFront: true }],
        [0.54, { ...READY_POSE, crouch: 5.0, lean: 6.5, twist: 3, fx: 21, fy: -22 + pitch * 5, sa: 0.12 + pitch, bx: -6, by: -22, sb: -2.2, ffx: 12, fbx: -10, armsFront: true }],
        [1.0, { ...READY_POSE, crouch: 3.5, lean: 2.5, twist: 0, fx: 10, fy: -19, sa: -0.8, bx: 8, by: -21, sb: -0.4, ffx: 9, fbx: -7 }],
      ];
      break;
    case "flurry_2":
      // Bit Rogue N2: Dual-blade X-cross slash opening wide!
      track = [
        [0, { ...READY_POSE, crouch: 5.5, lean: 3, fx: -4, fy: -26, sa: -2.2, bx: -4, by: -17, sb: 1.7, ffx: 11, fbx: -9, armsFront: true }],
        [0.24, { ...READY_POSE, crouch: 3.5, lean: 7.5, twist: -4, fx: 22, fy: -19 + pitch * 5, sa: 0.48 + pitch, bx: 21, by: -30 + pitch * 5, sb: -0.68 + pitch, ffx: 13, fbx: -10, armsFront: true }],
        [0.56, { ...READY_POSE, crouch: 5.5, lean: 6.5, twist: -3, fx: 20, fy: -18 + pitch * 5, sa: 0.62 + pitch, bx: 18, by: -28 + pitch * 5, sb: -0.78 + pitch, ffx: 13, fbx: -10, toeB: true, armsFront: true }],
        [1.0, { ...READY_POSE, crouch: 3.5, lean: 2.5, twist: 0, fx: 10, fy: -19, sa: -0.8, bx: 8, by: -21, sb: -0.4, ffx: 9, fbx: -7 }],
      ];
      break;
    case "spin": {
      // Bit Rogue N3: Coiled anticipation -> razor-low 360° Wind cyclone spin!
      const wide: PoseRecord = {
        ...READY_POSE,
        crouch: 6.2,
        lean: 4,
        fx: 21,
        fy: -20,
        sa: 0.05,
        sb: 0.1,
        bx: -10,
        by: -22,
        ffx: 11,
        fbx: -11,
      };
      track = [
        [0, { ...READY_POSE, crouch: 7.2, lean: 5, yaw: 0.45, fx: -4, fy: -18, bx: 6, by: -19, ffx: 10, fbx: -10 }],
        [0.20, { ...wide, yaw: -1.4 }],
        [0.38, { ...wide, yaw: -3.14 }],
        [0.56, { ...wide, yaw: -4.85 }],
        [0.74, { ...wide, yaw: -Math.PI * 2 }],
        [1.0, { ...READY_POSE, yaw: -Math.PI * 2, crouch: 3.5, lean: 2, fx: 12, fy: -20, sa: -0.5, ffx: 8, fbx: -7 }],
      ];
      break;
    }
    case "cast_1":
      // Chroma Mage N1 (Fire): Smooth hover + crisp right wrist flick (+15° torso twist)
      track = [
        [0, { ...READY_POSE, crouch: 1.5, y: -2.2, lean: 0, twist: -2, fx: 5, fy: -23, sa: -1.25, bx: -3, by: -18, ffx: -1, fbx: -6, toeF: true, toeB: true }],
        [0.28, { ...READY_POSE, crouch: 1.5, y: -2.6, lean: 4.5, twist: 3.5, fx: 18, fy: -24 + pitch * 6, sa: -0.15 + pitch * 0.7, bx: -4, by: -19, ffx: -2, fbx: -7, toeF: true, toeB: true }],
        [1.0, { ...READY_POSE, crouch: 1.0, y: -2.2, lean: 1.5, twist: 0, fx: 9, fy: -18, sa: -1.05, bx: -3, by: -17, ffx: -1, fbx: -6, toeF: true, toeB: true }],
      ];
      break;
    case "cast_2":
      // Chroma Mage N2 (Ice): Smooth hover + left-hand horizontal staff push firing ice lance
      track = [
        [0, { ...READY_POSE, crouch: 2.0, y: -2.2, lean: 0, twist: 3, fx: 8, fy: -18, sa: 0.35, bx: 4, by: -19, ffx: -1, fbx: -6, toeF: true, toeB: true }],
        [0.30, { ...READY_POSE, crouch: 1.2, y: -2.8, lean: 5.0, twist: -4.5, fx: 16, fy: -24 + pitch * 5, sa: -0.22 + pitch * 0.6, bx: 15, by: -25 + pitch * 4, armsFront: true, ffx: -2, fbx: -7, toeF: true, toeB: true }],
        [1.0, { ...READY_POSE, crouch: 1.0, y: -2.2, lean: 1.5, twist: 0, fx: 9, fy: -18, sa: -1.05, bx: -3, by: -17, ffx: -1, fbx: -6, toeF: true, toeB: true }],
      ];
      break;
    case "cast_3":
      // Chroma Mage N3 (Volt): Anticipation rise -> staff tip lifted skyward while 3 back orbs discharge lightning!
      forceTwo = isStaffWeapon(weaponName);
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 2.5, y: -2.0, lean: -2, fx: 6, fy: -26, sa: -1.35, ffx: -1, fbx: -6, toeF: true, toeB: true }],
        [0.24, { ...READY_POSE, two: forceTwo, crouch: 0.5, y: -4.2, lean: -3, fx: 9, fy: -38, sa: -1.55, bx: -5, by: -25, ffx: -2, fbx: -7, toeF: true, toeB: true }],
        [0.44, { ...READY_POSE, two: forceTwo, crouch: 1.5, y: -3.4, lean: 5.5, fx: 19, fy: -25 + pitch * 6, sa: -0.14 + pitch * 0.7, bx: 10, by: -23, ffx: -1, fbx: -7, toeF: true, toeB: true }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 1.5, y: -2.2, lean: 1, fx: 10, fy: -19, sa: -0.95, ffx: -1, fbx: -6, toeF: true, toeB: true }],
      ];
      break;
    case "cast_heavy":
      forceTwo = isStaffWeapon(weaponName);
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 2, y: -2.5, lean: -2, fx: 8, fy: -34, sa: -1.4, ffx: 8, fbx: -7 }],
        [0.28, { ...READY_POSE, two: forceTwo, crouch: 3.5, y: -3.2, lean: 6, fx: 19, fy: -23 + pitch * 6, sa: -0.08 + pitch * 0.7, bx: 10, by: -22, ffx: 11, fbx: -9 }],
        [0.65, { ...READY_POSE, two: forceTwo, crouch: 3, y: -2.5, lean: 5, fx: 18, fy: -23 + pitch * 6, sa: -0.12 + pitch * 0.7, bx: 9, by: -21, ffx: 11, fbx: -9 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 2, y: -2.0, lean: 1, fx: 10, fy: -19, sa: -0.95, ffx: 7, fbx: -7 }],
      ];
      break;
    case "cast_ult":
      track = [
        [0, { ...READY_POSE, crouch: 4, lean: 0, fx: 8, fy: -20, bx: 6, by: -20, sa: -0.9, ffx: 8, fbx: -7 }],
        [0.28, { ...READY_POSE, crouch: 2, y: -4, lean: -2, fx: 10, fy: -36, bx: 12, by: -34, sa: -1.55, armsFront: true, ffx: 8, fbx: -8 }],
        [0.70, { ...READY_POSE, crouch: 1, y: -4, lean: -2, fx: 10, fy: -37, bx: 13, by: -35, sa: -1.58, armsFront: true, ffx: 8, fbx: -8 }],
        [1.0, { ...READY_POSE, crouch: 3, y: 0, lean: 1, fx: 10, fy: -21, bx: 8, by: -20, sa: -0.75, ffx: 7, fbx: -7 }],
      ];
      break;
    case "shoot": {
      // Pixel Tinker N1 / N2: Rhythmic 2px barrel recoil + lively alternating shoulder poise
      const stepTilt = comboStep === 2 ? -0.06 : 0;
      const stepTwist = comboStep === 2 ? -2.5 : 2;
      track = [
        [0, { ...READY_POSE, crouch: 2, lean: 1.5, twist: stepTwist, fx: 15, fy: -23 + pitch * 6, bx: 7, by: -21, sa: pitch + stepTilt, ffx: 7, fbx: -6 }],
        [0.24, { ...READY_POSE, crouch: 3, lean: -1.5, twist: stepTwist - 1, fx: 12, fy: -24 + pitch * 5, bx: 5, by: -22, sa: pitch - 0.24 + stepTilt, ffx: 7, fbx: -7 }],
        [0.62, { ...READY_POSE, crouch: 2, lean: 0.5, twist: 0, fx: 14, fy: -23 + pitch * 6, bx: 6, by: -21, sa: pitch - 0.06, ffx: 7, fbx: -6 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, twist: 0, fx: 14, fy: -22 + pitch * 6, bx: 6, by: -20, sa: pitch, ffx: 7, fbx: -6 }],
      ];
      break;
    }
    case "shoot_heavy":
    case "beam": {
      const isRangedGun = isGunWeapon(weaponName) || isCrossbowWeapon(weaponName);
      if (isRangedGun || attackKind === "shoot_heavy") {
        // Tinker N3 / Charge Laser: 2-frame anticipation chamber charge -> strong 3px shoulder kickback!
        forceTwo =
          weaponName === "pulse_carbine" ||
          weaponName === "launcher" ||
          weaponName === "rail_cannon" ||
          weaponName === "b1_chrono_disruptor" ||
          attackKind === "beam";
        track = [
          [0, { ...READY_POSE, two: forceTwo, crouch: 4.5, lean: 2.5, fx: 16, fy: -23 + pitch * 6, bx: 8, by: -21, sa: pitch, ffx: 10, fbx: -8 }],
          [0.20, { ...READY_POSE, two: forceTwo, crouch: 5.0, lean: 3.0, fx: 17, fy: -23 + pitch * 6, bx: 9, by: -21, sa: pitch, ffx: 10, fbx: -9 }],
          [0.34, { ...READY_POSE, two: forceTwo, crouch: 6.0, lean: -4.0, fx: 8, fy: -25 + pitch * 4, bx: 3, by: -22, sa: pitch - 0.44, ffx: 10, fbx: -10 }],
          [0.72, { ...READY_POSE, two: forceTwo, crouch: 4.5, lean: -1.5, fx: 12, fy: -23 + pitch * 5, bx: 6, by: -21, sa: pitch - 0.14, ffx: 10, fbx: -8 }],
          [1.0, { ...READY_POSE, two: forceTwo, crouch: 3, lean: 1, fx: 14, fy: -21 + pitch * 5, bx: 7, by: -20, sa: pitch, ffx: 8, fbx: -7 }],
        ];
      } else {
        // Heroic Knight Shield-Slam -> Forward Prism Blade/Crest Channel!
        track = [
          [0, { ...READY_POSE, crouch: 5.5, lean: -3, fx: -3, fy: -24, sa: -1.85, bx: 9, by: -22, ffx: 8, fbx: -8 }],
          [0.20, { ...READY_POSE, crouch: 5, lean: 7, fx: 22, fy: -22 + pitch * 5, sa: pitch, bx: 15, by: -23, ffx: 14, fbx: -11, toeB: true }],
          [0.68, { ...READY_POSE, crouch: 4.5, lean: 6, fx: 20, fy: -22 + pitch * 5, sa: pitch + 0.08, bx: 13, by: -22, ffx: 13, fbx: -10, toeB: true }],
          [1.0, { ...READY_POSE, crouch: 2.5, lean: 1, fx: 11, fy: -20, sa: -0.45, bx: 9, by: -19, ffx: 8, fbx: -7 }],
        ];
      }
      break;
    }
    case "b1_lance_refract":
      forceTwo = hasWeapon;
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 5.5, lean: -4, yaw: 0.35, fx: -4, fy: -21, sa: -0.22 + pitch * 0.4, ffx: 9, fbx: -9 }],
        [0.20, { ...READY_POSE, two: forceTwo, crouch: 4.5, lean: 6, yaw: -0.18, fx: 19, fy: -22 + pitch * 6, sa: pitch, ffx: 14, fbx: -11, toeB: true }],
        [0.58, { ...READY_POSE, two: forceTwo, crouch: 5, lean: 5, yaw: -0.25, fx: 18, fy: -21 + pitch * 6, sa: pitch + 0.08, ffx: 13, fbx: -11, toeB: true }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 2.5, lean: 1, yaw: 0, fx: 12, fy: -21, sa: -0.35, ffx: 8, fbx: -7 }],
      ];
      break;
    case "b1_astrolabe_cast":
      forceTwo = isStaffWeapon(weaponName);
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 4, y: -2, lean: -1, fx: 7, fy: -22, sa: -1.45, ffx: 8, fbx: -7 }],
        [0.24, { ...READY_POSE, two: forceTwo, crouch: -2, y: -5.5, lean: -3, fx: 9, fy: -40, sa: -1.62, ffx: 6, fbx: -6, toeF: true }],
        [0.60, { ...READY_POSE, two: forceTwo, crouch: 1, y: -3.5, lean: 5, fx: 20, fy: -29 + pitch * 5, sa: -0.18 + pitch * 0.5, ffx: 10, fbx: -8 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 2, y: -2, lean: 1, fx: 10, fy: -19, sa: -1.1, ffx: 7, fbx: -7 }],
      ];
      break;
    case "b1_chrono_recoil":
      forceTwo =
        weaponName === "pulse_carbine" ||
        weaponName === "launcher" ||
        weaponName === "rail_cannon" ||
        weaponName === "b1_chrono_disruptor";
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 5, lean: 4, fx: 17, fy: -24 + pitch * 5, bx: 8, by: -22, sa: pitch, ffx: 11, fbx: -9 }],
        [0.18, { ...READY_POSE, two: forceTwo, crouch: 2, y: -3, lean: -6, fx: 4, fy: -29 + pitch * 4, bx: 1, by: -25, sa: pitch - 0.58, ffx: 9, fbx: -11, toeF: true }],
        [0.54, { ...READY_POSE, two: forceTwo, crouch: 6.5, y: 0, lean: -3, fx: 8, fy: -26 + pitch * 4, bx: 3, by: -23, sa: pitch - 0.32, ffx: 10, fbx: -10 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 3, y: 0, lean: 1, fx: 13, fy: -22 + pitch * 5, bx: 6, by: -21, sa: pitch, ffx: 8, fbx: -7 }],
      ];
      break;
    case "bow_quick_shot":
    case "bow_elem_shot":
      // Ranger 3-step Weak-Point Combo: N1 quick vertical draw -> N2 canted rapid follow-up -> N3 deep draw + recoil hop!
      if (comboStep === 2) {
        track = [
          [0, { ...READY_POSE, crouch: 3.5, lean: 1, twist: 3, yaw: 0.32, fx: 15, fy: -22 + pitch * 6, bx: 1, by: -22 + pitch * 3, sa: pitch + 0.14, pull: true, nocked: true, ffx: 8, fbx: -7 }],
          [0.28, { ...READY_POSE, crouch: 2.5, lean: 3, twist: 2, yaw: 0.25, fx: 17, fy: -23 + pitch * 6, bx: -2, by: -22 + pitch * 3, sa: pitch + 0.10, pull: false, nocked: false, ffx: 9, fbx: -7 }],
          [1.0, { ...READY_POSE, crouch: 2, lean: 1, twist: 0, yaw: 0.2, fx: 13, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch - 0.1, ffx: 7, fbx: -6 }],
        ];
      } else if (comboStep === 3) {
        track = [
          [0, { ...READY_POSE, crouch: 4.5, lean: -2.5, yaw: 0.38, fx: 15, fy: -24 + pitch * 6, bx: -2, by: -24 + pitch * 4, sa: pitch, pull: true, nocked: true, ffx: 9, fbx: -8 }],
          [0.24, { ...READY_POSE, crouch: 5.0, lean: -3.2, yaw: 0.42, fx: 16, fy: -24 + pitch * 6, bx: -3, by: -24 + pitch * 4, sa: pitch, pull: true, nocked: true, ffx: 10, fbx: -9 }],
          [0.38, { ...READY_POSE, crouch: 2.0, y: -2.6, lean: -2.0, yaw: 0.28, fx: 17, fy: -25 + pitch * 6, bx: -4, by: -24 + pitch * 3, sa: pitch - 0.08, pull: false, nocked: false, ffx: 9, fbx: -8, toeF: true }],
          [1.0, { ...READY_POSE, crouch: 2, y: 0, lean: 1, yaw: 0.2, fx: 13, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch - 0.1, ffx: 7, fbx: -6 }],
        ];
      } else {
        track = [
          [0, { ...READY_POSE, crouch: 3, lean: -1, yaw: 0.28, fx: 14, fy: -23 + pitch * 6, bx: 2, by: -23 + pitch * 3, sa: pitch, pull: true, nocked: true, ffx: 8, fbx: -7 }],
          [0.32, { ...READY_POSE, crouch: 2, lean: 2, yaw: 0.24, fx: 16, fy: -24 + pitch * 6, bx: -1, by: -23 + pitch * 3, sa: pitch, pull: false, nocked: false, ffx: 9, fbx: -7 }],
          [1.0, { ...READY_POSE, crouch: 2, lean: 1, yaw: 0.2, fx: 13, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch - 0.12, ffx: 7, fbx: -6 }],
        ];
      }
      break;
    case "bow_recurve_volley":
      track = [
        [0, { ...READY_POSE, crouch: 4, lean: -2, yaw: 0.3, fx: 14, fy: -24 + pitch * 6, bx: 1, by: -24 + pitch * 3, sa: pitch - 0.12, pull: true, nocked: true, ffx: 8, fbx: -8 }],
        [0.28, { ...READY_POSE, crouch: 2, y: -2.4, lean: 3, yaw: 0.25, fx: 17, fy: -26 + pitch * 6, bx: -2, by: -24, sa: pitch + 0.08, pull: false, nocked: false, ffx: 10, fbx: -7, toeF: true }],
        [0.62, { ...READY_POSE, crouch: 3, y: 0, lean: 2, yaw: 0.28, fx: 15, fy: -24 + pitch * 6, bx: 3, by: -22, sa: pitch, pull: true, nocked: true, ffx: 8, fbx: -7 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, yaw: 0.2, fx: 13, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch - 0.1, ffx: 7, fbx: -6 }],
      ];
      break;
    case "bow_long_pierce":
      track = [
        [0, { ...READY_POSE, crouch: 4.5, lean: -3, yaw: 0.42, fx: 15, fy: -24 + pitch * 6, bx: -2, by: -24 + pitch * 4, sa: pitch, pull: true, nocked: true, ffx: 10, fbx: -9 }],
        [0.36, { ...READY_POSE, crouch: 3, y: -1.5, lean: 4, yaw: 0.32, fx: 18, fy: -24 + pitch * 6, bx: -4, by: -24 + pitch * 4, sa: pitch, pull: false, nocked: false, ffx: 11, fbx: -9 }],
        [1.0, { ...READY_POSE, crouch: 2.5, y: 0, lean: 1, yaw: 0.2, fx: 13, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch - 0.1, ffx: 8, fbx: -7 }],
      ];
      break;
    case "crossbow_snap":
    case "crossbow_repeater": {
      const kick = comboStep === 3 ? -3.0 : comboStep === 2 ? -1.8 : -1.2;
      const hopY = comboStep === 3 ? -2.2 : 0;
      track = [
        [0, { ...READY_POSE, crouch: 2.5, lean: 2, yaw: 0.26, fx: 15, fy: -22 + pitch * 6, bx: 8, by: -21, sa: pitch, nocked: true, ffx: 8, fbx: -7 }],
        [0.24, { ...READY_POSE, crouch: 3.5, y: hopY, lean: kick, yaw: 0.22, fx: 11, fy: -24 + pitch * 5, bx: 5, by: -22, sa: pitch - 0.24, nocked: false, ffx: 8, fbx: -8 }],
        [1.0, { ...READY_POSE, crouch: 2, y: 0, lean: 1, yaw: 0.2, fx: 14, fy: -21 + pitch * 5, bx: 7, by: -20, sa: pitch, nocked: true, ffx: 7, fbx: -6 }],
      ];
      break;
    }
    case "crossbow_heavy_bolt":
    case "crossbow_deadeye":
      forceTwo = weaponName === "heavy_crossbow" || weaponName === "precision_crossbow";
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 4.5, lean: 2, yaw: 0.3, fx: 16, fy: -23 + pitch * 6, bx: 8, by: -21, sa: pitch, nocked: true, ffx: 10, fbx: -8 }],
        [0.28, { ...READY_POSE, two: forceTwo, crouch: 6, y: -1.5, lean: -3.5, yaw: 0.25, fx: 9, fy: -25 + pitch * 4, bx: 4, by: -22, sa: pitch - 0.36, nocked: false, ffx: 11, fbx: -10 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 3, y: 0, lean: 1, yaw: 0.2, fx: 14, fy: -21 + pitch * 5, bx: 7, by: -20, sa: pitch, nocked: true, ffx: 8, fbx: -7 }],
      ];
      break;
    case "ranger_quickstep":
      track = [
        [0, { ...READY_POSE, crouch: 5.5, lean: 7, yaw: -0.9, fx: 12, fy: -20 + pitch * 5, bx: -4, by: -18, sa: pitch - 0.2, ffx: 12, fbx: -10, toeB: true }],
        [0.45, { ...READY_POSE, crouch: 3, y: -3, lean: 4, yaw: 0.25, fx: 16, fy: -23 + pitch * 6, bx: 2, by: -22, sa: pitch, pull: true, nocked: true, ffx: 10, fbx: -9 }],
        [1.0, { ...READY_POSE, crouch: 2, y: 0, lean: 1, yaw: 0.2, fx: 14, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch, ffx: 8, fbx: -7 }],
      ];
      break;
    case "ranger_chromatic_hunt":
      track = [
        [0, { ...READY_POSE, crouch: 4, y: -1, lean: -2, fx: 10, fy: -32, bx: 12, by: -30, sa: -1.1, pull: true, nocked: true, ffx: 8, fbx: -8 }],
        [0.36, { ...READY_POSE, crouch: 2, y: -4.5, lean: 3, fx: 17, fy: -25 + pitch * 6, bx: -1, by: -24, sa: pitch, pull: true, nocked: true, ffx: 10, fbx: -8, toeF: true }],
        [1.0, { ...READY_POSE, crouch: 2, y: 0, lean: 1, fx: 14, fy: -22 + pitch * 5, bx: 5, by: -21, sa: pitch, ffx: 8, fbx: -7 }],
      ];
      break;
  }

  const sampled = poseAtFn(track, u);
  const out: PoseRecord = {
    ...base,
    ...sampled,
    face: base.face,
  };
  if (weaponName) {
    out.weapon = weaponName;
    if (forceTwo || base.two) out.two = true;
    else delete out.two;
  } else {
    delete out.weapon;
    delete out.two;
  }
  if (base.offWeapon) out.offWeapon = base.offWeapon;
  return out;
}

/** Dedicated choreography for Active Skill [E] & [E2] Reactivations across all 5 classes. */
function buildSkillEPose(
  base: PoseRecord,
  classId: ClassId,
  phase: number,
  pitch: number,
  hasWeapon: boolean,
  weaponName: string | undefined,
  skillRecast: boolean
): PoseRecord {
  const u = (phase + 0.5) / 8;
  let track: PoseKey[];
  let forceTwo = false;

  if (classId === "prism_knight") {
    if (skillRecast) {
      // Knight E2: Snap shield sideways releasing a straight [Prism] beam!
      track = [
        [0, { ...READY_POSE, crouch: 5, lean: 4, twist: -4, fx: 8, fy: -22, sa: -0.6, bx: 15, by: -23, ffx: 11, fbx: -9 }],
        [0.26, { ...READY_POSE, crouch: 4.5, lean: 6, twist: 6, fx: 22, fy: -23 + pitch * 5, sa: pitch, bx: -8, by: -22, ffx: 14, fbx: -10, toeB: true }],
        [0.68, { ...READY_POSE, crouch: 4.0, lean: 5, twist: 5, fx: 21, fy: -23 + pitch * 5, sa: pitch, bx: -7, by: -22, ffx: 13, fbx: -10 }],
        [1.0, { ...READY_POSE, crouch: 2.5, lean: 1, twist: 0, fx: 11, fy: -20, sa: -0.45, bx: 9, by: -20, ffx: 8, fbx: -7 }],
      ];
    } else {
      // Knight E1: Tuck behind shield lunging forward with hexagonal light barrier!
      track = [
        [0, { ...READY_POSE, crouch: 4.5, lean: 3, fx: -4, fy: -19, sa: -2.2, bx: 13, by: -23, ffx: 9, fbx: -8 }],
        [0.24, { ...READY_POSE, crouch: 6.0, y: -1.5, lean: 9.0, fx: -9, fy: -17, sa: -2.6, bx: 17, by: -23 + pitch * 4, ffx: 14, fbx: -11, toeB: true }],
        [0.64, { ...READY_POSE, crouch: 5.5, y: 0, lean: 7.5, fx: -7, fy: -18, sa: -2.4, bx: 16, by: -23 + pitch * 4, ffx: 13, fbx: -10, toeB: true }],
        [1.0, { ...READY_POSE, crouch: 2.5, y: 0, lean: 1.5, fx: 10, fy: -20, sa: -0.5, bx: 10, by: -20, ffx: 8, fbx: -7 }],
      ];
    }
  } else if (classId === "chroma_mage") {
    // Mage E: Quick circle flourish with staff tip -> tap butt downward in midair activating rune sigil!
    track = [
      [0, { ...READY_POSE, crouch: 1.5, y: -2.5, lean: -1, yaw: 0.45, fx: 12, fy: -34, sa: -1.35, bx: -5, by: -22, ffx: -1, fbx: -6, toeF: true, toeB: true }],
      [0.30, { ...READY_POSE, crouch: 0.5, y: -4.2, lean: 2.5, yaw: -0.45, fx: 18, fy: -28 + pitch * 4, sa: -0.45, bx: 7, by: -24, ffx: -2, fbx: -7, toeF: true, toeB: true }],
      [0.56, { ...READY_POSE, crouch: 2.5, y: -3.2, lean: 4.0, yaw: 0, fx: 15, fy: -17, sa: -1.55, bx: -4, by: -23, ffx: -1, fbx: -6, toeF: true, toeB: true }],
      [1.0, { ...READY_POSE, crouch: 1.2, y: -2.2, lean: 1, yaw: 0, fx: 10, fy: -19, sa: -1.1, bx: -3, by: -18, ffx: -1, fbx: -6, toeF: true, toeB: true }],
    ];
  } else if (classId === "bit_rogue") {
    if (skillRecast) {
      // Rogue E2: Pixel-reconstruct shadow swap bursting both daggers open!
      track = [
        [0, { ...READY_POSE, crouch: 6.5, y: -3.0, lean: 2, fx: 8, fy: -25, bx: 8, by: -24, sa: -0.8, sb: 2.2, armsFront: true, ffx: 6, fbx: -6 }],
        [0.28, { ...READY_POSE, crouch: 4.5, y: -1.5, lean: 7, twist: -6, fx: 23, fy: -24 + pitch * 5, bx: -14, by: -26, sa: 0.2 + pitch, sb: -2.5, ffx: 14, fbx: -11, toeB: true }],
        [0.64, { ...READY_POSE, crouch: 5.0, y: 0, lean: 5.5, twist: -4, fx: 21, fy: -22 + pitch * 5, bx: -12, by: -24, sa: 0.35 + pitch, sb: -2.4, ffx: 13, fbx: -10 }],
        [1.0, { ...READY_POSE, crouch: 3.5, y: 0, lean: 2.5, twist: 0, fx: 10, fy: -19, bx: 8, by: -21, sa: -0.8, sb: -0.4, ffx: 9, fbx: -7 }],
      ];
    } else {
      // Rogue E1: Razor-low purple slash-dash through enemies leaving Shadow Clone
      track = [
        [0, { ...READY_POSE, crouch: 6.5, lean: 5, fx: -6, fy: -17, bx: 7, by: -19, sa: -2.6, sb: 0.3, ffx: 10, fbx: -9 }],
        [0.24, { ...READY_POSE, crouch: 7.8, y: -1.5, lean: 11.5, fx: 23, fy: -21 + pitch * 5, bx: -11, by: -21, sa: 0.12 + pitch, sb: -2.75, ffx: 15, fbx: -12, toeB: true }],
        [0.62, { ...READY_POSE, crouch: 7.0, y: 0, lean: 9.0, fx: 20, fy: -20 + pitch * 5, bx: -10, by: -21, sa: 0.25 + pitch, sb: -2.65, ffx: 14, fbx: -11, toeB: true }],
        [1.0, { ...READY_POSE, crouch: 3.5, y: 0, lean: 2.5, fx: 10, fy: -19, bx: 8, by: -21, sa: -0.8, sb: -0.4, ffx: 9, fbx: -7 }],
      ];
    }
  } else if (classId === "pixel_tinker") {
    // Tinker E: Left hand lobs metal core along arc while right braces cannon; leans into thruster recoil!
    track = [
      [0, { ...READY_POSE, crouch: 4.0, lean: 1, fx: 13, fy: -21 + pitch * 5, bx: -6, by: -16, sa: pitch, ffx: 9, fbx: -8 }],
      [0.28, { ...READY_POSE, crouch: 3.5, y: -1.5, lean: -3.0, fx: 14, fy: -22 + pitch * 5, bx: 18, by: -32 + pitch * 4, sa: pitch - 0.15, armsFront: true, ffx: 11, fbx: -10, toeF: true }],
      [0.64, { ...READY_POSE, crouch: 5.0, y: 0, lean: -2.5, fx: 13, fy: -22 + pitch * 5, bx: 14, by: -26, sa: pitch - 0.08, ffx: 11, fbx: -9 }],
      [1.0, { ...READY_POSE, crouch: 2.5, y: 0, lean: 1, fx: 13, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch, ffx: 8, fbx: -7 }],
    ];
  } else {
    // Chroma Ranger E: Low acrobatic tumble -> spring upright mid-landing firing 2 parallel arrows!
    track = [
      [0, { ...READY_POSE, crouch: 7.0, y: -1.5, lean: 9.0, yaw: -1.15, fx: 10, fy: -18, bx: -6, by: -17, sa: pitch - 0.35, ffx: 12, fbx: -10, toeB: true }],
      [0.34, { ...READY_POSE, crouch: 5.5, y: -3.2, lean: 6.5, yaw: -2.35, fx: 13, fy: -21, bx: -3, by: -20, sa: pitch - 0.15, ffx: 10, fbx: -10, toeF: true }],
      [0.54, { ...READY_POSE, crouch: 3.0, y: -2.5, lean: 3.5, yaw: 0.25, fx: 17, fy: -23 + pitch * 6, bx: 0, by: -23 + pitch * 3, sa: pitch, pull: true, nocked: true, ffx: 11, fbx: -9 }],
      [0.78, { ...READY_POSE, crouch: 2.5, y: 0, lean: 2.0, yaw: 0.22, fx: 16, fy: -23 + pitch * 6, bx: -2, by: -23, sa: pitch, pull: false, nocked: false, ffx: 10, fbx: -8 }],
      [1.0, { ...READY_POSE, crouch: 2.0, y: 0, lean: 1.0, yaw: 0.18, fx: 13, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch, ffx: 8, fbx: -7 }],
    ];
  }

  const sampled = poseAtFn(track, u);
  const out: PoseRecord = { ...base, ...sampled, face: base.face };
  if (weaponName && hasWeapon) {
    out.weapon = weaponName;
    if (forceTwo || base.two) out.two = true;
    else delete out.two;
  } else {
    delete out.weapon;
    delete out.two;
  }
  if (base.offWeapon) out.offWeapon = base.offWeapon;
  return out;
}

/** Dedicated choreography for Signature Ultimate [Q] with 8-12f anticipation & heroic active apex. */
function buildUltQPose(
  base: PoseRecord,
  classId: ClassId,
  phase: number,
  pitch: number,
  hasWeapon: boolean,
  weaponName: string | undefined
): PoseRecord {
  const u = (phase + 0.5) / 8;
  let track: PoseKey[];
  let forceTwo = false;

  if (classId === "prism_knight") {
    // Knight Q: Low hop raising blade high -> plant sword vertically straight down into ground center!
    forceTwo = hasWeapon;
    track = [
      [0, { ...READY_POSE, two: forceTwo, crouch: 5.0, y: 0, lean: -2, fx: 4, fy: -34, sa: -1.7, ffx: 8, fbx: -8 }],
      [0.26, { ...READY_POSE, two: forceTwo, crouch: -1.0, y: -5.5, lean: -1, fx: 6, fy: -43, sa: -1.58, ffx: 9, fbx: -6, toeF: true }],
      [0.42, { ...READY_POSE, two: forceTwo, crouch: 7.8, y: 0, lean: 4.0, fx: 9, fy: -12, sa: 1.56, ffx: 13, fbx: -11, toeB: true }],
      [0.78, { ...READY_POSE, two: forceTwo, crouch: 7.4, y: 0, lean: 3.5, fx: 9, fy: -13, sa: 1.56, ffx: 13, fbx: -11 }],
      [1.0, { ...READY_POSE, two: forceTwo, crouch: 2.5, y: 0, lean: 1.0, fx: 10, fy: -21, sa: -0.5, ffx: 8, fbx: -7 }],
    ];
  } else if (classId === "chroma_mage") {
    // Mage Q: Levitate higher (y: -6.5px), arms spread wide beneath 7-color overhead halo, staff pointed skyward!
    track = [
      [0, { ...READY_POSE, crouch: 2.5, y: -3.0, lean: -1, fx: 8, fy: -26, bx: 5, by: -24, sa: -1.45, ffx: -1, fbx: -6, toeF: true, toeB: true }],
      [0.28, { ...READY_POSE, crouch: -1.5, y: -6.5, lean: -2.5, fx: 16, fy: -36, bx: -14, by: -33, sa: -1.58, armsFront: true, ffx: -2, fbx: -7, toeF: true, toeB: true }],
      [0.74, { ...READY_POSE, crouch: -1.0, y: -6.2, lean: -2.0, fx: 17, fy: -37, bx: -15, by: -34, sa: -1.58, armsFront: true, ffx: -2, fbx: -7, toeF: true, toeB: true }],
      [1.0, { ...READY_POSE, crouch: 1.5, y: -2.5, lean: 1.0, fx: 10, fy: -21, bx: -3, by: -18, sa: -1.1, ffx: -1, fbx: -6, toeF: true, toeB: true }],
    ];
  } else if (classId === "bit_rogue") {
    // Rogue Q: Clasp twin daggers in X before face -> blink-vanish cross slash -> split out into twin-clone combat stance!
    track = [
      [0, { ...READY_POSE, crouch: 5.0, lean: 2.0, fx: 9, fy: -27, bx: 7, by: -26, sa: -0.75, sb: 2.35, armsFront: true, ffx: 9, fbx: -8 }],
      [0.28, { ...READY_POSE, crouch: 6.2, lean: 4.0, fx: 10, fy: -28, bx: 8, by: -27, sa: -0.68, sb: 2.42, armsFront: true, ffx: 10, fbx: -9 }],
      [0.52, { ...READY_POSE, crouch: 4.5, y: -3.5, lean: 9.0, fx: 23, fy: -22 + pitch * 4, bx: -12, by: -25, sa: 0.15 + pitch, sb: -2.55, ffx: 13, fbx: -11, toeB: true }],
      [0.76, { ...READY_POSE, crouch: 4.8, y: 0, lean: 5.5, fx: 20, fy: -20, bx: -10, by: -22, sa: 0.35, sb: -2.45, ffx: 12, fbx: -10 }],
      [1.0, { ...READY_POSE, crouch: 3.5, y: 0, lean: 2.5, fx: 10, fy: -19, bx: 8, by: -21, sa: -0.8, sb: -0.4, ffx: 9, fbx: -7 }],
    ];
  } else if (classId === "pixel_tinker") {
    // Tinker Q: Slap wrist console / tap backpack -> antenna radiates cyan wave deploying Overload Drone!
    track = [
      [0, { ...READY_POSE, crouch: 3.5, lean: 2.0, fx: 8, fy: -23, bx: 11, by: -23, sa: -0.35, armsFront: true, ffx: 8, fbx: -7 }],
      [0.32, { ...READY_POSE, crouch: 4.2, lean: -1.0, fx: 10, fy: -24, bx: -7, by: -27, sa: -0.22, ffx: 9, fbx: -8 }],
      [0.68, { ...READY_POSE, crouch: 2.5, y: -1.5, lean: -2.5, fx: 15, fy: -24 + pitch * 5, bx: -6, by: -31, sa: pitch - 0.18, ffx: 10, fbx: -9 }],
      [1.0, { ...READY_POSE, crouch: 2.0, y: 0, lean: 1.0, fx: 13, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch, ffx: 8, fbx: -7 }],
    ];
  } else {
    // Chroma Ranger Q: Quick 1-beat hop drawing bow skyward -> burst emerald wind ring outward!
    track = [
      [0, { ...READY_POSE, crouch: 4.8, y: 0, lean: -1.5, fx: 11, fy: -25, bx: 4, by: -24, sa: -0.7, pull: true, nocked: true, ffx: 9, fbx: -8 }],
      [0.32, { ...READY_POSE, crouch: 1.5, y: -5.0, lean: -2.0, fx: 10, fy: -36, bx: 1, by: -31, sa: -1.28, pull: true, nocked: true, ffx: 10, fbx: -7, toeF: true }],
      [0.64, { ...READY_POSE, crouch: 2.5, y: -2.2, lean: 3.5, fx: 17, fy: -25 + pitch * 5, bx: -2, by: -24, sa: pitch, pull: false, nocked: false, ffx: 11, fbx: -9 }],
      [1.0, { ...READY_POSE, crouch: 2.0, y: 0, lean: 1.5, fx: 14, fy: -22 + pitch * 5, bx: 5, by: -21, sa: pitch, ffx: 8, fbx: -7 }],
    ];
  }

  const sampled = poseAtFn(track, u);
  const out: PoseRecord = { ...base, ...sampled, face: base.face };
  if (weaponName && hasWeapon) {
    out.weapon = weaponName;
    if (forceTwo || base.two) out.two = true;
    else delete out.two;
  } else {
    delete out.weapon;
    delete out.two;
  }
  if (base.offWeapon) out.offWeapon = base.offWeapon;
  return out;
}

function buildPoseForState(
  classId: ClassId,
  animState: PixelfxHeroAnimState,
  frameIdx: number,
  hasWeapon: boolean,
  hasOffDagger: boolean,
  weaponName: string | undefined,
  facing: number,
  facingDir: string | undefined,
  attackKind: HeroAttackKind,
  attackPhase: number,
  pitch: number,
  chargeTier: number,
  shieldGuard: boolean,
  sprinting = false,
  strafeDir: -1 | 0 | 1 = 0,
  comboStep: 1 | 2 | 3 = 1,
  skillRecast = false
): PoseRecord {
  const isBare = !hasWeapon;
  const wf = ((frameIdx % 4) + 4) % 4;
  const base: PoseRecord = {
    face: facing < 0 ? -1 : 1,
    sa: -0.38,
  };

  if (weaponName) {
    base.weapon = weaponName;
    if (isTwoHandedMelee(weaponName)) {
      base.two = true;
      base.sa = 0.28;
    } else if (isStaffWeapon(weaponName)) {
      base.sa = -1.15;
    } else if (isBowWeapon(weaponName)) {
      base.sa = -0.1;
    } else if (isGunWeapon(weaponName) || isCrossbowWeapon(weaponName)) {
      base.sa = 0.0;
      if (
        weaponName === "pulse_carbine" ||
        weaponName === "launcher" ||
        weaponName === "rail_cannon" ||
        weaponName === "b1_chrono_disruptor" ||
        weaponName === "heavy_crossbow" ||
        weaponName === "precision_crossbow"
      ) {
        base.two = true;
      }
    }
  }
  if (hasOffDagger && isDualDaggerWeapon(weaponName)) {
    base.offWeapon = weaponName;
    base.sb = -0.3;
  }

  // Slight back-angle yaw hint when running strictly North
  if (facingDir === "up" && animState !== "attack" && animState !== "skill_e" && animState !== "ult_q") {
    base.yaw = facing < 0 ? 0.35 : -0.35;
  }

  if (animState === "idle") {
    // 4-phase lifelike idle: smooth breathing curve + subtle head micro-nod + shoulder rise
    const breath = [0, 0.55, 0.95, 0.4][wf];
    const hy = [0, 0.14, 0.24, 0.08][wf];
    const sRise = [0, -0.45, -0.8, -0.3][wf];
    const gCrouch = shieldGuard ? 2 : 0;
    const bx = shieldGuard ? 11 : undefined;
    const by = shieldGuard ? -23 : undefined;
    if (isBare) {
      // Preserve class posture identity even when bare-handed at Lv.1
      if (classId === "chroma_mage") {
        const hoverCrouch = [-2.2, -3.0, -2.5, -1.9][wf];
        return { ...base, hy, crouch: hoverCrouch + gCrouch, fx: 8, fy: -20 + sRise, bx: bx ?? -4, by: by ?? -19 + sRise, ffx: -2, ffy: -8.2, fbx: -4, fby: -8.8, toeF: true, toeB: true };
      }
      if (classId === "bit_rogue") {
        return { ...base, hy, crouch: 3.4 + breath + gCrouch, lean: 4.0, fx: -4, fy: -14 + sRise, bx: bx ?? 9, by: by ?? -16 + sRise, ffx: 7, ffy: -3, fbx: -7, fby: -3, armsFront: true };
      }
      if (classId === "chroma_ranger") {
        return { ...base, hy, crouch: 1.4 + breath + gCrouch, lean: 1.5, yaw: facing < 0 ? 0.36 : -0.36, fx: 9, fy: -18 + sRise, bx: bx ?? 3, by: by ?? -18 + sRise, ffx: 6, ffy: -3, fbx: -5, fby: -3, armsFront: true };
      }
      return {
        ...base,
        hy,
        crouch: breath + gCrouch,
        fx: 7,
        fy: -17 + breath + sRise * 0.5,
        bx: bx ?? 11,
        by: by ?? -18 + breath + sRise * 0.5,
        ffx: classId === "prism_knight" ? 6 : -2,
        ffy: -3,
        fbx: classId === "prism_knight" ? -6 : 3,
        fby: -3,
        armsFront: true,
      };
    }
    if (classId === "chroma_mage") {
      // Smooth floating arcane hover idle (2-3px off ground, gentle sinusoidal bob)
      const hoverCrouch = [-2.4, -3.2, -2.7, -2.0][wf];
      return {
        ...base,
        hy,
        crouch: hoverCrouch + gCrouch,
        lean: 0.6,
        fx: 9,
        fy: -20 + sRise,
        bx: bx ?? -5,
        by: by ?? -20 + sRise,
        ffx: -2,
        ffy: -8.5,
        fbx: -5,
        fby: -9.2,
        toeF: true,
        toeB: true,
        sa: -1.35,
      };
    }
    if (classId === "pixel_tinker") {
      // Two-handed shoulder-angled carbine stance
      return {
        ...base,
        hy,
        crouch: 1.4 + breath + gCrouch,
        lean: 1.8,
        yaw: facing < 0 ? -0.18 : 0.18,
        fx: 11,
        fy: -19 + sRise,
        bx: bx ?? 5,
        by: by ?? -18 + sRise,
        ffx: 5,
        fbx: -5,
        armsFront: true,
        sa: -0.08,
      };
    }
    if (classId === "chroma_ranger") {
      // 45° angled hunter stance with bow lightly drawn
      const isBow = isBowWeapon(weaponName);
      return {
        ...base,
        hy,
        crouch: 1.4 + breath + gCrouch,
        lean: 1.2,
        yaw: facing < 0 ? 0.42 : -0.42,
        fx: 13,
        fy: -20 + sRise,
        bx: bx ?? (isBow ? 3 : 6),
        by: by ?? -19 + sRise,
        ffx: 6,
        fbx: -6,
        pull: isBow,
        nocked: isBow,
        armsFront: true,
        sa: -0.14,
      };
    }
    if (classId === "bit_rogue") {
      // Low shinobi crouch, forward dagger held in reverse grip
      return {
        ...base,
        hy,
        crouch: 3.6 + breath + gCrouch,
        lean: 4.4,
        fx: -6,
        fy: -14 + sRise,
        bx: bx ?? 9,
        by: by ?? -16 + sRise,
        ffx: 8,
        fbx: -7,
        sa: -2.55,
        sb: 0.35,
      };
    }
    // Prism Knight: grounded wide-footed heavy vanguard stance
    return {
      ...base,
      hy,
      crouch: 0.9 + breath + gCrouch,
      lean: 0.8,
      fx: 3,
      fy: -15 + sRise,
      bx: bx ?? 10,
      by: by ?? -18 + sRise,
      ffx: 6,
      fbx: -6,
      sa: -0.52,
    };
  }

  if (animState === "run") {
    const stride = getClassStrideSample(classId, wf, sprinting);
    const out: PoseRecord = {
      ...base,
      crouch: stride.crouch + (shieldGuard ? 1.5 : 0),
      lean: stride.lean,
      ...(typeof stride.y === "number" ? { y: stride.y } : {}),
      ffx: stride.ffx,
      ffy: stride.ffy,
      fbx: stride.fbx,
      fby: stride.fby,
      ...(stride.toeF ? { toeF: true } : {}),
      ...(stride.toeB ? { toeB: true } : {}),
    };

    if (isBare) {
      out.fx = 7 + stride.armShift;
      out.fy = -16 + (wf & 1);
      out.bx = shieldGuard ? 11 : 10 - stride.armShift;
      out.by = shieldGuard ? -23 : -16;
      out.armsFront = true;
      return out;
    }

    if (classId === "prism_knight") {
      // Shield braced forward on run; hugged across chest on sprint with plume/cape swept back
      out.fx = sprinting ? -5 : 2 + stride.armShift;
      out.fy = sprinting ? -16 : -15 + (wf & 1);
      out.bx = sprinting || shieldGuard ? 13 : 10 - Math.round(stride.armShift * 0.5);
      out.by = sprinting || shieldGuard ? -22 : -20;
      out.sa = sprinting ? -2.2 : -0.58;
      return out;
    }
    if (classId === "chroma_mage") {
      // Staff held angled at hip while gliding smoothly above ground
      out.fx = 11 + stride.armShift;
      out.fy = -23 + (wf & 1);
      out.bx = shieldGuard ? 11 : -6;
      out.by = shieldGuard ? -24 : -21;
      out.sa = sprinting ? -0.45 : -0.82;
      return out;
    }
    if (classId === "bit_rogue") {
      // Shinobi sprint with twin daggers swept cleanly behind
      out.fx = sprinting ? -10 : -8 + stride.armShift * 0.5;
      out.fy = -15 + (wf & 1);
      out.bx = shieldGuard ? 11 : sprinting ? -8 : 7 - stride.armShift * 0.5;
      out.by = shieldGuard ? -23 : -16;
      out.sa = sprinting ? -2.8 : -2.65;
      out.sb = sprinting ? -2.65 : 0.35;
      return out;
    }
    if (classId === "pixel_tinker") {
      // Steady stride with upper body locking particle cannon toward cursor!
      out.yaw = facing < 0 ? -0.16 : 0.16;
      out.fx = 13;
      out.fy = -21 + pitch * 5 + (wf & 1);
      out.bx = 6;
      out.by = -20 + (wf & 1);
      out.sa = pitch;
      out.armsFront = true;
      return out;
    }
    // chroma_ranger: 45° angled upper torso keeping bow/crossbow leveled toward cursor for crisp orb-walk!
    out.yaw = facing < 0 ? 0.28 : -0.28;
    out.fx = 14;
    out.fy = -22 + pitch * 5;
    out.bx = 4 - Math.round(stride.armShift * 0.5);
    out.by = -21 + pitch * 3;
    out.sa = pitch;
    out.armsFront = true;
    return out;
  }

  if (animState === "attack") {
    const atkPose = buildAttackPose(base, classId, attackKind, attackPhase, pitch, hasWeapon, weaponName, comboStep);
    return applyStrafeLegs(atkPose, classId, frameIdx, strafeDir, sprinting);
  }

  if (animState === "skill_e") {
    const ePose = buildSkillEPose(base, classId, attackPhase, pitch, hasWeapon, weaponName, skillRecast);
    return applyStrafeLegs(ePose, classId, frameIdx, strafeDir, sprinting);
  }

  if (animState === "ult_q") {
    return buildUltQPose(base, classId, attackPhase, pitch, hasWeapon, weaponName);
  }

  if (animState === "charge") {
    const mid = chargeTier >= 1;
    const peak = chargeTier >= 2;
    const isBow = isBowWeapon(weaponName);
    const aimedRanged = isGunWeapon(weaponName) || isCrossbowWeapon(weaponName);

    let chargePose: PoseRecord;
    if (!isBare && isBow) {
      // Ranger Charge: Full side profile, front foot planted firmly, 3 progressive draw tension tiers!
      chargePose = {
        ...base,
        crouch: peak ? 4.8 : mid ? 3.8 : 2.8,
        lean: peak ? -2.8 : mid ? -1.8 : -1.0,
        yaw: 0.42,
        fx: 16,
        fy: -23 + pitch * 6,
        bx: peak ? -2 : mid ? 1 : 3,
        by: -23 + pitch * 4,
        sa: pitch,
        pull: true,
        nocked: true,
        ffx: 11,
        fbx: -9,
      };
    } else if (!isBare && classId === "prism_knight") {
      // Knight Charge: Hold blade straight up skyward gathering light (brighter with chargeTier)
      chargePose = {
        ...base,
        two: true,
        crouch: peak ? 3.8 : mid ? 3.0 : 2.2,
        y: peak ? -1.8 : 0,
        lean: peak ? -3.0 : -1.8,
        fx: peak ? 4 : 5,
        fy: peak ? -42 : mid ? -39 : -36,
        bx: 6,
        by: peak ? -38 : -35,
        sa: -1.58,
        ffx: peak ? 10 : 8,
        fbx: peak ? -9 : -7,
      };
    } else if (!isBare && isStaffWeapon(weaponName)) {
      // Mage Charge: Both hands raise staff before chest while 3 orbs spin in front of staff tip!
      chargePose = {
        ...base,
        two: true,
        crouch: peak ? 1.2 : 2.0,
        y: peak ? -3.4 : mid ? -2.8 : -2.2,
        lean: peak ? -2.0 : -1.0,
        fx: 12,
        fy: peak ? -32 : -29,
        bx: 7,
        by: peak ? -27 : -25,
        sa: -1.38 + pitch * 0.35,
        ffx: -1,
        fbx: -6,
        toeF: true,
        toeB: true,
      };
    } else if (!isBare && classId === "bit_rogue") {
      // Rogue Charge: Half-step crouch back, crossed arms in front charging 5 shurikens on fingertips!
      chargePose = {
        ...base,
        crouch: peak ? 7.0 : mid ? 6.2 : 5.4,
        lean: peak ? 4.5 : 3.5,
        fx: 9,
        fy: -22,
        bx: 8,
        by: -21,
        sa: -0.85,
        sb: 2.25,
        armsFront: true,
        ffx: 9,
        fbx: -10,
      };
    } else if (!isBare && classId === "pixel_tinker") {
      // Tinker Charge: Wide planted stance clamping particle cannon with both hands as volt arcs pull in!
      chargePose = {
        ...base,
        two: true,
        crouch: peak ? 5.6 : mid ? 4.8 : 4.0,
        lean: peak ? 2.5 : 1.5,
        fx: 15,
        fy: -22 + pitch * 5,
        bx: 8,
        by: -21 + pitch * 4,
        sa: pitch,
        ffx: 11,
        fbx: -10,
        armsFront: true,
      };
    } else {
      chargePose = {
        ...base,
        crouch: peak ? 5.5 : 4,
        lean: aimedRanged ? (peak ? 2 : 1) : peak ? -4.5 : -3.5,
        fx: isBare ? (peak ? -8 : -7) : aimedRanged ? 14 : peak ? -9 : -8,
        fy: aimedRanged ? -22 + pitch * 5 : peak ? -21 : -20,
        bx: peak ? 5 : 6,
        by: -18,
        sa: aimedRanged ? pitch : peak ? -2.45 : -2.2,
        ffx: peak ? 9 : 7,
        fbx: peak ? -7 : -6,
        armsFront: isBare || aimedRanged,
      };
    }
    return applyStrafeLegs(chargePose, classId, frameIdx, strafeDir, sprinting);
  }

  // Class-specific 4-phase Dash choreography (push-off -> peak burst -> full extension -> brake skid)
  if (classId === "chroma_mage") {
    const mageY = [-2.5, -5.8, -5.2, -2.8][wf];
    const mageLean = [4, 7.5, 6.8, 3.8][wf];
    return {
      ...base,
      crouch: [1, -1.5, -1, 0.5][wf],
      y: mageY,
      lean: mageLean,
      fx: isBare ? 9 : 13,
      fy: -25,
      bx: -6,
      by: -22,
      sa: -0.52,
      ffx: -3,
      ffy: -4.5,
      fbx: -9,
      fby: -6,
      toeF: true,
      toeB: true,
    };
  }

  if (classId === "bit_rogue") {
    return {
      ...base,
      crouch: [6.5, 8.2, 7.8, 6.0][wf],
      y: [0.5, -1.5, -1.0, 0.5][wf],
      lean: [9, 12, 11, 7.5][wf],
      fx: -11,
      fy: -15,
      bx: -8,
      by: -18,
      sa: -2.85,
      sb: -2.65,
      ffx: [11, 15, 14, 10][wf],
      ffy: -3.5,
      fbx: [-10, -13, -12, -8][wf],
      fby: -4.5,
      toeB: true,
    };
  }

  if (classId === "chroma_ranger") {
    return {
      ...base,
      crouch: [4.2, 2.2, 2.8, 4.5][wf],
      y: [-1.5, -5.2, -4.2, -1.0][wf],
      lean: [5, 8, 7, 4][wf],
      fx: isBare ? 10 : 15,
      fy: -24,
      bx: -4,
      by: -20,
      sa: -0.25,
      ffx: [9, 12, 11, 9][wf],
      ffy: [-3, -6, -5, -2.5][wf],
      fbx: [-8, -11, -10, -7][wf],
      fby: -5,
      toeB: true,
      armsFront: true,
    };
  }

  if (classId === "pixel_tinker") {
    return {
      ...base,
      crouch: [5.5, 7.2, 6.8, 5.0][wf],
      y: [0, -1.5, -1.0, 0][wf],
      lean: [-1.5, -4.2, -3.5, -1.0][wf],
      fx: isBare ? 11 : 14,
      fy: -22,
      bx: 6,
      by: -20,
      sa: -0.08,
      ffx: [11, 15, 14, 10][wf],
      ffy: -1.5,
      fbx: [-7, -9, -9, -6][wf],
      fby: -4.5,
      armsFront: true,
    };
  }

  // Prism Knight Vanguard Shield-Shoulder Tackle
  return {
    ...base,
    crouch: [5.0, 6.2, 5.8, 4.5][wf],
    y: [0, -2.5, -1.8, 0][wf],
    lean: [6, 9.5, 8.5, 5][wf],
    fx: -9,
    fy: -15,
    bx: 15,
    by: -23,
    sa: -2.65,
    ffx: [10, 14, 13, 10][wf],
    ffy: -3.5,
    fbx: [-9, -12, -11, -8][wf],
    fby: -4.5,
    toeB: true,
  };
}

interface HeroBakeExtra {
  gender?: "male" | "female";
  attackKind?: HeroAttackKind;
  attackProgress?: number;
  comboStep?: 1 | 2 | 3;
  skillRecast?: boolean;
  sprinting?: boolean;
  strafeDir?: -1 | 0 | 1;
  aimAngle?: number;
  chargePct?: number;
  shieldGuard?: boolean;
  mageNextElement?: ElementType;
  featherEmpowered?: boolean;
}

function buildLoadoutKey(
  classId: ClassId,
  equipment: Partial<Record<EquipSlot, ItemInstance>>,
  animState: PixelfxHeroAnimState,
  frameIdx: number,
  facing: number,
  facingDir: string | undefined,
  rigScale: number,
  extra?: HeroBakeExtra
): { key: string; theme: PixelfxPosedTheme; pose: PoseRecord; wGlow: number } {
  const preset = CLASS_VISUAL_PRESETS[classId];
  const hDef = equipment.helmet ? ITEMS[equipment.helmet.defId] : undefined;
  const aDef = equipment.armor ? ITEMS[equipment.armor.defId] : undefined;
  const accDef = equipment.accessory ? ITEMS[equipment.accessory.defId] : undefined;
  const wInst = equipment.weapon;
  const wDef = wInst ? ITEMS[wInst.defId] : undefined;
  const helmetShape = resolveHeroGearShape("helmet", hDef?.visualStyle?.shape);
  const armorShape = resolveHeroGearShape("armor", aDef?.visualStyle?.shape);
  const bootsShape = resolveHeroGearShape("boots", aDef?.tier && aDef.tier >= 5 ? "void_step" : aDef?.tier && aDef.tier >= 3 ? "greaves" : "strider");
  const accessoryShape = resolveHeroGearShape("accessory", accDef?.visualStyle?.shape);

  const isBareHanded = !wDef;
  const isUnarmored = !aDef;
  const wRig = mapWeaponToRig(wDef, wInst, classId);

  const shellRamp = aDef
    ? rampFromHex(aDef.visualStyle?.primary ?? aDef.visualColor ?? RARITY_INFO[aDef.rarity].color)
    : preset.noviceTunic;
  const coreRamp = aDef
    ? rampFromHex(aDef.accentColor ?? aDef.visualColor ?? RARITY_INFO[aDef.rarity].color)
    : preset.noviceCore;

  // Keep unmistakable class headgear silhouette even on starter/novice sets while still transforming strongly with helmets!
  let headgear: PixelfxPosedTheme["headgear"] =
    classId === "chroma_ranger"
      ? "ranger_circlet"
      : classId === "pixel_tinker"
        ? "tinker_goggles"
        : "hair";
  let headRamp = preset.hairRamp;
  if (hDef) {
    const mappedHeadgear = helmetShape ? HERO_HEADGEAR_BY_SHAPE[helmetShape] : undefined;
    if (hDef.id === "hlm_prism_halo" || hDef.id === "sea_hlm_eclipse_halo") {
      headgear = "halo_crown";
      headRamp = preset.hairRamp;
    } else if (
      classId === "chroma_ranger" &&
      (hDef.id === "hlm_ranger_hood" || hDef.id === "ars_hlm_crystal_hawkeye" || helmetShape === "hood")
    ) {
      // Preserve Ranger's iconic wind-feather beret/circlet silhouette (never collapse back into Rogue's hood!)
      headgear = "ranger_circlet";
      headRamp = rampFromHex(hDef.visualStyle?.primary ?? hDef.visualColor ?? "#1f7a53");
    } else if (hDef.id === "hm_moss_hood") {
      headgear = classId === "chroma_ranger" ? "ranger_circlet" : "assassin_hood";
      headRamp = rampFromHex(hDef.visualStyle?.primary ?? "#16a34a");
    } else if (
      hDef.id === "hm_ash_visor" ||
      hDef.id === "hid_boss_prism_visor" ||
      hDef.id === "hlm_quartz_visor" ||
      hDef.id === "exo_helm_frost_gaze"
    ) {
      headgear = "dragon_helm";
      headRamp = rampFromHex(hDef.visualStyle?.primary ?? hDef.visualColor ?? "#26c4ff");
    } else if (
      hDef.id === "hm_eclipse_crown" ||
      hDef.id === "hid_craft_aethel_crown" ||
      hDef.id === "hlm_amber_crown" ||
      hDef.id === "exo_helm_storm_crown"
    ) {
      headgear = "royal_crown";
      headRamp = rampFromHex(hDef.accentColor ?? hDef.visualStyle?.primary ?? "#ffe066");
    } else if (hDef.id === "hlm_meadow_crest" || hDef.id === "sea_hlm_spring_crown") {
      headgear = "antler_crest";
      headRamp = rampFromHex(hDef.visualStyle?.primary ?? hDef.visualColor ?? "#44ee88");
    } else if (mappedHeadgear) {
      headgear = mappedHeadgear;
      headRamp = rampFromHex(
        hDef.visualStyle?.primary ?? hDef.visualColor ?? RARITY_INFO[hDef.rarity].color
      );
    } else if (hDef.rarity === "legendary") {
      headgear = "halo_crown";
      headRamp = preset.hairRamp;
    } else {
      headgear = preset.headgear;
      headRamp = rampFromHex(hDef.visualStyle?.primary ?? hDef.visualColor ?? RARITY_INFO[hDef.rarity].color);
    }
  }

  // Every class keeps a unique silhouette back accessory (only Prism Knight uses full warrior cape!)
  let backAccessory: PixelfxPosedTheme["backAccessory"] = aDef ? preset.backAccessory : "none";
  if (aDef) {
    if (
      aDef.id === "ar_aegis_mantle" ||
      aDef.id === "hid_craft_chroma_aegis" ||
      aDef.id === "arm_prism_mantle" ||
      aDef.id === "exo_armor_void_shroud"
    ) {
      backAccessory = "prism_wings";
    } else if (aDef.id === "ar_briar_cloak" || aDef.id === "hid_boss_warden_mantle") {
      backAccessory = "warden_roots";
    } else if (aDef.id === "arm_amber_aegis" || aDef.id === "exo_armor_magma_core") {
      backAccessory = classId === "chroma_mage" ? "chroma_halo" : "amber_thrusters";
    } else if (aDef.id === "b1_arm_crimson_ward") {
      backAccessory = "b1_crimson_ward";
    } else if (aDef.id === "ar_bloodstone_plate" || aDef.id === "sea_arm_winter_cloak") {
      backAccessory = classId === "prism_knight" ? "cape" : preset.backAccessory;
    } else if (armorShape === "mantle") {
      backAccessory = preset.backAccessory;
    } else if (aDef.rarity === "legendary") {
      backAccessory = "prism_wings";
    }
  }
  const cloakRamp = aDef
    ? rampFromHex(aDef.accentColor ?? aDef.visualColor ?? RARITY_INFO[aDef.rarity].color, "#0e0a1a", "#ffffff")
    : preset.cloakRamp;

  const bootsRamp = aDef
    ? rampFromHex(aDef.visualStyle?.primary ?? aDef.visualColor ?? RARITY_INFO[aDef.rarity].color)
    : NOVICE_BOOTS_RAMP;
  const armorAccent = aDef
    ? hex(aDef.accentColor ?? RARITY_INFO[aDef.rarity].color) >>> 0
    : hex(preset.markHex) >>> 0;

  const markCol =
    wInst && wInst.enhanceLevel >= 5 && wInst.infusedElement
      ? hex(ELEMENT_META[normalizeElement(wInst.infusedElement)].color) >>> 0
      : hex(preset.markHex) >>> 0;

  const eyeCol =
    hDef || aDef || wDef
      ? hex(preset.eyeHex) >>> 0
      : hex(preset.noviceEyeHex) >>> 0;

  const shielded = Boolean(wDef && preset.shieldedByWeapon);
  const asymmetricPauldron = classId === "prism_knight" && Boolean(aDef || shielded);
  const featherEmpowered = Boolean(classId === "chroma_ranger" && extra?.featherEmpowered);
  const mageNextEl =
    classId === "chroma_mage" && extra?.mageNextElement
      ? normalizeElement(extra.mageNextElement)
      : undefined;
  const mageOrbElementColor = mageNextEl ? (hex(ELEMENT_META[mageNextEl].color) >>> 0) : undefined;

  const gender: "male" | "female" = extra?.gender === "female" ? "female" : "male";
  const sprinting = Boolean(extra?.sprinting);
  const rigArmorShape: PixelfxPosedTheme["armorShape"] =
    classId === "chroma_mage" && armorShape === "mantle" ? "robe" : armorShape;

  const theme: PixelfxPosedTheme = {
    bareHands: isBareHanded,
    gender,
    headgear,
    backAccessory,
    armorShape: rigArmorShape,
    bootsShape,
    shielded,
    asymmetricPauldron,
    haloPhase: frameIdx & 3,
    featherEmpowered,
    mageOrbElementColor,
    weaponTier: wRig.weaponTier,
    weaponCursed: wRig.weaponCursed,
    eyeBlink: animState === "idle" && (frameIdx & 3) === 3,
    sprintBoost: sprinting && (animState === "run" || animState === "dash"),
    shell: shellRamp,
    core: coreRamp,
    head: headRamp,
    face: SKIN_RAMP,
    boots: bootsRamp,
    cloak: cloakRamp,
    hair: preset.hairRamp,
    shield: preset.shieldRamp,
    ink: INK_DEFAULT,
    seam: SEAM_DEFAULT,
    mark: markCol,
    eye: eyeCol,
    helmetAccent: hDef
      ? hex(hDef.accentColor ?? RARITY_INFO[hDef.rarity].color) >>> 0
      : hex(preset.markHex) >>> 0,
    armorAccent,
    weaponColors: wRig.weaponColors,
  };

  const defaultAttackKind: HeroAttackKind = isBareHanded
    ? "punch_1"
    : isStaffWeapon(wRig.weapon)
      ? "cast_1"
      : isBowWeapon(wRig.weapon)
        ? "bow_quick_shot"
        : isCrossbowWeapon(wRig.weapon)
          ? "crossbow_snap"
          : isGunWeapon(wRig.weapon)
            ? "shoot"
            : isDualDaggerWeapon(wRig.weapon)
              ? "flurry_1"
              : "slash_1";
  const attackKind = extra?.attackKind ?? defaultAttackKind;
  const clampedProg = Math.min(0.999, Math.max(0, extra?.attackProgress ?? (frameIdx % 4) * 0.25));
  const phase = Math.min(7, Math.max(0, Math.floor(clampedProg * 8)));
  const pitch = computeLocalPitch(extra?.aimAngle);
  const pitchBucket = pitch < -0.1 ? -1 : pitch > 0.1 ? 1 : 0;
  const cPct = extra?.chargePct ?? 0;
  const chargeTier = cPct >= 0.82 ? 2 : cPct >= 0.42 ? 1 : 0;
  const shieldGuard = Boolean(extra?.shieldGuard);
  const strafeDir: -1 | 0 | 1 = extra?.strafeDir === -1 ? -1 : extra?.strafeDir === 1 ? 1 : 0;
  const comboStep: 1 | 2 | 3 = extra?.comboStep === 3 ? 3 : extra?.comboStep === 2 ? 2 : 1;
  const skillRecast = Boolean(extra?.skillRecast);

  const pose = buildPoseForState(
    classId,
    animState,
    frameIdx,
    !isBareHanded,
    Boolean(wRig.offWeapon),
    wRig.weapon,
    facing,
    facingDir,
    attackKind,
    phase,
    pitch,
    chargeTier,
    shieldGuard,
    sprinting,
    strafeDir,
    comboStep,
    skillRecast
  );

  const elemTag = wInst?.infusedElement && (wInst.enhanceLevel ?? 0) >= 5 ? wInst.infusedElement : "";
  const enhTag = (wInst?.enhanceLevel ?? 0) >= 5 ? "glow" : "";
  const sigTag = mageNextEl ? `m:${mageNextEl}` : featherEmpowered ? "fe" : "";
  const dirTag = facingDir === "up" ? "U" : "F";
  const fSign = facing < 0 ? -1 : 1;
  const legTag = strafeDir !== 0 ? `:s${strafeDir}:${frameIdx & 3}` : "";
  const sprintTag = sprinting ? "1" : "0";
  const stateTag =
    animState === "attack"
      ? `${attackKind}:${comboStep}:${phase}:${pitchBucket}${legTag}`
      : animState === "skill_e"
        ? `e${skillRecast ? 2 : 1}:${phase}:${pitchBucket}${legTag}`
        : animState === "ult_q"
          ? `q:${phase}:${pitchBucket}`
          : animState === "charge"
            ? `chg:${chargeTier}:${pitchBucket}${legTag}`
            : animState === "run"
              ? `r:${frameIdx}:${sprintTag}:${shieldGuard ? 1 : 0}:${pitchBucket}`
              : `${frameIdx}:${shieldGuard ? 1 : 0}`;

  const key = [
    classId,
    gender,
    hDef?.id ?? "nh",
    aDef?.id ?? "na",
    wDef?.id ?? "nw",
    elemTag,
    enhTag,
    sigTag,
    isUnarmored ? "u" : "g",
    animState,
    stateTag,
    fSign,
    dirTag,
    rigScale.toFixed(2),
  ].join("|");

  return { key, theme, pose, wGlow: wRig.glowColor };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const { canvas, ctx } = createSafeCanvas(w, h);
  return [canvas, ctx];
}

function toBleachedColor(col: number): number {
  const a = col >>> 24;
  if (a === 0) return 0;
  const r = col & 0xff;
  const g = (col >>> 8) & 0xff;
  const b = (col >>> 16) & 0xff;
  const lum = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
  const br = Math.min(255, Math.round(lum * 0.92 + 10));
  const bg = Math.min(255, Math.round(lum * 0.95 + 12));
  const bb = Math.min(255, Math.round(lum * 1.03 + 16));
  return ((a << 24) | (bb << 16) | (bg << 8) | br) >>> 0;
}

function bakeFrame(
  pose: PoseRecord,
  theme: PixelfxPosedTheme,
  rigScale: number,
  wGlow: number,
  hasGlowBoost: boolean
): BakedPixelfxHero {
  const safeScale = clampFinite(rigScale, 0.25, 2.5, 0.62);
  const out = posedFn(pose, theme, safeScale);
  const uiHiScale = safeScale >= 1.2;
  const fullScale = safeScale >= 0.9;
  const w = uiHiScale ? 120 : fullScale ? 92 : 72;
  const h = uiHiScale ? 104 : fullScale ? 76 : 56;
  const anchorX = Math.floor(w / 2);
  const anchorY = uiHiScale ? 86 : fullScale ? 64 : 46;

  const frame: PixelfxFrame = createFrame(w, h, 0, 0);
  clearFrame(frame);

  const maskData = new Uint8Array(w * h);
  const pixels = new Uint32Array(w * h);

  for (let i = 0; i < out.n; i++) {
    const px = anchorX + out.xs[i];
    const py = anchorY + out.ys[i];
    if (px < 0 || py < 0 || px >= w || py >= h) continue;
    const idx = py * w + px;
    const c = out.color[i];
    frame.color[idx] = c;
    maskData[idx] = 1;
    pixels[idx] = c;
  }

  // Stamp additive pixelfx light glow spots (visor, orb, coil, weapon gem) into frame.light
  const glows = out.glows ?? [];
  for (const g of glows) {
    const gx = anchorX + g.x;
    const gy = anchorY + g.y;
    const rad = Math.max(2, Math.ceil(g.radius * (hasGlowBoost ? 1.35 : 1)));
    const cr = g.color & 0xff;
    const cg = (g.color >>> 8) & 0xff;
    const cb = (g.color >>> 16) & 0xff;
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const px = Math.round(gx + dx);
        const py = Math.round(gy + dy);
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const dist = Math.sqrt(dx * dx + dy * dy) / rad;
        if (dist > 1) continue;
        const k = (1 - dist) * (1 - dist) * (hasGlowBoost ? 0.85 : 0.58);
        const idx = py * w + px;
        const cur = frame.light[idx];
        const nr = Math.min(255, (cur & 255) + Math.round(cr * k));
        const ng = Math.min(255, ((cur >>> 8) & 255) + Math.round(cg * k));
        const nb = Math.min(255, ((cur >>> 16) & 255) + Math.round(cb * k));
        frame.light[idx] = ((255 << 24) | (nb << 16) | (ng << 8) | nr) >>> 0;
      }
    }
  }

  // Extra subtle aura rim on +5+ weapons / legendary / cursed gear
  if (hasGlowBoost && glows.length === 0) {
    const cr = wGlow & 0xff;
    const cg = (wGlow >>> 8) & 0xff;
    const cb = (wGlow >>> 16) & 0xff;
    const cy = Math.round(anchorY - 14 * safeScale);
    const rad = Math.max(1, Math.round(11 * safeScale));
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const px = anchorX + dx;
        const py = cy + dy;
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const dist = Math.sqrt(dx * dx + dy * dy) / rad;
        if (dist > 1) continue;
        const k = (1 - dist) * 0.28;
        const idx = py * w + px;
        frame.light[idx] = ((255 << 24) | (Math.round(cb * k) << 16) | (Math.round(cg * k) << 8) | Math.round(cr * k)) >>> 0;
      }
    }
  }

  const [colorCanvas, cCtx] = makeCanvas(w, h);
  if (cCtx) {
    const cImg = cCtx.createImageData(w, h);
    new Uint32Array(cImg.data.buffer).set(frame.color);
    cCtx.putImageData(cImg, 0, 0);
  }

  const [lightCanvas, lCtx] = makeCanvas(w, h);
  if (lCtx) {
    const lImg = lCtx.createImageData(w, h);
    const lDst = new Uint32Array(lImg.data.buffer);
    const lSrc = frame.light;
    for (let i = 0; i < lSrc.length; i++) {
      const px = lSrc[i];
      const r = px & 255;
      const g = (px >>> 8) & 255;
      const b = (px >>> 16) & 255;
      const a = r > g ? (r > b ? r : b) : (g > b ? g : b);
      if (a === 0) {
        lDst[i] = 0;
      } else {
        const inv = 255 / a;
        lDst[i] =
          ((a << 24) |
            (Math.min(255, (b * inv + 0.5) | 0) << 16) |
            (Math.min(255, (g * inv + 0.5) | 0) << 8) |
            Math.min(255, (r * inv + 0.5) | 0)) >>>
          0;
      }
    }
    lCtx.putImageData(lImg, 0, 0);
  }

  // Lazy-bake whiteCanvas, bleachedCanvas, and per-color tinted dash/silhouette canvases on first demand!
  let whiteCanvasCache: HTMLCanvasElement | null = null;
  let bleachedCanvasCache: HTMLCanvasElement | null = null;
  let tintedCanvasCache: Map<string, HTMLCanvasElement> | null = null;

  const ensureWhiteCanvas = (): HTMLCanvasElement => {
    if (whiteCanvasCache) return whiteCanvasCache;
    const [wc, wCtx] = makeCanvas(w, h);
    if (wCtx) {
      const wImg = wCtx.createImageData(w, h);
      const wBuf = new Uint32Array(wImg.data.buffer);
      for (let i = 0; i < pixels.length; i++) {
        if ((pixels[i] >>> 24) > 128) wBuf[i] = 0xffffffff;
      }
      wCtx.putImageData(wImg, 0, 0);
    }
    whiteCanvasCache = wc;
    return wc;
  };

  const ensureBleachedCanvas = (): HTMLCanvasElement => {
    if (bleachedCanvasCache) return bleachedCanvasCache;
    const [bc, bCtx] = makeCanvas(w, h);
    if (bCtx) {
      const bImg = bCtx.createImageData(w, h);
      const bBuf = new Uint32Array(bImg.data.buffer);
      for (let i = 0; i < pixels.length; i++) {
        const col = pixels[i];
        if ((col >>> 24) > 128) bBuf[i] = toBleachedColor(col);
      }
      bCtx.putImageData(bImg, 0, 0);
    }
    bleachedCanvasCache = bc;
    return bc;
  };

  const getTintedCanvas = (colorHex: string): HTMLCanvasElement => {
    if (!tintedCanvasCache) tintedCanvasCache = new Map();
    const existing = tintedCanvasCache.get(colorHex);
    if (existing) return existing;
    // Cap per-frame tint variants cleanly (dash needs 2, silhouette 1, rogue glitch 2)
    if (tintedCanvasCache.size >= 6) {
      const oldest = tintedCanvasCache.keys().next().value;
      if (oldest !== undefined) {
        releaseCanvas(tintedCanvasCache.get(oldest));
        tintedCanvasCache.delete(oldest);
      }
    }
    const tintU32 = (hex(colorHex) | 0xff000000) >>> 0;
    const [tc, tCtx] = makeCanvas(w, h);
    if (tCtx) {
      const tImg = tCtx.createImageData(w, h);
      const tBuf = new Uint32Array(tImg.data.buffer);
      for (let i = 0; i < pixels.length; i++) {
        if ((pixels[i] >>> 24) > 128) tBuf[i] = tintU32;
      }
      tCtx.putImageData(tImg, 0, 0);
    }
    tintedCanvasCache.set(colorHex, tc);
    return tc;
  };

  return {
    w,
    h,
    anchorX,
    anchorY,
    colorCanvas,
    lightCanvas,
    get bleachedCanvas() {
      return ensureBleachedCanvas();
    },
    get whiteCanvas() {
      return ensureWhiteCanvas();
    },
    hasWhiteCanvas() {
      return whiteCanvasCache !== null;
    },
    hasBleachedCanvas() {
      return bleachedCanvasCache !== null;
    },
    getTintedCanvas,
    getTintedCount() {
      return tintedCanvasCache ? tintedCanvasCache.size : 0;
    },
    dispose() {
      releaseCanvas(colorCanvas);
      releaseCanvas(lightCanvas);
      if (whiteCanvasCache) {
        releaseCanvas(whiteCanvasCache);
        whiteCanvasCache = null;
      }
      if (bleachedCanvasCache) {
        releaseCanvas(bleachedCanvasCache);
        bleachedCanvasCache = null;
      }
      if (tintedCanvasCache) {
        for (const tc of tintedCanvasCache.values()) {
          releaseCanvas(tc);
        }
        tintedCanvasCache.clear();
        tintedCanvasCache = null;
      }
    },
    actor: {
      mask: { w, h, data: maskData },
      pixels,
      x: -anchorX,
      y: -anchorY,
      w,
      h,
      head: [0, -Math.round(30 * safeScale)],
      chest: [0, -Math.round(21 * safeScale)],
    },
  };
}

const FRAME_CACHE = new Map<string, BakedPixelfxHero>();
const MAX_CACHE_SIZE = 420;

export function getPixelfxHeroCacheStats(): {
  size: number;
  maxSize: number;
  whiteBakedCount: number;
  bleachedBakedCount: number;
  tintedCanvasCount: number;
  accessorySpriteCount: number;
} {
  let whiteBakedCount = 0;
  let bleachedBakedCount = 0;
  let tintedCanvasCount = 0;
  for (const baked of FRAME_CACHE.values()) {
    if (baked.hasWhiteCanvas()) whiteBakedCount++;
    if (baked.hasBleachedCanvas()) bleachedBakedCount++;
    tintedCanvasCount += baked.getTintedCount();
  }
  return {
    size: FRAME_CACHE.size,
    maxSize: MAX_CACHE_SIZE,
    whiteBakedCount,
    bleachedBakedCount,
    tintedCanvasCount,
    accessorySpriteCount: ACCESSORY_SPRITE_CACHE.size,
  };
}

export function getOrBakePixelfxHero(
  classId: ClassId,
  equipment: Partial<Record<EquipSlot, ItemInstance>>,
  animState: PixelfxHeroAnimState,
  frameIdx: number,
  facing: number,
  facingDir: string | undefined,
  rigScale: number,
  extra?: HeroBakeExtra
): BakedPixelfxHero {
  const safeRigScale = clampFinite(rigScale, 0.25, 2.5, 0.62);
  const built = buildLoadoutKey(classId, equipment, animState, frameIdx, facing, facingDir, safeRigScale, extra);
  let baked = FRAME_CACHE.get(built.key);
  if (baked) {
    // True LRU recency refresh
    FRAME_CACHE.delete(built.key);
    FRAME_CACHE.set(built.key, baked);
    return baked;
  }
  if (FRAME_CACHE.size >= MAX_CACHE_SIZE) {
    const oldest = FRAME_CACHE.keys().next().value;
    if (oldest !== undefined) {
      FRAME_CACHE.get(oldest)?.dispose?.();
      FRAME_CACHE.delete(oldest);
    }
  }
  const wInst = equipment.weapon;
  const wDef = wInst ? ITEMS[wInst.defId] : undefined;
  const hasGlowBoost = Boolean(
    (wInst && wInst.enhanceLevel >= 5) ||
      wDef?.rarity === "epic" ||
      wDef?.rarity === "legendary" ||
      wDef?.rarity === "cursed"
  );
  baked = bakeFrame(built.pose, built.theme, safeRigScale, built.wGlow, hasGlowBoost);
  FRAME_CACHE.set(built.key, baked);
  return baked;
}

const MAGE_ORB_COLORS = ["#ff6b3d", "#5ef2ff", "#ffe066"] as const;
const RAINBOW_HALO_COLORS = ["#ff4d6d", "#ff9e3d", "#ffe066", "#38e89e", "#5ef2ff", "#6e8bff", "#d066ff"] as const;
const RAINBOW_GLINT_COLS = ["#ff5a7e", "#ffe066", "#6effa8", "#5ef2ff", "#c266ff"];
const MAGE_ORBIT_DEFAULT_COLS = ["#ff5a36", "#5ef2ff", "#ffe066"];

/**
 * Stamps a crisp stepped multi-band pixel-art crescent smear (outer elemental crescent +
 * mid saturated band + hot white leading edge + trailing pixel spark motes) onto pixel grid.
 */
function drawPixelCrescent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  bandPx: number,
  aStart: number,
  aEnd: number,
  outerCol: string,
  midCol: string,
  unit: number,
  reverse = false
) {
  const span = Math.abs(aEnd - aStart);
  const steps = Math.max(10, Math.min(28, Math.ceil((radius * span) / Math.max(1, unit * 1.4))));
  // Band 1: Outer elemental crescent trail
  ctx.fillStyle = outerCol;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = reverse ? 1 - t : t;
    const a = aStart + (aEnd - aStart) * t;
    const taper = Math.sin(t * Math.PI) * (0.45 + 0.55 * u);
    const thick = Math.max(1, Math.round(bandPx * taper));
    const px = Math.round(cx + Math.cos(a) * radius);
    const py = Math.round(cy + Math.sin(a) * radius);
    ctx.fillRect(px - Math.floor((thick * unit) / 2), py - Math.floor((thick * unit) / 2), thick * unit, thick * unit);
  }
  // Band 2: Mid saturated inner band
  ctx.fillStyle = midCol;
  const rMid = Math.max(2, radius - unit * 1.4);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const u = reverse ? 1 - t : t;
    if (u < 0.16) continue;
    const a = aStart + (aEnd - aStart) * t;
    const px = Math.round(cx + Math.cos(a) * rMid);
    const py = Math.round(cy + Math.sin(a) * rMid);
    ctx.fillRect(px, py, unit * 2, unit);
  }
  // Band 3: Hot white leading razor edge
  ctx.fillStyle = "#ffffff";
  const rLead = radius + unit * 0.4;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = reverse ? 1 - t : t;
    if (u < 0.34) continue;
    const a = aStart + (aEnd - aStart) * t;
    const px = Math.round(cx + Math.cos(a) * rLead);
    const py = Math.round(cy + Math.sin(a) * rLead);
    ctx.fillRect(px, py, unit, unit);
  }
  // Band 4: Trailing pixel spark motes detaching behind the swing arc
  for (let m = 0; m < 4; m++) {
    const t = 0.12 + m * 0.22;
    const a = aStart + (aEnd - aStart) * t;
    const mr = radius + (m % 2 === 0 ? 2.5 : -2.2) * unit;
    const sx = Math.round(cx + Math.cos(a) * mr);
    const sy = Math.round(cy + Math.sin(a) * mr);
    ctx.fillStyle = m % 2 === 0 ? "#ffffff" : outerCol;
    ctx.fillRect(sx, sy, unit, unit);
  }
}

function drawPixelSlashLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  outerCol: string,
  unit: number,
  thick = 2
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const steps = Math.max(6, Math.min(24, Math.ceil(dist / Math.max(1, unit * 1.4))));
  ctx.fillStyle = outerCol;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w = Math.max(1, Math.round(thick * Math.sin(t * Math.PI))) * unit;
    ctx.fillRect(Math.round(x1 + dx * t - w * 0.5), Math.round(y1 + dy * t - w * 0.5), w, w);
  }
  ctx.fillStyle = "#ffffff";
  for (let i = 2; i < steps - 1; i++) {
    const t = i / steps;
    ctx.fillRect(Math.round(x1 + dx * t), Math.round(y1 + dy * t), unit, unit);
  }
}

/**
 * Lightweight 2-frame stepped pixel-art elemental/weapon Smear Arc overlay drawn INSIDE the
 * single merged "lighter" pass during the active peak window of attack / skill_e / ult_q —
 * zero extra baked frames and zero extra composite switches!
 */
function drawWeaponSmearArc(
  ctx: CanvasRenderingContext2D,
  classId: ClassId,
  animState: PixelfxHeroAnimState,
  attackKind: HeroAttackKind | undefined,
  attackProgress: number,
  comboStep: 1 | 2 | 3,
  skillRecast: boolean,
  attackElement: ElementType | null | undefined,
  x: number,
  y: number,
  facing: number,
  aimAngle: number | undefined,
  rigScale: number,
  drawScale: number
) {
  const isAttackPeak = animState === "attack" && attackProgress >= 0.22 && attackProgress <= 0.54;
  const isSkillPeak = animState === "skill_e" && attackProgress >= 0.24 && attackProgress <= 0.62;
  const isUltPeak = animState === "ult_q" && attackProgress >= 0.34 && attackProgress <= 0.68;
  if (!isAttackPeak && !isSkillPeak && !isUltPeak) return;

  const s = (rigScale / 0.62) * drawScale;
  const unit = Math.max(1, Math.round(drawScale));
  const f = facing < 0 ? -1 : 1;
  const ang = aimAngle ?? (f < 0 ? Math.PI : 0);
  const cosA = Math.cos(ang);
  const sinA = Math.sin(ang);
  const cx = x;
  const cy = y - 13 * s;
  const elemCol = attackElement ? ELEMENT_META[normalizeElement(attackElement)].color : null;
  const prevAlpha = ctx.globalAlpha;

  if (classId === "prism_knight") {
    if (animState === "skill_e" && skillRecast) {
      // E2 Shield-Snap horizontal Prism Beam streak!
      ctx.globalAlpha = prevAlpha * 0.88;
      drawPixelSlashLine(
        ctx,
        cx + cosA * 7 * s,
        cy + sinA * 7 * s,
        cx + cosA * 34 * s,
        cy + sinA * 34 * s,
        elemCol ?? "#5ef2ff",
        unit,
        3
      );
      ctx.fillStyle = "#ffe066";
      ctx.fillRect(Math.round(cx + cosA * 22 * s - sinA * 4 * s), Math.round(cy + sinA * 22 * s + cosA * 4 * s), unit, unit);
      ctx.fillRect(Math.round(cx + cosA * 28 * s + sinA * 3 * s), Math.round(cy + sinA * 28 * s - cosA * 3 * s), unit, unit);
    } else if (comboStep === 3 || attackKind === "cleave" || attackKind === "overhead_slam") {
      // N3 Finisher / Slam: Bold stepped multi-band Quake-Gold crescent cleave!
      ctx.globalAlpha = prevAlpha * 0.88;
      drawPixelCrescent(ctx, cx, cy + 4 * s, 21 * s, 3.2, ang - 0.95, ang + 0.95, elemCol ?? "#ffbe44", "#fff099", unit, false);
    } else {
      // N1 / N2: Crisp gold-white stepped pixel crescent (reverses sweep on N2!)
      const rev = comboStep === 2 || attackKind === "slash_2";
      ctx.globalAlpha = prevAlpha * 0.86;
      drawPixelCrescent(
        ctx,
        cx,
        cy,
        18 * s,
        2.6,
        ang + (rev ? -1.15 : -0.95),
        ang + (rev ? 0.95 : 1.15),
        elemCol ?? "#ffe885",
        "#5ef2ff",
        unit,
        rev
      );
    }
  } else if (classId === "bit_rogue") {
    if (comboStep === 2 || attackKind === "flurry_2" || attackKind === "dual_cross_slash" || (animState === "skill_e" && skillRecast)) {
      // Dual-blade stepped pixel X-Cross Smear (Cyan + Violet + hot white cross core)
      ctx.globalAlpha = prevAlpha * 0.9;
      const toW = (lx: number, ly: number): [number, number] => [cx + lx * cosA - ly * sinA, cy + lx * sinA + ly * cosA];
      const [a1x, a1y] = toW(4 * s, -12 * s);
      const [a2x, a2y] = toW(22 * s, 10 * s);
      const [b1x, b1y] = toW(4 * s, 10 * s);
      const [b2x, b2y] = toW(22 * s, -12 * s);
      drawPixelSlashLine(ctx, a1x, a1y, a2x, a2y, elemCol ?? "#2ef2ff", unit, 2);
      drawPixelSlashLine(ctx, b1x, b1y, b2x, b2y, "#c066ff", unit, 2);
    } else if (comboStep === 3 || attackKind === "spin") {
      // Low 360° stepped Wind-Glitch cyclone crescent
      ctx.globalAlpha = prevAlpha * 0.82;
      drawPixelCrescent(ctx, cx, cy + 2 * s, 19 * s, 2.4, ang, ang + Math.PI * 1.65, elemCol ?? "#5ef2ff", "#b855ff", unit, false);
    } else {
      // N1: Razor stepped cyan thrust streak + trailing spark motes
      ctx.globalAlpha = prevAlpha * 0.9;
      drawPixelSlashLine(ctx, cx + cosA * 7 * s, cy + sinA * 7 * s, cx + cosA * 24 * s, cy + sinA * 24 * s, elemCol ?? "#2ef2ff", unit, 2);
      ctx.fillStyle = "#b855ff";
      ctx.fillRect(Math.round(cx + cosA * 11 * s - sinA * 3 * s), Math.round(cy + sinA * 11 * s + cosA * 3 * s), unit, unit);
    }
  } else if (classId === "pixel_tinker") {
    const isHeavy = comboStep === 3 || attackKind === "shoot_heavy" || attackKind === "beam";
    const mx = Math.round(cx + cosA * 13 * s);
    const my = Math.round(cy + sinA * 13 * s);
    ctx.globalAlpha = prevAlpha * 0.92;
    if (isHeavy) {
      // N3 / Heavy: Stepped pixel plasma-star chamber burst + radial spark motes
      ctx.fillStyle = elemCol ?? "#5ef2ff";
      ctx.fillRect(mx - unit * 4, my - unit * 2, unit * 8, unit * 4);
      ctx.fillRect(mx - unit * 2, my - unit * 4, unit * 4, unit * 8);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(mx - unit * 2, my - unit, unit * 4, unit * 2);
      ctx.fillRect(mx - unit, my - unit * 2, unit * 2, unit * 4);
      ctx.fillStyle = "#ffe066";
      ctx.fillRect(mx + Math.round(cosA * 6 * s), my + Math.round(sinA * 6 * s) - unit * 3, unit, unit);
      ctx.fillRect(mx + Math.round(cosA * 5 * s), my + Math.round(sinA * 5 * s) + unit * 3, unit, unit);
    } else {
      // N1 / N2: Crisp stepped muzzle cross-flare
      ctx.fillStyle = elemCol ?? "#ffe066";
      ctx.fillRect(mx - unit * 2, my - unit, unit * 5, unit * 2);
      ctx.fillRect(mx, my - unit * 2, unit * 2, unit * 4);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(mx, my - unit, unit * 2, unit * 2);
    }
  } else if (classId === "chroma_ranger") {
    ctx.globalAlpha = prevAlpha * 0.86;
    if (animState === "skill_e") {
      // Acrobatic tumble stepped crescent wind smear!
      drawPixelCrescent(ctx, cx, cy + 2 * s, 16 * s, 2.2, -Math.PI * 0.85, Math.PI * 0.45, elemCol ?? "#38e89e", "#6effa8", unit, false);
    } else {
      const isN3 = comboStep === 3 || attackKind === "bow_long_pierce";
      drawPixelCrescent(
        ctx,
        cx + cosA * 4 * s,
        cy + sinA * 4 * s,
        (isN3 ? 15 : 12) * s,
        isN3 ? 2.4 : 1.8,
        ang - 0.68,
        ang + 0.68,
        isN3 ? "#ffe066" : (elemCol ?? "#38e89e"),
        "#6effa8",
        unit,
        false
      );
      if (isN3) {
        drawPixelSlashLine(ctx, cx + cosA * 10 * s, cy + sinA * 10 * s, cx + cosA * 22 * s, cy + sinA * 22 * s, "#ffe066", unit, 2);
      }
    }
  } else if (classId === "chroma_mage") {
    const col = elemCol ?? (comboStep === 1 ? "#ff6b3d" : comboStep === 2 ? "#5ef2ff" : "#ffe066");
    ctx.globalAlpha = prevAlpha * 0.85;
    drawPixelCrescent(
      ctx,
      cx + cosA * 4 * s,
      cy + sinA * 4 * s,
      (comboStep === 3 ? 17 : 13) * s,
      comboStep === 3 ? 2.5 : 2.0,
      ang - 0.8,
      ang + 0.8,
      col,
      "#ff9ef2",
      unit,
      comboStep === 2
    );
  }

  ctx.globalAlpha = prevAlpha;
}

/**
 * Class-signature lightweight pixel overlays rendered directly around the baked hero sprite
 * (zero extra baked frames, 60fps fast; additive "glow" layer runs inside the shared lighter pass).
 */
function drawClassAnimOverlays(
  ctx: CanvasRenderingContext2D,
  opts: {
    classId: ClassId;
    animState: PixelfxHeroAnimState;
    attackProgress: number;
    comboStep: 1 | 2 | 3;
    skillRecast: boolean;
    sprinting: boolean;
    strafeDir: -1 | 0 | 1;
    huntActive: boolean;
    chargePct: number;
    x: number;
    y: number;
    facing: number;
    aimAngle: number | undefined;
    rigScale: number;
    drawScale: number;
    time: number;
  },
  layer: "back" | "front" | "glow"
) {
  const {
    classId,
    animState,
    attackProgress,
    comboStep,
    skillRecast,
    sprinting,
    strafeDir,
    huntActive,
    chargePct,
    x,
    y,
    facing,
    aimAngle,
    rigScale,
    drawScale,
    time,
  } = opts;
  const s = (rigScale / 0.62) * drawScale;
  const unit = Math.max(1, Math.round(drawScale));
  const f = facing < 0 ? -1 : 1;

  ctx.save();

  if (classId === "chroma_mage") {
    if (layer === "back" && animState !== "charge" && animState !== "ult_q") {
      // 3 floating elemental orbs behind Mage's back (Fire / Ice / Volt), flashing bright on N3!
      const n3Flash = animState === "attack" && comboStep === 3 && attackProgress >= 0.18 && attackProgress <= 0.62;
      for (let i = 0; i < 3; i++) {
        const a = time * 2.8 + (i * Math.PI * 2) / 3;
        const ox = Math.round(x - f * 7 * s + Math.cos(a) * 4 * s);
        const oy = Math.round(y - (17 + i * 3) * s + Math.sin(a * 1.4) * 2 * s);
        const sz = n3Flash ? unit * 3 : unit * 2;
        ctx.fillStyle = "#100c18";
        ctx.fillRect(ox - unit, oy - unit, sz + unit * 2, sz + unit * 2);
        ctx.fillStyle = MAGE_ORB_COLORS[i];
        ctx.fillRect(ox, oy, sz, sz);
        if (n3Flash) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(ox + Math.floor(unit * 0.5), oy + Math.floor(unit * 0.5), unit, unit);
        }
      }
    }
    if (layer === "front" && animState === "charge") {
      // Charge: 3 orbs converge spinning in a tight ring in front of staff tip!
      const ang = aimAngle ?? (f < 0 ? Math.PI : 0);
      const rcx = x + Math.cos(ang) * 14 * s;
      const rcy = y - 16 * s + Math.sin(ang) * 6 * s;
      const ringR = Math.max(3, (7 - chargePct * 3) * s);
      for (let i = 0; i < 3; i++) {
        const a = time * 11 + (i * Math.PI * 2) / 3;
        const ox = Math.round(rcx + Math.cos(a) * ringR);
        const oy = Math.round(rcy + Math.sin(a) * ringR);
        ctx.fillStyle = MAGE_ORB_COLORS[i];
        ctx.fillRect(ox - unit, oy - unit, unit * 2, unit * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(ox, oy, unit, unit);
      }
    }
    if (layer === "front" && animState === "ult_q") {
      // Ult Q: 7-color overhead celestial halo!
      const hy = y - 34 * s;
      for (let i = 0; i < RAINBOW_HALO_COLORS.length; i++) {
        const a = time * 6 + (i * Math.PI * 2) / RAINBOW_HALO_COLORS.length;
        const hx = Math.round(x + Math.cos(a) * 11 * s);
        const hpy = Math.round(hy + Math.sin(a) * 3.5 * s);
        ctx.fillStyle = RAINBOW_HALO_COLORS[i];
        ctx.fillRect(hx - unit, hpy - unit, unit * 2, unit * 2);
      }
    }
  } else if (classId === "prism_knight") {
    if (layer === "glow" && animState === "charge") {
      // Charge: Vertical glowing blade beam scaling with chargePct!
      const glowH = Math.round((8 + chargePct * 14) * s);
      ctx.fillStyle = chargePct >= 0.82 ? "#ffe066" : "#5ef2ff";
      ctx.globalAlpha = 0.55 + chargePct * 0.4;
      ctx.fillRect(Math.round(x + f * 2 * s - unit), Math.round(y - 24 * s - glowH), unit * 3, glowH);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(Math.round(x + f * 2 * s), Math.round(y - 24 * s - glowH), unit, glowH);
    }
    if (layer === "front" && animState === "skill_e" && !skillRecast) {
      // E1: Hexagonal light grid barrier ahead of shield!
      const gx = Math.round(x + f * 12 * s);
      const gy = Math.round(y - 14 * s);
      ctx.strokeStyle = "#5ef2ff";
      ctx.lineWidth = unit;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + Math.PI / 6;
        const px = gx + Math.cos(a) * 7 * s;
        const py = gy + Math.sin(a) * 9 * s;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 224, 102, 0.35)";
      ctx.fill();
    }
    if (layer === "back" && animState === "ult_q" && attackProgress >= 0.34) {
      // Ult Q: Expanding 16-bit pixel rainbow shockwave ring around planted sword!
      const expand = Math.min(1, (attackProgress - 0.34) / 0.66);
      const rx = (10 + expand * 24) * s;
      const ry = (4 + expand * 9) * s;
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = RAINBOW_HALO_COLORS[(Math.floor(time * 16) + i * 2) % RAINBOW_HALO_COLORS.length];
        ctx.globalAlpha = Math.max(0.15, (1 - expand) * 0.85);
        const crx = Math.max(2, rx - i * 3 * s);
        const cry = Math.max(1, ry - i * 1.2 * s);
        const segs = 18;
        for (let k = 0; k < segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          ctx.fillRect(Math.round(x + Math.cos(a) * crx), Math.round(y - 2 * s + Math.sin(a) * cry), unit * 2, unit);
        }
      }
    }
  } else if (classId === "bit_rogue") {
    if (layer === "front" && animState === "charge") {
      // Charge: 5 glowing shuriken stars fanned at crossed fingertips!
      const fx = x + f * 6 * s;
      const fy = y - 14 * s;
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.28;
        const sx = Math.round(fx + Math.cos(a) * f * (5 + chargePct * 3) * s);
        const sy = Math.round(fy + Math.sin(a) * 7 * s);
        ctx.fillStyle = chargePct >= 0.82 ? "#ffe066" : "#2ef2ff";
        ctx.fillRect(sx - unit, sy - unit, unit * 2, unit * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(sx, sy, unit, unit);
      }
    }
    if (layer === "glow" && animState === "ult_q" && attackProgress >= 0.26 && attackProgress <= 0.64) {
      // Ult Q: 3 crisscrossing neon slash streaks during brief vanish-blink!
      ctx.lineWidth = Math.max(1.5, Math.round(2 * drawScale));
      const streaks: readonly [number, number, number, number, string][] = [
        [-16, -24, 16, -4, "#2ef2ff"],
        [16, -24, -16, -6, "#ff2e63"],
        [-18, -14, 18, -16, "#c066ff"],
      ];
      for (const [x1, y1, x2, y2, col] of streaks) {
        ctx.strokeStyle = col;
        ctx.beginPath();
        ctx.moveTo(x + x1 * s, y + y1 * s);
        ctx.lineTo(x + x2 * s, y + y2 * s);
        ctx.stroke();
      }
    }
  } else if (classId === "pixel_tinker") {
    if (layer === "back" && sprinting && animState === "run") {
      // Sprint: Small cyan exhaust sparks flickering from backpack!
      const flick = Math.floor(time * 24) % 3;
      const ex = Math.round(x - f * (8 + flick * 2) * s);
      const ey = Math.round(y - 13 * s + (flick - 1) * unit);
      ctx.fillStyle = "#5ef2ff";
      ctx.fillRect(ex, ey, unit * 2, unit);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(ex + f * unit, ey, unit, unit);
    }
    if (layer === "front" && animState === "charge") {
      // Charge: Inward-pulling [Volt] arcs converging on particle cannon barrel!
      const ang = aimAngle ?? (f < 0 ? Math.PI : 0);
      const bx = x + Math.cos(ang) * 13 * s;
      const by = y - 14 * s + Math.sin(ang) * 5 * s;
      for (let i = 0; i < 3; i++) {
        const a = time * 14 + (i * Math.PI * 2) / 3;
        const dist = (1 - ((time * 4 + i * 0.33) % 1)) * 9 * s;
        ctx.fillStyle = i === 0 ? "#ffffff" : "#5ef2ff";
        ctx.fillRect(Math.round(bx + Math.cos(a) * dist), Math.round(by + Math.sin(a) * dist), unit * 2, unit);
      }
    }
    if (layer === "front" && animState === "ult_q") {
      // Ult Q: Cyan radial pulse rings emitting from backpack antenna!
      const ax = Math.round(x - f * 5 * s);
      const ay = Math.round(y - 24 * s);
      const rad = (4 + ((time * 18) % 12)) * s;
      ctx.strokeStyle = "#5ef2ff";
      ctx.lineWidth = unit;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(ax, ay, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (classId === "chroma_ranger") {
    if (layer === "back" && (animState === "run" || strafeDir !== 0)) {
      // Hood feather & half-cape pixel tail fluttering opposite movement vector!
      const trailSign = strafeDir === -1 ? f : -f;
      const wave = Math.round(Math.sin(time * (sprinting ? 22 : 14)) * unit);
      const tx = Math.round(x + trailSign * 7 * s);
      const ty = Math.round(y - 22 * s + wave);
      ctx.fillStyle = huntActive ? "#ffe066" : "#38e89e";
      ctx.fillRect(tx, ty, unit * 3, unit);
      ctx.fillStyle = "#5ef2ff";
      ctx.fillRect(tx + trailSign * unit * 2, ty + unit, unit * 2, unit);
    }
    if (layer === "glow" && animState === "charge") {
      // Charge: 3-tier bowstring charge glow (white -> emerald -> bright gold)!
      const tierCol = chargePct >= 0.82 ? "#ffe066" : chargePct >= 0.42 ? "#38e89e" : "#ffffff";
      const ang = aimAngle ?? (f < 0 ? Math.PI : 0);
      const ax = Math.round(x + Math.cos(ang) * 11 * s);
      const ay = Math.round(y - 14 * s + Math.sin(ang) * 5 * s);
      ctx.fillStyle = tierCol;
      ctx.fillRect(ax - unit * 2, ay - unit, unit * 4, unit * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(ax - unit, ay, unit * 2, unit);
    }
    if (layer === "front" && animState === "ult_q") {
      // Ult Q: Expanding 16-bit emerald wind ring!
      const rad = (6 + attackProgress * 20) * s;
      const ry = rad * 0.45;
      ctx.fillStyle = "#38e89e";
      ctx.globalAlpha = Math.max(0.2, 1 - attackProgress * 0.75);
      const segs = 16;
      for (let k = 0; k < segs; k++) {
        const a = (k / segs) * Math.PI * 2;
        ctx.fillRect(Math.round(x + Math.cos(a) * rad), Math.round(y - 10 * s + Math.sin(a) * ry), unit * 2, unit);
      }
    }
  }

  ctx.restore();
}

/**
 * Renders the full 3D-rigged & shaded `pixelfx` character model (with dynamic 5-slot gear,
 * 7-state animations, Strafe & Kite upper/lower split, 2-frame Smear Arcs, cached dash echo
 * tints, merged single-pass additive light buffer, pre-baked 7x7 orbiting accessory sprite,
 * and bespoke per-class live signature effects) onto any 2D canvas.
 */
export function drawPixelfxHero(ctx: CanvasRenderingContext2D, opts: PixelfxHeroDrawOptions) {
  if (!ctx || !Number.isFinite(opts.x) || !Number.isFinite(opts.y)) return;

  const {
    classId,
    gender = "male",
    equipment,
    x,
    y,
    facing,
    facingDir = facing < 0 ? "left" : "right",
    animState = "idle",
    attackKind,
    attackProgress = 0,
    comboStep = 1,
    skillRecast = false,
    sprinting = false,
    strafeDir = 0,
    turnFlash = false,
    huntActive = false,
    attackElement = null,
    aimAngle,
    dashAngle,
    chargePct = 0,
    shieldGuard,
    hitFlash = false,
    bleached = false,
    silhouette = false,
    silhouetteColor = "#0a0814",
    aegisActive = false,
    buffActive = false,
    setAuraColor = null,
    prismStacks,
    mageNextElement,
    rogueCritEmpowered = false,
    roguePostDashGlitch = false,
    tinkerTurretTether = null,
    rangerPrecisionStacks = 0,
    rangerWindEmpowered = false,
  } = opts;

  const rigScale = clampFinite(opts.rigScale ?? 0.62, 0.25, 2.5, 0.62);
  const drawScale = clampFinite(opts.drawScale ?? 1, 0.25, 6, 1);
  const walkFrame = clampFinite(opts.walkFrame ?? 0, -1e6, 1e6, 0);
  const time = clampFinite(opts.time ?? 0, -1e9, 1e9, 0);

  ctx.imageSmoothingEnabled = false;
  const wf = ((Math.floor(walkFrame) % 4) + 4) % 4;
  const fSign = facing < 0 ? -1 : 1;
  const unit = Math.max(1, Math.round(drawScale));
  const featherBoost = Boolean(
    classId === "chroma_ranger" && (rangerWindEmpowered || rangerPrecisionStacks >= 4)
  );
  const baked = getOrBakePixelfxHero(classId, equipment, animState, wf, facing, facingDir, rigScale, {
    gender,
    attackKind,
    attackProgress,
    comboStep,
    skillRecast,
    sprinting,
    strafeDir,
    aimAngle,
    chargePct,
    shieldGuard,
    mageNextElement: classId === "chroma_mage" ? mageNextElement : undefined,
    featherEmpowered: featherBoost,
  });

  // Chroma Mage has built-in smooth sinusoidal hover bob; other classes get crisp subtle breathing
  const bobY =
    classId === "chroma_mage"
      ? Math.sin(time * 3.8) * 1.1 * drawScale
      : animState === "idle" && Math.sin(time * 4.2) > 0.65
        ? -0.5 * drawScale
        : 0;
  const dx = Math.round(x - baked.anchorX * drawScale);
  const dy = Math.round(y - baked.anchorY * drawScale + bobY);
  const dw = Math.round(baked.w * drawScale);
  const dh = Math.round(baked.h * drawScale);

  if (silhouette) {
    // Cached per-color tinted canvas — zero per-frame silCv scratch or composite switch!
    const silImg = baked.getTintedCanvas(silhouetteColor);
    safeDrawSubImage(ctx, silImg, 0, 0, baked.w, baked.h, dx, dy, dw, dh);
    return;
  }

  const overlayOpts = {
    classId,
    animState,
    attackProgress,
    comboStep,
    skillRecast,
    sprinting,
    strafeDir,
    huntActive,
    chargePct,
    x,
    y,
    facing,
    aimAngle,
    rigScale,
    drawScale,
    time,
  };
  if (!hitFlash && !bleached) {
    drawClassAnimOverlays(ctx, overlayOpts, "back");
  }

  const setAuraTheme = setAuraColor && !hitFlash && !bleached ? resolveSetAuraTheme(setAuraColor) : null;
  const auraBack = setAuraTheme
    ? getSetAuraDrawSpec(setAuraTheme, "back", x, y, rigScale, drawScale, time)
    : null;
  const auraFront = setAuraTheme
    ? getSetAuraDrawSpec(setAuraTheme, "front", x, y, rigScale, drawScale, time)
    : null;

  // Back set-aura color pass (normal source-over)
  if (auraBack) {
    safeDrawSubImage(
      ctx,
      auraBack.atlas.colorCanvas,
      auraBack.gx,
      auraBack.gy,
      auraBack.atlas.fw,
      auraBack.atlas.fh,
      auraBack.dx,
      auraBack.dy,
      auraBack.dw,
      auraBack.dh
    );
  }

  // Dash / Skill-E echo silhouettes — drawn directly from per-frame cached tint canvases (ZERO silCv/source-in per frame!)
  const showAfterimages =
    !hitFlash &&
    (animState === "dash" ||
      (animState === "skill_e" &&
        (classId === "prism_knight" || classId === "bit_rogue" || classId === "chroma_ranger")));
  if (showAfterimages) {
    const dAng = dashAngle ?? aimAngle ?? (facing < 0 ? Math.PI : 0);
    const cosA = Math.cos(dAng);
    const sinA = Math.sin(dAng);
    const echoPrimary =
      classId === "chroma_mage"
        ? "#c866ff"
        : classId === "bit_rogue"
          ? "#ff3b7f"
          : classId === "chroma_ranger"
            ? "#38e89e"
            : classId === "pixel_tinker"
              ? "#ffc233"
              : "#ffd24a";
    const echoSecondary =
      classId === "chroma_mage"
        ? "#ff77e9"
        : classId === "bit_rogue"
          ? "#b855ff"
          : classId === "chroma_ranger"
            ? "#ffe066"
            : classId === "pixel_tinker"
              ? "#44ee88"
              : "#ff8a3d";
    const farEcho = baked.getTintedCanvas(echoSecondary);
    const nearEcho = baked.getTintedCanvas(echoPrimary);

    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * 0.24;
    safeDrawSubImage(
      ctx,
      farEcho,
      0,
      0,
      baked.w,
      baked.h,
      Math.round(dx - cosA * 12 * drawScale),
      Math.round(dy - sinA * 12 * drawScale),
      dw,
      dh
    );
    ctx.globalAlpha = prevAlpha * 0.44;
    safeDrawSubImage(
      ctx,
      nearEcho,
      0,
      0,
      baked.w,
      baked.h,
      Math.round(dx - cosA * 6 * drawScale),
      Math.round(dy - sinA * 6 * drawScale),
      dw,
      dh
    );
    ctx.globalAlpha = prevAlpha;
  }

  // Bit Rogue signature: 1px horizontal micro-glitch + RGB chromatic split on idle/post-dash/sharp turn/N3 spin!
  const rogueGlitchCycle = ((time % 2.4) + 2.4) % 2.4;
  const rogueMicroGlitch =
    classId === "bit_rogue" &&
    !hitFlash &&
    !bleached &&
    (roguePostDashGlitch || (animState === "idle" && rogueGlitchCycle > 2.31));
  const rogueGlitchSplit =
    classId === "bit_rogue" &&
    !hitFlash &&
    !bleached &&
    (turnFlash ||
      (animState === "attack" && (comboStep === 3 || attackKind === "spin") && attackProgress >= 0.25 && attackProgress <= 0.52));
  if (rogueGlitchSplit) {
    const purpleGhost = baked.getTintedCanvas("#b855ff");
    const cyanGhost = baked.getTintedCanvas("#2ef2ff");
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * 0.48;
    safeDrawSubImage(ctx, purpleGhost, 0, 0, baked.w, baked.h, dx - Math.round(4 * drawScale), dy, dw, dh);
    ctx.globalAlpha = prevAlpha * 0.35;
    safeDrawSubImage(ctx, cyanGhost, 0, 0, baked.w, baked.h, dx + Math.round(3 * drawScale), dy, dw, dh);
    ctx.globalAlpha = prevAlpha;
  } else if (rogueMicroGlitch) {
    const cyanGhost = baked.getTintedCanvas("#2ef2ff");
    const magGhost = baked.getTintedCanvas("#ff2e63");
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * 0.42;
    safeDrawSubImage(ctx, cyanGhost, 0, 0, baked.w, baked.h, dx - unit, dy, dw, dh);
    safeDrawSubImage(ctx, magGhost, 0, 0, baked.w, baked.h, dx + unit, dy, dw, dh);
    ctx.globalAlpha = prevAlpha;
  }

  // Main hero body pass (with Bit Rogue Ult Q brief blink-vanish transparency during crisscross slash peak!)
  const baseImg = hitFlash
    ? baked.whiteCanvas
    : bleached
      ? baked.bleachedCanvas
      : baked.colorCanvas;
  const bodyDx = rogueMicroGlitch && ((Math.floor(time * 30) & 1) === 0) ? dx + unit : dx;
  const rogueUltBlink =
    classId === "bit_rogue" && animState === "ult_q" && attackProgress >= 0.30 && attackProgress <= 0.54;
  if (rogueUltBlink) {
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * 0.30;
    safeDrawSubImage(ctx, baseImg, 0, 0, baked.w, baked.h, bodyDx, dy, dw, dh);
    ctx.globalAlpha = prevAlpha;
  } else {
    safeDrawSubImage(ctx, baseImg, 0, 0, baked.w, baked.h, bodyDx, dy, dw, dh);
  }

  // Front set-aura color pass (normal source-over)
  if (auraFront) {
    safeDrawSubImage(
      ctx,
      auraFront.atlas.colorCanvas,
      auraFront.gx,
      auraFront.gy,
      auraFront.atlas.fw,
      auraFront.atlas.fh,
      auraFront.dx,
      auraFront.dy,
      auraFront.dw,
      auraFront.dh
    );
  }

  // MERGED SINGLE "lighter" COMPOSITE PASS:
  // Combines setAura back/front light, baked hero lightCanvas, class additive signature details,
  // periodic weapon rarity sheen, stepped pixel Smear Arcs, and additive charge/ult glow overlays
  // in ONE ctx.save()/restore() block! (CRITICAL: lighterSwitchCount === 1 for Suite 54!)
  if (!hitFlash && !bleached) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    if (auraBack) {
      safeDrawSubImage(
        ctx,
        auraBack.atlas.lightCanvas,
        auraBack.gx,
        auraBack.gy,
        auraBack.atlas.fw,
        auraBack.atlas.fh,
        auraBack.dx,
        auraBack.dy,
        auraBack.dw,
        auraBack.dh
      );
    }

    safeDrawSubImage(ctx, baked.lightCanvas, 0, 0, baked.w, baked.h, bodyDx, dy, dw, dh);

    if (auraFront) {
      safeDrawSubImage(
        ctx,
        auraFront.atlas.lightCanvas,
        auraFront.gx,
        auraFront.gy,
        auraFront.atlas.fw,
        auraFront.atlas.fh,
        auraFront.dx,
        auraFront.dy,
        auraFront.dw,
        auraFront.dh
      );
    }

    // ---- CLASS SIGNATURE SOUL DETAILS (rendered cleanly inside the shared lighter pass!) ----
    const s = rigScale * drawScale;
    if (classId === "prism_knight") {
      // 1) 5 Quang Năng crystal pips lighting up progressively along the shield rim
      const stacks = Math.max(0, Math.min(5, Math.round(prismStacks ?? 0)));
      const shX = Math.round(x + fSign * 6.5 * s);
      const shY = Math.round(y - 16 * s + bobY);
      if (stacks > 0) {
        for (let k = 0; k < stacks; k++) {
          const px = shX + Math.round((k - 2) * 1.1 * fSign * unit);
          const py = shY + Math.round((k - 2) * 1.6 * unit);
          ctx.fillStyle = k === 4 ? "#ffffff" : "#5ef2ff";
          ctx.fillRect(px, py, unit, unit);
        }
      }
      // 2) Periodic diagonal rainbow prism sheen sweeping across the shield every 2.6s during idle!
      const sheenCycle = ((time % 2.6) + 2.6) % 2.6;
      if (animState === "idle" && sheenCycle < 0.48) {
        const prog = sheenCycle / 0.48;
        const sweepY = shY - Math.round(4 * unit) + Math.round(prog * 8 * unit);
        for (let k = 0; k < RAINBOW_GLINT_COLS.length; k++) {
          ctx.fillStyle = RAINBOW_GLINT_COLS[k];
          ctx.fillRect(
            shX + Math.round((k - 2) * unit),
            sweepY + Math.round((k - 2) * 0.5 * unit),
            unit,
            unit
          );
        }
      }
    } else if (classId === "chroma_mage") {
      // Active next-cast element gem resonance at staff tip + 3 smooth tilted orbital halo shimmer
      const normEl = mageNextElement ? normalizeElement(mageNextElement) : "chroma";
      const activeCol = ELEMENT_META[normEl]?.color ?? "#ff7ae2";
      const staffTipX = Math.round(x + fSign * 9.5 * s);
      const staffTipY = Math.round(y - 25 * s + bobY);
      ctx.fillStyle = activeCol;
      ctx.fillRect(staffTipX - unit, staffTipY - unit, unit * 2, unit * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(staffTipX, staffTipY, unit, unit);

      // Smooth tilted 3-orb elemental shimmer around back shoulder (Fire / Ice / Volt, orb 0 = active next element)
      const cx = x - fSign * 3.5 * s;
      const cy = y - 19 * s + bobY;
      for (let k = 0; k < 3; k++) {
        const a = time * 2.6 + (k * Math.PI * 2) / 3;
        const ox = Math.round(cx + Math.cos(a) * 8.5 * s);
        const oy = Math.round(cy + Math.sin(a) * 4.2 * s - Math.cos(a) * 2.2 * s);
        ctx.fillStyle = k === 0 ? activeCol : MAGE_ORBIT_DEFAULT_COLS[k];
        const sz = k === 0 ? unit * 2 : unit;
        ctx.fillRect(ox - Math.floor(sz / 2), oy - Math.floor(sz / 2), sz, sz);
      }
    } else if (classId === "bit_rogue") {
      // Twin blades gleam with vivid [Void] violet-crimson edge when next hit is crit-empowered!
      if (rogueCritEmpowered) {
        const pulse = (Math.floor(time * 14) & 1) === 0;
        ctx.fillStyle = pulse ? "#c266ff" : "#ff3b7f";
        const bx1 = Math.round(x - fSign * 6.5 * s);
        const by1 = Math.round(y - 12 * s + bobY);
        const bx2 = Math.round(x + fSign * 7.5 * s);
        const by2 = Math.round(y - 14 * s + bobY);
        ctx.fillRect(bx1, by1, unit * 2, unit);
        ctx.fillRect(bx1 - fSign * unit, by1 + unit, unit, unit);
        ctx.fillRect(bx2, by2, unit * 2, unit);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(bx2 + fSign * unit, by2 - unit, unit, unit);
      }
    } else if (classId === "pixel_tinker") {
      // Scanning volt_pack antenna beacon pulse
      const antX = Math.round(x - fSign * 5.2 * s);
      const antY = Math.round(y - 26 * s + bobY);
      const ping = (Math.floor(time * 6) & 1) === 0;
      ctx.fillStyle = ping ? "#ffe066" : "#44ee88";
      ctx.fillRect(antX, antY, unit * 2, unit);

      // Live crackling electric tether arc from volt_pack antenna directly to nearby Turret!
      if (tinkerTurretTether) {
        const tx = Math.round(x + tinkerTurretTether.dx);
        const ty = Math.round(y + tinkerTurretTether.dy - 8 * drawScale);
        const segs = 4;
        const arcColor = tinkerTurretTether.overclocked ? "#ffe066" : "#44ee88";
        ctx.strokeStyle = arcColor;
        ctx.lineWidth = Math.max(1, unit * 0.85);
        ctx.beginPath();
        ctx.moveTo(antX, antY);
        for (let i = 1; i < segs; i++) {
          const t = i / segs;
          const jitter = Math.sin(time * 32 + i * 2.7) * 2.6 * drawScale;
          ctx.lineTo(
            Math.round(antX + (tx - antX) * t),
            Math.round(antY + (ty - antY) * t + jitter)
          );
        }
        ctx.lineTo(tx, ty);
        ctx.stroke();
        // Node sparks at antenna & turret cap
        ctx.fillStyle = "#5ef2ff";
        ctx.fillRect(tx - unit, ty - unit, unit * 2, unit * 2);
      }
    } else if (classId === "chroma_ranger") {
      // Turquoise [Wind] ribbons swirling around feet while running or stacked on Weak Point Precision!
      if (animState === "run" || rangerPrecisionStacks > 0 || rangerWindEmpowered) {
        const swirlCount = rangerWindEmpowered || rangerPrecisionStacks >= 4 ? 3 : 2;
        for (let k = 0; k < swirlCount; k++) {
          const a = time * 6.5 + (k * Math.PI * 2) / swirlCount;
          const wx = Math.round(x + Math.cos(a) * 9.5 * s);
          const wy = Math.round(y - 2.5 * s + Math.sin(a) * 2.5 * s);
          ctx.fillStyle = k === 0 && featherBoost ? "#ffe066" : "#38e89e";
          ctx.fillRect(wx - unit, wy, unit * 3, unit);
        }
      }
      // Blazing golden-emerald wind feather flare on circlet when Precision / Weak Point chain is ready!
      if (featherBoost) {
        const fx = Math.round(x - fSign * 4.5 * s);
        const fy = Math.round(y - 29 * s + bobY);
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(fx - unit, fy, unit * 3, unit);
        ctx.fillStyle = "#6effa8";
        ctx.fillRect(fx - fSign * unit * 2, fy - unit, unit * 2, unit);
      }
    }

    // Periodic diagonal rarity specular sheen across Epic / Legendary / Cursed / +5 weapons (inside single lighter pass!)
    const eqWInst = equipment.weapon;
    const eqWDef = eqWInst ? ITEMS[eqWInst.defId] : undefined;
    if (
      eqWDef &&
      (eqWDef.rarity === "epic" ||
        eqWDef.rarity === "legendary" ||
        eqWDef.rarity === "cursed" ||
        (eqWInst && eqWInst.enhanceLevel >= 5))
    ) {
      const wx = Math.round(x + fSign * 9.5 * s);
      const wy = Math.round(y - 16 * s + bobY);
      const isCursedW = eqWDef.rarity === "cursed";
      const sheenCycle = ((time % 2.2) + 2.2) % 2.2;
      if (sheenCycle < 0.42) {
        const prog = sheenCycle / 0.42;
        const sheenCol =
          eqWInst && eqWInst.enhanceLevel >= 5 && eqWInst.infusedElement
            ? ELEMENT_META[normalizeElement(eqWInst.infusedElement)].color
            : eqWDef.innateElement
              ? ELEMENT_META[normalizeElement(eqWDef.innateElement)].color
              : isCursedW
                ? "#ff2a6d"
                : RARITY_INFO[eqWDef.rarity].color;
        const syOff = Math.round((prog - 0.5) * 10 * s);
        for (let k = -1; k <= 1; k++) {
          ctx.fillStyle = k === 0 ? "#ffffff" : sheenCol;
          ctx.fillRect(wx + k * fSign * unit, wy + syOff + k * unit, unit, unit);
        }
      }
      if (isCursedW) {
        const pulse = (Math.floor(time * 10) & 1) === 0;
        const drift = Math.round(Math.sin(time * 7) * 2 * unit);
        ctx.fillStyle = pulse ? "#ff2a6d" : "#b266ff";
        ctx.fillRect(wx - fSign * unit, wy - unit * 3 + drift, unit, unit);
        ctx.fillStyle = pulse ? "#b266ff" : "#ff2a6d";
        ctx.fillRect(wx + fSign * unit * 2, wy + unit * 2 - drift, unit, unit);
      }
    }

    drawWeaponSmearArc(
      ctx,
      classId,
      animState,
      attackKind,
      attackProgress,
      comboStep,
      skillRecast,
      attackElement,
      x,
      y,
      facing,
      aimAngle,
      rigScale,
      drawScale
    );
    drawClassAnimOverlays(ctx, overlayOpts, "glow");

    ctx.restore();

    drawClassAnimOverlays(ctx, overlayOpts, "front");
  }

  // Orbiting Accessory Pixel Rune — pre-baked 7x7 offscreen canvas drawn in 1 drawImage call!
  const accInst = equipment.accessory;
  const accDef = accInst ? ITEMS[accInst.defId] : undefined;
  if (accDef && !hitFlash) {
    const orbitR = 11 * rigScale * drawScale;
    const ox = Math.round(x + Math.cos(time * 3.4) * orbitR);
    const oy = Math.round(y - 18 * rigScale * drawScale + Math.sin(time * 5.2) * (2.5 * drawScale));
    const col = bleached
      ? "#b8c0d0"
      : accDef.visualStyle?.primary ?? accDef.accentColor ?? RARITY_INFO[accDef.rarity].color;
    const accent = bleached ? "#e4e9f2" : accDef.visualStyle?.accent ?? "#ffffff";
    const shape = resolveHeroGearShape("accessory", accDef.visualStyle?.shape);
    if (!shape && accDef.iconKind === "book") {
      ctx.fillStyle = "#100c18";
      ctx.fillRect(ox - unit * 3, oy - unit * 2, unit * 6, unit * 4);
      ctx.fillStyle = accDef.visualStyle?.primary ?? col;
      ctx.fillRect(ox - unit * 2, oy - unit, unit * 4, unit * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(ox - unit * 2, oy - unit, unit * 2, unit);
      ctx.fillStyle = col;
      ctx.fillRect(ox, oy - unit, unit * 2, unit);
    } else if (!shape && (accDef.id === "hid_craft_siphon_sigil" || accDef.iconKind === "disc")) {
      ctx.fillStyle = "#100c18";
      ctx.fillRect(ox - unit * 2, oy - unit * 2, unit * 5, unit * 5);
      ctx.fillStyle = accDef.visualStyle?.primary ?? col;
      ctx.fillRect(ox - unit, oy - unit, unit * 3, unit * 3);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(ox, oy, unit, unit);
      const ox2 = Math.round(x - Math.cos(time * 3.4) * orbitR);
      const oy2 = Math.round(y - 16 * rigScale * drawScale - Math.sin(time * 5.2) * (2.5 * drawScale));
      ctx.fillStyle = col;
      ctx.fillRect(ox2, oy2, unit * 2, unit * 2);
    } else {
      const sprite = getOrBakeAccessorySprite(shape ?? "chip_orb", col, accent);
      if (isCanvasDrawable(sprite)) {
        safeDrawSubImage(ctx, sprite, 0, 0, 7, 7, ox - 3 * unit, oy - 3 * unit, 7 * unit, 7 * unit);
      }
    }
  }

  const trailAccDef = equipment.accessory ? ITEMS[equipment.accessory.defId] : undefined;
  if (
    trailAccDef &&
    (trailAccDef.id === "hid_boss_null_treads" || trailAccDef.id === "exo_boots_blink_treads") &&
    !hitFlash &&
    !bleached
  ) {
    const phase = Math.floor(time * 12) % 3;
    const bx = Math.round(x - facing * (4 + phase * 2) * drawScale);
    const by = Math.round(y - 2 * drawScale);
    ctx.fillStyle = trailAccDef.accentColor ?? "#5ef2ff";
    ctx.fillRect(bx, by, unit * 2, unit);
    ctx.fillStyle = trailAccDef.visualColor ?? "#ff9922";
    ctx.fillRect(bx - facing * unit * 2, by - unit, unit, unit);
  }

  // Active Buff / Aegis Energy Halo
  if ((aegisActive || buffActive) && !hitFlash && !bleached) {
    ctx.fillStyle = aegisActive ? "#5ef2ff" : "#ffe066";
    const pulse = (Math.floor(time * 10) & 1) === 0 ? 1 : 0.55;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * pulse;
    const hw = Math.round(8 * rigScale * drawScale);
    ctx.fillRect(Math.round(x - hw), Math.round(y - 2 * drawScale), hw * 2, Math.max(1, Math.round(drawScale)));
    ctx.globalAlpha = prevAlpha;
  }
}

/** Iconic full-geared loadout per Class for Title / Class Select / Class Altar showcase! */
const SHOWCASE_EQUIP: Record<ClassId, Partial<Record<EquipSlot, ItemInstance>>> = {
  prism_knight: {
    helmet: { uid: "sc_k_h", defId: "hlm_quartz_visor", qty: 1, enhanceLevel: 5 },
    armor: { uid: "sc_k_a", defId: "arm_quartz_plate", qty: 1, enhanceLevel: 5 },
    weapon: { uid: "sc_k_w", defId: "wpn_prism_halberd", qty: 1, enhanceLevel: 6 },
    accessory: { uid: "sc_k_c", defId: "rng_quartz_eye", qty: 1, enhanceLevel: 5 },
  },
  chroma_mage: {
    helmet: { uid: "sc_m_h", defId: "hlm_meadow_crest", qty: 1, enhanceLevel: 5 },
    armor: { uid: "sc_m_a", defId: "arm_amber_aegis", qty: 1, enhanceLevel: 5 },
    weapon: { uid: "sc_m_w", defId: "wpn_chroma_scepter", qty: 1, enhanceLevel: 6 },
    accessory: { uid: "sc_m_c", defId: "acc_grimoire_arcane", qty: 1, enhanceLevel: 5 },
  },
  bit_rogue: {
    helmet: { uid: "sc_r_h", defId: "hlm_amber_crown", qty: 1, enhanceLevel: 5 },
    armor: { uid: "sc_r_a", defId: "arm_prism_mantle", qty: 1, enhanceLevel: 5 },
    weapon: { uid: "sc_r_w", defId: "wpn_glitch_fangs", qty: 1, enhanceLevel: 6 },
    accessory: { uid: "sc_r_c", defId: "acc_wind_feather", qty: 1, enhanceLevel: 5 },
  },
  pixel_tinker: {
    helmet: { uid: "sc_t_h", defId: "hlm_meadow_crest", qty: 1, enhanceLevel: 5 },
    armor: { uid: "sc_t_a", defId: "arm_meadow_mail", qty: 1, enhanceLevel: 5 },
    weapon: { uid: "sc_t_w", defId: "wpn_pulse_carbine", qty: 1, enhanceLevel: 6 },
    accessory: { uid: "sc_t_c", defId: "chp_overclock", qty: 1, enhanceLevel: 5 },
  },
  chroma_ranger: {
    helmet: { uid: "sc_rg_h", defId: "hlm_ranger_hood", qty: 1, enhanceLevel: 5 },
    armor: { uid: "sc_rg_a", defId: "arm_ranger_mantle", qty: 1, enhanceLevel: 5 },
    weapon: { uid: "sc_rg_w", defId: "wpn_emerald_recurve", qty: 1, enhanceLevel: 6 },
    accessory: { uid: "sc_rg_c", defId: "chp_quiver_feather", qty: 1, enhanceLevel: 5 },
  },
};

export function getClassShowcaseEquipment(classId: ClassId): Partial<Record<EquipSlot, ItemInstance>> {
  return SHOWCASE_EQUIP[classId] ?? SHOWCASE_EQUIP.prism_knight;
}

/** Returns a CompiledSprite-compatible wrapper powered by pixelfx `posedStyled` for VFX actor masks & fallbacks. */
export function getPixelfxHeroCompiled(classId: ClassId, frameIdx: number) {
  const wf = ((Math.floor(frameIdx) % 4) + 4) % 4;
  const equip = getClassShowcaseEquipment(classId);
  const right = getOrBakePixelfxHero(classId, equip, "run", wf, 1, "right", 0.62);
  const left = getOrBakePixelfxHero(classId, equip, "run", wf, -1, "left", 0.62);
  return {
    w: right.w,
    h: right.h,
    right: right.colorCanvas,
    left: left.colorCanvas,
    get whiteRight() {
      return right.whiteCanvas;
    },
    get whiteLeft() {
      return left.whiteCanvas;
    },
    get bleachedRight() {
      return right.bleachedCanvas;
    },
    get bleachedLeft() {
      return left.bleachedCanvas;
    },
    actor: right.actor,
  };
}
