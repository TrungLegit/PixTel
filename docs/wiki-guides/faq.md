# Câu Hỏi Thường Gặp (FAQ)

Tổng hợp lời giải đáp nhanh, chính xác theo cơ chế thực tế của **PIXTEL** về Tài khoản & Guest, Cloud Save, Túi Đồ đầy & Hòm Thư, Pity Rương Gacha / Boss và cài đặt PWA Mobile.

## Mục Lục Nhanh

- [1. Tài Khoản Supabase Khác Gì Với Chế Độ Guest / Offline?](#1-tai-khoan-supabase-khac-gi-voi-che-do-guest-offline)
- [2. Cloud Save, Nhập Save Local Cũ & Backup Hoạt Động Ra Sao?](#2-cloud-save-nhap-save-local-cu-backup-hoat-dong-ra-sao)
- [3. Túi Đồ Đầy (40–80 Ô), Rương Cá Nhân & Hòm Thư Có Bị Mất Đồ Không?](#3-tui-do-day-40-80-o-ruong-ca-nhan-hom-thu-co-bi-mat-do-khong)
- [4. Cơ Chế Pity Rương Gacha [K] & Pity Rơi Đồ Map / Boss?](#4-co-che-pity-ruong-gacha-k-pity-roi-do-map-boss)
- [5. Chơi Trên Điện Thoại & Cài Đặt PWA Fullscreen Như Thế Nào?](#5-choi-tren-dien-thoai-cai-dat-pwa-fullscreen-nhu-the-nao)
- [6. Các Thắc Mắc Nhanh Khác (Đổi Class, Co-op, Lỗi Kết Nối)](#6-cac-thac-mac-nhanh-khac-doi-class-co-op-loi-ket-noi)

---

## 1. Tài Khoản Supabase Khác Gì Với Chế Độ Guest / Offline?

| Tính Năng | Chế Độ Guest / Offline | Tài Khoản Supabase (`Email + Username`) |
| :--- | :--- | :--- |
| **Bắt đầu chơi ngay** | Có, không cần đăng ký | Đăng ký email & chọn username duy nhất (`3–20` ký tự `A-Z0-9_`) |
| **Lưu tiến trình** | Chỉ tạm thời trong `sessionStorage` / RAM (`GUEST · KHÔNG LƯU VĨNH VIỄN`, đóng tab là mất!) | Tự động lưu theo tài khoản + **Cloud Save** lên Postgres (`64 KB`, kiểm tra `version`) |
| **5 Shard Gateway (`50` người/shard)** | Không kết nối | Vào `aethel-1`..`aethel-5`, thấy người chơi cùng bản đồ/instance (`<= 20` người) |
| **Co-op Tổ Đội `[P]`** | Có (tạo/vào phòng WebRTC P2P bằng mã 6 ký tự) | Có (cả WebRTC P2P & Dedicated WebSocket) |
| **Chat công cộng (`Thế Giới`, `Khu Vực`, `Thì Thầm`)** | Không (chỉ dùng được chat `Tổ Đội` khi vào phòng Co-op) | Đầy đủ cả **5 kênh** kể cả `Bang Hội` |
| **Trade Escrow, Bang Hội `[G]`, Điểm Danh UTC+7, Hòm Thư, Gift Code** | Không | Đầy đủ 100% |

> [!WARNING]
> Ở chế độ Guest, nút lưu thủ công bị vô hiệu hóa và game **không ghi save Guest vào `localStorage`** để tránh trộn lẫn dữ liệu. Nếu muốn chơi nhiều ngày, hãy đăng ký tài khoản ngay từ màn hình chính!

---

## 2. Cloud Save, Nhập Save Local Cũ & Backup Hoạt Động Ra Sao?

- **Đồng bộ tự động:** Khi đã đăng nhập, mọi thay đổi quan trọng được xếp hàng lưu Cloud sau **`1.5 giây`** và auto-flush mỗi **`45 giây`** kèm khóa `Idempotency-Key` + kiểm tra `version` chống ghi đè chéo.
- **Nhập Save Local cũ (Migration):** Nếu bạn từng chơi từ phiên bản trình duyệt cũ trước khi đăng nhập, save cũ được giữ an toàn theo scope tài khoản. Khi vào game bạn có thể chủ động bấm **Nhập Save Local** để đẩy lên Cloud mà không bị ghi đè mất tiến trình.
- **Di trú Save cũ (`V2 → V3`) & Bản đồ:** Hệ thống `migrateSaveData()` tự tạo bản sao lưu trước khi nâng cấp cấu trúc (ví dụ chuyển nhân vật Save V2 cũ về `town` an toàn) và giữ nguyên cấp độ, trang bị, mở khóa Cổ Vật Ẩn.
- **Xử lý khi gặp thông báo xung đột (`409 Conflict`):** Thường xảy ra nếu bạn mở cùng tài khoản ở 2 tab hoặc vừa hoàn tất giao dịch/nhận thư trên server trong lúc client gửi save cũ. Chỉ cần tải lại dữ liệu mới nhất từ server (hoặc dùng kết quả `save_sync` tự động) để đồng bộ lại đúng `version`.

---

## 3. Túi Đồ Đầy (40–80 Ô), Rương Cá Nhân & Hòm Thư Có Bị Mất Đồ Không?

**Không bao giờ bị mất đồ một cách âm thầm!** Hãy nắm 3 cơ chế chứa đồ của **PIXTEL**:

1. **Mở rộng Túi Đồ (`40 → 80` ô):**
   - Túi khởi đầu có **`40` ô** (`BASE_BAG_SLOTS = 40`). Bạn có thể nâng cấp 4 bậc Balo (`+10` ô mỗi bậc) tại Thương Nhân Mira để đạt tối đa **`80` ô**: `50 ô (250G) → 60 ô (650G) → 70 ô (1.400G) → 80 ô (2.800G)`.
   - **Quy tắc gộp ô:** Nguyên liệu và thuốc tiêu thụ (`category !== "equipment"`) tự cộng dồn thành **1 ô duy nhất** tối đa **`9.999`** cái; riêng **Trang bị** luôn chiếm **1 ô riêng biệt**.
2. **Rương Cá Nhân (`80` ô) & Dọn Túi Nhanh:**
   - Rương tại Thị Trấn `(77, 82)` (`[F]`) chứa tới **`80` ô** đồ dự phòng + nút cất nhanh toàn bộ nguyên liệu thường.
   - Trong Túi Đồ `[I]`, dùng nút **💰 Bán Nhanh** (tự lọc đồ phẩm chất thấp/lệch Class) hoặc rã trang bị thừa lấy **Mảnh Lăng Kính**.
3. **Cơ chế An Toàn Hòm Thư (`Mailbox`) Khi Túi Đầy:**
   - Quà Điểm danh UTC+7, Sự kiện, Gift Code hoặc đồ thưởng overflow sẽ đi qua **Hòm Thư**.
   - Nếu bạn bấm **Nhận Thư** trong lúc túi đang **`40/40` hoặc `80/80`**:
     - **Vàng** và vật phẩm cộng dồn chui vừa vào stack có sẵn (`<= 9.999`) sẽ được nhận bình thường.
     - **Trang bị / vật phẩm cần ô mới nhưng túi đã hết chỗ SẼ ĐƯỢC GIỮ NGUYÊN TRONG HÒM THƯ** (tuyệt đối không xóa, không ghi đè!). Bạn chỉ cần bán/cất bớt đồ rồi quay lại nhận phần còn lại trong Hòm Thư.

---

## 4. Cơ Chế Pity Rương Gacha [K] & Pity Rơi Đồ Map / Boss?

Game có **2 hệ thống Bảo Hiểm Pity** riêng biệt và minh bạch:

### A. Rương Gacha Theo Mùa (`[K]` hoặc `[F]` tại Đài `(80, 86)`)

Có 4 banner theo 4 mùa dùng **Chìa Rương Mùa** (*Xuân, Đông, Hạ, Nhật Thực*) rơi từ quái/Boss vùng tương ứng hoặc rèn tại Thợ Rèn Kael:
- **Pity `10` lượt (`pityEpicAt = 10`):** Chắc chắn nổ trang bị Sử Thi / Featured của banner.
- **Pity `25` lượt (`pityLegendAt = 25`):** Chắc chắn nổ **Jackpot Độc Quyền Mùa** (`featuredIds`) — nếu trúng trước hạn thì bộ đếm Jackpot tự reset.
- Đồ trùng khi quay rương tự quy đổi thành **Mảnh Lăng Kính + Vàng** hữu ích để cường hóa.

### B. Pity Rơi Đồ Theo Map × Nguồn (Server-Authoritative)

Mỗi cặp `(mapId, sourceKind)` trên 8 bản đồ chiến đấu (`32` pool riêng) lưu bền vững trên máy chủ qua cả khi rớt mạng/reconnect:

| Nguồn Rơi | Bắt Đầu Tăng Tỉ Lệ (`softPity`) | Bước Cộng | Bảo Đảm Chắc Chắn (`hardPity`) |
| :--- | :---: | :---: | :---: |
| **Quái (`enemy`)** | Lần thứ **`8`** | `+5%` / lần | Lần thứ **`15`** |
| **Boss (`boss`)** | Lần thứ **`2`** | `+15%` / lần | Lần thứ **`5`** |
| **Rương (`chest`)** | Lần thứ **`2`** | `+16%` / lần | Lần thứ **`4`** |
| **Mỏ (`mine`)** | Lần thứ **`5`** | `+10%` / lần | Lần thứ **`10`** |

- Chỉ số **May Mắn (`luck` `0..1`)** tăng theo `Crit`, `elementBonus`, cấp độ và buff Bang Hội, giúp dịch chuyển trọng số sang đồ **Quý Hiếm / Sử Thi / Huyền Thoại** và cộng tối đa `+25%` Vàng.
- **Cổ Vật Boss Ẩn (`firstClearOnly`):** Lần đầu hạ Boss ở 4 vùng gốc rơi **100%** Cổ Vật Ẩn; các lần farm lại rơi `40%–45%`. Và **19 vật phẩm độc quyền vùng** chỉ rơi đúng tại bản đồ của nó.

---

## 5. Chơi Trên Điện Thoại & Cài Đặt PWA Fullscreen Như Thế Nào?

1. **Chơi trực tiếp trên trình duyệt Mobile:** Mở **[https://trunglegit.github.io/PixTel/](https://trunglegit.github.io/PixTel/)**. Game tự nhận màn hình cảm ứng (hoặc bấm nút **`📱`** trên thanh công cụ HUD) để bật **Joystick trái** + cụm phím phải (**Đánh/Tụ**, **Lướt**, **`[E]`**, **`[Q]`**, **`[F]`**).
2. **Smart Auto-Aim vs Ngắm Thủ Công 360°:** Chạm nhẹ nút Đánh sẽ tự ngắm mục tiêu ưu tiên (Trụ Đấu Trường → Boss/Quái → Mỏ quặng); giữ và kéo ngón tay từ nút Đánh để ngắm chính xác 360°.
3. **Cài đặt như App Fullscreen Ngang (`PWA`):**
   - **Android (Chrome):** Bấm menu trình duyệt `⋮` → **Cài đặt ứng dụng / Thêm vào màn hình chính**.
   - **iPhone / iPad (Safari):** Bấm biểu tượng **Chia sẻ (`Share`)** → **Thêm vào Màn hình chính (`Add to Home Screen`)**.
4. **Mẹo tối ưu Mobile:** Font `Pixelify Sans` và âm thanh `.ogg/.mp3` được lưu cache offline qua Service Worker; nếu màn hình nhỏ, nhấn nút thu gọn HUD **`[V]`** để mở rộng tầm nhìn chiến đấu.

---

## 6. Các Thắc Mắc Nhanh Khác (Đổi Class, Co-op, Lỗi Kết Nối)

- **Muốn đổi Class khác có phải chơi lại từ Lv 1 không?**
  Không! Đến **Đài Chuyển Chức `(80, 74)`** ở phía Bắc quảng trường Thị Trấn nhấn **`[F]`**. Toàn bộ cấp độ, tiền, nguyên liệu và nhiệm vụ được giữ nguyên; trang bị không khớp Class mới sẽ tự tháo an toàn về Túi.
- **Làm sao mời bạn bè chơi Co-op 2–4 người qua 4G?**
  Nhấn **`[P]`** (hoặc `P·COOP`) → **Tạo Phòng** lấy **Mã 6 Ký Tự** hoặc copy **Link Mời `?room=CODE`** gửi qua Zalo/Discord. Chế độ WebRTC P2P chạy thẳng qua mạng di động không cần mở port, và mỗi người đều nhận **100% XP + Vật phẩm rơi riêng (Instanced Loot)**.
- **Tại sao không gửi được tin nhắn trong Chat Thế Giới / Khu Vực?**
  Kiểm tra xem bạn đã **đăng nhập tài khoản** và chọn **Shard Gateway** chưa (Guest chỉ chat được kênh `Tổ Đội` khi vào phòng Co-op). Ngoài ra chat áp rate-limit `1 giây / tin nhắn`, hoặc có thể tài khoản đang bị Mute tạm thời.
