# PIXTEL — Quy Chuẩn Mỹ Thuật, Typography & Pipeline Đồ Họa Toàn Diện v2 (`docs/ART_STYLE.md`)

> **Phạm vi áp dụng:** Toàn bộ chiến dịch nâng cấp đồ họa **Phase G0 → G9** của **PixTel** (`480 × 270`, `TILE_SIZE = 16 px`, góc nhìn top-down 3/4, `imageSmoothingEnabled = false`).  
> **Kế thừa nền tảng:** Xây dựng liên tục trên **5 PR PA1** đã hoàn thành (`gfx/01-npcs` → `gfx/05-mines-env` tại commit `f4935af`), đối chiếu trực tiếp kết quả kiểm kê hiện trạng G0 (`feat/g0-asset-inventory`), nguyên lý thiết kế 7 tựa game ([docs/DESIGN_RESEARCH.md](./DESIGN_RESEARCH.md)) và bộ nguồn hợp lệ thương mại CC0 1.0 / MIT / SIL OFL 1.1 ([docs/credits/g1-sources.md](./credits/g1-sources.md)).  
> **Tài liệu song hành:** Các thông số Particle Pool `0 GC`, Combat Juice (`Hitstop`, `Screen Shake`, `Hit Flash`), Telegraph 4 Tier và Ngân sách VFX Co-op được đặc tả chi tiết bổ trợ trong `docs/VFX_STYLE.md` (Phase G1 VFX).

---

## Mục Lục Nhanh Theo Phase Chiến Dịch

| Phase | Nhóm hạng mục phụ trách | Mục quy chuẩn trong tài liệu này |
|---|---|---|
| **G0–G1** | Bất biến kỹ thuật, ánh sáng, màu sắc & 3 phương án phong cách Checkpoint #1 | [Mục 1](#1-bất-biến-kỹ-thuật-khung-hình--ranh-giới-serverclient) · [Mục 2](#2-quy-chuẩn-ánh-sáng-màu-sắc--cơ-chế-thế-giới-bleached--restored) · [Mục 8](#8-bảng-định-nghĩa-3-phương-án-phong-cách-checkpoint-1) |
| **G2** | Dựng Mockup đối chứng `PA-A / PA-B / PA-C` & chốt hướng thẩm mỹ | [Mục 8](#8-bảng-định-nghĩa-3-phương-án-phong-cách-checkpoint-1) |
| **G3** | UI/UX 16-bit, Font Tiếng Việt SIL OFL 1.1, WCAG AA & Mobile Touch | [Mục 3](#3-quy-chuẩn-g3-uiux--typography-tiếng-việt-sil-ofl-11) |
| **G4** | Hero 4 Class + 5 ô Paper-Doll (đủ pose thiếu), NPC, Rương, Trụ, Portal, Mỏ | [Mục 4](#4-quy-chuẩn-g4-nhân-vật-paper-doll-npc--vật-thể-tương-tác) |
| **G5** | Quái thường, Tinh anh, Mini-Boss, Boss Vùng & World Boss (23 loài) | [Mục 5](#5-quy-chuẩn-g5-quái-vật-tinh-anh-mini-boss--worlddungeon-boss) |
| **G6** | Icon vật phẩm đồng nhất `24×24`/`48×48`, Khung phẩm chất, Loot rơi & Lò rèn | [Mục 6](#6-quy-chuẩn-g6-icon-vật-phẩm-khung-phẩm-chất-loot-rơi--lò-rèn) |
| **G7** | Combat Juice, Phản ứng 9 Hệ & Telegraph 4 Tier | [Mục 4.1](#41-nguyên-tắc-động-học-chiến-đấu-model-đi-đôi-với-animation) · [Mục 5.3](#53-chuẩn-hiển-thị-trạng-thái-hp--giáp-trắng--telegraph-trên-địch) · `docs/VFX_STYLE.md` |
| **G8** | Map Tile Dual-Grid, Props, Hazard, Thời tiết nhẹ 9 biome & Chuyển cảnh | [Mục 7](#7-quy-chuẩn-g8-map-tile-prop-hazard-thời-tiết--chuyển-cảnh) |
| **G9** | Ngân sách hiệu năng Mobile/máy yếu, 4 Quality Tiers & Nghiệm thu | [Mục 9](#9-ngân-sách-hiệu-năng-mobilemáy-yếu--tiêu-chí-nghiệm-thu-g2g9) |

---

## 1. Bất Biến Kỹ Thuật, Khung Hình & Ranh Giới Server–Client

### 1.1. Khung Hình Gốc, Lưới Ô & Góc Nhìn
- **Độ phân giải nội bộ bắt buộc:** `VIEW_W = 480 px`, `VIEW_H = 270 px` (`src/game.ts`, tỷ lệ `16:9`, tương ứng `30 × 16.875` ô lưới).
- **Lưới địa hình:** `TILE_SIZE = 16 px`, mỗi bản đồ cố định `WORLD_COLS × WORLD_ROWS = 160 × 160` ô (`2,560 × 2,560 px`).
- **Quy tắc Raster sắc nét:** Bắt buộc bật `ctx.imageSmoothingEnabled = false` trên mọi `<canvas>` gốc lẫn offscreen `HTMLCanvasElement`; trên CSS giữ `image-rendering: pixelated; image-rendering: crisp-edges; aspect-ratio: 16 / 9`. Cấm mọi phép làm mờ Gaussian (`filter: blur`), bo tròn mềm hiện đại hay gradient trơn phá vỡ lưới pixel `16-bit`.
- **Góc nhìn chuẩn:** **Top-down 3/4 cổ điển JRPG** — mọi công trình, tường thành, rương, trụ, bia ký, mỏ khoáng và nhân vật cho thấy đồng thời **mặt đỉnh (top plane) và mặt trước (front facade)** theo tỷ lệ chiều sâu **`~0.65 : 0.35`**.

### 1.2. Bất Biến Hitbox, Tọa Độ Tâm & API Công Khai
Toàn bộ chiến dịch `G2 → G9` **tuyệt đối không thay đổi** các hằng số và chữ ký tương tác sau để giữ toàn vẹn gameplay, save và đồng bộ mạng:

| Hạng mục bất biến | Giá trị / Công thức chuẩn | Vị trí nguồn (`src/`) | Quy tắc mở rộng Sprite |
|---|---|---|---|
| **Tâm thực thể tĩnh trên lưới** | `(tx * 16 + 8, ty * 16 + 8)` | `worldConfig.ts`, `worldMap.ts` | Mọi frame nâng cấp phải neo đúng tâm chân `(tx*16+8, ty*16+8)`, không dịch tâm gây lệch cổng/tường |
| **Bán kính tương tác `[F]`** | `INTERACT_RANGE = 32 px` | `src/world/interactables.ts:32` | Giữ nguyên khoảng cách kích hoạt & `priorityBias` (`portal -8`, `notice_board 6`...) |
| **Điểm neo vẽ (Pivot) & Y-Sort** | **Bottom-center (`footX, footY`)** | `drawList.sort((a, b) => a.y - b.y)` | Khoảng dư chiều cao/ngang canvas chỉ dùng vẽ vũ khí, hào quang, mũ, cánh; **cấm** làm phình hitbox |
| **Va chạm công trình (`WorldBuilding`)** | `elderHouse`, `forgeHouse`, `shopHouse`: `halfW=24, halfH=12` (cạnh dưới tới `wy+4`); `classAltar`: `halfW=13, halfH=8` | `src/world/worldMap.ts:31-39` | Đế công trình vẽ khớp hộp va chạm; mái hiên/ống khói vượt lên trên theo Y-sort |
| **Va chạm vật cản (`WorldProp`)** | `radius = 6 px` (lưu chunk `16×16` tile) | `src/world/worldMap.ts:22-29` | Thân cây/tảng đá/cột đổ có phần chân bám vừa `radius = 6 px` |
| **Va chạm thực thể chiến đấu** | Player `radius = 5.5 px`; Quái `8–11 px`; Mini-Boss `13–14 px`; Boss `16–18 px` | `src/game.ts:367`, `src/data/enemies.ts` | Bóng tiếp đất bám sát `radius` chân thật để người chơi né đòn chính xác |
| **Đấu trường Boss (`BOSS_ARENAS`)** | Xing Warden `144 px` (`9*16`), Blight Root & Gilded Null `152 px` (`9.5*16`), The Eraser `184 px` (`11.5*16`) | `src/data/worldConfig.ts:854-878` | Ranh giới vòng sáng đấu trường & cự ly đặt 8+1 Totem phải khớp `arena.radius` |
| **Chữ ký render công khai** | `drawPaperDollHero`, `drawPa1Npc`, `drawPa1Chest`, `drawPa1Waypoint`, `drawPa1Portal`... | `src/graphics/*.ts` | Tham số mới (nếu có cho `sprint/hurt/downed/revive/rest`) **bắt buộc tùy chọn (`?`)** tương thích ngược 100% |

### 1.3. Ranh Giới Server-Authoritative vs Client-Visual (`Co-op` & `Gateway`)
- **Gateway & Cloud Save (`server/coopServer.ts`):** Server Node nắm thẩm quyền xác thực, danh sách shard, `sanitizeSaveData`, giới hạn `MAX_MAP_INSTANCE_PLAYERS = 20` mỗi instance và lọc `PlayerNetSnapshot` (`gateway_presence`).
  - **Nhiệm vụ bắt buộc cho G4/G9:** Mở rộng `VALID_ATTACK_KINDS` tại `server/coopServer.ts:95-99` (hiện mới có `19` giá trị) để bao phủ đủ toàn bộ **`31+` `HeroAttackKind`** và các trạng thái mới (`sprint`, `hurt`, `downed`, `revive`, `rest`) — tránh server ép fallback sang `"punch_1"` khi đồng đội quan sát từ xa.
- **Phòng Co-op (`<= 4` người, `MAX_COOP_PLAYERS = 4`):** **Host Client** giữ quyền quyết định HP quái, trạng thái quái (`world_state`), hạ gục/loot (`enemy_killed`), mở rương, cứu đồng đội (`revive_request`) và mở khóa trụ. **Client** tự do render toàn bộ VFX cục bộ (`hitFlash`, số sát thương, dư ảnh, thời tiết).
- **Quy tắc Hitstop trong Co-op (`src/game.ts:3048`):** Không bao giờ dùng Hitstop đóng băng bước `dt` toàn cục khi đang kết nối Co-op (`!this.coop.isConnected`). Thay vào đó, ở Co-op chỉ áp dụng **Visual Target Micro-Freeze (`30–60 ms`)** đóng băng khung hình animation trên sprite mục tiêu bị đánh.

---

## 2. Quy Chuẩn Ánh Sáng, Màu Sắc & Cơ Chế Thế Giới (`Bleached ↔ Restored`)

### 2.1. Ánh Sáng Trên-Trái, Dải Màu 5 Nấc, Dither Tiết Chế & Viền Selout
Mọi sprite nhân vật, quái, vật thể 2.5D, icon và tile địa hình trong `pixelCraft.ts` và atlas raster tuân thủ nghiêm ngặt 5 quy tắc sau:

1. **Nguồn sáng duy nhất trên-trái (`dir = [-1, -1]`):**
   - Mặt đỉnh và cạnh trái luôn hứng sáng trực tiếp; mặt phải và chân đáy luôn lùi về shadow. Không đảo chiều sáng khi lật nhân vật/vật thể bất đối xứng (ưu tiên bake riêng hướng hoặc lật hợp lý sao cho highlight vẫn bám góc trên-trái ở mức tổng thể).
2. **Dải màu dịch sắc độ 5 nấc (`Hue-Shifted Ramp`):**
   - Cấm tăng/giảm độ sáng đơn sắc kiểu cộng/trừ RGB đều nhau.
   - Bậc **Shadow (1–2)** dịch pha lạnh về **lam/tím (`230°–255°`)**; bậc **Midtone (3)** đạt độ bão hòa (`Saturation`) cao nhất của chất liệu; bậc **Lit & Glint (4–5)** dịch pha ấm về **vàng kem (`48°–60°`)**, khớp `hueRamp()` trong `src/graphics/pixelCraft.ts`.
3. **Đổ bóng mảng gọn & Dither tiết chế (`Band + Bayer 4×4`):**
   - Dùng các mảng màu phẳng dứt khoát rõ khối. Chỉ chèn dither ma trận `BAYER4` trên một **dải chuyển hẹp (`strip = 0.16–0.22`)** tại ranh giới hai mảng lớn trên bề mặt cong, đá hoặc tán lá. Tuyệt đối **cấm rắc nhiễu ngẫu nhiên từng pixel** (*salt-and-pepper noise*).
4. **Viền bắt sáng & Viền chọn lọc (`Rim Light + Selout`):**
   - Áp `rimLight` (`1 px` sáng dọc mép hướng về `[-1, -1]`) **trước** khi bọc `selout`.
   - Tuyệt đối không dùng đen tuyền `#000000` viền toàn bộ sprite. Cạnh hướng sáng dùng bậc tối của chính vật liệu (`litOutline`); cạnh khuất sáng dùng mực tím/lam trầm đồng bộ **`#100c18` – `#181426`** (`INK_WARM #140d1a` cho nhân vật/NPC).
5. **Bóng tiếp đất (`Ground Contact Shadow`):**
   - Mọi thực thể trên mặt đất dùng `drawGroundedShadow` (`rgba(8, 10, 20, 0.34–0.40)`), chiều rộng elip bằng **`75–90%`** chân đế, cao `2.5–5 px`.
   - Với quái/vật thể bay (`floating: true`), biên độ nhún `±2.5 px` ở `4.8 Hz` và **thu nhỏ chiều rộng bóng đất theo độ cao** (`shadowW * clamp(0.5, 1, 1 - lift * 0.025)`) để giữ độ chuẩn xác khi ngắm né hitbox chân.

### 2.2. Cơ Chế Thế Giới Vô Sắc ↔ Khôi Phục (`Bleached ↔ Restored`)
Để thể hiện triết lý thị giác lõi của PixTel (học từ *Hyper Light Drifter* & *Sea of Stars*) mà vẫn đọc rõ nhân vật trên màn hình `480×270`:
- **Ngân sách bão hòa mặt đất:**
  - **Vùng `Bleached` (Vô Sắc):** Độ sáng `L = 22–48%`, bão hòa `S <= 20%` (ngả tro lam lạnh `#3a3e47`–`#7c808a`). Tắt toàn bộ hạt môi trường, đom đóm, ánh sáng cộng tính trên vật thể tĩnh và tắt gợn sóng lấp lánh nước.
  - **Vùng `Restored` (Khôi Phục):** Độ sáng nền đất `L = 18–52%`, bão hòa `S <= 62%` (riêng cát/đá sáng như `beach` `#ddc77e` không vượt `S = 68%` và giữ viền nhân vật tối `#100c18` để không lẫn nền).
  - **Ngưỡng `S = 80–100%`, `L = 58–85%`:** Dành riêng cho **Nhân vật, Đòn đánh, Quái, Pha lê, 9 Nguyên tố, Telegraph và Loot**.
- **Sóng lan tỏa (`ColorRestorationSystem`):** Truyền sóng tròn `260 px/s` qua biên giới Dual-Grid 15 mảnh (`-8, -8 px`), đánh thức đồng loạt vật thể tĩnh, ánh sáng `lightCanvas` và hạt môi trường tại khu vực mới khôi phục.

### 2.3. Bảng Màu Chuẩn 6 Phẩm Chất (`Rarity`) & Phân Tầng Cường Hóa (`+0..+10`)

#### A. 6 Phẩm Chất Trang Bị & Vật Phẩm (`RARITY_INFO` — `src/data/items.ts`)
| Phẩm chất | Tên Việt | Màu chuẩn (`HEX`) | Ramp 4 nấc chuẩn (`Shadow → Mid → Lit → Glint`) | Tương phản trên `#151424` | Chất liệu & Hào quang rơi đất (`lootBeam`) |
|---|---|---|---|---|---|
| `common` | Thường | `#cbd5e1` | `#3e4656 → #7a879b → #cbd5e1 → #f8fafc` | `12.22 : 1` (AAA) | Gỗ sồi + đai sắt; không cột sáng dài (`beam-common` `12 px` mờ `0.35`) |
| `uncommon` | Hiếm Nhẹ | `#4ade80` | `#124029 → #229954 → #4ade80 → #d9ffe8` | `10.41 : 1` (AAA) | Gỗ rêu + đồng thau; cột sáng ngọc `20 px` (`beam-uncommon`) + đom đóm nhẹ |
| `rare` | Quý Hiếm | `#60a5fa` | `#182e5c → #2b68c4 → #60a5fa → #dff2ff` | `7.14 : 1` (AAA) | Gỗ tuyết tùng + bạc sáng; cột sáng lam `28 px` + `item-aura-rare` (`0.8×`) |
| `epic` | Sử Thi | `#c084fc` | `#331757 → #7d3cc9 → #c084fc → #f6e8ff` | `6.87 : 1` (AA+) | Gỗ mun tím + vàng ròng; cột sáng tím `38 px` + `item-aura-epic` (`0.88×`) |
| `cursed` | Nguyền Rủa | `#f43f5e` | `#3b0816 → #a31535 → #f43f5e → #ffd4dc` | `4.94 : 1` (AA) | Gỗ cháy than + thép gai đỏ; cột sáng huyết ngọc `42 px` + `cursed-aura` |
| `legendary` | Huyền Thoại | `#facc15` | `#5c3008 → #d48806 → #facc15 → #fffbe0` | `11.85 : 1` (AAA) | Sơn mài đỏ-vàng + giáp kim cương; cột `54 px` + `item-aura-legendary` + ping MiniMap |

#### B. Phân Tầng Cường Hóa `+0 .. +10` (Quy đổi nguyên lý MU Online `+3 / +5 / +7 / +9 / +13`)
| Cấp cường hóa PixTel | Tương đương MU Online | Độ bóng kim khí trên Paper-Doll & Icon | Hào quang chân đế & `lightCanvas` | Hạt bay kèm theo |
|---|---|---|---|---|
| **`+0`** | `+0` | Ramp vật liệu gốc theo Rarity | Không có glow phụ | Không |
| **`+1 .. +3`** | `+3` | Bật specular highlight `+18%` dọc cạnh chéo vũ khí/mũ; card icon có 1 chấm góc | Vòng sáng mảnh `r = 6 px` (`alpha 0.14`) | Đốm sáng chốt đinh nhẹ khi mở dòng phụ `+1` |
| **`+4 .. +5`** | `+5` | **Quét sáng tuần hoàn (sheen sweep)** mỗi `2.4s`; từ `+5` khi khảm `infusedElement`, cạnh sáng chuyển sang màu nguyên tố | Hào quang chân `12×2 px` (`#ffe066` hoặc màu hệ) + glow `r = 10 px` (`alpha 0.28`) | `2` đốm tia bay lên mỗi `0.5s` theo màu hệ |
| **`+6 .. +7`** | `+7` | Quét sáng nhanh `1.6s`, lõi vũ khí có dải trắng nóng `1 px` giữa lưỡi; icon bật góc viền bậc thang sáng | Glow chân `14×2 px` + `lightCanvas` `r = 12 px` (`alpha 0.42`) | `3–4` hạt xoay nghiêng quanh vũ khí/áo |
| **`+8 .. +9`** | `+9` | Bật **rim light nóng** toàn thân giáp/vũ khí; kích hoạt `resolveUiAuraKind -> "legendary"` trên Tooltip/UI | Glow cộng tính `r = 14 px` (`alpha 0.56`) + nhịp thở sáng `2 Hz` | Vòng hạt quỹ đạo 2 tầng + vệt tàn sáng ngắn khi chạy |
| **`+10`** *(Mốc đỉnh)* | `+13` | Lõi trắng tinh khiết + dải viền cầu vồng/nguyên tố dọc mép vũ khí; áo choàng/cánh bùng sáng khi gồng Tụ Lực & `[Q]` | Hào quang kép + `lightCanvas` `r = 16 px` (`alpha 0.72`, `0.85` peak) | `6` tia lăng kính + hoa thị 4 cánh chớp mỗi `1.2s` (rút còn `2` tia ở mức Thấp) |

### 2.4. Bảng Màu 9 Nguyên Tố & 9 Bản Đồ / Quần Xã

#### A. 9 Nguyên Tố (`src/data/elements.ts`)
| ID | Nhãn Việt | Màu lõi (`color`) | Màu sáng (`accent`) | Ramp 4 nấc (`Dark → Core → Hot → White`) | Hình học VFX đặc trưng |
|---|---|---|---|---|---|
| `fire` | HỎA | `#ff5533` | `#ffaa66` | `#4d0c08 → #cc2614 → #ff5533 → #ffd89b` | Ngọn lửa răng cưa hướng lên, tàn tro bay chéo |
| `ice` | BĂNG | `#38e8ff` | `#c8fbff` | `#0b2c4d → #1488cc → #38e8ff → #f0feff` | Tinh thể lục giác/thoi nhọn góc `45°`, mảnh vỡ sắc |
| `nature` | MỘC | `#44ee88` | `#b8ffd8` | `#0b331b → #1b994b → #44ee88 → #e6fff0` | Bào tử tròn nở bọt, dây leo gai zíc-zắc |
| `volt` | LÔI | `#ffee44` | `#ffffff` | `#3d3006 → #c49b0a → #ffee44 → #ffffff` | Tia gấp khúc `90°/45°` `1–2 px` chớp tắt nhanh |
| `prism` | LĂNG KÍNH | `#ff88f2` | `#78f9ff` | `#3b114a → #c438b8 → #ff88f2 → #ffffff` | Tam giác/kim cương tán sắc 3 tia Cyan-Magenta-Gold |
| `void` | HƯ KHÔNG | `#b266ff` | `#f0ccff` | `#1c0933 → #6721b8 → #b266ff → #f5e6ff` | Lõi tối `#10081c` bọc vòng xoáy tím hút vào tâm |
| `chroma` | SẮC ĐỘ | `#ff66c4` | `#ffe066` | `#3d0e36 → #c42989 → #ff66c4 → #fff3b0` | Sóng tròn đa sắc luân chuyển (`CHROMA_RAINBOW`) |
| `wind` | GIÓ | `#5ef2d6` | `#e0fff9` | `#0a3633 → #1aa38b → #5ef2d6 → #f2fffd` | Vòng cung xoáy hở (ribbon trail) quét rộng |
| `quake` | CHẤN ĐỘNG | `#ff9933` | `#ffe28a` | `#3d1b06 → #b85314 → #ff9933 → #fff0bd` | Đường nứt đa giác tỏa tia + khối đá văng hình thang |

#### B. 9 Bản Đồ / Quần Xã (`src/data/worldConfig.ts` & `src/data/maps.ts`)
| `MapId` | Tên bản đồ | Cấp | Nền `Bleached` (`groundA / waterA / foliageMid`) | Nền `Restored` (`groundA / waterA / foliageMid`) | Màu Trụ & Portal | Họa tiết & Thời tiết đặc trưng |
|---|---|---|---|---|---|---|
| `town` | Thị Trấn Khởi Nguyên | SAFE | `#585b63 / #3c434d / #4d545e` | `#6e5c4d / #1b6fa8 / #368a50` | `#5ef2ff` / `#ffe066` | Đá hoa cương ấm, lá rơi nhẹ, gợn nước quảng trường |
| `meadow` | Đồng Cỏ Xám | LV 1–5 | `#464a52 / #38404a / #4d525c` | `#2c6e46 / #1b78b8 / #369454` | `#70f0b4` / `#ffdd55` | Cỏ xanh rêu đung đưa, phấn hoa vàng bay chậm |
| `quartz` | Rừng Thạch Anh | LV 5–10 | `#3a3e47 / #2d3540 / #3f4754` | `#1a4d54 / #0e5a8a / #1b787d` | `#5ef2ff` / `#8efcff` | Đá lạnh tối + lăng kính lục lam khúc xạ |
| `amber` | Hầm Mỏ Hổ Phách | LV 10–15 | `#3d3a42 / #383540 / #4d4654` | `#3b233d / #3d226b / #a84418` | `#ffb347` / `#ffe66b` | Bazan tím trầm + mạch hổ phách cam + tàn lửa |
| `ruins` | Phế Tích Vô Sắc | LV 15–20 | `#7c808a / #5c606b / #7d828f` | `#21194a / #16357d / #822ae6` | `#ff6688` / `#78f9ff` | Nền tro bạc đối lập tím sâu + hạt glitch neon |
| `marsh` | Đầm Lầy Mù Sương | LV 6–9 | `#555e56 / #354b4a / #5b7052` | `#58764a / #245f55 / #4f873f` | `#45a08a` / `#e5c95a` | Cọc gỗ rêu, sương mù là đà, bọt khí lục |
| `beach` | Bãi Biển San Hô | LV 3–6 | `#777369 / #4b6970 / #68765e` | `#ddc77e / #257eaf / #4f9b62` | `#64d9e8` / `#ff7fa8` | Cát vàng ấm, sóng bạc đầu `2.5 Hz`, bọt biển |
| `ice_cave` | Hang Băng Lam | LV 15–18 | `#586678 / #405d78 / #607c96` | `#91bad3 / #3980b1 / #639abd` | `#72bfff` / `#c4f5ff` | Sàn băng phản chiếu, nhũ băng, tinh thể tuyết rơi |
| `volcano` | Núi Lửa Tro Đỏ | LV 12–14 | `#66524d / #8b5143 (lava) / #695047` | `#603c35 / #e04420 (lava) / #7a4032` | `#ff6347` / `#ffb52e` | Tro bazan sẫm + khe dung nham rực + muội than |

---

## 3. Quy Chuẩn G3: UI/UX & Typography Tiếng Việt (`SIL OFL 1.1`)

### 3.1. Giải Quyết Dứt Điểm Khuyết Hỏng Font Tiếng Việt & Bộ Đôi Font Chuẩn
Kiểm kê G0 trên `@fontsource-variable/pixelify-sans` phát hiện bản gốc **chỉ có 3 subset (`cyrillic`, `latin`, `latin-ext`) và thiếu hoàn toàn `92 / 134` ký tự tiếng Việt có dấu** (`U+1E00–U+1EFF` như `ư, ơ, ễ, ặ, ữ, ợ, ẫ, ệ, ả..ỵ`), khiến trình duyệt tự fallback chữ pixel sang `system-ui, sans-serif` ngay trong cùng một từ. Đồng thời `src/vfx/pixelfx/core/font.js` chỉ có ASCII khiến `"GỤC"` trên canvas mất dấu `'Ụ'` thành `"G C"`.

Bắt buộc áp dụng **Bộ Đôi Font SIL Open Font License 1.1 (OFL)** hỗ trợ **100% dấu tiếng Việt** và đóng gói offline PWA hoàn toàn:

| Token CSS / Vai trò | Font chuẩn được duyệt (SIL OFL 1.1) | Nguồn cài đặt offline | Phạm vi sử dụng & Cỡ chữ chuẩn | Font bị **CẤM** dùng bản gốc |
|---|---|---|---|---|
| **`--font-pixel`** *(Tiêu đề, Keycap, Tên Boss, Số)* | **`VT323`** (`@fontsource/vt323`, đủ `vietnamese` native) **HOẶC `Tiny5`** (self-host bản upstream mới nhất `Gissio/font_Tiny5`) kết hợp `"PixTel Digits"` (`src/assets/pixtel-digits.woff2`) | `@fontsource/vt323` hoặc `.woff2` trong `public/fonts/` + lưu `OFL.txt` tại `public/licenses/` | Tiêu đề Modal/Boss (`18–26 px`), Keycap `[E]/[Q]/[F]` & tag ngắn (`>= 15 px` cho `VT323`; bội số `5 px` — `10/15/20 px` cho `Tiny5`). *(Nếu giữ `Pixelify Sans`, bắt buộc thay bằng bản Việt hóa đủ `U+1E00–U+1EFF` hợp lệ theo OFL 1.1)* | `Press Start 2P`, `Silkscreen`, `Jersey 10/15/20/25`, `Micro 5`, `DotGothic16`, `@fontsource-variable/pixelify-sans` chưa vá |
| **`--font-ui`** *(Văn bản đọc, Hội thoại, Tooltip, Chat)* | **`Be Vietnam Pro`** (`@fontsource/be-vietnam-pro`) + tùy chọn Trợ năng **`Lexend`** (`@fontsource/lexend`) | `@fontsource/be-vietnam-pro`, `@fontsource/lexend` + lưu `OFL.txt` tại `public/licenses/` | Đoạn hội thoại NPC, mô tả trang bị/skill, Tooltip 4 tầng, Chat Thế giới/Khu vực, Sổ nhiệm vụ (`13–15 px`, `line-height: 1.45`) | Dùng font pixel toàn phần cho đoạn văn dài gây mỏi mắt trên Mobile |
| **Chữ trên Canvas `480×270`** | Tầng 1: `font.js` (`MINI 3×5`, `BIG 5×7`) cho ASCII & Số; Tầng 2: **Offscreen Glyph Cache tiếng Việt** render từ `Tiny5` / `VT323` / `Be Vietnam Pro` viền `#100c18` | Bake sẵn trong `pixelSprites` / `vfxManager` | Bắt buộc cho chữ `"GỤC"`, tên Map tại Plaque Portal / Chuyển cảnh, popup Phản ứng `"SỐC NHIỆT!"`, `"QUÁ TẢI!"` | Không để chuỗi tiếng Việt có dấu đi qua `rasterText()` thô chưa có glyph |

> **Chuỗi kiểm thử dấu bắt buộc cho mọi font & UI build (Pass 100% không fallback font hệ thống):**  
> `Lữ Khách Vệ Binh Lăng Kính · Kỹ Sư Mạch Sáng · Ước Mơ Phục Hồi Thế Giới Vô Sắc — đ/Đ, ư, ơ, ễ, ặ, ữ, ợ, ẫ, ệ, ả, ể, ỉ, ỏ, ủ, ỷ, ạ, ẹ, ị, ọ, ụ, ỵ`

### 3.2. Cỡ Chữ Tối Thiểu, Biến `--ui-font-scale` & Đóng Gói Offline PWA
- **Cấm chữ dưới `11 px` cho thông tin có nghĩa:** Loại bỏ toàn bộ các rule `9 px`, `10 px`, `10.5 px` rải rác trong `style.css` (`style.css:237, 531, 560–578, 807, 829`). Chuẩn hóa tối thiểu:
  - **Văn bản nội dung / Chat / Hội thoại / Mô tả item:** `13–15 px` (Mobile tối thiểu `13 px`, `line-height: 1.45`).
  - **Nhãn phụ / Badge cấp độ / Keycap:** `11.5–12 px` (`letter-spacing: 0.3px`).
  - **Tiêu đề Modal / Banner Boss / Màn hình chính:** `18–26 px`.
- **Trợ năng chỉnh cỡ chữ (`--ui-font-scale`):** Khai báo `--ui-font-scale: 1` trên `:root` với 3 mức chọn trong Cài đặt (`1.0` Chuẩn · `1.12` Lớn · `1.25` Rất Lớn, lưu `localStorage`), nhân vào cỡ chữ của `DialogueModal`, `QuestJournalModal`, `ItemReviewTooltip`, `ChatPanel` và `TutorialModal` mà không làm tràn khung hoặc che vùng chơi chính `480×270`.
- **Chính sách Offline PWA:** Cấm tuyệt đối gọi Google Fonts CDN bên ngoài; mọi file `.woff2` nằm trong gói build hoặc `public/fonts/`, được pre-cache trong `public/sw.js` kèm `OFL.txt` đầy đủ trong `public/licenses/`.

### 3.3. Kiểm Toán Độ Tương Phản Chuẩn WCAG 2.1 AA (`>= 4.5 : 1`)
Đo trên 3 nền chính trong `style.css` (`--panel-bg: #151424`, `--panel-bg-2: #1d1c30`, `--bg-deep: #0b0a14`):

| Token / Màu chữ | Trên `#151424` | Trên `#1d1c30` | Trên `#0b0a14` | Quy tắc bắt buộc trong G3 |
|---|---:|---:|---:|---|
| `--text-main` (`#edf2ff`) | `16.20 : 1` | `14.87 : 1` | `17.56 : 1` | **AAA** — Văn bản chính & mô tả |
| `--text-dim` (`#aab4cf`) | `8.76 : 1` | `8.04 : 1` | `9.50 : 1` | **AAA** — Phụ đề, gợi ý, mô tả phụ |
| `--accent-cyan` (`#4be8ff`) | `12.34 : 1` | `11.33 : 1` | `13.38 : 1` | **AAA** — Nhãn nổi bật & liên kết |
| `--accent-gold` (`#ffe066`) | `13.92 : 1` | `12.77 : 1` | `15.08 : 1` | **AAA** — Tiêu đề, vàng, thông báo |
| `--accent-green` (`#44ee88`) | `11.95 : 1` | `10.97 : 1` | `12.95 : 1` | **AAA** — Thanh HP, XP, hồi phục |
| `--accent-red` (`#ff3b5c`) | `5.21 : 1` | `4.78 : 1` | `5.65 : 1` | **AA** — Chữ `< 14 px` ưu tiên biến thể `#ff6b85` hoặc nền `#151424` |
| `cursed` (`#f43f5e`) | `4.94 : 1` | `4.54 : 1` | `5.36 : 1` | **AA Sát Ngưỡng** trên `#1d1c30` — Bắt buộc in đậm + icon cảnh báo |
| `void` (`#b266ff`) | `5.39 : 1` | `4.95 : 1` | `6.22 : 1` | **AA** — Badge cỡ `11–12 px` dùng chữ `#f0ccff` trên nền `#2d164d` (`> 9 : 1`) |
| **LỖI CẦN SỬA G3:** `#6d78a0` (`HUD.ts:375`) | **`4.19 : 1` (FAIL)** | **`3.85 : 1` (FAIL)** | `4.54 : 1` | **Nâng bắt buộc** lên tối thiểu **`#7e8ab8`** (`>= 5.1 : 1` trên `#151424`) hoặc dùng `--text-dim` (`#aab4cf`) |

### 3.4. Ngôn Ngữ Khung UI 16-Bit & Vùng Chạm Mobile (`>= 44 × 44 CSS px`)
- **Khung Panel & Modal (Eastward × Kenney Pixel UI):** Giữ viền kép `2 px` vát rãnh (`inset 0 0 0 2px var(--border-dark)`), chấm đinh tán 4 góc pixel ở modal lớn, **zero `blur`**, nền tối ấm hoặc chàm trầm theo phương án được chốt ở Checkpoint #1.
- **Tooltip 4 Tầng (Stardew Principle):** (1) Tên màu Rarity + Bậc cường hóa `+N` + Icon `24–48 px`; (2) Chỉ số chính & Nguyên tố khảm; (3) Dòng phụ / Độc lạ / Set Bonus (`2/4` món); (4) Lore/Mô tả ngữ cảnh chữ Sans `>= 13 px`.
- **Vùng Chạm Mobile & Tablet (`src/ui/MobileTouchUI.ts`, `style.css:3229-3340`):**
  - Mọi nút bấm tương tác trên thiết bị chạm **tối thiểu `44 × 44 CSS px`** (Apple HIG / WCAG 2.5.5):
    - Nút Đánh / Giữ Tụ Lực (`.touch-atk-btn`): `88 × 88 px` (bật viền trắng-vàng ở khung *Just-Charge*).
    - Nút Lướt / `[E]` / `[Q]` (`.touch-arc-btn`): `62 × 54 px`.
    - Nút Tương tác `[F]` (`.touch-arc-btn.interact-btn`): `54 × 48 px`.
    - Cụm Joystick (`.touch-joy-zone`): `42vw × 58vh`, đế `96 × 96 px`, núm `40 × 40 px`, khóa Sprint pill tối thiểu cao `44 px` vùng chạm.
    - **Sửa bắt buộc ở G3:** Nút thanh công cụ `.hud-mini-btn` (`style.css:396`, hiện chỉ cao `~22 px`) khi ở `body.is-mobile-touch` hoặc `@media (pointer: coarse)` phải có vùng chạm tối thiểu **`44 × 44 CSS px`** (dùng `min-width: 44px; min-height: 44px` hoặc mở rộng vùng chạm qua pseudo-element `::after`) và tôn trọng `env(safe-area-inset-*)`.

---

## 4. Quy Chuẩn G4: Nhân Vật, Paper-Doll, NPC & Vật Thể Tương Tác

> **Nguyên tắc vàng:** **Model luôn đi đôi với Animation.** Mọi nhân vật, NPC, công trình tương tác không chỉ mô tả khung tĩnh mà phải định nghĩa đủ các pha chuyển động, frame events và hợp đồng trạng thái thị giác.

### 4.1. Nguyên Tắc Động Học Chiến Đấu (Dead Cells Principle)
Mọi đòn đánh/kỹ năng của Hero và Boss phân bổ theo 3 pha cứng (sprite bake `4–8` keyframes và nội suy `u ∈ [0, 1]` ở `60 FPS`):
1. **Anticipation (Lấy đà — `20–25%`, đòn nặng/Boss `30–40%`):** Co người, kéo vũ khí ngược hướng đánh, `scaleX = 1.10, scaleY = 0.90` (bảo toàn diện tích `sX * sY ≈ 1`).
2. **Active + Smear (Ra đòn — `15–22%`, tối thiểu `1–2` frame `16–33 ms`):** Duỗi bật thân (`scaleX = 0.92, scaleY = 1.12`, lao tiến `3–6 px`), vẽ **vệt chém smear cung `110°–160°`** lõi trắng viền màu nguyên tố nối khớp tay với mũi đòn.
3. **Follow-through & Recovery (Thu đòn — `55–60%`):** Giữ dáng kết thúc `2–3` frame đầu, tắt dần vệt smear, cho phép **cancel sang `Dash` hoặc nhịp combo tiếp theo từ mốc `65%`** pha thu đòn.
4. **Chuẩn Frame Events bắt buộc:** `onFootstep`, `onVfxFrame(fxId)`, `onHitFrame`, `onAfterimage`, `onAudioCue(cueId)`, `onIFrameEnd`.

### 4.2. Nhân Vật Người Chơi (4 Class) & Hệ Thống 5 Ô Paper-Doll

#### A. Định Danh 4 Class Chính Thức (`src/data/classes.ts`)
> **Lưu ý chuẩn hóa tên gọi:** Một số mô tả phác thảo bên ngoài từng ghi nhầm tên class thứ 4 là *"Void Ranger"*; định danh chính thức duy nhất trong mã nguồn và toàn bộ tài liệu là **`pixel_tinker` (`PIXEL TINKER` — Kỹ Sư Mạch Sáng)**.

| `ClassId` | Tên hiển thị | Vũ khí chính & Tư thế cầm | Màu chủ đạo / Phụ | Đặc trưng Silhouette Paper-Doll |
|---|---|---|---|---|
| `prism_knight` | **PRISM KNIGHT** *(Vệ Binh Lăng Kính)* | Kiếm / Đại Kiếm / Thương + Khiên (`sword, greatsword, halberd`) | `#4be8ff` / `#ffffff` | Vai giáp bản rộng, mũ chiến có mào `crest/crown`, khiên lăng kính tay phụ |
| `chroma_mage` | **CHROMA MAGE** *(Pháp Sư Sắc Độ)* | Trượng Phép / Quyền Trượng (`staff`) | `#ff66d8` / `#ffee55` | Mũ chóp/vòng hào quang `halo`, áo choàng tà rộng, ngọc xoay đầu trượng |
| `bit_rogue` | **BIT ROGUE** *(Sát Thủ Điểm Ảnh)* | Song Đao / Phi Luân / Vuốt (`daggers`) | `#ff2e63` / `#2ef2ff` | Mũ trùm `hood`/khăn choàng cổ bay dài, dáng hơi khom cơ động, 2 lưỡi lệch pha |
| `pixel_tinker` | **PIXEL TINKER** *(Kỹ Sư Mạch Sáng)* | Súng Hạt / Pháo Địa Chấn (`carbine`) | `#44ee88` / `#ffe066` | Kính bảo hộ `visor`/ăng-ten ba-lô mạch sáng sau lưng, nòng súng cơ khí |

#### B. Kích Thước, Tỷ Lệ & 5 Ô Paper-Doll (`EQUIP_SLOTS`)
- **Kích thước thân chuẩn (`1×`):** `14–18 × 24–26 px` (tỷ lệ Đầu:Thân `1 : 1.7`, cao `1.5×–1.65×` tile `16 px`).
- **Khung canvas bake (`pixelfxHeroModels.ts`):** `72 × 56 px`, anchor `(36, 46)` ở `rigScale = 0.62` (gameplay `480×270`); `92 × 76 px`, anchor `(46, 64)` ở `rigScale >= 0.9` / `120 × 128 px` (`drawScale = 2`) ở UI Preview. Bóng chân `10–12 × 3 px` (`alpha 0.38`).
- **5 Ô Paper-Doll (`helmet`, `armor`, `weapon`, `boots`, `accessory`):**
  - `helmet`, `armor`, `weapon`, `boots` phân 5 nấc hình khối rõ rệt từ **Tier 1** (gọn nhẹ) → **Tier 5** (vai giáp nhô, áo choàng bay, mũ miện/halo, chi tiết mũi vũ khí >= `4 px` dễ phân biệt kiểu Soul Knight).
  - **Sửa thiếu sót G0 đối với ô `accessory`:** Đưa thuộc tính hình thái `accessory` (`ring_orb`, `chip_orb`, `halo_orb`, sách/đĩa/bùa) vào khóa cache/render đồng nhất ở cả 4 hướng trên bản đồ lẫn `drawEquippedHeroPreview` (UI Inventory), thay vì bỏ khỏi `buildLoadoutKey` hoặc bị thân che ở hướng `up`.
  - **Dọn dead code G0:** Gỡ bỏ `src/assets/codixel-paperdoll.png` (`4.14 KB`) và `drawCodixelOverlay` khi hoàn tất migrate Paper-doll G4.

#### C. Bảng Trạng Thái Animation Bắt Buộc Cho Player Hero (Bao gồm 5 trạng thái mới)
| Trạng thái (`HeroAnimState`) | Tình trạng G0 | Số frame key | FPS / Thời lượng | Quy chuẩn hình ảnh & Frame Events |
|---|---|---|---|---|
| `idle` | Đã có | `4` | `4–5 FPS` (`800–1000 ms`) | Nhịp thở lệch pha thân–tay–áo choàng `±0.5–1 px` (Sea of Stars) |
| `walk` | Dùng chung `run` | `4` | `8 FPS` (`500 ms`) | Bước chân đối xứng `±1 px`; `onFootstep` tại `f1, f3` (`390 ms` gate) |
| **`sprint`** *(Bắt buộc mới)* | **Thiếu** | `6` *(hoặc `4f` nghiêng `12°`)* | `12–14 FPS` (`420–480 ms`) | Thân nghiêng trước `10–14°`, tay/áo choàng vung rộng, bụi chân `dirt-puff` tại `f1, f4` (`285 ms` gate) |
| `dash` | Đã có (`1` ghost) | `3` | `18 FPS` (`180–220 ms`) | `1f` co (`20%`) → `1–2f` duỗi + `2–3` ghost afterimage tint cyan/magenta (`alpha 0.42 → 0.22 → 0.10`) → `1f` đáp; `onIFrameEnd` ở `85%` |
| `attack` (Combo 1–2 `LMB`) | Đã có | `4–5` / nhịp | `18–22 FPS` (`220–340 ms`) | `22%` Ant · `18%` Act+Smear · `60%` Rec; `onVfxFrame("slash")` `22%`, `onHitFrame` `28%` |
| `charge` (N3 / Tụ lực) | Đã có | `6` | `16–20 FPS` (`360–440 ms`) | `28%` Ant · `20%` Act+Smear · `52%` Rec; chớp vàng-trắng ở mốc *Just-Charge*, `onHitFrame` `34%` |
| `skill` (`[E]` Vũ khí) | Đã có (`31+` kinds) | `6` | `18–20 FPS` (`340–520 ms`) | Theo loại vũ khí (`sword/halberd/staff/dagger/gun/cannon`); `onVfxFrame` `26%`, `onHitFrame` `32%` |
| `ult` (`[Q]` Class) | Đã có | `8` | `18–22 FPS` (`550–800 ms`) | `28%` Ant tụ quang · `32%` Bùng nổ · `40%` Rec; `onAudioCue("ult-charge")` `0%`, `onHitFrame` `30%` |
| **`hurt` / Stagger** *(Bắt buộc mới)* | **Thiếu** *(chỉ flash)* | `2–3` | `20 FPS` (`180–220 ms`) | `1f` bật ngửa trắng (`30%`) + `1–2f` thu hồi (`70%`), tắt flash trắng sau `1–2f` (`33 ms`), nháy I-frame `24 Hz` |
| **`downed / death`** *(Bắt buộc mới)* | **Thiếu** *(mất dấu `"GỤC"`)* | `4` | `10 FPS` (`450–600 ms`) | Khụy gối → ngã sấp/ngửa → nằm mặt đất + vòng cứu Co-op 20s + nhãn `"GỤC"` đủ dấu tiếng Việt (`onVfxFrame("downed-ring")`) |
| **`revive`** *(Bắt buộc mới)* | **Thiếu** | `5` | `12 FPS` (`550–700 ms`) | Chống tay đứng dậy giữa cột sáng `heal-burst`; `onVfxFrame("heal-burst")` `20%`, `onIFrameEnd` `100%` |
| **`sit / rest`** *(Bắt buộc mới)* | **Thiếu** | `2–4` (lặp) | `2.5–3 FPS` (`1000–1200 ms`) | Ngồi khoanh chân hoặc tì vũ khí cạnh Trụ Sắc Màu đã kích hoạt; thở chậm + `heal-mote` mỗi `900 ms` |

### 4.3. Hợp Đồng 3 Trạng Thái Thị Giác Cho Vật Thể Tương Tác
Mọi vật thể có thể nhấn `[F]` hoặc tác động (`NPC`, `Rương`, `Trụ`, `Portal`, `Mỏ`, `Bia Ký`, `Bệ Thử Thách`, `Đài Class`, `Bảng Tin`) bắt buộc thể hiện rõ 3 trạng thái không cần chữ:
1. **`Normal / Locked` (Bình thường / Khóa):** Đầy đủ khối, bóng tiếp đất, nhịp idle nhẹ (`1.5–4 Hz`); nếu khóa (rương xích, portal thiếu cấp) có ấn khóa/dây đỏ tím và giảm độ chói.
2. **`Hover / Active Target [F]` (Đang nhắm trong `32 px`):** Bật **viền rim `1 px` vàng/lam** (`rimCanvas`), **4 góc reticle ngắm pixel** (`drawInteractFocusReticle`), tăng nhẹ `lightCanvas`; NPC tự quay hướng nhìn về người chơi (`<= 64 px`).
3. **`Used / Activated / Depleted` (Đã mở / Kích hoạt / Cạn):** Chuyển hóa cấu trúc rõ rệt (nắp rương mở, trụ sáng màu biome, bia ký chuyển `#44ee88`, mỏ vỡ lộ 3 pha mọc mầm).

### 4.4. Quy Chuẩn NPC, Chân Dung, Icon Nhiệm Vụ & Summons
- **NPC Thị Trấn (`Elian`, `Kael`, `Mira` — `src/graphics/npcModels.ts`):**
  - Kích thước bake: **`40 × 40 px`** (`rigScale 0.62`, anchor `(20, 35)`, thân `16–20 × 25–28 px`, bóng `12 × 3 px`), Cutscene model **`58 × 58 px`** (`rigScale 0.95`, anchor `(29, 50)`).
  - Animation: `4` frame idle (`2.4 Hz`) + **micro-animation nghề nghiệp** (Eastward principle: *Kael* gõ búa tóe 1–2 tia lửa định kỳ, *Elian* gõ trượng phát xung lam nhẹ, *Mira* lật sổ/nhấc đèn lồng); quay mặt `down/left/right/up` khi player trong `<= 64 px`.
  - **Portrait Hội Thoại (`DialogueModal`):** **`68 × 68 px`** (`drawScale = 2`), nâng cấp hỗ trợ tối thiểu **2 biểu cảm** (`neutral` / `emphasis` hoặc `urgent`) khớp tông đối thoại.
  - **Icon Nhiệm Vụ (`!` / `?`):** Khung pixel `7 × 11 px` viền `#100c18`, vàng `#ffe066` khi có nhiệm vụ mới/trả nhiệm vụ, nhún dọc `±1.5 px` ở `2.5 Hz`.
- **Summons (`Pixel Tinker`):** `Turret` **`24 × 24 px`** (`4f` @ `6 Hz`, trạng thái thường & Overclocked sáng tím/vàng, có `hitFlash`); `Drone` **`20 × 16 px`** (`4f` @ `10 Hz`, cánh quạt + mắt quét cyan additive).

### 4.5. Quy Chuẩn Công Trình Thế Giới: Rương, Trụ, Portal, Mỏ & Đạo Cụ
| Đối tượng | Module nguồn | Kích thước (`1×` px) | Trạng thái & Số frame animation bắt buộc |
|---|---|---|---|
| **Rương 6 Phẩm Chất** | `chestModels.ts` | `26 × 24 px` | 6 theme (`common..legendary`); **5 pha**: `locked` (`2f` xích khóa), `unlocked` (`2f` khóa lóe), `opening_0 → opening_1` (`0.28s` bật nắp + rung `±1 px`), `opened` (nắp ngả sau lộ khoang ánh vàng/ngọc). Gacha hỗ trợ chuỗi **"Lật kèo nâng phẩm"** |
| **Personal Stash / Gacha Altar** | `chestModels.ts` | `30 × 30 px` / `38 × 42 px` | Stash: `starter` (chỉ dẫn tân thủ) / `normal` / `open`. Gacha Altar: `normal` / `open` + `4` ngôi sao sắc độ quay |
| **Trụ Sắc Màu (9 Biome)** | `pillarModels.ts` | `32 × 48 px` | `WAYPOINT_THEMES` cho 9 `MapId`; `dormant` (`2f` nứt xám lóe yếu) / Hover `[F]` (`rimCanvas` + reticle + hạt `+` hồi máu) / `activated` (`4f` pha lê lơ lửng + mảnh quay + vương miện vàng nếu là điểm hồi sinh) |
| **Totem Đấu Trường (9 Hệ)** | `pillarModels.ts` | `22 × 30 px` | Đủ 9 nguyên tố; `unlit` (`1f` lõi ngọc màu + badge `HIT!`), `hitFlash` (`whiteCanvas`), `lit` (`4f` cột năng lượng bùng sáng) |
| **Cổng Dịch Chuyển (Portal)** | `portalModels.ts` | `36 × 28 px` (pad 2.5D + 4 trụ góc) | `locked` (`2f` dây phong ấn X đỏ) / `open` (`4f` xoáy không gian + hạt bay theo `difficultyTier`); `drawPa1PortalPlaque` sort `y + 28` nâng cấp hỗ trợ tên tiếng Việt đủ dấu |
| **Mỏ Khoáng (4 Loại, 3 Pha Hồi)** | `envInteractableModels.ts` | `28 × 26 px` | `iron_vein`, `quartz_cluster`, `amber_crystal`, `void_crystal`; `intact` (`2f` lấp lánh tinh thể + thanh HP khi đào) + **3 pha tái sinh không tàng hình**: `regen_low` (`<0.34`), `regen_mid` (`<0.68`), `regen_high` (`>=0.68`) |
| **Bia Ký (8 Bia)** | `envInteractableModels.ts` | `24 × 32 px` | `unread` (`2f` cổ ngữ vàng-tím + `!` nổi) / `read` (xanh ngọc `#44ee88`, tắt `!`) |
| **Bệ Thử Thách (4 Bệ)** | `envInteractableModels.ts` | `30 × 34 px` | `ready` (`2f` lửa chờ) / `active` (`4f` rực lửa + vòng thu hẹp) / `completed` (`#44ee88`) |
| **Đài Đổi Class / Notice Board / Tượng** | `envInteractableModels.ts`, `worldSprites.ts` | `40 × 46` / `30 × 30` / `22 × 36 px` | Class Altar: `4` ngọc đại diện 4 class + pha lê `4f`. Notice Board: `unread` (đèn chớp + `!`) / `read`. Tượng Guardian & Cột Phế Tích: `2` biến thể + `Bleached/Restored` |

---

## 5. Quy Chuẩn G5: Quái Vật, Tinh Anh, Mini-Boss & World/Dungeon Boss

Áp dụng thống nhất cho toàn bộ **23 loài hiện có trên 9 bản đồ** (`src/data/enemies.ts`, `src/assets/codixel-enemies.png`, `src/graphics/enemyAtlas.ts`) và mọi quái bổ sung ở các map mở rộng (`marsh, beach, ice_cave, volcano`).

### 5.1. Phân Cấp Kích Thước, Tỷ Lệ & Đọc Hình Theo 4 Tier
| Tier Quái / Boss | Đại diện (`src/data/enemies.ts`) | Kích thước thân vẽ (`1×`) | Khung Atlas (`w × h`) | Tỷ lệ so với Tile (`16 px`) | Đầu : Thân | Radius va chạm | Bóng chân (`w × h`) |
|---|---|---|---|---|---|---|---|
| **Tier 1 — Quái Thường Nhỏ/Nhanh** | `null_slime`, `ash_hopper`, `static_imp`, `cinder_imp`, `bleach_hound` | `14–18 × 14–20 px` | `28×26` – `34×32 px` | `0.9× – 1.25×` tile | `1 : 1.2` | `8–9 px` | `12 × 3 px` |
| **Tier 2 — Quái Trung & Tinh Anh** | `thorn_archer`, `zephyr_moth`, `prism_arachnid`, `quartz_stalker`, `amber_beetle`, `amber_crucible`, `prism_golem`, `void_wraith`, `null_knight` | `18–26 × 22–30 px` | `34×30` – `44×44 px` | `1.4× – 1.9×` tile | `1 : 1.9` | `9–11 px` | `14–16 × 3–4 px` |
| **Tier 3 — Mini-Boss / Boss Phụ** | `root_golem`, `quartz_knight`, `amber_warrior`, `void_gatekeeper`, `chrono_arbiter` | `28–36 × 34–40 px` | `46×44` – `52×50 px` | `2.1× – 2.5×` tile *(~1.45× Hero)* | `1 : 2.2` | `13–14 px` | `20–22 × 4 px` |
| **Tier 4 — Boss Vùng & World Boss** | `boss_xing_warden`, `boss_blight_root`, `boss_gilded_null`, `boss_the_eraser` | `36–46 × 42–50 px` | `54×52` – `64×62 px` | `2.6× – 3.1×` tile *(~1.9× Hero)* | `1 : 2.5` | `16–18 px` | `24–28 × 5 px` |

- **Tách nền tuyệt đối trên Mobile:** Mọi quái giữ viền selout tối `#100c18` bọc ngoài cùng `1 px` rim highlight ở góc trên-trái; quái bay (`floating: true`) giữ nhún `±2.5 px @ 4.8 Hz` và thu nhỏ bóng đất theo độ cao.

### 5.2. Bộ Trạng Thái Animation Bắt Buộc Cho Quái & Boss
| Nhóm | Hướng bắt buộc | Trạng thái & Frame chuẩn (G5 Upgrade) | Yêu cầu chi tiết |
|---|---|---|---|
| **Quái Thường (Tier 1–2)** | Đủ **4 hướng** (`front, back, left, right`) | `walk/idle` (`3f` chu kỳ `[0,1,0,2]` @ `5–7.5 FPS`) + **`:atk` nâng từ `1f` lên `2f` (`Ant + Act+Smear`)** + biến thể `:slam`/`:roll` | Thêm **Danger Glint** ngôi sao 4 cánh đỏ-vàng `4×4 px` ở mắt/vũ khí trong `0.02 < u < 0.28` của đòn đánh; Hit Flash `2f` trắng + `3–4f` tint hệ |
| **Tinh Anh & Chủ Trại (`v3.8`)** | Đủ **4 hướng** | Như Quái Thường + **`counterWindup`** (`1–2f` co thế phản đòn + dấu `!` đỏ-vàng tại `topY - 19`) + **`guard`** (khiên lục giác) + **`stun/vuln`** (sao choáng/kiếm phá giáp) | Phải phân biệt bằng mắt thường trạng thái *Đang gồng phản đòn* (`PARRY BREAK!` bởi Tụ Lực / `SKILL BREAK!` bởi `[E]`) và trạng thái *Lộ Điểm Yếu `2.4s`* |
| **Mini-Boss & Boss Vùng / World Boss (Tier 3–4)** | Đủ **4 hướng** | Đủ **7 nhóm trạng thái**: `idle/hover`, `move`, **`boss_intro`** (`6–8f` / `750–1000 ms`), **`telegraph + signature`** (`6–8f`, 40% Ant · 20% Act+Smear · 40% Rec), **`phase_shift`** (`6f` / `850–1100 ms`), `guard_break / stun`, **`death / disintegrate`** | Cấm chỉ scale phóng to đơn thuần khi xuất hiện (`spawnAnimTime`) hay đổi màu thụ động khi chuyển pha; mỗi pha chuyển phải có xung đẩy an toàn & bật aura pha mới rõ ràng |

### 5.3. Chuẩn Hiển Thị Trạng Thái, HP / Giáp Trắng & Telegraph Trên Địch
- **Cụm chỉ số đầu địch (`src/game.ts`):**
  - `LV.x` raster pixel sắc nét; Pip nguyên tố bám trên đầu (`topY - 11`); Thanh **Giáp Trắng `bleachShield` (`14 × 1 px`, trắng `#f8fafc` viền `#100c18`)** đặt ngay trên **Thanh HP (`14 × 1 px`, đỏ/lục)**; Boss Vùng / World Boss đồng thời có Boss Bar cố định vùng trên HUD.
- **Chuẩn Telegraph 3 Kênh (Chống mù màu — Colorblind-Safe):**
  1. *Hình học sàn:* Đĩa/nón/tia laser/vùng an toàn xanh lục (`#44ee88`) sắc nét `1 px`.
  2. *Tiến độ lấp đầy + Chớp trắng khóa đòn:* Fill từ tâm/đầu ra mép, **80–160 ms cuối nháy trắng `#ffffff` `2f` trước khi nổ sát thương**.
  3. *Dấu hiệu trên thân + Âm thanh:* `Danger Glint` / `!` + `sfx.playBossSkill("telegraph")`.
  *(Chi tiết thông số `ms` từng Tier từ `320 ms` đến `1450 ms` xem tại `docs/DESIGN_RESEARCH.md §6` và `docs/VFX_STYLE.md`).*

---

## 6. Quy Chuẩn G6: Icon Vật Phẩm, Khung Phẩm Chất, Loot Rơi & Lò Rèn

### 6.1. Chuẩn Hóa Độ Phân Giải Icon & Silhouette (`codixel-icons` / `core16-items`)
Kiểm kê G0 chỉ rõ `110` item dùng `24×24` (`codixel-icons.png`), `22` item dùng `48×48` (`core16-items.png`), nhưng còn **`19` item fallback về ma trận `16×16` thô (`ICON_MATRICES`)**: `pot_coating`, `charm_undying`, `8` `mat_pigment_*`, `4` nguyên liệu boss (`mat_warden_crest`, `mat_crystal_heart`, `mat_amber_fang`, `mat_origin_star`) và `5` phụ kiện (`acc_amulet_wind`, `acc_grimoire_arcane`, `acc_disc_spectrum`, `acc_wind_feather`, `acc_chroma_heart`).

- **Quy chuẩn bắt buộc cho G6:**
  1. **Xóa sạch chênh lệch `16×16`:** Nâng cấp toàn bộ **19 item fallback** lên tối thiểu **`24 × 24 px`** trong `src/assets/codixel-icons.png` (riêng `4` nguyên liệu Boss & phụ kiện đỉnh cao có thể cấp **`48 × 48 px`** trong `core16-items.png`), không để bất kỳ item nào trong `ITEMS` (`151+` món) thiếu `spriteKey`.
  2. **Nguyên lý Silhouette Soul Knight ở kích thước nhỏ:**
     - Vũ khí cầm tay đặt chéo góc `45°` (cán ở góc dưới-trái, mũi hướng lên trên-phải `[-1,-1]` đón sáng), giữ khe tách chi tiết đặc trưng (lưỡi kiếm rộng / ngạnh kích / đầu ngọc trượng / hai mũi dao / nòng súng) tối thiểu **`4 px`** ở tỷ lệ `1×`.
     - Toàn bộ icon có viền selout `#100c18` khép kín `1 px`, tránh pixel thừa `1 px` lồi (nubs) và `1 px` lỗ hổng (pinholes).

### 6.2. Khung Phẩm Chất, UI Aura `20 FPS`, Loot Rơi & Lò Rèn
- **Khung Slot Vật Phẩm (`Inventory`, `Merchant`, `Stash`, `HUD Hotbar`):**
  - Viền trong `2 px` theo 6 màu Rarity ([Mục 2.3A](#a-6-phẩm-chất-trang-bị--vật-phẩm-rarity_info--srcdataitemsts)), góc trên-trái gắn badge Tier (`T1–T5`), góc dưới-phải gắn badge cường hóa (`+1..+10`).
  - Hiệu ứng động `<canvas data-icon-def>` (`src/vfx/uiRarityFx.ts`) chạy ở **`~20 FPS`** (`50 ms` step): quét lóe chéo cho `+4/+5` & `rare`, hạt xoay cho `epic/cursed`, hoa thị 4 cánh + viền lăng kính cho `legendary / +8..+10` (dừng animation khi bật `VFX: Tắt` hoặc `prefers-reduced-motion`).
- **Quỹ Đạo Vật Phẩm Rơi Đất (Stardew + MU Online):**
  - Nảy vật lý parabol (`v = 28–70 px/s`, `vz = 85–135 px/s`, `g = 340 px/s²`, hệ số nảy `0.42` `2` nhịp) kèm **bóng đất `6 × 2 px` cố định trên sàn**.
  - Cột sáng `lootBeam` phân tầng `12 px → 54 px` theo Rarity; khi vào tầm nam châm (`44 px` trang bị, `58 px` vàng/nguyên liệu) tăng tốc mượt `145–260 px/s` rồi nổ `collect-burst` thu gọn.
- **Lò Rèn Ma Trận (`ForgeModal`):**
  - Rèn cường hóa `1.25s`: 4 tia rune hội tụ vào búa/đá tâm → `0.15s` flash trắng → thành công nổ `forge-sparks` + nảy số `+N`; thất bại rạn nhẹ mặt kính tím + làm sáng thanh **Pity** vàng.
  - Hiến tế Lò Rèn Vận Mệnh (`3` món + `150G`): hiển thị trước dải màu tỷ lệ Rarity kết quả rõ ràng.

---

## 7. Quy Chuẩn G8: Map Tile, Prop, Hazard, Thời Tiết & Chuyển Cảnh

### 7.1. Hệ Thống Tilemap Dual-Grid 15 Mảnh & Tối Ưu Bộ Nhớ
- **Lưới & Autotile (`src/graphics/tileRenderer.ts`, `worldSprites.ts`, `pixelCraft.ts`):**
  - Mỗi biome có `4` biến thể nền đất `16×16` (`groundVariants[4]`) chuyển êm không hạt nhiễu, **15-piece Dual-Grid Autotile** (`64×64` atlas dịch `-8, -8 px`) cho ranh giới `Bleached ↔ Restored`, đường lát đá, nước động (`4` frame @ `2.5 Hz`) và dung nham (`4` frame @ `2 Hz`).
  - Cầu gỗ ngang/dọc (`bridgeH/bridgeV`) cho nước/dung nham chảy liền mạch bên dưới; tường thành 3/4 (`wallTop / wallVert / wallFront`) kèm **bóng đổ cạnh nam `4 px`**.
- **Tối ưu khởi tạo (khắc phục G0):** Hiện `sprites.init()` pre-bake một lúc `18` bộ `RichTileSet` (`~900` canvas / `805 ms` boot). G8 giữ nguyên chất lượng pixel nhưng cho phép **pre-bake ưu tiên `town + currentMap` lúc boot** và lazy-bake các expansion map khác khi cần (hoặc lúc `mapLoadingTimer` `200–450 ms`) để giảm thời gian khởi động trên Mobile.

### 7.2. Props Môi Trường, Ánh Sáng Bản Đồ & Nâng Cấp Hazard Mặt Sàn
- **Props (`worldSprites.ts`):** Cây (`~36 × 44 px`, `2` mẫu/biome), Đá/Tinh thể (`~24 × 22 px`), Cột Phế Tích & Tượng (`22 × 36 px`), Nhà Thị Trấn (`64 × 58 px` — `elderHouse`, `forgeHouse`, `shopHouse`). Tán cây/bụi cỏ trong vùng `Restored` có thể rung nhẹ `±1 px` theo gió (`1.8 Hz`) hoặc khi Hero lướt qua.
- **Ánh sáng môi trường & Bản đồ (`lightCanvas` theo Quần xã):**
  - Toàn bộ điểm sáng tĩnh trên bản đồ (đèn lồng thị trấn, lò rèn Kael, tinh thể Trụ Sắc Màu, mạch hổ phách, dung nham núi lửa, vòng pad Portal) dùng lớp `lightCanvas` riêng với cường độ `alpha 0.35–0.65` ở vùng `Restored`, tự động **tắt/hạ về 0** khi ô lưới ở trạng thái `Bleached` (`!restored`).
  - Các màn tối (`quartz`, `amber`, `ruins`, `ice_cave`, `volcano`) giữ nền đất tối vừa phải (`L = 18–38%`) để ánh sáng cộng tính `lighter` của pha lê/lửa tạo độ sâu 2.5D mà không làm mờ silhouette nhân vật; ở mức VFX `Thấp`/`Tắt` tắt bước vẽ `lighter` để giảm GPU fillrate trên Mobile.
- **Nâng cấp Hazard sàn (`src/game.ts:3675-3698`):** Bắt buộc thay thế toàn bộ vũng độc/lửa/dung nham/bẫy hiện đang vẽ bằng `ctx.fillRect()` thô + chấm `2×2` sang **tile/sprite hazard `16×16` / `24×24` gồm `2–4` frame có viền đọc rõ hình dạng và độ nguy hiểm** (giảm hàng trăm lệnh `fillRect` dư thừa mỗi frame).

### 7.3. Thời Tiết & Hạt Môi Trường Nhẹ Theo 9 Biome
Bổ sung hệ thống hạt thời tiết mặt phẳng màn hình `480×270` **chỉ kích hoạt tại vùng `Restored`** (tắt hoàn toàn tại `Bleached`, tiết giảm `50%` ở mức *Vừa*, `20%` ở mức *Thấp*, `0%` ở mức *Tắt* và `prefers-reduced-motion`):

| Quần xã | Hạt môi trường đặc trưng (`1×1` – `2×2 px`) | Mật độ tối đa trên màn hình (`480×270`, mức Cao) |
|---|---|---|
| `town` | Cánh hoa/lá sáng rơi chéo chậm + `3–5` đốm bụi nắng nhẹ | `10` hạt |
| `meadow` | Phấn hoa vàng `#ffdd55` & lá non `#70f0b4` bay ngang theo gió | `14` hạt |
| `quartz` | Tia lóe khúc xạ `#8efcff` nhấp nháy ngắn (`1–2f`) quanh mỏm đá | `10` tia |
| `amber` | Tàn lửa hổ phách `#ffb347` bay từ dưới lên chậm | `14` hạt |
| `ruins` | Vệt pixel glitch ngắn `#ff6688 / #78f9ff` (`3×1 px`) loé tắt | `8` vệt |
| `marsh` | Bào tử xanh lục `#45a08a` trôi ngang + dải sương mảnh bán trong suốt | `12` hạt + `2` dải sương |
| `beach` | Bọt biển trắng `#f0feff` dọc mép sóng + ánh nắng lấp lánh trên nước | `12` đốm |
| `ice_cave` | Bông tuyết `1×1` / `2×2` rơi chậm dọc chéo `#e8fbff` | `18` hạt |
| `volcano` | Tro tàn xám-cam bay lên + đốm nham `#ff6347` | `16` hạt |

### 7.4. Chuyển Cảnh Map / Dungeon (`mapLoadingTimer = 0.65s`)
Thay khối chữ nhật tối + `ctx.font = "monospace"` tại `src/game.ts:4914` bằng chuỗi chuyển cảnh **3 pha `650 ms`**:
1. **`0 – 200 ms` (Đóng cổng):** Khóa input an toàn; chạy **Iris/Diamond Pixel Wipe** từ mép màn hình thu gọn về tâm nhân vật (nền `#080a16`), phát cổng âm thanh.
2. **`200 – 450 ms` (Nạp & Plaque):** Hoán đổi `WorldMap`, warm-up atlas vùng đích; hiển thị **Plaque tên Map 2 tầng** (dùng font Pixel + Sans đủ **100% dấu tiếng Việt**, huy hiệu `LV Khuyến Nghị` & badge `KHU AN TOÀN` / `NGUY HIỂM`).
3. **`450 – 650 ms` (Mở cổng):** Wipe mở ra từ tâm Waypoint/Portal đích + `portal-void` nhẹ dưới chân + `0.8s` `invuln` bảo vệ spawn. *(Khi bật `prefers-reduced-motion` hoặc `VFX: Tắt`, thay Iris Wipe bằng **Crossfade tĩnh `200 ms`** để chống chóng mặt).*

---

## 8. Bảng Định Nghĩa 3 Phương Án Phong Cách (Checkpoint #1)

Tại **Checkpoint #1 (cuối Phase G1–G2)**, đội ngũ và người dùng sẽ duyệt 3 mockup chuẩn hóa cùng bố cục 4 vùng tại `docs/media/g1-style-options/pa-{a,b,c}-mockup.png` để chọn hướng thẩm mỹ cuối cùng cho `G3 → G9`:

| Tiêu chí kỹ thuật & thẩm mỹ | **PA-A: Chroma Sculpted 16-Bit+** *(Sea of Stars × Eastward · Kế thừa PA1)* | **PA-B: Hyper-Neon Prism Arcade** *(Hyper Light Drifter × Soul Knight)* | **PA-C: Mythic Dark-Fantasy Relic** *(MU Online × Dead Cells)* |
|---|---|---|---|
| **Triết lý ánh sáng & Dải màu** | Ramp 5 nấc dịch ấm-lạnh hài hòa (tối tím chàm `245°`, sáng vàng kem `54°`), ánh sáng cộng tính ấm dịu | Nền trầm tối sâu `L=14–32%` để đẩy rực **neon prism** (`#2ef2ff / #ff2e63 / #ffee44`), nhấn mạnh vệt hình học gãy gọn & bloom mạnh | Tương phản bóng sâu kiểu hầm ngục cổ (`#0b0914`), kim khí bóng gắt + hào quang vàng/đỏ/tím rực kiểu MU Online |
| **Viền & Bề mặt Pixel** | `Rim light` góc `[-1,-1]` + `selout` mềm `#141024`, dither Bayer `4×4` mảnh trên đá/cỏ | Viền sắc độ cao + lóe cạnh neon cyan/magenta khi tấn công, mặt nền tối phẳng ít nhiễu | Viền mực tím đen `#100c18` đậm nét khối, giáp/đá nhiều vết khắc & đinh tán sáng gắt |
| **Khung UI & Typography G3** | Khung gỗ–đồng–lam vát cạnh 16-bit ấm áp, nền `#151424`, tương phản chữ `WCAG AAA` êm mắt lâu dài | Khung viền kép tối gắt `#0a0914` + góc cắt cyan/hồng laser, HUD cực gọn tối đa vùng chơi | Khung đá chạm khắc cổ điển viền vàng ròng / bạc xỉn, thanh HP/Boss bar uy nghi |
| **Thể hiện `Bleached ↔ Restored`** | Đối lập **"Tro lạnh ↔ Sức sống JRPG rực rỡ"**, thị trấn & đồng cỏ thân thiện, ấm áp | Đối lập **"Xám chết ↔ Mạch Neon Lăng Kính"**, cực ấn tượng ở màn endgame/công nghệ | Đối lập **"Phế tích u ám ↔ Thánh quang & Lửa rèn"**, giàu tính sử thi |
| **Độ đọc trên Mobile (`480×270`)** | **9.0 / 10** — Cân bằng nền–nhân vật–chữ, ít lóa mắt khi cày lâu | **9.5 / 10** — Đạn, Telegraph & combo tách nền tức thì dù thu nhỏ | **7.5 / 10** — Phải kiểm soát chặt nền tối ở hang/rừng để không chìm mob |
| **Tương thích 5 PR PA1 đã có** | **100% Liền mạch** (`npcModels`, `chestModels`, `pillarModels`, `portalModels`, `envInteractableModels` đều đang theo PA1) | **~70%** — Cần tối nền vật thể tĩnh & tăng biên neon additive ở G3–G6 | **~65%** — Cần hạ sáng ramp gỗ/cỏ ở Town & Meadow sang tông trầm cổ |
| **Chi phí CPU & Bundle (`gzip`)** | Nhẹ nhất (`+8–15 KB`), ít phụ thuộc `lighter` toàn màn hình | Trung bình (`+12–20 KB`), phụ thuộc `lighter` & dư ảnh nhiều hơn | Trung bình–Cao (`+15–22 KB`), nhiều hạt aura/kim loại cho gear cấp cao |
| **Rủi ro chính** | Có thể hơi hiền ở `ruins`, `volcano`, `boss_the_eraser` nếu thiếu điểm nhấn sắc | Có thể hơi lạnh/gắt ở `town` & `meadow` vốn mang không khí làng khởi nguyên | `meadow` / `beach` dễ bị tối sầm, giảm độ tươi sáng ngoài trời |

> **Khuyến nghị tổng hợp tại Checkpoint #1:** Chọn **`PA-A (Chroma Sculpted 16-Bit+)`** làm ngôn ngữ **xương sống** cho toàn thế giới, 4 Class, NPC, Town & UI nền ấm áp (bảo toàn 100% thành quả 5 PR PA1), **kết hợp chọn lọc độ sắc nét Telegraph/VFX & vùng `ruins` từ `PA-B`** và **hệ thống hào quang cường hóa `+5..+10` / Set / Boss từ `PA-C`**.

---

## 9. Ngân Sách Hiệu Năng Mobile/Máy Yếu & Tiêu Chí Nghiệm Thu (`G2–G9`)

### 9.1. Mốc Baseline G0 & Nút Cổ Chai Cần Giải Quyết
Kết quả đo từ harness headless Node trên `feat/g0-asset-inventory` (`f4935af`):
- **Boot & Memory:** `804.94 ms`, tạo `926` canvas (`17.94 MB` offscreen).
- **Origin Town Tĩnh:** `0.4747 ms/frame` (`1,017.5 drawImage`, `1,330.4 fillRect`, `15.1 lighter`) → **351.1 FPS** ở CPU chậm `6×` (**Đạt**).
- **Ash Meadow Giao Tranh:** Mean `0.9483 ms/frame` (**175.7 FPS** @ `6×`), nhưng **Max Spike `57.17 ms`** (tạo `+156` canvas lazy-bake khi hero tung chiêu mới) → **Giật khựng rõ trên mobile**.
- **Stress Test (`20+` quái + đa nguyên tố VFX):** **`7.7061 ms/frame`** (P95 `29.51 ms`, Max `67.87 ms`, **`2,733 fillRect`**, `73 lighter`, `216 save/restore`) → **`32.4 FPS` @ `4× CPU` và `21.6 FPS` @ `6× CPU` (FAIL 30/60 FPS)**.

### 9.2. Ngân Sách Hiệu Năng Cứng & Quy Định Chất Lượng (G2 → G9)
| Chỉ số mục tiêu | Baseline G0 (`Stress`) | Mục tiêu `G9` (Node `1×`) | Mục tiêu `6× CPU` (Mobile yếu) | Biện pháp kỹ thuật bắt buộc |
|---|---|---|---|---|
| **Boot / Map Pre-Bake** | `805 ms` (`18` TileSet) | `<= 450 ms` | `<= 1,800 ms` | Bake trước `town + currentMap`; lazy-bake map phụ khi chuyển cổng |
| **Town / Combat Vừa (Mean)** | `0.47–0.95 ms` | `<= 0.90 ms` | **`<= 6.0 ms` (>= 60 FPS)** | Giữ `0` allocation trên vòng lặp `_render()` |
| **Combat Vừa Max Spike** | `57.17 ms` | **`<= 4.0 ms`** | **`<= 16.67 ms`** | **Pre-warm các đòn LMB/Dash/Skill chính lúc chọn Class**; tối ưu bake `2` canvas chính (`color/light`) và tách `white/bleached` dùng chung hoặc bake lười theo ngưỡng |
| **Stress `20+` Quái (Mean / P95)** | `7.71 / 29.51 ms` | **`<= 2.50 / 4.50 ms`** | **`<= 15–24 ms` (giữ >= 30–60 FPS)** | **Giảm `fillRect/frame` từ `2,733` xuống `<= 600`** (thay hazard `fillRect` bằng sprite atlas, batch thanh máu/hạt, giới hạn pixel `frameBack/frameFront` theo tier) |
| **Hòa trộn `lighter` & `save/restore`** | `73` / `216` mỗi frame | `<= 24` / `<= 80` (mức Vừa) | Tắt `lighter` ở mức Thấp/Tắt | Gom batch các drawImage cùng chế độ `lighter` liên tiếp |
| **4 Mức Chất Lượng VFX & Trợ Năng** | Chưa có | `Cao / Vừa / Thấp / Tắt` | Mặc định `Vừa` trên Mobile | Giới hạn `MAX_LIVE_FX` (`26 → 16 → 8 → 4`), `MAX_POOLED_FX` (`200 → 120 → 64 → 32`), `MAX_DOTS` (`180 → 90 → 32 → 0`), giảm VFX đồng đội Co-op `60%–80%`, hỗ trợ `prefers-reduced-motion` |
| **Ngân sách Bundle & Asset** | `950.16 KiB` gzip (`dist/`) | Dọn dead code trước khi thêm | Tăng ròng cả chiến dịch kiểm soát chặt | Xóa `codixel-paperdoll.png` (`4.1 KB`), giữ ưu tiên procedural code (`pixelCraft` + `pixelfx`), tuyệt đối không nhét PNG thô hàng MB hay thư viện 3D |

### 9.3. Checklist Nghiệm Thu Bắt Buộc Khi Kết Thúc Mỗi Phase (`G3 → G9`)
1. `npm run typecheck`, `npm test`, `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs` **100% PASS**.
2. Kiểm tra trực quan bằng ảnh chụp thật trên `480×270` (`1×` / `4× nearest-neighbor`):
   - **Tiếng Việt:** Không mất dấu, không nhảy font lẫn lộn ở chuỗi `ư, ơ, ễ, ặ, ữ, ợ, ẫ, ệ, đ/Đ` và chữ canvas `"GỤC"`.
   - **Tương phản & Mobile:** Không còn rule `< 11 px` hay màu dưới `4.5:1`; vùng chạm Mobile `>= 44 × 44 px`.
   - **Animation & Hitbox:** Đầy đủ trạng thái đã định nghĩa (`sprint`, `hurt`, `downed/death`, `revive`, `sit/rest`, `:atk 2f`, `boss_intro`, `phase_shift`, 3 pha mỏ); tâm `(tx*16+8, ty*16+8)` và `INTERACT_RANGE = 32 px` giữ nguyên `0 px` sai lệch.
3. Chạy lại profiler Node `PixTelOpenWorldGame.step() + _render()` trên 3 kịch bản (`Town`, `Ash Meadow`, `Stress 20+`) xác nhận đạt ngưỡng ngân sách tại [Mục 9.2](#92-ngân-sách-hiệu-năng-cứng--quy-định-chất-lượng-g2--g9) và `0` lỗi console khi chạy live trên trình duyệt.
