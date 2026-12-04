# PIXTEL — Nghiên Cứu Nguyên Lý Thiết Kế, Game Feel & Quy Chuẩn Định Lượng (`docs/DESIGN_RESEARCH.md`)

> **Phạm vi & Nguyên tắc bản quyền (Phase G1 — Design Research):**
> - Tài liệu này tổng hợp **nguyên lý thiết kế thị giác, tỷ lệ đọc hình, game feel và UX** từ 7 tựa game tham chiếu cho **PixTel** (`480 × 270`, `TILE_SIZE = 16 px`, góc nhìn 3/4 top-down, `imageSmoothingEnabled = false`).
> - **Tuyệt đối không** sao chép, trích xuất (rip), đồ lại pixel (trace) hay tái sử dụng bất kỳ sprite, font độc quyền, shader hay âm thanh bản quyền nào từ các game tham chiếu. Mọi tài sản trong PixTel được tự dựng mới 100% bằng pipeline procedural (`pixelCraft.ts`, `pixelfx/core/`, `codixel`) hoặc tham khảo từ nguồn CC0 1.0 / MIT / SIL OFL 1.1 được kiểm chứng trong [docs/credits/g1-sources.md](./credits/g1-sources.md).
> - Tham chiếu nền tảng kỹ thuật hiện hữu: [docs/ART_STYLE.md](./ART_STYLE.md), [src/data/elements.ts](../src/data/elements.ts), [src/data/items.ts](../src/data/items.ts), [src/data/equipments.ts](../src/data/equipments.ts), [src/data/classes.ts](../src/data/classes.ts), [src/data/enemies.ts](../src/data/enemies.ts), [src/data/maps.ts](../src/data/maps.ts), [src/data/worldConfig.ts](../src/data/worldConfig.ts).

---

## 1. Phân Tích Chuyên Sâu 7 Tựa Game Tham Chiếu → Nguyên Lý Áp Dụng Cho PixTel

| Tựa game | Trụ cột học hỏi cốt lõi | Vấn đề hiện tại trong PixTel cần giải quyết | Nguyên lý kỹ thuật chuyển hóa cho PixTel (`480×270`) |
|---|---|---|---|
| **MU Online** | Phân tầng hình khối giáp/vũ khí theo Tier; ánh sáng cường hóa leo thang; hào quang Set; cột sáng & âm hiệu loot rơi | Trang bị Tier 1–5 và mức cường hóa `+0..+10` hiện mới đổi nhẹ màu & glow chung từ `+5`; item rơi dưới đất cần phân tầng kịch tính hơn khi drop đồ hiếm/ẩn | Chuẩn hóa 5 nấc hình khối (silhouette từ gãy gọn T1 → vai giáp/áo choàng/cánh/mũ miện T4–T5); phân 5 ngưỡng phát sáng cường hóa (`+0`, `+1..+3`, `+4..+5`, `+6..+7`, `+8..+9`, `+10`) tương ứng nấc `+3/+5/+7/+9/+13` của MU; Set Bonus `3/4 món` (`2/3` Core, `2/4` & `4/4` Biome) có vòng xoay dưới chân rõ hệ; cột sáng `lootBeam` + chiptune drop riêng theo Rarity |
| **Soul Knight** | Đọc hình (silhouette) tức thì ở màn hình nhỏ/Mobile; phân biệt vũ khí ngay bằng mắt; Twin-Stick gọn gàng | Trên điện thoại màn hình ngang (`480×270` zoom nhỏ), mob bầy đàn & nhiều tia đạn dễ rối mắt; vũ khí mới đôi lúc nhìn giống nhau khi thu nhỏ | Tỉ lệ đầu-thân cô đọng (`~1:1.6–1:2.1`), vùng tối nền xung quanh nhân vật/quái có viền selout tách nền; mỗi nhóm vũ khí (`sword/halberd/staff/dagger/gun/cannon`) giữ góc cầm & đầu mũi đặc trưng ≥ 4 px ở `1×`; cụm nút Mobile giữ vùng chạm tối thiểu `44–56 px`, có khung khóa mục tiêu Auto-Aim vàng rõ nét |
| **Sea of Stars** | Ánh sáng 2.5D top-down; dải màu dịch pha ấm-lạnh (`hue-shifted ramp`); nước/cỏ/lá động; pose sống động | Mặt đất và nước/lá ở nhiều vùng còn tĩnh hoặc chuyển sắc đơn điệu; khoảng chuyển giữa vùng Vô Sắc ↔ Khôi Phục chưa tạo cảm giác "thở" | Cố định hướng sáng trên-trái `[-1, -1]`; ramp 4–5 nấc dịch về tím/lam ở shadow (`225–255°`) và vàng kem ở highlight (`48–62°`); gợn sóng bờ nước `2–3 Hz`, rung lá cỏ khi hero đi qua, đốm sáng đom đóm theo biome; idle hero/NPC có nhịp thở `0.5–1 px` lệch pha thân–tay–áo choàng |
| **Hyper Light Drifter** | Tương phản sắc độ neon/lăng kính trên nền phế tích trầm; dư ảnh (afterimage) khi lướt/chém; báo hiệu hình học sắc nét | PixTel có cơ chế lõi **Thế Giới Vô Sắc ↔ Khôi Phục**, nhưng độ tách lớp giữa nền xám/trầm với đòn đánh, đạn & telegraph đôi lúc chưa sắc | Khống chế độ bão hòa nền (`Saturation <= 38%` ở Vô Sắc, `<= 62%` ở mặt đất Khôi Phục) để dành dải `85–100%` cho nhân vật, đòn đánh & 9 nguyên tố; Dash/Phantom Clone dùng `2–3` dư ảnh giảm alpha bước bậc (`0.42 → 0.22 → 0.10`) tint cyan/magenta; telegraph dùng nét `1 px` hình học gãy gọn + flash trắng trước snap |
| **Dead Cells** | Nhịp chiến đấu & trọng lực đòn đánh: Anticipation → Active + Smear (`1–2f`) → Follow-through; Hitstop, Shake, Hit Flash, số sát thương | Hiện tại nhiều đòn LMB/Skill chỉ kéo 1 chuỗi `attackProgress` chưa tách rõ frame lấy đà/vệt chém `1–2f` smear; hitstop chỉ bật rải rác ở vài hàm (`0.025–0.08s`) | Mọi đòn cận chiến/nặng chia tỷ lệ **20–25% Anticipation / 15–20% Active (kèm Smear quét rộng 1–2f) / 55–60% Follow-through**; áp squash & stretch bảo toàn diện tích (`sX * sY ≈ 1`); chuẩn hóa bảng Hitstop (`25–95 ms`), Screen Shake tắt dần hàm mũ/tuyến tính và Hit Flash `1–2f` trắng/màu nguyên tố |
| **Eastward** | Khung UI pixel 16-bit ấm áp, chân dung hội thoại biểu cảm, micro-animation NPC & chi tiết kể chuyện thị trấn | Một số panel/bảng hiện dùng CSS viền đơn lạnh; NPC ngoài hội thoại còn ít biểu cảm tình huống; chữ UI pixel toàn bộ gây mỏi mắt khi đọc lore dài | Khung modal dùng viền kép đinh tán/rãnh vát `2px` pixel crisp (không blur), nền tối ấm `#151424–#1d1c30`; portrait `68×68` có ít nhất `2` biểu cảm (`bình thường / nhấn mạnh`); NPC có hành động nhỏ theo nghề (Kael đập búa có tia lửa định kỳ, Elian gõ trượng, Mira kiểm sổ); tách rõ font Pixel tiêu đề + Sans thân văn bản |
| **Stardew Valley** | UX túi đồ/rương/shop rõ ràng; vật phẩm rơi bật nảy + hút nam châm; chu kỳ mỏ khoáng 3 pha; phân cấp chữ tiêu đề + nội dung | Túi đồ 40–80 ô & tooltip nhiều thông số dễ quá tải; chuyển động hút nam châm loot cần đường cong gia tốc mượt; chữ nhỏ `9–10 px` khó đọc | Tooltip phân cấp 4 tầng (Tên+Cấp → Chỉ số chính → Độc lạ/Set → Mô tả); loot rơi nảy 2–3 nhịp parabol (`vz`, `bounce=0.42`) rồi tăng tốc hút nam châm khi tiến gần; giữ vững 3+ pha mỏ khoáng (nguyên → nứt cạn → 3 nấc mọc mầm); cỡ chữ tối thiểu thân văn bản `>= 12–13 px` với cho phép phóng đại `100% / 112% / 125%` |

---

## 2. Quy Chuẩn Kích Thước, Tỷ Lệ & Neo Tọa Độ (`480 × 270`, `16 px` Tile)

### 2.1. Bất biến hệ tọa độ & Hitbox (Tuyệt đối bảo toàn)
- **Viewport nội bộ:** `VIEW_W = 480 px`, `VIEW_H = 270 px` (`30 × 16.875` tiles), scale nguyên/sắc nét (`image-rendering: pixelated`, `imageSmoothingEnabled = false`).
- **Tâm ô & Tầm tương tác:** Tâm thực thể tĩnh tại `(tx * 16 + 8, ty * 16 + 8)`, `INTERACT_RANGE = 32 px` (`src/world/interactables.ts`), giữ nguyên `WorldBuilding.halfW / halfH`, `WorldProp.radius`, bán kính va chạm player (`radius = 5.5 px`) và `EnemyDef.radius` (`8–18 px`).
- **Điểm neo (Pivot):** Toàn bộ nhân vật, NPC, quái, vật thể 2.5D neo theo **bottom-center (`footX, footY`)** để Y-sort chính xác với `drawList.sort((a, b) => a.y - b.y)`. Khoảng thừa canvas phía trên/hai bên chỉ dùng cho vung vũ khí, hào quang, cánh, mũ cao — **không** làm phình bán kính va chạm vật lý.

### 2.2. Bảng tỷ lệ kích thước chuẩn theo nhóm đối tượng

| Nhóm đối tượng | Tham chiếu hiện hữu trong repo | Kích thước vẽ thân chuẩn (`1×` px) | Khung canvas sprite (bao gồm vũ khí/aura) | Tỷ lệ chiều cao so với Tile (`16 px`) | Tỷ lệ Đầu : Thân | Bóng tiếp đất (`width × height`) | Điểm neo (`anchor`) |
|---|---|---|---|---|---|---|---|
| **Player Hero (4 Class)** | `pixelfxHeroModels.ts` (`rigScale: 0.62`), `heroSprites.ts` (`24×24` legacy) | `14–18 × 24–26 px` | `72 × 56 px` (`rigScale 0.62`) / `92 × 76 px` (`0.95` showcase) | `1.5× – 1.65×` tile | `1 : 1.7` (đọc rõ mũ & mặt ở `1×`) | `10–12 × 3 px` (`alpha 0.38`) | `(w/2, 46)` trên `72×56` |
| **NPC Thị Trấn (`Elian`, `Kael`, `Mira`)** | `npcModels.ts` (`rigScale: 0.62`, PR 1 PA1) | `16–20 × 25–28 px` | `40 × 40 px` (Portrait `68 × 68 px`) | `1.55× – 1.75×` tile | `1 : 1.75` | `12 × 3 px` (`alpha 0.36`) | `(20, 36)` |
| **Quái Thường (Tier A — Nhỏ/Nhanh)** | `null_slime` (`28×26`), `ash_hopper` (`32×28`), `static_imp` (`30×30`), `cinder_imp` (`32×32`) | `14–18 × 14–20 px` (`radius 8 px`) | `28×26` – `34×32 px` | `0.9× – 1.25×` tile | `1 : 1.2` (chibi/quái gọn) | `12 × 3 px` | `(w/2, h)` |
| **Quái Thường / Tinh Anh (Tier B — Trung/Giáp)** | `thorn_archer` (`34×30`), `quartz_stalker` (`34×30`), `amber_beetle` (`40×30`), `amber_crucible` (`36×38`), `null_knight` (`44×44`) | `18–26 × 22–30 px` (`radius 9–11 px`) | `34×30` – `44×44 px` | `1.4× – 1.9×` tile | `1 : 1.9` | `14–16 × 3–4 px` | `(w/2, h)` |
| **Mini-Boss / Boss Phụ (5 loài)** | `root_golem` (`46×44`), `quartz_knight` (`48×46`), `amber_warrior` (`48×46`), `void_gatekeeper` (`50×48`), `chrono_arbiter` (`48×46`) | `28–36 × 34–40 px` (`radius 13–14 px`) | `46×44` – `52×50 px` | `2.1× – 2.5×` tile (cao gấp ~1.45× Hero) | `1 : 2.2` | `20–22 × 4 px` | `(w/2, h)` |
| **Boss Vùng & World Boss** | `boss_xing_warden` (`54×52`), `boss_blight_root` (`56×54`), `boss_gilded_null` (`56×54`), `boss_the_eraser` (`60×58`) | `36–46 × 42–50 px` (`radius 16–18 px`) | `54×52` – `64×62 px` | `2.6× – 3.1×` tile (cao gấp ~1.9× Hero) | `1 : 2.5` (uy nghi, áp đảo) | `24–28 × 5 px` | `(w/2, h)` |
| **Summons (Turret / Drone)** | `npcModels.ts` (`Drone 20×16`, `Turret 24×24`) | `14–18 × 14–20 px` | `20×16` / `24×24 px` | `0.9× – 1.25×` tile | Phi nhân dạng | `8–12 × 2–3 px` | `(w/2, h-2)` |

> **Quy tắc tách lớp hình khối (Soul Knight Principle):**
> - Trên chiều cao màn hình chỉ `270 px`, Player phải luôn giữ khoảng trống tương phản (`1 px` viền selout tối `#100c18–#181426` + `1 px` rim highlight góc `[-1,-1]`).
> - Quái bay (`floating: true`) giữ biên độ lơ lửng `±2.5 px` ở `4.8 Hz` và **thu nhỏ bóng đất theo độ cao** (`shadowW * clamp(0.5, 1, 1 - lift * 0.025)`) để người chơi không đoán nhầm vị trí hitbox chân.

---

## 3. Hệ Thống Bảng Màu Chuẩn (6 Phẩm Chất, Cường Hóa, 9 Nguyên Tố & 9 Quần Xã)

### 3.1. Bảng màu 6 Phẩm Chất (`Rarity` — khớp `RARITY_INFO` trong `src/data/items.ts`)

| Phẩm chất (`Rarity`) | Tên hiển thị | Tier gốc | Màu chuẩn (`HEX`) | Ramp 4 nấc gợi ý (Shadow → Mid → Lit → Glint) | Tỷ lệ tương phản trên `#151424` (WCAG) | Hào quang & Cột sáng rơi đất (`lootBeam` / `item-aura`) | Âm hiệu rơi (Pitch / Pattern) |
|---|---|---|---|---|---|---|---|
| `common` | Thường | T1 | `#cbd5e1` | `#3e4656 → #7a879b → #cbd5e1 → #f8fafc` | `12.22 : 1` (AAA) | Không có cột sáng vĩnh viễn (hoặc tia mảnh `12 px` mờ `0.35`, `beam-common`) | Click ngắn 1 nốt tam giác |
| `uncommon` | Hiếm Nhẹ | T2 | `#4ade80` | `#124029 → #229954 → #4ade80 → #d9ffe8` | `10.41 : 1` (AAA) | Cột sáng xanh ngọc thấp (`20 px`), đom đóm nhẹ (`beam-uncommon`) | Arpeggio 2 nốt `C5 → E5` |
| `rare` | Quý Hiếm | T3 | `#60a5fa` | `#182e5c → #2b68c4 → #60a5fa → #dff2ff` | `7.14 : 1` (AAA) | Cột sáng lam `28 px` + vòng hào quang `item-aura-rare` (`0.8×`) | Arpeggio 3 nốt `C5 → E5 → G5` |
| `epic` | Sử Thi | T4 | `#c084fc` | `#331757 → #7d3cc9 → #c084fc → #f6e8ff` | `6.87 : 1` (AA+) | Cột sáng tím `38 px` + hào quang xoay `item-aura-epic` (`0.88×`) + tia lóe chéo | Arpeggio 4 nốt + shimmer octave |
| `cursed` | Nguyền Rủa | T4 | `#f43f5e` | `#3b0816 → #a31535 → #f43f5e → #ffd4dc` | `4.94 : 1` (AA) | Cột sáng huyết ngọc `42 px` + khói `cursed-aura` + tia nhiễu đen-đỏ | Quãng giảm (tritone) + rumble trầm |
| `legendary` | Huyền Thoại | T5 | `#facc15` | `#5c3008 → #d48806 → #facc15 → #fffbe0` | `11.85 : 1` (AAA) | Cột sáng hoàng kim `54 px` + `item-aura-legendary` (`1.0×`) + chớp lóe màn hình nhẹ + ping MiniMap | Fanfare 5 nốt lăng kính + reverb chiptune |

### 3.2. Phân tầng phát sáng Cường Hóa (`+0..+10` PixTel ↔ Nguyên lý MU Online `+3/+5/+7/+9/+13`)

Trong PixTel, `ForgeModal` & `forgeSystem` cường hóa trang bị từ `+0` đến `+10` (mở dòng phụ tại `+1`, mở khóa Khảm Sắc Tố nguyên tố tại `+5`, đạt mốc Legendary UI aura tại `+8`, mốc tối đa vũ khí tại `+10`). Bảng dưới ánh xạ nguyên lý leo thang thị giác của MU Online trực tiếp vào `+0..+10` của PixTel:

| Cấp cường hóa PixTel | Tương đương nguyên lý MU Online | Độ bóng kim loại & Viền (`Paper-Doll` & `Icon`) | Quầng sáng mặt đất / Bàn tay (`lightCanvas`) | Hạt bay / Hào quang kèm theo |
|---|---|---|---|---|
| **`+0`** | `+0` (Nguyên bản) | Ramp vật liệu gốc theo Rarity; không quét ánh sáng | Không có glow cộng thêm | Không có |
| **`+1 .. +3`** | `+3` (Sáng nhẹ kim khí) | Bật **specular highlight** dọc cạnh chéo lưỡi kiếm/mũ (`+18%` độ sáng ở bậc cao nhất); viền card có 1 chấm góc | Vòng `light` cực mảnh `r = 6 px` (`alpha 0.14`) | `+1` sáng chốt đinh vàng khi mới mở dòng phụ |
| **`+4 .. +5`** | `+5` (Ánh sáng sắc độ / Khảm hệ) | **Quét sáng tuần hoàn (sheen sweep)** mỗi `2.4s` trên icon & vũ khí cầm tay; nếu đã khảm `infusedElement` thì chuyển toàn bộ cạnh sáng sang màu nguyên tố | Hào quang chân đế `12×2 px` (`#ffe066` hoặc màu nguyên tố, khớp `game.ts:4685`) + `glow` bán kính `10 px` (`alpha 0.28`) | `2` đốm tia nhỏ bay lên mỗi `0.5s` theo màu nguyên tố |
| **`+6 .. +7`** | `+7` (Rực sáng chiến binh) | Quét sáng nhanh hơn (`1.6s`), lõi vũ khí có dải trắng nóng `1 px` giữa lưỡi; icon có góc viền bậc thang phát sáng | Glow chân đế `14×2 px` + quầng `lightCanvas` bán kính `12 px` (`alpha 0.42`) | `3–4` hạt xoay nghiêng quanh vũ khí/áo |
| **`+8 .. +9`** | `+9` (Hào quang Sử Thi / Hoàng Kim) | Toàn thân giáp/vũ khí bật **rim light nóng** theo màu Rarity hoặc Huyền Thoại (`#ff9922`); kích hoạt `resolveUiAuraKind -> "legendary"` trên Tooltip/UI | Glow cộng tính `r = 14 px` (`alpha 0.56`) + nhịp thở sáng `2 Hz` | Vòng hạt quỹ đạo `2` tầng + vệt tàn sáng ngắn theo mũi vũ khí khi chạy |
| **`+10`** (hoặc `+10` Độc Lạ/Ẩn) | `+13` (Cực đỉnh Huyền Thoại) | Lõi trắng tinh khiết + dải viền cầu vồng/nguyên tố chạy dọc theo mép vũ khí; hiệu ứng cánh/áo choàng bùng sáng khi gồng Tụ Lực & `[Q]` | Hào quang chân đế kép + `lightCanvas` `r = 16 px` (`alpha 0.72`, có `0.85` peak boost) | `6` tia lăng kính + hoa thị 4 cánh chớp mỗi `1.2s` (tự động giảm xuống `2` tia ở chế độ Thấp) |

### 3.3. Bảng màu chuẩn 9 Nguyên Tố (`src/data/elements.ts`)

| Nguyên tố | Nhãn Việt | Màu lõi (`color`) | Màu sáng (`accent`) | Ramp 4 nấc đề xuất (Dark → Core → Hot → Core White) | Tương phản trên `#151424` | `hitPreset` mặc định | Ngôn ngữ hình học VFX đặc trưng |
|---|---|---|---|---|---|---|---|
| `fire` | HỎA | `#ff5533` | `#ffaa66` | `#4d0c08 → #cc2614 → #ff5533 → #ffd89b` | `5.70 : 1` (AA) | `hit-fire` | Ngọn lửa răng cưa hướng lên, tàn tro bay chéo |
| `ice` | BĂNG | `#38e8ff` | `#c8fbff` | `#0b2c4d → #1488cc → #38e8ff → #f0feff` | `12.23 : 1` (AAA) | `hit-ice` | Tinh thể lục giác/thoi nhọn góc `45°`, mảnh vỡ sắc |
| `nature` | MỘC | `#44ee88` | `#b8ffd8` | `#0b331b → #1b994b → #44ee88 → #e6fff0` | `11.95 : 1` (AAA) | `hit-poison` | Bào tử tròn nở bọt, dây leo gai zíc-zắc |
| `volt` | LÔI | `#ffee44` | `#ffffff` | `#3d3006 → #c49b0a → #ffee44 → #ffffff` | `15.18 : 1` (AAA) | `zap-hit` | Tia gấp khúc `90°/45°` 1–2px chớp tắt nhanh |
| `prism` | LĂNG KÍNH | `#ff88f2` | `#78f9ff` | `#3b114a → #c438b8 → #ff88f2 → #ffffff` | `8.69 : 1` (AAA) | `crit-gold` | Tam giác/kim cương tán sắc 3 tia Cyan-Magenta-Gold |
| `void` | HƯ KHÔNG | `#b266ff` | `#f0ccff` | `#1c0933 → #6721b8 → #b266ff → #f5e6ff` | `5.39 : 1` (AA) | `explode-plasma` | Lõi tối `#10081c` bọc vòng xoáy tím hút vào tâm |
| `chroma` | SẮC ĐỘ | `#ff66c4` | `#ffe066` | `#3d0e36 → #c42989 → #ff66c4 → #fff3b0` | `6.87 : 1` (AA+) | `crit-gold` | Sóng tròn đa sắc luân chuyển (`CHROMA_RAINBOW`) |
| `wind` | GIÓ | `#5ef2d6` | `#e0fff9` | `#0a3633 → #1aa38b → #5ef2d6 → #f2fffd` | `13.09 : 1` (AAA) | `hit-cyan` | Vòng cung xoáy hở (ribbon trail) quét rộng |
| `quake` | CHẤN ĐỘNG | `#ff9933` | `#ffe28a` | `#3d1b06 → #b85314 → #ff9933 → #fff0bd` | `8.52 : 1` (AAA) | `ground-slam` | Đường nứt đa giác tỏa tia + khối đá văng hình thang |

### 3.4. Bảng màu chuẩn 9 Bản Đồ / Quần Xã (`Bleached ↔ Restored`)

> **Quy tắc kiểm soát tương phản nền ↔ thực thể (Hyper Light Drifter + Sea of Stars Principle):**
> - **Mặt đất Bleached:** giữ độ sáng `L = 22–48%`, bão hòa `S <= 20%` (ngả tro lam lạnh `#3a3e47`–`#7c808a`), triệt tiêu đom đóm/sóng sáng.
> - **Mặt đất Restored:** giữ độ sáng `L = 18–52%`, bão hòa `S <= 62%` (riêng cát/đất sáng như `beach` `#ddc77e` không vượt `S = 68%`, luôn có `outline` bóng đổ nhân vật tối `#0b081f–#181a1f` để tách hẳn sprite khỏi nền).
> - **Điểm nhấn (Crystal / Flower / Water Rim / Lava):** mới được phép chạm `S = 80–100%`, `L = 58–85%`.

| MapId | Tên Bản Đồ | Cấp Đề Xuất | Nền đất `Bleached` (`groundA / waterA / foliageMid`) | Nền đất `Restored` (`groundA / waterA / foliageMid`) | Màu Điểm Nhấn / Portal / Trụ Sắc Màu | Vật liệu & Hạt môi trường đặc trưng |
|---|---|---|---|---|---|---|
| `town` | Thị Trấn Khởi Nguyên | SAFE (`LV 0+`) | `#585b63 / #3c434d / #4d545e` | `#6e5c4d / #1b6fa8 / #368a50` | `#5ef2ff` / `#ffe066` | Đá hoa cương ấm, lá rơi nhẹ, gợn nước quảng trường |
| `meadow` | Đồng Cỏ Xám | `LV 1–5` | `#464a52 / #38404a / #4d525c` | `#2c6e46 / #1b78b8 / #369454` | `#70f0b4` / `#ffdd55` | Cỏ xanh rêu đung đưa, phấn hoa vàng bay chậm |
| `quartz` | Rừng Thạch Anh | `LV 5–10` | `#3a3e47 / #2d3540 / #3f4754` | `#1a4d54 / #0e5a8a / #1b787d` | `#5ef2ff` / `#8efcff` | Mặt đá sẫm lạnh + lăng kính lục lam khúc xạ |
| `amber` | Hầm Mỏ Hổ Phách | `LV 10–15` | `#3d3a42 / #383540 / #4d4654` | `#3b233d / #3d226b / #a84418` | `#ffb347` / `#ffe66b` | Bazan tím trầm + mạch hổ phách cam + tàn lửa |
| `ruins` | Phế Tích Vô Sắc | `LV 15–20` | `#7c808a / #5c606b / #7d828f` | `#21194a / #16357d / #822ae6` | `#ff6688` / `#78f9ff` | Nền tro trắng bạc tương phản mạnh với nền tím sâu Restored & glitch neon |
| `marsh` | Đầm Lầy Mù Sương | `LV 6–9` | `#555e56 / #354b4a / #5b7052` | `#58764a / #245f55 / #4f873f` | `#45a08a` / `#e5c95a` | Nước bùn lục trầm, sương mù là đà, bọt khí lục |
| `beach` | Bãi Biển San Hô | `LV 3–6` | `#777369 / #4b6970 / #68765e` | `#ddc77e / #257eaf / #4f9b62` | `#64d9e8` / `#ff7fa8` | Cát vàng ấm, sóng bạc đầu `2.5 Hz`, san hô hồng |
| `ice_cave` | Hang Băng Lam | `LV 15–18` | `#586678 / #405d78 / #607c96` | `#91bad3 / #3980b1 / #639abd` | `#72bfff` / `#c4f5ff` | Sàn băng phản chiếu nhẹ, nhũ băng & tinh thể tuyết |
| `volcano` | Núi Lửa Tro Đỏ | `LV 12–14` | `#66524d / #8b5143 (lava) / #695047` | `#603c35 / #e04420 (lava) / #7a4032` | `#ff6347` / `#ffb52e` | Tro bazan sẫm + khe dung nham rực cam-vàng + muội than |

*(Chú thích: Toàn bộ mã hex `Bleached` và `Restored` khớp trực tiếp với `BIOME_CONFIGS` trong `src/data/worldConfig.ts` và `EXPANSION_MAPS` trong `src/data/maps.ts`.)*

---

## 4. Quy Chuẩn Animation, Nhịp Frame & Frame Events (Dead Cells Principle)

### 4.1. Phân bổ 3 pha động học (`Anticipation / Active + Smear / Follow-through`)
Áp dụng cho mọi đòn đánh và kỹ năng của Hero lẫn Boss (tổng cộng tính theo chu kỳ `60 FPS`, nhưng asset sprite được bake gọn `4–8` keyframes và nội suy mượt theo tiến độ `u ∈ [0, 1]`):
- **Pha 1 — Anticipation (Lấy đà): `20–25%` thời lượng đòn** (riêng đòn nặng/Boss tăng lên `30–40%`). Co người, kéo vũ khí ngược hướng đánh, `scaleX = 1.10, scaleY = 0.90` (nén lực).
- **Pha 2 — Active + Smear (Ra đòn & Vệt chém rộng): `15–22%` thời lượng đòn (tối thiểu `1–2` frame hiển thị `16–33 ms`)**. Duỗi bật người theo vector đánh (`scaleX = 0.92, scaleY = 1.12` hoặc lao tiến `3–6 px`), vẽ **vệt chém smear cung rộng `110°–160°` màu sáng lõi trắng + viền nguyên tố** nối khớp tay với điểm cuối đòn.
- **Pha 3 — Follow-through & Recovery (Thu đòn): `55–60%` thời lượng đòn**. Giữ tư thế kết thúc trong `2–3` frame đầu sau va chạm, tắt dần vệt smear, đàn hồi về `idle` (có thể **cancel** ngay sang `Dash` hoặc nhịp combo kế từ mốc `65%` của pha thu đòn để giữ cảm giác phản hồi bén như Dead Cells).

### 4.2. Bảng thông số Frame, Tốc độ & Frame Events cho mọi trạng thái

| Thực thể / Trạng thái | Hiện trạng PixTel | Số frame key chuẩn | FPS / Chu kỳ | Thời lượng (`ms`) | Phân bổ Ant / Act+Smear / Rec | Chuẩn Frame Events (`on*`) |
|---|---|---|---|---|---|---|
| **Hero: Đứng (`idle`)** | Đã có (`pixelfxHeroModels`) | `4` frame | `4–5 FPS` (lặp) | `800–1000 ms` | Nhịp thở `±0.5–1 px` + áo choàng | — |
| **Hero: Đi bộ (`walk`)** | Dùng chung `run` (`4f`) | `4` frame | `8 FPS` (lặp) | `500 ms` | Bước chân đối xứng `±1 px` | `onFootstep` tại `f1`, `f3` (`390 ms` audio gate) |
| **Hero: Chạy nhanh (`sprint`)** | **CHƯA TÁCH RIÊNG** (cần bổ sung pose nghiêng) | `6` frame (hoặc `4f` + nghiêng `12°`) | `12–14 FPS` (lặp) | `420–480 ms` | Nghiêng thân trước `10–14°`, tay vung rộng, bụi chân | `onFootstep` tại `f1, f4` (`285 ms` gate); `onVfxFrame("dirt-puff")` tại `f1, f4` |
| **Hero: Lướt (`dash`)** | Đã có (`1f` pose + `1` ghost) | `3` frame (`co → lướt → đáp`) | `18 FPS` | `180–220 ms` | `1f` co (`20%`) → `1–2f` duỗi + `2–3` ghost afterimage (`55%`) → `1f` đáp (`25%`) | `onVfxFrame("dash-trail")` tại `t=0`; `onAfterimage` mỗi `35 ms`; `onIFrameEnd` ở `85%` |
| **Hero: Đánh Combo 1 / 2 (`LMB`)** | Đã có (`6` phase nội suy) | `4–5` frame / nhịp | `18–22 FPS` | `220–340 ms` (theo Class) | `1f` Ant (`22%`) · `1–2f` Act+Smear (`18%`) · `2f` Rec (`60%`) | `onVfxFrame("slash")` ở `22%`; `onHitFrame` ở `28%` |
| **Hero: Đánh Finisher N3 / Tụ Lực** | Đã có (`heavy` + Just-Charge) | `6` frame | `16–20 FPS` | `360–440 ms` | `2f` Ant (`28%`) · `2f` Act+Smear (`20%`) · `2f` Rec (`52%`) | `onVfxFrame("charge-release")` ở `28%`; `onHitFrame` ở `34%` (Just-Charge sáng trắng-vàng) |
| **Hero: Kỹ năng Vũ khí `[E]`** | Đã có (44 entries, pose theo loại) | `6` frame | `18–20 FPS` | `340–520 ms` | `2f` Ant (`26%`) · `2f` Act+Smear (`22%`) · `2f` Rec (`52%`) | `onVfxFrame(weaponFx)` ở `26%`; `onHitFrame` ở `32%` |
| **Hero: Tuyệt kỹ Class `[Q]`** | Đã có (`cast_ult` / `spin` / `storm`) | `8` frame | `18–22 FPS` | `550–800 ms` | `2–3f` Ant tụ quang (`28%`) · `3f` Bùng nổ (`32%`) · `2f` Rec (`40%`) | `onAudioCue("ult-charge")` ở `0%`; `onVfxFrame(ultFx)` & `onHitFrame` ở `30%` |
| **Hero: Nhận đòn (`hurt`)** | **CHƯA CÓ POSE RIÊNG** (chỉ `hitFlash 0.22s`) | `2–3` frame | `20 FPS` | `180–220 ms` | `1f` bật ngửa trắng (`30%`) · `1–2f` thu lại (`70%`) | `onVfxFrame("hit-spark")` ở `0%`; tắt flash trắng sau `1–2f` (`33 ms`) |
| **Hero: Gục / Chết (`downed / death`)** | **CHƯA CÓ POSE** (chỉ chữ `"GỤC"` thiếu dấu `Ụ`) | `4` frame (`khụy → ngã → nằm thở/tan`) | `10 FPS` | `450–600 ms` (rồi giữ pose nằm) | `1f` choáng → `2f` ngã sấp/quỳ → `1f` nằm mặt đất + vòng cứu Co-op | `onVfxFrame("downed-ring")` ở `100%`; `onAudioCue("downed")` ở `30%` |
| **Hero: Hồi sinh (`revive`)** | **CHƯA CÓ ANIM** | `5` frame | `12 FPS` | `550–700 ms` | Chống tay đứng dậy kèm cột sáng `heal-burst` | `onVfxFrame("heal-burst")` ở `20%`; `onIFrameEnd` ở `100%` |
| **Hero: Ngồi nghỉ (`rest / campfire`)** | **CHƯA CÓ TRẠNG THÁI** | `2–4` frame (lặp chậm) | `2.5–3 FPS` | `1000–1200 ms` | Ngồi khoanh chân hoặc tì kiếm bên Trụ Sắc Màu đã mở, thở nhịp chậm | `onVfxFrame("heal-mote")` mỗi `900 ms` |
| **Quái Thường: Đi / Idle / Đánh** | `codixel-enemies.json` (`3+1` dir + `:atk`) | `3` walk + `1` `:atk` (đề xuất nâng lên `2` `:atk`) | `5–7.5 FPS` | `420–650 ms` | Quái thường: `30%` Ant · `20%` Act (`:atk`) · `50%` Rec | `onVfxFrame("telegraph")` ở `0%`; `onHitFrame` ở `35%` |
| **Boss: Xuất hiện (`boss_intro`)** | Mới có `spawnAnimTime` scale/poof | `6–8` frame | `14 FPS` | `750–1000 ms` | Cổng/Mặt đất nứt sáng → Boss đáp/hiện hình + gầm rung | `onAudioCue("boss_roar")` ở `45%`; `onVfxFrame("ground-slam")` ở `55%` |
| **Boss: Chuyển pha (`phase_shift`)** | Mới đổi aura/tốc độ, chưa anim riêng | `6` frame | `16 FPS` | `850–1100 ms` | Thu khiên/cuộn năng lượng (`45%`) → Nổ xung kích đẩy lùi (`20%`) → Bật aura pha mới (`35%`) | `onVfxFrame("phase-burst")` ở `50%`; `onHitFrame` (knockback an toàn) ở `52%` |
| **Boss: Đòn đặc biệt (`signature`)** | Đã có `animKind` + `boss-telegraph` | `6–8` frame | `16–20 FPS` | `700–1400 ms` | `40%` Ant + Telegraph → `20%` Act + Smear → `40%` Rec (lộ cửa sổ phản công) | `onVfxFrame("telegraph")` ở `0%`; `onAudioCue("telegraph")` ở `0%`; `onHitFrame` ở `42%` |

---

## 5. Bảng Thông Số Game Feel (`Hitstop · Screen Shake · Hit Flash · Damage Numbers`)

### 5.1. Chuẩn hóa Hitstop, Screen Shake & Hit Flash (khớp `60 FPS`, `1 frame ≈ 16.67 ms`)

> **Lưu ý Co-op:** Theo bất biến trong `src/game.ts:3048`, **Hitstop cục bộ không được đóng băng simulation phòng Co-op** (`if (!this.coop.isConnected)`), hoặc ở chế độ Co-op chỉ áp dụng **Hitstop thị giác trên thực thể mục tiêu (Micro-Freeze sprite mục tiêu `30–50 ms`)** thay vì đóng băng camera/input toàn cục để tránh lệch đồng bộ mạng.

| Tình huống va chạm | Hitstop Solo (`ms`) | Hitstop Co-op (Visual Target Freeze) | Screen Shake Biên độ (`px` trên `480×270`) | Hàm tắt dần Shake (`Decay`) | Hit Flash (Thời lượng & Màu) | Squash / Recoil mục tiêu |
|---|---|---|---|---|---|---|
| **Đòn thường LMB (Hit 1–2)** | `0–16 ms` (`0–1f`) | `0 ms` | `0.8 – 1.2 px` | Tuyến tính nhanh `24 px/s` (`~45 ms`) | `2f` (`34 ms`) trắng `#ffffff` | Dịch lùi `1 px`, `sX: 1.08, sY: 0.92` |
| **Combo Finisher (N3)** | `33 – 45 ms` (`2–3f`) | `33 ms` target-only | `2.2 – 2.8 px` | `20 px/s` (`~120 ms`) | `3f` (`50 ms`) trắng → `2f` màu hệ | Lùi `2–3 px`, `sX: 1.16, sY: 0.86` |
| **Tụ Lực (`Charge` / `Just-Charge`)** | `50 – 65 ms` (`3–4f`) | `45 ms` target-only | `3.5 – 4.8 px` | `18 px/s` (`~220 ms`) | `3f` trắng + `3f` vàng `#ffe066` | `sX: 1.22, sY: 0.82` |
| **Chí mạng (`Crit`)** | `+16 ms` cộng thêm | `+16 ms` target-only | `+1.0 px` cộng thêm | Gộp vào hàm tắt dần hiện tại | Đổi viền Hit Flash sang vàng `#ffe25a` | Kèm `crit-gold` spark |
| **Kỹ năng Vũ khí `[E]`** | `35 – 55 ms` | `35 ms` target-only | `3.0 – 4.0 px` | `18 px/s` (`~180–220 ms`) | `3–4f` trắng + tint hệ `[E]` | Theo hướng xung lực kỹ năng |
| **Tuyệt kỹ `[Q]` / Phản ứng Nguyên tố** | `55 – 80 ms` (`3–5f`) | `50 ms` target-only | `4.0 – 5.5 px` | Giảm hàm mũ `amp * e^(-12t)` (`~260 ms`) | `4f` trắng + tint màu Reaction (`elements.ts`) | Bật nảy/giật mạnh |
| **Phá Giáp Trắng / Ngắt Phản Đòn (`GUARD / PARRY BREAK`)** | `75 – 95 ms` (`4–6f`) | `60 ms` target-only | `5.0 – 6.5 px` | Giảm hàm mũ `amp * e^(-10t)` (`~320 ms`) | `5f` trắng → chớp cyan `#5ef2ff` / vàng `#ffe066` | Mục tiêu rung ngang `±1.5 px` trong `150 ms` |
| **Player bị đánh trúng** | `35 – 50 ms` | `0 ms` (chỉ flash/shake) | `3.8 – 4.5 px` | `18 px/s` (`~220 ms`) | `2f` trắng + `110 ms` đỏ nhạt + nháy I-frame `24 Hz` | Giật ngược hướng đòn |
| **Hạ Boss Vùng / World Boss** | `110 ms` (`~6–7f`) | `80 ms` target-only | `7.0 px` | Giảm mũ chậm `amp * e^(-7t)` (`~450 ms`) | `6f` trắng nhấp nháy + `disintegrate` | Sóng `ColorRestoration` bùng màu |

*(Đối chiếu code hiện tại: `src/game.ts:3260` đang dùng `shake = Math.max(0, shake - 18 * dt)` và `e.hitFlash = 0.13s` (`~8f`), đôi khi hơi dài ở đòn nhẹ gây cảm giác mờ đục. Chuẩn mới rút pha trắng đặc xuống `2–3f` (`33–50 ms`) rồi chuyển `4–5f` tint màu nguyên tố/độ sáng giảm dần để vẫn giữ tổng phản hồi ~`120 ms` mà không lấp mất hình thái quái.)*

### 5.2. Chuẩn chữ số sát thương nhảy (`Damage Numbers`)
- **Phân tầng kiểu chữ:** Dùng **PixTel Digits / Raster Pixel Bitmap** có viền tối `1 px` (`#100c18`), giữ 1–2 frame đầu màu trắng tinh `#ffffff` (`0–50 ms`) rồi chuyển màu đích để mắt bắt ngay vị trí phát sinh sát thương.
- **Kích thước & Quỹ đạo (Vật lý Dead Cells + Stardew):**
  - *Đòn thường:* Cao `5 px` (`mini`), bay lên `vy = -34 px/s`, trọng lực `+65 px/s²`, lệch ngang ngẫu nhiên `vx ∈ [-7, +7] px/s`, sống `650 ms` (nhấp nháy tắt `130 ms` cuối).
  - *Chí mạng (`Crit`) / Phản ứng:* Cao `7 px` (`big`, hoặc `1.35×` khi là Phản ứng/Guard Break), bay cao hơn `vy = -48 px/s`, rung ngang `±1 px` trong `180 ms` đầu, màu `#ffe25a` (Crit) hoặc màu Reaction/Nguyên tố, sống `850 ms`.
  - *Từ ngữ trạng thái (`GUARD BREAK!`, `SỐC NHIỆT!`, `PARRY BREAK!`, `GỤC`):* Phải dùng font có đủ **100% dấu tiếng Việt** (hoặc ký tự đã vẽ đủ dấu trên canvas, khắc phục triệt để lỗi `rasterText("GỤC", "mini")` hiện bị mất chữ `Ụ` vì `font.js` chỉ có `A–Z`).

---

## 6. Chuẩn Hóa Telegraph Báo Đòn Theo Cấp Độ Nguy Hiểm

> **Nguyên tắc mã hóa kép (Colorblind-Safe + Readability):** Mọi đòn nguy hiểm của địch không bao giờ chỉ dùng mỗi màu đỏ. Phải kết hợp đủ **3 kênh**: **(1) Hình học vùng nguy hiểm trên sàn**, **(2) Nhịp tiến độ lấp đầy từ tâm/đầu ra mép + chớp trắng `120 ms` trước snap**, **(3) Dấu hiệu đầu nhân vật (`!` / `⚔`) + tín hiệu âm thanh (`sfx.playBossSkill("telegraph")`)**.

| Cấp độ địch | Thời lượng Telegraph chuẩn (`ms`) | Hình học trên mặt đất & trên thân | Màu sắc & Quy luật chớp trước nổ | Cửa sổ phản xạ cho người chơi | Khắc chế & Interrupt (`v3.8`) |
|---|---|---|---|---|---|
| **Quái Thường** (`null_slime`, `thorn_archer`, `static_imp`...) | `320 – 480 ms` | **Thân:** Lùi nhẹ / nén squat `150 ms` + tia chớp mắt/mũi vũ khí (`Danger Glint` trắng-cam `4×4 px`). **Sàn:** Đường ngắm mảnh `1 px` nét đứt (cho quái bắn xa) hoặc vòng tròn nhỏ `r = 16–22 px` | Vàng cam `#ffaa33` viền `#100c18`; **80 ms cuối** đổi trắng `#ffffff` | Né `Dash` hoặc bước ngang khỏi đường ngắm | Đánh thường/kỹ năng gây choáng nhẹ hoặc đẩy lùi ngắt trực tiếp |
| **Tinh Anh & Chủ Trại** (`quartz_stalker`, `amber_beetle`, `null_knight`...) | `550 – 750 ms` | **Sàn:** Vòng tròn có vạch chia (`r = 26–38 px`), hình nón `60°–90°` hoặc vệt lao thẳng chữ nhật (`w = 18–24 px`). **Đầu:** Dấu `!` đỏ-vàng `6×8 px` (`counterWindupTime`) | Đỏ san hô `#ff5533` kèm đường chéo hoặc vạch đứt quay; **120 ms cuối** nháy trắng `2f` | Đọc hướng lao/nón để Dash xuyên qua hoặc dùng Tụ Lực/Skill ngắt | **Counter Windup (`v3.8`):** Bị ngắt bởi `Tụ Lực` (`PARRY BREAK!`) hoặc `[E]` (`SKILL BREAK!`) → lộ Điểm Yếu `2.4s` |
| **Mini-Boss / Boss Vùng** (`root_golem`, `boss_xing_warden`, `boss_blight_root`, `boss_gilded_null`) | `750 – 1100 ms` | **Sàn:** `boss-telegraph` vòng đôi (viền ngoài nét đứt quay + vòng trong phồng dần tới rìa), tia laser dự báo (`2 px` mảnh → chớp trắng → tia dày `8–12 px`), hoặc lưới gai/nham | Đỏ rực `#ff3044` + lõi `#ff7766` (hoặc tím `#b266ff` cho Void); **140 ms cuối** chớp trắng toàn khung + `sparkle` tâm | Đọc rõ vùng an toàn giữa các nón/lưới; đủ thời gian tích `Just-Charge` (`0.50–0.72s`) | Phá Giáp Trắng (`Bleach Shield`) bằng Phản ứng `Quá Tải` / `Chấn Động` / Tụ Lực → Choáng `2.6s`, `+38% DMG` trong `4.5s` |
| **World Boss (`The Eraser` & Đấu Trường Đa Pha)** | `1000 – 1450 ms` (Pha 2–3 giữ `900–1200 ms`) | **Đa lớp:** Kết hợp vòng Safe-Zone xanh lục `#44ee88` (khi có đòn toàn màn hình), chùm laser chéo `4–8` tia, mưa `starfall` có vòng thu nhỏ trên đất, và vệt cảnh báo chuyển pha | Viền kép đỏ `#ff3044` + chữ thập hồng/trắng `#ff88f2` đặc thù Eraser; **160 ms cuối** khóa góc + âm còi cảnh báo | Cho phép đồng đội Co-op phân tán, dùng Totem Nguyên Tố Đấu Trường đúng hệ để giải trừ khiên Pha 3 | Bắt buộc kết hợp nhịp Tụ Lực + Kỹ năng `[E]` + kích hoạt Totem nguyên tố đúng chuẩn |

---

## 7. Quy Chuẩn Chuyển Cảnh, Rương / Lò Rèn / Loot & Ngân Sách VFX Đa Người Chơi

### 7.1. Chuyển cảnh Map / Dungeon (`mapLoadingTimer` hiện tại = `0.65s`)
Hiện tại `src/game.ts:4914` đang phủ một khối đen `rgba(8,10,22,0.94)` với `ctx.font = "monospace"` trong `0.65s`. Quy chuẩn nâng cấp cho `480×270`:
1. **Pha Đóng Cổng (`0 – 200 ms`):** Khóa input di chuyển an toàn + vòng **Iris/Diamond Pixel Wipe** khép từ rìa màn hình về tâm player (hoặc hiệu ứng xoáy màu khớp màu biome đích), kèm âm thanh portal chime.
2. **Pha Giữ & Nạp (`200 – 450 ms`):** Hoán đổi `WorldMap` / `TileRenderer` / `Spawner` và **warm-up sprite atlas** của map mới ở nền đen-tím `#080a16` (0 allocation trong lúc mở ra); hiển thị **Plaque tên Map 2 tầng** (dùng font Pixel + Sans đủ dấu tiếng Việt, badge `LV Khuyến Nghị` & trạng thái `SAFE / NGUY HIỂM`).
3. **Pha Mở Cổng (`450 – 650 ms`):** Wipe mở ra từ tâm Waypoint/Portal đích kèm `portal-void` VFX nhẹ trên chân player và `0.8s` `invuln` bảo vệ spawn. *(Chế độ `prefers-reduced-motion` hoặc `VFX: Tắt` thay Iris Wipe bằng **Crossfade tĩnh `200 ms`** để tránh chóng mặt).*

### 7.2. Hiệu ứng Mở Rương, Lò Rèn & Quỹ Đạo Rơi Đồ (Stardew + MU Online)
- **Rương 6 Phẩm Chất (`26×24 px`, giữ `openedAt` transition `0.28s`):**
  1. *Chạm/Mở (`0–120 ms`):* Rương rung ngang `±1 px` (`24 Hz`) + khóa bật tung (`chest-open` sparkle).
  2. *Bật Nắp (`120–280 ms`):* `opening_0 → opening_1`, phát chùm tia theo Rarity (`common..legendary`).
  3. *Gacha "★ LẬT KÈO NÂNG PHẨM ★":* Sét xé màn hình `2f` trắng-tím, rung `3.5 px`, đổi toàn bộ viền khung sang phẩm chất mới + mưa sao `18–28` hạt (tối đa ở mức `Cao`).
- **Lò Rèn Ma Trận (`1.25s` Channeling):** Vòng rune hội tụ 4 góc vào búa/đá tâm → `0.15s` flash trắng trước kết quả → thành công bắn `forge-sparks` + nảy chữ `+1..+10`; thất bại nứt mặt kính tím nhẹ + tăng thanh **Pity** phát sáng vàng rõ ràng.
- **Quỹ đạo Loot Rơi & Nam Châm (`spawner.ts` + `game.ts`):**
  - *Bật nảy vật lý:* Bay văng theo góc ngẫu nhiên (`v = 28–70 px/s`, `vz = 85–135 px/s`, `g = 340 px/s²`), nảy lại `2` nhịp khi chạm `z = 0` với hệ số nảy `0.42` và giảm tốc ngang `×0.55`, để lại bóng đen dẹt `6×2 px` cố định trên mặt đất giúp định vị chiều cao `z`.
  - *Hút nam châm (Stardew Curve):* Bắt đầu hút khi `d < magnetRadius` (`44 px` trang bị, `58 px` vàng/nguyên liệu, `+60 px` khi có Energy Siphon), tốc độ kéo tăng mượt theo nghịch đảo khoảng cách (`145–260 px/s`), khi chạm player (`d <= 10 px`) kích hoạt `collect-burst` thu gọn theo Rarity + pop text `+Vàng / +Tên đồ`.

### 7.3. Ngân sách VFX Đa Người Chơi (Co-op 2–4 Người & Public Instance) theo 4 mức Chất lượng

Để giữ vững ngân sách **60 FPS (`<= 2.5 ms/frame` CPU step+render trên mobile tầm trung & PC yếu)** khi 4 người chơi cùng tung Tuyệt kỹ `[Q]` + Phản ứng nguyên tố liên hoàn, hệ thống phải phân bổ ngân sách cứng theo **4 mức chất lượng** + cờ hệ điều hành `prefers-reduced-motion`:

| Tham số ngân sách / Kỹ thuật | **Cao** (Mặc định PC) | **Vừa** (Mặc định Mobile / Cân bằng) | **Thấp** (Thiết bị yếu / Pin yếu) | **Tắt VFX Trang Trí** (Tối giản chiến đấu) | **`prefers-reduced-motion: reduce`** |
|---|---|---|---|---|---|
| `MAX_LIVE_FX` (pixelfx tính toán thực) | `26` | `16` | `8` | `4` *(chỉ giữ Telegraph & `[Q]` cốt lõi)* | `6` *(giữ Telegraph tĩnh)* |
| `MAX_POOLED_FX` (atlas đã bake) | `200` | `120` | `64` | `32` *(chỉ giữ đạn & cảnh báo)* | `48` |
| `MAX_DOTS` (hạt pixel rời) | `180` | `90` | `32` | `0` | `16` |
| `MAX_TEXTS` (số sát thương nhảy) | `64` | `40` | `24` | `20` *(chỉ hiện số của bản thân + Crit)* | `24` *(tắt jitter rung ngang)* |
| **VFX của Đồng đội Co-op / Public** | `100%` scale · `0.85` alpha | `80%` scale · `0.60` alpha · bỏ hạt trang trí | `65%` scale · `0.40` alpha · chỉ hiện vùng AoE/đạn | Ẩn slash/hạt đồng đội; chỉ giữ vòng hồi sinh & vùng Reaction lớn | `0.50` alpha · không chớp trắng |
| **Chế độ hòa trộn `globalCompositeOperation = "lighter"`** | Bật đầy đủ | Bật cho Hero, Boss & Reaction | Chỉ bật cho Boss Telegraph & Loot Legendary | **Tắt toàn bộ** (vẽ alpha phẳng, tiết kiệm GPU fillrate) | Tắt nháy chớp mạnh |
| **Hạt môi trường (lá, tuyết, bọt, đom đóm)** | `100%` mật độ | `50%` mật độ | `20%` mật độ | `0%` (tắt hoàn toàn) | `0%` (tắt chuyển động trang trí) |
| **Screen Shake & Hit Flash** | `100%` biên độ | `80%` biên độ | `40%` biên độ | `0 px` Shake · giữ Hit Flash nhạt `1f` | **`0 px` Shake bắt buộc · không nháy strobe `> 3 Hz`** |
| **Dư ảnh Dash / Clone** | `3` bóng (`alpha 0.35`) | `2` bóng (`alpha 0.28`) | `1` bóng (`alpha 0.22`) | `0` bóng | `1` bóng mờ tĩnh |

---

## 8. Khung So Sánh 3 Phương Án Phong Cách Ứng Viên (Chuẩn Bị Mockup G2)

Giai đoạn G2 sẽ dựng mockup trực quan để đội ngũ chốt phong cách tối thượng cho toàn bộ chiến dịch `G3 → G9` (kế thừa nền PA1 đã triển khai trên `gfx/01–05`). Dưới đây là 3 phương án ứng viên đối chiếu trực tiếp:

| Tiêu chí đánh giá | **PA-A: Chroma Sculpted 16-Bit+** *(Tiến hóa tự nhiên từ PA1 · Sea of Stars + Eastward)* | **PA-B: Hyper-Neon Prism Arcade** *(Hyper Light Drifter + Soul Knight)* | **PA-C: Mythic Dark-Fantasy Relic** *(MU Online + Dead Cells)* |
|---|---|---|---|
| **Triết lý ánh sáng & Bảng màu** | Ramp 4–5 nấc dịch ấm-lạnh dịu mắt; nền Restored giàu sức sống (xanh cỏ/cát vàng/lam băng), viền selout ấm `#141024`, UI khung gỗ-đồng-lam 16-bit ấm áp | Nền trầm tối sâu (tăng tương phản với đòn đánh neon `#2ef2ff / #ff2e63 / #ffee44`), nhấn mạnh vệt sáng sắc cạnh, hình học góc cạnh & bloom additive mạnh | Tương phản bóng đổ sâu kiểu hầm ngục cổ, kim loại phản chiếu gắt + hào quang vàng/đỏ/tím rực kiểu MU Online, viền UI chạm khắc tối cổ điển |
| **Độ đọc trên Mobile (`480×270`)** | **Rất tốt (9/10):** Cân bằng giữa nhân vật, nền và chữ; ít gây lóa mắt khi chơi lâu | **Xuất sắc (9.5/10):** Đạn, telegraph và combo tách nền tức thì ở kích thước nhỏ | **Khá (7.5/10):** Cần kiểm soát chặt shadow tối để không chìm mob ở hang/rừng tối |
| **Thể hiện cơ chế `Bleached ↔ Restored`** | **Ấn tượng ấm áp:** Khi khôi phục, thế giới bừng nở như tranh JRPG cổ điển; rất rõ sự đối lập giữa "tro xám" và "sự sống" | **Cực gắt kiểu Sci-Fi/Synth:** Sự chuyển từ xám chết sang neon lăng kính tạo cú sốc thị giác mạnh ngay lập tức | **Kịch tính sử thi:** Từ phế tích u ám bùng lên ánh thánh quang & lửa rèn |
| **Độ tương thích với PR 1–5 PA1 đã làm** | **100% Liền mạch:** `npcModels`, `chestModels`, `pillarModels`, `portalModels`, `envInteractableModels` đều đang đi đúng chuẩn `PA1 2.5D Sculpted` | **~70% Tương thích:** Cần giảm độ sáng vật thể tĩnh & tăng biên neon additive ở G3–G6 | **~65% Tương thích:** Cần chỉnh lại ramp gỗ/lá sáng ở Town & Meadow sang tông trầm hơn |
| **Chi phí hiệu năng & Bundle (`gzip`)** | Nhẹ nhất (`+8–15 KB`), ít phụ thuộc `lighter` toàn màn hình | Trung bình (`+12–20 KB`), phụ thuộc `lighter` & afterimage nhiều hơn ở chế độ Cao | Trung bình-Cao (`+15–22 KB`), nhiều hạt aura/bụi kim loại cho gear cấp cao |
| **Rủi ro lớn nhất** | Có thể hơi "hiền" ở các màn endgame (`ruins`, `volcano`, `boss_the_eraser`) nếu thiếu điểm nhấn sắc nét | Có thể hơi chói/lạnh ở `town` & `meadow` (vốn mang chất làng khởi nguyên thân thiện), mất nét ấm áp của Eastward/Stardew | Vùng `meadow`/`beach` có thể bị tối quá mức, làm giảm độ tương phản chữ/UI ở chế độ sáng ban ngày ngoài trời |
| **Đề xuất hướng kiểm chứng tại G2** | Dựng 1 khung cảnh **Origin Town + Rìa Bleached Meadow + Combat Effect** theo PA-A làm chuẩn đối chứng; **đề xuất chọn làm xương sống** và mượn **độ gắt neon có chọn lọc (PA-B)** cho `ruins`/The Eraser + **hào quang Tier/Lò Rèn (PA-C)** cho gear `+5..+10` & Boss | Dựng mockup đối chứng ở **Phế Tích Vô Sắc (`ruins`)** | Dựng mockup đối chứng ở **Hầm Mỏ Hổ Phách / Sân Khấu Cường Hóa `+8..+10`** |

> **Khuyến nghị tổng hợp cho Phase G2:** Lấy **`PA-A (Chroma Sculpted 16-Bit+)`** làm ngôn ngữ nền cho toàn thế giới và 4 Class, kết hợp **VFX chiến đấu & Telegraph sắc nét kiểu `PA-B`** (đặc biệt ở `ruins`, đòn `[Q]` và phản ứng) cùng **Hào quang Tier/Trang bị `+5..+10` kiểu `PA-C`** để vừa đạt 9.5/10 độ đọc trên Mobile, vừa không làm đứt gãy 5 PR PA1 đã hoàn thành.
