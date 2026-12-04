# PIXTEL — Ghi Công & Nguồn Tham Khảo Mỹ Thuật (`docs/CREDITS.md`)

## 1. Chính Sách Bản Quyền Bắt Buộc

1. **Tài sản trực tiếp trong game:** Mọi sprite NPC, rương, trụ sắc màu, portal, mỏ khoáng sản, bia ký, bệ thử thách, nhà cửa và tileset của **PixTel** đều được **tự dựng mới 100% bằng mã nguồn procedural trong repository** (`src/graphics/pixelCraft.ts`, `src/graphics/worldSprites.ts`, `src/graphics/heroSprites.ts`, `src/graphics/pixelfxHeroModels.ts`, `scripts/generate_codixel_assets.mjs`), thuộc quyền sở hữu của dự án PixTel (giấy phép `MIT`).
2. **Không sao chép tài sản độc quyền:** Tuyệt đối không trích xuất, đồ lại từng pixel (trace), hay tái sử dụng sprite/model từ game thương mại hoặc nguồn không rõ giấy phép.
3. **Chỉ học phong cách từ nguồn tự do (CC0):** Các bộ asset bên dưới chỉ được sử dụng làm **tài liệu nghiên cứu tỷ lệ, bố cục bóng đổ, bảng màu và khả năng đọc ở độ phân giải 16×16 / 24×24**, hoàn toàn nằm trong phạm vi **CC0 1.0 Universal (Public Domain)**.

---

## 2. Nguồn Tham Khảo Học Phong Cách (CC0 — Không Sao Chép Trực Tiếp)

| Tên Asset Pack | Tác giả | Link gốc | Giấy phép | Nội dung học hỏi cho PixTel |
|---|---|---|---|---|
| **Tiny Dungeon** | Kenney | https://kenney.nl/assets/tiny-dungeon | **CC0 1.0 Universal** (Public Domain, dùng thương mại không bắt buộc ghi công) | Tỷ lệ vật thể 16×16 tối giản, khoảng trống đọc hình (silhouette) giữa rương, tường, cửa và nhân vật trên lưới ô vuông |
| **16x16 DungeonTileset II** | 0x72 | https://0x72.itch.io/dungeontileset-ii | **CC0 1.0 Universal** (Public Domain, dùng thương mại không bắt buộc ghi công) | Độ tương phản ánh sáng góc 3/4, cách phối rêu/nứt trên cột đá, tỷ lệ nhân vật mảnh cao và hoạt ảnh nhún nhịp 4 frame |
| **Ninja Adventure Asset Pack** | Pixel-Boy | https://pixel-boy.itch.io/ninja-adventure-asset-pack | **CC0 1.0 Universal** (Public Domain, dùng thương mại không bắt buộc ghi công) | Phối màu RPG top-down ấm áp, thiết kế nhà cửa/bảng thông báo/cổng đá và trạng thái đóng–mở của rương báu |
| **Coins & Gems & Chests & More** | greatdocbrown | https://greatdocbrown.itch.io/ | **CC0 1.0 Universal** (Public Domain, dùng thương mại không bắt buộc ghi công) | Cách cắt khối ánh sáng trên ngọc đa diện nhỏ, phân tầng kim loại rương gỗ và vật phẩm rơi lấp lánh |

---

## 3. Thư Viện, Engine & Font Mã Nguồn Mở Đang Dùng Trong PixTel

| Thành phần | Tác giả / Nguồn | Link / Vị trí trong repo | Giấy phép & Điều kiện ghi công | Vai trò trong game |
|---|---|---|---|---|
| **pixelfx** (2D/2.5D VFX & Skeletal Rig Engine) | Patch & Hugo Duprez | https://github.com/patch-gg/pixelfx · `.agents/skills/pixelfx/LICENSE` · `src/vfx/pixelfx/core/` | **MIT License** (giữ nguyên thông báo bản quyền & giấy phép) | Bộ khung xương 2.5D (`rig.js`), hai lớp màu + sáng cộng tính (`color` + `light`) cho nhân vật, NPC và hiệu ứng kỹ năng |
| **codixel** (Procedural Pixel Art Engine) | mankidev | `.agents/skills/codixel/LICENSE` · `src/graphics/pixelCraft.ts` | **MIT License** (giữ nguyên thông báo bản quyền & giấy phép) | Công cụ dựng `hueRamp`, `P.Gem` dò tia đá quý, `smoothEdge`, `rimLight`, `selout` cho icon, rương, tinh thể và quái |
| **Be Vietnam Pro** (`@fontsource/be-vietnam-pro`) | The Be Vietnam Pro Project Authors | https://github.com/bettergui/BeVietnamPro · `node_modules/@fontsource/be-vietnam-pro/LICENSE` | **SIL Open Font License 1.1** (`SIL OFL-1.1` — nhúng offline trong Vite / PWA, giữ nguyên thông báo bản quyền & OFL) | Phông chữ chính không chân cho văn bản tiếng Việt dài (`ư, ơ, ễ, ặ, ẫ, ậ, ể, ỉ, ỗ, ợ, ữ, ự, đ/Đ`), mô tả nhiệm vụ, hộp thoại NPC, lịch sử chat, tooltip soi trang bị và `/wiki/` |
| **Pixelify Sans (Variable Font)** (`@fontsource-variable/pixelify-sans`) | The Pixelify Sans Project Authors | https://github.com/eifetx/Pixelify-Sans · `public/licenses/Pixelify-Sans-OFL.txt` · `node_modules/@fontsource-variable/pixelify-sans/LICENSE` | **SIL Open Font License 1.1** (`SIL OFL-1.1` — giữ nguyên file `OFL.txt` khi phân phối) | Font chữ hiển thị 16-bit dùng riêng cho tiêu đề lớn, header modal, huy hiệu HUD và số/chỉ số RPG |
| **PixTel Digits** (`src/assets/pixtel-digits.woff2`) | Dự án PIXTEL | `scripts/build_digits_font.py` · `src/assets/pixtel-digits.woff2` | **MIT License** (tài nguyên nội bộ dự án PIXTEL) | Tập ký tự số bitmap/pixel sắc nét chuyên biệt cho vùng mã Unicode chữ số (`U+0030–U+0039`) trên thanh máu, vàng và huy hiệu 16-bit |
| **SFX 16-bit Procedural Seeds** | Tự tổng hợp cho PixTel | `scripts/convert_sfx.py` · `public/sfx/` | **CC0 / Tự sinh trong dự án** | 16 âm thanh 16-bit chuẩn 22050 Hz Mono không vướng bản quyền ngoài |

---

## 4. Nguyên Tắc Thiết Kế Chữ & Khả Năng Đọc (Typography & Readability)

1. **Tách vai trò font (`--font-sans` vs `--font-pixel`):** Văn bản có dấu tiếng Việt sử dụng **Be Vietnam Pro** (tránh lỗi rớt chữ fallback hệ thống không đồng nhất); **Pixelify Sans** và **PixTel Digits** chỉ giữ ở tiêu đề, nút ngắn và số liệu RPG.
2. **Cỡ chữ chẵn & ngưỡng tối thiểu:** Toàn bộ CSS & Canvas text được làm tròn về số pixel **chẵn `>= 12px`** (và `>= 14px` cho văn bản chính) để tránh mờ khi render ở độ phân giải màn hình `1x / 2x` và mobile landscape.
3. **Tương phản WCAG AA (`>= 4.5:1`) & Viền Canvas:** Toàn bộ chữ phụ (`--text-dim`, `--wiki-text-dim`) trên nền tối (`#151424`, `#0e1320`) đạt chuẩn tương phản WCAG AA; chữ vẽ đè lên bản đồ Canvas đều có viền tối `#07060d` (`strokeText` / outline `3×3` cho bitmap text).
4. **Tùy chỉnh cỡ chữ cho người chơi:** Hỗ trợ 3 mức (`Nhỏ 100%` / `Vừa 115%` / `Lớn 130%`) lưu đồng bộ trong `localStorage` (`pixtel_ui_font_scale_v1`) từ menu `[ESC] TẠM DỪNG` và thanh công cụ `/wiki`.

---

## 5. Tóm Tắt Giấy Phép SIL Open Font License 1.1 (OFL-1.1)

Toàn văn giấy phép chuẩn **SIL Open Font License 1.1** áp dụng cho **Be Vietnam Pro** và **Pixelify Sans**:

- Các phông chữ được tự do sử dụng, nghiên cứu, sửa đổi và phân phối lại (bao gồm đóng gói cùng ứng dụng web/game thương mại) với điều kiện giữ nguyên thông báo bản quyền + văn bản giấy phép **SIL Open Font License 1.1** và không bán riêng lẻ từng file font như sản phẩm độc lập.
- Chi tiết giấy phép đi kèm trực tiếp trong `public/licenses/Pixelify-Sans-OFL.txt`, `node_modules/@fontsource/be-vietnam-pro/LICENSE` và `node_modules/@fontsource-variable/pixelify-sans/LICENSE`.

---

*Cập nhật lần cuối: 2026-12-04 — Hợp nhất đầy đủ nguồn tham khảo CC0 (PHASE ĐỒ HỌA PA 1), MIT (`pixelfx`, `codixel`, `PixTel Digits`), và SIL Open Font License 1.1 (`Be Vietnam Pro`, `Pixelify Sans`).*
