import type { BiomeId } from "./types";

export type TrialMode = "survive" | "kills" | "reactions" | "boss";

export interface TrialShrineDef {
  id: string;
  title: string;
  biome: BiomeId;
  tx: number;
  ty: number;
  mode: TrialMode;
  durationSec: number;
  target: number;
  description: string;
  rewardGold: number;
  rewardXp: number;
}

export interface CosmeticTitleDef {
  id: string;
  label: string;
  requirement: string;
  waypoints?: number;
  reactions?: number;
  bosses?: number;
  trials?: number;
}

export interface CosmeticAuraDef {
  id: string;
  label: string;
  color: string | null;
  requirement: string;
  trials?: number;
  postgame?: boolean;
}

export const TRIAL_SHRINES: TrialShrineDef[] = [
  {
    id: "trial_meadow",
    title: "Bệ Thử Thách Gió Xám",
    biome: "meadow",
    tx: 52,
    ty: 70,
    mode: "survive",
    durationSec: 35,
    target: 0,
    description: "Sống sót 35 giây và đừng để mất HP.",
    rewardGold: 120,
    rewardXp: 180,
  },
  {
    id: "trial_quartz",
    title: "Bệ Thử Thách Pha Lê",
    biome: "quartz",
    tx: 116,
    ty: 76,
    mode: "kills",
    durationSec: 40,
    target: 5,
    description: "Hạ 5 kẻ địch trong 40 giây.",
    rewardGold: 180,
    rewardXp: 260,
  },
  {
    id: "trial_amber",
    title: "Bệ Thử Thách Hổ Phách",
    biome: "amber",
    tx: 42,
    ty: 120,
    mode: "reactions",
    durationSec: 45,
    target: 4,
    description: "Kích hoạt 4 phản ứng nguyên tố trong 45 giây.",
    rewardGold: 220,
    rewardXp: 320,
  },
  {
    id: "trial_eraser_echo",
    title: "Tàn Ảnh Thực Thể Xóa Sắc",
    biome: "ruins",
    tx: 138,
    ty: 138,
    mode: "boss",
    durationSec: 60,
    target: 1,
    description: "Đánh bại một Boss trong 60 giây.",
    rewardGold: 500,
    rewardXp: 1200,
  },
];

export const CHRONICLE_ENTRIES = [
  {
    id: "first_waypoint",
    title: "Ánh Đèn Biết Đường",
    text: "Trụ Sắc Màu đầu tiên sáng lên. Bản đồ thôi giả vờ rằng mọi con đường đều giống nhau.",
  },
  {
    id: "first_reaction",
    title: "Thí Nghiệm Có Chủ Ý",
    text: "Hai nguyên tố va vào nhau và tạo thành phản ứng. Kael ghi vào sổ: “Lần này chắc chắn là có tính toán.”",
  },
  {
    id: "first_lore",
    title: "Đọc Hướng Dẫn Sau Khi Bấm F",
    text: "Bạn giải mã một Bia Ký. Những viên đá cổ đại rất vui vì cuối cùng cũng có người đọc chữ nhỏ.",
  },
  {
    id: "missed_interaction",
    title: "Không Khí Không Nhận Nhiệm Vụ",
    text: "Bạn nhấn [F] vào khoảng không. Khoảng không lịch sự từ chối và không trao vật phẩm.",
  },
  {
    id: "first_fall",
    title: "Một Bước Chân Quá Tự Tin",
    text: "Bạn gục xuống. Biên niên sử ghi nguyên nhân là “đứng sai chỗ với sự tự tin đáng nể”.",
  },
  {
    id: "first_trial",
    title: "Bệ Đá Đã Thấy Tất Cả",
    text: "Bạn vượt qua một thử thách. Bệ đá không vỗ tay, nhưng phần thưởng của nó có thể thay lời.",
  },
] as const;

export const COSMETIC_TITLES: readonly CosmeticTitleDef[] = [
  { id: "wanderer", label: "Lữ Khách", requirement: "Luôn mở khóa" },
  { id: "trailblazer", label: "Kẻ Mở Đường", requirement: "Đánh thức 3 Trụ Sắc Màu", waypoints: 3 },
  { id: "conductor", label: "Nhạc Trưởng Nguyên Tố", requirement: "Kích hoạt 6 phản ứng", reactions: 6 },
  { id: "boss_breaker", label: "Kẻ Phá Ấn", requirement: "Đánh bại 4 Boss", bosses: 4 },
  { id: "trial_champion", label: "Nhà Vô Địch Thử Thách", requirement: "Vượt qua 3 thử thách", trials: 3 },
];

export const COSMETIC_AURAS: readonly CosmeticAuraDef[] = [
  { id: "none", label: "Không hào quang", color: null, requirement: "Luôn mở khóa", trials: 0 },
  { id: "prism", label: "Quầng Lăng Kính", color: "#5ef2ff", requirement: "Vượt qua 1 thử thách", trials: 1 },
  { id: "ember", label: "Tàn Lửa", color: "#ff8844", requirement: "Vượt qua 2 thử thách", trials: 2 },
  { id: "void", label: "Vết Nứt Hư Vô", color: "#c266ff", requirement: "Mở khóa Bệ Tàn Ảnh", postgame: true },
];

export function getMicroGoal(progress: {
  waypoints: number;
  reactions: number;
  bosses: number;
  trials: number;
  totalWaypoints: number;
}): { text: string; current: number; target: number } {
  if (progress.waypoints < 3) {
    return { text: "Đánh thức Trụ Sắc Màu", current: progress.waypoints, target: 3 };
  }
  if (progress.reactions < 6) {
    return { text: "Khám phá phản ứng nguyên tố", current: progress.reactions, target: 6 };
  }
  if (progress.bosses < 4) {
    return { text: "Phá ấn các thủ lĩnh", current: progress.bosses, target: 4 };
  }
  if (progress.trials < 3) {
    return { text: "Thử sức tại các bệ thử thách", current: progress.trials, target: 3 };
  }
  return {
    text: "Khôi phục những Trụ Sắc Màu còn lại",
    current: progress.waypoints,
    target: progress.totalWaypoints,
  };
}
