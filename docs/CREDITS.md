# PIXTEL — Font & Open-Source Asset Credits (`CREDITS.md`)

Tài liệu ghi nhận giấy phép và bản quyền toàn bộ phông chữ và tài nguyên mã nguồn mở được sử dụng trong **PIXTEL** và **PIXTEL Wiki**. Mọi phông chữ bên thứ ba đều tuân thủ giấy phép tự do (Free / Open-Source License).

---

## 1. Typography / Font Stack

### 1.1. Be Vietnam Pro (`@fontsource/be-vietnam-pro`)

- **Vai trò trong PIXTEL:** Phông chữ chính không chân (Sans-serif) cho văn bản tiếng Việt dài, mô tả nhiệm vụ, hộp thoại NPC, lịch sử chat, tooltip soi trang bị, nút bấm giao diện và tài liệu trên `/wiki/`. Hỗ trợ đầy đủ bảng dấu tiếng Việt (`ư, ơ, ễ, ặ, ẫ, ậ, ể, ỉ, ỗ, ợ, ữ, ự, đ/Đ`).
- **Tác giả:** The Be Vietnam Pro Project Authors (`https://github.com/bettergui/BeVietnamPro`, đóng gói qua `@fontsource/be-vietnam-pro@5.3.0`).
- **Giấy phép:** **SIL Open Font License 1.1 (SIL OFL-1.1)** — được phép nhúng offline trong Vite / PWA, sử dụng thương mại và phân phối lại kèm thông báo bản quyền này.

### 1.2. Pixelify Sans (`@fontsource-variable/pixelify-sans`)

- **Vai trò trong PIXTEL:** Phông chữ hiển thị 16-bit dùng riêng cho **tiêu đề lớn, header modal, huy hiệu HUD và số/chỉ số RPG** (ví dụ HP, XP, Gold, Cấp độ, tiêu đề Banner).
- **Tác giả:** The Pixelify Sans Project Authors (`@fontsource-variable/pixelify-sans@5.3.0`).
- **Giấy phép:** **SIL Open Font License 1.1 (SIL OFL-1.1)** — tự do đóng gói cục bộ trong `dist/assets/` không phụ thuộc CDN ngoài.

### 1.3. PixTel Digits (`src/assets/pixtel-digits.woff2`)

- **Vai trò trong PIXTEL:** Tập ký tự số bitmap/pixel sắc nét chuyên biệt cho vùng mã Unicode chữ số (`U+0030–U+0039`) trên thanh máu, vàng và huy hiệu 16-bit.
- **Tác giả & Giấy phép:** Tài nguyên tự biên soạn nội bộ dự án PIXTEL qua `scripts/build_digits_font.py` (cùng giấy phép mã nguồn **MIT** của dự án).

---

## 2. Nguyên Tắc Thiết Kế & Khả Năng Đọc Áp Dụng

1. **Tách vai trò font (`--font-sans` vs `--font-pixel`):** Văn bản có dấu tiếng Việt không dùng font pixel thiếu glyph (tránh lỗi rớt chữ fallback hệ thống không đồng nhất); `Pixelify Sans` & `PixTel Digits` chỉ giữ ở tiêu đề, nút ngắn và số liệu.
2. **Cỡ chữ chẵn & ngưỡng tối thiểu:** Toàn bộ CSS & Canvas text được làm tròn về số pixel **chẵn `>= 12px`** (và `>= 14px` cho văn bản chính) để tránh mờ khi render ở độ phân giải màn hình `1x / 2x` và mobile landscape.
3. **Tương phản WCAG AA (`>= 4.5:1`) & Viền Canvas:** Toàn bộ chữ phụ (`--text-dim`, `--wiki-text-dim`) trên nền tối (`#151424`, `#0e1320`) đạt chuẩn tương phản WCAG AA; chữ vẽ đè lên bản đồ Canvas đều có viền tối `#07060d` (`strokeText` / outline `3×3` cho bitmap text).
4. **Tùy chỉnh cỡ chữ cho người chơi:** Hỗ trợ 3 mức (`Nhỏ 100%` / `Vừa 115%` / `Lớn 130%`) lưu đồng bộ trong `localStorage` (`pixtel_ui_font_scale_v1`) từ menu `[ESC] TẠM DỪNG` và thanh công cụ `/wiki`.

---

## 3. Tóm Tắt Giấy Phép SIL Open Font License 1.1 (OFL-1.1)

Toàn văn giấy phép chuẩn SIL OFL 1.1 áp dụng cho **Be Vietnam Pro** và **Pixelify Sans**:

- Các phông chữ được tự do sử dụng, nghiên cứu, sửa đổi và phân phối lại (bao gồm đóng gói cùng ứng dụng web/game thương mại) với điều kiện giữ nguyên thông báo bản quyền + văn bản giấy phép **OFL-1.1** và không bán riêng lẻ từng file font như sản phẩm độc lập.
- Chi tiết giấy phép đi kèm trực tiếp trong `node_modules/@fontsource/be-vietnam-pro/LICENSE` và `node_modules/@fontsource-variable/pixelify-sans/LICENSE`.
