# Triển khai Phase 1: Supabase, Render và GitHub Pages

Tài liệu này cấu hình PixTel theo mô hình:

- Frontend tĩnh trên GitHub Pages.
- Supabase Auth + PostgreSQL cho đăng nhập, profile và cloud save.
- Node.js REST/WebSocket server trên Render.
- GitHub Actions cho deploy, keepalive, kiểm tra secret và backup mã hóa.

Guest/offline và co-op WebRTC P2P vẫn hoạt động mà không cần cấu hình backend. Đăng nhập và cloud save cần frontend được build với các biến `VITE_*` và game server có thông tin Supabase.

## 1. Chuẩn bị

- Node.js 22 trở lên và npm.
- Tài khoản GitHub có quyền sửa repository variables/secrets và bật GitHub Pages.
- Tài khoản Supabase, Render và age để mã hóa backup.
- Không commit `.env`, database URL, service-role key, deploy hook, maintenance token hoặc age identity/private key.

Giới hạn của gói miễn phí và tên/giá dịch vụ có thể thay đổi. Trước khi triển khai thật, kiểm tra [giá Supabase](https://supabase.com/pricing), [giá Render](https://render.com/pricing), [giới hạn GitHub Actions](https://docs.github.com/actions) và điều khoản sử dụng chính thức. Keepalive chỉ là giải pháp tạm thời; không đảm bảo dịch vụ luôn hoạt động và không được dùng để né chính sách của nhà cung cấp.

## 2. Tạo Supabase project

1. Tạo project mới tại [Supabase](https://supabase.com/dashboard), chọn region gần người chơi và lưu database password an toàn.
2. Trong **Authentication → Providers → Email**, bật đăng ký email. Bật xác nhận email cho production; trong lúc phát triển local có thể dùng Mailpit của Supabase CLI.
   - *(Tùy chọn)* Để bật **Đăng nhập bằng Google (Gmail OAuth)**: vào **Authentication → Providers → Google**, bật provider và điền **Client ID** + **Client Secret** từ Google Cloud Console (Authorized redirect URI: `https://<PROJECT_REF>.supabase.co/auth/v1/callback`). Khi đăng nhập Google lần đầu, người chơi sẽ được mời đặt Username duy nhất qua `POST /api/me/username`.
3. Trong **Authentication → URL Configuration**, đặt:
   - Site URL: `https://trunglegit.github.io/PixTel/`
   - Redirect URL cho GitHub Pages: `https://trunglegit.github.io/PixTel/`
   - Redirect URL local: `http://127.0.0.1:5173/` và `http://localhost:5173/`
4. Trong **Project Settings → API**, lấy Project URL và `anon`/publishable key cho frontend. Lấy `service_role`/secret key riêng cho server; không bao giờ đặt giá trị này trong `VITE_*`, GitHub Variables hoặc code client.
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

`db reset` tạo database local từ migration (bao gồm `20261202090000_authoritative_multiplayer_schema.sql` cho `player_profiles`, `player_inventories`, `player_progress`, `social_relations`, `player_reports`) và seed; `test db` chạy kiểm tra RLS isolation (bao gồm chặn client `INSERT/UPDATE/DELETE` trực tiếp). CI `deploy-server.yml` cũng chạy các bước này.

### Chạy & test Server-Authoritative Multiplayer tại local

1. Cài dependencies và tạo `.env` từ mẫu:

```powershell
npm install
Copy-Item .env.example .env
```

2. Điền `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` vào `.env` (có thể bỏ trống nếu chỉ test chế độ Guest hoặc unit test mock).
3. Chạy server và frontend ở 2 terminal:

```powershell
npm run server
npm run dev
```

4. Kiểm tra health/typecheck/test tự động:

```powershell
npm run typecheck
npm test
```

## 3. Tạo Render Web Service

1. Trên Render, chọn **New → Blueprint**, kết nối repository `TrungLegit/PixTel` và dùng [render.yaml](../render.yaml). Blueprint tạo Node web service, build `npm ci && npm run build:server`, start `npm run start:server`, health check `/healthz`.
2. Đặt các Environment Variables trên Render:

   | Tên | Giá trị |
   | --- | --- |
   | `SUPABASE_URL` | Project URL Supabase |
   | `SUPABASE_SERVICE_ROLE_KEY` | Service-role/secret key; chỉ giữ trên server |
   | `ALLOWED_ORIGINS` | `https://trunglegit.github.io` và origin local cần thiết, phân tách bằng dấu phẩy |
   | `TRUST_PROXY` | `1` trên Render |
   | `MAX_CHARACTERS_PER_ACCOUNT` | `1` mặc định; server giới hạn tối đa `3` |
   | `MAINTENANCE_TOKEN` | Chuỗi ngẫu nhiên dài tối thiểu 32 bytes; dùng cho cleanup và endpoint mute kiểm duyệt |
   | `NODE_ENV` | `production` |
   | `JWT_SECRET` | Được giữ trong mẫu cấu hình cho khả năng mở rộng; hiện chưa dùng để ký token vì Supabase Auth quản lý token |

   Render cấp `PORT` tự động, server đọc giá trị đó và mặc định `8787` khi chạy local. Không cần thêm `PORT` thủ công trên Render. Node được giới hạn V8 heap ở 384 MB để chừa headroom cho socket/runtime trong gói 512 MB; đây là heap limit, không phải cam kết RSS tuyệt đối. Server giới hạn tối đa 25 phòng × 4 người, payload WebSocket 64 KB, tắt nén WebSocket để tránh overhead và dọn room trống. Server trả `GET /healthz` nhẹ để health check, `GET /status` cho phiên bản và số người đang online; `GET/POST /api/social` và `POST /api/chat/report` yêu cầu Supabase access token; moderator có thể gọi `POST /api/internal/chat/mutes` bằng `MAINTENANCE_TOKEN`.
3. Chờ deploy thành công, ghi lại URL HTTPS, ví dụ `https://pixtel-game-server.onrender.com`.
4. URL WebSocket frontend phải dùng `wss://` trên production. Gói miễn phí có thể sleep; client tự reconnect với exponential backoff+jitter và hiển thị thông báo chờ đánh thức. Save local vẫn được ghi khi cloud chưa kết nối.
5. Render có thể redeploy khi push lên `main`. `RENDER_DEPLOY_HOOK` trong GitHub là tùy chọn nếu muốn workflow chủ động kích hoạt deploy thay vì Git auto-deploy.

## 4. Cấu hình môi trường local và GitHub

### Local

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

Khi chỉ muốn chơi Guest/offline, có thể bỏ trống Supabase; endpoint tài khoản/save sẽ trả lỗi cấu hình rõ ràng thay vì giả lập thành công.

### GitHub Repository Variables

Thêm tại **Settings → Secrets and variables → Actions → Variables**:

| Variable | Dùng bởi | Giá trị |
| --- | --- | --- |
| `VITE_API_URL` | Build Pages | URL HTTPS Render, không có dấu `/` cuối |
| `VITE_WS_URL` | Build Pages | URL WebSocket `wss://...` tương ứng Render |
| `VITE_SUPABASE_URL` | Build Pages | Project URL Supabase |
| `VITE_SUPABASE_ANON_KEY` | Build Pages | Anon/publishable key; key này là public |
| `GAME_SERVER_URL` | Keepalive/cleanup | URL HTTPS Render |
| `SUPABASE_URL` | Supabase keepalive | Project URL Supabase |
| `SUPABASE_ANON_KEY` | Supabase keepalive | Anon/publishable key |

### GitHub Repository Secrets

Thêm tại **Settings → Secrets and variables → Actions → Secrets**:

| Secret | Dùng bởi | Nơi lấy / tạo |
| --- | --- | --- |
| `SUPABASE_DB_URL` | Backup hằng ngày | **Project Settings → Database → Connection string**; dùng chuỗi URI database và giữ kín password |
| `BACKUP_AGE_PUBLIC_KEY` | Mã hóa backup | Sinh bằng `age-keygen`; chỉ lưu public recipient (bắt đầu bằng `age1...`) |
| `MAINTENANCE_TOKEN` | Cleanup hằng ngày | Tạo chuỗi ngẫu nhiên, đặt cùng giá trị trên Render và GitHub |
| `RENDER_DEPLOY_HOOK` | Deploy server tùy chọn | Deploy Hook URL trong Render service settings |

Tạo cặp khóa age trên máy an toàn bằng `age-keygen -o age-identity.txt`. Lưu private identity ở nơi offline/password manager; chỉ nhập public recipient vào `BACKUP_AGE_PUBLIC_KEY`. Không upload identity vào repository hoặc artifact.

Workflow Pages build với bốn biến `VITE_*`; không cần service-role secret. `deploy-server.yml` chạy test, typecheck, build server, secret scan và Supabase local migration/RLS tests trước khi deploy. `keepalive.yml` ping `/healthz` mỗi 13 phút, query Supabase hằng ngày và gọi cleanup idempotency hằng ngày. Workflow backup tạo `pg_dump`, mã hóa bằng age và lưu artifact tối đa 30 ngày; backup không mã hóa không được upload.

## 5. Backup và restore

Backup hằng ngày cần hai secrets `SUPABASE_DB_URL` và `BACKUP_AGE_PUBLIC_KEY`. Nếu thiếu, workflow hiện ghi trạng thái skip; kiểm tra **Actions → Encrypted Supabase backup** để chắc chắn có artifact `supabase-backup-*`. GitHub giữ artifact 30 ngày; tải bản mã hóa về máy tin cậy trước khi hết hạn nếu cần lưu lâu dài.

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
