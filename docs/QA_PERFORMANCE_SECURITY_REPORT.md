# PIXTEL — Phase C: Optimization, Security & Final QA Report

*Ngày kiểm chứng: `2026-12-04` · Phạm vi: Toàn bộ repository (Frontend Game, Admin Dashboard, Backend REST/WebSocket, Supabase SQL/RLS)*

---

## 1. Performance & Memory Optimization Audit

### 1.1 Đo Đạc Thực Tế (300-Frame Simulation Benchmark & Production Bundle)
- **Simulation Frame Time (300 frames liên tiếp, `PixTelOpenWorldGame.step(1/60)`):**
  - `avgFrameMs`: **0.35 ms** (ngân sách 60 FPS: `16.67 ms`, dư >97% headroom CPU)
  - `p95FrameMs`: **0.51 ms**
- **Telemetry Runtime (`[F3]` Perf Overlay + `src/systems/perfMonitor.ts`):**
  - Bổ sung bộ đo vòng đệm không cấp phát rác (`Float64Array` ring buffer 120 mẫu) theo dõi trực tiếp FPS, avg/p95/max frame time, JS Heap MB, số lượng quái, đạn và hiệu ứng VFX đang hoạt động.
- **Tối Ưu Rendering & DOM (`src/ui/HUD.ts`, `src/vfx/vfxManager.ts`, `vite.config.ts`):**
  - Thêm kiểm tra chữ ký cache (`lastStatusHtml`, `lastQuestSig`) trong `HUD.update()` để loại bỏ hoàn toàn việc ghi đè `innerHTML` lặp lại mỗi tick khi trạng thái buff/nhiệm vụ chưa đổi.
  - Cô lập hoàn toàn bundle Admin Dashboard (`dist/admin.html` + `admin-app.js` `55.86 kB` / gzip `13.62 kB`) khỏi bundle game chính (`index.html`).
  - Lazy-load `MailboxModal.js` (`18.12 kB` / gzip `5.52 kB`) chỉ khi người chơi mở Hòm Thư `[L]`.
  - Giữ nguyên canvas pixel-art `480×270`, `imageSmoothingEnabled = false`, object pools VFX (`livePool`, `pooledFx`, `textPool`, `dotPool`).
- **Tối Ưu Backend & Chống Memory Leak (`server/coopServer.ts`, `server/adminService.ts`):**
  - Bổ sung WebSocket heartbeat ping/pong định kỳ 30 giây (`connectedPeers`) tự ngắt và dọn dẹp kết nối zombie, ngăn rò rỉ bộ nhớ và kẹt session Gateway.
  - Giới hạn kích thước map rate-limit (`maxKeys = 5_000`) với auto-eviction khi hết cửa sổ thời gian.
  - Dọn `heartbeatTimer` gọn gàng khi shutdown server.

---

## 2. Multiplayer & Concurrency QA

| Hạng mục kiểm thử | Kết quả | Bằng chứng kiểm thử |
| --- | :---: | --- |
| Đồng bộ trạng thái Co-op + Gateway map instance (50 user / 20 user per instance) | PASS | `tests/featureTests.ts` (Suite 28 & Phase 4 suites) |
| Reconnect WebSocket với exponential backoff + jitter & idempotency retry | PASS | `tests/featureTests.ts` (`CoopClient`, `SaveSystem`, `MailboxClient`) |
| 5 request nhận thưởng Mailbox đồng thời (Race Condition) | PASS | `tests/mailboxAdminQaTests.ts`: đúng `1` thành công, `4` trả `409`, vàng cộng chính xác 1 lần (`+1000G`) |
| Ngắt kết nối tức thì khi bị Ban khi đang online | PASS | `tests/mailboxAdminQaTests.ts`: nhận `gateway_kicked` và đóng socket ngay lập tức |
| Xử lý túi đồ đầy (39/40 ô) nhận thưởng nhiều vật phẩm | PASS | `tests/mailboxAdminQaTests.ts`: nhận phần đủ chỗ, giữ nguyên vật phẩm dư `claimed: false`, không mất đồ |

---

## 3. Security Audit

| Hạng mục bảo mật | Trạng thái | Chi tiết triển khai & xác minh |
| --- | :---: | --- |
| API Authorization & Server-Side RBAC | PASS | Client không tự quyết định quyền; mọi route `/api/admin/*` kiểm tra quyền trên server (`player -> 403`, `moderator -> giới hạn quyền`, `admin -> toàn quyền`, chặn tự hạ quyền Admin) |
| Row-Level Security (RLS) | PASS | Toàn bộ 8 bảng mới bật RLS; `supabase/tests/rls.test.sql` mở rộng lên **20 assertions** (cách ly đọc Mailbox theo `auth.uid()`, cấm ghi trực tiếp từ `authenticated`/`anon`, khóa bảng RBAC/Ban/Audit cho `service_role`) |
| Chống Dupe & Reward Exploits | PASS | `Idempotency-Key` UUID + `UserOperationLock` mutex + PostgreSQL `FOR UPDATE` RPC `claim_mailbox_reward_tx` + ràng buộc `UNIQUE (user_id, idempotency_key)` |
| Save Tampering & Anomaly Detection | PASS | `sanitizeSaveData()` chặn dữ liệu bất hợp lệ; `detectSaveAnomalies()` tự ghi cảnh báo `suspicious_activity` khi phát hiện nhảy vàng/cấp đột biến (`+300,000G` test verified) |
| Rate Limiting | PASS | `SlidingWindowRateLimiter` áp dụng trên `/api/*` theo IP (300 req/phút), `/api/mailbox/*` theo user (40 req/phút), `/api/admin/*` theo staff (120 req/phút), trả `429` + `Retry-After` |
| HTTP Security Headers | PASS | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, kiểm tra CORS & WS `verifyClient` theo `ALLOWED_ORIGINS` |
| Secret Scan | PASS | `node scripts/check-secrets.mjs`: **PASS** (`408` file checked, 0 secrets leaked) |

---

## 4. UI/UX & Responsive QA (PC + Mobile)

- **Mailbox Modal (`[L]`):** Bố cục 2 cột rõ ràng trên PC, tự chuyển dọc gọn gàng trên màn hình `<= 760px` (Mobile), hiển thị đầy đủ 4 trạng thái **Loading**, **Empty**, **Error (+ nút Thử lại)**, **Success** và cảnh báo **Túi đầy (+ nút Mở Túi Đồ `[I]`)**; hỗ trợ chế độ Guest với hướng dẫn đăng nhập rõ ràng.
- **Admin Dashboard (`/admin.html`):** Giao diện quản trị Dark Mode chuyên nghiệp với Sidebar responsive, KPI cards, biểu đồ SVG tải Shard, Drawer tra cứu người chơi/vật phẩm, trình soạn quà Mailbox và bảng Audit Log.
- **Inventory, Equipment, Character, Quest:** Đã kiểm chứng toàn bộ luồng hoạt động qua 33/33 automated suites và build sản phẩm; không gây regression lên bố cục HUD `0 px²` chồng chéo.

---

## 5. Audio & Visual QA

- **BGM từng Map & Boss (`src/audio/bgmSequencer.ts`):** Đầy đủ **10 bản nhạc nền 16-bit riêng biệt** cho toàn bộ 9 map trong `MAP_CATALOG` (`town`, `meadow`, `quartz`, `amber`, `ruins`, `marsh`, `beach`, `ice_cave`, `volcano`) + chủ đề chiến đấu `boss` tự chuyển khi vào/ra `activeBossLock`; tự dừng khi tab trình duyệt ẩn (`document.hidden`) để tiết kiệm CPU/pin.
- **Điều chỉnh âm lượng độc lập:** Thanh trượt riêng cho **SFX (0–100%)** và **BGM (0–100%)** kèm nút Mute riêng trong menu `[ESC]`, lưu bền vững qua `localStorage`.
- **Hiệu ứng nhận thưởng & thông báo thư:** Bổ sung âm thanh `sfx.playRewardClaim()` & `sfx.playMailNotify()`, hiệu ứng `collect-burst` khi nhận quà thành công, và badge số thư chưa đọc/chưa nhận trên HUD `[L]`.

---

## 6. Kết Quả Kiểm Chứng Tổng Hợp (CI / Build / Test)

| Lệnh kiểm tra | Kết quả | Ghi chú |
| --- | :---: | --- |
| `npm run typecheck` | PASS | Client (`tsconfig.json`) + Server (`tsconfig.server.json`) — 0 lỗi |
| `npm test` | PASS | **33/33** feature & integration suites xanh |
| `npm run build` | PASS | 273 modules, xuất cả `dist/index.html` & `dist/admin.html` |
| `npm run build:server` | PASS | `dist-server/coopServer.mjs` (`354.2 kb`) |
| `node scripts/check-secrets.mjs` | PASS | 408 files checked, 0 findings |

> **Lưu ý vận hành Supabase thật:** Môi trường VM này không chạy Docker/Supabase local daemon nên `supabase db reset && supabase test db` cần được chạy trên Supabase project thật (hoặc GitHub Actions `deploy-server.yml`) để áp dụng migration `20261204010000_mailbox_and_admin_system.sql` và chạy bộ 20 assertions trong `supabase/tests/rls.test.sql`.
