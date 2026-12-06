import type { CanonicalElement, ClassId } from "./types";

export interface ClassDef {
  id: ClassId;
  name: string;
  vnName: string;
  role: string;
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
  uiBars: { hp: number; atk: number; spd: number };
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
    role: "Đấu Sĩ Tiên Phong / Mở Giao Tranh",
    weaponType: "Kiếm & Khiên",
    accent: "#4be8ff",
    secondary: "#ffffff",
    baseStats: {
      hp: 150,
      atk: 13,
      def: 6,
      spd: 104,
      crit: 10,
      critMult: 1.8,
      atkCooldown: 0.34,
      skillCooldown: 4.5,
      dashCooldown: 1.25,
    },
    uiBars: { hp: 5, atk: 4, spd: 3 },
    skills: {
      lmb: {
        name: "Tam Liên Trảm",
        desc: "Combo 3 nhịp chém mượt vừa bước vừa đánh; đòn kết N3 bổ Chấn Động [Quake] phá Giáp Trắng diện rộng.",
      },
      charge: {
        name: "Thánh Kiếm Phá Địa (Giữ LMB)",
        desc: "Tụ quang bật nhảy bổ mạnh tạo sóng chấn động Lăng Kính [Prism] phá khiên và hất tung quái.",
      },
      skill: {
        name: "Xung Kích Khiên Lăng Kính (E)",
        desc: "Chiêu định hướng lao khiên mở giao tranh, dựng hộ thuẫn 1.0s & phóng tia Lăng Kính xuyên tuyến (đổi theo Vũ Khí).",
      },
      ult: {
        name: "Bão Kiếm Ánh Sáng (Q)",
        desc: "Xoay kiếm giải phóng bão cầu vồng [Prism + Quake] diện rộng, đẩy lùi & phá giáp cực mạnh.",
      },
    },
    primaryElement: "prism",
    difficulty: 2,
    traits: "Sinh lực cao · Lao khiên mở giao tranh · Phá giáp mạnh",
    blurb: "Hiệp sĩ tiên phong của Pháo Đài Lăng Kính. Khởi đầu với Kiếm Khiên Khởi Nguyên chuyên lao khiên định hướng, phản đòn và càn quét tuyến đầu.",
    previewFx: "pixtel/prism-storm",
  },
  {
    id: "chroma_mage",
    name: "CHROMA MAGE",
    vnName: "Pháp Sư Sắc Độ",
    role: "Pháp Sư Chọn Vùng / 9 Nguyên Tố",
    weaponType: "Trượng Phép",
    accent: "#ff66d8",
    secondary: "#ffee55",
    baseStats: {
      hp: 105,
      atk: 15,
      def: 2,
      spd: 108,
      crit: 14,
      critMult: 1.9,
      atkCooldown: 0.32,
      skillCooldown: 4.8,
      dashCooldown: 1.3,
    },
    uiBars: { hp: 3, atk: 5, spd: 3 },
    skills: {
      lmb: {
        name: "Ngũ Sắc Luân Chuyển",
        desc: "Xoay vòng Hỏa → Băng → Mộc → Lôi → Sắc Độ [Chroma], bắn mượt khi di chuyển để kích nổ chuỗi Phản Ứng!",
      },
      charge: {
        name: "Tam Nguyên Bộc Phát (Giữ LMB)",
        desc: "Tụ lực phóng chùm 3 cầu phép Hỏa - Băng - Gió [Wind] kích hoạt phản ứng kép tức thì.",
      },
      skill: {
        name: "Tinh Trận Bùng Nổ (E)",
        desc: "Chiêu chọn vùng tại vị trí con trỏ/kéo ngắm: kéo gom, trói chân & kích nổ trận đồ tinh thể + tăng tốc lùi kite.",
      },
      ult: {
        name: "Mưa Thiên Thạch Thất Sắc (Q)",
        desc: "Giáng mưa thiên thạch Hỏa - Sắc Độ - Lăng Kính tạo chuỗi nổ cầu vồng khôi phục màu.",
      },
    },
    primaryElement: "chroma",
    difficulty: 3,
    traits: "Chọn vùng khống chế · Sát thương phép lớn · Thả diều tầm xa",
    blurb: "Pháp sư cổ tự kiểm soát chiến trường bằng các kỹ năng chọn vùng chuẩn xác từ xa, liên tục xoay chuyển 9 nguyên tố để kích nổ phản ứng.",
    previewFx: "arcane/star-fall",
  },
  {
    id: "bit_rogue",
    name: "BIT ROGUE",
    vnName: "Sát Thủ Điểm Ảnh",
    role: "Sát Thủ Hit & Run / Chí Mạng",
    weaponType: "Song Đao",
    accent: "#ff2e63",
    secondary: "#2ef2ff",
    baseStats: {
      hp: 102,
      atk: 14,
      def: 3,
      spd: 124,
      crit: 20,
      critMult: 2.05,
      atkCooldown: 0.23,
      skillCooldown: 3.8,
      dashCooldown: 0.95,
    },
    uiBars: { hp: 2, atk: 5, spd: 5 },
    skills: {
      lmb: {
        name: "Song Đao Phong Ảnh",
        desc: "Chém song đao siêu nhanh vừa di chuyển vừa áp sát; đòn kết N3 xoay lốc Gió [Wind] 360° khuếch tán Ấn!",
      },
      charge: {
        name: "Quạt Phi Tiêu Gió (Giữ LMB)",
        desc: "Phóng 5 phi tiêu điểm ảnh tỏa quạt hệ Gió [Wind], chí mạng cao khi đánh từ sau lưng.",
      },
      skill: {
        name: "Ảnh Kích Hồi Đao (E)",
        desc: "Hit & Run: lướt chém định hướng xuyên địch, gieo Dấu Ấn Bóng Tối nổ trễ & tăng tốc chạy để thoát giao tranh.",
      },
      ult: {
        name: "Phân Thân Ảo Ảnh (Q)",
        desc: "Triệu hồi phân thân đồng bộ đòn đánh, +100% tốc đánh & +25% Crit trong 6s.",
      },
    },
    primaryElement: "void",
    difficulty: 4,
    traits: "Siêu cơ động · Lướt hồi nhanh · Dồn sát thương Hit & Run",
    blurb: "Sát thủ bóng đêm sở hữu tốc chạy và hồi chiêu lướt nhanh nhất, chuyên lướt định hướng gieo dấu ấn nổ rồi rút lui chớp nhoáng.",
    previewFx: "melee/spin-slash",
  },
  {
    id: "pixel_tinker",
    name: "PIXEL TINKER",
    vnName: "Kỹ Sư Mạch Sáng",
    role: "Kiểm Soát Vùng / Pháo Tháp & Xung Kích",
    weaponType: "Pháo Hạt",
    accent: "#44ee88",
    secondary: "#ffe066",
    baseStats: {
      hp: 118,
      atk: 13,
      def: 4,
      spd: 110,
      crit: 12,
      critMult: 1.85,
      atkCooldown: 0.24,
      skillCooldown: 4.6,
      dashCooldown: 1.2,
    },
    uiBars: { hp: 4, atk: 4, spd: 4 },
    skills: {
      lmb: {
        name: "Súng Mạch Hạt",
        desc: "Bắn đạn Lôi [Volt] tầm xa siêu mượt; bắn trúng Trụ của mình để hồi máu & kích Quá Tải tốc bắn!",
      },
      charge: {
        name: "Pháo Địa Chấn Từ Trường (Giữ LMB)",
        desc: "Bắn tia xuyên giáp hệ Chấn Động [Quake], phá mạnh Bleach Shield & Overclock mọi trụ.",
      },
      skill: {
        name: "Triển Khai Pháo Xung Kích (E)",
        desc: "Chọn vùng thả Pháo Tháp tại điểm ngắm, gây nổ EMP đẩy lùi quái & tự bật lùi an toàn nếu bị áp sát.",
      },
      ult: {
        name: "Drone Sắc Độ Quá Tải (Q)",
        desc: "Triệu hồi Drone xả tia Sắc Độ [Chroma] & Lôi, hồi máu liên tục cho bản thân và toàn bộ pháo tháp.",
      },
    },
    primaryElement: "volt",
    difficulty: 3,
    traits: "Chọn vùng thả Pháo · Tự bật lùi · Làm chủ chiến trường",
    blurb: "Kỹ sư chế tạo tinh anh chuyên chọn điểm thả Pháo Xung Kích khóa góc, kết hợp hỏa lực tầm xa và Drone quá tải.",
    previewFx: "lightning/zap-hit",
  },
  {
    id: "chroma_ranger",
    name: "CHROMA RANGER",
    vnName: "Xạ Thủ Tinh Linh",
    role: "Xạ Thủ Hit & Run / Chí Mạng Tầm Xa",
    weaponType: "Cung & Nỏ",
    primaryElement: "wind",
    difficulty: 3,
    traits: "Thả diều mượt · Lộn bắn định hướng · Chí mạng bùng nổ",
    blurb: "Xạ thủ linh hoạt bậc thầy thả diều: khởi đầu với Cung Gió Tinh Linh, lộn né kết hợp bắn mũi tên xuyên định hướng cực đã tay.",
    accent: "#38e89e",
    secondary: "#ffe066",
    baseStats: {
      hp: 108,
      atk: 14,
      def: 2,
      spd: 118,
      crit: 18,
      critMult: 1.95,
      atkCooldown: 0.38,
      skillCooldown: 4.0,
      dashCooldown: 1.05,
    },
    uiBars: { hp: 2, atk: 5, spd: 5 },
    skills: {
      lmb: {
        name: "Mũi Tên Tinh Linh",
        desc: "Vừa di chuyển vừa bắn siêu mượt; trúng liên tiếp tích Chuỗi Chính Xác (+Tốc Đánh & Crit) và kích Điểm Yếu Boss!",
      },
      charge: {
        name: "Tên Xuyên Phá (Giữ LMB)",
        desc: "Kéo dây Cung hoặc nạp Nỏ phóng mũi tên xuyên giáp tầm xa, phá điểm yếu & gây chí mạng vượt trội.",
      },
      skill: {
        name: "Lộn Gió Bắn Xuyên (E)",
        desc: "Hit & Run: lộn né theo hướng di chuyển đồng thời bắn mũi tên xuyên định hướng về mục tiêu + cường hóa đòn kế.",
      },
      ult: {
        name: "Chromatic Hunt — Săn Mồi Sắc Độ (Q)",
        desc: "Bộc phát Hào Quang Săn Mồi: tăng mạnh tốc đánh, tốc chạy, chí mạng, xuyên giáp và giảm hồi chiêu Lướt!",
      },
    },
    previewFx: "nature/vine-whip",
  },
];

export function getClassDef(id: ClassId): ClassDef {
  return CLASSES.find((c) => c.id === id) ?? CLASSES[0];
}
