# Lộ Trình 7 Ngày Đầu Cho Tân Thủ

Chào mừng **Chroma-Walker** đến với **Aethel-16** — thế giới 16-bit đang bị **Nhiễu Trắng (Bleach)** rút cạn sắc màu. Từ bản tái thiết kế tiến trình mới, thế giới mở rộng thành **10 bản đồ** theo tuyến leo thang khép kín từ **Thị Trấn Khởi Nguyên (`town`)** + Ngoại Vi Rừng, xuyên qua **8 Cổng Niêm Phong** tới **Phế Tích Vô Sắc (`ruins`, Lv 17+)**, song hành cùng **Thánh Điện Khảo Nghiệm (`dungeon_sanctum`, Lv 10–25)** ngay tại Quảng Trường Thị Trấn và **10 NPC Chuyên Trách Vùng**.

## Mục Lục Nhanh

- [Tổng Quan Phím Tắt & Nguyên Tắc Khởi Đầu](#tong-quan-phim-tat-nguyen-tac-khoi-dau)
- [Ngày 1: Thị Trấn Khởi Nguyên, Rương Tân Thủ & Ngoại Vi Rừng (Lv 1–2)](#ngay-1-thi-tran-khoi-nguyen-ruong-tan-thu-ngoai-vi-rung-lv-1-2)
- [Điểm Danh Tân Thủ 7 Ngày (Giờ Máy Chủ UTC+7)](#diem-danh-tan-thu-7-ngay-gio-may-chu-utc-7)
- [Ngày 2–3: Đồng Cỏ Xám, Bãi Biển San Hô & Phá Ấn Boss 1](#ngay-2-3-dong-co-xam-bai-bien-san-ho-pha-an-boss-1)
- [Ngày 4–5: Rừng Thạch Anh, Đầm Lầy Mù Sương & Thánh Điện Khảo Nghiệm](#ngay-4-5-rung-thach-anh-dam-lay-mu-suong-thanh-dien-khao-nghiem)
- [Ngày 6–7: Hầm Mỏ Hổ Phách, Núi Lửa, Hang Băng & Phế Tích (Lv 15–17+)](#ngay-6-7-ham-mo-ho-phach-nui-lua-hang-bang-phe-tich-lv-15-17)
- [Quy Tắc Anti-Snowball, Đồng Bộ Trang Bị & 10 NPC Vùng](#quy-tac-anti-snowball-dong-bo-trang-bi-10-npc-vung)
- [Bảng Tham Chiếu 10 Bản Đồ, 8 Cổng Niêm Phong & Waypoint](#bang-tham-chieu-10-ban-do-8-cong-niem-phong-waypoint)

---

## Tổng Quan Phím Tắt & Nguyên Tắc Khởi Đầu

Trước khi bước qua cổng vòm Ngoại Vi, hãy nắm chắc bộ phím mặc định trên PC *(Mobile có sẵn Joystick trái và nút cảm ứng tương ứng)*:

| Phím | Chức Năng | Ghi Chú Cho Tân Thủ |
| :--- | :--- | :--- |
| `W A S D` / `Giữ Shift` | Di chuyển & Xem tầm ngắm `[E]` | Di chuyển tự do; giữ `Shift` xem trước vùng/hướng chiêu `[E]`. |
| `LMB` / `Giữ LMB` | Đánh thường 3 nhịp / **Tụ Lực** | Giữ chuột đủ thanh lực rồi thả để phá Giáp Trắng (`Just-Charge` `1.26×`). |
| `Space` | Lướt né (**Chroma Dodge**) | Né sát đòn trong `0.14s` đầu hồi `+18` tài nguyên, `+12%` `[Q]` & phản kích. |
| `[E]` / `RMB` · `[R]` | Kỹ năng Vũ Khí · Thay Đạn Nỏ | `54` kỹ năng `[E]` theo vũ khí; `[R]` nạp đạn Nỏ cho **Chroma Ranger**. |
| `[Q]` | Tuyệt Kỹ Class | Mở sẵn từ đầu; kích hoạt khi đầy `100%` Nộ (`Overdrive`). |
| `[F]` | Tương tác đa năng | Nói chuyện 13 NPC, mở Rương, thắp Trụ, đọc Bia Ký, cứu đồng đội, mở Cổng. |
| `[I]` hoặc `[B]` | Túi Đồ & 4 Ô Trang Bị | So sánh chỉ số, nút **Trang Bị Tốt Nhất**, tăng Tiềm Năng. |
| `[M]` | Bản Đồ & Dịch Chuyển Nhanh | Xem vùng màu đã hồi phục, vị trí Trụ, NPC vùng, Boss & Cổng. |
| `[J]` / `[H]` | Sổ Nhiệm Vụ / Cẩm Nang | `[J]` xem Quest & Bia Ký; `[H]` / `[F1]` xem 28+1 Phản Ứng. |
| `[P]` / `[G]` / `[K]` | Co-op / Bang Hội / Rương Gacha | `[P]` Tổ đội 2–4 người · `[G]` Bang Hội · `[K]` Rương Mùa. |

> [!TIP]
> Nhấn **`[V]`** nếu muốn thu gọn cụm HUD khi đánh Boss ở màn hình nhỏ, và **`[F11]`** để bật toàn màn hình ngang.

---

## Ngày 1: Thị Trấn Khởi Nguyên, Rương Tân Thủ & Ngoại Vi Rừng (Lv 1–2)

**Thị Trấn Khởi Nguyên (`town`)** nay gồm **Quảng Trường An Toàn** (tự động hồi máu) thông thẳng sang **Ngoại Vi Rừng Khởi Nguyên** qua vòm đá phía Tây `(68, 78..82)`. Toàn bộ khu vực được bao bọc bởi tường đá để tân thủ luyện tập an toàn trước khi phá Cổng Niêm Phong đầu tiên:

1. **Sân Tập Khởi Nguyên & Rương Tân Thủ `(77, 82)`:** Nhân vật vào **Sân Tập Khởi Nguyên** sẽ được trang bị sẵn Vũ Khí Sơ Khai khớp Class; nếu bỏ qua sân tập, hãy nhấn **`[F]`** mở Rương Cá Nhân tại Quảng Trường và bấm **`⚡ LẤY & TRANG BỊ NGAY`** để nhận Vũ Khí Khởi Đầu:
   - **Prism Knight** *(Vệ Binh Lăng Kính)* → `Kiếm Thép Sơ Khai` (`wpn_starter`)
   - **Chroma Mage** *(Pháp Sư Sắc Độ)* → `Trượng Gỗ Tập Sự` (`wpn_apprentice_staff`)
   - **Bit Rogue** *(Sát Thủ Điểm Ảnh)* → `Song Đao Thép Nguội` (`wpn_rust_daggers`)
   - **Pixel Tinker** *(Kỹ Sư Mạch Sáng)* → `Súng Hạt Sơ Khai` (`wpn_scrap_pistol`)
   - **Chroma Ranger** *(Xạ Thủ Tinh Linh)* → `Đoản Cung Tân Binh` (`wpn_oak_shortbow`)
2. **Hoàn thành 6 bước Thực Hành Sân Tập:** Tập `WASD`, `LMB ×3`, `Giữ LMB`, `Space`, `[E]` và `[1]`/`[F]` theo hướng dẫn trực quan để nhận **`+80G` & Dầu Phủ Quang Phổ**.
3. **Nhận Nhiệm Vụ Hồi I & Ghé Dịch Vụ Quảng Trường:**
   - **Trưởng Làng Elian `(80, 78)`:** Nhận các nhiệm vụ khởi đầu (*Thanh Tẩy Đồng Cỏ Xám*, *Tiếng Vọng Từ Bia Đá Cổ*, *Khai Thác Tinh Thể Sống*, *Đôi Mắt Của Thợ Rèn Kael*).
   - **Thợ Rèn Kael `(74, 78)`:** Cường hóa vũ khí lên `+1..+3` (`100%` thành công, không bao giờ vỡ đồ).
   - **Thương Nhân Mira `(86, 78)` & Đài Chuyển Chức `(80, 74)`:** Mua `Ống Máu Sơ Khai` (`[1]`), `Dầu Phủ Quang Phổ` (`[4]`) hoặc đổi Class bất kỳ lúc nào mà vẫn giữ nguyên cấp độ & túi đồ.
   - **Thủ Vệ Thánh Cổng Veyra (`npc_gatekeeper`, `(84, 82)`):** Đứng cạnh **Cổng Thánh Điện Quảng Trường (`town_to_dungeon`)** ở phía Đông — ghi nhớ bạn sẽ quay lại gặp Veyra khi đạt `Lv 10`!
4. **Luyện Cấp & Khai Khoáng Tại Ngoại Vi Rừng Khởi Nguyên (`town`, Lv 1–2):**
   - Đi qua vòm cổng Tây `(68, 80)` vào khu Ngoại Vi khép kín: có **2 trại `null_slime` (6 quái Lv 1)** tại `(58, 76)` & `(59, 86)` và **2 mỏ Quặng Sắt (`iron_vein`)** tại `(57, 72)` & `(61, 88)`.
   - Farm tới khi đạt **`Lv 2`**, tích lũy **`3× Lõi Glitch` (`mat_glitch_core`)** và **`2× Quặng Sắt Xám` (`mat_iron_ore`)**.
5. **Ghép Ấn Khởi Hành — Phá Cổng Niêm Phong 1 (`town_to_meadow` tại `(56, 80)`):**
   - Lại gần cổng Tây Ngoại Vi nhấn **`[F]`** để tiêu hao `3 mat_glitch_core + 2 mat_iron_ore` và chính thức bước vào **Đồng Cỏ Xám (`meadow`)**!

> [!NOTE]
> Hãy **đăng ký / đăng nhập tài khoản** thay vì chơi Guest nếu muốn gắn bó lâu dài. Chế độ Guest chỉ lưu tạm trong phiên trình duyệt và không dùng được Cloud Save, Điểm danh 7 ngày, Giao dịch hay Bang Hội `[G]`.

---

## Điểm Danh Tân Thủ 7 Ngày (Giờ Máy Chủ UTC+7)

Hệ thống **Điểm Danh Tân Thủ 7 Ngày** vận hành hoàn toàn theo **giờ máy chủ `UTC+7` (`Asia/Ho_Chi_Minh`)**:

- **Mốc sang ngày mới:** Đúng `00:00 UTC+7` hàng ngày (không thể chỉnh đồng hồ thiết bị để nhận sớm ngày tương lai).
- **Lộ trình quà tăng tiến:** Nhận Vàng, Mảnh Lăng Kính, bình Máu/Thể Lực, **Chìa Rương Mùa Xuân** và trang bị **khớp Class đang chơi** ở **Ngày 3** (vũ khí Hiếm `+1`) và **Ngày 7** (trang bị Sử Thi `+2`).
- **Điểm danh bù (Catch-up):** Nếu lỡ bỏ qua ngày trước trong chu kỳ, dùng **Vàng** (`50G / ngày`) để nhận bù các ngày đã qua.
- **An toàn khi túi đầy:** Nếu hành trang (`40–80` ô) đang chật, vật phẩm thưởng tự chuyển vào **Hòm Thư** để bạn dọn túi rồi nhận sau.

---

## Ngày 2–3: Đồng Cỏ Xám, Bãi Biển San Hô & Phá Ấn Boss 1

Từ **Đồng Cỏ Xám (`meadow`, Lv 2–5)** trở đi, không còn lối tắt từ Thị Trấn — mọi vùng đất đều nối theo tuyến **8 Cổng Niêm Phong**:

1. **Làm chủ `meadow` & gặp Trinh Sát Rừng Rowan (`npc_scout_meadow`, `(54, 56)`):**
   - Thắp **Trụ Cửa Ngõ Đồng Cỏ** `(52, 56)` và **Trụ Đồi Gió Xám** `(22, 28)` để đẩy lùi sương Nhiễu Trắng và mở Dịch Chuyển Nhanh `[M]`.
   - Gặp **Rowan** cạnh trụ cửa ngõ để đổi `2 mat_iron_ore + 15G` lấy bình máu nhỏ hoặc nhận buff tốc độ *Scout Sight* (`+12% SPD` trong `45s`).
   - Nâng vũ khí & giáp **Tier 2** lên `+2..+3` *(lưu ý cơ chế Soft Level-Tier Sync giữ nguyên 100% chỉ số cho đồ Tier 2 ở Lv 3–5)*.
2. **Hạ Boss 1 `boss_xing_warden` (`(16, 18)`) — Phá Ấn `meadow_to_beach`:**
   - Khi Boss dựng **Giáp Trắng**, dùng **Tụ Lực (`Giữ LMB`)** hoặc **Quá Tải (`Hỏa + Lôi`)** để phá giáp, kết hợp `[E]` & `[Q]`.
   - Hạ `boss_xing_warden` để mở khóa cổ vật **Tier 2 Uncommon** `hid_boss_warden_mantle` và thu thập **`1× mat_warden_crest`** (*Ấn Chiến Thần Vệ Thạch*) + **`2× mat_ancient_sap`** (*Nhựa Cổ Thụ Ngàn Năm*).
   - Đạt **`Lv 4`** và tới cổng phía Bắc `meadow` `(60, 44)` nhấn **`[F]`** mở Ấn 2 **`meadow_to_beach`**!
3. **Chinh phục Bãi Biển San Hô (`beach`, Lv 4–7) & Ngư Dân Corin (`npc_angler_beach`, `(84, 12)`):**
   - Ghé **Corin** ở bãi cát cửa ngõ để đổi `2 mat_tide_salt + 15G` lấy nước khoáng thể lực, `1 mat_coral_pearl + 45G` lấy bình máu vừa, hoặc nhận buff *Tide Haste* (`+15% SPD` trong `60s`).
   - Săn mỏ & quái bờ biển để gom **`2× mat_coral_pearl` + `3× mat_tide_salt` + `150 Gold`**, đạt **`Lv 6`** rồi mở Ấn 3 **`beach_to_quartz`** tiến vào **Rừng Thạch Anh (`quartz`)**!

---

## Ngày 4–5: Rừng Thạch Anh, Đầm Lầy Mù Sương & Thánh Điện Khảo Nghiệm

Giai đoạn giữa tuần đầu mở khóa hệ **Khảm Sắc Tố `+5`**, **Bang Hội `[G]`**, **Rương Gacha `[K]`** và **Thánh Điện Khảo Nghiệm (`dungeon_sanctum`)**:

1. **Rừng Thạch Anh (`quartz`, Lv 6–10) & Học Giả Lyra (`npc_scholar_quartz`, `(106, 54)`):**
   - Gặp **Lyra** để đổi `3 mat_quartz_shard + 30G` lấy Bột Sắc Tố `mat_pigment_cyan` / `mat_pigment_gold`, hoặc học buff *Elemental Resonance* (`+15% ATK & Crit` `45s`, `60G`).
   - Đập vũ khí **Tier 3** lên **`+5`** tại Thợ Rèn Kael (dùng thêm `2 Mảnh Lăng Kính` từ `+4` để tăng `+15%` tỉ lệ) và khảm Bột Sắc Tố.
   - Làm quen **Tinh Anh Phản Đòn**: Khi quái nháy `!` đỏ do spam `LMB`, ngắt chiêu bằng `Giữ LMB`, `[E]` hoặc **Phản Ứng Nguyên Tố**.
   - Hạ Boss 2 **`boss_blight_root`** (`(138, 20)` — rơi cổ vật **Tier 3 Rare** `hid_boss_prism_visor`), đạt **`Lv 8`**, gom **`1× mat_elder_core` + `4× mat_quartz_shard` + `2× mat_prism_shard`** để phá Ấn 4 **`quartz_to_marsh`**!
2. **Đầm Lầy Mù Sương (`marsh`, Lv 8–12) & Dược Sư Vesper (`npc_herbalist_marsh`, `(84, 12)`):**
   - Gặp **Vesper** để pha bình máu lớn (`2 mat_marsh_peat + 1 mat_marsh_lotus + 40G`), `pot_aegis_flask` (`1 mat_marsh_lotus + 60G`) hoặc Thanh Tẩy hồi đầy HP & Thể Lực (`35G`).
   - Tích lũy **`2× mat_marsh_lotus` + `4× mat_marsh_peat` + `1× mat_crystal_heart` + `400 Gold`**, đạt **`Lv 11`** để mở Ấn 5 **`marsh_to_amber`** sang **Hầm Mỏ Hổ Phách (`amber`)**!
3. **Thử Lửa Tại Cổng Thánh Điện Quảng Trường (`town_to_dungeon` → `dungeon_sanctum`, Lv 10–25):**
   - Khi đạt **`Lv 10`**, quay về **Đông Quảng Trường Thị Trấn `(86, 82)`** gặp **Thủ Vệ Thánh Cổng Veyra (`npc_gatekeeper`, `(84, 82)`)** để kiểm tra 4 ngưỡng thực chiến (**không tiêu hao vật phẩm**):
     - **`Lv >= 10`** · **`ATK + MAG >= 75`** · **`DEF >= 35`** · **`MaxHP >= 480`**
   - Nhận Gói Chuẩn Bị 1 lần từ Veyra, rồi bước qua `town_to_dungeon` vào **Thánh Điện Khảo Nghiệm (`dungeon_sanctum`)** gồm **5 phòng thử thách**!
   - Tại sảnh an toàn `(80, 8..16)`, gặp **Quan Giám Khảo Orin (`npc_curator_dungeon`, `(84, 12)`)** để chọn Độ Khó **`Tier 1` (`1.00×`), `Tier 2` (`1.35×`), hoặc `Tier 3` (`1.75×`)** và nhận 1 Phước Lành (`fury` / `bastion` / `swiftness`).
4. **Bang Hội `[G]` & Rương Gacha `[K]`:** Gia nhập hoặc lập Bang Hội `[G]` (nhận buff XP/Vàng/Luck & làm Nhiệm Vụ Tuần), mở Rương Mùa `[K]` tại `(80, 86)` (Pity chắc chắn ở lượt `10` và `25`).

---

## Ngày 6–7: Hầm Mỏ Hổ Phách, Núi Lửa, Hang Băng & Phế Tích (Lv 15–17+)

Chặng nước rút cuối tuần đưa bạn vượt qua **3 vùng khắc nghiệt nhất** để mở cánh cửa **Phế Tích Vô Sắc (`ruins`)**:

1. **Hầm Mỏ Hổ Phách (`amber`, Lv 11–14) & Thợ Đúc Durgan (`npc_smelter_amber`, `(54, 108)`):**
   - Không cần chạy về Thị Trấn! **Durgan** hỗ trợ **Cường hóa dã chiến `+1..+7`** ngay trong mỏ và tinh luyện `2 mat_eclipse_coal + 2 mat_amber_gem -> 2 mat_prism_shard`.
   - Khảm Bột Sắc Tố **Băng** hoặc **Hư Không** lên vũ khí **Tier 4**, hạ Boss 3 **`boss_gilded_null`** (`(20, 140)` — rơi cổ vật **Tier 4 Epic** `hid_boss_null_treads`).
   - Đạt **`Lv 13`**, gom **`1× mat_amber_fang` + `3× mat_eclipse_coal` + `4× mat_amber_gem`** để mở Ấn 6 **`amber_to_volcano`**!
2. **Núi Lửa Tro Đỏ (`volcano`, Lv 13–16) & Lửa Sư Ignis (`npc_pyromancer_volcano`, `(84, 12)`):**
   - Gặp **Ignis** chế tạo dược phẩm tăng công (`2 mat_magma_core + 1 mat_obsidian_shard + 75G`) hoặc nhận buff *Molten Fury* (`+20% ATK & +10% Crit` `60s`, `120G`).
   - Khuyên rủ Tổ Đội Co-op **`[P]`** farm `Chiến Binh Hổ Phách` & mỏ nham thạch lấy **`3× mat_magma_core` + `3× mat_obsidian_shard` + `2× mat_blood_shard` + `900 Gold`**, đạt **`Lv 15`** để phá Ấn 7 **`volcano_to_ice_cave`**!
3. **Hang Băng Lam (`ice_cave`, Lv 15–18) & Băng Tế Tư Glacia (`npc_cryomancer_ice`, `(84, 12)`):**
   - Săn tỷ lệ `Sử Thi + Huyền Thoại` cực cao và nhờ **Glacia** tinh luyện **`4 mat_frost_crystal + 250G → 1 mat_permafrost_core`** (*Lõi Băng Vĩnh Cửu*) + buff *Glacial Aegis* (`+30% DEF 60s` + đầy HP, `120G`).
   - Đạt **`Lv 17`**, bảo đảm đã hạ đủ **3 Boss trước** (`boss_xing_warden`, `boss_blight_root`, `boss_gilded_null`), chuẩn bị **`2× mat_permafrost_core` + `4× mat_frost_crystal` + `1× mat_void_prism` + `1500 Gold`** để mở Ấn cuối **`ice_cave_to_ruins`**!
4. **Phế Tích Vô Sắc (`ruins`, Lv 17–20+) & Hiệp Sĩ Kaelen (`npc_chronicle_ruins`, `(106, 108)`):**
   - Gặp **Kaelen** xem bảng kiểm 4 World Boss, mua **`charm_undying`** (`160G`) / **`pot_coating`** (`60G`) hoặc dùng **Triệu Hồi Lại Boss Đã Hạ (`500G`)** trước khi đối đầu **World Boss `boss_the_eraser`** (`(128, 126)`).

---

## Quy Tắc Anti-Snowball, Đồng Bộ Trang Bị & 10 NPC Vùng

Để trải nghiệm leo cấp từ `Lv 1` lên `Lv 20+` luôn cân bằng, đừng bỏ qua 4 quy tắc cốt lõi dưới đây:

- **Soft Level-Tier Gear Sync (Đồng bộ Cấp–Tier):** Nhân vật tự phát huy **`100%`** sức mạnh trang bị khi dùng đúng trần Tier theo cấp:
  - `Lv 1–2: Tier 1` · `Lv 3–5: Tier 2` · `Lv 6–10: Tier 3` · `Lv 11–14: Tier 4` · `Lv 15+: Tier 5`.
  - Đồ vượt trần cấp sẽ bị nén dần hiệu quả (`0.78×` khi vượt 1 bậc, `0.56×` khi vượt 2 bậc, tối thiểu `0.45×`) — vì vậy hãy nâng cấp đều tay thay vì chỉ chạy theo đồ vượt cấp!
- **Hệ Số Vũ Khí Vùng vs Boss:** Đem vũ khí thấp hơn Tier khuyến nghị của map đi đánh Boss sẽ bị giảm nhẹ sát thương (`0.92×` khi thiếu 1 Tier, `0.82×` khi thiếu từ 2 Tier trở lên).
- **Chống One-Shot Boss:** Mỗi nhát đánh đơn lẻ lên Boss bị giới hạn tối đa **`18% MaxHP`** của Boss — hãy phối hợp **Phản Ứng Nguyên Tố**, **Tụ Lực** và **Chroma Dodge** thay vì chỉ trông chờ 1 đòn chí mạng.
- **Tận Dụng 10 NPC Chuyên Trách Vùng:**
  `npc_gatekeeper` **Veyra** (`town`) · `npc_scout_meadow` **Rowan** (`meadow`) · `npc_angler_beach` **Corin** (`beach`) · `npc_scholar_quartz` **Lyra** (`quartz`) · `npc_herbalist_marsh` **Vesper** (`marsh`) · `npc_smelter_amber` **Durgan** (`amber`) · `npc_pyromancer_volcano` **Ignis** (`volcano`) · `npc_cryomancer_ice` **Glacia** (`ice_cave`) · `npc_chronicle_ruins` **Kaelen** (`ruins`) · `npc_curator_dungeon` **Orin** (`dungeon_sanctum`).

---

## Bảng Tham Chiếu 10 Bản Đồ, 8 Cổng Niêm Phong & Waypoint

| Bản Đồ (`mapId`) | Tier & Dải Cấp | Điều Kiện Cổng Vào / Ấn Niêm Phong | NPC Chuyên Trách | Trụ Sắc Màu (Waypoint) |
| :--- | :--- | :--- | :--- | :--- |
| **Thị Trấn Khởi Nguyên** (`town`) | Tier 0 · `Lv 1–2` | Điểm xuất phát + Ngoại Vi Khép Kín | **Veyra** `(84, 82)` *(cùng Elian, Kael, Mira)* | `Quảng Trường Khởi Nguyên` *(mở sẵn)* |
| **Đồng Cỏ Xám** (`meadow`) | Tier 1 · `Lv 2–5` | Ấn 1 `town_to_meadow` `(56, 80)`: `Lv 2 + 3 mat_glitch_core + 2 mat_iron_ore` | **Rowan** `(54, 56)` | `Trụ Cửa Ngõ Đồng Cỏ`, `Trụ Đồi Gió Xám` |
| **Bãi Biển San Hô** (`beach`) | Tier 1 · `Lv 4–7` | Ấn 2 `meadow_to_beach` `(60, 44)`: `Lv 4 + boss_xing_warden + 1 mat_warden_crest + 2 mat_ancient_sap` | **Corin** `(84, 12)` | `Cửa Bờ Cát`, `Rạn San Hô` |
| **Rừng Thạch Anh** (`quartz`) | Tier 2 · `Lv 6–10` | Ấn 3 `beach_to_quartz`: `Lv 6 + 2 mat_coral_pearl + 3 mat_tide_salt + 150G` | **Lyra** `(106, 54)` | `Trụ Rừng Pha Lê`, `Trụ Cổ Thụ Thạch Anh` |
| **Đầm Lầy Mù Sương** (`marsh`) | Tier 2 · `Lv 8–12` | Ấn 4 `quartz_to_marsh`: `Lv 8 + boss_blight_root + 1 mat_elder_core + 4 mat_quartz_shard + 2 mat_prism_shard` | **Vesper** `(84, 12)` | `Bến Mù Sương`, `Lòng Đầm` |
| **Hầm Mỏ Hổ Phách** (`amber`) | Tier 3 · `Lv 11–14` | Ấn 5 `marsh_to_amber`: `Lv 11 + 2 mat_marsh_lotus + 4 mat_marsh_peat + 1 mat_crystal_heart + 400G` | **Durgan** `(54, 108)` | `Trụ Cổng Mỏ Hổ Phách`, `Trụ Lò Dung Nham` |
| **Núi Lửa Tro Đỏ** (`volcano`) | Tier 6 · `Lv 13–16` | Ấn 6 `amber_to_volcano` `(52, 108)`: `Lv 13 + boss_gilded_null + 1 mat_amber_fang + 3 mat_eclipse_coal + 4 mat_amber_gem` | **Ignis** `(84, 12)` | `Cửa Núi Tro`, `Miệng Lửa` |
| **Hang Băng Lam** (`ice_cave`) | Tier 5 · `Lv 15–18` | Ấn 7 `volcano_to_ice_cave`: `Lv 15 + 3 mat_magma_core + 3 mat_obsidian_shard + 2 mat_blood_shard + 900G` | **Glacia** `(84, 12)` | `Cửa Hang Băng`, `Lõi Băng` |
| **Phế Tích Vô Sắc** (`ruins`) | Tier 4 · `Lv 17–20+` | Ấn 8 `ice_cave_to_ruins`: `Lv 17 + 3 Boss (Warden, Blight, Null) + 2 mat_permafrost_core + 4 mat_frost_crystal + 1 mat_void_prism + 1500G` | **Kaelen** `(106, 108)` | `Trụ Cổng Phế Tích`, `Trụ Đấu Trường Vô Sắc` |
| **Thánh Điện Khảo Nghiệm** (`dungeon_sanctum`) | Trial · `Lv 10–25` | Cổng Đông Quảng Trường `town_to_dungeon` `(86, 82)`: `Lv >= 10, ATK+MAG >= 75, DEF >= 35, MaxHP >= 480` *(lặp lại, không tốn đồ)* | **Orin** `(84, 12)` | `wp_dungeon_entrance` `(80, 10)` |
