# PIXTEL — Đề Xuất Thiết Kế Lại Gameplay Toàn Diện (`docs/GAME_DESIGN.md`)

> **Trạng thái:** **CHỜ CHỦ DỰ ÁN DUYỆT TẠI BƯỚC 4** — Chưa triển khai code gameplay hay tích hợp cổng thanh toán.
> **Cơ sở dữ liệu hiện tại:** Xây dựng nối tiếp trực tiếp trên nền kiến trúc đã kiểm chứng của PIXTEL (`9` bản đồ, `163` vật phẩm, `23` quái/Boss, `4` Class, `9` Nguyên Tố, `16` Exotic, `59` công thức Lò Rèn, Server Loot/Pity Phase 4, Escrow Trade/Guild Phase 3, LiveOps UTC+7 Phase 7, và `/wiki/` Phase 6).

---

## a) Cấu Trúc Map Và Tiến Trình (World Structure & Progression)

Hiện tại game có `9` map từ Lv 0 → Lv 20 (`town`, `meadow`, `beach`, `quartz`, `marsh`, `amber`, `volcano`, `ruins`, `ice_cave`), kết thúc sớm ngay sau `boss_the_eraser`. Đề xuất mở rộng dải tiến trình lên **Lv 1 → Lv 50** bằng cách **tái tổ chức công năng 9 map sẵn có thành 3 phân khu rõ ràng mỗi vùng** và **bổ sung 2 vùng hậu kỳ (Act V–VI) cùng hệ World Boss hồi sinh theo lịch**.

### a.1. Lộ Trình Vùng & Dải Cấp Độ Đề Xuất

| Chương | Vùng / `mapId` | Dải Cấp | Mốc Mở Khóa Cứng (Portal Gate) | 3 Phân Khu Đặc Thù Trong Vùng |
| :---: | :--- | :---: | :--- | :--- |
| **Hub** | **Thị Trấn Khởi Nguyên** (`town`) | `1+` | Luôn mở (`safeZone`) | Lò Rèn Kael · Đài Gacha · Cổng Dịch Chuyển Rift · Sảnh Bang Hội. |
| **Hồi I** | **Đồng Cỏ Xám** (`meadow`) & **Bãi Biển San Hô** (`beach`) | `1 – 8` | `meadow`: Lv 1; `beach`: Lv 3 + Quest Hồi I bước 2 | ① Bãi Slime dày (XP nhanh) · ② Bờ Đá Khoáng (Quặng Đồng/Thảo mộc) · ③ Đền Gốc Cây Tinh Anh (Vé Rift T1). |
| **Hồi II** | **Rừng Thạch Anh** (`quartz`) & **Đầm Lầy Mù Sương** (`marsh`) | `8 – 16` | `quartz`: Lv 5 + thắp Trụ `meadow`; `marsh`: Lv 7 + Quest Phụ Đầm Lầy | ① Bãi Pha Lê (XP + Bột Phủ Hệ) · ② Rừng Sâu Tinh Anh (Rơi Phôi Set T2) · ③ Hố Bùn Khoáng (Đá Khảm +5). |
| **Hồi III** | **Hầm Mỏ Hổ Phách** (`amber`) & **Núi Lửa Tro Đỏ** (`volcano`) | `15 – 24` | `amber`: Lv 10 + hạ `boss_blight_root`; `volcano`: Lv 13 + Kháng Hỏa / Quest Thợ Rèn | ① Đường Ray Hổ Phách (XP cực nhanh) · ② Lò Mỏ Sâu (Quặng Lõi Cường Hóa) · ③ Miệng Tro Tinh Anh (Vé Pháo Đài T3). |
| **Hồi IV** | **Phế Tích Vô Sắc** (`ruins`) & **Hang Băng Lam** (`ice_cave`) | `22 – 34` | `ruins`: Lv 16 + đủ 6 Trụ Sắc Màu; `ice_cave`: Lv 18 + hoàn thành Quest Bia Ký Vô Sắc | ① Hành Lang Tẩy Trắng (XP cao + Phản Ứng) · ② Hầm Mộ Băng (Nguyên liệu Khảm Tối Thượng) · ③ Sân Đấu Đệ Tử Eraser (Chìa Rift T4). |
| **Hồi V–VI** *(Mới)* | **Thành Trì Lăng Kính Vỡ** (`prism_citadel`) & **Vực Thẳm Hư Quang** (`void_abyss`) | `35 – 50` | `prism_citadel`: Lv 30 + hạ `boss_the_eraser` + Quest Thức Tỉnh; `void_abyss`: Lv 40 + vượt Rift Tầng 5 | Bãi cày cấp End-game `35–50`, Bãi săn Vé T5, Khu xuất hiện **World Boss theo lịch** & nguyên liệu chế tạo Ấn Thăng Hoa. |

> [!IMPORTANT]
> **Quy tắc phân bãi farm trên mỗi map (`src/world/spawner.ts`):** Mỗi bãi hiển thị biển tên mini trên World Map `[M]` và bảng chọn trạm:
> - **Bãi Luyện Cấp (XP Spot):** Quái sinh lại nhanh (`20s`), mật độ cao (`4–5` con/trại), HP vừa, +35% XP, ít đồ hiếm.
> - **Bãi Tài Nguyên (Craft Spot):** Nhiều mỏ quặng + quái rơi nguyên liệu Lò Rèn / Bột Khảm / Mảnh Lăng Kính.
> - **Lãnh Địa Tinh Anh (Elite Spot):** Quái tinh anh có Giáp Trắng & phản đòn, `respawn 75s`, tỷ lệ cao rơi **Vé Dungeon**, **Mảnh Set Đồ**, và **Chìa Mùa**.

### a.2. Boss Thế Giới Hồi Sinh Theo Lịch — Mắt Xích Tuần Hoàn (World Boss Loop)

Thay vì "giết Boss để hết game", các Boss lớn được chuyển thành **2 tầng giá trị**:

1. **Boss Cốt Truyện Bản Đồ (Story Gate Boss):** Đánh bại 1 lần để mở khóa cổng vùng kế tiếp & lấy rương thưởng lần đầu (`firstClearOnly`).
2. **World Boss Đột Kích Theo Lịch (`UTC+7`):**
   - Xuất hiện tại Đấu Trường đặc biệt mỗi **2 giờ (Boss Tier II–III)** hoặc khung giờ vàng **12:30, 19:30, 21:30 UTC+7 (Boss Tier IV–V: Tàn Ảnh Eraser Tối Thượng & Rồng Lăng Kính Khổng Lồ)**.
   - Server thông báo trước **5 phút** qua banner & chat Thế Giới (`coopServer.ts`), chia tối đa `20` người/`instanceId` (ưu tiên đồng đội Tổ Đội / Bang Hội cùng shard).
   - **Cơ chế Loot Đóng Góp + Pity Server:** Mọi người gây `>= 2%` sát thương (hoặc hồi/chịu đòn hỗ trợ) đều nhận **Rương Tham Chiến Riêng** qua hệ thống Loot Server + Pity; Top 3 sát thương/hỗ trợ và nhát kết liễu nhận thêm **Cúp Danh Vọng Bang** & **Vé Dungeon Miễn Phí**, không ai bị cướp đồ trắng tay.

---

## b) Hệ Thống Dungeon (Ngẫu Nhiên & Sự Kiện Theo Giờ/Vé)

Tận dụng trực tiếp kiến trúc **Instance (`MapInstanceId`, `MAX_MAP_INSTANCE_PLAYERS = 20`)** của Phase 2/4 và **Co-op Party** để vận hành **2 chế độ Dungeon bổ trợ cho nhau**:

```mermaid
flowchart LR
  Town["Thị Trấn · Cổng Khe Nứt"] --> Rift["1. Khe Nứt Lăng Kính (Procedural 5 Tầng)"]
  Town --> EventDng["2. Hầm Ngục Sự Kiện (Theo Giờ / Vé)"]
  Rift --> SoloOrParty["Solo (1p) hoặc Tổ Đội (2-4p)"]
  EventDng --> Fortress["Pháo Đài Phai Sắc (Vượt Ải Hẹn Giờ)"]
  EventDng --> ChaosArena["Quảng Trường Hỗn Sắc (Sinh Tồn Đua Điểm)"]
  SoloOrParty --> FloorLoot["3 Thẻ Buff Ngẫu Nhiên + Boss Tầng"]
  Fortress --> ClearRank["BXH Tốc Độ & Phần Thưởng Độc Quyền"]
  ChaosArena --> ClearRank
```

### b.1. Dungeon 1 — Khe Nứt Lăng Kính (`Chroma Rift` — Phòng Ngẫu Nhiên Nhanh)

- **Nhịp độ:** Mỗi lượt `5 tầng`, thời lượng `8–12 phút`. Mỗi tầng ghép từ lưới `5–7` phòng được kiểm soát bằng seed từ server:
  - **Phòng Chiến Đấu Thường:** 2–3 đợt quái, cửa khóa ánh sáng cho đến khi hạ hết.
  - **Phòng Tinh Anh & Khóa Nguyên Tố:** Quái mạnh có chỉ báo *Lock 2 Nguyên Tố*; phá khóa đúng hệ nhận **Lõi Sắc Quang**.
  - **Phòng Tượng / Lò Rèn Mini:** Hồi `35% HP`, chọn đổi **Tinh Thể** lấy buff tạm hoặc rèn nâng cấp tạm thời trong lượt.
  - **Phòng Kho Báu Bí Mật:** 1 nhánh rẽ ẩn có rương/mỏ hiếm (50% xuất hiện hoặc mở bằng Khóa Nguyên Tố).
  - **Phòng Boss Tầng (Tầng 3 Mini-Boss, Tầng 5 Boss Cuối):** Rơi Rương Set Đồ & tăng điểm BXH Rift.
- **Thẻ Phước Lành Ngẫu Nhiên (Chroma Blessings):** Hết mỗi tầng, người chơi chọn **1 trong 3 thẻ buff** cộng hưởng bộ chiêu hiện có (VD: *"Đòn `[E]` phóng thêm 1 tia sắc lệch", "Kích nổ Phản Ứng hồi 12% Thể Lực & 6% HP", "Chroma Dodge để lại bom ảnh nổ sau 0.6s"*).
- **Biến Dị Hằng Ngày (Daily Rift Mutator):** Ví dụ hôm nay *"Mưa Sắc Tố: Phản ứng gây +35% sát thương, quái có +20% Giáp Trắng"* — buộc người chơi đổi vũ khí/nguyên tố thay vì cầm 1 món suốt năm.

### b.2. Dungeon 2 — Hầm Ngục Sự Kiện Theo Giờ & Vé (`Scheduled Event Dungeons`)

| Tên Dungeon | Mô Hình Vận Hành | Điều Kiện & Vé Vào | Mục Tiêu & Giới Hạn | Phần Thưởng Riêng |
| :--- | :--- | :--- | :--- | :--- |
| **Pháo Đài Phai Sắc** | Giống nhịp tốc chiến mục tiêu theo thời gian (`10 phút`) | Mở vào **phút 00 các giờ chẵn UTC+7** hoặc mở phòng riêng bất kỳ lúc nào bằng **Vé Pháo Đài** (rơi ở bãi Tinh Anh / rèn từ 5 Mảnh Ấn) | Phá **3 Cổng Phong Ấn** → Bảo vệ **Lõi Lăng Kính** qua đợt phản công → Hạ **Tổng Chỉ Huy Vô Sắc**. | **Đá Thức Tỉnh (`+11..+15`)**, Phôi Set Pháo Đài, lượng lớn Vàng & XP. |
| **Quảng Trường Hỗn Sắc** | Đấu trường sinh tồn nhiều đợt quái (`Wave 1–12`, `8 phút`) | Mở vào **phút 30 các giờ lẻ UTC+7** hoặc tiêu hao **Vé Hỗn Sắc** | Sinh tồn qua các vòng bo thu hẹp dần, né thiên thạch Nhiễu Trắng, tích lũy **Combo Điểm** để mở Rương Hạng `S / A / B`. | **Bột Khảm Nguyên Tố Cấp Cao**, **Mảnh Chìa Gacha Mùa**, Danh Hiệu & Hào Quang Hạng S. |

### b.3. Độ Khó, Giới Hạn Ngày, Solo / Party & Xếp Hạng

- **5 Bậc Độ Khó (`Tier I → V`):** Mở tuần tự theo cấp (`Tier I: Lv 10`, `II: Lv 18`, `III: Lv 26`, `IV: Lv 35`, `V: Lv 44`) và điều kiện đã clear Tier trước đó ở rank `>= B`.
- **Giới Hạn Lượt Thưởng Cao Mỗi Ngày (Anti-Burnout + Server Authority):**
  - Mỗi tài khoản nhận **`3 lượt` Thưởng Đậm / ngày** cho Khe Nứt Lăng Kính và **`2 lượt` / ngày** cho mỗi Hầm Ngục Sự Kiện (reset lúc `00:00 UTC+7` dùng chung server clock của `AttendanceService`).
  - Có thể **chế tạo hoặc săn Vé Tiếp Tế** tối đa `+2 lượt` phụ/ngày; khi hết lượt vẫn có thể vào **giúp đồng đội / leo rank BXH** để nhận **Điểm Hỗ Trợ** (đổi vật phẩm trang trí & Mảnh Rèn nhỏ tại Shop Hỗ Trợ).
- **Cân Bằng Solo vs Tổ Đội (`2–4` người):**
  - Solo: `1.0× HP` quái, có 1 **Tinh Linh Đồng Hành phụ trợ** (nếu mang Phụ Kiện/Set tương ứng).
  - Party (`N` người): HP quái nhân `1 + 0.65 × (N - 1)`, tăng mật độ tinh anh `+30%`, tỷ lệ rơi đồ cá nhân (Instanced Loot) +`10%/thành viên` và mở khóa **Phản Ứng Cộng Hưởng Liên Hợp**.
- **Bảng Xếp Hạng Clear Dungeon:** Ghi thời gian clear nhanh nhất (Solo & Party) + Điểm Hỗn Sắc cao nhất theo Tuần `UTC+7` lên `GET /api/leaderboard` và hiển thị ngay trên `/wiki/#leaderboard`.

---

## c) Nhiệm Vụ Và Cốt Truyện (4-Tier Quest System)

Nâng cấp `src/data/quests.ts` & `src/systems/questSystem.ts` từ danh sách quest rời thành **4 tuyến rõ ràng** trong Sổ Nhiệm Vụ `[J]`:

| Tuyến Nhiệm Vụ | Số Lượng & Tần Suất | Vai Trò Cốt Lõi | Ví Dụ Cụ thể Trong PIXTEL |
| :--- | :--- | :--- | :--- |
| **1. Chính Tuyến (Main Story · Hồi I–VI)** | `18–24` nhiệm vụ nối tiếp | Dẫn dắt cốt truyện *Nhiễu Trắng* và là **chìa khóa mở vùng / mở khóa tính năng** (Khảm +5, Lò Đổi Mệnh, Khe Nứt Lăng Kính, Thức Tỉnh +11). | *Hồi III:* Thu thập 3 Mảnh Lõi Mỏ tại `amber` → Rèn **Chìa Khóa Pháo Đài** → Hạ *Gilded Null* để mở đường vào `volcano` & `ruins`. |
| **2. Nhiệm Vụ Phụ Vùng (Side Quests)** | `2–3` chuỗi / mỗi vùng | Mở rộng chiều sâu NPC (Elian, Kael, Lira, Học Giả Bia Ký), thưởng **công thức Lò Rèn độc quyền, Trạm Dịch Chuyển Tắt & Trang Bị Tím khởi đầu**. | *Thợ Rèn Kael – Tro Tàn Cổ:* Tìm Quặng Tro ở bãi Craft `volcano` → Mở khóa công thức **Bộ Tâm Lò** không bán shop. |
| **3. Nhiệm Vụ Hằng Ngày & Hằng Tuần (`UTC+7`)** | **Ngày:** `4` mục (chọn/random từ pool) · **Tuần:** `4` mục | Tạo mục tiêu ngắn gọn **15–20 phút/ngày** (Hạ quái bãi spot, 1 lượt Rift, Rèn/Khảm 1 lần, Kích 5 Phản Ứng); Nhiệm Vụ Tuần đồng bộ chặt với **Nhiệm Vụ Tuần Bang Hội**. | Hoàn thành 4/4 Nhiệm Vụ Ngày nhận **Rương Tinh Thể Khóa + Chìa Rift** về Hòm Thư an toàn (`00:00 UTC+7` reset). |
| **4. Nhiệm Vụ Bí Mật & Khám Phá (Secrets)** | `10+` bí ẩn trải khắp 9–11 map | Khuyến khích **quay lại vùng cũ với năng lực mới**, giải mã đủ 8 Bia Ký Cổ, tìm Rương Ẩn sau bức tường rêu hoặc kích đúng bộ đôi nguyên tố lên Tượng Thần Bí Mật. | *Bí Ẩn Bãi Biển San Hô:* Dùng chiêu hệ **Băng + Lôi** cùng lúc lên 2 Trụ Vỏ Sò bị chìm → Mở Hang Kho Báu ẩn nhận Exotic/Danh Hiệu cổ. |

---

## d) Vòng Lặp Giữ Chân Ngắn – Trung – Dài Hạn (Retention Loops)

### d.1. Sơ Đồ Vòng Lặp Cốt Lõi (Core Loop)

```mermaid
flowchart TD
  Daily["1. Hằng Ngày (15-30 phút)<br/>Điểm danh UTC+7 + 4 NV Ngày + Bãi Spot săn Vé"] --> Dungeon["2. Vượt Ải / Sự Kiện<br/>Khe Nứt Lăng Kính hoặc Pháo Đài Phai Sắc (Solo/Co-op)"]
  Dungeon --> Rewards["3. Thu Hoạch & Tiến Hóa Build<br/>Mảnh Set + Đá Cường Hóa + Tinh Thể Khóa"]
  Rewards --> Upgrade["4. Lò Rèn & Tùy Biến Sức Mạnh<br/>Ép +10..+15, Khảm Hệ, Đổi Mệnh Dòng Phụ, Ghép Set 4/6"]
  Upgrade --> Endgame["5. Thử Thách Cao Hơn<br/>Rift Tier IV-V · World Boss 19:30/21:30 · BXH Tuần & Bang Hội"]
  Endgame --> Daily
```

### d.2. Phân Tầng Giữ Chân Theo Thời Gian

- **Nhịp Hằng Ngày (`15–30 phút`):** Đăng nhập Điểm Danh `[O]` (`UTC+7`) → Kiểm tra Hòm Thư `[L]` & Biến Dị Rift hôm nay → Dọn `4` Nhiệm Vụ Ngày kết hợp farm Vé ở bãi Spot → Chạy `1–2` lượt **Khe Nứt Lăng Kính** hoặc sự kiện giờ vàng → Rèn/Khảm nâng đồ trước khi thoát.
- **Nhịp Hằng Tuần (`Weekly`):** Đua **World Boss** khung giờ tối cùng Bang Hội (`[G]`), hoàn thành **3 Nhiệm Vụ Tuần Bang Hội** + **4 Nhiệm Vụ Tuần cá nhân**, chốt **BXH Tốc Độ Dungeon & Quảng Trường Hỗn Sắc** vào Chủ Nhật `23:59 UTC+7` để phát Danh Hiệu/Vàng Tuần qua Hòm Thư, theo dõi **Sự Kiện Mùa `[N]`**.
- **Nhịp Dài Hạn (`Months / Endgame`):**
  1. **Săn & Phối Set Đồ 4/6 Món + Exotic Độc Lạ:** Hiện mới có 3 Set 3-món (`set_forest`, `set_forge`, `set_eclipse`). Mở rộng thêm **Set Tier III–V (2/4/6 mảnh)** kết hợp với **16 Exotic đổi cơ chế chiêu** tạo ra hàng chục hướng build khác biệt (VD: *Tinker Thiên Lôi Tụ Động*, *Knight Bất Diệt Phản Chấn*, *Rogue Tàng Hình Kích Hư Không*).
  2. **Thông Thạo Vũ Khí & Nguyên Tố (Mastery Tree):** Dùng nhiều nhóm vũ khí hoặc kích nổ đủ mốc Phản Ứng Nguyên Tố mở khóa điểm **Thông Thạo** tăng chỉ số vĩnh viễn nhẹ (`+1%..+5%`) theo tài khoản/nhân vật.
  3. **Bách Khoa Sưu Tầm (`Collection Codex` gắn `/wiki/`):** Tích lũy đủ trang bị/quái/Bia Ký đã từng nhặt/giết để mở **Khung Tên, Hào Quang, Thú Cưng Quang Phổ (chỉ nhặt đồ tự động/ngoại trang)** và mốc thưởng Tinh Thể Khóa.
  4. **Thăng Hoa Sắc Quang (Chroma Ascension · Hậu Cấp 35+):** Khi chạm trần cấp `50`, người chơi có thể tinh luyện XP dư thành điểm **Thăng Hoa** (giữ nguyên toàn bộ đồ & tiến độ map, mở thêm slot Ấn Sắc Quang thụ động mới).

---

## e) Kinh Tế Trong Game & Hướng Nạp Hợp Lý (Anti-Inflation Economy & Ethical F2P Shop)

### e.1. Cấu Trúc 3 Đơn Vị Tiền Tệ & Bể Hút Chống Lạm Phát

| Loại Tiền Tệ | Cách Kiếm | Nơi Tiêu (Economy Sinks) | Quy Tắc Giao Dịch |
| :--- | :--- | :--- | :--- |
| **Vàng (`Gold`)** | Hạ quái bãi farm, bán đồ rác, nhiệm vụ ngày/tuần, sự kiện. | ① Phí cường hóa `+1..+15` & Lò Đổi Mệnh (`Reroll`) · ② Góp Kho Bang / Lập Bang (`5,000G`) · ③ Điểm Danh Bù (`UTC+7`) · ④ Ghép Vé Dungeon & mua bình hồi phục cấp cao. | Được phép giao dịch qua Escrow (`TradeService`), chịu kiểm tra giới hạn & log. |
| **Tinh Thể Khóa (`Bound Prism Shards`)** | Thưởng Nhiệm Vụ Ngày, Bách Khoa Sưu Tầm, World Boss, Thẻ Sắc Quang/Rift, Phân giải trang bị hiếm, Sự Kiện Live & Gift Code. | Mua vật tư nâng cấp bảo hiểm chống rớt, mở rộng **Ngăn Chứa Đồ** (`40 → 80` ô), mua Vé Thử Thách phụ, đổi Skin/Hào Quang mùa miễn phí. | **Khóa tài khoản (`Non-tradable`)** — bảo vệ giá trị cày cuốc, chống bot farm clone bơm đồ. |
| **Ngọc Sắc Quang (`Chroma Gems` — Premium)** | Nạp gói hợp lý / Thẻ Tháng / Battle Pass / thưởng BXH Sự Kiện lớn (số lượng nhỏ). | Chỉ tiêu vào danh mục **Ngoại Trang & Tiện Ích Hợp Lý** bên dưới; có thể quy đổi sang gói trang trí hoặc Battle Pass cao cấp. | Khóa trực tiếp (`Non-tradable`), mọi biến động có **Idempotency + Audit Log DB**. |

> [!CAUTION]
> **Nguyên tắc chống lạm phát Vàng (`Gold Sink`):** Khi lượng farm từ Bãi Spot & Dungeon tăng lên ở các patch sau, chi phí Đổi Mệnh dòng phụ, phí bảo vệ cường hóa cao (`+10..+15`), phí chế Vé Dungeon phụ và Quỹ Nâng Cấp Bang Hội là 4 van xả bắt buộc để Vàng luôn giữ giá trên thị trường Trade giữa người chơi.

### e.2. Danh Mục Gói Nạp Công Bằng — Tuyệt Đối Không Pay-to-Win

Mọi nguồn thu đều tuân thủ nguyên tắc **"Trả tiền để Đẹp hơn · Tiện hơn · Đa dạng hơn — KHÔNG bán sức mạnh độc quyền hay chỉ số P2W"**:

1. **Ngoại Trang 16-Bit (Cosmetics):** Bộ Trang Phục Nhân Vật (Skin Paper-Doll), Skin Vũ Khí phát sáng nguyên tố, Hào Quang bước chân (`Footprint Trail`), Thú Cưng Quang Phổ nhỏ đi theo **không có chỉ số chiến đấu**, Danh Hiệu Động.
2. **Thẻ Tháng Sắc Quang (30-Day Monthly Blessing):** Giá dễ tiếp cận; nhận ngay ít Ngọc Sắc Quang + mỗi ngày online nhận thêm Tinh Thể Khóa (gửi qua Hòm Thư nếu vắng 1–2 ngày vẫn cộng dồn tối đa 3 ngày) + +1 ô Loadout lưu bộ trang bị.
3. **Thẻ Mùa Chiến Đấu (Seasonal Chroma Pass · Free + Premium Track):** Nhánh **Free** đã cho đủ nguyên liệu lõi & 1 trang bị chủ đề; nhánh **Premium** mở thêm Ngoại Trang Mùa độc quyền, thêm Tinh Thể Khóa & Biểu Cảm Co-op — mở khóa bằng chơi Nhiệm Vụ Ngày/Tuần, không bán thẳng điểm lực chiến.
4. **Gói Tiện Ích (QoL Convenience):** Mở khóa sớm các ô **Preset Trang Bị (tối đa 4 bộ)** chuyển nhanh 1 nút khi đổi từ Bãi Farm sang Boss/Dungeon, Mở rộng Túi Đồ (`40 → 80` ô, **vẫn cho phép mở miễn phí bằng Tinh Thể Khóa cày được!**), đổi tên Nhân Vật / Đổi Huy Hiệu Bang nâng cao.
5. **Gói Tân Thủ Khởi Hành (Starter Support · Mua 1 Lần Duy Nhất):** Skin Khởi Nguyên đặc biệt + mở sớm 10 ô túi + Ít Ngọc & Tinh Thể Khóa — không kèm vũ khí phá game làm mất cân bằng Tier 1–3.

> **Ràng buộc phạm vi kỹ thuật:** Trong bản thiết kế này và các bước phê duyệt ban đầu, hệ thống Shop / Gói Nạp chỉ mô hình hóa catalog & giao diện mô phỏng bằng tiền tệ thử nghiệm server-side — **chưa tích hợp cổng thanh toán tiền thật** (Stripe/VNPay/MoMo/Google Play).

---

## f) Đánh Giá Tác Động Lên Codebase Hiện Tại & 3 Phương Án Đề Xuất

### f.1. Ma Trận Tác Động Kỹ Thuật Theo Module Hiện Có

| Nhóm Tính Năng Mới | File / Module PIXTEL Hiện Tại Sẽ Đụng Tới | Tái Sử Dụng Sẵn Có | Mức Độ Sửa Đổi & Rủi Ro |
| :--- | :--- | :--- | :--- |
| **Phân khu bãi farm & Dải cấp 1–50+** | `src/data/maps.ts`, `src/data/enemies.ts`, `src/world/spawner.ts`, `src/world/worldMap.ts`, `src/ui/WorldMapModal.ts`, `public/data/map-drops.*` | Cổng portal kiểm tra `minLevel`, 9 bản đồ + 4 biome renderer. | **Thấp – Trung bình:** Thêm tag bãi spot (`xp`/`craft`/`elite`) và tăng bảng drop, phải chạy lại `export:map-drops` & `build:wiki`. |
| **World Boss hồi sinh theo lịch (`UTC+7`)** | `server/coopServer.ts`, `server/eventService.ts`, `src/systems/combat.ts`, `src/ui/HUD.ts`, `server/loot` | `instanceId`, `POST /api/loot/roll`, `MailboxService.sendMail`, Chat Thế Giới. | **Trung bình:** Thêm bộ đếm hồi sinh & logic chia thưởng theo % đóng góp chống KS/AFK. |
| **Khe Nứt Lăng Kính & Hầm Ngục Sự Kiện** | Mới `src/world/dungeonGenerator.ts`, `src/data/dungeons.ts`, `server/dungeonService.ts`; sửa `src/game.ts`, `src/net/protocol.ts`, `server/coopServer.ts` | Room WS Co-op, `instanceId`, `EventService` `UTC+7` reset, `leaderboard` endpoint. | **Trung bình – Cao:** Cần sinh phòng sạch trên `480×270`, khóa cửa phòng, chọn buff giữa tầng & đồng bộ party qua WS. |
| **Nhiệm vụ 4 tuyến & Thông Thạo / Codex** | `src/data/quests.ts`, `src/systems/questSystem.ts`, `src/systems/saveSystem.ts`, `src/ui/QuestJournalModal.ts` | Cấu trúc `SaveDataV2/V3` tùy chọn mở rộng tương thích ngược (`migrateSaveData`), `64KB` cloud save limit. | **Thấp – Trung bình:** Cần kiểm tra size save không vượt `64KB` khi lưu Codex & lịch sử nhiệm vụ ngày/tuần. |
| **Kinh tế, Bể Hút & Shop Ngoại Trang/Pass** | `src/systems/forgeSystem.ts`, `src/data/sets.ts`, mới `src/data/shopCatalog.ts`, `server/shopService.ts`, `src/ui/ShopModal.ts`, SQL migration mới | `InventorySystem`, `MailboxService` (chống tràn túi), `EventService` Pass-style milestones, Supabase idempotency. | **Trung bình:** Mọi giao dịch tiền tệ/mở khóa phải server-authoritative & có audit log; chưa nối payment thật. |

---

### f.2. Ba Phương Án Triển Khai Để Chủ Dự Án Lựa Chọn

#### 🟦 Phương án A — Tinh gọn / Nền tảng vòng lặp cốt lõi (Lean Core Loop MVP)
- **Phạm vi:**
  1. Tái phân bổ 9 map hiện có thành 3 bãi spot (`XP` / `Craft` / `Elite`) + thêm cơ chế **World Boss hồi sinh theo chu kỳ** (không cần vẽ thêm 2 vùng Lv 35–50 mới).
  2. Xây dựng **1 loại Dungeon ngẫu nhiên (`Khe Nứt Lăng Kính` 5 tầng Solo/Party)** với Thẻ Phước Lành giữa tầng & giới hạn 3 lượt/ngày.
  3. Nâng cấp **Nhiệm Vụ Hằng Ngày / Tuần (`UTC+7`)** + chuỗi **Nhiệm Vụ Chính/Phụ kết nối các vùng**.
  4. Bổ sung **bể hút Vàng** (`Đổi Mệnh`, chế Vé Dungeon) + **UI Cửa Hàng Ngoại Trang & Thẻ Mùa (tiền tệ thử nghiệm server-side)**.
- **Ưu điểm:**
  - Thời gian triển khai nhanh nhất, rủi ro hồi quy lên Save/Co-op/Server rất thấp.
  - Sửa được ngay bài toán cốt lõi *"giết 4 boss là hết game"* bằng vòng lặp Ngày → Rift → World Boss → Lò Rèn.
- **Nhược điểm:**
  - Chưa có *Hầm Ngục Sự Kiện theo khung giờ (Pháo Đài Phai Sắc / Quảng Trường Hỗn Sắc)* và dải cấp vẫn quanh Lv 1–30.
  - Chưa có Bách Khoa Sưu Tầm (`Codex`) & Hệ Thăng Hoa hậu cấp tối đa.

---

#### 🟩 Phương án B — Cân bằng / Chuẩn Live-RPG Toàn Diện *(Khuyến nghị)*
- **Phạm vi (triển khai đúng thứ tự Bước 5: `vùng/bãi farm → nhiệm vụ → dungeon → vòng lặp giữ chân → kinh tế/gói nạp`):**
  1. **Vùng & Bãi Farm + World Boss (`Lv 1–50`):** Tái tổ chức 3 phân khu/map + bổ sung `prism_citadel` (`Lv 30–40`) và `void_abyss` (`Lv 40–50`) + lịch World Boss `UTC+7` & chia thưởng đóng góp server-authoritative.
  2. **Hệ Nhiệm Vụ 4 Tuyến:** Hoàn thiện Chính Tuyến Hồi I–VI, Phụ Tuyến theo vùng, Nhiệm Vụ Ngày/Tuần (`UTC+7` đồng bộ Bang Hội), và Bí Mật đa vùng.
  3. **Cả 2 Trụ Cột Dungeon (Solo & 2–4p Party trên `instanceId`):**
     - **Khe Nứt Lăng Kính (`Chroma Rift`)** ngẫu nhiên theo phòng/tầng + Thẻ Phước Lành + Biến Dị Hằng Ngày.
     - **Hầm Ngục Sự Kiện Theo Giờ/Vé (`Pháo Đài Phai Sắc` & `Quảng Trường Hỗn Sắc`)** kèm độ khó `Tier I–V`, BXH Clear Speed/Score trên `/wiki/#leaderboard`.
  4. **Vòng Lặp Giữ Chân Trung/Dài Hạn:** Mở rộng **Set Đồ 4/6 món**, **Khóa Nguyên Tố Boss**, và **Thông Thạo + Bộ Sưu Tầm Codex** liên thông `/wiki/`.
  5. **Kinh Tế 3 Đơn Vị & Cửa Hàng Sạch (Non-P2W):** Tinh Thể Khóa + Vàng + Ngọc Sắc Quang (mô phỏng an toàn server-side, **không cổng thanh toán thật**), Thẻ Tháng, Battle Pass Sắc Quang và Skin/Loadout Preset.
- **Ưu điểm:**
  - Giải quyết trọn vẹn 100% cả chiều sâu ngắn hạn (Rift/Daily), cộng đồng giờ vàng (Event Dungeon/World Boss), dài hạn (Set/Codex) và mô hình doanh thu sạch.
  - Tái sử dụng tối đa hạ tầng Co-op WS, Server Loot/Pity, Mailbox, UTC+7 LiveOps & `/wiki/` vừa xây xong ở Phase 3/4/6/7.
- **Nhược điểm:**
  - Khối lượng chia làm 5 chặng PR tuần tự trung bình-lớn; đòi hỏi cân bằng lại bảng EXP & Gold từ Lv 20 → 50 trên `docs/BALANCE.md`.

---

#### 🟪 Phương án C — Mở Rộng Quy Mô Lớn (Full Endgame Expansion)
- **Phạm vi:** Bao gồm toàn bộ **Phương án B**, cộng thêm:
  1. **Tháp Vô Tận (Endless Tower 50+ tầng)** lưu mốc theo mùa.
  2. **Hệ Thăng Hoa Sắc Quang (Ascension Prestige)** + Cây Thiên Phú theo nhánh cho 4 Class (`2–3` nhánh/Class).
  3. **Mùa Giải Ranking Reset (Seasonal Ladder)** tự động kết toán & chuyển đồ Mùa về Kho Thường theo mô hình ARPG mùa giải, cùng Guild Raid riêng cấp 10.
- **Ưu điểm:**
  - Chiều sâu cày cuốc nhiều tháng liền cho nhóm người chơi hardcore & bang hội cạnh tranh mạnh.
- **Nhược điểm:**
  - Diện thay đổi code & DB migration rất rộng, tốn nhiều vòng playtest cân bằng chỉ số nhánh Class và dễ phình kích thước cloud save (`64KB` limit) nếu không thiết kế phân mảnh bảng ngay từ đầu.

---

> [!NOTE]
> **Đề xuất của Kỹ Sư Trưởng:** Khuyến nghị chọn **Phương án B (Chuẩn Live-RPG Đề Xuất)** để đạt điểm cân bằng tối ưu giữa độ sâu nội dung (đủ cả Dungeon phòng ngẫu nhiên + Dungeon sự kiện theo giờ + World Boss + Nhiệm vụ 4 tuyến + Kinh tế Non-P2W) và độ an toàn khi triển khai nối tiếp theo từng PR sạch sẽ ở **Bước 5**.
>
> **Trạng thái hiện tại:** Đang **DỪNG TẠI BƯỚC 4** — Chờ bạn phản hồi lựa chọn (**Phương án A**, **B**, hay **C**, cùng điều chỉnh nếu có) trước khi viết bất kỳ dòng code gameplay nào.
