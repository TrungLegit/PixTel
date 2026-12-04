# Hướng Dẫn Giao Dịch An Toàn, Bang Hội [G] & Chat

Hướng dẫn toàn diện giúp bạn giao dịch vật phẩm không bị lừa đảo qua **Trade Escrow**, làm chủ **Bang Hội `[G]`** (Kho Bang, Chức Vụ, Nhiệm Vụ Ngày/Tuần UTC+7) và sử dụng hiệu quả **5 Kênh Chat + Lệnh Xã Hội**.

## Mục Lục Nhanh

- [1. Giao Dịch An Toàn (Trade Escrow)](#1-giao-dich-an-toan-trade-escrow)
- [2. Vật Phẩm Được Phép & Bị Khóa Giao Dịch](#2-vat-pham-duoc-phep-bi-khoa-giao-dich)
- [3. Quy Trình Chống Lừa Đảo Khi Trade (Offer Revision & Kiểm Tra Đồ)](#3-quy-trinh-chong-lua-dao-khi-trade-offer-revision-kiem-tra-do)
- [4. Hệ Thống Bang Hội [G] & Phím Tắt Tách Biệt Với Rương Gacha [K]](#4-he-thong-bang-hoi-g-phim-tat-tach-biet-voi-ruong-gacha-k)
- [5. Chức Vụ Bang, Hạn Mức Rút Kho & Nhiệm Vụ Bang](#5-chuc-vu-bang-han-muc-rut-kho-nhiem-vu-bang)
- [6. Hệ Thống 5 Kênh Chat & Lệnh Xã Hội](#6-he-thong-5-kenh-chat-lenh-xa-hoi)

---

## 1. Giao Dịch An Toàn (Trade Escrow)

Hệ thống giao dịch trong **PIXTEL** dùng **Escrow ký gửi nguyên tử phía máy chủ** để đảm bảo không bao giờ mất đồ hay nhân đôi vật phẩm:

- **Điều kiện bắt buộc để gửi / nhận lời mời Trade:**
  1. Cả hai đều phải **đăng nhập tài khoản** (chặn hoàn toàn chế độ Guest/offline).
  2. Cùng kết nối chung **Shard Gateway** (`aethel-1`..`aethel-5`), cùng **Bản đồ (`town` an toàn)** và cùng **Instance**.
  3. Đứng gần nhau trong phạm vi **`<= 96px`** (`6` ô gạch trên bản đồ).
  4. Nhân vật cả hai đạt **cấp `>= 3`** (`MIN_TRADE_LEVEL = 3`).
  5. Không ở trạng thái **Gục (`downed`)**, không đang giao tranh, không bị khóa Boss/Thử thách, và không nằm trong danh sách chặn nhau (`/block`).
- **Cách mở lời mời giao dịch:**
  - Tiến lại gần người chơi tại Thị Trấn để tương tác, bấm tên người chơi trên bảng Chat / dùng lệnh `/trade <tên>`.
  - Mỗi bên có tối đa **`12` ô đề nghị** trong một phiên giao dịch và giới hạn vàng hợp lệ **`0..1.000.000.000 G`**.

---

## 2. Vật Phẩm Được Phép & Bị Khóa Giao Dịch

Trước khi đưa lên bàn Trade hoặc gửi vào Kho Bang, hãy kiểm tra nhóm đồ bị khóa vĩnh viễn (`tradable: false`):

| Nhóm Vật Phẩm | Có Thể Trade / Gửi Kho Bang? | Lý Do & Lưu Ý |
| :--- | :---: | :--- |
| Trang bị thường / chế tạo / rớt Boss thường | **Có** | Giữ nguyên `+0..+10`, Sắc Tố `+5` & dòng phụ; phải **tháo khỏi người về Túi** trước. |
| Nguyên liệu thường & Bình thuốc | **Có** | Cộng dồn theo `qty`; bên nhận phải đủ chỗ trống hoặc stack không vượt `9.999`. |
| **16 Trang Bị Độc Lạ (`dropOnly: true`)** | **Không** | Chỉ rơi cho người tự săn Quái & Boss. |
| **Cổ Vật Ẩn (`isHidden: true`)** | **Không** | Gắn với tiến trình mở khóa `craft_only` / `boss_only` cá nhân. |
| **8 Trang Bị Gacha Mùa (`seasonalBannerId`)** | **Không** | Độc quyền từ Đài Rương Gacha Mùa `[K]`. |
| **4 Chìa Khóa Rương Mùa (`gachaKeyBiome`)** | **Không** | Chìa Mùa Xuân/Đông/Hạ/Nhật Thực gắn liền tiến độ cá nhân. |
| **Vũ Khí Khởi Đầu nguyên bản (`+0`, chưa khảm)** | **Không** | Tránh lỗi khi đổi Class tại Đài Chuyển Chức. |
| **Trang bị đang mặc trên 5 ô** | **Không** | Bắt buộc tháo về Túi Đồ `[I]` trước khi giao dịch. |

---

## 3. Quy Trình Chống Lừa Đảo Khi Trade (Offer Revision & Kiểm Tra Đồ)

Cửa sổ **Trade Escrow** được thiết kế 2 lớp khóa nhằm triệt tiêu trò **đổi đồ/rút vàng sát giờ xác nhận (`bait-and-switch`)**:

1. **Soi kỹ Tooltip đầy đủ của đối phương:** Cửa sổ Trade truyền nguyên bản `ItemInstance` (`enhanceLevel`, `infusedElement`, `bonusStats`). Hãy di chuột hoặc chạm (*Tap-to-Inspect*) vào từng món của đối phương để xác nhận đúng **phẩm chất, cấp `+N`, Sắc Tố khảm và Class trang bị**.
2. **Cơ chế `offerRevision` tự động mở khóa:** Bất kỳ bên nào thêm, bớt vật phẩm hoặc sửa số Vàng đều tự động tăng `offerRevision` và **hủy trạng thái Khóa + Xác Nhận của cả hai bên ngay lập tức**. Nếu một bên vừa sửa đề nghị, bạn sẽ thấy banner cảnh báo và bắt buộc phải kiểm tra lại rồi mới bấm Khóa!
3. **Khóa Đề Nghị (`Lock`) → Ký gửi Escrow:** Khi bấm Khóa, server tạm tách vật phẩm & vàng đưa vào kho ký gửi (`trade_escrow_holdings`). Bạn vẫn có thể mở khóa hoặc hủy trước khi bước Xác Nhận hoàn tất.
4. **Xác Nhận (`Confirm`) & Bảo vệ Rớt Mạng `30s`:**
   - Chỉ khi cả hai đã Khóa và cùng bấm Xác Nhận, server mới hoán đổi tài sản nguyên tử (`settle`) và đồng bộ `save_sync` cho cả hai máy.
   - Nếu một bên **rớt mạng** giữa lúc thương lượng/khóa, server giữ nguyên phiên chờ **`30 giây`** để kết nối lại; quá `30s` hoặc một bên bấm Hủy, **100% tài sản hoàn trả nguyên vẹn** về chủ cũ.

> [!CAUTION]
> Tuyệt đối không đưa vật phẩm trước để "mượn thử" hay nhận lời hứa chuyển quà ngoài game. Mọi giao dịch hợp lệ đều lưu nhật ký kiểm toán (`trade_audit_logs`) và chỉ an toàn khi thực hiện trọn vẹn trong một phiên Trade Escrow.

---

## 4. Hệ Thống Bang Hội [G] & Phím Tắt Tách Biệt Với Rương Gacha [K]

- **Mở Giao Diện Bang Hội:** Nhấn phím **`[G]`** hoặc nút **`G·BANG`** trên thanh công cụ HUD.
- **Lưu ý đổi phím Rương Gacha:** Để nhường phím `[G]` cho Bang Hội, **Đài Rương Gacha Mùa** chuyển sang phím tắt **`[K]`** *(Keys / Kho Báu)* — ngoài ra bạn vẫn có thể bấm **`[F]`** trực tiếp tại Đài Gacha `(80, 86)` ở Thị Trấn hoặc click biểu tượng Rương trên HUD!
- **Điều kiện Lập Bang Hội Mới:**
  - Tài khoản đã đăng nhập (1 tài khoản chỉ thuộc tối đa `1` Bang tại một thời điểm).
  - Nhân vật đạt **cấp `>= 5`** và đóng phí **`500 Vàng`**.
  - **Tên Bang:** `3–24` ký tự (duy nhất toàn server). **Tag Bang:** `2–5` ký tự chữ hoa/số (`A-Z0-9`, ví dụ `[AETH]`), hiển thị ngay trên đầu nhân vật khi online.
- **Cấp Bang & Buff Thụ Động (`Lv 1..20`):**
  - Sức chứa thành viên mở rộng từ **`20`** (Lv 1) tới **`58`** thành viên (Lv 20).
  - Mang lại buff thụ động nhẹ cho toàn thành viên: tăng nhẹ **XP (`+2%..+15%`)**, **Vàng (`+2%..+12%`)** và **May Mắn Loot (`+0.01..+0.08`)**.

---

## 5. Chức Vụ Bang, Hạn Mức Rút Kho & Nhiệm Vụ Bang

### 1. Ma Trận Phân Quyền 4 Cấp Bậc

| Quyền Hạn | Bang Chủ (`leader`) | Phó Bang (`officer`) | Kỳ Cựu (`veteran`) | Thành Viên (`member`) |
| :--- | :---: | :---: | :---: | :---: |
| **Chat Bang Hội** | Có | Có | Có | Có |
| **Gửi đồ / Vàng vào Kho Bang** | Có | Có | Có | Có |
| **Rút đồ / Vàng mỗi ngày (`UTC+7`)** | **`50` món / `100M` G** | **`10` món / `50.000` G** | **`3` món / `10.000` G** | **`0` món / `0` G** |
| **Mời / Duyệt đơn / Đuổi cấp dưới** | Mọi cấp dưới | Chỉ `veteran`/`member` | Không | Không |
| **Thăng / Giáng chức** | Tới `officer` | Tối đa `veteran` | Không | Không |
| **Nhận thưởng Nhiệm Vụ Bang** | Có | Có | Không | Không |
| **Sửa MOTD / Chế độ gia nhập** | Toàn quyền | Sửa MOTD | Không | Không |
| **Chuyển Bang Chủ / Giải tán Bang** | Có | Không | Không | Không |

> [!NOTE]
> Hạn mức rút Kho Bang tự động đặt lại về `0` vào đúng **`00:00 UTC+7`** hàng ngày. Bang Chủ không thể rời bang khi còn thành viên khác — phải chuyển giao quyền Bang Chủ trước hoặc giải tán nếu chỉ còn một mình.

### 2. Kho Bang (`40..80` ô) & Nhiệm Vụ Bang (`Daily / Weekly`)

- **Kho Bang:** Chỉ nhận vật phẩm `tradable` (cùng luật với Trade). Mọi thao tác gửi/rút đều ghi nhật ký **`guild_vault_logs`** minh bạch và khóa giao dịch chống rút trùng cùng lúc.
- **Nhiệm Vụ Bang Hội:** Làm mới theo mốc **Ngày (`YYYY-MM-DD`)** và **Tuần (`YYYY-Www`)** theo giờ **`UTC+7`**, tính tiến độ tự động phía server qua các hoạt động diệt quái, hạ Boss, đào mỏ và đóng góp quỹ Bang — giúp Bang lên cấp và đua **Bảng Xếp Hạng Bang Hội**.

---

## 6. Hệ Thống 5 Kênh Chat & Lệnh Xã Hội

Khung Chat trong game có 5 tab riêng biệt (click đúp tiêu đề để kéo vị trí, bấm tên người gửi để Thì Thầm nhanh):

| Kênh | Điều Kiện Hoạt Động | Phạm Vi Hiển Thị |
| :--- | :--- | :--- |
| **Thế Giới** (`world`) | Đã đăng nhập & vào Gateway | Toàn bộ người chơi trong cùng Shard (`aethel-1`..`aethel-5`). |
| **Khu Vực** (`area`) | Đã đăng nhập & vào Gateway | Chỉ người chơi trong cùng **Shard + Bản đồ + Instance** (`<= 20` người). |
| **Tổ Đội** (`party`) | Đang trong phòng Co-op `[P]` | Đồng đội trong phòng WebRTC P2P hoặc WebSocket (dùng được cả với Co-op). |
| **Bang Hội** (`guild`) | Đã gia nhập Bang `[G]` | Toàn bộ thành viên cùng Bang, **xuyên bản đồ & xuyên instance**. |
| **Thì Thầm** (`whisper`) | Đã đăng nhập & vào Gateway | Nhắn riêng 1-1 qua ô tên người nhận hoặc `/w <tên> <nội dung>`, `/r` để trả lời nhanh. |

### Danh Sách Lệnh Gõ Nhanh Trong Khung Chat

```text
/friends                    Xem danh sách bạn bè & trạng thái online
/blocked                    Xem danh sách người chơi bạn đang chặn
/friend <tên>               Thêm bạn bè (username 3–20 ký tự)
/unfriend <tên>             Hủy kết bạn
/block <tên>                Chặn tin nhắn & ẩn presence của người chơi
/unblock <tên>              Bỏ chặn người chơi
/report <tên> <lý do>       Báo cáo vi phạm (>= 5 ký tự lý do, tối đa 5 lần/giờ)
/w <tên> <nội dung>         Gửi tin nhắn Thì Thầm riêng
/r <nội dung>               Trả lời tin Thì Thầm gần nhất
```
