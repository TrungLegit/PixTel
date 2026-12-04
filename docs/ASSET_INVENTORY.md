# PIXTEL — Kiểm Kê Toàn Diện Asset, Cơ Chế Render & Performance Baseline (Phase G0)

> **Nhánh kiểm kê:** `feat/g0-asset-inventory` (base commit `f4935af` trên `gfx/05-mines-env`)  
> **Phạm vi:** 100% mã nguồn đồ họa, dữ liệu thực thể, UI/Font, VFX/chiến đấu, tileset/bản đồ, hitbox/bất biến kỹ thuật, kích thước bundle và benchmark CPU headless Node (`480×270`).  
> **Hình ảnh tổng quan G0 (4× nearest-neighbor):**
> - [g0-heroes-paperdoll-sheet.png](media/g0-baseline/g0-heroes-paperdoll-sheet.png)
> - [g0-enemies-bosses-sheet.png](media/g0-baseline/g0-enemies-bosses-sheet.png)
> - [g0-items-vfx-hud-overview.png](media/g0-baseline/g0-items-vfx-hud-overview.png)

---

## 0. Bối Cảnh Hiện Trạng Repo: PA1 Đã Nâng Cấp vs Phần Gốc/Legacy

Trước Phase G0, `HEAD` hiện tại (`f4935af` — `fix(graphics): sync 2.5D ground portal pads and refresh live world captures`) đã tích hợp **5 PR thuộc đợt PA1** (`gfx/01-npcs` → `gfx/05-mines-env`) trên nền `origin/main` (`af10020`). Kiểm tra trực tiếp `git -C D:/gitlab/PixTel diff -- src/graphics/portalModels.ts` cho kết quả **rỗng** (bản tinh chỉnh pad portal 2.5D trên mặt đất đã được gộp sạch vào commit `f4935af`).

| Nhóm đối tượng | Trạng thái tại `f4935af` | Ghi chú hiện trạng |
|---|---|---|
| **NPC Thị trấn & Summons** (`Elian`, `Kael`, `Mira`, `Turret`, `Drone`) | **PA1 (Đã nâng cấp PR1)** | `npcModels.ts` (`40×40` / `58×58`, portrait `68×68`, 4f idle, quay hướng người chơi `64 px`) |
| **Rương, Stash, Gacha Altar** | **PA1 (Đã nâng cấp PR2)** | `chestModels.ts` (6 rarity, opening `0.28s`, Stash `30×30`, Gacha Altar `38×42`) |
| **Trụ Sắc Màu & Arena Totems** | **PA1 (Đã nâng cấp PR3)** | `pillarModels.ts` (9 biome theme `32×48`, 9 element totem `22×30`) |
| **Portal Dịch Chuyển** | **PA1 (PR4 + fix `f4935af`)** | `portalModels.ts` (pad mặt đất 2.5D `36×28`, plaque vẽ sau nhân vật) |
| **Mỏ, Bia Ký, Bệ Thử Thách, Đài Class, Notice Board, Tượng** | **PA1 (Đã nâng cấp PR5)** | `envInteractableModels.ts`, `worldSprites.ts` (4 loại mỏ + 3 pha hồi sinh) |
| **Nhân vật người chơi (4 Class)** | **Nền `pixelfx` Rig (Thiếu trạng thái)** | Có 5 tư thế cơ bản & 31 `HeroAttackKind`; thiếu Hurt/Stagger, Downed/Dead rig, Revive, Sit/Rest, Sprint riêng |
| **19 Vật phẩm thiếu `spriteKey` & `codixel-paperdoll.png`** | **Legacy / Dư thừa** | 19 item rơi về `ICON_MATRICES` `16×16` (so với `24×24` & `48×48`); `codixel-paperdoll.png` (77 frame) là dead code |
| **Font tiếng Việt & `pixelfx/core/font.js`** | **Khuyết nghiêm trọng (Pre-G)** | `Pixelify Sans` thiếu **92 / 134** ký tự tiếng Việt có dấu (`ư, ơ, ả..ỷ, ạ..ỵ, ễ, ặ...`); `font.js` chỉ có ASCII |
| **VFX Quality Tiers, Chuyển cảnh, Hazards, Thời tiết thế giới** | **Legacy / Thiếu tối ưu** | Chưa có quality tier / `prefers-reduced-motion`; Stress `20+` quái tụt `21.6 FPS` (CPU 6×); hazards vẽ `fillRect` thô; chưa có hạt thời tiết theo biome trên map sống |

---

## (a) Nhân Vật Người Chơi (4 Class & Paper-Doll)

### 1. Bốn Class Khả Dụng (`src/data/classes.ts`)
> **Lưu ý tên Class:** Tài liệu giao việc gọi class thứ 4 là "Void Ranger", trong mã nguồn thực tế (`src/data/classes.ts`) class thứ 4 là **`pixel_tinker` (`PIXEL TINKER` — Kỹ Sư Mạch Sáng)** dùng Súng Hạt.

| `id` (`ClassId`) | Tên hiển thị | Vũ khí chính | Ultimate `[Q]` | HP / ATK / SPD |
|---|---|---|---|---|
| `prism_knight` | `PRISM KNIGHT` (Vệ Binh Lăng Kính) | Kiếm & Khiên | Bão Kiếm Ánh Sáng (`stormTime`) | `115` / `11` / `92` |
| `chroma_mage` | `CHROMA MAGE` (Pháp Sư Sắc Độ) | Trượng Phép | Mưa Thiên Thạch Thất Sắc | `90` / `12` / `96` |
| `bit_rogue` | `BIT ROGUE` (Sát Thủ Điểm Ảnh) | Song Đao | Phân Thân Ảo Ảnh (`cloneTime`) | `88` / `10` / `112` |
| `pixel_tinker` | `PIXEL TINKER` (Kỹ Sư Mạch Sáng) | Súng Hạt | Drone Sắc Độ Quá Tải (`droneTime`) | `98` / `10` / `98` |

### 2. Kiến Trúc Render & Kích Thước (`src/graphics/paperDoll.ts`, `src/graphics/pixelfxHeroModels.ts`)
- **Luồng render thực tế:** `src/game.ts` gọi `drawPaperDollHero` (`src/graphics/paperDoll.ts`), hàm này ủy quyền cho `drawPixelfxHero` (`src/graphics/pixelfxHeroModels.ts`) sử dụng `pixelfx/core/rig.js`.
- **Tỷ lệ rig & kích thước frame bake:**
  - Trên bản đồ `480×270` (`scale = 1`): `rigScale = 0.62`, `drawScale = 1`, frame bake kích thước **`72 × 56 px`**, tâm chân anchor **`(36, 46)`** (vùng pixel thực tế nhân vật chiếm `[24..51, 22..48]`).
  - Trên UI Preview (`InventoryModalUI`, `drawEquippedHeroPreview` trong `src/graphics/itemIcons.ts`): `rigScale = 0.78`, `drawScale = 2` (trong canvas `120×128`), hoặc `scale >= 2` dùng `rigScale = 0.68`, `drawScale = 2`.
  - Ở `rigScale >= 0.9`, frame bake dùng **`92 × 76 px`**, anchor **`(46, 64)`**.
- **Bộ đệm & chi phí offscreen:** `FRAME_CACHE` giới hạn **`MAX_CACHE_SIZE = 600`**. Mỗi key hợp nhất từ `buildLoadoutKey` (`helmet`, `armor`, `boots`, `weapon`) cấp phát **4 canvas** (`colorCanvas`, `lightCanvas`, `whiteCanvas`, `bleachedCanvas`).
- **Hệ thống Paper-Doll 5 ô (`EQUIP_SLOTS`):** `helmet`, `armor`, `weapon`, `boots` được dựng trực tiếp vào skeletal rig theo tier/màu item; ô **`accessory`** **không nằm trong `buildLoadoutKey`** mà được vẽ chồng ở runtime bằng ma trận `7 × 7` (`ACCESSORY_PIXELS`: orb / grimoire / disc) cạnh hông nhân vật.
- **Hiệu ứng kèm thân hero:** `pixtel/set-aura` (`back` & `front` khi đủ bộ), `1` dư ảnh dash (single ghost trail), hạt tia dưới `boots` khi chạy, thanh khiên `aegis/buff` dưới chân, và `whiteCanvas` khi `hitFlash > 0`.

### 3. Kiểm Kê Trạng Thái Hoạt Ảnh & Tài Sản Legacy
- **Đã có:** `idle`, `run` (chu kỳ `walkTime`), `attack` (**31 tư thế `HeroAttackKind`** + hiệu ứng `storm`), `charge` (giữ tụ lực + vòng sáng), `dash` (`0.14–0.20s` kèm 1 bóng mờ), 4 hướng (`down`, `up`, `left`, `right`).
- **Còn thiếu / Chưa có pose riêng:**
  - **Chạy nhanh (`sprint`):** Dùng lại anim `run`, chỉ tăng tốc độ phát `walkTime` (`11` vs `7.5`).
  - **Nhận đòn (`hurt` / `stagger`):** Không có frame co giật/lùi, chỉ chớp trắng `hitFlash` (`0.22s` ở player).
  - **Gục / Chết (`downed` / `dead`):** Không có rig nằm/ngã; chỉ hiển thị chữ raster `"GỤC"` trên đầu (mà `"Ụ"` còn bị mất dấu thành `"G C"`).
  - **Hồi sinh (`revive`) & Ngồi nghỉ (`sit`/`rest`):** Chưa có animation hoặc frame riêng.
- **Tài sản Legacy / Dead Code đi kèm:**
  - `src/graphics/heroSprites.ts` (`24×24`, `buildDynamicHeroFrames`): chỉ được gọi gián tiếp qua `sprites.getHeroDynamic()` (`src/graphics/pixelSprites.ts:616`), **không còn dùng trong gameplay chính**.
  - `src/graphics/pixelSprites.ts` (`HERO_DEFS` `16×16`): ma trận legacy 16×16.
  - `src/assets/codixel-paperdoll.png` (`240 × 192 px`, `4,139 B`, `77` frame `24×24` + bản bleached trong `src/graphics/codixelAtlas.ts`): `drawCodixelOverlay` là **dead code chưa từng được gọi**.

---

## (b) NPC & Summons (`src/graphics/npcModels.ts`)

Tất cả NPC Thị Trấn và Summon của `Pixel Tinker` **đã nâng cấp hoàn chỉnh lên chuẩn PA1 (PR1)**:

| Đối tượng | Nguồn & Trạng thái | Kích thước bake / Anchor | Chi tiết render & Hành vi |
|---|---|---|---|
| **Elder Elian** (`npc_elder`) | `npcModels.ts` (**PA1**) | `40×40` `(20, 35)` @ `rigScale 0.62`; `58×58` `(29, 50)` @ `>=0.85` | 4 frame idle @ `2.4 Hz`, 5 canvas/frame (`color/light/bleached/white/hover`), cache tối đa `96` entry |
| **Thợ Rèn Kael** (`npc_blacksmith`) | `npcModels.ts` (**PA1**) | Nt | Nt; búa rèn có light layer; tự quay mặt về người chơi khi cách `<= 64 px` hoặc đang focus `[F]` |
| **Thương Nhân Mira** (`npc_merchant`) | `npcModels.ts` (**PA1**) | Nt | Nt; tay cầm đèn lồng/lọ thuốc sáng additive `"lighter"` |
| **Portrait Hội Thoại** (`DialogueModal`) | `drawPa1NpcPortrait` (**PA1**) | Canvas UI **`68 × 68 px`** (`drawScale = 2`) | Zoom cận mặt/thân trên nền khung hội thoại |
| **Cutscene Model** (`CutsceneModal.ts`) | `drawPa1Npc` (**PA1**) | `rigScale: 0.95` (`58×58` baked) | Dùng trong các đoạn cắt cảnh (ví dụ `Elian`) |
| **Quest Badges (`!` / `?`)** | `src/game.ts` | Pixel box phía trên đầu NPC | Vàng khi có nhiệm vụ mới / trả nhiệm vụ |
| **Tháp Pháo (`Turret`)** | `drawPa1Turret` (**PA1**) | **`24 × 24 px`** (4 frame @ `6 Hz`) | 2 biến thể: thường & Overclocked (sáng tím/vàng), hỗ trợ `hitFlash` (`whiteCanvas`) & `bleached` |
| **Drone Quá Tải (`Drone`)** | `drawPa1Drone` (**PA1**) | **`20 × 16 px`** (4 frame @ `10 Hz`) | Cánh quạt + mắt scanner xanh ngọc additive glow, hỗ trợ `bleached` |

---

## (c) Quái Thường, Tinh Anh, Boss Vùng & World Boss (23 Loài trên 9 Bản Đồ)

Toàn bộ quái sử dụng atlas raster **`src/assets/codixel-enemies.png` (`994 × 946 px`, `135,404 B`, `370` frame)** cùng **`src/assets/codixel-enemies.json`** qua **`src/graphics/enemyAtlas.ts`**.
- **Số hướng & frame:** Mỗi quái đều có đủ **4 hướng (`front`, `back`, `left`, `right`)**, chu kỳ bước đi `[0, 1, 0, 2]` (`3` frame di chuyển/đứng) + **`4` frame `:atk`** (`16` frame chuẩn); riêng `null_slime` có thêm `:slam` (`17` frame) và `ash_hopper` có thêm `:roll` (`17` frame).
- **Cơ chế chiến đấu & phản hồi thị giác (`enemyAtlas.ts`, `combat.ts`, `game.ts`):**
  - **Sheet chớp trắng:** Tạo **1** `whiteCanvas` chung khi load PNG (`buildWhiteOffscreen`).
  - **Biến thể Vô sắc & Hiệu ứng:** Squash/stretch khi di chuyển/nhảy, vệt tàn ảnh khi dash, khiên lục giác/kim cương (`guardTime`), **Danger Glint** ngôi sao 4 cánh đỏ/vàng ở pha đầu telegraph (`0.02 < u < 0.28`), bong bóng cảnh báo `"!"` (`alertTimer = 0.65s`).
  - **Phản Kích v3.8 (`ENEMY_COUNTER_PROFILES` trong `src/systems/combat.ts`):** Áp dụng cho **6** loài tinh anh/boss phụ: `quartz_stalker`, `root_golem`, `quartz_knight`, `amber_warrior`, `void_gatekeeper`, `chrono_arbiter`. Khi tích đủ đòn nhẹ sẽ kích hoạt `counterWindupTime` (dấu `!` tại `topY - 19`, có thể ngắt bằng Đánh Nặng `[Giữ LMB]` -> `PARRY BREAK!` hoặc Skill `[E]` -> `SKILL BREAK!`).
  - **Thanh trạng thái trên đầu (`game.ts`):** `LV.x` rasterText (`font.js`), pip nguyên tố (`topY - 11`), sao choáng / kiếm phá giáp (`stunTime`, `vulnTime`), thanh **HP (`14×1 px`)** và thanh **Giáp Trắng `bleachShield` (`14×1 px`)** (hấp thụ `45%` sát thương HP cho tới khi bị phá giáp).
  - **Fallback legacy (`pixelSprites.ts`):** `9` ma trận quái thường + `4` procedural `32×32` `buildBossSprite` chỉ chạy trong vài ms đầu nếu `codixel-enemies.png` chưa giải mã xong.

| # | `defId` | Tên tiếng Việt | Biome | Lv | Phân loại | Kích thước (`atlasPx`) | Radius | Frames | AI / Đặc điểm v3.8 |
|---|---|---|---|---:|---|---|---|---|---|
| 1 | `null_slime` | Slime Rêu | `meadow` | 1 | Thường | `28×26` | `8` | `17` (+`slam`) | `melee` (HP 74, Shield 0) |
| 2 | `ash_hopper` | Bọ Diệp Lục | `meadow` | 3 | Thường | `32×28` | `8` | `17` (+`roll`) | `flanker` (HP 118) |
| 3 | `thorn_archer` | Xạ Thủ Gai | `meadow` | 4 | Thường | `34×30` | `8` | `16` | `ranged` (HP 128) |
| 4 | `zephyr_moth` | Bướm Gió Bào Tử | `meadow` | 4 | Thường (Bay) | `34×32` | `9` | `16` | `flanker`, `float=true` (HP 136) |
| 5 | `root_golem` | Golem Rễ Cây | `meadow` | 5 | **Boss Phụ** | `46×44` | `13` | `16` | `mini_root_golem`, Shield 160, **Counter** |
| 6 | `boss_xing_warden` | HỘ VỆ CỔ THỤ — XING WARDEN | `meadow` | 6 | **Boss Vùng** | `54×52` | `16` | `16` | `boss_warden`, HP 2350, Shield 340 |
| 7 | `static_imp` | Lăng Kính Trôi | `quartz` | 6 | Thường (Bay) | `30×30` | `8` | `16` | `ranged`, `float=true` (HP 185) |
| 8 | `bleach_hound` | Dơi Pha Lê | `quartz` | 8 | Thường (Bay) | `34×30` | `8` | `16` | `flanker`, `float=true` (HP 255) |
| 9 | `prism_arachnid` | Nhện Tinh Thể Tụ Điện | `quartz` | 8 | Thường | `36×32` | `10` | `16` | `ranged`, Shield 90 (HP 310) |
| 10 | `quartz_stalker` | Cua Thạch Anh | `quartz` | 9 | Tinh anh | `34×30` | `10` | `16` | `bruiser`, Shield 95, **Counter** |
| 11 | `quartz_knight` | Kỵ Sĩ Thạch Anh | `quartz` | 9 | **Boss Phụ** | `48×46` | `13` | `16` | `mini_quartz_knight`, Shield 240, **Counter** |
| 12 | `boss_blight_root` | RỒNG LĂNG KÍNH — BLIGHT PRISM | `quartz` | 10 | **Boss Vùng** | `56×54` | `17` | `16` | `boss_root`, `float=true`, HP 4600, Shield 540 |
| 13 | `amber_beetle` | Thằn Lằn Dung Nham | `amber` | 12 | Thường | `40×30` | `9` | `16` | `bruiser`, Shield 130 (HP 460) |
| 14 | `cinder_imp` | Hỏa Hồn Nhựa Cây | `amber` | 13 | Thường (Bay) | `32×32` | `8` | `16` | `ranged`, `float=true` (HP 390) |
| 15 | `amber_crucible` | Lư Hỏa Hổ Phách | `amber` | 13 | Thường (Bay) | `36×38` | `10` | `16` | `bruiser`, `float=true`, Shield 140 (HP 495) |
| 16 | `amber_warrior` | Chiến Binh Hổ Phách | `amber` | 14 | **Boss Phụ** | `48×46` | `13` | `16` | `mini_amber_warrior`, Shield 360, **Counter** |
| 17 | `boss_gilded_null` | CHÚA TỂ HỔ PHÁCH — GILDED NULL | `amber` | 15 | **Boss Vùng** | `56×54` | `17` | `16` | `boss_amber`, HP 8200, Shield 760 |
| 18 | `prism_golem` | Khối Lỗi Cổ Đại | `ruins` | 16 | Thường (Bay) | `34×34` | `11` | `16` | `bruiser`, `float=true`, Shield 190 (HP 690) |
| 19 | `void_wraith` | Bóng Nhiễu | `ruins` | 17 | Thường (Bay) | `34×34` | `9` | `16` | `ranged`, `float=true` (HP 540) |
| 20 | `null_knight` | Hiệp Sĩ Vô Sắc | `ruins` | 17 | Thường | `44×44` | `10` | `16` | `flanker`, Shield 220 (HP 760) |
| 21 | `void_gatekeeper` | Kẻ Gác Cổng Hư Vô | `ruins` | 18 | **Boss Phụ** | `50×48` | `14` | `16` | `mini_void_gatekeeper`, `float=true`, Shield 460, **Counter** |
| 22 | `chrono_arbiter` | Phán Quan Thời Không | `ruins` | 18 | **Boss Phụ** | `48×46` | `14` | `16` | `mini_chrono_arbiter`, `float=true`, Shield 480, **Counter** |
| 23 | `boss_the_eraser` | THE ERASER — THỰC THỂ XÓA SẮC | `ruins` | 19 | **World Boss** | `60×58` | `18` | `16` | `boss_eraser`, `float=true`, HP 13500, Shield 1100 |

---

## (d) Rương, Trụ, Portal, Mỏ Khoáng & Vật Thể Môi Trường

Tất cả các nhóm vật thể tương tác thế giới đều đã được nâng cấp sang chuẩn **PA1 (PR2–PR5 + `f4935af`)** với 3 buffer (`colorCanvas`, `lightCanvas`, `rimCanvas`) và hỗ trợ hợp đồng 3 trạng thái:

| Nhóm | Module | Kích thước / Frame | Chi tiết & Biến thể |
|---|---|---|---|
| **Rương Đa Phẩm Chất (6 rarity)** | `src/graphics/chestModels.ts` | `26 × 24 px` | `common`, `uncommon`, `rare`, `epic`, `cursed`, `legendary`; 5 pha `locked`, `unlocked`, `opening_0`, `opening_1` (animation `0.28s`), `opened` |
| **Personal Stash** | `src/graphics/chestModels.ts` | `30 × 30 px` | `starter` (cần mở tân thủ), `normal`, `open` |
| **Gacha Altar** | `src/graphics/chestModels.ts` | `38 × 42 px` | `normal`, `open` + 4 ngôi sao sắc độ quay quanh |
| **Trụ Sắc Màu (9 Biome)** | `src/graphics/pillarModels.ts` | `32 × 48 px` | `WAYPOINT_THEMES` cho đủ `9` `MapId` (`town`, `meadow`, `quartz`, `amber`, `ruins`, `marsh`, `beach`, `ice_cave`, `volcano`); `dormant` (2f) / `activated` (4f) + vương miện điểm hồi sinh + hạt hồi máu `+` khi hover (`9` waypoint chính trong `WAYPOINTS` + các waypoint trên map mở rộng) |
| **Totem Nguyên Tố Đấu Trường** | `src/graphics/pillarModels.ts` | `22 × 30 px` | Bảng màu `9` nguyên tố (8 trụ đấu trường The Eraser + hỗ trợ `prism`); `unlit` (1f + badge `HIT!`) / `lit` (4f + `whiteCanvas` khi trúng đòn) |
| **Cổng Dịch Chuyển (Portal)** | `src/graphics/portalModels.ts` | `36 × 28 px` | Pad dịch chuyển 2.5D nằm bệt trên nền đất + 4 trụ góc thấp (`locked` 2f xiềng `X` đỏ / `open` 4f vòng xoáy + hạt bay lên); `drawPa1PortalPlaque` vẽ sau nhân vật (tọa độ sort `y+28`) bằng `PORTAL_SHORT_LABEL`; `getRenderablePortalsForWorld` gom 4 `TOWN_GATE_GATES` + portal các map |
| **Mỏ Khoáng Sản (4 loại)** | `src/graphics/envInteractableModels.ts` | `28 × 26 px` | `20` điểm chính trên overworld (`iron_vein` ×7, `quartz_cluster` ×5, `amber_crystal` ×5, `void_crystal` ×3) + mỏ map mở rộng; có khung gỗ/cúp/đèn, thanh HP khi đào và **3 pha hố tái sinh** (`regen_low <0.34`, `regen_mid <0.68`, `regen_high >=0.68`) |
| **Bia Ký (8 Bia)** | `src/graphics/envInteractableModels.ts` | `24 × 32 px` | `8` `LORE_TABLETS`; 2 trạng thái `unread` (chữ cổ vàng + dấu `!`) / `read` (xanh ngọc `#44ee88`) |
| **Bệ Thử Thách (4 Bệ)** | `src/graphics/envInteractableModels.ts` | `30 × 34 px` | `4` `TRIAL_SHRINES` (`trial_meadow`, `trial_quartz`, `trial_amber`, `trial_eraser_echo`); 3 pha `ready` / `active` / `completed` + vòng tròn co dần trong `game.ts` |
| **Đài Đổi Class** | `src/graphics/envInteractableModels.ts` | `40 × 46 px` | Đặt tại `(80, 74)` trong Origin Town; 4 viên ngọc đại diện 4 class + tinh thể lơ lửng 4 frame |
| **Bảng Thông Báo `[F]`** | `src/graphics/envInteractableModels.ts` | `30 × 30 px` | Đặt tại `(83, 79)` trong Origin Town; `unread` (lồng đèn chớp + `!`) / `read` |
| **Tượng Guardian & Cột Phế Tích** | `src/graphics/worldSprites.ts` | `22 × 36 px` | Variant 0 = Tượng Guardian cổ; Variant 1 = Cột Phế Tích nứt phủ rêu |
| **Nhà Thị trấn & Props môi trường** | `src/graphics/worldSprites.ts` | Nhà `64×58`, Cây `~36×44`, Đá `~24×22` | 3 ngôi nhà thị trấn (`elderHouse`, `forgeHouse`, `shopHouse`), 2 mẫu cây/đá biến thể theo biome |

---

## (e) Vật Phẩm, Icon, Rơi Đất & Hiệu Ứng Trang Bị

### 1. Thống Kê Kho Vật Phẩm (`src/data/items.ts`, `equipments.ts`, `hiddenItems.ts`, `gacha.ts`)
- **Tổng số item (`ITEMS`):** **`151`** (`16` consumable, `28` material, `107` equipment).
- **Phân bổ phẩm chất:** `14` `common`, `16` `uncommon`, `43` `rare`, `43` `epic`, `33` `legendary`, `2` `cursed`.
- **Phân bổ nguồn dữ liệu:** `58` `EQUIPMENT_ITEMS`, `16` `CORE_16_ITEMS`, `6` `CORE_MATERIALS`, `11` `HIDDEN_ITEMS`, `16` `EXOTIC_ITEMS`, `4` `GACHA_KEY_ITEMS`, `8` `SEASONAL_ITEMS` (kèm `4` `GACHA_BANNERS`, `29` hàng `MERCHANT_STOCK`).
- **Bộ trang bị & Chế tạo:** **`7` `ALL_SET_BONUSES`** (`3` bộ Core-3 món có `pixelfx` `set-aura` + `4` bộ biome 4 món), **`59` `FORGE_RECIPES`** + `4` `GACHA_KEY_RECIPES` + `7` `HIDDEN_CRAFT_RECIPES`.

### 2. Phân Tầng Chất Lượng Icon (`src/graphics/codixelAtlas.ts`, `src/graphics/itemIcons.ts`) — **Điểm Lệch Chuẩn Rõ Rệt**
| Nguồn Icon | Độ phân giải gốc | Số Item sử dụng | Ghi chú |
|---|---|---:|---|
| **`src/assets/core16-items.png`** | **`48 × 48 px`** (`288×192`, 22 frame) | **`22` item** | Độ chi tiết cao nhất (Core-16 & Core mats) |
| **`src/assets/codixel-icons.png`** | **`24 × 24 px`** (`192×528`, 173 frame cả skill) | **`110` item** | Chuẩn pixel RPG đồng nhất |
| **Legacy `ICON_MATRICES` fallback** | **`16 × 16 px`** (`itemIcons.ts` 18 ma trận) | **`19` item** | **Thiếu `spriteKey`**, buộc dùng ma trận 16×16 thô: `pot_coating`, `charm_undying`, 8 `mat_pigment_*` (`red, cyan, green, gold, void, chroma, wind, quake`), 4 nguyên liệu boss (`mat_warden_crest`, `mat_crystal_heart`, `mat_amber_fang`, `mat_origin_star`), và 5 phụ kiện (`acc_amulet_wind`, `acc_grimoire_arcane`, `acc_disc_spectrum`, `acc_wind_feather`, `acc_chroma_heart`) |

### 3. Vật Phẩm Rơi Đất, Rương, Lò Rèn & UI Animation
- **Rơi dưới đất (`src/game.ts`):** Hiệu ứng nảy parabolic `0.42s`, bệ sáng phẩm chất, tia sáng cột `beam-common` .. `beam-legendary`, vòng hào quang mặt đất `item-aura-rare/epic/cursed/legendary`.
- **Hiệu ứng UI (`src/vfx/uiRarityFx.ts`):** Độc lập animation loop **`~20 FPS`** (`50ms` step) vẽ hạt lấp lánh trên `<canvas data-icon-def>` cho phẩm chất `rare` / `+5`, `epic`, `cursed`, `legendary` / `+8`.
- **Lò Rèn (`ForgeModal.ts`, `src/systems/forgeSystem.ts`):** Cường hóa `+1..+10`, khảm nguyên tố từ `+5` trở lên (`InfusableElement`), tia lửa `forge-sparks`.

---

## (f) Giao Diện UI, HUD, Font Chữ & Khả Năng Tiếp Cận (Accessibility)

- **Kiến trúc UI:** `index.html`, `style.css` (`79,515 B` raw), và **17** module UI trong `src/ui/` (`ChatPanel`, `ClassSelect`, `CoopModal`, `CutsceneModal`, `DialogueModal`, `ForgeModal`, `GachaModal`, `HomeScreen`, `HUD`, `InventoryModal`, `ItemReviewTooltip`, `MobileTouchUI`, `pixelLogo`, `QuestJournalModal`, `StorageChestModal`, `TutorialModal`, `WorldMapModal`).

### 1. Khuyết Hỏng Font Tiếng Việt (**Phát hiện trọng yếu G0**)
> **Lưu ý:** Thư mục `public/fonts/` **không tồn tại** trong repo. Hệ thống font hiện đặt tại `src/assets/pixtel-digits.woff2` và gói npm `@fontsource-variable/pixelify-sans` (được import trong `src/main.ts` cùng bản giấy phép `public/licenses/Pixelify-Sans-OFL.txt`).

Kiểm tra Unicode trực tiếp từng file `.woff2` bằng Python `fontTools` cho kết quả:
1. **`@fontsource-variable/pixelify-sans`** (3 subset: `latin` `12,016 B` / 217 glyphs, `latin-ext` `8,208 B` / 158 glyphs, `cyrillic` `5,064 B` / 98 glyphs):
   - Có `đ` (`U+0111`) và `Đ` (`U+0110`) trong subset `latin-ext`.
   - **THIẾU `92 / 134` ký tự tiếng Việt có dấu** (`PIXELIFY_UNION_MISSING_VI` — thiếu hoàn toàn mọi `ơ/Ơ`, `ư/Ư`, dấu hỏi `ả ẻ ỉ ỏ ủ ỷ`, dấu nặng `ạ ẹ ị ọ ụ ỵ`, và hầu hết dấu mũ ghép `ắ ằ ẳ ẵ ặ ấ ầ ẩ ẫ ậ ế ề ể ễ ệ ố ồ ổ ỗ ộ ớ ờ ở ỡ ợ ứ ừ ử ữ ự`...).
   - **Hệ quả thực tế:** Khi trình duyệt render các chữ như `"Màu: 6%"`, `"Trưởng Làng Elian"`, `"BẢN ĐỒ (M)"`, từng ký tự thiếu rơi về `system-ui, sans-serif`, tạo hiện tượng **chữ pixel lẫn nét trơn ngay trong cùng một từ** (xác nhận trực tiếp trên ảnh live HUD trong `g0-items-vfx-hud-overview.png`). Điểm này cũng trái với ghi chú hiện tại trong `docs/CREDITS.md` dòng 28.
2. **`src/assets/pixtel-digits.woff2`** (`540 B`): Chỉ chứa đúng **10** glyph chữ số `'0'..'9'`.
3. **`src/vfx/pixelfx/core/font.js`** (`MINI` `3×5` và `BIG` `5×7` rasterText dùng trên canvas `480×270` cho số sát thương, plaque portal, `LV.x`, `"GỤC"`): **0 glyph tiếng Việt** (chỉ có ASCII `A-Z`, `0-9`, ký tự cơ bản). Khi vẽ `"GỤC! 1280"`, chữ `'Ụ'` bị bỏ trắng thành **`"G C! 1280"`**.

### 2. Độ Tương Phản (WCAG AA), Kích Thước Cảm Ứng Mobile & Reduced Motion
| Thành phần (`style.css`) | Kích thước / Màu sắc đo được | Kết quả đánh giá |
|---|---|---|
| `--text-main` (`#edf2ff`) / `--panel-bg` (`#151424`) | `16.2 : 1` | Đạt chuẩn WCAG AAA |
| `--text-dim` (`#aab4cf`) / `--panel-bg` (`#151424`) | `8.76 : 1` | Đạt chuẩn WCAG AAA |
| `--accent-gold` (`#ffe066`) / `--panel-bg` (`#151424`) | `13.92 : 1` | Đạt chuẩn WCAG AAA |
| `--accent-cyan` (`#4be8ff`) / `--panel-bg` (`#151424`) | `12.34 : 1` | Đạt chuẩn WCAG AAA |
| Dấu phân cách `#6d78a0` (`HUD.ts:375`) / `#151424` | **`4.19 : 1`** | **Dưới chuẩn WCAG AA (`4.5:1`)** cho chữ nhỏ |
| Mobile `touch-atk-btn` (`MobileTouchUI.ts`, `style.css:3256`) | **`88 × 88 px`** | Đạt (`>= 48 px`) |
| Mobile `touch-arc-btn` (`dash`, `skill`, `ult`) | **`62 × 54 px`** | Đạt (`>= 48 px`) |
| Mobile `touch-arc-btn.interact-btn` | **`54 × 48 px`** | Đạt sát ngưỡng `48 px` |
| Mobile `touch-joy-zone` / `touch-joy-base` | Vùng chạm `42vw × 58vh` (base `96×96 px`, knob `40×40 px`) | Đạt |
| Desktop `.hud-mini-btn` (`style.css:396`) | `font-size: 11px`, `padding: 3px 6px` (~`22 px` cao) | Hẹp nếu bấm bằng cảm ứng trên tablet không bật mobile mode |
| Hỗ trợ `prefers-reduced-motion` | **`0` rule trong `style.css` & `src/`** | **Chưa hỗ trợ** giảm rung màn hình / hạt nhấp nháy |

---

## (g) Hệ Thống VFX & Chiến Đấu (`src/vfx/**`, `src/systems/combat.ts`)

- **Quản lý pool & ngân sách `VfxManager` (`src/vfx/vfxManager.ts`):**
  - Hai buffer `ImageData` toàn màn hình `480×270`: `frameBack` & `frameFront` + `colorCanvas` & `lightCanvas`.
  - Giới hạn cố định: **`MAX_LIVE_FX = 26`** (có cơ chế priority-eviction — xóa hiệu ứng `priority` thấp hơn khi đầy), **`MAX_POOLED_FX = 200`**, **`MAX_TEXTS = 64`**, **`MAX_DOTS = 180`**, biên cắt **`CULL_MARGIN = 96 px`**.
  - **Không có thiết lập VFX Quality Tier** (High / Medium / Low / Off).
- **Kho hiệu ứng `pixelfx`:**
  - **`74` `PIXELFX_MODS`** đăng ký & **`74` `ATLAS_PRESETS`** (warm-up sẵn `30` preset phổ biến lúc khởi tạo trong `fxAtlas.ts`).
  - Có **`79`** file `.js` hiệu ứng (ngoài `_lib`) trên đĩa `src/vfx/pixelfx/fx/` → **5 module chưa được đăng ký dùng** trong `vfxManager.ts`.
- **Kỹ năng & Nguyên tố (`src/data/weaponSkills.ts`, `src/data/elements.ts`):**
  - **`44` `WEAPON_SKILLS` `[E]`** (`32` ánh xạ trực tiếp qua `weaponToSkillMap` + kỹ năng nhánh/exotic), **`4`** kỹ năng Ultimate `[Q]` nạp qua thanh Overdrive `0..100`.
  - **`9` nguyên tố** (`fire`, `ice`, `nature`, `volt`, `wind`, `quake`, `void`, `chroma`, `prism`) và **`29` phản ứng** (6 phản ứng gốc + 22 phản ứng mở rộng + 1 phản ứng lăng kính toàn hệ).
- **Cảm giác đánh & Hazard (`src/systems/combat.ts`, `src/game.ts`):**
  - **Hitstop:** `0.025–0.08s` (`addHitstop`, tự động **vô hiệu hóa trong Co-op** `!this.coop.isConnected`).
  - **Screen Shake:** `1.4–6.5` khi đánh trúng / nổ phản ứng, `7.0` khi hạ Boss; suy giảm tuyến tính `18 * dt`.
  - **Hit Flash:** `0.13s` trên quái/mỏ/totem (`0.25s` trên totem), **`0.22s` trên người chơi**.
  - **Vùng nguy hiểm (Hazards `game.ts:3675-3698`):** Ngoài `pixtel/boss-telegraph`, nhiều vũng lửa/độc/bẫy vẫn vẽ trực tiếp bằng `ctx.fillRect()` thô + chấm bong bóng `2×2`, chưa dùng sprite/shader đồng bộ.

---

## (h) Map Tile, Màu Sắc & Môi Trường (`src/graphics/tileRenderer.ts`, `worldMap.ts`, `colorRestoration.ts`)

- **Độ phân giải & Scale:** Canvas nội bộ **`480 × 270 px`** (`VIEW_W × VIEW_H`), `ctx.imageSmoothingEnabled = false`, CSS `aspect-ratio: 16/9`, `image-rendering: pixelated; crisp-edges`.
- **Lưới bản đồ (`WorldMap` `src/world/worldMap.ts`):** Kích thước cố định **`160 × 160` ô**, `TILE_SIZE = 16 px` → **`2,560 × 2,560 px` mỗi bản đồ**.
- **9 Bản đồ trong `MAP_CATALOG` (`src/data/maps.ts`):**
  - **5 khu vực Overworld (`MAP_REGISTRY`, dùng chung mặt phẳng `160×160`):** `town` (Min Lv0, SafeZone, 4 portal), `meadow` (Min Lv1, 6 quái/boss, 6 mỏ, 3 rương, 2 wp, 3 portal), `quartz` (Min Lv5, 6 quái/boss, 5 mỏ, 3 rương, 2 wp, 2 portal), `amber` (Min Lv10, 5 quái/boss, 5 mỏ, 3 rương, 2 wp, 2 portal), `ruins` (Min Lv15, 6 quái/boss, 4 mỏ, 3 rương, 2 wp, 1 portal).
  - **4 Bản đồ mở rộng độc lập (`EXPANSION_MAPS`):** `marsh` (Đầm Lầy Mù Sương, Lv6–9), `beach` (Bãi Biển San Hô, Lv3–6), `ice_cave` (Hang Băng Lam, Lv15–18), `volcano` (Núi Lửa Tro Đỏ, Lv12–14) — mỗi map có `2` wp, `2` mỏ, `1` rương, `1` portal về.
- **Chi phí khởi tạo Tileset (`pixelSprites.ts`):** Khi `sprites.init()` chạy, game pre-bake trước **`18` bộ `RichTileSet` hoàn chỉnh** (`(5 biome gốc + 4 map mở rộng) × 2 trạng thái Bleached/Restored`), tạo gần ~900 offscreen canvas ngay lúc boot!
- **Pipeline render (`TileRenderer`):** Cắt vùng camera 3 lượt:
  1. Lượt 1: Nền đất `16×16` (`groundVariants[4]`) + bản `overviewCanvas` `160×160` cho minimap.
  2. Lượt 2: **15-piece Dual-Grid Autotile** (dịch `-8, -8 px`) cho biên giới vùng khôi phục `Bleached ↔ Restored`, đường lát, nước 4 frame và dung nham 4 frame.
  3. Lượt 3: Cầu ngang/dọc + tường 3/4 (`wallTop`/`wallVert`/`wallFront`) kèm bóng đổ cạnh nam `4 px`.
- **Sóng Khôi Phục Sắc Màu (`ColorRestorationSystem`):** Lưới boolean `160×160`, lan sóng tròn `waves` với tốc độ mặc định **`260 px/s`**.
- **Khoảng trống môi trường:**
  - **Chuyển cảnh map (`game.ts`):** `mapLoadingTimer = 0.65s` chỉ phủ chữ nhật tối đặc + text `monospace`, chưa có hiệu ứng pixel wipe / iris.
  - **Thời tiết & Hạt môi trường sống:** Chỉ `CutsceneModal.ts` có hạt bay cắt cảnh; ngoài bản đồ thực tế **chưa có hệ thống hạt thời tiết theo từng biome** (bụi bào tử, tuyết hang băng, tro núi lửa, bọt nước).

---

## (i) Bất Biến Kỹ Thuật, Hitbox & Ranh Giới Server/Client

### 1. Ràng Buộc Tọa Độ & Va Chạm (Bắt buộc giữ nguyên qua G1→G9)
- **Tâm ô lưới:** Mọi thực thể tĩnh neo theo `(tx * 16 + 8, ty * 16 + 8)`.
- **Bán kính tương tác (`src/world/interactables.ts:32`):** **`INTERACT_RANGE = 32 px`** (ưu tiên theo `priorityBias`).
- **Hộp va chạm công trình (`WorldBuilding`, `src/world/worldMap.ts`):**
  - 3 ngôi nhà thị trấn (`elderHouse`, `forgeHouse`, `shopHouse`): `halfW = 24`, `halfH = 12`, cạnh dưới kiểm tra tới `wy + 4`.
  - `classAltar`: `halfW = 13`, `halfH = 8`.
- **Vật cản môi trường (`WorldProp`, `worldMap.ts`):** Lưu theo chunk `16×16` tile, `radius = 6 px`.
- **Thực thể chiến đấu & Đấu trường:**
  - `player.radius = 5.5 px` (`src/game.ts:367`).
  - Enemy `radius`: `8–11 px` (quái thường), `13–14 px` (boss phụ), `16–18 px` (Boss vùng & World Boss).
  - Tầm cận chiến cơ bản (`_meleeArcHit`, `src/systems/combat.ts`): `30 px` (tay không), `[40, 44, 54] px` (Prism Knight, `+6 px` nếu kích hoạt `halberd_sweep`), `36 / 44 px` (Bit Rogue), `68 px` (Đánh nặng Knight).
  - Bán kính khóa đấu trường Boss (`BOSS_ARENAS`): `144 px` (Xing Warden), `152 px` (Blight Root & Gilded Null), `184 px` (The Eraser).

### 2. Ranh Giới Server-Authoritative vs Client-Visual (`server/coopServer.ts`, `src/net/protocol.ts`, `src/game.ts`)
- **Gateway & Cloud API (`server/coopServer.ts`):** Server Node đóng vai trò thẩm quyền về xác thực tài khoản, danh sách server (`/api/servers`), lưu/tải cloud save (`/api/save` qua `sanitizeSaveData` + kiểm tra optimistic lock `expectedVersion`), giới hạn **`MAX_MAP_INSTANCE_PLAYERS = 20`** mỗi instance, rate-limit chat/presence, chặn/tắt tiếng (`mutedUntil`, `blockedUserIds`), và lọc trường `PlayerNetSnapshot` ở `gateway_presence`.
  - **Cảnh báo lệch schema (G0 phát hiện):** Danh sách `VALID_ATTACK_KINDS` tại `server/coopServer.ts:95-99` hiện mới liệt kê **19** kiểu đòn đánh, thiếu **12** kiểu mới hơn trong `31` `HeroAttackKind` của client (`cast_heavy`, `heavy_cleave`, `recoil_barrage`, `twin_fan`, v.v.) -> server Gateway tự fallback về `"punch_1"` cho người chơi khác nhìn thấy!
- **Co-op P2P / Room Relay (`<= 4` người, `MAX_COOP_PLAYERS = 4`):** Server WS chỉ làm relay chuyển tiếp `NetGamePacket` (`op: "relay"`). Trong phòng Co-op, **Host Client** giữ quyền quyết định trạng thái quái (`world_state`), HP quái, cái chết/rơi đồ (`enemy_killed`), mở rương, và mở khóa trụ (`waypoint_unlocked`). **Guest Client** xử lý hiệu ứng hình ảnh cục bộ (chớp trắng, text `"CRIT!"`/`"HIT"`, hạt VFX) và gửi ý định (`hit_enemy`, `light_totem`, `revive_request`) về Host; `hitstop` bị tắt hoàn toàn khi kết nối Co-op (`!this.coop.isConnected`).

---

## 1. Kết Quả Kiểm Tra Baseline & Dung Lượng Bundle (`dist/`)

### 1.1. 5 Lệnh Kiểm Tra Chuẩn (Thực thi trên `feat/g0-asset-inventory` @ `f4935af`)
| Lệnh kiểm tra | Kết quả | Chi tiết ghi nhận |
|---|---|---|
| `npm run typecheck` | **PASS** (`exit 0`) | `tsc --noEmit && tsc --noEmit -p tsconfig.server.json` không lỗi |
| `npm test` | **PASS** (`exit 0`) | `37 / 37` feature test suites đạt (`node_modules\.cache\featureTests.mjs 2.4mb`, `785ms`) |
| `npm run build` | **PASS** (`exit 0`) | `vite v6.4.6`, `271 modules transformed`, built in `3.98s` |
| `npm run build:server` | **PASS** (`exit 0`) | `dist-server\coopServer.mjs 260.0kb` in `29ms` |
| `node scripts/check-secrets.mjs` | **PASS** (`exit 0`) | Quét `413` tracked/non-ignored files sạch |

### 1.2. Dung Lượng Raw + Gzip Từng Chunk & Asset Trong `dist/` (`66` files)
- **Tổng `dist/`:** **`2,413,267 B` (`2,356.71 KiB` / `2.41 MB` SI) raw** | **`972,959 B` (`950.16 KiB` / `973.0 kB` SI) gzip (level 9)**

| File trong `dist/` | Raw (Bytes / KiB) | Gzip (Bytes / KiB) | Phân loại |
|---|---:|---:|---|
| `dist/assets/game-vfx-*.js` | `368,986 B` (`360.34 KiB`) | `142,421 B` (`139.08 KiB`) | JS VFX + `pixelfx` *(vượt xa ngưỡng 25 KB gợi ý)* |
| `dist/assets/vendor-*.js` | `317,454 B` (`310.01 KiB`) | `83,510 B` (`81.55 KiB`) | Supabase / PeerJS / vendor |
| `dist/assets/game-data-*.js` | `297,564 B` (`290.59 KiB`) | `76,741 B` (`74.94 KiB`) | Items, Enemies, WorldConfig, Quests, Skills |
| `dist/assets/index-*.js` | `234,664 B` (`229.16 KiB`) | `69,234 B` (`67.61 KiB`) | Core `game.ts`, UI core, net |
| `dist/assets/game-graphics-*.js` | `193,030 B` (`188.51 KiB`) | `55,147 B` (`53.85 KiB`) | Procedural models + PixelCraft + Atlases |
| `dist/assets/game-systems-*.js` | `169,548 B` (`165.57 KiB`) | `46,994 B` (`45.89 KiB`) | Combat, Forge, Inventory, Quest, Save |
| `dist/assets/game-audio-*.js` | `28,790 B` (`28.12 KiB`) | `9,109 B` (`8.90 KiB`) | Chiptune synth & SFX manager |
| `dist/assets/game-world-*.js` | `20,222 B` (`19.75 KiB`) | `7,624 B` (`7.45 KiB`) | `WorldMap`, `Spawner`, `Interactables` |
| **10 Lazy UI Modals** (`InventoryModal` `29,711 B` .. `StorageChestModal` `6,746 B`) | `6,746–29,711 B` | `2,359–9,349 B` | Tách chunk theo nhu cầu |
| `dist/assets/index-*.css` (+ `vendor.css`) | `79,515 B` + `993 B` | `17,554 B` + `397 B` | Stylesheet giao diện |
| `dist/index.html` (+ `sw.js`, `manifest`, `icon.svg`) | `39,244 B` + `3,919 B` | `9,702 B` + `1,700 B` | Shell PWA |
| `dist/assets/codixel-enemies-*.png` | `135,404 B` (`132.23 KiB`) | `130,681 B` | 23 enemies sprite atlas (`994×946`) |
| `dist/assets/core16-items-*.png` | `54,343 B` (`53.07 KiB`) | `54,313 B` | 22 icons `48×48` |
| `dist/assets/codixel-icons-*.png` | `24,124 B` (`23.56 KiB`) | `23,669 B` | 173 icons `24×24` |
| `dist/assets/codixel-paperdoll-*.png` *(unused)* | `4,139 B` (`4.04 KiB`) | `4,077 B` | Dead atlas `240×192` |
| `dist/data/map-drops.json` | `66,868 B` (`65.30 KiB`) | `6,377 B` | Metadata drop bản đồ |
| **3× `pixelify-sans-*.woff2`** (`latin`, `latin-ext`, `cyrillic`) | `25,288 B` tổng | `25,357 B` | `12,016 + 8,208 + 5,064 B` (+ `OFL.txt` `4,498 B`) |
| **`dist/sfx/`** (`16 .ogg` + `16 .mp3` + `manifest.json`) | `171,289 B` tổng | `151,126 B` | `108,289 B` `.ogg` + `58,999 B` `.mp3` + `4,001 B` manifest |

---

## 2. Kết Quả Benchmark Headless Node (`480×270`, `PixTelOpenWorldGame`)

Thực hiện bằng harness Node tạm (`node_modules/.cache/bench_g0_baseline.ts`) đo trực tiếp `PixTelOpenWorldGame.step(1/60) + _render()` trên mock Canvas 2D đếm chính xác số offscreen canvas, bộ nhớ pixel giả định (`w * h * 4 B`), số lời gọi vẽ mỗi frame và ngoại suy máy yếu CPU chậm **4×** và **6×** (so với ngân sách **`16.67 ms` / 60 FPS** và **`33.33 ms` / 30 FPS**).

- **Khởi tạo & Pre-Bake lúc Boot:** **`804.94 ms`** | Tạo **`926` offscreen canvas** | Bộ nhớ ảnh offscreen ban đầu: **`17.94 MB`** (bake layout 1 map mở rộng `marsh` `160×160`: `5.55 ms`).

| Kịch bản đo (300 frames sau warmup) | CPU Mean (step + render) | CPU P95 | Max Spike | New Canvases / Tổng Mem | `drawImage` / frame | `fillRect` / frame | `lighter` / frame | `save/restore` / frame | Giả lập 4× CPU (Mean / FPS) | Giả lập 6× CPU (Mean / FPS) | Đạt 60 / 30 FPS (6× CPU)? |
|---|---:|---:|---:|---|---:|---:|---:|---:|---|---|---|
| **1. Origin Town Tĩnh** | `0.4747 ms` (`0.0695 + 0.4052`) | `0.8965 ms` | `4.18 ms` | `+15` / `1,058` (`25.17 MB`) | `1,017.5` | `1,330.4` | `15.1` | `72.9` | `1.90 ms` (**526.6 FPS**) | `2.85 ms` (**351.1 FPS**) | **Đạt / Đạt** |
| **2. Ash Meadow Giao Tranh** | `0.9483 ms` (`0.3855 + 0.5628`) | `1.9037 ms` | **`57.17 ms`** | **`+156`** / `1,232` (`28.72 MB`) | `888.1` | `1,095.4` | `23.1` | `73.8` | `3.79 ms` (**263.6 FPS**) | `5.69 ms` (**175.7 FPS**) | **Đạt mean** *(nhưng spike 57 ms = giật khung!)* |
| **3. Stress Test (20+ Quái + Đa Nguyên Tố VFX)** | **`7.7061 ms`** (`0.0752 + 7.6309`) | **`29.5052 ms`** | **`67.87 ms`** | `+20` / `1,270` (`33.25 MB`) | `1,250.5` | **`2,733.0`** | **`73.0`** | **`216.1`** | **`30.82 ms` (`32.4 FPS` / P95 `118 ms`)** | **`46.24 ms` (`21.6 FPS` / P95 `177 ms`)** | **FAIL 60 FPS & FAIL 30 FPS** |

### Chẩn Đoán Nút Cổ Chai Chính Từ Dữ Liệu G0:
1. **Giao tranh hỗn loạn (`Stress Test`) ngốn CPU phần lớn tại `_render()` (`7.63 ms` trên Node -> `46.24 ms` trên mobile 6×):**
   - Số lệnh **`fillRect` tăng vọt lên `2,733` lần/frame** (do thanh máu, chấm hạt `dotPool`, chữ `rasterText`, hazard `fillRect`, và overlay trên `480×270`), kết hợp **`73` lần bật chế độ cộng sáng `globalCompositeOperation = "lighter"`** và **`216.1` cặp `save/restore`** + lặp pixel trực tiếp trên `frameBack`/`frameFront` của `VfxManager`.
2. **Hiccup giật frame ở giao tranh vừa (`Ash Meadow max 57.17 ms`, `+156` canvas mới):**
   - Cơ chế lazy-bake của `pixelfxHeroModels.ts` tạo `4` canvas cho mỗi `(loadout + attackKind + frame)` chỉ khi lần đầu tung chiêu/đổi hướng, gây spike `57 ms` ngay trên Node (`>220 ms` trên mobile yếu).

---

## 3. Khuyến Nghị Ưu Tiên Cho Chiến Dịch G1 → G9

1. **Khẩn cấp Font Tiếng Việt & RasterText (`G1/UI`):** Thay hoặc bổ sung subset tiếng Việt hoàn chỉnh vào Pixelify Sans (hoặc ghép Pixel Font tiếng Việt thực thụ hỗ trợ đủ 134 ký tự `ư, ơ, ả..ỷ, ạ..ỵ, ễ, ặ`) + mở rộng `pixelfx/core/font.js` tối thiểu bảng ký tự cho `"GỤC"`, tên boss/biome, giảm tỉ lệ fallback sang font trơn hệ thống. Sửa màu `#6d78a0` tăng tương phản `>= 4.5:1` và bổ sung `@media (prefers-reduced-motion: reduce)`.
2. **Hoàn thiện State Nhân Vật & Đồng Bộ Schema (`G2`):** Bổ sung pose `hurt/stagger`, `downed/dead`, `revive`, `sit`, và dáng chạy nhanh `sprint` cho `pixelfxHeroModels.ts`; đồng bộ `VALID_ATTACK_KINDS` bên `server/coopServer.ts` (đang thiếu `12/31` đòn) và dọn dead code `codixel-paperdoll.png` (`drawCodixelOverlay`) để tiết kiệm bundle.
3. **Đồng Nhất Item Icons (`G3`):** Nâng cấp **19 item fallback `16×16`** (`8` pigment, `4` boss mat, `5` phụ kiện, `pot_coating`, `charm_undying`) vào `codixel-icons.png` (`24×24`) hoặc `core16` để xóa bỏ hoàn toàn khập khiễng độ phân giải.
4. **Hiệu Năng Render & VFX Quality Tiers (`G4/G5`):** Thêm `VFX Quality (High / Med / Low / Off)` giảm tần suất `frameBack/frameFront`, gộp/batch các lệnh `fillRect` (giảm `2,733` -> `<500`/frame), pre-warm các tư thế attack chính hoặc giảm từ `4` xuống `2` canvas bake mỗi frame hero khi không cần `bleached` trong vùng sáng, nâng cấp hazard `fillRect` sang sprite/shader thống nhất, thêm hạt thời tiết nhẹ theo 9 biome và chuyển cảnh map.
