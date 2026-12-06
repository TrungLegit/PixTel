import { isProfanePlayerName } from "../utils/playerName";

export type ProfileAvatarId =
  | "auto"
  | "avr_knight"
  | "avr_mage"
  | "avr_rogue"
  | "avr_tinker"
  | "avr_ranger"
  | "avr_forge_hammer"
  | "avr_campfire"
  | "avr_lucky_clover"
  | "avr_music_bards"
  | "avr_derp_slime"
  | "avr_teacup"
  | "avr_prism_cat"
  | "avr_owl_scholar"
  | "avr_halo_wing"
  | "avr_boss_crown";

export type ProfileBannerId =
  | "theme_bronze"
  | "theme_prism"
  | "theme_gold_forge"
  | "theme_eclipse"
  | "theme_sakura_night"
  | "theme_cyber_aurora";

export type NameplateFxId =
  | "classic"
  | "emerald_wind"
  | "chroma_wave"
  | "frost_crystal"
  | "solar_forge"
  | "glitch_neon"
  | "void_eclipse"
  | "crimson_monarch";

export type TrailFxId =
  | "none"
  | "prism_shimmer"
  | "prism_ribbon"
  | "afterimage_mirage"
  | "starlight_notes"
  | "magma_footprints"
  | "sakura_petals"
  | "pixel_lightning"
  | "void_butterflies";

export type FinisherFxId =
  | "none"
  | "crest_prism_firework"
  | "crest_guardian_halo"
  | "crest_solar_sword";

export type AchievementCategory = "mastery" | "alchemy" | "coop" | "quirky";

export interface PlayerProfileCustomization {
  avatarId: ProfileAvatarId;
  tagname: string;
  aboutMe: string;
  bannerId: ProfileBannerId;
  nameplateFx: NameplateFxId;
  trailFx: TrailFxId;
  finisherFx: FinisherFxId;
  pinnedAchievements: string[];
  showOwnOverheadName: boolean;
}

export const MAX_PROFILE_TAGNAME_LENGTH = 16;
export const MAX_PROFILE_ABOUT_ME_LENGTH = 120;
export const MAX_PINNED_ACHIEVEMENTS = 3;

export const DEFAULT_PLAYER_PROFILE: Readonly<PlayerProfileCustomization> = Object.freeze({
  avatarId: "auto",
  tagname: "",
  aboutMe: "",
  bannerId: "theme_bronze",
  nameplateFx: "classic",
  trailFx: "none",
  finisherFx: "none",
  pinnedAchievements: [],
  showOwnOverheadName: false,
});

export interface ProfileAvatarDef {
  id: ProfileAvatarId;
  name: string;
  subtitle: string;
  accent: string;
  requiredAchievementId?: string;
}

export interface ProfileBannerDef {
  id: ProfileBannerId;
  name: string;
  gradientCss: string;
  borderColor: string;
  accentColor: string;
  requiredAchievementId?: string;
}

export interface NameplateFxDef {
  id: NameplateFxId;
  name: string;
  shortDesc: string;
  previewColor: string;
  badgeIcon: string;
  requiredAchievementId?: string;
}

export interface TrailFxDef {
  id: TrailFxId;
  name: string;
  shortDesc: string;
  previewColors: readonly string[];
  badgeIcon: string;
  requiredAchievementId?: string;
}

export interface FinisherFxDef {
  id: FinisherFxId;
  name: string;
  shortDesc: string;
  accentColor: string;
  badgeIcon: string;
  requiredAchievementId?: string;
}

export interface AchievementEvalContext {
  level: number;
  kills: number;
  bossesDefeated: number;
  chestsOpened: number;
  reactionsTriggered: number;
  colorWaypoints: number;
  discoveredLore: number;
  chronicleCount: number;
  completedTrials: number;
  visitedMapsCount: number;
  counters: Readonly<Record<string, number>>;
  unlockedCountSoFar?: number;
  honorPointsSoFar?: number;
}

export interface AchievementDef {
  id: string;
  category: AchievementCategory;
  icon: string;
  title: string;
  subtitle: string;
  howToUnlock: string;
  secret?: boolean;
  secretHint?: string;
  honorPoints: number;
  rewardSummary: string;
  evaluate: (ctx: AchievementEvalContext) => { current: number; target: number };
}

export const ACHIEVEMENT_CATEGORIES: readonly {
  id: "all" | AchievementCategory;
  label: string;
  icon: string;
  accent: string;
}[] = [
  { id: "all", label: "Tất Cả Ấn Ký", icon: "✦", accent: "#ffd875" },
  { id: "mastery", label: "Kỹ Nghệ & Sinh Tử", icon: "⚔", accent: "#ff7868" },
  { id: "alchemy", label: "Sắc Màu & Lữ Hành", icon: "🌈", accent: "#5ef2ff" },
  { id: "coop", label: "Huynh Đệ Co-op", icon: "🤝", accent: "#44ee88" },
  { id: "quirky", label: "Dị Nhân Bí Ẩn", icon: "🎭", accent: "#d580ff" },
];

export const PROFILE_AVATARS: readonly ProfileAvatarDef[] = [
  {
    id: "auto",
    name: "Chân Dung Trang Bị",
    subtitle: "Tự động vẽ nhân vật & giáp đang mặc",
    accent: "#ffd875",
  },
  {
    id: "avr_knight",
    name: "Khiên Thánh Lăng Kính",
    subtitle: "Ấn hiệu Hiệp Sĩ tiền phong",
    accent: "#5ec8ff",
  },
  {
    id: "avr_mage",
    name: "Đá Phù Thủy Thất Sắc",
    subtitle: "Ấn hiệu Pháp Sư nguyên tố",
    accent: "#c97bff",
  },
  {
    id: "avr_rogue",
    name: "Song Đao Ám Ảnh",
    subtitle: "Ấn hiệu Sát Thủ tốc biến",
    accent: "#52f296",
  },
  {
    id: "avr_tinker",
    name: "Lõi Bánh Răng Quang Cơ",
    subtitle: "Ấn hiệu Kỹ Sư máy móc",
    accent: "#ffb84d",
  },
  {
    id: "avr_ranger",
    name: "Tên Gió Tinh Linh",
    subtitle: "Ấn hiệu Xạ Thủ bách phát",
    accent: "#7cf5c5",
  },
  {
    id: "avr_forge_hammer",
    name: "Búa Đỏ Lò Kael",
    subtitle: "Dành cho tín đồ đập đồ +10",
    accent: "#ff7a45",
  },
  {
    id: "avr_campfire",
    name: "Đốm Lửa Trại Đêm",
    subtitle: "Chậm lại một nhịp giữa Aethel-16",
    accent: "#ff9f43",
  },
  {
    id: "avr_lucky_clover",
    name: "Cỏ Bốn Lá Cầu May",
    subtitle: "Tăng độ tự tin trước khi mở Gacha",
    accent: "#4be884",
  },
  {
    id: "avr_music_bards",
    name: "Đàn Hạc Du Ca",
    subtitle: "Lữ khách yêu giai điệu 16-bit",
    accent: "#ff78c4",
  },
  {
    id: "avr_prism_cat",
    name: "Mèo Lăng Kính Đeo Kính",
    subtitle: "Mở từ Thành Tựu «Tuyên Ngôn Cá Tính»",
    accent: "#6be8ff",
    requiredAchievementId: "ach_fashion_manifesto",
  },
  {
    id: "avr_derp_slime",
    name: "Slime Ngơ Ngác (o_O)",
    subtitle: "Mở từ Thành Tựu Bí Mật «Bắt Gió Giữa Trời»",
    accent: "#5cf2c7",
    requiredAchievementId: "ach_air_grabber",
  },
  {
    id: "avr_teacup",
    name: "Tách Trà Bình Thản",
    subtitle: "Mở từ Thành Tựu Bí Mật «Đi Chợ Khi Cháy Túi»",
    accent: "#ffd166",
    requiredAchievementId: "ach_broke_window_shopper",
  },
  {
    id: "avr_owl_scholar",
    name: "Cú Đêm Cổ Ngữ",
    subtitle: "Mở từ Thành Tựu «Học Giả Thức Khuya»",
    accent: "#a98bff",
    requiredAchievementId: "ach_lore_chronicler",
  },
  {
    id: "avr_halo_wing",
    name: "Đôi Cánh Hộ Vệ",
    subtitle: "Mở từ Thành Tựu Co-op «Thiên Thần Hộ Mệnh»",
    accent: "#fff099",
    requiredAchievementId: "ach_guardian_angel",
  },
  {
    id: "avr_boss_crown",
    name: "Vương Miện Phá Ấn",
    subtitle: "Mở từ Thành Tựu «Kẻ Bẻ Gãy Phong Ấn»",
    accent: "#ff5c77",
    requiredAchievementId: "ach_boss_slayer",
  },
];

export const PROFILE_BANNERS: readonly ProfileBannerDef[] = [
  {
    id: "theme_bronze",
    name: "Đồng Khắc Cổ Điển",
    gradientCss: "linear-gradient(135deg, #281d15 0%, #15101c 55%, #2b1f14 100%)",
    borderColor: "#c89b4f",
    accentColor: "#ffd875",
  },
  {
    id: "theme_cyber_aurora",
    name: "Cực Quang Tinh Vân",
    gradientCss: "linear-gradient(135deg, #10263b 0%, #151a30 50%, #163832 100%)",
    borderColor: "#5ef2ff",
    accentColor: "#7cf5ff",
  },
  {
    id: "theme_prism",
    name: "Lăng Kính Thất Sắc",
    gradientCss: "linear-gradient(135deg, #2d183e 0%, #162942 50%, #1d382c 100%)",
    borderColor: "#ff85d8",
    accentColor: "#ffe066",
    requiredAchievementId: "ach_fashion_manifesto",
  },
  {
    id: "theme_gold_forge",
    name: "Hoàng Kim Huynh Đệ",
    gradientCss: "linear-gradient(135deg, #3a2410 0%, #24160d 55%, #442c12 100%)",
    borderColor: "#ffb74d",
    accentColor: "#ffe082",
    requiredAchievementId: "ach_generous_soul",
  },
  {
    id: "theme_sakura_night",
    name: "Đêm Hội Hoa Đăng",
    gradientCss: "linear-gradient(135deg, #34162b 0%, #1d1328 55%, #2e1b36 100%)",
    borderColor: "#ff8ac6",
    accentColor: "#ffb8df",
    requiredAchievementId: "ach_puzzle_synapse",
  },
  {
    id: "theme_eclipse",
    name: "Nhật Thực Hư Không",
    gradientCss: "linear-gradient(135deg, #1c102b 0%, #0d0a16 55%, #2e1124 100%)",
    borderColor: "#b56bff",
    accentColor: "#ff6e96",
    requiredAchievementId: "ach_boss_slayer",
  },
];

export const NAMEPLATE_FX_CATALOG: readonly NameplateFxDef[] = [
  {
    id: "classic",
    name: "Cổ Điển Sắc Nét",
    shortDesc: "Bảng tên pixel viền tối rõ nét theo màu hệ phái",
    previewColor: "#e6edf7",
    badgeIcon: "▪",
  },
  {
    id: "emerald_wind",
    name: "Gió Ngọc Lục Bảo",
    shortDesc: "Viền lục bảo tươi mát kèm lá sáng bay lượn quanh tên (Mở sẵn)",
    previewColor: "#52f296",
    badgeIcon: "🍃",
  },
  {
    id: "chroma_wave",
    name: "Sóng Quang Phổ 7 Sắc",
    shortDesc: "Từng ký tự tên chuyển dải màu cầu vồng lấp lánh thời gian thực",
    previewColor: "#ff7be5",
    badgeIcon: "🌈",
    requiredAchievementId: "ach_color_awakener",
  },
  {
    id: "frost_crystal",
    name: "Tinh Thể Băng Tuyết",
    shortDesc: "Khung băng lam trong trẻo điểm hoa tuyết 4 cánh lấp lánh",
    previewColor: "#6be8ff",
    badgeIcon: "❄",
    requiredAchievementId: "ach_overclock_alchemist",
  },
  {
    id: "solar_forge",
    name: "Lửa Rèn Hoàng Kim",
    shortDesc: "Khung vàng nung chảy rực sáng cùng tàn lửa bay lên trên đầu",
    previewColor: "#ffb347",
    badgeIcon: "🔥",
    requiredAchievementId: "ach_anvil_gambler",
  },
  {
    id: "glitch_neon",
    name: "Nhiễu Sóng Cyber Neon",
    shortDesc: "Viền kép Cyan/Magenta tách sắc 16-bit cực nổi giữa đám đông",
    previewColor: "#00f5d4",
    badgeIcon: "⚡",
    requiredAchievementId: "ach_signal_maestro",
  },
  {
    id: "void_eclipse",
    name: "Nhật Thực Ám Tinh",
    shortDesc: "Hào quang tím hư không cùng hạt tinh tú xoay quanh bảng tên",
    previewColor: "#c77dff",
    badgeIcon: "🌑",
    requiredAchievementId: "ach_void_walker",
  },
  {
    id: "crimson_monarch",
    name: "Đế Vương Huyết Ấn",
    shortDesc: "Khung đỏ hoàng gia đính ngọc vàng vinh danh chiến thần sinh tử",
    previewColor: "#ff5268",
    badgeIcon: "👑",
    requiredAchievementId: "ach_clutch_heart",
  },
];

export const TRAIL_FX_CATALOG: readonly TrailFxDef[] = [
  {
    id: "none",
    name: "Không Dùng Vệt Chạy",
    shortDesc: "Giữ bước chân mặc định gọn gàng",
    previewColors: ["#64748b"],
    badgeIcon: "○",
  },
  {
    id: "prism_shimmer",
    name: "Bụi Sao Lăng Kính",
    shortDesc: "Hạt bụi pha lê 4 cánh lấp lánh nhẹ dưới gót chân (Mở sẵn)",
    previewColors: ["#5ef2ff", "#ffe066", "#ff85d8"],
    badgeIcon: "✦",
  },
  {
    id: "prism_ribbon",
    name: "Dải Lụa Cầu Vồng 7 Sắc",
    shortDesc: "Dải lụa màu quang phổ uốn lượn mềm mại phía sau mỗi bước chạy!",
    previewColors: ["#ff595e", "#ffca3a", "#8ac926", "#1982c4", "#b56bff"],
    badgeIcon: "🌈",
    requiredAchievementId: "ach_fashion_manifesto",
  },
  {
    id: "afterimage_mirage",
    name: "Tàn Ảnh Tốc Biến",
    shortDesc: "Để lại chuỗi bóng mờ 16-bit xanh ngọc như cao thủ khinh công",
    previewColors: ["#38f8ff", "#5b8cff", "#a855f7"],
    badgeIcon: "💨",
    requiredAchievementId: "ach_phantom_dasher",
  },
  {
    id: "starlight_notes",
    name: "Khúc Nhạc Sao Băng",
    shortDesc: "Nốt nhạc pixel ♪ ♫ và bụi sao vàng nhảy múa theo nhịp bước",
    previewColors: ["#ffe066", "#ff85d8", "#7cf5ff"],
    badgeIcon: "♪",
    requiredAchievementId: "ach_signal_maestro",
  },
  {
    id: "magma_footprints",
    name: "Dấu Chân Dung Nham",
    shortDesc: "Vết chân lửa nóng đỏ hằn trên mặt đất kèm tàn khói ấm",
    previewColors: ["#ff5400", "#ff9e00", "#ffe066"],
    badgeIcon: "🔥",
    requiredAchievementId: "ach_anvil_gambler",
  },
  {
    id: "sakura_petals",
    name: "Cánh Hoa Anh Đào",
    shortDesc: "Cánh hoa hồng phấn chao nghiêng trong gió sau lưng lữ khách",
    previewColors: ["#ff85c0", "#ffc2e2", "#fff0f6"],
    badgeIcon: "🌸",
    requiredAchievementId: "ach_lore_chronicler",
  },
  {
    id: "pixel_lightning",
    name: "Tia Chớp Điện Quang",
    shortDesc: "Mạch sét zig-zag nối liền các bước chạy tốc độ cao",
    previewColors: ["#5ef2ff", "#ffffff", "#ffe066"],
    badgeIcon: "⚡",
    requiredAchievementId: "ach_overclock_alchemist",
  },
  {
    id: "void_butterflies",
    name: "Đàn Bướm Hư Không",
    shortDesc: "Những cánh bướm tím phát sáng vỗ cánh bay lên từ bước chân",
    previewColors: ["#c77dff", "#7b2cbf", "#ff70a6"],
    badgeIcon: "🦋",
    requiredAchievementId: "ach_void_walker",
  },
];

export const FINISHER_FX_CATALOG: readonly FinisherFxDef[] = [
  {
    id: "none",
    name: "Không Dùng Ấn Hiệu Nổ",
    shortDesc: "Tắt pháo sáng vinh danh khi vào phòng / cứu bồ / hạ Boss",
    accentColor: "#64748b",
    badgeIcon: "○",
  },
  {
    id: "crest_prism_firework",
    name: "Pháo Hoa Khế Ước",
    shortDesc: "Bung pháo hoa thất sắc khi vào phòng Co-op, đạt Thành Tựu & hạ Boss",
    accentColor: "#5ef2ff",
    badgeIcon: "🎆",
    requiredAchievementId: "ach_coop_pact",
  },
  {
    id: "crest_guardian_halo",
    name: "Thánh Quang Cứu Rỗi",
    shortDesc: "Vòng thánh quang vàng ngọc bừng sáng khi cứu dậy đồng đội & mở ấn ký",
    accentColor: "#ffe066",
    badgeIcon: "🪽",
    requiredAchievementId: "ach_guardian_angel",
  },
  {
    id: "crest_solar_sword",
    name: "Thánh Kiếm Nhật Thực",
    shortDesc: " Cột sáng huyết kim giáng xuống vinh danh khoảnh khắc hạ Boss",
    accentColor: "#ff5c77",
    badgeIcon: "⚔",
    requiredAchievementId: "ach_clutch_heart",
  },
];

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // ── I. MASTERY & CLUTCH ───────────────────────────────────────────
  {
    id: "ach_first_spark",
    category: "mastery",
    icon: "⚡",
    title: "Nhịp Tim Just-Charge",
    subtitle: "Không vội bấm loạn — chờ đúng nhịp lóe vàng mới tung đòn!",
    howToUnlock: "Tung 3 đòn Tụ Lực chuẩn khung vàng (Just-Charge).",
    honorPoints: 15,
    rewardSummary: "+15 ★ Vinh Danh",
    evaluate: (ctx) => ({
      current: Math.min(3, ctx.counters.justCharges ?? 0),
      target: 3,
    }),
  },
  {
    id: "ach_clutch_heart",
    category: "mastery",
    icon: "❤️‍🔥",
    title: "Tim Đập Chân Run",
    subtitle: "Một giọt máu cuối cùng vẫn đủ lật ngược thế cờ.",
    howToUnlock: "Hạ gục kẻ địch khi máu bản thân đang dưới 15%.",
    honorPoints: 35,
    rewardSummary: "Bảng tên «Đế Vương Huyết Ấn» + Ấn nổ «Thánh Kiếm Nhật Thực»",
    evaluate: (ctx) => ({
      current: Math.min(1, ctx.counters.clutchLowHpKills ?? 0),
      target: 1,
    }),
  },
  {
    id: "ach_phantom_dasher",
    category: "mastery",
    icon: "💨",
    title: "Bóng Ma Lướt Gió",
    subtitle: "Kẻ địch chỉ kịp chém vào tàn ảnh bạn để lại.",
    howToUnlock: "Thực hiện 20 cú Lướt [Space] trên hành trình.",
    honorPoints: 20,
    rewardSummary: "Vệt chạy «Tàn Ảnh Tốc Biến»",
    evaluate: (ctx) => ({
      current: Math.min(20, ctx.counters.dashesUsed ?? 0),
      target: 20,
    }),
  },
  {
    id: "ach_overclock_alchemist",
    category: "mastery",
    icon: "🧪",
    title: "Nhạc Trưởng Nguyên Tố",
    subtitle: " Biến chiến trường thành bản giao hưởng của phản ứng sắc màu.",
    howToUnlock: "Kích hoạt 12 Phản Ứng Nguyên Tố.",
    honorPoints: 25,
    rewardSummary: "Bảng tên «Tinh Thể Băng Tuyết» + Vệt chạy «Tia Chớp Điện Quang»",
    evaluate: (ctx) => ({
      current: Math.min(12, ctx.reactionsTriggered),
      target: 12,
    }),
  },
  {
    id: "ach_boss_slayer",
    category: "mastery",
    icon: "👑",
    title: "Kẻ Bẻ Gãy Phong Ấn",
    subtitle: "Lãnh địa khóa kín không giam nổi bước chân người can đảm.",
    howToUnlock: "Đánh bại ít nhất 1 Thủ Lĩnh (Boss) bất kỳ.",
    honorPoints: 40,
    rewardSummary: "Avatar «Vương Miện Phá Ấn» + Phông nền «Nhật Thực Hư Không»",
    evaluate: (ctx) => ({
      current: Math.min(1, ctx.bossesDefeated),
      target: 1,
    }),
  },

  // ── II. ALCHEMY, EXPLORATION & IDENTITY ───────────────────────────
  {
    id: "ach_fashion_manifesto",
    category: "alchemy",
    icon: "🪪",
    title: "Tuyên Ngôn Cá Tính",
    subtitle: "Ra đường săn Boss có thể thiếu máu, nhưng danh thiếp phải chất!",
    howToUnlock: "Cập nhật Hồ Sơ [C]: đặt #Tagname hoặc giới thiệu About Me của riêng bạn.",
    honorPoints: 15,
    rewardSummary: "Vệt chạy «Dải Lụa Cầu Vồng 7 Sắc» + Avatar «Mèo Lăng Kính» + Nền «Lăng Kính»",
    evaluate: (ctx) => ({
      current: Math.min(1, ctx.counters.profileCustomized ?? 0),
      target: 1,
    }),
  },
  {
    id: "ach_color_awakener",
    category: "alchemy",
    icon: "🌈",
    title: "Người Đánh Thức Sắc Màu",
    subtitle: "Mỗi trụ sáng lên là một mảng trời 16-bit tìm lại linh hồn.",
    howToUnlock: "Khơi sáng ít nhất 2 Trụ Sắc Màu trên thế giới.",
    honorPoints: 25,
    rewardSummary: "Bảng tên «Sóng Quang Phổ 7 Sắc»",
    evaluate: (ctx) => ({
      current: Math.min(2, ctx.colorWaypoints),
      target: 2,
    }),
  },
  {
    id: "ach_anvil_gambler",
    category: "alchemy",
    icon: "🔨",
    title: "Đánh Cược Với Kael",
    subtitle: "Tiếng búa nện xuống là nhịp tim tăng gấp đôi!",
    howToUnlock: "Cường hóa trang bị chạm mốc +5 hoặc Khảm Sắc tại Lò Rèn.",
    honorPoints: 30,
    rewardSummary: "Bảng tên «Lửa Rèn Hoàng Kim» + Vệt chạy «Dấu Chân Dung Nham»",
    evaluate: (ctx) => ({
      current: Math.min(1, ctx.counters.forgeMilestones ?? 0),
      target: 1,
    }),
  },
  {
    id: "ach_lore_chronicler",
    category: "alchemy",
    icon: "🦉",
    title: "Học Giả Thức Khuya",
    subtitle: "Đọc hết từng dòng bia cổ trong khi người khác mải chém Slime.",
    howToUnlock: "Khám phá 2 Bia Ký Cổ hoặc mở 3 mục Biên Niên Sử.",
    honorPoints: 25,
    rewardSummary: "Avatar «Cú Đêm Cổ Ngữ» + Vệt chạy «Cánh Hoa Anh Đào»",
    evaluate: (ctx) => ({
      current: Math.min(3, Math.max(ctx.discoveredLore + 1 * (ctx.discoveredLore >= 2 ? 1 : 0), ctx.chronicleCount)),
      target: 3,
    }),
  },
  {
    id: "ach_void_walker",
    category: "alchemy",
    icon: "🦋",
    title: "Dạo Bước Giữa Khe Nứt",
    subtitle: "Chân không mỏi trước những vùng đất xa xôi nhất Aethel-16.",
    howToUnlock: "Đặt chân tới 3 bản đồ khác nhau hoặc vượt 1 Bệ Thử Thách.",
    honorPoints: 30,
    rewardSummary: "Bảng tên «Nhật Thực Ám Tinh» + Vệt chạy «Đàn Bướm Hư Không»",
    evaluate: (ctx) => ({
      current: ctx.completedTrials >= 1 ? 3 : Math.min(3, ctx.visitedMapsCount),
      target: 3,
    }),
  },

  // ── III. CO-OP BROTHERHOOD ────────────────────────────────────────
  {
    id: "ach_coop_pact",
    category: "coop",
    icon: "🤝",
    title: "Khế Ước Tổ Đội",
    subtitle: "Đi một mình thì nhanh, đi cùng chiến hữu mới thành kỷ niệm!",
    howToUnlock: "Tạo phòng hoặc tham gia phòng Co-op [P] cùng người chơi khác.",
    honorPoints: 20,
    rewardSummary: "Ấn nổ «Pháo Hoa Khế Ước»",
    evaluate: (ctx) => ({
      current: Math.min(1, ctx.counters.coopSessions ?? 0),
      target: 1,
    }),
  },
  {
    id: "ach_guardian_angel",
    category: "coop",
    icon: "🪽",
    title: "Thiên Thần Hộ Mệnh",
    subtitle: "Không bỏ lại bất kỳ đồng đội nào nằm lại giữa vòng vây!",
    howToUnlock: "Cứu dậy 1 đồng đội bị gục [F] trong Co-op.",
    honorPoints: 40,
    rewardSummary: "Avatar «Đôi Cánh Hộ Vệ» + Ấn nổ «Thánh Quang Cứu Rỗi»",
    evaluate: (ctx) => ({
      current: Math.min(1, ctx.counters.alliesRevived ?? 0),
      target: 1,
    }),
  },
  {
    id: "ach_generous_soul",
    category: "coop",
    icon: "🎁",
    title: "Tấm Lòng Hào Sảng",
    subtitle: "Bình máu chia đôi, thần khí nhường bạn — đúng chất đại ca tổ đội.",
    howToUnlock: "Dùng «🎁 Thả Cho Đội» trong Túi Đồ [I] để chia vật phẩm cho đồng đội.",
    honorPoints: 25,
    rewardSummary: "Phông nền «Hoàng Kim Huynh Đệ»",
    evaluate: (ctx) => ({
      current: Math.min(1, ctx.counters.sharedLootDrops ?? 0),
      target: 1,
    }),
  },
  {
    id: "ach_signal_maestro",
    category: "coop",
    icon: "🎵",
    title: "Bậc Thầy Tín Hiệu",
    subtitle: "Chỉ cần một nháy Ping [T] và một Biểu Cảm [Y] là cả đội hiểu ý!",
    howToUnlock: "Sử dụng cả Biểu Cảm [Y] lẫn Tín Hiệu Chiến Thuật [T].",
    honorPoints: 20,
    rewardSummary: "Bảng tên «Nhiễu Sóng Cyber Neon» + Vệt chạy «Khúc Nhạc Sao Băng»",
    evaluate: (ctx) => {
      const hasEmote = (ctx.counters.emotesSent ?? 0) >= 1 ? 1 : 0;
      const hasPing = (ctx.counters.pingsSent ?? 0) >= 1 ? 1 : 0;
      return { current: hasEmote + hasPing, target: 2 };
    },
  },
  {
    id: "ach_puzzle_synapse",
    category: "coop",
    icon: "🧩",
    title: "Đồng Điệu Tâm Trí",
    subtitle: "Khi hai bộ não cùng bắt chung một tần số giải đố!",
    howToUnlock: "Hoàn thành 1 Cơ Chế Phối Hợp Co-op hoặc vượt qua 1 Hầm Ngục.",
    honorPoints: 35,
    rewardSummary: "Phông nền «Đêm Hội Hoa Đăng»",
    evaluate: (ctx) => ({
      current: Math.min(1, (ctx.counters.coopActivitiesCleared ?? 0) + (ctx.counters.dungeonsCleared ?? 0)),
      target: 1,
    }),
  },

  // ── IV. QUIRKY & SECRET NON-CLICHÉ FEATS ─────────────────────────
  {
    id: "ach_air_grabber",
    category: "quirky",
    icon: "🫧",
    title: "Bắt Gió Giữa Trời",
    subtitle: "Bạn vừa bấm [F] 7 lần vào không khí... biết đâu có rương tàng hình thật?",
    howToUnlock: "Nhấn [F] tương tác vào khoảng không 7 lần khi chẳng có gì ở gần.",
    secret: true,
    secretHint: "Thử tương tác [F] liên tục với... làn gió vô hình xem chuyện gì xảy ra?",
    honorPoints: 15,
    rewardSummary: "Avatar Bí Mật «Slime Ngơ Ngác (o_O)»",
    evaluate: (ctx) => ({
      current: Math.min(7, ctx.counters.emptyInteracts ?? 0),
      target: 7,
    }),
  },
  {
    id: "ach_broke_window_shopper",
    category: "quirky",
    icon: "🍵",
    title: "Đi Chợ Ngắm Đồ Khi Cháy Túi",
    subtitle: "Vào tiệm hỏi giá từng món với dưới 25 Vàng trong túi: «Cháu xem thôi ạ!»",
    howToUnlock: "Trò chuyện / mở tiệm NPC khi trong túi còn dưới 25 Vàng.",
    secret: true,
    secretHint: "Ghé thăm chủ tiệm NPC với chiếc ví nhẹ tênh gần như rỗng túi...",
    honorPoints: 20,
    rewardSummary: "Avatar Bí Mật «Tách Trà Bình Thản»",
    evaluate: (ctx) => ({
      current: Math.min(1, ctx.counters.brokeShopVisits ?? 0),
      target: 1,
    }),
  },
  {
    id: "ach_gravity_inspector",
    category: "quirky",
    icon: "💫",
    title: "Kiểm Định Trọng Lực Mặt Đất",
    subtitle: "Mọi huyền thoại đều từng nằm đo đất ít nhất một lần cho biết mùi đời.",
    howToUnlock: "Ngã gục lần đầu tiên trên chiến trường.",
    secret: true,
    secretHint: "Đôi khi thất bại đầu đời lại được biên niên sử khắc ghi...",
    honorPoints: 15,
    rewardSummary: "+15 ★ Vinh Danh (Huy chương Tựào Hứng)",
    evaluate: (ctx) => ({
      current: Math.min(1, ctx.counters.timesDowned ?? 0),
      target: 1,
    }),
  },
  {
    id: "ach_shisa_hunter",
    category: "quirky",
    icon: "🍗",
    title: "Chạm Trán Linh Thú Kỳ Dị",
    subtitle: "Vận đỏ bùng nổ: bắt gặp Khô Gà Shisa hoặc lật kèo Rương Gacha!",
    howToUnlock: "Thu phục Khô Gà Shisa trong Hầm Ngục hoặc mở Rương Gacha.",
    secret: true,
    secretHint: "Thử vận may với Rương Gacha Theo Mùa [K] hoặc săn Shisa trong Hầm Ngục!",
    honorPoints: 30,
    rewardSummary: "+30 ★ Vinh Danh",
    evaluate: (ctx) => ({
      current: Math.min(1, (ctx.counters.shisaClaimed ?? 0) + (ctx.counters.gachaOpened ?? 0)),
      target: 1,
    }),
  },
  {
    id: "ach_legend_of_aethel",
    category: "quirky",
    icon: "🌟",
    title: "Huyền Thoại Aethel-16",
    subtitle: "Tên tuổi và sắc màu của bạn đã trở thành một phần lịch sử thế giới này.",
    howToUnlock: "Đạt Cấp 10+ và tích lũy ít nhất 120 ★ Điểm Vinh Danh.",
    honorPoints: 60,
    rewardSummary: "+60 ★ Vinh Danh & Ấn Ký Tối Thượng",
    evaluate: (ctx) => {
      const lvScore = Math.min(10, ctx.level) * 5; // max 50
      const honorScore = Math.min(120, ctx.honorPointsSoFar ?? 0); // max 120
      return {
        current: Math.min(170, lvScore + honorScore),
        target: 170,
      };
    },
  },
];

export const RANDOM_PROFILE_TAGNAMES: readonly string[] = [
  "ThợSănSắcMàu",
  "TrùmJustCharge",
  "ĐậpĐồKhôngRun",
  "CứuBồSố1",
  "LãngKhách16Bit",
  "ChuyênGiaNéĐòn",
  "ÔmBomCảmTử",
  " KẻGácĐêm",
  "MêGachaHơnBoss",
  "TìnhBạnVĩnhCửu",
  "SátThủMáuGiấy",
  " TankerGánhĐội",
  "HọcGiảCổNgữ",
  "VuaNhặtRác",
  "BậcThầyPhảnỨng",
  "ChiếnThầnCoop",
  "NướngVàngLòRèn",
  "CúĐêmAethel",
  "LữKháchVuiTính",
  "SănShisaĐêmKhuya",
].map((t) => t.trim());

export const RANDOM_ABOUT_ME_QUOTES: readonly string[] = [
  "Đừng hỏi vì sao mình hết vàng — hỏi lò rèn của Kael ấy!",
  "Cần người đi Co-op giải đố chung, hứa chia đều bình máu và đồ ngon!",
  "Chuyên gia canh Just-Charge hụt 9 lần trúng 1 lần chí mạng.",
  "Thấy mình nằm gục nhớ chạy lại bấm [F], mình trả ơn bằng gói quà xịn!",
  "Đi khắp 10 bản đồ chỉ để sưu tầm đủ hiệu ứng tên và dải lụa cầu vồng.",
  "Sẵn sàng gánh Hầm Ngục hoặc nằm cổ vũ đồng đội từ tuyến sau!",
  "Bình tĩnh uống tách trà, Boss căng mấy rồi cũng qua thôi.",
  "Yêu màu tím hư không, thích săn đồ Độc Lạ và kết bạn bốn phương.",
  "Gọi là Lữ Khách nhưng dành 80% thời gian đứng ngắm trang bị ở Thị Trấn.",
  "Ping [T] một tiếng là có mặt ngay — không bỏ rơi anh em!",
  "Mục tiêu tối thượng: vũ khí +10 phát sáng và 20/20 Ấn Ký Vinh Danh!",
  "Hôm nay chưa rớt đồ Vàng thì ngày mai chắc chắn nổ Pity!",
];

const VALID_AVATAR_IDS = new Set<string>(PROFILE_AVATARS.map((a) => a.id));
const VALID_BANNER_IDS = new Set<string>(PROFILE_BANNERS.map((b) => b.id));
const VALID_NAMEPLATE_IDS = new Set<string>(NAMEPLATE_FX_CATALOG.map((n) => n.id));
const VALID_TRAIL_IDS = new Set<string>(TRAIL_FX_CATALOG.map((t) => t.id));
const VALID_FINISHER_IDS = new Set<string>(FINISHER_FX_CATALOG.map((f) => f.id));
const VALID_ACHIEVEMENT_IDS = new Set<string>(ACHIEVEMENTS.map((a) => a.id));

export function sanitizeProfileTagname(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .normalize("NFC")
    .replace(/^#+/, "")
    .replace(/[\u0000-\u001F\u007F<>`]/g, "")
    .replace(/\s+/g, "_")
    .trim()
    .slice(0, MAX_PROFILE_TAGNAME_LENGTH);
  if (!cleaned) return "";
  if (isProfanePlayerName(cleaned)) return "";
  return cleaned;
}

export function sanitizeProfileAboutMe(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F<>`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_PROFILE_ABOUT_ME_LENGTH);
  if (!cleaned) return "";
  if (isProfanePlayerName(cleaned)) return "";
  return cleaned;
}

export function sanitizePlayerProfile(
  raw: unknown,
  unlockedAchievements?: ReadonlySet<string>
): PlayerProfileCustomization {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const avatarRaw = typeof src.avatarId === "string" && VALID_AVATAR_IDS.has(src.avatarId)
    ? (src.avatarId as ProfileAvatarId)
    : DEFAULT_PLAYER_PROFILE.avatarId;
  const bannerRaw = typeof src.bannerId === "string" && VALID_BANNER_IDS.has(src.bannerId)
    ? (src.bannerId as ProfileBannerId)
    : DEFAULT_PLAYER_PROFILE.bannerId;
  const nameplateRaw = typeof src.nameplateFx === "string" && VALID_NAMEPLATE_IDS.has(src.nameplateFx)
    ? (src.nameplateFx as NameplateFxId)
    : DEFAULT_PLAYER_PROFILE.nameplateFx;
  const trailRaw = typeof src.trailFx === "string" && VALID_TRAIL_IDS.has(src.trailFx)
    ? (src.trailFx as TrailFxId)
    : DEFAULT_PLAYER_PROFILE.trailFx;
  const finisherRaw = typeof src.finisherFx === "string" && VALID_FINISHER_IDS.has(src.finisherFx)
    ? (src.finisherFx as FinisherFxId)
    : DEFAULT_PLAYER_PROFILE.finisherFx;

  const pinnedRaw = Array.isArray(src.pinnedAchievements)
    ? Array.from(
        new Set(
          src.pinnedAchievements.filter(
            (id): id is string =>
              typeof id === "string" &&
              VALID_ACHIEVEMENT_IDS.has(id) &&
              (!unlockedAchievements || unlockedAchievements.has(id))
          )
        )
      ).slice(0, MAX_PINNED_ACHIEVEMENTS)
    : [];

  const enforceUnlock = Boolean(unlockedAchievements);

  return {
    avatarId:
      enforceUnlock && !isAvatarUnlocked(avatarRaw, unlockedAchievements!)
        ? "auto"
        : avatarRaw,
    tagname: sanitizeProfileTagname(src.tagname),
    aboutMe: sanitizeProfileAboutMe(src.aboutMe),
    bannerId:
      enforceUnlock && !isBannerUnlocked(bannerRaw, unlockedAchievements!)
        ? "theme_bronze"
        : bannerRaw,
    nameplateFx:
      enforceUnlock && !isNameplateFxUnlocked(nameplateRaw, unlockedAchievements!)
        ? "classic"
        : nameplateRaw,
    trailFx:
      enforceUnlock && !isTrailFxUnlocked(trailRaw, unlockedAchievements!)
        ? "none"
        : trailRaw,
    finisherFx:
      enforceUnlock && !isFinisherFxUnlocked(finisherRaw, unlockedAchievements!)
        ? "none"
        : finisherRaw,
    pinnedAchievements: pinnedRaw,
    showOwnOverheadName: Boolean(src.showOwnOverheadName),
  };
}

export function isDefaultPlayerProfile(profile: PlayerProfileCustomization): boolean {
  return (
    profile.avatarId === DEFAULT_PLAYER_PROFILE.avatarId &&
    profile.tagname === DEFAULT_PLAYER_PROFILE.tagname &&
    profile.aboutMe === DEFAULT_PLAYER_PROFILE.aboutMe &&
    profile.bannerId === DEFAULT_PLAYER_PROFILE.bannerId &&
    profile.nameplateFx === DEFAULT_PLAYER_PROFILE.nameplateFx &&
    profile.trailFx === DEFAULT_PLAYER_PROFILE.trailFx &&
    profile.finisherFx === DEFAULT_PLAYER_PROFILE.finisherFx &&
    profile.pinnedAchievements.length === 0 &&
    profile.showOwnOverheadName === DEFAULT_PLAYER_PROFILE.showOwnOverheadName
  );
}

export function isAvatarUnlocked(id: ProfileAvatarId, unlocked: ReadonlySet<string>): boolean {
  const def = PROFILE_AVATARS.find((a) => a.id === id);
  if (!def) return false;
  return !def.requiredAchievementId || unlocked.has(def.requiredAchievementId);
}

export function isBannerUnlocked(id: ProfileBannerId, unlocked: ReadonlySet<string>): boolean {
  const def = PROFILE_BANNERS.find((b) => b.id === id);
  if (!def) return false;
  return !def.requiredAchievementId || unlocked.has(def.requiredAchievementId);
}

export function isNameplateFxUnlocked(id: NameplateFxId, unlocked: ReadonlySet<string>): boolean {
  const def = NAMEPLATE_FX_CATALOG.find((n) => n.id === id);
  if (!def) return false;
  return !def.requiredAchievementId || unlocked.has(def.requiredAchievementId);
}

export function isTrailFxUnlocked(id: TrailFxId, unlocked: ReadonlySet<string>): boolean {
  const def = TRAIL_FX_CATALOG.find((t) => t.id === id);
  if (!def) return false;
  return !def.requiredAchievementId || unlocked.has(def.requiredAchievementId);
}

export function isFinisherFxUnlocked(id: FinisherFxId, unlocked: ReadonlySet<string>): boolean {
  const def = FINISHER_FX_CATALOG.find((f) => f.id === id);
  if (!def) return false;
  return !def.requiredAchievementId || unlocked.has(def.requiredAchievementId);
}

export function getAchievementById(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

export function computeTotalHonorPoints(unlockedIds: Iterable<string>): number {
  let sum = 0;
  const seen = new Set<string>();
  for (const id of unlockedIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const def = getAchievementById(id);
    if (def) sum += def.honorPoints;
  }
  return sum;
}

export interface HonorRankInfo {
  rankTitle: string;
  accentColor: string;
  nextThreshold: number | null;
}

export function getHonorRankInfo(honorPoints: number): HonorRankInfo {
  if (honorPoints >= 360) {
    return { rankTitle: "Thần Thoại Thất Sắc", accentColor: "#ff7be5", nextThreshold: null };
  }
  if (honorPoints >= 240) {
    return { rankTitle: "Huyền Thoại Quang Phổ", accentColor: "#ffe066", nextThreshold: 360 };
  }
  if (honorPoints >= 140) {
    return { rankTitle: "Quán Quân Ấn Ký", accentColor: "#5ef2ff", nextThreshold: 240 };
  }
  if (honorPoints >= 60) {
    return { rankTitle: "Chiến Hữu Danh Giá", accentColor: "#44ee88", nextThreshold: 140 };
  }
  return { rankTitle: "Tân Tinh Khởi Hành", accentColor: "#cbd5e1", nextThreshold: 60 };
}

export function sanitizeUnlockedAchievements(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (typeof entry === "string" && VALID_ACHIEVEMENT_IDS.has(entry) && !seen.has(entry)) {
      seen.add(entry);
      out.push(entry);
    }
  }
  return out;
}

export function sanitizeAchievementCounters(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[a-zA-Z0-9_]{1,40}$/.test(k)) continue;
    if (typeof v === "number" && Number.isFinite(v) && v > 0) {
      out[k] = Math.min(1_000_000, Math.floor(v));
    }
  }
  return out;
}
