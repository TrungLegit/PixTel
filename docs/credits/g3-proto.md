# PIXTEL — Nguồn Tài Nguyên & Bản Quyền Prototype Gate G3 (`docs/credits/g3-proto.md`)

> **Tuân thủ Cô lập Prototype Gate G3:** Tệp này ghi chú nguồn font, bộ theme `PA-A` và tiêu chuẩn UI/UX cho bản mẫu tiêu biểu `feat/g3-ui-ux`. Tệp `CREDITS.md` và `DEV_LOG.md` gốc được giữ nguyên vẹn theo quy tắc khóa lõi.

---

## 1. Bộ Đôi Font Tiếng Việt SIL Open Font License 1.1 (Offline Bundled)

| Thành phần | Gói NPM & Phiên bản | Tác giả / Chủ sở hữu bản quyền | Giấy phép | Phạm vi sử dụng trong G3 |
|---|---|---|---|---|
| **`VT323`** | `@fontsource/vt323` (`5.3.0`) | Copyright © 2011 The VT323 Project Authors (`peter.hull@oikoi.com`) · Reserved Font Name: `"VT323"` | **SIL OFL 1.1** | Tiêu đề Hero Panel, Giá vàng, Nhãn phím tắt (`LMB`, `E`, `Q`, `SPACE`, `1`), Chỉ số HP/XP, Tên vật phẩm & Huy hiệu Tier (`>= 14–24 px`). Bao phủ native subset `vietnamese` (`U+0102–0103`, `U+0110–0111`, `U+01A0–01B0`, `U+1EA0–1EF9`). |
| **`Be Vietnam Pro`** | `@fontsource/be-vietnam-pro` (`5.3.0`) | Copyright © 2021 The Be Vietnam Pro Project Authors (`https://github.com/bettergui/BeVietnamPro` — Lâm Bảo, Tony Le, ViệtAnh Nguyễn) | **SIL OFL 1.1** | Thân văn bản đọc, Thông tin Biome/Màu khôi phục, Tooltip vật phẩm 4 tầng, Chi tiết kỹ năng, Nhãn nút Toolbar & Mobile Touch (`>= 11.5–13.5 px`, `line-height: 1.45`). Nạp các trọng lượng `400`, `600`, `700` kèm đầy đủ subset `vietnamese`. |
| **`PixTel Digits`** | Tự dựng trong repository (`src/assets/pixtel-digits.woff2`) | PixTel Project (`scripts/build_digits_font.py`) | **MIT License** | Fallback dự phòng cho chữ số `0–9` trong chuỗi `--pa1-font-pixel`. |
| **`Pixelify Sans Variable`** *(Chỉ dùng để đối chứng lỗi G0 Legacy)* | `@fontsource-variable/pixelify-sans` (`5.3.0`) | Copyright © 2021 The Pixelify Sans Project Authors | **SIL OFL 1.1** | Dùng độc quyền ở cột **TRƯỚC (G0 Legacy)** trong `hudVerticalSlice.ts` để chứng minh lỗi thiếu `U+1E00–U+1EFF` gây nhảy font sang `system-ui, sans-serif` tại các chữ `ư, ơ, ễ, ặ, ữ, ợ, ẫ, ệ`. |

---

## 2. Nguồn Tham Chiếu Mỹ Thuật & Chuẩn UI/UX

- **Ngôn ngữ phong cách `PA-A: Chroma Sculpted 16-Bit+` (`docs/ART_STYLE.md §3, §8`):**
  - Khung gỗ–đồng–đá lăng kính 16-bit (`#231811` / `#3d2817` gỗ trầm, `#784d22` / `#b88437` / `#e8c86a` đồng thau & đinh tán góc, `#151424` / `#1d1c30` nền đá tối, `#4be8ff` điểm nhấn lăng kính, viền mực `#07060d`, `0%` blur).
  - Tham chiếu hình thái UI CC0: **Kenney Pixel UI Pack** (`https://kenney.nl/assets/pixel-ui-pack`, CC0 1.0 Public Domain).
- **Chuẩn Trợ Năng & Tương Phản:**
  - **WCAG 2.1 AA/AAA (`>= 4.5:1` / `>= 7.0:1`):** Kiểm toán trực tiếp bằng hàm tính độ chói tương đối `computeContrastRatio()` trong `src/ui/theme/pa1Theme.ts`, nâng màu phụ mờ `#6d78a0` (`4.19:1 FAIL`) lên `#8492c4` (`5.95:1 PASS AA` trên `#151424`, `5.46:1 PASS AA` trên `#1d1c30`).
  - **WCAG 2.5.5 / Apple HIG Mobile Touch:** Toàn bộ nút cảm ứng và nút toolbar ở chế độ Mobile Touch giữ vùng chạm thực đo `>= 44 × 44 CSS px` (`88×88px`, `62×54px`, `54×48px`, `108×44px`, toolbar `>= 44×44px`), hỗ trợ biến `--ui-font-scale` (`1 | 1.12 | 1.25`) và tắt chuyển động/sheen khi bật `reducedMotion`.
- **Tài nguyên Sprite/Icon tái sử dụng từ Repo (MIT):**
  - Icon kỹ năng & vật phẩm trong `src/assets/codixel-icons.png` & `src/assets/core16-items.png` thông qua `drawCodixelIcon`, `drawItemIcon`, và `drawPaperDollHero`.
