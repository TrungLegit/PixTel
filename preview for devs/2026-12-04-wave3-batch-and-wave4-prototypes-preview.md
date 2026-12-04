# Wave 3 Batch (`G3 · G4 · G6 · G8`) & Wave 4 Prototype Gate (`G5 · G7`)

> **Trạng thái cổng kiểm duyệt:** Đã tích hợp hoàn chỉnh toàn bộ **Wave 3 Batch Production** vào gameplay chính của PixTel, đồng thời hoàn thành **02 Vertical Slice Prototype cho Wave 4 (`G5` & `G7`)** tự động hiển thị trên `/dev/vfx` (`7 Plugin(s)`). Dự án đang **dừng tại 🛑 WAVE 4 PROTOTYPE GATE** chờ người dùng duyệt mẫu trước khi chạy batch 23 quái & full combat VFX.

---

## 1. Wave 3 Batch Production (`G3 · G4 · G6 · G8` trong Gameplay Chính)

- **G3 (UI/UX & Font Tiếng Việt OFL):** Thay thế `@fontsource-variable/pixelify-sans` bằng `@fontsource/vt323` + `@fontsource/be-vietnam-pro` trong `src/main.ts`, `style.css` và `src/ui/WorldMapModal.ts`; áp dụng viền gỗ–đồng `PA-A`, hoạt ảnh mở modal `pa1-modal-pop` (`prefers-reduced-motion` aware), nâng tương phản muted text WCAG AA (`#8492c4`), `--ui-font-scale`, tối thiểu nút chạm mobile `44×44 px`, và sửa nét ngang chữ `'Đ'` ở cả hai bảng raster `MINI`/`BIG` trong `src/vfx/pixelfx/core/font.js`.
- **G4 (Thực Thể & Hoạt Ảnh 4 Class × 13 State + NPC Shield):** Mở rộng `HeroAnimState` (`src/graphics/paperDoll.ts`, `server/coopServer.ts`, `src/dev/vfxWorkbench.ts`) và `src/graphics/pixelfxHeroModels.ts` cho đủ 4 Class (`walk`, `run`, `sprint`, `skill_e`, `ult_q`, `hurt`, `downed` 4f quỳ→gục, `revive` + cột sáng, `sit_rest` sau `4s` đứng yên trong Thành An Toàn), đưa `accessory` & bậc cường hóa vào cache key (`MAX_CACHE_SIZE = 900`), và nâng cấp biển nhiệm vụ NPC thành khiên `PA-A` có mũi nhọn & viền sáng.
- **G6 (`151/151` Item Coverage + Loot Beams & Chống Spam Túi Đầy):** Bổ sung đủ `19` item từng thiếu icon vào `src/graphics/items/prismItemIcons.ts` + nối qua `drawProceduralItemIcon()` trong `src/graphics/itemIcons.ts` (`0` fallback `16×16` trong live game), bổ sung cột sáng loot MU-style theo Quality Tier và tiết lưu cảnh báo túi đầy (`2.5s` cooldown + nhãn `"TÚI ĐẦY!"` trên vật phẩm).
- **G8 (`WorldEnvRenderer` 9 Quần Xã & Cô Lập Chunk `/dev/vfx`):** Cô lập `/src/dev/` thành chunk riêng (`vfx-workbench` `154.05 kB | gz 44.14 kB`) trong `vite.config.ts`; dựng `src/graphics/env/worldEnvRenderer.ts` cho đủ 9 bản đồ (`town` → `volcano`) với 6 loại vũng hazard `4f` (`0 fillRect`), hạt thời tiết 0-GC (`24/12/5/0`) chỉ hiện ở vùng đã khôi phục, và chuyển cảnh **Diamond Iris Pixel Wipe `650 ms`** (`200 ms` crossfade khi bật `reducedMotion` / `off`).

### Ảnh Chụp In-Game Trước / Sau (Origin Town) & `/dev/vfx` (7 Plugins)

![So sánh in-game Origin Town Before (G0 Baseline) vs After (Wave 3 Batch)](./assets/w34-wave3-live-ingame-before-after.png)

![Trang /dev/vfx hiển thị đủ 7 Plugin tự động đăng ký G2..G8](./assets/w34-wave4-dev-vfx-7plugins-live.png)

---

## 2. Wave 4 Prototypes (`G5` & `G7` Vertical Slices)

### 2.1. `G5` — Boss `The Eraser` & Tinh Anh `Quartz Knight` + 4-Tier Telegraph
- Model `PixelBuf` `PA-A` + `AnimStateMachine` 0-GC (`10` clip Boss gồm `boss_intro`, `phase_shift` kèm vòng phép `PA-C`, `signature`, `counter_windup` nhãn `"PHẢN ĐÒN!"`), thanh HP + Khiên Sắc (`bleachShield`), và `4` Tier Telegraph chuẩn hóa (`320 / 520 / 850 / 1450 ms`) × `5` hình dạng (`circle`, `ring`, `line`, `cone`, `cross`), giữ nguyên hitbox `R = 18 px` (Boss) và `R = 13 px` (Tinh Anh).

![G5 Before vs After (4x nearest)](./assets/w34-g5-boss-telegraph-before-after.png)

![G5 Boss Phase Shift, Telegraph & Quartz Knight Counter Demo](./assets/w34-g5-boss-phases-demo.gif)

### 2.2. `G7` — 7 Kiểu Số Bay Tiếng Việt, Hitstop Solo/Co-op & Giản Lược 4P Co-op
- Đủ 7 kiểu chữ sát thương tiếng Việt (`Normal`, `CHÍ MẠNG`, `KHẮC HỆ`, `+HP`, `NÉ ĐÒN!`, `MIỄN NHIỄM`, `VỠ KHIÊN SẮC!`) qua `vnCanvasFont`; tinh chỉnh `JuiceController` (Solo world hitstop vs Co-op Micro-Freeze `0 ms` pause toàn cục), 4 trạng thái (`poison`, `stun`, `slow`, `buff`), cột sáng `LÊN CẤP / HỒI SINH`, và bộ mô phỏng **Giản lược Co-op 4 Người** (`Spatial Coalescing` + giới hạn `Ally P3`).

![G7 Before vs After (4x nearest)](./assets/w34-g7-combat-vfx-before-after.png)

![G7 Combat Juice & Co-op 4P Throttle Demo](./assets/w34-g7-combat-coop-throttle-demo.gif)

---

## 3. Kiểm Định Kỹ Thuật & Benchmark (`480×270`)

| Hạng mục | Baseline G0 | Kết quả hiện tại (Wave 3 Batch + W4 Proto) |
|---|---|---|
| Typecheck (`client` + `server`) | Pass | **PASS** (`tsc --noEmit` + `tsconfig.server.json`) |
| Suite Test (`npm test`) | `44/44` | **PASS `50/50` Suites** + **`5/5` G2 VFX Suites** (`Suite 23` mới xác minh `151/151` items, `4×13` heroes, `9` biome `0 fillRect` hazards, `7` plugins, `G5/G7`) |
| Production Build (`vite build`) | `950.16 KiB` gz | **PASS** (`0` circular warnings · `vfx-workbench` tách riêng `44.14 KiB` gz · tổng `dist/` `91` file gồm đủ `.woff/.woff2` offline) |
| Server Build + Secret Scan | Pass | **PASS** (`dist-server/coopServer.mjs 260.5 kB` · `501` file `0` secret) |
| Boot & Town High (`6× CPU`) | `926` cv · `0.475 ms` (`351.1 FPS`) | **`600` cv (`-35.2%`)** · **`0.400 ms` (`417.2 FPS @ 6×`)** |
| Stress (`26` quái + `6` hazard + VFX, `6× CPU`) | `7.706 ms` · `2,733 fillRect` (`21.6 FPS`) | **`high` `2.895 ms` (`57.6 FPS`) · `med` `0.334 ms` (`498.9 FPS`) · `low` `0.292 ms` (`570.9 FPS`) · `off` `0.315 ms` (`529.1 FPS`)** |
