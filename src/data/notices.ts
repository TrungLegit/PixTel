export interface GameNotice {
  readonly id: string;
  readonly tag: string;
  readonly date: string;
  readonly title: string;
  readonly paragraphs: readonly string[];
}

export const GAME_NOTICES: readonly GameNotice[] = [
  {
    id: "notice_v42_onboarding",
    tag: "CẬP NHẬT",
    date: "2026-12-05",
    title: "Cổng Khởi Hành Aethel-16 & Tạo Nhân Vật Mới",
    paragraphs: [
      "Chào mừng các Lữ Khách đến với PIXTEL 16-Bit Action RPG!",
      "Hệ thống Tài Khoản, Khách (Guest) và Tạo Nhân Vật (5 Hệ Phái · Nam/Nữ) đã sẵn sàng.",
      "Tên nhân vật chỉ được đặt MỘT LẦN khi khởi tạo. Nếu muốn đổi tên về sau, hãy tìm Vé Đổi Tên tại Cửa Hàng Thương Nhân Mira trong Thị Trấn Khởi Nguyên.",
    ],
  },
  {
    id: "notice_coop_guide",
    tag: "CO-OP",
    date: "2026-12-05",
    title: "Tổ Đội 2–4 Người & Link Mời Nhanh",
    paragraphs: [
      "Hỗ trợ chơi chung qua Mã Phòng 6 ký tự hoặc link mời ?room=CODE ngay trên trình duyệt PC & Mobile PWA.",
      "Tân thủ vào Sân Tập Khởi Nguyên sẽ tự trang bị Vũ Khí Sơ Khai; nếu bỏ qua sân tập, hãy mở Rương Tân Thủ [F] tại Thị Trấn Khởi Nguyên để nhận vũ khí đầu tiên của hệ phái.",
    ],
  },
];
