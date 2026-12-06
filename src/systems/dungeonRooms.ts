import { ENEMIES } from "../data/enemies";
import { ITEMS, canClassEquip, createItemInstance, getItemTier } from "../data/items";
import { MAP_CATALOG } from "../data/maps";
import {
  DUNGEON_QUEST_CATEGORIES,
  DUNGEON_QUEST_CATEGORY_LABELS,
  getDungeonQuestCategory,
  type BiomeId,
  type ClassId,
  type DungeonQuestCategory,
  type ItemDef,
  type ItemInstance,
  type ItemTier,
  type MapId,
  type WeaponSkillId,
} from "../data/types";
import { WEAPON_SKILLS } from "../data/weaponSkills";
import { isItemTradable } from "./tradeRules";

// ============================================================================
// 1. DIFFICULTIES & HARDCORE MODIFIER
// ============================================================================

export type DifficultyId = "easy" | "medium" | "hard" | "insane" | "nightmare";

export const DIFFICULTY_ORDER: readonly DifficultyId[] = [
  "easy",
  "medium",
  "hard",
  "insane",
  "nightmare",
] as const;

export const HARDCORE_EXP_BONUS = 0.35; // +35% EXP
export const HARDCORE_DROP_RATE_BONUS = 0.35; // +35% Drop Rate
export const HARDCORE_TEAM_LIVES = 1; // Whole party shares 1 single life total
export const DEFAULT_NORMAL_TEAM_LIVES = 3;

export const FRIEND_EXP_BONUS_PER_FRIEND = 0.03; // +3% per friend in room
export const MAX_FRIEND_EXP_BONUS_COUNT = 10; // Capped at 10 friends (+30%)

export const KHO_GA_SHISA_SPAWN_CHANCE = 1 / 3;

export interface DifficultyDef {
  id: DifficultyId;
  shortLabel: string;
  label: string;
  hpMult: number;
  atkMult: number;
  defMult: number;
  expMult: number;
  goldMult: number;
  dropRateMult: number;
  levelOffset: number;
  color: string;
}

export const DIFFICULTY_DEFS: Readonly<Record<DifficultyId, DifficultyDef>> = {
  easy: {
    id: "easy",
    shortLabel: "Easy",
    label: "Dễ (Easy)",
    hpMult: 1.0,
    atkMult: 1.0,
    defMult: 1.0,
    expMult: 1.0,
    goldMult: 1.0,
    dropRateMult: 1.0,
    levelOffset: 0,
    color: "#44ee88",
  },
  medium: {
    id: "medium",
    shortLabel: "Medium",
    label: "Trung Bình (Medium)",
    hpMult: 1.35,
    atkMult: 1.25,
    defMult: 1.15,
    expMult: 1.25,
    goldMult: 1.2,
    dropRateMult: 1.15,
    levelOffset: 2,
    color: "#5ef2ff",
  },
  hard: {
    id: "hard",
    shortLabel: "Hard",
    label: "Khó (Hard)",
    hpMult: 1.8,
    atkMult: 1.55,
    defMult: 1.3,
    expMult: 1.6,
    goldMult: 1.45,
    dropRateMult: 1.35,
    levelOffset: 4,
    color: "#ffae42",
  },
  insane: {
    id: "insane",
    shortLabel: "Insane",
    label: "Điên Cuồng (Insane)",
    hpMult: 2.45,
    atkMult: 1.95,
    defMult: 1.5,
    expMult: 2.15,
    goldMult: 1.85,
    dropRateMult: 1.65,
    levelOffset: 7,
    color: "#c084fc",
  },
  nightmare: {
    id: "nightmare",
    shortLabel: "Nightmare",
    label: "Ác Mộng (Nightmare)",
    hpMult: 3.4,
    atkMult: 2.5,
    defMult: 1.75,
    expMult: 2.9,
    goldMult: 2.4,
    dropRateMult: 2.1,
    levelOffset: 10,
    color: "#ff4466",
  },
};

export interface EffectiveDifficultyModifiers {
  difficulty: DifficultyId;
  hardcore: boolean;
  hpMult: number;
  atkMult: number;
  defMult: number;
  expMult: number;
  goldMult: number;
  dropRateMult: number;
  hardcoreExpBonus: number;
  hardcoreDropRateBonus: number;
  teamLives: number;
  warning: string | null;
}

export function getInitialTeamLives(hardcore: boolean): number {
  return hardcore ? HARDCORE_TEAM_LIVES : DEFAULT_NORMAL_TEAM_LIVES;
}

export function getHardcoreCarryWarning(hardcore: boolean): string | null {
  if (!hardcore) return null;
  return "HARDCORE (1 MẠNG CHUNG): Toàn đội chỉ có 1 mạng duy nhất! Nếu bất kỳ thành viên nào gục ngã, hầm ngục sẽ thất bại ngay lập tức — người chơi cấp thấp hãy đứng lùi an toàn phía sau.";
}

export function getEffectiveDifficultyModifiers(
  difficulty: DifficultyId,
  hardcore = false
): EffectiveDifficultyModifiers {
  const diff = DIFFICULTY_DEFS[difficulty];
  const hcExpMult = hardcore ? 1 + HARDCORE_EXP_BONUS : 1;
  const hcDropMult = hardcore ? 1 + HARDCORE_DROP_RATE_BONUS : 1;
  return {
    difficulty,
    hardcore,
    hpMult: diff.hpMult,
    atkMult: diff.atkMult,
    defMult: diff.defMult,
    expMult: Number((diff.expMult * hcExpMult).toFixed(4)),
    goldMult: diff.goldMult,
    dropRateMult: Number((diff.dropRateMult * hcDropMult).toFixed(4)),
    hardcoreExpBonus: hardcore ? HARDCORE_EXP_BONUS : 0,
    hardcoreDropRateBonus: hardcore ? HARDCORE_DROP_RATE_BONUS : 0,
    teamLives: getInitialTeamLives(hardcore),
    warning: getHardcoreCarryWarning(hardcore),
  };
}

// ============================================================================
// 2. DUNGEON CATALOG & PROCEDURAL / SET ROOM DEFINITIONS
// ============================================================================

export type DungeonId =
  | "pixel_outskirts_crypt"
  | "desert_temple_legacy"
  | "prism_ruins_vault"
  | "amber_spire_gauntlet"
  | "void_sanctum_core";

export const DUNGEON_ORDER: readonly DungeonId[] = [
  "pixel_outskirts_crypt",
  "desert_temple_legacy",
  "prism_ruins_vault",
  "amber_spire_gauntlet",
  "void_sanctum_core",
] as const;

export const DESERT_TEMPLE_ENEMY_ROOM_COUNTS: Readonly<Record<DifficultyId, number>> = {
  easy: 3,
  medium: 4,
  hard: 5,
  insane: 6,
  nightmare: 7,
};

export interface DungeonRoomObstacle {
  tx: number;
  ty: number;
  w: number;
  h: number;
  kind: "wall" | "pillar" | "water" | "lava";
}

export interface DungeonRoomTemplate {
  id: string;
  name: string;
  widthTiles: number;
  heightTiles: number;
  obstacles: readonly DungeonRoomObstacle[];
  spawnSlots: readonly { tx: number; ty: number }[];
  portalTx: number;
  portalTy: number;
}

export interface DungeonDef {
  id: DungeonId;
  name: string;
  vnName: string;
  subtitle: string;
  mapId: MapId;
  biome: BiomeId;
  proceduralRooms: boolean;
  /** Fixed total room count (1 spawn + fixedEnemyRoomCount + 1 boss) for set-layout dungeons. */
  fixedRoomCount?: number;
  fixedEnemyRoomCount?: number;
  enemyRoomCountByDifficulty: Readonly<Record<DifficultyId, number>>;
  minLevelByDifficulty: Readonly<Record<DifficultyId, number>>;
  recommendedLevelByDifficulty: Readonly<Record<DifficultyId, number>>;
  enemyPool: readonly string[];
  eliteEnemyPool: readonly string[];
  bossId: string;
  baseRewardExp: number;
  baseRewardGold: number;
  lootTierRange: [ItemTier, ItemTier];
  roomTemplates: readonly DungeonRoomTemplate[];
}

const DESERT_TEMPLE_SPAWN_TEMPLATE: DungeonRoomTemplate = {
  id: "desert_temple_spawn",
  name: "Tiền Sảnh Đền Sa Mạc",
  widthTiles: 22,
  heightTiles: 18,
  obstacles: [
    { tx: 4, ty: 4, w: 2, h: 2, kind: "pillar" },
    { tx: 16, ty: 4, w: 2, h: 2, kind: "pillar" },
    { tx: 4, ty: 12, w: 2, h: 2, kind: "pillar" },
    { tx: 16, ty: 12, w: 2, h: 2, kind: "pillar" },
  ],
  spawnSlots: [],
  portalTx: 11,
  portalTy: 2,
};

const DESERT_TEMPLE_BOSS_TEMPLATE: DungeonRoomTemplate = {
  id: "desert_temple_boss",
  name: "Điện Thờ Pharaoh Cổ",
  widthTiles: 30,
  heightTiles: 26,
  obstacles: [
    { tx: 6, ty: 6, w: 2, h: 2, kind: "pillar" },
    { tx: 22, ty: 6, w: 2, h: 2, kind: "pillar" },
    { tx: 6, ty: 18, w: 2, h: 2, kind: "pillar" },
    { tx: 22, ty: 18, w: 2, h: 2, kind: "pillar" },
  ],
  spawnSlots: [{ tx: 15, ty: 9 }],
  portalTx: 15,
  portalTy: 3,
};

export const DESERT_TEMPLE_ENEMY_TEMPLATES: readonly DungeonRoomTemplate[] = [
  {
    id: "sand_courtyard",
    name: "Sân Cát Cổ Đại",
    widthTiles: 26,
    heightTiles: 22,
    obstacles: [
      { tx: 7, ty: 8, w: 2, h: 2, kind: "pillar" },
      { tx: 17, ty: 8, w: 2, h: 2, kind: "pillar" },
    ],
    spawnSlots: [
      { tx: 8, ty: 5 },
      { tx: 13, ty: 6 },
      { tx: 18, ty: 5 },
      { tx: 10, ty: 12 },
      { tx: 16, ty: 12 },
    ],
    portalTx: 13,
    portalTy: 2,
  },
  {
    id: "obelisk_cross",
    name: "Ngã Tư Đài Tưởng Niệm",
    widthTiles: 28,
    heightTiles: 24,
    obstacles: [
      { tx: 13, ty: 11, w: 2, h: 2, kind: "pillar" },
      { tx: 5, ty: 6, w: 2, h: 2, kind: "wall" },
      { tx: 21, ty: 6, w: 2, h: 2, kind: "wall" },
      { tx: 5, ty: 16, w: 2, h: 2, kind: "wall" },
      { tx: 21, ty: 16, w: 2, h: 2, kind: "wall" },
    ],
    spawnSlots: [
      { tx: 9, ty: 7 },
      { tx: 19, ty: 7 },
      { tx: 14, ty: 6 },
      { tx: 9, ty: 14 },
      { tx: 19, ty: 14 },
    ],
    portalTx: 14,
    portalTy: 2,
  },
  {
    id: "scarab_labyrinth",
    name: "Mê Cung Bọ Cát",
    widthTiles: 28,
    heightTiles: 22,
    obstacles: [
      { tx: 6, ty: 7, w: 7, h: 2, kind: "wall" },
      { tx: 15, ty: 13, w: 7, h: 2, kind: "wall" },
    ],
    spawnSlots: [
      { tx: 7, ty: 4 },
      { tx: 19, ty: 5 },
      { tx: 14, ty: 10 },
      { tx: 8, ty: 15 },
      { tx: 20, ty: 16 },
    ],
    portalTx: 14,
    portalTy: 2,
  },
  {
    id: "mirage_oasis",
    name: "Ốc Đảo Ảo Ảnh",
    widthTiles: 26,
    heightTiles: 24,
    obstacles: [
      { tx: 4, ty: 10, w: 4, h: 4, kind: "water" },
      { tx: 18, ty: 10, w: 4, h: 4, kind: "water" },
    ],
    spawnSlots: [
      { tx: 13, ty: 6 },
      { tx: 10, ty: 9 },
      { tx: 16, ty: 9 },
      { tx: 10, ty: 15 },
      { tx: 16, ty: 15 },
    ],
    portalTx: 13,
    portalTy: 2,
  },
  {
    id: "sunken_catacomb",
    name: "Hầm Mộ Cát Lún",
    widthTiles: 26,
    heightTiles: 24,
    obstacles: [
      { tx: 8, ty: 6, w: 3, h: 2, kind: "wall" },
      { tx: 15, ty: 6, w: 3, h: 2, kind: "wall" },
      { tx: 11, ty: 14, w: 4, h: 2, kind: "pillar" },
    ],
    spawnSlots: [
      { tx: 6, ty: 10 },
      { tx: 13, ty: 8 },
      { tx: 20, ty: 10 },
      { tx: 8, ty: 16 },
      { tx: 18, ty: 16 },
    ],
    portalTx: 13,
    portalTy: 2,
  },
  {
    id: "sunfire_chamber",
    name: "Phòng Hỏa Đỉnh Thái Dương",
    widthTiles: 28,
    heightTiles: 24,
    obstacles: [
      { tx: 5, ty: 9, w: 3, h: 3, kind: "lava" },
      { tx: 20, ty: 9, w: 3, h: 3, kind: "lava" },
      { tx: 12, ty: 11, w: 4, h: 2, kind: "pillar" },
    ],
    spawnSlots: [
      { tx: 9, ty: 5 },
      { tx: 19, ty: 5 },
      { tx: 14, ty: 7 },
      { tx: 10, ty: 15 },
      { tx: 18, ty: 15 },
    ],
    portalTx: 14,
    portalTy: 2,
  },
  {
    id: "pharaoh_antechamber",
    name: "Tiền Điện Hộ Vệ",
    widthTiles: 30,
    heightTiles: 22,
    obstacles: [
      { tx: 6, ty: 5, w: 2, h: 2, kind: "pillar" },
      { tx: 22, ty: 5, w: 2, h: 2, kind: "pillar" },
      { tx: 6, ty: 14, w: 2, h: 2, kind: "pillar" },
      { tx: 22, ty: 14, w: 2, h: 2, kind: "pillar" },
    ],
    spawnSlots: [
      { tx: 10, ty: 7 },
      { tx: 15, ty: 6 },
      { tx: 20, ty: 7 },
      { tx: 12, ty: 13 },
      { tx: 18, ty: 13 },
    ],
    portalTx: 15,
    portalTy: 2,
  },
  {
    id: "dune_gauntlet",
    name: "Hành Lang Bão Cát",
    widthTiles: 24,
    heightTiles: 28,
    obstacles: [
      { tx: 3, ty: 8, w: 5, h: 2, kind: "wall" },
      { tx: 16, ty: 14, w: 5, h: 2, kind: "wall" },
      { tx: 3, ty: 20, w: 5, h: 2, kind: "wall" },
    ],
    spawnSlots: [
      { tx: 12, ty: 5 },
      { tx: 15, ty: 9 },
      { tx: 9, ty: 14 },
      { tx: 14, ty: 19 },
      { tx: 12, ty: 23 },
    ],
    portalTx: 12,
    portalTy: 2,
  },
];

function makeSetRoomTemplates(
  prefix: string,
  names: readonly [string, ...string[]]
): DungeonRoomTemplate[] {
  return names.map((name, idx) => ({
    id: `${prefix}_room_${idx}`,
    name,
    widthTiles: idx === 0 ? 20 : idx === names.length - 1 ? 28 : 24,
    heightTiles: idx === 0 ? 16 : idx === names.length - 1 ? 24 : 20,
    obstacles:
      idx === 0
        ? [{ tx: 4, ty: 4, w: 2, h: 2, kind: "pillar" }, { tx: 14, ty: 4, w: 2, h: 2, kind: "pillar" }]
        : idx === names.length - 1
          ? [
              { tx: 6, ty: 6, w: 2, h: 2, kind: "pillar" },
              { tx: 20, ty: 6, w: 2, h: 2, kind: "pillar" },
            ]
          : [
              { tx: 6 + (idx % 2) * 2, ty: 8, w: 2, h: 2, kind: "pillar" },
              { tx: 16 - (idx % 2) * 2, ty: 8, w: 2, h: 2, kind: "pillar" },
            ],
    spawnSlots:
      idx === 0
        ? []
        : idx === names.length - 1
          ? [{ tx: 14, ty: 8 }]
          : [
              { tx: 8, ty: 6 },
              { tx: 12, ty: 7 },
              { tx: 16, ty: 6 },
              { tx: 12, ty: 13 },
            ],
    portalTx: idx === 0 ? 10 : idx === names.length - 1 ? 14 : 12,
    portalTy: 2,
  }));
}

export const DUNGEON_DEFS: Readonly<Record<DungeonId, DungeonDef>> = {
  pixel_outskirts_crypt: {
    id: "pixel_outskirts_crypt",
    name: "Pixel Outskirts Crypt",
    vnName: "Hầm Mộ Ngoại Vi Pixel",
    subtitle: "Hầm ngục khởi đầu tại Đồng Cỏ Xám — Bố cục cố định 5 phòng",
    mapId: "meadow",
    biome: "meadow",
    proceduralRooms: false,
    fixedRoomCount: 5,
    fixedEnemyRoomCount: 3,
    enemyRoomCountByDifficulty: { easy: 3, medium: 3, hard: 3, insane: 3, nightmare: 3 },
    minLevelByDifficulty: { easy: 1, medium: 3, hard: 6, insane: 9, nightmare: 13 },
    recommendedLevelByDifficulty: { easy: 2, medium: 5, hard: 8, insane: 11, nightmare: 15 },
    enemyPool: ["null_slime", "ash_hopper", "thorn_archer", "zephyr_moth"],
    eliteEnemyPool: ["root_golem"],
    bossId: "boss_xing_warden",
    baseRewardExp: 180,
    baseRewardGold: 95,
    lootTierRange: [1, 2],
    roomTemplates: makeSetRoomTemplates("crypt", [
      "Cửa Hầm Mộ Ngoại Vi",
      "Hành Lang Rêu Xám",
      "Phòng Canh Rễ Cây",
      "Kho Lưu Trữ Cổ",
      "Sảnh Thờ Xing Warden",
    ]),
  },
  desert_temple_legacy: {
    id: "desert_temple_legacy",
    name: "Desert Temple (Legacy)",
    vnName: "Đền Sa Mạc (Cổ Điển)",
    subtitle: "Hầm ngục phân tầng ngẫu nhiên — Spawn cố định + N phòng ngẫu nhiên + Boss cố định",
    mapId: "beach",
    biome: "meadow",
    proceduralRooms: true,
    enemyRoomCountByDifficulty: DESERT_TEMPLE_ENEMY_ROOM_COUNTS,
    minLevelByDifficulty: { easy: 4, medium: 7, hard: 10, insane: 14, nightmare: 17 },
    recommendedLevelByDifficulty: { easy: 6, medium: 9, hard: 12, insane: 16, nightmare: 19 },
    enemyPool: ["ash_hopper", "thorn_archer", "zephyr_moth", "static_imp", "amber_beetle"],
    eliteEnemyPool: ["root_golem", "quartz_knight"],
    bossId: "boss_beach_warden",
    baseRewardExp: 320,
    baseRewardGold: 160,
    lootTierRange: [2, 3],
    roomTemplates: [DESERT_TEMPLE_SPAWN_TEMPLATE, ...DESERT_TEMPLE_ENEMY_TEMPLATES, DESERT_TEMPLE_BOSS_TEMPLATE],
  },
  prism_ruins_vault: {
    id: "prism_ruins_vault",
    name: "Prism Ruins Vault",
    vnName: "Kho Báu Phế Tích Lăng Kính",
    subtitle: "Hầm ngục tinh thể tại Rừng Thạch Anh — Bố cục cố định 5 phòng",
    mapId: "quartz",
    biome: "quartz",
    proceduralRooms: false,
    fixedRoomCount: 5,
    fixedEnemyRoomCount: 3,
    enemyRoomCountByDifficulty: { easy: 3, medium: 3, hard: 3, insane: 3, nightmare: 3 },
    minLevelByDifficulty: { easy: 8, medium: 11, hard: 15, insane: 20, nightmare: 25 },
    recommendedLevelByDifficulty: { easy: 10, medium: 13, hard: 17, insane: 22, nightmare: 27 },
    enemyPool: ["static_imp", "bleach_hound", "prism_arachnid", "quartz_stalker"],
    eliteEnemyPool: ["quartz_knight"],
    bossId: "boss_blight_root",
    baseRewardExp: 540,
    baseRewardGold: 280,
    lootTierRange: [3, 4],
    roomTemplates: makeSetRoomTemplates("prism_vault", [
      "Tiền Sảnh Pha Lê",
      "Khoang Khúc Xạ Bắc",
      "Lò Tinh Thể Tĩnh Điện",
      "Thánh Lang Thạch Anh",
      "Ổ Rồng Blight Prism",
    ]),
  },
  amber_spire_gauntlet: {
    id: "amber_spire_gauntlet",
    name: "Amber Spire Gauntlet",
    vnName: "Tháp Lửa Hổ Phách",
    subtitle: "Đấu trường dung nham 6 phòng cố định tại Hầm Mỏ Hổ Phách",
    mapId: "amber",
    biome: "amber",
    proceduralRooms: false,
    fixedRoomCount: 6,
    fixedEnemyRoomCount: 4,
    enemyRoomCountByDifficulty: { easy: 4, medium: 4, hard: 4, insane: 4, nightmare: 4 },
    minLevelByDifficulty: { easy: 12, medium: 16, hard: 21, insane: 27, nightmare: 32 },
    recommendedLevelByDifficulty: { easy: 14, medium: 18, hard: 23, insane: 29, nightmare: 34 },
    enemyPool: ["amber_beetle", "cinder_imp", "amber_crucible"],
    eliteEnemyPool: ["amber_warrior"],
    bossId: "boss_gilded_null",
    baseRewardExp: 880,
    baseRewardGold: 460,
    lootTierRange: [4, 5],
    roomTemplates: makeSetRoomTemplates("amber_spire", [
      "Cửa Tháp Hổ Phách",
      "Tầng Lò Tro Tàn",
      "Sảnh Nhựa Nóng Chảy",
      "Đấu Trường Hỏa Hồn",
      "Cầu Đá Dung Nham",
      "Đỉnh Chúa Tể Gilded Null",
    ]),
  },
  void_sanctum_core: {
    id: "void_sanctum_core",
    name: "Void Sanctum Core",
    vnName: "Lõi Thánh Điện Vô Sắc",
    subtitle: "Bí cảnh tối thượng 5 phòng tại dungeon_sanctum — Cấm nhảy cóc cấp độ",
    mapId: "dungeon_sanctum",
    biome: "ruins",
    proceduralRooms: false,
    fixedRoomCount: 5,
    fixedEnemyRoomCount: 3,
    enemyRoomCountByDifficulty: { easy: 3, medium: 3, hard: 3, insane: 3, nightmare: 3 },
    minLevelByDifficulty: { easy: 18, medium: 23, hard: 28, insane: 34, nightmare: 38 },
    recommendedLevelByDifficulty: { easy: 20, medium: 25, hard: 30, insane: 36, nightmare: 40 },
    enemyPool: ["prism_golem", "void_wraith", "null_knight"],
    eliteEnemyPool: ["void_gatekeeper", "chrono_arbiter"],
    bossId: "boss_the_eraser",
    baseRewardExp: 1450,
    baseRewardGold: 780,
    lootTierRange: [4, 5],
    roomTemplates: makeSetRoomTemplates("void_sanctum", [
      "Tiền Sảnh Thử Thách",
      "Cánh Tây Tinh Quang",
      "Đại Điện Lò Xóa Sắc",
      "Hành Lang Bóng Tối Đông",
      "Tế Đàn The Eraser",
    ]),
  },
};

export const KHO_GA_SHISA_DEF = {
  id: "kho_ga_shisa",
  name: "Khô Gà Shisa",
  title: "Linh Thú Kho Báu Hầm Ngục",
  spawnChance: KHO_GA_SHISA_SPAWN_CHANCE,
  maxPerRun: 1,
  bonusExpMult: 0.45,
  bonusGoldMult: 0.75,
  bonusLootRolls: 2,
} as const;

export function getDungeonDef(dungeonId: string): DungeonDef | null {
  if (!Object.prototype.hasOwnProperty.call(DUNGEON_DEFS, dungeonId)) {
    return null;
  }
  return DUNGEON_DEFS[dungeonId as DungeonId] ?? null;
}

export function getDungeonEnemyRoomCount(dungeonId: string, difficulty: DifficultyId): number {
  const def = getDungeonDef(dungeonId);
  if (!def) return 0;
  return def.enemyRoomCountByDifficulty[difficulty] ?? def.fixedEnemyRoomCount ?? 3;
}

// ============================================================================
// 3. STRICT LEVEL REQUIREMENTS & CARRY HELPER APIS
// ============================================================================

export function getDungeonMinLevel(dungeonId: string, difficulty: DifficultyId): number {
  const def = getDungeonDef(dungeonId);
  if (!def) return 999;
  return def.minLevelByDifficulty[difficulty] ?? 999;
}

export interface DungeonEntryCheck {
  allowed: boolean;
  requiredLevel: number;
  reason?: string;
}

export function canPlayerEnterDungeon(
  playerLevel: number,
  dungeonId: string,
  difficulty: DifficultyId
): DungeonEntryCheck {
  const def = getDungeonDef(dungeonId);
  if (!def) {
    return {
      allowed: false,
      requiredLevel: 999,
      reason: `Hầm ngục "${dungeonId}" không tồn tại.`,
    };
  }
  const requiredLevel = getDungeonMinLevel(dungeonId, difficulty);
  const normalizedLevel = Number.isFinite(playerLevel) ? Math.floor(playerLevel) : 0;
  if (normalizedLevel < requiredLevel) {
    return {
      allowed: false,
      requiredLevel,
      reason: `Cần đạt LV.${requiredLevel} để vào ${def.name} (${DIFFICULTY_DEFS[difficulty].shortLabel}). Không thể nhảy cóc hầm ngục!`,
    };
  }
  return {
    allowed: true,
    requiredLevel,
  };
}

export interface PartyMemberLevelInfo {
  id: string;
  name?: string;
  level: number;
}

export interface PartyDungeonEntryCheck {
  allowed: boolean;
  requiredLevel: number;
  blockingMembers: PartyMemberLevelInfo[];
  reason?: string;
}

export function canPartyEnterDungeon(
  memberLevels: readonly PartyMemberLevelInfo[],
  dungeonId: string,
  difficulty: DifficultyId
): PartyDungeonEntryCheck {
  const def = getDungeonDef(dungeonId);
  const requiredLevel = getDungeonMinLevel(dungeonId, difficulty);
  if (!def) {
    return {
      allowed: false,
      requiredLevel,
      blockingMembers: [],
      reason: `Hầm ngục "${dungeonId}" không tồn tại.`,
    };
  }
  if (memberLevels.length === 0) {
    return {
      allowed: false,
      requiredLevel,
      blockingMembers: [],
      reason: "Tổ đội chưa có thành viên nào.",
    };
  }

  const blockingMembers = memberLevels.filter(
    (m) => !Number.isFinite(m.level) || Math.floor(m.level) < requiredLevel
  );
  if (blockingMembers.length > 0) {
    const labels = blockingMembers
      .map((m) => `${m.name ?? m.id} (LV.${Number.isFinite(m.level) ? Math.floor(m.level) : 0})`)
      .join(", ");
    return {
      allowed: false,
      requiredLevel,
      blockingMembers,
      reason: `Cấm nhảy cóc: cần tất cả thành viên đạt LV.${requiredLevel} cho ${def.name} (${DIFFICULTY_DEFS[difficulty].shortLabel}). Chưa đủ cấp: ${labels}.`,
    };
  }

  return {
    allowed: true,
    requiredLevel,
    blockingMembers: [],
  };
}

export interface UnlockedRunSelection {
  dungeonId: DungeonId;
  difficulty: DifficultyId;
  requiredLevel: number;
}

export function getHighestUnlockedRunForLevel(lowestMemberLevel: number): UnlockedRunSelection {
  const effectiveLevel = Number.isFinite(lowestMemberLevel) ? Math.floor(lowestMemberLevel) : 0;
  let best: UnlockedRunSelection | null = null;
  let bestDungeonIdx = -1;
  let bestDiffIdx = -1;

  for (let dIdx = 0; dIdx < DUNGEON_ORDER.length; dIdx++) {
    const dungeonId = DUNGEON_ORDER[dIdx]!;
    for (let diffIdx = 0; diffIdx < DIFFICULTY_ORDER.length; diffIdx++) {
      const difficulty = DIFFICULTY_ORDER[diffIdx]!;
      const requiredLevel = getDungeonMinLevel(dungeonId, difficulty);
      if (requiredLevel > effectiveLevel) continue;

      const isBetter =
        !best ||
        requiredLevel > best.requiredLevel ||
        (requiredLevel === best.requiredLevel &&
          (dIdx > bestDungeonIdx || (dIdx === bestDungeonIdx && diffIdx > bestDiffIdx)));

      if (isBetter) {
        best = { dungeonId, difficulty, requiredLevel };
        bestDungeonIdx = dIdx;
        bestDiffIdx = diffIdx;
      }
    }
  }

  if (best) return best;
  return {
    dungeonId: "pixel_outskirts_crypt",
    difficulty: "easy",
    requiredLevel: getDungeonMinLevel("pixel_outskirts_crypt", "easy"),
  };
}

export function shouldSuggestHardcoreCarry(
  partyMembers: readonly { level: number }[],
  dungeonMinLevel: number
): boolean {
  if (partyMembers.length < 2) return false;
  const levels = partyMembers.map((m) => (Number.isFinite(m.level) ? Math.floor(m.level) : 0));
  const minLv = Math.min(...levels);
  const maxLv = Math.max(...levels);
  if (minLv < dungeonMinLevel) return false;
  return maxLv - minLv >= 5 && maxLv - dungeonMinLevel >= 5;
}

// ============================================================================
// 4. PARTY / LOBBY ROOMS, PRIVATE INSTANCES & TRADING LOBBIES
// ============================================================================

export type DungeonLobbyStatus = "waiting" | "in_run" | "completed" | "disbanded";

export interface DungeonLobbyMember {
  id: string;
  name: string;
  level: number;
  classId?: ClassId;
  ready?: boolean;
  isHost?: boolean;
  isFriendOfHost?: boolean;
}

export interface DungeonLobbyState {
  lobbyId: string;
  roomCode: string;
  hostId: string;
  dungeonId: DungeonId;
  difficulty: DifficultyId;
  hardcore: boolean;
  isPublic: boolean;
  privateInstanceId: string | null;
  maxPlayers: number;
  members: DungeonLobbyMember[];
  status: DungeonLobbyStatus;
  createdAt: number;
}

export interface CreateDungeonPartyLobbyInput {
  lobbyId?: string;
  roomCode?: string;
  hostId: string;
  hostName?: string;
  hostLevel: number;
  hostClassId?: ClassId;
  dungeonId?: DungeonId;
  difficulty?: DifficultyId;
  hardcore?: boolean;
  isPublic?: boolean;
  maxPlayers?: number;
  members?: readonly DungeonLobbyMember[];
  createdAt?: number;
  autoScaleToLowestMember?: boolean;
}

export interface ReservedDungeonInstance {
  instanceId: string;
  lobbyId: string;
  hostId: string;
  dungeonId: DungeonId;
  difficulty: DifficultyId;
  hardcore: boolean;
  isPublic: boolean;
  members: DungeonLobbyMember[];
  teamLives: number;
  createdAt: number;
}

let lobbySeq = 1;
let instanceSeq = 1;

function makeLobbyCode(seedNum: number): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  let n = Math.abs(seedNum * 7919 + 104729);
  for (let i = 0; i < 6; i++) {
    code += chars[n % chars.length];
    n = Math.floor(n / chars.length) + i * 31 + 17;
  }
  return code;
}

export function createDungeonPartyLobby(input: CreateDungeonPartyLobbyInput): DungeonLobbyState {
  const now = input.createdAt ?? Date.now();
  const seq = lobbySeq++;
  const lobbyId = input.lobbyId ?? `dlobby_${now.toString(36)}_${seq}`;

  const initialMembers: DungeonLobbyMember[] = input.members?.length
    ? input.members.map((m) => ({ ...m, isHost: m.id === input.hostId }))
    : [
        {
          id: input.hostId,
          name: input.hostName ?? input.hostId,
          level: Math.max(1, Math.floor(input.hostLevel)),
          classId: input.hostClassId,
          ready: true,
          isHost: true,
        },
      ];

  if (!initialMembers.some((m) => m.id === input.hostId)) {
    initialMembers.unshift({
      id: input.hostId,
      name: input.hostName ?? input.hostId,
      level: Math.max(1, Math.floor(input.hostLevel)),
      classId: input.hostClassId,
      ready: true,
      isHost: true,
    });
  }

  const lowestLv = Math.min(...initialMembers.map((m) => Math.max(1, Math.floor(m.level))));
  const autoRun = getHighestUnlockedRunForLevel(lowestLv);
  const useAuto = Boolean(input.autoScaleToLowestMember || !input.dungeonId || !input.difficulty);

  let dungeonId: DungeonId = useAuto ? autoRun.dungeonId : input.dungeonId!;
  let difficulty: DifficultyId = useAuto ? autoRun.difficulty : input.difficulty!;

  // Never allow lobby creation with level-skipping members
  const check = canPartyEnterDungeon(initialMembers, dungeonId, difficulty);
  if (!check.allowed) {
    if (input.autoScaleToLowestMember) {
      dungeonId = autoRun.dungeonId;
      difficulty = autoRun.difficulty;
    } else {
      throw new Error(check.reason ?? "Party does not meet dungeon level requirements.");
    }
  }

  const minLv = getDungeonMinLevel(dungeonId, difficulty);
  const hardcore = input.hardcore ?? shouldSuggestHardcoreCarry(initialMembers, minLv);

  return {
    lobbyId,
    roomCode: input.roomCode ?? makeLobbyCode(now + seq),
    hostId: input.hostId,
    dungeonId,
    difficulty,
    hardcore,
    isPublic: input.isPublic ?? true,
    privateInstanceId: null,
    maxPlayers: Math.max(1, Math.min(4, Math.floor(input.maxPlayers ?? 4))),
    members: initialMembers,
    status: "waiting",
    createdAt: now,
  };
}

export function joinDungeonPartyLobby(
  lobby: DungeonLobbyState,
  member: DungeonLobbyMember
): { ok: boolean; lobby: DungeonLobbyState; reason?: string } {
  if (lobby.status !== "waiting") {
    return { ok: false, lobby, reason: "Phòng tổ đội không còn ở trạng thái chờ." };
  }
  if (lobby.members.some((m) => m.id === member.id)) {
    return { ok: false, lobby, reason: "Người chơi đã ở trong phòng này." };
  }
  if (lobby.members.length >= lobby.maxPlayers) {
    return { ok: false, lobby, reason: `Phòng đã đầy (${lobby.maxPlayers}/${lobby.maxPlayers}).` };
  }
  const entryCheck = canPlayerEnterDungeon(member.level, lobby.dungeonId, lobby.difficulty);
  if (!entryCheck.allowed) {
    return { ok: false, lobby, reason: entryCheck.reason };
  }
  const updated: DungeonLobbyState = {
    ...lobby,
    members: [...lobby.members, { ...member, isHost: false }],
  };
  return { ok: true, lobby: updated };
}

export function leaveDungeonPartyLobby(
  lobby: DungeonLobbyState,
  memberId: string
): DungeonLobbyState {
  const remaining = lobby.members.filter((m) => m.id !== memberId);
  if (remaining.length === 0) {
    return {
      ...lobby,
      members: [],
      status: "disbanded",
    };
  }
  const nextHostId = lobby.hostId === memberId ? remaining[0]!.id : lobby.hostId;
  return {
    ...lobby,
    hostId: nextHostId,
    members: remaining.map((m) => ({ ...m, isHost: m.id === nextHostId })),
  };
}

export function updateDungeonLobbySettings(
  lobby: DungeonLobbyState,
  actorId: string,
  patch: Partial<Pick<DungeonLobbyState, "dungeonId" | "difficulty" | "hardcore" | "isPublic">>
): { ok: boolean; lobby: DungeonLobbyState; reason?: string } {
  if (actorId !== lobby.hostId) {
    return { ok: false, lobby, reason: "Chỉ chủ phòng mới có quyền đổi cấu hình hầm ngục." };
  }
  if (lobby.status !== "waiting") {
    return { ok: false, lobby, reason: "Không thể đổi cấu hình khi hầm ngục đã bắt đầu." };
  }
  const nextDungeonId = patch.dungeonId ?? lobby.dungeonId;
  const nextDifficulty = patch.difficulty ?? lobby.difficulty;
  const check = canPartyEnterDungeon(lobby.members, nextDungeonId, nextDifficulty);
  if (!check.allowed) {
    return { ok: false, lobby, reason: check.reason };
  }
  return {
    ok: true,
    lobby: {
      ...lobby,
      dungeonId: nextDungeonId,
      difficulty: nextDifficulty,
      hardcore: patch.hardcore ?? lobby.hardcore,
      isPublic: patch.isPublic ?? lobby.isPublic,
    },
  };
}

export function autoConfigureCarryLobby(lobby: DungeonLobbyState): DungeonLobbyState {
  if (lobby.members.length === 0) return lobby;
  const lowestLv = Math.min(...lobby.members.map((m) => Math.max(1, Math.floor(m.level))));
  const best = getHighestUnlockedRunForLevel(lowestLv);
  const suggestHc = shouldSuggestHardcoreCarry(lobby.members, best.requiredLevel);
  return {
    ...lobby,
    dungeonId: best.dungeonId,
    difficulty: best.difficulty,
    hardcore: lobby.hardcore || suggestHc,
  };
}

export function reservePrivateDungeonInstance(
  lobby: DungeonLobbyState,
  salt?: string | number
): ReservedDungeonInstance {
  if (lobby.status === "disbanded" || lobby.status === "completed") {
    throw new Error(`Cannot reserve private instance for ${lobby.status} lobby.`);
  }
  const check = canPartyEnterDungeon(lobby.members, lobby.dungeonId, lobby.difficulty);
  if (!check.allowed) {
    throw new Error(check.reason ?? "Cannot reserve private instance for ineligible party.");
  }
  const now = Date.now();
  const seq = instanceSeq++;
  const suffix =
    salt !== undefined
      ? String(salt).replace(/[^a-zA-Z0-9_-]/g, "")
      : `${now.toString(36)}_${seq}`;
  const instanceId = `priv_${lobby.dungeonId}_${lobby.difficulty}_${suffix}`;
  lobby.privateInstanceId = instanceId;

  return {
    instanceId,
    lobbyId: lobby.lobbyId,
    hostId: lobby.hostId,
    dungeonId: lobby.dungeonId,
    difficulty: lobby.difficulty,
    hardcore: lobby.hardcore,
    isPublic: lobby.isPublic,
    members: lobby.members.map((m) => ({ ...m })),
    teamLives: getInitialTeamLives(lobby.hardcore),
    createdAt: now,
  };
}

export function startDungeonRunFromLobby(
  lobby: DungeonLobbyState,
  options?: { seed?: number; salt?: string | number }
): { lobby: DungeonLobbyState; instance: ReservedDungeonInstance; run: DungeonRunController } {
  const instance = reservePrivateDungeonInstance(lobby, options?.salt);
  const updatedLobby: DungeonLobbyState = {
    ...lobby,
    privateInstanceId: instance.instanceId,
    status: "in_run",
  };
  const run = new DungeonRunController({
    dungeonId: instance.dungeonId,
    difficulty: instance.difficulty,
    hardcore: instance.hardcore,
    privateInstanceId: instance.instanceId,
    seed: options?.seed,
    partyMembers: instance.members.map((m) => ({ id: m.id, level: m.level })),
  });
  return { lobby: updatedLobby, instance, run };
}

// --- Trading Lobbies ---

export type TradingLobbyTierId =
  | "trade_lobby_starter"
  | "trade_lobby_veteran"
  | "trade_lobby_high";

export interface TradingLobbyTierDef {
  id: TradingLobbyTierId;
  name: string;
  minLevel: number;
  maxCapacity: number;
  recommendedTierLabel: string;
  desc: string;
}

export const TRADING_LOBBY_TIERS: Readonly<Record<TradingLobbyTierId, TradingLobbyTierDef>> = {
  trade_lobby_starter: {
    id: "trade_lobby_starter",
    name: "Sảnh Giao Dịch Tân Thủ",
    minLevel: 1,
    maxCapacity: 30,
    recommendedTierLabel: "T1 – T2",
    desc: "Sảnh trao đổi vật phẩm khởi đầu cho người chơi từ LV.1 trở lên.",
  },
  trade_lobby_veteran: {
    id: "trade_lobby_veteran",
    name: "Sảnh Giao Dịch Kỳ Cựu",
    minLevel: 12,
    maxCapacity: 30,
    recommendedTierLabel: "T3 – T4",
    desc: "Sảnh trao đổi trang bị Thạch Anh / Hổ Phách dành cho thám hiểm giả LV.12+.",
  },
  trade_lobby_high: {
    id: "trade_lobby_high",
    name: "Sảnh Giao Dịch Đỉnh Cao",
    minLevel: 22,
    maxCapacity: 30,
    recommendedTierLabel: "T4 – T5+",
    desc: "Sảnh giao dịch cao cấp cho chiến binh LV.22+ săn thần khí & phụ kiện hiếm.",
  },
};

export const TRADING_LOBBY_TIER_LIST: readonly TradingLobbyTierDef[] = Object.values(
  TRADING_LOBBY_TIERS
);

export interface TradingLobbyEntryCheck {
  allowed: boolean;
  requiredLevel: number;
  tier?: TradingLobbyTierDef;
  reason?: string;
}

export function canEnterTradingLobby(
  playerLevel: number,
  tierId: string
): TradingLobbyEntryCheck {
  if (!Object.prototype.hasOwnProperty.call(TRADING_LOBBY_TIERS, tierId)) {
    return {
      allowed: false,
      requiredLevel: 999,
      reason: `Sảnh giao dịch "${tierId}" không tồn tại.`,
    };
  }
  const tier = TRADING_LOBBY_TIERS[tierId as TradingLobbyTierId];
  const normalizedLevel = Number.isFinite(playerLevel) ? Math.floor(playerLevel) : 0;
  if (normalizedLevel < tier.minLevel) {
    return {
      allowed: false,
      requiredLevel: tier.minLevel,
      tier,
      reason: `Cần đạt LV.${tier.minLevel} để vào ${tier.name}.`,
    };
  }
  return {
    allowed: true,
    requiredLevel: tier.minLevel,
    tier,
  };
}

export function getUnlockedTradingLobbies(playerLevel: number): TradingLobbyTierDef[] {
  return TRADING_LOBBY_TIER_LIST.filter((t) => canEnterTradingLobby(playerLevel, t.id).allowed);
}

// ============================================================================
// 5. FRIEND EXP BONUS, FULL-POWER CARRY, INDIVIDUAL REWARDS & LOOT STAMPING
// ============================================================================

export function computeFriendExpBonus(friendCountInRoom: number): number {
  const clamped = Number.isFinite(friendCountInRoom)
    ? Math.min(MAX_FRIEND_EXP_BONUS_COUNT, Math.max(0, Math.floor(friendCountInRoom)))
    : 0;
  return Number((FRIEND_EXP_BONUS_PER_FRIEND * clamped).toFixed(4));
}

export function countFriendsInRoom(
  memberIds: readonly string[],
  friendIds: Iterable<string>,
  selfId?: string
): number {
  const friendSet = new Set(friendIds);
  let count = 0;
  for (const id of memberIds) {
    if (selfId && id === selfId) continue;
    if (friendSet.has(id)) count += 1;
  }
  return count;
}

/**
 * Inside dungeon rooms, high-level carry players ALWAYS retain 100% of their damage (1.0)
 * with zero over-level reduction. Open-world combat preserves PIXTEL's level-gap mitigation.
 */
export function computeDungeonCarryDamageMultiplier(
  playerLevel: number,
  targetEnemyLevel: number,
  inDungeonRoom: boolean
): number {
  if (inDungeonRoom) return 1.0;
  const pLv = Number.isFinite(playerLevel) ? playerLevel : 1;
  const eLv = Number.isFinite(targetEnemyLevel) ? targetEnemyLevel : 1;
  const levelGap = eLv - pLv;
  const overLevelGap = pLv - eLv;
  if (levelGap > 2) {
    return Math.max(0.25, Number((1 - (levelGap - 2) * 0.13).toFixed(4)));
  }
  if (overLevelGap > 2) {
    return Math.max(0.25, Number((1 - (overLevelGap - 2) * 0.07).toFixed(4)));
  }
  return 1.0;
}

export interface DungeonClearRewardsInput {
  baseExp: number;
  baseGold: number;
  friendCountInRoom: number;
  difficulty: DifficultyId;
  hardcore: boolean;
  partySize: number;
  shisaDefeated?: boolean;
}

export interface DungeonClearRewards {
  expPerMember: number;
  goldPerMember: number;
  partySize: number;
  friendExpBonus: number;
  friendExpMult: number;
  difficultyExpMult: number;
  difficultyGoldMult: number;
  hardcoreExpBonus: number;
  hardcoreExpMult: number;
  dropRateMult: number;
  splitByPartySize: false;
}

/**
 * Computes individual dungeon completion rewards.
 * EXP and Gold are NEVER split/divided by `partySize` — every party member receives 100% rewards!
 */
export function computeDungeonClearRewards(input: DungeonClearRewardsInput): DungeonClearRewards {
  const mods = getEffectiveDifficultyModifiers(input.difficulty, input.hardcore);
  const friendExpBonus = computeFriendExpBonus(input.friendCountInRoom);
  const friendExpMult = Number((1 + friendExpBonus).toFixed(4));
  const partySize = Math.max(1, Math.min(4, Math.floor(input.partySize || 1)));

  const shisaExpMult = input.shisaDefeated ? 1 + KHO_GA_SHISA_DEF.bonusExpMult : 1;
  const shisaGoldMult = input.shisaDefeated ? 1 + KHO_GA_SHISA_DEF.bonusGoldMult : 1;

  const rawExp = Math.max(0, input.baseExp) * mods.expMult * friendExpMult * shisaExpMult;
  const rawGold = Math.max(0, input.baseGold) * mods.goldMult * shisaGoldMult;

  return {
    expPerMember: Math.round(rawExp),
    goldPerMember: Math.round(rawGold),
    partySize,
    friendExpBonus,
    friendExpMult,
    difficultyExpMult: mods.expMult,
    difficultyGoldMult: mods.goldMult,
    hardcoreExpBonus: mods.hardcoreExpBonus,
    hardcoreExpMult: input.hardcore ? 1 + HARDCORE_EXP_BONUS : 1,
    dropRateMult: mods.dropRateMult,
    splitByPartySize: false,
  };
}

export function getDungeonLootRequiredLevel(dungeonId: string, difficulty: DifficultyId): number {
  const def = getDungeonDef(dungeonId);
  if (!def) return 1;
  const diffLv = def.minLevelByDifficulty[difficulty];
  const minBound = def.minLevelByDifficulty.easy;
  const maxBound = def.minLevelByDifficulty.nightmare;
  return Math.max(minBound, Math.min(maxBound, diffLv));
}

function maxDungeonItemTierForLevel(level: number): ItemTier {
  if (level <= 3) return 2;
  if (level <= 7) return 2;
  if (level <= 14) return 3;
  if (level <= 24) return 4;
  return 5;
}

export interface RollDungeonLootInput {
  dungeonId: string;
  difficulty: DifficultyId;
  playerLevel: number;
  equipDefs?: readonly ItemDef[] | Record<string, ItemDef>;
  preferredClassId?: ClassId;
  hardcore?: boolean;
  rng?: () => number;
}

export interface DungeonLootDropResult {
  item: ItemInstance;
  def: ItemDef;
  requiredLevel: number;
  tradable: true;
  dungeonId: string;
  difficulty: DifficultyId;
  canEquip: boolean;
  questCategory: DungeonQuestCategory | null;
}

export function canEquipDungeonItem(
  playerLevel: number,
  item: Pick<ItemInstance, "requiredLevel">,
  def?: Pick<ItemDef, "requiredLevel">
): { allowed: boolean; requiredLevel: number; reason?: string } {
  const requiredLevel = Math.max(1, item.requiredLevel ?? def?.requiredLevel ?? 1);
  const normalizedLevel = Number.isFinite(playerLevel) ? Math.floor(playerLevel) : 0;
  if (normalizedLevel < requiredLevel) {
    return {
      allowed: false,
      requiredLevel,
      reason: `Cần đạt LV.${requiredLevel} để trang bị vật phẩm này (vẫn có thể giao dịch tự do).`,
    };
  }
  return { allowed: true, requiredLevel };
}

export function canTradeDungeonItem(
  itemOrDef: ItemInstance | ItemDef,
  defOverride?: ItemDef
): { tradable: boolean; reason?: string } {
  const isInst = "defId" in itemOrDef;
  const def = defOverride ?? (isInst ? ITEMS[itemOrDef.defId] : itemOrDef);
  if (def && !ITEMS[def.id]) {
    if (
      def.isHidden ||
      def.eventOnly ||
      def.dropOnly ||
      def.seasonalBannerId ||
      def.gachaKeyBiome ||
      def.tradable === false
    ) {
      return { tradable: false, reason: "Vật phẩm không thể giao dịch." };
    }
    return { tradable: true };
  }
  return isItemTradable(itemOrDef);
}

export function rollDungeonLootDrop(input: RollDungeonLootInput): DungeonLootDropResult | null {
  const rng = input.rng ?? Math.random;
  const rawDefs: ItemDef[] = Array.isArray(input.equipDefs)
    ? [...input.equipDefs]
    : input.equipDefs
      ? Object.values(input.equipDefs)
      : Object.values(ITEMS);

  const equipmentDefs = rawDefs.filter((d) => d && d.category === "equipment");
  if (equipmentDefs.length === 0) return null;

  const tradablePool = equipmentDefs.filter((d) => canTradeDungeonItem(d, d).tradable);
  const basePool = tradablePool.length > 0 ? tradablePool : equipmentDefs;

  const dungeonRequiredLevel = getDungeonLootRequiredLevel(input.dungeonId, input.difficulty);
  const dungeonDef = getDungeonDef(input.dungeonId);
  const maxTier = dungeonDef
    ? maxDungeonItemTierForLevel(dungeonRequiredLevel)
    : maxDungeonItemTierForLevel(input.playerLevel);

  const levelAndTierFiltered = basePool.filter((d) => {
    const defReqOk = d.requiredLevel === undefined || d.requiredLevel <= dungeonRequiredLevel;
    const tier = getItemTier(d);
    const tierOk = dungeonDef ? tier <= Math.max(dungeonDef.lootTierRange[1], maxTier) : true;
    return defReqOk && tierOk;
  });

  let candidates = levelAndTierFiltered.length > 0 ? levelAndTierFiltered : basePool;

  if (dungeonDef) {
    const [minTier, maxDungeonTier] = dungeonDef.lootTierRange;
    const bandMatches = candidates.filter((d) => {
      const t = getItemTier(d);
      return t >= minTier && t <= maxDungeonTier;
    });
    if (bandMatches.length > 0) {
      candidates = bandMatches;
    }
  }

  if (input.preferredClassId && rng() < 0.65) {
    const classMatches = candidates.filter((d) => canClassEquip(d, input.preferredClassId!));
    if (classMatches.length > 0) {
      candidates = classMatches;
    }
  }

  const pickIdx = Math.min(candidates.length - 1, Math.max(0, Math.floor(rng() * candidates.length)));
  const picked = candidates[pickIdx]!;
  const stampedDef: ItemDef = {
    ...picked,
    requiredLevel: dungeonRequiredLevel,
    tradable: true,
  };

  const baseInst = createItemInstance(picked.id, 1, 0);
  const item: ItemInstance = {
    ...baseInst,
    requiredLevel: dungeonRequiredLevel,
  };

  const equipCheck = canEquipDungeonItem(input.playerLevel, item, stampedDef);

  return {
    item,
    def: stampedDef,
    requiredLevel: dungeonRequiredLevel,
    tradable: true,
    dungeonId: input.dungeonId,
    difficulty: input.difficulty,
    canEquip: equipCheck.allowed,
    questCategory: getDungeonQuestCategory(stampedDef),
  };
}

export function classifyDungeonQuestEntry(entry: {
  itemDef?: Pick<ItemDef, "category" | "slot" | "isCosmetic"> | null;
  abilityId?: WeaponSkillId | string | null;
  kind?: "item" | "ability";
}): DungeonQuestCategory | null {
  if (entry.kind === "ability" || entry.abilityId) {
    if (!entry.abilityId || Object.prototype.hasOwnProperty.call(WEAPON_SKILLS, entry.abilityId)) {
      return "abilities";
    }
    return "abilities";
  }
  if (!entry.itemDef) return null;
  return getDungeonQuestCategory(entry.itemDef);
}

export { DUNGEON_QUEST_CATEGORIES, DUNGEON_QUEST_CATEGORY_LABELS, getDungeonQuestCategory };

// ============================================================================
// 6. DUNGEON RUN ROOM PROGRESSION & "KHÔ GÀ SHISA" SPECIAL SPAWN
// ============================================================================

export type DungeonRoomKind = "spawn" | "enemy" | "boss";
export type DungeonRunStatus = "active" | "cleared" | "failed";

export interface DungeonRoomEnemySpawn {
  defId: string;
  name: string;
  count: number;
  level: number;
  maxHp: number;
  atk: number;
  def: number;
  tx: number;
  ty: number;
}

export interface DungeonRoomStage {
  roomIndex: number;
  kind: DungeonRoomKind;
  templateId: string;
  name: string;
  widthTiles: number;
  heightTiles: number;
  obstacles: DungeonRoomObstacle[];
  enemySpawns: DungeonRoomEnemySpawn[];
  portalTx: number;
  portalTy: number;
  layoutSignature: string;
  unlocked: boolean;
  cleared: boolean;
  portalUnlocked: boolean;
}

export interface ShisaSpawnRecord {
  id: "kho_ga_shisa";
  name: "Khô Gà Shisa";
  x: number;
  y: number;
  roomIndex: number;
}

export interface CompleteRoomResult {
  roomIndex: number;
  roomKind: DungeonRoomKind;
  portalUnlocked: boolean;
  nextRoomIndex: number | null;
  shisaSpawn: ShisaSpawnRecord | null;
  runStatus: DungeonRunStatus;
}

export interface MemberDeathResult {
  memberId: string;
  teamLivesRemaining: number;
  runStatus: DungeonRunStatus;
  failed: boolean;
}

export interface DungeonRunOptions {
  runId?: string;
  dungeonId: string;
  difficulty: DifficultyId;
  hardcore?: boolean;
  seed?: number;
  privateInstanceId?: string | null;
  partyMembers?: readonly PartyMemberLevelInfo[];
  skipLevelCheck?: boolean;
  createdAt?: number;
  autoEnterFirstEnemyRoom?: boolean;
}

function createSeededRng(seed: number): () => number {
  let state = (seed | 0) ^ 0x9e3779b9;
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function transformObstacles(
  obstacles: readonly DungeonRoomObstacle[],
  widthTiles: number,
  heightTiles: number,
  variant: number
): DungeonRoomObstacle[] {
  const mirrorX = (variant & 1) === 1;
  const mirrorY = (variant & 2) === 2;
  return obstacles.map((obs) => ({
    ...obs,
    tx: mirrorX ? Math.max(2, widthTiles - obs.tx - obs.w) : obs.tx,
    ty: mirrorY ? Math.max(3, heightTiles - obs.ty - obs.h) : obs.ty,
  }));
}

function buildEnemySpawnEntry(
  defId: string,
  count: number,
  tx: number,
  ty: number,
  dungeonMinLv: number,
  diff: DifficultyDef,
  isBoss = false
): DungeonRoomEnemySpawn {
  const base = ENEMIES[defId];
  const baseLv = base?.level ?? dungeonMinLv;
  const targetLv = Math.max(dungeonMinLv, baseLv + diff.levelOffset);
  const lvScale = Math.max(0.85, 1 + Math.max(0, targetLv - baseLv) * 0.06);
  return {
    defId,
    name: base?.name ?? defId,
    count,
    level: targetLv,
    maxHp: Math.round((base?.maxHp ?? (isBoss ? 3000 : 180)) * lvScale * diff.hpMult),
    atk: Math.round((base?.atk ?? (isBoss ? 80 : 22)) * lvScale * diff.atkMult),
    def: Math.round((base?.def ?? (isBoss ? 22 : 6)) * lvScale * diff.defMult),
    tx,
    ty,
  };
}

export function generateDungeonRunRooms(
  dungeonId: string,
  difficulty: DifficultyId,
  seed = 1
): DungeonRoomStage[] {
  const def = getDungeonDef(dungeonId);
  if (!def) {
    throw new Error(`Unknown dungeonId: ${dungeonId}`);
  }
  const diff = DIFFICULTY_DEFS[difficulty];
  const dungeonMinLv = getDungeonMinLevel(dungeonId, difficulty);
  const enemyRoomCount = getDungeonEnemyRoomCount(dungeonId, difficulty);
  const rng = createSeededRng(seed);

  const stages: DungeonRoomStage[] = [];

  if (def.proceduralRooms) {
    const spawnTpl = DESERT_TEMPLE_SPAWN_TEMPLATE;
    stages.push({
      roomIndex: 0,
      kind: "spawn",
      templateId: spawnTpl.id,
      name: spawnTpl.name,
      widthTiles: spawnTpl.widthTiles,
      heightTiles: spawnTpl.heightTiles,
      obstacles: spawnTpl.obstacles.map((o) => ({ ...o })),
      enemySpawns: [],
      portalTx: spawnTpl.portalTx,
      portalTy: spawnTpl.portalTy,
      layoutSignature: `${spawnTpl.id}:fixed`,
      unlocked: true,
      cleared: true,
      portalUnlocked: true,
    });

    const pool = [...DESERT_TEMPLE_ENEMY_TEMPLATES];
    let lastTplId = "";
    for (let i = 1; i <= enemyRoomCount; i++) {
      const candidates = pool.filter((t) => t.id !== lastTplId);
      const tpl = candidates[Math.floor(rng() * candidates.length)] ?? pool[0]!;
      lastTplId = tpl.id;
      const variant = Math.floor(rng() * 4);
      const obstacles = transformObstacles(tpl.obstacles, tpl.widthTiles, tpl.heightTiles, variant);

      const waveCount = Math.min(tpl.spawnSlots.length, 3 + Math.floor(i / 2));
      const enemySpawns: DungeonRoomEnemySpawn[] = [];
      for (let s = 0; s < waveCount; s++) {
        const slot = tpl.spawnSlots[(s + variant) % tpl.spawnSlots.length]!;
        const useElite = s === 0 && i === enemyRoomCount && def.eliteEnemyPool.length > 0;
        const sourcePool = useElite ? def.eliteEnemyPool : def.enemyPool;
        const enemyId = sourcePool[Math.floor(rng() * sourcePool.length)]!;
        enemySpawns.push(
          buildEnemySpawnEntry(
            enemyId,
            useElite ? 1 : 2,
            slot.tx,
            slot.ty,
            dungeonMinLv,
            diff,
            false
          )
        );
      }

      const enemySig = enemySpawns.map((e) => `${e.defId}@${e.tx},${e.ty}`).join("|");
      stages.push({
        roomIndex: i,
        kind: "enemy",
        templateId: tpl.id,
        name: `${tpl.name} (${i}/${enemyRoomCount})`,
        widthTiles: tpl.widthTiles,
        heightTiles: tpl.heightTiles,
        obstacles,
        enemySpawns,
        portalTx: tpl.portalTx,
        portalTy: tpl.portalTy,
        layoutSignature: `${tpl.id}:v${variant}:${enemySig}`,
        unlocked: i === 1,
        cleared: false,
        portalUnlocked: false,
      });
    }

    const bossTpl = DESERT_TEMPLE_BOSS_TEMPLATE;
    const bossSlot = bossTpl.spawnSlots[0] ?? { tx: 15, ty: 9 };
    const bossSpawn = buildEnemySpawnEntry(
      def.bossId,
      1,
      bossSlot.tx,
      bossSlot.ty,
      dungeonMinLv,
      diff,
      true
    );
    stages.push({
      roomIndex: enemyRoomCount + 1,
      kind: "boss",
      templateId: bossTpl.id,
      name: bossTpl.name,
      widthTiles: bossTpl.widthTiles,
      heightTiles: bossTpl.heightTiles,
      obstacles: bossTpl.obstacles.map((o) => ({ ...o })),
      enemySpawns: [bossSpawn],
      portalTx: bossTpl.portalTx,
      portalTy: bossTpl.portalTy,
      layoutSignature: `${bossTpl.id}:fixed:${def.bossId}`,
      unlocked: false,
      cleared: false,
      portalUnlocked: false,
    });
    return stages;
  }

  // Fixed set-layout dungeon: deterministic across ALL seeds!
  const templates = def.roomTemplates;
  const totalCount = def.fixedRoomCount ?? templates.length;
  for (let i = 0; i < totalCount; i++) {
    const tpl = templates[Math.min(i, templates.length - 1)]!;
    const kind: DungeonRoomKind = i === 0 ? "spawn" : i === totalCount - 1 ? "boss" : "enemy";
    const enemySpawns: DungeonRoomEnemySpawn[] = [];

    if (kind === "enemy") {
      const slots = tpl.spawnSlots;
      for (let s = 0; s < slots.length; s++) {
        const slot = slots[s]!;
        const useElite = s === 0 && i === totalCount - 2 && def.eliteEnemyPool.length > 0;
        const sourcePool = useElite ? def.eliteEnemyPool : def.enemyPool;
        const enemyId = sourcePool[(i + s) % sourcePool.length]!;
        enemySpawns.push(
          buildEnemySpawnEntry(enemyId, useElite ? 1 : 2, slot.tx, slot.ty, dungeonMinLv, diff, false)
        );
      }
    } else if (kind === "boss") {
      const bossSlot = tpl.spawnSlots[0] ?? { tx: 14, ty: 8 };
      enemySpawns.push(
        buildEnemySpawnEntry(def.bossId, 1, bossSlot.tx, bossSlot.ty, dungeonMinLv, diff, true)
      );
    }

    const enemySig = enemySpawns.map((e) => `${e.defId}@${e.tx},${e.ty}`).join("|");
    stages.push({
      roomIndex: i,
      kind,
      templateId: tpl.id,
      name: tpl.name,
      widthTiles: tpl.widthTiles,
      heightTiles: tpl.heightTiles,
      obstacles: tpl.obstacles.map((o) => ({ ...o })),
      enemySpawns,
      portalTx: tpl.portalTx,
      portalTy: tpl.portalTy,
      layoutSignature: `${tpl.id}:fixed:${enemySig}`,
      unlocked: i <= 1,
      cleared: kind === "spawn",
      portalUnlocked: kind === "spawn",
    });
  }

  return stages;
}

let runSeq = 1;

export class DungeonRunController {
  readonly runId: string;
  readonly dungeonId: DungeonId;
  readonly difficulty: DifficultyId;
  readonly hardcore: boolean;
  readonly seed: number;
  readonly privateInstanceId: string | null;
  readonly rooms: DungeonRoomStage[];
  readonly initialTeamLives: number;
  readonly partyMemberIds: string[];
  readonly createdAt: number;

  currentRoomIndex: number;
  shisaSpawnedThisRun = false;
  shisaSpawn: ShisaSpawnRecord | null = null;
  teamLivesRemaining: number;
  status: DungeonRunStatus = "active";
  deathLog: { memberId: string; roomIndex: number; at: number }[] = [];
  completedAt: number | null = null;

  constructor(options: DungeonRunOptions) {
    const def = getDungeonDef(options.dungeonId);
    if (!def) {
      throw new Error(`Invalid dungeonId: ${options.dungeonId}`);
    }
    if (options.partyMembers && options.partyMembers.length > 0 && !options.skipLevelCheck) {
      const check = canPartyEnterDungeon(options.partyMembers, def.id, options.difficulty);
      if (!check.allowed) {
        throw new Error(check.reason ?? "Party members do not meet dungeon level requirements.");
      }
    }

    const now = options.createdAt ?? Date.now();
    this.runId = options.runId ?? `drun_${now.toString(36)}_${runSeq++}`;
    this.dungeonId = def.id;
    this.difficulty = options.difficulty;
    this.hardcore = Boolean(options.hardcore);
    this.seed = options.seed ?? Math.max(1, (now ^ (runSeq * 7919)) >>> 0);
    this.privateInstanceId = options.privateInstanceId ?? null;
    this.rooms = generateDungeonRunRooms(this.dungeonId, this.difficulty, this.seed);
    this.initialTeamLives = getInitialTeamLives(this.hardcore);
    this.teamLivesRemaining = this.initialTeamLives;
    this.partyMemberIds = options.partyMembers?.map((m) => m.id) ?? [];
    this.createdAt = now;
    this.currentRoomIndex = options.autoEnterFirstEnemyRoom && this.rooms.length > 1 ? 1 : 0;
  }

  getCurrentRoom(): DungeonRoomStage {
    return this.rooms[this.currentRoomIndex]!;
  }

  enterRoom(roomIndex: number): { ok: boolean; room?: DungeonRoomStage; reason?: string } {
    if (this.status !== "active") {
      return { ok: false, reason: `Hầm ngục đã kết thúc (${this.status}).` };
    }
    const target = this.rooms[roomIndex];
    if (!target) {
      return { ok: false, reason: "Phòng không tồn tại." };
    }
    if (!target.unlocked) {
      return { ok: false, reason: "Phòng này chưa được mở khóa. Hãy hạ toàn bộ quái phòng trước!" };
    }
    this.currentRoomIndex = roomIndex;
    return { ok: true, room: target };
  }

  advanceToNextRoom(): { ok: boolean; room?: DungeonRoomStage; reason?: string } {
    return this.enterRoom(this.currentRoomIndex + 1);
  }

  completeCurrentRoom(
    lastMobPos: { x: number; y: number },
    rng: () => number = Math.random
  ): CompleteRoomResult {
    const room = this.rooms[this.currentRoomIndex]!;
    if (this.status !== "active") {
      return {
        roomIndex: this.currentRoomIndex,
        roomKind: room.kind,
        portalUnlocked: room.portalUnlocked,
        nextRoomIndex: null,
        shisaSpawn: null,
        runStatus: this.status,
      };
    }

    const clearedRoomIndex = room.roomIndex;
    room.cleared = true;
    room.portalUnlocked = true;

    let shisaSpawn: ShisaSpawnRecord | null = null;
    if (room.kind === "enemy" && !this.shisaSpawnedThisRun) {
      if (rng() < KHO_GA_SHISA_SPAWN_CHANCE) {
        this.shisaSpawnedThisRun = true;
        shisaSpawn = {
          id: "kho_ga_shisa",
          name: "Khô Gà Shisa",
          x: lastMobPos.x,
          y: lastMobPos.y,
          roomIndex: clearedRoomIndex,
        };
        this.shisaSpawn = shisaSpawn;
      }
    }

    let nextRoomIndex: number | null = null;
    if (clearedRoomIndex + 1 < this.rooms.length) {
      nextRoomIndex = clearedRoomIndex + 1;
      this.rooms[nextRoomIndex]!.unlocked = true;
      this.currentRoomIndex = nextRoomIndex;
    } else if (room.kind === "boss") {
      this.status = "cleared";
      this.completedAt = Date.now();
    }

    return {
      roomIndex: clearedRoomIndex,
      roomKind: room.kind,
      portalUnlocked: true,
      nextRoomIndex,
      shisaSpawn,
      runStatus: this.status,
    };
  }

  recordMemberDeath(memberId: string): MemberDeathResult {
    if (this.status !== "active") {
      return {
        memberId,
        teamLivesRemaining: this.teamLivesRemaining,
        runStatus: this.status,
        failed: this.status === "failed",
      };
    }

    this.teamLivesRemaining = Math.max(0, this.teamLivesRemaining - 1);
    this.deathLog.push({
      memberId,
      roomIndex: this.currentRoomIndex,
      at: Date.now(),
    });

    if (this.hardcore || this.teamLivesRemaining <= 0) {
      this.teamLivesRemaining = 0;
      this.status = "failed";
      this.completedAt = Date.now();
    }

    return {
      memberId,
      teamLivesRemaining: this.teamLivesRemaining,
      runStatus: this.status,
      failed: this.status === "failed",
    };
  }

  getMapRef(): (typeof MAP_CATALOG)[MapId] {
    const def = DUNGEON_DEFS[this.dungeonId];
    return MAP_CATALOG[def.mapId];
  }
}
