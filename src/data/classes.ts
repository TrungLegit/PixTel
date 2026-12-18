import type { CanonicalElement, ClassId } from "./types";

export interface ClassStatGrowth {
  hp: number;
  atk: number;
  def: number;
  crit: number; // +Crit% per level
}

export interface ClassResourceProfile {
  name: string;
  shortTag: string;
  color: string;
  barGradient: string;
  barShadow: string;
  max: number;
  perLevel: number;
  regenPerSec: number;
  regenDelay: number;
  costs: {
    dash: number;
    sprintPerSec: number;
    charge: number;
    skillE: number;
    skillE2: number;
  };
  passiveRefundDesc: string;
  overdriveGain: {
    lmb: number;
    skillE: number;
    special: number;
    specialDesc: string;
  };
}

export interface ClassDef {
  id: ClassId;
  name: string;
  vnName: string;
  role: string;
  playstyleRef?: string;
  weaponType: string;
  primaryElement: CanonicalElement;
  difficulty: 1 | 2 | 3 | 4 | 5;
  traits: string;
  blurb: string;
  accent: string;
  secondary: string;
  baseStats: {
    hp: number;
    atk: number;
    def: number;
    spd: number;
    crit: number; // 0..100
    critMult: number;
    atkCooldown: number;
    skillCooldown: number;
    dashCooldown: number;
  };
  statGrowth: ClassStatGrowth;
  resource: ClassResourceProfile;
  uiBars: { hp: number; atk: number; spd: number };
  passive: { name: string; desc: string };
  skills: {
    lmb: { name: string; desc: string };
    charge: { name: string; desc: string };
    skill: { name: string; desc: string };
    ult: { name: string; desc: string };
  };
  previewFx: string;
}

export const CLASSES: ClassDef[] = [
  {
    id: "prism_knight",
    name: "PRISM KNIGHT",
    vnName: "Vệ Binh Lăng Kính",
    role: "Đỡ Đòn Mở Giao Tranh & Bảo Kê",
    playstyleRef: "Thresh / Braum (MOBA) × Paladin (MMORPG)",
    weaponType: "Kiếm & Khiên",
    accent: "#4be8ff",
    secondary: "#ffffff",
    baseStats: {
      hp: 165,
      atk: 13,
      def: 8,
      spd: 102,
      crit: 8,
      critMult: 1.75,
      atkCooldown: 0.36,
      skillCooldown: 4.2,
      dashCooldown: 1.3,
    },
    statGrowth: {
      hp: 22,
      atk: 1.8,
      def: 1.4,
      crit: 0.2,
    },
    resource: {
      name: "Thể Lực",
      shortTag: "TL",
      color: "#f5b942",
      barGradient: "linear-gradient(180deg, #ffe27a 0%, #e59d24 55%, #a86410 100%)",
      barShadow: "inset 0 1px 0 rgba(255, 245, 200, 0.55)",
      max: 120,
      perLevel: 3,
      regenPerSec: 24,
      regenDelay: 0.55,
      costs: {
        dash: 14,
        sprintPerSec: 4,
        charge: 16,
        skillE: 14,
        skillE2: 8,
      },
      passiveRefundDesc: "Đủ 5 tầng Quang Năng hồi +18 Thể Lực",
      overdriveGain: {
        lmb: 4,
        skillE: 10,
        special: 5,
        specialDesc: "Đỡ đòn/Khiên +5",
      },
    },
    uiBars: { hp: 5, atk: 3, spd: 2 },
    passive: {
      name: "Phản Chiếu Lăng Kính",
      desc: "Đỡ đòn hoặc đánh trúng địch tích 1 tầng Quang Năng (tối đa 5). Đủ 5 tầng hồi ngay +18 Thể Lực, đòn đánh kế kích nổ sóng [Prism] quanh người, phá 20% Giáp Trắng và tạo lá chắn 8% Máu tối đa cho bản thân cùng đồng đội lân cận.",
    },
    skills: {
      lmb: {
        name: "Tam Liên Trảm",
        desc: "Chuỗi 3 nhát chém kiếm-khiên; nhát thứ 3 đập khiên tạo chấn động [Quake] hình nón, làm chậm 25% trong 1.5s và tăng mạnh thù hận (giữ Aggro quái/Boss).",
      },
      charge: {
        name: "Thánh Kiếm Phá Địa (Giữ LMB)",
        desc: "Tụ quang rồi nhảy bổ đến vị trí chỉ định, gây sát thương diện rộng [Prism], hất tung 0.8s và phá mạnh khiên Boss.",
      },
      skill: {
        name: "Xung Kích Khiên Lăng Kính (E · Tái kích hoạt)",
        desc: "Lao khiên theo hướng trỏ, làm choáng mục tiêu đầu 1.0s và dựng tường khiên chặn đạn phía trước 1.2s. Nhấn E lần 2: Bắn tia [Prism] xuyên thẳng cộng thêm sát thương theo chỉ số DEF.",
      },
      ult: {
        name: "Pháo Đài Cầu Vồng (Q)",
        desc: "Cắm kiếm mở kết giới Lăng Kính 5s: hất lùi quái nhỏ, khiêu khích Boss, tăng +35% Giáp & kháng khống chế nhẹ cho tổ đội trong vùng, gây sát thương [Prism + Quake] mỗi giây.",
      },
    },
    primaryElement: "prism",
    difficulty: 2,
    traits: "Sinh lực & Giáp cao nhất · Khiên chặn đạn + Tái kích hoạt · Khiêu khích bảo kê tổ đội",
    blurb: "Hiệp sĩ tiên phong của Pháo Đài Lăng Kính. Giữ Aggro tuyến đầu, dựng tường khiên chặn đạn Boss, tích Quang Năng tạo giáp tổ đội và mở kết giới Pháo Đài Cầu Vồng.",
    previewFx: "pixtel/prism-storm",
  },
  {
    id: "chroma_mage",
    name: "CHROMA MAGE",
    vnName: "Pháp Sư Sắc Độ",
    role: "Kiểm Soát Diện Rộng & Phản Ứng Nguyên Tố",
    playstyleRef: "Orianna / Hwei (MOBA) × Nguyên Tố Sư (MMORPG)",
    weaponType: "Trượng Phép",
    accent: "#ff66d8",
    secondary: "#ffee55",
    baseStats: {
      hp: 100,
      atk: 16,
      def: 2,
      spd: 106,
      crit: 12,
      critMult: 1.85,
      atkCooldown: 0.36,
      skillCooldown: 4.0,
      dashCooldown: 1.25,
    },
    statGrowth: {
      hp: 12,
      atk: 2.8,
      def: 0.5,
      crit: 0.4,
    },
    resource: {
      name: "Ma Lực",
      shortTag: "ML",
      color: "#3b9eff",
      barGradient: "linear-gradient(180deg, #74ccff 0%, #2682f2 55%, #1449a8 100%)",
      barShadow: "inset 0 1px 0 rgba(215, 244, 255, 0.52)",
      max: 150,
      perLevel: 4,
      regenPerSec: 22,
      regenDelay: 0.6,
      costs: {
        dash: 15,
        sprintPerSec: 4.5,
        charge: 18,
        skillE: 22,
        skillE2: 0,
      },
      passiveRefundDesc: "Nổ Phản Ứng Sắc Độ hồi +16 Ma Lực",
      overdriveGain: {
        lmb: 3,
        skillE: 12,
        special: 8,
        specialDesc: "Nổ Phản Ứng +8",
      },
    },
    uiBars: { hp: 2, atk: 5, spd: 3 },
    passive: {
      name: "Cộng Hưởng Sắc Độ",
      desc: "Gắn 2 nguyên tố khác nhau lên cùng mục tiêu kích nổ Phản Ứng Sắc Độ gây sát thương phép diện nhỏ, hồi +16 Ma Lực, +8% Nộ [Q], giảm 0.5s hồi chiêu E và tăng +10% Tốc Chạy trong 1.5s.",
    },
    skills: {
      lmb: {
        name: "Ngũ Sắc Luân Chuyển",
        desc: "Bắn cầu phép xoay vòng 3 nguyên tố chính Hỏa (thiêu đốt) → Băng (làm chậm) → Lôi (giật lan), mồi phản ứng liên tục khi di chuyển.",
      },
      charge: {
        name: "Tam Nguyên Hội Tụ (Giữ LMB)",
        desc: "Tụ lực phóng đồng thời 3 cầu phép Hỏa – Băng – Gió [Wind] theo đường thẳng; nếu trúng địch mang ấn nguyên tố sẽ khuếch tán ấn đó ra toàn bộ quái xung quanh.",
      },
      skill: {
        name: "Tinh Trận Trọng Lực (E · Chọn vùng)",
        desc: "Triệu hồi trận đồ tại vị trí con trỏ; sau 0.4s kéo gom toàn bộ quái vào tâm, trói chân 1.2s rồi phát nổ sát thương [Chroma].",
      },
      ult: {
        name: "Nhật Thực Thất Sắc (Q)",
        desc: "Chọn vùng giáng 5 đợt thiên thạch luân phiên (Hỏa → Băng → Lôi → Gió → Lăng Kính), kích chuỗi phản ứng nổ liên hoàn và tạo vùng khôi phục màu tăng +15% sát thương nguyên tố cho đồng đội trong 6s.",
      },
    },
    primaryElement: "chroma",
    difficulty: 3,
    traits: "ATK nền & tăng trưởng cao nhất · Gom quái chọn vùng · Chuỗi phản ứng nguyên tố",
    blurb: "Nguyên Tố Sư bậc thầy kiểm soát phó bản bằng Tinh Trận Trọng Lực, liên tục xoay vòng Hỏa–Băng–Lôi kích Cộng Hưởng Sắc Độ và giáng Nhật Thực Thất Sắc cường hóa cả tổ đội.",
    previewFx: "arcane/star-fall",
  },
  {
    id: "bit_rogue",
    name: "BIT ROGUE",
    vnName: "Sát Thủ Điểm Ảnh",
    role: "Áp Sát Dồn Sát Thương & Né Đòn",
    playstyleRef: "Zed / Akali (MOBA) × Thích Khách (MMORPG)",
    weaponType: "Song Đao",
    accent: "#ff2e63",
    secondary: "#2ef2ff",
    baseStats: {
      hp: 95,
      atk: 13,
      def: 2,
      spd: 122,
      crit: 22,
      critMult: 2.0,
      atkCooldown: 0.26,
      skillCooldown: 3.8,
      dashCooldown: 0.95,
    },
    statGrowth: {
      hp: 11,
      atk: 2.4,
      def: 0.5,
      crit: 0.8,
    },
    resource: {
      name: "Nội Năng",
      shortTag: "NN",
      color: "#d56bff",
      barGradient: "linear-gradient(180deg, #ef9bff 0%, #b742f5 55%, #6e1ca8 100%)",
      barShadow: "inset 0 1px 0 rgba(250, 224, 255, 0.52)",
      max: 110,
      perLevel: 2,
      regenPerSec: 34,
      regenDelay: 0.35,
      costs: {
        dash: 10,
        sprintPerSec: 3,
        charge: 14,
        skillE: 18,
        skillE2: 0,
      },
      passiveRefundDesc: "Nổ Dấu Ấn Hư Không hồi +18 Nội Năng",
      overdriveGain: {
        lmb: 3,
        skillE: 8,
        special: 10,
        specialDesc: "Nổ 3 Ấn +10",
      },
    },
    uiBars: { hp: 1, atk: 5, spd: 5 },
    passive: {
      name: "Đột Kích Điểm Ảnh",
      desc: "Đánh từ sau lưng hoặc đòn đầu tiên trong 1.5s sau khi Dash / dùng E nhận +30% Sát Thương Chí Mạng và khắc 1 tầng Dấu Ấn Hư Không [Void] (tối đa 3 tầng). Kích nổ Dấu Ấn hồi +18 Nội Năng (đủ 3 ấn cộng thêm +10% Nộ [Q]).",
    },
    skills: {
      lmb: {
        name: "Song Đao Liên Vũ",
        desc: "Chém song đao 3 nhịp tốc độ cao; nhịp 3 xoay 360° [Wind] kích nổ toàn bộ Dấu Ấn Hư Không trên mục tiêu, gây thêm sát thương theo % máu đã mất để kết liễu Boss/tinh anh.",
      },
      charge: {
        name: "Phi Tiêu Điểm Ảnh (Giữ LMB)",
        desc: "Lùi nhẹ và phóng 5 phi tiêu [Wind] tỏa quạt; sau 0.6s phi tiêu giật ngược về tay, trúng cả lượt đi lẫn lượt về làm chậm 35% và gắn 2 tầng Dấu Ấn.",
      },
      skill: {
        name: "Ảnh Kích Đột Nhập (E · Tái kích hoạt)",
        desc: "Lướt xuyên hướng ngắm gây sát thương [Void], để lại Bóng Điểm Ảnh tại điểm xuất phát trong 3s và gắn Ấn Nổ Trễ. Nhấn E lần 2 (0 Nội Năng): Biến ngược về vị trí Bóng; hạ mục tiêu mang ấn giảm 50% hồi chiêu E.",
      },
      ult: {
        name: "Vũ Điệu Phân Thân (Q)",
        desc: "Không thể bị chọn làm mục tiêu trong 0.5s rồi gọi 2 Phân Thân Ảo Ảnh trong 6s: phân thân đồng bộ đòn đánh thường & phi tiêu (40% sát thương) giúp tích Dấu Ấn cực nhanh, kèm +40% Tốc Đánh và +20% Crit.",
      },
    },
    primaryElement: "void",
    difficulty: 4,
    traits: "DPS tay & Crit cao nhất · Biến bóng né Boss · Kết liễu theo % máu đã mất",
    blurb: "Thích khách rủi ro cao – phần thưởng lớn: máu mỏng nhất nhưng tốc độ và sát thương chí mạng đỉnh cao, biến ảnh né chiêu Boss và kích nổ 3 tầng Dấu Ấn Hư Không.",
    previewFx: "melee/spin-slash",
  },
  {
    id: "pixel_tinker",
    name: "PIXEL TINKER",
    vnName: "Kỹ Sư Mạch Sáng",
    role: "Kiểm Soát Khu Vực & Hỗ Trợ Công Trình",
    playstyleRef: "Heimerdinger / Jayce (MOBA) × Cơ Giới Sư (MMORPG)",
    weaponType: "Pháo Hạt",
    accent: "#44ee88",
    secondary: "#ffe066",
    baseStats: {
      hp: 125,
      atk: 12,
      def: 5,
      spd: 108,
      crit: 10,
      critMult: 1.8,
      atkCooldown: 0.28,
      skillCooldown: 4.5,
      dashCooldown: 1.2,
    },
    statGrowth: {
      hp: 16,
      atk: 2.0,
      def: 0.9,
      crit: 0.3,
    },
    resource: {
      name: "Điện Năng",
      shortTag: "ĐN",
      color: "#3ef0ff",
      barGradient: "linear-gradient(180deg, #8df8ff 0%, #1ec9e8 55%, #0c7e9c 100%)",
      barShadow: "inset 0 1px 0 rgba(224, 253, 255, 0.55)",
      max: 130,
      perLevel: 3,
      regenPerSec: 22,
      regenDelay: 0.55,
      costs: {
        dash: 14,
        sprintPerSec: 4,
        charge: 18,
        skillE: 24,
        skillE2: 0,
      },
      passiveRefundDesc: "Đứng gần Pháo Tháp tăng +40% tốc hồi Điện Năng",
      overdriveGain: {
        lmb: 3,
        skillE: 10,
        special: 2,
        specialDesc: "Trụ bắn +2 (CD 0.5s)",
      },
    },
    uiBars: { hp: 4, atk: 3, spd: 3 },
    passive: {
      name: "Mạch Quá Tải",
      desc: "Duy trì tối đa 2 Pháo Tháp cùng lúc. Đòn đánh hoặc chiêu trúng Pháo Tháp của mình hồi 15% máu cho trụ và kích Quá Tải (+35% tốc bắn trong 3s); đứng trong vùng kiểm soát của trụ tăng +10% Tốc Chạy và +40% tốc hồi Điện Năng.",
    },
    skills: {
      lmb: {
        name: "Súng Mạch Hạt",
        desc: "Bắn đạn [Volt] tầm trung, nảy tia điện sang 1 kẻ địch gần nhất (50% sát thương) và kích hoạt Quá Tải khi bắn vào Pháo Tháp.",
      },
      charge: {
        name: "Pháo Xung Chấn Điện Từ (Giữ LMB)",
        desc: "Bắn tia laser xuyên giáp [Quake + Volt] phá mạnh Giáp Trắng, giảm 20% sát thương gây ra của Boss trong 3s, đồng thời khiến mọi Pháo Tháp bắn kèm 1 tia laser cường hóa về cùng mục tiêu.",
      },
      skill: {
        name: "Triển Khai Pháo Xung Kích (E · Chọn vùng + Phản lực)",
        desc: "Thả Pháo Tháp [Volt] tại điểm ngắm, gây nổ EMP đẩy lùi và làm chậm 30%. Nếu đang có quái áp sát quanh Kỹ Sư, kích thêm phản lực đẩy lùi bản thân ra xa an toàn.",
      },
      ult: {
        name: "Giao Thức Siêu Mạch (Q)",
        desc: "Gọi Drone Sắc Độ bay theo trong 7s bắn tia [Chroma + Volt] khóa mục tiêu ưu tiên, phát hào quang hồi máu theo giây cho Kỹ Sư, đồng đội và mọi Pháo Tháp, đồng thời nâng cấp mọi trụ thành Siêu Pháo Đạn Chùm.",
      },
    },
    primaryElement: "volt",
    difficulty: 3,
    traits: "Duy trì 2 Pháo Tháp Quá Tải · Giảm 20% sát thương Boss · Hồi máu tổ đội & Siêu Pháo",
    blurb: "Cơ Giới Sư làm chủ trận địa bằng 2 Pháo Tháp Mạch Quá Tải, tia laser phá giáp làm suy yếu Boss và Giao Thức Siêu Mạch nâng cấp trụ kèm hào quang hồi máu tổ đội.",
    previewFx: "lightning/zap-hit",
  },
  {
    id: "chroma_ranger",
    name: "CHROMA RANGER",
    vnName: "Xạ Thủ Tinh Linh",
    role: "Thả Diều Tầm Xa & Săn Boss",
    playstyleRef: "Vayne / Kai'Sa (MOBA) × Cung Thủ (MMORPG)",
    weaponType: "Cung & Nỏ",
    primaryElement: "wind",
    difficulty: 3,
    traits: "DPS tầm xa chuẩn xác · Kích nổ % MaxHP trị Boss · Lộn đặt lại đòn Song Tiễn",
    blurb: "Cung thủ săn Boss hàng đầu: thả diều orb-walk cực mượt, tích 3 phát kích nổ Điểm Yếu Sắc Độ theo % Máu tối đa và bứt tốc với Săn Mồi Sắc Độ.",
    accent: "#38e89e",
    secondary: "#ffe066",
    baseStats: {
      hp: 102,
      atk: 13,
      def: 2,
      spd: 116,
      crit: 18,
      critMult: 1.95,
      atkCooldown: 0.26,
      skillCooldown: 4.2,
      dashCooldown: 1.05,
    },
    statGrowth: {
      hp: 13,
      atk: 2.3,
      def: 0.5,
      crit: 0.7,
    },
    resource: {
      name: "Tập Trung",
      shortTag: "TT",
      color: "#38e89e",
      barGradient: "linear-gradient(180deg, #7bffc4 0%, #22c780 55%, #0f7e50 100%)",
      barShadow: "inset 0 1px 0 rgba(215, 255, 236, 0.52)",
      max: 120,
      perLevel: 3,
      regenPerSec: 26,
      regenDelay: 0.45,
      costs: {
        dash: 12,
        sprintPerSec: 3.5,
        charge: 16,
        skillE: 16,
        skillE2: 0,
      },
      passiveRefundDesc: "Nổ 3 tầng Điểm Yếu hồi +15 Tập Trung",
      overdriveGain: {
        lmb: 3.5,
        skillE: 10,
        special: 8,
        specialDesc: "Nổ Điểm Yếu +8",
      },
    },
    uiBars: { hp: 2, atk: 5, spd: 4 },
    passive: {
      name: "Điểm Yếu Sắc Độ",
      desc: "Đánh trúng cùng một mục tiêu 3 lần liên tiếp kích nổ Điểm Yếu, gây thêm sát thương [Wind] theo % Máu tối đa, hồi +15 Tập Trung, +8% Nộ [Q] và tăng +15% Tốc Đánh trong 3s (tối đa 3 tầng).",
    },
    skills: {
      lmb: {
        name: "Mũi Tên Tinh Linh",
        desc: "Bắn tên tốc độ bay cao, mượt khi vừa chạy vừa bắn (orb-walk), tích nhanh cộng dồn Điểm Yếu Sắc Độ.",
      },
      charge: {
        name: "Tiễn Xuyên Phá (Giữ LMB)",
        desc: "Kéo cung/nạp nỏ (tối đa 1.0s để tăng tầm & sát thương) bắn mũi tên xuyên toàn bộ kẻ địch trên 1 đường thẳng, cộng thêm chí mạng lên mục tiêu đang có >= 2 tầng Điểm Yếu.",
      },
      skill: {
        name: "Lộn Gió Bắn Xuyên (E)",
        desc: "Nhào lộn nhanh theo hướng di chuyển, lập tức đặt lại nhịp đánh thường và cường hóa đòn kế thành Song Tiễn (bắn 2 mũi tên liên tiếp, tích ngay 2 tầng Điểm Yếu & đẩy lùi nhẹ kẻ địch gần).",
      },
      ult: {
        name: "Săn Mồi Sắc Độ (Q)",
        desc: "Hóa trạng thái Thợ Săn trong 7s: +30% Tốc Đánh, +20% Tốc Chạy, +20% Xuyên Giáp, +15% tầm bắn, giảm 40% hồi chiêu E và mỗi phát bắn thường phóng thêm 1 mũi tên phụ tự tìm mục tiêu lân cận.",
      },
    },
    previewFx: "nature/vine-whip",
  },
];

export function getClassDef(id: ClassId): ClassDef {
  return CLASSES.find((c) => c.id === id) ?? CLASSES[0];
}

export function getClassResource(id: ClassId): ClassResourceProfile {
  return getClassDef(id).resource;
}

export function computeEffectiveResourceCost(baseCost: number, staminaCostPct = 0): number {
  if (!Number.isFinite(baseCost) || baseCost <= 0) return 0;
  const costFactor = Math.max(0.55, 1 + (staminaCostPct || 0) / 100);
  return Math.max(1, Math.round(baseCost * costFactor));
}
