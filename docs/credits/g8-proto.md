# PIXTEL — Báo Cáo Prototype Slice Phase G8: `Ash Meadow` (`docs/credits/g8-proto.md`)

> **Nhánh triển khai:** `feat/g8-world-map` (tách từ `f54c6ef` `origin/feat/g2-core-vfx-platform`)  
> **Phạm vi cô lập:** `src/graphics/env/meadowEnvSlice.ts`, `src/dev/previews/g8-environment.preview.ts`, `docs/media/g8-proto/*`, `docs/credits/g8-proto.md`.  
> **Khóa lõi G2:** `0` thay đổi tại `src/vfx/*`, `src/dev/vfxWorkbench.ts`, `src/dev/previewTypes.ts`, `src/graphics/anim*.ts`, `src/graphics/pixelSprites.ts`, `src/graphics/tileRenderer.ts`, `src/game.ts`, `DEV_LOG.md`, `CREDITS.md`.

---

## 1. Thành Phần Vertical Slice Đã Xây Dựng (`Ash Meadow`)

| Tệp / Thành phần | Mô tả kỹ thuật & Chuẩn đã tuân thủ | Bất biến & Hiệu năng |
|---|---|---|
| `src/graphics/env/meadowEnvSlice.ts` (`AshMeadowEnvSlice`) | Pre-baked offscreen cache cho quần xã `meadow` (`ĐỒNG CỎ XÁM`), dùng `PixelBuf`, `hueRampFromHex`, `drawFoliageCluster`, `band` (Bayer `4×4`), `applyRimLight`, `applySelout`, `DUAL_GRID_FRAME_BY_MASK`, `sprites.tilesRestored/tilesBleached.meadow`. | `TILE_SIZE = 16 px`, `WorldProp.radius = 6 px`; `0` allocation (`createElement`, mảng/object động) trong `update()` & `render()`. |
| Sàn **Dual-Grid `Bleached ↔ Restored`** + Nước `4f` + Bóng tường `4 px` | Ranh giới Dual-Grid 15 mảnh (`-8, -8 px`), hỗ trợ sóng khôi phục `260 px/s` và chế độ `split` đối chiếu trực tiếp, nước lấp lánh `4` frame @ `2.5 Hz` (đứng yên khi `Bleached`), bóng đổ cạnh nam tường đá `16×4 px` pre-baked. | Phản ứng trực tiếp nút `host.restoredZone` trên `/dev/vfx`. |
| **Props cây / bụi cỏ lay gió (`±1 px`) + Ánh sáng `lightCanvas` PA-A** | Cây sồi tách thân-gốc (`trunk`) & tán (`canopy`), bụi hoa vàng (`#ffdd55`) & bụi cỏ non (`#70f0b4`) tách gốc-ngọn, lay gió `±1 px` và nghiêng né khi Hero lướt ngang (`d < 24 px`). Lớp ánh sáng ấm PA-A (`sunlightPool`, `flowerGlow`, `crystalGlow`) qua `lighter` tự tắt khi `Bleached` hoặc `qualityTier === 'low' \| 'off'`. | Bóng tiếp đất pre-baked (`propShadowTree/Rock/Bush`), giữ nguyên `WorldProp.radius = 6 px`. |
| **Sprite Hazard 4 frame có viền cảnh báo sắc nét** (`drawMeadowHazardSprite`) | Atlas pre-baked `32×20 px × 4 frame` cho `moss_pool`, `acid_pool`, `flame_trail`, `bleach_zone`, `null_frost`, `chroma_bloom`: viền mực `#100c18` + viền cảnh báo đứt đoạn (`#a8ff66 / #ffdd55 / #ffaa33 / #f1f5f9`), dải màu Bayer `4×4`, bong bóng nổ 4 frame & glow riêng. | Giảm từ `12 fillRect` (4 vũng thô kiểu `game.ts:3826-3868`) xuống **`0 fillRect`** (`1 drawImage`/vũng). |
| **Thời tiết nhẹ `Ash Meadow`** | Phấn hoa vàng (`#ffdd55`), lá non (`#70f0b4`), đom đóm nhẹ trên bộ đệm SoA cố định (`20` slot: `14` hạt gió + `6` đom đóm) với stamp ảnh pre-baked. | Mật độ tự nhân theo `host.qualityTier`: **`Cao 100% (20) / Vừa 50% (10) / Thấp 20% (4) / Tắt 0% (0)`**; tự tắt khi `Bleached` hoặc `host.reducedMotion = true`. |
| **Chuyển cảnh 3 pha `650 ms` + Plaque Tiếng Việt 2 tầng** | `0–200 ms`: Iris/Diamond Pixel Wipe đóng vào tâm qua buffer mask `240×135` (`2× NEAREST`, 1 `drawImage`); `200–450 ms`: Plaque PA-A 2 tầng dùng `vnCanvasFont` đầy đủ dấu (`"ĐỒNG CỎ XÁM · KHU VỰC FARM LV 1–5"`, badge `"BÃI FARM · KHỞI ĐẦU"` / `"KHU NGUY HIỂM · LV 1–5"`, `"ĐANG MỞ CỔNG..."`); `450–650 ms`: Diamond Wipe mở cổng. | Tự động chuyển sang **Crossfade tĩnh `200 ms`** khi `host.reducedMotion = true` hoặc `host.qualityTier === 'off'`. |
| `src/dev/previews/g8-environment.preview.ts` | Plugin tab `[G8] Ash Meadow Env` tự đăng ký vào `/dev/vfx` (`order: 40`), điều khiển trực tiếp `Bleached ↔ Restored`, Biên Dual-Grid, Sóng `260 px/s`, Chuyển cảnh `650 ms / 200 ms`, đóng băng từng pha `P1/P2/P3`, đổi badge và bật/tắt gió, thời tiết, hazard 4f, `lightCanvas`, so sánh `fillRect` cũ. | Không sửa `vfxWorkbench.ts` hay `previewTypes.ts`. |

---

## 2. Tư Liệu Kiểm Duyệt Đã Xuất

- `docs/media/g8-proto/g8-meadow-env-before-after.png` (`3852×2172`, `4× NEAREST` từ 4 khung `480×270`): Đối chiếu `fillRect()` hazard & màn loading đen cũ vs Ash Meadow Dual-Grid `Bleached ↔ Restored`, bộ 4 frame hazard sắc nét, mật độ thời tiết và chuyển cảnh `650 ms` + Plaque 2 tầng.
- `docs/media/g8-proto/g8-meadow-transition-weather.gif` (`960×540`, `2× NEAREST`, `37` frame): Minh họa liền mạch chuỗi `Bleached` → sóng khôi phục `260 px/s` → `Restored` (nước `4f`, gió `±1 px`, Hero lướt cỏ, thời tiết, hazard `4f`, ánh sáng) → chuyển cảnh `650 ms` 3 pha + Plaque Tiếng Việt.

---

## 3. Nguồn Tham Khảo & Bản Quyền (Tuân Thủ `docs/CREDITS.md`)

1. **Mã nguồn procedural mới 100% (MIT License — PixTel):** Toàn bộ sprite cây/bụi cỏ tách lớp, bóng đổ tường `4 px`, atlas hazard `4` frame, stamp thời tiết, buffer Diamond Iris Wipe và Plaque chuyển cảnh trong `src/graphics/env/meadowEnvSlice.ts` được lập trình mới hoàn toàn trong repository, không sử dụng hay trích xuất bất kỳ file ảnh độc quyền hoặc asset copyleft (`GPL`/`CC-BY-SA`).
2. **Engine nội bộ tái sử dụng (MIT License):**
   - `codixel` (`src/graphics/pixelCraft.ts` — Copyright © 2026 mankidev, MIT): `PixelBuf`, `hueRampFromHex`, `band`, `drawFoliageCluster`, `dualGridMask`, `DUAL_GRID_FRAME_BY_MASK`, `applyRimLight`, `applySelout`.
   - `pixelfx` & `vnCanvasFont` (`src/vfx/pixelfx/core/font.js`, `src/vfx/vnCanvasFont.ts` — Copyright © 2026 Patch & Hugo Duprez, MIT + nâng cấp PixTel G2 `134` ký tự tiếng Việt).
3. **Tham khảo phong cách CC0 1.0 Universal (Public Domain — chỉ học tỷ lệ & mỹ thuật, không sao chép trực tiếp):**
   - **Tiny Town** & **Roguelike / RPG Pack** (Kenney — https://kenney.nl/assets/tiny-town, https://kenney.nl/assets/roguelike-rpg-pack, **CC0 1.0**): Bố cục cây cỏ đồng bằng và bờ nước/cầu gỗ.
   - **16x16 Puny World Tileset** (Shade — https://opengameart.org/content/16x16-puny-world-tileset, **CC0 1.0**): Tương thích lưới Dual-Grid `16×16` và nhịp lấp lánh mặt nước.
   - **16x16 DungeonTileset II** (0x72 — https://0x72.itch.io/dungeontileset-ii, **CC0 1.0**): Độ tương phản bóng đổ cạnh nam `4 px` và vũng hazard có viền đọc rõ.
