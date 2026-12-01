export interface BeginnerStepDef {
  id: string;
  title: string;
  keyBadge: string;
  desc: string;
}

export const BEGINNER_PRACTICE_STEPS: readonly BeginnerStepDef[] = [
  {
    id: "move",
    title: "Di chuyển & Chạy bứt tốc",
    keyBadge: "WASD / Shift",
    desc: "Dùng W/A/S/D để di chuyển quanh Thị Trấn (giữ thêm Shift để chạy nhanh tiêu hao Vòng Thể Lực).",
  },
  {
    id: "combo3",
    title: "Chuỗi Đánh Thường 3 Nhịp",
    keyBadge: "LMB ×3",
    desc: "Nhấp Chuột Trái 3 nhịp liên tiếp (N1 → N2 → N3) để kích hoạt trạng thái Tụ Lực Tức Thời!",
  },
  {
    id: "charge",
    title: "Đòn Tụ Lực & Just-Charge",
    keyBadge: "Giữ LMB",
    desc: "Giữ Chuột Trái đến khi thanh lực dưới chân đầy sáng vàng/trắng rồi thả ra để tung đòn Tụ Lực!",
  },
  {
    id: "dash",
    title: "Lướt Vô Địch (Chroma Dodge)",
    keyBadge: "Space",
    desc: "Nhấn Space để lướt nhanh có i-frame (né đòn trong 0.14s đầu kích hoạt Phản Kích Sắc Độ!).",
  },
  {
    id: "skill_e",
    title: "Kỹ Năng Vũ Khí [E]",
    keyBadge: "E / Chuột Phải",
    desc: "Mở Rương Tân Thủ [F] cạnh Quảng Trường để lấy & mặc Vũ Khí, rồi nhấn [E] (hoặc Chuột Phải) tung Kỹ Năng Vũ Khí!",
  },
  {
    id: "world_ui",
    title: "Túi Đồ [I] hoặc Tương Tác [F]",
    keyBadge: "I hoặc F",
    desc: "Nhấn [I] kiểm tra 5 ô trang bị, hoặc lại gần Trưởng Làng Elian / Bia Ký và nhấn [F] để hoàn tất!",
  },
];
