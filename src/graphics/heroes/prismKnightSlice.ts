import { CLASSES } from "../../data/classes";
import { ELEMENT_META, normalizeElement } from "../../data/elements";
import { ITEMS, RARITY_INFO } from "../../data/items";
import type {
  ClassId,
  EquipSlot,
  EquipVisualShape,
  ItemDef,
  ItemInstance,
} from "../../data/types";
import type { QualityTier } from "../../dev/previewTypes";
import {
  clearFrame,
  createFrame,
  hex,
  mix,
  posedStyled,
} from "../../vfx/pixelfx/core/index.js";
import type {
  PixelfxFrame,
  PixelfxPosedSprite,
  PixelfxPosedTheme,
} from "../../vfx/pixelfxTypes";
import type { VfxManager } from "../../vfx/vfxManager";
import { vnCanvasFont } from "../../vfx/vnCanvasFont";
import {
  HERO_ANIM_CLIPS,
  type AnimEventKind,
  type AnimFrameEvent,
  type HeroAnimClipId,
} from "../animData";
import { AnimStateMachine, type AnimSnapshot } from "../animStateMachine";
import { PixelBuf, hexToU32, hueRampFromHex, mixU32, rgba } from "../pixelCraft";
import type { HeroFacingDir } from "../paperDoll";
import { resolveHeroGearShape } from "../pixelfxHeroModels";

// =========================================================================
// INVARIANTS & STATE DEFINITIONS
// =========================================================================

/** Immutable gameplay collision radius from src/game.ts & docs/ART_STYLE.md §1.2. */
export const PRISM_KNIGHT_HITBOX_RADIUS = 5.5;
export const PRISM_KNIGHT_CLASS_ID: ClassId = "prism_knight";

export const HERO_4_DIRECTIONS: readonly HeroFacingDir[] = ["down", "up", "left", "right"];

export type PrismKnightStateId =
  | "idle"
  | "walk"
  | "sprint"
  | "attack"
  | "charge"
  | "skill_e"
  | "ult_q"
  | "dash"
  | "hurt"
  | "downed"
  | "revive"
  | "sit_rest";

export type PrismKnightEquipPresetId =
  | "novice"
  | "knight_t2"
  | "quartz_t3"
  | "sovereign_t5";

export type PrismKnightEnhanceTier = 0 | 5 | 10;

export interface PrismKnightStateMeta {
  readonly id: PrismKnightStateId;
  readonly clipId: HeroAnimClipId;
  readonly label: string;
  readonly vnLabel: string;
  readonly isNewInG4: boolean;
  readonly timingSummary: string;
  readonly eventSummary: string;
}

export const PRISM_KNIGHT_STATE_IDS: readonly PrismKnightStateId[] = [
  "idle",
  "walk",
  "sprint",
  "attack",
  "charge",
  "skill_e",
  "ult_q",
  "dash",
  "hurt",
  "downed",
  "revive",
  "sit_rest",
];

export const PRISM_KNIGHT_STATE_META: Readonly<Record<PrismKnightStateId, PrismKnightStateMeta>> = {
  idle: {
    id: "idle",
    clipId: "idle",
    label: "Idle",
    vnLabel: "Đứng Nghỉ (Thở 4f)",
    isNewInG4: false,
    timingSummary: "4f · 4.5 FPS · Loop",
    eventSummary: "Nhịp thở lệch pha ±0.8px + orbit phụ kiện",
  },
  walk: {
    id: "walk",
    clipId: "walk",
    label: "Walk",
    vnLabel: "Đi Bộ (4f)",
    isNewInG4: true,
    timingSummary: "4f · 8 FPS · Loop",
    eventSummary: "onFootstep (f1, f3) + walk-dust-tiny",
  },
  sprint: {
    id: "sprint",
    clipId: "sprint",
    label: "Sprint",
    vnLabel: "Chạy Nhanh (Lao 6f)",
    isNewInG4: true,
    timingSummary: "6f · 13.6 FPS · Loop",
    eventSummary: "Nghiêng 12° + onFootstep (f1, f4) + bụi chân",
  },
  attack: {
    id: "attack",
    clipId: "attack_1",
    label: "Attack (N1-N3)",
    vnLabel: "Tam Liên Trảm (3 Nhịp)",
    isNewInG4: false,
    timingSummary: "5f/5f/6f · Ant/Act+Smear/Rec",
    eventSummary: "onVfxFrame(smear 110–160°) + onHitFrame",
  },
  charge: {
    id: "charge",
    clipId: "charge",
    label: "Charge",
    vnLabel: "Tụ Lực Thánh Kiếm",
    isNewInG4: false,
    timingSummary: "6f · 15 FPS · Golden Aura",
    eventSummary: "onVfxFrame(charge-ready/release) + onHitFrame",
  },
  skill_e: {
    id: "skill_e",
    clipId: "skill_e",
    label: "Skill [E]",
    vnLabel: "Kỹ Năng Vũ Khí [E]",
    isNewInG4: false,
    timingSummary: "6f · 15 FPS · Shield-Lance",
    eventSummary: "onAudioCue(skill_cast) + onVfxFrame + onHitFrame",
  },
  ult_q: {
    id: "ult_q",
    clipId: "ult_q",
    label: "Ult [Q]",
    vnLabel: "Bão Kiếm Ánh Sáng [Q]",
    isNewInG4: false,
    timingSummary: "8f · 13 FPS · 360° Storm",
    eventSummary: "onVfxFrame(overdrive/ult_burst) + onHitFrame + onAfterimage",
  },
  dash: {
    id: "dash",
    clipId: "dash",
    label: "Dash",
    vnLabel: "Lướt Dư Ảnh Cyan",
    isNewInG4: false,
    timingSummary: "3f · 16.5 FPS · PA-B Ghost",
    eventSummary: "3× onAfterimage (cyan PA-B) + onIFrameEnd",
  },
  hurt: {
    id: "hurt",
    clipId: "hurt",
    label: "Hurt",
    vnLabel: "Trúng Đòn (Flash 2 Pha)",
    isNewInG4: true,
    timingSummary: "3f · 15 FPS · 2-Phase Flash",
    eventSummary: "1-2f White + 2-4f Crimson Tint + onVfxFrame(hit-spark)",
  },
  downed: {
    id: "downed",
    clipId: "downed",
    label: "Downed",
    vnLabel: "Ngã Gục (Chữ GỤC!)",
    isNewInG4: true,
    timingSummary: "4f · 8 FPS · holdOnEnd",
    eventSummary: "Quỳ -> Gục hẳn + vnCanvasFont(\"GỤC!\") + onVfxFrame(downed-ring)",
  },
  revive: {
    id: "revive",
    clipId: "revive",
    label: "Revive",
    vnLabel: "Hồi Sinh (Cột Sáng)",
    isNewInG4: true,
    timingSummary: "5f · 8.33 FPS · Prism Pillar",
    eventSummary: "Cột sáng Lăng Kính + onVfxFrame(heal-burst) + onIFrameEnd",
  },
  sit_rest: {
    id: "sit_rest",
    clipId: "sit_rest",
    label: "Sit / Rest",
    vnLabel: "Ngồi Nghỉ Thu Kiếm",
    isNewInG4: true,
    timingSummary: "4f · 3 FPS · Loop",
    eventSummary: "Ngồi thu kiếm cạnh lửa trại/trụ + onVfxFrame(heal-mote)",
  },
};

export const PRISM_KNIGHT_EQUIPMENT_PRESETS: Readonly<
  Record<
    PrismKnightEquipPresetId,
    { label: string; slots: Partial<Record<EquipSlot, string>> }
  >
> = {
  novice: {
    label: "Tân Thủ (Tay Không)",
    slots: {},
  },
  knight_t2: {
    label: "Vệ Binh T2 (Đồng Cỏ)",
    slots: {
      helmet: "hlm_meadow_crest",
      armor: "arm_meadow_mail",
      boots: "bts_meadow_strider",
      weapon: "wpn_meadow_edge",
      accessory: "rng_breeze",
    },
  },
  quartz_t3: {
    label: "Lăng Kính T3 (Thạch Anh)",
    slots: {
      helmet: "hlm_quartz_visor",
      armor: "arm_quartz_plate",
      boots: "bts_quartz_greaves",
      weapon: "wpn_quartz_reaver",
      accessory: "rng_quartz_eye",
    },
  },
  sovereign_t5: {
    label: "Chí Tôn T5 (Cầu Vồng)",
    slots: {
      helmet: "hlm_prism_halo",
      armor: "arm_prism_mantle",
      boots: "bts_void_walkers",
      weapon: "wpn_chroma_sovereign",
      accessory: "rng_spectrum",
    },
  },
};

export function buildPrismKnightEquipment(
  presetId: PrismKnightEquipPresetId = "quartz_t3",
  enhanceTier: PrismKnightEnhanceTier = 5,
  overrides?: Partial<Record<EquipSlot, string | null>>
): Partial<Record<EquipSlot, ItemInstance>> {
  const base = PRISM_KNIGHT_EQUIPMENT_PRESETS[presetId]?.slots ?? {};
  const out: Partial<Record<EquipSlot, ItemInstance>> = {};
  const slots: readonly EquipSlot[] = ["helmet", "armor", "boots", "weapon", "accessory"];

  const defaultInfuse =
    presetId === "sovereign_t5" ? "chroma" : presetId === "knight_t2" ? "wind" : "ice";

  for (const slot of slots) {
    const overrideDef = overrides ? overrides[slot] : undefined;
    const defId = overrideDef === null ? undefined : overrideDef ?? base[slot];
    if (!defId || !ITEMS[defId]) continue;
    out[slot] = {
      uid: `pk_${presetId}_${slot}`,
      defId,
      qty: 1,
      enhanceLevel: enhanceTier,
      infusedElement: enhanceTier >= 5 ? defaultInfuse : undefined,
    };
  }
  return out;
}

// =========================================================================
// PALETTE & RIGGING CONSTANTS
// =========================================================================

const FRAME_W = 72;
const FRAME_H = 56;
const ANCHOR_X = 36;
const ANCHOR_Y = 46;
const RIG_SCALE = 0.62;

const INK_DEFAULT = hex("#0e0c18") >>> 0;
const SEAM_DEFAULT = hex("#222436") >>> 0;
const SKIN_RAMP_HEX = ["#ffe0c4", "#f0b98e", "#c98b63", "#8f5940"];
const SKIN_RAMP = SKIN_RAMP_HEX.map((c) => hex(c) >>> 0);
const NOVICE_BOOTS_RAMP = ["#9c7352", "#785338", "#573924", "#362214"].map((c) => hex(c) >>> 0);

const PK_HAIR_RAMP = ["#8ceeff", "#48b6e6", "#2a70a6", "#193e66"].map((c) => hex(c) >>> 0);
const PK_NOVICE_TUNIC = ["#b8c6de", "#7e8fb0", "#51607d", "#333d54"].map((c) => hex(c) >>> 0);
const PK_NOVICE_CORE = ["#7d8ca8", "#566480", "#3a4559", "#242c3b"].map((c) => hex(c) >>> 0);
const PK_CLOAK_DEFAULT = ["#7af4ff", "#30a6e8", "#1c5eb8", "#103275"].map((c) => hex(c) >>> 0);
const PK_SHIELD_DEFAULT = ["#ffffff", "#66eeff", "#268bd6", "#164882"].map((c) => hex(c) >>> 0);

const HERO_HEADGEAR_BY_SHAPE: Partial<
  Record<EquipVisualShape, NonNullable<PixelfxPosedTheme["headgear"]>>
> = {
  hood: "gear_hood",
  visor: "gear_visor",
  crest: "gear_crest",
  crown: "gear_crown",
  halo: "gear_halo",
};

type PoseRecord = Record<string, number | string | boolean | undefined>;

const posedFn = posedStyled as unknown as (
  pose: PoseRecord,
  theme?: PixelfxPosedTheme,
  scale?: number
) => PixelfxPosedSprite;

// 4-direction yaw angles keeping top-left light [-0.55, 0.72, 0.5] consistent and faces visible on left/right/down.
const DIR_YAW: Record<HeroFacingDir, number> = {
  right: -0.1,
  down: 0.72,
  left: 1.98,
  up: -2.05,
};

function rampFromHex(baseHex: string, darkHex = "#111322", hiHex = "#ffffff"): number[] {
  const b = hex(baseHex) >>> 0;
  const d = hex(darkHex) >>> 0;
  const h = hex(hiHex) >>> 0;
  return [mix(b, h, 0.42) >>> 0, b, mix(b, d, 0.38) >>> 0, mix(b, d, 0.68) >>> 0];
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

function toCyanGhostColor(col: number): number {
  const a = col >>> 24;
  if (a === 0) return 0;
  const r = col & 0xff;
  const g = (col >>> 8) & 0xff;
  const b = (col >>> 16) & 0xff;
  const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
  // PA-B Hyper-Neon Cyan tint (#38f8ff -> #b8ffff)
  const nr = Math.round(28 + lum * 120);
  const ng = Math.round(180 + lum * 75);
  const nb = 255;
  return ((a << 24) | (nb << 16) | (ng << 8) | nr) >>> 0;
}

function toHurtTintColor(col: number): number {
  const a = col >>> 24;
  if (a === 0) return 0;
  const r = col & 0xff;
  const g = (col >>> 8) & 0xff;
  const b = (col >>> 16) & 0xff;
  // 2-Phase Hit Flash Phase 2: 52% crimson-rose blend keeping armor/plate line detail readable
  const nr = Math.min(255, Math.round(r * 0.48 + 255 * 0.52));
  const ng = Math.min(255, Math.round(g * 0.48 + 68 * 0.52));
  const nb = Math.min(255, Math.round(b * 0.48 + 102 * 0.52));
  return ((a << 24) | (nb << 16) | (ng << 8) | nr) >>> 0;
}

function u32ToLightToDarkRamp(ramp: readonly number[]): Uint32Array {
  // PixelBuf.litEllipse expects index 0 = darkest, index n-1 = brightest.
  // Pixelfx ramps are index 0 = brightest, index 3 = darkest.
  const n = ramp.length;
  const out = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = ramp[n - 1 - i] >>> 0;
  }
  return out;
}

// =========================================================================
// LOADOUT RESOLUTION (INCLUDING 5TH SLOT: ACCESSORY)
// =========================================================================

interface ResolvedPrismLoadout {
  key: string;
  theme: PixelfxPosedTheme;
  weaponName: string | undefined;
  hasWeapon: boolean;
  enhanceLevel: number;
  elementHex: string;
  wGlow: number;
  hasGlowBoost: boolean;
  shellRamp: number[];
  coreRamp: number[];
  headRamp: number[];
  bootsRamp: number[];
  cloakRamp: number[];
  shieldRamp: number[];
  weaponColors: Record<string, number>;
  eyeHex: string;
  markHex: string;
  accDef: ItemDef | undefined;
  accEnhance: number;
  accShape: string;
  accPrimaryHex: string;
  accAccentHex: string;
}

function resolvePrismWeaponName(def: ItemDef | undefined): string {
  if (!def) return "sword";
  const shape = def.visualStyle?.shape;
  if (def.id === "hid_boss_eraser_edge" || def.id === "exo_wpn_blood_greatsword") {
    return "null_sever";
  }
  if (
    def.id === "wp_starfall_blade" ||
    def.id === "hid_craft_prism_blade" ||
    def.id === "wpn_chroma_sovereign" ||
    def.id === "sea_wpn_spring_katana"
  ) {
    return "prism_blade";
  }
  if (def.id === "wp_eclipse_reaver" || def.id === "wpn_void_scythe") return "scythe";
  if (def.id === "wpn_warden_cleaver" || def.id === "exo_wpn_thunder_halberd") return "greataxe";
  if (def.id === "wp_forge_hammer" || def.id === "wpn_quake_maul") return "hammer";
  if (def.id === "b1_wpn_refract_lance") return "b1_refract_lance";
  if (shape === "halberd") return "spear";
  if (def.iconKind === "axe") return "greataxe";
  if (shape === "greatsword" || shape === "sovereign" || (def.tier ?? 1) >= 3) {
    return "greatsword";
  }
  return "sword";
}

function resolvePrismLoadout(
  equipment: Partial<Record<EquipSlot, ItemInstance>>
): ResolvedPrismLoadout {
  const hInst = equipment.helmet;
  const aInst = equipment.armor;
  const bInst = equipment.boots;
  const wInst = equipment.weapon;
  const accInst = equipment.accessory;

  const hDef = hInst ? ITEMS[hInst.defId] : undefined;
  const aDef = aInst ? ITEMS[aInst.defId] : undefined;
  const bDef = bInst ? ITEMS[bInst.defId] : undefined;
  const wDef = wInst ? ITEMS[wInst.defId] : undefined;
  const accDef = accInst ? ITEMS[accInst.defId] : undefined;

  const helmetShape = resolveHeroGearShape("helmet", hDef?.visualStyle?.shape);
  const armorShape = resolveHeroGearShape("armor", aDef?.visualStyle?.shape);
  const bootsShape = resolveHeroGearShape("boots", bDef?.visualStyle?.shape);
  const accShapeExplicit = resolveHeroGearShape("accessory", accDef?.visualStyle?.shape);

  const isBareHanded = !wDef;
  const weaponName = wDef ? resolvePrismWeaponName(wDef) : undefined;

  const maxEquipEnhance = Math.max(
    hInst?.enhanceLevel ?? 0,
    aInst?.enhanceLevel ?? 0,
    bInst?.enhanceLevel ?? 0,
    wInst?.enhanceLevel ?? 0,
    accInst?.enhanceLevel ?? 0
  );
  const enhanceLevel = wInst?.enhanceLevel ?? maxEquipEnhance;

  const elemSource =
    (wInst && wInst.enhanceLevel >= 5 && wInst.infusedElement) ||
    (accInst && accInst.enhanceLevel >= 5 && accInst.infusedElement) ||
    "prism";

  const elementHex =
    enhanceLevel >= 5
      ? ELEMENT_META[normalizeElement(elemSource)].color
      : wDef?.accentColor ?? (wDef ? RARITY_INFO[wDef.rarity].color : "#4be8ff");

  const wBaseHex =
    wDef?.visualStyle?.primary ?? wDef?.visualColor ?? (wDef ? RARITY_INFO[wDef.rarity].color : "#b8daf8");
  const bU = hex(wBaseHex) >>> 0;
  const eU = hex(elementHex) >>> 0;
  const wU = hex("#ffffff") >>> 0;

  const weaponColors: Record<string, number> = {
    hi: mix(eU, wU, enhanceLevel >= 10 ? 0.85 : 0.55) >>> 0,
    a: mix(bU, wU, enhanceLevel >= 10 ? 0.45 : 0.25) >>> 0,
    b: bU,
    d: mix(bU, hex("#161524") >>> 0, 0.45) >>> 0,
    gold: enhanceLevel >= 5 ? eU : hex("#ffd84a") >>> 0,
    goldD: mix(enhanceLevel >= 5 ? eU : hex("#ffd84a") >>> 0, hex("#2a1b10") >>> 0, 0.45) >>> 0,
  };

  const shellRamp = aDef
    ? rampFromHex(aDef.visualStyle?.primary ?? aDef.visualColor ?? RARITY_INFO[aDef.rarity].color)
    : PK_NOVICE_TUNIC;
  const coreRamp = aDef
    ? rampFromHex(aDef.accentColor ?? aDef.visualColor ?? RARITY_INFO[aDef.rarity].color)
    : PK_NOVICE_CORE;

  let headgear: PixelfxPosedTheme["headgear"] = "hair";
  let headRamp = PK_HAIR_RAMP;
  if (hDef) {
    const mapped = helmetShape ? HERO_HEADGEAR_BY_SHAPE[helmetShape] : undefined;
    if (hDef.id === "hlm_prism_halo" || hDef.id === "sea_hlm_eclipse_halo") {
      headgear = "halo_crown";
      headRamp = PK_HAIR_RAMP;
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
    } else if (mapped) {
      headgear = mapped;
      headRamp = rampFromHex(
        hDef.visualStyle?.primary ?? hDef.visualColor ?? RARITY_INFO[hDef.rarity].color
      );
    } else {
      headgear = "plume_helm";
      headRamp = rampFromHex(
        hDef.visualStyle?.primary ?? hDef.visualColor ?? RARITY_INFO[hDef.rarity].color
      );
    }
  }

  let backAccessory: PixelfxPosedTheme["backAccessory"] = aDef ? "cape" : "none";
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
      backAccessory = "amber_thrusters";
    } else if (aDef.id === "b1_arm_crimson_ward") {
      backAccessory = "b1_crimson_ward";
    } else if (armorShape === "mantle" || aDef.rarity === "legendary") {
      backAccessory = "prism_wings";
    }
  }

  const cloakRamp = aDef
    ? rampFromHex(aDef.accentColor ?? aDef.visualColor ?? RARITY_INFO[aDef.rarity].color, "#0e0a1a", "#ffffff")
    : PK_CLOAK_DEFAULT;

  const bootsRamp = bDef
    ? rampFromHex(bDef.visualStyle?.primary ?? bDef.visualColor ?? RARITY_INFO[bDef.rarity].color)
    : NOVICE_BOOTS_RAMP;

  const armorAccent = aDef
    ? hex(aDef.accentColor ?? RARITY_INFO[aDef.rarity].color) >>> 0
    : hex("#5ef2ff") >>> 0;

  const markHex = enhanceLevel >= 5 ? elementHex : "#5ef2ff";
  const eyeHex = hDef || aDef || wDef ? "#7af8ff" : "#263147";

  const theme: PixelfxPosedTheme = {
    bareHands: isBareHanded,
    headgear,
    backAccessory,
    armorShape,
    bootsShape,
    shielded: !isBareHanded,
    shell: shellRamp,
    core: coreRamp,
    head: headRamp,
    face: SKIN_RAMP,
    boots: bootsRamp,
    cloak: cloakRamp,
    hair: PK_HAIR_RAMP,
    shield: PK_SHIELD_DEFAULT,
    ink: INK_DEFAULT,
    seam: SEAM_DEFAULT,
    mark: hex(markHex) >>> 0,
    eye: hex(eyeHex) >>> 0,
    helmetAccent: hDef
      ? hex(hDef.accentColor ?? RARITY_INFO[hDef.rarity].color) >>> 0
      : hex("#5ef2ff") >>> 0,
    armorAccent,
    weaponColors,
  };

  const hasGlowBoost = Boolean(
    enhanceLevel >= 5 || wDef?.rarity === "epic" || wDef?.rarity === "legendary"
  );

  const accEnhance = accInst?.enhanceLevel ?? enhanceLevel;
  const accShape =
    accShapeExplicit ??
    (accDef?.iconKind === "book"
      ? "book"
      : accDef?.iconKind === "disc" || accDef?.id === "hid_craft_siphon_sigil"
        ? "disc"
        : "ring_orb");
  const accPrimaryHex = accDef
    ? accDef.visualStyle?.primary ?? accDef.accentColor ?? RARITY_INFO[accDef.rarity].color
    : "#5ef2ff";
  const accAccentHex = accDef
    ? accDef.visualStyle?.accent ?? (accEnhance >= 5 ? elementHex : "#ffffff")
    : "#ffffff";

  // Cache key explicitly includes all 5 Paper-Doll slots (including `accessory`!) + enhance tier.
  const enhanceBucket = enhanceLevel >= 10 ? "10" : enhanceLevel >= 5 ? "5" : "0";
  const key = [
    hDef?.id ?? "nh",
    aDef?.id ?? "na",
    bDef?.id ?? "nb",
    wDef?.id ?? "nw",
    accDef?.id ?? "nacc",
    enhanceBucket,
    enhanceLevel >= 5 ? normalizeElement(elemSource) : "none",
  ].join("|");

  return {
    key,
    theme,
    weaponName,
    hasWeapon: !isBareHanded,
    enhanceLevel,
    elementHex,
    wGlow: eU,
    hasGlowBoost,
    shellRamp,
    coreRamp,
    headRamp,
    bootsRamp,
    cloakRamp,
    shieldRamp: PK_SHIELD_DEFAULT,
    weaponColors,
    eyeHex,
    markHex,
    accDef,
    accEnhance,
    accShape,
    accPrimaryHex,
    accAccentHex,
  };
}

// =========================================================================
// POSED RIG BUILDER FOR UPRIGHT / DYNAMIC CLIPS
// =========================================================================

function buildClipPose(
  clipId: HeroAnimClipId,
  frameIdx: number,
  facingDir: HeroFacingDir,
  loadout: ResolvedPrismLoadout
): PoseRecord {
  const isBare = !loadout.hasWeapon;
  const wName = loadout.weaponName;
  const isTwoHand =
    loadout.hasWeapon &&
    (wName === "greatsword" ||
      wName === "prism_blade" ||
      wName === "null_sever" ||
      wName === "greataxe" ||
      wName === "hammer" ||
      wName === "spear" ||
      wName === "b1_refract_lance");

  const base: PoseRecord = {
    face: 1,
    yaw: DIR_YAW[facingDir],
    sa: -0.45,
  };
  if (wName) {
    base.weapon = wName;
    if (isTwoHand) {
      base.two = true;
      base.sa = 0.24;
    }
  }

  // Upward facing slightly adjusts pitch/shield so back crest + sword edge stay readable
  const dirPitch = facingDir === "down" ? 0.22 : facingDir === "up" ? -0.22 : 0;

  switch (clipId) {
    case "idle": {
      const breath = frameIdx === 1 ? 0.9 : frameIdx === 2 ? 0.45 : frameIdx === 3 ? -0.25 : 0;
      if (isBare) {
        return {
          ...base,
          crouch: breath,
          fx: 7,
          fy: -17 + breath,
          bx: 11,
          by: -18 + breath,
          ffx: -2,
          ffy: -3,
          fbx: 3,
          fby: -3,
          armsFront: true,
        };
      }
      return {
        ...base,
        crouch: breath,
        fx: 3,
        fy: -15 + breath * 0.6,
        bx: 9,
        by: -17 + breath * 0.6,
        sa: -0.58 + (frameIdx === 1 ? 0.05 : 0),
        ffx: -2.5,
        ffy: -3,
        fbx: 3,
        fby: -3,
      };
    }

    case "walk": {
      const strides = [
        { crouch: 0.6, lean: 1.5, ffx: 4.5, ffy: -3.2, fbx: -4.5, fby: -3.0, armShift: 2.2 },
        { crouch: 1.4, lean: 1.8, ffx: 0.5, ffy: -4.4, fbx: 0.5, fby: -2.6, armShift: 0 },
        { crouch: 0.6, lean: 1.5, ffx: -4.5, ffy: -3.0, fbx: 4.5, fby: -3.2, armShift: -2.2 },
        { crouch: 1.4, lean: 1.8, ffx: -0.5, ffy: -2.6, fbx: -0.5, fby: -4.4, armShift: 0 },
      ][frameIdx % 4];
      return {
        ...base,
        crouch: strides.crouch,
        lean: strides.lean,
        ffx: strides.ffx,
        ffy: strides.ffy,
        fbx: strides.fbx,
        fby: strides.fby,
        fx: (isBare ? 7 : 3) + strides.armShift,
        fy: -15.5 + (frameIdx & 1) * 0.8,
        bx: (isBare ? 10 : 8) - strides.armShift,
        by: -16.5,
        sa: -0.45,
        armsFront: isBare,
      };
    }

    case "sprint": {
      // 6-frame deep forward athletic sprint (~12 deg lean, sweeping sword back, toe push-off)
      const s = [
        { crouch: 3.2, lean: 7.5, ffx: 7.5, ffy: -4.2, fbx: -7.5, fby: -3.8, toeF: false, toeB: true, arm: -4 },
        { crouch: 4.0, lean: 8.5, ffx: 3.0, ffy: -5.8, fbx: -2.5, fby: -2.4, toeF: false, toeB: false, arm: -5 },
        { crouch: 2.8, lean: 8.0, ffx: -4.5, ffy: -3.4, fbx: 6.5, fby: -4.6, toeF: true, toeB: false, arm: -3 },
        { crouch: 3.2, lean: 7.5, ffx: -7.5, ffy: -3.8, fbx: 7.5, fby: -4.2, toeF: true, toeB: false, arm: -4 },
        { crouch: 4.0, lean: 8.5, ffx: -2.5, ffy: -2.4, fbx: 3.0, fby: -5.8, toeF: false, toeB: false, arm: -5 },
        { crouch: 2.8, lean: 8.0, ffx: 6.5, ffy: -4.6, fbx: -4.5, fby: -3.4, toeF: false, toeB: true, arm: -3 },
      ][frameIdx % 6];
      return {
        ...base,
        two: false,
        crouch: s.crouch,
        lean: s.lean,
        hy: 1.2,
        fx: isBare ? 5 + s.arm * 0.5 : -6 + s.arm * 0.35,
        fy: -16 + (frameIdx % 2),
        bx: 10 - s.arm * 0.4,
        by: -19,
        sa: isBare ? -0.4 : -2.35,
        ffx: s.ffx,
        ffy: s.ffy,
        fbx: s.fbx,
        fby: s.fby,
        toeF: s.toeF,
        toeB: s.toeB,
        armsFront: isBare,
      };
    }

    case "attack_1": {
      const f = Math.min(4, Math.max(0, frameIdx));
      const frames: PoseRecord[] = [
        { ...base, crouch: 2.5, lean: -2.5, fx: -5, fy: -35, sa: -2.1 + dirPitch * 0.3, bx: 10, by: -20, ffx: 8, fbx: -8 },
        { ...base, crouch: 5.5, lean: 6.0, x: 2, fx: 22, fy: -20 + dirPitch * 6, sa: 0.65 + dirPitch * 0.45, bx: -8, by: -24, ffx: 14, fbx: -10, toeB: true },
        { ...base, crouch: 6.0, lean: 5.5, x: 2, fx: 21, fy: -18 + dirPitch * 6, sa: 0.78 + dirPitch * 0.45, bx: -9, by: -24, ffx: 14, fbx: -10, toeB: true },
        { ...base, crouch: 4.0, lean: 3.0, fx: 16, fy: -19, sa: 0.35, bx: -3, by: -21, ffx: 10, fbx: -8 },
        { ...base, crouch: 2.0, lean: 1.0, fx: 10, fy: -17, sa: -0.35, bx: 6, by: -18, ffx: 6, fbx: -6 },
      ];
      return frames[f];
    }

    case "attack_2": {
      const f = Math.min(4, Math.max(0, frameIdx));
      const frames: PoseRecord[] = [
        { ...base, crouch: 6.0, lean: 4.0, fx: 17, fy: -15, sa: 0.92, bx: -6, by: -22, ffx: 11, fbx: -9 },
        { ...base, crouch: 1.5, lean: 5.5, fx: 21, fy: -34 + dirPitch * 5, sa: -1.1 + dirPitch * 0.4, bx: -7, by: -19, ffx: 13, fbx: -9, toeB: true },
        { ...base, crouch: 1.0, lean: 4.5, fx: 17, fy: -38 + dirPitch * 5, sa: -1.45 + dirPitch * 0.4, bx: -6, by: -18, ffx: 12, fbx: -8 },
        { ...base, crouch: 2.5, lean: 2.5, fx: 14, fy: -28, sa: -0.95, bx: 2, by: -19, ffx: 9, fbx: -7 },
        { ...base, crouch: 2.0, lean: 1.0, fx: 9, fy: -18, sa: -0.55, bx: 7, by: -18, ffx: 6, fbx: -6 },
      ];
      return frames[f];
    }

    case "attack_3": {
      const f = Math.min(5, Math.max(0, frameIdx));
      const two = loadout.hasWeapon;
      const frames: PoseRecord[] = [
        { ...base, two, crouch: 2.0, y: -1, lean: -3.5, fx: 0, fy: -40, sa: -2.4, ffx: 8, fbx: -7 },
        { ...base, two, crouch: -1.0, y: -4.5, lean: 0, fx: 8, fy: -43, sa: -1.75, ffx: 9, fbx: -5, toeF: true },
        { ...base, two, crouch: 7.5, y: 0, lean: 7.5, fx: 22, fy: -15, sa: 0.94, ffx: 15, fbx: -11, toeB: true },
        { ...base, two, crouch: 8.0, y: 0, lean: 6.5, fx: 21, fy: -14, sa: 1.0, ffx: 15, fbx: -11, toeB: true },
        { ...base, two, crouch: 5.0, y: 0, lean: 3.5, fx: 16, fy: -18, sa: 0.35, ffx: 11, fbx: -9 },
        { ...base, two, crouch: 2.5, y: 0, lean: 1.0, fx: 9, fy: -19, sa: -0.45, ffx: 7, fbx: -7 },
      ];
      return frames[f];
    }

    case "charge": {
      const f = Math.min(5, Math.max(0, frameIdx));
      const two = loadout.hasWeapon;
      const frames: PoseRecord[] = [
        { ...base, two, crouch: 3.0, lean: -2.0, fx: 3, fy: -37, bx: 7, by: -33, sa: -2.0, ffx: 7, fbx: -6 },
        { ...base, two, crouch: 4.0, y: -1.5, lean: -3.5, fx: 1, fy: -42, bx: 5, by: -38, sa: -2.35, ffx: 9, fbx: -8 },
        { ...base, two, crouch: 6.8, y: 0, lean: 7.0, fx: 22, fy: -16, sa: 0.9, ffx: 14, fbx: -10, toeB: true },
        { ...base, two, crouch: 7.2, y: 0, lean: 6.0, fx: 21, fy: -15, sa: 0.96, ffx: 14, fbx: -10, toeB: true },
        { ...base, two, crouch: 4.5, y: 0, lean: 3.0, fx: 15, fy: -20, sa: 0.2, ffx: 10, fbx: -8 },
        { ...base, two, crouch: 2.0, y: 0, lean: 1.0, fx: 8, fy: -18, sa: -0.45, ffx: 6, fbx: -6 },
      ];
      return frames[f];
    }

    case "skill_e": {
      const f = Math.min(5, Math.max(0, frameIdx));
      const frames: PoseRecord[] = [
        { ...base, crouch: 4.5, lean: -3.0, fx: -4, fy: -19, sa: -0.1, bx: 12, by: -22, ffx: 9, fbx: -8 },
        { ...base, crouch: 5.5, lean: -4.0, fx: -6, fy: -20, sa: -0.05, bx: 13, by: -23, ffx: 10, fbx: -9 },
        { ...base, crouch: 6.0, lean: 8.0, fx: 24, fy: -20 + dirPitch * 5, sa: dirPitch * 0.4, bx: -6, by: -24, ffx: 15, fbx: -11, toeB: true },
        { ...base, crouch: 5.5, lean: 7.0, fx: 23, fy: -20 + dirPitch * 5, sa: dirPitch * 0.4, bx: -5, by: -23, ffx: 15, fbx: -11, toeB: true },
        { ...base, crouch: 3.5, lean: 3.0, fx: 15, fy: -20, sa: -0.25, bx: 5, by: -20, ffx: 10, fbx: -8 },
        { ...base, crouch: 2.0, lean: 1.0, fx: 8, fy: -17, sa: -0.48, bx: 9, by: -18, ffx: 6, fbx: -6 },
      ];
      return frames[f];
    }

    case "ult_q": {
      const f = Math.min(7, Math.max(0, frameIdx));
      const two = loadout.hasWeapon;
      if (f === 0) {
        return { ...base, two, crouch: 5.5, lean: -2.0, fx: 2, fy: -34, sa: -1.9, ffx: 9, fbx: -9 };
      }
      if (f === 1) {
        return { ...base, two, crouch: 6.5, lean: -3.0, fx: 0, fy: -38, sa: -2.2, ffx: 10, fbx: -10 };
      }
      if (f >= 2 && f <= 5) {
        const spinYaw = DIR_YAW[facingDir] - ((f - 1) / 4) * Math.PI * 2;
        return {
          ...base,
          two,
          yaw: spinYaw,
          crouch: 4.5,
          y: -1.5,
          lean: 4.5,
          fx: 21,
          fy: -21,
          sa: 0.06,
          bx: -9,
          by: -23,
          ffx: 11,
          fbx: -11,
        };
      }
      if (f === 6) {
        return { ...base, two, crouch: 6.0, lean: 5.0, fx: 19, fy: -16, sa: 0.8, ffx: 13, fbx: -10, toeB: true };
      }
      return { ...base, two, crouch: 2.0, lean: 1.0, fx: 8, fy: -18, sa: -0.45, ffx: 6, fbx: -6 };
    }

    case "dash": {
      const f = Math.min(2, Math.max(0, frameIdx));
      const frames: PoseRecord[] = [
        { ...base, crouch: 7.0, lean: 6.0, fx: -6, fy: -14, bx: 9, by: -16, sa: -2.5, ffx: 6, ffy: -3, fbx: -6, fby: -3 },
        { ...base, crouch: 5.5, lean: 9.5, fx: -9, fy: -14, bx: 10, by: -15, sa: -2.75, ffx: 9, ffy: -4.5, fbx: -9, fby: -4.5 },
        { ...base, crouch: 3.0, lean: 4.0, fx: -2, fy: -16, bx: 8, by: -18, sa: -1.4, ffx: 7, ffy: -3, fbx: -5, fby: -3 },
      ];
      return frames[f];
    }

    case "hurt": {
      const f = Math.min(2, Math.max(0, frameIdx));
      const frames: PoseRecord[] = [
        { ...base, crouch: 4.5, lean: -7.5, hx: -2, hy: -2.5, fx: -9, fy: -26, bx: 12, by: -27, sa: -2.3, ffx: 6, fbx: -8, toeF: true },
        { ...base, crouch: 6.0, lean: -4.5, hx: -1, hy: -1.5, fx: -5, fy: -21, bx: 10, by: -23, sa: -1.9, ffx: 5, fbx: -7 },
        { ...base, crouch: 3.0, lean: -1.0, hx: 0, hy: 0, fx: 1, fy: -17, bx: 9, by: -19, sa: -0.9, ffx: 4, fbx: -5 },
      ];
      return frames[f];
    }

    case "revive": {
      const f = Math.min(4, Math.max(0, frameIdx));
      // f0 uses custom kneeling PixelBuf; f1..f4 rise dynamically inside the Prism Pillar
      const frames: PoseRecord[] = [
        { ...base, y: -0.6, crouch: 10.0, lean: 4.5, fx: 8, fy: -10, bx: -4, by: -14, sa: -0.9, ffx: 7, ffy: -2, fbx: -7, fby: -5 },
        { ...base, y: -0.6, crouch: 8.5, lean: 3.5, fx: 9, fy: -15, bx: -3, by: -17, sa: -1.1, ffx: 6, ffy: -2.5, fbx: -6, fby: -4.5 },
        { ...base, y: -1.5, crouch: 4.0, lean: 1.0, fx: 10, fy: -28, bx: 4, by: -22, sa: -1.35, ffx: 4, ffy: -3, fbx: -4, fby: -3 },
        { ...base, y: -1.0, crouch: 0.0, lean: -1.5, fx: 9, fy: -38, bx: 7, by: -24, sa: -1.55, ffx: 3, ffy: -3, fbx: -3, fby: -3 },
        { ...base, y: 0, crouch: 1.0, lean: 0.0, fx: 3, fy: -16, bx: 9, by: -18, sa: -0.55, ffx: -2, ffy: -3, fbx: 3, fby: -3 },
      ];
      return frames[f];
    }

    default:
      return base;
  }
}

// =========================================================================
// SCULPTED PIXELBUF FRAMES: DOWNED (4F), SIT_REST (4F), REVIVE-F0
// =========================================================================

interface FrameBakeResult {
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  colorCanvas: HTMLCanvasElement;
  lightCanvas: HTMLCanvasElement;
  bleachedCanvas: HTMLCanvasElement;
  whiteCanvas: HTMLCanvasElement;
  hurtTintCanvas: HTMLCanvasElement | null;
  cyanGhostCanvas: HTMLCanvasElement | null;
}

function finalizePixelBufToFrame(
  buf: PixelBuf,
  lightPoints: readonly { x: number; y: number; col: number; rad: number }[],
  needHurtTint: boolean,
  needCyanGhost: boolean
): FrameBakeResult {
  buf.smoothEdge();
  buf.applyRimLight(hexToU32("#fff8e8"), 0.26, 0.2);
  buf.applySelout(hexToU32("#1c2036"), INK_DEFAULT, 0.4);

  const w = buf.w;
  const h = buf.h;
  const frame: PixelfxFrame = createFrame(w, h, 0, 0);
  clearFrame(frame);
  frame.color.set(buf.px);

  for (const g of lightPoints) {
    const rad = Math.max(2, Math.ceil(g.rad));
    const cr = g.col & 0xff;
    const cg = (g.col >>> 8) & 0xff;
    const cb = (g.col >>> 16) & 0xff;
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const px = Math.round(g.x + dx);
        const py = Math.round(g.y + dy);
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const dist = Math.hypot(dx, dy) / rad;
        if (dist > 1) continue;
        const k = (1 - dist) * (1 - dist) * 0.55;
        const idx = py * w + px;
        const cur = frame.light[idx];
        const nr = Math.min(255, (cur & 255) + Math.round(cr * k));
        const ng = Math.min(255, ((cur >>> 8) & 255) + Math.round(cg * k));
        const nb = Math.min(255, ((cur >>> 16) & 255) + Math.round(cb * k));
        frame.light[idx] = ((255 << 24) | (nb << 16) | (ng << 8) | nr) >>> 0;
      }
    }
  }

  return buildCanvasesFromArrays(
    w,
    h,
    ANCHOR_X,
    ANCHOR_Y,
    frame.color,
    frame.light,
    needHurtTint,
    needCyanGhost
  );
}

function buildCanvasesFromArrays(
  w: number,
  h: number,
  anchorX: number,
  anchorY: number,
  colorBuf: Uint32Array,
  lightBuf: Uint32Array,
  needHurtTint: boolean,
  needCyanGhost: boolean
): FrameBakeResult {
  const [colorCanvas, cCtx] = makeCanvas(w, h);
  const cImg = cCtx.createImageData(w, h);
  new Uint32Array(cImg.data.buffer).set(colorBuf);
  cCtx.putImageData(cImg, 0, 0);

  const [lightCanvas, lCtx] = makeCanvas(w, h);
  const lImg = lCtx.createImageData(w, h);
  new Uint32Array(lImg.data.buffer).set(lightBuf);
  lCtx.putImageData(lImg, 0, 0);

  const [whiteCanvas, wCtx] = makeCanvas(w, h);
  const wImg = wCtx.createImageData(w, h);
  const wArr = new Uint32Array(wImg.data.buffer);

  const [bleachedCanvas, bCtx] = makeCanvas(w, h);
  const bImg = bCtx.createImageData(w, h);
  const bArr = new Uint32Array(bImg.data.buffer);

  let hurtTintCanvas: HTMLCanvasElement | null = null;
  let hArr: Uint32Array | null = null;
  let hCtx: CanvasRenderingContext2D | null = null;
  let hImg: ImageData | null = null;
  if (needHurtTint) {
    [hurtTintCanvas, hCtx] = makeCanvas(w, h);
    hImg = hCtx.createImageData(w, h);
    hArr = new Uint32Array(hImg.data.buffer);
  }

  let cyanGhostCanvas: HTMLCanvasElement | null = null;
  let gArr: Uint32Array | null = null;
  let gCtx: CanvasRenderingContext2D | null = null;
  let gImg: ImageData | null = null;
  if (needCyanGhost) {
    [cyanGhostCanvas, gCtx] = makeCanvas(w, h);
    gImg = gCtx.createImageData(w, h);
    gArr = new Uint32Array(gImg.data.buffer);
  }

  for (let i = 0; i < colorBuf.length; i++) {
    const col = colorBuf[i];
    if ((col >>> 24) > 128) {
      wArr[i] = 0xffffffff;
      bArr[i] = toBleachedColor(col);
      if (hArr) hArr[i] = toHurtTintColor(col);
      if (gArr) gArr[i] = toCyanGhostColor(col);
    }
  }
  wCtx.putImageData(wImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  if (hCtx && hImg) hCtx.putImageData(hImg, 0, 0);
  if (gCtx && gImg) gCtx.putImageData(gImg, 0, 0);

  return {
    w,
    h,
    anchorX,
    anchorY,
    colorCanvas,
    lightCanvas,
    bleachedCanvas,
    whiteCanvas,
    hurtTintCanvas,
    cyanGhostCanvas,
  };
}

function drawSwordSegment(
  buf: PixelBuf,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  loadout: ResolvedPrismLoadout
) {
  if (!loadout.hasWeapon) return;
  const bladeHi = loadout.weaponColors.hi >>> 0;
  const bladeMid = loadout.weaponColors.a >>> 0;
  const bladeDark = loadout.weaponColors.d >>> 0;
  const goldCol = loadout.weaponColors.gold >>> 0;
  const gripCol = hexToU32("#6a3224");

  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  // Blade length & hilt crossguard
  const steps = Math.ceil(len * 2);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const px = x0 + dx * u;
    const py = y0 + dy * u;
    if (u < 0.22) {
      buf.pset(px, py, gripCol);
    } else if (u < 0.29) {
      buf.pset(px - nx * 2, py - ny * 2, goldCol);
      buf.pset(px - nx, py - ny, goldCol);
      buf.pset(px, py, goldCol);
      buf.pset(px + nx, py + ny, goldCol);
      buf.pset(px + nx * 2, py + ny * 2, goldCol);
    } else {
      buf.pset(px - nx * 0.8, py - ny * 0.8, bladeHi);
      buf.pset(px, py, u > 0.85 ? bladeHi : bladeMid);
      buf.pset(px + nx * 0.8, py + ny * 0.8, bladeDark);
    }
  }
}

function drawShieldShape(
  buf: PixelBuf,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  shieldR: Uint32Array,
  gemCol: number
) {
  buf.litEllipse(cx, cy, rx, ry, shieldR);
  buf.pset(cx, cy, gemCol);
  buf.pset(cx - 0.5, cy - 0.5, 0xffffffff);
}

function drawHelmetDetails(
  buf: PixelBuf,
  cx: number,
  cy: number,
  dir: HeroFacingDir,
  loadout: ResolvedPrismLoadout,
  headR: Uint32Array,
  dimEye: boolean
) {
  const hg = loadout.theme.headgear;
  const eyeCol = dimEye ? mixU32(hexToU32(loadout.eyeHex), hexToU32("#30405a"), 0.65) : hexToU32(loadout.eyeHex);
  const accentCol = loadout.theme.helmetAccent ?? hexToU32("#5ef2ff");

  buf.litEllipse(cx, cy, 3.2, 3.0, headR);

  // Plume/crest/crown/halo accents
  if (hg === "halo_crown" || hg === "gear_halo") {
    buf.pset(cx - 2, cy - 4, accentCol);
    buf.pset(cx - 1, cy - 4.5, 0xffffffff);
    buf.pset(cx, cy - 5, accentCol);
    buf.pset(cx + 1, cy - 4.5, 0xffffffff);
    buf.pset(cx + 2, cy - 4, accentCol);
  } else if (hg === "royal_crown" || hg === "gear_crown") {
    buf.rect(cx - 2, cy - 4, 5, 1, accentCol);
    buf.pset(cx - 2, cy - 5, accentCol);
    buf.pset(cx, cy - 5, 0xffffffff);
    buf.pset(cx + 2, cy - 5, accentCol);
  } else if (hg === "dragon_helm" || hg === "gear_visor") {
    buf.pset(cx - 3, cy - 3, headR[2]);
    buf.pset(cx + 3, cy - 3, headR[2]);
    buf.pset(cx, cy - 4, accentCol);
  } else if (hg === "antler_crest" || hg === "gear_crest" || hg === "plume_helm") {
    buf.pset(cx, cy - 4, accentCol);
    buf.pset(cx + (dir === "left" ? 1 : -1), cy - 5, headR[3]);
  }

  // Visor slit on front-facing directions
  if (dir === "down") {
    buf.rect(cx - 2, cy, 4, 1, eyeCol);
  } else if (dir === "right") {
    buf.rect(cx, cy, 3, 1, eyeCol);
  } else if (dir === "left") {
    buf.rect(cx - 2, cy, 3, 1, eyeCol);
  } else {
    // Up direction: show back crest/plume stripe instead of eyes
    buf.rect(cx - 1, cy - 2, 2, 3, accentCol);
  }
}

function bakeDownedPixelFrame(
  frameIdx: number,
  dir: HeroFacingDir,
  loadout: ResolvedPrismLoadout
): FrameBakeResult {
  const buf = new PixelBuf(FRAME_W, FRAME_H);
  const ax = ANCHOR_X;
  const ay = ANCHOR_Y;

  const shellR = u32ToLightToDarkRamp(loadout.shellRamp);
  const coreR = u32ToLightToDarkRamp(loadout.coreRamp);
  const headR = u32ToLightToDarkRamp(loadout.headRamp);
  const bootsR = u32ToLightToDarkRamp(loadout.bootsRamp);
  const cloakR = u32ToLightToDarkRamp(loadout.cloakRamp);
  const shieldR = u32ToLightToDarkRamp(loadout.shieldRamp);
  const markCol = hexToU32(loadout.markHex);
  const lightPoints: { x: number; y: number; col: number; rad: number }[] = [];

  const s = dir === "left" ? -1 : 1;
  const f = Math.min(3, Math.max(0, frameIdx));

  if (f === 0) {
    // Frame 0: Dropping onto one knee, torso hunched forward (~18 px tall)
    if (dir === "up") {
      buf.litEllipse(ax, ay - 6, 4.5, 4.0, cloakR);
      buf.litEllipse(ax - 3, ay - 2, 2.2, 1.8, bootsR);
      buf.litEllipse(ax + 3, ay - 2, 2.2, 1.8, bootsR);
      buf.litEllipse(ax, ay - 10, 4.5, 3.6, shellR);
      drawHelmetDetails(buf, ax, ay - 15, dir, loadout, headR, false);
      if (loadout.hasWeapon) drawSwordSegment(buf, ax + 5, ay - 11, ax + 8, ay - 2, loadout);
    } else if (dir === "down") {
      buf.litEllipse(ax - 3, ay - 2, 2.2, 1.8, bootsR);
      buf.litEllipse(ax + 3, ay - 2, 2.2, 1.8, bootsR);
      buf.litEllipse(ax, ay - 8, 4.8, 3.8, shellR);
      buf.pset(ax, ay - 8, markCol);
      drawHelmetDetails(buf, ax, ay - 14, dir, loadout, headR, false);
      if (loadout.hasWeapon) {
        drawShieldShape(buf, ax - 5, ay - 6, 2.2, 3.2, shieldR, markCol);
        drawSwordSegment(buf, ax + 5, ay - 10, ax + 7, ay - 1, loadout);
      }
    } else {
      buf.litEllipse(ax - s * 4, ay - 7, 4.0, 4.0, cloakR);
      buf.litEllipse(ax - s * 3, ay - 2, 2.5, 1.8, bootsR);
      buf.litEllipse(ax + s * 3, ay - 2, 2.4, 1.8, bootsR);
      buf.litCapsule(ax - s * 1, ay - 5, ax + s * 2, ay - 11, 3.5, 3.8, shellR);
      buf.pset(ax + s * 2, ay - 9, markCol);
      drawHelmetDetails(buf, ax + s * 3, ay - 14, dir, loadout, headR, false);
      if (loadout.hasWeapon) {
        drawShieldShape(buf, ax + s * 5, ay - 6, 2.0, 3.0, shieldR, markCol);
        drawSwordSegment(buf, ax - s * 2, ay - 10, ax + s * 7, ay - 2, loadout);
      }
    }
    lightPoints.push({ x: ax, y: ay - 12, col: markCol, rad: 5 });
  } else if (f === 1) {
    // Frame 1: Collapsing sideways onto hip & shield (~13 px tall)
    if (dir === "down" || dir === "up") {
      buf.litEllipse(ax, ay - 4, 6.0, 3.2, cloakR);
      buf.litEllipse(ax - 4, ay - 2, 2.5, 1.6, bootsR);
      buf.litEllipse(ax + 4, ay - 2, 2.5, 1.6, bootsR);
      buf.litCapsule(ax - 3, ay - 4, ax + 2, ay - 8, 3.6, 3.8, shellR);
      drawHelmetDetails(buf, ax + 3, ay - 10, dir, loadout, headR, false);
      if (loadout.hasWeapon) {
        drawShieldShape(buf, ax - 6, ay - 3, 2.5, 2.4, shieldR, markCol);
        drawSwordSegment(buf, ax + 4, ay - 6, ax + 11, ay - 1, loadout);
      }
    } else {
      buf.litEllipse(ax - s * 5, ay - 5, 4.5, 2.8, cloakR);
      buf.litCapsule(ax - s * 7, ay - 2, ax - s * 2, ay - 4, 2.0, 2.2, bootsR);
      buf.litCapsule(ax - s * 2, ay - 4, ax + s * 4, ay - 7, 3.4, 3.6, shellR);
      drawHelmetDetails(buf, ax + s * 5, ay - 9, dir, loadout, headR, false);
      if (loadout.hasWeapon) {
        drawShieldShape(buf, ax + s * 2, ay - 3, 2.4, 2.4, shieldR, markCol);
        drawSwordSegment(buf, ax + s * 4, ay - 5, ax + s * 12, ay - 1, loadout);
      }
    }
    lightPoints.push({ x: ax + s * 2, y: ay - 7, col: markCol, rad: 4 });
  } else {
    // Frame 2 (impact) & Frame 3 (held collapsed prone on ground, breathing subtle)
    const sag = f === 3 ? 1 : 0;
    if (dir === "down") {
      // Legs back, armored shoulders + fallen helmet closest, shield + sword splayed on ground
      buf.litEllipse(ax, ay - 6 + sag, 6.2, 2.8, cloakR);
      buf.litEllipse(ax - 3, ay - 8 + sag, 2.2, 1.8, bootsR);
      buf.litEllipse(ax + 3, ay - 8 + sag, 2.2, 1.8, bootsR);
      buf.litEllipse(ax, ay - 4 + sag, 5.2, 2.8, shellR);
      buf.litEllipse(ax - 4, ay - 4 + sag, 2.2, 1.8, coreR);
      buf.litEllipse(ax + 4, ay - 4 + sag, 2.2, 1.8, coreR);
      drawHelmetDetails(buf, ax + 1, ay - 2 + sag, dir, loadout, headR, true);
      if (loadout.hasWeapon) {
        drawShieldShape(buf, ax - 7, ay - 2, 2.6, 2.0, shieldR, markCol);
        drawSwordSegment(buf, ax + 5, ay - 2, ax + 14, ay - 1, loadout);
      }
    } else if (dir === "up") {
      // Helmet away, draped cloak across floor, boots closest
      drawHelmetDetails(buf, ax - 1, ay - 7 + sag, dir, loadout, headR, true);
      buf.litEllipse(ax, ay - 5 + sag, 5.6, 3.0, cloakR);
      buf.litEllipse(ax - 4, ay - 5 + sag, 2.2, 1.8, shellR);
      buf.litEllipse(ax + 4, ay - 5 + sag, 2.2, 1.8, shellR);
      buf.litEllipse(ax - 3, ay - 2, 2.3, 1.8, bootsR);
      buf.litEllipse(ax + 3, ay - 2, 2.3, 1.8, bootsR);
      if (loadout.hasWeapon) {
        drawShieldShape(buf, ax - 7, ay - 4, 2.4, 2.0, shieldR, markCol);
        drawSwordSegment(buf, ax + 5, ay - 5, ax + 13, ay - 2, loadout);
      }
    } else {
      // Left / Right full prone horizontal body (~21 px wide, ~7-8 px tall)
      buf.litEllipse(ax - s * 4, ay - 3 + sag, 5.8, 2.4, cloakR);
      buf.litCapsule(ax - s * 10, ay - 2, ax - s * 4, ay - 3, 1.9, 2.1, bootsR);
      buf.litCapsule(ax - s * 4, ay - 3 + sag, ax + s * 3, ay - 4 + sag, 3.1, 3.4, shellR);
      buf.litEllipse(ax + s * 1, ay - 5 + sag, 2.2, 1.8, coreR);
      drawHelmetDetails(buf, ax + s * 6, ay - 3 + sag, dir, loadout, headR, true);
      if (loadout.hasWeapon) {
        drawShieldShape(buf, ax + s * 0, ay - 1, 2.6, 1.9, shieldR, markCol);
        drawSwordSegment(buf, ax + s * 5, ay - 1, ax + s * 15, ay, loadout);
      }
    }
    lightPoints.push({ x: ax + s * 4, y: ay - 3, col: hexToU32("#ff5268"), rad: 4 });
  }

  return finalizePixelBufToFrame(buf, lightPoints, false, false);
}

function bakeSitRestPixelFrame(
  frameIdx: number,
  dir: HeroFacingDir,
  loadout: ResolvedPrismLoadout
): FrameBakeResult {
  const buf = new PixelBuf(FRAME_W, FRAME_H);
  const ax = ANCHOR_X;
  const ay = ANCHOR_Y;

  const shellR = u32ToLightToDarkRamp(loadout.shellRamp);
  const coreR = u32ToLightToDarkRamp(loadout.coreRamp);
  const headR = u32ToLightToDarkRamp(loadout.headRamp);
  const bootsR = u32ToLightToDarkRamp(loadout.bootsRamp);
  const cloakR = u32ToLightToDarkRamp(loadout.cloakRamp);
  const shieldR = u32ToLightToDarkRamp(loadout.shieldRamp);
  const markCol = hexToU32(loadout.markHex);

  const b = frameIdx === 1 ? 0.5 : frameIdx === 2 ? 1 : frameIdx === 3 ? 0.5 : 0;
  const s = dir === "left" ? -1 : 1;

  if (dir === "down") {
    // Draped cape behind
    buf.litEllipse(ax, ay - 5 + b * 0.4, 6.0, 4.0, cloakR);
    // Cross-legged seated boots/greaves
    buf.litCapsule(ax - 5, ay - 2, ax - 1, ay - 1.5, 1.8, 1.6, bootsR);
    buf.litCapsule(ax + 5, ay - 2, ax + 1, ay - 1.5, 1.8, 1.6, bootsR);
    // Seated torso + shoulder pauldrons
    buf.litEllipse(ax, ay - 7 + b, 4.2, 4.2, shellR);
    buf.litEllipse(ax - 4, ay - 9 + b, 2.2, 1.7, shellR);
    buf.litEllipse(ax + 4, ay - 9 + b, 2.2, 1.7, shellR);
    buf.pset(ax, ay - 7 + b, markCol);
    // Arms resting on knee / sword pommel
    buf.litCapsule(ax - 4, ay - 8 + b, ax - 2, ay - 4, 1.3, 1.1, coreR);
    buf.litCapsule(ax + 4, ay - 8 + b, ax + 6, ay - 11 + b * 0.5, 1.3, 1.1, coreR);
    // Helmet relaxed
    drawHelmetDetails(buf, ax, ay - 13 + b, dir, loadout, headR, false);
    // Kite shield leaned beside left hip
    if (loadout.hasWeapon) {
      drawShieldShape(buf, ax - 6.5, ay - 4.5, 2.1, 3.6, shieldR, markCol);
      // Sword planted vertically hilt-up on right side!
      drawSwordSegment(buf, ax + 6.5, ay - 13, ax + 6.5, ay - 1, loadout);
    }
  } else if (dir === "up") {
    // Facing away (e.g. facing campfire!)
    buf.litEllipse(ax - 4.5, ay - 2, 2.0, 1.6, bootsR);
    buf.litEllipse(ax + 4.5, ay - 2, 2.0, 1.6, bootsR);
    buf.litEllipse(ax, ay - 7 + b, 4.4, 4.2, shellR);
    buf.litEllipse(ax, ay - 5 + b * 0.5, 5.8, 4.4, cloakR);
    buf.litEllipse(ax - 4, ay - 9 + b, 2.2, 1.7, shellR);
    buf.litEllipse(ax + 4, ay - 9 + b, 2.2, 1.7, shellR);
    drawHelmetDetails(buf, ax, ay - 13 + b, dir, loadout, headR, false);
    if (loadout.hasWeapon) {
      drawShieldShape(buf, ax - 6.5, ay - 5, 2.0, 3.4, shieldR, markCol);
      drawSwordSegment(buf, ax + 6.5, ay - 13, ax + 6.5, ay - 1, loadout);
    }
  } else {
    // Side 3/4 seated profile (left or right)
    buf.litEllipse(ax - s * 4, ay - 4 + b * 0.3, 4.4, 3.6, cloakR);
    // Tucked forward knee & resting boot
    buf.litCapsule(ax - s * 2, ay - 2, ax + s * 4, ay - 4, 2.0, 1.8, coreR);
    buf.litCapsule(ax + s * 4, ay - 4, ax + s * 5, ay - 1.5, 1.9, 1.7, bootsR);
    buf.litEllipse(ax - s * 3, ay - 2, 2.0, 1.6, bootsR);
    // Torso & shoulder
    buf.litEllipse(ax - s * 1, ay - 7.5 + b, 3.5, 4.2, shellR);
    buf.litEllipse(ax - s * 0.5, ay - 9.5 + b, 2.2, 1.8, shellR);
    buf.pset(ax + s * 1.5, ay - 7.5 + b, markCol);
    // Resting arm reaching to planted sword hilt
    buf.litCapsule(ax, ay - 8 + b, ax + s * 5.5, ay - 10.5 + b * 0.5, 1.3, 1.1, coreR);
    drawHelmetDetails(buf, ax + s * 0.5, ay - 13.5 + b, dir, loadout, headR, false);
    if (loadout.hasWeapon) {
      drawShieldShape(buf, ax - s * 4.5, ay - 4, 2.0, 3.5, shieldR, markCol);
      drawSwordSegment(buf, ax + s * 6.5, ay - 13, ax + s * 6.5, ay - 1, loadout);
    }
  }

  return finalizePixelBufToFrame(
    buf,
    [{ x: ax, y: ay - 10, col: markCol, rad: 4.5 }],
    false,
    false
  );
}

// =========================================================================
// PRE-BAKED 5TH SLOT ACCESSORY SPRITE & SMEAR ARCS (0 GC IN RENDER)
// =========================================================================

interface BakedMiniSprite {
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  colorCanvas: HTMLCanvasElement;
  lightCanvas: HTMLCanvasElement;
  bleachedCanvas: HTMLCanvasElement;
  whiteCanvas: HTMLCanvasElement;
}

const ACCESSORY_CACHE = new Map<string, BakedMiniSprite>();
const SMEAR_CACHE = new Map<string, BakedMiniSprite>();

function getOrBakeAccessorySprite(loadout: ResolvedPrismLoadout): BakedMiniSprite | null {
  if (!loadout.accDef) return null;
  const cacheKey = `${loadout.accDef.id}|${loadout.accEnhance >= 5 ? loadout.elementHex : "0"}`;
  const existing = ACCESSORY_CACHE.get(cacheKey);
  if (existing) return existing;

  const w = 11;
  const h = 11;
  const buf = new PixelBuf(w, h);
  const cx = 5;
  const cy = 5;
  const pri = hexToU32(loadout.accPrimaryHex);
  const acc = hexToU32(loadout.accAccentHex);
  const dark = mixU32(pri, hexToU32("#100c18"), 0.55);
  const hi = mixU32(acc, 0xffffffff, 0.55);

  if (loadout.accShape === "book") {
    buf.rect(2, 2, 7, 7, dark);
    buf.rect(3, 3, 5, 5, pri);
    buf.rect(3, 3, 2, 4, 0xffffffff);
    buf.pset(6, 4, acc);
    buf.pset(6, 5, hi);
  } else if (loadout.accShape === "chip_orb") {
    buf.rect(2, 2, 7, 7, dark);
    buf.rect(3, 3, 5, 5, pri);
    buf.pset(5, 5, hi);
    buf.pset(4, 4, acc);
    buf.pset(6, 4, acc);
    buf.pset(4, 6, acc);
    buf.pset(6, 6, acc);
  } else if (loadout.accShape === "halo_orb") {
    buf.fillEllipse(cx, cy, 3.8, 3.8, pri);
    buf.clearPx(cx, cy);
    buf.clearPx(cx - 1, cy);
    buf.clearPx(cx + 1, cy);
    buf.clearPx(cx, cy - 1);
    buf.clearPx(cx, cy + 1);
    buf.pset(cx, cy, hi);
    buf.pset(cx, 1, hi);
    buf.pset(cx, 9, acc);
    buf.pset(1, cy, acc);
    buf.pset(9, cy, hi);
  } else if (loadout.accShape === "disc") {
    buf.fillEllipse(cx, cy, 4.0, 4.0, pri);
    buf.fillEllipse(cx, cy, 2.0, 2.0, dark);
    buf.pset(cx, cy, hi);
    buf.pset(cx - 2, cy - 2, acc);
    buf.pset(cx + 2, cy + 2, acc);
  } else {
    // ring_orb
    buf.fillEllipse(cx, cy, 3.6, 3.6, pri);
    buf.fillEllipse(cx, cy, 1.8, 1.8, 0);
    buf.pset(cx - 2, cy - 2, hi);
    buf.pset(cx, cy - 3, acc);
    buf.pset(cx, cy, loadout.accEnhance >= 5 ? hi : acc);
  }

  buf.applyRimLight(0xffffffff, 0.25, 0.2);
  buf.applySelout(hexToU32("#20243b"), INK_DEFAULT, 0.45);

  const frame: PixelfxFrame = createFrame(w, h, 0, 0);
  clearFrame(frame);
  frame.color.set(buf.px);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const dist = Math.hypot(px - cx, py - cy) / 5.5;
      if (dist <= 1) {
        const k = (1 - dist) * (1 - dist) * 0.72;
        const r = Math.min(255, Math.round((acc & 255) * k));
        const g = Math.min(255, Math.round(((acc >>> 8) & 255) * k));
        const b = Math.min(255, Math.round(((acc >>> 16) & 255) * k));
        frame.light[py * w + px] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
      }
    }
  }

  const baked = buildCanvasesFromArrays(w, h, 5, 5, frame.color, frame.light, false, false);
  const mini: BakedMiniSprite = {
    w,
    h,
    anchorX: 5,
    anchorY: 5,
    colorCanvas: baked.colorCanvas,
    lightCanvas: baked.lightCanvas,
    bleachedCanvas: baked.bleachedCanvas,
    whiteCanvas: baked.whiteCanvas,
  };
  ACCESSORY_CACHE.set(cacheKey, mini);
  return mini;
}

type SmearKind = "slash_1" | "slash_2" | "slash_heavy" | "charge_arc" | "skill_thrust" | "ult_ring";

function getOrBakeSmearSprite(
  kind: SmearKind,
  dir: HeroFacingDir,
  rimHex: string
): BakedMiniSprite {
  const key = `${kind}|${dir}|${rimHex}`;
  const existing = SMEAR_CACHE.get(key);
  if (existing) return existing;

  const w = 52;
  const h = 44;
  const cx = 26;
  const cy = 22;
  const buf = new PixelBuf(w, h);
  const light = new Uint32Array(w * h);

  const rimU = hexToU32(rimHex);
  const midU = mixU32(rimU, 0xffffffff, 0.45);
  const coreU = 0xffffffff;
  const tailU = mixU32(rimU, hexToU32("#101830"), 0.35);

  const dirAngle =
    dir === "right" ? 0 : dir === "down" ? Math.PI * 0.5 : dir === "left" ? Math.PI : -Math.PI * 0.5;

  const plotSmearPx = (px: number, py: number, col: number, glowK: number) => {
    const ix = Math.round(px);
    const iy = Math.round(py);
    if (ix < 0 || iy < 0 || ix >= w || iy >= h) return;
    buf.pset(ix, iy, col);
    if (glowK > 0) {
      const idx = iy * w + ix;
      const r = Math.min(255, Math.round((col & 255) * glowK));
      const g = Math.min(255, Math.round(((col >>> 8) & 255) * glowK));
      const b = Math.min(255, Math.round(((col >>> 16) & 255) * glowK));
      light[idx] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
    }
  };

  if (kind === "ult_ring") {
    // 360-degree dual isometric prism storm ring + 4 orbiting diamond blades
    for (let deg = 0; deg < 360; deg += 2) {
      const a = (deg * Math.PI) / 180;
      for (let rad = 16; rad <= 22; rad += 0.5) {
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad * 0.62;
        const col = rad >= 20.5 ? coreU : rad >= 18.2 ? midU : rimU;
        plotSmearPx(px, py, col, rad >= 19.5 ? 0.9 : 0.5);
      }
    }
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI * 0.5) + 0.35;
      const bx = cx + Math.cos(a) * 19;
      const by = cy + Math.sin(a) * 19 * 0.62;
      for (let d = -2; d <= 2; d++) {
        plotSmearPx(bx + Math.cos(a + 1.57) * d, by + Math.sin(a + 1.57) * d * 0.7, coreU, 0.95);
      }
    }
  } else if (kind === "skill_thrust") {
    // Directional spear/lance shock-cone ahead of hero
    const cosD = Math.cos(dirAngle);
    const sinD = Math.sin(dirAngle);
    const px = -sinD;
    const py = cosD;
    for (let l = 4; l <= 23; l += 0.5) {
      const spread = (1 - (l - 4) / 19) * 6.5 + 0.5;
      for (let t = -spread; t <= spread; t += 0.5) {
        if (Math.abs(t) < spread * 0.42 && l < 18) continue;
        const edge = Math.abs(t) >= spread - 1.2 || l >= 20;
        const col = l > 18 ? coreU : edge ? midU : rimU;
        plotSmearPx(cx + cosD * l + px * t, cy + sinD * l + py * t, col, l > 16 ? 0.85 : 0.55);
      }
    }
  } else {
    // Curved crescent smear (115-165 degrees)
    const span =
      kind === "charge_arc" ? 2.85 : kind === "slash_heavy" ? 2.65 : kind === "slash_2" ? 2.3 : 2.2;
    const radius = kind === "slash_heavy" || kind === "charge_arc" ? 19 : 16;
    const maxThick = kind === "slash_heavy" || kind === "charge_arc" ? 5.2 : 3.8;
    const reverse = kind === "slash_2";

    const steps = 84;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps; // 0 = tail, 1 = leading blade tip
      const localA = (u - 0.5) * span * (reverse ? -1 : 1);
      const a = dirAngle + localA;
      const thick = Math.sin(u * Math.PI * 0.88) * maxThick + (u > 0.7 ? 0.9 : 0);
      for (let rOff = -thick; rOff <= thick * 0.35; rOff += 0.5) {
        const rr = radius + rOff;
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr * 0.82;
        const col =
          u > 0.72 && rOff > -1.3
            ? coreU
            : u > 0.45
              ? midU
              : u > 0.2
                ? rimU
                : tailU;
        plotSmearPx(px, py, col, u > 0.65 ? 0.85 : 0.45);
      }
    }
  }

  const baked = buildCanvasesFromArrays(w, h, cx, cy, buf.px, light, false, false);
  const smear: BakedMiniSprite = {
    w,
    h,
    anchorX: cx,
    anchorY: cy,
    colorCanvas: baked.colorCanvas,
    lightCanvas: baked.lightCanvas,
    bleachedCanvas: baked.bleachedCanvas,
    whiteCanvas: baked.whiteCanvas,
  };
  SMEAR_CACHE.set(key, smear);
  return smear;
}

// =========================================================================
// MAIN HERO FRAME CACHE (INCLUDES ALL 5 SLOTS + 4 DIRECTIONS + 12 STATES)
// =========================================================================

const SLICE_FRAME_CACHE = new Map<string, FrameBakeResult>();
const MAX_SLICE_CACHE = 800;

function bakeSingleHeroFrame(
  loadout: ResolvedPrismLoadout,
  clipId: HeroAnimClipId,
  frameIdx: number,
  facingDir: HeroFacingDir
): FrameBakeResult {
  const needHurtTint = clipId === "hurt";
  const needCyanGhost = clipId === "dash" || clipId === "charge" || clipId === "ult_q";

  if (clipId === "downed") {
    return bakeDownedPixelFrame(frameIdx, facingDir, loadout);
  }
  if (clipId === "sit_rest") {
    return bakeSitRestPixelFrame(frameIdx, facingDir, loadout);
  }

  const pose = buildClipPose(clipId, frameIdx, facingDir, loadout);
  const out = posedFn(pose, loadout.theme, RIG_SCALE);

  const frame: PixelfxFrame = createFrame(FRAME_W, FRAME_H, 0, 0);
  clearFrame(frame);

  for (let i = 0; i < out.n; i++) {
    const px = ANCHOR_X + out.xs[i];
    const py = ANCHOR_Y + out.ys[i];
    if (px < 0 || py < 0 || px >= FRAME_W || py >= FRAME_H) continue;
    frame.color[py * FRAME_W + px] = out.color[i];
  }

  const glows = out.glows ?? [];
  for (const g of glows) {
    const gx = ANCHOR_X + g.x;
    const gy = ANCHOR_Y + g.y;
    const rad = Math.max(2, Math.ceil(g.radius * (loadout.hasGlowBoost ? 1.35 : 1)));
    const cr = g.color & 0xff;
    const cg = (g.color >>> 8) & 0xff;
    const cb = (g.color >>> 16) & 0xff;
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const px = Math.round(gx + dx);
        const py = Math.round(gy + dy);
        if (px < 0 || py < 0 || px >= FRAME_W || py >= FRAME_H) continue;
        const dist = Math.hypot(dx, dy) / rad;
        if (dist > 1) continue;
        const k = (1 - dist) * (1 - dist) * (loadout.hasGlowBoost ? 0.85 : 0.56);
        const idx = py * FRAME_W + px;
        const cur = frame.light[idx];
        const nr = Math.min(255, (cur & 255) + Math.round(cr * k));
        const ng = Math.min(255, ((cur >>> 8) & 255) + Math.round(cg * k));
        const nb = Math.min(255, ((cur >>> 16) & 255) + Math.round(cb * k));
        frame.light[idx] = ((255 << 24) | (nb << 16) | (ng << 8) | nr) >>> 0;
      }
    }
  }

  if (loadout.hasGlowBoost && glows.length === 0) {
    const cr = loadout.wGlow & 0xff;
    const cg = (loadout.wGlow >>> 8) & 0xff;
    const cb = (loadout.wGlow >>> 16) & 0xff;
    const cy = Math.round(ANCHOR_Y - 9);
    const rad = 7;
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const px = ANCHOR_X + dx;
        const py = cy + dy;
        if (px < 0 || py < 0 || px >= FRAME_W || py >= FRAME_H) continue;
        const dist = Math.hypot(dx, dy) / rad;
        if (dist > 1) continue;
        const k = (1 - dist) * 0.28;
        const idx = py * FRAME_W + px;
        frame.light[idx] =
          ((255 << 24) |
            (Math.round(cb * k) << 16) |
            (Math.round(cg * k) << 8) |
            Math.round(cr * k)) >>>
          0;
      }
    }
  }

  return buildCanvasesFromArrays(
    FRAME_W,
    FRAME_H,
    ANCHOR_X,
    ANCHOR_Y,
    frame.color,
    frame.light,
    needHurtTint,
    needCyanGhost
  );
}

export function getOrBakePrismKnightFrameWithLoadout(
  loadout: ResolvedPrismLoadout,
  clipId: HeroAnimClipId,
  frameIdx: number,
  facingDir: HeroFacingDir
): FrameBakeResult {
  const spec = HERO_ANIM_CLIPS[clipId];
  const clampedIdx = ((Math.floor(frameIdx) % spec.frames) + spec.frames) % spec.frames;
  const fullKey = `${loadout.key}|${clipId}|${clampedIdx}|${facingDir}`;
  let frame = SLICE_FRAME_CACHE.get(fullKey);
  if (!frame) {
    if (SLICE_FRAME_CACHE.size >= MAX_SLICE_CACHE) {
      SLICE_FRAME_CACHE.clear();
    }
    frame = bakeSingleHeroFrame(loadout, clipId, clampedIdx, facingDir);
    SLICE_FRAME_CACHE.set(fullKey, frame);
  }
  return frame;
}

export function getOrBakePrismKnightFrame(
  equipment: Partial<Record<EquipSlot, ItemInstance>>,
  clipId: HeroAnimClipId,
  frameIdx: number,
  facingDir: HeroFacingDir
): { frame: FrameBakeResult; loadout: ResolvedPrismLoadout } {
  const loadout = resolvePrismLoadout(equipment);
  return {
    frame: getOrBakePrismKnightFrameWithLoadout(loadout, clipId, frameIdx, facingDir),
    loadout,
  };
}

export function getPrismKnightCacheSize(): number {
  return SLICE_FRAME_CACHE.size;
}

// =========================================================================
// STATELESS SNAPSHOT RENDERER & 0-GC STATEFUL CONTROLLER
// =========================================================================

export interface PrismKnightRenderOptions {
  x: number;
  y: number;
  drawScale?: number;
  facingDir?: HeroFacingDir;
  clipId: HeroAnimClipId;
  frameIdx: number;
  squashX?: number;
  squashY?: number;
  equipment: Partial<Record<EquipSlot, ItemInstance>>;
  enhanceTier?: PrismKnightEnhanceTier;
  qualityTier?: QualityTier;
  bleached?: boolean;
  reducedMotion?: boolean;
  reducedFlash?: boolean;
  showHitbox?: boolean;
  showDownedText?: boolean;
  elapsed?: number;
  frozen?: boolean;
}

function allowLighter(quality: QualityTier, reducedFlash: boolean, bleached: boolean): boolean {
  if (bleached || reducedFlash || quality === "off" || quality === "low") return false;
  return true;
}

function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  drawScale: number,
  clipId: HeroAnimClipId,
  frameIdx: number
) {
  const wide = clipId === "downed" && frameIdx >= 2;
  const rx = Math.round((wide ? 9 : 6) * drawScale);
  const ry = Math.round((wide ? 2.5 : 1.8) * drawScale);
  ctx.fillStyle = "rgba(8, 10, 20, 0.38)";
  ctx.fillRect(Math.round(x - rx), Math.round(y - ry * 0.5), rx * 2, Math.max(1, ry * 2));
  ctx.fillRect(
    Math.round(x - rx + drawScale),
    Math.round(y - ry * 0.8),
    Math.max(2, (rx - drawScale) * 2),
    Math.max(1, ry * 2.4)
  );
}

function drawEnhanceGroundAura(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  drawScale: number,
  enhanceTier: number,
  elementHex: string,
  elapsed: number,
  quality: QualityTier,
  bleached: boolean,
  reducedMotion: boolean
) {
  if (bleached || enhanceTier < 5 || quality === "off") return;

  const isMax = enhanceTier >= 10;
  const primary = isMax ? "#ffe066" : elementHex;
  const secondary = isMax ? "#4be8ff" : "#ffe066";
  const pulse = reducedMotion ? 1 : 0.72 + Math.sin(elapsed * (isMax ? 6 : 4)) * 0.25;
  const wOuter = Math.round((isMax ? 10 : 7) * drawScale);
  const prevAlpha = ctx.globalAlpha;

  ctx.globalAlpha = prevAlpha * (isMax ? 0.55 : 0.38) * pulse;
  ctx.fillStyle = primary;
  ctx.fillRect(
    Math.round(x - wOuter),
    Math.round(y - drawScale),
    wOuter * 2,
    Math.max(1, Math.round(drawScale * 2))
  );

  if (isMax && quality !== "low") {
    const wInner = Math.round(7 * drawScale);
    ctx.globalAlpha = prevAlpha * 0.75 * pulse;
    ctx.fillStyle = secondary;
    ctx.fillRect(
      Math.round(x - wInner),
      Math.round(y - drawScale * 0.5),
      wInner * 2,
      Math.max(1, Math.round(drawScale))
    );

    // 4-point orbiting star glints (+10 MU-style relic glints)
    const count = quality === "high" ? 4 : 2;
    const speed = reducedMotion ? 0 : 2.6;
    for (let i = 0; i < count; i++) {
      const a = elapsed * speed + (i * Math.PI * 2) / count;
      const gx = Math.round(x + Math.cos(a) * 10 * drawScale);
      const gy = Math.round(y - 12 * drawScale + Math.sin(a * 1.4) * 5 * drawScale);
      const u = Math.max(1, Math.round(drawScale));
      ctx.globalAlpha = prevAlpha * 0.9;
      ctx.fillStyle = i % 2 === 0 ? "#ffffff" : "#ff88f2";
      ctx.fillRect(gx - u, gy, u * 3, u);
      ctx.fillRect(gx, gy - u, u, u * 3);
    }
  } else if (enhanceTier >= 5 && quality !== "low") {
    // +5 subtle golden rising mote pair
    const u = Math.max(1, Math.round(drawScale));
    const lift = reducedMotion ? 0 : (elapsed * 14) % 14;
    ctx.globalAlpha = prevAlpha * 0.75;
    ctx.fillStyle = primary;
    ctx.fillRect(Math.round(x - 5 * drawScale), Math.round(y - (4 + lift) * drawScale), u, u);
    ctx.fillRect(Math.round(x + 5 * drawScale), Math.round(y - (2 + ((lift + 7) % 14)) * drawScale), u, u);
  }

  ctx.globalAlpha = prevAlpha;
}

function drawReviveLightPillar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  drawScale: number,
  frameIdx: number,
  elapsed: number,
  quality: QualityTier,
  bleached: boolean,
  reducedFlash: boolean,
  layer: "back" | "front"
) {
  if (quality === "off") return;
  const intensity = frameIdx === 0 ? 0.45 : frameIdx <= 2 ? 0.9 : frameIdx === 3 ? 1.0 : 0.45;
  const colOuter = bleached ? "#b8c0d0" : "#4be8ff";
  const colInner = bleached ? "#e4e9f2" : "#ffffff";
  const colGold = bleached ? "#d0d7e3" : "#ffe066";
  const prevAlpha = ctx.globalAlpha;
  const prevComp = ctx.globalCompositeOperation;
  const canLighter = allowLighter(quality, reducedFlash, bleached);

  if (layer === "back") {
    const beamW = Math.round((frameIdx <= 3 ? 8 : 5) * drawScale);
    const beamH = Math.round(38 * drawScale);
    ctx.globalAlpha = prevAlpha * (reducedFlash ? 0.25 : 0.36) * intensity;
    ctx.fillStyle = colOuter;
    ctx.fillRect(Math.round(x - beamW), Math.round(y - beamH), beamW * 2, beamH);
    ctx.fillStyle = colInner;
    const coreW = Math.max(1, Math.round(beamW * 0.45));
    ctx.fillRect(Math.round(x - coreW), Math.round(y - beamH), coreW * 2, beamH);
    // Floor prism seal
    const ringW = Math.round(10 * drawScale);
    ctx.globalAlpha = prevAlpha * 0.7 * intensity;
    ctx.fillStyle = colGold;
    ctx.fillRect(Math.round(x - ringW), Math.round(y - drawScale), ringW * 2, Math.max(1, Math.round(drawScale * 2)));
  } else {
    if (canLighter) ctx.globalCompositeOperation = "lighter";
    const u = Math.max(1, Math.round(drawScale));
    for (let i = 0; i < 4; i++) {
      const lift = ((elapsed * 28 + i * 7) % 28) * drawScale;
      const sx = Math.round(x + (i % 2 === 0 ? -1 : 1) * (3 + i * 1.4) * drawScale);
      const sy = Math.round(y - 3 * drawScale - lift);
      ctx.globalAlpha = prevAlpha * 0.85 * intensity;
      ctx.fillStyle = i % 2 === 0 ? colGold : colOuter;
      ctx.fillRect(sx, sy, u * 2, u * 2);
    }
    ctx.globalCompositeOperation = prevComp;
  }
  ctx.globalAlpha = prevAlpha;
}

const GUC_TEXT_STYLE_1X = {
  font: "big" as const,
  color: "#ff5268",
  outline: "#100c18",
  scale: 1,
  align: "center" as const,
};
const GUC_TEXT_STYLE_2X = {
  font: "big" as const,
  color: "#ff5268",
  outline: "#100c18",
  scale: 2,
  align: "center" as const,
};

function drawDownedRingAndLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  drawScale: number,
  frameIdx: number,
  elapsed: number,
  showDownedText: boolean,
  reducedFlash: boolean
) {
  if (frameIdx < 2) return;
  const prevAlpha = ctx.globalAlpha;
  const pulse = reducedFlash ? 0.7 : 0.55 + Math.sin(elapsed * 6) * 0.25;
  const rx = Math.round(10 * drawScale);
  const ry = Math.round(4 * drawScale);
  const u = Math.max(1, Math.round(drawScale));

  ctx.globalAlpha = prevAlpha * pulse;
  ctx.fillStyle = "#ff5268";
  // Pixelated dashed rescue ring around fallen knight
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + elapsed * 1.1;
    const px = Math.round(x + Math.cos(a) * rx);
    const py = Math.round(y + Math.sin(a) * ry);
    ctx.fillRect(px, py, u * 2, u);
  }
  ctx.globalAlpha = prevAlpha;

  if (showDownedText) {
    const textY = Math.round(y - (17 + (reducedFlash ? 0 : Math.sin(elapsed * 5) * 1)) * drawScale);
    vnCanvasFont.draw(
      ctx,
      "GỤC!",
      Math.round(x),
      textY,
      drawScale >= 2 ? GUC_TEXT_STYLE_2X : GUC_TEXT_STYLE_1X
    );
  }
}

function drawChargeGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  drawScale: number,
  frameIdx: number,
  elapsed: number,
  quality: QualityTier,
  bleached: boolean,
  reducedFlash: boolean
) {
  if (bleached || quality === "off" || frameIdx > 2) return;
  const prevAlpha = ctx.globalAlpha;
  const prevComp = ctx.globalCompositeOperation;
  const u = Math.max(1, Math.round(drawScale));
  const flicker = reducedFlash ? 0.55 : 0.65 + (Math.floor(elapsed * 16) & 1) * 0.25;
  if (allowLighter(quality, reducedFlash, bleached)) {
    ctx.globalCompositeOperation = "lighter";
  }
  ctx.globalAlpha = prevAlpha * flicker;
  ctx.fillStyle = frameIdx === 1 ? "#fff6b3" : "#ffe066";
  // Golden sword-and-shield charge corona above head/blade
  const gy = Math.round(y - 26 * drawScale);
  ctx.fillRect(Math.round(x - 3 * drawScale), gy, u * 6, u * 2);
  ctx.fillRect(Math.round(x - u), Math.round(gy - 3 * drawScale), u * 2, u * 8);
  ctx.globalCompositeOperation = prevComp;
  ctx.globalAlpha = prevAlpha;
}

function drawSmearForClip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  drawScale: number,
  facingDir: HeroFacingDir,
  clipId: HeroAnimClipId,
  frameIdx: number,
  loadout: ResolvedPrismLoadout,
  quality: QualityTier,
  bleached: boolean,
  reducedFlash: boolean
) {
  let smearKind: SmearKind | null = null;
  let fade = 1;
  let offsetY = -12;
  let rimHex = loadout.enhanceLevel >= 5 ? loadout.elementHex : "#4be8ff";

  if (clipId === "attack_1" && (frameIdx === 1 || frameIdx === 2)) {
    smearKind = "slash_1";
    fade = frameIdx === 1 ? 1 : 0.45;
  } else if (clipId === "attack_2" && (frameIdx === 1 || frameIdx === 2)) {
    smearKind = "slash_2";
    fade = frameIdx === 1 ? 1 : 0.45;
    offsetY = -15;
  } else if (clipId === "attack_3" && (frameIdx === 2 || frameIdx === 3)) {
    smearKind = "slash_heavy";
    fade = frameIdx === 2 ? 1 : 0.5;
    rimHex = loadout.enhanceLevel >= 5 ? loadout.elementHex : "#ff88f2";
  } else if (clipId === "charge" && (frameIdx === 2 || frameIdx === 3)) {
    smearKind = "charge_arc";
    fade = frameIdx === 2 ? 1 : 0.45;
    rimHex = "#ffe066";
  } else if (clipId === "skill_e" && (frameIdx === 2 || frameIdx === 3)) {
    smearKind = "skill_thrust";
    fade = frameIdx === 2 ? 1 : 0.5;
  } else if (clipId === "ult_q" && frameIdx >= 2 && frameIdx <= 5) {
    smearKind = "ult_ring";
    fade = frameIdx === 5 ? 0.6 : 0.95;
    offsetY = -10;
    rimHex = frameIdx % 2 === 0 ? "#4be8ff" : "#ff88f2";
  }

  if (!smearKind) return;
  const smear = getOrBakeSmearSprite(smearKind, facingDir, rimHex);
  const img = bleached ? smear.bleachedCanvas : smear.colorCanvas;
  const dx = Math.round(x - smear.anchorX * drawScale);
  const dy = Math.round(y + offsetY * drawScale - smear.anchorY * drawScale);
  const dw = Math.round(smear.w * drawScale);
  const dh = Math.round(smear.h * drawScale);

  const prevAlpha = ctx.globalAlpha;
  const prevComp = ctx.globalCompositeOperation;
  ctx.globalAlpha = prevAlpha * fade;
  ctx.drawImage(img, 0, 0, smear.w, smear.h, dx, dy, dw, dh);
  if (allowLighter(quality, reducedFlash, bleached)) {
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(smear.lightCanvas, 0, 0, smear.w, smear.h, dx, dy, dw, dh);
    ctx.globalCompositeOperation = prevComp;
  }
  ctx.globalAlpha = prevAlpha;
}

function drawAccessoryOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  drawScale: number,
  loadout: ResolvedPrismLoadout,
  clipId: HeroAnimClipId,
  elapsed: number,
  quality: QualityTier,
  bleached: boolean,
  reducedMotion: boolean,
  reducedFlash: boolean,
  hitWhite: boolean
) {
  const mini = getOrBakeAccessorySprite(loadout);
  if (!mini) return;

  const baseLift = clipId === "downed" ? 10 : clipId === "sit_rest" ? 14 : 19;
  const speed = reducedMotion ? 0 : 3.2;
  const orbitR = (clipId === "sit_rest" ? 9 : 10) * drawScale;
  const ox = Math.round(x + Math.cos(elapsed * speed + 0.6) * orbitR);
  const oy = Math.round(
    y - baseLift * drawScale + (reducedMotion ? 0 : Math.sin(elapsed * 4.8) * 1.8 * drawScale)
  );
  const dx = Math.round(ox - mini.anchorX * drawScale);
  const dy = Math.round(oy - mini.anchorY * drawScale);
  const dw = Math.round(mini.w * drawScale);
  const dh = Math.round(mini.h * drawScale);

  const img = hitWhite ? mini.whiteCanvas : bleached ? mini.bleachedCanvas : mini.colorCanvas;
  ctx.drawImage(img, 0, 0, mini.w, mini.h, dx, dy, dw, dh);
  if (!hitWhite && allowLighter(quality, reducedFlash, bleached)) {
    const prevComp = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(mini.lightCanvas, 0, 0, mini.w, mini.h, dx, dy, dw, dh);
    ctx.globalCompositeOperation = prevComp;
  }
}

export function drawPrismKnightHitbox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  drawScale = 1
): void {
  const cx = Math.round(x);
  const cy = Math.round(y);
  const r = Math.max(3, Math.round(PRISM_KNIGHT_HITBOX_RADIUS * drawScale));
  ctx.save();
  ctx.strokeStyle = "#4be8ff";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffe066";
  ctx.fillRect(cx - 2, cy, 5, 1);
  ctx.fillRect(cx, cy - 2, 1, 5);
  ctx.restore();
}

/**
 * Renders any single frame of Prism Knight (12 states x 4 directions x 5 Paper-Doll slots).
 * 0 GC once baked into SLICE_FRAME_CACHE.
 */
export function renderPrismKnightFrame(
  ctx: CanvasRenderingContext2D,
  opts: PrismKnightRenderOptions,
  preResolvedLoadout?: ResolvedPrismLoadout
): void {
  const drawScale = opts.drawScale ?? 1;
  const dir = opts.facingDir ?? "down";
  const quality = opts.qualityTier ?? "high";
  const bleached = Boolean(opts.bleached);
  const reducedMotion = Boolean(opts.reducedMotion);
  const reducedFlash = Boolean(opts.reducedFlash);
  const elapsed = opts.elapsed ?? 0;
  const sX = opts.squashX ?? 1;
  const sY = opts.squashY ?? 1;

  const loadout = preResolvedLoadout ?? resolvePrismLoadout(opts.equipment);
  const frame = getOrBakePrismKnightFrameWithLoadout(
    loadout,
    opts.clipId,
    opts.frameIdx,
    dir
  );

  ctx.imageSmoothingEnabled = false;
  const enhanceTier = opts.enhanceTier ?? loadout.enhanceLevel;
  const jitterX = opts.frozen && !reducedMotion ? ((Math.floor(elapsed * 45) & 1) === 0 ? -1 : 1) : 0;
  const px = Math.round(opts.x + jitterX);
  const py = Math.round(opts.y);

  // 1. Grounded contact shadow & PA-C +5/+10 ground aura (locked to footX, footY)
  drawGroundShadow(ctx, px, py, drawScale, opts.clipId, opts.frameIdx);
  drawEnhanceGroundAura(
    ctx,
    px,
    py,
    drawScale,
    enhanceTier,
    loadout.elementHex,
    elapsed,
    quality,
    bleached,
    reducedMotion
  );

  // 2. Back layer of Revive Prism Light Pillar & Downed rescue ring
  if (opts.clipId === "revive") {
    drawReviveLightPillar(
      ctx,
      px,
      py,
      drawScale,
      opts.frameIdx,
      elapsed,
      quality,
      bleached,
      reducedFlash,
      "back"
    );
  }
  if (opts.clipId === "downed") {
    drawDownedRingAndLabel(
      ctx,
      px,
      py,
      drawScale,
      opts.frameIdx,
      elapsed,
      opts.showDownedText !== false,
      reducedFlash
    );
  }

  // 3. 5th-slot Accessory depth-sorted BEHIND when orbiting behind (except facing 'up'!)
  const orbitBehind = dir !== "up" && Math.sin(elapsed * (reducedMotion ? 0 : 3.2) + 0.6) < 0;
  const isHurtPhase1 = opts.clipId === "hurt" && opts.frameIdx === 0;
  const isHurtPhase2 = opts.clipId === "hurt" && opts.frameIdx === 1;
  const hurtWhiteActive = isHurtPhase1 && !reducedFlash;

  if (orbitBehind) {
    drawAccessoryOrb(
      ctx,
      px,
      py,
      drawScale,
      loadout,
      opts.clipId,
      elapsed,
      quality,
      bleached,
      reducedMotion,
      reducedFlash,
      hurtWhiteActive
    );
  }

  // 4. Main hero body sprite with Squash & Stretch anchored at (footX, footY)
  const useTransform = Math.abs(sX - 1) > 0.005 || Math.abs(sY - 1) > 0.005;
  const dw = Math.round(frame.w * drawScale);
  const dh = Math.round(frame.h * drawScale);
  const localDx = Math.round(-frame.anchorX * drawScale);
  const localDy = Math.round(-frame.anchorY * drawScale);

  const img = hurtWhiteActive
    ? frame.whiteCanvas
    : isHurtPhase2 && frame.hurtTintCanvas
      ? frame.hurtTintCanvas
      : bleached
        ? frame.bleachedCanvas
        : frame.colorCanvas;

  if (useTransform) {
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(sX, sY);
    ctx.drawImage(img, 0, 0, frame.w, frame.h, localDx, localDy, dw, dh);
    if (!hurtWhiteActive && allowLighter(quality, reducedFlash, bleached)) {
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(frame.lightCanvas, 0, 0, frame.w, frame.h, localDx, localDy, dw, dh);
    }
    ctx.restore();
  } else {
    const dx = px + localDx;
    const dy = py + localDy;
    ctx.drawImage(img, 0, 0, frame.w, frame.h, dx, dy, dw, dh);
    if (!hurtWhiteActive && allowLighter(quality, reducedFlash, bleached)) {
      const prevComp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(frame.lightCanvas, 0, 0, frame.w, frame.h, dx, dy, dw, dh);
      ctx.globalCompositeOperation = prevComp;
    }
  }

  // 5. Front VFX overlays: Charge golden corona, Directional Smears, Revive sparkles
  if (opts.clipId === "charge") {
    drawChargeGlow(ctx, px, py, drawScale, opts.frameIdx, elapsed, quality, bleached, reducedFlash);
  }
  drawSmearForClip(
    ctx,
    px,
    py,
    drawScale,
    dir,
    opts.clipId,
    opts.frameIdx,
    loadout,
    quality,
    bleached,
    reducedFlash
  );
  if (opts.clipId === "revive") {
    drawReviveLightPillar(
      ctx,
      px,
      py,
      drawScale,
      opts.frameIdx,
      elapsed,
      quality,
      bleached,
      reducedFlash,
      "front"
    );
  }

  // 6. 5th-slot Accessory depth-sorted IN FRONT (always in front when facing 'up'!)
  if (!orbitBehind) {
    drawAccessoryOrb(
      ctx,
      px,
      py,
      drawScale,
      loadout,
      opts.clipId,
      elapsed,
      quality,
      bleached,
      reducedMotion,
      reducedFlash,
      hurtWhiteActive
    );
  }

  // 7. Optional Hitbox Ring (5.5 px invariant check)
  if (opts.showHitbox) {
    drawPrismKnightHitbox(ctx, px, py, drawScale);
  }
}

// =========================================================================
// 0-GC STATEFUL CONTROLLER (ANIMSTATEMACHINE + PA-B AFTERIMAGES + MOTES)
// =========================================================================

interface AfterimageSlot {
  active: boolean;
  x: number;
  y: number;
  clipId: HeroAnimClipId;
  frameIdx: number;
  facingDir: HeroFacingDir;
  age: number;
  maxAge: number;
  squashX: number;
  squashY: number;
}

interface PrismMoteSlot {
  active: boolean;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  color: string;
  size: number;
}

export interface PrismKnightLastEvent {
  kind: AnimEventKind;
  tag: string;
  clipId: HeroAnimClipId;
  frame: number;
  seq: number;
}

const AFTERIMAGE_CAPACITY = 10;
const MOTE_CAPACITY = 24;

export class PrismKnightSliceController {
  readonly fsm: AnimStateMachine<HeroAnimClipId>;
  stateId: PrismKnightStateId = "idle";
  facingDir: HeroFacingDir = "down";
  equipment: Partial<Record<EquipSlot, ItemInstance>>;
  enhanceTier: PrismKnightEnhanceTier;
  loopPreview = true;

  private readonly _afterimages: AfterimageSlot[];
  private _afterimageCursor = 0;
  private readonly _motes: PrismMoteSlot[];
  private _moteCursor = 0;
  private _moteSeed = 17;

  private _comboBeat: 1 | 2 | 3 = 1;
  private _replayPauseSec = 0;
  private _elapsedSec = 0;
  private _hitFramePulseSec = 0;
  private _eventSeq = 0;
  private _lastWorldX = 0;
  private _lastWorldY = 0;
  private _vfxRef: VfxManager | null = null;
  private _qualityRef: QualityTier = "high";
  private _reducedMotionRef = false;
  private _bleachedRef = false;
  private _resolvedLoadout: ResolvedPrismLoadout;
  private readonly _renderOpts: PrismKnightRenderOptions;

  readonly lastEvent: PrismKnightLastEvent = {
    kind: "onFootstep",
    tag: "init",
    clipId: "idle",
    frame: 0,
    seq: 0,
  };

  private readonly _boundOnEvent: (
    ev: AnimFrameEvent,
    clipId: HeroAnimClipId,
    snap: Readonly<AnimSnapshot<HeroAnimClipId>>
  ) => void;

  constructor(
    presetId: PrismKnightEquipPresetId = "quartz_t3",
    enhanceTier: PrismKnightEnhanceTier = 5
  ) {
    this.enhanceTier = enhanceTier;
    this.equipment = buildPrismKnightEquipment(presetId, enhanceTier);
    this._resolvedLoadout = resolvePrismLoadout(this.equipment);
    this._renderOpts = {
      x: 0,
      y: 0,
      drawScale: 1,
      facingDir: "down",
      clipId: "idle",
      frameIdx: 0,
      squashX: 1,
      squashY: 1,
      equipment: this.equipment,
      enhanceTier,
      qualityTier: "high",
      bleached: false,
      reducedMotion: false,
      reducedFlash: false,
      showHitbox: false,
      showDownedText: true,
      elapsed: 0,
      frozen: false,
    };
    this.fsm = new AnimStateMachine(HERO_ANIM_CLIPS, "idle");

    this._afterimages = new Array<AfterimageSlot>(AFTERIMAGE_CAPACITY);
    for (let i = 0; i < AFTERIMAGE_CAPACITY; i++) {
      this._afterimages[i] = {
        active: false,
        x: 0,
        y: 0,
        clipId: "dash",
        frameIdx: 0,
        facingDir: "down",
        age: 0,
        maxAge: 0.25,
        squashX: 1,
        squashY: 1,
      };
    }

    this._motes = new Array<PrismMoteSlot>(MOTE_CAPACITY);
    for (let i = 0; i < MOTE_CAPACITY; i++) {
      this._motes[i] = {
        active: false,
        ox: 0,
        oy: 0,
        vx: 0,
        vy: 0,
        age: 0,
        maxAge: 0.4,
        color: "#ffffff",
        size: 1,
      };
    }

    this._boundOnEvent = (ev, clipId, snap) => {
      this._handleFrameEvent(ev, clipId, snap);
    };
  }

  get hitFramePulseActive(): boolean {
    return this._hitFramePulseSec > 0;
  }

  get afterimageActiveCount(): number {
    let n = 0;
    for (let i = 0; i < AFTERIMAGE_CAPACITY; i++) {
      if (this._afterimages[i].active) n++;
    }
    return n;
  }

  setDirection(dir: HeroFacingDir): void {
    this.facingDir = dir;
  }

  setEquipment(
    equip: Partial<Record<EquipSlot, ItemInstance>>,
    enhanceTier?: PrismKnightEnhanceTier
  ): void {
    this.equipment = equip;
    if (enhanceTier !== undefined) this.enhanceTier = enhanceTier;
    this._resolvedLoadout = resolvePrismLoadout(this.equipment);
  }

  setPreset(presetId: PrismKnightEquipPresetId, enhanceTier: PrismKnightEnhanceTier): void {
    this.enhanceTier = enhanceTier;
    this.equipment = buildPrismKnightEquipment(presetId, enhanceTier);
    this._resolvedLoadout = resolvePrismLoadout(this.equipment);
  }

  setState(stateId: PrismKnightStateId, force = true): void {
    this.stateId = stateId;
    this._replayPauseSec = 0;
    this.clearTransients();
    if (stateId === "attack") {
      this._comboBeat = 1;
      this.fsm.request("attack_1", { force, restart: true });
    } else {
      const clipId = PRISM_KNIGHT_STATE_META[stateId].clipId;
      this.fsm.request(clipId, { force, restart: true });
    }
  }

  applyTargetMicroFreeze(durationMs: number): void {
    this.fsm.applyTargetMicroFreeze(durationMs);
  }

  clearTransients(): void {
    for (let i = 0; i < AFTERIMAGE_CAPACITY; i++) this._afterimages[i].active = false;
    for (let i = 0; i < MOTE_CAPACITY; i++) this._motes[i].active = false;
  }

  /** Pre-warms all 12 states for the specified directions so runtime loop runs at 0 GC. */
  warmup(dirs: readonly HeroFacingDir[] = HERO_4_DIRECTIONS): number {
    const allClips: readonly HeroAnimClipId[] = [
      "idle",
      "walk",
      "sprint",
      "attack_1",
      "attack_2",
      "attack_3",
      "charge",
      "skill_e",
      "ult_q",
      "dash",
      "hurt",
      "downed",
      "revive",
      "sit_rest",
    ];
    let count = 0;
    for (const dir of dirs) {
      for (const clipId of allClips) {
        const frames = HERO_ANIM_CLIPS[clipId].frames;
        for (let f = 0; f < frames; f++) {
          getOrBakePrismKnightFrame(this.equipment, clipId, f, dir);
          count++;
        }
      }
    }
    const loadout = resolvePrismLoadout(this.equipment);
    getOrBakeAccessorySprite(loadout);
    for (const dir of dirs) {
      for (const kind of [
        "slash_1",
        "slash_2",
        "slash_heavy",
        "charge_arc",
        "skill_thrust",
        "ult_ring",
      ] as const) {
        getOrBakeSmearSprite(kind, dir, loadout.enhanceLevel >= 5 ? loadout.elementHex : "#4be8ff");
      }
    }
    return count;
  }

  private _nextRand(): number {
    this._moteSeed = (Math.imul(this._moteSeed, 1664525) + 1013904223) >>> 0;
    return this._moteSeed / 4294967296;
  }

  private _spawnMote(
    ox: number,
    oy: number,
    vx: number,
    vy: number,
    maxAge: number,
    color: string,
    size = 1
  ): void {
    if (this._qualityRef === "off") return;
    const slot = this._motes[this._moteCursor];
    this._moteCursor = (this._moteCursor + 1) % MOTE_CAPACITY;
    slot.active = true;
    slot.ox = ox;
    slot.oy = oy;
    slot.vx = vx;
    slot.vy = vy;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.color = color;
    slot.size = size;
  }

  private _pushAfterimage(clipId: HeroAnimClipId, snap: Readonly<AnimSnapshot<HeroAnimClipId>>): void {
    if (this._qualityRef === "off") return;
    const slot = this._afterimages[this._afterimageCursor];
    this._afterimageCursor = (this._afterimageCursor + 1) % AFTERIMAGE_CAPACITY;
    slot.active = true;
    const dirX = this.facingDir === "left" ? -1 : this.facingDir === "right" ? 1 : 0;
    const dirY = this.facingDir === "up" ? -1 : this.facingDir === "down" ? 1 : 0;
    const dist = 5 + this.afterimageActiveCount * 3.5;
    slot.x = -dirX * dist;
    slot.y = -dirY * dist * 0.65;
    slot.clipId = clipId;
    slot.frameIdx = snap.frameIndex;
    slot.facingDir = this.facingDir;
    slot.age = 0;
    slot.maxAge = 0.24;
    slot.squashX = snap.squashX;
    slot.squashY = snap.squashY;
  }

  private _handleFrameEvent(
    ev: AnimFrameEvent,
    clipId: HeroAnimClipId,
    snap: Readonly<AnimSnapshot<HeroAnimClipId>>
  ): void {
    this._eventSeq++;
    this.lastEvent.kind = ev.kind;
    this.lastEvent.tag = ev.tag ?? ev.kind;
    this.lastEvent.clipId = clipId;
    this.lastEvent.frame = snap.frameIndex;
    this.lastEvent.seq = this._eventSeq;

    if (ev.kind === "onHitFrame") {
      this._hitFramePulseSec = 0.28;
      if (this._vfxRef && this._lastWorldX > 0) {
        const dx = this.facingDir === "left" ? -14 : this.facingDir === "right" ? 14 : 0;
        const dy = this.facingDir === "up" ? -12 : this.facingDir === "down" ? 10 : -4;
        this._vfxRef.spawnPooled(clipId === "ult_q" ? "crit-gold" : "hit-cyan", {
          x: this._lastWorldX + dx,
          y: this._lastWorldY + dy,
        });
      }
      for (let i = 0; i < 4; i++) {
        this._spawnMote(
          (this._nextRand() - 0.5) * 8,
          -10 + (this._nextRand() - 0.5) * 6,
          (this._nextRand() - 0.5) * 32,
          -18 - this._nextRand() * 20,
          0.32,
          clipId === "charge" ? "#ffe066" : "#5ef2ff",
          i === 0 ? 2 : 1
        );
      }
    } else if (ev.kind === "onAfterimage") {
      this._pushAfterimage(clipId, snap);
    } else if (ev.kind === "onFootstep") {
      const isSprint = clipId === "sprint";
      const count = isSprint ? 3 : 1;
      for (let i = 0; i < count; i++) {
        this._spawnMote(
          (this._nextRand() - 0.5) * 6,
          -1,
          (this._nextRand() - 0.5) * (isSprint ? 22 : 10),
          -8 - this._nextRand() * (isSprint ? 16 : 8),
          isSprint ? 0.34 : 0.24,
          this._bleachedRef ? "#aeb6c4" : "#d8d0b8",
          isSprint && i === 0 ? 2 : 1
        );
      }
    } else if (ev.kind === "onVfxFrame") {
      if (ev.tag === "heal-mote" || ev.tag === "heal-burst") {
        const n = ev.tag === "heal-burst" ? 6 : 2;
        for (let i = 0; i < n; i++) {
          this._spawnMote(
            (this._nextRand() - 0.5) * 10,
            -4 - this._nextRand() * 8,
            (this._nextRand() - 0.5) * 10,
            -16 - this._nextRand() * 14,
            0.55,
            i % 2 === 0 ? "#44ee88" : "#ffe066",
            1
          );
        }
      } else if (ev.tag === "hit-spark") {
        for (let i = 0; i < 4; i++) {
          this._spawnMote(
            0,
            -12,
            (this._nextRand() - 0.5) * 36,
            -14 - this._nextRand() * 18,
            0.26,
            "#ff5268",
            2
          );
        }
      }
    }
  }

  /** Advances the FSM, afterimages, and motes with 0 heap allocations. */
  step(
    dt: number,
    vfx: VfxManager | null = null,
    qualityTier: QualityTier = "high",
    reducedMotion = false,
    bleached = false,
    worldX = 0,
    worldY = 0
  ): Readonly<AnimSnapshot<HeroAnimClipId>> {
    this._vfxRef = vfx;
    this._qualityRef = qualityTier;
    this._reducedMotionRef = reducedMotion;
    this._bleachedRef = bleached;
    this._lastWorldX = worldX;
    this._lastWorldY = worldY;

    if (dt > 0) {
      this._elapsedSec += dt;
      if (this._hitFramePulseSec > 0) {
        this._hitFramePulseSec = Math.max(0, this._hitFramePulseSec - dt);
      }

      for (let i = 0; i < AFTERIMAGE_CAPACITY; i++) {
        const a = this._afterimages[i];
        if (!a.active) continue;
        a.age += dt;
        if (a.age >= a.maxAge) a.active = false;
      }

      for (let i = 0; i < MOTE_CAPACITY; i++) {
        const m = this._motes[i];
        if (!m.active) continue;
        m.age += dt;
        if (m.age >= m.maxAge) {
          m.active = false;
          continue;
        }
        m.ox += m.vx * dt;
        m.oy += m.vy * dt;
      }
    }

    const snap = this.fsm.step(dt, this._boundOnEvent);

    if (dt > 0 && this.loopPreview && snap.completed) {
      if (this.stateId === "attack") {
        if (this._replayPauseSec <= 0) {
          this._replayPauseSec = 0.08;
        }
        this._replayPauseSec -= dt;
        if (this._replayPauseSec <= 0) {
          this._replayPauseSec = 0;
          this._comboBeat = this._comboBeat === 1 ? 2 : this._comboBeat === 2 ? 3 : 1;
          const nextClip: HeroAnimClipId =
            this._comboBeat === 1 ? "attack_1" : this._comboBeat === 2 ? "attack_2" : "attack_3";
          this.fsm.request(nextClip, { force: true, restart: true });
        }
      } else if (this.stateId !== "downed") {
        // Replay non-loop action states after a brief settle pause in preview mode
        if (this._replayPauseSec <= 0) {
          this._replayPauseSec = 0.35;
        }
        this._replayPauseSec -= dt;
        if (this._replayPauseSec <= 0) {
          this._replayPauseSec = 0;
          this.fsm.request(snap.currentClipId, { force: true, restart: true });
        }
      }
    }

    return this.fsm.getSnapshot();
  }

  /** Renders the animated controller state at (x, y) bottom-center with 0 GC allocations. */
  render(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    drawScale = 1,
    showHitbox = false,
    showDownedText = true,
    reducedFlash = false
  ): void {
    const snap = this.fsm.getSnapshot();
    const px = Math.round(x);
    const py = Math.round(y);

    // Draw PA-B Cyan Afterimages behind hero (alpha 0.42 -> 0.22 -> 0.10)
    if (!this._reducedMotionRef && this._qualityRef !== "off") {
      const prevAlpha = ctx.globalAlpha;
      const prevComp = ctx.globalCompositeOperation;
      for (let i = 0; i < AFTERIMAGE_CAPACITY; i++) {
        const slot = this._afterimages[i];
        if (!slot.active) continue;
        const frame = getOrBakePrismKnightFrameWithLoadout(
          this._resolvedLoadout,
          slot.clipId,
          slot.frameIdx,
          slot.facingDir
        );
        const ghost = frame.cyanGhostCanvas ?? frame.colorCanvas;
        const t = 1 - slot.age / slot.maxAge;
        const alpha = (this._bleachedRef ? 0.24 : 0.44) * t;
        const gx = Math.round(px + slot.x * drawScale - frame.anchorX * drawScale);
        const gy = Math.round(py + slot.y * drawScale - frame.anchorY * drawScale);
        ctx.globalAlpha = prevAlpha * alpha;
        if (allowLighter(this._qualityRef, reducedFlash, this._bleachedRef)) {
          ctx.globalCompositeOperation = "lighter";
        }
        ctx.drawImage(
          ghost,
          0,
          0,
          frame.w,
          frame.h,
          gx,
          gy,
          Math.round(frame.w * drawScale),
          Math.round(frame.h * drawScale)
        );
      }
      ctx.globalCompositeOperation = prevComp;
      ctx.globalAlpha = prevAlpha;
    }

    // Draw primary Prism Knight frame (0 heap allocations via reused _renderOpts)
    const ro = this._renderOpts;
    ro.x = px;
    ro.y = py;
    ro.drawScale = drawScale;
    ro.facingDir = this.facingDir;
    ro.clipId = snap.currentClipId;
    ro.frameIdx = snap.frameIndex;
    ro.squashX = snap.squashX;
    ro.squashY = snap.squashY;
    ro.equipment = this.equipment;
    ro.enhanceTier = this.enhanceTier;
    ro.qualityTier = this._qualityRef;
    ro.bleached = this._bleachedRef;
    ro.reducedMotion = this._reducedMotionRef;
    ro.reducedFlash = reducedFlash;
    ro.showHitbox = showHitbox;
    ro.showDownedText = showDownedText;
    ro.elapsed = this._elapsedSec;
    ro.frozen = snap.frozen;
    renderPrismKnightFrame(ctx, ro, this._resolvedLoadout);

    // Draw pre-pooled motes (footstep dust, hit sparks, heal motes)
    if (this._qualityRef !== "off") {
      const u = Math.max(1, Math.round(drawScale));
      const prevAlpha = ctx.globalAlpha;
      for (let i = 0; i < MOTE_CAPACITY; i++) {
        const m = this._motes[i];
        if (!m.active) continue;
        const t = 1 - m.age / m.maxAge;
        ctx.globalAlpha = prevAlpha * Math.max(0.15, t);
        ctx.fillStyle = m.color;
        ctx.fillRect(
          Math.round(px + m.ox * drawScale),
          Math.round(py + m.oy * drawScale),
          u * m.size,
          u * m.size
        );
      }
      ctx.globalAlpha = prevAlpha;
    }
  }
}

export function getPrismKnightClassDef() {
  return CLASSES.find((c) => c.id === "prism_knight")!;
}
