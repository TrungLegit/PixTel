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
  const rawIdx = Math.floor(time * atlas.fps);
  const idx = ((rawIdx % atlas.count) + atlas.count) % atlas.count;
  const gx = (idx % atlas.cols) * atlas.fw;
  const gy = Math.floor(idx / atlas.cols) * atlas.fh;
  const s = (rigScale / 0.68) * drawScale;
  const dw = Math.max(1, Math.round(atlas.fw * s));
  const dh = Math.max(1, Math.round(atlas.fh * s));
  const dx = Math.round(x - atlas.pivotX * s);
  const dy = Math.round(y - atlas.pivotY * s);
  return { atlas, gx, gy, dw, dh, dx, dy };
}

export type PixelfxHeroAnimState = "idle" | "run" | "attack" | "charge" | "dash";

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
    if (oldest !== undefined) ACCESSORY_SPRITE_CACHE.delete(oldest);
  }
  const [cv, cctx] = makeCanvas(7, 7);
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

function mapWeaponToRig(
  def: ItemDef | undefined,
  inst: ItemInstance | undefined,
  classId: ClassId
): {
  weapon?: string;
  offWeapon?: string;
  weaponColors?: Record<string, number>;
  glowColor: number;
} {
  if (!def) {
    return { glowColor: hex(CLASSES.find((c) => c.id === classId)?.accent ?? "#ffffff") >>> 0 };
  }

  const shape = def.visualStyle?.shape;
  const kind = def.iconKind;
  const tier = def.tier ?? 1;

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
  } else if (def.id === "wpn_warden_cleaver" || def.id === "exo_wpn_thunder_halberd") {
    weapon = "greataxe";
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
  } else if (shape === "heavy_crossbow" || shape === "precision_crossbow") {
    weapon = "heavy_crossbow";
  } else if (shape === "repeating_crossbow") {
    weapon = "repeating_crossbow";
  } else if (kind === "crossbow" || shape === "light_crossbow") {
    weapon = "crossbow";
  } else if (shape === "recurve_bow" || shape === "elemental_bow") {
    weapon = "recurve_bow";
  } else if (kind === "bow" || shape === "shortbow" || shape === "longbow") {
    weapon = "bow";
  } else if (kind === "dagger" || shape === "daggers") {
    weapon = "dagger";
    offWeapon = "dagger";
  } else if (kind === "staff" || shape === "staff") {
    weapon = "staff";
  } else if (kind === "gun" || shape === "carbine") {
    weapon = tier >= 4 ? "launcher" : "pistol";
  } else if (shape === "halberd") {
    weapon = "spear";
  } else if (kind === "axe") {
    weapon = "greataxe";
  } else if (shape === "greatsword" || shape === "sovereign" || tier >= 3) {
    weapon = "greatsword";
  }

  const elemHex =
    inst && inst.enhanceLevel >= 5 && inst.infusedElement
      ? ELEMENT_META[normalizeElement(inst.infusedElement)].color
      : def.accentColor ?? RARITY_INFO[def.rarity].color;

  const baseHex = def.visualStyle?.primary ?? def.visualColor ?? RARITY_INFO[def.rarity].color;
  const bU = hex(baseHex) >>> 0;
  const eU = hex(elemHex) >>> 0;
  const wU = hex("#ffffff") >>> 0;

  const weaponColors: Record<string, number> = {
    hi: mix(eU, wU, 0.55) >>> 0,
    a: mix(bU, wU, 0.25) >>> 0,
    b: bU,
    d: mix(bU, hex("#161524") >>> 0, 0.45) >>> 0,
    gold: eU,
    goldD: mix(eU, hex("#2a1b10") >>> 0, 0.45) >>> 0,
  };

  if (
    weapon === "staff" ||
    weapon === "astral_staff" ||
    weapon === "b1_tempest_astrolabe" ||
    weapon === "bow" ||
    weapon === "recurve_bow"
  ) {
    weaponColors.wood = mix(bU, hex("#5e3c24") >>> 0, 0.4) >>> 0;
    weaponColors.woodD = mix(weaponColors.wood, hex("#180e08") >>> 0, 0.55) >>> 0;
  } else if (weapon === "launcher" || weapon === "rail_cannon" || weapon === "b1_chrono_disruptor") {
    weaponColors.olive = bU;
    weaponColors.oliveA = mix(bU, wU, 0.35) >>> 0;
    weaponColors.oliveD = mix(bU, hex("#101418") >>> 0, 0.5) >>> 0;
  }

  return { weapon, offWeapon, weaponColors, glowColor: eU };
}

function buildAttackPose(
  base: PoseRecord,
  attackKind: HeroAttackKind,
  phase: number,
  pitch: number,
  hasWeapon: boolean,
  weaponName: string | undefined
): PoseRecord {
  const u = (phase + 0.5) / 6;

  if (attackKind === "storm") {
    return {
      ...base,
      crouch: 5,
      lean: 4,
      yaw: -(phase / 6) * Math.PI * 2,
      fx: 21,
      fy: -21,
      sa: 0.05,
      bx: -9,
      by: -23,
      ffx: 11,
      fbx: -11,
      two:
        hasWeapon &&
        (weaponName === "greatsword" ||
          weaponName === "prism_blade" ||
          weaponName === "null_sever" ||
          weaponName === "greataxe" ||
          weaponName === "spear" ||
          weaponName === "b1_refract_lance"),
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
        [0, { ...READY_POSE, crouch: 6, lean: -2, fx: -4, fy: -18, bx: 6, by: -19, armsFront: true, ffx: 8, fbx: -8 }],
        [0.26, { ...READY_POSE, crouch: 5, lean: 8, fx: 23, fy: -24 + pitch * 6, bx: -9, by: -22, twist: 5, armsFront: true, ffx: 13, fbx: -10, toeB: true }],
        [0.62, { ...READY_POSE, crouch: 5, lean: 7, fx: 22, fy: -24 + pitch * 6, bx: -8, by: -22, twist: 4, armsFront: true, ffx: 13, fbx: -10, toeB: true }],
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
      track = [
        [0, { ...READY_POSE, x: 0, crouch: 2, lean: 3, fx: 15, fy: -36, sa: -1.45 + pitch * 0.4, bx: -7, by: -24, ffx: 11, fbx: -10 }],
        [0.18, { ...READY_POSE, x: 2, crouch: 5, lean: 5, fx: 20, fy: -21, sa: 0.62 + pitch * 0.5, bx: -9, by: -24, ffx: 13, fbx: -10, toeB: true }],
        [0.58, { ...READY_POSE, x: 2, crouch: 6, lean: 5, fx: 20, fy: -20, sa: 0.66 + pitch * 0.5, bx: -9, by: -24, ffx: 13, fbx: -10, toeB: true }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, fx: 13, fy: -21, sa: -0.35 + pitch * 0.4, bx: -4, by: -20, ffx: 8, fbx: -7 }],
      ];
      break;
    case "slash_2":
      track = [
        [0, { ...READY_POSE, crouch: 2, lean: 3, fx: 16, fy: -36, sa: -1.45, bx: -7, by: -24, ffx: 11, fbx: -9 }],
        [0.18, { ...READY_POSE, crouch: 6, lean: 6, fx: 21, fy: -19, sa: 0.72, bx: -8, by: -24, ffx: 13, fbx: -10, toeB: true }],
        [0.42, { ...READY_POSE, crouch: 3, lean: 5, fx: 22, fy: -29 + pitch * 4, sa: 0.05 + pitch * 0.5, bx: -6, by: -20, ffx: 13, fbx: -10, toeB: true }],
        [0.64, { ...READY_POSE, crouch: 1, lean: 6, fx: 19, fy: -37 + pitch * 4, sa: -1.05 + pitch * 0.4, bx: -7, by: -19, ffx: 13, fbx: -8 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 2, fx: 14, fy: -22, sa: -0.65, bx: 5, by: -20, ffx: 8, fbx: -7 }],
      ];
      break;
    case "cleave":
      forceTwo = hasWeapon;
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 2, lean: -2, fx: 1, fy: -40, sa: -2.42, ffx: 8, fbx: -7 }],
        [0.18, { ...READY_POSE, two: forceTwo, crouch: 0, lean: 2, fx: 11, fy: -40, sa: -1.42, ffx: 10, fbx: -8 }],
        [0.30, { ...READY_POSE, two: forceTwo, crouch: 4, lean: 5, fx: 18, fy: -31, sa: -0.35, ffx: 12, fbx: -9 }],
        [0.42, { ...READY_POSE, two: forceTwo, crouch: 7, lean: 6, fx: 17, fy: -20, sa: 0.72, ffx: 12, fbx: -10, toeB: true }],
        [0.74, { ...READY_POSE, two: forceTwo, crouch: 6, lean: 5, fx: 17, fy: -20, sa: 0.74, ffx: 12, fbx: -10, toeB: true }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 3, lean: 1, fx: 12, fy: -22, sa: -0.5, ffx: 8, fbx: -7 }],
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
      forceTwo = hasWeapon;
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 1, y: -3, lean: -3, fx: -1, fy: -42, sa: -2.45, ffx: 7, fbx: -7 }],
        [0.20, { ...READY_POSE, two: forceTwo, crouch: -2, y: -7, lean: 1, fx: 8, fy: -44, sa: -1.65, ffx: 9, fbx: -5, toeF: true }],
        [0.36, { ...READY_POSE, two: forceTwo, crouch: 7.5, y: 0, lean: 7, fx: 21, fy: -15, sa: 0.92, ffx: 14, fbx: -11, toeB: true }],
        [0.72, { ...READY_POSE, two: forceTwo, crouch: 8, y: 0, lean: 6, fx: 20, fy: -14, sa: 0.98, ffx: 14, fbx: -11, toeB: true }],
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
      forceTwo = weaponName === "staff" || weaponName === "astral_staff";
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 3, y: 0, lean: 0, fx: 8, fy: -24, sa: -1.4, ffx: 8, fbx: -7 }],
        [0.26, { ...READY_POSE, two: forceTwo, crouch: -1, y: -4.5, lean: -2, fx: 11, fy: -38, sa: -1.58, bx: -4, by: -26, ffx: 6, fbx: -6 }],
        [0.68, { ...READY_POSE, two: forceTwo, crouch: 0, y: -4, lean: 3, fx: 18, fy: -31 + pitch * 5, sa: -0.35 + pitch * 0.6, bx: -5, by: -24, ffx: 8, fbx: -7 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 2, y: 0, lean: 1, fx: 9, fy: -19, sa: -1.1, ffx: 7, fbx: -7 }],
      ];
      break;
    case "staff_whirl":
      track = [
        [0, { ...READY_POSE, crouch: 3, lean: -2, yaw: 0.5, fx: -5, fy: -26, sa: -2.2, bx: 7, by: -21, ffx: 8, fbx: -8 }],
        [0.26, { ...READY_POSE, crouch: 2, y: -2, lean: 4, yaw: -0.5, fx: 20, fy: -28 + pitch * 5, sa: -0.25 + pitch * 0.5, bx: -7, by: -23, ffx: 12, fbx: -9 }],
        [0.58, { ...READY_POSE, crouch: 3, y: 0, lean: 6, yaw: -0.95, fx: 18, fy: -21 + pitch * 5, sa: 0.45 + pitch * 0.5, bx: -8, by: -21, ffx: 12, fbx: -9 }],
        [1.0, { ...READY_POSE, crouch: 2, y: 0, lean: 1, yaw: 0, fx: 9, fy: -18, sa: -1.1, bx: -3, by: -17, ffx: 7, fbx: -7 }],
      ];
      break;
    case "recoil_barrage":
      forceTwo = weaponName === "launcher" || weaponName === "rail_cannon";
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 5, lean: 3, fx: 16, fy: -25 + pitch * 5, bx: 8, by: -23, sa: pitch, ffx: 11, fbx: -9 }],
        [0.18, { ...READY_POSE, two: forceTwo, crouch: 6.5, lean: -5, fx: 5, fy: -28 + pitch * 4, bx: 2, by: -24, sa: pitch - 0.52, ffx: 10, fbx: -11, toeF: true }],
        [0.44, { ...READY_POSE, two: forceTwo, crouch: 5.5, lean: 2, fx: 15, fy: -25 + pitch * 5, bx: 7, by: -23, sa: pitch - 0.08, ffx: 11, fbx: -9 }],
        [0.64, { ...READY_POSE, two: forceTwo, crouch: 6.5, lean: -4, fx: 6, fy: -27 + pitch * 4, bx: 3, by: -24, sa: pitch - 0.45, ffx: 10, fbx: -10 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 3, lean: 1, fx: 13, fy: -22 + pitch * 5, bx: 6, by: -21, sa: pitch, ffx: 8, fbx: -7 }],
      ];
      break;
    case "flurry_1":
      track = [
        [0, { ...READY_POSE, crouch: 5, lean: 3, fx: 21, fy: -29 + pitch * 5, sa: -0.45 + pitch, bx: 4, by: -23, sb: -1.1, ffx: 11, fbx: -9, armsFront: true }],
        [0.25, { ...READY_POSE, crouch: 4, lean: 4, fx: 2, fy: -23, sa: -1.0, bx: 22, by: -23 + pitch * 5, sb: 0.35 + pitch, ffx: 12, fbx: -9, armsFront: true }],
        [0.52, { ...READY_POSE, crouch: 5, lean: 5, fx: 20, fy: -21 + pitch * 5, sa: 0.15 + pitch, bx: 3, by: -24, sb: -1.2, ffx: 12, fbx: -10, armsFront: true }],
        [1.0, { ...READY_POSE, crouch: 3, lean: 2, fx: 10, fy: -19, sa: -0.8, bx: 8, by: -21, sb: -0.4, ffx: 9, fbx: -7 }],
      ];
      break;
    case "flurry_2":
      track = [
        [0, { ...READY_POSE, crouch: 5, lean: 4, fx: 2, fy: -23, sa: -1.0, bx: 22, by: -24 + pitch * 5, sb: 0.35 + pitch, ffx: 11, fbx: -9, armsFront: true }],
        [0.25, { ...READY_POSE, crouch: 4, lean: 5, fx: 21, fy: -31 + pitch * 5, sa: -0.6 + pitch, bx: -6, by: -23, sb: -2.2, ffx: 12, fbx: -9, armsFront: true }],
        [0.55, { ...READY_POSE, crouch: 6, lean: 6, fx: 22, fy: -22 + pitch * 5, sa: 0.2 + pitch, bx: -9, by: -24, sb: -2.6, ffx: 13, fbx: -10, toeB: true }],
        [1.0, { ...READY_POSE, crouch: 3, lean: 2, fx: 10, fy: -19, sa: -0.8, bx: 8, by: -21, sb: -0.4, ffx: 9, fbx: -7 }],
      ];
      break;
    case "spin": {
      const wide: PoseRecord = {
        ...READY_POSE,
        crouch: 5,
        lean: 3,
        fx: 21,
        fy: -21,
        sa: 0.05,
        sb: 0.1,
        bx: -9,
        by: -23,
        ffx: 11,
        fbx: -11,
      };
      track = [
        [0, { ...wide, yaw: 0 }],
        [0.18, { ...wide, yaw: -1.57 }],
        [0.36, { ...wide, yaw: -3.14 }],
        [0.54, { ...wide, yaw: -4.71 }],
        [0.72, { ...wide, yaw: -Math.PI * 2 }],
        [1.0, { ...READY_POSE, yaw: -Math.PI * 2, crouch: 3, lean: 1, fx: 12, fy: -21, sa: -0.5, ffx: 8, fbx: -7 }],
      ];
      break;
    }
    case "cast_1":
      track = [
        [0, { ...READY_POSE, crouch: 2, lean: -1, fx: 4, fy: -24, sa: -1.25, bx: -2, by: -17, ffx: 7, fbx: -7 }],
        [0.28, { ...READY_POSE, crouch: 2, lean: 4, fx: 17, fy: -24 + pitch * 6, sa: -0.15 + pitch * 0.7, bx: -3, by: -17, ffx: 9, fbx: -7 }],
        [1.0, { ...READY_POSE, crouch: 1, lean: 1, fx: 9, fy: -18, sa: -1.05, bx: -3, by: -16, ffx: 7, fbx: -7 }],
      ];
      break;
    case "cast_2":
      track = [
        [0, { ...READY_POSE, crouch: 4, lean: 1, fx: 8, fy: -17, sa: 0.45, bx: 4, by: -18, ffx: 8, fbx: -7 }],
        [0.30, { ...READY_POSE, crouch: 2, lean: 5, fx: 18, fy: -30 + pitch * 5, sa: -0.65 + pitch * 0.6, bx: 12, by: -26, armsFront: true, ffx: 9, fbx: -7 }],
        [1.0, { ...READY_POSE, crouch: 1, lean: 1, fx: 9, fy: -18, sa: -1.05, bx: -3, by: -16, ffx: 7, fbx: -7 }],
      ];
      break;
    case "cast_3":
    case "cast_heavy":
      forceTwo = weaponName === "staff" || weaponName === "astral_staff";
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 2, lean: -2, fx: 8, fy: -34, sa: -1.4, ffx: 8, fbx: -7 }],
        [0.28, { ...READY_POSE, two: forceTwo, crouch: 4, lean: 6, fx: 19, fy: -23 + pitch * 6, sa: -0.08 + pitch * 0.7, bx: 10, by: -22, ffx: 11, fbx: -9 }],
        [0.65, { ...READY_POSE, two: forceTwo, crouch: 3, lean: 5, fx: 18, fy: -23 + pitch * 6, sa: -0.12 + pitch * 0.7, bx: 9, by: -21, ffx: 11, fbx: -9 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 2, lean: 1, fx: 10, fy: -19, sa: -0.95, ffx: 7, fbx: -7 }],
      ];
      break;
    case "cast_ult":
      track = [
        [0, { ...READY_POSE, crouch: 4, lean: 0, fx: 8, fy: -20, bx: 6, by: -20, sa: -0.9, ffx: 8, fbx: -7 }],
        [0.28, { ...READY_POSE, crouch: 2, lean: -2, fx: 10, fy: -36, bx: 12, by: -34, sa: -1.55, armsFront: true, ffx: 8, fbx: -8 }],
        [0.70, { ...READY_POSE, crouch: 1, lean: -2, fx: 10, fy: -37, bx: 13, by: -35, sa: -1.58, armsFront: true, ffx: 8, fbx: -8 }],
        [1.0, { ...READY_POSE, crouch: 3, lean: 1, fx: 10, fy: -21, bx: 8, by: -20, sa: -0.75, ffx: 7, fbx: -7 }],
      ];
      break;
    case "shoot":
      track = [
        [0, { ...READY_POSE, crouch: 2, lean: 1, fx: 15, fy: -23 + pitch * 6, bx: 7, by: -21, sa: pitch, ffx: 7, fbx: -6 }],
        [0.22, { ...READY_POSE, crouch: 3, lean: -2, fx: 9, fy: -25 + pitch * 5, bx: 4, by: -22, sa: pitch - 0.34, ffx: 7, fbx: -7 }],
        [0.65, { ...READY_POSE, crouch: 2, lean: 0, fx: 13, fy: -23 + pitch * 6, bx: 6, by: -21, sa: pitch - 0.08, ffx: 7, fbx: -6 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, fx: 14, fy: -22 + pitch * 6, bx: 6, by: -20, sa: pitch, ffx: 7, fbx: -6 }],
      ];
      break;
    case "shoot_heavy":
    case "beam": {
      const isRangedGun =
        weaponName === "pistol" ||
        weaponName === "launcher" ||
        weaponName === "rail_cannon" ||
        weaponName === "b1_chrono_disruptor" ||
        weaponName === "crossbow" ||
        weaponName === "heavy_crossbow" ||
        weaponName === "repeating_crossbow";
      if (isRangedGun || attackKind === "shoot_heavy") {
        forceTwo = weaponName === "launcher" || weaponName === "rail_cannon";
        track = [
          [0, { ...READY_POSE, two: forceTwo, crouch: 4.5, lean: 2, fx: 16, fy: -23 + pitch * 6, bx: 8, by: -21, sa: pitch, ffx: 10, fbx: -8 }],
          [0.24, { ...READY_POSE, two: forceTwo, crouch: 5.5, lean: -3, fx: 8, fy: -25 + pitch * 4, bx: 4, by: -22, sa: pitch - 0.42, ffx: 10, fbx: -9 }],
          [0.70, { ...READY_POSE, two: forceTwo, crouch: 4.5, lean: -1, fx: 12, fy: -23 + pitch * 5, bx: 6, by: -21, sa: pitch - 0.14, ffx: 10, fbx: -8 }],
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
      // Coiled polearm brace -> lunging twin-hand horizontal crystal lance thrust & prism split follow-through
      forceTwo = hasWeapon;
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 5.5, lean: -4, yaw: 0.35, fx: -4, fy: -21, sa: -0.22 + pitch * 0.4, ffx: 9, fbx: -9 }],
        [0.20, { ...READY_POSE, two: forceTwo, crouch: 4.5, lean: 6, yaw: -0.18, fx: 19, fy: -22 + pitch * 6, sa: pitch, ffx: 14, fbx: -11, toeB: true }],
        [0.58, { ...READY_POSE, two: forceTwo, crouch: 5, lean: 5, yaw: -0.25, fx: 18, fy: -21 + pitch * 6, sa: pitch + 0.08, ffx: 13, fbx: -11, toeB: true }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 2.5, lean: 1, yaw: 0, fx: 12, fy: -21, sa: -0.35, ffx: 8, fbx: -7 }],
      ];
      break;
    case "b1_astrolabe_cast":
      // Levitating two-stage celestial astrolabe elevation -> snapping forward storm-sigil release
      forceTwo = weaponName === "staff" || weaponName === "astral_staff" || weaponName === "b1_tempest_astrolabe";
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 4, y: 0, lean: -1, fx: 7, fy: -22, sa: -1.45, ffx: 8, fbx: -7 }],
        [0.24, { ...READY_POSE, two: forceTwo, crouch: -2, y: -5, lean: -3, fx: 9, fy: -40, sa: -1.62, ffx: 6, fbx: -6, toeF: true }],
        [0.60, { ...READY_POSE, two: forceTwo, crouch: 1, y: -3.5, lean: 5, fx: 20, fy: -29 + pitch * 5, sa: -0.18 + pitch * 0.5, ffx: 10, fbx: -8 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 2, y: 0, lean: 1, fx: 10, fy: -19, sa: -1.1, ffx: 7, fbx: -7 }],
      ];
      break;
    case "b1_chrono_recoil":
      // Twin-hand heavy quantum cannon blast -> sharp airborne backstep recoil kick & mine eject
      forceTwo = weaponName === "launcher" || weaponName === "rail_cannon" || weaponName === "b1_chrono_disruptor";
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 5, lean: 4, fx: 17, fy: -24 + pitch * 5, bx: 8, by: -22, sa: pitch, ffx: 11, fbx: -9 }],
        [0.18, { ...READY_POSE, two: forceTwo, crouch: 2, y: -3, lean: -6, fx: 4, fy: -29 + pitch * 4, bx: 1, by: -25, sa: pitch - 0.58, ffx: 9, fbx: -11, toeF: true }],
        [0.54, { ...READY_POSE, two: forceTwo, crouch: 6.5, y: 0, lean: -3, fx: 8, fy: -26 + pitch * 4, bx: 3, by: -23, sa: pitch - 0.32, ffx: 10, fbx: -10 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 3, y: 0, lean: 1, fx: 13, fy: -22 + pitch * 5, bx: 6, by: -21, sa: pitch, ffx: 8, fbx: -7 }],
      ];
      break;
    case "bow_quick_shot":
    case "bow_elem_shot":
      track = [
        [0, { ...READY_POSE, crouch: 3, lean: -1, fx: 14, fy: -23 + pitch * 6, bx: 2, by: -23 + pitch * 3, sa: pitch, pull: true, nocked: true, ffx: 8, fbx: -7 }],
        [0.34, { ...READY_POSE, crouch: 2, lean: 2, fx: 16, fy: -24 + pitch * 6, bx: -1, by: -23 + pitch * 3, sa: pitch, pull: false, nocked: false, ffx: 9, fbx: -7 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, fx: 13, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch - 0.12, ffx: 7, fbx: -6 }],
      ];
      break;
    case "bow_recurve_volley":
      track = [
        [0, { ...READY_POSE, crouch: 4, lean: -2, fx: 14, fy: -24 + pitch * 6, bx: 1, by: -24 + pitch * 3, sa: pitch - 0.12, pull: true, nocked: true, ffx: 8, fbx: -8 }],
        [0.28, { ...READY_POSE, crouch: 2, y: -2, lean: 3, fx: 17, fy: -26 + pitch * 6, bx: -2, by: -24, sa: pitch + 0.08, pull: false, nocked: false, ffx: 10, fbx: -7, toeF: true }],
        [0.62, { ...READY_POSE, crouch: 3, y: 0, lean: 2, fx: 15, fy: -24 + pitch * 6, bx: 3, by: -22, sa: pitch, pull: true, nocked: true, ffx: 8, fbx: -7 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, fx: 13, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch - 0.1, ffx: 7, fbx: -6 }],
      ];
      break;
    case "bow_long_pierce":
      track = [
        [0, { ...READY_POSE, crouch: 4.5, lean: -3, fx: 15, fy: -24 + pitch * 6, bx: -1, by: -24 + pitch * 4, sa: pitch, pull: true, nocked: true, ffx: 10, fbx: -9 }],
        [0.36, { ...READY_POSE, crouch: 3, lean: 4, fx: 18, fy: -24 + pitch * 6, bx: -3, by: -24 + pitch * 4, sa: pitch, pull: false, nocked: false, ffx: 11, fbx: -9 }],
        [1.0, { ...READY_POSE, crouch: 2.5, lean: 1, fx: 13, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch - 0.1, ffx: 8, fbx: -7 }],
      ];
      break;
    case "crossbow_snap":
    case "crossbow_repeater":
      track = [
        [0, { ...READY_POSE, crouch: 2.5, lean: 2, fx: 15, fy: -22 + pitch * 6, bx: 8, by: -21, sa: pitch, nocked: true, ffx: 8, fbx: -7 }],
        [0.24, { ...READY_POSE, crouch: 3.5, lean: -1.5, fx: 11, fy: -24 + pitch * 5, bx: 5, by: -22, sa: pitch - 0.24, nocked: false, ffx: 8, fbx: -8 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, fx: 14, fy: -21 + pitch * 5, bx: 7, by: -20, sa: pitch, nocked: true, ffx: 7, fbx: -6 }],
      ];
      break;
    case "crossbow_heavy_bolt":
    case "crossbow_deadeye":
      forceTwo = weaponName === "heavy_crossbow";
      track = [
        [0, { ...READY_POSE, two: forceTwo, crouch: 4.5, lean: 2, fx: 16, fy: -23 + pitch * 6, bx: 8, by: -21, sa: pitch, nocked: true, ffx: 10, fbx: -8 }],
        [0.28, { ...READY_POSE, two: forceTwo, crouch: 6, lean: -3, fx: 9, fy: -25 + pitch * 4, bx: 4, by: -22, sa: pitch - 0.36, nocked: false, ffx: 11, fbx: -10 }],
        [1.0, { ...READY_POSE, two: forceTwo, crouch: 3, lean: 1, fx: 14, fy: -21 + pitch * 5, bx: 7, by: -20, sa: pitch, nocked: true, ffx: 8, fbx: -7 }],
      ];
      break;
    case "ranger_quickstep":
      track = [
        [0, { ...READY_POSE, crouch: 5, lean: 6, fx: 12, fy: -20 + pitch * 5, bx: -4, by: -18, sa: pitch - 0.2, ffx: 12, fbx: -10, toeB: true }],
        [0.45, { ...READY_POSE, crouch: 3, y: -3, lean: 4, fx: 16, fy: -23 + pitch * 6, bx: 2, by: -22, sa: pitch, pull: true, nocked: true, ffx: 10, fbx: -9 }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, fx: 14, fy: -21 + pitch * 5, bx: 6, by: -20, sa: pitch, ffx: 8, fbx: -7 }],
      ];
      break;
    case "ranger_chromatic_hunt":
      track = [
        [0, { ...READY_POSE, crouch: 4, y: -1, lean: -2, fx: 10, fy: -32, bx: 12, by: -30, sa: -1.1, pull: true, nocked: true, ffx: 8, fbx: -8 }],
        [0.36, { ...READY_POSE, crouch: 2, y: -4, lean: 3, fx: 17, fy: -25 + pitch * 6, bx: -1, by: -24, sa: pitch, pull: true, nocked: true, ffx: 10, fbx: -8, toeF: true }],
        [1.0, { ...READY_POSE, crouch: 2, lean: 1, fx: 14, fy: -22 + pitch * 5, bx: 5, by: -21, sa: pitch, ffx: 8, fbx: -7 }],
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
  chargeBucket: number,
  shieldGuard: boolean
): PoseRecord {
  const isBare = !hasWeapon;
  const wf = ((frameIdx % 4) + 4) % 4;
  const base: PoseRecord = {
    face: facing < 0 ? -1 : 1,
    sa: -0.38,
  };

  if (weaponName) {
    base.weapon = weaponName;
    if (
      weaponName === "greatsword" ||
      weaponName === "prism_blade" ||
      weaponName === "null_sever" ||
      weaponName === "greataxe" ||
      weaponName === "hammer" ||
      weaponName === "scythe" ||
      weaponName === "b1_refract_lance"
    ) {
      base.two = true;
      base.sa = 0.28;
    } else if (weaponName === "staff" || weaponName === "astral_staff" || weaponName === "b1_tempest_astrolabe") {
      base.sa = -1.15;
    } else if (weaponName === "bow" || weaponName === "recurve_bow") {
      base.sa = -0.1;
    } else if (
      weaponName === "pistol" ||
      weaponName === "launcher" ||
      weaponName === "rail_cannon" ||
      weaponName === "b1_chrono_disruptor" ||
      weaponName === "crossbow" ||
      weaponName === "heavy_crossbow" ||
      weaponName === "repeating_crossbow"
    ) {
      base.sa = 0.0;
      if (
        weaponName === "launcher" ||
        weaponName === "rail_cannon" ||
        weaponName === "b1_chrono_disruptor" ||
        weaponName === "heavy_crossbow"
      ) {
        base.two = true;
      }
    }
  }
  if (hasOffDagger && (weaponName === "dagger" || weaponName === "twin_quantum")) {
    base.offWeapon = weaponName;
    base.sb = -0.3;
  }

  // Slight back-angle yaw hint when running strictly North
  if (facingDir === "up" && animState !== "attack") {
    base.yaw = facing < 0 ? 0.35 : -0.35;
  }

  if (animState === "idle") {
    const breath = wf % 2 === 1 ? 0.8 : 0;
    const gCrouch = shieldGuard ? 2 : 0;
    const bx = shieldGuard ? 11 : undefined;
    const by = shieldGuard ? -23 : undefined;
    if (isBare) {
      // Preserve class posture identity even when bare-handed at Lv.1
      if (classId === "chroma_mage") {
        const hoverCrouch = [-2.2, -3.0, -2.5, -1.9][wf];
        return { ...base, crouch: hoverCrouch + gCrouch, fx: 8, fy: -20, bx: bx ?? -4, by: by ?? -19, ffx: -2, ffy: -8.2, fbx: -4, fby: -8.8, toeF: true, toeB: true };
      }
      if (classId === "bit_rogue") {
        return { ...base, crouch: 3.4 + breath + gCrouch, lean: 4.0, fx: -4, fy: -14, bx: bx ?? 9, by: by ?? -16, ffx: 7, ffy: -3, fbx: -7, fby: -3, armsFront: true };
      }
      if (classId === "chroma_ranger") {
        return { ...base, crouch: 1.4 + breath + gCrouch, lean: 1.5, yaw: facing < 0 ? 0.36 : -0.36, fx: 9, fy: -18, bx: bx ?? 3, by: by ?? -18, ffx: 6, ffy: -3, fbx: -5, fby: -3, armsFront: true };
      }
      return {
        ...base,
        crouch: breath + gCrouch,
        fx: 7,
        fy: -17 + breath,
        bx: bx ?? 11,
        by: by ?? -18 + breath,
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
        crouch: hoverCrouch + gCrouch,
        lean: 0.6,
        fx: 9,
        fy: -20,
        bx: bx ?? -5,
        by: by ?? -20,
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
        crouch: 1.4 + breath + gCrouch,
        lean: 1.8,
        yaw: facing < 0 ? -0.18 : 0.18,
        fx: 11,
        fy: -19,
        bx: bx ?? 5,
        by: by ?? -18,
        ffx: 5,
        fbx: -5,
        armsFront: true,
        sa: -0.08,
      };
    }
    if (classId === "chroma_ranger") {
      // 45° angled hunter stance with bow lightly drawn
      const isBow = weaponName === "bow" || weaponName === "recurve_bow";
      return {
        ...base,
        crouch: 1.4 + breath + gCrouch,
        lean: 1.2,
        yaw: facing < 0 ? 0.42 : -0.42,
        fx: 13,
        fy: -20,
        bx: bx ?? (isBow ? 3 : 6),
        by: by ?? -19,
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
        crouch: 3.6 + breath + gCrouch,
        lean: 4.4,
        fx: -6,
        fy: -14,
        bx: bx ?? 9,
        by: by ?? -16,
        ffx: 8,
        fbx: -7,
        sa: -2.55,
        sb: 0.35,
      };
    }
    // Prism Knight: grounded wide-footed heavy vanguard stance
    return {
      ...base,
      crouch: 0.9 + breath + gCrouch,
      lean: 0.8,
      fx: 3,
      fy: -15,
      bx: bx ?? 10,
      by: by ?? -18,
      ffx: 6,
      fbx: -6,
      sa: -0.52,
    };
  }

  if (animState === "run") {
    // Class-distinct Run choreography!
    if (classId === "chroma_mage") {
      // Levitation Hover Glide (genuinely 2-3px off ground with swept-back ankles, Astral Comet feel!)
      const mageCrouch = [-3.0, -3.8, -3.3, -2.7][wf];
      const mageLean = [3.6, 4.4, 4.0, 3.4][wf];
      return {
        ...base,
        crouch: mageCrouch + (shieldGuard ? 1.2 : 0),
        lean: mageLean,
        fx: isBare ? 8 : 11,
        fy: -23 + (wf & 1),
        bx: shieldGuard ? 11 : -6,
        by: shieldGuard ? -24 : -21,
        ffx: -2,
        ffy: -9.5,
        fbx: -7,
        fby: -10.5,
        toeF: true,
        toeB: true,
        sa: -0.82,
      };
    }

    if (classId === "bit_rogue") {
      // Low forward-hunched shinobi sprint, reverse-grip trailing blade
      const rogueStrides = [
        { crouch: 4.0, lean: 6.2, ffx: 8, ffy: -3.5, fbx: -8, fby: -3.2 },
        { crouch: 4.8, lean: 6.8, ffx: 2, ffy: -5.2, fbx: 2, fby: -2.6 },
        { crouch: 4.0, lean: 6.2, ffx: -8, ffy: -3.2, fbx: 8, fby: -3.5 },
        { crouch: 4.8, lean: 6.8, ffx: -2, ffy: -2.6, fbx: -2, fby: -5.2 },
      ][wf];
      return {
        ...base,
        crouch: rogueStrides.crouch + (shieldGuard ? 1.2 : 0),
        lean: rogueStrides.lean,
        ffx: rogueStrides.ffx,
        ffy: rogueStrides.ffy,
        fbx: rogueStrides.fbx,
        fby: rogueStrides.fby,
        fx: isBare ? 5 : -8,
        fy: -15 + (wf & 1),
        bx: shieldGuard ? 11 : isBare ? 9 : 7,
        by: shieldGuard ? -23 : -16,
        sa: -2.65,
        sb: 0.35,
      };
    }

    if (classId === "chroma_ranger") {
      // Nimble springy hunter stride with lively airborne hop bounce
      const rangerStrides = [
        { crouch: 1.4, y: -1.8, lean: 3.4, ffx: 7, ffy: -4.2, fbx: -7, fby: -4.0, armShift: 2 },
        { crouch: 2.4, y: -0.5, lean: 3.8, ffx: 1, ffy: -5.6, fbx: 1, fby: -2.6, armShift: 0 },
        { crouch: 1.4, y: -2.1, lean: 3.4, ffx: -7, ffy: -4.0, fbx: 7, fby: -4.2, armShift: -2 },
        { crouch: 2.4, y: -0.6, lean: 3.8, ffx: -1, ffy: -2.6, fbx: -1, fby: -5.6, armShift: 0 },
      ][wf];
      return {
        ...base,
        y: rangerStrides.y,
        crouch: rangerStrides.crouch + (shieldGuard ? 1.2 : 0),
        lean: rangerStrides.lean,
        yaw: facing < 0 ? 0.24 : -0.24,
        ffx: rangerStrides.ffx,
        ffy: rangerStrides.ffy,
        fbx: rangerStrides.fbx,
        fby: rangerStrides.fby,
        fx: (isBare ? 8 : 11) + rangerStrides.armShift,
        fy: -18 + (wf & 1),
        bx: shieldGuard ? 11 : (isBare ? 9 : 3) - rangerStrides.armShift,
        by: shieldGuard ? -23 : -18,
        armsFront: true,
        sa: -0.15,
      };
    }

    if (classId === "pixel_tinker") {
      // Steady two-handed shoulder-angled technical jog
      const tinkerStrides = [
        { crouch: 1.6, lean: 2.6, ffx: 5, ffy: -3.5, fbx: -5, fby: -3.0, armShift: 1 },
        { crouch: 2.5, lean: 3.0, ffx: 1, ffy: -4.6, fbx: 1, fby: -2.5, armShift: 0 },
        { crouch: 1.6, lean: 2.6, ffx: -5, ffy: -3.0, fbx: 5, fby: -3.5, armShift: -1 },
        { crouch: 2.5, lean: 3.0, ffx: -1, ffy: -2.5, fbx: -1, fby: -4.6, armShift: 0 },
      ][wf];
      return {
        ...base,
        crouch: tinkerStrides.crouch + (shieldGuard ? 1.2 : 0),
        lean: tinkerStrides.lean,
        yaw: facing < 0 ? -0.16 : 0.16,
        ffx: tinkerStrides.ffx,
        ffy: tinkerStrides.ffy,
        fbx: tinkerStrides.fbx,
        fby: tinkerStrides.fby,
        fx: (isBare ? 8 : 11) + tinkerStrides.armShift,
        fy: -19 + (wf & 1),
        bx: shieldGuard ? 11 : (isBare ? 9 : 5) - tinkerStrides.armShift,
        by: shieldGuard ? -23 : -18,
        armsFront: true,
        sa: -0.06,
      };
    }

    // Prism Knight: heavy, deliberate grounded armored march with wide steps
    const knightStrides = [
      { crouch: 1.8, lean: 2.6, ffx: 6, ffy: -3.0, fbx: -6, fby: -2.6, armShift: 2 },
      { crouch: 3.0, lean: 3.2, ffx: 1, ffy: -4.0, fbx: 1, fby: -2.2, armShift: 0 },
      { crouch: 1.8, lean: 2.6, ffx: -6, ffy: -2.6, fbx: 6, fby: -3.0, armShift: -2 },
      { crouch: 3.0, lean: 3.2, ffx: -1, ffy: -2.2, fbx: -1, fby: -4.0, armShift: 0 },
    ][wf];
    return {
      ...base,
      crouch: knightStrides.crouch + (shieldGuard ? 1.5 : 0),
      lean: knightStrides.lean,
      ffx: knightStrides.ffx,
      ffy: knightStrides.ffy,
      fbx: knightStrides.fbx,
      fby: knightStrides.fby,
      fx: (isBare ? 7 : 3) + knightStrides.armShift,
      fy: -15 + (wf & 1),
      bx: shieldGuard ? 11 : (isBare ? 10 : 9) - knightStrides.armShift,
      by: shieldGuard ? -23 : -17,
      armsFront: isBare,
    };
  }

  if (animState === "attack") {
    return buildAttackPose(base, attackKind, attackPhase, pitch, hasWeapon, weaponName);
  }

  if (animState === "charge") {
    const deep = chargeBucket === 1;
    const isBow = weaponName === "bow" || weaponName === "recurve_bow";
    const aimedRanged =
      weaponName === "pistol" ||
      weaponName === "launcher" ||
      weaponName === "rail_cannon" ||
      weaponName === "crossbow" ||
      weaponName === "heavy_crossbow" ||
      weaponName === "repeating_crossbow";
    if (!isBare && isBow) {
      return {
        ...base,
        crouch: deep ? 4.2 : 3.0,
        lean: deep ? -2 : -1,
        fx: 16,
        fy: -23 + pitch * 6,
        bx: deep ? 0 : 2,
        by: -23 + pitch * 4,
        sa: pitch,
        pull: true,
        nocked: true,
        ffx: 9,
        fbx: -8,
      };
    }
    const isStaff = weaponName === "staff" || weaponName === "astral_staff";
    if (!isBare && classId === "prism_knight") {
      return {
        ...base,
        two: true,
        crouch: deep ? 3.5 : 2.2,
        y: deep ? -1.5 : 0,
        lean: deep ? -3.5 : -2,
        fx: deep ? 1 : 3,
        fy: deep ? -42 : -37,
        bx: 5,
        by: deep ? -38 : -34,
        sa: deep ? -2.35 : -2.05,
        ffx: deep ? 9 : 7,
        fbx: deep ? -8 : -6,
      };
    }
    if (!isBare && isStaff) {
      return {
        ...base,
        crouch: deep ? 1.5 : 2.5,
        y: deep ? -2.5 : -1,
        lean: deep ? -2.5 : -1.5,
        fx: 10,
        fy: deep ? -35 : -31,
        bx: -5,
        by: deep ? -26 : -23,
        sa: -1.55 + pitch * 0.35,
        ffx: 6,
        fbx: -6,
      };
    }
    if (!isBare && classId === "bit_rogue") {
      return {
        ...base,
        crouch: deep ? 7.2 : 5.8,
        lean: deep ? 5.5 : 4,
        fx: deep ? -8 : -6,
        fy: -15,
        bx: deep ? 11 : 9,
        by: -17,
        sa: -2.65,
        sb: 0.45,
        ffx: 10,
        fbx: -8,
      };
    }
    return {
      ...base,
      crouch: deep ? 5.5 : 4,
      lean: aimedRanged ? (deep ? 2 : 1) : deep ? -4.5 : -3.5,
      fx: isBare ? (deep ? -8 : -7) : aimedRanged ? 13 : deep ? -9 : -8,
      fy: aimedRanged ? -22 + pitch * 5 : deep ? -21 : -20,
      bx: deep ? 5 : 6,
      by: -18,
      sa: aimedRanged ? pitch : deep ? -2.45 : -2.2,
      ffx: deep ? 9 : 7,
      fbx: deep ? -7 : -6,
      armsFront: isBare,
    };
  }

  // Class-specific 4-phase Dash choreography (push-off -> peak burst -> full extension -> brake skid)
  if (classId === "chroma_mage") {
    // Astral Comet Levitation Glide (feet swept off the ground, staff angled across chest)
    const mageY = [-2, -5.5, -5.0, -2.5][wf];
    const mageLean = [4, 7, 6.5, 3.5][wf];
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
    // Shadow Shinobi Sprint (razor-low crouch, twin daggers swept straight back like wings)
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
    // Zephyr Acrobatic Vault-Step (airborne wind hop, front knee tucked high, bow ready)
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
    // Jet-Thruster Power Slide (low boot skid leaning against rocket recoil, weapon leveled ahead)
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

  // Prism Knight Vanguard Shield-Shoulder Tackle (shield braced forward, blade swept behind, driving knee)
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

function buildLoadoutKey(
  classId: ClassId,
  equipment: Partial<Record<EquipSlot, ItemInstance>>,
  animState: PixelfxHeroAnimState,
  frameIdx: number,
  facing: number,
  facingDir: string | undefined,
  rigScale: number,
  extra?: {
    gender?: "male" | "female";
    attackKind?: HeroAttackKind;
    attackProgress?: number;
    aimAngle?: number;
    chargePct?: number;
    shieldGuard?: boolean;
    mageNextElement?: ElementType;
    featherEmpowered?: boolean;
  }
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

  const theme: PixelfxPosedTheme = {
    bareHands: isBareHanded,
    gender,
    headgear,
    backAccessory,
    armorShape,
    bootsShape,
    shielded,
    asymmetricPauldron,
    haloPhase: frameIdx & 3,
    featherEmpowered,
    mageOrbElementColor,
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
    : wRig.weapon === "staff" || wRig.weapon === "astral_staff" || wRig.weapon === "b1_tempest_astrolabe"
      ? "cast_1"
      : wRig.weapon === "bow" || wRig.weapon === "recurve_bow"
        ? "bow_quick_shot"
        : wRig.weapon === "crossbow" || wRig.weapon === "heavy_crossbow" || wRig.weapon === "repeating_crossbow"
          ? "crossbow_snap"
          : wRig.weapon === "pistol" ||
              wRig.weapon === "launcher" ||
              wRig.weapon === "rail_cannon" ||
              wRig.weapon === "b1_chrono_disruptor"
            ? "shoot"
            : wRig.weapon === "dagger" || wRig.weapon === "twin_quantum"
              ? "flurry_1"
              : "slash_1";
  const attackKind = extra?.attackKind ?? defaultAttackKind;
  const clampedProg = Math.min(0.999, Math.max(0, extra?.attackProgress ?? (frameIdx % 4) * 0.25));
  const phase = Math.min(5, Math.max(0, Math.floor(clampedProg * 6)));
  const pitch = computeLocalPitch(extra?.aimAngle);
  const pitchBucket = pitch < -0.1 ? -1 : pitch > 0.1 ? 1 : 0;
  const chargeBucket = (extra?.chargePct ?? 0) >= 0.65 ? 1 : 0;
  const shieldGuard = Boolean(extra?.shieldGuard);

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
    chargeBucket,
    shieldGuard
  );

  const elemTag = wInst?.infusedElement && (wInst.enhanceLevel ?? 0) >= 5 ? wInst.infusedElement : "";
  const enhTag = (wInst?.enhanceLevel ?? 0) >= 5 ? "glow" : "";
  const sigTag = mageNextEl ? `m:${mageNextEl}` : featherEmpowered ? "fe" : "";
  const dirTag = facingDir === "up" ? "U" : "F";
  const fSign = facing < 0 ? -1 : 1;
  const stateTag =
    animState === "attack"
      ? `${attackKind}:${phase}:${pitchBucket}`
      : animState === "charge"
        ? `chg:${chargeBucket}:${pitchBucket}`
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

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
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
  const out = posedFn(pose, theme, rigScale);
  const fullScale = rigScale >= 0.9;
  const w = fullScale ? 92 : 72;
  const h = fullScale ? 76 : 56;
  const anchorX = Math.floor(w / 2);
  const anchorY = fullScale ? 64 : 46;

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
        const dist = Math.hypot(dx, dy) / rad;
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

  // Extra subtle aura rim on +5+ weapons / legendary gear
  if (hasGlowBoost && glows.length === 0) {
    const cr = wGlow & 0xff;
    const cg = (wGlow >>> 8) & 0xff;
    const cb = (wGlow >>> 16) & 0xff;
    const cy = Math.round(anchorY - 14 * rigScale);
    const rad = Math.round(11 * rigScale);
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const px = anchorX + dx;
        const py = cy + dy;
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const dist = Math.hypot(dx, dy) / Math.max(1, rad);
        if (dist > 1) continue;
        const k = (1 - dist) * 0.28;
        const idx = py * w + px;
        frame.light[idx] = ((255 << 24) | (Math.round(cb * k) << 16) | (Math.round(cg * k) << 8) | Math.round(cr * k)) >>> 0;
      }
    }
  }

  const [colorCanvas, cCtx] = makeCanvas(w, h);
  const cImg = cCtx.createImageData(w, h);
  new Uint32Array(cImg.data.buffer).set(frame.color);
  cCtx.putImageData(cImg, 0, 0);

  const [lightCanvas, lCtx] = makeCanvas(w, h);
  const lImg = lCtx.createImageData(w, h);
  new Uint32Array(lImg.data.buffer).set(frame.light);
  lCtx.putImageData(lImg, 0, 0);

  // Lazy-bake whiteCanvas, bleachedCanvas, and per-color tinted dash/silhouette canvases on first demand!
  let whiteCanvasCache: HTMLCanvasElement | null = null;
  let bleachedCanvasCache: HTMLCanvasElement | null = null;
  let tintedCanvasCache: Map<string, HTMLCanvasElement> | null = null;

  const ensureWhiteCanvas = (): HTMLCanvasElement => {
    if (whiteCanvasCache) return whiteCanvasCache;
    const [wc, wCtx] = makeCanvas(w, h);
    const wImg = wCtx.createImageData(w, h);
    const wBuf = new Uint32Array(wImg.data.buffer);
    for (let i = 0; i < pixels.length; i++) {
      if ((pixels[i] >>> 24) > 128) wBuf[i] = 0xffffffff;
    }
    wCtx.putImageData(wImg, 0, 0);
    whiteCanvasCache = wc;
    return wc;
  };

  const ensureBleachedCanvas = (): HTMLCanvasElement => {
    if (bleachedCanvasCache) return bleachedCanvasCache;
    const [bc, bCtx] = makeCanvas(w, h);
    const bImg = bCtx.createImageData(w, h);
    const bBuf = new Uint32Array(bImg.data.buffer);
    for (let i = 0; i < pixels.length; i++) {
      const col = pixels[i];
      if ((col >>> 24) > 128) bBuf[i] = toBleachedColor(col);
    }
    bCtx.putImageData(bImg, 0, 0);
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
      if (oldest !== undefined) tintedCanvasCache.delete(oldest);
    }
    const tintU32 = (hex(colorHex) | 0xff000000) >>> 0;
    const [tc, tCtx] = makeCanvas(w, h);
    const tImg = tCtx.createImageData(w, h);
    const tBuf = new Uint32Array(tImg.data.buffer);
    for (let i = 0; i < pixels.length; i++) {
      if ((pixels[i] >>> 24) > 128) tBuf[i] = tintU32;
    }
    tCtx.putImageData(tImg, 0, 0);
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
    actor: {
      mask: { w, h, data: maskData },
      pixels,
      x: -anchorX,
      y: -anchorY,
      w,
      h,
      head: [0, -Math.round(30 * rigScale)],
      chest: [0, -Math.round(21 * rigScale)],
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
  extra?: {
    gender?: "male" | "female";
    attackKind?: HeroAttackKind;
    attackProgress?: number;
    aimAngle?: number;
    chargePct?: number;
    shieldGuard?: boolean;
    mageNextElement?: ElementType;
    featherEmpowered?: boolean;
  }
): BakedPixelfxHero {
  const built = buildLoadoutKey(classId, equipment, animState, frameIdx, facing, facingDir, rigScale, extra);
  let baked = FRAME_CACHE.get(built.key);
  if (baked) {
    // True LRU recency refresh
    FRAME_CACHE.delete(built.key);
    FRAME_CACHE.set(built.key, baked);
    return baked;
  }
  if (FRAME_CACHE.size >= MAX_CACHE_SIZE) {
    const oldest = FRAME_CACHE.keys().next().value;
    if (oldest !== undefined) FRAME_CACHE.delete(oldest);
  }
  const wInst = equipment.weapon;
  const wDef = wInst ? ITEMS[wInst.defId] : undefined;
  const hasGlowBoost = Boolean(
    (wInst && wInst.enhanceLevel >= 5) ||
      wDef?.rarity === "epic" ||
      wDef?.rarity === "legendary"
  );
  baked = bakeFrame(built.pose, built.theme, rigScale, built.wGlow, hasGlowBoost);
  FRAME_CACHE.set(built.key, baked);
  return baked;
}

const RAINBOW_GLINT_COLS = ["#ff5a7e", "#ffe066", "#6effa8", "#5ef2ff", "#c266ff"];
const MAGE_ORBIT_DEFAULT_COLS = ["#ff5a36", "#5ef2ff", "#ffe066"];

/**
 * Renders the full 3D-rigged & shaded `pixelfx` character model (with dynamic 4-slot gear,
 * cached dash echo tints, merged single-pass additive light buffer, pre-baked 7x7 orbiting
 * accessory sprite, and bespoke per-class live signature effects) onto any 2D canvas.
 */
export function drawPixelfxHero(ctx: CanvasRenderingContext2D, opts: PixelfxHeroDrawOptions) {
  const {
    classId,
    gender = "male",
    equipment,
    x,
    y,
    rigScale = 0.62,
    drawScale = 1,
    walkFrame,
    facing,
    facingDir = facing < 0 ? "left" : "right",
    animState = "idle",
    attackKind,
    attackProgress,
    aimAngle,
    dashAngle,
    chargePct,
    shieldGuard,
    hitFlash = false,
    bleached = false,
    silhouette = false,
    silhouetteColor = "#0a0814",
    time = 0,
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
    ctx.drawImage(silImg, 0, 0, baked.w, baked.h, dx, dy, dw, dh);
    return;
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
    ctx.drawImage(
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

  // Dash echo silhouettes — drawn directly from per-frame cached tint canvases (ZERO silCv/source-in per frame!)
  if (animState === "dash" && !hitFlash) {
    const dAng = dashAngle ?? (facing < 0 ? Math.PI : 0);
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
    ctx.drawImage(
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
    ctx.drawImage(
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

  // Bit Rogue signature: 1px horizontal micro-glitch + RGB chromatic split for ~2 frames during idle or post-dash!
  const rogueGlitchCycle = time % 2.4;
  const rogueMicroGlitch =
    classId === "bit_rogue" &&
    !hitFlash &&
    !bleached &&
    (roguePostDashGlitch || (animState === "idle" && rogueGlitchCycle > 2.31));
  if (rogueMicroGlitch) {
    const cyanGhost = baked.getTintedCanvas("#2ef2ff");
    const magGhost = baked.getTintedCanvas("#ff2e63");
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * 0.42;
    ctx.drawImage(cyanGhost, 0, 0, baked.w, baked.h, dx - unit, dy, dw, dh);
    ctx.drawImage(magGhost, 0, 0, baked.w, baked.h, dx + unit, dy, dw, dh);
    ctx.globalAlpha = prevAlpha;
  }

  // Main hero body pass
  const baseImg = hitFlash
    ? baked.whiteCanvas
    : bleached
      ? baked.bleachedCanvas
      : baked.colorCanvas;
  const bodyDx = rogueMicroGlitch && ((Math.floor(time * 30) & 1) === 0) ? dx + unit : dx;
  ctx.drawImage(baseImg, 0, 0, baked.w, baked.h, bodyDx, dy, dw, dh);

  // Front set-aura color pass (normal source-over)
  if (auraFront) {
    ctx.drawImage(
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
  // Combines setAura back/front light, baked hero lightCanvas, and class additive signature details
  // in ONE ctx.save()/restore() block to minimize GPU/CPU state changes!
  if (!hitFlash && !bleached) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    if (auraBack) {
      ctx.drawImage(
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

    ctx.drawImage(baked.lightCanvas, 0, 0, baked.w, baked.h, bodyDx, dy, dw, dh);

    if (auraFront) {
      ctx.drawImage(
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
      const sheenCycle = time % 2.6;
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

    ctx.restore();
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
      ctx.drawImage(sprite, 0, 0, 7, 7, ox - 3 * unit, oy - 3 * unit, 7 * unit, 7 * unit);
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
