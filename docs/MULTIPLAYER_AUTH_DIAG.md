# Chẩn Đoán & Tái Hiện Lỗi — Đăng Nhập Tài Khoản & Multiplayer (PIX​TEL)

> Tài liệu chẩn đoán Phase ƯU TIÊN — thực hiện trên nhánh `main` (`af10020`) trước khi áp dụng các bản vá cho Auth (PR 1) và Multiplayer (PR 2).  
> **Nguyên tắc bảo mật:** Không in, log hoặc commit bất kỳ secret/key/token nào từ `.env`.

---

## 1. Kiểm Tra Môi Trường & Cấu Hình (Environment & Security Audit)

| Thành phần | Trạng thái quan sát trực tiếp | Đánh giá & hành động |
|---|---|---|
| `.env` | Có mặt cục bộ, đã được ignore bởi `.gitignore` (`.env`, `.env.*`, `!.env.example`) | An toàn; `node scripts/check-secrets.mjs` quét sạch 0 secret rò rỉ |
| `VITE_API_URL` / `VITE_WS_URL` | `http://127.0.0.1:8787/` và `ws://127.0.0.1:8787/` (production qua GitHub Actions secret -> Render URL) | Cần nhất quán `requireApiBase()` và `assertSecureTransport()` ở mọi client REST |
| `VITE_SUPABASE_URL` vs `SUPABASE_URL` | Trùng khớp (`https://evdjkyqvohdisonvhfmv.supabase.co/`) | Khớp nhau |
| `VITE_SUPABASE_ANON_KEY` | Định dạng `SB_PUBLISHABLE` (public key an toàn phía client) | Đúng chuẩn; không lọt secret key |
| `SUPABASE_SERVICE_ROLE_KEY` | Định dạng `SB_SECRET` (chỉ backend `server/playerDataRepository.ts` đọc) | Đúng chuẩn; chưa bị bundle ra Vite client |
| `JWT_SECRET` trong `.env.example` | Đang để trống (`UNSET`), không còn module nào đọc sau khi bỏ custom HMAC/scrypt | Dư thừa — xóa khỏi `.env.example` để tránh hiểu nhầm |
| `CHAT_BANNED_WORDS` / `MAINTENANCE_TOKEN` | Đang `UNSET` cục bộ (`render.yaml` khai báo `sync: false`); chỉ `CHAT_BANNED_WORDS` chưa có trong `.env.example` | Bổ sung `CHAT_BANNED_WORDS=` vào `.env.example` và dùng bộ lọc cơ bản mặc định kể cả khi env rỗng |
| `ALLOWED_ORIGINS` | `https://trunglegit.github.io,http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5174,http://localhost:5174` | REST & WebSocket `verifyClient` đều từ chối `Origin: https://evil.example` với `403` |
| `supabase/config.toml` & GitHub Pages redirect | `site_url = "http://127.0.0.1:5173"`, `additional_redirect_urls` gồm `https://trunglegit.github.io/PixTel/`; nhưng `vite.config.ts:4` đặt `base: "./"` | **Lỗi `CFG-01`:** `window.location.origin + import.meta.env.BASE_URL` tạo URL sai `"https://trunglegit.github.io./"` |
| Quyền Supabase & RLS | Thực thi `server/coopServer.ts` kết nối `.env`: `/healthz` `200`, `/api/servers` `200` (5 shards), `/api/me` không token `401`, origin lạ `403`. RLS SQL suite `supabase/tests/rls.test.sql` đã có nhưng thiếu CLI `supabase`/`docker`/`gh` cục bộ nên không chạy được pgTAP local | Ghi nhận rõ thiếu `gh`, `docker`, `supabase` CLI trong phần Nghiệm thu |

---

## 2. Danh Sách Lỗi Đã Tái Hiện & Chẩn Đoán Nguyên Nhân Gốc

### 2.1 Nhóm Cấu Hình & Đăng Nhập Tài Khoản (`AUTH-*`, `CFG-*`)

#### `CFG-01` — URL chuyển hướng xác nhận email bị sai định dạng trên GitHub Pages
- **Triệu chứng:** Link xác nhận email / đặt lại mật khẩu sinh URL `https://trunglegit.github.io./` thay vì `https://trunglegit.github.io/PixTel/`.
- **Bước tái hiện:** Đặt `window.location = { origin: "https://trunglegit.github.io", href: "https://trunglegit.github.io/PixTel/" }` cùng Vite `base: "./"` (`vite.config.ts:4`) và gọi biểu thức ở `src/net/accountClient.ts:46`.
- **Thông báo / kết quả quan sát:** `emailRedirectTo` nhận chuỗi `"https://trunglegit.github.io./"` (invalid host) -> Supabase từ chối hoặc rơi về fallback sai path.
- **File / dòng nghi ngờ:** [`vite.config.ts:4`](../vite.config.ts#L4), [`src/net/accountClient.ts:46`](../src/net/accountClient.ts#L46).

#### `CFG-02` — Kiểm tra `API_BASE` & loopback IPv6 (`::1`) không đồng bộ
- **Triệu chứng:** `cloudSaveClient.ts` và `gameGatewayClient.ts` dùng trực tiếp `API_BASE` thay vì `requireApiBase()`; `isLoopbackHost` thiếu `::1` / `[::1]` ở `gameGatewayClient.ts`.
- **File / dòng nghi ngờ:** [`src/net/cloudSaveClient.ts:70`](../src/net/cloudSaveClient.ts#L70), [`src/net/gameGatewayClient.ts:77-80`](../src/net/gameGatewayClient.ts#L77-L80), [`src/net/accountClient.ts:12-14`](../src/net/accountClient.ts#L12-L14).

#### `AUTH-01` — Phiên mất khi mở tab mới / link xác nhận email, token Gateway bị cũ & lỗi `401` retry vô tận
- **Triệu chứng:**
  1. Đăng nhập xong mở tab mới hoặc bấm link xác nhận email -> trở về Khách vì Supabase lưu ở `window.sessionStorage`.
  2. Sau ~1 giờ khi Supabase auto-refresh JWT, `AccountClient` không lắng nghe `onAuthStateChange` nên `GameGatewayClient` giữ JWT cũ cho tới khi reconnect lỗi `401`.
  3. Khi token hết hạn/bị thu hồi (`401`), `SaveSystem.flushCloudSave()` gán `cloudSyncStatus = "offline"` và gọi `scheduleCloudRetry()` vô thời hạn.
- **Bước tái hiện:** Gọi `SaveSystem.flushCloudSave()` với mock provider trả `AccountApiError(401, ...)`; quan sát `cloudSyncStatus === "offline"` và timer retry liên tục được đặt lại.
- **File / dòng nghi ngờ:** [`src/net/accountClient.ts:73-79,105-112`](../src/net/accountClient.ts#L73-L112), [`src/systems/saveSystem.ts:563-592`](../src/systems/saveSystem.ts#L563-L592).

#### `AUTH-02` — Thiếu Quên / Đặt lại mật khẩu, Gửi lại email xác nhận & phát hiện Email trùng
- **Triệu chứng:** UI không có luồng Quên mật khẩu (`resetPasswordForEmail`), không xử lý `PASSWORD_RECOVERY` callback + `updateUser({ password })`, không có nút Gửi lại email xác thực (`auth.resend`), và khi đăng ký email đã tồn tại với chế độ bảo vệ enum (`data.user.identities.length === 0`, `session === null`), client báo nhầm `"Đã tạo tài khoản. Hãy xác nhận email..."`.
- **File / dòng nghi ngờ:** [`src/net/accountClient.ts:37-52`](../src/net/accountClient.ts#L37-L52), [`src/ui/HomeScreen.ts:290-318`](../src/ui/HomeScreen.ts#L290-L318), [`index.html:284-292`](../index.html#L284-L292).

#### `AUTH-03` — Nâng cấp từ Khách (Guest) lên Tài khoản làm rơi tiến trình đang chơi
- **Triệu chứng:** Người chơi Khách chơi lên LV/túi đồ mới (lưu trong `sessionStorage["pixtel_guest_save_v1"]` & `guestSaveMemory`) rồi đăng ký/đăng nhập ở `HomeScreen`: `_setAccount()` gọi thẳng `saveSys.setAccountScope(account.username)`, đổi kho lưu sang `localStorage["pixtel_save_<username>"]`, bỏ lại save Guest trong `sessionStorage`.
- **File / dòng nghi ngờ:** [`src/systems/saveSystem.ts:350-362`](../src/systems/saveSystem.ts#L350-L362), [`src/ui/HomeScreen.ts:338-376`](../src/ui/HomeScreen.ts#L338-L376).

#### `AUTH-04` — Treo nút Play tới 90–180 giây khi backend cold-start & thông báo lỗi tiếng Anh thô
- **Triệu chứng:** Khi mở game, `_setTitleActionsDisabled(true)` khóa toàn bộ nút chơi (kể cả Chơi Khách / Tiếp tục / Chọn Class) trong khi chờ `restore()` (timeout `90_000 ms`) + `restoreCloudSave()` (`90_000 ms`). Lỗi Supabase (`Invalid login credentials`, `Email not confirmed`, `Database error saving new user`) hiển thị nguyên văn tiếng Anh.
- **File / dòng nghi ngờ:** [`src/ui/HomeScreen.ts:253-288`](../src/ui/HomeScreen.ts#L253-L288), [`src/net/accountClient.ts:130,146-151`](../src/net/accountClient.ts#L130), [`src/net/cloudSaveClient.ts:75`](../src/net/cloudSaveClient.ts#L75).

#### `AUTH-05` — Đăng nhập trùng ở nơi thứ hai khóa người chơi & không chặn phiên cũ ghi đè Save
- **Triệu chứng (tái hiện trực tiếp với `coopServer.ts`):**
  - `[REPRO AUTH-05]` Khi User A đang nối Gateway (hoặc socket cũ bị half-open chưa đóng hẳn), tab thứ hai gửi `gateway_join` nhận `gateway_error: "Tài khoản này đang kết nối Gateway ở một cửa sổ khác."` — người chơi bị tự khóa.
  - `[REPRO AUTH-05b]` Tab cũ tiếp tục gọi `PUT /api/save?slot=1` vẫn trả HTTP `200` vì không có `X-Session-Lease`, dễ gây ghi đè tiến trình chéo giữa hai tab.
- **File / dòng nghi ngờ:** [`server/coopServer.ts:593-664,853-859`](../server/coopServer.ts#L853-L859).

#### `AUTH-06` — Thiếu Rate Limit ở REST API & WebSocket Auth Handshake
- **Triệu chứng (tái hiện trực tiếp với `coopServer.ts`):**
  - `[REPRO AUTH-06]` Gửi 25 request `GET /api/me` liên tiếp với Bearer token sai đều trả `[401]`, chưa bao giờ trả `429 Retry-After` (`getRateLimit` mới chỉ áp dụng cho `/api/chat/report`).
  - `server/coopServer.ts` khởi tạo 2 `SupabaseClient` khi `options.repository` & `options.accountVerifier` đã được truyền vào test, gây cảnh báo `Multiple GoTrueClient instances detected`.
- **File / dòng nghi ngờ:** [`server/coopServer.ts:264-266,471-665,823-926`](../server/coopServer.ts#L264-L266).

---

### 2.2 Nhóm Multiplayer & Server Authority (`MP-*`)

#### `MP-01` — Chuyển map trên Gateway làm rơi gói `gateway_presence` đầu tiên & không đồng bộ khi Load Save
- **Triệu chứng (tái hiện trực tiếp):**
  - `[REPRO MP-01] Beta saw Alpha's immediate presence after map switch? -> false`.
  - Khi đổi map, `GameGatewayClient.sendPresence` gửi `gateway_select_map` và `gateway_presence` trong cùng một tick (`0ms`). Ở server, `gateway_select_map` xóa `session.player = null` nhưng không reset `session.lastPresenceAt = 0`, khiến `handleGatewayPresence` thả gói `gateway_presence` đầu tiên ở map mới do vướng giới hạn `PRESENCE_RATE_LIMIT_MS = 80ms`.
  - Ngoài ra `loadSavedGame()` không gọi `gateway.selectMap(this.currentMapId)`, còn `gateway_ready`/`gateway_map` ở client không chủ động bắn presence ngay.
- **File / dòng nghi ngờ:** [`src/net/gameGatewayClient.ts:139-151,230-251`](../src/net/gameGatewayClient.ts#L139-L151), [`server/coopServer.ts:931,1149-1153`](../server/coopServer.ts#L1149-L1153), [`src/game.ts:856-971`](../src/game.ts#L856-L971).

#### `MP-02` — Rớt mạng ngắn ở phòng Co-op WS làm mất Chủ phòng & đổi sai Mã phòng
- **Triệu chứng:** Khi Host rớt WS vài giây, `removePeerFromRoom` lập tức nhường `room.hostId` sang Guest hoặc xóa phòng; khi Host auto-reconnect gửi lại `create_room(roomCode)`, dòng `server/coopServer.ts:1168` (`if (rooms.has(code)) code = generateRoomCode(6)`) lẳng lặng cấp mã phòng mới tinh khiến đội bị tách đôi. Phía Guest sau khi `room_ready` lúc reconnect cũng chưa tự gửi lại `hello` để đồng bộ `remotePlayers` / `world_state`.
- **File / dòng nghi ngờ:** [`server/coopServer.ts:1048-1074,1167-1170`](../server/coopServer.ts#L1167-L1170), [`src/net/coopClient.ts:329-364`](../src/net/coopClient.ts#L329-L364).

#### `MP-03` — Sai hoạt ảnh tấn công (`shoot` -> `punch_1`), bóng ma chéo map, nhân bản Co-op+Gateway & giật vị trí
- **Triệu chứng (tái hiện trực tiếp):**
  - `[REPRO MP-03] Tinker sent attackKind='shoot', server relayed attackKind= punch_1`. `VALID_ATTACK_KINDS` ở `server/coopServer.ts:95-99` chỉ có 19/31 giá trị, thiếu 12 kiểu đòn của Pixel Tinker & Chroma Mage (`shoot`, `shoot_heavy`, `beam`, `recoil_barrage`, `b1_chrono_recoil`, `cast_heavy`, `cast_ult`, `orb_levitate`, `staff_whirl`, `b1_astrolabe_cast`, `storm`, `b1_lance_refract`).
  - `PlayerNetSnapshot` thiếu `mapId`, `accountId`, `vx`, `vy`: trong Co-op đa map vẫn vẽ đồng đội dù khác bản đồ; nếu hai người vừa cùng `CoopClient` vừa cùng `Gateway` thì bị vẽ trùng 2 bóng đè lên nhau; nội suy chỉ dùng `lerp` đơn giản và snap gắt khi lệch `> 96px`.
- **File / dòng nghi ngờ:** [`server/coopServer.ts:95-99`](../server/coopServer.ts#L95-L99), [`src/net/protocol.ts:65-90`](../src/net/protocol.ts#L65-L90), [`src/game.ts:1624,2022-2029,4669`](../src/game.ts#L4669).

#### `MP-04` — Thiếu Heartbeat WS & dọn bóng ma khi mất kết nối đột ngột (half-open)
- **Triệu chứng (tái hiện trực tiếp):**
  - `[REPRO MP-04] Server sends WS ping heartbeat?: false rooms.size: 1`. Server không gửi WebSocket `ping`/`pong` kiểm tra socket chết (khi rút dây mạng / tắt tab di động đột ngột), và client không quét `lastSeen` timeout ở `remotePlayers`/`publicPlayers`, để lại nhân vật "bóng ma" đứng yên trong map/phòng.
- **File / dòng nghi ngờ:** [`server/coopServer.ts:1076-1283`](../server/coopServer.ts#L1076-L1283), [`src/game.ts:2022-2029`](../src/game.ts#L2022-L2029).

#### `MP-05` — Chưa có Server Authority & Anti-cheat vị trí / tốc độ / sát thương / loot
- **Triệu chứng (tái hiện trực tiếp):**
  - `[REPRO MP-05] Spoofed x=999999,y=-999999 accepted by server? -> 999999 -999999`. Server nhận tọa độ trong biên `±1,000,000` không kiểm tra kích thước map (`WorldMap`), ô vật cản hay vận tốc di chuyển hợp lệ.
  - Ở `relay` WS Co-op, Guest bất kỳ có thể giả mạo gửi `world_state`, `welcome`, `revive_player` hoặc `enemy_killed` mà server vẫn phát cho cả phòng.
  - Chiến đấu & loot trên Gateway chưa có quy trình server-authoritative (`gateway_combat_intent` -> server tính sát thương/HP/drop -> `gateway_pickup_intent` nhận thưởng một lần chống dupe).
- **File / dòng nghi ngờ:** [`server/coopServer.ts:153-154,1237-1272`](../server/coopServer.ts#L153-L154), [`src/systems/combat.ts:3459-3525`](../src/systems/combat.ts#L3459-L3525).

#### `MP-06` — Chat Tổ Đội bỏ qua lọc từ thô tục, Party tách Instance, thiếu AOI & Telemetry
- **Triệu chứng:**
  - `server/coopServer.ts:1243-1259` (`relay` `chat_message`) và WebRTC Party chat chưa lọc từ ngữ thô tục (`maskChatProfanity`) và chưa chống spam lặp/burst.
  - `allocateMapInstance()` chưa gom đồng đội chung `partyCode` vào cùng instance (trừ khi vừa khít slot trống).
  - Gateway chưa giới hạn `AOI` (phát presence mọi người trên toàn bản đồ ngay cả khi ở rìa xa), chưa giảm nhịp gửi khi đứng yên (gửi đều `10 Hz`/`20 Hz` ngay cả khi idle), và chưa đo `RTT ms` + băng thông `tx/rx KB/s`.
- **File / dòng nghi ngờ:** [`server/coopServer.ts:740-753,776-807,1243-1259`](../server/coopServer.ts#L740-L807), [`src/game.ts:2022-2067`](../src/game.ts#L2022-L2067).

---

## 3. Kết Quả Kiểm Thử Tự Động & Mô Phỏng 12 Client Đồng Thời (PR 1 + PR 2)

> Thực hiện sau khi hoàn tất toàn bộ bản vá PR 2 trên nhánh `fix/multiplayer-sync-authority` (stack trên PR 1 `fix/auth-account-session`).

### 3.1 Kết quả Gate Kiểm Thử & Build Tự Động
- `npm run typecheck` (`tsc --noEmit && tsc --noEmit -p tsconfig.server.json`): **PASS** (`exit 0`).
- `npm test` (`tests/featureTests.ts`): **PASS 34/34 suites**, bao gồm:
  - Suite 33 (`tests/authTests.ts`): Redirect URL, username/profanity precheck, Forgot/Reset password (`PASSWORD_RECOVERY`), resend confirmation, auto-refresh 60s + `onAuthStateChange`, nâng cấp Guest -> Account bảo toàn save & hidden unlocks, `X-Session-Lease` (`session_kicked` + `409 SESSION_SUPERSEDED`), graceful `401`, `429 Retry-After`.
  - Suite 34 (`tests/multiplayerTests.ts`): Map switch presence ngay lập tức, rời map/disconnect, reconnect + `tokenProvider`, concurrent join race, Co-op WS `rejoin_room` grace window giữ nguyên mã phòng & quyền Chủ phòng, toàn bộ 31 `HeroAttackKind` + 5-slot Paper-Doll, lọc chéo map & chống trùng Co-op/Gateway (`getRenderablePeers`), heartbeat ping/pong dọn bóng ma, anti-cheat OOB/wall/speed rubber-band, chặn Guest spoof `relay` (`world_state`, `enemy_killed`, `welcome`), combat server-authoritative + loot claim nguyên tử chống nhặt trùng, party instance isolation (`<= 20`/instance), party chat + lọc từ thô tục/anti-spam, AOI hysteresis `640/700px`, `1 Hz` idle keepalive và `NetTelemetry`.
- `npm run build`: **PASS** (`266` modules, `4.78s`).
- `npm run build:server`: **PASS** (`dist-server/coopServer.mjs 364.4kb`).
- `node scripts/check-secrets.mjs`: **PASS** (`402` files checked, `0` secrets).

### 3.2 Kết quả Mô Phỏng Tải & Rớt Mạng 12 Client (`npm run test:multiplayer` -> `scripts/simMultiplayerLoad.ts`)

| Kịch bản | Số Client đồng thời | Chỉ số đo trực tiếp | Kết luận |
|---|---:|---|---|
| **A. Normal Load** (2 party × 4 + 4 solo, 2 cụm cách >840px, 8 nhịp di chuyển + chat + tranh loot) | **12** | `presenceDelivered`: `480` vs `naiveBroadcasts`: `1056` (**giảm `54.5%` gói presence nhờ AOI**); `partyAlphaChatOk`: `4/4`; `partyBravoChatOk`: `4/4`; `lootClaimCount`: `1` (chặn trùng/cướp thành công); `unexpectedCorrections`: `0`; `txKBps`: `180.09 KB/s`; `rxKBps`: `30.48 KB/s` | **PASS** |
| **B. Slow & Jittery Network** (gắn FIFO jitter ~45–115ms mỗi chiều) | **12** | `avgRttMs`: `191 ms`; `maxRttMs`: `231 ms`; `drops`: `0` | **PASS** |
| **C. Mid-Session Disconnect & Reconnect Chaos** (`heartbeatIntervalMs: 60`, `heartbeatTimeoutMs: 180`, ngắt đột ngột Gateway + Co-op Host + 2 socket câm `autoPong: false`) | **12** | `reconnectedGatewayClients`: `2/2`; `coopHostRecovered`: `true` (giữ đúng `roomCode` & quyền Host); `recoveryMs`: `1860 ms`; `ghostPlayersRemaining`: `0` | **PASS** |

### 3.3 Giới Hạn Môi Trường Cục Bộ Đã Ghi Nhận
- Máy chạy kiểm thử chưa cài `gh` CLI (hai PR được đẩy thành công lên remote kèm URL tạo PR trực tiếp trên GitHub), `docker` và `supabase` CLI (Supabase Auth/RLS REST + `/auth/v1/settings` đã kiểm trực tiếp ở bước chẩn đoán và toàn bộ luồng auth/save/gateway/multiplayer đã kiểm E2E qua server & mock harness cục bộ; riêng suite `supabase/tests/rls.test.sql` pgTAP cần môi trường có `supabase`/`docker` CLI).

