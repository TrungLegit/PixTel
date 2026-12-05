import { DEFAULT_HERO_NAME, isProfanePlayerName, MAX_PLAYER_NAME_LENGTH, sanitizePlayerName } from "./playerName";

export type RandomNameCategory =
  | "casual_excuse"
  | "deadpan_mood"
  | "everyday_folks"
  | "street_cravings"
  | "folk_wuxia"
  | "lobby_en"
  | "classic_fantasy";

export interface RandomHeroNameEntry {
  readonly name: string;
  readonly category: RandomNameCategory;
}

export interface RandomHeroNameRoll {
  readonly name: string;
  readonly category: RandomNameCategory;
}

/**
 * 220 natural, deadpan, relatable & effortlessly chaotic IGNs inspired by real
 * Vietnamese & international gamer lobbies — zero forced "[RPG Title] + [Object]" templates.
 */
export const CURATED_RANDOM_HERO_NAMES: readonly RandomHeroNameEntry[] = [
  // 1. Thoại tỉnh bơ / Lý do lý trấu trong trận (Casual in-game excuses & banter)
  { name: "Ơ Kìa Đừng Đánh", category: "casual_excuse" },
  { name: "Từ Từ Nói Chuyện", category: "casual_excuse" },
  { name: "Khoan Đã Anh Ơi", category: "casual_excuse" },
  { name: "Tha Em Lần Này", category: "casual_excuse" },
  { name: "Xin Đừng Rủ Nữa", category: "casual_excuse" },
  { name: "Mới Tải Hôm Qua", category: "casual_excuse" },
  { name: "Chơi Nốt Ván Ngủ", category: "casual_excuse" },
  { name: "Mẹ Gọi Đi Ngủ", category: "casual_excuse" },
  { name: "Vào Xem Thôi Nhé", category: "casual_excuse" },
  { name: "Đừng Nhìn Em Đánh", category: "casual_excuse" },
  { name: "Bấm Nhầm Nút Thôi", category: "casual_excuse" },
  { name: "Mạng Nhà Hơi Lag", category: "casual_excuse" },
  { name: "Chơi Bằng Touchpad", category: "casual_excuse" },
  { name: "Tay Đang Bưng Bát", category: "casual_excuse" },
  { name: "Vừa Chơi Vừa Khóc", category: "casual_excuse" },
  { name: "Đang Họp Tắt Mic", category: "casual_excuse" },
  { name: "Sếp Đứng Sau Lưng", category: "casual_excuse" },
  { name: "Trốn Việc Tí Thôi", category: "casual_excuse" },
  { name: "Mai Phải Đi Làm", category: "casual_excuse" },
  { name: "Chưa Học Bài Luôn", category: "casual_excuse" },
  { name: "Quên Tắt Bếp Rồi", category: "casual_excuse" },
  { name: "Đợi Tí Ra Mở Cửa", category: "casual_excuse" },
  { name: "Shipper Gọi Dưới Nhà", category: "casual_excuse" },
  { name: "Chạy Trước Tính Sau", category: "casual_excuse" },
  { name: "Thấy Đông Là Chạy", category: "casual_excuse" },
  { name: "Cứu Được Thì Cứu", category: "casual_excuse" },
  { name: "Ai Mượn Mà Cứu", category: "casual_excuse" },
  { name: "Tự Lo Thân Đi", category: "casual_excuse" },
  { name: "Đứng Sau Lưng Nhé", category: "casual_excuse" },
  { name: "Nhường Bạn Lên Trước", category: "casual_excuse" },
  { name: "Bình Tĩnh Đừng Nóng", category: "casual_excuse" },
  { name: "Đánh Nhẹ Tay Thôi", category: "casual_excuse" },
  { name: "Chỗ Này Hơi Đông", category: "casual_excuse" },
  { name: "Đi Lộn Đường Rồi", category: "casual_excuse" },
  { name: "Ơ Sao Chết Rồi", category: "casual_excuse" },
  { name: "Ủa Ai Đánh Vậy", category: "casual_excuse" },
  { name: "Chưa Kịp Bấm Máu", category: "casual_excuse" },
  { name: "Hết Sạch Tiền Rồi", category: "casual_excuse" },
  { name: "Cho Vay Năm Chục", category: "casual_excuse" },
  { name: "Trả Tiền Hôm Trước", category: "casual_excuse" },
  { name: "Đừng Đổ Tại Em", category: "casual_excuse" },
  { name: "Tại Bàn Phím Kẹt", category: "casual_excuse" },
  { name: "Chuột Hết Pin Rồi", category: "casual_excuse" },
  { name: "Đang Ăn Đợi Tí", category: "casual_excuse" },
  { name: "Mắt Cận Quên Kính", category: "casual_excuse" },
  { name: "Bình Máu Để Quên", category: "casual_excuse" },
  { name: "Đánh Xong Đi Ngủ", category: "casual_excuse" },
  { name: "Rủ Thêm Người Đi", category: "casual_excuse" },

  // 2. Tâm trạng bất ổn / Đặt đại cho xong (Deadpan moods & meta placeholders)
  { name: "Tâm Lý Không Ổn", category: "deadpan_mood" },
  { name: "Đầu Óc Trống Rỗng", category: "deadpan_mood" },
  { name: "Tự Nhiên Thấy Mệt", category: "deadpan_mood" },
  { name: "Cười Trừ Cho Qua", category: "deadpan_mood" },
  { name: "Mất Ngủ Kinh Niên", category: "deadpan_mood" },
  { name: "Sống Nhờ Cà Phê", category: "deadpan_mood" },
  { name: "Đau Lưng Mỗi Sáng", category: "deadpan_mood" },
  { name: "Hết Thuốc Chữa Rồi", category: "deadpan_mood" },
  { name: "Còn Thở Còn Gỡ", category: "deadpan_mood" },
  { name: "Biết Thế Ở Nhà", category: "deadpan_mood" },
  { name: "Rảnh Quá Hóa Rồ", category: "deadpan_mood" },
  { name: "Hiền Nhưng Cục Súc", category: "deadpan_mood" },
  { name: "Nhìn Mặt Thấy Ghét", category: "deadpan_mood" },
  { name: "Sống Nội Tâm Hay Quạu", category: "deadpan_mood" },
  { name: "Thở Thôi Cũng Mệt", category: "deadpan_mood" },
  { name: "Ngồi Im Cũng Dính", category: "deadpan_mood" },
  { name: "Người Chơi Hệ Thở", category: "deadpan_mood" },
  { name: "Không Biết Đặt Gì", category: "deadpan_mood" },
  { name: "Tên Này Đã Tồn Tại", category: "deadpan_mood" },
  { name: "Đặt Đại Cái Tên", category: "deadpan_mood" },
  { name: "Lười Nghĩ Tên Quá", category: "deadpan_mood" },
  { name: "Một Đống Bùi Nhùi", category: "deadpan_mood" },
  { name: "Khóc Trong Im Lặng", category: "deadpan_mood" },
  { name: "Buồn Ngủ Quá Trời", category: "deadpan_mood" },
  { name: "Ba Giờ Sáng Rồi", category: "deadpan_mood" },
  { name: "Chưa Ăn Sáng Luôn", category: "deadpan_mood" },
  { name: "Đói Quá Hoa Mắt", category: "deadpan_mood" },
  { name: "Hơi Bị Đa Nghi", category: "deadpan_mood" },
  { name: "Hay Quên Mật Khẩu", category: "deadpan_mood" },
  { name: "Não Cá Vàng Thật", category: "deadpan_mood" },
  { name: "Vạn Sự Tùy Duyên", category: "deadpan_mood" },
  { name: "Tới Đâu Hay Tới Đó", category: "deadpan_mood" },
  { name: "Thôi Kệ Đi Mà", category: "deadpan_mood" },
  { name: "Người Lớn Hay Khóc", category: "deadpan_mood" },
  { name: "Sáng Thứ Hai Mệt", category: "deadpan_mood" },
  { name: "Ví Rỗng Đầu Tháng", category: "deadpan_mood" },
  { name: "Lương Chưa Về Nữa", category: "deadpan_mood" },
  { name: "Nợ Môn Chưa Trả", category: "deadpan_mood" },
  { name: "Sắp Trễ Deadline", category: "deadpan_mood" },
  { name: "Tối Nay Ăn Gì", category: "deadpan_mood" },
  { name: "Người Hơi Ngang Ngược", category: "deadpan_mood" },
  { name: "Tính Tình Thất Thường", category: "deadpan_mood" },
  { name: "Khó Ở Từ Bé", category: "deadpan_mood" },
  { name: "Chán Chả Buồn Nói", category: "deadpan_mood" },

  // 3. Nhân vật đời thường đi lạc vào hầm ngục (Everyday folks)
  { name: "Chú Bảo Vệ Ca Đêm", category: "everyday_folks" },
  { name: "Ông Chú Viettel", category: "everyday_folks" },
  { name: "Bác Xe Ôm Đầu Ngõ", category: "everyday_folks" },
  { name: "Cô Hàng Nước Đầu Ngõ", category: "everyday_folks" },
  { name: "Chủ Trọ Thu Tiền", category: "everyday_folks" },
  { name: "Bà Hàng Xóm Hay Hỏi", category: "everyday_folks" },
  { name: "Tổ Trưởng Dân Phố", category: "everyday_folks" },
  { name: "Cô Giáo Chủ Nhiệm", category: "everyday_folks" },
  { name: "Thằng Em Họ Lớp 5", category: "everyday_folks" },
  { name: "Con Nhà Người Ta", category: "everyday_folks" },
  { name: "Sinh Viên Năm Bảy", category: "everyday_folks" },
  { name: "Nhân Viên Thử Việc", category: "everyday_folks" },
  { name: "Khách Quen Quán Net", category: "everyday_folks" },
  { name: "Người Qua Đường B", category: "everyday_folks" },
  { name: "Khán Giả Ngồi Xem", category: "everyday_folks" },
  { name: "Quần Chúng Ăn Dưa", category: "everyday_folks" },
  { name: "Bạn Thân Khác Giới", category: "everyday_folks" },
  { name: "Người Yêu Cũ Của Bạn", category: "everyday_folks" },
  { name: "Âm Binh Đầu Ngõ", category: "everyday_folks" },
  { name: "Cô Hồn Tháng Bảy", category: "everyday_folks" },
  { name: "Báo Con Xa Mẹ", category: "everyday_folks" },
  { name: "Con Sen Của Mèo", category: "everyday_folks" },
  { name: "Anh Thợ Sửa Ống Nước", category: "everyday_folks" },
  { name: "Anh Thợ Sửa Điều Hòa", category: "everyday_folks" },
  { name: "Chị Chủ Quán Bún", category: "everyday_folks" },
  { name: "Ông Hàng Xóm Hát Loa", category: "everyday_folks" },
  { name: "Đứa Ngồi Bàn Cuối", category: "everyday_folks" },
  { name: "Lớp Trưởng Đi Muộn", category: "everyday_folks" },
  { name: "Thực Tập Không Lương", category: "everyday_folks" },
  { name: "Người Tốt Việc Tốt", category: "everyday_folks" },
  { name: "Công Dân Gương Mẫu", category: "everyday_folks" },
  { name: "Thành Phần Bất Hảo", category: "everyday_folks" },
  { name: "Nạn Nhân Của Gacha", category: "everyday_folks" },
  { name: "Tấm Chiếu Mới Tinh", category: "everyday_folks" },

  // 4. Quán xá / Đồ ăn vỉa hè tự nhiên (Natural street-food cravings)
  { name: "Cho Xin Ít Hành", category: "street_cravings" },
  { name: "Không Ăn Được Hành", category: "street_cravings" },
  { name: "Phở Tái Không Hành", category: "street_cravings" },
  { name: "Bún Đậu Mắm Tôm", category: "street_cravings" },
  { name: "Vịt Lộn Xào Me", category: "street_cravings" },
  { name: "Cà Phê Sữa Ít Đá", category: "street_cravings" },
  { name: "Trà Đá Hai Nghìn", category: "street_cravings" },
  { name: "Mì Tôm Hai Trứng", category: "street_cravings" },
  { name: "Bánh Mì Không Rau", category: "street_cravings" },
  { name: "Nước Mía Siêu To", category: "street_cravings" },
  { name: "Ốc Luộc Lá Chanh", category: "street_cravings" },
  { name: "Cháo Lòng Buổi Sáng", category: "street_cravings" },
  { name: "Trà Sữa Ít Đường", category: "street_cravings" },
  { name: "Say Cà Phê Sữa", category: "street_cravings" },
  { name: "Thèm Bún Bò Huế", category: "street_cravings" },
  { name: "Làm Bát Phở Đã", category: "street_cravings" },
  { name: "Ăn Xong Tính Tiếp", category: "street_cravings" },
  { name: "Nước Lọc Cầm Hơi", category: "street_cravings" },
  { name: "Bò Húc Đỡ Buồn Ngủ", category: "street_cravings" },
  { name: "Đậu Phụ Mắm Tôm", category: "street_cravings" },
  { name: "Cơm Rang Dưa Bò", category: "street_cravings" },
  { name: "Bánh Tráng Không Hành", category: "street_cravings" },
  { name: "Rau Má Đậu Xanh", category: "street_cravings" },
  { name: "Sữa Chua Trân Châu", category: "street_cravings" },
  { name: "Nem Chua Rán Nóng", category: "street_cravings" },
  { name: "Trà Chanh Chém Gió", category: "street_cravings" },

  // 5. Kiếm hiệp / Cổ trang lầy tự nhiên (Casual Wuxia & folk humor)
  { name: "Tại Hạ Xin Kiếu", category: "folk_wuxia" },
  { name: "Cáo Từ Không Tiễn", category: "folk_wuxia" },
  { name: "Vô Danh Tiểu Tốt", category: "folk_wuxia" },
  { name: "Lãng Khách Đi Lạc", category: "folk_wuxia" },
  { name: "Cao Nhân Rởm Đời", category: "folk_wuxia" },
  { name: "Giang Hồ Mõm", category: "folk_wuxia" },
  { name: "Tiểu Nhị Tính Tiền", category: "folk_wuxia" },
  { name: "Chưởng Môn Bỏ Trốn", category: "folk_wuxia" },
  { name: "Sư Phụ Bảo Chạy", category: "folk_wuxia" },
  { name: "Ra Đường Quên Kiếm", category: "folk_wuxia" },
  { name: "Hiệp Khách Lương Khô", category: "folk_wuxia" },
  { name: "Độc Hành Sợ Ma", category: "folk_wuxia" },
  { name: "Kẻ Qua Đường Thôi", category: "folk_wuxia" },
  { name: "Ăn Mày Cầm Gậy", category: "folk_wuxia" },
  { name: "Đạo Sĩ Ngủ Gật", category: "folk_wuxia" },
  { name: "Thích Khách Sợ Độ Cao", category: "folk_wuxia" },
  { name: "Kiếm Khách Cận Thị", category: "folk_wuxia" },
  { name: "Cao Thủ Hết Thời", category: "folk_wuxia" },
  { name: "Bần Đạo Xin Nhường", category: "folk_wuxia" },
  { name: "Hảo Hán Sợ Vợ", category: "folk_wuxia" },
  { name: "Lão Ngoan Đồng", category: "folk_wuxia" },
  { name: "Độc Cô Cầu Bại Trận", category: "folk_wuxia" },

  // 6. Nick tiếng Anh kiểu Lobby thật (Real Steam / Valorant / Discord handles)
  { name: "my cat stepped on q", category: "lobby_en" },
  { name: "playing on toaster", category: "lobby_en" },
  { name: "lagging irl", category: "lobby_en" },
  { name: "send help pls", category: "lobby_en" },
  { name: "wrong button sry", category: "lobby_en" },
  { name: "who pulled the boss", category: "lobby_en" },
  { name: "just here to mine", category: "lobby_en" },
  { name: "touch grass later", category: "lobby_en" },
  { name: "wifi from neighbor", category: "lobby_en" },
  { name: "sleep deprived", category: "lobby_en" },
  { name: "no brain just vibes", category: "lobby_en" },
  { name: "paid actor", category: "lobby_en" },
  { name: "i miss every skill", category: "lobby_en" },
  { name: "brb mom calling", category: "lobby_en" },
  { name: "afk getting food", category: "lobby_en" },
  { name: "certified yapper", category: "lobby_en" },
  { name: "loot goblin", category: "lobby_en" },
  { name: "first time playing", category: "lobby_en" },
  { name: "carry me pls", category: "lobby_en" },
  { name: "out of stamina", category: "lobby_en" },
  { name: "alt f4 enjoyer", category: "lobby_en" },
  { name: "ping 999ms", category: "lobby_en" },
  { name: "keyboard unplugged", category: "lobby_en" },
  { name: "healing the boss", category: "lobby_en" },
  { name: "floor pov", category: "lobby_en" },
  { name: "professional bait", category: "lobby_en" },
  { name: "zero thoughts", category: "lobby_en" },
  { name: "need coffee asap", category: "lobby_en" },

  // 7. Tên RPG ngắn gọn, cổ điển (Classic fantasy names)
  { name: "Aetherion", category: "classic_fantasy" },
  { name: "Kaelen", category: "classic_fantasy" },
  { name: "Quang Khải", category: "classic_fantasy" },
  { name: "Tinh Vân", category: "classic_fantasy" },
  { name: "Lăng Kính Sư", category: "classic_fantasy" },
  { name: "Hỏa Long", category: "classic_fantasy" },
  { name: "Sắc Ảnh", category: "classic_fantasy" },
  { name: "Bạch Vũ", category: "classic_fantasy" },
  { name: "Cầu Vồng", category: "classic_fantasy" },
  { name: "Thiên Phong", category: "classic_fantasy" },
  { name: "Lục Bảo", category: "classic_fantasy" },
  { name: "Vệ Binh Lam", category: "classic_fantasy" },
  { name: "Mặc Vũ", category: "classic_fantasy" },
  { name: "Vân Du", category: "classic_fantasy" },
  { name: "Huyền Ảnh", category: "classic_fantasy" },
  { name: "Linh Quang", category: "classic_fantasy" },
  { name: "Phong Hành", category: "classic_fantasy" },
  { name: "Nguyệt Ảnh", category: "classic_fantasy" },
];

export const RANDOM_HERO_NAMES: readonly string[] = CURATED_RANDOM_HERO_NAMES.map((entry) => entry.name);

function isValidEntry(name: string): boolean {
  return (
    Boolean(name) &&
    name.length <= MAX_PLAYER_NAME_LENGTH &&
    !isProfanePlayerName(name) &&
    sanitizePlayerName(name, "") === name
  );
}

export function countPossibleRandomHeroNames(): number {
  const unique = new Set<string>();
  for (const entry of CURATED_RANDOM_HERO_NAMES) {
    if (isValidEntry(entry.name)) unique.add(entry.name);
  }
  return unique.size;
}

/**
 * Fisher-Yates shuffled deck roller so every click returns a genuinely random,
 * natural name without repeats until the entire 220-name deck is exhausted,
 * while avoiding back-to-back picks from the same category when possible.
 */
export class RandomHeroNameRoller {
  private deck: RandomHeroNameEntry[] = [];
  private lastCategory: RandomNameCategory | null = null;
  private readonly rng: () => number;

  constructor(opts?: { rng?: () => number }) {
    this.rng = opts?.rng ?? Math.random;
  }

  private _refillDeck() {
    this.deck = CURATED_RANDOM_HERO_NAMES.filter((e) => isValidEntry(e.name));
    for (let i = this.deck.length - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(this.rng() * (i + 1)));
      const tmp = this.deck[i];
      this.deck[i] = this.deck[j];
      this.deck[j] = tmp;
    }
  }

  roll(currentName?: string): RandomHeroNameRoll {
    const trimmedCurrent = (currentName ?? "").trim();
    if (this.deck.length === 0) {
      this._refillDeck();
    }

    // Prefer an entry in the shuffled deck that differs from currentName and lastCategory
    let idx = this.deck.findIndex(
      (entry) => entry.name !== trimmedCurrent && entry.category !== this.lastCategory
    );
    if (idx === -1) {
      idx = this.deck.findIndex((entry) => entry.name !== trimmedCurrent);
    }
    if (idx === -1) {
      this._refillDeck();
      idx = this.deck.findIndex((entry) => entry.name !== trimmedCurrent);
    }

    const picked = idx >= 0 ? this.deck.splice(idx, 1)[0] : { name: DEFAULT_HERO_NAME, category: "classic_fantasy" as const };
    this.lastCategory = picked.category;
    return {
      name: sanitizePlayerName(picked.name, DEFAULT_HERO_NAME),
      category: picked.category,
    };
  }
}

const defaultRoller = new RandomHeroNameRoller();

export function rollRandomHeroName(currentName?: string): RandomHeroNameRoll {
  return defaultRoller.roll(currentName);
}
