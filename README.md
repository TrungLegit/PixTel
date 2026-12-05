# PIXTEL

> **Thế giới mở 16-Bit Action RPG trên trình duyệt (PC · Mobile PWA · Co-op 2–4 Người)** — Khởi đầu tay không tại **Thị Trấn Khởi Nguyên**, săn trang bị **khóa chặt theo Class**, luyện **Ma Trận Luyện Khí**, kích nổ **9 Nguyên Tố**, rủ tổ đội thắp **9 Trụ Sắc Màu** và thanh tẩy **World Boss THE ERASER**.

### 🎮 **[CHƠI NGAY TRÊN CLOUDFLARE PAGES → `https://pixtel.pages.dev/`](https://pixtel.pages.dev/)**

[![Play on Cloudflare Pages](https://img.shields.io/badge/Play_Online-Cloudflare_Pages_PC_%26_Mobile_PWA-44ee88?style=for-the-badge&logo=cloudflarepages&logoColor=white)](https://pixtel.pages.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.x-646cff?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Canvas 2D](https://img.shields.io/badge/Canvas_2D-480%C3%97270_16--Bit_%2B_pixelfx-ff66d8?style=flat-square)](#kiến-trúc--cấu-trúc-dự-án)
[![Font](https://img.shields.io/badge/Font-Pixelify_Sans_Offline-ffe066?style=flat-square)](public/licenses/Pixelify-Sans-OFL.txt)
[![License: MIT](https://img.shields.io/badge/License-MIT-7ef2ff?style=flat-square)](LICENSE)

---

## 🌐 Chơi Ngay Trên Điện Thoại & Trình Duyệt (Không Cần Cài Đặt!)

👉 **Link Chơi Online Chính Thức (PC · Android · iPhone/iPad):** **[https://pixtel.pages.dev/](https://pixtel.pages.dev/)** *(Mirror dự phòng: `https://pixtel.gitlab.io/pixtel/`)*

- **📱 Mobile Twin-Stick + Smart Auto-Aim + PWA Fullscreen**:
  - Tự động nhận diện màn hình cảm ứng (hoặc bấm nút `📱` trên thanh công cụ HUD) để bật **Joystick Analog trái** (đẩy ra viền ngoài tự động **Chạy Nhanh** kèm nút khóa Sprint) + **Cụm phím chiến đấu đa điểm phải** (`⚔ ĐÁNH / TỤ` phát sáng vàng ở khung *Just-Charge*, `💨 LƯỚT`, `✦ [E]`, `🔥 [Q]`, `🖐 [F]`).
  - Hỗ trợ **Tự Ngắm Mục Tiêu Thông Minh (Smart Auto-Aim)** ưu tiên Trụ Đấu Trường → Boss/Quái → Mỏ quặng, hoặc kéo tay trực tiếp từ nút đánh để **ngắm thủ công 360°**; chạm vào vật phẩm để xem chi tiết (*Tap-to-Inspect*).
  - **Cài đặt như App ngang Fullscreen (`PWA`)**: Trên Android bấm **Cài đặt ứng dụng / Thêm vào MH chính**; trên iOS Safari bấm **Chia sẻ ➔ Thêm vào MH chính**.
- **🤝 Tổ Đội Co-op Online 2–4 Người (`[P]` / Mã Phòng 6 Ký Tự)**:
  - **Chế độ WebRTC P2P (`PeerJS`)**: Chạy trực tiếp trên Cloudflare Pages (`pixtel.pages.dev`) & mạng 4G/Wi-Fi điện thoại mà không cần mở port hay chạy server riêng. Bấm **`P·COOP`** (`[P]`) ➔ **Tạo Phòng** lấy **Mã 6 Ký Tự** hoặc bấm chia sẻ **Link Mời `?room=CODE`** 1 chạm gửi qua Zalo/Messenger/Discord!
  - **Chế độ Dedicated WebSocket Server (`npm run server`)**: Máy chủ phòng Node.js (`ws://0.0.0.0:8787`) hỗ trợ nhiều phòng độ trễ thấp khi tự host hoặc deploy riêng.
  - Phối hợp **Phản Ứng Nguyên Tố Kép 9 Hệ** chéo giữa các thành viên, chia sẻ thắp **Trụ Sắc Màu**, ưu tiên kéo aggro cho khiên **Prism Knight**, **Dịch Chuyển nhanh tới đồng đội** ngay trên khung Tổ Đội HUD và nhận **100% XP + Vật phẩm rơi riêng (Instanced Loot)** cho từng người.
- **Tài khoản & Cloud Save (Phase 1):** Đăng nhập email bằng Supabase Auth, username duy nhất, save được đồng bộ qua API server; vẫn có thể chơi Guest/offline. Save local cũ được giữ lại để người chơi chủ động nhập vào tài khoản. Cần cấu hình Supabase và server theo [hướng dẫn triển khai](docs/DEPLOYMENT.md); không đưa service-role key vào frontend.
- **Gateway công cộng & Chat (Phase 2 — nền tảng đã triển khai):** Có 5 shard Aethel với tên riêng, tối đa 50 người/shard; mỗi MapId được chia thành instance do server cấp, tối đa 20 người/instance. Presence và chat Khu Vực chỉ hiển thị trong cùng shard/map/instance; chat Thế Giới vẫn dùng chung shard. Danh sách cập nhật số người online và trạng thái mỗi 15 giây. Luồng tài khoản là đăng nhập → chọn shard → kết nối → chọn Class/bắt đầu; Gateway từ chối khi shard đã đầy. Chat trong game luôn hiện để giải thích trạng thái, nhận click/nhập liệu riêng và vẫn dùng được khi mở modal như Túi Đồ: Thế Giới/Khu Vực/Thì Thầm cần đăng nhập và vào Gateway; Tổ Đội dùng phòng Co-op P2P hoặc WebSocket. Tin nhắn không gửi được sẽ báo nguyên nhân thay vì bị bỏ im lặng. Lệnh chat: `/friends`, `/blocked`, `/friend <tên>`, `/unfriend <tên>`, `/block <tên>`, `/unblock <tên>`, `/report <tên> <lý do>`; moderator dùng `MAINTENANCE_TOKEN` để gọi endpoint mute có thời hạn. Guild chat chờ Phase 3; migration social/RLS cần chạy và nghiệm thu trên Supabase thật.
- **Phase 4 — MapRegistry, 8 Ấn Cổng Tiến Trình & Thánh Điện Khảo Nghiệm (`15/15`):** Catalog data-driven **10 bản đồ** (`town` + 8 map chiến đấu `meadow`, `beach`, `quartz`, `marsh`, `amber`, `volcano`, `ruins`, `ice_cave` + `dungeon_sanctum` 3 tầng độ khó), 8 Ấn Cổng leo thang & Cổng Thánh Điện kiểm định chỉ số (`town_to_dungeon`), **10 NPC Chuyên Trách Vùng**, **4 Boss Mở Rộng độc lập** (`boss_beach_warden`, `boss_marsh_blight`, `boss_volcano_null`, `boss_ice_cave_null`), bản đồ `[M]` fast travel & discovery, Gateway v2 cô lập instance (`<= 20` người/instance), loot/pity server-authoritative Anti-Snowball và xuất dữ liệu qua `npm run export:map-drops` (`public/data/map-drops.json` / `.csv`); nguồn asset xem [docs/ASSET_SOURCES.md](docs/ASSET_SOURCES.md) & [docs/CREDITS.md](docs/CREDITS.md).
- **Phase 3 — Giao dịch Escrow 2 chiều & Bang Hội (`[G]`/`[K]` — `10/10`):** Giao dịch escrow chống nhân bản (`offerRevision`, rớt mạng `30s`, `WS_PROTOCOL_VERSION = 3`, `save_sync`), bang hội 4 vai trò (`[TAG]` trên đầu nhân vật, Kho Bang, Nhiệm Vụ Tuần `UTC+7`, BXH & chat Bang cô lập).
- **Phase 7 — LiveOps: Hòm Thư `[L]`, Điểm Danh `UTC+7` `[O]`, Sự Kiện & Gift Code `[N]` (`10/10`):**
  - **Hòm Thư bền vững (`[L]`):** Hỗ trợ thư Hệ Thống, Admin/GM, Phần Thưởng, Sự Kiện, Gift Code, Điểm Danh và Khôi Phục; thông báo realtime qua Gateway (`gateway_mail_notify`), giới hạn 200 thư / lưu giữ 14 ngày, nhận từng món hoặc Nhận Tất Cả an toàn khi túi đồ đầy (`partial_inventory_full` giữ phần dư trong DB), chống nhận trùng bằng `Idempotency-Key` + transaction DB và ghi lịch sử đầy đủ.
  - **Điểm Danh 7 Ngày `UTC+7` (`[O]`):** Chốt lịch theo đồng hồ máy chủ `Asia/Ho_Chi_Minh` (`00:00 UTC+7`), bỏ qua mọi đồng hồ máy khách, phần thưởng ngày 3 & ngày 7 tự chọn trang bị đúng Class và hỗ trợ **Điểm danh bù** tốn Vàng gửi thẳng vào Hòm Thư.
  - **Sự Kiện Live (`[N]`) & Gift Code:** Tiến độ nhiệm vụ (`kill_enemies`, `defeat_boss`, `mine_resources`, `trigger_reactions`, `complete_coop`) **chỉ máy chủ tự đếm** qua các hook thực chiến; hỗ trợ mốc điểm, Cửa Hàng Sự Kiện giới hạn tồn kho + vật phẩm độc quyền không thể giao dịch, kèm đổi Gift Code giới hạn tần suất (`429 Retry-After`) & bảng điều hành admin (`MAINTENANCE_TOKEN`) trong [docs/OPERATIONS.md](docs/OPERATIONS.md).
- **Phase 6 — PIXTEL Wiki (`/wiki/`) & Chuẩn Chữ Tiếng Việt (Wave 4 + Redesign):**
  - Bách khoa toàn thư tích hợp `/wiki/` (vật phẩm, quái & Boss, bản đồ rơi đồ, 6 cẩm nang tiếng Việt, Gift Code, Sự Kiện, Changelog, BXH công khai & liên kết `? WIKI` trực tiếp từ Home/HUD/Pause).
  - Bộ UI 16-bit (`pixelUiKit`, 9 khu vực UI/HUD, 27 quái/boss `SkeletonRig` + tiếng Việt `font.js`) kết hợp **Be Vietnam Pro + Pixelify Sans + PixTel Digits** (cỡ chữ chẵn `>= 12px`, tương phản WCAG AA) và 3 mức phóng chữ (`Nhỏ 100%` / `Vừa 115%` / `Lớn 130%`) trong `[ESC]` & `/wiki/`.
- **Admin Dashboard (`/admin.html` — Phase B & OAuth2 Super Admin):** Cổng quản trị vận hành tách bundle riêng (`admin-app`), xác thực Super Admin qua **GitLab OAuth2 / Forgejo** (`ADMIN_OAUTH_PROVIDER`) đối chiếu **Numeric Provider User ID** bất biến phía server (mặc định 3 Super Admin: `TrungLegit`, `chu0n6-iot`, `lukhachyaros` với quyền ngang nhau và phiên độc lập đa thiết bị), cùng phân quyền RBAC (`Super Admin` / `Admin` / `Moderator`), quản lý người chơi, vật phẩm (kèm `/api/items/overrides`), phát quà Mailbox, giám sát hệ thống và Audit Log bất biến. Tài liệu chi tiết: [docs/MAILBOX_AND_ADMIN.md](docs/MAILBOX_AND_ADMIN.md) và [docs/QA_PERFORMANCE_SECURITY_REPORT.md](docs/QA_PERFORMANCE_SECURITY_REPORT.md).
- **Nhạc Nền BGM 16-Bit Theo Map & Telemetry `[F3]` (Phase C):** Bản BGM chiptune riêng cho các bản đồ + đấu trường Boss, thanh trượt âm lượng SFX & BGM độc lập trong `[ESC]`, kèm bộ đo hiệu năng `[F3]` (`PerfMonitor`).

---

## Video & Demo Gameplay

![PIXTEL v2.7 Gameplay Demo](docs/media/gameplay-demo.gif)

🎬 **[Xem / Tải Video Gameplay HD (MP4 — 17.4s, 960×540)](docs/media/gameplay-demo.mp4)** · 🌐 **[Chơi bản Live Web ngay](https://pixtel.pages.dev/)**

---

## Giao diện & Luồng Mở Đầu (Onboarding + PIXTEL Open-World)

| Màn hình Login (5 Lớp Parallax 16-bit) | Modal Đăng Nhập (Tài Khoản & Guest) | Tạo Nhân Vật (3 Vùng Ngang + Nam/Nữ) |
| :---: | :---: | :---: |
| ![Màn hình Login PIXTEL](docs/media/login-screen.png) | ![Modal Đăng nhập](docs/media/auth-modal.png) | ![Màn hình Tạo nhân vật](docs/media/character-create.png) |
| **9 Trụ Sắc Màu, Phế Tích & bóng The Eraser, Thông báo, Chọn Server** | **Đăng ký/Đăng nhập, đo độ mạnh mật khẩu & Guest có thể liên kết Email** | **4 Class hình lục giác, Giới tính Nam/Nữ, xem trước `[E]/[Q]` & đặt tên MỘT LẦN** |

> Luồng mở đầu mới chạy mặc định (`ONBOARDING_ENABLED=true`, có thể tắt bằng `VITE_ONBOARDING_ENABLED=false` hoặc `?onboarding=0`), hỗ trợ đặt tên nhân vật duy nhất 1 lần khi khởi tạo (muốn đổi về sau cần **Vé Đổi Tên** giá `500G` tại Thương Nhân Mira hoặc từ nút `[ESC]` Tạm dừng) và giữ nguyên auto-join link mời Co-op `?room=CODE`.

## Giao diện hiện tại (PIXTEL v2.7)

| Màn hình Chọn Class (`PIXTEL 16-BIT` & `pixelfx`) | Chiến Đấu Thế Giới Mở & HUD v2.7 |
| :---: | :---: |
| ![Màn hình chọn Class](docs/media/class-select.png) | ![Chiến đấu tại Đồng Cỏ Xám](docs/media/combat-color-wave.png) |
| **4 Class model 3D `pixelfx`, preview chiêu & hỗ trợ link mời `?room=CODE`** | **Ranh giới Bleached / Restored, 122-frame quái, nút `P·COOP` · `📱` · `⛶` & 4 ô thuốc** |

| Túi Đồ 40 Ô, 5 Ô Trang Bị & Điểm Tiềm Năng `[I/B]` | Ma Trận Luyện Khí (`+0 → +10`) & Thẻ Phẩm Chất |
| :---: | :---: |
| ![Túi đồ và Điểm Tiềm Năng](docs/media/inventory.png) | ![Ma trận luyện khí Lò Rèn Lăng Kính](docs/media/prism-forge.png) |
| **Preview Hero 3D, `STR/VIT/AGI/CRT`, Trang Bị Tốt Nhất & khóa Class (`✕`)** | **Cường hóa ma trận, thức tỉnh dòng phụ, 8 Sắc Tố `+5` & 8 Cổ Vật Ẩn** |

| Bản Đồ Thế Giới & Dịch Chuyển Nhanh `[M]` | Sổ Nhiệm Vụ (25 Quest) & Biên Niên Sử `[J]` |
| :---: | :---: |
| ![Bản đồ thế giới và Fast Travel](docs/media/world-map.png) | ![Sổ nhiệm vụ và Biên niên sử Aethel-16](docs/media/quest-journal.png) |
| **Theo dõi % khôi phục sắc màu, 9 Trụ Sắc Màu & 4 Đấu Trường Boss** | **10 Nhiệm vụ Chính, 12 Chuỗi Phụ & 3 Truy Nã + 8 Bia Ký Lore** |

---

## Điểm nổi bật (`v2.7`)

- **Hardcore Progression & Khóa Vũ Khí Nghiêm Ngặt Theo Class**: Nhân vật bắt đầu hoàn toàn **tay không** (`Đấm Tay Không` ở LMB; kỹ năng `[E]` khóa tới khi cầm **vũ khí đúng Class** và Tuyệt Kỹ `[Q]` mở khi đeo Phụ Kiện). **0% vũ khí dùng chung (`all`)**: Kiếm/Kích/Phủ/Chùy thuộc `Vệ Binh Lăng Kính`, Trượng thuộc `Pháp Sư Sắc Độ`, Song Đao/Lưỡi Hái thuộc `Sát Thủ Điểm Ảnh`, Súng/Pháo thuộc `Kỹ Sư Mạch Sáng`. Save cũ có vũ khí lệch Class tự động tháo về túi khi tải game; Cửa hàng Mira hiển thị nhãn `Hệ: <Class>` xanh/đỏ và Túi đồ đánh dấu `✕` đỏ rõ ràng.
- **Ma Trận Phản Ứng 9 Nguyên Tố**: Đầy đủ **9 nguyên tố** (`Hỏa`, `Băng`, `Mộc`, `Lôi`, `Gió`, `Chấn Động`, `Hư Không`, `Sắc Độ`, `Lăng Kính`) với **28 phản ứng theo cặp Primer + Detonator** cộng **Khúc Xạ Cầu Vồng 3 tia tự tìm mục tiêu** (`Prism` — tổng **29 phản ứng**), hỗ trợ kích nổ chéo giữa các đồng đội Co-op.
- **Đồ Họa 16-Bit `pixelfx` & Atlas Quái 122 Frame**:
  - 4 Class dựng bằng mô hình khớp 3D `pixelfx` (`poseAt` đồng bộ 12fps theo từng góc đánh & Paper-Doll 5 món trực tiếp trên người, đồng bộ sang máy đồng đội Co-op).
  - 10 quái & Boss tại Đồng Cỏ / Thạch Anh dùng atlas 4 hướng **122 frame** (vỗ cánh, nhún thạch, mắt nheo đập đất, cuộn tròn xoay mai, bóng đổ co giãn theo độ cao) cùng chuỗi VFX riêng như `sonic-wave`, `leaf-storm`, `rainbow-burst`, `hex-shield`.
- **Thế Giới Mở Liền Mạch & Phong Ấn Boss**: Bản đồ `160×160` tile (`480×270` integer-scaled) với địa hình **Dual-Grid**, cơ chế khôi phục màu từ vùng **Bleached** khi đánh thức **9 Trụ Sắc Màu**, **4 Đấu Trường Boss khóa địa giới** chống hit-and-run và World Boss **THE ERASER** 3 giai đoạn kèm Trụ Totem Nguyên Sinh.
- **8 Cổ Vật Ẩn (`Hidden Relics`) & Ma Trận Luyện Đồ**: 4 bản vẽ `craft_only` + 4 cổ vật `boss_only` (rơi 100% ở lần đầu hạ Boss, che danh tính `???` trước khi giải mã), cường hóa **Ma Trận Luyện Khí `+0 → +10`** có bảo hiểm Pity + khảm 8 Bột Sắc Tố.
- **Font Pixel Tiếng Việt Offline & Cẩm Nang 5 Tab `[H]`**: Tự lưu trữ `Pixelify Sans Variable` nội bộ (`@fontsource-variable/pixelify-sans`), không phụ thuộc CDN ngoài, tự động lưu vào `localStorage`.

---

## 4 Lớp Nhân Vật (Playable Classes)

Chọn Class ở màn hình đầu hoặc đổi tại **Đài Chuyển Chức** phía Bắc quảng trường Thị Trấn Khởi Nguyên (trang bị lệch Class sẽ tự tháo an toàn về túi đồ):

| Class | Tên Tiếng Việt | Vũ Khí Độc Quyền | Đánh Thường (`LMB`) / Vận Sức (`Giữ LMB`) | Kỹ Năng `[E / RMB]` | Tuyệt Kỹ `[Q]` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **PRISM KNIGHT** | Vệ Binh Lăng Kính | *Kiếm / Kích / Phủ / Chùy* | **Tam Liên Trảm** (N3 gắn `[Quake]`) / **Đâm Lướt Lăng Kính** | **Khiên Phản Đòn** — Chặn, hút aggro Co-op & bắn tia Lăng Kính | **Bão Kiếm Ánh Sáng** — Xoay kiếm bão cầu vồng phá giáp |
| **CHROMA MAGE** | Pháp Sư Sắc Độ | *Trượng / Quyền Trượng* | **Ngũ Sắc Luân Chuyển** (5 hệ) / **Tam Nguyên Bộc Phát** (3 cầu) | **Xoáy Hư Sắc** — Gom quái, xóa buff & nổ liên hoàn | **Mưa Thiên Thạch Thất Sắc** — Giáng 6 thiên thạch cầu vồng |
| **BIT ROGUE** | Sát Thủ Điểm Ảnh | *Song Đao / Lưỡi Hái* | **Song Đao Phong Ảnh** (cận chiến thuần túy, N3 lốc Gió 360°) / **Quạt 5 Phi Tiêu** | **Frame-Skip Hư Không** — Lướt bất tử để lại tàn ảnh nổ Void | **Phân Thân Ảo Ảnh** — Chém song hành, `+100%` tốc đánh & `+25%` Crit |
| **PIXEL TINKER** | Kỹ Sư Mạch Sáng | *Súng Hạt / Pháo Hạt* | **Súng Mạch Hạt** (hồi máu & Overclock Trụ) / **Pháo Địa Chấn** (`[Quake]`) | **Compile — Trụ Lôi Quang** — Dựng tối đa 2 Trụ tự bắn | **Drone Sắc Độ Quá Tải** — Drone xả laser & hồi HP/Thể lực |

---

## Thế Giới Mở, 4 Quần Xã & Hệ Thống Boss

| Khu Vực | Vị Trí | Cấp Độ | Trụ Sắc Màu | Quái Vật, Boss Phụ & Boss Chính |
| :--- | :---: | :---: | :---: | :--- |
| **Thị Trấn Khởi Nguyên** | Trung tâm | `SAFE` | 1 Trụ *(mở sẵn)* | 3 NPC (`Trưởng Làng Elian`, `Thợ Rèn Kael`, `Thương Nhân Mira`), Đài Chuyển Chức & 2 Bia Ký |
| **Đồng Cỏ Xám** (*Meadow*) | Tây Bắc | `LV 1–5` | 2 Trụ | `Slime Rêu`, `Bọ Diệp Lục`, `Xạ Thủ Gai`, Boss Phụ `Golem Rễ Cây` · **Boss: `HỘ VỆ CỔ THỤ — XING WARDEN`** (`1250 HP`) |
| **Rừng Thạch Anh** (*Quartz*) | Đông Bắc | `LV 5–10` | 2 Trụ | `Lăng Kính Trôi`, `Dơi Pha Lê`, `Cua Thạch Anh`, Boss Phụ `Kỵ Sĩ Thạch Anh` · **Boss: `RỒNG LĂNG KÍNH — BLIGHT PRISM`** (`2350 HP`) |
| **Hầm Mỏ Hổ Phách** (*Amber*) | Tây Nam | `LV 10–15` | 2 Trụ | `Bọ Giáp Hổ Phách`, `Quỷ Than Nham` · **Boss: `GILDED NULL — CÙNG KỲ HỔ PHÁCH`** (`4100 HP`) |
| **Phế Tích Vô Sắc** (*Ruins*) | Đông Nam | `LV 15–20` | 2 Trụ | `Khổng Lồ Lăng Kính`, `Oan Hồn Vô Sắc` · **World Boss: `THE ERASER — THỰC THỂ XÓA SẮC`** (`6800 HP`, 3 Phase) |

Ngoài ra bản đồ còn có **12 Trại Quái** (diệt sạch mở khóa Rương Kho Báu), **20 Mỏ Khoáng Sản / Tinh Thể** tự hồi sinh và **8 Bia Ký Lịch Sử Aethel-16**.

---

## Hệ Thống Trang Bị, Luyện Đồ & 25 Nhiệm Vụ

- **Trang Bị 5 Ô & Túi Đồ 40 Ô**: `Mũ`, `Áo Giáp`, `Vũ Khí` *(khóa Class)*, `Giày`, `Phụ Kiện` trải dài 5 phẩm chất (**Thường** · **Hiếm Nhẹ** · **Quý Hiếm** · **Sử Thi** · **Huyền Thoại**), kèm **Loot Beam**, nút **⚡ Trang Bị Tốt Nhất**, **💰 Bán Nhanh** (tự đánh dấu đồ lệch Class & cho phép tích chọn thêm) và phân bổ **Điểm Tiềm Năng** (`STR / VIT / AGI / CRT`).
- **Ma Trận Luyện Khí & Chế Tạo (Thợ Rèn Kael)**:
  - **Cường hóa `+0 → +10`**: Tụ linh ma trận để thức tỉnh dòng phụ ngẫu nhiên tại `+1`, bảo hiểm **Pity** khi trượt, mở khóa **Khe Khảm 8 Sắc Tố** tại `+5` và **Thức Tỉnh Lăng Kính** tại `+10`.
  - **Chế tạo & 8 Cổ Vật Ẩn**: Hơn 30 bản vẽ đúc đồ Lam/Tím/Cam cùng **8 Cổ Vật Ẩn** (`4 craft_only` + 4 `boss_only`) sở hữu 3 nội tại độc quyền (`restored_prism_surge`, `energy_siphon_magnet`, `set_resonance_echo`).
- **4 Nhóm Thuốc Thông Minh `[1]..[4]`**: Máu `[1]`, Thể Lực `[2]`, Sức Mạnh `[3]`, Hộ Thuẫn / Dầu Phủ Quang Phổ `[4]`.
- **25 Nhiệm Vụ**: **10 Nhiệm Vụ Chính Tuyến** (`Hồi I–V`), **12 Nhiệm Vụ Phụ theo chuỗi 3 bước** (*Kael*, *Mira*, *Elian*, *Biệt Đội Đột Kích*) và **3 Bảng Truy Nã** lặp lại.

---

## Điều Khiển (PC & Mobile Touch)

| PC (`Bàn Phím & Chuột`) | Mobile / Tablet (`Twin-Stick Touch`) | Chức Năng |
| :--- | :--- | :--- |
| `W` `A` `S` `D` / Mũi tên | **Joystick Analog Trái** | Di chuyển nhân vật |
| `Shift` | Đẩy Joystick sát viền (`≥ 82%`) / Nút khóa **Sprint** | Chạy nhanh (tiêu hao Thể Lực) |
| `Space` | Nút **`💨 LƯỚT`** | Dash lướt nhanh né đòn (`Chroma Dodge` đầu pha lướt) |
| `Chuột Trái (LMB)` | Chạm nút **`⚔ ĐÁNH / TỤ`** | Đánh thường 3 nhịp (*hoặc Đấm Tay Không khi chưa cầm vũ khí*) |
| `Giữ LMB` | Giữ nút **`⚔ ĐÁNH / TỤ`** *(kéo ngắm 360°)* | Vận sức **Charged Attack** (`Just-Charge` khi thả đúng nhịp vàng) |
| `E` hoặc `Chuột Phải (RMB)` | Nút **`✦ [E]`** | Dùng Kỹ năng đặc trưng Class *(yêu cầu cầm vũ khí đúng Class)* |
| `Q` | Nút **`🔥 [Q]`** | Kích hoạt Tuyệt Kỹ *(yêu cầu đeo Phụ Kiện & đủ `100% Overdrive`)* |
| `F` | Nút **`🖐 [F]`** | Tương tác (NPC, Đài Chuyển Chức, Trụ Sắc Màu, Bia Ký, Rương, Nhặt đồ) |
| `1` `2` `3` `4` | Chạm thanh Hotbar dưới đáy | Dùng nhanh bình thuốc Máu / Thể Lực / Công Kích / Hộ Thuẫn & Dầu Phủ |
| `P` | Nút **`COOP [P]`** trên HUD | Mở phòng **Tổ Đội Co-op Online 2–4 Người** (WebRTC P2P / WebSocket) |
| `G` / `K` | Nút **`G·BANG`** / **`K·GACHA`** | Mở **Bang Hội & Kho Bang** (`[G]`) hoặc **Rương Gacha Theo Mùa** (`[K]`) |
| `L` / `O` / `N` | **`THƯ [L]`** / **`Đ.DANH [O]`** / **`S.KIỆN [N]`** | Mở **Hòm Thư** (`[L]`), **Điểm Danh 7 Ngày UTC+7** (`[O]`) và **Sự Kiện & Gift Code** (`[N]`) |
| `I` hoặc `B` | Nút **`TÚI [I]`** | Mở / Đóng **Túi Đồ, Trang Bị & Điểm Tiềm Năng** |
| `J` | Nút **`SỔ [J]`** | Mở / Đóng **Sổ Nhiệm Vụ & Biên Niên Sử Aethel-16** |
| `M` | Nút **`MAP [M]`** / Minimap | Mở / Đóng **Bản Đồ Thế Giới & Dịch Chuyển Nhanh** |
| `H` hoặc `F1` | Nút **`HDẪN [H]`** | Mở **Cẩm Nang Tân Thủ & Bảng 29 Phản Ứng 9 Nguyên Tố** |
| `F3` / `V` | Nút **`HUD [V]`** | Bật/tắt Telemetry `[F3]` (`PerfMonitor`) / Thu gọn HUD `[V]` |
| `ESC` | Nút **`ESC`** · **`📱`** · **`F11`** | Tạm dừng (SFX/BGM & Cỡ chữ) / Nút cảm ứng / Toàn màn hình ngang |

---

## Chơi Online (`pixtel.pages.dev`) & Cài Đặt Local

### 1. Chơi trực tiếp trên Cloudflare Pages
- Truy cập: **[https://pixtel.pages.dev/](https://pixtel.pages.dev/)** (Mirror dự phòng: **[https://pixtel.gitlab.io/pixtel/](https://pixtel.gitlab.io/pixtel/)**).
- Repo đã tích hợp sẵn pipeline CI/CD tại [.gitlab-ci.yml](.gitlab-ci.yml) (và mirror [.forgejo/workflows/ci.yml](.forgejo/workflows/ci.yml)) tự động chạy `export:map-drops`, `build:wiki`, `npm test`, build Vite + PWA (`npm run build`) và deploy `./dist` lên Cloudflare Pages mỗi khi push/merge lên `main`, cũng như deploy preview (`<branch>.pixtel.pages.dev`) cho mọi Merge Request.
- Deploy tay từ máy local bằng **1 lệnh duy nhất**: `npm run deploy` (hoặc `npm run deploy:preview` cho bản preview riêng).

### 2. Chạy & kiểm thử ở máy Local

- Yêu cầu **Node.js v18+** (khuyến nghị v22+) và `npm`.

```bash
# 1. Clone repository từ GitLab (hoặc mirror Codeberg)
git clone https://gitlab.com/pixtel/pixtel.git
cd pixtel

# 2. Cài đặt dependencies (Pixelify Sans Offline, PeerJS, ws, Vite, TypeScript...)
npm install

# 3. Tạo cấu hình local (Windows PowerShell)
Copy-Item .env.example .env
# Cấu hình tùy chọn cho Luồng Mở Đầu & Co-op:
# - Để trống VITE_SERVER_URL để chơi ngay với Máy chủ Cục bộ (Offline)
# - Hoặc điền VITE_SERVER_URL=http://127.0.0.1:8787 khi chạy server REST + Co-op (`npm run server`)
# - Đặt VITE_ONBOARDING_ENABLED=false (hoặc truy cập ?onboarding=0) để về luồng Home/ClassSelect cũ
# - Điền URL/key Supabase nếu bật Cloud Sync; để trống nếu chạy Offline/Dedicated Server.

# 4. Chạy frontend (http://127.0.0.1:5173/)
npm run dev

# 5. Chạy server REST + WebSocket ở terminal khác
npm run server
```

Các lệnh kiểm tra, Co-op server & đóng gói khác trong `package.json`:

```bash
npm test            # Chạy toàn bộ feature test tự động
npm run server      # Build + chạy REST API và Dedicated WebSocket Co-op Server
npm run typecheck   # Kiểm tra kiểu TypeScript frontend và server
npm run build       # Build bản production + PWA ra thư mục dist/
npm run build:server # Build server ra dist-server/
npm run export:map-drops # Xuất bảng rơi vật phẩm theo map ra public/data/map-drops.json
npm run preview     # Xem trước bản build production tại local
```

Hạ tầng Cloudflare Pages, Supabase, Render, GitLab CI/CD, keepalive, backup mã hóa và restore được hướng dẫn từng bước tại [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Kiến Trúc & Cấu Trúc Dự Án

```text
PixTel/
├── .gitlab-ci.yml               # GitLab CI/CD: verify, preview branch, deploy Cloudflare/GitLab Pages, Render hook, backup/keepalive
├── .forgejo/workflows/ci.yml    # CI dự phòng cho Codeberg / Forgejo Actions
├── .gitlab/                     # Mẫu Merge Request & Bug Issue trên GitLab
├── index.html                   # Shell HTML, HUD, Co-op/Mobile layers & các modal giao diện 16-bit
├── admin.html                   # Giao diện GameMaster Admin Dashboard tách bundle (admin-app)
├── wiki/index.html              # Shell Bách Khoa Toàn Thư PIXTEL Wiki (/wiki/)
├── style.css                    # Theme Be Vietnam Pro + Pixelify Sans offline, font-scale & Mobile HUD
├── public/
│   ├── manifest.webmanifest     # Cấu hình PWA cài đặt fullscreen ngang trên Android / iOS
│   ├── sw.js                    # Service Worker cache tài nguyên PWA
│   ├── icon.svg                 # Biểu tượng app PixTel PWA
│   ├── data/                    # map-drops.{json,csv}, wiki-catalog.json, wiki-changelog.json
│   └── licenses/
│       └── Pixelify-Sans-OFL.txt
├── server/
│   ├── coopServer.ts            # REST API, health/status và Dedicated WebSocket server
│   └── playerDataRepository.ts  # Interface + Supabase adapter cho dữ liệu tài khoản/save
├── supabase/
│   ├── migrations/              # Schema, RLS và RPC lưu save có version/idempotency
│   ├── tests/                   # Kiểm thử cách ly RLS
│   └── seed.sql                 # Dữ liệu app settings ban đầu
├── docs/DEPLOYMENT.md           # Hướng dẫn triển khai, secrets, backup và khôi phục
├── docs/media/                  # Video MP4, GIF demo & 6 ảnh màn hình PIXTEL v2.7
├── scripts/
│   ├── check-secrets.mjs        # Quét credential pattern trong tracked files
│   ├── verify-restore.ps1       # Giải mã và thử restore backup vào DB dùng một lần
│   └── extract_enemy_sprites.py # Pipeline trích & sinh atlas quái 4 hướng 122 frame
├── tests/
│   └── featureTests.ts          # Feature tests tự động (9 Elements, Class Locks, Hidden Relics, Mobile, Co-op & Cloud Save)
└── src/
    ├── main.ts                  # Khởi chạy font offline, Canvas, Mobile/Co-op modal & Service Worker
    ├── game.ts                  # Vòng lặp 60FPS (480×270), Auto-Aim, đồng bộ Co-op, Dual-Grid & Input
    ├── net/
    │   ├── protocol.ts          # Giao thức Co-op (mã phòng 6 ký tự, trạng thái đồng đội, hit/loot/reaction)
    │   ├── coopClient.ts        # Dual transport client: WebRTC P2P (PeerJS) + WebSocket Server
    │   ├── accountClient.ts     # Supabase Auth session và API tài khoản
    │   └── cloudSaveClient.ts   # HTTP client cho cloud save/import
    ├── assets/                  # Sprite atlases PNG/JSON (Hero Paper-Doll, Icons, 122-frame Enemies)
    ├── audio/
    │   └── chiptuneSynth.ts     # Bộ tổng hợp SFX 8-bit/16-bit bằng Web Audio API
    ├── data/
    │   ├── classes.ts           # Cấu hình 4 Class & bộ chiêu thức
    │   ├── elements.ts          # 9 Nguyên Tố & Ma trận 28 phản ứng theo cặp + Khúc Xạ Cầu Vồng
    │   ├── enemies.ts           # 19 quái/elite & 8 Boss (4 Boss chính + 4 Expansion Boss độc lập)
    │   ├── equipments.ts        # Trang bị 5 ô khóa theo Class & bộ chỉ số Set Bonus
    │   ├── hiddenItems.ts       # 8 Cổ Vật Ẩn (4 craft_only + 4 boss_only) & nội tại đặc biệt
    │   ├── items.ts             # Kho đồ, khóa vũ khí Class, Shop Mira & scaling +0..+10
    │   ├── lootTables.ts        # Ma trận rơi đồ theo bản đồ & Pity Anti-Snowball
    │   ├── maps.ts              # Catalog 10 bản đồ (town, 8 map chiến đấu, dungeon_sanctum)
    │   ├── portalRules.ts       # 8 Ấn Cổng leo thang & Cổng Thánh Điện kiểm định chỉ số
    │   ├── regionalNpcs.ts      # 10 NPC Chuyên Trách Vùng + 3 NPC Thị Trấn Khởi Nguyên
    │   ├── lore.ts              # Biên niên sử Aethel-16 & 8 Bia Ký
    │   ├── quests.ts            # 25 Nhiệm vụ (10 Chính, 12 Chuỗi Phụ, 3 Truy Nã)
    │   ├── recipes.ts           # 33 công thức chế tạo + Bản Vẽ Ẩn
    │   ├── types.ts             # Định nghĩa TypeScript interfaces & SaveDataV3
    │   └── worldConfig.ts       # Bản đồ 160×160, 4 Quần Xã, 9 Trụ, 12 Trại, 20 Mỏ & Boss Arenas
    ├── graphics/
    │   ├── colorRestoration.ts  # Vùng khôi phục màu & sóng cầu vồng
    │   ├── enemyAtlas.ts        # Renderer 4 hướng & hoạt ảnh 3 nhịp từ SkeletonRig 27 loài
    │   ├── skeletalRig.ts       # Bộ khung xương phân cấp 27 loài quái & Boss (Wave 4)
    │   ├── itemIcons.ts         # Icon trang bị & nguyên liệu 5 tầng phẩm chất
    │   ├── paperDoll.ts         # Paper-Doll trang bị mặc trực tiếp lên nhân vật (Local + Co-op Peers)
    │   ├── pixelSprites.ts      # Atlas sprite 16-bit & NPC/Boss dự phòng
    │   ├── pixelfxHeroModels.ts # Rig 3D pixelfx cho 4 Class đồng bộ pose 12fps
    │   └── tileRenderer.ts      # Dual-Grid tilemap renderer & minimap
    ├── systems/
    │   ├── combat.ts            # Combat 4 Class, khóa vũ khí Class, AI quái, Boss Phase 1–3 & Co-op hooks
    │   ├── forgeSystem.ts       # Ma Trận Luyện Khí (+0..+10), 8 Bột Sắc Tố & Chế Tạo
    │   ├── inventorySystem.ts   # Túi 40–80 ô, 5 ô trang bị, Equip Best, Bán Nhanh & Level-Tier Sync
    │   ├── questSystem.ts       # Theo dõi 25 nhiệm vụ & phần thưởng theo Class
    │   └── saveSystem.ts        # Guest/local save, migrate SaveDataV2→V3, rollback & cloud sync
    ├── ui/
    │   ├── theme/palette.ts     # Bảng màu hoàng hôn Aethel-16 <= 32 màu & dither Bayer 4×4
    │   ├── flow.ts              # FSM quản lý chuyển trạng thái Boot -> Login -> Auth -> Create -> Game
    │   ├── LoginScreen.ts       # Màn hình Login, ma trận trạng thái 4 hàng, Thông báo & Chọn Server
    │   ├── AuthModal.ts         # Modal Tài khoản (Đăng nhập/Đăng ký/Liên kết Email) & Guest
    │   ├── RenameModal.ts       # Modal Đổi Tên nhân vật tiêu hao Vé Đổi Tên (500G tại Mira)
    │   ├── pixelUiKit.{ts,css}  # Bộ nguyên thủy UI 16-bit, SVG icon 12×12 & dark scrollbar (Wave 4)
    │   ├── ClassSelect.ts       # Màn hình Tạo nhân vật 3 vùng (4 Class, Nam/Nữ, check tên realtime) & Đài Chuyển Chức
    │   ├── CoopModal.ts         # Phòng Co-op Online 2–4 Người [P] (WebRTC P2P / Dedicated WS)
    │   ├── DialogueModal.ts     # Hội thoại NPC, dịch vụ 10 NPC vùng, nhiệm vụ & Cửa hàng Mira
    │   ├── ForgeModal.ts        # Ma Trận Luyện Khí & Tab ✦ Bản Vẽ Ẩn
    │   ├── HUD.ts               # Thanh HP/XP, Tổ Đội Co-op, Minimap, Quest Tracker & Hotbar
    │   ├── InventoryModal.ts    # Túi đồ, Preview Hero 3D, Tiềm Năng & Bán Nhanh
    │   ├── ItemReviewTooltip.ts # Khung xem trước trang bị 5 tầng phẩm chất, Tap-to-Inspect & che ??? đồ ẩn
    │   ├── MailboxModal.ts      # Giao diện Hòm Thư 16-bit, nhận quà & cảnh báo đầy túi [L]
    │   ├── AttendanceModal.ts   # Giao diện Điểm Danh 7 Ngày UTC+7 & điểm danh bù [O]
    │   ├── EventModal.ts        # Giao diện Sự Kiện Live, Cửa Hàng Sự Kiện & nhập Gift Code [N]
    │   ├── GuildModal.ts        # Bang Hội, Kho Bang, Nhiệm Vụ Tuần & BXH [G]
    │   ├── TradeModal.ts        # Giao dịch Escrow 2 chiều chống nhân bản
    │   ├── liveOpsController.ts # Lazy controller cho Mailbox, Attendance & Event/GiftCode modals
    │   ├── MobileTouchUI.ts     # Điều khiển Twin-Stick Joystick trái & cụm nút chiến đấu đa điểm phải
    │   ├── QuestJournalModal.ts # Sổ Nhiệm Vụ [J] & Bia Ký Aethel-16
    │   ├── TutorialModal.ts     # Cẩm Nang Tân Thủ 5 Tab & Ma trận Nguyên Tố [H]
    │   └── WorldMapModal.ts     # Bản đồ thế giới [M] & Dịch Chuyển Nhanh
    ├── wiki/                    # Ứng dụng /wiki/ tra cứu vật phẩm, quái, cẩm nang, Gift Code & BXH
    ├── admin/                   # Cổng quản trị GameMaster (/admin.html)
    ├── vfx/
    │   ├── fxAtlas.ts           # Pre-bake atlas pool cho đạn, nổ & loot beam
    │   ├── pixelfx/             # Engine pixelfx core & custom VFX (sonic-wave, leaf-storm, rainbow-burst, hex-shield...)
    │   ├── pixelfxTypes.ts      # Typing cho pixelfx
    │   └── vfxManager.ts        # Object pooling & viewport culling
    └── world/                   # Entities, Interactables, Spawner & WorldMap 160×160
```

---

## Giấy Phép (License)

Dự án được phát hành theo giấy phép **MIT** — xem chi tiết tại [LICENSE](LICENSE). Bộ font **Be Vietnam Pro** & **Pixelify Sans Variable** được đóng gói nội bộ theo giấy phép **SIL Open Font License 1.1** ([OFL-1.1](public/licenses/Pixelify-Sans-OFL.txt) — chi tiết đầy đủ tại [docs/CREDITS.md](docs/CREDITS.md)).
