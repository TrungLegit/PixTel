# PIXTEL — Mailbox, Reward Delivery & Admin Dashboard Architecture

Tài liệu kỹ thuật cho **Phase A (Mailbox & Reward System)** và **Phase B (Admin Dashboard & Game Management)**, kèm hướng dẫn tích hợp cho các module do **Khoa** phụ trách (Trade, Guild, Event, Daily Check-in, Gift Code, Maps/Loot).

---

## 1. Kiến Trúc & Bảo Mật Dữ Liệu

### 1.1 Nguồn Sự Thật Phía Máy Chủ (Server-Authoritative)
- Toàn bộ thao tác tạo thư, đọc thư, nhận thưởng, xóa thư, khóa tài khoản, phân quyền và quản lý vật phẩm đều thực thi trên `server/coopServer.ts` thông qua `GameManagementService` (`server/adminService.ts`) và `PlayerDataRepository` (`server/playerDataRepository.ts`).
- Database migration [`supabase/migrations/20261204010000_mailbox_and_admin_system.sql`](../supabase/migrations/20261204010000_mailbox_and_admin_system.sql) bật **Row-Level Security (RLS)** trên toàn bộ 8 bảng mới:
  - `public.mailbox_messages`: Client chỉ được `SELECT` thư chưa xóa, chưa hết hạn của chính mình (`auth.uid() = recipient_user_id`); **cấm** `INSERT`/`UPDATE`/`DELETE` trực tiếp từ client.
  - `public.mailbox_claim_logs`: Client chỉ được `SELECT` log của chính mình; ràng buộc `UNIQUE (user_id, idempotency_key)` chống nhận trùng tuyệt đối ở tầng DB.
  - `public.user_roles`, `public.player_bans`, `public.item_catalog_overrides`, `public.item_audit_logs`, `public.admin_audit_logs`, `public.system_events`: **Thu hồi toàn bộ quyền từ `anon` và `authenticated`**, chỉ cấp cho `service_role`.
- RPC giao dịch nguyên tử `public.claim_mailbox_reward_tx(...)` khóa dòng `profiles`, `mailbox_messages`, và `player_saves` (`FOR UPDATE`) trong **cùng một transaction**, đảm bảo không thể nhân bản đồ khi gửi nhiều request song song hoặc mất kết nối giữa chừng.

### 1.2 Bảo Toàn Vật Phẩm Khi Túi Đầy (Full-Inventory Safety)
- Logic chuẩn hóa tại `applyMailAttachmentsToSave()` (`server/mailboxService.ts`):
  - Tiền tệ (`gold`) cộng trực tiếp vào `save.player.gold` (giới hạn trần `1_000_000_000`).
  - Vật phẩm xếp chồng (Nguyên liệu, Thuốc, `prism_shards` -> `mat_prism_shard`) cộng dồn vào stack sẵn có trong túi mà không tốn ô mới.
  - Trang bị (`equipment`) cần đúng 1 ô trống mỗi món (`bag.length < bagCapacity`, từ 40 đến 80 ô).
  - Nếu túi đầy, các phần thưởng đủ chỗ (hoặc tiền tệ) được nhận; các vật phẩm không đủ ô **giữ nguyên `claimed: false` trong thư** (`status: "partial_inventory_full"`), thư chưa bị đóng dấu `claimed_at`, không thể xóa nhầm, và người chơi nhận tiếp sau khi dọn túi.

---

## 2. Danh Sách REST & WebSocket API

### 2.1 Mailbox APIs (Yêu cầu Bearer Token Supabase)
| Method | Endpoint | Mô tả | Bảo vệ |
| --- | --- | --- | --- |
| `GET` | `/api/mailbox` | Lấy danh sách thư hiệu lực (tối đa 200, giữ 14 ngày), `unreadCount`, `unclaimedCount` và 50 lịch sử nhận thưởng gần nhất | Auth + Ban check + Rate limit |
| `GET` | `/api/mailbox/history` | Lịch sử nhận thưởng của người chơi | Auth + Ban check |
| `POST` | `/api/mailbox/:id/read` | Đánh dấu thư đã đọc | Ownership check |
| `POST` | `/api/mailbox/:id/claim` | Nhận toàn bộ hoặc một phần thưởng cụ thể (`{ attachmentIds?: string[] }`) | `Idempotency-Key` UUID + User Mutex + DB TX |
| `POST` | `/api/mailbox/claim-all` | Nhận tất cả phần thưởng khả dụng (tự dừng ở phần vượt túi đồ, giữ an toàn phần dư) | `Idempotency-Key` UUID + User Mutex + DB TX |
| `DELETE` | `/api/mailbox/:id` | Xóa 1 thư (từ chối `409` nếu còn quà chưa nhận) | Ownership check + Unclaimed guard |
| `POST` | `/api/mailbox/delete-read` | Xóa hàng loạt thư đã đọc và không còn quà chưa nhận | Ownership check |
| `POST` | `/api/internal/mailbox/deliver` | Gửi thư hệ thống từ worker/service nội bộ | `MAINTENANCE_TOKEN` |

### 2.2 WebSocket Push Events (`WS_PROTOCOL_VERSION = 2`)
- `gateway_mail_notify`: Máy chủ tự đẩy số thư chưa đọc/chưa nhận & tóm tắt thư mới tới người chơi đang online để cập nhật badge HUD `[L]` và phát SFX + toast theo thời gian thực.
- `gateway_kicked`: Ngắt kết nối Gateway ngay lập tức khi tài khoản bị Admin/Mod khóa (Ban).

### 2.3 Admin Dashboard APIs, OAuth2 Super Admin & Ma Trận Phân Quyền (RBAC)
Trang quản trị độc lập tại **`/admin.html`** (bundle tách riêng `admin-app`).

#### Xác Thực Super Admin Bằng OAuth2 (GitLab / Forgejo — 3 Danh Tính Cố Định)
- Hệ thống chỉ phê duyệt **đúng 3 Super Administrator ban đầu** theo **Numeric OAuth User ID bất biến** đã xác minh qua API nhà cung cấp (`GitLab` hoặc `Forgejo/Codeberg` trong `server/superAdminAuth.ts`; có thể tùy biến danh sách qua biến `ADMIN_SUPER_ADMIN_WHITELIST=Ten:login:id,...` trên server):

| Tên | Provider Username (Mặc định) | Immutable Numeric User ID | Vai trò |
| --- | --- | :---: | :---: |
| **Trung** | `TrungLegit` | `152249507` | `super_admin` |
| **Chương** | `chu0n6-iot` | `353653686` | `super_admin` |
| **BKhoa** | `lukhachyaros` | `78089650` | `super_admin` |

- **Bảo vệ nghiêm ngặt phía máy chủ:**
  - Đối chiếu bằng **Numeric OAuth User ID** (`providerUserId`), tuyệt đối không dựa vào username đơn thuần hay lịch sử commit; mọi tài khoản khác đều bị từ chối và ghi vào `admin_audit_logs` (`admin_oauth_login_denied`).
  - Nếu một trong 3 Numeric ID đổi username trên GitLab/Forgejo, máy chủ phát hiện sai lệch và yêu cầu xác nhận tường minh (`POST /api/admin/auth/confirm-username`) trước khi liên kết phiên.
  - Mỗi lần đăng nhập tạo **phiên độc lập đa thiết bị** (`public.admin_sessions`, chỉ lưu SHA-256 hash của token `pxadm_*`), hỗ trợ 3 Super Admin truy cập đồng thời từ nhiều thiết bị và thu hồi riêng từng thiết bị qua tab **Super Admins & Sessions**.
  - Không thể nâng cấp người chơi thành `super_admin` qua `POST /api/admin/players/:userId/role`.
- **Auth & Session Endpoints:**
  - `GET /api/admin/auth/providers` — Kiểm tra nhà cung cấp OAuth2 (`gitlab` | `forgejo`) khả dụng.
  - `GET /api/admin/auth/oauth/start` — Khởi tạo luồng OAuth2 kèm CSRF `state` và kiểm tra `redirect` an toàn.
  - `GET /api/admin/auth/oauth/callback` — Trao đổi code, xác minh `/api/v4/user` (GitLab) hoặc `/api/v1/user` (Forgejo) & whitelist numeric ID, cấp mã đổi phiên một lần (`#admin_code`) hoặc yêu cầu xác nhận đổi tên (`#admin_confirm`).
  - `POST /api/admin/auth/exchange` — Đổi mã một lần lấy token phiên `pxadm_*`.
  - `POST /api/admin/auth/confirm-username` — Xác nhận / hủy khi username OAuth2 thay đổi.
  - `POST /api/admin/auth/logout` — Đăng xuất và thu hồi phiên hiện tại.
  - `GET /api/admin/sessions` & `DELETE /api/admin/sessions/:sessionId` — Liệt kê và thu hồi phiên đa thiết bị.

| Quyền (`AdminPermission`) | `player` | `moderator` | `admin` | `super_admin` | Endpoint chính |
| --- | :---: | :---: | :---: | :---: | --- |
| `monitoring:read` | ✗ | ✓ | ✓ | ✓ | `GET /api/admin/overview`, `/api/admin/monitoring/anomalies`, `/api/admin/rewards/history` |
| `players:read` | ✗ | ✓ | ✓ | ✓ | `GET /api/admin/players`, `GET /api/admin/players/:userId` |
| `players:mute` | ✗ | ✓ | ✓ | ✓ | `POST /api/admin/players/:userId/mute` |
| `players:ban` (≤ 7 ngày) & Unban | ✗ | ✓ | ✓ | ✓ | `POST /api/admin/players/:userId/ban`, `/unban` |
| `players:ban_permanent` | ✗ | ✗ | ✓ | ✓ | `POST /api/admin/players/:userId/ban` (`durationHours: null`) |
| `items:read` | ✗ | ✓ | ✓ | ✓ | `GET /api/admin/items`, `GET /api/admin/items/:itemId/holders` |
| `items:write` | ✗ | ✗ | ✓ | ✓ | `PATCH /api/admin/items/:itemId` |
| `rewards:send` | ✗ | ✗ | ✓ | ✓ | `POST /api/admin/rewards/send` (`single` / `group` / `online` / `all`) |
| `audit:read` | ✗ | ✓ | ✓ | ✓ | `GET /api/admin/audit-logs` |
| `roles:manage` | ✗ | ✗ | ✓ | ✓ | `POST /api/admin/players/:userId/role` (`player`/`moderator`/`admin` only) |
| `sessions:manage` | ✗ | ✗ | ✓ | ✓ | `GET /api/admin/sessions`, `DELETE /api/admin/sessions/:sessionId` |

Mọi thao tác đăng nhập, từ chối truy cập, thu hồi phiên và thay đổi quản trị đều bắt buộc ghi bản ghi bất biến vào `public.admin_audit_logs` (Actor, Role, Action, Target, Timestamp, IP, JSON details).

---

## 3. Hướng Dẫn Tích Hợp & Ghi Nhận Khoảng Trống Cho Các Module Của Khoa

Theo phân công dự án, **không chỉnh sửa hay viết đè** các hệ thống Khoa đang phụ trách (Trade, Guild, Event, Daily Check-in, Gift Code, Maps/Loot).

### 3.1 Cách Tích Hợp Ngay Với Mailbox Hiện Có
Mọi module của Khoa chỉ cần gọi `srv.management.deliverMailToPlayer(...)` (hoặc `POST /api/internal/mailbox/deliver`) với `sourceType` & `sourceRef` duy nhất để đảm bảo **idempotency** và tự động xử lý túi đầy + thông báo online:

```ts
await srv.management.deliverMailToPlayer({
  recipientUserId: userId,
  senderName: "Sự Kiện Aethel", // hoặc "Gift Code" / "Điểm Danh" / "Khôi Phục Giao Dịch"
  mailType: "event",            // "event" | "gift_code" | "checkin" | "trade_recovery" | "reward"
  subject: "Phần thưởng Mốc Sự Kiện #3",
  body: "Cảm ơn bạn đã tham gia sự kiện!",
  attachments: [
    { kind: "currency", currency: "gold", amount: 500 },
    { kind: "item", defId: "pot_hp", qty: 5 },
  ],
  sourceType: "event",
  sourceRef: `evt_summer_2026_milestone_3`, // Khóa chống gửi trùng theo (user, sourceType, sourceRef)
  expiresInDays: 14,
});
```

### 3.2 Báo Cáo Ghi Nhận Riêng Về Các Module Của Khoa (Từ Audit Repo)
Trong quá trình kiểm tra repository hiện tại (không chỉnh sửa các module này):
1. **Maps & Loot theo từng Map (Phase 4 — 11/15 hoàn thành theo `docs/PROGRESS.md`):**
   - Đã có `MAP_CATALOG` (9 map), terrain generator, palette, portal, waypoint, và Gateway map instances.
   - **Còn thiếu:** Bảng loot đầy đủ theo ma trận `map × source` (boss/rương/mỏ), roll server-authoritative cho loot rơi, pity server-side bền vững qua reconnect, và tài liệu `docs/BALANCE.md`.
2. **Trade & Clan/Guild (Phase 3 — chưa có implementation trong repo):**
   - `server/coopServer.ts` hiện có placeholder trả thông báo cho kênh chat `guild` (`"Chat Bang Hội sẽ khả dụng khi hệ thống Bang Hội được triển khai."`).
   - **Đề xuất tích hợp:** Khi triển khai Trade escrow, dùng `mailType: "trade_recovery"` để trả vật phẩm an toàn khi hủy/crash; kiểm tra `item_catalog_overrides.tradable` để đồng bộ cờ khóa giao dịch từ Admin Dashboard.
3. **Event, Daily Check-in & Gift Code (Phase 7 — chưa có implementation trong repo):**
   - Hiện mới hoàn tất phần **Hòm Thư & Nhận Quà An Toàn (Phase A)**.
   - **Đề xuất tích hợp:** Điểm danh 7 ngày (UTC+7), Sự kiện và Gift Code có thể phát thưởng trực tiếp qua `deliverMailToPlayer(...)` với `mailType: "checkin" | "event" | "gift_code"` và `sourceRef` duy nhất để tránh nhận trùng.
