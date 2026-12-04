import type { MapId } from "./types";
import { TOWN_NPCS } from "./worldConfig";

/**
 * Specialist regional NPC archetypes plus the 3 Origin Town NPC kinds.
 * Defined locally to remain standalone-compatible while types.ts evolves in parallel.
 */
export type RegionalNpcKind =
  | "elder"
  | "blacksmith"
  | "merchant"
  | "gatekeeper"
  | "scout"
  | "artisan"
  | "scholar"
  | "herbalist"
  | "smelter"
  | "pyromancer"
  | "cryomancer"
  | "chronicle"
  | "curator";

export interface RegionalNpcDef {
  id: string;
  name: string;
  role: string;
  kind: RegionalNpcKind;
  mapId: MapId;
  tx: number;
  ty: number;
  accent: string;
  greeting: string;
  functionSummary: string;
}

/** 10 functional regional & sanctum specialist NPCs across all 10 world maps. */
export const REGIONAL_NPCS: RegionalNpcDef[] = [
  {
    id: "npc_gatekeeper",
    name: "Thủ Vệ Thánh Cổng Veyra",
    role: "Kiểm Định Thánh Điện & Tiếp Tế",
    kind: "gatekeeper",
    mapId: "town",
    tx: 84,
    ty: 82,
    accent: "#5ef2ff",
    greeting:
      "Thánh Điện Khảo Nghiệm phía sau ta không dung thứ cho kẻ liều lĩnh. Hãy để ta đo lường thực lực của ngươi: Lv >= 10, ATK+MAG >= 75, DEF >= 35 và MaxHP >= 480!",
    functionSummary:
      "Kiểm định điều kiện vào Thánh Điện (Lv 10, ATK+MAG 75, DEF 35, HP 480), nhận Túi Tiếp Tế 1 lần và mở nhanh bảng Chỉ Số.",
  },
  {
    id: "npc_scout_meadow",
    name: "Trinh Sát Rừng Rowan",
    role: "Hoa Tiêu Đồng Cỏ & Đổi Tiếp Tế",
    kind: "scout",
    mapId: "meadow",
    tx: 54,
    ty: 56,
    accent: "#6ee787",
    greeting:
      "Gió Đồng Cỏ Xám đang đổi chiều rồi! Nếu thiếu bình máu hay cần tăng tốc độ tuần tra quanh các trụ cổ, ta luôn sẵn sàng tiếp ứng cho ngươi.",
    functionSummary:
      "Theo dõi tiến độ Ấn Khởi Hành (town_to_meadow), đổi Quặng Sắt lấy Ống Máu Sơ Khai và ban buff Trinh Sát (+12% SPD 45s).",
  },
  {
    id: "npc_angler_beach",
    name: "Ngư Dân San Hô Corin",
    role: "Trao Đổi Hải Sản & Gió Biển",
    kind: "artisan",
    mapId: "beach",
    tx: 84,
    ty: 12,
    accent: "#38d8ff",
    greeting:
      "Thủy triều Bãi Biển San Hô mang lên đầy muối khoáng và ngọc trai phát sáng! Đưa ta vài nguyên liệu biển, ta sẽ đổi cho ngươi nước khoáng và thuốc hồi phục.",
    functionSummary:
      "Đổi Muối Triều lấy Nước Khoáng Bạc Hà, Ngọc Trai San Hô lấy Bình Máu Sắc Độ, và ban buff Gió Triều (+15% SPD 60s).",
  },
  {
    id: "npc_scholar_quartz",
    name: "Học Giả Pha Lê Lyra",
    role: "Chiết Xuất Sắc Tố & Cộng Hưởng",
    kind: "scholar",
    mapId: "quartz",
    tx: 106,
    ty: 54,
    accent: "#72f5ff",
    greeting:
      "Mỗi tinh thể Thạch Anh nơi đây đều lưu giữ bước sóng Quang Phổ cổ đại. Ta có thể chiết xuất Bột Sắc Tố hoặc truyền Cộng Hưởng Nguyên Tố giúp đòn đánh sắc bén hơn!",
    functionSummary:
      "Đổi Mảnh Thạch Anh + 30G lấy Bột Lam Băng Tinh / Hoàng Quang Điện và truyền Cộng Hưởng Nguyên Tố (+15% ATK & Crit 45s).",
  },
  {
    id: "npc_herbalist_marsh",
    name: "Dược Sư Đầm Sương Vesper",
    role: "Pha Chế Cao Cấp & Thanh Tẩy",
    kind: "herbalist",
    mapId: "marsh",
    tx: 84,
    ty: 12,
    accent: "#8ee67b",
    greeting:
      "Sương độc Đầm Lầy khiến lữ khách kiệt sức rất nhanh, nhưng Bạch Liên và Than Bùn lại là dược liệu tuyệt hảo. Lại đây ta pha thuốc và thanh tẩy thể trạng cho ngươi.",
    functionSummary:
      "Pha Lọ Máu Tinh Khiết & Bình Hộ Thuẫn Pha Lê từ thảo dược đầm lầy, hỗ trợ Thanh Tẩy hồi đầy HP & Thể Lực (35G).",
  },
  {
    id: "npc_smelter_amber",
    name: "Thợ Đúc Hổ Phách Durgan",
    role: "Rèn Dã Chiến (+1..+7) & Tinh Luyện",
    kind: "smelter",
    mapId: "amber",
    tx: 54,
    ty: 108,
    accent: "#ffae42",
    greeting:
      "Hơi nóng Hổ Phách rèn giũa sắt thép nhanh gấp bội! Đừng mất công quay về thị trấn — đưa vũ khí hoặc giáp đang mặc để ta nâng thẳng lên tới +7 ngay tại tiền tuyến!",
    functionSummary:
      "Cường hóa dã chiến Vũ Khí / Giáp đang mặc (+1 đến +7) và tinh luyện Than Lò Nhật Thực + Mảnh Hổ Phách thành Mảnh Lăng Kính.",
  },
  {
    id: "npc_pyromancer_volcano",
    name: "Lửa Sư Tro Đỏ Ignis",
    role: "Luyện Dược Hỏa Ngục & Cuồng Nộ",
    kind: "pyromancer",
    mapId: "volcano",
    tx: 84,
    ty: 12,
    accent: "#ff5c38",
    greeting:
      "Ngọn lửa Núi Tro Đỏ đốt cháy mọi tạp chất lẫn sự yếu đuối! Mang Lõi Dung Nham tới đây, hoặc trả lệ phí để ta thổi bùng Cuồng Nộ Nham Thạch trong huyết quản ngươi!",
    functionSummary:
      "Chế tạo Dược Phẩm Quang Phổ từ Lõi Dung Nham & Hắc Diệu Thạch, và thi triển Cuồng Nộ Dung Nham (+20% ATK +10% Crit 60s).",
  },
  {
    id: "npc_cryomancer_ice",
    name: "Băng Tế Tư Glacia",
    role: "Kết Tinh Lõi Băng & Hộ Thuẫn",
    kind: "cryomancer",
    mapId: "ice_cave",
    tx: 84,
    ty: 12,
    accent: "#8be7fa",
    greeting:
      "Muốn phá phong ấn Phế Tích Vô Sắc, ngươi bắt buộc phải có Lõi Băng Vĩnh Cửu. Ta có thể kết tinh Tinh Thể Băng Lam và phủ Lớp Giáp Băng Giá bảo vệ ngươi.",
    functionSummary:
      "Tinh luyện 4 Tinh Thể Băng Lam + 250G thành 1 Lõi Băng Vĩnh Cửu và ban Băng Khiên (+30% DEF 60s + Hồi đầy HP).",
  },
  {
    id: "npc_chronicle_ruins",
    name: "Hiệp Sĩ Tàn Tích Kaelen",
    role: "Sử Ký Thủ Lĩnh & Triệu Hồi Boss",
    kind: "chronicle",
    mapId: "ruins",
    tx: 106,
    ty: 108,
    accent: "#c985ff",
    greeting:
      "Giữa đống đổ nát Phế Tích Vô Sắc, ký ức về 4 Đại Thủ Lĩnh vẫn vang vọng. Ta giữ Bùa Hộ Mệnh Bất Diệt và nghi thức tái triệu hồi những Boss ngươi từng đánh bại.",
    functionSummary:
      "Kiểm tra danh sách 4 Thủ Lĩnh thế giới, bán Bùa Hộ Mệnh / Dầu Phủ Quang Phổ và Tái Triệu Hồi Boss đã hạ gục (500G).",
  },
  {
    id: "npc_curator_dungeon",
    name: "Quan Giám Khảo Orin",
    role: "Độ Khó Thánh Điện & Chúc Phúc",
    kind: "curator",
    mapId: "dungeon_sanctum",
    tx: 84,
    ty: 12,
    accent: "#ffe066",
    greeting:
      "Chào mừng đến Thánh Điện Khảo Nghiệm! Hãy chọn Tầng Độ Khó phù hợp với bản lĩnh và nhận một Chúc Phúc Thánh Điện trước khi tiến sâu vào 5 phòng thử thách.",
    functionSummary:
      "Chọn Tầng Độ Khó Thánh Điện (Tier 1 / 2 / 3) và nhận 1 trong 3 Chúc Phúc Thánh Điện (Cuồng Chiến / Pháo Đài / Thần Tốc).",
  },
];

const TOWN_MAPPED_NPCS: RegionalNpcDef[] = TOWN_NPCS.map((npc) => ({
  id: npc.id,
  name: npc.name,
  role: npc.role,
  kind: npc.kind as RegionalNpcKind,
  mapId: ((npc as Partial<RegionalNpcDef>).mapId ?? "town") as MapId,
  tx: npc.tx,
  ty: npc.ty,
  accent: npc.accent,
  greeting: npc.greeting,
  functionSummary: npc.role,
}));

const townNpcIds = new Set(TOWN_MAPPED_NPCS.map((n) => n.id));

/** Unified catalog of all 13 NPCs across Origin Town and every progression zone. */
export const ALL_NPCS: RegionalNpcDef[] = [
  ...TOWN_MAPPED_NPCS,
  ...REGIONAL_NPCS.filter((n) => !townNpcIds.has(n.id)),
];

const NPC_BY_ID: ReadonlyMap<string, RegionalNpcDef> = new Map(ALL_NPCS.map((npc) => [npc.id, npc]));

export function getNpcsForMap(mapId: string): RegionalNpcDef[] {
  return ALL_NPCS.filter((npc) => npc.mapId === mapId);
}

export function findNpcById(npcId: string): RegionalNpcDef | undefined {
  return NPC_BY_ID.get(npcId);
}
