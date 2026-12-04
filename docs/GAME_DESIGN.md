# PIXTEL — Thiết Kế Gameplay Toàn Diện: Lộ Trình Kết Hợp A+B+C Hybrid (`docs/GAME_DESIGN.md`)

> **Trạng thái:** **ĐÃ PHÊ DUYỆT & CHỐT LỘ TRÌNH KẾT HỢP `A + B + C HYBRID` (ROADMAP LOCKED)** — Chuyển sang triển khai trực tiếp Kiến Trúc Tiến Trình 10 Bản Đồ, 8 Cổng Niêm Phong, Cổng Thánh Điện Quảng Trường, Anti-Snowball & 10 NPC Chuyên Trách Vùng.
> **Cơ sở dữ liệu & kiến trúc nền:** Xây dựng nối tiếp trực tiếp trên hạ tầng đã kiểm chứng của PIXTEL (`10` bản đồ gồm `9` bản đồ thế giới tuyến tính + `dungeon_sanctum`, `163+` vật phẩm, `23` quái/Boss, `4` Class, `9` Nguyên Tố, `16` Exotic, `59` công thức Lò Rèn, Server Loot/Pity Phase 4, Escrow Trade/Guild Phase 3, LiveOps UTC+7 Phase 7, và `/wiki/` Phase 6).

---

## a) Cấu Trúc 10 Bản Đồ, Cổng Niêm Phong Leo Thang, Anti-Snowball & NPC Vùng

Kiến trúc thế giới được chốt theo **chuỗi tiến trình tuyến tính 9 vùng (`town → meadow → beach → quartz → marsh → amber → volcano → ice_cave → ruins`)** kết hợp **Thánh Điện Khảo Nghiệm (`dungeon_sanctum`, Lv 10–25)** mở từ Quảng Trường Thị Trấn. Toàn bộ lối tắt nhảy thẳng từ `town` sang `quartz`/`amber`/`ruins` bị loại bỏ; người chơi chinh phục tuần tự từng tầng qua **8 Cổng Niêm Phong Leo Thang (`PORTAL_UNLOCK_RULES`)** và hệ **Anti-Snowball** chống phá cân bằng từ Boss 1.

### a.1. Làng Khởi Nguyên & Ngoại Vi Rừng Khởi Nguyên Khép Kín (`town`, Lv 1–2)

- **Phạm vi tường đá khép kín:** Khi đang ở `town` (`worldMap.ts`), toàn bộ khu vực trung tâm **Quảng Trường Khởi Nguyên** (`[68..92, 68..92]`, vùng an toàn) nối liền với **Ngoại Vi Rừng Khởi Nguyên** (`[54..68, 68..90]`) thông qua vòm cổng đá tại `(68, 78..82)`. Hệ tường đá bao quanh ngăn vật lý 4 góc phần tư bên ngoài để tân thủ không đi lạc sớm sang bản đồ ngoài.
- **Nội dung farm Lv 1–2 tại Ngoại Vi (`worldConfig.ts`):**
  - **2 Trại Quái Tân Thủ (`biome: "town"`):** `(58, 76)` và `(59, 86)` sinh tổng cộng **`6` `null_slime` (Lv 1)** giúp tân thủ luyện đòn `LMB`, Tụ Lực, `[E]`, nhặt `mat_glitch_core` (*Lõi Glitch*) và đạt **Lv 2**.
  - **2 Mỏ Quặng Sắt Khởi Đầu (`iron_vein`, `biome: "town"`):** Đặt tại `(57, 72)` và `(61, 88)` để khai thác `mat_iron_ore` (*Quặng Sắt Xám*).
- **2 Cổng Thoát Duy Nhất Tại Thị Trấn:**
  - **Phía Tây `(56, 80)` — `town_to_meadow`:** Cổng Niêm Phong đầu tiên dẫn tới `meadow` (yêu cầu **Ấn Khởi Hành**).
  - **Phía Đông Quảng Trường `(86, 82)` — `town_to_dungeon`:** Cổng Thánh Điện Khảo Nghiệm dẫn tới `dungeon_sanctum` (kiểm tra ngưỡng sức mạnh lặp lại mỗi lần vào), bên cạnh có **Thủ Vệ Thánh Cổng Veyra (`npc_gatekeeper`)** tại `(84, 82)`.

### a.2. Chuỗi 10 Bản Đồ Tuyến Tính & Lộ Trình Vùng (`Lv 1 – 50` Roadmap)

| Thứ Tự | `mapId` | Tên Bản Đồ | Vai Trò & Dải Cấp | Đường Kết Nối & Cổng Tiếp Theo | 3 Phân Khu / Trải Nghiệm Đặc Thù |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **0** | `town` | **Thị Trấn Khởi Nguyên & Ngoại Vi** | Hub Khởi Đầu (`Lv 1–2`) | Chỉ mở 2 cổng: `town_to_meadow` `(56, 80)` & `town_to_dungeon` `(86, 82)` | Quảng trường an toàn (Elian, Kael, Mira, Veyra, Gacha, Class Altar, Rương Tân Thủ) + Ngoại Vi Rừng `null_slime` & `iron_vein`. |
| **1** | `meadow` | **Đồng Cỏ Xám** | Vùng Khởi Đầu (`Lv 2–5`, `minLevel: 1`) | Mở sau Ấn 1 `town_to_meadow`; đi tiếp `meadow_to_beach` & về `town` | Bãi Slime/Bọ dày · Mỏ Sắt/Nhựa Cổ · Boss 1 **`boss_xing_warden`** (capped Tier 2). |
| **2** | `beach` | **Bãi Biển San Hô** | Vùng Tiến Bậc (`Lv 4–7`, `minLevel: 3`) | Mở sau Ấn 2 `meadow_to_beach`; đi tiếp `beach_to_quartz`, lùi `meadow`, về `town` | Bãi cát & rạn san hô · Farm `mat_coral_pearl` + `mat_tide_salt` · Mỏ San Hô/Muối Triều. |
| **3** | `quartz` | **Rừng Thạch Anh** | Vùng Thử Thách (`Lv 6–10`, `minLevel: 5`) | Mở sau Ấn 3 `beach_to_quartz`; đi tiếp `quartz_to_marsh`, lùi `beach`, về `town` | Bãi Pha Lê (khảm Bột Sắc Tố `+5`) · Tinh anh phản đòn · Boss 2 **`boss_blight_root`**. |
| **4** | `marsh` | **Đầm Lầy Mù Sương** | Vùng Trung Gian (`Lv 8–12`, `minLevel: 6`) | Mở sau Ấn 4 `quartz_to_marsh`; đi tiếp `marsh_to_amber`, lùi `quartz`, về `town` | Bãi bùn cổ xưa · Farm `mat_marsh_lotus` & `mat_marsh_peat` · Chế dược phẩm & Set T3. |
| **5** | `amber` | **Hầm Mỏ Hổ Phách** | Vùng Nguy Hiểm (`Lv 11–14`, `minLevel: 10`) | Mở sau Ấn 5 `marsh_to_amber`; đi tiếp `amber_to_volcano`, lùi `marsh`, về `town` | Đường ray dung nham · Cường hóa dã chiến `+1..+7` · Boss 3 **`boss_gilded_null`**. |
| **6** | `volcano` | **Núi Lửa Tro Đỏ** | Vùng Ác Chiến (`Lv 13–16`, `minLevel: 12`) | Mở sau Ấn 6 `amber_to_volcano`; đi tiếp `volcano_to_ice_cave`, lùi `amber`, về `town` | Trại Chiến Binh Hổ Phách dày đặc · Mỏ `mat_magma_core` & `mat_obsidian_shard`. |
| **7** | `ice_cave` | **Hang Băng Lam** | Vùng Áp Chót (`Lv 15–18`, `minLevel: 15`) | Mở sau Ấn 7 `volcano_to_ice_cave`; đi tiếp `ice_cave_to_ruins`, lùi `volcano`, về `town` | Mê cung thạch nhũ · Tinh luyện `mat_permafrost_core` mở khóa chìa Phế Tích · Tỉ lệ Epic/Legendary cao. |
| **8** | `ruins` | **Phế Tích Vô Sắc** | Đỉnh Endgame Thế Giới (`Lv 17–20+`, `minLevel: 15`) | Mở sau Ấn 8 `ice_cave_to_ruins`; lùi `ice_cave` hoặc về `town` | Hành lang tẩy trắng · Đấu **World Boss `boss_the_eraser`** · Triệu hồi lại Boss đã hạ. |
| **Trial** | `dungeon_sanctum` | **Thánh Điện Khảo Nghiệm** | Phụ Bản Khảo Nghiệm (`Lv 10–25`, `minLevel: 10`) | Vào trực tiếp từ Quảng Trường Thị Trấn `town_to_dungeon` `(86, 82)`; về qua `dungeon_to_town` `(80, 8)` | **5 Phòng Thử Thách Procedural** (`mapInstanceLayout.ts`) + Sảnh an toàn `(80, 8..16)` (`wp_dungeon_entrance` `(80, 10)`) + **Challenge Tier `1 / 2 / 3`**. |

> *(Lộ trình Hậu kỳ từ B+C tiếp tục mở rộng sau `ruins`: `prism_citadel` Lv 30–40, `void_abyss` Lv 40–50, `Khe Nứt Lăng Kính`, `Pháo Đài Phai Sắc`, `Quảng Trường Hỗn Sắc`, và `Tháp Vô Tận` — xem mục `b` & `f.2`.)*

### a.3. 8 Cơ Chế Mở Khóa Cổng Leo Thang (`PORTAL_UNLOCK_RULES`) & Cổng Thánh Điện Quảng Trường

Mọi cổng chuyển vùng chính tuyến chỉ mở vĩnh viễn sau khi nhân vật đạt đủ **Cấp Độ + Boss Điều Kiện + Nguyên Liệu + Vàng** (và tiêu hao chi phí khi mở khóa, `consumesCostOnUnlock: true`):

| STT | `portalId` | Tuyến Đường | Cấp Yêu Cầu | Boss Yêu Cầu Hạ | Nguyên Liệu & Vàng Tiêu Hao (`consumesCostOnUnlock: true`) |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **1** | `town_to_meadow` | `town → meadow` | **Lv 2** | `—` | `3× mat_glitch_core` (*Lõi Glitch*) + `2× mat_iron_ore` (*Quặng Sắt Xám*) — **Ghép Ấn Khởi Hành** |
| **2** | `meadow_to_beach` | `meadow → beach` | **Lv 4** | `boss_xing_warden` | `1× mat_warden_crest` (*Ấn Chiến Thần Vệ Thạch*) + `2× mat_ancient_sap` (*Nhựa Cổ Thụ Ngàn Năm*) |
| **3** | `beach_to_quartz` | `beach → quartz` | **Lv 6** | `—` | `2× mat_coral_pearl` (*Ngọc Trai San Hô*) + `3× mat_tide_salt` (*Muối Triều Tinh Khiết*) + **`150 Gold`** |
| **4** | `quartz_to_marsh` | `quartz → marsh` | **Lv 8** | `boss_blight_root` | `1× mat_elder_core` (*Lõi Rễ Cổ Vùng 2*) + `4× mat_quartz_shard` (*Mảnh Thạch Anh*) + `2× mat_prism_shard` (*Mảnh Lăng Kính*) |
| **5** | `marsh_to_amber` | `marsh → amber` | **Lv 11** | `—` | `2× mat_marsh_lotus` (*Bạch Liên Đầm Lầy*) + `4× mat_marsh_peat` (*Than Bùn Đầm Sương*) + `1× mat_crystal_heart` (*Trái Tim Pha Lê Lạnh*) + **`400 Gold`** |
| **6** | `amber_to_volcano` | `amber → volcano` | **Lv 13** | `boss_gilded_null` | `1× mat_amber_fang` (*Nanh Cùng Kỳ Hổ Phách*) + `3× mat_eclipse_coal` (*Than Lò Nhật Thực*) + `4× mat_amber_gem` (*Mảnh Hổ Phách*) |
| **7** | `volcano_to_ice_cave` | `volcano → ice_cave` | **Lv 15** | `—` | `3× mat_magma_core` (*Lõi Dung Nham Tro Đỏ*) + `3× mat_obsidian_shard` (*Mảnh Hắc Diệu Thạch*) + `2× mat_blood_shard` (*Mảnh Huyết Thạch*) + **`900 Gold`** |
| **8** | `ice_cave_to_ruins` | `ice_cave → ruins` | **Lv 17** | **3 Boss:** `boss_xing_warden`, `boss_blight_root`, `boss_gilded_null` | `2× mat_permafrost_core` (*Lõi Băng Vĩnh Cửu*) + `4× mat_frost_crystal` (*Tinh Thể Băng Lam*) + `1× mat_void_prism` (*Lăng Kính Hư Vô*) + **`1500 Gold`** |

- **Cổng Thánh Điện Quảng Trường (`town_to_dungeon` tại Đông Quảng Trường Thị Trấn `(86, 82)`):**
  - Áp dụng **kiểm tra ngưỡng lặp lại mỗi lần vào** (`alwaysCheckRequirements: true`, `consumesCostOnUnlock: false` — **không tiêu hao vật phẩm hay vàng**):
    1. **`Lv >= 10`**
    2. **`ATK + MAG >= 75`** (`minCombatPower: 75`)
    3. **`DEF >= 35`** (`minDef: 35`)
    4. **`MaxHP >= 480`** (`minMaxHp: 480`)
  - Mục đích: Đảm bảo người chơi đủ thực lực trước khi bước vào 5 phòng khảo nghiệm `dungeon_sanctum` (Lv 10–25) và tránh vào chết oan khi chỉ mới cày cấp mà không nâng trang bị.

### a.4. Cân Bằng Anti-Snowball Boss 1–3 & Đồng Bộ Trang Bị Theo Cấp

Để **Boss 1 (`boss_xing_warden`)** không làm người chơi vượt đồ quá sớm và phá vỡ toàn bộ nửa đầu game, hệ thống áp dụng đồng thời **4 lớp chặn Anti-Snowball**:

1. **Giảm Trần Cổ Vật & Loot Boss 1–3 (`src/data/hiddenItems.ts`, `src/data/lootTables.ts`):**
   - `hid_boss_warden_mantle` (Boss 1 `boss_xing_warden`): Điều chỉnh từ T4 Epic về **Tier 2 · `uncommon`**, `baseStats: { def: 9, maxHp: 65, hpRegen: 1.0 }`. Bảng rơi `boss_xing_warden` giới hạn tối đa **Tier 2** (`uncommon`/`rare`) với `enhanceRange: [0, 0]`, loại bỏ trang bị/Exotic T4 rớt sớm ở `meadow`.
   - `hid_boss_prism_visor` (Boss 2 `boss_blight_root`): Điều chỉnh về **Tier 3 · `rare`**, `baseStats: { def: 11, maxHp: 85, mag: 8 }`; pool `boss_blight_root` giữ ngưỡng **Tier 3**.
   - `hid_boss_null_treads` (Boss 3 `boss_gilded_null`): Điều chỉnh về **Tier 4 · `epic`**, `baseStats: { def: 14, spd: 12, crit: 5 }`; pool `boss_gilded_null` giữ ngưỡng **Tier 4**.
   - `hid_boss_eraser_edge` (Boss 4 `boss_the_eraser`): Giữ nguyên **Tier 5 · `legendary`**.
2. **Đồng Bộ Mềm Cấp–Tier Trang Bị (`Soft Level-Tier Gear Sync` · `src/systems/inventorySystem.ts`):**
   - Trần Tier đồng bộ theo cấp nhân vật (`maxAllowedEquipTierForLevel`):
     `Lv 1–2 → T1` · `Lv 3–5 → T2` · `Lv 6–10 → T3` · `Lv 11–14 → T4` · `Lv 15+ → T5`.
   - Nếu `equipTier <= maxTier`: hiệu quả chỉ số đạt **`1.00×`** (100% nguyên vẹn). Nếu đeo đồ vượt trần (`equipTier > maxTier`), chỉ số trang bị nhân với hệ số `max(0.45, 1 - (equipTier - maxTier) * 0.22)` (vượt 1 bậc còn `0.78×`, vượt 2 bậc còn `0.56×`, sàn `0.45×`).
3. **Hệ Số Vũ Khí Vùng Khi Đánh Boss (`Regional Weapon Tier Multiplier` · `src/systems/combat.ts`):**
   - Khi tấn công Boss (`isBossTarget = true`) bằng vũ khí thấp hơn Tier khuyến nghị của vùng (`weaponTier < mapRecommendedTier`):
     - Thiếu `1` Tier: sát thương nhân **`0.92×`**.
     - Thiếu `>= 2` Tier: sát thương nhân **`0.82×`**.
     - Đạt hoặc vượt Tier khuyến nghị: giữ **`1.00×`**.
4. **Trần Sát Thương 1 Đòn Lên Boss (`Boss Single-Hit Cap` · `src/systems/combat.ts`):**
   - Mọi đòn đánh đơn lẻ lên Boss bị giới hạn tối đa **`18% MaxHP`** (`max(28, round(enemy.maxHp * 0.18))`), chặn triệt để tình trạng one-shot Boss bằng combo cộng dồn đột biến.

### a.5. Hệ Thống 10 NPC Chuyên Trách Vùng (`src/data/regionalNpcs.ts`)

Ngoài 3 NPC gốc ở Thị Trấn (`Elian`, `Kael`, `Mira`), mỗi trong **10 bản đồ** đều có 1 **Chuyên Gia Vùng** đứng tại trạm an toàn/cửa ngõ kèm sprite 16-bit & giọng bíp chiptune riêng:

| `id` | Tên & Chức Danh | `kind` | `mapId` | Tọa Độ `(tx, ty)` | Chức Năng Thực Chiến |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `npc_gatekeeper` | **Thủ Vệ Thánh Cổng Veyra** | `gatekeeper` | `town` | `(84, 82)` | Kiểm tra trực tiếp 4 ngưỡng vào Thánh Điện (`Lv >= 10`, `ATK+MAG >= 75`, `DEF >= 35`, `MaxHP >= 480`), phát Gói Chuẩn Bị 1 lần ở Lv >= 10 (`pot_hp`, `pot_stamina_minor`), mở bảng Chỉ Số `[I]`. |
| `npc_scout_meadow` | **Trinh Sát Rừng Rowan** | `scout` | `meadow` | `(54, 56)` | Theo dõi tiến độ Ấn `town_to_meadow`, đổi `2 mat_iron_ore + 15G -> 2 pot_hp_small`, ban buff *Scout Sight* (`+12% SPD` trong `45s`). |
| `npc_angler_beach` | **Ngư Dân San Hô Corin** | `artisan` | `beach` | `(84, 12)` | Đổi `2 mat_tide_salt + 15G -> pot_stamina_minor` & `1 mat_coral_pearl + 45G -> pot_hp`; ban buff *Tide Haste* (`+15% SPD` trong `60s`). |
| `npc_scholar_quartz` | **Học Giả Pha Lê Lyra** | `scholar` | `quartz` | `(106, 54)` | Đổi `3 mat_quartz_shard + 30G` lấy `mat_pigment_cyan` hoặc `mat_pigment_gold`; truyền dạy *Elemental Resonance* (`+15% ATK & Crit` trong `45s`, `60G`). |
| `npc_herbalist_marsh` | **Dược Sư Đầm Sương Vesper** | `herbalist` | `marsh` | `(84, 12)` | Pha chế `2 mat_marsh_peat + 1 mat_marsh_lotus + 40G -> pot_hp_greater` & `1 mat_marsh_lotus + 60G -> pot_aegis_flask`; Thanh Tẩy Phục Hồi (`35G`, đầy HP & Thể Lực). |
| `npc_smelter_amber` | **Thợ Đúc Hổ Phách Durgan** | `smelter` | `amber` | `(54, 108)` | Cường hóa dã chiến Vũ Khí / Giáp đang mặc (`+1..+7` bằng Vàng + `mat_iron_ore`/`mat_prism_shard`), tinh luyện `2 mat_eclipse_coal + 2 mat_amber_gem -> 2 mat_prism_shard`. |
| `npc_pyromancer_volcano` | **Lửa Sư Tro Đỏ Ignis** | `pyromancer` | `volcano` | `(84, 12)` | Chế tạo `2 mat_magma_core + 1 mat_obsidian_shard + 75G -> pot_tonic`; thi triển *Molten Fury* (`+20% ATK & +10% Crit` trong `60s`, `120G`). |
| `npc_cryomancer_ice` | **Băng Tế Tư Glacia** | `cryomancer` | `ice_cave` | `(84, 12)` | Tinh luyện `4 mat_frost_crystal + 250G -> 1 mat_permafrost_core` (mở khóa Ấn Phế Tích); thi triển *Glacial Aegis* (`+30% DEF 60s` + đầy HP, `120G`). |
| `npc_chronicle_ruins` | **Hiệp Sĩ Tàn Tích Kaelen** | `chronicle` | `ruins` | `(106, 108)` | Bảng kiểm World Boss (`boss_xing_warden`, `boss_blight_root`, `boss_gilded_null`, `boss_the_eraser`), bán `charm_undying` (`160G`) / `pot_coating` (`60G`), Triệu Hồi Lại Boss Đã Hạ (`500G`). |
| `npc_curator_dungeon` | **Quan Giám Khảo Orin** | `curator` | `dungeon_sanctum` | `(84, 12)` | Chọn Độ Khó Thánh Điện (`Tier 1: 1.00×`, `Tier 2: 1.35×`, `Tier 3: 1.75×`) và ban 1 Phước Lành Thánh Điện (`fury` / `bastion` / `swiftness`). |

### a.6. Boss Thế Giới Hồi Sinh Theo Lịch — Mắt Xích Tuần Hoàn (World Boss Loop)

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

## f) Đánh Giá Tác Động Codebase & Lộ Trình Kết Hợp `A + B + C Hybrid` Đã Phê Duyệt

### f.1. Ma Trận Tác Động Kỹ Thuật Theo Module Hiện Có

| Nhóm Tính Năng Triển Khai | File / Module PIXTEL Tác Động | Tái Sử Dụng Sẵn Có | Ghi Chú Kỹ Thuật & Độ An Toàn |
| :--- | :--- | :--- | :--- |
| **Ngoại Vi Làng Khởi Nguyên, 10 Bản Đồ & 8 Cổng Niêm Phong** | Mới `src/data/portalRules.ts`; sửa `src/data/types.ts`, `src/data/maps.ts`, `src/data/worldConfig.ts`, `src/world/worldMap.ts`, `src/world/mapInstanceLayout.ts`, `src/world/spawner.ts`, `src/systems/saveSystem.ts` | Bộ sinh `WorldMap`, procedural tileset & `EXPANSION_MAPS` 160×160, `WorldSpawner`, `migrateSaveData` tương thích ngược (`undefined` preserved). | **Đang triển khai (Wave 1):** Cô lập spawn theo `mapId`, bổ sung `dungeon_sanctum` 5 phòng, tường đá khép kín `town`, kiểm tra 8 ấn `PORTAL_UNLOCK_RULES` & `town_to_dungeon`. |
| **Anti-Snowball Boss 1–3 & Soft Level-Tier Gear Sync** | `src/data/hiddenItems.ts`, `src/data/lootTables.ts`, `src/systems/inventorySystem.ts`, `src/systems/combat.ts`, `docs/BALANCE.md` | `recalculatePlayerStats`, `damageEnemy`, `MAP_SOURCE_LOOT_MATRIX`, Pity Server Phase 4. | **Đang triển khai (Wave 1):** Giảm trần Boss 1–3, áp dụng `computeEquipLevelSyncFactor`, `computeRegionalWeaponTierMultiplier` (`0.92` / `0.82`) và trần `18% MaxHP`/đòn. |
| **10 NPC Chuyên Trách Vùng & Giao Diện Dịch Vụ** | Mới `src/data/regionalNpcs.ts`; sửa `src/graphics/heroSprites.ts`, `src/audio/chiptuneSynth.ts`, `src/ui/DialogueModal.ts`, `src/ui/HUD.ts`, `src/ui/QuestJournalModal.ts` | Sprite 16-bit & giọng bíp máy chữ cho từng NPC, `DialogueModal`, minimap HUD, Sổ Nhiệm Vụ `[J]`. | **Đang triển khai (Wave 1):** Lọc minimap theo `getNpcsForMap(activeMapId)`, giữ 100% logic gốc cho `elder` / `blacksmith` / `merchant`. |
| **World Boss Theo Lịch (`UTC+7`) & Dungeon Mở Rộng** | `server/coopServer.ts`, `server/eventService.ts`, `src/world/dungeonGenerator.ts`, `src/data/dungeons.ts`, `server/dungeonService.ts` | `instanceId` (`<= 20` người), `POST /api/loot/roll`, `MailboxService.sendMail`, WS Co-op, `/api/leaderboard`. | **Chặng tiếp theo (Wave 2 — Nhánh B):** Mở rộng Thánh Điện thành `Chroma Rift` biến thiên theo ngày & Hầm Ngục Sự Kiện theo khung giờ `UTC+7`. |
| **Nhiệm Vụ 4 Tuyến, Codex & Kinh Tế Non-P2W** | `src/data/quests.ts`, `src/systems/questSystem.ts`, `src/systems/forgeSystem.ts`, `src/data/sets.ts`, `src/data/shopCatalog.ts`, `server/shopService.ts` | `SaveDataV2/V3` (`64KB` cloud save limit), `InventorySystem`, `EventService` Pass milestones, Supabase idempotency. | **Chặng tiếp theo (Wave 2–3 — Nhánh B+C):** Hoàn tất Codex `/wiki/`, Set 4/6 món, Tháp Vô Tận & Thăng Hoa Sắc Quang; chưa nối cổng thanh toán tiền thật. |

---

### f.2. Lộ Trình Kết Hợp `A + B + C Hybrid` (Đã Phê Duyệt Chính Thức)

Dự án **chính thức khóa phương án kết hợp `A + B + C Hybrid`** — lấy lõi tiến trình chặt chẽ và chống snowball từ **A**, chiều sâu Live-RPG & kinh tế sạch từ **B**, và đỉnh endgame dài hạn từ **C**, triển khai theo 3 chặng nối tiếp an toàn:

1. **Chặng 1 — Lõi Tiến Trình Khép Kín, 8 Cổng Niêm Phong, Anti-Snowball & 10 NPC Vùng *(Từ Phương Án A — Đang Thực Thi)*:**
   - **Thế giới 10 bản đồ tuyến tính + Thánh Điện:** `town` (kèm Ngoại Vi Rừng Khởi Nguyên Lv 1–2 khép kín) → `meadow` → `beach` → `quartz` → `marsh` → `amber` → `volcano` → `ice_cave` → `ruins`, cộng thêm `dungeon_sanctum` (*Thánh Điện Khảo Nghiệm*, Lv 10–25) mở tại Đông Quảng Trường Thị Trấn (`town_to_dungeon`).
   - **8 Cổng Niêm Phong Leo Thang (`PORTAL_UNLOCK_RULES`) + Ngưỡng Thánh Điện:** Khóa tiến trình bằng cấp độ, chiến công hạ Boss, nguyên liệu bản địa và Vàng; kiểm tra lặp lại 4 chỉ số thực chiến (`Lv >= 10`, `ATK+MAG >= 75`, `DEF >= 35`, `MaxHP >= 480`) tại `town_to_dungeon`.
   - **Anti-Snowball & 10 NPC Vùng:** Giảm trần cổ vật/loot Boss 1–3, áp dụng Soft Level-Tier Gear Sync + Regional Weapon Tier Multiplier (`0.92` / `0.82`) + Boss single-hit cap `18% MaxHP`, đồng thời đặt 10 NPC chuyên trách cung cấp barter, buff, cường hóa dã chiến và chọn Challenge Tier `1/2/3`.

2. **Chặng 2 — Chuẩn Live-RPG Toàn Diện *(Từ Phương Án B — Kế Tiếp Sau Chặng 1)*:**
   - **Bãi Spot 3 Phân Khu & World Boss `UTC+7`:** Tái tổ chức `XP / Craft / Elite` rõ ràng và thêm khung giờ World Boss cộng đồng (`12:30`, `19:30`, `21:30 UTC+7`), sau đó mở rộng Act V–VI (`prism_citadel` Lv 30–40, `void_abyss` Lv 40–50).
   - **Song Trụ Dungeon:** Nâng cấp `dungeon_sanctum` / mở **Khe Nứt Lăng Kính (`Chroma Rift`)** 5 tầng + 3 Thẻ Phước Lành + Biến Dị Hằng Ngày, cùng 2 Hầm Ngục Sự Kiện giờ vàng (*Pháo Đài Phai Sắc* & *Quảng Trường Hỗn Sắc*).
   - **Nhiệm Vụ 4 Tuyến, Codex & Shop Sạch Non-P2W:** Hệ 4 tuyến (Chính/Phụ/Ngày-Tuần `UTC+7`/Bí Mật), Bộ Set 4/6 món, Bách Khoa Sưu Tầm `/wiki/` và Kinh tế 3 đơn vị (**Vàng / Tinh Thể Khóa / Ngọc Sắc Quang** mô phỏng server-side).

3. **Chặng 3 — Đỉnh Endgame Mở Rộng *(Từ Phương Án C — Hậu Kỳ)*:**
   - **Tháp Vô Tận (`Endless Tower 50+` tầng)** lưu mốc theo mùa.
   - **Thăng Hoa Sắc Quang (`Chroma Ascension` · Hậu Lv 35+)** tinh luyện XP dư mở khóa Ấn thụ động và nhánh Thiên Phú cho 4 Class.
   - **Bảng Xếp Hạng Mùa Giải (`Seasonal Ladder`) & Guild Raid Cấp 10** gắn với hệ Bang Hội `[G]` và `/wiki/#leaderboard`.

---

> [!IMPORTANT]
> **Quyết Định Đã Chốt (`LOCKED ROADMAP — A + B + C HYBRID`):** Tài liệu này là bản đặc tả thiết kế chính thức để các nhánh code (`work/r-maps-portals`, `work/r-npcs-ui`, `work/r-docs-balance`) triển khai đồng bộ Chặng 1 ngay lập tức, sau đó tiếp nối tuần tự Chặng 2 và Chặng 3. Mọi cửa hàng / gói nạp trong phạm vi thiết kế vẫn chỉ dùng tiền tệ thử nghiệm server-side và **tuyệt đối không nối cổng thanh toán tiền thật**.
