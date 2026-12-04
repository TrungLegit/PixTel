export interface BeginnerStepDef {
  id: string;
  title: string;
  keyBadge: string;
  desc: string;
  touchInstruction?: string;
  touchGoalText?: string;
}

export type TutorialStep = BeginnerStepDef;

export const BEGINNER_PRACTICE_STEPS: readonly BeginnerStepDef[] = [
  {
    id: "move",
    title: "Di chuyển & Chạy bứt tốc",
    keyBadge: "WASD / Shift",
    desc: "Dùng W/A/S/D để di chuyển quanh Thị Trấn (giữ thêm Shift để chạy nhanh tiêu hao Vòng Thể Lực).",
    touchGoalText: "Joystick Trái / ⚡ CHẠY",
    touchInstruction:
      "Kéo Joystick bên trái để di chuyển quanh Thị Trấn (đẩy sát viền hoặc chạm ⚡ CHẠY để bứt tốc).",
  },
  {
    id: "combo3",
    title: "Chuỗi Đánh Thường 3 Nhịp",
    keyBadge: "LMB ×3",
    desc: "Nhấp Chuột Trái 3 nhịp liên tiếp (N1 → N2 → N3) để kích hoạt trạng thái Tụ Lực Tức Thời!",
    touchGoalText: "Chạm ⚔ ĐÁNH ×3",
    touchInstruction:
      "Chạm nút ⚔ ĐÁNH 3 nhịp liên tiếp (N1 → N2 → N3) để kích hoạt trạng thái Tụ Lực Tức Thời!",
  },
  {
    id: "charge",
    title: "Đòn Tụ Lực & Just-Charge",
    keyBadge: "Giữ LMB",
    desc: "Giữ Chuột Trái đến khi thanh lực dưới chân đầy sáng vàng/trắng rồi thả ra để tung đòn Tụ Lực!",
    touchGoalText: "Giữ ⚔ ĐÁNH",
    touchInstruction:
      "Giữ nút ⚔ ĐÁNH đến khi sáng vàng (NHẢ NGAY!) rồi thả để tung Tụ Lực (kéo ngón để ngắm 360°).",
  },
  {
    id: "dash",
    title: "Lướt Vô Địch (Chroma Dodge)",
    keyBadge: "Space",
    desc: "Nhấn Space để lướt nhanh có i-frame (né đòn trong 0.14s đầu kích hoạt Phản Kích Sắc Độ!).",
    touchGoalText: "💨 LƯỚT",
    touchInstruction:
      "Chạm nút 💨 LƯỚT để lướt nhanh có i-frame (né đòn trong 0.14s đầu kích hoạt Phản Kích Sắc Độ!).",
  },
  {
    id: "skill_e",
    title: "Kỹ Năng Vũ Khí [E]",
    keyBadge: "E / Chuột Phải",
    desc: "Mở Rương Tân Thủ [F] cạnh Quảng Trường để lấy & mặc Vũ Khí, rồi nhấn [E] (hoặc Chuột Phải) tung Kỹ Năng Vũ Khí!",
    touchGoalText: "🖐 [F] → ✦ [E] / 🔥 [Q]",
    touchInstruction:
      "Mở Rương Tân Thủ bằng nút 🖐 [F] cạnh Quảng Trường để mặc Vũ Khí, rồi chạm ✦ [E] (hoặc 🔥 [Q] khi đủ 100% Nộ)!",
  },
  {
    id: "world_ui",
    title: "Túi Đồ [I] hoặc Tương Tác [F]",
    keyBadge: "I hoặc F",
    desc: "Nhấn [I] kiểm tra 5 ô trang bị, hoặc lại gần Trưởng Làng Elian / Bia Ký và nhấn [F] để hoàn tất!",
    touchGoalText: "🎒 TÚI hoặc 🖐 [F]",
    touchInstruction:
      "Chạm ô 🎒 TÚI trên thanh dưới để kiểm tra 5 ô trang bị, hoặc lại gần Trưởng Làng Elian / Bia Ký và chạm 🖐 [F]!",
  },
];
