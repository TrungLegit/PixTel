# Thiết Kế Kỹ Thuật Phase 7: Hòm Thư Bền Vững, Điểm Danh UTC+7, Sự Kiện Live & Gift Code

> **Tài liệu khảo sát & thiết kế chính thức cho Phase 7 (Item 1)** — Dựa trên kiểm toán mã nguồn thực tế tại mốc `d9655ec` (sau Phase 4 `15/15` và thiết kế Phase 3).
> **Luồng phát thưởng chuẩn (Reward Pipeline):** `Điểm Danh 7 Ngày / Sự Kiện / Gift Code` → **Hòm Thư (`player_mailbox`)** → **Nhận vào Túi đồ (`claim_player_mail_atomic`)** an toàn ngay cả khi túi đầy.

---

## 1. Khảo Sát Hiện Trạng Mã Nguồn (Phase 7 Audit)

### 1.1. Mốc Tạo Tài Khoản `created_at` (`auth.users` & `public.profiles`)

| Thành phần | Vị trí mã nguồn | Hiện trạng tại `d9655ec` | Gap & Giải pháp cho Phase 7 |
| --- | --- | --- | --- |
| Bảng `public.profiles` | `supabase/migrations/20261201060000_player_profiles_and_cloud_saves.sql` (L1–8) | Có cột `created_at timestamptz not null default now()` gắn khóa ngoại `id uuid primary key references auth.users (id) on delete cascade`. Trigger `on_auth_user_created_profile` (`create_player_profile()`) tự tạo dòng `profiles` ngay khi user đăng ký `auth.users`. | Dùng `profiles.created_at` (hoặc `coalesce(profiles.created_at, auth.users.created_at)` ở RPC/service_role) làm nguồn sự thật duy nhất để tính tuổi tài khoản (`min_account_age_hours`) cho Gift Code. |
| API `/api/me` & Repository | `server/coopServer.ts` (L419–426, L602–605), `server/playerDataRepository.ts` (L189–199) | `playerContext()` gọi `accountVerifier.getUserId(token)` rồi `repository.getUsername(userId)`. `SupabasePlayerDataRepository.getUsername()` chỉ `select("username")` từ `profiles`, **chưa** lấy `created_at`. | Bổ sung `getAccountCreatedAt(userId)` / `getProfileSummary(userId)` qua `service_role` (hoặc truyền vào RPC `redeem_gift_code_atomic` để Postgres kiểm tra trực tiếp `now() - profiles.created_at >= make_interval(hours => min_account_age_hours)`). **Cấm tin** `createdAt` do client gửi. |
| Chế độ Khách (Guest) | `src/systems/saveSystem.ts` (`isGuestMode`), `src/net/accountClient.ts` | Guest không có Supabase `userId` và không có bearer token. | Các modal UI (Hòm Thư, Điểm Danh, Sự Kiện, Gift Code) phải nhận diện `isGuest`, khóa thao tác nhận thưởng/nhập code và hiển thị lời nhắc đăng nhập tài khoản PixTel. |

### 1.2. Túi Đồ, Sức Chứa `bagCapacity` (`40..80`) & Luật Cộng Dồn (`Stacking`)

| Thành phần | Vị trí mã nguồn | Giá trị / Ràng buộc thực tế | Ảnh hưởng tới Phase 7 |
| --- | --- | --- | --- |
| Giới hạn ô túi đồ | `src/systems/inventorySystem.ts` (L29–91, L202–243, L378–397) | `BASE_BAG_SLOTS = 40`, nâng cấp qua `BACKPACK_UPGRADES` (`backpackTier` `0..4`, +10 ô/cấp với giá `250/650/1400/2800 G`) tối đa `MAX_EXPANDED_BAG_SLOTS = 80`. `MAX_STASH_SLOTS = 80`. | Mọi phép kiểm tra chỗ trống nhận quà trên server bắt buộc đọc `bagCapacity` thực tế của save (`40..80`, mặc định suy từ `40 + backpackTier * 10`). |
| Chuẩn hóa Save | `src/systems/saveSystem.ts` (L25, L144–181, L295–361) | `MAX_SAVED_ITEMS = 80`; `sanitizeItem()` ép `qty` trong `1..9999`, `enhanceLevel` trong `0..10` (`0` với non-equipment), `pityBonus` `0..100`, `bonusStats` trong `[-10000, 10000]`, `uid` duy nhất `1..100` ký tự; `gold` trong `0..1_000_000_000`; `player_saves` giới hạn tổng JSON `<= 65536` bytes (`64 KB`). | Khi chèn vật phẩm từ Hòm Thư vào `save.bag`, server phải giữ nguyên các biên `sanitizeSaveData`, sinh `uid` mới không trùng, và kiểm tra kích thước JSON `<= 65536` bytes trước khi ghi `player_saves`. |
| Quy tắc Stack (`addItem` / `addExistingInstance`) | `src/systems/inventorySystem.ts` (L274–305) | Nếu `def.category !== "equipment"` (`"material"` hoặc `"consumable"`): gộp vào slot `bag` đã có cùng `defId` (không tốn thêm slot mới, tối đa `9999`/stack khi sanitize). Nếu chưa có stack, tốn `1` slot (nếu `bag.length < bagCapacity`). Nếu `def.category === "equipment"`: **không gộp**, mỗi món chiếm `1` slot riêng (`qty = 1`). | Khi túi đầy `40/40` hoặc `80/80`: **Vàng** và **vật phẩm cộng dồn trùng `defId` đã có sẵn trong túi (còn dư trong trần `9999`)** vẫn nhận được an toàn; mọi **trang bị** hoặc vật phẩm cần slot mới **bắt buộc phải giữ lại trong Hòm Thư (`claimed_attachment_indices` không đánh dấu)** — tuyệt đối không ghi đè hoặc làm rơi mất quà. |
| Xung đột `version` Cloud Save | `src/systems/saveSystem.ts` (`cloudVersion`, `queueCloudSave` 1.5s), `src/ui/HomeScreen.ts` (auto-flush 45s) | Client gửi `PUT /api/save?slot=1` kèm `expectedVersion`. Server tăng `player_saves.version = version + 1` trong `save_player_save()`. | Khi nhận thư (`POST /api/mail/:id/claim`, `/api/mail/claim-all`) hoặc nhận điểm danh làm thay đổi `save`, server **phải** tăng `version` trong Postgres **chỉ khi** có vàng/vật phẩm thực sự được chuyển vào `save`, và trả `{ save, version, updatedAt }` để client gọi `onSaveSync` tránh lỗi `409 Conflict`. |

### 1.3. Thẩm Quyền Thời Gian Máy Chủ `UTC+7` (`Asia/Ho_Chi_Minh`)

- **Hiện trạng:** `server/coopServer.ts` và `server/playerDataRepository.ts` đang dùng `Date.now()` (UTC epoch) cho `reportLimits`, `chat_mutes.expires_at`, và `now()` trong SQL (`cleanup_expired_*` trừ `interval '30 days'`). Chưa có chuẩn ngày lịch theo múi giờ Việt Nam.
- **Chuẩn bắt buộc cho Phase 7:**
  - Việt Nam dùng múi giờ `Asia/Ho_Chi_Minh` (`UTC+7`, không có quy ước giờ mùa hè DST), lệch cố định `UTC7_OFFSET_MS = 7 * 60 * 60 * 1000`.
  - Mọi phép tính ngày điểm danh (reset lúc `00:00:00 UTC+7` = `17:00:00Z` hôm trước) và kiểm tra khung giờ Sự Kiện / Gift Code phải dùng:
    - Ở PostgreSQL: `(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date` và `now()`.
    - Ở Node server: `nowProvider: () => number` (mặc định `Date.now`) kết hợp `getUtcPlus7DateKey(nowMs)`.
  - **Cấm tuyệt đối** đọc trường ngày/giờ từ HTTP request body, query string hoặc header do client gửi lên để mở khóa ngày điểm danh hoặc gia hạn sự kiện/code.

### 1.4. Xác Thực Quản Trị (`MAINTENANCE_TOKEN`), Rate-Limit & Idempotency (`coopServer.ts`)

| Cơ chế | Hiện trạng tại `server/coopServer.ts` | Áp dụng cho Phase 7 |
| --- | --- | --- |
| Xác thực Admin | `hasMaintenanceAccess(req)` (L427–434) lấy `Bearer <token>` từ header `Authorization` và so sánh **constant-time** bằng `timingSafeEqual` với `options.maintenanceToken ?? process.env.MAINTENANCE_TOKEN ?? ""`. Đang bảo vệ `/api/internal/maintenance/cleanup` và `/api/internal/chat/mutes`. | Toàn bộ Admin API Phase 7 (`/api/internal/events*`, `/api/internal/giftcodes*`) tái sử dụng `hasMaintenanceAccess(req)` và bắt buộc `secureRequest` (HTTPS trên production, loopback cho test local). Không gắn secret admin vào code client (`VITE_*`). |
| Idempotency-Key | `isUuid()` (L240–242) + header `Idempotency-Key` trong `Access-Control-Allow-Headers` (L468). Đã có `save_idempotency_keys` và `loot_roll_idempotency` kèm cleanup 30 ngày. | Mọi endpoint mutation của người chơi (`claim` thư, `claim-all`, `attendance/claim`, `events/*/claim`, `events/*/shop/*/buy`, `giftcodes/redeem`) đều bắt buộc có `Idempotency-Key` UUID, xử lý nối tiếp qua user mutex trên Node và lưu kết quả trong bảng idempotency Postgres. |
| Rate-Limit | Đã có `reportLimits` in-memory cửa sổ trượt 1 giờ (`5` lần/giờ → `429`) ở `/api/chat/report` (L701–714). | Gift Code `/api/giftcodes/redeem` áp dụng **sliding window rate-limit** theo `userId` và theo `ip/key` (mặc định tối đa `5` lần thử thất bại/tổng trong `60` giây, trả HTTP `429` kèm thông báo tiếng Việt rõ `retryAfterSec`) và ghi mọi lần thử vào `gift_code_audit_logs`. |

---

## 2. Kiến Trúc Tổng Thể & Chuỗi Luồng Dữ Liệu Phase 7

```text
[ Điểm Danh 7 Ngày ] ──┐
[ Nhiệm Vụ / Mốc Event ]─┼──▶ [ Hòm Thư Bền Vững (player_mailbox) ] ──▶ [ claim_player_mail_atomic ]
[ Shop Sự Kiện ] ────────┤         (lưu vĩnh viễn tới expires_at)              │
[ Đổi Gift Code ] ───────┘                                                     ├─▶ Đủ chỗ / Stack trùng -> vào save.bag + gold (+version)
                                                                               └─▶ Túi đầy (40..80) -> giữ nguyên item chưa nhận trong thư
```

### Nguyên Tắc Bảo Toàn Dữ Liệu & Bảo Mật RLS

1. **RLS mặc định đóng chặt:** Mọi bảng Phase 7 bật `ENABLE ROW LEVEL SECURITY`, `REVOKE ALL` từ `public, anon, authenticated`.
2. **Chỉ đọc chính mình:** Người chơi (`authenticated`) chỉ được `SELECT` tối đa dữ liệu của chính `auth.uid() = user_id` (`player_mailbox`, `player_attendance_claims`, `player_event_progress`); bảng sự kiện `live_events` chỉ mở `SELECT` các dòng `enabled = true`; toàn bộ bảng cấu hình/log nhạy cảm (`gift_codes`, `gift_code_audit_logs`, `*_idempotency_keys`) chặn hoàn toàn `anon, authenticated`.
3. **Ghi nguyên tử qua `service_role`:** Mọi mutation đi qua Node API (`coopServer.ts`) gọi RPC `SECURITY DEFINER SET search_path = public, pg_temp` đã `GRANT EXECUTE ... TO service_role`, dùng `SELECT ... FOR UPDATE` chống race condition.

---

## 3. Thiết Kế Chi Tiết Từng Phân Hệ

### 3.1. Hòm Thư Bền Vững (`Mailbox` — Item 2)

- **Lược đồ DB (`supabase/migrations/20261204110000_phase7_mailbox.sql`):**
  - `public.player_mailbox`: `id uuid PK`, `user_id uuid FK profiles(id)`, `source_kind text` (`system | attendance | event | giftcode | compensation`), `source_ref text`, `title text`, `body text`, `attachments jsonb` (`{ gold?: number, items?: { defId, qty, enhanceLevel?, infusedElement?, bonusStats? }[] }`), `claimed_attachment_indices int[] default '{}'`, `gold_claimed boolean default false`, `read_at timestamptz`, `claimed_at timestamptz`, `expires_at timestamptz`, `created_at timestamptz default now()`.
  - `public.mailbox_idempotency_keys`: PK `(user_id, idempotency_key)`, `response jsonb`, `created_at timestamptz default now()`.
- **Hợp đồng `claimMail` & `claimAllEligible`:**
  - Từ chối thư hết hạn (`now >= expiresAt`) bằng HTTP `410` và thư đã nhận toàn bộ (`goldClaimed && claimedAttachmentIndices.length === items.length`).
  - Khóa `player_mailbox` và `player_saves` (`FOR UPDATE`), thử cộng `gold` (clamp `1_000_000_000`) và duyệt từng attachment chưa có trong `claimed_attachment_indices`:
    - Nếu `ITEMS[defId].category !== "equipment"`: ưu tiên gộp vào stack có sẵn trong `save.bag` nếu `existing.qty + item.qty <= 9999`; nếu chưa có stack thì kiểm tra `bag.length < bagCapacity`.
    - Nếu `ITEMS[defId].category === "equipment"`: chỉ nhận khi `bag.length < bagCapacity`, tạo `ItemInstance` với `uid` mới duy nhất.
    - Bất kỳ vật phẩm nào **không thể xếp vừa** giữ nguyên chỉ số index ở ngoài `claimed_attachment_indices`, trả `partialClaim = true`, `fullyClaimed = false`, `remainingItems`, và UI hiển thị banner: `"Túi đầy! Vật phẩm chưa nhận vẫn an toàn trong Hòm Thư."`.
  - Chỉ tăng `player_saves.version` khi `claimedGold > 0 || claimedItems.length > 0`.
- **REST Endpoints:**
  - `GET /api/mail`
  - `POST /api/mail/:id/read`
  - `POST /api/mail/:id/claim` (yêu cầu `Idempotency-Key`)
  - `POST /api/mail/claim-all` (yêu cầu `Idempotency-Key`)

### 3.2. Điểm Danh Tân Thủ 7 Ngày UTC+7 (`7-Day Attendance` — Item 3 & 4)

- **Lược đồ DB (`supabase/migrations/20261204111000_phase7_attendance.sql`):**
  - `public.player_attendance_cycles`: PK `(user_id, cycle_id)` (mặc định `'beginner_7d'`), `start_date_utc7 date`, `updated_at timestamptz`.
  - `public.player_attendance_claims`: `id uuid PK`, `user_id uuid`, `cycle_id text`, `day_index smallint check (day_index between 1 and 7)`, `claim_kind text check (claim_kind in ('daily', 'catchup'))`, `claimed_date_utc7 date`, `rewards jsonb`, `idempotency_key uuid`, `created_at timestamptz`, **ràng buộc duy nhất `UNIQUE (user_id, cycle_id, day_index)`**.
- **Quy tắc lịch & Thưởng Class-Aware:**
  - Khi người chơi mở lần đầu, server khởi tạo `start_date_utc7 = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`.
  - Ngày mở khóa hiện tại: `unlockedDayIndex = clamp(1, 7, diffUtcPlus7Days(startDateUtc7, serverNowMs) + 1)`.
  - Trạng thái từng ngày `1..7`:
    - `claimed`: đã có dòng trong `player_attendance_claims`.
    - `available`: `dayIndex === unlockedDayIndex` (hoặc ngày hợp lệ trong cửa sổ hiện tại chưa nhận miễn phí).
    - `catchup_available`: `dayIndex < unlockedDayIndex` và chưa nhận; yêu cầu trả `ATTENDANCE_CATCHUP_COST_GOLD` (ví dụ `50` Vàng/ngày bù), UI hiển thị hộp thoại xác nhận chi phí trước khi gửi.
    - `locked_future`: `dayIndex > unlockedDayIndex` — chặn cứng trên server (`403`).
  - **Thưởng tăng tiến & Thích ứng Class:**
    - Ngày 1–2, 4–6: tăng dần Vàng, Bình Máu (`pot_hp`, `pot_hp_greater`), Tinh Chất Thể Lực (`pot_stamina`), Mảnh Lăng Kính (`mat_prism_shard`).
    - **Ngày 3 & Ngày 7 (Cột mốc Class-Aware):** phân giải qua `resolveClassReward(classId, ...)` (trong `src/data/items.ts`) cho cả 4 Class (`prism_knight`, `chroma_mage`, `bit_rogue`, `pixel_tinker`) — ví dụ Ngày 3 vũ khí Thảo Nguyên (`meadow_weapon` hoặc giáp/phụ kiện T2), Ngày 7 vũ khí Thạch Anh (`quartz_weapon`) / vật phẩm T3–T4 kèm Mảnh Lăng Kính & Vàng.
    - Quà được phát qua `MailboxDeliveryPort` để ngay cả khi túi đầy, quà điểm danh vẫn an toàn 100% trong Hòm Thư.
- **REST Endpoints:**
  - `GET /api/attendance?classId=...`
  - `POST /api/attendance/claim` (`{ dayIndex, kind, classId }` + `Idempotency-Key`)

### 3.3. Hệ Thống Sự Kiện Live, Shop Giới Hạn & Admin JSON (`Events` — Item 5 & 6)

- **Định nghĩa Dữ liệu (`src/data/eventItems.ts`, `src/data/eventDefinitions.ts`):**
  - Tách riêng 3–4 vật phẩm độc quyền sự kiện (`EVENT_EXCLUSIVE_ITEMS`, gắn `eventOnly: true`, `tradable: false` — không rò rỉ vào rớt quái thường/trade).
  - Tiền tệ sự kiện riêng theo event (VD: `"Cánh Hoa Sắc Quang"` — `chroma_petals`).
  - Schema JSON `GameEventDefinition`: `id`, `title`, `subtitle`, `bannerColor`, `startsAt`, `endsAt`, `enabled`, `currencyName`, `tasks` (`kill_enemies`, `defeat_boss`, `mine_resources`, `trigger_reactions`, `complete_coop`), `milestones` (`pointsRequired`, `rewards`), `shopItems` (`offerId`, `itemId`, `qty`, `cost`, `purchaseLimitPerUser`, `minLevel?`).
  - Hàm `validateEventDefinitionJson(raw)` kiểm tra nghiêm ngặt kiểu dữ liệu, `startsAt < endsAt`, ID hợp lệ, `itemId` tồn tại trước khi lưu.
- **Lược đồ DB (`supabase/migrations/20261204112000_phase7_events.sql`):**
  - `public.live_events`, `public.player_event_progress` (bộ đếm task, `currency_balance`, `points`, `claimed_task_ids`, `claimed_milestone_ids`, `shop_purchases` JSONB), `public.event_idempotency_keys`, `public.event_logs`.
- **Chống Gian Lận Nhiệm Vụ (Server-Counted Real Actions):**
  - Tiến độ task **chỉ** tăng thông qua hook hành động thực phía server (`recordRealAction(userId, actionKind, count, sourceMeta)` gắn vào server loot/boss/coop/gateway hooks) khi `startsAt <= serverNow <= endsAt` và áp dụng sanity cap mỗi lượt. Không cung cấp endpoint cho client tự POST tiến độ nhiệm vụ.
  - Mua vật phẩm trong `Event Shop` kiểm tra `currencyBalance >= cost * qty`, `purchasedCount < purchaseLimitPerUser`, `playerLevel >= minLevel` dưới khóa user mutex + `Idempotency-Key`, và phát vật phẩm qua Hòm Thư nếu túi đầy.
- **REST Endpoints:**
  - Player: `GET /api/events/active`, `POST /api/events/:id/tasks/:taskId/claim`, `POST /api/events/:id/milestones/:milestoneId/claim`, `POST /api/events/:id/shop/:offerId/buy`.
  - Admin (`MAINTENANCE_TOKEN`): `GET /api/internal/events`, `POST /api/internal/events`, `POST /api/internal/events/:id/toggle`.

### 3.4. Hệ Thống Gift Code, Rate-Limit & Quản Trị Hàng Loạt (`Gift Codes` — Item 7 & 8)

- **Lược đồ DB (`supabase/migrations/20261204113000_phase7_giftcodes.sql`):**
  - `public.gift_codes`: `code text PK` (uppercase trimmed), `campaign text`, `rewards jsonb`, `max_total_uses integer check (max_total_uses > 0)`, `used_count integer default 0 check (used_count <= max_total_uses)`, `min_level smallint default 1`, `min_account_age_hours integer default 0`, `starts_at timestamptz`, `expires_at timestamptz`, `disabled boolean default false`, `disabled_at timestamptz`, `created_at timestamptz default now()`.
  - `public.gift_code_redemptions`: `id uuid PK`, `code text FK`, `user_id uuid FK profiles`, `status text`, `mail_id uuid`, `idempotency_key uuid`, `created_at`, **`UNIQUE (code, user_id)`**.
  - `public.gift_code_audit_logs`: `id uuid PK`, `code text`, `user_id uuid`, `outcome text`, `reason text`, `ip_or_key text`, `created_at`.
- **Chống Race Condition & Lạm Dụng:**
  - Rate-limit trượt theo `userId` và IP/key: tối đa 5 lần thử/phút (`429` + `retryAfterSec`).
  - Chuẩn hóa mã: `trim().toUpperCase()`, kiểm tra `^[A-Z0-9_-]{4,32}$`.
  - Transaction khóa `SELECT * FROM public.gift_codes WHERE code = $1 FOR UPDATE`: kiểm tra `disabled`, `starts_at`, `expires_at`, `used_count < max_total_uses`, `playerLevel >= min_level`, `(now() - profiles.created_at) >= min_account_age_hours`, và chưa tồn tại trong `gift_code_redemptions (code, user_id)`.
  - Phát quà qua Hòm Thư (`player_mailbox`), lưu `mail_id` vào `gift_code_redemptions` và ghi nhận kết quả (cả thành công lẫn thất bại) vào `gift_code_audit_logs`.
- **Công Cụ Quản Trị (`MAINTENANCE_TOKEN`):**
  - Sinh đơn lẻ hoặc hàng loạt với bảng ký tự không nhập nhằng (loại bỏ `0/O/1/I/L`), cấu hình prefix, số lượng, hạn dùng, giới hạn lượt; vô hiệu hóa tức thì (`disabled = true`); xuất CSV cho đội vận hành; tra cứu log nhận thưởng & audit.
- **REST Endpoints:**
  - Player: `POST /api/giftcodes/redeem` (yêu cầu `Idempotency-Key` + bearer token user).
  - Admin (`MAINTENANCE_TOKEN`): `POST /api/internal/giftcodes`, `POST /api/internal/giftcodes/bulk`, `POST /api/internal/giftcodes/:code/disable`, `GET /api/internal/giftcodes/export`, `GET /api/internal/giftcodes/logs`.

---

## 4. Thiết Kế Giao Diện 16-Bit & Responsive Mobile Landscape

- **Style Injector (`src/ui/liveOpsStyles.ts`):**
  - Inject idempotent thẻ `<style id="pixtel-liveops-styles">`, kế thừa bảng màu PixTel (`#0b0a14`, `#151424`, `#1d1c30`, `#4be8ff`, `#ffe066`, `#44ee88`, `#ff3b5c`), viền pixel sắc nét 2px không blur shadow.
  - Mọi nút thao tác, thẻ chọn, ô nhập code đều đảm bảo vùng chạm **`min-height: 40px`** trên mobile landscape (`@media (max-width: 960px), (max-height: 540px)`), lưới tự động thu gọn về 1–2 cột.
- **Ba Modal Độc Lập (`MailboxModalUI`, `AttendanceModalUI`, `EventModalUI`):**
  - Sử dụng thuộc tính `data-review-def="<itemId>"` trên mọi phần thưởng vật phẩm để tương thích trực tiếp với `ItemReviewTooltip` hiện có.
  - Giao tiếp qua callback interface thuần TypeScript (`onClaimMail`, `onClaimDay`, `onClaimTask`, `onClaimMilestone`, `onBuyShopOffer`, `onRedeemGiftCode`), giúp test UI chạy độc lập không cần backend thật và giúp `p7-shepherd` đấu nối gọn vào `HUD.ts` / `game.ts`.
