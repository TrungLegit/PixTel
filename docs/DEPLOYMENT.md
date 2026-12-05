# Triển khai Phase 1+: Cloudflare Pages (`pixtel.pages.dev`), Supabase, Render & GitLab CI/CD

Tài liệu này cấu hình PixTel theo mô hình độc lập hoàn toàn với GitHub:

- Frontend tĩnh & PWA trên **Cloudflare Pages** (`https://pixtel.pages.dev/`, mirror dự phòng **GitLab Pages** `https://pixtel.gitlab.io/pixtel/`).
- Supabase Auth + PostgreSQL + Edge Function `pixtel-api` cho đăng nhập, profile và cloud save.
- Node.js REST/WebSocket server trên Render.
- **GitLab CI/CD** (`.gitlab-ci.yml`, kèm mirror `.forgejo/workflows/ci.yml`) cho test, build, deploy tự động, keepalive và backup mã hóa `age`, cộng thêm CLI deploy 1 lệnh từ local (`npm run deploy`).

Guest/offline và co-op WebRTC P2P vẫn hoạt động mà không cần cấu hình backend. Đăng nhập và cloud save cần frontend được build với các biến `VITE_*` và game server / Edge Function có thông tin Supabase.

## 1. Chuẩn bị

- Node.js 22 trở lên và npm.
- Tài khoản **Cloudflare** (dùng Cloudflare Pages + Wrangler CLI, gói Free $0 băng thông tĩnh không giới hạn).
- Tài khoản **GitLab** (hoặc Codeberg/Forgejo) cho quản lý mã nguồn & CI/CD Variables.
- Tài khoản Supabase, Render và `age` để mã hóa backup.
- Không commit `.env`, database URL, service-role key, deploy hook, maintenance token, Cloudflare API token hoặc age identity/private key.

Giới hạn của gói miễn phí và tên/giá dịch vụ có thể thay đổi. Trước khi triển khai thật, kiểm tra [giá Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/), [giá Supabase](https://supabase.com/pricing), [giá Render](https://render.com/pricing), [giới hạn GitLab CI/CD](https://docs.gitlab.com/ee/ci/) và điều khoản sử dụng chính thức. Keepalive chỉ là giải pháp tạm thời; không đảm bảo dịch vụ luôn hoạt động và không được dùng để né chính sách của nhà cung cấp.

## 2. Tạo Supabase project

1. Tạo project mới tại [Supabase](https://supabase.com/dashboard), chọn region gần người chơi và lưu database password an toàn.
2. Trong **Authentication → Providers → Email**, bật đăng ký email. Bật xác nhận email cho production; trong lúc phát triển local có thể dùng Mailpit của Supabase CLI.
3. Trong **Authentication → URL Configuration**, đặt:
   - Site URL: `https://pixtel.pages.dev/`
   - Redirect URLs:
     - `https://pixtel.pages.dev/`
     - `https://*.pixtel.pages.dev/`
     - `https://pixtel.gitlab.io/pixtel/`
     - `http://127.0.0.1:5173/` và `http://127.0.0.1:4173/`
     - `http://localhost:5173/`
4. Trong **Project Settings → API**, lấy Project URL và `anon`/publishable key cho frontend. Lấy `service_role`/secret key riêng cho server; không bao giờ đặt giá trị này trong `VITE_*`, CI Variables public hoặc code client.
5. Cài Supabase CLI theo [hướng dẫn chính thức](https://supabase.com/docs/guides/cli), đăng nhập và liên kết project:

   ```sh
   supabase login
   supabase link --project-ref <PROJECT_REF>
   supabase db push
   ```

   `db push` áp dụng các file trong `supabase/migrations/`; không chạy lại migration bằng SQL Editor nếu CLI đã áp dụng.
6. Kiểm tra trong **Table Editor** có `profiles`, `player_saves`, `save_idempotency_keys`, `app_settings` và các policy RLS. Trigger tạo profile khi đăng ký; username chỉ chấp nhận 3–20 ký tự chữ/số/gạch dưới và không phân biệt hoa thường khi kiểm tra trùng.
7. Mọi bảng chứa dữ liệu người chơi bật RLS. Client chỉ được đọc profile/save của chính mình; ghi save đi qua server và RPC có kiểm tra version + idempotency. Không cấp quyền ghi trực tiếp `player_saves` cho client.

### Kiểm thử migration và RLS local

Docker phải đang chạy. Từ repository root:

```sh
supabase start
supabase db reset
supabase test db
supabase stop
```

`db reset` tạo database local từ migration và seed; `test db` chạy kiểm tra người chơi A không đọc/ghi được save của người chơi B. Pipeline `.gitlab-ci.yml` cũng chạy kiểm tra server và CLI. Không có Docker/Supabase CLI thì chưa thể xác nhận migration trên máy local; chạy các lệnh trên trước khi phát hành.

## 3. Tạo Render Web Service

1. Trên Render, chọn **New → Blueprint**, kết nối repository GitLab `pixtel/pixtel` (`https://gitlab.com/pixtel/pixtel`) và dùng [render.yaml](../render.yaml). Blueprint tạo Node web service, build `npm ci && npm run build:server`, start `npm run start:server`, health check `/healthz`.
2. Đặt các Environment Variables trên Render:

   | Tên | Giá trị |
   | --- | --- |
   | `SUPABASE_URL` | Project URL Supabase |
   | `SUPABASE_SERVICE_ROLE_KEY` | Service-role/secret key; chỉ giữ trên server |
   | `ALLOWED_ORIGINS` | `https://pixtel.pages.dev,https://pixtel.gitlab.io` và origin local cần thiết, phân tách bằng dấu phẩy |
   | `ALLOW_PREVIEW_ORIGINS` | `1` để cho phép preview URL `https://*.pixtel.pages.dev` của nhánh MR/fork |
   | `PUBLIC_SITE_URL` | `https://pixtel.pages.dev/` |
   | `TRUST_PROXY` | `1` trên Render |
   | `MAX_CHARACTERS_PER_ACCOUNT` | `1` mặc định; server giới hạn tối đa `3` |
   | `MAINTENANCE_TOKEN` | Chuỗi ngẫu nhiên dài tối thiểu 32 bytes; dùng cho cleanup và endpoint mute kiểm duyệt |
   | `NODE_ENV` | `production` |
   | `JWT_SECRET` | Được giữ trong mẫu cấu hình cho khả năng mở rộng; hiện chưa dùng để ký token vì Supabase Auth quản lý token |
   | `ADMIN_USER_IDS` | (Tùy chọn) Danh sách UUID tài khoản Admin bootstrap ban đầu, phân tách dấu phẩy; ưu tiên quản lý qua bảng `public.user_roles` |
   | `MODERATOR_USER_IDS` | (Tùy chọn) Danh sách UUID tài khoản Moderator bootstrap ban đầu, phân tách dấu phẩy |
   | `ADMIN_OAUTH_PROVIDER` | `gitlab` (mặc định) hoặc `forgejo` (tùy chọn cho Codeberg/Forgejo) |
   | `ADMIN_OAUTH_BASE_URL` | `https://gitlab.com` (hoặc `https://codeberg.org` nếu dùng Forgejo) |
   | `ADMIN_OAUTH_CLIENT_ID` | Application ID của OAuth App dành cho đăng nhập Super Admin (`/admin.html`) |
   | `ADMIN_OAUTH_CLIENT_SECRET` | Secret của OAuth App; chỉ giữ bí mật trên server, không bao giờ đưa vào frontend |
   | `ADMIN_OAUTH_CALLBACK_URL` | `https://<render-domain>/api/admin/auth/oauth/callback` (khớp Redirect URI trong GitLab/Forgejo OAuth App) |
   | `ADMIN_SUPER_ADMIN_WHITELIST` | Danh sách Super Admin `Ten:login:numericId,...` (khớp Numeric User ID trên nhà cung cấp OAuth đã chọn) |

   Render cấp `PORT` tự động, server đọc giá trị đó và mặc định `8787` khi chạy local. Không cần thêm `PORT` thủ công trên Render. Node được giới hạn V8 heap ở 384 MB để chừa headroom cho socket/runtime trong gói 512 MB; đây là heap limit, không phải cam kết RSS tuyệt đối. Server giới hạn tối đa 25 phòng × 4 người, payload WebSocket 64 KB, tắt nén WebSocket để tránh overhead và dọn room trống. Server trả `GET /healthz` nhẹ để health check, `GET /status` cho phiên bản và số người đang online; `GET/POST /api/social` và `POST /api/chat/report` yêu cầu Supabase access token; moderator có thể gọi `POST /api/internal/chat/mutes` bằng `MAINTENANCE_TOKEN`.
3. Chờ deploy thành công, ghi lại URL HTTPS, ví dụ `https://pixtel-game-server.onrender.com`.
4. URL WebSocket frontend phải dùng `wss://` trên production. Gói miễn phí có thể sleep; client tự reconnect với exponential backoff+jitter và hiển thị thông báo chờ đánh thức. Save local vẫn được ghi khi cloud chưa kết nối.
5. Render có thể redeploy khi push lên `main`. `RENDER_DEPLOY_HOOK` trong GitLab CI/CD là tùy chọn nếu muốn pipeline chủ động kích hoạt deploy sau khi `verify` pass.

## 4. Cấu hình môi trường local, CLI Deploy & GitLab CI/CD

### Local & Deploy 1 Lệnh

```powershell
Copy-Item .env.example .env
```

Điền các biến cần dùng trong `.env`. Hai biến server `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` chỉ được đọc bởi tiến trình Node. Frontend chỉ đọc `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`. `.env` đã được git-ignore.

Chạy hai terminal tại repository root:

```powershell
npm run dev
```

```powershell
npm run server
```

Deploy trực tiếp lên **Cloudflare Pages** từ máy local chỉ bằng **1 lệnh duy nhất** (sau khi `npx wrangler login` lần đầu hoặc đặt `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`):

```powershell
npm run deploy          # Production -> https://pixtel.pages.dev/
npm run deploy:preview  # Branch preview cá nhân -> https://<branch>.pixtel.pages.dev/
```

Khi chỉ muốn chơi Guest/offline, có thể bỏ trống Supabase; endpoint tài khoản/save sẽ trả lỗi cấu hình rõ ràng thay vì giả lập thành công.

### GitLab CI/CD Variables (`Settings → CI/CD → Variables`)

| Variable / Secret | Masked / Protected | Dùng bởi | Giá trị / Nơi lấy |
| --- | --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Masked, Protected | `deploy_pages` | API Token Cloudflare (`Account → Cloudflare Pages → Edit`) |
| `CLOUDFLARE_ACCOUNT_ID` | Unmasked | `deploy_pages` | Account ID trên Cloudflare Dashboard |
| `VITE_API_URL` | Unmasked | Build Pages | URL HTTPS Render, không có dấu `/` cuối |
| `VITE_WS_URL` | Unmasked | Build Pages | URL WebSocket `wss://...` tương ứng Render |
| `VITE_SUPABASE_URL` | Unmasked | Build Pages | Project URL Supabase |
| `VITE_SUPABASE_ANON_KEY` | Unmasked | Build Pages | Anon/publishable key; key này là public |
| `GAME_SERVER_URL` | Unmasked | Keepalive/cleanup | URL HTTPS Render |
| `SUPABASE_URL` | Unmasked | Supabase keepalive | Project URL Supabase |
| `SUPABASE_ANON_KEY` | Unmasked | Supabase keepalive | Anon/publishable key |
| `SUPABASE_DB_URL` | Masked, Protected | `scheduled_backup` | **Project Settings → Database → Connection string** |
| `BACKUP_AGE_PUBLIC_KEY` | Protected | Mã hóa backup | Sinh bằng `age-keygen`; chỉ lưu public recipient (`age1...`) |
| `MAINTENANCE_TOKEN` | Masked, Protected | Cleanup hằng ngày | Chuỗi ngẫu nhiên >= 32 bytes khớp với Render |
| `RENDER_DEPLOY_HOOK` | Masked, Protected | `deploy_server` | Deploy Hook URL trong Render service settings |
| `SCHEDULE_TASK` | Scheduled Pipeline | Lịch định kỳ | Đặt `keepalive`, `cleanup` hoặc `backup` trong **CI/CD → Schedules** |

Tạo cặp khóa age trên máy an toàn bằng `age-keygen -o age-identity.txt`. Lưu private identity ở nơi offline/password manager; chỉ nhập public recipient vào `BACKUP_AGE_PUBLIC_KEY`. Không upload identity vào repository hoặc artifact.

Job `deploy_pages` tự build kèm `VITE_*` và đẩy `./dist` lên `https://pixtel.pages.dev/` (và job `pages` xuất mirror dự phòng `https://pixtel.gitlab.io/pixtel/`). Các Pipeline Schedule với `SCHEDULE_TASK=keepalive` / `cleanup` / `backup` thay thế hoàn toàn cron cũ.

## 5. Backup và restore

Backup hằng ngày cần hai biến `SUPABASE_DB_URL` và `BACKUP_AGE_PUBLIC_KEY`. Nếu thiếu, job `scheduled_backup` hiện ghi trạng thái skip; kiểm tra **Build → Jobs / Artifacts** trên GitLab để chắc chắn có artifact `supabase-backup-*`. GitLab giữ artifact 30 ngày; tải bản mã hóa về máy tin cậy trước khi hết hạn nếu cần lưu lâu dài.

Để thử restore trên database tương thích PostgreSQL **mới và dùng một lần**, tải file `.dump.age`, cài `age` và PostgreSQL client (`pg_restore`), rồi chạy PowerShell:

```powershell
.\scripts\verify-restore.ps1 `
  -BackupFile .\pixtel-2026-01-01T02-23-00Z.dump.age `
  -AgeIdentityFile C:\secure\age-identity.txt `
  -DatabaseUrl "postgresql://USER:PASSWORD@HOST:5432/postgres?sslmode=require" `
  -ConfirmDisposableDatabase
```

Script giải mã vào thư mục tạm, kiểm tra archive và restore vào database đích; file tạm bị xóa khi kết thúc. Chỉ chạy trên database rỗng/dùng một lần, không trỏ tới production. Sau đó kiểm tra Auth users, `profiles`, `player_saves`, RLS và đăng nhập bằng tài khoản test. Nếu restore bị xung đột với schema hệ thống của Supabase, không thử trên production; khôi phục theo quy trình migration chính thức hoặc một project Supabase mới được chuẩn bị riêng.

Xem thêm [scripts/restore.md](../scripts/restore.md) để biết checklist giải mã, thử restore và xử lý sự cố. Backup hiện gồm database; age identity là điều kiện bắt buộc để giải mã.

## 6. Checklist nghiệm thu

- [ ] `GET <GAME_SERVER_URL>/healthz` trả HTTP 200 nhanh, không cần Supabase.
- [ ] `GET <GAME_SERVER_URL>/status` trả version và số người online.
- [ ] Đăng ký email, xác nhận email (nếu bật), đăng nhập và tải lại trang vẫn khôi phục được phiên.
- [ ] Profile tạo username duy nhất; trùng username được báo lỗi rõ.
- [ ] Lưu local được nhập lên cloud; reload thiết bị khác tải đúng save.
- [ ] Kiểm tra RLS với 2 user riêng: A không đọc/ghi profile/save của B.
- [ ] Tắt hoặc chặn server, xác nhận UI báo trạng thái mạng, Guest/local vẫn lưu; khi server hoạt động lại client reconnect và sync.
- [ ] Chạy `npm test`, `npm run typecheck`, `npm run build`, `npm run build:server`, `node scripts/check-secrets.mjs` và `git diff --check`.
- [ ] Chạy `supabase db reset` + `supabase test db` trên local hoặc kiểm tra job CI tương ứng.
- [ ] Có artifact backup `.age` mới; thử giải mã và restore vào database rỗng.

## 7. Khi nào nên nâng cấp

| Hiện trạng | Khi nên nâng cấp | Hướng di chuyển |
| --- | --- | --- |
| Supabase Free có thể pause khi ít hoạt động và có quota dung lượng | Cần uptime ổn định, DB gần quota, hoặc cần SLA/backups phù hợp production | Supabase Pro; giữ Supabase Auth/Postgres và RLS, kiểm tra lại quota/giá hiện hành |
| Render Free có thể sleep và cold start chậm | Người chơi cần kết nối liên tục, cold start ảnh hưởng gameplay | Render paid web service hoặc VPS; giữ cùng Node entrypoint, env vars, `/healthz` và WebSocket URL |
| Dữ liệu truy cập đang dùng `PlayerDataRepository` | Muốn chuyển sang Postgres thuần, Neon hoặc VPS | Viết adapter mới cùng interface, giữ API server/RPC semantics (version, idempotency, RLS/ownership), chạy migration và kiểm thử trước khi đổi cấu hình |

Không coi keepalive là giải pháp uptime lâu dài. Trước khi nâng cấp hoặc chuyển nhà cung cấp, chạy backup/restore thử và xác minh chính sách, mức giá hiện hành.
