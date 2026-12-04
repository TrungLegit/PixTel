# PIXTEL — Kiểm Toán Nguồn Gốc Tài Sản & Bản Quyền Hiện Trạng (`docs/credits/g0-audit.md`)

> **Mục đích:** Ghi nhận trung thực nguồn gốc toàn bộ file media, font, thư viện và mã dựng đồ họa hiện có trong repo ở mốc **Phase G0 (`f4935af`)** làm căn cứ kiểm duyệt trước G1→G9. Tài liệu này **không thay thế** [docs/CREDITS.md](../CREDITS.md) gốc.

---

## 1. Tài Sản Nội Bộ Dự Án (`MIT` / Tự Sinh Trong Repo)

| Vị trí / Nhóm file | Số lượng / Dung lượng | Nguồn gốc | Giấy phép | Trạng thái tại G0 |
|---|---:|---|---|---|
| `src/graphics/*.ts` (`pixelCraft`, `pixelfxHeroModels`, `npcModels`, `chestModels`, `pillarModels`, `portalModels`, `envInteractableModels`, `worldSprites`, `tileRenderer`, `heroSprites`, `pixelSprites`, `itemIcons`, `codixelAtlas`, `enemyAtlas`, `paperDoll`, `interactHighlight`, `colorRestoration`, `ropeFrame`) | `18` file (`game-graphics` chunk: `193,030 B` raw / `55,147 B` gzip) | Mã procedural TypeScript tự phát triển cho PixTel | **MIT License** | Đang dùng; `heroSprites.ts` + `drawCodixelOverlay` là legacy/dead code |
| `src/assets/codixel-enemies.png` + `.json` | `994×946 px`, `135,404 B` (`370` frame, `23` quái) | Sinh từ `scripts/generate_codixel_assets.mjs` | **MIT License** | Đang dùng trực tiếp ở runtime |
| `src/assets/codixel-icons.png` + `.json` | `192×528 px`, `24,124 B` (`173` frame `24×24`) | Sinh từ `scripts/generate_codixel_assets.mjs` | **MIT License** | Đang dùng cho `110` item + skill badges |
| `src/assets/core16-items.png` + `.json` | `288×192 px`, `54,343 B` (`22` frame `48×48`) | Sinh bằng `codixel` cho bộ Core-16 & Core materials | **MIT License** | Đang dùng cho `22` item cao cấp |
| `src/assets/codixel-paperdoll.png` + `.json` | `240×192 px`, `4,139 B` (`77` frame `24×24`) | Sinh từ asset pipeline cũ | **MIT License** | **Dead asset** (`drawCodixelOverlay` không được gọi ở runtime, vẫn bị đóng gói vào `dist/`) |
| `src/assets/pixtel-digits.woff2` | `540 B` (`10` glyph `'0'..'9'`) | Font bitmap chữ số tự đóng gói | **MIT License** | Chỉ phủ chữ số ASCII `0–9` |
| `public/sfx/*` (`16 .ogg` + `16 .mp3` + `manifest.json`) | `171,289 B` tổng (`108,289 B` `.ogg` + `58,999 B` `.mp3`) | Tổng hợp bằng `scripts/convert_sfx.py` (`22050 Hz` Mono) | **CC0 / Tự sinh nội bộ** | Đang dùng sạch bản quyền |
| `src/vfx/pixelfx/fx/pixtel/*.js` | `26` module custom | Hiệu ứng VFX tự viết cho PixTel (gồm `b1_*`) | **MIT License** | Đang dùng qua `VfxManager` |

---

## 2. Thư Viện, Engine, Font & Tham Khảo Bên Thứ Ba

| Thành phần | Vị trí / Gói | Giấy phép & Yêu cầu tuân thủ | Ghi chú kiểm toán G0 |
|---|---|---|---|
| **pixelfx** | `src/vfx/pixelfx/core/` + `.agents/skills/pixelfx/LICENSE` (tác giả Patch & Hugo Duprez) | **MIT License** (giữ nguyên thông báo bản quyền khi phân phối) | Lõi `rig.js`, `palette.js`, `font.js` + `53` module `fx/` stock trên đĩa (tổng `79` file non-lib, `74` đang đăng ký trong `PIXELFX_MODS`, `5` file stock dư trên đĩa). **`font.js` không có dấu tiếng Việt.** |
| **codixel** | `.agents/skills/codixel/LICENSE` + pattern trong `src/graphics/pixelCraft.ts` | **MIT License** (giữ nguyên copyright notice) | Dùng quy trình `hueRamp`, `smoothEdge`, `applyRimLight`, `applySelout`, `P.Gem` |
| **Pixelify Sans (Variable Font)** | `@fontsource-variable/pixelify-sans` + `public/licenses/Pixelify-Sans-OFL.txt` (`3` file `.woff2`: `25,288 B` tổng) | **SIL Open Font License 1.1** (phải giữ `OFL.txt` trong bản phân phối `dist/licenses/`) | **Sai lệch cần sửa trong `docs/CREDITS.md` dòng 28:** Tài liệu hiện ghi *"hỗ trợ đầy đủ tiếng Việt có dấu"*, nhưng kiểm tra Unicode thực tế bằng `fontTools` cho thấy thiếu **`92 / 134`** ký tự tiếng Việt có dấu (`ư/Ư`, `ơ/Ơ`, dấu hỏi, dấu nặng, mũ ghép). Cần thay/bổ sung font ở G1. |
| **CC0 Style References** | Kenney (*Tiny Dungeon*), 0x72 (*16x16 DungeonTileset II*), Pixel-Boy (*Ninja Adventure*), greatdocbrown (*Coins & Gems & Chests & More*) | **CC0 1.0 Universal** (chỉ dùng làm tài liệu tham khảo tỷ lệ & bố cục, không copy pixel trực tiếp) | Đã ghi nhận đầy đủ link gốc trong `docs/CREDITS.md`; không phát hiện file ảnh trích xuất trực tiếp từ các gói này trong `src/assets/` hay `public/`. |

---

## 3. Danh Sách Ảnh Tham Chiếu & Kiểm Kê Tại Mốc G0

- **Ảnh baseline trước PA1 (có sẵn):** `docs/media/graphics-baseline/` (`before-live-town.png`, `before-live-outskirts.png`, `before-models-catalog.png`).
- **Ảnh sau PA1 PR1–PR5 (có sẵn):** `docs/media/graphics-after/` (`pr1-npcs-before-after.png` .. `pr5-mines-env-before-after.png`, `after-live-town.png`, `after-live-outskirts.png`, `live-world-before-vs-after.png`).
- **Ảnh tổng hợp G0 mới xuất (4× nearest-neighbor):**
  - `docs/media/g0-baseline/g0-heroes-paperdoll-sheet.png`
  - `docs/media/g0-baseline/g0-enemies-bosses-sheet.png`
  - `docs/media/g0-baseline/g0-items-vfx-hud-overview.png`
