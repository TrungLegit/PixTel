# Thiết Kế Kỹ Thuật Phase 3: Giao Dịch Ký Gửi (Trade Escrow) & Hệ Thống Bang Hội (Guilds)

> **Tài liệu thiết kế chính thức cho Phase 3** — Dựa trên khảo sát mã nguồn hiện tại tại mốc `78f6b59` (kết thúc Phase 4.1–4.3).
> **Thứ tự ưu tiên triển khai:** Trade Escrow nguyên tử → Hệ Bang Hội & Kho/Nhiệm vụ/Chat Bang → Tích hợp phím `[G]` & UI.

---

## 1. Khảo Sát Hệ Thống Hiện Tại

### 1.1. Túi Đồ, Vật Phẩm & Định Danh (`InventorySystem`, `SaveSystem`, `ITEMS`)

| Thành phần | Vị trí mã nguồn | Giá trị / Ràng buộc hiện tại | Tác động tới Phase 3 |
| --- | --- | --- | --- |
| Schema thể hiện vật phẩm | `src/data/types.ts` (`ItemInstance`), `src/data/items.ts` (`createItemInstance`) | `{ uid, defId, qty, enhanceLevel, pityBonus?, infusedElement?, bonusStats? }`. Client sinh `uid` dạng `it_<base36_ts>_<seq>`. | Khi chuyển giao trang bị giữa người chơi hoặc qua Kho Bang, server phải giữ nguyên toàn bộ thuộc tính nâng cấp/nguyên tố/dòng phụ và cấp `uid` duy nhất mới (tránh va chạm giữa 2 save). |
| Chuẩn hóa khi lưu/tải | `src/systems/saveSystem.ts` (`sanitizeItem`, `allocateUniqueUid`, `sanitizeItemList`) | `uid` dài `1..100` ký tự; trùng/lỗi bị thay bằng `repair_<scope>_<defId>_<idx>`; `qty` clamp `1..9999`; `enhanceLevel` clamp `0..10` (`0` với đồ không phải trang bị); `pityBonus` `0..100`; mỗi key trong `bonusStats` clamp `[-10000, 10000]`. | RPC giao dịch và kho bang phải tuân thủ chặt các biên này và chạy lại logic kiểm tra hợp lệ trước khi ghi `player_saves`. |
| Sức chứa & phân khu chứa đồ | `src/systems/inventorySystem.ts` (`InventorySystem`), `src/systems/saveSystem.ts` (`MAX_SAVED_ITEMS`) | `equipment`: 5 ô (`EQUIP_SLOTS`: `helmet`, `armor`, `weapon`, `boots`, `accessory`; tự di trú `ring`/`chip` cũ). `bag`: mặc định `BASE_BAG_SLOTS = 40`, nâng qua `BACKPACK_UPGRADES` (`backpackTier` `0..4`, +10 ô/cấp với giá `250/650/1400/2800 G`) tối đa `MAX_EXPANDED_BAG_SLOTS = 80`. `stash`: `MAX_STASH_SLOTS = 80` tại `STORAGE_CHEST_POS` (`{ tx: 77, ty: 82 }`). `MAX_SAVED_ITEMS = 80` cho cả `bag` và `stash`. | Kiểm tra sức chứa nhận đồ phải dùng đúng `bagCapacity` (`40..80`, mặc định suy từ `40 + backpackTier * 10`) và phân biệt item cộng dồn với trang bị. |
| Cơ chế cộng dồn (Stacking) | `src/systems/inventorySystem.ts` (`addItem`, `addExistingInstance`, `depositToStash`) | `category !== "equipment"` (`"material"` \| `"consumable"`) gộp theo `defId` thành 1 slot trong `bag`/`stash` (giới hạn `9999` khi sanitize); `"equipment"` chiếm 1 slot riêng với `qty = 1`. | Một stack 9999 nhận thêm vượt `9999` hoặc đầy slot trống phải bị từ chối ở RPC trước khi trừ bên gửi. |

### 1.2. Phân Loại Vật Phẩm Khóa / Không Thể Giao Dịch

Hiện tại `ItemDef` (`src/data/types.ts`) **chưa có** trường `tradable?: boolean` tường minh, nhưng các hệ thống khác (`shouldAutoSell` trong `src/systems/inventorySystem.ts`, `getRandomForgeInfo` trong `src/systems/forgeSystem.ts`, `pickRandomEquipByRarity` trong `src/data/items.ts`) đã sử dụng các cờ độc quyền sau:

1. **Đồ Độc Lạ chỉ rơi từ quái/Boss (`dropOnly: true`):** 16 món trong `EXOTIC_ITEMS` (`src/data/exoticItems.ts`) và `b1_wpn_chrono_disruptor`, `b1_arm_crimson_ward` (`src/data/equipments.ts`).
2. **Cổ Vật Ẩn (`isHidden: true`, `hiddenSource: "craft_only" | "boss_only"`):** 11 món trong `HIDDEN_ITEMS` (`src/data/hiddenItems.ts`) và 3 món trong `CORE_16_ITEMS` (`wp_starfall_blade`, `hm_eclipse_crown`, `ar_aegis_mantle` trong `src/data/items.ts`), gắn với tiến trình mở khóa `unlockedHiddenItems` / `unlockedHiddenRecipes`.
3. **Đồ Gacha Độc Quyền Mùa (`seasonalBannerId`):** 8 trang bị trong `SEASONAL_ITEMS` (`src/data/gacha.ts`).
4. **Chìa Khóa Rương Mùa (`gachaKeyBiome`):** 4 chìa `key_season_spring`, `key_season_winter`, `key_season_summer`, `key_season_eclipse` trong `GACHA_KEY_ITEMS` (`src/data/gacha.ts`; `depositAllMaterialsToStash()` cũng giữ riêng không cất chung nguyên liệu thường).
5. **Vũ khí khởi đầu (`STARTER_WEAPON_BY_CLASS`):** `wpn_starter`, `wpn_apprentice_staff`, `wpn_rust_daggers`, `wpn_scrap_pistol` (`src/data/equipments.ts`), được đặt vào `inv.stash` trong `startNewGame()` và bị `switchClassInTown()` (`src/game.ts`) tự động hoán đổi khi `enhanceLevel === 0 && !infusedElement`.
6. **Trang bị đang mặc (`inv.equipment[slot]`):** Đang đồng bộ trực tiếp lên Paper-Doll `PlayerNetSnapshot.equip` và chỉ số chiến đấu; bắt buộc tháo về `bag` trước khi giao dịch hoặc gửi Kho Bang.
7. **Khóa Class (`canClassEquip`):** Vũ khí luôn khóa cứng theo Class (`src/data/items.ts`); giáp/phụ kiện có thể quy định `requiredClass`. Chưa có `ItemType = "quest"` riêng (`ItemType` chỉ gồm `"equipment" | "material" | "consumable"`).

### 1.3. Tiền Tệ, Cấp Độ & Trạng Thái Chiến Đấu

- **Vàng (`inv.gold`):** Khởi tạo `30`, clamp `0..1_000_000_000` trong `sanitizeSaveData()` (`src/systems/saveSystem.ts`), chưa tự clamp khi cộng trừ trong RAM. Mọi giao dịch vàng phải kiểm tra không âm và không vượt `1_000_000_000` ở cả người gửi và người nhận.
- **Cấp độ (`player.level`):** Bắt đầu ở `1`, tăng qua `gainXp()` (`src/game.ts`), clamp `1..100` trong `sanitizeSaveData()` và `sanitizeGatewayPlayer()` (`server/coopServer.ts`).
- **Trạng thái an toàn & khóa giao tranh:**
  - `safeZone`: `MAP_CATALOG[currentMapId].safeZone && world.isInSafeTown(player.x, player.y)` (`src/game.ts`, `src/data/maps.ts`, `src/world/worldMap.ts` — chỉ `"town"` có `safeZone: true`; `src/systems/combat.ts` chặn nhận sát thương và aggro trong Town).
  - Khóa Boss & Thử thách: `activeBossLock: ActiveBossLock | null` (`triggerBossLock()`), `getActiveBoss()` (`bossActive` trong `src/ui/HUD.ts`), `activeTrial: ActiveTrialRun | null`, và quái đang `state === "aggro"`.
  - Trạng thái gục (`downed`): `player.downed` + `downedTimer` (`20s` trong Co-op); `saveGame()` trả về `false` khi `player.downed === true`.

### 1.4. Session, Gateway v2, Lưu Trữ & Ràng Buộc Đồng Bộ Save

- **Gateway WebSocket (`src/net/protocol.ts`, `server/coopServer.ts`, `server/serverConfig.ts`):**
  - `WS_PROTOCOL_VERSION = 2`, `maxPayload = 64 * 1024` (64 KB), 5 shard (`aethel-1`..`aethel-5`, tối đa `50` người/shard).
  - `allocateMapInstance(serverId, mapId)` phân bổ `<mapId>:<index>` tối đa `MAX_MAP_INSTANCE_PLAYERS = 20`.
  - `GatewaySession` lưu `userId`, `username`, `serverId`, `mapId`, `instanceId`, `player: PlayerNetSnapshot | null`, `blockedUserIds`, `mutedUntil`.
  - Client gửi `gateway_presence` chu kỳ `0.1s` (10 Hz); server rate-limit `PRESENCE_RATE_LIMIT_MS = 80` ms và cập nhật `lastPresenceAt`. Hiện server **chưa có** hàm tính khoảng cách (client dùng `42px` cho `_tryReviveNearby()`, `INTERACT_RANGE = 32px` trong `src/world/interactables.ts`, `TILE_SIZE = 16px`), và Gateway **không** mô phỏng AI quái hay `activeBossLock`.
- **Placeholder Chat Bang Hội:** `GATEWAY_CHAT_CHANNELS` (`src/net/protocol.ts`) đã có `"guild"`, `index.html` đã có tab `[data-chat-tab="guild"]`, nhưng `src/ui/ChatPanel.ts` trả về `"Chat Bang Hội chưa khả dụng."` và `server/coopServer.ts` chặn với `gateway_error`.
- **Hệ thống Lưu trữ & RPC Supabase (`supabase/migrations/20261201060000..20261204090000.sql`, `server/playerDataRepository.ts`):**
  - `profiles` (`username` `^[A-Za-z0-9_]{3,20}$`, unique `lower(username)`), `player_saves` (`(user_id, character_slot)` PK, `save_json <= 65536` bytes, `version > 0`), `save_idempotency_keys` (dọn sau 30 ngày), `player_loot_state` / `loot_roll_idempotency` / `loot_roll_logs`, `player_relationships` / `chat_reports` / `chat_mutes`.
  - Mô hình bảo mật chuẩn: bật RLS trên mọi bảng; thu hồi quyền ghi từ `anon, authenticated`; thao tác ghi đi qua server (`service_role`) gọi `SECURITY DEFINER SET search_path = public, pg_temp` RPC có kiểm tra `Idempotency-Key` UUID và `FOR UPDATE`.
- **Ràng buộc xung đột Save (`1.5s` debounce + `45s` auto-flush):**
  - `SaveSystem` (`src/systems/saveSystem.ts`) giữ `this.cloudVersion`, xếp hàng `PUT /api/save?slot=1` sau `1.5s` (`queueCloudSave()`) và `HomeScreen.ts` tự gọi `saveGame(false)` + `flushCloudSave()` mỗi `45s` với `expectedVersion = this.cloudVersion`.
  - **Hệ quả thiết kế bắt buộc:** Hiện tại client là nguồn gửi `save_json` lên cloud. Nếu Trade Escrow hoặc Guild Vault sửa trực tiếp `player_saves` trong Postgres mà không báo client, lần auto-save tiếp theo của client sẽ gửi `expectedVersion` cũ → dính `409 Conflict` (`cloudSyncStatus = "conflict"`). Do đó mọi mutation server lên `player_saves` **phải** tăng `player_saves.version = version + 1` trong transaction **và** trả về `{ save, version, updatedAt }` qua REST response + WebSocket `save_sync` để client cập nhật ngay `inv`, `saveSys.cloudVersion`, xóa `cloudPending` cũ và lưu lại local cache.

### 1.5. Xung Đột Phím Tắt `[G]` Với Đài Rương Gacha Mùa

Hiện trạng chiếm dụng phím `[G]`:
- `src/game.ts`: `if (e.code === "KeyG") this.toggleModal("gacha");`
- `src/data/worldConfig.ts` & `src/world/interactables.ts`: `GACHA_ALTAR_POS { tx: 80, ty: 86 }` dùng `[F]` để mở `"gacha"` với prompt `"[F] ★ Đài Rương Gacha Mùa [G]"`.
- `index.html` & `src/ui/HUD.ts`: `#hud-btn-gacha` (`G·GACHA`), `#slot-gacha` (key-cap `G`), và tooltip đều gắn nhãn `[G]`.
- Trong khi đó `docs/PROGRESS.md` yêu cầu Phase 3 mở Bang Hội bằng phím `[G]` (`G-key guild UI`). Vì vậy bắt buộc phải tách phím gọn gàng mà không làm mất khả năng mở Gacha.

---

## 2. Thiết Kế Trade Escrow Nguyên Tử & Idempotent (Ưu Tiên #1)

### 2.1. Luật Vật Phẩm Hợp Lệ (`src/systems/tradeRules.ts`)

Các hằng số chuẩn hóa:
- `MIN_TRADE_LEVEL = 3` (yêu cầu cấp độ nhân vật tối thiểu của cả 2 bên).
- `TRADE_MAX_DISTANCE_PX = 96` (6 tiles; `TILE_SIZE = 16`).
- `TRADE_RECONNECT_GRACE_MS = 30_000` (30 giây giữ escrow khi rớt mạng).
- `TRADE_MAX_SLOTS_PER_SIDE = 12` (tối đa 12 ô đề nghị mỗi bên trong 1 phiên).

Hàm kiểm tra tính hợp lệ `isItemTradable(defIdOrItem, { isEquipped? })`:
- **Từ chối ngay** nếu:
  1. `isEquipped === true` (đồ nằm trong `equipment[slot]` phải tháo vào `bag` trước).
  2. Không tìm thấy `def = ITEMS[defId]` hoặc `def.tradable === false`.
  3. `def.isHidden === true` (Cổ Vật Ẩn `craft_only` / `boss_only`).
  4. `def.dropOnly === true` (16 Trang bị Độc Lạ + đồ Batch-1 `dropOnly`).
  5. `Boolean(def.seasonalBannerId)` (8 Trang bị Độc Quyền Mùa).
  6. `Boolean(def.gachaKeyBiome)` (4 Chìa Rương Mùa).
  7. Thuộc `STARTER_WEAPON_BY_CLASS` ở trạng thái nguyên bản (`enhanceLevel === 0 && !infusedElement`) để không phá logic đổi vũ khí của `switchClassInTown()`.
- **Cho phép** mọi trang bị thường/rèn/boss non-hidden, vật phẩm tiêu thụ, nguyên liệu thường (giữ nguyên toàn bộ `enhanceLevel`, `pityBonus`, `infusedElement`, `bonusStats`).

Hàm `validateTradeTransfer({ senderSave, receiverSave, items, gold })`:
- Kiểm tra `0 <= gold <= 1_000_000_000` và `receiverSave.player.gold + gold <= 1_000_000_000`.
- Kiểm tra từng item được chọn tồn tại trong `senderSave.bag` với đúng `uid` và `1 <= offer.qty <= bagItem.qty <= 9999` (với `equipment`, bắt buộc `offer.qty === 1`).
- Tính sức chứa thực tế của `receiverSave.bag` theo `receiverBagCap = clamp(40, 80, receiverSave.bagCapacity ?? 40)`:
  - Nếu `def.category !== "equipment"` và `receiverSave.bag` đã có stack cùng `defId`: kiểm tra `existing.qty + offer.qty <= 9999` (không tốn thêm slot mới).
  - Nếu là `equipment` hoặc stack chưa tồn tại: cộng vào số slot cần thêm; tổng `receiverSave.bag.length - receiverOutgoingWholeSlots + incomingNewSlots <= receiverBagCap`.
- Xuất `TradeItemOffer` chứa **bản sao đầy đủ `ItemInstance`** (`uid`, `defId`, `qty`, `enhanceLevel`, `pityBonus`, `infusedElement`, `bonusStats`) để UI đối phương hiển thị kiểm tra 100% chỉ số trước khi khóa.

### 2.2. Điều Kiện Kích Hoạt, Khoảng Cách & An Toàn Giao Tranh

1. **Xác thực & Mạng:** Cả 2 đều phải đăng nhập Supabase (chặn Guest), cùng kết nối Gateway (`serverId` giống nhau), cùng `mapId` và cùng `instanceId`, presence chưa quá 5 giây, không chặn nhau (`blockedUserIds`).
2. **Cự ly (`<= 96px`):** Server tính `Math.hypot(a.x - b.x, a.y - b.y) <= TRADE_MAX_DISTANCE_PX` trên `GatewaySession.player`.
3. **Cấp độ & Sinh tồn:** Cả 2 có `level >= MIN_TRADE_LEVEL (3)`, `!downed`, `hp > 0`.
4. **Phi giao tranh (Non-combat & Non-boss-lock):**
   - Client chặn gửi/nhận lời mời khi `player.downed || activeBossLock !== null || activeTrial !== null || spawner.enemies.some(e => e.hp > 0 && e.state === "aggro")`.
   - Server kiểm tra `player.downed !== true && player.hp > 0`, cờ `inCombat !== true && bossActive !== true`, và khuyến nghị bắt buộc `session.mapId === "town"` (hoặc `WorldMap.isInSafeTown(x, y)` tại Town) vì Gateway hiện không chạy mô phỏng quái server-authoritative.

### 2.3. Lược Đồ Database & RLS (`supabase/migrations/20261204100000_phase3_trade_escrow.sql`)

```sql
create table public.trade_sessions (
  id uuid primary key default gen_random_uuid(),
  server_id text not null,
  map_id text not null,
  instance_id text not null,
  initiator_id uuid not null references public.profiles (id) on delete cascade,
  partner_id uuid not null references public.profiles (id) on delete cascade,
  status text not null check (status in (
    'pending', 'negotiating', 'locked', 'settling', 'settled', 'cancelled', 'expired', 'failed'
  )),
  offer_revision integer not null default 1 check (offer_revision >= 1),
  initiator_offer jsonb not null default '{"items":[],"gold":0}'::jsonb,
  partner_offer jsonb not null default '{"items":[],"gold":0}'::jsonb,
  initiator_locked boolean not null default false,
  partner_locked boolean not null default false,
  initiator_confirmed boolean not null default false,
  partner_confirmed boolean not null default false,
  disconnected_user_id uuid references public.profiles (id) on delete set null,
  disconnect_deadline_at timestamptz,
  expires_at timestamptz not null,
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trade_sessions_no_self check (initiator_id <> partner_id)
);

create table public.trade_escrow_holdings (
  trade_id uuid not null references public.trade_sessions (id) on delete cascade,
  owner_user_id uuid not null references public.profiles (id) on delete cascade,
  held_items jsonb not null default '[]'::jsonb,
  held_gold bigint not null default 0 check (held_gold between 0 and 1000000000),
  state text not null default 'held' check (state in ('held', 'settled', 'refunded')),
  updated_at timestamptz not null default now(),
  primary key (trade_id, owner_user_id)
);

create table public.trade_idempotency_keys (
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  trade_id uuid not null references public.trade_sessions (id) on delete cascade,
  request_hash text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key)
);

create table public.trade_audit_logs (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trade_sessions (id) on delete cascade,
  initiator_id uuid not null references public.profiles (id) on delete cascade,
  partner_id uuid not null references public.profiles (id) on delete cascade,
  initiator_items jsonb not null,
  partner_items jsonb not null,
  initiator_gold bigint not null,
  partner_gold bigint not null,
  status text not null check (status in ('settled', 'cancelled', 'expired', 'refunded', 'failed')),
  failure_reason text,
  created_at timestamptz not null default now()
);
```

**Chính sách RLS & Quyền:**
- `alter table ... enable row level security;` cho cả 4 bảng.
- `revoke all on public.trade_sessions, public.trade_escrow_holdings, public.trade_idempotency_keys, public.trade_audit_logs from anon, authenticated;`
- Cho phép người chơi đọc lịch sử của chính mình trên `trade_audit_logs`:
  `create policy "Players can read own trade logs" on public.trade_audit_logs for select to authenticated using (auth.uid() in (initiator_id, partner_id));` và `grant select on public.trade_audit_logs to authenticated;`
- Cấp toàn quyền cho `service_role`. Mọi thay đổi trạng thái escrow chỉ chạy qua `SECURITY DEFINER` RPC dành riêng cho `service_role`.

### 2.4. Cơ Chế Escrow 2 Pha, Khóa Deadlock-Free & Chống Race Condition

1. **Luồng trạng thái chuẩn:**
   - `pending` (gửi lời mời, TTL `30s`) → `negotiating` (đồng ý mở cửa sổ Trade).
   - Trong `negotiating`, mọi thay đổi `setOffer` đều tăng `offerRevision += 1` và **tự động đặt lại `initiator_locked = false`, `partner_locked = false`, `initiator_confirmed = false`, `partner_confirmed = false`** ở cả 2 phía để triệt tiêu hoàn toàn lỗi đánh tráo đồ/vàng sát giờ khóa (bait-and-switch).
   - Khi nhấn **Khóa Đề Nghị (`lockOffer`)**, client phải gửi kèm `expectedRevision`: nếu `expectedRevision !== session.offerRevision`, server từ chối ngay (`409` / `REVISION_MISMATCH`) và đồng bộ snapshot mới.
   - Khi bên đầu/cả hai khóa → gọi RPC **`lock_trade_escrow_atomic`** tách vật phẩm + vàng từ `player_saves` vào `trade_escrow_holdings` (state = `'held'`), đồng thời tăng `player_saves.version`. (Nếu một bên đổi ý mở khóa trước khi xác nhận, gọi `refund_trade_escrow_atomic` trả nguyên trạng về chủ cũ và tăng `offerRevision`.)
   - Khi cả hai đã `locked`, người chơi nhấn **Xác Nhận (`confirmTrade`)** kèm `expectedRevision` + `Idempotency-Key` UUID. Khi cả hai `confirmed`, server chạy RPC **`settle_trade_escrow_atomic`**.

2. **Thứ tự khóa chống Deadlock & Chống Dupe trong RPC (`SECURITY DEFINER`, `service_role`-only):**
   - Bước 1: `SELECT * FROM public.trade_sessions WHERE id = p_trade_id FOR UPDATE`.
   - Bước 2: Kiểm tra `trade_idempotency_keys` (nếu đã có `idempotency_key` cùng `request_hash`, trả luôn `response` đã lưu).
   - Bước 3: Khóa 2 dòng `public.player_saves` theo **thứ tự UUID tăng dần tất định**:
     ```sql
     SELECT user_id, save_json, version
       FROM public.player_saves
      WHERE character_slot = 1
        AND user_id IN (v_initiator_id, v_partner_id)
      ORDER BY user_id ASC
      FOR UPDATE;
     ```
     Thứ tự `ORDER BY user_id ASC` đảm bảo 2 giao dịch chéo (A↔B và B↔A hoặc A↔B và B↔C) không bao giờ khóa vòng tròn gây deadlock.
   - Bước 4: Xác thực lại `bagCapacity`, `0 <= gold <= 1_000_000_000`, `uid` không trùng với `equipment ∪ bag ∪ stash` của người nhận (cấp `uid` mới `tr_<gen_random_uuid()>` cho trang bị chuyển nhượng).
   - Bước 5: Cập nhật `player_saves.save_json` và **`version = version + 1`** cho cả 2 user, đánh dấu `trade_escrow_holdings.state = 'settled'`, `trade_sessions.status = 'settled'`, ghi `trade_audit_logs` + `trade_idempotency_keys`.
   - Bước 6: Nếu có lỗi ràng buộc hoặc hủy giữa chừng, **`refund_trade_escrow_atomic`** hoàn trả `held_items` / `held_gold` từ `trade_escrow_holdings` về đúng `owner_user_id` trong `player_saves` (`version = version + 1`), đánh dấu `'refunded'`, ghi log và tuyệt đối không nhân đôi vật phẩm.
   - Khi server khởi động lại, hàm `recoverIncompleteTrades()` quét các `trade_sessions` còn `status IN ('locked', 'settling')` kèm `trade_escrow_holdings.state = 'held'` để tự hoàn trả an toàn.

3. **Hủy, Mất Kết Nối & Phục Hồi (`30s` Grace Period):**
   - Nếu một bên mất kết nối WebSocket khi phiên đang ở `negotiating` hoặc `locked`: `server/tradeService.ts` chuyển trạng thái sang chờ kết nối lại (`disconnected_user_id`, `disconnect_deadline_at = now + 30_000ms`), thông báo đối phương bộ đếm ngược 30 giây.
   - Nếu kết nối lại kịp trong `30s` và `accessToken` hợp lệ: phục hồi `TradeSessionSnapshot` và mở lại modal.
   - Quá `30s` hoặc một bên bấm Hủy / rớt sang bản đồ khác / bị gục: `sweepExpiredTrades()` kích hoạt `refund_trade_escrow_atomic` trả sạch tài sản và gửi `save_sync` cho cả hai.

### 2.5. Hợp Đồng WebSocket, REST & `save_sync`

- Nâng `WS_PROTOCOL_VERSION` lên `3` (tại `src/net/protocol.ts`) để các client cũ nhận thông báo nâng cấp thay vì bỏ qua bản tin trade/guild.
- **Client → Server (WS):**
  - `trade_invite { targetUserId }`
  - `trade_respond { tradeId, accept }`
  - `trade_set_offer { tradeId, items: { uid: string; qty: number }[], gold: number }`
  - `trade_set_lock { tradeId, locked: boolean, expectedRevision: number }`
  - `trade_confirm { tradeId, expectedRevision: number, idempotencyKey: string }`
  - `trade_cancel { tradeId }`
- **Server → Client (WS):**
  - `trade_invite_received { tradeId, fromUserId, fromUsername, fromLevel, expiresAt }`
  - `trade_state { session: TradeSessionSnapshot }`
  - `trade_closed { tradeId, status: "settled" | "cancelled" | "expired" | "failed", reason?: string }`
  - `save_sync { save: SaveDataV3, version: number, updatedAt: string, reason: "trade" | "guild_create" | "guild_vault" }` → Client cập nhật `SaveSystem.applyAuthoritativeSave()` (`cloudVersion = version`, xóa `cloudPending`, ghi local save và nạp lại `InventorySystem`), loại bỏ hoàn toàn xung đột `409 Conflict`.
- **REST API:**
  - `GET /api/trades/history` (Bearer token) — đọc lịch sử `trade_audit_logs` của bản thân.

---

## 3. Thiết Kế Hệ Thống Bang Hội, Kho Bang, Nhiệm Vụ & Chat Bang

### 3.1. Lược Đồ Database & RLS

Chia làm 2 migration nối tiếp tuần tự sau Trade Escrow:

#### A. `supabase/migrations/20261204101000_phase3_guilds_core.sql`
- **`public.guilds`:**
  - `id uuid primary key default gen_random_uuid()`
  - `name text not null` (`char_length(trim(name)) between 3 and 24`), `create unique index guilds_name_lower_unique on public.guilds (lower(name))`
  - `tag text not null check (tag ~ '^[A-Z0-9]{2,5}$')`, `create unique index guilds_tag_lower_unique on public.guilds (lower(tag))`
  - `emblem jsonb not null default '{"icon":"crest_prism","color":"#5ef2ff"}'::jsonb`
  - `leader_id uuid not null references public.profiles (id)`
  - `level smallint not null default 1 check (level between 1 and 20)`
  - `xp bigint not null default 0 check (xp >= 0)`
  - `gold_treasury bigint not null default 0 check (gold_treasury between 0 and 1000000000)`
  - `vault_capacity smallint not null default 40 check (vault_capacity between 40 and 80)`
  - `join_mode text not null default 'approval' check (join_mode in ('open', 'approval', 'invite_only'))`
  - `min_level smallint not null default 1 check (min_level between 1 and 100)`
  - `motd text not null default '' check (char_length(motd) <= 240)`
  - `created_at`, `updated_at`
- **`public.guild_members`:**
  - `guild_id uuid not null references public.guilds (id) on delete cascade`
  - `user_id uuid not null unique references public.profiles (id) on delete cascade` *(ràng buộc `unique` bảo đảm 1 tài khoản chỉ thuộc tối đa 1 bang tại mọi thời điểm)*
  - `role text not null check (role in ('leader', 'officer', 'veteran', 'member'))`
  - `contribution_xp bigint not null default 0`, `contribution_gold bigint not null default 0`
  - `daily_withdraw_count smallint not null default 0`, `daily_withdraw_gold bigint not null default 0`, `withdraw_reset_date date not null default ((now() at time zone 'Asia/Ho_Chi_Minh')::date)`
  - `joined_at timestamptz not null default now()`
  - `primary key (guild_id, user_id)`
- **`public.guild_applications`:** `id uuid pk`, `guild_id`, `user_id`, `kind ('invite'|'application')`, `invited_by uuid`, `status ('pending'|'accepted'|'declined'|'cancelled'|'expired')`, `expires_at timestamptz`, `created_at`.
- **`public.guild_logs`:** `id uuid pk`, `guild_id`, `actor_id uuid`, `action text`, `details jsonb`, `created_at`.
- **`public.guild_idempotency_keys`:** `(user_id, idempotency_key)` PK, `action text`, `request_hash text`, `response jsonb`, `created_at`.

#### B. `supabase/migrations/20261204102000_phase3_guild_vault_missions.sql`
- **`public.guild_vault_items`:**
  - `uid text primary key` (hoặc `(guild_id, uid)` PK), `guild_id uuid not null references public.guilds (id) on delete cascade`, `def_id text not null`, `qty integer not null check (qty between 1 and 9999)`, `enhance_level smallint not null default 0 check (enhance_level between 0 and 10)`, `item_json jsonb not null` (lưu full `ItemInstance`), `deposited_by uuid references public.profiles (id) on delete set null`, `updated_at timestamptz`.
- **`public.guild_vault_logs`:** `id uuid pk`, `guild_id`, `user_id`, `tx_type ('deposit_item'|'withdraw_item'|'deposit_gold'|'withdraw_gold')`, `item_uid text`, `def_id text`, `qty integer`, `gold_amount bigint`, `created_at`.
- **`public.guild_missions`:** `id uuid pk`, `guild_id`, `period_type ('daily'|'weekly')`, `period_key text` (định dạng `YYYY-MM-DD` / `YYYY-Www` theo **UTC+7**), `mission_def_id text`, `progress integer not null default 0`, `target integer not null`, `completed_at timestamptz`, `claimed_at timestamptz`, `unique (guild_id, period_type, period_key, mission_def_id)`.
- **`public.guild_vault_idempotency`:** `(user_id, idempotency_key)` PK, `request_hash text`, `response jsonb`, `created_at`.

**Chính sách RLS & RPC:**
- Bật RLS trên tất cả các bảng bang hội; `revoke all` từ `anon, authenticated`; cấp quyền cho `service_role`.
- Toàn bộ thao tác nhạy cảm dùng `SECURITY DEFINER SET search_path = public, pg_temp` RPC chỉ cấp cho `service_role`:
  - `create_guild_atomic(...)`: khóa `player_saves` (`FOR UPDATE`), kiểm tra `level >= 5` & `gold >= 500`, trừ `500 G`, tăng `version + 1`, tạo `guilds` + `guild_members` (`leader`), ghi `guild_logs` + `guild_idempotency_keys`, trả về `{ guild, save, version, updatedAt }`.
  - `transfer_guild_leader_atomic(...)` & `disband_guild_atomic(...)`.
  - `guild_vault_transfer_atomic(...)`: khóa `guilds`, `guild_members`, `player_saves` (`FOR UPDATE`), tự reset `daily_withdraw_count = 0, daily_withdraw_gold = 0` nếu `withdraw_reset_date < (now() at time zone 'Asia/Ho_Chi_Minh')::date`, kiểm tra hạn mức role, luật `tradable`, sức chứa kho (`40..80`) / túi (`40..80`), giới hạn vàng `1_000_000_000`, `version + 1`, ghi `guild_vault_logs`, trả `{ vaultItems, goldTreasury, save, version, updatedAt }`.

### 3.2. Cấu Hình Bang, Chức Vụ & Ma Trận Phân Quyền (`src/data/guildConfig.ts`)

- **Điều kiện lập bang:** `GUILD_CREATE_MIN_LEVEL = 5`, `GUILD_CREATE_COST_GOLD = 500`, tên `3..24` ký tự (duy nhất không phân biệt hoa thường), tag `^[A-Z0-9]{2,5}$` (duy nhất), sức chứa thành viên tăng theo cấp bang `1..20`: `20 + (level - 1) * 2` (tối đa `58` thành viên ở LV.20).
- **Buff Bang Hội theo cấp (`GUILD_LEVEL_TABLE`):** Cộng dồn thụ động nhẹ (không phá cân bằng): `xpBonusPct` (+2%..+15%), `goldBonusPct` (+2%..+12%), `luckBonusPct` (`+0.01..+0.08` bổ trợ nhẹ vào `luckRating` khi roll loot).
- **4 Chức Vụ & Ma Trận Quyền (`hasGuildPermission`, `canManageTargetRole`):**

| Quyền (`GuildPermission`) | `leader` (Rank 4) | `officer` (Rank 3) | `veteran` (Rank 2) | `member` (Rank 1) |
| --- | :---: | :---: | :---: | :---: |
| `guild_chat` (Chat Bang) | ✓ | ✓ | ✓ | ✓ |
| `vault_deposit` (Gửi đồ/Vàng vào Kho) | ✓ | ✓ | ✓ | ✓ |
| `vault_withdraw` (Rút đồ/Vàng theo hạn mức ngày) | ✓ (`50` món / `100M` G) | ✓ (`10` món / `50.000` G) | ✓ (`3` món / `10.000` G) | ✗ (`0` / `0`) |
| `invite` (Mời người chơi) | ✓ | ✓ | ✗ | ✗ |
| `approve_application` (Duyệt/Từ chối đơn) | ✓ | ✓ | ✗ | ✗ |
| `kick` (Đuổi cấp dưới hơn) | ✓ | ✓ *(chỉ `veteran`/`member`)* | ✗ | ✗ |
| `promote_demote` (Thăng/Giáng dưới cấp mình) | ✓ *(lên tới `officer`)* | ✓ *(tối đa `veteran`)* | ✗ | ✗ |
| `claim_mission` (Nhận thưởng Nhiệm Vụ Bang) | ✓ | ✓ | ✗ | ✗ |
| `edit_settings` (Sửa MOTD / JoinMode / MinLevel) | ✓ | ✓ *(MOTD)* | ✗ | ✗ |
| `transfer_leader` (Chuyển Bang Chủ) | ✓ | ✗ | ✗ | ✗ |
| `disband` (Giải tán Bang) | ✓ | ✗ | ✗ | ✗ |

*Ràng buộc rời bang:* `leader` không thể rời bang khi còn thành viên khác — bắt buộc `transfer_leader` trước hoặc `disband` nếu chỉ còn 1 người.

### 3.3. Kho Bang, Nhiệm Vụ Bang & Bảng Xếp Hạng (`src/data/guildVaultMissionTypes.ts`, `server/guildVaultAndMissions.ts`)

1. **Kho Bang (`GuildVaultService`):**
   - Áp dụng chung bộ lọc `isItemTradable()` (tuyệt đối chặn `isHidden`, `dropOnly`, `seasonalBannerId`, `gachaKeyBiome`, vũ khí starter nguyên bản, đồ đang mặc).
   - Chống Race Condition: dùng khóa hàng Postgres (`FOR UPDATE`) và mutex theo `guildId` + `userId` trong `MemoryGuildStore` để 2 request `withdraw_item` đồng thời nhắm vào cùng `uid` hoặc vượt hạn mức ngày **chỉ có tối đa 1 request thành công**, request thứ 2 thất bại sạch không dupe.
2. **Nhiệm Vụ Bang (`GuildMissionService`):**
   - Reset theo **UTC+7 (`Asia/Ho_Chi_Minh`)** qua hàm `getUtcPlus7PeriodKeys(nowMs)` (`YYYY-MM-DD` cho Daily, `YYYY-Www` cho Weekly).
   - Catalog tối thiểu 3 nhiệm vụ Ngày + 3 nhiệm vụ Tuần thuộc 4 loại `kill_enemies`, `defeat_boss`, `mine_resources`, `guild_contribute` được server cộng dồn tiến độ (tích hợp từ sự kiện gameplay / server loot roll / đóng góp vàng), nhận thưởng idempotent cộng vào Guild XP & `gold_treasury`.
3. **Bảng Xếp Hạng (`computeGuildRankings`):** Sắp xếp tất định theo `level DESC`, `xp DESC`, `weeklyContribution DESC`, `memberCount DESC`, `createdAt ASC`.

### 3.4. Tích Hợp Kênh Chat Bang & Gateway

- Mở rộng `GatewaySession` (`server/coopServer.ts`) thêm `guildId: string | null`, `guildTag: string | null`, `guildRole: GuildRole | null` (nạp lúc `gateway_join`, tự làm mới khi gia nhập/rời/bị đuổi/giải tán).
- Trong `GuildChatRouter` & `handleGatewayChat`:
  - Cho phép `channel === "guild"` khi `session.guildId !== null`; kiểm tra `mutedUntil` và `CHAT_RATE_LIMIT_MS (1000ms)`; sanitize + lọc từ cấm.
  - Phát sóng tin nhắn tới tất cả `gatewayPeers` đang online có cùng `guildId` (**xuyên map và xuyên instance** trong cùng server để thành viên ở Town vẫn chat được với đội đang đi Ruins), bỏ qua cặp đã chặn (`blockedUserIds`).
  - Lưu lịch sử chat theo khóa riêng `guild:<guildId>` (tối đa `100` tin) và gửi kèm trong `gateway_ready`.
- Cập nhật `src/ui/ChatPanel.ts`: bỏ câu chặn cứng ở `getChatUnavailableMessage("guild")`, thay bằng kiểm tra `gatewayConnected && hasGuild` (nếu chưa có bang trả về `"Hãy gia nhập hoặc lập Bang Hội [G] để dùng chat Bang."`).
- Bổ sung `guildTag?: string` tùy chọn vào `PlayerNetSnapshot` (`src/net/protocol.ts`) để hiển thị `[TAG]` trên đầu nhân vật (`src/game.ts`).

### 3.5. API REST & WebSocket Cho Bang Hội

- **REST (`Authorization: Bearer <token>`, mutation kèm `Idempotency-Key` UUID):**
  - `GET /api/guilds?q=...&joinMode=...` & `GET /api/guilds/rankings`
  - `POST /api/guilds` *(tạo bang; trả về `{ guild, save, version, updatedAt }`)*
  - `GET /api/guilds/:id`, `PATCH /api/guilds/:id`, `DELETE /api/guilds/:id` *(giải tán)*
  - `POST /api/guilds/:id/apply`, `POST /api/guilds/:id/invite`, `POST /api/guilds/:id/applications/:appId/respond`
  - `POST /api/guilds/:id/kick`, `POST /api/guilds/:id/role`, `POST /api/guilds/:id/transfer`, `POST /api/guilds/:id/leave`
  - `POST /api/guilds/:id/vault` (`deposit_item | withdraw_item | deposit_gold | withdraw_gold` → trả `{ vault, save, version, updatedAt }`)
  - `GET /api/guilds/:id/missions`, `POST /api/guilds/:id/missions/:missionId/claim`
  - `GET /api/guilds/:id/logs`
- **WebSocket đẩy realtime:** `guild_event` (cập nhật roster/role/application/vault/missions/disband cho thành viên đang online) và `save_sync`.

---

## 4. Giải Pháp Cùng Tồn Tại Phím `[G]` & Tích Hợp UI

### 4.1. Phân Tách Phím Tắt An Toàn (`[G]` → Bang Hội, `[K]` / `[F]` → Gacha)

| Chức năng | Phím hiện tại | Phím mới đề xuất | Điểm truy cập giữ nguyên / bổ sung |
| --- | --- | --- | --- |
| **Bang Hội (`GuildModalUI`)** | *(Chưa có)* | **`[G]` (`KeyG`)** | Thêm nút `#hud-btn-guild` (`G·BANG`) vào `.hud-toolbar-row-primary` trong `index.html`; Guest vẫn mở được xem thông báo yêu cầu đăng nhập / BXH. |
| **Đài Rương Gacha (`GachaModalUI`)** | `[G]` (`KeyG`) | **`[K]` (`KeyK`)** *(Kho Báu / Keys)* | **Giữ nguyên 100%** tương tác `[F]` tại `GACHA_ALTAR_POS { tx: 80, ty: 86 }`, nút `#hud-btn-gacha` và `#slot-gacha` dưới thanh đáy (chỉ đổi nhãn key-cap `G` → `K`). |
| **Giao Dịch (`TradeModalUI`)** | *(Chưa có)* | *(Không chiếm phím tắt mới)* | Mở qua click/tương tác `[F]` người chơi đứng gần (`<= 96px`), nút tên người chơi trong `ChatPanel`, lệnh `/trade <username>`, hoặc thẻ thông báo lời mời đến. |

**Danh sách file sẽ cập nhật ở bước tích hợp cuối (`p3-shepherd`):**
1. `src/game.ts`: `KeyG` → `this.toggleModal("guild")`, `KeyK` → `this.toggleModal("gacha")`, mở rộng `ModalId` thêm `"trade" | "guild"`.
2. `index.html`: đổi key-cap/tooltip `#slot-gacha` & `#hud-btn-gacha` sang `[K]`, thêm nút `#hud-btn-guild` (`G·BANG`).
3. `src/ui/HUD.ts`: gắn click `#hud-btn-guild`, cập nhật tooltip Gacha từ `[G]` → `[K]`.
4. `src/world/interactables.ts`: sửa prompt của `gacha_altar` thành `"[F] ★ Đài Rương Gacha Mùa [K]"`.
5. `src/ui/GachaModal.ts` & `src/main.ts`: cập nhật chú thích `[K]` (nếu hiển thị) và lazy-import `TradeModalUI` / `GuildModalUI`.

### 4.2. Kiến Trúc UI (`src/ui/TradeModal.ts`, `src/ui/GuildModal.ts`, `src/ui/tradeGuildStyles.ts`)

- Dùng chung bộ quy chuẩn 16-bit (`#0e1320`, viền pixel, nút cảm ứng `min-height: 40px` cho Mobile landscape).
- **`TradeModalUI`:** Thẻ lời mời đến (đồng ý/từ chối + đếm ngược), giao diện 2 cột (Của Bạn / Đối Phương), bộ lọc túi đồ đánh dấu rõ đồ khóa (`Độc Lạ` / `Ẩn` / `Theo Mùa` / `Chìa Khóa`), gắn `data-review-def` + `data-review-uid` để `ItemReviewTooltip` kiểm tra toàn bộ chỉ số (`+N`, `infusedElement`, `bonusStats`), banner cảnh báo khi `offerRevision` đổi (`"Đề nghị đã thay đổi — cần khóa lại!"`) và banner đếm ngược `30s` khi đối phương rớt mạng.
- **`GuildModalUI`:** Màn hình Guest/Offline, màn hình Tìm kiếm / Tạo Bang (`Cấp >= 5` & `500 G`) cho người chưa vào bang, và 5 tab đầy đủ cho thành viên: **Thành Viên (`members`)**, **Kho Bang (`vault`)**, **Nhiệm Vụ (`missions`)**, **Nhật Ký (`logs`)**, **Cài Đặt (`settings`)**.

---

## 5. Lộ Trình Thực Thi & Tiêu Chí Kiểm Thử Phase 3

```mermaid
flowchart LR
  P31["Item 1: Thiết kế & Hợp đồng (docs/TRADE_AND_GUILD_DESIGN.md)"] --> P3A["Item 2-4: Trade Escrow (tradeRules + Migration + TradeService + TradeClient)"]
  P31 --> P3B["Item 5-6: Guild Core (guildConfig + Migration + GuildService + GuildClient)"]
  P31 --> P3C["Item 7-8: Vault, Missions & Guild Chat (Migration + Services + Router)"]
  P31 --> P3D["Item 9: TradeModalUI & GuildModalUI + Styles"]
  P3A --> P3E["Tích hợp CoopServer/Game/HUD/Chat + Suite Kiểm thử & Nghiệm thu (Item 10)"]
  P3B --> P3E
  P3C --> P3E
  P3D --> P3E
```

**Checklist kiểm thử bắt buộc khi tích hợp (`Item 10`):**
1. **Trade Dupe & Rollback:** Lỗi DB giữa lúc `settle` hoặc `lock`, hủy ngang, hết hạn → hoàn 100% vật phẩm/vàng về đúng chủ, tổng số lượng đồ & vàng bảo toàn tuyệt đối.
2. **Trade Race & Reconnect:** Hai bên đổi đề nghị cùng lúc → `offerRevision` chặn khóa nhầm; rớt mạng trong 30s giữ escrow và phục hồi, quá 30s tự hoàn đồ; `save_sync` cập nhật `cloudVersion` không dính `409`.
3. **Tradable & Eligibility:** Chặn `dropOnly`, `isHidden`, `seasonalBannerId`, `gachaKeyBiome`, đồ đang mặc, `level < 3`, khoảng cách `> 96px`, `downed` / `bossActive` / `inCombat`, túi đầy `> bagCapacity` (`40..80`), vàng vượt `1_000_000_000`.
4. **Guild Permissions & Concurrency:** Xác minh biên quyền 4 cấp (`leader/officer/veteran/member`), 2 request rút cùng 1 vật phẩm / vượt hạn mức ngày UTC+7 chạy song song → tối đa 1 thành công, không dupe; reset hạn mức khi qua `00:00 UTC+7`.
5. **Guild Chat & Hotkey `[G]`:** Tin nhắn `guild` chỉ tới thành viên cùng `guildId`, tôn trọng `blockedUserIds`/`mutedUntil`; phím `[G]` mở Guild UI, phím `[K]` và `[F]` tại Đài Gacha mở Gacha UI mượt mà.
