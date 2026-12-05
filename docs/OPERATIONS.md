# Sổ Tay Vận Hành LiveOps PixTel (`OPERATIONS.md`)

> **Tài liệu dành cho Vận hành (Operator / Admin Runbook) — Phase 7**
> Bao phủ: Quản lý Sự Kiện Live (`Events`), Phát hành / Thu hồi Gift Code hàng loạt, Kiểm tra Log & Audit trên Supabase/Server, Quy tắc múi giờ `UTC+7` (`Asia/Ho_Chi_Minh`), và Bảo trì Rate-Limit / Idempotency.

---

## 1. Điều Kiện Tiên Quyết & Xác Thực Quản Trị

### 1.1. Biến Môi Trường Máy Chủ (`Render` / `.env` server)

| Biến | Mục đích | Quy tắc bảo mật |
| --- | --- | --- |
| `SUPABASE_URL` | Endpoint project Supabase | Chỉ cấu hình URL project chính thức. |
| `SUPABASE_SERVICE_ROLE_KEY` | Khóa quyền cao nhất để server chạy RPC `SECURITY DEFINER` | **Tuyệt đối không** đưa vào `VITE_*`, mã nguồn frontend, log hoặc commit lên Git. |
| `MAINTENANCE_TOKEN` | Bearer token xác thực toàn bộ API `/api/internal/*` | Chuỗi ngẫu nhiên tối thiểu `32 bytes`. So sánh constant-time (`timingSafeEqual` trong `server/coopServer.ts`). Phải khớp giữa Render và biến CI/CD (`MAINTENANCE_TOKEN` trên GitLab CI/CD). |
| `ALLOWED_ORIGINS` | Danh sách origin được phép gọi API (`https://pixtel.pages.dev`, `https://pixtel.gitlab.io`, local dev) | Không đặt `*` trên production. Bật `ALLOW_PREVIEW_ORIGINS=1` để nhận `https://*.pixtel.pages.dev`. |
| `TRUST_PROXY` | Đặt `1` khi chạy sau reverse proxy (Render) | Bảo đảm kiểm tra `x-forwarded-proto === "https"` chính xác. |

### 1.2. Quy Tắc Gọi Endpoint Nội Bộ (`/api/internal/*`)

1. **Bắt buộc HTTPS:** Mọi request non-loopback đi qua HTTP thường sẽ bị máy chủ từ chối với HTTP `426`.
2. **Header xác thực bắt buộc:**
   ```http
   Authorization: Bearer <MAINTENANCE_TOKEN>
   Content-Type: application/json
   ```
3. **Xoay vòng token (`Token Rotation`) khi nghi ngờ lộ:**
   - Sinh token mới: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`
   - Cập nhật `MAINTENANCE_TOKEN` trên **Render → Environment** (chờ redeploy) và **GitLab → Settings → CI/CD → Variables → `MAINTENANCE_TOKEN`**.
   - Kiểm tra lại bằng `POST /api/internal/maintenance/cleanup` (kỳ vọng `200 OK`, token cũ trả `401 Unauthorized`).

---

## 2. Quy Tắc Múi Giờ `UTC+7` (`Asia/Ho_Chi_Minh`)

Tất cả mốc thời gian vận hành tại Việt Nam (reset điểm danh 7 ngày, giờ mở/đóng sự kiện, hạn sử dụng Gift Code) đều lấy theo chuẩn máy chủ **`UTC+7` (`Asia/Ho_Chi_Minh`)**:

- **Reset Điểm Danh 7 Ngày:** `00:00:00 UTC+7` mỗi ngày (tương ứng `17:00:00Z` UTC của ngày hôm trước).
- **Quy đổi mốc cấu hình ISO-8601:** Khi nhập `startsAt` hoặc `endsAt` trong JSON sự kiện hoặc gift code, luôn ghi rõ offset `+07:00` (hoặc quy đổi chính xác sang `Z`):
  - Ví dụ mở sự kiện `08:00` sáng ngày `20/12/2026` giờ VN: `"2026-12-20T08:00:00+07:00"` (= `"2026-12-20T01:00:00Z"`).
  - Ví dụ kết thúc `23:59:59` tối ngày `27/12/2026` giờ VN: `"2026-12-27T23:59:59+07:00"` (= `"2026-12-27T16:59:59Z"`).
- **Kiểm tra đồng hồ hiện tại trên Supabase PostgreSQL:**
  ```sql
  select
    now() as utc_now,
    now() at time zone 'Asia/Ho_Chi_Minh' as vn_now,
    (now() at time zone 'Asia/Ho_Chi_Minh')::date as vn_date;
  ```
- **Lưu ý vận hành:** Tuyệt đối không tin hoặc test bằng cách chỉnh đồng hồ máy khách; luôn đối chiếu theo giờ server/DB.

---

## 3. Quản Lý Sự Kiện Live (`Events` — `POST /api/internal/events`)

### 3.1. Danh Sách Endpoint Quản Trị Sự Kiện

| Method & Path | Chức năng |
| --- | --- |
| `GET /api/internal/events` | Liệt kê tất cả sự kiện (cả đang bật lẫn đang tắt/hết hạn) để kiểm tra cấu hình. |
| `POST /api/internal/events` | Tạo mới hoặc cập nhật (`upsert`) một sự kiện từ payload JSON đã qua validate. |
| `POST /api/internal/events/:id/toggle` | Bật/tắt nhanh sự kiện (`{ "enabled": true \| false }`) khi cần mở live hoặc ngắt khẩn cấp. |
| `GET /api/internal/events/logs?eventId=...&limit=...` | Tra cứu nhật ký audit sự kiện (lọc tùy chọn theo `eventId`, mặc định `limit=100`, tối đa `500`). |
| `GET /api/internal/events/:id/logs?limit=...` | Alias đọc nhật ký audit theo từng `eventId` cụ thể (`limit=1..500`). |

> **Sự kiện mẫu có sẵn:** `SAMPLE_FESTIVAL_EVENT` (`id: "ev_chroma_festival_2026"`, trong `src/data/eventDefinitions.ts`) được nạp sẵn khi khởi chạy in-memory store. Khi chạy với Supabase, hãy đẩy JSON sự kiện qua `POST /api/internal/events` (xem mục 3.3).

### 3.2. JSON Schema Sự Kiện (`GameEventDefinition`)

Mọi trường bắt buộc phải khớp `validateEventDefinitionJson()`:

```json
{
  "id": "ev_chroma_festival_2026_12",
  "title": "Lễ Hội Sắc Quang Rực Rỡ",
  "subtitle": "Thu thập Cánh Hoa Sắc Quang để đổi Thánh Vật độc quyền!",
  "bannerColor": "#4be8ff",
  "startsAt": "2026-12-20T00:00:00+07:00",
  "endsAt": "2026-12-27T23:59:59+07:00",
  "enabled": true,
  "currencyName": "Cánh Hoa Sắc Quang",
  "tasks": [
    {
      "id": "task_kill_30",
      "title": "Thanh Tẩy Bóng Nhiễu",
      "actionKind": "kill_enemies",
      "targetCount": 30,
      "rewardCurrency": 25,
      "rewardPoints": 30
    },
    {
      "id": "task_boss_3",
      "title": "Khiêu Chiến Thủ Lĩnh",
      "actionKind": "defeat_boss",
      "targetCount": 3,
      "rewardCurrency": 60,
      "rewardPoints": 70
    }
  ],
  "milestones": [
    {
      "id": "ms_50",
      "title": "Mốc 50 Điểm Sắc Quang",
      "pointsRequired": 50,
      "rewards": {
        "gold": 300,
        "items": [{ "defId": "pot_hp_greater", "qty": 3 }]
      }
    },
    {
      "id": "ms_150",
      "title": "Mốc 150 Điểm — Thánh Vật Lễ Hội",
      "pointsRequired": 150,
      "rewards": {
        "gold": 800,
        "items": [{ "defId": "ev_prism_lantern", "qty": 1 }]
      }
    }
  ],
  "shopItems": [
    {
      "offerId": "shop_lantern",
      "itemId": "ev_prism_lantern",
      "qty": 1,
      "cost": 80,
      "purchaseLimitPerUser": 1,
      "minLevel": 1
    },
    {
      "offerId": "shop_shard_pack",
      "itemId": "mat_prism_shard",
      "qty": 5,
      "cost": 25,
      "purchaseLimitPerUser": 4
    }
  ]
}
```

**Quy tắc kiểm tra trước khi gửi JSON:**
- `actionKind` chỉ nhận các hành động được server đếm: `"kill_enemies"`, `"defeat_boss"`, `"mine_resources"`, `"trigger_reactions"`, `"complete_coop"`. (Máy chủ **không** mở endpoint cho client tự tăng tiến độ.)
- Mọi `defId` / `itemId` phải tồn tại trong `ITEMS` (`src/data/items.ts`) hoặc `EVENT_EXCLUSIVE_ITEMS` (`src/data/eventItemCatalog.ts` / `src/data/eventItems.ts`).
- `currencyId` mặc định là `"chroma_petals"` nếu không truyền; nhiệm vụ có thể thêm `rewardGold` và `rewardItems`.
- `startsAt` phải sớm hơn `endsAt`; `cost > 0`, `qty >= 1`, `purchaseLimitPerUser >= 1`.

### 3.3. Quy Trình Từng Bước Đẩy Sự Kiện Mới

1. **Bước 1 — Đẩy ở trạng thái nháp (`"enabled": false`) để kiểm tra validation:**
   ```bash
   curl --fail-with-body -X POST "${GAME_SERVER_URL%/}/api/internal/events" \
     -H "Authorization: Bearer ${MAINTENANCE_TOKEN}" \
     -H "Content-Type: application/json" \
     -d @event-payload.json
   ```
   Nếu JSON sai schema hoặc sai `itemId`, máy chủ trả HTTP `400` kèm lý do chi tiết và **không** ghi đè dữ liệu đang chạy.
2. **Bước 2 — Kiểm tra lại danh sách admin:**
   ```bash
   curl --fail-with-body "${GAME_SERVER_URL%/}/api/internal/events" \
     -H "Authorization: Bearer ${MAINTENANCE_TOKEN}"
   ```
3. **Bước 3 — Bật Live (hoặc tắt khẩn cấp khi cần rollback):**
   ```bash
   curl --fail-with-body -X POST "${GAME_SERVER_URL%/}/api/internal/events/ev_chroma_festival_2026_12/toggle" \
     -H "Authorization: Bearer ${MAINTENANCE_TOKEN}" \
     -H "Content-Type: application/json" \
     -d '{"enabled": true}'
   ```
   > **Tắt khẩn cấp (Kill Switch):** đổi `"enabled": false` ở lệnh trên. API `/api/events/active` sẽ ngừng trả sự kiện ngay lập tức; toàn bộ tiến độ đã ghi trước đó vẫn được bảo toàn trong `player_event_progress`.

---

## 4. Quản Lý Gift Codes Hàng Loạt (`POST /api/internal/giftcodes/*`)

### 4.1. Tạo Gift Code Chiến Dịch Chung (`Single / Campaign Code`)

Dùng cho code cộng đồng (ví dụ livestream, ra mắt bản mới, nhiều người dùng tối đa `maxTotalUses`):

```bash
curl --fail-with-body -X POST "${GAME_SERVER_URL%/}/api/internal/giftcodes" \
  -H "Authorization: Bearer ${MAINTENANCE_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "code": "PIXTEL2026OPEN",
    "campaign": "launch_dec_2026",
    "maxTotalUses": 5000,
    "minLevel": 2,
    "minAccountAgeHours": 0,
    "startsAt": "2026-12-20T00:00:00+07:00",
    "expiresAt": "2026-12-31T23:59:59+07:00",
    "rewards": {
      "gold": 350,
      "items": [
        { "defId": "pot_hp", "qty": 5 },
        { "defId": "mat_prism_shard", "qty": 3 }
      ]
    }
  }'
```

### 4.2. Sinh Hàng Loạt Code Riêng (`Bulk Create`)

Dùng cho sự kiện phát mỗi người 1 mã riêng (`maxTotalUses: 1`):

```bash
curl --fail-with-body -X POST "${GAME_SERVER_URL%/}/api/internal/giftcodes/bulk" \
  -H "Authorization: Bearer ${MAINTENANCE_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "prefix": "VIP26",
    "count": 100,
    "randomLength": 8,
    "campaign": "community_giveaway_dec",
    "maxTotalUses": 1,
    "minLevel": 3,
    "minAccountAgeHours": 24,
    "startsAt": "2026-12-20T00:00:00+07:00",
    "expiresAt": "2027-01-15T23:59:59+07:00",
    "rewards": {
      "gold": 500,
      "items": [
        { "defId": "pot_tonic", "qty": 2 },
        { "defId": "mat_quartz_shard", "qty": 4 }
      ]
    }
  }'
```

- Máy chủ tự chuẩn hóa chữ hoa, dùng bảng ký tự dễ đọc (loại `0`, `O`, `1`, `I`, `L`) để giảm lỗi gõ nhầm khi người chơi nhập.

### 4.3. Liệt Kê & Xuất Danh Sách CSV (`List` / `Export CSV`)

- Liệt kê JSON (hỗ trợ `?campaign=...&disabled=true|false&limit=200&offset=0`):
  ```bash
  curl --fail-with-body "${GAME_SERVER_URL%/}/api/internal/giftcodes?campaign=community_giveaway_dec" \
    -H "Authorization: Bearer ${MAINTENANCE_TOKEN}"
  ```
- Xuất RFC 4180 CSV (hỗ trợ cả hai đường dẫn `/api/internal/giftcodes/export` và `/api/internal/giftcodes/export.csv`):
  ```bash
  curl --fail-with-body "${GAME_SERVER_URL%/}/api/internal/giftcodes/export.csv?campaign=community_giveaway_dec" \
    -H "Authorization: Bearer ${MAINTENANCE_TOKEN}" \
    -o giftcodes-community_giveaway_dec.csv
  ```

> **Lưu ý bảo mật:** File `.csv` xuất ra chứa mã quà chưa sử dụng. Tuyệt đối **không** commit file CSV này vào repository Git; chỉ chia sẻ qua kênh phát hành nội bộ và xóa file tạm sau khi phân phối.
>
> **Phía người chơi (`POST /api/giftcodes/redeem`):** Yêu cầu `Authorization: Bearer <Supabase JWT>`, header `Idempotency-Key: <UUID>`, và body JSON `{ "code": "...", "slot": 1 }`.

### 4.4. Vô Hiệu Hóa Khẩn Cấp (`Disable Code`)

Khi phát hiện mã bị rò rỉ trước giờ G, cấu hình nhầm phần thưởng, hoặc bị khai thác bất thường:

```bash
curl --fail-with-body -X POST "${GAME_SERVER_URL%/}/api/internal/giftcodes/PIXTEL2026OPEN/disable" \
  -H "Authorization: Bearer ${MAINTENANCE_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"disabled": true}'
```

Ngay sau lệnh này, mọi request `POST /api/giftcodes/redeem` với mã đó bị chặn lập tức (`disabled`) và ghi vào `gift_code_audit_logs`. Những thư đã gửi vào `player_mailbox` trước đó vẫn nằm trong lịch sử kiểm toán để đối soát nếu cần thu hồi thủ công.

---

## 5. Truy Vấn Log Nhận Thưởng & Bảng Audit

### 5.1. Tra Cứu Qua API Quản Trị

```bash
# Xem lịch sử nhập Gift Code & audit logs (hỗ trợ cả /logs và /history; lọc code, userId, outcome, limit, offset)
curl --fail-with-body "${GAME_SERVER_URL%/}/api/internal/giftcodes/logs?code=PIXTEL2026OPEN&limit=100" \
  -H "Authorization: Bearer ${MAINTENANCE_TOKEN}"

curl --fail-with-body "${GAME_SERVER_URL%/}/api/internal/giftcodes/history?outcome=rate_limited&limit=50" \
  -H "Authorization: Bearer ${MAINTENANCE_TOKEN}"

# Xem nhật ký Sự Kiện Live (hỗ trợ cả ?eventId= và /:id/logs)
curl --fail-with-body "${GAME_SERVER_URL%/}/api/internal/events/ev_chroma_festival_2026/logs?limit=100" \
  -H "Authorization: Bearer ${MAINTENANCE_TOKEN}"
```

### 5.2. Truy Vấn Trực Tiếp Trên Supabase SQL Editor (Read-Only Audit)

**1) Thống kê lượt dùng và tỉ lệ lỗi / rate-limit của một Gift Code:**
```sql
select
  code,
  outcome,
  reason,
  count(*) as attempts,
  min(created_at) at time zone 'Asia/Ho_Chi_Minh' as first_at_vn,
  max(created_at) at time zone 'Asia/Ho_Chi_Minh' as last_at_vn
from public.gift_code_audit_logs
where code = 'PIXTEL2026OPEN'
group by code, outcome, reason
order by attempts desc;
```

**2) Kiểm tra lịch sử nhận code của một tài khoản cụ thể (kèm `mail_id`):**
```sql
select
  r.code,
  r.status,
  r.mail_id,
  r.created_at at time zone 'Asia/Ho_Chi_Minh' as redeemed_at_vn,
  m.gold_claimed,
  m.claimed_at at time zone 'Asia/Ho_Chi_Minh' as mail_claimed_at_vn
from public.gift_code_redemptions r
left join public.player_mailbox m on m.id = r.mail_id
where r.user_id = '<USER_UUID>'
order by r.created_at desc;
```

**3) Phát hiện người chơi bị kẹt quà do đầy túi (`partialClaim` trong Hòm Thư):**
```sql
select
  id as mail_id,
  user_id,
  source_kind,
  source_ref,
  title,
  jsonb_array_length(coalesce(attachments -> 'items', '[]'::jsonb)) as total_items,
  coalesce(array_length(claimed_attachment_indices, 1), 0) as claimed_items,
  gold_claimed,
  expires_at at time zone 'Asia/Ho_Chi_Minh' as expires_vn
from public.player_mailbox
where claimed_at is null
  and (expires_at is null or expires_at > now())
order by created_at desc
limit 50;
```

**4) Đối soát Điểm Danh 7 Ngày theo ngày `UTC+7`:**
```sql
select
  c.user_id,
  c.start_date_utc7,
  cl.day_index,
  cl.claim_kind,
  cl.claimed_date_utc7,
  cl.created_at at time zone 'Asia/Ho_Chi_Minh' as claimed_at_vn
from public.player_attendance_cycles c
join public.player_attendance_claims cl
  on cl.user_id = c.user_id and cl.cycle_id = c.cycle_id
where c.user_id = '<USER_UUID>'
order by cl.day_index asc;
```

**5) Kiểm tra Nhật Ký Sự Kiện (`event_logs`) & Tiến độ Đổi Quà:**
```sql
select
  event_id,
  user_id,
  log_kind,
  ref_id,
  delta,
  meta,
  created_at at time zone 'Asia/Ho_Chi_Minh' as at_vn
from public.event_logs
where event_id = 'ev_chroma_festival_2026'
order by created_at desc
limit 100;
```

---

## 6. Bảo Trì Rate-Limit, Idempotency & Xử Lý Sự Cố

### 6.1. Dọn Dẹp Idempotency Keys & Backup / Rollback Playbook

- Job `scheduled_keepalive` trong [.gitlab-ci.yml](../.gitlab-ci.yml) (hoặc Pipeline Schedule hàng ngày lúc `03:17 UTC` / `10:17 UTC+7`) tự động gọi `/healthz` và `POST /api/internal/maintenance/cleanup` với `MAINTENANCE_TOKEN`.
- Khi cần chạy tay sau một đợt sự kiện lớn (dọn các khóa `> 30 ngày` của Save, Loot, Trade, Guild Vault, Mailbox, Attendance và Events):
  ```bash
  curl --fail-with-body -X POST "${GAME_SERVER_URL%/}/api/internal/maintenance/cleanup" \
    -H "Authorization: Bearer ${MAINTENANCE_TOKEN}"
  ```
- **Áp dụng & kiểm thử Migration LiveOps trên Supabase:**
  1. Áp dụng tuần tự 4 migration Phase 7:
     - `supabase/migrations/20261204110000_phase7_mailbox.sql`
     - `supabase/migrations/20261204111000_phase7_attendance.sql`
     - `supabase/migrations/20261204112000_phase7_events.sql`
     - `supabase/migrations/20261204113000_phase7_giftcodes.sql`
  2. Chạy `supabase test db` (`supabase/tests/rls.test.sql` hiện có `plan(86)` kiểm tra cách ly RLS + chặn client gọi RPC trực tiếp).
- **Backup & Rollback khẩn cấp:**
  1. Trước khi mở sự kiện/chiến dịch lớn, chạy tay job `scheduled_backup` trong GitLab CI/CD (hoặc chạy `pg_dump` mã hóa `age`) để có snapshot mới nhất.
  2. **Rollback sự kiện lỗi:** gọi `POST /api/internal/events/:id/toggle` với `{"enabled": false}` — ẩn ngay khỏi người chơi mà vẫn giữ nguyên `player_event_progress` và `event_logs`.
  3. **Rollback Gift Code bị lộ:** gọi `POST /api/internal/giftcodes/:code/disable` với `{"disabled": true}`, sau đó tra `gift_code_redemptions` + `player_mailbox` để thu hồi thủ công thư chưa nhận (`claimed_at is null`) nếu cần.
  4. **Rollback DB mức schema:** phục hồi từ bản backup mã hóa theo quy trình `scripts/verify-restore.ps1` trong [docs/DEPLOYMENT.md](DEPLOYMENT.md).

### 6.2. Chính Sách Rate-Limit Gift Code

- **Ngưỡng mặc định:** tối đa `5` yêu cầu nhập Gift Code trong cửa sổ trượt `60` giây theo `userId` và theo khóa/IP. Vượt ngưỡng sẽ nhận HTTP `429` và không truy vấn khóa `FOR UPDATE` trên DB (bảo vệ PostgreSQL khỏi brute-force).
- **Xử lý khi người chơi báo bị `429`:** hướng dẫn đợi hết số giây `retryAfterSec` (tối đa 60 giây), kiểm tra lại đúng ký tự viết hoa và tránh bấm nút liên tục.
- **Tấn công dò mã hàng loạt:** kiểm tra `gift_code_audit_logs` theo `ip_or_key`; nếu phát hiện spam từ một tài khoản, có thể áp dụng `POST /api/internal/chat/mutes` hoặc vô hiệu hóa tạm thời chiến dịch bị nhắm tới.

### 6.3. Bảng Xử Lý Sự Cố Thường Gặp

| Triệu chứng | Nguyên nhân phổ biến | Cách kiểm tra & khắc phục |
| --- | --- | --- |
| Người chơi báo "Nhập Gift Code thành công nhưng không thấy đồ trong Túi" | Túi đồ đang đầy (`40/40`..`80/80`), quà đang nằm trong Hòm Thư hoặc mới nhận một phần (`partialClaim`). | Tra `gift_code_redemptions` + `player_mailbox`. Nhắc người chơi dọn bớt túi (bán / cất Rương Cá Nhân) rồi mở **Hòm Thư → Nhận Quà**. |
| Người chơi báo "Qua 12 giờ đêm rồi vẫn không điểm danh được ngày mới" | Thiết bị lệch giờ hoặc mới qua `00:00` ở múi giờ khác; hoặc nhầm giữa `available` và `catchup`. | Kiểm tra `start_date_utc7` và `claimed_date_utc7` theo giờ `Asia/Ho_Chi_Minh`. Giải thích ngày mới mở đúng `00:00 UTC+7`. |
| Event Task không tăng khi người chơi báo đã đánh quái | Người chơi đang chơi chế độ Guest / offline, sự kiện đã hết hạn (`endsAt`), hoặc chưa đồng bộ phiên tài khoản. | Kiểm tra `enabled` và `startsAt..endsAt` qua `GET /api/internal/events`, kiểm tra `event_logs` theo `user_id`. |
| Lỗi `409 Conflict` khi cloud save sau khi nhận quà Hòm Thư | Client chưa cập nhật `version` save mới nhất sau mutation server. | Đảm bảo client gọi `onSaveSync` từ response `/api/mail/*/claim` và đồng bộ lại save khi tải lại trang. |

### 6.4. Checklist Phát Hành LiveOps

- [ ] Toàn bộ `itemId` / `defId` trong sự kiện & gift code đều hợp lệ và tồn tại trong `ITEMS` / `EVENT_EXCLUSIVE_ITEMS`.
- [ ] Mốc `startsAt` / `endsAt` có offset `+07:00` (hoặc quy đổi UTC chính xác).
- [ ] Đã test đẩy thử sự kiện với `"enabled": false` trước khi bật `"enabled": true`.
- [ ] Đã sinh thử 1 Gift Code test với `maxTotalUses: 1`, nhập thử thành công qua Hòm Thư, và kiểm tra `gift_code_audit_logs`.
- [ ] Không có file CSV gift code hay token nội bộ nào bị đưa vào Git (`node scripts/check-secrets.mjs` PASS).
