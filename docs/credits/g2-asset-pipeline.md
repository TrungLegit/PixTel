# PIXTEL — Phase G2 Asset Pipeline, Font SIL OFL 1.1 & Lazy TileSet Architecture (`docs/credits/g2-asset-pipeline.md`)

> **Nhánh triển khai:** `feat/g2-asset-pipeline` (tách từ `004378b` `feat/g0-g1-wave1-foundation`)  
> **Phạm vi cô lập:** `package.json`, `package-lock.json`, `public/licenses/VT323-OFL.txt`, `public/licenses/BeVietnamPro-OFL.txt`, `src/graphics/assetManifest.ts`, `src/graphics/pixelSprites.ts`, `src/graphics/codixelAtlas.ts`, `docs/credits/g2-asset-pipeline.md`.

---

## 1. Bộ Đôi Font Tiếng Việt SIL OFL 1.1 Đã Cài Đặt & Khóa Phiên Bản

Để khắc phục tình trạng `@fontsource-variable/pixelify-sans` thiếu `92/134` ký tự tiếng Việt có dấu (`U+1E00–U+1EFF`) đã phát hiện ở Phase G0/G1 và khóa cấu hình offline trước Wave 3 (Phase G3 UI/UX), repo đã cài đặt sẵn bộ đôi font `SIL Open Font License 1.1` hỗ trợ đầy đủ 3 subset `latin`, `latin-ext`, `vietnamese`:

| Gói / Thành phần | Phiên bản | Tác giả / Nguồn | Giấy phép & Tệp đính kèm | Vai trò kiến trúc |
|---|---|---|---|---|
| **`@fontsource/vt323`** | `^5.3.0` (`5.3.0`, `v18`) | Peter Hull (`peter.hull@oikoi.com`) · https://github.com/google/fonts | **SIL OFL 1.1** (`Copyright 2011, The VT323 Project Authors`) → `public/licenses/VT323-OFL.txt` | Font Pixel Display (`--font-pixel`) cho tiêu đề lớn, keycap, tên Boss & nhãn hỗ trợ 100% tiếng Việt native |
| **`@fontsource/be-vietnam-pro`** | `^5.3.0` (`5.3.0`, `v12`) | Lâm Bảo, Tony Le, ViệtAnh Nguyễn (`https://github.com/bettergui/BeVietnamPro`) | **SIL OFL 1.1** (`Copyright 2021 The Be Vietnam Pro Project Authors`) → `public/licenses/BeVietnamPro-OFL.txt` | Font UI Sans mặc định (`--font-ui`) cho hội thoại NPC, mô tả trang bị, tooltip, nhật ký & chat tiếng Việt |
| **`PixTel Digits`** | `1.0.0` | Tự dựng trong PixTel (`src/assets/pixtel-digits.woff2`) | **MIT License** | Chữ số pixel `0–9` HUD |

> Lưu ý: `@fontsource-variable/pixelify-sans` (`public/licenses/Pixelify-Sans-OFL.txt`) được giữ lại tạm thời ở Wave 2 để không sửa `src/main.ts` / `style.css` ngoài phạm vi cô lập; Wave 3 (`G3`) sẽ chuyển đổi CSS/font tokens sang bộ đôi mới.

---

## 2. Kiến Trúc `src/graphics/assetManifest.ts`

Module `src/graphics/assetManifest.ts` chuẩn hóa metadata tập trung cho toàn bộ `game-graphics` chunk mà không tạo phụ thuộc vòng tròn sang `src/data/*` hay `src/vfx/*`:

- **`ASSET_DIRECTORY_LAYOUT` & `ASSET_NAMING_CONVENTIONS`**: Quy chuẩn thư mục (`src/assets`, `src/graphics`, `src/vfx`, `public/sfx`, `public/data`, `public/licenses`), khung gốc `480×270` (`TILE_SIZE = 16 px`, `160×160` ô, `imageSmoothingEnabled = false`), quy tắc đặt key (`<mapId>:<bleached|restored>`, `<defId>:<dir>[:1|2|atk|slam|roll]`, `core_*`) và hàm kiểm tra `isValidAssetKey()`.
- **`FONT_ASSETS_MANIFEST` & `SPRITE_ATLAS_MANIFEST` & `TILESET_SPEC` & `PROCEDURAL_MODEL_SPECS`**:
  - `codixel-enemies.png` (`994×946`, `135,404 B`, `370` frames, `23` monsters) — eager.
  - `codixel-icons.png` (`192×528`, `24,124 B`, `173` frames, `24×24`) — eager.
  - `core16-items.png` (`288×192`, `54,343 B`, `22` frames, `48×48`) — eager.
  - `codixel-paperdoll.png` (`240×192`, `4,139 B`, `77` frames, `24×24`) — `lazy-on-demand` (`deprecated-lazy`).
  - Mỗi `TileSet` gồm `25` offscreen canvas (`49,152 px` = `196,608 B` RGBA), tức `50` canvas (`393,216 B`) cho cặp `bleached` + `restored` của mỗi `MapId`.
- **`MAP_ASSET_GROUPS`** (`Record<MapId, MapAssetGroup>`): Phân nhóm đầy đủ cho cả **9 `MapId`**:
  - `boot-prebake` (2 vùng khởi đầu): `town`, `meadow`.
  - `lazy-on-demand` (3 biome ngoài + 4 expansion maps): `quartz`, `amber`, `ruins`, `marsh`, `beach`, `ice_cave`, `volcano`.
  - Mỗi nhóm liên kết `waypointTheme`, `waypointIds`, `portalTargetMapIds`, `enemyIds`, `bossIds`, `mineIds`, `chestIds`, `npcIds`, `buildingKinds`, `musicId`, `stepSfxId`, `weatherPreset`.
- **`getAssetPipelineStats()`**: Hợp nhất số liệu thực tế từ `sprites.getAtlasStats()` và `getCodixelAtlasStats()` (không kích hoạt lazy getter) để báo cáo số canvas và ước lượng bộ nhớ RGBA offscreen (`totalCanvases`, `estimatedBytes`, `savedTileSetCanvases`, `savedTileSetBytes`).

---

## 3. Tối Ưu Lazy-Load `TileSet` & On-Demand `codixel-paperdoll.png`

### `src/graphics/pixelSprites.ts`
- **`PixelSpriteAtlas.init()`** chỉ pre-bake ngay lúc khởi động 2 vùng khởi đầu **`town`** và **`meadow`** (`4` bộ `TileSet` = `100` canvas).
- Với `quartz`, `amber`, `ruins` (trên `tilesBleached`/`tilesRestored`) và `marsh`, `beach`, `ice_cave`, `volcano` (trên `expansionTilesBleached`/`expansionTilesRestored`), cài **lazy memoized getter bằng `Object.defineProperty`**:
  - Lần đầu đọc thuộc tính (ví dụ `sprites.tilesRestored.quartz` hoặc `sprites.expansionTilesRestored.marsh`), getter tự gọi `bakeTileSet(...)`, ghi nhận vào bảng cache nội bộ `bakedTileSets`, và tự thay thế chính descriptor bằng value property (`writable: true, enumerable: true, configurable: true`) để các lần đọc tiếp theo trong vòng render đạt tốc độ truy cập thuộc tính trực tiếp.
  - Giữ `enumerable: true` nên `Object.keys(...)` và toàn bộ caller/test cũ (`TileRenderer`, `tests/featureTests.ts`) tương thích ngược 100%.
- Bổ sung API điều phối cho chuyển cảnh map & `/dev/vfx`:
  - `warmupMap(mapId: MapId): void` — bake trước cả bản `bleached` và `restored` cho map đích.
  - `isMapBaked(mapId: MapId): boolean` — trả `true` khi cả `bleached` và `restored` của `mapId` đã nằm trong cache.
  - `getAtlasStats(): PixelSpriteAtlasStats` — thống kê số `TileSet`, `bakedMaps`, `pendingMaps`, số canvas và dung lượng RGBA thực tế mà không kích hoạt lazy getter.

### `src/graphics/codixelAtlas.ts`
- Tách `ensurePaperdollInit()` ra khỏi `ensureInit()` khởi động: tại boot chỉ nạp `codixel-icons.png` và `core16-items.png`, **không** tạo `Image` hay `pdBleachedCanvas` cho `codixel-paperdoll.png` (dead code ghi nhận từ G0).
- `isCodixelReady()` và `onCodixelReady()` chỉ đợi 2 atlas icon hoạt động (`iconsReady && core16Ready`), không bị chặn bởi paperdoll.
- Khi `drawCodixelOverlay()` được gọi (nếu có code legacy sử dụng), mới kích hoạt nạp `codixel-paperdoll.png`, và chỉ tạo `pdBleachedCanvas` nếu truyền `bleached = true`.
- Bổ sung `getCodixelAtlasStats()` phục vụ đo lường trong `getAssetPipelineStats()`.

---

## 4. Kết Quả Đo Đạc (Node Headless Mock Canvas)

- **`PixelSpriteAtlas.init()` (lúc boot):**
  - Trước tối ưu: `18/18` `TileSet` (`450` TileSet canvases), tổng `~803` canvas sau `sprites.init()`, `250.06 ms`.
  - Sau tối ưu: **`4/18` `TileSet`** (`town` + `meadow` = `100` TileSet canvases, **tiết kiệm `350` offscreen canvas** = `~2.63 MiB` TileSet RGBA ở boot), tổng `377` unique canvas (`1.24 MB`), thời gian `sprites.init()` đạt **`~100 ms` (cold)** / **`~48 ms` (warm)** (`< 300 ms`).
  - `codixel-paperdoll.png`: **`0` Image load & `0` offscreen canvas** lúc boot.
