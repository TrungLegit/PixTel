# PIXTEL — Báo Cáo Tái Hiện & Chẩn Đoán Lỗi Auth + Multiplayer

> **Thời điểm khảo sát:** 2026-12-04 · **Nhánh gốc:** `main` (`af10020`)  
> **Nguyên tắc an toàn:** Không in, lưu hoặc commit bất kỳ secret/key/token nào vào báo cáo hay repository.

---

## 1. Kiểm tra Cấu hình Môi trường & Hạ tầng

### 1.1 Kết quả kiểm tra `.env` cục bộ và biến môi trường
Chạy script kiểm tra cục bộ (chỉ xuất tên biến và kiểu định dạng, không xuất giá trị secret):

| Biến | Trạng thái trên máy dev | Định dạng / Ghi chú đối chiếu |
| --- | --- | --- |
| `.env` | Có mặt (đã được `.gitignore` loại trừ) | Không nằm trong git tracked files |
| `VITE_API_URL` | `SET (http://127.0.0.1:8787/)` | `src/config/api.ts` cắt `/` cuối ổn định |
| `VITE_WS_URL` | `SET (ws://127.0.0.1:8787/)` | `src/config/api.ts` cắt `/` cuối ổn định |
| `VITE_SUPABASE_URL` | `SET (https://evdjkyqvohdisonvhfmv.supabase.co/)` | Khớp với `SUPABASE_URL` (`supabase_url_match: true`) |
| `VITE_SUPABASE_ANON_KEY` | `SET (SB_PUBLISHABLE)` | Publishable anon key cho client |
| `SUPABASE_URL` | `SET (https://evdjkyqvohdisonvhfmv.supabase.co/)` | Khớp frontend URL |
| `SUPABASE_SERVICE_ROLE_KEY` | `SET (SB_SECRET)` | Secret key chỉ đọc trên server Node |
| `JWT_SECRET` | `UNSET` | Biến thừa trong `.env.example:10` (không có code nào đọc) |
| `MAINTENANCE_TOKEN` | `UNSET` | Cần thiết lập nếu chạy `/api/internal/*` trên môi trường thật |
| `ALLOWED_ORIGINS` | `SET (https://trunglegit.github.io,http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5174,http://localhost:5174)` | Khớp origin dev + GitHub Pages |
| `PORT` / `NODE_ENV` / `TRUST_PROXY` | `8787` / `development` / `0` | Hợp lệ cho dev; trên Render đặt `TRUST_PROXY=1` |
| `MAX_CHARACTERS_PER_ACCOUNT` | `1` | Khớp `supabase/seed.sql` |
| `CHAT_BANNED_WORDS` | `UNSET` | Nếu không đặt, Gateway không có danh sách từ cấm mặc định |

### 1.2 Kiểm tra kết nối Supabase & Server cục bộ (Read-Only Probe)
- **Supabase Auth Settings (`GET /auth/v1/settings`):** HTTP `200`, `external_email: true`, `mailer_autoconfirm: true`, `disable_signup: false`.
- **Supabase RLS & Service Role Probe:**
  - `anon` đọc `public.app_settings` -> **OK** (1 dòng).
  - `anon` đọc `public.profiles` -> **bị chặn bởi RLS** (`permission denied for table profiles`).
  - `service_role` kiểm tra `getUserId(invalid)` -> `null`; đọc `profiles`, `player_saves`, `player_relationships` -> **OK** toàn bộ.
- **Local Dedicated Server (`startCoopServer` với env thật):**
  - `GET /healthz` -> `200 { service: 'pixtel-game-server', status: 'ok', version: '0.0.0' }`
  - `GET /api/servers` -> `200` (5 shards `aethel-1` .. `aethel-5`)
  - `GET /api/me` (không có Bearer token, Origin hợp lệ) -> `401 { error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' }`
  - `GET /api/me` (Origin lạ `https://evil.example`) -> `403 { error: 'Origin is not allowed.' }`
- **Lưu ý môi trường chưa có trên máy local:** `gh` (GitHub CLI), `docker`, và `supabase` CLI chưa được cài trên máy Windows này nên `supabase test db` (pgTAP RLS suite) chỉ chạy được qua GitHub Actions (`deploy-server.yml`) chứ chưa chạy cục bộ trực tiếp. Ngoài ra `.github/workflows/deploy-pages.yml` không truyền `VITE_WS_URL` (nhưng `src/config/api.ts` tự suy diễn `WS_BASE` từ `VITE_API_URL`).

---

## 2. Kết quả Baseline Trước Khi Sửa
- `npm run typecheck`: **PASS** (client + server)
- `npm test`: **PASS 32/32 suites** (kèm cảnh báo `Multiple GoTrueClient instances detected in the same browser context`)

---

## 3. Danh Sách Lỗi Đã Tái Hiện, Triệu Chứng & Nguyên Nhân Gốc

### Nhóm A — Cấu hình, Auth & Session

#### 1. `[CFG-01]` `emailRedirectTo` sinh URL hỏng khi `vite.config.ts` đặt `base: "./"`
- **Triệu chứng & Tái hiện:** Khi build với `vite.config.ts` (`base: "./"`), `import.meta.env.BASE_URL` có giá trị `"./"`. Biểu thức `window.location.origin + import.meta.env.BASE_URL` tạo ra `"https://trunglegit.github.io./"` (tên miền bị dính dấu `.` ở cuối và mất sạch subpath `/PixTel/`).
- **Log tái hiện:** `[REPRO CFG-01] window.location.origin + import.meta.env.BASE_URL = "https://trunglegit.github.io./"`
- **File / Dòng nghi ngờ:** [src/net/accountClient.ts](file:///d:/gitlab/PixTel/src/net/accountClient.ts#L46), [vite.config.ts](file:///d:/gitlab/PixTel/vite.config.ts#L4), [supabase/config.toml](file:///d:/gitlab/PixTel/supabase/config.toml#L20-L21).

#### 2. `[CFG-02]` Client Save & Gateway dùng `API_BASE` trực tiếp và kiểm tra loopback thiếu `::1`
- **Triệu chứng & Tái hiện:** Nếu chạy bản production khi thiếu `VITE_API_URL`, `AccountClient` ném lỗi cấu hình rõ ràng (`requireApiBase()`), nhưng `HttpCloudSaveProvider` và `GameGatewayClient` vẫn gọi thẳng `${API_BASE}/api/...`, gửi request nhầm vào static host của GitHub Pages và nhận `404 HTML`. `fetchServers()` kiểm tra `localhost`/`127.0.0.1` nhưng thiếu `::1`. `.env.example` còn biến `JWT_SECRET=` không dùng.
- **File / Dòng nghi ngờ:** [src/net/cloudSaveClient.ts](file:///d:/gitlab/PixTel/src/net/cloudSaveClient.ts#L20-L71), [src/net/gameGatewayClient.ts](file:///d:/gitlab/PixTel/src/net/gameGatewayClient.ts#L77-L80), [src/net/gameGatewayClient.ts](file:///d:/gitlab/PixTel/src/net/gameGatewayClient.ts#L184), [.env.example](file:///d:/gitlab/PixTel/.env.example#L10).

#### 3. `[AUTH-01]` Mất phiên khi đóng/mở tab, không lắng nghe `onAuthStateChange`, token Gateway bị cũ & lỗi `401` retry vô hạn
- **Triệu chứng & Tái hiện:**
  1. `AccountClient` cấu hình `storage: window.sessionStorage` nên mở link xác nhận email/đặt lại mật khẩu ở tab mới hoặc đóng mở lại trình duyệt sẽ mất sạch phiên đăng nhập.
  2. Không có `auth.onAuthStateChange(...)`; `GameGatewayClient.connect()` chụp cứng chuỗi `this.token` ban đầu nên sau ~1 giờ khi JWT cũ hết hạn, mọi lần tự reconnect Gateway hoặc gọi `/api/social` đều thất bại `401`.
  3. Khi token hết hạn trả `401` lúc đang chơi, `SaveSystem.flushCloudSave()` chỉ phân biệt `status === 409`, coi `401` là `"offline"` và hẹn thử lại vô hạn với token chết.
- **File / Dòng nghi ngờ:** [src/net/accountClient.ts](file:///d:/gitlab/PixTel/src/net/accountClient.ts#L64-L115), [src/net/gameGatewayClient.ts](file:///d:/gitlab/PixTel/src/net/gameGatewayClient.ts#L64-L220), [src/systems/saveSystem.ts](file:///d:/gitlab/PixTel/src/systems/saveSystem.ts#L581-L590).

#### 4. `[AUTH-02]` Thiếu luồng Quên / Đặt lại mật khẩu và Gửi lại email xác nhận
- **Triệu chứng & Tái hiện:** Trên màn hình đăng nhập chỉ có nút `ĐĂNG NHẬP` và `TẠO TÀI KHOẢN`; người chơi quên mật khẩu hoặc chưa nhận được email xác nhận không có lối xử lý. Ngoài ra khi bật xác nhận email trên Supabase, đăng ký trùng email trả `user.identities = []` nhưng client không cảnh báo.
- **File / Dòng nghi ngờ:** [src/net/accountClient.ts](file:///d:/gitlab/PixTel/src/net/accountClient.ts#L37-L62), [src/ui/HomeScreen.ts](file:///d:/gitlab/PixTel/src/ui/HomeScreen.ts#L290-L318), [index.html](file:///d:/gitlab/PixTel/index.html#L284-L294).

#### 5. `[AUTH-03]` Nâng cấp Khách (Guest) lên Tài khoản làm mất toàn bộ tiến trình đang chơi
- **Triệu chứng & Tái hiện:** Người chơi bấm Chơi Ngay ở chế độ Khách, đánh quái lên Lv.4, nhặt 420G (`pixtel_guest_save_v1` trong `sessionStorage` / `guestSaveMemory`). Sau đó quay lại đăng ký/đăng nhập tài khoản `NewUser` để lưu vĩnh viễn -> `SaveSystem.setAccountScope("NewUser")` chuyển sang đọc `localStorage["pixtel_save_newuser"]`, trả về `null`, toàn bộ tiến trình Guest biến mất khỏi UI.
- **Log tái hiện:**
  - `[REPRO AUTH-03] guest save before login: true level= 4`
  - `[REPRO AUTH-03] account save immediately after setAccountScope('NewUser'): null`
- **File / Dòng nghi ngờ:** [src/ui/HomeScreen.ts](file:///d:/gitlab/PixTel/src/ui/HomeScreen.ts#L338-L376), [src/systems/saveSystem.ts](file:///d:/gitlab/PixTel/src/systems/saveSystem.ts#L347-L408).

#### 6. `[AUTH-04]` Treo/khóa nút Home Screen tới 90–180 giây khi server lạnh/mất mạng & Thông báo lỗi tiếng Anh thô
- **Triệu chứng & Tái hiện:** Khi mở trang với session đã lưu mà server đang ngủ hoặc mất mạng, `_setTitleActionsDisabled(true)` khóa toàn bộ nút trên Home Screen (kể cả nút chơi Guest / Cẩm Nang) trong suốt `AbortSignal.timeout(90_000)` của `/api/me` + `90_000` của `/api/save`. Sai mật khẩu hiện nguyên `"Invalid login credentials"` tiếng Anh; trùng username ở PostgreSQL trigger hiện `"Database error saving new user"`.
- **Log tái hiện:** `[REPRO AUTH-04] Raw Supabase login error: "Invalid login credentials" status: 400`
- **File / Dòng nghi ngờ:** [src/ui/HomeScreen.ts](file:///d:/gitlab/PixTel/src/ui/HomeScreen.ts#L253-L288), [src/net/accountClient.ts](file:///d:/gitlab/PixTel/src/net/accountClient.ts#L130-L151), [src/net/cloudSaveClient.ts](file:///d:/gitlab/PixTel/src/net/cloudSaveClient.ts#L75).

#### 7. `[AUTH-05]` Đăng nhập trùng 2 nơi khóa cứng người chơi mới & Phiên cũ vẫn ghi đè được Cloud Save
- **Triệu chứng & Tái hiện:**
  1. Nếu tab 1 còn kết nối (hoặc socket bị treo chưa close), tab 2 vào Gateway bị từ chối cứng bằng `"Tài khoản này đang kết nối Gateway ở một cửa sổ khác."`, khiến người chơi bị kẹt không vào được.
  2. REST `PUT /api/save` và `POST /api/save/import-local` không kiểm tra Session Lease; bất kỳ phiên cũ nào còn JWT đều có thể ghi save đè lên dữ liệu phiên mới (chỉ cần đúng `expectedVersion` hoặc trước khi phiên mới đồng bộ).
- **Log tái hiện:**
  - `[REPRO AUTH-05] 2nd login msg: { op: 'gateway_error', message: 'Tài khoản này đang kết nối Gateway ở một cửa sổ khác.' }`
  - `[REPRO AUTH-05b] Old session PUT /api/save without Session Lease accepted?: 200`
- **File / Dòng nghi ngờ:** [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L593-L664), [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L853-L859).

#### 8. `[AUTH-06]` Thiếu Rate Limit cho các endpoint xác thực/API và WebSocket handshake
- **Triệu chứng & Tái hiện:** Bắn liên tiếp 25 request token sai vào `/api/me` đều trả `401`, không bị giới hạn tốc độ (`429`); tương tự với `gateway_join`, `/api/save`, `/api/social`.
- **Log tái hiện:** `[REPRO AUTH-06] 25 rapid /api/me invalid token attempts got HTTP 429?: false statuses: [ 401 ]`
- **File / Dòng nghi ngờ:** [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L323-L480), [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L823-L865).

---

### Nhóm B — Multiplayer, Đồng bộ, Bảo mật & Hiệu năng

#### 9. `[MP-01]` Mất gói `gateway_presence` ngay khi đổi Map & Sai Map khi `loadSavedGame()`
- **Triệu chứng & Tái hiện:** `GameGatewayClient.sendPresence()` gửi `gateway_select_map` rồi gửi ngay `gateway_presence` trong cùng một frame. Server xóa `session.player = null` ở `gateway_select_map` rồi chặn luôn gói `gateway_presence` kế tiếp vì `now - session.lastPresenceAt < 80ms`. Đồng thời `loadSavedGame()` đặt `this.currentMapId` từ save nhưng không gọi `gateway.selectMap(...)`.
- **Log tái hiện:** `[REPRO MP-01] Beta saw Alpha's immediate presence after map switch? -> false`
- **File / Dòng nghi ngờ:** [src/net/gameGatewayClient.ts](file:///d:/gitlab/PixTel/src/net/gameGatewayClient.ts#L139-L145), [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L930-L931), [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L1149-L1152), [src/game.ts](file:///d:/gitlab/PixTel/src/game.ts#L870-L985).

#### 10. `[MP-02]` Reconnect phòng Co-op WS tách Host sang phòng mới hoặc không đồng bộ lại trạng thái
- **Triệu chứng & Tái hiện:** Host mở phòng `ABCD12`, Guest vào phòng. Host rớt mạng tạm thời -> Guest trở thành `hostId` tạm. Khi `CoopClient` của Host tự reconnect với `wsIntent = { op: "create_room", code: "ABCD12" }`, server thấy `rooms.has("ABCD12")` nên gán mã ngẫu nhiên mới `VTYL3Q` -> tách đôi tổ đội! Ngoài ra khi reconnect xong không tự phát lại `hello`/`gateway_presence`.
- **Log tái hiện:** `[REPRO MP-02] Host reconnecting with wsIntent create_room('ABCD12') got roomCode: VTYL3Q`
- **File / Dòng nghi ngờ:** [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L1167-L1170), [src/net/coopClient.ts](file:///d:/gitlab/PixTel/src/net/coopClient.ts#L345-L365), [src/game.ts](file:///d:/gitlab/PixTel/src/game.ts#L319-L324).

#### 11. `[MP-03]` Mất hoạt ảnh tấn công, nội suy giật ở `96px`, bóng ma xuyên map & nhân đôi nhân vật
- **Triệu chứng & Tái hiện:**
  1. `VALID_ATTACK_KINDS` trên server thiếu `shoot`, `shoot_heavy`, `beam`, `recoil_barrage`, `b1_chrono_recoil`, `cast_heavy`, `cast_ult`, `orb_levitate`, `staff_whirl`, `b1_astrolabe_cast`, `storm`, `b1_lance_refract` -> toàn bộ đòn này bị ép về `punch_1`.
  2. `PlayerNetSnapshot` thiếu `mapId` và `accountId`; `_render()` vẽ gộp `remotePlayers` và `publicPlayers` khiến đồng đội ở map khác vẫn hiện đè lên map hiện tại, hoặc người chơi vừa trong Co-op vừa trong Gateway bị vẽ làm **2 nhân bản**.
  3. Nội suy dùng `dt * 14` không có vận tốc và snap cứng khi lệch `> 96px`, dễ khựng/giật khi Dash.
- **Log tái hiện:** `[REPRO MP-03] Tinker sent attackKind='shoot', server relayed attackKind= punch_1`
- **File / Dòng nghi ngờ:** [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L95-L99), [src/net/protocol.ts](file:///d:/gitlab/PixTel/src/net/protocol.ts#L65-L90), [src/game.ts](file:///d:/gitlab/PixTel/src/game.ts#L1638-L1680), [src/game.ts](file:///d:/gitlab/PixTel/src/game.ts#L2039-L2043), [src/game.ts](file:///d:/gitlab/PixTel/src/game.ts#L4780).

#### 12. `[MP-04]` "Bóng ma" còn đứng lại trên map do thiếu Heartbeat & Timeout phía Server/Client
- **Triệu chứng & Tái hiện:** Server WebSocket không gửi `ping` định kỳ để phát hiện socket chết nửa chừng (mất mạng đột ngột không gửi TCP FIN); client cũng lưu `lastSeen` nhưng không bao giờ quét xóa các peer quá hạn.
- **Log tái hiện:** `[REPRO MP-04] Server sends WS ping heartbeat?: false rooms.size: 1`
- **File / Dòng nghi ngờ:** [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L1076-L1283), [src/game.ts](file:///d:/gitlab/PixTel/src/game.ts#L1644-L1679).

#### 13. `[MP-05]` Thiếu Server Authority cho Chiến đấu/Loot/Vàng/Đồ & Thiếu Anti-Cheat
- **Triệu chứng & Tái hiện:**
  1. Server chấp nhận tọa độ bất hợp lệ (`x=999999, y=-999999`), không kiểm tra tốc độ di chuyển hay va chạm bản đồ.
  2. Trong phòng Co-op WS, bất kỳ thành viên nào cũng có thể gửi `relay` giả mạo gói `enemy_killed` (boss thế giới) hay `world_state` và server chuyển tiếp nguyên xi; loot & vàng rơi khi quái chết do client tự quay `Math.random()`. Gateway cũng chưa có vòng đời chiến đấu/nhặt đồ do server xác thực.
- **Log tái hiện:**
  - `[REPRO MP-05] Spoofed x=999999,y=-999999 accepted by server? -> 999999 -999999`
  - `[REPRO MP-05] Non-host enemy_killed spoof relayed to Member2?: true`
- **File / Dòng nghi ngờ:** [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L153-L154), [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L1237-L1272), [src/game.ts](file:///d:/gitlab/PixTel/src/game.ts#L1944-L1980).

#### 14. `[MP-06]` Chat Tổ đội chưa lọc nội dung, Party chưa gom cùng Instance & Thiếu AOI/Telemetry
- **Triệu chứng & Tái hiện:**
  1. Chat Tổ đội (`relay` `chat_message`) chuyển thẳng từ ngữ thô tục không lọc; Gateway phụ thuộc hoàn toàn vào `CHAT_BANNED_WORDS` (hiện đang trống).
  2. `allocateMapInstance()` chưa ưu tiên xếp đồng đội cùng `partyCode` vào chung instance.
  3. Server broadcast `gateway_presence` cho toàn bộ bản đồ thay vì chỉ người chơi ở gần (AOI); client đứng yên vẫn spam gói liên tục; chưa đo RTT ping & băng thông.
- **Log tái hiện:** `[REPRO MP-06] Party chat profanity relayed unfiltered?: fuck dkm test`
- **File / Dòng nghi ngờ:** [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L740-L807), [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L994), [server/coopServer.ts](file:///d:/gitlab/PixTel/server/coopServer.ts#L1243-L1259), [src/game.ts](file:///d:/gitlab/PixTel/src/game.ts#L2045-L2061).
