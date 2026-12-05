## Mô tả thay đổi
- **Loại:** `feat` / `fix` / `docs` / `balance`
- **Tóm tắt:**

## Checklist bắt buộc trước khi merge vào `main`
- [ ] Đã đọc [DEV_LOG.md](../../DEV_LOG.md) và cập nhật 1 bản ghi mới lên đầu nhật ký.
- [ ] Đã chạy `npm run export:map-drops && npm run build:wiki && npm run typecheck && npm test` (pass 100%).
- [ ] Đã chạy `node scripts/check-secrets.mjs --strict` (không lộ secret, không phụ thuộc domain cũ).
- [ ] Đã cập nhật Project Brain (`python .agents/skills/project-brain/scripts/brain.py lint` -> 0 lỗi).

## Kiểm thử / Ảnh chụp (nếu có)
- URL preview fork/branch (nếu tự deploy bằng `npm run deploy:preview`):
