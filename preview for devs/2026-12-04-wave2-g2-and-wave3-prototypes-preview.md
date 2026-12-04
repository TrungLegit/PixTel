# PIXTEL Wave 2 (Phase G2) & Wave 3 Prototype Gate (`G3 / G4 / G6 / G8`) — Showcase Trực Quan

> **Ngày:** `2026-12-04` | **Nhánh tổng hợp:** `feat/wave3-proto-showcase` *(tách từ `f54c6ef` `origin/feat/g2-core-vfx-platform` + octopus merge `feat/g3-ui-ux`, `feat/g4-entities-anim`, `feat/g6-items-loot`, `feat/g8-world-map`)*  
> **Phạm vi Gate:** Chứng minh nền tảng **Wave 2 (G2)** chạy ổn định 60 FPS (`0` circular chunk warning, `/dev/vfx` tách chunk lazy) cùng **4 Vertical Slice tiêu biểu Wave 3** (`G3` UI/UX & Font Việt, `G4` Prism Knight 12 trạng thái, `G6` Items/Rarity/Loot/Forge, `G8` Ash Meadow Dual-Grid/Weather/Transition) trước khi mở rộng toàn bộ game (`G3–G9`).  
> **Tài liệu nguồn & Bản quyền:** [CREDITS.md](../docs/CREDITS.md) · [g2-asset-pipeline.md](../docs/credits/g2-asset-pipeline.md) · [g2-anim-fsm.md](../docs/credits/g2-anim-fsm.md) · [g2-vfx-platform.md](../docs/credits/g2-vfx-platform.md) · [g2-dev-workbench.md](../docs/credits/g2-dev-workbench.md) · [g3-proto.md](../docs/credits/g3-proto.md) · [g4-proto.md](../docs/credits/g4-proto.md) · [g6-proto.md](../docs/credits/g6-proto.md) · [g8-proto.md](../docs/credits/g8-proto.md)

---

## 1. Tổng Quan 4 Vertical Slices Wave 3 (`4× NEAREST`, `0% Blur`)

![Tổng quan 4 Vertical Slices Wave 3 (G3 · G4 · G6 · G8)](./assets/w23-wave3-prototypes-overview.png)

| Nhóm / Nhánh | Module Vertical Slice chính | Điểm nổi bật & Bất biến đã đạt |
|---|---|---|
| **G3 · UI/UX & Font** (`feat/g3-ui-ux`) | `src/ui/theme/pa1Theme.{css,ts}`, `src/ui/prototypes/hudVerticalSlice.{css,ts}`, `src/dev/previews/g3-ui-ux.preview.ts` | Bộ theme **PA-A** Gỗ–Đồng–Đá Lăng Kính, font **`VT323` + `Be Vietnam Pro`** (`SIL OFL 1.1`) đủ 100% dấu tiếng Việt (`ư, ơ, ễ, ặ, ữ, ợ, ẫ, ệ, đ/Đ`), nâng `#6d78a0` (`4.19:1`) → `#8492c4` (`5.95:1 PASS AA`), `--ui-font-scale`, Mobile Touch `>= 44×44 px` |
| **G4 · Entities & Anim** (`feat/g4-entities-anim`) | `src/graphics/heroes/prismKnightSlice.ts`, `src/dev/previews/g4-entities.preview.ts` | **`Prism Knight` 12 trạng thái × 4 hướng** trên `AnimStateMachine` 0-GC, fix quay lưng `left` giữ sáng `[-1,-1]`, **5 ô Paper-Doll** (đưa `accessory` vào cache key & depth-sort), `+0/+5/+10` PA-C, hitbox `5.5 px`, `"GỤC!"` sắc nét qua `vnCanvasFont` |
| **G6 · Items & Loot** (`feat/g6-items-loot`) | `src/graphics/items/prismItemIcons.ts`, `lootVerticalSlice.ts`, `src/dev/previews/g6-items-loot.preview.ts` | **6 icon procedural** (`16/24/48 px`, thoát fallback `16×16` cho phụ kiện/nguyên liệu/sắc tố), **khung 6 độ hiếm** (`32/56 px`, badge `T1–T5`/`+N`), cường hóa `+0/+5/+9/+10`, rơi nảy 2 nhịp + Loot Beam `12→54 px`, Magnet, Forge ✓/✗ + Pity, `TÚI ĐỒ ĐÃ ĐẦY 40/40!` |
| **G8 · World & Env** (`feat/g8-world-map`) | `src/graphics/env/meadowEnvSlice.ts`, `src/dev/previews/g8-environment.preview.ts` | **Ash Meadow** `Dual-Grid` `Bleached ↔ Restored` + sóng `260 px/s`, nước `4f`, bóng đổ tường `4 px`, cây/cỏ lay gió `±1 px` & né Hero, `lightCanvas` PA-A, **Hazard 4f** (`0 fillRect`), thời tiết theo `QualityTier` (`100%/50%/20%/0%`), chuyển cảnh **Iris/Diamond Wipe `650 ms` + Plaque 2 tầng** (`Crossfade 200 ms` khi `reducedMotion`) |

---

## 2. Nền Tảng Wave 2 (Phase G2) & Công Cụ `/dev/vfx` Live (5 Plugin Tabs)

### 2.1. `/dev/vfx` Showcase Live Sau Khi Hợp Nhất Wave 2 + Wave 3 (`1440×900` · Edge Headless)
Trang công cụ nội bộ `?dev=vfx` tự động phát hiện đủ **5 plugin** (`[G2] G2 Foundation`, `[G3] G3 UI/UX & Font`, `[G4] G4 Prism Knight (12 States)`, `[G8] Ash Meadow Env`, `[G6] G6 Items & Loot`) qua `import.meta.glob("./previews/*.preview.ts")`, tách hoàn toàn thành chunk lazy `vfxWorkbench-*.js` (`141.96 kB` raw / `40.84 kB` gzip; `index-*.js` gameplay chính giữ nguyên `242.91 kB` / `72.61 kB` gzip).

![Trang /dev/vfx Showcase Live với 5 tab plugin G2+G3+G4+G6+G8](./assets/w23-wave3-dev-vfx-showcase-live.png)

### 2.2. Đối Chiếu Mốc Nghiệm Thu G2 Foundation (`feat/g2-core-vfx-platform`)
- **Asset Pipeline & Lazy Tileset:** `PixelSpriteAtlas.init()` chỉ pre-bake `town` + `meadow` (`4/18` tileset = `377` canvas / `1.24 MB`, giảm `-35.5%` canvas so với `926–930` ở G0), nạp lazy `quartz` / `amber` / `ruins` + 4 map mở rộng và trì hoãn `codixel-paperdoll.png`.
- **0-GC FSM & VFX Platform:** `AnimStateMachine` + `JuiceController` (hitstop mục tiêu an toàn Co-op, shake nguyên pixel, 2-phase flash), `VfxManager` swap-pop + ring freelist + `telegraphPool` (`24` slot P0), `vnCanvasFont` **134 ký tự tiếng Việt**, và 4 `QualityTier` + `#modal-pause` accessibility.
- **Benchmark G2 vs G0 (`480×270` Node):** Town tĩnh đạt `0.371 ms` (`449.5 FPS @ 6x`), Stress 24 quái + Đa nguyên tố VFX đạt `2.69 ms` / `268.9 fillRect` (`-90.2%`) / **`62.0 FPS @ 6x CPU`** (tăng `2.87×` từ `21.6 FPS` của G0).

![Trang /dev/vfx Live tại mốc nghiệm thu Wave 2 G2](./assets/w23-g2-dev-vfx-live.png)

---

## 3. Chi Tiết 4 Vertical Slices Wave 3 (Ảnh Before/After & GIF Động)

### 3.1. G3 — UI/UX PA-A, Bộ Font Tiếng Việt `VT323 + Be Vietnam Pro` (SIL OFL 1.1) & Mobile Touch
- Khắc phục triệt để lỗi khuyết `92/134` ký tự tiếng Việt của `Pixelify Sans` bản gốc bằng `@fontsource/vt323` (Display/Keycap/Tier) + `@fontsource/be-vietnam-pro` (Body/Tooltip 4 tầng/Toolbar).
- Kiểm toán tương phản WCAG 2.1 (`#6d78a0` `4.19:1` → `#8492c4` `5.95:1 PASS AA`), hỗ trợ `--ui-font-scale` (`1.0 / 1.12 / 1.25`) và nút cảm ứng Mobile Touch đạt `>= 44×44 px` (toolbar `52×44 px`, nút Đánh/Tụ `88×88 px`).

![G3 Trước (G0 Legacy) vs Sau (G3 PA-A + VT323 + Be Vietnam Pro)](./assets/w23-g3-hud-font-before-after.png)

![Demo chuyển động G3 HUD, Tooltip 4 tầng, Font Scale & Mobile Touch](./assets/w23-g3-hud-font-demo.gif)

---

### 3.2. G4 — `Prism Knight` 12 Trạng Thái × 4 Hướng, Paper-Doll 5 Ô & Cường Hóa `+0/+5/+10`
- Vận hành `AnimStateMachine<HeroAnimClipId>` `0-GC` với đầy đủ 12 trạng thái (`idle`, `walk`, `sprint`, `attack`, `charge`, `skill_e`, `ult_q`, `dash` + cyan `PA-B` afterimage, `hurt` 2-phase, `downed` + `"GỤC!"`, `revive`, `sit_rest`) trên 4 hướng (`down/up/left/right`, giữ ánh sáng `[-1,-1]` & fix quay lưng hướng `left`).
- Đưa `accessory` vào cache key + depth-sort phía trước khi quay `up`, giữ bất biến `(footX, footY)` và `PRISM_KNIGHT_HITBOX_RADIUS = 5.5 px`.

![G4 Prism Knight Before (G0 5 pose) vs After (12 trạng thái × 4 hướng × 5 ô Paper-Doll)](./assets/w23-g4-prism-knight-before-after.png)

![Demo 12 trạng thái chuyển động Prism Knight trên /dev/vfx](./assets/w23-g4-prism-knight-12states.gif)

---

### 3.3. G6 — Icon Procedural `16/24/48 px`, Khung 6 Phẩm Chất, Loot Beam, Magnet & Lò Rèn
- Nâng cấp 6 vật phẩm đại diện cho 5 nhóm (`wpn_prism_halberd`, `arm_prism_mantle`, `acc_amulet_wind`, `mat_origin_star`, `mat_pigment_cyan`, `key_season_winter`) lên `PixelBuf` procedural có `applyRimLight` & viền `#100c18` khép kín, loại bỏ fallback `16×16` ở 3 món phụ kiện/nguyên liệu/sắc tố.
- Chuỗi phản hồi hoàn chỉnh: Khung 6 độ hiếm (`T1–T5`, `+N`), cường hóa `+0/+5/+9/+10` (sheen + halo + hot rim + rainbow prism rays), Drop nảy 2 nhịp (`g = 340 px/s²`, `e = 0.42`) + Loot Beam `12→54 px`, Magnet (`44 px`), Lò Rèn (`1.25s` channel → thành công / vỡ kính + luồng vàng Pity `+20%`), và cảnh báo `TÚI ĐỒ ĐÃ ĐẦY 40/40!` (`19.16:1`).

![G6 Items, Rarity Frames, Beam Ladder & Enhancement Before vs After](./assets/w23-g6-items-loot-before-after.png)

![Demo chu trình Drop -> Magnet -> Forge Thành công/Thất bại Pity -> Bag Full](./assets/w23-g6-loot-drop-forge.gif)

---

### 3.4. G8 — Quần Xã `Ash Meadow` Dual-Grid, Hazard 4 Frame, Thời Tiết 4 Tier & Chuyển Cảnh `650 ms`
- Thay thế hoàn toàn vũng `fillRect()` thô (`12 fillRect` → `0 fillRect`) và màn loading đen bằng `AshMeadowEnvSlice` (`0` allocation trong `update()`/`render()`, giữ `TILE_SIZE = 16 px` & `WorldProp.radius = 6 px`).
- Tích hợp Dual-Grid 15 mảnh `Bleached ↔ Restored`, nước 4 frame, bóng đổ tường nam `4 px`, cây/bụi cỏ lay gió `±1 px` & nghiêng né Hero, `lightCanvas` PA-A, Hazard 4 frame có viền đứt đoạn sắc nét, phấn hoa/lá/đom đóm theo `QualityTier` (`100%/50%/20%/0%`), và chuyển cảnh Diamond Wipe `650 ms` + Plaque Tiếng Việt 2 tầng (`Crossfade 200 ms` khi `reducedMotion`).

![G8 Ash Meadow Before (fillRect & Loading Đen) vs After (Dual-Grid, Hazard 4f, Transition 650ms)](./assets/w23-g8-meadow-env-before-after.png)

![Demo Ash Meadow: Bleached -> Sóng 260px/s -> Restored -> Thời tiết -> Iris Wipe 650ms](./assets/w23-g8-meadow-transition-weather.gif)

---

## 4. Ghi Chú Bản Quyền & Quyết Định Cho Bước Tích Hợp (Wave 3 Integration)

- **100% tài sản tự dựng bằng code (`MIT`) & Font `SIL OFL 1.1`:** Chi tiết giấy phép `@fontsource/vt323`, `@fontsource/be-vietnam-pro` (`public/licenses/VT323-OFL.txt`, `BeVietnamPro-OFL.txt`), `pixelfx`, `codixel` và 11 gói tham khảo `CC0 1.0` được tổng hợp đầy đủ tại [docs/CREDITS.md](../docs/CREDITS.md).
- **Lưu ý kỹ thuật chuyển tiếp từ các nhánh prototype:**
  1. `vite.config.ts` (`manualChunks`) đang gom mọi file trong `/src/graphics/` vào `game-graphics-*.js` (`322.68 kB` raw / `99.41 kB` gz vs `220.04 kB` / `62.68 kB` gz ở G2); ở bước nối dây thật, cần cân nhắc tách `lootVerticalSlice.ts` / các module showcase chỉ dùng cho `/dev/vfx` hoặc giữ nguyên khi đưa icon/slice vào luồng game chính.
  2. Theo ghi chú từ G2 & G6, font bitmap `3×5` mini trong `src/vfx/pixelfx/core/font.js` vẽ chữ `'Đ'` hơi sát chữ `'B'` ở tỷ lệ `1×` — cần tinh chỉnh nét ngang ở bước G3 tích hợp UI/Canvas.
  3. Theo ghi chú từ G2 Verifier, ở Ash Meadow đánh dày `high`, chuỗi số sát thương biến thiên trên `vnCanvasFont` cần cân nhắc cache theo từng ký tự số và chuyển dần `melee/*` sang baked `FxAtlas` ở G4/G9.
