# PIXTEL Phase G0 & G1 (Wave 1) — Kiểm Kê Baseline, Nghiên Cứu Font Tiếng Việt SIL OFL 1.1 & So Sánh 3 Phương Án Mỹ Thuật (`PA-A / PA-B / PA-C`)

> **Ngày:** `2026-12-04` | **Nhánh tổng hợp:** `feat/g0-g1-wave1-foundation` *(trên nền `f4935af` — `PA1 PR1–PR5`)*  
> **Phạm vi Wave 1:** Hoàn thiện 100% tài liệu & mockup nền tảng **Phase G0 + G1** (`0` thay đổi code gameplay `src/`, `server/`, `tests/`), phục vụ duyệt **Checkpoint #1** trước khi triển khai `G2 → G9`.  
> **Tài liệu nguồn trong repo:** [ASSET_INVENTORY.md](../docs/ASSET_INVENTORY.md) · [DESIGN_RESEARCH.md](../docs/DESIGN_RESEARCH.md) · [ART_STYLE.md](../docs/ART_STYLE.md) · [VFX_STYLE.md](../docs/VFX_STYLE.md) · [CREDITS.md](../docs/CREDITS.md)

---

## 1. So Sánh Trực Quan 3 Phương Án Mỹ Thuật (`480×270` @ `4× NEAREST`)

![So sánh ngang 3 phương án PA-A, PA-B, PA-C tại Checkpoint #1](./assets/wave1-style-options-comparison.png)

> **Khuyến nghị tổng hợp Checkpoint #1:** Chọn **`PA-A (Chroma Sculpted 16-Bit+)`** làm ngôn ngữ xương sống cho toàn thế giới, 4 Class, NPC, Thị Trấn & UI ấm áp (kế thừa **100%** 5 PR PA1 `gfx/01–05`), kết hợp chọn lọc **Telegraph / VFX sắc nét & thẩm mỹ màn `ruins` từ `PA-B`** cùng **hào quang cường hóa `+5..+10`, Set Bonus & Ma pháp trận Boss từ `PA-C`**.

---

## 2. Tóm Tắt Baseline G0 (Kiểm Kê Asset, Bundle & Hiệu Năng `480×270`)

### 2.1. Thống kê toàn bộ tài sản hiện hữu tại mốc `f4935af`

| Nhóm tài sản | Số lượng kiểm kê chính xác | Hiện trạng & điểm lệch chuẩn G0 phát hiện |
|---|---:|---|
| **Class nhân vật (`src/data/classes.ts`)** | **`4` Class** | `prism_knight` (`115 HP / 11 ATK / 92 SPD`), `chroma_mage` (`90 / 12 / 96`), `bit_rogue` (`88 / 10 / 112`), **`pixel_tinker`** (`98 / 10 / 98` — chuẩn hóa tên thay vì *"Void Ranger"*). Thiếu `5` pose: `sprint`, `hurt`, `downed/death`, `revive`, `sit/rest`; ô `accessory` chưa nằm trong `buildLoadoutKey`; `codixel-paperdoll.png` (`4.14 KB`, `77f`) là dead code. |
| **Quái vật & Boss (`codixel-enemies.png`)** | **`23` loài / `370` frame** | Đủ 4 hướng (`front/back/left/right`); `:atk` mới có `1` frame/hướng (cần nâng `2f` Ant + Act), thiếu `boss_intro` / `phase_shift` riêng. Có `6` loài Counter (`v3.8`). |
| **Vật phẩm & Trang bị (`ITEMS`)** | **`151` item** | `22` icon `48×48` (`core16-items.png`), `110` icon `24×24` (`codixel-icons.png`), còn **`19` item fallback `16×16`** (`8` pigment, `4` boss mat, `5` phụ kiện, `pot_coating`, `charm_undying`). `7` Set Bonus (`3` Core-3 + `4` Biome-4). |
| **Kỹ năng, Nguyên tố & Bản đồ** | **`44` Skills `[E]` · `9` Hệ · `29` Phản ứng · `9` Maps** | `18` `RichTileSet` pre-baked lúc boot (`~900` canvas). Server `VALID_ATTACK_KINDS` (`19`) thiếu `12/31` `HeroAttackKind` client. |
| **Kho VFX (`VfxManager` & `pixelfx`)** | **`74` `PIXELFX_MODS` / `79` file** | `74` `ATLAS_PRESETS` (`30` warm-up), `5` file stock trên đĩa chưa đăng ký; chưa có Quality Tiers (`Cao/Vừa/Thấp/Tắt`) & `prefers-reduced-motion` (`0` rule); hazard mặt đất dùng `fillRect` thô. |
| **Vật thể PA1 (`gfx/01–05`)** | **Hoàn tất `5` PR** | NPC (`40×40`, portrait `68×68`), Turret/Drone, Rương `6` Rarity (`26×24`), Trụ `9` biome (`32×48`), Totem `9` hệ (`22×30`), Portal 2.5D (`36×28`), Mỏ `3` pha tái sinh, Bia ký `8`, Bệ thử thách `4`, Đài Class, Notice Board. |

### 2.2. Gallery kiểm kê trực quan Baseline G0 (`4× NEAREST`)

#### A. 4 Class Nhân Vật, Paper-Doll 5 Ô, Legacy Dead Code & NPC / Summons PA1
![G0 Baseline — Heroes, Paper-Doll & PA1 NPCs](./assets/wave1-g0-heroes-paperdoll.png)

#### B. 23 Loài Quái / Boss (`370` frames) & Cụm Công Trình Tương Tác PA1
![G0 Baseline — 23 Enemies, Bosses & PA1 Interactables](./assets/wave1-g0-enemies-bosses.png)

#### C. Phân Tầng Icon (`48×48` / `24×24` / `16×16`), VFX Strips, Kiểm Toán Font & Telemetry Hiệu Năng
![G0 Baseline — Item Tiers, PixelFX VFX, Font Audit & Perf](./assets/wave1-g0-items-vfx-hud.png)

### 2.3. Dung lượng Bundle Production & Benchmark Headless Node (`480×270`)

- **Kiểm tra nền (`feat/g0-asset-inventory @ f4935af`):** `typecheck` PASS, `npm test` `37/37` PASS, `vite build` PASS (**`66` files**: `2,413,267 B` / `2.41 MB` raw · `972,959 B` / `973.0 kB` gzip), `build:server` `260.0 kB`, `check-secrets` PASS (`413` files).
  - Các chunk chính (raw / gzip): `game-vfx` (`368,986 B` / `142,421 B`), `vendor` (`317,454 B` / `83,510 B`), `game-data` (`297,564 B` / `76,741 B`), `index` (`234,664 B` / `69,234 B`), `game-graphics` (`193,030 B` / `55,147 B`), `index.css` (`79,515 B` / `17,554 B`).
- **Benchmark CPU (`PixTelOpenWorldGame.step + _render` trên Node `480×270`):**
  - **Boot & Pre-bake:** `804.94 ms`, cấp phát **`926` offscreen canvas** (`17.94 MB`).

| Kịch bản đo (`300` frames) | Mean (`1×` Node) | P95 / Max Spike | `drawImage` / `fillRect` / `lighter` / `save` | Ngoại suy `4× CPU` | Ngoại suy `6× CPU` (Mobile yếu) | Đánh giá Baseline |
|---|---:|---|---|---:|---:|---|
| **1. Origin Town Tĩnh** | `0.475 ms` | `0.90 ms` / `4.18 ms` | `1,017.5` / `1,330.4` / `15.1` / `72.9` | `1.90 ms` (`526.6 FPS`) | `2.85 ms` (**`351.1 FPS`**) | **Đạt** |
| **2. Ash Meadow Giao Tranh** | `0.948 ms` | `1.90 ms` / **`57.17 ms`** | `888.1` / `1,095.4` / `23.1` / `73.8` | `3.79 ms` (`263.6 FPS`) | `5.69 ms` (`175.7 FPS`) | **Đạt Mean, giật spike `57 ms`** (`+156` canvas lazy-bake) |
| **3. Stress `20+` Quái + VFX** | **`7.706 ms`** | **`29.51 ms` / `67.87 ms`** | `1,250.5` / **`2,733.0`** / **`73.0`** / **`216.1`** | `30.82 ms` (**`32.4 FPS`**) | **`46.24 ms` (`21.6 FPS`)** | **FAIL 30/60 FPS** — nút cổ chai cần giải quyết ở G2/G8/G9 |

---

## 3. Phát Hiện Trọng Yếu Về Font Tiếng Việt (`SIL OFL 1.1`) & Bản Quyền Tham Khảo

1. **Lỗi khuyết glyph tiếng Việt trong `@fontsource-variable/pixelify-sans@^5.3.0`:**
   - Kiểm tra trực tiếp các file `.woff2` bằng `fontTools` xác nhận `Pixelify Sans` bản gốc chỉ có `latin`, `latin-ext`, `cyrillic` — **thiếu hoàn toàn subset `vietnamese` (`U+1E00–U+1EFF`)**, khuyết **`92 / 134`** ký tự tiếng Việt có dấu (`ư/Ư`, `ơ/Ơ`, `ễ, ặ, ữ, ợ, ẫ, ệ, ả..ỵ`). Trình duyệt bị ép fallback sang `system-ui, sans-serif`, tạo hiện tượng **chữ pixel xen chữ nét trơn ngay trong cùng một từ** (ví dụ `"Màu: 6%"`, `"Trưởng Làng Elian"`, `"BẢN ĐỒ"`).
2. **Lỗi mất dấu trên Canvas (`src/vfx/pixelfx/core/font.js`):**
   - `font.js` chỉ có ASCII `A–Z, 0–9` (`0` glyph tiếng Việt), khiến chữ `"GỤC"` trên đầu đồng đội gục bị rỗng chữ `'Ụ'` thành **`"G C"`**, và chưa vẽ được `"SỐC NHIỆT!"`, `"KHÚC XẠ CẦU VỒNG!"` trực tiếp bằng `rasterText`.
3. **Bộ đôi Font Tiếng Việt chuẩn SIL OFL 1.1 được phê duyệt cho Phase G3 (đóng gói 100% offline PWA, `0` CDN):**
   - **Font Pixel Display (`--font-pixel`):** **`VT323`** (`@fontsource/vt323`, đủ `vietnamese` native) hoặc **`Tiny5`** (self-host bản upstream mới nhất `Gissio/font_Tiny5`) kết hợp `"PixTel Digits"` + **Offscreen Glyph Cache tiếng Việt** cho canvas `480×270`. *(Cấm dùng bản gốc `Press Start 2P`, `Silkscreen`, `Jersey 10/15/20/25`, `Micro 5`, `DotGothic16`, hoặc `Pixelify Sans` chưa vá).*
   - **Font Sans Thân Văn Bản (`--font-ui`):** **`Be Vietnam Pro`** (`@fontsource/be-vietnam-pro`) + tùy chọn trợ năng **`Lexend`** (`@fontsource/lexend`), cỡ tối thiểu `11.5–12 px` cho nhãn và `13–15 px` (`line-height: 1.45`) cho hội thoại/mô tả/chat, kèm biến **`--ui-font-scale`** (`1.0 / 1.12 / 1.25`).
   - **Tương phản WCAG AA (`>= 4.5:1`):** Kiểm toán 3 nền tối `#151424 / #1d1c30 / #0b0a14` đạt `4.54:1 – 17.56:1`; riêng màu phân cách `#6d78a0` (`4.19:1`) được yêu cầu nâng lên `>= #7e8ab8` ở G3.
4. **Nguồn học phong cách hợp lệ (`CC0 1.0`) & Loại trừ nhầm lẫn:**
   - Đã xác minh **11** gói **CC0 1.0 Universal** (`Kenney` ×5, `0x72`, `Pixel-Boy`, `greatdocbrown`, `Shade` ×2, `Jetrel`) làm tài liệu tham khảo tỷ lệ/ánh sáng (mọi sprite PixTel tự dựng 100% bằng code MIT), đồng thời cảnh báo loại trừ `Buch`, `LPC`, `Kyrise`, `o_lobster` khỏi codebase MIT.

---

## 4. So Sánh Chi Tiết 3 Phương Án (`PA-A` / `PA-B` / `PA-C`)

| Tiêu chí đối chiếu | **PA-A: Chroma Sculpted 16-Bit+** | **PA-B: Hyper-Neon Prism Arcade** | **PA-C: Mythic Dark-Fantasy Relic** |
|---|---|---|---|
| **Cảm hứng & Triết lý** | *Sea of Stars × Eastward* — ấm áp, có chiều sâu JRPG 2.5D | *Hyper Light Drifter × Soul Knight* — sắc độ neon arcade gắt nét | *MU Online × Classic 16-Bit JRPG* — sử thi cổ điện, kim khí & hào quang |
| **Ánh sáng, Dither & Viền** | Ramp dịch pha ấm-lạnh 5 nấc (`245° ↔ 54°`), `rimLight` trên-trái + `selout` mềm, `Bayer 4×4` mảnh trên nền đá/cỏ | `0%` dither, nền `#0b0d1a` cực tối, viền neon `1 px` `#38f8ff / #ff38a8 / #ffe84d`, afterimage cyan khi lướt | Nền đá đen obsidian, độ bóng kim khí gắt (`specular`), viền mực `#100c18` đậm nét, ma pháp trận xoay ngược |
| **Khung UI & Độ đọc Mobile** | Khung gỗ–đồng vát cạnh ấm áp; **9.0 / 10** độ đọc lâu dài không chói | Khung tối giản dark-crystal viền neon; **9.5 / 10** tách đạn & Telegraph tức thì | Khung obsidian chạm vàng + cầu HP/MP MU; **7.5 / 10** (dễ tối vùng ngoài trời nếu không cân chỉnh) |
| **Tương thích `5 PR PA1`** | **100% Liền mạch** (`gfx/01–05` đã theo PA1) | **~70%** (cần hạ sáng nền vật thể tĩnh & tăng biên neon) | **~65%** (cần trầm hóa gỗ/lá Town & Meadow) |
| **Chi phí CPU / Bundle** | Nhẹ nhất (`+8–15 KB` gz), ít phụ thuộc `lighter` | Trung bình (`+12–20 KB` gz), dùng nhiều `lighter` & afterimage | Trung bình–Cao (`+15–22 KB` gz), nhiều hạt aura/kim loại |
| **Định hướng dùng ở G2→G9** | **Xương sống chính** (Thế giới, Thị trấn, 4 Class, NPC, UI) | **Mượn chọn lọc** cho `ruins`, đòn `[Q]`, `afterimage`, và Telegraph 4 Tier | **Mượn chọn lọc** cho cường hóa `+5..+10`, hào quang Set, cột sáng Loot & Boss |

---

### Phương Án A (`PA-A`) — Chroma Sculpted 16-Bit+ *(Đề xuất làm Xương Sống Chính)*

- **Đặc điểm nổi bật trên Mockup:** Nền `Restored` giàu sức sống chuyển mượt sang vùng `Bleached` bằng Bayer `4×4` tiết chế, Trụ Sắc Màu đá rêu, vệt chém 2 lớp dịu mắt, vòng Telegraph cổ ngữ dưới chân `PHÁN QUÂN HƯ VÔ`, rương Sử Thi/Huyền Thoại gỗ–vàng và khung hội thoại Eastward/Sea of Stars đủ dấu `Ư Ơ Ễ Ặ Ữ Ợ`.

#### Mockup tĩnh (`1920×1080` · `4× NEAREST`)
![PA-A Chroma Sculpted 16-Bit+ Static Mockup](./assets/wave1-pa-a-mockup.png)

#### Demo chuyển động (`960×540` · `2× NEAREST` · 8 frames)
![PA-A Chroma Sculpted 16-Bit+ Animated Demo](./assets/wave1-pa-a-demo.gif)

---

### Phương Án B (`PA-B`) — Hyper-Neon Prism Arcade *(Đề xuất mượn VFX, Ruins & Telegraph)*

- **Đặc điểm nổi bật trên Mockup:** `0%` dither nền `#0b0d1a`, nhân vật có `2` afterimage cyan khi lướt, vệt smear trắng-neon sắc cạnh, Boss `PHÁN QUÂN HƯ VÔ` phát Telegraph nón + tia laser viền kép hồng-đỏ rõ tức thì trên màn hình nhỏ Mobile, cột sáng loot mảnh sắc nét và HUD dark-crystal gọn nhẹ tối đa vùng quan sát.

#### Mockup tĩnh (`1920×1080` · `4× NEAREST`)
![PA-B Hyper-Neon Prism Arcade Static Mockup](./assets/wave1-pa-b-mockup.png)

#### Demo chuyển động (`960×540` · `2× NEAREST` · 8 frames)
![PA-B Hyper-Neon Prism Arcade Animated Demo](./assets/wave1-pa-b-demo.gif)

---

### Phương Án C (`PA-C`) — Mythic Dark-Fantasy Relic *(Đề xuất mượn Hào Quang `+5..+10`, Set & Boss)*

- **Đặc điểm nổi bật trên Mockup:** Hero đại giáp hoàng kim bậc `+13` kèm vòng ấn Set xoay dưới chân, đòn chém thánh quang vàng-tím, Boss đứng trên Vòng Ma Pháp Trận nhiều lớp ký tự xoay ngược chiều, Rương Huyền Thoại vương miện vàng phát cột sáng loot dâng vòng + mưa sao kiểu MU Online, cùng HUD obsidian chạm vàng & cầu HP/MP cổ điển.

#### Mockup tĩnh (`1920×1080` · `4× NEAREST`)
![PA-C Mythic Dark-Fantasy Relic Static Mockup](./assets/wave1-pa-c-mockup.png)

#### Demo chuyển động (`960×540` · `2× NEAREST` · 8 frames)
![PA-C Mythic Dark-Fantasy Relic Animated Demo](./assets/wave1-pa-c-demo.gif)
