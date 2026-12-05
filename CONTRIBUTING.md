# Đóng Góp Vào PIXTEL (`CONTRIBUTING.md`)

Cảm ơn bạn đã muốn đóng góp cho **PIXTEL**! Tài liệu này hướng dẫn quy trình clone mã nguồn độc lập trên **GitLab** (`https://gitlab.com/pixtel/pixtel`, gương dự phòng **Codeberg/Forgejo** `https://codeberg.org/pixtel/pixtel`), tạo Merge Request, phân quyền nhánh, tự deploy preview và chạy toàn bộ kiểm thử bắt buộc.

---

## 1. Tạo Tài Khoản, Clone & Cấu Hình Remote Mới

1. Đăng ký / đăng nhập tài khoản miễn phí tại **[GitLab](https://gitlab.com/users/sign_up)** (hoặc [Codeberg](https://codeberg.org/user/sign_up) nếu làm việc trên mirror Forgejo).
2. Thêm khóa **SSH key** (`ssh-keygen -t ed25519`) hoặc tạo **Personal Access Token** (`write_repository` / `read_repository`) trong **User Settings**.
3. Fork `https://gitlab.com/pixtel/pixtel` (với contributor ngoài) hoặc clone trực tiếp nếu bạn đã được thêm vào nhóm dự án:

```bash
# 1. Clone repository từ GitLab và di chuyển vào thư mục dự án
git clone https://gitlab.com/pixtel/pixtel.git
cd pixtel

# Hoặc nếu trước đây bạn đã clone từ origin cũ, chuyển đổi remote tự động:
# npm run git:migrate -- https://gitlab.com/pixtel/pixtel.git

# 2. Cài đặt phụ thuộc
npm install

# 3. Tạo file cấu hình cục bộ (tùy chọn cho multiplayer/cloud server)
cp .env.example .env

# 4. Đọc trạng thái dự án & nhật ký cập nhật mới nhất (BẮT BUỘC)
cat DEV_LOG.md
```

---

## 2. Phân Quyền, Branch Protection & Quy Trình Merge Request (MR)

| Vai trò trên GitLab / Forgejo | Quyền hạn | Cách làm việc |
| --- | --- | --- |
| **Maintainer / Owner** | Cấu hình CI/CD Variables, Cloudflare Pages/Render Secrets, duyệt & merge MR vào `main`, gắn tag phát hành. | Không push trực tiếp vào `main` nếu bật Branch Protection; merge qua MR đã pass pipeline `verify`. |
| **Developer (Thành viên nhóm)** | Push nhánh `feat/*`, `fix/*`, `docs/*` trực tiếp lên repo gốc, mở Merge Request và deploy preview branch. | Mỗi MR tự kích hoạt pipeline `verify` và `deploy_preview` (`<branch>.pixtel.pages.dev`). |
| **Contributor (Cộng tác viên ngoài)** | Fork repo về namespace cá nhân trên GitLab/Codeberg, mở MR từ fork sang `main`. | Có thể tự deploy bản preview/fork riêng bằng `npm run deploy:preview` mà **không cần quyền production**. |

### Quy ước nhánh & commit

- Tạo nhánh từ `main`: `feat/<ten>`, `fix/<ten>`, `balance/<ten>`, hoặc `docs/<ten>`.
- Gợi ý prefix commit: `feat:`, `fix:`, `docs:`, `test:`, `chore:`, `ci:`.

---

## 3. Chạy Local & Tự Deploy Preview Cá Nhân (Không Cần Quyền Production)

- **Chạy client Vite + `/wiki/` + `/admin.html`:** `npm run dev` (hoặc `npx vite preview --host 127.0.0.1 --port 4173` sau `npm run build`).
- **Chạy Dedicated Server local (tùy chọn Co-op WS + API + Admin Dashboard):** `npm run server`.
- **Tự deploy bản preview/fork lên Cloudflare Pages riêng (1 lệnh, 0đ):**
  ```bash
  npx wrangler login
  npm run deploy:preview
  ```
- **Deploy production chính thức lên `https://pixtel.pages.dev/` (dành cho Maintainer):**
  ```bash
  npm run deploy
  ```
  *(Pipeline `.gitlab-ci.yml` cũng tự động build & deploy khi merge vào `main` nếu đã cấu hình `CLOUDFLARE_API_TOKEN` & `CLOUDFLARE_ACCOUNT_ID`.)*

---

## 4. Quy Trình Vibe-Code & Project Brain Bắt Buộc

Trước khi chỉnh sửa code hoặc tài liệu, hãy đọc [AGENTS.md](AGENTS.md) và [DEV_LOG.md](DEV_LOG.md):

1. Đồng bộ bộ nhớ ngữ cảnh:
   ```bash
   python .agents/skills/project-brain/scripts/brain.py sync
   ```
2. Đọc `DEV_LOG.md` mục **Trạng Thái Hiện Tại** và 3–5 bản ghi mới nhất để tránh xung đột.
3. Sau khi hoàn thành thay đổi:
   - Chèn bản ghi mới lên **đầu** mục `## Nhật Ký Cập Nhật` trong `DEV_LOG.md`.
   - Cập nhật `.brain/` bằng `touch` / `note`, sau đó chạy `lint` và `digest`.
   - Nếu cập nhật tiến độ phase lớn, cập nhật thêm [docs/PROGRESS.md](docs/PROGRESS.md).

---

## 5. Bộ Kiểm Tra Bắt Buộc Trước Khi Tạo Merge Request

Mọi Merge Request vào nhánh `main` **phải** vượt qua toàn bộ các lệnh dưới đây:

```bash
npm run export:map-drops
npm run build:wiki
npm run typecheck
npm test
npm run build
npm run build:server
node scripts/check-secrets.mjs --strict
git diff --check
```

---

## 6. Cập Nhật Hướng Dẫn Wiki (`docs/wiki-guides/`)

Các bài hướng dẫn chính thức trong `/wiki/#guides` được đồng bộ hai chiều với thư mục `docs/wiki-guides/`:

- Mỗi bài viết Markdown phải khớp giữa `docs/wiki-guides/*.md` và nguồn TypeScript Wiki tương ứng.
- Khi sửa hướng dẫn, chạy thêm kiểm tra parity trong `tests/phase6GuidesTests.ts` (được bao gồm sẵn trong `npm test`).

Cảm ơn bạn đã góp sức xây dựng thế giới sắc màu **PIXTEL**!
